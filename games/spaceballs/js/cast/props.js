// Things held in the hand. Grip at the origin, +y out of the thumb side of the fist, +z through the knuckles.
import * as THREE from '../gfx/three.js';
import { adopt } from '../gfx/seams.js';
import { pack, tex } from '../app/assets.js';
import { K } from './tune.js';

let LIB = null, job = null, MAT = null, GLOW = null;

function material(map) {
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 1, metalness: 1 });
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 pm; varying vec3 vPm; varying vec3 vPp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPm = pm; vPp = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vPm; varying vec3 vPp;
      float ph(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      float pn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(mix(ph(i), ph(i + vec3(1,0,0)), f.x), mix(ph(i + vec3(0,1,0)), ph(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(ph(i + vec3(0,0,1)), ph(i + vec3(1,0,1)), f.x), mix(ph(i + vec3(0,1,1)), ph(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat wear = pn(vPp * 90.) * .6 + pn(vPp * 23.) * .4; diffuseColor.rgb *= .9 + .2 * wear;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vPm.x + (wear - .5) * .25, .05, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vPm.y;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * vPm.z * 3.;`)
      .replace('#include <opaque_fragment>', `{ // a soft studio sheen so that metal reads in dim rooms
        vec3 V = normalize(vViewPosition), r = inverseTransformDirection(reflect(-V, normal), viewMatrix);
        float env = .15 + .5 * smoothstep(-.2, .8, r.y) + .6 * smoothstep(.6, .9, abs(sin(atan(r.x, r.z) * 1.5)));
        float fr = pow(1. - saturate(dot(normal, V)), 4.);
        outgoingLight += mix(vec3(.04), diffuseColor.rgb, metalnessFactor) * env * (1. - roughnessFactor) * (.5 + metalnessFactor) + fr * .08 * (1. - roughnessFactor);
      }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'castprop';
  adopt(m, 'prop');
  return m;
}

function glowTex() {
  if (GLOW) return GLOW;
  const n = 64, d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const r = Math.hypot(x - 31.5, y - 31.5) / 32, a = Math.max(0, 1 - r) ** 2.2; d.set([255, 255, 255, a * 255], (y * n + x) * 4); }
  GLOW = new THREE.DataTexture(d, n, n); GLOW.magFilter = GLOW.minFilter = THREE.LinearFilter; GLOW.needsUpdate = true; return GLOW;
}
const sprite = (color, size, k = 1) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: new THREE.Color(color).multiplyScalar(k), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s.scale.setScalar(size); return s; };

export function loadProps() {
  return (job ||= Promise.all([pack('cast/props.bin'), tex('cast/props.webp', { repeat: false })]).then(([pk, map]) => {
    const m = pk.meta, P = pk.i16(m.p), N = pk.i8(m.n), C = pk.u8(m.c), U = pk.u16(m.u), M = pk.u8(m.m), I = pk.u16(m.i);
    const lin = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
    MAT = material(map); LIB = {};
    for (const [id, d] of Object.entries(m.props)) {
      const [v0, vn] = d.v, [i0, inn] = d.i, g = new THREE.BufferGeometry();
      const cut = (A, w) => A.subarray(v0 * w, (v0 + vn) * w);
      g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(cut(P, 3), v => v / 8000), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(cut(N, 3).slice(), 3, true));
      g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(cut(C, 3), v => lin[v]), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(cut(U, 2).slice(), 2, true));
      g.setAttribute('pm', new THREE.BufferAttribute(cut(M, 3).slice(), 3, true));
      g.setIndex(new THREE.BufferAttribute(I.slice(i0, i0 + inn), 1)); g.computeBoundingSphere();
      LIB[id] = { ...d, g };
    }
  }).catch(e => { console.warn('props:', e.message); LIB = {}; }));
}

// A Schwartz blade: white core inside a coloured sheath that fades at its edges.
const bladeGeo = {};
function blade(color) {
  const L = K.bladeM;
  bladeGeo.core ||= new THREE.CapsuleGeometry(0.014, L, 4, 10).translate(0, L / 2, 0);
  bladeGeo.halo ||= new THREE.CylinderGeometry(0.06, 0.06, L + 0.1, 14, 1, true).translate(0, L / 2, 0);
  const g = new THREE.Group(), c = new THREE.Color(color);
  const core = new THREE.Mesh(bladeGeo.core, new THREE.MeshBasicMaterial({ color: c.clone().lerp(new THREE.Color(1, 1, 1), 0.6).multiplyScalar(4), toneMapped: false }));
  const halo = new THREE.Mesh(bladeGeo.halo, new THREE.ShaderMaterial({
    uniforms: { c: { value: c.clone().multiplyScalar(2.2) }, t: { value: 0 }, L: { value: L } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying float vY; void main(){ vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.); vV = normalize(-mv.xyz); vY = position.y; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform vec3 c; uniform float t; uniform float L; varying vec3 vN; varying vec3 vV; varying float vY; void main(){ float f = abs(dot(normalize(vN), normalize(vV))); float e = smoothstep(-.05, .04, vY) * smoothstep(L + .05, L - .06, vY); gl_FragColor = vec4(c * pow(f, 2.5) * e * (.9 + .1 * sin(t * 40. + vY * 9.)), 1.); }',
  }));
  g.add(core, halo); g.userData.halo = halo; return g;
}

function build(id, root) {
  const d = LIB[id], u = root.userData;
  if (!d) return root;
  const inner = new THREE.Group(); root.add(inner); u.inner = inner; u.def = d;
  const mesh = new THREE.Mesh(d.g, MAT); mesh.castShadow = true; inner.add(mesh);
  const sock = (n, v) => { const o = new THREE.Object3D(); o.name = n; o.position.fromArray(v); inner.add(o); u.sockets[n] = o; return o; };
  for (const [n, v] of Object.entries(d.s)) sock(n, v);
  if (d.blade) {
    const b = u.blade = blade(d.blade); b.position.fromArray(d.s.base); inner.add(b);
    sock('tip', [0, d.s.base[1] + K.bladeM, 0]); sock('mid', [0, d.s.base[1] + K.bladeM / 2, 0]);
    u.light = { color: d.blade, i: K.bladeLight, range: K.bladeRangeM };
  }
  if (d.light) u.light = { color: d.light[0], i: d.light[1], range: d.light[2], flicker: !!d.light[3] };
  if (d.flame) {
    u.flame = [sprite(0xff7020, 0.32, 2.5), sprite(0xffc060, 0.16, 3), sprite(0xff5010, 0.2, 2)];
    u.flame.forEach((s, i) => { s.position.fromArray(d.s.tip); s.position.y += 0.06 + i * 0.03; inner.add(s); });
  }
  if (d.gem) { u.gem = sprite(0xffc860, 0.12, 2); u.gem.position.fromArray(d.s.tip); inner.add(u.gem); }
  if (d.s.muzzle && !d.gem) { u.flash = sprite(id === 'shaving' ? 0xffffff : 0xff6040, 0.3, 3); u.flash.position.fromArray(d.s.muzzle); u.flash.visible = false; inner.add(u.flash); }
  if (!u.sockets.fx) u.sockets.fx = u.sockets.muzzle || u.sockets.tip;
  return root;
}

const Q = Math.PI / 2, OUT = [0, Q, 0], IN = [0, -Q, 0], UP = [0, 0, Q], DOWN = [Q, 0, 0];
const LOOSE = { photo: OUT, clapper: OUT, keycard: OUT, medallion: OUT, mirror: OUT, doll: OUT, doll2: OUT, ring: OUT, clipboard: IN, book: IN, notepad: IN, map: [0, Math.PI, 0],
  tray: UP, pizza: UP, hat: [0, 0, -Q], suitcase: DOWN, lantern: DOWN, cane: DOWN, binoculars: DOWN };
// A held thing as an Object3D. Called with no second argument it is a loose prop, centred on its origin.
export function heldProp(id, inHand = false) {
  const root = new THREE.Group(); root.name = id; root.userData = { id, sockets: {} };
  const done = () => {
    build(id, root); const d = root.userData.def;
    if (d && !inHand) {
      // loose things sit centred on their origin, the way close-ups frame them, with their face forward
      const i = root.userData.inner, c = new THREE.Vector3(...d.lo.map((v, k) => (v + d.hi[k]) / 2));
      const turn = LOOSE[id]; if (turn) i.rotation.set(...turn);
      if (d.gem) { i.scale.setScalar(2); c.multiplyScalar(2); }
      if (d.blade) root.userData.blade.visible = false;
      i.position.copy(c.applyEuler(i.rotation).negate());
    }
  };
  if (LIB) done(); else loadProps().then(done);
  return root;
}

// Per-frame life of a held thing. h: { o, t, k }.
export function driveProp(h, dt, s) {
  const u = h.o.userData, d = u.def; if (!d) return;
  if (u.blade) {
    const want = Math.max(0, Math.min(1, +s.blade));
    const stepK = dt * K.bladeGrowPerS;
    h.k = h.k === undefined || s.snap ? want : h.k + Math.max(-stepK, Math.min(stepK, want - h.k));
    const k = h.k, y0 = d.s.base[1];
    u.blade.visible = k > 0.01; u.blade.scale.set(1, Math.max(0.01, k), 1); u.blade.userData.halo.material.uniforms.t.value = s.t;
    u.sockets.tip.position.y = y0 + K.bladeM * k; u.sockets.mid.position.y = y0 + K.bladeM * k / 2;
  }
  if (u.flame) u.flame.forEach((f, i) => { const w = Math.sin(s.t * (13 + i * 5) + i * 2) * 0.5 + Math.sin(s.t * 7.3 + i) * 0.5, b = [0.32, 0.16, 0.2][i] * (1 + w * 0.15); f.scale.set(b * 0.8, b * 1.3, 1); f.position.x = w * 0.012; });
  if (u.gem) {
    if (!u.tinted && s.a) { u.tinted = true; if (s.a.kind === 'helmet') u.gem.material.color.set(0x40ff60).multiplyScalar(2); }
    u.gem.scale.setScalar(0.05 + (s.glow || 0) * 0.22 + Math.sin(s.t * 6) * 0.01); u.light = s.glow > 0.1 ? (u.gemLight ||= { color: s.a?.kind === 'helmet' ? 0x40ff60 : 0xffc860, i: 2, range: 2.5 }) : null;
  }
  if (u.flash) { u.flash.visible = s.fire > 0.3; if (u.flash.visible) u.flash.scale.setScalar(0.22 + Math.random() * 0.15); }
}
