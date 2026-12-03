// Τραβά το εβδομαδιαίο πρόγραμμα του κινηματογράφου Ολύμπια (Δράμα) από το freecinema.gr
// και γράφει το src/data/olympia.json. Το τρέχει κάθε μέρα το GitHub Action «Πρόγραμμα Ολύμπια»
// και κάνει commit μόνο αν άλλαξε κάτι. Χειροκίνητα: node scripts/update-olympia.mjs
// Η κινηματογραφική εβδομάδα στην Ελλάδα ξεκινά Πέμπτη και τελειώνει Τετάρτη.
import { load } from 'cheerio';
import { readFileSync, writeFileSync } from 'node:fs';

const SOURCE = 'https://freecinema.gr/cinemas/%CE%BF%CE%BB%CF%85%CE%BC%CF%80%CE%B9%CE%B1/';
const OUT = new URL('../src/data/olympia.json', import.meta.url);
// Σειρά ημερών της κινηματογραφικής εβδομάδας: Πέμπτη (0) έως Τετάρτη (6).
const DAYS = ['πεμ', 'παρ', 'σαβ', 'κυρ', 'δευ', 'τρι', 'τετ'];
const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const dayIndex = s => DAYS.indexOf(norm(s).slice(0, 3));

const athensToday = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Athens' });
const addDays = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
// Η Πέμπτη με την οποία ξεκινά η τρέχουσα κινηματογραφική εβδομάδα.
function weekStart(today) { const dow = new Date(today + 'T12:00:00Z').getUTCDay(); return addDays(today, -((dow + 3) % 7)); }

// «Πεμ-Σαβ & Δευ-Τετ 17:30 / Κυρ 11:30» → { 0: ['17:30'], 1: ['17:30'], ..., 3: ['11:30'] }
export function parseSchedule(text) {
  const out = {};
  let ok = true;
  for (const part of text.split('/').map(s => s.trim()).filter(Boolean)) {
    const times = [...part.matchAll(/(\d{1,2})[:.](\d{2})/g)].map(m => `${m[1].padStart(2, '0')}:${m[2]}`);
    const spec = part.replace(/\d{1,2}[:.]\d{2}.*$/, '').trim();
    if (!times.length) { ok = false; continue; }
    let days = [];
    if (!spec || /καθημεριν|ολη|όλη/i.test(spec)) days = [0, 1, 2, 3, 4, 5, 6];
    else for (const chunk of spec.split(/[&,]|\bκαι\b/).map(s => s.trim()).filter(Boolean)) {
      const [a, b] = chunk.split(/\s*[-–]\s*/);
      const i = dayIndex(a), j = b ? dayIndex(b) : i;
      if (i < 0 || j < 0) { ok = false; continue; }
      for (let k = i; ; k = (k + 1) % 7) { days.push(k); if (k === j) break; }
    }
    for (const d of days) out[d] = [...new Set([...(out[d] || []), ...times])].sort();
  }
  return { days: out, ok };
}

async function main() {
  const res = await fetch(SOURCE, { headers: { 'user-agent': 'more-drama-site (programme box)' } });
  if (!res.ok) throw new Error(`freecinema: HTTP ${res.status}`);
  const $ = load(await res.text());
  if (!/ΔΡΑΜΑ/.test($('.cinema-details').text())) throw new Error('Η σελίδα δεν είναι πια το Ολύμπια της Δράμας');
  const start = weekStart(athensToday());
  const films = [];
  $('.item-theater-movie').each((_, el) => {
    const box = $(el);
    const title = box.find('hgroup h2').text().replace(/\s+/g, ' ').trim();
    const original = box.find('hgroup h3').text().replace(/^\(|\)$/g, '').trim() || undefined;
    const info = {};
    box.find('ul li').each((_, li) => { const k = $(li).find('span').text(); info[k] = $(li).text().replace(k, '').trim(); });
    const schedule = box.find('.item-theater p').map((_, p) => $(p).text().trim()).get().join(' / ');
    if (!title || !schedule) return;
    const { days, ok } = parseSchedule(schedule);
    const shows = {};
    for (const [i, times] of Object.entries(days)) shows[addDays(start, +i)] = times;
    films.push({ title, original, genre: info['ΕΙΔΟΣ:'], duration: info['ΔΙΑΡΚΕΙΑ:']?.replace(/'/g, '′'), schedule, shows, ...(ok ? {} : { unparsed: true }) });
  });
  if (!films.length) throw new Error('Δεν βρέθηκαν ταινίες. Άλλαξε η σελίδα;');
  const prev = (() => { try { return JSON.parse(readFileSync(OUT, 'utf8')); } catch { return null; } })();
  const data = { source: SOURCE, weekStart: start, weekEnd: addDays(start, 6), films };
  // Αν δεν άλλαξε τίποτα, δεν ξαναγράφουμε (ώστε να μη γίνεται άσκοπο commit).
  if (prev && JSON.stringify({ ...prev, checked: undefined }) === JSON.stringify(data)) { console.log('Καμία αλλαγή.'); return; }
  writeFileSync(OUT, JSON.stringify({ ...data, checked: athensToday() }, null, 2) + '\n');
  console.log(`Ενημερώθηκε: ${films.length} ταινίες, εβδομάδα ${start} – ${addDays(start, 6)}.`);
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error(e.message); process.exit(1); });
