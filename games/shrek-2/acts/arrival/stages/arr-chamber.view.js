import * as THREE from '../../../vendor/three.module.min.js';
import { setup, done, placeAll, clamp } from '../art/stage.js';
import { standIn, halos, shaft, flame, Decals } from '../art/dress.js';
import { shade } from '../art/mat.js';

// Two gossamer panels that gather to the sides as `state` goes to 1.
function veil(S) {
  const g = new THREE.Group(), W = 1.5, H = 3.3, N = 24;
  const m = shade(new THREE.MeshStandardMaterial({ color: '#dfe8ff', emissive: '#6a80b0', emissiveIntensity: 0.35, transparent: true, opacity: 0.82, roughness: 0.9, side: THREE.DoubleSide, depthWrite: false, vertexColors: true }), { lite: true });
  const panels = [-1, 1].map(s => {
    const geo = new THREE.PlaneGeometry(W, H, N, 6), c = [];
    for (let i = 0; i < geo.attributes.position.count; i++) { const k = 0.8 + 0.2 * Math.sin(((i % (N + 1)) / N) * 18) * (0.8 + 0.2 * Math.sin((Math.floor(i / (N + 1)) / 6) * 3)); c.push(k, k, k); }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    const o = new THREE.Mesh(geo, m); o.userData.own = true; o.frustumCulled = false; o.renderOrder = 2; g.add(o); return { s, geo };
  });
  let last = -1;
  const set = t => {
    t = clamp(t); if (t === last) return; last = t;
    for (const { s, geo } of panels) {
      const P = geo.attributes.position;
      for (let i = 0; i < P.count; i++) {
        const u = (i % (N + 1)) / N, v = 1 - Math.floor(i / (N + 1)) / 6;
        const pinch = t * (0.55 + 0.35 * Math.exp(-((v - 0.4) ** 2) / 0.08));
        P.setXYZ(i, s * (W - u * W * (1 - pinch)), v * H, Math.sin(u * 18) * (0.03 + t * 0.05));
      }
      P.needsUpdate = true; geo.computeVertexNormals();
    }
    m.opacity = 0.85 - t * 0.3;
  };
  set(0); g.userData.set = set; g.userData.update = (dt, d, p) => set(p.state);
  S.onDispose(() => m.dispose());
  return g;
}

export async function build(ctx) {
  const S = await setup(ctx, 'arr-chamber');
  placeAll(S.kit, S.root);
  S.props.veil = veil(S);
  const torches = [[-5, 3, -7.7], [5, 3, -7.7], [6.2, 2.95, -2.6], [6.2, 2.95, 2.6], [-6.2, 2.95, -2.6], [-6.2, 2.95, 2.6], [-3, 2.95, 7.7], [3, 2.95, 7.7]];
  S.light([0, 3.2, -7.2], '#a8c0ff', 30, 12);
  S.light([0, 3.5, -2], '#c8d4ff', 14, 10, { haze: 0 });
  for (const t of torches) S.light([t[0] * 0.92, t[1] + 0.3, t[2] * 0.94], '#ffa050', 16, 10, { flicker: 0.3 });
  for (const t of torches.slice(2)) await flame(S, [t[0], t[1] - 0.1, t[2]], 0.3, 0.5);
  S.light([0, 5.5, 2.6], '#ffc080', 14, 14);
  halos(S, torches.map(t => [...t, 1.1]), { k: 0.35, flicker: 0.15 });
  for (const z of [-5, 0, 5]) shaft(S, [-7, 5, z], [-2.5, 0, z + 1.5], 0.7, 1.4, '#a8c0ff', 0.08);
  for (const x of [-2.6, 2.6]) shaft(S, [x, 5.5, -8], [x * 0.6, 0.5, -3], 0.7, 1.3, '#b8ccff', 0.08);
  const D = new Decals(); D.add('shadow', [0, 0.51, -5.2], 4.5, 5, 'up', 0, 0.5);
  for (let i = 0; i < 8; i++) D.add('crack', [S.rand.range(-6, 6), 0.01, S.rand.range(-1, 7)], 2, 2, 'up', i, 0.4);
  await D.build(S);
  await standIn(S);
  return done(S);
}
