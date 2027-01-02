// Materials for props. Every lit material goes through engine.set.attach; extra light terms
// (scattering, translucency) are declared to the renderer's figure lighting.
import * as THREE from '../gfx/three.js';
import * as Assets from '../gfx/assets.js';
import { Fn, Loop, If, Break, float, vec2, vec3, vec4, texture, uv, uniform, normalMap, normalView, positionView, positionViewDirection,
  normalViewGeometry, diffuseColor, diffuseContribution, mix, max, min, dot, normalize, cross, length, abs, select, dFdx, dFdy } from '../vendor/three.tsl.js';

// See-through extras never count as clues under the suspect look.
export function overlay(m) { m.userData.clue = false; m.userData.castShadow = false; m.forceSinglePass = true; return m; }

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

// Perturbs a view-space normal by the screen-space slope of a height in metres.
export function bump(n, h) {
  return Fn(() => {
    const N = vec3(n).toVar(), dx = dFdx(positionView), dy = dFdy(positionView), r1 = cross(dy, N), r2 = cross(N, dx), det = dot(dx, r1);
    const g = det.sign().mul(r1.mul(dFdx(h)).add(r2.mul(dFdy(h))));
    return normalize(abs(det).max(1e-12).mul(N).sub(g));
  })();
}

// Extra light terms.
//   sss: { color:[r,g,b], k, thin }   scattering under the skin; thin (0..1 or node) lets light through
//   trans: vec3 node                   light passing through a thin sheet (cloth, paper)
const INV_PI = 1 / Math.PI;
let extId = 0;
function extra(m, X, q) {
  if (q.level === 0) return m;
  const u = m.userData;
  if (X.sss && !X.trans) {
    Object.assign(u, { shade: 'skin', sss: X.sss.k ?? 0.8, sssColor: X.sss.color || [1, 0.4, 0.25], thickness: X.sss.thin ?? 0.25, scatter: X.sss.scatter ?? false, backLight: true });
    return m;
  }
  if (X.shade) u.shade = X.shade;
  if (!X.trans) return m;
  const T = vec3(X.trans), key = 'prop' + ++extId;
  u.backLight = true; u.key = key;
  u.direct = (l, acc, s, base) => {
    (base || l.base)();
    const nl = dot(s.N, l.L), through = nl.negate().add(0.2).div(1.2).clamp(0, 1);
    const fwd = dot(s.V, l.L).negate().clamp(0, 1).pow(4).mul(l.soft >= 0.25 ? 0.2 : 1.2);
    acc.diffuse.addAssign(T.mul(l.color).mul(through.mul(fwd.add(1))).mul(INV_PI));
  };
  u.indirect = (i, acc) => { i.base(); acc.diffuse.addAssign(T.mul(i.sh.c0).mul(0.5 * INV_PI)); };
  return m;
}
// Without a baked set (grey stand-ins) the same terms ride on three's own lighting model.
export function fallback(m) {
  const X = m._ext; if (!X || m._fb) return m; m._fb = true;
  const prev = m.setupLightingModel.bind(m), key = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => key() + '|fb' + (X.id ||= ++extId);
  m.setupLightingModel = b => {
    const model = prev(b); if (!model) return model;
    const direct = model.direct.bind(model), start = model.start.bind(model);
    const T = X.trans ? vec3(X.trans).toVar() : null, thin = X.sss ? float(X.sss.thin ?? 0.25).toVar() : null, tint = X.sss ? vec3(...(X.sss.color || [1, 0.4, 0.25])) : null;
    model.start = bb => { T?.toStack(); thin?.toStack(); start(bb); };
    model.direct = (d, bb) => {
      direct(d, bb); const { lightDirection: L, lightColor, reflectedLight: rl } = d; if (!L || !lightColor) return;
      const nl = dot(normalView, L);
      if (T) rl.directDiffuse.addAssign(T.mul(lightColor).mul(nl.negate().add(0.2).clamp(0, 1)).mul(INV_PI));
      if (thin) {
        const bleed = nl.add(0.5).div(1.5).clamp(0, 1).sub(nl.clamp(0, 1)).max(0), back = dot(positionViewDirection, L.negate()).clamp(0, 1).pow(3).mul(thin);
        rl.directDiffuse.addAssign(tint.mul(diffuseContribution).mul(lightColor).mul(bleed.add(back)).mul(INV_PI * (X.sss.k ?? 0.8)));
      }
    };
    return model;
  };
  m.needsUpdate = true; return m;
}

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
  if (d.sss) { const c = new THREE.Color(d.sss[0] ?? 0xff6040); s.ext.sss = { color: [c.r, c.g, c.b], k: (d.sss[1] ?? 0.5) * 1.4, thin: d.sss[2] ?? 0.2 }; }
  if (d.trans) s.ext.trans = s.col.mul(d.trans);
  if (d.shade) s.ext.shade = d.shade;
  if (phys && q.level > 0) {
    if (d.coat) { m.clearcoat = d.coat; m.clearcoatRoughness = d.coatR ?? 0.1; }
    if (d.sheen) { m.sheen = d.sheen; m.sheenRoughness = 0.6; m.sheenColor = new THREE.Color(0.5, 0.5, 0.5); }
    if (d.irid) { m.iridescence = d.irid; m.iridescenceIOR = 1.4; }
  }
  hook?.(s);
  m.colorNode = vec4(s.col, s.alpha); m.roughnessNode = s.rough.clamp(0.04, 1); m.metalnessNode = s.metal; m.aoNode = s.ao;
  if (s.normal) m.normalNode = s.normal; else if (s.nrm) m.normalNode = normalMap(s.nrm, vec2(s.ns, -s.ns));
  if (s.emit) m.emissiveNode = s.emit;
  if (d.cut) m.alphaTest = d.cut === 1 || d.cut === true ? 0.5 : d.cut;
  if (Object.keys(s.ext).length && q.level > 0) { extra(m, s.ext, q); m._ext = s.ext; }
  if (d.nocast || m.userData.noShadow) m.userData.castShadow = false;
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
  m.userData.noShadow = true; m.userData.rim = 0; overlay(m);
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
  const s = new THREE.Sprite(m); s.scale.setScalar(size); s.userData.fx = true;
  s.set = (v, col = c) => { u.value.set(col.r * v, col.g * v, col.b * v); s.visible = v > 0.002; };
  return s;
}

// Contact shadow: a soft dark patch under a grounded prop.
export function blob(w, d, k = 0.5) {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const r = length(uv().sub(0.5).mul(2));
  m.colorNode = vec4(0, 0, 0, float(1).sub(r.smoothstep(0.25, 1)).mul(k));
  overlay(m);
  const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), o = new THREE.Mesh(g, m); o.position.y = 0.012; o.userData.fx = true; o.renderOrder = -1;
  return o;
}

// Shared tileable noise: r broad fbm, g fine fbm, b cells.
let noiseP = null; export const SH = { noise: null };
export const loadNoise = () => (noiseP ||= Assets.texture('props/noise.webp', { repeat: true }).then(t => (SH.noise = t), () => null));

// A dynamic light when the renderer offers one.
export function dynLight(p, color, range, o = {}) {
  let h = null; const pos = new THREE.Vector3();
  return {
    set(power, obj) {
      if (!p.engine.light) return;
      obj.getWorldPosition(pos);
      if (!h) { if (power <= 0.01) return; try { h = p.engine.light({ pos: pos.clone(), color, power, range, ...o }); } catch { h = null; } if (!h) return; }
      h.set?.(power, pos);
    },
    stop() { h?.stop?.(); h = null; },
  };
}
export function addFx(p, o, parent = p.body) { parent.add(o); o.traverse(m => { if (m.material) p.own.push(m.material); if (m.geometry && !m.isSprite) p.own.push(m.geometry); }); return o; }
