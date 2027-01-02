// Local participating media: fog boxes, light shafts, spot cones, light through blinds and
// bundles of beams through bullet holes. Each volume is a proxy box whose fragments march the
// view ray through an analytic shape.
import * as THREE from '../vendor/three.module.min.js';
import { COMMON, LIGHTS_GLSL } from './shaders.js';
import { toColor, toVec } from './lights.js';

const VERT = /* glsl */`
varying vec3 vW;
void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

// Local space: x,z in -0.5..0.5 across, y from 0 (source) to 1 (end).
const FRAG = /* glsl */`
${COMMON}
${LIGHTS_GLSL}
uniform mat4 invM;
uniform vec3 col, amb, sizeM;
uniform vec4 a;   // density, spread (end/start ratio inverse), softness, falloff along length
uniform vec4 b;   // noise, noise scale, anisotropy, seed
uniform vec4 c;   // pattern param x, y, z, lit by scene lights
uniform vec3 wind;
uniform sampler2D noiseTex;
uniform sampler2D depthTex;
uniform vec4 res; // 1/w, 1/h, near, far
varying vec3 vW;

float nz3(vec3 p){
  // cheap 3D noise from two slices of the 2D texture
  float z = floor(p.z), f = fract(p.z); f = f * f * (3.0 - 2.0 * f);
  vec2 o = vec2(37.0, 17.0) / 64.0;
  vec2 uv = p.xy / 16.0;
  return mix(texture(noiseTex, uv + o * z).g, texture(noiseTex, uv + o * (z + 1.0)).g, f);
}
float shape(vec3 p){
  float y = p.y;
  #if SHAPE == 0
    vec3 q = abs(vec3(p.x, y - 0.5, p.z)) * 2.0;
    vec3 e = 1.0 - smoothstep(vec3(1.0 - a.z), vec3(1.0), q);
    return e.x * e.y * e.z * mix(1.0, 1.0 - y, a.w);
  #elif SHAPE == 1
    float r = length(vec3(p.x, y - 0.5, p.z)) * 2.0;
    return 1.0 - smoothstep(1.0 - a.z, 1.0, r);
  #else
    float k = mix(a.y, 1.0, y);
    vec2 q = p.xz * 2.0 / max(k, 1e-3);
    float along = (a.w > 0.0 ? pow(max(1.0 - y, 1e-5), a.w) : 1.0) * smoothstep(0.0, 0.04, y);
    #if SHAPE == 2
      float r = length(q);
      return (1.0 - smoothstep(1.0 - a.z, 1.0, r)) * along * (0.6 + 0.4 * (1.0 - r));
    #elif SHAPE == 5
      // bundle of thin beams
      vec2 g = (q * 0.5 + 0.5) * c.xy;
      vec2 id = floor(g), f = fract(g) - 0.5;
      float h = mxHash(id + b.w);
      vec2 off = (vec2(mxHash(id + 3.1 + b.w), mxHash(id + 7.7 + b.w)) - 0.5) * 0.6;
      float r = length(f - off) / (0.06 + 0.1 * fract(h * 13.0));
      float inside = step(abs(q.x), 1.0) * step(abs(q.y), 1.0);
      return step(1.0 - c.z, h) * (1.0 - smoothstep(0.3, 1.0, r)) * along * inside;
    #else
      vec2 e = 1.0 - smoothstep(vec2(1.0 - a.z), vec2(1.0), abs(q));
      float m = e.x * e.y;
      #if SHAPE == 4
        float s = fract((q.y * 0.5 + 0.5) * c.x);
        m *= smoothstep(0.0, 0.12, s) * (1.0 - smoothstep(c.y - 0.12, c.y, s));
        if (c.z > 0.0) m *= smoothstep(0.02, 0.05, abs(fract((q.x * 0.5 + 0.5) * c.z) - 0.5) * -1.0 + 0.5);
      #endif
      return m * along;
    #endif
  #endif
}
float phase(float cs, float g){ float g2 = g * g; return (1.0 - g2) / pow(max(1.0 + g2 - 2.0 * g * cs, 1e-3), 1.5) * 0.25; }

void main(){
  vec3 ro = cameraPosition, rd = normalize(vW - ro);
  vec3 lo = (invM * vec4(ro, 1.0)).xyz, ld = mat3(invM) * rd;
  vec3 inv = 1.0 / (ld + vec3(1e-7));
  vec3 t0 = (vec3(-0.5, 0.0, -0.5) - lo) * inv, t1 = (vec3(0.5, 1.0, 0.5) - lo) * inv;
  vec3 tn = min(t0, t1), tf = max(t0, t1);
  float ta = max(max(tn.x, tn.y), max(tn.z, 0.0)), tb = min(min(tf.x, tf.y), tf.z);
  #ifdef USE_DEPTH
    float d = texture2D(depthTex, gl_FragCoord.xy * res.xy).r;
    float zv = res.z * res.w / (res.w - d * (res.w - res.z));
    vec3 fw = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
    tb = min(tb, zv / max(dot(rd, fw), 1e-3));
  #endif
  if (tb <= ta) discard;
  float len = tb - ta, dt = len / float(STEPS);
  float j = fract(mxIgn(gl_FragCoord.xy) + b.w * 0.618);
  vec3 axis = normalize(mat3(transpose(invM)) * vec3(0.0, 1.0, 0.0));
  #if SHAPE >= 2
  float ph = mix(1.0, phase(dot(rd, -axis), b.z) * 2.0, 0.7);
  #else
  float ph = 1.0;
  #endif
  vec3 acc = vec3(0.0); float T = 1.0;
  for (int i = 0; i < MXN(STEPS); i++) {
    float t = ta + (float(i) + j) * dt;
    vec3 p = lo + ld * t;
    float s = shape(p);
    if (s <= 0.001) continue;
    vec3 w = ro + rd * t;
    if (b.x > 0.0) {
      #if SHAPE >= 2
      // streaks run along the beam
      vec3 sp = vec3(p.x * sizeM.x, p.z * sizeM.z, p.y * 0.3) * b.y * 2.0 + wind * mxTime;
      #else
      vec3 sp = w * b.y + wind * mxTime;
      #endif
      float n = nz3(sp + b.w);
      s *= mix(1.0, smoothstep(0.2, 0.8, n) * 1.8, b.x);
    }
    #if SHAPE >= 2
    s *= smoothstep(0.4, 3.0, t); // thin out around the lens
    #endif
    float ext = s * a.x * dt;
    vec3 L = col * ph + amb;
    #if LIT > 0
    if (c.w > 0.0 && MX_LIGHTS.x > 0.5) {
      int cell = mxCell(w);
      if (cell >= 0) {
        vec4 ids = mxCellFetch(cell);
        for (int k = 0; k < LIT; k++) {
          if (ids[k] < 0.5) break;
          int li = int(ids[k]) - 1;
          vec4 A = mxLd(li, 0); vec3 Lw = A.xyz - w; float d2 = dot(Lw, Lw);
          if (d2 > A.w * A.w) continue;
          vec4 B = mxLd(li, 1), C = mxLd(li, 2), D = mxLd(li, 3);
          vec3 l = Lw * inversesqrt(max(d2, 1e-4));
          float att = mxAttenL(li, max(d2, 0.5), A.w, D.y);
          if (C.w > -1.5) att *= smoothstep(C.w, D.x, dot(-l, C.xyz));
          L += B.rgb * att * phase(dot(rd, l), b.z) * 0.6 * c.w;
        }
      }
    }
    #endif
    float tr = exp(-ext);
    acc += T * (1.0 - tr) * L;
    T *= tr;
  }
  acc *= 1.0 - MX_TIME.w * 0.8;
  #if SHAPE >= 2
  gl_FragColor = vec4(clamp(acc, vec3(0.0), vec3(50.0)), 0.0);
  #else
  gl_FragColor = vec4(clamp(acc, vec3(0.0), vec3(50.0)), 1.0 - T);
  #endif
}`;

const SHAPES = { fog: 0, box: 0, mist: 0, smoke: 0, sphere: 1, ball: 1, cone: 2, spot: 2, beam: 2, shaft: 3, rays: 3, godray: 3, god_rays: 3, blinds: 4, holes: 5, beams: 5, bullets: 5 };

export function createVolumes(R, globals) {
  const geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const scene = new THREE.Scene();
  const shared = { depthTex: { value: null }, res: { value: new THREE.Vector4() }, noiseTex: globals.U.mxNoise };
  const V = {
    list: [], scene, shared, ambient: new THREE.Color(0.05, 0.05, 0.05), gain: 1, lightGain: 1, fogGain: 1, deferred: false, sunDir: new THREE.Vector3(0, 1, 0), sunCol: new THREE.Color(1, 1, 1),

    add(d = {}) {
      const type = d.type || d.kind || (d.light ? 'cone' : d.target || d.dir || d.to ? 'shaft' : 'fog');
      const shape = SHAPES[type] ?? 0, beam = shape >= 2;
      const v = { type, shape, d: { ...d }, enabled: true, intensity: d.intensity ?? 1, color: toColor(d.color ?? (beam ? 0xfff4e0 : 0xffffff)), seed: d.seed ?? (V.n = (V.n || 0) + 1) * 1.37 };
      const U = {
        mxG: globals.U.mxG, mxLights: globals.U.mxLights, ...shared,
        invM: { value: new THREE.Matrix4() }, col: { value: new THREE.Color() }, amb: { value: new THREE.Color() }, sizeM: { value: new THREE.Vector3(1, 1, 1) },
        a: { value: new THREE.Vector4() }, b: { value: new THREE.Vector4() }, c: { value: new THREE.Vector4() }, wind: { value: new THREE.Vector3() },
      };
      const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, transparent: true, depthWrite: false, depthTest: false, fog: false,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
      const mesh = new THREE.Mesh(geo, mat); mesh.name = 'mx:volume'; mesh.userData.noGI = mesh.userData.noAO = true; mesh.renderOrder = 50; mesh.matrixAutoUpdate = false;
      v.object = mesh; v.U = U;
      v.set = p => { Object.assign(v.d, p); if (p.intensity !== undefined) v.intensity = p.intensity; if (p.color !== undefined) v.color = toColor(p.color); if (p.enabled !== undefined) v.enabled = p.enabled; layout(v); return v; };
      v.remove = () => { const i = V.list.indexOf(v); if (i >= 0) V.list.splice(i, 1); v.dead = true; mesh.removeFromParent(); mat.dispose(); };
      v.dispose = v.remove;
      layout(v); configure(v); attach(v);
      V.list.push(v); return v;
    },
    clear() { for (const v of [...V.list]) v.remove(); },
    dispose() { V.clear(); geo.dispose(); },
    stash() { const out = V.list.filter(v => { if (v.d.temp) { v.remove(); return false; } v.object.removeFromParent(); return true; }); V.list = []; return out; },
    unstash(list) { for (const v of list) if (!v.dead) { configure(v); attach(v); V.list.push(v); } },
    setQuality() { V.deferred = R.q.vol > 0; for (const v of V.list) { configure(v); attach(v); } },
    get count() { let n = 0; for (const v of V.list) if (v.object.visible) n++; return n; },
    update() {
      if (!V.deferred) return;
      for (const v of V.list) {
        const d = v.d, U = v.U;
        let k = v.intensity * (v.shape < 2 ? V.fogGain : d.light || d.sun ? V.lightGain : V.gain);
        if (d.light) {
          const l = d.light;
          if (!l.parent || !l.visible || l.intensity <= 0) k = 0;
          else { followLight(v, l); U.col.value.copy(l.power || l.color).multiplyScalar(k * (d.gain ?? 0.006) * (l.equiv ?? 1)); }
          v.object.visible = v.enabled && k > 0; continue;
        }
        if (d.parent || d.follow) layout(v);
        if (v.shape >= 2) {
          if (d.sun) U.col.value.copy(V.sunCol).multiply(v.color).multiplyScalar(k * 0.25);
          else U.col.value.copy(v.color).multiplyScalar(k * (v.shape === 5 ? 1.2 : 0.35));
          U.amb.value.setRGB(0, 0, 0);
        } else {
          U.col.value.setRGB(0, 0, 0);
          U.amb.value.copy(V.ambient).multiply(v.color).multiplyScalar(k);
          if (d.emit) U.amb.value.add(toColor(d.emit).multiplyScalar((d.emitK ?? 1) * k));
        }
        v.object.visible = v.enabled && k > 0;
      }
    },
  };

  function configure(v) {
    const q = R.q, m = v.object.material;
    const steps = v.shape === 5 ? Math.max(12, q.vol * 2) : v.shape === 4 ? Math.max(8, q.vol) : Math.max(5, Math.round(q.vol * 0.6));
    const lit = v.shape < 2 && v.d.lit !== false ? (q.detail >= 3 ? 4 : q.detail >= 1 ? 2 : 0) : 0;
    const key = `${steps}|${lit}|${V.deferred}`;
    if (v.key === key) return; v.key = key;
    m.defines = { SHAPE: v.shape, STEPS: steps, LIT: lit, ...(V.deferred ? { USE_DEPTH: '' } : {}) };
    m.needsUpdate = true;
  }
  function attach(v) { if (V.deferred) scene.add(v.object); else v.object.removeFromParent(); } // off on the minimal tier

  const _p = new THREE.Vector3(), _t = new THREE.Vector3(), _d = new THREE.Vector3(), _x = new THREE.Vector3(), _z = new THREE.Vector3(), _s = new THREE.Vector3(), _m = new THREE.Matrix4();
  function place(v, origin, dir, sx, sy, sz, side) {
    // basis: y along dir
    if (side) _x.copy(side); else _x.set(1, 0, 0);
    if (Math.abs(_x.dot(dir)) > 0.95) _x.set(0, 0, 1);
    _z.crossVectors(_x, dir).normalize(); _x.crossVectors(dir, _z).normalize();
    _m.makeBasis(_x, dir, _z).scale(_s.set(sx, sy, sz)).setPosition(origin);
    v.object.matrix.copy(_m); v.object.matrixWorld.copy(_m); v.object.matrixWorldNeedsUpdate = false;
    v.U.invM.value.copy(_m).invert(); v.U.sizeM.value.set(sx, sy, sz);
  }
  function followLight(v, l) {
    const len = v.d.length ?? Math.min(l.distance, 20), r = Math.tan(Math.min(l.angle, 1.3)) * len;
    place(v, l.wpos, l.wdir, r * 2, len, r * 2);
    v.U.a.value.y = Math.min(1, (v.d.r0 ?? 0.05) / Math.max(r, 1e-3));
    v.U.a.value.z = Math.max(0.2, l.penumbra ?? 0.5);
  }
  function layout(v) {
    const d = v.d, U = v.U, beam = v.shape >= 2;
    toVec(d.pos || d.from || [0, 0, 0], _p);
    const host = d.parent || d.follow;
    if (host?.isObject3D) { host.updateMatrixWorld(); _p.applyMatrix4(host.matrixWorld); }
    let sx, sy, sz;
    if (!beam) {
      const b = d.box || d.bounds;
      if (Array.isArray(b) && b.length === 6) { sx = b[3] - b[0]; sy = b[4] - b[1]; sz = b[5] - b[2]; _p.set((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2); }
      else if (d.radius) sx = sy = sz = d.radius * 2;
      else { const s = d.size ?? [6, 3, 6]; [sx, sy, sz] = Array.isArray(s) ? s : [s, s, s]; }
      _p.y -= sy / 2; _d.set(0, 1, 0);
      const yaw = d.yaw || 0; place(v, _p, _d, sx, sy, sz, new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)));
    } else {
      let len = d.length ?? 6;
      const to = d.target || d.to;
      if (to) { toVec(to, _t); if (host?.isObject3D) _t.applyMatrix4(host.matrixWorld); _d.subVectors(_t, _p); len = d.length ?? _d.length(); _d.normalize(); }
      else if (d.dir) { toVec(d.dir, _d).normalize(); if (host?.isObject3D) _d.transformDirection(host.matrixWorld); }
      else if (d.sun) _d.copy(V.sunDir).negate();
      else _d.set(0, -1, 0);
      let side = null;
      if (v.shape === 2) {
        const r1 = d.radius ?? d.r1 ?? Math.tan(d.angle ?? 0.3) * len, r0 = d.r0 ?? Math.min(0.1, r1 * 0.2);
        sx = sz = Math.max(r1, r0) * 2; v.spread = r0 / Math.max(r1, r0);
      } else {
        const s = d.size ?? [1.5, 2]; const w = Array.isArray(s) ? s[0] : s, h = Array.isArray(s) ? s[1] : s;
        const grow = d.spread ?? 1.15; sx = w * grow; sz = h * grow; v.spread = 1 / grow;
        // keep the opening's width horizontal
        side = d.side ? toVec(d.side).normalize() : new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), _d);
        if (side.lengthSq() < 1e-4) side.set(1, 0, 0); side.normalize();
      }
      sy = len; place(v, _p, _d, sx, sy, sz, side);
    }
    const dens = d.density ?? (beam ? (v.shape === 5 ? 2.5 : 0.35) : 0.08);
    U.a.value.set(dens, v.spread ?? 1, Math.max(1e-3, d.soft ?? (beam ? 0.35 : 0.6)), d.falloff ?? (beam ? 1.2 : 0));
    U.b.value.set(d.noise ?? (v.shape === 5 ? 0.2 : beam ? 0.5 : 0.7), d.noiseScale ?? (beam ? 1.5 : 0.6), d.aniso ?? 0.5, v.seed);
    if (v.shape === 4) U.c.value.set(d.slats ?? 14, d.open ?? 0.5, d.panes ?? 0, 0);
    else if (v.shape === 5) U.c.value.set(d.grid?.[0] ?? 10, d.grid?.[1] ?? 8, d.fill ?? 0.3, 0);
    else U.c.value.set(0, 0, 0, beam ? 0 : d.lit === false ? 0 : (d.lit ?? 1));
    toVec(d.wind || (beam ? [0.05, 0.02, 0.1] : [0.08, 0.03, 0.05]), U.wind.value);
  }
  return V;
}
