// GLSL for special library materials: facades with interior mapping, glass, water, screens, void floor.

// mxM[6] = bay width, storey height, window width fraction, window height fraction
// mxM[7] = lit fraction override (-1 auto), glow, seed, room depth
// mxM[8].xy = frame / style extras
export const FACADE_PARS = /* glsl */`
float mxGlass = 0.0;
vec3 mxInterior(vec2 cellId, vec2 f, vec3 rd, vec2 roomSize, float depth, float lit, float style){
  // f in 0..1 across the room opening; rd in tangent space (x right, y up, z out of wall)
  vec3 ro = vec3(f * 2.0 - 1.0, 1.0);
  vec3 d = vec3(rd.x / (roomSize.x * 0.5), rd.y / (roomSize.y * 0.5), rd.z / (depth * 0.5));
  d.z = min(d.z, -1e-3);
  vec3 inv = 1.0 / (d + vec3(1e-5));
  vec3 t3 = (sign(d) - ro) * inv;
  t3.z = (-1.0 - ro.z) * inv.z;
  float t = min(min(abs(t3.x), abs(t3.y)), t3.z);
  vec3 p = ro + d * t;
  float h1 = mxH12(cellId + 11.1), h2 = mxH12(cellId + 27.3), h3 = mxH12(cellId + 5.9);
  bool office = style < 1.5;
  vec3 wallC = office ? mix(vec3(0.55, 0.6, 0.58), vec3(0.7, 0.68, 0.62), h1) : mix(vec3(0.6, 0.5, 0.38), vec3(0.42, 0.48, 0.44), h1);
  vec3 lampC = office ? mix(vec3(0.8, 1.0, 0.95), vec3(1.0, 0.95, 0.85), step(0.7, h2)) : mix(vec3(1.0, 0.72, 0.42), vec3(0.75, 0.9, 1.0), step(0.8, h2));
  vec3 col; float lightK = 1.0;
  vec2 lp = vec2(h3 - 0.5, 0.0);
  if (t == t3.z) {            // back wall
    col = wallC;
    vec2 b = p.xy;
    float door = step(abs(b.x - (h2 - 0.5)), 0.22) * step(b.y, 0.35);
    col *= 1.0 - 0.6 * door;
    float furn = step(b.y, -0.45 + 0.25 * mxH12(vec2(floor(b.x * 3.0), h1 * 9.0)));
    col = mix(col, wallC * 0.25, furn);
    float pic = step(abs(b.x + (h3 - 0.5) * 1.2), 0.18) * step(abs(b.y - 0.2), 0.15) * step(0.4, h3);
    col = mix(col, vec3(0.2, 0.22, 0.25), pic * (1.0 - door));
  } else if (t == abs(t3.x)) { // side walls
    col = wallC * 0.8;
    float furn = step(p.y, -0.5 + 0.2 * step(0.5, fract(p.z * 1.5 + h1)));
    col = mix(col, wallC * 0.22, furn);
    if (office) col *= 0.85 + 0.15 * step(0.5, fract(p.z * 4.0));
  } else if (d.y > 0.0) {     // ceiling
    col = vec3(0.75);
    vec2 g = fract(p.xz * vec2(office ? 1.5 : 0.5, office ? 2.0 : 0.5) + (office ? 0.0 : 0.5)) - 0.5;
    float lamp = office ? step(abs(g.x), 0.25) * step(abs(g.y), 0.08) : smoothstep(0.12, 0.08, length(g));
    col += lampC * lamp * 12.0 * lit;
  } else {                    // floor
    col = office ? vec3(0.16, 0.18, 0.18) : vec3(0.25, 0.16, 0.1);
  }
  vec3 toL = vec3(lp.x, 0.8, lp.y) - p;
  lightK = 1.0 / (1.0 + dot(toL, toL) * 1.6);
  vec3 ap = 1.0 - abs(p);
  float ao = 0.6 + 0.4 * smoothstep(0.0, 0.6, ap.x + ap.y + ap.z - max(max(ap.x, ap.y), ap.z));
  float depthK = mix(1.0, 0.6, saturate(-p.z * 0.5 + 0.5));
  // mid-room silhouette card: desks, people, partitions
  float tm = (0.1 - ro.z) * inv.z;
  vec3 pm = ro + d * tm;
  float card = 0.0;
  if (tm < t) {
    float sx = pm.x * 2.0 + h1 * 10.0;
    float hgt = -0.55 + 0.35 * mxH12(vec2(floor(sx), h2 * 31.0)) + (office ? 0.0 : 0.1);
    card = step(pm.y, hgt) * step(0.3, mxH12(vec2(floor(sx * 0.5), 4.0 + h3)));
    if (!office && h3 > 0.6) card = max(card, step(abs(pm.x - 0.6), 0.25) * step(pm.y, 0.5));
  }
  vec3 day = MX_AMB0.rgb * 0.22 * depthK * (0.4 + MX_MISC2.w);
  vec3 inside = col * (day + lampC * lit * lightK * 2.2 * ao);
  inside = mix(inside, (day * 0.3 + lampC * lit * 0.12) * (0.5 + col), card);
  return inside;
}
`;

export const FACADE = /* glsl */`
#if defined(MX_FACADE)
vec2 mxG2 = mxUvM / mxM[6].xy;
vec2 mxFw = fwidth(mxG2);
float mxUs = dot(dFdx(vMxW), cross(vec3(0.0, 1.0, 0.0), mxNw)) * dFdx(mxUvM.x) + dot(dFdy(vMxW), cross(vec3(0.0, 1.0, 0.0), mxNw)) * dFdy(mxUvM.x);
if (abs(mxNw.y) < 0.6) {
  float style = float(MX_FACADE);
  vec2 bay = mxM[6].xy;
  vec2 g = mxG2;
  vec2 id = floor(g), f = fract(g);
  float seed = mxM[7].z + floor(dot(mxNw, vec3(3.0, 0.0, 7.0)) * 2.0 + 0.5);
  // rooms span one or more bays
  float span = style < 0.5 ? 2.0 : style < 1.5 ? 3.0 : 1.0;
  vec2 rid = vec2(floor(g.x / span), id.y) + seed * 13.7;
  float aa = max(max(mxFw.x, mxFw.y), 1e-4);
  vec2 wsz = mxM[6].zw;
  vec2 wc = vec2(0.5, style < 0.5 ? 0.56 : style < 1.5 ? 0.54 : 0.52);
  if (style > 3.5) wc = vec2(0.5);
  vec2 q = (f - wc) / wsz;               // -0.5..0.5 inside the window
  vec2 e2 = (0.5 - abs(q)) * wsz * bay;  // metres from the window edge
  float edge = min(e2.x, e2.y);
  float px = aa * bay.x;
  float win = smoothstep(-px, px, edge);
  if (style > 3.5) win = 1.0;

  // wall treatment
  vec3 wallC = diffuseColor.rgb;
  float fl = f.y * bay.y;
  if (style < 0.5) {        // precast office: spandrel joints
    wallC *= 0.8 + 0.2 * smoothstep(0.0, 0.04 + px, min(f.x, 1.0 - f.x) * bay.x);
    wallC *= 0.85 + 0.15 * smoothstep(0.0, 0.05 + px, abs(fl - 0.9));
  } else if (style < 1.5) { // curtain wall spandrel
    wallC = mix(wallC * 0.35, vec3(0.03, 0.05, 0.055), 0.6);
    roughnessFactor = 0.18; metalnessFactor = 0.6;
  } else if (style < 2.5) { // brick with stone lintel and sill
    float lint = step(abs(q.x), 0.58) * step(0.5, q.y) * step(q.y, 0.62);
    float sill = step(abs(q.x), 0.6) * step(q.y, -0.5) * step(-0.58, q.y);
    wallC = mix(wallC, vec3(0.42, 0.4, 0.36), max(lint, sill));
    float under = step(abs(q.x), 0.5) * step(q.y, -0.58) * (nz2.g);
    wallC *= 1.0 - 0.35 * under;
  } else if (style < 3.5) { // old stone: cornice each floor, pilasters
    float corn = smoothstep(0.86, 0.9, f.y) ;
    wallC *= 1.0 - 0.45 * smoothstep(0.80, 0.86, f.y) * (1.0 - corn) ;
    wallC *= 1.0 + 0.25 * corn;
    float pil = smoothstep(0.1, 0.08, min(f.x, 1.0 - f.x));
    wallC *= 1.0 + 0.18 * pil;
    float sur = step(abs(q.x), 0.62) * step(abs(q.y), 0.6);
    wallC = mix(wallC, wallC * 1.25 + 0.03, sur);
    nrm.y += (smoothstep(0.84, 0.88, f.y) - smoothstep(0.9, 0.94, f.y)) * -0.8;
  }
  // grime streaks under windows
  wallC *= 1.0 - 0.25 * smoothstep(0.5, 0.9, nz2.r) * step(q.y, -0.5) * step(abs(q.x), 0.5);

  // tangent frame
  vec3 Nw = mxNw;
  vec3 Tw = normalize(cross(vec3(0.0, 1.0, 0.0), Nw));
  #if !defined(MX_WORLDUV)
  if (mxUs < 0.0) Tw = -Tw; // follow the authored u direction
  #endif
  vec3 V = normalize(vMxW - cameraPosition);
  vec3 rd = vec3(dot(V, Tw), V.y, dot(V, Nw));

  float litF = mxM[7].x >= 0.0 ? mxM[7].x : MX_MISC.x;
  float hr = mxH12(rid), hrow = mxH12(vec2(rid.y, seed + 3.0));
  float lf = style < 1.5 ? clamp(litF * (0.3 + 1.4 * hrow), 0.0, 1.0) : litF;
  float lit = step(hr, lf) * (0.5 + 0.8 * mxH12(rid + 7.0));
  float glow = MX_MISC.y * mxM[7].y;

  // frame and mullions
  float fw = style > 0.5 && style < 1.5 ? 0.04 : 0.06;
  float frame = 1.0 - smoothstep(fw - px, fw + px, edge);
  vec2 mq = q + 0.5;
  if (style < 0.5) frame = max(frame, 1.0 - smoothstep(0.025, 0.025 + px * 2.0 / bay.x + 0.005, abs(fract(mq.x * 2.0 + 0.5) - 0.5)));
  else if (style > 1.5 && style < 3.5) {
    frame = max(frame, 1.0 - smoothstep(0.02, 0.03 + aa * 2.0, abs(q.y - 0.05)));
    if (style > 2.5) frame = max(frame, 1.0 - smoothstep(0.015, 0.025 + aa * 2.0, abs(q.x)));
  }
  if (style > 3.5) frame = 0.0;
  frame *= 1.0 - smoothstep(0.1, 0.4, aa);

  vec3 inside = vec3(0.0);
  float farK = smoothstep(0.08, 0.35, aa);
  if (win > 0.0) {
    #if MX_Q >= 1
    if (farK < 1.0) {
      vec2 roomSize = vec2(bay.x * span, bay.y);
      vec2 rf = vec2(fract(g.x / span), f.y);
      inside = mxInterior(rid, rf, rd, roomSize, mxM[7].w, lit * glow, style > 3.5 ? 2.0 : style);
      // blinds and curtains
      float hb = mxH12(id + seed + 1.3), hb2 = mxH12(rid + 2.9);
      vec3 bc = (MX_AMB0.rgb * 0.25 + lit * glow * vec3(0.9, 0.8, 0.6) * 0.5);
      if (style < 1.5) {
        float drop = hb2 * (hb > 0.5 ? 0.9 : 0.4) * step(0.35, hb2);
        float bl = step(1.0 - drop, mq.y);
        float slat = 0.75 + 0.25 * step(0.5, fract(mq.y * 40.0)) ;
        inside = mix(inside, bc * mix(slat, 0.87, saturate(aa * 20.0)), bl * 0.92);
      } else {
        float cw = 0.12 + 0.3 * hb2;
        float cur = style > 3.5 && mxM[7].x >= 0.0 ? 0.0 : step(0.5 - cw, abs(q.x)) ;
        float drop = step(0.6, hb) * step(1.0 - hb * 0.6, mq.y);
        vec3 cc = mix(vec3(0.8, 0.7, 0.55), vec3(0.5, 0.2, 0.15), step(0.7, hb2));
        inside = mix(inside, bc * cc * (0.7 + 0.3 * sin(mq.x * 60.0)), max(cur, drop) * 0.9);
      }
      // reveal shadow at the top of the opening
      inside *= 0.6 + 0.4 * smoothstep(0.0, 0.25, (0.5 - q.y) * wsz.y * bay.y);
    }
    #else
    farK = 1.0;
    #endif
    vec3 avg = MX_AMB0.rgb * 0.06 + vec3(1.0, 0.85, 0.65) * (style < 1.5 ? vec3(0.85, 1.1, 1.3) : vec3(1.0)) * mix(lit, lf * 0.9, farK * 0.7) * glow * 0.45;
    inside = mix(inside, avg, farK);
  }
  float glassK = win * (1.0 - frame);
  float fres = 0.04 + 0.96 * pow(1.0 - saturate(-rd.z), 5.0);
  vec3 frameC = style < 1.5 ? vec3(0.08, 0.09, 0.09) : style < 2.5 ? vec3(0.5, 0.5, 0.46) : vec3(0.12, 0.1, 0.08);
  diffuseColor.rgb = mix(wallC, frameC, win * frame);
  // curtain glass is tinted and mirror-like
  float refl = style > 0.5 && style < 1.5 ? 0.55 : 0.0;
  vec3 gcol = style > 0.5 && style < 1.5 ? vec3(0.32, 0.45, 0.46) * (0.85 + 0.3 * mxH12(id + 3.3)) : vec3(0.02);
  diffuseColor.rgb = mix(diffuseColor.rgb, gcol, glassK);
  roughnessFactor = mix(mix(roughnessFactor, 0.5, win * frame), 0.06 + 0.06 * mxH12(id + 9.1), glassK);
  metalnessFactor = mix(metalnessFactor, refl > 0.0 ? 1.0 : 0.0, glassK);
  mxAO = mix(mxAO, 1.0, win);
  vec2 wob = (mxH22(id + 4.4) - 0.5) * (style < 1.5 ? 0.03 : 0.015);
  nrm.xy = mix(nrm.xy, wob, win);
  mxEmit = inside * glassK * (1.0 - fres) * (refl > 0.0 ? 0.55 : 0.85);
  mxGlass = glassK;
} else if (float(MX_FACADE) < 3.5) {
  diffuseColor.rgb = vec3(0.09, 0.09, 0.085) * (0.7 + 0.6 * nz.g);
  roughnessFactor = 0.9; metalnessFactor = 0.0;
}
#endif
`;

// Glass: premultiplied output so reflections stay bright while the body stays clear.
export const GLASS = /* glsl */`
#ifdef MX_GLASS
float mxDirt = orm.g * mxM[6].x;
diffuseColor.rgb = mix(vec3(0.0), alb.rgb * 0.5, mxDirt) ;
diffuseColor.a = clamp(mxM[6].y + mxDirt * 0.6, 0.0, 1.0) * opacity;
roughnessFactor = clamp(roughness + mxDirt * 0.5, 0.03, 1.0);
metalnessFactor = 0.0; mxAO = 1.0;
nrm.xy *= 0.3 * mxM[6].x;
#endif
`;
export const GLASS_OUT = /* glsl */`
#ifdef MX_GLASS
{
  float nv = saturate(dot(normal, normalize(vViewPosition)));
  float fr = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
  vec3 spec = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
  float a = diffuseColor.a + (1.0 - diffuseColor.a) * fr;
  gl_FragColor = vec4(min(totalDiffuse * diffuseColor.a + spec * (1.0 - mxDirt * 0.5) + totalEmissiveRadiance, vec3(100.0)), a);
  gl_FragColor.rgb += diffuse * 0.02 * mxLum(iblIrradiance) * (1.0 - fr);
  if (MX_TIME.w > 0.0) gl_FragColor = vec4(outgoingLight * a, a);
}
#endif
`;

export const WATER = /* glsl */`
#ifdef MX_WATER
{
  vec2 w = vMxW.xz * mxM[0].x;
  float t = mxTime * 0.03;
  vec2 a = texture2D(normalMap, w + vec2(t, t * 0.6)).xy * 2.0 - 1.0;
  vec2 b = texture2D(normalMap, w * 1.7 - vec2(t * 0.8, -t * 0.5)).xy * 2.0 - 1.0;
  vec2 s = (a + b) * mxM[0].w;
  #if MX_Q >= 1
  if (MX_TIME.z > 0.0) s += mxRipple(vMxW.xz, mxTime) * 0.35 * MX_TIME.z;
  #endif
  nrm = vec3(s, 0.5);
  diffuseColor = vec4(diffuse, opacity);
  roughnessFactor = roughness; metalnessFactor = 0.0;
}
#endif
`;
export const WATER_N = /* glsl */`
#ifdef MX_WATER
normal = normalize((viewMatrix * vec4(nrm.x, 1.0, nrm.y, 0.0)).xyz);
if (mxNw.y < 0.5) normal = nonPerturbedNormal;
#endif
`;

// Screens: mxM[6] = mode (0 text, 1 noise, 2 bars, 3 code, 4 flat, 5 user map), scroll, curvature glow, seed
export const SCREEN = /* glsl */`
#ifdef MX_SCREEN
{
  vec2 suv = mxM[6].x > 4.5 ? vMxUv : fract(mxUvM * mxM[0].xy);
  #ifdef MX_SCREENFIT
  suv = vec2(vMxUv.x, mxM[0].z > 0.0 ? vMxUv.y : 1.0 - vMxUv.y);
  #endif
  int mode = int(mxM[6].x + 0.5);
  vec3 s;
  float t = mxTime + mxM[6].w * 10.0;
  if (mode == 0) {
    vec2 u = suv + vec2(0.0, -floor(t * mxM[6].y * 8.0) / 32.0);
    s = emissive * texture2D(map, u).r;
  } else if (mode == 1) {
    s = emissive * mxH12(floor(suv * 160.0) + floor(t * 24.0) * 1.37) * 0.8;
  } else if (mode == 2) {
    float b = floor(suv.x * 7.0);
    s = vec3(mod(b, 2.0) < 1.0 ? 1.0 : 0.1, mod(floor(b / 2.0), 2.0) < 1.0 ? 1.0 : 0.1, b < 4.0 ? 1.0 : 0.1) * 0.6 * step(0.25, suv.y) + 0.05;
    s *= max(max(emissive.r, emissive.g), emissive.b);
  } else if (mode == 3) {
    s = mxCode(vec3(suv * 2.4 + mxM[6].w * 7.0, 0.0), vec3(0.0, 0.0, 1.0), 0.8, 1.0, 1.0) * max(max(emissive.r, emissive.g), emissive.b);
  } else if (mode == 4) {
    s = emissive;
  } else {
    s = emissive * texture2D(map, suv).rgb;
  }
  vec2 cc = suv - 0.5;
  float vig = mode == 5 ? 1.0 : smoothstep(0.75, 0.35, length(cc));
  float scan = 0.88 + 0.12 * sin(suv.y * 800.0);
  scan = mix(scan, 1.0, saturate(fwidth(suv.y) * 300.0));
  float flick = 0.97 + 0.03 * sin(t * 50.0 + suv.y * 3.0);
  totalEmissiveRadiance = s * vig * scan * flick + emissive * 0.01;
  diffuseColor.rgb = vec3(0.01);
}
#endif
`;
