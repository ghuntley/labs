// Animated backdrops and glows used by several sets.
import * as THREE from '../gfx/three.js';
import { SU } from '../fleet/surf.js';

const NOISE = `
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fb(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + 7.1; a *= .5; } return s; }
`;
export { NOISE };

// A tunnel of star streaks that turns to tartan. Axis along +z. u.uW: x warp, y plaid.
export function warpTunnel(r = 30, len = 400) {
  const g = new THREE.CylinderGeometry(r * 0.02, r, len, 48, 8, true); g.rotateX(Math.PI / 2); g.translate(0, 0, len * 0.45);
  const u = { sTime: SU.sTime, uW: { value: new THREE.Vector4() } };
  const m = new THREE.ShaderMaterial({
    uniforms: u, side: THREE.BackSide, transparent: true, depthWrite: false,
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float sTime; uniform vec4 uW; varying vec3 vP; ${NOISE}
      vec3 tartan(vec2 p){
        vec2 q = fract(p);
        vec3 base = vec3(.55, .04, .06);
        float a = step(.5, fract(p.x)) , b = step(.5, fract(p.y));
        vec3 c = mix(base, vec3(.05, .3, .12), a * .5 + b * .5);
        float l1 = step(.92, fract(p.x * 2.)) + step(.92, fract(p.y * 2.));
        float l2 = step(.95, fract(p.x * 4. + .3)) + step(.95, fract(p.y * 4. + .3));
        c = mix(c, vec3(.9, .75, .1), min(l1, 1.) * .8); c = mix(c, vec3(.1, .25, .9), min(l2, 1.) * .8);
        return c * (.8 + .2 * step(.5, fract((p.x + p.y) * 16.)));
      }
      void main(){
        float ang = atan(vP.y, vP.x) / 6.2832 + .5, z = -log(max(length(vP.xy) / max(vP.z, 1.), .01)) * 3.;
        float lane = floor(ang * 220.), rnd = h21(vec2(lane, 3.));
        float t = fract(z * .6 + sTime * (1.5 + rnd * 2.) + rnd * 10.);
        float s = smoothstep(.15, .55, t) * step(t, .55) * step(.5, rnd) * smoothstep(.4, .0, abs(fract(ang * 220.) - .5));
        vec3 sc = mix(vec3(.7, .85, 1.), .5 + .5 * cos(6.28 * (rnd * 3. + vec3(0., .33, .67))), .45);
        vec3 c = sc * s * 3. * uW.x;
        vec3 pl = tartan(vec2(ang * 12., z * 1.2 + sTime * 6.)) * 1.6;
        float rad = length(vP.xy) / max(vP.z, 1.), far = smoothstep(.03, .3, rad);
        float a = max(uW.x * .85, uW.y);
        gl_FragColor = vec4(mix(c, pl, uW.y) * far + vec3(.8, .85, 1.) * (exp(-rad * 14.) * 1.2 + exp(-rad * 4.) * .12) * a, a);
      }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = -5;
  mesh.userData.set = (w, p) => { u.uW.value.set(w, p, 0, 0); mesh.visible = w + p > 0.01; };
  return mesh;
}

// A flat card with a custom fragment shader. body sets `vec4 o` from vUv, sTime, uA, uC.
export function card(w, h, body, { color = 0xffffff, add = true, a = [1, 0, 0, 0], geo, side = THREE.DoubleSide, depthTest = true } = {}) {
  const u = { sTime: SU.sTime, sFlash: SU.sFlash, uA: { value: new THREE.Vector4(...a) }, uC: { value: new THREE.Color(color) } };
  const m = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, depthTest, side, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: 'varying vec2 vUv; varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform float sTime, sFlash; uniform vec4 uA; uniform vec3 uC; varying vec2 vUv; varying vec3 vP, vN, vV; ${NOISE}\nvoid main(){ vec4 o = vec4(0.); ${body}\n gl_FragColor = o; }`,
  });
  const mesh = new THREE.Mesh(geo || new THREE.PlaneGeometry(w, h), m); mesh.userData.u = u; mesh.renderOrder = 8;
  return mesh;
}

// Rising flame on a card that turns to the camera.
export function flame(w = 1, h = 1.4, k = 2.5) {
  const g = new THREE.PlaneGeometry(w, h); g.translate(0, h / 2, 0);
  const f = card(w, h, `vec2 p = vec2(vUv.x - .5, vUv.y);
    float n = fb(vec2(p.x * 4., p.y * 3. - sTime * 2.6 + uA.y)), n2 = fb(vec2(p.x * 8. + 3., p.y * 6. - sTime * 4.));
    float shape = (1. - p.y) * .42 - abs(p.x + (n - .5) * .35 * p.y);
    float v = clamp(shape * 4. + (n - .5) * 1.4 + (n2 - .5) * .6 - p.y * .5, 0., 1.) * smoothstep(0., .12, p.y);
    vec3 c = mix(vec3(.8, .12, .02), vec3(1., .55, .12), smoothstep(.1, .5, v)); c = mix(c, vec3(1., .9, .6), smoothstep(.6, 1., v));
    o = vec4(c * v * uA.x, 1.);`, { geo: g, a: [k, w * 3.1, 0, 0] });
  f.onBeforeRender = (r, s, cam) => { const e = cam.matrixWorld.elements, p = f.matrixWorld.elements; f.rotation.y = Math.atan2(e[12] - p[12], e[14] - p[14]) - (f.parent?.rotation.y || 0); f.updateMatrixWorld(); };
  return f;
}

// Shimmering column for transporters.
export function shimmer(r, h, color = 0x60b0ff) {
  const g = new THREE.CylinderGeometry(r, r, h, 32, 1, true); g.translate(0, h / 2, 0);
  return card(1, 1, `float f = abs(dot(normalize(vN), normalize(vV)));
    float s = fb(vec2(vUv.x * 30., vUv.y * 3. - sTime * 2.)); float sp = step(.93, h21(floor(vec2(vUv.x * 90., vUv.y * 60. - sTime * 20.))));
    float v = smoothstep(0., .1, vUv.y) * smoothstep(1., .7, vUv.y);
    o = vec4(uC * (s * .8 + sp * 2. + (1. - f) * .6) * v * uA.x, 1.);`, { geo: g, color });
}

// Clear glass with a faint sheen.
export function pane(w, h, color = 0x8090a0, opacity = 0.12) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.05, metalness: 0.9, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); mesh.renderOrder = 5; return mesh;
}

export const free = o => ({ dispose() { o.geometry?.dispose(); o.material?.dispose(); } });
