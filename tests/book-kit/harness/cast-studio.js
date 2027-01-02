// Fixed lighting setups for judging characters: neutral, dramatic, outdoor, back.
// Uses the kit engine's environment when present, plain three.js lights when embedded in a host.
import { PMREMGenerator } from '../runtime/three.gl.js';

// boxes: [x, y, z, half width, half height, radiance] soft panels in the surroundings
export const LIGHTS = {
  neutral: { key: [-0.5, 0.6, 0.72], keyC: [1, 0.97, 0.93], keyI: 2.2, soft: 1.5, fill: [0.8, 0.1, 0.6], fillC: [0.92, 0.96, 1], fillI: 0.35, rim: [0.8, 0.5, -0.7], rimC: [1, 1, 1], rimI: 0.8,
    sky: [0.36, 0.37, 0.40], hor: [0.26, 0.26, 0.27], gnd: [0.12, 0.115, 0.11], bg: [0.12, 0.12, 0.13], boxes: [[-0.5, 0.6, 0.72, 0.35, 0.45, 4], [0.8, 0.2, 0.5, 0.35, 0.5, 1.2], [0.8, 0.5, -0.7, 0.15, 0.5, 2.5]] },
  dramatic: { key: [0.95, 0.42, 0.28], keyC: [1, 0.84, 0.68], keyI: 3.2, soft: 1.0, fill: [-0.8, 0, 0.6], fillC: [0.6, 0.75, 1], fillI: 0.06, rim: [-0.8, 0.45, -0.7], rimC: [0.6, 0.78, 1], rimI: 2.6,
    sky: [0.06, 0.07, 0.1], hor: [0.04, 0.042, 0.05], gnd: [0.02, 0.017, 0.015], bg: [0.012, 0.013, 0.016], boxes: [[0.95, 0.42, 0.28, 0.12, 0.35, 6], [-0.8, 0.45, -0.7, 0.1, 0.4, 4]] },
  outdoor: { key: [-0.55, 0.6, 0.65], keyC: [1, 0.9, 0.78], keyI: 3.8, soft: 1.0, fill: [0.5, 0, 1], fillC: [1, 1, 1], fillI: 0, rim: [0, 1, -1], rimC: [1, 1, 1], rimI: 0,
    sky: [0.2, 0.32, 0.62], hor: [0.48, 0.52, 0.58], gnd: [0.3, 0.24, 0.17], bg: null, boxes: [], outdoor: true, floor: 0x6b6150 },
  back: { key: [0.45, 0.3, -0.9], keyC: [1, 0.85, 0.7], keyI: 4, soft: 0.4, fill: [-0.5, 0.2, 1], fillC: [0.85, 0.92, 1], fillI: 0.5, rim: [0, 1, -1], rimC: [1, 1, 1], rimI: 0,
    sky: [0.25, 0.27, 0.32], hor: [0.22, 0.22, 0.24], gnd: [0.1, 0.09, 0.08], bg: [0.07, 0.07, 0.08], boxes: [] },
};

const nrm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Equirect radiance, row 0 at the top.
function pano(L, W = 512) {
  const H = W / 2, rgb = new Float32Array(W * H * 3);
  const boxes = L.boxes.map(([x, y, z, w, h, k]) => { const d = nrm([x, y, z]), r = nrm(cross([0, 1, 0], d)); return { d, r, u: cross(d, r), w, h, k }; });
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const ph = ((i + 0.5) / W - 0.5) * 2 * Math.PI, th = (0.5 - (j + 0.5) / H) * Math.PI, v = [Math.cos(th) * Math.cos(ph), Math.sin(th), Math.cos(th) * Math.sin(ph)];
    let c = [0, 1, 2].map(k => v[1] > 0 ? L.hor[k] + (L.sky[k] - L.hor[k]) * Math.pow(v[1], 0.6) : L.hor[k] + (L.gnd[k] - L.hor[k]) * Math.min(1, -v[1] * 8));
    if (L.outdoor) {
      // a broken tree line and a few clouds give eyes and skin something to reflect
      const tree = 0.07 + 0.04 * Math.sin(ph * 5 + 1) + 0.025 * Math.sin(ph * 13) + 0.012 * Math.sin(ph * 41 + 2) + 0.006 * Math.sin(ph * 97);
      const t = sm(tree + 0.015, tree - 0.015, v[1]) * sm(-0.05, 0, v[1]);
      const leaf = 0.75 + 0.25 * Math.sin(ph * 60 + v[1] * 80) * Math.sin(ph * 23 - v[1] * 130);
      const cl = sm(0.55, 0.9, 0.5 + 0.25 * Math.sin(ph * 4 + v[1] * 9) + 0.25 * Math.sin(ph * 9 - v[1] * 17 + 1)) * sm(0.1, 0.3, v[1]);
      c = c.map((x, k) => { x += (0.9 - x) * cl * 0.7; return x + ([0.09, 0.11, 0.07][k] * leaf + 0.06 * (1 - sm(0, 0.12, v[1])) - x) * t; });
    }
    for (const b of boxes) { const f = dot(v, b.d); if (f <= 0) continue; const a = Math.abs(dot(v, b.r) / f), e = Math.abs(dot(v, b.u) / f); const s = b.k * sm(b.w, b.w * 0.85, a) * sm(b.h, b.h * 0.85, e); for (let k = 0; k < 3; k++) c[k] += s; }
    rgb.set(c, (j * W + i) * 3);
  }
  return { width: W, height: H, rgb };
}

export function studio(engine, THREE, { ground = true } = {}) {
  const S = engine.scene, kit = !!engine.impl?.lit && engine.impl.mode?.lighting !== 'host';
  let floor = null;
  if (ground) { floor = new THREE.Mesh(new THREE.CircleGeometry(30, 64), new THREE.MeshStandardMaterial({ color: 0x6a6a6a, roughness: 0.95 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; S.add(floor); }
  const cache = {}, api = { floor, name: '', kit, lights: [] };
  const P = n => cache[n] || (cache[n] = { d: pano(LIGHTS[n]) });
  if (kit) {
    api.set = (name, focus = new THREE.Vector3(0, 1.6, 0), radius = 0.6, look) => {
      if (!LIGHTS[name]) name = 'neutral';
      const L = LIGHTS[name], key = `${name}|${focus.toArray().map(v => v.toFixed(2))}|${radius}|${look}`;
      if (floor) { floor.visible = radius > 0.5; floor.material.color.set(L.floor || 0x6a6a6a); }
      if (api.key === key) return L;
      api.key = key; api.name = name; api.L = L;
      const lamp = (d, c, i, r) => { const dist = 3 + radius * 2; return { type: 'spot', pos: focus.clone().addScaledVector(new THREE.Vector3(...d).normalize(), dist).toArray(), target: focus.toArray(), color: c, intensity: i * dist * dist, angle: 0.6, penumbra: 0.5, radius: r, range: dist * 3 }; };
      const lights = []; if (L.fillI) lights.push(lamp(L.fill, L.fillC, L.fillI, 0.6)); if (L.rimI) lights.push(lamp(L.rim, L.rimC, L.rimI, 0.2));
      engine.setEnvironment({ preset: 'studio', sun: { dir: L.key, color: L.keyC, intensity: L.keyI, softness: L.soft, range: Math.max(4, radius * 6), cascades: 1 }, sky: { type: 'studio', data: P(name).d, sunDisc: false },
        background: L.bg || 'sky', reflections: { auto: false }, gi: false, fog: false, lights, look: look || { preset: 'reference', bloom: { strength: 0.02 } } });
      return L;
    };
    return api;
  }
  S.traverse(o => { if (o.isLight) o.visible = false; });
  const mk = shadow => { const l = new THREE.DirectionalLight(); l.castShadow = shadow && engine.q.shadow > 0; l.shadow.mapSize.set(2048, 2048); l.shadow.bias = -0.0003; l.shadow.normalBias = 0.004; l.shadow.radius = 3; S.add(l, l.target); return l; };
  const key = mk(true), fill = mk(false), rim = mk(false), pm = new PMREMGenerator(engine.renderer);
  api.set = (name, focus = new THREE.Vector3(0, 1.6, 0), radius = 0.6) => {
    if (!LIGHTS[name]) name = 'neutral';
    const L = LIGHTS[name]; api.name = name; api.L = L;
    if (floor) floor.visible = radius > 0.5;
    const put = (l, d, c, i) => { l.target.position.copy(focus); l.position.copy(focus).addScaledVector(new THREE.Vector3(...d).normalize(), 5); l.color.setRGB(...c); l.intensity = i; l.visible = i > 0; };
    put(key, L.key, L.keyC, L.keyI); put(fill, L.fill, L.fillC, L.fillI); put(rim, L.rim, L.rimC, L.rimI);
    Object.assign(key.shadow.camera, { left: -radius, right: radius, top: radius, bottom: -radius, near: 1, far: 10 }); key.shadow.camera.updateProjectionMatrix();
    key.shadow.normalBias = radius * 0.006;
    const c = P(name);
    if (!c.t) {
      const { width: W, height: H, rgb } = c.d, d = new Float32Array(W * H * 4);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = ((H - 1 - y) * W + x) * 3; d.set([rgb[s], rgb[s + 1], rgb[s + 2], 1], (y * W + x) * 4); }
      c.t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.FloatType); c.t.mapping = THREE.EquirectangularReflectionMapping; c.t.magFilter = c.t.minFilter = THREE.LinearFilter; c.t.needsUpdate = true;
      c.e = pm.fromEquirectangular(c.t).texture;
    }
    S.environment = c.e; S.background = L.bg ? new THREE.Color(...L.bg) : c.t;
    return L;
  };
  return api;
}

export function frame(cam, THREE, c, size, yaw = 0, pitch = 0, fov = 22) {
  cam.fov = fov; cam.near = 0.05; cam.far = 80; cam.updateProjectionMatrix();
  const d = size / 2 / Math.tan(THREE.MathUtils.degToRad(fov / 2));
  cam.position.set(c.x + Math.sin(yaw) * Math.cos(pitch) * d, c.y + Math.sin(pitch) * d, c.z + Math.cos(yaw) * Math.cos(pitch) * d); cam.lookAt(c);
}
