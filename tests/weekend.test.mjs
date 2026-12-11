import assert from 'node:assert/strict';
import { test } from 'node:test';
import { selectWeekendPicks } from '../src/lib/weekend.mjs';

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
