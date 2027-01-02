// Checks cutscene framing against the faces the animator really draws, without rendering.
// node tests/shrek-2/tools/framing.mjs [chapter|act|all] [--aspect 0.46] [--all] [--json out.json]
// Flags speakers whose drawn face is off screen, cropped, hidden by a wall or another body, or seen from behind.
import { writeFileSync } from 'node:fs';
import * as THREE from '../../../games/shrek-2/vendor/three.module.min.js';
import { autoplay } from '../../../games/shrek-2/core/autoplay.js';
import { CHAPTERS } from '../../../games/shrek-2/core/chapters.js';
import { loadChapter } from '../../../games/shrek-2/core/registry.js';
import { viewFov } from '../../../games/shrek-2/core/layout.js';
import { build, eyes as guess, isDown } from '../../../games/shrek-2/core/director.js';
import { createAnim } from '../../../games/shrek-2/anim/index.js';
import { createReframe, drawnEyes } from '../../../games/shrek-2/app/reframe.js';
import { standIn } from '../../../games/shrek-2/app/standin.js';
import { nodeStage } from '../anim/node.mjs';

const av = process.argv.slice(2), opt = (k, d) => { const i = av.indexOf('--' + k); return i < 0 ? d : av.splice(i, 2)[1]; };
const aspect = +opt('aspect', 16 / 9), json = opt('json'), all = av.includes('--all'), sel = av.find(x => !x.startsWith('--')) || 'all';
const { lib } = await nodeStage();
const dt = 1 / 15, v = new THREE.Vector3(), rows = [];

for (const info of CHAPTERS.filter(c => sel === 'all' || c.id === sel || c.act === sel)) {
  const ch = await loadChapter(info.id);
  await lib.preload(ch.cast || []);
  const anim = await createAnim({}), reframe = createReframe(), cam = new THREE.PerspectiveCamera(40, aspect, 0.05, 2000);
  const V = { camera: cam, figs: new Map() }, ctx = { camera: cam }, seen = new Set(); let cuts = -1, n = 0;
  const drop = a => { const f = V.figs.get(a); f.an?.dispose(); f.fig.dispose(); V.figs.delete(a); };
  const eyesOf = a => drawnEyes(V.figs.get(a)) || guess(a);
  await autoplay(ch, { dt, aspect, retries: 1, each: g => {
    const c = g.cam, L = g.line;
    cam.position.fromArray(c.pos); cam.up.set(0, 1, 0); cam.lookAt(v.fromArray(c.look)); cam.fov = viewFov(c.fov, aspect); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    Object.assign(ctx, { g, world: g.world, ground: (x, y, z) => g.world.ground(x, y, z)?.y ?? y });
    for (const [a, f] of V.figs) if (a.gone || f.ref !== a.char + ':' + a.look) drop(a);
    const list = [...g.actors.values()].filter(a => a.visible).sort((x, y) => !!x.mount - !!y.mount);
    for (const a of list) {
      let f = V.figs.get(a);
      if (!f) { const ref = a.char + ':' + a.look, fig = lib.create(ref, { seed: a.seed }) || standIn(ref, {}); f = { ref, fig, an: fig.animate ? null : anim.bind(fig, a), w: a.warped, held: {} }; V.figs.set(a, f); }
      const r = f.fig.root; r.position.fromArray(a.pos); r.rotation.set(a.pitch, a.yaw, a.roll, 'YXZ'); r.scale.setScalar(a.size);
      if (a.mount && typeof a.mount.seat === 'string') { const m = V.figs.get(a.mount.on)?.fig, s = m?.socket?.(a.mount.seat); if (s && !m.root.userData.noSeat) { m.root.updateMatrixWorld(true); s.getWorldPosition(r.position); r.position.y += a.data.lift || 0; } }
      if (f.w !== a.warped) { f.w = a.warped; f.an?.reset(); }
      ctx.held = f.held; ctx.dist = cam.position.distanceTo(r.position);
      if (f.fig.animate) f.fig.animate(dt, a, ctx); else f.an.update(dt, a, ctx);
    }
    reframe(V, g, dt, c.cuts !== cuts); cuts = c.cuts;
    if (!L || !L.id || seen.has(L.id) || L.t < Math.min(0.8, L.dur * 0.5)) return;
    seen.add(L.id);
    const a = L.body; if (!g.cine || c.mode === 'follow' || !a || !a.visible) return;
    const e = eyesOf(a), B = build(a), f = V.figs.get(a), face = (f?.fig.body?.faceSize || 0) * a.size || B.face;
    const p = cam.position.toArray(), d = Math.hypot(e[0] - p[0], e[1] - p[1], e[2] - p[2]) || 1e-3, dir = [0, 1, 2].map(i => (e[i] - p[i]) / d);
    v.fromArray(e).project(cam);
    const half = (face * 0.5) / (d * Math.tan((cam.fov * Math.PI) / 360)), bars = 1 - 0.18 * (g.post.bars || 0), out = [];
    if (v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) out.push('offscreen');
    else if (v.y + half * 0.5 > bars || v.y - half * 0.3 < -bars || Math.abs(v.x) + (half / aspect) * 0.6 > 1) out.push('cropped');
    if (half > 1.3) out.push('tight');
    const hit = g.world.ray(e, dir.map(x => -x), d, 'shot');
    if (hit?.solid && !/rail|cage|balustrade/.test(hit.solid.tag || '')) out.push('wall:' + (hit.solid.tag || hit.solid.id || '?'));
    if (!isDown(a) && d < a.height * 5) { const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), l = Math.hypot(dir[0], dir[2]) || 1; if ((fx * -dir[0] + fz * -dir[2]) / l < -0.35) out.push('behind'); }
    for (const o of list) {
      if (o === a || o.mount?.on === a || a.mount?.on === o || (o.mount && o.mount.on === a.mount?.on) || o.height < a.height * 0.15) continue;
      const O = build(o), oe = eyesOf(o), r = V.figs.get(o).fig.root.position;
      const pts = [[oe[0], oe[1], oe[2], O.face * 0.4]];
      for (let k = 1; k <= 4; k++) { const u = k / 5; pts.push([oe[0] + (r.x - oe[0]) * Math.min(1, u * 3), oe[1] + (r.y - oe[1]) * u, oe[2] + (r.z - oe[2]) * Math.min(1, u * 3), O.half * 0.9]); }
      for (const q of pts) {
        const t = (q[0] - p[0]) * dir[0] + (q[1] - p[1]) * dir[1] + (q[2] - p[2]) * dir[2];
        if (t < -q[3] || t > d - face * 0.3) continue;
        const gap = Math.hypot(q[0] - p[0] - dir[0] * t, q[1] - p[1] - dir[1] * t, q[2] - p[2] - dir[2] * t);
        if (gap < q[3]) { out.push((t < q[3] ? 'inside:' : 'blocked:') + o.id); break; }
      }
    }
    n++;
    rows.push({ ch: ch.id, i: g.index, scene: g.scene.id, line: L.id, who: a.id, pose: a.pose + (a.move ? '+' + a.move.name : ''), kind: c.shotState?.kind || c.mode, issues: out, at: [+v.x.toFixed(2), +v.y.toFixed(2)], size: +half.toFixed(2) });
  } });
  for (const a of [...V.figs.keys()]) drop(a);
  const mine = rows.filter(r => r.ch === ch.id && (all || r.issues.length));
  console.log(`## ${ch.id}: ${mine.filter(r => r.issues.length).length} of ${n} flagged`);
  for (const r of mine) console.log(`  ${String(r.i).padEnd(2)} ${r.scene.padEnd(10)} ${r.line.padEnd(14)} ${r.who.padEnd(10)} ${r.kind.padEnd(7)} ${r.pose.padEnd(18)} ${r.issues.join(' ')}  [${r.at}] ${r.size}`);
}
if (json) writeFileSync(json, JSON.stringify(rows));
console.log(rows.filter(r => r.issues.length).length, 'of', rows.length, 'flagged');
