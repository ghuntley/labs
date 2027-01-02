// Effect materials for games porting custom GLSL: sky gradients, glows, scrolling energy, force fields,
// holograms, dissolve, water, and curved-world bending.
import * as THREE from '../three.gpu.js';
import { float, vec2, vec3, vec4, mix, max, abs, dot, sin, fract, floor, smoothstep, step, texture, uniform } from '../tsl.js';
import { kitShader } from './material.js';
import { rgb } from '../core/descriptors.js';
import { kitHash, noise2, kitFresnel, kitCurveWorld } from './tsl-kit.js';
import { FALLBACKS } from './fallback/families.js';

const C = n => n.toConst(), col = (c, d) => uniform(new THREE.Color().setRGB(...rgb(c, d)));
const fbm2 = (p, n = 4) => { let s = float(0), a = 0.5, q = p; for (let i = 0; i < n; i++) { s = s.add(noise2(q).mul(a)); q = q.mul(2.03).add(vec2(17.1, 9.7)); a *= 0.5; } return s.div(1 - 0.5 ** n); };

// Gradient dome. { top, horizon, bottom, exponent, intensity, sun, sunColor, sunSize, glow, stars, clouds, cloudColor }
export function sky(engine, p = {}) {
  const U = { top: col(p.top ?? p.zenith, [0.12, 0.25, 0.6]), horizon: col(p.horizon, [0.7, 0.78, 0.9]), bottom: col(p.bottom ?? p.ground, [0.15, 0.13, 0.12]), intensity: uniform(p.intensity ?? 1),
    sunColor: col(p.sunColor, [1, 0.9, 0.75]), stars: uniform(p.stars ?? 0), clouds: uniform(p.clouds ?? 0), cloudColor: col(p.cloudColor, [0.9, 0.9, 0.92]) };
  const dir = p.sun && p.sun !== true ? uniform(new THREE.Vector3(...(p.sun.toArray ? p.sun.toArray() : p.sun)).normalize()) : null; if (dir) U.sun = dir;
  const size = p.sunSize ?? 0.02, glow = p.glow ?? 1;
  return kitShader(engine, {
    key: 'fx-sky', uniforms: U, fog: false, side: THREE.BackSide, depthWrite: false,
    fragment(f, k) {
      const d = C(f.P.sub(k.kitCameraPos()).normalize()), y = d.y;
      const c = mix(mix(vec3(U.horizon), vec3(U.top), max(y, 0).pow(p.exponent ?? 0.5)), vec3(U.bottom), smoothstep(0, 0.15, y.negate())).toVar();
      if (p.stars) { const q = C(d.mul(200)), h = C(kitHash(floor(q))); c.addAssign(vec3(step(0.985, h).mul(smoothstep(0, 0.4, fract(q).sub(0.5).length()).oneMinus()).mul(U.stars).mul(smoothstep(0, 0.2, y)))); }
      const cloud = float(0).toVar();
      if (p.clouds) { const q = d.xz.div(max(y, 0).add(0.15)).mul(1.5).add(k.kitWind().xz.mul(k.kitTime()).mul(0.01)); cloud.assign(smoothstep(U.clouds.oneMinus().mul(0.7).add(0.15), U.clouds.oneMinus().mul(0.7).add(0.4), fbm2(q)).mul(smoothstep(0, 0.2, y))); }
      if (p.sun !== false) {
        const mu = C(max(dot(d, dir || k.kitSunDir()), 0)), ang = mu.min(1).acos();
        c.addAssign(vec3(U.sunColor).mul(mu.pow(8).mul(0.15).add(mu.pow(64).mul(0.5)).mul(glow).add(smoothstep(size * 0.9, size * 1.1, ang).oneMinus().mul(20).mul(cloud.oneMinus()))));
      }
      if (p.clouds) c.assign(mix(c, vec3(U.cloudColor), cloud.mul(0.9)));
      return vec4(c.mul(U.intensity), 1);
    },
  });
}

// Additive glow. { color, intensity, mode: 'radial'|'rim'|'core', falloff, pulse, pulseRate, map, soft, sprite }
export function glow(engine, p = {}) {
  const U = { color: col(p.color, [1, 0.8, 0.5]), intensity: uniform(p.intensity ?? 2), opacity: uniform(p.opacity ?? 1), pulse: uniform(p.pulse ?? 0) };
  const mode = p.mode || 'radial', fall = p.falloff ?? 2, rate = p.pulseRate ?? 1, soft = p.soft ?? 0;
  return kitShader(engine, {
    key: 'fx-glow', uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, sprite: !!p.sprite, scene: soft > 0,
    fragment(f, k) {
      let a;
      if (mode === 'rim') a = kitFresnel(f.N, f.V, fall);
      else if (mode === 'core') a = abs(dot(f.N, f.V)).pow(fall);
      else a = f.uv.sub(0.5).length().mul(2).oneMinus().saturate().pow(fall);
      let c = vec3(U.color);
      if (p.map) { const t = texture(p.map, f.uv); c = c.mul(t.rgb); a = mode === 'radial' ? t.a : a.mul(t.a); }
      if (soft > 0) a = a.mul(k.kitSceneDepth(f.screen).sub(k.kitViewDepth(f.P)).div(soft).saturate());
      const beat = sin(k.kitTime().mul(rate * 6.2832)).mul(0.5).add(0.5).mul(U.pulse).mul(engine.comfort.flash ?? 1);
      return vec4(c.mul(U.intensity).mul(beat.oneMinus()), a.mul(U.opacity));
    },
  });
}

// Scrolling energy. { color, color2, intensity, speed: [u,v], scale, contrast, opacity, additive, rim, map, style: 'flow'|'bands'|'plasma' }
export function energy(engine, p = {}) {
  const sp = p.speed ?? [0, -0.6];
  const U = { color: col(p.color, [0.1, 0.4, 1]), color2: col(p.color2, [0.7, 0.95, 1]), intensity: uniform(p.intensity ?? 3), opacity: uniform(p.opacity ?? 1), speed: uniform(new THREE.Vector2(...(typeof sp === 'number' ? [0, sp] : sp))) };
  const sc = p.scale ?? 4, style = p.style || 'flow', add = p.additive !== false, con = p.contrast ?? 1.5;
  return kitShader(engine, {
    key: 'fx-energy', uniforms: U, transparent: add || (p.opacity ?? 1) < 1, depthWrite: !add, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide,
    fragment(f, k) {
      const t = k.kitTime(), base = p.world ? f.P.xy.add(f.P.z.mul(0.7)) : f.uv, q = C(base.mul(sc).add(U.speed.mul(t).mul(sc)));
      let n;
      if (p.map) n = texture(p.map, base.add(U.speed.mul(t))).r.mul(texture(p.map, base.mul(1.7).add(U.speed.mul(t).mul(0.6))).r).mul(1.6);
      else if (style === 'bands') n = smoothstep(0.6, 1, sin(q.y.mul(6.2832).add(noise2(q).mul(2))).mul(0.5).add(0.5));
      else if (style === 'plasma') n = sin(q.x.add(sin(q.y.add(t)))).add(sin(q.y.mul(1.3).sub(t))).add(sin(q.length().sub(t.mul(2)))).div(6).add(0.5);
      else { const w = vec2(fbm2(q, 3), fbm2(q.add(5.2), 3)); n = fbm2(q.add(w.mul(1.5)), 3).sub(0.5).mul(2.2).add(0.5); }
      n = C(max(n, 0).pow(con).saturate());
      let a = add ? n : float(1);
      if (p.rim) a = a.add(kitFresnel(f.N, f.V, 2).mul(p.rim));
      if (p.edges) a = a.mul(smoothstep(0, p.edges, f.uv.y)).mul(smoothstep(0, p.edges, f.uv.y.oneMinus()));
      return vec4(mix(vec3(U.color), vec3(U.color2), n).mul(U.intensity), float(a).mul(U.opacity).saturate());
    },
  });
}

export const forcefield = (engine, p) => FALLBACKS.shield(p || {}, engine);
export const hologram = (engine, p) => FALLBACKS.hologram(p || {}, engine);
export const dissolve = (engine, p) => FALLBACKS.dissolve(p || {}, engine);
export const water = (engine, p) => FALLBACKS.water(p || {}, engine);

// Bends every kit material down away from `origin` (default: the camera). Lighting and shadows stay flat.
// curveWorld(engine, null) turns it off. Returns { radius, origin } uniform nodes.
export function curveWorld(engine, o = {}) {
  const E = engine.impl?._owner; if (!E) return null;
  if (o === null || o === false) { E.curve = null; E.curveFollow = null; }
  else {
    const radius = uniform(o.radius ?? 500), origin = uniform(new THREE.Vector3().fromArray(o.origin?.toArray ? o.origin.toArray() : o.origin || [0, 0, 0]));
    const axis = o.axis ? vec3(...o.axis).normalize() : null;
    E.curve = P => kitCurveWorld(P, { origin, radius, axis }); E.curveFollow = o.origin ? null : origin; E.curveU = { radius, origin };
  }
  E.curveId = (E.curveId || 0) + 1;
  E.engine.scene.traverse(n => { for (const m of [].concat(n.material || [])) m._kit?.reflow?.(m); });
  E.lighting.bump();
  return E.curve ? E.curveU : null;
}

export const EFFECTS = { sky: (p, e) => sky(e, p), glow: (p, e) => glow(e, p), energy: (p, e) => energy(e, p) };
