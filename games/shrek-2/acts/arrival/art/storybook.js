// Illuminated pages for the opening storybook, painted on canvas in flat gouache and gold leaf.
import { canvasTex, SERIF } from './dress.js';
import { rng } from '../../../core/math.js';

const W = 600, H = 800;
const C = { parch: '#e9d6ae', ink: '#3a2416', red: '#a8281e', blue: '#1f3a8a', gold: '#d4a43a', green: '#4e7a2e', lime: '#8aa83a', skin: '#f0c8a0', ogre: '#8aa84a', white: '#f6efe0', night: '#1c2a5a', orange: '#c8642a' };

function paint(draw, seed) {
  return canvasTex(W, H, x => {
    const r = rng(seed);
    x.fillStyle = C.parch; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(${r() < 0.6 ? '150,100,50' : '255,250,230'},${r() * 0.06})`; x.beginPath(); x.arc(r() * W, r() * H, 5 + r() * 60, 0, 7); x.fill(); }
    const g = x.createRadialGradient(W / 2, H / 2, 200, W / 2, H / 2, 520); g.addColorStop(0, 'rgba(120,70,20,0)'); g.addColorStop(1, 'rgba(120,70,20,0.35)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.lineJoin = x.lineCap = 'round';
    draw(new Brush(x, r));
  });
}

class Brush {
  constructor(x, r) { this.x = x; this.r = r; }
  fill(c, f, line = C.ink, lw = 2.5) { const x = this.x; x.beginPath(); f(x); if (c) { x.fillStyle = c; x.fill(); } if (line) { x.strokeStyle = line; x.lineWidth = lw; x.stroke(); } return this; }
  poly(c, p, line, lw) { return this.fill(c, x => { p.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); }, line, lw); }
  circ(c, a, b, r, line, lw) { return this.fill(c, x => x.arc(a, b, r, 0, 7), line, lw); }
  ell(c, a, b, rx, ry, rot = 0, line, lw) { return this.fill(c, x => x.ellipse(a, b, rx, ry, rot, 0, 7), line, lw); }
  rect(c, a, b, w, h, line, lw) { return this.fill(c, x => x.rect(a, b, w, h), line, lw); }
  line(c, p, lw = 3) { const x = this.x; x.beginPath(); p.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.strokeStyle = c; x.lineWidth = lw; x.stroke(); return this; }
  star(c, a, b, r, n = 4, k = 0.3) { const p = []; for (let i = 0; i < n * 2; i++) { const t = (i / (n * 2)) * 6.283 - 1.5708, q = i % 2 ? r * k : r; p.push([a + Math.cos(t) * q, b + Math.sin(t) * q]); } return this.poly(c, p, null); }
  diamond(c, a, b, s) { return this.poly(c, [[a, b - s], [a + s * 0.7, b], [a, b + s], [a - s * 0.7, b]], null); }

  // Illuminated initial in a gilded box.
  initial(ch, a, b, s = 130, bg = C.blue, fg = C.gold) {
    const x = this.x; this.rect(C.gold, a, b, s, s).rect(bg, a + 8, b + 8, s - 16, s - 16, C.ink, 2);
    for (let i = 0; i < 14; i++) this.circ(C.white, a + 16 + this.r() * (s - 32), b + 16 + this.r() * (s - 32), 2, null);
    x.font = `bold ${s * 0.95}px ${SERIF}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 6; x.strokeStyle = C.ink; x.strokeText(ch, a + s / 2, b + s * 0.56); x.fillStyle = fg; x.fillText(ch, a + s / 2, b + s * 0.56);
    return this;
  }
  // Lines of calligraphy; words in CAPS are picked out in red.
  text(lines, a, b, size = 40, o = {}) {
    const x = this.x; x.textBaseline = 'alphabetic'; x.textAlign = 'left';
    lines.forEach((l, i) => {
      const words = l.split(' '); let wsum = 0; const parts = words.map(w => { const hot = /[A-Z]{2,}/.test(w); const f = `${hot ? 'bold' : 'italic'} ${hot ? size * 1.08 : size}px ${SERIF}`; x.font = f; const wd = x.measureText(w + ' ').width; wsum += wd; return { w, hot, f, wd }; });
      const k = Math.min(1, (o.w || 480) / wsum); let cx = o.center ? a - (wsum * k) / 2 : a;
      x.save(); x.translate(cx, b + i * size * 1.25); x.scale(k, 1); cx = 0;
      for (const p of parts) { x.font = p.f; x.fillStyle = p.hot ? o.hot || C.red : o.c || C.ink; x.fillText(p.w, cx, 0); cx += p.wd; }
      x.restore();
    });
    return this;
  }
  // Ornamental band of tiles along the foot of a page.
  band(y = 690, kind = 0) {
    this.rect(C.blue, 60, y, 480, 60, C.gold, 5);
    for (let i = 0; i < 8; i++) {
      const cx = 90 + i * 60, cy = y + 30;
      if (kind === 0) { if (i % 2) this.diamond(C.gold, cx, cy, 16); else this.crown(cx, cy + 10, 0.5); }
      else if (kind === 1) { this.rect(i % 2 ? C.red : C.green, cx - 22, cy - 22, 44, 44, C.gold, 3); this.star(C.gold, cx, cy, 16, 4); }
      else { this.poly(i % 2 ? C.red : C.gold, [[cx - 16, cy - 18], [cx + 16, cy - 18], [cx + 14, cy + 4], [cx, cy + 20], [cx - 14, cy + 4]], C.ink, 2); }
    }
    return this;
  }
  frame(a, b, w, h, bg) {
    this.rect(C.blue, a - 16, b - 16, w + 32, h + 32, C.gold, 5);
    for (let i = 0; i <= w; i += 30) { this.diamond(C.gold, a + i, b - 8, 6); this.diamond(C.gold, a + i, b + h + 8, 6); }
    for (let i = 0; i <= h; i += 30) { this.diamond(C.gold, a - 8, b + i, 6); this.diamond(C.gold, a + w + 8, b + i, 6); }
    this.rect(bg, a, b, w, h); return this;
  }
  clip(a, b, w, h, f) { this.x.save(); this.x.beginPath(); this.x.rect(a, b, w, h); this.x.clip(); f(); this.x.restore(); this.rect(null, a, b, w, h); return this; }
  crown(a, b, s = 1) { this.poly(C.gold, [[-30, 0], [-36, -34], [-15, -16], [0, -42], [15, -16], [36, -34], [30, 0]].map(([p, q]) => [a + p * s, b + q * s]), C.ink, 2); return this.circ(C.red, a, b - 9 * s, 5 * s, null); }
  vine(a, b, w) { const p = []; for (let i = 0; i <= 40; i++) p.push([a + (w * i) / 40, b + Math.sin(i * 0.6) * 8]); this.line(C.green, p, 4); for (let i = 2; i < 40; i += 5) this.ell(i % 2 ? C.lime : C.green, p[i][0], p[i][1] + (i % 2 ? 10 : -10), 11, 6, i % 2 ? 0.6 : -0.6, C.ink, 1.5); return this; }
  sparkle(a, b, w, h, n = 12, c = C.gold) { for (let i = 0; i < n; i++) this.star(c, a + this.r() * w, b + this.r() * h, 6 + this.r() * 12); return this; }

  // A storybook figure standing at (a, b). o: { robe, trim, hair, crown, beard, skin, arms, ogre, wings, face }
  figure(a, b, s, o = {}) {
    const x = this.x; x.save(); x.translate(a, b); x.scale(s * (o.flip ? -1 : 1), s);
    const robe = o.robe || C.blue, trim = o.trim || C.gold, skin = o.ogre ? C.ogre : o.skin || C.skin, wide = o.ogre ? 1.3 : 1;
    if (o.wings) { this.ell('rgba(200,220,255,0.8)', -40, -150, 30, 55, -0.6); this.ell('rgba(200,220,255,0.8)', 40, -150, 30, 55, 0.6); }
    if (o.cape) this.poly(o.cape, [[-30, -160], [30, -160], [62, 0], [-62, 0]]);
    if (o.hair && o.long) this.poly(o.hair, [[-28, -200], [28, -200], [34, -130], [-34, -130]]);
    const arm = (d, up) => { const e = up ? [d * 62, -200] : o.hold ? [d * 18, -118] : [d * 48 * wide, -95]; this.line(C.ink, [[d * 24 * wide, -150], e], 22); this.line(robe, [[d * 24 * wide, -150], e], 17); this.circ(skin, e[0], e[1], 10); };
    if (o.legs) { this.rect(o.legs, -22, -70, 16, 70); this.rect(o.legs, 6, -70, 16, 70); this.poly(robe, [[-28 * wide, -160], [28 * wide, -160], [40 * wide, -60], [-40 * wide, -60]]); this.rect(trim, -32 * wide, -105, 64 * wide, 10); }
    else { this.poly(robe, [[-26 * wide, -160], [26 * wide, -160], [52 * wide, 0], [-52 * wide, 0]]); this.rect(trim, -50 * wide, -16, 100 * wide, 12); this.poly(trim, [[-6, -150], [6, -150], [10, -16], [-10, -16]], null); }
    this.poly(o.collar || C.white, [[-30 * wide, -162], [30 * wide, -162], [20, -140], [-20, -140]]);
    arm(-1, o.up === 'l' || o.up === 'b'); arm(1, o.up === 'r' || o.up === 'b');
    if (o.ogre) { this.poly(skin, [[-22, -195], [-44, -215], [-36, -222], [-16, -205]]); this.poly(skin, [[22, -195], [44, -215], [36, -222], [16, -205]]); }
    this.ell(skin, 0, -188, 24 * wide, 28);
    if (o.hair) this.fill(o.hair, q => { q.arc(0, -192, 27 * wide, Math.PI * 0.95, Math.PI * 2.05); q.quadraticCurveTo(0, -205, -27 * wide, -188); });
    if (o.beard) this.poly(o.beard, [[-20, -182], [20, -182], [12, -160], [0, -150], [-12, -160]]);
    this.circ(C.ink, -9, -190, 3, null); this.circ(C.ink, 9, -190, 3, null);
    this.fill(null, q => (o.sad ? q.arc(0, -168, 8, Math.PI * 1.15, Math.PI * 1.85) : q.arc(0, -180, 8, 0.3, Math.PI - 0.3)), C.ink, 2.5);
    if (o.crown) this.crown(0, -210, 0.7);
    if (o.hat) this.poly(o.hat, [[-30, -205], [30, -205], [10, -250]]);
    x.restore(); return this;
  }
  castle(a, b, s) {
    const x = this.x; x.save(); x.translate(a, b); x.scale(s, s);
    const tw = (cx, w, h, c) => { this.rect(C.white, cx - w / 2, -h, w, h); this.poly(c, [[cx - w / 2 - 6, -h], [cx, -h - w * 1.6], [cx + w / 2 + 6, -h]]); this.rect(C.ink, cx - 4, -h + 14, 8, 16, null); this.line(C.ink, [[cx, -h - w * 1.6], [cx, -h - w * 1.6 - 16]], 2); this.poly(C.red, [[cx, -h - w * 1.6 - 16], [cx + 16, -h - w * 1.6 - 11], [cx, -h - w * 1.6 - 6]], null); };
    tw(-30, 30, 150, C.orange); tw(35, 30, 140, C.orange); tw(0, 40, 190, C.red);
    this.rect(C.white, -90, -80, 180, 80); for (let i = -90; i < 90; i += 20) this.rect(C.white, i, -92, 12, 12);
    tw(-90, 34, 110, C.orange); tw(90, 34, 110, C.orange); tw(-55, 24, 100, C.red); tw(55, 24, 100, C.red);
    this.fill(C.ink, q => { q.moveTo(-16, 0); q.lineTo(-16, -30); q.arc(0, -30, 16, Math.PI, 0); q.lineTo(16, 0); });
    x.restore(); return this;
  }
  tree(a, b, s) { this.rect('#6a4428', a - 6 * s, b - 50 * s, 12 * s, 50 * s); this.circ(C.green, a, b - 70 * s, 34 * s); this.circ(C.lime, a - 10 * s, b - 80 * s, 16 * s, null); return this; }
  sun(a, b, r) { this.star(C.orange, a, b, r * 1.7, 12, 0.6); this.circ(C.gold, a, b, r); this.circ(C.ink, a - r * 0.3, b - r * 0.15, r * 0.09, null); this.circ(C.ink, a + r * 0.3, b - r * 0.15, r * 0.09, null); this.fill(null, q => q.arc(a, b, r * 0.5, 0.4, 2.7)); return this; }
  moon(a, b, r, bg) { this.circ('#f4e8b0', a, b, r); this.circ(bg, a + r * 0.45, b - r * 0.2, r * 0.85, null); return this; }
  tower(a, b, s) {
    const x = this.x; x.save(); x.translate(a, b); x.scale(s, s);
    this.poly('#4a4450', [[-120, 0], [-60, -120], [-30, -200], [30, -200], [70, -110], [120, 0]]);
    this.rect('#8a8494', -24, -330, 48, 140); this.rect('#8a8494', -34, -380, 68, 56); this.poly('#3a3444', [[-44, -380], [0, -480], [44, -380]]);
    this.rect(C.gold, -9, -370, 18, 30); this.poly('#ff6a20', [[-120, 0], [-60, -14], [0, -4], [60, -16], [120, 0], [120, 20], [-120, 20]], null);
    x.restore(); return this;
  }
  rider(a, b, s) {
    const x = this.x; x.save(); x.translate(a, b); x.scale(s, s);
    const leg = (p) => { this.line(C.ink, p, 20); this.line(C.white, p, 15); };
    leg([[-70, -120], [-120, -60], [-160, -20]]); leg([[-50, -120], [-70, -55], [-100, -10]]); leg([[60, -120], [120, -90], [150, -110]]); leg([[50, -115], [90, -60], [140, -40]]);
    this.line('#c8b8a0', [[-90, -150], [-150, -160], [-190, -120]], 18);
    this.poly(C.red, [[-10, -250], [-120, -270], [-200, -230], [-150, -215], [-190, -190], [-20, -200]]);
    this.ell(C.white, 0, -140, 105, 45);
    this.poly(C.white, [[50, -170], [110, -250], [140, -230], [100, -130]]);
    this.ell(C.white, 150, -225, 45, 22, 0.5); this.poly(C.white, [[115, -245], [118, -275], [132, -250]]); this.circ(C.ink, 145, -235, 4, null);
    this.line('#c8b8a0', [[60, -180], [115, -255]], 10);
    this.poly(C.red, [[-60, -180], [40, -180], [30, -110], [-50, -110]]); this.star(C.gold, -10, -150, 18);
    this.line(C.ink, [[-5, -180], [20, -130], [10, -95]], 24); this.line('#b8bcc8', [[-5, -180], [20, -130], [10, -95]], 19);
    this.poly('#b8bcc8', [[-30, -270], [20, -270], [15, -180], [-25, -180]]); this.rect(C.gold, -27, -205, 44, 10);
    this.line(C.ink, [[10, -255], [60, -280]], 18); this.line('#b8bcc8', [[10, -255], [60, -280]], 13);
    this.line(C.ink, [[62, -275], [100, -400]], 10); this.line('#e8ecf4', [[62, -275], [100, -400]], 6); this.line(C.gold, [[45, -295], [85, -283]], 8);
    this.ell(C.skin, -3, -295, 22, 26); this.fill(C.gold, q => { q.arc(-3, -300, 27, Math.PI * 0.8, Math.PI * 2.1); q.quadraticCurveTo(10, -330, -25, -285); });
    this.circ(C.ink, 6, -297, 3, null); this.fill(null, q => q.arc(4, -288, 8, 0.2, 2.4));
    x.restore(); return this;
  }
}

const KING = { robe: C.blue, crown: 1, beard: '#8a6a4a', hair: '#8a6a4a', cape: C.red, legs: C.white };
const QUEEN = { robe: C.orange, crown: 1, hair: '#7a3a1a', long: 1 };

// [left, right] painters for each spread.
const SPREADS = [
  [b => { b.crown(300, 400, 2); b.vine(160, 430, 280); b.sparkle(200, 280, 200, 60, 5); },
    b => { b.initial('O', 60, 60, 130, C.green, C.red); b.text(['nce upon', 'a TIME...'], 210, 115, 46, { w: 330 }); b.vine(210, 190, 320);
      b.frame(90, 250, 420, 260, '#9ab8d0'); b.clip(90, 250, 420, 260, () => { b.ell('#6a8aa8', 200, 520, 220, 120, 0, null); b.ell(C.lime, 360, 540, 200, 170); b.castle(350, 400, 0.5); for (let i = 0; i < 6; i++) b.tree(120 + i * 70, 500 + (i % 2) * 10, 0.7); });
      b.text(['in the KINGDOM of', 'FAR FAR AWAY'], 300, 580, 42, { center: 1 }); b.band(690, 0); }],
  [b => { b.frame(90, 90, 420, 400, '#e8c890'); b.clip(90, 90, 420, 400, () => { b.poly(C.red, [[90, 90], [510, 90], [510, 200], [300, 140], [90, 200]]); b.rect(C.blue, 90, 440, 420, 50, null);
        b.figure(210, 470, 1.25, KING); b.figure(390, 470, 1.25, { ...QUEEN, hold: 1, flip: 1 }); b.ell(C.white, 360, 325, 34, 20, -0.3); b.circ(C.skin, 340, 318, 14); b.crown(338, 306, 0.3); b.sparkle(120, 180, 360, 60, 6); });
      b.text(['a darling', 'BABY GIRL'], 300, 570, 46, { center: 1 }); b.band(690, 2); },
    b => { b.initial('F', 60, 60, 120, C.red); b.text(['rom every', 'village rose'], 200, 110, 44, { w: 340 });
      [[120, C.green, 'b'], [210, C.red, 'r'], [300, C.blue, 'b'], [390, C.orange, 'l'], [480, '#6a3a7a', 'b']].forEach(([px, c, u], i) => b.figure(px, 470 + (i % 2) * 20, 0.85, { robe: c, up: u, hair: ['#6a4a2a', C.gold, '#3a2a1a'][i % 3], legs: i % 2 ? '#5a4030' : null, hat: i === 2 ? C.gold : null, long: !(i % 2) }));
      b.sparkle(80, 210, 440, 60, 10, C.red); b.text(['a great CHEER!'], 300, 600, 56, { center: 1 }); b.band(690, 1); }],
  [b => { b.initial('T', 60, 60, 120, C.night); b.text(['hen NIGHT', 'fell...'], 200, 110, 46, { w: 340 });
      b.figure(220, 600, 1.4, { ...KING, sad: 1, up: 'r' }); b.figure(390, 600, 1.4, { ...QUEEN, sad: 1, flip: 1, up: 'r' }); b.sparkle(100, 220, 400, 50, 6, C.blue); b.band(690, 1); },
    b => { b.frame(90, 90, 420, 400, C.night); b.clip(90, 90, 420, 400, () => { b.sparkle(100, 100, 400, 200, 14, C.white); b.sun(170, 170, 34); b.moon(420, 170, 40, C.night);
        b.figure(210, 470, 0.95, { robe: '#d87090', hair: '#a04a1a', long: 1, crown: 1 }); b.figure(390, 470, 0.95, { robe: C.green, hair: '#a04a1a', ogre: 1, sad: 1, crown: 1 }); b.line(C.gold, [[270, 360], [320, 360]], 6); b.poly(C.gold, [[320, 345], [340, 360], [320, 375]], null); });
      b.text(['and a dreadful', 'SPELL took hold'], 300, 570, 42, { center: 1 }); b.band(690, 0); }],
  [b => { b.initial('D', 60, 60, 120, C.green, C.red); b.text(['esperate, they', 'called upon'], 200, 110, 42, { w: 340 });
      b.circ('rgba(180,210,255,0.6)', 380, 370, 130, '#8aa0d0', 3); b.figure(380, 470, 0.9, { robe: '#e08ac0', hair: '#e8e8f0', wings: 1, up: 'r' }); b.line(C.ink, [[436, 290], [470, 240]], 4); b.star(C.gold, 472, 236, 20, 5, 0.45);
      b.figure(170, 560, 1.05, { ...KING, sad: 1, up: 'r' }); b.sparkle(90, 220, 160, 100, 6); b.text(['a FAIRY GODMOTHER'], 300, 640, 44, { center: 1 }); b.band(690, 2); },
    b => { b.frame(90, 90, 420, 400, '#3a3050'); b.clip(90, 90, 420, 400, () => { b.sparkle(100, 100, 400, 200, 12, C.white); b.tower(300, 470, 0.75); b.circ(C.skin, 300, 203, 6, null); });
      b.text(['sealed in a TOWER', 'to await one KISS'], 300, 570, 42, { center: 1 }); b.band(690, 1); }],
  [b => { b.vine(80, 120, 440); b.text(['from the', 'dashing'], 300, 260, 60, { center: 1, c: C.blue }); b.text(['PRINCE', 'CHARMING'], 300, 440, 84, { center: 1 }); b.crown(300, 640, 1.2); b.sparkle(80, 150, 440, 40, 8); b.band(690, 0); },
    b => { for (let i = 0; i < 4; i++) b.tree(120 + i * 120, 420, 1.9); b.ell(C.lime, 300, 640, 260, 90, 0, null); b.rider(290, 620, 1.15); b.band(690, 2); }],
];

export const SPREAD_COUNT = SPREADS.length;
export const pageTex = (k, side) => paint(SPREADS[k][side], 40 + k * 2 + side);

export function coverTex() {
  return canvasTex(W, H, x => {
    x.fillStyle = '#6a3a2a'; x.fillRect(0, 0, W, H); const r = rng(5);
    for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(${r() < 0.5 ? '20,8,4' : '200,150,110'},${r() * 0.12})`; x.fillRect(r() * W, r() * H, 3 + r() * 20, 2 + r() * 6); }
    const b = new Brush(x, r);
    b.rect(null, 40, 40, 520, 720, C.gold, 10).rect(null, 64, 64, 472, 672, C.gold, 3);
    for (const [cx, cy] of [[64, 64], [536, 64], [64, 736], [536, 736]]) b.diamond(C.gold, cx, cy, 26);
    b.crown(300, 330, 3); b.star(C.gold, 300, 180, 30, 8, 0.5);
    x.font = `bold 64px ${SERIF}`; x.textAlign = 'center'; x.fillStyle = C.gold; x.fillText('A Fairy Tale', 300, 470);
    x.font = `italic 36px ${SERIF}`; x.fillText('of Far Far Away', 300, 530);
    b.line(C.gold, [[160, 570], [440, 570]], 4); b.diamond(C.gold, 300, 570, 14);
  });
}
