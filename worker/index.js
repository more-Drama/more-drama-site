import { formsReady, handleForms } from './forms.js';
import { CONTACT_PATH, NEWSLETTER_PATH, SITE_ORIGIN, sitemap } from '../src/lib/seo.js';
// Password gate for the private preview. Fails closed: without PREVIEW_PASSWORD
// nobody gets in, unless PUBLIC is set to "true" when Vasiliki approves launch.
const headers = { 'Content-Type': 'text/plain; charset=utf-8', 'X-Robots-Tag': 'noindex' };
const publicHost = new URL(SITE_ORIGIN).hostname;
const publicNewsletterPaths = new Set([NEWSLETTER_PATH.slice(0, -1), NEWSLETTER_PATH, '/newsletter.js', '/media/more-drama-logo-white-color.png', '/favicon.ico']);
const intakePaths = new Set(['/api/forms', '/api/forms/config']);
const contactPagePaths = new Set([CONTACT_PATH.slice(0, -1), CONTACT_PATH]);
// These Oneiroupoli listings were merged into the organisers' event pages.
const mergedEventIds = new Map([
  ['oneiroupoli-2026-12-19-1800-p2', 'christougenniatiki-giorti-mylopotamou-2026-12-19'],
  ['oneiroupoli-2026-12-26-1700', 'non-christmas-special-cine-alexandros-2026-12-26'],
]);
const publicContactAssets = new Set([
  '/form-intake.js',
  '/media/4ad7cb9f3c490269.ttf', '/media/ce3ff2cd19cea5ef.ttf', '/media/d72970860d190dd0.ttf',
  '/media/epicheirimatias-anoigei-katastima.png', '/media/more-partners-gyrisma-katastima.png',
  '/media/proetoimasia-ekdilosis-trapezi-karekles.png', '/media/schediasmos-paketou-provolis.png',
]);

function eventRedirectTarget(url) {
  const legacy = url.pathname === '/event/' || url.pathname === '/event';
  const id = legacy ? url.searchParams.get('id') : /^\/events\/([^/]+)\/?$/.exec(url.pathname)?.[1];
  // Only the shared detail page accepts arbitrary published IDs. Standalone
  // paths redirect exclusively on an exact match to a retired ID.
  const slug = mergedEventIds.get(id) ?? (legacy ? id : null);
  if (!slug || slug.startsWith('oneiroupoli-programma-') || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return null;
  const target = new URL(`/events/${slug}/`, SITE_ORIGIN);
  target.search = url.search;
  if (legacy) target.searchParams.delete('id');
  return target;
}

function publicPage(request, response, { contactOnly = false, analytics = false } = {}) {
  if (request.method !== 'GET' || !response.ok || !response.headers.get('Content-Type')?.includes('text/html')) return response;
  const rewriter = new HTMLRewriter()
    .on('meta[data-preview-robots]', { element: element => element.remove() });
  if (analytics) {
    rewriter.on('body', { element: element => {
      element.append('<script src="/analytics-consent.js" defer></script>', { html: true });
    } });
  }
  if (contactOnly) {
    rewriter
      .on('.mast .brand', { element: element => {
        element.setAttribute('href', CONTACT_PATH);
        element.setAttribute('aria-label', 'more Drama, επικοινωνία');
      } })
      .on('.mast nav', { element: element => element.setInnerContent(`<a href="${NEWSLETTER_PATH}">Newsletter</a>`, { html: true }) });
  }
  return rewriter.transform(response);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const read = request.method === 'GET' || request.method === 'HEAD';
    const onProduction = url.hostname === publicHost && !env.FORMS_PREVIEW_HOST;
    const publicSite = onProduction && env.PUBLIC === 'true';
    if (onProduction && url.protocol === 'http:') {
      url.protocol = 'https:';
      return Response.redirect(url.href, 308);
    }
    if (publicSite && read && /^\/culture\/xeimerina-ethima-drama\/?$/.test(url.pathname)) {
      url.pathname = '/culture/xeimerina-ethima-dodekaimerou-xoria-dramas-mpampougera-arapides-mpampinten/';
      return Response.redirect(url.href, 301);
    }
    // A view filter belongs to the same calendar. Retain dated deep links.
    if (publicSite && read && url.pathname === '/events/' && /^\?view=(week|weekend|month)$/.test(url.search)) {
      return Response.redirect(SITE_ORIGIN + '/events/#' + url.search.slice(1), 301);
    }
    if (publicSite && read && url.pathname.startsWith('/event')) {
      const target = eventRedirectTarget(url);
      if (target) {
        const page = await env.ASSETS.fetch(new Request(target, { method: 'HEAD' }));
        if (page.status === 200) return Response.redirect(target.href, 301);
      }
    }
    const publicContact = onProduction && env.PUBLIC_CONTACT === 'true' && formsReady(env) && env.FORM_MAIL?.send;
    if (onProduction && read && url.pathname === '/robots.txt') {
      const robots = `User-agent: *\nDisallow: /api/\nDisallow: /preview/\nSitemap: ${SITE_ORIGIN}/sitemap.xml\n`;
      return new Response(request.method === 'HEAD' ? null : robots, {
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }
    if (onProduction && read && url.pathname === '/sitemap.xml') {
      if (publicSite) return env.ASSETS.fetch(request);
      return sitemap(publicContact ? [NEWSLETTER_PATH, CONTACT_PATH] : [NEWSLETTER_PATH], request.method);
    }
    if (onProduction && read && publicNewsletterPaths.has(url.pathname)) {
      return publicPage(request, await env.ASSETS.fetch(request), { analytics: publicSite });
    }
    if (!publicSite && publicContact) {
      if (intakePaths.has(url.pathname)) return handleForms(request, env, fetch, ctx, true);
      if (read && publicContactAssets.has(url.pathname)) return env.ASSETS.fetch(request);
      if (read && contactPagePaths.has(url.pathname)) {
        return publicPage(request, await env.ASSETS.fetch(request), { contactOnly: true });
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
    const response = await env.ASSETS.fetch(request);
    if (publicSite) return publicPage(request, response, { analytics: true });
    const previewHeaders = new Headers(response.headers);
    previewHeaders.set('X-Robots-Tag', 'noindex, nofollow');
    previewHeaders.set('Cache-Control', 'private, no-store');
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers: previewHeaders });
  },
};
