// The city beyond the playable blocks, receding into haze. `chaos` sets it churning.
import * as THREE from '../vendor/three.js';
import { rng, clamp, damp, smooth } from '../core/util.js';
import { Massing, tower } from './massing.js';
import { TUNE } from './tuning.js';

const COUNT = [250, 700, 1200, 2200, 3000];

export function createSkyline(R, o = {}) {
  const level = R.q?.level ?? 2, r = rng(o.seed ?? 21);
  const root = new THREE.Group(); root.name = 'city:skyline';
  const [cx, cz] = o.center || [0, 0], ground = o.ground ?? 0;
  const inner = o.inner ?? 180, outer = o.outer ?? Math.max(inner + 500, 1300);
  const hole = o.hole || null; // [x0,z0,x1,z1] kept clear
  const arc = o.arc || null;   // [from, to] radians of bearing to fill
  const n = Math.round((COUNT[level] ?? 1200) * (o.density ?? 1));
  const M = new Massing(n + 40), M8 = new Massing(Math.ceil(n / 12) + 8, { sides: 8, share: M });
  const heightK = o.height ?? 1;

  // districts of tall towers
  const peaks = o.peaks || Array.from({ length: 5 }, (_, i) => { const a = (arc ? arc[0] + (arc[1] - arc[0]) * (i + 0.5) / 5 : i * 1.2566) + r.range(-0.4, 0.4), d = inner + (outer - inner) * r.range(0.3, 0.7); return [cx + Math.sin(a) * d, cz + Math.cos(a) * d, r.range(120, 260), r.range(0.6, 1.3)]; });
  const pitch = o.pitch || 58, rot = o.rot || 0;
  const inHole = (x, z, m) => hole ? x > hole[0] - m && x < hole[2] + m && z > hole[1] - m && z < hole[3] + m : Math.hypot(x - cx, z - cz) < inner + m;
  const inArc = (x, z) => { if (!arc) return true; let a = Math.atan2(x - cx, z - cz); while (a < arc[0]) a += Math.PI * 2; while (a > arc[0] + Math.PI * 2) a -= Math.PI * 2; return a <= arc[1]; };

  // landmarks first: a great stepped tower, a pair of stacks, a domed hall
  for (const t of o.extra || []) (t.round ? M8 : M).add({ y: ground, ...t });
  peaks.forEach(([x, z], i) => {
    if (o.landmarks === false || inHole(x, z, 60) || !inArc(x, z)) return;
    const h = (170 + r() * 90) * heightK * (i === 0 ? 1.2 : 0.8);
    if (i % 3 === 0) { M.add({ x, y: ground, z, w: 60, d: 60, h, tiers: 4, setback: 0.2, cap: h * 0.28, capInset: 0.7, tint: 0x7a7266, lit: 0.35, flag: 2, seed: i * 13.1 }); }
    else if (i % 3 === 1) { M8.add({ x, y: ground, z, w: 46, d: 46, h: h * 0.8, tiers: 3, setback: 0.2, cap: h * 0.4, capInset: 1, tint: 0x6a6660, lit: 0.3, flag: 2, seed: i * 7.7 }); }
    else for (let j = 0; j < 3; j++) M8.add({ x: x + j * 26, y: ground, z, w: 12, d: 12, h: h * 0.6, tiers: 2, setback: 0.25, tint: 0x4a3a34, lit: 0, seed: j + i });
  });

  // fill on a loose lattice, thinning with distance
  const cells = [], R0 = Math.ceil(outer / pitch);
  for (let i = -R0; i <= R0; i++) for (let j = -R0; j <= R0; j++) {
    const gx = (o.ox ?? cx) + i * pitch, gz = (o.oz ?? cz) + j * pitch, d = Math.hypot(gx - cx, gz - cz);
    if (d > outer || inHole(gx, gz, pitch * 0.5) || !inArc(gx, gz)) continue;
    cells.push([d + r() * 200, gx, gz, d]);
  }
  cells.sort((a, b) => a[0] - b[0]);
  const per = clamp(n / Math.max(1, cells.length), 0.3, 4);
  for (const [, gx, gz, d] of cells) {
    if (M.n >= n) break;
    let cnt = Math.floor(per) + (r() < per % 1 ? 1 : 0);
    let pk = 0; for (const [x, z, rad, k] of peaks) pk = Math.max(pk, k * Math.exp(-((gx - x) ** 2 + (gz - z) ** 2) / (rad * rad)));
    const far = smooth((d - inner) / (outer - inner));
    const blk = pitch * 0.76;
    for (let c = 0; c < cnt; c++) {
      const sub = blk / (cnt >= 2 ? 2 : 1);
      const ox = cnt >= 2 ? ((c % 2) - 0.5) * sub : 0, oz = cnt >= 3 ? ((c >> 1) - 0.5) * sub : 0;
      const w = sub * r.range(0.6, 0.95), dd = (cnt >= 3 ? sub : blk) * r.range(0.6, 0.95);
      let h = (14 + r() ** 2 * 46 + pk * r.range(40, 150) + far * 30 * r()) * heightK;
      if (o.near !== undefined) h = Math.min(h, o.near * r.range(0.5, 1.1) + Math.max(0, d - inner) * 0.5);
      if (o.shape) { h = o.shape(gx + ox, gz + oz, h, r); if (h <= 0) continue; }
      const t = tower(r, gx + ox, gz + oz, w, dd, h); t.y = ground; t.yaw = rot + (r() < 0.08 ? r.range(-0.3, 0.3) : 0);
      if (r() < 0.06 && h > 50) { t.d = t.w; t.cap = h * 0.25; M8.add(t); } else M.add(t);
    }
  }
  M.commit(); M8.commit();
  if (o.glow !== undefined) M.u.uGlowK.value = o.glow;
  if (o.win) M.u.uWinC.value.setRGB(...o.win);
  if (o.bounce) M.u.uBounce.value.setRGB(...o.bounce);
  root.add(M.mesh, M8.mesh);
  M.u.uBase.value = ground;

  const S = { chaos: o.chaos ?? 0, cur: o.chaos ?? 0, t: 0, ct: 0, day: 0 };
  const fogC = new THREE.Color(), tmp = new THREE.Color();
  const api = {
    root, massing: M, state: S,
    set(p = {}) {
      if (p.chaos !== undefined) S.chaos = clamp(+p.chaos, 0, 1);
      if (p.daylight !== undefined) S.day = clamp(+p.daylight, 0, 1);
      if (p.visible !== undefined) root.visible = !!p.visible;
      if (p.grow !== undefined) M.u.uGrow.value = p.grow;
      return api;
    },
    update(dt) {
      S.t += dt; S.cur = damp(S.cur, S.chaos, 1.5, dt);
      const mo = R.settings?.motion ?? 1;
      S.ct += dt * (0.4 + S.cur * 2.2) * TUNE.churnRate * (0.3 + 0.7 * mo);
      const u = M.u; u.uT.value = S.t; u.uChurnT.value = S.ct; u.uChurn.value = S.cur;
      const day = S.day; u.uNight.value = 1 - day * 0.9;
      // take the colour of the air from the scene
      const sf = R.scene?.fog;
      if (sf?.color) fogC.copy(sf.color); else fogC.setRGB(0.016 + day * 0.5, 0.022 + day * 0.6, 0.022 + day * 0.75);
      u.uFogC.value.copy(fogC).multiplyScalar(1.25 * (o.fogK ?? 1));
      u.uFogLow.value.copy(fogC).multiplyScalar(1.3 * (o.fogK ?? 1)).add(tmp.setRGB(...(o.low || [0.022, 0.016, 0.007])).multiplyScalar(1 - day));
      const dens = sf?.density ?? 0.01;
      u.uFogD.value = (o.fog ?? 1) * clamp(dens * 0.22, 0.0006, 0.004) * TUNE.skylineFog;
      u.uFogH.value = o.fogH ?? 0.006; u.uFogMax.value = 0.93;
      const sd = R.shared?.uSunDir?.value, sc = R.shared?.uSunCol?.value;
      if (sd && R.glsl) u.uKeyD.value.copy(sd);
      if (sc && R.glsl) u.uKeyC.value.setRGB(sc.r * 0.9 + 0.03, sc.g * 0.9 + 0.035, sc.b * 0.9 + 0.04);
      else u.uKeyC.value.setRGB(0.10 + day * 2.4, 0.13 + day * 2.2, 0.15 + day * 1.9);
      u.uAmb.value.setRGB(0.06 + day * 0.6, 0.07 + day * 0.7, 0.075 + day * 0.85);
      if (o.amb) u.uAmb.value.multiplyScalar(o.amb);
    },
    dispose() { M.dispose(); M8.dispose(); root.removeFromParent(); },
  };
  api.update(0);
  return api;
}
