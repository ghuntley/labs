// A body of water let go all at once: a sheet thrown forward that falls, runs out over the floor
// as a foaming bore and settles into a wet, rippling film.
import * as THREE from '../vendor/three.js';
import { GLSL_LIGHT } from './env.js';
import { S, vel, WATER } from './recipes.js';
import { clamp } from './util.js';

// The bore: a fan over the floor whose front is raised into a rolling lip.
const VS = /* glsl */`
uniform vec4 sP; // reach, time, height of the lip, half width at the source
uniform vec4 sD; // dir x, z, spread, seed
varying vec3 vW; varying vec3 vN; varying vec3 vQ; varying vec3 vL;
${GLSL_LIGHT}
void main() {
  float u = position.x, v = position.y;           // u -1..1 across, v 0..1 out to the front
  float an = u * sD.z;
  float wob = sin(u * 5.0 + sD.w) * 0.08 + sin(u * 13.0 + sD.w * 2.0) * 0.04 + sin(u * 29.0 + sP.y) * 0.015;
  float R = sP.x * (1.0 + wob - 0.35 * u * u);
  vec2 f = sD.xy, s = vec2(-f.y, f.x);
  vec2 d = f * cos(an) + s * sin(an);
  float r = v * R;
  vec2 p = s * u * sP.w + d * r;
  float lx = (v - 0.93) * 14.0, lip = exp(-lx * lx);
  float h = sP.z * (lip + 0.25 * (1.0 - v)) * (1.0 - u * u * 0.6) + 0.015;
  h += sP.z * 0.15 * sin(r * 9.0 - sP.y * 14.0 + u * 7.0) * v;
  vec3 w = (modelMatrix * vec4(p.x, h, p.y, 1.0)).xyz;
  float slope = (v - 0.93) * 14.0 * 2.0 * lip * sP.z * 14.0 / max(R, 0.5);
  vN = normalize(vec3(d.x * slope, 1.0, d.y * slope));
  vW = w; vQ = vec3(u, v, r);
  vec3 ld; vL = fxAmb * 1.3 + fxBounce(w) + min(fxSunCol + fxLocal(w + vec3(0.0, 0.3, 0.0), ld), vec3(3.0)) * 0.8;
  vec4 mvPosition = viewMatrix * vec4(w, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  /*FOG*/
}`;
const FS = /* glsl */`
uniform vec4 sP, sD; uniform vec2 sK; uniform vec3 sC; // sK: foam, opacity
uniform sampler2D fxDetail, fxWater;
varying vec3 vW; varying vec3 vN; varying vec3 vQ; varying vec3 vL;
void main() {
  float u = vQ.x, v = vQ.y, r = vQ.z, t = sP.y;
  vec2 q = vec2(u * 3.0 + sD.w, r * 0.8 - t * 1.1);
  float n = texture2D(fxNoise, vec2(u * 1.3, r * 0.3 - t * 0.5) + sD.w).r, n2 = texture2D(fxNoise, q * 0.7 + n).g;
  vec3 a = texture2D(fxDetail, q + (n - 0.5) * 0.6).rgb, b = texture2D(fxDetail, q * vec2(2.3, 1.9) + vec2(0.3, -t * 0.4)).rgb;
  vec2 wv = texture2D(fxWater, vW.xz * 0.6 + t * 0.05).rg - 0.5;
  vec3 N = normalize(vN + vec3(wv.x, 0.0, wv.y) * 1.5);
  vec3 V = normalize(cameraPosition - vW);
  float fr = 0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
  float edge = smoothstep(1.0, 0.88, v + (n - 0.5) * 0.2 + (n2 - 0.5) * 0.06) * smoothstep(1.0, 0.7, abs(u) + (n - 0.5) * 0.4);
  float front = smoothstep(0.55, 0.95, v);
  float amt = sK.x * (0.2 + front * 0.8 + (1.0 - v) * 0.3);
  float foam = smoothstep(0.75 - amt * 0.6, 1.15 - amt * 0.6, n * 0.45 + n2 * 0.3 + a.g * 0.2 + b.b * 0.25 + b.g * 0.15) * min(1.0, amt * 2.0);
  vec3 body = sC * vL * (0.2 + a.r * 0.3) + vL * fr * 0.8;
  vec3 col = mix(body, vL * 1.4, foam);
  float al = clamp(mix(0.3 + fr * 0.5, 0.8, foam) * edge * sK.y, 0.0, 1.0);
  gl_FragColor = vec4(col * al, al);
  /*OUT*/
}`;

let fan = null;
function fanGeometry() {
  if (fan) return fan;
  const P = [], I = [], nu = 32, nv = 24;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push((i / nu) * 2 - 1, 1 - (1 - j / nv) ** 1.6, 0);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  fan = new THREE.BufferGeometry(); fan.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); fan.setIndex(I);
  return fan;
}

export class Spills {
  constructor(fx) { this.fx = fx; this.list = []; }

  // pos on the floor at the source; dir of travel; width of the source; reach in metres; height it falls from.
  add(pos, dir, { width = 2, reach = 4, height = 1, c = null, spread = 1.1 } = {}) {
    const fx = this.fx, { K, rand: R } = fx;
    const l = Math.hypot(dir[0], dir[2]) || 1, dx = dir[0] / l, dz = dir[2] / l, sx = -dz, sz = dx;
    const [x, y, z] = pos, col = c || [0.5, 0.75, 0.72], q = Math.sqrt(reach / 4);
    if (fx.level > 0) {
      const u = { sP: { value: new THREE.Vector4(0.2, 0, 0.3, width / 2) }, sD: { value: new THREE.Vector4(dx, dz, spread, R() * 10) }, sK: { value: new THREE.Vector2(0.8, 1) }, sC: { value: new THREE.Vector3(...col) } };
      const m = new THREE.Mesh(fanGeometry(), fx.env.material({ vs: VS, fs: FS, u, blend: 'premul', side: THREE.DoubleSide, name: 'fxSpill' }));
      m.position.set(x, y, z); m.frustumCulled = false; m.renderOrder = 6; m.userData.fx = true; m.name = 'fxSpill';
      fx.root.add(m);
      this.list.push({ m, u, t: 0, reach, life: 6, lip: 0.28 * q, x, y, z, dx, dz, width, spread, acc: 0 });
    }
    const amount = clamp(width * height, 0.5, 6);
    // the mass of water thrown out: heavy sheets, then spray
    for (let i = 0, n = K.n(26 * amount, 10); i < n; i++) {
      const o = R.s(width / 2), h = R() * height, sp = R.range(1.5, 5) * q * (0.6 + h / height * 0.6), side = o * 0.8 + R.s(0.6);
      const px = x + sx * o, pz = z + sz * o, vx = dx * sp + sx * side, vz = dz * sp + sz * side, vy = R.range(-0.5, 1.5);
      const p = K.streak(px, y + 0.1 + h, pz, vx, vy, vz, R.range(0.04, 0.1), R.range(0.06, 0.12), 1.5, WATER, R.range(0.2, 0.45));
      p.grav = 9.8; p.drag = 0.3; p.floor = y; p.t = -R() * 0.25; p.fin = 0.03; p.fout = 0.2;
    }
    for (let i = 0, n = K.n(90 * amount, 20); i < n; i++) {
      const o = R.s(width / 2), sp = R.range(1, 6.5) * q, side = o + R.s(1.5);
      const p = K.drop(x + sx * o, y + R() * height, z + sz * o, dx * sp + sx * side, R.range(0, 3.5), dz * sp + sz * side, R.range(0.01, 0.035), 1.6, y);
      p.t = -R() * 0.3; p.aspect = 0.035;
    }
    for (let i = 0, n = K.n(12 * amount, 4); i < n; i++) { // aerated white water
      const o = R.s(width / 2), sp = R.range(1.5, 4) * q;
      const p = K.puff(x + sx * o, y + 0.2 + R() * height * 0.6, z + sz * o, R.range(0.5, 1.0) * q, R.range(0.7, 1.3), [0.85, 0.9, 0.92], 0.55, 2.2);
      vel(p, dx * sp + sx * o, R.range(0.5, 2), dz * sp + sz * o); p.grav = 5; p.drag = 1.5; p.seq = i % 3 ? 2 + (i & 1) : 0; p.erode = 0.15; p.erode1 = 0.7; p.t = -R() * 0.2;
    }
    for (let i = 0, n = K.n(4 * amount, 2); i < n; i++) {
      const o = R.range(0.5, reach * 0.6), p = K.puff(x + dx * o + sx * R.s(width), y + 0.4, z + dz * o + sz * R.s(width), 1.2 * q, R.range(2.5, 4), [0.8, 0.86, 0.88], 0.14, 2);
      p.shape = S.MIST; vel(p, dx * 0.8, 0.3, dz * 0.8); p.t = -0.2 - R() * 0.3; p.fin = 0.3;
    }
  }

  update(dt) {
    const { K, rand: R } = this.fx;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const s = this.list[i]; s.t += dt;
      if (s.t > s.life) { this.free(s); this.list.splice(i, 1); continue; }
      const e = 1 - Math.exp(-s.t * 2.2), reach = 0.2 + s.reach * e;
      s.u.sP.value.set(reach, s.t, s.lip * Math.exp(-s.t * 1.8), s.width / 2);
      s.u.sK.value.set(0.05 + 0.95 * Math.exp(-s.t * 1.0), Math.min(1, s.t * 8) * clamp((s.life - s.t) / 3, 0, 1));
      // spray kicked up along the front
      s.acc += dt * 160 * Math.exp(-s.t * 2.5) * this.fx.pk;
      while (s.acc >= 1) {
        s.acc--;
        const u = R.s(0.9), an = u * s.spread, r = reach * (1 - 0.35 * u * u), fx = s.dx * Math.cos(an) - s.dz * Math.sin(an), fz = s.dz * Math.cos(an) + s.dx * Math.sin(an);
        const sp = s.reach * 2.2 * (1 - e);
        K.drop(s.x - s.dz * u * s.width / 2 + fx * r, s.y + 0.05, s.z + s.dx * u * s.width / 2 + fz * r, fx * sp, R.range(0.8, 2.2), fz * sp, R.range(0.01, 0.025), 0.8, s.y);
      }
    }
  }
  free(s) { s.m.removeFromParent(); this.fx.env.mats.delete(s.m.material); s.m.material.dispose(); }
  clear() { this.list.forEach(s => this.free(s)); this.list.length = 0; }
}
