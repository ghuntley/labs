// Skinned figures driven by motion capture, with faces that speak, procedural poses for
// drifting and flight, and the impossible surfaces worn by citizens of the polises.
// Model space: +y up, facing +z. Grew out of the actor code in The Left Hand of Darkness and Hyperion.
import * as THREE from './three.js';
import { unpack, tex, touch, forget } from './assets.js';
import { undelta, interleave } from '../pack.js';
import { clamp, lerp, damp, smooth } from '../util.js';
import { noiseTexture, U } from './materials.js';

const NB = 26;
export const LIB = { clips: null, B: {}, par: [] };
let UPPER, TMP, TMP2;
export const look = { rim: { value: new THREE.Color(0.1, 0.1, 0.12) }, fill: { value: new THREE.Color(0.05, 0.05, 0.05) }, key: { value: new THREE.Color(0, 0, 0) }, keyDir: { value: new THREE.Vector3(-0.6, 0.5, 0.6).normalize() }, detail: true, cloth: { value: null } };

export async function loadClips() {
  if (LIB.clips) return;
  const [pk, cloth] = await Promise.all([unpack('anim.bin'), tex('tex/weave.webp', { srgb: false })]);
  look.cloth.value = cloth;
  const m = pk.meta;
  LIB.q = Float32Array.from(pk.i16n(m.q), v => v / 32767);
  LIB.h = Float32Array.from(pk.i16n(m.h), v => v / 32767 * 4);
  LIB.par = m.par; LIB.names = m.bones;
  m.bones.forEach((b, i) => { LIB.B[b] = i; });
  UPPER = Float32Array.from(m.bones, b => (/^(th|sh|ft|toe|hips)/.test(b) ? 0 : b === 'spine' ? 0.6 : 1));
  TMP = newPose(); TMP2 = newPose();
  LIB.clips = m.clips;
}

const bodies = new Map(), held = new Map(); let gen = 0;
// Phones cannot hold the whole cast at once. Returns the names let go.
export function trimBodies(keep, max) {
  gen++; const out = [];
  for (const [n, h] of [...held].sort((a, b) => a[1].gen - b[1].gen)) {
    if (held.size <= max || gen - h.gen <= keep) break;
    h.def.g.dispose(); forget(`cast/${n}.webp`); forget(`cast/${n}_n.webp`);
    held.delete(n); bodies.delete(n); out.push(n);
  }
  return out;
}
export function loadBody(name) {
  if (!bodies.has(name)) {
    const job = (async () => {
      await loadClips();
      const [pk, map, nmap] = await Promise.all([unpack(`cast/${name}.bin`), tex(`cast/${name}.webp`, { repeat: false }), tex(`cast/${name}_n.webp`, { srgb: false, repeat: false })]);
      const m = pk.meta, g = new THREE.BufferGeometry();
      const p = undelta(pk.i16(m.p), 3), pos = new Float32Array(p.length);
      for (let i = 0; i < p.length; i++) pos[i] = p[i] / 32767 * m.sc;
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(interleave(pk.i8(m.nr), 3), 3, true));
      g.setAttribute('uv', new THREE.BufferAttribute(undelta(pk.i16(m.uv), 2, Uint16Array).map(v => v * 8), 2, true));
      g.setAttribute('rm', new THREE.BufferAttribute(interleave(pk.u8(m.rm), 2), 2, false));
      g.setAttribute('skinIndex', new THREE.BufferAttribute(interleave(pk.u8(m.j), 4), 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(interleave(pk.u8(m.w), 4), 4, true));
      const idx = undelta(pk.i16(m.i), 1, Uint16Array);
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      g.addGroup(0, m.op, 0);
      if (idx.length > m.op) g.addGroup(m.op, idx.length - m.op, 1);
      const shapes = {};
      if (m.shapes && look.detail) {
        const si = pk.u16(m.si), sd = pk.i8(m.sd), n = si.length;
        g.morphAttributes.position = m.shapes.map((s, k) => {
          const a = new Float32Array(pos.length);
          for (let c = 0; c < 3; c++) for (let i = 0; i < n; i++) a[si[i] * 3 + c] = sd[(k * 3 + c) * n + i] / 127 * 0.04;
          shapes[s] = k;
          return new THREE.BufferAttribute(a, 3);
        });
        g.morphTargetsRelative = true;
      }
      const def = { name, g, map, nmap, shapes, J: Float32Array.from(m.J), leg: m.J[1], female: !!m.f, eye: m.eye, s: m.s || 1, hair: idx.length > m.op };
      held.set(name, { def, gen });
      return def;
    })();
    job.catch(() => bodies.delete(name));
    bodies.set(name, job);
  }
  return bodies.get(name).then(def => { const h = held.get(name); if (h) h.gen = gen; touch(def.map); touch(def.nmap); return def; });
}

// Surfaces for icons: uKind.x picks one, uC1 and uC2 colour it, uKind.y is wear or strength.
export const KIND = { none: 0, metal: 1, fur: 2, shadow: 3, glass: 4, lichen: 5, hide: 6, muddle: 7, ghost: 8, helix: 9, encrust: 10, serpent: 11 };
const ICON = `
vec3 h33(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
// distance to the nearest cell edge and the cell's id
vec3 cells(vec3 p){ vec3 i = floor(p), f = fract(p); float a = 8., b = 8., id = 0.;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 g = vec3(x, y, z), h = h33(i + g); float d = length(g + h * .8 + .1 - f);
    if (d < a) { b = a; a = d; id = h.x; } else if (d < b) b = d; }
  return vec3(b - a, id, a); }
float nz3(vec3 p){ return texture2D(tNz, p.xy + p.z * .37).r * .6 + texture2D(tNz, p.zy * 1.7 + p.x * .21).g * .4; }
`;

function skinMaterial(def, u, hair, kind) {
  const mat = new THREE.MeshStandardMaterial({ map: def.map, normalMap: look.detail ? def.nmap : null, roughness: 1, metalness: 0 });
  if (hair) { mat.alphaTest = 0.4; mat.side = THREE.DoubleSide; mat.normalMap = null; }
  const detail = look.detail && !hair;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u, { uKey: look.key, uKeyD: look.keyDir, tDye: { value: def.nmap }, uRim: look.rim, uFill: look.fill, tWeave: look.cloth, tNz: { value: noiseTexture() }, uTime: U.uTime });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 rm; varying vec2 vRM; varying vec3 vBind; varying vec3 vBN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRM = rm; vBind = position; vBN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vRM; varying vec3 vBind; varying vec3 vBN; uniform vec4 uDye; uniform vec4 uFx; uniform vec3 uRim; uniform vec3 uFill; uniform vec3 uTint; uniform sampler2D tWeave; uniform sampler2D tNz; uniform sampler2D tDye; uniform vec3 uKey; uniform vec3 uKeyD;
      uniform vec4 uKind; uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uGlowC; uniform float uTime;
      #define KIND ${kind}
      ${detail ? '#define DETAIL' : ''}
      ${ICON}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 nrmTex = vec3(.5,.5,0.);
        #ifdef USE_NORMALMAP
        nrmTex = texture2D(normalMap, vMapUv).xyz;
        #else
        nrmTex.b = texture2D(tDye, vMapUv).b;
        #endif
        float cls = floor(vRM.y + .5);
        float isGlow = 1. - step(.5, abs(cls - 8.)), isSilk = 1. - step(.5, abs(cls - 9.));
        float isSkin = 1. - step(.5, abs(cls - 7.)), isMetal = 1. - step(.5, abs(cls - 4.)), isFur = 1. - step(.5, abs(cls - 3.)), isLeath = 1. - step(.5, abs(cls - 2.));
        float isCloth = (1. - isSkin) * (1. - isMetal) * (1. - isGlow) * step(.5, cls);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * uDye.rgb, nrmTex.b * uDye.a) * uTint;
        float wv = .5;
        #ifdef DETAIL
        vec3 bw = pow(abs(normalize(vBN)), vec3(4.)); bw /= bw.x + bw.y + bw.z;
        float sc = mix(9., 5., isFur);
        vec3 w3 = texture2D(tWeave, vBind.zy * sc).rgb * bw.x + texture2D(tWeave, vBind.xz * sc).rgb * bw.y + texture2D(tWeave, vBind.xy * sc).rgb * bw.z;
        wv = mix(mix(w3.r, w3.g, isLeath), w3.b, isFur);
        float near = 1. - smoothstep(3., 12., length(vViewPosition));
        diffuseColor.rgb *= 1. + (wv - .5) * isCloth * near * mix(mix(.55, 1.1, isFur), .2, isSilk);
        #endif
        float kRough = clamp(vRM.x / 255. + (wv - .5) * .2 * isLeath, .05, 1.), kMetal = isMetal * .9, kBump = 0., kFlat = 0.;
        vec3 kEmit = diffuseColor.rgb * isGlow * (2.5 + uKind.z * 5.);
        float shade0 = dot(diffuseColor.rgb, vec3(.33)) / .45;
        vec3 P = vBind;
        if (uFx.y > 0.) { // dissolving in or out of the scape
          float dn = nz3(P * 3.) * .7 + (1. - P.y / 1.9) * .3;
          if (dn < uFx.y * 1.05) discard;
          kEmit += uGlowC * smoothstep(.08, 0., dn - uFx.y * 1.05) * 6.;
        }
        #if KIND == 1
        { float n = nz3(P * 4.), n2 = texture2D(tNz, P.xy * 23. + P.z * 9.).b;
          float rot = smoothstep(.7 - uKind.y * .3, .8 - uKind.y * .3, n * .75 + n2 * .35) * step(.01, uKind.y);
          diffuseColor.rgb = mix(uC1 * (.8 + .3 * shade0), mix(uC2, uC2 * .4, n2), rot);
          kMetal = mix(.95, .2, rot); kRough = mix(.28 + n * .15, .8, rot); kBump = rot * n2 * 3. + n * .3; isSkin = 0.; isCloth = 0.; }
        #elif KIND == 2
        { vec3 bw2 = pow(abs(normalize(vBN)), vec3(4.)); bw2 /= bw2.x + bw2.y + bw2.z;
          float fz = (texture2D(tWeave, P.zy * 6.).b * bw2.x + texture2D(tWeave, P.xz * 6.).b * bw2.y + texture2D(tWeave, P.xy * 6.).b * bw2.z);
          float mot = nz3(P * 2.5);
          diffuseColor.rgb = mix(uC1, uC2, smoothstep(.35, .7, mot)) * (.55 + .9 * fz) * (.6 + .45 * shade0);
          kRough = .95; kMetal = 0.; kBump = fz * 2.; isFur = 1.; isCloth = 1.; isSkin = 0.; }
        #elif KIND == 3
        diffuseColor.rgb = vec3(0.); kRough = 1.; kMetal = 0.; kFlat = 1.; isSkin = 0.; isCloth = 0.;
        #elif KIND == 4
        { vec3 c = cells(P * vec3(11., 8., 11.)); float lead = smoothstep(.05, .12, c.x);
          vec3 g = mix(uC1, uC2, step(.5, fract(c.y * 3.7))); g = mix(g, vec3(.9, .2, .3), step(.86, c.y));
          diffuseColor.rgb = g * .3 * lead; kRough = .15; kMetal = .3;
          kEmit += g * lead * (.5 + .9 * fract(c.y * 7.3)) * (.8 + .4 * sin(uTime * 1.5 + c.y * 20.)); isSkin = 0.; isCloth = 0.; }
        #elif KIND == 5
        { float n = nz3(P * 5.), n2 = texture2D(tNz, P.xy * 17. + P.z * 7.).b;
          float li = smoothstep(.42, .55, n + vBN.y * .12 + (n2 - .5) * .3) * (1. - isGlow) * uKind.y;
          diffuseColor.rgb = mix(diffuseColor.rgb * (.7 + .4 * n2), mix(uC1, uC2, smoothstep(.4, .7, n2 + (n - .5))), li);
          kRough = mix(kRough, .85, li); kMetal *= 1. - li; kBump = li * n2 * 3.; }
        #elif KIND == 6
        { float n = nz3(P * 6.); float vein = smoothstep(.025, 0., abs(nz3(P * 3.3) - .5));
          float beat = .5 + .5 * sin(uTime * 7. - P.y * 9.);
          diffuseColor.rgb = mix(uC1, uC1 * .6, n) * (.75 + .3 * shade0); diffuseColor.rgb = mix(diffuseColor.rgb, uC2, vein * .7);
          kEmit += uC2 * vein * beat * .8; kRough = .32; kMetal = .1; kBump = n; isSkin = 0.; isCloth = 0.; }
        #elif KIND == 7
        { float n = nz3(P * 3. + uKind.y); float m = step(.5, n + .12 * sin(P.y * 14. + uTime));
          float fz = texture2D(tWeave, P.xy * 5. + P.z * 3.).b;
          diffuseColor.rgb = mix(uC1 * (.4 + fz), uC2, m); kMetal = m; kRough = mix(.95, .3, m); kBump = fz * (1. - m) * 2.; isFur = 1. - m; isCloth = 1. - m; isSkin = 0.; }
        #elif KIND == 8
        { float scan = .6 + .4 * sin(P.y * 160. - uTime * 4.); diffuseColor.rgb = uC1 * .2 * shade0; kEmit += uC1 * scan * .35 * shade0; kRough = .6; kMetal = 0.; isSkin = 0.; isCloth = 0.; }
        #elif KIND == 9
        { float a = atan(P.x, P.z); float h = sin(a * 3. + P.y * 16. - uTime * 2.) * .5 + .5; float sm = nz3(P * 4. + vec3(0., -uTime * .3, 0.));
          diffuseColor.rgb = uC2 * .15; kEmit += uC1 * (smoothstep(.7, 1., h) * 2.2 + sm * .3); kRough = .4; isSkin = 0.; isCloth = 0.; }
        #elif KIND == 10
        { vec3 c = cells(P * 16.); float e1 = smoothstep(.0, .25, c.x);
          diffuseColor.rgb = mix(uC2, uC1, c.y) * (.4 + .6 * e1); kEmit += uC1 * (1. - e1) * 2.5 * (.6 + .4 * sin(uTime * 2. + c.y * 9.)); kRough = .25; kMetal = .6; kBump = e1 * 3.; isSkin = 0.; isCloth = 0.; }
        #elif KIND == 11
        { float w = sin(P.y * 22. + sin(P.x * 18. + uTime * 2.) * 2.5 + nz3(P * 3.) * 8.); float s = smoothstep(.3, .6, w);
          diffuseColor.rgb = mix(vec3(.02), mix(uC1, uC2, .5 + .5 * sin(P.y * 5. + uTime)), s); kEmit += diffuseColor.rgb * s * 1.2; kRough = .3; isSkin = 0.; isCloth = 0.; }
        #endif`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = kRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = kMetal;')
      .replace('#include <normal_fragment_maps>', `#ifdef USE_NORMALMAP
        vec3 mapN = vec3((nrmTex.xy*2.-1.), 0.);
        #ifdef DETAIL
        mapN.xy += (vec2(dFdx(wv), dFdy(wv))) * isCloth * 1.5;
        #endif
        mapN.z = sqrt(max(1.-dot(mapN.xy,mapN.xy), .05));
        normal = normalize(tbn * mapN);
        #endif
        #if KIND > 0
        normal = normalize(normal + vec3(clamp(vec2(dFdx(kBump), dFdy(kBump)) * 2., -.6, .6), 0.));
        #endif`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { // warm light bleeding through skin, soft sheen on cloth
          float nv = saturate(dot(normal, normalize(vViewPosition)));
          vec3 lit = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
          reflectedLight.indirectDiffuse += isSkin * lit * vec3(.22, .07, .03) * (1. - nv * .5);
          reflectedLight.indirectDiffuse += isCloth * (1. - isLeath) * (lit * 1.6 + uFill) * pow(1. - nv, 3.) * (.5 + isFur + isSilk * .5);
        }`)
      .replace('#include <opaque_fragment>', `{
        float nv = saturate(dot(normal, normalize(vViewPosition)));
        outgoingLight += diffuseColor.rgb * uFill * (.4 + .6*nv) * (1.-metalnessFactor);
        // a soft key beside the camera keeps faces readable in any light
        float kl = saturate(dot(normal, uKeyD) * .6 + .4);
        outgoingLight += diffuseColor.rgb * uKey * kl * kl * (1. - metalnessFactor * .6) * mix(vec3(1.), vec3(1.08, .97, .92), isSkin);
        // metal keeps a readable sheen even against black space
        outgoingLight += diffuseColor.rgb * metalnessFactor * (uKey * pow(kl, 6.) * .5 + uFill * .8);
        outgoingLight += uRim * pow(1.-nv, 3.) * (.5 + .5*normal.y);
        #if KIND == 3
        outgoingLight = uC1 * smoothstep(.42, .18, nv) * 1.6;
        #elif KIND == 8
        outgoingLight += uC1 * pow(1. - nv, 2.) * 2.;
        #endif
        outgoingLight += kEmit;
        outgoingLight += vec3(1.,.85,.7) * uFx.x;
        outgoingLight += uGlowC * uFx.w * (.15 + 1.5*pow(1.-nv,2.));
      }
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'skin' + (hair ? 'h' : '') + (detail ? 'd' : '') + kind;
  return mat;
}

// ------------------------------------------------------------------ poses
export const newPose = () => ({ q: new Float32Array(NB * 4), h: new Float32Array(3) });
export function sample(c, t, out) {
  const u = c.l ? ((t / c.d) % 1 + 1) % 1 : clamp(t / c.d, 0, 1);
  const x = u * (c.n - 1), i = Math.min(c.n - 2, x | 0), f = x - i;
  const Q = LIB.q, H = LIB.h, a = (c.o + i) * NB * 4, b = a + NB * 4, o = out.q;
  for (let k = 0; k < NB * 4; k++) o[k] = Q[a + k] + (Q[b + k] - Q[a + k]) * f;
  const ha = (c.o + i) * 3;
  for (let k = 0; k < 3; k++) out.h[k] = H[ha + k] + (H[ha + 3 + k] - H[ha + k]) * f;
  return out;
}
export function blend(d, s, w, mask) {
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
  q[o + 2] = w * bz + x * by - y * bx + z * bw; q[o + 3] = w * bw - x * bx - y * by - z * bw;
}
const E = new THREE.Euler(), QQ = new THREE.Quaternion();
function set(P, bone, x, y = 0, z = 0) { QQ.setFromEuler(E.set(x, y, z, 'YXZ')); QQ.toArray(P.q, LIB.B[bone] * 4); }
export const rx = (P, b, a) => rot(P, b, 1, 0, 0, a), ry = (P, b, a) => rot(P, b, 0, 1, 0, a), rz = (P, b, a) => rot(P, b, 0, 0, 1, a);
export const clipLength = n => LIB.clips?.[n]?.d ?? 1;

// Arm helper: down lowers from the T, fwd swings forward, bend folds the elbow.
function arm(P, s, down, fwd, bend, twist = 0) {
  const g = s === 'L' ? 1 : -1;
  QQ.setFromEuler(E.set(twist, -g * fwd, -g * down, 'YZX')); QQ.toArray(P.q, LIB.B['ua' + s] * 4);
  set(P, 'fa' + s, 0, -g * bend, 0); set(P, 'hand' + s, 0, 0, 0); set(P, 'clav' + s, 0, 0, 0);
  set(P, 'fing' + s, 0, 0, -g * 0.9); set(P, 'fing2' + s, 0, 0, -g * 0.7);
}
function leg(P, s, fwd, bend, out = 0, foot = 0, twist = 0) {
  const g = s === 'L' ? 1 : -1;
  set(P, 'th' + s, -fwd, g * twist, g * out); set(P, 'sh' + s, bend, 0, 0); set(P, 'ft' + s, fwd - bend + foot, 0, -g * out * 0.5); set(P, 'toe' + s, 0);
}
function torso(P, lean, twist = 0, side = 0, head = 0) {
  set(P, 'hips', lean * 0.3, twist * 0.3, side * 0.4); set(P, 'spine', lean * 0.25, twist * 0.2, side * 0.2);
  set(P, 'chest', lean * 0.25, twist * 0.25, side * 0.2); set(P, 'chest2', lean * 0.2, twist * 0.25, side * 0.2);
  set(P, 'neck', -lean * 0.4 + head * 0.5, -twist * 0.4, 0); set(P, 'head', -lean * 0.4 + head * 0.5, -twist * 0.4, 0);
}

// Hand-built poses the motion library lacks. t in seconds, k a 0..1 effort, ph a gait phase.
export const POSES = {
  // weightless drift
  drift(P, t, k) {
    const a = Math.sin(t * 0.9), b = Math.sin(t * 0.63 + 1);
    torso(P, 0.05 + b * 0.04 + k * 0.5, a * 0.06, b * 0.04);
    P.h[0] = 0; P.h[1] = 1; P.h[2] = 0;
    leg(P, 'L', 0.28 + a * 0.08 - k * 0.3, 0.5 + b * 0.1 - k * 0.3, 0.06, 0.5); leg(P, 'R', 0.05 - a * 0.08 - k * 0.15, 0.3 + a * 0.1 - k * 0.15, 0.06, 0.55);
    arm(P, 'L', 1.05 + a * 0.06 + k * 0.2, 0.25 - k * 0.6, 0.45 - k * 0.25); arm(P, 'R', 1.05 - a * 0.06 + k * 0.2, 0.25 - k * 0.6, 0.45 - k * 0.25);
  },
  // headlong flight; the whole body is pitched forward by the view
  fly(P, t, k) {
    const a = Math.sin(t * 5) * 0.05;
    torso(P, -0.25, 0, k * 0.2, -0.9);
    P.h[0] = 0; P.h[1] = 1; P.h[2] = 0;
    leg(P, 'L', -0.05 + a, 0.15, 0.05, 0.8); leg(P, 'R', 0.05 - a, 0.35, 0.05, 0.8);
    arm(P, 'L', 1.25, -0.35 + a, 0.15); arm(P, 'R', -0.9, 0.5, 0.15);
  },
  // asleep in free fall
  sleep(P, t) {
    const a = Math.sin(t * 0.8) * 0.03;
    torso(P, 0.35 + a, 0, 0.1, 0.5);
    P.h[0] = 0; P.h[1] = 1; P.h[2] = 0;
    leg(P, 'L', 0.9, 1.3, 0.1, 0.5); leg(P, 'R', 0.7, 1.1, 0.1, 0.5);
    arm(P, 'L', 1.1, 0.7, 1.2); arm(P, 'R', 1.1, 0.6, 1.1);
  },
  reach(P, t, k) { arm(P, 'R', 1.2 - 2.3 * k, 0.5, 0.15); rx(P, 'head', -0.3 * k); },
  hide(P) { arm(P, 'L', 1.0, 1.2, 2.2); arm(P, 'R', 1.0, 1.2, 2.2); rx(P, 'head', 0.35); rx(P, 'spine', 0.15); },
  // sitting on the ground, one knee up and the other leg folded
  ground(P, t, k) {
    const b = Math.sin(t * 1.4) * 0.015, g = Math.sin(t * 2.3) * 0.5 + 0.5;
    torso(P, 0.12 + b + k * 0.15, 0.08);
    P.h[0] = 0; P.h[1] = 0.15; P.h[2] = 0;
    leg(P, 'L', 1.95, 1.7, 0.3, 0.1, 0.15); leg(P, 'R', 1.8, 1.45, 0.35, 0.15, 0.2);
    arm(P, 'L', 1.15, 0.8, 0.7); arm(P, 'R', 1.15, 0.7 + k * (0.2 + g * 0.25), 0.8 + k * g * 0.4);
  },
  // cross-legged
  lotus(P, t, k) {
    const b = Math.sin(t * 1.1) * 0.012;
    torso(P, 0.05 + b + k * 0.3, 0, 0, k * 0.4);
    P.h[0] = 0; P.h[1] = 0.15; P.h[2] = 0;
    leg(P, 'L', 1.45, 2.3, 0.75, 0.3, 0.9); leg(P, 'R', 1.5, 2.3, 0.75, 0.3, 0.9);
    arm(P, 'L', 1.15, 0.45, 0.7); arm(P, 'R', 1.15, 0.45, 0.7);
  },
  kneel(P, t, k) {
    torso(P, 0.2 + k * 0.4, 0, 0, 0.2);
    P.h[0] = 0; P.h[1] = 0.55; P.h[2] = 0;
    leg(P, 'L', 1.55, 1.55, 0.1); leg(P, 'R', 0.05, 1.6, 0.08, 0.6);
    arm(P, 'L', 1.2, 0.6, 0.6); arm(P, 'R', 1.2, 0.7 + k * 0.5, 0.5);
  },
  lie(P, t, k) {
    for (let i = 0; i < NB; i++) { P.q[i * 4] = P.q[i * 4 + 1] = P.q[i * 4 + 2] = 0; P.q[i * 4 + 3] = 1; }
    set(P, 'hips', -1.5708); set(P, 'chest', 0.04 + Math.sin(t * 1.5) * 0.012); set(P, 'neck', 0.3); set(P, 'head', 0.1, 0.25 * k);
    P.h[0] = 0; P.h[1] = 0.13; P.h[2] = 0;
    leg(P, 'L', 0, 0.02, 0.02, 0.6); leg(P, 'R', 0, 0.03, 0.02, 0.6);
    arm(P, 'L', 1.55, 0.15, 0.2); arm(P, 'R', 1.55, 0.15, 0.2);
  },
  crawl(P, t, k, ph) {
    const a = Math.sin(ph * 6.283);
    torso(P, 0.1); set(P, 'hips', 1.35); set(P, 'neck', -0.6); set(P, 'head', -0.3);
    P.h[0] = 0; P.h[1] = 0.5; P.h[2] = 0;
    leg(P, 'L', 1.35 + a * 0.3, 1.5, 0.1, 0.5); leg(P, 'R', 1.35 - a * 0.3, 1.5, 0.1, 0.5);
    arm(P, 'L', 1.3, 1.4 - a * 0.3, 0.2); arm(P, 'R', 1.3, 1.4 + a * 0.3, 0.2);
  },
  offer(P, t, k) { arm(P, 'L', 1.2, 0.9 * k + 0.2, 0.5); arm(P, 'R', 1.2, 0.9 * k + 0.2, 0.5); },
  point(P) { arm(P, 'R', 0.5, 1.3, 0.1); },
  brace(P, t) { rx(P, 'spine', 0.2); rx(P, 'chest', 0.15); rx(P, 'head', 0.2); arm(P, 'L', 0.9, 1.3, 1.6); arm(P, 'R', 1.0, 1.2, 1.7); },
  hang(P, t) {
    torso(P, -0.1, Math.sin(t * 2) * 0.1); P.h[0] = 0; P.h[1] = 1; P.h[2] = 0;
    leg(P, 'L', 0.3 + Math.sin(t * 3) * 0.2, 0.5, 0.1); leg(P, 'R', 0.1 - Math.sin(t * 3) * 0.2, 0.4, 0.1);
    arm(P, 'L', -1.2, 0.3, 0.3); arm(P, 'R', -1.1, 0.4, 0.4);
  },
};
const OVER = new Set(['offer', 'point', 'brace', 'reach', 'hide']);

// Emotion -> facial shape weights and a speaking gesture.
export const FACES = {
  calm: [{}, 'sayCalm'], serene: [{ smile: 0.2 }, 'sayCalm'], warm: [{ smile: 0.45 }, 'sayCalm'], tender: [{ smile: 0.3, sad: 0.25 }, 'sayCalm'],
  joy: [{ smile: 0.9 }, 'sayExcited'], joke: [{ smile: 0.8 }, 'sayExcited'], tease: [{ smile: 0.65, frown: 0.15 }, 'sayProud'], wry: [{ smile: 0.5, frown: 0.15 }, 'sayProud'],
  sly: [{ smile: 0.6, frown: 0.35 }, 'sayProud'], proud: [{ smile: 0.4 }, 'sayProud'], grand: [{ smile: 0.3, wide: 0.3 }, 'sayProud'],
  wonder: [{ wide: 0.7, smile: 0.3 }, 'sayCalm'], surprise: [{ wide: 1 }, 'sayExcited'], curious: [{ wide: 0.35 }, 'say'], think: [{ frown: 0.2 }, 'sayCalm'],
  confused: [{ frown: 0.35, wide: 0.3 }, 'say'], hope: [{ smile: 0.35, sad: 0.2 }, 'sayCalm'], shy: [{ smile: 0.2, sad: 0.3 }, 'sayNervous'],
  firm: [{ frown: 0.5 }, 'sayProud'], brave: [{ frown: 0.4, wide: 0.2 }, 'sayExcited'], urgent: [{ wide: 0.5, frown: 0.5 }, 'sayExcited'],
  fear: [{ wide: 0.9, sad: 0.4 }, 'sayNervous'], dread: [{ wide: 0.5, sad: 0.5 }, 'sayNervous'], tense: [{ frown: 0.5, wide: 0.3 }, 'sayNervous'],
  sad: [{ sad: 1 }, 'saySad'], grief: [{ sad: 1, frown: 0.3 }, 'saySad'], weary: [{ sad: 0.5, blink: 0.3 }, 'saySad'], plead: [{ sad: 0.8, wide: 0.3 }, 'sayNervous'],
  angry: [{ frown: 1 }, 'sayAngry'], cross: [{ frown: 0.6 }, 'sayAngry'], scorn: [{ frown: 0.5, smile: 0.3 }, 'sayProud'], bitter: [{ frown: 0.5, sad: 0.5 }, 'saySad'],
  cold: [{ frown: 0.4 }, 'sayProud'], solemn: [{ frown: 0.25, sad: 0.25 }, 'sayCalm'], eerie: [{}, 'sayCalm'], whisper: [{ sad: 0.2 }, 'sayCalm'],
  plain: [{}, 'say'],
};

// ------------------------------------------------------------------ figure
export class Figure {
  // o: { dye, tint, scale, idle, width, walk, glow, kind, c1, c2, wear, glowC }
  constructor(def, o = {}) {
    this.def = def; this.o = o;
    const kind = KIND[o.kind] || 0;
    this.u = { uDye: { value: new THREE.Vector4(1, 1, 1, 0) }, uFx: { value: new THREE.Vector4(0, 0, 0, o.glow || 0) }, uTint: { value: new THREE.Color(o.tint ?? 0xffffff) },
      uKind: { value: new THREE.Vector4(kind, o.wear ?? 1, 0, 0) }, uC1: { value: new THREE.Color(o.c1 ?? 0xffffff) }, uC2: { value: new THREE.Color(o.c2 ?? 0x000000) }, uGlowC: { value: new THREE.Color(o.glowC ?? 0x9ac8ff) } };
    if (o.dye !== undefined) { const c = new THREE.Color(o.dye).multiplyScalar(3.4); this.u.uDye.value.set(c.r, c.g, c.b, 1); }
    const J = def.J;
    this.bones = LIB.names.map((n, i) => {
      const b = new THREE.Bone(); b.name = n; const p = LIB.par[i];
      b.position.set(J[i * 3] - (p < 0 ? 0 : J[p * 3]), J[i * 3 + 1] - (p < 0 ? 0 : J[p * 3 + 1]), J[i * 3 + 2] - (p < 0 ? 0 : J[p * 3 + 2]));
      return b;
    });
    this.bones.forEach((b, i) => { if (LIB.par[i] >= 0) this.bones[LIB.par[i]].add(b); });
    this.mats = [skinMaterial(def, this.u, false, kind)];
    if (def.hair) this.mats.push(skinMaterial(def, this.u, true, kind));
    const mesh = this.mesh = new THREE.SkinnedMesh(def.g, def.hair ? this.mats : this.mats[0]);
    mesh.add(this.bones[0]);
    mesh.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(this.bones));
    mesh.frustumCulled = false; mesh.castShadow = o.shadow !== false && kind !== KIND.ghost; mesh.receiveShadow = false;
    this.root = new THREE.Group(); this.root.add(mesh);
    this.scale = def.s * (o.scale || 1);
    const w = o.width || 1;
    mesh.scale.set(this.scale * w, this.scale, this.scale * w);
    this.cur = newPose(); this.from = newPose(); this.tgt = newPose();
    this.t = Math.random() * 5; this.phase = Math.random(); this.sp = 0; this.move = 0; this.talkW = 0; this.overW = 0;
    this.state = ''; this.fade = 1; this.fadeT = 0.2; this.init = false; this.lookA = 0; this.lookP = 0; this.flash = 0; this.flinch = 0; this.lean = 0;
    this.idle = o.idle || (def.female ? 'standF' : 'stand');
    this.gesture = 'say'; this.face = {}; this.blinkT = 1 + Math.random() * 3; this.mouth = 0; this.over = null;
    this.height = (def.eye[1] + 0.12) * this.scale;
  }
  bone(n) { return this.bones[LIB.B[n]]; }
  hit(k = 1) { this.flash = k; this.flinch = 1; }
  set fadeOut(v) { this.u.uFx.value.y = v; }
  set aura(v) { this.u.uFx.value.w = v; }
  attach(n, obj, x = 0, y = 0, z = 0) { obj.position.set(x, y, z); this.bone(n).add(obj); return obj; }
  worldOf(n, out) { return this.bone(n).getWorldPosition(out); }

  loco(P, dt, s) {
    const C = LIB.clips, F = this.def.female, sp = s.speed || 0;
    this.sp = this.init ? damp(this.sp, sp, 10, dt) : sp;
    const v = this.sp / (this.def.leg * this.scale);
    const walk = C[s.walk || this.o.walk || (F ? 'walkF' : 'walk')], jog = C[F ? 'jogF' : 'jog'], run = C[F ? 'runF' : 'run'];
    let a = walk, b = jog, k;
    if (s.walk) k = 0;
    else if (v > jog.v) { a = jog; b = run; k = clamp((v - jog.v) / (run.v - jog.v), 0, 1); }
    else k = clamp((v - walk.v * 1.4) / (jog.v * 0.95 - walk.v * 1.4), 0, 1);
    this.phase += dt * Math.min(v, 9) / lerp(a.v * a.d, b.v * b.d, k);
    sample(C[s.idle || this.idle] || C.stand, this.t, P);
    if (s.talk) { const g = (FACES[s.emo] || FACES.plain)[1]; this.gesture = F && C[g + 'F'] ? g + 'F' : F && g === 'sayProud' ? 'sayF' : g; }
    this.talkW = damp(this.talkW, s.talk ? 1 : 0, 3, dt);
    if (this.talkW > 0.01) blend(P, sample(C[this.gesture], this.t, TMP), this.talkW * 0.9);
    const mv = clamp((sp - 0.1) / 0.5, 0, 1);
    this.move = this.init ? damp(this.move, mv, 12, dt) : mv;
    if (this.move > 0.01) {
      sample(a, this.phase * a.d, TMP);
      if (k > 0.01) blend(TMP, sample(b, this.phase * b.d, TMP2), k);
      blend(P, TMP, this.move);
    }
    if (s.crouch) blend(P, sample(C.hunker, this.t, TMP), 1 - this.move * 0.5);
  }

  // s: { speed, clip, clipT, pose, k, ph, act, actT, talk, emo, voice, look, pitch, crouch }
  update(dt, s) {
    const C = LIB.clips, P = this.tgt;
    this.t += dt;
    let key = 'loco', fadeT = s.fade ?? 0.25;
    const T = s.actT || 0, full = s.pose && !OVER.has(s.pose);
    if (full) { key = 'p:' + s.pose; sample(C.stand, 0, P); this.phase += dt * (s.rate ?? 1); POSES[s.pose](P, this.t, s.k || 0, s.ph ?? this.phase); }
    else if (s.clip && C[s.clip]) { key = 'c:' + s.clip; sample(C[s.clip], s.clipT ?? this.t, P); }
    else if (s.act === 'hurt') { key = 'h' + (s.key ?? 0); fadeT = 0.05; sample(C.hit, T, P); }
    else if (s.act === 'use') { key = 'use'; fadeT = 0.15; sample(C.reach, 0.2 + T, P); }
    else this.loco(P, dt, s);

    if (s.pose && !full) this.over = s.pose;
    this.overW = this.init ? damp(this.overW, s.pose && !full ? 1 : 0, 8, dt) : (s.pose && !full ? 1 : 0);
    if (this.overW > 0.01 && this.over) {
      TMP.q.set(P.q); TMP.h.set(P.h); POSES[this.over](TMP, this.t, s.k || 0, this.phase); blend(P, TMP, this.overW);
    }
    if (this.flinch > 0.01) { rx(P, 'chest', -0.18 * this.flinch); rx(P, 'head', -0.2 * this.flinch); this.flinch = damp(this.flinch, 0, 10, dt); }
    this.lean = damp(this.lean, key === 'loco' ? clamp(((s.speed || 0) - this.sp) * 0.04, -0.1, 0.12) + (s.lean || 0) : 0, 8, dt);
    rx(P, 'spine', this.lean);
    this.lookA = damp(this.lookA, clamp(s.look || 0, -1.1, 1.1), 5, dt);
    this.lookP = damp(this.lookP, clamp(s.pitch || 0, -0.5, 0.5), 5, dt);
    if (Math.abs(this.lookA) > 0.01) { ry(P, 'neck', this.lookA * 0.4); ry(P, 'head', this.lookA * 0.6); }
    if (Math.abs(this.lookP) > 0.01) rx(P, 'head', this.lookP);
    this.mouth = damp(this.mouth, s.talk ? (s.voice ?? (0.35 + 0.35 * Math.sin(this.t * 13) * Math.sin(this.t * 5.3))) : 0, 22, dt);
    if (this.mouth > 0.02) { rx(P, 'head', (this.mouth - 0.3) * 0.06); rz(P, 'head', Math.sin(this.t * 1.7) * 0.03); if (s.clip) rx(P, 'chest', this.mouth * 0.03); }
    if (s.shiver) rz(P, 'chest2', Math.sin(this.t * 40) * 0.012 * s.shiver);
    if (full && this.mouth > 0.02 && s.pose !== 'lie' && s.pose !== 'fly') { rz(P, 'uaR', -0.15 - Math.sin(this.t * 2.1) * 0.12); ry(P, 'faR', 0.5 + Math.sin(this.t * 1.7) * 0.2); }
    this.u.uKind.value.z = this.mouth;
    if (key !== this.state) { if (this.init) { this.from.q.set(this.cur.q); this.from.h.set(this.cur.h); this.fade = 0; this.fadeT = fadeT; } this.state = key; }
    this.fade = this.init ? Math.min(1, this.fade + dt / this.fadeT) : 1; this.init = true;
    this.cur.q.set(P.q); this.cur.h.set(P.h);
    if (this.fade < 1) blend(this.cur, this.from, 1 - smooth(this.fade));
    const q = this.cur.q, h = this.cur.h, L = this.def.leg;
    for (let i = 0; i < NB; i++) this.bones[i].quaternion.set(q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]).normalize();
    this.bones[0].position.set(h[0] * L, h[1] * L, h[2] * L + this.def.J[2]);
    this.flash = Math.max(0, this.flash - dt * 8);
    this.u.uFx.value.x = this.flash * 0.16;
    if (this.mesh.morphTargetInfluences && !s.far) this.express(dt, s);
  }

  express(dt, s) {
    const inf = this.mesh.morphTargetInfluences, S = this.def.shapes, want = (FACES[s.emo] || FACES.plain)[0];
    this.blinkT -= dt; if (this.blinkT < -0.16) this.blinkT = 2 + Math.random() * 4;
    const blink = s.shut ? 1 : this.blinkT < 0 ? Math.sin(-this.blinkT / 0.16 * Math.PI) : 0;
    for (const k of ['smile', 'frown', 'sad', 'wide', 'blink']) this.face[k] = damp(this.face[k] || 0, want[k] || 0, 6, dt);
    const m = clamp(this.mouth * 1.0, 0, 1), v = Math.sin(this.t * 7.1) * 0.5 + 0.5, w = Math.sin(this.t * 4.3 + 1) * 0.5 + 0.5;
    inf[S.aa] = m * (0.2 + 0.35 * v); inf[S.oo] = m * 0.45 * (1 - v) * w; inf[S.ee] = m * 0.35 * (1 - w);
    inf[S.blink] = Math.max(blink, this.face.blink);
    inf[S.smile] = this.face.smile * 0.8; inf[S.frown] = this.face.frown; inf[S.sad] = this.face.sad; inf[S.wide] = this.face.wide;
  }
  dispose() { this.root.removeFromParent(); this.mats.forEach(m => m.dispose()); this.mesh.skeleton.dispose(); }
}
