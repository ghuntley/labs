// Carries out shot lighting: finds the subject each frame, eases the plan and feeds it to character shaders.
import * as THREE from '../vendor/three.module.min.js';
import { GFX_TUNE as K } from './tiers.js';
import { mergeLight, chooseSubject, planLight } from './shotlight.js';
import { luma } from './look.js';

const u = value => ({ value });
const N = 14;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

// 0 centre, radius | 1 key dir, weight | 2 key in shade, falloff | 3 key in sun, falloff length | 4 fill dir, shadow
// 5 fill in shade, softness | 6 fill in sun, texels | 7 rim dir, loose fill | 8 rim colour, loose rim
// 9 scales in shade (sun, lamps, ambient, rim) | 10 scales in sun | 11 probe offset, depth bias | 12 loose fill dir, uv per metre
// 13 sun shadow from the face map, strength of the sun's own shadow, depth per metre, metres to look past the body
export const RIG_U = {
  s2Rig: u(Array.from({ length: N }, () => new THREE.Vector4())),
  s2RigM: u(new THREE.Matrix4()), s2RigMap: u(null), s2RigSun: u(new THREE.Matrix3()),
};
RIG_U.s2Rig.value[7].set(0, 1, 0, 1); RIG_U.s2Rig.value[8].w = 1; RIG_U.s2Rig.value[12].set(-0.6, 0.5, 0.62, 0);
RIG_U.s2Rig.value[13].set(0, 1, 1, 1); RIG_U.s2Rig.value[9].set(1, 1, 1, 1); RIG_U.s2Rig.value[10].set(1, 1, 1, 1);

export const RIG_PARS = (taps, eye, cast) => /* glsl */`
uniform vec4 s2Rig[${N}]; uniform mat4 s2RigM; uniform mat3 s2RigSun;
${taps ? 'uniform highp sampler2D s2RigMap;' : ''}
float s2RigW = 0., s2RigV = 1., s2RigSh = 1.; vec4 s2RigK = vec4(1.);
float s2RigIn = 0.; // how far inside the face map this pixel lies
float s2RigShadow(vec3 w, vec3 n, float k){
  ${taps ? `if (k <= 0.) return 1.;
  float tx = 1. / s2Rig[6].w, m = s2Rig[12].w;
  vec3 s = (s2RigM * vec4(w + n * (tx / m) * 2., 1.)).xyz;
  vec2 e = min(s.xy, 1. - s.xy); float edge = min(e.x, e.y);
  if (edge <= 0. || s.z >= 1.) return 1.;
  float rad = tx * (1.5 + 4. * s2Rig[5].w) * max(s2Rig[6].w / 1024., 1.) * .8, z = s.z - s2Rig[11].w;
  float a = 6.2831853 * fract(s2Ign(gl_FragCoord.xy) + s2Frame.x * .618034);
  mat2 rot = mat2(cos(a), sin(a), -sin(a), cos(a));
  ${taps > 8 ? `// sharper where the blocker is close, as under a nose or a brow
  float bs = 0., bc = 0.;
  for (int i = 0; i < 6; i++) {
    float t = float(i) * 2.39996, r = sqrt((float(i) + .5) / 6.);
    float d = textureLod(s2RigMap, s.xy + rot * vec2(cos(t), sin(t)) * r * rad * 2.2, 0.).r;
    if (d < z) { bs += d; bc += 1.; }
  }
  if (bc > 0.) rad = clamp((z - bs / bc) / s2Rig[13].z * m * .06 * s2Rig[5].w, tx * 1.3, rad * 2.2);` : ''}
  float acc = 0.;
  for (int i = 0; i < ${taps}; i++) {
    float r = sqrt((float(i) + .5) / ${taps}.), t = float(i) * 2.39996;
    acc += step(z, textureLod(s2RigMap, s.xy + rot * vec2(cos(t), sin(t)) * r * rad, 0.).r);
  }
  s2RigIn = smoothstep(0., .08, edge);
  return mix(1., acc / ${taps}., k * s2RigIn);` : 'return 1.;'}
}
${taps && !eye ? `#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0 && !defined( SHADOWMAP_TYPE_PCF )
// In close-up the sun's shadow on the subject comes from the sharp map; the coarse one only says what stands beyond the body.
#define S2_FACE_TAP(x, y) step(fc.z, textureLod(directionalShadowMap[0], fc.xy + vec2(x, y) * fp, 0.).r)
#define S2_FACE_SUN if (s2RigW > 0. && s2Rig[13].x > 0.) { s2RigIn = 0.; float fs = s2RigShadow(vS2W, inverseTransformDirection(nonPerturbedNormal, viewMatrix), 1.); \
  if (s2RigIn > 0.) { vec3 fc = vDirectionalShadowCoord[0].xyz / vDirectionalShadowCoord[0].w + s2RigSun * (s2SunDir * s2Rig[13].w); float fp = length(s2RigSun[0]) * s2Rig[13].w * .12; \
  float fe = (fc.x > 0. && fc.y > 0. && fc.x < 1. && fc.y < 1.) ? .25 * (S2_FACE_TAP(1., .4) + S2_FACE_TAP(-1., -.4) + S2_FACE_TAP(-.4, 1.) + S2_FACE_TAP(.4, -1.)) : 1.; \
  s2SunVis = mix(s2SunVis, mix(1., fs * fe, s2Rig[13].y), s2RigIn * s2RigW * s2Rig[13].x); } }
#endif
` : ''}
#define S2_LAMP_HOOK directLight.color *= s2RigK.y; ${cast ? 'cRaw *= s2RigK.y;' : ''}
#define S2_RIG_SUN directLight.color *= s2RigK.x; s2SunFull *= s2RigK.x; ${cast ? 'cRaw *= s2RigK.x;' : ''}
#define S2_AMB_HOOK irradiance *= s2RigK.z; iblIrradiance *= s2RigK.z;
#define S2_SPEC_HOOK radiance *= mix(1., s2RigK.z, .6);
#define S2_RIG_HOOK if (s2RigW > 0.) { ${cast ? 'cRaw = vec3(0.); cShadow = 1.;' : ''} \
  vec3 kd = normalize((viewMatrix * vec4(s2Rig[1].xyz, 0.)).xyz); \
  vec3 kc = mix(s2Rig[2].rgb, s2Rig[3].rgb, s2RigV) * s2RigW * PI; \
  vec3 rel = vS2W - s2Rig[0].xyz; \
  kc *= 1. - s2Rig[2].w * smoothstep(.15, 1., -rel.y / s2Rig[3].w); \
  ${eye ? 'kd = normalize(mix(kd, geometryViewDir + vec3(0., .25, 0.), .45));' : 'if (dot(kc, kc) > 1e-6 && dot(nonPerturbedNormal, kd) > -.6) s2RigSh = s2RigShadow(vS2W, inverseTransformDirection(nonPerturbedNormal, viewMatrix), s2Rig[4].w);'} \
  ${cast ? 'cRaw = kc; cShadow = s2RigSh;' : ''} \
  directLight.direction = kd; directLight.color = kc * s2RigSh; directLight.visible = true; \
  ${eye ? '' : 'float kr = material.roughness; material.roughness = max(kr, .32); vec3 ks = reflectedLight.directSpecular;'} \
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); \
  ${eye ? '' : 'material.roughness = kr; reflectedLight.directSpecular = ks + min((reflectedLight.directSpecular - ks) * .8, kc * .6 + .02);'} \
  ${cast ? 'cRaw = vec3(0.); cShadow = 1.;' : ''} \
  vec3 fd = normalize((viewMatrix * vec4(s2Rig[4].xyz, 0.)).xyz); \
  float fw = saturate(dot(geometryNormal, fd) * .55 + .45); \
  reflectedLight.indirectDiffuse += mix(s2Rig[5].rgb, s2Rig[6].rgb, s2RigV) * fw * fw * 1.3 * s2RigW * ${eye ? '1.' : 's2FillK'} * (material.diffuseColor + material.specularColor * metalnessFactor * .3); \
}
`;

// Sets up the rig for this pixel. Needs the sun's shadow map, so it is expanded in place.
export const RIG_BEGIN = eye => (eye ? '#define S2_RIG_EASE s2RigK.xyz = max(s2RigK.xyz, vec3(.6, .8, .9));' : '#define S2_RIG_EASE') + /* glsl */`
#define S2_LIGHT_PRE { \
  if (s2Rig[1].w > 0.) { \
    vec3 rd = vS2W - s2Rig[0].xyz; rd.y *= .5; \
    s2RigW = s2Rig[1].w * (1. - smoothstep(s2Rig[0].w, s2Rig[0].w * 1.8, length(rd))); \
  } \
  if (s2RigW > 0.) { \
    S2_RIG_PROBE \
    s2RigK = mix(vec4(1.), mix(s2Rig[9], s2Rig[10], s2RigV), s2RigW); S2_RIG_EASE \
  } \
}
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0 && !defined( SHADOWMAP_TYPE_PCF )
#define S2_RIG_TAP(x, y) step(pc.z, textureLod(directionalShadowMap[0], pc.xy + vec2(x, y) * sp, 0.).r)
#define S2_RIG_PROBE { vec3 pc = vDirectionalShadowCoord[0].xyz / vDirectionalShadowCoord[0].w + s2RigSun * (s2Rig[0].xyz + s2Rig[11].xyz - vS2W); \
  float sp = length(s2RigSun[0]) * s2Rig[3].w * .5; \
  if (pc.x > 0. && pc.y > 0. && pc.x < 1. && pc.y < 1. && pc.z < 1.) s2RigV = .2 * (S2_RIG_TAP(0., 0.) + S2_RIG_TAP(1., .3) + S2_RIG_TAP(-1., -.3) + S2_RIG_TAP(-.3, 1.) + S2_RIG_TAP(.3, -1.)); }
#else
#define S2_RIG_PROBE
#endif
`;

// After the lights: bounce, rim and what is left of the loose fill.
export const RIG_POST = eye => /* glsl */`
  float loose = 1. - s2RigW;
  if (loose > 0.) {
    // away from the subject: a gentler fill from the side the light comes from
    vec3 fd = normalize(s2Rig[12].xyz);
    float fl = saturate(dot(normal, fd) * .8 + .2);
    reflectedLight.indirectDiffuse += (alb + material.specularColor * metalnessFactor * .25) * s2Fill * fl * fl * s2FillK * mix(.5, 1., s2Occ) * loose * s2Rig[7].w;
  }
  ${eye ? `float glint = smoothstep(.985, .995, dot(reflect(-V, nonPerturbedNormal), normalize(vec3(-.4, .5, .75))));
  reflectedLight.directSpecular += (s2Fill * 6. + s2Ambient * 2. + .15) * glint * s2FillK;` : `
  vec3 rimAlb = (.3 + alb * 1.8 + material.specularColor * .5) * s2RimK * mix(.4, 1., s2Occ);
  if (loose > 0.) {
    vec3 sv = normalize((viewMatrix * vec4(s2SunDir, 0.)).xyz);
    float rim = smoothstep(.45, 1., 1. - nv); rim *= rim;
    float sideK = .3 + .7 * saturate(dot(normal, sv) * .8 + .5);
    float back = .7 + 1. * saturate(-dot(V, sv));
    reflectedLight.directDiffuse += s2Rim * rim * sideK * back * rimAlb * saturate(wN.y * .6 + .8) * loose * s2Rig[8].w;
  }
  if (s2RigW > 0.) {
    // an edge of light only where the surface turns toward the lamp behind
    vec3 rv = normalize((viewMatrix * vec4(s2Rig[7].xyz, 0.)).xyz);
    vec3 rn = normalize(mix(nonPerturbedNormal, normal, .5));
    float facing = saturate(dot(rn, rv) * 1.4 - .05), edge = 1. - saturate(dot(rn, V));
    float rim = smoothstep(.5, 1., edge); rim *= rim;
    float low = 1. - .6 * smoothstep(.3, 1.2, (s2Rig[0].y - vS2W.y) / s2Rig[3].w);
    reflectedLight.directDiffuse += s2Rig[8].rgb * (rim * 1.5 + .08) * facing * (.16 + alb * 1.7 + material.specularColor * .4) * s2RimK * mix(.4, 1., s2Occ) * s2RigW * s2RigK.w * low * saturate(wN.y * .5 + .9);
  }`}
`;

const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
const flick = t => 0.5 * Math.sin(t * 11) * Math.sin(t * 7.3 + 1) + 0.4 * Math.sin(t * 3.1 + 2);

// Where a figure's eyes are drawn and which way its face looks.
export function headOf(a, e, out = {}) {
  const fig = e.fig || e, root = fig.root, sc = root.scale?.x || 1, h = (fig.height ? fig.height * sc : a.height) || 1.8;
  const b = fig.all || fig.bones || {}, at = out.at ||= [0, 0, 0], face = out.face ||= [0, 0, 1];
  const eyes = e.an?.eyes;
  if (eyes && Number.isFinite(eyes[0])) { at[0] = eyes[0]; at[1] = eyes[1]; at[2] = eyes[2]; }
  else if (b.eye_l?.isObject3D && b.eye_r?.isObject3D) b.eye_l.getWorldPosition(tmp).add(b.eye_r.getWorldPosition(tmp2)).multiplyScalar(0.5).toArray(at);
  else if (b.head?.isObject3D) { b.head.getWorldPosition(tmp); tmp.y += h * 0.06; tmp.toArray(at); }
  else { const p = a.eye || a.pos || root.position.toArray(); at[0] = p[0]; at[1] = p[1] + (a.eye ? 0 : h * 0.85); at[2] = p[2]; }
  const yaw = a.yaw ?? root.rotation.y;
  face[0] = Math.sin(yaw); face[1] = 0; face[2] = Math.cos(yaw);
  if (b.head?.isObject3D) {
    b.head.updateWorldMatrix(true, false);
    const m = b.head.matrixWorld.elements, l = Math.hypot(m[8], m[10]);
    if (l > 0.3 * Math.hypot(m[8], m[9], m[10])) { face[0] = m[8] / l; face[2] = m[10] / l; }
  }
  out.h = h; out.size = (fig.body?.faceSize ? fig.body.faceSize * sc : h * 0.2);
  return out;
}

export class ShotRig {
  constructor(renderer) {
    this.r = renderer; this.w = 0; this.cur = null; this.held = null; this.shot = null; this.over = undefined; this.plan = null; this.subject = null;
    this.heads = new WeakMap(); this.list = []; this.lamps = []; this.size = 0; this.amb = null;
    this.proxy = new THREE.Scene(); this.proxy.matrixWorldAutoUpdate = false;
    this.proxy.overrideMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
    this.rt = null; this.casters = [];
  }
  setTier(q) {
    this.q = q; this.rt?.dispose(); this.rt = null; this.size = q.faceShadow || 0; RIG_U.s2RigMap.value = null;
    if (this.size) {
      this.rt = new THREE.WebGLRenderTarget(this.size, this.size, { format: THREE.RedFormat, depthBuffer: true, generateMipmaps: false });
      this.rt.depthTexture = new THREE.DepthTexture(this.size, this.size, THREE.UnsignedIntType);
      RIG_U.s2RigMap.value = this.rt.depthTexture;
    }
  }
  reset() { this.w = 0; this.cur = null; this.held = null; this.shot = null; this.plan = null; this.subject = null; RIG_U.s2Rig.value[1].w = 0; RIG_U.s2Rig.value[13].x = 0; }

  // f: the frame. o: { L, pool, shadows, env, over, dt, time, cut, calm }
  update(f, cam, o) {
    const g = f.g, R = RIG_U.s2Rig.value, L = o.L, c = g?.cam;
    // loose fill for everyone else leans toward the side the key light is on
    tmp.fromArray(L.dir).transformDirection(cam.matrixWorldInverse);
    const sx = clamp(tmp.x * 2.5, -1, 1);
    this.lean = o.cut || this.lean === undefined ? sx : this.lean + (sx - this.lean) * (1 - Math.exp(-3 * o.dt));
    R[12].x = this.lean * 0.9 + (Math.abs(this.lean) < 0.3 ? -0.5 * (1 - Math.abs(this.lean) / 0.3) : 0); R[12].y = 0.5; R[12].z = 0.45;
    R[7].w = K.rigLooseFill; R[8].w = K.rigLooseRim;

    const own = f.light !== undefined ? f.light : c?.light;
    const spec = mergeLight(...(L.shotLight || []), this.over, own);
    const asked = own !== undefined && own !== null && own !== false;
    const directed = !!c && c.mode !== 'follow' && (c.mode !== 'custom' || g.cine || asked || !!c.subject || !!c.lensed);
    const play = !directed && !(g?.cine && c?.mode !== 'follow');
    let want = spec.off || !f.figs ? 0 : clamp(spec.strength ?? 1, 0, 1.5) * (play && !asked ? clamp(spec.play ?? K.rigPlay) : 1);

    const shot = c ? c.shotState || c.custom || c.mode : null, fresh = o.cut || shot !== this.shot || own !== this.own;
    const snap = o.cut || (fresh && !c?.blendState) || !this.cur;
    this.shot = shot; this.own = own;

    let S = null;
    if (want > 0) {
      const list = this.list; list.length = 0;
      const tan = Math.tan(cam.fov * Math.PI / 360), cp = cam.position;
      for (const [a, e] of f.figs) {
        const fig = e.fig || e; if (!fig?.root?.visible || fig.root.userData.noshade) continue;
        let H = this.heads.get(a); if (!H) this.heads.set(a, H = { id: a });
        H.e = e; H.fig = fig;
        // skip the far crowd cheaply
        const rp = fig.root.position, hh = a.height || 1.8;
        if (Math.hypot(rp.x - cp.x, rp.z - cp.z) > 60 + hh * 20) continue;
        headOf(a, e, H);
        tmp.fromArray(H.at).applyMatrix4(cam.matrixWorldInverse); H.z = -tmp.z; if (H.z < 0.05) continue;
        tmp.applyMatrix4(cam.projectionMatrix); H.off = Math.max(Math.abs(tmp.x), Math.abs(tmp.y) * 0.85);
        const dx = cp.x - H.at[0], dz = cp.z - H.at[2], dl = Math.hypot(dx, dz) || 1; H.face2 = (H.face[0] * dx + H.face[2] * dz) / dl;
        H.seen = H.h / (H.z * 2 * tan);
        H.inFrame = H.off < 1.05 || (Math.abs(tmp.x) < 1.1 && tmp.y > 0 && tmp.y - 2 * H.seen < 0.6);
        list.push(H);
      }
      const who = v => (v == null ? null : typeof v === 'string' ? g?.actor?.(v) || null : v);
      const pick = who(spec.subject);
      if (play && !pick) S = list.find(h => h.id === (c?.target || g?.player)) || null;
      else {
        const seen = list.filter(h => h.inFrame || h.id === pick).map(h => ({ id: h.id, z: h.z, h: h.h, off: h.off, face: h.face2, H: h }));
        S = chooseSubject(seen, { asked: pick, subject: who(c?.subject), speaker: g?.line?.body, held: fresh ? null : this.held, focus: f.focus })?.H || null;
      }
      // figures too small in frame keep the light of the set
      if (S && !asked && !play) want *= clamp((S.seen - K.rigMinSeen) / K.rigMinSeen);
    }
    if (!S) want = 0;
    const rate = snap ? 1 : 1 - Math.exp(-K.rigRate * o.dt);
    this.w += (Math.min(want, 1) - this.w) * (snap ? 1 : 1 - Math.exp(-K.rigFadeRate * o.dt));
    if (!S || want <= 0) { if (this.w < 0.01 || snap) { this.w = 0; this.cur = null; this.held = null; this.plan = null; this.subject = null; } R[1].w = this.w; return; }
    this.held = this.subject = S.id;

    // lamps around the subject
    const lamps = this.lamps; lamps.length = 0;
    for (const s of o.pool.slots) {
      const l = s.lamp, P = s.l; if (!l || P.intensity <= 0) continue;
      const e = { id: l.id, pos: [P.position.x, P.position.y, P.position.z], color: [P.color.r, P.color.g, P.color.b], intensity: l.intensity * l.w * (l.veil ?? 1) * (l.fixedGain ? 1 : o.pool.gain), range: P.distance, decay: P.decay, kind: l.def.kind || l.def.type, flicker: l.flicker };
      if (s.spot) { e.aim = tmp.subVectors(P.target.position, P.position).normalize().toArray(); e.angle = P.angle; }
      lamps.push(e);
    }
    const locate = v => { try { const w = g.locate(v); return w.actor ? w.actor.eye : [w.pos[0], w.pos[1] + 1.8, w.pos[2]]; } catch { return null; } };
    const plan = this.plan = planLight({ L, at: S.at, cam: cam.position.toArray(), face: S.face, lamps, spec, was: snap ? null : this.cur, play, locate, amb: this.amb?.(S.at) || null });

    // companions in the same shot share the light
    let reach = Math.max(S.h * 0.9, S.size * 3);
    if (!play) for (const h of this.list) if (h !== S && h.inFrame && Math.abs(h.z - S.z) < Math.max(2.5, S.z * 0.5)) reach = Math.max(reach, Math.min(Math.hypot(h.at[0] - S.at[0], h.at[2] - S.at[2]) + h.h * 0.5, Math.max(6, S.h * 3)));
    const radius = spec.radius ?? (play ? Math.max(8, S.h * 5) : reach);

    const flat = [plan.dir, plan.fillDir, plan.rimDir, plan.shade.keyC, plan.lit.keyC, plan.shade.fillC, plan.lit.fillC, plan.rimC,
      [plan.shade.sunK, plan.shade.lampK, plan.shade.ambK], [plan.lit.sunK, plan.lit.lampK, plan.lit.ambK], [radius, plan.shadow, plan.soft], [plan.falloff, S.size, S.h]];
    if (snap || !this.cur) this.cur = { v: flat.map(v => [...v]), at: [...S.at] };
    else {
      const C = this.cur, slow = 1 - Math.exp(-K.rigTurnRate * o.dt);
      flat.forEach((v, i) => { for (let j = 0; j < 3; j++) C.v[i][j] += (v[j] - C.v[i][j]) * (i < 3 ? slow : rate); });
      const jump = Math.hypot(S.at[0] - C.at[0], S.at[1] - C.at[1], S.at[2] - C.at[2]);
      const k = jump < S.h * 0.5 ? 1 : rate;
      for (let j = 0; j < 3; j++) C.at[j] += (S.at[j] - C.at[j]) * k;
    }
    const C = this.cur; C.dir = C.v[0]; C.lamp = plan.lamp;
    const [kd, fd, rd, k0, k1, f0, f1, rc, s0, s1, [rad, sh, soft], [fall, size, h]] = C.v;
    const boost = Math.max(1, want), fl = (plan.flicker ? 1 + flick(o.time) * plan.flicker * (o.calm ?? 1) : 1) * boost;
    const set = (i, v, w, k = 1) => R[i].set(v[0] * k, v[1] * k, v[2] * k, w);
    set(0, C.at, rad); set(1, kd, this.w); set(2, k0, fall, fl); set(3, k1, Math.max(h * 0.75, size * 3), fl);
    set(5, f0, soft); set(6, f1, this.size || 1); set(7, rd, K.rigLooseFill); set(8, rc, K.rigLooseRim, boost);
    set(9, s0, 1); set(10, s1, plan.lit.rimK);

    // ask the sun's shadow map just clear of the head
    const sun = o.shadows.sun, clear = Math.max(size * 1.6, h * 0.35);
    R[11].set(L.dir[0] * clear, L.dir[1] * clear, L.dir[2] * clear, 0);
    if (sun.castShadow) { if (sun.shadow.needsUpdate && sun.shadow.map) sun.shadow.updateMatrices(sun); RIG_U.s2RigSun.value.setFromMatrix4(sun.shadow.matrix); }

    // a sharp shadow of its own for whichever light models the face: the rig's key or the sun
    let cast = 0, face = 0;
    if (this.rt && sh > 0 && !play && S.seen > 0.25) {
      const view = S.z * Math.tan(cam.fov * Math.PI / 360);
      const half = clamp(Math.max(size * 1.8, Math.min(view * 1.25, h * 0.6)), 0.25, 30);
      const keyE = Math.max(luma(k0), luma(k1)), sunE = sun.castShadow ? luma(L.sun) / Math.PI * s1[0] : 0;
      const forSun = S.seen > 0.5 && sunE > 0.05 && sunE > luma(k1) * (this.forSun && !snap ? 0.8 : 1.2) && luma(k0) < sunE * 2;
      this.forSun = forSun;
      if (forSun) { face = sh; this.drawShadow(C.at, L.dir, half, size, S); }
      else if (keyE > 0.01) { cast = sh * 0.92; this.drawShadow(C.at, kd, half, size, S); }
    }
    R[13].x = face; R[13].y = L.shadow; R[13].w = Math.max(h * 0.7, size * 3);
    set(4, fd, cast);
  }

  drawShadow(at, dir, half, size, S) {
    const cam = this.cam, depth = half * 3 + 1;
    tmp.fromArray(at); tmp.y -= Math.min(half * 0.35, size * 1.5);
    tmp2.fromArray(dir).normalize();
    cam.left = cam.bottom = -half; cam.right = cam.top = half; cam.near = 0.05; cam.far = depth + half * 2;
    cam.position.copy(tmp).addScaledVector(tmp2, depth); cam.up.set(0, Math.abs(tmp2.y) > 0.98 ? 0 : 1, Math.abs(tmp2.y) > 0.98 ? 1 : 0); cam.lookAt(tmp);
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    RIG_U.s2RigM.value.multiplyMatrices(BIAS, cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    const range = cam.far - cam.near, texel = 2 * half / this.size;
    RIG_U.s2Rig.value[11].w = (texel * 2.5 + size * 0.008) / range;
    RIG_U.s2Rig.value[12].w = 1 / (2 * half); RIG_U.s2Rig.value[13].z = 1 / range;
    const kids = this.casters; kids.length = 0;
    for (const h of this.list) {
      // only the subject and those touching it; nobody off screen throws the face into darkness
      if (h !== S && (!h.inFrame || Math.hypot(h.at[0] - at[0], h.at[1] - at[1], h.at[2] - at[2]) > Math.max(S.h, h.h) * 0.45)) continue;
      h.fig.root.updateMatrixWorld();
      h.fig.root.traverseVisible(n => {
        if (!n.isMesh || !n.castShadow || n.userData.fur || n.isInstancedMesh || n.customDepthMaterial) return;
        const m = n.material; if (!m || m.transparent || Array.isArray(m)) return;
        kids.push(n);
      });
    }
    const r = this.r, prev = r.getRenderTarget(), ac = r.autoClear, sm = r.shadowMap.autoUpdate;
    this.proxy.children = kids;
    r.autoClear = true; r.shadowMap.autoUpdate = false;
    r.setRenderTarget(this.rt); r.render(this.proxy, cam);
    r.setRenderTarget(prev); r.autoClear = ac; r.shadowMap.autoUpdate = sm;
    this.proxy.children = []; kids.length = 0;
  }
}
