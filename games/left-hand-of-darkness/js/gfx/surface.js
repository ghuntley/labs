// Shading shared by the surfaces of every model: silhouette parallax occlusion mapping, self-shadowing,
// rounded and worn corners, weathering, imperfections, panel seams, bounce, rim and scattered light.
// Reads the per-vertex shape written by relief.js.

// How each family of surfaces ages.
// cav: shade in the hollows. wear: [colour, amount, roughness change]. grime, streak, moss, flaw (imperfections),
// bevel (m), sss: light scattered through, bump: extra relief shading from the height map, seam: panel seams,
// bare: metal under worn paint, rust: grime runs orange.
const FAM = {
  stone: { cav: 0.38, wear: [[1.35, 1.32, 1.28], 0.7, 0.05], grime: 0.8, streak: 0.8, moss: 0.5, flaw: 0.5, bevel: 0.03 },
  wood: { cav: 0.4, wear: [[1.6, 1.45, 1.25], 0.75, -0.12], grime: 0.5, streak: 0.4, moss: 0.1, flaw: 0.8, bevel: 0.012 },
  fine: { cav: 0.25, wear: [[1.5, 1.38, 1.2], 0.6, -0.15], grime: 0.25, streak: 0.1, moss: 0, flaw: 1, bevel: 0.008 },
  cast: { cav: 0.4, wear: [[1.3, 1.3, 1.28], 0.6, 0.05], grime: 0.8, streak: 1, moss: 0.25, flaw: 0.7, bevel: 0.025, bump: 1 },
  plate: { cav: 0.5, wear: [[1.8, 1.8, 1.85], 0.9, -0.2], grime: 0.6, streak: 0.7, moss: 0, flaw: 1, bevel: 0.01, bump: 0.6, rust: 1 },
  earth: { cav: 0.4, wear: [[1.1, 1.1, 1.1], 0.2, 0], grime: 0.3, streak: 0.2, moss: 0, flaw: 0.3, bevel: 0.03 },
  wild: { cav: 0.4, wear: [[1.2, 1.2, 1.2], 0.3, 0], grime: 0.4, streak: 0.4, moss: 0.6, flaw: 0.3, bevel: 0.03 },
  cloth: { cav: 0, wear: [[1.25, 1.22, 1.2], 0.4, 0], grime: 0.2, streak: 0, moss: 0, flaw: 0.4, bevel: 0.01, sss: 0.5 },
  hide: { cav: 0, wear: [[1.7, 1.55, 1.4], 0.8, -0.15], grime: 0.2, streak: 0, moss: 0, flaw: 1, bevel: 0.008 },
  plaster: { cav: 0, wear: [[0.8, 0.78, 0.75], 0.5, 0.05], grime: 0.6, streak: 0.5, moss: 0, flaw: 0.8, bevel: 0.015 },
  snow: { cav: 0.12, wear: [[1, 1, 1], 0, 0], grime: 0, streak: 0, moss: 0, flaw: 0.2, bevel: 0.04, sss: 1 },
  steel: { cav: 0, wear: [[2.2, 2.2, 2.2], 0.9, -0.15], grime: 0.5, streak: 0.3, moss: 0, flaw: 1, bevel: 0.008, seam: 1 },
  gloss: { cav: 0, wear: [[1, 1, 1], 0.55, 0.05], grime: 0.5, streak: 0.4, moss: 0, flaw: 1, bevel: 0.01, seam: 1, bare: 1 },
  plain: { cav: 0, wear: [[1.3, 1.28, 1.25], 0.5, 0], grime: 0.4, streak: 0.3, moss: 0, flaw: 0.8, bevel: 0.008, seam: 0.6, sss: 0.25 },
};
const OF = {
  castle: 'stone', red: 'stone', rubble: 'stone', pale: 'stone', ashlar: 'stone', slate: 'stone', cobble: 'stone', flag: 'stone', paving: 'stone',
  rock: 'wild', basalt: 'wild', cliff: 'wild', bark: 'wild', scanA: 'wild', scanB: 'wild', scanC: 'wild',
  planks: 'wood', timber: 'wood', raw: 'wood', boards: 'fine', panel: 'fine', wood: 'fine',
  concrete: 'cast', floor: 'cast', ribbed: 'cast', metal: 'plate', iron: 'plate',
  wool: 'cloth', fleece: 'cloth', brocade: 'cloth', carpet: 'cloth', leather: 'hide', plaster: 'plaster', snow: 'snow', drift: 'snow',
  steel: 'steel', gloss: 'gloss', plain: 'plain',
};
export const family = n => FAM[OF[n] || 'earth'];

export function surfaceUniforms(THREE, name, baked) {
  const F = family(name), inn = baked ? 0.45 : 1, [wc, wa, wr] = F.wear;
  return {
    uS0: { value: new THREE.Vector4(F.cav * (baked ? 0.7 : 1), wa, F.grime * inn, F.flaw) },
    uS1: { value: new THREE.Vector4(wc[0], wc[1], wc[2], wr) },
    uS2: { value: new THREE.Vector4(F.bevel, F.streak * (baked ? 0.15 : 1), baked ? 0 : F.moss, F.sss || 0) },
    uS3: { value: new THREE.Vector4(F.bump || 0, F.seam || 0, F.bare || 0, F.rust || 0) },
  };
}

export const SURF_VHEAD = 'attribute vec4 edge; attribute vec4 shell; varying vec4 vEdge; varying vec4 vShell; varying vec2 vSUv;';
export const SURF_VBEGIN = 'vEdge = edge; vShell = shell; vSUv = uv;';

// Light that wraps past the terminator and glows through thin things, for every direct light.
export const SCATTER = (tint, k) => `
  { float nl = dot(geometryNormal, directLight.direction);
    vec3 wrapL = max((vec3(nl) + ${tint} * .6) / (1. + ${tint} * .6), 0.) - dotNL;
    float thru = pow(saturate(dot(geometryViewDir, -normalize(directLight.direction + geometryNormal * .4))), 4.);
    reflectedLight.directDiffuse += (max(wrapL, 0.) * .5 + thru * ${tint} * .35) * directLight.color * BRDF_Lambert(material.diffuseColor) * (${k}); }`;

export function surfHead(pom) {
  return `
varying vec4 vEdge; varying vec4 vShell; varying vec2 vSUv;
uniform vec4 uS0, uS1, uS2, uS3, uPom, uLamp; uniform sampler2D tWear; uniform vec3 uBounce, uRimC, uGreen;
float gSss = 0.; float gShade = 1.;
${pom ? `uniform sampler2D tH;
float hAt(vec2 p, float lod){ return textureLod(tH, p, lod).r; }` : ''}
vec4 bits4(float m){ return mod(floor(m / vec4(1., 2., 4., 8.) + .01), 2.); }
`;
}

// Everything up to the base colour.
export function surfMap(tier, pom, tex, cut) {
  const MAX = [0, 6, 10, 20, 32][tier], SMAX = [0, 0, 3, 6, 10][tier];
  return `
  vec3 gN = normalize(vNormal); float gDist = length(vViewPosition); vec3 gV = vViewPosition / gDist;
  vec2 sUv = vSUv, sDx = dFdx(sUv), sDy = dFdy(sUv);
  vec3 q1 = dFdx(-vViewPosition), q2 = dFdy(-vViewPosition);
  float gDet = sDx.x * sDy.y - sDy.x * sDx.y; gDet = abs(gDet) < 1e-14 ? 1e-14 : gDet;
  vec3 gT = (q1 * sDy.y - q2 * sDx.y) / gDet, gB = (q2 * sDx.x - q1 * sDy.x) / gDet;
  float gtt = max(dot(gT, gT), 1e-8), gbb = max(dot(gB, gB), 1e-8), gtb = dot(gT, gB);
  float gId = 1. / max(gtt * gbb - gtb * gtb, 1e-12);
  vec3 gU = (gT * gbb - gB * gtb) * gId, gW = (gB * gtt - gT * gtb) * gId;
  float gM = sqrt(sqrt(gtt * gbb));
  vec3 gTn = gT * inversesqrt(gtt), gBn = gB * inversesqrt(gbb);
  float gPx = max(length(q1), length(q2)); // metres under one pixel
  bool gFlat = vShell.z < -.5, gRect = gFlat && vEdge.x < 500.;
  float gMask = gFlat ? floor(vShell.y + .5) : 0.;
  vec4 gCorner = bits4(mod(gMask, 16.)), gCut = bits4(floor(gMask / 16.));
  vec4 gE = vEdge;
  vec2 gSize = vec2(vEdge.x + vEdge.y, vEdge.z + vEdge.w) * gM;
  float hgt = 1., pomK = 0., cav = 1.;
  ${pom ? `{
    float D = vShell.x * (1. - smoothstep(uPom.y * .6, uPom.y, gDist));
    // relief thinner than a pixel or so is not worth marching
    D *= smoothstep(.6, 2., D * gM / gPx);
    float lod = max(0., log2(max(length(sDx), length(sDy)) * 512.) - .5);
    if (D > 1e-5 && uPom.x > 0.) {
      pomK = D / max(vShell.x, 1e-6);
      float vz = max(dot(gV, gN), .1);
      vec2 full = -vec2(dot(gV, gU), dot(gV, gW)) / vz * (D * gM);
      float fl = length(full); if (fl > D * 7.) full *= D * 7. / fl;
      vec2 kc = gFlat ? vec2(0.) : vShell.yz * .8;
      float bend = .5 * dot(kc, full * full);
      float fEnd = 1.;
      bool open_ = false;
      ${cut ? `if (bend > 1e-7 && uPom.w > 0.) { float top = D / (2. * bend); if (top < 1.6) { fEnd = top * 2.; open_ = true; } else bend = 0.; }` : 'bend = 0.;'}
      ${cut ? `vec4 nearC = mix(vec4(1e3), gE, gCut); float rnd = min(min(nearC.x, nearC.y), min(nearC.z, nearC.w));
      bool edgey = rnd < D * 7.;` : ''}
      float n = floor(mix(min(uPom.x, ${MAX}.), max(4., uPom.x * .35), vz));
      float stp = fEnd / n, f = 0., prevF = 0., prevGap = 1., gap = 0.;
      float jit = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))));
      bool hit = false;
      for (int i = 0; i <= ${MAX}; i++) {
        if (float(i) > n) break;
        f = max(float(i) - jit * .5, 0.) * stp; if (float(i) == n) f = fEnd;
        vec2 o = full * f;
        float h = hAt(sUv + o, lod);
        ${cut ? `if (edgey) { vec4 l = nearC + vec4(o.x, -o.x, o.y, -o.y); float e = saturate(min(min(l.x, l.y), min(l.z, l.w)) / (D * 1.2)); h *= 1. - (1. - e) * (1. - e) * .55; }` : ''}
        float z = f * D - bend * f * f;
        gap = (1. - h) * D - z;
        if (gap <= 0.) { hit = true; break; }
        prevF = f; prevGap = gap;
      }
      if (hit && f > 0.) f = mix(prevF, f, saturate(prevGap / max(prevGap - gap, 1e-7)));
      vec2 o = full * f;
      ${cut ? `if (uPom.w > 0.) {
        if (!hit && open_) discard;
        if (edgey) { vec4 l = nearC + vec4(o.x, -o.x, o.y, -o.y); if (min(min(l.x, l.y), min(l.z, l.w)) < 0.) discard; }
      }` : ''}
      sUv += o; gE += vec4(o.x, -o.x, o.y, -o.y);
      hgt = hAt(sUv, lod);
      ${tier >= 2 ? `// the relief shades itself from the sun, or from the nearest lamp indoors
      vec3 Ld = uLamp.w > 0. ? normalize((viewMatrix * vec4(uLamp.xyz, 1.)).xyz + vViewPosition) : uSunV;
      float lz = dot(Ld, gN);
      if (uPom.z > 0. && lz > .02 && hgt < .97) {
        float rise = 1. - hgt;
        vec2 lo = vec2(dot(Ld, gU), dot(Ld, gW)) / max(lz, .15) * (D * gM * rise);
        float occ = 0.;
        for (int i = 1; i <= ${SMAX}; i++) {
          if (float(i) > uPom.z) break;
          float t = (float(i) - jit * .5) / min(uPom.z, ${SMAX}.);
          occ = max(occ, (hAt(sUv + lo * t, lod + .5) - (hgt + rise * t)) * (1. - t * .6));
        }
        gShade = 1. - saturate(occ * 5.) * .85 * pomK;
      }` : ''}
    } else hgt = hAt(sUv, lod);
    cav = mix(1., mix(1. - uS0.x, 1. + uS0.x * .3, smoothstep(.05, .75, hgt)), vShell.x > 0. ? 1. : 0.);
  }` : ''}
  ${tex ? 'diffuseColor *= textureGrad(map, sUv, sDx, sDy);' : ''}
  `;
}

// Weathering, wear and imperfections, after the tint.
export function surfColor(tier, pom, baked) {
  return `
  vec3 gWN = normalize(vWN);
  vec2 gP = sUv * gM; // metres across the surface
  vec2 gPdx = sDx * gM, gPdy = sDy * gM;
  float nearK = 1. - smoothstep(8., 30., gDist);
  vec3 flaw = gDist < 60. ? textureGrad(tWear, gP * .9 + .37, gPdx * .9, gPdy * .9).rgb : vec3(.4, 0., .5);
  float wall = 1. - smoothstep(.5, .8, abs(gWN.y));
  float gWear = 0., gGrime = 0., gSeam = 0.; vec2 gTilt = vec2(0.);
  diffuseColor.rgb *= cav;
  // smudges and scratches
  diffuseColor.rgb *= 1. + ((flaw.r - .4) * -.16 + flaw.g * .12 * nearK) * uS0.w;
  if (gRect) {
    vec4 em = mix(vec4(1e3), max(gE, 0.) * gM, gCorner);
    float e = min(min(em.x, em.y), min(em.z, em.w)), small = min(gSize.x, gSize.y);
    // micro-bevel: the normal rolls over toward each outer corner
    float bw = min(max(uS2.x, gPx * 1.5), small * .3);
    vec4 bv = 1. - smoothstep(0., bw, em); bv *= bv;
    gTilt = vec2(bv.y - bv.x, bv.w - bv.z) * 1.1 * (1. - smoothstep(bw * 2., bw * 6., gPx));
    float ww = min(uS2.x * 2.2 + .006, small * .3);
    float chip = flaw.b + ${pom ? '(hgt - .5) * .3' : '0.'};
    gWear = smoothstep(.45, .7, (1. - e / ww) * .7 + (chip - .5) * 1.4) * uS0.y * step(e, ww * 1.5);
    gWear *= 1. - smoothstep(ww, ww * 4., gPx);
    // rain runs down from the top of a wall
    if (uS2.y > 0. && wall > 0. && gSize.y > 1.5 && gDist < 80.) {
      float upv = (inverseTransformDirection(gBn, viewMatrix)).y;
      float below = (upv > 0. ? gE.w : gE.z) * gM;
      float run = textureGrad(uNoise, vec2(gP.x * .9, gP.y * .06), gPdx * vec2(.9, .06), gPdy * vec2(.9, .06)).g;
      float len = 1. + 3. * textureGrad(uNoise, vec2(gP.x * .23, .5), vec2(gPdx.x * .23, 0.), vec2(gPdy.x * .23, 0.)).r;
      gGrime += smoothstep(.5, .8, run) * (1. - smoothstep(0., len, below)) * uS2.y * wall * .8;
    }
    // panel seams on broad plain faces
    if (uS3.y > 0. && small > .7) {
      vec2 cnt = max(floor(gSize / 1.1 + .5), 1.), cell = gSize / cnt, lc = gE.xz * gM;
      vec2 sd = abs(fract(lc / cell + .5) - .5) * cell;
      vec2 inner = step(cell * .5, lc) * step(lc, gSize - cell * .5);
      float sw = max(.004, gPx);
      vec2 sm = (1. - smoothstep(sw * .5, sw * 1.5, sd)) * inner;
      gSeam = max(sm.x, sm.y) * uS3.y * saturate(.012 / sw);
      vec2 sg = sign(fract(lc / cell + .5) - .5);
      gTilt -= sg * (1. - smoothstep(0., sw * 3., sd)) * inner * .5 * uS3.y;
    }
  }
  // dirt splashed up from the ground
  if (uS0.z > 0. && gDist < 120.) {
    if (vShell.w < 1.7 && wall > 0.) { float gn = textureLod(uNoise, vec2(vW.x + vW.z, vW.y) * .35, log2(max(gPx * 90., 1.))).r;
      gGrime += (1. - smoothstep(-.1, .5 + gn * 1.1, vShell.w)) * wall * uS0.z * (.6 + .6 * gn); }
    gGrime += ${pom ? '(1. - hgt) * .35 * uS0.z * step(1e-6, vShell.x)' : '0.'};
  }
  gGrime = saturate(gGrime);
  vec3 dirt = mix(vec3(.55, .52, .48), vec3(.75, .45, .28), uS3.w);
  diffuseColor.rgb *= mix(vec3(1.), dirt, gGrime * .75);
  ${baked ? '' : `if (uS2.z > 0. && uGreen.x > 0. && gDist < 120.) {
    float mn = textureLod(uNoise, vW.xz * .21 + vW.y * .17, log2(max(gPx * 54., 1.))).g;
    float moss = smoothstep(.6, .8, mn + (1. - smoothstep(0., 1.6, vShell.w)) * .25 + gWN.y * .15 - gWN.z * .08) * uS2.z * uGreen.x;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.07, .1, .035) * (.6 + flaw.b), moss * .6); gGrime = max(gGrime, moss);
  }`}
  diffuseColor.rgb *= 1. - gSeam * .6;
  if (uS3.z > 0.) diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * 1.6, vec3(.3, .3, .32), .6), gWear);
  else diffuseColor.rgb = min(diffuseColor.rgb * mix(vec3(1.), uS1.rgb, gWear) + gWear * .015, vec3(1.));
  gSss = uS2.w;
  `;
}

export const SURF_ROUGH = `
  roughnessFactor += ((flaw.r - .4) * .35 + flaw.g * .2 * nearK) * uS0.w + uS1.w * gWear + gGrime * .12 + gSeam * .2;
`;
export const SURF_METAL = 'metalnessFactor = mix(metalnessFactor * (1. - gGrime * .5), 1., gWear * uS3.z);';

export const surfNormal = (pom, tex) => `
  { vec2 mn = vec2(0.);
  ${tex ? `#ifdef USE_NORMALMAP
  mn = (nT.xy * 2. - 1.) * normalScale;
  #endif` : 'mn = (flaw.gb - vec2(0., .5)) * vec2(.15, .12) * nearK * uS0.w;'}
  ${pom ? `if (uS3.x > 0. && pomK > 0.) { float e = 1.5 / 512.; vec2 g = vec2(hAt(sUv + vec2(e, 0.), 0.) - hgt, hAt(sUv + vec2(0., e), 0.) - hgt);
    mn -= g * uS3.x * 2.5 * pomK; }` : ''}
  mn += gTilt;
  normal = normalize(gN + gTn * mn.x + gBn * mn.y);
  }`;

// After the lights are summed.
export const surfLight = baked => `{
  reflectedLight.directDiffuse *= gShade; reflectedLight.directSpecular *= gShade;
  ${baked ? `// baked light has no direction of its own; let the relief answer the nearest lamp
  vec3 bl = uLamp.w > 0. ? normalize((viewMatrix * vec4(uLamp.xyz, 1.)).xyz + vViewPosition) : normalize(vec3(.3, .8, .5));
  float rel = clamp(1. + (dot(normal, bl) - dot(gN, bl)) * 1.1, .55, 1.5);
  reflectedLight.indirectDiffuse *= rel * mix(1., gShade, .6);` : `
  // light thrown back up off the ground
  reflectedLight.indirectDiffuse += diffuseColor.rgb * uBounce * saturate(.6 - gWN.y * .6) * (1. - metalnessFactor) * mix(.5, 1., vAO) * (1. - .5 * smoothstep(2., 20., vShell.w));`}
  float rimK = pow(1. - saturate(dot(normal, gV)), 4.);
  reflectedLight.indirectSpecular += uRimC * rimK * (.35 + .65 * saturate(gWN.y * .5 + .5)) * mix(vec3(1.), diffuseColor.rgb * 2., .5) * vAO;
}`;
