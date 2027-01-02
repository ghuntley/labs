// Water handle: oceans, lakes, rivers, swamps, ponds and floating globes.
import * as THREE from '../three.js';
import { TUNING } from './tuning.js';
import { spectrum, waveHeight, waveNormal, waveTexture, shoreDistance, seaState } from './waves.js';
import { boxBlur } from './heightfield.js';
import { clamp, lerp, smooth, D2R, rgb, dataTex, inPoly, spline, segDist } from './util.js';

// absorb: extinction per metre. scatter: colour of light returned by deep water (an albedo).
export const WATER = {
  clear: { absorb: [0.42, 0.07, 0.05], scatter: [0.008, 0.06, 0.085] },
  tropical: { absorb: [0.36, 0.05, 0.035], scatter: [0.01, 0.11, 0.13] },
  temperate: { absorb: [0.5, 0.16, 0.2], scatter: [0.012, 0.05, 0.045] },
  glacial: { absorb: [0.6, 0.22, 0.2], scatter: [0.06, 0.2, 0.2] },
  murky: { absorb: [1.3, 1.1, 1.6], scatter: [0.09, 0.075, 0.045] },
  swamp: { absorb: [1.8, 1.5, 2.6], scatter: [0.03, 0.032, 0.014], scum: 0.5 },
  alien: { absorb: [0.3, 0.9, 0.25], scatter: [0.12, 0.03, 0.16], glow: [0.02, 0.0, 0.05] },
  methane: { absorb: [0.6, 1.0, 1.8], scatter: [0.05, 0.03, 0.012], ior: 1.28 },
};

export const KINDS = {
  ocean: { preset: 'clear', windMps: 8, fetch: 0.6, foam: 1, surf: 1, chop: 1, detail: 1, detailM: 9 },
  lake: { preset: 'temperate', windMps: 3, fetch: 0.25, foam: 0.25, surf: 0, chop: 0.6, detail: 0.55, detailM: 5 },
  river: { preset: 'temperate', windMps: 2, fetch: 0.15, foam: 0.6, surf: 0, chop: 0.5, detail: 0.9, detailM: 4, flowMps: 1.5 },
  swamp: { preset: 'swamp', windMps: 1, fetch: 0.1, waveM: 0.005, foam: 0, surf: 0, chop: 0.3, detail: 0.18, detailM: 4 },
  pond: { preset: 'temperate', windMps: 1.5, fetch: 0.1, waveM: 0.01, foam: 0, surf: 0, chop: 0.4, detail: 0.3, detailM: 3 },
  globe: { preset: 'clear', windMps: 1, waveM: 0, foam: 0, surf: 0, chop: 0, detail: 0.5, detailM: 2 },
};

export function resolveWater(desc, wind) {
  const kind = KINDS[desc.kind] ? desc.kind : desc.path ? 'river' : 'lake', K = KINDS[kind];
  const P = WATER[desc.preset] || WATER[K.preset];
  let absorb = rgb(desc.absorb, P.absorb), scatter = rgb(desc.scatter || desc.color, P.scatter);
  // clarity: metres at which about a tenth of the green light is left
  if (desc.clarityM) { const s = 2.3 / desc.clarityM / absorb[1]; absorb = absorb.map(v => v * s); }
  const windMps = desc.windMps ?? K.windMps;
  const windDeg = desc.windDeg ?? (wind && Math.hypot(wind.x, wind.z) > 1e-3 ? Math.atan2(wind.x, wind.z) / D2R : 30);
  const waveM = desc.waveM ?? (desc.windMps !== undefined ? seaState(windMps, K.fetch ?? 0.3).heightM : K.waveM ?? seaState(windMps, K.fetch ?? 0.3).heightM);
  return { ...K, ...desc, kind, absorb, scatter, windMps, windDeg, waveM, ior: desc.ior ?? P.ior ?? TUNING.waterIor, scum: desc.scum ?? P.scum ?? 0, glow: rgb(desc.glow, P.glow || [0, 0, 0]), ice: desc.ice ?? 0 };
}

const texCache = {};
export function detailTexture(n) {
  if (!texCache[n]) { const t = dataTex(waveTexture(n), n, n, { repeat: true, mips: true }); t.anisotropy = 4; texCache[n] = t; }
  return texCache[n];
}

// Depth field over one or two square regions, packed side by side: depth, shore distance, shore direction xz.
function depthField(land, level, box, farBox, n) {
  const regions = farBox ? [box, farBox] : [box], W = n * regions.length, data = new Float32Array(W * n * 4);
  const maps = regions.map((b, ri) => {
    const size = b[2] - b[0], cell = size / n, dep = new Float32Array(n * n);
    const C = land.control ? (ri ? land.control.far : land.control.near) : null;
    const same = C && Math.abs(C.x0 - b[0]) < 1e-3 && Math.abs(C.size - size) < 1e-3;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = b[0] + (i + 0.5) * cell, z = b[1] + (j + 0.5) * cell;
      dep[j * n + i] = level - (same ? C.f.at(x, z) : land.heightAt(x, z));
    }
    let sd = shoreDistance(dep, n).map(v => Math.min(v * cell, 2000));
    sd = boxBlur(boxBlur(sd, n, 2), n, 2);
    const sm = boxBlur(boxBlur(sd, n, 4), n, 4);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i, o = (j * W + ri * n + i) * 4;
      const gx = sm[j * n + Math.min(n - 1, i + 1)] - sm[j * n + Math.max(0, i - 1)], gz = sm[Math.min(n - 1, j + 1) * n + i] - sm[Math.max(0, j - 1) * n + i], l = Math.hypot(gx, gz) || 1;
      data[o] = clamp(dep[k], -50, 500); data[o + 1] = sd[k]; data[o + 2] = -gx / l; data[o + 3] = -gz / l;
    }
    return { x0: b[0], z0: b[1], size, dep, sd };
  });
  const at = (x, z, ch = 'dep') => {
    for (const m of maps) {
      const u = (x - m.x0) / m.size, v = (z - m.z0) / m.size; if (u < 0 || v < 0 || u >= 1 || v >= 1) continue;
      const fx = clamp(u * n - 0.5, 0, n - 1.001), fz = clamp(v * n - 0.5, 0, n - 1.001), i = fx | 0, j = fz | 0, a = fx - i, b = fz - j, k = j * n + i, d = m[ch];
      return (d[k] * (1 - a) + d[k + 1] * a) * (1 - b) + (d[k + n] * (1 - a) + d[k + n + 1] * a) * b;
    }
    return null;
  };
  return { maps, n, W, data, at };
}

function halfTex(f) {
  const a = new Uint16Array(f.data.length), hf = THREE.DataUtils.toHalfFloat;
  for (let i = 0; i < a.length; i++) a[i] = hf(f.data[i]);
  return dataTex(a, f.W, f.n, { type: THREE.HalfFloatType });
}

// Radial grid that follows the camera. `position.y` carries the local cell size.
function radialGrid(n, inner, outer) {
  const seg = Math.max(32, Math.round(n * 1.25 / 4) * 4), rings = Math.max(16, Math.round(n * 0.6));
  const P = [0, inner, 0], I = [];
  // uniform-ish core, then exponential growth
  const core = Math.round(rings * 0.35), r1 = inner * core * 0.8;
  let prev = 0;
  for (let j = 1; j <= rings; j++) {
    const r = j <= core ? inner * 0.8 * j : r1 * (outer / r1) ** ((j - core) / (rings - core));
    const cell = Math.max(r - prev, 2 * Math.PI * r / seg); prev = r;
    for (let i = 0; i < seg; i++) { const a = (i + (j & 1) * 0.5) / seg * Math.PI * 2; P.push(Math.cos(a) * r, cell, Math.sin(a) * r); }
  }
  for (let i = 0; i < seg; i++) I.push(0, 1 + (i + 1) % seg, 1 + i);
  for (let j = 0; j < rings - 1; j++) for (let i = 0; i < seg; i++) {
    const a = 1 + j * seg + i, b = 1 + j * seg + (i + 1) % seg, c = a + seg, d = b + seg;
    if (j & 1) I.push(a, b, c, b, d, c); else I.push(a, b, d, a, d, c);
  }
  return geo(P, I);
}
function geo(P, I, F) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3));
  g.setAttribute('wFlow', new THREE.BufferAttribute(F ? new Float32Array(F) : new Float32Array(P.length / 3 * 4), 4));
  g.setIndex(I); g.computeBoundingSphere(); return g;
}
function rectGrid(b, n, keep) {
  const w = b[2] - b[0], d = b[3] - b[1], cell = Math.max(w, d) / n, nx = Math.max(1, Math.ceil(w / cell)), nz = Math.max(1, Math.ceil(d / cell));
  const P = [], I = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) P.push(b[0] + i / nx * w, cell, b[1] + j / nz * d);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    if (keep && !keep(b[0] + (i + 0.5) / nx * w, b[1] + (j + 0.5) / nz * d, cell)) continue;
    const a = j * (nx + 1) + i, c = a + nx + 1; I.push(a, c, a + 1, a + 1, c, c + 1);
  }
  return geo(P, I);
}

// Resampled river centreline with heights.
function riverLine(path, land, level, step) {
  const P3 = path.map(p => (p.length > 2 ? [p[0], p[1], p[2]] : [p[0], null, p[1]]));
  const flat = spline(P3.map(p => [p[0], p[2]]), step);
  // carry heights along by arc length
  const acc = [0]; for (let i = 1; i < P3.length; i++) acc.push(acc[i - 1] + Math.hypot(P3[i][0] - P3[i - 1][0], P3[i][2] - P3[i - 1][2]));
  const ys = P3.map(p => p[1] ?? (land ? land.heightAt(p[0], p[2]) + 0.4 : level));
  const s = [0]; for (let i = 1; i < flat.length; i++) s.push(s[i - 1] + Math.hypot(flat[i][0] - flat[i - 1][0], flat[i][1] - flat[i - 1][1]));
  const k = acc[acc.length - 1] / Math.max(1e-6, s[s.length - 1]);
  return flat.map((p, i) => {
    const u = s[i] * k; let m = 1; while (m < acc.length - 1 && acc[m] < u) m++;
    const t = clamp((u - acc[m - 1]) / Math.max(1e-6, acc[m] - acc[m - 1]));
    const a = flat[Math.max(0, i - 1)], b = flat[Math.min(flat.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return { x: p[0], z: p[1], y: lerp(ys[m - 1], ys[m], t), dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l, s: s[i] };
  });
}

export async function createWater(ctx, desc) {
  const { engine } = ctx, Q = ctx.tier;
  let W = resolveWater(desc, engine.env.wind);
  const kind = W.kind, land = desc.terrain === null || kind === 'globe' ? null : desc.terrain || ctx.land;
  const h = ctx.handle(desc, 'water');
  const center = desc.center ? (desc.center.length > 2 ? desc.center : [desc.center[0], desc.levelM ?? 0, desc.center[1]]) : null;
  let level = desc.levelM ?? (kind !== 'globe' && center ? center[1] : land?.waterLevelM ?? 0);
  const cx = center ? center[0] : desc.bounds ? (desc.bounds[0] + desc.bounds[2]) / 2 : 0, cz = center ? center[2] : desc.bounds ? (desc.bounds[1] + desc.bounds[3]) / 2 : 0;
  const radius = desc.radiusM ?? (kind === 'globe' ? 1 : kind === 'pond' && !desc.bounds && !desc.polygon ? 8 : 0);
  const poly = desc.polygon?.map(p => (p.length > 2 ? [p[0], p[2]] : p));
  const width = desc.widthM ?? 10, flow = desc.flowMps ?? W.flowMps ?? 0;
  const line = kind === 'river' ? riverLine(desc.path || [[cx - 100, level, cz], [cx, level, cz + 10], [cx + 100, level, cz]], land, level, clamp(width / 6, 0.5, 4)) : null;
  const follow = kind === 'ocean' && !desc.bounds && !poly && !radius;

  let box = desc.bounds || null;
  if (!box && poly) box = [Math.min(...poly.map(p => p[0])), Math.min(...poly.map(p => p[1])), Math.max(...poly.map(p => p[0])), Math.max(...poly.map(p => p[1]))];
  if (!box && radius) box = [cx - radius, cz - radius, cx + radius, cz + radius];
  if (!box && line) box = [Math.min(...line.map(p => p.x)) - width, Math.min(...line.map(p => p.z)) - width, Math.max(...line.map(p => p.x)) + width, Math.max(...line.map(p => p.z)) + width];
  if (!box) box = land ? land.bounds.slice() : [-200, -200, 200, 200];

  const nearest = (x, z) => {
    let best = 1e9, bi = 0, bt = 0;
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i], dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)), d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
      if (d < best) { best = d; bi = i; bt = t; }
    }
    const a = line[bi - 1], b = line[bi]; return { d: best, y: lerp(a.y, b.y, bt), dx: b.dx, dz: b.dz };
  };
  const contains = (x, z) => {
    if (follow) return true;
    if (x < box[0] || z < box[1] || x > box[2] || z > box[3]) return false;
    if (line) return nearest(x, z).d <= width / 2;
    if (poly) return inPoly(x, z, poly);
    if (radius) return Math.hypot(x - cx, z - cz) <= radius;
    return true;
  };

  // depth
  let field = null;
  const fallbackDepth = desc.depthM ?? (kind === 'ocean' ? 50 : kind === 'pond' || kind === 'swamp' ? 1.5 : kind === 'river' ? 2 : 8);
  if (land && !line) {
    const C = land.control, n = engine.q.level >= 3 ? 512 : engine.q.level >= 1 ? 256 : 128;
    let nb, fb = null;
    if (C && (follow || (box[2] - box[0]) > C.near.size * 0.5)) {
      nb = [C.near.x0, C.near.z0, C.near.x0 + C.near.size, C.near.z0 + C.near.size];
      if (C.far && follow) fb = [C.far.x0, C.far.z0, C.far.x0 + C.far.size, C.far.z0 + C.far.size];
    } else { const s = Math.max(box[2] - box[0], box[3] - box[1]) * 1.1, mx = (box[0] + box[2]) / 2, mz = (box[1] + box[3]) / 2; nb = [mx - s / 2, mz - s / 2, mx + s / 2, mz + s / 2]; }
    field = depthField(land, level, nb, fb, n);
  }
  const baseAt = (x, z) => (line ? nearest(x, z).y : level);
  const depthAt = (x, z) => {
    if (kind === 'globe') { const d = Math.hypot(x - cx, z - cz); return d < radius ? 2 * Math.sqrt(radius * radius - d * d) : 0; }
    if (!contains(x, z)) return 0;
    return land ? Math.max(0, baseAt(x, z) - land.heightAt(x, z)) : fallbackDepth;
  };

  let waves = [], t = desc.timeS ?? 12.3;
  const makeWaves = () => { waves = kind === 'globe' ? [] : spectrum({ windMps: W.windMps, windDeg: W.windDeg, waveM: W.waveM, lengthM: W.lengthM, n: Math.min(Q.waterWaves, W.waveM < 0.1 ? 6 : 99), chop: W.chop, seed: desc.seed ?? 1, spread: W.spread ?? 1 }); };
  makeWaves();
  const damp = (x, z) => { if (!field) return 1; const d = field.at(x, z); return d === null ? 1 : smooth(0, Math.max(0.3, W.waveM * 2.5), d); };
  const heightAt = (x, z) => (kind === 'globe' ? center?.[1] ?? level : baseAt(x, z) + waveHeight(waves, x, z, t, damp(x, z)));

  // ---------------------------------------------------------------- drawing
  let mesh = null, mat = null, refl = null, dtex = null, under = null;
  const ripples = [];
  if (ctx.bridge && ctx.gfx.waterMaterial) {
    let g;
    const n = Q.waterGrid;
    if (kind === 'globe') { g = new THREE.IcosahedronGeometry(1, [3, 4, 5, 6, 6][engine.q.level]); g.deleteAttribute('uv'); g.deleteAttribute('normal'); }
    else if (line) {
      const P = [], I = [], F = [], across = engine.q.level >= 2 ? 8 : 4;
      line.forEach((p, i) => {
        const a = line[Math.max(0, i - 2)], b = line[Math.min(line.length - 1, i + 2)], slope = Math.max(0, (a.y - b.y) / Math.max(0.1, b.s - a.s));
        for (let k = 0; k <= across; k++) {
          const u = k / across * 2 - 1, x = p.x - p.dz * u * width / 2, z = p.z + p.dx * u * width / 2, sp = flow * (1 - 0.6 * u * u) * (1 + slope * 8);
          P.push(x, p.y, z); F.push(p.dx * sp, p.dz * sp, land ? Math.max(0, p.y - land.heightAt(x, z)) : fallbackDepth * (1 - u * u), slope);
        }
        if (i) for (let k = 0; k < across; k++) { const q = i * (across + 1) + k, o = q - across - 1; I.push(o, o + 1, q, o + 1, q + 1, q); }
      });
      g = geo(P, I, F);
    } else if (follow) {
      const inner = clamp(W.waveM * 0.8 + 0.25, 0.3, 1.5) * (160 / n) ** 0.7;
      g = radialGrid(n, inner, Math.max(4000, Math.min(engine.camera.far || 20000, 40000) * 0.95));
    } else {
      const keep = poly ? (x, z, c) => inPoly(x, z, poly) || poly.some((p, i) => { const q = poly[(i + 1) % poly.length]; return segDist(x, z, p[0], p[1], q[0], q[1]) < c; })
        : radius ? (x, z, c) => Math.hypot(x - cx, z - cz) < radius + c : field && !desc.bounds ? (x, z, c) => [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]].some(([a, b]) => (field.at(x + a * c, z + b * c) ?? 1) > -1) : null;
      g = rectGrid(box, W.waveM < 0.05 ? Math.min(n, 64) : n, keep);
    }
    if (field) dtex = halfTex(field);
    mat = ctx.gfx.waterMaterial(ctx, { W, waves, field, dtex, detail: detailTexture(engine.q.level >= 2 ? 256 : 128), level, follow, river: !!line, globe: kind === 'globe', center: center || [cx, level, cz], radius, fallbackDepth, mask: radius && kind !== 'globe' ? [cx, cz, radius] : null });
    mesh = new THREE.Mesh(g, mat); mesh.name = 'nature-water'; mesh.frustumCulled = false;
    mesh.renderOrder = -10; mesh.userData.kit = { noShadow: true, noReflect: true, noGI: true };
    if (kind === 'globe') { mesh.position.set(cx, center?.[1] ?? level, cz); mesh.scale.setScalar(radius); }
    h.root.add(mesh);
    const mode = desc.reflections ?? 'auto';
    if (kind !== 'globe' && kind !== 'river' && Q.waterReflect && (mode === 'planar' || (mode === 'auto' && (kind !== 'ocean' || engine.q.level >= 3))))
      refl = ctx.bridge.addReflector({ y: level, tolerance: Math.max(0.5, W.waveM * 2), distortion: desc.distortion ?? 1, strength: 1 });
    if (kind !== 'river' && kind !== 'globe' && ctx.shared.uSeaN) ctx.shared.uSeaN.value = level;
    if (land?.setWater && kind !== 'river') land.setWater({ level, absorb: W.absorb, caustics: desc.caustics !== false && Q.caustics && W.absorb[1] < 0.5 });
  }

  const eye = new THREE.Vector3(), _n = [0, 1, 0];
  const isUnder = p => {
    const [x, y, z] = p.isVector3 ? [p.x, p.y, p.z] : p;
    if (kind === 'globe') return Math.hypot(x - cx, y - (center?.[1] ?? level), z - cz) < radius;
    return contains(x, z) && y < heightAt(x, z) && (!land || y > land.heightAt(x, z) - 1);
  };
  Object.assign(h, {
    waterKind: kind, levelM: level, params: W, contains, heightAt, depthAt, isUnderwater: isUnder,
    normalAt(x, z, out = new THREE.Vector3()) { waveNormal(waves, x, z, t, damp(x, z), _n); return out.set(_n[0], _n[1], _n[2]); },
    flowAt(x, z, out = new THREE.Vector3()) {
      if (line) { const q = nearest(x, z); if (q.d > width / 2) return out.set(0, 0, 0); const u = q.d / (width / 2), s = flow * (1 - 0.6 * u * u); return out.set(q.dx * s, 0, q.dz * s); }
      if (desc.flow) return out.set(desc.flow[0], 0, desc.flow[desc.flow.length - 1]);
      return out.set(0, 0, 0);
    },
    ripple(x, z, strength = 1) { ripples.push({ x, z, t, s: strength }); if (ripples.length > 8) ripples.shift(); },
    set(p) {
      Object.assign(desc, p); W = h.params = resolveWater(desc, engine.env.wind); makeWaves();
      if (p.levelM !== undefined) { level = h.levelM = p.levelM; if (refl?.pos) refl.pos[1] = level; }
      mat?.userData.update(W, waves, level);
      if (land?.setWater && kind !== 'river' && ctx.bridge) land.setWater({ level, absorb: W.absorb, caustics: desc.caustics !== false && Q.caustics && W.absorb[1] < 0.5 });
      return h;
    },
    update(dt) { t += dt * (desc.speed ?? 1) * (0.3 + 0.7 * (engine.comfort?.motion ?? 1)); },
    beforeRender() {
      if (!mat) return;
      engine.camera.getWorldPosition(eye);
      while (ripples.length && t - ripples[0].t > TUNING.rippleLifeS) ripples.shift();
      const below = desc.underwater !== false && kind !== 'globe' && isUnder(eye);
      if (below && !under) { under = ctx.gfx.underwaterMesh(ctx, mat); h.root.add(under); }
      if (under) { under.visible = below; if (below) under.userData.update(eye, baseAt(eye.x, eye.z)); }
      h.underwater = below;
      mat.userData.frame(t, eye, ripples, ctx.sky, below);
    },
    onDispose() {
      mesh?.geometry.dispose(); mat?.dispose(); dtex?.dispose(); refl?.remove?.(); under?.userData.dispose();
      const i = ctx.waters.indexOf(h); if (i >= 0) ctx.waters.splice(i, 1); if (!ctx.waters.length && ctx.shared.uSeaN) ctx.shared.uSeaN.value = -1e5;
    },
  });
  const st = h.stats; h.stats = () => ({ ...st(), waves: waves.length, texMB: dtex ? +(dtex.image.data.byteLength / 1e6).toFixed(1) : 0 });
  ctx.waters.push(h);
  return h;
}
