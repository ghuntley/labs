// Four floating islands, each with its own sky, floor and props.
import * as THREE from 'three';
import { Kit, rbox, box, cyl, sph, hemi, ico, cone, tor, oct, kitMaterial, mesh, shared } from './kit.js';
import { ARENAS, BOUNDS, inside } from './arena.js';
import { rng } from './math.js';
import { T } from './tuning.js';

const H = Math.PI / 2;
export const THEMES = {
  garden: { sky: [0x2f7fe0, 0x9fd8ff, 0xffe9c9], cloud: [0xffffff, 0xb9c8ec], sun: 0xfff0d8, sunI: 2.5, sunDir: [-0.5, 1, 0.45], hemi: [0xcfe8ff, 0x6a7a50, 1.05], fog: 0xcfe6ff,
    floor: [0x5fae58, 0x55a352], line: 0xe9f7c8, rim: 0xe6d8b8, rock: [0xb08a68, 0x5a4a6a], accent: 0xffd23f, exposure: 0.92, bloom: 0.5, style: 0 },
  works: { sky: [0x1d2350, 0xc8607a, 0xffb36b], cloud: [0xffc9a0, 0x6a4a80], sun: 0xffd2a0, sunI: 2.6, sunDir: [0.6, 1, 0.35], hemi: [0xaab8ff, 0x4a3040, 1.35], fog: 0xb8708a,
    floor: [0x4a5068, 0x3c4158], line: 0x23263a, rim: 0x6a6f88, rock: [0x6a5468, 0x2a2238], accent: 0xffb02e, exposure: 1.1, bloom: 0.75, style: 1 },
  caldera: { sky: [0x1c4f9c, 0x7cc4f0, 0xe6f6ff], cloud: [0xf4fbff, 0x8aa6d8], sun: 0xfff4ec, sunI: 2.5, sunDir: [-0.4, 1, -0.5], hemi: [0xd8ecff, 0x505a80, 1.3], fog: 0xcfe8fa,
    floor: [0x6f7f9e, 0x5d6b8c], line: 0xdff4ff, rim: 0xeef6ff, rock: [0x5a6488, 0x262a48], accent: 0x59c8ff, exposure: 0.95, bloom: 0.6, style: 2 },
  prism: { sky: [0x070820, 0x2a1c66, 0x8a4fb0], cloud: [0x8a6ad0, 0x241a58], sun: 0xd8d0ff, sunI: 2.3, sunDir: [0.4, 1, 0.5], hemi: [0xa898ff, 0x30204a, 1.5], fog: 0x3a2a78,
    floor: [0x3a3470, 0x2e2a5e], line: 0xb89cff, rim: 0xd8b56a, rock: [0x4a3c88, 0x140e30], accent: 0xc08bff, exposure: 1.15, bloom: 0.9, style: 3 },
};

const NOISE = `
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+17.1; a*=.5; } return s; }`;

function skyDome(th) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { a: { value: new THREE.Color(th.sky[0]) }, b: { value: new THREE.Color(th.sky[1]) }, c: { value: new THREE.Color(th.sky[2]) }, sd: { value: new THREE.Vector3(th.sunDir[0], 0.25, -0.8).normalize() }, sc: { value: new THREE.Color(th.sun) }, stars: { value: th.style === 3 ? 1 : 0 }, uTime: shared.uTime },
    vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `uniform vec3 a,b,c,sd,sc; uniform float stars,uTime; varying vec3 vD; ${NOISE}
    void main(){ vec3 d=normalize(vD); float y=d.y;
      vec3 col=mix(c,b,smoothstep(-.05,.22,y)); col=mix(col,a,smoothstep(.15,.75,y)); col=mix(col,c*.8,smoothstep(0.,-.5,y));
      float s=max(dot(d,sd),0.); col+=sc*(pow(s,8.)*.25+pow(s,400.)*3.);
      if(stars>.5){ vec2 g=d.xz/(abs(d.y)+.35)*90.; vec2 i=floor(g); float r=h21(i); vec2 o=fract(g)-.5; col+=vec3(.9,.9,1.)*step(.93,r)*smoothstep(.18,0.,length(o))*(.6+.4*sin(uTime*2.+r*90.))*1.6;
        float n=fbm(d.xz*2.5+d.y*3.+uTime*.01); col+=mix(vec3(.5,.1,.6),vec3(.05,.4,.6),vn(d.xy*3.))*smoothstep(.45,.8,n)*.5; }
      gl_FragColor=vec4(col,1.); }`,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), m); s.frustumCulled = false; s.renderOrder = -10;
  return s;
}
function cloudSea(th, y, alpha, scale) {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { a: { value: new THREE.Color(th.cloud[0]) }, b: { value: new THREE.Color(th.cloud[1]) }, f: { value: new THREE.Color(th.sky[2]) }, uTime: shared.uTime, al: { value: alpha }, sc: { value: scale } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `uniform vec3 a,b,f; uniform float uTime,al,sc; varying vec3 vW; ${NOISE}
    void main(){ vec2 p=vW.xz*sc+vec2(uTime*.012,uTime*.004); float n=fbm(p*3.); float n2=fbm(p*3.+vec2(.12,.1));
      float d=smoothstep(.32,.72,n); vec3 col=mix(b,a,clamp(.55+(n-n2)*5.,0.,1.));
      float r=length(vW.xz); col=mix(col,f,smoothstep(60.,260.,r)*.8);
      gl_FragColor=vec4(col, (al>=1.? 1.: d*al)* (1.-smoothstep(220.,380.,r))); }`,
  });
  const g = new THREE.Mesh(new THREE.CircleGeometry(390, 48), m); g.rotation.x = -H; g.position.y = y; g.renderOrder = -5;
  return g;
}

function floorMat(th) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: th.style === 3 ? 0.45 : 0.85, metalness: th.style === 1 ? 0.3 : 0 });
  const u = { cA: { value: new THREE.Color(th.floor[0]) }, cB: { value: new THREE.Color(th.floor[1]) }, cL: { value: new THREE.Color(th.line) }, cAcc: { value: new THREE.Color(th.accent) }, uTime: shared.uTime, uPulse: { value: 0 } };
  m.userData.u = u;
  const body = [
    // 0 garden: mown checker lawn with flagstone ring
    `vec2 q=vW.xz; float n=fbm(q*.35); vec2 tl=floor((q+100.)/2.); float ck=mod(tl.x+tl.y,2.);
     col=mix(cA,cB,ck*.8)*(.8+.4*n); col*=.94+.12*vn(q*9.); col=mix(col,col*vec3(1.15,1.08,.8),smoothstep(.55,.75,fbm(q*.12+7.))*.6);
     float r=length(q); float ring=smoothstep(.12,.0,abs(r-5.)) + smoothstep(.08,0.,abs(r-5.6));
     float path=smoothstep(1.3,1.1,abs(q.y))*step(5.6,r)+smoothstep(1.3,1.1,abs(q.x))*step(5.6,r);
     vec2 st=q*1.1; float sd=h21(floor(st)); vec2 sf=abs(fract(st)-.5); float stone=smoothstep(.5,.42,max(sf.x,sf.y));
     col=mix(col, mix(vec3(.5,.42,.32),vec3(.66,.58,.45),sd)*(.72+.28*stone), clamp(path,0.,1.)*.8);
     col=mix(col,cL,clamp(ring,0.,1.)*.55); float ang=atan(q.y,q.x); col=mix(col,cL,step(r,4.6)*step(4.2,r)*step(.5,fract(ang*3.8197))*.35);`,
    // 1 works: riveted plates
    `vec2 q=vW.xz; vec2 g=(q+100.)/3.; vec2 i=floor(g), f=fract(g); float n=h21(i);
     col=mix(cA,cB,n)*(.85+.3*fbm(q*.8)); vec2 e=min(f,1.-f); float seam=smoothstep(.0,.025,min(e.x,e.y)); col=mix(cL,col,seam);
     vec2 rv=abs(f-.5); col+=.06*smoothstep(.03,.015,length(rv-.42));
     float hz=step(.5,fract((q.x+q.y)*.8)); float edge=smoothstep(10.6,10.7,abs(q.y)); col=mix(col,mix(vec3(.04),cAcc*.4,hz),edge*.6);
     col*= .92+.08*step(.5,fract(q.x*4.))*step(.7,n);`,
    // 2 caldera: frosted basalt tiles with warm and cold veins
    `vec2 q=vW.xz; vec2 g=q*.55; vec2 i=floor(g); float md=9., md2=9.; vec2 mc;
     for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 c=i+vec2(x,y); vec2 o=vec2(h21(c),h21(c+3.1)); float d=length(c+o-g); if(d<md){md2=md;md=d;mc=c;} else if(d<md2) md2=d; }
     float ed=md2-md; col=mix(cA,cB,h21(mc+1.7))*(.85+.3*fbm(q*.9)); col=mix(col*.62,col,smoothstep(.0,.07,ed));
     float snow=smoothstep(.6,.66,fbm(q*.22+3.)); col=mix(col,cL*.7,snow*.22);
     float side=smoothstep(-6.,10.,q.x+ (fbm(q*.2)-.5)*14.); float vein=smoothstep(.06,.0,ed)*smoothstep(.55,.7,fbm(q*.15+11.));
     emi=mix(vec3(.1,.5,1.),vec3(1.,.35,.05),side)*vein*(1.2+.5*sin(uTime*2.+q.x));`,
    // 3 prism: star chart inlay
    `vec2 q=vW.xz; float r=length(q), an=atan(q.y,q.x); col=mix(cA,cB,fbm(q*.3))*(.9+.2*h21(floor(q/2.5)));
     vec2 f=abs(fract(q/2.5)-.5); col*=.8+.2*smoothstep(.5,.48,max(f.x,f.y));
     float l=0.; for(int i=1;i<6;i++){ l+=smoothstep(.07,.02,abs(r-float(i)*3.2)); }
     l+=smoothstep(.05,.0,abs(fract(an/6.2832*12.+.5)-.5)*r*.52)*step(3.2,r)*.6;
     l+=smoothstep(.1,.03,abs(r-9.9))*step(.5,fract(an*11.46));
     col=mix(col,cL*.7,clamp(l,0.,1.)*.5); emi=cL*clamp(l,0.,1.)*(.12+.1*sin(uTime*1.5-r*.5));
     vec2 sg=q*1.5; float sr=h21(floor(sg)); emi+=vec3(.8,.8,1.)*step(.96,sr)*smoothstep(.08,0.,length(fract(sg)-.5))*(.5+.5*sin(uTime*3.+sr*50.));`,
  ][th.style];
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; uniform vec3 cA,cB,cL,cAcc; uniform float uTime,uPulse; ${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 col; vec3 emi=vec3(0.); { ${body} }\n diffuseColor.rgb=col;`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=emi + cAcc*uPulse*(.25+.2*sin(length(vW.xz)*1.2-uTime*8.));');
  };
  m.customProgramCacheKey = () => 'floor' + th.style;
  return m;
}

function padMesh(p, th) {
  const g = p.s === 'c' ? new THREE.CircleGeometry(p.r, 48) : new THREE.PlaneGeometry(p.w, p.h);
  g.rotateX(-H);
  const kind = { copper: 0, water: 1, ice: 2 }[p.mat];
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    uniforms: { uTime: shared.uTime, uOn: { value: 0 }, uLive: { value: 0 }, sz: { value: new THREE.Vector2(p.s === 'c' ? p.r : p.w / 2, p.s === 'c' ? p.r : p.h / 2) }, circ: { value: p.s === 'c' ? 1 : 0 } },
    vertexShader: 'varying vec2 vP; varying vec3 vW; void main(){ vP=position.xz; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `uniform float uTime,uOn,uLive,circ; uniform vec2 sz; varying vec2 vP; varying vec3 vW; ${NOISE}
    void main(){ float e = circ>.5 ? sz.x-length(vP) : min(sz.x-abs(vP.x), sz.y-abs(vP.y)); vec3 col; float a=1.;
    ${[
      `vec2 g=vW.xz*1.6; vec2 i=floor(g), f=fract(g); float r=h21(i); float tr = r<.5? smoothstep(.09,.04,abs(f.y-.5)) : smoothstep(.09,.04,abs(f.x-.5));
       tr=max(tr,smoothstep(.2,.14,length(f-.5))*step(.6,h21(i+4.)));
       col=mix(vec3(.13,.045,.025),vec3(.3,.11,.045),.35+.5*vn(vW.xz*vec2(1.,12.))); col=mix(col,vec3(.72,.3,.09),tr*.7);
       float rim=smoothstep(.28,.22,e); col=mix(col,vec3(.75,.36,.12),rim*.85); col*=.55+.45*smoothstep(0.,.08,e);
       float fl=.5+.5*sin((vW.x+vW.z)*2.-uTime*14.); col+=vec3(1.,.6,.15)*uLive*(tr*.9+.08)*(0.7+.3*sin(uTime*3.+vW.x));
       col+=mix(vec3(.3,.8,1.),vec3(1.,.95,.7),fl)*uOn*(.7+tr*2.5+rim);`,
      `float n=fbm(vW.xz*.9+uTime*.25); float c=abs(sin(n*12.+uTime)); col=mix(vec3(.03,.28,.5),vec3(.1,.6,.8),n); col+=vec3(.5,.9,1.)*smoothstep(.93,1.,c)*.35;
       col=mix(col,vec3(.85,.97,1.),smoothstep(.35,.05,e+(n-.5)*.3)*.8); a=.92*smoothstep(0.,.12,e);
       col+=vec3(.2,.6,.8)*uLive*.25; col+=mix(vec3(.3,.8,1.),vec3(1.),c)*uOn*2.;`,
      `float n=fbm(vW.xz*.7); float cr=smoothstep(.03,0.,abs(vn(vW.xz*1.3)-.5))+smoothstep(.02,0.,abs(vn(vW.xz*2.9+5.)-.5))*.6;
       float ee=e+(vn(vW.xz*.8)-.5)*.7; col=mix(vec3(.1,.36,.72),vec3(.3,.62,.92),n*.8+.2*smoothstep(3.,0.,e)); col+=cr*.22; float sh=smoothstep(.06,.0,abs(fract((vW.x*.8+vW.z*.6)*.16)-.5)-.02); col+=sh*.1;
       col=mix(col,vec3(.8,.93,1.),smoothstep(.22,.08,ee)*.8); a=.9*smoothstep(0.,.1,ee);`,
    ][kind]}
    gl_FragColor=vec4(col,a); }`,
  });
  const me = new THREE.Mesh(g, m); me.position.set(p.x, 0.02, p.z); me.renderOrder = 1;
  return me;
}

// ---------------------------------------------------------------- props
function tree(k, R, x, y, z, s, pal) {
  k.push(x, y, z, R() * 6, s);
  k.add(cyl(0.22, 0.38, 2.6, 7), 0x7a5238, { p: [0, 1.3, 0] });
  const c = pal[Math.floor(R() * pal.length)];
  for (let i = 0; i < 5; i++) { const a = i * 1.3, d = i ? 0.9 : 0; k.add(ico(i ? 1.05 : 1.5, 1), c[0], { p: [Math.cos(a) * d, 3.2 + (i ? R() * 0.5 : 0.9), Math.sin(a) * d], top: c[1], flat: true, jit: 0.12, glow: -1 }); }
  k.pop();
}
function pine(k, R, x, y, z, s) {
  k.push(x, y, z, R() * 6, s);
  k.add(cyl(0.2, 0.3, 1.2, 6), 0x5a4038, { p: [0, 0.6, 0] });
  for (let i = 0; i < 3; i++) { k.add(cone(1.5 - i * 0.38, 2.0, 8), 0x2f6f6a, { p: [0, 1.9 + i * 1.05, 0], flat: true, jit: 0.15 }); k.add(cone(0.95 - i * 0.24, 1.1, 8), 0xf4faff, { p: [0, 2.42 + i * 1.05, 0], flat: true }); }
  k.pop();
}
function crystal(k, R, x, y, z, s, col, glow = 0.8, n = 5) {
  k.push(x, y, z, R() * 6, s);
  for (let i = 0; i < n; i++) { const a = (i / n) * 6.28 + R(), t = i ? 0.5 : 0, h = i ? 1 + R() : 2.4; k.push(Math.cos(a) * 0.3 * (i ? 1 : 0), 0, Math.sin(a) * 0.3 * (i ? 1 : 0), -a, 1, 0, -t); k.add(cyl(0.28, 0.36, h, 6), col, { p: [0, h / 2, 0], glow: glow * 0.35, flat: true, jit: 0.3 }); k.add(cone(0.28, 0.6, 6), col, { p: [0, h + 0.3, 0], glow: glow * 0.7, flat: true, top: 0xffffff }); k.pop(); }
  k.pop();
}
function island(k, R, x, y, z, r, th, topCol) {
  k.add(cyl(r, r * 0.92, 1.2, 9), topCol, { p: [x, y - 0.6, z], flat: true });
  k.add(cone(r * 0.93, r * 1.7, 9), th.rock[1], { p: [x, y - 1.2 - r * 0.85, z], r: [Math.PI, R() * 3, 0], top: th.rock[1], flat: true, jit: 0.25 });
  k.add(cyl(r * 0.95, r * 0.7, r * 0.5, 9), th.rock[0], { p: [x, y - 1.2 - r * 0.25, z], flat: true, jit: 0.2 });
}

function shapeGeo(scale, y0, y1, jit = 0, R, taper = 1) {
  // prism following the arena outline
  const pos = [], n = BOUNDS.length, pts = [];
  for (let i = 0; i < n; i++) { const a = BOUNDS[i], b = BOUNDS[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.ceil(L / 3); for (let j = 0; j < m; j++) pts.push([a[0] + ((b[0] - a[0]) * j) / m, a[1] + ((b[1] - a[1]) * j) / m]); }
  const off = (p, s) => { const l = Math.hypot(p[0] / T.arenaHalfW, p[1] / T.arenaHalfD); return [p[0] + (p[0] / T.arenaHalfW / l) * s, p[1] + (p[1] / T.arenaHalfD / l) * s]; };
  const top = pts.map(p => off(p, scale)), bot = pts.map(p => { const q = off(p, scale); return [q[0] * taper + (R() - 0.5) * jit, q[1] * taper + (R() - 0.5) * jit]; });
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length, A = [top[i][0], y0, top[i][1]], B = [top[j][0], y0, top[j][1]], C = [bot[j][0], y1, bot[j][1]], D = [bot[i][0], y1, bot[i][1]];
    pos.push(...A, ...B, ...C, ...A, ...C, ...D);
    pos.push(0, y0, 0, ...B, ...A);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  return g;
}

export function buildScenery(id, quality) {
  const th = THEMES[id], a = ARENAS[id], R = rng(id.length * 977 + 5), grp = new THREE.Group();
  const out = { group: grp, theme: th, pads: [], anim: [], links: [] };
  grp.add(skyDome(th)); out.sky = grp.children[0];
  grp.add(cloudSea(th, -34, 1, 0.012));
  if (quality > 0) grp.add(cloudSea(th, -20, 0.75, 0.02));

  // floor
  const sh = new THREE.Shape(BOUNDS.map(p => new THREE.Vector2(p[0] * 1.04, -p[1] * 1.05)));
  const fg = new THREE.ShapeGeometry(sh); fg.rotateX(-H);
  const fm = floorMat(th); out.floor = fm;
  const floor = new THREE.Mesh(fg, fm); floor.receiveShadow = true; grp.add(floor);

  const k = new Kit(), soft = new Kit();
  // island body
  const lip = [0x5aa850, 0x555a72, 0xe8f2ff, 0x4a4090][th.style];
  k.add(shapeGeo(1.6, -0.02, -1.4, 0, R), lip, { flat: true });
  k.add(shapeGeo(1.6, -1.4, -5, 1.2, R, 0.93), th.rock[0], { flat: true, jit: 0.25, top: th.rock[0] });
  k.add(shapeGeo(0.4, -5, -11, 2.5, R, 0.68), th.rock[0], { flat: true, jit: 0.3 });
  k.add(shapeGeo(-3, -10.5, -24, 3, R, 0.12), th.rock[1], { flat: true, jit: 0.3 });

  // rim
  for (const e of a.edges) {
    const dx = e.x2 - e.x1, dz = e.z2 - e.z1, L = Math.hypot(dx, dz), ang = Math.atan2(dz, dx), nx = dz / L, nz = -dx / L;
    const front = (e.z1 + e.z2) / 2 > T.arenaHalfD - 3;
    const mx = (e.x1 + e.x2) / 2 + nx * 0.55, mz = (e.z1 + e.z2) / 2 + nz * 0.55, hgt = front ? 0.45 : 0.9;
    k.push(mx, 0, mz, -ang);
    k.add(rbox(L + 0.9, hgt, 1.0, 0.18), th.rim, { p: [0, hgt / 2 - 0.05, 0] });
    if (th.style === 1 || th.style === 3) k.add(box(L, 0.1, 0.12), th.accent, { p: [0, hgt * 0.55, 0.52], glow: 2.2 });
    if (th.style === 0) k.add(rbox(L + 0.9, 0.3, 1.15, 0.14), 0x58b04e, { p: [0, hgt, 0], jit: 0.1 });
    const n = Math.floor(L / 4);
    for (let i = 0; i <= n; i++) {
      const x = -L / 2 + (L * i) / Math.max(1, n);
      if (th.style === 2 && !front) k.add(cone(0.4, 1 + R(), 5), 0xbfeaff, { p: [x, hgt + 0.4, 0], flat: true, glow: 0.2 });
      if (th.style === 1) k.add(box(0.5, hgt + 0.2, 1.1), 0x2c2f42, { p: [x, hgt / 2, 0] });
      if (th.style === 3 && i < n) { k.add(cyl(0.12, 0.18, front ? 0.6 : 1.6, 6), th.rim, { p: [x, hgt + 0.4, 0] }); k.add(oct(0.22), th.accent, { p: [x, hgt + (front ? 0.95 : 1.45), 0], glow: 3 }); }
    }
    k.pop();
  }

  // obstacles
  for (const p of a.posts) {
    k.push(p.x, 0, p.z, R() * 3);
    const r = p.r;
    if (th.style === 0) { // lodestone monolith with moss and a floating magnet ring
      k.add(cyl(r * 1.02, r * 1.12, 0.5, 9), 0xd9ccb0, { p: [0, 0.25, 0], flat: true });
      k.add(cyl(r * 0.62, r * 0.9, 2.6, 7), 0x6c6488, { p: [0, 1.7, 0], flat: true, jit: 0.25, top: 0x9a90b8 });
      k.add(cone(r * 0.62, 0.9, 7), 0x9a90b8, { p: [0, 3.45, 0], flat: true, jit: 0.2 });
      k.add(tor(r * 0.86, 0.13, 6, 7), 0xff4a5a, { p: [0, 1.3, 0], r: [H, 0, 0], glow: 0.8 });
      k.add(tor(r * 0.76, 0.13, 6, 7), 0x3a80ff, { p: [0, 2.3, 0], r: [H, 0, 0], glow: 0.8 });
      for (let i = 0; i < 6; i++) k.add(ico(0.35, 0), 0x62b957, { p: [Math.cos(i) * r, 0.5, Math.sin(i * 1.7) * r], flat: true });
    } else if (th.style === 1) {
      k.add(cyl(r, r * 1.1, 0.6, 12), 0x2c2f42, { p: [0, 0.3, 0] });
      k.add(cyl(r * 0.4, r * 0.6, 3.4, 10), 0xb86a2c, { p: [0, 2, 0] });
      for (let i = 0; i < 5; i++) k.add(tor(r * (0.75 - i * 0.07), 0.12, 6, 18), 0xf0a050, { p: [0, 1 + i * 0.5, 0], r: [H, 0, 0] });
      k.add(sph(r * 0.6, 16, 12), 0x7ff6ff, { p: [0, 4.1, 0], glow: 2.5 });
    } else {
      k.add(cyl(r * 0.95, r * 1.1, 1.2, 7), 0x4a5070, { p: [0, 6 / 10, 0], flat: true, jit: 0.2 });
      k.pop(); crystal(k, R, p.x, 0.6, p.z, Math.min(1.25, r * 0.95), p.x > 3 ? 0xff6a2a : 0x3a9ae8, p.x > 3 ? 1.4 : 0.5, 6); k.push(0, 0, 0);
    }
    k.pop();
  }
  for (const w of a.walls) {
    const dx = w.x2 - w.x1, dz = w.z2 - w.z1, L = Math.hypot(dx, dz);
    k.push((w.x1 + w.x2) / 2, 0, (w.z1 + w.z2) / 2, -Math.atan2(dz, dx));
    if (w.kind === 'mirror') {
      k.add(box(L, 2.3, 0.16), 0x3a6ad8, { p: [0, 1.45, 0], glow: 0.5, top: 0xa8e8ff });
      k.add(box(L + 0.3, 0.22, 0.4), th.rim, { p: [0, 0.2, 0] }); k.add(box(L + 0.3, 0.18, 0.34), th.rim, { p: [0, 2.68, 0] });
      for (const s of [-1, 1]) { k.add(cyl(0.2, 0.26, 3.1, 8), th.rim, { p: [(s * L) / 2, 1.55, 0] }); k.add(oct(0.3), 0x9fe8ff, { p: [(s * L) / 2, 3.4, 0], glow: 3 }); }
      for (let i = 0; i < 4; i++) k.add(box(i % 2 ? 0.1 : 0.3, 1.9, 0.18), 0xdff6ff, { p: [-L / 2.6 + (i * L) / 4.2, 1.45, 0], r: [0, 0, 0.45], glow: 0.9 });
    } else {
      k.add(rbox(L + 0.8, 2.8, w.r * 2, 0.25), 0x1c1638, { p: [0, 1.4, 0], top: 0x3c3070 });
      for (let i = 0; i < 4; i++) k.add(box(0.5, 0.08, w.r * 2 + 0.04), 0x8a5cff, { p: [-L / 2 + 0.6 + (i * (L - 1.2)) / 3, 0.8 + (i % 2) * 1.1, 0], glow: 1.5 });
    }
    k.pop();
  }

  // backdrop ring of props, kept low or absent on the camera side
  const around = (n, dMin, dMax, f, allowFront = false) => {
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2 + R() * 0.2, d = dMin + R() * (dMax - dMin);
      const x = Math.cos(t) * (T.arenaHalfW + d), z = Math.sin(t) * (T.arenaHalfD + d);
      if (!allowFront && z > T.arenaHalfD - 2) continue;
      f(x, z, i);
    }
  };
  // outer terrace behind the rim for props to stand on
  const terr = [0x4f9e4c, 0x3e4258, 0xdcebfa, 0x2c2660][th.style];
  const shelf = (x, z, r) => island(k, R, x, -0.6, z, r, th, terr);

  if (th.style === 0) {
    const pals = [[[0x3f9a55, 0x9bdc6a]], [[0x2f8a60, 0x7fd08a]], [[0xe87aa0, 0xffc4d8]], [[0xe89a3a, 0xffd76a]]];
    around(16, 5, 9, (x, z, i) => { shelf(x, z, 4.5); tree(soft, R, x, -0.6, z, 1.3 + R() * 0.8, pals[i % 7 === 3 ? 2 : i % 5 === 1 ? 3 : i % 2]); });
    // the great lodestone: landmark magnet arch at the back
    k.push(0, -1, -T.arenaHalfD - 9);
    k.add(cyl(7, 8, 2, 10), 0xd9ccb0, { p: [0, 0, 0], flat: true });
    k.add(tor(5, 1.3, 10, 28, Math.PI), 0xe9e2d0, { p: [0, 9, 0] });
    for (const s of [-1, 1]) { k.add(cyl(1.3, 1.3, 6, 12), s < 0 ? 0xe8344a : 0x2f6bff, { p: [s * 5, 6, 0] }); k.add(cyl(1.36, 1.36, 1.6, 12), 0xf4f4f4, { p: [s * 5, 2.4, 0] }); }
    k.pop(); island(k, R, 0, -1.9, -T.arenaHalfD - 9, 8.5, th, terr);
    const fl = new Kit(); fl.add(oct(1.8), 0xffe066, { glow: 2.5, s: [1, 1.5, 1], flat: true }); for (let i = 0; i < 3; i++) fl.add(tor(2.8 + i * 0.5, 0.06, 4, 48), i % 2 ? 0x6ab0ff : 0xff7a8a, { r: [i, i * 0.7, 0], glow: 2 });
    const fmesh = new THREE.Mesh(fl.build(), kitMaterial()); fmesh.position.set(0, 5.5, -T.arenaHalfD - 9); grp.add(fmesh); out.anim.push(t => { fmesh.rotation.y = t * 0.5; fmesh.position.y = 5.5 + Math.sin(t) * 0.5; });
    // flowers and tufts along the edges
    const N = quality > 0 ? 260 : 80;
    for (let i = 0; i < N; i++) {
      const x = (R() * 2 - 1) * T.arenaHalfW, z = (R() * 2 - 1) * T.arenaHalfD;
      if (!inside(x, z, 0.2) || inside(x, z, 1.6 + R() * 1.5)) continue;
      if (R() < 0.6) for (let j = 0; j < 3; j++) soft.add(cone(0.07, 0.45, 3), 0x4c9a48, { p: [x + j * 0.1, 0.2, z + (j % 2) * 0.1], r: [(R() - 0.5) * 0.6, 0, (R() - 0.5) * 0.6], glow: -0.4, top: 0xa8e070 });
      else { soft.add(cyl(0.02, 0.02, 0.3, 3), 0x3f8a48, { p: [x, 0.15, z] }); soft.add(ico(0.11, 0), [0xffffff, 0xffd23f, 0xff8fb0, 0xb89cff][i % 4], { p: [x, 0.33, z], glow: -0.3 }); }
    }
  } else if (th.style === 1) {
    around(14, 5, 8, (x, z, i) => {
      shelf(x, z, 4.2); const h = 4 + R() * 8;
      if (i % 3 === 0) { k.add(cyl(1.1, 1.5, h + 4, 10), 0x7a4a50, { p: [x, h / 2, z], top: 0xb8705a }); for (let j = 1; j < 4; j++) k.add(cyl(1.56 - j * 0.1, 1.56 - j * 0.1, 0.4, 10), 0x2c2f42, { p: [x, j * h *0.3, z] }); k.add(cyl(1.0, 1.0, 0.3, 10), 0xff8a3a, { p: [x, h + 2.05, z], glow: 4 }); }
      else if (i % 3 === 1) { k.add(rbox(5, h * 0.7, 4, 0.3), 0x565a78, { p: [x, h * 0.35 - 0.6, z], r: [0, R(), 0] }); k.push(x, 0, z, 0.3); for (let j = 0; j < 3; j++) for (let l = 0; l < 3; l++) if (R() < 0.75) k.add(box(0.7, 0.6, 4.7), R() < 0.5 ? 0xffc060 : 0x60e0ff, { p: [-1.4 + l * 1.4, 0.6 + j * 1.2, 0], s: [1, 1, 1], glow: 1.6 }); k.pop(); }
      else { k.add(sph(2.4, 16, 12), 0xc9772e, { p: [x, 2.6, z], top: 0xffc080 }); k.add(tor(2.45, 0.15, 6, 24), 0x2c2f42, { p: [x, 2.6, z], r: [H, 0, 0] }); for (let j = 0; j < 4; j++) k.add(cyl(0.2, 0.2, 2, 6), 0x2c2f42, { p: [x + Math.cos(j * 1.57) * 1.6, 0.3, z + Math.sin(j * 1.57) * 1.6] }); }
    });
    // landmark: giant gears
    island(k, R, 0, -2, -T.arenaHalfD - 13, 10, th, terr);
    for (const [gx, gy, gr, sp] of [[-3, 8, 6, 0.3], [5.6, 4.5, 3.6, -0.5], [6, 12.5, 2.6, -0.7]]) {
      const gk = new Kit(); gk.add(tor(gr * 0.8, gr * 0.16, 6, 32), 0xd88a3a, { top: 0xffc070 });
      const n = Math.round(gr * 3); for (let i = 0; i < n; i++) { const an = (i / n) * 6.2832; gk.add(box(gr * 0.22, gr * 0.26, gr * 0.26), 0xd88a3a, { p: [Math.cos(an) * gr, Math.sin(an) * gr, 0], r: [0, 0, an] }); }
      for (let i = 0; i < 5; i++) gk.add(box(gr * 1.6, gr * 0.12, gr * 0.14), 0x8a5a3a, { r: [0, 0, (i / 5) * Math.PI] });
      gk.add(cyl(gr * 0.22, gr * 0.22, gr * 0.4, 12), 0x60e0ff, { r: [H, 0, 0], glow: 2 });
      const gm = new THREE.Mesh(gk.build(), kitMaterial({ metal: 0.4, rough: 0.4 })); gm.position.set(gx, gy, -T.arenaHalfD - 13 - (gr < 3 ? -1 : 0)); grp.add(gm); out.anim.push(t => { gm.rotation.z = t * sp; });
    }
    k.add(box(1.5, 12, 1.5), 0x2c2f42, { p: [-3, 3, -T.arenaHalfD - 14.2] }); k.add(box(1.2, 16, 1.2), 0x2c2f42, { p: [5.8, 5, -T.arenaHalfD - 14.2] });
  } else if (th.style === 2) {
    around(18, 4.5, 9, (x, z, i) => {
      shelf(x, z, 4.5);
      if (x > 6) { // ember side
        k.add(cone(3.2, 4 + R() * 5, 7), 0x3a3040, { p: [x, 1.8, z], flat: true, jit: 0.3, top: 0x6a4a50, r: [0, R() * 3, 0] });
        crystal(k, R, x + 1.5, -0.6, z + 2.4, 1.1, 0xff6a2a, 2.2, 4);
      } else if (i % 2) { pine(k, R, x, -0.6, z, 1.5 + R()); pine(k, R, x + 2, -0.6, z + 1.5, 1 + R() * 0.5); }
      else crystal(k, R, x, -0.6, z, 2 + R(), 0x4aa8f0, 0.5, 6);
    });
    // landmark: half volcano, half glacier
    const z0 = -T.arenaHalfD - 24;
    k.add(cyl(5, 20, 26, 11), 0x3a3350, { p: [12, 0, z0], flat: true, jit: 0.25, top: 0x5a4050 });
    k.add(cyl(4.6, 4.6, 0.5, 11), 0xff6a1a, { p: [12, 13, z0], glow: 5 });
    for (let i = 0; i < 5; i++) k.add(box(1.0, 16, 1.0), 0xff5a1a, { p: [12 + (i - 2) * 3.4, 5, z0 + 9.6 - Math.abs(i - 2) * 0.8], r: [-0.52, (i - 2) * 0.25, 0], glow: 3.5, order: 'YXZ' });
    k.add(cone(15, 34, 8), 0x7aa8e0, { p: [-14, 4, z0 - 2], flat: true, jit: 0.15, top: 0xffffff });
    k.add(cone(9, 22, 7), 0x8ab8e8, { p: [-27, -1, z0 + 6], flat: true, jit: 0.15, top: 0xffffff });
    k.add(cone(8, 18, 7), 0x4a4060, { p: [30, -2, z0 + 8], flat: true, jit: 0.2 });
  } else {
    around(14, 5, 10, (x, z, i) => {
      shelf(x, z, 3.6);
      if (i % 2) { const h = 5 + R() * 6; k.add(cyl(0.9, 1.3, h, 8), 0x4a4090, { p: [x, h / 2 - 0.6, z], top: 0x8a78d8 }); k.add(cyl(1.5, 1.5, 0.5, 8), th.rim, { p: [x, h - 0.6, z] }); k.add(oct(1.0), i % 4 === 1 ? 0x9fe8ff : 0xff9cf0, { p: [x, h + 1.2, z], glow: 2.5, s: [1, 1.5, 1], flat: true }); }
      else crystal(k, R, x, -0.6, z, 1.8 + R() * 0.6, 0xa070ff, 1.4, 5);
    });
    // landmark: armillary sphere around a ringed planet
    const z0 = -T.arenaHalfD - 26;
    const pk = new Kit(); pk.add(sph(7, 40, 24), 0x5a3cc8, { top: 0xff9ad0, glow: 0.35 }); pk.add(tor(11, 0.9, 4, 64), 0xffd8a0, { r: [H, 0, 0], s: [1, 1, 0.08], glow: 0.8 }); pk.add(tor(12.6, 0.4, 4, 64), 0xc0a0ff, { r: [H, 0, 0], s: [1, 1, 0.08], glow: 0.8 });
    const pm = new THREE.Mesh(pk.build(), kitMaterial({ rim: 1.2, rimColor: 0xffa0f0 })); pm.position.set(-16, 9, z0 - 8); pm.rotation.set(0.35, 0, 0.3); grp.add(pm);
    const arm = new THREE.Group(); arm.position.set(14, 8, z0 + 6); grp.add(arm);
    const am = kitMaterial({ metal: 0.5, rough: 0.35 });
    for (let i = 0; i < 3; i++) { const rk = new Kit(); rk.add(tor(7 - i * 1.4, 0.28, 6, 64), 0xe0b85a, { glow: 0.35 }); rk.add(sph(0.8, 12, 8), [0x6dffc4, 0xff7a8a, 0x7fd4ff][i], { p: [7 - i * 1.4, 0, 0], glow: 3 }); const rm = new THREE.Mesh(rk.build(), am); arm.add(rm); out.anim.push(t => { rm.rotation.set(t * (0.2 + i * 0.13) + i, t * (0.3 - i * 0.07), i); }); }
    const ck = new Kit(); ck.add(ico(1.8, 1), 0xffe0a0, { glow: 4, flat: true }); arm.add(new THREE.Mesh(ck.build(), am));
    out.anim.push(t => { pm.rotation.y = t * 0.03; });
  }
  // far islets
  for (let i = 0; i < (quality > 0 ? 12 : 6); i++) {
    const t = Math.PI * (0.95 + (i / 12) * 1.1) + R() * 0.1, d = 55 + R() * 50, x = Math.cos(t) * d * 1.2, z = Math.sin(t) * d, y = -8 + R() * 16, r = 4 + R() * 6;
    island(k, R, x, y, z, r, th, terr);
    if (th.style === 0) tree(soft, R, x, y, z, 2, [[0x3f9a55, 0x9bdc6a]]); else if (th.style === 2) k.add(cone(r * 0.6, r * 1.6, 6), 0xeaf4ff, { p: [x, y + r * 0.8, z], flat: true }); else k.add(oct(r * 0.35), th.accent, { p: [x, y + r * 0.6, z], glow: 2.5 });
  }
  // drifting rocks under the rim
  for (let i = 0; i < 14; i++) { const t = R() * 6.28, d = 1.15 + R() * 0.3; k.add(ico(0.5 + R() * 1.3, 0), th.rock[0], { p: [Math.cos(t) * T.arenaHalfW * d, -4 - R() * 9, Math.sin(t) * T.arenaHalfD * d], flat: true, jit: 0.3 }); }

  const sm = kitMaterial({ rough: 0.7, metal: th.style === 1 ? 0.25 : 0.05, rim: 0.25 });
  const solid = mesh(k.build(), sm, quality > 1, true); grp.add(solid);
  if (!soft.empty) grp.add(mesh(soft.build(), kitMaterial({ rough: 0.8, rim: 0.3, sway: 0.12 }), quality > 1, false));

  a.pads.forEach(p => { const m = padMesh(p, th); grp.add(m); out.pads.push(m); });
  // traces across links and gaps
  const linkMesh = (i, j, via) => {
    const A = a.pads[i], B = a.pads[j], mid = via || [(A.x + B.x) / 2, (A.z + B.z) / 2];
    const mat = new THREE.MeshBasicMaterial({ color: 0x8a4a20 });
    const g = new THREE.Group();
    for (const P of [A, B]) {
      const dx = P.x - mid[0], dz = P.z - mid[1], L = Math.hypot(dx, dz);
      for (const o of [-0.3, 0, 0.3]) { const s = new THREE.Mesh(new THREE.PlaneGeometry(L, 0.14), mat); s.rotation.set(-H, 0, -Math.atan2(dz, dx)); s.position.set(mid[0] + dx / 2 - (dz / L) * o, 0.015, mid[1] + dz / 2 + (dx / L) * o); s.renderOrder = 0; g.add(s); }
    }
    grp.add(g); return { a: i, b: j, mat };
  };
  if (th.style === 1) {
    a.gaps.forEach((g, i) => out.links.push({ ...linkMesh(g.a, g.b, [g.x, g.z]), gap: i }));
  }
  return out;
}
