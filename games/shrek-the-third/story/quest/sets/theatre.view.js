import { Scene, THREE, loadModels, model, sharedGeo } from '../kit/scene.js';
import '../kit/things.js';
import { P } from '../kit/props.js';
import * as A from '../kit/arch.js';
import * as K from '../kit/craft.js';
import { shade } from '../kit/geo.js';
import { farCastle } from '../kit/land.js';
import { banner, fonts, notice } from '../kit/paint.js';
import { playbill, ogreShadow } from '../kit/art.js';
import { flames, halos, motes } from '../kit/glow.js';
import { rig, screen, toward, glowOf, v3, f1 } from '../kit/light.js';
import { cards, inlay } from '../kit/cards.js';
import { mass, mellow } from '../kit/mass.js';
import { heroes, surface, clad, split } from '../kit/hero.js';
import { GROUND as G, WING, HOUSE, BIG, TK, FALL, TOWER, CLAMK, TRAP, CATWALK, SEATS, seatY, LAYOUT, RESERVED, KEY } from './theatre.js';

const PI = Math.PI, RED = '#7a1a24', GOLD = '#d8a840', WOOD = '#5e4230', STONE = '#a89a88';
const BACK = -12.4, GANTRY = 21;   // the painted cloth and the beam it hangs from
const c3 = (c, k) => { const v = glowOf(c, k); return v3([v.x, v.y, v.z]); };

// Where the night show's light falls.
function nightRig(S) {
  const lamps = [];
  for (const x of [-9, -4.5, 0, 4.5, 9]) lamps.push({ pos: [x, 0.5, 7.4], color: '#ffa860', k: 0.45, r: 4.5 });
  lamps.push({ pos: [HOUSE[0] - 4, 3.5, HOUSE[1] + 6], color: '#ffc898', k: 0.3, r: 11 }, { pos: [0, 3, 13], color: '#ffb878', k: 0.2, r: 16 });
  for (const s of [-1, 1]) {
    lamps.push({ pos: [s * 20, 5, -3], color: '#ffa860', k: 0.7, r: 11 }, { pos: [s * 19, 3, 4], color: '#ffa860', k: 0.4, r: 8 });
    for (const z of [16, 30]) lamps.push({ pos: [s * 19.5, G + 2.5, z], color: '#ff9040', k: 0.9, r: 9 });
  }
  for (let i = 0; i < 5; i++) lamps.push({ pos: [-24 + i * 12, G + 4, 39], color: '#ffa050', k: 0.8, r: 10 });
  lamps.push({ pos: [CATWALK.x + 1, CATWALK.y + 3, 0], color: '#ffc890', k: 0.35, r: 9 });
  return rig(S, {
    key: 'theatre', lamps, uniforms: { uWash: new THREE.Vector3(1, 1, 1) }, head: 'uniform vec3 uWash;',
    body: `
      // the key covers the playing area and dies away upstage, overhead and beyond the wings
      float onStage = qBox(vW, vec3(-13.5, -.6, -10.5), vec3(13.5, 10., 8.2), 3.);
      float pool = qOval(vW.xz, vec2(0., 2.), vec2(12., 9.), .6);
      float up = 1. - smoothstep(7., 15., vW.y);
      float towerLit = qOval(vW.xz, vec2(${f1(TOWER[0])}, ${f1(TOWER[1])}), vec2(3.4), .3) * (1. - smoothstep(10., 15., vW.y));
      float gal = qBox(vW, vec3(-17., 8.5, -9.), vec3(-14., 12., 5.5), 1.5);
      qKey = max(max(onStage * mix(.45, 1., pool) * up, towerLit * .5), max(gal * .4, .08));
      // warm light thrown back off the boards and up from the footlights
      float low = 1. - smoothstep(0., 7., vW.y);
      qAdd += ${c3('#ffc088', 0.36)} * uWash * onStage * (.45 + .55 * pool) * (.5 + .5 * low) * (.55 + .45 * sat(qN.z * .6 + .5 - qN.y * .3));
      // cool wash over the scenery
      float back = smoothstep(-4., -11., vW.z) * (1. - smoothstep(14., 20., abs(vW.x)));
      qAdd += ${c3('#7a8cc0', 0.22)} * back * (.5 + .5 * sat(qN.z + .3));
      qAmb = mix(.85, mix(1., .75, sat(qN.y)), onStage);`,
  });
}

export async function build(ctx) {
  const S = new Scene(ctx, { seed: 77, kit: { grime: 0.35 } }), g = S.geo, r = S.r, v = S.variant, night = !v, empty = v === 'rehearsal', premiere = v === 'premiere';
  const hi = S.lod >= 1, lo = S.lod < 0.6;
  const L = night ? nightRig(S) : null;
  const [, , sky, nat, show, , props, shells, deckM, barkM] = await Promise.all([
    loadModels(ctx.R, 'stage'), fonts(),
    cards(S, 'stage-sky', { opaque: true, glow: night ? 0.42 : 0.12, keyK: night ? 0 : 0.8, bump: 0.3, rough: 0.95 }),
    cards(S, 'stage-flats', { glow: night ? 0.1 : 0.04, back: '#4a3a2c', sway: true, shadow: !night || hi, keyK: night ? 0.8 : 1 }),
    cards(S, 'stage-show', { glow: night ? 0.2 : 0.06, back: '#4a3a2c', shadow: true }),
    inlay(S, 'stage-floor', 0, 0.012, 3.3, 3.9, { tint: night ? [0.62, 0.6, 0.58] : [0.85, 0.84, 0.82], rough: 0.7 }),
    heroes(S, 'stageprops'), night ? heroes(S, 'clam', { glow: 1.2, coat: 0.3 }) : null,
    surface(S, 'deck', { vcol: true, grime: 0.3, carve: false, mul: night ? [0.7, 0.68, 0.66] : [0.9, 0.9, 0.88] }), surface(S, 'stump', { vcol: true, grime: 0.25, moss: 0.12, carve: false, scale: 1.2, mul: night ? [0.82, 0.8, 0.78] : 1 }),
  ]);
  const glowList = [];

  // ------------------------------------------------------------ courtyard
  g.use('cobble', '#8a7e70').with({ uvK: 1.2 }, () => g.quad([-70, G, 80], [70, G, 80], [70, G, -70], [-70, G, -70]));
  const yard = S.newGeo({ lod: Math.min(S.lod, 0.8) });
  for (const s of [-1, 1]) yard.at(s * 34, G, 8, -s * PI / 2, () => K.cloister(yard, 80, { col: STONE, h: 9, depth: 4, glow: night ? 1.2 : 0, n: 14 }));
  yard.at(0, G, -30, 0, () => K.cloister(yard, 70, { col: STONE, h: 10, depth: 4, glow: night ? 1 : 0, n: 12 }));
  yard.use('stone', shade(STONE, 0.8)).span(-40, G, 50, 40, G + 12, 52, { bev: 0 });
  for (const [x, z, h] of [[-40, 50, 26], [40, 50, 30], [-40, -36, 34], [40, -36, 28], [8, -44, 40]]) A.tower(yard, x, z, 5.5, h, { y: G, col: STONE, rcol: '#46527a', spire: 15, glow: night ? 0.5 : 0, face: Math.atan2(-x, -z) });
  // half-timbered houses crowd behind the stands
  for (let i = 0, x = -33; x < 33; i++) {
    const w = r.range(6, 8.5), fl = 3 + (i % 3 === 1 ? 1 : 0) - (i % 4 === 3 ? 1 : 0);
    yard.at(x + w / 2, G, 45 + r.range(-1, 1.5), PI + r.range(-0.06, 0.06), () => A.house(yard, w, 6, { floors: fl, cross: i % 2 === 0, glow: night ? 0.8 : 0.4, rcol: ['#6a4a40', '#4a5468', '#5a5048'][i % 3], roof: i % 2 ? 'slate' : 'tile', col: ['#c8b898', '#b8a888', '#c0a890'][i % 3], beam: '#3a281c' }));
    x += w + r.range(0.2, 1);
  }
  S.root.add(S.object(yard, { shadow: !night, chunk: 60, name: 'yard' }));
  S.root.add(S.make(f => farCastle(f, 30, 14, -170, 2.2, { wall: '#b8ac9c', roof: '#46527a' }), { shadow: false }));
  const ban = S.art('ban', 200, 500, banner(RED, GOLD, 'crown', { text: 'C' })), ban2 = S.art('ban2', 200, 500, banner('#3e2a5e', GOLD, 'C'));
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) g.at(s * 33.2, G, -6 + i * 11.4, -s * PI / 2, () => { g.use('iron').box(2.6, 0.08, 0.08, 0, 8.6, 0.3, { bev: 0 }); S.atlas.hang(g, i % 2 ? ban : ban2, 0, 8.6, 0.3, 2, 5, { ph: i, wind: 0.3 }); });
  for (const s of [-1, 1]) for (const z of [16, 30]) { const x = s * 19.5; g.at(x, G, z, () => P.brazier(g, { light: 0 })); glowList.push([x, G + 1.5, z, 2.6]); }

  // ------------------------------------------------------------ stage deck
  const DECK = '#8a7a58', deck = S.newGeo();
  // worn boards: paler where feet cross the middle, grimier toward the back and the wings
  deck.use('worn', '#808080').with({ vary: 0 }, () => deck.grid(lo ? 7 : 28, lo ? 5 : 20, (u, t) => {
    const x = -14 + u * 28, z = 8 - t * 20.5, mid = Math.max(0, 1 - Math.hypot(x / 11, (z - 2) / 8)), edge = Math.min(1, Math.max(0, (Math.abs(x) - 10) / 4) + Math.max(0, (-z - 7) / 5));
    const k = 0.47 + mid * 0.08 - edge * 0.12 + Math.sin(x * 0.7 + z * 1.3) * 0.015;
    return [x, 0, z, 1 - edge * 0.3, [k, k * 0.99, k * (0.97 - mid * 0.03)]];
  }));
  clad(S, deck, deckM, { shadow: false });
  for (const s of [-1, 1]) g.use('worn', '#6a5848').span(s * 14, -0.2, -12.5, s * WING, 0, 8, { bev: 0 });
  // carved front: a moulded lip, sun masks and a row of painted waves
  g.use('worn', '#3e2e26').with({ uvRot: true }, () => g.span(-WING, G, 7.7, WING, -0.1, 7.95, { bev: 0 }));
  for (const s of [-1, 1]) g.use('worn', '#3e2e26').span(s * WING - 0.1, G, -12.5, s * WING + 0.1, -0.2, 8, { bev: 0 });
  g.use('wood', '#6a4a30').sweep([[0, -0.32], [0.08, -0.28], [0.1, -0.2], [0.18, -0.14], [0.2, -0.04], [0.16, 0.005], [-0.1, 0.005]], [[-WING, 7.95], [WING, 7.95]]);
  for (const x of [-7, 0, 7]) g.put(model('stagemask'), x, G + 0.72, 8.08, 0, [1.15, 0.82, 1]);
  for (let x = -10.4; x <= 10.4; x += 1.3) if ([-7, 0, 7].every(m => Math.abs(m - x) > 2.4)) { g.use('wood', '#6a4a30').box(0.22, 1.3, 0.16, x, G, 8.02); }
  for (let x = -8.4; x <= 8.5; x += 4.2) show.add('waves', x, G - 0.05, 8.5, 0, { w: 4.6, h: 0.75, flip: Math.round(x) % 2 === 0, tint: 0.7 });
  for (const s of [-1, 1]) {
    g.at(s * 12, G, 12, () => {
      A.stairs(g, 3, 1.6, 4, { mat: 'wood', col: '#6a5040', n: 8 });
      for (const k of [-1, 1]) { g.use('wood', WOOD); K.hewn(g, [k * 1.55, 0, 0], [k * 1.55, 1.1, 0], 0.16); K.hewn(g, [k * 1.55, 1.6, -4], [k * 1.55, 2.7, -4], 0.16); K.hewn(g, [k * 1.55, 1, 0], [k * 1.55, 2.6, -4], 0.1, 0.12); }
    });
  }

  // ------------------------------------------------------------ open timber rigging
  // Scaffold towers flank the stage and carry an arched gantry; nothing closes the sky in.
  const towers = [[-17.2, -10.6, 3.6, GANTRY], [17.2, -10.6, 3.6, GANTRY], [-16.4, 6.6, 2.6, 13.5], [16.4, 6.6, 2.6, 13.5]];
  for (const [x, z, w, h] of towers) g.at(x, 0, z, () => K.scaffold(g, w, w * (z > 0 ? 0.8 : 1), h, { col: WOOD, levels: Math.round(h / 4.4), roof: z < 0 ? '#4a4050' : null, cross: hi }));
  const arch = (z, y0, rise, n = 12) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n * 2 - 1; return [t * 16, y0 + rise * (1 - t * t), z]; });
  const top = x => GANTRY + 0.4 + 2.6 * (1 - (x / 16) ** 2);
  K.truss(g, arch(-10.6, GANTRY + 0.4, 2.6, lo ? 6 : 12), 1.3, { col: WOOD, t: 0.36, wide: 1.2 });
  for (const s of [-1, 1]) { g.use('wood', WOOD); K.hewn(g, [s * 15.6, GANTRY - 5, -10.6], [s * 11, GANTRY + 0.6, -10.6], 0.3); K.hewn(g, [s * 15.6, GANTRY - 3, -10.6], [s * 13.2, GANTRY - 0.2, -10.6], 0.24); }
  // a lighter flying beam over the forestage for the cherubs' ropes
  for (const z of [-4.5, 3.5]) {
    g.use('wood', shade(WOOD, 0.8)); K.hewn(g, [-17, 20.3, z], [17, 20.3, z], 0.28, 0.36);
    for (const s of [-1, 1]) K.hewn(g, [s * 16.6, 20.3, -10.6], [s * 16.6, 20.3, 4], 0.3, 0.36);
  }
  for (const s of [-1, 1]) { g.use('wood', WOOD); K.hewn(g, [s * 16.6, 13.5, 6.6], [s * 16.6, 20.4, 3.8], 0.26); g.use('rope', '#8a7450').rope([s * 16.6, 20.3, 3.8], [s * 23.5, 0, 7.5], 0.03, 0.2); }
  // the wings are screened from the house by crags and hoardings
  for (const s of [-1, 1]) {
    g.put(model('crag0'), s * 20.5, G, 9.2, s * 0.4 + (s > 0 ? 2.6 : 0), [1.5, 1.45, 1.2]);
    g.put(model('crag1'), s * 25.5, G, 10.5, s * 1.3, [1.6, 1.5, 1.4]);
    g.put(model('crag2'), s * 16.2, G, 10.2, s * 2, [1.0, 1.0, 0.8]);
    g.put(model('crag1'), s * 27.5, G, 2, s, [1.8, 2.2, 1.8]);
    g.at(s * 21, 0, 7.6, () => K.hoarding(g, 6.5, 5, { ragged: 0.25, col: '#4a3a2e' }));
    g.at(s * (WING + 0.2), 0, -2.2, s * PI / 2, () => K.hoarding(g, 20.5, 7, { ragged: 0.15, col: '#4a3a2e' }));
    g.use('wood', WOOD); for (let z = -12; z <= 8; z += 5) { K.hewn(g, [s * 24.5, G, z], [s * 24.5, 9, z], 0.35); }
    K.hewn(g, [s * 24.5, 8.5, -12.5], [s * 24.5, 8.5, 8], 0.3, 0.35);
  }
  const D0 = (kind, x, y, z, yaw) => S.dress(kind, x, y, z, yaw, 1.2);
  // frame behind the cloth
  if (!empty) g.use('canvas', '#1c2030').span(-16.5, 0, BACK - 0.3, 16.5, 19, BACK - 0.1, { bev: 0 });
  else { // before the cloth goes up the courtyard shows through a rail fence
    for (let x = -15; x <= 15; x += 3) g.at(x, 0, -12.2, () => P.fence(g, 3, { h: 1.8 }));
    g.use('worn', '#5a4636').span(-WING, G, -12.6, WING, 0, -12.4, { bev: 0 });
    for (let i = 0; i < 9; i++) D0(['c_crates', 'c_lumber', 'barrel', 'c_sandbags', 'haybale'][i % 5], -14 + i * 3.5 + r(), G, -15 - r() * 4, r() * 3);
  }
  for (const s of [-1, 1]) g.at(s * 20.2, 0, -12.3, () => K.hoarding(g, 8, 8, { ragged: 0.2, col: '#40342a' }));
  // catwalk
  const C = CATWALK, cl = C.z1 - C.z0, cz = (C.z0 + C.z1) / 2;
  g.at(C.x, 0, cz, PI / 2, () => K.boards(g, -cl / 2, -1.2, cl / 2, 1.2, C.y, { col: '#6e5844', th: 0.1, w: 0.3 }));
  g.use('wood', WOOD);
  for (const s of [-1, 1]) {
    K.hewn(g, [C.x + s * 1.1, C.y - 0.25, C.z0], [C.x + s * 1.1, C.y - 0.25, C.z1], 0.2, 0.3);
    for (let z = C.z0; z <= C.z1 + 0.01; z += 2) {
      g.use('wood', WOOD).box(0.12, 1.1, 0.12, C.x + s * 1.2, C.y, z, { bev: 0.01 });
      if (z < C.z1 - 0.1) { g.use('rope', '#9a8058').rope([C.x + s * 1.2, C.y + 1.02, z], [C.x + s * 1.2, C.y + 1.02, z + 2], 0.03, 0.12, { n: 5 }); g.rope([C.x + s * 1.2, C.y + 0.55, z], [C.x + s * 1.2, C.y + 0.55, z + 2], 0.02, 0.1, { n: 4 }); }
      if (s < 0 && (z - C.z0) % 6 === 0) { g.use('wood', WOOD); K.hewn(g, [C.x - 1.2, 0, z], [C.x - 1.2, C.y, z], 0.28); K.hewn(g, [C.x - 1.2, C.y - 2.2, z], [C.x + 0.8, C.y - 0.3, z], 0.18); }
      if (s > 0 && (z - C.z0) % 4 === 0) g.use('rope', '#8a7450').tube([[C.x + 1.2, C.y + 1, z], [C.x + 1.2 - 1, 20.3, z]], 0.025, { seg: 3 });
    }
  }
  g.at(C.x - 1.4, 0, C.z0 + 1, PI / 2, () => P.ladder(g, C.y + 1));
  // a follow spot on the gallery that chapters can aim: ctl.gallery = [x,y,z] | actor id
  const galSrc = [C.x + 1.7, C.y + 1.1, C.z1 - 0.6];
  g.use('iron').beam([C.x + 1.1, C.y - 0.1, galSrc[2]], [galSrc[0], C.y - 0.05, galSrc[2]], 0.12);

  // ------------------------------------------------------------ painted scenery
  if (!empty) sky.add('all', 0, -0.3, BACK, 0, { w: 34, h: 19.2, bend: -1.2, seg: 16, rows: 4, foot: 0.8, top: 1, tint: night ? [0.9, 0.92, 1] : [1, 0.95, 0.9] });
  const MOON = [0.5, 12.6, premiere ? -2.5 : BACK + 1.5];
  if (!empty) {
    show.add('moon', ...MOON, 0, { h: 6.8, mid: true, glow: night ? 0.08 : 0.05, tint: night ? [0.6, 0.64, 0.85] : [0.9, 0.85, 0.85] });
    if (night) glowList.push([MOON[0], MOON[1], MOON[2] - 0.3, 9, '#1c2448']);
    g.use('rope', '#6a5a48'); for (const x of [-1.5, 1.5]) g.tube([[MOON[0] + x, MOON[1] + 2.5, MOON[2] - 0.05], [MOON[0] + x, premiere ? 20.3 : top(x), MOON[2] - 0.05]], 0.02, { seg: 3 });
  }

  // banks of cloud cut-outs rising to either side of the moon; before the premiere they fill the whole opening
  const CL = ['cloud0', 'cloud1', 'cloud2', 'cloud3'];
  const bank = (list, full) => {
    const rows = lo ? 8 : full ? 10 : 12, step = (lo ? 3.4 : 2.6) * (full ? 1.3 : 1);
    for (let j = 0; j < rows; j++) {
      const t = j / (rows - 1), y = (full ? 1.2 : 5.5) + t * (full ? 16.5 : 12.5);
      for (let x = -16.5 + (j % 2) * step / 2; x <= 16.5; x += step) {
        const ax = Math.abs(x + r.range(-0.6, 0.6)), lump = Math.sin(t * 9 + (x > 0 ? 2 : 0)) * 1.3, edge = full ? 0 : 2.8 + t * t * 5 + t * 4 + lump + (x > 0 ? 1 : 0);
        const crest = full ? 0.42 + Math.min(0.6, Math.max(0, ax - 2) / 14) - Math.max(0, ax - 13) / 12 : 1.05 - Math.max(0, ax - 13) / 8;
        if (ax < edge || t > crest + r.range(-0.1, 0.1)) continue;
        const w = (full ? r.range(4.5, 8.5) : r.range(3.8, 6.8)) * (lo ? 1.25 : 1) * (1 - t * 0.2), z = (full ? -2.2 : BACK + 1.7) + (1 - t) * (full ? 3 : 1.8) + r() * (full ? 0.9 : 0.3);
        const k = (0.6 + 0.4 * t) * r.range(0.85, 1.05) * (full ? 0.8 + 0.3 * (0.5 + 0.5 * Math.sin(x * 0.45 + t * 7)) : 1);
        list.push({ k: r.pick(CL), x: x + r.range(-1, 1), y: y + r.range(-0.7, 0.7), z, yaw: r.range(-0.25, 0.25), w, mid: true, flip: r() < 0.5, round: 0.5, seg: 2, rows: 2,
          tint: night ? [k * 0.74, k * 0.78, k * 0.95] : [k * 1.05, k * 0.84, k * 0.6], foot: night ? 0.6 : 0.42, top: night ? 1.1 : 1.15, glow: night ? 0.1 : 0.03, sway: 0.06, hang: true, roll: r.range(-0.12, 0.12), both: true });
      }
    }
    return list;
  };
  const hang = list => { g.use('rope', night ? '#4a4450' : '#7a6448'); for (const c of list) for (const s of [r.range(-0.2, 0.2)]) { const x = c.x + s * c.w; g.tube([[x, c.y + c.w * 0.12, c.z - 0.04], [x, premiere ? 20.3 : top(Math.max(-16, Math.min(16, x))) - 1.2, c.z - 0.04]], 0.018, { seg: 3 }); } };
  if (!empty) { const clouds = bank([], premiere); nat.list.push(...clouds); hang(clouds); }
  if (premiere) { // battens for the wall of clouds, and a backing so nothing shows through
    g.use('wood', shade(WOOD, 0.8)); for (const z of [-2.2, -0.5]) K.hewn(g, [-17, 20.3, z], [17, 20.3, z], 0.24, 0.3);
    g.use('canvas', '#8a7460').extrude([[-15, 0], [15, 0], [15, 13], [11, 16], [3, 7.5], [-3, 7.5], [-11, 16], [-15, 13]], 0.1, 0, 0, -2.4, { bev: 0 });
  }

  // standing flats, each propped from behind
  const flat = (set, k, x, z, h, a = 0, o = {}) => {
    const { y = 0, prop = true, ...rest } = o;
    set.add(k, x, y - 0.05, z, a, { h, foot: 0.6, top: 1.05, flip: r() < 0.5, ...rest });
    if (prop && !lo && h > 2.5) g.at(x, y, z, a, () => { g.use('wood', '#5a4634').beam([0, 0, -1.1], [0, Math.min(3, h * 0.5), -0.06], 0.08, 0.08, { bev: 0 }); g.box(0.1, 0.08, 1.2, 0, 0, -0.6, { bev: 0 }); });
  };
  const dimT = k => (night ? [k * 0.95, k * 0.97, k] : k);
  if (night) {
    // ground rows along the back
    for (let i = 0; i < 4; i++) show.add('hills', -12 + i * 8, -0.2, BACK + 1.3 + (i % 2) * 0.15, 0, { w: 10, h: 3.2, flip: i % 2 === 1, tint: dimT(0.7), foot: 0.6 });
    flat(show, 'rocks', -3.2, -11.2, 7.5, 0.1, { tint: dimT(0.75), flip: false });
    for (const [k, x, z, h, a] of [['oak', 3.6, -11.3, 7, -0.1], ['deadtree', -0.2, -10.9, 6.5, 0.15], ['deadtree', -13.2, -10.8, 8.5, 0.4], ['oak', -6.4, -11.4, 6, 0.2], ['deadtree', 6.2, -11.2, 8, -0.3], ['oak', 14, -11, 8, -0.5], ['deadtree', 1.6, -10.6, 4.2, 0]]) flat(nat, k, x, z, h, a, { tint: dimT(0.8) });
    for (let i = 0; i < (lo ? 8 : 16); i++) { const x = -14 + (i + r()) * 28 / (lo ? 8 : 16); flat(nat, r.pick(['agave', 'swords', 'fern', 'reeds', 'swords']), x, -10.5 + r() * 0.5, r.range(1.4, 2.6), r.range(-0.3, 0.3), { tint: dimT(r.range(0.7, 0.95)) }); }
  }
  // legs masking the wings, leaving the ways on at z = -1.5 and 4
  if (night) for (const s of [-1, 1]) for (const [z, k, h] of [[-8.6, 'oak', 8], [-5.2, 'deadtree', 7.5], [1.3, 'deadtree', 6.5], [5.6, 'oak', 6]]) {
    const x = s * (z > 0 ? 14.9 : 14.4);
    flat(nat, k, x, z, h, -s * 0.75, { tint: dimT(0.75), w: h * 0.6 });
    flat(nat, r.pick(['swords', 'agave', 'fern']), x - s * 0.5, z + 0.5, r.range(1.8, 2.6), -s * 0.6, { tint: dimT(0.8) });
    if (z < 0) g.at(s * 17.6, 0, z - 0.4, () => P.curtain(g, 2.6, 8, { col: '#1e1a24', folds: 6, depth: 0.15 }));
  }

  // the stump house under its willow
  { const trunk = S.newGeo(), rest = S.newGeo(); split(model('swamphouse'), 'bark', trunk, rest);
    for (const b of rest.bufs.values()) { let n = 0; const I = b.i.a; for (let t = 0; t < b.i.n; t += 3) if (b.p.a[I[t] * 3 + 1] < 6) { I[n++] = I[t]; I[n++] = I[t + 1]; I[n++] = I[t + 2]; } b.i.n = n; } // the crown stays open under the fronds
    const t2 = S.newGeo(); t2.put(trunk, HOUSE[0], 0, HOUSE[1], HOUSE[2], BIG); clad(S, t2, barkM); g.put(rest, HOUSE[0], 0, HOUSE[1], HOUSE[2], BIG); }
  g.at(HOUSE[0], 0, HOUSE[1], HOUSE[2], () => {
    // broad mantles of fronds: a pair over the shoulders and a crown on top, layered front to back
    const mantle = (x, y, z, w, yaw, k = 1, flip = false, tilt = 0) => nat.on(g, 'drape', x, y, z, { yaw, w, h: w * 0.4, bend: w * 0.14, seg: lo ? 4 : 10, flip, tint: dimT(k), foot: 0.72, top: 1.08, sway: 0.04, hang: true, tilt, both: true });
    mantle(0, 3.2, -3.0, 12, 0, 0.7, true);
    mantle(-3.4, 2.8, -0.3, 9, -0.35, 0.88, false, -0.15); mantle(3.5, 2.7, -0.1, 9.4, 0.35, 0.92, true, -0.15);
    mantle(-3.9, 2.9, -1.6, 8, -1.3, 0.78, true); mantle(4.0, 2.8, -1.5, 8, 1.3, 0.78);
    mantle(-1.2, 4.5, -2.6, 11, 0.1, 0.72, true); mantle(-1.1, 4.7, -1.0, 11.5, 0, 0.9, false, -0.1); mantle(-1.0, 4.9, 0.7, 9.5, 0.05, 1, true, -0.2);
    mantle(-4.0, 4.7, -1.2, 7.5, -1.4, 0.8); mantle(1.8, 4.7, -1.2, 7.5, 1.4, 0.8, true);
    g.use('leaf', '#3e4224').with({ occ: 0.4, flags: 8 }, () => g.blob(2.6, -1.2, 6.6, -1.0, { sy: 0.45, det: 2, soft: 1, amp: 0.3 }));
    mantle(-1.3, 4.2, 0.2, 8, 0.7, 0.8, false, -0.3); mantle(-1.1, 4.2, 0.0, 8, -0.7, 0.8, true, -0.3);
    if (!lo) { mantle(-2.3, 3.0, 1.7, 5, -0.5, 1, true, -0.2); mantle(2.5, 2.9, 1.8, 5.2, 0.5, 1, false, -0.2); mantle(-0.6, 3.9, 1.6, 6, 0, 0.95, false, -0.25); }
    for (const [k, a, d, h] of [['swords', 0.75, 3.8, 2.4], ['agave', -0.8, 3.9, 2.1], ['reeds', 1.15, 4.1, 2.7], ['fern', -1.2, 4.0, 1.9], ['swords', -1.6, 4.4, 2.5], ['reeds', -0.6, 4.4, 1.5], ['fern', 0.58, 4.5, 1.2], ['agave', 1.7, 4.2, 2.3]]) nat.on(g, k, Math.sin(a) * d, -0.05, Math.cos(a) * d, { yaw: a * 0.6, h, flip: a < 0, foot: 0.55, tint: dimT(0.95) });
  }, BIG);
  // scrub at the tower's foot, kept off the line it falls along
  if (night) for (const [k, a, d, h] of [['fern', -1.3, 3.0, 1.8], ['deadtree', -2.2, 3.4, 6], ['agave', -0.75, 2.9, 1.3], ['swords', 2.6, 3.2, 2.2]]) flat(nat, k, TOWER[0] + Math.sin(a) * d, TOWER[1] + Math.cos(a) * d, h, a * 0.5 + 0.3, { tint: dimT(0.85), prop: false });

  // run-time flats for the musical
  const FL = { waves: [9, 3], tree: [4, 6], dunes: [8, 4], deer: [2, 2], hills: [12, 4], rocks: [8, 8], griffin: [2.6, 2.6], cactus: [1.4, 1.75], sun: [5, 5], wave: [2.2, 1.75] };
  const ART = { tree: [nat, 'oak'] };
  for (const k of Object.keys(FL)) S.maker('flat_' + k, p => {
    const [w, h] = FL[k], s = p.data.s || 1, [set, name] = ART[k] || [show, k], grp = new THREE.Group(), q = set.ratio(name);
    // keep the painting's proportions inside the old footprint, stretching wide strips a little
    let H = h * s, W = H * q; if (W > w * s * 1.25) { W = w * s * 1.25; H = Math.max(W / q, Math.min(H, W / q * 1.5)); }
    grp.add(set.piece(name, { w: W, h: H, flip: !!p.data.flip, foot: 0.7, tint: night ? (k === 'dunes' || k === 'sun' ? 0.6 : 0.8) : 1, glow: night ? 0.06 : 0 }));
    return grp;
  });
  // Falling bakes for the catch game.
  const bakes = {};
  S.maker('drop', p => { const k = p.data.drop; bakes[k] ||= S.object(sharedGeo(k)); const o = bakes[k].clone(), grp = new THREE.Group(); o.scale.setScalar(k === 'cake' ? 1 : 1.6); grp.add(o); return grp; });
  // giant ogre shadow thrown on the backdrop: ctl.shade 0..1
  const shadeC = document.createElement('canvas'); shadeC.width = shadeC.height = 256; ogreShadow(shadeC.getContext('2d'), 256, 256);
  const shadeT = new THREE.CanvasTexture(shadeC), shadeM = new THREE.MeshBasicMaterial({ map: shadeT, transparent: true, opacity: 0, depthWrite: false, color: 0x000000, fog: false });
  const shadeO = new THREE.Mesh(new THREE.PlaneGeometry(12, 12).translate(0, 6, 0), shadeM); shadeO.position.set(TRAP[0] - 1, 0, -8.5); shadeO.renderOrder = 3; shadeO.visible = false; S.root.add(shadeO); S.trash.push(shadeT, shadeM, shadeO.geometry);
  const glowC = document.createElement('canvas'); glowC.width = glowC.height = 128; { const c = glowC.getContext('2d'), gr = c.createRadialGradient(64, 64, 4, 64, 64, 64); gr.addColorStop(0, 'rgba(255,170,80,1)'); gr.addColorStop(0.6, 'rgba(255,110,40,0.6)'); gr.addColorStop(1, 'rgba(255,80,20,0)'); c.fillStyle = gr; c.fillRect(0, 0, 128, 128); }
  const glowT = new THREE.CanvasTexture(glowC), glowM = new THREE.MeshBasicMaterial({ map: glowT, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(20, 20).translate(0, 5, -0.2), glowM); halo.renderOrder = 2; shadeO.add(halo); S.trash.push(glowT, glowM, halo.geometry);

  // ------------------------------------------------------------ moving parts
  const part = (id, ...kids) => { const grp = new THREE.Group(); grp.add(...kids); return S.prop(id, grp); };
  // Weathered stone for the night show, so the pale tower does not glare under the lamps.
  const toned = (name, k) => { const t = S.newGeo().stamp(model(name)); for (const b of t.bufs.values()) for (let i = 0; i < b.c.n; i += 4) if (b.c.a[i + 3] && !b.m.a[i + 1]) for (let j = 0; j < 3; j++) b.c.a[i + j] *= k[j]; return t; };
  const sized = (name, k) => { const o = S.object(night && name === 'stagetower' ? toned(name, [0.8, 0.76, 0.72]) : model(name)); o.scale.setScalar(k); const w = new THREE.Group(); w.add(o); return w; };
  // state topples the tower along FALL, twisting so its window ends up facing the house.
  const tilt = new THREE.Group(), body = sized('stagetower', TK); tilt.rotation.order = 'YXZ'; tilt.rotation.y = FALL - TOWER[2]; body.rotation.y = TOWER[2] - FALL; tilt.add(body);
  // rubble left where it stood
  const rubble = S.make(c => { for (let i = 0; i < 26; i++) { const a = i * 2.4, d = 1 + (i % 7) * 0.45; c.use('trim', i % 2 ? '#a89a84' : '#9e917e').box(0.5 + (i % 3) * 0.25, 0.4, 0.45, Math.sin(a) * d, i < 6 ? 0.35 : 0, Math.cos(a) * d, { ry: i, rz: (i % 3 - 1) * 0.3 }); } });
  rubble.position.set(TOWER[0], 0, TOWER[1]); rubble.visible = false; S.root.add(rubble);
  part('tower', tilt).userData.set = s => { tilt.rotation.x = s * 1.5; tilt.position.y = s * 1.35 * TK; body.rotation.y = (TOWER[2] - FALL) * (1 - s) - 1.6 * s; rubble.visible = s > 0.9; };
  const leaf = new THREE.Group(), dl = props.object('swampdoor'); dl.scale.setScalar(BIG); leaf.add(dl); part('swampdoor', leaf).userData.set = s => { leaf.rotation.x = s * 1.5; };
  // The "curtain" is a wall of cloud flats that flies out and parts to either side.
  const halves = [-1, 1].map(s => {
    const list = [], rows = lo ? 6 : 8, per = lo ? 4 : 5;
    for (let j = 0; j < rows; j++) for (let i = 0; i < per; i++) {
      const w = 16 / per * 1.7, k = 0.7 + 0.3 * j / rows;
      list.push({ k: CL[(i + j) % 4], x: -s * (i + 0.3 + (j % 2) * 0.4) * 14 / per, y: 1.2 + j * 13 / rows, z: (rows - j) * 0.08 + i * 0.01, yaw: 0, w, mid: true, flip: (i + j) % 2 === 0, round: 0.5, seg: 2, rows: 2, tint: [k * 0.8, k * 0.84, k], foot: 0.7, top: 1.1, glow: 0.15 });
    }
    const h = nat.mesh(list, { shadow: false }); h.position.x = s * 14; return h;
  });
  part('curtain', ...halves).userData.set = s => { halves.forEach((h, i) => { const d = i ? 1 : -1; h.position.set(d * (14 + s * 6), s * 16, 0); h.scale.set(1 - s * 0.5, 1, 1); h.visible = s < 0.98; }); };
  const lids = [-1, 1].map(s => { const l = S.make(c => { for (let i = 0; i < 5; i++) c.use('wood', shade(DECK, 0.9 + (i % 2) * 0.1)).box(0.29, 0.05, 3, -s * (0.15 + i * 0.3), 0, 0, { bev: 0.005 }); c.use('iron', '#3a3a3e'); for (const z of [-1, 1]) c.box(1.2, 0.012, 0.08, -s * 0.65, 0.05, z, { bev: 0 }); }); l.position.x = s * 1.5; l.userData.s = s; return l; });
  const hole = S.make(c => c.use('dark').box(3, 0.03, 3, 0, 0, 0, { bev: 0 }));
  part('trap', hole, ...lids).userData.set = s => { for (const l of lids) { l.rotation.z = -l.userData.s * s * 1.7; l.visible = s > 0.01; } hole.visible = s > 0.01; };
  // a faint seam marks the trap while it is shut
  g.use('dark'); for (const s of [-1, 1]) { g.box(3, 0.004, 0.025, TRAP[0], 0, TRAP[1] + s * 1.5, { bev: 0 }); g.box(0.025, 0.004, 3, TRAP[0] + s * 1.5, 0, TRAP[1], { bev: 0 }); }
  if (shells) {
    const lid = shells.object('clamlid'); lid.position.set(0, 1.3, -1.6);
    // a velvet backing closes the gap between the halves while the shell stands open
    const web = S.make(c => c.with({ mat: 'velvet', col: '#3e4a90', glow: 0.12 }, () => c.grid(16, 4, (u, t) => { const q = u * 2 - 1, w = 1.6 + 1.25 * Math.sqrt(t), k = 0.5 + 0.5 * t; return [q * w, 0.8 + t * 1.0, -1.6 + 0.12 + q * q * 0.3 * t, k, [0.2 + 0.12 * t, 0.24 + 0.12 * t, 0.5 + 0.15 * t]]; })));
    const shell = new THREE.Group(); shell.scale.setScalar(CLAMK); shell.add(shells.object('clambase'), lid, web);
    part('clam', shell).userData.set = s => { lid.rotation.x = -s * 1.5; web.visible = s > 0.5; web.scale.y = Math.min(1, s); };
  }

  // ------------------------------------------------------------ wings
  const D = (kind, x, z, yaw = 0, s = 1, y = 0) => S.dress(kind, x, y, z, yaw, s);
  for (const it of LAYOUT.items) {
    if (it.kind === 'clutter') { if (!D('c_crates', it.x, it.z, it.yaw, 1.2)) g.at(it.x, 0, it.z, it.yaw, () => P.clutter(g, { k: 1 })); D('barrel', it.x + 1.2, it.z + 0.6, 1); }
    else if (it.kind === 'desk') g.at(it.x, 0, it.z, it.yaw, () => { P.table(g, { w: 1.6, d: 0.8, h: 0.9 }); g.at(-0.4, 0.9, 0, () => P.lantern(g, { always: true, light: false })); g.at(0.3, 0.9, 0, () => P.books(g)); });
    else if (props.has(it.kind)) props.put(it.kind, it.x, 0, it.z, it.yaw);
    else g.put(model(it.kind), it.x, 0, it.z, it.yaw);
  }
  for (const s of [-1, 1]) {
    // pin rail with its lines and counterweights
    g.use('wood', WOOD).box(0.2, 0.2, 16, s * 23.6, 1.2, -2);
    for (let i = 0; i < 14; i++) { const z = -9.5 + i * 1.1; g.use('rope', '#8a7450').tube([[s * 23.5, 1.3, z], [s * 23.5, 12, z]], 0.02, { seg: 3 }); g.use('wood').cyl(0.03, 0.4, s * 23.6, 1.1, z, { seg: 5 }); if (i % 3 === 0) g.at(s * 23.3, 3 + (i % 4), z, () => P.sandbag(g), 1.5); if (i % 4 === 1) g.at(s * 23.2, 0, z + 0.3, () => K.coil(g)); }
    g.use('wood', WOOD).box(0.3, 0.3, 20, s * 23.6, 12, -2);
    for (const z of [-11, -1, 7]) K.hewn(g, [s * 23.8, 0, z], [s * 23.8, 12.3, z], 0.3);
    g.at(s * 20, 6, -3, () => { g.use('rope').tube([[0, 0.5, 0], [0, 14, 0]], 0.02); P.lantern(g, { always: true, light: false }); });
    glowList.push([s * 20, 6.2, -3, 1.6]);
    D('c_sandbags', s * 22.8, -4.5 * (s > 0 ? 2 : 1.8), s); D('c_trunk', s * 21.5, 6.3, PI + 0.2); D('c_paint', s * 18.5, -11.3, 0.4); D('c_lumber', s * 23, s > 0 ? -2.5 : 4.5, PI / 2);
    D('c_costumes', s * 22.6, s > 0 ? 4 : -4, -s * PI / 2); D('weapon_rack', s * 20, -11.5, 0); D('c_broom', s * 23.4, 6.5, 1); D('stool', s * 18.6, 6.4, 0);
  }
  D('chest', 22.5, -9, -PI / 2); D('c_papers', 19.2, 4.4, 1);
  const cue = S.art('cue', 256, 320, notice('CUES', '1. Lights\n2. Cherubs\n3. Clam\n4. Ogre\n5. Applause\n(mandatory)', { bsize: 0.08 }));
  S.atlas.rect(cue, 23.95, 2.2, 4.5, 1, 1.25, -PI / 2);
  if (empty) { // building work in progress
    for (const [x, z, a] of [[-1, -9.6, 0.2], [13, 5.5, -0.6], [-13, -3.5, 0.5]]) g.at(x, 0, z, a, () => { g.rot(-0.2, 0, 0, () => P.ladder(g, 5)); });
    for (const [x, z] of [[-12.5, -1], [12.5, -1], [3, -9.8], [-6, -10]]) { if (!D('c_paint', x, z, x)) g.at(x, 0, z, x, () => P.bucket(g)); D('c_planks', x + 1, z - 0.3, z); }
    D('c_lumber', -5, -10.2, 0.2); D('c_tools', 6, -9.8, 1); D('c_handcart', 13, 2.5, 2);
    // a rail fence and spare flats waiting to go up
    for (const [x, z, a] of [[-4, -10.3, 0.1], [-1, -10.4, -0.05]]) g.at(x, 0, z, a, () => P.fence(g, 3));
    flat(show, 'waves', -20, -10, 1.8, 0.3); flat(show, 'dunes', 20, -9.8, 2.2, -0.3);
  }

  // ------------------------------------------------------------ orchestra and audience
  g.use('worn', '#4a3a30').box(16, 0.06, 3.5, 0, G, 11.75, { bev: 0 });
  g.at(0, G, 13.5, () => { K.hoarding(g, 16.4, 1, { col: '#4e3428', bw: 0.5 }); g.use('wood', '#6a4a30').box(16.6, 0.1, 0.3, 0, 1, 0); });
  for (const s of [-1, 1]) g.at(s * 8.1, G, 11.75, s * PI / 2, () => K.hoarding(g, 3.5, 1, { col: '#4e3428', bw: 0.5 }));
  for (let i = 0; i < 6; i++) g.put(model('stand'), -6 + i * 2.4, G, 11.6, PI);
  g.put(model('timpani'), -7, G, 10.6); g.put(model('timpani'), -5.8, G, 10.5, 0, 0.85); g.put(model('harp'), 7, G, 10.7, 0.5);
  const seats = [], far = [], pens = [], stands = S.newGeo({ lod: Math.min(S.lod, 0.5) });
  const gap = lo ? 0.9 : 0.75, near = lo ? 3 : hi ? 6 : 4;
  for (const s of [-1, 1]) {
    for (let i = 0; i < SEATS.rows; i++) {
      const z = SEATS.z0 + i * SEATS.gap, y = seatY(i), w = SEATS.x1 - SEATS.x0, cx = s * (SEATS.x0 + w / 2);
      if (i) stands.use('worn', '#4a3a2e').box(w, y - G, SEATS.gap, cx, G, z, { bev: 0, skip: 'b' });
      stands.use('wood', '#6a4a32').box(w - 0.2, 0.08, 0.45, cx, y + 0.4, z + 0.1, { bev: 0 }); stands.box(w - 0.2, 0.3, 0.06, cx, y + 0.65, z + 0.38, { bev: 0 });
      stands.use('wood', WOOD); for (let x = SEATS.x0 + 0.3; x < SEATS.x1; x += 3) stands.box(0.1, 1, 0.4, s * x, y, z + 0.15, { bev: 0 });
      for (let x = SEATS.x0 + 0.5; x < SEATS.x1 - 0.3; x += gap) if (r() < 0.95 && !RESERVED.some(m => Math.abs(m[0] - s * x) < 0.55 && Math.abs(m[2] - z) < 0.5)) (i < near ? seats : far).push([s * (x + r.range(-0.08, 0.08)), y, z + 0.1, PI + r.range(-0.15, 0.15) + s * x * 0.012]);
    }
    // steeper galleries behind, packed for the show
    const extra = lo ? 4 : 7;
    for (let i = 0; i < extra; i++) {
      const z = SEATS.z0 + SEATS.rows * SEATS.gap + i * 1.15, y = seatY(SEATS.rows) + 0.3 + i * 0.6, x0 = 3.2, x1 = 26, w = x1 - x0, cx = s * (x0 + w / 2);
      stands.use('worn', '#40322a').box(w, y - G, 1.15, cx, G, z, { bev: 0, skip: 'b' });
      stands.use('wood', '#5e4230').box(w, 0.08, 0.4, cx, y + 0.4, z + 0.1, { bev: 0 });
      for (let x = x0 + 0.5; x < x1; x += gap * 1.05) if (r() < 0.92) far.push([s * x, y, z + 0.1, PI + r.range(-0.15, 0.15) + s * x * 0.012]);
    }
    // side pens for standing groundlings
    for (let i = 0; i < 4; i++) stands.at(s * (18 + i * 0.01), G, 18 + i * 3.6, PI / 2, () => P.fence(stands, 3.6));
    for (let i = 0; i < (lo ? 30 : 70); i++) { const x = s * r.range(20.5, 29), z = r.range(17.5, 31); if (Math.hypot(x - s * 19.5, z - 30) > 1.5) pens.push([x, G, z, Math.atan2(-x, -z)]); }
  }
  S.root.add(S.object(stands, { shadow: false, name: 'stands' }));
  g.use('carpet', '#5a1a24').box(3, 0.03, 30, 0, G, 28.5, { bev: 0 });
  const bill = S.art('bill', 400, 560, playbill);
  for (const s of [-1, 1]) g.at(s * 21, G, 14, () => { g.use('wood').box(1.8, 2.4, 0.1, 0, 0.6, 0); for (const x of [-0.8, 0.8]) g.box(0.1, 3, 0.1, x, 0, -0.1); S.atlas.on(g, bill, 0, 1.8, 0.06, 1.6, 2.24); });
  // strings of lanterns over the house
  if (!empty) for (const s of [-1, 1]) for (const [a, b] of [[[s * 17, 12, 8], [s * 30, 8, 30]], [[s * 30, 8, 30], [s * 4, 9, 42]]]) {
    g.use('rope', '#3a3030').rope(a, b, 0.02, 2.5);
    const n = lo ? 6 : 12; for (let i = 1; i < n; i++) { const t = i / n, p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 10 * t * (1 - t) - 0.15, a[2] + (b[2] - a[2]) * t]; g.use('lamp', i % 3 ? '#ffb060' : '#ff8050').ball(0.14, ...p, { rows: 3, seg: 6 }); if (night) glowList.push([...p, 0.9]); }
  }

  // ------------------------------------------------------------ light
  const foot = [];
  for (let x = -9; x <= 9; x += 3) { g.put(model('footlight'), x, 0, 7.75, 0, 1.1); foot.push([x, 0.22, 7.7, 0.7, '#ffa050']); }
  const wash = [];
  if (night) {
    screen(S, { bounds: [-60, -50, 60, 70], dir: toward(KEY.el, KEY.az), cell: 1.5, lit: (x, z) => Math.abs(x) < 15 && z > -13 && z < 9.5 });
    // a soft cross light from the other tower and a low warm kick from the footlights
    wash.push(S.light([13, 9, 9], { type: 'spot', target: [-1, 0.5, 0], angle: 0.6, color: '#ffc890', intensity: 45, range: 40, priority: 2 }));
    wash.push(S.light([0, 1.2, 9.5], { color: '#ffb070', intensity: 9, range: 14, priority: 1, glow: 0 }));
    wash.push(S.light([-2, 7, -9.5], { type: 'spot', target: [0, 1.5, 3], angle: 0.7, color: '#90a4e8', intensity: 22, range: 30, priority: 1.5 }));
    S.light([C.x + 2.5, C.y + 3, 1], { color: '#ffd0a0', intensity: 18, range: 10, priority: 0.5, glow: 0.3 });
    for (const s of [-1, 1]) S.light([s * 20, 5.5, -2], { color: '#ffb070', intensity: 40, range: 14, priority: 0.5, flicker: 'candle' });
    S.light([0, 5, 10], { type: 'spot', target: [0, -1, 22], angle: 1.0, color: '#e0a070', intensity: 28, range: 40, priority: 0.6 });
  } else S.light([0, 6, 8], { color: '#ffc890', intensity: 25, range: 24, priority: 1, glow: 0 });
  const lamps = halos(S, [...glowList, ...(night ? foot : [])], { k: night ? 0.55 : 0.2 });
  // follow spots: ctl.spot = [x,y,z] | actor id, ctl.spot2 likewise
  const spots = ['spot', 'spot2', 'gallery'].map((key, i) => {
    const src = i === 2 ? galSrc : [i ? 15.6 : -15.6, 14.8, 6.4], L2 = S.light(src, { type: 'spot', target: [0, 0, 0], angle: i === 2 ? 0.13 : 0.1, color: '#ffd8a8', intensity: i === 2 ? 200 : 85, range: 50, beam: i === 2 ? 0.5 : 0.2, priority: 3 });
    const head = S.add(S.object(model('spotlight')), ...src); if (i === 2) { head.rotation.y = PI / 2; head.scale.setScalar(0.7); } else g.use('iron').cyl(0.08, 0.6, src[0], 13.5, src[2], { seg: 6 });
    L2.set({ visible: false });
    return { key, L: L2, head, at: new THREE.Vector3(0, 0, 0), on: false };
  });
  const flares = flames(S, [-6, -3, 0, 3, 6, 9].map(x => [x - 1.5, 0, TRAP[1] - 3, 1.6]), { k: 2.5 }); flares.level(0);
  const flareL = S.light([TRAP[0], 2, TRAP[1] - 2], { color: '#ff8030', intensity: 60, range: 20, flicker: 'fire' }); flareL.level(0);
  const petals = motes(S, { center: [0, 6, 0], size: [26, 12, 14], n: 300, col: '#ff4060', col2: '#ff90a0', vel: [0.2, -1.2, 0], r: 0.07, sway: 0.6, add: false, leaf: true, k: 1, twinkle: 0 }); petals.visible = false;
  if (night) motes(S, { center: [0, 5, 0], size: [26, 10, 16], n: 90, col: '#ffd8a0', vel: [0.05, 0.05, 0], r: 0.02, sway: 1, k: 0.6 });

  const crowd = empty ? null : mellow(S.crowd('audience', seats, 'sit', { seed: 4, staySeated: true, shadows: false, colors2: ['#6a5c48', '#3a2e26', '#5a5040', '#4a5040'] }), night ? 0.8 : 1);
  const throng = empty ? null : mass(S, far, { k: 0.9 }), ground = empty ? null : mass(S, pens, { k: 0.9, seated: false, seed: 8 });
  // Villains massed along the back of the stage for the finale: ctl.horde = crowd anim.
  const hordeSpots = [];
  for (let i = 0; i < 44; i++) { const row = i % 3, x = -13 + (Math.floor(i / 3) / 14) * 26 + row * 0.6 + r.range(-0.3, 0.3), z = -9.3 + row * 1.5 + r.range(-0.3, 0.3); if (Math.hypot(x + 9, z + 6.5) < 3.4 || Math.hypot(x - HOUSE[0], z - HOUSE[1]) < 4.6) continue; hordeSpots.push([x, 0, z, Math.atan2(-x * 0.5, 6 - z)]); }
  for (const s of [-1, 1]) for (let i = 0; i < 8; i++) hordeSpots.push([s * (11.5 + (i % 2) * 1.4), 0, -2.5 + Math.floor(i / 2) * 1.8 + (i % 2) * 0.8, -s * 1.3]);
  let horde = null;
  const fl = S.ease('flares', 0, 6), dim = S.ease('dim', 0, 3), sh = S.ease('shade', 0, 2.5), tmp = new THREE.Vector3(); let washCol = '';
  const offRose = (x, z) => Math.hypot(x - 1.5, z + 2.5) > 3.2 && Math.hypot(x, z - 3.3) > 4.5;
  S.wear(['scuff', 'mark', 'dust', 'scuff'], [-12, -8, 12, 6.5], 18, { y: 0, opacity: 0.5, ok: offRose });
  S.wear(['splat', 'papers', 'scuff', 'dust'], [-23, -10, 23, 6], 16, { y: 0, opacity: 0.45, ok: x => Math.abs(x) > 15.5 });
  S.wear(['crack', 'stain', 'moss', 'straw'], [-32, 10, 32, 40], 24, { y: -1.6, size: [2, 4], ok: (x, z) => Math.abs(x) > 18 || (z < 14 && Math.abs(x) > 9) });
  if (empty) S.wear(['splat', 'scuff', 'papers'], [-10, -9, 10, 6], 10, { y: 0, opacity: 0.7, ok: offRose });
  return S.done({ ao: { bounds: [-26, -2, -14, 26, 22, 14], cell: 0.6 }, chunk: 50, update(dt, gm) {
    const c = S.ctl;
    if (crowd) { crowd.go?.(c.crowd || 'sit'); crowd.object.visible = throng.object.visible = ground.object.visible = !c.empty; const ex = /cheer|boo|laugh/.test(c.crowd || '') ? 1 : c.crowd === 'clap' ? 0.25 : 0; throng.excite(ex); ground.excite(ex); }
    for (const s of spots) {
      const t = c[s.key], a = typeof t === 'string' ? gm.actor(t) : null, p = a ? a.chest : Array.isArray(t) ? t : null;
      if (!!p !== s.on) { s.on = !!p; s.L.set({ visible: s.on }); if (p) s.at.fromArray(p); }
      if (p) { s.at.lerp(tmp.fromArray(p), c.snapSpot ? 1 : 1 - Math.exp(-dt * 8)); s.L.set({ target: s.at.toArray(), color: c[s.key + 'Col'] || '#ffd8a8' }); s.head.lookAt(s.at);
        // ease off on near targets such as the tower window, so the pool keeps one brightness
        if (s.key !== 'gallery') s.L.level(Math.min(1, (s.head.position.distanceTo(s.at) / 21) ** 2) * (s.at.y > 4 ? 0.6 : 1)); }
    }
    const f = fl(dt); flares.level(f); flareL.level(f);
    const dm = dim(dt), d = 1 - dm * 0.8; for (const l of wash) l.level(d);
    if (night) { lamps.level(0.55 * (1 - dm * 0.5)); L.set(1, 1, 1 - dm * 0.7); L.u.uQ.value.w = 1 - dm * 0.4; }
    if ((c.wash || '') !== washCol) {
      washCol = c.wash || ''; if (wash[0]) wash[0].set({ color: '#' + new THREE.Color('#ffc890').lerp(new THREE.Color(washCol || '#ffc890'), 0.55).getHexString() });
      if (L) { const k = new THREE.Color(washCol || '#ffffff'); L.u.uWash.value.set(0.75 + k.r * 0.25 + (washCol ? k.r * 0.3 : 0), 0.75 + k.g * 0.25 + (washCol ? k.g * 0.3 : 0), 0.75 + k.b * 0.25 + (washCol ? k.b * 0.6 : 0)); }
    }
    const k = sh(dt); shadeO.visible = k > 0.01; if (shadeO.visible) { shadeM.opacity = Math.min(0.9, k * 1.5); glowM.opacity = Math.min(0.8, k * 1.5); shadeO.scale.setScalar(0.3 + k * 0.7); }
    if (c.horde && !horde) horde = S.crowd('villains', hordeSpots, c.horde, { seed: 9, k: lo ? 0.6 : 1, shadows: false });
    if (horde) { horde.object.visible = !!c.horde; if (c.horde) horde.go?.(c.horde); }
    petals.visible = !!c.petals;
  } });
}
