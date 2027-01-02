// Steam and cloud. Each puff is a small volume traced ahead of time and lit from six sides
// (tests/dark-city/act6/air.py), so that lamps in the set model it as they model solid things.
import * as THREE from '../../vendor/three.js';
import { T } from './tuning.js';
import { shader, sprites, U, v3 } from './kit.js';

const MAXL = 6;
const KINDS = { cloud: [0, 4], steam: [4, 2], wisp: [6, 2], any: [0, 6], soft: [3, 3] };

export class Vapour {
  // o: amb (light from all round), sky { dir, color } (a broad light from one side), fog, fogCol, near, floor
  constructor(P, o = {}) { Object.assign(this, { P, o, a: [], b: [], c: [], d: [], e: [], n: 0, lamps: [] }); }
  get k() { return [0.3, 0.55, 1, 1.3, 1.6][this.P.D.lv]; }

  // A lamp that lights the vapour. Returns a handle whose `k` scales it.
  lamp(pos, color, range = 6) { const l = { pos, color, range, k: 1 }; if (this.lamps.length < MAXL) this.lamps.push(l); return l; }

  // A column leaving `at` along `vel` (metres over its life), growing from r0 to r1.
  plume(at, vel, { n = 16, r0 = 0.2, r1 = 1.2, life = 4, color = [1, 1, 1], alpha = 0.5, spread = 0.3, kind = 'steam', curl = 0.15, stretch = 1 } = {}) {
    const r = this.P.r; n = Math.max(5, Math.round(n * this.k));
    for (let i = 0; i < n; i++) {
      const j = () => (r() - 0.5) * 2 * spread;
      this.add(at, [vel[0] + j(), vel[1] * r.range(0.85, 1.15), vel[2] + j()], r0, r1 * r.range(0.75, 1.3), (i + r() * 0.6) / n, life, color, alpha * (this.k < 1 ? 1.35 : 1), kind, curl, stretch);
    }
    return this;
  }
  // A bank hanging about, drifting slowly.
  bank(at, size, r, { n = 8, color = [1, 1, 1], alpha = 0.4, drift = [T.cloudDriftMps, 0, 0], life = 16, kind = 'cloud', stretch = 1 } = {}) {
    const q = this.P.r; n = Math.max(2, Math.round(n * this.k));
    for (let i = 0; i < n; i++) {
      const p = [0, 1, 2].map(j => at[j] + (q() - 0.5) * size[j] - drift[j] * life / 2), s = r * q.range(0.7, 1.3);
      this.add(p, drift.map(v => v * life), s, s * 1.15, (i + q()) / n, life, color, alpha, kind, 0.03, stretch, 1);
    }
    return this;
  }
  // One puff hanging at `at`, fully formed at time `when` of the reel.
  hold(at, r, when, { color = [1, 1, 1], alpha = 0.6, drift = [T.cloudDriftMps, 0, 0], life = 20, kind = 'cloud', stretch = 1 } = {}) {
    const l = 0.45, ph = (((l - when / life) % 1) + 1) % 1;
    this.add(at.map((v, j) => v - drift[j] * life * l), drift.map(v => v * life), r, r, ph, life, color, alpha, kind, 0, stretch, 1);
    return this;
  }
  add(p, v, r0, r1, ph, life, c, a, kind, curl, stretch, bank = 0) {
    const r = this.P.r, [k0, kn] = KINDS[kind];
    this.a.push(...p, r0); this.b.push(...v, r1); this.c.push(...c, a); this.d.push(ph, life, r() * 10, (r() - 0.5) * (bank ? 0.15 : 0.6));
    this.e.push(k0 + Math.floor(r() * kn), curl, stretch, bank); this.n++;
  }

  build() {
    const P = this.P, D = P.D, o = this.o;
    const u = {
      uClock: D.clock, tP: U(D.air.puffs), tN: U(D.air.noise), uGain: U(1), uNear: U(o.near ?? 0.6),
      uAmb: U(v3(o.amb || [0.05, 0.05, 0.05])), uSkyD: U(v3(o.sky?.dir || [0, 1, 0]).normalize()), uSkyC: U(v3(o.sky?.color || [0, 0, 0])),
      uLP: U(Array.from({ length: MAXL }, () => new THREE.Vector4(0, 0, 0, 1))), uLC: U(Array.from({ length: MAXL }, () => new THREE.Vector3())),
      uFogK: U(o.fog ?? 0), uFogC: U(v3(o.fogCol || [0, 0, 0])), uFloor: U(o.floor ?? -1e4),
    };
    const sync = () => this.lamps.forEach((l, i) => { u.uLP.value[i].set(l.pos[0], l.pos[1], l.pos[2], l.range); u.uLC.value[i].set(l.color[0] * l.k, l.color[1] * l.k, l.color[2] * l.k); });
    const out = { uGain: u.uGain, uAmb: u.uAmb, sync }; sync();
    if (!this.n || !T.on.vapour) return out;
    const nl = Math.max(1, this.lamps.length);
    const m = shader(D, {
      transparent: true, depthWrite: false, uniforms: u,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `uniform float uClock, uNear, uGain, uFogK; uniform vec3 uAmb, uSkyD, uSkyC, uFogC; uniform vec4 uLP[${MAXL}]; uniform vec3 uLC[${MAXL}];
        attribute vec4 pa, pb, pc, pd, pe;
        varying vec4 vQ; varying vec4 vC; varying vec3 vR, vU, vF, vL, vD, vA; varying vec3 vW;
        vec3 cR, cU, cF, cL, cD, cA; vec3 ax, ay, az;
        void take(vec3 l, vec3 c){
          vec3 q = vec3(dot(l, ax), dot(l, ay), dot(l, az)); vec3 w = q * q;
          if (q.x > 0.0) cR += c * w.x; else cL += c * w.x;
          if (q.y > 0.0) cU += c * w.y; else cD += c * w.y;
          // light from behind glows through the thin edges
          if (q.z > 0.0) cF += c * w.z; else { cA += c * w.z * 0.12; cR += c * w.z * 0.1; cL += c * w.z * 0.1; cU += c * w.z * 0.1; cD += c * w.z * 0.1; }
        }
        void main(){
          float l = fract(pd.x + uClock / pd.y); float e = 1.0 - (1.0 - l) * (1.0 - l);
          float bank = pe.w;
          vec3 p = pa.xyz + pb.xyz * mix(mix(l, e, 0.6), l, bank);
          float cu = pe.y * pb.w * l * 4.0;
          p += vec3(sin(l * 7.0 + pd.z * 3.0), 0.0, cos(l * 5.3 + pd.z * 5.0)) * cu;
          float r = mix(pa.w, pb.w, sqrt(l));
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float an = pd.z + l * pd.w * 5.0; float cs = cos(an), sn = sin(an);
          vec2 q = mat2(cs, sn, -sn, cs) * position.xy;
          vec2 ext = vec2(pe.z, 1.0);
          mv.xy += q * r * ext;
          // the puff's own axes in the world
          mat3 vm = mat3(viewMatrix); mat3 inv = mat3(vm[0].x, vm[1].x, vm[2].x, vm[0].y, vm[1].y, vm[2].y, vm[0].z, vm[1].z, vm[2].z);
          ax = inv * vec3(cs, sn, 0.0); ay = inv * vec3(-sn, cs, 0.0); az = inv * vec3(0.0, 0.0, 1.0);
          cR = cU = cF = cL = cD = vec3(0.0); cA = uAmb;
          take(uSkyD, uSkyC);
          for (int i = 0; i < ${nl}; i++) {
            vec3 d = uLP[i].xyz - p; float dist = length(d); float f = clamp(1.0 - dist / uLP[i].w, 0.0, 1.0);
            if (f > 0.0) take(d / max(dist, 1e-3), uLC[i] * f * f);
          }
          float fade = smoothstep(0.0, mix(0.12, 0.25, bank), l) * (1.0 - smoothstep(mix(0.45, 0.7, bank), 1.0, l)) * smoothstep(r * uNear * 0.4, r * uNear * 1.8, -mv.z);
          float fog = 1.0 - exp(-uFogK * max(-mv.z, 0.0)); float keep = 1.0 - fog;
          vR = cR * pc.rgb * keep; vU = cU * pc.rgb * keep; vF = cF * pc.rgb * keep; vL = cL * pc.rgb * keep; vD = cD * pc.rgb * keep;
          vA = cA * pc.rgb * keep + uFogC * fog;
          vC = vec4(pc.a * fade * uGain, l, pd.z, bank);
          vec2 cell = vec2(mod(pe.x, 4.0), floor(pe.x / 4.0));
          vQ = vec4(position.xy * 0.5 + 0.5, cell);
          vW = vec3(p.y + q.y * r, r, 0.0);
          gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D tP, tN; uniform float uFloor;
        varying vec4 vQ; varying vec4 vC; varying vec3 vR, vU, vF, vL, vD, vA; varying vec3 vW;
        void main(){
          vec2 q = vQ.xy;
          ${D.min ? '' : `vec2 n = texture2D(tN, q * 0.6 + vC.z + vec2(0.0, -vC.y * 0.3)).rg - 0.5; q += n * 0.03 * (0.3 + vC.y);`}
          q = clamp(q, 0.01, 0.99);
          vec2 uv = vec2((vQ.z + q.x) * 0.25, 1.0 - (vQ.w + 1.0 - q.y) * 0.25);
          vec3 A = texture2D(tP, uv).rgb, B = texture2D(tP, uv - vec2(0.0, 0.5)).rgb;
          // thinning as it ages, from the edges inward
          float er = vC.y * mix(0.55, 0.2, vC.w);
          float a = clamp((B.b - er) / (1.0 - er), 0.0, 1.0) * vC.x;
          a *= smoothstep(0.0, vW.y * 0.6, vW.x - uFloor);
          if (a < 0.003) discard;
          vec3 c = vA + A.r * vR + A.g * vU + A.b * vF + B.r * vL + B.g * vD;
          gl_FragColor = vec4(c, a); OUT; gl_FragColor.rgb *= a; }`,
    });
    P.mesh(sprites(this.n, { pa: [4, this.a], pb: [4, this.b], pc: [4, this.c], pd: [4, this.d], pe: [4, this.e] }), m, { always: true, order: this.o.order ?? 5 });
    return out;
  }
}
