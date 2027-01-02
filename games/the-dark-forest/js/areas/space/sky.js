// Deep space: the glow of the Milky Way and its brighter stars as crisp points, from NASA's Deep Star Maps.
import * as THREE from '../../gfx/three.js';
import { tex, pack } from '../../gfx/assets.js';

let MAP = null, CAT = null;
export async function loadSky() {
  if (MAP) return;
  const [t, pk] = await Promise.all([tex('space/galaxy.webp', { clampV: true }), pack('space/stars.bin')]);
  const n = pk.n, P = new Float32Array(n * 3), C = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) { P[i * 3 + k] = pk.v.d[i * 3 + k]; C[i * 4 + k] = pk.v.c[i * 4 + k] / 255; }
    C[i * 4 + 3] = (pk.v.m[i] / 255) ** 2 * 4;
  }
  CAT = { P, C, n }; MAP = t;
}
export const galaxy = () => MAP;

// world -> map, the same turn the shared sky gives its star map
export function skyTurn(seed, o = new THREE.Matrix3()) {
  const c = Math.cos(seed * 6.283), s = Math.sin(seed * 6.283);
  return o.set(c, 0, -s, 0.6, 0.8, 0, s, 0, c);
}

export function makeSky(v, env) {
  const R = v.R, q = R.q, M = skyTurn(env.seed ?? 0), inv = M.clone().invert();
  const g = new THREE.Group(); v.root.add(g);
  const gain = (env.galaxy ?? 0.5);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth,
    uniforms: { tMap: { value: MAP }, uM: { value: M }, uG: { value: gain }, uSun: { value: R.sky.u.uSunDir.value }, uSunC: { value: R.sky.u.uSunCol.value }, uDisc: { value: env.noDisc ? 0 : 1 }, uTint: { value: new THREE.Color(...(env.galaxyT || [1, 1, 1])) } },
    vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }',
    fragmentShader: `uniform sampler2D tMap; uniform mat3 uM; uniform float uG,uDisc; uniform vec3 uSun,uSunC,uTint; varying vec3 vD;
      void main(){ vec3 d=normalize(vD), m=normalize(uM*d);
        vec2 uv=vec2(atan(m.z,m.x)/6.2832+.5,.5+asin(clamp(m.y,-1.,1.))/3.14159);
        vec2 dx=dFdx(uv), dy=dFdy(uv); dx.x-=floor(dx.x+.5); dy.x-=floor(dy.x+.5);
        vec3 c=textureGrad(tMap,uv,dx,dy).rgb; c=c*c*1.6+c*.25; c*=uG*uTint;
        float sd=max(dot(d,uSun),0.);
        c+=uSunC*(smoothstep(.99985,.99993,sd)*40.+pow(sd,3000.)*4.+pow(sd,300.)*.5+pow(sd,24.)*.05)*uDisc;
        gl_FragColor=vec4(c,1.); }`,
  }));
  dome.frustumCulled = false; dome.renderOrder = 1001; dome.userData.own = dome.userData.ownMat = true; g.add(dome);
  const n = Math.min(CAT.n, Math.round(24000 * Math.min(1, q.density))), geo = new THREE.BufferGeometry(), P = new Float32Array(n * 3), p = new THREE.Vector3();
  for (let i = 0; i < n; i++) p.fromArray(CAT.P, i * 3).applyMatrix3(inv).normalize().toArray(P, i * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('c', new THREE.BufferAttribute(CAT.C.subarray(0, n * 4), 4));
  const stars = new THREE.Points(geo, new THREE.ShaderMaterial({
    transparent: false, depthWrite: false, depthFunc: THREE.LessEqualDepth, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    uniforms: { uG: { value: env.starK ?? 1 }, uPx: { value: 1 }, tCube: { value: null } }, // tCube keeps the points out of mirror captures
    vertexShader: `attribute vec4 c; uniform float uG,uPx; varying vec3 vC; varying float vS;
      void main(){ float b=pow(c.a,0.8)*uG*2.2; float s=clamp(2.+sqrt(b)*2.5,2.,9.);
        vS=s; vC=mix(vec3(1.),c.rgb,.6)*b; gl_PointSize=s*uPx;
        vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }`,
    fragmentShader: `varying vec3 vC; varying float vS; void main(){ vec2 q=(gl_PointCoord-.5)*vS; float r=dot(q,q);
      gl_FragColor=vec4(vC*(exp(-r*1.6)+.04*exp(-r*.25)),1.); }`,
  }));
  stars.frustumCulled = false; stars.renderOrder = 1002; stars.userData.own = stars.userData.ownMat = true; g.add(stars);
  stars.onBeforeRender = (r, s, cam) => { stars.material.uniforms.uPx.value = Math.max(0.75, (R.h || 720) / 900); };
  return g;
}
