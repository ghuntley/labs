// Shader pieces shared by every lit surface: silhouette parallax occlusion mapping,
// wear and weathering, contact shade, and light that answers to relief.
import * as THREE from './three.js';

// Budget of the current tier, set by the renderer.
export const BUDGET = { pom: [6, 16], shadow: 6, reach: 18, rich: 1 };
export function setBudget(q) { Object.assign(BUDGET, { pom: q.pom || [0, 0], shadow: q.pomShadow || 0, reach: q.pomReach || 0, rich: q.rich || 0 }); }

export const G = {
  uWear: { value: null }, uWear2: { value: null }, uGrain: { value: null },
  uContact: { value: null }, uContactB: { value: new THREE.Vector4(0, 0, 1, 1) }, uContactK: { value: 0 },
  // grime, edge wear, outdoors, dust
  uAge: { value: new THREE.Vector4(0.5, 0.6, 0, 0.3) },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Vector3() },
  uPomOn: { value: 1 }, uBounce: { value: new THREE.Vector3() }, uEdgeRim: { value: new THREE.Vector4() },
};

export const COMMON = `
uniform sampler2D uWear, uWear2, uGrain, uContact; uniform vec4 uContactB, uAge, uEdgeRim; uniform float uContactK, uPomOn;
uniform vec3 uSunDir, uSunCol, uBounce;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(0.06711056,0.00583715)))); }
// Planar coordinates in metres on whichever axis the surface faces.
vec2 planar(vec3 p, vec3 n){ vec3 a = abs(n); return a.y > 0.7 ? p.xz : vec2(a.x > a.z ? p.z : p.x, -p.y); }
// Shade gathered where things meet the floor.
float contact(vec3 p, vec3 n){
  if (uContactK <= 0.0 || p.y > 1.4 || p.y < -0.2) return 1.0;
  vec2 uv = (p.xz + n.xz*0.12 - uContactB.xy)*uContactB.zw;
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 1.0;
  vec2 c = textureLod(uContact, uv, 0.0).rg;
  float up = smoothstep(0.5, 0.9, n.y)*(1.0-smoothstep(0.05, 0.25, p.y));
  float fl = (c.x*0.6 + c.y*0.4)*up;
  float side = (1.0-smoothstep(0.0, 0.5, p.y))*0.35*(1.0-abs(n.y));
  return 1.0 - clamp(max(fl, side), 0.0, 0.8)*uContactK;
}
// Baked light, reshaped by the relief it falls across.
float keyed(vec3 n, vec3 n0, vec3 k, float kl){
  float a = dot(n, k), b = dot(n0, k);
  return mix(1.0, clamp((a*0.8+0.35)/max(b*0.8+0.35, 0.2), 0.35, 1.8), kl);
}`;

// Scale the sun's direct light by the relief's own shadow, and lamps' light a little.
export function shadowLights(chunk) {
  return chunk.replace('RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );', 'directLight.color *= mix(1.0, selfSh, 0.6);\nRE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );')
    .replace(/(getDirectionalLightInfo\( directLight[^;]*;|getDirectionalLightInfo\( directionalLight, directLight \);)/, '$1 directLight.color *= selfSh;');
}

// ---------------------------------------------------------------- parallax
export const POM_PARS = () => `
uniform sampler2D uHeight; uniform vec4 uRelief; uniform vec4 uSeam; // uRelief: depth m, metres per tile, texels, bevel
vec2 gUv; vec2 gScale; float gLod; float gD; float gBev; vec4 gEdge; vec2 gK; float gDisc;

float seamAt(vec2 m){
  if (uSeam.x <= 0.0) return 0.0;
  vec2 f = abs(fract(m/uSeam.xy + 0.5) - 0.5)*uSeam.xy;
  return 1.0 - smoothstep(uSeam.z*0.4, uSeam.z, min(f.x, f.y));
}
vec3 gO, gT, gB, gN;
// Distance left to the nearest outer edge after moving s metres.
float edgeLeft(vec2 s){
  if (gDisc > 0.0) return gDisc - length(gEdge.xy + s);
  vec4 e = gEdge + vec4(s.x, -s.x, s.y, -s.y);
  return min(min(e.x, e.y), min(e.z, e.w));
}
float reliefAt(vec2 s){
  float h = 1.0 - textureLod(uHeight, gUv + s*gScale, gLod).r;
  return max(h, seamAt(gUv/gScale + s))*gD;
}
// Relief agreed on by both faces that meet at a corner, read from the position in the world.
float cornerAt(vec3 w){ return (0.15 + 0.6*smoothstep(0.25, 0.75, textureLod(uNoise, vec2(w.x + w.z*0.7, w.y + w.z*0.4)*1.9, 0.0).g))*gD; }
// How far the point (s, d) lies inside the solid; negative outside.
float solidAt(vec2 s, float d){
  float dc = d - 0.5*dot(gK*s, s);
  float top = reliefAt(s);
  float e = edgeLeft(s);
  float band = gD*2.5 + gBev;
  if (e < band) {
    float c = cornerAt(gO + gT*s.x + gB*s.y - gN*d);
    float a = d - mix(c, top, smoothstep(gD, band, e)), b = e - c;
    // rounded intersection of the two carved faces
    float r = gBev + 1e-5; vec2 q = max(vec2(r - a, r - b), 0.0);
    return min(min(a, b), r - length(q));
  }
  return dc - top;
}
// March the view ray. Returns (s, d, hit).
vec4 march(vec3 r, float steps, float jit){
  float K = dot(gK*r.xy, r.xy);
  float qmax = gD/r.z; bool escapes = false;
  if (K > 1e-3) {
    float disc = r.z*r.z - 2.0*K*gD;
    if (disc < 0.0) { qmax = 2.0*r.z/K; escapes = true; } else qmax = (r.z - sqrt(disc))/K;
  }
  qmax *= 1.001;
  float dq = qmax/steps, q0 = 0.0, f0 = solidAt(vec2(0.0), 0.0), q1 = 0.0, f1 = f0;
  if (f0 >= 0.0) return vec4(0.0, 0.0, 0.0, 1.0);
  bool hit = false;
  for (int i = 1; i <= ${BUDGET.pom[1]}; i++) {
    if (float(i) > steps) break;
    q1 = min(qmax, (float(i) - jit*0.7)*dq + (float(i) == steps ? dq : 0.0));
    f1 = solidAt(r.xy*q1, r.z*q1);
    if (f1 >= 0.0) { hit = true; break; }
    if (edgeLeft(r.xy*q1) < -1e-4) return vec4(0.0);
    q0 = q1; f0 = f1;
  }
  if (!hit) {
    if (escapes) return vec4(0.0);
    vec2 s = r.xy*qmax; if (edgeLeft(s) < gD) { if (edgeLeft(s) < edgeLeft(vec2(0.0)) || solidAt(s, r.z*qmax) < 0.0 && edgeLeft(s) < gD*0.5) return vec4(0.0); }
    return vec4(s, r.z*qmax, 1.0);
  }
  ${BUDGET.rich ? `for (int i = 0; i < ${BUDGET.rich > 1 ? 5 : 3}; i++) { float qm = 0.5*(q0+q1); float fm = solidAt(r.xy*qm, r.z*qm); if (fm >= 0.0) { q1 = qm; f1 = fm; } else { q0 = qm; f0 = fm; } }` : ''}
  float t = clamp(-f0/max(f1-f0, 1e-6), 0.0, 1.0);
  float q = mix(q0, q1, t);
  return vec4(r.xy*q, r.z*q, 1.0);
}
// Soft shadow the relief casts on itself.
float selfShadow(vec2 s, float d, vec3 L, float jit){
  ${BUDGET.shadow ? `
  if (L.z <= 0.02 || d < gD*0.05) return 1.0;
  vec2 sl = L.xy/max(L.z, 0.15); float occ = 0.0;
  for (int i = 1; i <= ${BUDGET.shadow}; i++) {
    float f = (float(i) - 0.5*jit)/${BUDGET.shadow}.0; float up = d*f;
    float top = reliefAt(s + sl*up);
    occ = max(occ, ((d - up) - top)/gD*(1.0 - f*0.6));
  }
  return 1.0 - clamp(occ*4.0, 0.0, 1.0);` : 'return 1.0;'}
}`;
