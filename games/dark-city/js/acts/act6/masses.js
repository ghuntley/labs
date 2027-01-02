// The great shapes of the exteriors (tests/dark-city/act6/masses.py), lit as a matte painter would light them:
// one key, a few washes placed by hand, warmth rising from the streets and haze that each shape takes in its own measure.
// Everything in one place is drawn at once.
import * as THREE from '../../vendor/three.js';
import { OUT, U, v3 } from './kit.js';
import { pieces, map } from './models.js';

const MAXL = 8;
// kind of surface for each slot: 0 masonry, 1 render, 2 metal, 3 glass, 4 light
const KIND = { wall: 0, trim: 1, pale: 1, stone: 1, roof: 2, iron: 2, steel: 2, wood: 1, dark: 3, glow: 4 };

// Haze shared by the masses and the sky behind them, so that far shapes melt into it.
export const HAZE = `uniform vec3 uHzA, uHzB, uHzG; uniform vec4 uHz;
  vec3 hazeAt(vec3 d){ float h = d.y; return mix(uHzA, uHzB, smoothstep(-0.1, 0.6, h)) + uHzG * exp(-abs(h - uHz.w) * 5.0); }`;

export function haze({ low, high, glow = [0, 0, 0], density = 0.01, start = 0, max = 1, glowY = 0 }) {
  return { uHzA: U(v3(low)), uHzB: U(v3(high)), uHzG: U(v3(glow)), uHz: U(new THREE.Vector4(density, start, max, glowY)) };
}

// o: { haze, key: { dir, color }, amb, gnd, low: { color, y0, y1 }, lamps: [{ at, color, range, wrap }], slots, gain, glowK, sheen, rooms }
export async function masses(P, o) {
  const D = P.D, name = 'mass6' + P.id;
  D.massKit ||= Promise.all([pieces('masses', D.lo), map(D, 'grime', { srgb: false, repeat: true, max: 512 })]);
  const [K, tex] = await D.massKit;
  const lamps = (o.lamps || []).slice(0, MAXL), nl = Math.max(1, lamps.length);
  const u = {
    ...o.haze, tG: U(tex), uOff: U(v3(P.w([0, 0, 0]))), uGain: U(o.gain ?? 1), uGlow: U(o.glow ?? 1), uSheen: U(new THREE.Vector2(...(o.sheen || [0.5, 0]))),
    uKeyD: U(v3(o.key?.dir || [0, 1, 0]).normalize()), uKeyC: U(v3(o.key?.color || [0, 0, 0])), uAmb: U(v3(o.amb || [0.02, 0.02, 0.02])), uGnd: U(v3(o.gnd || [0.01, 0.01, 0.01])),
    uLowC: U(v3(o.low?.color || [0, 0, 0])), uLowY: U(new THREE.Vector2(o.low?.y0 ?? 0, o.low?.y1 ?? 30)),
    uLP: U(Array.from({ length: nl }, (_, i) => (lamps[i] ? new THREE.Vector4(...lamps[i].at, lamps[i].range) : new THREE.Vector4(0, 0, 0, 1)))),
    uLC: U(Array.from({ length: nl }, (_, i) => (lamps[i] ? new THREE.Vector4(...lamps[i].color, lamps[i].wrap ?? 0.2) : new THREE.Vector4()))),
  };
  D.custom(name, {
    uniforms: u,
    vertexShader: `attribute vec4 aux; varying vec3 vW, vN, vC; varying vec4 vA;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = mat3(modelMatrix) * normal; vC = color; vA = aux; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${HAZE}
      uniform sampler2D tG; uniform vec3 uOff, uKeyD, uKeyC, uAmb, uGnd, uLowC; uniform vec2 uLowY, uSheen; uniform float uGain, uGlow; uniform vec4 uLP[${nl}], uLC[${nl}];
      varying vec3 vW, vN, vC; varying vec4 vA;
      void main(){
        vec3 p = vW - uOff, n = normalize(vN), V = vW - cameraPosition; float dist = length(V); V /= dist;
        float kind = vA.x, ao = vA.y;
        vec3 col;
        if (kind > 3.5) {
          col = vC * uGlow * (0.75 + 0.5 * texture2D(tG, p.xy * 0.21 + p.z * 0.1).r);
          ${o.rooms ? `// rooms behind the glass: lamplight pooling unevenly, curtains at the sides
          vec2 w = vec2(p.x + p.z, p.y); float pool = texture2D(tG, w * vec2(0.09, 0.07)).r;
          col *= (0.25 + 1.6 * smoothstep(0.3, 0.65, pool)) * (0.7 + 0.3 * sin(w.x * 9.0 + pool * 20.0));` : ''}
        } else {
          // laid on from the side the face looks toward
          vec3 an = abs(n); vec2 q; vec3 T, B;
          if (an.y > 0.7) { q = p.xz; T = vec3(1.0, 0.0, 0.0); B = vec3(0.0, 0.0, 1.0); }
          else { T = normalize(vec3(n.z, 0.0, -n.x)); B = vec3(0.0, 1.0, 0.0); q = vec2(dot(p, T), p.y); }
          vec3 g = texture2D(tG, q / 9.0).rgb;
          float tone = 0.55 + 0.95 * g.r;
          ${D.min ? '' : `vec3 g2 = texture2D(tG, q / 31.0 + 0.37).rgb; tone *= 0.78 + 0.48 * g2.r;
          if (kind < 0.5 && an.y < 0.7) {
            // courses of stone, fading with distance
            vec2 c = q / vec2(2.4, 1.2); c.x += 0.5 * mod(floor(c.y), 2.0);
            vec2 f = abs(fract(c) - 0.5); float e = dist * 0.0015;
            float j = max(smoothstep(0.47 - e, 0.5, f.x) * 0.6, smoothstep(0.45 - e, 0.5, f.y));
            tone *= 1.0 - j * 0.16 * (1.0 - smoothstep(0.04, 0.12, e));
          }
          if (kind < 2.5) n = normalize(n + (T * (g.g - 0.5) + B * (g.b - 0.5)) * (kind < 1.5 ? 1.2 : 0.6));`}
          vec3 alb = vC * (kind > 2.5 ? 1.0 : tone);
          vec3 L = mix(uGnd, uAmb, n.y * 0.5 + 0.5) * ao + uKeyC * max(dot(n, uKeyD), 0.0) * mix(0.4, 1.0, ao);
          L += uLowC * (1.0 - smoothstep(uLowY.x, uLowY.y, p.y)) * (0.75 - 0.5 * n.y) * ao;
          for (int i = 0; i < ${nl}; i++) {
            vec3 d = uLP[i].xyz - p; float l = length(d); float f = clamp(1.0 - l / uLP[i].w, 0.0, 1.0);
            if (f > 0.0) L += uLC[i].rgb * f * f * clamp((dot(n, d / max(l, 1e-3)) + uLC[i].w) / (1.0 + uLC[i].w), 0.0, 1.0) * mix(0.3, 1.0, ao);
          }
          col = alb * L * vA.w;
          if (kind > 1.5) { // a sheen of the sky on metal and glass
            float fr = pow(1.0 - max(dot(n, -V), 0.0), 4.0);
            col += hazeAt(reflect(V, n)) * (kind > 2.5 ? 0.25 + fr * 0.6 : fr * uSheen.x + uSheen.y) * ao * min(vA.w, 1.0);
          }
        }
        float hz = min(1.0 - exp(-uHz.x * vA.z * max(dist - uHz.y, 0.0)), uHz.z);
        gl_FragColor = vec4(mix(col, hazeAt(V), hz) * uGain, 1.0); ${OUT} }`,
  });
  const g = P.geo();
  const fin = c => (c == null ? null : `${name}#${c.toString(16).padStart(6, '0')}`);
  const M = {
    g, u, lamps,
    // Stands a piece. t: yaw or { ry, rx, rz, s }. e: { k (light taken), fog, slots, glow }
    put(piece, x, y, z, t = 0, e = {}) { g.at(x, y, z, t, () => M.stamp(K, piece, e)); return M; },
    stamp(kit, piece, e = {}) {
      const slots = { ...o.slots, ...e.slots }, k = e.k ?? 1, fog = e.fog ?? 1;
      for (const n of kit.B.names) {
        const [pc, slot] = n.split('/'); if (pc !== piece) continue;
        const c = slots[slot] ?? slots['*']; if (c == null) continue;
        const kind = KIND[slot] ?? 1, a = kit.B.arrays(n), { pos, nor, ao, idx } = a;
        g.m(fin(c)); g._begin();
        const s0 = g.b.k, aux = g.aux = [kind, 1, fog, kind === 4 ? 1 : k], gk = kind === 4 ? (e.glow ?? o.glowK ?? 1) : 1;
        for (let i = 0; i < a.n; i++) { const j = i * 3; aux[1] = ao ? ao[i] : 1; g.v(pos[j], pos[j + 1], pos[j + 2], nor[j], nor[j + 1], nor[j + 2], 0, 0, undefined, 0.01, 0, 0, gk); }
        for (let i = 0; i < idx.length; i += 3) g.t(s0 + idx[i], s0 + idx[i + 1], s0 + idx[i + 2]);
      }
      g.aux = null; return M;
    },
    // Draws plain shapes with the Geo: draw('iron', 0x202020, g => g.box(...), e)
    draw(slot, c, fn, e = {}) { g.m(fin(c)); g.aux = [KIND[slot] ?? 1, e.ao ?? 1, e.fog ?? 1, e.k ?? 1]; g.tone = KIND[slot] === 4 ? (e.glow ?? o.glowK ?? 1) : 1; fn(g); g.tone = 1; g.aux = null; return M; },
    // Moves or dims lamp i.
    lamp(i, at, k = 1) { const l = lamps[i]; if (!l) return; if (at) u.uLP.value[i].set(at[0], at[1], at[2], l.range); u.uLC.value[i].set(l.color[0] * k, l.color[1] * k, l.color[2] * k, l.wrap ?? 0.2); },
    out(e = {}) { return P.out(g, { shadow: false, ...e }); },
  };
  return M;
}

// The sky that goes with a haze.
export function sky(P, hz, o = {}) {
  const D = P.D;
  const m = D.shader({
    side: THREE.BackSide, depthWrite: false, uniforms: { ...hz, tN: U(D.air.noise), uClock: D.clock, uGain: U(o.gain ?? 1), uCloud: U(v3(o.cloud || [0, 0, 0])), uCloudK: U(0) },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `${HAZE} uniform sampler2D tN; uniform float uClock, uGain, uCloudK; uniform vec3 uCloud; varying vec3 vD;
      void main(){ vec3 d = normalize(vD); float h = max(d.y, 0.0); vec2 q = d.xz / (h + 0.2);
        float n = texture2D(tN, q * 0.1 + uClock * 0.004).r;
        vec3 c = hazeAt(d) * mix(1.0, 0.75 + 0.5 * n, smoothstep(0.0, 0.4, h));
        if (uCloudK > 0.0) { // cloud hanging in slow curtains
          vec2 s = vec2(atan(d.x, -d.z) * 0.9, d.y * 0.35 - uClock * 0.03);
          float a = texture2D(tN, s).r * 0.65 + texture2D(tN, s * 2.7 + 0.3).b * 0.35;
          c = mix(c, uCloud * (0.55 + 0.9 * a), clamp(uCloudK * smoothstep(0.75 - uCloudK * 0.6, 1.05 - uCloudK * 0.6, a + d.y * 0.8), 0.0, 1.0));
        }
        gl_FragColor = vec4(c * uGain, 1.0); ${OUT} }`,
  });
  P.mesh(new THREE.SphereGeometry(10, 16, 8), m, { always: true, order: 900 });
  return m.uniforms;
}
