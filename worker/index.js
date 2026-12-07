import { handleForms } from './forms.js';
// Password gate for the private preview. Fails closed: without PREVIEW_PASSWORD
// nobody gets in, unless PUBLIC is set to "true" when Vasiliki approves launch.
const headers = { 'Content-Type': 'text/plain; charset=utf-8', 'X-Robots-Tag': 'noindex' };
const publicHost = 'more-drama.gr';
const publicNewsletterPaths = new Set(['/newsletter', '/newsletter/', '/newsletter.js', '/media/more-drama-logo-white-color.png']);

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.hostname === publicHost && ['GET', 'HEAD'].includes(request.method) && publicNewsletterPaths.has(url.pathname)) {
      return env.ASSETS.fetch(request);
    }
    if (url.hostname !== publicHost || env.FORMS_PREVIEW_HOST || env.PUBLIC !== 'true') {
      const expected = (env.PREVIEW_PASSWORD || '').trim();
      if (!expected) {
        return new Response(
          'Ο κωδικός δεν έχει ρυθμιστεί ακόμα στο site (λείπει το PREVIEW_PASSWORD από τα Variables and Secrets του Worker).',
          { status: 503, headers },
        );
      }
      const header = request.headers.get('Authorization') || '';
      let user = '';
      let password = '';
      if (header.startsWith('Basic ')) {
        try {
          const decoded = new TextDecoder().decode(Uint8Array.from(atob(header.slice(6)), c => c.charCodeAt(0)));
          const i = decoded.indexOf(':');
          user = decoded.slice(0, i).trim();
          password = decoded.slice(i + 1).trim();
        } catch {}
      }
      if (password !== expected && user !== expected) {
        return new Response('Ιδιωτική προεπισκόπηση more Drama. Λάθος κωδικός.', {
          status: 401,
          headers: { ...headers, 'WWW-Authenticate': 'Basic realm="more Drama preview", charset="UTF-8"' },
        });
      }
    }
    if (url.pathname === '/api/forms' || url.pathname === '/api/forms/config') return handleForms(request, env, fetch, ctx);
    return env.ASSETS.fetch(request);
  },
};
