// Ten-pin scoring.
// Frames from a list of rolls: [{ rolls, total }].
export function frames(rolls) {
  const out = []; let i = 0, sum = 0, open = false;
  for (let f = 0; f < 10; f++) {
    const r = rolls.slice(i);
    if (!r.length) { out.push({ rolls: [], total: null }); continue; }
    let n, add = null;
    if (f === 9) { n = Math.min(3, r.length); const done = r.length >= 3 || (r.length === 2 && r[0] + r[1] < 10); if (done) add = r.slice(0, n).reduce((a, b) => a + b, 0); }
    else if (r[0] === 10) { n = 1; if (r.length >= 3) add = 10 + r[1] + r[2]; }
    else { n = Math.min(2, r.length); if (n === 2) { if (r[0] + r[1] === 10) { if (r.length >= 3) add = 10 + r[2]; } else add = r[0] + r[1]; } }
    if (add === null) open = true; else sum += add;
    out.push({ rolls: r.slice(0, n), total: open ? null : sum }); i += n;
  }
  return out;
}
export const total = rolls => { let s = 0; for (const f of frames(rolls)) if (f.total !== null) s = f.total; return s; };
// Where play stands: { frame (0-based), ball, standing, done }. `count` limits the number of frames.
export function turn(rolls, count = 10) {
  let i = 0;
  for (let f = 0; f < count; f++) {
    const a = rolls[i], b = rolls[i + 1], c = rolls[i + 2];
    if (a === undefined) return { frame: f, ball: 0, standing: 10, done: false };
    if (f === 9) {
      if (b === undefined) return { frame: f, ball: 1, standing: a === 10 ? 10 : 10 - a, done: false };
      if (a < 10 && a + b < 10) return { frame: f, ball: 2, standing: 0, done: true };
      if (c === undefined) return { frame: f, ball: 2, standing: a === 10 ? (b === 10 ? 10 : 10 - b) : 10, done: false };
      return { frame: f, ball: 3, standing: 0, done: true };
    }
    if (a === 10) { i += 1; continue; }
    if (b === undefined) return { frame: f, ball: 1, standing: 10 - a, done: false };
    i += 2;
  }
  return { frame: count, ball: 0, standing: 0, done: true };
}
// Points for a shortened game: strikes and spares earn flat bonuses.
export function quickTotal(rolls, count = 10) {
  if (count === 10) return total(rolls);
  let i = 0, s = 0;
  for (let f = 0; f < count && i < rolls.length; f++) {
    const a = rolls[i];
    if (a === 10) { s += 20; i++; continue; }
    const b = rolls[i + 1] ?? 0; s += a + b + (a + b === 10 ? 5 : 0); i += 2;
  }
  return s;
}

// A score sheet for `count` frames: [{ marks: ['X', '', ''], total }]. Shortened games use quickTotal's flat bonuses.
export function sheet(rolls, count = 10) {
  const sym = n => (n === 0 ? '–' : String(n));
  const mark = r => {
    const out = []; let fresh = true, prev = 0;
    r.forEach(n => {
      if (fresh && n === 10) { out.push('X'); return; }
      if (!fresh && prev + n === 10) { out.push('/'); fresh = true; return; }
      out.push(sym(n)); if (fresh) { fresh = false; prev = n; } else fresh = true;
    });
    return out;
  };
  if (count === 10) return frames(rolls).map(f => ({ marks: mark(f.rolls), total: f.total, rolls: f.rolls }));
  const out = []; let i = 0, sum = 0;
  for (let f = 0; f < count; f++) {
    const r = rolls.slice(i, i + 2); if (!r.length) { out.push({ marks: [], total: null, rolls: [] }); continue; }
    const use = r[0] === 10 ? [10] : r; i += use.length;
    const done = use[0] === 10 || use.length === 2;
    if (done) sum += use[0] === 10 ? 20 : use[0] + use[1] + (use[0] + use[1] === 10 ? 5 : 0);
    out.push({ marks: mark(use), total: done ? sum : null, rolls: use });
  }
  return out;
}
// Running score including frames still waiting on a bonus, for live scoreboards.
export function liveTotal(rolls, count = 10) {
  if (count !== 10) return quickTotal(rolls, count);
  let s = 0, i = 0;
  for (let f = 0; f < 10 && i < rolls.length; f++) {
    const a = rolls[i], b = rolls[i + 1] ?? 0, c = rolls[i + 2] ?? 0;
    if (f === 9) { s += a + b + c; break; }
    if (a === 10) { s += 10 + b + c; i++; } else { s += a + b + (a + b === 10 ? c : 0); i += 2; }
  }
  return s;
}
// Names for well-known leaves.
const NAMES = { '7-10': 'Bedposts', '4-6': 'Double pinochle', '4-6-7-10': 'Big four', '2-7': 'Baby split', '3-10': 'Baby split', '5-7': 'Dime store', '5-10': 'Woolworth', '4-6-7-9-10': 'Greek church', '4-6-7-8-10': 'Greek church', '2-4-5-8': 'Bucket', '3-5-6-9': 'Bucket', '1-2-4-7': 'Picket fence', '1-3-6-10': 'Picket fence', '1-2-10': 'Washout', '1-2-4-10': 'Washout', '6-7-10': 'Christmas tree', '4-7-10': 'Christmas tree' };
export const leaveName = left => NAMES[left.join('-')] || '';
