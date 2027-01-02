// Shared fighter state, movement against the world, and animation helpers.
import { WEAPONS, SURFACES } from '../core/vocab.js';
import { clamp, damp, dist2, yawTo, wrap, approach } from '../core/util.js';
import { TUNE, GUNS } from './tuning.js';

export const isGun = w => WEAPONS[w]?.kind === 'gun';
export const gunOf = w => GUNS[w] || GUNS.pistol;
export const live = a => !!a && a.alive && !a.removed;
export const flat = (x, z) => { const l = Math.hypot(x, z); return l > 1e-6 ? [x / l, 0, z / l] : [0, 0, 0]; };
export const dirTo = (a, b) => flat(b[0] - a[0], b[2] - a[2]);
export const angleTo = (a, p) => wrap(yawTo(a.pos, p) - a.yaw);

export function makeFighter(o = {}) {
  return {
    state: 'idle', t: 0, st: 0, dur: 0, ammo: 0, reserve: 0, inv: 0, def: {},
    kv: [0, 0, 0],            // knockback velocity
    stop: 0,                  // local hit stop, real seconds
    mv: null,                 // current move
    tele: null,               // telegraph {kind, t, dur, target}
    guard: 0, guardMax: 0, guardT: 0, poise: 0,
    target: null, token: null, cool: 0, flash: 0, hurtT: 9, juggle: 0, air: false,
    ...o,
  };
}

export function setState(a, s, dur = 0) { const f = a.f; f.state = s; f.st = 0; f.dur = dur; }

// Play a clip owned by combat. `root:false` tells the animator that combat moves the body.
// `alt` names a preferred variant: used directly when the library lists it, otherwise offered to the view.
// `flip` mirrors a clip whose travel combat mirrors too, whichever animator draws it.
export function play(a, clip, o = {}) {
  // A context-aware animator picks these variants itself, and shared clip names replicate over the network.
  const auto = adaptive(a.g), listed = !auto && o.alt && a.g.env.clips?.[o.alt];
  a.anim(listed ? o.alt : clip, { fade: 0.08, root: false, hold: false, ...o });
  if (a.act && !auto) { if (o.mirror && !listed) a.act.mirror = true; if (o.alt && !listed) a.act.alt = o.alt; }
  if (a.act && o.flip) a.act.mirror = true;
  if (a.f) a.f.seq = a.act?.seq;
  return a.act;
}
// True when the animation library supplies authored spacing and travel.
export const authored = g => !!g.env.clips?.jab?.limb;
// True when the runtime animator itself adapts clips to combat state (juggles, carried lift, variants).
// The view confirms it; headless runs infer it from a clip that shipped with that animator.
export const adaptive = g => g.combat?.adaptive ?? !!g.env.clips?.dive_shoot_f;
// True when that animator keeps the height baked into combat's own airborne strikes.
export const keepsLift = g => g.combat?.keepsLift ?? !!g.env.clips?.throw_hip?.throws;
export const ownAct = a => !!a.act && a.act.seq === a.f?.seq;
export function stopOwn(a) { if (ownAct(a)) a.stopAnim(); }

export function clipInfo(g, clip) {
  const m = g.clip(clip);
  const dur = m.dur > 0 ? m.dur : 0.5;
  const hits = m.hits && m.hits.length ? m.hits : [dur * 0.4];
  return { dur, hits, meta: m };
}


// Travel authored for a clip, in the actor's frame (x = left, z = forward).
export function rootAt(m, t) {
  const P = m?.path; if (!P || P.length < 3) return [0, 0, 0];
  const n = P.length / 3, f = clamp(t / m.dur * n, 0, n), i = Math.min(n - 1, Math.floor(f)), u = f - i, o = [0, 0, 0];
  for (let d = 0; d < 3; d++) { const a = i ? P[(i - 1) * 3 + d] : 0; o[d] = a + (P[i * 3 + d] - a) * u; }
  return o;
}
// Carry a body along its current clip's authored travel. Returns the wall it met, if any.
export function followRoot(g, a, dt) {
  const r = a.f.root; if (!r) return null;
  if (a.act !== r.act) { a.f.root = null; return null; }
  const t = Math.min(r.act.t, r.act.dur), p0 = rootAt(r.meta, r.t), p1 = rootAt(r.meta, t); r.t = t;
  if (t >= r.act.dur) a.f.root = null;
  const x = (p1[0] - p0[0]) * r.k * (r.flip ? -1 : 1), z = (p1[2] - p0[2]) * r.k, c = Math.cos(a.yaw), s = Math.sin(a.yaw);
  const dx = x * c + z * s, dz = -x * s + z * c;
  const hit = safeMove(g, a, dx, dz), l = Math.hypot(dx, dz);
  if (!hit || hit.edge || l < 1e-5) return null;
  if (hit.normal && -(hit.normal[0] * dx + hit.normal[2] * dz) / l < 0.4) return null;
  const speed = l / Math.max(dt, 1e-3);
  if (speed > 1.5) a.f.root = null;
  return speed > 1.5 ? { ...hit, speed: Math.max(speed, r.slam || 0) } : null;
}

// ---------------------------------------------------------------- world queries
export function groundAt(g, x, y, z, step = TUNE.move.stepUpM) { return g.world.ground(x, y, z, step); }

// Move horizontally with collision, in substeps so fast moves cannot tunnel.
export function slideMove(g, a, dx, dz, h = a.height) {
  const l = Math.hypot(dx, dz); if (l < 1e-7) return null;
  const n = Math.min(8, Math.ceil(l / 0.25)); let hit = null;
  for (let i = 0; i < n; i++) {
    a.pos[0] += dx / n; a.pos[2] += dz / n;
    const c = g.world.collide(a.pos, a.radius, h, TUNE.move.stepUpM); if (c) hit = c;
  }
  return hit;
}

export function safeGround(g, x, y, z, drop = TUNE.move.safeEdgeM) {
  const gr = g.world.ground(x, y, z, TUNE.move.stepUpM);
  return gr && y - gr.y <= drop ? gr : null;
}

// Like slideMove but refuses to step off ledges.
export function safeMove(g, a, dx, dz) {
  if (!a.grounded) return slideMove(g, a, dx, dz);
  const l = Math.hypot(dx, dz); if (l < 1e-7) return null;
  const px = a.pos[0] + dx + dx / l * 0.25, pz = a.pos[2] + dz + dz / l * 0.25;
  if (!safeGround(g, px, a.pos[1], pz) && safeGround(g, a.pos[0], a.pos[1], a.pos[2])) return { edge: true, normal: [-dx / l, 0, -dz / l] };
  return slideMove(g, a, dx, dz);
}

export function wallAhead(g, pos, dir, max, up = 1.0, kind = 'walk') {
  return g.world.raycast([pos[0], pos[1] + up, pos[2]], dir, max, kind);
}

// Nearest wall around a point: {normal, t, pos, col, dir}
export function wallAround(g, pos, max, n = 8, up = 1.0, filter) {
  let best = null;
  for (let i = 0; i < n; i++) {
    const an = i / n * Math.PI * 2, d = [Math.sin(an), 0, Math.cos(an)];
    const h = wallAhead(g, pos, d, best ? best.t : max, up);
    if (h && Math.abs(h.normal[1]) < 0.5 && (!filter || filter(h))) best = { ...h, dir: d };
  }
  return best;
}

export const isClip = c => !!c && !!c.src?.clip;

// Find a clear standing spot near p.
export function clearSpot(g, p, r = 0.35) {
  const ok = (x, z) => {
    const gr = g.world.ground(x, p[1] + 0.5, z, 0.6); if (!gr) return null;
    const q = [x, gr.y, z]; return g.world.collide(q, r, 1.7) ? null : q;
  };
  const here = ok(p[0], p[2]); if (here) return here;
  for (let ring = 1; ring <= 8; ring++) for (let i = 0; i < 8; i++) {
    const an = i * Math.PI / 4 + ring, q = ok(p[0] + Math.sin(an) * ring * 0.6, p[2] + Math.cos(an) * ring * 0.6);
    if (q) return q;
  }
  return [...p];
}

// Vertical physics for AI fighters and knocked bodies. Returns impact speed on landing, else 0.
export function fall(g, a, dt, gMul = 1) {
  const gr = g.world.ground(a.pos[0], a.pos[1], a.pos[2], TUNE.move.stepUpM);
  if (a.grounded && a.vel[1] <= 0) {
    if (gr && a.pos[1] - gr.y < TUNE.move.snapDownM) { a.pos[1] = gr.y; a.vel[1] = 0; a.surface = gr.mat; return 0; }
    if (!gr && g.world.floor !== null) return 0;
    a.grounded = false;
  }
  a.vel[1] = Math.max(-TUNE.move.maxFallMps, a.vel[1] - 18 * gMul * dt);
  const ny = a.pos[1] + a.vel[1] * dt;
  if (a.vel[1] > 0) { const c = g.world.ceiling(a.pos[0], a.pos[1] + 0.5, a.pos[2]); if (ny + a.height > c) { a.vel[1] = 0; return 0; } }
  a.pos[1] = ny;
  const g2 = gr || g.world.ground(a.pos[0], a.pos[1] - a.vel[1] * dt, a.pos[2], 0.1);
  if (g2 && a.pos[1] <= g2.y && a.vel[1] <= 0) { const v = -a.vel[1]; a.pos[1] = g2.y; a.vel[1] = 0; a.grounded = true; a.surface = g2.mat; return Math.max(v, 0.01); }
  return 0;
}

// Apply decaying knockback. Returns the wall hit, if any.
export function knockback(g, a, dt) {
  const kv = a.f.kv, s = Math.hypot(kv[0], kv[2]);
  if (s < 0.05) { kv[0] = kv[2] = 0; return null; }
  if (a.f.hero && !a.grounded && !safeGround(g, a.pos[0] + kv[0] * 0.1, a.pos[1], a.pos[2] + kv[2] * 0.1, 3)) { kv[0] = kv[2] = 0; return null; }   // never knock the player off a roof
  const hit = safeMove(g, a, kv[0] * dt, kv[2] * dt);
  const k = a.grounded ? (s > TUNE.melee.knockFastMps ? TUNE.melee.knockFastDecayK : TUNE.melee.knockDecayK) : 1.5;
  kv[0] = damp(kv[0], 0, k, dt); kv[2] = damp(kv[2], 0, k, dt);
  if (hit) { kv[0] = kv[2] = 0; if (!hit.edge) return { ...hit, speed: s }; }
  return null;
}

export function separate(g, list, dt) {
  const gap = TUNE.move.bodyGapM;
  for (let i = 0; i < list.length; i++) {
    const a = list[i]; if (!pushable(a)) continue;
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j]; if (!pushable(b)) continue;
      const dx = b.pos[0] - a.pos[0], dz = b.pos[2] - a.pos[2];
      if (Math.abs(dx) > gap || Math.abs(dz) > gap || Math.abs(a.pos[1] - b.pos[1]) > 1.2) continue;
      const d = Math.hypot(dx, dz); if (d >= gap) continue;
      const nx = d > 1e-4 ? dx / d : Math.sin(i * 2.4), nz = d > 1e-4 ? dz / d : Math.cos(i * 2.4);
      const push = Math.min(gap - d, (gap - d) * TUNE.move.separationK * dt + 0.002);
      const wa = fixedBody(a) ? 0 : fixedBody(b) ? 1 : 0.5, wb = fixedBody(b) ? 0 : 1 - wa;
      if (wa) safeMove(g, a, -nx * push * wa, -nz * push * wa);
      if (wb) safeMove(g, b, nx * push * wb, nz * push * wb);
    }
  }
}
const pushable = a => live(a) && a.f && a.solid && a.visible && a.mode === 'ground' && !a.f.ghost && a.f.state !== 'down';
const fixedBody = a => a.f.puppet || a.f.passive || a.goal || a.f.anchored || a.f.state === 'paired';

// ---------------------------------------------------------------- surfaces
const SURF = [[/glass|mirror|screen/, 'glass'], [/metal|chrome|brass|copper|corrugated/, 'metal'], [/wood|tatami/, 'wood'], [/brick/, 'brick'],
  [/plaster|wallpaper|ceiling/, 'plaster'], [/marble|granite|stone|terrazzo/, 'stone'], [/tile|linoleum/, 'tile'], [/carpet/, 'carpet'],
  [/fabric|curtain|leather/, 'fabric'], [/cardboard|paper/, 'paper'], [/dirt|foliage|gravel/, 'dirt'], [/water/, 'water'], [/flesh|organic/, 'flesh']];
export function surfaceOf(mat) {
  if (!mat) return 'concrete'; if (SURFACES.includes(mat)) return mat;
  for (const [r, s] of SURF) if (r.test(mat)) return s; return 'concrete';
}
export const impactSfx = s => ({ metal: 'impact_metal', wood: 'impact_wood', glass: 'impact_glass', flesh: 'impact_flesh', paper: 'impact_wood' })[s] || 'impact_concrete';

export function approachAngle(a, b, k, dt) { return a + wrap(b - a) * (1 - Math.exp(-k * dt)); }
export { clamp, damp, dist2, yawTo, wrap, approach };
