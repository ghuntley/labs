// A finer record of where play stopped, kept on this device beside the checkpoint:
// the valet's position, the line being spoken, errands half done and the tallies
// behind the chapter grade. The checkpoint alone is enough to resume.

const ROAM = new Set(['go', 'use', 'gather', 'carry']);
const num = v => (Number.isFinite(v) ? v : 0);
const r2 = v => Math.round(v * 100) / 100;
// Guards against a bookmark written for an older arrangement of the chapter.
export const stampOf = (c, i) => { const s = c.steps[i]; return s ? `${c.steps.length}:${s.t}:${s.text || s.title || s.pg || ''}` : ''; };

// The step a resume should start from.
export function resumeStep(g) {
  const S = g.S; if (!S) return g.ch.steps.length - 1;
  return S.phase === 'say' && S.s.t !== 'say' && S.s.t !== 'ask' && S.s.t !== 'order' && g.si < g.ch.steps.length - 1 ? g.si + 1 : g.si;
}

export function capture(g) {
  const S = g.S; if (!S || g.done) return null;
  const s = S.s, st = resumeStep(g), b = { ch: g.ch.id, st, id: stampOf(g.ch, st), max: g.max, earned: g.earned, stats: { ...g.stats } };
  if (st !== g.si) return b;
  const D = g.dlg;
  if (D && (s.t === 'say' || S.phase === 'intro' || (s.t === 'ask' && S.phase === 'say'))) {
    const n = D.list.slice(0, D.i).filter(l => !l.cmd && !l.carried).length - (D.pre || 0);
    if (n > 0) b.line = n;
  }
  if (S.phase === 'main' && ROAM.has(s.t)) {
    b.at = [r2(g.p.x), r2(g.p.z), r2(g.p.yaw)];
    if (s.t === 'gather') { const got = S.tg.filter(t => t.done).map(t => t.n); if (got.length) b.got = got; }
    if (s.t === 'carry' && S.tg[0]?.stage === 1 && !s.held) b.held = 1;
  }
  return b;
}

export const fits = (b, c, st) => !!b && typeof b === 'object' && b.ch === c.id && b.st === st && b.id === stampOf(c, st);

export function restore(g, b) {
  if (!fits(b, g.ch, g.si)) return false;
  g.max = Math.max(0, num(b.max)); g.earned = Math.min(g.max, Math.max(0, num(b.earned)));
  for (const k in g.stats) g.stats[k] = Math.max(0, Math.round(num(b.stats?.[k])));
  const S = g.S, s = S?.s; if (!s) return true;
  if (g.dlg && b.line > 0) {
    g.skipping = true;
    let n = Math.min(200, b.line | 0);
    const D = g.dlg, left = D.list.slice(D.i + 1).filter(l => !l.cmd).length - (D.line.beat ? 1 : 0); n = Math.min(n, left);
    if (D.line.beat) g.advance();
    while (n-- > 0 && g.dlg === D) g.advance();
    g.skipping = false;
    if (g.dlg === D) { g.events = g.events.filter(e => e.type !== 'line'); const l = D.line; g.emit('line', { who: l.who, sp: l.sp, text: l.text, key: D.key }); }
  }
  if (S.phase === 'main' && ROAM.has(s.t)) {
    if (s.t === 'gather' && Array.isArray(b.got)) for (const i of b.got) { const t = S.tg[i]; if (t && !t.done && S.got < S.need - 1) { t.done = true; S.got++; g.run(t.item.post, true); } }
    if (s.t === 'carry' && b.held && S.tg[0]?.stage === 0) { const t = S.tg[0]; t.done = true; g.reach(t); g.barkQ.length = 0; }
    if (Array.isArray(b.at) && b.at.length === 3 && b.at.every(Number.isFinite)) {
      const [x, z, yaw] = b.at;
      if (g.G.inside(x, z)) {
        const [fx, fz] = g.G.free(x, z);
        if (Math.hypot(fx - x, fz - z) < 1.5) { g.place(g.p, [fx, fz, yaw]); let i = 0; for (const a of g.actors.values()) if (a.mode === 'follow') g.beside(a, i++); }
      }
    }
  }
  g.events = g.events.filter(e => !['pickup', 'warp', 'fade'].includes(e.type));
  return true;
}
