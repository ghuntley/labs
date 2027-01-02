// Portrait lighting for close shots on renderers without shot lighting of their own (R.shotLight). Whenever a staged camera frames someone closely, the light
// already on them is turned down and replaced by a key from one side, falling off across the face
// and down the body, plus a rim from behind. It is evaluated inside the characters' own shaders,
// so it costs no lights and leaves the set untouched.
import * as THREE from '../../../vendor/three.module.min.js';

// key, rim: irradiance / pi in exposed units. keep: share of the scene's own light left on the subject.
// angle: degrees between the camera axis and the key. up: height of the key. reach: metres over which it falls off.
// sceneRim: share of the renderer's own rim left on the subject, which would otherwise double this one.
// through: strength of light shining through ears, nostrils and fingers.
const BASE = { key: 1.25, rim: 1.2, keep: 0.2, sceneRim: 0.35, through: 1, angle: 70, up: 0.55, reach: 1.0, sat: 1.12, color: '#ffeede', rimColor: '#c0e4dc' };
export const LOOKS = {
  'fin-subway': { key: 1.2, rim: 1.0, angle: 70, sceneRim: 0.25, color: '#f8f0e0', rimColor: '#b4e0d6' },
  hotel: { color: '#f8f0dc', rimColor: '#bce0c8' },
  'hotel/escape': { key: 0.9, rim: 0.8, keep: 0.5, rimColor: '#d0e4f0' },
  'neb-core': { key: 0.95, keep: 0.32, color: '#e0e8f4', rimColor: '#88b8ff', sat: 1.08 },
  'neb-cockpit': { key: 0.9, rim: 1.1, keep: 0.4, color: '#d8e8f0', rimColor: '#78c0e0', sat: 1.08 },
  'fin-street': { key: 0.8, rim: 0.8, keep: 0.6, rimColor: '#d0e4f0', sat: 1.08 },
  'fin-city': { key: 0.7, rim: 0.8, keep: 0.65, rimColor: '#d0e4f0', sat: 1.08 },
};

const U = {
  finP0: { value: new THREE.Vector4() },   // subject head, strength
  finP1: { value: new THREE.Vector4() },   // key position, distance to head
  finP2: { value: new THREE.Vector4() },   // key colour (scene units), keep
  finP3: { value: new THREE.Vector4() },   // rim direction, saturation
  finP4: { value: new THREE.Vector4() },   // rim colour, reach
  finP5: { value: new THREE.Vector2(1, 1) }, // share of the renderer's rim kept, light through flesh
};
const PARS = 'uniform vec4 finP0, finP1, finP2, finP3, finP4;\nuniform vec2 finP5;\n';
// Stands in for the renderer's rim uniform from here to the end of main().
const SCENE_RIM = `
#ifdef MX_RIM2
vec4 finRim = MX_RIM2;
if (finP0.w > 0.001) finRim.rgb *= mix(1.0, finP5.x, finP0.w * (1.0 - smoothstep(1.6, 2.6, distance(cameraPosition + transpose(mat3(viewMatrix)) * (-vViewPosition), finP0.xyz))));
#undef MX_RIM2
#define MX_RIM2 finRim
#endif
`;
const CODE = /* glsl */`
if (finP0.w > 0.001) {
  mat3 fV = mat3(viewMatrix);
  vec3 fW = cameraPosition + transpose(fV) * geometryPosition;
  vec3 fD = fW - finP0.xyz; float fR = length(fD);
  float fK = finP0.w * (1.0 - smoothstep(1.6, 2.6, fR));
  if (fK > 0.0) {
    vec3 fN = normalize(mix(geometryNormal, nonPerturbedNormal, 0.35));
    vec3 fL = finP1.xyz - fW; float fDist = length(fL); fL = fV * (fL / max(fDist, 1e-3));
    float fNl = dot(fN, fL);
    // inverse-square falloff around the head, easing out below the chest
    float fFall = min(1.6, (finP1.w * finP1.w) / max(fDist * fDist, 0.04)) * mix(1.0, 0.35, smoothstep(0.15, finP4.w, fR));
    #ifdef FIN_AO
    float fAo = cAO;
    #else
    float fAo = 1.0;
    #endif
    vec3 fAlb = material.diffuseColor; float fLum = dot(fAlb, vec3(0.3, 0.59, 0.11));
    fAlb = max(mix(vec3(fLum), fAlb, finP3.w), 0.0);
    #if defined(C_SKIN)
    vec3 fWrap = vec3(0.2, 0.07, 0.03);
    #elif defined(C_HAIR)
    vec3 fWrap = vec3(0.5);
    #else
    vec3 fWrap = vec3(0.15);
    #endif
    #if defined(FIN_SSS) && defined(C_SKIN)
    // red light creeps furthest under the skin, and fine relief fades out of it
    float fNg = dot(nonPerturbedNormal, fL);
    fWrap = vec3(0.32, 0.13, 0.08) * (0.6 + 0.8 * cSSS);
    fNl = mix(fNl, fNg, 0.3);
    vec3 fDif = saturate((vec3(mix(fNl, fNg, 0.5), fNl, fNl) - 0.08 + fWrap) / (0.85 + fWrap));
    #else
    vec3 fDif = saturate((fNl - 0.08 + fWrap) / (0.85 + fWrap));
    #endif
    fDif = fDif * fDif * (3.0 - 2.0 * fDif);
    vec3 fKey = finP2.rgb * fFall;
    // rim: a band along the silhouette on the side away from the key
    vec3 fRd = fV * finP3.xyz; float fEdge = 1.0 - saturate(dot(nonPerturbedNormal, geometryViewDir));
    float fRim = smoothstep(0.1, 0.75, dot(fN, fRd)) * smoothstep(0.3, 1.0, fEdge) * 1.5 * mix(1.0, 0.4, smoothstep(0.3, finP4.w, fR));
    float fKeep = mix(1.0, finP2.w, fK);
    reflectedLight.directDiffuse *= fKeep; reflectedLight.indirectDiffuse *= fKeep;
    reflectedLight.directSpecular *= mix(1.0, 0.5 + 0.5 * finP2.w, fK); reflectedLight.indirectSpecular *= mix(1.0, 0.5 + 0.5 * finP2.w, fK);
    #ifdef USE_CLEARCOAT
    clearcoatSpecularDirect *= mix(1.0, 0.6, fK); clearcoatSpecularIndirect *= mix(1.0, 0.6, fK);
    #endif
    #ifdef USE_SHEEN
    sheenSpecularDirect *= fKeep; sheenSpecularIndirect *= fKeep;
    #endif
    reflectedLight.directDiffuse += fK * fAo * (fKey * fDif * fAlb + finP4.rgb * fRim * (fAlb * 0.7 + 0.04));
    #if defined(FIN_SSS) && defined(C_SKIN)
    // warmth along the edge of the shadow, and light shining through ears, nostrils and fingers
    vec3 fThru = fKey * cBleed(fNg - 0.08, 0.06 * cSSS) * fAlb;
    if (cThin > 0.01) {
      // the rim is taken from further behind the head here, where it would shine through
      vec3 fBack = normalize(fRd - geometryViewDir * 0.8);
      float fKeyL = max(dot(finP2.rgb, vec3(0.3, 0.59, 0.11)), 1e-5);
      vec3 fT = finP5.y * (cThrough(fBack, geometryViewDir, nonPerturbedNormal, cThin) * mix(finP4.rgb, vec3(fKeyL), 0.5) * 1.2 * mix(1.0, 0.4, smoothstep(0.3, finP4.w, fR))
        + cThrough(fL, geometryViewDir, nonPerturbedNormal, cThin) * fKey * 1.2);
      fT /= 1.0 + fT.r / (fKeyL * 1.2);
      fThru += fT * mix(fAlb, vec3(fLum) * vec3(1.5, 0.9, 0.7), 0.5) * (1.0 - cIn);
    }
    reflectedLight.directDiffuse += fK * mix(0.6, 1.0, fAo) * fThru;
    #endif
    vec3 fH = normalize(fL + geometryViewDir); float fGl = mix(60.0, 8.0, material.roughness);
    #if defined(C_EYE)
    float fSp = pow(saturate(dot(fN, fH)), 400.0) * 1.5;
    #elif defined(C_HAIR)
    float fSp = pow(saturate(dot(fN, fH)), 12.0) * 0.03;
    #else
    float fSp = pow(saturate(dot(fN, fH)), fGl) * (0.02 + 0.12 * (1.0 - material.roughness));
    #endif
    reflectedLight.directSpecular += fK * fAo * fKey * fSp * saturate(fNl * 2.0);
  }
}
`;
const ANCHOR = 'vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;';
const patched = new WeakSet();

export function splice(sh) {
  const f = sh.fragmentShader; if (!f.includes(ANCHOR) || !f.includes('#include <common>') || f.includes('uniform vec4 finP0')) return;
  Object.assign(sh.uniforms, U);
  sh.fragmentShader = f.replace('#include <common>', '#include <common>\n' + PARS + (f.includes('float cAO') ? '#define FIN_AO\n' : '')
      + (['float cThin', 'vec3 cThrough(', 'vec3 cBleed(', 'float cSSS', 'float cIn'].every(s => f.includes(s)) ? '#define FIN_SSS\n' : ''))
    .replace('#include <emissivemap_fragment>', () => SCENE_RIM + '#include <emissivemap_fragment>').replace(ANCHOR, CODE + ANCHOR);
}
function patch(m) {
  if (!m?.isMeshStandardMaterial || patched.has(m) || m.userData?.mx) return;
  patched.add(m);
  const wrap = (prev, key) => [function (sh, r) { prev?.call(this, sh, r); splice(sh); }, function () { return (key ? key.call(this) : '') + '|finP'; }];
  // The renderer wraps these hooks on first draw. Slip in underneath its wrapper when it is already there.
  const sym = Object.getOwnPropertySymbols(m).find(s => m[s]?.fn && m[s].fn === m.onBeforeCompile), h = sym && m[sym];
  if (h) {
    if (!('inner' in h) || !('innerKey' in h)) return;
    [h.inner, h.innerKey] = wrap(h.inner, h.innerKey || (() => h.innerStr || ''));
  } else if (m.customProgramCacheKey().includes('|mx')) return;
  else [m.onBeforeCompile, m.customProgramCacheKey] = wrap(m.onBeforeCompile, m.customProgramCacheKey);
  m.needsUpdate = true;
}
function adopt(fig) {
  const list = fig.mats || [];
  if (fig.finLit === list.length) return;
  fig.finLit = list.length; for (const m of list) patch(m);
}

const _h = new THREE.Vector3(), _f = new THREE.Vector3(), _u = new THREE.Vector3(), _c = new THREE.Vector3(), _r = new THREE.Vector3(), _k = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _col = new THREE.Color(), _n = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// The ship's deck hangs a five-metre glow in front of the console, where the reverse shot of the operator stands.
// Hide such a glow while the camera is inside it, or it washes the whole frame.
const glows = new WeakMap(); let hidden = [];
export function clearGlow(V, g) {
  for (const s of hidden) s.visible = true;
  hidden = [];
  if (!g?.fin || g.fin.gen !== g.gen || g.setId !== 'neb-core' || g.cam.mode === 'follow' || !V.root) return;
  let list = glows.get(V.root);
  if (!list) glows.set(V.root, list = V.root.children.filter(o => o.isSprite && o.scale.x >= 4));
  for (const s of list) if (s.visible && s.position.distanceTo(V.R.camera.position) < s.scale.x * 0.5) { s.visible = false; hidden.push(s); }
}

// Install once per view. g.fin.light may override the look for a beat, or switch it off with false.
// g.fin.lit holds overrides for the current shot: {on: actor, side: ±1, ...look} or false.
export function portrait(V) {
  if (V.finPortrait) return V.finPortrait;
  const R = V.R; if (!R?.onBeforeRender || !R.stashSet) return null;
  const st = V.finPortrait = { k: 0, who: null, side: 1, shot: null, cuts: -1, t: 0, U };
  // patch new figures before the renderer first sees them
  const C = V.cast, make = C?.create;
  if (make) C.create = function (id, o) { const fig = make.call(this, id, o); if (o?.lod === undefined && V.g?.finView) adopt(fig); return fig; };
  R.onBeforeRender(() => {
    const g = V.g; clearGlow(V, g);
    if (!g || !g.fin || g.fin.gen !== g.gen) { U.finP0.value.w = 0; st.k = 0; return; }
    const F = g.fin, cam = R.camera, now = g.realTime ?? g.time, dt = Math.min(0.1, Math.max(0, now - st.t)); st.t = now;
    const cut = g.cam.cuts !== st.cuts || g.cam.s !== st.shot; st.cuts = g.cam.cuts; st.shot = g.cam.s;
    const over = F.lit && F.lit.s === g.cam.s ? F.lit : null;
    let want = 0, best = null, bs = Infinity;
    const on = F.light !== false && over?.off !== true && (g.cam.mode === 'shot' || g.cam.mode === 'orbit' || over) && !(g.post.code > 0.5);
    const span = 2 * Math.tan(cam.fov * Math.PI / 360);
    for (const [a, e] of V.figs) {
      if (a.data.lod !== undefined || !e.fig.bones?.head) continue;
      adopt(e.fig);
      if (!on || !a.visible || !e.fig.root.visible) continue;
      e.fig.bones.head.getWorldPosition(_h); _n.copy(_h).project(cam);
      const d = _h.distanceTo(cam.position); if (_n.z > 1 || d < 0.2) continue;
      if (over?.on) { if (over.on === a) { best = e.fig; bs = d; } continue; }
      if (over?.who && over.who !== a) continue;
      if (Math.abs(_n.x) > 0.95 || Math.abs(_n.y) > 1.1) continue;
      const s = d * span + Math.hypot(_n.x, _n.y) * 0.6 - (e.fig === st.who ? 0.15 : 0);
      if (s < bs) { bs = s; best = e.fig; }
    }
    if (best) {
      best.bones.head.getWorldPosition(_h);
      // full strength in close-ups, fading out through medium shots
      want = over?.on ? 1 : 1 - smooth(1.1, 2.6, _h.distanceTo(cam.position) * span);
    }
    if (cut || !st.who) { st.k = want; st.who = best; } else { if (best && want > 0) st.who = best; st.k += (want - st.k) * Math.min(1, dt * 5); }
    const fig = st.who;
    if (!fig || st.k < 0.01) { U.finP0.value.w = 0; return; }

    const L = { ...BASE, ...(LOOKS[g.setId + '/' + g.variant] || LOOKS[g.setId]), ...(typeof F.light === 'object' ? F.light : {}), ...(over || {}) };
    if (L.elevation !== undefined) L.up = Math.tan(L.elevation * Math.PI / 180);
    if (L.side === 'left') L.side = -1; else if (L.side === 'right') L.side = 1; else if (typeof L.side !== 'number') L.side = undefined;
    if (L.subject?.height && !L.on) L.on = L.subject;
    fig.bones.head.getWorldPosition(_h); fig.bones.head.getWorldQuaternion(_q);
    _f.set(0, 0, 1).applyQuaternion(_q); _u.set(0, 1, 0).applyQuaternion(_q);
    _h.addScaledVector(_u, 0.07).addScaledVector(_f, 0.05);
    _c.subVectors(cam.position, _h).normalize();
    // the frame's up: world up, or the head's own up when the subject lies down
    const up = Math.abs(_u.y) > 0.6 ? UP : _u;
    _r.crossVectors(up, _c); if (_r.lengthSq() < 1e-4) _r.set(1, 0, 0); _r.normalize();
    // short lighting: the key falls on the side of the face turned away from the camera
    if (cut || st.lit !== fig) { const s = _f.dot(_r); st.side = L.side ?? (Math.abs(s) > 0.12 ? Math.sign(s) : st.side); st.lit = fig; }
    const an = L.angle * Math.PI / 180, dist = 0.8;
    _k.copy(_c).multiplyScalar(Math.cos(an)).addScaledVector(_r, Math.sin(an) * st.side).addScaledVector(up, L.up).normalize();
    _d.copy(_c).multiplyScalar(-0.35).addScaledVector(_r, -0.9 * st.side).addScaledVector(up, 0.35).normalize();
    // mostly compensated for exposure, so the face lands at the same level in any set
    const live = R.exposure > 0 ? R.exposure : 1, steady = R.steadyExposure > 0 ? R.steadyExposure : live, ex = 1 / (live * 0.75 + steady * 0.25);
    U.finP0.value.set(_h.x, _h.y, _h.z, st.k * (L.k ?? 1));
    U.finP1.value.set(_h.x + _k.x * dist, _h.y + _k.y * dist, _h.z + _k.z * dist, dist);
    _col.set(L.color).multiplyScalar(L.key * ex); U.finP2.value.set(_col.r, _col.g, _col.b, L.keep);
    U.finP3.value.set(_d.x, _d.y, _d.z, L.sat);
    _col.set(L.rimColor).multiplyScalar(L.rim * ex); U.finP4.value.set(_col.r, _col.g, _col.b, L.reach);
    U.finP5.value.set(L.sceneRim, L.through);
  });
  return st;
}
