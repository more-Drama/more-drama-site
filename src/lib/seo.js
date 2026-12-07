export const SITE_ORIGIN = 'https://more-drama.gr';
export const NEWSLETTER_PATH = '/newsletter/';
export const CONTACT_PATH = '/contact/';

export function sitemap(paths, method = 'GET') {
  const entries = paths.map(path => `  <url><loc>${SITE_ORIGIN}${path}</loc></url>`).join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
  return new Response(method === 'HEAD' ? null : xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
}
