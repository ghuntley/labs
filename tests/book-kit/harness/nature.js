// nature vistas: ?scene=nature.js&vista=forest|canyon|coast|golden
import { install } from '../runtime/nature/index.js';

const VISTAS = {
  forest: {
    sky: { preset: 'earth', sun: { azimuthDeg: 250, elevationDeg: 32 }, clouds: { coverage: 0.42, seed: 3 }, fog: { amount: 2.2 } },
    terrain: { biome: 'temperate', pack: 'meadow_valley', rules: { snowLineM: 950, treeLineM: 650 } },
    shots: { main: [[0, 1.8, 20], [10, 0, -200], 55], wide: [[-30, 25, 80], [60, 0, -600], 55], far: [[0, 60, 100], [800, 500, -4000], 50] },
  },
  canyon: {
    sky: { preset: 'desert', sun: { azimuthDeg: 110, elevationDeg: 28 }, clouds: { coverage: 0.15, seed: 5 }, fog: { amount: 2.5 } },
    terrain: { biome: 'desert', pack: 'red_canyon' },
    shots: { main: [[0, 2, 0], [0, 30, -400], 60], wide: [[0, 80, 100], [0, 0, -600], 60] },
  },
  coast: {
    sky: { preset: 'earth', sun: { azimuthDeg: 230, elevationDeg: 30 }, clouds: { coverage: 0.4, seed: 7 }, fog: { amount: 2 } },
    terrain: { biome: 'coast', pack: 'north_coast' },
    shots: { main: [[-60, 3, 25], [500, 20, -500], 60], wide: [[-150, 60, 150], [600, 0, -600], 60] },
  },
};

export default async (engine, P) => {
  const nature = await install(engine, { base: P.get('lib') || '/lib/nature/', standalone: true });
  const V = VISTAS[P.get('vista') || 'forest'];
  const t0 = performance.now();
  const sky = await nature.sky(V.sky);
  const land = await nature.terrain(V.terrain);
  const info = nature.ctx.assets.info(V.terrain.pack);
  const pk = await nature.ctx.assets.pack(info.file), [ox, oz] = pk.meta.view || [0, 0];
  console.warn('setup ms', Math.round(performance.now() - t0));
  const cam = engine.camera; cam.near = 0.2; cam.far = 30000;
  const shot = n => {
    const [p, t, fov] = V.shots[n] || V.shots.main;
    const x = p[0] + ox, z = p[2] + oz, y = Math.max(land.heightAt(x, z), land.waterLevelM ?? -1e9) + p[1];
    cam.fov = fov; cam.position.set(x, y, z); cam.lookAt(t[0] + ox, y + t[1], t[2] + oz); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
  };
  shot(P.get('shot') || 'main');
  return { shot, nature, land, sky };
};
