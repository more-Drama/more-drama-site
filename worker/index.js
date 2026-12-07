import { formsReady, handleForms } from './forms.js';
// Password gate for the private preview. Fails closed: without PREVIEW_PASSWORD
// nobody gets in, unless PUBLIC is set to "true" when Vasiliki approves launch.
const headers = { 'Content-Type': 'text/plain; charset=utf-8', 'X-Robots-Tag': 'noindex' };
const publicHost = 'more-drama.gr';
const publicNewsletterPaths = new Set(['/newsletter', '/newsletter/', '/newsletter.js', '/media/more-drama-logo-white-color.png']);
const intakePaths = new Set(['/api/forms', '/api/forms/config']);
const contactPagePaths = new Set(['/contact', '/contact/']);
const publicContactAssets = new Set([
  '/form-intake.js',
  '/media/4ad7cb9f3c490269.ttf', '/media/ce3ff2cd19cea5ef.ttf', '/media/d72970860d190dd0.ttf',
  '/media/epicheirimatias-anoigei-katastima.png', '/media/more-partners-gyrisma-katastima.png',
  '/media/proetoimasia-ekdilosis-trapezi-karekles.png', '/media/schediasmos-paketou-provolis.png',
]);

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const read = request.method === 'GET' || request.method === 'HEAD';
    const onProduction = url.hostname === publicHost && !env.FORMS_PREVIEW_HOST;
    const publicSite = onProduction && env.PUBLIC === 'true';
    if (onProduction && read && publicNewsletterPaths.has(url.pathname)) {
      return env.ASSETS.fetch(request);
    }
    if (onProduction && !publicSite && env.PUBLIC_CONTACT === 'true' && formsReady(env) && env.FORM_MAIL?.send) {
      if (intakePaths.has(url.pathname)) return handleForms(request, env, fetch, ctx, true);
      if (read && publicContactAssets.has(url.pathname)) return env.ASSETS.fetch(request);
      if (read && contactPagePaths.has(url.pathname)) {
        const response = await env.ASSETS.fetch(request);
        if (request.method === 'HEAD' || !response.ok || !response.headers.get('Content-Type')?.includes('text/html')) return response;
        return new HTMLRewriter()
          .on('.mast .brand', { element: element => {
            element.setAttribute('href', '/contact/');
            element.setAttribute('aria-label', 'more Drama, επικοινωνία');
          } })
          .on('.mast nav', { element: element => element.setInnerContent('<a href="/newsletter/">Newsletter</a>', { html: true }) })
          .transform(response);
      }
    }
    if (!publicSite) {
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
    if (intakePaths.has(url.pathname)) return handleForms(request, env, fetch, ctx);
    return env.ASSETS.fetch(request);
  },
};
