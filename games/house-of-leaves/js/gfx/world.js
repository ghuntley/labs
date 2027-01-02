// Turns a Level into chunked static geometry and a baked light field.
import { Mesh, WATER } from './mesh.js';
import { PROPS } from './props.js';
import { buildVast } from './vast.js';
import { buildLand, hasLand } from './terrain.js';
import { buildHouse, innerWindow, dressRoom, doorway } from './house.js';
import { buildCity, hasCity } from './city.js';
import { STYLES, BIOMES } from '../themes.js';
import { clamp } from '../util.js';
import { DIMS } from '../propdims.js';
import { dress, ageOf, landAge, albedoOf } from './dress.js';
import { BUILT } from './shell.js';

const CH = 16;
const setM = (m, d, o = {}) => m.set(d[0], d[1] || undefined, { gain: d[2] || 1, ...o });

// clear: {walls, floor} lists of {x, z, r} that dressing must leave alone.
export function buildWorld(R, L, env, clear = {}) {
  const V = buildVast(L, env, R.q);
  const done = new Set(), chunks = new Map(), far = new Mesh(4096), ground = new Mesh(2048);
  const hid = new Mesh(512); let cur = null;
  const shaped = !!R.q.surf, outB = L.rooms.find(r => r.out), outside = outB ? landAge(outB.biome) : 0.5;
  const mk = cap => (shaped ? new Mesh(cap).shaped(0.4, true) : new Mesh(cap));
  if (shaped) hid.shaped(0.3, true);
  const at = (x, z) => { if (cur) return cur; const k = Math.floor(x / CH) + ',' + Math.floor(z / CH); let m = chunks.get(k); if (!m) chunks.set(k, m = mk(2048)); return m; };
  // part: 0 wall, 1 floor, 2 ceiling, 3 wainscot, -1 anything else
  const aged = (m, r, part = -1) => { if (!m.shell) return m; const A = ageOf(r.style); m.built = BUILT; return m.age(A.wear, part >= 0 && !r.isDoor ? A.seams?.[part] : null); };
  const cellAt = (i, j) => (L.inside(i, j) ? L.cell[j * L.w + i] : -1);
  const roomC = (i, j) => { const c = cellAt(i, j); return c < 0 ? null : L.rooms[c]; };

  // floors darken toward the walls
  const solid = (i, j) => { const c = cellAt(i, j); return c < 0; };
  const shadeAt = (x, y, z) => { const i = Math.round(x), j = Math.round(z); let n = 0; if (solid(i - 1, j - 1)) n++; if (solid(i, j - 1)) n++; if (solid(i - 1, j)) n++; if (solid(i, j)) n++; return n ? 0.72 - n * 0.06 : 1; };
  // ---- floors and ceilings, merged into runs
  for (const r of L.rooms) {
    if (r.out || r.void || r.ramp || r.own) continue;
    const S = STYLES[r.style] || STYLES.ash; cur = r.hidden ? hid : null;
    for (let j = r.z0; j < r.z1; j++) {
      let i = r.x0;
      while (i < r.x1) {
        if (cellAt(i, j) !== r.i) { i++; continue; }
        let e = i; while (e < r.x1 && cellAt(e, j) === r.i && (e - i) < 8) e++;
        // extend downward while the same run repeats
        let f = j + 1; const same = jj => { for (let q = i; q < e; q++) if (cellAt(q, jj) !== r.i || done.has(jj * L.w + q)) return false; return true; };
        if (done.has(j * L.w + i)) { i = e; continue; }
        while (f < r.z1 && f - j < 8 && same(f)) f++;
        for (let jj = j; jj < f; jj++) for (let q = i; q < e; q++) done.add(jj * L.w + q);
        const m = at(i, j), w = e - i, d = f - j;
        aged(m, r, 1); setM(m, S.floor); m.aoFn = shadeAt; m.quad([i, r.y, f], [w, 0, 0], [0, 0, -d], w, d); m.aoFn = null;
        if (!r.open) { aged(m, r, 2); setM(m, S.ceil); m.quad([i, r.y + r.h, j], [w, 0, 0], [0, 0, d]); }
        i = e;
      }
    }
  }

  // ---- walls along cell edges
  // Does the wall turn away around an outer corner at this end?
  const turns = (x, z, dx, dz, nx, nz) => { const o = L.roomAt(x + dx * 0.5 - nx * 0.5, z + dz * 0.5 - nz * 0.5); return !!o && !o.out && !!L.roomAt(x + dx * 0.5 + nx * 0.5, z + dz * 0.5 + nz * 0.5); };
  const wallRun = (r, x0, z0, x1, z1, nx, nz, y0, y1, cap) => {
    cur = r.hidden ? hid : null;
    const S = STYLES[r.style] || STYLES.ash, m = at((x0 + x1) / 2, (z0 + z1) / 2), len = Math.hypot(x1 - x0, z1 - z0), h = y1 - y0;
    // orient so the face points along (nx,nz): e1 x up = n  => e1 = (nz, 0, -nx)
    let ax = x0, az = z0, bx = x1, bz = z1;
    if ((bx - ax) * nz - (bz - az) * nx < 0) { [ax, bx] = [bx, ax]; [az, bz] = [bz, az]; }
    const ex = bx - ax, ez = bz - az;
    aged(m, r, 0); setM(m, S.wall);
    const rows = [0, Math.min(0.5, h * 0.2), Math.min(1.4, h * 0.5), h - Math.min(0.6, h * 0.2), h], occ = [0.55, 0.9, 1, 1, cap ? 1 : 0.7];
    const segs = Math.max(1, Math.ceil(len / 3)), base = m.n;
    for (let q = 0; q < rows.length; q++) for (let s = 0; s <= segs; s++) { m.ao = occ[q] * (s === 0 || s === segs ? 0.85 : 1); m.v(ax + ex * s / segs, y0 + rows[q], az + ez * s / segs, nx, 0, nz); }
    m.ao = 1;
    if (m.shell) {
      const ux = ex / len, uz = ez / len, sides = (turns(ax, az, -ux, -uz, nx, nz) ? 1 : 0) | (turns(bx, bz, ux, uz, nx, nz) ? 2 : 0) | (cap ? 4 : 0);
      // doorways are cased, so only bare corners show their broken edge
      if (sides) {
        m.rim(base, len, h, sides, 1, segs, rows.length - 1, !S.trim && !L.house);
        if (cap) for (let q = 0; q < rows.length; q++) for (let s = 0; s <= segs; s++) m.sf[(base + q * (segs + 1) + s) * 5 + 2] = rows[q];
      }
    }
    for (let q = 0; q < rows.length - 1; q++) for (let s = 0; s < segs; s++) { const k = base + q * (segs + 1) + s; m.quadI(k, k + 1, k + segs + 2, k + segs + 1); }
    if (S.trim && !cap) {
      const strip = (ya, yb, t) => { const px = ax + nx * t, pz = az + nz * t, qx = bx, qz = bz; m.box(Math.min(px, qx), y0 + ya, Math.min(pz, qz), Math.max(px, qx), y0 + yb, Math.max(pz, qz), 4); };
      if (S.wains) { aged(m, r, 3); setM(m, S.wains); strip(0, 0.95, 0.015); aged(m, r); m.set(null, S.trim, { rough: 0.45 }); strip(0.95, 1.01, 0.04); }
      aged(m, r); m.set(null, S.trim, { rough: 0.45 }); strip(0, 0.14, 0.03); strip(h - 0.1, h, 0.05);
    }
  };
  const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const [dx, dz] of D4) {
    const outer = dx ? L.w : L.h, inner = dx ? L.h : L.w;
    for (let a = 0; a < outer; a++) {
      let run = null;
      const flush = () => { if (!run) return; const { r, b0, b1, y0, y1, cap } = run; const e = a + (dx + dz > 0 ? 1 : 0);
        if (dx) wallRun(r, e, b0, e, b1, -dx, 0, y0, y1, cap); else wallRun(r, b0, e, b1, e, 0, -dz, y0, y1, cap); run = null; };
      for (let b = 0; b <= inner; b++) {
        const i = dx ? a : b, j = dx ? b : a, r = b < inner ? roomC(i, j) : null;
        let y0 = 0, y1 = 0, cap = false, need = false;
        if (r && !r.out && !r.open && !r.own) {
          const o = roomC(i + dx, j + dz);
          if (o?.out && r.isDoor) { /* a way out of the house */ }
          else if (!o || o.out) { need = true; y0 = r.y; y1 = r.y + r.h; }
          else if (o.open || o.y + o.h > r.y + r.h) { /* the taller side draws the lintel */ }
          else if (o.y + o.h < r.y + r.h - 0.01) { need = true; y0 = o.y + o.h; y1 = r.y + r.h; cap = true; }
        }
        if (run && (!need || run.r !== r || run.y0 !== y0 || run.y1 !== y1 || b - run.b0 >= 12)) flush();
        if (need) { if (run) run.b1 = b + 1; else run = { r, b0: b, b1: b + 1, y0, y1, cap }; }
      }
    }
  }

  cur = null;
  // ---- windows, door frames
  const lightsIn = [], taken = [...(clear.walls || [])];
  for (const r of L.rooms) {
    const S = STYLES[r.style];
    for (const w of r.wins || []) innerWindow(aged(at(w.x, w.z), r), r, w, S, env, lightsIn);
    if (S && !r.out && !r.hidden) dressRoom(aged(at(r.cx, r.cz), r), L, r, S, taken);
    const passage = r.corr || (r.style === 'hallway' && Math.min(r.w, r.d) <= 4 && Math.max(r.w, r.d) >= 9);
    if (S?.fakedoors && !r.isDoor && passage) for (let k = 3; k < Math.max(r.w, r.d) - 2; k += 5) {
      const alongX = r.w > r.d; for (const s of [0, 1]) {
        const x = alongX ? r.x0 + k : s ? r.x1 : r.x0, z = alongX ? (s ? r.z1 : r.z0) : r.z0 + k, yaw = alongX ? (s ? Math.PI : 0) : (s ? -Math.PI / 2 : Math.PI / 2);
        const fx = Math.sin(yaw), fz = Math.cos(yaw);
        if ([-0.7, 0, 0.7].some(u => L.at(x - fx * 0.5 + fz * u, z - fz * 0.5 - fx * u) >= 0)) continue;
        if (L.props.some(p => !p.cover && p.y - r.y < 2.4 && Math.hypot(p.x - x, p.z - z) < (p.wallMounted ? 1.1 + (DIMS[p.name][3] - DIMS[p.name][0]) / 2 : 1.3))) continue;
        const m = aged(at(x, z), r); taken.push({ x, z, r: 0.7 }); m.at(x, r.y, z, yaw);
        m.set(null, S.trim || '#6e665a', { rough: 0.55, gain: S.trim ? 1 : 0.8 });
        m.box(-0.62, 0, 0, -0.5, 2.32, 0.07, 20); m.box(0.5, 0, 0, 0.62, 2.32, 0.07, 20); m.box(-0.62, 2.2, 0, 0.62, 2.34, 0.075, 16);
        m.at(-0.5, 0, 0.03); m.add(PROPS.door, r.style === 'hospital' ? '#8a9a96' : '#6a5a48'); m.pop(); m.pop();
      }
    }
  }
  for (const d of L.links) {
    if (d.room === undefined) continue;
    const r = L.rooms[d.room], S = STYLES[r.style]; if (!S || S.bare) continue;
    doorway(aged(at(d.x, d.z), r), L, d, r, S, STYLES);
  }

  const patch = mk(64);
  if (L.shell) { const hm = at((L.house.x0 + L.house.x1) / 2, (L.house.z0 + L.house.z1) / 2); if (shaped) { hm.age(0.4); patch.age(0.4); } buildHouse(hm, L, env, patch, R.q.detail || 0); }

  // ---- outdoor ground
  const outR = outB;
  if (shaped && outR) ground.shaped(outside * 0.6, true);
  let land = null;
  if (outR) {
    const B = BIOMES[outR.biome], E = 320, cx = L.w / 2, cz = L.h / 2;
    if (hasLand(outR.biome)) {
      land = buildLand(L, outR.biome, R.q, env);
      for (const p of L.patches || []) if (!p.soft) {
        setM(ground, p.mat); ground.quad([p.x0, 0.015, p.z1], [p.x1 - p.x0, 0, 0], [0, 0, p.z0 - p.z1]);
        if (p.mat[0] === 'paving') { ground.set(null, '#6a665e'); for (const x of [p.x0, p.x1]) ground.box(x - 0.06, -0.05, p.z0, x + 0.06, 0.05, p.z1); }
        if (p.mat[0] === 'asphalt') { ground.set(null, '#a89a60', { rough: 0.8 }); const zc = (p.z0 + p.z1) / 2; for (let x = p.x0; x < p.x1; x += 9) ground.quad([x, 0.025, zc + 0.06], [4, 0, 0], [0, 0, -0.12]); }
      }
    } else {
      const g = B.street ? (B.verge || B.walk) : B.ground;
      setM(ground, g);
      const x1 = L.waterX ? L.waterX : cx + E;
      const tile = (m, x0, z0, xa, za, y) => { for (let x = x0; x < xa; x += 40) for (let z = z0; z < za; z += 40) { const w = Math.min(40, xa - x), d = Math.min(40, za - z); m.quad([x, y, z + d], [w, 0, 0], [0, 0, -d]); } };
      tile(ground, cx - E, cz - E, x1, cz + E, -0.01);
      if (L.waterX) {
        setM(ground, g); ground.quad([x1, -0.01, cz + E], [0, 0, -2 * E], [0.5, -3, 0]);
        ground.set(WATER, '#16303a'); ground.grid(1, 1, (i, j) => [x1 + i * 600, -1.2, cz - 500 + j * 1000, 0, 1, 0, 0, 0]);
      }
    }
    if (L.street) {
      const S = L.street;
      if (!land) {
        setM(ground, B.walk); ground.quad([S.cx - S.half, 0.005, L.h + 60], [S.half * 2, 0, 0], [0, 0, -L.h - 120]);
        for (const c of S.cross) ground.quad([c.s > 0 ? S.cx : S.cx - S.half - 16, 0.006, c.z + 4], [S.half + 16, 0, 0], [0, 0, -8]);
      }
      if (S.road && !(land && B.ground[0] === 'dirt')) {
        const ext = land ? 400 : 60;
        setM(ground, B.ground); ground.quad([S.cx - S.road, 0.015, L.h + ext], [S.road * 2, 0, 0], [0, 0, -L.h - ext * 2], 1, Math.ceil((L.h + ext * 2) / 50));
        if (B.ground[0] === 'asphalt') {
          ground.set(null, '#b89a40', { rough: 0.7 }); for (let z = -ext + 20; z < L.h + ext - 20; z += 6) ground.quad([S.cx - 0.07, 0.025, z], [0.14, 0, 0], [0, 0, -3]);
          ground.set(null, '#9a9890', { rough: 0.7 }); for (const s of [-1, 1]) ground.quad([S.cx + s * (S.road - 0.4) - 0.06, 0.025, L.h + ext], [0.12, 0, 0], [0, 0, -L.h - ext * 2], 1, 20);
          if (!B.rural) { ground.set(null, '#8a8884'); for (const s of [-1, 1]) ground.box(S.cx + s * S.road - 0.1, 0, -60, S.cx + s * S.road + 0.1, 0.06, L.h + 60); }
        }
      }
    }
  }

  const city = L.street && hasCity(outR.biome) ? buildCity(L, outR.biome, R.q) : null;
  const dressed = dress(L, R.q, at, land, taken, clear.floor);
  // ---- props
  const cl = R.q.clutter, cover = new Map();
  let n = 0;
  for (const p of L.props) {
    const P = PROPS[p.name]; if (!P || p.soar) continue;
    if (p.stand) { const D = DIMS[p.name], k = Math.max(0.6, ((D[3] - D[0]) * p.s + 0.2) / 2.5), b = at(p.x, p.z); b.at(p.x - Math.sin(p.yaw) * 0.04, p.y + (D[4] * p.s - 1.3 * k) / 2, p.z - Math.cos(p.yaw) * 0.04, p.yaw, k); b.add(PROPS.displayboard); b.pop(); }
    if (p.cover) {
      // heavy undergrowth is thinned and drawn only nearby
      const keep = cl * (P.n > 200 ? (R.q.lite ? 0.3 : 0.55) : 1);
      if ((n++ * 0.618) % 1 > keep) continue;
      const k = Math.floor(p.x / 20) + ',' + Math.floor(p.z / 20); let c = cover.get(k); if (!c) cover.set(k, c = new Mesh(1024));
      c.at(p.x, p.y, p.z, p.yaw, p.s); c.add(P, p.tint); c.pop(); continue;
    }
    let y = p.y;
    if (city && p.far && !p.placed) continue;
    if (land) {
      if (p.backdrop && land.far) continue;
      if (p.far) { if (L.waterX && p.x > land.shore(p.z) - 3) continue; y = land.height(p.x, p.z) - 0.3; }
    }
    const m = p.backdrop || p.aloft || (p.far && R.q.lite) ? far : at(p.x, p.z);
    if (p.hang) { m.set(null, '#2a2622', { metal: 0.6, rough: 0.5 }); m.box(p.x - 0.015, y - 0.1, p.z - 0.015, p.x + 0.015, y + p.hang, p.z + 0.015, 12); }
    const dimWin = (env.daylight || 0) > 0.5 && /^(block|tower|motel|farmhouse|institute|cabin)/.test(p.name);
    if (m.shell) { const r = L.roomAt(p.x, p.z); m.built = 0; m.age(r && !r.out ? ageOf(r.style).wear : outside); }
    m.at(p.x, y, p.z, p.yaw, p.s); m.add(P, p.tint, p.emis !== undefined ? { emis: p.emis } : dimWin ? { unlit: true } : undefined); m.pop();
  }
  const out = [];
  for (const m of chunks.values()) if (m.n) out.push({ g: R.mesh(m) });
  for (const m of cover.values()) out.push({ g: R.mesh(m), o: { noShadow: true, far: R.q.lite ? 32 : 60 } });
  for (const m of dressed.bits) if (m.n) out.push({ g: R.mesh(m), o: { noShadow: true, far: R.q.lite ? 25 : 45 } });
  for (const m of dressed.decals) if (m.n) out.push({ g: R.mesh(m), o: { decal: m.pass, far: 45 } });
  for (const v of V.meshes) if (v.m.n) out.push({ g: R.mesh(v.m), o: v.o });
  for (const v of city || []) if (v.m.n) out.push({ g: R.mesh(v.m), o: v.o });
  if (land) for (const v of land.meshes) if (v.m.n) out.push({ g: R.mesh(v.m), o: v.o });
  out.decals = dressed.count;
  const inner = L.rooms.filter(r => !r.out && !r.isDoor); out.worn = inner.length && !outR ? inner.reduce((s, r) => s + ageOf(r.style).wear, 0) / inner.length : outside;
  if (outR) out.groundCol = albedoOf(BIOMES[outR.biome].ground).map(v => Math.min(0.6, v * (outR.biome === 'winter' ? 3 : 1.3)));
  out.vast = V; V.meshes = null; out.windows = lightsIn; out.land = land && { height: land.height };
  // soft shade pooled beneath furniture
  out.contacts = [];
  for (const p of L.props) {
    if (p.far || p.cover || p.wallMounted) continue;
    const D = DIMS[p.name], r = L.roomAt(p.x, p.z); if (!D || !r || r.out || r.ramp || p.y - r.y > 0.1 || D[4] * p.s < 0.3 || D[1] * p.s > 0.3) continue;
    const w = (D[3] - D[0]) * p.s / 2, d = (D[5] - D[2]) * p.s / 2; if (w < 0.15 || w > 5) continue;
    const cx = (D[0] + D[3]) / 2 * p.s, cz = (D[2] + D[5]) / 2 * p.s, c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    out.contacts.push({ x: p.x + cx * c + cz * s, y: p.y + 0.02, z: p.z - cx * s + cz * c, w: w * 1.25 + 0.15, d: d * 1.25 + 0.15, rot: -p.yaw });
  }
  if (hid.n) out.push({ g: R.mesh(hid), hidden: true });
  if (patch.n) out.push({ g: R.mesh(patch), outside: true });
  if (far.n) out.push({ g: R.mesh(far), o: { noShadow: true } });
  if (ground.n) out.push({ g: R.mesh(ground), o: { noShadow: true } });
  return out;
}

// ---- baked top-down light
// A hidden hallway runs out under the yard. Seen from outside its ground is lit like the yard;
// `within` bakes the field used indoors, where walls of its own keep the sky out.
export function bakeField(L, env, res = 0.5, within = false) {
  const pad = 8, cell = Math.max(res, Math.max(L.w, L.h) / 400), W = Math.ceil((L.w + pad * 2) / cell), H = Math.ceil((L.h + pad * 2) / cell), N = W * H;
  const acc = new Float32Array(N * 3), dir = new Float32Array(N * 4), sky = new Float32Array(N), occ = new Uint8Array(N);
  const outdoor = L.rooms.some(r => r.out);
  const Hs = L.house, hid = outdoor ? L.rooms.filter(r => r.hidden) : [];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = (i + 0.5) * cell - pad, z = (j + 0.5) * cell - pad, r = L.roomAt(x, z), k = j * W + i;
    const inHouse = (Hs && x > Hs.x0 + 0.5 && x < Hs.x1 - 0.5 && z > Hs.z0 + 0.5 && z < Hs.z1 - 0.5) || (within && hid.some(q => x > q.x0 - 1 && x < q.x1 + 1 && z > q.z0 - 1 && z < q.z1 + 1));
    if (outdoor) sky[k] = inHouse ? 0 : r && r.hidden ? 1 : r && r.style === 'ash' ? 0 : 1;
    if (!r && (!outdoor || inHouse)) occ[k] = 1;
    if (r && r.open) occ[k] = 0;
  }
  if (L.spiral || L.void || L.rooms.some(r => r.open)) for (let k = 0; k < N; k++) { const x = (k % W + 0.5) * cell - pad, z = (((k / W) | 0) + 0.5) * cell - pad; let near = false; for (const r of L.rooms) if (!r.open && x > r.x0 - 1.5 && x < r.x1 + 1.5 && z > r.z0 - 1.5 && z < r.z1 + 1.5) { near = true; break; } if (!near) occ[k] = 0; }
  const lights = L.lights.filter(l => !l.night || env.night || env.dusk);
  // daylight spilling through windows
  if ((env.daylight || 0) > 0.1) for (const r of L.rooms) for (const w of r.wins || []) if (w.kind !== 'boarded') lights.push({ x: w.x - w.nx * 1.2, y: r.y + 1.8, z: w.z - w.nz * 1.2, col: env.winCol || [0.7, 0.8, 1], r: 7, k: 0.9 * env.daylight });
  for (const l of lights) {
    const ci = (l.x + pad) / cell, cj = (l.z + pad) / cell, rc = l.r / cell, fy = L.floor(l.x, l.z);
    for (let j = Math.max(0, Math.floor(cj - rc)); j < Math.min(H, cj + rc); j++) for (let i = Math.max(0, Math.floor(ci - rc)); i < Math.min(W, ci + rc); i++) {
      const dx = ci - i - 0.5, dz = cj - j - 0.5, d = Math.hypot(dx, dz) * cell; if (d >= l.r) continue;
      const k = j * W + i;
      // march toward the light; walls stop it
      const steps = Math.ceil(d / (cell * 0.9)); let vis = 1;
      for (let s = 1; s < steps; s++) { const q = Math.floor(cj - dz * (1 - s / steps)) * W + Math.floor(ci - dx * (1 - s / steps)); if (occ[q] && !(occ[k] && s < 3)) { vis = 0; break; } }
      if (!vis) continue;
      const hy = Math.max(0.5, l.y - fy - 1), d3 = d * d + hy * hy, w = 1 - (d / l.r) ** 4, e = l.k * w * w * 1.5 / (1 + d3 * 0.4);
      acc[k * 3] += l.col[0] * e; acc[k * 3 + 1] += l.col[1] * e; acc[k * 3 + 2] += l.col[2] * e;
      const inv = 1 / (d / cell || 1); dir[k * 4] += dx * inv * e; dir[k * 4 + 1] += dz * inv * e; dir[k * 4 + 2] += Math.max(0, l.y - fy) * e; dir[k * 4 + 3] += e;
    }
  }
  // soften
  const blur = (src, ch) => { const t = new Float32Array(src.length); for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) for (let c = 0; c < ch; c++) { const k = (j * W + i) * ch + c; t[k] = (src[k] * 4 + src[k - ch] + src[k + ch] + src[k - W * ch] + src[k + W * ch]) / 8; } for (let i = 0; i < W; i++) for (let c = 0; c < ch; c++) { t[i * ch + c] = src[i * ch + c]; t[((H - 1) * W + i) * ch + c] = src[((H - 1) * W + i) * ch + c]; } for (let j = 0; j < H; j++) for (let c = 0; c < ch; c++) { t[j * W * ch + c] = src[j * W * ch + c]; t[(j * W + W - 1) * ch + c] = src[(j * W + W - 1) * ch + c]; } return t; };
  const A = blur(acc, 3), S = blur(sky, 1), gain = 6;
  const a = new Uint8Array(N * 4), b = new Uint8Array(N * 4), c = new Uint8Array(N * 4);
  const C = bounceField(L, env, A, sky, occ, W, H, cell, pad);
  for (let k = 0; k < N; k++) { for (let q = 0; q < 3; q++) c[k * 4 + q] = Math.min(255, Math.sqrt(C[k * 3 + q] / gain) * 255); c[k * 4 + 3] = 255; }
  for (let k = 0; k < N; k++) {
    for (let c = 0; c < 3; c++) a[k * 4 + c] = Math.min(255, Math.sqrt(A[k * 3 + c] / gain) * 255);
    a[k * 4 + 3] = S[k] * 255;
    const e = dir[k * 4 + 3] || 1;
    b[k * 4] = (dir[k * 4] / e * 0.5 + 0.5) * 255; b[k * 4 + 1] = (dir[k * 4 + 1] / e * 0.5 + 0.5) * 255; b[k * 4 + 2] = clamp(dir[k * 4 + 2] / e / 8, 0, 1) * 255; b[k * 4 + 3] = occ[k] * 255;
  }
  return { w: W, h: H, cell, x: -pad, z: -pad, a, b, c, gain,
    sample(x, z) { const i = clamp(((x + pad) / cell) | 0, 0, W - 1), j = clamp(((z + pad) / cell) | 0, 0, H - 1), k = (j * W + i) * 3; return (A[k] + A[k + 1] + A[k + 2]) / 3; } };
}

// Light after it has struck the floor and walls: tinted by what it hit and carried
// around corners into places the lamps themselves cannot reach.
function bounceField(L, env, A, sky, occ, W, H, cell, pad) {
  const f = Math.max(1, Math.round(1 / cell)), w = Math.ceil(W / f), h = Math.ceil(H / f), n = w * h, step = cell * f;
  const tintOf = r => {
    if (!r) return [0.2, 0.2, 0.2];
    if (r.out) return albedoOf(BIOMES[r.biome]?.ground);
    const S = STYLES[r.style] || STYLES.ash, a = albedoOf(S.floor), b = albedoOf(S.wall);
    return a.map((v, i) => v * 0.55 + b[i] * 0.45);
  };
  // keep the hue of each surface but hold its strength in a useful range
  const tints = L.rooms.map(r => { const t = tintOf(r), l = (t[0] + t[1] + t[2]) / 3 || 0.01, g = clamp(0.12 + l * 0.9, 0.14, 0.42) / l; return t.map(v => Math.min(0.7, (l + (v - l) * 0.8) * g)); });
  let src = new Float32Array(n * 3), open = new Uint8Array(n);
  const sun = env.sunCol && env.sky ? env.sunCol.map(v => v * Math.max(0, env.sunDir[1]) * 0.35) : [0, 0, 0];
  const refl = new Float32Array(n * 3), sunny = new Float32Array(n);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = j * w + i; let cnt = 0, s0 = 0, s1 = 0, s2 = 0, sk = 0;
    for (let y = 0; y < f; y++) for (let x = 0; x < f; x++) { const I = i * f + x, J = j * f + y; if (I >= W || J >= H) continue; const q = J * W + I; if (occ[q]) continue; cnt++; s0 += A[q * 3]; s1 += A[q * 3 + 1]; s2 += A[q * 3 + 2]; sk += sky[q]; }
    if (!cnt) continue; open[k] = 1;
    const r = L.roomAt((i + 0.5) * step - pad, (j + 0.5) * step - pad), t = r ? tints[r.i] : [0.2, 0.2, 0.2];
    const e = [s0 / cnt + sun[0] * sk / cnt, s1 / cnt + sun[1] * sk / cnt, s2 / cnt + sun[2] * sk / cnt];
    for (let q = 0; q < 3; q++) { refl[k * 3 + q] = t[q]; src[k * 3 + q] = e[q] * t[q]; }
    sunny[k] = sk / cnt;
  }
  // spread through open space, losing some at every step; a second, fainter bounce rides along
  const out = new Float32Array(n * 3), passes = 10, keep = 0.8, norm = (1 - keep) / (1 - keep ** passes);
  let cur = src, nxt = new Float32Array(n * 3);
  for (let p = 0; p < passes; p++) {
    for (let k = 0; k < n * 3; k++) out[k] += cur[k] * norm;
    const hop = p < 4 ? 1 : 2; // longer strides later on carry it further down passages
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const k = j * w + i; if (!open[k]) continue;
      const L1 = i > 0 && open[k - 1], R1 = i < w - 1 && open[k + 1], U1 = j > 0 && open[k - w], D1 = j < h - 1 && open[k + w];
      const a = L1 ? (hop > 1 && i > 1 && open[k - 2] ? k - 2 : k - 1) : -1, b = R1 ? (hop > 1 && i < w - 2 && open[k + 2] ? k + 2 : k + 1) : -1;
      const c = U1 ? (hop > 1 && j > 1 && open[k - 2 * w] ? k - 2 * w : k - w) : -1, d = D1 ? (hop > 1 && j < h - 2 && open[k + 2 * w] ? k + 2 * w : k + w) : -1;
      const m = 1 + (a >= 0) + (b >= 0) + (c >= 0) + (d >= 0);
      for (let q = 0; q < 3; q++) {
        const o = k * 3 + q; let s = cur[o];
        if (a >= 0) s += cur[a * 3 + q]; if (b >= 0) s += cur[b * 3 + q]; if (c >= 0) s += cur[c * 3 + q]; if (d >= 0) s += cur[d * 3 + q];
        nxt[o] = s / m * keep * (0.94 + refl[o] * 0.2);
      }
    }
    [cur, nxt] = [nxt, cur];
  }
  // back to the fine grid, bleeding a little into the walls so that their faces pick it up
  const C = new Float32Array(W * H * 3), g = 0.9; // under open sky the shader returns sunlight off the ground itself
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = (i + 0.5) / f - 0.5, y = (j + 0.5) / f - 0.5, i0 = Math.floor(x), j0 = Math.floor(y), u = x - i0, v = y - j0; let m = 0, r = 0, gg = 0, b = 0;
    for (let d = 0; d < 4; d++) { const I = clamp(i0 + (d & 1), 0, w - 1), J = clamp(j0 + (d >> 1), 0, h - 1), k = J * w + I; if (!open[k]) continue; const wt = ((d & 1) ? u : 1 - u) * ((d >> 1) ? v : 1 - v) + 1e-3, s = wt * (1 - 0.8 * sunny[k]); m += wt; r += out[k * 3] * s; gg += out[k * 3 + 1] * s; b += out[k * 3 + 2] * s; }
    if (m > 0) { const o = (j * W + i) * 3; C[o] = r / m * g; C[o + 1] = gg / m * g; C[o + 2] = b / m * g; }
  }
  return C;
}
