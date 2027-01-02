// Exports every set and route as data an offline tool can read.
//   node tests/snow-crash/v2/sets.mjs [--out dir] [--only name,name]
//
// inventory/sets/index.json      one row per set variant and route type, most seen first
// inventory/sets/<id>.json       a fixed set, in the shape of the kit's light scene
//                                (lights, sun, sky, portals, marks, colliders, cameras, fx)
//                                with `layout` in the shape build.dress() takes
// inventory/sets/route-<id>.json a route type and each ride along it
//
// Metres, +y up, yaw in radians about +y with 0 facing +z, colours linear RGB.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { game, args, write, OUT, r2, r3, hex } from './common.mjs';
import { world, watch } from './world.mjs';
import { kindOf } from './screentime.mjs';

// ---------------------------------------------------------------- what the builders place
// name -> (args) => [x, y, z, yaw, extra]
const PIECES = {
  tree: ([, , x, z, s = 1, y = 0]) => [x, y, z, 0, { scale: s }], pine: ([, , x, z, s = 1, y = 0]) => [x, y, z, 0, { scale: s }],
  palm: ([, , x, z, s = 1, y = 0]) => [x, y, z, 0, { scale: s }], bush: ([, , x, z, s = 1, y = 0]) => [x, y, z, 0, { scale: s }],
  cactus: ([, x, z, s = 1]) => [x, 0, z, 0, { scale: s }], rock: ([, , x, y, z, s]) => [x, y, z, 0, { scale: s }],
  shop: ([, , x, z, ry, id]) => [x, 0, z, ry, { sign: id }], pole: ([, id, x, z, h = 10]) => [x, 0, z, 0, { sign: id, h }],
  billboard: ([, id, x, z, ry, w = 14, h = 7]) => [x, 0, z, ry, { sign: id, w, h }], tower: ([, , x, z, w, d, h, ry = 0]) => [x, 0, z, ry, { size: [w, h, d] }],
  house: ([, , x, z, ry, o = {}]) => [x, 0, z, ry, { size: [o.w || 11, 0, o.d || 9], ...(o.colonial ? { colonial: true } : {}) }],
  warehouse: ([, , x, z, ry, w = 30, d = 20, h = 9]) => [x, 0, z, ry, { size: [w, h, d] }],
  streetlight: ([, x, z, ry, c = 0xffb070, h = 9]) => [x, 0, z, ry, { h, color: hex(c) }],
  gate: ([, x, z, ry, w, id]) => [x, 0, z, ry, { w, sign: id }], metaTower: ([, , x, z, ry, s = 1]) => [x, 0, z, ry, { scale: s }],
  blackSun: ([, x, z, ry = 0, s = 1]) => [x, 0, z, ry, { scale: s }],
  shelf: ([, , x, z, ry, w = 2, h = 2.2]) => [x, 0, z, ry, { size: [w, h, 0.4] }], crateS: ([, x, y, z, s = 1, ry = 0]) => [x, y, z, ry, { size: [s, s, s] }],
  containerS: ([, , x, y, z, ry = 0, len = 6]) => [x, y, z, ry, { size: [2.45, 2.6, len] }],
  tableS: ([, x, z, w = 1.4, d = 0.8, h = 0.76]) => [x, 0, z, 0, { size: [w, h, d] }],
  counter: ([, x, z, w, ry = 0, o = {}]) => [x, 0, z, ry, { size: [w, o.h || 1.1, 0.7] }],
  lampPanel: ([, x, y, z, c = 0xfff0e0, o = {}]) => [x, y, z, 0, { size: [o.w || 1.2, 0.05, o.d || 0.6], color: hex(c) }],
};
let rec = null;
const v3 = a => a.map(r2);
const yawOf = k => { const e = k.M.elements; return Math.atan2(e[8], e[10]); };
const round = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => [k, typeof v === 'number' ? r2(v) : Array.isArray(v) ? v3(v) : v]));
watch('js/gfx/scenery.js', [...Object.keys(PIECES), 'room'], (name, a) => {
  if (!rec) return;
  const k = a[0];
  if (name === 'room') { const [, w, l, h, o = {}] = a; rec.room = { w, l, h, wall: 'concrete', floor: 'floor', ceil: 'ceiling', open: '', ...o }; return; }
  if (!k.record) return;
  const [x, y, z, ry, extra] = PIECES[name](a), p = k.world(x, y, z), n = k.boxes.length;
  const piece = { kind: name, pos: v3(p.toArray()), yaw: wrap(yawOf(k) + (ry || 0)), ...round(extra) };
  rec.pieces.push(piece);
  if (name === 'shop' || name === 'house') return () => { const b = k.boxes[n]; if (b) { piece.size = v3([b.w, b.h, b.d]); piece.center = v3([b.x, b.y, b.z]); piece.wall = b.mat; } };
});
watch('js/gfx/signs.js', ['sign'], (_, [k, id, x, y, z, w, ry = 0, o = {}]) => {
  if (rec) rec.signs.push({ id, pos: v3(k.world(x, y, z).toArray()), yaw: wrap(yawOf(k) + ry), size: v3([w, o.h || w * 0.375]), gain: r2(o.gain ?? 1), ...(o.anim ? { animated: true } : {}) });
});

const W = await world('high');
const { THREE, R, V } = W;
const C = await game('core/campaign.js');
const { Stage } = await game('js/world/stage.js');
const { buildSet } = await game('js/world/sets.js');
const { STYLES, styleOf } = await game('js/world/dress.js');
const { free, findPath } = await game('core/levels.js');
const { SKIES } = await game('js/gfx/sky.js');
const { MODELS, loadModels, GROUPS } = await game('js/gfx/models.js');
const { META_SETS } = await game('js/world/cast.js');
const { T } = await game('core/tuning.js');
const { ROUTES } = await game('core/track.js');
await loadModels(Object.keys(GROUPS));

const lin = c => new THREE.Color(c).toArray().map(r3);
const styleName = (S, g) => { const st = styleOf(S, g); return Object.keys(STYLES).find(k => STYLES[k] === st) || 'grimy'; };

// ---------------------------------------------------------------- dressing recipes for build
const RECIPE = { ustorit: 'warehouse', corridor: 'warehouse', clink: 'cell', office: 'study', sicilia: 'office', truck: 'lab', hospital: 'ward', villa: 'living_room', church: 'chapel',
  home: 'living_room', fedoffice: 'office', polygraph: 'lab', bar: 'tavern', dome: 'market', riverboat: 'tavern', consulate: 'office', dining: 'tavern', galley: 'kitchen',
  ngoffice: 'office', passage: 'ship_corridor', hangar: 'warehouse', gunship: 'quarters', copcar: 'quarters', blacksun: 'tavern', rifeland: 'lab' };

// Openings the builders draw by hand. [kind, x, z, w, h, sill]
const HAND = {
  ustorit: [['open', 0, 6, 9, 2.7, 0]], office: [['door', 0, -4.5, 2.5, 2.6, 0]], gunship: [['door', 1.7, 0, 3, 2.3, 0]],
  ngoffice: [['window', 0, -7, 16, 4.5, 0], ['window', -8, 0, 14, 4.5, 0], ['window', 8, 0, 14, 4.5, 0]],
  copcar: [['window', 0, -2.4, 2.4, 0.8, 0.5], ['window', 0, 2, 2.4, 0.8, 0.5], ['window', -1.2, -0.2, 4.4, 0.75, 0.5], ['window', 1.2, -0.2, 4.4, 0.75, 0.5]],
  // lit panels that stand for something other than a window
  bar: [], riverboat: [], truck: [],
};
const SIDE = { n: (w, l) => [0, -l / 2, w], s: (w, l) => [0, l / 2, w], w: (w, l) => [-w / 2, 0, l], e: (w, l) => [w / 2, 0, l] };
// Normal pointing into a room centred on the origin.
const inward = (x, z, hw, hl) => (Math.abs(x) / hw > Math.abs(z) / hl ? [-Math.sign(x), 0, 0] : [0, 0, -Math.sign(z)]);

function openings(set, S, room) {
  const out = [];
  if (room || (S.indoors && HAND[set]) || set === 'copcar') {
    const [hw, hl] = room ? [room.w / 2, room.l / 2] : S.indoors || [1.2, 2.4];
    const add = (kind, x, z, w, h, sill, o = {}) => out.push({ kind, at: v3([x, z]), w: r2(w), h: r2(h), sill: r2(sill), normal: inward(x, z, hw, hl), ...o });
    if (HAND[set]) for (const o of HAND[set]) add(...o, { source: 'hand' });
    else if (room) for (const s of room.open) { const [x, z, w] = SIDE[s](room.w, room.l); add('open', x, z, w, room.h, 0, { source: 'wall' }); }
    if (room) for (const m of [...S.k.marks, ...S.k.boxes]) {
      const nearWall = Math.min(Math.abs(Math.abs(m.x) - hw), Math.abs(Math.abs(m.z) - hl)) < 0.2 && Math.abs(m.x) < hw + 0.2 && Math.abs(m.z) < hl + 0.2;
      if (!nearWall || Math.min(m.w, m.d) > 0.25) continue;
      const w = Math.max(m.w, m.d);
      if (w < 0.8 || m.h < 0.45) continue;
      const glow = typeof m.mat === 'number';
      if (m.mat === 'shutter' && m.y > 0.3) continue;
      if (m.mat === 'shutter' || (!glow && m.y < 0.3 && m.h > 1.9 && m.h < 2.4 && w < 1.4 && m.mat === 'steel')) add('door', m.x, m.z, w, m.h, 0, { closed: true, source: 'panel' });
      else if ((glow || m.mat === 'glass') && !HAND[set] && m.d <= 0.05 && !(m.w === 1.12 && m.h === 0.7) && !out.some(o => Math.hypot(o.at[0] - m.x, o.at[1] - m.z) < 0.1))
        add('window', m.x, m.z, w, m.h, m.y, { painted: true, color: hex(m.c), source: 'panel' });
    }
  }
  for (const p of rec.pieces) if (p.kind === 'gate') out.push({ kind: 'open', at: [p.pos[0], p.pos[2]], w: p.w, h: 5.2, sill: 0, normal: v3([Math.sin(p.yaw), 0, Math.cos(p.yaw)]), source: 'gate' });
  for (const p of rec.pieces) if (p.kind === 'blackSun') { const f = [Math.sin(p.yaw), Math.cos(p.yaw)]; out.push({ kind: 'door', at: v3([p.pos[0] + f[0] * 23 * p.scale, p.pos[2] + f[1] * 23 * p.scale]), w: 3.2, h: 4.2, sill: 0, normal: v3([f[0], 0, f[1]]), source: 'landmark' }); }
  return out;
}

// ---------------------------------------------------------------- light
const lightOf = (l, i) => ({ id: `l${i}`, type: 'point', pos: v3([l.x, l.y, l.z]), color: l.c.toArray().map(r3), intensity: r2((l.k ?? 1) * (l.p ?? 30)), range: r2(l.r * 1.6),
  ...(l.fl ? { flicker: 0.2, mode: 'mixed' } : {}), ...(l.real === false ? { key: false, group: 'fill' } : { group: 'lamps' }) });
function envOf(M) {
  const el = M.el * Math.PI / 180, az = M.az * Math.PI / 180, d = new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
  if (d.y < 0.3) { d.y = 0.3; d.normalize(); }
  return {
    sun: { dir: d.toArray().map(r3), color: lin(M.sun), intensity: M.sunK, ...(M.inside ? { mode: 'baked' } : {}) },
    sky: { zenith: lin(M.top), horizon: lin(M.hor), ground: lin(M.gnd), intensity: M.env },
    env: { fog: { color: M.fogC || M.hor, density: M.fog, falloff: M.fall }, wet: M.wet },
    look: { exposure: { fixed: M.exp }, grade: { saturation: M.sat, shadows: M.tint[0], highlights: M.tint[1] }, bloom: { strength: r3(M.bloom * 0.7) } },
  };
}

// ---------------------------------------------------------------- per scene
const wrap = a => r3(Math.atan2(Math.sin(a), Math.cos(a)));
const mark = (x, y, z, yaw = 0, o = {}) => ({ pos: v3([x, y, z]), yaw: wrap(yaw), ...o });
const camOf = () => ({ pos: v3(V.camPos.toArray()), target: v3(V.camLook.toArray()), fov: r2(V.fov) });

function scene(g, v, S, t) {
  const kind = kindOf(g), marks = {}, spawns = [], paths = [], cameras = { main: camOf() };
  const o = { id: t.id, mode: g.mode, goal: g.beat.goal, pov: g.pov, seconds: t.seconds, params: g.p };
  if (kind === 'walk') {
    marks.start = mark(g.me.x, 0, g.me.z, g.me.a, { who: g.pov }); marks.exit = mark(g.exit.x, 0, g.exit.z, Math.PI);
    g.items.forEach((it, i) => { const I = v.items[i]; marks[`item${i}`] = mark(it.x, 0, it.z, 0, { label: it.name, ...(I.a ? { who: I.a.who } : { prop: I.m.userData.def?.name || 'marker' }) }); });
    g.marks.forEach((m, i) => { marks[`way${i}`] = mark(m.x, 0, m.z, Math.PI); });
    if (g.guide) { marks.guide = mark(g.guide.x, 0, g.guide.z, g.guide.a, { who: g.guide.who }); paths.push({ points: [[g.guide.x, g.guide.z], ...g.route.map(p => [p.x, p.z])].map(v3), width: 1.6 }); }
    if (g.cargo) marks.cargo = mark(g.cargo.x, 0, g.cargo.z, 0, { prop: 'rathing' });
    for (const f of g.foes) spawns.push({ who: f.who, pos: v3([f.x, 0, f.z]), yaw: wrap(f.a), state: f.st });
    if (!g.guide && !g.hound) {
      let at = g.me; const pts = [[at.x, at.z]];
      for (const s of [...g.items, ...g.marks, g.exit]) { for (const p of findPath(g.L, at.x, at.z, s.x, s.z)) pts.push([p.x, p.z]); at = s; }
      paths.push({ points: pts.map(v3), width: 1.6 });
    }
  } else if (kind === 'duel') {
    marks.start = mark(g.me.x, 0, g.me.z, g.me.a, { who: g.pov, prop: g.weapon });
    const d = C.startBeat(g.ch, g.bi);
    if (d.thrower) spawns.push({ who: d.thrower.who, pos: v3([d.thrower.x, 0, d.thrower.z]), yaw: 0, prop: d.thrower.K.weapon, wave: 0 });
    for (let w = 0; w < d.waves.length; w++) { if (w) d.next(); for (const f of d.foes) spawns.push({ who: f.who, pos: v3([f.x, 0, f.z]), yaw: 0, prop: f.K.weapon || undefined, wave: w }); }
  } else if (kind === 'shoot') {
    marks.start = mark(0, 0, 0, Math.PI, { who: g.pov, prop: 'reason' });
    const d = C.startBeat(g.ch, g.bi);
    while (d.spawned < d.total) d.spawn();
    for (const f of d.foes) spawns.push({ who: f.kind, pos: v3([f.x, f.y, f.z]), yaw: wrap(Math.atan2(-f.x, -f.z)), ...(f.stop ? { stop: r2(f.stop) } : {}) });
  } else {
    for (const p of v.people) { const r = p.a.root; marks[p.id] = mark(r.position.x, r.position.y, r.position.z, r.rotation.y, { who: p.id, body: p.a.name, pose: p.clip || p.idle, ...(p.a.o.bw ? { bw: true } : {}) }); }
    if (v.dog) marks.fido = mark(0, 0, 0, 0, { prop: 'rathing' });
    (v.daemons || []).forEach((a, i) => { marks[`daemon${i}`] = mark(a.root.position.x, 0, a.root.position.z, a.root.rotation.y, { body: a.name, pose: 'crouch' }); });
    if (g.mode !== 'puzzle' && v.people.length > 1 && !S.car) for (const p of v.people.slice(0, 3)) {
      if (p.clip === 'lie') continue;
      for (const k of ['ots', 'close']) { v.framed = p; v.kindShot = k; v.cut = true; v.shotT = 0; v.camera(0); cameras[`${k}_${p.id}`] = camOf(); }
    }
  }
  if (S.globe) marks.globe = mark(...S.globe);
  return { ...o, marks, ...(spawns.length ? { spawns } : {}), ...(paths.length ? { paths } : {}), cameras };
}

// ---------------------------------------------------------------- per set
function walkGrid(L) {
  const c = L.w < 15 ? 0.5 : 1, w = Math.ceil(L.w / c), h = Math.ceil(L.l / c), rows = []; let n = 0;
  for (let j = 0; j < h; j++) { let s = ''; for (let i = 0; i < w; i++) { const ok = free(L, -L.hw + (i + 0.5) * c, -L.hl + (j + 0.5) * c, T.bodyRadiusM); s += ok ? '.' : '#'; n += ok; } rows.push(s); }
  return { origin: [-L.hw, -L.hl], cell: c, cols: w, rows, area: r2(n * c * c) };
}
const boxOf = b => ({ type: 'box', kind: b.kind, c: v3([b.x, b.h / 2, b.z]), h: v3([b.w / 2, b.h / 2, b.d / 2]), yaw: 0 });

function describe(id, g, S, scenes) {
  const kind = kindOf(g), M = R.mood, room = rec.room, L = kind === 'walk' ? g.L : null, k = S.k;
  const [cx, cz] = S.mark || [0, 0];
  let fp;
  if (L) fp = [-L.hw, -L.hl, L.hw, L.hl];
  else if (room) fp = [-room.w / 2, -room.l / 2, room.w / 2, room.l / 2];
  else if (S.indoors) fp = [-S.indoors[0], -S.indoors[1], S.indoors[0], S.indoors[1]];
  else { const r = kind === 'duel' ? g.rad : kind === 'shoot' ? 4 : 6; fp = [cx - r, cz - r, cx + r, cz + r]; }
  const height = room?.h || S.indoors?.[2] || L?.A.inside || 12;
  const open = openings(g.set, S, room);
  const near = (x, z, m) => x > fp[0] - m && x < fp[2] + m && z > fp[1] - m && z < fp[3] + m;

  const marks = {};
  if (L) { marks.start = mark(L.start.x, 0, L.start.z, Math.PI); marks.exit = mark(L.exit.x, 0, L.exit.z, Math.PI); }
  else marks.center = mark(cx, 0, cz, 0);
  for (const s of scenes) for (const [n, m] of Object.entries(s.marks)) marks[n] ||= m;
  if (S.bed) marks.bed = mark(...S.bed);
  if (S.desk !== undefined) marks.desk = mark(cx, 0, cz + S.desk);
  if (S.look) marks.look = mark(...S.look);

  const colliders = L ? L.blocks.filter(b => b.h > 0.4).map(boxOf) : [];
  const grid = L && walkGrid(L);
  const walkable = L ? { shape: 'rect', footprint: fp, radius: T.bodyRadiusM, grid }
    : kind === 'duel' ? { shape: 'circle', center: [0, 0], r: g.rad, area: r2(Math.PI * g.rad ** 2) }
    : { shape: 'circle', center: [cx, cz], r: S.clearR || (S.indoors ? Math.min(3, S.indoors[0], S.indoors[1]) : 3), fixed: true };

  const props = S.props.map(p => ({ prop: p.name, pos: v3([p.x, p.y, p.z]), yaw: wrap(p.ry), ...(p.s !== 1 ? { scale: r2(p.s) } : {}), ...(p.c !== 0x808080 ? { tint: hex(p.c) } : {}),
    ...(p.rx ? { pitch: r2(p.rx) } : {}), ...(p.rz ? { roll: r2(p.rz) } : {}), ...(p.live ? { moving: true } : {}) }));
  // The larger upright masses, as a guide to the old silhouette.
  const masses = [...k.boxes, ...k.marks.filter(m => typeof m.mat === 'string' && (m.sk === 'round' || m.sk === 'roof' || m.d > 0.1))]
    .filter(m => m.w * m.h * m.d > (room ? 0.15 : 2)).sort((a, b) => b.w * b.h * b.d - a.w * a.h * a.d).slice(0, 160)
    .map(m => ({ mat: m.mat, color: hex(m.c), pos: v3([m.x, m.y, m.z]), size: v3([m.w, m.h, m.d]), ...(m.ry ? { yaw: wrap(m.ry) } : {}), ...(m.sk === 'round' || m.sk === 'roof' ? { shape: m.sk } : {}) }));
  const glows = k.marks.filter(m => typeof m.mat === 'number' && Math.max(m.w, m.h, m.d) > 0.25).slice(0, 200)
    .map(m => ({ pos: v3([m.x, m.y + m.h / 2, m.z]), size: v3([m.w, m.h, m.d]), ...(m.ry ? { yaw: wrap(m.ry) } : {}), color: hex(m.c), gain: m.mat }));

  const keepClear = L ? Object.values(marks).map(m => ({ at: [m.pos[0], m.pos[2]], r: 1.2 })) : [{ at: walkable.center, r: walkable.r + (kind === 'duel' ? 1 : 0) }];
  const paths = scenes.flatMap(s => s.paths || []);
  if (L && !L.A.center) { const pts = []; for (let z = L.hl; z >= -L.hl; z -= 4) pts.push(v3([L.pathX(z), z])); paths.unshift({ points: pts, width: 4.4 }); }
  const existing = props.filter(p => MODELS[p.prop] && near(p.pos[0], p.pos[2], 2)).map(p => ({ pos: p.pos, size: v3(MODELS[p.prop].size.map(s => s * (p.scale || 1))), yaw: p.yaw }));

  const seconds = scenes.reduce((a, s) => a + s.seconds, 0);
  const area = Object.fromEntries(Object.entries(k.area).sort((a, b) => b[1] - a[1]).map(([m, a]) => [m, Math.round(a)]));
  return {
    kind: 'light-scene', v: 1, id, set: g.set, use: kind, seconds: Math.round(seconds),
    bounds: v3([fp[0], 0, fp[1], fp[2], height, fp[3]]), indoor: !!(room || S.indoors || M.inside), metaverse: META_SETS.has(g.set),
    ...envOf(M),
    lights: k.lights.map(lightOf),
    portals: open.filter(o => o.kind !== 'door' || o.source === 'hand' || o.source === 'wall').filter(o => !o.closed && o.source !== 'gate' && o.source !== 'landmark')
      .map(o => ({ pos: v3([o.at[0], o.sill + o.h / 2, o.at[1]]), normal: o.normal, size: [o.w, o.h], up: [0, 1, 0] })),
    marks, colliders,
    cameras: scenes[0].cameras,
    fx: [...S.fires.map(f => ({ name: 'fire', pos: v3([f.x, f.y, f.z]), scale: f.s })), ...(S.steam || []).map(p => ({ name: 'steam', pos: v3(p), scale: 1 }))],
    reflectors: S.water ? [{ y: S.water.y || 0, strength: 1, kind: 'water' }] : S.refl !== null && M.wet > 0.05 ? [{ y: S.refl, strength: r2(Math.min(1, M.wet)), kind: 'floor' }] : [],
    data: { mood: S.mood, over: S.over, hdri: SKIES[S.mood]?.[0], style: styleName(S, g), staging: round({ seated: S.seated, ringR: S.ringR, desk: S.desk, axis: S.axis, car: S.car, cabin: S.cabin, clearR: S.clearR, thermal: S.thermal, glitch: S.glitch }),
      ...(S.indoors ? { cameraBounds: v3([-S.indoors[0], 0, -S.indoors[1], S.indoors[0], S.indoors[2], S.indoors[1]]) } : {}) },
    walkable, openings: open,
    layout: { recipe: RECIPE[g.set], ...(RECIPE[g.set] ? {} : { theme: 'street' }), era: META_SETS.has(g.set) ? 'scifi' : 'modern', seed: id, footprint: fp, y: 0, height,
      openings: open.map(({ kind, at, w, h, sill }) => ({ kind, at, w, h, sill })),
      blocks: colliders.map(b => v3([b.c[0] - b.h[0], b.c[2] - b.h[2], b.c[0] + b.h[0], b.c[2] + b.h[2]])), keepClear, paths,
      marks: Object.fromEntries(Object.entries(marks).map(([n, m]) => [n, m.pos])), existing },
    scenes,
    crowd: S.crowd.map(c => ({ body: c.body, pos: v3([c.x, c.y || 0, c.z]), yaw: wrap(c.a), clip: c.clip, ...(c.wander ? { wander: true } : {}) })),
    legacy: {
      ...(room ? { room: { size: [room.w, room.h, room.l], wall: room.wall, wallColor: hex(room.wc ?? 0xbbbbbb), floor: room.floor, floorColor: hex(room.fc ?? 0xaaaaaa), ceiling: room.ceil, open: room.open } } : {}),
      ...(L ? { blocks: L.blocks.map(b => ({ kind: b.kind, pos: v3([b.x, 0, b.z]), size: [b.w, b.h, b.d] })), sides: L.A.sides } : {}),
      ...(S.water ? { water: { y: S.water.y || 0, amp: S.water.amp, deep: hex(S.water.deep ?? 0x06202a), shallow: hex(S.water.shallow ?? 0x0e4a50) } } : {}),
      tris: k.tris, materials: area,
      floors: k.floors.filter(f => Math.min(f.w, f.d) > 0.5).map(f => ({ mat: f.mat, color: hex(f.c), pos: v3([f.x, f.y, f.z]), size: v3([f.w, f.d]), ...(f.ry ? { yaw: wrap(f.ry) } : {}) })),
      props, pieces: rec.pieces, signs: rec.signs, masses, glows,
    },
  };
}

// Scenes that build the same thing share a variant.
function signature(g) {
  rec = { pieces: [], signs: [] };
  const S = new Stage(R, 1); buildSet(S, g, kindOf(g) === 'walk' ? g.L : undefined);
  const sig = [kindOf(g), S.mood, S.over, S.indoors, S.mark, !!S.globe, S.seated, S.water, S.thermal, g.rad, S.k.lights.length, S.k.boxes.length, S.crowd.length, S.fires.length,
    [...new Set(S.props.map(p => p.name))].filter(n => !GROUPS.props.split(' ').includes(n) && !(n === 'crate' && g.set === 'gunship')).sort(), [...new Set(rec.signs.map(s => s.id))].filter(() => rec.signs.length < 6).sort(), g.p.chopper];
  rec = null;
  return crypto.createHash('sha1').update(JSON.stringify(sig)).digest('hex');
}

async function enter(g) { rec = { pieces: [], signs: [] }; const v = await W.enter(g); return v; }

// ---------------------------------------------------------------- routes
const count = list => { const m = {}; for (const x of list) m[x] = (m[x] || 0) + 1; return Object.fromEntries(Object.entries(m).sort((a, b) => b[1] - a[1])); };
function ride(g, S, t) {
  const tr = g.track, line = [];
  for (let s = 0; s <= g.len + 39; s += 40) { const p = tr.at(Math.min(s, g.len)); line.push([r2(Math.min(s, g.len)), r2(p.x), r2(p.z), wrap(Math.PI - p.h)]); }
  const at = (s, x, y = 0) => { const p = tr.at(s, x); return mark(p.x, y, p.z, Math.PI - p.h); };
  return { id: t.id, mode: g.mode, goal: g.beat.goal, pov: g.pov, seconds: t.seconds, params: g.p, craft: g.craft, model: g.model, mood: S.mood, seed: g.seed,
    length: g.len, lanes: tr.lanes, laneWidth: tr.lw, halfWidth: r2(tr.half), topSpeed: r2(g.top), boost: g.boostAdd, road: S.road, water: S.water ? { amp: S.water.amp, y: S.water.y || 0 } : undefined,
    ...envOf(R.mood),
    marks: { start: at(g.me.s, g.me.x, g.me.y), finish: at(g.len, 0, g.me.y) },
    centerline: line,
    spawns: { traffic: count(g.cars.map(c => c.kind)), chasers: count(g.chasers.map(c => c.kind)), rival: g.rival?.kind, pickups: g.picks.length },
    obstacles: g.obs.map(o => [o.kind, r2(o.s), r2(o.x)]),
    lightCount: S.k.lights.length, lightsPerKm: Math.round(S.k.lights.length / ((g.len + 500) / 1000)),
    // a sample of the first 300 m
    lights: S.k.lights.filter(l => l.z < 200 && l.z > -100).slice(0, 120).map(lightOf),
    props: count(S.props.map(p => p.name)), pieces: count(rec.pieces.map(p => p.kind)), signs: count(rec.signs.map(s => s.id)), fires: S.fires.length,
    tris: S.k.tris, materials: Object.fromEntries(Object.entries(S.k.area).sort((a, b) => b[1] - a[1]).map(([m, a]) => [m, Math.round(a)])) };
}

// ---------------------------------------------------------------- main
const { opt } = args(), dir = path.join(opt.out || OUT, 'sets'), only = opt.only && opt.only.split(',');
const time = JSON.parse(fs.readFileSync(path.join(OUT, 'screentime.json'), 'utf8'));
if (!only) fs.rmSync(dir, { recursive: true, force: true });
const groups = new Map(), routes = new Map();
for (const t of time.beats) {
  if (only && !only.includes(t.set)) continue;
  if (t.kind === 'route') { if (!routes.has(t.set)) routes.set(t.set, []); routes.get(t.set).push(t); continue; }
  const g = C.startBeat(t.ch, t.b), key = t.set + signature(g);
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(t);
}
const sum = l => l.reduce((a, t) => a + t.seconds, 0);
const index = [], seen = {};
for (const list of [...groups.values()].sort((a, b) => sum(b) - sum(a))) {
  list.sort((a, b) => b.seconds - a.seconds);
  const scenes = [];
  for (const t of list.slice(1)) { const g = C.startBeat(t.ch, t.b); const v = await enter(g); scenes.push(scene(g, v, V.S, t)); }
  const t = list[0], g = C.startBeat(t.ch, t.b), v = await enter(g);
  scenes.unshift(scene(g, v, V.S, t));
  const base = `${g.set}-${kindOf(g)}`, n = seen[base] = (seen[base] || 0) + 1, id = n > 1 ? `${base}-${n}` : base;
  const D = describe(id, g, V.S, scenes);
  write(path.join(dir, `${id}.json`), D);
  index.push({ id, set: g.set, use: D.use, file: `${id}.json`, seconds: D.seconds, scenes: list.map(x => x.id), mood: D.data.mood, indoor: D.indoor, metaverse: D.metaverse,
    lights: D.lights.length, openings: D.openings.length, colliders: D.colliders.length, crowd: D.crowd.length });
}
for (const [set, list] of routes) {
  const rides = [];
  for (const t of list) { const g = C.startBeat(t.ch, t.b); await enter(g); rides.push(ride(g, V.S, t)); }
  const id = `route-${set}`, seconds = Math.round(sum(list));
  write(path.join(dir, `${id}.json`), { kind: 'route', v: 1, id, set, seconds, metaverse: META_SETS.has(set), def: ROUTES[set], rides });
  index.push({ id, set, use: 'route', file: `${id}.json`, seconds, scenes: list.map(x => x.id), mood: [...new Set(rides.map(r => r.mood))].join(','), indoor: false, metaverse: META_SETS.has(set),
    lights: Math.max(...rides.map(r => r.lightCount)), length: Math.max(...rides.map(r => r.length)) });
}
index.sort((a, b) => b.seconds - a.seconds);
write(path.join(dir, 'index.json'), index);
console.log(`${index.length} places (${groups.size} set variants, ${routes.size} route types)`);
