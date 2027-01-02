// Portrait lighting on the kit engine for the face harnesses: neutral, dramatic and outdoor.
const LIGHTS = {
  neutral: { key: [0.6, 0.55, 0.7], keyC: [1, 0.97, 0.93], keyI: 2.4, soft: 1.5, lamps: [[[-0.8, 0.15, 0.6], [0.92, 0.96, 1], 0.3, 0.6], [[-0.7, 0.5, -0.8], [1, 1, 1], 1.0, 0.2]],
    sky: [0.42, 0.43, 0.46], hor: [0.3, 0.3, 0.31], gnd: [0.12, 0.115, 0.11], bg: [0.13, 0.13, 0.14], boxes: [[[0.6, 0.55, 0.7], 0.3, 0.4, 4], [[-0.8, 0.2, 0.5], 0.35, 0.5, 1.5], [[-0.7, 0.5, -0.8], 0.15, 0.5, 3]] },
  dramatic: { key: [0.95, 0.42, 0.28], keyC: [1, 0.84, 0.68], keyI: 3.2, soft: 1.0, lamps: [[[-0.8, 0, 0.6], [0.6, 0.75, 1], 0.06, 0.6], [[-0.8, 0.45, -0.7], [0.6, 0.78, 1], 2.6, 0.2]],
    sky: [0.06, 0.07, 0.1], hor: [0.04, 0.042, 0.05], gnd: [0.02, 0.017, 0.015], bg: [0.012, 0.013, 0.016], boxes: [[[0.95, 0.42, 0.28], 0.12, 0.35, 6], [[-0.8, 0.45, -0.7], 0.1, 0.4, 4]] },
  outdoor: { key: [-0.55, 0.6, 0.65], keyC: [1, 0.9, 0.78], keyI: 3.8, soft: 1.0, lamps: [],
    sky: [0.2, 0.32, 0.62], hor: [0.48, 0.52, 0.58], gnd: [0.3, 0.24, 0.17], bg: null, boxes: [[[0.3, 0.08, -1], 1.2, 0.08, -0.3], [[-0.9, 0.08, 0.4], 0.8, 0.08, -0.3]] },
};

// Returns null where the engine has no environment of its own.
export function portraitLight(engine, THREE, { ground = false } = {}) {
  if (!engine.impl?.lit || engine.impl.mode?.lighting === 'host') return null;
  if (ground) {
    const f = new THREE.Mesh(new THREE.CircleGeometry(30, 64), new THREE.MeshStandardMaterial({ color: 0x5a5a5c, roughness: 0.95 }));
    f.rotation.x = -Math.PI / 2; f.receiveShadow = true; engine.scene.add(f);
  }
  const cache = {}; let last = '';
  const pano = name => {
    const L = LIGHTS[name], W = 512, H = 256, rgb = new Float32Array(W * H * 3), v = new THREE.Vector3();
    const B = L.boxes.map(([d, w, h, k]) => { d = new THREE.Vector3(...d).normalize(); const r = new THREE.Vector3(0, 1, 0).cross(d).normalize(); return { d, r, u: d.clone().cross(r), w, h, k }; });
    const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const ph = ((i + 0.5) / W - 0.5) * 2 * Math.PI, th = (0.5 - (j + 0.5) / H) * Math.PI;
      v.set(Math.cos(th) * Math.cos(ph), Math.sin(th), Math.cos(th) * Math.sin(ph));
      let add = 0;
      for (const b of B) { const f = v.dot(b.d); if (f > 0) add += b.k * sm(b.w, b.w * 0.85, Math.abs(v.dot(b.r) / f)) * sm(b.h, b.h * 0.85, Math.abs(v.dot(b.u) / f)); }
      for (let k = 0; k < 3; k++) rgb[(j * W + i) * 3 + k] = Math.max(0.02, add + (v.y > 0 ? L.hor[k] + (L.sky[k] - L.hor[k]) * v.y ** 0.6 : L.hor[k] + (L.gnd[k] - L.hor[k]) * Math.min(1, -v.y * 8)));
    }
    return { width: W, height: H, rgb };
  };
  return {
    set(name, focus, radius = 0.35) {
      if (!LIGHTS[name]) name = 'neutral';
      const key = `${name}|${focus.toArray().map(x => x.toFixed(2))}|${radius}`; if (key === last) return; last = key;
      const L = LIGHTS[name], dist = 3 + radius * 2;
      const lights = L.lamps.map(([d, color, i, r]) => ({ type: 'spot', pos: focus.clone().addScaledVector(new THREE.Vector3(...d).normalize(), dist).toArray(), target: focus.toArray(), color, intensity: i * dist * dist, angle: 0.6, penumbra: 0.5, radius: r, range: dist * 3 }));
      engine.setEnvironment({ preset: 'studio', sun: { dir: L.key, color: L.keyC, intensity: L.keyI, softness: L.soft, range: Math.max(4, radius * 6), cascades: 1 },
        sky: { type: 'studio', data: cache[name] ||= pano(name), sunDisc: false }, background: L.bg || 'sky', reflections: { auto: false }, gi: false, fog: false, lights,
        look: { preset: 'reference', bloom: { strength: 0.02 } } });
    },
  };
}
