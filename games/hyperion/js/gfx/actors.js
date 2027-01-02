// Skinned figures driven by motion capture. Model space: +y up, facing +z.
import * as THREE from './three.js';
import { pack, tex } from './assets.js';
import { undelta, interleave } from '../pack.js';
import { clamp, lerp, damp, smooth } from '../util.js';
import { T as TUNE } from '../tuning.js';
import { U, settings, scatter, BOUNCE, noiseTexture } from './materials.js';

const NB = 26;
export const LIB = { clips: null, B: {}, par: [] };
let UPPER, TMP, TMP2;
export const look = { rim: { value: new THREE.Color(0.1, 0.1, 0.12) }, fill: { value: new THREE.Color(0.05, 0.05, 0.05) }, detail: true };

export async function loadClips() {
  if (LIB.clips) return;
  const pk = await pack('anim.bin'), m = pk.meta;
  LIB.q = Float32Array.from(pk.i16n(m.q), v => v / 32767);
  LIB.h = Float32Array.from(pk.i16n(m.h), v => v / 32767 * 4);
  LIB.par = m.par; LIB.names = m.bones;
  m.bones.forEach((b, i) => { LIB.B[b] = i; });
  UPPER = Float32Array.from(m.bones, b => (/^(th|sh|ft|toe|hips)/.test(b) ? 0 : b === 'spine' ? 0.6 : 1));
  TMP = newPose(); TMP2 = newPose();
  LIB.clips = m.clips;
}

const bodies = new Map();
export function loadBody(name) {
  if (!bodies.has(name)) {
    const job = (async () => {
      await loadClips();
      const pk = await pack(`cast/${name}.bin`), m = pk.meta;
      const [map, nmap] = m.bare ? [null, null] : await Promise.all([tex(`cast/${name}.webp`, { repeat: false }), tex(`cast/${name}_n.webp`, { srgb: false, repeat: false })]);
      const g = new THREE.BufferGeometry();
      const p = undelta(pk.i16(m.p), 3), pos = new Float32Array(p.length);
      for (let i = 0; i < p.length; i++) pos[i] = p[i] / 32767 * m.sc;
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(interleave(pk.i8(m.nr), 3), 3, true));
      g.setAttribute('uv', new THREE.BufferAttribute(undelta(pk.i16(m.uv), 2, Uint16Array).map(v => v * 8), 2, true));
      g.setAttribute('rm', new THREE.BufferAttribute(interleave(pk.u8(m.rm), 2), 2, true));
      g.setAttribute('skinIndex', new THREE.BufferAttribute(interleave(pk.u8(m.j), 4), 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(interleave(pk.u8(m.w), 4), 4, true));
      g.setAttribute('skin', new THREE.BufferAttribute(skinMask(name, g), 1, true));
      const idx = undelta(pk.i16(m.i), 1, Uint16Array);
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      g.addGroup(0, m.op, 0);
      if (idx.length > m.op) g.addGroup(m.op, idx.length - m.op, 1);
      return { name, g, map, nmap, J: Float32Array.from(m.J), leg: m.J[1], female: !!m.f, eye: m.eye, jaw: m.jaw, s: m.s || 1, bare: !!m.bare, hair: idx.length > m.op, makeMaterial: m.bare ? chromeMaterial : null };
    })();
    job.catch(() => bodies.delete(name));
    bodies.set(name, job);
  }
  return bodies.get(name);
}

// Where light passes into flesh: heads are authored at roughness 0.55; bare hands are found by their bones.
const GLOVED = new Set(['kassad', 'knight', 'trooper', 'ouster', 'moneta', 'archer']);
function skinMask(name, g) {
  const rm = g.attributes.rm.array, J = g.attributes.skinIndex.array, W = g.attributes.skinWeight.array, n = rm.length / 2, out = new Uint8Array(n);
  const hand = new Set(LIB.names.map((b, i) => (/^(hand|fing)/.test(b) ? i : -1)));
  for (let i = 0; i < n; i++) {
    if (rm[i * 2 + 1] > 10) continue;
    if (Math.abs(rm[i * 2] - 140) <= 2) { out[i] = 255; continue; }
    if (GLOVED.has(name) || rm[i * 2] > 200) continue;
    let w = 0; for (let k = 0; k < 4; k++) if (hand.has(J[i * 4 + k])) w += W[i * 4 + k];
    out[i] = w > 150 ? 128 : 0; // confirmed by skin tone in the shader
  }
  return out;
}

function skinMaterial(def, u, hair) {
  const mat = new THREE.MeshStandardMaterial({ map: def.map, normalMap: def.nmap, roughness: 1, metalness: 1 });
  if (hair) { mat.alphaTest = 0.4; mat.side = THREE.DoubleSide; mat.normalMap = null; }
  const rich = settings.maps; noiseTexture();
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u, { uRim: look.rim, uFill: look.fill, uBounce: U.uBounce, uSunV: U.uSunV, uNoise: U.uNoise });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 rm; attribute float skin; varying vec2 vRM; varying float vSkin;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRM = rm; vSkin = skin;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRM; varying float vSkin; uniform vec4 uDye; uniform vec4 uFx; uniform vec3 uRim; uniform vec3 uFill; uniform vec3 uTint; uniform vec3 uBounce; uniform vec3 uSunV; uniform sampler2D uNoise;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 nrmTex = vec3(.5,.5,0.);
        #ifdef USE_NORMALMAP
        nrmTex = texture2D(normalMap, vNormalMapUv).xyz;
        #endif
        vec3 raw = diffuseColor.rgb; float tone = saturate((raw.r - raw.b) / max(raw.r, .02) * 3. - .6) * step(raw.g, raw.r * 1.02);
        float flesh = (vSkin > .75 ? mix(.35, 1., tone) : vSkin * 2. * tone) * (1. - uFx.y) * (1. - uFx.z);
        float pore = ${rich && !hair ? 'texture2D(uNoise, vMapUv * 9.).b - .5' : '0.'};
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * uDye.rgb, nrmTex.b * uDye.a) * uTint;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8,.82,.86), uFx.y);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(vRM.x - flesh * .08 + pore * .16, .16, uFx.y), .05, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(vRM.y, 1., uFx.y);')
      .replace('#include <normal_fragment_maps>', `#ifdef USE_NORMALMAP
        vec3 mapN = vec3(nrmTex.xy*2.-1., 0.); mapN.z = sqrt(max(1.-dot(mapN.xy,mapN.xy), .05));
        normal = normalize(tbn * mapN);
        #endif
        ${rich ? `sssMask = ${hair ? '.6' : 'flesh'};` : ''}`)
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + (rich ? (hair ? scatter('1.,.8,.6', 0.5, 0.6) : scatter('1.,.32,.18', 0.55, 0.35)) : ''))
      .replace('#include <aomap_fragment>', rich ? BOUNCE : '#include <aomap_fragment>')
      .replace('#include <opaque_fragment>', `{
        float nv = saturate(dot(normal, normalize(vViewPosition)));
        outgoingLight += diffuseColor.rgb * uFill * (.4 + .6*nv) * (1.-metalnessFactor);
        float edgeL = pow(1.-nv, 3.);
        outgoingLight += uRim * edgeL * (.5 + .5*normal.y);
        ${rich ? `outgoingLight += uRim * edgeL * ${hair ? '.5' : '1.'} * saturate(dot(normal, uSunV) + .3) * (.3 + diffuseColor.rgb);` : ''}
        outgoingLight += vec3(1.,.85,.7) * uFx.x;
        if (uFx.z > 0.) { // hologram
          float scan = .65 + .35*sin(gl_FragCoord.y*1.3 + uFx.w*6.);
          vec3 h = vec3(.25,.6,1.) * (.25 + 1.6*pow(1.-nv,2.) + dot(diffuseColor.rgb, vec3(.33))*1.5) * scan;
          outgoingLight = mix(outgoingLight, h, uFx.z);
        }
      }
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'skin' + (hair ? 'h' : '') + (rich ? 'r' : '');
  return mat;
}

function chromeMaterial(u) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xd8dce4, roughness: 1, metalness: 1, envMapIntensity: 1.8 });
  mat.onBeforeCompile = sh => {
    noiseTexture();
    Object.assign(sh.uniforms, u, { uRim: look.rim, uNoise: U.uNoise });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 rm; varying vec2 vRM; varying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRM = rm; vO = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRM; varying vec3 vO; uniform vec4 uFx; uniform vec3 uRim; uniform sampler2D uNoise;')
      .replace('#include <roughnessmap_fragment>', 'float smudge = texture2D(uNoise, vO.xy * 1.7 + vO.z).r; float roughnessFactor = max(vRM.x + (smudge - .4) * .14, .08); if (vRM.x > .4) diffuseColor.rgb *= .12;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y;')
      .replace('#include <opaque_fragment>', `{ float nv = saturate(dot(normal, normalize(vViewPosition)));
        outgoingLight += (uRim*2. + .04) * pow(1.-nv, 3.) + vec3(1.) * uFx.x;
        if (vRM.y < .1) outgoingLight = vec3(5., .12, .04) * (.8 + .2*sin(uFx.w*3.)); }
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'shrike';
  return mat;
}

// ------------------------------------------------------------------ poses
const newPose = () => ({ q: new Float32Array(NB * 4), h: new Float32Array(3) });
function sample(c, t, out) {
  const u = c.l ? ((t / c.d) % 1 + 1) % 1 : clamp(t / c.d, 0, 1);
  const x = u * (c.n - 1), i = Math.min(c.n - 2, x | 0), f = x - i;
  const Q = LIB.q, H = LIB.h, a = (c.o + i) * NB * 4, b = a + NB * 4, o = out.q;
  for (let k = 0; k < NB * 4; k++) o[k] = Q[a + k] + (Q[b + k] - Q[a + k]) * f;
  const ha = (c.o + i) * 3;
  for (let k = 0; k < 3; k++) out.h[k] = H[ha + k] + (H[ha + 3 + k] - H[ha + k]) * f;
  return out;
}
function blend(d, s, w, mask) {
  if (w <= 0.001) return d;
  const a = d.q, b = s.q;
  for (let i = 0; i < NB; i++) {
    const k = mask ? w * mask[i] : w; if (k <= 0.001) continue;
    const o = i * 4, sg = a[o] * b[o] + a[o + 1] * b[o + 1] + a[o + 2] * b[o + 2] + a[o + 3] * b[o + 3] < 0 ? -1 : 1;
    const x = a[o] + (b[o] * sg - a[o]) * k, y = a[o + 1] + (b[o + 1] * sg - a[o + 1]) * k, z = a[o + 2] + (b[o + 2] * sg - a[o + 2]) * k, ww = a[o + 3] + (b[o + 3] * sg - a[o + 3]) * k;
    const l = 1 / (Math.hypot(x, y, z, ww) || 1); a[o] = x * l; a[o + 1] = y * l; a[o + 2] = z * l; a[o + 3] = ww * l;
  }
  if (!mask) for (let k = 0; k < 3; k++) d.h[k] += (s.h[k] - d.h[k]) * w;
  return d;
}
// Post-multiply a rotation about a local axis.
function rot(P, bone, ax, ay, az, ang) {
  if (!ang) return;
  const s = Math.sin(ang / 2), q = P.q, o = LIB.B[bone] * 4;
  const bx = ax * s, by = ay * s, bz = az * s, bw = Math.cos(ang / 2), x = q[o], y = q[o + 1], z = q[o + 2], w = q[o + 3];
  q[o] = w * bx + x * bw + y * bz - z * by; q[o + 1] = w * by - x * bz + y * bw + z * bx;
  q[o + 2] = w * bz + x * by - y * bx + z * bw; q[o + 3] = w * bw - x * bx - y * by - z * bz;
}
const rx = (P, b, a) => rot(P, b, 1, 0, 0, a), ry = (P, b, a) => rot(P, b, 0, 1, 0, a), rz = (P, b, a) => rot(P, b, 0, 0, 1, a);
export const clipLength = n => LIB.clips?.[n]?.d ?? 1;

// ------------------------------------------------------------------ figure
export class Figure {
  // o: { dye, tint, scale, chrome, holo, idle, carry, prop, width }
  constructor(def, o = {}) {
    this.def = def; this.o = o;
    this.u = { uDye: { value: new THREE.Vector4(1, 1, 1, 0) }, uFx: { value: new THREE.Vector4(0, o.chrome ? 1 : 0, o.holo ? 1 : 0, 0) }, uTint: { value: new THREE.Color(o.tint ?? 0xffffff) } };
    if (o.dye !== undefined) { const c = new THREE.Color(o.dye).multiplyScalar(3.2); this.u.uDye.value.set(c.r, c.g, c.b, 1); }
    const J = def.J;
    this.bones = LIB.names.map((n, i) => {
      const b = new THREE.Bone(); b.name = n; const p = LIB.par[i];
      b.position.set(J[i * 3] - (p < 0 ? 0 : J[p * 3]), J[i * 3 + 1] - (p < 0 ? 0 : J[p * 3 + 1]), J[i * 3 + 2] - (p < 0 ? 0 : J[p * 3 + 2]));
      return b;
    });
    this.bones.forEach((b, i) => { if (LIB.par[i] >= 0) this.bones[LIB.par[i]].add(b); });
    if (def.jaw) { // jaw, eyelids and brows ride on the head
      const h = LIB.B.head * 3, face = [0, 1, 2].map(() => { const b = new THREE.Bone(); this.bones[LIB.B.head].add(b); this.bones.push(b); return b; });
      [this.jaw, this.lids, this.brows] = face;
      this.jaw.position.set(def.jaw[0] - J[h], def.jaw[1] - J[h + 1], def.jaw[2] - J[h + 2]);
      this.open = 0; this.stress = 0; this.blinkT = 1 + Math.random() * TUNE.blinkEveryS;
    }
    this.mats = def.makeMaterial ? [def.makeMaterial(this.u)] : [skinMaterial(def, this.u, false)];
    if (def.hair) this.mats.push(skinMaterial(def, this.u, true));
    const mesh = this.mesh = new THREE.SkinnedMesh(def.g, def.hair ? this.mats : this.mats[0]);
    mesh.add(this.bones[0]);
    mesh.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(this.bones));
    mesh.frustumCulled = false; mesh.castShadow = !o.holo; mesh.receiveShadow = false;
    this.root = new THREE.Group(); this.root.add(mesh);
    this.scale = def.s * (o.scale || 1);
    const w = o.width || 1;
    mesh.scale.set(this.scale * w, this.scale, this.scale * w);
    this.cur = newPose(); this.from = newPose(); this.tgt = newPose();
    this.t = Math.random() * 5; this.phase = Math.random(); this.sp = 0; this.move = 0; this.guard = 0; this.talkW = 0; this.aimW = 0;
    this.state = ''; this.fade = 1; this.fadeT = 0.15; this.init = false; this.lookA = 0; this.flash = 0; this.flinch = 0; this.lean = 0;
    this.idle = o.idle || (def.female ? 'idleF' : 'idle');
    this.height = (def.eye[1] + 0.12) * this.scale;
  }
  bone(n) { return this.bones[LIB.B[n]]; }
  hit(k = 1) { this.flash = k; this.flinch = 1; }
  attach(n, obj, x = 0, y = 0, z = 0) { obj.position.set(x, y, z); this.bone(n).add(obj); return obj; }
  worldOf(n, out) { return this.bone(n).getWorldPosition(out); }

  loco(P, dt, s) {
    const C = LIB.clips, F = this.def.female, sp = s.speed || 0;
    this.sp = this.init ? damp(this.sp, sp, 12, dt) : sp;
    const v = this.sp / (this.def.leg * this.scale);
    const walk = C[this.o.walk || (F ? 'walkF' : 'walk')], jog = C[F ? 'jogF' : 'jog'], run = C[F ? 'runF' : 'run'];
    let a = walk, b = jog, k;
    if (v > run.v) { a = run; b = C.sprint; k = clamp((v - run.v) / (C.sprint.v - run.v), 0, 0.6); }
    else if (v > jog.v) { a = jog; b = run; k = (v - jog.v) / (run.v - jog.v); }
    else k = clamp((v - walk.v * 1.3) / (jog.v * 0.9 - walk.v * 1.3), 0, 1);
    this.phase += (s.back ? -1 : 1) * dt * Math.min(v, 11) / lerp(a.v * a.d, b.v * b.d, k);
    sample(C[this.idle], this.t, P);
    this.talkW = damp(this.talkW, s.talk ? 1 : 0, 4, dt);
    if (this.talkW > 0.01) blend(P, sample(C.talk, this.t, TMP), this.talkW);
    this.guard = damp(this.guard, s.combat ? 1 : 0, 8, dt);
    if (this.guard > 0.01) blend(P, sample(C[this.o.guard || 'guard'], this.t, TMP), this.guard);
    this.move = this.init ? damp(this.move, clamp((sp - 0.1) / 0.6, 0, 1), 14, dt) : clamp((sp - 0.1) / 0.6, 0, 1);
    if (this.move > 0.01) {
      sample(a, this.phase * a.d, TMP);
      if (k > 0.01) blend(TMP, sample(b, this.phase * b.d, TMP2), k);
      blend(P, TMP, this.move);
    }
    if (s.crouch) { blend(P, sample(C.crouch, this.t, TMP), 1 - this.move * 0.55); }
    this.aimW = damp(this.aimW, s.aim ? 1 : 0, 14, dt);
    if (this.o.gun) blend(P, sample(C.gun, this.t, TMP), 0.85, UPPER);
    if (this.aimW > 0.01) blend(P, sample(C.aim, 0, TMP), this.aimW, UPPER);
  }

  // Lips follow the recording; without one they move to a made-up rhythm.
  face(dt, s) {
    let want = s.mouth;
    if (want === undefined) want = s.talk ? Math.max(0, Math.sin(this.t * 13) * 0.5 + Math.sin(this.t * 7.3) * 0.4) * (Math.sin(this.t * 1.7) > -0.5 ? 0.8 : 0) : 0;
    if (s.act === 'down') want = 0;
    this.open = damp(this.open, want, want > this.open ? 30 : 18, dt);
    this.stress = damp(this.stress, want, 5, dt);
    this.blinkT -= dt;
    if (this.blinkT < -TUNE.blinkS) this.blinkT = TUNE.blinkEveryS * (0.5 + Math.random());
    const shut = s.act === 'down' ? 1 : this.blinkT < 0 ? Math.sin(-this.blinkT / TUNE.blinkS * Math.PI) : 0;
    this.jaw.rotation.x = this.open * TUNE.jawOpenRad;
    this.lids.position.set(0, -shut * TUNE.lidDropM, shut * 0.002);
    this.brows.position.y = this.stress * TUNE.browLiftM;
  }

  // s: { speed, act, actT, lead, clip, clipT, wind, combat, talk, aim, look, crouch, key, mouth }
  update(dt, s) {
    const C = LIB.clips, P = this.tgt;
    this.t += dt;
    let key = 'loco', fadeT = 0.16;
    const T = s.actT || 0;
    if (s.clip) { key = 'c:' + s.clip; fadeT = s.fade ?? 0.2; sample(C[s.clip], s.clipT ?? this.t, P); }
    else if (s.act === 'strike') {
      const c = C[s.move] || C.cross, h = c.h ?? c.d * 0.4, lead = s.lead ?? 0.08, t0 = Math.max(0, h - 0.2);
      key = 's' + (s.key ?? 0); fadeT = 0.05;
      sample(c, T < lead ? lerp(t0, h, T / lead) : h + (T - lead) * (s.rate || 1.3), P);
    } else if (s.act === 'wind') {
      const c = C[s.move] || C.cross, h = c.h ?? c.d * 0.4, p = clamp(T / (s.wind || 0.5), 0, 1), hold = Math.max(0.02, h - Math.min(0.16, h * 0.6));
      key = 'w' + (s.key ?? 0); fadeT = 0.12;
      sample(c, p < 0.85 ? lerp(0, hold, smooth(p / 0.6)) : lerp(hold, h, (p - 0.85) / 0.15), P);
    } else if (s.act === 'follow') {
      const c = C[s.move] || C.cross; key = 'f' + (s.key ?? 0); fadeT = 0.04; sample(c, (c.h ?? c.d * 0.4) + T, P);
    } else if (s.act === 'roll') { key = 'roll'; fadeT = 0.05; sample(C.roll, 0.12 + T * 2.4, P); }
    else if (s.act === 'hurt') { key = 'h' + (s.key ?? 0); fadeT = 0.05; sample((s.key || 0) % 2 ? C.hit : C.hit2, T * 1.1, P); }
    else if (s.act === 'down') { key = 'down'; fadeT = 0.08; sample(s.slow ? C.die : C.knock, s.slow ? 0.2 + T * 1.2 : 0.05 + T * 1.1, P); }
    else if (s.act === 'shoot') { key = 'shoot'; fadeT = 0.04; this.loco(P, dt, s); blend(P, sample(C.shoot, T * 1.5, TMP), 0.8, UPPER); }
    else if (s.act === 'use') { key = 'use'; fadeT = 0.15; sample(C.reach, 0.2 + T, P); }
    else if (s.act === 'stun') { key = 'stun'; fadeT = 0.1; sample(C.stun, this.t * 1.4, P); rx(P, 'spine', 0.2); }
    else if (s.act === 'air') { key = 'air'; fadeT = 0.1; sample(C.jump, 0.15 + T, P); }
    else this.loco(P, dt, s);

    if (this.flinch > 0.01) { rx(P, 'chest', -0.18 * this.flinch); rx(P, 'head', -0.2 * this.flinch); this.flinch = damp(this.flinch, 0, 10, dt); }
    this.lean = damp(this.lean, key === 'loco' ? clamp(((s.speed || 0) - this.sp) * 0.04, -0.1, 0.14) + (s.lean || 0) : 0, 8, dt);
    rx(P, 'spine', this.lean);
    this.lookA = damp(this.lookA, clamp(s.look || 0, -1.1, 1.1), 5, dt);
    if (Math.abs(this.lookA) > 0.01) { ry(P, 'neck', this.lookA * 0.4); ry(P, 'head', this.lookA * 0.6); }
    if (this.jaw) {
      this.face(dt, s);
      if (this.stress > 0.01 && key === 'loco') { rx(P, 'head', (this.open - this.stress) * TUNE.nodRad); rz(P, 'head', Math.sin(this.t * 1.3) * this.stress * TUNE.nodRad); }
    }
    if (s.over) s.over(P, { rx, ry, rz });

    if (key !== this.state) { if (this.init) { this.from.q.set(this.cur.q); this.from.h.set(this.cur.h); this.fade = 0; this.fadeT = fadeT; } this.state = key; }
    this.fade = this.init ? Math.min(1, this.fade + dt / this.fadeT) : 1; this.init = true;
    this.cur.q.set(P.q); this.cur.h.set(P.h);
    if (this.fade < 1) blend(this.cur, this.from, 1 - smooth(this.fade));
    const q = this.cur.q, h = this.cur.h, L = this.def.leg;
    for (let i = 0; i < NB; i++) this.bones[i].quaternion.set(q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]).normalize();
    this.bones[0].position.set(h[0] * L, h[1] * L, h[2] * L + this.def.J[2]);
    this.flash = Math.max(0, this.flash - dt * 8);
    this.u.uFx.value.x = this.flash * 0.16; this.u.uFx.value.w = this.t;
  }
  dispose() { this.root.removeFromParent(); this.mats.forEach(m => m.dispose()); this.mesh.skeleton.dispose(); }
}

// Two-bone reach: place a hand at a point in the figure's own space.
const A_ = new THREE.Vector3(), B_ = new THREE.Vector3(), C_ = new THREE.Vector3(), T_ = new THREE.Vector3(), E_ = new THREE.Vector3(), D_ = new THREE.Vector3(), N_ = new THREE.Vector3();
const Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), Q3 = new THREE.Quaternion();
function aimBone(bone, from, to) {
  Q1.setFromUnitVectors(from.normalize(), to.normalize());
  bone.getWorldQuaternion(Q2); bone.parent.getWorldQuaternion(Q3);
  bone.quaternion.copy(Q3.invert().multiply(Q1.multiply(Q2)));
  bone.updateMatrixWorld(true);
}
Figure.prototype.reach = function (side, x, y, z, px = 0, py = -1, pz = -0.3) {
  const ua = this.bone('ua' + side), fa = this.bone('fa' + side), hd = this.bone('hand' + side);
  this.root.updateMatrixWorld(true);
  ua.getWorldPosition(A_); fa.getWorldPosition(B_); hd.getWorldPosition(C_);
  const l1 = A_.distanceTo(B_), l2 = B_.distanceTo(C_);
  this.root.localToWorld(T_.set(x, y, z));
  D_.subVectors(T_, A_); const d = clamp(D_.length(), 0.05, (l1 + l2) * 0.995); D_.normalize();
  // elbow bends toward the pole
  this.root.localToWorld(N_.set(px, py, pz)).sub(this.root.getWorldPosition(E_)).normalize();
  N_.addScaledVector(D_, -N_.dot(D_)).normalize();
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  E_.copy(A_).addScaledVector(D_, a).addScaledVector(N_, h);
  aimBone(ua, B_.sub(A_), N_.subVectors(E_, A_));
  fa.getWorldPosition(B_); hd.getWorldPosition(C_);
  aimBone(fa, C_.sub(B_), T_.copy(A_).addScaledVector(D_, d).sub(B_));
};
