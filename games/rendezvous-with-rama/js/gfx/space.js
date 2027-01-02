// Outer space: star field, the Sun, planets and Rama's hull.
import * as THREE from './three.js';
import { COMMON, BRDF } from './glsl.js';
import { E } from './env.js';
import { tex, data } from './assets.js';
import { TX } from './mat.js';

const U = v => ({ value: v });
export async function loadSpace() {
  const [stars, earth, earthm] = await Promise.all([tex('stars.webp', { big: true, sky: true }), tex('earth.webp', { big: true, sky: true }), data('earthm.webp')]);
  for (const t of [stars, earth, earthm]) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; }
  Object.assign(TX, { stars, earth, earthm });
}
const EQ = `vec2 equi(vec3 d){ return vec2(atan(d.z, d.x) / 6.2831853 + .5, asin(clamp(d.y, -1., 1.)) / 3.14159265 + .5); }
vec4 eqTex(sampler2D t, vec3 d){ vec2 uv = equi(d); vec2 uv2 = vec2(fract(uv.x + .5), uv.y); vec2 a = dFdx(uv), b = dFdy(uv), c = dFdx(uv2), e = dFdy(uv2);
  if (dot(c, c) + dot(e, e) < dot(a, a) + dot(b, b)) { a = c; b = e; } return textureGrad(t, uv, safe2(a, .1), safe2(b, .1)); }`;
const SKYV = `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }`;

export function makeSky() {
  const u = { tStars: U(TX.stars), tNoise: E.tNoise, tCloud: E.tCloud, uTime: E.uTime, uSun: U(new THREE.Vector3(0, 0, -1)), uSunP: U(new THREE.Vector4(0.01, 1, 1, 0)), uRot: U(new THREE.Matrix3()), uGain: U(1), uProm: U(0), uWarm: U(0) };
  const m = new THREE.ShaderMaterial({
    uniforms: u, depthWrite: false, side: THREE.BackSide, vertexShader: SKYV,
    fragmentShader: COMMON + EQ + `uniform sampler2D tStars, tNoise, tCloud; uniform vec3 uSun; uniform vec4 uSunP; uniform mat3 uRot; uniform float uGain, uTime, uProm, uWarm; varying vec3 vD;
void main(){ vec3 d = normalize(vD);
  vec3 c = eqTex(tStars, uRot * d).rgb; c = c * c * 1.6 * uGain;
  // crisp extra stars
  vec3 sd = uRot * d * 220.; vec3 id = floor(sd); vec3 h = hash33(id);
  if (h.x > .93){ vec3 o = fract(sd) - .5 - (h - .5) * .5; float s = exp(-dot(o, o) * 90.) * (h.y * h.y) * 1.5; c += s * mix(vec3(1., .8, .6), vec3(.7, .8, 1.), h.z) * uGain; }
  float R = uSunP.x; float cs = dot(d, uSun); float ang = acos(clamp(cs, -1., 1.));
  if (uSunP.y > 0.){
    vec3 t1 = normalize(cross(uSun, abs(uSun.y) < .9 ? vec3(0, 1, 0) : vec3(1, 0, 0))), t2 = cross(uSun, t1);
    vec2 q = vec2(dot(d, t1), dot(d, t2)) / max(sin(R), 1e-4); float rr = length(q);
    if (cs > 0.){
      float th = atan(q.y, q.x);
      if (rr < 1.){
        float mu = sqrt(max(1. - rr * rr, 0.));
        float g = texture2D(tNoise, q * 1.5 + uTime * .002).g * .5 + texture2D(tNoise, q * 6.).b * .3 + texture2D(tCloud, q * .7).r * .4;
        vec3 disc = mix(vec3(1., .45, .15), vec3(1., .92, .8), pow(mu, .6)) * (.6 + .8 * g) * (.35 + .65 * pow(mu, .5));
        disc = mix(disc, vec3(1., .42, .12) * (.5 + 1.3 * g * g) * (.4 + .8 * mu) + vec3(.3, .2, .05) * mu, uWarm);
        c = disc * uSunP.y * mix(12., 2.2, smoothstep(.02, .12, R));
      } else {
        float x = rr - 1.;
        vec2 cq = vec2(cos(th), sin(th));
        float st = texture2D(tNoise, cq * .35 + .5).r;
        float st2 = texture2D(tNoise, cq * 1.3 + x * .03 - uTime * .002).g;
        float big = smoothstep(.02, .12, R);
        float cor = (exp(-x * 4.) * .7 + exp(-x * (1.2 + 2. * (1. - st))) * (.1 + .5 * st * st2)) * uSunP.z;
        c += mix(vec3(1., .93, .85), vec3(1., .7, .45), uWarm) * cor * uSunP.y * mix(2.5, 1.2, big);
        if (uProm > 0.){ // a tree-like prominence
          float pa = th - .9; float hgt = x / .7;
          float wdt = .03 + .12 * hgt * hgt;
          float n = texture2D(tCloud, vec2(pa * 3., hgt * .8 - uTime * .01)).r;
          float br = exp(-pow(abs(pa + .05 * sin(hgt * 6.)) / wdt, 2.)) * smoothstep(1.1, .5, hgt) * smoothstep(.35, .7, n + .3 * (1. - hgt));
          c += vec3(1., .18, .08) * br * 3. * uProm; }
      }
    }
    c += vec3(1., .9, .8) * uSunP.y * uSunP.w * (exp(-ang * 8.) * .3 + exp(-ang * 40.) * 1.5) * (1. - smoothstep(.02, .1, R) * .9);
  }
  gl_FragColor = vec4(safe3(c), 1.); }`,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), m); s.frustumCulled = false; s.renderOrder = -10; s.userData.u = u;
  return s;
}

export function makeEarth(radius) {
  const u = { tE: U(TX.earth), tM: U(TX.earthm), tNoise: E.tNoise, uSun: U(new THREE.Vector3(1, 0, 0)), uTime: E.uTime, uHit: U(new THREE.Vector4(0, 0, 0, 0)), uHitT: U(0), uNight: U(1) };
  const g = new THREE.Group();
  const V = `uniform vec3 uSun; varying vec3 vO; varying vec3 vN; varying vec3 vW; varying vec3 vOV; varying vec3 vOL; void main(){ vO = normalize(position); vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz;
  mat3 inv = transpose(mat3(modelMatrix)); vOV = inv * (cameraPosition - w.xyz); vOL = inv * uSun; gl_Position = projectionMatrix * viewMatrix * w; }`;
  const body = new THREE.Mesh(new THREE.SphereGeometry(radius, 96, 64), new THREE.ShaderMaterial({
    uniforms: u, vertexShader: V,
    fragmentShader: COMMON + BRDF + EQ + `uniform sampler2D tE, tM, tNoise; uniform vec3 uSun; uniform float uTime, uNight, uHitT; uniform vec4 uHit; varying vec3 vO; varying vec3 vN; varying vec3 vW; varying vec3 vOV; varying vec3 vOL;
void main(){ vec3 o = normalize(vO); vec3 n = normalize(vN); vec3 V = normalize(cameraPosition - vW);
  vec3 d = vec3(o.x, o.y, -o.z);
  vec3 alb = eqTex(tE, d).rgb; vec3 mk = eqTex(tM, d).rgb;
  float ca = uTime * .002; vec3 dc = vec3(d.x * cos(ca) - d.z * sin(ca), d.y, d.x * sin(ca) + d.z * cos(ca));
  // clouds stand off the ground: shift them along the line of sight and drop their shadows
  mat2 spin = mat2(cos(ca), sin(ca), -sin(ca), cos(ca));
  vec3 ov = normalize(vOV) * vec3(1., 1., -1.), ol = normalize(vOL) * vec3(1., 1., -1.); ov.xz = spin * ov.xz; ol.xz = spin * ol.xz;
  float cl = eqTex(tM, normalize(dc + (ov - dc * dot(ov, dc)) * .004)).r;
  float csh = eqTex(tM, normalize(dc + (ol - dc * dot(ol, dc)) * .008)).r;
  float ndl = dot(n, uSun); float day = smoothstep(-.12, .25, ndl);
  alb = mix(alb, vec3(.01, .03, .08), mk.g * .5);
  // relief of the land, read from the brightness of the map
  float hl = luma(alb), hx = dFdx(hl), hy = dFdy(hl); vec3 px = dFdx(vW), py = dFdy(vW), r1 = cross(py, n), r2 = cross(n, px); float dt_ = dot(px, r1);
  vec3 grad = (hx * r1 + hy * r2) * sign(dt_) / max(abs(dt_), 1e-12) * length(px);
  vec3 ln = normalize(n - clamp(grad, -1., 1.) * 2. * (1. - mk.g));
  Surf S = surf(alb, mix(.85, .28, mk.g), 0.); S.f0 = vec3(mix(.03, .02, mk.g));
  vec3 sunL = vec3(1., .97, .92) * 3. * (1. - .5 * smoothstep(.1, .8, csh));
  vec3 col = S.diff * max(dot(ln, uSun), 0.) * sunL + min(ggx(S, n, V, uSun), vec3(1.2)) * sunL * vec3(1., .9, .75) * mk.g * (1. - cl);
  // sunlight diffuses through cloud a little past the terminator
  col = mix(col, vec3(.95) * max((ndl + .08) / 1.08, 0.) * 2.5, smoothstep(.1, .9, cl) * .85);
  col += vec3(1., .7, .4) * mk.b * 1.5 * (1. - day) * (1. - cl * .7) * uNight;
  float rim = pow(clamp(1. - dot(n, V), 0., 1.), 2.5);
  col += vec3(.2, .45, 1.) * (rim * .9 + .06) * day * 1.5;
  col += vec3(1., .4, .15) * exp(-abs(ndl) * 14.) * .04;
  if (uHit.w > 0.){ float h = acos(clamp(dot(o, uHit.xyz), -1., 1.)); float nz = texture2D(tNoise, o.xy * 8.).r, nz2 = texture2D(tNoise, o.zy * 30.).g;
    float T = uHitT, grow = 1. - exp(-T * .5), hh = h + (nz - .5) * .03 + (nz2 - .5) * .012;
    // scorched ground under a spreading pall, a shock ring racing outward, and the fire at its heart
    float pall = smoothstep(.02 + .07 * grow, .0, hh) * smoothstep(.3, 2., T);
    col = mix(col, vec3(.09, .07, .06) * (.5 + nz2), pall * .85);
    float ring = exp(-sq((h + (nz - .5) * .02 - T * .05) * 70.)) * exp(-T * .6);
    col += vec3(1., .75, .55) * ring * (.5 + nz2);
    col += vec3(1., .45, .12) * (exp(-h * 45.) * (3. + 25. * uHit.w) + exp(-h * 12.) * 2.2 * uHit.w * (.5 + nz));
    col += vec3(1., .35, .08) * pall * smoothstep(.55, .8, nz2) * 1.5 * (.4 + uHit.w); }
  gl_FragColor = vec4(safe3(col), 1.); }`,
  }));
  const atm = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.035, 64, 48), new THREE.ShaderMaterial({
    uniforms: u, vertexShader: V, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    fragmentShader: `uniform vec3 uSun; varying vec3 vN; varying vec3 vW; void main(){ vec3 n = normalize(vN); vec3 V = normalize(cameraPosition - vW);
  float k = pow(clamp(1. + dot(n, V) * 3.6, 0., 1.), 3.); float l = smoothstep(-.3, .4, dot(n, uSun));
  gl_FragColor = vec4(vec3(.25, .5, 1.) * k * l * 1.6, 1.); }`,
  }));
  g.add(body, atm); g.userData.u = u; g.userData.body = body;
  return g;
}
// Direction on the Earth sphere (object space) for latitude and longitude in degrees.
export const latLon = (lat, lon) => { const a = lat * Math.PI / 180, b = lon * Math.PI / 180; return new THREE.Vector3(Math.cos(a) * Math.cos(b), Math.sin(a), -Math.cos(a) * Math.sin(b)); };

// Rama's hull in kilometres-or-metres: axis along z, north face at z = 0 facing -z.
export function makeHull(scale = 1) {
  const R = 10000 * scale, L = 54000 * scale;
  const pts = [];
  const e = 150 * scale;
  pts.push(new THREE.Vector2(0, 0), new THREE.Vector2(R * 0.5, 0), new THREE.Vector2(R - e, 0));
  for (let i = 1; i < 6; i++) { const t = i / 6 * Math.PI / 2; pts.push(new THREE.Vector2(R - e + e * Math.sin(t), e - e * Math.cos(t))); }
  for (let i = 0; i <= 20; i++) pts.push(new THREE.Vector2(R, e + (L - 2 * e) * i / 20));
  for (let i = 1; i < 6; i++) { const t = i / 6 * Math.PI / 2; pts.push(new THREE.Vector2(R - e + e * Math.cos(t), L - e + e * Math.sin(t))); }
  pts.push(new THREE.Vector2(R - e, L), new THREE.Vector2(0, L));
  const g = new THREE.LatheGeometry(pts, 160); g.rotateX(Math.PI / 2);
  const u = { tNoise: E.tNoise, tGrime: E.tGrime, tCloud: E.tCloud, tWear: E.tWear, tRel: U(TX.wornR), uSun: U(new THREE.Vector3(0, 0, -1)), uSunI: U(3), uS: U(scale), uHeat: U(0), uFill: U(new THREE.Vector3(0.01, 0.012, 0.016)) };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: u, side: THREE.DoubleSide,
    vertexShader: `varying vec3 vO; varying vec3 vN; varying vec3 vON; varying vec3 vW; varying vec3 vT; varying vec3 vB; void main(){ vO = position; vON = normal; vN = normalize(mat3(modelMatrix) * normal);
  bool cap = abs(normal.z) > .7; vec3 t = cap ? vec3(1., 0., 0.) : normalize(vec3(-position.y, position.x, 0.) + vec3(0., 1e-6, 0.)); vT = mat3(modelMatrix) * t; vB = mat3(modelMatrix) * (cap ? vec3(0., 1., 0.) : vec3(0., 0., 1.));
  vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: COMMON + BRDF + `uniform sampler2D tNoise, tGrime, tCloud, tWear, tRel; uniform vec3 uSun, uFill; uniform float uSunI, uS, uHeat; varying vec3 vO; varying vec3 vN; varying vec3 vON; varying vec3 vW; varying vec3 vT; varying vec3 vB;
void main(){ vec3 p = vO / uS; vec3 n = normalize(vN); vec3 V = normalize(cameraPosition - vW);
  bool cap = abs(vON.z) > .7; float a = atan(p.y, p.x); float r = length(p.xy);
  vec2 q = cap ? p.xy : vec2(a * 10000., p.z);
  vec3 T = normalize(vT), B = normalize(vB), n0 = n;
  // relief at two scales, with a parallax shift for the nearer one
  vec3 vt = vec3(dot(V, T), dot(V, B), max(dot(V, n), .2));
  float dist = length(cameraPosition - vW) / uS, k0 = 1. - smoothstep(300., 5000., dist);
  vec2 rq = q / 900.; float h0 = texture2D(tRel, rq).b; rq -= vt.xy / vt.z * (1. - h0) * .01 * k0;
  vec4 rel = texture2D(tRel, rq), rel2 = texture2D(tRel, q / 9000.);
  vec3 wr = texture2D(tWear, q / 14000.).rgb;
  float n1 = texture2D(tNoise, q / 40000.).r, n2 = texture2D(tNoise, q / 5000.).g, n3 = texture2D(tGrime, q / 700.).r, n4 = texture2D(tGrime, q / 60.).g;
  float nearK = 1. - smoothstep(200., 4000., dist);
  // faint lathe turning
  float turn = cap ? sin(r * .05) * .5 + .5 : sin(p.z * .02) * .5 + .5;
  float fine = cap ? texture2D(tNoise, vec2(r / 3000., .2)).g : texture2D(tNoise, vec2(p.z / 6000., .6)).g;
  float n5 = texture2D(tNoise, q / vec2(30000., 9000.)).b, n6 = texture2D(tGrime, q / 9000.).b;
  vec3 alb = vec3(.085, .086, .09) * (.7 + .55 * n1) * (.9 + .2 * n2) * (.88 + .24 * fine) * (.9 + .2 * n5) * (.92 + .16 * n6);
  alb *= mix(1., .85 + .3 * n3, nearK) * mix(1., .9 + .2 * n4, nearK * nearK);
  // broad turned bands, antialiased
  float along = cap ? r : p.z; float aa = fwidth(along) + 1e-3;
  float band = abs(mod(along, 3000.) - 1500.); float groove = (1. - smoothstep(18. - aa, 18. + aa, band)) * min(1., 60. / aa); alb *= 1. - .35 * groove;
  // the flanks of each turned groove
  float gs = (mod(along, 3000.) - 1500.) / (30. + aa); float flank = gs * exp(-gs * gs) * min(1., 80. / aa);
  vec2 tilt = (rel.xy * 2. - 1.) * .4 * k0 + (rel2.xy * 2. - 1.) * .15;
  vec3 gdir = cap ? normalize(T * p.x + B * p.y + 1e-3) : B;
  n = normalize(n + T * tilt.x + B * tilt.y - gdir * flank * .4);
  alb *= (.96 + .06 * rel2.b) * (1. - .08 * wr.b) * (1. + .06 * wr.r);
  float band2 = abs(mod(along, 500.) - 250.); alb *= 1. - .12 * (1. - smoothstep(5. - aa, 5. + aa, band2)) * min(1., 20. / aa);
  float scar = 0.;
  if (!cap){ // the ancient impact smear
    vec2 s = vec2((a - 1.) * 10000., p.z - 27000.); s.x *= .6;
    float sp = length(s) / 700. + (texture2D(tCloud, s / 3000.).r - .5) * 1.2;
    float rays = texture2D(tNoise, vec2(atan(s.y, s.x) * 2., .5)).g;
    scar = smoothstep(1.2, .3, sp); alb = mix(alb, vec3(.42, .40, .38), smoothstep(1., .3, sp) * .8);
    alb += .08 * smoothstep(3., .8, sp) * rays; }
  else if (p.z < 10.){ float ring = smoothstep(4., 0., abs(r - 50.)); alb = mix(alb, vec3(.06), step(r, 50.) * .6); alb += ring * .15;
    // the three airlocks, exaggerated so they read from afar
    for (int i = 0; i < 3; i++){ float t = float(i) * 2.0944 + .5; float d = length(p.xy - vec2(cos(t), sin(t)) * 420.); alb = mix(alb, vec3(.2), (1. - smoothstep(110., 130. + aa, d)) * .8); }
    alb *= 1. - .4 * (1. - smoothstep(30., 60. + aa, abs(r - 900.))); }
  // dark, ancient alloy, dulled by ages of dust
  float rough = clamp(.55 + .25 * n6 + (wr.g - .5) * .15 + scar * .2 + groove * .2, .4, 1.);
  Surf S = surf(alb, rough, .25); S.f0 = mix(vec3(.04), alb * 2., .25);
  float term = smoothstep(-.05, .1, dot(n0, uSun));
  float rim = pow(clamp(1. - dot(n0, V), 0., 1.), 4.) * smoothstep(-.3, .4, dot(n0, uSun));
  vec3 col = brdf(S, n, V, uSun, vec3(1., .97, .92) * uSunI * 1.05) * term + ambient(S, dot(n, V), uFill, uFill * 2.) + vec3(.9, .95, 1.) * rim * .06 * uSunI;
  col += vec3(1., .35, .1) * uHeat * (.3 + .7 * pow(clamp(1. - dot(n, V), 0., 1.), 2.)) * (.6 + .8 * n1);
  gl_FragColor = vec4(safe3(col), 1.); }`,
  }));
  m.userData.u = u; m.frustumCulled = false;
  return m;
}

// A cloud-wrapped world such as Venus.
export function makeCloudy(radius, tint = [1, 0.85, 0.6]) {
  const u = { tNoise: E.tNoise, tCloud: E.tCloud, uSun: U(new THREE.Vector3(1, 0, 0)), uTint: U(new THREE.Vector3(...tint)), uTime: E.uTime };
  const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 64, 48), new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: `varying vec3 vO; varying vec3 vN; varying vec3 vW; void main(){ vO = normalize(position); vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: COMMON + BRDF + `uniform sampler2D tNoise, tCloud; uniform vec3 uSun, uTint; uniform float uTime; varying vec3 vO; varying vec3 vN; varying vec3 vW;
void main(){ vec3 o = normalize(vO), n = normalize(vN), V = normalize(cameraPosition - vW);
  vec2 q = vec2(atan(o.z, o.x) / 6.2832 + abs(o.y) * .25 + uTime * .002, o.y * .8);
  float w = textureLod(tCloud, q * vec2(2., 1.), 1.).r; float c = textureLod(tNoise, q * vec2(3., 2.) + w * .15, 1.).g;
  vec3 alb = uTint * (.75 + .35 * c + .2 * (w - .5));
  float l = dot(n, uSun), rim = pow(clamp(1. - dot(n, V), 0., 1.), 3.);
  // thick cloud scatters light around the terminator
  Surf S = surf(alb, .9, 0.);
  vec3 col = S.diff * smoothstep(-.1, 1., l) * 2.2 + ggx(S, n, V, uSun) * 2.2 + uTint * rim * smoothstep(-.4, .5, l) * .8 + ambient(S, dot(n, V), vec3(.01), vec3(.01));
  gl_FragColor = vec4(safe3(col), 1.); }`,
  }));
  m.userData.u = u; return m;
}
