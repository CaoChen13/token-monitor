'use strict';

// Splitting a range into its days, so that days already answered can be summed
// instead of rescanned.
//
// A range query costs one full tokscale scan no matter how many days it spans
// (--since/--until only filter the output), so asking day by day would make a
// year 365x slower rather than faster. What days buy is *reuse*: a range answer
// is keyed by its exact endpoints, so 24-25 tells you nothing about 24-26, and
// "this week" expires at every midnight. A single past day never changes, so a
// day answered once answers every range that contains it, forever.
//
// Verified against real logs before this existed: a session spanning midnight
// appears in both days carrying only that day's share, and summing by
// (session, client, model) reproduces the range query exactly - equal entry
// count, zero value mismatches, totals equal to the byte.

// Past this many days, one scan beats merging: the cache lookups and the merge
// stop being free, and a range that wide is unlikely to have every day cached.
const DEFAULT_DAY_LIMIT = 62;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// UTC arithmetic on purpose: these are date labels, not instants, and stepping
// by 24h in local time would skip or repeat a day across a DST boundary.
function eachDay(since, until, limit = DEFAULT_DAY_LIMIT) {
  if (!DATE_PATTERN.test(String(since || '')) || !DATE_PATTERN.test(String(until || ''))) return null;
  const start = Date.parse(`${since}T00:00:00Z`);
  const end = Date.parse(`${until}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
  const days = [];
  for (let t = start; t <= end; t += 86400000) {
    if (days.length >= limit) return null;
    days.push(new Date(t).toISOString().slice(0, 10));
  }
  return days;
}

// Only explicit endpoints are split. The presets (--today / --week / --month)
// all include today, which must never be served from a snapshot, and --year
// would be 365 days - well past the point where one scan wins.
function rangeDaysFor(params = {}, limit = DEFAULT_DAY_LIMIT) {
  if (params.preset || params.year) return null;
  return eachDay(params.since, params.until, limit);
}

// Returns the merged period only when every day is present. A partial sum would
// be indistinguishable from a complete one and quietly under-report, which is
// worse than paying for the scan.
function mergeCachedDays(days, lookup, merge) {
  if (!Array.isArray(days) || !days.length) return null;
  const periods = [];
  for (const day of days) {
    const period = lookup(day);
    if (!period) return null;
    periods.push(period);
  }
  return merge(...periods);
}


// Whole months, for ranges too wide to be worth splitting into days.
//
// A year is 365 days: filling that day by day is 365 scans, and it re-fills
// from scratch whenever the cache key changes. The same year is 12 months, so
// twelve scans cover it and each one is reusable by every range that contains
// that month. A finished month never changes, exactly like a finished day.
//
// Month entries need no separate cache: a whole month IS a range whose
// endpoints are the first and last of the month, so it is stored and looked up
// through the same key as any other range.

function lastDayOfMonth(year, month) {
  return new Date(year, month, 0).getDate();
}

function monthBounds(year, month) {
  const mm = String(month).padStart(2, '0');
  return {
    since: `${year}-${mm}-01`,
    until: `${year}-${mm}-${String(lastDayOfMonth(year, month)).padStart(2, '0')}`
  };
}

// Only ranges that begin on the first of a month and end on the last of one can
// be expressed as whole months. Anything else would need edge days, and a
// partial answer is not worth the complexity here - those ranges fall back to
// days or to a single scan.
function wholeMonthsBetween(since, until) {
  if (!DATE_PATTERN.test(String(since || '')) || !DATE_PATTERN.test(String(until || ''))) return null;
  const [sy, sm, sd] = since.split('-').map(Number);
  const [uy, um, ud] = until.split('-').map(Number);
  if (sd !== 1 || ud !== lastDayOfMonth(uy, um)) return null;
  if (uy < sy || (uy === sy && um < sm)) return null;
  const months = [];
  let year = sy;
  let month = sm;
  while (year < uy || (year === uy && month <= um)) {
    months.push(monthBounds(year, month));
    month += 1;
    if (month > 12) { month = 1; year += 1; }
  }
  return months.length ? months : null;
}

// A whole calendar year, as its twelve months.
function monthsOfYear(year) {
  const value = Number(year);
  if (!Number.isInteger(value) || value < 1970 || value > 9999) return null;
  return Array.from({ length: 12 }, (_, index) => monthBounds(value, index + 1));
}

// Which whole months a range decomposes into, or null when it does not.
function rangeMonthsFor(params = {}) {
  if (String(params.preset || '').toLowerCase() === 'year') return monthsOfYear(params.year);
  if (params.preset) return null;
  return wholeMonthsBetween(params.since, params.until);
}

// Same contract as mergeCachedDays: every part must be present, or nothing.
function mergeCachedMonths(months, lookup, merge) {
  if (!Array.isArray(months) || !months.length) return null;
  const periods = [];
  for (const month of months) {
    const period = lookup(month);
    if (!period) return null;
    periods.push(period);
  }
  return merge(...periods);
}

module.exports = {
  DEFAULT_DAY_LIMIT,
  eachDay,
  rangeDaysFor,
  mergeCachedDays,
  monthsOfYear,
  wholeMonthsBetween,
  rangeMonthsFor,
  mergeCachedMonths
};
