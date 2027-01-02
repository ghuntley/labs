// Materials for props. Every lit material goes through engine.set.attach; extra light terms
// (scattering, translucency, rim) are layered onto whatever lighting model attach leaves behind.
import * as THREE from '../gfx/three.js';
import * as Assets from '../gfx/assets.js';
import { Fn, Loop, If, Break, float, vec2, vec3, vec4, texture, uv, uniform, normalMap, normalView, positionView, positionViewDirection,
  normalViewGeometry, diffuseColor, diffuseContribution, mix, max, min, dot, normalize, cross, length, abs, select, dFdx, dFdy, output,
  pmremTexture, cameraWorldMatrix, luminance, mrt } from '../vendor/three.tsl.js';

// Transparent extras must not overwrite the normals and velocities that ambient occlusion and TAA read.
let keep = null;
export function overlay(m) {
  if (!keep) {
    keep = mrt({}); delete keep.blendModes.output;
    const b = new (mrt({}).getBlendMode('output').constructor)(THREE.CustomBlending);
    b.blendSrc = b.blendSrcAlpha = THREE.ZeroFactor; b.blendDst = b.blendDstAlpha = THREE.OneFactor;
    keep.getBlendMode = n => (n === 'output' ? mrt({}).getBlendMode('output') : b);
    for (const n of ['normal', 'velocity', 'diffuse', 'diffuseColor', 'albedo', 'metalrough', 'metalness', 'roughness', 'emissive', 'specular', 'orm', 'depth', 'position', 'gbuffer']) keep.blendModes[n] = b;
  }
  m.mrtNode = keep; return m;
}
// Learn the renderer's own target names the first time an overlay is drawn.
export function learnTargets(o) {
  o.onBeforeRender = r => { const t = r.getMRT?.(); if (t && keep) for (const n in t.outputNodes) if (n !== 'output') keep.blendModes[n] = keep.blendModes.normal; };
  return o;
}

export const C3 = (c, k = 1) => { const q = new THREE.Color(c); return vec3(q.r * k, q.g * k, q.b * k); };

// Per-instance values read from the drawn object, so that one graph serves every copy of a prop.
const shared = new Map();
export function inst(name, type = 'float', def = 0) {
  const key = name + type;
  if (!shared.has(key)) {
    const init = type === 'float' ? def : type === 'vec4' ? new THREE.Vector4() : new THREE.Vector3();
    shared.set(key, uniform(init).onObjectUpdate(({ object }, self) => {
      const v = object.userData.u?.[name];
      if (type === 'float') return v ?? def;
      if (v) self.value.copy(v); return self.value;
    }));
  }
  return shared.get(key);
}

export const nmap = (t, st, k = 1) => normalMap(texture(t, st).rgb, vec2(k, -k));

// Parallax occlusion mapping over a height channel.
export function parallax(tex, ch, depth, steps, st0 = uv(), far = 12) {
  return Fn(() => {
    const st = st0.toVar(), q0 = dFdx(positionView), q1 = dFdy(positionView), s0 = dFdx(st).toVar(), s1 = dFdy(st).toVar();
    const N = normalViewGeometry, p1 = cross(q1, N), p0 = cross(N, q0);
    const det = dot(q0, p1).toVar(), sg = select(det.lessThan(0), float(-1), float(1));
    const T = p1.mul(s0.x).add(p0.mul(s1.x)).mul(sg).toVar(), B = p1.mul(s0.y).add(p0.mul(s1.y)).mul(sg).toVar();
    const g = vec2(length(T), length(B)).div(max(abs(det), 1e-12));
    const V = positionViewDirection, vz = max(dot(V, N), 0.2);
    const fade = float(1).sub(length(positionView).smoothstep(far * 0.5, far));
    const shift = vec2(dot(V, normalize(T)), dot(V, normalize(B))).mul(g).mul(depth).div(vz).negate().mul(fade).toVar();
    const H = c => float(1).sub(texture(tex, c).grad(s0, s1)[ch]);
    const out = vec2(st).toVar();
    If(fade.greaterThan(0.01), () => {
      const dz = float(1 / steps), duv = shift.mul(dz).toVar(), cur = st.toVar(), z = float(0).toVar(), h = H(cur).toVar();
      Loop(steps, () => { If(z.greaterThanEqual(h), () => { Break(); }); cur.addAssign(duv); z.addAssign(dz); h.assign(H(cur)); });
      const prev = cur.sub(duv), a = h.sub(z), b = H(prev).sub(z.sub(dz));
      out.assign(select(z.greaterThan(0), mix(cur, prev, a.div(min(a.sub(b), -1e-5)).clamp(0, 1)), cur));
    });
    return out;
  })().toVar();
}

// Extra light terms layered over the standard model.
//   sss: { color: vec3 node, wrap, back, power }   light bleeding round the terminator and through thin parts
//   trans: vec3 node                                light passing through a thin sheet (cloth, paper)
//   rim: vec3 node                                  soft edge light scaled by the incoming light
function extend(model, X0, mat) {
  if (!model || model.__prop) return model;
  model.__prop = true;
  // evaluate the inputs once, ahead of the light loop
  const X = { ...X0, sss: X0.sss && { ...X0.sss } }, start = model.start.bind(model), hoisted = [];
  const lift = (o, k, t) => { if (o[k]?.isNode) { const v = (t === 3 ? vec3(o[k]) : float(o[k])).toVar(); hoisted.push(v); o[k] = v; } };
  if (X.sss) { lift(X.sss, 'color', 3); lift(X.sss, 'back', 1); }
  lift(X, 'trans', 3); lift(X, 'rim', 3);
  model.start = b => { for (const v of hoisted) v.toStack?.(); start(b); };
  const direct = model.direct.bind(model), indirect = model.indirect.bind(model);
  model.direct = (d, b) => {
    direct(d, b);
    const { lightDirection: L, lightColor, reflectedLight } = d; if (!L || !lightColor) return;
    const nl = dot(normalView, L);
    if (X.sss) {
      const w = X.sss.wrap ?? 0.5, wrapped = nl.add(w).div(1 + w).clamp(0, 1);
      const bleed = wrapped.sub(nl.clamp(0, 1)).max(0);
      let s = X.sss.color.mul(bleed);
      if (X.sss.back) {
        const h = L.add(normalView.mul(0.4)).normalize();
        s = s.add(X.sss.color.mul(dot(positionViewDirection, h.negate()).clamp(0, 1).pow(X.sss.power ?? 3).mul(X.sss.back)));
      }
      reflectedLight.directDiffuse.addAssign(s.mul(lightColor).mul(diffuseContribution).mul(1 / Math.PI));
    }
    if (X.trans) reflectedLight.directDiffuse.addAssign(X.trans.mul(lightColor).mul(nl.negate().add(0.15).clamp(0, 1)).mul(1 / Math.PI));
  };
  model.indirect = b => {
    const ctx = b.context;
    if (X.trans && ctx.irradiance) ctx.reflectedLight.indirectDiffuse.addAssign(X.trans.mul(ctx.irradiance).mul(0.5 / Math.PI));
    if (X.sss?.amb && ctx.irradiance) ctx.reflectedLight.indirectDiffuse.addAssign(X.sss.color.mul(diffuseContribution).mul(ctx.irradiance).mul(X.sss.amb / Math.PI));
    if (X.coat && model.clearcoatRadiance && ctx.radiance && mat.__flatEnv) model.clearcoatRadiance.addAssign(X.coat(ctx));
    indirect(b);
    if (X.rim && ctx.irradiance) {
      const f = float(1).sub(dot(normalView, positionViewDirection).clamp(0, 1)).pow(3);
      ctx.reflectedLight.indirectDiffuse.addAssign(X.rim.mul(f).mul(ctx.irradiance).mul(diffuseColor.rgb.add(0.15)).mul(1 / Math.PI));
    }
  };
  return model;
}

const EXT = new WeakMap();
let extId = 0;
// Called on the material that will actually be drawn.
export function finish(src, dst, env) {
  const X = src && EXT.get(src); if (!X || !dst?.setupLightingModel) return dst;
  const base = dst.setupLightingModel;
  dst.setupLightingModel = b => extend(base.call(dst, b), X, dst);
  const key = dst.customProgramCacheKey.bind(dst); dst.customProgramCacheKey = () => key() + '|p' + X.id;
  // The first renderer fed reflections straight into radiance, which starves a clear coat.
  if (X.wantCoat && env && Object.prototype.hasOwnProperty.call(dst, 'setupEnvironment')) {
    dst.__flatEnv = true;
    X.coat = ctx => {
      const r = positionViewDirection.negate().reflect(normalView).transformDirection(cameraWorldMatrix);
      const k = ctx.irradiance ? luminance(ctx.irradiance).div(Math.PI * Math.max(env.userData.mean || 1, 1e-4)).clamp(0.05, 3) : float(1);
      return pmremTexture(env, r, float(X.coatRough ?? 0.1)).rgb.mul(k);
    };
  }
  return dst;
}
export function withExt(m, X) { X.id = ++extId; EXT.set(m, X); return m; }

export function lit(q, phys) { return new (phys && q.level > 0 ? THREE.MeshPhysicalNodeMaterial : THREE.MeshStandardNodeMaterial)(); }

// Standard baked PBR. `hook(s)` may alter { col, rough, metal, ao, emit, st, normal, ext } before the nodes are set.
export function standard(d, T, q, hook) {
  const phys = !!(d.coat || d.sheen || d.irid);
  const m = lit(q, phys); m.name = 'prop';
  const s = { m, d, T, q, st: uv(), ext: {}, emit: null, alpha: float(1), ns: d.ns ?? 1 };
  if (d.two) m.side = THREE.DoubleSide;
  let grad = null;
  if (d.pom && T.o && q.pom > 0) { grad = [dFdx(uv()), dFdy(uv())]; s.st = parallax(T.o, 'r', d.pom, Math.min(q.pom, 16), uv(), d.pomFar || 10); }
  const S = s.S = t => (grad ? texture(t, s.st).grad(grad[0], grad[1]) : texture(t, s.st));
  const c = T.c ? S(T.c) : vec4(...(d.color || [0.5, 0.5, 0.5]), 1);
  s.col = c.rgb; if (d.cut) s.alpha = c.a;
  if (T.o) { const o = S(T.o); s.ao = d.pom ? mix(float(0.45), float(1), o.r.smoothstep(0, 0.8)) : o.r; s.rough = o.g; s.metal = o.b; s.h = o.r; }
  else { s.ao = float(1); s.rough = float(d.rough ?? 0.5); s.metal = float(d.metal ?? 0); }
  s.nrm = T.n && q.level > 0 ? S(T.n).rgb : null;
  if (T.e) {
    s.mask = S(T.e).rgb;
    if (!d.mask) { // lamps look like dull tinted glass when dark
      s.emit = s.mask.mul(inst('glow', 'float', 1)).mul(d.glow ?? 4);
      const lit_ = max(s.mask.r, max(s.mask.g, s.mask.b)).mul(3).clamp(0, 1); s.col = s.col.mul(mix(float(1), float(0.3), lit_));
    }
  }
  if (d.sss) s.ext.sss = { color: C3(d.sss[0] ?? 0xff6040), wrap: d.sss[1] ?? 0.5, back: d.sss[2] ?? 0, amb: d.sss[3] ?? 0 };
  if (d.trans) s.ext.trans = s.col.mul(d.trans);
  if (d.rim) s.ext.rim = vec3(d.rim);
  if (phys && q.level > 0) {
    if (d.coat) { m.clearcoat = d.coat; m.clearcoatRoughness = d.coatR ?? 0.1; s.ext.wantCoat = true; s.ext.coatRough = m.clearcoatRoughness; }
    if (d.sheen) { m.sheen = d.sheen; m.sheenRoughness = 0.6; m.sheenColor = new THREE.Color(0.5, 0.5, 0.5); }
    if (d.irid) { m.iridescence = d.irid; m.iridescenceIOR = 1.4; }
  }
  hook?.(s);
  m.colorNode = vec4(s.col, s.alpha); m.roughnessNode = s.rough.clamp(0.04, 1); m.metalnessNode = s.metal; m.aoNode = s.ao;
  if (s.normal) m.normalNode = s.normal; else if (s.nrm) m.normalNode = normalMap(s.nrm, vec2(s.ns, -s.ns));
  if (s.emit) m.emissiveNode = s.emit;
  if (d.cut) m.alphaTest = d.cut === 1 || d.cut === true ? 0.5 : d.cut;
  if (Object.keys(s.ext).length && q.level > 0) withExt(m, s.ext);
  return m;
}

// Clear or tinted glass: reflections keep their strength while the body stays see-through.
export function glass(d, q, hook) {
  const m = new THREE.MeshStandardNodeMaterial(); m.name = 'glass';
  const f = float(1).sub(abs(dot(normalView, positionViewDirection))).pow(4);
  const s = { m, d, q, f, col: vec3(...(d.tint || [0.02, 0.025, 0.03])), alpha: mix(float(d.alpha ?? 0.12), float(d.edge ?? 0.75), f), rough: float(d.rough ?? 0.06), emit: null };
  hook?.(s);
  m.colorNode = vec4(s.col, s.alpha); m.roughnessNode = s.rough; m.metalnessNode = float(d.metal ?? 0);
  if (s.emit) m.emissiveNode = s.emit;
  m.transparent = true; m.depthWrite = false; m.fog = false; m.side = d.two ? THREE.DoubleSide : THREE.FrontSide;
  // premultiplied output: specular is added in full
  m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  m.outputNode = vec4(output.rgb, output.a);
  m.userData.noShadow = true; overlay(m);
  return m;
}

export function unlit(color, k = 1) {
  const m = new THREE.MeshBasicNodeMaterial(); m.colorNode = vec4(color.mul ? color.mul(k) : C3(color, k), 1); return m;
}

// Soft additive halo that always faces the camera.
let haloTex;
export function halo() {
  if (haloTex) return haloTex;
  const n = 64, a = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const r = Math.hypot(x - 31.5, y - 31.5) / 32, v = Math.max(0, Math.exp(-r * r * 5) - 0.0067) * (r < 1 ? 1 : 0), i = (y * n + x) * 4;
    a[i] = a[i + 1] = a[i + 2] = 255; a[i + 3] = Math.round(255 * Math.min(1, v));
  }
  haloTex = new THREE.DataTexture(a, n, n); haloTex.magFilter = haloTex.minFilter = THREE.LinearFilter; haloTex.needsUpdate = true; return haloTex;
}
export function glowSprite(color, size, k = 1) {
  const c = new THREE.Color(color), u = uniform(new THREE.Vector3(c.r * k, c.g * k, c.b * k));
  const m = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  m.colorNode = vec4(u.mul(texture(halo()).a), 1); overlay(m);
  const s = learnTargets(new THREE.Sprite(m)); s.scale.setScalar(size); s.userData.fx = true;
  s.set = (v, col = c) => { u.value.set(col.r * v, col.g * v, col.b * v); s.visible = v > 0.002; };
  return s;
}

// Contact shadow: a soft dark patch under a grounded prop.
export function blob(w, d, k = 0.5) {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const r = length(uv().sub(0.5).mul(2));
  m.colorNode = vec4(0, 0, 0, float(1).sub(r.smoothstep(0.25, 1)).mul(k));
  overlay(m);
  const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), o = learnTargets(new THREE.Mesh(g, m)); o.position.y = 0.012; o.userData.fx = true; o.renderOrder = -1;
  return o;
}

// Shared tileable noise: r broad fbm, g fine fbm, b cells.
let noiseP = null; export const SH = { noise: null };
export const loadNoise = () => (noiseP ||= Assets.texture('props/noise.webp', { repeat: true }).then(t => (SH.noise = t), () => null));

// A dynamic light when the renderer offers one.
export function dynLight(p, color, range) {
  let h = null; const pos = new THREE.Vector3();
  return {
    set(power, obj) {
      if (!p.engine.light) return;
      obj.getWorldPosition(pos);
      if (!h) { if (power <= 0.01) return; try { h = p.engine.light({ pos: pos.clone(), color, power, range }); } catch { h = null; } if (!h) return; }
      h.set?.(power, pos);
    },
    stop() { h?.stop?.(); h = null; },
  };
}
export function addFx(p, o, parent = p.body) { parent.add(o); o.traverse(m => { if (m.material) { p.own.push(m.material); learnTargets(m); } if (m.geometry && !m.isSprite) p.own.push(m.geometry); }); return o; }
