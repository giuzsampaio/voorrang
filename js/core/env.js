// Environment flags shared by the core modules. No DOM work at import time (Node-safe).

const hasWindow = typeof window !== 'undefined' && typeof location !== 'undefined';

function detectFixture() {
  if (!hasWindow) return false;
  try {
    const flag = new URLSearchParams(location.search).get('fixture');
    if (flag === '1') sessionStorage.setItem('voorrang:fixture', '1');
    if (flag === '0') sessionStorage.removeItem('voorrang:fixture');
    return sessionStorage.getItem('voorrang:fixture') === '1';
  } catch { return false; }
}

/** True when the app runs against tools/fixtures/ (open index.html?fixture=1; ?fixture=0 turns it off). */
export const FIXTURE = detectFixture();

/** Prefix for every content URL. '' in production, 'tools/fixtures/' in fixture mode. */
export const CONTENT_BASE = FIXTURE ? 'tools/fixtures/' : '';

/** Folder that holds `<code>.svg` sign files (used by the scene renderer and as a fallback for signImg). */
export const SIGN_BASE = FIXTURE ? 'tools/fixtures/signs/' : 'assets/signs/';

/** Clock indirection so tests can travel in time: `clock.now = () => fakeMs`. */
export const clock = { now: () => Date.now() };

export const DAY_MS = 86400000;

/** Local calendar day as 'YYYY-MM-DD'. */
export function dayKey(ms = clock.now()) {
  const d = new Date(ms);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

/** Parse 'YYYY-MM-DD' as local noon (noon avoids daylight-saving edge cases). */
export function parseDay(key) {
  const [y, m, d] = String(key).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

/** Whole days from day key `a` to day key `b` (positive when b is later). */
export function dayDiff(a, b) {
  return Math.round((parseDay(b) - parseDay(a)) / DAY_MS);
}

/** Day key shifted by n days. */
export function shiftDay(key, n) {
  const d = parseDay(key);
  d.setDate(d.getDate() + n);
  return dayKey(d.getTime());
}
