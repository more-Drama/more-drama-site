import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { Script } from 'node:vm';
import { load } from 'cheerio';

const pages = readdirSync('dist', { recursive: true }).filter(file => file.endsWith('.html'));
const output = new Map(pages.map(file => [file, readFileSync(`dist/${file}`, 'utf8')]));
const origin = 'https://more-drama.gr';

test('only published, non-demo stories have routes and appear in the build', () => {
  const directory = 'src/content/stories';
  for (const file of readdirSync(directory).filter(name => name.endsWith('.json'))) {
    const story = JSON.parse(readFileSync(`${directory}/${file}`, 'utf8'));
    const parent = story.category === 'people' ? 'people/' : story.rootUrl ? '' : 'culture/';
    const path = `/${parent}${story.slug}/`;
    const approved = story.status === 'published' && !story.demo;
    assert.equal(output.has(`${path.slice(1)}index.html`), approved, path);
    if (!approved) {
      for (const [page, html] of output) assert.ok(!html.includes(path), `${page} exposes ${path}`);
    }
  }
});

test('each world opens with its own quote and lists each published article once', () => {
  const directory = 'src/content/stories';
  const stories = readdirSync(directory).filter(name => name.endsWith('.json'))
    .map(name => JSON.parse(readFileSync(`${directory}/${name}`, 'utf8')))
    .filter(story => story.status === 'published' && !story.demo);
  const quotes = new Set();
  for (const world of ['people', 'finds', 'lifestyle', 'culture', 'connection']) {
    const $ = load(output.get(`${world}/index.html`));
    const quote = $('.peopleEd .pull37 blockquote.quoteNote');
    assert.equal(quote.length, 1, world);
    assert.ok(quote.text().trim(), world);
    quotes.add(quote.text().trim());

    const inWorld = stories.filter(story => world === 'people'
      ? story.category === 'people'
      : (story.world ?? (story.category === 'people' ? 'people' : 'culture')) === world);
    const expected = inWorld.map(story => {
      const parent = story.category === 'people' ? 'people/' : story.rootUrl ? '' : 'culture/';
      return `/${parent}${story.slug}/`;
    });
    const feature = $('.peopleEd .split36 a.readStory');
    const cards = $('.peopleEd .topics .cultureGrid h3 a').map((_, link) => $(link).attr('href')).get();
    assert.equal(feature.length, Number(expected.length > 0), world);
    if (feature.length) {
      assert.ok(quote.parent().next().is('.split36'), world);
      assert.equal($('.peopleEd .topics').length, Number(expected.length > 1), world);
    } else {
      assert.ok(quote.parent().nextAll('.topics').find('.worldSoon').length, world);
    }
    assert.deepEqual([...feature.map((_, link) => $(link).attr('href')).get(), ...cards].sort(), expected.sort(), world);
  }
  assert.equal(quotes.size, 5);
});

test('the release sitemap and canonical tags agree and exclude the shared event page', () => {
  const xml = load(readFileSync('dist/sitemap.xml', 'utf8'), { xml: true });
  const urls = xml('loc').map((_, element) => xml(element).text()).get();
  const expected = [];
  for (const [file, html] of output) {
    const $ = load(html);
    const canonical = $('link[rel="canonical"]');
    assert.match($('meta[name="robots"]').attr('content'), /\bnoindex\b/, file);
    if (file === 'event/index.html') {
      assert.equal(canonical.length, 0);
      assert.equal($('meta[data-preview-robots]').length, 0);
      continue;
    }
    const url = new URL('/' + file.replace(/index\.html$/, ''), origin).href;
    assert.equal(canonical.length, 1, file);
    assert.equal(canonical.attr('href'), url);
    assert.equal($('meta[data-preview-robots]').length, 1);
    expected.push(url);
  }
  assert.deepEqual(urls.sort(), expected.sort());
});

test('the release includes final URLs and no navigation to preview routes', () => {
  for (const path of ['events', 'event', 'guides', 'worlds', 'people', 'finds', 'lifestyle', 'culture', 'connection', 'contact', 'newsletter']) {
    assert.ok(output.has(`${path}/index.html`), path);
  }
  for (const [page, html] of output) {
    assert.doesNotMatch(page, /^preview\//);
    assert.doesNotMatch(html, /\/preview\/[a-z-]+\//, page);
    const $ = load(html);
    for (const link of $('a[href^="/"], a[href^="https://more-drama.gr/"]')) {
      const { pathname, host } = new URL($(link).attr('href'), origin);
      if (host !== 'more-drama.gr') continue;
      const relative = decodeURIComponent(pathname).slice(1);
      const routeFile = `${relative ? `${relative.replace(/\/$/, '')}/` : ''}index.html`;
      assert.ok(output.has(routeFile) || (relative && existsSync(`dist/${relative}`)), `${page} links to ${pathname}`);
    }
    for (const script of $('script:not([src]):not([type])')) new Script($(script).html(), { filename: page });
  }
});

test('homepage event cards link to actual entries in the release agenda', () => {
  const home = load(output.get('index.html'));
  const events = load(output.get('events/index.html'));
  const ids = new Set(events('details.event').map((_, event) => events(event).attr('id')).get());
  for (const card of home('#weekend article')) {
    const url = new URL(home(card).find('h4 a').attr('href'), origin);
    const match = url.pathname.match(/^\/events\/([a-z0-9-]+)\/$/);
    assert.ok(match && ids.has(`event-${match[1]}`), url.href);
    assert.ok(output.has(`events/${match[1]}/index.html`));
  }
});
