// gl materials for characters, built on the hooks of render's lit().
import * as THREE from '../../three.gl.js';
import { registerMaterial } from '../../core/engine.js';
import { BONE } from '../../core/rig.js';
import { luminance } from '../../core/lighting.js';
import { T } from '../tuning.js';
import { scatterTable, LUT_W, LUT_H, STATE_SLOTS, makeMeter, meter } from '../shade.js';
import * as G from './glsl.js';
import { faceRelief } from '../relief.js';

const v4 = (x = 0, y = 0, z = 0, w = 0) => ({ value: new THREE.Vector4(x, y, z, w) });
const v3 = (c = [0, 0, 0]) => ({ value: new THREE.Vector3(c[0], c[1], c[2]) });
const tex = t => ({ value: t });
const _p = new THREE.Vector3(), _f = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _h = new THREE.Vector3();

// One depth map per loaded head, shared by every figure made from it.
function reliefOf(fig, part) {
  const a = fig?.asset; if (!a || !part?.attributes?.position) return null;
  if (a.relief === undefined) {
    const r = faceRelief(a.parts.filter(p => p === part || p.name === 'eyes' || p.name === 'body'), fig.bindOf('eyeL').toArray());
    if (r) {
      const h = new Uint16Array(r.data.length); for (let i = 0; i < h.length; i++) h[i] = THREE.DataUtils.toHalfFloat(r.data[i]);
      const t = new THREE.DataTexture(h, r.n, r.n, THREE.RGFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
      a.relief = { tex: t, box: r.box, z: r.z };
    } else a.relief = null;
  }
  return a.relief;
}

// Lid edges for packs that carry only the extent of the opening.
function lidArc([x0, x1, top, bot]) {
  const uc = THREE.MathUtils.clamp(-x0 / (x1 - x0), 0.1, 0.9), mid = bot + (top - bot) * 0.25, T_ = [], B_ = [];
  for (let i = 1; i <= 8; i++) { const u = i / 9, a = Math.pow(Math.sin(Math.PI / 2 * (u < uc ? u / uc : (1 - u) / (1 - uc))), 0.7); T_.push(mid + (top - mid) * a); B_.push(mid + (bot - mid) * a); }
  return [T_, B_];
}

function blank(r, g, b) { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t; }

// Uniforms shared by every material of one figure.
function figureState(fig) {
  const U = { cS0: v4(), cS1: v4(), cS2: v4(0, 0, fig?.height || 1.75, ((fig?.seed || 1) % 97) * 0.37), cGain: v4(1, 1, 1, 1), cKey: v4(0, 1, 0, 0), cKeyC: v4(0, 0, 0, 1),
    cFill: v4(0, 0, 1, 0), cFillC: v4(), cRimC: v4(), cTot: v4(1, 1, 1, 0), cFlashC: v3([1, 0.9, 0.8]), cHoloC: v3([0.3, 0.7, 1]), cDissC: v3([1, 0.5, 0.15]),
    cS3: v4(), cS4: v4(), cS5: v4(), cGlowC: v3([1, 0.55, 0.2]), cShimC: v3([0.75, 0.8, 1]), cTintC: v3([1, 1, 1]), cEyeO: v3(), cEyeG: v3(),
    cWrL: v4(), cWrR: v4(), cWrC: v4(), cBlink: { value: new THREE.Vector2() }, cFwd: v3([0, 0, 1]), cHead: v4(), cHeadR: { value: new THREE.Matrix3() }, cM: v4(T.mouthDirect, T.mouthLight), cEyeL: { value: new THREE.Matrix3() }, cEyeR: { value: new THREE.Matrix3() }, cEyeP: v4(0.32, 1, 0, 0) };
  const S = [U.cS0.value, U.cS1.value, U.cS2.value, U.cS3.value, U.cS4.value, U.cS5.value];
  const C = { flashColor: U.cFlashC, hologramColor: U.cHoloC, dissolveColor: U.cDissC, glowColor: U.cGlowC, shimmerColor: U.cShimC, tintColor: U.cTintC, eyeColor: U.cEyeO, eyeGlowColor: U.cEyeG };
  const skin = fig?.meta?.skin || [0.5, 0.3, 0.2];
  return { U, S, meter: makeMeter(), tone: luminance(...skin), t: 0, sample: null, white: 1,
    set(n, v) { const s = STATE_SLOTS[n]; if (s) S[s[0]].setComponent(s[1], +v || 0); else if (C[n]) { if (v) C[n].value.set(v[0], v[1], v[2]); else if (n === 'eyeGlowColor') C[n].value.set(0, 0, 0); } } };
}

export async function setup(engine) {
  const lit = engine.impl?.lit;
  if (!lit) return { families: [], make() { return null; }, setTier() {}, dispose() {} };
  const lut = new THREE.DataTexture(scatterTable(T.scatterWidth), LUT_W, LUT_H); lut.magFilter = lut.minFilter = THREE.LinearFilter; lut.needsUpdate = true;
  const grey = blank(128, 128, 128), none = blank(255, 128, 255);
  const states = new WeakMap();
  const stateOf = fig => { if (!fig) return figureState(null); let s = states.get(fig); if (!s) states.set(fig, (s = figureState(fig))); return s; };
  const repeat = t => { if (t && t.wrapS !== THREE.RepeatWrapping) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; } return t; };

  const INSPECT = { albedo: 1, normal: 2, rough: 3, ao: 4, diffuse: 5, specular: 6, clay: 7, shadow: 8 }[T.inspect] || 0;
  const GAIN = `\ndiffuse *= cGain.rgb; specular *= cGain.rgb;`;
  const seen = INSPECT ? { 1: 'color = s.albedo * 0.8;', 2: 'color = s.N * 0.4 + 0.4;', 3: 'color = vec3(s.rough) * 0.6;', 4: 'color = vec3(cSeen.x) * 0.6;', 5: 'color = cSeenD;', 6: 'color = cSeenS;', 8: 'color = vec3(cSeen.y) * 0.6;' }[INSPECT] || '' : '';
  const OWN = `kit_char = false;`;   // cast applies its own fill and rim

  function build(kind, p, st, fig, part) {
    const U = { ...st.U }, defs = INSPECT ? { C_INSPECT: INSPECT } : {};
    let m, h;
    const std = (o = {}) => { const x = new THREE.MeshStandardMaterial({ roughness: p.roughness ?? 0.5, metalness: 0, ...o }); if (Array.isArray(p.color)) x.color.setRGB(...p.color); return x; };
    if (kind === 'head' || kind === 'body') {
      const avg = p.avg || [0.5, 0.3, 0.2], deep = 1 - THREE.MathUtils.smoothstep(luminance(...avg), 0.06, 0.3);
      const maps = kind === 'head' ? !!p.maskMap : !!p.bodyMap;
      if (maps) defs.C_MAPS = 1; if (maps && p.bodyColorMap) defs.C_BODYC = 1; if (p.wrinkleMap) defs.C_WRINKLE = 1;
      const mark = !!part?.attributes?.mark; if (mark) defs.C_MARK = 1;
      const npack = kind === 'head' && p.normalPack === 2 && !!p.normalMap; if (npack) defs.C_NPACK = 1;
      m = std(kind === 'head' ? { map: p.map || null, normalMap: npack ? null : p.normalMap || null } : {});
      if (m.normalMap) m.normalScale.set(p.normalK ?? 1, -(p.normalK ?? 1));
      if (npack) U.cNorm = tex(p.normalMap);
      U.cP4 = v4(p.normalK ?? 1, T.microStrength, p.bodyColorK ?? 2, p.wrinkleK ?? 1);
      Object.assign(U, { cLut: tex(lut), cMask: tex(p.maskMap || none), cDetail: tex(repeat(p.detailMap) || grey), cWrinkle: tex(p.wrinkleMap || grey), cBody: tex(p.bodyMap || grey), cBodyN: tex(p.bodyNormalMap || grey), cBodyC: tex(p.bodyColorMap || grey),
        cAvg: v4(avg[0], avg[1], avg[2], deep), cP: v4(T.detail * (p.detail ?? 1), T.wrinkle * (p.wrinkle ?? 1), T.scatter * (p.scatter ?? 1), T.specular),
        cP2: v4(T.transmission, T.fuzz * (kind === 'body' ? 0.7 : 1), T.normalStrength, T.detailScale), cP3: v4(T.specSecondary, T.specSecondaryRough, T.cavity, p.relief ?? 1), cTrans: v3(T.transmissionColor), cScalp: v4(), cScalpMap: tex(p.scalpMap || none) });
      const rel = kind === 'head' && maps && T.faceShadow > 0 && (fig?.cast?.tier?.skin ?? 0) >= 2 ? reliefOf(fig, part) : null;
      if (rel) { defs.C_RELIEF = fig.cast.tier.skin >= 3 ? 10 : 6; U.cRelief = tex(rel.tex); U.cReliefB = v4(...rel.box); U.cReliefK = v3([T.faceShadow, T.faceShadowSoft, rel.z]); }
      h = { pars: G.SKIN_PARS, surface: (kind === 'head' ? G.SKIN_HEAD : G.SKIN_BODY) + G.SKIN_COMMON + G.FX_SURF, direct: G.SKIN_DIRECT + GAIN, indirect: G.SKIN_INDIRECT, samplers: (rel ? 6 : 5) + (npack ? 1 : 0), backLight: true };
      if (mark) { h.vertexPars = 'attribute float mark; varying float vMark;'; h.vertex = 'vMark = mark;'; }
    } else if (kind === 'mouth') {
      m = std({ map: p.map || null });
      h = { pars: 'uniform vec4 cM;', surface: '', direct: G.MOUTH_DIRECT + GAIN, indirect: G.MOUTH_INDIRECT, samplers: 1 };
    } else if (kind === 'eye') {
      m = std(); const c = fig ? fig.bindOf('eyeL') : new THREE.Vector3(0.03, 1.6, 0.1); st.white = p.white ?? 1; U.cEyeP.value.y = st.white;
      Object.assign(U, { cEye: tex(p.eyeMap), cIris: v3(p.iris), cIris2: v3(p.iris2 || p.iris), cEyeC: v3([c.x, c.y, c.z]), cLids: v4(...(p.lids || [-0.7, 0.85, 0.25, -0.37])), cEyeQ: v4(T.irisDepth, T.eyeOcclusion, p.age || 0, T.catchlight) });
      const [ct, cb] = p.lidCurve || lidArc(p.lids || [-0.7, 0.85, 0.25, -0.37]), V4 = a => [new THREE.Vector4(a[0], a[1], a[2], a[3]), new THREE.Vector4(a[4], a[5], a[6], a[7])];
      const ir = p.iris || [0.05, 0.03, 0.02];
      Object.assign(U, { cLidT: { value: V4(ct) }, cLidB: { value: V4(cb) }, cEyeS: v4(p.irisSize || 0.42, !p.irisSize ? 0 : THREE.MathUtils.smoothstep(ir[0] / Math.max(ir[2], 1e-3), 1.6, 2.6) * (1 - THREE.MathUtils.smoothstep(luminance(...ir), 0.08, 0.16)), 0, 0) });
      st.eyeS = U.cEyeS.value;
      h = { vertexPars: G.EYE_VPARS, vertex: G.EYE_VERT, pars: G.EYE_PARS, surface: G.EYE_SURF, direct: G.EYE_DIRECT + GAIN, indirect: G.EYE_INDIRECT, samplers: 1 };
    } else if (kind === 'tear') {
      m = std({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
      h = { pars: G.TEAR_PARS, surface: G.TEAR_SURF, direct: G.TEAR_DIRECT, indirect: G.TEAR_INDIRECT, output: G.TEAR_OUT, samplers: 0, noFx: true };
    } else if (kind === 'lash') {
      m = std({ transparent: true, depthWrite: false, side: THREE.DoubleSide }); Object.assign(U, { cTex: tex(p.lashMap), cL: v4(p.depth ?? 1) });
      h = { pars: G.LASH_PARS, surface: G.LASH_SURF, direct: G.LASH_DIRECT + GAIN, indirect: G.LASH_INDIRECT, samplers: 1 };
    } else if (kind === 'groom') {
      m = std({ side: THREE.DoubleSide }); Object.assign(U, { cTex: tex(p.strandMap), cShell: tex(repeat(p.shellMap) || grey), cG: v4(p.coil ? 0.3 : 1) });
      h = { vertexPars: G.GROOM_VPARS, vertex: G.GROOM_VERT, pars: G.GROOM_PARS, surface: G.GROOM_SURF + G.FX_SURF, direct: G.GROOM_DIRECT + GAIN, indirect: G.GROOM_INDIRECT, samplers: 2, backLight: true,
        shadowPars: 'uniform sampler2D cTex; varying vec4 vAux;', shadow: G.GROOM_SHADOW };
    } else if (kind === 'garment') {   // plain clothing cast supplies itself
      m = std({ vertexColors: true, side: THREE.DoubleSide });
      Object.assign(U, { cTex: tex(repeat(p.clothMap) || grey), cTop: v4(), cBot: v4(), cCl: v4((fig?.height || 1.7) / 1.7, p.clothMap ? T.clothFolds : 0) });
      h = { vertexPars: G.CLOTH_VPARS, vertex: G.CLOTH_VERT, pars: G.CLOTH_PARS, surface: G.CLOTH_SURF + G.FX_SURF, direct: G.CLOTH_DIRECT + GAIN, indirect: G.CLOTH_INDIRECT, samplers: 1 };
    } else {
      m = std({ map: p.map || null, vertexColors: !!p.vertexColors, side: p.doubleSide ? THREE.DoubleSide : THREE.FrontSide });
      h = { pars: '', surface: G.FX_SURF, direct: 'kitBRDF(s, l, diffuse, specular);', indirect: 'kitAmbient(s, i, diffuse, specular);', samplers: 0, plain: true };
    }
    if (INSPECT) {
      h.pars += '\nvec3 cSeenD = vec3(0.0), cSeenS = vec3(0.0); vec2 cSeen = vec2(1.0);\n';
      if (INSPECT === 7) h.surface += '\ns.albedo = vec3(0.4);';
      h.direct = 'vec3 d0 = diffuse, s0 = specular;\n' + h.direct + '\ncSeenD += diffuse - d0; cSeenS += specular - s0; if (l.type == KIT_SUN) cSeen.y = l.shadow' + (defs.C_RELIEF ? ' * fv;' : ';');
      h.indirect += '\ncSeenD += diffuse; cSeenS += specular; cSeen.x = i.ao;';
    }
    lit(m, { key: 'cast-' + kind, defines: defs, uniforms: U, vertexPars: G.VERT_PARS + (h.vertexPars || ''), vertex: G.VERT + (h.vertex || ''), pars: G.COMMON + h.pars,
      surface: G.FX_CUT + h.surface + (h.noFx ? '' : G.FX_TINT), direct: h.direct, indirect: h.indirect + (h.plain ? '' : GAIN + OWN), output: h.noFx ? h.output : G.FX_OUT + seen,
      shadowPars: h.shadowPars, shadow: h.shadow, samplers: h.samplers, character: true, backLight: !!h.backLight });
    if (p.avg) m.userData.avg = p.avg;
    m.name = 'cast-' + kind;
    const kit = m.userData.kit, base = kit.setLight;
    kit.set = (n, v) => { st.set(n, v); return kit; };
    kit.get = n => { const s = STATE_SLOTS[n]; return s ? st.S[s[0]].getComponent(s[1]) : undefined; };
    if (p.scalpMap) kit.setScalp = o => { if (o?.color) U.cScalp.value.set(o.color[0], o.color[1], o.color[2], o.amount); else if (o) U.cScalp.value.w = o.amount; else U.cScalp.value.w = 0; };
    if (U.cTop) kit.setCover = (a, b) => { for (const [u, c] of [[U.cTop, a], [U.cBot, b]]) c ? u.value.set(c[0], c[1], c[2], 1) : u.value.set(0, 0, 0, 0); };
    if (fig) kit.setLight = s => { st.sample = s; return kit; }; else kit.setLight = base;
    kit.cast = true;
    return m;
  }

  const kindOf = (family, p) => p.kind || (family === 'eye' ? (p.eyeMap ? 'eye' : null) : family === 'skin' ? (p.vertexColors ? null : p.map ? 'head' : 'body') : null);

  function frame(fig, dt) {
    const st = states.get(fig); if (!st) return;
    const U = st.U, fs = fig.faceState, w = fig.wrinkle;
    U.cWrL.value.fromArray(w[0]); U.cWrR.value.fromArray(w[1]); U.cWrC.value.fromArray(w[2]);
    U.cBlink.value.set(fs.blinkL, fs.blinkR);
    if (st.eyeS) { const g = k => fs.weights?.[k] || 0; st.eyeS.z = Math.min(3, g('eyeSquintL') * 3 + g('cheekSquintL') * 0.7 + g('mouthSmileL') * 0.3) - g('eyeWideL'); st.eyeS.w = Math.min(3, g('eyeSquintR') * 3 + g('cheekSquintR') * 0.7 + g('mouthSmileR') * 0.3) - g('eyeWideR'); }
    _m.makeRotationFromQuaternion(fig.bones[BONE.eyeL].quaternion); U.cEyeL.value.setFromMatrix4(_m);
    _m.makeRotationFromQuaternion(fig.bones[BONE.eyeR].quaternion); U.cEyeR.value.setFromMatrix4(_m);
    // below -1 the pupil closes altogether
    const pu = THREE.MathUtils.clamp((fig.face.pupil || 0) + U.cS4.value.y, -2, 1);
    U.cEyeP.value.set(pu < -1 ? (T.pupilRest - 0.14) * (2 + pu) : T.pupilRest + pu * (pu > 0 ? 0.25 : 0.14), st.white, THREE.MathUtils.clamp(fig.face.tears || 0, 0, 1), Math.sin(fs.gaze.pitch) * 0.6);
    const head = fig.bones[BONE.head]; head.updateWorldMatrix(true, false);
    _p.setFromMatrixPosition(head.matrixWorld); head.getWorldQuaternion(_q); _f.set(0, 0, 1).applyQuaternion(_q);
    U.cFwd.value.copy(_f); U.cHeadR.value.setFromMatrix4(_m.makeRotationFromQuaternion(_q)).transpose(); U.cM.value.z = fs.jaw;
    const hc = fig.meta?.landmarks?.headCenter;
    if (hc) { fig.landmark('headCenter', _h); U.cHead.value.set(_h.x, _h.y, _h.z, (fig.measures?.headWidth || 0.15) * 0.5 * fig.root.scale.x); }
    st.t -= dt;
    const M = st.meter;
    if (st.t <= 0 || M.fresh || engine.fixedStep || st.cut !== fig.cut) {
      if (st.cut !== fig.cut) { M.fresh = true; st.cut = fig.cut; }
      const mode = fig.cast.options.light || 'auto', host = engine.impl.mode?.lighting === 'host';
      const look = mode === 'host' ? null : host ? null : engine.impl.look?.character || { rim: 0.3, fill: 0.15, limit: 1 };
      _p.y += 0.08;
      meter(M, engine, st.sample || engine.lightAt(_p, M.sample), _p, _f, st.tone, T.lightIntervalS, look);
      st.t = T.lightIntervalS;
      U.cGain.value.set(M.gain, M.gain, M.gain, M.level); U.cKeyC.value.set(M.keyCol[0], M.keyCol[1], M.keyCol[2], engine.env.exposureNow || engine.impl.exposure || 1);
      U.cFill.value.set(M.fillDir.x, M.fillDir.y, M.fillDir.z, 0); U.cFillC.value.set(...M.fill, 0); U.cRimC.value.set(...M.rim, 0); U.cTot.value.set(...M.total, 0);
    }
    U.cKey.value.set(M.key.x, M.key.y, M.key.z, engine.time);
  }

  const api = {
    families: ['skin', 'eye'],
    accepts: (family, p) => !!kindOf(family, p) || (family === 'cloth' && !!p.castOwn),
    make(family, p, fig, part) { return build(kindOf(family, p) || (part?.attributes?.aux ? 'garment' : 'cloth'), p, stateOf(fig), fig, part); },
    frame, setTier() {},
    dispose() { lut.dispose(); grey.dispose(); none.dispose(); },
  };
  registerMaterial('gl', 'skin', (p, e) => (e === engine ? api : e.services.cast?.backend)?.make?.('skin', p) || new THREE.MeshStandardMaterial());
  registerMaterial('gl', 'eye', (p, e) => (p.eyeMap ? (e === engine ? api : e.services.cast?.backend).make('eye', p) : e.material('standard', p)));
  return api;
}
