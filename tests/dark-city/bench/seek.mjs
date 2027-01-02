// Finds the moment a benchmark shot shows. Runs in Node and in the browser.
// Shot: { id, ch, scene, beat, kind, goal, line, until, at, pick }
//   line   dialogue id ('call.2'); the beat holding it is found afresh, so restaging does not lose it
//   kind, goal   the beat's kind and goal, used to find the beat again if beats moved
//   until  JS expression over g
//   at     seconds after the trigger
//   idle   the player stands still once the trigger is reached

function holds(o, grp, n, depth = 0) {
  if (!o || typeof o !== 'object' || depth > 40) return false;
  if (Array.isArray(o)) return o.some(x => holds(x, grp, n, depth + 1));
  for (const k of ['say', 'over']) {
    if (typeof o[k] !== 'string') continue;
    const [name, range] = o[k].split(':');
    if (name !== grp) continue;
    if (!range) return true;
    const [a, b] = range.split('-').map(Number);
    if (n >= a && n <= (b || a)) return true;
  }
  for (const k in o) if (k !== 'set' && holds(o[k], grp, n, depth + 1)) return true;
  return false;
}

export function locate(chapter, s) {
  const si = chapter.scenes.findIndex(x => x.id === s.scene);
  if (si < 0) throw new Error(`no scene ${s.ch}/${s.scene}`);
  const B = chapter.scenes[si].beats;
  let beat = Math.min(s.beat || 0, B.length - 1);
  const nearest = f => { let best = -1; B.forEach((b, i) => { if (f(b) && (best < 0 || Math.abs(i - beat) < Math.abs(best - beat))) best = i; }); return best; };
  if (s.line) {
    const [grp, n] = s.line.split('.'), i = nearest(b => holds(b, grp, +n));
    if (i >= 0) beat = i; else if (holds(chapter.scenes[si].init, grp, +n)) beat = 0;
  } else if (s.kind) {
    let i = s.goal ? nearest(b => b.k === s.kind && b.goal === s.goal) : -1;
    if (i < 0) i = nearest(b => b.k === s.kind);
    if (i >= 0) beat = i;
  }
  return { si, beat };
}

export function trigger(s) {
  if (s.line) return g => g.line?.l.id === s.line;
  if (s.until) return new Function('g', `try { return !!(${s.until}); } catch { return false; }`);
  return null;
}

// Autopilot input. While seeking, earlier lines are cut short.
export function drive(botInput, g, seeking, idle) {
  const k = botInput(g); k.skip = false;
  if (idle && !seeking) { for (const n in k) k[n] = typeof k[n] === 'boolean' ? false : n === 'pick' ? -1 : 0; return k; }
  if (seeking) { k.next = true; if (g.line) g.line.t = Math.max(g.line.t, g.line.dur); }
  else { k.next = false; if (g.choice && g.beatT < 1) k.pick = -1; }
  return k;
}
export const LIMIT = 400;
