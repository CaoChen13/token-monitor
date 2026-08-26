'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');

const { buildTokscaleJson } = require('../../src/shared/minimaxUsage');

// Local midnight for a YYYY-MM-DD label, matching how the adapter resolves
// range bounds — the tests must not assume the machine runs in UTC.
function at(day, hour = 12) {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date, hour, 0, 0, 0).getTime();
}

function row(day, hour, tokens, id) {
  return {
    sessionId: id || `s-${day}`,
    model: 'MiniMax-M3',
    input: tokens,
    output: 0,
    cacheRead: 0,
    cacheWrite: 0,
    messages: 1,
    createdAt: at(day, hour)
  };
}

function total(json) {
  return json.totalInput + json.totalOutput + json.totalCacheRead + json.totalCacheWrite;
}

const ROWS = [
  row('2026-08-20', 23, 100),
  row('2026-08-21', 0, 200),
  row('2026-08-21', 23, 300),
  row('2026-08-22', 12, 400),
  row('2026-08-23', 0, 500)
];

test('until is inclusive of its own day', () => {
  const json = buildTokscaleJson({ since: '2026-08-21', until: '2026-08-22' }, { rows: ROWS });
  assert.equal(total(json), 900); // 200 + 300 + 400
});

test('a single-day range takes only that day', () => {
  assert.equal(total(buildTokscaleJson({ since: '2026-08-22', until: '2026-08-22' }, { rows: ROWS })), 400);
});

test('bounds resolve in local time, so the first hour of a day is included', () => {
  // The 00:00 row on 08-21 is the one a UTC-parsed bound drops east of
  // Greenwich, and the 23:00 row on 08-20 is the one it wrongly pulls in.
  const json = buildTokscaleJson({ since: '2026-08-21', until: '2026-08-21' }, { rows: ROWS });
  assert.equal(total(json), 500); // 200 (00:00) + 300 (23:00), not 100 from 08-20
});

test('days partition a range exactly', () => {
  const range = total(buildTokscaleJson({ since: '2026-08-20', until: '2026-08-23' }, { rows: ROWS }));
  const days = ['2026-08-20', '2026-08-21', '2026-08-22', '2026-08-23']
    .map((day) => total(buildTokscaleJson({ since: day, until: day }, { rows: ROWS })))
    .reduce((sum, value) => sum + value, 0);
  assert.equal(days, range);
  assert.equal(range, 1500);
});

test('an open upper bound still runs to the end of the data', () => {
  assert.equal(total(buildTokscaleJson({ since: '2026-08-22' }, { rows: ROWS })), 900); // 400 + 500
});

test('no bounds at all keeps every row, as before', () => {
  assert.equal(total(buildTokscaleJson({}, { rows: ROWS })), 1500);
});

test('undated rows stay out of bounded ranges but count when asked for', () => {
  const rows = [...ROWS, { sessionId: 'x', model: 'MiniMax-M3', input: 999, output: 0, cacheRead: 0, cacheWrite: 0, messages: 1, createdAt: 0 }];
  assert.equal(total(buildTokscaleJson({ since: '2026-08-20', until: '2026-08-23' }, { rows })), 1500);
  assert.equal(total(buildTokscaleJson({}, { rows, includeUndated: true })), 2499);
});
