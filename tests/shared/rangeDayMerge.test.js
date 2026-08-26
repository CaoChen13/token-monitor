'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');

const { DEFAULT_DAY_LIMIT, eachDay, rangeDaysFor, mergeCachedDays } = require('../../src/shared/rangeDayMerge');

test('eachDay lists every day inclusive of both endpoints', () => {
  assert.deepEqual(eachDay('2026-08-21', '2026-08-23'), ['2026-08-21', '2026-08-22', '2026-08-23']);
  assert.deepEqual(eachDay('2026-08-21', '2026-08-21'), ['2026-08-21']);
});

test('eachDay steps across month and year boundaries', () => {
  assert.deepEqual(eachDay('2026-01-31', '2026-02-02'), ['2026-01-31', '2026-02-01', '2026-02-02']);
  assert.deepEqual(eachDay('2025-12-31', '2026-01-01'), ['2025-12-31', '2026-01-01']);
});

test('eachDay refuses reversed, malformed, and oversized ranges', () => {
  assert.equal(eachDay('2026-08-23', '2026-08-21'), null);
  assert.equal(eachDay('not-a-date', '2026-08-21'), null);
  assert.equal(eachDay('2026-08-21', ''), null);
  // A range wider than the limit is answered by one scan instead.
  assert.equal(eachDay('2026-01-01', '2026-12-31'), null);
  assert.equal(eachDay('2026-08-01', '2026-08-03', 2), null);
});

test('rangeDaysFor splits explicit endpoints and refuses presets', () => {
  assert.deepEqual(rangeDaysFor({ since: '2026-08-21', until: '2026-08-22' }), ['2026-08-21', '2026-08-22']);
  // Presets all include today, which must never come from a snapshot; a year is
  // too wide to be worth merging.
  assert.equal(rangeDaysFor({ preset: 'week' }), null);
  assert.equal(rangeDaysFor({ preset: 'year', year: '2025' }), null);
  assert.equal(rangeDaysFor({ year: '2025' }), null);
  assert.equal(rangeDaysFor({}), null);
});

test('mergeCachedDays sums only when every day is present', () => {
  const cache = { '2026-08-21': { total: 1 }, '2026-08-22': { total: 2 } };
  const merge = (...periods) => ({ total: periods.reduce((sum, p) => sum + p.total, 0) });

  assert.deepEqual(
    mergeCachedDays(['2026-08-21', '2026-08-22'], (day) => cache[day] || null, merge),
    { total: 3 }
  );
  // One missing day must not yield a partial sum: it would be indistinguishable
  // from a complete answer and silently under-report.
  assert.equal(mergeCachedDays(['2026-08-21', '2026-08-23'], (day) => cache[day] || null, merge), null);
  assert.equal(mergeCachedDays([], (day) => cache[day] || null, merge), null);
  assert.equal(mergeCachedDays(null, (day) => cache[day] || null, merge), null);
});

test('mergeCachedDays stops at the first miss instead of probing the rest', () => {
  const probed = [];
  const lookup = (day) => {
    probed.push(day);
    return day === '2026-08-21' ? { total: 1 } : null;
  };
  assert.equal(mergeCachedDays(['2026-08-21', '2026-08-22', '2026-08-23'], lookup, () => ({})), null);
  assert.deepEqual(probed, ['2026-08-21', '2026-08-22']);
});

test('the day limit is a positive number callers can rely on', () => {
  assert.ok(Number.isInteger(DEFAULT_DAY_LIMIT) && DEFAULT_DAY_LIMIT > 0);
  const days = eachDay('2026-08-01', '2026-08-01', DEFAULT_DAY_LIMIT);
  assert.deepEqual(days, ['2026-08-01']);
});

const { monthsOfYear, wholeMonthsBetween, rangeMonthsFor, mergeCachedMonths } = require('../../src/shared/rangeDayMerge');

test('a year decomposes into twelve whole months', () => {
  const months = monthsOfYear(2026);
  assert.equal(months.length, 12);
  assert.deepEqual(months[0], { since: '2026-01-01', until: '2026-01-31' });
  assert.deepEqual(months[1], { since: '2026-02-01', until: '2026-02-28' });
  assert.deepEqual(months[11], { since: '2026-12-01', until: '2026-12-31' });
});

test('February follows the actual leap year', () => {
  assert.deepEqual(monthsOfYear(2024)[1], { since: '2024-02-01', until: '2024-02-29' });
  assert.deepEqual(monthsOfYear(2100)[1], { since: '2100-02-01', until: '2100-02-28' });
});

test('whole months are recognised only when both endpoints align', () => {
  assert.deepEqual(wholeMonthsBetween('2026-03-01', '2026-03-31'), [{ since: '2026-03-01', until: '2026-03-31' }]);
  assert.equal(wholeMonthsBetween('2026-03-01', '2026-04-30').length, 2);
  // Ranges that start or end mid-month would need edge days, which this does
  // not attempt: they fall back to days or to a single scan.
  assert.equal(wholeMonthsBetween('2026-03-02', '2026-03-31'), null);
  assert.equal(wholeMonthsBetween('2026-03-01', '2026-03-30'), null);
  assert.equal(wholeMonthsBetween('2026-04-01', '2026-03-31'), null);
});

test('month decomposition crosses a year boundary', () => {
  const months = wholeMonthsBetween('2025-11-01', '2026-02-28');
  assert.deepEqual(months.map((m) => m.since), ['2025-11-01', '2025-12-01', '2026-01-01', '2026-02-01']);
});

test('rangeMonthsFor handles the year preset and refuses the others', () => {
  assert.equal(rangeMonthsFor({ preset: 'year', year: '2026' }).length, 12);
  assert.equal(rangeMonthsFor({ preset: 'week' }), null);
  assert.equal(rangeMonthsFor({ preset: 'month' }), null);
  assert.equal(rangeMonthsFor({ since: '2026-05-01', until: '2026-05-31' }).length, 1);
  assert.equal(rangeMonthsFor({ since: '2026-05-02', until: '2026-05-31' }), null);
});

test('mergeCachedMonths needs every month, like days', () => {
  const cache = { '2026-01-01': { total: 1 }, '2026-02-01': { total: 2 } };
  const merge = (...periods) => ({ total: periods.reduce((sum, p) => sum + p.total, 0) });
  const lookup = (month) => cache[month.since] || null;
  const two = [{ since: '2026-01-01', until: '2026-01-31' }, { since: '2026-02-01', until: '2026-02-28' }];
  assert.deepEqual(mergeCachedMonths(two, lookup, merge), { total: 3 });
  assert.equal(mergeCachedMonths(monthsOfYear(2026), lookup, merge), null);
});
