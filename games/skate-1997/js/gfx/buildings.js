import { M, sign, faceFrame, wall, rgb, mulc } from './kit.js';
import { shopSign, shopFront, label, billboard, mural, nineDots, FONT, fitText } from './signs.js';
import { rng } from '../util.js';

const RENDER = ['#d9c7a5', '#c9b8a0', '#b9c4c0', '#d8b49a', '#e0d6c0', '#a9b7c4', '#cfae8a', '#c4c9a8', '#d6a8a0', '#bfb6c9'];
const BRICK = ['#b5654a', '#a35a44', '#c08a62', '#8f5444', '#c9a27a'];
const TRIM = ['#f1ece0', '#e8e0cc', '#3d4a44', '#f4f1ea', '#5a3a30'];
const AWN = ['#8a2a2a', '#2a5a4a', '#2a4a7a', '#c8a040', '#6a6a70', '#a8502a'];

let signN = 0;

export function buildBuilding(K, b) {
  const r = rng(b.seed), cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
  const g = K.at(cx, cz), sg = K.at(cx, cz, 's');
  const fn = STYLES[b.style] || STYLES.shop;
  fn({ K, b, g, sg, r, cx, cz, w: b.x1 - b.x0, d: b.z1 - b.z0, y: b.yg, top: b.top, A: K.atlas });
}

const faces = ['s', 'e', 'n', 'w'];
function onFace(g, b, f, fn) { const F = faceFrame(b, f); g.push(F.x, 0, F.z, F.rot); fn(F, F.len / 2); g.pop(); return F; }
function faceSign(o, f, rect, u, y, w, h, out = 0.05, opt) {
  const F = faceFrame(o.b, f), c = Math.cos(F.rot), s = Math.sin(F.rot);
  sign(o.sg, rect, F.x + c * u + s * out, y, F.z - s * u + c * out, w, h, F.rot, opt);
}
// Box shell with facade-aligned UVs (one window bay = 3 m x 3.2 m... texture holds 4x4).
function shell(o, y0, y1, col, layer, { bay = 3, storey = 3.4, skip = '', inset = 0 } = {}) {
  const { g, b } = o;
  const bb = inset ? { x0: b.x0 + inset, x1: b.x1 - inset, z0: b.z0 + inset, z1: b.z1 - inset } : b;
  M(g, col, layer);
  const lo = mulc(col, 0.72), hi = rgb(col);
  for (const f of faces) {
    if (skip.includes(f)) continue;
    onFace(g, bb, f, (F, h) => {
      const fac = ['facade', 'facade2', 'glasswall', 'deco'].includes(layer);
      let uv;
      if (fac) { const nu = Math.max(1, Math.round(F.len / bay)) / 4, nv = Math.max(1, Math.round((y1 - y0) / storey)) / 4; uv = [0, 0, nu, 0, nu, nv, 0, nv]; }
      wall(g, -h, y0, h, y1, 0, uv, [lo, lo, hi, hi]);
    });
  }
}
function roof(o, y, col = '#77736e', inset = 0) { const { g, b } = o; M(g, col, 'roof'); g.boxMM(b.x0 + inset, y - 0.1, b.z0 + inset, b.x1 - inset, y, b.z1 - inset, 'xXzZb'); }
function band(o, y, h, out, col, layer = 'render') { const { g, b } = o; M(g, col, layer); g.boxMM(b.x0 - out, y, b.z0 - out, b.x1 + out, y + h, b.z1 + out, ''); }
function parapet(o, y, h, col, t = 0.3) {
  const { g, b } = o; M(g, col, 'render');
  g.boxMM(b.x0, y, b.z0, b.x1, y + h, b.z0 + t); g.boxMM(b.x0, y, b.z1 - t, b.x1, y + h, b.z1);
  g.boxMM(b.x0, y, b.z0 + t, b.x0 + t, y + h, b.z1 - t, 'zZb'); g.boxMM(b.x1 - t, y, b.z0 + t, b.x1, y + h, b.z1 - t, 'zZb');
}
function plinth(o, col = '#6e665e') { if (o.y - o.b.y0 > 0.05) { M(o.g, col, 'concrete'); o.g.boxMM(o.b.x0, o.b.y0 - 0.5, o.b.z0, o.b.x1, o.y, o.b.z1, 'tb'); } }
function clutter(o, n = 3) {
  const { g, b, r, top } = o;
  for (let i = 0; i < n; i++) {
    const x = r.range(b.x0 + 2, b.x1 - 2), z = r.range(b.z0 + 2, b.z1 - 2);
    if (r() < 0.6) { M(g, '#a9adb0', 'metal'); g.box(x, top, z, 1.6, 1.1, 1.2); M(g, '#333'); g.box(x, top + 1.1, z, 1, 0.05, 0.8); }
    else { M(g, '#8a8f94', 'corr'); g.cyl(x, top + 1, z, 1.1, 1.1, 2, 10); M(g, '#444'); for (const [a, c] of [[-0.7, -0.7], [0.7, -0.7], [0.7, 0.7], [-0.7, 0.7]]) g.box(x + a, top, z + c, 0.1, 1, 0.1); }
  }
}
function frontage(o, f, { h = 3.2, v0 = 0, kinds } = {}) {
  const F = faceFrame(o.b, f), n = Math.max(1, Math.round(F.len / 5)), w = F.len / n;
  for (let i = 0; i < n; i++) {
    const v = kinds ? kinds[i % kinds.length] : (v0 + (i % 2 ? 0 : (o.r() < 0.3 ? 1 : 0))) % 6;
    faceSign(o, f, shopFront(o.A, v), -F.len / 2 + w * (i + 0.5), o.y + h / 2, w, h, 0.04, { emit: 0.12 });
  }
  return F;
}
function awning(o, f, y, col, depth = 2.6, name, idx) {
  const { g } = o;
  onFace(g, o.b, f, (F, h) => {
    M(g, col, 'metal'); g.boxMM(-h + 0.1, y, 0, h - 0.1, y + 0.18, depth, 'z');
    M(g, mulc(col, 0.8), 'plain'); g.boxMM(-h + 0.1, y - 0.3, depth - 0.08, h - 0.1, y + 0.6, depth, '');
    M(g, '#d8d4c8'); g.boxMM(-h + 0.1, y - 0.02, 0, h - 0.1, y, depth - 0.08, 'xXzZt');
    M(g, '#fff2d0', 'plain', { emit: -3 }); for (let u = -h + 2; u < h - 1; u += 4) g.boxMM(u - 0.5, y - 0.06, depth * 0.5 - 0.1, u + 0.5, y - 0.02, depth * 0.5 + 0.1, 't');
    M(g, '#333'); for (const u of [-h + 0.6, h - 0.6]) g.rod([u, y + 0.18, depth - 0.2], [u, y + 2.2, 0], 0.025, 0.025, 4);
    if (name) { const sw = Math.min(F.len - 0.6, 5.6); faceSign(o, f, shopSign(o.A, name, idx, o.b.special), 0, y + 0.15, sw, 0.88, depth + 0.02, { emit: 0.2 }); }
  });
}
function gable(o, y, h, col, alongX, over = 0.4, layer = 'tiles', wallCol) {
  const { g, b } = o, x0 = b.x0 - over, x1 = b.x1 + over, z0 = b.z0 - over, z1 = b.z1 + over;
  M(g, col, layer);
  const s = 1 / g.uvs;
  if (alongX) {
    const zm = (z0 + z1) / 2, sl = Math.hypot(h, zm - z0), L = x1 - x0;
    g.quad([x0, y, z1], [x1, y, z1], [x1, y + h, zm], [x0, y + h, zm], [0, 0, L * s, 0, L * s, sl * s, 0, sl * s]);
    g.quad([x1, y, z0], [x0, y, z0], [x0, y + h, zm], [x1, y + h, zm], [0, 0, L * s, 0, L * s, sl * s, 0, sl * s]);
    M(g, wallCol || '#ccc', 'render'); g.tri3([b.x1, y, b.z1], [b.x1, y, b.z0], [b.x1, y + h - 0.1, zm]); g.tri3([b.x0, y, b.z0], [b.x0, y, b.z1], [b.x0, y + h - 0.1, zm]);
  } else {
    const xm = (x0 + x1) / 2, sl = Math.hypot(h, xm - x0), L = z1 - z0;
    g.quad([x1, y, z1], [x1, y, z0], [xm, y + h, z0], [xm, y + h, z1], [0, 0, L * s, 0, L * s, sl * s, 0, sl * s]);
    g.quad([x0, y, z0], [x0, y, z1], [xm, y + h, z1], [xm, y + h, z0], [0, 0, L * s, 0, L * s, sl * s, 0, sl * s]);
    M(g, wallCol || '#ccc', 'render'); g.tri3([b.x0, y, b.z1], [b.x1, y, b.z1], [xm, y + h - 0.1, b.z1]); g.tri3([b.x1, y, b.z0], [b.x0, y, b.z0], [xm, y + h - 0.1, b.z0]);
  }
  M(g, '#555'); g.boxMM(x0, y - 0.12, z0, x1, y, z1, 't');
}
function hipRoof(o, y, h, col, over = 0.5, layer = 'tiles') {
  const { g, b } = o, x0 = b.x0 - over, x1 = b.x1 + over, z0 = b.z0 - over, z1 = b.z1 + over, w = x1 - x0, d = z1 - z0, i = Math.min(w, d) / 2;
  M(g, col, layer); const s = 1 / g.uvs;
  const A = [x0 + i, y + h, z1 - i], Bq = [x1 - i, y + h, z1 - i], Cq = [x1 - i, y + h, z0 + i], D = [x0 + i, y + h, z0 + i];
  const q = (p, q2, r2, t, L) => g.quad(p, q2, r2, t, [0, 0, L * s, 0, (L - i) * s, i * s * 1.2, i * s, i * s * 1.2]);
  q([x0, y, z1], [x1, y, z1], Bq, A, w); q([x1, y, z1], [x1, y, z0], Cq, Bq, d); q([x1, y, z0], [x0, y, z0], D, Cq, w); q([x0, y, z0], [x0, y, z1], A, D, d);
  M(g, '#4a4440'); g.boxMM(x0, y - 0.15, z0, x1, y, z1, 't');
}
function rooftopBoard(o, f, i) {
  const F = faceFrame(o.b, f); if (F.len < 9) return;
  const { g, top } = o;
  g.push(F.x, top, F.z, F.rot);
  M(g, '#3a3a3e', 'metal'); g.boxMM(-4.1, 1.4, -1.6, 4.1, 4.6, -1.4, '');
  for (const u of [-3, 0, 3]) { g.box(u, 0, -1.6, 0.15, 1.5, 0.15); g.rod([u, 0, -3.4], [u, 3.5, -1.6], 0.06); }
  g.pop();
  faceSign(o, f, billboard(o.A, i), 0, top + 3, 8, 3, -1.37, { emit: 0.3 });
}

const STYLES = {
  shop(o) {
    const { b, g, r, y, top } = o, idx = signN++;
    const brick = r() < 0.4, col = r.pick(brick ? BRICK : RENDER), trim = r.pick(TRIM);
    const gf = 3.6;
    shell(o, y, y + gf, mulc(col, 0.8), 'render');
    if (top - y > gf + 1) shell(o, y + gf, top, col, brick ? 'facade2' : 'facade', { bay: 3.2, storey: 3.6 });
    roof(o, top); parapet(o, top, 0.7, col); band(o, top - 0.1, 0.3, 0.15, trim); band(o, y + gf - 0.1, 0.25, 0.08, trim);
    const v0 = r.int(0, 5);
    for (const f of [b.face, b.face2]) {
      if (!f) continue;
      frontage(o, f, { v0, kinds: b.special === 'skateshop' ? [7, 2] : b.special === 'arcade' ? [7, 7, 3] : undefined });
      const main = f === b.face;
      if (b.awning) awning(o, f, y + 3.5, r.pick(AWN), 2.4, main || o.w * o.d > 300 ? b.name : null, idx);
      else faceSign(o, f, shopSign(o.A, b.name, idx, b.special), 0, y + 3.75, Math.min(faceFrame(b, f).len - 1, 6), 1.1, 0.12, { emit: 0.25 });
      // pediment
      if (main && top - y > 6) onFace(g, b, f, (F, h) => {
        M(g, col, 'render'); const pw = Math.min(h, 3.5); g.boxMM(-pw, top + 0.7, -0.3, pw, top + 1.7, 0); g.boxMM(-pw * 0.5, top + 1.7, -0.3, pw * 0.5, top + 2.2, 0);
        M(g, trim); for (const u of [-h + 0.2, h - 0.2]) g.boxMM(u - 0.2, y + gf, 0, u + 0.2, top, 0.12);
      });
    }
    if (b.special === 'skateshop') {
      const F = faceFrame(b, b.face);
      faceSign(o, b.face, mural(o.A, 2), 0, y + 7.6, F.len - 1.5, (F.len - 1.5) / 4 * 1.3, 0.06);
    } else if (r() < 0.3 && top - y < 12) rooftopBoard(o, b.face, idx % 6);
    if (b.special === 'arcade') onFace(g, b, 'w', (F, h) => { for (let i = 0; i < 12; i++) { M(g, i % 2 ? '#ff3df0' : '#39e0ff', 'plain', { emit: 1.5 }); g.boxMM(-h + 1 + i * 2, y + 5.2, 0, -h + 2.4 + i * 2, y + 5.4, 0.1); } });
    clutter(o, 2);
  },
  pub(o) {
    const { b, g, r, y, top } = o, col = r.pick(['#e6d7b8', '#d9b98a', '#cfd8c8']), trim = r.pick(['#7a1f24', '#1f4a3a', '#27406e']);
    shell(o, y, y + 1.4, trim, 'tiles'); shell(o, y + 1.4, top, col, 'facade', { bay: 3.4, storey: 4 });
    roof(o, top); parapet(o, top, 1.2, col); band(o, top, 0.35, 0.25, trim); band(o, y + 4, 0.3, 0.1, trim);
    for (const f of [b.face, b.face2]) {
      if (!f) continue;
      onFace(g, b, f, (F, h) => {
        // two-storey verandah with iron lace
        const D = 2.6;
        M(g, trim, 'plain'); g.boxMM(-h, y + 3.9, 0, h, y + 4.15, D, '');
        M(g, '#7d8a86', 'corr'); g.quad([-h, y + 7.3, D + 0.2], [h, y + 7.3, D + 0.2], [h, y + 8.1, 0], [-h, y + 8.1, 0]);
        M(g, '#cfc8b8'); g.quad([-h, y + 7.28, 0], [h, y + 7.28, 0], [h, y + 7.28, D + 0.2], [-h, y + 7.28, D + 0.2]);
        const n = Math.round(F.len / 3.5);
        for (let i = 0; i <= n; i++) { const u = -h + 0.15 + (i / n) * (F.len - 0.3); M(g, trim); g.box(u, y, D - 0.15, 0.14, 7.3, 0.14); }
        M(g, '#f0ead8'); g.boxMM(-h, y + 5.05, D - 0.2, h, y + 5.13, D - 0.1, ''); g.boxMM(-h, y + 6.9, D - 0.18, h, y + 7.3, D - 0.12, '');
        for (let u = -h + 0.2; u < h; u += 0.45) g.boxMM(u, y + 4.15, D - 0.17, u + 0.05, y + 5.05, D - 0.13, 'tb');
        g.boxMM(-h, y + 4.5, D - 0.17, h, y + 4.55, D - 0.13, '');
      });
      const F = faceFrame(b, f), sw = Math.min(F.len - 2, 12);
      faceSign(o, f, label(o.A, 'pub' + b.name, 512, 80, '#f1e6c8', '#7a1f24', [b.name], { border: '#7a1f24' }), 0, top + 0.6 > y + 9.5 ? (y + 8.1 + top) / 2 + 0.3 : top + 0.6, sw, sw * 0.156, 0.3, { emit: 0.15 });
      faceSign(o, f, label(o.A, 'pubdoor', 512, 128, '#3a1512', '#f2c860', [['COUNTER LUNCH  ·  COLD BEER  ·  SKY CHANNEL', 44]], { ys: [30], after: (c, w, h) => { for (let i = 0; i < 6; i++) { c.fillStyle = i % 3 === 1 ? '#1c0e0a' : '#e8a84a'; c.fillRect(14 + i * 84, 58, 64, i % 3 === 1 ? 70 : 50); c.fillStyle = 'rgba(60,20,10,0.6)'; c.fillRect(44 + i * 84, 58, 4, 70); } } }), 0, y + 1.9, F.len - 1, 3.4, 0.05, { emit: 0.2 });
    }
  },
  deco(o) {
    const { b, g, r, y, top } = o, col = r.pick(['#e8dcc0', '#e6c9b0', '#cfe0d8']), trim = r.pick(['#3f7f7a', '#b5503a', '#c9a040']);
    shell(o, y, y + 4, mulc(col, 0.85), 'render'); shell(o, y + 4, top, col, 'deco', { bay: 3, storey: 3.4 });
    roof(o, top); parapet(o, top, 0.8, col); band(o, top - 0.6, 0.3, 0.12, trim); band(o, top - 1.2, 0.15, 0.1, trim); band(o, y + 4, 0.3, 0.15, trim);
    for (const f of [b.face, b.face2]) {
      if (!f) continue;
      frontage(o, f, { v0: 1, h: 3.6 });
      onFace(g, b, f, (F, h) => {
        M(g, col, 'render');
        for (let i = 0; i < 3; i++) g.boxMM(-4 + i * 1.3, top + i * 1.1, -0.6, 4 - i * 1.3, top + 1.1 + i * 1.1, 0.3);
        M(g, trim); for (const u of [-1.2, 0, 1.2]) g.boxMM(u - 0.15, y + 4.3, 0, u + 0.15, top + 3 - Math.abs(u), 0.4);
        for (let u = -h; u <= h; u += F.len / Math.round(F.len / 6)) { M(g, col, 'render'); g.boxMM(u - 0.3, y + 4, 0, u + 0.3, top + 0.8, 0.25); }
      });
      if (b.special === 'cinema' && f === b.face) {
        onFace(g, b, f, (F, h) => { M(g, '#7a1a20'); g.boxMM(-7, y + 3.8, 0, 7, y + 5.6, 3, ''); M(g, '#ffe9a0', 'plain', { emit: 2 }); for (let u = -6.8; u < 7; u += 0.6) { g.cbox(u, y + 3.78, 3, 0.12, 0.12, 0.12); g.cbox(u, y + 5.62, 3, 0.12, 0.12, 0.12); } M(g, '#7a1a20'); g.boxMM(-0.3, y + 6, 0, 0.3, y + 13.5, 2, ''); });
        faceSign(o, f, label(o.A, 'marquee', 512, 64, '#fff8e0', '#1a1a1a', ['NOW SHOWING · LOST WORLD 2 · MEN IN BLUE'], { border: '#c8202c', bw: 5 }), 0, y + 4.7, 13.6, 1.6, 3.03, { emit: 0.9 });
        const v = o.A.get('regal', 96, 384, (c, w, h) => { c.fillStyle = '#7a1a20'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffe14a'; c.font = `70px ${FONT.head}`; c.textAlign = 'center'; c.textBaseline = 'middle'; [...'REGAL'].forEach((ch, i) => c.fillText(ch, w / 2, 44 + i * 74)); });
        const F = faceFrame(b, f), cs = Math.cos(F.rot), sn = Math.sin(F.rot);
        for (const s of [1, -1]) sign(o.sg, v, F.x + sn * 1.05 + cs * 0.33 * s, y + 9.75, F.z + cs * 1.05 - sn * 0.33 * s, 1.8, 7.2, F.rot + s * Math.PI / 2, { emit: 0.9 });
      } else {
        awning(o, f, y + 3.9, trim, 2.2);
        if (f === b.face) faceSign(o, f, label(o.A, 'deco' + b.name, 512, 80, null, '#b5503a', [b.name]), 0, top - 2.2, 12, 1.9, 0.45, { emit: 0.5 });
      }
    }
    clutter(o, 2);
  },
  office(o) {
    const { b, g, r, y, top } = o, col = r.pick(['#b8b2a6', '#a8a49c', '#c4b49c']);
    shell(o, y, top, col, 'facade', { bay: 2.6, storey: 3.5 });
    for (let h = y + 3.5; h < top; h += (top - y) / Math.round((top - y) / 3.5)) band(o, h - 0.2, 0.4, 0.2, mulc(col, 0.9), 'concrete');
    roof(o, top); parapet(o, top, 1, col);
    M(g, mulc(col, 0.8), 'concrete'); g.box(o.cx, top, o.cz, o.w * 0.4, 2.5, o.d * 0.4);
    frontage(o, b.face, { v0: 2, kinds: [2, 5] });
    faceSign(o, b.face, shopSign(o.A, b.name, /FM/.test(b.name) ? 1 : 4), 0, y + 4.3, 8, 1.5, 0.25, { emit: 0.4 });
    clutter(o, 3);
  },
  tower(o) {
    const { b, g, y, top } = o;
    shell(o, y, y + 5, '#8d8a86', 'granite'); frontage(o, b.face, { kinds: [2], h: 4 }); if (b.face2) frontage(o, b.face2, { kinds: [2], h: 4 });
    shell(o, y + 5, top, '#9aa6b0', 'glasswall', { bay: 1.8, storey: 3.6 });
    band(o, y + 5, 0.6, 0.4, '#77736e', 'concrete'); band(o, top, 1.2, 0.2, '#c8ccd0', 'metal'); roof(o, top + 1.2);
    M(g, '#888c90', 'metal'); g.box(o.cx, top + 1.2, o.cz, 6, 3, 6); g.cyl(o.cx, top + 4, o.cz, 0.15, 0.05, 10, 5);
    M(g, '#ff2010', 'plain', { emit: 4 }); g.ball(o.cx, top + 14, o.cz, 0.35);
    faceSign(o, b.face, label(o.A, b.name, 512, 80, '#20262e', '#e8eef4', [b.name]), 0, y + 4.5, 8, 1.25, 0.45, { emit: 0.5 });
  },
  flats(o) {
    const { b, g, y, top } = o, col = '#c99a78';
    shell(o, y, top, col, 'facade2', { bay: 3.4, storey: 3.1 });
    roof(o, top); parapet(o, top, 0.6, '#ddd');
    const n = Math.round((top - y) / 3.1), sh = (top - y) / n;
    for (const f of ['e', 'n', 's']) onFace(g, b, f, (F, h) => {
      for (let i = 1; i < n; i++) for (let u = -h + 3; u < h - 2; u += 6.5) {
        M(g, '#e8e2d6', 'concrete'); g.boxMM(u - 2, y + i * sh - 0.1, 0, u + 2, y + i * sh + 0.08, 1.5, '');
        M(g, (i + Math.round(u)) % 3 ? '#e8e2d6' : '#5a8aa0'); g.boxMM(u - 2, y + i * sh, 1.42, u + 2, y + i * sh + 1, 1.5, '');
        g.boxMM(u - 2, y + i * sh, 0, u - 1.93, y + i * sh + 1, 1.5); g.boxMM(u + 1.93, y + i * sh, 0, u + 2, y + i * sh + 1, 1.5);
      }
    });
    faceSign(o, 'n', label(o.A, b.name, 384, 64, '#f4f0e6', '#2a6a8a', [b.name]), 0, y + 2.6, 6, 1, 0.1);
    clutter(o, 2);
  },
  warehouse(o) {
    const { b, g, r, y, top } = o, col = r.pick(BRICK);
    shell(o, y, top, col, 'brick');
    const alongX = o.w > o.d;
    // sawtooth or gable
    if (r() < 0.5) gable(o, top, 3, '#8a8f92', alongX, 0.3, 'corr', col);
    else {
      const n = Math.floor((alongX ? o.w : o.d) / 7);
      for (let i = 0; i < n; i++) {
        M(g, '#85898c', 'corr');
        if (alongX) { const a = b.x0 + (i * o.w) / n, c = b.x0 + ((i + 1) * o.w) / n; g.quad([a, top, b.z1], [c, top + 2.5, b.z1], [c, top + 2.5, b.z0], [a, top, b.z0]); M(g, '#567', 'plain', { gloss: 0.6 }); g.quad([c, top, b.z1], [c, top, b.z0], [c, top + 2.5, b.z0], [c, top + 2.5, b.z1]); M(g, col, 'brick'); g.tri3([a, top, b.z1], [c, top, b.z1], [c, top + 2.5, b.z1]); g.tri3([c, top, b.z0], [a, top, b.z0], [c, top + 2.5, b.z0]); }
        else { const a = b.z0 + (i * o.d) / n, c = b.z0 + ((i + 1) * o.d) / n; g.quad([b.x0, top, a], [b.x0, top + 2.5, c], [b.x1, top + 2.5, c], [b.x1, top, a]); M(g, '#567', 'plain', { gloss: 0.6 }); g.quad([b.x0, top, c], [b.x1, top, c], [b.x1, top + 2.5, c], [b.x0, top + 2.5, c]); M(g, col, 'brick'); g.tri3([b.x1, top, c], [b.x1, top, a], [b.x1, top + 2.5, c]); g.tri3([b.x0, top, a], [b.x0, top, c], [b.x0, top + 2.5, c]); }
      }
    }
    for (const f of faces) onFace(g, b, f, (F, h) => {
      M(g, mulc(col, 0.8), 'brick'); const n = Math.max(2, Math.round(F.len / 6));
      for (let i = 0; i <= n; i++) { const u = -h + (i / n) * F.len; g.boxMM(u - 0.35, y, 0, u + 0.35, top, 0.25); }
      for (let i = 0; i < n; i++) {
        const u = -h + ((i + 0.5) / n) * F.len;
        if ((f === b.face || f === b.face2) && i % 2 === 0) { M(g, r.pick(['#7a8a90', '#8a4a3a', '#5a7a6a']), 'shutter'); wall(g, u - 2, y, u + 2, y + 4.2, 0.05); }
        else if (top - y > 6) { M(g, '#2c3440', 'plain', { gloss: 0.5 }); wall(g, u - 1.6, y + 4.6, u + 1.6, y + 6.4, 0.05); M(g, '#cfc8b8'); g.boxMM(u - 1.7, y + 4.5, 0, u + 1.7, y + 4.62, 0.15); g.boxMM(u - 0.04, y + 4.6, 0, u + 0.04, y + 6.4, 0.08); }
      }
    });
    const F = faceFrame(b, b.face), sw = Math.min(F.len - 3, 16);
    faceSign(o, b.face, label(o.A, 'wh' + b.name, 512, 72, 'rgba(0,0,0,0)', '#efe6d0', [b.name]), 0, top - 1.0 , sw, sw * 0.14, 0.3);
    if (b.name === 'ICE WORKS') { M(g, '#8a4a3a', 'brick'); g.cyl(b.x0 + 4, top, b.z1 - 5, 1.6, 1.0, 16, 10); }
    else if (r() < 0.7) faceSign(o, b.face === 'n' ? 's' : 'n', mural(o.A, r.int(0, 2)), 0, y + 2.6, 16, 4, 0.3);
  },
  shed(o) {
    const { b, g, r, y, top } = o, col = r.pick(['#7f98a0', '#a8a090', '#8a9a80', '#b0b4b8']);
    shell(o, y, top - 2, col, 'corr');
    gable(o, top - 2, 3.2, '#9aa0a4', true, 0.5, 'corr', col);
    band(o, y, 1.2, 0.05, '#6a6660', 'concrete');
    for (const f of ['s', 'n']) {
      onFace(g, b, f, (F, h) => { for (let u = -h + 5; u < h - 3; u += 9) { M(g, '#d8d4c8', 'shutter'); wall(g, u - 2.5, y, u + 2.5, y + 4, 0.08); M(g, '#e0b020'); g.boxMM(u - 2.7, y, 0, u - 2.5, y + 4.2, 0.2); g.boxMM(u + 2.5, y, 0, u + 2.7, y + 4.2, 0.2); } });
      faceSign(o, f, label(o.A, 'shed' + b.name, 512, 80, '#1d3550', '#f4f0e6', [b.name]), 0, top - 2.9 + 0.2, 11, 1.7, 0.25, { emit: 0.15 });
    }
  },
  terrace(o) {
    const { b, g, r, y, top } = o; plinth(o);
    const f = b.face, F = faceFrame(b, f), n = Math.max(1, Math.round(F.len / 5.5)), w = F.len / n;
    const bodyTop = top - 1.5;
    shell(o, y, bodyTop, '#b9a58c', 'render', { skip: f });
    gable(o, bodyTop, 2.4, r.pick(['#7a4a40', '#6a7078', '#8a5040']), f === 'n' || f === 's', 0.2, r() < 0.5 ? 'corr' : 'tiles', '#b9a58c');
    onFace(g, b, f, () => {
      for (let i = 0; i < n; i++) {
        const u0 = -F.len / 2 + i * w, u1 = u0 + w, col = r.pick(RENDER), trim = r.pick(['#f4f0e6', '#2f4a3f', '#6a2a2a', '#f4f0e6']);
        M(g, col, 'render'); wall(g, u0, y, u1, bodyTop, 0, null, [mulc(col, 0.75), mulc(col, 0.75), rgb(col), rgb(col)]);
        M(g, mulc(col, 0.9), 'render'); g.boxMM(u0 - 0.12, y, 0, u0 + 0.12, bodyTop + 0.3, 1.8); if (i === n - 1) g.boxMM(u1 - 0.12, y, 0, u1 + 0.12, bodyTop + 0.3, 1.8);
        g.boxMM(u0, bodyTop, -0.2, u1, bodyTop + 0.9, 0.1);
        const fl = (bodyTop - y) / 2;
        for (let s = 0; s < 2; s++) {
          const yy = y + s * fl;
          M(g, '#2a3038', 'plain', { gloss: 0.5, emit: r() < 0.5 ? -1 : 0 }); wall(g, u0 + w * 0.5, yy + (s ? 0.1 : 0.9), u1 - 0.7, yy + fl - 0.7, 0.03);
          M(g, s ? '#2a3038' : r.pick(['#7a1f24', '#1f4a3a', '#27406e', '#3a2a20']), 'plain'); wall(g, u0 + 0.8, yy, u0 + 1.9, yy + 2.4, 0.03);
          M(g, trim); g.boxMM(u0 + w * 0.5 - 0.1, yy + fl - 0.7, 0, u1 - 0.6, yy + fl - 0.55, 0.1);
        }
        // balcony
        M(g, '#8a8478', 'concrete'); g.boxMM(u0, y + fl - 0.15, 0, u1, y + fl, 1.8, '');
        M(g, trim); g.boxMM(u0, y + fl + 0.95, 1.68, u1, y + fl + 1.02, 1.76, '');
        for (let u = u0 + 0.3; u < u1 - 0.1; u += 0.3) g.boxMM(u, y + fl, 1.7, u + 0.04, y + fl + 0.95, 1.74, 'xXtb');
        g.boxMM(u0, y + fl + 0.45, 1.7, u1, y + fl + 0.5, 1.74, 'xXtb');
        for (const u of [u0 + 0.3, u1 - 0.3]) g.box(u, y, 1.7, 0.08, bodyTop - y - 0.3, 0.08);
        g.boxMM(u0, bodyTop - 0.75, 1.7, u1, bodyTop - 0.45, 1.74, 'tb');
        M(g, r.pick(['#7d8a86', '#8a5a50', '#6a7a8a']), 'corr'); g.quad([u0, bodyTop - 0.45, 1.95], [u1, bodyTop - 0.45, 1.95], [u1, bodyTop, 0], [u0, bodyTop, 0]);
        if (o.y - b.y0 > 0.3) { M(g, '#77706a', 'concrete'); g.boxMM(u0, b.y0 - 0.5, 0, u1, y, 1.8); }
        if (i % 2 === 0) { M(g, '#9a5a48', 'brick'); g.box(u0 + 0.4, bodyTop, -4, 0.7, 3.4, 1); }
      }
    });
  },
  house(o) {
    const { b, g, r, y, top } = o; plinth(o, '#7a6a5c');
    const col = r.pick(RENDER), wb = r() < 0.5;
    shell(o, y, top - 1, col, wb ? 'weather' : r() < 0.5 ? 'brick' : 'render');
    hipRoof(o, top - 1, 2.8, r.pick(['#9a4a38', '#5a6068', '#7a3a30', '#4a6a5a']), 0.6);
    for (const f of faces) onFace(g, b, f, (F, h) => {
      const n = Math.floor(F.len / 3.5), st = top - 1 - y > 5.5 ? 2 : 1;
      for (let s = 0; s < st; s++) for (let i = 0; i < n; i++) {
        const u = -h + (i + 0.5) * (F.len / n), yy = y + 1 + s * 3;
        if (f === b.face && s === 0 && i === 1) { M(g, '#6a2a2a'); wall(g, u - 0.5, y, u + 0.5, y + 2.2, 0.03); continue; }
        M(g, '#f4f0e6'); wall(g, u - 0.8, yy - 0.1, u + 0.8, yy + 1.6, 0.03);
        M(g, '#2c3440', 'plain', { gloss: 0.5, emit: r() < 0.4 ? -1 : 0 }); wall(g, u - 0.68, yy, u + 0.68, yy + 1.5, 0.05);
      }
      if (f === b.face) { M(g, '#e8e2d6'); g.boxMM(-h, y + 2.7, 0, h, y + 2.85, 1.6, ''); for (const u of [-h + 0.2, 0, h - 0.2]) g.box(u, b.y0 - 0.3, 1.5, 0.12, y + 2.7 - b.y0 + 0.3, 0.12); M(g, '#8a7a6a', 'planks'); g.boxMM(-h, b.y0 - 0.5, 0, h, y, 1.6); }
    });
  },
  burger(o) {
    const { b, g, y, top } = o;
    shell(o, y, y + 1, '#8a4a38', 'brick'); shell(o, y + 1, y + 3.2, '#3a3030', 'plain');
    // mansard roof
    const i = 1.3, x0 = b.x0 - 0.6, x1 = b.x1 + 0.6, z0 = b.z0 - 0.6, z1 = b.z1 + 0.6, ya = y + 3.2, yb = top + 0.4;
    M(g, '#6a3a2a', 'tiles');
    g.quad([x0, ya, z1], [x1, ya, z1], [x1 - i, yb, z1 - i], [x0 + i, yb, z1 - i]); g.quad([x1, ya, z1], [x1, ya, z0], [x1 - i, yb, z0 + i], [x1 - i, yb, z1 - i]);
    g.quad([x1, ya, z0], [x0, ya, z0], [x0 + i, yb, z0 + i], [x1 - i, yb, z0 + i]); g.quad([x0, ya, z0], [x0, ya, z1], [x0 + i, yb, z1 - i], [x0 + i, yb, z0 + i]);
    M(g, '#555'); g.boxMM(x0, ya - 0.1, z0, x1, ya, z1, 't'); roof(o, yb, '#666', 0.7);
    band(o, ya - 0.25, 0.25, 0.62, '#d0202a', 'plain');
    const win = o.A.get('burgerwin', 512, 96, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#fff0c0'); gr.addColorStop(1, '#e0a060'); c.fillStyle = gr; c.fillRect(0, 0, w, h); for (let k = 0; k < 8; k++) { c.fillStyle = '#c8202c'; c.fillRect(k * 64 + 10, 62, 44, 30); c.fillStyle = '#5a3a2a'; c.fillRect(k * 64 + 24, 56, 16, 6); if (k % 2) { c.fillStyle = '#3a3040'; c.beginPath(); c.arc(k * 64 + 20, 44, 8, 0, 7); c.fill(); c.fillRect(k * 64 + 12, 50, 16, 20); } } c.fillStyle = '#f2c230'; for (let k = 0; k < 8; k++) c.fillRect(k * 64 + 22, 8, 20, 10); c.fillStyle = '#4a2a20'; for (let k = 0; k <= 8; k++) c.fillRect(k * 64 - 3, 0, 6, h); });
    for (const f of ['s', 'w', 'e']) { const F = faceFrame(b, f); faceSign(o, f, win, 0, y + 2.05, F.len - 1.5, 2, 0.04, { emit: 0.5 }); }
    const lg = label(o.A, 'mackas', 512, 96, null, '#ffffff', ["MACKA'S"]);
    const F = faceFrame(b, 's'); sign(o.sg, lg, F.x, y + 4.25, F.z + 0.25, 7, 1.3, 0, { emit: 0.8, tilt: 0.75 });
    const F2 = faceFrame(b, 'w'); sign(o.sg, lg, F2.x - 0.25, y + 4.25, F2.z, 7, 1.3, F2.rot, { emit: 0.8, tilt: 0.75 });
    faceSign(o, 'e', label(o.A, 'dt', 256, 64, '#d0202a', '#ffd21a', ['DRIVE THRU']), 0, y + 3.0, 4, 1, 0.7, { emit: 0.6 });
  },
  studio(o) {
    const { b, g, y, top } = o;
    shell(o, y, top, '#d8d4cc', 'concrete');
    shell(o, y + 4.5, y + 8, '#5a6a80', 'glasswall', { inset: -0.05, bay: 1.6, storey: 3.5 });
    band(o, top - 2.6, 2.6, 0.15, '#2433c9', 'plain'); band(o, top, 0.4, 0.3, '#f0f0f0'); roof(o, top + 0.4);
    const logo = o.A.get('ch3', 768, 96, (c, w, h) => { c.fillStyle = '#2433c9'; c.fillRect(0, 0, w, h); nineDots(c, 150, 22, 26); c.fillStyle = '#fff'; c.textAlign = 'left'; c.textBaseline = 'middle'; fitText(c, 'CHANNEL 3', 240, 52, 420, 78); });
    faceSign(o, 's', logo, 0, top - 1.3, 20, 2.5, 0.2, { emit: 0.6 }); faceSign(o, 'e', logo, 0, top - 1.3, 20, 2.5, 0.2, { emit: 0.6 });
    frontage(o, 's', { kinds: [2, 5, 2], h: 3.6 });
    onFace(g, b, 's', () => { M(g, '#f0f0f0'); g.boxMM(-7, y + 3.7, 0, 7, y + 4.2, 4, ''); M(g, '#888', 'metal'); for (const u of [-6.5, 6.5]) g.cyl(u, y + 1.2, 3.6, 0.15, 0.15, 2.5, 8); });
    faceSign(o, 's', label(o.A, 'onair', 192, 64, '#200', '#ff3020', ['ON AIR']), 10, y + 4.0, 3, 1, 0.1, { emit: 1.5 });
    clutter(o, 4);
  },
  hall(o) {
    const { b, g, y, top } = o, col = '#d8bc8c', trim = '#e8d4ac';
    shell(o, y, top, col, 'sandstone');
    shell(o, y + 1.5, top - 1.5, col, 'facade', { inset: -0.04, bay: 4, storey: 5, skip: 'n' });
    band(o, y, 1.2, 0.3, '#b89c70', 'sandstone'); band(o, top - 1, 1, 0.5, trim, 'sandstone');
    roof(o, top); parapet(o, top, 1.2, trim);
    hipRoof({ ...o, b: { x0: b.x0 + 2, x1: b.x1 - 2, z0: b.z0 + 2, z1: b.z1 - 2 } }, top, 4, '#5f8a78', 0, 'corr');
    onFace(g, b, 'n', (F, h) => {
      for (let u = -h + 2.5; u < h; u += 3.6) { if (Math.abs(u) < 5) continue; M(g, '#3a3430', 'plain', { gloss: 0.4 }); wall(g, u - 0.9, y + 2.5, u + 0.9, y + 6, 0.04); wall(g, u - 0.9, y + 7.5, u + 0.9, y + 10.5, 0.04); M(g, trim, 'sandstone'); g.boxMM(u - 1.2, y + 6, 0, u + 1.2, y + 6.4, 0.3); g.boxMM(u - 1.2, y + 10.5, 0, u + 1.2, y + 10.9, 0.3); g.boxMM(u + 1.5, y + 1.2, 0, u + 2.1, top - 1, 0.35); }
    });
    faceSign(o, 'n', label(o.A, 'noban', 512, 96, '#c8202c', '#ffffff', ['NO SKATEBOARDS · BY ORDER OF COUNCIL'], { border: '#fff' }), -10.5, y + 6.9, 9, 1.7, 0.45);
    faceSign(o, 'n', label(o.A, 'noban2', 512, 96, '#f4f0e6', '#1d3f8a', ['KEEP PORT HUNTER PLEASANT'], { border: '#1d3f8a' }), 10.5, y + 6.9, 9, 1.7, 0.45);
  },
  cathedral(o) {
    const { b, g, y, top } = o, col = '#a8604a';
    shell(o, y, top - 4, col, 'brick');
    gable(o, top - 4, 7, '#5a6a66', true, 0.4, 'corr', col);
    for (const f of ['n', 's']) onFace(g, b, f, (F, h) => { for (let u = -h + 2; u <= h - 1; u += 4) { M(g, mulc(col, 0.85), 'brick'); g.boxMM(u - 0.4, y, 0, u + 0.4, top - 6, 1.2); g.boxMM(u - 0.4, y, 0, u + 0.4, top - 9, 1.8); if (u + 4 < h) { M(g, '#3a4a8a', 'plain', { emit: 0.25, gloss: 0.5 }); wall(g, u + 1.4, y + 3, u + 2.6, y + 8.5, 0.04); g.tri3([u + 1.4, y + 8.5, 0.04], [u + 2.6, y + 8.5, 0.04], [u + 2, y + 9.6, 0.04]); } } });
  },
  kiosk(o) {
    const { b, g, y, top } = o, big = b.h > 5;
    plinth(o);
    const col = big ? '#f0e6c8' : '#f4f0e6', trim = big ? '#c8202c' : /KIOSK/.test(b.name) ? '#2f6a4a' : '#e86a9a';
    shell(o, y, top, col, 'weather');
    if (big) { band(o, y + 2.6, 0.5, 0.06, '#f2c230', 'plain'); hipRoof(o, top, 2.2, trim, 0.8, 'corr'); M(g, col, 'weather'); g.box(o.cx, top, o.cz, 4, 4.5, 4); M(g, '#2c3440', 'plain', { gloss: 0.6 }); g.box(o.cx, top + 2.8, o.cz, 4.1, 1.2, 4.1); hipRoof({ ...o, b: { x0: o.cx - 2, x1: o.cx + 2, z0: o.cz - 2, z1: o.cz + 2 } }, top + 4.5, 1.5, trim, 0.5, 'corr'); }
    else { band(o, top, 0.4, 0.8, trim, 'plain'); roof(o, top + 0.42, '#888', -0.7); }
    for (const f of [b.face, b.face2]) {
      if (!f) continue; const F = faceFrame(b, f);
      if (big) { onFace(g, b, f, (F, h) => { for (let u = -h + 3; u < h - 2; u += 4.5) { M(g, trim, 'shutter'); wall(g, u - 1.6, y, u + 1.6, y + 2.5, 0.05); } }); faceSign(o, f, label(o.A, 'k' + b.name, 512, 80, '#c8202c', '#ffe14a', [b.name + ' · SLSC']), 0, y + 4.2, 10, 1.56, 0.1); }
      else { faceSign(o, f, shopFront(o.A, 0), 0, y + 1.5, F.len - 1.5, 2.2, 0.04, { emit: 0.2 }); faceSign(o, f, label(o.A, 'k' + b.name, 384, 80, trim, '#fff', [b.name]), 0, top + 0.9, Math.min(F.len, 6.5), 1.3, 0.5, { emit: 0.3 }); }
    }
  },
};
