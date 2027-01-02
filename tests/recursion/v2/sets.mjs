// Every place in the game as data an offline tool can read.
//   node tests/recursion/v2/sets.mjs [--out dir] [--only lab,suite]
// Writes inventory/sets/index.json (ranked by time on screen), one file per layout in
// inventory/sets/<id>.json, and inventory/courses.json for journeys and memory dives.
//
// Conventions are the kit's: metres, +y up, yaw in radians about +y with 0 facing +z,
// rectangles [x0, z0, x1, z1], boxes [x0, y0, z0, x1, y1, z1].
// Each variant is shaped like a `light-scene` (bounds, lights, sun, sky, portals, marks,
// colliders, cameras, fx) and carries a `layout` in the shape of build's dress description.
import fs from 'node:fs';
import { LAYOUTS, mark } from '../../../games/recursion/core/layouts.js';
import { walk } from '../../../games/recursion/core/game.js';
import { makeEngine } from '../../../games/recursion/core/engines.js';
import { findPath, free, inside } from '../../../games/recursion/core/nav.js';
import { ROOMS } from '../../../games/recursion/core/case.js';
import { T } from '../../../games/recursion/core/tuning.js';
import { chapters, write, isMain, arg, r2, r3 } from './lib.mjs';
import { measure } from './screentime.mjs';
import { gfx, record } from './headless.mjs';

// Nearest recipe and style in the kit's build module: [recipe, style, era].
const STYLE = {
  lobby: ['office', 'classical', 'midcentury'], poe: ['office', 'modern', 'modern'], home: ['living_room', 'suburb', 'modern'], office: ['lab', 'modern', 'modern'],
  cafe: ['market', 'suburb', 'modern'], park: ['street', 'suburb', 'modern'], bar: ['tavern', 'victorian', 'modern'], flat: ['living_room', 'modern', 'modern'],
  rig: ['warehouse', 'brutalist', 'modern'], lab: ['lab', 'modern', 'modern'], suite: ['living_room', 'modern', 'modern'], precinct: ['office', 'midcentury', 'modern'],
  train: ['ship_corridor', 'modern', 'modern'], diner: ['tavern', 'midcentury', 'midcentury'], street: ['street', 'victorian', 'modern'], hotel: ['tavern', 'classical', 'period'],
  suburb: ['street', 'suburb', 'modern'], care: ['bedroom', 'suburb', 'modern'], loft: ['workshop', 'victorian', 'modern'], car: ['ship_corridor', 'modern', 'modern'],
  tunnel: ['warehouse', 'victorian', 'period'], hall: ['bedroom', 'classical', 'period'], floor: ['ship_corridor', 'modern', 'modern'], stealth: ['ship_corridor', 'brutalist', 'modern'],
  cell: ['cell', 'brutalist', 'modern'], station: ['lab', 'scifi', 'modern'],
};
const STYLE_V = { 'lab:council': ['office', 'modern', 'modern'], 'lab:hotel': ['lab', 'classical', 'modern'], 'lab:bunker': ['workshop', 'brutalist', 'modern'], 'home:farm': ['living_room', 'suburb', 'midcentury'],
  'home:maine': ['study', 'suburb', 'modern'], 'bar:chic': ['tavern', 'modern', 'modern'], 'bar:tavern': ['tavern', 'suburb', 'modern'], 'flat:studio': ['living_room', 'victorian', 'modern'], 'tunnel:road': ['street', 'midcentury', 'midcentury'] };
const SKY = { day: 'clear', autumn: 'clear', morning: 'clear', overcast: 'overcast', storm: 'storm', dawn: 'dawn', dusk: 'golden', mist: 'hazy', night: 'moonlit', city: 'night', snow: 'night', doom: 'dusk', ash: 'hazy' };

// Hand-built openings and landmarks that no fitting call describes.
const EXTRA = {
  train: { openings: Array.from({ length: 11 }, (_, i) => [-1, 1].map(s => ({ kind: 'window', at: [s * 1.6, 1.0, (i - 5) * 1.6 - 0.3], yaw: -s * Math.PI / 2, w: 1.1, h: 0.7, sill: 1.0, view: 'passing' }))).flat() },
  car: { openings: [{ kind: 'window', at: [0, 0.95, -0.85], yaw: 0, w: 1.6, h: 0.6, sill: 0.95, view: 'road' }, ...[-1, 1].map(s => ({ kind: 'window', at: [s * 0.83, 1.0, 0.3], yaw: -s * Math.PI / 2, w: 2.4, h: 0.55, sill: 1.0, view: 'passing' }))] },
  poe: { landmarks: [{ id: 'aquarium', box: [-6.3, 0, 1, -5.3, 2.25, 3.8] }] },
  home: { landmarks: [{ id: 'dining table', box: [1.9, 0, 0.5, 3.3, 0.77, 1.9] }, { id: 'mirror', box: [-4, 0.7, 4.73, -3.2, 2.1, 4.8] }, { id: 'sideboard', box: [-5.8, 0, 1.6, -5.1, 0.85, 3.1] }] },
  'home:dawn': { landmarks: [{ id: 'laundry pile', box: [-3.2, 0, 2.1, -1.8, 0.5, 3.6] }] },
  bar: { landmarks: [{ id: 'back bar', box: [-4.5, 0, -5.3, 4.5, 2.5, -4.9] }] },
  hotel: { landmarks: [{ id: 'back bar', box: [6, 0, -5.5, 8.3, 3.6, 2.5] }, { id: 'pigeonholes', box: [-2.2, 1.2, -7.3, 2.2, 3, -7] }] },
  care: { landmarks: [{ id: 'bed', box: [-3.2, 0, -2.5, -2.1, 0.72, -0.4] }, { id: 'dresser', box: [2.7, 0, 0, 3.3, 0.9, 1.6] }] },
  cell: { landmarks: [{ id: 'bunk', box: [-3.8, 0, -4, -1.8, 0.55, -3.1] }, { id: 'tally marks', box: [-1, 1.25, -4.3, 1.2, 1.95, -4.28] }] },
  diner: { landmarks: [{ id: 'booth', box: [3.6, 0, 1.35, 5.2, 1.15, 1.95] }, { id: 'booth', box: [-5.2, 0, 2.1, -3.6, 1.15, 2.7] }] },
  'lab:council': { landmarks: [{ id: 'conference table', box: [2.85, 0, 1.85, 5.15, 0.78, 4.15] }] },
  'lab:meet': { landmarks: [{ id: 'conference table', box: [2.85, 0, 1.85, 5.15, 0.78, 4.15] }] },
  cafe: { landmarks: [{ id: 'terrace', box: [-12, -0.5, -10, 12, 0, 10] }, { id: 'old oak', box: [10.4, 0, -5.6, 11.6, 12, -4.4] }, { id: 'rope swing', box: [9.35, 0.6, -4.55, 9.65, 4.6, -3.95] }] },
  rig: { landmarks: [{ id: 'deck', box: [-18, -1.5, -18, 18, 0, 18] }, { id: 'helipad', box: [-5, 0, 7, 5, 0.03, 17] }, { id: 'pool', box: [-12.2, 0, -8.2, -5.8, 0.56, 0.2] }, { id: 'greenhouse', box: [5, 0, -10, 13, 4.5, -2] },
    { id: 'basketball court', box: [9, 0, 2, 16, 0.02, 12] }, { id: 'superstructure', box: [-8, 0, -17.5, 8, 17, -12] }] },
  street: { landmarks: [{ id: 'road', box: [-4, 0, -200, 4, 0, 60] }, { id: 'sidewalk', box: [-8, 0, -200, -4, 0.12, 60] }, { id: 'sidewalk', box: [4, 0, -200, 8, 0.12, 60] }] },
  'street:snow': { landmarks: [{ id: 'gothic tower', box: [7.6, 0, -40, 27.6, 95, -30] }], openings: [{ kind: 'door', at: [7.6, 0, -35], yaw: -Math.PI / 2, w: 4.4, h: 3.6, sill: 0, mat: 'shutter', note: 'garage ramp' }] },
  'street:poe': { landmarks: [{ id: 'Poe Building', box: [-22, 0, -260, 22, 184, -216] }] },
  ash: { landmarks: [{ id: 'firehouse', box: [-8, 0, -52, 8, 9.8, -41] }] },
  'tunnel:road': { landmarks: [{ id: 'road tunnel', box: [-6, 0, -150, 6, 5.5, 40] }] },
};
EXTRA['street:rain'] = EXTRA['street:snow'];

const rnd = v => (typeof v === 'number' ? r2(v) + 0 : Array.isArray(v) ? v.map(rnd) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, k === 'yaw' ? r3(x) + 0 : k === 'old' || k === 'fog' ? x : rnd(x)])) : v);
const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => r3(x / l) + 0); };
const facing = yaw => norm([Math.sin(yaw), 0, Math.cos(yaw)]);
const bodies = st => [...walk(st.body), ...walk(st.pre), ...(st.spots || []).flatMap(s => [...walk(s.body)])];

// ---------------------------------------------------------------- what the story does in each place
async function usage() {
  const U = {};
  const of = key => (U[key] ||= { scenes: [], spawns: [], spots: [], games: [], effects: [], moves: [] });
  for (const ch of await chapters()) for (const sc of ch.scenes) {
    const scene = `${ch.n}.${sc.id}`, L = LAYOUTS[sc.set], u = of(`${sc.set}:${sc.look}`);
    const pages = sc.steps.flatMap(st => [...[...bodies(st), ...(st.asks || []), ...(st.cues || []), ...(st.barks || [])].flatMap(b => [b.p, b.q]), ...(st.pages || [])]).flat().filter(Number.isFinite);
    const opening = bodies(sc.steps[0] || {}).concat(sc.steps[0]?.barks || []).find(b => b.t && b.w === 'n');
    u.scenes.push({ scene, title: sc.title, date: sc.date, music: sc.music, pages: pages.length ? [Math.min(...pages), Math.max(...pages)] : undefined, opening: opening?.t, follow: sc.follow, opt: Object.keys(sc.opt).length ? sc.opt : undefined });
    const spawn = (c, role, o = {}) => { const [x, z, yaw] = mark(L, c.at); u.spawns.push({ scene, role, who: c.who, look: c.look, mark: c.at, pos: [x, 0, z], yaw, pose: c.pose && c.pose !== 'idle' ? c.pose : undefined, ...o }); };
    spawn(sc.play, 'player'); for (const c of sc.cast) spawn(c, 'cast');
    sc.steps.forEach((st, step) => {
      for (const b of bodies(st)) {
        if (!b.c) continue;
        if (b.c === 'enter') { const [who, look] = b.a[0].split('/'); spawn({ who, look: look || who, at: b.a[1] }, 'enters', { step }); }
        else if (b.c === 'go' || b.c === 'put' || b.c === 'pose' || b.c === 'leave') u.moves.push({ scene, step, do: b.c, who: b.a[0], to: b.a[1] });
        else if (b.c !== 'stay') u.effects.push({ scene, step, fx: b.c === 'sfx' ? `sfx:${b.a[0]}` : b.c, arg: b.c === 'sfx' ? undefined : b.a[0] });
      }
      for (const s of st.spots || []) { const [x, z, yaw] = mark(L, s.at); u.spots.push({ scene, step, kind: s.kind, mark: s.at, pos: [x, 0, z], yaw, label: s.label, layer: s.layer, clue: s.clue, reach: s.kind === 'go' ? T.goM : T.reachM }); }
      if (st.k === 'game') {
        if (st.engine === 'sneak') {
          const id = st.cfg.route === 'rig' ? 'stealth' : 'floor', E = makeEngine(st, {}), v = of(`${id}:default`);
          v.scenes.push({ scene, title: st.title, date: sc.date, from: `${sc.set}:${sc.look}` });
          v.spawns.push({ scene, role: 'player', who: sc.play.who, look: sc.play.look, mark: 'start', pos: [E.p.x, 0, E.p.z], yaw: E.p.yaw });
          for (const g of E.guards) v.spawns.push({ scene, role: 'guard', who: g.id, look: 'sec', pos: [g.x, 0, g.z], yaw: g.yaw, route: g.r });
          v.spots.push({ scene, step, kind: 'goal', mark: 'goal', pos: [E.goal.x, 0, E.goal.z], yaw: Math.PI, label: st.title });
          v.games.push({ scene, step, engine: 'sneak', id: st.id, title: st.title, cfg: st.cfg });
        } else u.games.push({ scene, step, engine: st.engine, id: st.id, title: st.title, cfg: st.cfg, away: ['run', 'map'].includes(st.engine) || undefined });
      }
    });
  }
  for (const r of ROOMS) {
    const u = of(`${r.set}:${r.look}`);
    u.spawns.push({ scene: 'coop', role: 'player', who: 'barry', look: 'barry', pos: [r.start[0], 0, r.start[1]], yaw: Math.PI });
    u.coop = { name: r.name, sites: r.sites };
  }
  return U;
}

// Where people actually stand and walk during a playthrough.
async function observe() {
  const stand = {}, trails = {};
  let cur = null;
  const time = await measure((g, st, cast, est, mode) => {
    if (st.kind !== 'set' || mode === 'sneak') return;
    const scene = `${g.ch.n}.${g.sc.id}`;
    if (mode === 'explore') {
      const key = `${scene}#${g.stepI}`;
      if (cur?.key !== key) { cur = { key, pts: [[g.p.x, g.p.z]] }; (trails[st.key] ||= []).push(cur); }
      const l = cur.pts[cur.pts.length - 1]; if (Math.hypot(g.p.x - l[0], g.p.z - l[1]) > 1.2) cur.pts.push([g.p.x, g.p.z]);
      return;
    }
    const list = stand[st.key] ||= [];
    for (const a of cast) {
      if (a.speed > 0.3) continue;
      const pose = a.pose || 'stand';
      let s = list.find(q => q.pose === pose && Math.hypot(q.x - a.x, q.z - a.z) < 0.5);
      if (!s) list.push(s = { x: a.x, z: a.z, yaw: a.yaw, pose, sec: 0, who: new Set(), scenes: new Set() });
      s.sec += est; s.who.add(a.who); s.scenes.add(scene);
    }
  });
  return { time, stand, trails };
}

// ---------------------------------------------------------------- geometry helpers
const boundsOf = A => A.reduce((m, a) => [Math.min(m[0], a[0]), Math.min(m[1], a[1]), Math.max(m[2], a[2]), Math.max(m[3], a[3])], [1e9, 1e9, -1e9, -1e9]);
const near = (A, x, z, d) => x > A[0] - d && x < A[2] + d && z > A[1] - d && z < A[3] + d;
// Outline of the union of rectangles, as one polygon.
function outline(edges) {
  const key = (x, z) => `${r3(x)},${r3(z)}`, left = edges.map(e => [[e.x0, e.z0], [e.x1, e.z1]]);
  if (!left.length) return [];
  const poly = left.shift();
  while (left.length) {
    const end = key(...poly[poly.length - 1]), i = left.findIndex(e => key(...e[0]) === end || key(...e[1]) === end);
    if (i < 0) break;
    const [e] = left.splice(i, 1); poly.push(key(...e[0]) === end ? e[1] : e[0]);
  }
  poly.pop(); return poly;
}
// Square metres a body can stand on.
function walkable(L) {
  const A = boundsOf(L.areas), c = 0.2; let n = 0;
  for (let x = A[0] + c / 2; x < A[2]; x += c) for (let z = A[1] + c / 2; z < A[3]; z += c) if (free(L, x, z, T.bodyM)) n++;
  return n * c * c;
}
const overlap = (b, box) => {
  const [x0, z0, x1, z1] = b.length === 3 ? [b[0] - b[2], b[1] - b[2], b[0] + b[2], b[1] + b[2]] : b;
  return Math.max(0, Math.min(x1, box[3]) - Math.max(x0, box[0])) * Math.max(0, Math.min(z1, box[5]) - Math.max(z0, box[2]));
};
const propBox = p => { const c = Math.abs(Math.cos(p.yaw)), s = Math.abs(Math.sin(p.yaw)), w = (p.size[0] * c + p.size[2] * s) / 2, d = (p.size[0] * s + p.size[2] * c) / 2; return [p.at[0] - w, p.at[1], p.at[2] - d, p.at[0] + w, p.at[1] + p.size[1], p.at[2] + d]; };
const solidBox = s => s.box || [s.cyl[0] - s.cyl[3], s.cyl[1], s.cyl[2] - s.cyl[3], s.cyl[0] + s.cyl[3], s.cyl[1] + s.cyl[4], s.cyl[2] + s.cyl[3]];

// Surface area of each material near the play area.
function coverage(g, A) {
  const out = {};
  for (const b of g.bufs.values()) {
    let sum = 0; const P = b.p;
    for (let t = 0; t < b.i.length; t += 3) {
      const i = b.i[t] * 3, j = b.i[t + 1] * 3, k = b.i[t + 2] * 3;
      if (!near(A, (P[i] + P[j] + P[k]) / 3, (P[i + 2] + P[j + 2] + P[k + 2]) / 3, 8)) continue;
      const ux = P[j] - P[i], uy = P[j + 1] - P[i + 1], uz = P[j + 2] - P[i + 2], vx = P[k] - P[i], vy = P[k + 1] - P[i + 1], vz = P[k + 2] - P[i + 2];
      sum += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    }
    if (sum >= 0.5) out[b.key] = Math.round(sum * 10) / 10;
  }
  return Object.fromEntries(Object.entries(out).sort((a, b) => b[1] - a[1]));
}

function skyName(o, src) {
  if (!o) return null;
  if (o.kind !== 'atmos') return o.kind;
  const all = [...src.matchAll(/^ {2}(\w+): \{ top: '(#\w+)', hor: '(#\w+)', sun: '(#\w+)'/gm)], m = all.find(m => m[2] === o.top) || all.find(m => m[4] === o.sun);
  return m ? m[1] : 'custom';
}

// ---------------------------------------------------------------- one variant
async function variant(id, v, ctx) {
  const key = `${id}:${v}`, L = LAYOUTS[id], A = boundsOf(L.areas), { three: THREE, dress } = await gfx();
  const { k, R } = await record(id, v);
  const hex = c => '#' + new THREE.Color(c[0], c[1], c[2]).getHexString();
  const u = ctx.use[key] || { scenes: [], spawns: [], spots: [], games: [], effects: [], moves: [] };
  const tm = ctx.time.stages[key] || { sec: 0, est: 0 };
  const ex = [EXTRA[id] || {}, EXTRA[key] || {}], extra = f => ex.flatMap(e => e[f] || []);
  const indoor = !!R.shell || key === 'tunnel:road' || id === 'car', H = k.h && k.h < 20 ? k.h : L.ceil || 0;
  const y = (x, z) => k.floorAt(x, z), lift = o => (o.pos ? { ...o, pos: [o.pos[0], y(o.pos[0], o.pos[2]), o.pos[2]] } : o);
  const materials = coverage(k.g, A);
  k.bare = true; dress.dress(k);

  // openings
  const openings = [...R.openings, ...extra('openings')];
  for (const p of R.props) if (p.id === 'hatch') openings.push({ kind: 'hatch', at: p.at, yaw: p.yaw, w: p.size[0], h: p.size[1], sill: 0 });
  for (const o of openings) {
    if (o.kind === 'glazing') {
      // face into the room
      const n = facing(o.yaw), probe = s => inside(L, o.at[0] + n[0] * s, o.at[2] + n[2] * s);
      if (probe(1) && probe(-1)) o.partition = true; else if (!probe(1) && probe(-1)) o.yaw += Math.PI;
      if (o.yaw > Math.PI + 1e-6) o.yaw -= 2 * Math.PI;
    }
    if (o.inner && !indoor) { delete o.inner; o.exterior = true; }
  }
  const outOpen = openings.filter(o => !o.exterior || near(A, o.at[0], o.at[2], 6) && o.at[1] < 6).map(o => ({ kind: o.kind, at: [o.at[0], o.at[2]], yaw: o.yaw, normal: facing(o.yaw), w: o.w, h: o.h, sill: o.sill, ...Object.fromEntries(Object.entries(o).filter(([f]) => !['kind', 'at', 'yaw', 'w', 'h', 'sill'].includes(f))) }));
  const portals = indoor ? openings.filter(o => (o.kind === 'window' || o.kind === 'glazing') && !o.inner && !o.partition).map(o => ({ pos: [o.at[0], o.sill + o.h / 2, o.at[2]], normal: facing(o.yaw), size: [o.w, o.h], up: [0, 1, 0] })) : [];

  // lights. The old bake falls off as i*bake/(1+f*d^2); this is the inverse-square intensity that matches it at 2.5 m.
  const bake = k.look.bake ?? 3, D2 = 6.25;
  const glow = k.g.bufs.get('glow'), glowNear = l => { if (!glow) return false; for (let i = 0; i < glow.p.length; i += 3) if (Math.abs(glow.p[i] - l.x) < 1 && Math.abs(glow.p[i + 2] - l.z) < 1.3 && glow.p[i + 1] - l.y > -0.3 && glow.p[i + 1] - l.y < 1.3) return true; return false; };
  const lights = k.lamps.filter(l => near(A, l.x, l.z, 40)).map((l, i) => {
    const f = R.lamps.get(l) || {}, I = l.i * bake * D2 / (1 + D2 * (l.f ?? 0.35));
    const o = { id: `l${i}`, type: 'point', pos: [l.x, l.y, l.z], color: l.c.map(r3), intensity: I, range: l.r * 1.5, fixture: f.fixture || 'fill' };
    if (f.fixture === 'panel') Object.assign(o, { type: 'area', pos: [f.src[0], f.src[1] - 0.05, f.src[2]], dir: [0, -1, 0], size: f.size, up: [0, 0, 1], intensity: I / (f.size[0] * f.size[1]) });
    else if (f.fixture === 'window') Object.assign(o, { type: 'area', pos: f.src.map((c, j) => c + facing(f.yaw)[j] * 0.1), dir: facing(f.yaw), size: f.size, up: [0, 1, 0], intensity: I / (f.size[0] * f.size[1]) });
    else if (f.fixture === 'pendant' || f.fixture === 'streetlamp') Object.assign(o, { type: 'spot', pos: f.src, dir: [0, -1, 0], angle: 1.1, penumbra: 0.6 });
    else if (!f.fixture) {
      const d = q => Math.hypot(q[0] - l.x, q[2] - l.z);
      const fire = k.flames.find(q => d(q) < 1.5 + q[3] * 3.5 && l.c[2] < l.c[0] * 0.3);
      const scr = R.signs.find(s => (s.tv || s.e > 0.8 || s.kind === 'bottles') && d(s.at) < 1.8 && Math.abs(s.at[1] - l.y) < 1);
      const win = openings.find(q => q.kind === 'glazing' && Math.abs((l.x - q.at[0]) * Math.sin(q.yaw) + (l.z - q.at[2]) * Math.cos(q.yaw)) < 2);
      const fix = R.props.find(p => /chand|lamp|quantum|memchair|darkchair|protochair|pod|cruiser|flat$/.test(p.id) && d(p.at) < 1.6);
      const brain = k.group.children.some(q => q.isPoints && d(q.position.toArray()) < 1);
      o.fixture = fire ? 'fire' : fix ? (fix.id === 'flat' ? 'screen' : fix.id === 'cruiser' ? 'strobe' : fix.id) : brain ? 'hologram' : scr ? (scr.kind === 'bottles' ? 'backbar' : 'screen') : win ? 'window' : glowNear(l) ? 'bulb' : 'fill';
    }
    o.old = { pos: [r2(l.x), r2(l.y), r2(l.z)], i: l.i, r: l.r, f: l.f, noReal: l.noReal };
    return o;
  });

  const sky0 = R.sky[0], sname = skyName(sky0, ctx.skySrc);
  const sun = k.look.sun ? { dir: norm(k.look.sun[2]), color: k.look.sun[0], intensity: k.look.sun[1] } : false;
  const sky = sky0 ? { preset: SKY[sname] || (k.night || !k.look.out ? 'night' : 'clear'), zenith: sky0.top, horizon: sky0.hor, ground: sky0.bot, intensity: k.look.envI, old: { name: sname, ...sky0 } } : false;

  // colliders, with the height of whatever stands in each block
  const things = [...R.props.filter(p => !p.layer && p.id !== 'kit:rug').map(p => ({ id: p.id, box: propBox(p) })), ...extra('landmarks').map(l => ({ id: l.id, box: l.box })), ...R.solids.map(s => ({ id: 'solid:' + s.mat, box: solidBox(s) }))];
  const colliders = L.blocks.map(b => {
    const area = b.length === 3 ? 4 * b[2] * b[2] : (b[2] - b[0]) * (b[3] - b[1]);
    const foot = t => (t.box[3] - t.box[0]) * (t.box[5] - t.box[2]);
    const hits = things.map(t => ({ ...t, o: overlap(b, t.box) })).filter(t => (t.o > area * 0.15 || (t.o > 0.04 && t.o > foot(t) * 0.4)) && t.box[1] < 1.2 && t.box[4] > 0.2 && foot(t) < Math.max(area * 6, 4));
    const part = openings.find(q => q.partition && overlap(b, [q.at[0] - 0.5, 0, q.at[2] - 0.5, q.at[0] + 0.5, 1, q.at[2] + 0.5]) > 0);
    if (part) hits.push({ id: 'glazing', box: [0, 0, 0, 0, part.h, 0], o: area });
    const h = Math.min(H || 20, Math.max(0, ...hits.map(t => t.box[4]))) || 1, holds = [...new Set(hits.sort((p, q) => q.o - p.o).map(t => t.id))].slice(0, 3);
    return b.length === 3 ? { type: 'cyl', c: [b[0], h / 2, b[1]], r: b[2], h, holds } : { type: 'box', c: [(b[0] + b[2]) / 2, h / 2, (b[1] + b[3]) / 2], h: [(b[2] - b[0]) / 2, h / 2, (b[3] - b[1]) / 2], yaw: 0, holds };
  });

  const cameras = {};
  if (k.vista) cameras.vista = { pos: k.vista.pos, target: k.vista.at, fov: 55 };
  (k.twoShot?.shots || []).forEach((s, i) => { cameras['two' + i] = { pos: s.pos, target: s.at, fov: s.fov || 45 }; });
  if (id === 'lab' && v === 'darpa') cameras.menu = { pos: [Math.sin(0.5) * 4.2, 1.5, -2 + Math.cos(0.5) * 4.2], target: [0, 1.2, -2], fov: 50 };

  const fx = [...R.fx.map(({ at, ...f }) => ({ ...f, pos: at })), ...k.flames.map(([x, yy, z, s]) => ({ name: 'fire', pos: [x, yy, z], scale: s })), ...k.steam.map(p => ({ name: 'steam', pos: p }))];
  k.group.traverse(o => {
    if (o.isPoints) fx.push({ name: 'brain', pos: o.position.toArray(), hidden: !o.visible || undefined });
    if (o.geometry?.type === 'TubeGeometry') { const p = o.geometry.parameters.path.points; fx.push({ name: 'ribbon', pos: p[0].toArray(), path: p.map(q => q.toArray()), color: '#' + o.material.color.clone().multiplyScalar(1 / Math.max(1, o.material.color.r, o.material.color.g, o.material.color.b)).getHexString() }); }
  });

  // props near the play area one by one; the far scatter as compact rows
  const reach = indoor ? 4 : 12, props = [], scatter = {};
  for (const p of R.props) {
    const big = Math.max(...p.size) > 60 || (/front|house/.test(p.id) && near(A, p.at[0], p.at[2], 30));
    if (near(A, p.at[0], p.at[2], reach) || big) { const { at, ...rest } = p; props.push({ id: p.id, pos: at, ...rest }); }
    else (scatter[p.id] ||= []).push([...p.at, p.yaw, p.size[1]]);
  }
  const solids = R.solids.filter(s => { const b = solidBox(s), d = [b[3] - b[0], b[4] - b[1], b[5] - b[2]].sort((p, q) => q - p); return d[0] > (indoor ? 0.4 : 1.5) && d[1] > (indoor ? 0.15 : 0.8) && near(A, (b[0] + b[3]) / 2, (b[2] + b[5]) / 2, indoor ? 1 : 15); });

  const marks = Object.fromEntries(Object.entries(L.marks).map(([m, [x, z, yaw]]) => [m, { pos: [x, y(x, z), z], yaw }]));
  const standing = (ctx.stand[key] || []).filter(s => s.sec >= 1).sort((a, b) => b.sec - a.sec).map(s => ({ pos: [s.x, y(s.x, s.z), s.z], yaw: s.yaw, pose: s.pose, sec: s.sec, who: [...s.who], scenes: [...s.scenes] }));
  const seats = []; for (const s of k.seats) { const i = seats.findIndex(q => Math.hypot(q.x - s.x, q.z - s.z) < 0.05); if (i >= 0) seats.splice(i, 1); seats.push(s); }
  const seatOut = seats.map(s => {
    const m = Object.entries(L.marks).find(([, q]) => Math.hypot(q[0] - s.x, q[1] - s.z) < 0.8);
    const p = R.props.find(q => Math.hypot(q.at[0] - s.x, q.at[2] - s.z) < 0.5 && /chair|stool|recliner|couch|sofa|arm|lounge/.test(q.id));
    return { pos: [s.x, y(s.x, s.z) + 0.47 + s.y, s.z], yaw: m ? m[1][2] : p?.yaw, lift: s.y, swivel: s.swivel || undefined, mark: m?.[0], prop: p?.id || { train: 'bench', diner: 'booth', car: 'carseat' }[id] };
  });
  for (const p of R.props) if (/memchair|darkchair/.test(p.id) && id === 'lab') seatOut.push({ pos: [p.at[0], p.at[1] + 0.66, p.at[2]], yaw: p.yaw, lift: 0, mark: 'seat', prop: p.id, recline: true });
  const paths = (ctx.trails[key] || []).filter(t => t.pts.length > 1).map(t => ({ points: t.pts, width: 1.0 }));
  for (const r of L.routes || []) paths.push({ points: r, width: 1.2 });
  for (const g of u.games) if (g.cfg.to) { const s = u.spawns.find(q => q.scene === g.scene && q.role === 'player'), [x, z] = mark(L, g.cfg.to); paths.push({ points: [[s.pos[0], s.pos[2]], ...findPath(L, s.pos[0], s.pos[2], x, z)], width: 1.0 }); }

  const pad = R.shell?.pad ?? 0, tiles = k.tiles(pad), footprint = tiles.length === 1 ? tiles[0] : tiles;
  const [recipe, style, era] = STYLE_V[key] || STYLE[id] || [null, null, 'modern'];
  const used = new Set([...u.spawns.map(s => s.mark), ...u.spots.map(s => s.mark), ...u.moves.map(m => m.to)]);
  const layout = {
    recipe: recipe || undefined, style: style || undefined, era, seed: key, footprint, y: 0, height: H || undefined,
    openings: outOpen.filter(o => !o.exterior && !o.partition).map(o => ({ kind: o.kind === 'glazing' ? 'window' : o.kind, at: o.at, w: o.w, h: o.h, sill: o.sill })),
    blocks: L.blocks.map(b => (b.length === 3 ? { at: [b[0], b[1]], r: b[2] } : b)),
    keepClear: [...standing.filter(s => s.pose === 'stand' || s.pose === 'work').map(s => ({ at: [s.pos[0], s.pos[2]], r: 0.7 })), ...u.spots.map(s => ({ at: s.mark, r: 0.7 })), ...(u.coop?.sites || []).map(at => ({ at, r: 0.7 }))],
    paths, avoid: ['#weapon'], marks: Object.fromEntries(Object.entries(marks).filter(([m]) => used.has(m) || m === 'start').map(([m, q]) => [m, q.pos])),
    existing: props.filter(p => !p.layer && p.size[1] > 0.3 && p.pos[1] < 0.5 && !/front|tower|house/.test(p.id)).map(p => ({ id: p.id, pos: p.pos, size: p.size, yaw: p.yaw, top: p.top })),
  };

  const spots = {};
  for (const [n, s] of Object.entries(k.spots)) spots[n] = n === 'screen' ? { pos: s.slice(0, 3), yaw: s[3], size: s.slice(4) } : s.isObject3D ? { pos: s.position.toArray() } : Array.isArray(s[0]) || s[0]?.isObject3D ? { pos: s[0].position.toArray() } : { pos: s };
  const flags = Object.fromEntries(['torch', 'tight', 'sway', 'frozen', 'float', 'fixedCam', 'hideP', 'umbrellas', 'open', 'night', 'reveal'].filter(f => k[f]).map(f => [f, k[f]]));

  return rnd({
    kind: 'light-scene', v: 1, id: `${id}_${v}`, set: id, variant: v, indoor,
    time: { sec: tm.est, auto: tm.sec, talk: tm.talk || 0, walk: tm.walk || 0, action: tm.action || 0 },
    bounds: [A[0], 0, A[1], A[2], H || 4, A[3]],
    shell: R.shell ? { height: R.shell.h, pad, footprint, floor: R.shell.floor, wall: R.shell.wall, ceiling: R.shell.ceil, trim: R.shell.trim, wainscot: R.shell.wains,
      walls: R.shell.edges.map(e => ({ from: [e.x0, e.z0], to: [e.x1, e.z1], yaw: e.ry, open: e.open || undefined })) } : undefined,
    openings: outOpen, portals, lights, sun, sky, marks: Object.fromEntries(Object.entries(marks).filter(([m]) => used.has(m) || m === 'start')), colliders, cameras, fx,
    spawns: u.spawns.map(lift), spots: u.spots.map(lift), standing, seats: seatOut, moves: u.moves,
    crowd: { count: k.crowd || 0, extras: k.extras.map(e => ({ pos: [e.x, y(e.x, e.z) + (e.lift || 0), e.z], yaw: e.yaw, pose: e.pose || undefined, body: e.body, walk: e.walk, clip: e.clip })) },
    scenes: u.scenes, games: u.games, effects: u.effects, coop: u.coop,
    anchors: spots, gaze: k.gaze, flags, lifts: k.lifts.length ? k.lifts : undefined, camAreas: k.camAreas, wheel: k.wheel, layers: Object.keys(k.layers).length ? Object.keys(k.layers) : undefined, ambience: k.amb,
    landmarks: extra('landmarks').length ? extra('landmarks') : undefined,
    coverage: materials, props, scatter: Object.keys(scatter).length ? scatter : undefined, solids, signs: R.signs.map(({ at, ...s }) => ({ ...s, pos: at })), scenery: R.scenery.map(({ at, ...s }) => ({ ...s, pos: at })),
    old: k.look, layout,
  });
}

// ---------------------------------------------------------------- journeys and dives
async function courses(time) {
  const { course, kit, three: THREE, quality } = await gfx();
  const out = [];
  kit.Kit.prototype.finish = async function () { this.static = new THREE.Group(); return this; };
  for (const ch of await chapters()) for (const sc of ch.scenes) for (const st of sc.steps) {
    if (st.engine !== 'run' && st.engine !== 'map') continue;
    const E = makeEngine(st, {}), R = { q: quality.QUALITY.high, cam: new THREE.PerspectiveCamera(), setLook: async () => {}, add() {}, setLamps() {}, setClip() {} };
    const tm = time.stages[`${st.engine === 'run' ? 'course' : 'mind'}:${st.id}`] || {};
    const base = { id: st.id, title: st.title, scene: `${ch.n}.${sc.id}`, cfg: st.cfg, time: { sec: tm.est || 0, auto: tm.sec || 0 }, player: sc.play.look };
    if (st.engine === 'map') { out.push(rnd({ ...base, kind: 'mind', radius: E.R, spawn: [0, 0, 0], fragments: E.bits.map(b => ({ pos: [b.x, 0, b.z], fake: b.fake || undefined, order: b.seq })), camera: { offset: [0, 17, 13], fov: 55 } })); continue; }
    const cv = await new course.CourseView(R, {}).load(E, sc.play.look), step = E.M.v * 2, line = [];
    for (let s = 0; s <= E.len + step - 1; s += step) line.push([E.cx(s), cv.y0, -s]);
    const [back, up, look] = { car: [7.5, 2.8, 8], foot: [4.2, 2.1, 6], heli: [17, 5, 20], kayak: [5.5, 2.2, 8], line: [10, 2.5, 20] }[st.cfg.mode];
    out.push(rnd({ ...base, kind: 'course', theme: st.cfg.course, mode: st.cfg.mode, length: E.len, halfWidth: E.M.w, speed: E.M.v, spawn: [0, cv.y0, 0], centreline: line,
      vehicle: st.cfg.mode === 'car' ? st.cfg.car || 'sedan' : { heli: 'heli', kayak: 'kayak' }[st.cfg.mode], sky: st.cfg.snow ? 'snow' : cv.th.sky, road: cv.th.road, ground: cv.th.ground, obstacles: cv.th.obs, pickup: cv.th.pick,
      obstacleCount: E.items.filter(i => i.k === 'o').length, lights: cv.K.lamps.length, camera: { back, up, look, fov: 62 }, old: cv.K.look }));
  }
  return out.sort((a, b) => b.time.sec - a.time.sec);
}

export async function exportSets(only) {
  const ctx = { ...(await observe()), use: await usage(), skySrc: fs.readFileSync(new URL('../../../games/recursion/js/gfx/looks.js', import.meta.url), 'utf8') };
  const { kit } = await gfx();
  const keys = [...new Set([...Object.keys(ctx.time.stages).filter(k => ctx.time.stages[k].kind === 'set'), ...Object.keys(ctx.use)])];
  const bySet = {};
  for (const key of keys) { const [id, v] = key.split(':'); if (!only || only.includes(id)) (bySet[id] ||= []).push(v); }
  const sets = [];
  for (const [id, vs] of Object.entries(bySet)) {
    const L = LAYOUTS[id], tm = ctx.time.sets[id] || { sec: 0, est: 0 }, variants = {};
    for (const v of vs) variants[v] = await variant(id, v, ctx);
    const used = {};
    for (const v of Object.values(variants)) for (const [m, list] of [['spawn', v.spawns], ['spot', v.spots]]) for (const s of list) if (s.mark) (used[s.mark] ||= new Set()).add(m);
    sets.push({ id, time: rnd({ sec: tm.est, auto: tm.sec, talk: tm.talk || 0, walk: tm.walk || 0, action: tm.action || 0 }),
      collision: rnd({ areas: L.areas, outline: outline(kit.Kit.prototype.edges(0, L.areas)), blocks: L.blocks, ceiling: L.ceil || null, bodyRadius: T.bodyM, walkableM2: walkable(L), routes: L.routes }),
      marks: rnd(Object.fromEntries(Object.entries(L.marks).map(([m, [x, z, yaw]]) => [m, { pos: [x, 0, z], yaw, raw: [x, z, yaw], used: [...(used[m] || [])] }]))),
      variants });
  }
  sets.sort((a, b) => b.time.sec - a.time.sec);
  return { sets, courses: only ? [] : await courses(ctx.time), time: ctx.time };
}

export const NOTE = 'Generated by tests/recursion/v2/sets.mjs. Metres, +y up, yaw in radians (0 faces +z). time.sec is estimated seconds on screen, time.auto the autopilot. ' +
  'collision is the game\'s own layout and must not change. Each variant follows the light-scene shape; `layout` follows build\'s dress description. ' +
  'Openings: `at` is [x,z] on the wall, normal points into the room, sill is the bottom edge. Light intensities approximate the old bake; `old` keeps the original values. ' +
  'Per-variant marks are those the variant uses. standing: where people spend time in conversation. seats: pos is the seat surface. props with id kit:* are procedural fittings. scatter rows: [x,y,z,yaw,height]. coverage: square metres of each old surface near the play area.';

if (isMain(import.meta.url)) {
  const only = arg('only')?.split(','), { sets, courses: cs } = await exportSets(only);
  const log = console.log; console.log = () => {};
  for (const s of sets) write(`sets/${s.id}.json`, s);
  console.log = log; log(`wrote ${sets.length} files in sets/`);
  if (!only) {
    write('sets/index.json', { note: NOTE, sets: sets.map((s, i) => ({ rank: i + 1, id: s.id, file: `${s.id}.json`, ...s.time, indoor: Object.values(s.variants)[0].indoor,
      variants: Object.values(s.variants).map(v => ({ id: v.variant, sec: v.time.sec, scenes: v.scenes.map(q => q.scene), lights: v.lights.length, openings: v.openings.length, props: v.props.length })) })) });
    write('courses.json', { note: 'Generated by tests/recursion/v2/sets.mjs. Journeys run toward -z; centreline samples the road centre.', courses: cs });
  }
}
