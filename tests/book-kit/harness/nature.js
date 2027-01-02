// nature vistas: ?scene=nature.js&vista=forest|canyon|coast|golden[&shot=main|wide][&cam=x,y,z,tx,ty,tz,fov]
// Coordinates are relative to each terrain pack's viewpoint. Camera y is above ground, target y is relative to the eye.
import { install } from '../runtime/nature/index.js';
import { coverField } from '../runtime/nature/scatter.js';
import { BIOMES } from '../runtime/nature/biomes.js';
import { makeNoise, smooth } from '../runtime/nature/util.js';

const N = makeNoise(21);

const VISTAS = {
  forest: {
    sky: { preset: 'earth', sun: { azimuthDeg: 250, elevationDeg: 32 }, clouds: { coverage: 0.4, seed: 3, cirrus: 0.05 }, fog: { amount: 2.0 } },
    terrain: {
      biome: 'temperate', pack: 'meadow_valley', rules: { snowLineM: 1000, treeLineM: 650 },
      paths: [{ points: [[3, 40], [1, 20], [-3, 4], [-2, -14], [6, -34], [8, -60], [0, -100], [-10, -160], [10, -260]], widthM: 2.4, featherM: 1.4, flatten: 0.6 }],
    },
    scatter: (land, at) => {
      const base = coverField(land, { cover: 0.62, seed: 4 }, BIOMES.temperate);
      return {
        seed: 4, focus: at(0, 0),
        // a meadow that opens toward the valley, walled by forest on both sides
        cover: (x, z) => {
          const w = 17 + Math.max(0, 20 - z) * 0.45 + N.fbm(x / 40, z / 40, 3) * 26;
          const edge = smooth(w - 12, w + 14, Math.abs(x - 4) + (x > 0 ? 5 : 0));
          const back = smooth(70, 100, z);
          const k = smooth(150, 190, Math.hypot(x, z) + N.fbm(x / 90, z / 90, 3) * 160);
          return Math.max(edge, back) * (1 - k) + base(x, z) * k;
        },
        exclude: [{ center: at(1, 21), radiusM: 7 }],
        instances: [
          { id: 'oak', x: 14, z: -8, scale: 1.1, variant: 0, yawDeg: 40 },
          { id: 'birch', x: -12, z: -24, scale: 1, variant: 1 },
          { id: 'outcrop', x: -24, z: -22, scale: 0.8, variant: 0, sink: 1.5 }, { id: 'outcrop', x: 30, z: -50, scale: 1.1, variant: 1, sink: 1 },
          { id: 'boulder', x: -6, z: 12, scale: 1.3 }, { id: 'boulder', x: -7.5, z: 10.5, scale: 0.8, variant: 1 }, { id: 'boulder', x: 6.5, z: 8, scale: 0.9, variant: 2 },
          { id: 'bush', x: 9, z: 2, scale: 1.1 }, { id: 'hazel', x: -12, z: -3, scale: 1 },
          { id: 'flowers_mixed', x: 4, z: 16, variant: 0 }, { id: 'flowers_mixed', x: 5.2, z: 14.5, variant: 0 }, { id: 'flowers_mixed', x: -4.5, z: 15, variant: 1 }, { id: 'log', x: 9, z: 9, yawDeg: 60, scale: 0.8 },
        ],
      };
    },
    shots: { main: [[1.5, 1.7, 24], [4, 8, -200], 55], wide: [[-20, 30, 60], [60, -10, -600], 55] },
  },
  canyon: {
    sky: { preset: 'desert', sun: { azimuthDeg: 65, elevationDeg: 30 }, atmosphere: { mie: 7 }, clouds: { coverage: 0.22, seed: 5, cirrus: 0 }, fog: { amount: 2.5 }, fill: 0.3 },
    terrain: { biome: 'desert', pack: 'red_canyon' },
    scatter: (land, at) => ({
      seed: 2, focus: at(-95, 20),
      exclude: [{ center: at(-92, 40), radiusM: 8 }],
      instances: [
        { id: 'outcrop', x: -112, z: 12, scale: 1.0, variant: 1, sink: 2.5 }, { id: 'outcrop', x: -70, z: -12, scale: 0.9, variant: 0, sink: 1.2 },
        { id: 'boulder', x: -86, z: 29, scale: 1.3, sink: 0.3 }, { id: 'boulder', x: -84, z: 26.5, scale: 0.7, variant: 1, sink: 0.2 }, { id: 'boulder', x: -99, z: 30, scale: 1.0, variant: 2, sink: 0.2 },
        { id: 'juniper', x: -80, z: 12, scale: 1.1 }, { id: 'sage', x: -96, z: 34, scale: 1.2 }, { id: 'grass_tuft', x: -89, z: 35, scale: 1.3 }, { id: 'scrub', x: -103, z: 24, scale: 1.3 },
        { id: 'hoodoo', x: -60, z: -160, scale: 2.4, sink: 2 }, { id: 'hoodoo', x: -42, z: -172, scale: 1.6, variant: 1, sink: 1.5 },
      ],
    }),
    shots: { main: [[-92, 1.8, 42], [-60, 50, -400], 60], wide: [[-40, 100, 160], [-60, -20, -600], 60] },
  },
  coast: {
    sky: { preset: 'earth', sun: { azimuthDeg: 320, elevationDeg: 30 }, clouds: { coverage: 0.38, seed: 7, cirrus: 0.05 }, fog: { amount: 2 } },
    terrain: { biome: 'coast', pack: 'north_coast' },
    water: { kind: 'ocean', preset: 'clear', windMps: 7.5, windDeg: 10 },
    scatter: (land, at) => ({
      seed: 3, focus: at(60, 30),
      exclude: [{ center: at(52, 40), radiusM: 14 }],
      instances: [
        { id: 'sea_stack', x: 190, z: -150, scale: 1.2, y: -6, variant: 0 }, { id: 'sea_stack', x: 250, z: -175, scale: 0.9, variant: 1, y: -6 }, { id: 'sea_stack', x: 150, z: -260, scale: 0.8, variant: 2, y: -6 },
        { id: 'outcrop', x: 95, z: 22, scale: 0.7, variant: 1, sink: 0.8 }, { id: 'boulder', x: 70, z: 33, scale: 1.3, sink: 0.3 }, { id: 'boulder', x: 74, z: 29, scale: 1.8, variant: 1, sink: 0.4 },
        { id: 'boulder', x: 66, z: 36, scale: 0.7, variant: 2, sink: 0.2 }, { id: 'log', x: 62, z: 44, yawDeg: 30, scale: 0.8 },
      ],
    }),
    shots: { main: [[50, 1.8, 42], [450, 22, -200], 58], wide: [[-120, 50, 120], [600, -10, -500], 60] },
  },
  golden: {
    sky: { preset: 'golden', sun: { azimuthDeg: 200, elevationDeg: 7 }, clouds: { coverage: 0.4, seed: 11, cirrus: 0.5 }, fog: { amount: 3 } },
    terrain: { biome: 'meadow', pack: 'meadow_valley', rules: { snowLineM: 950, treeLineM: 650 } },
    scatter: (land, at) => ({ seed: 8, focus: at(0, 0), cover: 0.25, exclude: [{ center: at(0, 0), radiusM: 60, featherM: 20 }], instances: [{ id: 'oak', x: -22, z: -45, scale: 1.2 }] }),
    shots: { main: [[0, 2.2, 20], [-40, 40, -200], 60], wide: [[0, 20, 40], [150, 60, -200], 60] },
  },
};

export default async (engine, P) => {
  const nature = await install(engine, { base: P.get('lib') || '/lib/nature/', wind: 3 });
  const V = VISTAS[P.get('vista') || 'forest'];
  const t0 = performance.now();
  const info = nature.ctx.assets.info(V.terrain.pack);
  const [ox, oz] = (info && (await nature.ctx.assets.pack(info.file))?.meta.view) || [0, 0];
  const at = (x, z) => [x + ox, z + oz];
  const sky = await nature.sky(V.sky);
  const T = { ...V.terrain };
  if (!info) T.bounds = [-300, -300, 300, 300];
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
    woods = await nature.scatter({ terrain: land, ...S });
  }
  const setupMs = Math.round(performance.now() - t0);
  return { shot, nature, land, sky, water, woods, setupMs };
};
