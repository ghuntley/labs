// Skinned characters: assembly from parts, animation blending, cloth sway, gaze.
import * as THREE from './three.js';
import { pack, tex } from './assets.js';
import { patch, G } from './materials.js';

let shared, anims, hair, common;
export async function loadCast() {
  if (common) return;
  const [s, a, h, suit, suitN, eye, cloth, clothN, mask, hairT] = await Promise.all([pack('cast'), pack('anims'), pack('hair'), tex('suit'), tex('suit_n', { srgb: false }),
    tex('eye'), tex('cloth'), tex('cloth_n', { srgb: false }), tex('skin_m', { srgb: false }), tex('hair', { clamp: true })]);
  shared = s; anims = a; hair = h; common = { suit, suitN, eye, cloth, clothN, mask, hairT };
  anims.bi = Object.fromEntries(s.bones.map((b, i) => [b, i]));
  anims.track = a.tracks.map(t => anims.bi[t]);
}

const geos = new Map();
function geometry(body, B, parts) {
  const key = body + parts.join();
  if (geos.has(key)) return geos.get(key);
  let nv = 0, ni = 0;
  for (const p of parts) { nv += B.v[p + '.p'].length / 3; ni += shared.v[p + '.i'].length; }
  const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), ji = new Uint8Array(nv * 4), jw = new Uint8Array(nv * 4), aux = new Uint8Array(nv * 2), idx = new Uint16Array(ni);
  let o = 0, io = 0;
  for (const p of parts) {
    const P = B.v[p + '.p'], N = B.v[p + '.n'], n = P.length / 3, S = shared.v;
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) { pos[(o + i) * 3 + k] = P[k * n + i] / 8000; nrm[(o + i) * 3 + k] = N[k * n + i] / 127; }
      uv[(o + i) * 2] = S[p + '.uv'][i * 2] / 2000; uv[(o + i) * 2 + 1] = S[p + '.uv'][i * 2 + 1] / 2000;
    }
    ji.set(S[p + '.j'], o * 4); jw.set(S[p + '.w'], o * 4); aux.set(S[p + '.a'], o * 2);
    const I = S[p + '.i']; for (let i = 0; i < I.length; i++) idx[io + i] = I[i] + o;
    o += n; io += I.length;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(ji, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(jw, 4, true)); g.setAttribute('aux', new THREE.BufferAttribute(aux, 2, false));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  // expressions as a per-vertex delta pair, driven by uniforms (cheaper than morph targets)
  const ex = new Float32Array(nv * 3), bl = new Float32Array(nv * 3);
  if (parts[0] === 'head') for (const [e, arr] of [['talk', ex], ['blink', bl]]) {
    const I = shared.v[e + '.i'], D = shared.v[e + '.d'];
    for (let i = 0; i < I.length; i++) for (let k = 0; k < 3; k++) arr[I[i] * 3 + k] = D[i * 3 + k] / 100000;
  }
  g.setAttribute('exT', new THREE.BufferAttribute(ex, 3)); g.setAttribute('exB', new THREE.BufferAttribute(bl, 3));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.6);
  geos.set(key, g); return g;
}

function hairGeo(name) {
  const key = 'h:' + name; if (geos.has(key)) return geos.get(key);
  const P = hair.v[name + '.p'], s = hair.scale[name + '.p'], N = hair.v[name + '.n'], T = hair.v[name + '.uv'];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(P, v => v * s), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(N, v => v / 127), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(T, v => v / 8191), 2));
  g.setIndex(new THREE.BufferAttribute(hair.v[name + '.i'], 1)); g.computeBoundingSphere();
  geos.set(key, g); return g;
}

function bodyMaterial(skin, look) {
  const U = v => ({ value: v }), C = c => U(new THREE.Color(c));
  const u = { tSuit: U(common.suit), tSuitN: U(common.suitN), tEye: U(common.eye), tCloth: U(common.cloth), tClothN: U(common.clothN), tMask: U(common.mask),
    c1: C(look.c1 ?? 0x8a7458), c2: C(look.c2 ?? 0x5a4634), c3: C(look.c3 ?? 0xb08a50), cHair: C(look.hc ?? 0x2a1c14), uScalp: U(look.scalp ?? (look.hair ? 0.85 : 0.25)),
    uSkin: C(look.tint ?? 0xffffff), uEx: U(new THREE.Vector2()), uAura: U(new THREE.Vector4(0, 0, 0, 0)), uStone: U(look.stone ? 1 : 0), uGhost: U(look.ghost ? 1 : 0), uSuitK: U(look.suitK ?? 0), uHip: U(1) };
  const m = new THREE.MeshStandardMaterial({ map: skin, roughness: 0.8, side: THREE.DoubleSide });
  patch(m, 'body', {
    uniforms: u, rim: '0.',
    vhead: 'attribute vec2 aux; attribute vec3 exT; attribute vec3 exB; uniform vec2 uEx; varying vec2 vAux; varying vec3 vRest;',
    vbegin: 'vAux = aux; vRest = position; transformed += exT * uEx.x + exB * uEx.y;',
    fhead: `uniform sampler2D uWear; uniform sampler2D tSuit, tSuitN, tEye, tCloth, tClothN, tMask; uniform vec3 c1, c2, c3, cHair, uSkin; uniform vec3 uFill; uniform float uHip, uScalp, uStone, uGhost, uSuitK; uniform vec4 uAura; varying vec2 vAux; varying vec3 vRest;`,
    fcolor: `
      float slot = floor(vAux.x + .5); gAO = vAux.y / 255.;
      vec3 rest = vRest; vec2 cuv = vec2(rest.x + rest.z * .6, rest.y - rest.z * .4) * 5.;
      vec3 cl = texture2D(tCloth, cuv).rgb * 1.9;
      float rough = .85, metal = 0.; vec3 pn = vec3(0., 0., 1.); float isCloth = 0.;
      if (slot < .5) { vec2 mk = texture2D(tMask, vMapUv).rg; diffuseColor.rgb *= uSkin; diffuseColor.rgb = mix(diffuseColor.rgb, cHair * (.6 + .8 * texture2D(uNoise, vMapUv * 40.).b), mk.r * uScalp); rough = mix(.52, .38, mk.g); }
      else if (slot < 2.5) { diffuseColor.rgb = (slot < 1.5 ? c1 : c2) * cl; isCloth = 1.; rough = .9; }
      else if (slot < 3.5) { diffuseColor.rgb = c3 * (.7 + .5 * sin(vMapUv.y * 120. + vMapUv.x * 60.) * .5 + .25); rough = .7; }
      else if (slot < 4.5) { diffuseColor.rgb = vec3(.07, .045, .03); rough = .45; }
      else if (slot < 5.5) { diffuseColor.rgb = texture2D(tEye, vMapUv).rgb; rough = .08; }
      else if (slot < 6.5) { diffuseColor.rgb = vec3(.5, .52, .55); rough = .4; metal = .6; }
      else if (slot < 7.5) { diffuseColor.rgb = vec3(.03); rough = .7; }
      else { vec3 s = texture2D(tSuit, vMapUv).rgb;
        diffuseColor.rgb = s * mix(c1, c2, (1. - smoothstep(uHip - .02, uHip + .04, rest.y))) * 1.5; isCloth = 2.; rough = mix(.8, .45, uSuitK); metal = uSuitK * .3; }
      if (slot < .5) gSss = vec4(1., .45, .3, .4);
      else if (isCloth > .5) gSss = vec4(1., .9, .8, .2);
      #ifdef DETAIL
      if (isCloth > .5) { // dust at the hem and rubbed folds
        vec3 wr = texture2D(uWear, cuv * .23).rgb;
        float hem = (1. - smoothstep(.05, .5, rest.y + (wr.r - .5) * .3)) * .5;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.1, 1., .85) + .02, hem);
        rough = clamp(rough + (wr.r - .4) * .2, .2, 1.);
      }
      #endif
      if (uStone > .5) { float n = texture2D(uNoise, rest.xy * 1.3 + rest.z).r; diffuseColor.rgb = c1 * (.8 + .3 * n); rough = .45; metal = uSuitK; isCloth = 0.;
        gSss = uSuitK > .5 ? vec4(0.) : vec4(1., .8, .6, .5);
        diffuseColor.rgb *= mix(vec3(.6, .58, .52), vec3(1.), smoothstep(.3, .9, gAO + (n - .5) * .4)); }`,
    frough: 'roughnessFactor = rough;', fmetal: 'metalnessFactor = metal;',
    fnormal: `
      #ifdef DETAIL
      if (isCloth > .5) { vec2 q = isCloth > 1.5 ? vMapUv : cuv; vec3 tn = isCloth > 1.5 ? texture2D(tSuitN, q).xyz * 2. - 1. : vec3((texture2D(tClothN, q).xy - .5) * 1.2, 1.);
        vec3 dp1 = dFdx(-vViewPosition), dp2 = dFdy(-vViewPosition); vec2 d1 = dFdx(q), d2 = dFdy(q);
        vec3 p2 = cross(dp2, normal), p1 = cross(normal, dp1); vec3 T = p2 * d1.x + p1 * d2.x, B = p2 * d1.y + p1 * d2.y;
        float im = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20)); normal = normalize(mat3(T * im, B * im, normal) * tn); }
      #endif`,
    flight: `
      { float rim = pow(1. - saturate(dot(normal, geometryViewDir)), 3.);
        reflectedLight.indirectDiffuse += uFill * material.diffuseColor * (.25 + .75 * saturate(dot(normal, normalize(vec3(.5, .6, .65)))));
        if (isCloth > .5) reflectedLight.indirectDiffuse += (reflectedLight.indirectDiffuse + reflectedLight.directDiffuse * .3) * rim * .8;
        if (slot < .5 && uStone < .5) reflectedLight.directDiffuse += uSunCol * material.diffuseColor * vec3(.06, .02, .01);
        // rim light from behind and above, to lift figures off the background
        { float edge = pow(1. - saturate(dot(nonPerturbedNormal, geometryViewDir)), 3.5);
          float key = saturate(dot(nonPerturbedNormal, normalize(vec3(-.6, .6, -.5))) * .8 + .45);
          reflectedLight.indirectDiffuse += (uRim * 1.6 + uFill * .5) * edge * key * (material.diffuseColor * 1.5 + .12); }
        reflectedLight.indirectDiffuse += uAura.rgb * uAura.a * (rim * rim * 1.6 + .02);
        if (uGhost > .5) { reflectedLight.directDiffuse *= .1; reflectedLight.indirectDiffuse = uAura.rgb * (rim * 3. + .25) * (.7 + .3 * sin(vW.y * 40. - uTime * 4.)); reflectedLight.directSpecular *= 0.; reflectedLight.indirectSpecular *= 0.; } }`,
  });
  m.userData.u = u; return m;
}

function hairMaterial(color) {
  const m = new THREE.MeshStandardMaterial({ map: common.hairT, color, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.55 });
  return patch(m, 'hair', { uniforms: {}, rim: '1.5', fmap: 'gSss = vec4(1., .7, .5, .35);', fnormal: 'normal = normalize(vNormal);', flight: 'reflectedLight.indirectDiffuse *= 1.2;' });
}

const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3();
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

export class Actor {
  static async create(look) {
    await loadCast();
    const body = look.body || 'youth';
    const [B, skin] = await Promise.all([pack('cast_' + body), tex('skin_' + (look.skin || 's0'))]);
    return new Actor(look, body, B, skin);
  }
  constructor(look, body, B, skin) {
    this.look = look; this.B = B;
    const outfit = look.outfit || 'robe';
    const parts = outfit === 'robe' ? ['head', 'hands', 'feet', 'robe'] : ['head', 'hands', 'suit'];
    if (look.extra) parts.push(...[].concat(look.extra));
    this.robe = outfit === 'robe';
    this.root = new THREE.Group(); this.inner = new THREE.Group(); this.root.add(this.inner);
    const J = B.v.joints; this.J = J;
    this.bones = shared.bones.map((n, i) => { const b = new THREE.Bone(); b.name = n; return b; });
    shared.parents.forEach((p, i) => {
      const b = this.bones[i]; b.position.set(J[i * 3], J[i * 3 + 1], J[i * 3 + 2]);
      if (p >= 0) { b.position.sub(_v.set(J[p * 3], J[p * 3 + 1], J[p * 3 + 2])); this.bones[p].add(b); }
    });
    this.hipY = J[1];
    this.mat = bodyMaterial(skin, look); this.u = this.mat.userData.u; this.u.uHip.value = J[1];
    this.mesh = new THREE.SkinnedMesh(geometry(body, B, parts), this.mat);
    this.mesh.add(this.bones[0]); this.mesh.bind(new THREE.Skeleton(this.bones));
    this.mesh.castShadow = !look.ghost; this.mesh.receiveShadow = true;
    this.inner.add(this.mesh);
    this.bi = anims.bi; this.head = this.bones[this.bi.head];
    const items = [];
    if (!look.stone && !parts.includes('veil')) {
      items.push(body === 'maid' || body === 'matron' ? 'browf' : 'brow');
      if (look.hair && !parts.includes('hood')) items.push(look.hair);
      if (look.beard) items.push(look.beard);
    }
    if (items.length) {
      this.hmat = hairMaterial(new THREE.Color(look.hc ?? 0x2a1c14).multiplyScalar(1.6));
      const hi = this.bi.head;
      for (const it of items) {
        const m = new THREE.Mesh(hairGeo(it), this.hmat), hr = hair.items[it].hr;
        m.position.set(B.hc[0] - J[hi * 3], B.hc[1] - J[hi * 3 + 1], B.hc[2] - J[hi * 3 + 2]);
        m.scale.set(B.hr[0] / hr[0], B.hr[1] / hr[1], B.hr[2] / hr[2]); m.castShadow = !it.startsWith('brow');
        this.head.add(m);
      }
    }
    if (look.scale) this.inner.scale.setScalar(look.scale);
    this.height = B.height * (look.scale || 1);
    this.layers = []; this.cur = null; this.t = Math.random() * 10; this.speed = 0; this.phase = Math.random();
    this.lookAt = null; this.yaw = 0; this.pitch = 0; this.talk = 0; this.blinkT = 2; this.sway = new THREE.Vector2(); this.swayV = new THREE.Vector2();
    this.prev = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.lean = 0; this.loco = true; this.float = false;
    this.pose = new Float32Array(this.bones.length * 4); this.acc = new Float32Array(this.bones.length * 4);
    this.play(look.idle || 'idle', 0);
    if (look.stone) { this.play(look.pose || 'idle', 0); this.cur.t = look.poseT ?? 0.5; this.frozen = true; this.update(0); }
  }
  get idle() { return this.float ? 'float' : this.look.idle || 'idle'; }

  play(name, fade = 0.25, { once = false, rate = 1, then = null } = {}) {
    const c = anims.clips[name] || anims.clips.idle;
    if (this.cur?.name === name && !once) return;
    for (const l of this.layers) l.out = true;
    const l = { name, c, t: once ? 0 : Math.random() * (c.frames / c.fps) * (c.loop ? 1 : 0), w: fade ? 0 : 1, fade: fade || 0.001, once: once || !c.loop, rate, then };
    if (!fade) this.layers.length = 0;
    this.layers.push(l); this.cur = l; if (this.layers.length > 4) this.layers.shift();
  }
  act(name, rate = 1, then = null) { this.play(name, 0.12, { once: true, rate, then: then || 'auto' }); }
  hold(name) { this.held = name; }

  sample(c, t, w, first) {
    const R = anims.v.rot, root = anims.v.root, nt = anims.track.length;
    let f = t * c.fps; const n = c.frames;
    if (c.loop) f = ((f % n) + n) % n; else f = Math.min(Math.max(f, 0), n - 1);
    const i0 = Math.floor(f), i1 = c.loop ? (i0 + 1) % n : Math.min(i0 + 1, n - 1), k = f - i0;
    const a = (c.start + i0), b = (c.start + i1);
    for (let j = 0; j < nt; j++) {
      const p = (a * nt + j) * 4, q = (b * nt + j) * 4, o = anims.track[j] * 4;
      let x = R[p] + (R[q] - R[p]) * k, y = R[p + 1] + (R[q + 1] - R[p + 1]) * k, z = R[p + 2] + (R[q + 2] - R[p + 2]) * k, ww = R[p + 3] + (R[q + 3] - R[p + 3]) * k;
      const A = this.acc;
      if (first) { A[o] = x * w; A[o + 1] = y * w; A[o + 2] = z * w; A[o + 3] = ww * w; }
      else { const s = (A[o] * x + A[o + 1] * y + A[o + 2] * z + A[o + 3] * ww) < 0 ? -w : w; A[o] += x * s; A[o + 1] += y * s; A[o + 2] += z * s; A[o + 3] += ww * s; }
    }
    for (let k2 = 0; k2 < 3; k2++) this.rt[k2] += (root[a * 3 + k2] + (root[b * 3 + k2] - root[a * 3 + k2]) * k) * w;
  }

  // speed in m/s drives locomotion unless an action or held pose is playing.
  update(dt, speed = 0) {
    this.t += dt; this.speed = speed;
    const C = anims.clips;
    const busy = this.cur.once && !this.cur.done;
    if (!this.frozen && !busy) {
      if (this.held) this.play(this.held, 0.25);
      else if (speed > 0.3) {
        const want = this.float ? 'swim' : this.sneak ? 'sneak' : this.carry ? 'carry' : speed < 2.3 ? 'walk' : speed < 6.2 ? 'jog' : 'run';
        if (this.cur.name !== want) { const ph = this.cur.c.speed ? (this.cur.t * this.cur.c.fps / this.cur.c.frames) % 1 : 0; this.play(want, 0.2); this.cur.t = ph * C[want].frames / C[want].fps; }
      } else if (this.cur.done || ['walk', 'jog', 'run', 'sneak', 'swim', 'carry'].includes(this.cur.name) || this.wasHeld) this.play(this.idle, 0.25);
      this.wasHeld = !!this.held;
    } else if (busy && speed > 1 && this.cur.cancel !== false && this.cur.t > 0.15 && !this.held) { this.cur.done = true; }
    // advance layers
    let tot = 0;
    for (const l of this.layers) {
      let r = l.rate;
      if (l.c.speed) { const nat = { walk: 1.5, jog: 4.2, run: 6.8, sneak: 1.3, carry: 1.3 }[l.name] || 1.5; r = Math.min(1.8, Math.max(0.6, speed / nat)); }
      if (!this.frozen) l.t += dt * r;
      const dur = l.c.frames / l.c.fps;
      if (l.once && l.t >= dur) { l.t = dur; if (!l.stay) l.done = true; }
      l.w = l.out ? l.w - dt / (this.cur.fade) : Math.min(1, l.w + dt / l.fade);
      if (this.frozen) l.w = 1;
    }
    this.layers = this.layers.filter(l => l.w > 0 || l === this.cur);
    for (const l of this.layers) tot += Math.max(l.w, 0.001);
    this.rt = [0, 0, 0];
    this.layers.forEach((l, i) => this.sample(l.c, l.t, Math.max(l.w, 0.001) / tot, i === 0));
    for (const j of anims.track) this.bones[j].quaternion.fromArray(this.acc, j * 4).normalize();
    const h = this.hipY; this.bones[0].position.set(this.rt[0] * h, this.rt[1] * h + (this.lift || 0), this.rt[2] * h);

    // gaze
    let ty = 0, tp = 0;
    if (this.lookAt && !this.frozen) {
      _v.copy(this.lookAt); this.root.worldToLocal(_v); _v.y -= this.height * 0.92;
      ty = Math.atan2(_v.x, _v.z); tp = -Math.atan2(_v.y, Math.hypot(_v.x, _v.z));
      if (Math.abs(ty) > 1.9) { ty = 0; tp = 0; }
      ty = Math.max(-1.1, Math.min(1.1, ty)); tp = Math.max(-0.5, Math.min(0.5, tp));
    }
    this.yaw = damp(this.yaw, ty, 6, dt); this.pitch = damp(this.pitch, tp, 6, dt);
    if (Math.abs(this.yaw) + Math.abs(this.pitch) > 0.001) {
      for (const [b, k] of [['neck', 0.4], ['head', 0.6]]) this.bones[this.bi[b]].quaternion.premultiply(_q.setFromEuler(_e.set(this.pitch * k, this.yaw * k, 0, 'YXZ')));
    }
    if (this.frozen) return;
    // face
    this.blinkT -= dt; if (this.blinkT < -0.15) this.blinkT = 2 + Math.random() * 4;
    const talk = this.mouth != null ? this.mouth * 0.75 : this.talk > 0 ? Math.max(0, Math.sin(this.t * 13) * 0.5 + Math.sin(this.t * 7.3) * 0.4 + 0.2) * 0.6 : 0;
    this.u.uEx.value.set(damp(this.u.uEx.value.x, talk, 25, dt), this.blinkT < 0 ? 1 : 0);
    // cloth follow-through: a damped spring driven by velocity in local space
    if (dt > 0) {
      _v.subVectors(this.root.position, this.prev).divideScalar(dt); this.prev.copy(this.root.position);
      if (_v.lengthSq() > 400) _v.set(0, 0, 0);
      const ry = this.root.rotation.y, cs = Math.cos(ry), sn = Math.sin(ry);
      const lx = _v.x * cs - _v.z * sn, lz = _v.x * sn + _v.z * cs;
      const tx = Math.max(-0.5, Math.min(0.5, lz * 0.07)), tz = Math.max(-0.4, Math.min(0.4, -lx * 0.07));
      const st = Math.min(dt, 0.033);
      this.swayV.x += ((tx - this.sway.x) * 60 - this.swayV.x * 7) * st; this.swayV.y += ((tz - this.sway.y) * 60 - this.swayV.y * 7) * st;
      this.sway.addScaledVector(this.swayV, st);
      this.lean = damp(this.lean, Math.min(0.12, speed * 0.015), 8, dt);
    }
    const fl = Math.sin(this.t * 2.1) * 0.015 * G.uWind.value + Math.sin(this.t * 9) * 0.03 * Math.min(1, speed / 5);
    const n = this.bones.length;
    this.bones[n - 4].rotation.set(Math.min(0.1, this.sway.x) + fl - 0.05, 0, this.sway.y);
    this.bones[n - 3].rotation.set(Math.max(-0.1, this.sway.x) + fl, 0, this.sway.y);
    this.bones[n - 2].rotation.set(this.sway.x * 0.6, 0, this.sway.y + 0.04 + fl);
    this.bones[n - 1].rotation.set(this.sway.x * 0.6, 0, this.sway.y - 0.04 - fl);
  }
  aura(color, a) { const c = new THREE.Color(color); this.u.uAura.value.set(c.r, c.g, c.b, a); }
  dispose() { this.root.removeFromParent(); this.mat.dispose(); this.hmat?.dispose(); this.mesh.skeleton.dispose(); }
}
