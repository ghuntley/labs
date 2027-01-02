// Headless audit of act 2 staging: speakers out of frame, hidden behind walls or bystanders, seen from behind,
// cameras inside bodies, and how long each chapter spends in cutscenes.
// node tests/shrek-2/potion/audit.mjs [chapter] [--all] [--aspect 0.46]
import { autoplay } from '../../../games/shrek-2/core/autoplay.js';
import { chapters } from '../../../games/shrek-2/acts/potion/index.js';
import { project } from '../../../games/shrek-2/core/layout.js';
import { angle, yawTo, dist } from '../../../games/shrek-2/core/math.js';

const body = o => {
  const h = o.height, e = o.eye, low = /^(lie|sleep|knocked_out|writhe)/.test(o.pose) || /collapse|faint/.test(o.move?.name || '');
  return { r: o.rig === 'quad' ? h * 0.28 : h * (o.char === 'shrek' && !o.look.startsWith('human') ? 0.24 : 0.17), y0: o.pos[1], y1: low ? o.pos[1] + h * 0.25 : e[1] + h * 0.08, e };
};

export function inspect(g, a, aspect = 16 / 9) {
  const c = g.cam, out = [], W = 1000 * aspect, H = 1000, e = a.eye;
  if (!a.visible) return ['hidden'];
  const q = project(g, e, W, H);
  if (q[2] < 0.1 || q[0] < 0 || q[0] > W || q[1] < 0 || q[1] > H) out.push('offscreen');
  const d = dist(c.pos, e), n = [0, 1, 2].map(i => (c.pos[i] - e[i]) / (d || 1));
  const hit = g.world.ray(e, n, d, 'shot');
  if (hit?.solid && hit.solid.tag !== 'rail') out.push('wall:' + (hit.solid.tag || hit.solid.id || '?'));
  if (d < 0.45 * Math.min(1.2, a.height / 1.8)) out.push('cramped');
  const lying = /^(lie|sleep|knocked_out|writhe)/.test(a.pose);
  const off = Math.abs(angle(yawTo(a.pos, c.pos) - a.yaw));
  if (!lying && off > 1.9 && d < 8) out.push('behind');
  for (const o of g.actors.values()) {
    if (o === a || !o.visible || o.gone || o.mount?.on === a || a.mount?.on === o || (o.mount && o.mount.on === a.mount?.on)) continue;
    const B = body(o), dx = e[0] - c.pos[0], dz = e[2] - c.pos[2], L2 = dx * dx + dz * dz || 1;
    const pts = o.rig === 'quad' ? [o.pos, o.at(0, 0, o.height * 0.4), o.at(0, 0, -o.height * 0.35)] : [o.pos];
    for (const p of pts) {
      const t = Math.max(0, Math.min(1, ((p[0] - c.pos[0]) * dx + (p[2] - c.pos[2]) * dz) / L2));
      if (t > 0.92) continue;
      const y = c.pos[1] + (e[1] - c.pos[1]) * t;
      if (y < B.y0 || y > B.y1) continue;
      if (Math.hypot(p[0] - c.pos[0] - dx * t, p[2] - c.pos[2] - dz * t) < B.r + 0.05) { out.push((t * d < 1 ? 'inside:' : 'blocked:') + o.id); break; }
    }
  }
  return out;
}

export async function audit(id, o = {}) {
  const aspect = o.aspect || 16 / 9, seen = new Set(), rows = [], stat = { cine: 0, play: 0, idle: 0, tries: 0, secrets: 0 };
  let last = 0;
  const r = await autoplay(id, { aspect, each: g => {
    const dt = g.clock - last; last = g.clock;
    stat[g.cine && !g.ui.choices && !g.ui.game && !g.ui.timing ? 'cine' : 'play'] += dt;
    const L = g.line;
    if (!L || seen.has(L.id) || L.t < Math.min(0.7, L.dur * 0.5)) return;
    seen.add(L.id);
    if (!g.cine || g.cam.mode === 'follow') return;
    const a = L.body;
    const issues = a ? inspect(g, a, aspect) : g.speaker({ ...L, vo: false }) || L.vo ? [] : ['nobody'];
    rows.push({ scene: g.scene.id, line: L.id, who: L.who, issues, cam: g.cam.pos.map(v => +v.toFixed(1)), at: a?.pos.map(v => +v.toFixed(1)) });
  } });
  stat.tries = r.stats.tries; stat.flair = r.stats.flair;
  return { rows, stat, r };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const av = process.argv.slice(2), ai = av.indexOf('--aspect'), aspect = ai >= 0 ? +av[ai + 1] : undefined;
  const ids = av[0] && !av[0].startsWith('--') ? [av[0]] : Object.keys(chapters);
  let bad = 0;
  for (const id of ids) {
    const { rows, stat, r } = await audit(id, { aspect });
    console.log(`## ${id}  ${r.time.toFixed(0)}s  cutscene ${stat.cine.toFixed(0)}s  play ${stat.play.toFixed(0)}s  feats ${stat.tries} flair ${stat.flair}  ${r.warnings.join(';')}`);
    for (const x of rows) if (x.issues.length || av.includes('--all')) { if (x.issues.length) bad++; console.log(`  ${x.scene.padEnd(10)} ${x.line.padEnd(13)} ${x.who.padEnd(10)} ${x.issues.join(' ')}  cam=${x.cam} at=${x.at}`); }
  }
  console.log(bad, 'flagged');
}
