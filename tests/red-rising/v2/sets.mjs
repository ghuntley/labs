#!/usr/bin/env node
// Per-set inventory: inventory/sets.json (index, ranked by time on screen) and inventory/sets/<id>.json.
//   node tests/red-rising/v2/sets.mjs
// Each file uses the field names of the kit's light scene (bounds, colliders, marks, lights, sun, sky,
// portals, cameras, fx, variants) plus `layout` in the shape of build's dress description.
// Metres, +y up, yaw in radians about +y (0 faces +z). Colours are '#rrggbb' sRGB or linear [r,g,b].
import fs from 'node:fs';
import path from 'node:path';
import { OUT, write, survey, model, round, hex, plain, secs, isMain, CHOICE_S } from './lib.mjs';
import { PLACES, SKIES as KITSKY, EMITTERS, WEATHER, NATURE } from './mapping.mjs';
import { lookFor } from '../../../games/red-rising/js/looks.js';
import { SKIES } from '../../../games/red-rising/js/gfx/baked.js';
import { T } from '../../../games/red-rising/js/tuning.js';

// Doors and other openings modelled into the rooms by art/rooms.py: [kind, x, z, w, h, sill].
// Windows are read from the geometry.
const DOORS = {
  hideout: [['door', 0, 7, 3, 3.4]], lab: [['door', 0, 6, 1.8, 2.6]], banquet: [['door', 0, 11, 3, 4]], suite: [['door', 0, 4.5, 1.4, 2.6]],
  cell: [['door', 0, -4.5, 1.6, 2.6], ['hatch', 0, 0, 1, 1, 4.5]], hall: [['door', 0, 13, 3, 4]], olympian: [['door', 0, 15, 4, 6]],
  home: [['door', 0, 3.75, 1.2, 2.1]], cave: [['open', 0, 5, 2.6, 2.4]], grave: [['open', 0, -7.5, 4, 3.5]], draft: [['hatch', 0, 0, 16, 16, 16]],
};
// Openings in outdoor models: [kind, w, h, depth of the face in front of the origin].
const GATES = [[/^gate/, 'arch', 6, 8, 4], [/^caveMouth$/, 'open', 5, 4, 1], [/^dragonDoor$/, 'door', 3, 4, 0.5], [/^duct$/, 'hatch', 2, 1.6, 0.8], [/^gravLift$/, 'hatch', 10, 10, 0]];

const v3 = o => [o.x, o.y ?? 0, o.z];
const colours = o => o && Object.fromEntries(Object.entries(o).filter(([, v]) => typeof v !== 'function').map(([k, v]) => [k, /^(tint|color|tip|shallow|c|fog|sun|hemiC|bounce|leaf)$|^tint/.test(k) && typeof v === 'number' ? hex(v) : v]));

const cache = new Map();
const boundsOf = m => { if (!cache.has(m)) cache.set(m, model(m).bounds); return cache.get(m); };

// Connected islands of one part, as boxes with a mean colour.
function islands(p, gap = 0) {
  const n = p.pos.length / 3, up = Int32Array.from({ length: n }, (_, i) => i), find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  const at = new Map();
  for (let i = 0; i < n; i++) { const k = `${Math.round(p.pos[i * 3] * 200)},${Math.round(p.pos[i * 3 + 1] * 200)},${Math.round(p.pos[i * 3 + 2] * 200)}`; if (at.has(k)) up[find(i)] = find(at.get(k)); else at.set(k, i); }
  for (let i = 0; i < p.idx.length; i += 3) { const a = find(p.idx[i]); up[find(p.idx[i + 1])] = a; up[find(p.idx[i + 2])] = a; }
  const G = new Map();
  for (let i = 0; i < n; i++) {
    const r = find(i); let g = G.get(r);
    if (!g) G.set(r, g = { b: [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], c: [0, 0, 0], n: 0 });
    for (let k = 0; k < 3; k++) { const v = p.pos[i * 3 + k]; g.b[k] = Math.min(g.b[k], v); g.b[k + 3] = Math.max(g.b[k + 3], v); g.c[k] += p.col[i * 4 + k]; }
    g.n++;
  }
  let out = [...G.values()];
  if (gap) for (let merged = true; merged;) {
    merged = false;
    for (let i = 0; i < out.length; i++) for (let j = out.length - 1; j > i; j--) {
      const a = out[i], b = out[j];
      if ([0, 1, 2].every(k => a.b[k] - gap < b.b[k + 3] && b.b[k] - gap < a.b[k + 3])) {
        for (let k = 0; k < 3; k++) { a.b[k] = Math.min(a.b[k], b.b[k]); a.b[k + 3] = Math.max(a.b[k + 3], b.b[k + 3]); a.c[k] += b.c[k]; }
        a.n += b.n; out.splice(j, 1); merged = true;
      }
    }
  }
  return out.map(g => ({ c: [0, 1, 2].map(k => (g.b[k] + g.b[k + 3]) / 2), size: [0, 1, 2].map(k => g.b[k + 3] - g.b[k]), color: '#' + g.c.map(v => Math.round(v / g.n).toString(16).padStart(2, '0')).join('') }));
}

function openings(L) {
  const out = [];
  const inward = (x, z) => { const [hw, hd] = L.room.room; return Math.abs(x) / hw > Math.abs(z) / hd ? [-Math.sign(x), 0, 0] : [0, 0, -Math.sign(z)]; };
  if (L.room) {
    for (const p of model('r_' + L.id).parts) if (p.mat === 'pane' || p.mat === 'vista') for (const w of islands(p)) {
      const normal = inward(w.c[0], w.c[2]);
      out.push({ kind: 'window', at: [w.c[0], w.c[2]], w: Math.max(w.size[0], w.size[2]), h: w.size[1], sill: w.c[1] - w.size[1] / 2, normal, tint: w.color });
    }
    for (const [kind, x, z, w, h, sill = 0] of DOORS[L.id] || []) out.push({ kind, at: [x, z], w, h, sill, normal: kind === 'hatch' ? [0, -1, 0] : inward(x, z) });
    return out;
  }
  for (const it of L.items) {
    const g = !it.prim && GATES.find(([r]) => r.test(it.m)); if (!g) continue;
    const [, kind, w, h, d] = g, s = it.s, nx = Math.sin(it.ry), nz = Math.cos(it.ry);
    out.push({ kind, at: [it.x + nx * d * s, it.z + nz * d * s], w: w * s, h: h * s, sill: 0, y: it.y, normal: kind === 'hatch' && it.m === 'gravLift' ? [0, -1, 0] : [nx, 0, nz], model: it.m });
  }
  return out;
}

// Walkable cells: '.' free, '#' blocked. Rows run along +z, columns along +x.
function walkable(L) {
  const b = L.bounds, K = L.course, W = b.x1 - b.x0, D = b.z1 - b.z0;
  const cell = K ? Math.max(2, Math.ceil(Math.sqrt(W * D / 6000))) : Math.max(L.indoor ? 0.25 : 1, Math.ceil(Math.sqrt(W * D / 5000) * 4) / 4);
  const nx = Math.ceil(W / cell), nz = Math.ceil(D / cell), rows = []; let free = 0;
  for (let j = 0; j < nz; j++) {
    let r = '';
    for (let i = 0; i < nx; i++) {
      const x = b.x0 + (i + 0.5) * cell, z = b.z0 + (j + 0.5) * cell;
      let ok;
      if (K) { const d = -z; ok = d >= 0 && d <= K.len && Math.abs(x - K.cx(d)) <= K.w && !K.obs.some(o => (o.bar ? Math.abs(o.x - x) < o.hw && Math.abs(o.z - z) < cell / 2 : Math.hypot(o.x - x, o.z - z) < o.r)); }
      else ok = !L.collide({ x, z }, T.bodyRadiusM);
      if (ok) free++; r += ok ? '.' : '#';
    }
    rows.push(r);
  }
  return { bounds: [b.x0, b.z0, b.x1, b.z1], area: round(free * cell * cell, 1), radius: T.bodyRadiusM, grid: { x0: b.x0, z0: b.z0, cell, nx, nz, rows } };
}

// Heights on a coarse grid, row-major with z rows, as nature's terrain `grid`.
function heights(L) {
  const f = L.surface || L.height, b = L.bounds, pad = L.high ? 400 : L.course ? 20 : 30;
  const x0 = b.x0 - pad, z0 = b.z0 - pad, W = b.x1 - b.x0 + 2 * pad, D = b.z1 - b.z0 + 2 * pad, cellM = Math.ceil(Math.max(Math.sqrt(W * D / 1500), 1));
  const nx = Math.ceil(W / cellM) + 1, nz = Math.ceil(D / cellM) + 1, data = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) data.push(round(f(x0 + i * cellM, z0 + j * cellM), 1));
  const mask = L.ground?.mask ? data.map((_, k) => Math.round(Math.min(1, Math.max(0, L.ground.mask(x0 + (k % nx) * cellM, z0 + Math.floor(k / nx) * cellM))) * 9)).join('') : undefined;
  return { x0, z0, cellM, nx, nz, data, alt: mask };
}

function environment(L, mood) {
  const o = lookFor(mood, L), info = SKIES[o.sky], az = o.az ?? 0.8, el = Math.max(o.el ?? info?.el ?? 0.6, o.minEl ?? 0.16);
  if (L.o.snow && !L.indoor && !o.weather) { o.weather = 'snow'; o.snow = 0.7; }
  const dir = [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)];
  const color = o.sun !== undefined ? hex(o.sun) : info?.sun ? info.sun.map(v => v + (1 - v) * 0.35) : '#ffffff';
  const sun = { dir, color, intensity: (o.power ?? 2.5) * (o.sunK ?? 1) };
  const k = KITSKY[o.key], deg = r => r * 180 / Math.PI;
  const sky = o.noSky ? false : { preset: k?.[0] || 'overcast', zenith: info?.zen, horizon: info?.hor, ground: o.ground, intensity: o.gain ?? 1, tint: o.tint,
    nature: { preset: k?.[1] || 'overcast', time: k?.[2] ?? 12, sun: { dir }, ...(o.bodies ? { bodies: o.bodies.map(([a, e, r, c]) => ({ preset: 'moon', azimuthDeg: deg(Math.atan2(Math.cos(a), Math.sin(a))), elevationDeg: deg(e), sizeDeg: deg(r) * 2, tint: c })) } : {}) } };
  const fog = { color: o.fog !== undefined ? hex(o.fog) : info?.hor, density: o.dens ?? 0.004, falloff: o.fall ?? 0.02, sun: o.fogSun ?? 0.5 };
  const env = { fog, exposure: Math.log2(o.exp ?? 1), wet: o.wet || 0, snow: o.snow || 0, rain: o.weather === 'rain' ? 1 : 0, wind: [(o.wind ?? 1) * 2, 0, (o.wind ?? 1) * 0.5] };
  if (o.noSky) env.ambient = { sky: hex(o.hemiC), ground: hex(o.bounce), intensity: o.hemi };
  return { key: o.key, sun: o.noShadow ? false : sun, sky, env, weather: o.weather ? { kind: WEATHER[o.weather], lightning: !!o.lightning || undefined } : undefined,
    lightScale: o.lightK ?? 1, legacy: { ...colours(o), key: o.key } };
}

function colliders(L) {
  const K = L.course;
  if (K) return K.obs.map(o => {
    if (K.axis === 'air') return { type: 'sphere', c: v3(o), r: o.r, model: o.m };
    if (K.axis !== 'ground') return { type: 'box', c: v3(o), h: [o.hw, o.hd, 1], yaw: 0, model: o.m };
    return o.bar ? { type: 'box', c: [o.x, o.y + o.h / 2, o.z], h: [o.hw, o.h / 2, 0.4], yaw: 0, model: o.m, vault: true } : { type: 'cyl', c: [o.x, o.y + 1.5, o.z], r: o.r, h: 3, model: o.m };
  });
  return L.solids.map(s => {
    const it = L.items.find(i => !i.prim && !i.room && Math.abs(i.x - s.x) < 0.01 && Math.abs(i.z - s.z) < 0.01);
    const h = it ? Math.min(30, Math.max(0.5, boundsOf(it.m)[4] * it.s)) : L.indoor ? 1 : 3, y = L.floorAt(s.x, s.z), c = [s.x, y + h / 2, s.z];
    return s.r !== undefined ? { type: 'cyl', c, r: s.r, h, model: it?.m } : { type: 'box', c, h: [s.hw, h / 2, s.hd], yaw: Math.atan2(s.s, s.c), model: it?.m };
  });
}

function describe(e, rank) {
  const L = e.L, b = L.bounds, K = L.course, [area, style, recipe, biome, about] = PLACES[L.id] || ['other', '', '', '', ''];
  const moods = {}; for (const m of e.moods) moods[lookFor(m, L).key] ||= m;
  const order = Object.keys(secs(e.looks)), envs = order.map(k => environment(L, moods[k])), main = envs[0];
  const cols = colliders(L), open = openings(L);
  const marks = Object.fromEntries(Object.entries(L.marks).map(([n, m]) => [n, { pos: v3(m), yaw: m.yaw, air: m.air || undefined, pose: m.pose }]));
  const gain = L.indoor ? 0.6 : 1.5;
  const lights = L.lights.map((l, i) => ({ id: `l${i}`, type: 'point', pos: v3(l), color: hex(l.color), intensity: l.i * gain * main.lightScale, decay: 1.6, range: l.range, group: l.flicker ? 'fire' : 'lamps', flicker: l.flicker ? 'fire' : undefined, mode: l.flicker ? 'mixed' : 'baked' }));
  const portals = open.filter(o => L.room && o.kind !== 'door').map(o => ({ pos: [o.at[0], o.kind === 'hatch' ? o.sill : o.sill + o.h / 2, o.at[1]], normal: o.normal, size: [o.w, o.h], up: o.kind === 'hatch' ? [0, 0, 1] : [0, 1, 0], tint: o.tint }));
  const cameras = {};
  for (const [n, [pos, target]] of Object.entries(L.cams || {})) cameras[n] = { pos, target, fov: 55 };
  (L.shots || []).forEach(([pos, target], i) => { cameras[`shot${i}`] = { pos, target, fov: 45 }; });
  const fx = L.fx.map(f => ({ name: f.kind === 'fire' && f.s > 2.5 ? 'bonfire' : f.kind === 'hearth' && f.s < 0.5 ? 'torch' : EMITTERS[f.kind], pos: v3(f), scale: f.s, color: hex(f.color), legacy: f.kind }));
  for (const x of L.extras) if (x.k === 'shaft') fx.push({ name: 'light_shaft', pos: x.a, to: x.b, radius: x.r, color: hex(x.c), opacity: x.o, legacy: 'shaft' });

  // fixtures whose light exists only in today's vertex bake
  let fixtures, screens;
  if (L.room) {
    const parts = model('r_' + L.id).parts;
    fixtures = parts.filter(p => p.mat === 'glow' || p.mat === 'lava').flatMap(p => islands(p, 0.3)).map(f => ({ pos: f.c, size: f.size, color: f.color })).sort((a, b) => b.size.reduce((s, v) => s + v) - a.size.reduce((s, v) => s + v)).slice(0, 40);
    screens = parts.filter(p => p.mat === 'holo').flatMap(p => islands(p)).map(f => ({ pos: f.c, size: f.size, color: f.color }));
  }

  const items = [], scatter = {}, boxes = [];
  for (const it of L.items) {
    if (it.prim) boxes.push({ mat: it.m, c: v3(it), size: [it.w, it.h, it.d], yaw: it.ry || undefined, tint: hex(it.tint) });
    else if (it.many) (scatter[it.m] ||= []).push([it.x, it.y, it.z, it.ry, it.s, ...(it.tint !== undefined ? [hex(it.tint)] : [])]);
    else items.push({ model: it.m, pos: v3(it), yaw: it.ry, scale: it.s, tint: hex(it.tint), tag: it.tag, kit: NATURE[it.m] });
  }

  const flat = !K || K.axis === 'ground', walk = flat ? walkable(L) : null;
  const y0 = L.floorAt(L.cx, L.cz);
  let path3;
  if (K) { path3 = []; const n = Math.ceil(K.len / (K.len > 800 ? 40 : 15)); for (let i = 0; i <= n; i++) path3.push(v3(K.pos(K.len * i / n, 0, 0, {}))); }
  const ys = K ? path3.map(p => p[1]) : Object.values(L.marks).map(m => m.y);
  const H = L.room ? L.room.room[2] : L.extras.find(x => x.k === 'cavern' || x.k === 'tube')?.h || 12;
  const bounds = [b.x0, Math.min(...ys) - (K?.h || 0), b.z0, b.x1, Math.max(...ys) + (K?.h || H), b.z1];

  const footprint = L.room ? [-L.room.room[0], -L.room.room[1], L.room.room[0], L.room.room[1]] : [b.x0, b.z0, b.x1, b.z1];
  const block = c => {
    if (c.type !== 'box') return { at: [c.c[0], c.c[2]], r: c.r };
    const cs = Math.abs(Math.cos(c.yaw)), sn = Math.abs(Math.sin(c.yaw)), hx = c.h[0] * cs + c.h[2] * sn, hz = c.h[0] * sn + c.h[2] * cs;
    return [c.c[0] - hx, c.c[2] - hz, c.c[0] + hx, c.c[2] + hz];
  };
  const fights = Object.keys(e.kinds).includes('fight');
  const keepClear = [{ at: [L.cx, L.cz], r: L.indoor ? 2.5 : 5 }, ...Object.values(L.marks).filter(m => !m.air).map(m => ({ at: [m.x, m.z], r: 1 })),
    ...(fights ? [{ at: [L.arena.x, L.arena.z], r: L.arena.r }] : []), ...e.spots.map(s => ({ at: [s.x, s.z], r: 1.5 })), ...(L.sneak ? [L.sneak.start, ...L.sneak.tasks].map(at => ({ at, r: 2.5 })) : [])];
  const paths = K ? [{ points: path3.map(p => [p[0], p[2]]), width: K.w * 2 }] : [
    { points: ['start', 'a', 'end'], width: 1.5 },
    ...(L.sneak ? [{ points: [L.sneak.start, ...L.sneak.tasks], width: 2.5 }, ...L.sneak.routes.map(points => ({ points, width: 2 }))] : [])];
  const layout = { ...(recipe ? (['industrial', 'military'].includes(recipe) ? { theme: recipe } : { recipe }) : {}), style: style || undefined, seed: e.name, footprint, y: y0, height: H,
    openings: open.map(({ kind, at, w, h, sill }) => ({ kind, at, w, h, sill })), blocks: flat ? cols.map(block) : [], keepClear: K ? [] : keepClear, paths,
    marks: Object.fromEntries(Object.entries(marks).map(([n, m]) => [n, m.pos])) };

  const variants = Object.fromEntries(envs.slice(1).map(v => [v.key, { sun: v.sun, sky: v.sky, env: v.env, lightScale: v.lightScale / main.lightScale }]));
  const flags = ['under', 'void', 'air', 'high', 'snowy', 'green', 'wood', 'walled', 'wade'].filter(f => L[f]);
  const kind = L.indoor ? 'interior' : K ? 'course' : L.under ? 'underground' : 'exterior';
  const data = {
    set: L.id, area, about, kind, flags, rank, screenS: round(e.time, 1), kinds: secs(e.kinds), looks: secs(e.looks), look: main.key, uses: e.uses, options: L.o,
    focus: v3(L.focus), centre: [L.cx, L.cz], walkable: walk, floors: L.floors.length ? L.floors : undefined,
    arena: K ? undefined : { pos: [L.arena.x, L.floorAt(L.arena.x, L.arena.z), L.arena.z], r: L.arena.r, used: fights },
    openings: open, spawns: e.spawns.map(({ x, y, z, ...s }) => ({ ...s, pos: [x, y, z] })), spots: e.spots.map(({ x, y, z, ...s }) => ({ ...s, pos: [x, y, z] })),
    sneak: L.sneak && { ...L.sneak, cover: L.cover }, blaze: L.blaze,
    crowd: L.crowd.length ? { kinds: secs(e.crowds), at: L.crowd.map(c => [c.x, c.y ?? L.floorAt(c.x, c.z), c.z, c.yaw]) } : undefined,
    beasts: L.beasts.length ? L.beasts : undefined, fixtures, screens: screens?.length ? screens : undefined,
    items, boxes: boxes.length ? boxes : undefined, scatter: Object.keys(scatter).length ? scatter : undefined,
    shells: L.extras.filter(x => x.k !== 'shaft').map(colours),
    ground: L.ground ? { ...colours(L.ground), biome: biome || undefined, grid: heights(L) } : undefined,
    grass: colours(L.grass), water: colours(L.water), camBox: L.camBox, flyers: L.flyers, traffic: L.traffic, seat: L.seat,
    course: K && { id: K.id, axis: K.axis, len: K.len, halfWidth: K.w, halfHeight: K.h || undefined, def: { ...K.C, ground: colours(K.C.ground), grass: colours(K.C.grass) }, path: path3,
      gates: K.gates.map(v3), pickups: K.items.map(v3), patches: K.patches.map(p => ({ kind: p.kind, pos: v3(K.pos(p.d, p.off, 0, {})), rx: p.rx, rz: p.rz })) },
    weather: Object.fromEntries(envs.filter(v => v.weather).map(v => [v.key, v.weather])),
    legacyLooks: Object.fromEntries(envs.map(v => [v.key, v.legacy])),
  };
  const doc = { kind: 'light-scene', v: 1, id: e.name, bounds, indoor: !!(L.indoor || L.under), sun: main.sun, sky: main.sky, env: main.env, lights, portals, marks, colliders: cols, cameras, fx,
    variants: Object.keys(variants).length ? variants : undefined, layout, data };
  const out = plain(doc, 3);
  // fog densities are small
  out.env = plain(doc.env, 5); out.data.legacyLooks = plain(data.legacyLooks, 5);
  for (const k in out.variants || {}) out.variants[k].env = plain(variants[k].env, 5);
  return out;
}

// One top-level field per line, and one entry per line inside the larger lists.
function format(doc) {
  const one = JSON.stringify, big = v => v && typeof v === 'object' && one(v).length > 400;
  const fmt = (v, depth) => {
    if (!big(v) || depth > 2) return one(v);
    if (Array.isArray(v)) return typeof v[0] === 'number' ? one(v) : `[\n${v.map(x => one(x)).join(',\n')}\n]`;
    return `{\n${Object.entries(v).map(([k, x]) => `${one(k)}:${fmt(x, depth + 1)}`).join(',\n')}\n}`;
  };
  return fmt(doc, 0) + '\n';
}

export function main() {
  const S = survey(), all = [...S.layouts.values()].sort((a, b) => b.time - a.time);
  fs.rmSync(path.join(OUT, 'sets'), { recursive: true, force: true }); fs.mkdirSync(path.join(OUT, 'sets'), { recursive: true });
  let bytes = 0; const index = [], places = {};
  all.forEach((e, i) => {
    const d = describe(e, i + 1), text = format(d); bytes += text.length;
    fs.writeFileSync(path.join(OUT, 'sets', `${e.name}.json`), text);
    index.push({ rank: i + 1, id: e.name, file: `sets/${e.name}.json`, set: e.L.id, area: d.data.area, kind: d.data.kind, about: d.data.about, screenS: d.data.screenS, kinds: d.data.kinds, looks: d.data.looks,
      scenes: e.uses.map(u => u.scene), walkableM2: d.data.walkable?.area, colliders: d.colliders.length, lights: d.lights.length, openings: d.data.openings.length });
    const p = (places[e.base] ||= { id: e.base, area: d.data.area, about: d.data.about, screenS: 0, layouts: [], looks: {} });
    p.screenS += e.time; p.layouts.push(e.name); for (const [k, v] of Object.entries(e.looks)) p.looks[k] = (p.looks[k] || 0) + v;
  });
  console.log(`sets/: ${all.length} files, ${(bytes / 1048576).toFixed(1)} MB`);
  const ranked = Object.values(places).sort((a, b) => b.screenS - a.screenS).map((p, i) => ({ rank: i + 1, ...p, screenS: round(p.screenS, 1), looks: secs(p.looks) }));
  const areas = {}; for (const p of ranked) areas[p.area] = (areas[p.area] || 0) + p.screenS;
  const name = Object.fromEntries(all.map(e => [e.id, e.name]));
  write('sets.json', {
    about: `Seconds on screen in one autopilot playthrough with recorded voice lengths and ${CHOICE_S} s per choice. Totals exclude the shared siege. scatter rows are [x,y,z,yaw,scale,tint?]; crowd rows [x,y,z,yaw]; walkable rows run +z with '.' free; ground.grid.alt is one digit 0-9 per sample for the blend toward layer b. Collider heights are estimates: collision is 2D. env.exposure is in stops.`,
    totalS: round(S.total, 1), kinds: secs(S.kinds), looks: secs(S.looks), areas: secs(areas), places: ranked, layouts: index,
    scenes: S.scenes.map(s => ({ id: s.id, title: s.title, set: s.set, mood: s.mood, kind: s.kind, screenS: round(s.time, 1), layouts: Object.fromEntries(Object.entries(s.layouts).map(([k, v]) => [name[k], round(v, 1)])) })),
  });
}
if (isMain(import.meta.url)) main();
