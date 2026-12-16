import assert from 'node:assert/strict';
import { test } from 'node:test';
import { homeSelection, selectWeekendPicks } from '../src/lib/weekend.mjs';

const event = (id, date = '2026-12-12', extra = {}) => ({ id, date, source: 'Διοργανωτής', ...extra });
const editions = ids => [{ picks: ids.map(eventId => ({ eventId })) }];
const select = (events, ids) => selectWeekendPicks(events, editions(ids), '2026-12-11', '2026-12-13').map(e => e.id);

test('editorial order wins over chronological order, with at most three picks', () => {
  assert.deepEqual(select([event('early','2026-12-11'), event('culture'), event('festival','2026-12-13'), event('extra')], ['festival','culture','early','extra']), ['festival','culture','early']);
});

test('unverified, expired, missing, duplicate and daily summary entries never fill slots', () => {
  const events = [event('old','2026-12-10'), event('later','2026-12-14'), event('unverified',undefined,{verify:'Ώρα;'}), event('no-source',undefined,{source:''}), event('oneiroupoli-programma-2026-12-12'), event('valid')];
  assert.deepEqual(select(events, ['old','later','missing','unverified','no-source','oneiroupoli-programma-2026-12-12','valid','valid']), ['valid']);
  assert.deepEqual(select(events, []), []);
});

test('Sunday fills expired editorial slots and rolls each timed event forward in Athens', () => {
  const events = [
    event('past'),
    event('volleyball', '2026-12-13', { time: '10:30–14:00' }),
    event('festival', '2026-12-13', { time: '10:30–15:00' }),
    event('theatre', '2026-12-13', { time: '18:00' }),
    event('workshop', '2026-12-14'),
    event('concert', '2026-12-14'),
    event('next', '2026-12-17'),
  ];
  const picks = editions(['festival', 'past']);
  const at = hour => homeSelection(events, picks, new Date(`2026-12-13T${hour}:00+02:00`));
  assert.deepEqual(at('11:00').picks.map(e => e.id), ['festival', 'volleyball', 'theatre']);
  assert.ok(at('11:00').weekendOnly);
  assert.deepEqual(at('14:00').picks.map(e => e.id), ['festival', 'theatre', 'workshop']);
  assert.equal(at('14:00').weekendOnly, false);
  assert.deepEqual(at('15:00').picks.map(e => e.id), ['theatre', 'workshop', 'concert']);
  assert.deepEqual(at('18:00').picks.map(e => e.id), ['workshop', 'concert', 'next']);
});

test('a new weekend works without editorial picks and excludes invalid fallback entries', () => {
  const events = [
    event('sunday', '2026-12-13'), event('weekday', '2026-12-14'),
    event('pending', '2026-12-18', { verify: 'Ώρα;' }),
    event('no-source', '2026-12-18', { source: '' }),
    event('oneiroupoli-programma-2026-12-18', '2026-12-18'),
    event('friday', '2026-12-18'), event('friday', '2026-12-18'),
    event('saturday', '2026-12-19'), event('next-sunday', '2026-12-20'),
  ];
  const afterMidnight = new Date('2026-12-13T22:01:00Z');
  const next = homeSelection(events, [], afterMidnight);
  assert.deepEqual(next.picks.map(e => e.id), ['friday', 'saturday', 'next-sunday']);
  assert.ok(next.weekendOnly);
  const sparse = homeSelection(events.slice(0, 7), [], afterMidnight);
  assert.deepEqual(sparse.picks.map(e => e.id), ['friday', 'weekday']);
});

test('a timed first choice spans midnight in Athens and expires at the agreed minute', () => {
  const events = [
    event('festival', '2026-12-13', { time: '10:30–15:00' }),
    event('theatre', '2026-12-13', { time: '18:00' }),
    event('workshop', '2026-12-14'),
    event('concert', '2026-12-14', { time: '19:00' }),
    event('friday', '2026-12-18'), event('saturday', '2026-12-19'), event('sunday', '2026-12-20'),
  ];
  const choices = editions(['festival', 'sunday', 'saturday', 'friday']);
  choices[0].featured = { eventId: 'concert', from: '2026-12-13T15:00', until: '2026-12-14T19:00' };
  const at = iso => homeSelection(events, choices, new Date(iso)).picks.map(e => e.id);
  assert.deepEqual(at('2026-12-13T12:59:59Z'), ['festival', 'theatre', 'workshop']);
  assert.deepEqual(at('2026-12-13T13:00:00Z'), ['concert', 'theatre', 'workshop']);
  assert.deepEqual(at('2026-12-13T22:00:00Z'), ['concert', 'sunday', 'saturday']);
  assert.deepEqual(at('2026-12-14T16:59:59Z'), ['concert', 'sunday', 'saturday']);
  assert.deepEqual(at('2026-12-14T17:00:00Z'), ['sunday', 'saturday', 'friday']);
  choices[0].featured.until = '2026-12-14T16:00';
  assert.deepEqual(at('2026-12-14T14:00:00Z'), ['sunday', 'saturday', 'friday']);
  events.find(e => e.id === 'concert').verify = 'Αναμονή επιβεβαίωσης';
  assert.deepEqual(at('2026-12-14T12:00:00Z'), ['sunday', 'saturday', 'friday']);
});
