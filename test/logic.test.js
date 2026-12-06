import test from 'node:test';
import assert from 'node:assert/strict';
import { nextDue, addMonths, groupTasks, stats, periods, today, weekStart } from '../src/logic.js';

test('nächster Termin ab Erledigung', () => {
  assert.equal(nextDue({ repeat: { every: 3, unit: 'day' }, due: '2026-12-01' }, '2026-12-06'), '2026-12-09');
  assert.equal(nextDue({ repeat: null, due: '2026-12-01' }, '2026-12-06'), null);
});
test('fester Rhythmus überspringt verpasste Termine', () => {
  assert.equal(nextDue({ repeat: { every: 1, unit: 'week', fixed: true }, due: '2026-11-24' }, '2026-12-06'), '2026-12-08');
  assert.equal(nextDue({ repeat: { every: 1, unit: 'week', fixed: true }, due: '2026-12-08' }, '2026-12-06'), '2026-12-15');
});
test('Monate am Monatsende', () => {
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(addMonths('2026-12-15', 1), '2027-01-15');
});
test('Gruppierung', () => {
  const g = groupTasks([{ title: 'a', due: '2026-12-05' }, { title: 'b', due: '2026-12-06' }, { title: 'c', due: '2026-12-10' }, { title: 'd', due: '2026-12-06', active: false }], '2026-12-06');
  assert.deepEqual([g.overdue.length, g.today.length, g.soon.length], [1, 1, 1]);
});
test('Bilanz teilt Gemeinsames', () => {
  const r = stats([{ by: ['a', 'b'], effort: 2, date: '2026-12-06' }, { by: ['a'], effort: 3, date: '2026-12-06' }], [{ uid: 'a', name: 'A' }, { uid: 'b', name: 'B' }], '2026-12-01', '2026-12-07');
  assert.equal(r[0].points, 4); assert.equal(r[1].points, 1);
});
test('Woche beginnt Montag', () => {
  assert.equal(weekStart('2026-12-06'), '2026-11-30');
  assert.equal(periods('2026-12-06').lastMonth.from, '2026-11-01');
});
test('Datum in deutscher Zeit', () => {
  assert.equal(today(new Date('2026-12-06T23:30:00Z')), '2026-12-07');
});
