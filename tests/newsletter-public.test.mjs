import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker from '../worker/index.js';

const env = {
  PREVIEW_PASSWORD: 'test-password',
  ASSETS: { fetch: request => new Response(new URL(request.url).pathname) },
};

test('only the newsletter page and its logo are public on more-drama.gr', async () => {
  for (const pathname of ['/newsletter', '/newsletter/', '/newsletter.js', '/media/more-drama-logo-white-color.png']) {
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

test('the public switch applies only to the official domain and leaves the preview gated', async () => {
  const launch = { ...env, PUBLIC: 'true' };
  assert.equal((await worker.fetch(new Request('https://more-drama.gr/contact/'), launch)).status, 200);
  for (const host of ['more-drama.moredrama-gr.workers.dev', 'codex-launch-preparation-more-drama.moredrama-gr.workers.dev']) {
    assert.equal((await worker.fetch(new Request(`https://${host}/contact/`), launch)).status, 401);
  }
  const preview = { ...launch, FORMS_PREVIEW_HOST: 'codex-launch-preparation-more-drama.moredrama-gr.workers.dev' };
  assert.equal((await worker.fetch(new Request('https://more-drama.gr/contact/'), preview)).status, 401);
});

test('standalone contact opens only on the official domain when storage, verification and mail are ready', async () => {
  const complete = {
    ...env, PUBLIC_CONTACT: 'true', FORMS_ENABLED: 'true',
    SUPABASE_URL: 'https://storage.example', SUPABASE_SERVICE_ROLE_KEY: 'test-storage',
    TURNSTILE_SITE_KEY: 'test-public', TURNSTILE_SECRET_KEY: 'test-private', FORM_MAIL: { send() {} },
  };
  const contact = new Request('https://more-drama.gr/contact/');
  const config = new Request('https://more-drama.gr/api/forms/config');
  for (const settings of [env, {...complete, PUBLIC_CONTACT:'false'}, {...complete, FORM_MAIL:undefined}, {...complete, TURNSTILE_SECRET_KEY:undefined}]) {
    assert.equal((await worker.fetch(contact, settings)).status, 401);
    assert.equal((await worker.fetch(config, settings)).status, 401);
  }
  assert.equal((await worker.fetch(contact, complete)).status, 200);
  assert.deepEqual(await (await worker.fetch(config, complete)).json(), { enabled: true, siteKey: 'test-public' });
  assert.equal((await worker.fetch(new Request('https://more-drama.gr/form-intake.js'), complete)).status, 200);
  assert.equal((await worker.fetch(new Request('https://more-drama.gr/'), complete)).status, 401);
  assert.equal((await worker.fetch(new Request('https://more-drama.gr/events/'), complete)).status, 401);
  assert.equal((await worker.fetch(new Request('https://more-drama.gr/media/unrelated.webp'), complete)).status, 401);
  assert.equal((await worker.fetch(new Request('https://more-drama.moredrama-gr.workers.dev/contact/'), complete)).status, 401);
  const authenticated = new Request(config, {headers:{Authorization:'Basic '+btoa(':test-password')}});
  assert.deepEqual(await (await worker.fetch(authenticated, {...complete, PUBLIC_CONTACT:'false'})).json(), { enabled: true, siteKey: 'test-public' });
});
