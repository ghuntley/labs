// An illuminated storybook whose pages are painted here and turn with prop state.
import { build as base } from '../kit/view.js';
import { random } from '../../../engine/math.js';

const W = 512, H = 680, PW = 0.9, PH = 1.2;
const INK = '#3a2412', GOLD = '#c8962a', RED = '#a8261c', BLUE = '#24448a', GREEN = '#3f7a34';

function poly(c, pts, fill, lw = 4) { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fillStyle = fill; c.fill(); if (lw) { c.strokeStyle = INK; c.lineWidth = lw; c.stroke(); } }
function circ(c, x, y, r, fill, lw = 4) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = fill; c.fill(); if (lw) { c.strokeStyle = INK; c.lineWidth = lw; c.stroke(); } }
function line(c, pts, col = INK, lw = 4) { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke(); }
function lady(c, x, y, k = 1, gown = BLUE, skin = '#f0c8a0') {
  c.save(); c.translate(x, y); c.scale(k, k);
  circ(c, 0, -150, 34, '#b8481c'); line(c, [[24, -140], [36, -90], [30, -60]], '#b8481c', 14);
  poly(c, [[-18, -118], [18, -118], [52, 0], [-52, 0]], gown); line(c, [[-46, -14], [46, -14]], GOLD, 8); line(c, [[0, -110], [0, -18]], GOLD, 5);
  line(c, [[-16, -108], [-44, -70]], gown, 12); line(c, [[16, -108], [44, -76]], gown, 12);
  circ(c, 0, -146, 24, skin); circ(c, -8, -148, 3, INK, 0); circ(c, 8, -148, 3, INK, 0); line(c, [[-7, -136], [0, -133], [7, -136]], RED, 3);
  poly(c, [[-20, -166], [-22, -190], [-10, -176], [0, -196], [10, -176], [22, -190], [20, -166]], '#e8b830', 3);
  c.restore();
}
function towerArt(c, x, y, k = 1, wall = '#8a90a8') {
  c.save(); c.translate(x, y); c.scale(k, k);
  poly(c, [[-40, 0], [-30, -200], [30, -200], [40, 0]], wall); poly(c, [[-48, -200], [48, -200], [48, -260], [-48, -260]], wall);
  poly(c, [[-60, -260], [0, -360], [60, -260]], BLUE);
  for (let i = 0; i < 8; i++) line(c, [[-20 + (i % 2) * 20, -20 - i * 22], [-4 + (i % 2) * 20, -20 - i * 22]], INK, 2);
  poly(c, [[-12, -210], [-12, -238], [0, -250], [12, -238], [12, -210]], '#f0c040', 3);
  c.restore();
}
function dragonArt(c, x, y, k = 1) {
  c.save(); c.translate(x, y); c.scale(k, k);
  poly(c, [[0, -80], [60, -230], [90, -170], [140, -190], [130, -130], [170, -120], [60, -60]], '#7a1c24');
  c.lineCap = 'round'; line(c, [[-90, -150], [-60, -90], [20, -60], [110, -40], [150, 10], [90, 30]], INK, 50); line(c, [[-90, -150], [-60, -90], [20, -60], [110, -40], [150, 10], [90, 30]], '#b0302c', 42);
  poly(c, [[-70, -180], [-150, -160], [-160, -140], [-110, -138], [-150, -120], [-80, -128]], '#b0302c');
  poly(c, [[-90, -176], [-60, -215], [-74, -170]], GOLD, 3); circ(c, -104, -160, 6, '#f8d040', 2);
  for (let i = 0; i < 5; i++) poly(c, [[-160, -136], [-230 - i * 14, -170 + i * 18], [-200, -150 + i * 12]], i % 2 ? '#f0a020' : '#e05018', 2);
  c.restore();
}
function knight(c, x, y, k = 1, col = BLUE) {
  c.save(); c.translate(x, y); c.scale(k, k);
  line(c, [[-10, -50], [-14, 0]], '#8a90a0', 14); line(c, [[10, -50], [14, 0]], '#8a90a0', 14);
  poly(c, [[-22, -120], [22, -120], [18, -45], [-18, -45]], col);
  circ(c, 0, -140, 20, '#a8b0bc'); line(c, [[-12, -142], [12, -142]], INK, 5); poly(c, [[0, -158], [20, -185], [26, -160]], RED, 3);
  line(c, [[34, 0], [34, -210]], '#6a4a2a', 6); poly(c, [[34, -210], [80, -196], [34, -182]], RED, 3);
  poly(c, [[-44, -110], [-8, -110], [-10, -76], [-26, -58], [-42, -76]], '#e8b830'); line(c, [[-26, -106], [-26, -64]], RED, 6);
  c.restore();
}
function ogre(c, x, y, k = 1, bride) {
  c.save(); c.translate(x, y); c.scale(k, k);
  poly(c, [[-50, -120], [50, -120], [bride ? 70 : 50, 0], [bride ? -70 : -50, 0]], bride ? '#f4ecdc' : '#e8dcc0');
  if (!bride) { poly(c, [[-50, -120], [-20, -120], [-26, -30], [-50, -30]], '#6a4424'); poly(c, [[50, -120], [20, -120], [26, -30], [50, -30]], '#6a4424'); }
  for (const s of [-1, 1]) { line(c, [[s * 30, -170], [s * 54, -190]], '#7a9a30', 10); circ(c, s * 56, -192, 9, '#7a9a30', 3); }
  if (bride) circ(c, 0, -164, 46, '#b8481c');
  circ(c, 0, -156, 38, '#8aa838'); circ(c, -13, -164, 5, INK, 0); circ(c, 13, -164, 5, INK, 0); line(c, [[-16, -142], [0, -134], [16, -142]], INK, 4);
  if (bride) poly(c, [[-16, -196], [-18, -216], [0, -204], [18, -216], [16, -196]], '#e8b830', 3);
  c.restore();
}
function hills(c, x, y, w, h) { c.fillStyle = GREEN; c.beginPath(); c.moveTo(x, y + h); c.quadraticCurveTo(x + w * 0.3, y + h * 0.55, x + w * 0.6, y + h * 0.8); c.quadraticCurveTo(x + w * 0.8, y + h * 0.7, x + w, y + h * 0.75); c.lineTo(x + w, y + h); c.fill(); c.strokeStyle = INK; c.lineWidth = 4; c.stroke(); }
function sky(c, x, y, w, h, col, r) { c.fillStyle = col; c.fillRect(x, y, w, h); c.fillStyle = 'rgba(240,200,90,.7)'; for (let i = 0; i < 40; i++) { c.beginPath(); c.arc(x + r() * w, y + r() * h, 3, 0, 7); c.fill(); } }

const ART = [
  (c, x, y, w, h, r) => { sky(c, x, y, w, h, '#e8c878', r); hills(c, x, y, w, h); towerArt(c, x + w * 0.75, y + h * 0.8, 0.7, '#d8a060'); lady(c, x + w * 0.36, y + h * 0.95, 1.5); },
  (c, x, y, w, h, r) => { sky(c, x, y, w, h, '#2a2a5a', r); for (let i = 0; i < 3; i++) { c.beginPath(); c.ellipse(x + w / 2, y + h * 0.6, 120 - i * 20, 40 + i * 30, i, 0, 5); c.strokeStyle = ['#e8c040', '#c070e0', '#80d0f0'][i]; c.lineWidth = 6; c.stroke(); } circ(c, x + 70, y + 70, 36, '#f0c040'); circ(c, x + w - 70, y + 70, 32, '#e8e8f0'); circ(c, x + w - 56, y + 62, 28, '#2a2a5a', 0); lady(c, x + w / 2, y + h * 0.95, 1.4, '#6a3a8a'); },
  (c, x, y, w, h, r) => { sky(c, x, y, w, h, '#e8a860', r); poly(c, [[x, y + h], [x + w * 0.6, y + h * 0.62], [x + w, y + h]], '#6a4a40'); c.fillStyle = '#e05a18'; c.fillRect(x, y + h - 30, w, 30); towerArt(c, x + w * 0.72, y + h * 0.75, 0.72); dragonArt(c, x + w * 0.5, y + h * 0.78, 0.95); },
  (c, x, y, w, h, r) => { sky(c, x, y, w, h, '#d8c8a0', r); hills(c, x, y, w, h); [RED, BLUE, GREEN, '#6a3a8a'].forEach((col, i) => knight(c, x + 70 + i * 85, y + h - 20 - (i % 2) * 40, 1.15, col)); },
  (c, x, y, w, h, r) => { sky(c, x, y, w, h, '#3a5aa0', r); poly(c, [[x + 40, y + h], [x + 40, y + 140], [x + w / 2, y + 20], [x + w - 40, y + 140], [x + w - 40, y + h]], '#f0dca0'); lady(c, x + w * 0.4, y + h - 20, 1.4); knight(c, x + w * 0.66, y + h - 20, 1.45, RED); heartArt(c, x + w * 0.53, y + 110, 26); },
  (c, x, y, w, h, r) => { sky(c, x, y, w, h, '#f0b060', r); hills(c, x, y, w, h); c.beginPath(); c.arc(x + w / 2, y + h * 0.6, 150, Math.PI, 0); c.strokeStyle = '#6a4424'; c.lineWidth = 14; c.stroke(); for (let i = 0; i <= 10; i++) circ(c, x + w / 2 + Math.cos(Math.PI + i * 0.314) * 150, y + h * 0.6 + Math.sin(Math.PI + i * 0.314) * 150, 13, i % 2 ? '#f4a0c0' : '#fff', 3); ogre(c, x + w * 0.34, y + h - 24, 1.15); ogre(c, x + w * 0.68, y + h - 24, 1.0, true); heartArt(c, x + w / 2, y + 150, 24); },
];
function heartArt(c, x, y, r) { c.beginPath(); c.moveTo(x, y + r); c.bezierCurveTo(x - r * 1.6, y - r * 0.2, x - r * 0.6, y - r * 1.4, x, y - r * 0.4); c.bezierCurveTo(x + r * 0.6, y - r * 1.4, x + r * 1.6, y - r * 0.2, x, y + r); c.fillStyle = RED; c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.stroke(); }
const TEXT = [
  ['Long ago', 'in a kingdom far from anywhere there lived a princess of rare beauty.'],
  ['A dreadful', 'curse lay upon her, and nothing could lift it save the first kiss of her one true love.'],
  ['So they', 'shut her away in a castle, watched over by a fearsome dragon that breathed fire.'],
  ['Knight', 'after gallant knight rode out to win her freedom. Not one came home.'],
  ['And there', 'she waited, in the topmost chamber of the highest tower, for her true love.'],
  ['And they', 'all lived muddily ever after.'],
];

function paper(seed) {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d'), r = random(seed);
  c.fillStyle = '#ecd9a8'; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 160; i++) { c.fillStyle = `rgba(140,90,30,${r() * 0.06})`; c.beginPath(); c.arc(r() * W, r() * H, 10 + r() * 60, 0, 7); c.fill(); }
  const g = c.createRadialGradient(W / 2, H / 2, 150, W / 2, H / 2, 460); g.addColorStop(0, 'rgba(120,70,20,0)'); g.addColorStop(1, 'rgba(110,60,20,.45)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.strokeStyle = GOLD; c.lineWidth = 8; c.strokeRect(26, 26, W - 52, H - 52); c.strokeStyle = RED; c.lineWidth = 3; c.strokeRect(38, 38, W - 76, H - 76);
  for (let i = 0; i < 12; i++) { c.fillStyle = i % 2 ? BLUE : RED; c.fillRect(52 + i * 34, H - 78, 30, 26); circ(c, 67 + i * 34, H - 65, 6, '#e8c050', 0); }
  return { cv, c, r };
}
function artPage(i) {
  const { cv, c, r } = paper(i * 7 + 1), x = 56, y = 60, w = W - 112, h = 500;
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); ART[i](c, x, y, w, h, r); c.restore();
  c.strokeStyle = INK; c.lineWidth = 6; c.strokeRect(x, y, w, h); c.strokeStyle = GOLD; c.lineWidth = 3; c.strokeRect(x + 6, y + 6, w - 12, h - 12);
  return cv;
}
function textPage(i) {
  const { cv, c, r } = paper(i * 13 + 5), [head, body] = TEXT[i];
  c.fillStyle = i % 2 ? BLUE : RED; c.fillRect(64, 70, 120, 120); c.strokeStyle = GOLD; c.lineWidth = 6; c.strokeRect(70, 76, 108, 108);
  c.fillStyle = '#f4d060'; c.font = 'bold 100px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(head[0], 124, 136);
  c.textAlign = 'left'; c.fillStyle = INK; c.font = 'italic bold 44px Georgia, serif'; c.fillText(head.slice(1), 200, 110);
  c.font = 'italic 34px Georgia, serif'; let ln = '', y = 166, x = 200;
  for (const w of body.split(' ')) { const max = W - 64 - x; if (c.measureText(ln + w).width > max) { c.fillText(ln, x, y); ln = ''; y += 50; x = 64; } ln += w + ' '; }
  c.fillText(ln, x, y);
  for (y += 70; y < H - 110; y += 34) { let xx = 70; while (xx < W - 110) { const l = 20 + r() * 60; line(c, [[xx, y], [xx + l, y + (r() - 0.5) * 3]], 'rgba(58,36,18,.45)', 5); xx += l + 14; } }
  return cv;
}
function coverArt() {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
  c.fillStyle = '#2f5a24'; c.fillRect(0, 0, W, H); c.strokeStyle = '#d8a840'; c.lineWidth = 12; c.strokeRect(30, 30, W - 60, H - 60); c.lineWidth = 4; c.strokeRect(52, 52, W - 104, H - 104);
  for (const [x, y] of [[52, 52], [W - 52, 52], [52, H - 52], [W - 52, H - 52]]) circ(c, x, y, 26, '#d8a840', 0);
  c.fillStyle = '#e8c050'; c.font = 'bold 110px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Shrek', W / 2, H / 2 - 20);
  for (const s of [-1, 1]) { line(c, [[W / 2 + s * 30, 470], [W / 2 + s * 80, 430]], '#d8a840', 12); circ(c, W / 2 + s * 84, 426, 14, '#d8a840', 0); }
  return cv;
}

export function build(ctx) {
  return base(ctx, { async build(K) {
    const { THREE, R } = K, N = ART.length;
    const tex = cv => { const t = K.own(new THREE.CanvasTexture(cv)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
    const mat = (cv, side = THREE.FrontSide) => { const m = K.own(new THREE.MeshStandardMaterial({ map: tex(cv), roughness: 0.85, side })); return R.surface?.(m, { finish: { kind: 'paper', wear: 0, weather: 0.1, imperfect: 0.3, sss: 0.3 } }) || m; };
    const book = K.add(new THREE.Group(), [0, 1.2, 0]); book.rotation.x = 0.35;
    const leather = R.material('leather', { tint: '#c8a080' }), parch = R.material('parchment'), wood = R.material('wood_dark');
    const box = (w, h, d, m, x, y, z, p = book) => { const o = new THREE.Mesh(K.own(new THREE.BoxGeometry(w, h, d)), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
    box(2.6, 0.1, 1.7, wood, 0, -0.2, 0); box(2.6, 0.12, 0.06, wood, 0, -0.12, 0.84);
    const stand = new THREE.Mesh(K.own(new THREE.CylinderGeometry(0.15, 0.3, 1.1, 12)), wood); K.add(stand, [0, 0.5, 0]);
    const floor = new THREE.Mesh(K.own(new THREE.CircleGeometry(6, 32).rotateX(-Math.PI / 2)), R.material('wood_plank', { tint: '#806850' })); floor.receiveShadow = true; K.add(floor);
    // right half fixed, left half swings shut over it
    const left = new THREE.Group(); book.add(left);
    box(PW + 0.08, 0.04, PH + 0.1, leather, PW / 2, -0.12, 0); box(PW, 0.1, PH, parch, PW / 2, -0.05, 0);
    box(PW + 0.08, 0.04, PH + 0.1, leather, -PW / 2, -0.12, 0, left); box(PW, 0.1, PH, parch, -PW / 2, -0.05, 0, left);
    const front = new THREE.Mesh(K.own(new THREE.PlaneGeometry(PW + 0.08, PH + 0.1).rotateX(Math.PI / 2).rotateZ(Math.PI)), mat(coverArt())); front.position.set(-PW / 2, -0.142, 0); left.add(front);
    const sheet = (m, dir, p) => { const g = K.own(new THREE.PlaneGeometry(PW, PH, 12, 1).rotateX(-Math.PI / 2)); if (dir < 0) g.rotateZ(Math.PI); g.translate(PW / 2, 0, 0); const o = new THREE.Mesh(g, m); o.receiveShadow = true; p.add(o); return o; };
    const arts = ART.map((_, i) => mat(artPage(i))), texts = TEXT.map((_, i) => mat(textPage(i)));
    const rightPage = sheet(arts[0], 1, book); rightPage.position.y = 0.002;
    const leftPage = new THREE.Mesh(K.own(new THREE.PlaneGeometry(PW, PH).rotateX(-Math.PI / 2)), texts[0]); leftPage.position.set(-PW / 2, 0.002, 0); left.add(leftPage);
    const leaf = new THREE.Group(); book.add(leaf);
    const f = sheet(arts[0], 1, leaf), b = sheet(texts[1], -1, leaf);
    const bend = (o, k) => { const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / PW; p.setY(i, Math.sin(u * Math.PI) * k); } p.needsUpdate = true; o.geometry.computeVertexNormals(); };
    const show = st => {
      const i = Math.min(N - 1, Math.floor(st + 1e-4)), u = st - i, turning = u > 0.001 && i < N - 1;
      leftPage.material = texts[i]; rightPage.material = arts[turning ? i + 1 : i]; leaf.visible = turning;
      if (turning) { f.material = arts[i]; b.material = texts[i + 1]; leaf.rotation.z = u * Math.PI; leaf.position.y = 0.006; const k = -Math.sin(u * Math.PI) * 0.12; bend(f, k); bend(b, k); }
    };
    const P = (set, id) => { const o = new THREE.Group(); o.userData.fixed = true; o.userData.set = set; K.root.add(o); K.props[id] = o; };
    P(show, 'page');
    P(st => { left.rotation.z = -st * Math.PI; left.position.y = st * 0.01; }, 'cover');
    P(st => { rightPage.visible = st < 1; rightPage.position.set(st * 1.6, 0.002 + st * 0.8, st * 0.6); rightPage.rotation.set(st * 0.6, st * 1.2, st * 1.5); }, 'torn');
    return { terrain: false };
  } });
}
