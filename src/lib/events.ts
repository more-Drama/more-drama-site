import eventsData from '../data/events.json';
import programData from '../data/oneiroupoli-2026.json';
import { eligibleEvent } from './weekend.mjs';
import { eleftheriaEvents } from './eleftheria-agenda.mjs';

export type EventItem = { id: string; date: string; endDate?: string; time?: string; schedule?: string; title: string; place: string; price: string; organizer?: string; desc: string; source?: string; verify?: string; christmas?: boolean; article?: { title: string; href: string } };
export const DOW = ['Κυριακή', 'Δευτέρα', 'Τρίτη', 'Τετάρτη', 'Πέμπτη', 'Παρασκευή', 'Σάββατο'];
export const MONTHS = ['Ιανουαρίου', 'Φεβρουαρίου', 'Μαρτίου', 'Απριλίου', 'Μαΐου', 'Ιουνίου', 'Ιουλίου', 'Αυγούστου', 'Σεπτεμβρίου', 'Οκτωβρίου', 'Νοεμβρίου', 'Δεκεμβρίου'];
// Το επίσημο πρόγραμμα της Ονειρούπολης ζει στο src/data/oneiroupoli-2026.json.
// Από εκεί βγαίνουν αυτόματα: μία καταχώριση ατζέντας ανά ημέρα, ξεχωριστές για τα μεγάλα (highlight)
// και τις παράλληλες εκδηλώσεις, καθώς και τα κουτιά «αυτή την εβδομάδα» στα άρθρα.
type ProgramItem = { date: string; time: string; place: string; text: string; title?: string; highlight?: boolean; parallel?: boolean };
export const PROGRAM_URL = '/culture/programma-oneiroupolis-drama/';
export const program = programData as ProgramItem[];
const slugTime = (t: string) => t.replace(/[^0-9]/g, '').slice(0, 4);
export const manual = (eventsData as EventItem[]).filter(event => event.source?.trim() && !event.verify?.trim());
const programEvents: EventItem[] = [];
for (const date of [...new Set(program.filter(p => !p.parallel).map(p => p.date))]) {
  const day = program.filter(p => p.date === date && !p.parallel);
  programEvents.push({
    id: `oneiroupoli-programma-${date}`, date, time: day[0].time.slice(0, 5), title: 'Ονειρούπολη: το πρόγραμμα της ημέρας',
    place: 'Πλατεία Ελευθερίας & Δημοτικός Κήπος', price: 'Δωρεάν', organizer: 'Δήμος Δράμας', christmas: true,
    desc: day.map(p => `${p.time} · ${p.text}`).join(' '),
    source: 'Επίσημο πρόγραμμα Ονειρούπολης 2026–2027', article: { title: 'Πρόγραμμα Ονειρούπολης 2026–2027', href: PROGRAM_URL },
  });
}
for (const p of program.filter(p => p.title)) {
  // Μόνο καταχωρίσεις με christmas είναι η ίδια εκδήλωση. Μια άσχετη με ίδια μέρα και ώρα (π.χ. Προσοτσάνη 31/12) δεν κρύβει το πρόγραμμα.
  if (manual.some(e => e.christmas && e.date === p.date && e.time === p.time)) continue;
  programEvents.push({
    id: `oneiroupoli-${p.date}-${slugTime(p.time)}${p.parallel ? '-p' + program.filter(q => q.parallel && q.date === p.date).indexOf(p) : ''}`,
    date: p.date, time: p.time, title: p.title!, place: p.place, price: 'Δωρεάν', organizer: p.parallel ? 'Παράλληλη εκδήλωση της Ονειρούπολης' : 'Δήμος Δράμας',
    desc: p.text, christmas: true, source: 'Επίσημο πρόγραμμα Ονειρούπολης 2026–2027', article: { title: 'Πρόγραμμα Ονειρούπολης 2026–2027', href: PROGRAM_URL },
  });
}
export const allEvents = [...manual, ...programEvents, ...eleftheriaEvents()].sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
export function eventDateLabel(e: EventItem) {
  const start = eventParts(e).long;
  return e.endDate && e.endDate !== e.date ? `${start} – ${eventParts({ ...e, date: e.endDate }).long}` : start;
}
export function eventParts(e: EventItem) {
  const [y, m, d] = e.date.split('-').map(Number);
  const dow = DOW[new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay()];
  return { day: String(d), month: String(m).padStart(2, '0'), dow, long: `${dow} ${d} ${MONTHS[m - 1]}` };
}

// The daily schedule groups many activities and is not an individual event.
export const individualEvents = allEvents.filter(eligibleEvent);
const ids = new Set<string>();
for (const event of allEvents) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(event.id) || ids.has(event.id)) {
    throw new Error(`Invalid or duplicate event id: ${event.id}`);
  }
  ids.add(event.id);
}
export function eventUrl(event: EventItem) {
  return eligibleEvent(event) ? `/events/${event.id}/` : `/event/?id=${event.id}`;
}
