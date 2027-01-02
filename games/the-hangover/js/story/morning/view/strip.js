// 1.6 km of casino boulevard running north. Traffic keeps to |x| < 12.5; everything solid stands beyond 13.
import { place, arch } from '../arch/kit.js';
import * as F from '../arch/furn.js';
import * as G from '../arch/green.js';
import { tower, lattice, pyramid, needle, wheel, mountains, roadPaint, ad, beam, signal, bin, streetBench, cityGround, FACADES } from '../arch/city.js';
import { random } from '../../../core/math.js';
import { SERIF, SANS, text } from '../arch/art.js';

const PI = Math.PI;
// name, short, facade, wall, neon, style, landmark
const RESORTS = [
  ['THE PALACE', 'PALACE', 'cream', '#e6dcc8', '#ffcc66', 'roman'],
  ['BELLAVISTA', 'BELLA', 'sand', '#d8c0a0', '#ffb060', 'lake'],
  ['ROCK HOUSE', 'ROCK', 'dark', '#4a4448', '#ff3a5a', 'modern'],
  ['LE PETIT PARIS', 'PARIS', 'cream', '#e0d0b8', '#ffc060', 'roman', 'lattice'],
  ['CORALINA', 'CORAL', 'teal', '#c8d8d0', '#30e0d0', 'shops'],
  ['GOLDEN SPHINX', 'SPHINX', 'gold', '#c8a878', '#ffd040', 'roman', 'pyramid'],
  ['MIRAGEON', 'MIRAGE', 'gold', '#d8c8b0', '#ff8a30', 'modern'],
  ['CASA FORTUNA', 'FORTUNA', 'rose', '#d8b098', '#ff4a9a', 'shops'],
  ['STARFALL', 'STARS', 'blue', '#8a94a8', '#40b0ff', 'modern', 'wheel'],
  ['EL DORADO', 'DORADO', 'bronze', '#b89a78', '#ffb030', 'roman'],
  ['RIVAGE', 'RIVAGE', 'white', '#dcdcd8', '#a070ff', 'modern'],
  ['LUCKY SEVEN', 'LUCKY', 'silver', '#c8b8b0', '#ff3030', 'shops'],
  ['THE MONARCH', 'MONARCH', 'bronze', '#c8b8a0', '#ffe0a0', 'roman'],
  ['OASIS ROYALE', 'OASIS', 'teal', '#d0c0a0', '#50ffa0', 'lake'],
  ['SILVER SANDS', 'SILVER', 'silver', '#c0c4c8', '#80c0ff', 'modern'],
  ['HIGH NOON', 'NOON', 'sand', '#c8a080', '#ff7030', 'shops'],
];
const SHOPS = ['GIFTS', 'PIZZA', 'SOUVENIRS', 'TACOS', 'PHARMACY', 'DONUTS', '½ PRICE TIX', 'GELATO', 'SHADES', 'BURGERS'];

export const build = place(async (k, { def, R }) => {
  const night = k.night, r = random(77), L = def.road?.length || 1600, Z0 = 300, Z1 = -L - 500, CH = 300;
  const dens = k.lite ? 0.35 : k.lo ? 0.65 : 1, near = !k.lite;
  k.stretch(CH, k.lo ? 700 : 1100, k.lo ? 300 : 450);

  const asph = k.m('asphalt', '#55555a', { scale: 1.5 }), walk = k.m('sidewalk', '#b4aca0', { dirt: 1.2 }), pave = k.m('pavers', '#a89484', { edges: false });
  const stone = c => k.mt('stucco', c, { relief: false, edges: false }), trim = k.c('#e4dccb', 'matte'), dark = k.c('#1e1e22'), metal = k.c('#6a6e72', 'metal');
  const lit = (c, n = 2.5, d = 0) => (night ? k.glow(c, n) : d ? k.glow(c, d) : k.c(c));
  const A = k.atlas, hedge = k.m('hedge', null, { relief: false, edges: false });

  // painted fronts: shop windows and lit lobbies
  const front = (i, kind) => A.cell(`front${kind}${i}`, 256, 128, (c, w, h, q) => {
    const warm = ['#ffcf88', '#ffb870', '#ffe0b0', '#ff9ac0'][i % 4];
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, night ? warm : '#4a5058'); g.addColorStop(1, night ? '#6a3a20' : '#22262c'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let j = 0; j < 30; j++) { c.fillStyle = `hsla(${q() * 360},55%,${night ? 55 : 38}%,${night ? 0.45 : 0.3})`; c.fillRect(q() * w, h * (0.35 + q() * 0.45), 8 + q() * 30, 10 + q() * 40); }
    for (let j = 0; j < 8; j++) { c.fillStyle = night ? '#fff4d8' : 'rgba(255,230,190,.55)'; c.beginPath(); c.arc(16 + j * 32, 16, 5, 0, 7); c.fill(); }
    if (!night) { c.fillStyle = 'rgba(170,200,230,.2)'; c.beginPath(); c.moveTo(60, 0); c.lineTo(130, 0); c.lineTo(70, h); c.lineTo(0, h); c.fill(); }
    c.fillStyle = kind === 'door' ? '#a8843c' : '#15161a'; for (let j = 0; j <= 4; j++) c.fillRect(j * 64 - 3, 0, 6, h); c.fillRect(0, 0, w, 5); c.fillRect(0, 34, w, 4); c.fillRect(0, h - 5, w, 5);
  });
  const fg = night ? 1.25 : 0;
  const signCell = (name, col, j) => A.cell('n' + name, 384, 84, (c, w, h) => { c.fillStyle = '#120e18'; c.fillRect(0, 0, w, h); c.strokeStyle = col; c.lineWidth = 4; c.strokeRect(5, 5, w - 10, h - 10); text(c, name, w / 2, h / 2 + 3, 48, col, { f: j % 2 ? SERIF : SANS, w: 900, max: w - 40, glow: col }); });
  const crown = (name, col) => A.cell('c' + name, 384, 72, (c, w, h) => text(c, name, w / 2, h / 2 + 3, 56, night ? col : '#f0e8d8', { f: SERIF, w: 900, max: w - 16, stroke: '#201810', lw: 7 }));
  const bulbs = A.cell('bulbs', 256, 32, (c, w, h) => { c.fillStyle = '#2a1a08'; c.fillRect(0, 0, w, h); for (let i = 0; i < 32; i++) for (let j = 0; j < 4; j++) { c.fillStyle = (i + j) % 3 ? '#ffd070' : '#fff4d0'; c.beginPath(); c.arc(4 + i * 8, 4 + j * 8, 2.8, 0, 7); c.fill(); } });
  const shopSign = i => A.sign(SHOPS[i % SHOPS.length], { w: 192, h: 48, bg: ['#f4f0e4', '#b02030', '#1a4a8a', '#f0c020', '#1a6a4a'][i % 5], fg: ['#b02030', '#ffffff', '#ffffff', '#202020', '#ffffff'][i % 5] });

  // ---- road
  const cross = []; for (let z = -230; z > -L; z -= 360) cross.push(z);
  const nearCross = (z, d) => cross.some(c => Math.abs(c - z) < d);
  const span = (m, a, b, z0, z1, y) => k.floor(m, Math.min(a, b), z0, Math.max(a, b), z1, y);
  for (let z = Z0; z > Z1; z -= CH) {
    k.floor(asph, -12.6, z - CH, 12.6, z, 0);
    for (const s of [-1, 1]) { span(walk, s * 12.6, s * 22, z - CH, z, 0.12); span(pave, s * 22, s * 140, z - CH, z, 0.1); k.box(k.c('#b8b2a8', 'matte'), 0.3, 0.14, CH, s * 12.7, 0, z - CH / 2, { b: 0, skip: 'b' }); }
  }
  for (const x of [-0.25, 0.25]) roadPaint(k, x, Z0, Z1, { color: '#d8a820' });
  for (const x of [4.3, 7.9, -4.3, -7.9]) roadPaint(k, x, Z0, Z1, { dash: 3, gap: 9 });
  for (const x of [11.8, -11.8]) roadPaint(k, x, Z0, Z1);
  if (!k.lo) for (let z = 100; z > -L - 100; z -= 30) k.decal(r.pick(['oil', 'crack', 'patch', 'manhole', 'stain']), [r.range(-11, 11), 0.002, z], [0, 1, 0], { size: r.range(1, 2.4), opacity: 0.5 });

  // ---- intersections with signals and footbridges
  const white = k.c('#dcd8cc', 'matte');
  cross.forEach((z, ci) => {
    for (const o of [-11, 11]) for (let x = -11.5; x <= 11.5; x += 1.3) k.floor(white, x, z + o - 1.8, x + 0.65, z + o + 1.8, 0.013);
    for (const s of [-1, 1]) { span(asph, s * 12.5, s * 400, z - 9, z + 9, 0.16); k.floor(white, s > 0 ? 0.5 : -11.8, z + s * 14, s > 0 ? 11.8 : -0.5, z + s * 14 + 0.4, 0.013); }
    signal(k, 13.4, z - 12, PI, 11); signal(k, -13.4, z + 12, 0, 11);
    if (ci % 2 === 0) {
      const m = k.c('#cfc8bc', 'matte'), bz = z + 22;
      k.box(m, 40, 1.0, 4.5, 0, 6.6, bz, 0); k.box(m, 40, 0.4, 5, 0, 10.6, bz, 0);
      for (const s of [-1, 1]) {
        k.box(m, 5, 12.5, 6, s * 21, 0, bz, 0); k.box(k.c('#8a8478', 'matte'), 5.4, 0.6, 6.4, s * 21, 12.5, bz, 0);
        k.quad(k.glass('#90a8b8', 0.3), 37, 3, 0, 7.6, bz + s * 2.2);
        for (let x = -18; x <= 18; x += 3) k.box(metal, 0.15, 3, 0.15, x, 7.6, bz + s * 2.2, 0);
        k.box(dark, 13, 4, 0.3, 0, 7.2, bz + s * 2.45, 0); k.pic(ad(k, ci + (s > 0 ? 1 : 4)), 12.6, 3.78, 0, 9.2, bz + s * 2.62, s > 0 ? 0 : PI, { glow: night ? 1.5 : 0.25 });
        if (night) k.box(k.glow('#40c0ff', 3), 37, 0.12, 0.1, 0, 6.8, bz + s * 2.3, 0);
      }
    }
  });

  // ---- kerbside: palms, lamps, benches
  let i = 0;
  for (let z = Z0 - 20; z > Z1; z -= 18, i++) for (const s of [-1, 1]) {
    const zz = z + (s > 0 ? 9 : 0); if (nearCross(zz - 4, 26) || (s > 0 && zz > -16 && zz < 4)) continue;
    if (i % 3 === 0) {
      k.rep('lamp', () => { if (!k.piece('streetlamp', 0, 0, 0, 0, { shade: lit('#ffd8a0', 5), iron: metal })) k.cyl(metal, 0.1, 7.5, 0, 0, 0, { seg: 5 }); }, s * 13.4, 0.1, zz, -s * PI / 2, 1.15);
      if (night) { A.halo(s * 10, 0.03, zz, 18, 22, '#ffc890', 0.2); k.light([s * 10.5, 8.4, zz], '#ffc890', 90, 30, { glow: 0.6 }); }
      if (near) k.box(k.c(['#a02030', '#20408a', '#c08a20'][(i / 3) % 3], 'cloth'), 0.7, 1.8, 0.03, s * 13.9, 4, zz, 0);
    } else if (!k.lo || i % 3 === 1) {
      G.many(k, (i + (s > 0 ? 1 : 0)) % 4 < 2 ? 'palm2' : 'palm', s * 14.4, 0.1, zz, r.range(0.85, 1.15));
      k.box(k.c('#8a8070', 'matte'), 1.8, 0.3, 1.8, s * 14.4, 0.1, zz, { b: 0, skip: 'b' });
      if (night && i % 2) A.halo(s * 14.4, 0.45, zz, 3, 3, '#ffd090', 0.5);
      if (near && i % 3 === 2) { k.rep('bench', () => streetBench(k, 0, 0, 0), s * 14.6, 0.12, zz + 5, s * PI / 2); k.rep('bin', () => bin(k, 0, 0), s * 13.6, 0.12, zz + 3); }
      if (!k.lo && i % 6 === 1) k.at(s * 15, 0.12, zz - 5, 0, () => { // advertising kiosk
        k.box(dark, 1.6, 2.6, 0.5, 0, 0, 0, 0); for (const d of [-1, 1]) k.pic(A.poster(i & 3), 1.3, 1.75, 0, 1.5, d * 0.26, d > 0 ? 0 : PI, { glow: night ? 1.25 : 0.25 });
      });
    }
  }

  // ---- resorts
  const lots = [];
  for (const s of [-1, 1]) {
    let z = Z0 - 30 - (s > 0 ? 0 : 40);
    while (z > Z1 + 80) {
      let w = r.range(110, 150); const c = cross.find(c => c < z && c > z - w - 30);
      if (c !== undefined) { if (z - c - 30 > 70) w = z - c - 30; else { z = c - 20; continue; } }
      lots.push([s, z - w / 2, w]); z -= w + r.range(10, 22);
    }
  }
  lots.sort((a, b) => b[1] - a[1]);
  const first = lots.findIndex(l => l[1] < 40);
  lots.forEach(([s, cz, w], li) => {
    const j = (((li - first) % RESORTS.length) + RESORTS.length) % RESORTS.length, [name, short, kind, wallC, col, style, mark] = RESORTS[j];
    const set = style === 'shops' ? 20.5 : style === 'lake' ? 23 : 25 + r() * 3, wall = stone(wallC), pw = w - 6, ph = style === 'shops' ? 7 : r.range(12.5, 16);
    const sign = signCell(name, col, j), sg = night ? 2.25 : 0.5;
    k.at(s * set, 0.1, cz, -s * PI / 2, () => { // local +z faces the road
      const podium = () => {
        if (style === 'shops') {
          const cnt = Math.floor(pw / 12);
          for (let b = 0; b < cnt; b++) {
            const x = -pw / 2 + (b + 0.5) * pw / cnt, bw = pw / cnt - 0.4, bh = 6 + ((b * 7 + j) % 3) * 1.5, cc = ['#d8c8b0', '#c0a890', '#b8c0c0', '#d8b8a8', '#c8c0a0'][(b + j) % 5];
            k.box(stone(cc), bw, bh, 16, x, 0, -8, { b: 0, skip: 'b' }); k.box(trim, bw + 0.3, 0.4, 16.3, x, bh, -8, 0);
            k.pic(front(b & 3, 'shop'), bw - 2, 3, x, 1.8, 0.04, 0, { glow: fg });
            k.pic(shopSign(b + j), 6, 1.5, x, 4.8, 0.06, 0, { glow: night ? 1.5 : 0 });
            if (near) k.box(k.c(['#a02a2a', '#2a5a8a', '#2a6a4a', '#c88a2a'][b % 4], 'cloth'), bw - 1.5, 0.06, 1.8, x, 3.5, 0.9, { rx: 0.3, b: 0 });
            if (night && b % 3 === 1) k.light([x, 4, 4], b % 2 ? col : '#ffc890', 70, 30);
          }
          return;
        }
        k.box(wall, pw, ph, 36, 0, 0, -18, { b: 0, skip: 'b' });
        k.box(trim, pw + 1, 1.0, 37, 0, ph, -18, 0); k.box(trim, pw + 0.5, 0.4, 36.5, 0, ph - 1.4, -18, 0);
        const bays = Math.floor(pw / 10), bw = pw / bays;
        for (let b = 0; b < bays; b++) {
          const x = -pw / 2 + (b + 0.5) * bw, mid = Math.abs(x) < 14 && style !== 'lake';
          if (style !== 'modern') {
            k.pic(front(b & 1, 'door'), 6, 5.2, x, 2.6, 0.05, 0, { glow: fg });
            if (!k.lo) { F.archway(k, trim, 6, 8.2, x, 0, { t: 0.6, d: 0.5, key: false }); k.ext(k.c('#a88a50', 'metal'), arch(6, 3, 8).slice(2), 0.05, x, 5.2, 0.03, { key: 'fan' }); }
            if (near && !mid && b % 2) k.pic(A.poster((b + j) & 3), 2.2, 3, x, 2.6, 0.12, 0, { glow: night ? 1.25 : 0.25 });
          } else {
            k.pic(front(2 + (b & 1), 'shop'), bw - 1, 6, x, 3.4, 0.05, 0, { glow: fg });
            k.box(metal, 0.5, ph, 1.2, x - bw / 2, 0, 0.5, 0);
            if (!mid && b % 2) { k.box(dark, bw - 1.6, 3.2, 0.4, x, 7.4, 0.2, 0); k.pic(ad(k, b + j), bw - 2, (bw - 2) * 0.3, x, 9, 0.42, 0, { glow: night ? 1.5 : 0.5 }); }
          }
        }
        if (night) k.box(k.glow(col, 3), pw + 1.2, 0.3, 0.3, 0, ph + 0.4, 0.6, 0);
        if (style === 'lake') return;
        // entrance canopy with a bulb marquee
        const cd = Math.min(9, set - 19.5);
        k.box(style === 'roman' ? trim : dark, 28, 2.2, cd, 0, 6.5, cd / 2, 0);
        for (let q = -1; q <= 1; q++) k.pic(bulbs, 9.3, 1.2, q * 9.3, 7.6, cd + 0.03, 0, { glow: night ? 2.5 : 0.5 });
        for (const d of [-1, 1]) k.pic(bulbs, cd, 1.2, d * 14.03, 7.6, cd / 2, d * PI / 2, { glow: night ? 2.5 : 0.5 });
        k.floor(lit('#ffd8a0', 1.6, 0.8), -13, 0.5, 13, cd - 0.5, 6.47, true);
        for (const x of [-13, -5, 5, 13]) k.cyl(style === 'roman' ? trim : metal, 0.5, 6.5, x, 0, cd - 0.8, { seg: 10 });
        k.box(dark, 22.6, 5.4, 0.6, 0, 8.7, cd - 1.4, 0); k.pic(sign, 22, 4.8, 0, 11.4, cd - 1.08, 0, { glow: sg });
        if (night) { A.halo(0, 0.06, cd + 3, 44, 26, col, 0.3); k.light([0, 5.5, cd + 2], col, 160, 45, { pri: 10 }); k.light([-pw / 3, 6, 6], '#ffc890', 80, 35); k.light([pw / 3, 6, 6], '#ffc890', 80, 35); }
      };
      if (style === 'lake') {
        // a lake with jets in front of a set-back front
        k.box(trim, pw, 0.9, 0.6, 0, 0, 3, 0); k.floor(k.m('water', '#2a5a70'), -pw / 2, -40, pw / 2, 3, 0.5);
        for (const d of [-1, 1]) k.box(trim, 0.6, 0.9, 43, d * pw / 2, 0, -18.5, 0);
        if (near) for (let f = -8; f <= 8; f++) k.cyl(night ? k.glow('#cfe4ff', 1.2) : k.c('#dfe8ec', 'matte'), 0.6, 5 + 12 * Math.cos(f / 6) ** 2, f * 4, 0.5, -16 - Math.abs(f) * 0.8, { r2: 0.08, seg: 6, open: true });
        k.at(0, 0, -40, 0, podium);
        if (night) k.light([0, 8, -10], '#a0c0ff', 200, 60);
      } else podium();

      // the tower behind
      const th = r.range(80, 150), back = style === 'lake' ? -95 : -62;
      if (mark === 'lattice') lattice(k, 0, 0, -75, 165, { ry: 0.6 });
      else if (mark === 'pyramid') pyramid(k, 10, 0, -160, 170);
      else if (mark === 'wheel') wheel(k, 0, 0, -90, 70, { ry: 0.7 });
      else {
        const tw = Math.min(pw * 0.85, 110), shape = style === 'lake' ? 'curve' : ['slab', 'step', 'slab'][j % 3];
        tower(k, 0, back, tw, 24, th, kind, { shape, neon: col, strips: j % 2 === 0, spire: j % 5 === 0 });
        if (shape !== 'curve') k.pic(crown(name, col), 48, 9, 0, th - 9, back + 12.8, 0, { glow: night ? 2.5 : 0.25 });
        if (j % 3 === 0) tower(k, pw * 0.3, back - 70, 70, 22, th * 0.8, kind, { ry: 0.5, neon: col });
      }
      // roadside pylon
      const px = (j % 2 ? 1 : -1) * (pw / 2 - 8), pz = set - 21.5;
      for (const d of [-1.2, 1.2]) k.box(metal, 0.7, 9, 0.7, px, 0, pz + d, 0);
      k.box(dark, 1.4, 17, 4.4, px, 8, pz, 0); k.box(lit(col, 3), 1.6, 0.5, 4.6, px, 25, pz, 0);
      const vs = A.vsign(short, { fg: col });
      for (const d of [-1, 1]) k.pic(vs, 3.6, Math.min(16, short.length * 2.6), px + d * 0.72, 16.5, pz, d * PI / 2, { glow: night ? 2.5 : 0.5 });
      k.box(dark, 1.2, 2.6, 8, px, 5, pz, 0); for (const d of [-1, 1]) k.pic(ad(k, j), 7.6, 2.28, px + d * 0.62, 6.3, pz, d * PI / 2, { glow: night ? 1.5 : 0.5 });
      // planted strips between pavement and front
      if (style !== 'shops' && near) for (const d of [-1, 1]) for (let q = 18; q < pw / 2 - 16; q += 14) { k.box(k.c('#b8ae9c', 'matte'), 9, 0.5, 1.6, d * (q + 4), 0, set - 22.5, { b: 0, skip: 'b' }); k.box(hedge, 8.6, 0.6, 1.2, d * (q + 4), 0.5, set - 22.5, { b: 0, skip: 'b' }); }
    });
  });

  // ---- distance
  k.chunk = 0;
  k.in('far', () => {
    k.floor(cityGround(k, night), -2600, Z1 - 2200, 2600, Z0 + 2200, -0.3);
    for (let q = 0; q < 80 * dens; q++) { const s = q % 2 ? 1 : -1; tower(k, s * r.range(280, 900), r.range(Z1 - 500, Z0 + 400), r.range(40, 90), 24, r.range(40, 130), FACADES[q % FACADES.length], { far: true, ry: r() * 3, neon: RESORTS[q % 16][4], shape: q % 5 ? 'step' : 'round' }); }
    for (let q = 0; q < 16; q++) tower(k, r.range(-350, 350), Z1 - r.range(80, 600), 80, 26, r.range(80, 180), FACADES[q % FACADES.length], { far: true, ry: r(), neon: RESORTS[q][4], strips: true });
    for (let q = 0; q < 10; q++) tower(k, r.range(-350, 350), Z0 + r.range(120, 500), 80, 26, r.range(60, 140), FACADES[(q + 3) % FACADES.length], { far: true, ry: r(), neon: RESORTS[q][4] });
    needle(k, 70, 0, Z1 - 450, 340, { far: true });
  });
  mountains(k, { r: 2000, h: 260, depth: 600, seed: 9, layer: 'farfollow' }); k.follow('farfollow');

  if (night && !k.lo) for (let q = 0; q < 4; q++) { const b = beam(k, [(q % 2 ? 1 : -1) * 110, 20, -300 - q * 380], 600, 4, RESORTS[q * 3 + 2][4], 0.12); if (b) k.tick((dt, t) => { b.rotation.z = Math.sin(t * 0.4 + q) * 0.4; b.rotation.x = Math.cos(t * 0.31 + q * 2) * 0.3; }); }

  // pedestrians on the pavements, kept around the camera
  for (const s of [-1, 1]) {
    const c = k.crowd(36, { kind: 'street', area: [Math.min(s * 15.5, s * 20), -220, Math.max(s * 15.5, s * 20), 220], y: 0.12, seed: s + 5, roam: true, far: true });
    if (c) k.tick(() => { const z = R.camera.position.z; if (Math.abs(z - c.root.position.z) > 160) c.root.position.z = Math.round(z / 100) * 100 - 60; });
  }
  return { env: night ? { fog: { density: 0.0007 }, ambient: 0.4, wet: 0.3, exposure: 0.3, mirror: false } : { sun: { az: 160, el: 52 }, fog: { density: 0.0008 }, mirror: false } };
});
