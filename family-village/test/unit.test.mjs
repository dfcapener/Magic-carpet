import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as D from '../public/js/dates.js';
import { applyChange } from '../public/js/model.js';
import { createVillage } from '../server.mjs';

const ev = (o) => ({ id: 'e1', title: 'Thing', kind: 'other', members: ['a'], date: '2026-01-05', endDate: null, start: null, end: null, repeat: 'none', until: null, skip: [], notes: '', ...o });
const look = { size: 'kid', hair: 'short', extra: 'none', skin: '#ffccaa', hairColor: '#553322', shirt: '#cc3333', trousers: '#334466' };
const hits = (e, from, to) => {
  const out = [];
  for (let d = from; d <= to; d = D.addDays(d, 1)) if (D.eventsOn([e], d).length) out.push(d);
  return out;
};

test('weeks start on Monday, across clock changes', () => {
  assert.equal(D.weekStart('2026-03-29'), '2026-03-23');
  assert.equal(D.weekStart('2026-03-30'), '2026-03-30');
  assert.equal(D.addDays('2026-10-24', 2), '2026-10-26');
  assert.equal(D.weekday('1969-12-29'), 0);
});
test('rejects impossible dates', () => {
  assert.equal(D.isDate('2026-02-30'), false);
  assert.equal(D.isDate('2028-02-29'), true);
  assert.equal(D.isTime('24:00'), false);
});
test('weekly, fortnightly and weekday repeats', () => {
  assert.deepEqual(hits(ev({ repeat: 'weekly' }), '2026-01-01', '2026-01-20'), ['2026-01-05', '2026-01-12', '2026-01-19']);
  assert.deepEqual(hits(ev({ repeat: 'fortnightly' }), '2026-01-01', '2026-01-20'), ['2026-01-05', '2026-01-19']);
  assert.deepEqual(hits(ev({ repeat: 'weekdays', date: '2026-01-10' }), '2026-01-09', '2026-01-13'), ['2026-01-12', '2026-01-13']);
});
test('monthly on the 31st lands on the last day of short months', () => {
  assert.deepEqual(hits(ev({ repeat: 'monthly', date: '2026-01-31' }), '2026-01-01', '2026-04-30'), ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);
});
test('a leap-day birthday still happens each year', () => {
  assert.deepEqual(hits(ev({ repeat: 'yearly', date: '2024-02-29' }), '2025-02-01', '2025-03-31'), ['2025-02-28']);
});
test('until and skipped days', () => {
  assert.deepEqual(hits(ev({ repeat: 'weekly', until: '2026-01-19', skip: ['2026-01-12'] }), '2026-01-01', '2026-02-20'), ['2026-01-05', '2026-01-19']);
});
test('multi-day events cover every day, and are "now" overnight', () => {
  const e = ev({ endDate: '2026-01-07', start: '18:00', end: '10:00' });
  assert.deepEqual(hits(e, '2026-01-01', '2026-01-20'), ['2026-01-05', '2026-01-06', '2026-01-07']);
  assert.equal(D.isNow(D.eventsOn([e], '2026-01-05')[0], '09:00'), false);
  assert.equal(D.isNow(D.eventsOn([e], '2026-01-06')[0], '03:00'), true);
  assert.equal(D.isNow(D.eventsOn([e], '2026-01-07')[0], '10:00'), false);
});
test('now and next', () => {
  const list = [ev({ start: '09:00', end: '15:00', repeat: 'weekdays' }), ev({ id: 'e2', start: '16:00' })];
  const a = D.nowAndNext(list, 'a', '2026-01-05', '10:00');
  assert.equal(a.now.ev.id, 'e1');
  assert.equal(a.next.ev.id, 'e2');
  const b = D.nowAndNext(list, 'a', '2026-01-05', '20:00');
  assert.equal(b.now, null);
  assert.equal(b.next.date, '2026-01-06');
});
test('friendly times', () => {
  assert.equal(D.nice('00:05'), '12:05am');
  assert.equal(D.nice('12:00'), '12pm');
});
test('removing someone keeps shared events and drops theirs alone', () => {
  const s = { members: [{ id: 'a' }, { id: 'b' }], events: [ev({}), ev({ id: 'e2', members: ['a', 'b'] })] };
  const out = applyChange(s, { type: 'deleteMember', id: 'a' });
  assert.deepEqual(out.events.map((e) => [e.id, e.members]), [['e2', ['b']]]);
});
test('bad events are refused with a readable reason', () => {
  const s = { members: [{ id: 'a' }], events: [] };
  const bad = (o, re) => assert.throws(() => applyChange(s, { type: 'saveEvent', item: ev(o) }), re);
  bad({ title: ' ' }, /name/);
  bad({ members: ['zz'] }, /who/);
  bad({ start: '10:00', end: '09:00' }, /ends before/);
  bad({ endDate: '2026-01-01' }, /last day/);
  bad({ kind: 'constructor' }, /icon/);
});

test('server saves, broadcasts, survives a restart, and guards its files', async () => {
  const file = join(await mkdtemp(join(tmpdir(), 'village-')), 'v.json');
  let v = await createVillage({ port: 0, file });
  const url = () => `http://localhost:${v.port}`;
  const post = (c, type = 'application/json') => fetch(url() + '/api/change', { method: 'POST', headers: { 'content-type': type }, body: JSON.stringify(c) });

  const live = (await fetch(url() + '/api/live')).body.getReader();
  await live.read();
  assert.equal((await post({ type: 'saveMember', item: { id: 'a', name: 'Fern', ...look } })).status, 200);
  assert.match(new TextDecoder().decode((await live.read()).value), /Fern/);

  // Simultaneous saves must all land.
  await Promise.all(Array.from({ length: 20 }, (_, i) => post({ type: 'saveEvent', item: ev({ id: 'x' + i }) })));
  assert.equal((await post({ type: 'saveEvent', item: ev({ title: '' }) })).status, 400);
  assert.equal((await post({}, 'text/plain')).status, 415);
  assert.notEqual((await fetch(url() + '/..%2fserver.mjs')).status, 200);
  await live.cancel();
  await v.close();

  v = await createVillage({ port: 0, file });
  assert.equal((await (await fetch(url() + '/api/state')).json()).events.length, 20);
  await v.close();

  await writeFile(file, '{broken');
  await assert.rejects(createVillage({ port: 0, file }), /Could not read/);
  assert.equal(await readFile(file, 'utf8'), '{broken');
});
