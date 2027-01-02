// Gameplay presentation: attack warnings, sight cones, ground markers, lobbed shots and course furniture.
import * as THREE from '../vendor/three.module.min.js';
import { DRAW, drawFight, wantsFight } from './draw.js';
import { createMarks } from './marks.js';
import { createCourse, COURSE_KIT } from './course.js';
import { SHOW } from './tuning.js';

const LOB = { magic: SHOW.magic, fire: SHOW.heavy, rock: SHOW.heavy };
const LOOSE = /dirt|sand|mud|gravel/;

export async function createPlayView(V) {
  const root = new THREE.Group(); root.name = 'play'; V.scene.add(root);
  const marks = createMarks(V, root), course = createCourse(V, root), fx = V.fx;
  const lobs = new Map(), shots = [];
  const drop = s => { s.rock?.removeFromParent(); };
  let stride = 0, last = null, rush = 0;

  return {
    draw: DRAW, overlay: g => (wantsFight(g) ? drawFight : null),
    async preload() { await Promise.all([Promise.resolve(V.world.preload(COURSE_KIT)).catch(() => {}), course.load()]); },
    event(e, g) {
      if (!fx?.spawn) return;
      if (e.type === 'perfectDodge' && e.actor) { marks.burst(0, e.actor.pos, 0, 2.6, 2.6, '#a8e0ff'); fx.spawn('sparkle', { actor: e.actor, color: '#a8e0ff', scale: 1.5 }); }
      else if (e.type === 'hit' && e.heavy && e.target?.grounded !== false && e.target?.pos && (V.q?.detail ?? 2) > 0) fx.spawn('skid', { pos: [...e.target.pos], dir: e.dir, scale: 0.7, surface: e.target.surface });
      else if (e.type === 'ko' && e.target?.pos) marks.burst(0, e.target.pos, 0, 1.8 + e.target.radius, 1.8 + e.target.radius, '#ffd070');
    },
    clear() { marks.clear(); course.clear(); for (const s of lobs.values()) drop(s); lobs.clear(); shots.length = 0; last = null; },
    update(g, dt, rdt) {
      const P = g.play; marks.begin(g, rdt);
      if (P) {
        for (const f of P.fighters) {
          const F = f.f; if (!F || !f.alive) continue;
          if (F.state === 'rush' && dt > 0 && (rush -= dt) <= 0) { rush = 0.12; fx?.spawn?.('skid', { pos: [...f.pos], scale: 0.6 + f.radius, surface: f.surface }); }
          const t = F.tele; if (!t) continue;
          const col = F.at?.shot === 'magic' ? SHOW.magic : t.heavy ? SHOW.heavy : SHOW.light;
          if (t.shape === 'arc') marks.add(f, 1, t.pos, t.yaw, t.r, t.r, col, t.u, { arc: t.arc });
          else if (t.shape === 'line' || t.shape === 'charge') { const c = t.shape === 'charge'; marks.add(f, 2, t.pos, t.yaw, (c ? Math.max(1.6, f.radius * 2) : t.width) / 2 + 0.2, t.len + (c ? 2 : 0), col, t.u); }
          else if (t.shape === 'shot') marks.add(f, 2, t.pos, t.yaw, 0.22, Math.min(t.len, 16), col, t.u, { alpha: 0.75, burst: false });
          else marks.add(f, 0, t.pos, 0, t.r, t.r, col, t.u, { burst: t.shape !== 'lob' });
        }
        shots.length = 0; for (const s of P.shots) shots.push(s);
        for (const z of P.zones) {
          if (z.kind !== 'lob' || z.t <= 0) continue;
          const u = Math.min(1, z.t / z.dur); marks.add(z, 0, z.pos, 0, z.r, z.r, LOB[z.shot] || SHOW.heavy, u);
          let s = lobs.get(z);
          if (!s) {
            lobs.set(z, s = { pos: [0, 0, 0], kind: z.shot || 'magic', hostile: true, alive: true, scale: SHOW.lobScale[z.shot] || 2 });
            if (z.shot === 'rock') { s.rock = new THREE.Group(); const b = V.world.prop('boulder', { variant: 'b' }); b.scale.multiplyScalar(0.45); b.position.y = -0.5; s.rock.add(b); root.add(s.rock); }
          }
          s.pos[0] = z.from[0] + (z.pos[0] - z.from[0]) * u; s.pos[1] = z.from[1] + (z.pos[1] - z.from[1]) * u + 16 * u * (1 - u); s.pos[2] = z.from[2] + (z.pos[2] - z.from[2]) * u;
          if (s.rock) { s.rock.position.fromArray(s.pos); s.rock.rotation.set(z.t * 6, z.t * 3, 0.4); } else shots.push(s);
        }
        if (lobs.size) for (const z of lobs.keys()) if (z.done || !P.zones.includes(z)) { drop(lobs.get(z)); lobs.delete(z); }
        if (P.enc?.zone) marks.add(P.enc.zone, 0, P.enc.zone.at, 0, P.enc.zone.r, P.enc.zone.r, SHOW.zone, 0, { style: 'zone', alpha: 0.9 });
        fx?.shots?.(shots, g);
      }
      course.update(g, dt);
      const s = g.ui.activity;
      if (s?.kind === 'sneak') {
        for (const w of s.guards) { const seen = w.see > 0.5; marks.add(w, 1, w.a.pos, w.yaw, w.range, w.range, seen ? SHOW.heavy : SHOW.sight, seen ? s.alert : 0, { arc: w.fov / 2, style: 'sight' }); }
        for (const h of s.hide) marks.add(h, 0, [h[0], g.world.height(h[0], h[1], g.player.pos[1] + 2), h[1]], 0, h[2], h[2], SHOW.safe, 0, { style: 'zone', alpha: 0.6 });
      }
      if (s?.kind === 'catch') for (const d of s.drops) marks.add(d, 0, d.ground, 0, 0.6, 0.6, d.bad ? SHOW.heavy : SHOW.safe, Math.max(0, 1 - d.y / 8), { style: 'drop' });
      if (s?.kind === 'juggle') for (const m of s.spots) if (m.v > 0.3) marks.add(m, 0, g.where(m.at).pos, 0, 1.3, 1.3, m.v > 0.75 ? SHOW.heavy : SHOW.light, m.v, { alpha: 0.75, burst: false });
      marks.end(rdt);
      // A running hero kicks up a little dust on loose ground.
      const p = g.player;
      if (p && dt > 0 && !g.cine && !s?.marks && p.grounded && p.speed > SHOW.stepMinMps && LOOSE.test(p.surface || '') && (V.q?.detail ?? 2) > 0) {
        stride += p.speed * dt;
        if (stride > SHOW.stepEveryM * Math.max(0.6, p.height / 1.8)) { stride = 0; last = !last; fx?.spawn?.('footstep', { pos: p.at(last ? 0.15 : -0.15, 0, -0.1), scale: Math.min(1.6, Math.max(0.5, p.height / 1.6)), surface: p.surface, yaw: p.yaw }); }
      }
    },
  };
}
