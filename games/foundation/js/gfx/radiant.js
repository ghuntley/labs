// The Radiant: a non-map, three-dimensional projection of many possible futures.
import * as THREE from './three.js';
import { U, fsMat } from './core.js';
import { family, FAMILIES } from '../../core/project.js';
import { rng } from '../../core/galaxy.js';

const W = 120, H = 58, D = 26;
const add = { transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide };

// Seldon's intended course, for reference.
export const planCurve = y => y < 50 ? 0.006 : Math.min(1, 0.006 + 0.594 * Math.pow((y - 50) / 950, 1.2));

function ribbon(points, width) {
  // camera-agnostic crossed ribbon
  const n = points.length, pos = new Float32Array(n * 4 * 3), uv = new Float32Array(n * 4 * 2), idx = [];
  for (let i = 0; i < n; i++) {
    const p = points[i], t = i / (n - 1);
    const o = [[0, width, 0], [0, -width, 0], [0, 0, width], [0, 0, -width]];
    for (let k = 0; k < 4; k++) { pos.set([p.x + o[k][0], p.y + o[k][1], p.z + o[k][2]], (i * 4 + k) * 3); uv.set([t, k % 2 ? 1 : -1], (i * 4 + k) * 2); }
    if (i < n - 1) { const a = i * 4, b = a + 4; idx.push(a, a + 1, b, b, a + 1, b + 1, a + 2, a + 3, b + 2, b + 2, a + 3, b + 3); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
function smooth(arr, n, r = 1) { const o = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let k = -r; k <= r; k++) { const j = i + k; if (j >= 0 && j < n) { s += arr[j]; c++; } } o[i] = i === 0 ? arr[0] : s / c; } return o; }

export class RadiantView {
  constructor(gfx) {
    this.gfx = gfx; this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(42, 1, 1, 1000);
    this.time = 0; this.yaw = -0.3; this.pitch = 0.16; this.gyaw = -0.3; this.gpitch = 0.16; this.zoom = 1; this.gzoom = 1; this.reveal = 1; this.series = 'found'; this.cursor = -1; this.labels = [];
    this.offsetX = 0; this.offsetY = 0;
    this.bg = fsMat(`uniform float uTime,uAsp; uniform vec3 uTint;
      void main(){ vec2 p=(vUv-.5)*vec2(uAsp,1.); float r=length(p);
        vec3 c=mix(vec3(.016,.008,.012),vec3(.002,.002,.005),smoothstep(0.,.8,r))*uTint;
        float a=atan(p.y,p.x); float rings=smoothstep(.004,0.,abs(fract(r*6.-uTime*.02)-.5)-.495);
        float spokes=smoothstep(.02,0.,abs(fract(a*3.8197+uTime*.01)-.5)-.48)*smoothstep(.2,.5,r);
        c+=vec3(.6,.25,.12)*(rings*.025+spokes*.012)*uTint;
        gl_FragColor=vec4(c,1.); }`, { uTime: U(0), uAsp: U(1), uTint: U(new THREE.Vector3(1, 1, 1)) });
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.dyn = new THREE.Group(); this.ghost = new THREE.Group(); this.root.add(this.dyn, this.ghost);
    this.shared = { uTime: U(0), uReveal: U(1) };
    // drifting glyphs of the Seldon functions
    const R = rng(3), n = 900, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) p.set([(R() - .5) * 260, (R() - .3) * 140, (R() - .5) * 200], i * 3);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.motes = new THREE.Points(g, new THREE.ShaderMaterial({ ...add, uniforms: this.shared,
      vertexShader: `uniform float uTime; varying float vA; void main(){ vec3 q=position; q.y+=sin(uTime*.2+q.x)*3.; q.x=mod(q.x+130.+uTime*1.5,260.)-130.; vec4 mv=modelViewMatrix*vec4(q,1.); gl_Position=projectionMatrix*mv; gl_PointSize=clamp(300./-mv.z,1.,5.); vA=.3+.3*sin(uTime+position.z); }`,
      fragmentShader: `varying float vA; void main(){ float r=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(1.,.55,.35)*max(0.,1.-r*2.)*vA*.6,1.); }` }));
    this.motes.frustumCulled = false; this.scene.add(this.motes);
    // cursor plane
    this.cur = new THREE.Group();
    const cl = new THREE.Mesh(new THREE.PlaneGeometry(3, H * 1.1), new THREE.ShaderMaterial({ ...add, uniforms: this.shared,
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec2 vUv; void main(){ float d=abs(vUv.x-.5)*2.; float a=smoothstep(.12,0.,d)*.7+exp(-d*5.)*.08; gl_FragColor=vec4(vec3(1.,.92,.8)*a*smoothstep(1.,.8,vUv.y),1.); }` }));
    cl.position.y = H * .55; this.cur.add(cl);
    this.dot = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.5, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 1.8, 1.5), ...add })); this.cur.add(this.dot);
    this.cur.visible = false; this.root.add(this.cur);
  }
  lineMat(color, a = 1, dash = 0, flow = 1) {
    return new THREE.ShaderMaterial({ ...add, uniforms: { ...this.shared, uC: U(new THREE.Color(color)), uA: U(a), uDash: U(dash), uFlow: U(flow), uPh: U((this.ph = ((this.ph || 0) + 0.618) % 1) * 10) },
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform vec3 uC; uniform float uA,uTime,uReveal,uDash,uPh,uFlow; varying vec2 vUv;
        void main(){ if(vUv.x>uReveal) discard; float e=1.-abs(vUv.y); float f=fract(vUv.x*3.-uTime*.25+uPh); float pulse=uFlow*smoothstep(.8,1.,f)*1.5;
          if(uDash>0.&&fract(vUv.x*uDash)>.55) discard;
          float head=smoothstep(.03,0.,uReveal-vUv.x)*step(uReveal,.999)*3.;
          gl_FragColor=vec4(uC*e*e*(uA*(.7+pulse)+head),1.); }` });
  }
  clear(g) { for (const c of [...g.children]) { g.remove(c); c.geometry.dispose(); c.material.dispose(); } }
  X(y) { return ((y - this.y0) / (this.y1 - this.y0) - 0.5) * W; }
  Y(v, key = this.series) { return (key === 'chaos' ? v / 100 : v) / (this.top / 100) * H; }

  set(P, hist, series = this.series) {
    if (!P?.out) return;
    const fresh = this.P !== P;
    this.P = P; this.series = series; this.hist = hist || [];
    if (fresh && P.done <= 2) this.reveal = 0;
    this.clear(this.dyn); this.labels = [];
    const back = Math.min(P.y0, Math.max(150, (P.y1 - P.y0) * 0.25));
    this.y0 = P.y0 - back; this.y1 = P.y1;
    const key = series, n = P.n, G = this.dyn;
    this.top = key === 'chaos' ? 100 : key === 'found' ? 80 : key === 'empire' || key === 'know' ? 100 : 80;
    const yr = k => P.y0 + k * P.dy;
    // floor grid
    const gl = [];
    const stepY = this.y1 - this.y0 > 900 ? 200 : 100;
    for (let y = Math.ceil(this.y0 / stepY) * stepY; y <= this.y1; y += stepY) { const x = this.X(y); gl.push(x, 0, -D * .75, x, 0, D * .75, x, 0, -D * .75, x, H * 1.1, -D * .75); this.labels.push({ p: new THREE.Vector3(x, -2.5, D * .75), t: `${y}`, k: 'axis' }); }
    for (let i = 0; i <= 4; i++) { gl.push(-W / 2, i / 4 * H, -D * .75, W / 2, i / 4 * H, -D * .75); gl.push(-W / 2, 0, (i / 4 - .5) * D * 1.5, W / 2, 0, (i / 4 - .5) * D * 1.5); }
    const top = this.top;
    for (let i = 1; i <= 4; i++) this.labels.push({ p: new THREE.Vector3(-W / 2 - 3, i / 4 * H, -D * .75), t: `${top * i / 4}%`, k: 'axis' });
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gl, 3));
    G.add(new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ color: 0xffa070, opacity: 0.07, ...add })));

    // recorded past
    const past = this.hist.filter(h => h.y >= this.y0 && h.y < P.y0);
    const pts = [...past.map(h => new THREE.Vector3(this.X(h.y), this.Y(h[key]), 0)), new THREE.Vector3(this.X(P.y0), this.Y(P.paths[0].f[key][0]), 0)];
    if (pts.length > 1) G.add(new THREE.Mesh(ribbon(pts, 0.7), this.lineMat('#ffffff', 1.6, 0, 0)));

    // the Plan
    if (key === 'found') {
      const pl = []; for (let i = 0; i <= 60; i++) { const y = this.y0 + (this.y1 - this.y0) * i / 60; pl.push(new THREE.Vector3(this.X(y), this.Y(planCurve(y)), 0)); }
      G.add(new THREE.Mesh(ribbon(pl, 0.35), this.lineMat('#ffc860', 1.3, 70, 0)));
      const th = [new THREE.Vector3(-W / 2, this.Y(.6), -D * .75), new THREE.Vector3(W / 2, this.Y(.6), -D * .75)];
      G.add(new THREE.Mesh(ribbon(th, 0.25), this.lineMat('#ffc860', .6, 90, 0)));
      this.labels.push({ p: new THREE.Vector3(W / 2, this.Y(.6) + 2, -D * .75), t: 'Second Empire threshold', k: 'note' });
    }

    // filaments, ordered by outcome so families separate in depth
    const order = P.paths.map((p, i) => i).sort((a, b) => (P.paths[a].second || 1e5) - (P.paths[b].second || 1e5));
    const gates = P.out.crises.filter(c => !c.past && c.p > 0.3 && c.year > P.y0 && c.year < P.y1);
    order.forEach((pi, rank) => {
      const p = P.paths[pi], f = smooth(p.f[key], n), zf = P.paths.length > 1 ? rank / (P.paths.length - 1) - .5 : 0;
      const col = FAMILIES[family(p.second || 1e5)][1];
      const line = [];
      for (let k = 0; k < n; k++) {
        const y = yr(k), spread = Math.min(1, Math.sqrt((y - P.y0) / 200));
        line.push(new THREE.Vector3(this.X(y), this.Y(f[k]), zf * D * spread));
      }
      G.add(new THREE.Mesh(ribbon(line, 0.26), this.lineMat(col, 0.75 * Math.min(1.2, 14 / Math.max(8, P.paths.length)))));
      if (p.second && p.second > P.y0 && p.second <= P.y1 && key === 'found') {
        const k = Math.min(n - 1, Math.round((p.second - P.y0) / P.dy)); const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.55), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(2), ...add })); s.position.copy(line[k]); G.add(s);
      }
    });
    // median and band
    const B = P.out.bands[key], mid = smooth(B.mid, n), lo = smooth(B.lo, n), hi = smooth(B.hi, n);
    G.add(new THREE.Mesh(ribbon([...mid].map((v, k) => new THREE.Vector3(this.X(yr(k)), this.Y(v), 0)), 0.45), this.lineMat('#ffffff', 1.0)));
    const bp = [], bi = [];
    for (let k = 0; k < n; k++) { bp.push(this.X(yr(k)), this.Y(lo[k]), 0, this.X(yr(k)), this.Y(hi[k]), 0); if (k < n - 1) bi.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 2, k * 2 + 1, k * 2 + 3); }
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); bg.setIndex(bi);
    G.add(new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: 0x3a80c0, opacity: 0.1, ...add })));
    // companion curve on the back wall
    const other = key === 'empire' ? 'found' : (P.out.bands.empire.mid[0] > 0.02 ? 'empire' : 'know');
    const oc = other === 'empire' ? '#e0a050' : other === 'know' ? '#c090ff' : '#4fd8ff';
    const om = smooth(P.out.bands[other].mid, n);
    const op = [...past.map(h => new THREE.Vector3(this.X(h.y), h[other] * H, -D * .75)), ...[...om].map((v, k) => new THREE.Vector3(this.X(yr(k)), v * H, -D * .75))];
    G.add(new THREE.Mesh(ribbon(op, 0.45), this.lineMat(oc, 1.0, 0, .5)));
    const wp = [], wi = []; op.forEach((p, k) => { wp.push(p.x, 0, p.z, p.x, p.y, p.z); if (k < op.length - 1) wi.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 2, k * 2 + 1, k * 2 + 3); });
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); wg.setIndex(wi);
    G.add(new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ color: new THREE.Color(oc), opacity: 0.035, ...add })));
    const lk = Math.min(n - 1, Math.floor(n * 0.12));
    this.labels.push({ p: new THREE.Vector3(this.X(yr(lk)), om[lk] * H + 2.5, -D * .75), t: { empire: 'Galactic Empire', know: 'Knowledge', found: 'Foundation' }[other], k: 'note', c: oc });

    // crisis gates
    for (const c of gates) {
      const k = Math.min(n - 1, Math.round((c.year - P.y0) / P.dy)), x = this.X(c.year), y = this.Y(mid[k]);
      const col = new THREE.Color().setHSL(0.02 + c.win * 0.33, 0.9, 0.55);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.13, 6, 48).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(1.8), ...add }));
      ring.position.set(x, y, 0); G.add(ring);
      G.add(new THREE.Mesh(ribbon([new THREE.Vector3(x, 0, 0), new THREE.Vector3(x, Math.max(0.1, y - 2.4), 0)], 0.2), this.lineMat(col, .6, 0, 0)));
      this.labels.push({ p: new THREE.Vector3(x, y + 5, 0), t: c.name, s: `${Math.round(c.win * 100)}% · ${c.year}`, k: 'crisis', c: '#' + col.getHexString(), ci: c.ci });
    }
    // the present
    const now = new THREE.Mesh(new THREE.SphereGeometry(0.9, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.2, 2.2) }));
    now.position.set(this.X(P.y0), this.Y(mid[0]), 0); G.add(now);
    G.add(new THREE.Mesh(ribbon([new THREE.Vector3(this.X(P.y0), 0, 0), new THREE.Vector3(this.X(P.y0), H * 1.15, 0)], 0.25), this.lineMat('#ffffff', .7, 0, 0)));
    this.labels.push({ p: new THREE.Vector3(this.X(P.y0), H * 1.15 + 2, 0), t: `Now · ${P.y0} F.E.`, k: 'now' });
    if (this.G) this.setGhost(this.G);
  }
  setGhost(G) {
    this.G = G; this.clear(this.ghost);
    if (!G?.out || !this.P) return;
    const m = smooth(G.out.bands[this.series].mid, G.n);
    this.ghost.add(new THREE.Mesh(ribbon([...m].map((v, k) => new THREE.Vector3(this.X(G.y0 + k * G.dy), this.Y(v), 0)), 0.7), this.lineMat('#ff5ad0', 1.8, 40, 1)));
  }
  setCursor(k) {
    this.cursor = k; this.cur.visible = k >= 0 && !!this.P;
    if (this.cur.visible) { this.cur.position.set(this.X(this.P.y0 + k * this.P.dy), 0, 0); this.dot.position.y = this.Y(this.P.out.bands[this.series].mid[k]); }
  }
  // nearest sample to a screen x
  pickK(sx) {
    if (!this.P) return -1; let best = 0, bd = 1e9;
    for (let k = 0; k < this.P.n; k++) { _v.set(this.X(this.P.y0 + k * this.P.dy), this.Y(this.P.out.bands[this.series].mid[k]), 0).applyMatrix4(this.root.matrixWorld).project(this.cam); const d = Math.abs((_v.x * .5 + .5) * this.gfx.w - sx); if (d < bd) { bd = d; best = k; } }
    return best;
  }
  project(p, out = {}) { _v.copy(p).applyMatrix4(this.root.matrixWorld).project(this.cam); out.x = (_v.x * .5 + .5) * this.gfx.w; out.y = (-_v.y * .5 + .5) * this.gfx.h; out.vis = _v.z < 1; return out; }
  orbit(dx, dy) { this.gyaw = Math.max(-1.4, Math.min(1.4, this.gyaw - dx * 0.005)); this.gpitch = Math.max(-0.1, Math.min(1.2, this.gpitch + dy * 0.004)); this.touched = this.time; }
  update(dt, motion = 1) {
    this.time += dt; this.shared.uTime.value = this.time;
    this.reveal = Math.min(1, this.reveal + dt * 0.7); this.shared.uReveal.value = motion ? 1 - (1 - this.reveal) ** 2 : 1;
    const k = 1 - Math.exp(-6 * dt);
    this.yaw += (this.gyaw - this.yaw) * k; this.pitch += (this.gpitch - this.pitch) * k; this.zoom += (this.gzoom - this.zoom) * k;
    const { w, h } = this.gfx, asp = w / h, sway = Math.sin(this.time * 0.15) * 0.12 * motion;
    const yaw = this.yaw + sway, avail = (w - Math.abs(this.offsetX) * 2) / w;
    const room = this.room || 1, tall = asp < 1, sy = tall ? (room < 1 ? Math.max(0.8, Math.min(1.25, room / asp)) : 1.25) : 1; this.root.scale.set(tall ? 0.62 : 1, sy, 1); this.root.updateMatrixWorld();
    // Fit the chart to the band left free between the sheets.
    const fit = tall && room < 1 ? Math.max(W * 0.62 * 0.6 / (0.384 * asp), H * sy * 0.72 / (0.384 * room)) / 128 : Math.max(1, (tall ? 1.0 : 1.5) / (asp * Math.max(0.5, avail)));
    const dist = 128 * this.zoom * fit;
    this.cam.aspect = asp;
    const mid = H * (tall ? .44 * sy : .45);
    this.cam.position.set(Math.sin(yaw) * Math.cos(this.pitch) * dist, mid + Math.sin(this.pitch) * dist, Math.cos(yaw) * Math.cos(this.pitch) * dist);
    this.cam.lookAt(0, mid, 0);
    if (this.offsetX || this.offsetY) this.cam.setViewOffset(w, h, this.offsetX, this.offsetY, w, h); else this.cam.clearViewOffset();
    this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld();
    this.bg.uniforms.uTime.value = this.time; this.bg.uniforms.uAsp.value = asp;
  }
  render() { this.gfx.pass(this.bg, this.gfx.rt); this.gfx.draw(this.scene, this.cam); }
}
const _v = new THREE.Vector3();
