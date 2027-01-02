// The courtyard paving, laid out per pixel so joints stay crisp under the lowest camera.
// A crest in the middle, a band of roundels between pale kerbs, concentric courses of sandstone
// out to the edge of the dance floor, and straight courses beyond. A small baked map adds the
// shade and grime where walls and planters meet the ground.
import { THREE } from './base.js';

const PARS = /* glsl */`
uniform sampler2D uCrest, uGrain, uRelief, uBake;
uniform vec3 uStone[5];
uniform vec4 uArea, uLook;   // bake bounds; grain gain, relief, roughness, joint depth

float pvEdge; vec2 pvIn; vec2 pvId; vec3 pvCol; float pvSoft;

float pvH(vec2 p){ return s2Hash(p + 17.31); }
// one course of slabs around the centre
void pvRing(vec2 p, float r, float a, float r0, float r1, float n, float row, vec3 col){
  float s = a * n + pvH(vec2(row, 3.1)), i = floor(s), f = s - i;
  float arc = 6.2831853 / n * r, dt = min(f, 1. - f) * arc, dr = min(r - r0, r1 - r);
  vec2 rad = p / max(r, 1e-4);
  pvId = vec2(mod(i, n), row); pvCol = col;
  if (dr < dt) { pvEdge = dr; pvIn = r - r0 < r1 - r ? rad : -rad; }
  else { pvEdge = dt; pvIn = vec2(-rad.y, rad.x) * (f < .5 ? 1. : -1.); }
}
void pvCourses(vec2 p, float r, float a, float r0, float r1, float k, float len, float row, vec3 col){
  float w = (r1 - r0) / k, j = min(floor((r - r0) / w), k - 1.), c0 = r0 + j * w;
  pvRing(p, r, a, c0, c0 + w, floor(6.2831853 * (c0 + w * .5) / len + .5), row + j, col);
}
void pvStraight(vec2 p, vec2 size, float row, vec3 col){
  float j = floor(p.y / size.y), y = p.y / size.y - j;
  float len = size.x * (.8 + .5 * pvH(vec2(j, row)));
  float s = p.x / len + pvH(vec2(j, row + 9.)), i = floor(s), x = s - i;
  float dx = min(x, 1. - x) * len, dy = min(y, 1. - y) * size.y;
  pvId = vec2(i, j + row * 100.); pvCol = col;
  if (dx < dy) { pvEdge = dx; pvIn = vec2(x < .5 ? 1. : -1., 0.); } else { pvEdge = dy; pvIn = vec2(0., y < .5 ? 1. : -1.); }
}
// cut a round inlay into the current slab
void pvDisc(vec2 q, float rad, vec2 id, vec3 col){
  float l = length(q), d = l - rad;
  if (d < 0.) { pvEdge = -d; pvIn = -q / max(l, 1e-4); pvId = id; pvCol = col; }
  else if (d < pvEdge) { pvEdge = d; pvIn = q / max(l, 1e-4); }
}
// distance from a softened mask edge; far from any edge it reads as open stone
float pvSd(float v){ float d = (v - .5) * .1; return abs(d) > .045 ? sign(d) * 1. : d; }
void pvCut(float d, float aa, vec2 id, vec3 col){
  float k = clamp(.5 + d / (2. * aa), 0., 1.);
  pvCol = mix(pvCol, col, k);
  if (d > 0.) { pvEdge = d; pvId = id; pvIn = vec2(0.); } else if (-d < pvEdge) { pvEdge = -d; pvIn = vec2(0.); }
}

void pvLayout(vec2 p, float aa, vec2 gx, vec2 gy){
  float r = length(p), a = atan(p.y, p.x + 1e-6) / 6.2831853 + .5;
  vec3 stone = uStone[0], pale = uStone[1], dark = uStone[2], field = uStone[3], deep = uStone[4];
  pvSoft = 1.;
  if (r < 4.5) {
    pvCourses(p, r, a, 0., 4.5, 3., 2.2, 4., field);
    pvEdge = min(pvEdge, 4.5 - r);
    vec2 cu = vec2(p.x, -p.y) / 8.4 + .5;
    vec3 c = textureGrad(uCrest, cu, gx / 8.4, gy / 8.4).rgb;
    float ca = min(aa, .04), sh = pvSd(c.r);
    vec3 k0 = mix(stone, dark, .5), k1 = mix(stone, field, .3), k2 = mix(stone, field, .8);
    if (aa > .04) { pvCol = mix(mix(mix(field, k0, c.r), k1, c.b), k2, c.g); pvEdge = 1.; pvId = vec2(1., 7.); pvIn = vec2(0.); }
    else {
      pvCut(sh, ca, vec2(1., 7.), k0);
      if (sh > -.04) { pvCut(pvSd(c.b), ca, vec2(3., 7.), k1); pvCut(pvSd(c.g), ca, vec2(2., 7.), k2); }
    }
    pvSoft = .4;
  } else if (r < 4.9) pvRing(p, r, a, 4.5, 4.9, 32., 10., pale);
  else if (r < 6.9) {
    pvCourses(p, r, a, 4.9, 6.9, 2., 1.3, 11., dark);
    float n = 12., s = a * n, i = floor(s), an = ((i + .5) / n - .5) * 6.2831853;
    pvDisc(p - vec2(cos(an), sin(an)) * 5.9, .68, vec2(i, 13.), pale);
  } else if (r < 7.3) pvRing(p, r, a, 6.9, 7.3, 48., 14., pale);
  else if (r < 13.3) pvCourses(p, r, a, 7.3, 13.3, 7., 1.35, 20., stone);
  else if (r < 13.75) pvRing(p, r, a, 13.3, 13.75, 80., 30., mix(stone, pale, .6));
  else if (r < 14.1) pvRing(p, r, a, 13.75, 14.1, 80., 31., deep);
  else {
    pvStraight(p, vec2(1.5, .95), 2., stone * .94);
    // a straight border along the wings and the foot of the terrace
    float bx = 24.2 - abs(p.x), bz = p.y + 20.2;
    if (bx < 0.) pvStraight(p.yx, vec2(1.2, .9), 3., deep * 1.1);
    else if (bz < 0.) pvStraight(p, vec2(1.2, .9), 4., deep * 1.1);
    float b = min(abs(bx), abs(bz)); if (b < pvEdge) { pvEdge = b; pvIn = vec2(0.); }
    if (r - 14.1 < pvEdge) { pvEdge = r - 14.1; pvIn = p / r; }
  }
}
`;

const COLOR = /* glsl */`
vec2 pvP = vS2W.xz;
vec2 pvGx = dFdx(pvP), pvGy = dFdy(pvP);
float pvAa = sqrt(length(pvGx) * length(pvGy)) * .6 + 1e-4;
vec4 pvN0 = textureGrad(s2Noise, pvP * .31, pvGx * .31, pvGy * .31);
vec4 pvN1 = textureGrad(s2Noise, pvP * .047 + .3, pvGx * .047, pvGy * .047);
vec2 pvW = pvP + (pvN0.gb - .5) * .004;
pvLayout(pvW, pvAa, pvGx, pvGy);
#ifdef PV_RELIEF
// joints sit a little below the slabs
{
  vec3 vd = normalize(vS2W - cameraPosition);
  float near = 1. - smoothstep(.004, .02, pvAa);
  if (near > 0. && pvEdge < .05) {
    vec2 off = vd.xz / max(-vd.y, .25) * uLook.w * near;
    float e0 = pvEdge;
    pvLayout(pvW + off * (1. - smoothstep(0., .03, e0)), pvAa, pvGx, pvGy);
  }
}
#endif
float pvA = pvH(pvId), pvB = pvH(pvId + 41.7), pvC = pvH(pvId + 93.1);
vec2 pvUv = pvP * .55 + vec2(pvA, pvB) * 7.;
vec3 pvG = textureGrad(uGrain, pvUv, pvGx * .55, pvGy * .55).rgb;
float pvGl = s2Luma(pvG) * uLook.x;
#ifdef PV_RELIEF
pvGl *= .8 + .4 * textureGrad(s2Noise, pvP * 1.9 + pvA, pvGx * 1.9, pvGy * 1.9).b;
#endif
vec4 pvBake = texture2D(uBake, (pvP - uArea.xy) / uArea.zw);
float pvFar = smoothstep(.03, .25, pvAa);
// filtered coverage of the joint
float pvJw = .006 + .004 * pvN0.b;
float pvJa = dot(pvIn, pvIn) > 0. ? (abs(dot(pvGx, pvIn)) + abs(dot(pvGy, pvIn))) * .5 + 1e-4 : pvAa;
float pvJoint = clamp((min(pvEdge + pvJa, pvJw) - max(pvEdge - pvJa, -pvJw)) / (2. * pvJa), 0., 1.);
pvJoint = mix(pvJoint, .03, pvFar);
float pvRim = 1. - smoothstep(0., .04 + .05 * pvN0.g, pvEdge);
vec3 pvAlb = pvCol * mix(.88 + .24 * pvA, 1., pvFar * .6);
pvAlb *= mix(vec3(1.04, 1., .95), vec3(.96, 1., 1.05), pvB);
pvAlb *= mix(1., clamp(pvGl, .6, 1.4), .75) * (.86 + .28 * pvN1.r);
// grime gathers in the joints and toward the walls
float pvDirt = clamp(pvRim * (.35 + .5 * pvN0.r) * (1. - pvFar) + pvBake.b * (.5 + pvN1.g), 0., 1.);
pvAlb = mix(pvAlb, pvAlb * vec3(.66, .62, .58), pvDirt * .7);
pvAlb = mix(pvAlb, pvAlb * vec3(.45, .42, .4), pvJoint * pvSoft);
diffuseColor.rgb *= pvAlb;
`;

const ROUGH = /* glsl */`
{
  // the middle of the floor is worn smooth by dancers
  float worn = 1. - smoothstep(3., 14., length(pvP));
  roughnessFactor = uLook.z + (pvC - .5) * .14 - worn * .1 + (pvN0.r - .5) * .2 + (pvGl - 1.) * .3;
  roughnessFactor = clamp(mix(roughnessFactor, .95, max(pvJoint, pvDirt * .5)), .25, 1.);
}`;

const NORMAL = /* glsl */`
#ifdef PV_RELIEF
{
  vec3 t = textureGrad(uRelief, pvUv, pvGx * .55, pvGy * .55).rgb;
  vec2 b = (t.xy * 2. - 1.) * uLook.y;
  b.y = -b.y;
  b += (vec2(pvB, pvC) - .5) * .035;
  float bev = 1. - smoothstep(0., .03 + .015 * pvN0.g, pvEdge);
  b -= pvIn * bev * .55 * pvSoft;
  b *= 1. - pvFar;
  normal = normalize((viewMatrix * vec4(normalize(vec3(b.x, 1., b.y)), 0.)).xyz);
}
#endif
`;

const EMIT = /* glsl */`s2Occ = (1. - pvJoint * .5) * (1. - pvBake.g * .8); s2Self = 1. - pvBake.g * .45;`;

// Bakes contact shade (g) and grime (b) over `area` [x0, z0, w, d]. blocks: [[x0, z0, x1, z1] | [x, z, r]]
function bake(area, blocks, n = 256) {
  const [x0, z0, w, d] = area, data = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = x0 + ((i + 0.5) / n) * w, z = z0 + ((j + 0.5) / n) * d;
    let near = 99;
    for (const b of blocks) {
      const q = b.length === 3 ? Math.hypot(x - b[0], z - b[1]) - b[2] : Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - z, 0, z - b[3]));
      if (q < near) near = q;
    }
    near = Math.max(near, 0);
    const o = (j * n + i) * 4;
    data[o + 1] = 255 * Math.exp(-near / 0.9);
    data[o + 2] = 255 * Math.exp(-near / 3.5) * 0.8;
    data[o + 3] = 255;
  }
  const t = new THREE.DataTexture(data, n, n); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

export async function paving(R, o = {}) {
  const level = R.q.level ?? 2, area = o.area || [-28, -24, 56, 56];
  const tex = (p, q) => R.assets.texture(p, q);
  const [crest, grain, relief] = await Promise.all([
    tex('assets/ball/tex/crest.webp', { flipY: true, aniso: 4 }),
    tex('assets/gfx/tex/plaster_rough.webp', { srgb: true, repeat: true, aniso: level > 1 ? 8 : 2 }),
    level > 0 ? tex('assets/gfx/tex/plaster_rough_n.webp', { repeat: true, aniso: level > 1 ? 8 : 2 }) : null,
  ]);
  const map = bake(area, o.blocks || [], level > 1 ? 256 : 128);
  const cols = o.colors || ['#80756a', '#9a9082', '#6e645a', '#928879', '#615a52'];
  const U = {
    uCrest: { value: crest }, uGrain: { value: grain }, uRelief: { value: relief || grain }, uBake: { value: map },
    uStone: { value: cols.map(c => new THREE.Color(c)) }, uArea: { value: new THREE.Vector4(...area) },
    uLook: { value: new THREE.Vector4(1 / 0.51, 0.5, o.rough ?? 0.62, 0.012) },
  };
  const m = R.shade(new THREE.MeshStandardMaterial({ roughness: 0.6 }), { lite: true, rim: 0.3 });
  m.name = 'bal_paving';
  R.extend(m, { fpars: (level > 0 ? '#define PV_RELIEF\n' : '') + PARS, color: COLOR, rough: ROUGH, normal: NORMAL, emit: EMIT }, U);
  const g = new THREE.PlaneGeometry(area[2], area[3]).rotateX(-Math.PI / 2).translate(area[0] + area[2] / 2, 0, area[1] + area[3] / 2);
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.castShadow = false; mesh.userData.gfx = true; mesh.userData.own = true; mesh.name = 'paving';
  mesh.userData.free = () => map.dispose();
  return mesh;
}
