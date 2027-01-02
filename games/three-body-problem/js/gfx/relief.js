// Surface relief for built geometry: silhouette parallax occlusion mapping, self-shadowing,
// panel seams, imperfections, weathering and edge wear. Spliced into MeshStandardMaterial by mats.js.

// What a surface is made of decides how it ages.
export const STONE = 0, WOOD = 1, PAINT = 2, METAL = 3, SOFT = 4, EARTH = 5, GLAZE = 6;

// name: [relief depth in metres, kind, seam spacing in metres (u, v)]
export const RELIEF = {
  asphalt: [0.008, STONE], concrete: [0.015, STONE, 3, 3], precast: [0.05, STONE], floor: [0.008, STONE, 4, 4], epoxy: [0.003, PAINT, 4, 4], hangar: [0.012, STONE, 6, 6], paving: [0.03, STONE],
  plaster: [0.004, PAINT], oldplaster: [0.008, PAINT], wallpaper: [0.004, PAINT], brick: [0.04, STONE], block: [0.03, STONE],
  corrugated: [0.04, METAL], rust: [0.012, METAL], plate: [0.008, METAL], steel: [0.003, METAL, 1.5, 1.5],
  grass: [0.04, EARTH], drygrass: [0.04, EARTH], dirt: [0.05, EARTH], path: [0.05, EARTH], sand: [0.04, EARTH], rock: [0.16, STONE], basalt: [0.14, STONE],
  carved: [0.06, STONE], cliff: [0.6, STONE], forest: [0.05, EARTH], needles: [0.05, EARTH], bark: [0.045, WOOD], gravel: [0.04, EARTH],
  planks: [0.025, WOOD], wood: [0.006, WOOD], parquet: [0.005, WOOD], walnut: [0.002, WOOD], panel: [0.04, WOOD], siding: [0.025, PAINT], roof: [0.05, STONE], thatch: [0.1, EARTH],
  tile: [0.008, GLAZE], floortile: [0.008, GLAZE], lino: [0.003, PAINT], terrazzo: [0.002, GLAZE], marble: [0.003, GLAZE], carpet: [0.008, SOFT], hex: [0.012, SOFT],
  ceiling: [0.006, PAINT], fabric: [0.006, SOFT],
  // plain finishes: [0, kind, seam u, seam v, detail layer]
  matte: [0, PAINT, 0, 0, 5], satin: [0, PAINT, 0, 0, 5], gloss: [0, GLAZE, 1.25, 1.6, -1], metal: [0, METAL, 0, 0, 1], chrome: [0, METAL, 0, 0, -1], glass: [0, GLAZE, 0, 0, -1], mirror: [0, GLAZE, 0, 0, -1],
};
export const reliefOf = n => RELIEF[n]?.[0] || 0;

// Surfaces without a laid pattern are sampled in scattered patches so that no repeat shows.
// 2: patches shift both ways. 1: only along the courses.
export const SCATTER = { oldplaster: 2, plaster: 2, concrete: 2, floor: 2, asphalt: 2, epoxy: 2, hangar: 2, rust: 2, grass: 2, drygrass: 2, dirt: 2, path: 2, sand: 2, rock: 2, basalt: 2, cliff: 2, forest: 2, needles: 2, gravel: 2, lino: 2, carpet: 2, fabric: 2, steel: 2, wallpaper: 2, bark: 1, thatch: 1, walnut: 1 };

// How much of this each quality tier affords.
// steps: longest march; range: metres; least: shallowest relief worth marching; shade: self-shadow steps; carve: silhouette clipping
export const TIERS = [
  { steps: 0, range: 0, least: 9, shade: 0, carve: 0, wear: 0 },
  { steps: 6, range: 7, least: 0.025, shade: 0, carve: 1, wear: 1 },
  { steps: 12, range: 14, least: 0.012, shade: 0, carve: 1, wear: 2 },
  { steps: 28, range: 28, least: 0.003, shade: 8, carve: 1, wear: 2 },
  { steps: 40, range: 40, least: 0.002, shade: 12, carve: 1, wear: 2 },
  { steps: 10, range: 11, least: 0.015, shade: 0, carve: 1, wear: 2 }, // capable phones
];
export const LOOK = { tier: 3 };
export const tier = () => TIERS[LOOK.tier] || TIERS[0];

export const FORM_V = 'attribute vec4 aEdge; attribute vec2 aForm; varying vec4 vEdge; varying vec2 vForm;\n';

const f = x => (+x).toFixed(4);

// Shared lighting extras for every patched material: wrapped subsurface light, relief shadows, rim.
export function directChunk(src, { sss, shade }) {
  if (!sss && !shade) return src;
  let s = src;
  if (shade) s = s.replace('float dotNL = saturate( dot( geometryNormal, directLight.direction ) );', 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) ) * gShade;');
  const diffuse = 'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );';
  if (sss) s = s.replace(diffuse, `${diffuse}
	if ( gSss.a > 0.0 ) {
		// light that enters past the terminator and leaves reddened, plus light carried through thin parts
		float nl = dot( gSssN, directLight.direction );
		vec3 wrapd = saturate( ( vec3( nl ) + gSss.rgb ) / ( 1.0 + gSss.rgb ) );
		wrapd *= wrapd * ( 1.0 + gSss.rgb * 0.5 );
		vec3 extra = max( wrapd - saturate( nl ), 0.0 );
		float thru = pow( saturate( dot( geometryViewDir, -normalize( directLight.direction + gSssN * 0.35 ) ) ), 4.0 ) * gThru;
		reflectedLight.directDiffuse += directLight.color * ( extra + thru * gSss.rgb * 2.0 ) * gSss.a * BRDF_Lambert( material.diffuseContribution );
	}`);
  return (shade ? 'float gShade = 1.0;\n' : '') + (sss ? 'vec4 gSss = vec4(0.0); vec3 gSssN = vec3(0.0, 0.0, 1.0); float gThru = 0.0;\n' : '') + s;
}

export function surface({ name, ground, mapped, mixed, masked }) {
  const scat = mapped && tier().wear > 1 && !RELIEF[name]?.[2] ? SCATTER[name] || 0 : 0; if (scat) mixed = false;
  const T = tier(), R = RELIEF[name] || RELIEF.matte, [depth, kind, su = 0, , layer = -1] = R;
  const pom = mapped && T.steps > 0 && depth >= T.least;
  const carve = pom && T.carve && !ground && depth >= 0.008;
  const shade = pom && T.shade > 0 && depth >= 0.008;
  const seam = su > 0 && T.wear > 0;
  const det = !mapped && layer >= 0 && T.wear > 1;
  const grad = (pom && T.steps > 12) || !!scat, cav = mapped && (pom || T.wear > 1);
  const key = `${LOOK.tier}${cav ? 'V' : ''}${pom ? 'P' : ''}${carve ? 'C' : ''}${shade ? 'S' : ''}${seam ? 'J' : ''}${det ? 'D' : ''}${mapped ? 'M' : ''}${mixed ? 'X' : ''}${scat ? 'Z' + scat : ''}`;
  

  const tex1 = (t, uv) => (grad ? `textureGrad(${t}, ${uv}, ${uv === 'uv2' ? 'u2x, u2y' : 'gUx, gUy'})` : `texture2D(${t}, ${uv})`);
  const tex = (t, uv) => (scat && uv === 'gUv' ? `mix(${tex1(t, 'gUv + zA')}, ${tex1(t, 'gUv + zB')}, zW)` : tex1(t, uv));
  let pars = `varying vec4 vEdge; varying vec2 vForm;
uniform vec4 uRel; // depth, tile metres, seam u, seam v
uniform float uPomK; uniform vec4 uAge; // kind, imperfection, edge wear, detail layer
uniform sampler2D tWear;
`;
  if (cav) pars += 'uniform sampler2D tRelief;\n';
  if (det) pars += 'uniform highp sampler2DArray tDetail;\n';
  if (seam) pars += `// distance in metres to the nearest panel joint, and the way out of it
vec3 joint(vec2 m){ vec2 q = m / uRel.zw; vec2 g = (fract(q + 0.5) - 0.5) * uRel.zw; return abs(g.x) < abs(g.y) ? vec3(abs(g.x), sign(g.x), 0.0) : vec3(abs(g.y), 0.0, sign(g.y)); }
`;
  if (pom) pars += `float reliefAt(vec2 uv, float lod){
  float h = textureLod(tRelief, uv, lod).r;
  ${seam ? 'return min(h, mix(0.4, 1.0, smoothstep(0.001, 0.008, joint(uv * uRel.y).x)));' : 'return h;'}
}
`;

  // ---------------------------------------------------------------- before the albedo is read
  let pre = T.wear === 0 ? 'float gCav = 1.0, gH = 1.0, gMask = 1.0;' : `
vec3 gP = -vViewPosition; float gDist = length(gP); vec3 gV = -gP / gDist;
vec3 gN = normalize(vNormal);
vec3 gPx = dFdx(gP), gPy = dFdy(gP);
vec4 gEx = dFdx(vEdge), gEy = dFdy(vEdge);
float gPxM = max(length(gPx), length(gPy));
vec3 gC = cross(gPx, gPy); float gCl = length(gC); vec3 gG = gCl > 0.0 ? gC / gCl : gN;
vec3 gR1 = cross(gPy, gG), gR2 = cross(gG, gPx); float gDet = dot(gPx, gR1);
float gInv = abs(gDet) > 1e-14 ? 1.0 / gDet : 0.0; gR1 *= gInv; gR2 *= gInv;
vec4 gEdge = vEdge; float gCav = 1.0, gH = 1.0, gMask = 1.0; 
`;
  if (mapped) {
    pre += `vec2 gUv = vMapUv; ${pom || scat || (seam && T.wear > 1) ? 'vec2 gUx = dFdx(gUv), gUy = dFdy(gUv);' : ''}
${scat ? `// scattered patches: each region of the surface reads the scan from its own offset
float zI = textureLod(tNoise, gUv * 0.11 + 0.21, 2.0).r * 14.0 + textureLod(tNoise, gUv * 0.37, 2.0).g * 3.0;
float zK = floor(zI), zF = fract(zI);
vec2 zA = fract(sin(vec2(3.1, 7.3) * (zK + 1.0)) * 43.7), zB = fract(sin(vec2(3.1, 7.3) * (zK + 2.0)) * 43.7);
${scat === 1 ? 'zA.x = 0.0; zB.x = 0.0;' : ''}
float zW = smoothstep(0.3, 0.7, zF);
vec2 zO = zW > 0.5 ? zB : zA;` : ''}
${mixed ? `mat2 rot = mat2(.8, .6, -.6, .8);
float bl = smoothstep(.35, .65, texture2D(tNoise, vW.xz * .05).r) * .7;` : ''}
`;
    if (pom) pre += `{
  float D = min(uRel.x, vForm.x) * uPom.y * (1.0 - smoothstep(uPom.x * 0.6, uPom.x, gDist / uPomK));
  float c = dot(gN, gV);
  if (D > 0.0005 && c > 0.02 && gInv != 0.0) {
    vec3 lat = -(gV - gN * c);
    float rad = vForm.y, A, B = 0.0, S; bool exits = false;
    if (rad > 0.0) {
      // the surface falls away beneath a grazing ray
      float k = (1.0 - c * c) / (2.0 * rad) + 1e-5, disc = c * c - 4.0 * k * D;
      if (disc < 0.0) { S = c / k; exits = true; } else S = (c - sqrt(disc)) / (2.0 * k);
      if (S > D * 8.0) { S = D * 8.0; exits = false; }
      A = c * S / D; B = k * S * S / D;
    } else {
      float cc = max(c, ${carve ? '0.14' : '0.2'}); S = D / cc; A = 1.0;
    }
    vec3 trav = lat * S;
    float ta = dot(gR1, trav), tb = dot(gR2, trav);
    float px = length(vec2(ta, tb));
    if (px > 0.75 || exits) {
      vec2 duv = gUx * ta + gUy * tb;
      vec2 sz = vec2(textureSize(tRelief, 0));
      float lod = max(0.0, 0.5 * log2(max(dot(gUx * sz, gUx * sz), dot(gUy * sz, gUy * sz))) - 0.5);
      vec2 o0 = gUv${scat ? ' + zO' : ''}, o1 = duv;
      ${mixed ? 'if (bl > 0.35) { o0 = rot * gUv * .43 + .37; o1 = rot * duv * .43; lod = max(lod - 1.2, 0.0); }' : ''}
      float n = clamp(px * 0.7, 4.0, float(${T.steps}));
      float dt = 1.0 / n, t = 0.0, tPrev = 0.0, gapPrev = 1.0 - reliefAt(o0, lod), gap = gapPrev;
      float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      bool hit = gapPrev <= 0.002;
      if (!hit) {
        t = dt * (0.5 + 0.5 * jit);
        for (int i = 0; i < ${T.steps + 1}; i++) {
          float z = A * t - B * t * t;
          gap = (1.0 - reliefAt(o0 + o1 * t, lod)) - z;
          if (gap <= 0.0) { hit = true; break; }
          tPrev = t; gapPrev = gap;
          if (t >= 1.0) break;
          t = min(t + dt, 1.0);
        }
        if (hit) {
          ${T.steps > 10 ? `for (int i = 0; i < 3; i++) { float m = 0.5 * (t + tPrev); float g = (1.0 - reliefAt(o0 + o1 * m, lod)) - (A * m - B * m * m);
            if (g <= 0.0) { t = m; gap = g; } else { tPrev = m; gapPrev = g; } }` : ''}
          t = mix(tPrev, t, clamp(gapPrev / max(gapPrev - gap, 1e-5), 0.0, 1.0));
        } else t = exits ? t : 1.0;
      }
      ${carve ? `if (exits && !hit) discard;
      gEdge = vEdge + (gEx * ta + gEy * tb) * t;
      if (min(min(gEdge.x, gEdge.y), min(gEdge.z, gEdge.w)) < 0.0) discard;` : 'if (exits && !hit) t = 0.5;'}
      gUv += duv * t;
      ${shade ? `#if NUM_DIR_LIGHTS > 0
      vec3 L = directionalLights[0].direction; float lc = dot(gN, L);
      float z0 = A * t - B * t * t;
      if (lc > 0.05 && z0 > 0.03) {
        vec3 lt = (L - gN * lc) / max(lc, 0.2) * D * z0;
        vec2 luv = gUx * dot(gR1, lt) + gUy * dot(gR2, lt);
        ${mixed ? 'if (bl > 0.35) luv = rot * luv * .43;' : ''}
        vec2 h0 = o0 + o1 * t; float occ = 0.0;
        for (int i = 1; i <= ${T.shade}; i++) {
          float s = (float(i) - 0.5 * jit) / ${f(T.shade)};
          float over = z0 * (1.0 - s) - (1.0 - reliefAt(h0 + luv * s, lod + 0.5));
          occ = max(occ, over * (1.0 - s * 0.6));
        }
        gShade = 1.0 - smoothstep(0.02, 0.35, occ) * ${kind === EARTH ? '0.5' : '0.75'};
      }
      #endif` : ''}
    }
  }
}
`;
    pre += `${mixed ? `vec2 uv2 = rot * gUv * .43 + .37; ${grad ? 'vec2 u2x = rot * gUx * .43, u2y = rot * gUy * .43;' : ''}
${cav ? `vec3 rel = ${tex('tRelief', 'gUv')}.rgb;` : ''}
diffuseColor *= mix(${tex('map', 'gUv')}, ${tex('map', 'uv2')}, bl);` : `${cav ? `vec3 rel = ${tex('tRelief', 'gUv')}.rgb;` : ''}
diffuseColor *= ${tex('map', 'gUv')};`}
${cav ? `{ float deep = smoothstep(0.002, 0.03, uRel.x); gH = mix(0.8, rel.r, 0.25 + 0.75 * deep); gCav = mix(1.0, rel.g, 0.2 + 0.6 * deep); } ${masked ? 'gMask = rel.b;' : ''}` : ''}
`;
  }

  // planar coordinates in metres for overlays
  pre += `vec2 gM = ${mapped ? 'gUv * uRel.y' : 'abs(vWN.y) > 0.7 ? vW.xz : vec2(dot(vW.xz, normalize(vec2(vWN.z, -vWN.x) + 1e-5)), -vW.y)'};
`;
  pre += `vec3 nz = texture2D(tNoise, vW.xz * 0.021 + vW.y * 0.013).rgb;
diffuseColor.rgb *= 1.0 + (nz.r - 0.5) * uM.y * 2.0;
${scat ? `// broad drift in tone and warmth across many tiles
{ vec2 mq = abs(vWN.y) > 0.7 ? vW.xz : vec2(vW.x + vW.z, vW.y);
  vec3 mz = texture2D(tNoise, mq * ${ground || kind === EARTH ? '0.043' : '0.09'} + 0.5).rgb;
  diffuseColor.rgb *= (1.0 + (mz.g - 0.5) * ${ground || kind === EARTH ? '0.5' : '0.16'}) * mix(vec3(1.0), ${kind === EARTH ? 'vec3(1.08, 1.0, 0.88)' : 'vec3(1.03, 1.0, 0.96)'}, smoothstep(0.3, 0.7, mz.r)); }` : ''}
${ground ? '' : 'diffuseColor.rgb *= mix(0.8, 1.0, smoothstep(-0.1, 1.2, vW.y + step(0.7, abs(vWN.y)) * 9.0 + step(vW.y, -0.2) * 9.0));'}
`;

  // ---------------------------------------------------------------- after vertex colour
  let post = `
float gRoughAdd = 0.0, gMetal = -1.0, gWorn = 0.0, gDirt = 0.0; vec3 gBend = vec3(0.0);
`;
  if (T.wear === 1) post += `{
// the lean version for phones: one lookup feeds imperfections, grime and worn edges
float kind = uAge.x, age = uAgeW.x; vec3 wr = texture2D(tWear, gM * 0.43).rgb;
float gE = min(min(gEdge.x, gEdge.y), min(gEdge.z, gEdge.w));
gRoughAdd = (wr.r - 0.5) * 0.3 * uAge.y + wr.g * 0.1 * uAge.y;
if (kind < 4.5 || kind > 5.5) {
  float wall = 1.0 - step(0.7, abs(vWN.y));
  gDirt = clamp(((wr.b - 0.5) * 1.0 + exp(-max(vW.y - uFieldY, 0.0) * 2.6) * wall * 0.6 - 0.5 + age * 0.4) * age * 1.0, 0.0, 0.45);
  diffuseColor.rgb *= 1.0 - gDirt * 0.4; gRoughAdd += gDirt * 0.25;
  gWorn = (1.0 - smoothstep(0.0, 0.01 + 0.04 * wr.r * (0.5 + age), gE)) * min(uAge.z, 1.0) * 0.6;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.4 + 0.03, gWorn);
}
${seam ? `{ float w = max(0.005, gPxM); diffuseColor.rgb *= 1.0 - (1.0 - smoothstep(w * 0.5, w * 1.5, joint(gM).x)) * min(1.0, 0.01 / w) * 0.4; }` : ''}
}`;
  if (T.wear > 1) {
    post += 'float gE = min(min(gEdge.x, gEdge.y), min(gEdge.z, gEdge.w));\n';
    post += `{
float kind = uAge.x, age = uAgeW.x;
vec3 wr = texture2D(tWear, gM * 0.43).rgb;
vec3 wr2 = texture2D(tWear, gM * 1.37 + 0.31).rgb;
float up = vWN.y, wall = 1.0 - smoothstep(0.5, 0.8, abs(up));
float near = 1.0 - smoothstep(0.01, 0.05, gPxM);
bool soft = kind > 3.5 && kind < 5.5, earth = kind > 4.5 && kind < 5.5, metal = kind > 2.5 && kind < 3.5, glaze = kind > 5.5, wood = kind > 0.5 && kind < 1.5;
// imperfections: handling marks and fine scratches break up every highlight
float imp = uAge.y * (0.6 + age * 0.8);
gRoughAdd += ((wr.r - 0.5) * 0.24 + (wr2.r - 0.5) * 0.12) * imp + wr2.g * 0.2 * imp * near + wr.g * 0.1 * imp;
if (!earth) diffuseColor.rgb *= 1.0 + ((wr.r - 0.5) * 0.06 + wr2.g * (metal ? 0.12 : 0.04) * near) * imp;
`;
    if (det) post += `{ vec4 d = texture(tDetail, vec3(gM * (metal ? 1.2 : 0.9), uAge.w));
  vec2 q = (d.xy * 2.0 - 1.0) * 0.25; gRoughAdd += (d.b - 0.5) * 0.2; diffuseColor.rgb *= 1.0 + (d.a - 0.5) * 0.4;
  vec3 tx = normalize(cross(abs(vWN.y) > 0.7 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0), vWN)), ty = cross(vWN, tx);
  gBend += mat3(viewMatrix) * (tx * q.x + ty * q.y); }
`;
    if (seam) post += `{ vec3 j = joint(gM); float w = max(0.004, gPxM * 0.75), cut = (1.0 - smoothstep(w * 0.5, w * 1.5, j.x)) * min(1.0, 0.008 / w);
  diffuseColor.rgb *= 1.0 - cut * 0.4; gCav *= 1.0 - cut * 0.4; gRoughAdd += cut * 0.3;
  float lip = (1.0 - smoothstep(0.0, w * 2.5, j.x)) * 0.35 * min(1.0, 0.015 / w);
  ${mapped ? `vec3 tu = gPx * gUx.x + gPy * gUy.x, tv = gPx * gUx.y + gPy * gUy.y;` : `vec3 tu = mat3(viewMatrix) * (abs(vWN.y) > 0.7 ? vec3(1.0, 0.0, 0.0) : normalize(vec3(vWN.z, 0.0, -vWN.x) + 1e-5)), tv = mat3(viewMatrix) * (abs(vWN.y) > 0.7 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, -1.0, 0.0));`}
  vec3 jb = tu / max(length(tu), 1e-12) * j.y + tv / max(length(tv), 1e-12) * j.z;
  gBend -= jb * lip; }
`;
    post += `// weathering: grime climbing from the floor, streaks down walls, dirt in the hollows, dust on top
if (!earth && age > 0.0) {
  float w = age * (glaze ? 0.4 : metal ? 0.6 : kind > 1.5 && kind < 2.5 ? 0.7 : 1.0);
  // broad level surfaces are walked on and weather more evenly than ledges
  float broad = ${ground ? '1.0' : 'step(vForm.y, -0.5) * step(0.5, up)'};
  w *= 1.0 - broad * 0.65;
  float streak = texture2D(tWear, vec2(gM.x * 0.3, gM.y * 0.07) + 0.5).b;
  float foot = exp(-max(vW.y - uFieldY, 0.0) * 2.6) * wall;
  // indoors dirt gathers where feet and hands reach; rain streaks belong outside
  float g = (wr.b - 0.5) * 0.8 + (streak - 0.5) * mix(0.45, 1.1, uAgeW.z) * wall + foot * 0.6 + (0.7 - gH) * 0.4 + (1.0 - gCav) * 0.8;
  gDirt = clamp(smoothstep(0.55 - w * 0.45, 1.4 - w * 0.45, g) * w * 0.9, 0.0, 0.55);
  vec3 grime = metal ? vec3(0.12, 0.06, 0.03) : wood ? vec3(0.05, 0.04, 0.03) : vec3(0.07, 0.062, 0.05);
  diffuseColor.rgb = mix(diffuseColor.rgb, metal ? mix(diffuseColor.rgb * 0.5, grime, 0.6) : diffuseColor.rgb * vec3(0.62, 0.59, 0.55), gDirt * 0.8);
  gRoughAdd += gDirt * 0.25;
  if (metal) gMetal = 1.0 - gDirt * 0.7;
  float dust = smoothstep(0.6, 0.95, up) * (0.45 + 0.55 * smoothstep(0.3, 0.8, wr.r)) * max(w - 0.2, 0.0) * 0.2 * (1.0 - broad * 0.8);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, vec3(0.3, 0.28, 0.25), 0.7), dust); gRoughAdd += dust * 0.6;
  // moss and damp outdoors
  float moss = uAgeW.y * (1.0 - broad * 0.8) * smoothstep(0.7, 1.0, wr.b + foot * 0.25 + (0.8 - gH) * 0.25 + max(up, 0.0) * 0.08) * (kind < 1.5 ? 1.0 : 0.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.07, 0.02), moss * 0.6); gRoughAdd += moss * 0.3;
}
// edge wear: knocks and handling polish or chip every exposed arris
if (gE < 0.2 && !soft) {
  float reach = (0.008 + 0.03 * age) * uAge.z * (0.3 + 2.4 * wr2.b * wr.r);
  float chip = 1.0 - smoothstep(reach * 0.5, reach, gE + (wr2.r - 0.5) * reach * 0.8);
  gWorn = chip * clamp(0.3 + age * 0.8, 0.0, 0.85) * min(uAge.z, 1.0);
  vec3 base = diffuseColor.rgb;
  if (metal) { diffuseColor.rgb = mix(base, min(base * 1.5 + 0.08, vec3(0.9)), gWorn); gRoughAdd -= gWorn * 0.2; gMetal = max(gMetal, gWorn); }
  else if (wood) { diffuseColor.rgb = mix(base, base * 1.35 + vec3(0.025, 0.02, 0.012), gWorn * 0.7); gRoughAdd += gWorn * 0.15; }
  else if (kind > 1.5 && kind < 2.5) { diffuseColor.rgb = mix(base, mix(base, vec3(0.36, 0.35, 0.33), 0.6), gWorn * 0.8); gRoughAdd += gWorn * 0.25; }
  else { diffuseColor.rgb = mix(base, base * 1.35 + 0.03, gWorn * 0.7); gRoughAdd += gWorn * 0.1; }
  // round the arris in the shading as well
  float rr = max(0.012, gPxM * 1.5), rb = 1.0 - smoothstep(0.0, rr, gE);
  if (rb > 0.0 && gInv != 0.0) {
    vec4 sel = step(gEdge, vec4(gE + 1e-5));
    vec3 out1 = -(gR1 * dot(gEx, sel) + gR2 * dot(gEy, sel));
    float l = length(out1); if (l > 1e-6) gBend += out1 / l * rb * 0.6;
  }
}
}
`;
  }

  let rough;
  if (mapped) rough = `vec3 nrm = ${tex('normalMap', 'gUv')}.rgb;
${mixed ? `{ vec3 n2 = ${tex('normalMap', 'uv2')}.rgb;` + ' n2.xy = ((((n2.xy * 2.0 - 1.0) * normalScale) * rot) * normalScale) * 0.5 + 0.5; nrm = mix(nrm, n2, bl); }' : ''}
float roughnessFactor = clamp(nrm.b * uM.x + gRoughAdd * mix(0.45, 0.8, clamp(nrm.b * uM.x * 1.6, 0.0, 1.0)), 0.05, 1.0);`;
  else rough = `float roughnessFactor = clamp(roughness * uM.x + gRoughAdd * (0.25 + roughness * 0.75)${T.wear ? '' : ' + (texture2D(tNoise, vW.xy * 0.9 + vW.z * 0.7).g - 0.5) * 0.25 * (0.4 + roughness)'}, 0.05, 1.0);`;

  const metal = `float metalnessFactor = min(metalness${masked && cav ? ' * gMask * 1.6' : ''}, 1.0);
if (gMetal >= 0.0) metalnessFactor = max(metalnessFactor * gMetal, gWorn * metalness);`;

  const normal = (mapped ? '{ vec3 mapN; mapN.xy = (nrm.xy * 2.0 - 1.0) * normalScale; mapN.z = sqrt(max(0.0, 1.0 - dot(mapN.xy, mapN.xy))); normal = normalize(tbn * mapN); }\n' : '') + 'normal = normalize(normal + gBend);';

  return { key, pars, pre, post, rough, metal, normal, shade, pom, carve, det, cav, sss: kind === SOFT && name === 'fabric' };
}
