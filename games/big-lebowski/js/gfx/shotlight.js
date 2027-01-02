// Light on the people a shot is about. Driven by v.shot: turns down the flat light of the place on them and keys
// them from the side its nearest lamp, window or fire lies on, with a real shadow across the face, a measured fill
// and a restrained rim. Settings are described in README.md under "Shot lighting".
import * as THREE from './three.js';
import { G, lampU } from './materials.js';
import { insideFor } from './looks.js';
import { hook } from './hooks.js';
import { TUNE } from './tuning.js';
import { RIG_N, rigShader } from './rigshader.js';
import { blocked, windowsOf, joinWindows } from './sources.js';
import { actorLight } from '../cast/shared.js';
import { LIGHT_BASE, LIGHT_PLACES, normLight, mergeLight, framing, chooseSide, keyAngle, keyHeight, balanceFill, hue, mix3, flicker, fromLegacy, clamp, smooth, lum } from './lightset.js';

const RAD = Math.PI / 180, PI = Math.PI;
const V3 = () => new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const _a = V3(), _b = V3(), _c = V3(), _d = V3(), _col = new THREE.Color(), _m = new THREE.Matrix4();
const TAG = Symbol('rig');
const rgb = c => { _col.set(c); return [_col.r, _col.g, _col.b]; };
const col3 = c => (Array.isArray(c) ? c.slice(0, 3) : c?.isColor ? [c.r, c.g, c.b] : rgb(c));
const faceW = c => { const t = clamp(c * 0.5 + 0.5, 0, 1); return 0.03 + 0.77 * t * t * (1.4 - 0.4 * t); };
const atten = (d, cut, decay) => { let k = 1 / Math.max(Math.pow(d, decay), 0.01); if (cut > 0) { const q = clamp(1 - (d / cut) ** 4, 0, 1); k *= q * q; } return k; };

// ---------------------------------------------------------------- per-figure uniforms
const block = () => ({ gfxRig: { value: Array.from({ length: RIG_N }, () => new THREE.Vector4(0, 0, 0, 0)) }, gfxRigM: { value: new THREE.Matrix4() } });
const IDLE = block();
const MAP = { value: null };
const CLASS = { skin: 'skin', body: 'skin', mouth: 'skin', eye: 'eye', hair: 'hair', fur: 'hair', strand: 'hair', brow: 'hair', lens: 'eye', lash: 'cloth', wear: 'cloth', plain: 'cloth' };

function rigOf(root) {
  let R = root[TAG];
  if (!R) {
    R = root[TAG] = { ...block(), on: false, K: {} };
    for (const k of ['skin', 'eye', 'hair', 'groom', 'cloth']) R.K[k] = { value: new THREE.Vector4(1, 1, 1, 1) };
  }
  return R;
}
function rootOf(o) { for (let p = o; p; p = p.parent) if (p.name?.startsWith('fig:') || p.userData?.rig) return p; return null; }

let taps = 0, enabled = false;
const cache = new Map();
const takes = m => !!m.isMeshStandardMaterial && m.userData.rig !== false && (!!m.userData.kind || !!m.userData.rig);
function install() {
  hook({
    name: 'rig',
    key: m => (enabled && takes(m) ? 'r' + taps : ''),
    compile(p, m, r, o) {
      if (!enabled || !takes(m)) return;
      const src = p.fragmentShader; let out = cache.get(src);
      if (out === undefined) { out = rigShader(src, taps); if (cache.size > 200) cache.clear(); cache.set(src, out); }
      if (!out) return;
      const root = rootOf(o), R = root ? rigOf(root) : IDLE, cls = m.defines?.C_STRAND && !m.userData.rig ? 'groom' : CLASS[m.userData.rig] || CLASS[m.userData.kind] || (m.userData.strand ? 'hair' : m.userData.scatter ? 'skin' : 'cloth');
      p.fragmentShader = out;
      p.uniforms.gfxRig = R.gfxRig; p.uniforms.gfxRigM = R.gfxRigM; p.uniforms.gfxRigMap = MAP;
      p.uniforms.gfxRigK = R.K ? R.K[cls] : { value: new THREE.Vector4(1, 1, 1, 1) };
    },
  });
}

// ---------------------------------------------------------------- the cast's own meter
// Read and steered through the uniforms it leaves on a figure. Whatever is missing is left alone.
const METERED = ['uLG0', 'uLG1', 'uLA', 'uLK', 'uLM', 'uLD', 'uLB', 'uLRaw'];
const meterOf = fig => { const u = fig?.lightU; return u && METERED.every(k => u[k]?.value?.isVector4) ? u : null; };

function facePose(f, out, fwd, up) {
  const fig = f.fig || f, B = fig.bones || f.bones, head = B?.head;
  if (!head) { out.setFromMatrixPosition(f.root.matrixWorld); out.y += 1.6; fwd.set(0, 0, 1).transformDirection(f.root.matrixWorld); up.set(0, 1, 0); return out; }
  const m = head.matrixWorld.elements;
  up.set(m[4], m[5], m[6]).normalize(); fwd.set(m[8], m[9], m[10]).normalize();
  const A = fig.lightU?.uAnchor?.value, inv = A && fig.S?.skel?.boneInverses?.[A.w];
  if (inv) out.set(A.x, A.y, A.z).applyMatrix4(inv).applyMatrix4(head.matrixWorld);
  else if (B.eyeL && B.eyeR) { out.setFromMatrixPosition(B.eyeL.matrixWorld).lerp(_d.setFromMatrixPosition(B.eyeR.matrixWorld), 0.5).addScaledVector(up, -0.02).addScaledVector(fwd, -0.03); }
  else out.setFromMatrixPosition(head.matrixWorld).addScaledVector(up, 0.08).addScaledVector(fwd, 0.06);
  return out;
}

const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

export class ShotLight {
  constructor(view) {
    this.v = view;
    const q = view.q;
    this.on = q.mat > 0 && view.sw.light !== 0;
    this.size = q.face || 0; this.tiles = this.size ? (q.mat >= 3 ? 3 : 1) : 0;
    taps = this.size ? (q.mat >= 3 ? 12 : 6) : 0; enabled = this.on; cache.clear(); install();
    this.info = { on: false };
    this.slots = []; this.k = 0; this.n = -1; this.desc = undefined; this.side = 1; this.age = 0; this.legacy = null; this.windows = [];
    this.frame = { toCam: V3(), right: V3(), axis: V3() };
    if (this.size) this.makeShadow();
  }

  // ------------------------------------------------------------ shadow of the key
  makeShadow() {
    const w = this.size * this.tiles, h = this.size, dt = new THREE.DepthTexture(w, h); dt.type = THREE.UnsignedIntType; dt.minFilter = dt.magFilter = THREE.NearestFilter;
    this.map = new THREE.WebGLRenderTarget(w, h, { depthBuffer: true, depthTexture: dt, format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.map.scissorTest = true; MAP.value = dt;
    this.scam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 6);
    this.depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, colorWrite: false });
    this.host = new THREE.Scene(); this.host.matrixWorldAutoUpdate = false;
    const proxy = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3)), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    proxy.frustumCulled = false; this.host.add(proxy); this.casters = [];
    proxy.onBeforeRender = (r, s, cam) => {
      for (const o of this.casters) {
        const m = o.customDepthMaterial || this.depth;
        o.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse, o.matrixWorld);
        o.onBeforeShadow?.(r, o, cam, cam, o.geometry, m, null);
        r.renderBufferDirect(cam, null, o.geometry, m, o, null);
      }
    };
  }
  drawShadow(slot, i, radius, dir = slot.dir, soft = slot.soft) {
    const r = this.v.r, cam = this.scam, R = slot.R, U = R.gfxRig.value;
    _a.copy(slot.at).addScaledVector(slot.axis, -radius * 0.3);
    cam.left = cam.bottom = -radius; cam.right = cam.top = radius; cam.near = 0.1; cam.far = 4; cam.updateProjectionMatrix();
    cam.position.copy(_a).addScaledVector(dir, 2); cam.up.set(0, 1, 0); if (Math.abs(dir.y) > 0.98) cam.up.set(0, 0, 1);
    cam.lookAt(_a); cam.updateMatrixWorld(true);
    R.gfxRigM.value.multiplyMatrices(BIAS, cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    this.casters.length = 0;
    slot.f.root.traverseVisible(o => {
      if (!o.isMesh || Array.isArray(o.material)) return;
      const say = o.userData.faceShadow ?? o.material.userData.faceShadow;
      if (say === false) return;
      // geometry shaped in a hand-written shader casts only through a depth material of its own
      if (o.material.isShaderMaterial && !o.customDepthMaterial) return;
      // spectacle frames are too fine for the set's shadow map and belong in this one
      if (say || ((o.castShadow || o.customDepthMaterial || o.name === 'glassesFrame') && !o.material.transparent)) this.casters.push(o);
    });
    const x = i * this.size;
    this.map.viewport.set(x, 0, this.size, this.size); this.map.scissor.set(x, 0, this.size, this.size);
    const prev = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false;
    r.setRenderTarget(this.map); r.clear(true, true, false); r.render(this.host, cam);
    r.setRenderTarget(prev); r.autoClear = ac; this.casters.length = 0;
    const texel = (2 * radius) / this.size;
    U[9].set(i / this.tiles, 1 / this.tiles, Math.max(1.5 / this.size, (TUNE.lightSoftM * soft) / (2 * radius)), Math.max(TUNE.lightBiasM, texel * 2) / 3.9);
    U[10].x = Math.max(0.002, texel * 2.5); U[10].y = this.size;
  }

  // ------------------------------------------------------------ scene
  load(groups) { this.windows = this.v.indoor ? joinWindows(windowsOf(groups)) : []; }
  clear() { this.release(); this.k = 0; this.n = -1; this.desc = undefined; this.legacy = null; this.windows = []; this.who = null; this.stage = null; this.spare = null; this.info = { on: false }; }
  release() { for (const s of this.slots) { s.R.gfxRig.value[0].w = 0; s.R.on = false; } this.slots.length = 0; }

  // The kind of place the shot is in.
  place(m) {
    const v = this.v, L = v.look || {}, I = v.ins;
    if (I) {
      const name = v.opts?.inside || insideFor(v.lookName), car = !!v.flow || /cabin|limo/.test(v.set?.name || '');
      const dark = I.bakeI < 0.8;
      if (car) return dark || L.night ? 'carNight' : 'car';
      if (name === 'lounge') return 'lounge';
      if (name === 'stage') return 'stage';
      if (name === 'fluor' || name === 'lit') return 'even';
      const here = m ? (lum(m.amb) + lum(m.lamps)) * (v.exposure || 1) : 0.3;
      if (name === 'candle' || name === 'moody' || (dark && (this.nearFire || here < TUNE.lightDim))) return 'dim';
      return dark ? 'lamp' : 'day';
    }
    if (L.night) return 'night';
    if (L.lamps || L.sunI < 1.2 && L.sun?.[0] < 12) return 'dusk';
    return L.sunI < 1.8 ? 'overcast' : 'sun';
  }

  // Finds the unshadowed light an older scene hangs beside the camera.
  findLegacy(K, stage) {
    const v = this.v, list = v.extraLights;
    if (!K) return null;
    if (this.legacy && list.includes(this.legacy)) return this.legacy;
    this.legacy = null;
    const named = stage?.fx?.key?.l; if (named && list.includes(named)) return (this.legacy = named);
    if (stage?._ek && list.includes(stage._ek)) return (this.legacy = stage._ek);
    const cam = stage?.pos || v.cam.position;
    for (const l of list) {
      if (l.legacy) return (this.legacy = l);
      if (l.k !== 'fill' || l.off || Math.abs(l.r - (K.r || 7)) > 1e-3 || (K.c && l.c !== K.c)) continue;
      for (const at of [stage?.at, v.shot.head, stage?.shot?.who && stage.headOf?.(stage.shot.who)]) {
        if (!at) continue;
        let dx = cam.x - at.x, dz = cam.z - at.z; const n = Math.hypot(dx, dz) || 1; dx /= n; dz /= n;
        const d = Math.min(K.dist || 2, Math.max(0.8, n)), s = K.side ?? 0.9;
        if (Math.hypot(l.p[0] - (at.x + dx * d - dz * s), l.p[1] - (at.y + (K.up ?? 0.6)), l.p[2] - (at.z + dz * d + dx * s)) < 0.3) return (this.legacy = l);
      }
    }
    return null;
  }

  // ------------------------------------------------------------ measuring
  // The light reaching a face without the rig, as radiance off white.
  measure(P, F, C) {
    const v = this.v, amb = [0, 0, 0], lamps = [0, 0, 0], sun = [0, 0, 0], fill = actorLight.uFill.value;
    const m = { amb, lamps, sun, lean: V3(), day: 0, lamp: 0, steady: 0 };
    if (v.indoor) {
      const vol = v.set?.vol, A = G.uBake.value, B = G.uBake2.value, k = actorLight.uFillK.value;
      let E = [fill.r * PI, fill.g * PI, fill.b * PI];
      if (vol && G.uWear.value.w > 0.5) {
        const [d0, d1] = vol.sample(P.x, P.y, P.z);
        m.day = lum([A.r, A.g, A.b]) * d0; m.lamp = lum([B.r, B.g, B.b]) * d1;
        E = [E[0] + (A.r * d0 + B.r * d1) * k, E[1] + (A.g * d0 + B.g * d1) * k, E[2] + (A.b * d0 + B.b * d1) * k];
        // which way the baked light grows
        const s = 0.8, at = (x, z) => { const q = vol.sample(P.x + x, P.y, P.z + z); return lum([A.r, A.g, A.b]) * q[0] + lum([B.r, B.g, B.b]) * q[1]; };
        const c0 = m.day + m.lamp + 0.05;
        m.lean.set((at(s, 0) - at(-s, 0)) / c0, 0, (at(0, s) - at(0, -s)) / c0);
      }
      const X = G.uProbe.value.w > 0.5 ? [G.uFillL.value.x, G.uFillL.value.y, G.uFillL.value.z] : [G.uProbeE.value.x, G.uProbeE.value.y, G.uProbeE.value.z].map(q => q * PI * G.uAmb.value);
      for (let i = 0; i < 3; i++) amb[i] = (E[i] + X[i]) / PI;
    } else {
      const h = v.hemi.color, e = v.scene.environmentIntensity ?? 1, b = G.uBounce.value, night = v.look?.night;
      const env = night ? [0.02 * e, 0.027 * e, 0.045 * e] : [h.r * e * 0.75, h.g * e * 0.75, h.b * e * 0.75];
      amb[0] = env[0] + (b.r * 0.55) / PI + fill.r * 0.6; amb[1] = env[1] + (b.g * 0.55) / PI + fill.g * 0.6; amb[2] = env[2] + (b.b * 0.55) / PI + fill.b * 0.6;
    }
    for (const l of v.pool) {
      if (!(l.intensity > 0) || l.userData.spill) continue;
      _a.subVectors(l.position, P); const d = _a.length(); if (l.distance > 0 && d > l.distance) continue;
      _a.divideScalar(d || 1); const k = (atten(d, l.distance, l.decay) * l.intensity * faceW(_a.dot(F))) / PI;
      lamps[0] += l.color.r * k; lamps[1] += l.color.g * k; lamps[2] += l.color.b * k;
      if (!l.userData.src?.sweep && l.userData.k !== 'fire' && l.userData.k !== 'candle') m.steady += lum([l.color.r, l.color.g, l.color.b]) * k;
    }
    const s = v.spot;
    if (s.intensity > 0) {
      _a.subVectors(s.position, P); const d = _a.length() || 1; _a.divideScalar(d); _b.subVectors(s.target.position, s.position).normalize();
      const k = (atten(d, s.distance, s.decay) * s.intensity * smooth(Math.cos(s.angle), Math.cos(s.angle * (1 - s.penumbra)), -_a.dot(_b)) * faceW(_a.dot(F))) / PI;
      lamps[0] += s.color.r * k; lamps[1] += s.color.g * k; lamps[2] += s.color.b * k;
    }
    const S = v.sun;
    if (S.intensity > 0.01) { const k = (S.intensity * faceW(v.sunDir.dot(F))) / PI; sun[0] = S.color.r * k; sun[1] = S.color.g * k; sun[2] = S.color.b * k; }
    return m;
  }
  sunVis(P) {
    const v = this.v; if (!(v.sun.intensity > 0.05)) return 0;
    if (!v.q.shadow) return v.indoor ? 0.5 : 1;
    _a.copy(P).addScaledVector(v.sunDir, 0.3);
    return blocked(v.world, _a, v.sunDir, v.indoor ? 25 : 40) ? 0 : 1;
  }

  // Sources that could motivate the key on a face at P.
  sources(P, m, stage) {
    const v = this.v, out = [], I = v.ins, L = v.look || {};
    const add = (p, w, c, kind, l) => {
      const d = V3().set(p[0] - P.x, p[1] - P.y, p[2] - P.z), len = d.length(); if (len < 0.15) return;
      out.push({ d: d.divideScalar(len), len, w, c, kind, l, p });
    };
    const all = (v.set ? v.set.lights : []).concat(v.extraLights);
    for (const l of all) {
      if (l.off || l.muted || l === this.legacy || (l.gate && !l.gate.visible) || !(l.i > 0)) continue;
      if (!l.dyn && !l.gate && l.k === 'lamp' && !I && !L.lamps) continue;
      const d = Math.hypot(l.p[0] - P.x, l.p[1] - P.y, l.p[2] - P.z); if (d > l.r * 1.6) continue;
      const power = l.i * (l.dyn ? 6 : I ? 2.2 * (l.gate ? Math.max(1, v.lightK) : v.lightK) : 2.5 * v.lightK);
      let w = power * atten(Math.max(d, 0.6), l.r * 1.6, 1.6) / PI;
      if (l.k === 'fire') w *= 1.8; else if (l.k === 'candle') w *= 1.3;
      else if (I && !l.dyn && I.bakeI >= 0.8 && I.sun > 0) w *= 0.5; // by day the windows lead
      else if (l.k === 'fill') w *= l.r > 9 ? 0.15 : 0.4; // fills motivate little
      if (l.quiet || l.sweep) continue; // light sweeping past a car is no place to hang a key
      if (w > 1e-4) add(l.p, w, col3(l.c), l.k || 'lamp', l);
    }
    // daylight through the windows
    if (I && this.windows.length) {
      const pane = lampU.uPane.value, pc = [pane.r, pane.g, pane.b], pl = lum(pc);
      if (pl > 0.25) {
        const A = G.uBake.value, c = mix3(mix3(hue(pc), hue([A.r, A.g, A.b]), 0.6), hue(L.sunCol || [1, 1, 1]), 0.3);
        const share = clamp(m.day / (m.day + m.lamp + 1e-4), 0.25, 1);
        for (const w of this.windows) {
          let sum = 0; const at = [0, 0, 0];
          for (const q of w.cells) {
            const dx = q.p[0] - P.x, dy = q.p[1] - P.y, dz = q.p[2] - P.z, d = Math.hypot(dx, dy, dz); if (d > 16 || d < 0.2) continue;
            const facing = Math.abs((dx * q.n[0] + dy * q.n[1] + dz * q.n[2]) / d), s = (q.area * (0.25 + 0.75 * facing)) / (d * d + 2);
            sum += s; for (let i = 0; i < 3; i++) at[i] += q.p[i] * s;
          }
          if (sum > 0) add(at.map(q => q / sum), Math.min(sum, 3) * Math.min(pl, 2) * 0.6 * share, c, 'window');
        }
      }
    }
    if (v.sun.intensity > 0.05 && (!I || I.sun > 0)) {
      const S = v.sun, k = S.intensity / PI;
      out.push({ d: v.sunDir.clone(), len: 100, w: I ? k * (this.windows.length ? 0.03 : 0.15) : L.night ? k * 0.5 : k, c: [S.color.r, S.color.g, S.color.b], kind: L.night ? 'moon' : 'sun' });
    }
    out.sort((p, q) => q.w - p.w);
    // what stands behind a wall motivates less
    const W = stage?.g?.w;
    if (W && I) for (const s of out.slice(0, 6)) {
      if (!s.p) continue; const dx = s.p[0] - P.x, dz = s.p[2] - P.z, d = Math.hypot(dx, dz); if (d < 0.8) continue;
      if (W.ray(P.x, P.z, dx / d, dz / d, d - 0.5, 2.2) < d - 0.6) s.w *= 0.2;
    }
    return out.sort((p, q) => q.w - p.w);
  }

  // ------------------------------------------------------------ aiming
  axes(at, up, fr) {
    const cam = this.v.cam;
    fr.axis.copy(Math.abs(up.y) < 0.55 ? up : UP);
    fr.toCam.subVectors(cam.position, at); fr.toCam.addScaledVector(fr.axis, -fr.toCam.dot(fr.axis));
    if (fr.toCam.lengthSq() < 1e-4) { cam.getWorldDirection(fr.toCam).negate(); fr.toCam.addScaledVector(fr.axis, -fr.toCam.dot(fr.axis)); if (fr.toCam.lengthSq() < 1e-4) fr.toCam.set(0, 0, 1); }
    fr.toCam.normalize(); fr.right.crossVectors(fr.axis, fr.toCam).normalize();
    return fr;
  }
  toward(fr, ang, el, side, out) { return out.copy(fr.toCam).multiplyScalar(Math.cos(ang * RAD)).addScaledVector(fr.right, Math.sin(ang * RAD) * side).multiplyScalar(Math.cos(el * RAD)).addScaledVector(fr.axis, Math.sin(el * RAD)).normalize(); }

  point(p, stage, out) {
    if (!p) return null;
    if (Array.isArray(p)) return p.length === 2 ? out.set(p[0], 1.6, p[1]) : out.set(p[0], p[1], p[2]);
    if (p.isVector3) return out.copy(p);
    if (p.isObject3D) return p.getWorldPosition(out);
    if (typeof p === 'string' && stage?.g) { try { const q = stage.g.pos(p); return out.set(q.x, q.y + 1.6, q.z); } catch { return null; } }
    if (p.x !== undefined) return out.set(p.x, p.y ?? 1.6, p.z);
    return null;
  }

  // Chooses side, angle and source for the leading face.
  aim(s, cfg, legacy) {
    const fr = s.fr, src = s.src;
    let total = 0; _a.set(0, 0, 0);
    for (const q of src.slice(0, 12)) { _a.addScaledVector(q.d, q.w); total += q.w; }
    const lean = total > 1e-6 ? _a.dot(fr.right) / total : 0;
    const baked = s.m.lean.dot(fr.right);
    const turn = s.fwd.dot(fr.right);
    _b.copy(s.at).project(this.v.cam);
    let side = chooseSide(cfg.side, clamp(lean * 1.5 + baked * 0.8 + (legacy?.side || 0) * 0.3, -1, 1), turn, _b.x, this.side);
    // the strongest source on that side, preferring those that sit where a key can
    let best = null, bw = 0;
    for (const q of src.slice(0, 12)) {
      const ang = Math.atan2(q.d.dot(fr.right) * side, q.d.dot(fr.toCam)) / RAD; if (ang < -10) continue;
      const w = q.w * (ang > 140 ? 0.4 : 1);
      if (w > bw) { bw = w; best = q; }
    }
    let dir = best?.d;
    // a window far stronger than anything in front still lends the key its colour, as when a gaffer wraps it round
    const top = src[0];
    if (top && top !== best && (top.kind === 'window' || top.kind === 'sun') && top.w > bw * 2.5 && this.v.indoor) best = { ...top, d: dir || top.d, wrapped: true };
    const from = this.point(cfg.from, this.stage, V3());
    if (from) { dir = from.sub(s.at).normalize(); side = dir.dot(fr.right) >= 0 ? 1 : -1; best = { ...(best || { c: [1, 1, 1], kind: 'given', w: 1 }), d: dir }; }
    const turnDeg = Math.atan2(turn * side, s.fwd.dot(fr.toCam)) / RAD;
    const srcAng = dir ? Math.atan2(dir.dot(fr.right) * side, dir.dot(fr.toCam)) / RAD : null;
    const srcEl = dir ? Math.asin(clamp(dir.dot(fr.axis), -1, 1)) / RAD : null;
    let c = cfg;
    if (best && !cfg.preset) {
      const fixed = cfg.heights[0] === cfg.heights[1];
      if (best.kind === 'fire') c = { ...cfg, ...(fixed ? {} : { height: Math.min(cfg.height, 8), heights: [-5, 20] }), fill: this.asked?.fill ?? cfg.fill * 0.8 };
      else if (best.kind === 'candle' && !fixed) c = { ...cfg, height: Math.min(cfg.height, 10), heights: cfg.heights[0] === cfg.heights[1] ? cfg.heights : [-8, 22] };
    }
    this.side = side; this.src = best; this.cfg = c;
    if (from && cfg.exact) { this.angle = srcAng; this.height = srcEl; return; }
    if (from) { const [lo, hi] = c.range; this.angle = hi > lo ? clamp(srcAng, Math.min(lo, 25), Math.max(hi, 120)) : c.angle; this.height = c.heights[0] === c.heights[1] ? c.height : clamp(srcEl, -20, 70); return; }
    this.angle = keyAngle(c, srcAng, turnDeg); this.height = keyHeight(c, srcEl);
  }

  // ------------------------------------------------------------ per frame
  // Before the lights of the frame are placed: decides whether the rig runs and quiets the old fill.
  prepare() {
    const v = this.v, D = v.shot;
    this.want = 0;
    if (!this.on || !D || !v.look) { if (this.slots.length) this.release(); this.k = 0; this.info.on = false; return; }
    let f = D.subject;
    const any = f || D.others?.[0], stage = this.stage = any?.scene?.stage || this.stage || null;
    const asked = normLight(D.light) || (normLight(v.opts?.light)?.off ? { off: true } : null);
    const legacyL = this.findLegacy(D.legacy, stage), legacy = this.leg = fromLegacy(D.legacy);
    if (legacy && !legacy.colour && legacyL) legacy.colour = legacyL.c;
    if (asked?.subject && stage) { const o = typeof asked.subject === 'string' ? stage.fig(asked.subject) : asked.subject.b ? stage.fig(asked.subject.id) : asked.subject; if (o?.root) f = o; }
    const cut = v.cutNow || D.n !== this.n;
    this.cutNow = cut; this.n = D.n;
    if (f && (!f.root?.visible || f.animal || (f.fig || f).disposed)) f = null;
    // a guessed subject holds for the length of the shot
    if (f && D.guessed && !asked?.subject && !cut && this.who && this.who !== f && this.who.root.visible && D.others.includes(this.who)) f = this.who;
    if (f && D.guessed && !asked?.subject && (cut || f !== this.who)) f = this.pick(f, D);
    const dark = v.indoor ? v.ins.bakeI < 0.8 : !!v.look.night;
    let want = 0;
    if (f && !asked?.off) {
      const explicit = !!asked;
      if (D.mode === 'cine' || D.on) want = 1;
      else if (D.mode === 'game') want = explicit ? (asked.game ?? 1) : D.size < TUNE.lightGameM && (legacy || !D.guessed || D.size < 1.6) ? TUNE.lightGame : 0;
      else want = explicit ? (asked.play ?? 0) : 0;
      if (typeof want !== 'number') want = want ? 1 : 0;
    }
    this.f = f; this.asked = asked; this.want = want; this.dark = dark;
    if (legacyL) {
      // the old fill gives way as the rig comes in; `false` silences both
      legacyL.mute = asked?.off || want > 0 ? 1 : 0;
      // part of it stays on the set around them
      if (want > 0) legacyL.mute = (this.asked ? 1 : framing(D.size, this.wideFor(true))) * (1 - TUNE.lightSpill);
    }
    for (const l of v.extraLights) if (l !== legacyL && l.mute) l.mute = 0;
    // Outdoors at night, where the rig stands aside, a soft fill keeps people readable as the stage's own once did.
    const night = !v.indoor && v.look.night && !legacy && !asked?.off && (D.mode === 'game' || (D.mode === 'cine' && stage?.shot));
    const left = night ? 1 - (want > 0 ? (asked ? 1 : framing(D.size, this.wideFor(false))) : 0) : 0;
    if (left > 0.01) {
      if (!this.spare || !v.extraLights.includes(this.spare)) { this.spare = v.addLight([0, 0, 0], '#ffd8b0', 0, 7, 'fill'); this.spare.quiet = true; }
      const h = stage?.at && !D.subject ? stage.at : D.head, cam = v.cam.position; _a.set(cam.x - h.x, 0, cam.z - h.z); const n = Math.min(2.2, _a.length()); _a.normalize();
      Object.assign(this.spare, { off: false, i: TUNE.lightSpare * left, p: [h.x + _a.x * n - _a.z * 0.9, h.y + 0.9, h.z + _a.z * n + _a.x * 0.9] });
    } else if (this.spare) this.spare.off = true;
  }
  wideFor(legacy) { return legacy || this.dark ? [3, 7] : LIGHT_BASE.wide; }

  // Among guessed subjects, prefer a face that is seen and in focus.
  pick(f, D) {
    const cam = this.v.cam, focus = this.v.grade.dof > 0.05 ? this.v.grade.focus : D.dist;
    let best = f, bs = 1e9;
    for (const o of [f, ...D.others]) {
      if (!o?.root?.visible || o.animal) continue;
      facePose(o, _a, _b, _c);
      const d = _a.distanceTo(cam.position); _c.subVectors(cam.position, _a).normalize();
      const facing = _b.dot(_c); _a.project(cam);
      let s = Math.hypot(_a.x, _a.y * 0.7) + 1.2 * Math.abs(Math.log(Math.max(d, 0.1) / Math.max(focus, 0.3)));
      if (facing < -0.2) s += 1; if (o.scene?.extra) s += 1; if (o.perf?.state === 'speak') s += -0.6; if (o === f) s -= 0.2;
      if (s < bs) { bs = s; best = o; }
    }
    return best;
  }

  slot(f) {
    let s = this.slots.find(q => q.f === f);
    if (!s) s = { f, fig: f.fig || f, R: rigOf(f.root), at: V3(), fwd: V3(), up: V3(), dir: V3(), rim: V3(), fillDir: V3(), axis: V3(), fr: { toCam: V3(), right: V3(), axis: V3() }, fresh: true, lvl: 0 };
    return s;
  }

  update(dt) {
    const v = this.v, D = v.shot;
    if (!this.on || !D || !v.look) return;
    const f = this.want > 0 ? this.f : null, cut = this.cutNow;
    // settings tweened in place are followed too
    const sig = D.light && typeof D.light === 'object' ? signature(D.light) : '';
    const changed = D.light !== this.desc || sig !== this.sig || f !== this.who; this.sig = sig;
    if (!f) {
      // fade out, unless the camera cut away
      this.k = cut || !this.slots.length ? 0 : this.k * Math.exp(-dt / (TUNE.lightFadeSec * 0.5));
      if (this.k < 0.02 || this.slots.some(s => !s.f.root.parent)) { this.release(); this.k = 0; this.who = null; this.info.on = false; this.desc = D.light; return; }
      for (const s of this.slots) if (s.kc) this.apply(s, this.k * Math.min(1, s.share));
      return;
    }
    const fresh = cut || changed || !this.slots.length;
    if (fresh) {
      const keep = !cut && f === this.who;
      const old = this.slots.slice(); this.release();
      const lead = this.slot(f); this.slots.push(lead);
      this.who = f; this.desc = D.light; if (!keep) this.age = 0;
      this.pose(lead);
      this.nearFire = (v.set?.lights || []).concat(v.extraLights).some(l => l.k === 'fire' && !l.off && (!l.gate || l.gate.visible) && Math.hypot(l.p[0] - lead.at.x, l.p[2] - lead.at.z) < 6);
      this.remeasure(lead); this.kind = this.place(lead.m);
      const base = { ...LIGHT_BASE, ...LIGHT_PLACES[this.kind] };
      if (!this.asked) base.wide = this.wideFor(!!this.leg);
      const cfg = this.base = mergeLight(base, v.opts?.light, D.light);
      if (cfg.off) { this.release(); this.k = 0; this.info.on = false; return; }
      // others near the subject share the light
      if (cfg.others > 0 && D.mode !== 'play') {
        const near = [D.subject, ...D.others].filter(o => o && o !== f && o.root?.visible && !o.animal && !o.scene?.extra)
          .map(o => { facePose(o, _a, _b, _c); return { o, d: _a.distanceTo(lead.at), z: Math.abs(_a.distanceTo(v.cam.position) - lead.at.distanceTo(v.cam.position)) }; })
          .filter(q => q.d < TUNE.lightGroupM && q.z < 2.5).sort((p, q) => p.d - q.d).slice(0, TUNE.lightOthers - 1);
        for (const q of near) { const s = this.slot(q.o); this.pose(s); this.slots.push(s); }
      }
      for (const s of this.slots) {
        const o = old.find(q => q.f === s.f);
        if (o && keep && o.src && o.kc) { Object.assign(s, { lvl: o.lvl, open: o.open, g: o.g, fresh: false, m: o.m, vis: o.vis, src: o.src, u: o.u }); s.dir.copy(o.dir); }
        else { this.look(s); this.watch(s); }
      }
      this.aim(lead, keep && (cfg.side ?? 'auto') === 'auto' ? { ...cfg, side: this.side } : cfg, this.leg);
      this.snap = cut || this.k === 0 || !dt;
    } else {
      for (const s of this.slots) this.pose(s);
      this.snap = false;
      if (this.age < TUNE.lightSettleSec || this.base.track) { const side = this.side; this.aim(this.slots[0], this.base.track ? this.base : { ...this.base, side }, this.leg); }
    }
    if (!this.slots.length) return;
    this.age += dt;
    const cfg = this.cfg, lead = this.slots[0];
    const dist = lead.at.distanceTo(v.cam.position), size = 2 * dist * Math.tan((v.cam.fov * RAD) / 2);
    let want = this.want * clamp(cfg.amount, 0, 1);
    if (!(this.asked && !this.asked.wide && cfg.wide === LIGHT_BASE.wide)) want *= framing(size, cfg.wide);
    this.k = this.snap ? want : this.k + (want - this.k) * (1 - Math.exp(-dt / Math.max(0.02, cfg.fade ?? TUNE.lightFadeSec)));
    if (this.k < 0.01) { for (const s of this.slots) { s.R.gfxRig.value[0].w = 0; s.R.on = false; } this.info.on = false; return; }

    // colours
    const src = this.src, m = lead.m, night = !v.indoor && v.look.night;
    const neutral = this.kind === 'day' || this.kind === 'car' || this.kind === 'overcast' || this.kind === 'even' ? [1.03, 1, 0.96] : night ? [0.85, 0.97, 1.3] : [1.08, 0.99, 0.88];
    let kc;
    if (cfg.colour !== undefined) kc = hue(col3(cfg.colour), 2);
    else {
      const flame = src?.kind === 'fire' || src?.kind === 'candle';
      let h = hue(src ? src.c : lum(m.lamps) > 0.01 ? m.lamps : m.amb, flame ? 1.5 : 1.2);
      if (this.leg?.colour) h = mix3(h, hue(col3(this.leg.colour), 1.4), src ? 0.3 : 0.7);
      kc = hue(mix3(hue(neutral), h, Math.min(1, clamp(cfg.tint, 0, 1) * (flame ? 1.15 : 1))), 1.5);
    }
    const ambH = hue(m.amb, 1.2);
    const fc = cfg.fillColour !== undefined ? hue(col3(cfg.fillColour), 3) : hue(mix3(kc, ambH, 0.65));
    let gain = Math.max(0, cfg.strength) * (this.asked ? 1 : this.leg?.strength || 1);
    const fl = cfg.flicker ?? (src && (src.kind === 'fire' || src.kind === 'candle') && !cfg.preset ? src.kind : null);
    const flick = fl ? 1 + (flicker(fl, v.time, 1.3) - 1) * (v.comfort?.flash ?? 1) : 1;

    this.slots.forEach((s, i) => {
      if (!s.f.root.visible) { s.R.gfxRig.value[0].w = 0; s.R.on = false; return; }
      const fr = s.fr;
      let ang = this.angle;
      if (i > 0) { const t = Math.atan2(s.fwd.dot(fr.right) * this.side, s.fwd.dot(fr.toCam)) / RAD; ang = keyAngle({ ...cfg, angle: this.angle }, null, t); }
      this.toward(fr, ang, this.height, this.side, _a);
      if (this.snap || s.fresh || !dt) s.dir.copy(_a); else s.dir.lerp(_a, 1 - Math.exp(-dt / TUNE.lightEaseSec)).normalize();
      const rs = cfg.rimSide === 'same' || cfg.rimSide === 1 ? this.side : -this.side;
      this.toward(fr, cfg.rimAngle, cfg.rimHeight, rs, s.rim);
      this.toward(fr, 40, 5, -this.side, s.fillDir);
      let rc;
      if (cfg.rimColour !== undefined) rc = hue(col3(cfg.rimColour), 3);
      else { const back = s.src.find(q => q.d.dot(s.rim) > 0.6 && q !== src); rc = hue(mix3(night ? hue([0.8, 0.95, 1.4]) : kc, back ? hue(back.c, 1.5) : ambH, 0.6), 1.6); }
      s.share = i ? clamp(cfg.others, 0, 1.5) : 1; s.ang = ang; s.soft = Math.max(0.15, cfg.soft);
      s.kc = kc; s.fc = fc; s.rc = rc; s.gain = gain; s.flick = flick;
      if (!fresh && (s.t = (s.t || 0) + dt) > 0.25) { s.t = 0; this.remeasure(s); }
      const room = this.size && i < this.tiles && cfg.shadow > 0, radius = clamp(size * 0.55, 0.24, 0.75);
      // where the sun is the key, the finer map is drawn along it
      s.sunShadow = !!(room && cfg.sun && s.vis > 0 && v.q.shadow && v.sun.castShadow && size < TUNE.lightSunShadowM);
      s.sunK = s.sunShadow ? 1 - smooth(TUNE.lightSunShadowM * 0.7, TUNE.lightSunShadowM, size) : 0;
      this.solve(s, dt);
      const shadowed = !s.sunShadow && room && s.key > 0;
      if (s.sunShadow) this.drawShadow(s, i, Math.max(radius, TUNE.lightSunReachM * 1.5), v.sunDir, TUNE.lightSunSoft * Math.max(0.3, cfg.soft / 1.2));
      else if (shadowed) this.drawShadow(s, i, radius);
      s.shadowed = !!shadowed;
      this.apply(s, this.k * Math.min(1, s.share));
      s.fresh = false;
    });
    Object.assign(this.info, { on: true, weight: +this.k.toFixed(2), subject: f.scene?.id || f.id, others: this.slots.length - 1, place: this.kind, side: this.side > 0 ? 'right' : 'left',
      angle: Math.round(this.angle), height: Math.round(this.height), source: src?.kind || null, key: +lead.key.toFixed(3), fill: +lead.fill.toFixed(3), was: +lead.was.toFixed(3), sun: lead.vis, shadow: lead.shadowed || lead.sunShadow, shadowOf: lead.sunShadow ? 'sun' : lead.shadowed ? 'key' : null, legacy: !!this.leg, colour: kc.map(q => +q.toFixed(2)) });
  }

  pose(s) {
    s.f.root.updateMatrixWorld();
    facePose(s.f, s.at, s.fwd, s.up); this.axes(s.at, s.up, s.fr);
    const hips = (s.fig.bones || s.f.bones)?.hips;
    if (hips) { s.axis.setFromMatrixPosition(hips.matrixWorld).sub(s.at); if (s.axis.lengthSq() < 0.01) s.axis.set(0, -0.6, 0); } else s.axis.set(0, -0.6, 0);
  }
  remeasure(s) {
    _c.subVectors(this.v.cam.position, s.at).normalize();
    const F = _d.copy(s.fwd).lerp(_c, 0.5).normalize();
    s.m = this.measure(s.at, F, _c);
  }
  look(s) { this.remeasure(s); s.vis = this.sunVis(s.at); s.src = this.sources(s.at, s.m, this.stage); }

  // Works out levels for one face.
  solve(s, dt) {
    const v = this.v, cfg = this.cfg, m = s.m, trim = v.grade.exp ?? 1;
    // The level is set against the exposure the shot opened on. What the scene does to it afterwards reaches the face as it reaches the set.
    if (s.fresh || s.trim === undefined) s.trim = trim;
    const exp = Math.max(0.05, (v.exposure || 1) * s.trim);
    const met = this.read(s);
    const A = met ? met.amb : lum(m.amb), Lm = lum(m.lamps), Sn = lum(m.sun) * s.vis;
    // how bright the face stood before, after the cast's own levelling
    const g0 = met ? met.g : 1;
    const was = (met ? met.here : A + Lm + Sn) * g0 * exp;
    s.was = was;
    const tone = s.fig.tone ? Math.max(lum([s.fig.tone.r, s.fig.tone.g, s.fig.tone.b]), 0.05) : 0.32;
    const even = clamp(Math.pow(0.32 / tone, TUNE.lightEven), 0.9, 1.8);
    const ref = TUNE.lightLevel * (cfg.level ?? 1);
    // follow the place part of the way
    const usual = TUNE.lightLevel * 0.75;
    // The level is set from the light the shot opened on; what the scene then does to its light carries through.
    const plain = Math.max(lum(m.amb) + m.steady, 0.02);
    if (s.fresh || !s.open) s.open = { was, plain };
    const follow = clamp(Math.pow(Math.max(s.open.was, 0.02) / usual, cfg.follow ?? TUNE.lightFollow), cfg.follow !== undefined ? 0.3 : TUNE.lightFloor, cfg.follow !== undefined ? 2 : TUNE.lightCeil);
    const drift = clamp(Math.pow(plain / s.open.plain, TUNE.lightDrift), 0.25, 2);
    let lit = ref * follow * drift * s.gain * even;
    s.lvl = this.snap || s.fresh || !s.lvl ? lit : s.lvl + (lit - s.lvl) * (1 - Math.exp(-dt / TUNE.lightEaseSec));
    lit = s.lvl;

    // From here on in the units the material works in. The gain the cast applies is held at `g`.
    if (s.fresh || !s.g) s.g = met ? clamp(g0, 0.5, 2) : 1;
    const g = s.g;
    const toRaw = 1 / (exp * g);
    const round = 1 + TUNE.lightRound * smooth(60, 130, s.ang);
    const cosK = TUNE.lightCheek;
    let key, fill, keepA, keepL, keepS, add;
    if (cfg.sun) {
      // in daylight the sun stays the key; the rig bounces a little back and lifts faces in shade
      const shade = 1 - s.vis;
      keepL = 1; keepS = 1;
      const facing = v.sunDir.dot(s.fr.toCam), back = 1 - smooth(-0.3, 0.6, facing);
      // part of the sky's light is gathered to one side, as off a bounce board
      keepA = s.vis ? 0.8 : 0.7;
      fill = A * g * exp;
      add = A * (0.2 + TUNE.lightSunFill * back * s.vis) * s.gain;
      // under the fine shadow, some of the sky's light moves into the sun, so that its shadows read
      if (s.sunK > 0) {
        const q = s.sunK / Math.max(0.3, cfg.amount), behind = 1 - smooth(-0.6, -0.1, facing);
        keepS = 1 + TUNE.lightSunGain * q; keepA = Math.max(0.2, keepA - TUNE.lightSunCut * q);
        add += (A * (0.2 + TUNE.lightSunFill * behind) * s.gain - add) * s.sunK;
      }
      key = (lit * toRaw * (0.5 * shade + 0.15 * s.vis * back)) / cosK;
      s.rimK = 0.6;
    } else {
      fill = lit * clamp(cfg.fill, 0, 1.5);
      keepL = clamp(cfg.keep, 0, 1.5); keepS = cfg.keepSun ?? Math.min(keepL, 0.5);
      const kept = (Lm * keepL + Sn * keepS) * g * exp;
      if (kept > fill * 0.6 && cfg.keep === this.base.keep && this.asked?.keep === undefined) { const q = (fill * 0.6) / kept; keepL *= q; keepS *= q; }
      const rest = Math.max(0, fill - (Lm * keepL + Sn * keepS) * g * exp);
      const B = balanceFill(rest, A * g * exp, 1);
      keepA = B.keep; add = B.add * toRaw;
      key = (Math.max(0, lit - fill) / cosK) * round * toRaw;
      s.rimK = 1;
    }
    s.key = key; s.fill = fill; s.add = add; s.keepA = keepA; s.keepL = keepL; s.keepS = keepS;
    s.rimL = lit * toRaw * TUNE.lightRim * Math.max(0, cfg.rim) * s.rimK;
    s.here = (lit * 0.7) * toRaw;
  }

  // The light the rig throws on one figure, for shaders of their own. Null when it throws none.
  // Colours are irradiance, as a three.js light's colour times intensity; directions point toward the light.
  lightOn(f) {
    const s = this.slots.find(q => (q.f === f || q.fig === f || q.f.root === f) && q.R.on); if (!s) return null;
    const U = s.R.gfxRig.value, c = q => [q.x, q.y, q.z];
    return { weight: U[0].w, at: c(U[0]), dir: c(U[1]), key: c(U[2]), fillDir: c(U[3]), fill: c(U[4]), rimDir: c(U[5]), rim: c(U[6]),
      keep: { lamps: U[7].x, sun: U[7].y, ambient: U[7].z }, uniforms: { gfxRig: s.R.gfxRig, gfxRigM: s.R.gfxRigM, gfxRigMap: MAP } };
  }

  // ------------------------------------------------------------ the cast's meter
  watch(s) {
    const fig = s.fig, u = meterOf(fig); s.u = u; if (!u) return;
    const R = s.R;
    for (const me of fig.meshes || []) {
      if (me[TAG]) continue;
      const prev = me.onBeforeRender; me[TAG] = prev;
      me.onBeforeRender = (r, scene, cam, ...rest) => {
        const before = fig.metered; prev.call(me, r, scene, cam, ...rest);
        if (R.on && R.steer && fig.metered !== before) { R.raw = grab(u); R.steer(u, cam); }
      };
    }
    // meter now, so that this frame's levels are known
    const me = (fig.meshes || []).find(q => q[TAG]);
    if (me) { try { fig.metered = -1; me[TAG].call(me, this.v.r, this.v.scene, this.v.cam); R.raw = grab(u); } catch { s.u = null; } }
  }
  read(s) {
    const raw = s.u && s.R.raw; if (!raw) return null;
    const t = s.vis, g = raw.uLRaw[0] + (raw.uLRaw[1] - raw.uLRaw[0]) * t, here = raw.uLA[3] + (raw.uLRaw[3] - raw.uLA[3]) * t;
    return here > 0 ? { g: Math.max(g, 0.05), here, amb: lum(raw.uLA) } : null;
  }

  apply(s, w) {
    const cfg = this.cfg, U = s.R.gfxRig.value, R = s.R, k = w * s.flick * (s.share > 1 ? s.share : 1);
    R.on = w > 0.005;
    const key = s.key * PI * k, add = s.add * PI * w, rim = s.rimL * PI * k;
    U[0].set(s.at.x, s.at.y, s.at.z, w);
    U[1].set(s.dir.x, s.dir.y, s.dir.z, TUNE.lightWrap * Math.min(2, s.soft));
    U[2].set(s.kc[0] * key, s.kc[1] * key, s.kc[2] * key, s.shadowed ? clamp(cfg.shadow, 0, 1) : 0);
    U[3].set(s.fillDir.x, s.fillDir.y, s.fillDir.z, cfg.sun ? 0.15 : 0.4);
    U[4].set(s.fc[0] * add, s.fc[1] * add, s.fc[2] * add, TUNE.lightDistM);
    U[5].set(s.rim.x, s.rim.y, s.rim.z, TUNE.lightRimPower);
    U[6].set(s.rc[0] * rim, s.rc[1] * rim, s.rc[2] * rim, Math.max(0.4, cfg.reach));
    U[7].set(s.keepL, s.keepS, s.keepA, cfg.sun ? 1 : clamp(0.5 + s.keepA * 0.5, 0.5, 1));
    U[8].set(s.axis.x, s.axis.y, s.axis.z, cfg.specular ?? 0.8);
    U[10].z = 1;
    U[12].set(0, 0, 0, 0);
    if (s.sunShadow) U[12].x = TUNE.lightSunReachM;
    if (s.sunShadow) U[12].w = clamp(cfg.shadow, 0, 1) * Math.min(1, w / Math.max(0.05, cfg.amount)) * Math.min(1, s.sunK * 2);
    const sp = this.legacy; if (sp && sp.mute > 0 && sp.mute < 1 && !sp.off) U[11].set(sp.p[0], sp.p[1], sp.p[2], 1); else U[11].w = 0;
    // clothing takes none of the cast's levelling, so it is given part of it here
    const ck = Math.pow(s.g, TUNE.lightClothFollow) * TUNE.lightCloth;
    R.K.skin.value.set(1, 1, 0.8, 1); R.K.eye.value.set(0.8, 1, 0, 1); R.K.hair.value.set(TUNE.lightHair, 1, 1, 1);
    R.K.groom.value.set(TUNE.lightGroom, TUNE.lightGroomFill, TUNE.lightGroomRim, 1);
    R.K.cloth.value.set(ck, ck, ck, 1);
    if (s.u) { R.steer = (u, cam) => this.steer(s, u, cam, w); if (R.raw) { put(s.u, R.raw); R.steer(s.u, this.v.cam); } }
  }

  steer(s, u, cam, w) {
    const cfg = this.cfg, mix = (a, b) => a + (b - a) * w;
    const even = u.uLRaw.value.z || 1;
    const shape = s.shadowed ? TUNE.lightShape : TUNE.lightShapeOpen;
    for (const [G4, lv] of [[u.uLG0.value, u.uLRaw.value.x], [u.uLG1.value, u.uLRaw.value.y]]) {
      const n = Math.max(lv * even, 1e-3), bal = [G4.x / n, G4.y / n, G4.z / n], b = mix3([1, 1, 1], bal, TUNE.lightBalance);
      // the levelling for darker skin is in the rig's own level
      G4.set(mix(G4.x, b[0] * s.g), mix(G4.y, b[1] * s.g), mix(G4.z, b[2] * s.g), G4.w * mix(1, cfg.sun ? (s.sunShadow ? TUNE.lightShapeSun : 0.8) : shape));
    }
    const raw = u.uLRaw.value; raw.set(mix(raw.x, s.g), mix(raw.y, s.g), mix(raw.z, 1), mix(raw.w, s.here));
    const A = u.uLA.value; A.set(A.x * mix(1, s.keepA), A.y * mix(1, s.keepA), A.z * mix(1, s.keepA), mix(A.w, s.here));
    const D = u.uLD.value, own = cfg.sun ? (s.sunShadow ? TUNE.lightSunOwn : 0.7) : 0.15;
    D.set(D.x * mix(1, own), D.y * mix(1, own), D.z * mix(1, own), D.w * mix(1, own));
    // the cast's soft key and catchlight follow ours
    _m.copy(cam.matrixWorldInverse); _b.copy(s.dir).transformDirection(_m);
    const K = u.uLK.value; _c.set(K.x, K.y, K.z).lerp(_b, w).normalize(); K.set(_c.x, _c.y, _c.z, K.w);
    const head = s.fig.bones?.head;
    if (head && !cfg.sun) {
      const e = head.matrixWorld.elements; _a.set(e[0], e[1], e[2]).normalize(); _c.set(e[8], e[9], e[10]).normalize();
      const x = clamp(s.dir.dot(_a) * 1.6, -1, 1), w0 = Math.max(x, 0), w1 = Math.max(-x, 0);
      _d.subVectors(cam.position, s.at).normalize(); const cx = _d.dot(_a);
      const seen = w0 * (1.17 + 0.75 * cx) + w1 * (1.17 - 0.75 * cx) + (1 - Math.abs(x)) * (1.2 - 0.3 * cx * cx);
      const M = u.uLM.value; M.set(mix(M.x, w0), mix(M.y, w1), 0, mix(M.w, 1 / (1 + (seen - 1) * 0.8)));
    }
    // light from behind through the ears
    _b.copy(s.rim).transformDirection(_m); const hz = Math.hypot(_b.x, _b.z) || 1, bk = s.rimL * 0.25 * w;
    const B = u.uLB.value; B.set(B.x * (1 - w) + (_b.x / hz) * bk, B.y * (1 - w) + (_b.z / hz) * bk, B.z * (1 - w) + (_b.x / hz) * bk, B.w * (1 - w) + (_b.z / hz) * bk);
  }
}
const signature = o => { let s = ''; for (const k in o) { const x = o[k]; s += k + (typeof x === 'object' && x ? (Array.isArray(x) ? x.join() : x.id ?? '') : x) + ';'; } return s; };
const grab = u => { const o = {}; for (const k of METERED) o[k] = u[k].value.toArray(); return o; };
const put = (u, o) => { for (const k of METERED) u[k].value.fromArray(o[k]); };
