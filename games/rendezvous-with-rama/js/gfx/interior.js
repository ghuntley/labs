// The inside of Rama at full scale: shell, sea, six suns, stairways, clouds and distant landmarks.
import * as THREE from './three.js';
import { W, TAU, domeZ, southDomeR, toXYZ, floorR, fallStep } from '../world.js';
import { E, GLSL, GLSL_LIT } from './env.js';
import { tex, data, models } from './assets.js';
import { rng } from '../util.js';
import { newYorkLayout, NY_FLOOR, FOOT } from '../levels.js';

const f = v => v.toFixed(2);
export const IU = {
  tMap: { value: null }, tMask: { value: null }, tWater: { value: null }, tPlain: { value: null }, tAerial: { value: null }, tIce: { value: null }, tWeather: { value: null },
  uSea: { value: new THREE.Vector4(0, 0, 0, 0) },   // x thaw 0..1, y green 0..1, z breakup front, w chop
  uWave: { value: new THREE.Vector4(0, 0, 0, 0) },  // x angle, y height (negative: travelling toward -a), z width, w reefs
  uCloud: { value: new THREE.Vector4(0, 3000, 0, 0) }, // x cover, y radius of inner edge, z outer radius, w mist
  uCut: { value: new THREE.Vector4(0, 0, 0, 0) },   // hide the shell near the player: circle (x, z, r) or box (x0, x1, z0, z1)
  uCutK: { value: 0 },
  uSink: { value: new THREE.Vector4(0, 0, 1, 0) }, // centre, reach and depth by which the shell drops beneath the near ground
  uGlowK: { value: 1 },
  uEye: { value: new THREE.Vector3() },
};

const SHELL_V = `
varying vec3 vP; varying vec3 vN; varying vec3 vWP; varying float vK;
attribute float aK; uniform vec4 uSink;
void main(){ vP = position; vN = normal; vK = aK; vec4 w = modelMatrix * vec4(position, 1.); vWP = w.xyz;
  if (uSink.w > 0.) w.y -= uSink.w * (1. - smoothstep(uSink.z, uSink.z * 2.5, length(w.xz - uSink.xy))); gl_Position = projectionMatrix * viewMatrix * w; }`;

// Reflection of the cylinder seen from p along d: an analytic lookup, blurred by roughness.
const ENV = /* glsl */`
uniform sampler2D tMap;
vec3 envRama(vec3 p, vec3 d, float rough){
  float A = dot(d.xy, d.xy), B = dot(p.xy, d.xy), C = min(dot(p.xy, p.xy) - RR * RR, -1.);
  float t = (-B + sqrt(max(B * B - A * C, 0.))) / max(A, 1e-5);
  vec3 h = p + d * clamp(t, 0., 60000.);
  float a = angOf(h.xy);
  vec2 uv = vec2(fract(a / (2. * PI)), 1. - clamp((h.z - ${f(W.footZ)}) / ${f(W.domeZ - W.footZ)}, 0., 1.));
  vec3 alb = textureLod(tMap, uv, 5. + rough * 5.).rgb;
  vec3 c = alb * (uDayCol * uDay * .9 + uAmb) + localLights(h, normalize(vec3(-h.xy, 0.))) * alb;
  float w = 250. + rough * rough * 6000., w2 = 1500. + rough * 5000.;
  for (int i = 0; i < 3; i++){ float dd = abs(mod(a - VA - float(i) * 2.0943951 + PI, 2. * PI) - PI) * RR;
    float inV = step(VN.x, h.z) * step(h.z, VN.y) + step(VS.x, h.z) * step(h.z, VS.y);
    c += uDayCol * uDay * inV * (exp(-dd / w) * 6. * 250. / w + exp(-dd / w2) * .5 * 1500. / w2) * valleyGlow(h.z); }
  return mix(c, uHaze.rgb, .35 * min(uDay, 1.));
}
`;

export const SHELL_F = GLSL_LIT + ENV + `
uniform sampler2D tMask, tWater, tPlain, tAerial, tIce;
uniform vec4 uSea, uWave, uCloud, uCut; uniform float uGlowK, uCutK;
varying vec3 vP; varying vec3 vN; varying vec3 vWP; varying float vK;

float lineAA(float d, float w){ float aa = safe2(vec2(fwidth(d)), 1e5).x + 1e-4; return (1. - smoothstep(w - aa, w + aa, abs(d))) * min(1., w * 2. / aa + .15); }
float angDist(float a, float b){ return mod(a - b + PI, 2. * PI) - PI; }

void main(){
  if (uCutK > .5 && (uCutK < 1.5 ? length(vWP.xz - uCut.xy) < uCut.z : (vWP.x > uCut.x && vWP.x < uCut.y && vWP.z > uCut.z && vWP.z < uCut.w))) discard;
  vec3 p = vP; vec3 n = normalize(vN + vec3(0., 0., 1e-6));
  vec3 eye = (uToRama * vec4(cameraPosition, 1.)).xyz;
  vec3 V = eye - p; float dist = max(length(V), .01); V /= dist;
  float r = length(p.xy); float a = angOf(p.xy);
  float u = fract(a / (2. * PI));
  vec3 alb; float rough = .7, metal = 0.; vec3 emis = vec3(0.); float water = 0.;
  vec2 g = vec2(a * r, p.z); // metres around, along

  // seamless derivatives for the map
  vec2 uv = vec2(u, 1. - (p.z - ${f(W.footZ)}) / ${f(W.domeZ - W.footZ)});
  vec2 uv2 = vec2(fract(u + .5), uv.y);
  vec2 dx = dFdx(uv), dy = dFdy(uv), dx2 = dFdx(uv2), dy2 = dFdy(uv2);
  if (dot(dx2, dx2) + dot(dy2, dy2) < dot(dx, dx) + dot(dy, dy)) { dx = dx2; dy = dy2; }
  dx = safe2(dx, .1); dy = safe2(dy, .1);
  float foot = max((abs(dx.x) + abs(dy.x)) * 2. * PI * r, 1.); // metres around the axis under one pixel

  if (vK < .5){
    // northern dome
    vec2 q = vec2(a * r, r);
    float nz = texture2D(tNoise, p.xy / 9000.).r, nz2 = texture2D(tNoise, p.xy / 1300.).g;
    float ringI = floor(r / 300.); float nseg = 24. * (1. + floor(r / 1600.));
    float sa = a / (2. * PI) * nseg + ringI * .37; float cellH = hash12(vec2(ringI, mod(floor(sa), nseg)));
    alb = mix(vec3(.20, .205, .215), vec3(.30, .29, .275), cellH) * (.75 + .5 * nz) * (.9 + .2 * nz2);
    rough = .55 + .25 * cellH + (nz2 - .5) * .2; metal = .15; // plated alloy
    alb *= 1. - .3 * lineAA(mod(r, 300.) - 150., 4.);
    alb *= 1. - .25 * lineAA((fract(sa) - .5) * r * 6.283 / nseg, 3.);
    alb *= 1. - .1 * lineAA(mod(r, 60.) - 30., 1.5);
    for (int i = 0; i < 6; i++){ float tr = 800. + 1200. * float(i); float d = r - tr;
      float tk = smoothstep(200., 3000., dist); alb = mix(alb, mix(vec3(.3), vec3(.55), tk), lineAA(d, mix(6., 14., tk))); alb *= 1. - .5 * tk * lineAA(d - 30., 12.); }
    for (int i = 0; i < 3; i++){ float d = angDist(a, float(i) * 2.0943951) * r;
      float fk = smoothstep(200., 3000., dist); // true width close by, broader from afar
      float wdt = r < 800. ? 6. : mix(6., 22., fk);
      float st = lineAA(d, wdt) * step(120., r);
      float steps = .75 + .25 * step(.5, fract(r / 30.));
      alb = mix(alb, mix(vec3(.24), vec3(.62, .6, .56), fk) * mix(steps, .87, sat(fwidth(r) / 20.)), st);
      alb *= 1. - .5 * lineAA(abs(d) - wdt - mix(1., 6., fk), mix(.6, 5., fk)) * step(120., r);
      alb *= 1. - .6 * lineAA(d - 70., mix(1., 4., fk)) * step(800., r); }
    if (r < 400.){ alb = mix(alb, vec3(.42, .42, .43), .5); alb *= .8 + .2 * step(.5, fract(r / 40.)); }
  } else if (vK < 1.5 || vK > 3.5){
    // cylindrical plain and sea
    alb = textureGrad(tMap, uv, dx, dy).rgb;
    vec3 mk = textureGrad(tMask, uv, dx, dy).rgb;
    float near = 1. - smoothstep(300., 4000., dist);
    vec3 nz = texture2D(tNoise, g / 700.).rgb;
    alb *= .85 + .3 * nz.g;
    alb = pow(max(alb, vec3(1e-5)), vec3(1.25)) * 1.5;
    if (p.z > SEA.y) alb = mix(vec3(luma(alb)), alb, .7); // the crazy quilt, weathered
    // the metallic landscapes: dull ground, with smoother worked plates where the colour is strong
    float chroma = sat((max(alb.r, max(alb.g, alb.b)) - min(alb.r, min(alb.g, alb.b))) * 5.);
    rough = clamp(.8 - .25 * chroma + (mk.g - .5) * .4 + (nz.g - .5) * .2, .5, .95); metal = .05 + .15 * chroma;
    // finer structure than the map holds, for the view from a few kilometres up
    vec2 aq = vec2(u * 40., p.z / 1250.), ax = dx * vec2(40., 30.8), ay = dy * vec2(40., 30.8);
    float mid = 1. - smoothstep(1500., 7000., dist);
    if (mid > 0.){
      vec3 d1 = textureGrad(tAerial, aq, ax, ay).rgb - .5, d2 = textureGrad(tAerial, aq.yx * 4. + .37, ax.yx * 4., ay.yx * 4.).rgb - .5;
      vec3 wsel = vec3(smoothstep(.45, .6, mk.g), 0., 0.); wsel.y = 1. - wsel.x; wsel = mix(wsel, vec3(0., .3, .7), smoothstep(.4, .3, mk.g));
      alb *= max(1. + (dot(d1, wsel) * .7 + dot(d2, wsel.zxy) * .8) * mid * smoothstep(100., 800., dist) * (1. - mk.r), .3);
    }
    if (near > 0.){ vec3 dt = texture2D(tPlain, g / 9.).rgb; vec3 dt2 = texture2D(tPlain, g / 61.).rgb;
      alb *= mix(vec3(1.), (dt * .6 + dt2 * .4) * 4.6, near * (1. - mk.r)); }
    // valleys
    for (int i = 0; i < 3; i++){
      float d = angDist(a, VA + float(i) * 2.0943951) * r;
      float inV = (step(VN.x, p.z) * step(p.z, VN.y) + step(VS.x, p.z) * step(p.z, VS.y));
      if (inV > 0.){
        // coverage of this pixel by the valley, so that far suns stay unbroken lines
        float vw = min(foot, 300.), hw = max(40., vw);
        float core = sat((min(d + vw * .5, hw) - max(d - vw * .5, -hw)) / vw);
        alb = mix(alb, vec3(.8, .85, .9), core);
        float gl = valleyGlow(p.z);
        float halo = exp(-abs(d) / (120. + vw)) * sqrt(120. / (120. + vw));
        emis += uDayCol * uDay * gl * (core * max(30., 40. * 40. / hw) + halo * 1.2 + exp(-abs(d) / 600.) * .12) * uGlowK;
      }
    }
    water = smoothstep(.4, .6, mk.r);
    if (water > 0.){
      // ice
      float thaw = uSea.x;
      float front = abs(angDist(a, uSea.z)) / PI;
      float broken = uSea.z > -9. ? smoothstep(thaw * 1.3, thaw * 1.3 - .25, front + (nz.r - .5) * .2) : thaw;
      vec3 ice = alb * vec3(.42, .5, .58) * (uDay < .01 ? 1.8 : 1.);
      if (near > 0.) ice *= mix(vec3(1.), texture2D(tIce, g / 40.).rgb * 1.9, near);
      // water
      vec2 w1 = texture2D(tWater, g / 900. + uTime * vec2(.004, .002)).xy - .5;
      vec2 w2 = texture2D(tWater, g / 170. - uTime * vec2(.01, .013)).xy - .5;
      vec2 w3 = texture2D(tWater, g / 23. + uTime * vec2(.03, -.02)).xy - .5;
      vec2 w4 = texture2D(tWater, g / 5.3 - uTime * vec2(.05, .04)).xy - .5;
      float n2 = 1. - smoothstep(50., 900., dist);
      vec2 sl = (w1 * .5 + w2 * .6 + (w3 * .8 + w4 * .5) * n2) * (.5 + uSea.w);
      vec3 T = vec3(cos(a), sin(a), 0.), B = vec3(0., 0., 1.);
      float foam = 0.;
      float shadeW = 1.;
      if (uWave.y != 0.){
        float across = (p.z - SEA.x) / (SEA.y - SEA.x), way = uWave.y < 0. ? -1. : 1., wk = abs(uWave.y);
        float bow = (across - .5) * 2.; float dw = angDist(a, uWave.x + bow * bow * .12 * way) * r * way;
        float prof = exp(-dw * dw / (uWave.z * uWave.z));
        sl.x += -dw * way / uWave.z * prof * 1.5 * wk;
        float baffle = abs(fract(a * 12. / (2. * PI) + .5 * step(.5, fract(across * 2.))) - .5);
        float shallow = max(smoothstep(.12, .0, min(across, 1. - across)), smoothstep(.08, .02, baffle) * step(.25, fract(across * 3. + floor(a * 12. / 6.283) * .37)));
        float great = sat(wk - 1.4); // seen from afar, the whole crest shows
        dw += great * (texture2D(tNoise, vec2(across * 1.5, .3)).r - .5) * 900.;
        shadeW = 1. - great * .6 * exp(-sq((dw - uWave.z * .6) / (uWave.z * .6)));
        foam = prof * (.08 + shallow * 1.2) * wk + great * exp(-sq(dw / (uWave.z * .5))) * (.5 + .7 * nz.r) + exp(-max(-dw, 0.) / 1200.) * step(dw, 0.) * (shallow * .5 + great * .3);
        foam *= .6 + .8 * texture2D(tNoise, g / 300.).g;
      }
      if (uWave.w > 0.){ float across = (p.z - SEA.x) / (SEA.y - SEA.x);
        float b = abs(fract(a * 24. / (2. * PI) + floor(across * 4.) * .5 + (nz.r - .5) * .04) - .5);
        float run = smoothstep(.1, .3, fract(across * 4.)) * smoothstep(1., .8, fract(across * 4.));
        foam += uWave.w * .6 * smoothstep(.04, 0., b) * run * smoothstep(.45, .8, nz.g * .6 + texture2D(tNoise, g / 4000.).r * .5); }
      vec3 wn = normalize(n + (T * sl.x + B * sl.y) * .35);
      vec3 deep = mix(vec3(.004, .035, .11), vec3(.018, .05, .028), uSea.y);
      vec3 shal = mix(vec3(.02, .16, .26), vec3(.07, .13, .05), uSea.y);
      float sw = texture2D(tCloud, g / 9000. + nz.r * .05).b;
      vec3 body = mix(deep, shal, sat(mk.g * .9 + (sw - .5) * .9));
      vec3 L = sunsLight(p, n) + uDayCol * uDay * .25 + uAmb + localLights(p, n);
      float fr = .02 + .98 * pow(clamp(1. - dot(wn, V), 0., 1.), 5.);
      vec3 R = reflect(-V, wn);
      vec3 wc = (body * L * (1. - fr) + envRama(p, R, 0.) * fr * 1.2) * shadeW;
      // floes during the thaw
      float fl = texture2D(tNoise, g / 2500.).b + (nz.g - .5) * .3;
      float floe = smoothstep(broken * 1.2 - .1, broken * 1.2, fl) ;
      foam += (1. - abs(broken * 2. - 1.)) * smoothstep(.3, .7, nz.g + mk.b) * .8 * step(broken, .98);
      foam += smoothstep(.75, 1., mk.g) * .25 * nz.g;
      wc = mix(wc, vec3(.8) * L, sat(foam));
      Surf iceS = surf(ice, .3 + .3 * mk.b, 0.);
      vec3 ic = sunsPBR(iceS, p, n, V, .6) + ice * localLights(p, n) + localSpec(iceS, p, n, V, 1.) + ambient(iceS, dot(n, V), uDayCol * uDay * .25 + uAmb, envRama(p, reflect(-V, n), iceS.rough));
      vec3 sc = mix(wc, ic, floe);
      emis = mix(emis, sc, water);
      alb *= 1. - water;
    }
  } else if (vK < 2.5){
    // cliffs
    float nz = texture2D(tNoise, vec2(g.x / 900., r / 300.)).r;
    float st = texture2D(tNoise, vec2(g.x / 200., r / 2000.)).g;
    alb = (p.z > 24000. ? vec3(.15, .155, .17) : vec3(.26, .26, .27)) * (.7 + .6 * nz) * (.85 + .3 * st);
    if (p.z > 24000.){ // strata, buttresses and weathering of the southern wall
      float h = ${f(W.seaR)} - r, band = hash12(vec2(floor(h / 70.), 3.)), bay = hash12(vec2(floor(g.x / 400.), floor(h / 70.)));
      alb *= (.8 + .4 * band) * (.9 + .2 * bay) * (1. - .45 * lineAA(mod(h, 70.) - 35., 2.5)) * (1. - .4 * lineAA(mod(g.x, 400.) - 200., 6.));
      alb *= 1. - .15 * lineAA(mod(h, 14.) - 7., .8);
      vec2 cq = vec2(g.x, h);
      alb *= 1. + (texture2D(tAerial, cq / 1400.).g - .5) * 1.4 + (texture2D(tAerial, cq / 450.).b - .5) * .8;
      float streak = texture2D(tNoise, vec2(g.x / 260., h / 1800.)).g; alb *= .88 + .24 * streak;
      alb *= mix(.5, 1.15, smoothstep(0., 320., h)) * (.8 + .4 * texture2D(tNoise, vec2(g.x / 3000., r / 400.)).g);
      // buttresses catch the light on one flank
      float bx = mod(g.x, 400.) - 200.; float lit = lineAA(bx - 14., 8.), dark = lineAA(bx + 16., 10.);
      alb *= 1. + .3 * lit - .3 * dark;
      alb += vec3(.05) * smoothstep(470., 500., h);
    }
    if (dist < 3000.) alb *= mix(vec3(1.), texture2D(tPlain, vec2(g.x, r) / 12.).rgb * 4.6, 1. - smoothstep(500., 3000., dist));
    rough = p.z > 24000. ? .45 + .25 * st : .65 + .2 * st; metal = p.z > 24000. ? .2 : .08; // the hard, mirror surface
  } else {
    // southern dome
    float nz = texture2D(tNoise, p.xy / 7000.).r;
    float seg = fract(a / (2. * PI) * 36.);
    float rib = smoothstep(0., .15, seg) * smoothstep(1., .85, seg);
    alb = vec3(.10, .10, .11) * (.6 + .8 * nz) * (.5 + .5 * rib);
    alb *= .7 + .3 * smoothstep(.2, .4, fract(r / 500.));
    alb *= .5 + .5 * smoothstep(1000., 6000., r);
    rough = .65 + .25 * (1. - rib); metal = .15;
  }
  vec3 col = emis;
  if (water < .999){
    // metals keep the brightness of the paint they stand in for
    Surf S = surf(alb, rough, metal); S.diff = alb * (1. - metal * .5); S.f0 = mix(vec3(.03), min(alb * 1.5, vec3(.9)), metal);
    vec3 amb = uDayCol * uDay * .12 + uAmb;
    if (vK > 1.5 && vK < 2.5){ // light scattered back off the Sea and the far side of the world
      float h = ${f(W.seaR)} - r, rib = smoothstep(-.2, .2, sin(g.x * .0157 + 1.));
      amb += (uDayCol * uDay * .22 + uHaze.rgb * .25 * uDay) * mix(.6, 1.3, sat(h / 500.)) * (.85 + .3 * rib);
    }
    vec3 R = reflect(-V, n);
    vec3 rad = mix(envRama(p, R, rough), uHaze.rgb * .5 + amb, rough * .6);
    // relief too small to draw hides much of the grazing sheen
    float gloss = vK > 2.5 && vK < 3.5 ? .15 : .4;
    vec3 F = envBrdf(S, max(dot(n, V), .25)) * gloss * 1.5;
    vec3 lit = sunsPBR(S, p, n, V, gloss) + S.diff * localLights(p, n) + localSpec(S, p, n, V, 1.) * gloss + S.diff * amb * (1. - F) + rad * F;
    col += lit * (1. - water);
  }
  gl_FragColor = vec4(atmos(col, vWP), 1.);
}`;

// Build the shell as a surface of revolution.
function shellGeometry(seg) {
  const prof = []; // [r, z, kind]
  prof.push([0, 0, 0], [60, 0, 0], [W.hubR, 0, 0]);
  for (let r = 200; r < W.ladderR; r += 150) prof.push([r, domeZ(r), 0]);
  const N = 60;
  for (let i = 0; i <= N; i++) { const r = W.ladderR + (W.R - W.ladderR) * i / N; prof.push([r, domeZ(r), 0]); }
  const strips = [prof];
  const cyl = (r, z0, z1, k, n) => Array.from({ length: n + 1 }, (_, i) => [r, z0 + (z1 - z0) * i / n, k]);
  strips.push(cyl(W.R, W.footZ, W.sea0, 1, 30));
  strips.push([[W.R, W.sea0, 2], [W.seaR, W.sea0, 2]]);
  strips.push(cyl(W.seaR, W.sea0, W.sea1, 4, 40));
  strips.push([[W.seaR, W.sea1, 2], [W.southR, W.sea1, 2]]);
  strips.push(cyl(W.southR, W.sea1, W.domeZ, 1, 30));
  const sd = []; for (let i = 0; i <= 30; i++) { const t = Math.sin(i / 30 * Math.PI / 2); const z = W.domeZ + (W.len - W.domeZ) * t; sd.push([i === 30 ? 0 : southDomeR(z), z, 3]); }
  strips.push(sd);
  const pos = [], nor = [], kind = [], idx = [];
  for (const s of strips) {
    const base = pos.length / 3;
    s.forEach(([r, z, k], i) => {
      const A = s[Math.max(0, i - 1)], B = s[Math.min(s.length - 1, i + 1)];
      let dr = B[0] - A[0], dz = B[1] - A[1]; const l = Math.hypot(dr, dz) || 1; dr /= l; dz /= l;
      // inward normal in (r, z): rotate tangent
      const nr = -dz, nzz = dr;
      for (let j = 0; j <= seg; j++) {
        const a = j / seg * TAU, sx = Math.sin(a), cy = -Math.cos(a);
        pos.push(r * sx, r * cy, z); nor.push(nr * sx, nr * cy, nzz); kind.push(k);
      }
    });
    for (let i = 0; i < s.length - 1; i++) for (let j = 0; j < seg; j++) {
      const a = base + i * (seg + 1) + j, b = a + seg + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aK', new THREE.Float32BufferAttribute(kind, 1));
  g.setIndex(idx);
  return g;
}

// Lit material for distant landmarks drawn in the far pass.
export function farMat({ tint = [1, 1, 1], instanced = false, emit = 0, city = 0 } = {}) {
  return new THREE.ShaderMaterial({
    defines: city ? { CITY: city } : {},
    uniforms: { ...E, uTint: { value: new THREE.Vector3(...tint) }, uCloud: IU.uCloud, tAerial: IU.tAerial, tMap: IU.tMap },
    vertexShader: `attribute vec4 aMat; attribute vec2 aEx; attribute vec3 color; varying vec3 vP; varying vec3 vN; varying vec3 vC; varying vec3 vWP; varying float vAO; varying vec2 vRM; uniform mat4 uToRama;
void main(){ mat4 M = modelMatrix;
#ifdef USE_INSTANCING
M = modelMatrix * instanceMatrix;
#endif
vec4 w = M * vec4(position, 1.); vWP = w.xyz; vP = (uToRama * w).xyz; vN = normalize(mat3(uToRama) * mat3(M) * normal);
vC = color; vAO = aEx.x; vRM = aMat.xy; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: GLSL_LIT + ENV + `uniform vec3 uTint; uniform sampler2D tAerial; varying vec3 vP; varying vec3 vN; varying vec3 vC; varying vec3 vWP; varying float vAO; varying vec2 vRM;
void main(){ vec3 n = normalize(vN + vec3(0., 1e-6, 0.)); if (!gl_FrontFacing) n = -n;
  vec3 eye = (uToRama * vec4(cameraPosition, 1.)).xyz; vec3 V = normalize(eye - vP);
  vec3 up = normalize(vec3(-vP.xy, 0.) + 1e-3);
  float nz = texture2D(tNoise, vP.xz / 400. + vP.y / 900.).g;
  vec3 alb = vC * uTint * (.8 + .4 * nz);
  float rough = clamp(vRM.x + (nz - .5) * .2, .3, 1.), metal = vRM.y * .4;
#if defined(CITY) && CITY == 1
  { // courses and panelling on distant buildings
    float h = RR - length(vP.xy), fw = fwidth(h) + 1e-3, along = vP.x + vP.z;
    float course = (1. - smoothstep(.8, .8 + fw, abs(mod(h, 14.) - 7.))) * min(1., 3. / fw);
    float fa = fwidth(along) + 1e-3, pan = (1. - smoothstep(.6, .6 + fa, abs(mod(along, 11.) - 5.5))) * min(1., 2.5 / fa);
    float storey = hash12(vec2(floor(h / 14.), floor(along / 33.)));
    alb *= (1. - .3 * max(course, pan)) * (.85 + .3 * texture2D(tNoise, vec2(along, h) / 90.).g) * mix(1., .85 + .3 * storey, min(1., 4. / fw));
    rough = clamp(rough + (storey - .5) * .2 * min(1., 4. / fw) + max(course, pan) * .3, .15, 1.); metal = vRM.y;
  }
#elif defined(CITY)
  { // the floor of New York: rings and spokes about its three hearts
    vec2 q = vec2(angOf(vP.xy) * ${f(W.seaR)}, vP.z - ${f(W.ny.z)}); q.x -= clamp(floor(q.x / 3200. + .5), -1., 1.) * 3200.;
    float r = length(q), an = atan(q.y, q.x), fw = fwidth(r) + 1e-3;
    float ring = (1. - smoothstep(5., 5. + fw, abs(mod(r, 105.) - 52.5))) * min(1., 20. / fw);
    float sp = abs(mod(an * r, 180.) - 90.), spoke = (1. - smoothstep(4., 4. + fw, sp)) * min(1., 16. / fw) * step(150., r);
    float cell = hash12(vec2(floor(r / 105.), floor(an * r / 180.)));
    if (dot(n, up) < .5){ // the sea wall
      float h = ${f(W.seaR)} - length(vP.xy), along = vP.x + vP.z, fa = fwidth(along) + 1e-3;
      float bay = (1. - smoothstep(1.5, 1.5 + fa, abs(mod(along, 60.) - 30.))) * min(1., 6. / fa);
      alb *= (.8 + .4 * texture2D(tNoise, vec2(along / 200., h / 80.)).g) * (1. - .4 * bay) * mix(.55, 1.15, sat(h / 30.));
    } else alb *= (.8 + .4 * cell) * (1. + .35 * max(ring, spoke)) * (1. + (texture2D(tAerial, vP.xz / 900.).r - .5) * 1.3);
  }
#endif
  vec3 key = normalize(up + vec3(.35, .25, -.6));
  Surf S = surf(alb, rough, metal); S.diff = alb * (1. - metal * .5); S.f0 = mix(vec3(.04), min(alb * 1.6, vec3(.95)), metal);
  vec3 day = uDayCol * uDay;
  float lk = 1.;
#ifdef CITY
  lk = .45;
#endif
  Surf Wd = S; Wd.a = max(S.a, .1);
  vec3 direct = sunsPBR(S, vP, n, V, .6) * 1.1 + (S.diff * max(dot(n, key), 0.) + min(ggx(Wd, n, V, key), vec3(1.)) * .6) * day * .55 + (S.diff * localLights(vP, n) + localSpec(S, vP, n, V, 1.) * .5) * lk;
  vec3 irr = day * max(.10 + .12 * dot(n, up), .02) + uAmb;
  vec3 R = reflect(-V, n);
  // walls mirror the far side of the world above and their own ground below
  vec3 rad = mix(alb * (day * .5 + uAmb), envRama(vP, R, rough) * .8 + uHaze.rgb * .3 * uDay, smoothstep(-.3, .3, dot(R, up)));
  float occ = mix(.25, 1., vAO);
  vec3 F = envBrdf(S, max(dot(n, V), .2)) * .8;
  vec3 col = direct * mix(.25, 1., vAO) + (S.diff * irr * (1. - F) + rad * F) * occ;
#ifndef CITY
  // polished spikes catch the glow of the whole world along their flanks
  col += (uHaze.rgb * .6 + day * .1) * pow(1. - sat(dot(n, V)), 3.) * (1. - vRM.x) * (.4 + vRM.y) * .8;
#endif
  gl_FragColor = vec4(atmos(col, vWP), 1.); }`,
    side: THREE.DoubleSide,
  });
}

// Matrix placing a y-up model on the inner surface.
export function onSurface(a, r, z, s = 1, ry = 0, sy = s) {
  const m = new THREE.Matrix4().makeRotationZ(a);
  m.multiply(new THREE.Matrix4().makeTranslation(0, -r, z));
  m.multiply(new THREE.Matrix4().makeRotationY(ry));
  return m.multiply(new THREE.Matrix4().makeScale(s, sy, s));
}

function cloudLayer(radius, z0, z1, k) {
  const g = new THREE.CylinderGeometry(radius, radius, z1 - z0, 128, 1, true); g.rotateX(Math.PI / 2); g.translate(0, 0, (z0 + z1) / 2);
  const m = new THREE.ShaderMaterial({
    uniforms: { ...E, tWeather: IU.tWeather, uCloud: IU.uCloud, uK: { value: k }, uZ: { value: new THREE.Vector2(z0, z1) } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `varying vec3 vP; varying vec3 vWP; void main(){ vP = position; vec4 w = modelMatrix * vec4(position, 1.); vWP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: GLSL + `uniform sampler2D tWeather; uniform vec4 uCloud; uniform float uK; uniform vec2 uZ; varying vec3 vP; varying vec3 vWP;
void main(){ float a = angOf(vP.xy);
  // unrolled around the axis with a whole number of repeats, so there is no seam
  vec2 q = vec2(a / (2. * PI) * 2., vP.z / 17000.) + vec2(uTime * .0008 + uK * .43, uK * .61);
  vec2 gx = safe2(dFdx(q), 8.), gy = safe2(dFdy(q), 8.); gx.x -= 2. * floor(gx.x / 2. + .5); gy.x -= 2. * floor(gy.x / 2. + .5);
  vec3 w = textureGrad(tWeather, q, gx, gy).rgb;
  float cov = uCloud.x, over = smoothstep(.6, .9, cov);
  float d = mix(w.r, w.g, over);
  vec2 bx = gx * 6. + vec2(.012, 0.), by = gy * 6. + vec2(0., .012);
  float mass = over > .01 ? mix(w.b, textureGrad(tWeather, q, bx, by).g, over) : w.b;
  d = mix(d, mass, over * .45);
  // fair weather: only the hearts of the broad masses, with feathered edges
  float lo = 1.04 - cov * .75 + uK * .1;
  float fair = smoothstep(lo - .12, lo + .3, d * .65 + mass * .35) * smoothstep(lo - .25, lo + .1, mass);
  float al = mix(fair * .72, smoothstep(.0, .3, d) * .95 + .05, over);
  al *= smoothstep(uZ.x, uZ.x + 2500., vP.z) * smoothstep(uZ.y, uZ.y - 2500., vP.z);
  if (al < .004) discard;
  float thick = sat((d - lo * (1. - over)) / max(1. - lo * (1. - over), .1));
  // relief: compare with the cloud a little way toward the light
  vec3 w2 = textureGrad(tWeather, q + vec2(.006, .008), gx * 2., gy * 2.).rgb, w3 = textureGrad(tWeather, q + vec2(.018, .024), bx, by).rgb;
  float relief = (d - mix(w2.r, w2.g, over)) * 1.6 + (mass - mix(w3.b, w3.g, over)) * 1.8;
  // light from the suns beneath
  float glow = 0.;
  for (int i = 0; i < 3; i++){ float dd = abs(mod(a - VA - float(i) * 2.0943951 + PI, 2. * PI) - PI); glow += exp(-dd * dd * 18.); }
  float inV = smoothstep(VN.x - 3000., VN.x + 2000., vP.z) * (1. - smoothstep(VS.y - 2000., VS.y + 3000., vP.z));
  vec3 eye = (uToRama * vec4(cameraPosition, 1.)).xyz; bool inside = length(eye.xy) < length(vP.xy);
  // seen from the axis the tops are lit; from below the thick cores are grey
  float shade = inside ? mix(.62 + .45 * thick, .5 + .55 * d, over) + relief * (.8 - .4 * over) : 1.05 - .45 * thick + relief * .5 + (d - mass) * .4;
  shade = clamp(shade, .25, 1.5);
  vec3 col = uDayCol * uDay * (inside ? (.7 + .4 * glow * inV) : (.6 + .4 * glow * inV)) * shade;
  col = mix(col * vec3(.82, .9, 1.05), col, sat(shade));
  col += localLights(vP, normalize(vec3(-vP.xy, 0.))) * .5;
  float dist = length(vWP - cameraPosition); al *= smoothstep(150., 1800., dist);
  gl_FragColor = vec4(atmos(col, vWP), finite1(al) ? al * .9 : 0.); }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 10 + k; mesh.frustumCulled = false;
  return mesh;
}

// Soft additive ribbon of light hanging over each valley.
function valleyHaze() {
  const pos = [], uv = [], idx = [];
  for (const a of W.valleys) for (const [R, [z0, z1]] of [[W.R, W.valleyN], [W.southR, W.valleyS]]) {
    for (const tilt of [-0.5, 0, 0.5]) {
      const b = pos.length / 3, n = 24;
      for (let i = 0; i <= n; i++) {
        const z = z0 + (z1 - z0) * i / n;
        const p0 = toXYZ(a, R, z), p1 = toXYZ(a + tilt * 0.25, R - 3500, z);
        pos.push(...p0, ...p1); uv.push(0, i / n, 1, i / n);
        if (i < n) { const k = b + i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    uniforms: { ...E, uK: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; varying vec3 vP; varying vec3 vWP; void main(){ vUv = uv; vP = position; vec4 w = modelMatrix * vec4(position, 1.); vWP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: GLSL + `uniform float uK; varying vec2 vUv; varying vec3 vP; varying vec3 vWP;
void main(){ float f = pow(sat(1. - vUv.x), 3.) * smoothstep(0., .08, vUv.y) * smoothstep(1., .92, vUv.y);
  float n = .7 + .6 * texture2D(tNoise, vec2(vP.z / 6000. + uTime * .003, vUv.x * .3)).r;
  float near = smoothstep(300., 3000., length(vWP - cameraPosition));
  gl_FragColor = vec4(safe3(uDayCol * uDay * f * n * .05 * uK * near * min(valleyGlow(vP.z), 1.5)), 1.); }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5; return mesh;
}

function waterfall() {
  // Integrate a falling stream in the rotating frame.
  const a0 = 0.42, p = toXYZ(a0, 3600, domeZ(3600) + 150), v = [0, 0, 0], pts = [];
  for (let i = 0; i < 4000; i++) {
    if (i % 20 === 0) pts.push(new THREE.Vector3(...p));
    fallStep(p, v, 0.25, 0.02); p[2] += 1.2;
    const r = Math.hypot(p[0], p[1]); if (r > W.R - 20 || p[2] < domeZ(r)) { if (r > W.R - 20) break; p[2] = domeZ(r) + 60; }
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const g = new THREE.TubeGeometry(curve, 80, 45, 8, false);
  const m = new THREE.ShaderMaterial({
    uniforms: { ...E, uA: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; varying vec3 vWP; varying vec3 vN; void main(){ vUv = uv; vec3 q = position + normal * (uv.x * uv.x * 160. - 15.); vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(q, 1.); vWP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: GLSL + `uniform float uA; varying vec2 vUv; varying vec3 vWP; varying vec3 vN;
void main(){ float n = texture2D(tNoise, vec2(vUv.x * 2. - uTime * .2, vUv.y * 3.)).g; float n2 = texture2D(tNoise, vec2(vUv.x * 5. - uTime * .45, vUv.y * 2.)).r;
  float n3 = texture2D(tNoise, vec2(vUv.x * 1.2 - uTime * .12, vUv.y)).r;
  float e = abs(dot(normalize(vN), normalize(cameraPosition - vWP)));
  float body = n * .6 + n2 * .5 + n3 * .4 - .2;
  float al = sat(body * 1.3) * e * e * mix(1., .55, vUv.x) * smoothstep(0., .05, vUv.x) * smoothstep(1., .8, vUv.x);
  gl_FragColor = vec4(atmos(vec3(.92, .95, 1.) * (uDay * (.7 + .6 * n) + .05), vWP), al * uA * .8); }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.userData.mid = pts[pts.length >> 1]; mesh.renderOrder = 6;
  return mesh;
}

// Simple vertex-coloured geometry for generated landmarks. `ao(y)` darkens toward the ground.
export function soup() {
  const P = [], N = [], C = [], O = [], RM = [];
  let base = null, rm = [0.6, 0.1];
  const put = (v, n, col, ao) => { P.push(v[0], v[1], v[2]); N.push(n[0], n[1], n[2]); C.push(col[0], col[1], col[2]); O.push(ao); RM.push(rm[0], rm[1]); };
  const tri = (a, b, c, col, ao = 1) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-9) return; const n = [nx / l, ny / l, nz / l];
    put(a, n, col, ao); put(b, n, col, ao); put(c, n, col, ao);
  };
  const quad = (a, b, c, d, col, ao) => { tri(a, b, c, col, ao); tri(a, c, d, col, ao); };
  const T = (M, x, y, z) => { if (!M) return [x, y, z]; const e = M.elements; return [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]]; };
  const D = (M, x, y, z) => { if (!M) return [x, y, z]; const e = M.elements, a = e[0] * x + e[4] * y + e[8] * z, b = e[1] * x + e[5] * y + e[9] * z, c = e[2] * x + e[6] * y + e[10] * z, l = Math.hypot(a, b, c) || 1; return [a / l, b / l, c / l]; };
  const occ = y => (base ? base(y) : 1);
  return {
    tri, quad,
    shade(f) { base = f; return this; },
    // roughness and metalness of what follows
    surf(rough, metal) { rm = [rough, metal]; return this; },
    box(x, y, z, w, h, d, col, M) {
      const c = [[-1, 0, -1], [1, 0, -1], [1, 0, 1], [-1, 0, 1], [-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]].map(([i, j, k]) => [T(M, x + i * w / 2, y + j * h, z + k * d / 2), occ(y + j * h)]);
      const face = (i, j, k, l, n) => { const nn = D(M, ...n); for (const q of [i, j, k, i, k, l]) put(c[q][0], nn, col, c[q][1]); };
      face(4, 7, 6, 5, [0, 1, 0]); face(0, 4, 5, 1, [0, 0, -1]); face(1, 5, 6, 2, [1, 0, 0]); face(2, 6, 7, 3, [0, 0, 1]); face(3, 7, 4, 0, [-1, 0, 0]);
    },
    // surface of revolution about local y: prof = [[r, y], ...], smoothly shaded around
    lathe(prof, n, col, M, x = 0, z = 0, smooth = false) {
      const seg = [];
      for (let j = 0; j < prof.length - 1; j++) { const dr = prof[j + 1][0] - prof[j][0], dy = prof[j + 1][1] - prof[j][1], l = Math.hypot(dr, dy) || 1; seg.push([dy / l, -dr / l]); }
      const nrm = (j, k) => { if (!smooth) return seg[k]; const a = seg[Math.max(0, j - 1)], b = seg[Math.min(seg.length - 1, j)], l = Math.hypot(a[0] + b[0], a[1] + b[1]) || 1; return [(a[0] + b[0]) / l, (a[1] + b[1]) / l]; };
      const V_ = (j, k, i) => { const t = i / n * TAU, c = Math.cos(t), s = Math.sin(t), [r, y] = prof[j], [nr, ny] = nrm(j, k); return [T(M, x + r * c, y, z + r * s), D(M, nr * c, ny, nr * s), occ(y)]; };
      for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < n; i++) {
        const a = V_(j, j, i), b = V_(j + 1, j, i), c = V_(j + 1, j, i + 1), d = V_(j, j, i + 1);
        for (const q of [a, b, c, a, c, d]) put(q[0], q[1], col, q[2]);
      }
    },
    build() {
      const g = new THREE.BufferGeometry(), n = P.length / 3;
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
      const m = new Float32Array(n * 4), e = new Float32Array(n * 2); for (let i = 0; i < n; i++) { e[i * 2] = O[i]; m[i * 4] = RM[i * 2]; m[i * 4 + 1] = RM[i * 2 + 1]; }
      g.setAttribute('aMat', new THREE.BufferAttribute(m, 4)); g.setAttribute('aEx', new THREE.BufferAttribute(e, 2));
      g.computeBoundingSphere(); return g;
    },
  };
}

export class Interior {
  constructor(q) {
    this.q = q; this.root = new THREE.Group(); this.root.matrixAutoUpdate = false;
    this.land = new THREE.Group(); this.root.add(this.land);
  }
  async load() {
    const [map, mask, water, plain, ice, weather, aerial] = await Promise.all([tex('map.webp', { big: true }), data('mapm.webp'), data('water_n.webp'), tex('plain.webp'), tex('ice.webp'), data('weather.webp'), data('aerial.webp')]);
    IU.tWeather.value = weather; IU.tAerial.value = aerial;
    for (const t of [map, mask]) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; }
    IU.tMap.value = map; IU.tMask.value = mask; IU.tWater.value = water; IU.tPlain.value = plain; IU.tIce.value = ice;
    this.shell = new THREE.Mesh(shellGeometry(this.q.seg), new THREE.ShaderMaterial({ uniforms: { ...E, ...IU }, vertexShader: SHELL_V, fragmentShader: SHELL_F, side: THREE.DoubleSide }));
    this.shell.frustumCulled = false; this.root.add(this.shell);
    this.sagitta = W.R * (1 - Math.cos(Math.PI / this.q.seg)); // how far a flat facet stands inside the true circle
    this.haze = valleyHaze(); this.root.add(this.haze);
    this.clouds = [cloudLayer(5200, 2500, 47000, 0), cloudLayer(6000, 3500, 46000, 1)];
    this.clouds.forEach(c => this.root.add(c));
    this.falls = waterfall(); this.root.add(this.falls);
    this.buildLandmarks();
  }
  buildLandmarks() {
    const mat = this.farM = farMat();
    // Horns: model +y runs from the dome floor northward.
    const H = models.horns;
    this.horns = new THREE.Mesh(H.parts[0].geos.solid, farMat({ tint: [1.9, 1.9, 2.0] }));
    this.horns.rotation.x = -Math.PI / 2; this.horns.position.z = W.horn.tip + 6500; this.horns.frustumCulled = false;
    this.land.add(this.horns);
    this.hornTips = [new THREE.Vector3(0, 0, W.horn.tip)];
    this.horns.updateMatrix();
    for (let i = 0; i < 6; i++) this.hornTips.push(new THREE.Vector3(...H.marks['l' + i]).applyMatrix4(this.horns.matrix));

    // New York
    const S = soup().surf(0.7, 0.1), n = 128, { len, wid, z: zc } = W.ny;
    const P = (t, k, r) => toXYZ(Math.cos(t) * len / 2 * k / W.seaR, r, zc + Math.sin(t) * wid / 2 * k);
    for (let i = 0; i < n; i++) {
      const t0 = i / n * TAU, t1 = (i + 1) / n * TAU, wall = NY_FLOOR - 20;
      S.quad(P(t0, 1, W.seaR + 5), P(t1, 1, W.seaR + 5), P(t1, 1, wall), P(t0, 1, wall), [0.16, 0.16, 0.17], 0.7);
      S.quad(P(t0, 1, wall), P(t1, 1, wall), P(t1, 0.985, wall), P(t0, 0.985, wall), [0.2, 0.2, 0.21]);
      for (let k = 0; k < 8; k++) { const a = 0.985 * (1 - k / 8), b = 0.985 * (1 - (k + 1) / 8); S.quad(P(t0, a, NY_FLOOR), P(t1, a, NY_FLOOR), P(t1, b, NY_FLOOR), P(t0, b, NY_FLOOR), [0.085, 0.085, 0.09]); }
    }
    this.ny = new THREE.Group(); this.land.add(this.ny);
    const isl = new THREE.Mesh(S.build(), farMat({ city: 2 })); isl.frustumCulled = false; this.ny.add(isl);
    this.layout = newYorkLayout();
    const cityM = farMat({ city: 1 });
    const B = soup().shade(y => 0.35 + 0.65 * Math.min(1, Math.max(0, y) / 90));
    const dome = (r, h, y = 0) => [[r, y], [r, y + h], [r * .93, y + h + r * .25], [r * .8, y + h + r * .42], [r * .6, y + h + r * .56], [r * .35, y + h + r * .66], [0, y + h + r * .7]];
    const ball = (r, y) => Array.from({ length: 9 }, (_, i) => { const t = (i / 8 - 0.5) * Math.PI; return [Math.max(0, r * Math.cos(t)), y + r * Math.sin(t)]; });
    // roughness and metalness: polished tanks and spires, duller blocks
    const FINISH = { ny1: [0.35, 0.5], ny2: [0.3, 0.5], ny3: [0.25, 0.6], ny4: [0.4, 0.5], ny5: [0.6, 0.15], ny6: [0.4, 0.4], ny7: [0.7, 0.1], ny8: [0.45, 0.35] };
    const fine = this.q.density >= 0.7 ? 1 : 0.6, seg = k => Math.max(5, Math.round(k * fine));
    const shade = soup();
    // lower works filling the ground between the three complexes
    const F = rng(31), fill = [], tones = [[1, 1, 1], [1.08, 1, 0.9], [0.92, 0.98, 1.08], [1.15, 1.12, 1.08], [0.8, 0.82, 0.86]];
    for (let i = 0; i < 260 * fine; i++) {
      const x = F.range(-4800, 4800), z = F.range(-1400, 1400);
      if ((x / (len / 2)) ** 2 + (z / (wid / 2)) ** 2 > 0.88 || [-3200, 0, 3200].some(c => Math.hypot(x - c, z) < 1250)) continue;
      fill.push({ k: F.pick(['ny2', 'ny5', 'ny7', 'ny8', 'ny8', 'ny4']), x, z, s: F.range(0.35, 0.8), ry: F() * TAU });
    }
    for (const it of [...this.layout, ...fill]) {
      const tn = tones[Math.floor(Math.abs(Math.sin(it.x * 12.9 + it.z * 78.2) * 437.5) % 5)], T_ = c => c.map((v, i) => v * tn[i]);
      const M = onSurface(it.x / W.seaR, NY_FLOOR, zc + it.z, it.s, it.ry), c1 = T_([.2, .21, .22]), c2 = T_([.12, .125, .135]), c3 = T_([.27, .26, .24]);
      const [rg, mt] = FINISH[it.k] || FINISH.ny8; B.surf(rg + (tn[0] - 1) * 0.4, mt);
      switch (it.k) {
        case 'ny1': B.lathe([[40, 0], [30, 60], [22, 62], [22, 180], [14, 300], [0, 420]], seg(12), c1, M); for (let i = 0; i < 6; i++) B.lathe([[20, 80 + i * 36], [28, 84 + i * 36], [16, 92 + i * 36]], seg(12), c2, M); break;
        case 'ny2': B.lathe(dome(48, 20), seg(16), c1, M, 0, 0, true); B.lathe([[6, 50], [0, 135]], 6, c3, M); break;
        case 'ny3': B.lathe([[16, 0], [14, 60]], seg(10), c2, M); B.lathe(ball(32, 80), seg(14), c3, M, 0, 0, true); B.lathe(ball(22, 115), seg(12), c1, M, 30, 10, true); B.lathe(ball(20, 125), seg(12), c3, M, -22, -12, true); B.lathe(ball(16, 150), seg(10), c1, M, 0, 0, true); break;
        case 'ny4': for (let i = 0; i < 3; i++) B.lathe([[14, 0], [10, 10], [10, 160 + i * 40], [0, 176 + i * 40]], seg(10), c1, M, 22 * Math.cos(-i * 2.094), 22 * Math.sin(-i * 2.094)); break;
        case 'ny5': B.box(0, 0, 0, 56, 52, 80, c3, M); B.lathe(dome(12, 60, 48), seg(10), c1, M, 0, 0, true); break;
        case 'ny6': B.lathe(ball(16, 40), seg(10), c1, M, 0, 0, true); B.lathe([[60, 0], [50, 50], [25, 82], [0, 90]], seg(12), c2, M, 0, 0, true); break;
        case 'ny7': B.box(0, 0, 0, 56, 20, 90, c3, M); break;
        default: for (let i = 0; i < 5; i++) B.lathe(dome(6, 50 + (i * 37) % 60), seg(8), i % 2 ? c1 : c2, M, i ? 16 * Math.cos(i * 1.57) : 0, i ? 16 * Math.sin(i * 1.57) : 0);
      }
      // contact shadow and a cast shadow on the island floor
      const r = (FOOT[it.k] || 30) * it.s, h = (it.k === 'ny1' ? 300 : it.k === 'ny4' ? 180 : it.k === 'ny7' ? 20 : 90) * it.s;
      const G = (dx, dz) => toXYZ((it.x + dx) / W.seaR, NY_FLOOR - 1.5, zc + it.z + dz);
      for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, b = (i + 1) / 10 * TAU; shade.tri(G(0, 0), G(Math.cos(a) * r * 1.5, Math.sin(a) * r * 1.5), G(Math.cos(b) * r * 1.5, Math.sin(b) * r * 1.5), [0, 0, 0], 0.5); }
      const sx = -h * 0.35, sz = h * 0.55, l = Math.hypot(sx, sz), px = -sz / l * r * 0.8, pz = sx / l * r * 0.8;
      shade.quad(G(px, pz), G(-px, -pz), G(sx - px * 0.6, sz - pz * 0.6), G(sx + px * 0.6, sz + pz * 0.6), [0, 0, 0], 0.5);
    }
    const city = new THREE.Mesh(B.build(), cityM); city.frustumCulled = false; this.ny.add(city);
    const shadowM = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
    const sh = new THREE.Mesh(shade.build(), shadowM); sh.frustumCulled = false; sh.renderOrder = 1; this.ny.add(sh);
    // towns
    this.towns = {};
    const R = rng(5);
    for (const t of W.towns) {
      const T = soup().shade(y => 0.4 + 0.6 * Math.min(1, y / 40)), TS = soup(), round = t.id === 'london' || t.id === 'tokyo';
      const step = round ? 80 : 70;
      for (let x = -t.s; x <= t.s; x += step) for (let z = -t.s * 0.8; z <= t.s * 0.8; z += step * 1.1) {
        const edge = Math.max(Math.abs(x) / t.s, Math.abs(z) / (t.s * 0.8));
        if (R() < 0.12 + edge * edge * 0.3) continue;
        const v = R.range(0.13, 0.24), c = [v, v, v * 1.02], M = onSurface(t.a + x / W.R, W.R, t.z + z, 1, round ? R() * 3 : 0);
        let h, w; T.surf(0.45 + (v - 0.13) * 2.5, round ? 0.35 : 0.2);
        if (round) { h = R.range(35, 75); w = R.range(14, 22); T.lathe([[w, 0], [w, h], [w * 0.7, h + w * 0.5], [0, h + w * 0.65]], 8, c, M); }
        else { h = R.range(25, 50) * (1.3 - edge * 0.5); w = R.range(14, 24); T.box(0, 0, 0, w * 2, h, R.range(34, 62), c, M); if (R() < 0.2) T.box(0, h, 0, w, h * 0.4, w, c, M); }
        const G = (dx, dz) => toXYZ(t.a + (x + dx) / W.R, W.R - 1.5, t.z + z + dz);
        TS.quad(G(-w, -w), G(w, -w), G(w - h * 0.35, w + h * 0.55), G(-w - h * 0.35, w + h * 0.55), [0, 0, 0]);
      }
      const m = new THREE.Mesh(T.build(), cityM); m.frustumCulled = false; this.land.add(m); this.towns[t.id] = m;
      const ts = new THREE.Mesh(TS.build(), shadowM); ts.frustumCulled = false; ts.renderOrder = 1; m.add(ts);
    }
  }
  // Place the Rama frame so that local frame F maps onto the scene.
  setFrame(F) {
    // scene = Ry(180) * T(0, r, -z) * Rz(-a) * world
    const m = new THREE.Matrix4().makeRotationY(F.turned ? 0 : Math.PI)
      .multiply(F.off ? new THREE.Matrix4().makeTranslation(F.off[0], -F.off[1], F.off[2] - F.z) : new THREE.Matrix4().makeTranslation(0, F.r, -F.z))
      .multiply(new THREE.Matrix4().makeRotationZ(-F.a));
    this.root.matrix.copy(m); this.root.matrixWorldNeedsUpdate = true; this.root.updateMatrixWorld(true);
    E.uToRama.value.copy(m).invert();
  }
  show(o = {}) {
    this.falls.visible = !!o.falls;
    this.clouds.forEach(c => { c.visible = IU.uCloud.value.x > 0.01; });
    for (const id in this.towns) this.towns[id].visible = id !== o.hideTown;
    this.haze.visible = E.uDay.value > 0.01;
  }
}
