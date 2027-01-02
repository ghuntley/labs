// Fronts built by hand along the avenue, and the elevated railway that crosses it.
import { rng, clamp } from '../../core/util.js';
import * as A from './lib/arch.js';
import { KERB } from './lib/plan.js';
import { card, on, lit, mark, body, shopfront, roomBox } from './lib/street.js';
import { board, neonBoard, neon, fill, grad, radial, type, dot, grime, drips } from './lib/paint.js';
import { T } from './lib/tuning.js';
import * as K from './lib/works.js';
import { has, put } from './lib/kit.js';

const { PI, H, SEC } = A, Y = KERB;
const SIDE = 3.0; // the side door beside the Murdochs' stoop
export const STOOP = { sill: 0.9, land: 1.0, run: 1.5, w: 2.2 };
export const OPPOSITE = -0.6; // where the door across the road stands in its own front

// ---------------------------------------------------------------- pictures
const hall = (x, w, h) => {
  fill(x, grad(x, 0, 0, 0, h, '#5a4428', '#c8a068', '#4a3420'), 0, 0, w, h);
  fill(x, '#3a2818', w * 0.3, h * 0.25, w * 0.4, h * 0.6); fill(x, '#d8b880', w * 0.36, h * 0.3, w * 0.28, h * 0.5);
  for (let i = 0; i < 8; i++) fill(x, 'rgba(60,30,20,.7)', w * 0.36, h * (0.5 + i * 0.04), w * 0.28, 3);
  fill(x, '#5a1c18', w * 0.3, h * 0.8, w * 0.4, h * 0.2); dot(x, w / 2, h * 0.14, 9, '#fff4d8');
};
// A frosted pane crossed by glazing bars, as seen through the car windows.
const crossed = (x, w, h, r) => {
  fill(x, grad(x, 0, 0, 0, h, '#8a9060', '#d8d8a0', '#a0a070'), 0, 0, w, h); grime(x, w, h, r, 10, '60,60,30', 0.3);
  x.strokeStyle = '#1c1a14'; x.lineWidth = w * 0.05; x.strokeRect(0, 0, w, h);
  x.beginPath(); x.moveTo(0, 0); x.lineTo(w, h * 0.6); x.moveTo(w, 0); x.lineTo(0, h * 0.6); x.moveTo(0, h * 0.6); x.lineTo(w, h * 0.6); x.moveTo(w / 2, h * 0.6); x.lineTo(w / 2, h); x.stroke();
};
const factory = (x, w, h, r) => {
  fill(x, grad(x, 0, 0, 0, h, '#4a5030', '#a8a060', '#6a6030'), 0, 0, w, h);
  for (let i = 0; i < 3; i++) fill(x, radial(x, w * (0.2 + i * 0.3), h * 0.2, 0, w * 0.3, 'rgba(255,240,180,.7)', 'rgba(255,240,180,0)'), 0, 0, w, h);
  fill(x, 'rgba(30,30,20,.6)', w * 0.1, h * 0.6, w * 0.3, h * 0.4); fill(x, 'rgba(30,30,20,.5)', w * 0.6, h * 0.5, w * 0.08, h * 0.5);
  for (let i = 0; i < 24; i++) if (r() < 0.2) fill(x, 'rgba(20,20,15,.7)', (i % 6) * w / 6, Math.floor(i / 6) * h / 4, w / 6, h / 4);
  grime(x, w, h, r, 14, '30,25,10', 0.4);
};
const coinWall = (x, w, h, r) => {
  fill(x, '#d8ccb0', 0, 0, w, h);
  for (let j = 0; j < 6; j++) for (let i = 0; i < 12; i++) {
    const a = i * w / 12, b = j * h / 6, cw = w / 12, ch = h / 6;
    fill(x, '#8a8070', a + 2, b + 2, cw - 4, ch - 4); fill(x, r() < 0.8 ? '#f8e8c0' : '#a89878', a + 6, b + 6, cw - 12, ch - 12);
    dot(x, a + cw / 2, b + ch * 0.65, cw * 0.22, r.pick(['#a05a28', '#c8a040', '#7a3020', '#e0c890']));
  }
};
const blade = (s, c) => (x, w, h) => { fill(x, '#000', 0, 0, w, h); [...s].forEach((ch, i) => { const y = (i + 0.5) * h / s.length, z = Math.min(w * 0.6, h / s.length * 0.7); neon(x, ch, w / 2, y, z, c); type(x, ch, w / 2, y, z, { font: 'deco', color: c, alpha: 0.7 }); }); x.strokeStyle = c; x.lineWidth = 4; x.strokeRect(8, 8, w - 16, h - 16); };
const glowBoard = (s, c) => (x, w, h) => { fill(x, '#000', 0, 0, w, h); type(x, s, w / 2, h / 2, h * 0.6, { font: 'deco', color: c, max: w * 0.9, soft: 0.12, alpha: 0.6 }); type(x, s, w / 2, h / 2, h * 0.6, { font: 'deco', color: c, max: w * 0.9 }); };

export function pictures(q) {
  const p = { hall: [128, 192, hall], crossed: [128, 192, crossed] };
  if (q === 'home' || q === 'edge') p.factory = [256, 192, factory];
  if (q === 'home') p.panels = [128, 256, (x, w, h, r) => {
    fill(x, grad(x, 0, 0, 0, h, '#7a8458', '#a8ac78', '#6a7048'), 0, 0, w, h);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 2; i++) { fill(x, 'rgba(40,44,24,.55)', 14 + i * 54, 16 + j * 58, 46, 48); fill(x, 'rgba(190,190,140,.35)', 20 + i * 54, 22 + j * 58, 34, 36); }
    grime(x, w, h, r, 10, '40,40,20', 0.3);
  }];
  if (q === 'town' || q === 'edge') Object.assign(p, { eats: [512, 128, glowBoard('EATS', '#ff5a30')], open: [256, 96, neonBoard('OPEN', '#50e0c0')], diner: [128, 512, blade('DINER', '#ffb040')] });
  if (q === 'town' || q === 'corner') Object.assign(p, { bar: [512, 128, glowBoard('COCKTAILS', '#ff4060')], beer: [256, 96, neonBoard('BEER', '#ffc040')], barv: [128, 384, blade('BAR', '#ff4060')] });
  if (q === 'corner') Object.assign(p, { automat: [768, 128, glowBoard('AUTOMAT', '#ff3a28')], coins: [512, 256, coinWall] });
  return p;
}
export function boards(q) {
  const b = { num: [128, 64, (x, w, h) => { fill(x, '#1a1a1a', 0, 0, w, h); type(x, '114', w / 2, h / 2, 34, { font: 'fat', color: '#d8c088' }); }] };
  if (q === 'home' || q === 'edge') Object.assign(b, {
    ghost: [768, 192, (x, w, h, r) => { fill(x, '#5a564c', 0, 0, w, h); type(x, q === 'edge' ? 'IRON FOUNDRY' : 'COLD STORAGE', w / 2, h * 0.4, 80, { font: 'slab', color: '#b8b0a0', max: w * 0.9, alpha: 0.7 }); type(x, 'EST. 1911', w / 2, h * 0.8, 30, { font: 'cond', color: '#b8b0a0', alpha: 0.6, track: 0.3 }); grime(x, w, h, r, 40, '60,56,48', 0.6); drips(x, w, h, r, 30); }],
    keep: [192, 128, (x, w, h, r) => { fill(x, '#c8c0a8', 0, 0, w, h); fill(x, '#8a1818', 0, 0, w, 40); type(x, 'DANGER', w / 2, 20, 24, { font: 'sans', color: '#eee' }); type(x, 'KEEP OUT', w / 2, 80, 34, { font: 'cond', color: '#222' }); grime(x, w, h, r, 10); }],
  });
  if (q === 'town' || q === 'edge') b.lunch = [768, 110, board('ALL NIGHT LUNCH', { bg: '#5a1a14', color: '#f0e0b0', font: 'deco' })];
  if (q === 'town' || q === 'corner') b.tavern = [768, 110, board("MURPHY'S TAVERN", { bg: '#1a2a20', color: '#d8b868' })];
  if (q === 'corner') b.menu = [192, 256, (x, w, h, r) => { fill(x, '#1c1c1a', 0, 0, w, h); type(x, 'TODAY', w / 2, 30, 28, { font: 'slab', color: '#e8e0c8' }); ['PIE 10', 'COFFEE 5', 'BEANS 15', 'SOUP 10', 'HAM 20'].forEach((s, i) => type(x, s, w / 2, 76 + i * 34, 20, { color: '#d8d0b8' })); grime(x, w, h, r, 6); }];
  return b;
}

const sides = (m, f, d) => { const hw = f.w / 2; m.wall(hw, 0, hw, -d, -Y, f.top + 0.05); m.wall(-hw, -d, -hw, 0, -Y, f.top + 0.05); };
function wallLamp(S, m, x, y, z = 0.5, c = 0xffc070) {
  if (has(m, 'neck')) { const p = K.neck(m, x, y + 0.1, z, 0.28, { color: c, k: 1.8 }); S.halo(...p, 1.6, c, 0.25); return p; }
  m.use('iron').tube([[x, y + 0.2, 0], [x, y + 0.45, z * 0.5], [x, y + 0.3, z]], 0.025, { cuts: 6 });
  m.m('paint', 0x24302a).cyl(x, y + 0.12, z, 0.28, 0.16, { top: 0.06, n: 12 });
  m.glow(c, 3).ball(x, y + 0.1, z, 0.08);
  const p = m.world(x, y + 0.05, z); S.halo(...p, 1.6, c, 0.25); return p;
}

// ---------------------------------------------------------------- the Murdochs' door
export function home(S, f, P) {
  const m = S.m, hw = f.w / 2, top = f.top, { sill, land, run, w } = STOOP, dw = 1.4, dh = 2.5;
  const side = has(m, 'crosslight') && P.lit.has?.('frost'), holes = [[0, dw, sill, sill + dh + 0.6], [-4, 1.8, 1.7, 3.9], side ? [SIDE, 1.6, 0.05, 2.05] : [3.3, 2.0, 0.35, 2.55]];
  on(m, f, () => {
    body(m, f, 2.5, 'brick');
    m.use('brick'); A.pierced(m, -hw, hw, -Y, top + 0.05, holes, 0.35); sides(m, f, 2.5);
    m.use('granite').on(-(hw / 2 + 0.6), -Y, hw - 1.2, 1.3, 0.08).on(hw / 2 + 0.6, -Y, hw - 1.2, 0.35, 0.08);
    m.use('stone').mould(SEC.band(1.8), -hw, hw, top - 0.55, 0);
    A.quoins(m, -hw, 1.2, top - 0.6, -1); A.quoins(m, hw, 1.2, top - 0.6, 1);
    // the surround of the door
    m.use('stone');
    for (const s of [-1, 1]) { A.pilaster(m, s * (dw / 2 + 0.3), sill, 0.4, dh + 0.6, 0.16); A.corbel(m, s * (dw / 2 + 0.3), sill + dh + 0.2, 0.3, 0.5, 0.4, true); }
    m.on(0, sill + dh + 0.6, dw + 1.1, 0.3, 0.2); m.mould(SEC.ogee(1.6), -dw / 2 - 0.7, dw / 2 + 0.7, sill + dh + 0.9, 0.1);
    card(m, P.lit(side ? 'frost' : 'crossed'), 0, sill + dh + 0.3, -0.3, dw, 0.55, side ? 0.6 : 0.9);
    m.m('paint', 0x1e2a24).box(0, sill + dh, -0.3, dw, 0.08, 0.1);
    if (side) for (const x of [-0.35, 0, 0.35]) m.box(x, sill + dh, -0.28, 0.03, 0.6, 0.04, { bev: 0 });
    // the hall behind
    m.at(0, sill, -0.35, 0, () => { roomBox(m, 2.4, 3.2, 2, { floor: 'wood', wall: 'plaster', tint: 0x8a7a60 }); card(m, P.lit('hall'), 0, 1.5, -1.98, 2.3, 3, 0.7); });
    card(m, P.flat('num'), -1.95, sill + 1.6, 0.01, 0.4, 0.2);
    // steps and railings
    m.use('granite').box(0, -Y, land / 2, w, sill + Y, land, { skip: 'b' });
    A.steps(m, 0, sill, land, w, 5, run / 5, { floor: -0.02 });
    m.use('iron');
    for (const s of [-1, 1]) {
      const x = s * (w / 2 - 0.05);
      A.railing(m, [[x, sill, 0.05], [x, sill, land], [x, 0.18, land + run - 0.1]], 0.95, { knob: true });
      const r0 = side && s > 0 ? SIDE + 1.2 : w / 2 + 0.1, r1 = hw - 0.2;
      A.railing(m, [[s * r0, 0, 0.9], [s * r1, 0, 0.9]], 1.1, { spear: true });
      m.use('granite').box(s * (r0 + r1) / 2, -Y, 0.9, r1 - r0, 0.3, 0.25); m.use('iron');
      // basement windows
      if (s < 0) m.use('dark').on(s * 4, 0.3, 1.4, 0.6, 0.1, { bev: 0 }); m.use('iron');
    }
    A.window_(m, -4, 1.7, 1.8, 2.2, { depth: 0.3, tint: 0x2a2620, view: P.lit('drape'), k: 0.6, cols: 2, rows: 4, sash: true, trim: 'stone', head: 'hood' });
    // the cross-glazed side door seen past Emma from inside the car
    if (side) {
      A.window_(m, SIDE, 0.05, 1.6, 2.0, { depth: 0.3, tint: 0x3a2c24, view: P.lit('frost'), k: 0.24, piece: 'crosslight', size: [1.6, 2.0], trim: 'stone', head: 'hood', sill: false });
      m.use('granite').box(SIDE, -Y, 0.1, 2.0, 0.05 + Y, 0.8);
    } else A.window_(m, 3.3, 0.35, 2.0, 2.2, { depth: 0.3, tint: 0x2a2620, view: P.lit('crossed'), k: 0.28, cols: 1, rows: 1, trim: 'stone', head: 'hood' });
    for (const s of [-1, 1]) {
      if (put(m, 'bracket', s * 1.6, sill + 1.95, 0, 0, { iron: 'iron' }, { hero: true })) S.halo(...A.lantern(m, s * 1.6, sill + 1.97, 0.28, 0.6, { hero: true }), 1.2, 0xffc070, 0.25);
      else { m.use('iron').rod([s * 1.6, sill + 2.1, 0], [s * 1.6, sill + 2.1, 0.3], 0.02); S.halo(...A.lantern(m, s * 1.6, sill + 1.95, 0.3, 0.6), 1.2, 0xffc070, 0.25); }
    }
    m.use('iron'); A.downpipe(m, hw - 0.9, 0, top - 0.5);
  });
  const leaf = S.part(q => { q.at(dw / 2, 0, 0, 0, () => A.door(q, 0, 0, dw, dh, { depth: 0, mat: 'paint', tint: 0x2e4a3c, hero: true })); }, { at: f.p(-dw / 2, sill, -0.3), yaw: f.yaw });
  S.bind('fdoor', v => { leaf.rotation.y = f.yaw + v * 1.5; });
  lit(S, f, 0, sill + 3.6, 1.4, { target: f.p(0, 0, 2.2), angle: 0.9, penumbra: 0.7, color: 0xffd090, intensity: 34, range: 10, priority: 1, haze: 0.5, shadow: true });
  lit(S, f, side ? SIDE : 3.3, 1.6, 1.0, { color: 0xe0e0a0, intensity: 4, range: 6, min: 1 });
  lit(S, f, 0, sill + 2, -1.2, { color: 0xffc080, intensity: 6, range: 4, min: 1 });
  mark(S, f, 'leak', 2.6, 3.6, [1, 2]); mark(S, f, 'grime', -2.6, 2, 1.5);
}

// The house across the road from the Murdochs': a wide pair of pale panelled doors in a deep stone surround,
// placed where they show through the window behind the driver.
export function opposite(S, f, P) {
  const m = S.m, hw = f.w / 2, top = f.top, dx = OPPOSITE, dw = 3.0, holes = [[dx, dw, 0.2, 3.6], [dx + 4.6, 1.6, 1.3, 3.4], [dx - 5.4, 1.6, 1.3, 3.4]];
  on(m, f, () => {
    body(m, f, 1.0, 'conc');
    m.use('conc'); A.pierced(m, -hw, hw, -Y, top + 0.05, holes, 0.5); sides(m, f, 1.0);
    m.use('ashlar').grey(0.8); K.courses(m, -hw, hw, 0, 2, { ch: 0.45, skip: [[dx - dw / 2 - 0.5, dx + dw / 2 + 0.5]], seed: 4 });
    m.use('ashlar').mould(SEC.band(1.6), -hw, hw, top - 0.5, 0);
    if (has(m, 'gate')) {
      S.indoor('paleDoor', 'painted', 0x98a080, 0.2, { room: 0xd8e0b0, seam: false, grime: 0.8 });
      A.door(m, dx, 0.2, dw, 3.4, { depth: 0.42, double: true, mat: 'paleDoor', hero: true, dark: 1, deep: 3 });
    } else {
      for (const s of [-1, 1]) card(m, P.lit('panels'), dx + s * dw / 4, 1.9, -0.45, dw / 2, 3.4, 0.6);
      m.m('paint', 0x2a2a20).box(dx, 0.2, -0.42, 0.08, 3.4, 0.06, { bev: 0 });
    }
    m.use('ashlar'); for (const s of [-1, 1]) K.pier(m, dx + s * (dw / 2 + 0.3), 0.6, 3.7, 0.3, { foot: 0.6 });
    m.on(dx, 3.6, dw + 1.3, 0.4, 0.35); m.mould(SEC.ogee(1.4), dx - dw / 2 - 0.75, dx + dw / 2 + 0.75, 4.0, 0.2);
    m.use('granite').box(dx, -Y, 0.3, dw + 0.8, 0.2 + Y, 0.6);
    for (const [x, w, y0, y1] of holes.slice(1)) A.window_(m, x, y0, w, y1 - y0, { depth: 0.45, tint: 0x2a2620, view: P.lit(x < dx ? 'blind' : 'dark'), k: 0.35, cols: 2, rows: 4, trim: 'ashlar', head: 'key' });
  });
  if (has(m, 'gate')) lit(S, f, dx + 1.6, 3.4, 1.2, { target: f.p(dx - 0.4, 1.4, -0.4), angle: 0.9, penumbra: 0.6, color: 0xd0dca8, intensity: 26, range: 7, haze: 0, cast: false });
  else lit(S, f, dx, 3.5, 1.0, { target: f.p(dx, 1.2, -0.4), angle: 0.8, color: 0xd8d8a0, intensity: 8, range: 6, haze: 0, min: 1 });
}

// ---------------------------------------------------------------- a heavy wall of concrete and pipework
export function works(S, f, P, id) {
  const m = S.m, hw = f.w / 2, top = f.top, r = rng(id), n = Math.round(f.w / 6), bay = f.w / n;
  const holes = [];
  for (let i = 0; i < n; i++) { const x = -hw + (i + 0.5) * bay; holes.push(i === 1 ? [x, 3.6, 0, 4.2] : [x, bay - 2.4, 2.6, 5.2]); }
  on(m, f, () => {
    body(m, f, 0.6, 'conc');
    m.use('conc'); A.pierced(m, -hw, hw, -Y, top + 0.05, holes, 0.5); sides(m, f, 0.6);
    for (let i = 0; i <= n; i++) { const x = clamp(-hw + i * bay, -hw + 0.5, hw - 0.5); m.use('conc').on(x, -Y, 1.0, top + Y, 0.4, { bev: 0.05 }); m.on(x, -Y, 1.3, 1.2, 0.55, { bev: 0.05 }); }
    m.use('conc').on(0, top - 0.8, f.w, 0.8, 0.5, { bev: 0.05 });
    holes.forEach(([x, w, y0, y1], i) => {
      if (y0 > 0) {
        A.window_(m, x, y0, w, y1 - y0, { depth: 0.45, tint: 0x2a2c28, view: P.lit(i % 3 === 2 ? 'dark' : 'factory'), k: r.range(0.5, 0.9), cols: 6, rows: 4 });
        m.use('conc').on(x, y0 - 0.2, w + 0.3, 0.2, 0.15);
        m.use('iron'); if (S.hi) for (let j = 1; j < 10; j++) m.box(x - w / 2 + j * w / 10, y0, -0.1, 0.03, y1 - y0, 0.03, { bev: 0 });
        // a battered plinth
        m.use('conc').at(x, 0, 0, 0, () => m.at(w / 2 + 1.2, 0, 0, -H, () => m.ext([[0, -Y], [0.7, -Y], [0.7, 0.6], [0, 2.0]], w + 2.4, 0)));
      } else {
        m.use('corrugated').face(x, y1 / 2, -0.4, w, y1);
        m.use('iron').box(x, y1 - 0.5, -0.2, w + 0.2, 0.5, 0.4); for (const s of [-1, 1]) m.box(x + s * (w / 2 + 0.05), 0, -0.2, 0.12, y1, 0.4);
        card(m, P.flat('keep'), x + 0.8, 1.8, -0.38, 0.7, 0.46);
        wallLamp(S, m, x, y1 + 0.6, 0.8);
      }
    });
    // great pipes bending out of the wall
    const pipe = (x, y, R, dir) => {
      m.use('rust').tube([[x, y, -0.1], [x, y, 0.6], [x + dir * 0.3, y - 0.3, 0.95], [x + dir * 0.5, y - 1.0, 1.0], [x + dir * 0.5, -0.2, 1.0]], R, { cuts: S.lo ? 10 : 20, n: 14 });
      m.use('iron').cyl(x, y, 0.08, R * 1.4, 0.16, { axis: 'z', n: 14 });
      for (const yy of [0.5, y - 1.3]) if (!put(m, 'collar', x + dir * 0.5, yy, 1.0, 0, {}, { s: R * 0.9, uvk: R })) m.cyl(x + dir * 0.5, yy, 1.0, R * 1.25, 0.14, { n: 14 });
    };
    pipe(-hw + 0.9, 4.6, 0.32, 1); pipe(hw - 0.9, 3.8, 0.26, -1);
    m.use('rust').rod([-hw, 5.75, 0.65], [hw, 5.75, 0.65], 0.14, { n: 10 }).rod([-hw, 6.05, 0.6], [hw * 0.3, 6.05, 0.6], 0.08);
    m.use('iron'); for (let x = -hw + 1; x < hw; x += 3) m.box(x, 5.55, 0.4, 0.08, 0.08, 0.8, { bev: 0 });
    // a valve wheel
    m.m('paint', 0x7a1c14);
    if (has(m, 'valve')) K.valve(m, -hw + 1.4, 1.5, 1.55, 0.25); else { m.hoop(-hw + 1.4, 1.5, 1.5, 0.25, 0.03, { n: 16 }); m.rod([-hw + 1.4, 1.5, 1.2], [-hw + 1.4, 1.5, 1.5], 0.03); }
    card(m, P.flat('ghost'), 0, top + 1.6, 0.42, 9, 2.25); m.use('iron').cbox(0, top + 1.6, 0.3, 9.2, 2.45, 0.2, { bev: 0 });
  });
  const [dx] = holes[1];
  lit(S, f, dx, 4.7, 0.9, { target: f.p(dx, 0, 1.8), angle: 1.0, penumbra: 0.6, color: 0xffc070, intensity: 40, range: 12, haze: 0.7 });
  lit(S, f, holes[0][0], 3.8, 1.5, { color: 0xd8d090, intensity: 6, range: 7, min: 1 });
  for (let i = 0; i < 4; i++) mark(S, f, r.pick(['leak', 'soot', 'grime', 'crack']), r.range(-hw + 1, hw - 1), r.range(2.5, 6), r.range(1.5, 3), 0.02);
  S.emit('steam', ...f.p(hw - 1.4, 2.5, 1.2), { size: 0.8, rate: 0.4, min: 2 });
}

// The blind concrete flank of the works that the drive home opens beside: buttresses, a main on brackets
// and great elbows dropping out of the wall, each under a lamp of its own.
export function mains(S, f, P) {
  const m = S.m, hw = f.w / 2, top = f.top, n = Math.round(f.w / 8), bay = f.w / n, r = rng(77);
  const holes = []; for (let i = 0; i < n; i++) holes.push([-hw + (i + 0.5) * bay, 3.2, 4.6, 6.4]);
  S.palette({ main: ['painted', { color: 0x8a7c64, seam: false, wear: 1.6, grime: 1.2, rough: 0.45 }], flank: ['scan:poured', { color: 0x8a8676, grime: 1.3 }] });
  on(m, f, () => {
    body(m, f, 0.6, 'flank');
    m.shade = K.mottle({ amp: 0.2, foot: 0.75, top: top + 2, seed: 5 });
    m.use('flank'); K.wall(m, -hw, hw, -Y, top + 0.05, holes, 0.5); sides(m, f, 0.6);
    m.shade = null;
    m.use('flank').grey(0.85).on(0, top - 0.7, f.w, 0.7, 0.45, { bev: 0.05 }).on(0, -Y, f.w, 0.9, 0.12, { bev: 0.03 });
    for (let i = 0; i <= n; i++) {
      const x = clamp(-hw + i * bay, -hw + 0.6, hw - 0.6);
      m.use('flank').grey(0.95); K.buttress(m, x, 1.1, [[2.2, 0.9], [5.5, 0.5]]);
    }
    holes.forEach(([x, w, y0, y1], i) => {
      A.window_(m, x, y0, w, y1 - y0, { depth: 0.45, tint: 0x2a2c28, view: P.lit(i % 3 === 1 ? 'dark' : 'factory'), k: r.range(0.4, 0.7), cols: 6, rows: 4 });
      m.use('flank').on(x, y0 - 0.2, w + 0.3, 0.2, 0.15);
      // an elbow out of the wall in every other bay, a smaller riser between
      const big = i % 2 === 0, R = big ? 0.4 : 0.2, ex = x + (big ? -1.6 : 1.8), ey = big ? 3.3 : 2.6, out = big ? 1.0 : 0.6;
      m.use('main'); K.pipe(m, [[ex, ey, -0.2], [ex, ey, out], [ex, -0.2, out]], R, { bend: R * 2, every: 1.4, hero: big && i < 4 });
      m.use('iron').cyl(ex, ey, 0.08, R * 1.5, 0.16, { axis: 'z', n: 16 }).cyl(ex, -0.1, out, R * 1.45, 0.3, { n: 16 });
      if (!big) { m.m('paint', 0x7a1c14); K.valve(m, ex, 1.3, out + R + 0.22, 0.22); }
      if (i === 3) card(m, P.flat('keep'), x - 1, 1.7, 0.02, 0.8, 0.53);
      if (big || i < 5) {
        const q = wallLamp(S, m, x + (big ? 0.8 : -0.8), 3.9, 1.2, 0xe8d8a0);
        S.light(q[0], q[1] - 0.15, q[2], { target: m.world(x + (big ? -0.8 : 0.8), 0.5, 0.6), angle: 1.2, penumbra: 0.8, color: 0xe8d8a0, intensity: big ? 80 : 45, range: 14, haze: 0.8, priority: i < 5 ? 3 : 0, shadow: i === 2 && S.lv >= 3 });
      }
    });
    // the main running the length of the wall
    m.use('main').grey(0.8); K.pipe(m, [[-hw + 0.5, 7.3, -0.2], [-hw + 0.5, 7.3, 0.9], [hw - 0.5, 7.3, 0.9], [hw - 0.5, 7.3, -0.2]], 0.3, { bend: 0.6, every: 4 });
    m.use('rust'); K.pipe(m, [[-hw + 1.2, 1.0, 0.3], [hw - 1.2, 1.0, 0.3]], 0.1, { every: 4 });
  });
  // and a wash thrown back from across the road
  for (const u of [-hw + 12, -hw + 30]) lit(S, f, u, 6, 9, { target: f.p(u + 4, 2.5, 0), angle: 0.9, penumbra: 0.9, color: 0xd8c898, intensity: 110, range: 24, haze: 0, min: 1, priority: 2 });
  for (let i = 0; i < n * 2; i++) mark(S, f, r.pick(['leak', 'leak', 'soot', 'grime', 'crack']), r.range(-hw + 1, hw - 1), r.range(2, 6), r.range(1.5, 3), 0.02);
  S.emit('steam', ...f.p(-hw + 5.5 * bay + 1.8, 0.3, 0.9), { size: 0.6, rate: 0.3, min: 1 });
}

// ---------------------------------------------------------------- eating houses and bars
function shop(S, f, P, o) {
  const m = S.m, hw = f.w / 2, w = f.w - 1.2, d = 3.2, r = rng(f.z);
  S.indoor(o.wall, o.wallId || 'tileWhite', o.wallC, 0.3, { room: o.room || 0xffe0b0 });
  S.indoor('sFloor', 'checker', 0x6a645a, 0.2); S.indoor('sPaint', 'painted', 0xffffff, 0.3, { seam: false, rough: 0.4 }); S.indoor('sChrome', 'metal', 0xb0b0a8, 0.2, { seam: false, rough: 0.3 });
  on(m, f, () => {
    body(m, f, d + 0.3);
    m.use('brick'); A.pierced(m, -hw, hw, -Y, f.top + 0.05, [[0, w, 0, f.top - 0.2]], 0.3); sides(m, f, d + 0.3);
    const s = shopfront(m, { w, h: f.top - 0.15, tint: o.tint, sign: o.sign, aspect: 7, door: o.door ?? w / 2 - 1.4, sill: 0.7 });
    m.at(0, 0, -0.1, 0, () => roomBox(m, w, s.top + 0.1, d, { floor: 'sFloor', wall: o.wall, ceil: 'sPaint', ceilTint: 0x8a8070 }));
    o.fill(m, s, w, d, r);
    for (let x = -w / 2 + 1.5; x < w / 2 - 1; x += 2.6) { m.use('dark').rod([x, s.top, -1.6], [x, s.top - 0.6, -1.6], 0.01); m.glow(o.bulb || 0xffd8a0, 2.2).ball(x, s.top - 0.7, -1.6, 0.16, { rows: 4 }); }
    const [a, b] = s.spans[0];
    if (o.neon) card(m, o.neon, a + 1.6, 2.3, -0.08, 1.6, 0.4, 1.3);
    if (o.neon2) card(m, o.neon2, b - 1.0, 1.3, -0.08, 0.9, 0.34, 1.3);
    if (o.awning) A.awning(m, 0, s.top - 0.05, w - 0.8, 1.3, 0.6, o.awning[0], o.awning[1]);
    if (o.blade) {
      const x = -hw + 0.4, bh = o.bladeH || 3.6;
      m.use('iron'); for (const y of [f.top + 0.8, f.top + bh]) m.rod([x, y, 0], [x, y, 1.4], 0.04);
      m.at(x, f.top + 0.5 + bh / 2, 1.0, H, () => { m.m('paint', 0x181818).cbox(0, 0, 0, 1.0, bh + 0.1, 0.24); card(m, o.blade, 0, 0, 0.125, 0.9, bh, 1.4); m.at(0, 0, 0, PI, () => card(m, o.blade, 0, 0, 0.125, 0.9, bh, 1.4)); });
      S.halo(...m.world(x, f.top + 0.5 + bh / 2, 1.0), 3, o.glow, 0.2);
    }
  });
  lit(S, f, -1, 3.0, 0.8, { target: f.p(-1, 0, 3.5), angle: 1.0, penumbra: 0.7, color: o.glow || 0xffc880, intensity: 24, range: 10 });
  lit(S, f, 0, 2.8, -1.5, { color: o.bulb || 0xffd8a0, intensity: 6, range: 6, min: 2 });
  const [x, , z] = f.p(-1, 0, 2.2); S.spill(x, Y + 0.01, z, w, 4, o.glow || 0xffc880, 0.07, { yaw: f.yaw });
}
const counter = (m, w, d, r, c = 0x7a2018) => {
  const L = w - 4, x = -1;
  m.m('sPaint', c).box(x, 0, -d + 1.3, L, 1.0, 0.6); m.use('sChrome').box(x, 1.0, -d + 1.3, L + 0.1, 0.06, 0.75);
  for (let i = -L / 2 + 0.5; i < L / 2; i += 0.9) { m.use('sChrome').cyl(x + i, 0, -d + 2.05, 0.04, 0.7, { fixed: 6 }); m.m('sPaint', c).cyl(x + i, 0.7, -d + 2.05, 0.2, 0.1, { n: 12 }); }
  for (let i = 0; i < 8; i++) m.m('sPaint', r.pick([0xd8d0c0, 0xa02018, 0xc8a020])).cyl(x + r.range(-L / 2, L / 2), 1.06, -d + 1.3, 0.04, r.range(0.1, 0.25), { fixed: 6 });
};
export function diner(S, f, P) {
  shop(S, f, P, { wall: 'dWall', wallC: 0xa8b0a0, tint: 0x6a1c16, sign: P.flat('lunch'), neon: P.lit('eats'), neon2: P.lit('open'), blade: P.lit('diner'), glow: 0xffa060, awning: [0x7a1c16, 0xc8bca0],
    fill: (m, s, w, d, r) => { counter(m, w, d, r); card(m, P.lit('v2'), -1, 2.0, -d - 0.08, w - 4, 1.4, 0.6); for (const x of [-w / 2 + 1.5, -w / 2 + 4]) { m.m('sPaint', 0x7a2018).box(x - 0.7, 0, -0.8, 0.5, 1.1, 1.1).box(x + 0.7, 0, -0.8, 0.5, 1.1, 1.1); m.m('sPaint', 0xc8c0b0).box(x, 0.72, -0.8, 0.7, 0.05, 1.0); } } });
}
export function bar(S, f, P) {
  shop(S, f, P, { wall: 'bWall', wallId: 'paneling', wallC: 0x5a3a28, tint: 0x1a2a20, sign: P.flat('tavern'), neon: P.lit('bar'), neon2: P.lit('beer'), blade: P.lit('barv'), bladeH: 2.7, glow: 0xff7048, bulb: 0xffb070, room: 0xffb080,
    fill: (m, s, w, d, r) => { counter(m, w, d, r, 0x3a2014); card(m, P.lit('v0'), -1, 2.0, -d - 0.08, w - 4, 1.5, 0.7); } });
}
export function automat(S, f, P) {
  shop(S, f, P, { wall: 'aWall', wallId: 'marble', wallC: 0xb0a890, tint: 0x2a2620, door: 0, glow: 0xffd8a0, bulb: 0xfff0d0, room: 0xfff0d8,
    fill: (m, s, w, d) => {
      for (const x of [-4, 4]) card(m, P.lit('coins'), x, 1.6, -d - 0.08, 6.5, 2.4, 0.8);
      for (const x of [-5.5, -3, 3, 5.5]) { m.use('sChrome').cyl(x, 0, -1.2, 0.05, 0.75, { fixed: 6 }); m.m('sPaint', 0xd8d0c0).cyl(x, 0.75, -1.2, 0.45, 0.05, { n: 16 }); for (const q of [-1, 1]) m.m('sPaint', 0x4a3020).box(x + q * 0.65, 0, -1.2, 0.4, 0.45, 0.4).box(x + q * 0.83, 0.45, -1.2, 0.05, 0.45, 0.4); }
      // the name in red over the cornice
      m.m('paint', 0x141414).box(0, f.top + 0.1, 0.3, 9, 1.6, 0.3); card(m, P.lit('automat'), 0, f.top + 0.9, 0.46, 8.6, 1.43, 1.5);
      card(m, P.flat('menu'), 1.6, 1.5, 0.3, 0.6, 0.8);
      // windows round the corner
      m.at(-f.w / 2, 0, -8, -H, () => { for (const x of [-4, 0, 4]) { m.m('paint', 0x2a2620).on(x, 0.7, 3.2, 2.8, 0.08); card(m, P.lit('v3'), x, 2.1, 0.09, 3.0, 2.6, 0.7); } });
    } });
  S.halo(...f.p(0, f.top + 0.9, 1), 5, 0xff3a28, 0.18);
  lit(S, f, 0, f.top + 0.8, 2.5, { color: 0xff4a30, intensity: 30, range: 14, cast: false, min: 1 });
}

// ---------------------------------------------------------------- the elevated railway
export function railway(S, z, { reach, half, y }) {
  const m = S.m, hw = 3.6, L = reach * 2 + 20, G = () => m.use('girder');
  G();
  // deck girders
  for (const s of [-1, 1]) {
    m.box(0, y - 1.3, z + s * hw, L, 1.5, 0.12, { bev: 0 }).box(0, y - 1.36, z + s * hw, L, 0.08, 0.5, { bev: 0 }).box(0, y + 0.2, z + s * hw, L, 0.08, 0.5, { bev: 0 });
    for (let x = -reach; x <= reach; x += S.lo ? 4 : 2) m.box(x, y - 1.3, z + s * hw, 0.1, 1.5, 0.4, { bev: 0 });
  }
  for (const q of [-1.8, 0, 1.8]) m.box(0, y - 0.8, z + q, L, 0.8, 0.2, { bev: 0 });
  for (let x = -reach; x <= reach; x += 4) m.box(x, y - 1.1, z, 0.25, 0.5, hw * 2, { bev: 0 });
  // sleepers and rails
  m.m('matte', 0x2a221a);
  const st = S.lo ? 1.6 : 0.8;
  for (let x = -reach; x <= reach; x += st) if (Math.abs(x) < 60 || S.hi) m.box(x, y, z, 0.25, 0.18, hw * 2 - 0.4, { bev: 0, skip: 'lr' });
  m.use('steel'); for (const q of [-2.5, -1.1, 1.1, 2.5]) m.box(0, y + 0.18, z + q, L, 0.14, 0.08, { bev: 0 });
  // bents
  for (let i = 0; i < 8; i++) for (const s of [-1, 1]) bent(s * (i * 13 + half + 1.2));
  function bent(x) {
    G(); m.box(x, y - 2.0, z, 0.5, 0.7, hw * 2 + 0.6, { bev: 0 });
    for (const s of [-1, 1]) {
      const cz = z + s * (hw - 0.4);
      m.box(x, 0, cz, 0.5, y - 2, 0.5, { bev: 0.03 }).box(x, 0, cz, 0.9, 0.8, 0.9);
      for (const d of [-1, 1]) m.tube([[x, y - 4.2, cz], [x + d * 0.6, y - 2.6, cz], [x + d * 2.4, y - 1.4, cz]], 0.12, { cuts: 6, fixed: 4 });
      m.beam([x, y - 3.6, cz], [x, y - 2, cz - s * 1.6], 0.2, 0.2, { bev: 0 });
    }
  }
  // lamps hung beneath
  for (const x of [-4, 4, -20, 20]) { if (has(m, 'shade')) { K.hung(m, x, y - 1.7, z, y - 1.1, 0.32, { color: 0xffc070, k: 1.8 }); S.halo(x, y - 1.7, z, 2, 0xffc070, 0.25); continue; } m.glow(0xffc070, 2.5).ball(x, y - 1.6, z, 0.15, { rows: 4 }); G().rod([x, y - 1.1, z], [x, y - 1.5, z], 0.02); S.halo(x, y - 1.6, z, 2, 0xffc070, 0.25); }
  S.light(0, y - 2.2, z, { target: [0, 0, z + 0.1], angle: 1.1, color: 0xffc070, intensity: 70, range: 16 });
  S.light(0, y - 3, z - 9, { target: [0, y - 1, z], angle: 0.6, color: 0xffc890, intensity: 40, range: 18, min: 1, haze: 0 });
  // a row of small lamps along each girder
  for (const s of [-1, 1]) for (let x = -24; x <= 24; x += 4) { m.glow(0xffc070, 2).cbox(x, y - 1.45, z + s * (hw + 0.1), 0.2, 0.12, 0.2); if (x % 8 === 0) S.halo(x, y - 1.5, z + s * (hw + 0.3), 1.3, 0xffc070, 0.25); }
  G(); for (const s of [-1, 1]) { m.box(0, y + 1.2, z + s * hw, L, 0.08, 0.08, { bev: 0 }); for (let x = -60; x <= 60; x += 3) m.box(x, y + 0.2, z + s * hw, 0.08, 1.0, 0.08, { bev: 0 }); }
  // light falling through the sleepers
  if (S.hi) S.light(0, y + 14, z - 6, { target: [0, 0, z], through: [0, y, z], size: [14, 7], gobo: 'blinds', slats: 12, color: 0xc8d0b0, intensity: 500, range: 30, cast: false });

  // the train
  const cars = S.tier(2, 3, 4), pitch = 16.8, len = cars * pitch;
  const train = S.part(q => {
    const r = rng(3);
    for (let i = 0; i < cars; i++) {
      const x = -i * pitch;
      q.m('paint', 0x2e3a30).box(x, 0.9, 0, 16, 2.8, 2.9, { bev: 0.08 });
      q.m('paint', 0x1e2420).box(x, 3.7, 0, 15.6, 0.35, 2.5, { bev: 0.1 }).box(x, 4.0, 0, 12, 0.3, 1.4);
      q.m('gilt', 0x8a7040).box(x, 1.9, 0, 16.02, 0.06, 2.92, { bev: 0 });
      q.use('dark').box(x, 0.4, 0, 15, 0.5, 2.2, { bev: 0 }); for (const b of [-5.5, 5.5]) q.box(x + b, 0.3, 0, 2.6, 0.6, 2.0, { bev: 0 });
      for (const s of [0, PI]) q.at(x, 0, 0, s, () => { for (let j = 0; j < 11; j++) { if (j === 2 || j === 8) { q.m('paint', 0x24302a).on(-6.5 + j * 1.3, 1.1, 1.1, 2.3, 0.03, { z: 1.45, bev: 0 }); continue; } q.glow(0xffd090, r.range(0.9, 1.5)).face(-6.5 + j * 1.3, 2.7, 1.46, 0.9, 1.0); } });
    }
    q.glow(0xfff0d0, 4).ball(8.05, 1.6, 0, 0.2, { rows: 4 });
  }, { at: [0, y + 0.3, z + 1.8], shadow: false });
  if (!S.bare) S.glows(Array.from({ length: cars }, (_, i) => [-i * pitch, 2.7, 0, 7, 0xffc070, 0.12]), { parent: train, fog: 0.008 });
  S.light(0, 2.5, -3, { color: 0xffc070, intensity: 40, range: 18, parent: train, min: 1 });
  // it sets out as the car draws near, so that the two meet
  const lap = reach * 2 + len + 60, c = S.thing('car'), mid = reach + 20; let u = mid - 10, told = false, was = c.pos[2];
  S.on(dt => {
    const gap = z - c.pos[2], before = z - was; was = c.pos[2];
    if (before > 110 && gap <= 110 && (c.speed || 0) > 2 && Math.abs(u - mid) > 70) u = mid - T.trainMps * (gap / Math.max(6, c.speed)) * 0.8;
    if (!S.g.frozen) u = (u + dt * T.trainMps) % lap;
    train.position.x = u - reach - 20; train.visible = Math.abs(c.pos[2] - z) < 220;
    const close = Math.abs(train.position.x) < 30 && Math.abs(c.pos[2] - z) < 70;
    if (close && !told) S.sfx('trainPass', [0, y, z], 0.5);
    if (close) told = true; else if (Math.abs(train.position.x) > 60) told = false;
  });
}

// ---------------------------------------------------------------- what else belongs to each quarter
export function extras(S, P, A_) {
  const m = S.m, r = rng(P.seed + 21), F = 11;
  if (P.id === 'edge') {
    // pipe bridges over the road
    for (const z of [60, 215, 320]) {
      if (z > P.len || !P.spans.some(([a, b]) => z > a + 15 && z < b - 15)) continue;
      const y = 10.5;
      m.use('girder'); for (const s of [-1, 1]) { m.box(0, y, z + s, F * 2 + 2, 0.3, 0.3, { bev: 0 }).box(0, y + 2, z + s, F * 2 + 2, 0.3, 0.3, { bev: 0 }); for (let x = -F; x < F; x += 2.2) m.beam([x, y + 0.1, z + s], [x + 2.2, y + 2.1, z + s], 0.12, 0.12, { bev: 0 }); }
      m.use('rust'); for (const [q, R] of [[-0.5, 0.4], [0.5, 0.3]]) m.rod([-F - 1, y + 0.7, z + q], [F + 1, y + 0.7, z + q], R, { n: 12 });
      m.rod([-F - 1, y + 1.5, z], [F + 1, y + 1.5, z], 0.25);
      m.glow(0xff3020, 3).ball(0, y - 0.2, z, 0.15, { rows: 4 }); S.halo(0, y - 0.2, z, 2.5, 0xff3020, 0.3);
    }
    for (const b of S.g.city.list) if (b.style === 'chimney') { S.halo(b.x, b.h, b.z, 10, 0xff7030, 0.15); }
    // painted names on the warehouse walls
    let n = 0;
    for (const b of S.g.city.list) if (/^[ew]\d/.test(b.id) && b.w > 14 && b.h > 14 && b.z > -20 && b.z < P.len && r() < 0.3 && n++ < 5) {
      const s = Math.sign(b.x); m.at(s * (F - 0.5), 0, b.z, -s * H, () => { m.use('iron').cbox(0, 6.4, -0.3, 8.2, 2.2, 0.6, { bev: 0 }); card(m, A_.flat('ghost'), 0, 6.4, 0.01, 8, 2); });
    }
  }
  if (P.id === 'home') {
    // a covered bridge between two warehouses
    const z = 196, y = 11;
    m.use('brickDark').box(0, y, z, F * 2 + 1, 3.6, 3.4);
    m.use('girder'); for (const s of [-1, 1]) { m.box(0, y - 0.5, z + s * 1.6, F * 2, 0.5, 0.3); m.tube([[-F, y - 4, z + s * 1.6], [-5, y - 1.2, z + s * 1.6], [0, y - 0.6, z + s * 1.6], [5, y - 1.2, z + s * 1.6], [F, y - 4, z + s * 1.6]], 0.18, { cuts: 16, fixed: 4 }); }
    for (const s of [0, PI]) m.at(0, y, z, s, () => { for (let i = -3; i <= 3; i++) {
      if (A_.lit.has?.('wire')) { card(m, A_.lit(i % 3 ? 'wire' : 'dark'), i * 2.8, 1.9, 1.72, 1.6, 1.8, 0.6); m.use('girder').on(i * 2.8, 1.0, 0.06, 1.8, 0.06, { z: 1.7, bev: 0 }).on(i * 2.8, 1.87, 1.6, 0.06, 0.06, { z: 1.7, bev: 0 }); }
      else card(m, A_.lit(i % 3 ? 'crossed' : 'dark'), i * 2.8, 1.9, 1.72, 1.6, 1.8, 0.6);
    } });
    if (has(m, 'shade')) K.hung(m, 0, y - 0.45, z, y, 0.36, { color: 0xffc070, k: 1.8 }); else m.glow(0xffc070, 2.5).ball(0, y - 0.3, z, 0.18, { rows: 4 }); S.halo(0, y - 0.3, z, 2.2, 0xffc070, 0.25);
    S.light(0, y - 1.5, z, { target: [0, 0, z + 0.1], angle: 0.8, color: 0xffc070, intensity: 120, range: 18 });
  }
  if (P.id === 'town') {
    // strings of bulbs across the street
    for (const z of [95, 185, 270]) {
      if (z > P.len) continue;
      m.use('dark').cable([-F, 12, z], [F, 12, z + 3], 0.02, 1.6);
      for (let i = 1; i < 16; i++) { const t = i / 16, x = -F + 2 * F * t, y = 12 - 1.6 * 4 * t * (1 - t) - 0.1; m.glow(0xffc880, 2.5).cbox(x, y, z + 3 * t, 0.14, 0.18, 0.14); if (i % 3 === 0) S.halo(x, y, z + 3 * t, 1.2, 0xffc880, 0.25); }
    }
  }
}
