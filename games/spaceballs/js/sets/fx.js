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

// Golden threads winding around someone in a transporter.
export function threads(r, h, color = 0xffb040) {
  const g = new THREE.CylinderGeometry(r, r, h, 32, 1, true); g.translate(0, h / 2, 0);
  return card(1, 1, `float f = abs(dot(normalize(vN), normalize(vV)));
    float ang = vUv.x * 6.2832; vec2 q = vec2(cos(ang), sin(ang));
    float n1 = vn(vec2(q.x * 2. + sTime * 2.5, vUv.y * 60. + q.y * 2.)), n2 = vn(vec2(q.y * 3. - sTime * 3., vUv.y * 90. + q.x * 3.));
    float th = smoothstep(.62, .9, n1) + smoothstep(.68, .92, n2) * .8;
    float spk = smoothstep(.8, 1., vn(vec2(q.x * 14. + q.y * 9., vUv.y * 50. - sTime * 6.)));
    float v = smoothstep(0., .08, vUv.y) * smoothstep(.95, .6, vUv.y);
    o = vec4(uC * (th * 1.3 + spk * 1.2 + .06 + (1. - f) * .12) * v * uA.x, 1.);`, { geo: g, color });
}

// Drifting motes, petals or confetti inside a box. u.uA.x fades them.
export function drift(n, box, { color = 0xffe8f0, size = 0.05, fall = 0.6, sway = 0.5, add = false, colors } = {}) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const A = new Float32Array(n * 4), C = new Float32Array(n * 3); let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const cs = (colors || [color]).map(c => new THREE.Color(c));
  for (let i = 0; i < n; i++) { A.set([r(), r(), r(), r()], i * 4); const c = cs[i % cs.length]; C.set([c.r, c.g, c.b], i * 3); }
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('iC', new THREE.InstancedBufferAttribute(C, 3)); g.instanceCount = n;
  const u = { sTime: SU.sTime, uA: { value: new THREE.Vector4(1, size, fall, sway) }, uLo: { value: new THREE.Vector3(box[0], box[1], box[2]) }, uSz: { value: new THREE.Vector3(box[3] - box[0], box[4] - box[1], box[5] - box[2]) } };
  const m = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: `attribute vec4 iA; attribute vec3 iC; uniform float sTime; uniform vec4 uA; uniform vec3 uLo, uSz; varying vec2 vQ; varying vec3 vC; varying float vF;
      void main(){ float t = sTime * (.6 + iA.w * .8); vec3 p = iA.xyz;
        p.y = fract(p.y - t * uA.z / uSz.y);
        vec3 w = uLo + p * uSz; w.x += sin(t + iA.w * 40.) * uA.w; w.z += cos(t * .8 + iA.x * 40.) * uA.w;
        vec4 mv = modelViewMatrix * vec4(w, 1.); float a = t * 3. + iA.w * 20.;
        vec2 q = position.xy * vec2(1., .4 + .6 * abs(sin(a))); q = mat2(cos(a * .3), sin(a * .3), -sin(a * .3), cos(a * .3)) * q;
        mv.xy += q * uA.y * (.6 + iA.w * .8); vQ = position.xy; vC = iC; vF = smoothstep(0., .1, p.y) * smoothstep(1., .85, p.y) * uA.x * smoothstep(.3, 1.5, -mv.z);
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec2 vQ; varying vec3 vC; varying float vF; void main(){ float d = length(vQ); if (d > 1.) discard; gl_FragColor = ${add ? 'vec4(vC * (1. - d) * vF, 1.)' : 'vec4(vC, smoothstep(1., .6, d) * vF)'}; }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 9; mesh.userData.u = u; return mesh;
}
