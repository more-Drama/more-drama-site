import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from 'cheerio';
import { readdirSync, readFileSync } from 'node:fs';
const htmlFiles = readdirSync('dist', { recursive:true }).filter(p=>p.endsWith('.html'));
const supported = new Set(['email','message','idea','contact','company','phone','location','date','profile','budget','format','subject','reason','terms','newsletter']);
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
 assert.ok(count>=10,`only ${count} forms`);
});
test('partner form preserves its exact fields, options and optional fields',()=>{
 const $=load(readFileSync('dist/preview/partners/index.html','utf8'));
 assert.equal($('form [name=profile] option').length,7);
 assert.equal($('form [name=budget] option').length,6);
 assert.equal($('form [name=format] option').length,12);
 for(const name of ['phone','company','date'])assert.equal($(`form [name=${name}]`).attr('required'),undefined);
 for(const name of ['contact','email','location','idea','profile','budget','format'])assert.notEqual($(`form [name=${name}]`).attr('required'),undefined);
});
