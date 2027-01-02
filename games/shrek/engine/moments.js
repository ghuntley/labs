// Remembers when things first happen in a run, so capture tools can return to the same moment.
// Keys: 'line:<id>' 'fx:<name>' 'fx:<name>/<kind>' 'act:<clip>' 'act:<actor>:<clip>' 'pose:<clip>' 'pose:<actor>:<clip>'
// 'sound:<name>' 'cue:<name>' 'game:<kind>' 'game:fight' 'set:<id>'. A '#2' suffix means the second time.
export function watcher() {
  const seen = new Map(), last = new Map(); let g = null, game = '';
  const mark = k => { const n = (seen.get(k)?.n || 0) + 1; const t = g?.clock || 0; if (n === 1) seen.set(k, { n, t }); else { seen.get(k).n = n; seen.set(`${k}#${n}`, { n: 1, t }); } };
  const W = {
    tap(e) {
      if (e.type === 'line') { if (!e.line.bark) mark('line:' + e.line.id); }
      else if (e.type === 'fx' || (e.type === 'emit' && !e.o.fixed)) { mark('fx:' + e.name); if (e.o.kind) mark(`fx:${e.name}/${e.o.kind}`); }
      else if (e.type === 'sound') mark('sound:' + e.name);
      else if (e.type === 'cue') mark('cue:' + e.name);
    },
    look(G) {
      g = G;
      if (G.setId && !seen.has('set:' + G.setId)) mark('set:' + G.setId);
      for (const a of G.actors.values()) {
        let s = last.get(a); if (!s) last.set(a, s = { n: 0, p: '' });
        if (a.act && a.act.n !== s.n) { s.n = a.act.n; mark('act:' + a.act.clip); mark(`act:${a.id}:${a.act.clip}`); }
        if (a.stance !== s.p) { s.p = a.stance; if (s.p && s.p !== 'idle') { mark('pose:' + s.p); mark(`pose:${a.id}:${s.p}`); } }
      }
      const k = G.ui.game?.kind || (G.sys?.fight ? 'fight' : ''); if (k !== game) { game = k; if (k) mark('game:' + k); }
    },
    test: k => () => seen.has(k),
    list: () => [...seen].map(([k, v]) => [k, +v.t.toFixed(2)]),
  };
  return W;
}
