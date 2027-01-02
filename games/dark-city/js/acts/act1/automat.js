// The Automat: a long cream hall under three runs of strip light, ending in a curved wall of little lit windows.
import { define, N, S, E, W, dim, wob, flashK, motion } from './set.js';
import { room, PR, C, plate, cup, tumbler, bottle, backdrop, spandrel, chamfer, rect, rrect, circle, reveal, railing, vent, framed } from './arch.js';
import { ART, text, fill, vgrad, hgrad, blob, age, lines, paper } from './art.js';
import { Builder } from './geo.js';
import { glowMesh } from './pieces.js';
import { T } from './tune.js';
import { damp, rng } from '../../core/util.js';

const CREAM = ['painted', { color: 0x9c8f6c, seam: false, grime: 0.2, wear: 0.2 }];
const CREAM2 = ['painted', { color: 0x7c7054, seam: false, grime: 0.2, wear: 0.2 }];
const WALL = ['plaster', { color: 0x857a5c, grime: 1 }];
const STEEL = ['chrome', { color: 0xa8aca8, rough: 0.28 }];
const TUBE = 0xe4f0d0, CELL = 0xffe2a8;

// The curved bank. Its middle bay holds the wallet.
const R0 = 4.2, CZ = -1.0, BAYS = 9, SPAN = 0.62, ROWS = [1.02, 1.42, 1.82, 2.22], CW = 0.36, CH = 0.24, HERO = [5, 1];
const bayAt = i => { const a = (i - (BAYS - 1) / 2) / (BAYS - 1) * 2 * SPAN; return { a, x: Math.sin(a) * R0, z: CZ - Math.cos(a) * R0, yaw: -a }; };
const hero = bayAt(HERO[0]);
const HX = hero.x - Math.cos(hero.yaw) * 0.05, HZ = hero.z + Math.sin(hero.yaw) * 0.05;
// F(d, side, y): a point d metres in front of the wallet's window and `side` to its right.
const F = (d, side, y) => [HX + Math.sin(hero.yaw) * d + Math.cos(hero.yaw) * side, y, HZ + Math.cos(hero.yaw) * d - Math.sin(hero.yaw) * side];
export const AUTO = { slot: [HX, ROWS[HERO[1]], HZ], yaw: hero.yaw, front: [F(0.75, 0, 0)[0], F(0.75, 0, 0)[2]], F };

const look = { amb: [0.07, 0.08, 0.055], gnd: [0.045, 0.045, 0.03], lampCast: 0.5, lampCol: [0.95, 1, 0.78], meter: 0.02, exp: 1.25, sat: 0.9, con: 1.16,
  shadow: [0.9, 1.06, 0.98], mid: [0.98, 1.07, 0.86], high: [1.0, 1.04, 0.92], haze: 0.6, fog: 0.008, fogCol: [0.03, 0.032, 0.022], vig: 1.0, bloom: 0.18, olive: 0.8, fill: [0.04, 0.04, 0.03], envI: 0.15 };

export default define({ look: 'interior', lookOpts: look, env: { probe: [0, 1.6, 0], map: 'subway' }, surface: 'stepTile', mats: ['painted', 'chrome', 'terrazzo', 'plaster'] }, (s, k) => {
  const X = 3.1, Z0 = -6.2, Z1 = 8, H = 3.3, RISE = 0.7;
  // ---------------------------------------------------------------- pictures
  s.pic('press', 256, 40, (g, w, h, r) => { fill(g, w, h, '#d8d2bc'); text(g, 'COIN FIRST', 66, h / 2, 22, { font: 'sans', weight: 'bold', color: '#1a1a1a', max: 112 }); g.fillStyle = '#b02a20'; g.fillRect(10, h - 8, 112, 4); text(g, 'then turn knob', 190, h / 2 + 1, 19, { max: 116, font: 'sans', weight: 'bold', color: '#1a1a1a' }); });
  ['PIE 10¢', 'SANDWICH 15¢', 'BEANS 10¢', 'SALAD 10¢', 'CAKE 10¢', 'FRUIT 5¢'].forEach((t, i) => s.pic('price' + i, 256, 40, ART.label(t, { bg: '#d8d2bc', font: 'sans', weight: 'bold', k: 0.6 })));
  s.pic('name', 1024, 128, (g, w, h) => { [...'AUTOMAT'].forEach((c, i) => text(g, c, w * (i + 0.5) / 7, h / 2 + 6, 112, { font: 'deco', color: '#e8c070', stroke: '#2a1a08', lw: 10 })); }, 'cut');
  s.pic('menu', 384, 256, (g, w, h, r) => { fill(g, w, h, '#1c2420'); text(g, 'TODAY', w / 2, 30, 34, { font: 'deco', color: '#d8c890' }); ['Baked beans', 'Macaroni', 'Ham sandwich', 'Rice pudding', 'Apple pie', 'Coffee'].forEach((t, i) => { text(g, t, 30, 72 + i * 30, 22, { font: 'hand', align: 'left', color: '#d8d8c8' }); text(g, ['10', '15', '15', '10', '10', '5'][i], w - 40, 72 + i * 30, 22, { font: 'hand', color: '#d8d8c8' }); }); age(g, w, h, r, 0.6); });
  s.pic('closed', 128, 64, ART.label('OPEN LATE', { bg: '#d8d0b8', font: 'sans', weight: 'bold' }));
  s.pic('nickels', 256, 64, ART.label('NICKELS ONLY', { bg: '#7a1e18', fg: '#e8dcc0', font: 'geo' }));
  s.pic('trays', 256, 48, ART.label('RETURN TRAYS', { bg: '#2a3a34', fg: '#e0d8c0', font: 'geo' }));
  s.pic('street', 1024, 512, ART.city({ top: '#05080a', mid: '#0e1616', low: '#2a2a20', density: 0.2, signK: 0.03, signs: [['DRUGS', '#50c890', 0.42, 0.6], ['ROOMS', '#ff7040', 0.6, 0.58]] }), 'lit');
  s.pic('kitchen', 256, 256, (g, w, h, r) => { vgrad(g, 0, 0, w, h, '#6a6448', '#3a3628'); g.fillStyle = 'rgba(20,18,14,.7)'; for (let i = 0; i < 4; i++) g.fillRect(0, 50 + i * 50, w, 6); for (let i = 0; i < 20; i++) g.fillRect(r() * w, 30 + Math.floor(r() * 4) * 50, 14, 20); blob(g, w / 2, 20, 120, 'rgba(255,230,170,.6)'); }, 'lit');
  [['PIE', 'FRESH EVERY HOUR', '#7a2a1c', '#d8c8a0', 1], ['COFFEE', 'FIVE CENTS', '#2e4a3a', '#d8ccb0', 0], ['MILK', 'COLD AND PURE', '#2a4060', '#dcd4c0', 3], ['SUPPER', 'ALL NIGHT LONG', '#8a5a1c', '#e0d0a8', 2]].forEach((a, i) => s.pic('ad' + i, 256, 256, ART.poster(...a)));
  s.sheetOpts = { lit: { k: 1.6 }, cut: { kind: 'gilt', metal: 0.3, rough: 0.4, lit: 0.25 } };

  // ---------------------------------------------------------------- shell
  const front = [{ at: 0, w: 1.1, h: 2.4, bare: true }, { at: -1.85, w: 1.7, h: 1.7, y: 0.75, bare: true }, { at: 1.85, w: 1.7, h: 1.7, y: 0.75, bare: true }];
  const hall = room(s, -X, Z0, X, Z1, { h: H, wall: WALL, floor: ['terrazzo', { color: 0x5a5648, rough: 0.3 }], ceil: null, trim: CREAM2, crown: false, skirtH: 0.14,
    dado: { h: 1.0, mat: ['tileWhite', { color: 0x4e5a4c, scale: 1.2 }], railMat: STEEL, prof: PR.bead(0.04, 0.02) }, gaps: { s: front }, n: { dado: null, skirt: false } });
  s.lid(-X, Z0, X, Z1, H + RISE);
  k.grow(-X, 0, Z0, X, H + RISE, Z1);
  const vault = x => H + RISE * (1 - (x / X) ** 2);
  s.g(b => {
    b.use('plaster', { color: 0x7a7258, grime: 1 });
    b.grid(16, 1, (u, v) => { const x = (u * 2 - 1) * X; return [x, vault(x), Z0 + v * (Z1 - Z0), 0.8 + 0.2 * Math.sin(u * Math.PI)]; });
    const top = Array.from({ length: 17 }, (_, i) => { const x = X - i / 16 * 2 * X; return [x, vault(x)]; });
    b.use(WALL); b.extrude([[-X, H - 0.01], [X, H - 0.01], ...top], 0.01, 0, 0, Z0); b.extrude([[-X, H - 0.01], [X, H - 0.01], ...top], 0.01, 0, 0, Z1 - 0.01);
    // ribs across the vault
    b.use(CREAM2); for (let z = Z0 + 3; z < Z1; z += 2.8) b.tube(top.map(p => [p[0] * 0.995, p[1] - 0.03, z]), 0.05, { n: 16, seg: 6 });
    for (const q of [-1, 1]) b.at(q * X, 0, 0, -q * Math.PI / 2, () => b.mould(PR.step(0.16, 0.1), q > 0 ? Z0 : -Z1, q > 0 ? Z1 : -Z0, H));
    // a darker border let into the floor
    b.use('terrazzo', { color: 0x2e3a34, rough: 0.35 }); for (const q of [-1, 1]) b.flat(q * 1.25, 0.003, 2.2, 0.12, 10.5);
  });

  // three runs of strip light; the middle one answers to strain
  const run = (b, x, lit) => {
    for (let z = -3.6; z < 7.4; z += 1.25) {
      const y = vault(x) - 0.12;
      if (!lit) { b.use(CREAM2); b.box(x, y, z + 0.6, 0.2, 0.08, 1.22, { bev: 0 }); }
      else for (const q of [-0.045, 0.045]) b.box(x + q, y - 0.035, z + 0.6, 0.035, 0.035, 1.16, { bev: 0 });
    }
  };
  s.g(b => { for (const x of [-1.5, 0, 1.5]) run(b, x, false); b.glow(TUBE, 3.2); run(b, -1.5, true); run(b, 1.5, true); });
  const LZ = [-3, 0.5, 4, 6.8];
  LZ.forEach((z, i) => s.lamp('tube' + i, 0, 3.3, z, { color: TUBE, intensity: [9, 6, 5, 6][i], range: 7.5, flicker: i === 2 ? 0.4 : 0 }));
  k.thing('strain', { at: [0, 3.5, 0], size: 0.1 }, t => t.draw(c => {
    const m = glowMesh(c, b => run(b, 0, true), TUBE, 3.2);
    return { update(dt, time) {
      const v = Math.max(c.thing.v, c.game.tuner?.charge && c.game.task?.b.at === 'slot' ? c.game.tuner.charge : 0), f = flashK(c);
      LZ.forEach((z, i) => dim(s.live['tube' + i], 1 - v * f * T.strainDip * (0.5 + 0.5 * wob(time * 5, i)) * (1 - i * 0.2)));
      m.set(1 - v * f * 0.7 * (0.5 + 0.5 * wob(time * 6, 9)));
    } };
  }));

  // ---------------------------------------------------------------- the bank of compartments
  const r = rng(8), bw = 2 * R0 * Math.sin(SPAN / (BAYS - 1)) + 0.004;
  s.g(b => {
    for (let i = 0; i < BAYS; i++) {
      const B = bayAt(i);
      b.at(B.x, 0, B.z, B.yaw, () => {
        const holes = ROWS.map(y => rect(CW, CH, -0.05, y));
        b.use(CREAM);
        b.extrude(rect(bw, 1.72, 0, 1.64), 0.03, 0, 0, -0.03, { holes, noback: true });
        b.box(0, 0, -0.2, bw, 0.78, 0.4, { skip: 'db' }); b.box(0, 2.5, -0.2, bw, H + RISE - 2.5, 0.4, { skip: 'tb' });
        b.use(STEEL); b.mould(PR.cap(0.05, 0.16), -bw / 2 - 0.01, bw / 2 + 0.01, 0.74, 0, { caps: false }); b.box(0, 0.79, 0.02, bw + 0.01, 0.02, 0.3, { bev: 0 });
        b.mould([[0, 0], [0.03, 0.01], [0.03, 0.05], [0, 0.06]], -bw / 2, bw / 2, 2.5, 0, { caps: false }); b.mould([[0, 0], [0.02, 0.01], [0.02, 0.03], [0, 0.04]], -bw / 2, bw / 2, 2.62, 0, { caps: false });
        b.use(CREAM2); b.box(0, 0, 0.005, bw, 0.12, 0.012, { bev: 0 });
        ROWS.forEach((y, j) => {
          const isHero = i === HERO[0] && j === HERO[1];
          cell(b, -0.05, y, isHero);
          b.card(isHero || (i + j) % 3 ? 'press' : 'price' + ((i * 7 + j) % 6), -0.05, y - CH / 2 - 0.055, 0.003, 0.3, 0.047);
          if (!isHero) { const f = Math.floor(r() * 9); if (f < 8 && (b.level || j % 2)) food(b, -0.05 + (r() - 0.5) * 0.06, y - CH / 2, -0.17, f); }
        });
        b.use(['painted', { color: 0x3a2a20, seam: false, grime: 0.2, wear: 0.2 }]); b.face(0, 2.95, 0.004, bw + 0.005, 0.56);
        b.use(STEEL); b.mould([[0, 0], [0.02, 0.01], [0.02, 0.03], [0, 0.04]], -bw / 2, bw / 2, 3.23, 0, { caps: false });
        if (i > 0 && i < BAYS - 1) { const uv = b.pic('name', 'cut'), q = (i - 1) / 7; b.face(0, 2.95, 0.01, bw * 0.95, 0.42, { uv: [uv[0] + (uv[2] - uv[0]) * q, uv[1], uv[0] + (uv[2] - uv[0]) * (q + 1 / 7), uv[3]] }); }
      });
    }
    // returns to the side walls
    for (const q of [-1, 1]) {
      const B = bayAt(q < 0 ? 0 : BAYS - 1), ex = B.x + q * Math.cos(B.a) * bw / 2, ez = B.z + Math.sin(Math.abs(B.a)) * bw / 2;
      b.use(CREAM); b.span(ex, 0, ez - 0.3, q * X, H + RISE, ez + 0.02, { skip: 'tb' });
    }
  });
  for (let i = 0; i < BAYS; i++) { const B = bayAt(i); s.solid(B.x - Math.sin(B.yaw) * 0.3, 0, B.z - Math.cos(B.yaw) * 0.3, bw + 0.05, 3, 0.6, { yaw: B.yaw }); }
  for (const q of [-1, 1]) s.solid(q * 2.9, 0, -4.6, 0.6, 3, 0.6);
  for (const i of [1, 4, 7]) { const B = bayAt(i); s.light(B.x + Math.sin(B.yaw) * 0.7, 1.7, B.z + Math.cos(B.yaw) * 0.7, 3, CELL, 4, { haze: 0.3 }); }

  // the compartment that matters: its little door lifts on a top hinge
  const [hx, sy, hz] = AUTO.slot, ox = -0.05;
  k.thing('slot', { at: [hx, sy, hz], yaw: hero.yaw, size: 0.3 }, t => t.draw(s.piece(b => { b.at(0, -CH / 2 - 0.01, 0, 0, () => hatch(b, true)); }, { at: [0, CH / 2 + 0.01, 0.012], then: (g, c) => {
    let v = 0;
    return { set: x => { v = x; }, update(dt, time) { const st = c.game.task?.b.at === 'slot' ? c.game.tuner.charge || 0 : 0, j = st * T.strainJitterM * motion(c); g.rotation.x = -v * 1.75 - Math.abs(Math.sin(time * T.strainHz)) * st * 0.05; g.position.x = Math.sin(time * 61) * j; } };
  } })));
  k.thing('wallet', { at: [hx - Math.sin(hero.yaw) * 0.16, sy - CH / 2 + 0.005, hz - Math.cos(hero.yaw) * 0.16], yaw: hero.yaw + 0.5, lift: 0.05, size: 0.25 }, t => t.draw(async c => { const m = await c.props.held('wallet', { frame: 'rest' }); if (m) { m.scale.setScalar(1.25); c.root.add(m); } }));
  // a neighbour that is emptied and filled again from behind
  const nb = bayAt(2), nx = nb.x + Math.cos(nb.yaw) * ox, nz = nb.z - Math.sin(nb.yaw) * ox;
  k.thing('refill', { at: [nx, ROWS[1] - CH / 2, nz], yaw: nb.yaw, size: 0.2 }, t => t.draw(s.piece(b => food(b, 0, 0, 0, 6), { at: [0, 0, -0.17], then: g => ({ set: v => { g.position.z = -0.17 - v * 0.5; g.visible = v < 0.6; } }) })));

  // ---------------------------------------------------------------- booths
  const booths = [[-1, -1.6], [-1, 0.6], [-1, 2.8], [-1, 5.0], [1, -1.6], [1, 0.6], [1, 2.8], [1, 5.0]];
  const order = [0, 5, 2, 7, 1, 3, 4, 6];
  order.forEach((bi, i) => {
    const [q, z] = booths[bi], x = q * (X - 0.72);
    s.solid(x, 0, z, 1.4, 0.78, 0.62, { cam: false });
    for (const d of [-1, 1]) s.solid(x, 0, z + d * 0.98, 1.4, 1.1, 0.12, { cam: false });
    k.mark(`t${i}_0`, x + q * 0.25, z - 0.62, S); k.mark(`t${i}_1`, x - q * 0.05, z + 0.62, N); k.mark(`t${i}_2`, x - q * 0.4, z - 0.62, S);
    s.g(b => b.at(x, 0, z, 0, () => booth(b, q, i)));
  });

  // ---------------------------------------------------------------- walls
  for (const side of ['w', 'e']) {
    const w = hall[side];
    w.on(null, b => {
      // frosted clerestory over the booths
      for (let z = -2.2; z < 6.4; z += 1.1) {
        const x = w.l(z + 0.55);
        b.use(CREAM2); b.frame(PR.plain(0.05, 0.03), x, 2.45, 0, 0.95, 0.95);
        if (side === 'w') { b.with(['glassFrosted', { color: 0x6a7060, emit: 0x80907a, emitK: 0.1 }], () => b.face(x, 2.45, 0.012, 0.95, 0.95)); for (const o of [-0.16, 0.16]) b.box(x + o, 1.975, 0.02, 0.025, 0.95, 0.02, { bev: 0 }); b.box(x, 2.44, 0.02, 0.95, 0.025, 0.02, { bev: 0 }); }
        else if (Math.round((z + 2.2) / 1.1) % 2) { b.with(CREAM, () => { b.face(x, 2.45, 0.012, 0.95, 0.95); b.box(x, 2.1, 0.02, 0.7, 0.7, 0.02, { bev: 0.015 }); }); b.with('brass', () => { for (let i = 0; i < 3; i++) b.ring(x, 2.45, 0.035, 0.08 + i * 0.08, 0.008, { seg: 24, m: 4 }); }); }
        else b.card('ad' + (Math.round((z + 2.2) / 1.1) / 2 % 4), x, 2.45, 0.012, 0.95, 0.95);
      }
      b.use(CREAM2); b.mould(PR.rail(0.05, 0.04), -w.len / 2, w.len / 2, 1.9);
    });
  }
  s.prop('clockWall', X - 0.01, 6.9, W, { y: 2.3, variant: 'station', s: 1.3, state: { t: 12.4 } });
  hall.w.on(6.9, b => { framed(b, 'menu', 0, 1.75, 0.9, 0.6, { mat: CREAM2 }); vent(b, 0, 2.7, 0.5, 0.25, STEEL); });
  // cashier's niche and coffee urns beside the bank
  s.g(b => {
    b.at(-X + 0.3, 0, -3.35, E, () => {
      b.use(CREAM); b.box(0, 0, 0, 1.0, 0.95, 0.55); b.use(STEEL); b.box(0, 0.95, 0, 1.04, 0.03, 0.6);
      for (const q of [-0.24, 0.24]) { b.lathe(q, 0.98, 0, [[0.1, 0], [0.06, 0.08], [0.15, 0.14], [0.16, 0.5], [0.12, 0.58], [0.03, 0.64], [0.02, 0.7], [0, 0.7]], { seg: b.seg(18, 8) }); b.rod([q, 1.18, 0.15], [q, 1.18, 0.24], 0.012); b.with('rubber', () => b.box(q, 1.2, 0.22, 0.015, 0.06, 0.015)); }
      for (let i = 0; i < 2; i++) cup(b, -0.08 + i * 0.16, 0.98, 0.22, 0xd8d0b8);
    });
    b.at(X - 0.3, 0, -3.35, W, () => {
      b.use(CREAM); b.box(0, 0, 0, 1.0, 1.0, 0.55); b.use(STEEL); b.box(0, 1.0, 0, 1.04, 0.03, 0.6);
      for (let i = 0; i < (b.level ? 7 : 2); i++) { C.paint(b, 0x5a4a3a); b.box(-0.2, 1.03 + i * 0.022, 0, 0.42, 0.018, 0.32, { yaw: i * 0.05 + 0.01 }); }
      for (let i = 0; i < 5; i++) plate(b, 0.28, 1.03 + i * 0.02, 0.05);
      b.card('trays', 0, 1.6, -0.29, 0.6, 0.11);
    });
  });
  s.solid(-X + 0.3, 0, -3.35, 0.6, 1, 1.0); s.solid(X - 0.3, 0, -3.35, 0.6, 1, 1.0);
  s.emit('steam', -X + 0.3, 1.7, -3.1, 0.15, { rate: 0.25 });

  // ---------------------------------------------------------------- the street front
  hall.s.on(null, b => {
    for (const g of hall.s.holes) {
      const door = g.y === 0, cy = g.y + g.h / 2, c = door ? 0.22 : 0.3;
      const shape = door ? [[g.x - g.w / 2, 0.001], [g.x + g.w / 2, 0.001], [g.x + g.w / 2, g.h - c], [g.x + g.w / 2 - c, g.h - 0.001], [g.x - g.w / 2 + c, g.h - 0.001], [g.x - g.w / 2, g.h - c]] : chamfer(g.w - 0.002, g.h - 0.002, c, g.x, cy);
      b.use(WALL); spandrel(b, g.x, cy, g.w, g.h, shape, 0.2);
      b.use(CREAM); b.extrude(door ? [[g.x - g.w / 2 - 0.08, 0], [g.x + g.w / 2 + 0.08, 0], [g.x + g.w / 2 + 0.08, g.h - c + 0.03], [g.x + g.w / 2 - c + 0.03, g.h + 0.08], [g.x - g.w / 2 + c - 0.03, g.h + 0.08], [g.x - g.w / 2 - 0.08, g.h - c + 0.03]] : chamfer(g.w + 0.16, g.h + 0.16, c + 0.03, g.x, cy), 0.04, 0, 0, 0, { holes: [door ? shape.map(p => [p[0], Math.max(p[1], 0.002)]) : shape] });
      if (!door) { b.with('glass', () => b.face(g.x, cy, -0.12, g.w, g.h)); b.use(STEEL); b.box(g.x, g.y - 0.1, 0.05, g.w, 0.03, 0.12); }
    }
    // pavement, railing and the street beyond
    b.use(['paving', { wet: 0.8 }]); b.flat(0, -0.01, -1.6, 16, 3);
    b.use(['asphalt', { wet: 1 }]); b.flat(0, -0.6, -8, 30, 10);
    railing(b, [-6, 0, -2.6], [-0.8, 0, -2.6], 1, { pitch: 0.16 }); railing(b, [0.8, 0, -2.6], [6, 0, -2.6], 1, { pitch: 0.16 });
    b.use('iron'); b.cyl(3.5, -0.6, -3.4, 0.07, 4.6, { seg: 8 }); b.glow(0xffd090, 4); b.ball(3.5, 4.1, -3.4, 0.2);
    const uv = b.pic('street', 'lit'); b.face(0, 4, -13, 34, 17, { uv });
    b.glow(0xff3020, 1.5); b.box(0, 3.3, -0.6, 5, 0.05, 0.05, { bev: 0 });
  });
  k.thing('entry', { at: [0.55, 0, Z1 + 0.1], yaw: N, size: 0.8, lift: 1.2 }, t => t.draw(s.piece(b => {
    b.at(0.55, 0, 0, 0, () => {
      const o = [[-0.54, 0], [0.54, 0], [0.54, 2.17], [0.33, 2.39], [-0.33, 2.39], [-0.54, 2.17]], hole = chamfer(0.7, 1.2, 0.18, 0, 1.55);
      b.use(CREAM); b.extrude(o, 0.05, 0, 0, -0.025, { holes: [hole] });
      b.use('glass'); b.face(0, 1.55, 0, 0.7, 1.2);
      b.use(STEEL); b.box(0, 1.0, 0.06, 0.8, 0.04, 0.04); b.box(0, 0.02, 0.03, 1.0, 0.25, 0.01);
      b.card('closed', 0, 1.75, 0.01, 0.3, 0.15);
    });
  }, { then: g => ({ set: v => { g.rotation.y = -v * 1.5; } }) })));
  hall.s.beam(1.85, 1.6, [1.7, 1.7], 'window', 90, 0x6a88b0, { drop: 0.35, slant: 0.3, shadow: false });
  s.light(0, 2.6, 7.4, 3, 0xff4030, 5, { cast: false, flicker: 'neon' });

  // wear
  for (const [x, z] of [[0.3, 6.5], [-0.4, 2.4]]) s.decal('scuff', x, 0.005, z, 1.4);
  hall.e.decal('stain', 6.9, 1.5, 1.0, { d: 0.01 }); hall.w.decal('leak', -3.3, 2.6, 1.2);
  s.bit('newspaper', 0.9, 0, 7.3, 0.5); s.bit('scraps', -1.2, 0, 1.7); s.bit('wastebin', 2.7, 0, 7.4);
  s.scatter('bar', -1.5, -3, 1.5, 7, { count: 5, items: [['scraps', 3, 0.2], ['butts', 2, 0.15]] });

  // ---------------------------------------------------------------- marks and shots
  const [fx, fz] = AUTO.front, c2 = bayAt(2);
  s.marks([['start', 0, 7, N], ['slotF', fx, fz, hero.yaw + Math.PI], ['exit', 0, 7.3, S], ['copA', 0.8, 2.2, N - 0.2], ['copB', -0.7, 2.7, N + 0.4], ['stop', 0.1, 0.9, S], ['mayIn', -0.1, 4.0, N],
    ['cust', c2.x + Math.sin(c2.yaw) * 0.7, c2.z + Math.cos(c2.yaw) * 0.7, c2.yaw + Math.PI]]);
  const F = AUTO.F;
  k.shot('slot', F(0.85, 0.4, sy + 0.12), [hx, sy - 0.02, hz], { fov: 38, ap: 0.5, to: F(0.65, 0.3, sy + 0.08), dur: 4 });
  k.shot('wide', [0.6, 2.3, 7.6], [0, 1.5, -4], { fov: 52, to: [0.4, 2.0, 6.2], dur: 8 });
  s.inherit();
});

// One lit compartment behind the panel.
function cell(b, x, y, hero) {
  const d = 0.34, y0 = y - CH / 2;
  b.keep(() => {
    b.glow(CELL, hero ? 0.9 : 0.7);
    b.face(x, y, -d, CW, CH, { k: 1.25, kb: 0.8 });
    b.at(x - CW / 2, y0, -d / 2, Math.PI / 2, () => b.face(0, CH / 2, 0, d, CH, { k: 0.8, kb: 0.55 }));
    b.at(x + CW / 2, y0, -d / 2, -Math.PI / 2, () => b.face(0, CH / 2, 0, d, CH, { k: 0.8, kb: 0.55 }));
    b.flat(x, y0, -d / 2, CW, d, { k: 0.7 }); b.flat(x, y0 + CH, -d / 2, CW, d, { down: true, k: 1.1 });
    if (b.level) { b.glow(0xfff0d0, 4); b.ball(x - CW / 2 + 0.07, y0 + CH - 0.05, -d + 0.03, 0.025, { seg: 8 }); }
    // coin plate
    const px = x + CW / 2 + 0.085;
    b.use(STEEL); b.box(px, y - 0.08, 0.006, 0.075, 0.16, 0.012, { bev: b.level > 1 ? 0.004 : 0, skip: 'b' });
    if (b.level) { b.turn(px, y - 0.03, 0.012, [[0.016, 0], [0.016, 0.02], [0.01, 0.028], [0, 0.028]], { seg: 8 }); b.use('rubber'); b.face(px, y + 0.04, 0.0125, 0.008, 0.04); }
    if (!hero) b.at(x, y, 0.012, 0, () => hatch(b, false));

  });
}
function hatch(b, fine) {
  const f = 0.025, w = CW + 0.03, h = CH + 0.03, o = { bev: fine || b.level > 2 ? 0.006 : 0 };
  b.use(STEEL);
  b.box(0, h / 2 - f / 2, 0, w, f, 0.02, { ...o, c: true }); b.box(0, -h / 2 + f / 2, 0, w, f, 0.02, { ...o, c: true });
  for (const q of [-1, 1]) b.box(q * (w / 2 - f / 2), 0, 0, f, h - f * 2, 0.02, { ...o, c: true });
  if (b.level > 1 || fine) b.with('glass', () => b.face(0, 0, 0, w - f * 2, h - f * 2), fine ? { opacity: 0.06 } : undefined);
}
// Something to eat, on the floor of a compartment.
function food(b, x, y, z, kind) {
  const lo = b.level < 2, seg = lo ? 6 : 12;
  b.keep(() => {
    const dish = () => { C.gloss(b, 0xd8d4c4); b.cyl(x, y, z, 0.08, 0.012, { r2: 0.11, seg }); };
    const y1 = y + 0.012;
    switch (kind) {
      case 0: dish(); C.matte(b, 0xc89a50); b.prism([[0, -0.07], [0.06, 0.06], [-0.06, 0.06]].map(p => [p[0] + x, p[1] + z]), 0.045, y1); C.gloss(b, 0x7a1a14); b.prism([[0, -0.05], [0.045, 0.045], [-0.045, 0.045]].map(p => [p[0] + x, p[1] + z]), 0.004, y1 + 0.045); break; // pie
      case 1: dish(); for (let i = 0; i < 2; i++) { const P = [[-0.06, -0.05], [0.06, -0.05], [-0.06, 0.06]].map(p => [x + p[0] + i * 0.03, z + p[1] + i * 0.02]); C.matte(b, 0xd8c8a0); b.prism(P, 0.015, y1 + i * 0.04); C.matte(b, 0x6a8a3a); b.prism(P, 0.01, y1 + 0.015 + i * 0.04); C.matte(b, 0xd8c8a0); b.prism(P, 0.015, y1 + 0.025 + i * 0.04); } break;
      case 2: dish(); C.gloss(b, 0x8a3a18); b.ball(x, y1, z, 0.075, { sy: 0.45, lo: 0, seg }); break; // beans
      case 3: dish(); C.gloss(b, 0xa01810); b.ball(x, y1 + 0.04, z, 0.042, { sy: 0.92, seg }); break; // apple
      case 4: C.wax(b, 0xe8e4d8); b.cyl(x - 0.05, y, z, 0.028, 0.13, { r2: 0.036, seg }); C.wax(b, 0xe8e4d8); if (!lo) b.cyl(x + 0.05, y, z + 0.02, 0.028, 0.13, { r2: 0.036, seg }); break; // milk
      case 5: dish(); C.matte(b, 0x4a2a18); b.box(x, y1, z, 0.1, 0.07, 0.07, { yaw: 0.4 }); C.matte(b, 0xe0d0c0); b.box(x, y1 + 0.07, z, 0.104, 0.012, 0.074, { yaw: 0.4, bev: 0 }); b.box(x, y1 + 0.03, z, 0.102, 0.008, 0.072, { yaw: 0.4, bev: 0 }); break; // cake
      case 6: dish(); C.gloss(b, 0x3a9a40); b.lathe(x, y1, z, [[0.06, 0], [0.055, 0.03], [0.04, 0.06], [0.015, 0.07], [0, 0.07]], { seg: lo ? 6 : 10 }); break; // jelly
      default: dish(); C.matte(b, 0xd8b030); b.tube([[x - 0.08, y1 + 0.03, z], [x - 0.03, y1 + 0.015, z + 0.03], [x + 0.03, y1 + 0.015, z + 0.03], [x + 0.08, y1 + 0.035, z]], 0.016, { n: 6, seg: 6 }); // banana
    }
  });
}
// A booth for four, its back to the wall on side q.
function booth(b, q, i) {
  const L = 1.4, r = rng(20 + i);
  b.use(['marble', { color: 0x8a8478, seam: false }]); b.box(0, 0.74, 0, L, 0.035, 0.66, { bev: 0.01 });
  b.use(STEEL); b.box(0, 0.725, 0, L + 0.01, 0.018, 0.67, { bev: 0 }); b.cyl(-q * 0.4, 0, 0, 0.03, 0.73, { seg: 8 }); b.cyl(-q * 0.4, 0, 0, 0.16, 0.02, { r2: 0.05, seg: 12 });
  for (const d of [-1, 1]) {
    b.use(CREAM);
    b.box(0, 0, d * 0.98, L, 1.25, 0.07);
    b.box(0, 0.36, d * 0.74, L, 0.06, 0.44); b.box(-q * (L / 2 - 0.03), 0, d * 0.76, 0.05, 0.62, 0.46); b.box(0, 0, d * 0.9, L, 0.36, 0.05, { k: 0.6 });
    b.use(['leather', { color: 0x4a3a2a, grime: 1 }]); b.box(0, 0.42, d * 0.73, L - 0.06, 0.06, 0.42, { bev: 0.02 }); b.box(0, 0.55, d * 0.925, L - 0.08, 0.5, 0.05, { bev: 0.02 });
    if (b.level) { b.use(CREAM2); b.at(0, 0, d * 1.016, d > 0 ? 0 : Math.PI, () => { for (const o of [-0.33, 0.33]) b.frame(PR.plain(0.04, 0.012), o, 0.68, 0, 0.5, 0.8); }); }
    b.use(CREAM2); b.box(0, 1.25, d * 0.98, L, 0.03, 0.1);
  }
  // what the last customers left
  const y = 0.775, wx = q * 0.55;
  b.keep(() => {
    C.metal(b, 0xa0a0a0); b.box(wx, y, 0, 0.06, 0.1, 0.13); C.gloss(b, 0xe0e0d8); b.cyl(wx, y, 0.14, 0.03, 0.1, { seg: 8 }); C.metal(b, 0xa0a0a0); b.cyl(wx, y + 0.1, 0.14, 0.03, 0.03, { r2: 0.01, seg: 8 });
    C.gloss(b, 0x8a1a10); b.lathe(wx, y, -0.14, [[0.028, 0], [0.028, 0.12], [0.014, 0.17], [0, 0.18]], { seg: 8 });
  });
  const n = i < 4 ? 3 : Math.floor(r() * 3);
  for (let j = 0; j < n; j++) {
    const px = -q * 0.4 + q * r() * 0.7, pz = (j % 2 ? 1 : -1) * 0.17;
    if (r() < 0.5) cup(b, px, y, pz); else { plate(b, px, y, pz); if (r() < 0.6) b.keep(() => { C.matte(b, r.pick([0x8a5a2a, 0xc8a060, 0x6a7a3a])); b.ball(px + 0.02, y + 0.01, pz, 0.04, { sy: 0.5, lo: 0, seg: 8 }); }); }
  }
}
