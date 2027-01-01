import * as THREE from 'three';
import { Geo } from './geo.js';
import { actorMaterial } from './mat.js';

export const DECK_Y = 0.115; // top of deck above ground
export const DECKS = [
  { id: 'classic', name: 'Servo Special', a: '#c8322a', b: '#f2c230', c: '#1d1d24', wheel: '#b8402a', pat: 0 },
  { id: 'flames', name: 'Hot Chook', a: '#17151c', b: '#f0641e', c: '#ffd23a', wheel: '#f1e6c8', pat: 1 },
  { id: 'checker', name: 'Milk Bar', a: '#f1ece0', b: '#1b1b1f', c: '#d8322a', wheel: '#3fb6a8', pat: 2 },
  { id: 'wave', name: 'Nobbys Swell', a: '#1f5fae', b: '#7fd6e8', c: '#ffffff', wheel: '#f4f0e6', pat: 3 },
  { id: 'toxic', name: 'Bin Night', a: '#5a2a82', b: '#9be22d', c: '#111111', wheel: '#9be22d', pat: 4 },
  { id: 'sunset', name: 'Southerly', a: '#ff7a3c', b: '#c2286b', c: '#2b1b54', wheel: '#ffcf4a', pat: 5 },
  { id: 'gold', name: 'Prime Time', a: '#d9a520', b: '#fff1b0', c: '#2433c9', wheel: '#ffffff', pat: 6 },
  { id: 'zebra', name: 'Crossing', a: '#e8e8e8', b: '#202020', c: '#ff3d7f', wheel: '#ff3d7f', pat: 7 },
];

const texCache = new Map();
function deckTex(d) {
  if (texCache.has(d.id)) return texCache.get(d.id);
  const c = document.createElement('canvas'); c.width = 128; c.height = 512;
  const g = c.getContext('2d');
  // left half: underside graphic, right half: grip
  g.fillStyle = d.a; g.fillRect(0, 0, 64, 512);
  g.save(); g.beginPath(); g.rect(0, 0, 64, 512); g.clip(); g.scale(0.5, 1); // draw in 128x512 space
  const W = 128;
  switch (d.pat) {
    case 0: g.fillStyle = d.b; for (let i = -2; i < 12; i++) { g.beginPath(); g.moveTo(0, i * 60); g.lineTo(W, i * 60 - 60); g.lineTo(W, i * 60 - 35); g.lineTo(0, i * 60 + 25); g.fill(); }
      g.fillStyle = d.c; g.beginPath(); g.arc(64, 256, 46, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = '44px Anton, Impact'; g.textAlign = 'center'; g.fillText('97', 64, 272); break;
    case 1: for (let i = 0; i < 7; i++) { g.fillStyle = i % 2 ? d.c : d.b; g.beginPath(); g.moveTo(i * 20 - 10, 512); g.quadraticCurveTo(i * 20 + 30, 300, i * 20, 120 + (i * 53) % 160); g.quadraticCurveTo(i * 20 + 10, 320, i * 20 + 30, 512); g.fill(); } break;
    case 2: g.fillStyle = d.b; for (let y = 0; y < 16; y++) for (let x = 0; x < 4; x++) if ((x + y) % 2) g.fillRect(x * 32, y * 32, 32, 32); g.fillStyle = d.c; g.fillRect(0, 220, W, 72); break;
    case 3: g.strokeStyle = d.b; g.lineWidth = 14; for (let i = 0; i < 9; i++) { g.beginPath(); for (let x = 0; x <= W; x += 8) g.lineTo(x, i * 64 + Math.sin(x / 20) * 14); g.stroke(); } g.fillStyle = d.c; g.beginPath(); g.arc(64, 200, 30, 0, 7); g.fill(); break;
    case 4: g.fillStyle = d.b; g.beginPath(); g.arc(64, 256, 54, 0, 7); g.fill(); g.fillStyle = d.c; g.fillRect(36, 236, 20, 24); g.fillRect(72, 236, 20, 24); g.fillRect(44, 276, 40, 10); g.fillStyle = d.b; for (let i = 0; i < 6; i++) g.fillRect(10 + i * 20, 300, 10, 40 + (i * 37) % 80); break;
    case 5: { const gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, d.c); gr.addColorStop(0.5, d.b); gr.addColorStop(1, d.a); g.fillStyle = gr; g.fillRect(0, 0, W, 512); g.fillStyle = '#ffd76a'; g.beginPath(); g.arc(64, 280, 44, 0, 7); g.fill(); g.fillStyle = d.b; for (let i = 0; i < 5; i++) g.fillRect(0, 285 + i * 10, W, 3 + i); break; }
    case 6: g.fillStyle = d.c; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { g.beginPath(); g.arc(36 + i * 28, 150 + j * 28, 10, 0, 7); g.fill(); } g.fillStyle = d.b; g.font = '60px Anton, Impact'; g.textAlign = 'center'; g.save(); g.translate(64, 340); g.rotate(-Math.PI / 2); g.fillText('LIVE', 0, 20); g.restore(); break;
    default: g.fillStyle = d.b; for (let i = 0; i < 14; i++) { g.beginPath(); g.moveTo(0, i * 40); g.bezierCurveTo(50, i * 40 - 20, 80, i * 40 + 30, W, i * 40); g.lineTo(W, i * 40 + 16); g.bezierCurveTo(80, i * 40 + 44, 50, i * 40, 0, i * 40 + 20); g.fill(); } g.fillStyle = d.c; g.fillRect(54, 0, 20, 512);
  }
  g.restore();
  g.fillStyle = '#26252a'; g.fillRect(64, 0, 64, 512);
  for (let i = 0; i < 2500; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.3)'; g.fillRect(64 + Math.random() * 64, Math.random() * 512, 1.5, 1.5); }
  g.fillStyle = d.b; g.fillRect(64, 60, 64, 10); g.fillRect(64, 442, 64, 10);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  texCache.set(d.id, t);
  return t;
}

const geoCache = new Map();
function boardGeo(d) {
  if (geoCache.has(d.id)) return geoCache.get(d.id);
  const deck = new Geo(), hw = new Geo();
  const L = 0.41, Wd = 0.108, N = 18, M = 6;
  const shape = t => { // t -1..1
    const z = t * L, a = Math.abs(z), end = Math.max(0, (a - 0.29) / 0.125);
    const w = Wd * Math.sqrt(Math.max(0.02, 1 - end * end));
    const kick = Math.max(0, a - 0.25) * 0.32;
    return { z, w, kick };
  };
  for (const side of [1, -1]) {
    const i0 = deck.count;
    for (let j = 0; j <= N; j++) {
      const { z, w, kick } = shape((j / N) * 2 - 1);
      for (let k = 0; k <= M; k++) {
        const u = (k / M) * 2 - 1;
        const y = kick + u * u * 0.008 - (side < 0 ? 0.014 : 0);
        deck.vert(u * w, y, z, 0, side, -Math.sign(z) * (kick > 0 ? 0.3 : 0) * side, (side > 0 ? 0.52 : 0.02) + (u * 0.5 + 0.5) * 0.46, j / N);
      }
    }
    for (let j = 0; j < N; j++) for (let k = 0; k < M; k++) {
      const a = i0 + j * (M + 1) + k, b = a + M + 1;
      side > 0 ? deck.quadI(a, b, b + 1, a + 1) : deck.quadI(a, a + 1, b + 1, b);
    }
  }
  hw.set('#c9a36a');
  for (const s of [1, -1]) for (let j = 0; j < N; j++) {
    const A = shape((j / N) * 2 - 1), Bq = shape(((j + 1) / N) * 2 - 1);
    const p = (q, dy) => [s * q.w, q.kick + 0.008 + dy, q.z];
    s > 0 ? hw.quad(p(Bq, -0.014), p(A, -0.014), p(A, 0), p(Bq, 0)) : hw.quad(p(A, -0.014), p(Bq, -0.014), p(Bq, 0), p(A, 0));
  }
  for (const z of [-0.19, 0.19]) {
    hw.set('#8d9096', 0, { gloss: 0.6 });
    hw.cbox(0, -0.022, z, 0.06, 0.014, 0.08);
    hw.cbox(0, -0.05, z, 0.05, 0.045, 0.035);
    hw.rod([-0.1, -DECK_Y + 0.03, z], [0.1, -DECK_Y + 0.03, z], 0.012, 0.012, 6);
    hw.rod([-0.07, -DECK_Y + 0.034, z], [0.07, -DECK_Y + 0.034, z], 0.016, 0.016, 6);
    hw.set(d.wheel, 0, { gloss: 0.3 });
    for (const s of [1, -1]) hw.rod([s * 0.075, -DECK_Y + 0.03, z], [s * 0.112, -DECK_Y + 0.03, z], 0.03, 0.03, 12, 'tb');
  }
  const r = { deck: deck.build(), hw: hw.build() };
  geoCache.set(d.id, r);
  return r;
}

let hwMat;
// Group origin is on the ground under the board centre; `spin` pivots at deck height.
export function makeBoard(i = 0) {
  const d = DECKS[i % DECKS.length];
  const g = boardGeo(d);
  hwMat ||= actorMaterial({ rim: 0.2 });
  const root = new THREE.Group(), tilt = new THREE.Group(), spin = new THREE.Group();
  root.add(tilt); tilt.add(spin); spin.position.y = DECK_Y;
  const a = new THREE.Mesh(g.deck, actorMaterial({ map: deckTex(d), rim: 0.2 }));
  const b = new THREE.Mesh(g.hw, hwMat);
  a.castShadow = b.castShadow = true; a.receiveShadow = true;
  spin.add(a, b);
  return { root, tilt, spin, deck: d };
}

let canGeo, canMat;
export function makeCan() {
  if (!canGeo) {
    const g = new Geo();
    const h = 0.125, r = 0.034;
    g.set('#c9ccd2', 0, { gloss: 0.8 }); g.cyl(0, -h / 2, 0, r * 0.8, r, 0.012, 14, 'b'); g.cyl(0, h / 2 - 0.012, 0, r, r * 0.82, 0.012, 14, 't');
    g.set('#f1efe9', 0, { gloss: 0.6 }); g.cyl(0, -h / 2 + 0.012, 0, r, r, h - 0.024, 14, '');
    g.set('#c8202c', 0, { gloss: 0.6 }); g.cyl(0, -0.022, 0, r * 1.02, r * 1.02, 0.04, 14, '');
    g.set('#1d2a6b', 0, { gloss: 0.6 }); g.cyl(0, 0.022, 0, r * 1.02, r * 1.02, 0.012, 14, ''); g.cyl(0, -0.036, 0, r * 1.02, r * 1.02, 0.01, 14, '');
    g.set('#f1efe9', 0, { gloss: 0.6 });
    for (let k = 0; k < 3; k++) { g.push(0, 0, 0, k * 2.1); g.cbox(0, -0.002, r * 1.01, 0.03, 0.014, 0.004); g.pop(); }
    canGeo = g.build(); canMat = actorMaterial({ rim: 0.3 });
  }
  const m = new THREE.Mesh(canGeo, canMat); m.castShadow = true;
  return m;
}
