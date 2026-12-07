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
