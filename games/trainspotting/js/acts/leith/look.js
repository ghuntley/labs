// Composed coverage and atmosphere for the rooms of `leith` and `mates`.
import { aimFor, fovFor } from '../../core/lens.js';
import { mulberry } from '../../core/world.js';
import { N, PI, clamp, framed, fit, roof, dispose } from './kit.js';

const ASPECT = 16 / 9;
const arr = p => [p.x, p.y, p.z];
const base = o => ({ push: N.coverPush, dur: N.coverPushSec, dof: N.coverDof, handheld: N.coverShake, ...o });

// A single composed on someone's real head.
// a: radians round from their facing (or a world bearing with `abs`); from: a fixed lens position; y: a fixed lens height.
// size: frame height in metres at the face. x, eye: where the face sits in frame, -1..1 (by default with room to look into).
export function shot(g, who, { a = 0.45, abs = false, d = 1.8, h = 0, y = null, from = null, size = 0.8, x = null, eye = N.coverEye, lead = N.coverLead, free = false, ...o } = {}) {
  const p = g.who(who), face = p.ry, ang0 = (abs ? 0 : face) + a;
  return framed(g, [p], ([c]) => {
    let ang = ang0, D = d, Y = y ?? c.y + h;
    if (from) { ang = Math.atan2(from[0] - c.x, from[2] - c.z); D = Math.hypot(from[0] - c.x, from[2] - c.z); Y = from[1]; }
    Y = roof(g, Y, c);
    let L = Math.hypot(D, Y - c.y), fov = fovFor(size, L);
    const [D2, f2] = fit(g, c, ang, D, fov, free || !!from);
    if (D2 < D) { D = D2; L = Math.hypot(D, Y - c.y); fov = Math.min(85, fovFor(size, L)); }
    const pos = { x: c.x + Math.sin(ang) * D, y: Y, z: c.z + Math.cos(ang) * D };
    const sx = x ?? -clamp(Math.sin(face - ang) * 1.4, -1, 1) * lead;
    return { pos: arr(pos), at: arr(aimFor(pos, c, fov, ASPECT, sx, eye)), fov };
  }, base(o));
}

// Over `near`'s shoulder onto `far`. side 1 keeps the lens to the right of the line from near to far, so the near head fills the left edge.
// Coverage of both people from the same side of the line: shoulder(g, A, B, { side: 1 }) and shoulder(g, B, A, { side: -1 }).
export function shoulder(g, near, far, { side = 1, size = 0.75, back = 0.9, off = null, h = 0.03, x = 0.3, eye = N.coverEye, edge = 0.95, ...o } = {}) {
  const A = g.who(near), B = g.who(far);
  const C = framed(g, [B, A], ([b, a]) => {
    let fx = b.x - a.x, fz = b.z - a.z; const gap = Math.hypot(fx, fz) || 1; fx /= gap; fz /= gap;
    const rx = -fz * side, rz = fx * side, dist = gap + back, fov = clamp(fovFor(size, dist), 14, 70), tw = Math.tan(fov * PI / 360) * ASPECT;
    const sep = Math.atan(x * tw) + Math.atan(edge * tw);
    let lo = 0.1, hi = 1.4; for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (Math.atan(m / back) - Math.atan(m / dist) < sep) lo = m; else hi = m; }
    const k = off ?? lo, pos = { x: a.x - fx * back + rx * k, y: roof(g, a.y + (b.y - a.y) * 0.3 + h, a), z: a.z - fz * back + rz * k };
    return { pos: arr(pos), at: arr(aimFor(pos, b, fov, ASPECT, side * x, eye)), fov };
  }, base({ focus: B, ...o }));
  if (C.rig !== false) C.rig = { on: B, ...(C.rig || {}) };
  return C;
}

// Several people held in one frame from a world bearing `a` or a fixed point.
export function together(g, list, { a = 0, d = 3, h = 0, y = null, from = null, pad = 0.45, min = 1.1, x = 0, eye = 0.3, free = false, ...o } = {}) {
  const who = list.map(w => g.who(w));
  return framed(g, who, H => {
    const c = { x: 0, y: 0, z: 0 }; for (const q of H) { c.x += q.x / H.length; c.y += q.y / H.length; c.z += q.z / H.length; }
    let ang = a, D = d, Y = y ?? c.y + h;
    if (from) { ang = Math.atan2(from[0] - c.x, from[2] - c.z); D = Math.hypot(from[0] - c.x, from[2] - c.z); Y = from[1]; }
    let wide = 0, tall = 0;
    for (const q of H) { wide = Math.max(wide, Math.abs((q.x - c.x) * Math.cos(ang) - (q.z - c.z) * Math.sin(ang))); tall = Math.max(tall, Math.abs(q.y - c.y)); }
    const size = Math.max(min, (wide + pad) * 2 / ASPECT, (tall + pad * 0.8) * 2);
    Y = roof(g, Y, c);
    [D] = fit(g, c, ang, D, 40, free || !!from);
    const fov = Math.min(80, fovFor(size, Math.hypot(D, Y - c.y))), pos = { x: c.x + Math.sin(ang) * D, y: Y, z: c.z + Math.cos(ang) * D };
    return { pos: arr(pos), at: arr(aimFor(pos, c, fov, ASPECT, x, eye)), fov };
  }, base({ dof: 0.4, clear: 0, ...o }));
}

// Reverse coverage of two people facing each other, kept to one side of the line between them.
// side 1 puts the lens to A's right. Returns { [a.who]: [over, clean, tight], [b.who]: [...], two }.
export function reverses(g, a, b, { side = 1, size = 0.75, d = 1.7, turn = 0.5, h = 0, rigA, rigB, ...o } = {}) {
  const A = g.who(a), B = g.who(b);
  // standing to A's right, the lens on B is round toward B's left (+a) and the lens on A toward A's right (-a)
  const one = (near, far, s, rig) => [
    shoulder(g, near, far, { side: s, size, h: h + 0.03, rig, ...o }),
    shot(g, far, { a: turn * s, d, h, size: size * 0.9, rig, ...o }),
    shot(g, far, { a: turn * 0.8 * s, d, h, size: size * 0.68, rig, push: 0.08, ...o }),
  ];
  const bear = Math.atan2(B.x - A.x, B.z - A.z) - side * PI / 2;
  return { [A.who]: one(B, A, -side, rigA), [B.who]: one(A, B, side, rigB), two: together(g, [A, B], { a: bear, d: Math.max(2.6, d * 1.6), h, ...o }) };
}

// A fixed shot that creeps in.
export function creep(pos, at, fov = 45, { k = 0.08, dur = 8, ...o } = {}) {
  return { mode: 'shot', pos, at, fov, to: pos.map((v, i) => v + (at[i] - v) * k), dur, ...o };
}

// ---------------------------------------------------------------- atmosphere
// Smoke or dust hanging in the air of a room: slow billows that take the light falling where they are and fade into whatever they meet.
// box: [x0, y0, z0, x1, y1, z1]. k: thickness. Returns { k } to thin or thicken it.
export function air(g, box, { n = 16, k = 1, size = 3, tint = [1, 1, 1], drift = 0.05, near = 1.2, seed = 3, floor = 0 } = {}) {
  const S = { k: 1 };
  const h = g.gfx(kit => {
    const { THREE } = kit, fx = kit.fx; if (!kit.q.mat || !fx) return {};
    let o = null, gone = false; const uK = { value: 0 };
    import('../../gfx/air.js').then(({ airUniforms, AIR_PARS, DEPTH_PARS, lateOpts, airU }) => {
      if (gone || !airU.tSmoke.value) return;
      const R = mulberry(seed), n_ = Math.ceil(n * ([0, 0.4, 0.7, 1][kit.q.mat] || 1)), late = !!fx.late;
      const geo = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1);
      geo.index = q.index; geo.attributes.position = q.attributes.position; geo.attributes.uv = q.attributes.uv;
      const at = new Float32Array(n_ * 4), sd = new Float32Array(n_);
      for (let i = 0; i < n_; i++) { at.set([box[0] + (box[3] - box[0]) * R(), box[1] + (box[4] - box[1]) * R(), box[2] + (box[5] - box[2]) * R(), size * (0.7 + R() * 0.6)], i * 4); sd[i] = R(); }
      geo.setAttribute('iAt', new THREE.InstancedBufferAttribute(at, 4)); geo.setAttribute('iS', new THREE.InstancedBufferAttribute(sd, 1)); geo.instanceCount = n_;
      const m = new THREE.ShaderMaterial({ transparent: true, ...lateOpts(late), blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
        uniforms: { ...airUniforms(), uK, uTint: { value: new THREE.Vector3(...tint) }, uP: { value: new THREE.Vector3(drift, near, floor) } },
        vertexShader: `#include <common>
${AIR_PARS}
attribute vec4 iAt; attribute float iS; uniform float uTime; uniform vec3 uTint, uP;
varying vec2 vUv; varying vec3 vA; varying vec4 vK; varying vec4 vI;
void main(){ float s = iS * 40.; vec3 p = iAt.xyz + vec3(sin(uTime * uP.x + s), sin(uTime * uP.x * .7 + s * 2.) * .25, cos(uTime * uP.x * .8 + s * 1.3)) * .5;
  vec3 amb, key, L; airLight(p, amb, key, L); airFit(amb, key, uP.z);
  vec3 l = mat3(viewMatrix) * L; float side = length(l.xy); vec2 up = side > .05 ? l.xy / side : vec2(0., 1.);
  float w = (iS - .5) * .8 + sin(uTime * .05 + s) * .2; up = mat2(cos(w), sin(w), -sin(w), cos(w)) * up;
  vec2 c = position.xy * vec2(1.5, 1.); vec4 mv = viewMatrix * vec4(p, 1.);
  mv.xy += (vec2(up.y, -up.x) * c.x + up * c.y) * iAt.w;
  vUv = vec2(fract(iS * 13.7) > .5 ? 1. - uv.x : uv.x, uv.y); vA = amb * uTint; vK = vec4(key * uTint, l.z);
  vI = vec4(iS, -mv.z, smoothstep(uP.y, uP.y + iAt.w, -mv.z), side);
  gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `${DEPTH_PARS}
uniform sampler2D tSmoke; uniform float uK, uTime; varying vec2 vUv; varying vec3 vA; varying vec4 vK; varying vec4 vI;
vec3 cell(float row, float f){ return texture2D(tSmoke, (vec2(f, row) + clamp(vUv, .01, .99)) * .25).rgb; }
void main(){ float row = floor(fract(vI.x * 7.13) * 4.), f = 1.5 + 1.4 * sin(uTime * .04 + vI.x * 30.), f0 = floor(f);
  vec3 b = mix(cell(row, f0), cell(row, f0 + 1.), f - f0); float cover = b.b;
  float k = mix(vK.w > 0. ? b.g * b.g * .8 : (1. - cover) * (1. - cover) * 1.6 + .15, b.r * b.r * 1.3, clamp(vI.w * 1.2, 0., 1.));
  float a = cover * uK * vI.z;
#ifdef LATE
  a *= smoothstep(0., 1.5, sceneZ() - vI.y);
#endif
  gl_FragColor = vec4((vA * (.55 + .6 * b.g * b.g) + vK.rgb * k) * a, a * .5); }` });
      o = new THREE.Mesh(geo, m); o.frustumCulled = false; o.renderOrder = 4;
      (late ? fx.layer : kit.root).add(o);
    });
    return { update() { uK.value = 0.1 * k * S.k; if (o) o.visible = uK.value > 0.001; }, dispose() { gone = true; if (o) { o.removeFromParent(); o.geometry.dispose(); o.material.dispose(); } } };
  });
  S.remove = () => h.remove(); return S;
}

// A volume of light in the air, marched by the renderer. o: { d, len, w, h, i, c, shape: 'sash' | 'hazy' | 'cone', free }. Returns { k }.
export function beam(g, at, o = {}) {
  const S = { k: 1 };
  const h = g.gfx(({ fx, q }) => {
    if (!fx || !q.mat) return {};
    const e = fx.add({ k: 'shaft', p: at, free: 1, ...o });
    return { update() { if (e.beam) e.beam.k = S.k; if (e.obj) e.obj.visible = S.k > 0.05; }, dispose() { if (fx.emitters.includes(e)) { fx.remove(e); if (e.obj) { e.obj.removeFromParent(); fx.objs.splice(fx.objs.indexOf(e.obj), 1); } } } };
  });
  S.remove = () => h.remove(); return S;
}

// Scales the beams that belong to the set: f(effect, i) -> strength.
export function setBeams(g, f) {
  return g.gfx(({ fx }) => {
    const L = (fx?.beams || []).filter(b => b.e && !b.e.id);
    return { update() { L.forEach((b, i) => { b.k = f(b.e, i); }); }, dispose() { for (const b of L) b.k = 1; } };
  });
}

// Adjusts the light of the room while a scene runs. S: { day, lamp, exp, sat, tint: [r,g,b] for daylight, tint2 for lamps }.
export function levels(g, S = {}) {
  const h = g.gfx(({ G, view }) => {
    const b0 = G.uBake.value.clone(), l0 = G.uBake2.value.clone(), e0 = view.grade.exp ?? 1, s0 = view.grade.sat ?? 1;
    const set = (u, c, k = 1, t) => u.value.setRGB(c.r * k * (t ? t[0] : 1), c.g * k * (t ? t[1] : 1), c.b * k * (t ? t[2] : 1));
    const apply = () => { set(G.uBake, b0, S.day, S.tint); set(G.uBake2, l0, S.lamp, S.tint2); view.grade.exp = e0 * (S.exp ?? 1); view.grade.sat = s0 * (S.sat ?? 1); };
    apply();
    return { update: apply, dispose() { G.uBake.value.copy(b0); G.uBake2.value.copy(l0); view.grade.exp = e0; view.grade.sat = s0; } };
  });
  S.remove = () => h.remove(); return S;
}

// Scales or silences the lights that belong to the set: f(light, i) -> changes, or null to switch it off.
export function setLights(g, f) {
  return g.gfx(({ view }) => {
    const set = view.set; if (!set) return {};
    const was = set.lights; set.lights = was.map((l, i) => { const r = f(l, i); return r === null ? null : { ...l, ...r }; }).filter(Boolean);
    return { dispose() { set.lights = was; } };
  });
}

// Dims or tints part of one of the set's surfaces for this scene: f(x, y, z) -> [r, g, b] multiplier or null.
export function tintSet(g, mat, f) {
  return g.gfx(({ view }) => {
    const c = view.world.children.find(o => o.userData.m === mat)?.geometry, col = c?.attributes.color, P = c?.attributes.position; if (!col) return {};
    const was = col.array.slice();
    for (let i = 0; i < col.count; i++) { const k = f(P.getX(i), P.getY(i), P.getZ(i)); if (k) col.setXYZ(i, col.getX(i) * k[0], col.getY(i) * k[1], col.getZ(i) * k[2]); }
    col.needsUpdate = true;
    return { dispose() { col.array.set(was); col.needsUpdate = true; } };
  });
}

// Things that happen only while particular cameras are live: mark a camera with `cue: {...}` and read it in fn(cue, cam).
export function onCut(g, fn) {
  const cut = g.cam; let had = null;
  g.cam = C => { const r = cut.call(g, C); fn(C?.cue || null, C, had); had = C?.cue || null; return r; };
}
export const cue = (C, q) => { C.cue = { ...(C.cue || {}), ...q }; return C; };
