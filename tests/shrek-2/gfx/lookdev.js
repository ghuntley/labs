// Look-development scenes for the renderer.
//   node tests/shrek-2/tools/serve.mjs 8420  ->  /tests/shrek-2/gfx/lookdev.html?scene=village&light=golden&q=high
const G = '/games/shrek-2/';
const { createView } = await import(G + 'app/view.js');
const { Game, flush } = await import(G + 'core/game.js');
const { makeEnv } = await import(G + 'core/autoplay.js');
const { STAGES } = await import(G + 'core/registry.js');
const { fbm, smooth, rng } = await import(G + 'core/math.js');
const { RoundedBoxGeometry } = await import(G + 'vendor/addons/geometries/RoundedBoxGeometry.js');

const Q = new URLSearchParams(location.search);
const settings = { shake: 1, flash: 1, motion: 1, dof: 1 };

function kit({ R, THREE, root }) {
  const add = (geo, mat, x = 0, y = 0, z = 0, o = {}) => {
    const m = new THREE.Mesh(geo, typeof mat === 'string' ? R.material(mat, o.p || {}) : mat);
    m.position.set(x, y, z); m.rotation.y = o.ry || 0; if (o.rx) m.rotation.x = o.rx; if (o.rz) m.rotation.z = o.rz; if (o.s) m.scale.set(...o.s);
    m.castShadow = o.cast ?? true; m.receiveShadow = true; (o.parent || root).add(m); return m;
  };
  return {
    add, root,
    box: (mat, x, y, z, w, h, d, o = {}) => add(o.bevel ? new RoundedBoxGeometry(w, h, d, 2, o.bevel) : new THREE.BoxGeometry(w, h, d), mat, x, y + h / 2, z, o),
    cyl: (mat, x, y, z, r, h, o = {}) => add(new THREE.CylinderGeometry(o.r2 ?? r, r, h, o.n || 24), mat, x, y + h / 2, z, o),
    ball: (mat, x, y, z, r, o = {}) => add(new THREE.SphereGeometry(r, o.n || 32, o.n ? o.n * 0.6 | 0 : 20), mat, x, y, z, o),
    floor: (mat, w, d, o = {}) => add(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), mat, o.x || 0, o.y || 0, o.z || 0, { cast: false, ...o }),
  };
}
function tree(K, R, x, y, z, s = 1, r = Math.random) {
  K.cyl('bark', x, y - 0.3, z, 0.35 * s, 4 * s, { r2: 0.22 * s, n: 12 });
  for (let i = 0; i < 6; i++) { const a = i * 1.3 + r(); K.ball('foliage', x + Math.cos(a) * 1.3 * s * (i ? 1 : 0), y + (4.6 + (i ? r() * 1.2 : 1.6)) * s, z + Math.sin(a) * 1.3 * s * (i ? 1 : 0), (1.5 + r() * 0.6) * s, { p: { sway: 0.3 }, n: 16 }); }
}
function cottage(K, R, THREE, x, z, ry = 0) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; K.root.add(g);
  const o = { parent: g };
  K.box('stone_wall', 0, -0.5, 0, 6.2, 1.3, 5.2, o); K.box('plaster', 0, 0.8, 0, 6, 2.6, 5, { ...o, p: { tint: '#e8d8b8' } });
  for (const sx of [-3, 0, 3]) for (const sz of [-2.5, 2.5]) K.box('wood_dark', sx, 0.8, sz, 0.25, 2.6, 0.25, o);
  K.box('wood_dark', 0, 3.3, 2.52, 6.3, 0.25, 0.25, o); K.box('wood_dark', 0, 3.3, -2.52, 6.3, 0.25, 0.25, o);
  const roof = new THREE.CylinderGeometry(0.01, 4.6, 3, 4, 1).rotateY(Math.PI / 4); K.add(roof, 'roof_tile', 0, 4.9, 0, { ...o, s: [1.15, 1, 1] });
  K.box('brick', 1.8, 3, -1, 0.8, 3.6, 0.8, o);
  K.box('wood_worn', -1.2, 0, 2.62, 1.2, 2.2, 0.15, o);
  K.box('glow', 1.5, 1.5, 2.5, 1, 1, 0.06, { ...o, p: { tint: '#ffb060', glow: 1.5 } });
  K.box('wood_dark', 1.5, 1.45, 2.55, 1.2, 0.1, 0.2, o); K.box('wood_dark', 1.5, 2.5, 2.55, 1.2, 0.1, 0.2, o);
  return g;
}

const PATH = [[0, 30], [1, 12], [0, 2], [-3, -8], [-6, -20]];
const hills = (x, z) => {
  const r = Math.hypot(x, z), pond = Math.hypot(x - 13, z - 2);
  return smooth((r - 16) / 40) * (4 + 14 * fbm(x / 60 + 5, z / 60, 4, 2)) + smooth((r - 120) / 200) * 50 * fbm(x / 150, z / 150, 3, 7) + 0.25 * (fbm(x / 8, z / 8, 2, 1) - 0.5) * smooth((r - 6) / 6) - 2.2 * smooth((9 - pond) / 6);
};

const SCENES = {
  village: {
    def: { lighting: 'day', terrain: hills, water: -0.7, bounds: [-60, -5, -60, 60, 50, 60], surface: 'grass' },
    cam: [[5, 2.2, 13], [-1, 1.8, 0], 50], hero: [0.3, 0, 5, 0.4],
    build(c) {
      const { R, THREE, root } = c, K = kit(c), r = rng(3);
      root.add(R.terrain({ bounds: [-60, -60, 60, 60], height: hills, extend: 500, layers: ['grass', { material: 'grass_dry', noise: { scale: 18, threshold: 0.58 }, opacity: 0.7 }, { material: 'dirt', mask: [{ path: PATH, width: 3, wobble: 0.8 }, { circle: [13, 2, 9.5] }] }, { material: 'rock', slope: 32 }] }));
      root.add(R.water({ kind: 'lake', pos: [13, -0.7, 2], size: [22, 22] }));
      cottage(K, R, THREE, -8, -9, 0.5); cottage(K, R, THREE, 5, -15, -0.3);
      K.box('stone_mossy', -5, -0.2, 4, 0.7, 1.2, 7, { ry: 0.2 }); K.box('stone_castle', -5.2, 0, 8, 1.1, 1.8, 1.1, { bevel: 0.04 });
      K.ball('rock_mossy', 4.5, 0.3, 6, 1.1, { s: [1.3, 0.8, 1] }); K.ball('rock', 6.5, 0.1, -4, 1.4, { s: [1, 0.8, 1.2] });
      K.cyl('wood_worn', -3.2, 0, -3.5, 0.4, 1, { r2: 0.36 }); K.cyl('iron', -3.2, 0.2, -3.5, 0.41, 0.06); K.cyl('iron', -3.2, 0.75, -3.5, 0.39, 0.06);
      K.box('wood_light', -2.2, 0, -4.4, 0.8, 0.8, 0.8, { ry: 0.4, bevel: 0.03 });
      K.cyl('iron', 2.8, 0, 1, 0.06, 3); K.ball('glow', 2.8, 3.1, 1, 0.18, { cast: false }); R.addLight({ kind: 'lamp', pos: [2.8, 3.1, 1.3] });
      K.ball('gold', -5.2, 2.05, 8, 0.25);
      for (let i = 0; i < 26; i++) { const a = r() * 6.28, d = 20 + r() * 30, x = Math.cos(a) * d, z = Math.sin(a) * d; if (z > 4) continue; tree(K, R, x, hills(x, z), z, 1 + r() * 0.8, r); }
      const avoid = [{ rect: [-13, -14, -3, -4] }, { rect: [1, -19, 9, -11] }];
      root.add(R.scatter({ kind: 'grass', area: [-25, -25, 25, 25], avoid }));
      root.add(R.scatter({ kind: 'flowers', area: [-20, -15, 20, 22], avoid }));
      root.add(R.scatter({ kind: 'reeds', area: [13, 2, 10], mask: (x, z, y) => (y < -0.3 && y > -1.1 ? 1 : 0), density: 1.5 }));
      root.add(R.scatter({ kind: 'ferns', area: [-25, -25, 25, -12] }));
      root.add(R.decal({ kind: 'footprints', pos: [0.8, 9], size: 2 }));
    },
  },
  hall: {
    def: { lighting: 'palace', floor: 0, bounds: [-8, 0, -12, 8, 7, 12], surface: 'stone', env: { interior: true }, emitters: [{ fx: 'fire', pos: [0, 0.3, -10.5], size: 1.2 }] },
    cam: [[3.5, 1.9, 9], [-0.5, 1.6, -4], 55], hero: [0, 0, 3, 0.3],
    build(c) {
      const { R, THREE, root } = c, K = kit(c);
      const fl = K.floor('marble_check', 16, 24); R.addMirror(fl, { strength: 0.5 });
      K.box('carpet_red', 0, 0, 0, 2.6, 0.02, 20, { cast: false });
      K.box('stone_castle', 0, 0, -12.2, 17, 7, 0.5); K.box('wallpaper', 8.2, 0, 0, 0.5, 7, 24, { p: { tint: '#7a3040' } });
      for (let i = -2; i <= 2; i++) { K.box('stone_castle', -8.2, 0, i * 5 + 2.5, 0.5, 7, 2.6); K.box('stone_castle', -8.2, 0, i * 5, 0.5, 1.5, 2.4); K.box('stone_castle', -8.2, 5.2, i * 5, 0.5, 1.8, 2.4); }
      K.box('wood_dark', 0, 7, 0, 17, 0.4, 25, { cast: false }); K.box('stone_castle', 0, 0, 12.2, 17, 7, 0.5);
      for (const z of [-8, -3, 2, 7]) for (const x of [-5, 5]) { K.cyl('marble', x, 0, z, 0.4, 7); K.box('marble', x, 0, z, 1.1, 0.4, 1.1, { bevel: 0.03 }); K.box('gold', x, 6.4, z, 1, 0.3, 1); }
      K.box('stone_dark', 0, 0, -11.6, 4, 2.6, 1); K.box('scorched', 0, 0, -11.05, 2.4, 1.6, 0.1); K.ball('glow', 0, 0.5, -10.9, 0.4, { p: { tint: '#ff7020', glow: 4 }, s: [1.6, 1, 0.6], cast: false });
      K.box('wood_dark', 3, 0, -4, 1.4, 0.9, 4, { bevel: 0.03 }); K.cyl('gold', 3, 0.9, -4, 0.08, 0.25); K.ball('silver', 3, 1.1, -3, 0.2); K.cyl('wax', 3, 0.9, -5, 0.05, 0.3); K.ball('glow', 3, 1.26, -5, 0.04, { cast: false });
      R.addLight({ kind: 'candle', pos: [3, 1.5, -5], intensity: 6 });
      for (const z of [-6, 0, 6]) { K.box('curtain', 7.8, 1, z, 0.15, 5, 2); R.addLight({ kind: 'torch', pos: [7.2, 2.6, z + 2.5] }); K.ball('glow', 7.5, 2.6, z + 2.5, 0.1, { cast: false }); }
      const m = K.add(new THREE.PlaneGeometry(2, 3), 'mirror', -4.5, 2.2, -11.9); R.addMirror(m);
      K.box('gold', -4.5, 0.6, -11.97, 2.3, 3.2, 0.08);
      K.box('velvet', -3, 0, -6, 1, 0.5, 1, { bevel: 0.08 }); K.box('velvet', -3, 0.5, -6.45, 1, 1.2, 0.2, { bevel: 0.08 });
      R.addVolume({ kind: 'shaft', pos: [-8, 4.5, 0], to: [-1, 0, 2], radius: 1.1 });
    },
  },
  materials: {
    def: { lighting: 'day', floor: 0, bounds: [-30, 0, -30, 30, 20, 30], surface: 'stone' },
    cam: [[0, 9, 13], [0, 0, -1], 50], hero: null,
    build(c) {
      const { R } = c, K = kit(c), ids = (Q.get('ids') || '').split(',').filter(Boolean), list = ids.length ? ids : R.ids.materials, n = Math.ceil(Math.sqrt(list.length * 1.8));
      K.floor('plaster', 80, 80, { p: { tint: '#777777' } });
      list.forEach((id, i) => { const x = (i % n - (n - 1) / 2) * 1.5, z = (Math.floor(i / n) - list.length / n / 2) * 1.9; K.ball(id, x - 0.3, 0.45, z, 0.42); K.box(id, x + 0.38, 0, z + 0.1, 0.5, 0.7, 0.5, { ry: 0.5 }); });
    },
  },
  relief: {
    def: { lighting: 'golden', floor: 0, bounds: [-30, 0, -30, 30, 20, 30], surface: 'stone', env: { sun: { dir: [-0.8, 0.45, 0.5] } } },
    cam: [[2.2, 1.5, 3.2], [0, 0.9, 0], 45], hero: null,
    build(c) {
      const { R, root } = c, K = kit(c);
      K.floor('cobble', 40, 40);
      K.box('stone_wall', -0.8, 0, 0, 1.6, 2, 1.2); K.box('brick', 1.2, 0, -0.6, 1.2, 1.4, 1.2, { ry: 0.3 }); K.cyl('stone_castle', 0.6, 0, 1.2, 0.35, 1.2);
      K.ball('rock', -1.2, 0.5, 1.6, 0.5); K.box('wood_worn', 2.2, 0, 1, 0.8, 0.8, 0.8, { bevel: 0.03, ry: -0.3 });
      root.add(R.decal({ kind: 'poster', pos: [-0.8, 1.2, 0.6], normal: [0, 0, 1], size: 0.9 }));
      root.add(R.decal({ kind: 'moss', pos: [0, 0, 0.9], size: 1.4 }));
    },
  },
  water: {
    def: { lighting: 'day', floor: 0, bounds: [-40, -5, -40, 40, 20, 40], surface: 'stone' },
    cam: [[0, 7, 13], [0, 0, 0], 50], hero: null,
    build(c) {
      const { R, root } = c, K = kit(c), kinds = ['sea', 'lake', 'swamp', 'moat', 'river', 'lava', 'potion', 'milk'];
      K.floor('flagstone', 60, 60, { y: -1.2 });
      kinds.forEach((k, i) => { const x = (i % 4 - 1.5) * 5, z = (i >> 2) * 5 - 2.5; K.cyl('stone_castle', x, -1.2, z, 2.3, 1.25, { n: 40 }); K.add(new c.THREE.CylinderGeometry(2.3, 2.3, 0.3, 40, 1, true), 'stone_castle', x, 0.15, z, { p: { double: true } }); root.add(R.water({ kind: k, pos: [x, 0.2, z], radius: 2.1, depth: 1.5, waves: k === 'sea' ? 0.08 : undefined })); });
    },
  },
  coast: {
    def: { lighting: 'beach', terrain: (x, z) => Math.max(-8, (z - 5) * 0.12 + (fbm(x / 20, z / 20, 3, 1) - 0.5) * 1.5), water: 0, bounds: [-80, -10, -80, 80, 30, 60], surface: 'sand' },
    cam: [[0, 3.5, 22], [0, 0, -20], 55], hero: [1, 0, 12, 2.8],
    build(c) {
      const { R, root, def } = c, K = kit(c);
      root.add(R.terrain({ bounds: [-80, -80, 80, 60], height: def.terrain, extend: 300, layers: ['sand', { material: 'sand_wet', below: 0.5 }, { material: 'grass', above: 3.5 }] }));
      root.add(R.water({ kind: 'sea', pos: [0, 0, 0], size: [3000, 3000] }));
      K.ball('rock', -8, 0, 0, 3, { s: [1.4, 1, 1] }); K.ball('rock', 12, 0, -12, 5, { s: [1, 1.3, 1] });
    },
  },
  model: {
    def: { lighting: 'day', floor: 0, bounds: [-30, 0, -30, 30, 20, 30], surface: 'grass' },
    cam: [[3, 2.4, 6.5], [0, 1.2, 0], 45], hero: null,
    async build(c) { const K = kit(c); K.floor('grass', 60, 60); c.root.add(await c.R.model(Q.get('glb'))); },
  },
  decals: {
    def: { lighting: 'day', floor: 0, bounds: [-30, 0, -30, 30, 20, 30], surface: 'stone' },
    cam: [[0, 6, 7], [0, 1, -1], 50], hero: null,
    build(c) {
      const { R, root } = c, K = kit(c);
      K.floor('flagstone', 30, 30); K.box('plaster', 0, 0, -4, 14, 5, 0.4);
      root.add(R.decal(R.ids.decals.map((kind, i) => (i < 8 ? { kind, pos: [(i - 3.5) * 1.6, 2.2, -3.8], normal: [0, 0, 1], size: 1.5, rot: 0 } : { kind, pos: [((i - 8) % 4 - 1.5) * 2.4, 0, -1.5 + ((i - 12 < 0) ? 0 : 2.4)], size: 2.2, rot: 0 }))));
    },
  },
  flora: {
    def: { lighting: 'day', floor: 0, bounds: [-30, 0, -30, 30, 20, 30], surface: 'dirt' },
    cam: [[0, 2.2, 7], [0, 0.3, 0], 50], hero: null,
    build(c) {
      const { R, root } = c, K = kit(c); K.floor('dirt', 60, 60);
      ['grass', 'flowers', 'reeds', 'ferns', 'wheat', 'tulips', 'mushrooms', 'shrubs', 'weeds', 'tallgrass'].forEach((kind, i) => { const x = (i % 5 - 2) * 2.4, z = i < 5 ? 1.5 : -2; root.add(R.scatter({ kind, area: [x, z, 1], density: 3, clump: 0, count: { mushrooms: 14, shrubs: 4, ferns: 6, reeds: 6 }[kind] })); });
    },
  },
};

const stages = { ...STAGES };
for (const [id, S] of Object.entries(SCENES)) stages['dev-' + id] = { id: 'dev-' + id, marks: { start: S.hero || [0, 0, 0, 0] }, ...S.def, view: async () => ({ build: async c => { await S.build(c); return {}; } }) };

const canvas = document.getElementById('c'), live = !Q.has('still');
const V = await createView(canvas, { tier: Q.get('q') || 'high', capture: !live, settings, stages });
V.resize(innerWidth, innerHeight); addEventListener('resize', () => V.resize(innerWidth, innerHeight));
let g = null;

const dev = window.dev = {
  V, R: V.R, scenes: Object.keys(SCENES), settings,
  get g() { return g; },
  async load(id, o = {}) {
    const S = SCENES[id], stage = S ? 'dev-' + id : id;
    g?.stop(); V.sweep();
    const cast = (o.cast ?? (S && !S.hero ? '' : 'shrek,donkey')).split(',').filter(Boolean);
    await V.people.preload(cast);
    g = new Game(makeEnv({ stages, loadStage: (g, d, p) => V.loadStage(g, d, p) }), { seed: 1, aspect: innerWidth / innerHeight });
    const ch = { id: 'dev', lines: {}, stages: [stage], cast, scenes: [{ id: 'look', stage, variant: o.variant || '', async run(g) {
      const M = stages[stage].marks || { start: 1 }, at = o.at || ['center', 'yard', 'start'].find(k => M[k]) || Object.keys(M)[0];
      if (cast[0]) { g.hero(cast[0], stages[stage].marks ? at : [0, 0, 0], { kit: 'auto' }); cast.slice(1).forEach((c, i) => g.spawn('npc' + i, c, g.player.at(1.5 * (i + 1), 0, -0.8))); }
      await g.until(() => false);
    } }] };
    await g.start(ch, 0); for (let i = 0; i < 5; i++) { while (g.loading) await g.loading; await flush(); }
    await dev.step(0.1, false);
    if (o.light) g.light(o.light, o.over || {});
    if (S) dev.cam(...S.cam);
    await dev.step(0.5);
  },
  cam(pos, look, fov = 50, blur = 0, cut = true) { const set = c => { c.pos = [...pos]; c.look = [...look]; c.fov = fov; }; if (!cut && g.cam.mode === 'custom') { g.cam.custom = set; set(g.cam); } else g.cam.drive(set, { blur }); },
  light(id, over, dur) { g.light(id, over || {}, dur || 0); },
  async step(sec = 0, draw = true) {
    const n = Math.round(sec * 30);
    for (let i = 0; i < n; i++) { g.step(1 / 30); await flush(); if (i % 10 === 9 && i < n - 1) V.frame(g, 1 / 3, 1 / 3, true); }
    V.frame(g, 1 / 30, 1 / 30, true); await V.people.ready(); await V.R.settle();
    if (draw) { V.cuts = -1; V.frame(g, 0, 0); V.frame(g, 0, 0); }
  },
  // mean colour of the frame, for calibration
  measure() {
    const c = document.createElement('canvas'); c.width = 160; c.height = 90; const x = c.getContext('2d'); x.drawImage(canvas, 0, 0, 160, 90);
    const d = x.getImageData(0, 0, 160, 90).data; let r = 0, gg = 0, b = 0, s = 0; const L = [];
    for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; L.push(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]); const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]); s += mx ? (mx - mn) / mx : 0; }
    const n = L.length; L.sort((a, b) => a - b);
    return { luma: Math.round(L.reduce((a, b) => a + b) / n), p10: Math.round(L[n * 0.1 | 0]), p90: Math.round(L[n * 0.9 | 0]), rgb: [r, gg, b].map(v => Math.round(v / n)), sat: +(s / n).toFixed(2) };
  },
};

if (live) {
  const ui = document.getElementById('ui'), sel = (opts, v, fn) => { const s = document.createElement('select'); for (const o of opts) s.add(new Option(o, o, false, o === v)); s.onchange = () => fn(s.value); ui.append(s); return s; };
  let cur = Q.get('scene') || 'village', yaw = 0, orbit = null;
  const ls = sel(V.R.ids.lighting, Q.get('light') || 'day', v => g.light(v, {}, 1.5));
  const open = async id => { cur = id; await dev.load(id, { light: Q.get('light') }); ls.value = g.lighting; const c = g.cam; orbit = { look: [...c.look], d: Math.hypot(...c.pos.map((v, i) => v - c.look[i])), pitch: Math.asin((c.pos[1] - c.look[1]) / Math.hypot(...c.pos.map((v, i) => v - c.look[i]))), fov: c.fov }; yaw = Math.atan2(c.pos[0] - c.look[0], c.pos[2] - c.look[2]); };
  sel(Object.keys(SCENES), cur, open); sel(['min', 'low', 'medium', 'high', 'ultra'], V.R.tier, v => V.R.setTier(v));
  const aim = () => { const { look, d, pitch, fov } = orbit; dev.cam([look[0] + Math.sin(yaw) * Math.cos(pitch) * d, look[1] + Math.sin(pitch) * d, look[2] + Math.cos(yaw) * Math.cos(pitch) * d], look, fov, 0, false); };
  canvas.onpointermove = e => { if (e.buttons && orbit) { yaw -= e.movementX * 0.005; orbit.pitch = Math.max(-0.2, Math.min(1.5, orbit.pitch + e.movementY * 0.005)); aim(); } };
  canvas.onwheel = e => { if (orbit) { orbit.d *= Math.exp(e.deltaY * 0.001); aim(); } };
  await open(cur);
  let last = performance.now();
  const loop = now => { requestAnimationFrame(loop); const dt = Math.min(0.05, (now - last) / 1000); last = now; if (g && !g.loading) { g.step(dt); V.frame(g, dt, dt); } };
  requestAnimationFrame(loop);
} else document.body.classList.add('bare');
dev.ready = true;
