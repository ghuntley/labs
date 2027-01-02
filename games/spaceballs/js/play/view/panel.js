// Dressing and overlays for the tape deck, keypad, checklists, scanner and mashing.
import { THREE, staged, sprite, glowTex, starTex, addMat, clamp } from './kit.js';
import { C, overlay, circle, arc, ink, shape, brackets, vignette, proj, recent, TAU } from './hud.js';

// ------------------------------------------------------------ scrub
export const scrubDraw = overlay((c, w, h, s, g, V, u) => {
  if (s.out || s.o.overlay === false || !(s.o.style || s.o.overlay)) return;
  const sp = Math.abs(s.speed || 0), fl = V.opts.flash ?? 1;
  if (s.style === 'tape' && sp > 0.03) { // tracking noise rolling through the picture
    const k = clamp(sp * 3, 0, 1) * Math.max(0.3, fl);
    for (let i = 0; i < 3; i++) {
      const y = (((s.reel * 0.05 + i / 3) % 1) + 1) % 1 * h, bh = 18 * u + i * 8;
      c.fillStyle = `rgba(255,255,255,${0.08 * k})`; c.fillRect(0, y, w, bh);
      c.fillStyle = `rgba(255,255,255,${0.25 * k})`; for (let j = 0; j < 14; j++) c.fillRect(Math.random() * w, y + Math.random() * bh, 20 + Math.random() * 120, 2);
    }
  }
  if (s.style === 'tape') { // viewfinder corners
    const m = 26 * u, l = 40 * u; c.globalAlpha = 0.6; ink(c, () => { c.beginPath(); for (const [x, y, i, j] of [[m, m, 1, 1], [w - m, m, -1, 1], [m, h - m, 1, -1], [w - m, h - m, -1, -1]]) { c.moveTo(x, y + j * l); c.lineTo(x, y); c.lineTo(x + i * l, y); } }, '#fff', 3); c.globalAlpha = 1;
  }
  for (const e of recent(s, 'stop', 0.4)) vignette(c, w, h, 'rgba(100,255,130,.5)', (1 - (s.t - e.t) / 0.4) * fl);
  for (const e of recent(s, 'miss', 0.3)) vignette(c, w, h, 'rgba(255,60,40,.5)', (1 - (s.t - e.t) / 0.3) * fl);
});

// ------------------------------------------------------------ keypad: dress the engine's own buttons
export const keypadView = staged((S, s) => {
  let el = null, touched = [];
  const style = (b, k, v) => { if (b.style[k] !== v) b.style[k] = v; };
  S.cleanup = () => { for (const b of touched) b.removeAttribute('style'); if (el) { el.style.transform = ''; el.style.borderColor = ''; } };
  S.ticks.push(() => {
    const P = s.panel, root = document.getElementById('panel'); if (!P || !root) return;
    const keys = root.querySelectorAll('.keys button'); if (keys.length !== s.keys.length) return;
    el = root; touched = [...keys];
    const code = root.querySelector('.code'), want = P.hint ? `Code: ${P.hint}` : ''; if (code && code.textContent !== want) code.textContent = want;
    const hit = clamp(1 - (s.t - s.hitT) / 0.3, 0, 1), bad = clamp(1 - (s.t - s.badT) / 0.4, 0, 1), pulse = 0.5 + 0.5 * Math.sin(s.t * 7);
    const guide = s.o.guide || s.helped || s.o.oneByOne || s.idleK > 4 || S.g.assist;
    touched.forEach((b, i) => {
      let sh = '', tr = '', bg = '';
      if (i === P.next && guide) sh = `0 0 ${6 + pulse * 10}px ${2 + pulse * 3}px rgba(109,255,122,.75)`;
      if (i === s.sel && hit > 0) { bg = `rgba(60,170,90,${0.5 + hit * 0.5})`; tr = `scale(${1 + hit * 0.12})`; }
      if (i === s.bad && bad > 0) { bg = `rgba(200,50,40,${0.5 + bad * 0.5})`; }
      style(b, 'boxShadow', sh); style(b, 'transform', tr); style(b, 'background', bg); style(b, 'opacity', P.locked ? '0.45' : '');
    });
    style(root, 'transform', bad > 0 && S.motion > 0 ? `translateX(${(Math.sin(s.t * 70) * 7 * bad).toFixed(1)}px)` : '');
    style(root, 'borderColor', bad > 0 ? '#ff4a3a' : s.out ? '#6dff7a' : '');
  });
});

// ------------------------------------------------------------ steps
export const stepsView = staged((S, s, g) => {
  // a press on the picture itself works whichever control is up
  const cv = S.V.R.canvas, down = e => { if (e.button === 0) s.glass = true; }, up = () => { s.glass = false; };
  cv?.addEventListener('pointerdown', down, true); addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
  S.cleanup = () => { cv?.removeEventListener('pointerdown', down, true); removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true); };
  S.on.step = e => { if (!e.at) return; const y = g.world.ground(e.at.x, e.at.z, e.at.y + 0.5); S.wave({ x: e.at.x, y: y + 0.08, z: e.at.z }, 0x60ff90, 2.2, 0.5); S.burst({ x: e.at.x, y: Math.max(e.at.y, y + 1), z: e.at.z }, { c: [0x60ff90, 0xffffff], n: 14, speed: 3 }); };
  S.on.mash = () => { const q = s.cur; if (q?.at && s.walk) { const at = g.pos(q.at); S.burst({ x: at.x, y: at.y + 1, z: at.z }, { c: 0xffc060, n: 6, speed: 3 }); } };
  S.ticks.push(() => {
    if (!s.walk || s.out || s.o.dressing === false) return;
    for (const i of s.o.any ? s.left : [s.i]) {
      const q = s.list[i]; if (!q?.at || s.gapT > 0) continue; const at = g.pos(q.at), f = { x: at.x, y: g.world.ground(at.x, at.z, at.y + 0.5), z: at.z };
      const live = i === s.i && s.live;
      if (live && s.v > 0) S.floor(f, (q.r || 2) * 0.6, 0x60ff90, clamp(s.v, 0, 1), 0, 0.9); else S.floor(f, (q.r || 2) * 0.6, live ? 0x60ff90 : 0xffc040, 0, 3, 0.8);
    }
  });
});
export const stepsDraw = overlay((c, w, h, s, g, V) => { for (const e of recent(s, 'miss', 0.3)) vignette(c, w, h, 'rgba(255,60,40,.5)', (1 - (s.t - e.t) / 0.3) * (V.opts.flash ?? 1)); });

// ------------------------------------------------------------ scan
const WORLD = { vertexShader: 'varying vec3 vN; varying vec3 vP; void main(){ vP=position; vN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: 'uniform vec3 uC; uniform float uT; varying vec3 vN; varying vec3 vP; void main(){ vec3 n=normalize(vN); float l=max(dot(n,normalize(vec3(-.6,.5,.6))),0.); float b=.5+.5*sin(vP.y*9.+sin(vP.x*5.+uT)*1.5); float rim=pow(1.-max(n.z,0.),2.); gl_FragColor=vec4(uC*(.25+l*1.3)*(.75+b*.4)+uC*rim*1.2+vec3(rim*.3),1.); }' };
function blip(S, q, s) {
  const d = Math.hypot(q.p.x - s.from.x, q.p.y - s.from.y, q.p.z - s.from.z), r = d * 0.03 * (q.size || 1), o = S.put(new THREE.Group()); o.position.set(q.p.x, q.p.y, q.p.z);
  const look = q.look || (s.style === 'stars' ? (q.ok ? 'planet' : ['star', 'sat', 'star', 'cluster', 'red'][q.i % 5]) : 'blip');
  const add = (col, size, k, tex) => { const m = sprite(col, size, k, tex); S.own(m.material); o.add(m); return m; };
  let spin = null, core, mat;
  if (look === 'planet' || look === 'world') {
    const col = q.color ?? 0x3a90ff;
    mat = new THREE.ShaderMaterial({ ...WORLD, uniforms: { uC: { value: new THREE.Color(col) }, uT: { value: q.i } } });
    core = S.mesh(new THREE.SphereGeometry(1, 24, 16), mat, o); core.scale.setScalar(r * 0.5);
    if (look === 'planet' || q.i % 2) { const ringM = S.mesh(new THREE.RingGeometry(r * 0.72, r * 0.95, 48), addMat(col, 1.3, 0.6), o); ringM.rotation.set(1.25, 0.35 * (q.i % 2 ? 1 : -1), 0); }
    add(col, r * 3.6, 0.7);
  } else if (look === 'cluster') { for (let i = 0; i < 9; i++) { const m = add(0xd0dcff, r * (1 + (i % 3) * 0.5), 1.4); m.position.set(Math.cos(i * 2.4) * r * (0.3 + i * 0.16), Math.sin(i * 2.4) * r * (0.3 + i * 0.13), 0); } add(0x8090ff, r * 5, 0.25); }
  else if (look === 'sat') { core = add(0xff5040, r * 1.8, 1.6); add(0xffffff, r * 0.9, 1.2); }
  else if (look === 'star' || look === 'red') { const col = q.color ?? (look === 'red' ? 0xff9050 : [0xfff0d0, 0xffe0a0, 0xe0e8ff][q.i % 3]); core = add(col, r * 2.4, 1.3); add(0xffffff, r * 0.7, 2); add(col, r * 1.6, 0.8, starTex()); }
  else {
    // contacts: the right one beats like a heart; the rest idle
    const col = q.color ?? s.T.color, tell = q.ok && s.o.tell !== false;
    const flat = (geo, c, k, al) => { const m = S.mesh(geo, addMat(c, k, al), o); m.material.depthTest = false; m.renderOrder = 30; return m; };
    spin = flat(new THREE.RingGeometry(r * 0.85, r, [6, 4, 32, 8][q.i % 4], 1), col, 1.4, 0.8);
    core = flat(new THREE.CircleGeometry(r * 0.42, tell ? 24 : [3, 4, 24, 5][q.i % 4]), tell ? 0xff5030 : col, 1.5, 0.9);
    flat(new THREE.RingGeometry(r * 1.25, r * 1.32, 32, 1, 0, 4), col, 1, 0.5);
    const hl = add(tell ? 0xff4030 : col, r * 3.5, 0.4); hl.material.depthTest = false;
  }
  o.lookAt(s.from.x, s.from.y, s.from.z);
  return { o, up(t) {
    o.visible = !q.hidden || s.best === q || !!q.done;
    if (look === 'sat') core.visible = Math.floor(t * 2) % 2 === 0;
    if (look === 'star' || look === 'red') core.scale.setScalar(r * (2.2 + Math.sin(t * 3 + q.i) * 0.3));
    if (mat) mat.uniforms.uT.value = t * 0.5 + q.i;
    if (spin) { spin.rotation.z = t * 0.8; core.scale.setScalar(q.ok ? 1 + Math.max(0, Math.sin(t * 8)) * 0.35 : 1); if (q.seen || (q.done && !s.out)) o.visible = false; }
  } };
}
export const scanView = staged((S, s, g) => {
  const dress = s.o.dressing ?? (s.named && s.style !== 'binoculars');
  const B = dress ? s.spots.filter(q => !q.th && q.look !== 'none').map(q => blip(S, q, s)) : [];
  if (s.style === 'stars' && s.named && !S.min) { // a richer sky to hunt through
    const n = Math.round(900 * S.k), pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const y = s.yaw0 + (Math.random() * 2 - 1) * (s.range[0] + 0.8), p = clamp(s.pitch0 + (Math.random() * 2 - 1) * (s.range[1] + 0.5), 0.05, 1.5), d = s.dist * 1.5; pos.set([s.from.x + Math.sin(y) * Math.cos(p) * d, s.from.y + Math.sin(p) * d, s.from.z + Math.cos(y) * Math.cos(p) * d], i * 3); }
    const geo = S.own(new THREE.BufferGeometry()); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = S.put(new THREE.Points(geo, S.own(new THREE.PointsMaterial({ map: glowTex(), color: 0xc8d8ff, size: 7, sizeAttenuation: false, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })))); pts.frustumCulled = false;
  }
  S.on.found = e => { const d = Math.hypot(e.at.x - s.from.x, e.at.y - s.from.y, e.at.z - s.from.z), k = d * 0.03; S.wave(e.at, s.T.color, k * 5, 0.7, false); S.burst(e.at, { c: [s.T.color, 0xffffff], n: 30, scale: k, speed: 5, grav: 0, life: 0.8 }); };
  S.ticks.push(() => { for (const b of B) b.up(S.t); });
});
export const scanDraw = overlay((c, w, h, s, g, V, u) => {
  const x = w / 2, y = h / 2, col = s.T.css, st = s.style, R = Math.min(w, h);
  if (s.o.overlay !== false && (s.named || s.o.overlay)) {
    if (st === 'binoculars') {
      const r = h > w ? w * 0.46 : h * 0.46, off = h > w ? 0 : r * 0.55;
      // two overlapping lenses, cut with a cached mask
      const key = w + 'x' + h; if (scanDraw.k !== key) { const cv = document.createElement('canvas'); cv.width = w / 2; cv.height = h / 2; const k = cv.getContext('2d'); k.scale(0.5, 0.5); k.fillStyle = 'rgba(0,0,0,.95)'; k.fillRect(0, 0, w, h); k.globalCompositeOperation = 'destination-out'; for (const d of off ? [-1, 1] : [0]) { const gr = k.createRadialGradient(x + d * off, y, r * 0.85, x + d * off, y, r); gr.addColorStop(0, '#000'); gr.addColorStop(1, 'rgba(0,0,0,0)'); k.fillStyle = gr; k.beginPath(); k.arc(x + d * off, y, r, 0, TAU); k.fill(); } scanDraw.k = key; scanDraw.cv = cv; }
      c.drawImage(scanDraw.cv, 0, 0, w, h);
      c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 2; c.beginPath(); for (let i = -8; i <= 8; i++) if (Math.abs(i) > 1) { c.moveTo(x + i * 20 * u, y + 60 * u); c.lineTo(x + i * 20 * u, y + (i % 4 ? 68 : 76) * u); } c.stroke();
    } else if (st === 'scanner') {
      c.fillStyle = 'rgba(20,80,50,.16)'; c.fillRect(0, 0, w, h); vignette(c, w, h, 'rgba(0,20,10,.9)', 1);
      c.strokeStyle = 'rgba(96,255,154,.10)'; c.lineWidth = 1; c.beginPath(); const gs = 60 * u, ox = ((s.yaw * 600) % gs + gs) % gs, oy = ((s.pitch * 600) % gs + gs) % gs;
      for (let i = ox; i < w; i += gs) { c.moveTo(i, 0); c.lineTo(i, h); } for (let j = oy; j < h; j += gs) { c.moveTo(0, j); c.lineTo(w, j); } c.stroke();
      const a = s.t * 2.5, rr = R * 0.42; c.save(); c.translate(x, y); c.rotate(a); for (let i = 0; i < 10; i++) { c.fillStyle = `rgba(96,255,154,${0.12 * (1 - i / 10)})`; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, rr, -i * 0.06 - 0.06, -i * 0.06); c.fill(); } c.restore();
      c.strokeStyle = 'rgba(96,255,154,.3)'; c.lineWidth = 1.5; for (const k of [0.5, 1]) { circle(c, x, y, rr * k); c.stroke(); }
    } else if (st === 'stars') vignette(c, w, h, 'rgba(0,5,25,.8)', 0.9);
    else { vignette(c, w, h, 'rgba(0,0,10,.9)', 1); c.strokeStyle = 'rgba(122,216,255,.3)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(0, y); c.lineTo(x - 50, y); c.moveTo(x + 50, y); c.lineTo(w, y); c.moveTo(x, 0); c.lineTo(x, y - 50); c.moveTo(x, y + 50); c.lineTo(x, h); c.stroke(); }
  }
  for (const e of recent(s, 'ping', 0.8)) { const k = (s.t - e.t) / 0.8; c.globalAlpha = 1 - k; ink(c, () => circle(c, x, y, k * R * 0.6), col, 3); c.globalAlpha = 1; }
  for (const e of recent(s, 'found', 0.7)) { const k = (s.t - e.t) / 0.7; c.globalAlpha = 1 - k; ink(c, () => circle(c, x, y, 30 + k * 90 * u), C.green, 4); c.globalAlpha = 1; }
  if (s.out || !s.reticle) return;
  for (const q of s.spots) {
    if (!q.seen || !s.named) continue; const m = proj(V, q.p); if (m) { c.globalAlpha = 0.7; ink(c, () => shape(c, 'cross', m.x, m.y, 9 * u), C.red, 3); c.globalAlpha = 1; }
  }
  let jx = 0; for (const e of recent(s, 'miss', 0.3)) jx = Math.sin(s.t * 80) * 8 * (1 - (s.t - e.t) / 0.3);
  const r = (s.best ? 34 : 46) * u, rc = jx ? C.red : s.best ? C.gold : col;
  c.save(); c.translate(x + jx, y); c.rotate(s.best ? 0 : s.t * 0.4); ink(c, () => brackets(c, 0, 0, r), rc, 2.5); c.restore();
  if (s.lock && s.lockK > 0) ink(c, () => arc(c, x, y, 52 * u, s.lockK), C.green, 5);
  else if (s.meter && !s.best) for (let i = 0; i < 12; i++) { const a = -Math.PI / 2 + i / 12 * TAU; if (i / 12 < s.heat) ink(c, () => { c.beginPath(); c.arc(x, y, 64 * u, a + 0.06, a + TAU / 12 - 0.06); }, s.heat > 0.75 ? '#ff7040' : col, 4); }
  if (s.reveal > 0 && s.goal) {
    const ang = Math.atan2(-(s.goal.pitch + s.pitch0 - s.pitch), -(s.goal.yaw + s.yaw0 - s.yaw));
    c.save(); c.translate(x, y); c.rotate(ang); c.globalAlpha = clamp(s.reveal, 0, 1);
    for (let i = 0; i < 3; i++) ink(c, () => { c.beginPath(); const d = (90 + i * 16) * u; c.moveTo(d, -12 * u); c.lineTo(d + 12 * u, 0); c.lineTo(d, 12 * u); }, C.gold, 4);
    c.restore(); c.globalAlpha = 1;
  }
});

// ------------------------------------------------------------ mash
export const mashView = staged((S, s, g) => {
  const at = () => (s.o.at ? g.pos(s.o.at) : s.who ? s.who.chest : null);
  S.on.press = () => { const p = at(); if (p) S.burst(p, { c: 0xffc040, n: 5, speed: 3 }); };
  S.on.stage = () => { const p = at(); if (p) S.wave(p, 0xffc040, 1.5, 0.4, false); };
  S.on.done = () => { const p = at(); if (p) { S.burst(p, { c: [0xffc040, 0xffffff], n: 30, speed: 5 }); S.fovKick = -4; } };
});
export const mashDraw = overlay((c, w, h, s) => { if (!s.out) vignette(c, w, h, 'rgba(255,190,60,.35)', s.k * 0.6 + s.kick * 0.3); });
