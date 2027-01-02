// A night city for backdrops: varied towers on a street grid, sparse lit windows, aerial haze and street glow.
// Everything is one draw call for buildings and one for lights.
import { THREE, rng, lerp, clamp, glows, gain } from './kit.js';

const VS = `attribute vec4 info; attribute vec2 face; varying vec4 vI; varying vec2 vF; varying vec3 vW; varying vec3 vN;
void main(){ vI=info; vF=face; vW=position; vN=normal; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`;
const FS = `uniform float k, ground, fogK, litK, time; uniform vec3 fogC, glowC, bodyC, moon;
varying vec4 vI; varying vec2 vF; varying vec3 vW; varying vec3 vN;
float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){
  float seed=vI.x, style=vI.y, lit=vI.z, top=vI.w;
  vec3 n=normalize(vN); float dist=length(vW-cameraPosition); float hgt=vW.y-ground;
  float side=.55+.45*max(dot(n,moon),0.);
  vec3 col=bodyC*side*(.6+.8*h(vec2(seed,1.)));
  // Street light washing up the lower storeys.
  col+=glowC*.05*exp(-hgt/14.);
  if(abs(n.y)<.5 && style<9.){
    vec2 bay = style<.5? vec2(3.,3.6) : style<1.5? vec2(1.8,3.8) : style<2.5? vec2(2.6,3.4) : vec2(4.,4.);
    vec2 win = style<.5? vec2(.5,.55) : style<1.5? vec2(.85,.7) : style<2.5? vec2(.42,.62) : vec2(.95,.4);
    vec2 g=vec2(vF.x,hgt)/bay, id=floor(g), f=fract(g);
    vec2 fw=fwidth(g); float aa=clamp(max(fw.x,fw.y),0.,1.);
    vec2 e=abs(f-.5)-win*.5; float m=1.-smoothstep(-fw.x*.5-.01,fw.x*.5+.01,max(e.x,e.y));
    float row=h(vec2(id.y,seed)), clus=h(floor(id/vec2(4.,1.))+seed*7.);
    float p=lit*(.25+1.6*clus*clus)*(style>.5&&style<1.5? (.2+2.*step(.72,row)) : 1.);
    float r=h(id+seed*13.1+n.x*3.+n.z*5.);
    float on=step(r,p)*step(vW.y,top-1.5)*step(4.,hgt);
    float t=h(id*1.7+seed), pick=h(vec2(seed,9.));
    vec3 warm=vec3(1.,.62,.3), white=vec3(.95,.9,.75), cool=vec3(.55,.85,1.), green=vec3(.5,1.,.75);
    vec3 wc = pick<.45? mix(warm,white,t*.7) : pick<.75? mix(cool,white,t) : mix(green,white,t*.6);
    if(t>.93) wc=vec3(1.,.25,.2);
    float b=(.25+1.1*pow(h(id+seed+4.2),2.))*litK;
    // Interior falloff inside each pane.
    float inner=.65+.5*f.y;
    vec3 glass=col*.55+fogC*.25*step(.5,style)*step(style,1.5);
    vec3 near=mix(col, mix(glass, wc*b*inner, on), m);
    vec3 far=mix(col, wc*litK*.55, clamp(lit*win.x*win.y*.8,0.,.3)*step(vW.y,top-1.5));
    col=mix(near,far,smoothstep(.35,1.,aa));
    // Lit crowns on some towers.
    if(h(vec2(seed,3.))>.8 && vW.y>top-6. && top-ground>90.) col+=mix(vec3(1.,.8,.5),vec3(.4,.9,.9),step(.9,h(vec2(seed,3.))))*.12*litK*(.4+.6*step(.5,fract(vF.x/2.)));
  }
  float fog=1.-exp(-dist*fogK);
  vec3 fc=mix(fogC, glowC*.16, exp(-max(hgt,0.)/30.)*.8);
  col=mix(col,fc,clamp(fog,0.,.92));
  gl_FragColor=vec4(col*k,1.);
}`;

// o: { cx, cz, y (ground), r0, r1, cell, skip(x,z), height(x,z,r), blocks:[[x,z,w,d,h]], seed, fog, lit, k, rot }
export function nightCity(ctx, o = {}) {
  const { cx = 0, cz = 0, y = -30, r0 = 80, r1 = 900, cell = 70, seed = 3, lit = 0.16 } = o, r = rng(seed), det = ctx.q.detail;
  const P = [], N = [], I = [], F = [], X = []; let n = 0;
  const lights = [], beacons = [];
  const quad = (a, b, c, d, nrm, w, info) => { P.push(...a, ...b, ...c, ...d); for (let i = 0; i < 4; i++) { N.push(...nrm); I.push(...info); } F.push(0, 0, w, 0, w, 0, 0, 0); X.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4; };
  const prism = (pts, y0, y1, info, taper = 1) => {
    const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length, mz = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    const up = pts.map(([x, z]) => [mx + (x - mx) * taper, mz + (z - mz) * taper]);
    for (let i = 0; i < pts.length; i++) {
      const A = pts[i], B = pts[(i + 1) % pts.length], A2 = up[i], B2 = up[(i + 1) % pts.length], dx = B[0] - A[0], dz = B[1] - A[1], l = Math.hypot(dx, dz);
      quad([A[0], y0, A[1]], [B[0], y0, B[1]], [B2[0], y1, B2[1]], [A2[0], y1, A2[1]], [-dz / l, 0, dx / l], l, info);
    }
    const s = n; for (const [x, z] of up) { P.push(x, y1, z); N.push(0, 1, 0); I.push(info[0], 9, 0, info[3]); F.push(0, 0); }
    for (let i = 1; i < up.length - 1; i++) X.push(s, s + i, s + i + 1); n += up.length;
  };
  // Footprints run so that outward normals face away from the centre.
  const rect = (x, z, w, d, a = 0) => [[-w, d], [w, d], [w, -d], [-w, -d]].map(([u, v]) => [x + (u * Math.cos(a) + v * Math.sin(a)) / 2, z + (-u * Math.sin(a) + v * Math.cos(a)) / 2]);
  const oct = (x, z, rad, k = 8) => Array.from({ length: k }, (_, i) => [x + Math.cos(-i / k * 6.283) * rad, z + Math.sin(-i / k * 6.283) * rad]);
  const tower = (x, z, w, d, h, a = 0) => {
    const sd = Math.floor(r() * 900) + 1, tall = h > 90, style = tall ? [1, 1, 0, 3, 2][(r() * 5) | 0] : [0, 2, 2, 3][(r() * 4) | 0];
    const l = lit * (r() < 0.25 ? 0.15 : 0.4 + r() * 1.5), top = y + h, info = [sd, style, l, top], kind = r();
    if (tall && kind < 0.3) { // setbacks
      prism(rect(x, z, w, d, a), y, y + h * 0.55, [sd, style, l, y + h * 0.55 + 2]); prism(rect(x, z, w * 0.72, d * 0.72, a), y + h * 0.55, y + h * 0.82, [sd, style, l, y + h * 0.82 + 2]); prism(rect(x, z, w * 0.45, d * 0.45, a), y + h * 0.82, top, info);
    } else if (tall && kind < 0.45) prism(oct(x, z, Math.min(w, d) * 0.55), y, top, info);
    else if (tall && kind < 0.6) { prism(rect(x, z, w, d, a), y, top - 14, info); prism(rect(x, z, w, d, a), top - 14, top + 6, [sd, 9, 0, top], 0.15); }
    else if (tall && kind < 0.75) { prism(rect(x, z, w * 1.3, d * 1.3, a), y, y + 18, [sd, 3, l * 1.5, y + 20]); prism(rect(x, z, w * 0.8, d * 0.8, a), y + 18, top, info, 0.85); }
    else prism(rect(x, z, w, d, a), y, top, info);
    if (!tall || kind >= 0.75) { // plant room
      const pw = w * (0.2 + r() * 0.25); prism(rect(x + (r() - 0.5) * w * 0.4, z + (r() - 0.5) * d * 0.4, pw, pw, a), top, top + 3 + r() * 5, [sd, 9, 0, top]);
    }
    if (h > 130) { const mh = 15 + r() * 35; prism(rect(x, z, 1.2, 1.2), top, top + mh, [sd, 9, 0, top], 0.3); beacons.push([x, top + mh, z, 2.2, 0xff2010, 1.5]); if (r() < 0.5) beacons.push([x, top + mh * 0.5, z, 1.6, 0xff2010, 1]); }
    else if (r() < 0.12) lights.push([x, top + 2, z, 1.2, r() < 0.5 ? 0x40e0d0 : 0xff5040, 0.8]);
  };
  for (const [x, z, w, d, h, a] of o.blocks || []) tower(x, z, w, d, h, a);
  const C = cell * (det ? 1 : 1.5), R = det ? r1 : r1 * 0.7, cores = o.cores || [[cx + 300, cz + 500, 260], [cx - 450, cz + 150, 200]];
  for (let gx = -R; gx <= R; gx += C) for (let gz = -R; gz <= R; gz += C) {
    const x = cx + gx, z = cz + gz, d = Math.hypot(gx, gz); if (d > R || d < r0 || o.skip?.(x, z)) continue;
    let core = 0; for (const [kx, kz, kr] of cores) core = Math.max(core, Math.exp(-((x - kx) ** 2 + (z - kz) ** 2) / (kr * kr)));
    const parts = r() < 0.5 && core < 0.4 ? 2 : 1;
    for (let i = 0; i < parts; i++) {
      const w = (C - 18) / parts * (0.6 + r() * 0.35), dd = (C - 18) * (0.5 + r() * 0.45), px = x + (parts > 1 ? (i - 0.5) * (C - 18) / 2 : 0);
      let h = 14 + r() ** 2 * 40 + core * (50 + r() * 230) * (r() < 0.55 ? 1 : 0.15); if (r() < 0.02) h += 60 + r() * 80;
      if (o.height) h = o.height(px, z, h);
      tower(px, z, w, dd, h, o.rot || 0);
    }
    // Street lights and traffic along the grid.
    if (d < R * 0.9) for (let i = 0; i < (det ? 7 : 2); i++) {
      const along = (r() - 0.5) * C, ax = r() < 0.5, lx = ax ? x + along : x + C / 2, lz = ax ? z + C / 2 : z + along, t = r();
      lights.push([lx, y + (r() < 0.3 ? 10 + r() * 25 : 6), lz, 1.8, t < 0.6 ? 0xffa850 : t < 0.8 ? 0xfff0d8 : t < 0.92 ? 0xff3020 : 0x50e0c0, 0.7 + r() * 0.8]);
    }
  }
  // Ground plane.
  const G = R * 1.2; quad([cx - G, y, cz + G], [cx + G, y, cz + G], [cx + G, y, cz - G], [cx - G, y, cz - G], [0, 1, 0], 1, [1, 9, 0, y]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('info', new THREE.Float32BufferAttribute(I, 4)); g.setAttribute('face', new THREE.Float32BufferAttribute(F, 2)); g.setIndex(X);
  const U = { k: { value: 1 }, ground: { value: y }, fogK: { value: o.fog ?? 0.0016 }, litK: { value: o.glow ?? 1 }, time: { value: 0 }, fogC: { value: new THREE.Color(o.fogColor ?? 0x1a2a26) }, glowC: { value: new THREE.Color(o.glowColor ?? 0xffa860) }, bodyC: { value: new THREE.Color(o.body ?? 0x0c1212) }, moon: { value: new THREE.Vector3(-0.5, 0.6, -0.6).normalize() } };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, vertexShader: VS, fragmentShader: FS }));
  mesh.frustumCulled = false; mesh.userData.noGI = mesh.userData.noAO = true;
  const grp = new THREE.Group(); grp.add(mesh);
  const L = glows(lights, { fog: (o.fog ?? 0.0016) * 0.7 }), B = glows(beacons.length ? beacons : [[0, -999, 0, 0.01, 0]], { twinkle: 0.9, fog: 0.0006 });
  grp.add(L, B);
  const K = o.k ?? 1;
  // Compensated against the set's steady exposure: the city fills the frame, and following the live meter would make the two chase each other.
  mesh.onBeforeRender = () => { const e = (ctx.R.steadyExposure ? 1 / ctx.R.steadyExposure : gain(ctx.R)) * K; U.k.value = e; L.material.uniforms.k.value = e * 0.8; B.material.uniforms.k.value = e; };
  grp.userData.tick = t => { B.material.uniforms.t.value = t * 0.5; };
  grp.userData.uniforms = U;
  ctx.root.add(grp);
  return grp;
}
