import { homeSelection } from './weekend.mjs';

const monthFormat = new Intl.DateTimeFormat('el-GR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const dayFormat = new Intl.DateTimeFormat('el-GR', { day: 'numeric', month: 'long', timeZone: 'UTC' });

export function weekendView({ events, editions }, now = new Date()) {
  const { picks, weekendOnly, today } = homeSelection(events, editions, now);
  const dates = picks.map(event => event.date).sort();
  const yearMonth = (dates[0] || today).slice(0, 7);
  const monthStart = new Date(yearMonth + '-01T12:00:00Z');
  const month = monthFormat.format(monthStart);
  const monthEnd = new Date(monthStart);
  monthEnd.setUTCMonth(monthStart.getUTCMonth() + 1, 0);
  let calendar = '<span></span>'.repeat((monthStart.getUTCDay() + 6) % 7);
  for (let day = 1; day <= monthEnd.getUTCDate(); day++) {
    const date = yearMonth + '-' + String(day).padStart(2, '0');
    if (dates.includes(date)) {
      const label = dayFormat.format(new Date(date + 'T12:00:00Z'));
      calendar += `<button class="day circ" data-date="${date}" data-label="${label}" aria-label="Εκδηλώσεις στις ${label}" aria-pressed="false">${day}</button>`;
    } else {
      calendar += `<span class="day">${day}</span>`;
    }
  }

  return {
    month, calendar,
    cards: picks.map(event => event.card).join(''),
    cta: weekendOnly ? 'Αυτό το Σαββατοκύριακο ↓' : 'Προσεχείς εκδηλώσεις ↓',
    heading: weekendOnly ? 'Weekend.' : 'Events.',
  };
}
