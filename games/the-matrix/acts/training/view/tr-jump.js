import { stage, THREE, TX, instances, daySky } from './kit.js';


export async function build(ctx) {
  const S = await stage(ctx, 'tr-jump');
  S.ambient({ sky: 0xe0ece4, ground: 0x50584e, hemi: 1.6, env: 0.6, fog: [0xc4cec6, 0.0022], sun: { dir: [-0.4, 0.8, 0.5], color: 0xfff4e0, i: 1.8, r: 30, at: [0, 0, 10] } });
  if (S.fb || !S.R.sky) daySky(S);
  // elastic street patch
  const geo = S.keep(new THREE.PlaneGeometry(60, 24, 120, 48).rotateX(-Math.PI / 2));
  const mat = S.fb ? TX.fallbackMaterial('asphalt', { tint: '#5a5e5e', scale: 2 }) : S.R.material('asphalt');
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 60, uv.getY(i) * 24);
  const road = new THREE.Mesh(geo, mat); road.position.set(0, -120, 20); road.receiveShadow = true; road.frustumCulled = false; S.root.add(road);
  const P = geo.attributes.position; let last = 0;
  const r = TX.rng(2), cars = []; for (let i = 0; i < 24; i++) { const s = i % 2 ? 1 : -1; cars.push({ p: [s * (45 + r() * 200), -120, 20 + (r() < .5 ? -5 : 5)], yaw: Math.PI / 2 }); }
  instances(S, 'car', cars);
  S.on((dt, rdt, g, c) => {
    const d = c.dent || 0; if (d === last) return; last = d;
    const [cx, cz] = c.dentAt || [0, 20];
    for (let i = 0; i < P.count; i++) { const q = Math.hypot(P.getX(i) - cx, P.getZ(i) + 20 - cz); P.setY(i, d ? -d * Math.exp(-q * q / 6) - d * 0.25 * Math.exp(-q / 5) * Math.cos(q * 1.5) : 0); }
    P.needsUpdate = true; geo.computeVertexNormals();
  });
  return S.done();
}
