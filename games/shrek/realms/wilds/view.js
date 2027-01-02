// The wilds' set view: the shared kit view plus drifting veils of smoke, a storm vortex, painted light and staged vistas.
import * as THREE from '../../vendor/three.module.min.js';
import { build as shared } from '../swamp/kit/view.js';
import { U, NOISE_GLSL, UNIFORMS_GLSL, FOG_GLSL } from '../../gfx/shared.js';
import { scene as display, rgb } from '../../gfx/look.js';

const HEAD = NOISE_GLSL + UNIFORMS_GLSL + FOG_GLSL;
const TAIL = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const SOFT = { transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
const col = (c, k = 1) => display(rgb(c)).map(v => v * k);
const shows = (e, v) => (!e.only || e.only.includes(v || 'base')) && !(e.not && e.not.includes(v || 'base'));

export function build(ctx) {
  return shared(ctx, { async build(K) {
    const W = ctx.def.wild || {}, { q, variant } = ctx;
    const list = k => (W[k] || []).filter(e => shows(e, variant));
    if (list('wash').length) K.safe(() => wash(K, list('wash')));
    if (list('veils').length && q.level >= 1) K.safe(() => veils(K, list('veils')));
    if (list('glows').length) K.safe(() => glows(K, list('glows')));
    if (W.vista) K.safe(() => vista(K, W.vista, W.vortex));
    return {};
  } });
}

function quads(n, fill) {
  const g = new THREE.InstancedBufferGeometry(), base = new THREE.PlaneGeometry(1, 1);
  g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv);
  const A = new Float32Array(n * 4), B = new Float32Array(n * 4), C = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const [a, b, c] = fill(i); A.set(a, i * 4); B.set(b, i * 4); C.set(c, i * 4); }
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 4)); g.setAttribute('iC', new THREE.InstancedBufferAttribute(C, 4));
  g.instanceCount = n; return g;
}
function sheet(K, g, vs, fs, o = {}, extra = {}) {
  const m = new THREE.Mesh(K.own(g), K.own(new THREE.ShaderMaterial({ ...SOFT, ...o, uniforms: { ...U, ...extra }, vertexShader: HEAD + vs, fragmentShader: HEAD + fs })));
  m.frustumCulled = false; m.renderOrder = 5; m.userData.noGi = true; K.root.add(m); return m;
}

// Painted light on chosen parts of the scenery, for shaping big silhouettes the way a matte painter would.
// { on: [node names], lights: [{ dir, color, k, y0, y1, wrap, noise }] } Each light fades out between heights y0 and y1.
function wash(K, list) {
  list.forEach((e, n) => {
    const L = e.lights.slice(0, 3), uni = {};
    for (let i = 0; i < 3; i++) {
      const l = L[i] || { k: 0 }, d = new THREE.Vector3(...(l.dir || [0, 1, 0])).normalize();
      uni['wD' + i] = { value: new THREE.Vector4(d.x, d.y, d.z, l.wrap ?? .3) };
      uni['wC' + i] = { value: new THREE.Vector4(...rgb(l.color || '#ffffff').map(v => v * (l.k ?? 1)), l.noise ?? .3) };
      uni['wY' + i] = { value: new THREE.Vector2(l.y0 ?? 1e4, l.y1 ?? 2e4) };
    }
    const done = new Map();
    for (const name of [].concat(e.on)) K.nodes[name]?.traverse?.(o => {
      const m = o.material; if (!o.isMesh || !m?.isMeshStandardMaterial || /glow|glass/.test(m.name)) return;
      if (!done.has(m)) {
        const c = m.clone();
        if (!m.userData.lib) { c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; c.defines = { ...m.defines }; }
        K.R.shade(c, 'wash', sh => {
          sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform vec4 wD0, wD1, wD2, wC0, wC1, wC2; uniform vec2 wY0, wY1, wY2;\nvoid main() {')
            .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
            { vec3 wn = inverseTransformDirection(geometryNormal, viewMatrix); float nz = textureLod(gNoise, gWP.xz * .013 + gWP.y * .011, 0.).r;
              vec3 acc = vec3(0.);
              ${[0, 1, 2].map(i => `acc += wC${i}.rgb * saturate((dot(wn, wD${i}.xyz) + wD${i}.w) / (1. + wD${i}.w)) * (1. - smoothstep(wY${i}.x, wY${i}.y, gWP.y + (nz - .5) * 10.)) * mix(1., nz * 2., wC${i}.w);`).join('')}
              reflectedLight.indirectDiffuse += (material.diffuseColor + material.specularColor * .3) * acc * (.35 + .65 * gOcc); }`);
        }, uni);
        done.set(m, c); K.own(c);
      }
      o.material = done.get(m);
    });
  });
}

// Long soft bands of drifting smoke that always turn their face to the camera. { at, w, h, color, a, speed, lit }
function veils(K, list) {
  const g = quads(list.length, i => { const e = list[i]; return [[...e.at, e.w || 40], [e.h || 8, e.a ?? .4, e.speed ?? 1, i * .37], [...col(e.color || '#a0a0b0', e.k ?? 1), e.lit || 0]]; });
  sheet(K, g, /* glsl */`
    attribute vec4 iA, iB, iC; varying vec2 vUv; varying vec4 vB, vC; varying vec3 vW; varying float vAsp;
    void main(){
      vec3 to = cameraPosition - iA.xyz; to.y = 0.; float d = length(to); to /= max(d, 1e-3);
      vec3 right = vec3(to.z, 0., -to.x);
      vW = iA.xyz + right * position.x * iA.w + vec3(0., position.y * iB.x, 0.);
      vUv = uv; vB = iB; vC = iC; vAsp = iA.w / iB.x;
      vB.y *= smoothstep(iB.x * .5, iB.x * 3., d);
      gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
    }`, /* glsl */`
    varying vec2 vUv; varying vec4 vB, vC; varying vec3 vW; varying float vAsp;
    void main(){
      vec2 q = vec2(vUv.x * vAsp * .12, vUv.y * .25) + vB.w;
      float t = gSun.w * .006 * vB.z;
      float n = texture2D(gNoise, q + vec2(t, 0.)).r * .6 + texture2D(gNoise, q * vec2(2.3, 1.7) + vec2(t * 1.7, .3)).g * .4;
      float edge = smoothstep(0., .3, vUv.x) * smoothstep(1., .7, vUv.x) * smoothstep(0., .45, vUv.y) * smoothstep(1., .4, vUv.y);
      float a = smoothstep(.3, .75, n * (.5 + edge * .7)) * edge * vB.y;
      vec3 c = vC.rgb * (.75 + .5 * n) + (gAmb.rgb * .8 + gSunCol.rgb * .08) * vC.w;
      gl_FragColor = vec4(c * a, a);${TAIL}
    }`);
}

// Soft additive halos: lit windows, lava glow on walls, pools of warmth. { at, r, color, k, flat, flicker }
function glows(K, list) {
  const g = quads(list.length, i => { const e = list[i]; return [[...e.at, e.r || 2], [e.flat ? 1 : 0, e.flicker || 0, i * 1.7, e.sy || 1], [...rgb(e.color || '#ff8030').map(v => v * (e.k ?? 1)), 0]]; });
  sheet(K, g, /* glsl */`
    attribute vec4 iA, iB, iC; varying vec2 vUv; varying vec3 vC;
    void main(){
      vec3 p;
      if (iB.x > .5) p = iA.xyz + vec3(position.x, 0., position.y * iB.w) * iA.w * 2.;
      else { vec4 mv = viewMatrix * vec4(iA.xyz, 1.); mv.xy += position.xy * vec2(1., iB.w) * iA.w * 2.; mv.z += iA.w * .3; vUv = uv; vC = iC.rgb * (1. + iB.y * sin(gSun.w * 7. + iB.z) * sin(gSun.w * 3.1 + iB.z * 2.)); gl_Position = projectionMatrix * mv; return; }
      vUv = uv; vC = iC.rgb * (1. + iB.y * sin(gSun.w * 7. + iB.z) * sin(gSun.w * 3.1 + iB.z * 2.));
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
    }`, /* glsl */`
    varying vec2 vUv; varying vec3 vC;
    void main(){ float d = length(vUv - .5) * 2.; float a = max(0., 1. - d); a = a * a * (.6 + .4 * a); gl_FragColor = vec4(vC * a, 0.);${TAIL} }`);
}

// A wheel of storm cloud turning over a peak.
function vortex(K, e) {
  const g = new THREE.RingGeometry(.02, 1, 64, 12).rotateX(Math.PI / 2);
  const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const r = Math.hypot(P.getX(i), P.getZ(i)); P.setY(i, -.07 * (1 - r) ** 2 + .04 * r); }
  const m = sheet(K, g, /* glsl */`varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`, /* glsl */`
    uniform vec3 uA, uB, uC; varying vec2 vP;
    void main(){
      float r = length(vP), a = atan(vP.y, vP.x) + gSun.w * .02;
      float sw = a + log(r + .05) * 2.6;
      vec2 q = vec2(cos(sw), sin(sw)) * (.25 + r * .5);
      float n = texture2D(gNoise, q * .7).r * .55 + texture2D(gNoise, vec2(r * 1.3, sw * .08) ).g * .25 + texture2D(gNoise, q * 2.1).g * .2;
      float rings = .5 + .5 * sin(r * 46. + n * 12.);
      float body = smoothstep(1., .55, r + (n - .5) * .5);
      float al = clamp(body * (.55 + n * .8), 0., .96);
      vec3 c = mix(uA, uB, smoothstep(.4, .85, n * .8 + rings * .2 + r * .3));
      c = mix(c, uC, smoothstep(.4, .05, r) * (.5 + .5 * n));
      gl_FragColor = vec4(c * al, al);${TAIL}
    }`, {}, { uA: { value: new THREE.Vector3(...col(e.dark || '#2c2e44')) }, uB: { value: new THREE.Vector3(...col(e.light || '#8a8ea8')) }, uC: { value: new THREE.Vector3(...col(e.core || '#6a2c3c')) } });
  m.position.fromArray(e.at); m.scale.setScalar(e.r || 400); m.renderOrder = -1;
  return m;
}

// Scenery for one far-off shot: the `vista` node shows only while the camera is near it.
function vista(K, e, vx) {
  const n = K.nodes.vista, v = vx && vortex(K, vx), at = new THREE.Vector3(...e.at);
  const tick = () => { const on = K.R.camera.position.distanceTo(at) < (e.r || 80); if (n) n.visible = on; if (v) v.visible = on; };
  tick(); K.tick(tick);
}
