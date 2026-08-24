'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { _buildRangeFlags: buildRangeFlags, _ensureGraphIntensities: ensureGraphIntensities, _graphRangeBounds: graphRangeBounds } = require('../../src/shared/collector');

test('buildRangeFlags supports presets and explicit inclusive dates', () => {
  assert.deepEqual(buildRangeFlags({ preset: 'today' }), ['--today']);
  assert.deepEqual(buildRangeFlags({ preset: 'week' }), ['--week']);
  assert.deepEqual(buildRangeFlags({ preset: 'month' }), ['--month']);
  assert.deepEqual(buildRangeFlags({ preset: 'year', year: '2025' }), ['--year', '2025']);
  assert.deepEqual(buildRangeFlags({ since: '2026-07-01', until: '2026-07-18' }), ['--since', '2026-07-01', '--until', '2026-07-18']);
});

test('buildRangeFlags rejects malformed dates instead of forwarding them', () => {
  assert.deepEqual(buildRangeFlags({ since: '../bad', until: '18-07-2026' }), ['--today']);
  assert.deepEqual(buildRangeFlags({ since: '2026-07-01', until: '../bad' }), ['--since', '2026-07-01']);
});

test('graphRangeBounds uses explicit dates and expands a requested year', () => {
  assert.deepEqual(graphRangeBounds({ since: '2026-07-01', until: '2026-07-18' }), { since: '2026-07-01', until: '2026-07-18' });
  assert.deepEqual(graphRangeBounds({ preset: 'year', year: '2024' }), { since: '2024-01-01', until: '2024-12-31' });
});

test('graph intensity falls back to tokens for zero-cost clients such as Kimi', () => {
  const days = [{ tokens: 10, cost: 0 }, { tokens: 100, cost: 0 }];
  ensureGraphIntensities(days);
  assert.deepEqual(days.map((day) => day.intensity), [1, 4]);
});
