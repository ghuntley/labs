// Shared fixture: the shipped arm rig and its solved grips.
import { readFileSync } from 'node:fs';
import { parsePack } from '../../games/hands-on/js/pack.js';
import { RigDef } from '../../games/hands-on/js/rig.js';
import { solveAll } from '../../games/hands-on/js/grasps.js';
import { Actor } from '../../games/hands-on/js/actor.js';
import { T } from '../../games/hands-on/js/tuning.js';

const bytes = readFileSync(new URL('../../games/hands-on/assets/arm.bin', import.meta.url));
export const pack = parsePack(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
export const def = new RigDef(pack.meta);
export const G = solveAll(def);
export const DT = 1 / T.stepHz;

/** An actor plus a log of everything it emitted. */
export function actor(opts = {}) {
  const a = new Actor(G, { seed: 3, ...opts });
  a.noFidget = true; a.log = [];
  a.run = (sec, each) => {
    for (let i = 0; i < Math.round(sec / DT); i++) {
      a.update(DT); a.log.push(...a.events); a.events.length = 0;
      if (each?.(a)) return true;
    }
    return false;
  };
  a.until = (cond, max = 10) => a.run(max, cond);
  a.saw = type => a.log.filter(e => e.type === type);
  a.hold = obj => { a.use(obj); a.until(x => x.ready); return a; };
  return a;
}
