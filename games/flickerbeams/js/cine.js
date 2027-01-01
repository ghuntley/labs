// Camera direction for the title and the ending.
import { STAGE } from './gfx/level.js';
const ease = t => t * t * (3 - 2 * t);

// Dusk over open water: the mood shared by the title and capture shots on the lone pier.
export const DUSK = {
  sunDir: [0.35, 0.42, -0.84], moon: [1, 0.16, 0.12], moonK: 0.8, moonD: [0.13, 0.2, -1, 0.0065],
  fogCol: [0.2, 0.06, 0.08], skyTop: [0.015, 0.012, 0.035], sunCol: [0.9, 0.42, 0.4], ambTop: [0.34, 0.3, 0.42], ambBot: [0.14, 0.08, 0.1],
  sea: { deep: [0.03, 0.02, 0.04], shallow: [0.08, 0.05, 0.08], crest: [0.6, 0.3, 0.35], ga: [1, 0.15, 0.2], gb: [0.2, 0.9, 1], storm: 0.35, calm: 0 },
  rim: 1.1, bloom: 0.8,
};
export function stageLights(v, x, z) {
  v.R.light(x + 2.2, 3.0, z + 3.2, 9, [1, 0.9, 0.88], 1.5);
  for (const [lx, lz] of STAGE.lamps) { v.R.light(STAGE.x + lx, 1.6, STAGE.z + lz, 7, [1, 0.65, 0.35], 1.2); v.fx.sprite(STAGE.x + lx, 1.1, STAGE.z + lz, 1.0, [1, 0.7, 0.35], 0.6); }
  v.fx.sprite(STAGE.x + 70, 35, STAGE.z - 110, 14, [1, 0.75, 0.4], 0.5);
}

// The princess alone on a pier, the stopped sun behind her.
export function titleCam(view, game) {
  let t = 0;
  const x = STAGE.x + 0.3, z = STAGE.z - 0.5;
  Object.assign(game.p, { x, z, a: Math.PI * 0.36, vx: 0, vz: 0 });
  game.region = 1; game.near = null;
  view.look = 0; view.pose = 'title';
  view.extra = v => stageLights(v, x, z);
  return (v, g, dt) => {
    t += dt;
    const asp = v.cw / v.ch, wide = asp > 1.1;
    const short = wide && v.ch <= 520;
    v.hidePlayer = short; // the menu fills a phone held sideways
    const a = 1.62 + Math.sin(t * 0.08) * 0.16, d = short ? 9 : wide ? 6.4 : 9.5;
    return {
      eye: [x + Math.cos(a) * d, 1.3 + Math.sin(t * 0.11) * 0.15, z + Math.sin(a) * d],
      at: [x, 1.75, z], fov: wide ? 40 : 52, reg: 4, focus: [x, 0, z], stage: true, noKey: true, wind: 0.35,
      mote: [x - 1.0, 2.7, z - 0.6],
      shiftX: short ? 0 : wide ? -0.45 : 0, shiftY: wide ? 0 : -0.5,
      fog: [20, 320, 0.85, 0.05], shadowR: 12, range: 20, seaScale: 3, far: 700,
      env: DUSK,
    };
  };
}


// Back on the pier, watching the first sunrise.
export function endingCam(view, game) {
  let t = 0;
  const x = STAGE.x, z = STAGE.z - 2;
  Object.assign(game.p, { x, z, a: -Math.PI / 2 + 0.2, vx: 0, vz: 0, st: 'move' });
  game.near = null; game.realm.foes.length = 0; game.realm.atks.length = 0; game.drops.length = 0;
  view.corpses.length = 0; view.ghosts.length = 0; view.fx.clear(); view.mote = null; view.pool.clear();
  return (v, g, dt) => {
    t += dt;
    const u = ease(Math.min(1, t / 20));
    v.forceDawn = 0.35 + 0.65 * ease(Math.min(1, t / 12));
    if (t > 5) v.pose = null;
    const a = Math.PI / 2 + 0.45 - u * 0.7, d = 6 + u * 4;
    return {
      eye: [x + Math.cos(a) * d, 1.4 + u * 2.2, z + Math.sin(a) * d], at: [x, 2.2 + u * 0.8, z - 2], fov: 48, reg: 1, focus: [x, 0, z],
      stage: true, wind: 0.4, mote: [x + 1.2, 2.8, z - 0.5], fog: [40, 340, 0.8, 0.04], range: 20, shadowR: 14, seaScale: 3, far: 700, shiftY: -0.22,
      env: { sunDir: [0.2, 0.5, -0.84], moonD: [0.1, 0.06 + u * 0.08, -1, 0.004], moonK: 0.7, bloom: 0.5 },
    };
  };
}
