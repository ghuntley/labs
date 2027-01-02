import { Scene, THREE } from '../kit/scene.js';
import { P } from '../kit/props.js';
import * as A from '../kit/arch.js';
import { terrain, range } from '../kit/land.js';
import { tree, forest, cover, flowers, farTrees, hedge, PAL } from '../kit/flora.js';
import { fonts, sign, banner, notice } from '../kit/paint.js';
import { playbill } from '../kit/art.js';
import { motes } from '../kit/glow.js';
import { fbm2, smooth } from '../../../core/math.js';
import { ground, WALLZ, GATEX, AVE, ZOO, ROOF, KEEP, CYPRESSES, TREES, GROVE, LAYOUT } from './gardens.js';

const PI = Math.PI, STONE = '#d8c8b0', ROOFC = '#7a4a3a', SLATE = '#5a5470';

// Wrought-iron gate leaf hinged at x = 0.
function ironLeaf(g, w, h) {
  g.use('iron', '#2a2a30');
  g.box(w, 0.1, 0.08, w / 2, 0.2, 0, { bev: 0 }); g.box(w, 0.1, 0.08, w / 2, h * 0.5, 0, { bev: 0 });
  const top = u => h * (0.8 + 0.2 * Math.sin(u * PI / 2));
  g.tube(Array.from({ length: 7 }, (_, i) => [w * i / 6, top(i / 6), 0]), 0.05, { seg: 4 });
  const n = Math.round(w / 0.3);
  for (let i = 0; i <= n; i++) { const u = i / n, t = top(u); g.box(0.05, t, 0.05, u * w, 0.1, 0, { bev: 0 }); g.use('gold').cone(0.06, 0.25, u * w, t + 0.1, 0, { seg: 4 }); g.use('iron', '#2a2a30'); }
  g.push(w / 2, h * 0.68, 0, 0, 1, PI / 2); g.use('gold').torus(Math.min(w, h) * 0.18, 0.04, 0, 0, 0, { seg: 16, tube: 4 }); g.pop();
}
function gate(S, id, w, h) {
  const grp = new THREE.Group(), L = [];
  for (const s of [-1, 1]) { const p = new THREE.Group(); p.position.x = s * w / 2; p.add(S.make(g => g.at(0, 0, 0, s > 0 ? PI : 0, () => ironLeaf(g, w / 2, h)))); grp.add(p); L.push([p, s]); }
  S.prop(id, grp); grp.userData.set = v => { for (const [p, k] of L) p.rotation.y = -k * v * 1.6; };
}
function pier(g, x, z, h = 7, w = 1.8) {
  g.use('stone', STONE).box(w, h, w, x, -1, z); g.use('trim').box(w + 0.3, 0.8, w + 0.3, x, -0.2, z); g.box(w + 0.4, 0.4, w + 0.4, x, h - 1, z); g.box(w * 0.7, 0.5, w * 0.7, x, h - 0.6, z);
  g.lathe([[0.2, 0], [0.15, 0.2], [0.45, 0.5], [0.5, 0.8], [0.3, 1.1], [0.1, 1.3], [0, 1.7]], x, h - 0.1, z, { seg: 12 });
}
// Slender fairy-tale spire.
function spire(g, x, y, z, r, h, roof = ROOFC) {
  g.use('stone', STONE).lathe([[r, 0], [r * 0.95, h]], x, y, z, { seg: 16 });
  g.use('trim').lathe([[r * 0.95, h - 1], [r * 1.2, h - 0.3], [r * 1.2, h + 0.4], [0, h + 0.4]], x, y, z, { seg: 16 });
  for (let k = 8; k < h - 4; k += 8) g.lathe([[r, k], [r + 0.15, k + 0.1], [r + 0.15, k + 0.3], [r, k + 0.4]], x, y, z, { seg: 16 });
  g.use('stone', STONE).cyl(r * 0.8, r * 0.9, x, y + h + 0.4, z, { seg: 12 });
  for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; g.at(x + Math.sin(a) * r * 0.8, y + h + 0.6, z + Math.cos(a) * r * 0.8, a, () => g.use('lamp').poly(A.arch(r * 0.3, r * 0.65, 'pointed', 0, 0, 4), 0, 0, 0.03)); }
  for (let k = 5; k < h - 4; k += 8) for (const a of [-0.6, 0.6]) g.at(x + Math.sin(a) * r * 0.97, y + k, z + Math.cos(a) * r * 0.97, a, () => A.win(g, 0, 0, r * 0.3, r * 0.7, { mull: 0, glow: 0.6, far: z < -60 }));
  A.spire(g, x, y + h + 0.4 + r * 0.9, z, r * 0.95, r * 4.2, { mat: 'tile', col: roof, seg: 16 });
}

export async function build(ctx) {
  const S = new Scene(ctx, { seed: 69, kit: { grime: 0.3, moss: 0.12 } }), g = S.geo, r = S.r;
  await fonts();

  // ------------------------------------------------------------ ground
  const band = (d, w, e = 1) => 1 - smooth((d - w) / e);
  const paved = (x, z) => {
    let p = band(Math.abs(x - AVE), 3.5, 0.8);
    if (z < WALLZ + 1) p = Math.max(p, band(Math.abs(x), 3.2, 0.8), z < -40 && Math.abs(x) < 31 ? 1 : 0, band(Math.hypot(x, z + 12), 8, 1), x > 0 && x < 40 ? band(Math.abs(z + 10), 2, 0.8) : 0, x < 0 && x > AVE ? band(Math.abs(z + 20), 1.8, 0.8) : 0, band(Math.hypot(x - ZOO[0], z - ZOO[1]), 6, 2));
    return p;
  };
  const dirt = (x, z) => (z > WALLZ - 1 ? band(Math.abs(x - Math.sin(z * 0.08) * 1.5 * smooth((z - 30) / 10)), 2.6 + fbm2(x * 0.2, z * 0.2, 2, 3) * 1.5, 1.5) : 0);
  const wood = (x, z) => smooth((z - 26) / 10) * smooth((Math.abs(x) - 10) / 10) * smooth((Math.abs(x - AVE) - 7) / 6);
  const layers = [{ id: 'grass', tint: '#6a8436' }, { id: 'cobble', tint: '#c0ae94', scale: 0.8 }, { id: 'dirt', tint: '#a08060' }, { id: 'forest_floor', tint: '#7a6444' }];
  terrain(S, { bounds: [-110, -70, 100, 120], res: 150, height: ground, layers, splat: (x, z) => { const p = paved(x, z), d = dirt(x, z) * (1 - p), w = wood(x, z) * (1 - p - d) * 0.8; return [Math.max(0, 1 - p - d - w), p, d, w]; } });
  terrain(S, { bounds: [-500, -500, 500, 500], res: 50, height: (x, z) => (x > -105 && x < 95 && z > -65 && z < 115 ? -8 : ground(x, z) - 1), layers: [{ id: 'grass', tint: '#566e30', scale: 6 }] });

  // ------------------------------------------------------------ outer wall
  const run = (x0, x1, z, h) => {
    g.use('stone', STONE).span(x0, -2, z - 1, x1, h, z + 1, { lo: 0.75 });
    g.use('trim').span(x0, h, z - 1.2, x1, h + 0.3, z + 1.2); A.crenels(g, x0, z + 0.9, x1, z + 0.9, h + 0.3, { h: 0.6, gap: 1.2, d: 0.4 });
    for (let x = x0 + 4; x < x1 - 2; x += 8) g.at(x, 0, z + 1, () => { g.use('stone', '#b8a890').poly(A.arch(4, 4.6, 'round'), 0, 0, 0.02); g.use('trim').extrude(A.archBand(4, 4.6, 0.25, 'round'), 0.2, 0, 0, 0.08, { noBack: true }); if (r() < 0.5) A.ivy(g, r.range(-2, 2), 0, 4, 4.5); });
  };
  run(-100, AVE - 5, WALLZ, 6); run(AVE + 5, GATEX - 4.5, WALLZ, 6); run(GATEX + 4.5, 90, WALLZ, 6);
  for (const gx of [GATEX, AVE]) for (const s of [-1, 1]) pier(g, gx + (gx === AVE ? s * 4.8 : s * 4.3), WALLZ, 8);
  g.use('iron', '#2a2a30').tube([[AVE - 4, 6, WALLZ], [AVE, 8, WALLZ], [AVE + 4, 6, WALLZ]], 0.1, { seg: 5 });
  for (const x of [-24, 26, 60]) spire(g, x, -1, WALLZ, 3.2, 11);
  gate(S, 'gate', 7, 5.5); gate(S, 'gate2', 7, 3.6);

  // inner wall
  for (const s of [-1, 1]) {
    g.use('stone', STONE).span(s * 3.5, 0, -40.6, s * 30, 2.6, -39.4); A.balustrade(g, s * 4.5, -40, s * 29, -40, 2.6, { h: 0.8 });
    g.use('stone', STONE).span(s * 29, 0, -50, s * 31, 3, -40); pier(g, s * 4.2, -40, 5.5, 1.4);
    for (let x = 10; x < 30; x += 8) g.use('trim').lathe([[0.2, 0], [0.4, 0.4], [0.45, 0.8], [0, 1.1]], s * x, 3.4, -40, { seg: 10 });
  }

  // ------------------------------------------------------------ castle
  const { x0, x1, z0, z1, y: RY } = ROOF;
  g.use('stone', STONE).span(x0, 0, z0, x1, RY - 0.3, z1, { skip: 'bt' }); g.use('flag', '#a89c90').span(x0, RY - 0.3, z0, x1, RY, z1, { bev: 0 });
  g.use('trim').sweep(A.PROF.cornice, [[x0, z1], [x1, z1]], RY - 0.6);
  g.use('stone', STONE).span(x0, RY, z1 - 0.5, x1, RY + 0.9, z1); A.crenels(g, x0, z1 - 0.25, x1, z1 - 0.25, RY + 0.9, { h: 0.5, gap: 1.6 });
  g.at(0, 0, z1, () => {
    for (let x = -26; x <= 26; x += 5.2) if (Math.abs(x) > 4 && Math.abs(x + 20) > 3) { A.win(g, x, 2, 2, 4.5, { glow: 0.7, mull: 1 }); g.use('stone', STONE).box(0.8, RY, 1, x + 2.6, 0, 0.4, { taperZ: 0.4, taper: 1 }); }
    A.doorway(g, 0, 5, 7, { grand: true, t: 0.5, col: '#5a2a24' });
  });
  const ban = S.art('ban', 200, 500, banner('#8a1a26', '#e0b040', 'crown', { text: 'C' }));
  for (const x of [-5, 5, -13, 13, 23]) S.atlas.hang(g, ban, x, RY - 1, z1 + 1.1, 1.8, 4.5, { ph: x, wind: 0.3 });
  // keep behind the roof walk, with flying buttresses
  g.at(0, 0, KEEP - 12, () => {
    g.use('stone', STONE).box(70, 30, 24, 0, 0, 0, { skip: 'bt' });
    g.at(0, RY, 12, () => { for (let i = -5; i <= 5; i++) { if (i !== 4) A.win(g, i * 6, 3, 2.4, 7, { glow: i % 2 ? 0.8 : 0.2, mull: 2 }); A.win(g, i * 6, 13, 1.8, 4, { glow: i % 3 ? 0 : 0.8 }); } g.use('trim').sweep(A.PROF.band, [[-35, 0], [35, 0]], 11.5); sweepTop(g); });
    A.gable(g, 70, 24, 12, 30, { mat: 'slate', col: SLATE, wcol: STONE });
  });
  function sweepTop(g) { g.use('trim').sweep(A.PROF.cornice, [[-35, 0], [35, 0]], 20.5); }
  for (let x = -27; x <= 27; x += 12) { // flying buttresses over the walk
    g.use('stone', STONE).box(1.2, 8, 1.2, x, RY, z1 - 0.6); A.spire(g, x, RY + 8, z1 - 0.6, 0.8, 3, { mat: 'trim', seg: 4 });
    g.use('trim').tube([[x, RY + 6, z1 - 0.8], [x, RY + 10, -55], [x, RY + 12, KEEP]], 0.4, { seg: 4, n: 8 }); g.use('stone', STONE).beam([x, RY + 7.5, z1 - 0.8], [x, RY + 13.5, KEEP], 0.7, 0.6);
  }
  for (const s of [-1, 1]) {
    g.at(s * 45, 0, -60, () => A.hall(g, 30, 24, { wcol: STONE, rcol: SLATE, floors: 4, fh: 5.5, glow: 0.4, chimneys: 2, dormers: 2, ww: 1.8, wh: 3.4 }));
    spire(g, s * 32, 0, -52, 4, 30); spire(g, s * 18, 0, -70, 5, 44); spire(g, s * 60, 0, -70, 5, 34, SLATE); spire(g, s * 9, 28, -66, 2.2, 14);
    g.at(s * 40, 0, -100, () => A.hall(g, 30, 20, { wcol: STONE, rcol: ROOFC, roof: 'tile', floors: 6, fh: 6, sides: false, quoins: false, glow: 0.3, far: true }));
  }
  spire(g, 0, 0, -84, 8, 62); spire(g, -26, 0, -96, 5, 54, SLATE); spire(g, 28, 0, -100, 6, 58); spire(g, 10, 0, -110, 4, 70, SLATE);
  // door at the end of the roof walk
  g.at(26, RY, KEEP, () => A.doorway(g, 0, 2.4, 3.6, { kind: 'pointed' }));

  // ------------------------------------------------------------ furniture
  const zooSign = S.art('zoo', 768, 160, sign('Royal Menagerie', { bg: '#2e5a4a' }));
  const bill = S.art('bill', 300, 420, playbill), closed = S.art('closed', 256, 300, notice('CLOSED', 'By order of\nKing Charming', { icon: 'crown' }));
  S.atlas.rect(bill, GATEX + 4.3, 2.2, WALLZ + 0.92, 1.2, 1.7); S.atlas.rect(closed, GATEX - 4.3, 2.2, WALLZ + 0.92, 1.1, 1.3);
  const bushes = [];
  const cage = (w, h, d, door) => {
    g.use('stone', STONE).box(w + 0.4, 0.3, d + 0.4); g.use('hay').box(w - 0.4, 0.05, d - 0.4, 0, 0.3, 0, { bev: 0 });
    g.use('iron', '#2e3a36');
    const side = (len, gap) => { for (let x = -len / 2; x <= len / 2 + 0.01; x += 0.5) { if (gap && Math.abs(x) < 1.5) { g.box(0.06, h - 3.5, 0.06, x, 3.5, 0, { bev: 0 }); continue; } g.box(0.06, h, 0.06, x, 0, 0, { bev: 0 }); } g.box(len, 0.12, 0.12, 0, h, 0, { bev: 0 }); if (!gap) g.box(len, 0.1, 0.1, 0, h / 2, 0, { bev: 0 }); else g.box(3, 0.12, 0.12, 0, 3.5, 0, { bev: 0 }); };
    g.at(0, 0, d / 2, () => side(w, door)); g.at(0, 0, -d / 2, () => side(w)); for (const s of [-1, 1]) g.at(s * w / 2, 0, 0, PI / 2, () => side(d));
    for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; g.tube([[Math.sin(a) * w / 2, h, Math.cos(a) * d / 2], [Math.sin(a) * w * 0.35, h + 1.5, Math.cos(a) * d * 0.35], [0, h + 2.2, 0]], 0.05, { seg: 4 }); }
    g.box(w, 0.08, 0.08, 0, h, 0, { bev: 0 }); g.box(0.08, 0.08, d, 0, h, 0, { bev: 0 });
    g.use('gold').ball(0.25, 0, h + 2.3, 0);
    g.at(-w / 4, 0.3, -d / 4, () => P.rock(g, 0.7)); g.at(w / 4, 0.3, -d / 4, 0.5, () => P.hay(g));
  };
  for (const it of LAYOUT.items) {
    if (it.kind === 'bush') { bushes.push([it.x, it.y, it.z, it.yaw, it.s]); continue; }
    g.at(it.x, it.y, it.z, it.yaw, () => {
      switch (it.kind) {
        case 'lowwall': g.use('stone', STONE).box(10, 1.4, 0.6, 0, -0.4, 0); g.use('trim').box(10.2, 0.15, 0.8, 0, 1, 0); for (const s of [-1, 1]) { g.use('stone', STONE).box(0.9, 1.8, 0.9, s * 5, -0.4, 0); g.use('trim').ball(0.35, s * 5, 1.7, 0); } break;
        case 'log': P.log(g, { len: 6.5, r: 0.6 }); g.use('moss').blob(0.8, 1, 1.1, 0, { sx: 2, sy: 0.3, det: 1 }); g.use('bark').tube([[-1.5, 1, 0], [-1.8, 1.8, 0.3]], t => 0.15 - t * 0.1, { seg: 6 }); break;
        case 'fountain':
          g.use('trim').lathe([[3.8, 0], [3.8, 0.7], [3.9, 0.8], [3.5, 0.85], [3.4, 0.3], [0, 0.3]], 0, 0, 0, { seg: 32 });
          A.column(g, 0, 0.3, 0, 0.45, 2); g.use('trim').lathe([[0.4, 2.2], [1.8, 2.7], [1.9, 2.9], [1.7, 2.9], [0, 2.7]], 0, 0, 0, { seg: 24 });
          g.lathe([[0.3, 2.7], [0.2, 3.6], [0.9, 3.9], [0.9, 4], [0, 3.95]], 0, 0, 0, { seg: 16 }); g.use('gold').lathe([[0.15, 4], [0.3, 4.4], [0.1, 4.8], [0, 5.3]], 0, 0, 0, { seg: 10 });
          g.use('water').cyl(1.7, 0.02, 0, 2.84, 0, { seg: 24, bev: 0 }); break;
        case 'hedge': hedge(g, it.l, 1.3, 1.1, '#3e6a2a'); break;
        case 'topiary': g.use('trim').box(1.3, 0.6, 1.3); g.use('bark').cyl(0.1, 1, 0, 0.6, 0, { seg: 6 }); g.use('leaf', '#3e6a2a'); if ((it.x + it.z) % 4) { g.ball(0.8, 0, 1.9, 0); g.ball(0.5, 0, 3, 0); g.ball(0.28, 0, 3.7, 0); } else g.lathe([[0.3, 1], [0.9, 1.3], [0.6, 2.4], [0, 4]], 0, 0, 0, { seg: 12 }); break;
        case 'statue': g.use('stone', STONE).box(1.6, 1.4, 1.6); g.use('trim').box(1.8, 0.2, 1.8, 0, 1.4, 0); g.use('gold'); g.lathe([[0.45, 1.6], [0.3, 2.4], [0.38, 3], [0.15, 3.2]], 0, 0, 0, { seg: 12 }); g.ball(0.24, 0, 3.4, 0); g.tube([[0.3, 3, 0], [0.7, 3.3, 0.1], [0.8, 3.9, 0.2]], 0.1, { seg: 6 }); g.tube([[-0.3, 3, 0], [-0.6, 2.6, 0], [-0.35, 2.4, 0.1]], 0.1, { seg: 6 }); g.at(0, 3.58, 0, () => P.crown(g), 1.5); break;
        case 'bench': g.use('trim').box(2.2, 0.12, 0.6, 0, 0.4, 0); for (const s of [-1, 1]) g.box(0.2, 0.4, 0.5, s * 0.8, 0, 0); break;
        case 'lamp': P.lamppost(g, { light: 6 }); break;
        case 'cage': cage(7, 5, 6, true); break;
        case 'cage2': cage(6, 4, 5, false); break;
        case 'canopy': // striped awning tent
          for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.use('wood').cyl(0.08, 3, sx * 2, 0, sz * 1.5, { seg: 6 });
          for (let i = 0; i < 8; i++) g.use('canvas', i % 2 ? '#a02a4a' : '#f0d8c0').grid(1, 4, (u, v) => [-2.2 + (i + u) * 0.55, 3.4 - v * 0.5 - Math.sin(v * PI) * 0.15, -2 + v * 3.8]);
          g.use('plank').box(4, 0.1, 3, 0, 2.9, 0); g.at(0, 0, 0, () => { P.table(g, { w: 3, d: 1 }); g.at(-1, 0, 0.8, () => P.crate(g)); g.at(1.2, 0, 0.9, () => P.barrel(g)); }); break;
        case 'stack': g.use('stone', STONE).box(it.w, 4, it.d, 0, 0, 0, { skip: 'b' }); g.use('trim').box(it.w + 0.3, 0.3, it.d + 0.3, 0, 4, 0); A.hip(g, it.w, it.d, 2.5, 4.3, { col: SLATE, over: 0.2 }); for (const s of [-1, 1]) g.at(s * it.w / 2, 0, 0, s * PI / 2, () => A.win(g, 0, 1.2, 1, 1.8, { glow: 0.6, mull: 0 })); break;
      }
    });
  }
  S.R.addWater({ kind: 'fountain', pos: [0, 0.65, -12], radius: 3.45, round: true, ground: () => 0.2 });
  S.emit('fountain', { pos: [0, 4.2, -12], height: 1.5 });
  // menagerie arch
  g.at(ZOO[0] - 6, 0, ZOO[1], -PI / 2, () => { for (const s of [-1, 1]) pier(g, s * 3.5, 0, 6, 1); g.use('iron', '#2e3a36').tube([[-3.5, 5, 0], [0, 6.8, 0], [3.5, 5, 0]], 0.12, { seg: 5 }); g.use('wood').box(5, 1.1, 0.1, 0, 5, 0); S.atlas.on(g, zooSign, 0, 5.55, 0.07, 4.8, 1); });
  const cd = S.make(d => ironLeaf(d, 3, 3.4)), cp = new THREE.Group(); cp.add(cd); S.prop('cagedoor', cp); cp.userData.set = v => { cd.rotation.y = -v * 1.8; };
  P.bunting(g, [ZOO[0] - 6, 5.5, ZOO[1] - 3.5], [ZOO[0] + 4, 4.5, ZOO[1] - 12], { sag: 1 }); P.bunting(g, [ZOO[0] - 6, 5.5, ZOO[1] + 3.5], [ZOO[0] + 4, 4.5, ZOO[1] + 12], { sag: 1 });

  // ------------------------------------------------------------ planting
  forest(S, [tree(S, 'oak', { seed: 2, h: 12 }), tree(S, 'oak', { seed: 5, h: 11, pal: PAL.deep[0] }), tree(S, 'oak', { seed: 9, h: 10, pal: ['#6a7a2a', '#8a8a30', '#5a6a24'] })], TREES.map(([x, z, a, s]) => [x, ground(x, z) - 0.3, z, a, s]), { cell: 70 });
  const cyp = S.newGeo({ seed: 3 }); cyp.use('bark').cyl(0.25, 1.5, 0, 0, 0, { seg: 6 });
  cyp.use('leaf', '#34502a').with({ uvK: 1.5 }, () => cyp.lathe([[0.3, 0.8], [1.1, 1.6], [1.35, 3.5], [1.2, 6], [0.8, 8.5], [0.35, 10.5], [0, 11.5]], 0, 0, 0, { seg: 12, ck: [0.6, 1.1], wob: (a, y) => Math.sin(a * 5 + y * 1.7) * 0.1 + Math.sin(a * 3 - y * 2.3) * 0.08 }));
  S.inst(cyp, CYPRESSES.map(([x, z], i) => [x, ground(x, z) - 0.2, z, i, 0.9 + (i % 3) * 0.12]));
  forest(S, [tree(S, 'oak', { seed: 12, h: 9 }), tree(S, 'apple', { seed: 4, h: 7, pal: PAL.autumn[2] })], GROVE.map(([x, z], i) => [x, -0.2, z, i, 1.1]));
  for (let i = 0; i < 40; i++) { const x = r.range(-60, 48), z = r.range(26, 84); if (Math.abs(x) < 8 || Math.abs(x - AVE) < 8 || Math.hypot(x + 6, z - 54) < 6) continue; bushes.push([x, ground(x, z) - 0.1, z, i, r.range(1, 1.8)]); }
  for (let z = -40; z < 80; z += 9) for (const s of [-1, 1]) if (Math.abs(z - WALLZ) > 5 && Math.abs(z - 2) > 6 && Math.abs(z + 20) > 4) bushes.push([AVE + s * 9, ground(AVE + s * 9, z), z, z, 1.3]);
  forest(S, [tree(S, 'bush', { seed: 1 }), tree(S, 'bush', { seed: 2, pal: ['#7a2a3a', '#9a3a4a', '#5a2a30'] })], bushes);
  const lawn = (x, z) => (paved(x, z) < 0.2 && dirt(x, z) < 0.3 && Math.abs(z - WALLZ) > 1.5 ? 1 : 0);
  cover(S, { bounds: [-60, -40, 48, 20], n: 7000, mask: lawn, size: 0.32, col: '#5a8a30', col2: '#8a9a3a' });
  cover(S, { bounds: [-60, 21, 48, 84], n: 7000, mask: lawn, size: 0.5, col: '#56782c', col2: '#8a8a3a', seed: 4 });
  cover(S, { bounds: [-40, 30, 48, 84], n: 500, kind: 'fern', mask: (x, z) => wood(x, z), size: 0.9, seed: 6 });
  const fl = []; for (let i = 0; i < 500 * S.lod; i++) { const a = r() * 6.28, d = r.range(9.5, 11); const x = Math.sin(a) * d, z = -12 + Math.cos(a) * d; if (lawn(x, z)) fl.push([x, 0, z, i, 1.5]); }
  for (let i = 0; i < 300 * S.lod; i++) { const x = r.range(-30, 30), z = r.range(-38, 18); if (lawn(x, z)) fl.push([x, 0, z, i, 1.3]); }
  flowers(S, fl, ['#e84a5a', '#f0c040', '#f0e0f0', '#c060c0']);
  const far = []; for (let i = 0; i < 220; i++) { const a = r() * 6.28, d = r.range(120, 300), x = Math.sin(a) * d, z = Math.cos(a) * d; if (z < -40 && Math.abs(x) < 120) continue; far.push([x, ground(x, z) - 3, z, i, r.range(1.5, 2.4)]); }
  farTrees(S, far, undefined, { r: 4.5, sy: 0.9, y: 8 });
  S.root.add(S.make(f => range(f, { r: 520, depth: 250, h: 140, y: 0, seed: 31, col: '#5a6a48', col2: '#8a7a88', peaks: 0.4 }), { shadow: false }));
  motes(S, { center: [0, 3, 30], size: [60, 6, 60], n: 150, col: '#ffd890', vel: [0.2, 0.05, 0.1], r: 0.03, sway: 1, k: 1 });
  S.wear(['leaves', 'petals', 'crack', 'moss'], [-26, -38, 26, 18], 30, { height: ground, size: [1.5, 3], ok: (x, z) => paved(x, z) > 0.7 }); S.wear(['straw', 'mud'], [ZOO[0] - 8, ZOO[1] - 10, ZOO[0] + 2, ZOO[1] + 10], 10, { height: ground }); S.wear(['leaves', 'crack', 'moss'], [AVE - 3, -40, AVE + 3, 70], 18, { height: ground, size: [1.5, 3] }); S.wear(['leaves', 'mud'], [-8, 24, 8, 56], 10, { height: ground, size: [2, 3.5] });
  return S.done({ ao: { bounds: [-60, -2, -64, 50, 20, 40], cell: 0.8 }, chunk: 60 });
}
