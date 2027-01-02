// Sky viewer: ?scene=nature-sky.js&preset=golden&time=18&az=200&el=8&cov=0.4
import { install } from '../runtime/nature/index.js';

export default async (engine, P) => {
  const nature = await install(engine, { standalone: true });
  const num = (k, d) => (P.has(k) ? +P.get(k) : d);
  const desc = { preset: P.get('preset') || 'golden', clouds: { seed: num('seed', 3) } };
  if (P.has('time')) desc.time = num('time');
  if (P.has('cov')) desc.clouds.coverage = num('cov');
  if (P.has('el')) desc.sun = { azimuthDeg: num('az', 200), elevationDeg: num('el') };
  const sky = await nature.sky(desc);
  const cam = engine.camera; cam.fov = num('fov', 60); cam.far = 20000; cam.updateProjectionMatrix();
  const look = (off, pitch) => {
    const s = sky.state.trueSunDir, a = Math.atan2(s[0], s[2]) + off * Math.PI / 180, p = pitch * Math.PI / 180;
    cam.position.set(0, 2, 0); cam.lookAt(Math.sin(a) * Math.cos(p), 2 + Math.sin(p), Math.cos(a) * Math.cos(p));
  };
  look(num('off', 20), num('pitch', 14));
  return { sky, shot(n) { const [o, p] = n.split('_').map(Number); look(o, p); } };
};
