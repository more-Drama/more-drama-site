const timeZone = 'Europe/Athens';
const maxPicks = 3;

export function eligibleEvent(event) {
  return event.source?.trim() && !event.verify?.trim()
    && !event.id.startsWith('oneiroupoli-programma-');
}

// Η σειρά της σύνταξης έχει προτεραιότητα για το συγκεκριμένο τριήμερο.
export function selectWeekendPicks(events, editions, firstDate, lastDate) {
  const available = new Map(events.filter(eligibleEvent).map(event => [event.id, event]));
  const picks = [];
  for (const { picks: choices } of editions) {
    for (const { eventId } of choices) {
      const event = available.get(eventId);
      if (!event || event.date < firstDate || event.date > lastDate) continue;
      picks.push(event);
      available.delete(eventId);
      if (picks.length === maxPicks) return picks;
    }
  }
  return picks;
}

function stillAvailable(event, today, time) {
  if (event.date !== today) return event.date > today;
  // Όταν αναφέρεται μόνο η έναρξη, προτείνουμε την εκδήλωση μέχρι τότε.
  const hours = event.time?.match(/\b\d{1,2}:\d{2}\b/g);
  return !hours || hours.at(-1).padStart(5, '0') > time;
}

export function homeSelection(events, editions, now = new Date()) {
  const today = now.toLocaleDateString('sv-SE', { timeZone });
  const time = now.toLocaleTimeString('sv-SE', { timeZone, hour: '2-digit', minute: '2-digit' });
  const date = new Date(today + 'T12:00:00Z');
  const untilSunday = (7 - date.getUTCDay()) % 7;
  date.setUTCDate(date.getUTCDate() + untilSunday);
  const sunday = date.toISOString().slice(0, 10);
  date.setUTCDate(date.getUTCDate() - 2);
  const friday = date.toISOString().slice(0, 10);
  const inWeekend = event => event.date >= friday && event.date <= sunday;
  const upcoming = events.filter(event => eligibleEvent(event) && stillAvailable(event, today, time));
  // Η πρώτη θέση μπορεί να καλύπτει και την αλλαγή εβδομάδας. Οι ώρες είναι τοπικές Ελλάδας.
  const localNow = `${today}T${time}`;
  const featured = editions.find(({ featured }) =>
    featured && featured.from <= localNow && localNow < featured.until
  )?.featured;
  const first = featured && upcoming.find(event => event.id === featured.eventId);
  const picks = first ? [first] : [];
  const editorial = selectWeekendPicks(upcoming, editions, friday, sunday);
  // Η ατζέντα είναι ήδη ταξινομημένη χρονολογικά.
  for (const event of [...editorial, ...upcoming.filter(inWeekend), ...upcoming]) {
    if (picks.length === maxPicks) break;
    if (!picks.some(pick => pick.id === event.id)) picks.push(event);
  }
  const weekendOnly = picks.length > 0 && picks.every(inWeekend);
  return { picks, weekendOnly, today };
}
