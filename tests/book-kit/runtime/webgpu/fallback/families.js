// Working stand-ins for the families other modules own, used until their gpu/ versions register.
import * as THREE from '../../three.gpu.js';
import { float, vec2, vec3, vec4, mix, max, abs, dot, sin, fract, floor, smoothstep, step, texture, uniform, attribute, positionGeometry, select } from '../../tsl.js';
import { lit, kitShader } from '../material.js';
import { rgb } from '../../core/descriptors.js';
import { kitValueNoise, kitHash, hash2, noise2, kitFresnel, kitLuma } from '../tsl-kit.js';
import { customSurface, glass } from './surface.js';

const C = n => n.toConst(), col = (c, d) => uniform(new THREE.Color().setRGB(...rgb(c, d)));
const num = (v, d) => typeof v === 'number' ? v : v === true ? d || 1 : v === false ? 0 : d;

const skin = (p, e) => lit(e, { roughness: 0.45, ...p, color: p.color ?? (p.map ? [1, 1, 1] : [0.62, 0.42, 0.33]), sss: p.sss ?? { wrap: 0.5, color: [1, 0.35, 0.2] }, specularIntensity: p.specularIntensity ?? 0.7 }, { key: 'skin-fb', character: true, backLight: true });
const eye = (p, e) => lit(e, { roughness: 0.3, ...p, clearcoat: 1, clearcoatRoughness: 0.03 }, { key: 'eye-fb', character: true, rim: 0 });
const hair = (p, e) => lit(e, { roughness: 0.4, color: p.map ? [1, 1, 1] : [0.08, 0.05, 0.03], ...p, side: THREE.DoubleSide }, {
  key: 'hair-fb', character: true, backLight: true, dither: !!p.map,
  surface(s) { s.wrap = 0.4; s.specular = 0.8; },
});
const cloth = (p, e) => { const c = rgb(p.color ?? p.tint, [0.5, 0.5, 0.5]); return lit(e, { roughness: 0.85, ...p, color: c, sheen: num(p.sheen, 0.6), sheenRoughness: 0.5, sheenColor: p.sheenColor ?? c.map(x => Math.min(1, x * 1.5 + 0.1)) }, { key: 'cloth-fb', character: p.character ?? true }); };
const creature = (p, e) => lit(e, { roughness: 0.55, ...p, sss: typeof p.sss === 'object' ? p.sss : { wrap: p.sss ?? 0.25, color: [1, 0.5, 0.35] } }, { key: 'creature-fb', character: true });

function foliage(p, e) {
  const wind = uniform(num(p.wind, 1)), tr = num(p.translucency, 0.6);
  return lit(e, { roughness: 0.6, ...p, color: p.tint ?? p.color ?? (p.map ? [1, 1, 1] : [0.12, 0.2, 0.05]), side: THREE.DoubleSide, alphaTest: p.alphaTest ?? (p.map ? 0.5 : 0), translucency: tr, thickness: 0.3, transColor: p.transColor }, {
    key: 'foliage-fb', backLight: true, uniforms: { wind },
    world(v, k) {
      const h = max(positionGeometry.y, 0), t = k.kitTime(), ph = dot(v.position.xz, vec2(0.37, 0.61));
      const sway = sin(t.mul(1.3).add(ph)).mul(0.6).add(sin(t.mul(3.1).add(ph.mul(2.3))).mul(0.25));
      v.position = v.position.add(k.kitWind().mul(sway.add(0.5).mul(h.mul(h).mul(0.004).min(0.3)).mul(wind)));
    },
    surface(s, k) { const sn = max(k.kitSnow(), float(num(p.snow, 0))).mul(smoothstep(0.3, 0.8, s.N.y)); s.albedo = mix(s.albedo, vec3(0.8), sn); },
  });
}

function terrain(p, e) {
  if (p.map) return customSurface(e, { ...p, uv: p.uv || 'tile' });
  const grass = rgb(p.color, [0.11, 0.14, 0.05]), rock = rgb(p.rock, [0.25, 0.23, 0.2]), dirt = rgb(p.dirt, [0.2, 0.15, 0.1]);
  return lit(e, { roughness: 0.9, vertexColors: !!p.vertexColors, bake: p.bake }, {
    key: 'terrain-fb',
    surface(s, k) {
      const q = s.P.xz, n = C(noise2(q.mul(0.15)).mul(0.6).add(noise2(q.mul(1.7)).mul(0.3)).add(noise2(q.mul(9)).mul(0.1)));
      const slope = smoothstep(0.72, 0.88, s.Ng.y.add(n.sub(0.5).mul(0.2)));
      let a = mix(vec3(...rock), mix(vec3(...dirt), vec3(...grass), smoothstep(0.35, 0.55, n)), slope).mul(n.mul(0.6).add(0.7));
      if (p.vertexColors) a = a.mul(s.albedo);
      const wet = k.kitWet(); a = a.mul(mix(float(1), float(0.6), wet));
      s.albedo = mix(a, vec3(0.82, 0.84, 0.88), k.kitSnow().mul(slope)); s.rough = mix(float(0.9), float(0.35), wet);
    },
  });
}

function water(p, e) {
  const deep = col(p.scatter ?? p.color, [0.02, 0.07, 0.08]), wave = uniform(p.waveM ?? p.wave ?? 0.05), clarity = uniform(p.clarityM ?? 3);
  const absorb = vec3(...rgb(p.absorb, [0.45, 0.12, 0.08]));
  return lit(e, { color: [0, 0, 0], roughness: p.roughness ?? 0.06, ior: 1.33, transparent: true, depthWrite: false }, {
    key: 'water-fb', scene: true, castShadow: false, uniforms: { color: deep, wave, clarity },
    surface(s, k) {
      const t = k.kitTime(), q = s.P.xz;
      const h = x => noise2(x.mul(1.3).add(vec2(t.mul(0.4), t.mul(0.25)))).add(noise2(x.mul(3.1).sub(vec2(t.mul(0.5), t.mul(-0.3)))).mul(0.5)).add(noise2(x.mul(8).add(t.mul(0.7))).mul(0.2));
      const e0 = 0.05, h0 = C(h(q)), g = vec2(h(q.add(vec2(e0, 0))).sub(h0), h(q.add(vec2(0, e0))).sub(h0)).div(e0).mul(wave);
      s.N = s.Ng.add(vec3(g.x.negate(), 0, g.y.negate())).normalize(); s.albedo = vec3(deep);
    },
    output(s, o, k) {
      const st = k.kitScreenUv(), z = C(k.kitViewDepth(s.P)), d0 = C(max(k.kitSceneDepth(st).sub(z), 0));
      const st2 = C(st.add(s.N.xz.mul(0.04).mul(d0.min(1)))), z2 = k.kitSceneDepth(st2), use = z2.greaterThan(z);
      const bg = k.kitSceneColor(select(use, st2, st), 0), thick = C(select(use, z2.sub(z), d0));
      const T = C(absorb.mul(thick).mul(float(3).div(max(clarity, 0.05))).negate().exp());
      const F = C(k.kitF_Schlick(vec3(0.02), max(dot(s.N, s.V), 0)).x);
      const foam = smoothstep(0.0, 0.25, d0.add(noise2(s.P.xz.mul(6).add(k.kitTime())).mul(0.15))).oneMinus().mul(num(p.foam, 0.5));
      o.color = mix(vec3(o.color).add(bg.mul(T).mul(F.oneMinus())), k.kitIrradiance(s.P, s.Ng).add(k.kitSunColor().mul(0.5)).mul(0.25), foam);
      o.alpha = smoothstep(0, 0.03, d0);
    },
  });
}

function particle(p, e) {
  const c = col(p.color, [1, 1, 1]), I = uniform(p.intensity ?? 1), O = uniform(p.opacity ?? 1), soft = p.soft === false ? 0 : num(p.soft, 0.5);
  return kitShader(e, {
    key: 'particle-fb', uniforms: { color: c, intensity: I, opacity: O }, transparent: true, depthWrite: false, side: THREE.DoubleSide, scene: soft > 0, sprite: !!p.sprite,
    blending: p.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    fragment(f, k) {
      const t = p.map ? texture(p.map, f.uv) : vec4(1, 1, 1, smoothstep(0.0, 0.5, f.uv.sub(0.5).length()).oneMinus().pow(1.5));
      let a = t.a.mul(O), rgbv = t.rgb.mul(c);
      if (f.builder.hasGeometryAttribute('color')) { const vc = attribute('color', 'vec4'); rgbv = rgbv.mul(vc.rgb); a = a.mul(vc.a); }
      if (soft > 0) a = a.mul(k.kitSceneDepth(f.screen).sub(k.kitViewDepth(f.P)).div(soft).saturate());
      if (p.lit) rgbv = rgbv.mul(k.kitIrradiance(f.P, f.V).add(k.kitLightSum(f.P).mul(0.5)).add(k.kitSunColor().mul(k.kitSunShadow(f.P, vec3(0))).mul(0.5)).mul(1 / Math.PI));
      return vec4(rgbv.mul(I), a);
    },
  });
}

function hologram(p, e) {
  const c = col(p.color, [0.2, 0.7, 1]), I = uniform(p.intensity ?? 2), O = uniform(p.opacity ?? 0.8), reveal = uniform(p.reveal ?? 1), glitch = uniform(num(p.glitch, 0.2));
  return kitShader(e, {
    key: 'hologram-fb', uniforms: { color: c, intensity: I, opacity: O, reveal, glitch }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    world(v, k) { const t = floor(k.kitTime().mul(12)), band = floor(v.position.y.mul(14)); const g = step(0.93, hash2(vec2(band, t))).mul(glitch); v.position = v.position.add(vec3(g.mul(0.08), 0, 0)); },
    fragment(f, k) {
      const t = k.kitTime(), fr = kitFresnel(f.N, f.V, 2.5);
      const scan = p.scanlines === false ? float(1) : sin(f.P.y.mul(220).sub(t.mul(4))).mul(0.25).add(0.75), sweep = smoothstep(0.9, 1, fract(f.P.y.mul(0.5).sub(t.mul(0.4))));
      const fl = hash2(vec2(floor(t.mul(20)), 3)).mul(0.25 * num(p.flicker, 0.5) * (e.comfort.flash ?? 1)).oneMinus();
      let a = fr.mul(0.9).add(0.18).add(sweep.mul(0.5)).mul(scan).mul(fl);
      if (p.map) a = a.mul(kitLuma(texture(p.map, f.uv).rgb).add(0.3));
      return vec4(vec3(c).mul(I), a.mul(O).mul(reveal).saturate());
    },
  });
}

function shield(p, e) {
  const c = col(p.color, [0.25, 0.55, 1]), I = uniform(p.intensity ?? 2.5), O = uniform(p.opacity ?? 1), hit = uniform(new THREE.Vector4(0, -1e4, 0, -100)), hitK = uniform(0);
  const cells = p.cells ?? 8, pattern = p.pattern || 'hex';
  const m = kitShader(e, {
    key: 'shield-fb', uniforms: { color: c, intensity: I, opacity: O }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, scene: true,
    fragment(f, k) {
      const t = k.kitTime(), fr = kitFresnel(f.N, f.V, p.rim ?? 3);
      let pat = float(0);
      const q = f.uv.mul(vec2(cells * 2, cells));
      if (pattern === 'hex') {
        const r = vec2(1, 1.732), h = r.mul(0.5), a = C(q.sub(r.mul(floor(q.div(r)))).sub(h)), b = C(q.sub(h).sub(r.mul(floor(q.sub(h).div(r)))).sub(h));
        const g = C(abs(select(dot(a, a).lessThan(dot(b, b)), a, b)));
        pat = smoothstep(0.42, 0.5, max(dot(g, vec2(0.5, 0.866)), g.x));
      } else if (pattern === 'grid') { const g = abs(fract(q).sub(0.5)); pat = smoothstep(0.44, 0.5, max(g.x, g.y)); }
      else if (pattern === 'noise') pat = smoothstep(0.45, 0.8, kitValueNoise(f.P.mul(3).add(vec3(0, t, 0))));
      const age = C(t.sub(hit.w)), d = C(f.P.sub(hit.xyz).length());
      const ring = C(smoothstep(0, 0.35, abs(d.sub(age.mul(4)))).oneMinus().add(smoothstep(0, 1.2, d).oneMinus().mul(0.8)).mul(age.mul(-2.5).exp()).mul(hitK).mul(step(0, age)));
      const edge = k.kitSceneDepth(f.screen).sub(k.kitViewDepth(f.P)).div(0.4).saturate().oneMinus();
      const flow = kitValueNoise(f.P.mul(1.5).add(vec3(0, t.mul(-0.6), 0)));
      const a = fr.mul(0.8).add(float(pat).mul(fr.mul(0.8).add(0.08).add(ring))).add(edge.mul(0.8)).add(ring.mul(0.5)).add(0.03).mul(flow.mul(0.6).add(0.7));
      return vec4(vec3(c).mul(I), a.mul(O).saturate());
    },
  });
  m.userData.kit.hit = (pos, strength = 1) => { const v = pos.isVector3 ? pos.toArray() : pos; hit.value.set(v[0], v[1], v[2], e.time); hitK.value = strength; };
  return m;
}

function dissolve(p, e) {
  const amount = uniform(p.amount ?? 0), edge = col(p.edgeColor, [1, 0.45, 0.1]), w = p.edgeWidth ?? 0.06, sc = p.noiseScale ?? 4;
  const field = P => p.style === 'digital' ? kitHash(floor(P.mul(sc * 4))) : kitValueNoise(P.mul(sc)).mul(0.65).add(kitValueNoise(P.mul(sc * 3.1)).mul(0.35));
  const base = p.base?.isMaterial ? p.base : { side: THREE.DoubleSide, ...p };
  return lit(e, base, {
    key: 'dissolve-fb', uniforms: { amount, edgeColor: edge },
    surface(s) {
      const n = C(field(positionGeometry).mul(0.8).add(0.1).sub(amount.mul(1.2).sub(0.1)));
      s.custom0 = vec4(n, 0, 0, 0);
      s.emissive = vec3(s.emissive).add(vec3(edge).mul(smoothstep(0, w, n).oneMinus()).mul(step(0.001, amount)).mul(8));
    },
    mask: s => s.custom0.x.greaterThan(0),
    shadow: () => field(positionGeometry).mul(0.8).add(0.1).greaterThan(amount.mul(1.2).sub(0.1)),
  });
}

export const FALLBACKS = { surface: (p, e) => customSurface(e, p), glass: (p, e) => glass(e, p), skin, eye, hair, cloth, creature, foliage, terrain, water, particle, hologram, shield, forcefield: shield, dissolve };
