import { T, paint, boxMesh, Batch } from './gfx.js';
import { track, courses, WIDTH, BASE, DECK, LAUNCH, PUMP, random } from './physics.js';
import { EDGE, WALL } from './pins.js';

function plywood() {
  const rand = random(105);
  return paint(1536, 1536, (c, w, h) => {
    for (let j = 0; j < 5; j++) for (let i = 0; i < 8; i++) {
      const x = i * 192, y = j * h / 5;
      c.fillStyle = ['#f5f5f1', '#f5f6f7', '#f0f2f5', '#f8f8f7'][Math.floor(rand() * 4)];
      c.fillRect(x, y, 193, h / 5 + 1);
      c.fillStyle = '#73809899'; c.fillRect(x, y, 1.45, h / 5); c.fillRect(x, y, 192, 2.5);
      c.fillStyle = '#ffffff'; c.fillRect(x, y + 3, 192, 2);
      for (const dx of [7, 185]) for (let k = 0; k < 5; k++) {
        c.fillStyle = '#4153719e'; c.beginPath(); c.arc(x + dx, y + k * 73 + 9, 1.55, 0, 6.29); c.fill();
      }
    }
    for (let i = 0; i < 25500; i++) {
      c.fillStyle = i % 2 ? '#66717a0d' : '#9c82760a';
      c.fillRect(rand() * w, rand() * h, 1 + rand() * 2, rand() ** 2 * 160);
    }
    for (const left of [true, false]) {
      c.save(); if (!left) { c.translate(w, 0); c.scale(-1, 1); }
      c.fillStyle = left ? '#ff4812' : '#0764fa'; c.fillRect(0, 0, 56, h); c.fillRect(65, 0, 7, h);
      for (let j = 0; j < 5; j++) {
        c.fillStyle = '#fff'; c.fillRect(0, j * h / 5, 30, 7);
        c.fillStyle = '#151f3f92'; c.fillRect(56, j * h / 5, 29, 3.5);
      }
      c.restore();
    }
  });
}
function branding() {
  return paint(1536, 128, (c, w, h) => {
    c.fillStyle = '#14214d'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#32478b'; c.fillRect(0, 0, w, 9);
    c.fillStyle = '#ffda09'; c.fillRect(0, 11, w, 3);
    c.font = 'italic 1000 71px sans-serif';
    c.fillStyle = '#ffffff'; c.fillText('MEGA', 55, 93); c.fillText('APEX', 830, 93);
    c.fillStyle = '#ffdf16'; c.fillText('DROP', 294, 93);
    c.font = 'italic bold 53px sans-serif'; c.fillStyle = '#ffffff'; c.fillText('MOTION', 1053, 91);
    c.transform(1, 0, -.42, 1, 0, 0);
    for (const start of [636, 1390]) for (let i = 0; i < 4; i++) {
      c.fillStyle = i % 2 ? '#ffa21b' : '#ffe312'; c.fillRect(start + i * 31, 35, 18, 63);
    }
  });
}

// Tessellate in both directions for the helmet lens. Channels continue
// across the gap on the straight runout at the top of the kicker.
function strip(group, tier, lo, hi, width, map, repeat, off = 0, wall = 0, center = 0, channel = false) {
  const rows = Math.ceil((hi - lo) * 2), cols = wall ? 1 : channel ? 10 : 26;
  const pts = [], uv = [], ix = [];
  for (let i = 0; i <= rows; i++) {
    const s = lo + (hi - lo) * (i / rows);
    const { y, d, a } = s > LAUNCH ? { y: DECK, d: s, a: 0 } : track(s, tier);
    for (let j = 0; j <= cols; j++) {
      const t = j / cols, up = off + wall * t - (channel ? .33 * Math.sin(t * Math.PI) : 0);
      pts.push(center + (t - .5) * width, y + up * Math.cos(a), -d + up * Math.sin(a));
      if (wall) uv.push(-s / repeat * Math.sign(center), t);
      else uv.push(t, repeat ? s / repeat : i / rows);
      if (i * j) {
        const b = i * (cols + 1) + j;
        ix.push(b - cols - 2, b - cols - 1, b, b - cols - 2, b, b - 1);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  return boxMesh(group, g, new T.MeshBasicMaterial({ map, side: T.DoubleSide, transparent: off > .001, depthWrite: off <= .001 }));
}
function chevron(c, x, y, w, h, color) {
  c.fillStyle = color; c.beginPath();
  c.moveTo(x, y); c.lineTo(x + w / 2, y + h * .57); c.lineTo(x + w / 2, y + h);
  c.lineTo(x, y + h * .43); c.lineTo(x - w / 2, y + h); c.lineTo(x - w / 2, y + h * .57); c.fill();
}
export function ramp(scene) {
  const floor = plywood(), banner = branding();
  const deck = paint(1024, 1024, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#003ccd'); g.addColorStop(.48, '#0774ff'); g.addColorStop(1, '#032d94');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = '#fcfbff'; c.fillRect(0, 12, w, 21); c.fillRect(0, 49, w, 4);
    for (let i = 0; i < 22; i++) {
      c.fillStyle = '#ffffff88'; c.fillRect(7 + 48 * i, 2, 23, 6);
      c.fillStyle = '#04175b'; c.fillRect(i * 128, 0, 2, h);
    }
    for (const x of [33, 982]) { c.fillStyle = '#d2ebff'; c.fillRect(x, 0, 9, h); }
    for (const x of [166, 858]) for (const y of [78, 173, 268]) chevron(c, x, y, 113, 112, '#e8f8ff');
    for (const x of [72, 937]) { c.fillStyle = '#51acff'; c.fillRect(x, 0, 15, h); }
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = 'italic 1000 110px sans-serif'; c.fillText('DROP', 512, 200);
  });
  const marks = paint(1024, 1024, c => {
    for (const y of [60, 360, 660]) {
      chevron(c, 512, y, 790, 232, '#121e42'); chevron(c, 512, y + 22, 726, 187, '#ffdf00');
    }
  });
  const boost = paint(512, 1024, (c, w, h) => {
    c.fillStyle = '#003878'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#00faff'; c.fillRect(0, 0, 19, h); c.fillRect(w - 19, 0, 19, h);
    c.shadowBlur = 38; c.shadowColor = '#00ffb0';
    for (const y of [30, 273, 516, 759]) {
      chevron(c, 256, y, 418, 204, '#00ffae'); chevron(c, 256, y + 38, 418, 164, '#ecffff');
    }
  });
  const glass = paint(512, 1024, (c, w, h) => {
    c.fillStyle = '#194365'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 11; i++) for (let j = 0; j < 24; j++) {
      c.fillStyle = (i + j) % 3 ? '#417192' : '#6695aa'; c.fillRect(i * 47, j * 43, 43, 37);
    }
  });
  const gutters = ['#ff500d', '#007aff'].map(color => paint(128, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, 0);
    for (const [p, col] of [[0, color], [.12, '#0c1628'], [.52, '#415168'], [.72, '#0e1733'], [1, color]]) g.addColorStop(p, col);
    c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = color;
    for (const x of [0, 121]) c.fillRect(x, 0, 7, h);
    for (const y of [0, 80, 160]) chevron(c, 64, y, 55, 38, '#000515a6');
  }));
  const group = new T.Group(); scene.add(group);
  return ({ tier, strips }) => {
    group.traverse(o => {
      if (!o.isMesh) return;
      if (!o.isInstancedMesh) o.geometry.dispose(); else o.dispose();
      o.material.dispose();
    });
    group.clear();
    const { start, topD, height } = courses[tier];
    strip(group, tier, start - 6, LAUNCH, 2 * EDGE, floor, 12);
    strip(group, tier, start - 2, start + 15, 6.85, deck, 0, .039);
    strip(group, tier, PUMP - 7, PUMP + 6, 8, marks, 0, .017);
    for (const { s, x, width } of strips) strip(group, tier, s - 4, s + 4, 2 * width, boost, 0, .02, 0, x);
    boxMesh(group, new T.BoxGeometry(25, height + 2.7, 23, 10, 28, 10), new T.MeshLambertMaterial({ map: glass }), 0, (height + 2.7) / 2, topD - 12.2);
    const frame = new Batch(group);
    for (const side of [-1, 1]) {
      const gutter = gutters[side === -1 ? 0 : 1], outside = WIDTH / 2;
      for (const [a, b] of [[start - 6, LAUNCH], [54, WALL]]) {
        strip(group, tier, a, b, outside - EDGE, gutter, 4, 0, 0, side * (EDGE + outside) / 2, true);
        strip(group, tier, Math.max(a, -21), b, 0, banner, 15, 0, 1.24, side * outside);
      }
      for (let s = start; s < LAUNCH; s += 1.5) {
        const p = track(s, tier), q = track(s + 1.5, tier);
        frame.beam(side * 5.87, p.y - .43, p.d, side * 5.87, q.y - .43, q.d, .33, 0x393c53);
        if (s >= -21) frame.add(side * 6.06, p.y + .44, p.d - .44 * Math.sin(p.a), .13, 1.56, .14, 0x203265, p.a);
      }
      for (let s = start; s < LAUNCH; s += 6) {
        const p = track(s, tier);
        for (let y = p.y - .47; y > 0; y -= 3) frame.add(side * 5.44, y - 1.5, p.d - .3, .49, 3, .54, 0x394257);
        const q = track(Math.min(s + 6, LAUNCH), tier);
        frame.beam(side * 5.32, p.y - .56, p.d - .25, side * 5.32, Math.max(0, q.y - 9), q.d, .25, 0x9194a3);
      }
      for (let d = 54; d < WALL; d += 2) {
        frame.add(side * 6.13, DECK + .36, d + 1, .12, 1.7, 2, 0x142355);
        frame.add(side * 6, DECK + 1.26, d + 1, .2, .13, 2, side < 0 ? 0xff4c07 : 0x008fff);
        if (d % 8 === 0) frame.add(side * 5, DECK / 2 - .3, d, .65, DECK, .75, 0x344261);
      }
    }
    frame.add(0, DECK - .77, (54 + WALL) / 2, WIDTH, .8, WALL - 54, 0x182449);
    frame.add(0, DECK - .25, 54, 2 * EDGE, .49, .2, 0xdd9043);
    frame.add(0, BASE - .1, 50, 15, .9, 10, 0x203368);
    frame.finish();
  };
}
