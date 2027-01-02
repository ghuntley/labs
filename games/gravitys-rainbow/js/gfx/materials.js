// Surface materials for baked sets. `d` is a material description written by art/pipe/build.py.
import * as THREE from './three.js';
import { Fn, Loop, If, Break, float, vec2, vec3, vec4, texture, uv, attribute, exp2, max, min, mix, dot, normalize, normalMap, normalWorld, normalWorldGeometry,
  positionView, positionViewDirection, normalViewGeometry, dFdx, dFdy, cross, length, select, abs, bool, positionWorld } from '../vendor/three.tsl.js';
import { shIrradiance, useBaked } from './light.js';

export const hdrNode = e => exp2(e.mul(14)).sub(1).div(256);

// Parallax occlusion mapping in a tangent frame derived from screen derivatives.
// With `rect`, rays that leave the face through a convex edge are discarded, which carves the silhouette.
function parallax(orm, depth, steps) {
  return Fn(() => {
    const st = uv().toVar(), q0 = dFdx(positionView), q1 = dFdy(positionView), s0 = dFdx(st).toVar(), s1 = dFdy(st).toVar();
    const N = normalViewGeometry, p1 = cross(q1, N), p0 = cross(N, q0);
    const det = dot(q0, p1).toVar(), sg = select(det.lessThan(0), float(-1), float(1));
    const T = p1.mul(s0.x).add(p0.mul(s1.x)).mul(sg).toVar(), B = p1.mul(s0.y).add(p0.mul(s1.y)).mul(sg).toVar();
    // gradient of uv per metre along T and B
    const g = vec2(length(T), length(B)).div(max(abs(det), 1e-12));
    const V = positionViewDirection, vz = max(dot(V, N), 0.15);
    const shift = vec2(dot(V, normalize(T)), dot(V, normalize(B))).mul(g).mul(depth).div(vz).negate().toVar();
    const fade = float(1).sub(length(positionView).smoothstep(8, 18));
    shift.mulAssign(fade);
    const out = vec3(st, 0).toVar();
    If(fade.greaterThan(0.01), () => {
      const dz = float(1 / steps), duv = shift.mul(dz).toVar(), cur = st.toVar(), z = float(0).toVar();
      const h = float(1).sub(texture(orm, cur).grad(s0, s1).r).toVar();
      Loop(steps, () => {
        If(z.greaterThanEqual(h), () => { Break(); });
        cur.addAssign(duv); z.addAssign(dz); h.assign(float(1).sub(texture(orm, cur).grad(s0, s1).r));
      });
      const prev = cur.sub(duv), a = h.sub(z), b = float(1).sub(texture(orm, prev).grad(s0, s1).r).sub(z.sub(dz));
      const w = a.div(min(a.sub(b), -1e-5)).clamp(0, 1);
      out.assign(vec3(select(z.greaterThan(0), mix(cur, prev, w), cur), z));
    });
    return out;
  })().toVar();
}

export function surface(d, maps, ctx) {
  const { mode, geo, env, q, probes, lm } = ctx;
  if (d.kind === 'add' || d.unlit) {
    const m = new THREE.MeshBasicNodeMaterial();
    let c = vec4(...d.color.slice(0, 3), d.color[3] ?? 1);
    if (maps.c) c = c.mul(texture(maps.c));
    if (d.emit) c = vec4((maps.e ? texture(maps.e).rgb : maps.c ? texture(maps.c).rgb : vec3(1)).mul(vec3(...d.emit)), c.a);
    m.colorNode = c; m.side = d.two ? THREE.DoubleSide : THREE.FrontSide;
    if (d.kind === 'add') { m.transparent = true; m.blending = THREE.AdditiveBlending; m.depthWrite = false; }
    return m;
  }
  const phys = d.kind === 'glass' || d.sheen || d.clearcoat || d.kind === 'cloth';
  const m = new (phys ? THREE.MeshPhysicalNodeMaterial : THREE.MeshStandardNodeMaterial)();
  m.name = d.name || '';
  if (d.two) m.side = THREE.DoubleSide;
  let st = uv();
  const pom = d.depth && maps.orm && q.pom > 0 && mode !== 'inst';
  let grad = null;
  if (pom) {
    const r = parallax(maps.orm, d.depth, q.pom);
    st = r.xy; grad = [dFdx(uv()), dFdy(uv())];
    if (geo.attributes._rect && q.level >= 2) {
      const R = attribute('_rect', 'vec4'), E = attribute('_edge', 'float').add(0.5).floor();
      const bit = k => E.div(k).floor().mod(2).greaterThan(0.5);
      const cut = bit(1).and(st.x.lessThan(R.x)).or(bit(2).and(st.y.lessThan(R.y))).or(bit(4).and(st.x.greaterThan(R.z))).or(bit(8).and(st.y.greaterThan(R.w)));
      m.maskNode = cut.not(); m.maskShadowNode = bool(true);
    }
  }
  const S = t => (grad ? texture(t, st).grad(grad[0], grad[1]) : texture(t, st));
  let col = vec3(...d.color.slice(0, 3)), alpha = float(d.color[3] ?? 1);
  if (maps.c) { const c = S(maps.c); col = col.mul(c.rgb); alpha = alpha.mul(c.a); }
  let rough = float(d.rough), metal = float(d.metal), ao = float(1);
  if (maps.orm) {
    const o = S(maps.orm); rough = rough.mul(o.g); metal = metal.mul(o.b);
    if (d.depth) ao = mix(float(0.55), float(1), o.r.smoothstep(0, 0.7)); else ao = o.r;
  }
  if (geo.attributes._mask) {
    const k = attribute('_mask', 'vec4');
    col = mix(col, vec3(0.5, 0.48, 0.45), k.r.mul(0.6)); col = col.mul(mix(float(1), float(0.55), k.g));
    rough = mix(rough, float(0.12), k.b); col = col.mul(mix(float(1), float(0.6), k.b)); ao = ao.mul(k.a);
  }
  if (d.wet) { rough = mix(rough, float(0.1), d.wet); col = col.mul(1 - 0.4 * d.wet); }
  if (maps.n && q.level > 0) m.normalNode = normalMap(S(maps.n).rgb, vec2(d.ns ?? 1, -(d.ns ?? 1)));

  if (d.kind === 'cutout' || d.kind === 'foliage') { m.alphaTest = d.cutoff ?? 0.5; }
  if (d.kind === 'blend' || d.kind === 'decal') { m.transparent = true; m.depthWrite = false; if (d.kind === 'decal') { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4; } }
  if (d.kind === 'glass') { m.transparent = true; m.depthWrite = false; alpha = float(d.opacity ?? 0.18); rough = float(Math.min(d.rough, 0.15)); metal = float(0); }
  if (d.kind === 'water') { rough = float(0.06); metal = float(0); }
  if (d.sheen || d.kind === 'cloth') { m.sheen = d.sheen ?? 0.6; m.sheenRoughness = 0.5; m.sheenColor = new THREE.Color(0.6, 0.6, 0.6); }
  if (d.clearcoat) { m.clearcoat = d.clearcoat; m.clearcoatRoughness = 0.1; }
  m.colorNode = vec4(col, alpha); m.roughnessNode = rough.clamp(0.04, 1); m.metalnessNode = metal; m.aoNode = ao;
  if (d.emit) m.emissiveNode = (maps.e ? S(maps.e).rgb : vec3(1)).mul(vec3(...d.emit));

  // baked light
  let irr = null, sun = null;
  const bend = (E, L) => { // let the normal map shape baked light
    const k = length(L).min(0.95), Ln = L.div(max(length(L), 1e-4));
    const a = dot(normalWorld, Ln).max(0), b = dot(normalWorldGeometry, Ln).max(0.25);
    return E.mul(mix(float(1), a.div(b).clamp(0.3, 1.8), k.mul(0.8)));
  };
  if (mode === 'lm') {
    const l = uv(1); irr = hdrNode(texture(lm.e, l).rgb);
    if (q.level > 0) irr = bend(irr, texture(lm.dir, l).rgb.mul(2).sub(1));
    sun = texture(lm.aux, l).r;
  } else if (mode === 'vl') {
    const L = attribute('_light', 'vec4'); irr = hdrNode(L.rgb); sun = L.a;
    if (q.level > 0) irr = bend(irr, attribute('_ldir', 'vec4').xyz.mul(2).sub(1));
  } else if (mode === 'inst') {
    const [a, b, c, e] = [0, 1, 2, 3].map(i => attribute('_sh' + i, 'vec4'));
    irr = shIrradiance({ c0: a.xyz, cx: b.xyz, cy: c.xyz, cz: e.xyz }); sun = a.w;
  } else if (mode === 'pr' && probes) {
    const s = probes.nodes(positionWorld.add(normalWorldGeometry.mul(0.3))); irr = shIrradiance(s); sun = s.sun;
  }
  if (irr) {
    if (ctx.sun && ctx.sunShadow && sun) { const gate = sun.smoothstep(0.02, 0.3); m.receivedShadowNode = Fn(([sh]) => sh.mul(gate)); }
    if (ctx.sun && !ctx.sunShadow && sun) irr = irr.add(vec3(...ctx.sun.color).mul(dot(normalWorld, vec3(...ctx.sun.dir)).max(0)).mul(sun));
    if (d.sss || d.kind === 'foliage') irr = irr.mul(1 + (d.sss ?? 0.4) * 0.5);
    useBaked(m, irr, q.level > 0 ? env : null);
  }
  return m;
}
