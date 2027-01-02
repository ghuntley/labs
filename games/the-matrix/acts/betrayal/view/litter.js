// Close-up dressing for the dropped call: a bin full of rubbish and the phone that lands in it.
import { mergeGeometries, mergeVertices } from '../../../vendor/addons/utils/BufferGeometryUtils.js';
import { SimplexNoise } from '../../../vendor/addons/math/SimplexNoise.js';
import { THREE, canvasTex, once, mesh, own, std, isFallback, envMap } from './core.js';
import { rng } from '../../../core/util.js';

// Atlas cells, 4 x 4.
const NEWS = 0, NEWS2 = 1, KRAFT = 2, WHITE = 3, CAN1 = 4, CAN2 = 5, CAN3 = 6, TIN = 7, BOX = 8, CUP = 9, GREEN = 10, GRIME = 11, FLYER = 12, CARD = 13, FOIL = 14;

function atlas() {
  const r = rng(31);
  return canvasTex(1024, 1024, c => {
    const cell = (i, bg, fn) => { c.save(); c.translate((i % 4) * 256, (i >> 2) * 256); c.beginPath(); c.rect(0, 0, 256, 256); c.clip(); c.fillStyle = bg; c.fillRect(0, 0, 256, 256); fn?.(); for (let k = 0; k < 320; k++) { c.fillStyle = `rgba(50,40,25,${r() * 0.1})`; c.beginPath(); c.arc(r() * 256, r() * 256, 2 + r() * 14, 0, 7); c.fill(); } c.restore(); };
    const cols = (x0, y0, w, h, n = 4) => { const cw = w / n; c.fillStyle = 'rgba(40,40,40,0.55)'; for (let i = 0; i < n; i++) for (let y = y0; y < y0 + h; y += 5) for (let x = 0; x < cw - 10;) { const l = 4 + r() * 12; c.fillRect(x0 + i * cw + x, y, Math.min(l, cw - 8 - x), 2); x += l + 3; } };
    const photo = (x, y, w, h) => { const g = c.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, '#555'); g.addColorStop(1, '#aaa'); c.fillStyle = g; c.fillRect(x, y, w, h); c.fillStyle = 'rgba(20,20,20,.5)'; for (let i = 0; i < 6; i++) c.fillRect(x + r() * (w - 20), y + h * 0.3 + r() * h * 0.3, 8 + r() * 14, h * 0.4); };
    const head = (t, y, px) => { c.fillStyle = '#222'; c.font = `700 ${px}px Georgia, serif`; c.textAlign = 'center'; c.fillText(t, 128, y, 236); };
    cell(NEWS, '#b4b0a2', () => { head('CITY HERALD', 34, 30); c.fillRect(10, 42, 236, 3); head('Markets tumble again', 70, 20); photo(12, 82, 110, 80); cols(130, 84, 116, 80, 2); cols(12, 172, 234, 80); });
    cell(NEWS2, '#aaa596', () => { cols(10, 10, 236, 120); photo(70, 140, 170, 100); cols(10, 140, 58, 110, 1); });
    cell(KRAFT, '#7c664c', () => { for (let i = 0; i < 300; i++) { c.fillStyle = `rgba(70,45,20,${r() * 0.15})`; c.fillRect(r() * 256, r() * 256, 1 + r() * 8, 1); } c.fillStyle = 'rgba(60,40,20,.25)'; c.fillRect(120, 0, 6, 256); });
    cell(WHITE, '#b8b4a8', () => { c.fillStyle = '#8a4a40'; c.font = 'italic 700 54px Georgia, serif'; c.textAlign = 'center'; c.globalAlpha = 0.7; c.fillText('Fresh!', 128, 120, 220); c.fillRect(30, 140, 196, 10); c.globalAlpha = 1; });
    const can = (i, bg, fg, t) => cell(i, bg, () => { c.fillStyle = '#b8b8b4'; c.fillRect(0, 0, 256, 22); c.fillRect(0, 234, 256, 22); c.fillStyle = fg; c.beginPath(); c.moveTo(0, 170); c.bezierCurveTo(80, 110, 160, 220, 256, 150); c.lineTo(256, 180); c.bezierCurveTo(160, 250, 80, 140, 0, 200); c.fill(); c.font = 'italic 700 60px Arial, sans-serif'; c.textAlign = 'center'; c.fillText(t, 64, 120, 120); c.fillText(t, 192, 120, 120); });
    can(CAN1, '#3c5a48', '#c8c4b4', 'Fizz'); can(CAN2, '#7a3a32', '#c8c4b8', 'Cola'); can(CAN3, '#9a9c9c', '#4a5a70', 'Ice');
    cell(TIN, '#8a8c8a', () => { c.strokeStyle = '#6a6c6a'; c.lineWidth = 6; for (const q of [110, 90]) { c.beginPath(); c.arc(128, 128, q, 0, 7); c.stroke(); } c.fillStyle = '#222'; c.beginPath(); c.ellipse(128, 170, 30, 22, 0, 0, 7); c.fill(); c.fillStyle = '#888'; c.fillRect(112, 90, 32, 60); });
    cell(BOX, '#6e3a30', () => { c.fillStyle = 'rgba(170,140,90,0.45)'; c.font = '700 26px Arial'; for (let y = 24; y < 260; y += 36) for (let x = (y % 72) ? -20 : 20; x < 260; x += 90) c.fillText('NOODLE', x, y); });
    cell(CUP, '#b8b4a8', () => { c.fillStyle = '#4a5a70'; c.fillRect(0, 60, 256, 130); c.fillStyle = '#b8b4a8'; for (let x = 0; x < 256; x += 32) { c.fillRect(x + 4, 68, 20, 8); c.fillRect(x + 4, 174, 20, 8); } c.font = '700 40px Georgia'; c.textAlign = 'center'; c.fillText('COFFEE', 128, 138, 200); });
    cell(GREEN, '#34503a', () => { for (let i = 0; i < 40; i++) { c.strokeStyle = 'rgba(200,255,210,.15)'; c.lineWidth = 2 + r() * 4; c.beginPath(); c.moveTo(r() * 256, r() * 256); c.lineTo(r() * 256, r() * 256); c.stroke(); } });
    cell(GRIME, '#2a2620', () => { for (let i = 0; i < 200; i++) { c.fillStyle = `rgba(${r() * 120 | 0},${r() * 110 | 0},${r() * 90 | 0},.5)`; c.fillRect(r() * 256, r() * 256, 6 + r() * 30, 4 + r() * 20); } });
    cell(FLYER, '#b0a684', () => { c.fillStyle = '#6a3a30'; c.font = '700 70px Impact, Arial'; c.textAlign = 'center'; c.fillText('SALE', 128, 90, 230); c.fillText('50%', 128, 170, 230); cols(20, 190, 216, 60, 2); });
    cell(CARD, '#8a6a48', () => { for (let x = 0; x < 256; x += 8) { c.fillStyle = 'rgba(50,30,10,.18)'; c.fillRect(x, 0, 3, 256); } });
    cell(FOIL, '#9a9c9c', () => { for (let i = 0; i < 120; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},.15)`; c.beginPath(); const x = r() * 256, y = r() * 256; c.moveTo(x, y); c.lineTo(x + r() * 40, y + r() * 40); c.lineTo(x - r() * 30, y + r() * 30); c.fill(); } });
  });
}

/** Heap of rubbish filling a bin of inner radius R, its middle resting at height `top`. */
export function litter(R = 0.31, top = 0.5) {
  const geo = once('litter', () => {
    const r = rng(12), N = new SimplexNoise({ random: rng(5) }), matte = [], shiny = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    const put = (g, cell, x, y, z, rx = 0, ry = 0, rz = 0, list = matte, shade = 1) => {
      g.deleteAttribute('normal'); g.computeVertexNormals(); g = g.index ? g.toNonIndexed() : g;
      const uv = g.attributes.uv, n = uv.count, col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) uv.setXY(i, ((cell % 4) + 0.02 + 0.96 * uv.getX(i)) / 4, ((cell >> 2) + 0.02 + 0.96 * uv.getY(i)) / 4);
      g.applyMatrix4(m4.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1)));
      const p = g.attributes.position;
      // Deeper and nearer the wall is darker.
      for (let i = 0; i < n; i++) { const d = Math.hypot(p.getX(i), p.getZ(i)) / R, k = shade * Math.min(0.8, Math.max(0.15, 0.7 + (p.getY(i) - top) * 6)) * (1 - 0.45 * Math.max(0, d - 0.6) / 0.4); col.fill(k, i * 3, i * 3 + 3); }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); list.push(g);
    };
    const warp = (g, f) => { const p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { f(v.fromBufferAttribute(p, i)); p.setXYZ(i, v.x, v.y, v.z); } return g; };
    const crease = (x, y, z, s) => { const a = N.noise3d(x * s, y * s, z * s), b = N.noise3d(x * s * 2.3 + 9, y * s * 2.3, z * s * 2.3); return (0.5 - Math.sqrt(a * a + 0.02)) + 0.4 * (0.5 - Math.sqrt(b * b + 0.02)); };
    const ball = (rad, sq = 0.75) => { const o = r() * 50; return warp(new THREE.SphereGeometry(rad, 18, 12), v => { const k = 1 + crease(v.x + o, v.y, v.z, 1.1 / rad) * 0.6; v.multiplyScalar(k); v.y *= sq; }); };
    const sheet = (w, d, amp, curl = 0) => { const o = r() * 50; return warp(new THREE.PlaneGeometry(w, d, 14, 14).rotateX(-Math.PI / 2), v => { v.y = crease(v.x + o, 0, v.z, 14) * amp + curl * (v.x / w) ** 2 * 4 + N.noise(v.x * 6 + o, v.z * 6) * amp; }); };
    const can = crush => warp(new THREE.CylinderGeometry(0.033, 0.033, 0.12, 16, 6, true), v => { const t = v.y / 0.06, end = 1 - 0.18 * Math.max(0, Math.abs(t) - 0.7) / 0.3, dent = 1 - crush * (1 - t * t) * (0.6 + 0.4 * Math.sin(Math.atan2(v.z, v.x) * 2)); v.x *= end * dent; v.z *= end * (1 - crush * 0.3 * (1 - t * t)); v.y *= 1 - crush * 0.3; });
    const addCan = (cell, x, y, z, ry, tilt = 0, crush = 0.3) => {
      const M = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(Math.PI / 2 + tilt, ry, 0, 'YXZ')).setPosition(x, y, z), L = 0.06 * (1 - crush * 0.3);
      const parts = [[can(crush), cell], [new THREE.CircleGeometry(0.028, 16).rotateX(-Math.PI / 2).translate(0, L, 0), TIN], [new THREE.CircleGeometry(0.028, 16).rotateX(Math.PI / 2).translate(0, -L, 0), TIN]];
      for (const [g, c] of parts) put(g.applyMatrix4(M), c, 0, 0, 0, 0, 0, 0, shiny);
    };
    const around = (a, d) => [Math.cos(a) * d * R, Math.sin(a) * d * R];
    const papers = [NEWS, NEWS2, NEWS, WHITE, NEWS2, KRAFT, FLYER];

    put(new THREE.CircleGeometry(R * 1.02, 24).rotateX(-Math.PI / 2), GRIME, 0, top - 0.1, 0, 0, 0, 0, matte, 0.8);
    // Underlayer.
    for (let i = 0; i < 16; i++) { const [x, z] = around(i * 2.4, 0.2 + 0.65 * ((i * 0.37) % 1)); put(ball(0.06 + r() * 0.03), i % 4 ? papers[i % 7] : CARD, x, top - 0.07 + r() * 0.02, z, r(), r() * 6, r(), matte, 0.8); }
    // The bed of newsprint the phone lands on.
    put(sheet(0.3, 0.26, 0.008, 0.03), NEWS, 0.01, top - 0.012, 0.0, 0, 0.5);
    put(sheet(0.24, 0.2, 0.02, 0.05), NEWS2, -0.13, top - 0.03, 0.13, 0.15, 2.0);
    put(sheet(0.22, 0.2, 0.025, 0.06), NEWS, 0.15, top - 0.03, -0.13, -0.2, 1.2, 0.2);
    // Ring of bulkier things.
    for (let i = 0; i < 11; i++) { const [x, z] = around(i / 11 * 6.283 + r() * 0.3, 0.68 + r() * 0.15); put(ball(0.04 + r() * 0.03), papers[(i * 3) % 7], x, top + r() * 0.03, z, r() * 3, r() * 6, 0); }
    { const [x, z] = around(3.6, 0.62); put(warp(new THREE.BoxGeometry(0.13, 0.1, 0.16, 5, 4, 5), v => { const k = crease(v.x, v.y, v.z, 16) * 0.02; v.multiplyScalar(1 + k * 8); v.x *= 1 - v.z * 2; }), KRAFT, x, top + 0.03, z, 0.2, 0.8, 0.3); }
    { const [x, z] = around(5.5, 0.66); put(warp(new THREE.CylinderGeometry(0.075, 0.05, 0.09, 4, 2).rotateY(Math.PI / 4), v => { v.x += crease(v.x, v.y, v.z, 20) * 0.01; }), BOX, x, top + 0.04, z, 0.5, 0.4, 0.3); }
    { const [x, z] = around(0.6, 0.62); put(warp(new THREE.CylinderGeometry(0.042, 0.03, 0.11, 16, 4, true), v => { v.x *= 0.8 + 0.2 * Math.cos(v.y * 30); }), CUP, x, top + 0.03, z, 1.4, 2.2, 0); }
    { const [x, z] = around(4.6, 0.6); put(ball(0.05, 0.5), GREEN, x, top + 0.02, z, 0, 1, 0, shiny); }
    { const [x, z] = around(1.5, 0.6); addCan(CAN1, x, top + 0.03, z, 0.4, 0.2, 0.35); }
    { const [x, z] = around(2.2, 0.7); addCan(CAN3, x, top + 0.04, z, 1.9, -0.5, 0.1); }
    { const [x, z] = around(4.1, 0.8); addCan(CAN2, x, top + 0.06, z, 2.8, 0.3, 0.5); }
    for (let i = 0; i < 4; i++) { const [x, z] = around(i * 1.7 + 1, 0.6 + r() * 0.25); put(ball(0.025, 0.6), FOIL, x, top + 0.01, z, 0, i, 0, shiny); }
    for (let i = 0; i < 5; i++) { const a = i * 1.3 + 0.2, [x, z] = around(a, 0.86); put(sheet(0.16, 0.14, 0.02, 0.03), papers[(i + 2) % 7], x, top + 0.07, z, 0.9, -a - Math.PI / 2, 0); }
    return [mergeGeometries(matte), mergeGeometries(shiny)];
  });
  geo.forEach((g, i) => once('litter' + i, () => g));
  const map = once('litterTex', atlas);
  const g = new THREE.Group();
  const a = mesh(geo[0], once('litterA', () => new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })), 0, 0, 0, g);
  const b = mesh(geo[1], once('litterB', () => new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide })), 0, 0, 0, g);
  a.receiveShadow = b.receiveShadow = true; a.castShadow = b.castShadow = true;
  return g;
}

/** A late-nineties handset lying on its back, screen up, top toward -Z. state > 0 lights the display. */
export function handset(V) {
  const g = new THREE.Group(), body = std(0x1c1e22, 0.4, 0.1), LEN = 0.075;
  // Half width, half thickness and lift along the length: a gentle curve, a narrower waist, rounded ends.
  const sec = t => { const e = Math.sqrt(Math.max(0.02, 1 - Math.max(0, (Math.abs(t) - 0.82) / 0.18) ** 2)); return [0.025 * (0.92 + 0.08 * t * t) * (0.35 + 0.65 * e), 0.011 * (1 - 0.25 * Math.max(0, t)) * (0.4 + 0.6 * e), 0.012 + 0.005 * t * t]; };
  const topAt = z => { const [, h, y] = sec(z / LEN); return y + h; };
  const shell = once('phoneShell', () => {
    const s = new THREE.CylinderGeometry(1, 1, 2, 24, 24).rotateX(Math.PI / 2), p = s.attributes.position, sq = v => Math.sign(v) * Math.abs(v) ** 0.5;
    for (let i = 0; i < p.count; i++) { const t = Math.sin(p.getZ(i) * Math.PI / 2), [w, h, y] = sec(t); p.setXYZ(i, sq(p.getX(i)) * w, y + sq(p.getY(i)) * h, t * LEN); }
    s.deleteAttribute('normal'); s.deleteAttribute('uv'); const m = mergeVertices(s); m.computeVertexNormals(); return m;
  });
  mesh(shell, body, 0, 0, 0, g).castShadow = true;
  const oval = (c, x, y, rx, ry, a = 0) => { c.beginPath(); c.ellipse(x, y, rx, ry, a, 0, 7); c.fill(); };
  const face = once('phoneFace', () => new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, map: canvasTex(128, 384, c => {
    c.fillStyle = '#0c0d0e'; for (let i = 0; i < 3; i++) c.fillRect(44 + i * 16, 18, 8, 22);
    c.fillStyle = '#101112'; c.fillRect(12, 54, 104, 112);
    c.fillStyle = '#5a5e62'; oval(c, 34, 186, 18, 8, 0.2); oval(c, 94, 186, 18, 8, -0.2); oval(c, 64, 202, 16, 9);
    c.font = '700 15px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle';
    '123456789*0#'.split('').forEach((k, i) => { const x = 32 + (i % 3) * 32, y = 238 + (i / 3 | 0) * 32; c.fillStyle = '#3a3e44'; oval(c, x, y, 13, 10); c.fillStyle = '#a8a8a8'; c.fillText(k, x, y + 1); });
  }, { flip: true }) }));
  const strip = (w, z0, z1, lift) => { const s = new THREE.PlaneGeometry(w, z1 - z0, 1, 12).rotateX(-Math.PI / 2).translate(0, 0, (z0 + z1) / 2), p = s.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, topAt(p.getZ(i)) + lift); s.computeVertexNormals(); return s; };
  mesh(once('phoneSkin', () => strip(0.04, -0.062, 0.062, 0.0006)), face, 0, 0, 0, g);
  const lcd = once('phoneLcd', () => canvasTex(128, 112, (c, w, h) => {
    c.fillStyle = '#9fbf78'; c.fillRect(0, 0, w, h); c.fillStyle = '#1c2a14';
    for (let i = 0; i < 4; i++) { c.fillRect(6, 90 - i * 22, 6 + i * 3, 16); c.fillRect(w - 12 - i * 3, 90 - i * 22, 6 + i * 3, 16); }
    c.font = '700 24px monospace'; c.textAlign = 'center'; c.fillText('CALL', 64, 50); c.fillText('0:01', 64, 84);
  }, { flip: true }));
  const sm = new THREE.MeshBasicMaterial({ map: lcd, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  const zAt = y => -0.062 + y / 384 * 0.124;
  own(mesh(strip(0.028, zAt(62), zAt(158), 0.001), sm, 0, 0, 0, g), true);
  mesh(once('phoneAnt', () => new THREE.CapsuleGeometry(0.005, 0.022, 4, 8).rotateX(Math.PI / 2)), body, 0.013, 0.016, -0.084, g).castShadow = true;
  const fb = !V || isFallback(V.R);
  if (V && fb) { body.envMap = envMap(V.R); body.envMapIntensity = 0.4; }
  let t = 0;
  g.userData.update = (dt, d, p) => { t += dt; const k = fb ? 1 : 0.8 / (V.R.exposure || 1); sm.color.setScalar(p.state > 0 ? k * (0.85 + 0.15 * Math.sin(t * 6)) : k * 0.3); };
  return g;
}
