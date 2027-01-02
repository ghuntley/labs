// Hands on instruments. Places are in metres in the player's frame and match the band stand of the club
// (js/acts/act1/club.js). `s.touch` overrides them. Mixed into Figure.
import * as THREE from '../vendor/three.js';
import { smooth } from '../core/util.js';
import { TUNE as T } from './tuning.js';
import { handFrame } from './limbs.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const p3 = V(), f3 = V(), n3 = V(), e3 = V(), qh = Q();

// Where each instrument is played from, and the targets struck.
export const KIT = {
  piano: { y: 0.745, z: 0.42 },
  bass: { fret: [0.21, 1.5, 0.39], pluck: [0.2, 1.03, 0.36] },
  guitar: { strum: [-0.09, 1.21, 0.31], fret: [0.3, 1.2, 0.27] },
  drums: { snare: [0.22, 0.72, 0.39], tom: [-0.15, 0.8, 0.53], floor: [-0.45, 0.54, 0.3], hat: [0.45, 0.92, 0.42], ride: [-0.4, 1.04, 0.5] },
};
// A bar of swing: which drum each hand strikes on each eighth.
const RIGHT = ['ride', 'tom', 'tom', 'ride', 'ride', 'tom', 'tom', 'floor', 'ride', 'ride', 'tom', 'tom', 'ride', 'tom', 'floor', 'floor'];
const LEFT = [null, null, 'snare', null, null, 'snare', 'snare', null, null, 'snare', 'snare', null, null, null, 'snare', 'snare'];

export class Music {
  playMusic(dt, s) {
    const inst = this.cur?.inst; if (!inst || s.asleep) return;
    if (this.fit?.t && this.fit.w > 0) return;
    const w = smooth(this.fade) * (1 - this.overW) * (this.acting && this.acting.mask !== 'head' && !this.acting.add ? 1 - this.acting.w : 1);
    if (w < 0.01 || this.dist > T.bodyM * 1.5) return;
    const u = 1 / this.scale, t = this.time, beat = (t * T.musicBpm) / 60;
    const put = (sd, x, y, z) => this.armTo(sd, p3.set(x * u, y * u, z * u), w, handFrame(sd, f3.normalize(), n3.normalize(), qh), e3);
    const K = KIT[inst];
    if (inst === 'piano') {
      const y = (this.keysY ?? K.y), z = this.keysZ ?? K.z;
      for (let i = 0; i < 2; i++) {
        const sg = i ? -1 : 1, ph = beat * (i ? 2 : 1) + i * 0.5, hit = Math.abs(Math.sin(ph * Math.PI));
        // chords move along the keys every bar
        const bar = Math.floor(beat / 2 + i * 0.5), nx = Math.sin(bar * 12.9 + i) * 0.1, px = Math.sin((bar - 1) * 12.9 + i) * 0.1, m = smooth(((beat / 2 + i * 0.5) % 1) * 5);
        f3.set(-sg * 0.1, -0.3 - 0.2 * hit, 1); n3.set(0, -1, -0.3); e3.set(sg * 0.6, -1, -0.3);
        put(i ? 'R' : 'L', sg * 0.17 + px + (nx - px) * m, y + 0.01 + 0.03 * hit, z);
      }
    } else if (inst === 'bass') {
      const bar = Math.floor(beat / 2), m = smooth(((beat / 2) % 1) * 4), a = Math.sin((bar - 1) * 7.1) * 0.06, b = Math.sin(bar * 7.1) * 0.06;
      f3.set(0.6, 0.4, 0.6); n3.set(0.6, 0, -0.8); e3.set(1, -0.6, 0);
      put('L', K.fret[0], K.fret[1] + a + (b - a) * m, K.fret[2]);
      const pl = Math.sin(beat * Math.PI * 2);
      f3.set(0.6, -0.5, 0.5); n3.set(0.8, 0, -0.5); e3.set(-1, -0.3, -0.3);
      put('R', K.pluck[0] - 0.01, K.pluck[1], K.pluck[2] + 0.035 * pl);
    } else if (inst === 'guitar') {
      const st = Math.sin(beat * Math.PI * 2), bar = Math.floor(beat / 2), m = smooth(((beat / 2) % 1) * 4), a = Math.sin((bar - 1) * 5.3) * 0.05, b = Math.sin(bar * 5.3) * 0.05;
      f3.set(0.5, -0.85, -0.1); n3.set(0, 0, -1); e3.set(-0.9, -0.3, -0.5);
      put('R', K.strum[0], K.strum[1] + 0.045 * st, K.strum[2]);
      f3.set(0.1, 0.7, 0.7); n3.set(0, 0.7, -0.7); e3.set(0.4, -1, 0);
      put('L', K.fret[0] + a + (b - a) * m, K.fret[1], K.fret[2]);
    } else if (inst === 'drums') {
      const e8 = beat * 2, i8 = Math.floor(e8), fr = e8 - i8;
      for (let i = 0; i < 2; i++) {
        const pat = i ? RIGHT : LEFT, sg = i ? -1 : 1;
        // travel from the last drum struck to the next
        let a = 0, b = 1; while (!pat[(i8 - a + 64) % 16] && a < 16) a++; while (!pat[(i8 + b) % 16] && b < 16) b++;
        const A = K[pat[(i8 - a + 64) % 16]], B = K[pat[(i8 + b) % 16]], span = a + b, q = (a + fr) / span, m = smooth(q);
        const lift = Math.sin(Math.PI * Math.min(1, q)) * Math.min(0.12, 0.05 + 0.03 * span);
        // the stick reaches 0.2 m beyond the hand
        const x = A[0] + (B[0] - A[0]) * m, y = A[1] + (B[1] - A[1]) * m, z = A[2] + (B[2] - A[2]) * m;
        const hx = x * 0.75 + sg * 0.06, hz = Math.max(0.16, z - 0.2), hy = Math.max(0.72, y + 0.08) + lift;
        f3.set(x - hx, y - hy + 0.02, z - hz); n3.set(-sg * 0.7, -0.7, 0); e3.set(sg * 0.7, -1, -0.3);
        put(i ? 'R' : 'L', hx, hy, hz);
      }
    }
  }
}

// Stand-ins that sets used before these poses existed: whoever sits at a set's `drums` or `guitar` mark plays that.
const STAND_IN = { drums: { playPiano: 'playDrums', sit: 'playDrums' }, guitar: { playAccordion: 'playGuitar', playBass: 'playGuitar' } };
export function castBand(root, marks) {
  if (!root || !marks) return;
  for (const name in STAND_IN) {
    const m = marks[name]?.p; if (!m) continue;
    root.traverse(o => {
      const f = o.userData.figure; if (!f?.asset?.shared) return;
      o.getWorldPosition(p3);
      if (Math.hypot(p3.x - m[0], p3.z - m[2]) < 0.3 && f.clip(Object.values(STAND_IN[name])[0])) { f.instead = STAND_IN[name]; f.update(0, f.state); }
    });
  }
}
