// Sky, haze and light in the air.
import { THREE } from './scene.js';

const V3 = a => (a.isColor ? new THREE.Vector3(a.r, a.g, a.b) : Array.isArray(a) ? new THREE.Vector3(a[0], a[1], a[2]) : (c => new THREE.Vector3(c.r, c.g, c.b))(new THREE.Color(a)));
const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide };
const WORLD = 'varying vec3 vW; varying vec2 vU; void main(){ vU = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';

// An overcast night sky wheeling slowly over the city, lit from beneath by it.
// o.toward: bearing [x, z] of a brighter reach of sky behind the subject; o.eye: how far off the eye of the swirl lies.
export function nightSky(S, o = {}) {
  const m = S.shader('varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }', `
    uniform sampler2D tN; uniform float uT, uK, uSwirl, uSpin, uCover, uEyeK; uniform vec3 uTop, uHor, uGlow, uCloud, uBack, uDir, uEye; varying vec3 vD;
    float fbm(vec2 p){
      float n = texture2D(tN, p).a * 0.62 + texture2D(tN, p * 2.3 + 0.31).g * 0.26 + texture2D(tN, p * 2.9 - 0.17).b * 0.12;
      ${S.lo ? '' : 'n += (texture2D(tN, p * 7.3 + 0.6).b - 0.5) * 0.07;'}
      return n; }
    void main(){
      vec3 d = normalize(vD); float h = max(d.y, 0.0);
      vec3 c = mix(uHor, uTop, pow(h, 0.45));
      float back = max(dot(normalize(d.xz + 1e-5), uDir.xz), 0.0); back *= back; back *= back;
      c += uGlow * exp(-h * 7.0) + uBack * back * exp(-h * 4.0);
      vec2 p = d.xz / (h + 0.22) - uDir.xz * uDir.y;
      float r = length(p), a = uSpin + uSwirl / (r + 0.8);
      vec2 q = mat2(cos(a), sin(a), -sin(a), sin(a)) * p * 0.1;
      vec2 w = uT * vec2(0.0015, 0.0006);
      float n = fbm(q + w);
      float n2 = fbm(q * 0.95 + w);
      float rim = clamp((n - n2) * 6.0 + 0.5, 0.0, 1.0);
      float lo = 0.62 - uCover * 0.32;
      float cover = smoothstep(lo - 0.05, lo + 0.3, n);
      float thick = smoothstep(lo, lo + 0.4, n);
      float under = exp(-h * 2.4);
      float eye = exp(-r * 0.9) * uEyeK;
      vec3 light = uGlow * (0.25 + 1.2 * under) + uBack * back * (0.3 + 1.4 * under) + uEye * eye;
      vec3 cl = uCloud * (0.3 + 0.9 * rim) * (0.35 + 0.8 * under) + light * (1.15 - thick * 0.75) * (0.45 + rim * 0.9);
      c += uEye * eye * 0.5;
      c = mix(c, cl, cover * smoothstep(0.0, 0.12, d.y));
      c = mix(c, uHor + uGlow * 0.7 + uBack * back * 0.6, 1.0 - smoothstep(-0.06, 0.04, d.y));
      gl_FragColor = vec4(c * uK, 1.0);
    }`, { tN: S.noise(), uK: o.k ?? 1, uSwirl: o.swirl ?? 2.2, uSpin: o.phase ?? 0, uCover: o.cover ?? 0.6, uEyeK: o.eyeK ?? 1, uTop: V3(o.top || [0.003, 0.005, 0.007]), uHor: V3(o.hor || [0.016, 0.024, 0.024]),
    uGlow: V3(o.glow || [0.03, 0.024, 0.012]), uCloud: V3(o.cloud || [0.02, 0.028, 0.03]), uBack: V3(o.back || [0.03, 0.04, 0.04]), uEye: V3(o.eyeColor || [0, 0, 0]),
    uDir: (() => { const [x, z] = o.toward || [0, -1], l = Math.hypot(x, z); return new THREE.Vector3(x / l, o.eye ?? 3, z / l); })() },
  { side: THREE.BackSide, depthWrite: false });
  const me = S.mesh(new THREE.SphereGeometry(10, 32, 16), m); me.frustumCulled = false; me.renderOrder = 1001; me.userData.noBake = true; me.userData.gfx = false;
  const spin = (o.spin ?? 0.006) * (0.3 + 0.7 * S.motion);
  S.on(dt => { m.uniforms.uSpin.value += dt * spin; });
  return m.uniforms;
}

// Drifting sheets of mist lying level. Lit from within by up to four pools: [[x, z, radius, [r,g,b]]].
export function mist(S, o = {}) {
  if (S.bare) return null;
  const pools = (o.pools || []).slice(0, 4), P = [0, 1, 2, 3].map(i => new THREE.Vector4(pools[i]?.[0] || 0, pools[i]?.[1] || 0, pools[i]?.[2] || 1, 0)), C = [0, 1, 2, 3].map(i => V3(pools[i]?.[3] || [0, 0, 0]));
  const m = S.shader(WORLD, `uniform sampler2D tN; uniform float uT, uK, uS, uR; uniform vec3 uC; uniform vec2 uO; uniform vec4 uP[4]; uniform vec3 uPC[4]; varying vec3 vW; varying vec2 vU;
    void main(){
      vec2 p = vW.xz * uS + vW.y * 0.071;
      float n = texture2D(tN, p + uT * vec2(0.004, 0.0015)).r * 0.65 + texture2D(tN, p * 2.3 - uT * vec2(0.003, 0.005)).g * 0.4;
      vec3 v = vW - cameraPosition; float d = length(v);
      float edge = 1.0 - smoothstep(0.55, 1.0, length(vW.xz - uO) / uR);
      float a = uK * smoothstep(0.25, 0.85, n) * edge * smoothstep(0.0, ${(o.graze ?? 0.1).toFixed(3)}, abs(v.y) / d) * smoothstep(${(o.near ?? 4).toFixed(1)}, ${((o.near ?? 4) * 4).toFixed(1)}, d);
      vec3 c = uC; for (int i = 0; i < ${pools.length}; i++) { vec2 e = (vW.xz - uP[i].xy) / uP[i].z; c += uPC[i] * exp(-dot(e, e)); }
      gl_FragColor = vec4(c, a);
    }`, { tN: S.noise(), uK: o.k ?? 0.4, uS: o.scale ?? 0.006, uR: o.r ?? 500, uC: V3(o.color || [0.03, 0.04, 0.04]), uO: new THREE.Vector2(...(o.at || [0, 0])), uP: { value: P }, uPC: { value: C } },
  { transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const [x, z] = o.at || [0, 0], r = o.r ?? 500;
  for (const y of (o.y || [10]).slice(0, S.lo ? 1 : 9)) { const me = S.mesh(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), m, [x, y, z]); me.userData.noBake = true; me.renderOrder = 4; }
  return m.uniforms;
}

// A column of light in haze, standing on the origin of its mesh. Fades toward the top.
export function column(S, at, r0, r1, h, color, k = 0.3, o = {}) {
  const m = S.shader('varying vec2 vU; varying float vF; void main(){ vU = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vF = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }',
    `uniform vec3 uC; uniform float uK, uT; uniform sampler2D tN; varying vec2 vU; varying float vF;
    void main(){ float n = texture2D(tN, vec2(vU.x * 2.0 + uT * 0.01, vU.y * 0.6 - uT * ${(o.speed ?? 0.05).toFixed(3)})).r;
      float a = pow(vF, ${(o.edge ?? 2.5).toFixed(2)}) * smoothstep(0.0, ${(o.in ?? 0.08).toFixed(3)}, vU.y) * pow(1.0 - vU.y, ${(o.fall ?? 1.5).toFixed(2)});
      gl_FragColor = vec4(uC * uK * a * (0.45 + n * 1.1), 1.0); }`, { uC: V3(color), uK: k, tN: S.noise() }, ADD);
  const me = S.mesh(new THREE.CylinderGeometry(r1, r0, h, 20, 1, true).translate(0, h / 2, 0), m, at, o.parent);
  me.userData.noBake = true; me.renderOrder = 5; me.k = m.uniforms.uK;
  return me;
}

// Upright veils of drifting haze, many in one draw. list: [[x, y, z, w, h, yaw, [r,g,b], k]]
export function veils(S, list, o = {}) {
  if (S.bare || !list.length) return null;
  const P = [], U = [], C = [], I = [];
  list.forEach(([x, y, z, w, h, yaw, c, k], i) => {
    const cx = Math.cos(yaw) * w / 2, cz = -Math.sin(yaw) * w / 2;
    for (const [a, b] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { P.push(x + cx * a, y + h * b, z + cz * a); U.push(a * 0.5 + 0.5, b); C.push(c[0], c[1], c[2], k); }
    I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aC', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I);
  const m = S.shader('attribute vec4 aC; varying vec3 vW; varying vec2 vU; varying vec4 vC; void main(){ vU = uv; vC = aC; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    `uniform sampler2D tN; uniform float uT, uK, uS; varying vec3 vW; varying vec2 vU; varying vec4 vC;
    void main(){ vec2 p = vec2(vW.x + vW.z, vW.y * 1.6) * uS; float n = texture2D(tN, p + uT * vec2(0.006, -0.004)).r * 0.7 + texture2D(tN, p * 2.5 - uT * 0.008).g * 0.4;
      float e = sin(vU.x * 3.14159); e *= e; float f = smoothstep(0.0, 0.15, vU.y) * (1.0 - vU.y) * (1.0 - vU.y);
      float d = length(vW - cameraPosition);
      gl_FragColor = vec4(vC.rgb * vC.a * uK * e * f * (0.3 + n * 1.3) * smoothstep(${(o.near ?? 5).toFixed(1)}, ${((o.near ?? 5) * 5).toFixed(1)}, d), 1.0); }`,
    { tN: S.noise(), uK: o.k ?? 1, uS: o.scale ?? 0.01 }, ADD);
  const me = S.mesh(g, m, null, o.parent); me.userData.noBake = true; me.renderOrder = 4; me.frustumCulled = false;
  return m.uniforms.uK;
}
