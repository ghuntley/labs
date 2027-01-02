// Sky domes: weather, the Freeside interior, deep space and the matrix void.
import * as THREE from './three.js';
import { U, NOISE } from './materials.js';
import { canvasTex, loadTex, texCfg } from './assets.js';
import { rng } from '../../core/util.js';

const VS = `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.0); }`;
const HEAD = `varying vec3 vD; uniform vec3 cTop, cHor, cBot, cSun, sunD; uniform vec4 K; uniform float uStars; ${NOISE}
float fbm(vec2 p){ return texture2D(uNoise,p).b*0.5+texture2D(uNoise,p*2.3+0.3).r*0.35+texture2D(uNoise,p*7.1).g*0.15; }
float h31(vec3 p){ p = fract(p*0.3183099+0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
`;
const SKIES = {
  // K: cloud cover, cloud scale, static, stars
  atmos: `void main(){ vec3 d = normalize(vD); float h = d.y;
    vec3 c = mix(cHor, cTop, pow(clamp(h,0.0,1.0),0.5)); c = mix(c, cBot, (1.0-smoothstep(-0.12,0.0,h)));
    float s = max(dot(d,sunD),0.0); c += cSun*(pow(s,6.0)*0.18+pow(s,48.0)*0.4+smoothstep(0.9992,0.9996,s)*16.0);
    if (h>0.0){ vec2 p = d.xz/(h+0.1)*K.y + uTime*0.0015; float n = fbm(p); float cl = smoothstep(1.0-K.x-0.2, 1.0-K.x+0.3, n);
      float n2 = fbm(p+sunD.xz*0.04); vec3 cc = mix(cHor*1.15, cTop*0.75, clamp((n2-n)*5.0+0.35,0.0,1.0)) + cSun*pow(s,5.0)*0.5*(1.0-cl*0.6);
      if (K.w>0.0){ vec3 q = d*220.0; vec3 g = floor(q); float r = h31(g); c += step(0.995,r)*(1.0-smoothstep(0.0,0.5,length(fract(q)-0.5)))*K.w*3.0*smoothstep(0.0,0.3,h); }
      c = mix(c, cc, cl*smoothstep(0.0,0.18,h)); }
    if (K.z>0.0){ float st = h21(floor(gl_FragCoord.xy*0.5)+floor(uTime*12.0)*7.0); c *= 1.0+(st-0.5)*K.z; }
    gl_FragColor = vec4(c,1.0); }`,
  // Inside the spindle. Axis along z. K: night, haze
  spindle: `uniform sampler2D tFace; uniform sampler2D tLand; uniform float hasLand;
    vec3 land(vec2 p){
      if (hasLand > 0.5) {
        vec2 uv = p*0.5; vec2 m = abs(fract(uv*0.5)*2.0-1.0); vec2 m2 = abs(fract(uv.yx*0.31+0.2)*2.0-1.0);
        vec3 a = texture2D(tLand, m).rgb, b = texture2D(tLand, m2).rgb; float k = smoothstep(0.4,0.6,fbm(p*0.15+5.0));
        vec3 g = mix(a,b,k); float lake = smoothstep(0.6,0.63,fbm(p*0.12+3.0));
        g = mix(g, vec3(0.03,0.16,0.26)+0.05*fbm(p*2.0), lake);
        float l = dot(g, vec3(0.33)); float bld = smoothstep(0.18,0.4,l)*(1.0-lake);
        vec2 cell = floor(p*40.0); float r = h21(cell);
        vec3 night = g*0.03 + bld*step(0.4,r)*mix(vec3(1.0,0.65,0.35),vec3(0.5,0.7,1.0),step(0.85,h21(cell+2.0)))*1.2;
        g = mix(vec3(dot(g,vec3(0.33))), g, 0.85); return mix(g*1.35, night, K.x); } float n = fbm(p*0.3); float lake = smoothstep(0.57,0.6,fbm(p*0.18+3.0));
      vec3 g = mix(vec3(0.07,0.16,0.05), vec3(0.2,0.27,0.09), n);
      vec2 cell = floor(p*7.0); float town = smoothstep(0.45,0.55,fbm(p*0.4+7.0));
      vec2 f = fract(p*7.0); float r = h21(cell);
      vec3 b = mix(vec3(0.8,0.78,0.72), vec3(0.55,0.5,0.45), r)*(0.55+0.6*h21(cell+3.0));
      b *= 0.6+0.4*step(0.18,f.x)*step(0.18,f.y);
      if (h21(cell+9.0)>0.94) b = vec3(0.05,0.6,0.7);
      float bld = town*step(0.35,h21(cell+1.0));
      g = mix(g,b,bld);
      float road = (1.0-smoothstep(0.0,0.03,abs(fract(p.y*0.8)-0.5))); g = mix(g, vec3(0.5), road*0.6);
      g = mix(g, vec3(0.04,0.2,0.34)+0.1*n, lake);
      vec3 night = g*0.025 + (bld*step(0.55,h21(cell+5.0))*step(0.3,f.x)*step(0.3,f.y)+road*0.5)*mix(vec3(1.0,0.65,0.35),vec3(0.5,0.7,1.0),step(0.8,r))*0.7*(1.0-lake);
      return mix(g*1.25, night, K.x); }
    void main(){ vec3 d = normalize(vD);
      vec2 o = vec2(0.0,-0.93); vec2 r = d.xy; float a = dot(r,r)+1e-5, b = dot(o,r), cc = dot(o,o)-1.0;
      float t = (-b+sqrt(max(b*b-a*cc,0.0)))/a; vec2 hit = o+r*t; float along = d.z*t;
      float ang = atan(hit.x,-hit.y);
      vec3 L = land(vec2(along*4.0, ang*4.0));
      float haze = clamp(0.25+t*0.35*K.y+smoothstep(1.5,7.0,abs(along))*0.6,0.0,1.0);
      if (hasLand > 0.5) haze = max(haze, (1.0-smoothstep(-0.05,0.3,d.y))*0.85*(1.0-K.x*0.5));
      vec3 sky = mix(cHor,cTop,clamp(d.y*1.2,0.0,1.0));
      vec3 c = mix(L, sky, haze);
      float off = abs(d.x)/max(length(d.xy),1e-3);
      float day = 1.0-K.x;
      c += cSun*(exp(-off*90.0)*5.0+exp(-off*8.0)*0.3)*step(0.0,d.y)*day*smoothstep(0.0,0.15,d.y);
      if (K.x>0.0){ vec2 q = vec2(along, ang)*50.0; vec2 g = floor(q); vec2 f = fract(q)-0.5;
        float star = step(0.975,h21(g))*(1.0-smoothstep(0.0,0.3,length(f)));
        vec2 m = vec2(along,ang)*6.0; vec2 mc = floor(m), mf = fract(m)-0.5; float kind = h21(mc+4.0);
        float shape = kind<0.25 ? abs(max(abs(mf.x),abs(mf.y))-0.22) : kind<0.5 ? abs(abs(mf.x)+abs(mf.y)-0.3) : kind<0.75 ? min(abs(mf.y-0.2)+step(0.2,abs(mf.x)), min(abs(abs(mf.x)-mf.y*0.9)*step(0.0,mf.y)+step(mf.y,0.0), abs(mf.x)+step(0.0,mf.y)+step(mf.y,-0.25))) : abs(length(mf)-0.2);
        float con = step(kind,0.9)*step(0.5,h21(mc+11.0))*(1.0-smoothstep(0.0,0.025,shape))*(0.4+0.6*step(0.6,fract((mf.x+mf.y*1.3)*14.0)));
        vec3 sc = vec3(0.7,0.8,1.0)*(star*1.6+con*1.2*(1.0-K.z))*(1.0-uStars);
        if (uStars>0.0 && d.z<0.0){ vec3 fd = normalize(vec3(0.0,0.8,-1.0)); vec3 up = normalize(cross(vec3(1.0,0.0,0.0),fd)); vec2 fp = vec2(d.x, dot(d,up))/max(dot(d,fd),0.1)/0.42;
          if (abs(fp.x)<1.0&&abs(fp.y)<1.0){ vec2 gq = floor(fp*40.0); float v = texture2D(tFace, (gq+0.5)/80.0+0.5).r;
            vec2 ff = fract(fp*40.0)-0.5+(vec2(h21(gq),h21(gq+7.0))-0.5)*0.3; sc += vec3(0.75,0.85,1.0)*step(h21(gq+3.0)*0.9,v)*(1.0-smoothstep(0.05,0.45,length(ff)))*(0.6+3.5*v*v)*uStars; } }
        c += sc*K.x*smoothstep(0.05,0.25,d.y); }
      gl_FragColor = vec4(c,1.0); }`,
  space: `uniform sampler2D tEarth, tEarthX; uniform float hasLand;
    vec3 stars(vec3 d, float sc, float th){ vec3 q = d*sc; vec3 g = floor(q); float r = h31(g);
      vec3 f = fract(q)-0.5-(vec3(fract(r*91.0),fract(r*57.0),fract(r*33.0))-0.5)*0.4;
      return step(th,r)*(1.0-smoothstep(0.0,0.3,length(f)))*(0.4+4.0*pow(fract(r*977.0),6.0))*mix(vec3(1.0,0.78,0.62),vec3(0.68,0.8,1.0),fract(r*331.0)); }
    void main(){ vec3 d = normalize(vD);
    float band = exp(-pow(abs(dot(d,normalize(vec3(0.3,1.0,0.4))))*3.2,2.0));
    vec2 bp = d.xz*0.9+d.y*0.7;
    float dust = fbm(bp*1.3)*0.7+fbm(bp*4.0)*0.3;
    vec3 c = mix(vec3(0.02,0.025,0.045), vec3(0.05,0.038,0.03), smoothstep(0.4,0.7,dust))*band*smoothstep(0.3,0.75,dust)*1.6;
    c += stars(d,170.0,0.9965) + stars(d,330.0,0.997-band*0.006)*0.6;
    float s = max(dot(d,sunD),0.0); c += cSun*(smoothstep(0.9995,0.9998,s)*40.0+pow(s,200.0)*2.0+pow(s,12.0)*0.06);
    vec3 ec = normalize(cTop)*K.x; float R = K.y; float b = dot(d,ec); float h = b*b-dot(ec,ec)+R*R;
    float limb = sqrt(max(dot(ec,ec)-b*b,0.0))-R;
    if (b>0.0){ if (h>0.0){ vec3 p = d*(b-sqrt(h)); vec3 n = normalize(p-ec);
        float ndl = dot(n,sunD); float l = smoothstep(-0.12,0.9,ndl);
        float fr = pow(1.0-clamp(dot(n,-d),0.0,1.0),3.0);
        vec3 col;
        if (hasLand > 0.5) {
          vec3 m = vec3(n.x, n.y*0.92-n.z*0.39, n.z*0.92+n.y*0.39);
          vec2 uv = vec2(fract(atan(m.z,m.x)/6.2832+0.5+0.62+uTime*0.0006), 0.5-asin(clamp(m.y,-1.0,1.0))/3.1416);
          vec3 e = textureLod(tEarth, uv, 0.0).rgb; vec3 x = textureLod(tEarthX, uv, 0.0).rgb;
          float cl = textureLod(tEarthX, uv+vec2(uTime*0.0002,0.0), 0.0).r; cl = smoothstep(0.12,0.85,cl);
          float sh = smoothstep(0.12,0.85,textureLod(tEarthX, uv+vec2(uTime*0.0002+0.002,0.0015), 0.0).r);
          float sea = smoothstep(0.85,0.98,x.b);
          vec3 ground = mix(e*1.5, vec3(0.006,0.025,0.07)+e*0.25, sea);
          vec3 term = mix(vec3(1.0,0.45,0.2), vec3(1.0), smoothstep(0.0,0.35,ndl));
          col = mix(ground*(1.0-sh*0.5), vec3(0.9), cl*0.92)*l*term*1.7;
          col += cSun*pow(max(dot(reflect(d,n),sunD),0.0),80.0)*0.7*sea*(1.0-cl);
          col += vec3(1.0,0.62,0.28)*x.g*x.g*3.0*(1.0-smoothstep(-0.15,0.1,ndl))*(1.0-cl*0.7);
        } else {
          vec2 uv = vec2(atan(n.z,n.x)/6.2832+0.5, asin(clamp(n.y,-1.0,1.0))/3.1416+0.5);
          col = texture2D(tEarth, uv).rgb*l*1.5; }
        c = col + vec3(0.12,0.35,1.0)*(fr*0.9+0.04)*(0.03+l*1.1); }
      else { float lit = clamp(dot(normalize(d*b-ec),sunD)+0.35,0.0,1.0); float g = max(limb,0.0)/R;
        c += vec3(0.2,0.45,1.0)*(exp(-g*70.0)*0.9+exp(-g*18.0)*0.12)*lit + vec3(1.0,0.5,0.25)*exp(-g*150.0)*1.2*lit*(1.0-lit); } }
    gl_FragColor = vec4(c,1.0); }`,
  matrix: `void main(){ vec3 d = normalize(vD); float h = abs(d.y);
    vec3 c = mix(cHor, cTop, pow(h,0.45));
    vec2 p = d.xz/(h+0.08); float g = fbm(p*0.04+uTime*0.002);
    c += cBot*smoothstep(0.45,0.85,g)*0.6;
    vec3 q = d*140.0; vec3 id = floor(q); float r = h31(id);
    c += cSun*step(0.99,r)*(1.0-smoothstep(0.0,0.4,length(fract(q)-0.5)))*(0.5+0.5*sin(uTime*2.0+r*300.0))*2.0;
    c += cHor*exp(-h*16.0)*K.x;
    gl_FragColor = vec4(c,1.0); }`,
};

export const faceTex = { value: null }, earthTex = { value: null }, starsU = { value: 0 }, earthX = { value: null }, realEarth = { value: 0 };
let earthJob;
// NASA imagery for the planet; the painted stand-in shows until it arrives.
export function loadEarth() {
  const max = texCfg.max >= 1024 ? 2048 : 1024;
  return earthJob ||= Promise.all([loadTex('world/sky/earth.webp', { max, repeat: true }), loadTex('world/sky/earthx.webp', { max, repeat: true, srgb: false })])
    .then(([a, b]) => { earthTex.value = a; earthX.value = b; realEarth.value = 1; }).catch(() => { earthJob = null; });
}

// Safari has no canvas filters, so soften those canvases by hand.
const canBlur = x => typeof x.filter === 'string';
function soften(x, r) {
  const { width: w, height: h } = x.canvas, im = x.getImageData(0, 0, w, h), d = im.data, tmp = new Uint8ClampedArray(d.length);
  const run = (src, dst, n, m, step, line) => {
    for (let j = 0; j < m; j++) for (let c = 0; c < 3; c++) {
      const o = j * line + c; let s = 0;
      for (let i = -r; i <= r; i++) s += src[o + Math.min(n - 1, Math.max(0, i)) * step];
      for (let i = 0; i < n; i++) { dst[o + i * step] = s / (2 * r + 1); s += src[o + Math.min(n - 1, i + r + 1) * step] - src[o + Math.max(0, i - r) * step]; }
    }
  };
  for (let k = 0; k < 2; k++) { run(d, tmp, w, h, 4, w * 4); run(tmp, d, h, w, w * 4, 4); }
  x.putImageData(im, 0, 0);
}

function makeEarth() {
  const r = rng(5);
  const t = canvasTex(1024, 512, (x, w, h) => {
    x.fillStyle = '#0b2a55'; x.fillRect(0, 0, w, h);
    const blobs = [[0.22, 0.3, 0.09, 0.13], [0.3, 0.62, 0.05, 0.14], [0.54, 0.5, 0.06, 0.17], [0.55, 0.25, 0.05, 0.06], [0.72, 0.3, 0.14, 0.12], [0.85, 0.68, 0.05, 0.06]];
    for (const [cx, cy, rx, ry] of blobs) for (let i = 0; i < 260; i++) {
      const a = r() * 6.28, d = Math.sqrt(r()); const px = (cx + Math.cos(a) * rx * d) * w, py = (cy + Math.sin(a) * ry * d) * h;
      const dry = Math.abs(py / h - 0.5) < 0.25 && r() < 0.5;
      x.fillStyle = dry ? `rgb(${120 + r() * 40},${100 + r() * 30},${60 + r() * 20})` : `rgb(${40 + r() * 30},${70 + r() * 30},${35 + r() * 15})`;
      x.beginPath(); x.arc(px, py, 4 + r() * 14, 0, 7); x.fill();
    }
    x.fillStyle = '#dde6ee'; x.fillRect(0, 0, w, 22); x.fillRect(0, h - 30, w, 30);
    if (!canBlur(x)) return soften(x, 5);
    const soft = document.createElement('canvas'); soft.width = w; soft.height = h; const y = soft.getContext('2d');
    y.filter = 'blur(5px)'; y.drawImage(x.canvas, 0, 0); x.drawImage(soft, 0, 0);
  });
  t.wrapS = THREE.RepeatWrapping; return t;
}
// A face drawn in light for the portrait in stars.
function makeFace() {
  return canvasTex(256, 256, (x) => {
    x.fillStyle = '#000'; x.fillRect(0, 0, 256, 256); if (canBlur(x)) x.filter = 'blur(3px)'; x.lineCap = 'round'; x.lineJoin = 'round';
    const g = x.createRadialGradient(128, 120, 10, 128, 128, 80); g.addColorStop(0, '#222'); g.addColorStop(1, '#000');
    const face = () => { x.beginPath(); x.moveTo(128, 52); x.bezierCurveTo(178, 52, 182, 110, 172, 150); x.bezierCurveTo(164, 185, 145, 205, 128, 206); x.bezierCurveTo(111, 205, 92, 185, 84, 150); x.bezierCurveTo(74, 110, 78, 52, 128, 52); };
    face(); x.fillStyle = g; x.fill(); x.strokeStyle = '#ddd'; x.lineWidth = 5; x.stroke();
    // hair
    x.strokeStyle = '#888'; x.lineWidth = 6;
    for (let i = 0; i < 2; i++) for (const s of [-1, 1]) { x.beginPath(); x.moveTo(128, 40 - i * 6); x.bezierCurveTo(128 + s * (70 + i * 8), 30 - i * 4, 128 + s * (62 + i * 9), 150, 128 + s * (58 + i * 12), 225 - i * 8); x.stroke(); }
    x.strokeStyle = '#fff'; x.lineWidth = 7; x.beginPath(); x.moveTo(80, 92); x.quadraticCurveTo(128, 66, 176, 92); x.stroke();
    for (const s of [-1, 1]) {
      x.fillStyle = '#000'; x.beginPath(); x.ellipse(128 + s * 21, 124, 15, 10, 0, 0, 7); x.fill();
      x.strokeStyle = '#fff'; x.lineWidth = 6; x.beginPath(); x.moveTo(128 + s * 9, 125); x.quadraticCurveTo(128 + s * 21, 113, 128 + s * 34, 124); x.quadraticCurveTo(128 + s * 21, 132, 128 + s * 9, 125); x.stroke();
      x.fillStyle = '#fff'; x.beginPath(); x.arc(128 + s * 21, 124, 4, 0, 7); x.fill();
      x.lineWidth = 4; x.strokeStyle = '#ccc'; x.beginPath(); x.moveTo(128 + s * 8, 108); x.quadraticCurveTo(128 + s * 22, 100, 128 + s * 36, 109); x.stroke();
    }
    x.strokeStyle = '#bbb'; x.lineWidth = 4; x.beginPath(); x.moveTo(126, 128); x.lineTo(122, 152); x.lineTo(132, 154); x.stroke();
    x.strokeStyle = '#fff'; x.lineWidth = 5; x.beginPath(); x.moveTo(112, 172); x.quadraticCurveTo(128, 180, 144, 172); x.stroke();
    x.lineWidth = 3; x.strokeStyle = '#999'; x.beginPath(); x.moveTo(118, 182); x.quadraticCurveTo(128, 186, 138, 182); x.stroke();
    if (!canBlur(x)) soften(x, 3);
  }, { srgb: false });
}

export function makeSky(kind, o = {}) {
  if (kind === 'space' && !earthTex.value) { earthTex.value = makeEarth(); loadEarth(); }
  if (kind === 'spindle' && !faceTex.value) faceTex.value = makeFace();
  const C = (c, k = 1) => ({ value: new THREE.Color(c).multiplyScalar(k) });
  const m = new THREE.ShaderMaterial({
    vertexShader: VS, fragmentShader: HEAD + SKIES[kind], side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    uniforms: { cTop: C(o.top || '#203040', o.k ?? 1), cHor: C(o.hor || '#8090a0', o.k ?? 1), cBot: C(o.bot || '#202020', o.k ?? 1), cSun: C(o.sun || '#000000', o.sunK ?? 1),
      sunD: { value: new THREE.Vector3(...(o.dir || [0.3, 0.3, -1])).normalize() }, K: { value: new THREE.Vector4(...(o.p || [0.5, 0.3, 0, 0])) },
      uTime: U.uTime, uNoise: U.uNoise, uStars: starsU, tFace: faceTex, tEarth: earthTex, tEarthX: earthX, tLand: { value: null }, hasLand: kind === 'space' ? realEarth : { value: 0 } },
  });
  if (kind === 'space') m.uniforms.cTop.value.setRGB(...(o.earth || [0.3, -0.5, -1]));
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), m);
  mesh.frustumCulled = false; mesh.renderOrder = -100; mesh.userData.sky = true;
  return mesh;
}
