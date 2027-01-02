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
