// The downtown skyline seen from every rescue set. Facades carry recessed windows, parallax
// interiors, sky reflections, cast shadows and aerial haze. Towers near the camera paths are lit
// by the renderer (nearMat); the distant skyline is one merged mesh with its own shading.
import { THREE, rng, canvasTex, cached, resident, bare, stage, envFrom } from './kit.js';
import { city, shore, nearFacade, BLOCK, PITCH, GX, GZ } from '../city.js';
import { cladding } from './cladding.js';
import { AIR, OFFICE as O } from '../layout.js';

export const SKY = { top: 0x6f9ea4, hor: 0xd8e2c4, sun: 0xfff2d6, sunDir: [0.45, 0.62, -0.64], haze: 0xa8c0b4 };

// style: [wall colour, glass colour, bay width, floor height, window fill x, window fill y, reflectivity, kind]
// kind 0 punched windows, 1 curtain wall, 2 ribbon, 3 fins, 4 paired masonry windows
const STYLES = {
  grid: [0x9a988c, 0x1c2c30, 3.0, 3.7, 0.6, 0.56, 0.5, 0],
  white: [0xc4c4b8, 0x1a2a2e, 2.6, 3.7, 0.56, 0.62, 0.55, 0],
  bands: [0xb4b6aa, 0x1a3034, 1.6, 3.7, 0.97, 0.52, 0.75, 2],
  stone: [0x9c9080, 0x1e3434, 3.4, 3.8, 0.62, 0.58, 0.4, 4],
  brick: [0x7c6458, 0x1c2c2c, 3.0, 3.6, 0.5, 0.6, 0.4, 0],
  dark: [0x2a3034, 0x16222a, 1.5, 3.8, 0.95, 0.8, 0.95, 1],
  bronze: [0x5a4a38, 0x3a2e22, 1.5, 3.8, 0.94, 0.78, 0.9, 1],
  teal: [0x6a8a88, 0x2a6a70, 1.8, 3.8, 0.96, 0.86, 1.1, 1],
  aqua: [0x7a9494, 0x2c7480, 2.2, 4.0, 0.97, 0.9, 1.2, 1],
  fins: [0xa8aca4, 0x0c1416, 3.0, 3.8, 0.86, 0.92, 0.45, 3],
  round: [0xc4c6bc, 0x203436, 2.4, 3.6, 0.86, 0.55, 0.6, 2],
  spire: [0xa8aaa0, 0x1e3036, 2.0, 3.8, 0.66, 0.7, 0.7, 0],
  dome: [0x9c9c90, 0x22343a, 2.5, 3.8, 0.6, 0.65, 0.6, 0],
  gov: [0x2c3236, 0x1c2e34, 1.6, 3.8, 0.66, 0.84, 0.9, 3],
  sand: [0xb0a894, 0x22302e, 3.0, 3.7, 0.56, 0.56, 0.45, 0],
  low: [0x8a8070, 0x20282a, 3.5, 3.6, 0.52, 0.52, 0.4, 4],
  solid: [0x808480, 0x000000, 4, 4, 0, 0, 0, 0],
};

// Cladding of each style: 0 precast concrete, 1 stone, 2 brick, 3 metal panel.
const CLAD = { stone: 1, low: 1, sand: 1, dome: 1, spire: 1, brick: 2, dark: 3, bronze: 3, teal: 3, aqua: 3, gov: 3 };

const NOISE = `
float h1(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*.1031); p3 += dot(p3, p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x), mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+17.1; a*=.5; } return s; }
float fbm3(vec2 p){ float a=.5, s=0.; for(int i=0;i<3;i++){ s+=a*vn(p); p=p*2.03+17.1; a*=.5; } return s*1.14; }`;

// uSunC: radiance of a white surface facing the sun. uAmbC: the same under open sky.
const SKYFN = `
uniform vec3 uTop, uHor, uSunC, uSun, uHaze, uAmbC, uGndC; uniform float uStreet, uFog, uExpo, uGlow;
uniform sampler2D uShade; uniform vec4 uShadeBox; uniform vec3 uOff;
vec3 skyCol(vec3 d){
  float y = max(d.y, 0.);
  vec3 c = mix(uHor, uTop, pow(y, 0.45));
  float s = max(dot(d, uSun), 0.);
  c += uSunC*uGlow*(pow(s, 6.)*0.25 + pow(s, 48.)*0.5 + pow(s, 400.)*1.);
  return mix(c, uHaze*0.75, (1.-smoothstep(-0.25, 0., d.y)));
}
vec3 skyRefl(vec3 d){
  vec3 c = skyCol(d);
  if (d.y > 0.02) { vec2 p = d.xz/(d.y+0.15)*1.6; float n = smoothstep(0.45, 0.75, fbm3(p)); c = mix(c, mix(uHor, uTop, .3)*1.1, n*0.7*smoothstep(0.02,0.2,d.y)); }
  return c;
}
vec3 fogCol(vec3 rd){
  float s = max(dot(rd, uSun), 0.);
  return mix(uHaze, uHor, smoothstep(-0.25, 0.05, rd.y)) + uSunC*uGlow*(pow(s, 6.)*0.25 + pow(s, 48.)*0.3);
}
vec3 fogged(vec3 c, vec3 wp){
  vec3 v = wp - cameraPosition; float d = length(v); vec3 rd = v/d;
  // haze pools in the canyons and thins with height
  float h0 = max(cameraPosition.y - uOff.y - uStreet, 0.), h1_ = max(wp.y - uOff.y - uStreet, 0.);
  float dens = 0.45 + 1.1*exp(-(h0+h1_)*0.5/110.);
  float f = 1. - exp(-max(d-60.,0.)*uFog*dens);
  f = max(f, smoothstep(1300., 2600., d));
  return mix(c, fogCol(rd), f);
}
// Sun visibility from the baked shadow heights. L is in city space.
float shade(vec3 L, vec3 N){
  vec2 uv = (L.xz + N.xz*uShadeBox.w - uShadeBox.xy)*uShadeBox.z;
  if (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) return 1.;
  float s = texture2D(uShade, uv).r;
  return smoothstep(s-1.5, s+1.5, L.y - uStreet + 1.5);
}
float canyon(vec3 L, vec3 N){
  vec2 uv = (L.xz + N.xz*uShadeBox.w*2. - uShadeBox.xy)*uShadeBox.z;
  if (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) return 0.8;
  float around = texture2D(uShade, uv).g;
  return mix(0.4, 1., smoothstep(around-90., around+10., L.y - uStreet));
}`;

// Keep far geometry inside the camera's clip range.
const PROJ = `vec4 proj(vec4 w){ vec4 p = projectionMatrix*viewMatrix*w; if (p.w > 0. && p.z > p.w*0.9995) p.z = p.w*(0.9995 + 0.0004*clamp((p.z/p.w-0.9995)*20.,0.,1.)); return p; }`;

const OUT = `
  gl_FragColor = vec4(max(col, 0.)*uExpo, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;

function facadeMat(U, detail) {
  return new THREE.ShaderMaterial({
    uniforms: U, defines: { Q: detail > 1 ? 2 : detail },
    vertexShader: `attribute vec4 fa; attribute vec4 fb; attribute vec3 wall; attribute vec3 gl; ${PROJ}
      varying vec3 vW; varying vec3 vN; varying vec2 vU; varying vec4 vA; varying vec4 vB; varying vec3 vWall; varying vec3 vGl;
      void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal); vU = uv; vA = fa; vB = fb; vWall = wall; vGl = gl; gl_Position = proj(w); }`,
    fragmentShader: `${NOISE}${SKYFN}
      uniform float uTime;
      varying vec3 vW; varying vec3 vN; varying vec2 vU; varying vec4 vA; varying vec4 vB; varying vec3 vWall; varying vec3 vGl;
      float box(vec2 f, vec2 e, vec2 aa){ vec2 w = 1.-smoothstep(e-aa, e+aa, abs(f-.5)); return w.x*w.y; }
      void main(){
        vec3 N = normalize(vN), V = normalize(cameraPosition - vW); vec3 L = vW - uOff;
        float dist = length(cameraPosition - vW);
        float ndl = max(dot(N, uSun), 0.);
        float vis = ndl > 0. ? shade(L, N) : 0.;
        float occ = canyon(L, N);
        float hgt = L.y - uStreet;
        vec3 amb = mix(uGndC, uAmbC, N.y*0.5+0.5) * occ;
        vec3 sun = uSunC*ndl*vis;
        vec3 col;
        if (N.y > 0.7 || vB.x <= 0.001) {
          vec2 q = N.y > 0.7 ? L.xz : vec2(L.x+L.z, L.y);
          float n = vn(q*0.2)*0.6 + vn(q*1.7)*0.4;
          vec3 base = vWall*(0.8+0.35*n);
          if (N.y > 0.7) {
            // roof membrane seams, patches and gravel
            vec2 g = abs(fract(q/5.)-.5); float seam = smoothstep(0.46, 0.5, max(g.x,g.y))*(1.-smoothstep(150.,500.,dist));
            float patch_ = h1(floor(q/10.)+3.);
            base = mix(vec3(0.16,0.16,0.15), base*0.55, 0.5)*(0.8+0.4*patch_)*(1.-0.25*seam);
            if (mod(vB.w, 10.) > 4.5) base = vWall*(0.85+0.3*n);
          }
          col = base*(amb+sun);
        } else {
          vec2 cell = vA.xy; vec2 q = vU/cell; vec2 id = floor(q); vec2 f = fract(q);
          vec2 fw = fwidth(q); float px = max(fw.x, fw.y); float far = smoothstep(0.2, 0.8, px);
          vec2 fill = vB.xy; float kind = mod(vB.w, 10.); float seed = vA.z;
          float isCurtain = step(0.5,kind)*step(kind,1.5), isRibbon = step(1.5,kind)*step(kind,2.5), isFin = step(2.5,kind)*step(kind,3.5), isPair = step(3.5,kind);
          vec2 e = fill*.5; vec2 aa = max(fw, vec2(0.002));
          vec2 ff = f; vec2 ee = e;
          if (isPair > .5) { ff.x = fract(f.x*2.); ee.x = e.x*0.95; }
          float win = box(ff, ee, aa*vec2(1.+isPair,1.));
          // solid crown, street storey and plant floors
          float floors = floor(vA.w/cell.y);
          float crown = step(floors-1., id.y)*step(0.35, fract(seed*7.3));
          float plant = step(14., floors)*step(abs(mod(id.y+floor(seed*9.), 16.)), 0.5)*step(2., id.y);
          float lobby = step(id.y, 0.5);
          float solid = max(crown, plant);
          win *= 1.-solid;
          float cover = fill.x*fill.y*(1.-solid);
          win = mix(win, cover, far);
          float rnd = h1(id + seed*91.7);

          vec3 T = normalize(cross(vec3(0,1,0), N));
          vec3 Ls = vec3(dot(uSun,T), uSun.y, max(dot(uSun,N),0.08));
          // recess: the reveal throws a shadow across the glass
          float depth = mix(0.45, 0.08, isCurtain) + isFin*0.6;
          vec2 so = Ls.xy/Ls.z*depth/cell*vec2(1.+isPair,1.);
          float inSun = mix(box(ff+so, ee, aa*2.+0.01), 0.7, far);

          // wall
          float grime = vn(vec2(vU.x*0.7, vU.y*0.06)+seed*10.);
          vec3 wall = vWall*(0.82+0.3*grime);
          wall *= 0.94+0.12*h1(vec2(floor(id.y/3.), seed));
          float near = 1.-far;
          // ledge under each floor and its shadow
          float ledge = (1.-isCurtain)*near;
          wall *= 1. - 0.3*ledge*(1.-smoothstep(0., 0.05+aa.y, abs(f.y-0.04)));
          wall *= 1. + 0.25*ledge*(1.-smoothstep(0., 0.03+aa.y, abs(f.y-0.1)));
          if (isFin > .5) wall *= mix(0.55, 1.25, smoothstep(-0.5, 0.5, (f.x-.5)*sign(Ls.x+1e-3)*2.));
          if (plant > .5) wall *= 0.55 + 0.3*mix(step(0.5, fract(f.y*8.)), 0.5, far);
          // streaks below sills
          wall *= 1. - 0.18*near*(1.-isCurtain)*step(f.y, 0.5-e.y)*step(abs(f.x-.5), e.x)*vn(vec2(vU.x*6., id.y));
          vec3 wallC = wall*(amb+sun);
          if (isCurtain > .5) wallC = wall*(amb+sun*0.6);

          // glass
          vec3 jit = (vec3(h1(id+3.1), h1(id+7.7), h1(id+1.3))-.5)*0.03*near;
          jit += (vec3(vn(vU*0.05+seed*20.), vn(vU*0.05+9.), 0.)-.5)*0.08*isCurtain;
          vec3 Rf = reflect(-V, normalize(N+jit));
          float fres = 0.1 + 0.9*pow(1.-max(dot(N,V),0.), 4.);
          #if Q > 0
          vec3 refl = skyRefl(Rf);
          #else
          vec3 refl = skyCol(Rf);
          #endif
          // neighbouring towers in the reflection
          float az = atan(Rf.z, Rf.x);
          float colI = floor(az*11. + seed*7.);
          float sky = -0.05 + 0.4*h1(vec2(colI, 3.))*h1(vec2(colI, 5.))*1.6;
          float rel = Rf.y + (hgt-110.)/500.;
          float blk = (1.-smoothstep(sky-0.01, sky+0.01, rel));
          float side = step(0.5, fract(az*11.+seed*7.));
          vec3 bc = mix(uAmbC*0.12, uSunC*0.16, side*h1(vec2(colI,8.)))*(0.75+0.35*step(0.5, fract(Rf.y*90.)));
          refl = mix(refl, bc, blk*0.9);
          refl += uSunC*pow(max(dot(Rf,uSun),0.), 250.)*8.*vis;
          vec3 tint = mix(vec3(1.), clamp(vGl*4.+0.2, 0., 1.3), 0.3+0.4*isCurtain);
          vec3 inside = vGl*0.35*(amb+0.1);
          #if Q > 0
          if (far < 0.99 && dist < 450.) {
            vec3 rd = vec3(dot(-V,T), -V.y, max(dot(V,N), 0.05));
            vec2 room = vec2(cell.x*max(1., floor(4.5/cell.x+0.5)), cell.y);
            vec2 rq = vU/room; vec2 rid = floor(rq); vec2 rf = fract(rq)*2.-1.;
            vec3 ro = vec3(rf, 1.); vec3 dd = vec3(rd.x/room.x*2., rd.y/room.y*2., -rd.z/3.);
            dd.xy += vec2(1e-4);
            vec3 tt = (sign(dd) - ro)/dd; float t = min(min(tt.x,tt.y),tt.z); vec3 hp = ro+dd*t;
            float rr = h1(rid+seed*31.);
            float lit = step(0.8, h1(vec2(floor(rid.x/2.), rid.y)+seed*13.));
            float dep = clamp(1.-hp.z, 0., 2.)*0.5;
            vec3 rc = mix(vec3(0.10,0.11,0.11)*(amb+sun*0.25), vec3(0.42,0.46,0.40)*(0.7+0.5*rr), lit);
            if (t == tt.y) rc *= dd.y > 0. ? (lit > .5 ? 1.2 + step(0.7, fract(hp.x*2.))*step(0.5,fract(hp.z*2.))*2.5 : 0.7) : 0.45;
            else if (t == tt.x) rc *= 0.75;
            else rc *= hp.y < -0.4 ? 0.5 : 0.9;
            rc *= mix(1., 0.5, dep);
            float bl = step(1.-h1(id+9.3)*0.8, f.y)*step(0.5, rnd);
            rc = mix(rc, vec3(0.4,0.4,0.37)*(amb+sun*inSun*0.5)*(0.85+0.15*step(0.5,fract(f.y*30.))), bl*0.8);
            inside = mix(rc*0.7 + vGl*0.25*(amb+0.2), inside + vec3(0.03)*(0.5+rnd), far);
          } else inside += vec3(0.03);
          #else
          inside += vec3(0.22,0.25,0.21)*step(0.82, rnd)*near + vec3(0.03)*far;
          #endif
          float k = clamp(fres*vB.z*1.25 + isCurtain*0.16*vB.z, 0., 1.);
          vec3 glassC = mix(inside, refl*tint, k);
          glassC *= mix(0.55, 1., occ);
          // curtain wall spandrel and mullions
          if (isCurtain > .5) {
            float sp = 1.-smoothstep(0.2-aa.y, 0.2+aa.y, f.y);
            glassC = mix(glassC, glassC*0.55 + wall*0.3*(amb+sun), sp*near);
            float mu = 1.-smoothstep(0.02, 0.04+aa.x, min(f.x,1.-f.x));
            glassC = mix(glassC, vWall*(amb+sun)*0.8, mu*near*0.7);
          } else {
            float mu = (1.-smoothstep(0.012, 0.02+aa.x, abs(ff.x-.5)))*(1.-isPair)*(1.-isRibbon);
            float tr = 1.-smoothstep(0.012, 0.02+aa.y, abs(f.y-0.62));
            float rb = isRibbon*(1.-smoothstep(0.02, 0.03+aa.x, min(f.x,1.-f.x)));
            glassC = mix(glassC, wall*0.4*(amb+sun*inSun), max(max(mu,tr*(1.-isRibbon)), rb)*near*0.8);
            glassC *= mix(0.7, 1.15, inSun*step(0.01,ndl)+ (1.-step(0.01,ndl))*0.6);
          }
          col = mix(wallC, glassC, win);
          // reveal edge
          float rim = (1.-smoothstep(0.,0.05,abs(abs(f.y-.5)-e.y)))*near*(1.-isCurtain)*(1.-solid);
          col *= 1. - 0.3*rim;
        }
        col = fogged(col, vW);
        ${OUT}
      }`,
  });
}

// ---------------------------------------------------------------- near facades
// Towers the camera passes close to are shaded by the renderer. The same window layout as the
// distant skyline, with real recesses, masonry joints, frames and traced reflections.
const VARY = 'varying vec2 vU; varying vec4 vA; varying vec4 vB; varying vec3 vWall; varying vec3 vGl;';

const ENV = /* glsl */`
uniform vec4 uSkin;   // x: share of traced surroundings over the probe, y: ambient gain, z: interior gain, w: glass reflectance gain
uniform vec4 uQuiet;  // sphere where lamps stand in for daylight indoors and must not spill outside
vec3 rsHaze(vec3 c){ return fogged(c, rsW); }
float rsHgt(vec2 p){ vec2 uv = (p - uShadeBox.xy)*uShadeBox.z; return textureLod(uShade, uv, 0.).b; }
// Sky and neighbouring towers mirrored in direction R from city-space point L.
vec3 rsAround(vec3 L, vec3 R, float rough, float seed){
  vec3 sky = mix(skyRefl(R), mix(uHaze*0.6, mix(uHor, uTop, 0.4), R.y*0.5+0.5), smoothstep(0.1, 0.6, rough));
  #if RS_Q > 1
  if (rough < 0.3) {
    float t = uShadeBox.w*1.5, prev = t; bool hit = false;
    for (int i = 0; i < 18; i++) {
      vec3 p = L + R*t;
      if (p.y - uStreet > 330. || p.y < uStreet) break;
      if (rsHgt(p.xz) > p.y - uStreet) { hit = true; break; }
      prev = t; t = t*1.22 + 3.;
    }
    if (hit) {
      for (int i = 0; i < 4; i++) { float m = (prev+t)*0.5; vec3 p = L+R*m; if (rsHgt(p.xz) > p.y-uStreet) t = m; else prev = m; }
      vec3 p = L + R*t; float e = uShadeBox.w;
      vec2 g = vec2(rsHgt(p.xz+vec2(e,0.))-rsHgt(p.xz-vec2(e,0.)), rsHgt(p.xz+vec2(0.,e))-rsHgt(p.xz-vec2(0.,e)));
      vec3 n = abs(g.x) > abs(g.y) ? vec3(-sign(g.x),0.,0.) : vec3(0.,0.,-sign(g.y));
      if (abs(g.x)+abs(g.y) < 0.5) n = vec3(0.,1.,0.);
      float id = h1(floor(p.xz/40.));
      float along = dot(p.xz, vec2(n.z, -n.x));
      vec2 w = fract(vec2(along/(2.+id*1.5), p.y/3.7));
      // Mirrored windows melt together with distance, or they sparkle.
      float soft = smoothstep(60., 220., t + rsDist);
      float win = mix(step(0.2, w.x)*step(0.3, w.y), 0.56, soft)*step(0.001, 1.-abs(n.y));
      float glassy = step(0.6, id);
      vec3 alb = mix(vec3(0.26,0.25,0.23), vec3(0.06,0.08,0.09), glassy)*(0.5+1.0*fract(id*7.));
      float vis = shade(p, n);
      vec3 c = alb*(rsAmbC*0.6 + rsSunC*max(dot(n,uSun),0.)*vis);
      vec3 gl = mix(uHaze, uTop, 0.3)*(0.08+0.1*fract(id*3.)) + vec3(0.06,0.065,0.06)*mix(step(0.88, h1(floor(vec2(along/3., p.y/3.7)))), 0.12, soft);
      c = mix(c, gl, max(win*0.8, glassy*0.7));
      return mix(c, fogCol(R), 1.-exp(-t*uFog));
    }
    if ((L+R*t).y < uStreet) return mix(rsAmbC*0.25, fogCol(R), 0.4);
    return sky;
  }
  #endif
  float az = atan(R.z, R.x), colI = floor(az*11. + seed*7.);
  float top = -0.05 + 0.64*h1(vec2(colI, 3.))*h1(vec2(colI, 5.));
  float rel = R.y + (L.y-uStreet-110.)/500., soft = 0.01 + rough*0.5;
  float blk = 1.-smoothstep(top-soft, top+soft, rel);
  float side = step(0.5, fract(az*11.+seed*7.));
  vec3 bc = mix(rsAmbC*0.15, rsSunC*0.16, side*h1(vec2(colI,8.)))*mix(0.75+0.35*step(0.5, fract(R.y*90.)), 0.92, smoothstep(0.05,0.3,rough));
  return mix(sky, bc, blk*0.9);
}
// Detail maps: x grain brightness, yz slope, then occlusion, roughness, streaks.
vec3 rsGrain(vec2 uv){
  #ifdef USE_MAP
  return texture2D(map, uv).rgb*1.66;
  #else
  return vec3(1.);
  #endif
}
vec2 rsSlope(vec2 uv){
  #ifdef USE_NORMALMAP
  return texture2D(normalMap, uv).xy*2.-1.;
  #else
  return vec2(0.);
  #endif
}
vec3 rsOrm(vec2 uv){
  #ifdef USE_ROUGHNESSMAP
  return texture2D(roughnessMap, uv).rgb;
  #else
  return vec3(1.,0.5,0.5);
  #endif
}`;

const SKIN = /* glsl */`
float rsBox(vec2 f, vec2 e, vec2 aa){ vec2 w = 1.-smoothstep(e-aa, e+aa, abs(f-.5)); return w.x*w.y; }
float rsLine(float d, float w, float aa){ return (1.-smoothstep(w-aa, w+aa, abs(d)))*min(1., w*2./max(aa*2.,1e-4)+0.15); }

// Masonry or cladding. Returns albedo; bends n (tangent space) and sets rough and ao.
vec3 rsWall(vec2 p, float surf, vec3 base, float px, inout vec3 n, out float rough, out float ao){
  vec2 uv = p/4.;
  vec3 g = rsGrain(uv), o = rsOrm(uv);
  float fine = 1.-smoothstep(0.02, 0.12, px);
  vec2 s = rsSlope(uv);
  ao = o.r; rough = 0.82 + (o.g-0.5)*0.3;
  vec3 c = base*g;
  float aa = max(px, 0.002);
  if (surf > 2.5) {            // coated metal panel
    vec2 sz = vec2(1.5, 3.0), q = p/sz, f = fract(q);
    vec2 d = (0.5-abs(f-0.5))*sz; float j = rsLine(min(d.x,d.y), 0.012, aa);
    float r = h1(floor(q)+7.);
    c = max(base, vec3(0.03))*(0.92+0.16*r)*(0.95+0.05*g.r)*(1.-0.6*j);
    rough = 0.5 + (o.g-0.5)*0.15 + (r-0.5)*0.06 + j*0.3;
    n.xy += s*0.08 + (vec2(r, fract(r*13.))-0.5)*0.02; ao = 1.;
    ao *= 1.-0.5*j;
    return c;
  }
  if (surf > 1.5) {            // brick
    vec2 sz = vec2(0.24, 0.085); vec2 q = p/sz; q.x += 0.5*mod(floor(q.y),2.); vec2 f = fract(q), id = floor(q);
    vec2 d = (0.5-abs(f-0.5))*sz; float k = 1.-smoothstep(0.01, 0.05, px);
    float j = rsLine(min(d.x,d.y), 0.006, aa)*k;
    float r = h1(id);
    c *= mix(1., 0.75+0.5*r, k);
    c = mix(c, vec3(0.3,0.29,0.26), j*0.8);
    n.xy += s*0.8 + sign(f-0.5)*(1.-smoothstep(0.,0.015,d))*0.5*k;
    ao *= 1.-0.4*j; rough = 0.88;
    return c;
  }
  // precast concrete (0) or ashlar (1)
  vec2 sz = surf > 0.5 ? vec2(1.2, 0.6) : vec2(3.0, 1.85);
  vec2 q = p/sz; if (surf > 0.5) q.x += 0.5*mod(floor(q.y),2.);
  vec2 f = fract(q), d = (0.5-abs(f-0.5))*sz; float r = h1(floor(q)+3.);
  float j = rsLine(min(d.x,d.y), 0.01, aa);
  c *= 0.93+0.14*r; c *= 1.-0.45*j;
  n.xy += s*(surf > 0.5 ? 0.7 : 0.5)*fine + sign(f-0.5)*(1.-smoothstep(0.,0.03+aa,d))*0.35*fine;
  ao *= 1.-0.4*j;
  return c;
}

// The room behind a pane. rd points into the building in tangent space (z > 0).
vec3 rsRoom(vec2 p, vec2 cell, vec3 rd, float seed, vec3 day, out float lit){
  vec2 room = vec2(cell.x*max(1., floor(4.5/cell.x+0.5)), cell.y);
  vec2 rq = p/room, rid = floor(rq), rf = fract(rq)*2.-1.;
  vec3 ro = vec3(rf, 1.), dd = vec3(rd.x/room.x*2., rd.y/room.y*2., -rd.z/3.2) + vec3(1e-4,1e-4,0.);
  vec3 tt = (sign(dd)-ro)/dd; float t = min(min(tt.x,tt.y),tt.z); vec3 hp = ro+dd*t;
  float rr = h1(rid+seed*31.);
  lit = step(0.8, h1(vec2(floor(rid.x/2.), rid.y)+seed*13.));
  float dep = clamp(1.-hp.z, 0., 2.)*0.5;
  vec3 wallc = mix(vec3(0.42,0.42,0.4), vec3(0.4,0.36,0.3), rr);
  vec3 light = mix(day*0.24, vec3(0.75,0.8,0.7)*(0.7+0.5*rr), lit);
  vec3 c = wallc*light;
  if (t == tt.y) {
    if (dd.y > 0.) { vec2 g = fract(hp.xz*vec2(2.,2.)); c = wallc*1.3*light*0.8 + lit*vec3(1.6,1.7,1.5)*step(0.3,g.x)*step(g.x,0.7)*step(0.35,g.y)*step(g.y,0.6); }
    else c = vec3(0.12,0.12,0.11)*light;
  } else {
    float u = t == tt.x ? hp.z : hp.x;
    // desks and partitions along the walls
    float desk = step(hp.y, -0.45 + 0.25*step(0.6, h1(vec2(floor(u*3.), rr*9.))));
    c *= mix(t == tt.x ? 0.8 : 0.95, 0.35, desk);
    if (t == tt.z) c *= 1.-0.4*step(abs(hp.x-(rr-0.5)), 0.18)*step(hp.y, 0.45);
  }
  return c*mix(1., 0.45, dep);
}

void rsSkin(){
  vec3 N = rsN, V = rsV, L = rsW - uOff;
  float vis = shade(L, N), occ = canyon(L, N);
  rsSun = vis; rsAmb = occ*uSkin.y;
  rsLamp = uQuiet.w > 0. ? smoothstep(uQuiet.w*0.6, uQuiet.w, length(rsW-uQuiet.xyz)) : 1.;
  float surf = floor(vB.w/10. + 0.01), kind = vB.w - surf*10.;
  bool up = N.y > 0.7;
  vec3 T = up || abs(N.y) > 0.99 ? vec3(1.,0.,0.) : normalize(cross(vec3(0,1,0), N));
  vec3 B = cross(N, T);
  mat3 toW = mat3(T, B, N);
  vec3 n = vec3(0.,0.,1.);
  float seed = vA.z;

  if (up || vB.x <= 0.001) {
    vec2 p = up ? vec2(L.x, -L.z) : vec2(dot(L, T), L.y);
    if (up) toW = mat3(vec3(1,0,0), vec3(0,0,-1), vec3(0,1,0));
    float px = length(fwidth(p));
    float rough, ao; vec3 c;
    if (up && kind < 4.5) {
      // roof membrane: lapped seams, patches, ponding stains
      vec3 g = rsGrain(p/3.), o = rsOrm(p/3.);
      float blot = vn(p*0.2)*0.6 + vn(p*1.7)*0.4;
      c = mix(vec3(0.16,0.16,0.15), vWall*0.55, 0.5)*(0.8+0.35*blot)*g;
      float patch_ = h1(floor(p/10.)+3.); c *= 0.8+0.4*patch_;
      vec2 d = abs(fract(p/vec2(1.,5.))-0.5); float seam = rsLine((0.5-d.x), 0.03, max(px,0.003));
      c *= 1.-0.3*seam;
      float pond = smoothstep(0.62, 0.7, vn(p*0.35+4.));
      c *= 1.-0.3*pond; rough = mix(0.85+(o.g-0.5)*0.2, 0.35, pond); ao = o.r;
      n.xy += rsSlope(p/3.)*0.8;
    } else {
      c = rsWall(p, surf, vWall, px, n, rough, ao);
      c *= 0.88+0.22*vn(p*0.25);
      if (!up && surf < 2.5) c *= 1.-0.2*smoothstep(0.55,0.9,rsOrm(p/vec2(9.,14.)).b);
    }
    rsAlb = c; rsRough = rough; rsAO = ao;
    rsNw = normalize(toW*n);
    if (rough < 0.6) { rsEnv = rsAround(L, reflect(-V, rsNw), rough, seed); rsEnvK = uSkin.x; }
    return;
  }

  vec2 cell = vA.xy, q = vU/cell, id = floor(q), f = fract(q);
  vec2 fw = fwidth(q); float pxc = max(fw.x, fw.y), far = smoothstep(0.15, 0.6, pxc), near = 1.-far;
  float fine = 1.-smoothstep(0.04, 0.18, pxc);   // detail finer than a window
  float px = max(pxc*cell.y, 0.002);
  vec2 fill = vB.xy, aa = max(fw, vec2(0.0015));
  float isC = step(0.5,kind)*step(kind,1.5), isR = step(1.5,kind)*step(kind,2.5), isF = step(2.5,kind)*step(kind,3.5), isP = step(3.5,kind);
  float floors = floor(vA.w/cell.y);
  float crown = step(floors-1., id.y)*step(0.35, fract(seed*7.3));
  float plant = step(14., floors)*step(abs(mod(id.y+floor(seed*9.), 16.)), 0.5)*step(2., id.y);
  float solid = max(crown, plant);
  float rnd = h1(id + seed*91.7);

  // opening, in metres inside its own sub-cell
  vec2 sub = vec2(cell.x*(1.-0.5*isP), cell.y);
  vec2 ff = vec2(isP > .5 ? fract(f.x*2.) : f.x, f.y);
  vec2 ee = vec2(fill.x*0.5*(1.-0.05*isP), fill.y*0.5);
  vec2 hs = ee*sub, pm = (ff-0.5)*sub;
  float win = rsBox(ff, ee, aa*vec2(1.+isP,1.))*(1.-solid);

  vec3 Vt = vec3(dot(V,T), dot(V,B), max(dot(V,N), 0.04));
  vec3 Lt = vec3(dot(uSun,T), dot(uSun,B), dot(uSun,N));
  float depth = mix(0.28, 0.06, isC) + isF*0.2 + (surf > 0.5 && surf < 2.5 ? 0.06 : 0.);

  // ---- wall
  float wr, wao;
  vec3 wc = rsWall(vU, surf, vWall, px, n, wr, wao);
  float wmetal = 0.;
  wc *= 0.9+0.2*vn(vec2(vU.x*0.7, vU.y*0.06)+seed*10.);
  wc *= 0.95+0.1*h1(vec2(floor(id.y/3.), seed));
  float wsun = 1.;
  if (isC < .5) {
    // rain runs off the sills
    float below = -pm.y - hs.y;
    float run = step(0., below)*(1.-smoothstep(0., 1.6, below))*(1.-smoothstep(hs.x*0.8, hs.x*1.05, abs(pm.x)));
    float st = rsOrm(vec2(vU.x/5., vU.y/12.)).b;
    if (surf < 2.5) wc *= 1.-0.3*run*smoothstep(0.35,0.8,st)*(1.-solid);
    // string course at each floor
    float yb = (f.y-0.06)*cell.y;
    float band = 1.-smoothstep(0.12-px, 0.12+px, abs(yb));
    wc *= 1.+0.12*band*near;
    n.y += (smoothstep(0.08,0.12,yb)*(1.-smoothstep(0.12,0.16,yb)) - smoothstep(0.08,0.12,-yb)*(1.-smoothstep(0.12,0.16,-yb)))*0.6*near;
    float under = (1.-smoothstep(0., 0.35, -yb-0.12))*step(yb, -0.12);
    wao *= 1.-0.4*under*near;
    // projecting sill
    vec2 sd = abs(pm - vec2(0., -hs.y-0.06)) - vec2(hs.x+0.08, 0.06);
    float sill = (1.-smoothstep(-px, px, max(sd.x, sd.y)))*(1.-solid)*(1.-isF);
    wc = mix(wc, wc*1.15, sill);
    n.y += sill*0.35*sign(pm.y+hs.y+0.06)*near;
    float sshade = (1.-smoothstep(0., 0.25, -pm.y-hs.y-0.12))*step(hs.y+0.12, -pm.y)*step(abs(pm.x), hs.x+0.08)*(1.-solid);
    wsun = 1.-0.7*sshade*near; wao *= 1.-0.3*sshade;
  }
  if (plant > .5) {
    // louvred plant floor
    float l = fract(vU.y/0.3), k = 1.-smoothstep(0.05,0.2,px);
    float inset = rsBox(f, vec2(0.46,0.38), aa);
    wc = mix(wc, mix(vec3(0.1), wc, 0.25)*mix(0.6, 0.35+0.6*l, k), inset);
    n = normalize(mix(n, vec3(0., 0.35*k, 1.), inset)); wr = mix(wr, 0.6, inset); wao *= mix(1., mix(0.6, 0.4+0.5*l, k), inset); wsun *= mix(1., 0.7, inset);
  }

  // ---- into the recess
  vec3 rd = vec3(-Vt.xy, Vt.z);
  vec2 dir = rd.xy/rd.z;
  vec2 wallD = (sign(dir)*hs - pm)/(dir + vec2(equal(dir, vec2(0.)))*1e-5);
  if (isR > .5) wallD.x = 1e3;
  float tHit = clamp(min(wallD.x, wallD.y), 0., depth);
  float reveal = (tHit < depth ? 1. : 0.)*fine;
  vec2 gp = pm + dir*depth;   // where the ray meets the glass
  // shadow the reveal throws
  vec2 ldir = Lt.xy/max(Lt.z, 0.05);
  vec2 sp = abs(gp + ldir*depth) - hs - vec2(isR*1e3, 0.);
  float inSun = 1.-smoothstep(-0.03-px, 0.03+px, max(sp.x, sp.y));
  inSun = mix(0.7, inSun, fine);

  vec3 gAlb = vec3(0.); float gR = 0.06; float gM = 0.; vec3 gN = vec3(0.,0.,1.); float gAO = 1., gSun = inSun; vec3 gE = vec3(0.);
  // glazing: clear double glazing reflects about a tenth; coated curtain walling a quarter or more
  vec3 hue = vGl/max(max(vGl.r, max(vGl.g, vGl.b)), 1e-3);
  float coat = mix(0.05 + 0.05*vB.z, 0.14 + 0.22*vB.z, isC)*uSkin.w;
  vec3 f0 = coat*mix(vec3(1.), hue, 0.25+0.45*isC)*mix(1., 0.9+0.2*h1(id+5.1), near);
  vec2 jit = (vec2(h1(id+3.1), h1(id+7.7))-0.5)*0.035*(0.4+0.6*fine);
  jit += (vec2(vn(vU*0.05+seed*20.), vn(vU*0.05+9.))-0.5)*0.07*isC;
  jit += gp/hs*0.012*(h1(id+2.2)-0.3)*fine;   // pillowing of sealed units
  gN = normalize(vec3(jit*near, 1.));
  vec3 go = rsOrm(vU/6.);
  gR = 0.055 + 0.06*smoothstep(0.55, 1., go.b)*fine + 0.03*(go.g-0.5) + 0.06*(1.-fine);

  vec2 gq = gp/hs*0.5+0.5; if (isR > .5) gq.x = fract(gq.x);   // 0..1 across the pane
  vec3 day = rsAmbC*occ + rsSunC*max(Lt.z,0.)*vis*0.3;
  float lit = 0.;
  vec3 inside = vGl*0.4*(day+0.1) + vec3(0.025);
  #if RS_Q > 0
  if (far < 0.99 && win > 0.01 && reveal < 1.) {
    vec3 rc = rsRoom(vU + dir*depth, cell, rd, seed, day, lit);
    // blinds
    float drop = h1(id+9.3)*0.8, has = step(0.6, rnd);
    float bl = has*step(1.-drop, gq.y);
    float slat = mix(0.75+0.25*step(0.5, fract(gp.y/0.06)), 0.88, smoothstep(0.01,0.04,px));
    vec3 bc = mix(vec3(0.42,0.42,0.39), vec3(0.26,0.25,0.22), fract(rnd*7.))*slat;
    vec3 trans = mix(vec3(0.7), hue*0.8+0.2, 0.3+0.4*isC)*(1.-0.5*isC);
    inside = mix(mix(rc, bc*(rsAmbC*occ*0.7 + lit*0.25), bl*0.9)*trans, inside, max(far, 0.5*(1.-fine)));
    gAlb = bc*trans*0.22*bl*near;
  }
  #else
  inside += vec3(0.2,0.23,0.2)*step(0.82, rnd)*near;
  #endif
  gE = inside*uSkin.z;
  gAO = mix(1., 0.75, (1.-isC)*smoothstep(0.3, 1., gq.y));

  // spandrel of curtain walls and the frames
  float frame = 0.;
  if (isC > .5) {
    float spand = 1.-smoothstep(0.2-aa.y, 0.2+aa.y, f.y);
    gE *= 1.-spand*near; gAlb = mix(gAlb, vWall*0.25, spand*near); f0 *= 1.-0.25*spand*near;
    vec2 e2 = hs-abs(pm);
    frame = max(1.-smoothstep(0.03, 0.03+px, min(e2.x,e2.y)), rsLine(pm.y+hs.y-(0.2-0.5+ee.y)*cell.y, 0.025, px));
  } else {
    vec2 e2 = hs-abs(gp);
    if (isR > .5) e2.x = (0.5-abs(fract(gp.x/cell.x+0.5)-0.5))*cell.x;
    frame = 1.-smoothstep(0.05, 0.05+px, min(e2.x,e2.y));
    frame = max(frame, rsLine(gp.x, 0.025, px)*(1.-isP));
    frame = max(frame, rsLine(gp.y-hs.y*0.3, 0.025, px)*(1.-isR));
  }
  frame *= fine;
  vec3 fc = isC > .5 ? max(vWall, vec3(0.3)) : mix(vec3(0.06,0.065,0.065), vec3(0.3), step(0.6, fract(seed*3.7)));
  gAlb = mix(gAlb, fc, frame); gR = mix(gR, 0.4, frame); gM = frame*(isC > .5 ? 1. : 0.); gE *= 1.-frame;
  f0 = mix(f0, vec3(0.04), frame); gN = normalize(mix(gN, vec3(0.,0.,1.), frame));

  if (reveal > 0.) {
    bool sideHit = wallD.x < wallD.y;
    vec3 rn = sideHit ? vec3(-sign(dir.x),0.,0.) : vec3(0.,-sign(dir.y),0.);
    vec2 rp = pm + dir*tHit;
    vec2 s2 = abs(rp + ldir*tHit) - hs - vec2(isR*1e3, 0.);
    float rsun = 1.-smoothstep(-0.03, 0.03, max(s2.x, s2.y));
    float k = tHit/depth;
    gAlb = mix(gAlb, wc*0.7, reveal); gR = mix(gR, wr, reveal); gM = mix(gM, wmetal, reveal); gE *= 1.-reveal;
    f0 = mix(f0, vec3(0.04), reveal); gN = normalize(mix(gN, rn, reveal)); gSun = mix(gSun, rsun*0.8, reveal); gAO = mix(gAO, 0.8-0.4*k, reveal);
  }

  float cover = fill.x*fill.y*(1.-solid);
  float w = mix(win, cover, far);
  rsAlb = mix(wc, gAlb, w); rsRough = mix(wr, mix(gR, 0.2, far), w); rsMetal = mix(wmetal, gM, w);
  rsF0 = mix(vec3(0.04), f0, w); rsEmit = gE*w;
  rsAO = mix(wao, gAO, w); rsSun = vis*mix(wsun, gSun, w);
  rsNw = normalize(toW*normalize(mix(normalize(n), gN, w)));
  if (w > 0.02 || wmetal > 0.) {
    // Mirror along the glass's own normal, so pixels on a window's edge agree with those inside it.
    vec3 R = reflect(-V, normalize(toW*gN));
    rsEnv = rsAround(L + N*0.5, R, mix(gR, 0.2, far), seed)*mix(0.5, 1., occ)*mix(0.8, 1.1, isC);
    rsEnvK = uSkin.x;
  }
}`;

function nearMat(U, detail, maps) {
  return cladding({
    key: 'rsCity', name: 'city_near', uniforms: U, maps, defines: { RS_Q: Math.min(detail, 3) },
    vpars: `attribute vec4 fa; attribute vec4 fb; attribute vec3 wall; attribute vec3 gl; ${VARY}`,
    vmain: 'vU = uv; vA = fa; vB = fb; vWall = wall; vGl = gl;',
    fpars: `${NOISE}${SKYFN}${VARY}${ENV}${SKIN}`,
  });
}

// Geometry accumulator.
class Acc {
  constructor() { this.p = []; this.n = []; this.u = []; this.a = []; this.b = []; this.w = []; this.g = []; this.i = []; this.ni = []; this.k = 0; this.cast = []; this.clad = 0; this.out = this.i; }
  // Send what follows to the near (renderer-lit) or the far mesh.
  near(on) { this.out = on ? this.ni : this.i; }
  style(name, seed, height, tint = 1) {
    const s = STYLES[name] || STYLES.grid; this.S = s;
    this.cw = new THREE.Color(s[0]).multiplyScalar(tint); this.cg = new THREE.Color(s[1]);
    this.fa = [s[2], s[3], seed, height]; this.fb = [s[4], s[5], s[6], s[7] + 10 * (name === 'solid' ? this.clad : CLAD[name] || 0)];
  }
  solid(color, k = 1) { this.style('solid', 0, 1e4); this.cw.set(color).multiplyScalar(k); }
  // Solid with a plain top (metal roofs, trim).
  trim(color, k = 1) { this.solid(color, k); this.fb = [0, 0, 0, 5 + 10 * this.clad]; }
  v(x, y, z, nx, ny, nz, u, w) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, w); this.a.push(...this.fa); this.b.push(...this.fb); this.w.push(this.cw.r, this.cw.g, this.cw.b); this.g.push(this.cg.r, this.cg.g, this.cg.b); return this.k++; }
  // Extrude a footprint given in either winding.
  prism(pts, y0, y1, o = {}) {
    const n = pts.length, s1 = o.taper ?? 1; let cx = 0, cz = 0; for (const p of pts) { cx += p[0] / n; cz += p[1] / n; }
    if (y1 - y0 > 8 && !o.nocast) { let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const p of pts) { a0 = Math.min(a0, p[0]); a1 = Math.max(a1, p[0]); b0 = Math.min(b0, p[1]); b1 = Math.max(b1, p[1]); } if (a1 - a0 > 5 && b1 - b0 > 5) this.cast.push([a0, b0, a1, b1, y1]); }
    let area = 0; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
    if (area > 0) pts = [...pts].reverse();
    const top = pts.map(p => [cx + (p[0] - cx) * s1, cz + (p[1] - cz) * s1]);
    let u = o.u0 || 0; const vb = o.v0 ?? y0;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n], c = top[(i + 1) % n], d = top[i];
      const ex = b[0] - a[0], ez = b[1] - a[1], l = Math.hypot(ex, ez); if (l < 1e-3) continue;
      let nx = -ez / l, nz = ex / l, ny = 0;
      if (s1 !== 1) { const e1 = new THREE.Vector3(ex, 0, ez), e2 = new THREE.Vector3(d[0] - a[0], y1 - y0, d[1] - a[1]); const nn = e1.cross(e2).normalize(); nx = nn.x; ny = nn.y; nz = nn.z; }
      // fit a whole number of bays to each face
      const bays = Math.max(1, Math.round(l / this.fa[0])), ul = o.smooth ? l : bays * this.fa[0];
      const na = o.smooth ? [a[0] - cx, a[1] - cz] : null, nb = o.smooth ? [b[0] - cx, b[1] - cz] : null;
      const N1 = na ? new THREE.Vector3(na[0], ny * 20, na[1]).normalize() : { x: nx, y: ny, z: nz }, N2 = nb ? new THREE.Vector3(nb[0], ny * 20, nb[1]).normalize() : N1;
      const i0 = this.v(a[0], y0, a[1], N1.x, N1.y, N1.z, u, y0 - vb); this.v(b[0], y0, b[1], N2.x, N2.y, N2.z, u + ul, y0 - vb);
      this.v(c[0], y1, c[1], N2.x, N2.y, N2.z, u + ul, y1 - vb); this.v(d[0], y1, d[1], N1.x, N1.y, N1.z, u, y1 - vb);
      this.out.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3); u += ul;
    }
    if (o.cap !== false && s1 > 0.01) { const c0 = this.v(cx, y1, cz, 0, 1, 0, 0, 0); for (const p of top) this.v(p[0], y1, p[1], 0, 1, 0, 0, 0); for (let i = 0; i < n; i++) this.out.push(c0, c0 + 1 + i, c0 + 1 + (i + 1) % n); }
    if (o.under) { const c0 = this.v(cx, y0, cz, 0, -1, 0, 0, 0); for (const p of pts) this.v(p[0], y0, p[1], 0, -1, 0, 0, 0); for (let i = 0; i < n; i++) this.out.push(c0, c0 + 1 + (i + 1) % n, c0 + 1 + i); }
  }
  box(x, y0, z, w, h, d, o) { this.prism(rect(x, z, w, d), y0, y0 + h, o); }
  geo(idx = this.i, from = null) {
    const g = new THREE.BufferGeometry(), F = (a, k) => new THREE.Float32BufferAttribute(a, k);
    if (from) for (const k in from.attributes) g.setAttribute(k, from.attributes[k]);
    else {
      g.setAttribute('position', F(this.p, 3)); g.setAttribute('normal', F(this.n, 3)); g.setAttribute('uv', F(this.u, 2));
      g.setAttribute('fa', F(this.a, 4)); g.setAttribute('fb', F(this.b, 4)); g.setAttribute('wall', F(this.w, 3)); g.setAttribute('gl', F(this.g, 3));
    }
    g.setIndex(idx); g.computeBoundingSphere(); return g;
  }
}
const rect = (x, z, w, d) => [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]];
const chamfer = (x, z, w, d, c) => [[x - w / 2 + c, z - d / 2], [x + w / 2 - c, z - d / 2], [x + w / 2, z - d / 2 + c], [x + w / 2, z + d / 2 - c], [x + w / 2 - c, z + d / 2], [x - w / 2 + c, z + d / 2], [x - w / 2, z + d / 2 - c], [x - w / 2, z - d / 2 + c]];
const ngon = (x, z, r, n, rz = r) => Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * 6.2832) * r, z + Math.sin(i / n * 6.2832) * rz]);
// Sloped cap over a rectangle: heights at the -X and +X edges.
Acc.prototype.wedge = function (x, z, w, d, y0, ya, yb) {
  const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
  const quad = (p, n) => { const i = this.k; for (const v of p) this.v(v[0], v[1], v[2], n[0], n[1], n[2], v[3] || 0, v[4] || 0); this.out.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  const l = Math.hypot(w, yb - ya), n = [-(yb - ya) / l, w / l, 0];
  quad([[x0, ya, z1, 0, 0], [x1, yb, z1, l, 0], [x1, yb, z0, l, d], [x0, ya, z0, 0, d]], n);
  quad([[x0, y0, z1, 0, 0], [x1, y0, z1, w, 0], [x1, yb, z1, w, yb - y0], [x0, ya, z1, 0, ya - y0]], [0, 0, 1]);
  quad([[x1, y0, z0, 0, 0], [x0, y0, z0, w, 0], [x0, ya, z0, w, ya - y0], [x1, yb, z0, 0, yb - y0]], [0, 0, -1]);
  quad([[x1, y0, z1, 0, 0], [x1, y0, z0, d, 0], [x1, yb, z0, d, yb - y0], [x1, yb, z1, 0, yb - y0]], [1, 0, 0]);
  quad([[x0, y0, z0, 0, 0], [x0, y0, z1, d, 0], [x0, ya, z1, d, ya - y0], [x0, ya, z0, 0, ya - y0]], [-1, 0, 0]);
};
// Sweep a profile [(out, up), ...] from bottom to top along a wall from a to b. Out is to the left of travel.
Acc.prototype.mould = function (a, b, y, prof) {
  const ex = b[0] - a[0], ez = b[1] - a[1], l = Math.hypot(ex, ez), ox = ez / l, oz = -ex / l;
  for (let i = 0; i < prof.length - 1; i++) {
    const [o0, h0] = prof[i], [o1, h1] = prof[i + 1], d = Math.hypot(o1 - o0, h1 - h0), no = (h1 - h0) / d, ny = -(o1 - o0) / d;
    const P = (p, o, h, u) => this.v(p[0] + ox * o, y + h, p[1] + oz * o, ox * no, ny, oz * no, u, h);
    const i0 = P(b, o0, h0, l); P(a, o0, h0, 0); P(a, o1, h1, 0); P(b, o1, h1, l);
    this.out.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
  }
};
const notched = (x, z, w, d, c) => { const a = w / 2, b = d / 2; return [[-a + c, -b], [a - c, -b], [a - c, -b + c], [a, -b + c], [a, b - c], [a - c, b - c], [a - c, b], [-a + c, b], [-a + c, b - c], [-a, b - c], [-a, -b + c], [-a + c, -b + c]].map(([u, v]) => [x + u, z + v]); };
const GLASSY = new Set(['dark', 'bronze', 'teal', 'aqua']);

// lod: 0 far, 1 mid, 2 near
function building(A, b, lod, r) {
  const y0 = AIR.street, h = b.top - y0, { x, z, w, d, top, style } = b, tint = 0.85 + r() * 0.3;
  const S = STYLES[style], wallC = S[0], glassy = GLASSY.has(style), fh = S[3];
  A.clad = CLAD[style] || 0;
  const st = (hh = h, s = style) => A.style(s, b.seed, hh, tint);
  const near = lod > 1, mid = lod > 0;
  const shape = r(), pick = r();
  st();
  const mast = (px, y, pz, len) => { A.trim(0x55595a); A.box(px, y, pz, 0.9, len * 0.6, 0.9, { nocast: true }); A.box(px, y + len * 0.6, pz, 0.4, len * 0.4, 0.4, { nocast: true }); };
  const plant = (px, pz, pw, pd, y, walls = true) => {
    if (!mid) { if (h > 100) { A.solid(0x70746e, 0.8); A.box(px, y, pz, pw * 0.4, 5, pd * 0.4); } return; }
    A.solid(0x7a7c76, 0.7 + r() * 0.4);
    const ox = (r() - 0.5) * pw * 0.25, oz = (r() - 0.5) * pd * 0.25;
    A.box(px + ox, y, pz + oz, pw * 0.36, 3.5 + r() * 3, pd * 0.32);
    const n = near ? 7 : 2;
    for (let i = 0; i < n; i++) { A.solid(r() < 0.5 ? 0x8a8e88 : 0x5c605c, 0.8 + r() * 0.4); A.box(px + (r() - 0.5) * pw * 0.75, y, pz + (r() - 0.5) * pd * 0.75, 1.5 + r() * 4, 1 + r() * 2, 1.5 + r() * 3); }
    if (near) {
      A.solid(0x9a9e98); A.box(px + ox, y + 0.6, pz + oz + pd * 0.25, 1.4, 1.2, pd * 0.3);
      if (h < 90 && r() < 0.4) { // water tank on legs
        const tx = px - pw * 0.28, tz = pz + pd * 0.25; A.trim(0x3a3632); for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) A.box(tx + i * 1.6, y, tz + j * 1.6, 0.3, 3, 0.3);
        A.trim(0x6a5444); A.prism(ngon(tx, tz, 2.6, 10), y + 3, y + 7.5, { smooth: true }); A.trim(0x4a4038); A.prism(ngon(tx, tz, 2.8, 10), y + 7.5, y + 9.5, { taper: 0.05 });
      } else if (r() < 0.5) { A.trim(0x8c908a); for (let i = 0; i < 2; i++) A.prism(ngon(px + pw * 0.3, pz - pd * 0.25 + i * 5, 2, 10), y, y + 4, { smooth: true }); }
    }
    if (walls) { A.solid(wallC, tint * 0.9); for (const s of [-1, 1]) { A.box(px, y, pz + s * (pd / 2 - 0.2), pw, 1.2, 0.4); A.box(px + s * (pw / 2 - 0.2), y, pz, 0.4, 1.2, pd); } }
  };
  // Horizontal ledges every few floors.
  const ledges = (fp, ya, yb, every, grow = 0.5) => {
    if (!near) return; A.trim(wallC, tint * 1.1);
    let cx = 0, cz = 0; for (const p of fp) { cx += p[0] / fp.length; cz += p[1] / fp.length; }
    const g = fp.map(p => { const dx = p[0] - cx, dz = p[1] - cz, l = Math.hypot(dx, dz); return [p[0] + dx / l * grow * 1.3, p[1] + dz / l * grow * 1.3]; });
    for (let y = ya + every; y < yb - 2; y += every) A.prism(g, y - 0.3, y + 0.3, { nocast: true, cap: false, under: A.out === A.ni });
  };
  // Vertical piers on the four faces of a rectangle.
  const piers = (px, pz, pw, pd, ya, yb, gap, t = 0.7, out = 0.7, c = wallC) => {
    if (!near) return; A.trim(c, tint * 1.05);
    const nx = Math.max(1, Math.round(pw / gap)), nz = Math.max(1, Math.round(pd / gap));
    for (let i = 0; i <= nx; i++) for (const s of [-1, 1]) A.box(px - pw / 2 + i * pw / nx, ya, pz + s * pd / 2, t, yb - ya, out * 2, { nocast: true, cap: false });
    for (let i = 1; i < nz; i++) for (const s of [-1, 1]) A.box(px + s * pw / 2, ya, pz - pd / 2 + i * pd / nz, out * 2, yb - ya, t, { nocast: true, cap: false });
  };
  const podium = () => {
    if (!mid || h < 70) return;
    const ph = 8 + Math.floor(pick * 3) * 4; A.style(glassy ? 'grid' : 'stone', b.seed * 0.7, ph + 4, tint * 0.85);
    A.box(x, y0, z, w + 8, ph, d + 8); A.trim(wallC, tint); A.box(x, y0 + ph, z, w + 8.8, 0.8, d + 8.8);
  };

  if (style === 'round') {
    const n = near ? 32 : mid ? 18 : 10;
    A.prism(ngon(x, z, w / 2, n), y0, top, { smooth: true });
    A.trim(0xc0c4bc); A.prism(ngon(x, z, w / 2 * 0.72, n), top, top + 6, { smooth: true }); A.prism(ngon(x, z, w / 2 * 0.5, n), top + 6, top + 13, { taper: 0.3, smooth: true });
    mast(x, top + 12, z, 22);
    if (mid) { A.trim(0xc8ccc4); for (let y = y0 + fh * 4; y < top; y += fh * (near ? 2 : 6)) A.prism(ngon(x, z, w / 2 + 0.6, n), y, y + 0.5, { smooth: true, nocast: true }); }
    return;
  }
  if (style === 'spire' || style === 'dome') {
    A.prism(chamfer(x, z, w, d, 6), y0, top);
    st(20); A.prism(chamfer(x, z, w * 0.75, d * 0.75, 5), top, top + 16);
    A.trim(style === 'dome' ? 0x4a6a60 : 0x8a908c);
    if (style === 'dome') { const rr = w * 0.36, y = top + 16; for (let i = 1; i <= 6; i++) { const a0 = (i - 1) / 6 * 1.5, a1 = i / 6 * 1.5; A.prism(ngon(x, z, rr * Math.cos(a0), 20), y + rr * Math.sin(a0) * 0.8, y + rr * Math.sin(a1) * 0.8, { taper: Math.cos(a1) / Math.cos(a0), smooth: true }); } A.prism(ngon(x, z, 1.5, 8), y + rr * 0.75, y + rr * 0.75 + 16, { taper: 0.1 }); }
    else { A.prism(chamfer(x, z, w * 0.7, d * 0.7, 5), top + 16, top + 54, { taper: 0.05 }); mast(x, top + 50, z, 26); }
    return;
  }
  let form = b.form;
  if (!form) {
    if (h < 60) form = shape < 0.5 ? 'slab' : shape < 0.75 ? 'ell' : 'step';
    else if (style === 'fins') form = 'slab';
    else if (style === 'stone' || style === 'brick') form = shape < 0.7 ? 'deco' : 'core';
    else if (glassy) form = ['wedge', 'octagon', 'step', 'slab', 'ell', 'core'][Math.floor(shape * 6)];
    else form = ['step', 'core', 'slab', 'ell', 'deco', 'octagon'][Math.floor(shape * 6)];
  }
  podium(); st();
  const fl = v => Math.round(v / fh) * fh;
  switch (form) {
    case 'deco': {
      const t1 = y0 + fl(h * 0.62), t2 = y0 + fl(h * 0.84);
      st(t1 - y0); A.box(x, y0, z, w, t1 - y0, d); piers(x, z, w, d, y0 + 8, t1 - 1, S[2] * 2, 0.9, 0.4);
      A.trim(wallC, tint * 1.15); A.box(x, t1 - 1.6, z, w + 1.8, 1.8, d + 1.8);
      st(t2 - t1); A.box(x, t1, z, w * 0.76, t2 - t1, d * 0.76); piers(x, z, w * 0.76, d * 0.76, t1, t2 - 1, S[2] * 2, 0.8, 0.4);
      A.trim(wallC, tint * 1.15); A.box(x, t2 - 1.2, z, w * 0.76 + 1.4, 1.4, d * 0.76 + 1.4);
      st(top - t2); A.prism(notched(x, z, w * 0.52, d * 0.52, 3), t2, top);
      A.trim(wallC, tint * 1.1); A.prism(chamfer(x, z, w * 0.4, d * 0.4, 3), top, top + 6); A.prism(chamfer(x, z, w * 0.26, d * 0.26, 2), top + 6, top + 12);
      if (h > 100) { A.trim(0x6a7a70); A.prism(ngon(x, z, w * 0.1, 8), top + 12, top + 30, { taper: 0.05 }); }
      return;
    }
    case 'step': {
      const t1 = y0 + fl(h * (0.55 + pick * 0.25)), s = pick < 0.5 ? 1 : -1, w2 = w * 0.68, d2 = d * 0.8;
      A.box(x, y0, z, w, t1 - y0, d); ledges(rect(x, z, w, d), y0, t1, fh * (style === 'bands' ? 2 : 6), style === 'bands' ? 0.35 : 0.5);
      st(h); const x2 = x + s * (w - w2) / 2; A.box(x2, t1, z, w2, top - t1, d2, { v0: y0 });
      ledges(rect(x2, z, w2, d2), t1, top, fh * (style === 'bands' ? 2 : 6), 0.35);
      plant(x - s * w2 / 2, z, (w - w2) * 0.9, d * 0.8, t1, false); plant(x2, z, w2, d2, top);
      return;
    }
    case 'wedge': {
      const rise = Math.min(34, w * 0.8), t1 = top - rise * 0.5;
      A.box(x, y0, z, w, t1 - y0, d, { cap: false });
      A.style(style, b.seed, 1e4, tint); if (pick < 0.5) A.wedge(x, z, w, d, t1, t1 + 0.5, t1 + rise); else A.wedge(x, z, w, d, t1, t1 + rise, t1 + 0.5);
      A.cast.push([x - w / 2, z - d / 2, x + w / 2, z + d / 2, t1 + rise * 0.5]);
      if (mid) { A.trim(0x8a9290); A.box(x, t1 - 0.5, z, w + 0.6, 1, d + 0.6); }
      if (h > 120) mast(x + (pick < 0.5 ? 1 : -1) * (w / 2 - 2), t1 + rise - 4, z, 24);
      return;
    }
    case 'octagon': {
      const c = Math.min(w, d) * 0.24, fp = chamfer(x, z, w, d, c);
      A.prism(fp, y0, top); ledges(fp, y0, top, fh * 8, 0.5);
      A.trim(glassy ? S[1] : wallC, glassy ? 1.5 : tint); A.prism(fp, top, top + 3);
      st(14); A.prism(chamfer(x, z, w * 0.78, d * 0.78, c * 0.8), top + 3, top + 13);
      A.trim(glassy ? S[1] : 0x6a706c, glassy ? 1.6 : 1); A.prism(chamfer(x, z, w * 0.78, d * 0.78, c * 0.8), top + 13, top + 24, { taper: 0.45 });
      mast(x, top + 22, z, 18);
      return;
    }
    case 'core': {
      // slab with an expressed service core running past the roof
      A.box(x, y0, z, w, h, d); ledges(rect(x, z, w, d), y0, top, fh * 10, 0.6);
      if (!glassy) piers(x, z, w, d, y0 + 12, top, S[2] * 3, 1.0, 0.5);
      A.trim(glassy ? 0x9a9c96 : wallC, tint * 0.95);
      const s = pick < 0.5 ? 1 : -1;
      A.box(x + s * w * 0.15, y0, z, w * 0.22, h + 10, d + 5); A.box(x - s * w * 0.2, top, z, w * 0.3, 6, d * 0.6);
      if (mid) { A.trim(0x3a3e40); A.box(x + s * w * 0.15, y0 + 10, z, 2, h - 12, d + 5.3, { nocast: true }); }
      mast(x + s * w * 0.15, top + 10, z, 16);
      return;
    }
    case 'ell': {
      const t2 = y0 + fl(h * (0.6 + pick * 0.3));
      A.box(x, y0, z - d * 0.22, w, h, d * 0.56); st(t2 - y0); A.box(x - w * 0.22, y0, z + d * 0.28, w * 0.56, t2 - y0, d * 0.44);
      plant(x, z - d * 0.22, w, d * 0.56, top); plant(x - w * 0.22, z + d * 0.28, w * 0.56, d * 0.44, t2, false);
      return;
    }
    default: {
      const fp = glassy && shape < 0.4 && !b.form ? notched(x, z, w, d, 4) : rect(x, z, w, d);
      A.prism(fp, y0, top);
      if (style === 'fins') { piers(x, z, w, d, y0, top + 2, 3, 0.4, 0.6, 0x8c908a); ledges(fp, y0, top, fh * 10, 0.7); }
      else if (style === 'bands') ledges(fp, y0, top, fh * 2, 0.4);
      else if (!glassy && h > 40) { piers(x, z, w, d, y0 + 6, top - 1, S[2] * 2, 0.8, 0.35); if (mid) { A.trim(wallC, tint * 1.15); A.box(x, top - 1.4, z, w + 1.4, 1.6, d + 1.4); } }
      else ledges(fp, y0, top, fh * 12, 0.5);
      if (glassy && h > 100) { A.trim(S[1], 1.4); A.prism(rect(x, z, w * 0.7, d * 0.7), top, top + 8); }
      else plant(x, z, w, d, top, fp.length === 4);
      if (h > 150 && pick < 0.5) mast(x + w * 0.2, top, z, 20 + r() * 15);
    }
  }
}

// The government tower around the office.
export const TOWER = { x0: -22, x1: 22, z0: -6.2, z1: 34, top: AIR.tower.top };
function govTower(A, hole) {
  const { x0, x1, z0, z1, top } = TOWER, y0 = AIR.street, cx = 0, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
  A.clad = 3;
  A.style('gov', 0.37, top - y0);
  if (hole) {
    const hx0 = O.x0 - 0.3, hx1 = O.corr.x1 + 0.3, hy0 = -0.4, hy1 = O.cove + 0.3, hz = O.corr.z1 + 0.4;
    const seg = (ax, bx, az, bz, ya, yb) => A.box((ax + bx) / 2, ya, (az + bz) / 2, bx - ax, yb - ya, bz - az, { v0: y0 });
    seg(x0, x1, z0, z1, y0, hy0); seg(x0, x1, z0, z1, hy1, top); seg(x0, hx0, z0, z1, hy0, hy1); seg(hx1, x1, z0, z1, hy0, hy1); seg(hx0, hx1, hz, z1, hy0, hy1);
    // spandrels above and below the bay
    const b = O.bay, fp = [[-b.x - 0.1, z0 + 0.3], [-b.fx - 0.05, b.z - 0.12], [b.fx + 0.05, b.z - 0.12], [b.x + 0.1, z0 + 0.3]];
    A.solid(0x262b2e); A.prism(fp, -1.2, -0.02); A.prism(fp, b.top + 0.05, b.top + 1.0);
    seg(hx0, -b.x, z0, z0 + 0.2, hy0, hy1); seg(b.x, O.corr.x0, z0, z0 + 0.2, hy0, hy1); seg(O.corr.x1, hx1, z0, z0 + 0.2, hy0, hy1);
    seg(-b.x, b.x, z0, z0 + 0.2, b.top + 0.2, hy1); seg(O.corr.x0, O.corr.x1, z0, z0 + 0.2, O.corr.h, hy1); seg(hx0, hx1, z0, z0 + 0.2, hy0, 0);
  } else A.box(cx, y0, cz, w, top - y0, d);
  // vertical ribs and stepped shoulders
  const fine = A.out === A.ni; A.solid(fine ? 0x383d40 : 0x444a4e);
  const rib = (x, y, z, w, h, d) => (fine ? A.prism(chamfer(x, z, w, d, 0.08), y, y + h, { under: y > y0 }) : A.box(x, y, z, w, h, d));
  for (let x = x0; x <= x1 + 0.01; x += 1.6 * 1.0) {
    const inHole = hole && x > O.x0 - 0.6 && x < O.corr.x1 + 0.6;
    if (inHole) { rib(x, y0, z0 - 0.25, 0.5, -1.3 - y0, 0.6); rib(x, O.cove + 0.4, z0 - 0.25, 0.5, top - O.cove - 0.4, 0.6); }
    else rib(x, y0, z0 - 0.25, 0.5, top - y0, 0.6);
    A.box(x, y0, z1 + 0.25, 0.5, top - y0, 0.6);
  }
  for (let z = z0; z <= z1; z += 1.6) for (const s of [-1, 1]) rib(s * (x1 + 0.25), y0, z, 0.6, top - y0, 0.5);
  A.style('gov', 0.61, 120);
  for (const s of [-1, 1]) { A.box(s * (x1 + 5), y0, cz + 4, 10, 118, d - 12); A.box(s * (x1 + 3), y0, cz + 6, 6, 140, d - 22); }
  A.box(0, y0, z1 + 6, w - 8, 100, 12);
  A.solid(0x4a4e52); A.box(0, y0, cz, w + 24, 14, d + 20);
}

function groundMat(U, detail) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uGrid: { value: new THREE.Vector4(GX, GZ, PITCH, BLOCK) } }, defines: { Q: detail },
    vertexShader: `${PROJ} varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=proj(w); }`,
    fragmentShader: `${NOISE}${SKYFN} uniform vec4 uGrid; uniform float uTime; varying vec3 vW;
      float shore(float x){ float q=(x+330.)/170.; return -760.+330.*exp(-q*q)+40.*sin(x/130.); }
      void main(){
        vec3 L = vW-uOff; vec2 p = L.xz; vec3 V = normalize(cameraPosition-vW); float dist=length(cameraPosition-vW);
        float sh = shore(p.x); vec3 col;
        float vis = shade(L, vec3(0.)); float occ = canyon(L, vec3(0.));
        vec3 light = uAmbC*occ + uSunC*max(uSun.y,0.)*vis;
        float aa = smoothstep(250., 900., dist);
        bool farS = p.y < sh - 650. - 150.*sin(p.x/300.);
        if (p.y < sh && !farS) {
          vec2 q = p*0.08; float n = vn(q+uTime*0.3)+vn(q*3.1-uTime*0.4)*0.5;
          vec3 N = normalize(vec3((n-.75)*0.1, 1., (vn(q*1.7+5.)-.5)*0.1));
          vec3 R = reflect(-V,N); float fr = 0.06+0.94*pow(1.-max(dot(N,V),0.),5.);
          col = mix(vec3(0.02,0.06,0.065)*(0.5+vis), skyCol(R)*0.85, fr) + uSunC*pow(max(dot(R,uSun),0.),160.)*4.*vis;
          col += vec3(0.3)*(1.-smoothstep(0.,4.,sh-p.y))*0.3;
        } else if (farS || length(p-vec2(0.,-150.))>1150.) {
          // outer suburbs: a looser, rotated grid of roofs, roads and trees
          vec2 r = mat2(0.94,0.34,-0.34,0.94)*p;
          float n = fbm3(p*0.004); vec2 c = floor(r/vec2(90.,60.)); vec2 f = fract(r/vec2(90.,60.));
          float road = step(f.x,0.12)+step(f.y,0.15);
          vec2 lot = floor(r/vec2(14.,20.)); float lh = h1(lot);
          vec3 roofs = mix(vec3(0.20,0.13,0.10), vec3(0.24,0.24,0.22), step(0.5,lh))*(0.7+0.6*h1(lot+7.));
          roofs = mix(roofs, vec3(0.05,0.08,0.04), step(0.7, h1(lot+3.))*0.8 + smoothstep(0.55,0.7,n));
          roofs = mix(roofs, vec3(0.16,0.15,0.13), aa*0.7);
          col = mix(roofs, vec3(0.07), min(road,1.)*(1.-aa*0.6))*(0.8+0.4*h1(c))*light;
        } else {
          vec2 g = mod(p-uGrid.xy, uGrid.z); vec2 inb = step(g, vec2(uGrid.w));
          float block = inb.x*inb.y;
          vec3 road = vec3(0.07,0.072,0.075)*(0.8+0.4*vn(p*0.5));
          vec2 tile = floor(p/2.); vec3 walk = vec3(0.2,0.2,0.19)*(0.85+0.25*mix(h1(tile),0.5,aa));
          vec2 bid = floor((p-uGrid.xy)/uGrid.z);
          float park = step(0.9, h1(bid+1.7));
          walk = mix(walk, vec3(0.06,0.1,0.04)*(0.7+0.6*vn(p*0.4)), park*step(4.,g.x)*step(4.,g.y)*step(g.x,uGrid.w-4.)*step(g.y,uGrid.w-4.));
          float sw = uGrid.z-uGrid.w, mid = uGrid.w + sw*0.5;
          float kerb = (1.-block)*max(inb.y*(1.-step(3.,min(g.x-uGrid.w,uGrid.z-g.x))), inb.x*(1.-step(3.,min(g.y-uGrid.w,uGrid.z-g.y))));
          float lane = (1.-block)*max(step(abs(g.x-mid),0.2)*inb.y, step(abs(g.y-mid),0.2)*inb.x);
          lane = max(lane, (1.-block)*max(step(abs(abs(g.x-mid)-4.),0.12)*step(0.5,fract(p.y/9.))*inb.y, step(abs(abs(g.y-mid)-4.),0.12)*step(0.5,fract(p.x/9.))*inb.x));
          float zebra = (1.-block)*max(step(abs(g.y-uGrid.w-1.8),1.6)*inb.x, step(abs(g.x-uGrid.w-1.8),1.6)*inb.y)*step(0.5,fract((p.x+p.y)/1.4))*(1.-kerb);
          col = mix(road, walk, max(block,kerb)); col = mix(col, vec3(0.5,0.48,0.4), max(lane,zebra)*0.6*(1.-aa));
          // traffic
          float dirn = sign(g.x-mid); float laneI = floor((g.x-uGrid.w-3.)/4.);
          float t = (p.y*dirn + uTime*(8.+h1(vec2(laneI,bid.x))*6.))/14.;
          float car = step(0.55,h1(vec2(floor(t),laneI+bid.x*7.)))*step(fract(t),0.32)*step(abs(fract((g.x-uGrid.w-3.)/4.)-.5),0.24)*inb.y*(1.-inb.x)*(1.-kerb);
          float dir2 = sign(g.y-mid); float lane2 = floor((g.y-uGrid.w-3.)/4.);
          float t2 = (p.x*dir2 + uTime*(8.+h1(vec2(lane2,bid.y))*6.))/14.;
          float car2 = step(0.55,h1(vec2(floor(t2),lane2+bid.y*7.)))*step(fract(t2),0.32)*step(abs(fract((g.y-uGrid.w-3.)/4.)-.5),0.24)*inb.x*(1.-inb.y)*(1.-kerb);
          float ch = h1(vec2(floor(car>0.?t:t2),3.));
          vec3 cc = ch<0.3?vec3(0.5):ch<0.6?vec3(0.05):ch<0.75?vec3(0.5,0.35,0.05):ch<0.88?vec3(0.3,0.05,0.04):vec3(0.2,0.25,0.3);
          col = mix(col, cc, max(car,car2)*(1.-aa));
          col = mix(col, vec3(0.14,0.14,0.135), aa*0.6);
          col *= light;
        }
        col = fogged(col, vW);
        ${OUT}
      }`,
  });
}

// Sky with layered cloud and far hills, matched to the skyline's haze.
export function skyDome(U, detail = 1) {
  const m = new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false, fog: false, defines: { Q: detail },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position = p.xyww; }',
    fragmentShader: `${NOISE}${SKYFN} uniform float uTime, uCloud; varying vec3 vD;
      #if Q > 0
      #define F fbm
      #else
      #define F fbm3
      #endif
      float cl(vec2 p){ return F(p + vec2(uTime*0.004, uTime*0.0015)); }
      void main(){ vec3 d = normalize(vD); vec3 col = skyCol(d);
        float s = max(dot(d,uSun),0.);
        col += uSunC*smoothstep(0.99975,0.9999,s)*12.*step(0.01,uGlow);
        if (d.y > 0.) {
          vec2 uv = d.xz/(d.y+0.1)*1.1;
          // high cirrus
          float ci = fbm3(vec2(uv.x*0.6+uv.y*0.3, uv.y*3.)*1.5+4.);
          col = mix(col, uHor*1.05, smoothstep(0.5,0.85,ci)*0.35*smoothstep(0.05,0.4,d.y));
          float c = cl(uv*1.3);
          float cov = smoothstep(0.62-uCloud*0.3, 0.85-uCloud*0.3, c);
          if (cov > 0.) {
            float c2 = fbm3(uv*1.3 + normalize(uSun.xz+1e-4)*0.12 + vec2(uTime*0.004, uTime*0.0015));
            float lit = clamp(0.6+(c-c2)*5., 0., 1.);
            float thick = smoothstep(0.5, 0.85, c);
            vec3 cc = mix(mix(uTop,uHor,.4)*0.55, uHor*1.15 + uSunC*0.12, lit*(1.-thick*0.5));
            cc += uSunC*pow(s,6.)*(1.-thick)*0.8*uGlow;
            col = mix(col, cc, cov*smoothstep(0.0,0.12,d.y)*0.92);
          }
        }
        // far hills on the horizon
        vec2 az = normalize(d.xz+1e-5);
        float hill = 0.002 + 0.03*pow(fbm3(az*3.5+7.),2.);
        float hill2 = 0.001 + 0.012*fbm3(az*8.+1.);
        vec3 fc = fogCol(d);
        col = mix(col, mix(fc, uTop*0.6, 0.22), (1.-smoothstep(hill-0.0015, hill+0.0015, d.y)));
        col = mix(col, mix(fc, uTop*0.5, 0.32), (1.-smoothstep(hill2-0.0015, hill2+0.0015, d.y)));
        col = mix(col, fc, (1.-smoothstep(-0.03, 0.0, d.y)));
        ${OUT}
      }`,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), m); s.frustumCulled = false; s.renderOrder = 1e5; s.userData.noAO = true; s.userData.sky = true; s.userData.noGI = true;
  return s;
}

const SIGNS = ['HALVORSEN', 'KESTREL', 'MERIDIAN', 'ARDENT'];
function sign(i, b, k) {
  const t = canvasTex(512, 96, (x, w, h) => { x.clearRect(0, 0, w, h); x.fillStyle = i === 3 ? '#e04030' : '#f0f4ec'; x.font = `700 64px ${i % 2 ? 'Georgia, serif' : 'Arial, sans-serif'}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(SIGNS[i], w / 2, h / 2 + 4, w - 20); });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(b.w * 0.8, b.w * 0.15), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, color: new THREE.Color(k, k, k) }));
  // face the origin
  if (Math.abs(b.x) > Math.abs(b.z) * 1.2) { const s = -Math.sign(b.x); m.position.set(b.x + s * (b.w / 2 + 0.3), b.top - b.w * 0.1, b.z); m.rotation.y = s * Math.PI / 2; }
  else { const s = -Math.sign(b.z); m.position.set(b.x, b.top - b.w * 0.1, b.z + s * (b.d / 2 + 0.3)); m.rotation.y = s > 0 ? 0 : Math.PI; }
  return m;
}

// Bake, for every ground cell, the height below which the sun is hidden (R), the mean roof height around it (G)
// and, for traced reflections, the roof height itself (B).
const SH = { x0: -1100, z0: -1250, size: 2200 };
function bakeShade(casters, sun, n, roofs) {
  const cell = SH.size / n, H = new Float32Array(n * n);
  for (const [x0, z0, x1, z1, y] of casters) {
    const i0 = Math.max(0, Math.round((x0 - SH.x0) / cell)), i1 = Math.min(n - 1, Math.round((x1 - SH.x0) / cell) - 1);
    const j0 = Math.max(0, Math.round((z0 - SH.z0) / cell)), j1 = Math.min(n - 1, Math.round((z1 - SH.z0) / cell) - 1), h = y - AIR.street;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (h > H[j * n + i]) H[j * n + i] = h;
  }
  // Sweep away from the sun along the dominant axis.
  const S = new Float32Array(n * n), hl = Math.hypot(sun.x, sun.z) || 1e-3, dx = sun.x / hl, dz = sun.z / hl;
  const alongX = Math.abs(dx) >= Math.abs(dz), maj = alongX ? dx : dz, min = alongX ? dz : dx;
  const step = maj > 0 ? -1 : 1, slope = min / Math.abs(maj || 1), drop = (cell / Math.max(Math.abs(maj), 0.5)) * Math.max(1.5, sun.y / hl);
  const at = (a, b) => (alongX ? b * n + a : a * n + b);
  for (let k = 0; k < n; k++) {
    const a = step > 0 ? k : n - 1 - k, pa = a - step;
    for (let b = 0; b < n; b++) {
      let s = 0;
      if (k > 0) {
        const fb = b + slope, b0 = Math.floor(fb), t = fb - b0;
        const g = bb => (bb < 0 || bb >= n ? 0 : Math.max(S[at(pa, bb)], H[at(pa, bb)]));
        s = Math.max(0, (t < 0.5 ? g(b0) : g(b0 + 1)) - drop);
      }
      S[at(a, b)] = s;
    }
  }
  // mean height nearby, by two box blurs
  const R = Math.max(1, Math.round(45 / cell)), tmp = new Float32Array(n * n), M = new Float32Array(n * n);
  const blur = (src, dst, horiz) => { for (let a = 0; a < n; a++) { let acc = 0; const id = b => (horiz ? a * n + b : b * n + a); for (let b = -R; b <= R; b++) acc += src[id(Math.min(n - 1, Math.max(0, b)))]; for (let b = 0; b < n; b++) { dst[id(b)] = acc / (2 * R + 1); acc += src[id(Math.min(n - 1, b + R + 1))] - src[id(Math.max(0, b - R))]; } } };
  blur(H, tmp, true); blur(tmp, M, false);
  const k = roofs ? 4 : 2, data = new Uint16Array(n * n * k), hf = THREE.DataUtils.toHalfFloat;
  for (let i = 0; i < n * n; i++) { data[i * k] = hf(S[i] > 0.5 ? S[i] : -10); data[i * k + 1] = hf(M[i] * 1.6); if (roofs) data[i * k + 2] = hf(H[i]); }
  const tex = new THREE.DataTexture(data, n, n, roofs ? THREE.RGBAFormat : THREE.RGFormat, THREE.HalfFloatType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  return { tex, box: new THREE.Vector4(SH.x0, SH.z0, 1 / SH.size, cell * 1.2) };
}

function buildCity(tower, detail, extra, only, paths) {
  const A = new Acc(), r = rng(77), list = city(), pick = b => { if (paths) A.near(nearFacade(b, paths, detail)); };
  const nearR = [0, 120, 220, 320, 400][detail] ?? 300, midR = [200, 400, 600, 800, 900][detail] ?? 700;
  for (const b of list) {
    if (only && !only(b)) continue;
    if (extra?.skip?.(b)) continue;
    const dc = Math.min(Math.hypot(b.x, b.z), Math.hypot(b.x - 35, b.z + 250), Math.hypot(b.x - 37, b.z + 380), Math.hypot(b.x + 180, b.z + 70) + 60);
    if (detail === 0 && dc > 600 && !b.hero) continue;
    pick(b); building(A, b, dc < nearR * (b.hero ? 1.5 : 1) ? 2 : dc < midR ? 1 : 0, r);
  }
  if (extra) for (const b of extra.list) { pick(b); building(A, b, detail > 0 && Math.hypot(b.x, b.z) < 260 ? 2 : 1, r); }
  A.near(false); A.clad = 0;
  if (!only) {
    // low infill around the towers
    const taken = list.filter(b => Math.hypot(b.x, b.z + 150) < 700);
    const G = AIR.glass, Ld = AIR.land;
    const free = (x, z, w, d) => !(Math.abs(x) < 40 && z > -20 && z < 60) && !(x > Ld.x0 - 12 && x < AIR.plant.x1 + 14 && z > Ld.z0 - 12 && z < Ld.z1 + 12) && !(Math.abs(x - G.x) < G.w / 2 + 14 && z > G.z - G.d - 14 && z < G.z + 14) && !taken.some(b => Math.abs(b.x - x) < (b.w + w) / 2 + 2 && Math.abs(b.z - z) < (b.d + d) / 2 + 2);
    const span = detail > 1 ? 6 : detail > 0 ? 4 : 2;
    for (let i = -span; i <= span; i++) for (let j = -span - 2; j <= span - 2; j++) {
      const bx = GX + i * PITCH, bz = GZ + j * PITCH; if (bz < shore(bx + 32) + 10) continue;
      for (let k = 0; k < 16; k++) {
        const x = bx + 8 + (k % 4) * 16, z = bz + 8 + (k >> 2) * 16, s = r(), h = 7 + r() * r() * 26, w = 11 + r() * 4;
        if (s < 0.12 || !free(x, z, w, w)) continue;
        pick({ x, z, w, d: w });
        A.style(s < 0.5 ? 'low' : s < 0.7 ? 'brick' : s < 0.85 ? 'stone' : 'grid', s, h, 0.7 + r() * 0.5); A.box(x, AIR.street, z, w, h, w);
        if (detail > 1 && r() < 0.4) { A.solid(0x707470); A.box(x + 2, AIR.street + h, z, 4, 2.5, 3); }
      }
    }
    A.near(false);
    // suburbs and satellite clusters out to the haze
    const n = [150, 350, 800, 1200, 1500][detail] ?? 1000;
    for (let i = 0; i < n; i++) {
      const a = r() * 6.283, d = 950 + r() * 1300, x = Math.cos(a) * d, z = -150 + Math.sin(a) * d;
      const sh = shore(x); if (z < sh + 20 && z > sh - 820) continue;
      A.style(r.pick(['low', 'low', 'grid', 'stone', 'brick']), r(), 1e4, 0.7 + r() * 0.5); A.box(x, AIR.street, z, 15 + r() * 30, 8 + r() * r() * 40, 15 + r() * 30);
    }
    for (const [cx, cz, m] of [[900, -500, 14], [-1100, 500, 12], [500, 1100, 12], [-500, -1900, 16], [700, -1800, 10]]) for (let i = 0; i < m; i++) {
      const a = r() * 6.283, d = r() * 160; A.style(r.pick(['grid', 'dark', 'teal', 'white', 'bands']), r(), 1e4, 1); A.box(cx + Math.cos(a) * d, AIR.street, cz + Math.sin(a) * d, 30 + r() * 20, 60 + r() * 160 * (1 - d / 200), 30 + r() * 20);
    }
    // a tower crane on the skyline
    for (const [cx, cz, ch] of [[-230, -330, 170], [230, -260, 200], [-260, 150, 180]]) {
      A.trim(0xa89860); A.box(cx, AIR.street, cz, 2.4, ch, 2.4, { nocast: true }); A.box(cx + 15, AIR.street + ch, cz, 64, 2, 2); A.box(cx, AIR.street + ch, cz, 1.6, 12, 1.6);
      A.trim(0x606060); A.box(cx - 14, AIR.street + ch - 4, cz, 5, 4, 3); A.box(cx + 36, AIR.street + ch - 30, cz, 0.3, 30, 0.3, { nocast: true });
      A.style('grid', 0.3, 1e4, 0.6); A.box(cx + 20, AIR.street, cz + 10, 30, ch * 0.6, 30);
    }
    // piers along the harbour
    A.trim(0x6a6660);
    for (let x = -600; x < 500; x += 70) { const z = shore(x); A.box(x, AIR.street - 1, z - 40, 18, 3, 90); if (r() < 0.6) { A.style('low', r(), 12, 0.8); A.box(x, AIR.street + 2, z - 40, 12, 8, 60); } }
  }
  if (tower) { A.near(!!paths); govTower(A, tower === 'hole'); }
  if (extra?.casters) A.cast.push(...extra.casters);
  const geo = A.geo();
  return { geo, near: A.ni.length ? A.geo(A.ni, geo) : null, cast: A.cast };
}

// o: {tower:'hole'|'full'|false, offset, env, sun, fog, expo, sky, extra:{key,list,skip}, only, casters,
//     near:{key, paths, maps}} paths in city space whose neighbouring towers are lit by the renderer.
export function makeCity(R, o = {}) {
  const detail = o.detail ?? R.q.detail, near = o.near && !bare(R) ? o.near : null, key = `${o.tower}|${detail}|${o.extra?.key || ''}|${near?.key || ''}`;
  const B = cached('city:' + key, () => buildCity(o.tower, detail, o.extra, o.only, near?.paths), b => { b.geo.dispose(); b.near?.dispose(); });
  const E = o.env || {}, sp = E.sky || {}, sun = E.sun || {}, amb = E.ambient || {};
  const full = !bare(R), gain = full ? sp.gain ?? 1.35 : 0.9, e = o.expo ?? 1;
  const C = (v, k = 1) => ({ value: new THREE.Color(v).multiplyScalar(k / e) });
  const dir = new THREE.Vector3(...(o.sun || sun.dir || SKY.sunDir)).normalize();
  const sunI = (o.sunI ?? sun.intensity ?? 4.5) / Math.PI * (full ? 1 : 0.75), ambI = (o.ambI ?? amb.intensity ?? 0.8) / Math.PI * (o.ambK ?? 1.25);
  const U = {
    uTop: C(o.top ?? sp.zenith ?? SKY.top, gain), uHor: C(o.hor ?? sp.horizon ?? SKY.hor, gain), uSunC: C(sun.color ?? SKY.sun, sunI), uSun: { value: dir },
    uAmbC: C(o.amb ?? amb.sky ?? 0xa4d4d4, ambI), uGndC: C(amb.ground ?? 0x6a6a5c, ambI * 1.6), uHaze: C(o.haze ?? E.fog?.color ?? SKY.haze, gain * (o.hazeK ?? 0.62)),
    uStreet: { value: AIR.street }, uFog: { value: o.fog ?? 0.00075 }, uExpo: { value: e }, uGlow: { value: (sp.sunGlow ?? 1) * (o.glow ?? 0.8) }, uCloud: { value: sp.clouds ?? 0.5 },
    uTime: { value: 0 }, uOff: { value: new THREE.Vector3() },
  };
  const sk = key + dir.toArray().map(v => v.toFixed(2));
  const shade = cached('shade:' + sk, () => bakeShade([...B.cast, ...(o.casters || [])], dir, detail > 1 ? 512 : 256, !!near), s => s.tex.dispose());
  U.uShade = { value: shade.tex }; U.uShadeBox = { value: shade.box };
  U.uSkin = { value: new THREE.Vector4(near?.env ?? 0.8, near?.amb ?? 1.25, near?.inside ?? 1, near?.coat ?? 1) };
  U.uQuiet = { value: new THREE.Vector4(...(near?.quiet || [0, 0, 0, 0])) };

  const grp = new THREE.Group();
  const mesh = new THREE.Mesh(B.geo, facadeMat(U, detail)); mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; grp.add(mesh);
  const lit = near ? nearMat(U, detail, near.maps) : null;
  if (lit && B.near) { const m = new THREE.Mesh(B.near, lit); m.name = 'city_near'; m.matrixAutoUpdate = false; grp.add(m); }
  const gg = new THREE.RingGeometry(0.1, 9000, 48, 12); gg.rotateX(-Math.PI / 2); gg.translate(0, AIR.street, -150);
  const ground = new THREE.Mesh(gg, groundMat(U, detail)); ground.frustumCulled = false; grp.add(ground);
  if (detail > 0 && !o.only) for (const b of city()) if (b.sign !== undefined && !o.extra?.skip?.(b)) grp.add(sign(b.sign, b, full ? 1.1 : 1.3));
  if (o.offset) { grp.position.fromArray(o.offset); U.uOff.value.fromArray(o.offset); }
  const root = new THREE.Group(); root.name = 'city'; root.add(grp);
  if (o.sky ?? true) root.add(skyDome(U, detail));
  root.userData.U = U; root.userData.inner = grp; root.userData.lit = lit; root.userData.maps = near?.maps;
  root.userData.update = dt => { U.uTime.value += dt; };
  // On phones, let go of skylines no set is using.
  B.users = (B.users || 0) + 1; (B.shades ||= new Set()).add('c:shade:' + sk);
  root.userData.dispose = () => { if (--B.users > 0 || detail > 2) return; resident.drop('c:city:' + key); for (const k of B.shades) resident.drop(k); };
  root.traverse(c => { c.castShadow = false; c.receiveShadow = !!lit && c.material === lit; c.userData.noShadow = true; c.userData.noGI = true; });
  return root;
}

// Daylight for exterior sets. Only the stand-in renderer needs it.
export function daylight(R, root, city, o = {}) {
  if (!bare(R)) return stage(R, root);
  const U = city.userData.U, d = U.uSun.value;
  const env = envFrom(R, 'sky' + (o.key || ''), ({ scene }) => {
    scene.add(skyDome(U, 0));
    const g = new THREE.Mesh(new THREE.CircleGeometry(90, 24), new THREE.MeshBasicMaterial({ color: 0x4a524c })); g.rotation.x = -Math.PI / 2; g.position.y = -12; scene.add(g);
  });
  return stage(R, root, { env, envK: o.envK ?? 0.9, hemi: o.hemi ?? 0.35, sky: 0xd8e8e0, ground: 0x50584e, bg: SKY.hor, sun: { dir: d.toArray(), k: o.k ?? 2.6, color: SKY.sun, at: o.at, ext: o.ext ?? 26 } });
}
// Expose the facade builder so set views can add matching towers.
export function towers(city, fn) {
  const A = new Acc(); fn(A, { rect, chamfer, ngon, building: (b, near, r) => building(A, b, near ? 2 : 1, r) });
  const lit = city.userData.lit, m = new THREE.Mesh(A.geo(), lit || city.userData.inner.children[0].material); m.userData.noShadow = true; m.userData.noGI = true; m.frustumCulled = false;
  if (lit) { m.name = 'city_near'; m.receiveShadow = true; }
  return m;
}
// One flat run of windows in the same skin, from a to b (x, z) between heights y0 and y1. Faces left of travel.
// `style` overrides [wall, glass, bay, floor, fillX, fillY, reflectivity, kind].
export function glazing(city, a, b, y0, y1, style, seed = 0.5, v0 = y0) {
  const A = new Acc(); A.style('grid', seed, 1e4); A.cw.set(style[0]); A.cg.set(style[1]);
  A.fa = [style[2], style[3], seed, 1e4]; A.fb = style.slice(4);
  const ex = b[0] - a[0], ez = b[1] - a[1], l = Math.hypot(ex, ez), nx = ez / l, nz = -ex / l;
  A.v(b[0], y0, b[1], nx, 0, nz, 0, y0 - v0); A.v(a[0], y0, a[1], nx, 0, nz, l, y0 - v0); A.v(a[0], y1, a[1], nx, 0, nz, l, y1 - v0); A.v(b[0], y1, b[1], nx, 0, nz, 0, y1 - v0);
  A.i.push(0, 1, 2, 0, 2, 3);
  const lit = city.userData.lit, m = new THREE.Mesh(A.geo(), lit || city.userData.inner.children[0].material);
  m.name = 'city_near'; m.receiveShadow = !!lit; m.userData.noGI = true; return m;
}
export const GLSL = { NOISE, SKYFN, OUT, ENV, SKIN };
