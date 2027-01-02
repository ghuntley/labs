// The hotel lobby: a long green hall lined with scalloped lamps, and the clerk behind his arched grille.
import { define, N, S, E, W } from './set.js';
import { room, PR, C, door, framed, panels, stack, cup, radiator, vent, archway, arc, rect, spandrel, reveal, hat, coat } from './arch.js';
import { ART, text, fill, age, paper } from './art.js';
import { clockFace, liftCar, liftFront, liftGate, deskLamp, payphone, halos } from './pieces.js';
import { rng } from '../../core/util.js';

const WOOD = ['woodDark', { color: 0x33221a }];
const GILT = ['brass', { color: 0x8a6c38 }];
const WALL = ['plaster', { color: 0x3e5a5c, grime: 1.2 }];
const DADO = ['plaster', { color: 0x4a5a40, grime: 1.4 }];
const LAMP = 0xffd6a0;
const X = 2.7, Z0 = -11, Z1 = 9, H = 4.6, TOP = 0.92, UP = 0.75;

// Places shared with the staging. The desk is on the west wall at z = DZ, facing east.
const DZ = -0.5, BZ = -4.6, LZ = 4.2;
export const LOBBY = { X, dz: DZ, top: TOP, desk: [-X + 0.75, DZ], clerk: [-X - 0.55, DZ], ledger: [-X + 0.02, TOP + 0.03, DZ + 0.05], clock: [-X + 0.12, 3.45, DZ], booth: [X - 0.55, BZ], fallen: [X - 1.95, BZ + 0.1], lift: [X, LZ], up: UP };

const look = { amb: [0.05, 0.075, 0.08], gnd: [0.03, 0.04, 0.04], envI: 0.2, lampCast: 0.3, lampCol: [1, 0.86, 0.66], meter: 0.012, exp: 1.45, sat: 0.9, con: 1.15, olive: 0.4,
  shadow: [0.82, 1.05, 1.14], mid: [0.94, 1.06, 1.0], high: [1.02, 1.02, 0.96], haze: 1.0, vol: 1.1, fog: 0.014, fogCol: [0.012, 0.02, 0.022], rim: [0.07, 0.1, 0.11], fill: [0.065, 0.07, 0.072], vig: 0.95, bloom: 0.2 };

export default define({ look: 'interior', lookOpts: look, env: { probe: [0, 1.7, 0], map: 'dim' }, mats: ['plaster', 'woodDark', 'brass', 'terrazzo'] }, (s, k) => {
  // ---------------------------------------------------------------- pictures
  s.pic('dial', 384, 384, ART.clock({ hands: false, bg: '#d8d0b8' }), 'glow');
  s.pic('recep', 768, 128, (g, w, h, r) => { fill(g, w, h, '#1e3a30'); g.strokeStyle = '#b89a58'; g.lineWidth = 5; g.strokeRect(8, 8, w - 16, h - 16); [...'RECEPTION'].forEach((c, i) => text(g, c, w * (0.1 + i * 0.1), h / 2 + 4, 84, { font: 'serif', color: '#c8aa68' })); age(g, w, h, r, 1); });
  s.pic('ledger', 1024, 680, ledger);
  s.pic('phone', 384, 80, ART.label('TELEPHONE', { bg: '#2a1a10', fg: '#e8c888', font: 'serif', age: 0 }), 'glow');
  s.pic('rates', 256, 340, (g, w, h, r) => { paper(g, w, h, r, '#cfc4a8'); text(g, 'RATES', w / 2, 40, 40, { font: 'serif' }); [['Single', '$2.50'], ['Double', '$3.50'], ['With bath', '$4.00'], ['By the week', '$14']].forEach(([a, b], i) => { text(g, a, 26, 100 + i * 40, 22, { font: 'serif', align: 'left' }); text(g, b, w - 26, 100 + i * 40, 22, { font: 'serif', align: 'right' }); }); text(g, 'CASH IN ADVANCE', w / 2, 290, 26, { font: 'cond', color: '#7a1a14' }); });
  s.pic('cal', 192, 256, ART.calendar());
  s.pic('memo', 160, 200, ART.typed('NOTICE')); s.pic('memo2', 160, 200, ART.note()); s.pic('memo3', 160, 200, ART.typed('VACANCIES', { stamp: 'NONE' }));
  s.pic('msg', 160, 120, ART.note('Automat called\nre: wallet\nMr. Murdoch', { bg: '#d8c890' }));
  ['TRAVEL', 'CINEMA', 'WEEKLY', 'MOTORS', 'HOMES', 'NEWS'].forEach((t, i) => s.pic('mag' + i, 128, 170, ART.poster(t, 'TEN CENTS', ['#7a2a20', '#2a4a6a', '#3a5a3a', '#8a6a20', '#5a2a4a', '#2a5a5a'][i], '#cfc6ae', i % 4)));
  s.pic('street', 1024, 512, ART.city({ density: 0.2, signK: 0.04, signs: [['BAR', '#ff6040', 0.4, 0.62], ['CAFE', '#60c8a0', 0.62, 0.6]] }), 'lit');
  s.pic('hotel', 512, 128, (g, w, h) => { g.translate(w, 0); g.scale(-1, 1); text(g, 'HOTEL', w / 2, h / 2 + 4, 110, { font: 'deco', color: '#c8a860' }); }, 'cut');
  s.pic('stairs', 256, 64, ART.label('STAIRS', { bg: '#1e1a14', fg: '#c8a860', font: 'serif' }));
  s.pic('glass', 128, 256, ART.frost('#8a9a90'), 'glow');
  s.sheetOpts = { lit: { k: 1.4 }, glow: { lit: 0.7 } };

  // ---------------------------------------------------------------- shell
  const R = room(s, -X, Z0, X, Z1, { h: H, wall: WALL, floor: ['terrazzo', { color: 0x4a4c48, rough: 0.22 }], ceil: ['plaster', { color: 0x5a6460, grime: 1.4 }], trim: WOOD,
    dado: { h: 1.35, mat: DADO, rh: 0.08, rd: 0.04 }, skirtH: 0.24, skirtD: 0.03, crownH: 0.3, crownD: 0.26,
    gaps: { w: [{ at: DZ, w: 3.6, h: 2.9, bare: true }], e: [{ at: LZ, w: 1.6, h: 2.4, reveal: WOOD }], s: [{ at: 0, w: 2.0, h: 3.2, bare: true }] } });
  const glowPts = [];
  const piers = [-8.2, -6.0, -2.9, 1.9, 6.4];
  s.g(b => {
    // border in the floor
    b.use('marble', { color: 0x1e2624, rough: 0.2, seam: false });
    for (const q of [-1, 1]) { b.flat(q * (X - 0.45), 0.003, 0.6, 0.5, 16.8); b.flat(q * (X - 0.85), 0.003, 0.6, 0.06, 16.8); }
    for (let z = -6; z < 8; z += 2.6) b.flat(0, 0.003, z, 0.5, 0.5, { yaw: Math.PI / 4 });
    // piers with a lamp on each, and beams across
    for (const z of piers) {
      for (const q of [-1, 1]) {
        b.at(q * X, 0, z, -q * Math.PI / 2, () => {
          b.use(DADO); b.box(0, 0, 0.14, 0.6, 1.35, 0.28, { skip: 'btd' }); b.use(WALL); b.box(0, 1.35, 0.14, 0.6, H - 1.35, 0.28, { skip: 'btd' });
          b.use(WOOD); b.at(0, 0, 0.28, 0, () => { b.mould(PR.rail(0.08, 0.04), -0.3, 0.3, 1.32, 0, { m0: -1, m1: -1 }); b.mould(PR.skirt(0.24, 0.03), -0.3, 0.3, 0, 0, { m0: -1, m1: -1 }); });
          for (const e of [-1, 1]) b.at(e * 0.3, 0, 0.14, e * Math.PI / 2, () => { b.mould(PR.rail(0.08, 0.04), -0.14, 0.14, 1.32); b.mould(PR.skirt(0.24, 0.03), -0.14, 0.14, 0); });
          b.at(0, 0, 0.28, 0, () => scallop(b, 2.55));
        });
      }
      b.use(['plaster', { color: 0x56605c }]); b.box(0, H - 0.35, z, X * 2, 0.35, 0.5, { skip: 'tlr' });
    }
    b.use(['plaster', { color: 0x56605c }]); for (const q of [-1, 1]) b.box(q * 1.3, H - 0.12, -1, 0.14, 0.12, 20, { skip: 't' });
  });
  piers.forEach((z, i) => {
    for (const q of [-1, 1]) { s.solid(q * (X - 0.14), 0, z, 0.28, H, 0.6, { cam: false }); glowPts.push([q * (X - 0.6), 2.62, z, 0.7, LAMP, 0.7]); s.light(q * (X - 0.75), 2.5, z, i % 2 ? 3.2 : 4.2, LAMP, 6.5, { haze: 0.8 }); }
  });

  // ---------------------------------------------------------------- the landing at the far end
  const SZ = -7.4, RUN = 1.5;
  k.stairs(0, 0, SZ, X * 2, RUN, UP, N, null); s.solid(0, 0, (SZ - RUN + Z0) / 2, X * 2, UP, SZ - RUN - Z0, { cam: false });
  s.g(b => {
    b.use('marble', { color: 0x3a3c38, rough: 0.3, seam: false });
    for (let i = 0; i < 5; i++) b.box(0, 0, SZ - (i + 0.5) * RUN / 5, X * 2, (i + 0.7) * UP / 5, RUN / 5 + 0.02, { skip: 'd' });
    b.span(-X, 0, Z0, X, UP, SZ - RUN, { skip: 'd' });
    b.use('carpet', { color: 0x4a1e1c });
    for (let i = 0; i < 5; i++) { const y = (i + 0.7) * UP / 5, z = SZ - (i + 0.5) * RUN / 5; b.box(0, 0, z + 0.004, 1.6, y + 0.006, RUN / 5 + 0.03, { bev: 0, skip: 'd' }); b.with(GILT, () => b.rod([-0.85, y + 0.015, z - 0.13], [0.85, y + 0.015, z - 0.13], 0.01, { seg: 5 })); }
    b.flat(0, UP + 0.005, (SZ - RUN + Z0) / 2, 1.6, SZ - RUN - Z0);
    b.at(0, UP, Z0, 0, () => {
      door(b, { mat: WOOD, transom: 0.45, glow: 0xffc880, k: 0.5, w: 1.1, h: 2.3 });
      b.card('stairs', 0, 1.75, 0.062, 0.36, 0.09);
      for (const q of [-1, 1]) {
        // tall lit niches
        b.use(WOOD); b.extrude(archway(0.9, 2.3, 0.45, 12, q * 1.75, 0.9), 0.06, 0, 0, 0, { holes: [archway(0.7, 2.1, 0.35, 12, q * 1.75, 1.0)] });
        const uv = b.pic('glass'); b.extrude(archway(0.7, 2.1, 0.35, 12, q * 1.75, 1.0), 0.005, 0, 0, 0.01, { uv, k: 0.6 });
        b.use(WOOD); b.box(q * 1.75, 1.0, 0.03, 0.03, 2.1, 0.03, { bev: 0 }); for (let j = 1; j < 5; j++) b.box(q * 1.75, 1.0 + j * 0.4, 0.03, 0.7, 0.03, 0.03, { bev: 0 });
      }
    });
  });
  s.prop('armchair', -1.75, -10.2, 0.3, { y: UP, variant: 'poor', color: 0x3a2420, solid: false }); s.prop('armchair', 1.75, -10.2, -0.3, { y: UP, variant: 'poor', color: 0x3a2420, solid: false });
  s.light(0, 3.2, -10, 5, LAMP, 7);
  s.spot(0, 4.2, -10.6, [0, 0, -5], 30, 0x9ab8c8, 0.5, { penumbra: 0.8, haze: 1.2 });

  // ---------------------------------------------------------------- reception
  const back = room(s, -X - 2.6, DZ - 2.2, -X - 0.2, DZ + 2.2, { h: 3.2, wall: ['wallpaper2', { color: 0x5a5040 }], floor: ['floorboards', { color: 0x3a2a1e }], ceil: ['plaster', { color: 0x5a5448 }], trim: WOOD, dado: { h: 1.0, mat: ['paneling', { color: 0x33221a }] }, skip: 'e', solid: false, crown: false });
  k.ceil = H;
  s.g(b => b.at(-X, 0, DZ, E, () => {
    // fill around the opening
    b.use(WALL); b.box(0, 2.9, -0.1, 3.6, 0.4, 0.2, { skip: 'f' }); reveal(b, 0, 0, 3.6, 2.9, 0.2, false);
    b.at(0, 0, -0.2, Math.PI, () => { b.use(['wallpaper2', { color: 0x5a5040 }]); for (const q of [-1, 1]) b.face(q * 2.0, 1.6, 0, 0.4, 3.2); b.face(0, 3.05, 0, 3.6, 0.3); });
    // counter
    b.use(WOOD); b.box(0, 0, 0.0, 3.7, TOP - 0.05, 0.6); b.at(0, 0, 0.3, 0, () => { panels(b, -1.85, 1.85, 0.18, TOP - 0.1, 0.74); b.mould(PR.skirt(0.16, 0.03), -1.85, 1.85); });
    b.box(0, TOP - 0.05, 0.0, 3.85, 0.05, 0.8, { bev: 0.015 });
    b.with(GILT, () => b.box(0, 0.0, 0.335, 3.7, 0.1, 0.01, { bev: 0 }));
    // the grille: an open arch between barred lights
    const aw = 1.7, ah = 1.55, top = TOP + 1.7;
    b.use(WOOD);
    b.extrude(rect(3.6, 1.7, 0, TOP + 0.85), 0.1, 0, 0, -0.05, { holes: [archway(aw, ah, 0.85, 20, 0, TOP + 0.002), rect(0.7, 1.45, -1.32, TOP + 0.8), rect(0.7, 1.45, 1.32, TOP + 0.8)] });
    b.tube([[-aw / 2, TOP, 0.06], ...arc(0, TOP + ah - 0.85, aw / 2, Math.PI, 0, 20).map(p => [p[0], p[1], 0.06]), [aw / 2, TOP, 0.06]], 0.045, { hard: true, seg: 8 });
    b.with(GILT, () => b.tube(arc(0, TOP + ah - 0.85, aw / 2 + 0.07, Math.PI, 0, 20).map(p => [p[0], p[1], 0.06]), 0.012, { hard: true, seg: 5 }));
    b.use(GILT);
    for (const q of [-1, 1]) {
      for (let i = 1; i < 6; i++) b.cyl(q * 1.32 - 0.35 + i * 0.7 / 6, TOP + 0.075, 0, 0.009, 1.45, { seg: 5, open: true });
      for (const y of [0.5, 1.1]) b.box(q * 1.32, TOP + y, 0, 0.7, 0.02, 0.02, { bev: 0 });
    }
    // crest, sign and the clock's carved shoulders
    b.use(WOOD); b.box(0, top, 0.04, 3.9, 0.36, 0.2); b.mould(PR.crown(0.1, 0.1), -1.95, 1.95, top + 0.46, 0.1, { m0: -1, m1: -1 }); b.box(0, top + 0.36, 0.05, 3.9, 0.1, 0.1);
    b.card('recep', 0, top + 0.18, 0.145, 1.9, 0.3);
    b.with(['glassFrosted', { color: 0x2a5a40, emit: 0x3a8a5a, emitK: 0.1 }], () => { for (const q of [-1, 1]) b.face(q * 1.45, top + 0.18, 0.145, 0.7, 0.26); });
    for (const q of [-1, 1]) for (let i = 1; i < 4; i++) b.box(q * 1.45 - 0.35 + i * 0.175, top + 0.05, 0.15, 0.02, 0.26, 0.02, { bev: 0 });
    const cy = LOBBY.clock[1];
    b.use(WOOD);
    b.extrude([[-1.3, 0], [1.3, 0], [1.2, 0.12], [0.9, 0.2], [0.75, 0.42], [0.55, 0.45], [0.4, 0.75], [0, 0.95], [-0.4, 0.75], [-0.55, 0.45], [-0.75, 0.42], [-0.9, 0.2], [-1.2, 0.12]], 0.1, 0, cy - 0.4, 0);
    for (const q of [-1, 1]) { b.turn(q * 0.62, cy - 0.15, 0.1, [[0.16, 0], [0.16, 0.02], [0.12, 0.04], [0.05, 0.03], [0, 0.05]], { seg: 20 }); for (const x of [1.0, 1.5, 1.9]) b.lathe(q * x, top + 0.46, 0.08, [[0.05, 0], [0.05, 0.05], [0.025, 0.1], [0.05, 0.17], [0.02, 0.25], [0, 0.32]], { seg: 10 }); }
    b.lathe(0, cy + 0.52, 0.06, [[0.05, 0], [0.06, 0.08], [0.02, 0.16], [0, 0.24]], { seg: 10 });
    // notices pinned to the bars
    [['memo', -1.4, 2.2, 0.05], ['memo2', -1.2, 1.75, -0.08], ['memo3', 1.3, 2.25, -0.04], ['memo', 1.45, 1.6, 0.1], ['msg', -1.5, 1.3, 0.1]].forEach(([n, x, y, r]) => b.card(n, x, y, -0.02, 0.2, n === 'msg' ? 0.15 : 0.25, { rz: r }));
    // on the counter
    b.at(-0.62, TOP, -0.2, 1.2, () => deskLamp(b));
    b.use(GILT); b.lathe(0.62, TOP, 0.2, [[0.05, 0], [0.05, 0.01], [0.04, 0.015], [0.035, 0.04], [0.015, 0.055], [0.006, 0.06], [0.008, 0.075], [0, 0.078]], { seg: 14 });
    b.lie('msg', 0.42, TOP + 0.003, 0.05, 0.14, 0.105, 0.3);
    stack(b, -1.3, TOP, -0.25, 4, { w: 0.25, d: 0.3 }); cup(b, 0.75, TOP, -0.25);
    // pigeonholes
    b.at(0, 0, -2.6, 0, () => pigeonholes(b));
  }));
  s.solid(-X, 0, DZ, 0.8, TOP, 3.8, { cam: false });
  k.thing('clock', { at: LOBBY.clock, yaw: E, size: 0.45 }, t => t.draw(clockFace(s, 0.3, { t: 0 })));
  s.thing('ledger', { at: [LOBBY.ledger[0], TOP, LOBBY.ledger[2]], yaw: E + 0.08, lift: 0.05, size: 0.3 }, b => {
    C.leather(b, 0x2a1a14); b.box(0, 0, 0, 0.56, 0.012, 0.38, { bev: 0.004 });
    const uv = b.pic('ledger');
    b.grid(16, 1, (u, v) => { const e = Math.abs(u - 0.5) * 2; return [(u - 0.5) * 0.54, 0.014 + 0.022 * Math.sin(Math.min(1, e * 1.3) * 2.6) + 0.004, (0.5 - v) * 0.36, 0.3 + 0.25 * Math.min(1, e * 5)]; }, { uv });
    C.paper(b, 0xb8b098); for (const q of [-1, 1]) b.box(q * 0.14, 0.01, 0, 0.25, 0.012, 0.355, { bev: 0 });
    C.gloss(b, 0x111111); b.rod([0.3, 0.008, 0.1], [0.36, 0.008, -0.04], 0.006, { seg: 6 });
  });
  // lamp over the register and light on whoever stands at it
  s.spot(-X - 0.05, TOP + 0.5, DZ - 0.4, [-X, TOP, DZ + 0.05], 3.5, 0xffd8a0, 0.9, { penumbra: 0.7, range: 3, near: 0.1, priority: 2 });
  s.spot(-X + 0.9, 3.3, DZ + 0.9, [-X - 0.5, 1.5, DZ], 16, 0xffdcb0, 0.4, { shadow: true, priority: 3, penumbra: 0.7 });
  s.light(-X - 1.5, 2.6, DZ + 0.8, 7, 0xffc890, 5);
  s.light(-X + 0.3, 2.3, DZ - 1.0, 5, 0xe8d8c0, 4.5, { haze: 0.1 });
  s.spot(-X + 1.5, 4.2, DZ, LOBBY.clock, 5, LAMP, 0.35, { penumbra: 0.8, haze: 0 });
  s.prop('deskChair', -X - 0.75, DZ, E, { variant: 'poor', solid: false });
  s.put('phone', -X - 0.15, TOP, DZ + 1.25, E + 0.3, { lo: 0 });
  s.put('radio', -X - 2.3, 0.95, DZ + 1.9, E, { variant: 'cathedral' });
  s.prop('filing', -X - 2.2, DZ - 1.9, E, { solid: false, variant: 'poor' });
  back.n.on(-X - 1.3, b => { framed(b, 'rates', 0, 1.7, 0.45, 0.6, { mat: WOOD }); });
  back.s.on(-X - 1.3, b => { b.card('cal', -0.3, 1.7, 0.01, 0.4, 0.53); b.use(WOOD); b.box(0.5, 1.8, 0.015, 0.6, 0.1, 0.03); coat(b, 0.4, 1.85, 0.02, 0x3a342c); b.at(0.7, 1.9, 0.1, 0, () => hat(b, 0, 0, 0), 1.3); });
  back.w.on(DZ + 1.9, b => { b.use(WOOD); b.box(0, 0.92, 0.15, 0.6, 0.03, 0.3); });

  // ---------------------------------------------------------------- telephone booth
  const [bx, bz] = LOBBY.booth;
  s.solid(bx + 0.05, 0, bz, 1.0, 2.4, 1.1, { cam: false });
  s.g(b => b.at(bx, 0, bz, W, () => {
    const w = 1.05, d = 1.0, h = 2.3, red = ['woodDark', { color: 0x4a2418 }];
    b.use(red);
    for (const i of [-1, 1]) for (const j of [-1, 1]) b.box(i * w / 2, 0, j * d / 2, 0.07, h, 0.07);
    b.box(0, 0, 0, w + 0.06, 0.06, d + 0.06); b.box(0, h, 0, w + 0.14, 0.26, d + 0.14); b.box(0, h + 0.26, 0, w + 0.22, 0.05, d + 0.22);
    b.box(0, 0, -d / 2, w, h, 0.04, { k: 0.7 });
    for (const i of [-1, 1]) { b.box(i * w / 2, 0, 0, 0.04, 0.8, d); b.box(i * w / 2, 1.5, 0, 0.04, 0.04, d, { bev: 0 }); b.box(i * w / 2, 0.8, 0, 0.04, h - 0.8, 0.03, { bev: 0 }); }
    b.box(0.3, 0.45, -0.3, 0.35, 0.04, 0.35);
    if (b.level) b.with('glass', () => { for (const i of [-1, 1]) b.at(i * w / 2, 0, 0, Math.PI / 2, () => b.face(0, 1.55, 0, d, 1.5)); });
    b.card('phone', 0, h + 0.13, d / 2 + 0.075, 0.9, 0.19);
    b.at(-0.1, 0, -d / 2 + 0.02, 0, () => payphone(b));
    b.glow(LAMP, 3); b.box(0, h - 0.03, 0, 0.3, 0.03, 0.3);
  }));
  s.light(bx - 0.1, 2.1, bz, 3, LAMP, 4);
  k.thing('boothDoor', { at: [bx - 0.52, 0, bz + 0.5], yaw: W, size: 0.6, lift: 1.2 }, t => t.draw(s.piece(b => {
    b.use(['woodDark', { color: 0x4a2418 }]);
    b.extrude(rect(1.0, 2.24, 0.5, 1.16), 0.04, 0, 0, -0.02, { holes: [rect(0.76, 1.35, 0.5, 1.5)] });
    b.box(0.5, 1.5, 0, 0.76, 0.03, 0.03, { bev: 0 }); b.box(0.5, 0.82, 0, 0.03, 1.35, 0.03, { bev: 0 });
    b.use('glass'); b.face(0.5, 1.5, 0, 0.76, 1.35);
    b.use(GILT); b.box(0.93, 1.0, 0.04, 0.02, 0.2, 0.03);
  }, { then: g => ({ set: v => { g.rotation.y = -v * 1.7; } }) })));

  // ---------------------------------------------------------------- lift
  R.e.on(LZ, b => { liftFront(b, 1.6, 2.4, { trim: WOOD, metal: GILT }); liftCar(b, 1.6, 2.4, 1.6, { wood: WOOD, metal: GILT }); });
  k.thing('gate', { at: [X, 0, LZ], yaw: W, size: 0.8, lift: 1.2 }, t => t.draw(liftGate(s, 1.6, 2.4, { mat: GILT })));
  s.light(X + 1.0, 2.2, LZ, 4, LAMP, 4);

  // ---------------------------------------------------------------- street doors
  R.s.on(0, b => {
    b.use(WALL); spandrel(b, 0, 1.6, 2.0, 3.2, archway(1.998, 3.198, 0.7, 16, 0, 0.001), 0.25);
    b.use(WOOD); b.extrude(archway(2.3, 3.35, 0.8, 16), 0.06, 0, 0, 0, { holes: [archway(2.0, 3.2, 0.7, 16, 0, 0.002)] });
    b.box(0, 2.4, -0.1, 2.0, 0.1, 0.1);
    for (let i = 1; i < 6; i++) { const a = i / 6 * Math.PI; b.beam([0, 2.5, -0.1], [Math.cos(a), 2.5 + Math.sin(a) * 0.7, -0.1], 0.03); }
    for (const q of [-1, 1]) {
      b.extrude(rect(1.0, 2.4, q * 0.5, 1.2), 0.05, 0, 0, -0.13, { holes: [rect(0.72, 1.5, q * 0.5, 1.5)] });
      b.box(q * 0.5, 0.15, -0.075, 0.7, 0.45, 0.015, { bev: 0.01 });
      b.with(GILT, () => { b.box(q * 0.5, 1.05, -0.04, 0.8, 0.04, 0.04); b.box(q * 0.5, 0.02, -0.078, 0.96, 0.12, 0.005, { bev: 0 }); });
    }
    if (b.level) b.with('glass', () => b.face(0, 1.9, -0.1, 2.0, 2.6));
    b.card('hotel', 0, 1.85, -0.09, 1.5, 0.37);
    // outside
    b.use(['paving', { wet: 0.9 }]); b.flat(0, -0.01, -2, 14, 4); b.use(['asphalt', { wet: 1 }]); b.flat(0, -0.15, -9, 30, 10);
    b.use(['brickDark', {}]); b.box(-4.2, 0, -0.4, 6, 6, 0.2); b.box(4.2, 0, -0.4, 6, 6, 0.2); b.box(0, 3.2, -0.4, 2.4, 3, 0.2);
    b.use('iron'); b.cyl(-2.2, 0, -3.4, 0.07, 4.2, { seg: 8 }); b.glow(0xffc880, 5); b.ball(-2.2, 4.3, -3.4, 0.2);
    const uv = b.pic('street', 'lit'); b.face(0, 5, -14, 36, 18, { uv });
    for (const q of [-1, 1]) scallop(b, 2.55, q * 1.8);
  });
  R.s.beam(0, 1.8, [2.0, 2.6], 'window', 110, 0x8aa8c0, { drop: 0.45, slant: 0.2, shadow: false, shaft: { length: 6, intensity: 0.3 } });
  s.bit('mat', 0, 0, Z1 - 0.8, 0, { s: 1.6, keep: true });

  // ---------------------------------------------------------------- furnishings
  // a worn sofa opposite the desk, chairs further down
  s.prop('sofa', X - 0.5, 0.2, W, { variant: 'poor', color: 0x3e3a2c });
  s.prop('coffeeTable', X - 1.55, 0.2, W, { variant: 'poor', s: 0.9 });
  s.puts([['ashtray', X - 1.55, 0.405, 0.0], ['papers', X - 1.5, 0.405, 0.4, 1.3, 'news'], ['cup', X - 1.6, 0.405, 0.15, 0, 'poor']]);
  s.prop('armchair', -X + 0.6, 3.6, E - 0.3, { variant: 'wing', color: 0x4a2a22 });
  s.prop('armchair', -X + 0.6, 5.4, E + 0.3, { variant: 'poor', color: 0x3a4034 });
  s.prop('lampFloor', -X + 0.35, 4.5, 0, { variant: 'poor' }); s.light(-X + 0.6, 1.5, 4.5, 4, 0xffb870, 5);
  s.prop('rug', -X + 1.1, 4.5, E, { variant: 'poor', color: 0x5a3a30 });
  s.prop('plant', X - 0.45, 7.6, 0, { variant: 'poor', s: 1.3 }); s.prop('plant', -X + 0.45, -6.8, 0, { variant: 'poor', s: 1.2 });
  s.prop('frame', X - 0.005, 0.2, W, { y: 1.75, variant: 'city', s: 1.6 });
  s.prop('frame', -X + 0.005, -4.45, E, { y: 1.7, variant: 'gent', s: 1.3 });
  s.prop('frame', -X + 0.005, 4.5, E, { y: 2.0, variant: 'sea', s: 1.3 });
  R.w.on(-4.45, b => radiator(b, 0, 1.2, 0.7));
  R.w.on(7.7, b => { vent(b, 0, 3.4, 0.6, 0.35); b.use(GILT); b.lathe(0, 0, 0.3, [[0.12, 0], [0.13, 0.5], [0.15, 0.55], [0.12, 0.55], [0.11, 0.1]], { seg: 14 }); });
  s.rest('umbrella', -X + 0.3, 0.1, 7.7, 0, { frame: 'axis', v: 'furled', rx: -1.4 });
  // rack of magazines and a stand ashtray
  R.e.on(-2.0, b => {
    b.use(GILT); for (const q of [-0.6, 0.6]) b.rod([q, 0, 0.4], [q, 1.5, 0.1], 0.012);
    for (let j = 0; j < 4; j++) { const y = 0.35 + j * 0.32, z = 0.33 - j * 0.064; b.use(GILT); b.rod([-0.6, y, z + 0.03], [0.6, y, z + 0.03], 0.01); for (let i = 0; i < 5; i++) if ((i * 3 + j) % 7) b.card('mag' + ((i + j * 2) % 6), -0.46 + i * 0.23, y + 0.14, z, 0.21, 0.28, { rx: -0.2, rz: ((i * 7 + j) % 5 - 2) * 0.02 }); }
    b.at(1.3, 0, 0.4, 0, () => { b.use('chrome', { color: 0x9a9a98 }); b.lathe(0, 0, 0, [[0.14, 0], [0.13, 0.02], [0.02, 0.05], [0.018, 0.6], [0.1, 0.64], [0.12, 0.7], [0.1, 0.7], [0.02, 0.66]], { seg: 14 }); });
  });
  s.solid(X - 0.25, 0, -2.0, 0.5, 1.5, 1.3, { cam: false });
  s.put('suitcase', -1.6, 0, 7.6, 0.4, { variant: 'brown' }); s.put('suitcase', -1.75, 0, 7.2, 1.2);
  s.bit('newspaper', 0.9, 0, 6.8, 0.6); s.bit('butts', 1.9, 0, -3.2); s.bit('briefcase', 2.2, 0, 1.6, 1.4);
  for (const [x, z, r] of [[0.3, 6, 2], [-0.6, -3, 1.6], [0.5, 2.5, 1.8], [-1.6, DZ, 1.5]]) s.decal('scuff', x, 0.006, z, r);
  R.w.decal('leak', 3.0, 3.6, 1.8); R.e.decal('leak', -6.8, 3.5, 1.8); R.e.decal('stain', 7.5, 3.2, 1.6); R.w.decal('stain', -5.2, 3.6, 1.5);
  s.decal('stain', 0.5, H - 0.005, 0, 2.5, { n: [0, -1, 0] });
  s.emit('motes', 0, 2, 0, [4, 3, 12], { rate: 0.7 }); s.emit('haze', 0, 2, -3, [5, 3, 10], { rate: 0.5 });
  s.hook(c => { halos(c, glowPts, { k: 0.1 }); }, 1);

  // ---------------------------------------------------------------- marks and shots
  s.marks([['start', 0.2, -9.6, S, UP], ['exit', 0, Z1 - 0.8, S], ['in', 0, Z1 - 1.4, N], ['mid', 0.3, 3.0, S],
    ['clerk', LOBBY.clerk[0], DZ, E], ['desk', LOBBY.desk[0] + 0.2, DZ, W], ['booth', bx + 0.05, bz, W], ['boothout', bx - 1.2, bz, E],
    ['lift', X - 0.7, LZ, W], ['s1', X - 0.42, -0.3, W], ['s2', -X + 0.68, 3.62, E - 0.3], ['s3', -X + 0.68, 5.38, E + 0.3], ['s4', -0.9, -3.4, 0.5],
    ['p1', -X + 1.1, DZ + 1.5, W - 0.7], ['p2', -0.6, DZ - 2.2, 0.6], ['p3', X - 1.0, LZ - 0.6, -0.9]]);
  k.shot('wide', [1.0, 1.3, 6.4], [-0.8, 1.8, -8], { fov: 50, to: [0.8, 1.4, 4.8], dur: 8 });
  k.bounds = [-X - 2.6, 0, Z0, X, H, Z1];
  s.inherit();
});

// A brass crook with a scalloped glass shade.
function scallop(b, y, x = 0) {
  b.with(GILT, () => { b.turn(x, y, 0, [[0.06, 0], [0.06, 0.015], [0.02, 0.03]], { seg: 10 }); b.tube([[x, y, 0.02], [x, y + 0.05, 0.15], [x, y + 0.25, 0.22], [x, y + 0.3, 0.3], [x, y + 0.22, 0.34]], 0.012, { n: 12, seg: 5 }); });
  b.keep(() => {
    b.glow(LAMP, 2.4); const n = b.level > 1 ? 24 : 10;
    b.grid(n, 3, (u, v) => { const a = u * 6.2832, f = Math.cos(a * 12), r = (0.15 - v * 0.11) * (1 + 0.07 * f * (1 - v)) + Math.sin(v * 3) * 0.02; return [x + Math.cos(a) * r, y + 0.04 + v * 0.18 - (1 - v) * f * 0.012, 0.34 - Math.sin(a) * r, 0.8 + 0.2 * f]; }, { two: true });
  });
}
function pigeonholes(b) {
  const r = rng(12), cols = 12, rows = 6, cw = 0.27, ch = 0.24, y0 = 0.95, W2 = cols * cw;
  b.use(WOOD); b.box(0, 0, 0.2, W2 + 0.1, y0, 0.4); b.box(0, y0, 0.02, W2, rows * ch, 0.04, { k: 0.4 });
  for (let i = 0; i <= cols; i++) b.box(-W2 / 2 + i * cw, y0, 0.15, 0.02, rows * ch, 0.28, { bev: 0 });
  for (let j = 0; j <= rows; j++) b.box(0, y0 + j * ch - 0.01, 0.15, W2, 0.02, 0.28, { bev: 0 });
  b.box(0, y0 + rows * ch, 0.17, W2 + 0.16, 0.08, 0.36); b.mould(PR.crown(0.1, 0.08), -W2 / 2 - 0.08, W2 / 2 + 0.08, y0 + rows * ch + 0.18, 0.3);
  b.at(0, 0, 0.4, 0, () => panels(b, -W2 / 2, W2 / 2, 0.1, y0 - 0.05, 0.65));
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const x = -W2 / 2 + (i + 0.5) * cw, y = y0 + j * ch, q = r();
    if (b.level) { b.use(GILT); b.face(x, y + 0.0, 0.292, 0.08, 0.022); }
    if (q < 0.45) { C.gloss(b, r.pick([0x6a1a14, 0x1e3a2a, 0x2a2a4a, 0x7a5a20])); b.box(x, y - 0.13, 0.31, 0.035, 0.09, 0.012, { rz: (r() - 0.5) * 0.4, bev: 0 }); if (b.level > 1) { b.use(GILT); b.box(x + 0.02, y - 0.1, 0.32, 0.01, 0.07, 0.006, { bev: 0 }); } }
    else if (q < 0.75 && b.level) { C.paper(b, r.pick([0xc8c0a8, 0xb8a888, 0xa8b0b8])); b.box(x, y + 0.01, 0.16, 0.2, 0.02 + r() * 0.05, 0.14, { rz: (r() - 0.5) * 0.5, bev: 0 }); }
  }
}
function ledger(g, w, h, r) {
  paper(g, w, h, r, '#d6cfb8', 0.7);
  const names = ['H. Voss', 'A. Lindqvist', 'M. Okafor', 'E. Brandt', 'R. Castell', 'T. Whelan', 'S. Abara', 'L. Novak', 'G. Pryce', 'F. Moreau', 'D. Kessler', 'I. Sandoval', 'O. Reyes', 'C. Whitlow', 'B. Tanaka', 'N. Adler', 'P. Quill'];
  for (let p = 0; p < 2; p++) {
    const x0 = p * w / 2 + 40, pw = w / 2 - 80;
    text(g, p ? 'REGISTER' : 'GUESTS', x0 + pw / 2, 44, 30, { font: 'serif', color: '#4a3a30' });
    g.fillStyle = 'rgba(60,90,130,.35)'; for (let y = 110; y < h - 30; y += 52) g.fillRect(x0, y, pw, 1.5);
    g.fillStyle = 'rgba(160,50,40,.4)'; for (const c of [0, 250, 350]) g.fillRect(x0 + c, 80, 1.5, h - 110);
    ['Name', 'Room', 'Paid'].forEach((t, i) => text(g, t, x0 + [10, 260, 360][i], 96, 18, { font: 'serif', align: 'left', color: '#5a4a40' }));
    for (let i = 0; i < (p ? 7 : 10); i++) {
      const y = 146 + i * 52, hero = p === 1 && i === 3, n = hero ? 'J. Murdoch' : names[i + p * 10];
      const ink = hero ? '#10183a' : r.pick(['#27305a', '#2a2a2a', '#3a2a20']);
      g.save(); g.translate(x0 + 10, y); g.rotate((r() - 0.5) * 0.03);
      text(g, n, 0, 0, hero ? 44 : 34, { font: hero ? 'hand' : r.pick(['hand', 'cursive', 'scrawl']), weight: hero ? 'bold' : '', align: 'left', color: ink, max: 230 });
      text(g, hero ? '614' : String(200 + Math.floor(r() * 500)), 255, 0, 32, { font: 'hand', align: 'left', color: ink });
      text(g, hero ? '3 wks' : r.pick(['cash', '1 wk', '$5', 'cash']), 355, 0, 30, { font: 'hand', align: 'left', color: ink, max: 75 });
      g.restore();
    }
  }
  const q = g.createLinearGradient(w / 2 - 50, 0, w / 2 + 50, 0); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(0.5, 'rgba(40,30,20,.5)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(w / 2 - 50, 0, 100, h);
}
