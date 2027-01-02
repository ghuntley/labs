// A silver hunter-cased pocket watch lying in an open hand. It is built large, with a dial of radius 1,
// so that the camera can come as close as it likes.
import * as THREE from '../../vendor/three.js';
import * as assets from '../../core/assets.js';
import { PI, TAU, H, arc, circle, spline, lerp } from '../act3/geo.js';
import { L, watchTime, tickAngle } from './reel.js';
import { T } from './tuning.js';
import { shader, custom, noise, U, glows, lit } from './kit.js';

export const look = ['warm', {
  sky: 'none', fog: 0, fogMax: 0, fogCol: [0, 0, 0], sunI: 0, sunDir: [0.5, 0.6, 0.6], haze: 0, vol: 0, wet: 0,
  amb: [0.05, 0.055, 0.04], gnd: [0.03, 0.025, 0.015], envI: 0.25, exp: 1.15, bloom: 0.14, lampCast: 0, coolCast: 0, tame: 0,
  mid: [1.0, 1.08, 0.84], shadow: [0.9, 1.08, 0.95], high: [1.04, 1.04, 0.92], olive: 0.6, vig: 1.0, rim: [0.05, 0.05, 0.03], fill: [0, 0, 0], ao: 0.8, con: 1.12,
}];

const CASE = 1.17, CROWN = 0.32; // outer radius, and how far above three o'clock the crown sits

// The surroundings as polished metal sees them: a broad warm lamp above right, a cool strip, darkness elsewhere.
const ENV = `
vec3 wEnv(vec3 r, float rough){
  float s = 0.04 + rough * 0.8;
  vec3 c = mix(vec3(0.012, 0.011, 0.008), vec3(0.07, 0.075, 0.06), smoothstep(-0.6, 0.8, r.y));
  vec3 k = normalize(vec3(0.55, 0.65, 0.55));
  vec3 kx = normalize(cross(k, vec3(0.0, 1.0, 0.0))), ky = cross(kx, k);
  float f = dot(r, k); vec2 q = vec2(dot(r, kx), dot(r, ky)) / max(f, 0.05);
  float box = (1.0 - smoothstep(0.55 - s, 0.55 + s, abs(q.x))) * (1.0 - smoothstep(0.32 - s, 0.32 + s, abs(q.y))) * step(0.0, f);
  box *= 0.75 + 0.25 * smoothstep(0.0, 0.06 + s, abs(q.x));
  c += vec3(1.0, 0.86, 0.6) * box * 2.6;
  vec3 k2 = normalize(vec3(-0.8, 0.1, 0.5)); float f2 = dot(r, k2); vec3 sx = normalize(cross(k2, vec3(0.0, 1.0, 0.0)));
  float strip = (1.0 - smoothstep(0.06, 0.12 + s, abs(dot(r, sx)))) * smoothstep(0.3, 0.6, f2);
  c += vec3(0.55, 0.7, 0.75) * strip * 0.9;
  c += vec3(0.5, 0.3, 0.16) * smoothstep(-0.2, -0.9, r.z) * 0.35;   // the hand behind
  c += vec3(0.9, 0.7, 0.4) * pow(max(dot(r, normalize(vec3(0.1, -0.7, 0.7))), 0.0), 6.0) * 0.25;
  return c;
}
float wH(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
`;

// Polished metal. Vertex colour tints it; aux = [kind, roughness, occlusion, 0].
// kind 0 plain, 1 engine-turned (rings about the origin), 2 brushed round the axis.
function metal(D, name) {
  return custom(D, name, {
    uniforms: { tN: U(noise(D)), uGain: U(D.min ? 1.1 : 1) },
    vertexShader: `attribute vec4 aux; varying vec3 vW, vN, vC, vO; varying vec4 vA;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vO = position; vN = normalize(mat3(modelMatrix) * normal); vC = color; vA = aux; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform sampler2D tN; uniform float uGain; varying vec3 vW, vN, vC, vO; varying vec4 vA; ${ENV}
      void main(){ vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
        vec4 nz = texture2D(tN, vO.xy * 0.9 + vO.z * 0.7), fine = texture2D(tN, vO.xy * 5.0 + vO.z * 3.0);
        float rough = vA.y + (nz.r - 0.5) * 0.12;
        float rr = length(vO.xy), an = atan(vO.y, vO.x);
        float pat = 0.0;
        if (vA.x > 0.5 && vA.x < 1.5) { // engine turning: interlocking waves
          float px = fwidth(rr) * 60.0;
          pat = sin(rr * 150.0 + sin(an * 36.0) * 2.2) * (1.0 - smoothstep(0.5, 1.5, px));
          n = normalize(n + vec3(vO.xy / max(rr, 1e-3), 0.0) * pat * 0.06);
        } else if (vA.x > 1.5) {
          pat = sin(rr * 400.0 + nz.g * 20.0) * (1.0 - smoothstep(0.002, 0.006, fwidth(rr)));
          rough += pat * 0.03;
        }
        // hairline scratches
        float sc = smoothstep(0.82, 0.95, texture2D(tN, vec2(vO.x * 0.6 + vO.y * 0.3, vO.y * 9.0 - vO.x * 4.0)).b);
        rough = clamp(rough + sc * 0.12, 0.03, 1.0);
        n = normalize(n + (fine.rgb - 0.5) * 0.025);
        vec3 r = reflect(-v, n);
        float nv = max(dot(n, v), 0.0);
        vec3 F = vC + (1.0 - vC) * pow(1.0 - nv, 5.0);
        float tarnish = smoothstep(0.55, 0.95, nz.g) * 0.12;
        vec3 c = wEnv(r, rough) * F * (1.0 - tarnish) + vC * 0.02;
        c *= 1.0 - vA.z;
        gl_FragColor = vec4(c * uGain, 1.0); OUT; }`,
  });
}

const SILVER = 'silver6#d8d8d0', BLUED = 'silver6#20283c', BRASS = 'silver6#c8a060';
const fin = (g, m, kind = 0, rough = 0.18, occ = 0) => { g.m(m); g.aux = [kind, rough, occ, 0]; };
// Turns a profile about Z. Profile runs [r, z] from the back round to the front.
const turn = (g, prof, o = {}) => g.at(o.x || 0, o.y || 0, 0, { rx: H }, () => g.lathe(prof, 0, 0, 0, { seg: 96, crease: 0.7, ...o }));

function body(g) {
  // back, middle and bezel
  fin(g, SILVER, 1, 0.25);
  turn(g, Array.from({ length: 9 }, (_, i) => [i / 8, -0.5 + 0.16 * (i / 8) ** 2]));
  fin(g, SILVER, 0, 0.16);
  turn(g, [[1.0, -0.34], [1.08, -0.31], [1.13, -0.27], [1.135, -0.25], [1.12, -0.24], [1.16, -0.21], [CASE, -0.15], [CASE, -0.08], [1.16, -0.03], [1.125, -0.01], [1.13, 0.0], [1.15, 0.02], [1.15, 0.06], [1.12, 0.11], [1.07, 0.135], [1.03, 0.13], [1.01, 0.11], [1.0, 0.06], [0.995, -0.01]]);
  // a milled band round the middle
  if (g.hi) { fin(g, SILVER, 0, 0.3, 0.1); turn(g, [[CASE + 0.004, -0.14], [CASE + 0.004, -0.09]], { flute: 120, fd: 0.006 }); }
  // inner flange, shaded
  fin(g, SILVER, 2, 0.3, 0.35); turn(g, [[1.0, 0.05], [0.985, 0.0]]);

  // pendant, crown and bow
  g.at(0, 0, -0.12, { rz: CROWN - H }, () => {
    fin(g, SILVER, 0, 0.18);
    g.lathe([[0.2, 1.1], [0.2, 1.2], [0.15, 1.24], [0.13, 1.3], [0.15, 1.36], [0.19, 1.4], [0.19, 1.44], [0.1, 1.46]], 0, 0, 0, { seg: 32 });
    // onion crown, fluted
    fin(g, SILVER, 0, 0.22);
    const cr = [[0.08, 1.44], [0.16, 1.46], [0.22, 1.51], [0.24, 1.58], [0.22, 1.65], [0.16, 1.7], [0.08, 1.72], [0, 1.725]];
    g.lathe(cr, 0, 0, 0, g.min ? { seg: 12 } : { flute: g.hi ? 28 : 18, fd: 0.07, crease: 1.2 });
    fin(g, SILVER, 0, 0.15);
    // the bow, an oval loop pinned through the pendant
    const bow = []; for (let i = 0; i <= 40; i++) { const a = lerp(-2.55, 2.55, i / 40); bow.push([Math.sin(a) * 0.4, 1.62 + Math.cos(a) * 0.33, 0]); }
    g.tube(bow, t => 0.045 + 0.012 * Math.sin(t * PI), { seg: 12, caps: true });
    for (const s of [-1, 1]) g.ball(s * 0.2, 1.34, 0, 0.06, { seg: 12 });
  });
  // hinge knuckles opposite
  fin(g, SILVER, 0, 0.2);
  g.at(0, 0, 0, { rz: CROWN }, () => { for (let i = -1; i <= 1; i++) g.cyl(-CASE - 0.02, i * 0.13 - 0.06, 0.06, 0.055, 0.12, { seg: 12 }); });
}

// The lid, hinged at the origin and closing toward +X.
function lid(g) {
  g.at(CASE + 0.02, 0, 0, () => {
    fin(g, SILVER, 1, 0.22);
    const outer = []; for (let i = 0; i <= 12; i++) { const a = 1 - i / 12; outer.push([a * 1.1, 0.1 + 0.24 * (1 - a * a)]); }
    turn(g, [[1.13, 0.0], [1.15, 0.03], [1.14, 0.07], [1.1, 0.1]]);
    turn(g, outer);
    // the polished hollow inside
    fin(g, SILVER, 2, 0.3, 0.35);
    const inner = []; for (let i = 0; i <= 12; i++) { const a = i / 12; inner.push([a * 1.04, 0.04 + 0.24 * (1 - a * a)]); }
    turn(g, inner);
    fin(g, SILVER, 0, 0.15);
    turn(g, [[1.04, 0.04], [1.06, 0.0], [1.1, -0.01], [1.13, 0.0]]);
    g.ball(1.15, 0, 0.03, 0.04, { seg: 10 }); // thumb piece
  });
}

// Breguet hand: a slender shaft with an open moon near the tip.
function breguet(g, len, w, moon) {
  fin(g, BLUED, 0, 0.25);
  const at = len * 0.68, t = 0.012;
  g.ext([[-w, -len * 0.18], [w, -len * 0.18], [w * 1.3, 0], [w * 0.55, at - moon], [-w * 0.55, at - moon], [-w * 1.3, 0]], 0, t);
  g.ext(circle(moon, 32, 0, at), 0, t, { holes: [circle(moon * 0.74, 28, 0, at + moon * 0.1)] });
  g.ext([[-w * 0.7, at + moon * 0.9], [w * 0.7, at + moon * 0.9], [0, len]], 0, t);
  g.ext(circle(w * 2.6, 20), 0, t);
  g.ext(circle(w * 1.8, 16, 0, -len * 0.2), 0, t);
}
function needle(g, len) {
  fin(g, BLUED, 0, 0.25);
  g.ext([[-0.006, -len * 0.3], [0.006, -len * 0.3], [0.005, 0], [0.0015, len], [-0.0015, len], [-0.005, 0]], 0, 0.006);
  g.ext(circle(0.02, 20), 0, 0.008);
  g.ext(circle(0.014, 16, 0, -len * 0.3), 0, 0.006);
  fin(g, SILVER, 0, 0.2); turn(g, [[0.012, 0.008], [0.01, 0.014], [0, 0.016]], { seg: 16 });
}

// Curb chain hanging from the bow.
function chain(g, from) {
  const path = spline([from, [from[0] + 0.25, from[1] - 0.1, 0.0], [from[0] + 0.35, from[1] - 0.6, 0.12], [from[0] + 0.2, from[1] - 1.4, 0.1], [from[0] - 0.1, -1.6, -0.1], [from[0] - 0.2, -2.6, -0.5], [from[0] + 0.3, -3.6, -1.2]], 12);
  // swivel clasp
  fin(g, SILVER, 0, 0.18);
  const d0 = new THREE.Vector3(...path[3]).sub(new THREE.Vector3(...path[0])).normalize();
  g.aim(from, d0.toArray(), () => {
    g.tube(arc(0, 0.12, 0.1, -H * 0.6, PI * 1.3, 16, 0.16).map(([x, y]) => [x, y, 0]), 0.03, { seg: 8, caps: true });
    g.lathe([[0.04, 0.26], [0.07, 0.3], [0.08, 0.36], [0.05, 0.42], [0.06, 0.46], [0.03, 0.5]], 0, 0, 0, { seg: 16 });
  });
  let acc = 0, next = 0.55, i = 0;
  const link = []; for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; link.push([Math.cos(a) * 0.075, Math.sin(a) * 0.12, Math.sin(a * 2) * 0.025]); }
  for (let j = 1; j < path.length; j++) {
    const a = new THREE.Vector3(...path[j - 1]), b = new THREE.Vector3(...path[j]), l = a.distanceTo(b);
    while (next <= acc + l) {
      const p = a.clone().lerp(b, (next - acc) / l), d = b.clone().sub(a).normalize();
      g.aim(p.toArray(), d.toArray(), () => g.at(0, 0, 0, (i % 2) * 1.25 + 0.3, () => g.tube(link, 0.028, { closed: true, seg: g.hi ? 8 : 5 })));
      next += 0.17; i++;
    }
    acc += l;
  }
}

// A soft dark copy of a hand, laid on the dial for its shadow.
function shadowOf(D, src, parent) {
  const m = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false });
  D.end(() => m.dispose());
  const grp = new THREE.Group();
  for (const c of src.children) { const s = new THREE.Mesh(c.geometry, m); s.renderOrder = 1; grp.add(s); }
  parent.add(grp); return grp;
}

function disc(R, hole, dome = 0) {
  const sh = new THREE.Shape(); sh.absarc(0, 0, R, 0, TAU, false);
  if (hole) { const h = new THREE.Path(); h.absarc(hole[0], hole[1], hole[2], 0, TAU, true); sh.holes.push(h); }
  let g;
  if (hole || !dome) g = new THREE.ShapeGeometry(sh, 64);
  else { g = new THREE.RingGeometry(0.0001, R, 64, 8); }
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); uv.setXY(i, x / R / 2 + 0.5, y / R / 2 + 0.5); if (dome) p.setZ(i, dome * (1 - (x * x + y * y) / (R * R))); }
  if (dome) g.computeVertexNormals();
  return g;
}

async function hand(D, parent) {
  const pk = await assets.unpack(await assets.bytes('act6/hand.bin')), k = D.lo ? 'lo' : 'hi';
  const P = pk.v[k + '.p'], N = pk.v[k + '.n'], A = pk.v[k + '.a'], n = P.length / 3;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  const skin = new THREE.Color(0xb08a70), red = new THREE.Color(0xa86a58), deep = new THREE.Color(0x6a4030), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < 3; j++) { pos[i * 3 + j] = P[i * 3 + j] * pk.scale; nor[i * 3 + j] = N[i * 3 + j] / 127; }
    const ao = A[i * 3] / 255, cr = A[i * 3 + 1] / 255, tip = A[i * 3 + 2] / 255;
    c.copy(skin).lerp(red, 0.1 + tip * 0.35).lerp(deep, cr * 0.35).multiplyScalar(0.2 + 0.8 * ao);
    col.set([c.r, c.g, c.b], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(new THREE.BufferAttribute(pk.v[k + '.i'], 1));
  const base = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0 });
  base.userData.finish = { kind: 'skin', sss: 1, rim: 0.5, fill: 0 };
  const m = D.ext(base, 'act6skin', {
    uniforms: { tSkin: U(noise(D)) },
    vpars: 'varying vec3 vO;', vmain: 'vO = position;',
    fpars: 'varying vec3 vO;',
    color: `{ vec4 a = texture2D(tSkin, vO.xy * 0.35 + vO.z * 0.2), b = texture2D(tSkin, vO.xy * 2.2 + vO.z);
      diffuseColor.rgb *= 0.86 + 0.22 * a.r + 0.1 * (b.a - 0.5); }`,
    rough: 'roughnessFactor = clamp(roughnessFactor + (texture2D(tSkin, vO.xy * 1.3).g - 0.5) * 0.3, 0.3, 0.9);',
    normal: D.min ? '' : `{ // fine creases across the fingers and pores
      vec2 q = vO.xy; float h1 = texture2D(tSkin, vec2(q.x * 3.0, q.y * 0.7) + vO.z * 0.5).b, h2 = texture2D(tSkin, q * 4.0 + vO.z).a;
      float h = h1 * 0.6 + h2 * 0.4; vec3 dp = dFdx(-vViewPosition), dq = dFdy(-vViewPosition);
      vec3 r1 = cross(dq, normal), r2 = cross(normal, dp); float det = dot(dp, r1);
      vec3 gr = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); normal = normalize(abs(det) * normal - 0.012 * gr); }`,
  }, { shadow: false, kind: 'skin', rim: 0.5 });
  D.end(() => m.dispose());
  const me = D.mesh(g, m, parent); me.scale.setScalar(0.86); me.position.set(0.25, 0.05, -0.08); me.castShadow = me.receiveShadow = D.R.q.shadows > 0; me.name = 'act6:hand';
  return me;
}

export async function build(P) {
  const { D } = P;
  metal(D, 'silver6');
  const rig = P.group([0, 0, 0]);
  const max = [512, 1024, 2048, 2048, 2048][D.lv];
  const [dialT, secT] = await Promise.all([assets.texture('act6/dial.webp', { max }), assets.texture('act6/seconds.webp', { max: Math.min(max, 1024) }), hand(D, rig).catch(e => console.warn('act6 hand', e.message))]);
  D.end(() => { assets.release(dialT); assets.release(secT); });

  const W = D.group(rig);
  const crownAt = [Math.cos(CROWN) * 1.93, Math.sin(CROWN) * 1.93, -0.12];
  P.part(g => { body(g); chain(g, crownAt); }, { parent: W });
  const hinge = D.group(W); hinge.rotation.z = CROWN;
  const cover = P.part(lid, { parent: hinge, at: [-CASE - 0.02, 0, 0.06] });
  cover.rotation.y = -1.75;

  // dial and sunk seconds
  const enamel = map => { const m = new THREE.MeshStandardMaterial({ map, roughness: 0.28, metalness: 0, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: D.min ? 0.25 : 0.03 }); m.userData.finish = { kind: 'none' }; D.end(() => m.dispose()); return m; };
  const face = P.mesh(disc(1.0, [0, L.subY, L.subR]), enamel(dialT), { parent: W }); face.receiveShadow = true;
  const sub = P.mesh(disc(L.subR), enamel(secT), { parent: W, at: [0, L.subY, -0.025] }); sub.receiveShadow = true;
  P.part(g => { fin(g, 'silver6#8a8470', 0, 0.5, 0.3); turn(g, [[L.subR, 0], [L.subR, -0.025]], { y: L.subY, seg: 64 }); }, { parent: W });

  const hands = (fn, at, lift) => {
    const h = P.part(fn, { parent: W, at });
    const s = shadowOf(D, h, W); s.position.set(at[0] - lift * 0.9, at[1] - lift * 1.1, at[2] - lift + 0.003);
    return a => { h.rotation.z = s.rotation.z = -a; };
  };
  const hour = hands(g => breguet(g, 0.56, 0.016, 0.06), [0, 0, 0.035], 0.035);
  const minute = hands(g => { breguet(g, 0.86, 0.012, 0.05); fin(g, BRASS, 0, 0.2); turn(g, [[0.04, 0.01], [0.035, 0.03], [0.015, 0.04], [0, 0.042]], { seg: 20 }); }, [0, 0, 0.055], 0.055);
  const second = hands(g => needle(g, L.subR * 0.9), [0, L.subY, -0.012], 0.012);

  // the crystal: only what it reflects
  if (!D.min) P.mesh(disc(1.01, null, 0.16), shader(D, {
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { tN: U(noise(D)) },
    vertexShader: 'varying vec3 vW, vN; varying vec2 vO; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vO = position.xy; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform sampler2D tN; varying vec3 vW, vN; varying vec2 vO; ${ENV}
      void main(){ vec3 n = normalize(vN), v = normalize(cameraPosition - vW); float F = 0.04 + 0.96 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
        vec3 r = reflect(-v, n); float smudge = texture2D(tN, vO * 0.8).r;
        vec3 c = wEnv(r, 0.05 + smudge * 0.1) * (F * 1.6 + 0.012 * smudge);
        // a soft window of light sliding over the dome
        vec2 q = vO - vec2(0.45, 0.5); c += vec3(1.0, 0.9, 0.7) * 0.05 * smoothstep(0.5, 0.0, length(q * vec2(0.8, 1.6)));
        gl_FragColor = vec4(c, 1.0); OUT; }`,
  }), { parent: W, at: [0, 0, 0.1], order: 3 });

  // cuff and sleeve at the wrist
  P.part(g => {
    g.at(0.25, 0.05, -0.08, { s: 0.86 }, () => g.aim([-5.2, -0.35, -1.55], [-1, -0.12, -0.2], () => {
      g.m('cloth#b8b0a0'); g.lathe([[1.75, -0.3], [1.85, -0.25], [1.9, 1.2]], 0, 0, 0, { seg: 32, sz: 0.72, both: true });
      g.m('cloth#4e4638'); g.lathe([[2.1, 0.5], [2.3, 0.55], [2.4, 1.5], [2.6, 6]], 0, 0, 0, { seg: 32, sz: 0.75, both: true });
    }));
  }, { parent: rig });

  // darkness behind, with a few lamps far out of focus
  const back = new THREE.MeshBasicMaterial({ color: 0x030302, side: THREE.BackSide }); D.end(() => back.dispose());
  P.mesh(new THREE.SphereGeometry(60, 16, 8), back, { parent: P.root });
  const r = P.r, far = [];
  for (let i = 0; i < 14; i++) far.push([r.range(-14, 14), r.range(-8, 10), r.range(-30, -16), r.range(1.5, 3.5), lit(r() < 0.7 ? 0xffa850 : 0x80a0a0, r.range(0.04, 0.12))]);
  glows(P, far, { fog: 0 });

  P.light([4.5, 4, 4.5], { target: [0.6, 0.2, 0], color: 0xffd8a0, intensity: 60, range: 30, angle: 0.42, penumbra: 1, shadow: true, cast: false, haze: 0, priority: 3 });
  P.light([-6, 1, 5], { color: 0x90b0a8, intensity: 10, range: 25, cast: false, haze: 0 });
  P.light([3, -5, 3], { color: 0xffb070, intensity: 8, range: 20, cast: false, haze: 0, lv: 1 });

  P.tick(t => {
    const s = watchTime(t), k = tickAngle(s);
    second(k / 60 * TAU);
    const mins = 59 + s / 60;
    minute(mins / 60 * TAU); hour((11 + mins / 60) / 12 * TAU);
    const a = T.handSwayRad * (T.calmMotion + (1 - T.calmMotion) * (D.R.settings?.motion ?? 1));
    rig.rotation.set(Math.sin(t * 1.3) * a, Math.sin(t * 0.9 + 1) * a * 1.4, Math.sin(t * 0.7) * a * 0.5);
    rig.position.y = Math.sin(t * 1.7) * a;
  });
}

// The same watch at its true size, for the doctor's hand.
export function smallWatch(P) {
  const { D } = P;
  const it = D.paint('minidial', 64, 64, (x, w) => { x.fillStyle = '#e8e0c8'; x.fillRect(0, 0, w, w); x.strokeStyle = '#111'; x.lineWidth = w * 0.06; x.beginPath(); x.moveTo(w / 2, w / 2); x.lineTo(w * 0.47, w * 0.12); x.stroke(); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; x.fillStyle = '#222'; x.fillRect(w / 2 + Math.sin(a) * w * 0.38 - 2, w / 2 - Math.cos(a) * w * 0.38 - 2, 4, 4); } });
  const o = P.part(g => g.at(0, 0, 0, { s: 0.026 }, () => {
    g.m('metal#c8c8c0');
    turn(g, [[0, -0.5], [0.9, -0.4], [1.17, -0.15], [1.12, 0.1], [1.0, 0.1], [1.0, 0]], { seg: 20 });
    g.artP(it, circle(1, 20), 0.02, [-1, -1, 1, 1], { lit: 0.25 });
    g.at(0, 0, -0.12, { rz: CROWN - H }, () => { g.cyl(0, 1.1, 0, 0.2, 0.6, { seg: 8 }); g.tube(arc(0, 1.6, 0.38, 0, TAU, 12).map(([x, y]) => [x, y, 0]), 0.06, { seg: 4 }); });
    g.at(0, 0, 0, { rz: CROWN }, () => g.at(-1.19, 0, 0.06, -1.9, () => turn(g, [[0, 0.3], [1.1, 0.05], [1.13, 0]], { x: 1.19, seg: 20, both: true })));
    g.tube(spline([[1.8, 0.6, 0], [2.4, -0.5, 0.2], [2.2, -3, -0.5], [1, -5, -2]], 4), 0.08, { seg: 4 });
  }), { shadow: false });
  o.visible = false;
  return o;
}
