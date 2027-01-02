// fx test range. harness/index.html?scene=fx.js[&shot=campfire][&fx=<effect>][&env=dusk]
// Each shot is a fixed camera, lighting and timeline. `KIT.demo.shots` lists them; `reel` plays them in turn.
import { install } from '../runtime/fx/index.js';
import { Rand } from '../runtime/fx/util.js';

export default async (engine, P, { THREE }) => {
  const S = engine.scene, cam = engine.camera;
  const base = P.get('fxbase') || 'fx/';
  const fx = await install(engine, { base, load: ['all'], seed: 5, ground: 0 });
  const world = new THREE.Group(); S.add(world);

  // ------------------------------------------------------------ materials
  const texCache = {};
  const img = async u => { const r = await fetch(u); if (!r.ok) throw 0; return createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); };
  const pixels = (im, n) => { const c = new OffscreenCanvas(n, n), g = c.getContext('2d'); g.drawImage(im, 0, 0, n, n); return g.getImageData(0, 0, n, n).data; };
  const dtex = (d, n, srgb) => { const t = new THREE.DataTexture(new Uint8Array(d.buffer), n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  function procedural(col, seed) {
    const n = 256, a = new Uint8ClampedArray(n * n * 4), h = new Float32Array(n * n), R = Rand(seed);
    for (let o = 4; o <= 64; o *= 2) { const g = Float32Array.from({ length: o * o }, R); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const fx_ = x / n * o, fy = y / n * o, i = fx_ | 0, j = fy | 0, u = fx_ - i, v = fy - j, G = (p, q) => g[(q % o) * o + (p % o)]; h[y * n + x] += ((G(i, j) * (1 - u) + G(i + 1, j) * u) * (1 - v) + (G(i, j + 1) * (1 - u) + G(i + 1, j + 1) * u) * v) / Math.sqrt(o); } }
    for (let i = 0; i < n * n; i++) { for (let c = 0; c < 3; c++) a[i * 4 + c] = 255 * (col[c] * (0.5 + h[i] * 0.8)) ** (1 / 2.2); a[i * 4 + 3] = 255; }
    return { a: dtex(a, n, true), n: null, r: null, size: 3 };
  }
  const FALL = { soil: [0.15, 0.1, 0.06], paving_slabs: [0.25, 0.24, 0.22], stone_grey: [0.3, 0.29, 0.27], rock_grey: [0.25, 0.24, 0.23], concrete_worn: [0.3, 0.3, 0.3], bark_pine: [0.12, 0.08, 0.05], snow: [0.8, 0.82, 0.85], cobble_grey: [0.2, 0.2, 0.2], metal_painted: [0.3, 0.32, 0.35], planks_weathered: [0.25, 0.18, 0.12], concrete_floor: [0.25, 0.25, 0.25] };
  async function loadTex(id) {
    const u = `/lib/surface/${id}/${id}`;
    try {
      const [info, A, N, H] = await Promise.all([fetch(`/lib/surface/${id}/info.json`).then(r => r.json()), img(u + '_a.webp'), img(u + '_n.webp'), img(u + '_h.webp')]);
      const n = 1024, a = pixels(A, n), nn = pixels(N, n), hh = pixels(H, n), r = new Uint8ClampedArray(n * n * 4);
      for (let i = 0; i < n * n * 4; i += 4) {
        const x = nn[i] / 127.5 - 1, y = nn[i + 1] / 127.5 - 1;
        r[i] = hh[i + 1]; r[i + 1] = nn[i + 2]; r[i + 2] = info.aux === 'metal' ? hh[i + 2] : info.metal * 255; r[i + 3] = 255;
        nn[i + 2] = (Math.sqrt(Math.max(0.02, 1 - x * x - y * y)) * 0.5 + 0.5) * 255; nn[i + 1] = 255 - nn[i + 1];
      }
      texCache[id] = { a: dtex(a, n, true), n: dtex(nn, n), r: dtex(r, n), size: info.sizeM || 2 };
    } catch { texCache[id] = procedural(FALL[id] || [0.3, 0.3, 0.3], id.length); }
  }
  await Promise.all(Object.keys(FALL).map(loadTex));
  const mats = {};
  function mat(id, o = {}) {
    const k = id + JSON.stringify(o); if (mats[k]) return mats[k];
    const t = texCache[id];
    const m = new THREE.MeshStandardMaterial({ map: t.a, normalMap: t.n, roughnessMap: t.r, aoMap: t.r, metalnessMap: t.r, roughness: o.rough ?? (t.r ? 1 : 0.85), metalness: t.r ? 1 : 0 });
    if (o.tint) m.color.setRGB(...o.tint);
    if (o.wet) { m.roughnessMap = null; m.roughness = 0.28; m.color.multiplyScalar(0.55); }
    m.userData.size = (o.size || t.size);
    return (mats[k] = m);
  }

  // ------------------------------------------------------------ props
  function boxUV(g, s) { // world-scaled box projection
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
      if (ay >= ax && ay >= az) uv.setXY(i, p.getX(i) / s, p.getZ(i) / s); else if (ax >= az) uv.setXY(i, p.getZ(i) / s, -p.getY(i) / s); else uv.setXY(i, p.getX(i) / s, -p.getY(i) / s); }
    return g;
  }
  const put = (g, m, x = 0, y = 0, z = 0, ry = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; world.add(o); return o; };
  const box = (w, h, d, m, x, y, z, ry = 0) => put(m.userData.size ? boxUV(new THREE.BoxGeometry(w, h, d), m.userData.size) : new THREE.BoxGeometry(w, h, d), m, x, y + h / 2, z, ry);
  const cyl = (r0, r1, h, m, x, y, z, seg = 24) => { const g = new THREE.CylinderGeometry(r0, r1, h, seg); const uv = g.attributes.uv, s = m.userData.size || 1; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6.28 * r1 / s, -uv.getY(i) * h / s); return put(g, m, x, y + h / 2, z); };
  function ground(m) {
    const g = new THREE.PlaneGeometry(600, 600); g.rotateX(-Math.PI / 2); boxUV(g, m.userData.size || 3);
    const o = put(g, m); o.castShadow = false; return o;
  }
  function rock(r, m, x, z, seed, flat = 0.7) {
    const g = new THREE.SphereGeometry(r, 28, 18), p = g.attributes.position, uv = g.attributes.uv, R = Rand(seed), ph = [R() * 9, R() * 9, R() * 9], v = new THREE.Vector3();
    const cuts = [0, 1, 2, 3].map(() => new THREE.Vector3(R.sym(), R.range(-0.2, 1), R.sym()).normalize());
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).normalize();
      const k = 1 + 0.16 * Math.sin(v.x * 3 + ph[0]) * Math.sin(v.y * 3.3 + ph[1]) + 0.06 * Math.sin(v.z * 7 + v.x * 5 + ph[2]) + 0.03 * Math.sin(v.x * 17 + v.y * 13 + v.z * 11);
      v.multiplyScalar(k); for (const c of cuts) { const d = v.dot(c); if (d > 0.75) v.addScaledVector(c, (0.75 - d) * 0.8); }
      p.setXYZ(i, v.x * r * 1.15, v.y * r * flat, v.z * r); uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(r * 3)), -uv.getY(i) * Math.max(0.5, r * 1.5));
    }
    g.computeVertexNormals();
    return put(g, m, x, r * flat * 0.25, z, R() * 6);
  }
  function hills(col = [0.12, 0.12, 0.1]) {
    const g = new THREE.CylinderGeometry(220, 160, 60, 96, 6, true), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), t = (p.getY(i) + 30) / 60; const h = 14 + 10 * Math.sin(a * 3 + 1) + 6 * Math.sin(a * 7 + 2) + 3 * Math.sin(a * 17); p.setY(i, t * h - 2); }
    g.computeVertexNormals();
    const o = put(g, new THREE.MeshStandardMaterial({ color: new THREE.Color(...col), roughness: 1, side: THREE.BackSide })); o.castShadow = false;
  }
  function scatter(m, n, r0, r1, s0, s1, seed = 1) { const R = Rand(seed); for (let i = 0; i < n; i++) { const a = Math.PI * R.range(0.85, 2.15), d = R.range(r0, r1); rock(R.range(s0, s1), m, Math.cos(a) * d, Math.sin(a) * d, seed * 100 + i); } }
  function ruins(m, seed = 3) {
    const R = Rand(seed);
    box(14, 3.2, 0.8, m, -4, 0, -9); box(5, 5, 0.8, m, -8.5, 0, -9); box(0.8, 4, 8, m, -11, 0, -5.4);
    for (let i = 0; i < 4; i++) { const h = R.range(2, 6); cyl(0.45, 0.5, h, m, 3 + i * 3.2, 0, -8); box(1.3, 0.4, 1.3, m, 3 + i * 3.2, 0, -8); }
    for (let i = 0; i < 10; i++) box(R.range(0.6, 1.4), R.range(0.4, 0.8), R.range(0.5, 1), m, R.range(-10, 12), 0, R.range(-7.5, -5.5), R() * 3);
  }
  function firepit(x = 0, z = 0) {
    const st = mat('rock_grey', { tint: [0.6, 0.58, 0.55] }), wd = mat('bark_pine', { tint: [0.2, 0.17, 0.15] }), R = Rand(4);
    for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283; rock(R.range(0.12, 0.16), st, x + Math.cos(a) * 0.68, z + Math.sin(a) * 0.68, 50 + i); }
    for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283 + 0.3, l = cyl(0.05, 0.065, 0.75, wd, x + Math.cos(a) * 0.2, -0.2, z + Math.sin(a) * 0.2, 10); l.rotation.set(0, -a, 1.15, 'YXZ'); l.position.y = 0.14; }
  }
  function figure(x, z, m) { // a neutral stand-in for scale
    const g = new THREE.Group(); g.position.set(x, 0, z); world.add(g);
    const add = (geo, px, py, pz) => { const o = new THREE.Mesh(geo, m); o.position.set(px, py, pz); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    add(new THREE.CapsuleGeometry(0.2, 0.45, 6, 16), 0, 1.2, 0); add(new THREE.SphereGeometry(0.12, 20, 14), 0, 1.68, 0);
    for (const s of [-1, 1]) { add(new THREE.CapsuleGeometry(0.08, 0.75, 4, 10), s * 0.11, 0.46, 0); add(new THREE.CapsuleGeometry(0.06, 0.55, 4, 10), s * 0.3, 1.15, 0).rotation.z = s * 0.12; }
    return g;
  }
  const clay = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.35, 0.33, 0.3), roughness: 0.6 });
  const steel = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.5, 0.52, 0.55), roughness: 0.35, metalness: 1 });
  const dark = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.06, 0.06, 0.065), roughness: 0.5, metalness: 0.6 });

  // ------------------------------------------------------------ lighting
  const ENV = {
    day: { preset: 'day', sun: { dir: [0.6, 0.55, 0.35], temp: 5600, intensity: 4 }, fog: { density: 0.002, falloff: 0.02 }, gi: false },
    golden: { preset: 'golden', sun: { dir: [-0.75, 0.28, 0.45], temp: 3600, intensity: 3.5 }, fog: { density: 0.003, falloff: 0.03 }, volumetric: false, gi: false, look: 'filmic' },
    dusk: { preset: 'dusk', sun: { dir: [-0.8, 0.12, -0.4], temp: 2600, intensity: 1.0 }, fog: { density: 0.004, falloff: 0.04 }, gi: false, look: 'filmic' },
    night: { preset: 'night', sun: { dir: [-0.4, 0.6, 0.3], color: [0.6, 0.72, 1], intensity: 0.35 }, fog: { density: 0.004, falloff: 0.03 }, gi: false, look: 'filmic' },
    overcast: { preset: 'overcast', fog: { density: 0.015, falloff: 0.03 }, gi: false, look: 'cold', exposure: 0.6 },
    storm: { preset: 'overcast', sun: { intensity: 0.25 }, sky: { type: 'overcast', intensity: 0.3 }, fog: { density: 0.01, falloff: 0.02 }, gi: false, look: 'cold', exposure: -1.3 },
  };
  let envNow = '';
  function env(name, extra = {}) {
    name = P.get('env') || name; const k = name + JSON.stringify(extra); if (k === envNow) return; envNow = k;
    const d = { ...ENV[name], wind: [1.2, 0, 0.2], ...extra };
    if (engine.impl?.setEnvironment) { engine.setLook?.('neutral'); engine.setEnvironment(d); }
    else { const n = { day: 3, golden: 2.5, dusk: 0.8, night: 0.2, overcast: 1, storm: 0.3 }[name]; engine.env.sunIntensity = n; engine.env.sky = [0.4 * n, 0.45 * n, 0.55 * n]; S.background = new THREE.Color(0.15 * n, 0.18 * n, 0.22 * n); }
  }
  const look = (p, t, fov = 45) => { cam.fov = fov; cam.near = 0.1; cam.far = 1500; cam.position.set(...p); cam.lookAt(...t); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); };
  let lights = [];
  const lamp = d => { const l = engine.addLight?.(d); if (l) lights.push(l); return l; };
  const at = (t, name, o) => fx.schedule(t, name, o);

  // ------------------------------------------------------------ shots: { len, t (still), setup }
  const field = (m = 'soil') => { ground(mat(m)); hills(); scatter(mat('rock_grey'), 26, 9, 40, 0.4, 2.2, 7); };
  const yard = (o) => { ground(mat('paving_slabs', o)); hills(); ruins(mat('stone_grey')); };
  const SHOTS = {
    campfire: { len: 3, t: 1.5, setup() { env('dusk'); field(); firepit(); const l = cyl(0.2, 0.22, 2, mat('bark_pine'), -1.9, 0, -0.8); l.rotation.set(0, 0.9, Math.PI / 2, 'YXZ'); l.position.y = 0.2; rock(0.7, mat('rock_grey'), 1.8, -1.6, 9); at(0, 'campfire', { pos: [0, 0.05, 0] }); look([1.3, 1.15, 3.0], [0, 0.65, 0]); } },
    explosion: { len: 4.5, t: 0.6, setup() { env('day'); field(); ruins(mat('concrete_worn')); at(0.2, 'explosion', { pos: [0, 0, 0], seed: 3 }); look([4, 3.0, 21], [0, 5.5, 0], 50); } },
    explosion_late: { len: 4.5, t: 1.6, setup() { SHOTS.explosion.setup(); } },
    smoke_column: { len: 3, t: 1.5, setup() { env('golden'); field(); at(0, 'smoke_column', { pos: [0, 0, 0], height: 22 }); at(0, 'campfire', { pos: [0, 0, 0], scale: 2.2, smoke: false }); look([6, 3, 30], [4, 9, 0], 50); } },
    blaster_impact: { len: 2.5, t: 0.56, setup() {
      env('dusk'); ground(mat('concrete_floor')); hills(); box(8, 4, 0.6, mat('concrete_worn'), 0, 0, -1.3); box(1, 1, 1, mat('metal_painted'), -2.2, 0, 0.2, 0.4);
      const hits = [[0, 1.5], [1.1, 1.1], [-0.9, 1.9], [0.5, 2.2], [-0.3, 0.9]];
      hits.forEach(([x, y], i) => at(0.3 + i * 0.22 + (i > 1 ? 0.3 : 0), 'blaster_bolt', { pos: [3.5, 1.3, 6], to: [x, y, -1], hitNormal: [0, 0, 1], speed: 60, ...(i === 3 ? { color: [0.1, 1, 0.3] } : {}) }));
      look([1.8, 1.5, 3.6], [0, 1.4, -1]); } },
    lightning: { len: 2, t: 0.39, setup() { env('storm'); field(); ruins(mat('stone_grey')); at(0.3, 'lightning', { pos: [0, 0, -4], height: 40, seed: 8 }); look([0, 3, 42], [0, 15, 0], 55); } },
    rain: { len: 3, t: 1.5, setup() { env('storm', { wet: 1, wind: [2, 0, 0.5] }); yard({ wet: true }); cyl(0.06, 0.08, 4, dark, 2.5, 0, -3); lamp({ pos: [2.5, 4.1, -2.8], color: [1, 0.7, 0.4], intensity: 40, range: 16 }); put(new THREE.SphereGeometry(0.15, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 5.5, 3) }), 2.5, 4.15, -3); at(0, 'weather:rain', { k: 1, blendS: 0 }); look([0, 1.7, 6], [0.5, 1.8, -4], 55); } },
    snow: { len: 3, t: 1.5, setup() { env('overcast', { snow: 1 }); ground(mat('snow')); hills([0.5, 0.52, 0.56]); ruins(mat('stone_grey')); scatter(mat('rock_grey'), 12, 4, 15, 0.3, 1, 2); firepit(-1.5, -1); at(0, 'campfire', { pos: [-1.5, 0.05, -1] }); at(0, 'weather:snow', { k: 1, blendS: 0 }); look([0.5, 1.7, 6], [0, 1.8, -4], 55); } },
    portal: { len: 3.5, t: 2, setup() { env('night'); yard(); box(4.5, 0.25, 2.5, mat('stone_grey'), 0, 0, 0); for (const s of [-1, 1]) cyl(0.3, 0.35, 4, mat('stone_grey'), s * 2.3, 0, -0.3); at(0, 'portal', { pos: [0, 2.05, 0], dir: [0, 0, 1] }); look([2.6, 1.7, 6.5], [0, 1.9, 0]); } },
    shield_hit: { len: 2.5, t: 0.75, setup() {
      env('dusk'); ground(mat('concrete_floor')); hills(); ruins(mat('concrete_worn')); figure(0, 0, clay);
      at(0, 'force_field', { pos: [0, 1, 0], radius: 1.6 });
      const R = Rand(2); for (let i = 0; i < 6; i++) { const d = new THREE.Vector3(R.range(-0.2, 1), R.range(-0.1, 0.7), R.range(0.5, 1)).normalize(); at(0.6 + i * 0.3, '_hit', { pos: [d.x * 1.6, 1 + d.y * 1.6, d.z * 1.6] }); }
      look([2.2, 1.8, 5], [0, 1.2, 0]); } },
    thrust: { len: 3, t: 1.2, setup() {
      env('night'); ground(mat('concrete_floor')); hills(); ruins(mat('concrete_worn'));
      const body = cyl(0.55, 0.6, 3, mat('metal_painted'), -4, 0, 0); body.rotation.z = Math.PI / 2; body.position.y = 1.8;
      const noz = put(new THREE.CylinderGeometry(0.46, 0.3, 0.7, 32, 1, true), new THREE.MeshStandardMaterial({ color: 0x555555, metalness: 1, roughness: 0.4, side: THREE.DoubleSide }), -2.2, 1.8, 0); noz.rotation.z = -Math.PI / 2;
      box(0.3, 1.4, 0.3, dark, -4.5, 0, 0); box(0.3, 1.4, 0.3, dark, -3.2, 0, 0);
      at(0, 'thrust', { pos: [-2.1, 1.8, 0], dir: [1, 0, 0], radius: 0.42, length: 4.5 }); look([2.5, 2.2, 6.5], [-0.3, 1.7, 0]); } },
    dust_burst: { len: 3, t: 0.9, setup() { env('golden'); field('soil'); at(0.2, 'dust_burst', { pos: [0, 0, 0], scale: 1.3 }); look([2, 1.8, 8], [0, 1.2, 0]); } },
    steam_vent: { len: 3, t: 1.5, setup() { env('day'); ground(mat('concrete_floor')); hills(); box(8, 4, 0.6, mat('concrete_worn'), 0, 0, -2); const p = cyl(0.1, 0.1, 1, steel, -2, 0, -1.3); p.rotation.z = Math.PI / 2; p.position.y = 1.2; at(0, 'steam_vent', { pos: [-1.5, 1.2, -1.3], dir: [1, 0.15, 0.1] }); look([1, 1.8, 5], [0.3, 1.6, -1.3]); } },
    energy_beam: { len: 2.5, t: 1.2, setup() { env('night'); yard(); cyl(0.3, 0.4, 1.3, dark, -3.5, 0, 0); box(0.6, 3, 3, mat('stone_grey'), 3.8, 0, 0); at(0.1, 'energy_beam', { pos: [-3.5, 1.5, 0], to: [3.5, 1.5, 0] }); look([0.5, 2, 8], [0, 1.4, 0]); } },
    shock_bolt: { len: 2, t: 0.45, setup() { env('night'); yard(); for (const s of [-1, 1]) { cyl(0.15, 0.25, 2, dark, s * 2.5, 0, 0); put(new THREE.SphereGeometry(0.25, 24, 16), steel, s * 2.5, 2.1, 0); } for (let i = 0; i < 4; i++) at(0.3 + i * 0.45, 'shock_bolt', { pos: [-2.3, 2.1, 0], to: [2.3, 2.1, 0], seed: i + 1 }); look([0.5, 2.2, 6.5], [0, 1.8, 0]); } },
    runes: { len: 3, t: 2, setup() { env('night'); yard(); at(0, 'runes', { pos: [0, 0, 0], radius: 2.2 }); look([0, 3.6, 5], [0, 0.3, 0]); } },
    heal: { len: 2.5, t: 1.0, setup() { env('dusk'); yard(); figure(0, 0, clay); at(0.1, 'heal', { pos: [0, 0, 0] }); look([1.5, 1.8, 5], [0, 1.1, 0]); } },
    frost_impact: { len: 2.5, t: 0.55, setup() { env('dusk'); yard(); at(0.2, 'frost_impact', { pos: [0, 0, 0] }); look([2, 2.4, 7], [0, 0.8, 0]); } },
    telegraph_snow: { len: 2, t: 1.1, extra: true, setup() { SHOTS.telegraph.setup('snow'); } },
    telegraph: { len: 2, t: 1.1, setup(g) { env('day'); if (g) { ground(mat(g)); hills(); } else yard(); at(0, 'telegraph', { pos: [-2.5, 0, 0], radius: 2.2, dur: 1.8 }); at(0, 'telegraph', { pos: [1.5, 0, -2.5], shape: 'cone', length: 5, angle: 1.1, dir: [0.3, 0, 1], dur: 1.8 }); at(0, 'zone', { pos: [5.5, 0, 1], radius: 1.5 }); at(0, 'telegraph', { pos: [-6, 0, 3.5], shape: 'line', length: 8, width: 1.2, dir: [1, 0, 0], dur: 1.8, style: 'tech' }); look([0.5, 9, 10], [0.5, 0, 0.5]); } },
    impact: { len: 2, t: 0.5, setup() { env('golden'); yard(); box(6, 3, 0.5, mat('stone_grey'), -1.5, 0, -1); box(2, 2.5, 0.2, mat('metal_painted'), 2.5, 0, -0.8); for (let i = 0; i < 6; i++) at(0.2 + i * 0.25, i % 2 ? 'impact_metal' : 'impact_stone', { pos: i % 2 ? [2.2 + i * 0.1, 1.3 + (i % 3) * 0.2, -0.7] : [-0.8 + i * 0.3, 1.4 - i * 0.1, -0.75], normal: [0, 0, 1] }); look([1.2, 1.6, 4.5], [0.8, 1.3, -1]); } },
    materials: { len: 3, t: 1.5, setup() {
      env('dusk'); yard();
      put(new THREE.TorusKnotGeometry(0.6, 0.2, 128, 16), engine.material('hologram', {}), -2.2, 1.3, 0);
      const m = engine.material('dissolve', { color: [0.5, 0.45, 0.4], amount: 0.45 }); put(new THREE.SphereGeometry(0.8, 48, 32), m, 0, 1.1, 0); anim = t => m.userData.kit.set('amount', 0.2 + 0.5 * (t / 3));
      put(new THREE.IcosahedronGeometry(0.9, 5), engine.material('shield', { pattern: 'hex' }), 2.3, 1.2, 0);
      look([0, 1.8, 6.5], [0, 1.1, 0]); } },
  };
  fx.define('_hit', { dur: 0.01, start(e) { fx.live.find(f => f.name === 'force_field')?.hit(e.pos, 1); } });

  let anim = null, cur = null, clock = 0;
  function reset() {
    fx.clear(); fx.light.clear(); anim = null;
    for (const l of lights) l.remove?.(); lights = [];
    for (const o of [...world.children]) { o.removeFromParent(); o.traverse(c => c.geometry?.dispose()); }
    fx.setGround(0);
  }
  function advance(t) { const n = Math.round(t * 60); for (let i = 0; i < n; i++) { clock += 1 / 60; anim?.(clock); fx.step(1 / 60); } fx.prepare(); fx.frame++; fx.built = fx.frame; }
  async function shot(name, still = true) {
    reset(); clock = 0;
    let s = SHOTS[name];
    if (!s) { // any effect by name
      const i = fx.info(name); if (!i) throw new Error('no shot ' + name);
      await fx.load([name]);
      const d = Math.max(2.5, Math.min(i.size, 60) * 3.2);
      s = { len: 3, t: i.loop ? 1.5 : Math.min(1, i.dur * 0.4), setup() { env('dusk'); yard(); if (i.kind === 'weather') at(0, 'weather:' + name, { blendS: 0 }); else at(0, name, { pos: [0, i.kind === 'beam' ? 1.5 : 0, 0], ...(i.params.includes('to') ? { to: [4, 1.5, 0] } : {}) }); look([d * 0.3, d * 0.35 + 0.5, d], [0, Math.min(i.size, 20) * 0.5, 0]); } };
    }
    cur = s; s.name = name; s.setup();
    fx.prepare(); engine.cut?.(); engine.render(0); engine.render(0); // let the environment settle before effects sample it
    fx.light.scanT = -1e9; fx.light.update(0);
    if (still) advance(P.has('t') ? +P.get('t') : s.t);
  }
  await shot(P.get('shot') || P.get('fx') || 'campfire', engine.fixedStep);

  return {
    fx, shots: Object.keys(SHOTS).filter(n => !SHOTS[n].extra), len: n => SHOTS[n]?.len ?? 3,
    shot: n => shot(n, true), play: n => shot(n, false), advance,
    update(dt) {
      if (engine.fixedStep) return;
      clock += dt; anim?.(clock);
      if (cur && clock > cur.len + 0.5 && !P.has('hold')) { const k = Object.keys(SHOTS); shot(P.get('shot') || P.get('fx') || k[(k.indexOf(cur.name) + 1) % k.length], false); }
    },
  };
};
