// The film's signature effects.
import * as THREE from '../vendor/three.module.min.js';
import { HASH_GLSL } from './compat.js';
import { TUNE } from './tuning.js';
import { SPR } from './textures.js';
import { DK } from './distort.js';
import { PROF, boltPath, boltTree } from './ribbons.js';
import { BodyRef, snapshot, LIMBS } from './figure.js';
import { ChunkSet } from './chunks.js';
import { PREMUL } from './batch.js';
import { OUT_GLSL } from './grab.js';
import { add, sub, mul, mix, unit, len, cross, clamp, smooth, easeOut, basis, makeRng, noise1 } from './util.js';

const UP = [0, 1, 0], ELEC = [0.45, 0.65, 1.0], CODE = TUNE.codeColor;
const bell = (a = 0.2, b = 0.6) => u => smooth(0, a, u) * (1 - smooth(b, 1, u));

export function signature(ctx, K, E) {
  const R = ctx.rng;
  const body = e => new BodyRef(ctx, e);
  const glyph = (p, v, life, s, c = CODE, k = 3) => { const g = ctx.spr.glyph(p[0], p[1], p[2], life, s); K.velv(g, v); K.rgb(g, c, k); g.fps = R() < 0.5 ? 12 : 0; g.aspect = 1.25; g.fout = 0.6; return g; };

  // ------------------------------------------------------------ code
  E.code_burst = e => {
    const stacked = ctx.seen('shatter_body', e.pos, 2), k = stacked ? Math.min(e.scale, 0.8) : e.scale, c = e.color || CODE, p = e.pos, B = e.actor || e.figure ? body(e) : null;
    const n = K.n1((e.o.count || 70) * Math.sqrt(k));
    for (let i = 0; i < n; i++) {
      const q = B ? B.sample() : add(p, R.dir(), 0.15 * k * R()), d = e.dir ? R.cone(e.dir, 0.5) : unit(add(sub(q, p), R.dir(), 0.5), UP);
      const g = glyph(q, mul(d, R.range(1.5, 6) * Math.sqrt(k)), R.range(0.6, 1.5), R.range(0.035, 0.08) * clamp(k, 0.7, 1.8), i % 9 ? c : [0.8, 1, 0.9], 3);
      g.drag = 3.5; g.grav = i % 2 ? 2.5 : -0.3;
    }
    // columns that pour down from the burst
    for (let i = K.n(8 * k); i > 0; i--) { const q = add(p, [R.sym(0.6), R.range(0, 0.8), R.sym(0.6)], k); for (let j = 0; j < 5; j++) { const g = glyph([q[0], q[1] - j * 0.1, q[2]], [0, 0, 0], 0.5, 0.045, j === 4 ? [0.8, 1, 0.9] : c, 2.5); g.age = -(i * 0.03 + j * 0.05); } }
    if (!stacked) { K.glow(p[0], p[1], p[2], 0.8 * k, c, 0.8 * K.flashK(), 0.4, { s1: 1.3 * k }); K.light(p, c, 18 * k, 0.5, 7 * k); }
    K.wave({ kind: 'glitch', pos: p, r0: 0.8 * k, r1: 1.1 * k, life: 0.35, str: 1, param: 0.5, color: c, glow: 0.15 });
  };

  // Arriving: a column of code condenses into the body. Leaving: the body unravels upward into streaks.
  function jack(e, out) {
    const B = body(e), dur = e.o.dur || TUNE.jackSec, c = e.color || CODE, f0 = [...B.feet()], h = B.h;
    const full = e.o.screen ?? e.o.cinematic ?? e.noPos;
    if (full) {
      ctx.screen.push('tunnel', 1, dur, { dir: out ? -1 : 1, env: out ? u => smooth(0, 0.7, u) * (1 - smooth(0.92, 1, u)) : u => 1 - smooth(0.25, 1, u) });
      ctx.screen.push('warp', 1, dur, { env: bell(0.3, 0.5) });
      ctx.screen.push('flash', 0.6, dur * 0.4, { color: [0.6, 1, 0.8], delay: dur * (out ? 0.7 : 0.55), env: bell(0.4, 0.4) });
    }
    if (e.noPos) return;
    // Someone reclining in a jack-in chair stays in their body: a jolt at the neck and code washing over them.
    const seated = e.o.kind === 'chair' || (e.o.kind !== 'arrive' && e.o.kind !== 'leave' && e.actor && /lie_chair|jack/.test(String(e.actor.base || '')));
    if (seated) {
      const hd = () => B.joint('neck');
      const n0 = hd();
      ctx.arcs(hd, () => add(hd(), R.dir(), R.range(0.15, 0.35)), { dur: Math.min(0.5, dur), n: 3, color: mix(c, [0.6, 0.8, 1], 0.6), width: 0.012, jag: 0.3 });
      K.glow(n0[0], n0[1], n0[2], 0.25, c, 3 * K.flashK(), 0.3, { s1: 0.5 });
      K.light(add(n0, UP, 0.3), c, 12, dur, 5, { flicker: 0.4 });
      K.wave({ kind: 'ring', pos: n0, r0: 0.05, r1: 0.9, life: 0.6, str: 1.2, width: 0.1, color: c, glow: 0.15 });
      let acc = 0; const drive = e.o.drive !== false;
      ctx.task(dur, (dt, t) => {
        const u = t / dur, env = bell(0.2, 0.5)(u);
        if (drive) B.effect('code', env * 0.7);
        acc += dt * 60 * ctx.qp * env;
        while (acc > 1) { acc--; const q = B.sample(); const g = glyph(q, [R.sym(0.1), R.range(0.3, 1.0), R.sym(0.1)], R.range(0.4, 0.8), 0.025, c, 2.5); g.fin = 0.2; }
      }, () => { if (drive) B.effect('code', 0); });
      return;
    }
    const drive = e.o.drive !== false && !!(B.figure || B.actor);
    let acc = 0; const L = ctx.light.hold(add(f0, UP, 1.2), c, 0, 8);
    const cols = Array.from({ length: Math.max(6, Math.round(26 * clamp(ctx.qp, 0.4, 1))) }, () => { const a = R() * 6.283, r = R.range(0.1, 0.45); return [Math.cos(a) * r, Math.sin(a) * r, R.range(0, 0.4), R.range(0.7, 1.3)]; });
    ctx.task(dur, (dt, t) => {
      const u = t / dur, f = B.feet(), env = bell(0.15, 0.65)(u);
      L.p = add(f, UP, 1.2); L.I = 25 * env;
      if (drive) { B.effect('code', out ? smooth(0, 0.4, u) : 1 - smooth(0.45, 1, u)); if (e.o.dissolve !== false) B.effect('dissolve', out ? smooth(0.35, 0.9, u) : 1 - smooth(0.1, 0.6, u)); }
      // falling (in) or rising (out) streams around the body
      for (let i = 0; i < cols.length; i++) {
        const [x, z, ph, sp] = cols[i], head = ((u * 1.6 * sp + ph) % 1.3) * (h + 1.5);
        for (let j = 0; j < 7; j++) {
          const y = out ? head - j * 0.11 : h + 1.2 - head + j * 0.11; if (y < 0 || y > h + 1.4) continue;
          const a = env * (1 - j / 7), w = j === 0;
          ctx.spr.put((i * 7 + j * 13 + ((t * 15) | 0)) % 64, f[0] + x, f[1] + y, f[2] + z, 0.05, w ? 2.5 : c[0] * 3, w ? 3 : c[1] * 3, w ? 2.7 : c[2] * 3, a, 1, 0, 0, 1, 0, 0, 0, 0, 1.25, 1);
        }
      }
      ctx.spr.put(SPR.glow, f[0], f[1] + h * 0.55, f[2], 0.7, c[0], c[1], c[2], 0.5 * env, 1, 0, 0, 1, 0, 0, 0, 0, 1.8);
      ctx.rib.seg([f[0], f[1], f[2]], [f[0], f[1] + h + 3, f[2]], 0.35, 0.1, mul(c, 1.5), 0.35 * env, 0, PROF.soft);
      const ry = f[1] + (out ? u : 1 - u) * h;
      ctx.spr.put(SPR.ring, f[0], ry, f[2], 0.5, c[0] * 3, c[1] * 3, c[2] * 3, env, 1, 2, 0, 1, 0);
      acc += dt * 90 * ctx.qp * env;
      while (acc > 1) {
        acc--; const q = B.sample();
        if (out) { const g = glyph(q, [R.sym(0.2), R.range(1.5, 4), R.sym(0.2)], R.range(0.4, 0.9), 0.04, c); g.grav = -4; }
        else { const s = add(q, [R.sym(0.5), R.range(0.8, 1.8), R.sym(0.5)]); glyph(s, mul(sub(q, s), 2.5), 0.4, 0.04, c); }
      }
    }, () => { L.remove(); if (drive) { B.effect('code', 0); B.effect('dissolve', out && e.o.keepHidden ? 1 : 0); } });
    K.wave({ kind: 'glitch', pos: add(f0, UP, h / 2), r0: 0.6, r1: 0.7, aspect: 1.8, life: dur, str: 0.8, param: 0.35, color: c, glow: 0.1, env: bell(0.2, 0.6), fadePow: 0.01 });
    K.ring(add(f0, UP, 0.03), UP, 0.2, 1.6, 0.8, c, 2, { delay: out ? dur * 0.6 : dur * 0.3 });
  }
  E.jack_in = e => jack(e, false);
  E.jack_out = e => jack(e, true);

  // ------------------------------------------------------------ agent morph
  // A violent shiver: the silhouette tears sideways, ghost copies jitter around it and the air boils.
  const POSED = [['upperChest', 0.4], ['hips', 0.36], ['shinL', 0.24], ['shinR', 0.24], ['footL', 0.18], ['footR', 0.18], ['foreArmL', 0.18], ['foreArmR', 0.18]];
  E.agent_morph = e => {
    const B = body(e), dur = e.o.dur || TUNE.morphSec, h = B.h, c = e.color || [0.7, 0.85, 0.9];
    const wantGhosts = e.o.ghosts !== false && ctx.detail >= 1; let ghosts = null, ghostOf = null;
    let swapped = false, tick = 0; const seed = R() * 50;
    const swapAt = e.o.swapAt ?? 0.5;
    ctx.task(dur, (dt, t) => {
      const u = t / dur, env = Math.sin(Math.PI * clamp(u)) ** 0.7 * (0.75 + 0.25 * Math.sin(t * 60)), f = B.feet();
      if (!swapped && u >= swapAt) { swapped = true; e.o.onSwap?.(); }
      if (e.o.drive !== false) B.effect('morph', env);
      const ch = B.chest(), mo = 0.4 + 0.6 * (ctx.R.settings?.motion ?? 1);
      // pull the card toward the camera so it covers the body
      const tc = unit(sub(ctx.camPos, ch), [0, 0, 1]), hd = B.joint('head');
      if (hd[1] - f[1] < h * 0.6) { // lying or crouched: soft patches strung along the pose
        const k = (h / 1.8) * e.scale;
        for (let i = 0; i < POSED.length; i++) {
          const [j, r] = POSED[i], q = add(B.joint(j), tc, 0.3);
          ctx.dist.put(DK.shimmer, q[0], q[1], q[2], r * k, 2.4 * env * mo, t, 1, 0, 0, 1, 0, 1, 0.1, c[0], c[1], c[2], 0.08 * env, seed + i * 3.1, 1);
        }
      } else {
        const q = add([ch[0], f[1] + h * 0.52, ch[2]], tc, 0.35);
        ctx.dist.put(DK.shimmer, q[0], q[1], q[2], 0.55 * e.scale, 2.4 * env * mo, t, 0, 0, 0, 1, 0, (h * 0.62) / 0.55, 0.1, c[0], c[1], c[2], 0.12 * env, seed, 1);
      }
      const q2 = add(hd, tc, 0.3);
      ctx.dist.put(DK.shimmer, q2[0], q2[1] + 0.08, q2[2], 0.24, 3.5 * env * mo, t, 0, 0, 0, 1, 0, 1.2, 0.1, c[0], c[1], c[2], 0.1 * env, seed + 5, 1);
      if ((tick -= dt) <= 0) {
        tick = 1 / 30;
        for (let i = K.n(3 * env); i > 0; i--) { const s = B.sample(), side = unit(cross(tc, UP), [1, 0, 0]); const g = K.glow(s[0], s[1], s[2], 0.006, c, 1.2, 0.07, { tile: SPR.bar, a: 0.5 }); K.axis(g, side, R.range(0.08, 0.3)); }
      }
      // The figure may appear a frame after the event, or be replaced halfway.
      if (wantGhosts && B.root !== ghostOf && B.root?.parent) { ghosts?.dispose(); ghostOf = B.root; ghosts = makeGhosts(ctx, B, 3, c); }
      ghosts?.update(env * mo, t, B);
    }, () => { if (!swapped) e.o.onSwap?.(); B.effect('morph', 0); ghosts?.dispose(); });
  };

  // ------------------------------------------------------------ glitch / deja vu
  E.glitch = e => {
    const dur = e.o.dur || TUNE.glitchSec, k = e.scale, c = e.color || CODE, amt = e.o.intensity ?? 1;
    const stutter = u => (Math.sin(u * 40) > -0.3 ? 1 : 0.25) * (1 - u * 0.6);
    if (e.noPos || e.o.screen) { ctx.screen.push('glitch', clamp(0.8 * amt * (e.noPos ? k : 1), 0, 1.5), dur, { env: stutter }); if (e.o.kind === 'dejavu' || !e.o.kind) ctx.screen.push('warp', 0.5 * amt, dur, { env: bell(0.2, 0.5) }); }
    if (e.noPos) return;
    const B = e.actor || e.figure ? body(e) : null, follow = B ? () => B.chest() : null, p = B ? B.chest() : e.pos;
    const r = (e.size ? Math.max(e.size[0], e.size[2]) / 2 : 0.7) * k, asp = e.size ? e.size[1] / Math.max(e.size[0], e.size[2]) : B ? 1.6 : 1;
    K.wave({ kind: 'glitch', pos: p, r0: r, r1: r, aspect: asp, life: dur, str: 1.6 * amt, param: 0.55, color: c, glow: 0.25, follow, env: stutter, fadePow: 0.01, ease: 0 });
    K.wave({ kind: 'lens', pos: p, r0: r * 1.3, r1: r * 1.5, life: dur, str: 0.8 * amt, follow, env: bell(0.2, 0.5), fadePow: 0.01 });
    if (B && ctx.detail >= 1) { const g = makeGhosts(ctx, B, 2, c); if (g) ctx.task(dur, (dt, t) => g.update(stutter(t / dur) * 0.8, t, B, true), () => g.dispose()); }
    for (let i = K.n(14 * k); i > 0; i--) { const q = B ? B.sample() : add(p, [R.sym(r), R.sym(r * asp), R.sym(r)]); const g = glyph(q, [0, 0, 0], R.range(0.08, 0.3), 0.05, c); g.age = -R() * dur * 0.8; g.fps = 30; }
  };

  // ------------------------------------------------------------ electricity
  function arcs(getA, getB, o) {
    const dur = o.dur || 0.4, c = mul(o.color || ELEC, o.k || 5), w = o.width || 0.05; let next = 0, segs = null; const n = o.n || 1;
    return ctx.task(dur, (dt, t) => {
      if ((next -= dt) <= 0 || !segs) {
        next = o.every || 0.05; segs = [];
        for (let i = 0; i < n; i++) { const a = getA(i), b = getB(i, a); if (!a || !b) continue; segs.push(...boltTree(a, b, R, { jag: o.jag ?? 0.15, levels: o.levels ?? 4, forks: o.forks ?? 1 })); }
      }
      const u = t / dur, fl = (o.steady ? 1 : 0.55 + 0.45 * R()) * (1 - smooth(0.6, 1, u));
      for (const s of segs) ctx.rib.strip(s.pts, w * s.w * 2.2, c, x => fl * (s.w < 1 ? 1 - x : 1), PROF.bolt);
    });
  }
  ctx.arcs = arcs;

  E.electric = e => {
    const k = e.scale, c = e.color || ELEC, kind = e.o.kind || (e.actor || e.figure ? 'body' : e.to ? 'arc' : 'crackle'), dur = e.o.dur || (kind === 'body' ? 0.9 : kind === 'rifle' ? 0.25 : 0.5);
    const p = e.pos;
    if (kind === 'body') {
      const B = body(e);
      arcs(() => B.sample(), (i, a) => { for (let t = 0; t < 4; t++) { const b = B.sample(); const d = len(sub(a, b)); if (d > 0.25 && d < 0.9) return b; } return add(a, R.dir(), 0.4); }, { dur, n: Math.max(2, Math.round(5 * k * clamp(ctx.qp, 0.5, 1))), color: c, width: 0.025 * k, jag: 0.25, levels: 4 });
      arcs(() => B.sample(), (i, a) => add(a, unit(add(sub(a, B.chest()), R.dir(), 0.5)), R.range(0.3, 0.7) * k), { dur, n: 2, color: c, width: 0.02 * k, jag: 0.3 });
      const ch = B.chest(); K.light(ch, c, 25 * k, dur, 7, { flicker: 0.8 });
      let acc = 0; ctx.task(dur, dt => { acc += dt * 25 * ctx.qp; while (acc > 1) { acc--; const s = B.sample(); K.glow(s[0], s[1], s[2], 0.12, c, 3, 0.08, { tile: SPR.crackle }); if (R() < 0.4) K.sparks(s, null, 2, { speed: 3, color: c, color1: c, life: 0.3 }); } const q = B.chest(); ctx.spr.put(SPR.glow, q[0], q[1], q[2], 0.9, c[0], c[1], c[2], 0.25 * R()); });
      return;
    }
    if (kind === 'arc' || (kind === 'rifle' && e.to)) {
      const a = p, b = e.to || add(p, e.dir || UP, 3), big = kind === 'rifle';
      arcs(() => a, () => b, { dur, n: big ? 3 : 2, color: c, width: (big ? 0.07 : 0.04) * k, jag: big ? 0.08 : 0.14, levels: 5, forks: big ? 4 : 2 });
      for (const q of [a, b]) { K.glow(q[0], q[1], q[2], 0.5 * k, c, 3, dur, { fout: 0.5 }).flick = 0.7; K.light(q, c, 25 * k, dur, 9, { flicker: 0.7 }); }
      K.sparks(b, unit(sub(a, b)), 16 * k, { speed: 6, color: mix(c, [1, 1, 1], 0.5), color1: c });
      return;
    }
    const d = e.dir || e.normal, reach = (kind === 'rifle' ? 0.6 : 0.7) * k;
    arcs(() => p, () => add(p, d ? R.cone(d, 0.6) : R.dir(), reach * R.range(0.5, 1.2)), { dur, n: 4, color: c, width: 0.025 * k, jag: 0.3, levels: 4, forks: 1 });
    const g = K.glow(p[0], p[1], p[2], 0.6 * k, c, 2.5, dur, { fout: 0.5 }); g.flick = 0.8;
    K.glow(p[0], p[1], p[2], 0.35 * k, c, 4, Math.min(dur, 0.2), { tile: SPR.crackle });
    K.light(p, c, 20 * k, dur, 7, { flicker: 0.8 });
    K.sparks(p, d, 10 * k, { speed: 5, color: [0.8, 0.9, 1], color1: c, life: 0.4 });
  };

  E.lightning = e => {
    let k = e.scale; const c = e.color || [0.6, 0.72, 1];
    let a = e.pos, b = e.to;
    const sky = !b && !e.dir || e.o.kind === 'sky';
    if (!b) {
      if (e.dir && !sky) { const h = ctx.col.ray(a, e.dir, 60); b = h ? h.pos : add(a, e.dir, 40); }
      else {
        // Sky bolts: `scale` stretches the bolt; a point high in the air is its middle.
        const H = e.o.height || 80 * Math.sqrt(Math.max(1, k)), fl = ctx.floorAt(e.pos[0], e.pos[1] + 1, e.pos[2]);
        b = e.pos[1] - fl > 40 ? [e.pos[0], Math.max(fl, e.pos[1] - H / 2), e.pos[2]] : e.pos;
        a = add(b, [R.sym(H * 0.18), H, R.sym(H * 0.18)]);
      }
    }
    const D = len(sub(a, b)); if (D < 0.01) return;
    const far = D > 30 && !e.o.weapon && e.o.kind !== 'rifle', dur = e.o.dur || (far ? 0.6 : 0.35);
    if (far) k = clamp(Math.sqrt(k), 0.5, 2.5);
    const w = (far ? clamp(D * 0.008, 0.3, 3) : 0.04 + Math.min(D, 20) * 0.005) * k;
    const trees = [0, 1, 2].map(() => boltTree(a, b, R, { jag: far ? 0.14 : 0.1, levels: far ? 7 : 6, forks: far ? 6 : 3 }));
    const main = trees[0];
    ctx.task(dur, (dt, t) => {
      const u = t / dur, stroke = Math.floor(u * 5), on = far ? [1, 0.25, 0.9, 0.4, 0.6][stroke] ?? 0 : 0.6 + 0.4 * R();
      const I = on * (1 - u) ** 0.7 * (far ? 0.4 + 0.6 * K.flashK() : 1), tr = far ? main : trees[Math.floor(t * 25) % 3];
      const lead = far ? clamp(u * 8) : 1;
      for (const s of tr) { const pts = lead < 1 ? s.pts.slice(0, Math.max(2, Math.ceil(s.pts.length * lead))) : s.pts; ctx.rib.strip(pts, x => w * s.w * 3 * (1 - x * (s.w < 1 ? 0.8 : 0.3)), mul(c, 4), I, PROF.bolt); }
      if (!far) ctx.rib.seg(a, b, w * 8, w * 8, c, 0.12 * I, 0.12 * I, PROF.soft);
    });
    K.glow(b[0], b[1], b[2], far ? 8 * k : 0.6 * k, c, far ? 0.8 : 2, dur, { fout: 0.8 }).flick = 0.6;
    K.light(add(b, UP, far ? 10 : 0.3), c, far ? 400 : 40 * k, dur, far ? 150 : 12, { flicker: 0.8, room: !far });
    if (far) {
      K.glow(a[0], a[1], a[2], D * 0.6, c, 0.35, dur).flick = 0.6;
      // The renderer can light the sky and the whole scene with the strike.
      const sky2 = e.o.screen !== false && ctx.R.lightning && !ctx.light.interior;
      if (sky2) ctx.R.lightning(clamp(0.6 + 0.4 * k, 0.6, 1.4), sub(add(a, sub(b, a), 0.4), ctx.camPos));
      if (e.o.screen !== false) ctx.screen.push('flash', sky2 ? 0.15 : 0.35, dur, { color: c, env: u => (u < 0.15 || (u > 0.4 && u < 0.55) ? 1 : 0.2) * (1 - u) });
    } else { K.glow(a[0], a[1], a[2], 0.35 * k, c, 2, dur); K.sparks(b, unit(sub(a, b)), 20 * k, { speed: 7, color: [0.85, 0.9, 1], color1: c }); }
  };

  // ------------------------------------------------------------ EMP
  E.emp = e => {
    const p = e.pos, rad = e.o.radius || TUNE.empRadiusM * e.scale, dur = e.o.dur || TUNE.empSec, c = e.color || [0.3, 0.5, 1.0], k = rad / 60;
    const charge = Math.max(0.01, e.o.charge ?? Math.min(0.5, dur * 0.15)), violet = e.color ? c : [0.55, 0.55, 1.0], cyan = e.color ? c : [0.2, 0.6, 1.0];
    // implosion of charge, then release
    for (let i = K.n(40); i > 0; i--) { const d = R.dir(), s = add(p, d, 6 * Math.max(k, 0.2)); const g = K.glow(s[0], s[1], s[2], 0.05 * Math.max(k, 0.3), c, 5, charge, { tile: SPR.streak, fin: 0.5, fout: 0.1 }); g.mode = 1; g.stretch = 0.08; K.velv(g, mul(d, -6 * Math.max(k, 0.2) / charge)); }
    const shell = makeShell(ctx, c, violet);
    const L = ctx.light.hold(p, c, 0, rad * 1.5);
    let fired = false, bolts = [], next = 0, vis = rad;
    const sc = Math.max(k, 0.15), I0 = 0.6 + 0.4 * K.flashK();
    ctx.task(dur + charge, (dt, t) => {
      if (t < charge) { const u = t / charge; ctx.spr.put(SPR.glow, p[0], p[1], p[2], (1 + 3 * u) * sc, c[0] * 3, c[1] * 3, c[2] * 3, u); L.I = 50 * u * sc; return; }
      if (!fired) {
        fired = true;
        const cd = ctx.camDist(p); if (e.o.screen !== false) ctx.screen.push('flash', clamp(1.0 - cd / (rad * 2), 0.2, 0.8), 1.0, { color: c });
        // Watched from inside its reach, the visible body of the pulse stays short of the lens
        // so it keeps a bright heart and a darker rim.
        if (cd > rad * 0.15) vis = Math.min(rad, cd * 1.1);
        K.wave({ kind: 'sphere', pos: p, r0: vis * 0.05, r1: vis * 1.05, life: dur, str: 2, param: 1, color: c, glow: 0.1, ease: 1.5 });
        // a billowing cloud of ionised air carries the pulse, as in the film
        // most of the cloud gathers behind the heart, so whatever sits there stands out against the glow
        const n = K.n1(60), away = unit(sub(p, ctx.camPos), [0, 0, -1]);
        for (let i = 0; i < n; i++) {
          const d = unit(add(R.dir(), away, 0.5)), f = 0.08 + 0.92 * R() ** 0.8, q = add(add(p, d, vis * 0.06 * f), away, vis * 0.12), drag = 1.3;
          K.puff(q[0], q[1], q[2], { seq: i % 3 ? 'wisp' : 'smoke', v: d, speed: vis * 0.85 * f * drag, life: dur * R.range(0.9, 1.4), s0: vis * 0.08, s1: vis * (0.25 + 0.4 * f) * R.range(0.8, 1.2), color: f < 0.5 ? violet : c, color1: mul(c, 0.4), a: 0.16 - 0.07 * f, emis: (0.15 + 4.5 * (1 - f) ** 2.5) * R.range(0.6, 1.4) * I0, drag, grav: 0, wind: 0, turb: 0, grow: 2.5, fin: 0.08, fout: 0.7, erode: 0.15, dust: 0.8 });
        }
        for (let i = K.n(60); i > 0; i--) { const d = R.dir(), g = K.glow(p[0], p[1], p[2], 0.05 * sc + 0.02, cyan, 4, R.range(0.8, dur), { tile: SPR.streak }); g.mode = 1; g.stretch = 0.06; K.velv(g, d, vis * R.range(0.5, 1.6)); g.drag = 1.5; }
      }
      const u = (t - charge) / dur, r = vis * (0.05 + 0.95 * (1 - (1 - u) ** 2.5)), I = (1 - u) ** 1.5 * I0;
      shell.set(p, r * 0.9, I * 0.35, t); L.I = 400 * I * sc * sc + 20 * I;
      ctx.spr.put(SPR.glow, p[0], p[1], p[2], r * 1.2, c[0] * 0.4, c[1] * 0.4, c[2] * 0.4, I);
      ctx.spr.put(SPR.glow, p[0], p[1], p[2], vis * (0.3 + 0.2 * u), violet[0] * 1.5, violet[1] * 1.5, violet[2] * 1.5, I);
      ctx.spr.put(SPR.glow, p[0], p[1], p[2], vis * 0.16, 4, 5, 7, I);
      ctx.spr.put(SPR.flare, p[0], p[1], p[2], vis * 0.8, c[0], c[1], c[2], I * I * 0.5 * K.flashK(), 1, 0, 0, 1, 0, 0, 0, 0, 0.12);
      if ((next -= dt) <= 0) {
        next = 0.07; bolts = [];
        for (let i = 0; i < 6 * clamp(ctx.qp, 0.4, 1); i++) {
          const d1 = R.dir(), d2 = unit(add(d1, R.dir(), 0.8));
          if (i % 2) bolts.push({ pts: boltPath(mul(d1, r), mul(d2, r), R, 0.22, 5).map(q => add(p, unit(q), r * R.range(0.97, 1.02))), w: 1 });
          else for (const s of boltTree(add(p, d1, r * 0.1), add(p, d2, r * 1.05), R, { jag: 0.16, levels: 5, forks: 2 })) bolts.push(s);
        }
      }
      if (u < 0.8) for (const b of bolts) ctx.rib.strip(b.pts, Math.max(0.04, r * 0.014) * b.w, mul(cyan, 3), I * 0.8, PROF.bolt);
    }, () => { shell.dispose(); L.remove(); });
  };

  // ------------------------------------------------------------ air
  E.sound_rings = e => {
    const k = e.scale, n = e.o.count || 4, d = e.dir || e.normal, c = e.color || [0.7, 0.85, 1], gap = e.o.gap || 0.09, life = e.o.dur || 0.7;
    const rad = (e.o.radius || 1.6) * k, str = e.o.strength || 1.3;
    // A round caught here draws its own ripples.
    if (!e.color && k < 0.5 && ctx.bullets.caughtNear(e.pos)) return;
    for (let i = 0; i < n; i++) {
      const o = { kind: 'ring', pos: e.pos, r0: rad * 0.1, r1: rad * (1 - i * 0.08), life, str: str * (1 - i * 0.12), width: 0.07, delay: i * gap, color: c, glow: e.o.glow ?? (e.color ? 0.12 : 0.05), ease: 1.5 };
      if (d) { o.normal = d; o.vel = mul(d, (e.o.speed ?? 3) * k); }
      K.wave(o);
      if (!ctx.refracts()) K.ring(e.pos, d, rad * 0.1, rad, life, c, 0.5, { delay: i * gap, a: 0.4 });
    }
  };

  E.sonic_boom = e => {
    const k = e.scale, d = e.dir && len(e.dir) > 0.1 ? e.dir : UP, p = e.pos, dur = e.o.dur || TUNE.sonicBoomSec, rad = (e.o.radius || 9) * k;
    const B = e.actor ? body(e) : null;
    // vapour cone collapsing off the body, then rings racing outward
    const [tx, ty, tz, bx, by, bz] = basis(d, [0, 0, 0, 0, 0, 0]);
    const n = K.n1(40);
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.283 + R.sym(0.1), r = [tx * Math.cos(a) + bx * Math.sin(a), ty * Math.cos(a) + by * Math.sin(a), tz * Math.cos(a) + bz * Math.sin(a)];
      const ring = i % 2, q = add(add(p, r, (0.8 + ring * 0.6) * k), d, -ring * 0.8 * k);
      K.puff(q[0], q[1], q[2], { seq: 'wisp', v: add(r, d, -0.25), speed: R.range(12, 18) * k, life: dur * R.range(0.5, 0.9), s0: 0.5 * k, s1: R.range(1.3, 2.0) * k, color: [0.95, 0.97, 1], k: 1.2, a: 0.28, drag: 3.5, grav: 0, erode: 0.3, fin: 0.05, wind: 0.2 });
    }
    const cone = makeCone(ctx);
    ctx.task(dur * 0.6, (dt, t) => { const u = t / (dur * 0.6), c = B ? B.chest() : p; cone.set(c, d, (1.5 + easeOut(u) * 3) * k, (1 - u) ** 2, t); }, () => cone.dispose());
    for (let i = 0; i < 3; i++) {
      K.wave({ kind: 'ring', pos: add(p, d, -i * 0.8), normal: d, r0: 0.5 * k, r1: rad * (1 - i * 0.2), life: dur * (0.7 + i * 0.15), str: 2.2, width: 0.08, param: 2, delay: i * 0.08, color: [0.85, 0.92, 1], glow: 0.2 });
      K.ring(add(p, d, -i * 0.8), d, 0.5 * k, rad * (1 - i * 0.2), dur * 0.7, [0.9, 0.95, 1], 0.8, { tile: SPR.shock, a: 0.35, delay: i * 0.08 });
    }
    K.wave({ kind: 'sphere', pos: p, r0: 1, r1: rad * 1.3, life: dur * 0.6, str: 1.5, param: 0.4 });
    for (let i = K.n(30); i > 0; i--) { const a = R() * 6.283, rr = R.range(1, 4) * k, q = add(add(p, [tx * Math.cos(a) + bx * Math.sin(a), ty * Math.cos(a) + by * Math.sin(a), tz * Math.cos(a) + bz * Math.sin(a)], rr), d, R.range(0, 6)); const g = K.glow(q[0], q[1], q[2], 0.015 * k, [1, 1, 1], 1, R.range(0.3, 0.6), { tile: SPR.streak, a: 0.5 }); g.mode = 1; g.stretch = 0.08; K.velv(g, d, -40); }
    if (e.o.screen ?? ctx.camDist(p) < 15) { ctx.screen.push('speed', 1, dur, { env: bell(0.1, 0.4) }); ctx.screen.push('warp', 0.6, 0.6); }
    const fl = ctx.floorAt(p[0], p[1], p[2]); if (p[1] - fl < 6) E.shockwave({ ...e, pos: [p[0], fl, p[2]], dir: null, normal: null, scale: 1.5 * k, o: { kind: 'ground' } });
  };

  // ------------------------------------------------------------ Smith's end
  E.light_burst = e => {
    const k = e.scale, c = e.color || [1, 0.86, 0.62], B = e.actor || e.figure ? body(e) : null;
    // Repeated small calls (a body cracking under strain) are short pulses; one big call is the full eruption.
    // A burst called together with shatter_body is the release itself, so it peaks at once.
    const release = e.o.kind === 'release' || (!e.o.kind && !e.o.dur && ctx.seen('shatter_body', e.pos, 2));
    const pulse = release || e.o.kind === 'pulse' || (e.o.kind !== 'full' && !e.o.dur && k < 0.9);
    const small = pulse && !release;
    const dur = e.o.dur || (release ? 1.1 : pulse ? 0.6 : TUNE.lightBurstSec), I = K.flashK();
    const n = Math.max(3, Math.round((small ? 6 : 14) * clamp(ctx.qp, 0.6, 1.2)));
    const ctr0 = B ? B.chest() : e.pos, sz = small ? 0.6 + k : release ? 0.6 + Math.min(k, 2) * 0.25 : 0.5 + k * 0.5;
    const rays = Array.from({ length: n }, (_, i) => {
      let src = B ? (i % 3 === 0 ? B.sample() : add(ctr0, R.dir(), 0.12)) : e.pos;
      let d = B ? unit(add(unit(sub(src, ctr0), UP), R.dir(), 0.7)) : R.dir();
      d = unit([d[0], d[1] * 0.7 + 0.15, d[2]], UP);
      let len_ = R.range(1.8, 4.5) * sz, w = R.range(0.12, 0.36) * sz, t0 = small || release ? 0 : R.range(0.15, 0.6);
      // the first beam leaves through the crown of the head
      if (B && i === 0 && (!small || k > 0.4)) { src = B.joint('head'); d = unit([R.sym(0.15), 1, R.sym(0.15)]); len_ = 4 * sz; w = 0.22 * sz; t0 = 0; }
      const wall = ctx.col.ray(src, d, len_); if (wall) len_ = Math.max(0.3, wall.t * 1.1);
      return { off: sub(src, ctr0), d, len: len_, w, t0, ph: R() * 10, prism: !small && i % 4 === 1 };
    });
    const L = ctx.light.hold(e.pos, c, 0, 10 + 6 * k);
    // In a corridor or right in front of the lens the same light fills the frame.
    const room = ctx.light.room(ctr0), near = clamp(ctx.camDist(ctr0) / 5, 0.45, 1) * (0.5 + 0.5 * room), hot = mul(c, (release ? 0.8 : small ? 4 : 2.6) * near);
    ctx.task(dur, (dt, t) => {
      const u = t / dur, ctr = B && !e.o.fixed ? B.chest() : e.pos;
      const env = release ? (1 - u) ** 2 : pulse ? (1 - u) ** 1.5 : (0.12 + 0.88 * smooth(0, 0.75, u) ** 1.5) * (1 - smooth(0.82, 1, u));
      const tc = unit(sub(ctx.camPos, ctr), [0, 0, 1]), front = add(ctr, tc, B ? 0.22 : 0);
      L.p = add(ctr, tc, 0.4); L.I = (small ? 25 : release ? 25 : 40) * Math.min(k, 1.5) * env * I * room;
      if (B && !pulse && e.o.drive !== false) { B.effect('cracks', smooth(0, 0.6, u)); B.effect('glow', smooth(0.3, 0.85, u)); }
      for (const r of rays) {
        const g = pulse ? 1 : smooth(r.t0, r.t0 + 0.25, u); if (g <= 0) continue;
        const fl = 0.7 + 0.3 * noise1(t * 10 + r.ph, 3), a = add(ctr, r.off), l = r.len * (0.3 + 0.7 * g) * (0.6 + 0.4 * env);
        const wob = unit(add(r.d, [noise1(t * 2 + r.ph, 1), noise1(t * 2 + r.ph, 2), noise1(t * 2 + r.ph, 3)], 0.1));
        const b = add(a, wob, l), A = env * g * fl * I;
        ctx.rib.strip([a, mix(a, b, 0.15), mix(a, b, 0.5), b], x => r.w * (0.12 + x * 1.8), hot, x => A * (x === 0 ? 1.2 : (1 - x) * 0.9), PROF.shaft, 3);
        if (r.prism) [[1, 0.15, 0.2], [0.15, 1, 0.3], [0.2, 0.35, 1]].forEach((pc, j) => ctx.rib.seg(a, add(b, [0, (j - 1) * r.w * 1.4, 0]), r.w * 0.1, r.w * 0.7, mul(pc, 2), 0.4 * A, 0, PROF.soft));
      }
      const s = (small ? 0.35 : 0.8) * sz * (0.6 + 0.4 * near);
      ctx.spr.put(SPR.glow, front[0], front[1], front[2], s * (0.6 + env), c[0] * 1.5 * near, c[1] * 1.5 * near, c[2] * 1.5 * near, env * I * 0.8, 1, 0, 0, 1, 0, 0, 0, 0, 1.4);
      ctx.spr.put(SPR.glow, front[0], front[1], front[2], s * 0.3 * (0.5 + env), 4 * near, 3.6 * near, 3 * near, env * I, 1, 0, 0, 1, 0, 0, 0, 0, 1.6);
      if (!small) ctx.spr.put(SPR.flare, front[0], front[1], front[2], s * 3.5 * env, c[0], c[1], c[2], env * 0.5 * I, 1, 0, 0, 1, 0, 0, 0, 0, 0.15);
    }, () => { L.remove(); if (B && !pulse && e.o.drive !== false) { B.effect('cracks', 0); B.effect('glow', 0); } });
    if (!pulse && e.o.screen !== false && ctx.camDist(e.pos) < 25) ctx.screen.push('flash', 0.8 * Math.min(1.3, k), dur * 0.5, { color: c, delay: dur * 0.68, env: bell(0.3, 0.35), real: false });
  };

  E.shatter_body = e => {
    const B = body(e), k = e.scale, dur = e.o.dur || TUNE.shatterBodySec, c = e.color || [1, 0.92, 0.78], I = K.flashK();
    // Without a body, a point well above the floor is taken as the chest.
    if (!e.actor && !e.figure && e.pos[1] - ctx.floorOr(e.pos) > 0.5) B.base = [e.pos[0], e.pos[1] - 1.25, e.pos[2]];
    const C = B.chest(); ctx.mark('shatter_body', e.pos);
    shatterBody(ctx, B, C, { dur, glow: c, force: (e.o.force || 6) * Math.sqrt(k), dir: e.dir });
    if (e.o.hide && B.root) { const f = B.figure; if (f) { B.effect('dissolve', 1); } else B.root.visible = false; }
    // prismatic splinters of light, mostly green as in the corridor
    const prism = e.color ? [c] : [[0.15, 1, 0.3], [0.15, 1, 0.3], [0.2, 1, 0.45], [1, 0.2, 0.3], [0.3, 0.45, 1], [1, 0.3, 0.9]];
    for (let i = K.n(70 * k); i > 0; i--) {
      const q = B.sample(), d = unit(add(sub(q, C), R.dir(), 0.2), UP), pc = i % 3 ? prism[i % prism.length] : c;
      const g = K.glow(q[0], q[1], q[2], R.range(0.03, 0.09), pc, 3, R.range(0.6, dur * 1.3), { tile: i % 2 ? SPR.shard : SPR.glint, fout: 0.7 });
      K.velv(g, d, R.range(2, 8)); g.drag = 2.2; g.spin = R.sym(12); g.grav = 1.5; g.flick = 0.6;
    }
    // long green streaks thrown sideways
    for (let i = K.n(20 * k); i > 0; i--) {
      const d = unit(add(R.dir(), UP, 0.2)), g = K.glow(C[0], C[1], C[2], R.range(0.04, 0.1), prism[i % prism.length], 2.5 * I, R.range(0.4, 0.8), { tile: SPR.streak });
      g.mode = 1; g.stretch = 0.1; K.velv(g, d, R.range(6, 12)); g.drag = 2.5;
    }
    for (let i = K.n(24); i > 0; i--) { const q = B.sample(), g = glyph(q, mul(unit(sub(q, C), UP), R.range(1, 5)), R.range(0.6, 1.4), 0.04); g.drag = 2.5; }
    K.glow(C[0], C[1], C[2], 0.7 * k, c, 2 * I, 0.3, { s1: 1.5 * k });
    K.glow(C[0], C[1], C[2], 1.5 * k, c, 0.5 * I, 1.2, { s1: 2.2 * k });
    K.light(C, c, 70 * k, 1.0, 16, { room: true });
    K.wave({ kind: 'sphere', pos: C, r0: 0.3, r1: 4 * k, life: 0.6, str: 1.6, param: 0.6 });
    for (let i = K.n(5); i > 0; i--) K.puff(C[0], C[1] + R.sym(0.6), C[2], { seq: 'wisp', v: R.dir(), speed: 2.5, life: 1.6, s0: 0.3, s1: 1.1, color: c, a: 0.12, emis: 0.4, drag: 3, grav: 0 });
  };
}

// ---------------------------------------------------------------- helpers
// Translucent jittering copies of the posed body.
function makeGhosts(ctx, B, n, c) {
  const snap = snapshot(B.root, 5000, B.figure); if (!snap) return null;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(snap.pos, 3));
  const o = B.chest(); g.translate(-o[0], -o[1], -o[2]); g.computeVertexNormals();
  const list = [];
  for (let i = 0; i < n; i++) {
    const m = new THREE.ShaderMaterial({
      ...PREMUL, side: THREE.DoubleSide,
      uniforms: { uC: { value: new THREE.Vector3(...c) }, uA: { value: 0 }, uT: { value: 0 }, uS: { value: i * 3.7 }, uJ: { value: 0 }, uExposure: ctx.light.uniforms.uExposure },
      vertexShader: `uniform float uT, uS, uJ; varying float vF; varying float vY;
        ${HASH_GLSL}
        float h(float n){return fxHash(n * 1.37);}
        void main(){ vec3 p = position; float band = floor(p.y*28.0); float t = floor(uT*30.0);
          vec4 mv = modelViewMatrix*vec4(p,1.0); mv.x += (h(band+t+uS)-0.5)*uJ*step(0.5,h(band*1.7+t*0.3+uS));
          vec3 n = normalize(normalMatrix*normal + vec3(0.0, 1e-5, 0.0)); vF = 1.0-abs(dot(n, normalize(-mv.xyz))); vY = p.y; gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform vec3 uC; uniform float uA, uT, uExposure; varying float vF; varying float vY;
        ${OUT_GLSL}
        void main(){ float s = 0.6+0.4*sin(vY*160.0+uT*40.0); gl_FragColor = vec4(fxAdd(uC*(0.06+vF*vF*0.8)*s*uA*uExposure), 0.0); }`,
    });
    ctx.exposure.bind(m);
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 28; mesh.userData.fx = true; ctx.group.add(mesh); list.push(mesh);
  }
  let tick = -1; const R = makeRng(9);
  return {
    update(env, t, B, echo) {
      const p = B.chest(), f = Math.floor(t * 24), tc = unit(sub(ctx.camPos, p)), side = unit(cross(tc, UP), [1, 0, 0]);
      list.forEach((m, i) => {
        if (f !== tick) { const a = echo ? (i + 1) * 0.12 : R.sym(0.16); m.userData.o = [side[0] * a + R.sym(0.03), R.sym(0.03), side[2] * a + R.sym(0.03)]; m.userData.s = 1 + R.range(0, 0.06); }
        const d = m.userData.o; m.position.set(p[0] + d[0] * env, p[1] + d[1] * env, p[2] + d[2] * env); m.scale.setScalar(m.userData.s);
        const U = m.material.uniforms; U.uA.value = env * 0.55; U.uT.value = t; U.uJ.value = 0.12 * env;
      });
      tick = f;
    },
    dispose() { for (const m of list) { m.removeFromParent(); m.material.dispose(); } g.dispose(); },
  };
}

// Break the posed body into tumbling shards with glowing edges.
function shatterBody(ctx, B, C, o) {
  const R = ctx.rng; let snap = snapshot(B.root, 12000, B.figure);
  if (!snap) snap = proxyBody(B);
  const P = snap.pos, cell = 0.11 / clamp(ctx.qd, 0.6, 1.2), cells = new Map();
  // jittered cell assignment gives irregular fracture lines
  const seeds = []; const ns = Math.round(90 * clamp(ctx.qd, 0.4, 1.3));
  for (let i = 0; i < ns; i++) { const t = R.int(snap.n) * 9; seeds.push([P[t], P[t + 1], P[t + 2]]); }
  const grid = new Map(), gs = Math.max(cell * 2, 0.25), key = (x, y, z) => `${Math.floor(x / gs)},${Math.floor(y / gs)},${Math.floor(z / gs)}`;
  seeds.forEach((s, i) => { const k = key(...s); (grid.get(k) || grid.set(k, []).get(k)).push(i); });
  const stride = snap.n > 12000 ? Math.ceil(snap.n / 12000) : 1;
  for (let t = 0; t < snap.n; t += stride) {
    const i = t * 9, x = (P[i] + P[i + 3] + P[i + 6]) / 3, y = (P[i + 1] + P[i + 4] + P[i + 7]) / 3, z = (P[i + 2] + P[i + 5] + P[i + 8]) / 3;
    let best = -1, bd = 1e9; const gx = Math.floor(x / gs), gy = Math.floor(y / gs), gz = Math.floor(z / gs);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) { const L = grid.get(`${gx + a},${gy + b},${gz + c}`); if (L) for (const s of L) { const S = seeds[s], d = (S[0] - x) ** 2 + (S[1] - y) ** 2 + (S[2] - z) ** 2; if (d < bd) { bd = d; best = s; } } }
    if (best < 0) best = t % ns;
    // coarse meshes (boxes) would give one shard per face; split big triangles apart
    const big = Math.abs(P[i] - P[i + 3]) + Math.abs(P[i + 1] - P[i + 4]) + Math.abs(P[i + 2] - P[i + 5]) > 0.25;
    const id = big ? 'b' + t : best;
    (cells.get(id) || cells.set(id, []).get(id)).push(t);
  }
  const parts = [], st = [];
  const groups = [];
  for (const [id, tris] of cells) {
    const list = [];
    for (const t of tris) { const i = t * 9; list.push([[P[i], P[i + 1], P[i + 2]], [P[i + 3], P[i + 4], P[i + 5]], [P[i + 6], P[i + 7], P[i + 8]], [snap.col[t * 3], snap.col[t * 3 + 1], snap.col[t * 3 + 2]]]); }
    if (typeof id === 'string') { // subdivide
      let cur = list; const lv = snap.n > 400 ? 1 : 2;
      for (let s = 0; s < lv; s++) cur = cur.flatMap(([a, b, c, col]) => { const ab = mix(a, b, 0.5), bc = mix(b, c, 0.5), ca = mix(c, a, 0.5); return [[a, ab, ca, col], [ab, b, bc, col], [ca, bc, c, col], [ab, bc, ca, col]]; });
      for (const tri of cur) groups.push([tri]);
    } else groups.push(list);
  }
  const gstep = Math.max(1, groups.length / 600);
  for (let gi = 0; gi < groups.length; gi += gstep) {
    const list = groups[Math.floor(gi)];
    const c = [0, 0, 0]; let n = 0; for (const t of list) for (let j = 0; j < 3; j++) { c[0] += t[j][0]; c[1] += t[j][1]; c[2] += t[j][2]; n++; }
    c[0] /= n; c[1] /= n; c[2] /= n;
    const pos = [], nor = [], colors = [], inner = [], gl = R() < 0.2 ? R.range(0.5, 1) : R.range(0, 0.12);
    for (const [a, b, d, col] of list) {
      const nn = unit(cross(sub(b, a), sub(d, a)), UP), grow = stride > 1 ? Math.sqrt(stride) : 1, m = grow > 1 ? mul(add(add(a, b), d), 1 / 3) : null;
      for (const v of [a, b, d]) { const w = m ? add(m, sub(v, m), grow) : v; pos.push(w[0] - c[0], w[1] - c[1], w[2] - c[2]); nor.push(...nn); colors.push(col[0] * 0.6, col[1] * 0.6, col[2] * 0.6); inner.push(gl); }
    }
    parts.push({ pos, nor, colors, inner });
    let d = unit(add(sub(c, C), R.dir(), 0.12), UP); if (o.dir) d = unit(add(d, o.dir, 0.8));
    st.push({ p: c, v: mul(d, o.force * R.range(0.3, 1.3)), ax: new THREE.Vector3(...R.dir()), w: R.range(3, 14), q: new THREE.Quaternion(), delay: R() * 0.12, life: o.dur * R.range(0.6, 1.3) });
  }
  if (!parts.length) return;
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0.3, side: THREE.DoubleSide });
  const set = new ChunkSet(ctx, parts, mat, { grain: 0.2 });
  st.forEach((s, i) => set.set(i, s.p, [0, 0, 0, 1], 1));
  const total = o.dur * 1.3 + 0.15;
  ctx.task(total, (dt, t) => {
    set.uniforms.uGlow.value.set(o.glow[0], o.glow[1], o.glow[2], (2.5 * Math.exp(-t * 4) + 0.25) * ctx.light.exposure);
    st.forEach((s, i) => {
      const lt = t - s.delay; if (lt > 0) { const dr = Math.exp(-1.8 * dt); s.v = [s.v[0] * dr, s.v[1] * dr - 3 * dt, s.v[2] * dr]; s.p = add(s.p, s.v, dt); s.q.setFromAxisAngle(s.ax, s.w * lt); }
      set.set(i, s.p, s.q.toArray(), clamp(1 - smooth(s.life * 0.5, s.life, lt)));
    });
  }, () => set.dispose());
}
function proxyBody(B) {
  const pos = [], col = []; const g = new THREE.CylinderGeometry(1, 1, 1, 8, 3).toNonIndexed(), P = g.attributes.position;
  for (const [a, b, r] of LIMBS) {
    const A = new THREE.Vector3(...B.joint(a)), Bv = new THREE.Vector3(...B.joint(b)), d = Bv.clone().sub(A), l = d.length() || 0.01;
    const m = new THREE.Matrix4().compose(A.clone().add(Bv).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(r, l, r * 0.8)), v = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m); pos.push(v.x, v.y, v.z); if (i % 3 === 0) col.push(0.08, 0.1, 0.09); }
  }
  return { pos, col, n: pos.length / 9 };
}

function makeShell(ctx, c, c2) {
  const U = { uC: { value: new THREE.Vector3(...c) }, uC2: { value: new THREE.Vector3(...c2) }, uI: { value: 0 }, uT: { value: 0 }, uNoise: { value: ctx.tex.noise }, uExposure: ctx.light.uniforms.uExposure };
  const m = new THREE.ShaderMaterial({
    uniforms: U, ...PREMUL, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vO; void main(){ vO = position; vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
    fragmentShader: `uniform vec3 uC; uniform vec3 uC2; uniform float uI, uT, uExposure; uniform sampler2D uNoise; varying vec3 vN; varying vec3 vV; varying vec3 vO;
      ${OUT_GLSL}
      void main(){ float f = 1.0-abs(dot(normalize(vN), normalize(vV))); vec3 o = normalize(vO);
        vec2 uv = vec2(atan(o.z,o.x+1e-5)/6.2832, o.y*0.5);
        float n = texture2D(uNoise, uv*vec2(3.0,1.5)+vec2(uT*0.05,uT*0.1)).r; float n2 = texture2D(uNoise, uv*vec2(7.0,3.5)-vec2(uT*0.1,uT*0.07)+n*0.4).g;
        float w = texture2D(uNoise, uv*vec2(4.0,2.0)-vec2(uT*0.2,0.0)+n*0.5).b;
        float fil = pow(max(1.0-w, 0.0), 10.0) * smoothstep(0.4, 0.7, n2);
        // a soft, broken front rather than a hard bubble
        float front = smoothstep(0.1, 0.6, f + (n-0.5)*0.8) * (1.0 - smoothstep(0.35, 0.8, f));
        vec3 col = mix(uC, uC2, n2)*(front*(n*n2*1.4) + 0.04*n) + uC*fil*0.8*(1.0 - smoothstep(0.7, 1.0, f));
        gl_FragColor = vec4(fxAdd(col*uI*uExposure), 0.0);
      }`,
  });
  ctx.exposure.bind(m);
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), m); mesh.visible = false; mesh.renderOrder = 26; mesh.frustumCulled = false; mesh.userData.fx = true; ctx.group.add(mesh);
  return { set(p, r, I, t) { mesh.visible = true; mesh.position.set(p[0], p[1], p[2]); mesh.scale.setScalar(Math.max(r, 0.01)); U.uI.value = I; U.uT.value = t; }, dispose() { mesh.removeFromParent(); mesh.geometry.dispose(); m.dispose(); } };
}

// Condensation cone of a body breaking the sound barrier.
function makeCone(ctx) {
  const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new THREE.Vector2(0.15 + Math.sqrt(t) * 1.0, -t * 1.3)); }
  const g = new THREE.LatheGeometry(pts, 40); // opens toward -Y; apex at origin
  const U = { uI: { value: 0 }, uT: { value: 0 }, uNoise: { value: ctx.tex.noise }, uC: { value: new THREE.Vector3() } };
  const L = ctx.light; U.uC.value.set(L.sky[0] + L.sun[0] * 0.6 + 0.1, L.sky[1] + L.sun[1] * 0.6 + 0.1, L.sky[2] + L.sun[2] * 0.6 + 0.1);
  const m = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
    fragmentShader: `uniform float uI, uT; uniform vec3 uC; uniform sampler2D uNoise; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){ float n = texture2D(uNoise, vec2(vUv.x*4.0, vUv.y*0.6-uT*2.5)).r; float f = abs(dot(normalize(vN), normalize(vV)));
        float a = smoothstep(0.0,0.25,vUv.y)*(1.0 - smoothstep(0.45, 1.0, vUv.y))*smoothstep(0.25,0.75,n+0.25*(1.0-vUv.y))*(0.35+0.65*(1.0-f));
        gl_FragColor = vec4(uC, a*uI*0.8);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 12; mesh.frustumCulled = false; mesh.userData.fx = true; ctx.group.add(mesh);
  const Y = new THREE.Vector3(0, 1, 0), d3 = new THREE.Vector3();
  return { set(p, d, s, I, t) { mesh.position.set(p[0] + d[0] * s * 0.5, p[1] + d[1] * s * 0.5, p[2] + d[2] * s * 0.5); mesh.quaternion.setFromUnitVectors(Y, d3.set(d[0], d[1], d[2])); mesh.scale.setScalar(s); U.uI.value = I; U.uT.value = t; }, dispose() { mesh.removeFromParent(); g.dispose(); m.dispose(); } };
}
