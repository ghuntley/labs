import { CIPHER } from './cipher.js';
import { HAVEN } from './haven.js';
import { TASK } from './task.js';
import { Tunnel } from './tunnel.js';
import { Sonar } from './sonar.js';
import { Arena, scenario } from './arena.js';
import { Drive, courseFor } from './drive.js';

const make = (K, d, o) => (K.prototype ? new K(d, o) : K(d, o));
export function hasMission(d) {
  switch (d.mode) {
    case 'cipher': return !!CIPHER[d.kind]; case 'haven': return !!HAVEN[d.kind]; case 'task': return !!TASK[d.kind];
    case 'tunnel': return true; case 'drive': return !!courseFor(d);
    case 'hunt': return d.kind === 'sonar' || !!scenario(d); case 'field': return !!scenario(d);
  }
  return false;
}
export const isArena = d => d.mode === 'field' || (d.mode === 'hunt' && d.kind !== 'sonar');
export function createMission(d, o = {}) {
  switch (d.mode) {
    case 'cipher': return make(CIPHER[d.kind], d, o);
    case 'haven': return make(HAVEN[d.kind], d, o);
    case 'task': return make(TASK[d.kind], d, o);
    case 'tunnel': return new Tunnel(d, o);
    case 'drive': return new Drive(d, o);
    case 'hunt': return d.kind === 'sonar' ? new Sonar(d, o) : new Arena(d, o);
    case 'field': return new Arena(d, o);
  }
  throw new Error(`unknown mission ${d.mode}`);
}
