// Working stand-ins for the families other modules own, used until their gpu/ versions register.
import * as THREE from '../../three.gpu.js';
import { If, Discard, frontFacing, positionWorld, float, vec2, vec3, vec4, mix, max, abs, dot, sin, fract, floor, smoothstep, step, texture, uniform, attribute, positionGeometry, select } from '../../tsl.js';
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

// The fx families below take the same params and defaults as runtime/fx/gl/materials.js.
const rangeOf = p => new THREE.Vector2(...(p.range || [0, 2]));
const along = (x, r) => x.sub(r.x).div(max(r.y.sub(r.x), 1e-3));
const gauss = (x, k) => x.mul(x).mul(-k).exp();

function particle(p, e) {
  const c = col(p.color, [1, 1, 1]), I = uniform(p.intensity ?? 1), O = uniform(p.opacity ?? 1), soft = num(p.soft === true ? 0.5 : p.soft, 0);
  const add = !p.lit && (p.additive === false ? 0 : +(p.additive ?? 1)) > 0.5;
  return kitShader(e, {
    key: 'particle-fb', uniforms: { color: c, intensity: I, opacity: O }, transparent: true, depthWrite: false, side: THREE.DoubleSide, scene: soft > 0, sprite: !!p.sprite,
    blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
    fragment(f, k) {
      const t = p.map?.isTexture ? texture(p.map, f.uv) : vec4(1, 1, 1, max(f.uv.mul(2).sub(1).length().oneMinus(), 0).pow(2));
      let a = t.a.mul(O), rgbv = t.rgb.mul(c);
      if (f.builder.hasGeometryAttribute('color')) { const vc = attribute('color', 'vec4'); rgbv = rgbv.mul(vc.rgb); a = a.mul(vc.a); }
      if (soft > 0) a = a.mul(k.kitSceneDepth(f.screen).sub(k.kitViewDepth(f.P)).div(soft).saturate());
      if (p.lit) return vec4(rgbv.mul(k.kitIrradiance(f.P, f.V).add(k.kitLightSum(f.P).mul(0.5)).add(k.kitSunColor().mul(k.kitSunShadow(f.P, vec3(0))).mul(0.5)).mul(1 / Math.PI)), a);
      return vec4(rgbv.mul(I), a);
    },
  });
}

function hologram(p, e) {
  const c = col(p.color, [0.15, 0.6, 1]), I = uniform(p.intensity ?? 1.5), O = uniform(p.opacity ?? 1), reveal = uniform(p.reveal ?? 1), glitch = uniform(num(p.glitch, 0.1) * (e.comfort.motion ?? 1));
  const scanK = uniform(num(p.scanlines, 0.6)), flick = uniform(num(p.flicker, 0.3) * (e.comfort.flash ?? 1)), R = uniform(rangeOf(p));
  return kitShader(e, {
    key: 'hologram-fb', uniforms: { color: c, intensity: I, opacity: O, reveal, glitch, scanlines: scanK, flicker: flick }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    world(v, k) {
      const h = C(hash2(vec2(floor(k.kitTime().mul(14)), floor(v.position.y.mul(9)))));
      v.position = v.position.add(vec3(step(glitch.mul(0.25).oneMinus(), h).mul(fract(h.mul(91.7)).sub(0.5)).mul(0.3).mul(glitch), 0, 0));
    },
    fragment(f, k) {
      const t = k.kitTime(), hgt = C(along(f.P.y, R)), y = C(f.P.y.mul(90)), aa = C(float(1.5).sub(y.fwidth()).saturate());
      Discard(reveal.lessThan(1).and(hgt.greaterThan(reveal)));
      const fr = kitFresnel(f.N, f.V, 2), scan = mix(float(1), sin(y.sub(t.mul(6))).mul(0.45).add(0.55), scanK.mul(aa));
      const sweep = gauss(abs(fract(f.P.y.mul(0.4).sub(t.mul(0.35))).sub(0.5)), 300), fl = flick.mul(0.35).mul(hash2(vec2(floor(t.mul(20)), 1))).oneMinus();
      const edge = select(reveal.lessThan(1), reveal.sub(hgt).mul(-40).exp().mul(3), float(0));
      let e2 = vec3(fr.mul(1.3).add(0.18).mul(scan).mul(fl).add(sweep.mul(0.5)).add(edge));
      if (p.map?.isTexture) e2 = e2.mul(kitLuma(texture(p.map, f.uv).rgb).mul(1.6).add(0.2));
      return vec4(vec3(c).mul(e2).mul(I).mul(O).mul(select(frontFacing, float(1), float(0.45))), 1);
    },
  });
}

function shield(p, e) {
  const c = col(p.color, [0.2, 0.55, 1]), I = uniform(p.intensity ?? 1.5), O = uniform(p.opacity ?? 1), cells = uniform(p.cells ?? 6), rim = uniform(p.rim ?? 1), hs = uniform(p.hitScale ?? 1);
  const hits = [0, 1, 2].map(() => uniform(new THREE.Vector4(0, -1e4, 0, -100))), ks = hits.map(() => uniform(0)); let hi = 0;
  const pattern = p.pattern || 'hex';
  const m = kitShader(e, {
    key: 'shield-fb', uniforms: { color: c, intensity: I, opacity: O, cells, rim, hitScale: hs }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: p.side ?? THREE.DoubleSide,
    fragment(f, k) {
      const t = k.kitTime(), L = C(positionGeometry), ndv = C(abs(dot(f.N, f.V))), fr = C(ndv.oneMinus().saturate().pow(4).mul(rim)), edgeL = smoothstep(0, 0.25, ndv).oneMinus().mul(rim);
      const lp = C(L.mul(cells)), an = C(abs(L.add(1e-4).normalize()));
      const q = C(select(an.x.greaterThan(an.y).and(an.x.greaterThan(an.z)), lp.zy, select(an.y.greaterThan(an.z), lp.xz, lp.xy)));
      let line = float(0), ed = float(0.3), id = float(0.5);
      if (pattern === 'hex') {
        const s = vec2(1, 1.7320508), c0 = C(floor(q.div(s)).add(0.5)), c1 = C(floor(q.sub(vec2(0.5, 1)).div(s)).add(1));
        const h0 = C(q.sub(c0.mul(s))), h1 = C(q.sub(c1.mul(s))), pick = C(dot(h0, h0).lessThan(dot(h1, h1))), a = C(abs(select(pick, h0, h1)));
        ed = C(float(0.5).sub(max(dot(a, s.mul(0.5)), a.x))); id = C(hash2(select(pick, c0, c1).add(17)));
        const aa = C(ed.fwidth().add(1e-4)); line = C(smoothstep(0.015, aa.add(0.04), ed).oneMinus().mul(float(0.08).div(aa).clamp(0.3, 1)));
      } else if (pattern === 'grid') {
        const g = abs(fract(q).sub(0.5)); ed = C(float(0.5).sub(max(g.x, g.y))); id = C(hash2(floor(q)));
        line = C(smoothstep(0.015, ed.fwidth().add(0.04), ed).oneMinus());
      } else if (pattern === 'noise') { const r = C(noise2(q.mul(0.6).add(t.mul(0.15)))); line = C(r.mul(r).mul(1.5)); }
      const flow = C(kitValueNoise(L.mul(2).add(vec3(0, t.mul(-0.4), t.mul(0.15))))), sweep = gauss(abs(fract(L.y.mul(0.5).sub(t.mul(0.25))).sub(0.5)), 200);
      const tw = max(sin(t.mul(1.5).add(id.mul(40))), 0).pow(12).mul(step(0.8, id));
      const en = p.patch ? float(0) : fr.mul(0.9).add(edgeL.mul(0.6)).add(line.mul(fr.mul(1.2).add(0.06).add(sweep.mul(0.25))).mul(flow.add(0.5))).add(tw.mul(0.12).mul(line.add(0.4))).add(flow.mul(0.015));
      const hit = float(0).toVar(), fill = C(id.mul(0.75).add(0.25).mul(smoothstep(0, 0.3, ed.add(0.1))));
      hits.forEach((H, i) => {
        const age = C(t.sub(H.w));
        If(age.greaterThanEqual(0).and(age.lessThan(1.4)).and(ks[i].greaterThan(0)), () => {
          const d = C(f.P.sub(H.xyz).length().div(hs).add(id.sub(0.5).mul(0.25))), front = C(age.mul(-3).exp().oneMinus().mul(1.6)), fd = C(age.div(1.4).oneMinus());
          const ring = gauss(d.sub(front), 40), wake = smoothstep(front.sub(0.3), front.add(0.05), d).oneMinus().mul(max(d, 0).mul(-1.6).exp());
          hit.addAssign(ring.mul(line.mul(2).add(0.5).add(fill.mul(0.6))).add(wake.mul(line.mul(1.8).add(fill.mul(0.35)))).add(max(d, 0).mul(-7).exp().mul(age.mul(-7).exp()).mul(4)).mul(fd.mul(fd).mul(ks[i])));
        });
      });
      const out = vec3(c).mul(en).mul(select(frontFacing, float(1), float(0.35))).add(mix(vec3(c), vec3(1), hit.mul(0.2).sub(0.1).clamp(0, 0.6)).mul(hit));
      return vec4(out.mul(I).mul(O), 1);
    },
  });
  m.userData.kit.hit = (pos, strength = 1) => { const v = pos.isVector3 ? pos.toArray() : pos; hits[hi].value.set(v[0], v[1], v[2], e.time); ks[hi].value = strength; hi = (hi + 1) % hits.length; return m.userData.kit; };
  return m;
}

function dissolve(p, e) {
  const style = { burn: 0, digital: 1, frost: 2 }[p.style || 'burn'] ?? 0, gain = p.edge ?? 4;
  const amount = uniform(p.amount ?? 0), w = uniform(p.edgeWidth ?? 0.08), sc = uniform(p.noiseScale ?? 1), R = uniform(rangeOf(p));
  const edge = col(p.edgeColor || p.edge_color, [[1, 0.35, 0.05], [0.1, 0.8, 1], [0.4, 0.7, 1]][style]);
  const dir = p.direction ? vec3(...new THREE.Vector3(...(p.direction.toArray ? p.direction.toArray() : p.direction)).normalize().toArray()) : null;
  const field = P => {
    const q = C(P.mul(sc)); let n;
    if (style === 1) { const c = C(floor(q.mul(8))); n = kitHash(c).mul(0.5).add(kitValueNoise(c.mul(0.3)).mul(0.5)); }
    else if (style === 2) n = abs(kitValueNoise(q.mul(4)).sub(0.5)).mul(1.2).add(kitValueNoise(q.mul(9)).mul(0.4));
    else n = kitValueNoise(q.mul(3)).mul(0.6).add(kitValueNoise(q.mul(6.1)).mul(0.28)).add(kitValueNoise(q.mul(12.3)).mul(0.12)).mul(1.5).sub(0.25);
    n = n.saturate(); if (dir) n = mix(n, along(dot(P, dir), R).saturate(), 0.7);
    return n.sub(amount.mul(w.add(1)));
  };
  const prev = p.base?._kit?.hooks || {};
  const base = p.base?.isMaterial ? p.base : { color: [0.6, 0.6, 0.6], roughness: 0.7, ...p };
  const m = lit(e, base, {
    ...prev, key: 'dissolve-fb', _from: p.base?._kit, uniforms: { ...(p.base?._kit?.uniforms || {}), amount, edgeColor: edge, edgeWidth: w, noiseScale: sc },
    surface(s, k) {
      prev.surface?.(s, k);
      const n = C(field(s.P)), on = C(step(1e-5, amount));
      s.custom1 = vec4(select(amount.greaterThan(0), n, float(1)), 0, 0, 0);
      if (style === 0) s.albedo = mix(vec3(s.albedo), vec3(s.albedo).mul(mix(float(0.15), float(1), n.div(w.mul(2.5).max(1e-3)).saturate())), on);
      s.emissive = vec3(s.emissive).add(vec3(edge).mul(n.div(max(w, 1e-3)).saturate().oneMinus().pow(2)).mul(on).mul(gain));
    },
    mask: (s, k) => prev.mask ? s.custom1.x.greaterThanEqual(0).and(prev.mask(s, k)) : s.custom1.x.greaterThanEqual(0),
    shadow: () => amount.lessThanEqual(0).or(field(positionWorld).greaterThanEqual(0)),
  });
  m.side = p.side ?? THREE.DoubleSide;
  return m;
}

function distort(p, e) {
  const U = { strength: uniform((p.strength ?? 1) * (e.comfort.motion ?? 1)), scale: uniform(p.scale ?? 1), speed: uniform(p.speed ?? 1), mask: uniform(p.mask ?? 1) };
  return kitShader(e, {
    key: 'distort-fb', uniforms: U, scene: true, fog: false, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    fragment(f, k) {
      const q = C(f.P.mul(U.scale).mul(3).add(vec3(0, k.kitTime().mul(U.speed).mul(-2), 0))), n = vec2(kitValueNoise(q), kitValueNoise(q.add(17.3))).sub(0.5);
      const z = C(k.kitViewDepth(f.P)), m = C(mix(float(1), smoothstep(0.1, 0.8, abs(dot(f.N, f.V))), U.mask).mul(k.kitSceneDepth(f.screen).sub(z).div(0.2).saturate()));
      const su = C(f.screen.add(n.mul(0.03).mul(U.strength).mul(m).div(max(1, z.mul(0.3)))).clamp(0.001, 0.999));
      return vec4(k.kitSceneColor(select(k.kitSceneDepth(su).lessThan(z.sub(0.3)), f.screen, su), 0), m.mul(3).saturate());
    },
  });
}

export const FALLBACKS = { surface: (p, e) => customSurface(e, p), glass: (p, e) => glass(e, p), skin, eye, hair, cloth, creature, foliage, terrain, water, particle, hologram, shield, dissolve, distort };
