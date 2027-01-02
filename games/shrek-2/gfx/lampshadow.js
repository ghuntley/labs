// Shadows from the practical lights that matter most around the subject.
// Each gets one wide view aimed at the action, drawn into a shared atlas, so all of them cost one sampler.
import * as THREE from '../vendor/three.module.min.js';
import { GFX_TUNE as K } from './tiers.js';

const u = value => ({ value });
const MAX = 4;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lum = c => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
const blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); blank.needsUpdate = true;

export const LAMP_U = {
  s2LSMap: u(blank),
  s2LSM: u(Array.from({ length: MAX }, () => new THREE.Matrix4())), // world -> tile (0..1)
  s2LSA: u(Array.from({ length: MAX }, () => new THREE.Vector4())), // lamp in view space, strength
  s2LSB: u(Array.from({ length: MAX }, () => new THREE.Vector4(0.1, 10, 1, 0.1))), // near, far, tan of half the view, size of the source
  s2LSC: u(Array.from({ length: MAX }, () => new THREE.Vector4())), // tile origin and scale
  s2LSD: u(new THREE.Vector4(1 / 1024, 0, 0, 0)), // texel in a tile, share of baked light dimmed, unused, tiles in use
  s2LSE: u(new THREE.Vector4()), // per tile: weight on the light around it
};

// n: tiles. taps: filter taps. body: the last tile holds only figures and shades the set around them.
export const lampPars = (n0, taps, body0, char) => { const body = body0 && !char, n = body0 && char ? n0 - 1 : n0; return /* glsl */`
uniform highp sampler2D s2LSMap; uniform mat4 s2LSM[${MAX}]; uniform vec4 s2LSA[${MAX}], s2LSB[${MAX}], s2LSC[${MAX}], s2LSD, s2LSE;
float s2LSDim = 0.;
float s2LSZ(float d, vec4 b){ return b.x * b.y / (b.y - d * (b.y - b.x)); }
float s2LSTap(vec2 p, vec4 c, float m){ return textureLod(s2LSMap, c.xy + clamp(p, m, 1. - m) * c.zw, 0.).r; }
float s2LampShadow(int i, vec3 w, vec3 nrm){
  vec4 b = s2LSB[i], c = s2LSC[i];
  vec4 q = s2LSM[i] * vec4(w, 1.);
  if (q.w <= b.x) return 1.;
  float tx = s2LSD.x, m = tx * 1.5;
  // metres per texel here
  float mt = 2. * q.w * b.z * tx;
  q = s2LSM[i] * vec4(w + nrm * mt * 1.8, 1.);
  vec3 s = q.xyz / q.w;
  vec2 e = min(s.xy, 1. - s.xy); float edge = min(e.x, e.y);
  if (edge <= 0. || s.z >= 1.) return 1.;
  float zr = q.w - (mt * 1.5 + .01);
  float a = 6.2831853 * fract(s2Ign(gl_FragCoord.xy) + s2Frame.x * .618034);
  mat2 rot = mat2(cos(a), sin(a), -sin(a), cos(a));
  float perM = 1. / (2. * q.w * b.z); // tile uv per metre at this depth
  ${body ? `bool soft = i == ${n - 1};` : 'bool soft = false;'} float most = tx * ${taps > 8 ? '14.' : '10.'} * (soft ? 2. : 1.), lean = soft ? .12 : .35;
  // how far off the blockers are
  float bs = 0., bc = 0., reach = clamp(b.w * perM * 1.5, tx * 3., most);
  for (int k = 0; k < 6; k++) {
    float t = float(k) * 2.39996, r = sqrt((float(k) + .5) / 6.);
    vec2 o = rot * vec2(cos(t), sin(t)) * r * reach;
    float zb = s2LSZ(s2LSTap(s.xy + o, c, m), b);
    if (zb < zr - r * reach / perM * lean * 1.4) { bs += zb; bc += 1.; }
  }
  if (bc == 0.) { if (s2LSZ(s2LSTap(s.xy, c, m), b) >= zr) return 1.; bs = zr; bc = 1.; }
  float zb = bs / bc;
  float rad = clamp(b.w * (zr - zb) / max(zb, .05) * perM, tx * 1.3, most);
  float acc = 0.;
  for (int k = 0; k < ${taps}; k++) {
    float t = float(k) * 2.39996 + 1., r = sqrt((float(k) + .5) / ${taps}.);
    vec2 o = rot * vec2(cos(t), sin(t)) * r * rad;
    acc += step(zr - r * rad / perM * lean, s2LSZ(s2LSTap(s.xy + o, c, m), b));
  }
  float v = acc / ${taps}.;
  ${body ? `if (soft) return mix(1., mix(v, 1., smoothstep(.2, 1., (zr - zb) / s2LSA[i].x)), smoothstep(0., .15, edge));` : ''}
  return mix(1., v, smoothstep(0., b.z < .5 ? .03 : .12, edge) * smoothstep(b.x, b.x * 1.5 + .2, q.w));
}
vec4 s2LSV = vec4(1.);
// Every tile is read once per pixel, before the lights, which keeps the shader small.
void s2LampAll(vec3 vn, vec3 vp, bool recv){
  if (s2LSD.w <= 0. || !recv) return;
  vec3 nrm = inverseTransformDirection(vn, viewMatrix);
  for (int i = 0; i < ${n}; i++) {
    float k = s2LSA[i].w; if (k <= 0.) continue;
    ${body ? `if (i < ${n - 1})` : ''} if (dot(vn, s2LSA[i].xyz - vp) < -.3 * length(s2LSA[i].xyz - vp)) continue;
    float v = s2LampShadow(i, vS2W, nrm);
    s2LSDim = max(s2LSDim, (1. - v) * k * s2LSE[i]);
    s2LSV[i] = mix(1., v, k);
  }
}
float s2LampVis(vec3 at){
  float v = 1.;
  ${Array.from({ length: body ? n - 1 : n }, (_, i) => `{ vec3 d = s2LSA[${i}].xyz - at; if (dot(d, d) < 1e-4) v = s2LSV[${i}]; }`).join(' ')}
  return v;
}
#define S2_LAMP_PRE s2LampAll(nonPerturbedNormal, geometryPosition, receiveShadow);
#define S2_LAMP_VIS if (s2LSD.w > 0.) directLight.color *= s2LampVis(S2_LAMP_AT);
#define S2_LAMP_AMB iblIrradiance *= 1. - s2LSDim * s2LSD.y;
${body && !char ? `#define S2_LAMP_BODY if (s2LSV[${n - 1}] < 1.) { float bv = s2LSV[${n - 1}]; reflectedLight.directDiffuse *= bv; reflectedLight.indirectDiffuse *= mix(1., bv, .8); reflectedLight.directSpecular *= bv; reflectedLight.indirectSpecular *= mix(1., bv, .6); }` : ''}
`; };

const V = new THREE.Vector3(), D = new THREE.Vector3(), F = new THREE.Vector3(), T = new THREE.Vector3(), DOWN = new THREE.Vector3(0, -1, 0);
const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

// Light a pooled lamp throws on a point, in ambient units.
export function lampEnergy(intensity, range, decay, d) {
  if (d >= range) return 0;
  const w = 1 - (d / range) ** 2;
  return intensity * w * w * 1.15 / (d ** decay + 0.8) / Math.PI;
}

// Ranks lamps for casting shadows. c: [{ e, dir (toward lamp), held, asked, auto, hidden, fill, d }]
export function rankCasters(c, n) {
  const out = [];
  const score = l => {
    let s = l.e * (l.held ? 1.5 : 1) * (l.asked ? 6 : 1) * (l.auto ? 0.8 : 1) * (l.hidden ? 0.2 : 1) * (l.fill ? 0.7 : 1) * (l.lead ? 1.3 : 1) * (l.real ?? 1);
    // from below or from arm's length a shadow is a smear; from straight above it hides underfoot
    s *= clamp((l.dir[1] + 0.35) / 0.4, 0.2, 1) * clamp((l.d - 0.6) / 1.2, 0.1, 1) * (1 - 0.5 * clamp((l.dir[1] - 0.8) / 0.18));
    // a second shadow from the same side adds little
    for (const o of out) { const k = o.dir[0] * l.dir[0] + o.dir[1] * l.dir[1] + o.dir[2] * l.dir[2]; s *= 1 - 0.6 * clamp((k - 0.5) / 0.5); }
    return s;
  };
  const left = [...c];
  while (out.length < n && left.length) {
    let bi = -1, bs = 0;
    left.forEach((l, i) => { const s = score(l); if (s > bs) { bs = s; bi = i; } });
    if (bi < 0) break;
    out.push(left.splice(bi, 1)[0]);
  }
  return out;
}

// How much a lamp looks like a real source in the set rather than a fill.
export function realness(l) {
  const c = l.color, hi = Math.max(c.r, c.g, c.b, 1e-3), sat = (hi - Math.min(c.r, c.g, c.b)) / hi, k = l.def.kind;
  return (l.flicker >= 0.2 || k === 'fire' || k === 'torch' ? 1.5 : l.flicker > 0.05 ? 1.2 : 1) * (k === 'window' || k === 'moon' ? 1.4 : 1) * (0.9 + 0.3 * sat) * Math.min(l.priority || 1, 2);
}

// Moves light from lamps without shadows to those with them, keeping the total at the subject.
// Returns gains [casting, others].
export function gather(cast, rest, k = K.lampGather, most = K.lampGatherMost) {
  if (cast <= 1e-5 || rest <= 1e-5) return [1, 1];
  let move = rest * k;
  move = Math.min(move, cast * (most - 1));
  // taking light from many lamps to feed one that already dominates only darkens the rest of the room
  move *= clamp(rest / cast * 2, 0.2, 1);
  return [1 + move / cast, 1 - move / rest];
}

export class LampShadows {
  constructor(renderer, scene) {
    this.r = renderer; this.scene = scene; this.tiles = []; this.n = 0; this.rt = null; this.since = 9; this.tick = 0; this.gain = [1, 1]; this.want = [1, 1];
    this.focus = new THREE.Vector3(); this.figs = { visible: true, layers: new THREE.Layers(), children: [] }; this.lead = undefined;
    const sm = renderer.shadowMap, draw = sm.render;
    sm.render = (lights, sc, cam) => {
      draw.call(sm, lights, sc, cam);
      if (sc === scene && cam === this.cam && this.pending && sm.autoUpdate) { this.pending = false; this.draw(draw, cam); }
    };
  }
  get count() { return this.n; }
  // Share of the key light left after trading with lamps.
  get keyK() { return this.n && this.swap ? this.swap[0] : 1; }
  setTier(q) {
    this.rt?.dispose(); this.rt = null; this.tiles = []; this.pending = false;
    this.lamps = q.shadows ? q.lampShadows || 0 : 0; this.body = this.lamps > 0 && !!q.bodyShadow;
    this.n = this.lamps + (this.body ? 1 : 0); this.taps = q.level >= 3 ? 12 : 8;
    LAMP_U.s2LSMap.value = blank; LAMP_U.s2LSD.value.set(1 / 1024, 0, 0, 0); LAMP_U.s2LSE.value.set(0, 0, 0, 0);
    for (const a of LAMP_U.s2LSA.value) a.w = 0;
    this.gain = [1, 1]; this.want = [1, 1]; this.since = 9; this.trade = this.swap = null;
    if (!this.n) return;
    const S = this.size = q.lampShadowSize || 1024, cols = this.n > 1 ? 2 : 1, rows = this.n > 2 ? 2 : 1;
    const rt = this.rt = new THREE.WebGLRenderTarget(S * cols, S * rows, { format: THREE.RedFormat, depthBuffer: true, generateMipmaps: false });
    rt.depthTexture = new THREE.DepthTexture(S * cols, S * rows, THREE.UnsignedIntType);
    rt.depthTexture.minFilter = rt.depthTexture.magFilter = THREE.NearestFilter;
    rt.scissorTest = true;
    LAMP_U.s2LSMap.value = rt.depthTexture; LAMP_U.s2LSD.value.x = 1 / S;
    for (let i = 0; i < this.n; i++) {
      const x = i % cols, y = (i / cols) | 0, light = new THREE.SpotLight(), sh = light.shadow;
      sh.map = rt; sh.mapSize.set(S, S); sh._frameExtents.set(cols, rows); sh._viewports = [new THREE.Vector4(x, y, 1, 1)];
      sh.updateMatrices = () => {}; sh.autoUpdate = true;
      LAMP_U.s2LSC.value[i].set(x / cols, y / rows, 1 / cols, 1 / rows);
      this.tiles.push({ i, light, sh, cam: sh.camera, x: x * S, y: y * S, lamp: null, fade: 0, k: 0, dirty: false, aim: new THREE.Vector3(), at: new THREE.Vector3(), list: [light], only: this.body && i === this.n - 1 });
    }
  }
  reset() { for (const t of this.tiles) { t.lamp = null; t.fade = 0; t.k = 0; t.dirty = false; } this.since = 9; this.gain = [1, 1]; this.want = [1, 1]; this.trade = this.swap = null; LAMP_U.s2LSD.value.w = 0; for (const a of LAMP_U.s2LSA.value) a.w = 0; }

  draw(draw, cam) {
    const sm = this.r.shadowMap, S = this.size;
    for (const t of this.tiles) {
      if (!t.dirty) continue;
      t.dirty = false;
      this.rt.scissor.set(t.x, t.y, S, S);
      draw.call(sm, t.list, t.only ? this.figs : this.scene, cam);
    }
    this.figs.children.length = 0;
  }

  aim(t, pos, dir, tan, near, far, size) {
    const cam = t.cam;
    cam.fov = 2 * Math.atan(tan) * 180 / Math.PI; cam.aspect = 1; cam.near = near; cam.far = far; cam.updateProjectionMatrix();
    cam.position.copy(pos); cam.up.set(0, Math.abs(dir.y) > 0.98 ? 0 : 1, Math.abs(dir.y) > 0.98 ? 1 : 0);
    cam.lookAt(T.addVectors(pos, dir)); cam.updateMatrixWorld();
    t.sh._proj ||= new THREE.Matrix4(); t.sh._proj.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    t.sh._frustum.setFromProjectionMatrix(t.sh._proj);
    LAMP_U.s2LSM.value[t.i].multiplyMatrices(BIAS, t.sh._proj);
    LAMP_U.s2LSB.value[t.i].set(near, far, tan, size);
    t.dirty = true; this.pending = true;
  }

  // o: { pool, L, cam, focus, floor, dt, snap, every, figs, scale, own }
  update(o) {
    if (!this.n) return;
    const { pool, L, cam, dt, snap } = o, sc = o.scale || 1, amt = L.lampShadows ?? 1;
    if (amt <= 0) { if (LAMP_U.s2LSD.value.w > 0 || this.swap) this.reset(); return; }
    this.tick++; this.since += dt;
    const focus = this.focus.copy(o.focus);
    // judge lamps at chest height
    if (o.floor !== undefined && o.floor !== null) focus.y = clamp(focus.y, o.floor + 0.6 * sc, o.floor + 2.5 * sc);
    const inside = L.indoors > 0.5, sun = (0.2126 * L.sun[0] + 0.7152 * L.sun[1] + 0.0722 * L.sun[2]) / Math.PI;
    const amb = 0.2126 * L.amb[0] + 0.7152 * L.amb[1] + 0.0722 * L.amb[2];
    // by day outdoors a lamp's shadow is lost in the sun
    const least = inside ? 0.004 : Math.max(0.01, sun * 0.25, amb * 0.08);
    const live = [];
    let total = 0;
    for (const s of pool.slots) {
      const l = s.lamp; if (!l || l.leaving) continue;
      const P = s.l, d = P.position.distanceTo(focus), I = l.intensity * (l.veil ?? 1) * (l.fixedGain ? 1 : pool.gain) * lum(l.color);
      let e = lampEnergy(I, P.distance, P.decay, d);
      if (s.spot && e > 0) { V.subVectors(P.target.position, P.position).normalize(); D.subVectors(focus, P.position).normalize(); const c = Math.cos(P.angle); e *= clamp((V.dot(D) - c) / Math.max(1 - c, 1e-3) * 2); }
      if (!s.spot) total += e;
      live.push({ s, l, e, d });
    }
    if (snap || this.since >= GFX_EVERY) {
      this.since = 0;
      const held = new Set(this.tiles.map(t => t.lamp)), cand = [];
      for (const c of live) {
        const l = c.l; if (l.noShadow) continue;
        if (c.s.spot ? !l.wantsShadow : c.e < least && !l.wantsShadow) continue;
        D.subVectors(c.s.l.position, focus).normalize();
        cand.push({ ...c, e: Math.max(c.e, l.wantsShadow ? 1 : 0), dir: D.toArray(), held: held.has(l), asked: l.wantsShadow, auto: !!l.def.auto, hidden: !!l.hidden, fill: l.haze <= 0.35, lead: l.id === this.lead, real: realness(l) });
      }
      const pick = rankCasters(cand, this.lamps).map(c => c.l);
      for (const t of this.tiles) if (!t.only) t.keep = pick.includes(t.lamp);
      for (const l of pick) {
        if (held.has(l)) continue;
        const t = this.tiles.find(t => !t.only && !t.lamp) || this.tiles.find(t => !t.only && !t.keep && (snap || t.fade <= 0.02));
        if (!t) { this.since = GFX_EVERY * 0.6; continue; }
        t.lamp = l; t.fade = snap ? 1 : 0; t.keep = true; t.fresh = true;
      }
      for (const t of this.tiles) if (!t.only && !t.keep && snap) { t.lamp = null; t.fade = 0; }
      let cast = 0, far = 0; for (const c of live) if (!c.s.spot && pick.includes(c.l)) { cast += c.e; far = Math.max(far, c.d); }
      // a distant lamp boosted to reach the subject would glare on whatever stands beside it
      const most = 1 + (K.lampGatherMost - 1) * clamp(1.4 - far / (6 * sc), 0.25, 1);
      this.want = inside || sun < 0.15 ? gather(cast, Math.max(total - cast, 0), o.own ? K.lampGather * 0.4 : K.lampGather, most) : [1, 1];
      // indoors part of the cheated key passes to the lamps that cast
      this.trade = [1, 1];
      if (inside && !o.own && L.shadow < 0.99 && cast > 0.01 && sun > 0.01) {
        const give = Math.min(sun * 0.6 * K.lampTrade, cast * Math.max(0, most * 1.3 - this.want[0]));
        this.trade = [1 - give / (sun * 0.6), 1 + give / (cast * this.want[0])];
      }
    }
    const step = snap ? 1 : Math.min(1, dt / K.lampShadowFadeSec);
    this.gain[0] += (this.want[0] - this.gain[0]) * step; this.gain[1] += (this.want[1] - this.gain[1]) * step;
    const tr = this.trade || [1, 1]; this.swap ||= [1, 1];
    this.swap[0] += (tr[0] - this.swap[0]) * step; this.swap[1] += (tr[1] - this.swap[1]) * step;

    this.share(pool);

    let used = 0, turn = 0;
    const E = LAMP_U.s2LSE.value; E.set(0, 0, 0, 0);
    const every = o.every || snap || this.lamps < 2;
    for (const t of this.tiles) {
      if (t.only) continue;
      const A = LAMP_U.s2LSA.value[t.i], l = t.lamp, s = l?.slot;
      if (!l || !s || l.dead) { t.lamp = null; t.fade = 0; A.w = 0; if (l) this.since = 9; continue; }
      t.fade = clamp(t.fade + (t.keep ? step : -step));
      if (!t.keep && t.fade <= 0) { t.lamp = null; A.w = 0; this.since = 9; continue; }
      const P = s.l, moved = t.at.distanceToSquared(P.position) > 1e-4 || s.spot;
      if (t.fresh || every || moved || (this.tick + turn) % 2 === 0) {
        const d = Math.max(P.position.distanceTo(focus), 0.5);
        let tan, near, far = Math.max(P.distance, 2);
        if (s.spot) {
          D.subVectors(P.target.position, P.position).normalize(); tan = Math.tan(Math.min(P.angle * 1.05, 1.3)); near = 0.3;
          t.aim.copy(D);
        } else {
          // look at the ground around the subject; lamps overhead look mostly down
          F.copy(focus); if (o.floor !== undefined && o.floor !== null) F.y = o.floor + 0.5 * sc;
          D.subVectors(F, P.position).normalize();
          const over = clamp((-D.y - 0.5) / 0.4);
          D.lerp(DOWN, over * 0.6).normalize();
          if (t.fresh || snap) t.aim.copy(D); else t.aim.lerp(D, 1 - Math.exp(-4 * dt)).normalize();
          const cover = Math.max(K.lampShadowCoverM * sc, d * 0.9);
          tan = clamp(cover / d, Math.tan(0.6), Math.tan(1.2));
          // the fitting a lamp sits in must not black out the room
          near = l.def.shadowNear ?? (l.wantsShadow ? 0.3 : clamp(d * K.lampShadowClear, 0.35, 2.2 * sc));
          far = Math.min(far, d + Math.max(14 * sc, d * 2));
        }
        const kind = l.def.kind, size = l.def.size ?? (kind === 'window' ? 0.5 : kind === 'fire' || l.flicker >= 0.3 ? 0.22 : kind === 'candle' ? 0.04 : s.spot ? 0.06 : 0.12) * sc;
        this.aim(t, P.position, t.aim, tan, near, Math.max(far, near + 1), size);
        t.at.copy(P.position); t.fresh = false;
      }
      turn++;
      V.copy(P.position).applyMatrix4(cam.matrixWorldInverse);
      A.set(V.x, V.y, V.z, Math.min(1, (l.wantsShadow && s.spot ? 1 : K.lampShadow) * amt) * t.fade * (l.w ?? 1));
      const c = live.find(c => c.l === l);
      if (c && l.baked) E.setComponent(t.i, clamp(c.e / Math.max(total, 1e-4) * 1.5));
      used++;
    }
    if (this.body) used += this.bodies(this.tiles[this.n - 1], o, live, total, sun, amb, step, inside);
    LAMP_U.s2LSD.value.set(1 / this.size, K.lampShadowBaked * (1 - pool.share) * 2, 0, used);
  }

  // Hands light over to the lamps that cast.
  share(pool) {
    if (!this.n || !this.swap) return;
    for (const s of pool.slots) {
      const l = s.lamp; if (!l || s.spot) continue;
      const t = this.tiles.find(t => !t.only && t.lamp === l), f = t ? t.fade : 0;
      const base = l.baked ? pool.share : 1;
      const lit = (l.baked ? pool.share + (1 - pool.share) * K.lampShadowLive : 1) * this.gain[0] * (this.swap?.[1] ?? 1) * K.lampShadowBack;
      s.l.intensity = l.out * (base * this.gain[1] * (1 - f) + lit * f);
    }
  }

  // Figures throw a soft shadow away from whatever lights them most, which grounds them where the set's light is diffuse.
  bodies(t, o, live, total, sun, amb, step, inside) {
    const A = LAMP_U.s2LSA.value[t.i], focus = this.focus, sc = o.scale || 1, amt = o.L.lampShadows ?? 1;
    let best = null, bw = 0;
    for (const c of live) {
      if (c.s.spot || c.d < 1.2 * sc || c.l.noShadow || c.e <= 0.003) continue;
      const up = (c.s.l.position.y - focus.y) / c.d, casts = this.tiles.some(x => !x.only && x.lamp === c.l && x.keep);
      const w = c.e * realness(c.l) * (c.l.haze <= 0.35 ? 0.7 : 1) * (casts ? 2 : 1) * (c.l === t.lamp ? 1.5 : 1) * (up > 0.85 ? 0.6 : 1) * (c.l.hidden ? 0.2 : 1);
      if (w > bw) { bw = w; best = c; }
    }
    let k = 0;
    const kids = this.figs.children; kids.length = 0;
    if (best && o.figs && K.bodyShadow > 0 && (inside || best.e > sun * 0.6)) {
      // where the key already throws firm shadows, less is needed
      const firm = clamp((sun / (sun + amb + total + 1e-4)) * o.L.shadow * 1.6);
      k = K.bodyShadow * clamp(0.55 + total / (total + amb + sun * 0.5 + 1e-4), 0.55, 1) * (1 - 0.4 * firm) * (o.own ? 0.6 : 1) * Math.min(amt, 1.5);
      for (const [a, e] of o.figs) {
        const root = (e.fig || e).root; if (!root?.visible || root.userData.noContact || a.data?.noContact) continue;
        if (root.position.distanceTo(focus) < 8 * sc) kids.push(root);
        if (kids.length >= 12) break;
      }
      if (!kids.length) k = 0;
    }
    if (k > 0 && best.l !== t.lamp) {
      if (o.snap || t.k <= 0.02 || !t.lamp) { t.lamp = best.l; t.k = o.snap ? k : 0; t.fresh = true; } else k = 0;
    }
    t.k += (k - t.k) * step;
    if (t.k <= 0.01 || !t.lamp?.slot || !kids.length) { A.w = 0; kids.length = 0; if (!k) t.k = 0; return 0; }
    // stand back and up a little, so the shadow keeps a believable length
    const P = t.lamp.slot.l.position, floor = o.floor ?? focus.y - 1.2 * sc;
    F.set(focus.x, floor + 0.8 * sc, focus.z);
    D.subVectors(P, F); let d = D.length(); D.normalize();
    const hl = Math.hypot(D.x, D.z) || 1, y = clamp(D.y, 0.5, 0.82), hz = Math.sqrt(1 - y * y);
    if (Math.hypot(D.x, D.z) < 0.05) D.set(0.3, y, 0.2); else D.set(D.x / hl * hz, y, D.z / hl * hz);
    D.normalize();
    if (t.fresh || o.snap) t.aim.copy(D); else t.aim.lerp(D, 1 - Math.exp(-3 * o.dt)).normalize();
    t.fresh = false;
    d = clamp(d, 8 * sc, 12 * sc);
    V.copy(F).addScaledVector(t.aim, d);
    this.aim(t, V, D.copy(t.aim).negate(), 5.5 * sc / d, Math.max(0.3, d - 6 * sc), d + 10 * sc, 0.4 * sc);
    A.set(3.6 * sc, 0, 0, t.k);
    return 1;
  }
}
const GFX_EVERY = 0.3;
