// Builds each set from its layout: masonry, dressing, practical lights and the shared surface shader.
import * as THREE from './three.js';
import { Geo } from './geo.js';
import { keepAlpha } from './atmos.js';
import { shared } from './model.js';
import { PropBatch, PROPS, makeProp, pbr, panel } from './props.js';
import { loadEnv, LQ } from './light.js';
import { tex, loadSurf, surf, carves } from './surface.js';
export { dropMats } from './surface.js';
import { buildStreet } from './street.js';
import { buildShell, noise2 } from './arch.js';
import { dress } from './sets.js';
import { Decals } from './decals.js';
import { inside, groundY } from '../core/layout.js';
import { rng, clamp, TAU } from '../core/util.js';

export async function loadWorldTex(names) {
  await Promise.all([loadSurf(names.filter(n => !n.startsWith('env:'))), ...names.filter(n => n.startsWith('env:')).map(n => loadEnv(n.slice(4)).catch(() => {}))]);
}
export const setNoise = t => { tex.noise = t; };

// ------------------------------------------------------------------ set dressing
// floor, wall, ceil, trim: [texture, metres per tile, tint, gloss?]
const D1 = { floor: ['cobble', 3.2, [1, 0.95, 0.9]], wall: ['blocks', 3.4, [1, 0.95, 0.9]], ceil: ['blocks', 4, [0.7, 0.66, 0.62]], trim: ['blocks', 2, [0.75, 0.72, 0.7]],
  amb: [0.045, 0.052, 0.07], fog: [0.028, 0.03, 0.036], fogD: 0.035, light: [1, 0.55, 0.22], lamp: 'sconce', lichen: [0.25, 0.6, 0.3], wet: 0.5, exp: 1.3, key: [0.5, 0.42, 0.36], rim: [0.9, 0.55, 0.3], style: 'dungeon', arch: 'stone', grime: 0.5,
  clutter: ['cask', 'crate', 'bones', 'rubble', 'sacks', 'urns', 'caskstack', 'weaponrack', 'planks', 'bucket'], litter: ['debris', 'debris', 'grate', 'bones'], walls: ['banner', 'shackles', 'banner'], hang: ['chain', 'hangcage', 'roots'] };
const D2 = { ...D1, floor: ['concrete', 6, [1.0, 1.0, 1.0]], wall: ['cinder', 2.2, [0.9, 0.9, 0.92]], ceil: ['concrete', 4, [0.55, 0.55, 0.55]], trim: ['concrete', 2, [0.7, 0.7, 0.72]], arch: 'concrete',
  amb: [0.06, 0.058, 0.065], fog: [0.04, 0.032, 0.028], light: [1, 0.78, 0.55], lamp: 'cage', lichen: [1.0, 0.45, 0.1], wet: 0.3, rim: [1, 0.6, 0.3], exp: 1.05, haze: 0.03, mist: 0.05,
  clutter: ['boxes', 'pallet', 'oildrum', 'cone', 'mopbucket', 'bags', 'crate', 'rubble'], litter: ['debris', 'litter', 'grate'], walls: ['fusebox', 'vent', 'vent'], hang: [] };
const ROOM = { amb: [0.14, 0.13, 0.13], fog: [0.05, 0.045, 0.04], fogD: 0.012, light: [1, 0.85, 0.65], lamp: 'lamp', lichen: null, wet: 0, exp: 1.1, key: [0.45, 0.42, 0.4], rim: [0.6, 0.55, 0.5], style: 'room', arch: 'room', clutter: [], ceil: ['ceilgrid', 2.4, [0.8, 0.8, 0.8]] };
export const SETS = {
  hall: D1,
  tunnel: { ...D1, wall: ['brick', 3, [1.1, 1.05, 1]], ceil: ['brick', 3.4, [0.8, 0.78, 0.75]], floor: ['flags', 4, [0.85, 0.9, 1.0]], wet: 0.7, ceilLich: true },
  floor2: D2,
  kennel: { ...D2, wall: ['brick', 3, [1.2, 1, 1]], floor: ['concrete', 4, [0.8, 0.75, 0.72]], light: [1, 0.35, 0.3], lichen: [0.9, 0.15, 0.1], clutter: ['bones', 'cage', 'speaker', 'cask', 'trough'], litter: ['bones', 'debris'], walls: ['shackles'], hang: ['chain'] },
  ruins2: { ...D2, wall: ['cinder', 2.2, [0.45, 0.4, 0.38]], floor: ['ash', 4, [1, 0.95, 0.9]], pattern: 'embers', light: [1, 0.4, 0.12], lamp: 'fire', fog: [0.08, 0.03, 0.01], fogD: 0.05, clutter: ['rubble', 'charred', 'bones', 'boulder'], litter: ['debris'], walls: [], hang: ['chain'], rim: [1.2, 0.5, 0.2], wet: 0, haze: 0.07, mist: 0.2, grime: 1 },
  stairs: { ...D1, wall: ['cave', 6, [0.8, 0.85, 1]], floor: ['grate', 2, [0.9, 0.9, 1]], trim: ['blocks', 2, [0.6, 0.62, 0.7]], amb: [0.05, 0.06, 0.1], fog: [0.03, 0.035, 0.06], fogD: 0.02, light: [1, 0.7, 0.4], lichen: [0.3, 0.5, 1], style: 'stairs', clutter: [], haze: 0.03, mist: 0 },
  street: { floor: ['asphalt', 4, [0.8, 0.85, 1]], wall: ['citybrick', 3, [0.9, 0.9, 1]], ceil: ['snow', 4, [0.62, 0.66, 0.75]], trim: ['concrete', 2, [0.6, 0.6, 0.65]], amb: [0.06, 0.075, 0.13], fog: [0.05, 0.065, 0.1], fogD: 0.014, light: [1, 0.7, 0.4], lamp: 'street', wet: 0.6, gloss: 0.25, pattern: 'road', haze: 0.04, mist: 0, exp: 1.35, key: [0.4, 0.45, 0.6], rim: [0.5, 0.65, 1], style: 'street', clutter: [], sky: true },
  guild: { ...ROOM, floor: ['planks', 2.5, [1, 0.9, 0.8], 0.15], wall: ['blocks', 2.6, [0.95, 0.9, 0.85]], ceil: ['wood', 2.5, [0.8, 0.7, 0.6]], trim: ['wood', 1.5, [0.7, 0.6, 0.5]], wainscot: ['panel', 1.6, [1.1, 1, 0.9]], beams: true, light: [1, 0.62, 0.3], amb: [0.11, 0.095, 0.09], lamp: 'sconce', exp: 1.3, haze: 0.035, refl: 0.6 },
  fastfood: { ...ROOM, floor: ['tiles', 2.4, [1, 1, 1.05], 0.35], wall: ['walltile', 2, [1, 1, 1]], trim: ['plaster', 2, [0.12, 0.3, 0.8]], band: { y: 0.9, y2: 1.15, col: [0.1, 0.25, 0.75], col2: [0.9, 0.9, 0.95] }, rail: false, amb: [0.24, 0.24, 0.26], light: [1, 0.95, 0.88], lamp: 'strip', exp: 0.95, refl: 0.7 },
  chicken: { ...ROOM, floor: ['lino', 2.4, [0.7, 0.62, 0.55], 0.2], wall: ['plaster', 3, [0.85, 0.65, 0.4]], ceil: ['ceilgrid', 2.4, [0.7, 0.62, 0.5]], trim: ['wood', 1.5, [0.8, 0.5, 0.3]], wainscot: ['walltile', 1.6, [0.8, 0.3, 0.2]], grime: 0.8, amb: [0.18, 0.15, 0.12], light: [1, 0.8, 0.55], lamp: 'strip', refl: 0.5 },
  reststop: { ...ROOM, floor: ['lino', 2.6, [0.7, 0.75, 0.7], 0.25], wall: ['plaster', 3, [0.7, 0.72, 0.65]], ceil: ['ceilgrid', 2.4, [0.6, 0.6, 0.58]], trim: ['wood', 1.5, [0.6, 0.6, 0.55]], band: { y: 1.2, y2: 1.3, col: [0.25, 0.4, 0.33], col2: [0.15, 0.2, 0.18] }, rail: false, grime: 0.7, amb: [0.13, 0.16, 0.15], light: [0.8, 1, 0.9], lamp: 'strip', refl: 0.6 },
  kitchen: { ...ROOM, floor: ['tiles', 2, [0.75, 0.6, 0.55], 0.3], wall: ['walltile', 1.6, [0.85, 0.9, 0.9]], ceil: ['concrete', 3, [0.6, 0.6, 0.6]], trim: ['plate', 1.5, [0.8, 0.8, 0.85]], rail: false, grime: 0.5, amb: [0.16, 0.18, 0.2], light: [0.85, 0.95, 1], lamp: 'strip', refl: 0.7 },
  greenroom: { ...ROOM, floor: ['carpet', 2, [0.28, 0.36, 0.75]], wall: ['panel', 2.6, [1.0, 1.05, 1.2]], ceil: ['plaster', 3, [0.8, 0.8, 0.85]], trim: ['marble', 1.5, [1, 0.8, 0.45]], amb: [0.16, 0.16, 0.22], light: [1, 0.85, 0.7] },
  trailer: { ...ROOM, floor: ['plate', 1.5, [0.6, 0.6, 0.65], 0.2], wall: ['corrugated', 2, [0.6, 0.62, 0.66]], ceil: ['plaster', 2, [0.4, 0.4, 0.42]], trim: ['plate', 1, [0.5, 0.5, 0.5]], rail: false, amb: [0.13, 0.15, 0.2], light: [0.7, 0.85, 1], lamp: 'strip', refl: 0.5 },
  studio: { ...ROOM, arch: 'studio', floor: ['marble', 4, [0.12, 0.12, 0.16], 0.8], wall: ['plaster', 3, [0.08, 0.08, 0.14]], ceil: ['rubber', 3, [0.3, 0.3, 0.3]], trim: ['marble', 2, [0.3, 0.3, 0.4]], amb: [0.12, 0.12, 0.22], fog: [0.03, 0.03, 0.08], fogD: 0.015, light: [0.8, 0.75, 1], style: 'studio', wet: 0, refl: 1, haze: 0.03, rim: [0.7, 0.6, 1.3] },
  deathwatch: { ...ROOM, arch: 'studio', floor: ['plate', 3, [0.4, 0.35, 0.35], 0.5], wall: ['rust', 3, [0.5, 0.4, 0.4]], ceil: ['rubber', 3, [0.3, 0.3, 0.3]], trim: ['rust', 2, [0.8, 0.3, 0.3]], amb: [0.18, 0.09, 0.09], fog: [0.1, 0.02, 0.02], fogD: 0.02, light: [1, 0.45, 0.4], style: 'studio', wet: 0.5, refl: 1, haze: 0.04, rim: [1.3, 0.3, 0.3] },
  hoard: { ...D1, arch: 'cave', dome: 4, wall: ['cave', 7, [0.75, 0.68, 0.6]], floor: ['debris', 5, [1.1, 1.0, 0.95]], fog: [0.07, 0.035, 0.02], fogD: 0.03, light: [1, 0.42, 0.16], lamp: 'fire', amb: [0.08, 0.065, 0.06], style: 'arena', wet: 0.1, lichen: null, haze: 0.045, mist: 0.08, rim: [1.1, 0.5, 0.25] },
  workshop: { ...D1, wall: ['brick', 3.5, [1.1, 1, 0.95]], ceil: ['brick', 4, [0.8, 0.75, 0.7]], floor: ['flags', 3.6, [0.9, 0.85, 0.8]], amb: [0.085, 0.07, 0.06], fog: [0.06, 0.04, 0.03], fogD: 0.025, lamp: 'brazier', style: 'hall', haze: 0.05 },
  ruins: { ...D1, wall: ['brick', 3.5, [0.5, 0.45, 0.42]], ceil: ['brick', 4, [0.35, 0.32, 0.3]], floor: ['flags', 4.5, [0.55, 0.52, 0.5]], amb: [0.07, 0.05, 0.05], fog: [0.08, 0.035, 0.015], fogD: 0.035, light: [1, 0.42, 0.12], lamp: 'fire', style: 'hall', wet: 1, gloss: 0.5, lichen: null, grime: 1, rim: [1.2, 0.5, 0.2], haze: 0.06, mist: 0.2 },
  camp: { ...D1, floor: ['flags', 3.6, [0.95, 0.92, 0.9]], amb: [0.075, 0.078, 0.1], fogD: 0.025, lamp: 'brazier', style: 'hall', wet: 0.25 },
  gym: { ...ROOM, arch: 'shed', bay: 6.8, floor: ['parquet', 3, [0.6, 0.55, 0.5], 0.45], pattern: 'court', wall: ['cinder', 2.6, [0.7, 0.7, 0.75]], band: { y: 2.6, y2: 3.1, col: [0.12, 0.14, 0.2], col2: [0.9, 0.3, 0.05] }, grime: 0.3, ceil: ['corrugated', 4, [0.35, 0.35, 0.38]], trim: ['plaster', 2, [0.16, 0.17, 0.2]], amb: [0.13, 0.14, 0.17], fog: [0.04, 0.045, 0.06], fogD: 0.015, light: [1, 0.95, 0.88], lamp: 'strip', style: 'arena', rim: [0.6, 0.8, 1.2], refl: 0.9, haze: 0.03 },
  rave: { ...D1, arch: 'dome', dome: 12, floor: ['marble', 5, [0.25, 0.22, 0.32], 0.7], pattern: 'rave', wall: ['blocks', 5, [0.6, 0.5, 0.8]], ceil: ['blocks', 6, [0.4, 0.3, 0.55]], trim: ['blocks', 3, [0.5, 0.45, 0.6]], amb: [0.09, 0.06, 0.14], fog: [0.07, 0.02, 0.1], fogD: 0.018, light: [1, 0.3, 0.8], lamp: 'rave', lichen: null, style: 'arena', wet: 0, refl: 1, rim: [1.2, 0.4, 1.2], haze: 0.05, mist: 0.12 },
  shelter: { ...ROOM, arch: 'concrete', bay: 8, floor: ['concrete', 4, [0.8, 0.8, 0.8], 0.2], pattern: 'lanes', wall: ['bunker', 4, [0.85, 0.88, 0.9]], band: { y: 1.4, y2: 1.6, col: [0.2, 0.3, 0.5], col2: [0.8, 0.8, 0.8] }, grime: 0.4, ceil: ['bunker', 4, [0.5, 0.5, 0.5]], trim: ['concrete', 2, [0.6, 0.6, 0.65]], amb: [0.13, 0.14, 0.16], fog: [0.06, 0.065, 0.07], fogD: 0.02, light: [0.9, 0.95, 1], lamp: 'strip', style: 'hall', refl: 0.5, haze: 0.03 },
  distillery: { ...D2, floor: ['concrete', 4, [0.8, 0.78, 0.72]], wall: ['cinder', 2.2, [0.85, 0.85, 0.8]], amb: [0.09, 0.1, 0.08], fog: [0.05, 0.06, 0.03], fogD: 0.025, light: [1, 0.75, 0.4], lamp: 'brazier', style: 'hall', lichen: [0.4, 0.8, 0.2], wet: 0.4, grime: 0.8, bay: 8 },
  nest: { ...D2, arch: 'cave', dome: 5, wall: ['cave', 7, [0.8, 0.75, 0.7]], floor: ['gravel', 5, [1.1, 1.05, 1.0]], amb: [0.09, 0.08, 0.075], fog: [0.06, 0.05, 0.035], fogD: 0.025, light: [1, 0.6, 0.3], lamp: 'brazier', style: 'arena', wet: 0.2, mist: 0.15 },
  pound: { ...D2, wall: ['walltile', 2.5, [0.65, 0.7, 0.65]], band: { y: 1.5, y2: 1.7, col: [0.2, 0.35, 0.3], col2: [0.6, 0.5, 0.1] }, grime: 0.8, floor: ['concrete', 4, [0.7, 0.68, 0.65]], amb: [0.11, 0.1, 0.1], fog: [0.07, 0.03, 0.03], fogD: 0.025, light: [1, 0.55, 0.45], lamp: 'strip', style: 'hall', lichen: null, wet: 0.6, bay: 8 },
  menagerie: { ...D2, arch: 'timber', bay: 6.6, floor: ['gravel', 4, [1.05, 0.95, 0.85]], pattern: 'ring', wall: ['barn', 3, [1, 0.9, 0.8]], ceil: ['barn', 3, [0.6, 0.55, 0.5]], trim: ['wood', 1.5, [0.8, 0.7, 0.6]], amb: [0.11, 0.095, 0.085], fogD: 0.02, light: [1, 0.65, 0.35], lamp: 'brazier', style: 'hall', lichen: null, wet: 0, grime: 0.3 },
};
// The photographed light each set sits in, and how worn its contents are.
const LOOK = { hall: ['cellar', 0.8], tunnel: ['tunnel', 0.8], floor2: ['bunker', 0.7], kennel: ['grime', 0.9], ruins2: ['ruin', 1], stairs: ['vault', 0.6], street: ['night', 0.4],
  guild: ['tavern', 0.45], fastfood: ['cafe', 0.2], chicken: ['cafe', 0.7], reststop: ['grime', 0.6], kitchen: ['cafe', 0.5], greenroom: ['lounge', 0.1], trailer: ['works', 0.3],
  studio: ['studio', 0.1], deathwatch: ['stage', 0.6], hoard: ['hearth', 1], workshop: ['works', 0.9], ruins: ['ruin', 1], camp: ['vault', 0.7], gym: ['gym', 0.3],
  rave: ['neon', 0.3], shelter: ['bunker', 0.45], distillery: ['works', 0.9], nest: ['cave', 0.9], pound: ['grime', 0.85], menagerie: ['barn', 0.7] };
for (const k in SETS) { const [env, age] = LOOK[k] || ['cellar', 0.6]; SETS[k] = { ...SETS[k], env, age }; }
SETS.rave.envHue = 0.8;
export const setDef = n => SETS[n] || SETS.hall;
const EXTRA = { street: ['snow', 'mud', 'plaster', 'slab'], concrete: ['rust', 'plate'], hoard: ['corrugated'], workshop: ['rust'], ruins: ['rust'], distillery: ['plate'], stairs: ['plate'] };
export const setTextures = n => { const d = setDef(n); return [...new Set([d.floor[0], d.wall[0], d.ceil[0], d.trim[0], ...(d.wainscot ? [d.wainscot[0]] : []), ...(d.arch === 'concrete' ? EXTRA.concrete : []), ...(EXTRA[n] || []), 'blocks', 'env:' + d.env])]; }; // blocks line the stairwells

export function canvasTex(w, h, fn) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// ------------------------------------------------------------------ geometry helpers
/** Subdivided quad so vertex AO has somewhere to live. */
function grid(g, o, du, dv, nu, nv, k, ao) {
  const ux = du[0], uy = du[1], uz = du[2], vx = dv[0], vy = dv[1], vz = dv[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
  const base = g.count;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const a = i / nu, b = j / nv, x = o[0] + ux * a + vx * b, y = o[1] + uy * a + vy * b, z = o[2] + uz * a + vz * b;
    const horiz = Math.abs(ny) > 0.5;
    g.vert(x, y, z, nx, ny, nz, (horiz ? x : x * Math.abs(nz) + z * Math.abs(nx)) * k, (horiz ? z : -y) * k, ao ? ao(x, y, z, a, b) : 1);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = base + j * (nu + 1) + i; g.i.push(q, q + 1, q + nu + 2, q, q + nu + 2, q + nu + 1); }
}

/** Boundary edges of the union of rectangles, with inward normals. */
export function edges(L) {
  const out = [];
  for (const q of L.rects) {
    const sides = [[q.x0, q.z0, q.x1, q.z0, 0, 1], [q.x1, q.z1, q.x0, q.z1, 0, -1], [q.x0, q.z1, q.x0, q.z0, 1, 0], [q.x1, q.z0, q.x1, q.z1, -1, 0]];
    for (const [ax, az, bx, bz, nx, nz] of sides) {
      const len = Math.hypot(bx - ax, bz - az), n = Math.ceil(len / 0.5), dx = (bx - ax) / len, dz = (bz - az) / len;
      let s = -1;
      for (let i = 0; i <= n; i++) {
        const t = (i + 0.5) / n * len, open = i < n && !inside(L, ax + dx * t - nx * 0.05, az + dz * t - nz * 0.05);
        if (open && s < 0) s = i;
        if (!open && s >= 0) { const t0 = s / n * len, t1 = i / n * len; out.push({ ax: ax + dx * t0, az: az + dz * t0, bx: ax + dx * t1, bz: az + dz * t1, nx, nz, dx, dz, len: t1 - t0, tag: q.tag }); s = -1; }
      }
    }
  }
  return out;
}
/** Non-overlapping floor cells covering the union. */
function cells(L) {
  const xs = [...new Set(L.rects.flatMap(q => [q.x0, q.x1]))].sort((a, b) => a - b), zs = [...new Set(L.rects.flatMap(q => [q.z0, q.z1]))].sort((a, b) => a - b), out = [];
  for (let j = 0; j < zs.length - 1; j++) {
    let run = null;
    for (let i = 0; i < xs.length - 1; i++) {
      if (inside(L, (xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2)) { if (run) run.x1 = xs[i + 1]; else out.push(run = { x0: xs[i], x1: xs[i + 1], z0: zs[j], z1: zs[j + 1] }); }
      else run = null;
    }
  }
  return out;
}
function edgeDist(E, x, z) {
  let d = 9;
  for (const e of E) { const t = clamp((x - e.ax) * e.dx + (z - e.az) * e.dz, 0, e.len); d = Math.min(d, Math.hypot(x - e.ax - e.dx * t, z - e.az - e.dz * t)); }
  return d;
}

function signTex(text, fg, bg, w = 1024, h = 192) {
  return canvasTex(w, h, g => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(10, 10, w - 20, h - 20);
    let s = h * 0.55; g.font = `900 ${s}px Impact, "Arial Black", sans-serif`; const m = g.measureText(text).width; if (m > w * 0.88) { s *= w * 0.88 / m; g.font = `900 ${s}px Impact, "Arial Black", sans-serif`; }
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = fg; g.shadowBlur = 18; g.fillText(text, w / 2, h / 2 + 4);
  });
}

export class World {
  constructor(L, q) {
    this.L = L; this.q = q; this.def = setDef(L.set); this.r = rng(L.seed + 99);
    this.root = new THREE.Group(); this.lights = []; this.fires = []; this.anim = []; this.own = []; this.city = null; this.E = edges(L);
    this.G = {}; this.B = new PropBatch(); this.D = new Decals(); this.posts = []; this.glows = {};
    if (this.def.style === 'studio') this.E = this.E.filter(e => e.nz < 0.5);
    if (L.open) this.E = this.E.filter(e => e.nz === 0);
    const st = this.def.style;
    if (st === 'street') this.street(); else if (st === 'stairs') this.stairs(); else { buildShell(this, grid, cells, edgeDist); dress(this); }
    for (const k in this.G) {
      const { g, m, spec, kind } = this.G[k];
      for (const [G, mat] of [[g, m], [g.solid, g.solid?.count ? surf(spec, kind, this.def, true) : null]]) {
        if (!G?.count) continue; const mesh = new THREE.Mesh(G.build(), mat); mesh.receiveShadow = true; this.root.add(mesh); this.own.push(mesh.geometry);
      }
    }
    for (const k in this.glows) { const { g, m } = this.glows[k]; const mesh = new THREE.Mesh(g.build(), m); this.root.add(mesh); this.own.push(mesh.geometry, m); }
    const b = this.batch = this.B.build(); if (b) { this.root.add(b); this.own.push(b.geometry); }
    const dc = this.D.build(); if (dc) { this.root.add(dc); this.own.push(dc.geometry); }
  }
  /** Glowing geometry, batched by colour: neon tubes and light strips behind glass. */
  glow(col, k = 2) { return (this.glows[col + '|' + k] ||= { g: new Geo(), m: pbr({ color: new THREE.Color(col).multiplyScalar(0.2), emissive: new THREE.Color(col), emissiveIntensity: k, roughness: 0.3, side: THREE.DoubleSide }) }).g; }
  /** The same once the set is built. */
  clearLive(x, z, r) {
    if (!this.batch || !this.B.list.some(o => Math.hypot(o.x - x, o.z - z) < r)) return;
    this.clearNear(x, z, r); this.batch.removeFromParent(); this.batch.geometry.dispose(); this.own.splice(this.own.indexOf(this.batch.geometry), 1);
    const b = this.batch = this.B.build(); if (b) { this.root.add(b); this.own.push(b.geometry); }
  }
  /** Slides a wall fixture along its wall, clear of piers and if it can of lamps. */
  wallSpot(pr, taken = []) {
    const nx = Math.sin(pr.yaw), nz = Math.cos(pr.yaw), ax = nz, az = -nx; let best = { x: pr.x, z: pr.z }, bs = 1e9;
    for (let k = -8; k <= 8; k++) {
      const x = pr.x + ax * k * 0.25, z = pr.z + az * k * 0.25;
      if ([-1.4, 1.4].some(s => inside(this.L, x + ax * s - nx * 0.4, z + az * s - nz * 0.4) || !inside(this.L, x + ax * s + nx * 0.5, z + az * s + nz * 0.5))) continue;
      let s = Math.abs(k) * 0.1;
      for (const o of this.piers || []) if (Math.hypot(o.x - x, o.z - z) < 2) s += 10;
      for (const o of this.fires) if (Math.hypot(o.x - x, o.z - z) < 2.2) s += 1.5;
      for (const o of taken) if (Math.hypot(o.x - x, o.z - z) < 2.8) s += 20;
      if (s < bs) { bs = s; best = { x, z }; }
    }
    return best;
  }
  /** Removes lamps and clutter placed before a landmark claimed the spot. */
  clearNear(x, z, r) {
    const far = o => Math.hypot(o.x - x, o.z - z) > r;
    this.fires = this.fires.filter(far); this.lights = this.lights.filter(l => far(l.at || l));
    this.B.remove(r2 => !far(r2)); this.D.remove(r2 => !far(r2));
    if (this.tall) this.tall = this.tall.filter(o => far({ x: o.ox, z: o.oz }));
  }
  geo(kind, spec) {
    const key = kind + (spec ? JSON.stringify(spec) : ''); if (this.G[key]) return this.G[key].g;
    spec ||= this.def[kind] || this.def.trim;
    const solids = LQ.tier && kind !== 'floor' ? { carve: carves(spec[0], spec[1]), bevel: 0.025 } : null;
    return (this.G[key] = { g: new Geo(1 / spec[1], solids), m: surf(spec, kind, this.def), spec, kind }).g;
  }
  light(x, y, z, col = this.def.light, power = 1, range = 14, flick = 0) { const l = { x, y, z, col, power, range, flick, ph: this.r() * 10 }; this.lights.push(l); return l; }
  fire(x, y, z, s = 0.5, power = 1) { this.fires.push({ x, y, z, s }); const l = this.light(x, y + 0.6, z, this.def.light, power, 12 + s * 6, 1); l.at = { x, y: y + s * 0.8, z }; return l; }
  prop(n, x, z, ry = 0, s = 1, tint = null, y = 0) {
    this.B.add(n, x, y, z, ry, s, tint);
    const b = PROPS[n]?.box;
    if (b && y < 0.5 && b.max.y * s > 1.3 && this.L.lay !== 'street') { // tall enough to block a conversation shot
      const sx = (b.max.x - b.min.x) * s, sz = (b.max.z - b.min.z) * s, cx = (b.max.x + b.min.x) / 2 * s, cz = (b.max.z + b.min.z) / 2 * s, c = Math.cos(ry), sn = Math.sin(ry);
      const long = Math.max(sx, sz), r = clamp(Math.min(sx, sz) / 2, 0.3, 1.5), k = Math.min(4, Math.ceil(long / (r * 2)));
      if (long > 0.5 && long < 12) for (let i = 0; i < k; i++) {
        const o = k > 1 ? (i / (k - 1) - 0.5) * (long - r * 2) : 0, lx = cx + (sx > sz ? o : 0), lz = cz + (sx > sz ? 0 : o);
        (this.tall ||= []).push({ x: x + lx * c + lz * sn, z: z - lx * sn + lz * c, r, ox: x, oz: z });
      }
    }
    return this;
  }
  /** A prop with its fire mark lit. */
  lit(n, x, z, ry = 0, s = 1, power = 1) {
    this.prop(n, x, z, ry, s); const m = PROPS[n]?.marks.fire; if (!m) return;
    const c = Math.cos(ry), sn = Math.sin(ry); this.fire(x + (m[0] * c + m[2] * sn) * s, m[1] * s, z + (-m[0] * sn + m[2] * c) * s, n === 'hearth' ? 0.5 : 0.55, power);
  }
  mesh(geo, mat, x, y, z, ry = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; this.root.add(m); this.own.push(geo, mat); if (mat.map) this.own.push(mat.map); return m; }
  /** Bright signs are backlit; dimmer ones are painted boards that take more of the room's light. */
  sign(text, fg, bg, x, y, z, ry, w = 4, k = 1.4) { const lit = k >= 1.1, m = lit ? panel(signTex(text, fg, bg), k, 0.3, 0.15) : panel(signTex(text, fg, bg), k * 0.6, 0.55, 0.6); return this.mesh(new THREE.PlaneGeometry(w, w * 192 / 1024), m, x, y, z, ry); }
  live(n, x, y, z, ry = 0, s = 1, o) { const p = makeProp(n, { s, ...o }); p.position.set(x, y, z); p.rotation.y = ry; this.root.add(p); return p; }

  along(e, t, off = 0) { return [e.ax + e.dx * t + e.nx * off, e.az + e.dz * t + e.nz * off, Math.atan2(e.nx, e.nz)]; }
  nearSpot(x, z, r = 2.5) { for (const k in this.L.spots) { const s = this.L.spots[k]; if (Math.hypot(s.x - x, s.z - z) < r) return true; } return false; }

  beams(n, H, cols = [0xff30c0, 0x30a0ff, 0xa040ff, 0xff8020]) {
    if (!this.q.detail) n = Math.min(n, 3);
    const g = new THREE.CylinderGeometry(0.1, 1.6, H, 16, 1, true).translate(0, -H / 2, 0); this.own.push(g);
    for (let i = 0; i < n; i++) {
      const m = keepAlpha(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(cols[i % cols.length]) }, h: { value: H } },
        vertexShader: 'varying float vY; varying vec3 vN, vV; uniform float h; void main(){ vY = -position.y / h; vec4 mv = modelViewMatrix * vec4(position,1.); vN = normalMatrix*normal; vV = -mv.xyz; gl_Position = projectionMatrix*mv; }',
        fragmentShader: 'uniform vec3 c; varying float vY; varying vec3 vN, vV; void main(){ float f = abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(c * f * f * (1.0 - vY) * 0.35, 1.0); }' }));
      this.own.push(m); const b = new THREE.Mesh(g, m), a = i / n * TAU; b.position.set(Math.sin(a) * 8, H, Math.cos(a) * 8); this.root.add(b);
      this.anim.push((dt, t) => { b.rotation.set(Math.sin(t * 0.7 + i) * 0.5, 0, Math.cos(t * 0.9 + i * 2) * 0.5); });
    }
  }

  studio(X, Z, H) {
    const dw = this.L.set === 'deathwatch', tr = this.geo('trim');
    // backdrop
    const t = canvasTex(1024, 512, (g, w, h) => {
      if (dw) {
        const gr = g.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, w * 0.6); gr.addColorStop(0, '#a01808'); gr.addColorStop(1, '#140000'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(255,80,40,0.18)'; g.lineWidth = 18; for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; g.beginPath(); g.moveTo(w / 2, h / 2); g.lineTo(w / 2 + Math.cos(a) * 900, h / 2 + Math.sin(a) * 900); g.stroke(); }
        // the three-trunked beast
        g.save(); g.translate(w / 2, 300); g.fillStyle = '#1c0606'; g.strokeStyle = '#1c0606'; g.lineCap = 'round';
        for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 150, -30, 120, 140, s * 0.3, 0, TAU); g.fill(); }
        g.beginPath(); g.ellipse(0, -20, 120, 130, 0, 0, TAU); g.fill();
        for (const k of [-1, 0, 1]) { g.lineWidth = 46; g.beginPath(); g.moveTo(k * 50, 40); g.bezierCurveTo(k * 90, 160, k * 220, 120, k * 200 + 20, 210 - Math.abs(k) * 60); g.stroke();
          for (let i = 1; i < 6; i++) { const u = i / 6, x = k * (50 + u * 150) + 10, y = 60 + u * 110; g.beginPath(); g.moveTo(x - 10, y); g.lineTo(x + (k || 1) * 50, y - 20); g.lineTo(x + 10, y + 14); g.fill(); } }
        g.fillStyle = '#ffd040'; g.shadowColor = '#ff8000'; g.shadowBlur = 20; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 50, -40, 22, 12, s * -0.4, 0, TAU); g.fill(); }
        g.restore();
      } else { g.fillStyle = '#05030c'; g.fillRect(0, 0, w, h); }
      g.textAlign = 'center'; const title = dw ? 'DEATH WATCH' : 'AFTER HOURS';
      g.font = `900 ${dw ? 110 : 120}px Bungee, Impact, "Arial Black", sans-serif`; { const mw = g.measureText(title).width; if (mw > w * 0.86) g.font = `900 ${Math.floor((dw ? 110 : 120) * w * 0.86 / mw)}px Bungee, Impact, sans-serif`; }
      g.shadowBlur = 30; g.shadowColor = dw ? '#ff3010' : '#ff70c0'; g.fillStyle = dw ? '#ffd040' : '#fff0d0'; g.fillText(title, w / 2, dw ? 130 : 190);
      g.font = dw ? '900 64px Bungee, Impact, sans-serif' : 'italic 700 54px Georgia, serif'; g.fillStyle = '#fff'; g.shadowBlur = 14; g.fillText(dw ? 'EXTREME!' : 'with Odette', w / 2, dw ? 470 : 270);
    });
    if (dw) this.mesh(new THREE.PlaneGeometry(18, 9), panel(t, 1.1, 0.35), 0, 4.5, Z - 0.1, Math.PI);
    else {
      // an animated video wall behind glass
      const neb = pbr({ color: 0x050508, roughness: 0.3 }, { key: 'nebula', u: { uTime: shared.uTime, tNoise: { value: tex.noise }, tLogo: { value: t } },
        pars: `uniform float uTime; uniform sampler2D tNoise, tLogo;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float fbm(vec2 p){ return texture2D(tNoise, p).r * 0.5 + texture2D(tNoise, p * 2.1 + 0.3).g * 0.3 + texture2D(tNoise, p * 4.3 + 0.7).b * 0.2; }`,
        emit: `{ vec2 vU = vUv0;   vec2 p = (vU - 0.5) * vec2(2.0, 1.0); float r = length(p), a = atan(p.y, p.x) + uTime * 0.03 + r * 2.5;
  vec2 q = vec2(cos(a), sin(a)) * r * 0.22;
  float n = fbm(q + 0.2), m = fbm(q * 1.3 + n * 0.4 + 0.6);
  float arm = 0.5 + 0.5 * sin(a * 2.0 + r * 7.0);
  vec3 c = vec3(0.01, 0.01, 0.03) + vec3(0.08, 0.25, 1.0) * smoothstep(0.36, 0.8, n) * (0.4 + arm) + vec3(1.1, 0.12, 0.25) * smoothstep(0.46, 0.8, m) * (1.1 - arm * 0.6);
  c *= 1.0 - smoothstep(0.3, 1.1, r) * 0.7; c += vec3(1.0, 0.7, 0.6) * exp(-r * 6.0) * 0.8;
  vec2 g = floor(vU * vec2(240.0, 120.0)), f = fract(vU * vec2(240.0, 120.0)) - 0.5; float s = h21(g);
  c += vec3(0.9, 0.95, 1.0) * step(0.97, s) * (1.0 - smoothstep(0.0, 0.35, length(f))) * (1.0 + sin(uTime * 2.0 + s * 900.0) * 0.5);
  vec3 l = max(texture2D(tLogo, vU).rgb - 0.02, 0.0); c = c * (0.75 - 0.4 * exp(-(vU.y - 0.6) * (vU.y - 0.6) * 25.0)) + l * 1.4;
  totalEmissiveRadiance += c; }` });
      this.own.push(t); this.mesh(new THREE.PlaneGeometry(20, 10), neb, 0, 4.6, Z - 0.1, Math.PI);
    }
    const accent = dw ? 0xff2010 : 0x6080ff, gold = dw ? 0xff3010 : 0xffc060;
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { tr.block(s * (9.7 - i * 0.25), 0, Z - 1 - i * 2.6, 0.6, H, 0.8); tr.block(s * (9.7 - i * 0.25), 0, Z - 1 - i * 2.6, 0.9, 0.4, 1.1, 0.05); for (let y = 2.5; y < H - 1; y += 2.5) tr.block(s * (9.8 - i * 0.25), y, Z - 1 - i * 2.6, 0.72, 0.14, 0.95, 0.03, { bottom: true }); this.glow(accent, 2.5).box(s * (9.38 - i * 0.25), 0.5, Z - 1 - i * 2.6, 0.06, H - 1.5, 0.12); }
    this.glow(gold, 1.8).lathe([[5.75, 0.02], [5.6, 0.02]], 72, 0, TAU, { z: 1.5 });
    this.glow(accent, 1.2).lathe([[6.3, 0.02], [6.25, 0.02]], 72, 0, TAU, { z: 1.5 });
    // a low riser along the back
    tr.box(0, 0, Z - 0.9, 20, 0.35, 1.8); this.glow(gold, 1.5).box(0, 0.3, Z - 1.81, 20, 0.04, 0.03);
    if (dw) {
      // a table curved like a smile, floating, with the host's throne at its head
      const top = this.geo('trim', ['rust', 2, [0.35, 0.3, 0.3]]);
      for (let i = 0; i <= 12; i++) { const a = -1.1 + i / 12 * 2.2, x = Math.sin(a) * 7.5, z = -2.5 + Math.cos(a) * 7.5; top.push(x, 0, z, a); top.box(0, 0.95, 0, 1.45, 0.12, 1.1, { bottom: true, shut: 'lr' }); top.box(0, 0.45, -0.5, 1.45, 0.5, 0.08, { bottom: true, shut: 'lr' }); top.pop(); this.glow(0xff2010, 2.5).push(x, 0, z, a).box(0, 0.6, -0.56, 1.45, 0.06, 0.03).pop(); }
      this.prop('throne', 6.6, 4.6, -1.9, 1.3);
      for (let i = 0; i < 4; i++) { const a = -0.95 + i * 0.22; this.prop('trailerchair', Math.sin(a) * 8.6, -2.5 + Math.cos(a) * 8.6, a + Math.PI, 1.2); }
    } else {
      this.prop('hostdesk', 5.4, 3.4, -2.2, 1.1, 0x3040a0); this.prop('sofa', -4.2, 3.6, Math.PI - 0.5, 1.2, 0x2840b0); this.prop('cushion', 0.5, 3.2, 0, 1.2);
      this.prop('plantpot', -8, 4.5, 0, 1.8); this.prop('plantpot', 8.2, 4.6, 1, 1.8);
    }
    this.light(-3, 5, -2, [1, 0.92, 0.85], 1.8, 16).glow = 0; this.light(4, 5, -1, [1, 0.9, 0.85], 1.6, 16).glow = 0;
    this.light(-7, 3, 5, dw ? [1, 0.2, 0.1] : [0.9, 0.3, 0.5], 1.6, 14); this.light(7, 3, 5, dw ? [1, 0.4, 0.1] : [0.2, 0.5, 1], 1.6, 14);
    grid(this.geo('wall'), [-30, 0, -Z - 16], [60, 0, 0], [0, 20, 0], 2, 2, 0.3);
    for (const s of [-1, 1]) grid(this.geo('wall'), [s * 16, 0, s > 0 ? -Z - 16 : Z], [0, 0, s * (Z * 2 + 16)], [0, 20, 0], 2, 2, 0.3);
    for (const s of [-1, 1]) grid(this.geo('wall'), [s > 0 ? 16 : -10, 0, Z], [-6, 0, 0], [0, 20, 0], 1, 1, 0.3);
    grid(this.geo('floor'), [-30, -0.01, Z], [60, 0, 0], [0, 0, -(Z * 2 + 18)], 2, 2, 0.3);
    grid(this.geo('ceil'), [-30, H + 6, -Z - 18], [60, 0, 0], [0, 0, 40], 1, 1, 0.3);
    grid(this.geo('wall'), [10, H, Z], [-20, 0, 0], [0, 8, 0], 1, 1, 0.3);
    this.beams(6, H + 2, dw ? [0xff2010, 0xff6010] : [0x6080ff, 0xff5080, 0xffc060]);
    // audience risers beyond the front edge
    this.crowd = [];
    for (let row = 0; row < 7; row++) { const y = 0.5 + row * 0.6, z = -Z - 1.5 - row * 1.4; tr.box(0, 0, z, 28, y, 1.4); for (let i = 0; i < 22; i++) { if (!dw && row > 3 && (i % 7 === 3 || i % 7 === 4)) { if (i % 7 === 3 && row % 2 === 0) this.prop('pod', -12.6 + i * 1.2 + 0.6, z - 0.6, 0, 1.1, null, y); continue; } this.crowd.push([-12.6 + i * 1.2 + (row % 2) * 0.5, y, z]); } }
    this.light(0, 6, -Z - 5, dw ? [1, 0.3, 0.2] : [0.5, 0.5, 1], 0.7, 18).glow = 0;
    this.audience();
  }
  audience() {
    // a shadowy sea of aliens: folk, horned brutes, bird heads and big-eyed greys
    const kinds = [
      g => { g.lathe([[0.26, 0], [0.28, 0.5], [0.22, 0.72], [0.08, 0.8]], 8, 0, TAU, { smooth: true }); g.add(new THREE.SphereGeometry(0.16, 8, 6).translate(0, 0.98, 0)); },
      g => { g.lathe([[0.36, 0], [0.42, 0.55], [0.36, 0.8], [0.12, 0.9]], 8, 0, TAU, { smooth: true }); g.add(new THREE.SphereGeometry(0.2, 8, 6).translate(0, 1.05, 0)); g.add(new THREE.CylinderGeometry(0.09, 0.1, 0.14, 8).rotateX(Math.PI / 2).translate(0, 1.0, 0.2)); for (const s of [-1, 1]) g.add(new THREE.ConeGeometry(0.06, 0.25, 5).rotateZ(-s * 0.7).translate(s * 0.2, 1.25, 0)); },
      g => { g.lathe([[0.24, 0], [0.26, 0.6], [0.1, 0.9], [0.06, 1.1]], 8, 0, TAU, { smooth: true }); g.add(new THREE.SphereGeometry(0.14, 8, 6).translate(0, 1.2, 0)); g.add(new THREE.ConeGeometry(0.07, 0.3, 5).rotateX(Math.PI / 2).translate(0, 1.18, 0.25)); },
      g => { g.lathe([[0.18, 0], [0.18, 0.5], [0.14, 0.7], [0.05, 0.8]], 8, 0, TAU, { smooth: true }); g.add(new THREE.SphereGeometry(0.2, 10, 8).scale(1, 1.3, 1).translate(0, 1.05, 0)); },
      g => { g.add(new THREE.SphereGeometry(0.4, 10, 8).scale(1, 1.1, 1).translate(0, 0.6, 0)); for (let i = 0; i < 5; i++) { const a = i * 1.26; g.tube([[Math.sin(a) * 0.25, 0.8, Math.cos(a) * 0.25], [Math.sin(a) * 0.45, 1.2, Math.cos(a) * 0.45], [Math.sin(a) * 0.35, 1.5, Math.cos(a) * 0.35]], t => 0.08 * (1 - t) + 0.01, 5); } },
    ];
    const mat = pbr({ roughness: 0.6 }, { key: 'crowd', scatter: true, emit: 'gScatter = vec3(0.6, 0.4, 0.4); gThrough = 0.3;', post: 'practical(vW, 1.0); reflectedLight.indirectDiffuse += rimLight(geometryNormal, geometryViewDir, diffuseColor.rgb, 0.8);' }); this.own.push(mat);
    const list = this.crowd.filter((_, i) => this.q.detail || i % 2 === 0), m4 = new THREE.Matrix4(), c = new THREE.Color(), groups = kinds.map(() => []);
    for (const p of list) groups[this.r.int(kinds.length)].push(p);
    const all = new THREE.Group(); this.root.add(all); this.crowdMesh = all;
    kinds.forEach((fn, k) => {
      const g = new Geo(); fn(g); const geo = g.build(), L = groups[k]; this.own.push(geo);
      const im = new THREE.InstancedMesh(geo, mat, L.length);
      L.forEach((p, i) => { const s = 0.9 + this.r() * 0.45; m4.makeRotationY((this.r() - 0.5) * 0.6).scale(new THREE.Vector3(s, s * (0.9 + this.r() * 0.3), s)).setPosition(...p); im.setMatrixAt(i, m4); im.setColorAt(i, c.setHSL(this.r(), 0.35, 0.1)); });
      all.add(im);
    });
    this.cheer = 0;
    this.anim.push((dt, t) => { this.cheer = Math.max(0, this.cheer - dt * 0.4); all.children.forEach((im, i) => { im.position.y = Math.abs(Math.sin(t * 9 + i * 1.3)) * 0.25 * this.cheer; }); });
  }

  stairs() {
    const L = this.L, S = L.slope, fl = this.geo('floor'), wa = this.geo('wall'), tr = this.geo('trim'), top = 14, r = this.r;
    const n = 70, dz = (S.z1 - S.z0) / n, dy = S.drop / n, iron = this.geo('trim', ['plate', 1, [0.35, 0.33, 0.32]]);
    fl.box(0, -0.5, -1, 10, 0.5, 6); fl.box(0, -S.drop - 0.5, 42, 10, 0.5, 16);
    for (let i = 0; i < n; i++) { fl.box(0, -(i + 1) * dy - 0.3, S.z0 + (i + 0.5) * dz, 10, 0.3 + dy * 0.5, dz, { skip: 'lr' }); iron.box(0, -i * dy - 0.04, S.z0 + i * dz, 10, 0.06, 0.08, { bottom: true }); }
    // rough-hewn shaft walls
    const nv = this.q.detail ? 16 : 8, nu = this.q.detail ? 48 : 24;
    for (const s of [-1, 1]) wa.sheet(nu, nv, (u, v) => {
      const z = -6 + u * 56, y0 = groundY(L, 0, z) - 1, y = y0 + v * (top + 4 - y0), o = 0.6 + (noise2(z * 0.15 + s * 7, y * 0.2) * 0.5 + 0.5) * 1.6 * clamp(v * 6, 0, 1);
      return [s * (5 + o), y, z, 0.6 + 0.4 * clamp(o - 0.8, 0, 1), z, -y];
    }, s < 0);
    for (const s of [-1, 1]) {
      for (let z = 0; z < 44; z += 6) {
        const y = groundY(L, 0, z); tr.block(s * 5.2, y - 1.5, z, 1.6, 34, 1.2, 0.1); tr.block(s * 5.0, y - 1.5, z, 1.6, 2.4, 1.6, 0.08);
        this.B.add('sconce', s * 4.4, y + 2.4, z, -s * Math.PI / 2, 1.4); this.fires.push({ x: s * 3.95, y: y + 3, z, s: 0.35 }); this.light(s * 3, y + 3.2, z, this.def.light, 1.1, 14, 1).at = { x: s * 3.95, y: y + 3.3, z };
        if (z > 0 && z < 36) { tr.push(0, y, z); tr.spandrel(9.4, 6.5, 3, 12, 0.9, 12, { ring: this.q.detail ? 0.5 : 0 }); tr.pop(); }
        if (z < 36 && this.q.detail) this.B.add('chain', (r() - 0.5) * 5, y + 9, z + 3, 0, 1.6);
      }
      // wrought-iron balustrade
      for (let z = 2; z <= 34; z += 1) { const y = groundY(L, 0, z); iron.box(s * 4.3, y - 0.2, z, 0.05, 1.3, 0.05); if (z % 4 === 2) { iron.box(s * 4.3, y - 0.2, z, 0.12, 1.5, 0.12); iron.lathe([[0.02, 0], [0.1, 0.1], [0.02, 0.25]], 8, 0, TAU, { x: s * 4.3, y: y + 1.3, z }); } }
      iron.tube([[s * 4.3, 1.1, 2], [s * 4.3, 1.1 - S.drop, 34]], 0.05); iron.tube([[s * 4.3, 0.3, 2], [s * 4.3, 0.3 - S.drop, 34]], 0.03);
    }
    grid(wa, [-9, -S.drop - 1, -4], [18, 0, 0], [0, 36, 0], 4, 6, wa.k); grid(wa, [9, -S.drop - 1, 46], [-18, 0, 0], [0, 36, 0], 4, 6, wa.k);
    this.B.add('gate', 0, -S.drop, 44.5, Math.PI, 0.95);
    for (const s of [-1, 1]) { this.B.add('brazier', s * 3.6, -S.drop, 41.5, 0, 1.3); this.fire(s * 3.6, -S.drop + 1.56, 41.5, 0.6, 1.4); }
    this.light(0, -S.drop + 7, 36, [1, 0.85, 0.6], 2.2, 24).glow = 0; this.light(0, -S.drop + 6.5, 40, [0.4, 0.7, 1], 0.8, 10).glow = 0;
    this.light(0, 8, 0, [0.6, 0.65, 1], 1.5, 22).glow = 0;
    // daylight falling in from the surface
    this.shaft(0, 16, 0, 3.5, 16, [0.5, 0.6, 1.0], 0.12);
  }
  /** A soft column of light hanging from y. */
  shaft(x, y, z, R, len, col, k = 0.25) {
    const g = new THREE.CylinderGeometry(R * 0.7, R, len, 24, 1, true).translate(0, -len / 2, 0);
    const m = keepAlpha(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(...col).multiplyScalar(k) }, uTime: shared.uTime, tNoise: { value: tex.noise } },
      vertexShader: 'varying vec2 vU; varying vec3 vN, vV; void main(){ vU = uv; vec4 mv = modelViewMatrix * vec4(position,1.); vN = normalMatrix*normal; vV = -mv.xyz; gl_Position = projectionMatrix*mv; }',
      fragmentShader: 'uniform vec3 c; uniform float uTime; uniform sampler2D tNoise; varying vec2 vU; varying vec3 vN, vV; void main(){ float f = abs(dot(normalize(vN), normalize(vV))); float s = texture2D(tNoise, vec2(vU.x * 3.0 + uTime * 0.01, vU.y * 0.3)).r; gl_FragColor = vec4(c * f * f * f * (0.4 + s) * smoothstep(0.0, 0.5, vU.y) * (1.0 - smoothstep(0.85, 1.0, vU.y)) * smoothstep(1.0, 6.0, length(vV)), 1.0); }' }));
    const b = this.mesh(g, m, x, y, z); b.renderOrder = 15; return b;
  }

  street() { buildStreet(this, tex, grid); }
  surf(spec, kind, solid = false) { return surf(spec, kind, this.def, solid); }

  collapse(now) {
    if (!this.city || this.fall !== undefined) return;
    this.fall = now ? 1 : 0; if (now) this.city.visible = false;
    this.afterMesh.visible = true; for (const l of this.lights) if (l.city) l.power = 0;
    this.farFire.power = 6; this.fires.push({ x: -45, y: 0, z: 175, s: 6, far: true }, { x: -38, y: 0, z: 181, s: 4, far: true }, { x: -52, y: 0, z: 171, s: 3.5, far: true });
  }
  showBeacon() { if (this.beacon) { this.beacon.visible = true; this.beaconL.power = 2.2; } }

  update(dt, t) { for (const f of this.anim) f(dt, t); }
  dispose() { this.root.removeFromParent(); for (const o of this.own) o.dispose(); }
}
