// Meshes for the cross-sections of bodies in R^n.
import { THREE } from './kit.js';
import { rng } from './util.js';

// Outline of a rounded rectangle centred on the origin, counter-clockwise in (x, z).
export function outline(hw, hh, r, seg = 5, step = 1.5) {
  const pts = [];
  const cs = [[hw - r, hh - r, 0], [-hw + r, hh - r, 1], [-hw + r, -hh + r, 2], [hw - r, -hh + r, 3]];
  for (let c = 0; c < 4; c++) {
    const [cx, cz, q] = cs[c];
    for (let i = 0; i <= seg; i++) { const a = (q + i / seg) * Math.PI / 2; pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r, Math.cos(a), Math.sin(a)]); }
    const [nx, nz, nq] = cs[(c + 1) % 4], a = nq * Math.PI / 2, a0 = (q + 1) * Math.PI / 2;
    const x0 = cx + Math.cos(a0) * r, z0 = cz + Math.sin(a0) * r, x1 = nx + Math.cos(a) * r, z1 = nz + Math.sin(a) * r;
    const n = Math.floor(Math.hypot(x1 - x0, z1 - z0) / step);
    for (let i = 1; i < n; i++) pts.push([x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n, Math.cos(a0), Math.sin(a0)]);
  }
  return pts;
}

class Buf {
  constructor() { this.p = []; this.n = []; this.c = []; this.e = []; this.i = []; }
  v(x, y, z, nx, ny, nz, col, e = 0, kind = 0) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.c.push(col.r, col.g, col.b); this.e.push(e, kind); return this.p.length / 3 - 1; }
  // quad strip between two rings of equal length
  strip(a, b, n, flip) { for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (flip) this.i.push(a + i, b + i, a + j, a + j, b + i, b + j); else this.i.push(a + i, a + j, b + i, a + j, b + j, b + i); } }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('edge', new THREE.Float32BufferAttribute(this.e, 2));
    g.setIndex(this.i); g.computeBoundingSphere();
    return g;
  }
}
const C = (h) => new THREE.Color(h);

// Rings run counter-clockwise seen from above in (x,z) which is clockwise in
// three's view from +y... winding is fixed up by `strip`'s flip flag.
function ring(b, o, inset, y, ny, nr, col, e, kind, jit) {
  const s = b.p.length / 3;
  o.forEach((q, i) => {
    let x = q[0] - q[2] * inset, z = q[1] - q[3] * inset, yy = y;
    if (jit) [x, yy, z] = jit(x, yy, z, i);
    const l = Math.hypot(nr, ny) || 1;
    b.v(x, yy, z, q[2] * nr / l, ny / l, q[3] * nr / l, typeof col === 'function' ? col(i) : col, e, kind);
  });
  return s;
}

export function islandGeo(body, th, o = {}) {
  const { hw, hh, r } = body, R = rng(body.seed);
  const b = new Buf(), ol = outline(hw, hh, r), n = ol.length;
  const top = C(o.top ?? th.top), trim = C(th.trim), side = C(o.side ?? th.side), under = C(th.under);
  const bev = 0.22, depth = o.depth ?? 0.75;
  // cap
  const inner = Math.min(Math.max(r, 0.75), hw, hh);
  const c0 = b.v(0, 0, 0, 0, 1, 0, top, 4, 0);
  const r0 = ring(b, ol, inner, 0, 1, 0, top, inner, 0);
  const r1 = ring(b, ol, bev, 0, 1, 0, top, bev, 0);
  const r2 = ring(b, ol, 0.06, -0.07, 0.7, 0.7, top, 0.06, 0);
  const r3 = ring(b, ol, 0, -bev, 0.1, 1, trim, 0, 0);
  for (let i = 0; i < n; i++) b.i.push(c0, r0 + (i + 1) % n, r0 + i);
  b.strip(r0, r1, n); b.strip(r1, r2, n); b.strip(r2, r3, n);
  // lip and flank
  const s0 = ring(b, ol, 0, -bev, 0, 1, side, 0, 1);
  const s1 = ring(b, ol, 0.02, -depth * 0.55, 0, 1, side, 0.5, 1);
  const s2 = ring(b, ol, 0.18, -depth, -0.5, 1, side.clone().lerp(under, 0.5), 1, 1);
  b.strip(s0, s1, n); b.strip(s1, s2, n);
  // underside
  const m = Math.min(hw, hh), D = (o.under ?? Math.min(4.2, 1.2 + m * 0.75)) * (0.85 + R() * 0.3);
  const ph = R() * 9, amp = 0.12 + R() * 0.1;
  const wob = (k, s) => (x, y, z, i) => { const a = Math.atan2(z, x); const w = 1 + Math.sin(a * 3 + ph + k) * amp + Math.sin(a * 7 + ph * 2) * amp * 0.5; return [x * s * w, y + Math.sin(a * 5 + ph + k * 2) * 0.18 * k, z * s * w]; };
  let prev = ring(b, ol, 0.18, -depth, -0.4, 1, under.clone().lerp(side, 0.5), 0, 2);
  [[0.86, 0.3], [0.62, 0.58], [0.36, 0.8], [0.14, 0.95]].forEach(([s, d], k) => {
    const col = under.clone().lerp(side, 0.35 * (1 - d)).multiplyScalar(1 - k * 0.1);
    const rr = ring(b, ol, 0.18, -depth - D * d, -0.45 - k * 0.12, 1, col, d, 2, wob(k + 1, s));
    b.strip(prev, rr, n); prev = rr;
  });
  const tip = b.v((R() - 0.5) * hw * 0.3, -depth - D * 1.08, (R() - 0.5) * hh * 0.3, 0, -1, 0, under.clone().multiplyScalar(0.6), 1, 2);
  for (let i = 0; i < n; i++) b.i.push(prev + i, prev + (i + 1) % n, tip);
  return b.geo();
}

export function wallGeo(body, th, H = 1.7) {
  const { hw, hh, r } = body;
  const b = new Buf(), ol = outline(hw, hh, r, 4, 1), n = ol.length;
  const a = C(th.wall), d = C(th.wall2).multiplyScalar(0.8), t = C(th.wall).lerp(C('#ffffff'), 0.12);
  const r0 = ring(b, ol, -0.04, -0.05, 0, 1, d, 0, 3), r1 = ring(b, ol, 0, H * 0.5, 0, 1, d.clone().lerp(a, 0.6), 0.5, 3), r2 = ring(b, ol, 0.03, H - 0.25, 0.1, 1, a, 0.9, 3);
  const r3 = ring(b, ol, 0.12, H - 0.07, 0.7, 0.7, t, 1, 4), r4 = ring(b, ol, Math.min(0.3, r), H, 1, 0, t, 1, 4);
  b.strip(r1, r0, n); b.strip(r2, r1, n); b.strip(r3, r2, n); b.strip(r4, r3, n);
  const c = b.v(0, H + 0.04, 0, 0, 1, 0, t, 1, 4);
  for (let i = 0; i < n; i++) b.i.push(c, r4 + (i + 1) % n, r4 + i);
  return b.geo();
}

// Flat slab for slices seen from outside. The rim is computed per pixel.
export function ghostGeo(body, wall) {
  const b = new Buf(), ol = outline(body.hw, body.hh, body.r, 4, 4), n = ol.length, w = C('#ffffff');
  const H = wall ? 1.3 : 0, D = 0.5;
  const c = b.v(0, H, 0, 0, 1, 0, w, 0, 0);
  const r1 = ring(b, ol, 0, H, 1, 0, w, 0, 0);
  for (let i = 0; i < n; i++) b.i.push(c, r1 + (i + 1) % n, r1 + i);
  const s0 = ring(b, ol, 0, H, 0, 1, w, 0, 1), s1 = ring(b, ol, 0, wall ? 0 : -D, 0, 1, w, 1, 1);
  b.strip(s0, s1, n);
  return b.geo();
}

export function floorMaterial(th, U, extra = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uTop2: { value: C(th.top2) }, uTrim: { value: C(th.trim) }, uPat: { value: th.pat }, uThin: { value: 0 }, uThinC: { value: C('#ffffff') }, uAxisC: { value: C(th.wall) }, ...extra },
    vertexShader: `
      attribute vec2 edge; attribute vec3 color; varying vec3 vC; varying vec3 vN; varying vec3 vW; varying vec2 vE; varying vec3 vL;
      void main(){ vC=color; vE=edge; vL=position; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `
      uniform vec3 uTop2, uTrim, uSun, uSunC, uAmb, uRimC, uFog, uGlowC, uHero; uniform float uTime, uHigh, uPat, uGlow, uThin; uniform vec3 uThinC, uAxisC;
      varying vec3 vC; varying vec3 vN; varying vec3 vW; varying vec2 vE; varying vec3 vL;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      void main(){
        vec3 N = normalize(vN), col = vC; vec2 p = vW.xz; float kind = vE.y;
        if(kind < .5){
          float m = 0.;
          if(uPat < .5){ // 70s shag: nested rounded waves
            vec2 q = p*.55; float w = sin(q.x*2.+sin(q.y*1.7+uTime*.2*uHigh)*1.4)+sin(q.y*2.3+sin(q.x*1.3)*1.2);
            m = smoothstep(.35,.5,sin(w*2.6)*.5+.5)*.8; m = mix(m, .4, .25); col *= .95+.1*n(p*14.);
          } else if(uPat < 1.5){ // meadow
            m = smoothstep(.42,.62,n(p*.7)*.7+n(p*2.1)*.3); col *= .93+.12*n(p*9.);
            vec2 g=floor(p*3.); col = mix(col, uTrim, step(.985,h(g))*smoothstep(.3,.1,length(fract(p*3.)-.5))*.8);
          } else if(uPat < 2.5){ // car park slabs
            vec2 g = abs(fract(p*.5)-.5); m = step(.5,h(floor(p*.5)))*.45; float l = smoothstep(.475,.49,max(g.x,g.y)); col = mix(col,uTop2,m); m=0.; col *= 1.-l*.25; col *= .94+.1*n(p*6.);
          } else if(uPat < 3.5){ // checker lino
            vec2 q = mat2(.7071,.7071,-.7071,.7071)*p*.75; vec2 f=fract(q); float c = mod(floor(q.x)+floor(q.y),2.);
            vec2 fw = fwidth(q); m = c*.55; float l = smoothstep(.0,.04+fw.x,min(min(f.x,f.y),min(1.-f.x,1.-f.y))); col *= .9+.1*l;
          } else if(uPat < 4.5){ // craters
            m = smoothstep(.4,.7,n(p*.5))*.7; vec2 g=floor(p*.45), f=fract(p*.45)-.5; float rr=.15+.2*h(g); float d=length(f+(vec2(h(g+1.),h(g+2.))-.5)*.3);
            if(h(g+5.)>.45){ col *= 1.-.16*smoothstep(rr,rr-.05,d); col *= 1.+.12*smoothstep(.06,0.,abs(d-rr)); }
          } else { // deco fans
            vec2 q=p*.6; float r=length(q); float a=atan(q.y,q.x); m = smoothstep(.4,.6,sin(r*5.-uTime*.5*uHigh+sin(a*8.)*0.8)*.5+.5)*.6;
          }
          col = mix(col, uTop2, m);
          // lifted: slow rainbow tide across the floor
          float tide = sin(length(vW.xz-uHero.xz)*.9 - uTime*3.)*.5+.5;
          col += uGlowC*tide*tide*.10*uHigh;
          float rim = smoothstep(.42,.0,vE.x); col = mix(col, uTrim, rim*.55);
          
        } else if(kind < 1.5){
          float band = step(.5,fract(vL.y*3.2+n(vW.xz*.8+vW.y)*.25)); col *= .9+.14*band;
          col = mix(col, uTrim, smoothstep(.34,.26,-vL.y)*.0);
        } else if(kind < 2.5){
          col *= .82+.3*n(vec2(atan(vL.z,vL.x)*6., vL.y*2.5));
          col += uRimC*pow(vE.x,3.)*.25;
        } else if(kind < 3.5){
          // walls: bold diagonal hazard courses so they read as solid
          vec2 bq = vec2((vW.x+vW.z)*1.1, vL.y*2.2); bq.x += floor(bq.y)*.5; vec2 bf=fract(bq);
          float mortar = smoothstep(.0,.08,min(min(bf.x,1.-bf.x)*.6,min(bf.y,1.-bf.y)*.45)*2.);
          col *= (.72+.28*mortar)*(.9+.2*h(floor(bq)));
          col *= .62+.38*smoothstep(0.,.7,vL.y);
        } else { col *= .9+.1*n(p*5.); col = mix(col, uAxisC, .75*step(.55,fract((vW.x+vW.z)*.8))); }
        if(kind>2.5 && uThin>.01){ // about to melt away in the foreseen slice
          float ch = step(.5, fract((vW.x+vW.z)*1.2 - vW.y*1.2 - uTime*1.2));
          col = mix(col, uThinC*(.75+.5*ch), .7*uThin);
        }
        float d = max(dot(N,uSun),0.); d = d*.75+.25*smoothstep(.2,.5,d);
        vec3 lit = col*(uAmb*(.62+.38*N.y*.5+.19) + uSunC*d*.78);
        vec3 V = normalize(cameraPosition-vW); float fr = pow(1.-max(dot(N,V),0.),3.);
        lit += uRimC*fr*(kind<.5?.25:.6);
        // contact shade under the hero
        if(kind<.5){ float s=length(vW.xz-uHero.xz); lit *= .55+.45*smoothstep(.25,1.05,s+uHero.y*.3); }
        lit += uGlowC*uGlow*(kind<.5?.10:.25);
        if(kind>2.5) lit += uThinC*uThin*(.12+.12*sin(uTime*6.));
        float fog = smoothstep(30.,95.,length(cameraPosition-vW));
        gl_FragColor = vec4(mix(lit,uFog,fog*.7),1.);
        #include <colorspace_fragment>
      }`,
  });
}

export function ghostMaterial(body) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uC: { value: C('#ffffff') }, uA: { value: 0.5 }, uTime: { value: 0 }, uHot: { value: 0 }, uFill: { value: 1 }, uBox: { value: new THREE.Vector3(body.hw, body.hh, body.r) } },
    vertexShader: `attribute vec2 edge; varying vec2 vE; varying vec3 vW; varying vec2 vL; void main(){ vE=edge; vL=position.xz; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform vec3 uC, uBox; uniform float uA, uTime, uHot, uFill; varying vec2 vE; varying vec3 vW; varying vec2 vL;
      void main(){
        float a; vec3 c=uC;
        if(vE.y<.5){
          vec2 q=abs(vL)-uBox.xy+uBox.z; float d=-(length(max(q,0.))+min(max(q.x,q.y),0.)-uBox.z);
          float rim=smoothstep(.32,.12,d), halo=smoothstep(1.6,0.,d);
          vec2 g2=abs(fract(vW.xz*.5)-.5); float g=smoothstep(.47,.5,max(g2.x,g2.y));
          float scan=smoothstep(.6,1.,sin((vW.x-vW.z)*.8-uTime*2.5)*.5+.5);
          a = (.20+.12*uHot)*uFill + g*.18*uFill + halo*.22 + scan*.10*uHot + rim*.8;
          c=mix(c,vec3(1.),rim*.5);
        } else a = mix(.55,.08,vE.x)*(.4+.6*uFill);
        gl_FragColor=vec4(c,min(1.,a)*uA);
        #include <colorspace_fragment>
      }`,
  });
}
