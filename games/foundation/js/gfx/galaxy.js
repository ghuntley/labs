// The living map: a layered spiral galaxy, political territories, lanes and traffic.
import * as THREE from './three.js';
import { tex, U, GLSL, fsMat } from './core.js';
import { SECTORS, EDGES, N_SECTORS as N, rng, armAngle } from '../../core/galaxy.js';
import { T } from '../../core/tuning.js';

const EXT = 120, MAPN = 512;
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

// Nearest-sector lookup with organic borders, computed once.
let CELLS;
function cells() {
  if (CELLS) return CELLS;
  const n = MAPN, a = new Uint8Array(n * n), b = new Uint8Array(n * n), e = new Uint8Array(n * n), f = new Uint8Array(n * n);
  const G = 16, bins = Array.from({ length: G * G }, () => []);
  const bi = v => Math.max(0, Math.min(G - 1, Math.floor((v + EXT) / (2 * EXT) * G)));
  for (const s of SECTORS) for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const x = bi(s.x) + i, y = bi(s.z) + j; if (x >= 0 && y >= 0 && x < G && y < G) bins[y * G + x].push(s); }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let wx = (x + 0.5) / n * 2 * EXT - EXT, wz = (y + 0.5) / n * 2 * EXT - EXT;
    const k = y * n + x, list = bins[bi(wz) * G + bi(wx)];
    wx += Math.sin(wz * 0.31 + wx * 0.12) * 1.1 + Math.sin(wz * 0.9 + 1.3) * 0.4; wz += Math.sin(wx * 0.27 + 2.1) * 1.1 + Math.sin(wx * 0.8 + wz * 0.5) * 0.4;
    let d1 = 1e9, d2 = 1e9, i1 = 0, i2 = 0;
    for (const s of list) { const d = (s.x - wx) ** 2 + (s.z - wz) ** 2; if (d < d1) { d2 = d1; i2 = i1; d1 = d; i1 = s.i; } else if (d < d2) { d2 = d; i2 = s.i; } }
    d1 = Math.sqrt(d1); d2 = Math.sqrt(d2);
    a[k] = i1; b[k] = i2; e[k] = Math.min(255, (d2 - d1) * 40); const rr = Math.hypot(wx, wz); f[k] = Math.max(0, Math.min(255, Math.min((17 - d1) * 30, (106 - rr) * 40)));
  }
  return CELLS = { a, b, e, f };
}

export const SKY = `
uniform sampler2D tSky; uniform mat4 uInv; uniform vec3 uCam; uniform float uSky; uniform mat3 uSkyRot; uniform vec4 uSun; uniform vec3 uSunCol; uniform vec4 uNeb;
void main(){
  vec4 p=uInv*vec4(vUv*2.-1.,1.,1.); vec3 d=normalize(p.xyz/p.w-uCam);
  vec3 s=uSkyRot*d; vec2 uv=equirect(s);
  vec3 c=texture2D(tSky,uv).rgb; c=(c*c*1.6+c*.12)*uSky;
  if(uNeb.w>0.){ float n=max(dot(d,normalize(uNeb.xyz)),0.); c+=vec3(.25,.4,.9)*pow(n,6.)*uNeb.w*(.4+luma(c)*6.); c+=vec3(.8,.4,.3)*pow(max(dot(d,normalize(-uNeb.zyx)),0.),8.)*uNeb.w*.5*(.3+luma(c)*6.); }
  if(uSun.w>0.){ float m=max(dot(d,uSun.xyz),0.); c+=uSunCol*uSun.w*(smoothstep(.99985,.99995,m)*40.+pow(m,900.)*6.+pow(m,90.)*.5+pow(m,8.)*.06); }
  gl_FragColor=vec4(c,1.);
}`;
export function skyPass(tSky) {
  return fsMat(SKY, { tSky: U(tSky), uInv: U(new THREE.Matrix4()), uCam: U(new THREE.Vector3()), uSky: U(1), uSkyRot: U(new THREE.Matrix3()), uSun: U(new THREE.Vector4(0, 1, 0, 0)), uSunCol: U(new THREE.Color(1, .9, .8)), uNeb: U(new THREE.Vector4(0, 1, 0, 0)) });
}
const _m = new THREE.Matrix4();
export function aimSky(mat, cam) { cam.updateMatrixWorld(); _m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert(); mat.uniforms.uInv.value.copy(_m); mat.uniforms.uCam.value.copy(cam.position); }

export class GalaxyView {
  constructor(gfx) {
    this.gfx = gfx; this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(45, 1, 0.5, 4000);
    this.view = { x: 0, z: 0, dist: 230, yaw: 0.4, pitch: 0.95 };
    this.goal = { ...this.view }; this.vel = { x: 0, z: 0 };
    this.time = 0; this.overlay = 1; this.mode = 'political'; this.sel = -1; this.hover = -1;
    this.ripples = []; this.offsetX = 0; this.offsetY = 0;
  }
  async load() {
    const [g, gm, sky, noise] = await Promise.all([tex('galaxy.webp', { srgb: false, aniso: 8 }), tex('galaxy_m.webp', { srgb: false }), tex('sky.webp'), tex('noise.webp', { srgb: false, repeat: true })]);
    this.t = { g, gm, sky, noise };
    g.flipY = false; g.needsUpdate = true; gm.flipY = false; gm.needsUpdate = true;
    this.sky = skyPass(sky); this.sky.uniforms.uSky.value = 0.35;
    this.sky.uniforms.uSkyRot.value.setFromMatrix4(new THREE.Matrix4().makeRotationX(1.1));
    const C = cells();
    this.pol = new Uint8Array(MAPN * MAPN * 4); this.polT = new THREE.DataTexture(this.pol, MAPN, MAPN); this.polT.magFilter = this.polT.minFilter = THREE.LinearFilter;
    const idd = new Uint8Array(MAPN * MAPN * 4); for (let i = 0; i < MAPN * MAPN; i++) { idd[i * 4] = C.e[i]; idd[i * 4 + 1] = C.f[i]; }
    this.edge = idd; this.edgeT = new THREE.DataTexture(idd, MAPN, MAPN); this.edgeT.magFilter = this.edgeT.minFilter = THREE.LinearFilter;
    this.build();
  }
  build() {
    const q = this.gfx.q, S = this.scene; S.clear();
    const plane = new THREE.PlaneGeometry(EXT * 2, EXT * 2).rotateX(-Math.PI / 2);
    this.U = { tG: U(this.t.g), tM: U(this.t.gm), tN: U(this.t.noise), tP: U(this.polT), tE: U(this.edgeT), uTime: U(0), uGain: U(1), uOver: U(1), uSel: U(new THREE.Vector3(0, 0, 0)) };
    const V = `varying vec2 vUv; varying vec3 vW; void main(){ vW=(modelMatrix*vec4(position,1.)).xyz; vUv=position.xz/${(EXT * 2).toFixed(1)}+.5; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`;
    const add = { blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide };
    const L = q.layers;
    for (let i = 0; i < L; i++) {
      const k = L === 1 ? 0 : i / (L - 1) * 2 - 1, w = L === 1 ? 1 : (1 - Math.abs(k) * 0.75);
      const m = new THREE.Mesh(plane, new THREE.ShaderMaterial({ ...add, uniforms: { ...this.U, uW: U(w), uK: U(k) }, vertexShader: V, fragmentShader: `${GLSL}
        uniform sampler2D tG,tM,tN; uniform float uW,uK,uGain; varying vec2 vUv; varying vec3 vW;
        void main(){ vec3 c=texture2D(tG,vUv).rgb; c=pow(c,vec3(2.2)); c=c/max(1.-c,.06);
          vec3 m=texture2D(tM,vUv).rgb;
          float r=length(vW.xz)/${EXT.toFixed(1)};
          // outer layers carry only the thick old disc
          float lay=abs(uK); c=mix(c, vec3(1.,.75,.5)*m.b*.5*smoothstep(.9,.1,r), lay);
          float n=texture2D(tN,vUv*6.).g; c*=.85+.3*n;
          gl_FragColor=vec4(c*uW*uGain,1.); }` }));
      m.position.y = k * 2.2; m.renderOrder = 1; S.add(m);
    }
    let tot = 0; for (let i = 0; i < L; i++) tot += L === 1 ? 1 : 1 - Math.abs(i / (L - 1) * 2 - 1) * 0.75;
    this.U.uGain.value = 1.25 / tot * (L > 1 ? 1.45 : 1);

    // bulge glow as a camera-facing volume impostor
    const glowM = new THREE.ShaderMaterial({ ...add, uniforms: { uS: U(46), uC: U(new THREE.Color(1, .72, .45)), uA: U(.35) },
      vertexShader: `uniform float uS; varying vec2 vP; void main(){ vP=position.xy; vec4 c=viewMatrix*modelMatrix*vec4(0,0,0,1); vec3 up=normalize((viewMatrix*vec4(0,1,0,0)).xyz); float fl=mix(.55,1.,abs(up.z)); c.xy+=position.xy*uS*vec2(1.,fl); gl_Position=projectionMatrix*c; }`,
      fragmentShader: `uniform vec3 uC; uniform float uA; varying vec2 vP; void main(){ float r=length(vP); float g=exp(-r*7.)*1.6+exp(-r*3.)*.25; g*=smoothstep(1.,.6,r); gl_FragColor=vec4(uC*g*uA,1.); }` });
    const bulge = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), glowM); bulge.frustumCulled = false; bulge.renderOrder = 2; S.add(bulge);

    // resolved stars
    const R = rng(99), n = q.stars, P = new Float32Array(n * 3), Cc = new Float32Array(n * 4);
    const gauss = () => (R() + R() + R() - 1.5) / 1.5;
    for (let i = 0; i < n; i++) {
      let r, a, y, col;
      const t = R();
      if (t < 0.62) { r = 12 + Math.pow(R(), 0.8) * 95; a = armAngle(r, Math.floor(R() * 4)) + gauss() * 0.35; y = gauss() * 2.5; col = R() < 0.06 ? [1, .4, .55] : [.6 + R() * .3, .75 + R() * .2, 1]; }
      else if (t < 0.85) { r = Math.abs(gauss()) * 110; a = R() * 6.283; y = gauss() * 4; col = [1, .85, .65]; }
      else if (t < 0.97) { r = Math.abs(gauss()) * 22; a = R() * 6.283; y = gauss() * 9; col = [1, .78, .55]; }
      else { r = 60 + R() * 200; a = R() * 6.283; y = gauss() * 80; col = [.8, .85, 1]; }
      P.set([r * Math.cos(a), y, r * Math.sin(a)], i * 3); Cc.set([...col, 0.3 + Math.pow(R(), 5) * 2.5], i * 4);
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(P, 3)); sg.setAttribute('col', new THREE.BufferAttribute(Cc, 4));
    this.starU = { uPx: U(1), uTime: this.U.uTime };
    const stars = new THREE.Points(sg, new THREE.ShaderMaterial({ ...add, uniforms: this.starU,
      vertexShader: `attribute vec4 col; uniform float uPx,uTime; varying vec3 vC; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; float s=col.a*260./-mv.z; float tw=.8+.2*sin(uTime*2.+position.x*13.+position.z*7.); gl_PointSize=clamp(s,1.5,6.)*uPx; vC=col.rgb*min(1.,s*.6)*tw*.9*smoothstep(4.,30.,-mv.z); }`,
      fragmentShader: `varying vec3 vC; void main(){ vec2 d=gl_PointCoord-.5; float a=max(0.,1.-dot(d,d)*4.); gl_FragColor=vec4(vC*a*a,1.); }` }));
    stars.frustumCulled = false; stars.renderOrder = 2; S.add(stars);

    // territories
    const pol = new THREE.Mesh(plane, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: this.U, vertexShader: V, fragmentShader: `${GLSL}
      uniform sampler2D tP,tE,tN; uniform float uOver,uTime; uniform vec3 uSel; varying vec2 vUv; varying vec3 vW;
      void main(){ vec4 p=texture2D(tP,vUv); vec4 e=texture2D(tE,vUv);
        float n=texture2D(tN,vUv*3.).r;
        float edge=smoothstep(.0,.6,e.g);
        float fill=p.a*edge;
        float rim=smoothstep(.0,.25,e.g)*smoothstep(.6,.25,e.g)*step(.01,p.a);
        float border=max(e.b*edge,rim*.18*p.a);
        float inner=max(e.a,(1.-smoothstep(.3,1.,e.g))*.35)*edge;
        vec3 c=p.rgb*p.rgb;
        float a=fill*(.04+.04*n)+inner*fill*.2;
        vec3 o=c*a*1.6 + c*border*1.1;
        float al=a*.8+border*.25;
        if(uSel.z>0.){ float d=length(vW.xz-uSel.xy); float ring=smoothstep(.25,0.,abs(d-3.2-.2*sin(uTime*4.))); o+=vec3(1.,.95,.8)*ring*1.5; }
        gl_FragColor=vec4(o*uOver,al*uOver); }` }));
    pol.position.y = 0.3; pol.renderOrder = 3; S.add(pol);

    // lanes
    const lp = new Float32Array(EDGES.length * 6), lc = new Float32Array(EDGES.length * 6);
    EDGES.forEach(([i, j], k) => { const A = SECTORS[i], B = SECTORS[j]; lp.set([A.x, A.y, A.z, B.x, B.y, B.z], k * 6); });
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(lp, 3)); lg.setAttribute('color', new THREE.BufferAttribute(lc, 3));
    this.lanes = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, ...add })); this.lanes.renderOrder = 4; this.lanes.frustumCulled = false; S.add(this.lanes);

    // sector markers
    const mp = new Float32Array(N * 3), mc = new Float32Array(N * 4);
    SECTORS.forEach((s, i) => mp.set([s.x, s.y, s.z], i * 3));
    const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(mp, 3)); mg.setAttribute('col', new THREE.BufferAttribute(mc, 4));
    this.markers = new THREE.Points(mg, new THREE.ShaderMaterial({ ...add, uniforms: { uPx: this.starU.uPx, uOver: this.U.uOver },
      vertexShader: `attribute vec4 col; uniform float uPx; varying vec3 vC; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; gl_PointSize=clamp(col.a*900./-mv.z,col.a*5.,col.a*22.)*uPx; vC=col.rgb; }`,
      fragmentShader: `uniform float uOver; varying vec3 vC; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=exp(-r*r*18.)*2.5+exp(-r*4.)*.5; gl_FragColor=vec4(vC*a*smoothstep(1.,.7,r)*max(uOver,.3),1.); }` }));
    this.markers.frustumCulled = false; this.markers.renderOrder = 5; S.add(this.markers);

    // traffic
    const tn = Math.round(q.ships * 8); this.traffic = Array.from({ length: tn }, () => ({ e: Math.floor(R() * EDGES.length), t: R(), v: 0.15 + R() * 0.3 }));
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tn * 3), 3)); tg.setAttribute('col', new THREE.BufferAttribute(new Float32Array(tn * 3), 3));
    this.tmesh = new THREE.Points(tg, new THREE.ShaderMaterial({ ...add, uniforms: { uPx: this.starU.uPx, uOver: this.U.uOver },
      vertexShader: `attribute vec3 col; uniform float uPx; varying vec3 vC; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; gl_PointSize=clamp(500./-mv.z,2.,7.)*uPx; vC=col; }`,
      fragmentShader: `uniform float uOver; varying vec3 vC; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vC*max(0.,1.-r)*2.*uOver,1.); }` }));
    this.tmesh.frustumCulled = false; this.tmesh.renderOrder = 5; S.add(this.tmesh);

    // ripples and route arcs
    this.fx = new THREE.Group(); S.add(this.fx);
    this.ringG = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.route = null; this.key = '';
    if (this.sim) this.sync(this.sim, true);
    if (this.routeIds) this.setRoute(this.routeIds);
  }

  colorOf(s, i) {
    if (this.mode === 'political') { const f = s.f[s.own[i]]; return f._rgb ||= hex(f.color); }
    const ramp = (v, a, b, c) => { v = Math.max(0, Math.min(1, v)); const [p, q, t] = v < .5 ? [a, b, v * 2] : [b, c, v * 2 - 1]; return p.map((x, k) => x + (q[k] - x) * t); };
    if (this.mode === 'tech') return ramp(s.tech[i], [120, 40, 30], [200, 160, 60], [80, 220, 255]);
    if (this.mode === 'unrest') return ramp(s.unrest[i] * 1.3, [40, 110, 90], [230, 170, 50], [255, 50, 50]);
    if (this.mode === 'influence') return ramp(s.own[i] === 1 ? 1 : s.infl[i], [30, 30, 50], [60, 120, 220], [120, 240, 255]);
    if (this.mode === 'wealth') return ramp(s.dev[i], [60, 40, 60], [150, 120, 60], [255, 220, 110]);
    if (this.mode === 'hold' && this.hold) return ramp(this.hold[i] / Math.max(1, this.holdN), [40, 20, 40], [200, 80, 170], [120, 240, 255]);
    return [128, 128, 128];
  }

  sync(s, force) {
    this.sim = s;
    if (!this.pol) return;
    let h = this.mode + s.f.map(f => f.on ? f.n : '').join();
    if (this.mode !== 'political') h += Math.floor(s.year / 5);
    else h += ':' + Math.floor(s.year / 10);
    if (h === this.key && !force) return;
    this.key = h;
    const C = cells(), col = SECTORS.map((_, i) => this.colorOf(s, i));
    const pol = this.mode === 'political';
    const str = SECTORS.map((_, i) => !pol ? 255 : s.own[i] === 1 ? 220 : s.own[i] === 0 ? 45 : s.own[i] === 8 ? 240 : s.own[i] < 8 ? 150 : 105);
    const P = this.pol, E = this.edge;
    for (let k = 0; k < MAPN * MAPN; k++) {
      const a = C.a[k], b = C.b[k], c = col[a], o = k * 4;
      P[o] = c[0]; P[o + 1] = c[1]; P[o + 2] = c[2]; P[o + 3] = str[a];
      const diff = s.own[a] !== s.own[b], e = C.e[k];
      E[o + 2] = diff && pol ? Math.max(0, 255 - e * 5) * (s.own[a] === 1 || s.own[a] === 8 || s.own[b] === 1 ? 0.9 : 0.4) : 0;
      E[o + 3] = diff && pol ? 255 - e : (pol && s.own[a] !== 1 ? s.infl[a] * 120 : 0);
    }
    this.polT.needsUpdate = this.edgeT.needsUpdate = true;
    const mc = this.markers.geometry.attributes.col;
    SECTORS.forEach((w, i) => { const c = col[i], cap = s.f[s.own[i]].cap === i; const k = 0.5 + s.tech[i] * 0.7; mc.setXYZW(i, c[0] / 255 * k + .15, c[1] / 255 * k + .15, c[2] / 255 * k + .15, (i < 2 ? 2.2 : cap ? 1.5 : w.named ? 1.2 : 0.7) * (0.7 + s.dev[i] * 0.5)); });
    mc.needsUpdate = true;
    const lc = this.lanes.geometry.attributes.color;
    EDGES.forEach(([i, j], k) => {
      const same = s.own[i] === s.own[j], f = s.own[i] === 1 || s.own[j] === 1;
      const w = same ? (s.own[i] === 1 ? 0.22 : 0.05) : f ? 0.12 + Math.min(s.infl[i], s.infl[j]) * 0.3 : 0.03;
      for (const [n, q] of [[0, i], [1, j]]) lc.setXYZ(k * 2 + n, col[q][0] / 255 * w * this.overlay, col[q][1] / 255 * w * this.overlay, col[q][2] / 255 * w * this.overlay);
    });
    lc.needsUpdate = true;
    this.cols = col;
  }

  ripple(i, color = '#7fe0ff', size = 10) {
    if (i < 0 || !this.fx) return;
    const w = SECTORS[i];
    const m = new THREE.Mesh(this.ringG, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uC: U(new THREE.Color(color)), uT: U(0) },
      vertexShader: `varying vec2 vP; void main(){ vP=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform vec3 uC; uniform float uT; varying vec2 vP; void main(){ float r=length(vP); float a=0.; for(int k=0;k<2;k++){ float t=clamp(uT*1.3-float(k)*.3,0.,1.); float R=1.-pow(1.-t,3.); a+=smoothstep(.05,0.,abs(r-R*.95))*(1.-t)*(1.-t); } a+=exp(-r*8.)*(1.-uT)*1.2; gl_FragColor=vec4(uC*a*1.3,1.); }` }));
    m.position.set(w.x, w.y + 0.5, w.z); m.scale.setScalar(size); m.renderOrder = 6; this.fx.add(m);
    this.ripples.push({ m, t: 0 });
    if (this.ripples.length > 16) this.killRipple(0);
  }
  killRipple(k) { const r = this.ripples[k]; this.fx.remove(r.m); r.m.material.dispose(); this.ripples.splice(k, 1); }

  setRoute(ids) {
    this.routeIds = ids;
    if (!this.fx) return;
    if (this.route) { this.fx.remove(this.route); this.route.geometry.dispose(); this.route.material.dispose(); this.route = null; }
    if (!ids || ids.length < 2) return;
    const pts = [];
    for (let k = 0; k < ids.length - 1; k++) {
      const A = SECTORS[ids[k]], B = SECTORS[ids[k + 1]], d = Math.hypot(A.x - B.x, A.z - B.z);
      for (let i = 0; i <= 24; i++) { const t = i / 24; pts.push(new THREE.Vector3(A.x + (B.x - A.x) * t, A.y + (B.y - A.y) * t + Math.sin(t * Math.PI) * d * 0.18, A.z + (B.z - A.z) * t)); }
    }
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, 0.35, 6);
    this.route = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { uTime: this.U.uTime, uN: U(pts.length / 6) },
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform float uTime,uN; varying vec2 vUv; void main(){ float p=fract(vUv.x*uN-uTime*.8); gl_FragColor=vec4(vec3(1.,.8,.45)*(.6+1.8*smoothstep(.5,1.,p)),1.); }` }));
    this.route.renderOrder = 6; this.fx.add(this.route);
  }

  // ---- camera
  flyTo(i, dist) { const w = SECTORS[i]; if (!w) return; this.goal.x = w.x; this.goal.z = w.z; if (dist) this.goal.dist = dist; this.vel.x = this.vel.z = 0; }
  frame(ids, pad = 1.6) {
    this.vel.x = this.vel.z = 0;
    const P = ids.map(i => SECTORS[i]); const xs = P.map(p => p.x), zs = P.map(p => p.z);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
    const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs), 20);
    const asp = Math.min(1, this.cam.aspect);
    Object.assign(this.goal, { x: cx, z: cz, dist: Math.max(50, Math.min(T.camMaxDist, span * pad / asp + 30)) });
  }
  home() { this.vel.x = this.vel.z = 0; const asp = this.cam.aspect; Object.assign(this.goal, { x: 0, z: 0, dist: asp < 1 ? Math.min(T.camMaxDist, 200 / Math.max(0.6, asp)) : 250, pitch: asp < 1 ? 1.15 : 0.95 }); }
  clampGoal() { const g = this.goal; g.dist = Math.max(T.camMinDist, Math.min(T.camMaxDist, g.dist)); g.pitch = Math.max(0.25, Math.min(1.5, g.pitch)); const r = Math.hypot(g.x, g.z); if (r > 120) { g.x *= 120 / r; g.z *= 120 / r; } }
  pan(dx, dy) {
    const k = this.view.dist * 0.0016 * (800 / Math.max(400, this.gfx.h)), c = Math.cos(this.view.yaw), s = Math.sin(this.view.yaw);
    const fy = dy / Math.max(0.5, Math.sin(this.view.pitch));
    const mx = -(dx * c + fy * s) * k, mz = -(-dx * s + fy * c) * k;
    this.goal.x += mx; this.goal.z += mz; this.view.x += mx; this.view.z += mz; this.clampGoal();
    return [mx, mz];
  }
  zoom(f) { this.goal.dist *= f; this.clampGoal(); }
  update(dt, snap) {
    this.time += dt;
    const v = this.view, g = this.goal;
    if (this.vel.x || this.vel.z) { g.x += this.vel.x * dt; g.z += this.vel.z * dt; const d = Math.exp(-T.camInertiaDecay * dt); this.vel.x *= d; this.vel.z *= d; if (Math.hypot(this.vel.x, this.vel.z) < 0.05) this.vel.x = this.vel.z = 0; this.clampGoal(); }
    const k = snap ? 1 : 1 - Math.exp(-T.camSmoothK * dt);
    for (const key of ['x', 'z', 'yaw', 'pitch']) v[key] += (g[key] - v[key]) * k;
    v.dist = Math.exp(Math.log(v.dist) + (Math.log(g.dist) - Math.log(v.dist)) * k);
    const cp = Math.cos(v.pitch);
    this.cam.position.set(v.x + Math.sin(v.yaw) * cp * v.dist, Math.sin(v.pitch) * v.dist, v.z + Math.cos(v.yaw) * cp * v.dist);
    this.cam.lookAt(v.x, 0, v.z);
    const { w, h } = this.gfx;
    this.cam.aspect = w / h;
    if (this.offsetX || this.offsetY) this.cam.setViewOffset(w, h, this.offsetX, this.offsetY, w, h); else this.cam.clearViewOffset();
    this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld();
    if (!this.U) return;
    this.U.uTime.value = this.time; this.U.uOver.value += (this.overlay - this.U.uOver.value) * (snap ? 1 : 1 - Math.exp(-5 * dt));
    this.starU.uPx.value = this.gfx.ph / Math.max(1, h) * Math.max(0.8, Math.min(1.4, h / 900));
    const s = SECTORS[this.sel]; this.U.uSel.value.set(s ? s.x : 0, s ? s.z : 0, s ? 1 : 0);
    for (let i = this.ripples.length - 1; i >= 0; i--) { const r = this.ripples[i]; r.t += dt / T.rippleSec; r.m.material.uniforms.uT.value = r.t; if (r.t >= 1) this.killRipple(i); }
    if (this.sim && this.cols) {
      const P = this.tmesh.geometry.attributes.position, C = this.tmesh.geometry.attributes.col, sim = this.sim;
      this.traffic.forEach((t, i) => {
        t.t += dt * t.v;
        if (t.t >= 1) { t.t = 0; t.e = (t.e * 7 + 13 + i) % EDGES.length; for (let n = 0; n < 4; n++) { const [a, b] = EDGES[t.e]; if (sim.own[a] === 1 || sim.tech[a] + sim.tech[b] > 1.3) break; t.e = (t.e * 31 + 7) % EDGES.length; } }
        const [a, b] = EDGES[t.e], A = SECTORS[a], B = SECTORS[b], u = i % 2 ? t.t : 1 - t.t;
        P.setXYZ(i, A.x + (B.x - A.x) * u, A.y + (B.y - A.y) * u + 0.4, A.z + (B.z - A.z) * u);
        const on = Math.sin(t.t * Math.PI) * (sim.own[a] === sim.own[b] ? 0.3 + sim.tech[a] : sim.own[a] === 1 || sim.own[b] === 1 ? 0.8 : 0.1);
        const c = this.cols[a]; C.setXYZ(i, (c[0] / 255 * .5 + .5) * on, (c[1] / 255 * .5 + .5) * on, (c[2] / 255 * .5 + .5) * on);
      });
      P.needsUpdate = C.needsUpdate = true;
    }
  }
  render() { aimSky(this.sky, this.cam); this.gfx.pass(this.sky, this.gfx.rt); this.gfx.draw(this.scene, this.cam); }

  project(i, out = {}) {
    const w = SECTORS[i]; _v.set(w.x, w.y, w.z).project(this.cam);
    out.x = (_v.x * .5 + .5) * this.gfx.w; out.y = (-_v.y * .5 + .5) * this.gfx.h; out.vis = _v.z < 1 && Math.abs(_v.x) < 1.1 && Math.abs(_v.y) < 1.1; return out;
  }
  pick(x, y, radius, prefer) {
    let best = -1, bd = radius * radius; const p = {};
    for (let i = 0; i < N; i++) {
      this.project(i, p); if (!p.vis) continue;
      let d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (prefer?.includes(i)) d *= 0.25; else if (SECTORS[i].named) d *= 0.7;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
}
const _v = new THREE.Vector3();
