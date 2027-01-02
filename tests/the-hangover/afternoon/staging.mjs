// Looks for cameras inside or behind solids, cameras too close to a face, and actors standing in furniture.
// node tests/the-hangover/afternoon/staging.mjs [chapter,...]
import { autoplay } from '../../../games/the-hangover/js/core/autoplay.js';
import { CHAPTERS } from '../../../games/the-hangover/js/core/chapters.js';

const ids = process.argv[2] ? process.argv[2].split(',') : CHAPTERS.filter(c => c.act === 'afternoon' || c.act === 'homecoming').map(c => c.id);
const f = p => p.map(v => v.toFixed(1)).join(',');
for (const id of ids) {
  const seen = new Set(); let n = 0;
  const say = (g, key, msg) => { const k = g.scene.id + key; if (seen.has(k)) return; seen.add(k); console.log(`${id}/${g.scene.id} @${g.sceneT.toFixed(0)} ${g.line?.id || g.ui.game?.kind || g.ui.goal || ''}: ${msg}`); };
  await autoplay(id, { dt: 1 / 15, each(g) {
    if (n++ % 5 || !g.world || g.fx.fade > 0.5) return;
    const c = g.cam, W = g.world, p = c.pos;
    if (c.mode !== 'chase' && !c.shotNow?.mount && !c.blend) {
      const d = [c.look[0] - p[0], c.look[1] - p[1], c.look[2] - p[2]], L = Math.hypot(...d), u = d.map(v => v / L);
      const inS = W.solids.find(s => !s.ghost && p[1] > s.y0 && p[1] < s.y1 && W.inside(s, p[0], p[2]));
      if (inS) say(g, 'in' + c.cuts, `camera ${f(p)} inside ${inS.tag || 'solid'}`);
      else { const h = W.ray(p, u, L - 0.6); if (h) say(g, 'blk' + c.cuts, `camera ${f(p)} -> ${f(c.look)} blocked by ${h.solid.tag || 'solid'} at ${h.t.toFixed(1)}/${L.toFixed(1)}`); }
      if (L < 0.9 && g.line) say(g, 'near' + c.cuts, `camera only ${L.toFixed(2)} from subject at ${f(p)}`);
      for (const a of g.actors.values()) if (a.visible && !a.ride && !a.creature) {
        const e = a.eye, t = (e[0] - p[0]) * u[0] + (e[1] - p[1]) * u[1] + (e[2] - p[2]) * u[2];
        if (t > 0.05 && t < L - 0.7) { const q = Math.hypot(p[0] + u[0] * t - e[0], p[1] + u[1] * t - e[1] + 0.3, p[2] + u[2] * t - e[2]); if (q < 0.4 && t < L * 0.6) say(g, 'occ' + c.cuts, `${a.id} blocks view from ${f(p)}`); }
      }
    }
    for (const a of g.actors.values()) {
      if (!a.visible || a.ride || a.fixed || a.trip || a.leader || a.creature || a.speed > 0.1) continue;
      const s = W.solids.find(s => s.y0 < 1 && s.y1 > 0.5 && W.inside(s, a.pos[0], a.pos[2], 0.05));
      if (s) say(g, 'body' + a.id, `${a.id} stands in ${s.tag || 'solid'} at ${f(a.pos)}`);
    }
  } });
}
