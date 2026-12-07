import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from 'cheerio';
import { readdirSync, readFileSync } from 'node:fs';
import { handleForms } from '../worker/forms.js';
const htmlFiles = readdirSync('dist', { recursive:true }).filter(p=>p.endsWith('.html'));
const supported = new Set(['email','message','idea','contact','company','phone','location','date','profile','budget','format','subject','reason','terms','newsletter']);
const env = {
 FORMS_ENABLED: 'true', FORMS_PREVIEW_HOST: 'preview.example.com',
 SUPABASE_URL: 'https://database.example.com', SUPABASE_SERVICE_ROLE_KEY: 'test',
 TURNSTILE_SECRET_KEY: 'test', TURNSTILE_SITE_KEY: 'test',
};

// Build requests from the generated controls so new forms and field changes
// must also pass the server checks. Neither provider is contacted here.
for (const path of htmlFiles) {
 const $ = load(readFileSync(`dist/${path}`, 'utf8'));
 for (const el of $('form[data-intake]')) {
  const form = $(el);
  test(`contact form fields and separate newsletter link — ${path}`, async () => {
   const source = form.attr('data-intake');
   assert.match(form.text(), /έως 6 μήνες από την υποβολή/);
   for (const input of form.find('textarea,input:not([type=radio],[type=checkbox])')) {
    const value = {email:'test@example.com', date:'2027-03-20', phone:'0000000000'}[$(input).attr('name')];
    $(input).val(value || 'Δοκιμή');
   }
   for (const select of form.find('select')) {
    const options = $(select).find('option:not([disabled])');
    options.removeAttr('selected').filter((_, o) => Boolean($(o).val())).first().attr('selected', '');
   }
   const fields = Object.fromEntries(form.serializeArray().map(({name,value}) => [name,value]));
   delete fields.terms;
   assert.equal(form.find('[name=newsletter]').length, 0);
   if (['home', 'story', 'worlds'].includes(source)) {
    assert.equal(form.next().find('a[href="/newsletter/"]').length, 1);
   }
   async function check(fields, expected) {
    let stored;
    const origin = 'https://' + env.FORMS_PREVIEW_HOST;
    const request = new Request(origin + '/api/forms', {
     method: 'POST', headers: {'Content-Type':'application/json', Origin:origin},
     body: JSON.stringify({id:crypto.randomUUID(), source, fields, newsletter:false, terms:true, token:'test'})
    });
    const response = await handleForms(request, env, async (url, init) => {
     if (url.endsWith('/siteverify')) return Response.json({success:true, action:'form_submit',hostname:env.FORMS_PREVIEW_HOST});
     stored = JSON.parse(init.body);
     return new Response(null, {status:201});
    });
    assert.equal(response.status, expected);
    if (expected !== 200) return assert.equal(stored, undefined);
    assert.deepEqual(stored.fields, fields);
    assert.equal(stored.email, fields.email);
    assert.equal(stored.source, source);
    assert.equal(stored.newsletter_requested, false);
    assert.equal(stored.newsletter_status, 'not_requested');
    assert.equal(stored.terms_version, '2026-12-07-contact-v2');
   }
   await check(fields, 200);
   for (const choice of form.find('input[type=radio],option:not([disabled])')) {
    const value = $(choice).val();
    const key = $(choice).closest('[name]').attr('name');
    if (value) await check({...fields, [key]:value}, 200);
   }
   for (const control of form.find('[required]:not([type=checkbox])')) {
    await check({...fields, [$(control).attr('name')]:''}, 400);
   }
  });
 }
}
test('both newsletter entry points embed Flodesk without the intake Worker', () => {
 for (const path of htmlFiles) {
  const $ = load(readFileSync(`dist/${path}`, 'utf8'));
  const newsletter = ['events/index.html', 'newsletter/index.html'].includes(path);
  assert.equal($('script[src="/newsletter.js"]').length, Number(newsletter), path);
  assert.equal($('[id^="fd-form-"]').length, Number(newsletter), path);
  if (newsletter) {
   assert.equal($('form[data-intake], script[src="/form-intake.js"]').length, 0);
   assert.match($('details').text(), /Flodesk/);
  }
 }
});
test('all rendered forms preserve named fields and use shared handler',()=>{
 let count=0;
 for(const path of htmlFiles){
  const $=load(readFileSync(`dist/${path}`,'utf8'));
  $('form').filter((_,f)=>$(f).find('input[type=email]').length>0).each((_,f)=>{
   count++;
   assert.ok($(f).attr('data-intake'),path);
   assert.equal($('script[src="/form-intake.js"]').length,1,path);
   $(f).find('input,select,textarea').each((_,e)=>assert.ok(supported.has($(e).attr('name')),`${path}: unnamed or unsupported field`));
   assert.equal($(f).find('[name=terms][required]').length,1,path);
   assert.equal($(f).find('[name=email][required]').length,1,path);
   assert.ok(!$(f).text().includes('δεν αποθηκεύονται'),path);
   assert.doesNotMatch($(f).find('[name=terms]').closest('label').text(), /τους χρήση|δοκιμαστικής/, path);
  });
 }
 assert.ok(count>=9,`only ${count} forms`);
});
test('partner form preserves its exact fields, options and optional fields',()=>{
 const $=load(readFileSync('dist/contact/index.html','utf8'));
 assert.equal($('form [name=profile] option').length,7);
 assert.equal($('form [name=budget] option').length,6);
 assert.equal($('form [name=format] option').length,12);
 for(const name of ['phone','company','date'])assert.equal($(`form [name=${name}]`).attr('required'),undefined);
 for(const name of ['contact','email','location','idea','profile','budget','format'])assert.notEqual($(`form [name=${name}]`).attr('required'),undefined);
});
