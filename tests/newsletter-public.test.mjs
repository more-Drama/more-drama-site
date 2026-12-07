import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker from '../worker/index.js';

const env = {
  PREVIEW_PASSWORD: 'test-password',
  ASSETS: { fetch: request => new Response(new URL(request.url).pathname) },
};

test('only the newsletter page and its logo are public on more-drama.gr', async () => {
  for (const pathname of ['/newsletter', '/newsletter/', '/media/more-drama-logo-white-color.png']) {
    for (const method of ['GET', 'HEAD']) {
      const response = await worker.fetch(new Request(`https://more-drama.gr${pathname}`, { method }), env);
      assert.equal(response.status, 200);
    }
  }
  for (const url of [
    'https://more-drama.gr/',
    'https://more-drama.gr/preview/events/',
    'https://more-drama.gr/newsletter/private',
    'https://more-drama.moredrama-gr.workers.dev/newsletter/',
  ]) {
    assert.equal((await worker.fetch(new Request(url), env)).status, 401, url);
  }
  assert.equal((await worker.fetch(new Request('https://more-drama.gr/newsletter/', { method: 'POST' }), env)).status, 401);
});
