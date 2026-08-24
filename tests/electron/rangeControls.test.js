'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const rootDir = path.join(__dirname, '..', '..');
const read = (...parts) => fs.readFileSync(path.join(rootDir, ...parts), 'utf8');

test('renderer exposes day/week/month/year/all/custom controls and range navigation', () => {
  const html = read('src', 'electron', 'renderer', 'index.html');
  const app = read('src', 'electron', 'renderer', 'app.js');
  for (const mode of ['day', 'week', 'month', 'year', 'all', 'custom']) {
    assert.match(html, new RegExp(`data-range-mode="${mode}"`));
  }
  for (const id of ['rangePrevButton', 'rangeNextButton', 'rangeQuickPicker', 'rangeSinceInput', 'rangeUntilInput', 'heatmapPanel']) {
    assert.match(html, new RegExp(`id="${id}"`));
  }
  assert.match(app, /function rangeParamsForState\(\)/);
  assert.match(app, /function shiftRangeDate\(direction\)/);
  assert.match(app, /function applyCustomRange\(\)/);
  assert.match(app, /function renderHeatmapPanel\(\)/);
});

test('range and graph calls cross the preload boundary through dedicated IPC handlers', () => {
  const preload = read('src', 'electron', 'preload.js');
  const main = read('src', 'electron', 'main.js');
  assert.match(preload, /getRangeUsage: \(params\) => ipcRenderer\.invoke\('usage:range', params\)/);
  assert.match(preload, /getGraphData: \(params\) => ipcRenderer\.invoke\('usage:graph', params\)/);
  assert.match(main, /ipcMain\.handle\('usage:range', \(_event, params\) => fetchRangeUsage\(params\)\)/);
  assert.match(main, /ipcMain\.handle\('usage:graph', \(_event, params\) => fetchGraphData\(params\)\)/);
});

test('Heatmap is a first-class view in the v0.30 view switcher', () => {
  const app = read('src', 'electron', 'renderer', 'app.js');
  assert.match(app, /\{ id: 'heatmap', labelKey: 'views\.heatmap' \}/);
  assert.match(app, /state\.breakdown === 'heatmap'/);
  assert.match(app, /loadGraphData\(false\)/);
});
