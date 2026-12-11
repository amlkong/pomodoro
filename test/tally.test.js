const test = require('node:test');
const assert = require('node:assert');
const { clean, record, summarize, rankFor, dayKey } = require('../src/tally');

const NOW = new Date(2026, 11, 11, 14, 0); // Friday 11 Dec 2026, 2pm local
const day = (offset) => new Date(2026, 11, 11 + offset, 10, 0);
const fresh = () => ({ days: {}, total: 0 });

test('a finished session is counted for its day, with its minutes', () => {
  const s = fresh();
  record(s, 25 * 60000, NOW);
  record(s, 25 * 60000, NOW);
  assert.deepStrictEqual(s.days[dayKey(NOW)], { sessions: 2, minutes: 50 });
  assert.strictEqual(s.total, 2);
  const sum = summarize(s, NOW);
  assert.strictEqual(sum.today, 2);
  assert.strictEqual(sum.minutesToday, 50);
});

test('a new day starts from zero but keeps the all-time total', () => {
  const s = fresh();
  record(s, 25 * 60000, day(-1));
  record(s, 25 * 60000, day(-1));
  record(s, 25 * 60000, day(0));
  const sum = summarize(s, NOW);
  assert.strictEqual(sum.today, 1);
  assert.strictEqual(sum.total, 3);
  assert.strictEqual(sum.best, 2);
});

test('streak counts days in a row, and today not started yet does not break it', () => {
  const s = fresh();
  for (const off of [-3, -2, -1]) record(s, 1500000, day(off));
  assert.strictEqual(summarize(s, NOW).streak, 3); // nothing yet today, still alive
  record(s, 1500000, day(0));
  assert.strictEqual(summarize(s, NOW).streak, 4);
});

test('a missed day ends the streak', () => {
  const s = fresh();
  record(s, 1500000, day(-4));
  record(s, 1500000, day(-3));
  record(s, 1500000, day(-1)); // -2 was skipped
  assert.strictEqual(summarize(s, NOW).streak, 1);
  const none = fresh();
  record(none, 1500000, day(-2));
  assert.strictEqual(summarize(none, NOW).streak, 0);
});

test('the week view is the last seven days, oldest first, ending today', () => {
  const s = fresh();
  record(s, 1500000, day(-6));
  record(s, 1500000, day(0));
  record(s, 1500000, day(0));
  record(s, 1500000, day(-8)); // outside the week
  const { week } = summarize(s, NOW);
  assert.strictEqual(week.length, 7);
  assert.deepStrictEqual(week.map((d) => d.count), [1, 0, 0, 0, 0, 0, 2]);
  assert.strictEqual(week[6].isToday, true);
  assert.strictEqual(week[6].key, dayKey(NOW));
  assert.ok(week.every((d) => d.label.length > 0));
});

test('full sets are counted by the chosen set size', () => {
  const s = fresh();
  for (let i = 0; i < 9; i++) record(s, 1500000, NOW);
  assert.strictEqual(summarize(s, NOW, 4).sets, 2);
  assert.strictEqual(summarize(s, NOW, 3).sets, 3);
});

test('the title grows through the day', () => {
  assert.strictEqual(rankFor(0).name, 'Seedling');
  assert.strictEqual(rankFor(1).name, 'Sprout');
  assert.strictEqual(rankFor(3).name, 'Sprout');
  assert.strictEqual(rankFor(4).name, 'Ripe tomato');
  assert.strictEqual(rankFor(8).name, 'Harvest hero');
  assert.strictEqual(rankFor(40).name, 'Tomato royalty');
  assert.deepStrictEqual(rankFor(1).next, { name: 'Ripe tomato', at: 4 });
  assert.strictEqual(rankFor(40).next, null);
});

test('damaged saved data is repaired instead of crashing', () => {
  assert.deepStrictEqual(clean(undefined), { days: {}, total: 0 });
  assert.deepStrictEqual(clean('nonsense'), { days: {}, total: 0 });
  const fixed = clean({ days: { '2026-12-10': { sessions: '3', minutes: 75 }, 'not-a-date': { sessions: 9 }, '2026-12-09': null, '2026-12-08': { sessions: -2 } }, total: 1 });
  assert.deepStrictEqual(fixed.days, { '2026-12-10': { sessions: 3, minutes: 75 } });
  assert.strictEqual(fixed.total, 3); // never less than what the days add up to
  assert.strictEqual(clean({ days: {}, total: 120 }).total, 120);
});

test('very old days are dropped but stay in the all-time total', () => {
  const s = fresh();
  for (let i = 0; i < 410; i++) record(s, 1500000, new Date(2025, 0, 1 + i));
  assert.strictEqual(Object.keys(s.days).length, 400);
  assert.strictEqual(s.total, 410);
});
