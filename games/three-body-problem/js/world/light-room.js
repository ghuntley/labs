// Reads a built interior and sets up its light: which lamps cast shadows, where daylight comes in,
// and the traced volume of bounced light.
import * as THREE from '../gfx/three.js';
import { Soup, Voxels, traceVolume, lampAt, reachOf } from '../gfx/light-bake.js';
import { Rig, RIG } from '../gfx/light-rig.js';
import { ALBEDO } from '../gfx/albedo.js';
import { domeMean } from '../gfx/hdri.js';
import { Shafts } from '../gfx/shafts.js';
import { clamp } from '../util.js';

const lum = c => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
const SKIP = new Set(['rug', 'wheat', 'papers', 'folder', 'mug', 'notebook', 'book', 'bottle', 'bottles', 'scroll', 'bird', 'flag', 'banner', 'redflag']);

// What each preset spends on interior light.
export const ROOM_TIERS = {
  low: { lamps: 4, bodies: 0, taps: 1, full: false, tile: 128, vox: 250e3, probes: 500, rays: 24, beams: 1 },
  medium: { key: 512, lamps: 6, bodies: 2, taps: 4, full: true, tile: 192, vox: 700e3, probes: 1200, rays: 32, beams: 2 },
  high: { key: 1024, lamps: 8, bodies: 3, taps: 4, full: true, tile: 256, vox: 1.6e6, probes: 2400, rays: 48, beams: 4 },
  ultra: { key: 1024, lamps: 12, bodies: 6, taps: 8, full: true, tile: 384, vox: 2.4e6, probes: 3600, rays: 64, beams: 5 },
};

function gather(S, lo, hi) {
  const soup = new Soup(lo, hi), glows = [], views = [];
  S.group.updateMatrixWorld(true);
  const layers = new Set(Object.values(S.layers).map(l => l.group));
  const live = new Set(S.props.filter(p => p.live && p.obj).map(p => p.obj));
  const fleetOf = new Map(S.fleets.map(f => [f.mesh, f]));
  const addModel = (g, m, pr, pg, pb) => {
    const C = g.attributes.aCol.array, F = g.attributes.aSurf.array;
    // the coarser cut of a prop is plenty for bounce light and lamp shadows
    soup.mesh(g.attributes.position, g.index, m, (i, o) => {
      const a = Math.min(1, C[i * 4 + 3]), met = F[i * 4 + 1] * 0.5;
      o[0] = C[i * 4] * (1 - a + a * pr) * (1 - met); o[1] = C[i * 4 + 1] * (1 - a + a * pg) * (1 - met); o[2] = C[i * 4 + 2] * (1 - a + a * pb) * (1 - met); o[3] = F[i * 4 + 2] * 2;
    }, 255, 1, g.userData.keep || Infinity);
  };
  for (const o of S.group.children) {
    if (layers.has(o) || o === S.litPeople) continue;
    if (live.has(o)) {
      const d = o.userData.def; if (!d) continue;
      const s = o.scale.x, big = Math.max(d.size[0], d.size[2]) * s, tall = d.size[1] * s;
      // things that travel (the pool table) are left to the moving shadows
      if (big * tall < 1.2 || S.table && d.name === 'pooltable') continue;
      const c = o.userData.mat.userData.u.uPaint?.value || { x: 0.5, y: 0.5, z: 0.5 };
      addModel(d.g, o.matrixWorld.elements, c.x, c.y, c.z); continue;
    }
    if (!o.isMesh) continue;
    const fl = fleetOf.get(o);
    if (fl) {
      const d = fl.def; if (SKIP.has(d.name) || Math.max(...d.size) < 0.15) continue;
      const M = fl.mesh.instanceMatrix.array, P = fl.paint.array;
      for (let i = 0; i < fl.n; i++) {
        const m = M.subarray(i * 16, i * 16 + 16), r = Math.max(...d.size) * Math.hypot(m[0], m[1], m[2]);
        if (m[12] < lo[0] - r || m[12] > hi[0] + r || m[14] < lo[2] - r || m[14] > hi[2] + r) continue;
        addModel(d.g, m, P[i * 4], P[i * 4 + 1], P[i * 4 + 2]);
      }
      continue;
    }
    const g = o.geometry, mat = o.material; if (!g?.attributes.position || Array.isArray(mat)) continue;
    const C = g.attributes.color;
    if (o.name.startsWith('view:') && C) {
      const P = g.attributes.position;
      for (let i = 0; i + 3 < P.count; i += 4) views.push({ x: (P.getX(i) + P.getX(i + 2)) / 2, y: (P.getY(i) + P.getY(i + 2)) / 2, z: (P.getZ(i) + P.getZ(i + 2)) / 2, gain: Math.max(C.getX(i), C.getY(i), C.getZ(i)) });
      continue;
    }
    if (mat.isMeshBasicMaterial && C && !mat.transparent) {
      const gain = mat.color.r, P = g.attributes.position, I = g.index, n = I ? I.count : P.count;
      for (let t = 0; t + 2 < n; t += 3) {
        const a = I ? I.getX(t) : t, b = I ? I.getX(t + 1) : t + 1, c = I ? I.getX(t + 2) : t + 2;
        const ux = P.getX(b) - P.getX(a), uy = P.getY(b) - P.getY(a), uz = P.getZ(b) - P.getZ(a), vx = P.getX(c) - P.getX(a), vy = P.getY(c) - P.getY(a), vz = P.getZ(c) - P.getZ(a);
        glows.push({ x: (P.getX(a) + P.getX(b) + P.getX(c)) / 3, y: (P.getY(a) + P.getY(b) + P.getY(c)) / 3, z: (P.getZ(a) + P.getZ(b) + P.getZ(c)) / 3, area: Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2, gain, r: C.getX(a), g: C.getY(a), b: C.getZ(a) });
      }
      continue;
    }
    const kind = mat.userData?.kind;
    if (!mat.isMeshStandardMaterial || mat.transparent || mat.userData.noShadow || kind === 'decal' || kind === 'leaf' || kind === 'actor') continue;
    const name = o.name.replace(/:g$/, ''); if (name === 'glass') continue;
    const A = ALBEDO[name] || (mat.metalness > 0.5 ? [0.4, 0.4, 0.4] : [0.8, 0.8, 0.8]);
    const e = o.matrixWorld.elements, ident = o.matrixWorld.equals(new THREE.Matrix4());
    if (C) { const c = C.array, s = C.itemSize; soup.mesh(g.attributes.position, g.index, ident ? null : e, (i, q) => { q[0] = c[i * s] * A[0]; q[1] = c[i * s + 1] * A[1]; q[2] = c[i * s + 2] * A[2]; }); }
    else soup.mesh(g.attributes.position, g.index, ident ? null : e, (i, q) => { q[0] = 0.3; q[1] = 0.3; q[2] = 0.3; });
  }
  return { soup, glows, views };
}

// The way light falls through a window, matching the shafts drawn in the air.
function fall(S, w, nx, nz) {
  const M = S.M, el = M.el * Math.PI / 180, az = M.az * Math.PI / 180, sx = Math.cos(el) * Math.sin(az), sz = Math.cos(el) * Math.cos(az);
  const tx = nz, tz = -nx; let dx = -sx, dz = -sz; const into = dx * nx + dz * nz, l = Math.hypot(dx, dz) || 1;
  const drop = w.y + w.h - w.floor, run = clamp(drop / Math.tan(clamp(el, 0.4, 0.7)), 2, 7);
  if (w.fake || into / l < 0.35) { dx = nx + tx * 0.25; dz = nz + tz * 0.25; }
  const h = Math.hypot(dx, dz);
  return new THREE.Vector3(dx / h * run, -drop, dz / h * run).normalize();
}

// Lays the shafts of a sunlit room along the direction its light now comes from.
function aimShafts(S, R, gain = 1) {
  const old = S.group.children.find(o => o.userData.shafts); if (!old || old.userData.aimed) return;
  const V = new Shafts(), L = R.lightDir;
  for (const sh of old.userData.shafts) {
    const s = { ...sh };
    if (S.windows.some(w => !w.fake && Math.hypot(w.x - (sh.o[0] + sh.a[0] / 2), w.z - (sh.o[2] + sh.a[2] / 2)) < 0.3)) {
      const k = Math.min(-sh.d[1] / L.y, 14); s.d = [-L.x * k, -L.y * k, -L.z * k]; s.col = sh.col.clone().multiplyScalar(gain);
    }
    V.list.push(s);
  }
  const m = V.build(R.q.look >= 3 ? 10 : 6); m.userData.aimed = true;
  S.group.remove(old); old.geometry.dispose(); old.material.dispose(); S.group.add(m);
}

function lamp(o) {
  const L = { dx: 0, dy: -1, dz: 0, cone: -2, edge: 0.5, spill: 0, soft: 0.35, tan: -1, skip: 0.3, ...o };
  L.peak = Math.max(L.r, L.g, L.b); return L;
}
const chromaOf = c => { const m = Math.max(c.r, c.g, c.b); return (m - Math.min(c.r, c.g, c.b)) / Math.max(m, 1e-3); };
const tame = (c, k) => { const l = lum(c); return c.clone().lerp(new THREE.Color(l, l, l), k); };

export function lightRoom(S, R, look) {
  const T = ROOM_TIERS[R.level]; if (!T || look.rig === false || !S.inside || !S.L.zones.length) return null;
  const M = R.mood || S.M, t0 = performance.now();
  let rooms = S.rooms.map(({ r }) => [r.x0, r.y, r.z0, r.x1, r.y + r.h, r.z1]);
  let lo, hi;
  if (rooms.length) {
    lo = [0, 1, 2].map(i => Math.min(...rooms.map(r => r[i]))); hi = [3, 4, 5].map(i => Math.max(...rooms.map(r => r[i])));
  } else {
    const Z = S.L.zones; lo = [Infinity, Infinity, Infinity]; hi = [-Infinity, -Infinity, -Infinity];
    for (const q of Z) { const px = Math.min(5, (q.x1 - q.x0) * 0.28), pz = Math.min(6, (q.z1 - q.z0) * 0.28); lo = [Math.min(lo[0], q.x0 - px), Math.min(lo[1], q.y0, q.y1), Math.min(lo[2], q.z0 - pz)]; hi = [Math.max(hi[0], q.x1 + px), Math.max(hi[1], Math.max(q.y0, q.y1) + (q.h || 3) * 1.3), Math.max(hi[2], q.z1 + pz)]; }
  }
  const size = hi.map((v, i) => v - lo[i]), volume = size[0] * size[1] * size[2];
  if (volume > 90000 || size.some(v => v <= 0.5)) return null;
  if (rooms.length > 8) rooms = [];
  const cell = Math.max(0.07, Math.cbrt(volume * 1.3 / T.vox)), pad = cell * 3;
  // offset the grid so that floors and walls do not sit on cell boundaries
  const glo = [lo[0] - pad - cell * 0.37, lo[1] - pad - cell * 0.41, lo[2] - pad - cell * 0.29], ghi = hi.map(v => v + pad);
  if (S.sunlit && look.sunAt) aimShafts(S, R, look.shaft ?? 1);
  const { soup, glows, views } = gather(S, glo, ghi);
  if (soup.n < 8) return null;
  const vox = new Voxels(glo, ghi, cell); vox.fill(soup);

  const roomAt = (x, z, m = 0.6) => S.rooms.find(({ r }) => x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m)?.r;
  const scale = clamp(Math.cbrt(volume) / 6, 1, 3);
  const srcs = S.k.lights.filter(s => s.real !== false), used = new Set();
  const panes = [], beams = [], lamps = [];
  const { up, dn } = domeMean(M);
  const between = w => { const nx = Math.sin(w.a), nz = Math.cos(w.a); return !w.fake && roomAt(w.x + nx * 0.8, w.z + nz * 0.8, 0) && roomAt(w.x - nx * 0.8, w.z - nz * 0.8, 0); };
  const wins = S.windows.filter(w => !between(w));
  const outside = wins.some(w => !w.fake) && !M.panels;

  // ---- windows
  let reveal = 0.15;
  for (const w of wins) {
    if (!w.fake && !outside) continue;
    let nx = Math.sin(w.a), nz = Math.cos(w.a); const room = roomAt(w.x, w.z, 1.2);
    if (!w.fake) { if (!room) continue; if ((room.cx - w.x) * nx + (room.cz - w.z) * nz < 0) { nx = -nx; nz = -nz; } }
    const cy = w.y + w.h / 2, area = w.w * w.h;
    // how far the glass sits behind the wall line
    const deep = room ? Math.max(0, Math.max(room.x0 - w.x, w.x - room.x1, room.z0 - w.z, w.z - room.z1)) : 0, inset = deep + 0.3;
    const vw = views.find(q => Math.abs((q.x - w.x) * nz - (q.z - w.z) * nx) < w.w / 2 && Math.abs(q.y - cy) < w.h / 2 && Math.abs((q.x - w.x) * nx + (q.z - w.z) * nz) < 2.5);
    if (vw) reveal = Math.max(reveal, deep - ((vw.x - w.x) * nx + (vw.z - w.z) * nz) + 0.15);
    let col, power = 0, src = null;
    for (const s of srcs) {
      if (used.has(s)) continue;
      const dx = s.x - w.x, dz = s.z - w.z, into = dx * nx + dz * nz, along = Math.abs(dx * nz - dz * nx);
      const mine = w.fake ? Math.abs(into - 1.2) < 0.15 && along < 0.15 && Math.abs(s.y - cy) < 0.15 : s.p === 8 && into > 0 && into < 3 && along < w.w / 2 + 0.5;
      if (mine) { src = s; used.add(s); power = (s.k ?? 1) * (s.p ?? 30); break; }
    }
    if (w.fake) {
      col = new THREE.Color(w.c ?? 0xffffff);
      let g = 0, a = 0;
      for (const q of glows) if (Math.abs((q.x - w.x) * nx + (q.z - w.z) * nz) < 0.1 && Math.abs((q.x - w.x) * nz - (q.z - w.z) * nx) < w.w / 2 && Math.abs(q.y - cy) < w.h / 2) { g += q.gain * q.area; a += q.area; }
      const gain = vw ? 0.45 + 0.3 * Math.min(vw.gain, 1.6) : a > 0 ? g / a : 0.7;
      const rad = gain * 2.2 * look.pane * (src ? 0.7 + 0.5 * Math.min(1.5, src.k) : 0.8);
      const c = tame(col, look.paneTame ?? 0.3 + 0.2 * clamp((chromaOf(col) - 0.6) / 0.3, 0, 1));
      panes.push({ x: w.x, y: cy, z: w.z, nx, nz, inset, hw: w.w / 2, hh: w.h / 2, r: c.r * rad, g: c.g * rad, b: c.b * rad });
      // the beam carries what the lamp in front of the pane used to give, lifted for dim colours
      const l = Math.max(lum(c), 0.02), E = 1.6 * (0.5 + 0.11 * power + (src ? 0 : 0.25)) * look.beam * clamp(Math.sqrt(4 / area), 0.6, 1.6) * (0.6 + 0.5 * Math.min(gain, 1.2));
      const sk = w.gain === undefined ? 1 : w.gain > 0 ? 0.5 + 0.5 * Math.min(w.gain, 1.6) : 0.35;
      // a modelled frame in a reveal casts its own bars
      beams.push({ w, nx, nz, cy, inset, c: c.clone().multiplyScalar(E * sk / Math.max(l, 0.12)), weight: (E * sk * Math.sqrt(area) + (src ? 1 : 0)) * (w.gain === 0 ? 0.2 : 1), bars: !vw && a > 0 && w.w > 1.1 });
    } else {
      const c = up.clone().lerp(new THREE.Color(M.hor), 0.4), k = look.sky * (M.env || 1);
      if (src) c.lerp(src.c.clone().multiplyScalar(lum(c) / Math.max(lum(src.c), 0.05)), 0.4);
      panes.push({ x: w.x, y: cy, z: w.z, nx, nz, inset, hw: w.w / 2, hh: w.h / 2, r: c.r * k, g: c.g * k, b: c.b * k, });
      if (S.sunlit && (look.portal ?? 1) > 0) {
        // the broad, soft light of the sky seen through the opening, so that daylight has a direction
        const sc = tame(c.clone().lerp(new THREE.Color(M.sun).multiplyScalar(lum(c) / Math.max(lum(new THREE.Color(M.sun)), 0.05)), 0.35), 0.1);
        const E = 1.1 * (look.portal ?? 1) * clamp(Math.sqrt(area / 4), 0.7, 1.5);
        const d = new THREE.Vector3(nx, -0.3, nz).normalize();
        beams.push({ w, nx, nz, cy, inset, d, soft: true, c: sc.multiplyScalar(E / Math.max(lum(sc), 0.05)), weight: 10 + area, bars: false });
      } else if (!S.sunlit) {
        const sc = tame(new THREE.Color(M.sun), 0.15 + 0.2 * clamp((chromaOf(new THREE.Color(M.sun)) - 0.6) / 0.3, 0, 1)), E = M.sunK * 0.9 * look.beam;
        beams.push({ w, nx, nz, cy, inset, c: sc.multiplyScalar(E), weight: 10, bars: true });
      }
    }
  }
  // shafts of light authored apart from any window land on the floor as well
  const tops = [];
  for (const o of S.group.children) for (const sh of o.userData.shafts || []) {
    const O = new THREE.Vector3(...sh.o), A = new THREE.Vector3(...sh.a), B = new THREE.Vector3(...sh.b), D = new THREE.Vector3(...sh.d), C = O.clone().addScaledVector(A, 0.5).addScaledVector(B, 0.5);
    if (S.windows.some(w => Math.hypot(w.x - C.x, w.z - C.z) < 0.3) || S.lampsAt.some(l => Math.hypot(l.x - C.x, l.z - C.z) < 0.1)) continue;
    const peak = Math.max(sh.col.r, sh.col.g, sh.col.b) || 1, c = tame(sh.col.clone().multiplyScalar(1 / peak), look.paneTame ?? 0.3), gain = clamp(peak / 0.03, 0.5, 2);
    if (Math.abs(A.y) < 0.1 && Math.abs(B.y) < 0.1) { if (!S.beams) tops.push({ C, D, c, r: Math.max(A.length(), B.length()) / 2, gain }); continue; }
    const [H, U] = Math.abs(B.y) > Math.abs(A.y) ? [A, B] : [B, A], w = H.length(), h = U.length();
    let nx = -H.z / w, nz = H.x / w; if (nx * D.x + nz * D.z < 0) { nx = -nx; nz = -nz; }
    const E = 1.5 * gain * look.beam;
    panes.push({ x: C.x, y: C.y, z: C.z, nx, nz, inset: 0.6, hw: w / 2, hh: h / 2, r: c.r * 0.5 * look.pane, g: c.g * 0.5 * look.pane, b: c.b * 0.5 * look.pane });
    beams.push({ w: { x: C.x, y: C.y - h / 2, z: C.z, w, h }, nx, nz, cy: C.y, inset: 0.8, d: D.normalize(), c: c.clone().multiplyScalar(E / Math.max(lum(c), 0.2)), weight: E * Math.sqrt(w * h), bars: sh.bars > 0 });
  }
  beams.sort((a, b) => b.weight - a.weight);
  const beamL = beams.slice(0, T.beams).map(B => {
    const d = B.d || fall(S, B.w, B.nx, B.nz), back = B.soft ? clamp(Math.max(B.w.w, B.w.h) * 0.8, 2, 5) : clamp(Math.max(B.w.w, B.w.h) * 2.2, 4, 14);
    const x = B.w.x - d.x * back, y = B.cy - d.y * back, z = B.w.z - d.z * back;
    // aim through the middle of the opening and cover its corners
    const F = d.clone(), Rt = new THREE.Vector3().crossVectors(F, new THREE.Vector3(0, 1, 0)).normalize(), Up = new THREE.Vector3().crossVectors(Rt, F);
    let tan = 0.1;
    for (const i of [-1, 1]) for (const j of [-1, 1]) {
      const v = new THREE.Vector3(B.w.x + B.nz * i * B.w.w / 2 - x, B.cy + j * B.w.h / 2 - y, B.w.z - B.nx * i * B.w.w / 2 - z), zz = v.dot(F);
      tan = Math.max(tan, Math.abs(v.dot(Rt)) / zz, Math.abs(v.dot(Up)) / zz);
    }
    const soft = back * (B.soft ? 1.6 : 1.2), k = (back + (B.soft ? 2 : 0)) ** 2 + soft * soft;
    return lamp({ x, y, z, r: B.c.r * k, g: B.c.g * k, b: B.c.b * k, range: back + 30, soft, dx: d.x, dy: d.y, dz: d.z, tan: Math.min(3, tan * (B.soft ? 2.2 : 1.15)), skip: 0, beam: true, weight: B.weight * 20,
      ap: { x: B.w.x, y: B.cy, z: B.w.z, nx: B.nx, nz: B.nz, inset: B.inset, hw: B.w.w / 2 * (B.soft ? 1.3 : 1), hh: B.w.h / 2 * (B.soft ? 1.5 : 1), blur: B.soft ? 0.5 : 0.025, bars: B.bars } });
  });

  // ---- lamps
  for (const s of srcs) {
    if (used.has(s)) continue;
    const k0 = s.k ?? 1, pow = (k0 > 0 ? k0 : 1) * (s.p ?? 30) * look.lamp * 1.6;
    // strongly coloured practicals are eased back so that skin and walls keep some of their own colour
    const hiC = Math.max(s.c.r, s.c.g, s.c.b), chroma = (hiC - Math.min(s.c.r, s.c.g, s.c.b)) / Math.max(hiC, 1e-3);
    const tm = look.tame ?? (s.c.r > 0.9 && s.c.g < 0.05 ? 0.1 : 0.12 + 0.3 * clamp((chroma - 0.6) / 0.35, 0, 1)), c = tame(s.c, tm), room = roomAt(s.x, s.z);
    const o = { x: s.x, y: s.y, z: s.z, src: s, k0, pow, live: true, tame: tm, sx: s.x, sy: s.y, sz: s.z, r: c.r * pow, g: c.g * pow, b: c.b * pow, range: s.r * 1.7, soft: 0.45, weight: (k0 > 0 ? pow : pow * 0.8) * Math.sqrt(s.r) };
    const fix = S.lampsAt.find(q => Math.abs(q.x - s.x) < 0.05 && Math.abs(q.z - s.z) < 0.05 && q.y - s.y > 0.2 && q.y - s.y < 0.6);
    const bulb = !fix && glows.some(q => Math.abs(q.x - s.x) < 0.08 && Math.abs(q.z - s.z) < 0.08 && Math.abs(q.y - s.y - 0.27) < 0.08);
    if (fix) Object.assign(o, { y: fix.y - (fix.w === fix.d && fix.w <= 0.6 && room && room.y + room.h - fix.y > 0.3 ? 0.12 : 0.25), cone: 0.05, edge: 0.8, spill: 0.08, soft: 0.8, skip: 0.3 });
    else if (bulb) Object.assign(o, { y: s.y + 0.2, cone: 0.15, edge: 0.65, spill: 0.16, soft: room && s.y - room.y < 2.2 ? 1.1 : 0.7, skip: 0.35 });
    else if (s.fl) Object.assign(o, { y: s.y + 0.35, soft: 1.3, skip: 0.7 });
    else {
      Object.assign(o, { soft: 0.6 * Math.min(scale, 2), skip: 0.45 });
      // a bare light hung near the ceiling stands for a fitting and throws downward
      if (room && room.y + room.h - s.y < 1.2 && s.y - room.y > 2) Object.assign(o, { cone: -0.1, edge: 0.8, spill: 0.15, soft: 0.8 });
    }
    if (room) { o.x = clamp(o.x, room.x0 + 0.25, room.x1 - 0.25); o.z = clamp(o.z, room.z0 + 0.25, room.z1 - 0.25); o.y = clamp(o.y, room.y + 0.3, room.y + room.h - 0.2); }
    if (look.each) { look.each(o, s); o.r = c.r * o.pow; o.g = c.g * o.pow; o.b = c.b * o.pow; }
    lamps.push(lamp(o));
  }
  const extra = [...(look.add || [])];
  for (const t of tops) {
    const len = t.D.length(), up = Math.max(4, t.r * 4), d = t.D.clone().normalize(), cone = Math.cos(Math.atan(t.r * 1.3 / up)), dist = up + len;
    extra.push([t.C.x - d.x * up, t.C.y - d.y * up, t.C.z - d.z * up, t.c, dist * dist * 1.6 * t.gain * look.beam, dist * 1.5, { to: t.C.clone().add(t.D).toArray(), cone, soft: 2, skip: up + 0.5 }]);
  }
  for (const [x, y, z, col, pow, range, q = {}] of extra) {
    const c = new THREE.Color(col), o = { x, y, z, r: c.r * pow, g: c.g * pow, b: c.b * pow, range, soft: q.soft ?? 1.5, weight: 1e6, skip: q.skip ?? 0.5, reach: q.skip ? q.skip : 0 };
    if (q.to) { const d = new THREE.Vector3(q.to[0] - x, q.to[1] - y, q.to[2] - z).normalize(), cone = q.cone ?? 0.8; Object.assign(o, { dx: d.x, dy: d.y, dz: d.z, cone, edge: (1 - cone) * 0.6, spill: 0, tan: Math.min(2.5, Math.sqrt(1 - cone * cone) / cone * 1.05) }); }
    lamps.push(lamp(o));
  }
  const all = [...lamps, ...beamL].sort((a, b) => b.weight - a.weight);
  const lit = all.slice(0, T.lamps), spare = all.slice(T.lamps).filter(L => L.k0 !== 0);
  for (const L of all) if (!L.beam) vox.clear(L.x, L.y, L.z, Math.max(cell * 1.5, Math.min(L.skip, 0.5)));

  // ---- trace
  let sun = null;
  if (S.sunlit) { const d = R.lightDir, c = R.sun.color, k = R.sun.intensity; sun = { x: d.x, y: d.y, z: d.z, r: c.r * k, g: c.g * k, b: c.b * k }; }
  const fc = new THREE.Color(look.tint || M.sun).lerp(new THREE.Color(M.sun), look.tint ? look.fillMix ?? 0.45 : 0); fc.multiplyScalar(look.fill / Math.max(lum(fc), 0.05));
  const spacing = Math.max(0.4, Math.cbrt(volume / T.probes));
  const skyC = outside && !panes.length ? [up.r * M.env, up.g * M.env, up.b * M.env] : outside ? [up.r * 0.3, up.g * 0.3, up.b * 0.3] : [fc.r, fc.g, fc.b];
  const vol = traceVolume({ vox, lo, hi, spacing, rays: T.rays, lamps: all.filter(L => L.k0 !== 0 && !(L.ap && L.ap.blur > 0.2)), spare, panes, sun, sky: skyC, ground: skyC.map(v => v * 0.4),
    fill: [fc.r, fc.g, fc.b], bounce: look.bounce, sat: look.sat, rooms, aoRange: 1.0 * Math.min(scale, 2.5), emit: look.emit ?? 0.25 });

  // bring every room to a common working level, so that exposure has little left to do
  let level = 1;
  {
    let sum = 0, n = 0; const smp = new Float32Array(13);
    for (const q of S.L.zones) for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
      const x = q.x0 + (q.x1 - q.x0) * (i + 0.5) / 6, z = q.z0 + (q.z1 - q.z0) * (j + 0.5) / 6, y = Math.min(q.y0, q.y1) + 1.2;
      if (vox.solid(x, y, z)) continue;
      vol.sample(x, y, z, smp); let e = (smp[0] * 0.2126 + smp[1] * 0.7152 + smp[2] * 0.0722) * Math.PI;
      for (const L of lit) {
        if (L.k0 === 0) continue; const f = lampAt(L, x, y, z); if (f <= 0) continue;
        const dx = L.x - x, dy = L.y - y, dz = L.z - z, d = Math.hypot(dx, dy, dz) || 1;
        if (vox.trace(x, y, z, dx / d, dy / d, dz / d, Math.max(0, reachOf(L, x, y, z, d))) < 0) e += f * (L.r * 0.2126 + L.g * 0.7152 + L.b * 0.0722) * 0.5;
      }
      sum += Math.log(e + 0.02); n++;
    }
    // in sunlit rooms the sun keeps its strength and only the fill around it is levelled
    if (n) level = S.sunlit ? clamp((look.target * (look.level ?? 11) / M.exp / Math.exp(sum / n)) ** 0.8, 0.8, 2.5) : clamp((look.target * (look.level ?? 22) / M.exp / Math.exp(sum / n)) ** 0.8, 0.4, 3);
    for (const L of lit) { L.r *= level; L.g *= level; L.b *= level; if (L.pow) L.pow *= level; }
    for (let i = 0; i < vol.sh.length; i++) vol.sh[i] *= level;
    vol.mean *= level; vol.avg = vol.avg.map(v => v * level);
  }
  Object.assign(RIG, { lamps: T.lamps, bodies: T.bodies, taps: T.taps, full: T.full, key: !!T.key });
  const outK = (M.env || 1) * 1.1;
  // people in the wider shot keep a little shape even in the dark parts of a room
  const bodyFill = (look.bodyFill ?? 0.04) * look.target / 0.1 / M.exp * 1.4;
  const knee = (look.knee ?? 1) * Math.max(look.target, 0.09) * 50 / M.exp;
  const rig = new Rig(R, { bodyFill, knee, reveal: Math.min(reveal, 1.8), vol, lamps: lit, soup, tile: T.tile, sun, sunIn: !!S.sunlit, look, outA: [up.r * outK, up.g * outK, up.b * outK], outB: [dn.r * outK + 0.05, dn.g * outK + 0.05, dn.b * outK + 0.05] });
  // one reflection probe per room
  const main = S.rooms.filter(q => !S.alcoves?.includes(q)).map(({ r }) => [r.x0, r.y, r.z0, r.x1, r.y + r.h, r.z1]);
  const spots = rooms.length && main.length ? main : [[...lo, ...hi]];
  rig.probes = spots.map(b => {
    const p = new THREE.Vector3((b[0] + b[3]) / 2, b[1] + Math.min(1.6, (b[4] - b[1]) * 0.5), (b[2] + b[5]) / 2);
    for (let i = 0; i < 12 && vox.solid(p.x, p.y, p.z); i++) p.y += 0.2;
    const s = vol.sample(p.x, p.y, p.z);
    return { p, box: b, mean: s[0] * 0.2126 + s[1] * 0.7152 + s[2] * 0.0722, rt: null };
  });
  rig.level = level; rig.keySize = T.key || 0; rig.ms = performance.now() - t0; rig.tris = soup.n;
  return rig;
}
