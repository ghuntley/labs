// Faces: lip sync from the aligned voice tracks, expression, blinking and gaze.
import { pack } from './assets.js';
import { clamp, damp } from '../util.js';

export const EXPR = ['blink', 'talk', 'smile', 'worry', 'frown'];
const FACE = { smile: 2, worry: 3, frown: 4 };
let lips = null;
export async function loadLips() { lips ||= await pack('lips.bin').catch(() => null); return lips; }
// The mouth track of a line: { d: Uint8Array of (shape << 4 | openness), hz, gesture } or null.
export function trackOf(l) {
  const e = l && lips?.l[`${l.c + 1}:${l.v}`]; if (!e) return null;
  return { d: lips.v.d.subarray(e[0], e[0] + e[1]), hz: lips.hz, gesture: lips.gestures[e[2]] || '', vis: lips.vis };
}

export class Face {
  constructor(f) { this.f = f; this.def = f.def; this.blink = 2; this.w = [0, 0, 0, 0, 0]; this.mouth = 0; this.t = f.t || 0; }
  // s: { talk, mouth, face, mood, line, at, listen, look, lookUp, pose, ... }
  update(dt, s) {
    this.t += dt;
    if (!this.def.expr) return;
    const pose = s.pose;
    this.blink -= dt; if (this.blink < -0.14) this.blink = 2 + Math.random() * 3.5;
    const want = FACE[s.face], inf = this.f.mesh.morphTargetInfluences;
    this.mouth = damp(this.mouth, s.talk ? (s.mouth ?? (0.5 + 0.5 * Math.sin(this.t * 17) * Math.sin(this.t * 7.3))) : 0, 25, dt);
    inf[0] = this.blink < 0 ? 1 : pose === 'lie' && s.asleep ? 1 : 0;
    inf[1] = clamp(this.mouth, 0, 1) * 0.8;
    for (let i = 2; i < 5; i++) inf[i] = this.w[i] = damp(this.w[i], i === want ? 0.8 : 0, 6, dt);
  }
}
