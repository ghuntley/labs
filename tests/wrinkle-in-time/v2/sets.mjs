#!/usr/bin/env node
// Exports every set's layout for offline tools: collision, walkable area, marks, spawns, lights,
// openings, cameras, terrain, placed props and time on screen.
//   node tests/wrinkle-in-time/v2/sets.mjs [--grid 96]
// Writes inventory/sets/<set>.json and inventory/sets/index.json. See README.md for the format.
// Top-level `bounds`, `marks`, `colliders`, `lights`, `portals`, `cameras`, `fx`, `sun`, `sky` follow the
// kit's light scene description; `layout` follows the kit's build dressing description.
import { mod, models, write, isMain, scenes, commands, plain, round, linear } from './lib.mjs';
import { measure, lookKey } from './screentime.mjs';

const { buildLayout, SET_NAMES } = await mod('js/places.js');
const { Layout } = await mod('js/world.js');
const { lookFor } = await mod('js/looks.js');
const { SKIES } = await mod('js/gfx/baked.js');
const { dress } = await mod('js/dressing.js');
const { course } = await mod('js/engines.js');
const { T } = await mod('js/tuning.js');
const KIT = models();

// Record what the layout builder forgets: wall openings, room shells and which prop owns a collider.
const fresh = () => ({ walls: [], gaps: [], shells: [], owner: new Map() });
let rec = fresh();
const P = Layout.prototype, orig = { wall: P.wall, shell: P.shell, put: P.put, box: P.box, cyl: P.cyl };
P.wall = function (mat, x0, z0, x1, z1, h, o = {}) {
  const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
  rec.walls.push({ mat, from: [x0, z0], to: [x1, z1], h, t: o.t ?? 0.2, tint: linear(o.tint), dado: o.dado, trim: linear(o.trim), crown: linear(o.crown) });
  for (const [c, w, gh = 2.3] of o.gaps || []) rec.gaps.push({ at: alongX ? [c, z0] : [x0, c], w, h: gh, alongX });
  return orig.wall.call(this, mat, x0, z0, x1, z1, h, o);
};
P.shell = function (x0, x1, z0, z1, h, o = {}) {
  rec.shells.push({ wall: o.wall || 'plaster', tint: linear(o.tint), floorTint: linear(o.ftint), ceiling: o.ceil === false ? null : o.ceil || 'plaster', ceilingTint: linear(o.ctint ?? 0xd8d0c0), thickness: o.t ?? 0.2, open: Object.keys(o.gaps || {}).filter(k => o.gaps[k] === null) });
  return orig.shell.call(this, x0, x1, z0, z1, h, o);
};
const own = (L, n, info) => { for (let i = n; i < L.solids.length; i++) rec.owner.set(L.solids[i], info); };
P.put = function (m, x, z, o = {}) { const n = this.solids.length, it = orig.put.call(this, m, x, z, o); own(this, n, { of: m, h: (KIT[m]?.hi[1] ?? 1) * it.s }); return it; };
P.box = function (mat, x, y, z, w, h, d, o = {}) { const n = this.solids.length, r = orig.box.call(this, mat, x, y, z, w, h, d, o); own(this, n, { of: mat, h }); return r; };
P.cyl = function (mat, x, y, z, r, h, o = {}) { const n = this.solids.length, q = orig.cyl.call(this, mat, x, y, z, r, h, o); own(this, n, { of: mat, h }); return q; };
const scatter = P.scatter;
P.scatter = function (...a) {
  const n = this.solids.length, i0 = this.items.length; scatter.apply(this, a);
  for (const s of this.solids.slice(n)) { const it = this.items.slice(i0).find(i => i.x === s.x && i.z === s.z); if (it) rec.owner.set(s, { of: it.m, h: (KIT[it.m]?.hi[1] ?? 1) * it.s }); }
};
function build(set, look) { rec = fresh(); const L = buildLayout(set, look); L.rec = rec; return L; }

// Suggested kit style and dressing recipe for each place.
const STYLE = { attic: 'victorian', home: 'georgian', school: 'midcentury', haunt: 'victorian', central: 'classical', corridor: 'utopia', dome: 'brutalist', council: 'temple', camazotz: 'suburb' };
const RECIPE = { attic: 'bedroom', kitchen: 'kitchen', parlour: 'living_room', lab: 'lab', school: 'study', office: 'office', haunt: 'kitchen', hall: 'throne_room', works: 'workshop', corridor: 'ship_corridor', cell: 'cell' };
const FXMAP = { fire: 'fire', smoke: 'smoke_column', embers: 'embers', mist: 'mist', sparkle: 'sparkles' };

const dirOf = (az, el) => [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)];
const mul = (a, b, k = 1) => a.map((v, i) => v * b[i] * k);

// The lighting the game derives from a look (mirrors gfx/sky.js and gfx/renderer.js).
export function lighting(o) {
  const info = SKIES[o.sky], az = o.az ?? 0.8, el = o.el ?? info?.el ?? 0.6, tint = linear(o.tint ?? 0xffffff), gain = o.gain ?? 1;
  const hor = info ? mul(info.hor, tint, gain) : linear(o.hor ?? 0), zen = info ? mul(info.zen, tint, gain) : linear(o.zen ?? 0);
  const sun = o.sun !== undefined ? linear(o.sun) : info ? info.sun.map(v => v + (1 - v) * 0.35) : [1, 1, 1];
  const preset = { day: 'clear', golden: 'golden', overcast: 'overcast', night: 'night' }[o.sky];
  return plain({
    sun: { dir: dirOf(az, Math.max(el, o.minEl ?? 0.16)), color: sun, intensity: (o.power ?? 2.6) * (o.sunK ?? 1), strength: o.shadowK ?? 1, range: (o.shadowR ?? 30) * 2 },
    sky: { type: o.sky, preset, zenith: linear(o.zen) || zen, horizon: linear(o.hor) || hor, ground: linear(o.ground) || hor.map(v => v * 0.35), intensity: (o.amb ?? 1) * (o.noSky ? 0.6 : 1), visible: !o.noSky,
      probe: o.ibl && `env_${o.ibl}`, probeMix: o.ibl ? o.iblK ?? 0.75 : undefined, stars: o.stars, nebula: o.neb1 && [o.neb1, o.neb2], seed: o.seed,
      bodies: o.bodies?.map(([a, e, r, c]) => ({ dir: dirOf(a, e), radius: r, color: linear(c) })), darkness: o.dark ? { dir: dirOf(...(o.darkAt || [-1.57, 0.25])), burst: o.burst || 0 } : undefined },
    ambient: { sky: linear(o.hemiC) || mul(zen, [1, 1, 1]).map((v, i) => (v + hor[i]) / 2), ground: linear(o.bounce ?? 0x302820), intensity: o.hemi ?? 0.3 },
    fog: { color: o.fog !== undefined ? linear(o.fog) : hor, density: o.dens ?? 0.004, height: o.fogY ?? 0, falloff: o.fall ?? 0.02, max: o.fogMax ?? 0.96, sun: o.fogSun ?? 0.5 },
    volumetric: o.vol, exposure: o.exp ?? 1,
    grade: { saturation: o.sat ?? 1.05, contrast: o.con ?? 1.06, vignette: o.vig ?? 0.4, shadows: o.shade || [0.96, 1, 1.06], highlights: o.high || [1.04, 1, 0.96], bloom: o.bloom ?? 0.07 },
    character: { fill: o.fill ?? 0.12, rim: o.rim ?? 0.25 },
    weather: o.weather || undefined, storm: o.storm, lightScale: o.lightK ?? 1, lamps: o.lamp ?? 1, glow: o.glowK ?? 1, window: o.pane !== undefined ? linear(o.pane).map(v => v * (o.paneK ?? 1)) : undefined,
    wind: o.wind ?? 1, leafTint: linear(o.leaf), ageing: o.age && { grime: o.age[0], streaks: o.age[1], moss: o.age[2], dust: o.age[3] },
  }, 4);
}

// Grids: row-major, x fastest, sample (i, j) at (x0 + i*step, z0 + j*step).
function grid(b, n, f) {
  const step = Math.max(b.x1 - b.x0, b.z1 - b.z0) / n, nx = Math.ceil((b.x1 - b.x0) / step - 1e-6) + 1, nz = Math.ceil((b.z1 - b.z0) / step - 1e-6) + 1, v = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) v.push(f(b.x0 + i * step, b.z0 + j * step));
  return { x0: b.x0, z0: b.z0, step, nx, nz, v };
}
const head = g => ({ x0: round(g.x0), z0: round(g.z0), step: round(g.step, 5), nx: g.nx, nz: g.nz });
const b64 = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
function heights(g) {
  let lo = Infinity, hi = -Infinity; for (const v of g.v) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const scale = Math.max(hi - lo, 1e-3) / 65535;
  return { ...head(g), type: 'u16', offset: round(lo, 4), scale, data: b64(Uint16Array.from(g.v, v => Math.round((v - lo) / scale))) };
}
const mask8 = g => ({ ...head(g), type: 'u8', scale: round(1 / 255, 6), data: b64(Uint8Array.from(g.v, v => Math.round(Math.min(1, Math.max(0, v)) * 255))) });
function bits(g) { // run lengths, starting with a run of zeros
  const rle = []; let cur = 0, n = 0;
  for (const v of g.v) { if (v === cur) n++; else { rle.push(n); cur = v; n = 1; } }
  rle.push(n); return { ...head(g), type: 'rle', rle };
}
const grow = (b, m) => ({ x0: b.x0 - m, x1: b.x1 + m, z0: b.z0 - m, z1: b.z1 + m });

function walkable(L, n) {
  const saved = L.solids.map(s => s.off);
  const inside = (x, z) => { const q = L.confine({ x, z }, 0.01); return Math.abs(q.x - x) + Math.abs(q.z - z) < 1e-3 ? 1 : 0; };
  for (const s of L.solids) s.off = true;
  const region = grid(L.bounds, n, inside);
  L.solids.forEach((s, i) => { s.off = s.tag ? true : saved[i]; }); // tagged pieces come and go
  const free = grid(L.bounds, n, inside);
  L.solids.forEach((s, i) => { s.off = saved[i]; });
  const area = g => round(g.v.reduce((a, v) => a + v, 0) * g.step * g.step, 1);
  let outline;
  if (L.shape) outline = { kind: 'rects', rects: [[-9, 0, 9, 68], [-9.5, -75, 9.5, 0], [-7, -125, 7, -75], [-26, -186, 26, -125], [0, -157, 128, -143]] };
  else if (L.path) {
    const left = [], right = [], N = 64;
    for (let i = 0; i <= N; i++) { const z = L.path.z0 + (L.path.z1 - L.path.z0) * i / N, c = L.path.x(z), w = L.path.w(z); left.push([c - w, z]); right.push([c + w, z]); }
    outline = { kind: 'polygon', points: [...left, ...right.reverse()] };
  } else if (L.circle) outline = { kind: 'circle', at: [0, 0], r: L.circle };
  else outline = { kind: 'rects', rects: [[L.bounds.x0, L.bounds.z0, L.bounds.x1, L.bounds.z1]] };
  return { outline: plain(outline), area: area(region), freeArea: area(free), bodyRadius: T.bodyRadiusM, region: bits(region), free: bits(free) };
}

function openings(L) {
  const out = [], seen = new Set();
  for (const g of L.rec.gaps) {
    const k = g.at.join(); if (seen.has(k)) continue; seen.add(k);
    const blocker = L.solids.find(s => s.tag && Math.hypot(s.x - g.at[0], s.z - g.at[1]) < 0.5);
    const pane = L.extras.find(e => e.k === 'pane' && Math.hypot(e.x - g.at[0], e.z - g.at[1]) < 0.5);
    out.push({ kind: pane ? 'glass' : 'door', at: g.at, w: g.w, h: g.h, sill: 0, axis: g.alongX ? 'z' : 'x', passable: !blocker || blocker.tag !== 'cell', tag: blocker?.tag });
  }
  for (const it of L.items) {
    if (it.prim) continue;
    const m = KIT[it.m], w = (m.hi[0] - m.lo[0]) * it.s, h = (m.hi[1] - m.lo[1]) * it.s, normal = [Math.sin(it.ry), 0, Math.cos(it.ry)];
    if (it.m === 'window') out.push({ kind: 'window', at: [it.x, it.z], w, h, sill: it.y + m.lo[1] * it.s, normal, passable: false, note: 'painted onto a solid wall in the shipped game' });
    if (it.m === 'door') out.push({ kind: 'door', at: [it.x, it.z], w, h, sill: 0, normal, passable: false, closed: true });
    if (it.m === 'stairs') out.push({ kind: 'stairs', at: [it.x, it.z], w, h, sill: 0, yaw: it.ry, passable: false });
    if (it.m === 'cavemouth') out.push({ kind: 'arch', at: [it.x, it.z], w: 8, h: 4.5, sill: 0, normal: [0, 0, -1], passable: true });
    if (it.m === 'greatarch') out.push({ kind: 'arch', at: [it.x, it.z], w, h, sill: 0, normal: normal.map(v => -v), passable: false });
  }
  for (const e of L.extras) if (e.k === 'doorway') out.push({ kind: 'arch', at: [e.x, e.z], w: 3.4, h: 4, sill: 0, normal: [Math.sin(e.ry), 0, Math.cos(e.ry)], passable: false });
  if (L.id === 'attic') out.push({ kind: 'hatch', at: [-3.6, 2.95], w: 1.5, h: 0.9, sill: 0, floor: true, passable: false, note: 'stairwell in the floor' });
  if (L.id === 'dome') out.push({ kind: 'door', at: [0, 20.5], w: 4, h: 4, sill: 0, normal: [0, 0, -1], passable: false, note: 'implied entrance' });
  return plain(out);
}

const lightsOf = L => L.lights.map((l, i) => plain({ id: `l${i}`, type: 'point', pos: [l.x, l.y, l.z], color: linear(l.color), intensity: l.i, range: l.range, decay: 1.5,
  flicker: l.flicker ? 'fire' : undefined, group: l.vision ? 'vision' : l.storm ? 'storm' : l.pulse ? 'pulse' : l.flicker ? 'fire' : 'lamps', mode: l.storm || l.pulse ? 'dynamic' : l.flicker ? 'mixed' : 'baked' }));

function staging(L, list) {
  const spawns = [], uses = {}, routes = [], games = [], spots = [];
  const use = (m, what) => { if (L.marks[m]) (uses[m] ||= new Set()).add(what); };
  for (const s of list) {
    spawns.push({ scene: s.id, who: 'meg', model: s.play.model, mark: s.play.at, player: true, pose: s.play.pose, yaw: s.play.yaw }); use(s.play.at, 'spawn');
    for (const c of s.cast) { spawns.push({ scene: s.id, who: c.who, model: c.model, mark: c.at, pose: c.pose === 'idle' ? undefined : c.pose, yaw: c.yaw }); use(c.at, 'spawn'); }
    if (s.lead) { routes.push({ scene: s.id, who: s.lead.who, marks: s.lead.path }); s.lead.path.forEach(m => use(m, 'route')); }
    for (const { c, a } of commands(s)) {
      if (c === 'show') { spawns.push({ scene: s.id, who: a[0], model: a[1], mark: a[2], later: true }); use(a[2], 'spawn'); }
      if (['go', 'move', 'put'].includes(c)) use(a[1], 'move');
      if (c === 'fx') use(a[1], 'fx:' + a[0]);
    }
    for (const st of s.steps) {
      for (const sp of st.spots || []) { spots.push({ scene: s.id, mark: sp.at, kind: sp.kind, label: sp.label }); use(sp.at, 'spot'); }
      if (st.k === 'game') {
        const c = st.cfg, g = { scene: s.id, id: st.id, kind: st.engine, title: st.title, mode: c.mode, theme: c.theme, stage: c.stage, camera: L.cams['game:' + st.id] ? 'game:' + st.id : undefined };
        for (const m of Object.values(c.stage || {})) use(m, 'stage');
        if (st.engine === 'arena') { const C = c.at || [L.arena?.x ?? 0, L.arena?.z ?? 0]; g.arena = { at: C, r: c.radius || 10 }; }
        if (st.engine === 'fly') g.course = c.course;
        games.push(g);
      }
    }
  }
  return { spawns, uses, routes, games, spots };
}

function content(L) {
  const props = [], scatter = {}, prims = [];
  for (const it of L.items) {
    if (it.prim) {
      const { prim, m, x, y, z, w, h, d, ry, tint, ...rest } = it;
      prims.push(plain({ shape: prim, material: m, c: [x, y, z], size: prim === 'box' ? [w, h, d] : undefined, h: prim === 'cyl' ? h : undefined, yaw: ry || undefined, tint: linear(tint), ...rest }));
    } else if (it.many && !it.tag && !it.rx && !it.rz) (scatter[it.m] ||= { model: it.m, shadow: it.shadow, tint: linear(it.tint), at: [] }).at.push(plain([it.x, it.y, it.z, it.ry, it.s], 2));
    else props.push(plain({ model: it.m, pos: [it.x, it.y, it.z], yaw: it.ry, scale: it.s === 1 ? undefined : it.s, pitch: it.rx, roll: it.rz, tint: linear(it.tint), tag: it.tag, shadow: it.shadow }));
  }
  return { props, scatter: Object.values(scatter), prims };
}

export function exportSet(set, list, S, n = 96) {
  const looks = [...new Set(list.map(s => s.look))], L = build(set, looks[0]), b = L.bounds;
  const st = staging(L, list), ops = openings(L);
  const y = (x, z) => L.ground(x, z);
  const marks = Object.fromEntries(Object.entries(L.marks).map(([k, m]) => [k, plain({ pos: [m.x, m.y ?? y(m.x, m.z), m.z], yaw: m.yaw ?? 0, free: m.yaw === undefined || undefined, seat: m.seat, pose: m.pose, out: m.out, odd: m.odd, uses: st.uses[k] && [...st.uses[k]], seconds: S.marks[set]?.[k] && round(S.marks[set][k], 1) })]));
  const colliders = L.solids.map(s => {
    const o = L.rec.owner.get(s) || {}, h = Math.min(o.h ?? (s.cam ? L.ceil || 4 : 1), 60), g = y(s.x, s.z);
    const c = s.r !== undefined ? { type: 'cyl', c: [s.x, g + h / 2, s.z], r: s.r, h } : { type: 'box', c: [s.x, g + h / 2, s.z], h: [s.hw, h / 2, s.hd], yaw: Math.atan2(s.s, s.c) };
    return plain({ ...c, of: o.of, tag: s.tag, blocksCamera: s.cam || undefined });
  });
  const portals = ops.filter(o => o.kind === 'window').map(o => plain({ pos: [o.at[0], o.sill + o.h / 2, o.at[1]], normal: o.normal, size: [o.w, o.h], up: [0, 1, 0] }));
  const cameras = Object.fromEntries(Object.entries(L.cams).map(([k, c]) => [k, plain({ pos: c.pos, target: c.at, fov: c.fov, portrait: c.tall && { pos: c.tall.pos, target: c.tall.at, fov: c.tall.fov }, seconds: S.cams[`${set}.${k}`] && round(S.cams[`${set}.${k}`], 1) })]));
  const rooms = L.rooms.map((r, i) => plain({ footprint: [r.x0, r.z0, r.x1, r.z1], height: r.h, floor: r.floor, style: r.dress, recipe: RECIPE[r.dress], ...L.rec.shells[i] }));

  // looks reached in this set, including changes mid-scene
  const all = [...looks]; for (const s of list) for (const c of commands(s)) if (c.c === 'look' && !all.includes(c.a[0])) all.push(c.a[0]);
  const variants = {};
  for (const lk of all) {
    const key = lookKey(set, lk), v = { look: key, seconds: round(S.looks[key] || 0, 1), ...lighting(lookFor(set, lk)) };
    if (lk !== looks[0] && looks.includes(lk)) {
      const V = build(set, lk), a = content(L), c = content(V), same = (p, q) => JSON.stringify(p) === JSON.stringify(q);
      if (!same(lightsOf(L), lightsOf(V))) v.lights = lightsOf(V);
      if (!same(L.crowd, V.crowd)) v.crowd = plain(V.crowd);
      if (!same(extras(L), extras(V))) v.extras = extras(V);
      if (!same(shafts(L), shafts(V))) v.shafts = shafts(V);
      if (!same(a, c)) { const old = new Set(a.props.map(p => JSON.stringify(p))); v.addProps = c.props.filter(p => !old.has(JSON.stringify(p))); }
      if (!same(L.focus, V.focus)) v.focus = plain([V.focus.x, V.focus.y, V.focus.z]);
      if (V.speed !== L.speed) v.speed = V.speed;
    }
    variants[lk] = v;
  }

  let terrain;
  if (L.terrain) {
    const t = L.terrain, size = t.size ?? 1600, cx = t.cx ?? 0, cz = t.cz ?? 0, ix = t.inner ?? 120, iz = t.innerZ ?? ix;
    const near = { x0: cx - ix, x1: cx + ix, z0: cz - iz, z1: cz + iz }, far = { x0: cx - size, x1: cx + size, z0: cz - size, z1: cz + size };
    const { mask, tintA, tintB, tintR, ...rest } = t;
    terrain = { ...plain(rest), far: t.far || 'aerial', tintA: linear(tintA), tintB: linear(tintB), tintR: linear(tintR),
      play: heights(grid(grow(b, 4), n, y)), near: heights(grid(near, n, L.height)), distant: heights(grid(far, 64, L.height)), maskB: mask && mask8(grid(near, n, mask)) };
  }
  let grass;
  if (L.grass) { const { mask, color, tip, ...g } = L.grass; const gb = { x0: g.cx - g.span / 2, x1: g.cx + g.span / 2, z0: g.cz - g.spanZ / 2, z1: g.cz + g.spanZ / 2 }; grass = { ...plain(g), color: linear(color), tip: linear(tip), mask: mask && mask8(grid(gb, 64, mask)) }; }
  const D = dress(L, k => KIT[k]);
  const keepClear = [...(L.keepClear || []).map(([x, z, r]) => ({ at: [x, z], r })), ...st.games.filter(g => g.arena).map(g => ({ ...g.arena, why: 'arena ' + g.id }))];
  const top = L.ceil || 20, first = variants[looks[0]];
  const inRoom = (r, p) => p[0] >= r.footprint[0] - 0.3 && p[0] <= r.footprint[2] + 0.3 && p[1] >= r.footprint[1] - 0.3 && p[1] <= r.footprint[3] + 0.3;
  const block = c => (c.type === 'cyl' ? { at: [c.c[0], c.c[2]], r: c.r } : (e => [c.c[0] - e[0], c.c[2] - e[1], c.c[0] + e[0], c.c[2] + e[1]])([Math.abs(Math.cos(c.yaw)) * c.h[0] + Math.abs(Math.sin(c.yaw)) * c.h[2], Math.abs(Math.sin(c.yaw)) * c.h[0] + Math.abs(Math.cos(c.yaw)) * c.h[2]]));
  const layout = rooms.map((r, i) => plain({ recipe: r.recipe, seed: `${set}-${i}`, footprint: r.footprint, y: 0, height: r.height,
    openings: ops.filter(o => inRoom(r, o.at)).map(o => ({ kind: o.kind === 'glass' ? 'window' : o.kind === 'stairs' ? 'open' : o.kind, at: o.at, w: o.w, h: o.h, sill: o.sill })),
    blocks: colliders.filter(c => !c.blocksCamera && inRoom(r, [c.c[0], c.c[2]])).map(block), keepClear: keepClear.filter(k => inRoom(r, k.at)),
    marks: Object.fromEntries(Object.entries(marks).filter(([, m]) => inRoom(r, [m.pos[0], m.pos[2]])).map(([k, m]) => [k, m.pos])) }));
  const time = S.sets[set];
  const rank = Object.entries(S.sets).sort((p, q) => q[1].seconds - p[1].seconds).findIndex(([k]) => k === set) + 1;

  return {
    kind: 'game-layout', v: 1, game: 'wrinkle-in-time', id: set, seed: L.seed, indoor: L.indoor, style: STYLE[set],
    bounds: [b.x0, 0, b.z0, b.x1, top, b.z1],
    screen: { rank, seconds: round(time.seconds, 1), share: round(time.seconds / S.total), modes: plain(time.modes, 1), scenes: time.scenes,
      dwell: Object.entries(S.dwell[set] || {}).filter(([, t]) => t >= 2).sort((p, q) => q[1] - p[1]).slice(0, 60).map(([k, t]) => [...k.split(',').map(Number), round(t, 1)]) },
    play: plain({ surface: L.surface, ambience: L.amb, ceiling: L.ceil, cameraDistance: L.camDist, speed: L.speed, reach: L.reach, floating: L.float, flat: L.flat, vision: L.vision, focus: L.focus && [L.focus.x, L.focus.y, L.focus.z], core: L.core && [L.core.x, L.core.z], cave: L.cave && { ...L.cave, enterZ: L.caveAt }, via: L.via, pads: L.pads, tags: L.tags, ballAt: L.ballAt }),
    flight: L.flight && plain({ ...L.flight, span: [T.flySpanX, T.flySpanY], path: Array.from({ length: 53 }, (_, i) => { const c = course(L.flight.course, L.flight.len * i / 52, L.flight.len); return [c.x, c.y, c.z]; }) }, 1),
    walkable: walkable(L, Math.min(160, Math.max(n, Math.round(Math.max(b.x1 - b.x0, b.z1 - b.z0) / 0.25)))),
    colliders, marks, spawns: st.spawns, routes: st.routes, spots: st.spots, games: st.games, keepClear,
    openings: ops, portals, rooms, walls: plain(L.rec.walls),
    ceiling: L.ceilAt && heights(grid(b, 32, L.ceilAt)),
    lights: lightsOf(L), sun: first.sun, sky: first.sky, default: looks[0], variants, cameras,
    fx: L.emitters.map(e => plain({ name: FXMAP[e.kind] || e.kind, game: e.kind, pos: [e.x, e.y, e.z], scale: e.s, color: linear(e.color) })),
    shafts: shafts(L),
    extras: extras(L), terrain, grass, water: L.water && plain({ ...L.water, color: linear(L.water.color), shallow: linear(L.water.shallow) }),
    crowd: plain(L.crowd), ...content(L),
    dressing: { props: D.props.map(p => plain([p.m, p.x, p.y, p.z, p.ry, p.s], 2)), decals: D.decals.length },
    layout,
  };
}
const shafts = L => L.extras.filter(e => e.k === 'shaft').map(e => plain({ type: 'shaft', pos: [e.x, e.y, e.z], target: [e.tx, e.ty, e.tz], radius: e.r, color: linear(e.color), intensity: e.a }));
function extras(L) { return L.extras.filter(e => e.k !== 'shaft').map(({ k, color, tint, ...e }) => plain({ kind: k, ...e, color: linear(color), tint: linear(tint) })); }

export async function main() {
  const i = process.argv.indexOf('--grid'), n = i > 0 ? +process.argv[i + 1] : 96;
  const S = await measure(), all = await scenes(), index = [];
  for (const set of SET_NAMES) {
    const d = exportSet(set, all.filter(s => s.set === set), S, n);
    write(`sets/${set}.json`, d);
    index.push({ id: set, file: `${set}.json`, rank: d.screen.rank, seconds: d.screen.seconds, indoor: d.indoor, variants: Object.keys(d.variants), scenes: d.screen.scenes });
  }
  index.sort((a, b) => a.rank - b.rank);
  write('sets/index.json', { game: 'wrinkle-in-time', total: round(S.total, 1), sets: index });
  console.log(`sets: ${index.length}`);
}
if (isMain(import.meta.url)) await main();
