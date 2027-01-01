// A low, glossy sports coupé, about 92 long and 38 wide. Faces +z.
import * as THREE from 'three';
import { loft, merge, cylG, rbox, boxG, lathe } from './geo.js';
import { once, softDot } from './tex.js';
import { patch } from './atmos.js';

const curve = (pts, t) => {
  for (let i = 1; i < pts.length; i++) if (t <= pts[i][0]) {
    const [a, va] = pts[i - 1], [b, vb] = pts[i], k = (t - a) / (b - a), s = k * k * (3 - 2 * k);
    return va + (vb - va) * (k * 0.5 + s * 0.5);
  }
  return pts[pts.length - 1][1];
};

function geos() {
  return once('carGeo', () => {
    const L = 92;
    // t: 0 tail .. 1 nose
    const W = [[0, 14], [0.03, 17.5], [0.2, 19.5], [0.5, 18.6], [0.8, 19.4], [0.95, 17.5], [1, 13]];
    const TOP = [[0, 18], [0.04, 20], [0.3, 20], [0.6, 18.5], [0.85, 16.5], [0.97, 13], [1, 10]];
    const BOT = [[0, 8], [0.1, 4], [0.9, 3.6], [1, 5]];
    const body = loft(56, 32, t => {
      const top = curve(TOP, t), bot = curve(BOT, t), mid = bot + (top - bot) * 0.5;
      return { z: (t - 0.5) * L, w: curve(W, t), h: top - mid, hb: mid - bot, y: mid };
    }, { e: 5 });
    const cap = (t, s) => { const top = curve(TOP, t), bot = curve(BOT, t); const g = rbox(curve(W, t) * 1.9, (top - bot) * 0.95, 1, 0.45).translate(0, (top + bot) / 2, (t - 0.5) * L); return g; };
    const CH = [[0, 0.2], [0.4, 8], [0.58, 8.6], [0.72, 7.8], [1, 0.2]];
    const cab = loft(28, 24, t => ({ z: -34 + t * 52, w: curve([[0, 11], [0.4, 14], [0.7, 15], [1, 16]], t), h: curve(CH, t), hb: 1.5, y: 19 - t * 1.2 }), { e: 2.8 });
    const roof = loft(12, 12, t => { const u = 0.42 + t * 0.28; return { z: -34 + u * 52, w: 10, h: 1, hb: 1.5, y: 19 - u * 1.2 + curve(CH, u) - 0.8 }; }, { e: 3 });
    const paint = merge([body, cap(0, -1), cap(1, 1), roof, rbox(32, 1, 6, 0.45).translate(0, 23, -42), rbox(4, 2.2, 3, 1).translate(19.5, 20, 10), rbox(4, 2.2, 3, 1).translate(-19.5, 20, 10)]);
    const dark = merge([
      rbox(36, 2, 80, 0.8).translate(0, 4, 0), rbox(34, 1, 8, 0.45).translate(0, 4.2, 43),
      rbox(20, 3.5, 2, 0.9).translate(0, 8.5, 46), rbox(26, 4, 2, 0.9).translate(0, 10, -46.2),
      boxG(1.5, 4, 3).translate(10, 21, -42), boxG(1.5, 4, 3).translate(-10, 21, -42),
      rbox(1.2, 5, 11, 0.5).translate(18.9, 12, -13), rbox(1.2, 5, 11, 0.5).translate(-18.9, 12, -13),
      ...[-1, 1].flatMap(s => [28, -28].map(z => new THREE.CylinderGeometry(9.6, 9.6, 1, 24, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(0).translate(s * 19.25, 9.2, z))),
    ]);
    const head = merge([-1, 1].map(s => rbox(8, 1.5, 3, 0.6).rotateY(s * 0.4).translate(s * 11, 12, 45.3)));
    const tail = merge([rbox(26, 1.4, 1.5, 0.5).translate(0, 16, -46.5)]);
    const tyre = lathe([[5.5, -3.6], [8, -3.8], [9, -2.8], [9.2, 0], [9, 2.8], [8, 3.8], [5.5, 3.6]], 28).rotateZ(Math.PI / 2);
    const rimParts = [cylG(5.8, 5.8, 6.4, 20).rotateZ(Math.PI / 2)];
    const spokes = [];
    for (const s of [-1, 1]) {
      spokes.push(new THREE.TorusGeometry(5.8, 0.5, 6, 24).rotateY(Math.PI / 2).translate(s * 3.5, 0, 0));
      for (let i = 0; i < 5; i++) spokes.push(boxG(0.8, 11, 1.1).rotateX((i / 5) * Math.PI).translate(s * 3.5, 0, 0));
      spokes.push(cylG(1.5, 1.5, 1, 10).rotateZ(Math.PI / 2).translate(s * 3.7, 0, 0));
    }
    return { paint, dark: merge([dark, ...[-1, 1].flatMap(s => [28, -28].map(z => rimParts[0].clone().translate(s * 16.6, 9.2, z)))]), cab, head, tail, tyre, rim: merge(spokes) };
  });
}

export function makeCar(color = 0xb01018, { physical = true, lights = true } = {}) {
  const G = geos(), g = new THREE.Group();
  const paintM = patch(physical
    ? new THREE.MeshPhysicalMaterial({ color, metalness: 0.55, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.05 })
    : new THREE.MeshStandardMaterial({ color, metalness: 0.5, roughness: 0.3 }));
  const darkM = patch(new THREE.MeshStandardMaterial({ color: 0x111214, roughness: 0.6 }));
  const glassM = patch(new THREE.MeshStandardMaterial({ color: 0x0a0c10, metalness: 0.9, roughness: 0.08 }));
  const rimM = patch(new THREE.MeshStandardMaterial({ color: 0xc8ccd0, metalness: 1, roughness: 0.3 }));
  const headM = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.95, 0.85).multiplyScalar(lights ? 8 : 1) });
  const tailM = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.05, 0.02).multiplyScalar(lights ? 5 : 1) });
  const add = (geo, m, p = g) => { const o = new THREE.Mesh(geo, m); o.castShadow = true; o.receiveShadow = true; p.add(o); return o; };
  add(G.paint, paintM); add(G.dark, darkM); add(G.cab, glassM); add(G.head, headM); add(G.tail, tailM);
  g.userData.wheels = [];
  for (const s of [-1, 1]) for (const z of [28, -28]) {
    const w = new THREE.Group(); w.position.set(s * 16.8, 8.6, z); w.scale.setScalar(0.94); g.add(w);
    add(G.tyre, darkM, w); add(G.rim, rimM, w); g.userData.wheels.push(w);
  }
  // contact shadow
  const sh = new THREE.Mesh(once('carSh', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), new THREE.MeshBasicMaterial({ map: softDot(), color: 0x000000, transparent: true, opacity: 0.85, depthWrite: false }));
  sh.scale.set(58, 1, 125); sh.position.y = 0.3; sh.renderOrder = 1; g.add(sh);
  if (lights) {
    const sm = new THREE.SpriteMaterial({ map: softDot(), color: new THREE.Color(1, 0.9, 0.75).multiplyScalar(1.6), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false });
    for (const s of [-1, 1]) { const sp = new THREE.Sprite(sm); sp.position.set(s * 11.5, 12.5, 48); sp.scale.set(18, 12, 1); g.add(sp); }
    // headlight pool on the road
    const pool = new THREE.Mesh(once('carSh', () => null), new THREE.MeshBasicMaterial({ map: softDot(), color: new THREE.Color(1, 0.85, 0.65).multiplyScalar(0.45), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    pool.scale.set(60, 1, 130); pool.position.set(0, 0.5, 100); pool.renderOrder = 2; g.add(pool);
  }
  g.userData.dispose = () => g.traverse(o => o.material?.dispose());
  return g;
}
