import assert from 'node:assert/strict';
import { test } from 'node:test';
import { eleftheriaEvents, eleftheriaHtml } from '../src/lib/eleftheria-agenda.mjs';
test('the 26 poster entries become unique calendar records, one per activity', () => {
  const all = eleftheriaEvents();
  assert.equal(all.length,26);
  assert.equal(new Set(all.map(e=>e.id)).size,26);
  assert.equal(all.filter(e=>e.endDate).length,7);
  assert.equal(all.filter(e=>e.schedule).length,5);
  assert.ok(all.every(e=>e.source && e.article && e.price==='Δωρεάν'));
  const theatre=all.find(e=>e.title.includes('Ραδιοφωνικά'));
  assert.equal(theatre.date,'2026-12-20');
  assert.equal(theatre.time,'20:30');
});
test('multi-day entries include interior days and expire after the last date', () => {
  const all=eleftheriaEvents();
  const on=d=>all.filter(e=>e.date<=d && (e.endDate||e.date)>=d);
  assert.ok(on('2026-12-18').some(e=>e.title.includes('Έκθεση φωτογραφίας')));
  assert.ok(on('2026-12-20').some(e=>e.title.includes('Γευσιγνωσία')));
  assert.ok(!on('2026-12-23').some(e=>e.title.includes('Έκθεση φωτογραφίας')));
  assert.ok(on('2027-01-03').some(e=>e.title.includes('Oenops')));
  assert.equal(on('2027-01-04').length,0);
  assert.match(eleftheriaHtml('2026-12-18'),/Έκθεση φωτογραφίας/);
  assert.match(eleftheriaHtml('2026-12-18'),/Δωρεάν συμμετοχή σε όλες τις δράσεις/);
});
test('the "next days" box shows only what falls in the window', () => {
  const soon = eleftheriaHtml('2026-12-21', 3);
  assert.match(soon, /Τις επόμενες 3 μέρες στην Ελευθερία/);
  assert.match(soon, /Ωδή στην ποίηση/);
  assert.match(soon, /Η τυχερή μου μέρα/);
  assert.match(soon, /Η ιστορία ενός κτιρίου/);
  assert.doesNotMatch(soon, /Εργαστήριο κολάζ/);
  assert.match(soon, /Χειροποίητου|χειροποίητου/);
  assert.doesNotMatch(soon, /id="programma-eleftherias"/);
  assert.match(eleftheriaHtml('2027-01-04', 3), /Δεν υπάρχει δράση/);
});
