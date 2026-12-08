import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleForms } from '../worker/forms.js';
import worker from '../worker/index.js';
const env = { FORMS_ENABLED:'true', SUPABASE_URL:'https://example.supabase.co', SUPABASE_SERVICE_ROLE_KEY:'server-secret', TURNSTILE_SITE_KEY:'public-key', TURNSTILE_SECRET_KEY:'captcha-secret' };
const payload = () => ({ id:crypto.randomUUID(),source:'partners',terms:true,newsletter:false,token:'token',fields:{email:'TEST@example.com',profile:'Ιδιώτης',budget:'150–300€',format:'Εκδήλωση',contact:'Test',location:'Δράμα',idea:'Μια εκδήλωση',date:'2027-03-01',phone:'',company:''} });
const req = (body, origin='https://more-drama.gr') => new Request('https://more-drama.gr/api/forms',{ method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body) });
const validToken = () => Response.json({success:true,hostname:'more-drama.gr',action:'form_submit'});
for (const mode of ['insert', 'duplicate', 'mail failure', 'db failure']) {
 test('Gmail notification after storage — ' + mode, async () => {
  const p = payload(), mails = [], updates = [];
  const send = async mail => {
   mails.push(mail);
   if (mode === 'mail failure') throw Error();
  };
  const result = await handleForms(req(p), {...env, FORM_MAIL:{send}}, async (url, options) => {
   if (url.endsWith('siteverify')) return validToken();
   if (options.method === 'PATCH') {
    updates.push(JSON.parse(options.body).notification_status);
    return new Response(null, { status:204 });
   }
   if (mode === 'db failure') return new Response(null, {status:503});
   return Response.json(mode === 'duplicate' ? [] : [{id:p.id}]);
  });
  assert.equal(result.status, mode === 'db failure' ? 503 : 200);
  if (['duplicate','db failure'].includes(mode)) {
   assert.equal(mails.length, 0);
   assert.equal(updates.length, 0);
   return;
  }
  assert.equal(mails.length, 1);
  assert.equal(mails[0].to, 'moredrama.gr@gmail.com');
  assert.equal(mails[0].replyTo, p.fields.email.toLowerCase());
  assert.equal(mails[0].html, undefined);
  for (const value of Object.values(p.fields)) assert.ok(mails[0].text.includes(value));
  assert.deepEqual(updates, [mode === 'mail failure' ? 'failed' : 'sent']);
 });
}
test('rejects delimiters and header injection in reply email', async () => {
 for (const value of ['a,b@example.com', 'a@example.com\r\ncc:other@example.com']) {
  const p = payload(); p.fields.email = value;
  assert.equal((await handleForms(req(p),env,()=>assert.fail())).status, 400);
 }
});
test('preview requires a password and accepts forms only at the configured hostname', async () => {
 const preview = {...env, FORMS_PREVIEW_HOST:'preview.example.com', PUBLIC:'true'};
 const config = new Request('https://preview.example.com/api/forms/config');
 assert.equal((await worker.fetch(config, preview)).status, 503);
 assert.equal((await worker.fetch(config, {...preview, PREVIEW_PASSWORD:'example'})).status, 401);
 const auth = new Request(config, {headers:{Authorization:'Basic '+btoa('more:example')}});
 assert.equal((await (await worker.fetch(auth, {...preview, PREVIEW_PASSWORD:'example'})).json()).enabled, true);
 const other = new Request('https://more-drama.gr/api/forms/config');
 assert.deepEqual(await (await handleForms(other, preview)).json(), {enabled:false,siteKey:null});
 assert.equal((await handleForms(req(payload()), preview)).status, 503);
});
test('stores all form fields privately before reporting success', async()=>{
 let stored; let calls=0;
 const result=await handleForms(req(payload()),env,async(url,options)=>{ calls++;if(calls===1)return validToken();stored=JSON.parse(options.body);assert.equal(options.headers.apikey,'server-secret');return new Response(null,{status:201}); });
 assert.equal(result.status,200);assert.equal(stored.email,'test@example.com');assert.equal(stored.fields.budget,'150–300€');assert.equal(stored.fields.date,'2027-03-01');assert.equal(stored.newsletter_status,'not_requested');assert.equal(calls,2);
});
test('storage errors never claim success or disclose provider error',async()=>{
 let n=0; const r=await handleForms(req(payload()),env,async()=>++n===1?validToken():new Response('private provider error',{status:500}));
 assert.equal(r.status,503);assert.equal((await r.json()).ok,undefined);
});
test('new Supabase secret keys remove pasted whitespace and use apikey without a JWT Authorization header',async()=>{
 let n=0;
 const r=await handleForms(req(payload()),{...env,SUPABASE_SERVICE_ROLE_KEY:'sb_secret_\n test'},async(url,options)=>{
  if(++n===1)return validToken();
  assert.equal(options.headers.apikey,'sb_secret_test');
  assert.equal(options.headers.Authorization,undefined);
  return new Response(null,{status:201});
 });
 assert.equal(r.status,200);assert.equal(n,2);
});
test('invalid security token cannot reach storage',async()=>{
 let n=0;const r=await handleForms(req(payload()),env,async()=>{n++;return Response.json({success:false});});assert.equal(r.status,403);assert.equal(n,1);
});
test('wrong hostname or action cannot reach storage',async()=>{
 for(const check of [{hostname:'evil.test',action:'form_submit'},{hostname:'more-drama.gr',action:'login'}]){
  let n=0;const r=await handleForms(req(payload()),env,async()=>{n++;return Response.json({success:true,...check});});assert.equal(r.status,403);assert.equal(n,1);
 }
});
test('cross origin, missing consent, missing required field and unexpected field rejected',async()=>{
 const never=()=>{throw Error('must not fetch')};
 assert.equal((await handleForms(req(payload(),'https://evil.test'),env,never)).status,403);
 for(const change of [p=>p.terms=false,p=>p.fields.contact='',p=>p.fields.email='bad',p=>p.fields.admin='true',p=>p.fields.idea='']){const p=payload();change(p);assert.equal((await handleForms(req(p),env,never)).status,400);}
});
test('body size bound works without Content-Length',async()=>{const p=payload();p.fields.idea='α'.repeat(24000);assert.equal((await handleForms(req(p),env)).status,413);});
test('newsletter interest remains pending confirmation',async()=>{
 const p=payload();p.source='events';p.fields={email:'test@example.com'};p.newsletter=true;let n=0,stored;
 const host = 'preview.example.com';
 const url = `https://${host}`;
 const request = new Request(`${url}/api/forms`, { method:'POST', headers:{Origin:url,'Content-Type':'application/json'}, body:JSON.stringify(p) });
 await handleForms(request,{...env, FORMS_PREVIEW_HOST:host},async(url,options)=>{if(++n===1)return Response.json({success:true,hostname:host,action:'form_submit'});stored=JSON.parse(options.body);return new Response(null,{status:201});});assert.equal(stored.newsletter_status,'pending_confirmation');assert.equal(stored.form_type,'newsletter');
});
test('public contact accepts only the contact page source and keeps signup in Flodesk',async()=>{
 const never = () => assert.fail('an unsupported submission reached a provider');
 const p = {...payload(), source:'home', fields:{email:'test@example.com',message:'test'}};
 assert.equal((await handleForms(req(p),env,never,undefined,true)).status,403);
 assert.equal((await handleForms(req({...p,newsletter:true}),env,never)).status,400);
});
test('unconfigured service fails closed; config exposes no secrets',async()=>{
 assert.equal((await handleForms(req(payload()),{})).status,503);
 const r=await handleForms(new Request('https://more-drama.gr/api/forms/config'),env);assert.deepEqual(await r.json(),{enabled:true,siteKey:'public-key'});
});
test('no listing endpoint and preview gate also protects API',async()=>{
 assert.equal((await handleForms(new Request('https://more-drama.gr/api/forms'),env)).status,405);
 assert.equal((await worker.fetch(req(payload()),{...env,PREVIEW_PASSWORD:'preview'})).status,401);
});
test('retries use database conflict protection',async()=>{
 let n=0;await handleForms(req(payload()),env,async(url,options)=>{if(++n===1)return validToken();assert.match(url,/on_conflict=id$/);assert.match(options.headers.Prefer,/ignore-duplicates/);return new Response(null,{status:201});});assert.equal(n,2);
});
