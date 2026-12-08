import { notify } from './notifications.js';
const topic = { required: ['email','message','subject','reason'] };
const sources = new Map([
  ['home', { required: ['email','message'], newsletter: true }],
  ['partners', { required: ['email','profile','budget','format','contact','location','idea'], optional: ['company','phone','date'] }],
  ['events', { required: ['email'], newsletter: true }],
  ['guides', { required: ['email','message','reason'] }],
  ['worlds', { required: ['email','message','reason'], optional: ['company'], newsletter: true }],
  ['story', { ...topic, newsletter: true }],
  ...['more-people','more-finds','more-lifestyle','more-culture','more-connection'].map(name => [name, topic]),
]);
const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
const turnstileErrors = new Set([
  'missing-input-secret', 'invalid-input-secret', 'missing-input-response',
  'invalid-input-response', 'bad-request', 'timeout-or-duplicate', 'internal-error',
]);
const storageError = 'Δεν επιβεβαιώθηκε η αποθήκευση. Τα στοιχεία σου παραμένουν στη φόρμα· δοκίμασε ξανά.';
export const formsReady = env => Boolean(env.FORMS_ENABLED === 'true' && env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY?.trim() && env.TURNSTILE_SECRET_KEY?.trim() && env.TURNSTILE_SITE_KEY);
export async function handleForms(request, env, fetcher = fetch, ctx, publicContactOnly = false) {
  const url = new URL(request.url);
  const enabled = formsReady(env) && (!env.FORMS_PREVIEW_HOST || url.hostname === env.FORMS_PREVIEW_HOST);
  if (url.pathname === '/api/forms/config' && request.method === 'GET') {
    return json({ enabled, siteKey: enabled ? env.TURNSTILE_SITE_KEY : null });
  }
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  if (!enabled) return json({ error: 'Η αποστολή δεν είναι διαθέσιμη ακόμη. Δοκίμασε αργότερα.' }, 503);
  if (request.headers.get('Origin') !== url.origin) return json({ error: 'Μη επιτρεπτή προέλευση.' }, 403);
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) return json({ error: 'Invalid content type' }, 415);
  let body;
  try {
    // Bound streamed bodies too; Content-Length is optional and not trusted.
    const reader = request.body?.getReader();
    if (!reader) throw Error();
    const chunks = []; let size = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 24000) { await reader.cancel(); return json({ error: 'Το μήνυμα είναι πολύ μεγάλο.' }, 413); }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size); let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    body = JSON.parse(new TextDecoder().decode(bytes));
  } catch { return json({ error: 'Μη έγκυρα στοιχεία.' }, 400); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ error: 'Μη έγκυρα στοιχεία.' }, 400);
  const { fields, source, id, token } = body;
  if (!fields || typeof fields !== 'object' || Array.isArray(fields) || !sources.has(source) || typeof id !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id || '') ||
      body.terms !== true || typeof body.newsletter !== 'boolean' || typeof token !== 'string' || token.length > 2048) {
    return json({ error: 'Έλεγξε τα στοιχεία και τους όρους υποβολής.' }, 400);
  }
  const schema = sources.get(source);
  if (publicContactOnly && source !== 'partners') return json({ error: 'Αυτή η φόρμα δεν είναι διαθέσιμη.' }, 403);
  if (!env.FORMS_PREVIEW_HOST && url.hostname === 'more-drama.gr' && body.newsletter) {
    return json({ error: 'Για το newsletter χρησιμοποίησε τη φόρμα εγγραφής.' }, 400);
  }
  if (body.newsletter && !schema.newsletter) return json({ error: 'Η φόρμα δεν περιλαμβάνει επιλογή newsletter.' }, 400);
  const allowed = new Set([...schema.required, ...(schema.optional || [])]);
  const clean = {};
  for (const [key, value] of Object.entries(fields)) {
    if (!allowed.has(key) || typeof value !== 'string' || value.length > (['message','idea'].includes(key) ? 6000 : 254)) return json({ error: 'Μη έγκυρο πεδίο.' }, 400);
    clean[key] = value.trim();
  }
  const email = clean.email?.toLowerCase();
  const newsletterOnly = source === 'events';
  if (!email || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email) || (newsletterOnly && !body.newsletter) ||
      schema.required.some(key => !clean[key])) {
    return json({ error: 'Συμπλήρωσε όλα τα απαραίτητα πεδία και έγκυρο email.' }, 400);
  }
  const suppliedKey = env.SUPABASE_SERVICE_ROLE_KEY.trim();
  // Supabase's secret keys have no whitespace. Remove line breaks from a pasted key.
  const storageKey = suppliedKey.startsWith('sb_secret_') ? suppliedKey.replace(/[\s\u200B]/gu, '') : suppliedKey;
  const modernKey = storageKey.startsWith('sb_secret_');
  const keyType = modernKey ? 'secret' : storageKey.startsWith('sb_publishable_') ? 'publishable' : 'legacy-or-unrecognized';
  let stage = 'turnstile';
  try {
    const verification = await fetcher('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret: env.TURNSTILE_SECRET_KEY.trim(), response: token }), signal: AbortSignal.timeout(10000),
    });
    const check = await verification.json();
    if (!verification.ok || check.success !== true || check.hostname !== url.hostname || check.action !== 'form_submit') {
      const codes = Array.isArray(check['error-codes']) ? check['error-codes'].filter(code => turnstileErrors.has(code)) : [];
      console.warn('Turnstile verification rejected', {
        status: verification.status,
        codes,
        hostnameMatches: check.hostname === url.hostname,
        actionMatches: check.action === 'form_submit',
      });
      return json({ error: 'Επανάλαβε τον έλεγχο ασφαλείας.' }, 403);
    }
    stage = 'supabase-insert';
    const table = `${env.SUPABASE_URL.replace(/\/$/, '')}/rest/v1/form_requests`;
    const headers = {
      apikey: storageKey,
      ...(modernKey ? {} : { Authorization: `Bearer ${storageKey}` }),
      'User-Agent': 'more-drama-forms/1.0',
      'Content-Type': 'application/json',
    };
    const row = { id: id.toLowerCase(), source, form_type: newsletterOnly ? 'newsletter' : 'contact', email,
      fields: clean, terms_version: '2026-12-07-contact-v2', newsletter_requested: body.newsletter,
      newsletter_status: body.newsletter ? 'pending_confirmation' : 'not_requested' };
    const saved = await fetcher(`${table}?select=id&on_conflict=id`, {
      method: 'POST', headers: { ...headers, Prefer: 'resolution=ignore-duplicates,return=representation' },
      body: JSON.stringify(row),
      signal: AbortSignal.timeout(10000),
    });
    if (!saved.ok) {
      const problem = await saved.json().catch(() => null);
      const code = saved.headers.get('sb-error-code') || problem?.code;
      console.warn('Supabase form insert rejected', {
        status: saved.status,
        keyType,
        code: typeof code === 'string' && /^(?:[0-9A-Z]{5}|PGRST[0-9A-Z]{3}|UNAUTHORIZED_[A-Z_]{1,48})$/.test(code) ? code : undefined,
      });
      return json({ error: storageError }, 503);
    }
    // A conflict returns no inserted rows. Never send on a duplicate request.
    if (env.FORM_MAIL) {
      stage = 'supabase-insert-response';
      const inserted = await saved.json();
      if (inserted[0]?.id === row.id) {
        const task = notify(env, row, table, headers, fetcher);
        if (ctx) ctx.waitUntil(task);
        else await task;
      }
    }
    return json({ ok: true, reference: id, message: newsletterOnly
      ? 'Το αίτημα εγγραφής αποθηκεύτηκε. Η συνδρομή δεν έχει ενεργοποιηθεί ακόμη.'
      : 'Το μήνυμά σου αποθηκεύτηκε. Ευχαριστούμε! Θα επικοινωνήσουμε στο email σου.' });
  } catch {
    console.warn('Contact form provider request failed', {
      stage,
      keyType,
      keyIsHeaderSafe: /^[\x21-\x7e]+$/.test(storageKey),
    });
    return json({ error: storageError }, 503);
  }
}
