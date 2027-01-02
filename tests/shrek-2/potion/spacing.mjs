// Headless check of blocking in act 2: bodies overlapping or standing in scenery, floating feet,
// speakers framed in profile, and gameplay cameras that lose the hero.
// node tests/shrek-2/potion/spacing.mjs [chapter]
import { autoplay } from '../../../games/shrek-2/core/autoplay.js';
import { chapters } from '../../../games/shrek-2/acts/potion/index.js';
import { build, eyes, isDown, isSeated } from '../../../games/shrek-2/core/director.js';
import { angle, yawTo, flatDist, offset } from '../../../games/shrek-2/core/math.js';
import { project } from '../../../games/shrek-2/core/layout.js';

const sel = process.argv[2];
const list = await Promise.all(Object.values(chapters).map(c => (typeof c === 'function' ? c() : c)));
const spine = a => { const B = build(a); if (B.quad) return { r: B.half, pts: [-1, 0, 1].map(k => offset(a.pos, a.yaw, 0, 0, k * B.len * 1.1)) }; if (isDown(a)) { const e = eyes(a, B); return { r: B.half * 0.8, pts: [a.pos, e, offset(a.pos, a.yaw, 0, 0, a.height * 0.4)] }; } return { r: B.half * 0.8, pts: [a.pos] }; };
const f1 = p => p.map(v => v.toFixed(1)).join(',');
let total = 0;
for (let ch of list) {
  ch = ch.default || ch; if (sel && ch.id !== sel) continue;
  const seen = new Set(), out = []; let t = 0, lost = {};
  const flag = (g, key, msg) => { const k = g.index + key; if (seen.has(k)) return; seen.add(k); out.push(`  ${g.index} ${g.scene.id.padEnd(10)} ${(g.line?.id || 't' + g.clock.toFixed(0)).padEnd(12)} ${msg}`); };
  await autoplay(ch, { dt: 1 / 15, each: g => {
    if ((t += 1 / 15) < 0.5) return; t = 0;
    const acts = [...g.actors.values()].filter(a => a.visible && !a.gone && !a.mount);
    const c = g.cam, L = g.line;
    if (g.cine && L?.body && c.mode === 'shot') {
      const a = L.body, e = eyes(a), near = acts.filter(o => flatDist(o.pos, a.pos) < 6);
      for (let i = 0; i < near.length; i++) {
        const o = near[i], S = spine(o);
        for (let j = i + 1; j < near.length; j++) {
          const p = near[j]; if (Math.abs(o.pos[1] - p.pos[1]) > 0.45 || /hug|kiss|dip|dance|hold_hands|carry/.test((o.move?.name || o.pose) + (p.move?.name || p.pose))) continue;
          const Q = spine(p); let d = 9; for (const x of S.pts) for (const y of Q.pts) d = Math.min(d, flatDist(x, y));
          if (d < (S.r + Q.r) * 0.85) flag(g, o.id + p.id, `overlap ${o.id}/${p.id} ${d.toFixed(2)} < ${(S.r + Q.r).toFixed(2)}`);
        }
        if (o.mode === 'ground' && !isSeated(o) && !isDown(o)) {
          for (const x of S.pts) if (g.world.push([x[0], o.pos[1], x[2]], S.r * 0.7, Math.min(1.6, o.height))) { flag(g, 'wall' + o.id, `in scenery ${o.id} at ${f1(o.pos)}`); break; }
          const gr = g.world.ground(o.pos[0], o.pos[1], o.pos[2], 0.5); if (gr && Math.abs(gr.y - o.pos[1]) > 0.15 && o.grounded) flag(g, 'air' + o.id, `off floor ${o.id} ${(o.pos[1] - gr.y).toFixed(2)}`);
        }
      }
      if (a.visible && !isDown(a) && L.t > 0.6 && flatDist(c.pos, e) < a.height * 4) {
        const off = Math.abs(angle(yawTo(e, c.pos) - a.yaw));
        if (off > 1.25) flag(g, L.id, `profile ${a.id} ${off.toFixed(2)} ${c.shotState?.kind || 'shot'}${a.gaze?.id ? ' gap ' + flatDist(a.pos, a.gaze.pos).toFixed(1) : ''}`);
      }
    } else if (!g.cine && g.player?.visible && g.post.fade < 0.3 && (g.ui.game || g.play.fight)) {
      const p = project(g, g.player.chest, 160, 90), k = g.index;
      if (!(p[2] > 0) || p[0] < 0 || p[0] > 160 || p[1] < 0 || p[1] > 90) { lost[k] = (lost[k] || 0) + 0.5; if (lost[k] >= 2) flag(g, 'lost', `hero out of frame in ${g.ui.game?.kind || 'fight'} (${c.mode})`); }
    }
  } });
  total += out.length; console.log(`## ${ch.id}: ${out.length}`); if (out.length) console.log(out.join('\n'));
}
console.log(total, 'flagged');
