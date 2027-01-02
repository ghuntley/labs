// A stairwell down: a spiral stair sinking into light, traced inside a flat disc so it can open in any floor.
import * as THREE from './three.js';
import { shared } from './model.js';
import { makeProp, propMaterial, noiseMap, pbr } from './props.js';
import { lightKey, LQ } from './light.js';
import { tex, loadSurf } from './surface.js';
import { keepAlpha } from './atmos.js';

export const WELL_R = 2.2;
let geo = null, mat = null, glowGeo = null, glowMat = null, rim = null, rimKey = 0;
const flat = (r, g, b) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t; };
const U = { uTime: shared.uTime, tNoise: { value: null }, tA: { value: flat(120, 105, 90) }, tN: { value: flat(128, 128, 210) }, tH: { value: flat(200, 200, 200) } };

const PARS = `uniform float uTime; uniform sampler2D tNoise, tA, tN, tH; varying vec3 vP, vEye;
const float R = ${WELL_R.toFixed(2)}, RI = 0.5, N = 16.0, RISE = 0.3;
const vec3 WARM = vec3(1.0, 0.72, 0.38);
vec3 wN, wP, wGlow; float wRough, wAO, wUp, wOpen;
// depth of the tread under a point, for the turn nearest below y
float tread(vec2 p, float y, out float id){
  float a = fract(atan(p.x, p.y) / 6.28318 + 0.3); float k = floor(a * N);
  float turn = N * RISE; float d = k * RISE + 0.05;
  d += ceil((y - d) / turn) * turn; id = k; return d;
}
bool solidAt(vec3 p){ float r = length(p.xz), y = -p.y, id; float tr = tread(p.xz, max(y - 0.75, 0.0), id); return (r < RI && y > 0.6) || (r >= RI && y > tr && y < tr + 0.7); }`;

const trace = steps => `{
  vec3 ro = vP, rd = normalize(vP - vEye); rd.y = min(rd.y, -0.02);
  vec2 o = ro.xz, d = rd.xz; float A = dot(d, d) + 1e-6, B = dot(o, d);
  float tw = (-B + sqrt(max(B * B - A * (dot(o, o) - R * R), 0.0))) / A;
  float t = 0.0, id = 0.0, kind = 0.0, prev = 0.0;
  for (int i = 0; i < ${steps}; i++) {
    t = min(tw, t + ${(0.08 * 56 / steps).toFixed(3)} + t * ${(0.045 * 56 / steps).toFixed(4)});
    vec3 p = ro + rd * t; float r = length(p.xz), y = -p.y;
    float tr = tread(p.xz, max(y - 0.75, 0.0), id);
    if (r < RI && y > 0.6) { kind = 2.0; break; }
    if (r >= RI && y > tr && y < tr + 0.7) { kind = 1.0; break; }
    if (t >= tw) { kind = 3.0; break; }
    prev = t;
  }
  if (kind == 1.0 || kind == 2.0) for (int i = 0; i < 6; i++) { float m = (prev + t) * 0.5; if (solidAt(ro + rd * m)) t = m; else prev = m; }
  vec3 p = ro + rd * t; float y = -p.y, r = length(p.xz), ang = atan(p.x, p.z);
  vec3 rad = vec3(p.x, 0.0, p.z) / max(r, 1e-3), tan_ = vec3(rad.z, 0.0, -rad.x);
  wUp = 0.02 + pow(clamp(y / 8.0, 0.0, 1.0), 1.8) * 2.2;
  vec3 T = vec3(1.0, 0.0, 0.0), Bt = vec3(0.0, 0.0, 1.0); vec2 uv = p.xz; float lod = log2(max(length(vP - vEye) + t, 1.0) * 0.35);
  wN = vec3(0.0, 1.0, 0.0); wAO = 1.0; wOpen = 0.0; float facing = 0.3;
  if (kind == 1.0) {
    float tr = tread(p.xz, max(y - 0.75, 0.0), id), edge = fract(fract(ang / 6.28318 + 0.3) * N);
    float top = step(y - tr, 0.03);
    if (top > 0.5) { uv = p.xz * 0.12 + id * 0.37; wAO = 0.25 + 0.75 * smoothstep(0.0, 0.8, edge); wAO *= 0.5 + 0.5 * (1.0 - smoothstep(R - 0.5, R, r)); facing = 0.5 + 0.6 * edge; }
    else { wN = edge < 0.5 ? -tan_ : tan_; T = rad; Bt = vec3(0.0, -1.0, 0.0); uv = vec2(r, y) * 0.12 + id * 0.37; facing = 2.6; wAO = 0.5 + 0.5 * (1.0 - smoothstep(tr, tr + 0.6, y)); }
    // the nosing of each step is worn round
    float nose = (1.0 - smoothstep(0.0, 0.08, edge)) * top; wN = normalize(wN - tan_ * nose * 0.8);
  } else if (kind == 2.0) {
    wN = rad; T = tan_; Bt = vec3(0.0, -1.0, 0.0); uv = vec2(ang / 6.28318, y * 0.3); facing = 0.9;
  } else if (kind == 3.0) {
    wN = -rad; T = tan_; Bt = vec3(0.0, -1.0, 0.0); uv = vec2(ang / 6.28318 * 5.0, y / 2.76); facing = 1.0;
    ${steps > 40 ? `// relief in the masonry of the shaft
    vec2 sh = vec2(dot(rd, T), -rd.y) / max(dot(rd, rad), 0.25) * 0.03; float dep = 0.0;
    for (int i = 0; i < 8; i++) { if (1.0 - textureLod(tH, uv + sh * dep, lod + 0.5).r <= dep) break; dep += 0.125; }
    uv += sh * dep;` : ''}
  } else wOpen = 1.0;
  vec3 alb = textureLod(tA, uv, lod).rgb, nm = textureLod(tN, uv, lod).rgb; float h = textureLod(tH, uv, lod).r;
  vec2 nxy = (nm.xy * 2.0 - 1.0) * (kind == 1.0 ? 0.5 : 1.0); wN = normalize(T * nxy.x + Bt * nxy.y + wN * sqrt(max(0.05, 1.0 - dot(nxy, nxy))));
  wRough = clamp(nm.b, 0.4, 1.0); wAO *= mix(kind == 3.0 ? 0.5 : 0.8, 1.0, smoothstep(0.1, 0.8, h));
  vec3 stone = mix(vec3(dot(alb, vec3(0.33))), alb, 0.5);
  diffuseColor.rgb = (kind == 1.0 ? mix(vec3(0.24, 0.21, 0.18), stone * 2.0, 0.3) : stone * 1.8) * (1.0 - wOpen);
  wP = vW + p - ro;
  wGlow = WARM * (0.12 + wUp) * facing * 4.5;
  float haze = textureLod(tNoise, vec2(ang * 0.5, y * 0.08 + uTime * 0.05), 0.0).r;
  wEmit = WARM * (1.0 - exp(-max(y - 1.5, 0.0) * 0.12)) * (0.5 + haze) * 0.6 + WARM * 3.0 * wOpen;
}`;

function wellMat() {
  const steps = LQ.tier >= 2 ? 56 : 36;
  return pbr({ roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }, {
    key: 'well', u: U, pars: PARS + '\nvec3 wEmit;',
    vs: 'varying vec3 vP, vEye;', vmain: 'vP = position; vEye = cameraPosition - modelMatrix[3].xyz;',
    surf: trace(steps), rough: 'roughnessFactor = wRough;',
    bump: 'normal = normalize(mat3(viewMatrix) * wN); nonPerturbedNormal = normal;',
    emit: 'totalEmissiveRadiance = wEmit;',
    post: `// daylight from the room above fades down the shaft; the glow from below is shaded by the same BRDF
float deep = exp(min(wP.y - vW.y, 0.0) * 1.2) * wAO * 0.45;
reflectedLight.directDiffuse *= deep; reflectedLight.directSpecular *= deep; reflectedLight.indirectDiffuse *= deep; reflectedLight.indirectSpecular *= deep * 0.5;
practical(wP, deep);
{ IncidentLight il; il.visible = true; il.direction = mat3(viewMatrix) * normalize(vec3(-wN.x * 0.3, -0.6, -wN.z * 0.3) + wN * 0.9); il.color = wGlow * wAO;
  RE_Direct(il, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight); }`,
  });
}

/** The opening, its stone rim and a soft column of light. */
export function makeWell(beam = 1, height = 8) {
  if (!geo) {
    geo = new THREE.CircleGeometry(WELL_R, 48).rotateX(-Math.PI / 2);
    U.tNoise.value = noiseMap();
    glowGeo = new THREE.CylinderGeometry(WELL_R * 0.95, WELL_R * 0.9, 1, 32, 1, true).translate(0, 0.5, 0);
    glowMat = keepAlpha(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uTime: shared.uTime, tNoise: { value: noiseMap() }, k: { value: 1 } },
      vertexShader: 'varying vec2 vU; varying vec3 vN, vV; void main(){ vU = uv; vec4 mv = modelViewMatrix*vec4(position,1.); vN = normalMatrix*normal; vV=-mv.xyz; gl_Position=projectionMatrix*mv; }',
      fragmentShader: `uniform float uTime, k; uniform sampler2D tNoise; varying vec2 vU; varying vec3 vN, vV;
void main(){ float f = abs(dot(normalize(vN), normalize(vV)));
  float s = texture2D(tNoise, vec2(vU.x * 2.0, vU.y * 0.4 - uTime * 0.08)).r * 0.6 + texture2D(tNoise, vec2(vU.x * 5.0, vU.y * 0.8 - uTime * 0.15)).g * 0.4;
  float fall = pow(clamp(1.0 - vU.y, 0.0, 1.0), 2.2);
  gl_FragColor = vec4(vec3(1.0, 0.72, 0.4) * f * f * fall * (0.3 + s * 1.2) * 0.22 * k * smoothstep(2.0, 8.0, length(vV)), 1.0); }` }));
  }
  const dress = () => { const t = tex.blocks; U.tA.value = t.a; U.tN.value = t.m; U.tH.value = t.h; };
  if (tex.blocks) dress(); else loadSurf(['blocks']).then(dress).catch(() => {});
  if (rimKey !== lightKey()) { rim?.dispose(); mat?.dispose(); rim = propMaterial(0x8a847c, 1.4); mat = wellMat(); rimKey = lightKey(); }
  const g = new THREE.Group();
  const disc = new THREE.Mesh(geo, mat); disc.position.y = 0.02; disc.renderOrder = 1;
  g.add(disc, makeProp('stairwell', { mat: rim }));
  if (beam) { const b = new THREE.Mesh(glowGeo, glowMat); b.scale.y = height; b.renderOrder = 15; g.add(b); }
  return g;
}
