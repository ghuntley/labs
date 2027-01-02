// Showcase of the renderer, effects and world kit, staged after moments of the film.
//   node tests/shrek-the-third/tools/shot.mjs --script tests/shrek-the-third/gfx/showcase.mjs [--out dir] [--q high]
//   node tests/shrek-the-third/gfx/shoot.mjs tests/shrek-the-third/gfx/showcase.mjs street,campfire
// Each shot names the film second it echoes in `ref`.
const G = '/games/shrek-the-third/';
const { SETS } = await import(G + 'core/registry.js');
const { rng, fbm2, noise2, smooth, lerp, clamp, spline } = await import(G + 'core/math.js');
const K = await import(G + 'core/kit.js');
const { mergeGeometries } = await import(G + 'vendor/addons/utils/BufferGeometryUtils.js');
const { RoundedBoxGeometry } = await import(G + 'vendor/addons/geometries/RoundedBoxGeometry.js');

const PI = Math.PI, TAU = PI * 2;
const ALL = ['nature', 'outdoor', 'fixtures', 'furniture', 'tabletop', 'clutter', 'buildings', 'held', 'decals'];
const face = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);

// ------------------------------------------------------------------ building helpers
function builder(ctx, h = () => 0) {
  const { THREE, R, root, world: W, fx } = ctx, bins = new Map(), crowds = [], ticks = [], owned = [];
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
  const mat = m => (m.isMaterial ? m : typeof m === 'string' ? R.material(m) : R.material(m[0], m[1]));
  // metre UVs projected along the dominant axis
  const metre = g => {
    const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
      if (ay > ax && ay > az) { uv[i * 2] = p.getX(i); uv[i * 2 + 1] = -p.getZ(i); }
      else if (ax > az) { uv[i * 2] = -p.getZ(i) * Math.sign(n.getX(i)); uv[i * 2 + 1] = p.getY(i); }
      else { uv[i * 2] = p.getX(i) * Math.sign(n.getZ(i) || 1); uv[i * 2 + 1] = p.getY(i); }
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
  };
  const B = {
    ...ctx, W, h, mat, crowds, ticks,
    add(o) { if (o) root.add(o); return o; },
    // prop standing on the ground (or at o.y)
    put(kind, x, z, yaw = 0, o = {}) {
      const { y, rx, rz, ...rest } = o, p = W.prop(kind, rest);
      p.position.set(x, y ?? h(x, z), z); p.rotation.set(rx || 0, yaw, rz || 0, 'YXZ'); root.add(p); return p;
    },
    many(kind, list, o = {}) { return list.length ? B.add(W.scatter(kind, list.map(l => (l.length === 4 ? [l[0], h(l[0], l[1]) - (o.sink ?? 0.1), l[1], l[2], l[3]] : l.length === 2 ? [l[0], h(l[0], l[1]), l[1], 0, 1] : l)), { ...o, sink: 0, format: 'xyz' })) : null; },
    field(kind, n, rect, o = {}) { return B.many(kind, K.scatter(n, rect, o), o); },
    batch(items) { return B.add(W.batch(items.map(([kind, x, y, z, yaw = 0, scale = 1, tint]) => ({ kind, pos: [x, y ?? h(x, z), z], yaw, scale, ...(tint ? { tint } : {}) })))); },
    // merged static geometry
    geo(m, g, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, keepUV = false) {
      const mt = mat(m); let q = g.index ? g.toNonIndexed() : g.clone(); g.dispose();
      for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k);
      q.clearGroups(); q.applyMatrix4(M4.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), S));
      if (!keepUV) metre(q);
      if (!bins.has(mt)) bins.set(mt, []); bins.get(mt).push(q); return B;
    },
    // box with its base at y
    box(m, w, hh, d, x, y, z, ry = 0, bev = 0) { return B.geo(m, bev ? new RoundedBoxGeometry(w, hh, d, 1, Math.min(bev, w / 2.1, hh / 2.1, d / 2.1)) : new THREE.BoxGeometry(w, hh, d), x, y + hh / 2, z, ry); },
    cyl(m, r0, r1, hh, x, y, z, n = 16) {
      const g = new THREE.CylinderGeometry(r1, r0, hh, n), uv = g.attributes.uv, c = TAU * Math.max(r0, r1);
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * c, uv.getY(i) * hh);
      return B.geo(m, g, x, y + hh / 2, z, 0, 0, 0, true);
    },
    lathe(m, prof, x, y, z, n = 20) {
      const g = new THREE.LatheGeometry(prof.map(([r, v]) => new THREE.Vector2(r, v)), n), uv = g.attributes.uv, p = g.attributes.position, c = TAU * Math.max(...prof.map(q => q[0]));
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * c, p.getY(i) + Math.hypot(p.getX(i), p.getZ(i)) * 0.5);
      return B.geo(m, g, x, y, z, 0, 0, 0, true);
    },
    beam(m, a, b, w, d = w) {
      const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), L = D.length(), g = new THREE.BoxGeometry(w, L, d);
      metre(g); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.normalize()));
      return B.geo(m, g, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, 0, 0, 0, true);
    },
    // extruded outline in the XY plane, centred on z
    slab(m, pts, depth, x, y, z, ry = 0, holes = [], bev = 0) {
      const sh = new THREE.Shape(pts.map(p => new THREE.Vector2(...p)));
      for (const o of holes) sh.holes.push(new THREE.Path(o.map(p => new THREE.Vector2(...p))));
      const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: bev > 0, bevelSize: bev, bevelThickness: bev, bevelSegments: 1, curveSegments: 8 }); g.translate(0, 0, -depth / 2);
      return B.geo(m, g, x, y, z, ry, 0, 0, true);
    },
    // a surface fn(u, v) -> [x, y, z]
    surf(m, fn, nu, nv, uvk = [1, 1], flip = false) {
      const g = new THREE.PlaneGeometry(1, 1, nu, nv), p = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < p.count; i++) { const u = uv.getX(i), v = uv.getY(i); p.setXYZ(i, ...fn(u, v)); uv.setXY(i, u * uvk[0], v * uvk[1]); }
      if (flip) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) [a[i], a[i + 1]] = [a[i + 1], a[i]]; }
      g.computeVertexNormals(); return B.geo(m, g, 0, 0, 0, 0, 0, 0, true);
    },
    // a lumpy mound standing at (x, y, z)
    mound(m, x, y, z, rx, ry, rz, seed = 1, amp = 0.12, n = 28) {
      return B.surf(m, (u, v) => { const a = u * TAU, e = v * PI / 2, c = Math.cos(e), k = 1 + amp * fbm2(Math.cos(a) * c * 2 + seed * 7, Math.sin(a) * c * 2 + v * 2, 3, seed); return [x + Math.sin(a) * c * rx * k, y + Math.sin(e) * ry * k - 0.3 * (1 - v), z + Math.cos(a) * c * rz * k]; }, n, n >> 1, [TAU * rx, ry * 1.6]);
    },
    // a tapering tube along a path
    tube(m, pts, r0, r1, n = 8, seg = 10) {
      const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), F = c.computeFrenetFrames(seg, false), L = c.getLength();
      return B.surf(m, (u, v) => { const i = Math.round(v * seg), o = c.getPointAt(i / seg), r = lerp(r0, r1, v), a = u * TAU; o.addScaledVector(F.normals[i], Math.cos(a) * r).addScaledVector(F.binormals[i], Math.sin(a) * r); return [o.x, o.y, o.z]; }, n, seg, [TAU * r0, L]);
    },
    // a single mesh, for things that need their own treatment
    mesh(m, g, x = 0, y = 0, z = 0, ry = 0) { const o = new THREE.Mesh(g, mat(m)); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; owned.push(g); root.add(o); return o; },
    light(pos, color, intensity, range, o = {}) { return R.addLight({ pos, color, intensity, range, ...o }); },
    emit(name, pos, o = {}) { return fx.emit(name, { pos, ...o }); },
    decals(list) { return B.add(W.decals(list.map(d => (Array.isArray(d) ? { kind: d[0], pos: [d[1], d[4] ?? h(d[1], d[2]), d[2]], size: d[3], rot: d[1] * 1.7 + d[2], ...(d[5] || {}) } : d)))); },
    crowd(kind, spots, anim = 'idle', o = {}) {
      try {
        const c = ctx.cast.crowd(spots.length, { kind, anim, seed: 7 + crowds.length, scaled: true, ...o });
        spots.forEach((s, i) => { if (i < (c.count ?? spots.length)) c.set(i, [s[0], s[1] ?? h(s[0], s[2]), s[2]], s[3] || 0); });
        c.play?.(anim); root.add(c.object); crowds.push(c); return c;
      } catch (e) { console.warn('crowd', e); return null; }
    },
    // painted sign or window on a canvas
    canvas(w, hh, draw) { const c = document.createElement('canvas'); c.width = w; c.height = hh; draw(c.getContext('2d'), w, hh); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; owned.push(t); return t; },
    own(m) { owned.push(m); return m; },
    done() {
      for (const [m, list] of bins) { const g = mergeGeometries(list); list.forEach(q => q.dispose()); const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; owned.push(g); root.add(o); }
      bins.clear();
      return { update(dt) { for (const c of crowds) c.update?.(dt); for (const f of ticks) f(dt); }, dispose() { for (const c of crowds) c.dispose?.(); for (const o of owned) o.dispose(); } };
    },
  };
  return B;
}
// Outline of an arch, base centred on (cx, y0). point > 0 sharpens it.
function arch(w, hh, cx = 0, y0 = 0, point = 0, n = 10) {
  const r = w / 2, rise = r * (1 + point), spring = hh - rise, out = [[cx - r, y0], [cx + r, y0]];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * PI, c = Math.cos(a), s = Math.sin(a);
    out.push([cx + r * c * (point ? 1 - 0.25 * point * s : 1), y0 + spring + rise * (point ? s ** (1 + point * 0.6) : s)]);
  }
  return out;
}
const rect = (w, hh, cx = 0, y0 = 0) => [[cx - w / 2, y0], [cx + w / 2, y0], [cx + w / 2, y0 + hh], [cx - w / 2, y0 + hh]];
const curve = (pts, n = 40) => Array.from({ length: n + 1 }, (_, i) => spline(pts, i / n));

// ------------------------------------------------------------------ staging
let seq = 0;
async function stage(C, o) {
  const id = 'showcase' + ++seq, h = o.terrain || (() => o.floor ?? 0);
  let built;
  SETS[id] = { id, look: o.look || 'day', ambience: 'none', bounds: o.bounds || [-200, -60, -200, 200, 200, 200], floor: o.floor === undefined ? 0 : o.floor, floorMat: o.floorMat || 'grass',
    terrain: o.terrain, water: o.water, marks: { start: [0, h(0, 0), 0, 0], center: [0, h(0, 0), 0, 0], ...(o.marks || {}) }, colliders: o.colliders || [], props: {}, emitters: [],
    env: o.env || {}, kit: ALL, view: async () => ({ build: async ctx => { built = builder(ctx, h); await o.build(built); return built.done(); } }) };
  let n = 0;
  const cast = [...new Set([...(o.cast || []).map(c => c[0]), ...(o.extra || [])])];
  await C.stage({ set: id, cast, props: ALL, run: async g => {
    const who = (who, x, z, yaw = 0, opt = {}) => {
      const { y, id: aid, look, anim, body, ...rest } = opt;
      const a = g.spawn(aid || 'a' + n++, who, [x, y ?? h(x, z), z, yaw], { mode: 'fixed', solid: false, seed: n + 3, ...rest });
      if (look) a.look(look); if (anim) a.anim(anim, { loop: true }); for (const k in body || {}) a.effect(k, body[k]);
      return a;
    };
    for (const c of o.cast || []) who(...c);
    await o.run?.(g, who, built);
  } });
  delete SETS[id];
  await C.step(1 / 30);
  return C.g;
}
const aim = (C, s) => C.g.cam.shot({ pos: s.cam.slice(0, 3), look: s.cam.slice(3, 6), fov: s.fov || 45, aperture: s.aperture || 0, focus: s.focus });
// Runs timed cues: [[secondsBeforeEnd, fn(g, C)], ...]
async function cues(C, list, total) {
  let left = total;
  for (const [before, fn] of [...list].sort((a, b) => b[0] - a[0])) {
    if (left - before > 0.02) await C.seek(left - before, 4);
    left = Math.min(left, before); fn(C.g, C);
  }
  if (left > 0.04) await C.seek(left, 4);
}

// Big pale letters standing on a hillside.
function hillsideSign(B, text, x, z, size, yaw = 0, level = 0.6) {
  const chars = [...text], W = 160, H = 256, w = size * 0.62 * chars.length, cs = Math.cos(yaw), sn = Math.sin(yaw), pos = [], uv = [], idx = [];
  const tex = B.canvas(W * chars.length, H, c => {
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.font = `bold ${H}px "DejaVu Sans", Arial, sans-serif`;
    chars.forEach((ch, i) => { if (ch === ' ') return; const m = c.measureText(ch), th = m.actualBoundingBoxAscent || H * 0.73; c.save(); c.translate((i + 0.5) * W, H - 4); c.scale((W * 0.82) / m.width, (H * 0.94) / th); c.fillText(ch, 0, 0); c.restore(); });
  });
  const step = w / chars.length;
  chars.forEach((ch, i) => {
    if (ch === ' ') return;
    const lx = -w / 2 + (i + 0.5) * step, y = lerp(B.h(x + lx * cs, z - lx * sn), B.h(x, z), level) - size * 0.06, k = pos.length / 3, lean = (((i * 53) % 7) - 3) * 0.012 * size;
    pos.push(lx - step / 2, y, 0, lx + step / 2, y, 0, lx + step / 2 + lean, y + size, 0, lx - step / 2 + lean, y + size, 0);
    uv.push(i / chars.length, 0, (i + 1) / chars.length, 0, (i + 1) / chars.length, 1, i / chars.length, 1); idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  });
  const g = new B.THREE.BufferGeometry(); g.setAttribute('position', new B.THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new B.THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = B.own(B.R.shade(new B.THREE.MeshStandardMaterial({ map: tex, color: '#f6eedc', alphaTest: 0.5, roughness: 0.8, side: B.THREE.DoubleSide }), { kind: 'stone' }));
  const o = B.mesh(m, g, x, 0, z, yaw); o.userData.s3skip = true; return o;
}

const SCENES = {};

// ------------------------------------------------------------------ the wooded hills above Far Far Away
SCENES.hills = async C => {
  const sx = -45, sz = -110;
  const h = (x, z) => {
    const up = smooth((40 - z) / 230), ridge = 120 - (x + 160) * 0.3 + fbm2(x * 0.012, 3, 3, 4) * 30;
    const far = smooth((-z - 200) / 150) * (110 + fbm2(x * 0.008, 9, 3, 6) * 60);
    return Math.max(up * ridge, far) + fbm2(x * 0.015, z * 0.015, 4, 2) * 16 * up + Math.abs(fbm2(x * 0.035, z * 0.015, 3, 8)) * 14 * up;
  };
  await stage(C, { look: 'morning', terrain: h, bounds: [-400, -50, -400, 400, 400, 300], env: { sun: { el: 24, az: 75 }, shadowRange: 130, fog: { density: 0.0011, falloff: 0.005 }, volumetrics: 0.5, clouds: 0.15 },
    build: B => {
      B.add(B.W.terrain({ bounds: [-450, -450, 450, 150], height: h, res: 160, layers: [{ mat: 'grass', tint: '#3e5226', scale: 3 }, { mat: 'moss', tint: '#4a5a26', noise: 0.4, noiseScale: 30, scale: 3 }, { mat: 'meadow', circle: [sx, sz + 6, 30], amount: 0.6 }] }));
      const clear = (x, z) => !(Math.abs(x - sx) < 56 && z > sz - 10 && z < sz + 20);
      const tints = ['#4e6a2c', '#5a702e', '#66762e', '#486430', '#74782e', '#56702e', '#42602e'];
      B.field('oak', 520, [-240, -230, 220, 10], { gap: 7.5, size: [1.5, 2.3], ok: clear, tints, near: 45, seed: 3, sink: 6.5 });
      B.field('bush', 600, [-220, -200, 200, 20], { gap: 5, size: [4, 6.5], ok: (x, z) => !(Math.abs(x - sx) < 52 && z > sz - 8 && z < sz + 9), tints, near: 0, far: 900, seed: 5, sink: 1.5, variants: ['a', 'b'] });
      B.field('oak', 160, [-300, -380, 400, -230], { gap: 14, size: [2.5, 3.5], tints, near: 0, seed: 8, sink: 8 });
      B.field('cypress', 30, [-200, -180, 200, 0], { gap: 10, size: [1.5, 2.2], ok: clear, seed: 6 });
      hillsideSign(B, 'FAR FAR AWAY', sx, sz, 13, 0.1);
      B.add(B.W.backdrop({ kind: 'hills', radius: 700, y: 0, height: 50 }));
    } });
  return [{ ref: 230, cam: [-10, h(sx, sz) - 8, 40, -25, h(sx, sz) - 4, sz], fov: 44 }];
};

// ------------------------------------------------------------------ a Far Far Away boulevard
async function boulevard(C, wrecked) {
  const r = rng(12);
  const h = (x, z) => smooth((-z - 110) / 160) * (70 + fbm2(x * 0.01, z * 0.01, 3, 3) * 50) + smooth((Math.abs(x) - 60) / 150) * 30 * smooth((-z - 60) / 80);
  const row = ['house_tall:manor', 'shopfront:boutique', 'house:villa', 'house_tall:tower', 'shopfront:apothecary', 'house_tall:tudor', 'shopfront:bakery', 'house:villa', 'house_tall:manor', 'shopfront:tavern', 'house_tall:tower', 'shopfront:boutique', 'house:tudor'];
  const red = ['#7a3a28', '#8a4a2c', '#6e3226', '#94602e'];
  const cast = wrecked ? [['shrek', 3.6, 9, PI + 0.6, { base: 'arms_crossed', face: 'disgust' }], ['donkey', 5.4, 9.4, PI + 0.4], ['puss', 2.3, 10, PI + 0.9], ['artie', 6.8, 10.2, PI + 0.1]]
    : [['tree:ed', -6.5, 9, 2.4, { base: 'fight_idle' }], ['tree:steve', 6.8, 5, -2.2, { base: 'fight_idle' }], ['witch', -3, 9, 2.6, { base: 'fight_idle', held: 'broom' }], ['knight:evil', 2, 2, 0.3, { base: 'fight_idle', held: 'sword' }]];
  await stage(C, { look: wrecked ? 'occupied' : 'day', terrain: h, floorMat: 'stone', bounds: [-60, -10, -120, 60, 80, 60], cast,
    env: wrecked ? { sun: { el: 20, az: 150 }, shadowRange: 40 } : { sun: { el: 42, az: -35 }, shadowRange: 40, fog: { density: 0.0022 } },
    build: B => {
      const stone = ['stone_trim', { tint: '#cfc2aa', grime: 0.4 }];
      B.add(B.W.terrain({ bounds: [-30, -130, 30, 50], y: 0, layers: [{ mat: 'cobble', tint: '#a89680', scale: 0.7 }, { mat: 'dirt', noise: wrecked ? 0.35 : 0.12, noiseScale: 6, amount: wrecked ? 0.8 : 0.4 }, { mat: 'flagstone', rects: [[-30, -130, -9, 50], [9, -130, 30, 50]], wobble: 0, soft: 0.1 }] }));
      B.add(B.W.terrain({ bounds: [-400, -420, 400, 200], height: (x, z) => (Math.abs(x) < 28 && z > -128 && z < 48 ? -1 : h(x, z) - 0.05), res: 120, preset: 'meadow' }));
      // pavements and the planted median
      for (const s of [-1, 1]) { B.box(['flagstone', { tint: '#b8ab98' }], 4, 0.18, 170, s * 11, 0, -40); B.box(stone, 0.3, 0.22, 170, s * 9, 0, -40, 0, 0.04); }
      B.box(stone, 2.2, 0.3, 120, 0, 0, -45, 0, 0.05); B.box(['grass', { tint: wrecked ? '#6a6440' : '#56663a' }], 1.7, 0.34, 119.5, 0, 0, -45);
      B.add(B.W.grass({ bounds: [-0.8, -100, 0.8, 14.5], y: 0.34, kind: wrecked ? 'dry' : 'lawn', density: 1.5 }));
      const palms = []; for (let z = 10; z > -100; z -= 13) palms.push([0, 0.3, z, r() * 6, r.range(0.95, 1.15)]);
      B.many('palm:tall', palms);
      // houses
      for (const s of [-1, 1]) row.forEach((k, i) => { const z = 22 - i * 8.2 - (s > 0 ? 3 : 0); B.put(row[(i + (s > 0 ? 4 : 0)) % row.length], s * 16.5, z, -s * PI / 2, { y: 0.1, scale: [1.1, 1.15 + (i % 3) * 0.12, 1.1], grime: wrecked ? 1 : undefined, fx: i % 4 === 0 }); });
      for (let i = 0; i < 4; i++) B.put(row[(i * 3) % row.length], (i < 2 ? -1 : 1) * (16 + (i % 2) * 9), -92 - (i % 2) * 4, 0, { y: 0, scale: 1.2, fx: false, lod: 1 });
      const trees = [], cyp = [], lamps = [];
      for (const s of [-1, 1]) for (let i = 0; i < 12; i++) { const z = 18 - i * 9 + (s > 0 ? -4 : 0); if (i % 3 === 2) lamps.push([s * 9.6, 0.18, z, 0, 1.1]); else trees.push([s * 10, 0.18, z, r() * 6, r.range(1.15, 1.4)]); }
      for (let i = 0; i < 16; i++) cyp.push([(i % 2 ? 1 : -1) * (22 + r() * 6), 0, 10 - i * 7, r() * 6, r.range(2, 2.6)]);
      if (wrecked) { B.many('dead_tree', trees.filter((_, i) => i % 3 !== 1).map(t => [t[0], t[1], t[2], t[3], 0.9])); B.many('oak:a', trees.filter((_, i) => i % 3 === 1).map(t => [t[0], t[1], t[2], t[3], 0.7]), { tints: ['#6a5a30', '#7a4a28'] }); }
      else B.many('oak:b', trees.map(t => [t[0], t[1], t[2], t[3], t[4] * 0.55]), { tints: red });
      B.many('cypress', cyp); B.many('lamppost:double', lamps);
      // distant hill and castle
      B.field('oak', 160, [-300, -330, 300, -120], { gap: 12, size: [2, 3], near: 0, seed: 4, ok: (x, z) => Math.hypot(x + 90, z + 300) > 60 && !(x > 10 && x < 110 && z > -215 && z < -170) });
      B.put('castle_far', -110, -330, 0.3, { y: h(-110, -330) - 12, scale: 0.9 });
      hillsideSign(B, 'FAR FAR AWAY', 60, -200, 11, -0.25);
      B.add(B.W.backdrop({ kind: 'mountains', radius: 500, y: 0 }));
      if (wrecked) {
        B.add(B.W.clutter({ theme: 'ruins', bounds: [-9, -60, -1.3, 20], count: 40, anywhere: true, seed: 2, keepOut: [] }));
        B.add(B.W.clutter({ theme: 'ruins', bounds: [1.3, -60, 9, 20], count: 40, anywhere: true, seed: 5, keepOut: [[4.5, 9.5, 3.5], [5, 17, 3]] }));
        const c = B.put('cart:empty', 5.5, -6, 0.7); c.rotation.z = 1.4; c.position.y = 0.8;
        B.put('carriage:coach', -5.5, -22, 2.2, { grime: 1 }); B.put('c_wreck', -6, 2, 1, { scale: 1.6 }); B.put('c_sandbags', 6.5, 4, -1.2, { scale: 1.3 });
        B.put('barrel:b', -3, 12, 0.6, { rx: PI / 2, y: 0.33 }); B.put('crate:b', -6.5, 12.5, 0.4); B.put('c_rubble:a', 3.5, 3, 0, { scale: 1.8 });
        for (let i = 0; i < 3; i++) B.put('bunting', 0, -8 - i * 22, 0.1 * i, { y: 7.5, scale: [3, 1.6, 1], rz: 0.06 * (i - 1) });
        B.decals(Array.from({ length: 26 }, (_, i) => [['scorch', 'crack', 'ash', 'dirt', 'papers'][i % 5], r.range(-8, 8), r.range(-40, 18), r.range(2, 4.5), 0]));
        B.put('c_sandwich_board', -3.5, 5, 0.5, { scale: 1.3 }); B.put('c_lumber', 7, -16, -1.3, { scale: 1.5 });
        B.emit('fire', [-6, 0.2, -14], { scale: 1.3 }); B.emit('smoke', [-6, 1, -14], { scale: 2.5, color: '#4a4440' });
        B.emit('smoke', [14, 10, -70], { scale: 5, color: '#5a5450' }); B.emit('smoke', [-16, 12, -90], { scale: 6, color: '#5a5450' });
        B.emit('embers', [-6, 1.5, -14], { size: [3, 3, 3] });
      } else {
        B.put('carriage:coach', -6.5, -10, 0.25); B.put('stall:fruit', 11, -14, -PI / 2, { y: 0.18 }); B.put('cart:apples', 7, -30, 2.8);
        B.batch(Array.from({ length: 10 }, (_, i) => [i % 2 ? 'c_planter:round' : 'urn:planted', (i % 2 ? 1 : -1) * 12.3, 0.18, 16 - i * 8, 0, 1.1]));
        B.emit('smoke', [-30, 10, -40], { scale: 7, color: '#3e3a3c', rate: 1.5 }); B.emit('smoke', [-14, 14, -100], { scale: 6, color: '#55504e' });
        const spots = Array.from({ length: 26 }, (_, i) => { const s = i % 2 ? 1 : -1; return [s * r.range(2, 8), 0, r.range(-45, 6), r.range(-0.6, 0.6) + (i % 3 ? PI : 0)]; });
        B.crowd('townsfolk', spots, 'panic');
      }
    } });
  return wrecked ? [{ ref: 3466, cam: [5.5, 2.8, 18, 1, 3.4, -20], fov: 50 }] : [{ ref: 2158, cam: [-3.2, 3.4, 22, -2, 6.5, -30], fov: 50 }];
}
SCENES.street = C => boulevard(C, false);
SCENES.occupied = C => boulevard(C, true);

// A pictorial leaded window: sunrise over green hills and a castle.
function leadedWindow(B, seed = 1) {
  return B.canvas(512, 1024, (c, w, hh) => {
    const r = rng(seed), lead = '#1a120e'; c.lineJoin = 'round';
    const pane = (pts, col, lw = 5) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fillStyle = col; c.fill(); c.strokeStyle = lead; c.lineWidth = lw; c.stroke(); };
    const disc = (x, y, R, col, lw = 5) => { c.beginPath(); c.arc(x, y, R, 0, TAU); c.fillStyle = col; c.fill(); c.strokeStyle = lead; c.lineWidth = lw; c.stroke(); };
    const sx = w / 2, sy = hh * 0.36, warm = ['#f6b83a', '#f09a2a', '#f7cc58', '#ea7a2a'];
    for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU, b = ((i + 1) / 28) * TAU, R = 1200; pane([[sx, sy], [sx + Math.cos(a) * R, sy + Math.sin(a) * R], [sx + Math.cos(b) * R, sy + Math.sin(b) * R]], i % 2 ? warm[(i >> 1) % 4] : ['#3a6ec0', '#4a86d0', '#e86a4a', '#5a96d8'][(i >> 1) % 4]); }
    for (const R of [230, 160]) { c.beginPath(); c.arc(sx, sy, R, 0, TAU); c.strokeStyle = lead; c.lineWidth = 5; c.stroke(); }
    disc(sx, sy, 95, '#f8a830'); disc(sx, sy, 62, '#ffd860');
    const hill = (y0, amp, ph, cols) => { for (let i = 0; i < 8; i++) { const f = u => y0 + Math.sin(u * 5 + ph) * amp, a = i / 8, b = (i + 1) / 8; pane([[a * w, f(a)], [(a + b) / 2 * w, f((a + b) / 2)], [b * w, f(b)], [b * w + 20, hh + 10], [a * w + 20, hh + 10]], r.pick(cols)); } };
    hill(hh * 0.55, 30, seed, ['#6a9a3a', '#5a8a40', '#7aa040']);
    // castle
    const cx = w / 2, cy = hh * 0.56;
    for (const [dx, tw, th] of [[-70, 34, 110], [70, 34, 110], [-36, 40, 150], [36, 40, 150], [0, 50, 200]]) { pane([[cx + dx - tw / 2, cy], [cx + dx + tw / 2, cy], [cx + dx + tw / 2, cy - th], [cx + dx - tw / 2, cy - th]], '#f0e0c0'); pane([[cx + dx - tw / 2 - 6, cy - th], [cx + dx + tw / 2 + 6, cy - th], [cx + dx, cy - th - tw * 1.6]], '#c8402a'); pane([[cx + dx - 6, cy - th + 50], [cx + dx + 6, cy - th + 50], [cx + dx + 6, cy - th + 22], [cx + dx - 6, cy - th + 22]], '#3a5aa0', 3); }
    hill(hh * 0.6, 18, seed + 2, ['#4e8a34', '#6aa03a', '#3e7a3a']);
    pane([[cx - 10, hh * 0.6], [cx + 10, hh * 0.6], [cx + 90, hh], [cx - 60, hh]], '#e8c890');
    hill(hh * 0.78, 40, seed + 4, ['#3a7a3a', '#c85a7a', '#d88aa0', '#5a9a3a', '#8a5ab0']);
    for (let i = 0; i < 9; i++) { const x = r.range(40, w - 40), y = r.range(hh * 0.8, hh * 0.97); for (let k = 0; k < 5; k++) disc(x + Math.cos(k * 1.257) * 14, y + Math.sin(k * 1.257) * 14, 11, r.pick(['#e8506a', '#f0a0b0', '#f8e070']), 3); disc(x, y, 8, '#f8c030', 3); }
    for (let i = 0; i < 26; i++) for (const x of [0, w - 26]) pane([[x, i * 40], [x + 26, i * 40], [x + 26, i * 40 + 40], [x, i * 40 + 40]], i % 2 ? '#b82a2a' : '#2a4aa0', 4);
    c.globalCompositeOperation = 'multiply'; for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(120,90,60,${r() * 0.12})`; c.fillRect(r() * w, r() * hh, r.range(4, 30), r.range(2, 8)); }
  });
}

// ------------------------------------------------------------------ the throne hall
SCENES.hall = async C => {
  const D = 1.6, top = -8; // dais height and the front edge of the dais
  const cast = [['shrek', 1.2, -10, -1.25, { y: D, id: 'shrek', held: 'greatsword', base: 'idle_nervous', face: 'confused' }], ['fiona', -3.6, -10.6, 0.9, { y: D, face: 'sheepish' }],
    ['townsman:noble', -1.0, -10, 1.5, { y: D, base: 'kneel' }], ['donkey', 3.4, -10.4, -1.0, { y: D }], ['puss', 2.7, -9.4, -0.8, { y: D }],
    ['townsman:herald', -4.8, -12, 0.6, { y: D }], ['townswoman:noble', 4.8, -12, -0.6, { y: D }], ['knight', -5.6, -9, 1.2, { y: D, held: 'halberd' }]];
  await stage(C, { look: 'palace', floorMat: 'stone', bounds: [-12, -2, -18, 12, 20, 16], cast, colliders: [K.block(0, -12, 16, D, 8)],
    env: { interior: true, sun: { el: 34, az: 160, intensity: 3, shadow: 1, color: '#ffd098' }, ambient: { intensity: 0.4, color: '#b8a0a0' }, exposure: 0.95, volumetrics: 2, shadowRange: 22 },
    build: B => {
      const wall = ['castle_stone', { tint: '#a89480', grime: 0.3, scale: 1.6, pom: 0.03 }], trim = ['marble', { tint: '#cbb89c', rough: 0.45 }], red = ['velvet', { tint: '#8a1420' }], gold = 'gold';
      const floor = B.mesh(['marble_check', { scale: 1.5 }], new B.THREE.PlaneGeometry(24, 34).rotateX(-PI / 2), 0, 0, -1); floor.castShadow = false;
      B.R.addReflector({ object: floor, floor: true, strength: 0.25 });
      // shell with window openings
      const win = [arch(4.4, 9, 0, 6, 0.5), arch(1.3, 7.5, -3.4, 6.3, 0.6), arch(1.3, 7.5, 3.4, 6.3, 0.6)];
      B.slab(wall, rect(24, 20), 0.8, 0, 0, -16.4, 0, win);
      const side = [-10, -2, 6].map(z => arch(2.4, 7, z, 6, 0.5));
      B.slab(wall, rect(34, 20, 1, 0), 0.8, -12.4, 0, 0, PI / 2, side); B.slab(wall, rect(34, 20, -1, 0), 0.8, 12.4, 0, 0, PI / 2, side.map(o => o.map(([a, b]) => [-a, b])));
      B.box(wall, 24, 20, 0.8, 0, 0, 16.4); B.box(['wood_panel', { tint: '#5a3a28' }], 26, 0.6, 36, 0, 19, 0);
      const glass = ['stained_glass', { scale: 1.2, emitK: 1.1 }];
      for (const s of [-1, 1]) B.mesh(glass, new B.THREE.PlaneGeometry(24, 9), s * 12.7, 10, -2, -s * PI / 2).castShadow = false;
      const pic = leadedWindow(B), gm = B.own(new B.THREE.MeshBasicMaterial({ map: pic, color: new B.THREE.Color(1.5, 1.4, 1.3) }));
      B.mesh(gm, new B.THREE.PlaneGeometry(4.5, 9.1), 0, 10.5, -16.7).castShadow = false;
      for (const s of [-1, 1]) { const g = new B.THREE.PlaneGeometry(1.4, 7.6), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, (s < 0 ? 0 : 0.65) + uv.getX(i) * 0.35); B.mesh(gm, g, s * 3.4, 10.05, -16.7).castShadow = false; }
      for (const [w, hh, x, y, p] of [[4.4, 9, 0, 6, 0.5], [1.3, 7.5, -3.4, 6.3, 0.6], [1.3, 7.5, 3.4, 6.3, 0.6]]) {
        B.slab(trim, arch(w + 0.7, hh + 0.7, x, y - 0.35, p), 0.3, 0, 0, -15.95, 0, [arch(w, hh, x, y, p)], 0.04);
      }
      B.box(trim, 24, 0.5, 0.5, 0, 5.2, -15.9, 0, 0.05); B.box(trim, 24, 0.6, 0.6, 0, 16.5, -15.9, 0, 0.05);
      for (const s of [-1, 1]) { B.box(trim, 0.5, 0.5, 32, s * 11.9, 5.2, 0); B.box(trim, 0.6, 0.6, 32, s * 11.9, 16.5, 0); B.box('wood_panel', 0.2, 2.4, 32, s * 11.9, 0, 0); }
      // dais, stairs, carpet and balustrades
      B.box(trim, 16, D, 8, 0, 0, top - 4); B.box(red, 4.4, 0.03, 8, 0, D, top - 4);
      const n = 8, rise = D / n, run = 0.42;
      for (let i = 0; i < n; i++) { const hh = D - i * rise, z = top + (i + 0.5) * run; B.box(trim, 9, hh, run, 0, 0, z); B.box(red, 4.4, hh + 0.02, run + 0.02, 0, 0, z + 0.01); for (const s of [-1, 1]) B.box(gold, 0.08, hh + 0.03, run + 0.03, s * 2.1, 0, z + 0.015); }
      B.box(red, 4.4, 0.03, 20, 0, 0, top + n * run + 10); for (const s of [-1, 1]) B.box(gold, 0.08, 0.04, 20, s * 2.1, 0, top + n * run + 10);
      const bal = [[0.12, 0], [0.12, 0.08], [0.07, 0.14], [0.13, 0.35], [0.06, 0.6], [0.1, 0.7], [0.1, 0.78]];
      for (const s of [-1, 1]) {
        const x = s * 4.7, z1 = top + n * run;
        B.beam(trim, [x, D + 1, top], [x, 1.2, z1], 0.34, 0.2); B.beam(trim, [x, D + 0.1, top], [x, 0.3, z1], 0.3, 0.3);
        for (let i = 0; i < 9; i++) { const u = (i + 0.5) / 9; B.lathe(trim, bal, x, lerp(D, 0.2, u) + 0.18, lerp(top, z1, u), 10); }
        B.box(trim, 0.6, 1.6, 0.6, x, 0, z1 + 0.2, 0, 0.04); B.put('urn:bronze', x, z1 + 0.2, 0, { y: 1.6, scale: 0.7 });
        B.box(trim, 3.2, 0.2, 0.34, s * 6.4, D + 0.95, top - 0.2); for (let i = 0; i < 8; i++) B.lathe(trim, bal, s * (5.1 + i * 0.38), D + 0.17, top - 0.2, 10); B.box(trim, 3.2, 0.17, 0.3, s * 6.4, D, top - 0.2);
        // columns and vault ribs
        for (const z of [-7.6, 0, 8]) { B.box(trim, 1.8, 1, 1.8, s * 7.6, z < -7 ? D : 0, z, 0, 0.05); B.put('pillar:marble', s * 7.6, z, 0, { y: (z < -7 ? D : 0) + 1, scale: [1.5, 2.4, 1.5] }); }
        B.box(trim, 1.4, 3, 32, s * 7.6, 15.4, 0);
      }
      for (const z of [-14, -7.6, 0, 8]) B.slab(trim, rect(15, 5, 0, 14.2), 0.7, 0, 0, z, 0, [arch(13.6, 4.4, 0, 14.1, -0.4, 16)]);
      // furnishings
      B.put('throne:gold', -1.1, -14.6, 0, { y: D, scale: 1.2 }); B.put('throne:gold', 1.1, -14.6, 0, { y: D, scale: 1.1 });
      B.put('tapestry_hang:crest', 0, -15.9, 0, { y: D + 0.3, scale: [1.3, 0.9, 1] });
      const pats = [['#8a1c24', 'bend', 'crown'], ['#2a4a8a', 'check', 'fleur'], ['#b07a20', 'vstripes', 'sun'], ['#3a6a3a', 'split', 'tree']];
      [-8.6, -6, 6, 8.6].forEach((x, i) => B.fx.cloth({ kind: 'banner', pos: [x, 15.5, -15.7], size: [2, 9], color: pats[i][0], pattern: pats[i][1], emblem: pats[i][2], wind: 0.3 }));
      for (const s of [-1, 1]) {
        B.put('candelabra', s * 3, -14.5, 0, { y: D, scale: 1.2 }); B.put('urn:planted', s * 5.8, -15, 0, { y: D, scale: 1.4 });
        for (const z of [-6, 2, 10]) { B.fx.cloth({ kind: 'banner', pos: [s * 11.6, 14, z], yaw: -s * PI / 2, size: [1.8, 7], color: z === 2 ? '#2a4a8a' : '#8a1c24', emblem: 'crown', wind: 0.3 }); B.put('suit_of_armour:halberd', s * 11.2, z, -s * PI / 2); }
        B.put('candelabra', s * 6.2, -3, 0, { scale: 1.3 });
      }
      B.put('chandelier:gold', 0, 2, 0, { y: 9, scale: 1.8 }); B.fx.rope({ from: [0, 19, 2], to: [0, 12.3, 2], kind: 'chain', taut: true, width: 0.08 });
      // light through the glass
      B.R.addVolume({ type: 'shaft', pos: [0, 11, -16], to: [-2.5, 0, -3], radius0: 2.2, radius: 3.2, color: '#ffd8a0', intensity: 0.9 });
      for (const z of [-10, -2, 6]) B.R.addVolume({ type: 'shaft', pos: [12, 10, z], to: [4, 0, z + 5], radius: 1.5, color: '#ffd0a0', intensity: 0.6 });
      B.emit('dust_motes', [0, 5, -9], { size: [10, 8, 10], scale: 0.6, count: 40 });
      B.light([1, 6, -5], '#ffd8b0', 40, 18, { priority: 2 }); B.light([0, 8, -14.5], '#ffb070', 30, 12);
      const r = rng(3); B.crowd('nobles', Array.from({ length: 24 }, (_, i) => [(i % 2 ? 1 : -1) * r.range(3.4, 6.5), 0, r.range(-2, 10), PI + (i % 2 ? 0.5 : -0.5)]), 'idle');
    } });
  return [{ ref: 304, cam: [0, 1.7, -1.5, 0, 4.8, -12], fov: 52, aperture: 0.15, focus: 8.6, t: 1.3, cues: [[1.2, g => g.actor('shrek').anim('knight', { hold: true })]] }, { name: 'wide', cam: [5, 5, 13, -1, 4, -10], fov: 55, t: 0.2 }];
};

// ------------------------------------------------------------------ the Poisoned Apple
SCENES.tavern = async C => {
  const cast = [['charming', 0.2, -1.5, 0.2, { base: 'talk_excited', face: 'smirk' }], ['hook', -2.6, -2.6, 1.2, { base: 'arms_crossed' }], ['evilqueen', 2.6, -2.8, -1.1, { held: 'goblet' }],
    ['witch', -1.8, -4.6, 0.5, { base: 'cheer' }], ['cyclops', 4.6, -5, -0.8], ['mabel', -5.6, -5.6, 0.3], ['rumple', 1.6, -4.4, -0.3, { base: 'clap' }], ['horseman', -4.2, -1.2, 1.3, { held: 'tankard' }],
    ['pirate:burly', 3.9, 0.2, -1.4, { base: 'sit', held: 'mug' }], ['stromboli', -3.6, 2.2, 2.2, { base: 'sit' }], ['witch:crone', -1.6, -0.2, 2.3], ['pirate', 1.9, -0.6, -2.2, { held: 'tankard' }], ['redhood', 2.4, 1.6, -1.9], ['dwarf:evil', -1.2, -3.4, 0.8]];
  await stage(C, { look: 'tavern', floorMat: 'wood', bounds: [-9, -2, -8, 9, 7, 8], cast, colliders: K.room(-8, -7, 8, 7, 5.5),
    marks: { start: [0, 0, 5, 0], center: [0, 0, -1, 0] },
    env: { interior: true, sun: { intensity: 0.5 }, ambient: 0.6, fog: { density: 0.014 }, exposure: 1.25, dress: { theme: 'tavern', density: 1, keepOut: [[0, -1, 4], [0, 4, 2.5]] } },
    build: B => {
      const beam = ['timber', { tint: '#4a3020', grime: 0.6 }], wall = ['stone_rough', { tint: '#7a6a5a', grime: 0.8 }];
      B.box(['planks_worn', { tint: '#5e4632', grime: 0.6 }], 16, 0.2, 14, 0, -0.2, 0);
      B.box(wall, 16.6, 5.5, 0.4, 0, 0, -7.2); B.box(wall, 16.6, 5.5, 0.4, 0, 0, 7.2); B.box(wall, 0.4, 5.5, 14, -8.2, 0, 0); B.box(wall, 0.4, 5.5, 14, 8.2, 0, 0);
      B.box(['planks_worn', { tint: '#3e2c20' }], 16, 0.3, 14, 0, 5.5, 0);
      B.box(['wood_panel', { tint: '#4a3020' }], 16, 1.4, 0.1, 0, 0, -6.95); for (const s of [-1, 1]) B.box(['wood_panel', { tint: '#4a3020' }], 0.1, 1.4, 14, s * 7.95, 0, 0);
      for (let z = -6; z <= 6; z += 3) { B.box(beam, 16, 0.4, 0.35, 0, 5.1, z, 0, 0.03); for (const s of [-1, 1]) { B.box(beam, 0.35, 5.5, 0.35, s * 7.8, 0, z, 0, 0.03); B.beam(beam, [s * 7.8, 3.8, z], [s * 6.4, 5.2, z], 0.22); } }
      for (const x of [-5, 5.5]) for (const z of [-3, 3]) { B.box(beam, 0.4, 5.5, 0.4, x, 0, z, 0, 0.04); B.beam(beam, [x, 4, z], [x + 1.2, 5.2, z], 0.22); B.beam(beam, [x, 4, z], [x - 1.2, 5.2, z], 0.22); B.put('lantern', x + (x < 0 ? 0.45 : -0.45), z, 0, { y: 2.3, scale: 1.2 }); B.box('iron', 0.5, 0.05, 0.05, x + (x < 0 ? 0.3 : -0.3), 2.9, z); }
      for (let x = -6; x <= 6; x += 3) B.box(beam, 0.25, 0.25, 14, x, 5.25, 0);
      // hearth and bar
      B.put('fireplace:stone', 1.5, -6.5, 0, { scale: 1.3, light: 1.6 }); B.box(wall, 2.2, 2, 1, 1.5, 3.8, -6.6);
      B.put('shield_wall:round', 1.5, -6.05, 0, { y: 4.1 });
      B.box(['wood_panel', { tint: '#5a3820' }], 4.4, 1.05, 0.7, -5.2, 0, -4.4, 0, 0.03); B.box(['wood_fine', { tint: '#6a4428' }], 4.7, 0.08, 0.95, -5.2, 1.05, -4.4, 0, 0.02);
      for (const y of [1.5, 2.2, 2.9]) { B.box(beam, 4, 0.06, 0.35, -5.2, y, -6.8); for (let i = 0; i < 6; i++) B.put(i % 2 ? 'bottles:tavern' : 'bottles:wine', -6.9 + i * 0.68, -6.8, 0, { y: y + 0.06, scale: 1.1 }); }
      B.put('mugs:pewter', -6, -4.4, 0.3, { y: 1.13 }); B.put('mugs', -4, -4.3, 1, { y: 1.13 }); B.put('lantern', -5, -4.4, 0, { y: 1.13 });
      for (let i = 0; i < 3; i++) B.put('stool', -6.5 + i * 1.3, -3.5, i);
      B.put('c_kegs', 5.6, -6.4, 0, { scale: 1.3 }); B.put('piano:upright', 7.5, -4.5, -PI / 2);
      // tables
      const table = (x, z, ry) => { B.put('table_round', x, z, ry); B.put('candle:trio', x, z, ry, { y: 0.8, light: 2.5 }); B.put('mugs', x + 0.3, z + 0.15, ry, { y: 0.8 }); B.put('plates:dirty', x - 0.25, z - 0.1, ry + 1, { y: 0.8, scale: 0.8 }); };
      table(3, 0.4, 0.3); B.put('chair:tavern', 3.95, 0.2, -1.4); B.put('chair:tavern', 2.9, -0.6, 0.1);
      table(-2.8, 1.6, 1); B.put('chair:tavern', -3.65, 2.25, 2.2); B.put('stool', -2.2, 0.8, 0);
      B.put('table_long:rustic', 5.8, 3.5, PI / 2); B.put('feast:tavern', 5.8, 3.5, PI / 2, { y: 0.86 }); B.put('bench', 4.8, 3, PI / 2); B.put('bench', 4.8, 5, PI / 2);
      B.put('chandelier:wheel', 0, -1.5, 0, { y: 3.3, scale: 1.1, light: false }); B.fx.rope({ from: [0, 5.5, -1.5], to: [0, 5.2, -1.5], kind: 'chain', taut: true });
      for (const x of [-1.5, 4]) B.put('torch_wall', x, -6.95, 0, { y: 2 });
      B.put('painting:frog', -7.9, 0, PI / 2, { y: 1.8 }); B.put('painting:seascape', 7.9, 0, -PI / 2, { y: 2 }); B.put('cauldron:empty', -0.8, -6, 0);
      B.light([1, 2.6, 1.5], '#ffb070', 7, 9, { priority: 2, glow: 0.3 }); B.light([0, 3.2, -1.5], '#ffa050', 12, 10, { flicker: 'candle', priority: 1, glow: 0.5 });
      B.emit('mist', [0, 3.8, -2], { size: [14, 2, 10], color: '#8a6a50', opacity: 0.25 });
      const r = rng(9); B.crowd('villains', Array.from({ length: 14 }, (_, i) => { const x = (i % 2 ? 1 : -1) * r.range(2.5, 6.8), z = r.range(-5.5, -3.8) + (i > 9 ? 5 : 0); return [x, 0, z, face(x, z, 0, -1)]; }).filter(p => !(p[0] < -2.8 && p[2] < -3.8)), 'cheer');
    } });
  return [{ ref: 1050, cam: [0.4, 2.1, 4.6, 0, 1.4, -3], fov: 55, aperture: 0.3, focus: 6.1 }];
};

// ------------------------------------------------------------------ the funeral garden
SCENES.funeral = async C => {
  // a formal pond: straight far edge at z = -4, with a rounded landing on the right
  const W = -0.3, edge = -4, lx = 4.2, lz = -3.2, lr = 3.4;
  const inPond = (x, z) => Math.min(z - edge, 14 - z, 22 - Math.abs(x));
  const h = (x, z) => (inPond(x, z) > 0.2 ? -1.6 : 0) + smooth((Math.hypot(x, z) - 45) / 80) * (14 + fbm2(x * 0.02, z * 0.02, 3, 2) * 14);
  const cast = [['lillian:mourning', 2.1, -0.9, -0.25, { y: 0.07, face: 'sad', held: 'flowers' }], ['shrek', 3.6, -1.3, -0.3, { y: 0.07, base: 'idle_sad', face: 'sad' }], ['fiona', 4.9, -1.1, -0.55, { y: 0.07, base: 'idle_sad', face: 'sad', look: [3.6, 1.8, -1.3] }],
    ['donkey', 6.2, -2.2, -0.7, { y: 0.07 }], ['pig:horst', -3.6, -4.7, 0.3, { y: 0.07, face: 'sad' }], ['pig:dieter', -2.75, -4.8, 0.2, { y: 0.07, face: 'sad' }], ['pig:heimie', -1.9, -4.7, 0.15, { y: 0.07, face: 'sad' }], ['puss', -4.5, -4.6, 0.4, { y: 0.07, face: 'sad' }], ['pinocchio', -1.1, -4.7, 0.1, { y: 0.07, face: 'sad' }], ['wolf', -2.3, -6, 0.2, { y: 0 }]];
  await stage(C, { look: 'overcast', terrain: h, water: W, cast, colliders: [K.pillar(lx, lz, lr, 1.6, { y: -1.6 })],
    env: { exposure: 0.85, fog: { density: 0.006, color: '#868c96' }, sky: { zenith: '#5a6270', horizon: '#969ca6', cloudLit: '#a4a8b0', cloudDark: '#4e545e' }, saturation: 0.75, contrast: 1.04, shadowRange: 25 },
    build: B => {
      const r = rng(5), trim = ['stone_trim', { tint: '#a8a296', moss: 0.25, grime: 0.5, scale: 0.6 }], pave = ['flagstone', { tint: '#8e8a82', wet: 0.5 }];
      const t = B.add(B.W.terrain({ bounds: [-150, -150, 150, 150], height: h, res: 120, water: W, layers: [{ mat: 'grass', tint: '#44582e' }, { mat: 'meadow', tint: '#56623a', noise: 0.3, amount: 0.5 }, { mat: 'mud', below: -0.3 }, { mat: 'gravel', rect: [-22, -11, 22, -4], wobble: 0.3 }] }));
      B.R.addWater({ kind: 'pond', y: W, pos: [0, W, 5], size: [45, 19], color: '#1c2622', shallow: '#2e3a30', ground: () => -1.6, ripple: 0.1, opacity: 0.95 });
      // stone kerb and the landing
      B.box(trim, 45, 1.7, 0.6, 0, -1.6, edge - 0.2, 0, 0.04);
      for (const s of [-1, 1]) B.box(trim, 0.6, 1.7, 19, s * 22.2, -1.6, 5, 0, 0.04);
      B.lathe(trim, [[0, -1.6], [lr, -1.6], [lr, -0.12], [lr + 0.15, -0.08], [lr + 0.15, 0.02], [lr, 0.06], [0, 0.06]], lx, 0, lz, 48);
      B.cyl(pave, lr - 0.2, lr - 0.2, 0.02, lx, 0.05, lz, 48);
      B.box(pave, 44, 0.04, 1.6, 0, 0, edge - 1.3);
      B.add(B.W.grass({ on: t, bounds: [-40, -40, 40, 0], kind: 'lawn', density: 1.2 }));
      B.many('hedge:low', [-14.5, -11.5, -8.5, -5.8].map(x => [x, 0, edge - 1.0, 0, 1.1]));
      B.many('hedge:tall', Array.from({ length: 18 }, (_, i) => [-28 + i * 3.3, 0, -24 - Math.cos(i * 0.4) * 2, 0, 1.2]));
      B.many('cypress', [[-17, -14], [-12, -17], [-9.5, -19], [5, -18], [7, -19.5], [9, -18], [16, -15], [-22, -12], [21, -12], [-1, -27]].map(([x, z]) => [x, 0, z, r() * 6, r.range(0.9, 1.3)]));
      B.field('oak', 14, [-30, -34, 36, -16], { gap: 7, size: [0.85, 1.2], tints: ['#5a3a3a', '#4e3a40', '#6a4440', '#4a4034', '#5e4a3a'], seed: 3, ok: x => x > -8 });
      B.field('oak', 16, [-50, -90, 50, -40], { gap: 10, size: [1.2, 1.8], seed: 4, near: 0, tints: ['#3e4e30', '#4a5434'] });
      B.put('keep_tower:spire', -30, -50, 0.5, { scale: [0.6, 1.6, 0.6] }); B.put('keep_tower:spire', -12, -42, 0.5, { scale: [0.35, 0.9, 0.35] });
      B.put('urn:planted', 9, -6, 0, { scale: 1.2 }); B.put('urn:planted', 8.5, -10, 0, { scale: 1.2 });
      B.many('lilypad:a', K.scatter(8, [-10, -3, -3, 2], { gap: 1.5, size: [0.7, 1.2], seed: 2 }).map(([x, z, a, s]) => [x, W + 0.01, z, a, s]));
      B.many('topiary:cone', [[-13, -8], [13, -8], [-19, -7], [19, -7]]);
      B.field('flowers:white', 24, [-25, -22, 25, -12], { gap: 1.5 });
      B.add(B.W.backdrop({ kind: 'hills', radius: 350 }));
      const spots = [];
      for (let row = 0; row < 3; row++) for (let x = -12; x < 11; x += r.range(0.9, 1.5)) { const z = -5.2 - row * 1.3 - r() * 0.6; if (x < -4.6 && row === 0) continue; if (x > -5.2 && x < -0.5 && row < 2) continue; if (x > 0.5 && x < 7.6 && row === 0) continue; spots.push([x, 0, z, face(x, z, 1, 4) * 0.6]); }
      B.crowd('nobles', spots, 'mourn');
      B.emit('mist', [0, 0.3, -14], { size: [40, 2, 10], opacity: 0.35, color: '#a0a8b4' });
    } });
  return [{ ref: 815, cam: [0.4, 0.7, 6.4, 0.6, 1.9, -4], fov: 40, aperture: 0.2, focus: 7.6, cues: [[1.0, g => g.fx('ripple', { pos: [-2.5, W, 2.5], scale: 0.7, color: '#8090a0' })]] }];
};

// ------------------------------------------------------------------ the harbour at dusk
SCENES.harbour = async C => {
  // A cove: tall cliffs on the left and behind, falling away to open sea on the right.
  const shore = (x, z) => -z - 26 - Math.max(0, x + 10) * 0.55 + Math.max(0, -x - 30) * 1.2 + fbm2(x * 0.03, z * 0.03, 3, 2) * 8;
  const h = (x, z) => {
    const d = shore(x, z), n = fbm2(x * 0.06, z * 0.06, 4, 7), ridge = 1 - Math.abs(fbm2(x * 0.05 + z * 0.02, z * 0.05, 3, 11)) * 2.5;
    const tall = 1 - smooth((x - 10) / 90) * 0.75;
    const crag = smooth(d / 10) * 14 + smooth((d - 12) / 10) * 34 + smooth((d - 30) / 20) * 26;
    return -5 + smooth((d + 8) / 8) * 5.5 + crag * tall * (0.75 + 0.4 * ridge) + n * 7 * smooth(d / 8);
  };
  const Y = 1.5, qx = -6, qz = -2;
  const cast = [['dragon', qx - 3, qz - 2, 0.55, { y: Y }], ['fiona', qx + 5, qz + 2.2, 0.35, { y: Y, face: 'sad', id: 'fiona' }], ['lillian', qx + 6.1, qz + 1.4, 0.3, { y: Y }], ['pig:horst', qx + 1.5, qz + 2.6, 0.4, { y: Y }], ['pig:dieter', qx + 2.4, qz + 2.4, 0.4, { y: Y }], ['pig:heimie', qx + 3.3, qz + 2.7, 0.4, { y: Y }], ['dronkey', qx - 8, qz + 1.5, 0.6, { y: Y }], ['dronkey:peanut', qx - 7, qz + 2.4, 0.5, { y: Y }]];
  await stage(C, { look: 'sea-dusk', terrain: h, water: 0, floorMat: 'stone', cast, colliders: [K.block(qx, qz, 20, 6, 8, { y: Y - 6 })],
    env: { sun: { el: 14, az: 65, intensity: 4, color: '#ffb878' }, sky: { zenith: '#4a5c98', horizon: '#c8a088', clouds: 0.3 }, ambient: { intensity: 1.1, color: '#9098c0', ground: '#6a5a50' }, fog: { density: 0.0012, color: '#a09098', sun: 0.4 }, exposure: 0.88, volumetrics: 0.4, shadowRange: 70, groundY: 0, saturation: 1.05, gain: [1.04, 1, 0.92] },
    build: B => {
      const r = rng(8), block = ['stone_rough', { tint: '#b09a7c', scale: 2, moss: 0.5, grime: 0.6, wear: 0.9 }], core = ['stone_rough', { tint: '#6a5c4c', moss: 0.6 }];
      B.add(B.W.terrain({ bounds: [-200, -220, 220, 100], height: h, res: 200, water: 0, layers: [{ mat: 'cliff', tint: '#8a8078', scale: 3 }, { mat: 'rock', tint: '#7a7470', noise: 0.4, noiseScale: 20, scale: 3 }, { mat: 'sand_wet', below: 0.8 }, { mat: 'grass', tint: '#56602e', slope: [0, 30], above: 10, scale: 2 }] }));
      B.R.addWater({ kind: 'sea', y: 0, waves: 0.25, ripple: 0.22, color: '#14283a', reflect: true, foam: 0.2 });
      // a quay of rough-hewn blocks
      B.box(core, 19, 6, 7, qx, Y - 6.1, qz); B.box(['flagstone', { tint: '#a89478', grime: 0.5 }], 19.4, 0.2, 7.4, qx, Y - 0.2, qz);
      for (let row = 0; row < 2; row++) {
        const y = Y - 1.0 - row * 1.1;
        for (let x = -10 + (row % 2) * 0.7; x < 10;) { const w = Math.min(r.range(1.2, 2.4), 10.2 - x); B.box(block, w - 0.06, 1.1, 1.3, qx + x + w / 2, y + r.range(-0.08, 0.08), qz + 3.7 + row * 0.4 + r.range(-0.15, 0.25), r.range(-0.08, 0.08), 0.18); x += w; }
        for (const s of [-1, 1]) for (let z = -4; z < 3.5;) { const w = r.range(1.2, 2.2); B.box(block, 1.3, 1.1, w - 0.06, qx + s * (9.7 + row * 0.25), y + r.range(-0.05, 0.05), qz + z + w / 2, r.range(-0.05, 0.05), 0.12); z += w; }
      }
      B.box(core, 6, 6, 30, qx - 5, Y - 6.05, qz - 18); B.box(['flagstone', { tint: '#a89478' }], 6, 0.2, 30, qx - 5, Y - 0.21, qz - 18);
      for (const x of [-9, -1, 8.5]) B.put('bollard', qx + x, qz + 3.3, 0, { y: Y, scale: 1.3 });
      B.batch([['barrel', qx + 8, Y, qz - 1.5], ['barrel:b', qx + 8.6, Y, qz - 0.8, 1], ['barrel', qx + 7.6, Y, qz - 2.4, 2], ['crate', qx + 8.4, Y, qz - 2.8, 0.3], ['rope_coil', qx + 7.5, Y, qz + 2.8], ['c_crates', qx - 8.5, Y, qz - 2.5, 0.4], ['c_sacks', qx + 4, Y, qz - 2.8, 1], ['fish_crate', qx + 7, Y, qz - 0.5, 0.5], ['c_net', qx + 6, Y, qz - 2.6]]);
      B.put('lamppost', qx + 9, qz + 1.5, 0, { y: Y }); B.put('lamppost', qx - 9.2, qz + 0.5, 0, { y: Y });
      B.decals([['wet', qx + 2, qz, 4, Y], ['moss', qx - 6, qz + 2, 3, Y], ['moss', qx + 6, qz + 2.5, 2.5, Y]]);
      // watchtower on a stepped footing
      const tx = 25, tz = -26;
      B.cyl(block, 7, 6.2, 10, tx, -6, tz, 24); B.cyl(block, 9, 8.6, 8.4, tx, -6, tz, 24); B.cyl(block, 11, 10.6, 7, tx, -6, tz, 24);
      B.put('keep_tower:watch', tx, tz, -0.5, { y: 4, scale: 0.95 });
      for (let i = 0; i < 6; i++) B.cyl(['timber', { wet: 0.6 }], 0.22, 0.2, 4, 8 + i * 3.2, -2.6, -8 - i * 1.5, 8);
      B.put('rowboat', 11, -4, 0.8, { y: -0.2 });
      // rock masses breaking up the cliff foot and face
      B.field('boulder', 16, [-90, -90, 70, 30], { gap: 14, size: [1.5, 3], variants: ['crag', 'slab'], ok: (x, z) => shore(x, z) > -3 && shore(x, z) < 14 && Math.hypot(x - tx, z - tz) > 16 && !(Math.abs(x - qx) < 14 && z > -14), sink: 4, seed: 2, tilt: 0.3 });
      B.many('boulder', [[10, -3, -26, 0.4, 3], [-32, -3, -6, 1, 3.5], [14, -3, -36, 2, 3]], { variants: ['crag', 'slab'] });
      B.field('boulder', 20, [-60, -40, 40, 20], { gap: 5, size: [1, 2.2], ok: (x, z) => Math.abs(shore(x, z) + 3) < 3 && Math.hypot(x - tx, z - tz) > 12 && Math.abs(x - qx + 5) > 5, sink: 0.6, moss: 0.2, seed: 5 });
      const cx = 95, cz = -190; B.cyl(['cliff', { tint: '#8a8078', scale: 3 }], 40, 32, 80, cx, -10, cz, 20);
      B.put('castle_far:plain', cx, cz, -0.4, { y: 70, scale: 0.7 });
      B.field('pine', 40, [-200, -200, 60, -60], { gap: 10, size: [1.2, 1.8], ok: (x, z) => shore(x, z) > 50, seed: 3 });
      B.emit('birds', [30, 26, -30], { variant: 'gull', count: 7, size: [40, 8, 30], scale: 1.3 });
    } });
  return [{ ref: 1236, cam: [6, 4.5, 25, 3, 10, -10], fov: 48 }];
};

// ------------------------------------------------------------------ sailing off into the evening mist
SCENES.voyage = async C => {
  const D = 3, S = D + 2.4;
  const cast = [['shrek', -0.3, -12.2, PI, { y: S }], ['donkey', 1.3, -12.0, PI + 0.2, { y: S }], ['puss', -1.7, -12.9, PI - 0.2, { y: S + 1.1 }]];
  await stage(C, { look: 'sea-dusk', floor: null, water: 0, cast,
    env: { sun: { el: 10, az: -100, intensity: 3, color: '#ffc890' }, sky: { zenith: '#56648c', horizon: '#c8a078', glow: '#f0b070', glowK: 0.6, clouds: 0.2, cloudLit: '#e0b890', cloudDark: '#807888' }, fog: { density: 0.05, falloff: 0.38, color: '#a08058', sun: 0.5, max: 0.95 }, exposure: 0.8, gain: [1.02, 1, 0.9], saturation: 1.15, groundY: 0, shadowRange: 30, volumetrics: 0.3, ambient: { intensity: 1.2, color: '#a0a0b8' } },
    build: B => {
      B.R.addWater({ kind: 'sea', y: 0, waves: 0.25, ripple: 0.25, flow: [0, -0.8] });
      B.put('ship:cog', 0, 0, 0, { y: D });
      // banks of mist lying on the water
      B.emit('fog', [0, 1, -17], { size: [50, 3, 12], color: '#c8a070', scale: 1, opacity: 1.6, rate: 3 });
      B.emit('fog', [10, 3, 30], { size: [160, 8, 50], color: '#c8a070', scale: 2.5, opacity: 1.8, rate: 2.5 });
      B.emit('fog', [8, 0.5, -27], { size: [40, 1.5, 8], color: '#a08060', scale: 0.8, opacity: 1, rate: 2 });
      B.R.addVolume({ type: 'fog', pos: [0, 0, -15], size: [30, 2, 10], color: '#d8b088', intensity: 1 });
      B.R.addVolume({ type: 'fog', pos: [25, 1, 0], size: [40, 4, 20], color: '#d8b088', intensity: 1.2 });
    } });
  return [{ ref: 1260, cam: [6, 6.5, -44, 6, 10.5, -5], fov: 30, t: 2 }];
};

// ------------------------------------------------------------------ Merlin's retreat in the autumn woods
async function glade(C, night) {
  const mx = night ? -14 : -3, mz = night ? -16 : -10; // the hermit's mound
  const mound = (x, z) => { const d = Math.hypot((x - mx) / 7, (z - mz) / 5.5); return d < 1 ? 4.4 * Math.cos(d * PI / 2) ** 0.7 : 0; };
  const h = (x, z) => mound(x, z) + fbm2(x * 0.05, z * 0.05, 3, 4) * 1.2 * smooth((Math.hypot(x, z) - 8) / 20) + smooth((Math.hypot(x, z + 5) - 40) / 60) * (6 + fbm2(x * 0.03, z * 0.03, 3, 9) * 8);
  const path = curve([[-9, 0, 14], [-6, 0, 4], [-3, 0, -1], [-1.5, 0, -4.5]], 16).map(p => [p[0], p[2]]);
  const fx = 0, fz = 0;
  const around = (who, a, d, o = {}) => { const x = fx + Math.sin(a) * d, z = fz + Math.cos(a) * d; return [who, x, z, face(x, z, fx, fz), o]; };
  const cast = night ? [around('shrek', -1.3, 2.7, { face: 'awe', look: [0, 3.4, 0] }), around('donkey', -2.2, 2.8, { face: 'awe' }), around('merlin', 2.6, 3.2, { id: 'merlin', base: 'talk_calm' }), around('puss', 1.25, 2.2, { face: 'awe', look: [0, 3.4, 0] }), around('artie', 1.8, 3.0, { base: 'sit_floor', face: 'awe', look: [0, 3.4, 0] })]
    : [['artie', -5.6, 4.2, face(-5.6, 4.2, -2, -6), { anim: 'walk' }], ['shrek', 6.5, -1, -1.3, { base: 'hands_hips', face: 'confused' }], ['donkey', 8.0, 0.4, -1.6], ['puss', 7.0, 1.2, -1.4], ['merlin', 3.2, -1.0, 1.4, { id: 'merlin', base: 'talk_calm' }]];
  await stage(C, { look: night ? 'campfire' : 'golden', terrain: h, floorMat: 'grass', cast, bounds: [-60, -10, -60, 60, 60, 60],
    env: night ? { autumn: 1, sun: { el: 40, az: 150, intensity: 0.8 }, ambient: { intensity: 1.1, color: '#5a6a90' }, exposure: 1.4, bloom: 0.06, saturation: 0.85, shadowRange: 20, fog: { density: 0.012, color: '#10141e' } }
      : { autumn: 1, sun: { el: 24, az: -40, intensity: 3.4, color: '#ffc080' }, sky: { zenith: '#5c6098', horizon: '#b8a0a8', clouds: 0.15, cloudLit: '#e8b8a8', cloudDark: '#8078a0', intensity: 1.05 }, ambient: { intensity: 1.2, color: '#a8a0b0', ground: '#8a6a40' }, fog: { density: 0.002, color: '#908088', sun: 0.5 }, volumetrics: 0.4, exposure: 0.78, shadowRange: 40, moss: 0.4, gain: [1, 1.02, 0.92], saturation: 1.0 },
    build: B => {
      const r = rng(21), stone = ['rock', { tint: '#9a8c80', moss: 0.4, scale: 0.8 }];
      const t = B.add(B.W.terrain({ bounds: [-120, -120, 120, 80], height: h, res: 180, layers: [{ mat: 'grass', tint: '#6e7030' }, { mat: 'meadow', tint: '#8a8038', noise: 0.45, noiseScale: 12, amount: 0.8 }, { mat: 'autumn_leaves', mask: (x, z) => smooth((Math.hypot(x, z + 4) - 16) / 8), amount: 0.9 },
        { mat: 'moss', tint: '#5e6a2c', mask: (x, z) => smooth(mound(x, z) / 1), amount: 0.7 }, { mat: 'dirt', tint: '#8a6a48', path, width: 1.8, amount: 0.8, wobble: 1 }, { mat: 'dirt', tint: '#6a5444', circle: [fx, fz, 5], soft: 2, amount: night ? 1 : 0 }] }));
      const clear = (x, z) => Math.min(smooth((K.distToPath(x, z, path) - 0.8) / 1), night ? smooth((Math.hypot(x - fx, z - fz) - 4.5) / 2) : 1);
      B.add(B.W.grass({ on: t, bounds: [-30, -30, 30, 20], kind: 'meadow', base: '#4e4c1c', tip: '#a8a04a', alt: '#b8a048', flowers: 0, density: 1.3, size: 0.75, mask: (x, z) => clear(x, z) * (1 - smooth((Math.hypot(x, z + 4) - 18) / 6)) }));
      B.add(B.W.grass({ on: t, bounds: [mx - 8, mz - 7, mx + 8, mz + 7], kind: 'tall', base: '#4a4a1c', tip: '#a0a048', alt: '#b0a050', flowers: 0, density: 1.4, mask: (x, z) => (mound(x, z) > 0.2 && !(Math.abs(x - mx - 1.5) < 2 && z > mz + 2) ? 1 : 0) }));
      // dolmen doorway
      const dx = mx + 1.5, dz = mz + 4.6;
      B.box(['rock', { tint: '#2a2420' }], 2.4, 3.2, 3, dx, -0.2, dz - 1.3);
      B.box(stone, 1.0, 3.2, 1.6, dx - 1.5, -0.3, dz + 0.2, 0.1, 0.25); B.box(stone, 1.1, 3.1, 1.7, dx + 1.5, -0.3, dz + 0.3, -0.15, 0.25);
      B.geo(stone, new RoundedBoxGeometry(5, 1.1, 2.6, 2, 0.3), dx, 3.3, dz + 0.2, 0.05, 0.08, -0.07);
      B.put('door:plank', dx, dz + 0.3, 0, { y: 0, scale: [1.5, 1.2, 1], grime: 0.8 });
      if (!night) { B.put('lantern', dx + 2.6, dz + 1.2, 0, { y: 1.4, scale: 1.2 }); B.box(stone, 0.7, 1.4, 0.7, dx + 2.6, 0, dz + 1.2, 0.3, 0.15); }
      B.many('boulder', [[mx - 5, -0.3, mz + 3.5, 0.3, 0.8], [mx - 3, -0.4, mz + 5, 1, 0.6], [mx + 5.5, -0.3, mz + 3, 2, 0.9], [12, -0.4, -12, 0.5, 1.2], [15, -0.3, -9, 2, 0.7], [-16, -0.3, -6, 1, 1.1]], { variant: 'mossy' });
      // woods ringing the clearing
      const open = (x, z) => Math.hypot(x * 0.8, z + 3) > 17 && !(z > -8 && Math.abs(x) < 30);
      B.field('oak', 50, [-60, -55, 60, -8], { gap: 7, size: [1.3, 1.9], near: 25, variants: ['umbrella', 'umbrella2', 'b'], ok: open, seed: 7 });
      B.field('oak', 40, [-100, -100, 100, -45], { gap: 9, size: [1.5, 2.2], near: 0, seed: 8 });
      B.field('birch', 14, [-40, -40, 40, 10], { gap: 5, size: [1, 1.4], ok: open, seed: 9 });
      B.field('bush', 40, [-35, -35, 35, 15], { gap: 3, size: [1, 1.8], variants: ['a', 'b'], ok: (x, z) => Math.hypot(x * 0.8, z + 3) > 14 && !(z > 2 && Math.abs(x) < 12), seed: 10 });
      B.field('fern', 30, [-25, -25, 25, 15], { gap: 2, size: [1, 1.6], ok: (x, z) => Math.hypot(x, z) > 11 && clear(x, z) > 0.9, seed: 11 });
      B.add(B.W.clutter({ theme: 'autumn', bounds: [-22, -22, 22, 14], on: t, count: 18, seed: 4, keepOut: [[fx, fz, 6], [mx, mz, 7], { path, width: 3 }, [6, -1, 5], [-2, 12, 6]], skip: ['log', 'stump', 'rocks'] }));
      B.decals(Array.from({ length: 10 }, () => ['autumn', r.range(-14, 14), r.range(-8, 8), r.range(1.2, 2.2)]));
      B.add(B.W.backdrop({ kind: 'autumn', radius: 400 }));
      B.put('log:a', 11, -8, 0.4); B.put('c_firewood', mx + 6.5, mz + 5, -0.5);
      if (night) {
        B.put('campfire', fx, fz, 0, { y: 0, scale: 1.5, fx: false });
        B.emit('fire', [fx, 0.15, fz], { scale: 1.3, smoke: false, light: { intensity: 22, range: 14, color: '#ff9448' } });
        B.emit('embers', [fx, 1.2, fz], { size: [1.5, 1.5, 1.5], rate: 0.8 });
        B.emit('smoke_vision', [fx, 0.8, fz], { shape: 'pram', size: 2.6, height: 3.0, color: '#7090ff' });
        B.decals([['ash', fx, fz, 3.5, 0], ['scorch', fx, fz, 4, 0]]);
        B.put('log:a', -0.5, -4.6, 0.1); B.put('stump', 4.6, -2.4, 0); B.put('c_bedroll:rolled', -5, -1.5, 1.2);
        B.emit('fireflies', [0, 0, -10], { size: [30, 3, 16], count: 14 });
      } else {
        B.emit('falling_leaves', [0, 0, -6], { size: [30, 9, 20], variant: 'autumn', rate: 0.8 });
        B.emit('pollen', [0, 0, 0], { size: [20, 4, 14] });
      }
    } });
  return night ? [{ ref: 2774, cam: [0.5, 2.6, 7.4, 0, 2.3, 0], fov: 48, t: 3, cues: [[0.9, g => g.actor('merlin').anim('cast_spell')]] }]
    : [{ ref: 2635, cam: [-1.5, 1.8, 13, -1, 4.4, -10], fov: 46, t: 1.5 }, { name: 'magic', cam: [5.6, 1.6, 6.2, 5.6, 1.3, -0.8], fov: 42, aperture: 0.35, focus: 7.2, t: 1.2, cues: [[1.1, g => { g.actor('merlin').anim('cast_spell'); g.fx('spell_cast', { actor: 'merlin', to: [6.5, h(6.5, -1) + 1.2, -1], dur: 2, color: '#60d890', scale: 0.8 }); }]] }];
}
SCENES.woods = C => glade(C, false);
SCENES.campfire = C => glade(C, true);

// ------------------------------------------------------------------ home in the swamp
SCENES.swamp = async C => {
  const hx = 1, hz = -10, W = -0.5;
  const yard = (x, z) => Math.hypot(x / 11, (z + 3) / 10) + fbm2(x * 0.12, z * 0.12, 2, 5) * 0.25;
  const bank = (x, z) => { const d = Math.hypot((x - hx) / 9, (z - hz + 3) / 6.5); return d < 1 ? 3.4 * Math.cos(d * PI / 2) ** 0.7 : 0; };
  const h = (x, z) => {
    const land = 1 - smooth((yard(x, z) - 0.9) / 0.35), isl = smooth((fbm2(x * 0.07, z * 0.07, 3, 8) + 0.05) * 4) * smooth((yard(x, z) - 1.3) / 0.4);
    return lerp(-1.3, 0, Math.max(land, isl)) + bank(x, z) + fbm2(x * 0.2, z * 0.2, 2, 1) * 0.15;
  };
  const cast = [['shrek', 0.2, -0.5, 0.3, { id: 'shrek', base: 'hold_baby', face: 'smile' }], ['fiona', 1.9, -0.8, -0.4, { id: 'fiona', base: 'hold_baby', face: 'smile' }], ['baby:farkle', -1.6, 0.8, 0.6, { anim: 'crawl' }], ['donkey', -4, -1.5, 0.8, { face: 'grin' }], ['puss', 3.6, 0.6, -0.6]];
  await stage(C, { look: 'swamp', terrain: h, water: W, floorMat: 'dirt', cast, extra: ['baby:fergus', 'baby:felicia'],
    env: { sun: { el: 40, az: -45, intensity: 3.6, color: '#ffd8a0' }, fog: { density: 0.006, color: '#5a6458', sun: 0.6 }, volumetrics: 0.8, exposure: 0.85, shadowRange: 30, ambient: { intensity: 0.8, color: '#90a0a0' }, contrast: 1.1, saturation: 0.82 },
    run: (g, who) => {
      who('baby:fergus', 0.2, -0.5, 0, { face: 'grin' }).attach('shrek', [-0.1, 1.2, 0.8], { base: 'carried', yaw: 0.35 });
      who('baby:felicia', 1.9, -0.8, 0, { face: 'smile' }).attach('fiona', [-0.05, 1.08, 0.58], { base: 'carried', yaw: 0.35 });
    },
    build: B => {
      const r = rng(31), bark = ['bark', { tint: '#7a6454', moss: 0.5, scale: 1.6 }], moss = ['moss', { tint: '#5a6e2a' }];
      const t = B.add(B.W.terrain({ bounds: [-90, -90, 90, 60], height: h, res: 180, water: W, layers: [{ mat: 'moss', tint: '#4e6228' }, { mat: 'grass', tint: '#5a6a2e', noise: 0.4, noiseScale: 8, amount: 0.7 }, { mat: 'mud', below: -0.15, soft: 0.2 },
        { mat: 'dirt', tint: '#b08458', mask: (x, z) => 1 - smooth((Math.hypot(x / 7.5, (z + 1) / 6) - 0.85) / 0.2 + fbm2(x * 0.3, z * 0.3, 2, 3) * 0.4) }] }));
      B.R.addWater({ kind: 'swamp', y: W, pos: [0, W, -15], size: [170, 140], ground: h });
      B.add(B.W.grass({ on: t, bounds: [-25, -25, 25, 15], kind: 'swamp', density: 1, mask: (x, z) => t.userData.cover(x, z) * (Math.abs(x - hx) < 2.5 && z > hz ? 0 : 1) }));
      B.add(B.W.grass({ on: t, bounds: [-30, -30, 30, 20], kind: 'reeds', density: 0.8, mask: (x, z) => (Math.abs(h(x, z) - W) < 0.3 && fbm2(x * 0.2, z * 0.2, 2, 7) > -0.05 ? 1 : 0) }));
      // the great stump
      const top = 13, rad = v => 3.2 * (1 - v * 0.4) + 3.2 * Math.max(0, 1 - v * 2.8) ** 2;
      B.surf(bark, (u, v) => { const a = u * TAU, fl = 1 + 0.13 * Math.cos(a * 7 + v * 2) * (1 - v * 0.7) + 0.05 * fbm2(Math.cos(a) * 2, Math.sin(a) * 2 + v * 3, 2, 4), R = rad(v) * fl; const jag = v > 0.98 ? (Math.sin(a * 3) * 1.2 + Math.sin(a * 7 + 1) * 0.6) : 0; return [hx + Math.sin(a) * R + v * v * 0.8, -0.5 + v * top + jag, hz + Math.cos(a) * R]; }, 42, 16, [22, top]);
      B.cyl(['wood_light', { tint: '#6a5440' }], 1.9, 1.9, 0.2, hx + 0.8, top - 2.2, hz, 16);
      B.surf(['bark', { tint: '#3a3028', double: true }], (u, v) => { const a = u * TAU; return [hx + 0.8 + Math.sin(a) * 1.9, top - 2.2 + v * 1.2, hz + Math.cos(a) * 1.9]; }, 16, 1, [10, 1.5]);
      for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.35; if (Math.cos(a) > 0.8) continue; const c = Math.cos(a), s = Math.sin(a), L = r.range(7, 10); B.tube(bark, [[hx + s * 2.5, 3.5, hz + c * 2.5], [hx + s * 4.5, 2.4, hz + c * 4.5], [hx + s * (L - 2), h(hx + s * (L - 2), hz + c * (L - 2)) + 0.5, hz + c * (L - 2)], [hx + s * L, h(hx + s * L, hz + c * L) - 0.4, hz + c * L]], 1.1, 0.25); }
      B.tube(bark, [[hx + 1.5, 8, hz], [hx + 3.5, 9.5, hz + 0.5], [hx + 4.5, 11.5, hz + 0.8]], 0.8, 0.4);
      // mossy shoulders over the door
      for (const [x, y, z, a, b, c] of [[-4.5, 0.8, 2.5, 3.8, 2.4, 3.2], [4.8, 0.6, 2.2, 3.6, 2.5, 3.2], [0, 2.75, 3.9, 3.6, 1.3, 2.2], [-2.6, 0.2, 4.2, 1.3, 2.6, 1.6], [2.6, 0.2, 4.2, 1.3, 2.6, 1.6], [-7.5, -0.2, 0, 3.5, 2, 3.5], [8, -0.2, -1, 3.5, 2.2, 3.5], [-3, 3.6, 2.4, 2, 1.2, 1.6]]) B.mound(moss, hx + x, y, hz + z, a, b, c, x * 3 + 20, 0.25);
      const dz = hz + 4.9;
      B.slab(['bark', { tint: '#4a3c30' }], arch(3.4, 3.6), 2.5, hx, -0.2, dz - 1.1, 0, [arch(2.0, 2.8, 0, -0.1)], 0.15);
      B.box(['timber', { tint: '#1e1610' }], 2.2, 3, 0.2, hx, -0.1, dz - 0.6);
      B.put('door:oak', hx, dz - 0.4, 0, { y: 0, scale: [1.4, 1.15, 1.2], grime: 0.7 });
      B.mesh(['window', { emitK: 1.5 }], new B.THREE.CircleGeometry(0.55, 20), hx + 4.6, 1.7, hz + 5.15, 0.2);
      B.geo(['timber', { tint: '#4a3a2a' }], new B.THREE.TorusGeometry(0.6, 0.14, 8, 20), hx + 4.6, 1.7, hz + 5.15, 0.2);
      B.put('lantern', hx + 1.3, dz + 0.6, 0, { y: 0, scale: 1.2 });
      // yard
      B.put('outhouse:swamp', 10, -3, -0.9, { scale: 1.1 }); B.put('signpost:keepout', -8, 3, 0.6); B.put('onion_patch:onions', -7.5, -3.5, 0.3); B.put('c_laundry', 6.5, -4, -0.6, { scale: 1.2 });
      B.put('pram:wicker', 3.2, -2.2, -0.8); B.put('c_bucket', 4.5, -3.6, 0); B.put('log:pile', -4.5, -4.8, 0.5);
      B.add(B.W.clutter({ theme: 'swamp', bounds: [-20, -20, 20, 12], on: t, count: 26, seed: 6, keepOut: [[0, -1, 7], [hx, hz, 7], [0, 9, 4]] }));
      B.decals([['mud', -3, 3, 2.5], ['footprints', 1, 3, 2], ['mud', 4, 2.5, 2], ['puddle', -5, 4, 2]]);
      // swamp forest
      const out = (x, z) => yard(x, z) > 1.25 && !(z > 0 && Math.abs(x) < 13);
      B.field('cypress', 24, [-45, -50, 45, 10], { gap: 8, size: [1.1, 1.7], variants: ['swamp', 'swamp', 'snag'], ok: out, seed: 3, sink: 0.3 });
      B.many('cypress', [[-13, -0.6, -6, 1, 1.3], [15, -0.6, -10, 2, 1.4], [-9, -0.5, -24, 0, 1.5], [10, -0.5, -26, 4, 1.6], [-20, -0.5, -18, 3, 1.4]], { variant: 'swamp' });
      B.field('willow:swamp', 10, [-50, -55, 50, -15], { gap: 10, size: [1.5, 2.2], ok: out, seed: 4 });
      B.field('oak', 36, [-70, -80, 70, -28], { gap: 8, size: [2.6, 3.4], near: 0, seed: 5, tints: ['#34482a', '#3e4e2a'] });
      B.field('bush', 24, [-16, -20, 16, 8], { gap: 2.5, size: [1, 1.8], variants: ['a', 'b'], ok: (x, z) => h(x, z) > -0.1 && Math.hypot(x / 8.5, (z + 1) / 7) > 1 && !(Math.abs(x - hx) < 3 && z > hz) && !(z > 3 && Math.abs(x) < 8), seed: 6 });
      B.field('fern', 30, [-14, -18, 14, 8], { gap: 1.5, size: [1.2, 2], ok: (x, z) => h(x, z) > -0.1 && Math.hypot(x / 7.5, (z + 1) / 6) > 1 && !(Math.abs(x - hx) < 2.5 && z > hz), seed: 7 });
      B.many('lilypad', K.scatter(40, [-30, -30, 30, 20], { gap: 1.5, size: [0.8, 1.5], ok: (x, z) => h(x, z) < W - 0.3 }).map(([x, z, a, s]) => [x, W + 0.01, z, a, s]));
      B.add(B.W.backdrop({ kind: 'swamp', radius: 250, y: -1 }));
      B.emit('god_rays', [-2, 0, -4], { size: [16, 16, 12], count: 4, height: 24, intensity: 1.3 });
      B.emit('mist', [0, -0.3, -25], { size: [60, 2, 20], color: '#909888', opacity: 0.4, scale: 1.5 });
      B.emit('mud_bubbles', [-14, W, 2], { size: [5, 0, 8] }); B.emit('fireflies', [0, 0, -6], { size: [24, 4, 16], count: 16 });
      B.emit('dust_motes', [0, 0, -2], { size: [12, 5, 10], count: 50 });
    } });
  return [{ ref: 4834, cam: [0.5, 2.2, 10.5, 0.8, 4.2, -8], fov: 52, t: 1.5 }];
};

// ------------------------------------------------------------------ drivers
async function play(C, s) {
  aim(C, s); await C.step(1 / 30);
  await s.run?.(C.g, C);
  await C.V.R.ready?.();
  await cues(C, s.cues || [], s.t ?? 1.2);
}
const report = (name, C) => { const st = C.V.R.stats(); console.log(`showcase ${name}: ${st.calls} calls, ${st.tris} tris (${st.tier})`); (window.showcase ||= {})[name] = st; };

// For shoot.mjs: one entry per scene.
export const scenes = Object.fromEntries(Object.entries(SCENES).map(([name, make]) => [name, async C => (await make(C)).map(s => ({ name: s.name, t: 0, run: () => play(C, s) }))]));

// For tools/shot.mjs --script: every scene in turn. `?only=a,b` in the script URL narrows it.
const only = new URL(import.meta.url).searchParams.get('only')?.split(',');
export default {
  set: 'meadow', run() {},
  shots: Object.keys(SCENES).filter(n => !only || only.includes(n)).map(name => ({
    name, cam: [0, 2, 5, 0, 1, 0], t: 0,
    run: async (g, C) => {
      const [s] = await SCENES[name](C);
      await play(C, s); await C.step(1 / 30); await C.V.R.ready?.(); await C.step(1 / 60);
      report(name, C);
    },
  })),
};
