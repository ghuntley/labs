// Lengths in seconds of one-shot actions, and the moment each lands. js/anim/meta.js may refine them.
import { META } from '../anim/meta.js';

const D = {
  nod: 0.7, shake: 0.8, shrug: 1.0, wave: 1.2, point: 1.0, facepalm: 1.3, doubletake: 1.1, gasp: 0.8, recoil: 0.7, bow: 1.4, saluteOnce: 1.1, laugh: 1.6,
  slap: 0.6, punch: 0.55, kick: 0.8, shove: 0.7, hit: 0.45, knock: 1.0, fall: 1.2, getup: 1.4, jump: 0.8, roll: 0.7, dive: 0.9, dodge: 0.5, throw: 0.8, catch: 0.6,
  grab: 0.6, reach: 0.9, press: 0.6, pullLever: 0.9, pickup: 1.1, give: 0.9, drink: 1.6, spit: 0.8, yawn: 1.8, visor: 0.6, groin: 1.6, stomp: 0.8, tantrum: 1.6,
  spin: 0.8, trip: 1.2, bonk: 0.9, highfive: 0.8, handshake: 1.4, cast: 0.7, slash: 0.6, slash2: 0.6, slash3: 0.8, thrust: 0.6, parry: 0.45, shoot: 0.35,
  cheerOnce: 1.2, flex: 1.4, curtsy: 1.3, sniff: 1.2, howl: 1.8, scratch: 1.3, pinch: 1.0, spray: 1.0, land: 0.6, wake: 1.2, smooch: 1.0, toss: 0.8, wipe: 1.0,
  taunt: 1.3, twirl: 1.0, bump: 0.7, startle: 0.7,
};
// Actions that leave the body on the floor.
export const STAYS_DOWN = { knock: 'faint', fall: 'faint', trip: 'lie' };
export function clip(name) {
  const m = META[name] || {}, d = m.d ?? D[name] ?? 1;
  return { d, hit: m.hit ?? d * 0.4, down: m.down ?? STAYS_DOWN[name] };
}
