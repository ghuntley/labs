// Gathers the indirect light of a built place into the renderer's light field:
// sky seen past walls and trees, daylight through windows, and light thrown back by lit surfaces.
import * as THREE from './three.js';
import { pack } from './assets.js';
import { decodeField } from './light.js';
import { Voxels, solve, clean, falloff, STRIDE, SOLID, SHELL, LEAF, GLOW } from './voxels.js';
import { ALBEDO } from './baked.js';
import { U, gainFor } from './materials.js';
import { measureEnv, lum, placeSun } from './daylight.js';
export { measureEnv };

const cube = (E, x, y, z, o) => { const a = E[x > 0 ? 0 : 1], b = E[y > 0 ? 2 : 3], c = E[z > 0 ? 4 : 5]; for (let i = 0; i < 3; i++) o[i] = a[i] * x * x + b[i] * y * y + c[i] * z * z; return o; };

// ---------------------------------------------------------------- albedo of surfaces
const avgCache = new WeakMap();
function texAvg(t) {
  if (!t?.image) return [1, 1, 1];
  if (avgCache.has(t)) return avgCache.get(t);
  let a = [0.4, 0.4, 0.4];
  try {
    const c = document.createElement('canvas'); c.width = c.height = 8; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(t.image, 0, 0, 8, 8);
    const d = x.getImageData(0, 0, 8, 8).data; a = [0, 0, 0]; for (let i = 0; i < 256; i += 4) for (let k = 0; k < 3; k++) a[k] += (d[i + k] / 255) ** 2.2 / 64;
  } catch { /* unreadable */ }
  avgCache.set(t, a); return a;
}
function surfOf(m) {
  if (!m || m.transparent || m.isShaderMaterial || m.visible === false || m.colorWrite === false || m.userData.noBake) return null;
  const n = m.name, s = m.userData.spec || {}, col = m.color ? [m.color.r, m.color.g, m.color.b] : [1, 1, 1];
  if (n === 'pane' || s.window || m.userData.window) { const p = U.uPane.value, k = s.window || m.userData.window || 1; return { kind: GLOW, e: [p.r * k, p.g * k, p.b * k], flat: true, win: true }; }
  if (n === 'glow') return { kind: GLOW, e: [3 * U.uGlow.value, 3 * U.uGlow.value, 3 * U.uGlow.value] };
  if (n === 'lamp') { const k = 0.3 + 1.5 * U.uLamp.value; return { kind: GLOW, e: [k, k, k] }; }
  if (n === 'screen') return { kind: GLOW, e: [0.15, 0.25, 0.35] };
  if (n === 'rug') return null;
  if (m.isMeshBasicMaterial) return { kind: GLOW, e: col.map((c, i) => c * (m.map ? texAvg(m.map)[i] : 1) * (s.unlit > 0 ? s.unlit : 1)) };
  const base = ALBEDO[n] || (m.map ? texAvg(m.map) : [1, 1, 1]), met = 1 - (m.metalness || 0) * 0.5;
  const c = col.map((v, i) => v * base[i] * met);
  let e = null;
  if (m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) * m.emissiveIntensity > 0.05) { const t = m.emissiveMap ? texAvg(m.emissiveMap) : [1, 1, 1]; e = [m.emissive.r, m.emissive.g, m.emissive.b].map((v, i) => v * t[i] * m.emissiveIntensity * (s.lamp ? U.uLamp.value : 1)); }
  return { kind: n === 'leaf' || n === 'petal' || s.leaf || m.alphaTest > 0 ? LEAF : SOLID, c, e };
}

const M4 = new THREE.Matrix4(), IM = new THREE.Matrix4(), BOX = new THREE.Box3(), GB = new THREE.Box3(), IC = new THREE.Color();
function voxelise(V, roots, skip, indoor, wins) {
  GB.min.fromArray(V.lo); GB.max.set(V.lo[0] + V.n[0] * V.cell, V.lo[1] + V.n[1] * V.cell, V.lo[2] + V.n[2] * V.cell);
  const c = [0, 0, 0], e = [0, 0, 0];
  const walk = o => {
    if (!o.visible || skip.has(o) || o.isSkinnedMesh || o.userData.noBake) return;
    if (o.isMesh && o.geometry?.attributes.position && !o.geometry.isInstancedBufferGeometry) {
      const g = o.geometry, m = Array.isArray(o.material) ? o.material[0] : o.material, S = surfOf(m);
      if (S) {
        if (!g.boundingBox) g.computeBoundingBox();
        const P = g.attributes.position, C = m.vertexColors ? g.attributes.color : null, I = g.index, cnt = I ? I.count : P.count;
        const kind = S.kind === SOLID && indoor && !o.castShadow ? SHELL : S.kind;
        const inst = o.isInstancedMesh ? o.count : 1;
        for (let q = 0; q < inst; q++) {
          if (o.isInstancedMesh) { o.getMatrixAt(q, IM); M4.multiplyMatrices(o.matrixWorld, IM); if (o.instanceColor) o.getColorAt(q, IC); else IC.setRGB(1, 1, 1); } else { M4.copy(o.matrixWorld); IC.setRGB(1, 1, 1); }
          BOX.copy(g.boundingBox).applyMatrix4(M4); if (!BOX.intersectsBox(GB)) continue;
          const sz = Math.max(BOX.max.x - BOX.min.x, BOX.max.y - BOX.min.y, BOX.max.z - BOX.min.z); if (sz < V.cell * 0.8) continue;
          const E = M4.elements, step = cnt / 3 > 40000 ? 3 * Math.ceil(cnt / 3 / 40000) : 3;
          const pa = P.isBufferAttribute && !P.normalized ? P.array : null, ia = I ? I.array : null, ca = C && C.isBufferAttribute && !C.normalized ? C.array : null, cs = C ? C.itemSize : 0;
          const tiny = sz < V.cell * 3 && cnt > 300 ? 3 * Math.ceil(cnt / 300) : step;
          for (let t = 0; t + 2 < cnt; t += tiny) {
            const i0 = ia ? ia[t] : t, i1 = ia ? ia[t + 1] : t + 1, i2 = ia ? ia[t + 2] : t + 2;
            let x, y, z;
            if (pa) { x = pa[i0 * 3]; y = pa[i0 * 3 + 1]; z = pa[i0 * 3 + 2]; } else { x = P.getX(i0); y = P.getY(i0); z = P.getZ(i0); }
            const ax = E[0] * x + E[4] * y + E[8] * z + E[12], ay = E[1] * x + E[5] * y + E[9] * z + E[13], az = E[2] * x + E[6] * y + E[10] * z + E[14];
            if (pa) { x = pa[i1 * 3]; y = pa[i1 * 3 + 1]; z = pa[i1 * 3 + 2]; } else { x = P.getX(i1); y = P.getY(i1); z = P.getZ(i1); }
            const bx = E[0] * x + E[4] * y + E[8] * z + E[12], by = E[1] * x + E[5] * y + E[9] * z + E[13], bz = E[2] * x + E[6] * y + E[10] * z + E[14];
            if (pa) { x = pa[i2 * 3]; y = pa[i2 * 3 + 1]; z = pa[i2 * 3 + 2]; } else { x = P.getX(i2); y = P.getY(i2); z = P.getZ(i2); }
            const cx = E[0] * x + E[4] * y + E[8] * z + E[12], cy = E[1] * x + E[5] * y + E[9] * z + E[13], cz = E[2] * x + E[6] * y + E[10] * z + E[14];
            let r = IC.r, gg = IC.g, b = IC.b;
            if (ca) { r *= ca[i0 * cs]; gg *= ca[i0 * cs + 1]; b *= ca[i0 * cs + 2]; } else if (C) { r *= C.getX(i0); gg *= C.getY(i0); b *= C.getZ(i0); }
            if (S.kind === GLOW) {
              if (S.flat) { V.tri(ax, ay, az, bx, by, bz, cx, cy, cz, c, GLOW, S.e); if (S.win) wins.push([ax, ay, az, bx, by, bz, cx, cy, cz]); }
              else { e[0] = Math.min(8, S.e[0] * r); e[1] = Math.min(8, S.e[1] * gg); e[2] = Math.min(8, S.e[2] * b); V.tri(ax, ay, az, bx, by, bz, cx, cy, cz, c, GLOW, e); }
              continue;
            }
            c[0] = Math.min(0.85, S.c[0] * r); c[1] = Math.min(0.85, S.c[1] * gg); c[2] = Math.min(0.85, S.c[2] * b);
            V.tri(ax, ay, az, bx, by, bz, cx, cy, cz, c, kind);
            if (S.e) V.tri(ax, ay, az, bx, by, bz, cx, cy, cz, c, GLOW, S.e);
          }
        }
      }
    }
    for (const ch of o.children) walk(ch);
  };
  for (const r of roots) { r.updateMatrixWorld(true); walk(r); }
}

// ---------------------------------------------------------------- the solve for one place
// L.field or env.field: path of an offline bake, or { file, ...options for Field.set }. false turns the field off.
export async function lightPlace(v) {
  const R = v.R, L = v.L, env = v.sc.env, spec = env.field ?? L.field;
  restore(v);
  const gen = v.gen;
  if (!R.q.field || spec === false) { R.field.set(null); return; }
  const o = typeof spec === 'string' ? { file: spec } : spec || {};
  if (o.file) { const pk = await pack(o.file); if (gen === v.gen) R.field.set(decodeField(pk), o); return; }
  if (L.space || L.flight || L.id === 'stone' || L.id === 'mercury' || (L.float && !L.indoor) || (L.shellR && !env.noSky)) { R.field.set(null); return; }
  const t0 = performance.now(); T0 = t0;
  try { gather(v, o); } catch (e) { console.warn('light field', e); restore(v); R.field.set(null); }
  R.bakeMs = performance.now() - t0;
}

let T0 = 0;
function gather(v, o) {
  const R = v.R, L = v.L, env = v.sc.env, fine = R.q.field > 1, B = L.bounds, indoor = !!L.indoor;
  const K = { ...TUNE[indoor ? 'in' : 'out'], ...(globalThis.__TUNE || {}), ...o };
  let lo, hi;
  if (L.shellR) { const r = L.shellR; lo = [-r, -r, -r]; hi = [r, r, r]; }
  else if (L.eva?.box) { const b = L.eva.box; lo = b.map(x => -x - 0.8); hi = b.map(x => x + 0.8); }
  else if (indoor) { lo = [B.x0, 0, B.z0]; hi = [B.x1, L.ceil || 4, B.z1]; }
  else {
    let x0 = B.x0 - 10, x1 = B.x1 + 10, z0 = B.z0 - 10, z1 = B.z1 + 10; const cap = 110;
    const fit = (a, b, c) => { if (b - a <= cap) return [a, b]; const s = Math.max(a, Math.min(b - cap, c - cap / 2)); return [s, s + cap]; };
    const sp = L.spawn || { x: (B.x0 + B.x1) / 2, z: (B.z0 + B.z1) / 2 };
    [x0, x1] = fit(x0, x1, sp.x); [z0, z1] = fit(z0, z1, sp.z);
    let y0 = 1e9, y1 = -1e9; for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) { const h = L.ground(x0 + (x1 - x0) * i / 8, z0 + (z1 - z0) * j / 8); y0 = Math.min(y0, h); y1 = Math.max(y1, h); }
    lo = [x0, y0 - 0.5, z0]; hi = [x1, Math.min(y1, y0 + 24) + 9, z1];
  }
  if (o.lo) { lo = o.lo; hi = o.hi; }
  const span = [0, 1, 2].map(i => hi[i] - lo[i]), vol = span[0] * span[1] * span[2];
  const cell = Math.max(indoor ? 0.2 : 0.7, Math.cbrt(vol / (fine ? K.vox : K.vox * 0.4)));
  const pad = indoor ? cell * 2 : 14;
  const V = new Voxels([lo[0] - pad, lo[1] - cell * 2, lo[2] - pad], [hi[0] + pad, hi[1] + (indoor ? cell * 2 : 10), hi[2] + pad], cell);
  V.leafK = Math.pow(0.75, cell / 0.8);
  const H = v.sc.hooks, skip = new Set([H.ground, H.grass, H.water, H.clouds, H.cloudsea, ...(H.planets || []), ...[...v.figs.values()].map(f => f.root), ...v.crowd.map(e => e.f.root)]);
  const wins = [];
  voxelise(V, [v.sc.root, v.root], skip, indoor, wins);
  const floor = (x, z) => Math.max(L.height(x, z), L.water ? L.water.y : -1e9);
  if (!indoor) {
    const T = L.terrain, tint = T ? (Array.isArray(T.tintA) ? T.tintA : new THREE.Color(T.tintA ?? 0xffffff).toArray()) : null;
    const gc = T && ALBEDO[T.a] ? ALBEDO[T.a].map((a, i) => Math.min(0.6, a * tint[i] * gainFor(T.a))) : [0.2, 0.2, 0.2];
    for (let k = 0; k < V.n[2]; k++) for (let i = 0; i < V.n[0]; i++) {
      const x = V.lo[0] + (i + 0.5) * cell, z = V.lo[2] + (k + 0.5) * cell, h = floor(x, z), wet = L.water && L.height(x, z) < L.water.y;
      if (T || wet) { const top = Math.min(h, V.lo[1] + V.n[1] * cell) - cell * 0.5; for (let y = top; y > Math.max(V.lo[1], top - cell * 4); y -= cell) V.put(x, y, z, wet ? [0.03, 0.05, 0.07] : gc, SOLID); }
    }
  }
  V.finish();
  const tv = performance.now();

  // the light this place had before, which sets the level the field works around
  const E = measureEnv(R), amb = R.scene.environmentIntensity, hc = R.hemi.color, hg = R.hemi.groundColor, hi_ = R.hemi.intensity, bo = U.uBounce.value;
  const A = [hc.r, hc.g, hc.b], G = [hg.r, hg.g, hg.b], Bo = [bo.r, bo.g, bo.b];
  const before = (x, y, z, out) => { cube(E, x, y, z, out); const w = 0.5 + 0.5 * y, dn = 0.5 - 0.5 * y, bk = dn * dn * 1.6 + 0.12; for (let c = 0; c < 3; c++) out[c] = out[c] * Math.PI * amb + (G[c] + (A[c] - G[c]) * w) * hi_ + Bo[c] * bk; return out; };
  const mean = [0, 0, 0], t3 = [0, 0, 0];
  for (const d of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { before(...d, t3); for (let c = 0; c < 3; c++) mean[c] += t3[c] / 6; }
  const closed = indoor && !!env.noSky, col = new THREE.Color();
  const src = v.sc.lights.filter(l => !l.off || (l.tag && indoor));
  const mid = new THREE.Vector3((lo[0] + hi[0]) / 2, lo[1] + Math.min(1.2, span[1] / 2), (lo[2] + hi[2]) / 2);
  const focus = v.focus && indoor && !L.float ? new THREE.Vector3(v.focus.x, lo[1] + 1.2, v.focus.z).lerp(mid, 0.5) : mid;

  // ---- windows: cluster their panes by the wall they sit in
  const W = closed ? windows(wins, mid) : [];
  const day = lum(U.uPane.value.r, U.uPane.value.g, U.uPane.value.b);

  // ---- the key light of a closed room comes in through its main window
  if (closed && W.length && day > 0.25 && o.key !== false) {
    const w = W[0], d = w.n.clone().negate(); d.y = 0; d.normalize(); d.applyAxisAngle(UP, 0.35); d.y = K.keyEl; d.normalize();
    R.sunDir.copy(d); R.sun.intensity = R.sunBase = R.sunBase0 * K.keyK; R.sun.shadow.intensity = Math.max(R.shadowK0, 0.85);
  } else if (closed && o.key !== false) { R.sun.intensity = R.sunBase = R.sunBase0 * K.keyK0; R.sun.shadow.intensity = Math.max(R.shadowK0, 0.8); }
  // out of doors, find a bearing from which the sun reaches the ground
  if (!indoor && R.air?.turn && env.turn !== false && !env.bodies && L.spawn && !L.marks.sun) {
    const pts = [], sp = L.spawn;
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
      const x = B.x0 + (B.x1 - B.x0) * (i + 0.5) / 6, z = B.z0 + (B.z1 - B.z0) * (j + 0.5) / 6, y = floor(x, z) + 1.6, c = V.at(x, y, z);
      if (c >= 0 && !(V.kind[c] & SOLID)) pts.push([x, y, z]);
    }
    for (const m of Object.values(L.marks).slice(0, 12)) if (m.x !== undefined && !m.star) { const y = floor(m.x, m.z) + 1.6, c = V.at(m.x, y, m.z); if (c >= 0 && !(V.kind[c] & SOLID)) pts.push([m.x, y, m.z], [m.x, y, m.z]); }
    if (pts.length > 8) {
      const d = R.sunDir, az = Math.atan2(d.z, d.x), el = Math.asin(d.y), f = sp.face || [0, 0], view = Math.atan2(f[1] - sp.z, f[0] - sp.x);
      const t = placeSun(az, el, view, R.air, (x, y, z) => { let s = 0; for (const p of pts) if (V.cast(p[0], p[1], p[2], x, y, z, 200) < 0) s += V.pass; return s / pts.length; });
      if (t.az !== az || t.el !== el) R.turnSun(t.az, t.el);
    }
  }
  const sunC = [R.sun.color.r, R.sun.color.g, R.sun.color.b].map(c => c * R.sunBase);
  const sun = R.sunBase > 0.05 ? { d: R.sunDir.toArray(), c: sunC } : null;

  // ---- lamps: a tighter falloff gathers their light into pools
  const lamps = [];
  // where many lamps overlap, thin them out and favour those over the heart of the room
  const heart = L.focus && indoor && !L.float ? new THREE.Vector3(L.focus.x, lo[1] + 1.2, L.focus.z).lerp(focus, 0.4) : focus;
  const crowdK = indoor ? 1 / (1 + Math.max(0, src.length - 3) * K.thin) : 1, reachH = Math.max(4, Math.hypot(span[0], span[2]) * 0.35);
  for (const l of src) {
    col.set(l.color); const k = l.i * (l.k ?? 1);
    let gain = 1, decay = 1.5;
    if (indoor) { const at = Math.max(1.5, Math.min(l.range * 0.3, L.float ? l.range * 0.25 : l.y - lo[1])); decay = K.decay;
      const near = Math.exp(-((Math.hypot(l.x - heart.x, l.z - heart.z) / reachH) ** 2)), fav = src.length > 3 && !l.tag ? crowdK * (0.7 + 0.9 * near) : 1;
      gain = Math.min(2.2, falloff(at, l.range, 1.5) / falloff(at, l.range, decay)) * K.lamp * fav; l.i0 = l.i; l.i *= gain; l.decay = decay; l.haze = K.haze / gain / Math.max(1, Math.sqrt(src.length / 3)); }
    lamps.push({ src: l, p: [l.x, l.y, l.z], c: [col.r * k * gain, col.g * k * gain, col.b * k * gain], range: l.range, decay, direct: l.off ? 0 : K.direct, bounce: l.off ? 0 : K.lampB, off: l.off, w: k * gain * falloff(Math.max(1, l.pos.distanceTo(heart) * 0.6), l.range, decay) });
  }
  for (const w of W) { // daylight for the bounce
    const p = w.c.clone().addScaledVector(w.n, 0.8), k = Math.min(w.area, 12) * K.winB, pc_ = U.uPane.value;
    lamps.push({ p: p.toArray(), c: [pc_.r * k, pc_.g * k, pc_.b * k], range: Math.max(8, Math.min(24, Math.sqrt(w.area) * 8)), decay: 2, direct: K.winD, bounce: 1 });
  }

  // ---- the strongest few cast shadows
  if (indoor && R.spots.length) {
    const pick = lamps.filter(l => l.src && !l.off && !l.src.pulse && l.src.shadow !== false && (L.float || l.p[1] - lo[1] > 1.3)).sort((a, b) => b.w - a.w), spots = [];
    for (const l of pick) {
      if (spots.length >= R.spots.length) break;
      if (spots.some(s => s.pos.distanceTo(l.src.pos) < 2.5)) continue;
      const pos = l.src.pos.clone(), at = L.float ? mid.clone() : new THREE.Vector3(pos.x, lo[1], pos.z).lerp(new THREE.Vector3(focus.x, lo[1], focus.z), 0.25);
      if (l.src.at) at.fromArray(l.src.at);
      if (at.distanceTo(pos) < 0.5) continue;
      // step clear of the fitting around the lamp
      const dir = at.clone().sub(pos).normalize(); pos.addScaledVector(dir, 0.15);
      spots.push({ pos, at, color: l.src.color, i: l.src.i * (l.src.k ?? 1) * K.spotK, range: l.range, angle: l.src.angle ?? 1.2, pen: 0.9, decay: l.decay, src: l.src, flicker: l.src.flicker });
      l.src.i *= K.rest; l.src.haze /= K.rest;
    }
    R.setSpots(spots, true);
  }

  const pc = Math.max(indoor ? 0.5 : 2.5, Math.cbrt(vol / (fine ? K.probes : K.probes * 0.35)));
  const n = span.map((s, i) => Math.max(i === 1 ? 3 : 4, Math.round(s / (i === 1 && !indoor ? pc * 0.7 : pc))));
  const sat = R.air?.sat ?? 1, far = [0, 0, 0];
  if (!indoor) { before(0, 1, 0, t3); const T = L.terrain, a = T && ALBEDO[T.a] ? ALBEDO[T.a].map(c => Math.min(0.5, c * gainFor(T.a))) : [0.18, 0.18, 0.18];
    for (let c = 0; c < 3; c++) far[c] = (t3[c] + (sun ? sunC[c] * Math.max(0, R.sunDir.y) * 0.7 : 0)) * a[c] / Math.PI; }
  const sky = closed ? (x, y, z, out) => { for (let c = 0; c < 3; c++) out[c] = mean[c] / Math.PI * K.leak; return out; }
    : (x, y, z, out) => {
      if (y < 0 && !indoor) { for (let c = 0; c < 3; c++) out[c] = far[c]; return out; } // ground beyond the traced patch
      before(x, y, z, out); const l = lum(out[0], out[1], out[2]); for (let c = 0; c < 3; c++) out[c] = Math.max(0, l + (out[c] - l) * sat) / Math.PI; return out; };
  const fill = mean.map(c => c * K.fill);
  const leafC = mean.map((c, i) => c / Math.PI * [0.3, 0.4, 0.18][i] + (sun ? sunC[i] * [0.012, 0.018, 0.005][i] : 0));
  const g = solve(V, { n, lo, hi }, { sky, sun, sunSkip: closed ? SHELL : 0, lamps: lamps.filter(l => !l.off), fill, leafC, reach: indoor ? 50 : 30, rays: fine ? K.rays : 32, bounces: 2, bounceK: K.bounce, glowK: K.glow, aoR: indoor ? Math.min(4, span[1]) : 8, floor: indoor ? null : floor });

  const d = g.data, P = n[0] * n[1] * n[2];
  if (indoor) {
    let sum = 0, cnt = 0;
    for (let p = 0; p < P; p++) {
      if (!g.valid[p]) continue; const a = p * STRIDE, open = d[a + 13], y = (g.pos[p * 3 + 1] - lo[1]) / span[1];
      const base = K.base * (K.ao0 + (1 - K.ao0) * Math.min(1, open * 1.6) ** 1.5) * (0.85 + 0.3 * y);
      for (let c = 0; c < 3; c++) { d[a + c] += mean[c] * base; d[a + 6 + c] += mean[c] * base * K.top; }
      sum += lum(d[a], d[a + 1], d[a + 2]); cnt++;
    }
    const want = lum(...mean) * K.level, k = cnt ? Math.min(K.kmax, Math.max(K.kmin, want / Math.max(1e-5, sum / cnt))) : 1;
    for (let p = 0; p < P; p++) {
      const a = p * STRIDE; if (!g.valid[p]) continue;
      const l = lum(d[a], d[a + 1], d[a + 2]) * k, lim = want * 2.5, s = k * (l > lim ? (lim + (l - lim) * 0.3) / l : 1);
      for (let c = 0; c < 12; c++) d[a + c] = d[a + c] * s + g.lampE[p * 12 + c];
    }
  } else {
    for (let p = 0; p < P; p++) {
      const a = p * STRIDE; if (!g.valid[p]) continue;
      for (let c = 0; c < 3; c++) {
        const fl = mean[c] * K.floor * (0.6 + 0.4 * d[a + 13]);
        for (let q = 0; q < 4; q++) d[a + q * 3 + c] *= K.level;
        d[a + c] += fl; d[a + 6 + c] += fl * 0.5;
      }
      for (let c = 0; c < 12; c++) d[a + c] += g.lampE[p * 12 + c];
    }
  }
  for (let p = 0; p < P; p++) { // keep the directional terms from swinging far negative
    const a = p * STRIDE, m = lum(d[a], d[a + 1], d[a + 2]) + 1e-6, dl = Math.hypot(lum(d[a + 3], d[a + 4], d[a + 5]), lum(d[a + 6], d[a + 7], d[a + 8]), lum(d[a + 9], d[a + 10], d[a + 11]));
    const s = Math.min(K.dir, m * 1.4 / (dl + 1e-6)); for (let c = 3; c < 12; c++) d[a + c] *= s;
  }
  clean(g, 1);
  let ref = lum(...[0, 1, 2].map(c => E.reduce((s, e) => s + e[c], 0) / 6)) * amb;
  const opt = { gain: 1, fade: indoor ? 0 : -14, sun: K.sun < 0 && !R.q.shadow ? -K.sun : K.sun, lamp: K.lampVis, ref: Math.max(0.02, ref) };
  R.field.set(g, opt);
  if (indoor && !env.meter) { // pale rooms are meant to look pale
    let a = 0, c = 0; for (let i = 0; i < V.N; i += 3) if (V.cnt[i]) { a += lum(V.alb[i * 3], V.alb[i * 3 + 1], V.alb[i * 3 + 2]); c++; }
    a = c ? a / c : 0.25; R.albedo = a;
    R.post.adapt.uniforms.uM.value.x = 0.14 * Math.min(2.6, Math.max(0.8, (a / 0.12) ** 0.7));
  }
  const ts = performance.now();
  R.fieldInfo = { n, cell, albedo: R.albedo, ms: [tv - T0, ts - tv], vox: V.n, mean, ref, wins: W.length, spots: R.spotList?.length || 0 };
  if (indoor && K.probe && R.q.field > 1) reflect(v, g, opt, focus, lo, hi);
}

// Undo what the last solve changed about the lights.
function restore(v) {
  const R = v.R;
  R.lampK = 1; R.setSpots(null);
  for (const l of v.sc.lights || []) if (l.i0 !== undefined) { l.i = l.i0; l.i0 = undefined; l.decay = undefined; l.haze = undefined; }
  if (R.kept && R.kept.env === R.env) { const k = R.kept; if (R.air) R.turnSun(Math.atan2(k.d.z, k.d.x), Math.asin(k.d.y)); R.sun.intensity = R.sunBase = k.i; R.sunDir.copy(k.d); R.sun.shadow.intensity = k.s; R.scene.environment = R.envRT.texture; R.scene.environmentIntensity = k.e; }
  R.kept = { env: R.env, i: R.sunBase, d: R.sunDir.clone(), s: R.sun.shadow.intensity, e: R.scene.environmentIntensity };
  R.sunBase0 = R.sunBase; R.shadowK0 = R.sun.shadow.intensity;
  R.localRT?.dispose(); R.localRT = null;
}

const UP = new THREE.Vector3(0, 1, 0), A3 = new THREE.Vector3(), B3 = new THREE.Vector3(), C3 = new THREE.Vector3();
function windows(tris, mid) {
  const G = [];
  for (const w of tris) {
    A3.fromArray(w, 0); B3.fromArray(w, 3); C3.fromArray(w, 6);
    const c = A3.clone().add(B3).add(C3).multiplyScalar(1 / 3), n = B3.clone().sub(A3).cross(C3.clone().sub(A3)), area = n.length() / 2; if (area < 1e-4) continue;
    n.normalize(); if (Math.abs(n.y) > 0.7) continue; if (n.dot(A3.subVectors(mid, c)) < 0) n.negate();
    let g = G.find(g => g.n.dot(n) > 0.9 && Math.abs(A3.subVectors(c, g.c).dot(n)) < 1 && g.c.distanceTo(c) < 6);
    if (!g) G.push(g = { c: c.clone(), n, area: 0 });
    g.c.lerp(c, area / (g.area + area)); g.area += area;
  }
  return G.filter(g => g.area > 0.3).sort((a, b) => b.area - a.area).slice(0, 6);
}

// Reflections in a room are taken from the lit room itself.
function reflect(v, g, opt, at, lo, hi) {
  const R = v.R, hide = [];
  for (const f of v.figs.values()) if (f.root.visible) { f.root.visible = false; hide.push(f.root); }
  for (const e of v.crowd) if (e.f.root?.visible) { e.f.root.visible = false; hide.push(e.f.root); }
  for (const o of [v.beams.mesh, v.glows.mesh, v.fx.root]) if (o?.visible) { o.visible = false; hide.push(o); }
  v.root.traverse(o => { if (o.material?.uniforms?.tCube && o.visible) { o.visible = false; hide.push(o); } });
  const p = at.clone(); p.y = Math.min(hi[1] - 0.5, Math.max(lo[1] + 1.5, p.y + 0.4));
  R.aim(p); R.updateLights(0, p);
  R.r.setClearColor(R.clear || 0, 1);
  const rt = R.pmrem.fromScene(R.scene, 0.03, 0.1, 200, { size: 128, position: p });
  for (const o of hide) o.visible = true;
  R.localRT = rt; R.scene.environment = rt.texture; R.scene.environmentIntensity = 1;
  const s = R.field.sample(p.x, p.y, p.z);
  R.field.set(g, { ...opt, ref: Math.max(0.02, lum(s[0], s[1], s[2]) / Math.PI), probe: p.toArray(), box: [0.2, 0.1, 0.2], boxK: v.L.shellR ? 0 : 0.8 });
}

export const TUNE = {
  in: { vox: 120000, probes: 2200, rays: 64, direct: 0.15, lampB: 1.6, lamp: 1.1, decay: 1.8, spotK: 1.6, rest: 0.35, keyK: 1.8, keyK0: 1.6, keyEl: 0.75, winB: 3, winD: 0.5,
    leak: 0.5, fill: 0.35, bounce: 1.3, glow: 1.0, base: 0.35, ao0: 0.15, top: 0.6, level: 0.55, kmin: 0.3, kmax: 3, dir: 1.25, sun: 0, lampVis: 0.8, probe: 1, haze: 0.5, thin: 0.12 },
  out: { vox: 90000, probes: 1800, rays: 48, direct: 0.2, lampB: 1.5, fill: 0.2, bounce: 2.0, glow: 1.0, level: 1.0, floor: 0.25, dir: 1.15, sun: -0.8, lampVis: 0.6 },
};
