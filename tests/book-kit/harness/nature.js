// nature vistas: ?scene=nature.js&vista=forest|canyon|coast|golden[&shot=main|wide|beach][&cam=x,y,z,tx,ty,tz,fov]
// Coordinates are relative to each terrain pack's viewpoint. Camera y is above ground, target y is relative to the eye.
import { install } from '../runtime/nature/index.js';
import { merge } from '../runtime/nature/util.js';

const VISTAS = {
  forest: {
    sky: { preset: 'earth', sun: { azimuthDeg: 290, elevationDeg: 34 }, clouds: { coverage: 0.3, seed: 3, cirrus: 0.1, clearing: true }, fog: { amount: 1.2 }, exposureBias: -0.3 },
    terrain: {
      biome: 'temperate', pack: 'meadow_valley', rules: { snowLineM: 1700, treeLineM: 1500, rockSlopeDeg: [40, 52] },
      paths: [{ points: [[3, 40], [1, 20], [-3, 4], [-2, -14], [6, -34], [8, -60], [0, -100], [-10, -160], [10, -260], [30, -400]], widthM: 1.8, featherM: 1.2, flatten: 0.5 }],
    },
    scatter: (land, at) => ({
      seed: 4, focus: at(0, 0),
      exclude: [{ center: at(1, 21), radiusM: 7 }], grass: { exclude: null },
      instances: [
        { id: 'oak', x: 15, z: -10, scale: 1.1, variant: 0, yawDeg: 40 },
        { id: 'birch', x: -13, z: -26, scale: 1, variant: 1 },
        { id: 'boulder', x: -6, z: 12, scale: 1.1 }, { id: 'boulder', x: -7.5, z: 10.5, scale: 0.7, variant: 1 },
        { id: 'bush', x: 10, z: 0, scale: 1.1 }, { id: 'hazel', x: -13, z: -5, scale: 1 },
        { id: 'log', x: 9, z: 9, yawDeg: 60, scale: 0.8 },
      ],
    }),
    shots: { main: [[1.5, 1.7, 24], [-20, 22, -200], 55], wide: [[-20, 40, 80], [0, 0, -600], 55] },
  },
  canyon: {
    sky: { preset: 'desert', sun: { azimuthDeg: 300, elevationDeg: 38 }, atmosphere: { mie: 1.5 }, clouds: { coverage: 0.2, seed: 5, cirrus: 0.1, clearing: true }, fog: { amount: 1.5 } },
    terrain: { biome: 'desert', pack: 'red_canyon', rules: { capM: 480, capTint: [1.25, 1.9, 2.5], capBlendM: 50 } },
    scatter: (land, at) => ({
      seed: 2, focus: at(0, -20),
      exclude: [{ center: at(0, 10), radiusM: 6 }],
      instances: [
        { id: 'boulder', x: 6, z: -2, scale: 1.3, sink: 0.3 }, { id: 'boulder', x: 8, z: -4.5, scale: 0.7, variant: 1, sink: 0.2 }, { id: 'boulder', x: -7, z: -1, scale: 1.0, variant: 2, sink: 0.2 },
        { id: 'juniper', x: 13, z: -16, scale: 1.1 }, { id: 'sage', x: -3, z: 3, scale: 1.2 }, { id: 'grass_tuft', x: 3, z: 4, scale: 1.0 }, { id: 'scrub', x: -10, z: -8, scale: 1.3 },
      ],
    }),
    shots: { main: [[0, 1.8, 10], [-80, 75, -400], 60], wide: [[0, 80, 120], [-60, 0, -800], 60] },
  },
  coast: {
    sky: { preset: 'earth', sun: { azimuthDeg: 110, elevationDeg: 34 }, clouds: { coverage: 0.25, seed: 7, cirrus: 0.1, clearing: true }, fog: { amount: 1.5 } },
    terrain: { biome: 'coast', pack: 'north_coast' },
    water: { kind: 'ocean', preset: 'clear', windMps: 7.5, windDeg: 0 },
    scatter: (land, at) => ({
      seed: 3, focus: at(0, -20),
      exclude: [{ center: at(5, 5), radiusM: 8 }],
      instances: [
        { id: 'boulder', x: 14, z: -14, scale: 1.3, sink: 0.3 }, { id: 'boulder', x: 12, z: -17, scale: 1.8, variant: 1, sink: 0.4 },
        { id: 'boulder', x: 16, z: -12, scale: 0.7, variant: 2, sink: 0.2 }, { id: 'log', x: 8, z: -6, yawDeg: 30, scale: 0.8 },
      ],
    }),
    shots: { main: [[60, 8, 40], [-20, -30, -160], 60], beach: [[22, 1.8, -5], [20, 12, -200], 60], wide: [[0, 25, 60], [20, -35, -200], 60] },
  },
  golden: {
    sky: { preset: 'golden', sun: { azimuthDeg: 190, elevationDeg: 6 }, suns: [{ sizeDeg: 1.2 }], atmosphere: { mie: 3 }, clouds: { coverage: 0.45, seed: 2, cirrus: 0.4, clearing: true, light: 1.5 }, fog: { amount: 1 }, exposureBias: -0.8 },
    terrain: { biome: 'meadow', shape: 'plains', bounds: [-300, -300, 300, 300], far: { shape: 'hills', heightM: 80 } },
    scatter: (land, at) => ({
      seed: 8, focus: at(0, 0), cover: 0.1, exclude: [{ center: at(0, -60), radiusM: 120 }], grass: { exclude: null },
      instances: [{ id: 'oak', x: -30, z: -50, scale: 1.2 }, { id: 'birch', x: 45, z: -90, scale: 1 }, { id: 'oak', x: 60, z: -110, scale: 1, variant: 2 }],
    }),
    shots: { main: [[0, 4, 20], [-15, 30, -200], 60], wide: [[0, 12, 40], [-40, 25, -200], 60] },
  },
};

export default async (engine, P) => {
  const nature = await install(engine, { base: P.get('lib') || '/lib/nature/', wind: 3 });
  const V = VISTAS[P.get('vista') || 'forest'];
  // &o={"sky":{...},"terrain":{...}} overrides parts of the vista while tuning
  if (P.get('o')) { const o = JSON.parse(P.get('o')); for (const k in o) V[k] = k === 'over' ? o[k] : merge(V[k] || {}, o[k]); }
  const t0 = performance.now();
  const info = V.terrain.pack ? nature.ctx.assets.info(V.terrain.pack) : null;
  const [ox, oz] = (info && (await nature.ctx.assets.pack(info.file))?.meta.view) || [0, 0];
  const at = (x, z) => [x + ox, z + oz];
  const sky = await nature.sky(V.sky);
  const T = { ...V.terrain };
  if (!info) T.bounds ||= [-300, -300, 300, 300];
  if (T.paths) T.paths = T.paths.map(p => ({ ...p, points: p.points.map(q => at(...q)) }));
  const land = await nature.terrain(T);
  const cam = engine.camera; cam.near = 0.2; cam.far = 30000;
  const custom = P.get('cam')?.split(',').map(Number);
  const shot = n => {
    const c = n?.includes('_') ? n.split('_').map(Number) : custom;
    const [p, t, fov] = c ? [c.slice(0, 3), c.slice(3, 6), c[6] || 55] : V.shots[n] || V.shots.main;
    const x = p[0] + ox, z = p[2] + oz, y = Math.max(land.heightAt(x, z), land.waterLevelM ?? -1e9) + p[1];
    cam.fov = fov; cam.position.set(x, y, z); cam.lookAt(t[0] + ox, y + t[1], t[2] + oz); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
  };
  shot(P.get('shot') || 'main');
  const water = V.water ? await nature.water({ ...V.water, terrain: land }) : null;
  let woods = null;
  if (V.scatter && !P.has('bare')) {
    const S = V.scatter(land, at);
    S.instances = (S.instances || []).map(i => ({ ...i, x: i.x + ox, z: i.z + oz }));
    woods = await nature.scatter({ terrain: land, ...S, ...(V.over || {}) });
  }
  const setupMs = Math.round(performance.now() - t0);
  return { shot, nature, land, sky, water, woods, setupMs };
};
