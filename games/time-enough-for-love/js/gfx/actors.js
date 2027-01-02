// Skinned figures driven by motion capture, with faces that speak and procedural
// poses for riding, crawling and work. Model space: +y up, facing +z.
// Grew out of the actor code in Hyperion.
import * as THREE from './three.js';
import { unpack, tex, touch, forget } from './assets.js';
import { undelta, interleave, mendNormals } from '../pack.js';
import { clamp, lerp, damp, smooth } from '../util.js';
import { noiseTexture, U } from './materials.js';

const NB = 26;
export const LIB = { clips: null, B: {}, par: [] };
let UPPER, TMP, TMP2;
export const look = { rim: { value: new THREE.Color(0.1, 0.1, 0.12) }, fill: { value: new THREE.Color(0.05, 0.05, 0.05) }, frost: { value: 0 }, soil: { value: 0 }, key: { value: new THREE.Color(0, 0, 0) }, keyDir: { value: new THREE.Vector3(-0.6, 0.5, 0.6).normalize() }, detail: true, maps: true, cloth: { value: null }, time: { value: 0 } };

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
      const idx = undelta(pk.i16(m.i), 1, Uint16Array);
      g.setAttribute('normal', new THREE.BufferAttribute(mendNormals(interleave(pk.i8(m.nr), 3), pos, idx), 3, true));
      g.setAttribute('uv', new THREE.BufferAttribute(undelta(pk.i16(m.uv), 2, Uint16Array).map(v => v * 8), 2, true));
      g.setAttribute('rm', new THREE.BufferAttribute(interleave(pk.u8(m.rm), 2), 2, false));
      g.setAttribute('skinIndex', new THREE.BufferAttribute(interleave(pk.u8(m.j), 4), 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(interleave(pk.u8(m.w), 4), 4, true));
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
      const def = { name, g, map, nmap, shapes, J: Float32Array.from(m.J), leg: m.J[1], female: !!m.f, eye: m.eye, s: m.s || 1, hair: idx.length > m.op, beast: m.beast ? { kind: m.beast, bones: m.bones, par: m.par, h: m.h, len: m.len } : null };
      held.set(name, { def, gen });
      return def;
    })();
    job.catch(() => bodies.delete(name));
    bodies.set(name, job);
  }
  return bodies.get(name).then(def => { const h = held.get(name); if (h) h.gen = gen; touch(def.map); touch(def.nmap); return def; });
}

export function skinMaterial(def, u, hair) {
  const mat = new THREE.MeshStandardMaterial({ map: def.map, normalMap: look.maps ? def.nmap : null, roughness: 1, metalness: 0 });
  if (hair) { mat.alphaTest = 0.4; mat.side = THREE.DoubleSide; mat.normalMap = null; }
  const detail = look.detail && !hair;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u, { uKey: look.key, uKeyD: look.keyDir, tDye: { value: def.nmap }, uRim: look.rim, uFill: look.fill, uFrost: look.frost, tWeave: look.cloth, tNz: { value: noiseTexture() }, uHoloT: look.time, uBounce: U.uBounce, uSoil: look.soil });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 rm; varying vec2 vRM; varying vec3 vBind; varying vec3 vBN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRM = rm; vBind = position; vBN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vRM; varying vec3 vBind; varying vec3 vBN; uniform vec4 uDye; uniform vec4 uFx; uniform vec3 uRim; uniform vec3 uFill; uniform vec3 uTint; uniform float uFrost; uniform sampler2D tWeave; uniform sampler2D tNz; uniform sampler2D tDye; uniform vec3 uKey; uniform vec3 uKeyD; uniform float uHoloT; uniform vec3 uBounce; uniform float uSoil;
      float sssK = 0.;
      ${detail ? '#define DETAIL' : ''}${u.holo ? '\n#define HOLO' : ''}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 nrmTex = vec3(.5,.5,0.);
        #ifdef USE_NORMALMAP
        nrmTex = texture2D(normalMap, vNormalMapUv).xyz;
        #else
        nrmTex.b = texture2D(tDye, vMapUv).b;
        #endif
        float cls = floor(vRM.y + .5);
        float isSkin = step(6.5, cls), isMetal = 1. - step(.5, abs(cls - 4.)), isFur = 1. - step(.5, abs(cls - 3.)), isLeath = 1. - step(.5, abs(cls - 2.));
        float isCloth = (1. - isSkin) * (1. - isMetal) * step(.5, cls);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * uDye.rgb, nrmTex.b * uDye.a) * uTint;
        float wv = .5;
        #ifdef DETAIL
        vec3 bw = abs(vBN) + 1e-3; bw *= bw; bw *= bw; bw /= bw.x + bw.y + bw.z;
        float sc = mix(9., 5., isFur);
        vec3 w3 = texture2D(tWeave, vBind.zy * sc).rgb * bw.x + texture2D(tWeave, vBind.xz * sc).rgb * bw.y + texture2D(tWeave, vBind.xy * sc).rgb * bw.z;
        wv = mix(mix(w3.r, w3.g, isLeath), w3.b, isFur);
        float near = 1. - smoothstep(3., 12., length(vViewPosition));
        diffuseColor.rgb *= 1. + (wv - .5) * isCloth * near * mix(.55, 1.1, isFur);
        #endif
        float fr = 0.;
        if (uFrost + uFx.z > 0.) {
          // rime gathers on the shoulders, the hood and low on the legs
          float nz = texture2D(tNz, vBind.xy * 7. + vBind.z * 5.).g * .6 + texture2D(tNz, vBind.zy * 19.).b * .4;
          float where = smoothstep(.2, .9, vBN.y) * .6 + (1. - smoothstep(.1, .6, vBind.y)) * .5 + isFur * .3;
          fr = saturate((uFrost + uFx.z) * 1.6 * isCloth * smoothstep(.55, .9, nz * .8 + where * .5));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.78, .82, .88), fr * .6);
        }
        // dust and mud picked up on boots and hems
        float soil = 0.;
        ${def.beast ? '' : `if (uSoil > 0.) { soil = (1. - smoothstep(.05, .55, vBind.y + (texture2D(tNz, vBind.xy * 5. + vBind.z * 3.).g - .5) * .4)) * isCloth * uSoil;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.16, .12, .08), soil * .5); }`}
        float pore = texture2D(tNz, vBind.xy * 11. + vBind.z * 7.).g;
        sssK = isSkin;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .68, .78) * (.6 + dot(diffuseColor.rgb, vec3(.33))), uFx.y);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vRM.x / 255. + (wv - .5) * .2 * isLeath + (pore - .5) * .22 * (isSkin + isLeath) + soil * .2, .05, 1.);')
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
        // Subsurface scattering: red light travels furthest under the skin and wraps past the terminator.
        void RE_Direct_Skin(const in IncidentLight L, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 CN, const in PhysicalMaterial M, inout ReflectedLight O) {
          RE_Direct_Physical(L, P, N, V, CN, M, O);
          if (sssK > 0.) {
            float nl = dot(N, L.direction);
            vec3 w = vec3(.45, .22, .14);
            vec3 wrapped = saturate((nl + w) / (1. + w));
            vec3 extra = max(wrapped * wrapped * (1. + w * .5) - saturate(nl), 0.);
            float through = pow(saturate(dot(V, -normalize(L.direction + N * .4))), 6.) * .25;
            O.directDiffuse += (extra * .6 + through * vec3(1., .35, .2)) * L.color * M.diffuseColor * RECIPROCAL_PI * sssK;
          }
        }
        #undef RE_Direct
        #define RE_Direct RE_Direct_Skin`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = isMetal * .9;')
      .replace('#include <normal_fragment_maps>', `#ifdef USE_NORMALMAP
        vec3 mapN = vec3((nrmTex.xy*2.-1.), 0.);
        #ifdef DETAIL
        mapN.xy += (vec2(dFdx(wv), dFdy(wv))) * isCloth * 1.5;
        #endif
        mapN.z = sqrt(max(1.-dot(mapN.xy,mapN.xy), .05));
        normal = normalize(tbn * mapN);
        #endif`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { // warm light bleeding through skin, soft sheen on cloth
          float nv = saturate(dot(normal, normalize(vViewPosition)));
          vec3 lit = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
          reflectedLight.indirectDiffuse += isSkin * lit * vec3(.16, .05, .02) * (1. - nv * .5);
          reflectedLight.indirectDiffuse += diffuseColor.rgb * uBounce * saturate(.5 - inverseTransformDirection(normal, viewMatrix).y * .5);
          reflectedLight.indirectDiffuse += isCloth * (1. - isLeath) * (lit * 1.6 + uFill) * pow(1. - nv, 3.) * (.5 + isFur);
        }`)
      .replace('#include <opaque_fragment>', `{
        float nv = saturate(dot(normal, normalize(vViewPosition)));
        outgoingLight += diffuseColor.rgb * uFill * (.4 + .6*nv) * (1.-metalnessFactor);
        // a soft key beside the camera keeps faces readable in any light
        float kd = dot(normal, uKeyD), kl = saturate(kd * .6 + .4);
        // the key scatters under skin too, warming the edge of the shadow
        vec3 ks = saturate((kd * .6 + vec3(.5, .42, .4)) / vec3(1.1, 1.02, 1.));
        outgoingLight += diffuseColor.rgb * uKey * mix(vec3(kl * kl), ks * ks * vec3(1.08, .97, .92) + vec3(.05, .01, 0.) * (1. - min(abs(kd * 2.5), 1.)), isSkin) * (1. - metalnessFactor * .7);
        outgoingLight += uRim * pow(1.-nv, 3.) * (.5 + .5*normal.y);
        outgoingLight += vec3(1.,.85,.7) * uFx.x;
        outgoingLight += vec3(.75,.85,1.) * uFx.w * (.3 + 1.5*pow(1.-nv,2.));
        #ifdef HOLO
        float scan = .75 + .25 * sin(vBind.y * 160. - uHoloT * 6.) ; float band = smoothstep(.9, 1., sin(vBind.y * 5. - uHoloT * 1.5));
        float hl = dot(diffuseColor.rgb, vec3(.33));
        outgoingLight = vec3(.35, .65, 1.3) * (.25 + hl * 1.6 + 2.2 * pow(1. - nv, 2.) + band * .5) * scan * (.6 + uFx.w);
        diffuseColor.a = saturate(.35 + hl * .6 + (1. - nv) * .7) * smoothstep(0., .35, vBind.y);
        #endif
        if (!(outgoingLight.r >= 0. && outgoingLight.g >= 0. && outgoingLight.b >= 0.)) outgoingLight = diffuseColor.rgb * uFill;
      }
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'skin' + (hair ? 'h' : '') + (detail ? 'd' : look.maps ? 'm' : '') + (u.holo ? 'o' : '') + (def.beast ? 'b' : '');
  if (u.holo) { mat.transparent = true; mat.blending = THREE.AdditiveBlending; mat.depthWrite = true; }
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
  // leaning into a rope over a walk cycle
  haul(P, t, k, ph) {
    rx(P, 'spine', -0.08 - 0.1 * k); rx(P, 'chest', -0.05 - 0.08 * k); rx(P, 'neck', 0.1); rx(P, 'head', 0.05);
    const sw = Math.sin(t * 3);
    arm(P, 'L', 1.2, 1.1 + sw * 0.15, 0.6 - sw * 0.3); arm(P, 'R', 1.2, 1.1 - sw * 0.15, 0.6 + sw * 0.3);
  },
  shove(P, t, k) {
    rx(P, 'spine', 0.25 + 0.1 * k); rx(P, 'chest', 0.15); rx(P, 'neck', -0.25); rx(P, 'head', -0.1);
    arm(P, 'L', 1.2, 1.3, 0.35); arm(P, 'R', 1.2, 1.3, 0.35);
  },
  // bent over a pool table or a plow, weight on the legs
  stoop(P, t, k) {
    torso(P, 1.1 + 0.1 * k, 0.1);
    P.h[0] = 0; P.h[1] = 0.88; P.h[2] = -0.1;
    leg(P, 'L', 0.85, 0.5, 0.12); leg(P, 'R', 0.3, 0.3, 0.12);
    arm(P, 'L', 1.1, 2.1, 0.2); arm(P, 'R', 1.0, 1.0 + Math.sin(t * 3) * 0.15, 1.5);
  },
  // on a wagon bench or behind a wheel; the origin is at the hips
  ride(P, t, k) {
    const b = Math.sin(t * 9) * 0.008 * k, s = Math.max(0, k - 0.6) * 2;
    torso(P, 0.12 + b * 3, 0, Math.sin(t * 1.3) * 0.03);
    P.h[0] = 0; P.h[1] = b; P.h[2] = 0;
    leg(P, 'L', 1.45, 1.25, 0.14); leg(P, 'R', 1.45, 1.25, 0.14);
    arm(P, 'L', 1.15, 0.85 + s * 0.3, 0.75 - s * 0.3); arm(P, 'R', 1.15, 0.85 + s * 0.3, 0.75 - s * 0.3);
  },
  passenger(P, t, k) {
    torso(P, 0.02 + Math.sin(t * 1.4) * 0.015);
    P.h[0] = 0; P.h[1] = 0; P.h[2] = 0;
    leg(P, 'L', 1.45, 1.25, 0.12); leg(P, 'R', 1.45, 1.25, 0.12);
    arm(P, 'L', 1.25, 0.45, 1.0); arm(P, 'R', 1.25, 0.45 + k * 0.3, 1.0 + k * 0.4);
  },
  // reclining in a hammock, head toward -z
  lounge(P, t, k) {
    for (let i = 0; i < NB; i++) { P.q[i * 4] = P.q[i * 4 + 1] = P.q[i * 4 + 2] = 0; P.q[i * 4 + 3] = 1; }
    set(P, 'hips', -1.25); set(P, 'spine', 0.15); set(P, 'chest', 0.2 + Math.sin(t * 1.5) * 0.012); set(P, 'chest2', 0.15); set(P, 'neck', 0.3); set(P, 'head', 0.1, 0.25 * k);
    P.h[0] = 0; P.h[1] = 0.14; P.h[2] = 0;
    leg(P, 'L', 0.75, 0.35, 0.06, 0.3); leg(P, 'R', 0.8, 0.45, 0.06, 0.3);
    arm(P, 'L', 1.4, 0.35, 0.9); arm(P, 'R', 1.4, 0.35, 0.9);
  },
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
    torso(P, 0.1); set(P, 'hips', 1.45); set(P, 'neck', -0.6); set(P, 'head', -0.3);
    P.h[0] = 0; P.h[1] = 0.3; P.h[2] = 0;
    leg(P, 'L', 0.5 + a * 0.4, 0.9 + a * 0.5, 0.35, 0.5); leg(P, 'R', 0.5 - a * 0.4, 0.9 - a * 0.5, 0.35, 0.5);
    arm(P, 'L', 0.9, 2.0 - a * 0.3, 1.1); arm(P, 'R', 0.9, 2.0 + a * 0.3, 1.1);
  },
  carry(P) { arm(P, 'L', 1.25, 0.5, 1.3); arm(P, 'R', 1.25, 0.5, 1.3); rx(P, 'spine', -0.08); },
  shoulder(P) { arm(P, 'R', 0.9, 0.9, 2.0); rx(P, 'spine', 0.15); },
  offer(P, t, k) { arm(P, 'L', 1.2, 0.9 * k + 0.2, 0.5); arm(P, 'R', 1.2, 0.9 * k + 0.2, 0.5); },
  point(P) { arm(P, 'R', 0.5, 1.3, 0.1); },
  brace(P, t) { rx(P, 'spine', 0.2); rx(P, 'chest', 0.15); rx(P, 'head', 0.2); arm(P, 'L', 0.9, 1.3, 1.6); arm(P, 'R', 1.0, 1.2, 1.7); },
  pump(P, t) { const a = Math.sin(t * 5); arm(P, 'L', 1.2, 1.0 + a * 0.35, 0.5); arm(P, 'R', 1.2, 1.0 + a * 0.35, 0.5); rx(P, 'spine', 0.15 - a * 0.1); },
  cook(P, t) { const a = Math.sin(t * 6); arm(P, 'L', 1.2, 0.7, 0.9); arm(P, 'R', 1.15, 0.8 + a * 0.2, 0.8 - a * 0.2); rx(P, 'spine', 0.15); rx(P, 'head', 0.2); },
  play(P, t) { const a = Math.sin(t * 2.6); arm(P, 'L', 1.0 - a * 0.15, 0.8, 1.3 + a * 0.3); arm(P, 'R', 1.05, 0.8, 1.3); rz(P, 'chest', Math.sin(t * 1.3) * 0.06); rx(P, 'head', Math.sin(t * 5.2) * 0.05); },
  // k picks one of four flag positions
  signal(P, t, k) {
    const d = Math.round(k * 4) - 1;
    const up = s => arm(P, s, -1.2, 0.2, 0.1), out = s => arm(P, s, 0, 0.2, 0.1), dn = s => arm(P, s, 0.9, 0.3, 0.1);
    if (d === 0) { up('L'); up('R'); } else if (d === 1) { out('L'); dn('R'); } else if (d === 2) { dn('L'); dn('R'); } else if (d === 3) { out('R'); dn('L'); } else { out('L'); out('R'); }
  },
  chop(P, t) { const a = (t * 1.2) % 1, u = a < 0.7 ? a / 0.7 : 1 - (a - 0.7) / 0.3; arm(P, 'L', lerp(1.1, -0.6, u), 1.2, 0.5); arm(P, 'R', lerp(1.1, -0.6, u), 1.2, 0.5); rx(P, 'spine', 0.3 * (1 - u)); },
};
const OVER = new Set(['haul', 'shove', 'carry', 'shoulder', 'offer', 'point', 'brace', 'pump', 'cook', 'play', 'signal', 'chop']);

// Emotion -> facial shape weights and a speaking gesture.
export const FACES = {
  calm: [{}, 'sayCalm'], warm: [{ smile: 0.45 }, 'sayCalm'], joy: [{ smile: 0.9 }, 'sayExcited'], wry: [{ smile: 0.5, frown: 0.15 }, 'sayProud'],
  angry: [{ frown: 1 }, 'sayAngry'], cold: [{ frown: 0.45 }, 'sayProud'], sad: [{ sad: 1 }, 'saySad'], grief: [{ sad: 1, frown: 0.3 }, 'saySad'],
  fear: [{ wide: 0.9, sad: 0.4 }, 'sayNervous'], awe: [{ wide: 0.7, smile: 0.25 }, 'sayCalm'], tense: [{ frown: 0.5, wide: 0.3 }, 'sayNervous'],
  urgent: [{ wide: 0.5, frown: 0.5 }, 'sayExcited'], weary: [{ sad: 0.5, blink: 0.3 }, 'saySad'], grave: [{ frown: 0.3, sad: 0.2 }, 'sayCalm'],
  sly: [{ smile: 0.6, frown: 0.35 }, 'sayProud'], tender: [{ smile: 0.3, sad: 0.3 }, 'sayCalm'], curious: [{ wide: 0.35 }, 'say'],
  fierce: [{ frown: 0.8, wide: 0.4 }, 'sayAngry'], hushed: [{ sad: 0.2 }, 'sayCalm'], pain: [{ frown: 0.7, sad: 0.7, blink: 0.4 }, 'saySad'],
  plain: [{}, 'say'],
  joke: [{ smile: 0.85 }, 'sayExcited'], cross: [{ frown: 0.7 }, 'sayAngry'], proud: [{ smile: 0.5 }, 'sayProud'], shock: [{ wide: 1 }, 'sayNervous'],
  hope: [{ smile: 0.5, wide: 0.2 }, 'sayCalm'], gruff: [{ frown: 0.55 }, 'sayProud'], story: [{ smile: 0.3 }, 'say'],
};

// ------------------------------------------------------------------ figure
export class Figure {
  // o: { dye, tint, scale, idle, width, walk, frost, pale, glow }
  constructor(def, o = {}) {
    this.def = def; this.o = o;
    this.u = { uDye: { value: new THREE.Vector4(1, 1, 1, 0) }, uFx: { value: new THREE.Vector4(0, o.pale || 0, o.frost || 0, o.glow || 0) }, uTint: { value: new THREE.Color(o.tint ?? 0xffffff) } };
    if (o.holo) this.u.holo = true;
    if (o.dye !== undefined) { const c = new THREE.Color(o.dye).multiplyScalar(3.4); this.u.uDye.value.set(c.r, c.g, c.b, 1); }
    const J = def.J;
    this.bones = LIB.names.map((n, i) => {
      const b = new THREE.Bone(); b.name = n; const p = LIB.par[i];
      b.position.set(J[i * 3] - (p < 0 ? 0 : J[p * 3]), J[i * 3 + 1] - (p < 0 ? 0 : J[p * 3 + 1]), J[i * 3 + 2] - (p < 0 ? 0 : J[p * 3 + 2]));
      return b;
    });
    this.bones.forEach((b, i) => { if (LIB.par[i] >= 0) this.bones[LIB.par[i]].add(b); });
    this.mats = [skinMaterial(def, this.u, false)];
    if (def.hair) this.mats.push(skinMaterial(def, this.u, true));
    const mesh = this.mesh = new THREE.SkinnedMesh(def.g, def.hair ? this.mats : this.mats[0]);
    mesh.add(this.bones[0]);
    mesh.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(this.bones));
    mesh.frustumCulled = false; mesh.castShadow = o.shadow !== false && !o.holo; mesh.receiveShadow = false;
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
    if (s.combat) blend(P, sample(C.guard, this.t, TMP), 1);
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
    this.t += dt; look.time.value += dt * 0.25;
    let key = 'loco', fadeT = s.fade ?? 0.25;
    const T = s.actT || 0, full = s.pose && !OVER.has(s.pose);
    if (full) { key = 'p:' + s.pose; sample(C.stand, 0, P); this.phase += dt * (s.rate ?? 1); POSES[s.pose](P, this.t, s.k || 0, s.ph ?? this.phase); }
    else if (s.clip && C[s.clip]) { key = 'c:' + s.clip; sample(C[s.clip], s.clipT ?? this.t, P); }
    else if (s.act === 'strike') {
      const c = C[s.move] || C.slash, h = c.h ?? c.d * 0.4, lead = 0.08, t0 = Math.max(0, h - 0.2);
      key = 's' + (s.key ?? 0); fadeT = 0.05; sample(c, T < lead ? lerp(t0, h, T / lead) : h + (T - lead) * 1.3, P);
    } else if (s.act === 'wind') {
      const c = C[s.move] || C.slash, h = c.h ?? 0.25, p = clamp(T / (s.wind || 0.6), 0, 1), hold = Math.max(0.02, h - 0.12);
      key = 'w' + (s.key ?? 0); fadeT = 0.12; sample(c, p < 0.85 ? lerp(0, hold, smooth(p / 0.6)) : lerp(hold, h, (p - 0.85) / 0.15), P);
    } else if (s.act === 'roll') { key = 'roll'; fadeT = 0.06; sample(C.roll, 0.12 + T * 2.2, P); }
    else if (s.act === 'hurt') { key = 'h' + (s.key ?? 0); fadeT = 0.05; sample(C.hit, T, P); }
    else if (s.act === 'down') { key = 'down'; fadeT = 0.1; sample(s.slow ? C.die : C.knock, s.slow ? 0.2 + T : 0.05 + T, P); }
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

// Two-bone reach: place a hand at a point in world space.
const A_ = new THREE.Vector3(), B_ = new THREE.Vector3(), C_ = new THREE.Vector3(), T_ = new THREE.Vector3(), E_ = new THREE.Vector3(), D_ = new THREE.Vector3(), N_ = new THREE.Vector3();
const Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), Q3 = new THREE.Quaternion();
function aimBone(bone, from, to) {
  Q1.setFromUnitVectors(from.normalize(), to.normalize());
  bone.getWorldQuaternion(Q2); bone.parent.getWorldQuaternion(Q3);
  bone.quaternion.copy(Q3.invert().multiply(Q1.multiply(Q2)));
  bone.updateMatrixWorld(true);
}
Figure.prototype.reach = function (side, target) {
  const ua = this.bone('ua' + side), fa = this.bone('fa' + side), hd = this.bone('hand' + side);
  this.root.updateMatrixWorld(true);
  ua.getWorldPosition(A_); fa.getWorldPosition(B_); hd.getWorldPosition(C_);
  const l1 = A_.distanceTo(B_), l2 = B_.distanceTo(C_);
  T_.copy(target);
  D_.subVectors(T_, A_); const d = clamp(D_.length(), 0.05, (l1 + l2) * 0.995); D_.normalize();
  N_.set(side === 'L' ? 0.5 : -0.5, -1, -0.3).transformDirection(this.root.matrixWorld);
  N_.addScaledVector(D_, -N_.dot(D_)).normalize();
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  E_.copy(A_).addScaledVector(D_, a).addScaledVector(N_, h);
  aimBone(ua, B_.sub(A_), N_.subVectors(E_, A_));
  fa.getWorldPosition(B_); hd.getWorldPosition(C_);
  aimBone(fa, C_.sub(B_), T_.copy(A_).addScaledVector(D_, d).sub(B_));
};
