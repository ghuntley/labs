// Lofted 90s traffic. Forward is +z, origin on the ground at the centre.
import * as THREE from 'three';
import { Geo, rgb, mulc } from './geo.js';
import { actorMaterial, signMaterial } from './mat.js';
import { Atlas, uvs, FONT, fitText, nineDots } from './signs.js';
import { KINDS, PAINTS } from '../vehicles.js';
import { lerp } from '../util.js';

// profile per kind: [clearance, belt, roof, noseTop, tailTop, cabinFront(z of screen base), roofFront, roofBack, cabinBack, boxy]
// z values as fractions of hl, +front.
const SHAPES = {
  sedan: { cl: 0.24, belt: 0.92, nose: 0.72, tail: 0.9, cf: 0.36, rf: 0.1, rb: -0.36, cb: -0.62, boxy: 0 },
  sedan80: { cl: 0.24, belt: 0.9, nose: 0.8, tail: 0.9, cf: 0.34, rf: 0.14, rb: -0.4, cb: -0.56, boxy: 1 },
  wagon: { cl: 0.24, belt: 0.92, nose: 0.72, tail: 0.92, cf: 0.36, rf: 0.1, rb: -0.86, cb: -0.97, boxy: 0 },
  hatch: { cl: 0.22, belt: 0.9, nose: 0.7, tail: 0.9, cf: 0.42, rf: 0.08, rb: -0.62, cb: -0.95, boxy: 0 },
  ute: { cl: 0.28, belt: 0.95, nose: 0.78, tail: 0.95, cf: 0.4, rf: 0.18, rb: -0.12, cb: -0.16, boxy: 0.5, tray: true },
  van: { cl: 0.3, belt: 1.05, nose: 0.95, tail: 1.05, cf: 0.86, rf: 0.55, rb: -0.97, cb: -0.99, boxy: 1, panel: true },
  fourwd: { cl: 0.36, belt: 1.18, nose: 1.08, tail: 1.18, cf: 0.42, rf: 0.24, rb: -0.93, cb: -0.98, boxy: 1 },
  ranger: { cl: 0.36, belt: 1.12, nose: 1.02, tail: 1.12, cf: 0.42, rf: 0.22, rb: -0.14, cb: -0.18, boxy: 1, tray: true },
};
SHAPES.taxi = SHAPES.cop = SHAPES.sedan; SHAPES.promo = SHAPES.fourwd; SHAPES.news = SHAPES.van;

let atlas, decalMat, bodyMat;
function decals() {
  if (atlas) return atlas;
  atlas = new Atlas(1024, 1);
  const A = atlas;
  A.get('promoRear', 256, 200, (g, w, h) => {
    // upper: rear window banner. lower: tailgate stickers
    g.clearRect(0, 0, w, h);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#f2c81e'; fitText(g, 'DAVO/SHIRL', w / 2, 30, w - 30, 40);
    g.fillStyle = '#f4f4f4'; fitText(g, 'now on breakfast', w / 2, 58, w - 60, 17, FONT.body, '700'); fitText(g, 'weekdays from 6am', w / 2, 76, w - 50, 20, FONT.body, '700');
  });
  A.get('promoGate', 256, 110, (g, w, h) => {
    for (const x of [38, w - 38]) { g.fillStyle = '#2a3a9a'; g.beginPath(); g.ellipse(x, 26, 30, 18, -0.2, 0, 7); g.fill(); g.fillStyle = '#e02a4a'; g.font = `italic 900 24px ${FONT.head}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ZK', x, 27); }
    g.fillStyle = '#333'; g.font = `20px ${FONT.hand}`; g.textAlign = 'center'; g.fillText('Outbacker', w / 2, 24);
    g.fillStyle = '#c8202c'; g.font = `700 20px ${FONT.body}`; g.fillText('The', 34, 92); g.fillText('Breakfast', w / 2, 92);
    g.fillStyle = '#f2b81e'; g.fillRect(62, 82, 26, 20); g.fillRect(w - 70, 82, 44, 20);
  });
  A.get('plate', 128, 40, (g, w, h) => { g.fillStyle = '#f2c81e'; g.fillRect(0, 0, w, h); g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, 'SK8·97', w / 2, 22, w - 12, 30); });
  A.get('plateB', 128, 40, (g, w, h) => { g.fillStyle = '#15151a'; g.fillRect(0, 0, w, h); g.fillStyle = '#eee'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, 'ZK·977', w / 2, 22, w - 12, 30); });
  const side = (key, w, h, fn) => A.get(key, w, h, fn);
  side('promoSide', 512, 96, (g, w, h) => { g.fillStyle = '#2a3a9a'; g.beginPath(); g.moveTo(0, h); g.lineTo(60, 10); g.lineTo(w, 10); g.lineTo(w - 40, h); g.fill(); g.fillStyle = '#f2c81e'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, 'ZK-FM 97.7', w / 2, h / 2 + 6, w - 140, 64); });
  side('copSide', 512, 96, (g, w, h) => { for (let i = 0; i < 32; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#fff' : '#1c3fb0'; g.fillRect(i * 16, 64 + j * 16, 16, 16); } g.fillStyle = '#1c3fb0'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, 'POLICE', w / 2, 32, 300, 58); });
  side('rangerSide', 512, 96, (g, w, h) => { g.fillStyle = '#e86a1c'; g.fillRect(0, 70, w, 22); g.fillStyle = '#1d3550'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, 'COUNCIL RANGER', w / 2, 36, w - 40, 56); });
  side('newsSide', 512, 160, (g, w, h) => { g.fillStyle = '#2433c9'; g.fillRect(0, 20, w, 110); nineDots(g, 40, 50, 25); g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'middle'; fitText(g, 'NEWS 3', 130, 78, 360, 96); });
  side('taxiTop', 128, 40, (g, w, h) => { g.fillStyle = '#fff6d0'; g.fillRect(0, 0, w, h); g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, 'TAXI', w / 2, 22, w - 10, 32); });
  side('busSide', 512, 80, (g, w, h) => { g.fillStyle = '#f2c81e'; g.fillRect(0, 0, w, h); g.fillStyle = '#c8202c'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, 'FIZZ COLA · TASTE THE 90s', w / 2, 42, w - 30, 56); });
  side('busDest', 256, 48, (g, w, h) => { g.fillStyle = '#111'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffa020'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, '100 CITY', w / 2, 26, w - 20, 44, FONT.mono); });
  decalMat = signMaterial(A.texture());
  return atlas;
}
const D = k => uvs(atlas.map.get(k));

function wheel(g, x, y, z, r, w) {
  const s = Math.sign(x);
  g.set('#1a1a1c', 0, { gloss: 0.1 }); g.rod([x - (s * w) / 2, y, z], [x + (s * w) / 2, y, z], r, r, 14, 'tb');
  g.set('#b8bcc2', 0, { gloss: 0.8 }); g.rod([x + s * (w / 2 - 0.02), y, z], [x + s * (w / 2 + 0.012), y, z], r * 0.62, r * 0.58, 10, 't');
  g.set('#3a3c40'); for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283; g.cbox(x + s * (w / 2 + 0.014), y + Math.cos(a) * r * 0.36, z + Math.sin(a) * r * 0.36, 0.01, r * 0.16, r * 0.16); }
}

// Cross-section ring in x/y at station z.
function section(z, hw, y0, y1, round, tumble = 0) {
  const pts = [], n = 3;
  const top = hw - tumble;
  // right side bottom -> top -> left side -> bottom (counter-clockwise seen from +z)
  const half = [[hw * 0.9, y0], [hw, y0 + (y1 - y0) * 0.25], [hw, lerp(y0, y1, 0.6)]];
  for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI / 2; half.push([top - round + Math.cos(a) * round, y1 - round + Math.sin(a) * round]); }
  for (const p of half) pts.push([p[0], p[1], z]);
  for (let i = half.length - 1; i >= 0; i--) pts.push([-half[i][0], half[i][1], z]);
  return pts;
}

function buildCar(kind) {
  const K = KINDS[kind], S = SHAPES[kind], g = new Geo(), d = new Geo();
  const { hl, hw, h } = K;
  const fixed = { promo: '#cfc6ba', cop: '#f0f0f0', ranger: '#f0f0f0', news: '#f0f0f0', taxi: '#f0c020' }[kind];
  const paint = fixed ? rgb(fixed) : [1, 1, 1], pl = fixed ? 0 : 1;
  const P = (k = 1, gl = 0.55) => g.set(mulc(paint, k), pl, { gloss: gl });
  const boxy = S.boxy, rd = lerp(0.16, 0.07, boxy);
  // lower body
  const N = 12;
  const mk = (z, k, cut = 0) => { const f = z / hl; let top = S.belt; if (f > S.cf) top = lerp(S.belt, S.nose, Math.min(1, (f - S.cf) / (1 - S.cf)) ** 1.3); if (f < S.cb) top = lerp(S.belt, S.tail, Math.min(1, (S.cb - f) / Math.max(0.01, 1 + S.cb))); return section(z, hw * k - cut, S.cl + cut * 0.8, top - cut, rd, 0.03); };
  const e = lerp(0.22, 0.08, boxy);
  const cut = lerp(0.1, 0.03, boxy), mid = [];
  for (let i = 1; i < N; i++) mid.push(mk(lerp(-hl + e, hl - e, i / N), 1));
  const rings = [mk(-hl, 1, cut), mk(-hl + e * 0.4, 0.985), mk(-hl + e, 1), ...mid, mk(hl - e, 1), mk(hl - e * 0.4, 0.98), mk(hl, 1, cut)];
  P();
  g.loft(rings, { capA: true, capB: true, col: (r, k, p) => mulc(paint, p[1] < S.cl + 0.12 ? 0.6 : 1) });

  // greenhouse
  const yb = S.belt - 0.03, gw = hw - 0.07, tw = hw - lerp(0.24, 0.13, boxy);
  const zc0 = S.cb * hl, zc1 = S.cf * hl, zr0 = S.rb * hl, zr1 = S.rf * hl;
  const glass = (k = 1) => g.set(mulc('#151a22', k), 0, { gloss: 0.45 });
  // sides
  const A = [gw, yb, zc1], B = [gw, yb, zc0], C = [tw, h - 0.04, zr0], Dd = [tw, h - 0.04, zr1];
  const mir = p => [-p[0], p[1], p[2]];
  const L3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  for (const s of [1, -1]) {
    const f = s > 0 ? p => p : mir;
    const q = (a, b, c, dd) => (s > 0 ? g.quad(f(a), f(b), f(c), f(dd)) : g.quad(f(b), f(a), f(dd), f(c)));
    // a front-bottom, b rear-bottom
    if (S.panel) {
      const zm = lerp(zc1, zc0, 0.3), zt = lerp(zr1, zr0, 0.22);
      glass(); q(A, [gw, yb, zm], [tw, h - 0.04, zt], Dd);
      P(); q([gw, yb, zm], B, C, [tw, h - 0.04, zt]);
    } else { glass(); q(A, B, C, Dd); }
    // pillars
    P(0.95);
    const off = p => [p[0] + 0.012, p[1], p[2]];
    const pil = (t0, t1, u0 = t0, u1 = t1) => q(off(L3(A, B, t0)), off(L3(A, B, t1)), off(L3(Dd, C, u1)), off(L3(Dd, C, u0)));
    pil(0, 0.05, 0, 0.07);
    if (!S.panel) { pil(S.tray ? 0.9 : 0.86, 1, S.tray ? 0.88 : boxy ? 0.9 : 0.8, 1); if (!S.tray) pil(0.47, 0.52, 0.45, 0.52); if (S.cb < -0.9) pil(0.72, 0.75, 0.7, 0.74); }
  }
  glass(1.2); g.quad(mir(A), A, Dd, mir(Dd)); // screen
  if (S.panel && kind !== 'news') { P(); } else glass();
  g.quad(B, mir(B), mir(C), C);
  // roof
  P(); const rr = 0.05;
  g.loft([zr0 - 0.02, lerp(zr0, zr1, 0.1), lerp(zr0, zr1, 0.9), zr1 + 0.02].map((z, i) => { const w = tw + (i % 3 ? 0.02 : -0.01), y = h + (i % 3 ? 0.02 : -0.01); return [[w, h - 0.07, z], [w, y - rr * 0.5, z], [w - rr, y, z], [-w + rr, y, z], [-w, y - rr * 0.5, z], [-w, h - 0.07, z]]; }), { capA: true, capB: true });

  if (S.tray) { g.set('#2a2a2c'); g.boxMM(-hw + 0.1, S.belt - 0.02, -hl + 0.12, hw - 0.1, S.belt + 0.012, zc0 - 0.08); if (kind === 'ranger') { g.set('#e8e8e8', 0, { gloss: 0.4 }); g.boxMM(-hw + 0.06, S.belt, -hl + 0.08, hw - 0.06, h - 0.08, zc0 - 0.06); } else { g.set('#888', 0, { gloss: 0.7 }); for (const s of [-1, 1]) g.rod([s * 0.8, S.belt, zc0 - 0.15], [s * 0.7, h, zc0 - 0.15], 0.04); g.rod([-0.7, h, zc0 - 0.15], [0.7, h, zc0 - 0.15], 0.04); } }

  // wheels and arches
  const wr = S.cl > 0.33 ? 0.39 : kind === 'van' || kind === 'news' ? 0.35 : 0.32, wz = hl * (kind === 'hatch' ? 0.64 : 0.62);
  for (const s of [-1, 1]) for (const z of [-wz, wz]) {
    wheel(g, s * (hw - 0.13), wr, z, wr, 0.25);
    g.set('#0c0c0e'); const x = s * (hw + 0.006);
    for (let i = 0; i < 8; i++) { const a0 = (i / 8) * Math.PI, a1 = ((i + 1) / 8) * Math.PI, R = wr + 0.07; const p0 = [x, wr + Math.sin(a0) * R, z + Math.cos(a0) * R], p1 = [x, wr + Math.sin(a1) * R, z + Math.cos(a1) * R], c = [x, Math.max(S.cl, wr - 0.05), z]; s > 0 ? g.tri3(c, p1, p0) : g.tri3(c, p0, p1); }
  }
  // bumpers, lights, trim
  const bump = boxy ? '#2a2a2e' : mulc(paint, 0.8);
  g.set(bump, boxy ? 0 : pl, { gloss: 0.3 });
  g.boxMM(-hw + 0.04, S.cl + 0.02, hl - 0.12, hw - 0.04, S.cl + 0.24, hl + 0.05, ''); g.boxMM(-hw + 0.04, S.cl + 0.02, -hl - 0.05, hw - 0.04, S.cl + 0.24, -hl + 0.12, '');
  g.set('#15161a'); g.boxMM(-hw * 0.4, S.nose - 0.24, hl - 0.02, hw * 0.4, S.nose - 0.1, hl + 0.012, '');
  for (const s of [-1, 1]) {
    const x0 = s > 0 ? hw * 0.45 : -hw + 0.1, x1 = s > 0 ? hw - 0.1 : -hw * 0.45;
    g.set('#fff4dc', 0, { emit: 0.5, gloss: 1 }); g.boxMM(x0, S.nose - 0.25, hl - 0.03, x1, S.nose - 0.11, hl + 0.015, '');
    const ty = S.tail - (boxy ? 0.36 : 0.26), th = S === SHAPES.fourwd ? 0.26 : 0.15;
    g.set('#a01414', 0, { emit: 0.35, gloss: 0.6 });
    const tx0 = s > 0 ? hw - (S === SHAPES.fourwd ? 0.24 : 0.5) : -hw + 0.06, tx1 = s > 0 ? hw - 0.06 : -hw + (S === SHAPES.fourwd ? 0.24 : 0.5);
    g.boxMM(tx0, ty, -hl - 0.015, tx1, ty + th, -hl + 0.03, '');
    if (kind === 'sedan80') { g.set('#f0a020', 0, { emit: 0.3 }); g.boxMM(s > 0 ? tx0 : tx1 - 0.16, ty, -hl - 0.02, s > 0 ? tx0 + 0.16 : tx1, ty + th, -hl, ''); }
    // mirrors, handles, rubbing strip
    P(0.9); g.cbox(s * (hw + 0.07), S.belt + 0.08, zc1 - 0.15, 0.14, 0.1, 0.08);
    g.set('#1c1c1e'); g.boxMM(s * hw - 0.01, lerp(S.cl, S.belt, 0.5), -wz + wr + 0.1, s * hw + 0.012, lerp(S.cl, S.belt, 0.5) + 0.04, wz - wr - 0.1, '');
  }
  g.set('#111'); g.boxMM(-hw + 0.15, S.cl - 0.04, -hl + 0.3, hw - 0.15, S.cl + 0.05, hl - 0.3, 't');

  // decals
  d.set([1, 1, 1]);
  const rear = (k, x, y, w, hh, z = -hl - 0.02) => d.quad([x + w / 2, y - hh / 2, z], [x - w / 2, y - hh / 2, z], [x - w / 2, y + hh / 2, z], [x + w / 2, y + hh / 2, z], D(k));
  const front = (k, x, y, w, hh, z = hl + 0.06) => d.quad([x - w / 2, y - hh / 2, z], [x + w / 2, y - hh / 2, z], [x + w / 2, y + hh / 2, z], [x - w / 2, y + hh / 2, z], D(k));
  const sides = (k, y, len, hh, zc = 0, x = hw + 0.016) => {
    d.quad([x, y - hh / 2, zc + len / 2], [x, y - hh / 2, zc - len / 2], [x, y + hh / 2, zc - len / 2], [x, y + hh / 2, zc + len / 2], D(k));
    d.quad([-x, y - hh / 2, zc - len / 2], [-x, y - hh / 2, zc + len / 2], [-x, y + hh / 2, zc + len / 2], [-x, y + hh / 2, zc - len / 2], D(k));
  };
  const pk = kind === 'promo' ? 'plateB' : 'plate';
  front(pk, 0, S.cl + 0.14, 0.38, 0.13);
  if (kind === 'promo') {
    rear(pk, 0, 0.86, 0.4, 0.14, -hl - 0.03);
    rear('promoGate', 0, 0.9, 1.45, 0.56);
    const a = L3(B, C, 0.12), b = L3(B, C, 0.95), w0 = a[0] - 0.08, w1 = b[0] - 0.06;
    d.quad([w0, a[1], a[2] - 0.02], [-w0, a[1], a[2] - 0.02], [-w1, b[1], b[2] - 0.02], [w1, b[1], b[2] - 0.02], D('promoRear'));
    sides('promoSide', 0.86, 2.6, 0.42);
    g.set('#333'); for (const s of [-1, 1]) g.boxMM(s * 0.7 - 0.03, h, zr0 + 0.1, s * 0.7 + 0.03, h + 0.07, zr1 - 0.2);
  } else rear(pk, 0, S === SHAPES.fourwd || S.panel ? 0.8 : S.tail - 0.2, 0.38, 0.13, -hl - 0.025);
  if (kind === 'fourwd') { g.set('#222'); g.rod([0, 1.05, -hl], [0, 1.05, -hl - 0.22], 0.36, 0.36, 12, 't'); }
  if (kind === 'cop') { sides('copSide', 0.66, 2.3, 0.4); g.set('#222'); g.boxMM(-0.6, h, -0.3, 0.6, h + 0.06, 0); }
  if (kind === 'ranger') { sides('rangerSide', 0.82, 2.4, 0.42, 0.1); g.set('#222'); g.boxMM(-0.5, h, 0.1, 0.5, h + 0.06, 0.35); }
  if (kind === 'news') { sides('newsSide', 1.25, 2.8, 0.9, -0.7, hw + 0.02); g.set('#ccc', 0, { gloss: 0.5 }); g.cyl(0, h, -0.8, 0.08, 0.08, 0.7, 6); g.push(0, h + 0.8, -0.8, 0, 0.8); g.cyl(0, 0, 0, 0.1, 0.6, 0.25, 12, 'tb'); g.pop(); g.set('#2433c9'); g.boxMM(-0.5, h, 0.2, 0.5, h + 0.25, 1.0); }
  if (kind === 'taxi') { g.set('#fff6d0', 0, { emit: 0.6 }); g.boxMM(-0.3, h, -0.3, 0.3, h + 0.2, -0.1); d.set([1, 1, 1], 0, { emit: 0.6 }); front('taxiTop', 0, h + 0.1, 0.58, 0.18, -0.09); rear('taxiTop', 0, h + 0.1, 0.58, 0.18, -0.31); }
  return { g, d };
}

function buildBus() {
  const { hl, hw, h } = KINDS.bus, g = new Geo(), d = new Geo();
  const rings = [-hl, -hl + 0.15, hl - 0.2, hl].map((z, i) => section(z, hw - (i % 3 ? 0 : 0.08), 0.35, h - (i % 3 ? 0 : 0.08), 0.25));
  g.set([1, 1, 1], 1, { gloss: 0.4 }); g.loft(rings, { capA: true, capB: true });
  g.set('#e8e4da', 0, { gloss: 0.4 }); g.loft([-hl + 0.15, hl - 0.2].map(z => section(z, hw + 0.01, 1.25, 1.45, 0.01)));
  g.set('#1c222c', 0, { gloss: 1 });
  for (const s of [-1, 1]) for (let z = -hl + 0.5; z < hl - 1.5; z += 1.75) g.boxMM(s * hw - 0.01, 1.55, z, s * hw + 0.012, 2.6, z + 1.6, '');
  g.boxMM(-hw + 0.12, 1.2, hl - 0.02, hw - 0.12, 2.55, hl + 0.012, ''); g.boxMM(-hw + 0.3, 1.9, -hl - 0.012, hw - 0.3, 2.6, -hl + 0.02, '');
  for (const s of [-1, 1]) { for (const z of [-3.3, 3.6]) wheel(g, s * (hw - 0.12), 0.5, z, 0.5, 0.32); g.set('#fff4dc', 0, { emit: 0.5 }); g.cbox(s * 0.85, 0.8, hl, 0.4, 0.2, 0.04); g.set('#c01818', 0, { emit: 0.7 }); g.cbox(s * 1.0, 1.0, -hl, 0.2, 0.5, 0.04); }
  g.set('#222'); g.boxMM(-hw, 0.3, hl - 0.1, hw, 0.55, hl + 0.08, ''); g.boxMM(-hw, 0.3, -hl - 0.08, hw, 0.55, -hl + 0.1, '');
  d.set([1, 1, 1]); const x = hw + 0.02;
  d.quad([x, 0.95, 2.6], [x, 0.95, -2.4], [x, 1.5, -2.4], [x, 1.5, 2.6], D('busSide')); d.quad([-x, 0.95, -2.4], [-x, 0.95, 2.6], [-x, 1.5, 2.6], [-x, 1.5, -2.4], D('busSide'));
  d.set([1, 1, 1], 0, { emit: 1 }); d.quad([-0.9, 2.62, hl + 0.02], [0.9, 2.62, hl + 0.02], [0.9, 2.95, hl + 0.02], [-0.9, 2.95, hl + 0.02], D('busDest'));
  return { g, d };
}

const cache = new Map();
export function carGeometry(kind) {
  decals();
  let c = cache.get(kind);
  if (!c) { const { g, d } = kind === 'bus' ? buildBus() : buildCar(kind); c = { body: g.build(), decal: d.build(), raw: g, rawD: d }; cache.set(kind, c); }
  return c;
}
export function carPaint(kind, i) { return kind === 'bus' ? ['#2a6a8a', '#c8642a', '#3a7a4a'][i % 3] : PAINTS[(i || 0) % PAINTS.length]; }

// Bake paint into vertex colours (for merged static cars and single dynamic ones).
function painted(kind, col) {
  const key = kind + col; if (cache.has(key)) return cache.get(key);
  const src = carGeometry(kind).raw, c = rgb(col), g = new Geo();
  g.add(src);
  for (let i = 0; i < g.count; i++) if (g.m[i * 4] > 0.5) { g.c[i * 3] *= c[0]; g.c[i * 3 + 1] *= c[1]; g.c[i * 3 + 2] *= c[2]; g.m[i * 4] = 0; }
  const out = { raw: g, geo: null }; cache.set(key, out); return out;
}
export function carMaterials() { decals(); bodyMat ||= actorMaterial({ rim: 0.25, wrapK: 0.25 }); return { body: bodyMat, decal: decalMat }; }

let lampGeo;
export function makeCar(kind, col = 0) {
  const m = carMaterials(), p = painted(kind, typeof col === 'string' ? col : carPaint(kind, col));
  p.geo ||= p.raw.build();
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const a = new THREE.Mesh(p.geo, m.body), b = new THREE.Mesh(carGeometry(kind).decal, m.decal);
  a.castShadow = true; a.receiveShadow = true; body.add(a, b);
  const car = { root, body, kind, lamps: [] };
  if (kind === 'cop' || kind === 'ranger') {
    lampGeo ||= (() => { const g = new Geo(); g.set('#fff', 0, { emit: 1 }); g.cbox(0, 0, 0, 0.5, 0.14, 0.26); return g.build(); })();
    const K = KINDS[kind], cols = kind === 'cop' ? ['#ff2010', '#2050ff'] : ['#ff9010', '#ff9010'];
    cols.forEach((c, i) => { const mat = new THREE.MeshBasicMaterial({ color: c }); const l = new THREE.Mesh(lampGeo, mat); l.position.set(i ? -0.32 : 0.32, K.h + 0.13, kind === 'cop' ? -0.15 : 0.22); l.userData.col = new THREE.Color(c); body.add(l); car.lamps.push(l); });
  }
  return car;
}

// Merge parked cars into a few static meshes.
export function mergeParked(list) {
  const m = carMaterials(), chunks = new Map(), out = new THREE.Group(), M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (const c of list) {
    const k = Math.floor(c.x / 100) + ':' + Math.floor(c.z / 100);
    if (!chunks.has(k)) chunks.set(k, { b: new Geo(), d: new Geo() });
    const ch = chunks.get(k);
    M4.compose(new THREE.Vector3(c.x, c.y, c.z), q.setFromAxisAngle(up, c.yaw), new THREE.Vector3(1, 1, 1));
    ch.b.add(painted(c.kind, carPaint(c.kind, c.col)).raw, M4); ch.d.add(carGeometry(c.kind).rawD, M4);
  }
  for (const ch of chunks.values()) { const a = new THREE.Mesh(ch.b.build(), m.body), b = new THREE.Mesh(ch.d.build(), m.decal); a.castShadow = a.receiveShadow = true; out.add(a, b); }
  return out;
}
