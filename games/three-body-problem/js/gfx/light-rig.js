// Interior lighting at run time: every lamp in the room casts shadows from an atlas drawn once,
// people throw soft shadows from the same lamps, and bounced light comes from the traced probe volume.
import * as THREE from './three.js';
import { lampAt, reachOf } from './light-bake.js';

export const RIG = { on: false, lamps: 8, bodies: 4, taps: 4, full: true, key: false };
export const KEY_LAYER = 3; // the one person whose face key casts shadows
const MAXL = 12, MAXB = 6, MAXR = 8;
const v4s = n => ({ value: Array.from({ length: n }, () => new THREE.Vector4()) });

export const LU = {
  tVol: { value: null }, tAtlas: { value: null },
  uVolO: { value: new THREE.Vector4() }, // origin, probe offset
  uVolS: { value: new THREE.Vector4() }, // 1/size, gain
  uVolN: { value: new THREE.Vector4() }, // probes, slabs
  uVolB: { value: new THREE.Vector4(0, 0, 0, 0) }, // probe mean, reflection gain, sun inside, outside ambient scale
  uOutA: { value: new THREE.Vector3() }, uOutB: { value: new THREE.Vector3() },
  uBoxA: v4s(MAXR), uBoxB: v4s(MAXR), uBoxes: { value: 0 },
  uPrb: { value: new THREE.Vector4() }, uPrbA: { value: new THREE.Vector3() }, uPrbB: { value: new THREE.Vector3() },
  uLN: { value: 0 }, uLa: v4s(MAXL), uLb: v4s(MAXL), uLc: v4s(MAXL), uLd: v4s(MAXL), uLe: v4s(MAXL), uLf: v4s(MAXL),
  uAtl: { value: new THREE.Vector4(1, 1, 1, 1) }, // 1/atlas size, tile size in texels, tiles per row
  uAtlP: { value: new THREE.Vector4() }, // depth a, b, filter radius, 1/cube tan
  uBN: { value: 0 }, uBa: v4s(MAXB), uBb: v4s(MAXB),
  uFace: { value: new THREE.Vector4() }, uFaceC: { value: new THREE.Vector4() }, uFaceD: { value: new THREE.Vector4(0, 1, 0, 1) },
  uFaceK: { value: new THREE.Vector4(1, 1, 0, 0) }, uFillC: { value: new THREE.Vector4() }, uFillD: { value: new THREE.Vector3(0, 1, 0) }, uEye: { value: new THREE.Vector4() }, uBody: { value: new THREE.Vector4(1, 0, 0, 0) }, uBodyD: { value: new THREE.Vector3(0, 1, 0) }, uKick: { value: new THREE.Vector4() }, uKickC: { value: new THREE.Vector3() },
};

export const rigKey = () => (RIG.on ? `R${RIG.lamps}${RIG.bodies}${RIG.taps}${RIG.full ? 'f' : 'h'}${RIG.key ? 'k' : ''}` : '');

export const FACE_UNIFORMS = 'uniform vec4 uFace, uFaceC, uFaceD, uKick, uFaceK, uFillC, uEye; uniform vec3 uKickC, uFillD;';

export function rigPars(kind) {
  const L = RIG.lamps, B = RIG.bodies, actor = kind === 'actor';
  return `
#define RIG
uniform highp sampler3D tVol; uniform highp sampler2DShadow tAtlas;
uniform vec4 uVolO, uVolS, uVolN, uVolB, uAtl, uAtlP, uPrb; uniform vec3 uOutA, uOutB, uPrbA, uPrbB;
uniform vec4 uBoxA[${MAXR}], uBoxB[${MAXR}]; uniform int uBoxes;
uniform int uLN; uniform vec4 uLa[${L}], uLb[${L}], uLc[${L}], uLd[${L}], uLe[${L}], uLf[${L}];
${B ? `uniform int uBN; uniform vec4 uBa[${B}], uBb[${B}];` : ''}
${FACE_UNIFORMS} uniform vec4 uBody; uniform vec3 uBodyD;
float rLum(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }
vec3 rSlab(vec3 q, float s){ q.z = (clamp(q.z, .5 / uVolN.z, 1. - .5 / uVolN.z) + s) / uVolN.w; return q; }
vec4 rA; vec3 rX, rY, rZ;
void rFetch(vec3 p){
  vec3 q = (p - uVolO.xyz) * uVolS.xyz;
  rA = texture(tVol, rSlab(q, 0.));
  ${RIG.full ? `rX = texture(tVol, rSlab(q, 1.)).rgb; rY = texture(tVol, rSlab(q, 2.)).rgb; rZ = texture(tVol, rSlab(q, 3.)).rgb;`
    : `vec3 d = texture(tVol, rSlab(q, 1.)).rgb; rX = rA.rgb * d.x; rY = rA.rgb * d.y; rZ = rA.rgb * d.z;`}
}
vec3 rIrr(vec3 n){ return max(rA.rgb + rX * n.x + rY * n.y + rZ * n.z, rA.rgb * .12); }
float rTap(vec2 uv, float z){ return texture(tAtlas, vec3(uv, z)); }
// visibility of a point from lamp i
float rShadow(int i, vec3 d, float dist){
  vec4 D = uLd[i]; if (D.z < 0.) return 1.;
  float tile = D.z, z; vec2 uv;
  if (D.w < 0.) {
    vec3 a = abs(d);
    if (a.x >= a.y && a.x >= a.z) { z = a.x; if (d.x > 0.) uv = vec2(d.z, d.y); else { uv = vec2(-d.z, d.y); tile += 1.; } }
    else if (a.y >= a.z) { z = a.y; if (d.y > 0.) { uv = vec2(d.x, d.z); tile += 2.; } else { uv = vec2(d.x, -d.z); tile += 3.; } }
    else { z = a.z; if (d.z > 0.) { uv = vec2(-d.x, d.y); tile += 4.; } else { uv = vec2(d.x, d.y); tile += 5.; } }
    uv = uv / z * uAtlP.w;
  } else {
    vec3 F = uLc[i].xyz; z = dot(d, F); if (z <= .05) return 1.;
    vec3 R = normalize(cross(F, abs(F.y) > .95 ? vec3(0., 0., 1.) : vec3(0., 1., 0.))), Up = cross(R, F);
    uv = vec2(dot(d, R), dot(d, Up)) / (z * D.w);
    if (abs(uv.x) > 1. || abs(uv.y) > 1.) return 1.;
  }
  float ref = uAtlP.x + uAtlP.y / max(z, .06);
  vec2 org = vec2(mod(tile, uAtl.w), floor(tile / uAtl.w + .01));
  vec2 c = (org + clamp(uv * .5 + .5, .01, .99)) * uAtl.z * uAtl.xy;
  ${RIG.taps <= 1 ? 'return rTap(c, ref);' : RIG.taps <= 4 ? `vec2 o = uAtl.xy * uAtlP.z;
  return .25 * (rTap(c + o * vec2(-.7, -.3), ref) + rTap(c + o * vec2(.3, -.7), ref) + rTap(c + o * vec2(.7, .3), ref) + rTap(c + o * vec2(-.3, .7), ref));`
    : `vec2 o = uAtl.xy * uAtlP.z; float s = rTap(c, ref);
  s += rTap(c + o * vec2(1., .2), ref) + rTap(c + o * vec2(-1., -.2), ref) + rTap(c + o * vec2(-.2, 1.), ref) + rTap(c + o * vec2(.2, -1.), ref);
  s += rTap(c + o * vec2(.6, .75), ref) + rTap(c + o * vec2(-.6, -.75), ref) + rTap(c + o * vec2(.75, -.6), ref) + rTap(c + o * vec2(-.75, .6), ref);
  return s / 9.;`}
}
${B ? `// soft shadows of the people nearby, as capsules
float rBodies(vec3 p, vec3 l, float dist){
  float v = 1.;
  for (int b = 0; b < ${B}; b++) {
    if (b >= uBN) break;
    vec3 a = uBa[b].xyz, e = uBb[b].xyz, ab = e - a; float r = uBa[b].w;
    vec3 mid = (a + e) * .5 - p; float along = dot(mid, l); if (along < -1. || dot(mid, mid) - along * along > 4.) continue;
    vec3 w0 = p - a; float bb = dot(l, ab), cc = dot(ab, ab), dd = dot(l, w0), ee = dot(ab, w0);
    float den = cc - bb * bb; float s = den > 1e-5 ? clamp((ee - bb * dd) / den, 0., 1.) : 0.;
    float t = clamp(bb * s - dd, 0., dist); s = clamp((ee + bb * t) / cc, 0., 1.);
    vec3 gap = w0 + l * t - ab * s; float g = length(gap);
    ${actor ? 'if (length((w0 - ab * clamp(ee / cc, 0., 1.))) < r * 2.2) continue;' : ''}
    float pen = r * .6 + t * .16;
    float o = smoothstep(r - pen, r + pen, g);
    o = mix(1. - uBb[b].w * min(1., r * 2.4 / (r + pen)), 1., o);
    v = min(v, mix(o, 1., smoothstep(2.5, 6., t)));
  }
  return v;
}` : ''}
`;
}

// Direct light from the room's lamps. Runs inside lights_fragment_begin.
export function rigDirect(kind, sss, eyes) {
  const L = RIG.lamps, actor = kind === 'actor';
  return `
vec3 rN = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
vec3 rNw = inverseTransformDirection(geometryNormal, viewMatrix);
vec3 rQ = vW + rN * uVolO.w;
float rIn = 1.;
if (uBoxes > 0) {
  rIn = 0.;
  vec3 t = vW + rN * .08; float best = 1e3;
  for (int i = 0; i < ${MAXR}; i++) {
    if (i >= uBoxes) break;
    vec3 o3 = max(max(uBoxA[i].xyz - t, t - uBoxB[i].xyz), 0.); float o = max(o3.x, max(o3.y, o3.z));
    // reveals and shallow recesses behind the wall line belong to the room too
    if (o < best && o3.y < .15 && max(o3.x, o3.z) < uBoxB[i].w) {
      best = o; rIn = 1.; float m = uBoxA[i].w; rQ = clamp(vW + rN * uVolO.w, uBoxA[i].xyz + m, max(uBoxA[i].xyz + m, uBoxB[i].xyz - m));
      if (o <= 0.) break;
    }
  }
} else { vec3 q = (vW - uVolO.xyz) * uVolS.xyz; rIn = step(max(max(abs(q.x - .5), abs(q.y - .5)), abs(q.z - .5)), .56); }
${FACE_MASK}
float rDim = ${actor ? 'mix(1., uFaceK.x, rFaceK)' : '1.'};
{
  mat3 toV = mat3(viewMatrix);
  int cnt = rIn > 0. ? uLN : 0;
  for (int i = 0; i < ${L}; i++) {
    if (i >= cnt) break;
    vec4 A = uLa[i], Bc = uLb[i];
    vec3 d = vW - A.xyz; float d2 = dot(d, d);
    if (d2 > A.w * A.w) continue;
    float dist = sqrt(d2); vec3 dn = d / max(dist, 1e-4);
    float nl = dot(rNw, -dn);
    if (nl < ${sss ? '-0.6' : '0.0'}) continue;
    float q = d2 / (A.w * A.w), w = max(0., 1. - q * q);
    float k = w * w / (d2 + Bc.w);
    vec4 C = uLc[i], D = uLd[i];
    if (C.w > -1.) k *= mix(D.y, 1., smoothstep(C.w, C.w + D.x, dot(dn, C.xyz)));
    vec4 E = uLe[i];
    if (E.w > 0.) {
      vec4 F = uLf[i]; vec2 n2 = F.xy; float cs = dot(dn.xz, n2);
      float s = dot(vW.xz - E.xz, n2);
      if (cs < .05 || s < 0.) continue;
      float t = s / cs; vec3 h = vW - dn * t - E.xyz;
      vec2 uv = vec2((h.x * n2.y - h.z * n2.x) / E.w, h.y / F.z);
      float soft = .03 + t * abs(F.w) / min(E.w, F.z);
      vec2 m = 1. - smoothstep(1. - soft, 1. + soft, abs(uv));
      k *= m.x * m.y;
      if (F.w > 0.) {
        float bars = max(2., floor(E.w * 2. / .9 + .5));
        float bu = abs(fract((uv.x * .5 + .5) * bars + .5) - .5) * E.w * 2. / bars, bv = abs(uv.y - .36) * F.z;
        float bw = .03 + t * .012;
        k *= mix(.25, 1., smoothstep(.02, .02 + bw * 2., min(bu, bv)));
      }
      k *= smoothstep(0., .25, s);
    }
    float pw = k * max(Bc.r, max(Bc.g, Bc.b)); if (pw < .01) continue;
    ${actor ? 'k *= /* a lamp close to a head would burn it out */ 1. / (1. + pw / uBody.z);' : '// walls and tables right beside a lamp roll off before they burn out\n    { float e = k * rLum(Bc.rgb) / uBody.w; if (e > 1.) k *= (1. + (e - 1.) / e) / e; }'}
    vec3 sd = d + rN * (.02 + dist * .012) - dn * (.02 + dist * .01);
    k *= rShadow(i, sd, dist);
    ${RIG.bodies ? 'if (k * max(Bc.r, max(Bc.g, Bc.b)) > .08) k *= rBodies(vW, -dn, dist);' : ''}
    if (k <= 0.) continue;
    directLight.direction = toV * -dn; directLight.color = Bc.rgb * k * rDim; directLight.visible = true;
    ${actor ? '' : 'vec3 sp0 = reflectedLight.directSpecular;'}
    RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
    ${actor ? '' : '// a lamp is broader than a point: its glare on polished floors stays in range\n    { vec3 sp = reflectedLight.directSpecular - sp0; reflectedLight.directSpecular = sp0 + sp / (1. + rLum(sp) / (uBody.w * .12)); }'}
  }
  ${rigFace(actor, RIG.key && actor, eyes)}
}`;
}

// The silent spot light that carries the face key's shadow adds nothing of its own.
export const keyChunk = src => (RIG.key ? src.replace('getSpotLightInfo( spotLight, geometryPosition, directLight );', 'getSpotLightInfo( spotLight, geometryPosition, directLight ); directLight.color = vec3(0.0); directLight.visible = false;') : src);

// How much of the face lighting reaches this point.
export const FACE_MASK = `float rFaceK = 0.;
if (uFaceC.w > 0.) { vec3 fd = vW - uFace.xyz; rFaceK = 1. - smoothstep(uFace.w * .6, uFace.w, length(fd * vec3(1., .55, 1.))); }`;

// The key and kicker that model the face in shot. They fall on people, and only faintly on what surrounds them.
export function rigFace(actor, shadowed, eyes) {
  return `{
  float fk = rFaceK${actor ? '' : ' * uFaceD.w'};
  if (fk > 0.) {
    vec3 fs = vec3(1.);
    ${shadowed ? `#if defined(USE_SHADOWMAP) && NUM_SPOT_LIGHT_SHADOWS > 0
    { SpotLightShadow ks = spotLightShadows[0]; float v = getShadow(spotShadowMap[0], ks.shadowMapSize, ks.shadowIntensity, ks.shadowBias, ks.shadowRadius, vSpotLightCoord[0]);
      // light creeps red into the edge of a shadow on skin
      fs = ${eyes ? 'mix(vec3(v), pow(vec3(max(v, .001)), vec3(.7, 1., 1.15)), kSkin)' : 'vec3(v)'}; fs = mix(vec3(1.), fs, .8); }
    #endif` : ''}
    directLight.direction = mat3(viewMatrix) * uFaceD.xyz; directLight.color = uFaceC.rgb * fk * uFaceC.w * fs; directLight.visible = true;
    RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
    ${actor ? `if (uKick.w > 0.) { directLight.direction = mat3(viewMatrix) * uKick.xyz; directLight.color = uKickC * fk * uKick.w;
    RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight); }
    if (uFillC.w > 0.) { directLight.direction = mat3(viewMatrix) * uFillD; directLight.color = uFillC.rgb * fk * uFillC.w;
    RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight); }` : ''}
    ${eyes ? `if (kEye > .5 && uEye.w > 0.) {
      // a small bright source near the lens, caught in the cornea on the side of the key
      vec3 E = mat3(viewMatrix) * uEye.xyz;
      vec2 sx = vec2(du1.x, du2.x), sy = vec2(du1.y, du2.y), px = vec2(max(length(sx), 1e-5), max(length(sy), 1e-5));
      vec2 at = vec2(dot(q, sx / px.x), dot(q, sy / px.y)); // in iris radii, screen right and up
      vec2 off = normalize(E.xy + vec2(0., .35)) * .38;
      float rad = clamp(px.x * .9, .13, .3);
      float glint = (1. - smoothstep(rad * .45, rad * 1.25, length((at - off) * vec2(1., 1.2)))) * min(1., .2 / rad + .25);
      glint += .12 * (1. - smoothstep(.1, .5, length(at - off)));
      vec3 ec = mix(uFaceC.rgb, vec3(1.), .5);
      reflectedLight.directSpecular += ec * glint * uEye.w * fk * (.7 + .3 * kOcc) * smoothstep(.1, .4, dot(geometryNormal, geometryViewDir));
      // a little light into the eyes themselves
      reflectedLight.directDiffuse += ec * material.diffuseContribution * RECIPROCAL_PI * uEye.w * .35 * fk * kOcc;
    }` : ''}
  }
}`;
}

export function rigIndirect(kind, eyes) {
  return `
if (rIn > 0.) {
  rFetch(rQ);
  vec3 irr = rIrr(rNw) * uVolS.w;
  ${kind === 'actor' ? '// hold back the fill on the face in shot so that the key can model it\n  irr *= mix(1., uFaceK.y, rFaceK) * uBody.x;   if (uBody.y > 0.) { float bd = max(dot(rNw, uBodyD) * .65 + .35, 0.); float need = 1. / (1. + rLum(irr) / (uBody.y * 2.5)); irr += uBody.y * need * (min(rA.rgb / max(rLum(rA.rgb), 1e-3), vec3(1.6)) * .4 + .6) * (.2 + 1.5 * bd * bd) * (1. - rFaceK); }' : ''}
  irradiance = irr * PI;
  #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_PMREM) && defined(RE_IndirectSpecular)
  vec3 rv = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix);
  rv = normalize(mix(rv, rNw, pow4(material.roughness)));
  vec3 rd = rv;
  if (uPrb.w > 0.) {
    vec3 inv = 1. / (rv + vec3(equal(rv, vec3(0.))) * 1e-5);
    vec3 tf = max((uPrbB - vW) * inv, (uPrbA - vW) * inv);
    float t = max(min(min(tf.x, tf.y), tf.z), 0.);
    rd = normalize(mix(rv, normalize(vW + rv * t - uPrb.xyz), uPrb.w * (1. - material.roughness * .7)));
  }
  vec3 env = textureLod(envMap, rd, roughnessToMip(material.roughness)).rgb;
  float here = rLum(rIrr(rv) * uVolS.w);
  float norm = clamp(here / max(uVolB.x, 1e-4), .15, 3.);
  radiance = min(env, vec3(6.)) * norm * uVolB.y;
  // rough surfaces mirror the traced light around them
  radiance = mix(radiance, irr, smoothstep(.35, .9, material.roughness) * .8);
  ${kind === 'actor' ? 'radiance *= mix(1., mix(uFaceK.y, 1., .4), rFaceK);' : ''}
  #endif
} else {
  irradiance = mix(uOutB, uOutA, rNw.y * .5 + .5) * PI;
  #if defined(RE_IndirectSpecular)
  radiance = mix(uOutB, uOutA, rNw.y * .5 + .5);
  #endif
}
`;
}

// ---------------------------------------------------------------- atlas
const FACES = [ // right, up, forward for +x -x +y -y +z -z
  [[0, 0, 1], [0, 1, 0], [1, 0, 0]], [[0, 0, -1], [0, 1, 0], [-1, 0, 0]],
  [[1, 0, 0], [0, 0, 1], [0, 1, 0]], [[1, 0, 0], [0, 0, -1], [0, -1, 0]],
  [[-1, 0, 0], [0, 1, 0], [0, 0, 1]], [[1, 0, 0], [0, 1, 0], [0, 0, -1]],
];
const NEAR = 0.05, FAR = 120, CUBE_TAN = 1.04;

export class Atlas {
  constructor(r, tile, count) {
    this.r = r; this.tile = tile; this.cols = Math.ceil(Math.sqrt(count)); this.rows = Math.ceil(count / this.cols);
    const W = this.cols * tile, H = this.rows * tile;
    this.rt = new THREE.WebGLRenderTarget(W, H, { format: THREE.RedFormat, type: THREE.UnsignedByteType, generateMipmaps: false });
    const dt = this.rt.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
    dt.format = THREE.DepthFormat; dt.compareFunction = THREE.LessEqualCompare; dt.minFilter = dt.magFilter = THREE.LinearFilter;
    this.rt.scissorTest = true;
    this.cam = new THREE.PerspectiveCamera(); this.cam.matrixAutoUpdate = false; this.cam.matrixWorldAutoUpdate = false;
    this.mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, colorWrite: false, uniforms: { uSkip: { value: new THREE.Vector4() } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform vec4 uSkip; varying vec3 vP; void main(){ if (distance(vP, uSkip.xyz) < uSkip.w) discard; gl_FragColor = vec4(1.); }' });
    this.wipe = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ colorWrite: false, depthFunc: THREE.AlwaysDepth, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 1., 1.); }', fragmentShader: 'void main(){ gl_FragColor = vec4(1.); }' }));
    this.wipe.frustumCulled = false; this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mat); this.mesh.frustumCulled = false;
    // depth in [0,1] = a + b / z
    this.a = FAR / (FAR - NEAR); this.b = -NEAR * FAR / (FAR - NEAR);
  }
  setGeometry(pos, n) { this.mesh.geometry.dispose(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, n * 9), 3)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4); this.mesh.geometry = g; }
  bind(radius) { LU.tAtlas.value = this.rt.depthTexture; LU.uAtl.value.set(1 / this.rt.width, 1 / this.rt.height, this.tile, this.cols); LU.uAtlP.value.set(this.a, this.b, radius, 1 / CUBE_TAN); }
  draw(L) {
    const r = this.r, cam = this.cam, prev = r.getRenderTarget(), auto = r.autoClear, sm = r.shadowMap.autoUpdate;
    r.autoClear = false; r.shadowMap.autoUpdate = false;
    this.mat.uniforms.uSkip.value.set(L.x, L.y, L.z, L.skip ?? 0.25);
    const face = (tile, R, U, F, tan) => {
      const x = (tile % this.cols) * this.tile, y = Math.floor(tile / this.cols) * this.tile;
      this.rt.viewport.set(x, y, this.tile, this.tile); this.rt.scissor.set(x, y, this.tile, this.tile);
      r.setRenderTarget(this.rt);
      cam.matrixWorld.set(R[0], U[0], -F[0], L.x, R[1], U[1], -F[1], L.y, R[2], U[2], -F[2], L.z, 0, 0, 0, 1);
      cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
      const n = NEAR * tan; cam.projectionMatrix.makePerspective(-n, n, n, -n, NEAR, FAR); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      r.render(this.wipe, cam); r.render(this.mesh, cam);
    };
    if (L.tan > 0) {
      const F = new THREE.Vector3(L.dx, L.dy, L.dz), R = new THREE.Vector3().crossVectors(F, Math.abs(F.y) > 0.95 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0)).normalize(), U = new THREE.Vector3().crossVectors(R, F);
      face(L.tile, R.toArray(), U.toArray(), F.toArray(), L.tan);
    } else FACES.forEach(([R, U, F], i) => face(L.tile + i, R, U, F, CUBE_TAN));
    r.setRenderTarget(prev); r.autoClear = auto; r.shadowMap.autoUpdate = sm;
  }
  dispose() { this.rt.depthTexture.dispose(); this.rt.dispose(); this.mesh.geometry.dispose(); this.mat.dispose(); this.wipe.geometry.dispose(); this.wipe.material.dispose(); }
}

export function volumeTexture(V, full) {
  const { nx, ny, nz, sh, open } = V, N = nx * ny * nz, slabs = full ? 4 : 2, d = new Uint16Array(N * 4 * slabs), h = THREE.DataUtils.toHalfFloat;
  for (let n = 0; n < N; n++) {
    const o = n * 12, put = (s, a, b, c, e) => { const i = (s * N + n) * 4; d[i] = h(a); d[i + 1] = h(b); d[i + 2] = h(c); d[i + 3] = h(e); };
    put(0, sh[o], sh[o + 1], sh[o + 2], open[n]);
    if (full) for (let s = 1; s < 4; s++) put(s, sh[o + s * 3], sh[o + s * 3 + 1], sh[o + s * 3 + 2], 0);
    else { const l = k => (sh[o + k] * 0.2126 + sh[o + k + 1] * 0.7152 + sh[o + k + 2] * 0.0722), m = 1 / Math.max(l(0), 1e-5); put(1, l(3) * m, l(6) * m, l(9) * m, 0); }
  }
  const t = new THREE.Data3DTexture(d, nx, ny, nz * slabs); t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType;
  t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}

const lum = (r, g, b) => r * 0.2126 + g * 0.7152 + b * 0.0722;

// Holds one set's lamps, volume and probe while it is on screen.
export class Rig {
  constructor(R, cfg) {
    this.R = R; Object.assign(this, cfg);
    this.tex = volumeTexture(this.vol, RIG.full);
    const V = this.vol;
    LU.tVol.value = this.tex;
    LU.uVolO.value.set(...V.lo, Math.max(...V.cell) * 0.55);
    LU.uVolS.value.set(1 / (V.hi[0] - V.lo[0]), 1 / (V.hi[1] - V.lo[1]), 1 / (V.hi[2] - V.lo[2]), 1);
    LU.uVolN.value.set(V.nx, V.ny, V.nz, RIG.full ? 4 : 2);
    const boxes = V.rooms.slice(0, MAXR); LU.uBoxes.value = boxes.length;
    const inset = Math.min(Math.max(V.cell[0], V.cell[2]) * 0.75, 0.6);
    boxes.forEach((b, i) => { LU.uBoxA.value[i].set(b[0], b[1], b[2], Math.min(inset, (b[3] - b[0]) * 0.3, (b[5] - b[2]) * 0.3, (b[4] - b[1]) * 0.3)); LU.uBoxB.value[i].set(b[3], b[4], b[5], cfg.reveal ?? 0.12); });
    LU.uOutA.value.set(...this.outA); LU.uOutB.value.set(...this.outB);
    LU.uVolB.value.set(1, 1, this.sunIn ? 1 : 0, 0);
    LU.uPrb.value.set(0, 0, 0, 0);
    let tiles = 0; for (const L of this.lamps) { L.tile = tiles; tiles += L.tan > 0 ? 1 : 6; }
    this.atlas = new Atlas(R.r, cfg.tile, Math.max(1, tiles));
    this.atlas.setGeometry(cfg.soup.p, cfg.soup.n); this.soup = null;
    for (const L of this.lamps) this.atlas.draw(L);
    this.atlas.bind(cfg.blur ?? 1.5);
    LU.uBody.value.set(cfg.look.body ?? 1.15, cfg.bodyFill ?? 0, cfg.look.bodyCap ?? 6, cfg.knee ?? 1e4);
    this.probes = []; this.bodies = [];
    this.upload(0);
  }
  upload(time) {
    const n = Math.min(this.lamps.length, RIG.lamps); let k = 0;
    for (let i = 0; i < n; i++) {
      const L = this.lamps[i], s = L.src;
      let g = 1;
      if (s) {
        if (s.off) continue;
        g = L.k0 > 0 ? (s.k ?? 1) / L.k0 : (s.k ?? 1);
        if (s.x !== L.sx || s.y !== L.sy || s.z !== L.sz) {
          L.x += s.x - L.sx; L.y += s.y - L.sy; L.z += s.z - L.sz; L.sx = s.x; L.sy = s.y; L.sz = s.z;
          this.atlas.draw(L);
        }
        if (s.fl) g *= 0.86 + 0.14 * Math.sin(time * 13 + s.x) * Math.sin(time * 7.1 + s.z);
      }
      if (g <= 0.001) continue;
      let c = [L.r, L.g, L.b];
      if (s && L.live) { const t = L.tame, l = lum(s.c.r, s.c.g, s.c.b) * t; c = [(s.c.r * (1 - t) + l) * L.pow, (s.c.g * (1 - t) + l) * L.pow, (s.c.b * (1 - t) + l) * L.pow]; }
      LU.uLa.value[k].set(L.x, L.y, L.z, L.range); LU.uLb.value[k].set(c[0] * g, c[1] * g, c[2] * g, L.soft * L.soft);
      LU.uLc.value[k].set(L.dx, L.dy, L.dz, L.cone); LU.uLd.value[k].set(L.edge, L.spill, L.tile, L.tan > 0 ? L.tan : -1);
      if (L.ap) { LU.uLe.value[k].set(L.ap.x, L.ap.y, L.ap.z, L.ap.hw); LU.uLf.value[k].set(L.ap.nx, L.ap.nz, L.ap.hh, L.ap.bars ? L.ap.blur : -L.ap.blur); }
      else LU.uLe.value[k].set(0, 0, 0, 0);
      k++;
    }
    LU.uLN.value = k;
    const B = Math.min(this.bodies.length, RIG.bodies);
    for (let i = 0; i < B; i++) { const b = this.bodies[i]; LU.uBa.value[i].set(b[0], b[1], b[2], b[6]); LU.uBb.value[i].set(b[3], b[4], b[5], b[7]); }
    LU.uBN.value = B;
  }
  // Light arriving at a point: total, and the direction and colour of what dominates.
  probe(x, y, z, out = {}) {
    const s = this.vol.sample(x, y, z, out.sh ||= new Float32Array(13)), L_ = out.list ||= [];
    let amb = lum(s[0], s[1], s[2]) * Math.PI, dir = 0, dx = 0, dy = 0, dz = 0, r = 0, g = 0, b = 0, best = 0, key = null, n = 0;
    const add = (lx, ly, lz, R, G, B, cap) => {
      const o = L_[n] ||= [0, 0, 0, 0, 0]; n++; let e = lum(R, G, B); if (cap) e /= 1 + Math.max(R, G, B) / LU.uBody.value.z;
      o[0] = lx; o[1] = ly; o[2] = lz; o[3] = e; o[4] = cap ? 1 : 0;
      dir += e; dx += lx * e; dy += ly * e; dz += lz * e; r += R; g += G; b += B; return e;
    };
    for (const L of this.lamps) {
      const src = L.src, k = src ? (src.off ? 0 : L.k0 > 0 ? (src.k ?? 1) / L.k0 : src.k ?? 1) : 1; if (k <= 0) continue;
      const f = lampAt(L, x, y, z) * k; if (f <= 0) continue;
      if (f * lum(L.r, L.g, L.b) < 0.01) continue;
      let lx = L.x - x, ly = L.y - y, lz = L.z - z; const d = Math.hypot(lx, ly, lz) || 1; lx /= d; ly /= d; lz /= d;
      if (this.vol.vox.trace(x, y, z, lx, ly, lz, Math.max(0, reachOf(L, x, y, z, d))) >= 0) continue;
      const e = add(lx, ly, lz, L.r * f, L.g * f, L.b * f, true);
      if (e > best) { best = e; key = L; }
    }
    if (this.sun) { const S = this.sun; if (this.vol.vox.trace(x, y, z, S.x, S.y, S.z) < 0) add(S.x, S.y, S.z, S.r, S.g, S.b, false); }
    L_.length = n;
    const bx = lum(s[3], s[4], s[5]) * Math.PI, by = lum(s[6], s[7], s[8]) * Math.PI, bz = lum(s[9], s[10], s[11]) * Math.PI;
    return Object.assign(out, { amb, dir, dx: dx + bx, dy: dy + by, dz: dz + bz, r: r + s[0] * Math.PI, g: g + s[1] * Math.PI, b: b + s[2] * Math.PI, key, best });
  }
  dispose() { this.tex.dispose(); this.atlas.dispose(); for (const p of this.probes) p.rt?.dispose(); LU.tVol.value = null; LU.tAtlas.value = null; LU.uLN.value = 0; }
}

// Irradiance on a surface facing n at a probed point: [from lamps, from the sun, bounced].
export function facing(P, nx, ny, nz, out = [0, 0, 0]) {
  out[0] = out[1] = 0;
  for (const o of P.list) { const c = Math.max(0, o[0] * nx + o[1] * ny + o[2] * nz); out[o[4] ? 0 : 1] += c * o[3]; }
  const s = P.sh, m = lum(s[0], s[1], s[2]);
  out[2] = Math.max(m * 0.12, m + lum(s[3], s[4], s[5]) * nx + lum(s[6], s[7], s[8]) * ny + lum(s[9], s[10], s[11]) * nz) * Math.PI;
  return out;
}

// Balances the light on a face. lit, shade: [lamps, sun, bounce] arriving on each cheek. want: irradiance wanted on the lit cheek.
// Returns gains for the room's lamps and bounce, and the key and fill to add.
export function balance(lit, shade, want, ratio = 3.5, out = {}, least = 0.22) {
  const fillT = want / ratio;
  const own = shade[0] + shade[2], room = Math.max(0, fillT - shade[1]);
  const g = own > room ? Math.max(least, room / own) : 1;
  // overhead lamps that only flatten the face are held back further
  const gl = Math.min(g, lit[0] > want * 0.5 ? Math.max(Math.max(least, 0.25), want * 0.5 / lit[0]) : 1);
  const have = lit[0] * gl + lit[1] + lit[2] * g, dark = shade[0] * gl + shade[1] + shade[2] * g;
  out.lamps = gl; out.amb = g;
  // where the room cannot be held back far enough the key rises to keep the ratio
  out.key = Math.min(want * 1.5, Math.max(want * 0.5, (Math.max(want, Math.min(dark * ratio * 0.8, want * 1.3)) - have) / 0.75));
  out.fill = Math.max(0, (fillT - dark - want * 0.04) / 0.8);
  return out;
}
