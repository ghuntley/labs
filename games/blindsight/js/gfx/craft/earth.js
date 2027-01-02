// Earth seen from the pod: ray-traced globe with cloud shadows, sea glint, city lights and a scattering atmosphere.
import * as THREE from '../three.js';
import { tex } from '../assets.js';
import { COMMON } from '../glsl.js';
import { hub } from '../core/hub.js';
import { CT } from './tuning.js';

let maps = null;
export async function loadEarth() {
  maps = await Promise.all([tex('craft/earth.webp', { clampV: true }), tex('craft/earth2.webp', { srgb: false, clampV: true })]);
  return maps;
}

const FRAG = COMMON + /* glsl */`
uniform sampler2D tMap, tAux; uniform vec3 uC, uSun; uniform float uR, uSpin, uGain; uniform mat3 uRot;
varying vec3 vW;
const float TOP = 1.045;
vec2 sph(vec3 o, vec3 d, float r){ float b = dot(o,d), c = dot(o,o)-r*r, h = b*b-c; if (h < 0.) return vec2(1.,-1.); h = sqrt(h); return vec2(-b-h, -b+h); }
vec2 ll(vec3 n){ n = uRot*n; return vec2(atan(n.z,n.x+1e-7)/6.2832+uSpin, asin(clamp(n.y,-1.,1.))/3.14159+.5); }
const vec3 RAY = vec3(5.8, 13.5, 33.1)*2.2; // per radius
float dens(vec3 p){ return exp(-max(length(p)-1., 0.)/0.009); }
float depthTo(vec3 p, vec3 d){ vec2 h = sph(p, d, TOP); float L = max(h.y, 0.), s = 0.; for (int i = 0; i < 4; i++) s += dens(p+d*L*(float(i)+.5)/4.); return s*L/4.; }
void main(){
  vec3 o = (cameraPosition-uC)/uR, d = normalize(vW-cameraPosition);
  vec2 A = sph(o, d, TOP); if (A.y < 0.) discard;
  vec2 G = sph(o, d, 1.);
  bool ground = G.y > 0.;
  float t0 = max(A.x, 0.), t1 = ground ? G.x : A.y;
  vec3 sun = vec3(1.,.97,.93)*2.2;
  vec3 col = vec3(0.); float alpha = 0.;
  if (ground) {
    vec3 n = normalize(o+d*G.x); vec2 uv = ll(n);
    float mu = sat(dot(n,-d)), nl = dot(n,uSun);
    float lod = clamp(log2(max(length(fwidth(n))*1024./6.2832, 1e-3)), 0., 6.);
    vec3 alb = textureLod(tMap, uv, lod).rgb; vec3 aux = textureLod(tAux, uv, lod).rgb;
    vec2 drift = vec2(uSpin*.6, 0.);
    float cl = textureLod(tAux, uv+drift, lod).r;
    vec3 ns = uRot*uSun, nn = uRot*n; vec3 e = normalize(vec3(-nn.z,0.,nn.x)+1e-5), no = cross(e,nn);
    float sh = textureLod(tAux, uv+drift+vec2(dot(ns,e)*.5, dot(ns,no))*.006, lod+1.).r;
    float sea = aux.b;
    alb = mix(alb*1.3, vec3(.01,.035,.11), sea);
    vec3 tr = exp(-RAY*depthTo(n*1.0005, uSun));
    float lit = sat(nl*1.05+.02);
    vec3 g = alb*lit*tr*sun*(1.-sh*.6) + alb*vec3(.05,.09,.16)*sat(nl+.3);
    vec3 hv = normalize(uSun-d);
    g += tr*sun*sea*(1.-cl)*(pow(sat(dot(n,hv)), 180.)*1.2 + pow(sat(dot(n,hv)), 18.)*.06);
    vec3 cc = vec3(.9)*sat(nl*1.1+.06)*mix(tr, vec3(1.), .4)*sun;
    col = mix(g, cc, sat(cl*.95));
    float night = 1.-smoothstep(-.18,.05,nl);
    col += vec3(1.,.62,.3)*aux.g*aux.g*night*(1.-cl*.8)*.5;
    alpha = 1.;
  }
  // single scattering through the shell
  const int N = STEPS;
  float ds = (t1-t0)/float(N), od = 0.; vec3 acc = vec3(0.), mie = vec3(0.);
  for (int i = 0; i < N; i++) {
    vec3 p = o+d*(t0+ds*(float(i)+.5)); float k = dens(p)*ds; od += k;
    if (sph(p, uSun, .995).y > 0. && dot(p,uSun) < 0.) continue;
    vec3 tr = exp(-RAY*(od+depthTo(p,uSun)));
    acc += tr*k; mie += tr*k*k/max(ds,1e-6);
  }
  float cs = dot(d,uSun), ph = .0597*(1.+cs*cs), g = .76, pm = .0796*(1.-g*g)/pow(max(1.+g*g-2.*g*cs, 1e-3), 1.5);
  vec3 ins = (acc*RAY*ph*1.1 + mie*40.*pm*.15)*sun;
  col = col*exp(-RAY*od*.6) + ins;
  col *= uGain;
  col = clamp(col, 0., 60.);
  gl_FragColor = vec4(col, alpha);
}`;

export async function buildEarth(S, e, { own, root }) {
  await loadEarth(); if (S.root !== root) return null;
  const g = new THREE.Group(); g.position.set(e.x, e.y, e.z); root.add(g);
  const rot = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.35, 0, 0.3)));
  // light it from the side so that the terminator and a little of the night show
  const toEye = new THREE.Vector3(-e.x, -e.y, -e.z).normalize(), side = new THREE.Vector3().crossVectors(toEye, new THREE.Vector3(0, 1, 0)).normalize();
  const sun = toEye.clone().multiplyScalar(0.35).addScaledVector(side, 0.9).add(new THREE.Vector3(0, 0.35, 0)).normalize();
  const u = { tMap: { value: maps[0] }, tAux: { value: maps[1] }, uC: { value: g.position }, uSun: { value: sun }, uR: { value: e.r }, uSpin: { value: 0.1 }, uGain: { value: CT.earthGain }, uRot: { value: rot } };
  const m = own(new THREE.SphereGeometry(e.r * 1.08, 32, 16), new THREE.ShaderMaterial({
    uniforms: u, defines: { STEPS: hub.level < 2 ? 6 : 10 }, fragmentShader: FRAG, side: THREE.BackSide, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
  }), g);
  m.renderOrder = -1;
  S.tick.push(dt => { u.uSpin.value += dt * 0.002; });
  return g;
}
