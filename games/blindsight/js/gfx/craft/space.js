// Open space for the overhauled tiers: a starfield over the Milky Way, and Big Ben, an oblate failed star
// with layered cloud decks, heat leaking through its clearings, limb haze and lightning.
import * as THREE from '../three.js';
import { tex } from '../assets.js';
import { COMMON } from '../glsl.js';
import { hub } from '../core/hub.js';
import { CT } from './tuning.js';

const FRAG = COMMON + /* glsl */`
varying vec3 vDir;
uniform sampler2D tNoise, tEnv, tBen, tSwirl, tGal;
uniform vec2 uEnv;
uniform float uTime, uGain, uCapture, uSeed, uFlash, uSunK;
uniform vec3 uGround, uSunDir, uSunCol, uZen, uHor, uNeb1, uNeb2;
uniform vec4 uBen, uBenP;
uniform mat3 uBenF;   // world -> Ben (y pole)
uniform mat3 uGalF;   // world -> galactic (y pole)
uniform vec4 uK;      // stars, galaxy, ben gain, oblateness
uniform vec4 uK2;     // spin, flash, unused, pixel angle
uniform vec3 uKey;    // direction of the faint key on Ben's clouds

float px;

vec3 starLayer(vec2 q, float face, float n, float keep, float gain, float seed){
  vec2 g = q*n, id = floor(g), f = fract(g);
  vec3 h = hash33(vec3(id, face*7.1+seed));
  if (h.x > keep) return vec3(0.);
  vec3 h2 = hash33(vec3(id+91.7, face*3.3+seed));
  vec2 c = .25+.5*h.yz;
  float cell = 1./n;                         // radians-ish per cell
  float r = max(px*.75, 1e-5)/cell;          // star radius in cells
  float rr = min(r, .12);
  vec2 o = (f-c)/rr; float d2 = dot(o,o);
  float mag = pow(h2.x, 12.)*5. + .04 + h2.y*h2.y*.22;
  float energy = min(1., (rr*rr)/(r*r));
  vec3 tint = h2.z < .5 ? mix(vec3(1.,.72,.5), vec3(1.,.95,.9), h2.z*2.) : mix(vec3(1.,.95,.9), vec3(.7,.8,1.), h2.z*2.-1.);
  return tint*mag*gain*exp(-d2)*energy;
}
vec3 galaxy(vec3 g, float lod){
  float v = asin(clamp(g.y,-1.,1.))/1.5708;
  if (abs(v) > .5) return vec3(0.);
  vec2 uv = vec2(atan(g.z, g.x+1e-6)/6.2832+.5, v+.5);
  vec3 c = textureLod(tGal, uv, lod).rgb; return c*c;
}
vec3 space(vec3 d){
  vec3 g = uGalF*d;
  vec3 gal = galaxy(g, uCapture*4.);
  float gl = luma(gal);
  vec3 c = mix(vec3(gl), gal, .7)*uK.y;
  c *= mix(vec3(1.), normalize(uNeb1+uNeb2+.01)*1.7, .25);
  if (uCapture < .5) {
    vec3 a = abs(g); vec2 q; float face;
    if (a.x >= a.y && a.x >= a.z) { q = g.yz/a.x; face = g.x > 0. ? 0. : 1.; }
    else if (a.y >= a.z) { q = g.xz/a.y; face = g.y > 0. ? 2. : 3.; }
    else { q = g.xy/a.z; face = g.z > 0. ? 4. : 5.; }
    q = atan(q); // equal-angle
    float dense = sat(gl*2.5);
    vec3 s = starLayer(q, face, 40., .3, 1.1, 1.);
    s += starLayer(q, face, 110., .14+dense*.45, .5, 2.);
    #ifndef LEAN
    s += starLayer(q, face, 260., .05+dense*.6, .3, 3.);
    #endif
    c += s*uK.x;
  }
  return c;
}

// Ray against a unit sphere centred at the origin. Returns (near, far) or far<0.
vec2 sph(vec3 o, vec3 d, float r){ float b = dot(o,d), c = dot(o,o)-r*r, h = b*b-c; if (h < 0.) return vec2(1.,-1.); h = sqrt(h); return vec2(-b-h, -b+h); }
vec2 lonlat(vec3 n){ return vec2(atan(n.z, n.x+1e-7)/6.2832 + uBenP.z + uTime*uK2.x, asin(clamp(n.y,-1.,1.))/3.14159+.5); }

vec3 ember(float t){ // black-body-like ramp of a cool dwarf
  t = max(t, 0.);
  vec3 c = mix(vec3(.02,.002,.002), vec3(.26,.025,.014), sat(t*2.));
  c = mix(c, vec3(.85,.16,.045), sat(t*2.-1.));
  return mix(c, vec3(1.2,.45,.16), sat(t-1.));
}

vec3 ben(vec3 c, vec3 dw){
  float D = 1./sin(uBen.w);
  vec3 sc = vec3(1., 1./uK.w, 1.);
  vec3 o = uBenF*(-uBen.xyz*D)*sc, d0 = uBenF*dw*sc; float dl = length(d0); vec3 d = d0/dl;
  vec3 L = normalize(uBenF*uKey*sc);
  float b = -dot(o,d); vec3 cp = o+d*b; float miss = length(cp)-1.;
  float gain = uBenP.x*uK.z;
  vec3 hazeC = vec3(.5,.09,.06);
  if (b > 0.) {
    float m = max(miss, 0.);
    float side = .45+.55*sat(dot(normalize(cp+1e-6), L)*.7+.5);
    c += hazeC*(exp(-m*90.)*.55 + exp(-m*22.)*.12 + exp(-m*5.)*.018)*side*gain;
  }
  vec2 hit = sph(o, d, 1.);
  if (hit.y < 0. || b < 0.) return c;
  vec3 n = normalize(o+d*hit.x);
  float mu = sat(dot(n,-d));
  vec2 uv = lonlat(n);
  // level of detail from the footprint, free of the seam at the date line
  float foot = hit.x*px/max(mu,.15);
  float lod = uCapture > .5 ? 5. : clamp(log2(max(foot*2048./6.2832, 1e-4)), 0., 8.);
  vec3 top = textureLod(tBen, uv, lod).rgb;
  // the lower deck sits beneath, shifted by parallax
  vec3 tang = d + n*mu;
  vec3 east = normalize(vec3(-n.z, 0., n.x)+vec3(1e-5,0.,0.)), north = cross(east, n);
  float cl = max(length(n.xz), .2);
  vec2 par = vec2(dot(tang,east)/(6.2832*cl), dot(tang,north)/3.14159)/max(mu,.25);
  vec3 low = textureLod(tBen, uv+par*.012, lod+.5).rgb;
  float deck = top.r, heat = low.g, haze = top.b;
  float det = .5, det2 = .5;
  #ifndef LEAN
  if (uCapture < .5) {
    vec2 w = vec2(top.r, top.b)*.05;
    float near = 1.-smoothstep(.5, 2.5, lod);
    vec3 s1 = textureLod(tSwirl, uv*vec2(8.,6.)+w+vec2(uTime*.0004,0.), max(lod+1.,0.)).rgb;
    vec3 s2 = textureLod(tSwirl, uv*vec2(28.,22.)+w*2.-vec2(uTime*.0006,0.), max(log2(max(foot*28.*512./6.2832,1e-4)),0.)).rgb;
    det = mix(.5, s1.r, .4+.6*near); det2 = mix(.5, s2.g*.6+s2.b*.4, near);
    float close = 1.-smoothstep(.15, 1., foot*2048./6.2832);
    deck = sat(deck + (det-.5)*(.14+.2*close) + (det2-.5)*(.1+.16*close));
    heat = sat(heat*(.55+.9*det) + (det2-.5)*.2*heat);
  }
  #endif
  // relief of the cloud tops
  vec2 lt = vec2(dot(L,east), dot(L,north));
  float e = .004 + lod*.002;
  float ahead = textureLod(tBen, uv+vec2(lt.x*.5/cl, lt.y)*e, lod+1.).r;
  float relief = clamp(1.+(deck-ahead)*2.2, .55, 1.5);
  float nl = dot(n,L);
  float day = smoothstep(-.25, .9, nl);
  vec3 alb = mix(vec3(.045,.010,.010), vec3(.17,.045,.034), smoothstep(.15,.6,deck));
  alb = mix(alb, vec3(.36,.15,.11), smoothstep(.6,1.,deck));
  float limb = .3+.7*pow(mu, .6);
  vec3 o3 = alb*(.08+.8*day)*relief*limb;
  // light from within: brightest in the clearings, soaking up through thin cloud
  float glow = heat*.8 + (1.-deck)*.16;
  float through = 1.-smoothstep(.35,.95,deck)*.6;
  o3 += ember(glow*.85+ (det-.5)*.1)*through*(.35+.65*pow(mu,.8))*(1.15-.45*day);
  // high haze, pale and thin
  o3 += vec3(.16,.07,.065)*haze*(.25+.75*day)*(.5+.5*limb)*.5;
  // lightning under the decks
  if (uCapture < .5 && uK2.y > 0.) for (int i = 0; i < 5; i++) {
    float fi = float(i); float tt = uTime*(.45+fi*.11)+fi*3.1; float id = floor(tt), ph = fract(tt);
    vec3 h = hash33(vec3(id, fi, 7.)); if (h.z > .25+uBenP.w*.6) continue;
    vec3 toEye = normalize(o); vec3 t1 = normalize(cross(toEye, vec3(0.,1.,.01))), t2 = cross(t1, toEye);
    vec3 c0 = normalize(toEye + t1*(h.x-.5)*1.5 + t2*(h.y-.5)*.9);
    float dd = length(n-c0);
    float fl = exp(-ph*9.)*(.6+.4*sin(ph*60.)) + .5*exp(-abs(ph-.18)*30.);
    float tex_ = sat(det*1.6-.3)*(.4+deck);
    o3 += vec3(1.,.7,.7)*exp(-dd*dd*5000.)*fl*tex_*uK2.y*1.4;
    o3 += vec3(.8,.3,.3)*exp(-dd*dd*700.)*fl*tex_*uK2.y*.2;
  }
  // aurora
  float alat = abs(n.y);
  float aur = exp(-abs(alat-.93+ (haze-.3)*.02)*60.);
  o3 += vec3(.5,.08,.12)*aur*(.3+det)*.5;
  // air over the limb
  float air = pow(1.-mu, 3.);
  o3 = mix(o3, hazeC*(.18+.4*day), air*.75);
  o3 += hazeC*pow(1.-mu, 8.)*.25*(.4+.6*day);
  float edge = smoothstep(0., max(px*D*1.5, 1e-4), -miss);
  c = mix(c, o3*gain, edge);
  return c;
}

void main(){
  vec3 d = normalize(vDir);
  px = max(length(fwidth(d))*.7, 1e-5);
  if (uK2.w > 0. && uCapture < .5) px = uK2.w;
  vec3 c = space(d)*uGain;
  if (uCapture > .5) c += mix(mix(uHor, uZen, sat(d.y)), uGround, sat(-d.y))*.12;
  float sd = max(dot(d,uSunDir), 0.);
  if (uBen.w > 0.) c = ben(c, d);
  c += uSunK*uSunCol*(smoothstep(.99985,.99995,sd)*40.*(1.-uCapture)+pow(sd,2000.)*3.+pow(sd,200.)*.5+pow(sd,16.)*.03);
  if (uCapture > .5 && uEnv.x > 0.) {
    vec2 uv = vec2((atan(d.z,d.x)-uEnv.y)/6.2832+.5, .5+asin(clamp(d.y,-1.,1.))/3.14159);
    vec3 e = textureLod(tEnv,uv,0.).rgb; e = e*e*12.;
    vec3 base = mix(mix(uHor,uZen,.4), uGround, .3);
    c = mix(c, base*e, uEnv.x);
  }
  c += uFlash*vec3(.7,.75,1.)*.2;
  c = vec3(c.r>=0.&&c.r<6e4?c.r:0., c.g>=0.&&c.g<6e4?c.g:0., c.b>=0.&&c.b<6e4?c.b:0.);
  gl_FragColor = vec4(c,1.);
}`;

const frame = (x, y, z) => new THREE.Matrix3().set(x.x, x.y, x.z, y.x, y.y, y.z, z.x, z.y, z.z);

// The frame of Big Ben for a look: pole and the two equatorial axes, in world space.
export function benFrame(B, tilt, lean = CT.benLeanRad) {
  const ax = new THREE.Vector3().crossVectors(B, new THREE.Vector3(0, 1, 0)).normalize(), up = new THREE.Vector3().crossVectors(ax, B);
  const pole = up.multiplyScalar(Math.cos(tilt)).addScaledVector(ax, Math.sin(tilt)).addScaledVector(B, -lean).normalize();
  const eq = new THREE.Vector3().crossVectors(pole, B).normalize(), eq2 = new THREE.Vector3().crossVectors(eq, pole);
  return { pole, eq, eq2 };
}

export class Space {
  constructor(sky) {
    this.sky = sky; const U = v => ({ value: v });
    this.u = Object.assign(sky.u, { tSwirl: U(null), tGal: U(null), uBenF: U(new THREE.Matrix3()), uGalF: U(new THREE.Matrix3()), uK: U(new THREE.Vector4()), uK2: U(new THREE.Vector4()), uKey: U(new THREE.Vector3(0, 1, 0)) });
    this.mats = {};
  }
  mat() {
    const lean = hub.level < 2;
    return this.mats[lean] ||= new THREE.ShaderMaterial({ uniforms: this.u, defines: lean ? { LEAN: 1 } : {}, side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth, fog: false, vertexShader: this.sky.legacy.vertexShader, fragmentShader: FRAG });
  }
  load(o) {
    const max = hub.level < 2 ? 1024 : 2048;
    return Promise.all([o.ben ? tex('craft/ben.webp', { srgb: false, clampV: true, max }) : null, tex('craft/swirl.webp', { srgb: false }), tex('craft/galaxy.webp', { srgb: false, clampV: true, max })]);
  }
  set(o, [ben, swirl, gal]) {
    const u = this.u, seed = o.seed ?? 0;
    u.tBen.value = ben; u.tSwirl.value = swirl; u.tGal.value = gal;
    const B = new THREE.Vector3(u.uBen.value.x, u.uBen.value.y, u.uBen.value.z);
    const F = benFrame(B, u.uBenP.value.y); this.frame = F;
    u.uBenF.value.copy(frame(F.eq, F.pole, F.eq2));
    // the Milky Way crosses the view ahead, differently for each place
    const a = seed * 9, gp = new THREE.Vector3(Math.cos(a) * 0.8, 0.75, Math.sin(a) * 0.5 + 0.2).normalize();
    const gx = new THREE.Vector3(0.3 - seed, 0.2, -1); gx.addScaledVector(gp, -gx.dot(gp)).normalize();
    u.uGalF.value.copy(frame(gx, gp, new THREE.Vector3().crossVectors(gx, gp)));
    // a raking key so that the decks show their form
    const s = u.uSunDir.value;
    u.uKey.value.copy(F.eq).multiplyScalar(s.dot(F.eq) < 0 ? -0.8 : 0.8).addScaledVector(F.pole, 0.45).addScaledVector(B, -0.45).normalize();
    u.uK.value.set(CT.starGain * (o.ben ? 0.6 : o.inside ? 0.8 : 1), CT.galaxyGain, CT.benGain * (o.inside ? 0.75 : 1), CT.benOblate);
    this.sync();
  }
  sync(px = 0) { this.u.uK2.value.set(CT.benSpinPerS, CT.benFlash * (hub.comfort.flash ?? 1), 0, px); }
}
