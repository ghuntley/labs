// The downtown skyline seen from every rescue set. One merged mesh with a facade shader
// that draws windows, parallax interiors, sky reflections and aerial haze.
import { THREE, rng, canvasTex, mergeGeometries, bare, stage, envFrom } from './kit.js';
import { city, shore, BLOCK, PITCH, GX, GZ } from '../city.js';
import { AIR, OFFICE as O } from '../layout.js';

export const SKY = { top: 0x6f8f92, hor: 0xc4d4c0, sun: 0xfff4d8, sunDir: [0.45, 0.62, -0.64], haze: 0x9fb4a8 };

// style: [wall colour, glass colour, bay width, floor height, window fill x, window fill y, reflectivity, kind]
// kind 0 punched windows, 1 curtain wall, 2 ribbon, 3 fins
const STYLES = {
  grid: [0x8a8c84, 0x1c2a2c, 3.0, 3.7, 0.62, 0.55, 0.5, 0],
  bands: [0xa8aca2, 0x1a2c30, 1.6, 3.7, 0.96, 0.5, 0.7, 2],
  stone: [0x8a7c6c, 0x1e3a3a, 3.2, 3.8, 0.5, 0.58, 0.4, 0],
  dark: [0x24292b, 0x141c20, 1.5, 3.8, 0.94, 0.86, 0.9, 1],
  bronze: [0x4a4034, 0x2a2620, 1.5, 3.8, 0.92, 0.8, 0.85, 1],
  teal: [0x5a8a88, 0x1f6a6a, 1.8, 3.8, 0.95, 0.9, 1.0, 1],
  fins: [0xb4b8b0, 0x0c1214, 3.0, 3.8, 0.84, 0.94, 0.45, 3],
  round: [0xb8bcb4, 0x20302e, 2.4, 3.6, 0.8, 0.55, 0.6, 2],
  spire: [0x9aa09a, 0x1e2c30, 2.0, 3.8, 0.7, 0.7, 0.7, 0],
  dome: [0x8c948c, 0x22343a, 2.5, 3.8, 0.6, 0.65, 0.6, 0],
  gov: [0x30363a, 0x1a2a2e, 1.6, 3.8, 0.62, 0.9, 0.9, 3],
  sand: [0xb0aa94, 0x26302e, 3.0, 3.7, 0.55, 0.55, 0.45, 0],
  low: [0x7a7468, 0x20282a, 3.5, 3.6, 0.5, 0.5, 0.4, 0],
  solid: [0x808480, 0x000000, 4, 4, 0, 0, 0, 0],
};

const NOISE = `
float h1(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x), mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+17.1; a*=.5; } return s; }`;

const SKYFN = `
uniform vec3 uTop, uHor, uSunC, uSun, uHaze; uniform float uStreet, uFog, uExpo;
vec3 skyCol(vec3 d){
  float y = max(d.y, 0.);
  vec3 c = mix(uHor, uTop, pow(y, 0.55));
  float s = max(dot(d, uSun), 0.);
  c += uSunC*(pow(s, 8.)*0.25 + pow(s, 200.)*1.5);
  return mix(c, uHaze*0.8, smoothstep(0., -0.3, d.y));
}
vec3 fogged(vec3 c, vec3 wp){
  vec3 v = wp - cameraPosition; float d = length(v);
  float hgt = exp(-max(wp.y - uStreet, 0.)/260.);
  float f = 1. - exp(-max(d-80.,0.)*uFog*(0.45+0.7*hgt));
  vec3 fc = mix(uHaze, uHor, 0.35) + uSunC*pow(max(dot(v/d, uSun),0.), 6.)*0.2;
  return mix(c, fc, f);
}`;

function uniforms(o = {}) {
  const c = v => ({ value: new THREE.Color(v) });
  return { uTop: c(o.top ?? SKY.top), uHor: c(o.hor ?? SKY.hor), uSunC: c(SKY.sun), uHaze: c(o.haze ?? SKY.haze), uSun: { value: new THREE.Vector3(...(o.sun || SKY.sunDir)).normalize() },
    uStreet: { value: AIR.street }, uFog: { value: o.fog ?? 0.0008 }, uExpo: { value: o.expo ?? 1 }, uTime: { value: 0 }, uOff: { value: new THREE.Vector3() } };
}
const OUT = `
  gl_FragColor = vec4(col*uExpo, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;

function facadeMat(U, detail) {
  return new THREE.ShaderMaterial({
    uniforms: U, defines: detail > 0 ? { INTERIOR: 1 } : {},
    vertexShader: `attribute vec4 fa; attribute vec4 fb; attribute vec3 wall; attribute vec3 gl; uniform vec3 uOff;
      varying vec3 vW; varying vec3 vN; varying vec2 vU; varying vec4 vA; varying vec4 vB; varying vec3 vWall; varying vec3 vGl;
      void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal); vU = uv; vA = fa; vB = fb; vWall = wall; vGl = gl; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `${NOISE}${SKYFN}
      uniform float uTime; uniform vec3 uOff;
      varying vec3 vW; varying vec3 vN; varying vec2 vU; varying vec4 vA; varying vec4 vB; varying vec3 vWall; varying vec3 vGl;
      void main(){
        vec3 N = normalize(vN), V = normalize(cameraPosition - vW); vec3 L = vW - uOff;
        float dist = length(cameraPosition - vW);
        float ndl = max(dot(N, uSun), 0.);
        // canyon occlusion: darker toward the street
        float hgt = L.y - uStreet; float occ = mix(0.35, 1., smoothstep(0., 140., hgt));
        vec3 amb = mix(uHaze*0.12, mix(uTop, uHor, .5)*0.42, N.y*0.5+0.5) * occ;
        vec3 sun = uSunC*1.5*ndl*mix(0.4,1.,occ);
        vec3 col;
        if (N.y > 0.7 || vB.x <= 0.001) {
          float n = vn(L.xz*0.15)*0.5 + vn(L.xz*1.3)*0.5;
          vec2 g = abs(fract(L.xz/6.)-.5);
          vec3 base = vWall*(0.75+0.4*n);
          if (N.y > 0.7) base *= 0.62 + 0.1*step(0.47, max(g.x,g.y));
          col = base*(amb+sun);
        } else {
          vec2 cell = vA.xy; vec2 q = vU/cell; vec2 id = floor(q); vec2 f = fract(q);
          vec2 fw = fwidth(q); float far = smoothstep(0.25, 0.9, max(fw.x, fw.y));
          vec2 fill = vB.xy; float kind = vB.w; float seed = vA.z;
          vec2 m2 = abs(f-.5); vec2 e = fill*.5;
          vec2 aa = max(fw, vec2(0.002));
          vec2 w2 = 1.-smoothstep(e-aa, e+aa, m2);
          float win = w2.x*w2.y;
          // solid bands at the crown and street level
          float crown = step(vA.w - 2.5, vU.y) ;
          win *= 1.-crown;
          float cover = fill.x*fill.y*(1.-crown);
          win = mix(win, cover, far);
          float rnd = h1(id + seed*91.7);
          // wall
          float grime = vn(vec2(vU.x*0.8, vU.y*0.08)+seed*10.);
          vec3 wall = vWall*(0.82+0.3*grime);
          if (kind > 2.5) wall *= 0.7+0.5*smoothstep(0.3,0.5,m2.x);
          vec3 wallC = wall*(amb+sun);
          // glass
          vec3 T = normalize(cross(vec3(0,1,0), N));
          vec3 jit = (vec3(h1(id+3.1), h1(id+7.7), h1(id+1.3))-.5)*0.035*(1.-far);
          vec3 Rf = reflect(-V, normalize(N+jit));
          float fres = 0.12 + 0.8*pow(1.-max(dot(N,V),0.), 4.);
          vec3 refl = skyCol(Rf);
          // neighbouring towers in the reflection
          float az = atan(Rf.z, Rf.x);
          float sky = 0.05 + 0.35*vn(vec2(az*9., seed*5.)) ;
          float blk = smoothstep(sky+0.03, sky-0.03, Rf.y + (hgt-120.)/400.);
          refl = mix(refl, uHaze*0.18 + 0.03*step(0.5, fract(Rf.y*60.)), blk*0.85);
          refl += uSunC*pow(max(dot(Rf,uSun),0.), 300.)*6.;
          vec3 inside = vGl*0.5;
          #ifdef INTERIOR
          if (far < 0.99 && dist < 400.) {
            vec3 rd = vec3(dot(-V,T), -V.y, max(dot(V,N), 0.05));
            vec2 room = vec2(max(cell.x, 3.), cell.y);
            vec2 rq = vU/room; vec2 rid = floor(rq); vec2 rf = fract(rq)*2.-1.;
            vec3 ro = vec3(rf, 1.); vec3 dd = vec3(rd.x/room.x*2., rd.y/room.y*2., -rd.z/2.5);
            vec3 tt = (sign(dd) - ro)/dd; float t = min(min(tt.x,tt.y),tt.z); vec3 hp = ro+dd*t;
            float rr = h1(rid+seed*31.);
            float lit = step(0.86, rr);
            float depth = clamp(1.-hp.z, 0., 2.)*0.5;
            vec3 rc = mix(vec3(0.05,0.06,0.06), vec3(0.4,0.46,0.4), lit) ;
            if (t == tt.y) rc *= dd.y > 0. ? (lit > .5 ? 1.6 + step(0.6, fract(hp.x*2.))*1.5 : 0.6) : 0.5;
            else if (t == tt.x) rc *= 0.75;
            else rc *= 0.8 + 0.4*step(0., hp.y);
            rc *= mix(1., 0.55, depth);
            // blinds
            float bl = step(1.-h1(id+9.3)*0.9, f.y)*step(0.45, rnd);
            rc = mix(rc, vec3(0.16,0.17,0.16)*(0.5+0.5*ndl), bl*0.7);
            inside = mix(rc*0.6 + vGl*0.4, inside + vec3(0.02), far);
          }
          #else
          inside += vec3(0.25,0.28,0.24)*step(0.85, rnd)*(1.-far);
          #endif
          vec3 glassC = mix(inside, refl*mix(vec3(1.), vGl*4.+0.3, 0.5), clamp(fres*vB.z*1.3, 0., 1.));
          glassC *= mix(0.6, 1., occ);
          // mullion glints fade with distance
          col = mix(wallC, glassC, win);
          col *= 1. - 0.25*(1.-far)*(1.-smoothstep(0.,0.06,abs(m2.y-e.y)))*(1.-step(0.5,kind)*step(kind,1.5));
        }
        col = fogged(col, vW);
        ${OUT}
      }`,
  });
}

// Geometry accumulator.
class Acc {
  constructor() { this.p = []; this.n = []; this.u = []; this.a = []; this.b = []; this.w = []; this.g = []; this.i = []; this.k = 0; }
  style(name, seed, height, tint = 1) {
    const s = STYLES[name] || STYLES.grid; this.S = s;
    this.cw = new THREE.Color(s[0]).multiplyScalar(tint); this.cg = new THREE.Color(s[1]);
    this.fa = [s[2], s[3], seed, height]; this.fb = [s[4], s[5], s[6], s[7]];
  }
  solid(color, k = 1) { this.style('solid', 0, 1e4); this.cw.set(color).multiplyScalar(k); }
  v(x, y, z, nx, ny, nz, u, w) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, w); this.a.push(...this.fa); this.b.push(...this.fb); this.w.push(this.cw.r, this.cw.g, this.cw.b); this.g.push(this.cg.r, this.cg.g, this.cg.b); return this.k++; }
  // Extrude a footprint given in either winding.
  prism(pts, y0, y1, o = {}) {
    const n = pts.length, s1 = o.taper ?? 1; let cx = 0, cz = 0; for (const p of pts) { cx += p[0] / n; cz += p[1] / n; }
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
      this.i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3); u += ul;
    }
    if (o.cap !== false && s1 > 0.01) { const c0 = this.v(cx, y1, cz, 0, 1, 0, 0, 0); for (const p of top) this.v(p[0], y1, p[1], 0, 1, 0, 0, 0); for (let i = 0; i < n; i++) this.i.push(c0, c0 + 1 + i, c0 + 1 + (i + 1) % n); }
  }
  box(x, y0, z, w, h, d, o) { this.prism(rect(x, z, w, d), y0, y0 + h, o); }
  geo() {
    const g = new THREE.BufferGeometry(), F = (a, k) => new THREE.Float32BufferAttribute(a, k);
    g.setAttribute('position', F(this.p, 3)); g.setAttribute('normal', F(this.n, 3)); g.setAttribute('uv', F(this.u, 2));
    g.setAttribute('fa', F(this.a, 4)); g.setAttribute('fb', F(this.b, 4)); g.setAttribute('wall', F(this.w, 3)); g.setAttribute('gl', F(this.g, 3));
    g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}
const rect = (x, z, w, d) => [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]];
const chamfer = (x, z, w, d, c) => [[x - w / 2 + c, z - d / 2], [x + w / 2 - c, z - d / 2], [x + w / 2, z - d / 2 + c], [x + w / 2, z + d / 2 - c], [x + w / 2 - c, z + d / 2], [x - w / 2 + c, z + d / 2], [x - w / 2, z + d / 2 - c], [x - w / 2, z - d / 2 + c]];
const ngon = (x, z, r, n, rz = r) => Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * 6.2832) * r, z + Math.sin(i / n * 6.2832) * rz]);

function building(A, b, near, r) {
  const y0 = AIR.street, h = b.top - y0, { x, z, w, d, top, style } = b, tint = 0.85 + r() * 0.3;
  const st = (hh = h) => A.style(style, b.seed, hh, tint);
  const wallC = STYLES[style][0];
  st();
  const plant = (px, pz, pw, pd, y) => {
    if (!near) return;
    A.solid(0x6c706c, 0.8 + r() * 0.3);
    A.box(px + (r() - 0.5) * pw * 0.3, y, pz + (r() - 0.5) * pd * 0.3, pw * 0.35, 3 + r() * 3, pd * 0.3);
    for (let i = 0; i < 4; i++) A.box(px + (r() - 0.5) * pw * 0.7, y, pz + (r() - 0.5) * pd * 0.7, 1.5 + r() * 3, 1 + r() * 1.5, 1.5 + r() * 3);
    if (r() < 0.3) A.prism(ngon(px + pw * 0.25, pz - pd * 0.2, 2.5, 10), y, y + 5, { smooth: true });
    // parapet
    A.solid(wallC, tint * 0.9);
    for (const s of [-1, 1]) { A.box(px, y, pz + s * (pd / 2 - 0.2), pw, 1.1, 0.4); A.box(px + s * (pw / 2 - 0.2), y, pz, 0.4, 1.1, pd); }
  };
  if (style === 'round') {
    A.prism(ngon(x, z, w / 2, near ? 28 : 14), y0, top, { smooth: true });
    A.solid(0xc0c4bc); A.prism(ngon(x, z, w / 2 * 0.7, 20), top, top + 5, { smooth: true }); A.prism(ngon(x, z, w / 2 * 0.5, 16), top + 5, top + 12, { taper: 0.3, smooth: true });
    A.box(x, top + 10, z, 0.8, 18, 0.8);
    if (near) for (let y = y0 + 14.4; y < top; y += 14.4) A.prism(ngon(x, z, w / 2 + 0.5, 28), y, y + 0.6, { smooth: true });
    return;
  }
  if (style === 'spire' || style === 'dome') {
    A.prism(chamfer(x, z, w, d, 6), y0, top);
    A.style(style, b.seed, 20, tint); A.prism(chamfer(x, z, w * 0.75, d * 0.75, 5), top, top + 16);
    A.solid(style === 'dome' ? 0x4a6a60 : 0x8a908c);
    if (style === 'dome') { const rr = w * 0.36, y = top + 16; for (let i = 1; i <= 6; i++) { const a0 = (i - 1) / 6 * 1.5, a1 = i / 6 * 1.5; A.prism(ngon(x, z, rr * Math.cos(a0), 20), y + rr * Math.sin(a0) * 0.8, y + rr * Math.sin(a1) * 0.8, { taper: Math.cos(a1) / Math.cos(a0), smooth: true }); } A.prism(ngon(x, z, 1.5, 8), y + rr * 0.75, y + rr * 0.75 + 16, { taper: 0.1 }); }
    else { A.prism(chamfer(x, z, w * 0.7, d * 0.7, 5), top + 16, top + 50, { taper: 0.05 }); A.box(x, top + 45, z, 0.7, 25, 0.7); }
    return;
  }
  const shape = r();
  let fp = shape < 0.25 && style !== 'stone' && style !== 'fins' ? chamfer(x, z, w, d, Math.min(w, d) * 0.18) : rect(x, z, w, d);
  if (style === 'stone' && h > 80) {
    // setbacks and cornices
    const t1 = top - h * 0.3; st(t1 - y0); A.prism(fp, y0, t1);
    A.solid(wallC, tint * 1.1); A.box(x, t1 - 1.5, z, w + 1.6, 1.8, d + 1.6); A.box(x, y0, z, w + 1, 12, d + 1);
    st(top - t1); A.box(x, t1, z, w * 0.72, top - t1, d * 0.72);
    A.solid(wallC, tint * 1.1); A.box(x, top - 1.2, z, w * 0.72 + 1.4, 1.6, d * 0.72 + 1.4);
    if (near) for (let i = 0; i <= 6; i++) { const px = x - w / 2 + i * w / 6; for (const s of [-1, 1]) A.box(px, y0 + 12, z + s * d / 2, 0.9, t1 - y0 - 13, 0.8); }
    plant(x, z, w * 0.7, d * 0.7, top + 0.4); return;
  }
  if (h > 120 && shape > 0.6 && style !== 'fins') {
    const t1 = top - 20 - r() * 30; st(t1 - y0); A.prism(fp, y0, t1); st(top - t1); A.prism(rect(x, z, w * 0.7, d * 0.7), t1, top);
    plant(x, z, w * 0.7, d * 0.7, top); return;
  }
  if ((style === 'teal' || style === 'dark') && shape > 0.45 && h > 100) {
    A.prism(fp, y0, top); A.solid(STYLES[style][1], 1.6); A.prism(fp, top, top + 14, { taper: 0.55 }); return;
  }
  A.prism(fp, y0, top);
  if (style === 'fins' && near) {
    A.solid(wallC, tint);
    const nx = Math.round(w / 3), nz = Math.round(d / 3);
    for (let i = 0; i <= nx; i++) for (const s of [-1, 1]) A.box(x - w / 2 + i * w / nx, y0, z + s * (d / 2 + 0.3), 0.45, h + 1.5, 0.9);
    for (let i = 1; i < nz; i++) for (const s of [-1, 1]) A.box(x + s * (w / 2 + 0.3), y0, z - d / 2 + i * d / nz, 0.9, h + 1.5, 0.45);
    for (let y = y0 + 38; y < top - 10; y += 38) A.box(x, y, z, w + 1.2, 1.2, d + 1.2);
  }
  if (style === 'bands' && near) { A.solid(wallC, tint); for (let y = y0 + 3.7 * 2; y < top - 2; y += 3.7) A.box(x, y - 0.5, z, w + 0.8, 0.5, d + 0.8); }
  if (near && h > 60) { A.solid(0x55585a); A.box(x, y0, z, w + 6, 8, d + 6); }
  if (fp.length === 4) plant(x, z, w, d, top);
  if (h > 150 && r() < 0.5) { A.solid(0x444444); A.box(x + w * 0.2, top, z, 0.6, 20 + r() * 15, 0.6); }
}

// The government tower around the office.
export const TOWER = { x0: -22, x1: 22, z0: -6.2, z1: 34, top: AIR.tower.top };
function govTower(A, hole) {
  const { x0, x1, z0, z1, top } = TOWER, y0 = AIR.street, cx = 0, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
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
  A.solid(0x444a4e);
  for (let x = x0; x <= x1 + 0.01; x += 1.6 * 1.0) {
    const inHole = hole && x > O.x0 - 0.6 && x < O.corr.x1 + 0.6;
    if (inHole) { A.box(x, y0, z0 - 0.25, 0.5, -1.3 - y0, 0.6); A.box(x, O.cove + 0.4, z0 - 0.25, 0.5, top - O.cove - 0.4, 0.6); }
    else A.box(x, y0, z0 - 0.25, 0.5, top - y0, 0.6);
    A.box(x, y0, z1 + 0.25, 0.5, top - y0, 0.6);
  }
  for (let z = z0; z <= z1; z += 1.6) for (const s of [-1, 1]) A.box(s * (x1 + 0.25), y0, z, 0.6, top - y0, 0.5);
  A.style('gov', 0.61, 120);
  for (const s of [-1, 1]) { A.box(s * (x1 + 5), y0, cz + 4, 10, 118, d - 12); A.box(s * (x1 + 3), y0, cz + 6, 6, 140, d - 22); }
  A.box(0, y0, z1 + 6, w - 8, 100, 12);
  A.solid(0x4a4e52); A.box(0, y0, cz, w + 24, 14, d + 20);
}

function groundMat(U) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uGrid: { value: new THREE.Vector4(GX, GZ, PITCH, BLOCK) } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `${NOISE}${SKYFN} uniform vec4 uGrid; uniform vec3 uOff; uniform float uTime; varying vec3 vW;
      float shore(float x){ float q=(x+330.)/170.; return -760.+330.*exp(-q*q)+40.*sin(x/130.); }
      void main(){
        vec2 p = (vW-uOff).xz; vec3 V = normalize(cameraPosition-vW); float dist=length(cameraPosition-vW);
        float sh = shore(p.x); vec3 col; float sun = max(uSun.y,0.);
        vec3 light = mix(uTop,uHor,.5)*0.7 + uSunC*sun*1.2;
        bool farS = p.y < sh - 520. - 150.*sin(p.x/300.);
        if (p.y < sh && !farS) {
          vec2 q = p*0.08; float n = vn(q+uTime*0.3)+vn(q*3.1-uTime*0.4)*0.5;
          vec3 N = normalize(vec3((n-.75)*0.12, 1., (vn(q*1.7+5.)-.5)*0.12));
          vec3 R = reflect(-V,N); float fr = 0.1+0.9*pow(1.-max(dot(N,V),0.),5.);
          col = mix(vec3(0.03,0.07,0.07), skyCol(R), fr) + uSunC*pow(max(dot(R,uSun),0.),120.)*3.;
        } else if (farS || length(p-vec2(0.,-150.))>900.) {
          float n = fbm(p*0.004); float blk = step(0.5, h1(floor(p/40.)));
          col = mix(vec3(0.10,0.13,0.08), vec3(0.28,0.25,0.21), smoothstep(0.4,0.6,n))*(0.8+0.3*blk)*light;
        } else {
          vec2 g = mod(p-uGrid.xy, uGrid.z); vec2 inb = step(g, vec2(uGrid.w));
          float block = inb.x*inb.y;
          vec3 road = vec3(0.06,0.065,0.065)*(0.8+0.4*vn(p*0.5)), walk = vec3(0.17,0.17,0.16)*(0.8+0.4*vn(p*0.3));
          walk = mix(walk, vec3(0.05,0.09,0.04), smoothstep(0.62,0.7,vn(p*0.05))*0.8);
          float mid = uGrid.w + (uGrid.z-uGrid.w)*0.5;
          float lane = (1.-block)*max(step(abs(g.x-mid),0.25)*step(0.5,fract(p.y/8.))*inb.y, step(abs(g.y-mid),0.25)*step(0.5,fract(p.x/8.))*inb.x);
          float zebra = (1.-block)*max(step(abs(g.y-uGrid.w-2.),1.5)*inb.x, step(abs(g.x-uGrid.w-2.),1.5)*inb.y)*step(0.5,fract((p.x+p.y)/1.6));
          col = mix(road, walk, block); col = mix(col, vec3(0.5), max(lane,zebra)*0.6*(1.-smoothstep(200.,600.,dist)));
          // traffic
          float dirn = sign(g.x-mid); float laneI = floor((g.x-uGrid.w)/5.5);
          float t = (p.y*dirn + uTime*(8.+h1(vec2(laneI,floor((p.x-uGrid.x)/uGrid.z)))*6.))/14.;
          float car = step(0.6,h1(vec2(floor(t),laneI+floor((p.x-uGrid.x)/uGrid.z)*7.)))*step(fract(t),0.32)*step(abs(fract((g.x-uGrid.w)/5.5)-.5),0.18)*inb.y*(1.-inb.x);
          float dir2 = sign(g.y-mid); float lane2 = floor((g.y-uGrid.w)/5.5); float row = floor((p.y-uGrid.y)/uGrid.z);
          float t2 = (p.x*dir2 + uTime*(8.+h1(vec2(lane2,row))*6.))/14.;
          float car2 = step(0.6,h1(vec2(floor(t2),lane2+row*7.)))*step(fract(t2),0.32)*step(abs(fract((g.y-uGrid.w)/5.5)-.5),0.18)*inb.x*(1.-inb.y);
          col = mix(col, mix(vec3(0.1), vec3(0.6,0.6,0.55), h1(vec2(floor(t+t2),3.))), max(car,car2));
          col *= light*0.75;
        }
        col = fogged(col, vW);
        ${OUT}
      }`,
  });
}

export function skyDome(U) {
  const m = new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); gl_Position = p.xyww; }',
    fragmentShader: `${NOISE}${SKYFN} uniform float uTime; varying vec3 vD;
      void main(){ vec3 d = normalize(vD); vec3 col = skyCol(d);
        if (d.y > 0.) { vec2 uv = d.xz/(d.y+0.08)*1.3 + vec2(uTime*0.004, 0.);
          float c = fbm(uv); float c2 = fbm(uv*2.7+3.);
          float cov = smoothstep(0.42, 0.78, c*0.8+c2*0.3);
          vec3 cc = mix(uHor*1.08, uTop*0.72, smoothstep(0.5,0.85,c)) + uSunC*pow(max(dot(d,uSun),0.),5.)*0.35;
          col = mix(col, cc, cov*smoothstep(0.,0.18,d.y)*0.85); }
        // far hills on the horizon
        float az = atan(d.z, d.x);
        float hill = 0.012 + 0.03*fbm(vec2(cos(az), sin(az))*3.+7.) ;
        col = mix(col, mix(uHaze, uTop*0.6, 0.45), smoothstep(hill+0.002, hill-0.002, d.y)*0.8);
        ${OUT}
      }`,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), m); s.frustumCulled = false; s.renderOrder = -10; s.userData.noAO = true; s.userData.sky = true;
  return s;
}

const SIGNS = ['HALVORSEN', 'KESTREL', 'MERIDIAN', 'ARDENT'];
function sign(i, b) {
  const t = canvasTex(512, 96, (x, w, h) => { x.clearRect(0, 0, w, h); x.fillStyle = i === 3 ? '#e04030' : '#f0f4ec'; x.font = `700 64px ${i % 2 ? 'Georgia, serif' : 'Arial, sans-serif'}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(SIGNS[i], w / 2, h / 2 + 4, w - 20); });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(b.w * 0.8, b.w * 0.15), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, color: new THREE.Color(1.3, 1.3, 1.3) }));
  // face the origin
  if (Math.abs(b.x) > Math.abs(b.z) * 1.2) { const s = -Math.sign(b.x); m.position.set(b.x + s * (b.w / 2 + 0.3), b.top - b.w * 0.1, b.z); m.rotation.y = s * Math.PI / 2; }
  else { const s = -Math.sign(b.z); m.position.set(b.x, b.top - b.w * 0.1, b.z + s * (b.d / 2 + 0.3)); m.rotation.y = s > 0 ? 0 : Math.PI; }
  return m;
}

const built = new Map();
// o: {tower:'hole'|'full'|false, offset:[x,y,z], rotY, sun, fog, expo, sky}
export function makeCity(R, o = {}) {
  const detail = R.q.detail, key = `${o.tower}|${detail > 0}|${detail > 1}`;
  if (!built.has(key)) {
    const A = new Acc(), r = rng(77), list = city();
    for (const b of list) {
      const dc = Math.min(Math.hypot(b.x, b.z), Math.hypot(b.x - 30, b.z + 250), Math.hypot(b.x + 150, b.z + 70));
      if (detail === 0 && dc > 450 && !b.hero) continue;
      building(A, b, detail > 0 && (b.hero ? dc < 420 : dc < (detail > 1 ? 260 : 160)), r);
    }
    // infill on the blocks and suburbs beyond
    if (detail > 0) for (let i = 0; i < 500; i++) {
      const a = r() * 6.283, d = 700 + r() * 900, x = Math.cos(a) * d, z = -150 + Math.sin(a) * d;
      const sh = shore(x); if (z < sh + 20 && z > sh - 700) continue; if (Math.hypot(x, z + 150) < 850) continue;
      A.style(r.pick(['low', 'low', 'grid', 'stone']), r(), 1e4, 0.7 + r() * 0.5); A.box(x, AIR.street, z, 15 + r() * 30, 8 + r() * r() * 50, 15 + r() * 30);
    }
    for (let i = -6; i <= 6; i++) for (let j = -8; j <= 4; j++) {
      const bx = GX + i * PITCH, bz = GZ + j * PITCH; if (bz < shore(bx + 32) + 10 || (i === 0 && j === 0)) continue;
      for (let k = 0; k < 3; k++) {
        const x = bx + 8 + r() * 48, z = bz + (k % 2 ? 6 : 58), w = 10 + r() * 10, h = 8 + r() * 14, s = r();
        if (Math.abs(x - 40) < 30 && z < -340 && z > -490) continue;
        A.style(s < 0.5 ? 'low' : 'stone', s, h, 0.7 + s * 0.5); A.box(x, AIR.street, z, w, h, 10);
      }
    }
    // distant hills
    if (o.tower) govTower(A, o.tower === 'hole');
    built.set(key, A.geo());
  }
  const U = uniforms(o), grp = new THREE.Group();
  const mesh = new THREE.Mesh(built.get(key), facadeMat(U, detail)); mesh.matrixAutoUpdate = false; grp.add(mesh);
  const gg = new THREE.PlaneGeometry(5000, 5000); gg.rotateX(-Math.PI / 2); gg.translate(0, AIR.street, -150);
  grp.add(new THREE.Mesh(gg, groundMat(U)));
  if (detail > 0) for (const b of city()) if (b.sign !== undefined) grp.add(sign(b.sign, b));
  // a tower crane on the skyline
  const crane = new THREE.Group(), cm = new THREE.MeshStandardMaterial({ color: 0x9a9070, roughness: 0.8, emissive: 0x404840 });
  const bx = (w, h, d, x, y, z) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g; };
  crane.add(new THREE.Mesh(mergeGeometries([bx(2, 160, 2, 0, 80, 0), bx(60, 1.6, 1.6, 15, 160, 0), bx(1.5, 10, 1.5, 0, 165, 0), bx(5, 4, 3, -12, 158, 0), bx(0.2, 30, 0.2, 35, 145, 0)]), cm));
  crane.position.set(-230, AIR.street, -330); crane.rotation.y = 0.5; grp.add(crane);
  if (o.offset) { grp.position.fromArray(o.offset); U.uOff.value.fromArray(o.offset); }
  const root = new THREE.Group(); root.add(grp);
  if (o.sky ?? bare(R)) root.add(skyDome(U));
  root.userData.U = U; root.userData.inner = grp;
  root.userData.update = dt => { U.uTime.value += dt; };
  root.traverse(c => { c.castShadow = false; c.receiveShadow = false; c.userData.noShadow = true; });
  return root;
}

// Daylight for exterior sets. Only the stand-in renderer needs it.
export function daylight(R, root, city, o = {}) {
  if (!bare(R)) return stage(R, root);
  const U = city.userData.U, d = U.uSun.value;
  const env = envFrom(R, 'sky' + (o.key || ''), ({ scene }) => {
    const dome = skyDome(U); dome.material.vertexShader = 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }'; scene.add(dome);
    const g = new THREE.Mesh(new THREE.CircleGeometry(90, 24), new THREE.MeshBasicMaterial({ color: 0x4a524c })); g.rotation.x = -Math.PI / 2; g.position.y = -12; scene.add(g);
  });
  return stage(R, root, { env, envK: o.envK ?? 0.9, hemi: o.hemi ?? 0.35, sky: 0xd8e8e0, ground: 0x50584e, bg: SKY.hor, sun: { dir: d.toArray(), k: o.k ?? 2.6, color: SKY.sun, at: o.at, ext: o.ext ?? 26 } });
}
// Expose the facade builder so set views can add matching towers.
export function towers(city, fn) {
  const A = new Acc(); fn(A, { rect, chamfer, ngon, building: (b, near, r) => building(A, b, near, r) });
  const m = new THREE.Mesh(A.geo(), city.userData.inner.children[0].material); m.userData.noShadow = true; return m;
}
export const GLSL = { NOISE, SKYFN, OUT };
