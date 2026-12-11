// Η σειρά είναι editorial απόφαση. Δεν συμπληρώνουμε θέσεις με τυχαία events.
export function selectWeekendPicks(events, editions, firstDate, lastDate) {
  const seen = new Set();
  return editions.flatMap(edition => edition.picks)
    .map(pick => ({ pick, event: events.find(event => event.id === pick.eventId) }))
    .filter(({ event }) => event && event.date >= firstDate && event.date <= lastDate
      && event.source && !event.verify?.trim()
      && !event.id.startsWith('oneiroupoli-programma-'))
    .filter(({ event }) => {
      if (seen.has(event.id)) return false;
      seen.add(event.id);
      return true;
    })
    .slice(0, 3)
    .map(({ event }) => event);
}
