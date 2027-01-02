// Runs the game's set builders in Node, without a browser. Canvases and textures are stubs;
// everything the builders place is recorded as plain data.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const noop = () => {};
const grad = { addColorStop: noop };
const ctx2d = new Proxy({}, {
  get(t, k) {
    if (k in t) return t[k];
    if (k === 'measureText') return s => ({ width: String(s).length * (parseFloat(/(\d+(\.\d+)?)px/.exec(t.font || '')?.[1] || 10)) * 0.55 });
    if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') return () => grad;
    if (k === 'getImageData' || k === 'createImageData') return (a, b, c, d) => { const w = c || a, h = d || b; return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; };
    return noop;
  },
  set(t, k, v) { t[k] = v; return true; },
});

let mods;
export async function gfx() {
  if (mods) return mods;
  globalThis.document = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => ctx2d }) };
  globalThis.createImageBitmap = async () => ({ width: 4, height: 4, close: noop });
  globalThis.fetch = async url => {
    const f = fileURLToPath(String(url).split('?')[0]);
    if (f.endsWith('.webp')) return new Response(fs.existsSync(f) ? new Uint8Array(4) : null, { status: fs.existsSync(f) ? 200 : 404 });
    return fs.existsSync(f) ? new Response(fs.readFileSync(f)) : new Response(null, { status: 404 });
  };
  const G = '../../../games/recursion/js/gfx/';
  const names = ['three', 'kit', 'geo', 'sets', 'models', 'materials', 'signs', 'quality', 'course', 'dress', 'pom', 'post', 'fx', 'actors', 'people', 'looks'];
  mods = Object.fromEntries(await Promise.all(names.map(async n => [n, await import(G + n + '.js')])));
  await mods.models.loadModels();
  return mods;
}

// What each fitting call means. Positions are in the caller's frame and are moved into the world here.
// Returns [list, record].
const REC = {
  door: (x, z, ry, { w = 1.1, h = 2.2, c = '#3a3a40', mat = 'metal', double = false } = {}) => ['openings', { kind: 'door', at: [x, 0, z], yaw: ry, w, h, sill: 0, double: double || undefined, mat, color: c }],
  win: (x, y, z, w, h, ry, c = '#ffc890', { on = 1, cols = 1, rows = 1 } = {}) => ['openings', { kind: 'window', at: [x, y - h / 2, z], yaw: ry, w, h, sill: y - h / 2, inner: true, lit: on, color: c, cols: cols > 1 ? cols : undefined, rows: rows > 1 ? rows : undefined }],
  view: (kind, x, y, z, w, h, ry, { cols = 2, curtain = null } = {}) => ['openings', { kind: 'window', at: [x, y - h / 2, z], yaw: ry, w, h, sill: y - h / 2, view: kind, cols, curtain: curtain || undefined }],
  glazing: (x0, z0, x1, z1, h, { gap = 1.6, sill = 0 } = {}, k) => ['openings', { kind: 'glazing', at: [(x0 + x1) / 2, sill, (z0 + z1) / 2], from: [x0, z0], to: [x1, z1], yaw: Math.atan2(-(z1 - z0), x1 - x0), w: Math.hypot(x1 - x0, z1 - z0), h: (h ?? k.h) - sill, sill, gap }],
  table: (x, z, w = 1.2, d = 0.8, h = 0.76, mat = 'wood', c = '#ffffff', ry = 0) => ['props', { id: 'kit:table', at: [x, 0, z], yaw: ry, size: [w, h, d], mat, color: c, top: h }],
  rtable: (x, z, r = 0.45, h = 0.76, c = '#e0e0e0') => ['props', { id: 'kit:rtable', at: [x, 0, z], yaw: 0, size: [r * 2, h, r * 2], color: c, top: h, round: true }],
  desk: (x, z, w = 1.8, d = 0.9, ry = 0, mat = 'walnut', c = '#ffffff') => ['props', { id: 'kit:desk', at: [x, 0, z], yaw: ry, size: [w, 0.78, d], mat, color: c, top: 0.78 }],
  chair: (x, z, ry, c = '#6a5040', name = null) => (name ? null : ['props', { id: 'kit:chair', at: [x, 0, z], yaw: ry, size: [0.46, 0.95, 0.5], color: c }]),
  stool: (x, z, h = 0.72, c = '#7a2020') => ['props', { id: 'kit:stool', at: [x, 0, z], yaw: 0, size: [0.4, h + 0.08, 0.4], color: c }],
  counter: (x0, z0, x1, z1, h = 1.05, body = ['wood', '#a08070']) => ['props', { id: 'kit:counter', at: [(x0 + x1) / 2, 0, (z0 + z1) / 2], yaw: 0, size: [x1 - x0, h, z1 - z0], mat: body[0], color: body[1], top: h }],
  sofa: (x, z, ry, w = 2, c = '#6a6a70', mat = 'fabric') => ['props', { id: 'kit:sofa', at: [x, 0, z], yaw: ry, size: [w, 0.85, 0.9], mat, color: c }],
  shelf: (x, z, ry, w = 1.6, h = 2.2, i = 0, mat = 'wood') => ['props', { id: 'kit:shelf', at: [x + Math.sin(ry) * 0.175, 0, z + Math.cos(ry) * 0.175], yaw: ry, size: [w, h, 0.35], mat }],
  kitchen: (x0, x1, z, c = '#d8d4cc') => ['props', { id: 'kit:kitchen', at: [(x0 + x1) / 2, 0, z + 0.3], yaw: 0, size: [x1 - x0, 2.25, 0.6], color: c, top: 0.92 }],
  rug: (x, z, w, d, i = 0) => ['props', { id: 'kit:rug', at: [x, 0, z], yaw: 0, size: [w, 0.01, d], variant: i }],
  tree: (x, z, h = 7, y = 0, tint = '#ffffff', kind) => ['props', { id: 'kit:tree', at: [x, y, z], yaw: 0, size: [h * 0.7, h, h * 0.7], variant: kind }],
  house: (x, z, ry, { w = 9, d = 7, h = 3, c = '#b8b0a0', mat = 'siding', y = 0, floors = 1, lit = 0 } = {}) => ['props', { id: 'kit:house', at: [x, y, z], yaw: ry, size: [w, h * floors, d], mat, color: c, floors, lit }],
  front: (x, z, ry, w, h, { kind = 'shop', mat = 'concrete', c = '#707070', sign = null, neon = null, awning = null } = {}) => ['props', { id: 'kit:front', at: [x, 0, z], yaw: ry, size: [w, h, 8], variant: kind, mat, color: c, text: sign?.[0] || neon || undefined, awning: awning || undefined }],
  tower: (x, z, w, d, h, { y = 0 } = {}) => ['props', { id: 'kit:tower', at: [x, y, z], yaw: 0, size: [w, h, d] }],
  skyline: (cx, cz, r0, r1, n, o = {}) => ['scenery', { kind: 'skyline', at: [cx, o.y ?? -5, cz], r: [r0, r1], h: [o.h0 ?? 30, o.h1 ?? 140], arc: [o.a0 ?? 0, o.a1 ?? 6.283], n, lit: o.on ?? 0.4 }],
  peaks: (R = 600, h = 150, c = '#5a6070', { snow = null, a0 = 0, a1 = 6.283, cx = 0, cz = 0 } = {}) => ['scenery', { kind: 'peaks', at: [cx, 0, cz], r: R, h, color: c, snow: snow || undefined, arc: [a0, a1] }],
  terrain: (mat, c, { R = 300, amp = 20, soft = 40, fn = null } = {}) => ['scenery', { kind: 'terrain', mat, color: c, r: R, amp: fn ? undefined : amp, soft: fn ? undefined : soft, custom: fn ? true : undefined }],
  water: (x0, z0, x1, z1, y = 0, c = '#0a1a20', { wave = 0.3, foam = 0 } = {}) => ['scenery', { kind: 'water', rect: [x0, z0, x1, z1], y, color: c, wave, foam: foam || undefined }],
  grass: (x0, z0, x1, z1, n, s = 0.7, tint = '#ffffff') => ['scenery', { kind: 'grass', rect: [x0, z0, x1, z1], n, h: s, color: tint }],
  rail: (x0, z0, x1, z1, y = 0, h = 1, c = '#2a2c30') => ['scenery', { kind: 'rail', from: [x0, z0], to: [x1, z1], y, h, color: c }],
  pipes: (a, b, n = 3, c = '#5a5e64', r = 0.05) => ['scenery', { kind: 'pipes', from: a, to: b, n, r, color: c }],
  strip: (x0, y, z0, x1, z1, c, e = 4) => ['scenery', { kind: 'strip', from: [x0, y, z0], to: [x1, y, z1], color: c, e }],
  weather: (kind, n, c, box) => ['fx', { name: 'weather:' + kind, n, color: c, box }],
  halo: (x, y, z, c, s = 1, k = 1) => ['fx', { name: 'halo', at: [x, y, z], color: c, scale: s, k }],
  shaft: (x, y, z, c, r, h, k) => ['fx', { name: 'shaft', at: [x, y, z], color: c, r, h, k }],
  holo: (geo, c, x, y, z, k = 1) => ['fx', { name: 'holo', at: [x, y, z], color: c, k }],
  sky: (kind, o = {}) => ['sky', { kind, ...o }],
};
const LAMPS = {
  panelLight: (x, y, z, w = 1.2, d = 0.4) => ({ fixture: 'panel', src: [x, y, z], size: [w, d] }),
  hangLamp: (x, y, z) => ({ fixture: 'pendant', src: [x, y, z] }),
  sconce: (x, y, z, ry) => ({ fixture: 'sconce', src: [x, y, z], yaw: ry }),
  tlamp: (x, y, z) => ({ fixture: 'tablelamp', src: [x, y + 0.4, z] }),
  flamp: (x, z) => ({ fixture: 'floorlamp', src: [x, 1.5, z] }),
  post: (x, z, ry) => ({ fixture: 'streetlamp', src: [x + Math.sin(ry) * 2, 7, z + Math.cos(ry) * 2] }),
  neon: (t, c, x, y, z, h, ry = 0) => ({ fixture: 'neon', src: [x, y, z], yaw: ry }),
  boxSign: (t, f, b, x, y, z, h, ry = 0) => ({ fixture: 'sign', src: [x, y, z], yaw: ry }),
  view: (k, x, y, z, w, h, ry) => ({ fixture: 'window', src: [x, y, z], yaw: ry, size: [w, h] }),
  station: (x, z, ry) => ({ fixture: 'screen', src: [x, 1.18, z], yaw: ry }),
  front: (x, z, ry) => ({ fixture: 'shopfront', src: [x, 1.5, z], yaw: ry }),
};

// Builds one set variant and returns the Kit (before baking) with everything recorded.
export async function record(id, variant, tier = 'high') {
  const { kit, sets, geo, signs, quality, three: THREE } = await gfx();
  const { layout } = await import('../../../games/recursion/core/layouts.js');
  const k = new kit.Kit(id, variant, layout(id), quality.QUALITY[tier]);
  const R = { openings: [], props: [], scenery: [], fx: [], signs: [], sky: [], lamps: new Map(), shell: null, solids: [] };
  const stack = [], undo = [];
  let layer;
  const world = (g, p) => new THREE.Vector3(...p).applyMatrix4(g.M).toArray();
  const turn = (g, ry = 0) => { const e = g.M.elements; return ry + Math.atan2(-e[2], e[0]); };
  const wrap = (o, name, f) => { const own = Object.hasOwn(o, name), old = o[name]; o[name] = function (...a) { return f.call(this, old, a); }; undo.push(() => { if (own) o[name] = old; else delete o[name]; }); };
  const put = (list, r) => { if (layer) r.layer = layer; R[list].push(r); return r; };

  for (const name of new Set([...Object.keys(REC), ...Object.keys(LAMPS)])) wrap(k, name, function (old, a) {
    const top = stack[stack.length - 1];
    // fittings inside fittings are part of their parent, except loose models
    const nested = top && ['front', 'skyline', 'house'].includes(top.name);
    if (REC[name] && !nested) {
      const args = name === 'glazing' ? [a[0], a[1], a[2], a[3], a[4], a[5], this] : a;
      const r = REC[name](...args);
      if (r) { if (r[1].at && !['halo', 'shaft', 'holo'].includes(name)) { r[1].at = world(this.g, r[1].at); if (r[1].yaw !== undefined) r[1].yaw = turn(this.g, r[1].yaw); } put(r[0], r[1]); }
    }
    stack.push({ name, lamp: LAMPS[name]?.(...a) });
    try { return old.apply(this, a); } finally { stack.pop(); }
  });
  wrap(k, 'lamp', function (old, a) { const l = old.apply(this, a); const f = [...stack].reverse().find(s => s.lamp); if (f) R.lamps.set(l, f.lamp); return l; });
  wrap(k, 'layer', function (old, a) { layer = a[0]; try { return old.apply(this, a); } finally { layer = undefined; } });
  wrap(k, 'shell', function (old, a) {
    const o = a[0] || {}, edges = old.apply(this, a);
    R.shell = { floor: o.floor === undefined ? ['cfloor', '#808080'] : o.floor, wall: o.wall === undefined ? ['plaster', '#a0a0a0'] : o.wall, ceil: o.ceil === undefined ? ['plaster', '#808080'] : o.ceil, trim: o.trim, wains: o.wains, h: this.h, pad: this.pad,
      edges: edges.map(e => ({ ...e, open: !!o.skip?.(e) })) };
    return edges;
  });
  wrap(k, 'obj', function (old, [name, x, y, z, ry = 0, s = 1]) { const md = mods.models.MODELS[name]; put('props', { id: name, at: [x, y, z], yaw: ry, size: md.size.map(v => v * s), moving: true }); return old.call(this, name, x, y, z, ry, s); });
  wrap(geo.Geo.prototype, 'model', function (old, a) {
    const [md, x, y, z, ry = 0, s = 1, o = {}] = a;
    if (md) { const sc = Array.isArray(s) ? s : [s, s, s]; put('props', { id: md.name, at: world(this, [x, y, z]), yaw: turn(this, ry), size: md.size.map((v, i) => v * sc[i]), scale: s === 1 ? undefined : s, tint: o.tint && o.tint !== '#ffffff' ? o.tint : undefined }); }
    return old.apply(this, a);
  });
  // raw boxes drawn by the set itself
  wrap(geo.Geo.prototype, 'box', function (old, a) {
    if (!stack.length && !layer && this.cur.key !== 'glow' && this.cur.key !== 'glass') {
      const b = new THREE.Box3(new THREE.Vector3(a[0], a[1], a[2]), new THREE.Vector3(a[3], a[4], a[5])).applyMatrix4(this.M);
      R.solids.push({ box: [...b.min.toArray(), ...b.max.toArray()], mat: this.cur.key, color: '#' + new THREE.Color(...this.color).getHexString() });
    }
    return old.apply(this, a);
  });
  wrap(geo.Geo.prototype, 'cyl', function (old, a) {
    const [x, y, z, r, h] = a;
    if (!stack.length && !layer && r >= 0.25 && this.cur.key !== 'glow') R.solids.push({ cyl: [x, y, z, r, h], mat: this.cur.key, color: '#' + new THREE.Color(...this.color).getHexString() });
    return old.apply(this, a);
  });

  // signage: remember which drawing each atlas cell holds
  const cells = new Map(); let depth = 0;
  for (const name of Object.getOwnPropertyNames(signs.Atlas.prototype)) {
    if (['constructor', 'cell', 'dispose', 'fit'].includes(name)) continue;
    wrap(k.atlas, name, function (old, a) {
      depth++; const uv = old.apply(this, a); depth--;
      if (!depth && !cells.has(uv)) cells.set(uv, { kind: name, args: a });
      return uv;
    });
  }
  const sign = (uv, at, yaw, w, h, o) => {
    if (stack.some(s => ['front', 'view', 'shelf', 'rug', 'station', 'sign'].includes(s.name))) return;
    const c = cells.get(uv); if (!c || c.kind === 'paper') return;
    const text = c.args.flat().find(v => typeof v === 'string' && !v.startsWith('#') && !/sans|serif|monospace/.test(v));
    put('signs', { kind: c.kind, text: Array.isArray(c.args[0]) ? c.args[0].join(' / ') : text, at: world(k.g, at), yaw: turn(k.g, yaw), size: [w, h], ...o });
  };
  const framed = f => function (old, a) { f(...a); stack.push({ name: 'sign' }); try { return old.apply(this, a); } finally { stack.pop(); } };
  wrap(k, 'sign', framed((uv, x, y, z, w, h, ry = 0, e = 1.5) => sign(uv, [x, y, z], ry, w, h, { e })));
  wrap(k, 'glowSign', framed((uv, x, y, z, w, h, ry = 0, e = 3) => sign(uv, [x, y, z], ry, w, h, { e, glow: true })));
  wrap(k, 'decal', framed((uv, x, y, z, w, d) => sign(uv, [x, y, z], 0, w, d, { flat: true })));
  wrap(k, 'frame', framed((uv, x, y, z, w, h, ry = 0) => sign(uv, [x, y, z], ry, w, h, { framed: true })));
  wrap(k, 'tv', framed((x, y, z, w, ry, uv) => { if (uv) sign(uv, [x, y, z], ry, w, w * 0.5625, { tv: true }); }));
  wrap(k, 'monitor', function (old, a) { stack.push({ name: 'station' }); try { return old.apply(this, a); } finally { stack.pop(); } });

  try { sets.SETS[id](k); } finally { for (const u of undo.reverse()) u(); }
  return { k, R };
}
