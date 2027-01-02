// Stand-in `skin`, `eye`, `hair` and `cloth` families built on the character shading models.
import * as THREE from '../../three.gpu.js';
import { float, vec2, vec3, vec4, mix, max, min, abs, dot, sin, cos, floor, fract, smoothstep, step, texture, uniform, attribute, normalWorldGeometry, positionGeometry, modelWorldMatrix } from '../../tsl.js';
import { lit } from '../material.js';
import { rgb } from '../../core/descriptors.js';
import { kitValueNoise, hash2, noise2, kitLuma, kitSafeNormalize as nrm } from '../tsl-kit.js';
import { kitSkinDetail, kitEye, kitEyeVertex, fitEye, kitUvFrame } from '../character.js';
import { TUNE } from '../tuning.js';

const C = n => n.toConst();
const num = (v, d) => typeof v === 'number' ? v : v === true ? d || 1 : v === false ? 0 : d;
const tex = t => (t?.isTexture ? t : null);
const strip = (p, ...drop) => { const o = { ...p }; for (const k of ['sss', 'translucency', 'thickness', 'wrap', 'side', 'sheen', ...drop]) delete o[k]; return o; };
const states = (p, names) => Object.fromEntries(names.map(n => [n, uniform(num(p[n], 0))]));

// Shared cast states on skin and cloth.
function weather(s, U) {
  if (U.dirt) s.albedo = mix(vec3(s.albedo), vec3(0.16, 0.12, 0.09), U.dirt.mul(smoothstep(0.3, 0.8, kitValueNoise(positionGeometry.mul(30))).mul(0.8)));
  if (U.frost) { const f = C(U.frost.mul(smoothstep(0.35, 0.75, kitValueNoise(positionGeometry.mul(60))))); s.albedo = mix(vec3(s.albedo), vec3(0.75, 0.82, 0.9), f); s.rough = mix(float(s.rough), float(0.6), f); }
  if (U.flash) s.emissive = vec3(s.emissive).add(vec3(U.flashColor).mul(U.flash).mul(2));
}

// params: map normalMap roughnessMap aoMap ormMap color roughness
//   sss (0..2 or { color, wrap }) scatterMap (r scatter, g transmission, b cavity) detail detailMap detailM transmit
export function skin(p, e) {
  const sss = typeof p.sss === 'object' && p.sss ? p.sss : { wrap: num(p.sss, 1) };
  const amount = typeof p.sss === 'object' && p.sss ? (sss.amount ?? (sss.wrap != null ? sss.wrap * 2 : 1)) : sss.wrap;
  const U = { ...states(p, ['wet', 'sweat', 'dirt', 'frost', 'pallor', 'flush', 'flash']), flashColor: uniform(new THREE.Color(1, 1, 1)), scatter: uniform(amount) };
  if (p.flashColor) U.flashColor.value.setRGB(...rgb(p.flashColor));
  const smap = tex(p.scatterMap) || tex(p.sssMap), mapped = tex(p.roughnessMap) || tex(p.ormMap);
  const q = e.q.level, detail = num(p.detail ?? p.pores, q >= 2 ? 1 : 0);
  return lit(e, { ...strip(p, 'ormMap', 'metalnessMap', 'clearcoat'), ...(tex(p.ormMap) ? { roughnessMap: p.roughnessMap || p.ormMap, aoMap: p.aoMap || p.ormMap } : {}), color: p.color ?? (p.map ? [1, 1, 1] : [0.62, 0.42, 0.33]), roughness: mapped ? (p.roughness ?? 1) * TUNE.skinRoughScale : p.roughness ?? 0.5, metalness: 0, specularIntensity: 1, ...(p.side !== undefined ? { side: p.side } : {}) }, {
    key: 'skin-fb', model: 'skin', character: true, uniforms: U,
    surface(s) {
      let a = vec3(s.albedo);
      a = mix(a, vec3(kitLuma(a)).mul(vec3(1.05, 1, 1.02)), U.pallor.mul(0.6));
      a = a.mul(mix(vec3(1), vec3(1.12, 0.82, 0.8), U.flush));
      s.albedo = a;
      let r = float(s.rough), sc = float(U.scatter), tr = float(num(p.transmit, 1)).mul(min(U.scatter, 1));
      if (smap) { const t = C(texture(smap, s.uv)); sc = sc.mul(t.r); tr = tr.mul(t.g); s.specular = t.b; }
      // brows and stubble are painted rougher than skin: scatter and shine less there
      const hairness = C(mapped ? smoothstep(0.62, 0.8, r) : float(0));
      if (detail > 0 && s.builder.hasGeometryAttribute('uv')) {
        const d = kitSkinDetail(s, float(detail).mul(hairness.oneMinus()), p.detailM || TUNE.poreTileM, tex(p.detailMap));
        s.N = d.N; r = r.add(d.rough.mul(0.12)); s.specular = float(s.specular).mul(mix(float(0.6), float(1), d.cavity));
      }
      const wet = C(max(U.wet, U.sweat.mul(0.7)));
      s.rough = mix(r, float(0.18), wet.mul(0.8)); s.albedo = vec3(s.albedo).mul(wet.mul(0.15).oneMinus());
      s.scatter = sc.mul(hairness.mul(0.7).oneMinus()); s.transmit = tr; s.specular = float(s.specular).mul(p.specularIntensity ?? 1);
      if (sss.color) s.sssColor = vec3(...rgb(sss.color));
      if (p.curvature) s.curvature = p.curvature;
      weather(s, U);
    },
  });
}

const IRIS = { brown: [0.16, 0.08, 0.035], dark: [0.07, 0.035, 0.02], hazel: [0.2, 0.14, 0.05], amber: [0.35, 0.18, 0.04], green: [0.1, 0.16, 0.07], blue: [0.08, 0.16, 0.28], grey: [0.16, 0.18, 0.2] };
// params: map (front projection, iris centred) irisColor irisRadius (uv) pupil lids [inner, outer, top, bottom] mirror lidShadow
export function eye(p, e) {
  const map = tex(p.map);
  const U = { pupil: uniform(num(p.pupil, 0.36)), lids: uniform(new THREE.Vector4(...(p.lids || [-0.8, 0.85, 0.3, -0.42]))), shut: uniform(0) };
  const ic = vec3(...(IRIS[p.irisColor] || rgb(p.irisColor, IRIS.brown))), lidK = num(p.lidShadow, 1);
  return lit(e, { color: map ? p.color ?? [1, 1, 1] : [1, 1, 1], roughness: 0.04, metalness: 0 }, {
    key: 'eye-fb', model: 'eye', character: true, rim: 0, uniforms: U,
    prepare: g => { fitEye(g); },
    vertex(v) { const fit = fitEye(v.builder.geometry); if (fit && !v.shadow) kitEyeVertex(v, fit); },
    surface(s) {
      if (!s.builder.hasGeometryAttribute('uv')) { s.albedo = vec3(0.6, 0.56, 0.53); return; }
      const fit = fitEye(s.builder.geometry), irisR = p.irisRadius ?? (fit ? fit.perRad * 0.42 : 0.25);
      const E = kitEye(s, { irisRadius: irisR, pupil: U.pupil, depth: p.depth ?? 0.5, fit });
      let a;
      if (map) a = texture(map, E.uv).rgb.mul(s.albedo);
      else {
        const q = C(E.uv.sub(0.5).div(irisR)), r = C(q.length()), ang = C(q.y.atan(q.x));
        const fib = noise2(vec2(ang.mul(14), r.mul(3))).mul(0.6).add(noise2(vec2(ang.mul(40), r.mul(6))).mul(0.4));
        const iris = mix(vec3(0.005), ic.mul(fib.mul(1.4).add(0.3)), smoothstep(0.33, 0.4, r));
        a = mix(iris, mix(vec3(0.62, 0.57, 0.53), vec3(0.5, 0.3, 0.27), smoothstep(1.3, 2, r).mul(0.5)), smoothstep(0.95, 1.05, r));
      }
      s.albedo = a.mul(E.limbus.mul(0.5).oneMinus()).mul(mix(float(0.85), float(1.1), E.iris));
      s.eye = E; s.N = s.Ng;
      // occlusion from the lids, in eyeball radii around the gaze axis
      const right = C(nrm(vec3(0, 1, 0).cross(E.axis).add(vec3(1e-4, 0, 0)))), upv = C(E.axis.cross(right));
      let mir = float(p.mirror ? -1 : 1);
      if (p.mirror === undefined && s.builder.hasGeometryAttribute('aux')) mir = attribute('aux', 'vec4').x.mul(2).sub(1);
      const x = C(dot(s.Ng, right).mul(mir)), y = C(dot(s.Ng, upv)), top = C(mix(U.lids.z, U.lids.w, U.shut));
      const o = smoothstep(top.sub(0.4), top.add(0.08), y).oneMinus().mul(0.8).add(0.2)
        .mul(smoothstep(U.lids.w.sub(0.1), U.lids.w.add(0.18), y).mul(0.35).add(0.65))
        .mul(smoothstep(U.lids.x.sub(0.05), U.lids.x.add(0.4), x).mul(smoothstep(U.lids.y.sub(0.4), U.lids.y.add(0.05), x).oneMinus()).mul(0.5).add(0.5));
      s.occlusion = mix(float(1), o, lidK);
    },
  });
}

const HAIR = { black: '#1c1917', espresso: '#2a1f19', darkbrown: '#3a2a20', brown: '#55392a', chestnut: '#6e4630', auburn: '#7a3a22', ginger: '#a85a2e', copper: '#9a4a2a', strawberry: '#b88058', darkblonde: '#8a6c4a', blonde: '#b89a6c', ash: '#a89c88', platinum: '#d8ccb0', grey: '#8e8c88', silver: '#b4b4b2', white: '#d6d4ce', red: '#a02818', gold: '#c8a040', blue: '#2a4a9a', pink: '#c05a8a', green: '#3a7a5a', violet: '#5a3a8a' };
export const hairColor = (c, d = [0.05, 0.03, 0.02]) => rgb(HAIR[c] || c, d);

// Colour and response shared by hair cards and strands. `along` 0 root .. 1 tip, `id` 0..1 per strand.
export function hairLook(p) {
  const base = hairColor(p.color ?? p.hex, p.map && p.color == null && p.hex == null ? [1, 1, 1] : [0.05, 0.03, 0.02]);
  const U = { ...states(p, ['wet', 'dirt', 'frost', 'flash']), flashColor: uniform(new THREE.Color(1, 1, 1)), color: uniform(new THREE.Color().setRGB(...base)), grey: uniform(num(p.grey, 0)) };
  const root = p.root != null ? vec3(...hairColor(p.root)) : null, tip = p.tip != null ? vec3(...hairColor(p.tip)) : null, streak = p.streak != null ? vec3(...hairColor(p.streak?.color ?? p.streak)) : null;
  const shine = num(p.shine, 1);
  return {
    U, base,
    apply(s, along, id, shade = float(1)) {
      let c = vec3(U.color);
      if (root) c = mix(root, c, smoothstep(0, 0.4, along));
      if (tip) c = mix(c, tip, smoothstep(0.5, 1, along));
      if (streak) c = mix(c, streak, step(0.75, fract(id.mul(7.13))));
      c = mix(c, vec3(0.45, 0.44, 0.42), step(fract(id.mul(13.7)), U.grey.mul(0.999)));
      c = c.mul(fract(id.mul(31.7)).mul(0.4).add(0.8)).mul(shade);
      s.albedo = c.mul(U.wet.mul(0.4).oneMinus());
      s.rough = mix(float(p.roughness != null && p.roughness < 0.7 ? p.roughness : 0.36), float(0.22), U.wet);
      s.specular = float(shine); s.shift = fract(id.mul(57.3)).sub(0.5).mul(0.06).add(0.035);
      s.occlusion = mix(float(0.35), float(1), smoothstep(0, 0.6, along));
      weather(s, U);
    },
  };
}

// params: color grey root tip streak shine map flow ('v' | '-v' | 'u' | '-u': direction from root to tip in uv)
export function hair(p, e) {
  const H = hairLook(p), map = tex(p.map), flow = p.flow || 'v';
  return lit(e, { map, color: [1, 1, 1], roughness: 0.4, metalness: 0, side: THREE.DoubleSide, vertexColors: !!p.vertexColors }, {
    key: 'hair-fb', model: 'hair', character: true, uniforms: H.U, dither: !!map, castShadow: true,
    surface(s) {
      // cards are lit with the normal of the hair mass on both sides
      s.N = s.Ng = C(normalWorldGeometry);
      let along = float(0.6), id = float(0.5);
      if (s.builder.hasGeometryAttribute('uv')) {
        const fr = kitUvFrame(s.P, s.Ng, s.uv), u = flow.endsWith('u');
        s.strand = nrm(u ? fr.T : fr.B).mul(flow[0] === '-' ? -1 : 1);
        along = C(u ? s.uv.x : s.uv.y); if (flow[0] === '-') along = C(along.oneMinus());
        id = C(hash2(vec2(floor((u ? s.uv.y : s.uv.x).mul(400)), 3)));
      }
      if (s.builder.hasGeometryAttribute('tangent')) s.strand = nrm(modelWorldMatrix.mul(vec4(attribute('tangent', 'vec4').xyz, 0)).xyz);
      const shade = C(vec3(s.albedo));
      H.apply(s, along, id, map ? shade.mul(1.4) : shade);
      if (map) s.alpha = float(s.alpha).mul(1.25).saturate();
    },
  });
}

// fabric -> [class, roughness, sheen, metalness, weave size m]
const FABRIC = [[/silk|satin|brocade|chiffon/, ['silk', 0.35, 0.5, 0, 0.004]], [/velvet|suede/, ['velvet', 0.95, 1, 0, 0.006]], [/leather/, ['leather', 0.5, 0, 0, 0.02]], [/patent|nylon|ripstop|puffer|synth|mesh/, ['synth', 0.5, 0.3, 0, 0.006]],
  [/fur|shearling/, ['fur', 0.9, 0.8, 0, 0.02]], [/mail|plate|steel|iron|gold|brass|bronze|chrome|metal/, ['metal', 0.35, 0, 1, 0.05]], [/plastic|rubber|composite|horn|wood|paint|hard|glass|visor/, ['hard', 0.45, 0, 0, 0.02]],
  [/knit|rib|wool|tweed|felt/, ['knit', 0.95, 0.65, 0, 0.012]], [/denim|twill|suiting/, ['twill', 0.8, 0.3, 0, 0.006]]];
export function cloth(p, e) {
  const [cls, rough, sheen, metal, size] = (FABRIC.find(([r]) => r.test(p.fabric || '')) || [0, ['cloth', 0.85, 0.4, 0, 0.006]])[1];
  const c = rgb(p.color ?? p.tint ?? p.hex, p.map ? [1, 1, 1] : [0.5, 0.5, 0.5]), sh = num(p.sheen, sheen);
  const U = { ...states(p, ['wet', 'dirt', 'frost', 'flash', 'wear']), flashColor: uniform(new THREE.Color(1, 1, 1)) };
  const soft = !['metal', 'hard', 'leather'].includes(cls), q = e.q.level;
  return lit(e, { ...strip(p), color: c, roughness: p.roughness ?? rough, metalness: p.metalness ?? metal, ...(p.side !== undefined ? { side: p.side } : {}) }, {
    key: 'cloth-fb', character: p.character ?? true, uniforms: U,
    surface(s) {
      let a = vec3(s.albedo), r = float(s.rough);
      if (s.builder.hasGeometryAttribute('mask')) { const m = C(attribute('mask', 'vec4')); s.ao = float(s.ao).mul(m.a); a = mix(a, a.mul(1.3).add(0.03), m.r.mul(U.wear.add(0.3)).saturate()); a = mix(a, vec3(0.16, 0.12, 0.09), m.g.mul(0.6)); }
      const hasUv = s.builder.hasGeometryAttribute('uv');
      if (q >= 2 && soft && !p.normalMap) {
        // weave at real-world scale, fading out before it aliases
        let st, T, B, foot;
        if (hasUv) { const fr = kitUvFrame(s.P, s.Ng, s.uv); st = s.uv.mul(fr.scale.div(size).round().max(1)); T = nrm(fr.T); B = nrm(fr.B); foot = fr.footprint; }
        else { const g = positionGeometry; st = vec2(g.x.add(g.z.mul(0.7)), g.y).div(size); T = nrm(s.Ng.cross(vec3(0, 1, 0.01))); B = s.Ng.cross(T); foot = s.P.dFdx().length(); }
        const per = cls === 'knit' ? 2 : 4, w = C(st.mul(Math.PI * 2 * per)), fade = C(smoothstep(size / per / 6, size / per / 3, foot).oneMinus());
        const h = cls === 'knit' ? vec2(sin(w.x).mul(0.6), sin(w.y.add(abs(sin(w.x.mul(0.5))).mul(3))).mul(0.5)) : cls === 'twill' ? vec2(sin(w.x.add(w.y)), cos(w.x.add(w.y))).mul(0.35) : vec2(sin(w.x).mul(cos(w.y.mul(0.5))), sin(w.y).mul(cos(w.x.mul(0.5)))).mul(0.35);
        const hh = C(h.mul(fade));
        s.N = nrm(s.N.add(T.mul(hh.x)).add(B.mul(hh.y))); a = a.mul(hh.x.add(hh.y).mul(0.15).add(1));
        if (cls === 'silk') { s.anisotropy = 0.7; s.tangent = T; }
      }
      if (soft && sh > 0) { s.sheen = mix(a, vec3(1), cls === 'velvet' ? 0.15 : 0.4).mul(sh); s.sheenRough = cls === 'velvet' ? 0.35 : 0.5; s.specular = 0.5; }
      if (cls === 'velvet') a = a.mul(0.7);
      if (cls === 'leather') { s.wrap = 0.1; }
      s.albedo = a.mul(U.wet.mul(soft ? 0.45 : 0.1).oneMinus()); s.rough = mix(r, float(soft ? 0.5 : 0.2), U.wet);
      weather(s, U);
    },
  });
}
