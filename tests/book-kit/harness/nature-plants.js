// Line-up of plants and rocks: ?scene=nature-plants.js&ids=oak,beech,spruce&biome=temperate[&lod=1][&grass]
import { install } from '../runtime/nature/index.js';

export default async (engine, P) => {
  const nature = await install(engine, { base: P.get('lib') || '/lib/nature/', wind: 2 });
  const ids = (P.get('ids') || 'oak,beech,birch,spruce,pine').split(',');
  const gap = +(P.get('gap') || 16), biome = P.get('biome') || 'temperate';
  const sky = await nature.sky({ preset: P.get('sky') || 'clear', clouds: false, sun: { azimuthDeg: +(P.get('az') || 50), elevationDeg: +(P.get('el') || 35) } });
  const land = await nature.terrain({ biome, shape: 'flat', bounds: [-200, -200, 200, 200], far: false });
  const cam = engine.camera, W = gap * (ids.length - 1);
  const dist = +(P.get('dist') || Math.max(gap * 1.6, W * 0.75));
  const views = { front: [[0, gap * 0.3, dist], [0, gap * 0.45, 0]], back: [[0, gap * 0.3, -dist], [0, gap * 0.45, 0]], near: [[-W / 2 + gap * 0.3, 1.7, gap * 0.9], [-W / 2, gap * 0.5, 0]], far: [[0, gap, dist * 6], [0, 0, 0]] };
  const look = (p, t, fov = 50) => { cam.position.set(...p); cam.lookAt(...t); cam.fov = fov; cam.far = 5000; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); };
  const shot = n => { const [p, t] = views[n] || views.front; look(p, t); };
  shot('front');
  const lod = P.has('lod') ? +P.get('lod') : undefined;
  const woods = await nature.scatter({ terrain: land, biome, replace: true, lod, canopy: P.has('canopy'), grass: P.has('grass') ? { exclude: null } : false, season: P.get('season') || undefined, state: P.get('state') || undefined, instances: ids.map((id, i) => ({ id, x: i * gap - W / 2, z: 0, variant: +(P.get('v') || 0), yawDeg: +(P.get('yaw') || 20) })) });
  return { shot, look, nature, sky, land, woods };
};
