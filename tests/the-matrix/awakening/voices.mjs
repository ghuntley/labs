// Finds dialogue that gets cut off. Plays a chapter with voice takes longer than estimated and, optionally,
// a hurried player who finishes every interaction almost at once.
//   node tests/the-matrix/awakening/voices.mjs [chapter] [--hurry] [--scale 1.5]
import { pathToFileURL } from 'node:url';
import { Game, lineSeconds } from '../../../games/the-matrix/core/game.js';
import { autoplay } from '../../../games/the-matrix/core/headless.js';
import { loadChapter } from '../../../games/the-matrix/core/registry.js';

// hurry: how many times faster than the autopilot the player gets through each interaction.
export async function auditVoices(id, { scale = 1.5, hurry = 1, alt = false } = {}) {
  const ch = await loadChapter(id), cut = [];
  let cur = null, beat = '';
  const note = why => { if (cur && cur.t < cur.dur - 0.1) cut.push(`${id}/${beat}: ${cur.id} cut at ${cur.t.toFixed(1)} of ${cur.dur.toFixed(1)} s (${why})`); cur = null; };
  const tap = e => {
    if (e.type === 'beat') { note('beat ended'); beat = e.id; }
    else if (e.type === 'beatDone') note('beat ended');
    else if (e.type === 'line') { note('replaced by ' + e.line.id); cur = e.line; }
    else if (e.type === 'lineEnd' && e.line === cur) note('ended early');
    else if (e.type === 'lineStop') note('stopped');
  };
  const P = Game.prototype, seen = new Set();
  const patch = g => {
    g.tap = tap;
    if (alt) g.choose = (opts, o = {}) => { const k = JSON.stringify(opts), first = !seen.has(k); seen.add(k); return P.choose.call(g, opts, { ...o, auto: first ? opts.length - 1 : 0 }); };
    if (hurry <= 1) return;
    const jump = t => { if (t != null && g.player) g.player.place(g.where(t).pos); };
    g.reach = (t, o) => { jump(t); return P.reach.call(g, t, o); };
    g.interact = (t, l, o) => { jump(t); return P.interact.call(g, t, l, o); };
    g.interactAny = (m, o) => { jump(m[Object.keys(m)[0]].at); return P.interactAny.call(g, m, o); };
    g.qte = o => { const p = P.qte.call(g, o); g.after(0.15, () => g.input.tap(o.action || 'interact')); return p; };
    g.activity = def => P.activity.call(g, { ...def, update(s, dt, g2, inp) {
      for (let i = 0; i < hurry; i++) {
        if (i) { s.t += dt; inp.mx = inp.my = 0; def.bot?.(s, inp, g2); }
        const r = def.update(s, dt, g2, inp);
        if (!(r === undefined || r === false || r === null)) return r;
      }
    } });
  };
  let patched = false;
  const wrapped = { ...ch, beats: ch.beats.map(b => ({ ...b, run(g) { beat = b.id; if (!patched) { patched = true; patch(g); } return b.run(g); } })) };
  const r = await autoplay(wrapped, { limit: 600, env: { voice: (c, l) => (ch.lines[l] ? lineSeconds(ch.lines[l].text) * scale : 0) } });
  return { cut, state: r.state, error: r.error, reason: r.reason, stuck: r.stuck, warnings: r.warnings, said: r.said, beats: r.beats };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2), i = a.indexOf('--scale'), scale = i >= 0 ? +a[i + 1] : 1.5;
  const { chapters } = await import('../../../games/the-matrix/acts/awakening/index.js');
  const ids = a[0] && !a[0].startsWith('--') ? [a[0]] : Object.keys(chapters);
  let n = 0;
  for (const id of ids) {
    const r = await auditVoices(id, { scale, hurry: a.includes('--hurry') ? 6 : 1, alt: a.includes('--alt') });
    n += r.cut.length + (r.state === 'done' ? 0 : 1);
    console.log(id, r.state, r.error?.stack || r.reason || (r.stuck ? JSON.stringify(r.stuck) : ''), r.cut.length ? '\n  ' + r.cut.join('\n  ') : 'clean');
  }
  process.exit(n ? 1 : 0);
}
