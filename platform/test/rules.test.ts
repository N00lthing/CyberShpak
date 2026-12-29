import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromKyiv, kyivParts, phase, placesFrom, rank, split } from '../src/rules.ts';

test('місця дають очки від 8 до 1', () => {
  assert.deepEqual(placesFrom([1, 2, 3, 4, 5, 6, 7, 8]).map((s) => s.points), [8, 7, 6, 5, 4, 3, 2, 1]);
});
test('спільні місця ділять очки порівну', () => {
  const s = placesFrom([1, 2, 3, 4, 5, 6, 7, 8], [4]);
  assert.deepEqual(s.slice(4, 6), [{ entry: 5, place: 5, place_to: 6, points: 3.5 }, { entry: 6, place: 5, place_to: 6, points: 3.5 }]);
  assert.equal(placesFrom([1, 2, 3, 4], [2]).at(2)!.points, 5.5); // 3-тє і 4-те
  assert.equal(placesFrom([1, 2, 3], [0, 1]).at(2)!.points, 7); // троє разом
  assert.equal(s.reduce((n, x) => n + x.points, 0), 36);
});
test('спільне останнє місце не виходить за список', () => {
  assert.deepEqual(placesFrom([1, 2], [1]).map((s) => s.points), [8, 7]);
});
test('гравець не може стояти двічі', () => assert.throws(() => placesFrom([1, 1])));

const game = (no: number, order: number[], ties: number[] = []) => placesFrom(order, ties).map((s) => ({ ...s, no }));
test('рівні очки: вище той, хто частіше був першим', () => {
  // 1: 8+5+8 = 21, 2: 6+8+7 = 21, як у макеті
  const r = rank([2, 1], [
    { entry: 1, no: 1, place: 1, points: 8 }, { entry: 1, no: 2, place: 4, points: 5 }, { entry: 1, no: 3, place: 1, points: 8 },
    { entry: 2, no: 1, place: 3, points: 6 }, { entry: 2, no: 2, place: 1, points: 8 }, { entry: 2, no: 3, place: 2, points: 7 },
  ], 3);
  assert.deepEqual(r.map((x) => [x.entry, x.total]), [[1, 21], [2, 21]]);
});
test('далі вирішує остання зіграна гра', () => {
  const r = rank([1, 2], [...game(1, [9, 1, 2]), ...game(2, [9, 2, 1])], 3);
  assert.deepEqual(r.map((x) => x.entry), [2, 1]);
  assert.deepEqual(r[0]!.games, [6, 7, null]);
});
test('хто не з’явився, має 0 очок', () => {
  const r = rank([1, 2], [{ entry: 1, no: 1, place: null, points: null, absent: 1 }, ...game(1, [2])], 3);
  assert.deepEqual(r.map((x) => [x.entry, x.total]), [[2, 8], [1, 0]]);
});

test('поділ: до 8 одне лобі, від 9 дві групи, судді у своїх', () => {
  const p = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i + 1, judge: i === 3 ? 'A' as const : i === 7 ? 'B' as const : null }));
  assert.ok(split(p(8)).every((x) => x.grp === 'S'));
  for (let n = 9; n <= 16; n++) {
    const s = split(p(n)), a = s.filter((x) => x.grp === 'A').length;
    assert.equal(s.length, n);
    assert.equal(a, Math.ceil(n / 2));
    assert.equal(s.find((x) => x.id === 4)!.grp, 'A');
    assert.equal(s.find((x) => x.id === 8)!.grp, 'B');
  }
  assert.throws(() => split(p(4)));
});

test('чекін відкрито з 30 до 10 хвилин до старту', () => {
  const t = { status: 'open' as const, starts_at: 100 * 60_000 }, at = (m: number) => phase(t, m * 60_000);
  assert.deepEqual([at(69), at(70), at(89), at(90)], ['registration', 'checkin', 'checkin', 'closed']);
});
test('київський час узимку й улітку', () => {
  assert.equal(new Date(fromKyiv('2027-02-20', '19:00')!).toISOString(), '2027-02-20T17:00:00.000Z');
  assert.equal(new Date(fromKyiv('2027-07-20', '19:00')!).toISOString(), '2027-07-20T16:00:00.000Z');
  assert.deepEqual(kyivParts(Date.UTC(2027, 1, 20, 22, 30)), { date: '2027-02-21', time: '00:30' });
  assert.equal(fromKyiv('2027-02-31', '19:00'), null);
});
