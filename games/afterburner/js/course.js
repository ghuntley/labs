// The rail each stage flies along, and the mapping from formation space
// (x right, y up, z ahead) into the world (forward is -Z).
import { ENVS } from './gfx/envs.js';
import { pathX, pathSlope, WZ } from './gfx/terrain.js';

// base altitude, swell amplitude, swell count per tile, phase
const ALT = [
  [62, 22, 3, 0.5],
  [70, 14, 4, 1.2],
  [85, 35, 3, 2.0],
  [3500, 90, 2, 0.3],
  [120, 30, 2, 1.0],
];
const TAU = Math.PI * 2;

export class Course {
  // heightAt(x, z) in world coordinates, or null for open sky.
  constructor(stage, heightAt = null) {
    this.stage = stage;
    this.env = ENVS[stage];
    this.path = this.env.path;
    this.heightAt = this.env.kind ? heightAt : null;
    this.sky = !this.env.kind;
    const [base, amp, k, ph] = ALT[stage];
    // Precompute a smooth rail that clears the floor.
    const N = 512, step = WZ / N, raw = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const s = i * step;
      let floor = 0;
      if (this.heightAt) {
        const cx = pathX(this.path, s);
        for (let o = -50; o <= 50; o += 25) floor = Math.max(floor, this.heightAt(cx + o, -s));
      }
      raw[i] = floor;
    }
    const out = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      let m = 0;
      for (let j = -14; j <= 14; j++) m = Math.max(m, raw[(i + j + N) % N]);
      out[i] = m;
    }
    this.rail = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      let acc = 0;
      for (let j = -12; j <= 12; j++) acc += out[(i + j + N) % N];
      const s = i * step;
      this.rail[i] = acc / 25 + base + amp * Math.sin((s / WZ) * TAU * k + ph) + amp * 0.35 * Math.sin((s / WZ) * TAU * (k * 2 + 1) + ph * 2);
    }
    this.N = N;
  }
  railY(s) {
    const f = (((s / WZ) % 1) + 1) % 1 * this.N, i = Math.floor(f) % this.N, a = f - Math.floor(f);
    return this.rail[i] * (1 - a) + this.rail[(i + 1) % this.N] * a;
  }
  railX(s) { return pathX(this.path, s); }
  slope(s) { return pathSlope(this.path, s); }
  // Surface height under lateral offset x at distance s.
  floor(x, s) {
    if (!this.heightAt) return this.sky ? -1e4 : 0;
    return this.heightAt(pathX(this.path, s) + x, -s);
  }
  // Formation -> world. `lift` raises the whole formation (transitions).
  toWorld(s, x, y, z, lift = 0, out = [0, 0, 0]) {
    const d = s + z;
    out[0] = pathX(this.path, d) + x;
    out[1] = this.railY(d) + y + lift;
    out[2] = -d;
    return out;
  }
}
