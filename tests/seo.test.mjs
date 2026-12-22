import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { load } from 'cheerio';
import worker from '../worker/index.js';

const origin = 'https://more-drama.gr';
const page = path => load(readFileSync(`dist${path}index.html`, 'utf8'));
const xml = load(readFileSync('dist/sitemap.xml', 'utf8'), { xml: true });
const urls = xml('loc').map((_, el) => xml(el).text()).get();
const schemaOf = $ => JSON.parse($('script[type="application/ld+json"]').text());
const env = { PUBLIC: 'true', PREVIEW_PASSWORD: 'test', ASSETS: { fetch: request => {
  const { pathname } = new URL(request.url);
  const exists = existsSync(`dist${pathname}index.html`);
  return new Response(null, {status: exists ? 200 : 404});
} } };

test('all sitemap pages have a unique title, description, H1 and one canonical', () => {
  const titles = new Set(), descriptions = new Set();
  for (const url of urls) {
    const $ = page(new URL(url).pathname);
    const title = $('title').text().trim();
    const description = $('meta[name=description]').attr('content')?.trim();
    assert.ok(title && !titles.has(title), url);
    assert.ok(description && !descriptions.has(description), url);
    titles.add(title);
    descriptions.add(description);
    assert.equal($('h1').length, 1, url);
    assert.equal($('link[rel=canonical]').attr('href'), url);
    assert.equal($('meta[data-preview-robots]').length, 1);
    assert.equal($('link[rel=icon]').attr('href'), '/favicon.ico');
    if ($('.journal').length) {
      const schema = schemaOf($);
      assert.equal(schema.url, url);
      if (schema['@type'] === 'AboutPage') {
        assert.equal(schema.name, $('h1').text());
      } else {
        assert.equal(schema['@type'], 'Article');
        assert.equal(schema.headline, $('h1').text());
        assert.ok(schema.author.name);
        if (schema.image) assert.ok(existsSync('dist' + new URL(schema.image).pathname));
      }
    }
  }
});

test('each standalone event has crawlable HTML, matching local time and venue, and a working legacy redirect', async () => {
  const list = page('/events/');
  const paths = [];
  for (const link of list('details.event .eventLink')) {
    const id = list(link).attr('data-event');
    const href = list(link).attr('href');
    if (id.startsWith('oneiroupoli-programma-')) {
      assert.equal(href, `/event/?id=${id}`);
      assert.ok(!urls.includes(origin + href));
      continue;
    }
    const row = list(link).closest('details');
    const date = row.attr('data-date');
    assert.equal(href, `/events/${id}/`);
    const $ = page(href);
    const schema = schemaOf($);
    assert.equal(schema['@type'], 'Event');
    assert.equal(schema.url, origin + href);
    assert.equal(schema.name, row.find('summary strong').text());
    assert.equal(schema.name, $('h1.ename').text());
    assert.equal(schema.description, $('.detailBody .intro').text());
    assert.equal(schema.location.name, $('[data-field=place]').text());
    assert.equal(schema.location.address.addressCountry, 'GR');
    assert.equal(schema.startDate.slice(0, 10), date);
    if (row.attr('data-end-date')) assert.equal(schema.endDate.slice(0, 10), row.attr('data-end-date'));
    const times = row.attr('data-schedule') ? [] : ($('[data-field=hour]').text().match(/\b\d{1,2}:\d{2}\b/g) || []);
    for (const [i, time] of times.entries()) {
      const iso = i === 0 ? schema.startDate : schema.endDate;
      assert.equal(new Date(iso).toLocaleTimeString('sv-SE', { hour:'2-digit', minute:'2-digit', timeZone:'Europe/Athens' }), time.padStart(5, '0'));
    }
    paths.push(origin + href);
    const response = await worker.fetch(new Request(`${origin}/event/?id=${id}&view=week&day=${date}`), env);
    assert.equal(response.status, 301);
    assert.equal(response.headers.get('Location'), `${origin}${href}?view=week&day=${date}`);
  }
  assert.deepEqual(paths.sort(), urls.filter(url => url.startsWith(origin + '/events/') && url !== origin + '/events/').sort());
  assert.equal(page('/event/')('script[type="application/ld+json"]').length, 0);
});

test('merged events redirect old pages and calendar links to the published replacement', async () => {
  const cases = [
    ['oneiroupoli-2026-12-19-1800-p2', 'christougenniatiki-giorti-mylopotamou-2026-12-19'],
    ['oneiroupoli-2026-12-26-1700', 'non-christmas-special-cine-alexandros-2026-12-26'],
  ];
  for (const [old, current] of cases) {
    const target = `${origin}/events/${current}/`;
    assert.ok(urls.includes(target));
    assert.ok(!urls.includes(`${origin}/events/${old}/`));
    const filters = 'view=month&anchor=2026-12-08&day=';
    for (const [path, query] of [
      [`/events/${old}/`, ''],
      [`/events/${old}?utm_source=calendar`, '?utm_source=calendar'],
      [`/event/?id=${old}`, ''],
      [`/event/?id=${old}&${filters}`, '?' + filters],
      [`/event?${filters}&id=${old}`, '?' + filters],
    ]) {
      for (const method of ['GET', 'HEAD']) {
        const response = await worker.fetch(new Request(origin + path, { method }), env);
        assert.equal(response.status, 301, path);
        assert.equal(response.headers.get('Location'), target + query, path);
      }
    }
    assert.equal((await worker.fetch(new Request(target), env)).status, 200);
    const retired = new Request(`${origin}/events/${old}/`);
    const missing = { ...env, ASSETS: { fetch: () => new Response(null, { status: 404 }) } };
    assert.equal((await worker.fetch(retired, missing)).status, 404);
    assert.equal((await worker.fetch(new Request(retired, { method: 'POST' }), env)).status, 404);
    const similar = new Request(`${origin}/events/${old}-other/?id=${old}`);
    assert.equal((await worker.fetch(similar, env)).status, 404);
    const preview = new Request(`https://preview.example.com/events/${old}/`);
    assert.equal((await worker.fetch(preview, env)).status, 401);
  }
});

test('production upgrades HTTP, keeps only the calendar canonical, and protects private previews', async () => {
  for (const method of ['GET','HEAD']) {
    const http = await worker.fetch(new Request('http://more-drama.gr/guides/?mood=rain', {method}),env);
    assert.equal(http.status,308);
    assert.equal(http.headers.get('Location'),origin+'/guides/?mood=rain');
    const calendar = await worker.fetch(new Request(origin+'/events/?view=month',{method}),env);
    assert.equal(calendar.headers.get('Location'),origin+'/events/#view=month');
  }
  assert.equal((await worker.fetch(new Request(origin+'/events/?view=month&anchor=2026-12-14'),env)).status,200);
  assert.equal((await worker.fetch(new Request('https://preview.example.com/event/?id=oneiroupoli-2026-12-14-1900'),env)).status,401);
  for (const id of ['absent','../guides','oneiroupoli-programma-2026-12-14']) {
    const response = await worker.fetch(new Request(origin+'/event/?id='+id),env);
    assert.equal(response.headers.get('Location'),null);
  }
});

test('the mobile sources are present and preserve the original fallback, dimensions and alt', () => {
  let variants = 0;
  for (const url of urls) {
    const $ = page(new URL(url).pathname);
    for (const el of $('img[srcset]')) {
      const img = $(el);
      assert.ok(img.attr('sizes') && img.attr('width') && img.attr('height'));
      assert.ok(img.attr('alt') !== undefined);
      assert.ok(existsSync('dist'+img.attr('src')));
      for (const entry of img.attr('srcset').split(', ')) {
        const [src, width] = entry.split(' ');
        assert.match(width,/^\d+w$/);
        assert.ok(existsSync('dist'+src), src);
        variants++;
      }
    }
  }
  assert.ok(variants);
});
