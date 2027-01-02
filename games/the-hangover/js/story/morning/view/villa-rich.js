// The villa furnished from the authored packs built by tests/the-hangover/morning/art2.
// Same plan as villa.js: living room x -7..7, z -5..5 behind north glass; foyer south; Doug's room west; second bedroom and bath east.
import * as F from '../arch/furn.js';
import { door } from '../arch/models.js';
import * as D from '../arch/dress.js';
import * as T from '../arch/cloth.js';
import { surf, sheet, preload, picture, backdrop } from '../arch/surf.js';
import { framed, screen, rug, shade, sheer, drapery, panel, slats, drifts, loose, wash, porcelain } from '../arch/fit.js';
import * as Fl from '../arch/flora.js';
import { VILLA } from '../arch/cells-villa.js';
import { MESS } from '../arch/cells-mess.js';

const PI = Math.PI, H = 3.6;

export async function rich(k, { V, variant, def }) {
  const wreck = variant === 'wrecked' || variant === 'night' || !!def.env?.wrecked, night = k.night;
  const view = `morning/art/view_${night ? 'night' : 'day'}`;
  await Promise.all([preload(k, ['morning/tex/veneer', 'morning/tex/floor', 'morning/tex/slab', 'morning/art/villa', 'morning/art/onyx', view, ...(wreck ? ['morning/art/mess'] : [])]), Fl.preloadFlora(k, 'leaf')]);
  const r = k.rand, A = sheet(k, 'morning/art/villa', VILLA), X = wreck ? sheet(k, 'morning/art/mess', MESS) : null;
  const wear = wreck ? 0.7 : 0.3;

  const M = {
    floor: surf(k, 'morning/tex/floor', { tile: 2.4, rough: 0.14, spread: 0.25, kind: 'polish', wear, dirt: wear * 0.6, avg: '#a89c8c', imperfections: 0.8 }),
    inlay: k.m('marble_dark', '#2a2624'),
    wood: surf(k, 'morning/tex/veneer', { tile: 2.4, rough: 0.38, spread: 0.5, relief: 0.008, kind: 'wood', wear, dirt: 0.3, avg: '#4a3024', color: '#d8ccc4' }),
    wood2: surf(k, 'morning/tex/veneer', { tile: 2.0, rough: 0.34, spread: 0.5, relief: 0.008, kind: 'wood', wear, dirt: 0.3, avg: '#5a3424', color: '#ffd0b0' }),
    dark: k.m('wood_dark', '#2a1a12', { coat: 0.3 }), white: k.m('plaster', '#d8d2c8'), ceil: k.m('plaster', '#d4cec4'),
    plaster: k.m('plaster', '#cfc6b8'), carpet: k.m('carpet_plush', '#857868'),
    chrome: k.m('chrome'), bronze: k.m('brushed_metal', '#5a4636'), brass: k.m('brass', '#b08a50'),
    drape: drapery(k, '#5e554c'),
    sheer: sheer(k, night ? '#8a8478' : '#f4f0e8', night ? { opacity: 0.35, glow: 0.05 } : { opacity: 0.5, glow: 0.55, glowColor: '#f4f2ee' }),
    strip: k.glow('#fff0dc', night ? 2.4 : 1.3),
    onyx: picture(k, 'morning/art/onyx', { rough: 0.15, glow: night ? 1.0 : 0.32, color: '#6a5448', kind: 'polish', avg: '#b06030' }),
  };
  k.slots2 = { lacquer: k.m('lacquer', '#0c0c0e', { rough: 0.12, coat: 1 }), shade: shade(k, '#ffdcb0', night ? 1.8 : 0.35), drape: M.drape, sheer: M.sheer, ceramic: porcelain(k), brass: M.brass, glass: k.glass('#d0dce0', 0.22) };
  k.packOpts = { 'assets/morning/villa': { avg: '#7a7068', dirt: wear * 0.5, wear: wear * 0.5 }, 'assets/morning/wreck': { avg: '#8a8078', dirt: 0.4 } };

  // ------------------------------------------------------------ shell
  const floor = k.add(k.object(() => { k.floor(M.floor, -7, -5, 7, 5); k.floor(M.floor, -1.5, 5, 1.5, 10.2); }));
  if (floor.children[0]) floor.children[0].userData.hg_mirror = { normal: [0, 1, 0], auto: true };
  for (const [x0, z0, x1, z1] of [[-6.4, -4.4, 6.4, -4.32], [-6.4, 4.32, 6.4, 4.4], [-6.4, -4.4, -6.32, 4.4], [6.32, -4.4, 6.4, 4.4], [-1.1, 5, -1.04, 10], [1.04, 5, 1.1, 10]]) k.floor(M.inlay, x0, z0, x1, z1, 0.003);
  rug(k, A, 'rug', 5.6, 4.6, 0, 0.5, 0, { edge: '#6a6054' });
  D.wearFloor(k, -7, -5, 7, 5, wreck ? 0.9 : 0.5, { max: wreck ? 14 : 4 });

  k.room(M.wood, -7, -5, 7, 5, H, { base: M.dark, bh: 0.12, frame: M.dark, fw: 0.14, t: 0.1, fo: { d: 0.2 }, skip: 'n', doors: [{ side: 's', at: 0, w: 3, h: 3 }, { side: 'w', at: 1.5, w: 1.4, h: 2.5 }, { side: 'e', at: 2.5, w: 1.4, h: 2.5 }, { side: 'e', at: -2.5, w: 1.4, h: 2.5 }] });

  // a dropped perimeter soffit with a hidden cove around a tray over the seating
  k.in('ceil', () => {
    k.floor(M.ceil, -7, -5, 7, 5, H, true);
    const y = H - 0.35, ix = 4.6, iz = 3.2;
    k.span(M.white, -7, y, -5, 7, H, -iz, 0); k.span(M.white, -7, y, iz, 7, H, 5, 0); k.span(M.white, -7, y, -iz, -ix, H, iz, 0); k.span(M.white, ix, y, -iz, 7, H, iz, 0);
    const cove = k.glow('#ffdcb4', night ? 2.2 : 0.5);
    for (const [x, z, ry, L] of [[0, -iz, 0, ix * 2], [0, iz, PI, ix * 2], [-ix, 0, PI / 2, iz * 2], [ix, 0, -PI / 2, iz * 2]]) k.at(x, 0, z, ry, () => {
      k.box(M.white, L, 0.08, 0.15, 0, y, 0.075, 0.01);
      k.box(cove, L, 0.02, 0.04, 0, y + 0.08, 0.03, 0);
      if (night) k.atlas.halo(0, H - 0.01, 0.7, L, 1.4, '#ffc890', 0.14, 0, -PI / 2, 13);
    });
    for (const x of [-1.6, 1.6]) k.box(M.white, 0.3, 0.16, iz * 2, x, H - 0.16, 0, 0.015);
    const dl = (x, z) => F.downlight(k, x, y, z, '#fff0dc', night ? 3 : 1.5);
    for (const x of [-5.8, -3.6, -1.2, 1.2, 3.6, 5.8]) for (const z of [-4.1, 4.1]) dl(x, z);
    for (const x of [-5.8, 5.8]) for (const z of [-1.8, 0, 1.8]) dl(x, z);
    D.diffuser(k, -3, H, -2.2, 0.5); D.smoke(k, 3, H, 2.2);
  });

  // north glass
  k.box(M.dark, 14, 0.1, 0.3, 0, 0, -5.1); k.box(M.white, 14.4, 0.45, 0.6, 0, H - 0.45, -5.0);
  k.at(0, 0, -5.15, 0, () => k.glazing(14, H - 0.5, 0, 0.1, 0, { n: 8, frame: M.bronze, t: 0.07, glass: k.glass('#8aa0b0', night ? 0.1 : 0.06) }));
  // dark pier split by a recessed slot of light
  const pier = (x, z, w, d, ry = 0) => k.at(x, 0, z, ry, () => {
    const s = 0.09, side = (w - s) / 2;
    for (const q of [-1, 1]) k.box(M.dark, side, H, d, q * (s / 2 + side / 2), 0, 0, 0.012);
    k.box(M.dark, s, H, d - 0.06, 0, 0, -0.03, 0);
    k.box(M.strip, s - 0.02, H - 0.5, 0.01, 0, 0.1, d / 2 - 0.05, 0);
    wash(k, 0, 1.7, d / 2 + 0.01, 0.7, 3.6, '#ffe8cc', night ? 0.1 : 0.04, 14);
  });
  for (const x of [-3.5, 3.5]) pier(x, -4.85, 0.56, 0.4);
  const cur = (x, z, w = 1.2, ry = 0, h = 3.15) => k.piece('vcurtain', x, 0.01, z, ry, {}, [w / 1.2, h / 3.1, 1]);
  const shr = (x, z, w = 1.6, ry = 0, h = 3.15) => k.piece('vsheer', x, 0.01, z, ry, {}, [w / 1.6, h / 3.1, 1]);
  for (const s of [-1, 1]) {
    cur(s * 6.4, -4.82, 1.2);
    cur(s * 2.85, -4.9, 0.8); cur(s * 4.15, -4.9, 0.8, PI);
    if (!(wreck && s > 0)) shr(s * 5.1, -5.0, 1.5);
    if (!wreck) shr(s * 1.9, -5.0, 1.2);
  }
  for (const s of [-1, 1]) pier(s * 1.9, 4.88, 0.5, 0.24, PI);
  for (const [x, z, ry] of [[-6.9, 3.0, PI / 2], [6.9, 1.25, -PI / 2], [6.9, -4.0, -PI / 2]]) pier(x, z, 0.5, 0.2, ry);

  // foyer
  k.room(M.wood2, -1.5, 5.2, 1.5, 10, 3.2, { skip: 'n', base: M.dark, frame: M.dark, t: 0.1, fo: { d: 0.2 }, ceil: M.ceil, doors: [{ side: 's', at: 0, w: 1.8, h: 2.6 }] });
  k.box(M.dark, 3, 0.3, 0.24, 0, 3.0, 5.1);
  for (const s of ['w', 'e']) for (const z of [6.3, 8.9]) k.on(s, s === 'w' ? -1.5 : 1.5, z, () => { k.box(M.dark, 0.16, 2.6, 0.03, 0, 0.3, 0.015); k.box(M.strip, 0.08, 2.5, 0.02, 0, 0.35, 0.03, 0); wash(k, 0, 1.6, 0.045, 0.8, 3, '#ffe8cc', night ? 0.1 : 0.05, 14); });
  k.on('w', -1.5, 7.6, () => framed(k, A, 'art0', 1.1, 1.4, 0, 1.65, { frame: M.brass, t: 0.025, sub: [0.1, 0, 0.9, 1] }));
  k.on('e', 1.5, 7.6, () => framed(k, A, 'art2', 1.1, 1.4, 0, 1.65, { frame: M.brass, t: 0.025, sub: [0.1, 0, 0.9, 1] }));
  for (const z of [6.2, 7.6, 9]) F.downlight(k, 0, 3.2, z);
  const paper = k.m('wallpaper', '#cfc6b4');
  k.room(paper, -2, 10.2, 2, 13, 3, { skip: 'n', floor: k.m('carpet', '#5a4a3a'), ceil: M.ceil });
  k.span(paper, -2, 0, 10.2, -0.9, 3, 10.25); k.span(paper, 0.9, 0, 10.2, 2, 3, 10.25);
  k.on('s', 13, 0, () => framed(k, A, 'art1', 1.2, 0.9, 0, 1.6, { sub: [0, 0.12, 1, 0.88] }));
  for (const s of [-1, 1]) { k.piece('vvase2', s * 1.2, 0, 9.6, 0, {}, 2.2); Fl.grow(k, 'bird', s * 1.2, 0.8, 9.6, 0.6); }

  // ------------------------------------------------------------ living room
  k.stand(wreck ? 'vsofa_mess' : 'vsofa', -3.2, 0.5, PI / 2);
  k.stand(wreck ? 'vsofa_torn' : 'vsofa', 3.2, 0.5, -PI / 2);
  k.stand('vctable', 0, 0.5, 0);
  k.stand('vstable', -3.2, -1.55); k.stand('vstable', 3.2, 2.55);
  const lamp = (x, y, z, power = 0, s = 1) => { k.piece('vlamp', x, y, z, 0, {}, s); if (power && night) k.light([x, y + 0.55 * s, z], '#ffd0a0', power, 6, { pri: 14, glow: 0.4 }); };
  lamp(-3.2, 0.6, -1.55, 7, 1.1);
  if (!wreck) lamp(3.2, 0.6, 2.55, 7, 1.1);
  // sensor tray for the almonds
  k.box(M.chrome, 0.3, 0.012, 0.22, 0.5, 0.462, 0.6, 0.004); k.box(k.glow(wreck ? '#ff3020' : '#40ff80', 2), 0.02, 0.005, 0.02, 0.62, 0.474, 0.68, 0);

  k.stand('vpiano', -5, -3.55, 0); k.stand('vpbench', -5, -2.15, 0);
  k.piece('vpendant', 0, H + 0.3, 0.5, 0, { shade: shade(k, '#ffe6c8', night ? 1.6 : 0.2) }, [1.1, 0.9, 1.1]);

  // console and mirror
  k.stand('vconsole', -3.3, 4.72, PI);
  k.on('s', 5, -3.3, () => F.mirror(k, 1.5, 1.1, 0, 1.75, { frame: M.bronze }));
  k.piece('vbooks', -3.7, 0.19, 4.72, 0.2); k.piece('vbrass', -2.9, 0.19, 4.72, 0);
  if (!wreck) { Fl.vase(k, -3.9, 0.85, 4.72, 1, { orchid: true }); k.piece('vhorse', -2.75, 0.85, 4.72, PI + 0.4, {}, 0.8); k.piece('vtray', -3.3, 0.85, 4.74, 0.1, {}, 0.8); }
  else { k.piece('vhorse', -2.7, 0.85, 4.75, 2.2, {}, 0.8); k.piece('vvase', -3.8, 0.95, 4.7, -1.3, {}, 1, PI / 2); }

  // television over a credenza
  k.on('s', 5, 3.25, () => {
    k.box(M.inlay, 2.2, 2.9, 0.05, 0, 0.1, 0.025, 0.01);
    screen(k, A, 'tv', 1.8, 0, 1.75, { z: 0.04, on: night || wreck, tilt: wreck ? -0.13 : 0, glow: night ? 1.0 : 0.7 });
  });
  k.stand('vcredenza', 3.25, 4.72, PI, {}, [0.8, 0.75, 0.9]);
  k.piece('vlion', 2.6, 0.64, 4.72, PI - 0.3); k.piece('vbooks', 3.3, 0.64, 4.72, 0.3);
  if (!wreck) k.piece('vvase', 3.95, 0.64, 4.75);

  // closet
  k.span(M.dark, -6.8, 0, 4.8, -4.8, 2.5, 5); k.span(M.dark, -6.8, 0, 4.0, -6.7, 2.5, 4.8); k.span(M.dark, -4.9, 0, 4.0, -4.8, 2.5, 4.8); k.span(M.dark, -6.8, 2.3, 4.0, -4.8, H - 0.35, 5);
  k.span(M.wood, -6.7, 0, 4.05, -4.9, 0.55, 4.8); k.span(k.m('wood_light', '#8a6a4a'), -6.7, 0.55, 4.78, -4.9, 2.3, 4.8, 0);
  k.rod(M.chrome, [-6.7, 2.0, 4.45], [-4.9, 2.0, 4.45], 0.015);
  for (const x of [-6.55, -6.4, -5.1]) k.piece('suit', x, 2.0, 4.45, PI / 2, { cloth: k.c(x < -6 ? '#2a2e3a' : '#8a8070', 'cloth') }, 0.9);
  k.box(k.glow('#ffe0b0', 1.5), 1.2, 0.02, 0.05, -5.8, 2.27, 4.3, 0);

  // Backlit onyx in a dark surround, in a wall frame.
  const onyx = (w, y0, y1, x = 0) => {
    k.box(M.dark, w + 0.2, y1 - y0 + 0.2, 0.06, x, y0 - 0.1, 0.03, 0.01);
    const n = Math.max(1, Math.round(w / 1.3)), pw = w / n;
    for (let i = 0; i < n; i++) panel(k, M.onyx, pw - 0.012, y1 - y0, x - w / 2 + pw * (i + 0.5), y0, 0.065, 0, i % 2 ? [1, 0.1, 0.3, 1] : [0, 0, 0.7, 0.9]);
    wash(k, x, (y0 + y1) / 2, 0.075, w * 1.5, (y1 - y0) * 1.4, '#ff8a30', night ? 0.12 : 0.04);
  };
  // Glass shelves of bottles hung in front of a wall.
  const bottleWall = (w, x, ys, o = {}) => {
    for (const s of [-1, 1]) k.box(M.bronze, 0.025, ys[ys.length - 1] - ys[0] + 0.5, 0.025, x + s * w / 2, ys[0] - 0.05, 0.33, 0);
    ys.forEach((y, j) => {
      k.box(k.glass('#c8d8d0', 0.3), w, 0.015, 0.26, x, y - 0.015, 0.2, 0); k.box(M.bronze, w, 0.02, 0.02, x, y - 0.02, 0.33, 0);
      if (night || o.glow) k.box(k.glow('#ffc080', night ? 1.6 : 0.6), w - 0.05, 0.008, 0.02, x, y - 0.03, 0.1, 0);
      const n = Math.max(1, Math.round(w / 1.15));
      for (let i = 0; i < n; i++) {
        if (o.thin && (i + j) % 3 === 2) { for (let b = 0; b < 3; b++) loose(k, 'vbot' + r.int(0, 6), x - w / 2 + w * (i + 0.2 + b * 0.3) / n, y, 0.2); continue; }
        k.piece('vbotrow', x - w / 2 + w * (i + 0.5) / n, y, 0.2, 0, {}, [w / n / 1.18 * ((i + j) % 2 ? -1 : 1), 1, 1]);
      }
    });
  };
  const iced = (x, y, z) => { k.piece('vbucket', x, y, z); k.piece('vbot0', x, y + 0.1, z, r() * 6, {}, 1, 0.28); };
  // the west feature wall behind the statue
  k.on('w', -7, -1.0, () => {
    onyx(2.6, 0.5, 3.0);
    slats(k, M.dark, 1.42, 1.72, 0, H - 0.35, { pitch: 0.075 }); slats(k, M.dark, -1.72, -1.42, 0, H - 0.35, { pitch: 0.075 });
  });
  k.on('w', -7, 3.75, () => framed(k, A, 'art3', 0.7, 1.0, 0, 1.7, { mat: true, sub: [0.15, 0, 0.85, 1] }));
  // bottle library on the east wall
  k.on('e', 7, -0.4, () => {
    k.box(M.dark, 2.4, 3.1, 0.04, 0, 0, 0.02);
    k.at(0, 0, 0.03, 0, () => onyx(2.0, 1.0, 2.85));
    k.piece('vcredenza', 0, 0, 0.27, 0, { tint: '#c8a890' }, [0.88, 1, 0.9]);
    k.at(0, 0, 0.05, 0, () => bottleWall(1.9, 0, [1.4, 1.9, 2.4], { thin: wreck }));
    iced(0.7, 0.85, 0.3);
    if (wreck) { k.piece('wpyramid', -0.6, 0.85, 0.3, 0); loose(k, 'vbot2', 0.0, 0.85, 0.3, true); k.piece('vglass', 0.35, 0.85, 0.38); loose(k, 'vbot4', 0.2, 0.85, 0.2); }
    else for (let i = 0; i < 5; i++) k.piece('vflute', -0.6 + i * 0.12, 0.85, 0.25 + (i % 2) * 0.1);
  });

  // bar in the south-east corner. Its top stays clear in the middle and at the west end for later scenes.
  k.at(5.65, 0, 5, PI, () => {
    onyx(2.4, 1.05, 3.0);
    k.box(M.dark, 2.5, 0.95, 0.32, 0, 0, 0.16); k.box(M.inlay, 2.5, 0.04, 0.36, 0, 0.95, 0.18);
    bottleWall(2.3, 0, [1.5, 2.0, 2.5], { thin: wreck, glow: true });
    k.piece('vbar', 0.05, 0, 0.8);
    k.box(k.glow('#ffb060', night ? 2 : 0.7), 2.3, 0.015, 0.02, 0.05, 1.01, 1.1, 0);
    iced(-0.9, 1.1, 0.75);
    for (let i = 0; i < 3; i++) k.piece('vglass', -0.6 + i * 0.12, 1.1, 0.66 + (i % 2) * 0.1);
    if (wreck) { loose(k, 'vbot3', -0.25, 1.1, 0.6); loose(k, 'vbot6', 0.6, 1.1, 0.6); k.piece('wcards', -0.6, 1.1, 0.9, 0, {}, 0.5); }
    else { k.piece('vbot2', 0.7, 1.1, 0.7); k.piece('vbot3', 0.82, 1.1, 0.75); }
  });
  if (!wreck) { k.stand('vstool', 5.0, 3.72, 0.1); k.stand('vstool', 6.2, 3.72, -0.1); }

  Fl.potted(k, 'fig', 6.45, -4.45, 1.15);
  Fl.potted(k, 'areca', -6.5, -4.5, 1.1);
  if (!wreck) {
    Fl.vase(k, -0.3, 0.462, 0.25, 1.1);
    k.piece('vbooks', 0.15, 0.462, 0.95, 0.3); k.piece('vtray', -0.4, 0.462, 0.9, 1.4);
    Fl.vase(k, -5.45, 0.98, -3.0, 0.8, { orchid: true });
  }

  // ------------------------------------------------------------ bedrooms
  const bedO = { base: M.dark, frame: M.dark, ceil: M.ceil, floor: M.carpet, t: 0.1 };
  k.room(M.plaster, -13, -2, -7.2, 5, 3.2, { ...bedO, w: M.wood, doors: [{ side: 'e', at: 1.5, w: 1.4, h: 2.5 }, { side: 'n', at: -10.2, w: 3.6, y0: 0.3, h: 2.8 }] });
  k.floor(M.inlay, -7.2, 0.8, -7, 2.2); k.floor(M.inlay, 7, 1.8, 7.2, 3.2); k.floor(M.inlay, 7, -3.2, 7.2, -1.8);
  k.at(-10.2, 0, -2.1, 0, () => {
    k.glazing(3.6, 2.5, 0, 0.3, 0, { n: 3, frame: M.bronze });
    k.box(M.white, 5.6, 0.15, 0.4, 0.1, 3.05, 0.3);
    for (const s of [-1, 1]) { cur(s * 2.0, 0.32, 0.9, 0, 3.05); if (!(wreck && s > 0)) shr(s * 1.35, 0.22, 0.9, 0, 3.05); }
  });
  const bedroom = (x, z, ry, bed) => k.at(x, 0, z, ry, () => {
    k.piece('vhead', 0, 0, 0, 0);
    for (const s of [-1, 1]) { k.box(M.dark, 0.2, 2.2, 0.1, s * 2.4, 0.5, 0.05); k.box(M.strip, 0.1, 2.0, 0.04, s * 2.4, 0.6, 0.11, 0); wash(k, s * 2.4, 1.6, 0.14, 0.9, 2.8, '#ffe0c0', night ? 0.12 : 0.04, 14); }
    k.stand(bed, 0, 1.4, 0);
    for (const s of [-1, 1]) { k.stand('vnstand', s * 1.6, 0.4, 0); if (bed !== 'vbedframe' || s < 0) lamp(s * 1.6, 0.6, 0.36, s < 0 ? 6 : 0, 0.95); }
  });
  bedroom(-13, 1.5, PI / 2, wreck ? 'vbedframe' : 'vbed');
  k.stand('vdresser', -7.5, 3.8, -PI / 2, {}, [0.9, 1, 1]);
  k.on('e', -7.2, 3.8, () => screen(k, A, 'tv', 1.3, 0, 1.75, { on: night }));
  k.stand('vclub', -8.2, -1.1, -0.7, {}, 0.95);
  k.on('s', 5, -10.5, () => framed(k, A, 'art1', 2.2, 1.2, 0, 1.7, { sub: [0, 0.22, 1, 0.77] }));
  if (!wreck) Fl.vase(k, -7.5, 0.87, 3.3, 0.9);
  k.piece('vbust', -7.5, 0.87, 4.35, -PI / 2 - 0.3, {}, 0.8);

  k.room(M.plaster, 7.2, 0.2, 13, 6, 3.2, { ...bedO, e: M.wood2, doors: [{ side: 'w', at: 2.5, w: 1.4, h: 2.5 }] });
  bedroom(13, 3.4, -PI / 2, wreck ? 'vbed_mess' : 'vbed');
  k.stand('vdresser', 9.6, 5.72, PI, {}, [0.9, 1, 1]);
  k.on('s', 6, 9.6, () => screen(k, A, 'tv', 1.3, 0, 1.75, { on: false }));
  k.on('n', 0.2, 9.3, () => framed(k, A, 'art0', 1.8, 1.1, 0, 1.7, { sub: [0, 0.2, 1, 0.8], tilt: wreck ? 0.06 : 0 }));
  k.piece('vbrass', 10.2, 0.87, 5.72);

  // ------------------------------------------------------------ bathroom
  // The middle of the floor (x 7.4..10.8, z -3.6..-1.2) stays clear for the tiger.
  const slab = surf(k, 'morning/tex/slab', { tile: 2.4, rough: 0.3, spread: 0.5, relief: 0.006, kind: 'stone', wear: 0.3, dirt: 0.3, avg: '#8c8278' });
  const deck = k.m('marble', '#b8b0a4');
  k.room(slab, 7.2, -5, 12, -0.2, 3.2, { t: 0.1, frame: M.dark, ceil: M.ceil, base: M.inlay, bh: 0.1, floor: surf(k, 'morning/tex/floor', { tile: 1.6, rough: 0.3, spread: 0.3, kind: 'stone', wear: 0.4, dirt: 0.4, avg: '#9a9288', color: '#e8e4e0' }), doors: [{ side: 'w', at: -2.5, w: 1.4, h: 2.5 }] });
  k.box(deck, 1.15, 0.16, 2.5, 11.42, 0, -3.65, 0.02); k.box(M.inlay, 0.02, 0.04, 2.5, 10.845, 0, -3.65, 0);
  k.piece('vtub', 11.4, 0.16, -3.65, PI, {}, [0.95, 0.95, 1.0]);
  k.tube(M.chrome, [[11.9, 0.16, -3.0], [11.9, 1.0, -3.0], [11.85, 1.08, -3.0], [11.68, 1.02, -3.0]], 0.016, { smooth: 10, seg: 8 });
  const pane = picture(k, view, { rough: 0.3, glow: night ? 1.2 : 1.6, color: '#202020', kind: 'none' });
  k.on('e', 12, -3.3, () => {
    k.box(M.inlay, 2.5, 1.9, 0.04, 0, 0.95, 0.02, 0.01);
    panel(k, pane, 2.3, 1.7, 0, 1.05, 0.045, 0, [0.15, 0.1, 0.9, 1]);
    k.glazing(2.3, 1.7, 0, 1.05, 0.07, { frame: M.bronze, glass: false, n: 3, t: 0.05 });
    k.box(deck, 2.6, 0.05, 0.16, 0, 0.93, 0.08, 0.01);
    for (const s of [-1, 1]) F.sconce(k, s * 1.5, 1.9, { k: night ? 1.8 : 1.2 });
    D.pumpBottle(k, -0.9, 0.98, 0.11, '#6a4a2a'); D.jar(k, -0.78, 0.98, 0.11, '#d8d0c0', 0.7); F.candle(k, 0.85, 0.98, 0.11, 0.12); F.candle(k, 0.95, 0.98, 0.11, 0.08);
  });
  T.rolled(k, 11.2, 0.16, -2.52, 0, { band: '#8a7a66' }); T.rolled(k, 11.2, 0.16, -2.66, 0.05, { band: '#8a7a66' }); F.candle(k, 11.75, 0.16, -2.55, 0.14); D.pumpBottle(k, 11.0, 0.16, -4.78, '#3a4a44');
  k.on('s', -0.2, 9, () => {
    F.counter(k, 2.4, 0, { body: M.wood, top: deck, h: 0.85, d: 0.62, handle: M.brass });
    k.box(deck, 2.4, 0.25, 0.02, 0, 0.85, 0.01, 0);
    for (const s of [-0.6, 0.6]) k.piece('vbasin', s, 0.85, 0.36);
    F.mirror(k, 2.3, 1.1, 0, 1.85, { frame: M.bronze }); k.box(M.strip, 2.3, 0.05, 0.05, 0, 2.5, 0.05, 0);
    k.piece('vtowels', 0, 0.85, 0.36, 0.1);
    D.pumpBottle(k, -1.05, 0.85, 0.15, '#6a4a2a'); D.pumpBottle(k, 1.05, 0.85, 0.15, '#d8d0c0'); k.piece('vvase2', 0.0, 0.85, 0.1, 0, {}, 0.6);
  });
  T.bathMat(k, 9.0, -1.2, wreck ? 0.12 : 0);
  k.box(deck, 1.25, 0.08, 1.15, 7.825, 0, -4.425); k.quad(k.glass('#c0d8e0', 0.16), 1.25, 2.2, 7.825, 0.08, -3.86); k.quad(k.glass('#c0d8e0', 0.16), 1.14, 2.2, 8.45, 0.08, -4.43, PI / 2);
  k.box(M.chrome, 0.03, 2.2, 0.03, 8.45, 0.08, -3.86); k.box(M.chrome, 1.25, 0.03, 0.03, 7.825, 2.28, -3.86); k.box(M.chrome, 0.03, 0.03, 1.14, 8.45, 2.28, -4.43);
  k.cyl(M.chrome, 0.16, 0.02, 7.8, 2.4, -4.45); k.rod(M.chrome, [7.8, 2.42, -4.45], [7.8, 3.2, -4.45], 0.012);
  k.on('w', 7.2, -4.43, () => { k.cyl(M.chrome, 0.06, 0.03, 0, 1.2, 0, { rx: PI / 2 }); k.rod(M.chrome, [0.3, 1.0, 0.05], [0.3, 2.0, 0.05], 0.012); k.box(M.inlay, 0.6, 0.03, 0.12, -0.15, 1.45, 0.06, 0); for (let i = 0; i < 3; i++) D.pumpBottle(k, -0.35 + i * 0.14, 1.48, 0.06, ['#6a4a2a', '#d8d0c0', '#3a4a44'][i]); });
  k.rod(M.chrome, [8.48, 1.0, -4.0], [8.48, 1.4, -4.0], 0.012);
  k.piece('vtoilet', 9.3, 0, -4.68, 0);
  k.on('n', -5, 9.3, () => {
    framed(k, A, 'photo0', 0.5, 0.65, 0, 1.9, { mat: true, tilt: wreck ? 0.09 : 0, sub: [0.2, 0, 0.8, 1] });
    k.box(M.chrome, 0.22, 0.15, 0.01, 0, 1.05, 0.005, 0.004);
    k.rod(M.chrome, [0.5, 0.75, 0], [0.5, 0.75, 0.1], 0.01); T.tissueRoll(k, 0.56, 0.695, 0.1, 0);
  });
  k.on('n', -5, 10.25, () => {
    for (const s of [-0.3, 0.3]) k.rod(M.chrome, [s, 0.4, 0.1], [s, 1.7, 0.1], 0.016);
    for (let i = 0; i < 7; i++) k.rod(M.chrome, [-0.3, 0.5 + i * 0.19, 0.1], [0.3, 0.5 + i * 0.19, 0.1], 0.01);
    k.piece('vrailtowel', 0, 1.64, 0.1, 0, {}, [0.9, 1, 1]);
  });
  k.on('e', 12, -1.1, () => {
    k.rod(M.chrome, [-0.5, 1.3, 0.11], [0.5, 1.3, 0.11], 0.014); for (const s of [-0.5, 0.5]) k.rod(M.chrome, [s, 1.3, 0], [s, 1.3, 0.11], 0.012);
    k.piece('vrailtowel', -0.22, 1.3, 0.11, 0, {}, [0.8, 1, 1]);
    if (!wreck) k.piece('vrailtowel', 0.25, 1.3, 0.11, PI, { tint: '#e8e0d0' }, [0.75, 0.9, 1]);
    framed(k, A, 'photo1', 0.6, 0.45, 0, 2.05, { mat: true });
  });
  k.piece('vrobe', 10.8, 0, -0.2, PI);
  if (!wreck) k.piece('vrobe', 11.4, 0, -0.2, PI, { tint: '#ece6dc' }, [-1, 1, 1]);
  for (const x of [10.8, 11.4]) k.on('s', -0.2, x, () => k.rod(M.chrome, [0, 1.8, 0], [0, 1.84, 0.12], 0.012));
  k.on('w', 7.2, -1.0, () => { framed(k, A, 'photo2', 0.5, 0.65, 0, 1.7, { mat: true, sub: [0.2, 0, 0.8, 1] }); D.lightSwitch(k, 0.6, 1.15, 2); });
  for (const [x, z] of [[8.4, -2.5], [10.2, -2.5], [9.3, -4.2]]) F.downlight(k, x, 3.2, z, '#fff0dc', 2.5);
  D.wearFloor(k, 7.2, -5, 12, -0.2, wreck ? 0.8 : 0.4);

  // ------------------------------------------------------------ the morning after
  if (wreck) aftermath();
  function aftermath() {
    const onRug = (x, z) => (Math.abs(x) < 2.8 && z > -1.8 && z < 2.8 ? 0.014 : 0);
    const P = (n, x, z, ry = r() * 6.28, s = 1, y) => k.piece(n, x, y ?? onRug(x, z), z, ry, {}, s);
    const S = (n, x, z, ry = r() * 6.28, s = 1) => k.stand(n, x, z, ry, {}, s, 0.4);
    const near = (x, z, a, b, d) => Math.hypot(x - a, z - b) < d;
    const busy = (x, z) => Math.abs(x) > 6.7 || Math.abs(z) > 4.7 || (Math.abs(Math.abs(x) - 3.2) < 0.65 && z > -1.3 && z < 2.3) || (Math.abs(x) < 0.95 && z > -0.45 && z < 1.45) || (x < -4 && z < -1.9) || (x > 4.2 && z > 3.7) || (x < -4.7 && z > 3.9) || (x > 6.3 && z > -1.7 && z < 0.9)
      || near(x, z, 4.7, -1.2, 1.1) || near(x, z, -1.5, 3, 1.0) || near(x, z, -0.5, 3.5, 0.6) || near(x, z, 0, 4.1, 0.6) || near(x, z, -0.2, 2.2, 0.4) || near(x, z, 2.9, -3.6, 0.7) || near(x, z, -3.2, -1.55, 0.4) || near(x, z, 3.2, 2.55, 0.4);
    const bot = (x, y, z, lying = r() < 0.75) => loose(k, 'vbot' + r.int(0, 6), x, y, z, lying, 0.042);
    const can = (x, y, z, lying = r() < 0.7) => loose(k, 'vcan' + r.int(0, 2), x, y, z, lying, 0.033);
    const cup = (x, y, z, lying = r() < 0.6) => loose(k, 'wcup', x, y, z, lying, 0.04);
    const dec = (n, x, z, s, y) => X.flat(n, s, s, x, (y ?? onRug(x, z)) + 0.006, z, r() * 6.28, { kind: 'decal' });

    // big pieces pushed to the edges
    S('wchair', -1.9, -4.2, 0.7); S('wchair', 5.6, 1.1, 2.4);
    S('vclub2', -3.3, -4.3, 0.6, 0.95);
    k.piece('wswing', 6.0, -0.3, -3.3, 0.5);
    S('wheap0', 1.4, -4.35, 0.4, 1.0); S('wheap1', -4.6, 0.6, 1.2); S('wheap1', 4.3, 0.9, 2.5, 0.8);
    S('wtorn1', 2.1, 3.3, 0.5); S('vcushion', -2.3, -3.1, 1.1);
    P('wtorn0', 1.5, 1.9); P('wtorn0', -1.6, -0.6); P('wtorn2', 4.3, 2.0); P('vpillow1', -2.1, 1.6); P('vpillow0', 2.1, -0.4); P('vpillow1', 0.3, -4.2);
    P('wlampdown', 2.9, 3.4, 0.8); P('wframe', -4.4, 3.4, 0.4); P('wplanks', 5.4, -3.0, 0.3); P('wplanks', -0.8, -4.5, 2);
    P('wsign', 3.7, -2.7, 0.6, 0.9);
    S('wcase', -4.7, -0.9, 1.3); P('wgnome', 4.25, 4.3, -2.6); P('wboombox', 3.9, 4.72, PI + 0.2, 0.8, 0.64);
    P('wduck', -4.0, -4.5, 0.6, 1.2); P('wfootball', -0.9, -3.6); S('wbox', -6.5, 0.2, 0.3, 0.9);
    k.piece('vstool', 4.4, 0.2, 3.8, 1.2, {}, 1, PI / 2 - 0.05);
    P('wicebucket', -1.3, 1.9);
    for (const [i, x, z] of [[0, -1.2, -1.6], [1, 1.3, 3.9], [2, -4.2, 2.6], [3, 3.9, 3.2], [4, 0.4, -2.6], [1, 5.2, 2.9], [0, -2.6, 3.9], [2, 1.9, 0.9]]) P('wrag' + i, x, z);
    P('wrag3', -3.1, -0.6, 1, 0.8, 0.47); P('wshoe', -1.0, 0.2); P('wshoe', 2.3, -1.6);

    // drifts of empties
    const C = [[-1.4, 0.4, 0.9, 10], [1.4, 0.8, 0.9, 10], [0.2, -1.0, 1.0, 8], [-0.2, 2.0, 0.9, 6], [4.6, 3.3, 0.9, 8], [6.0, -0.5, 0.8, 7], [-2.6, -3.4, 1.0, 6], [3.6, -3.0, 0.8, 5], [-5.2, 0.2, 0.9, 5], [0.8, 4.2, 0.8, 4]];
    drifts(k, C, (x, z) => { const q = r(), y = onRug(x, z); if (q < 0.4) bot(x, y, z); else if (q < 0.75) can(x, y, z); else cup(x, y, z); }, busy);
    for (const [x, z] of [[-1.5, 1.4], [1.6, -0.2], [5.9, 0.3], [-0.6, -1.3]]) P('wcans', x, z);
    for (const [x, z] of [[1.4, 1.6], [-1.3, -0.1], [4.9, 3.6], [2.4, -2.6]]) P('wcups', x, z);
    P('wpizza', -1.9, 2.1, 0.6); S('wpizza1', 4.0, -2.0, 1.0); P('wpizza', 0.9, -1.5, 2.2); P('wpizza', -5.0, 3.0, 1);
    for (const [x, z] of [[-1.4, 1.0], [1.3, 0.3], [0.3, 2.1], [-0.5, -1.1]]) P('wcards', x, z);
    P('wcash', 1.2, 1.2); P('wcash', -1.5, 0.0); P('wchips', -1.3, 0.6); P('wchips', 0.6, 1.8);
    for (const [x, z] of [[-2.6, 3.2], [3.0, -1.9], [-4.3, -1.6], [5.3, 0.2], [0.2, 7.2]]) P('wpapers', x, z);

    // coffee table. The west middle and the north-east corner stay clear for story props.
    const t = 0.462;
    P('wpizza', -0.4, 1.0, 0.3, 1, t); P('wchips', 0.1, 1.0, 0, 1, t); P('wcards', 0.0, 0.7, 1, 0.7, t); P('vtray', -0.45, -0.05, 0.2, 0.9, t);
    iced(0.62, t, -0.1);
    for (const [x, z, l] of [[-0.7, 0.85, 0], [-0.1, -0.15, 0], [0.05, 0.05, 0], [0.65, 0.95, 0], [0.4, 1.15, 1], [-0.15, 0.2, 1], [0.7, 0.35, 0], [-0.72, 0.15, 0]]) bot(x, t, z, !!l);
    for (const [x, z] of [[0.25, 0.75], [0.0, 1.2], [0.7, 1.15], [-0.7, 1.2], [0.12, -0.2]]) cup(x, t, z, false);
    for (const [x, z] of [[0.25, 0.55], [-0.2, 0.65], [0.55, 1.05]]) k.piece('vglass', x, t, z);
    can(0.15, t, 0.4, false); can(-0.05, t, 0.5, true);

    // feathers, confetti, spills
    for (let i = 0; i < 18; i++) { const x = r.range(-4, 4), z = r.range(-2.5, 4); if (Math.abs(Math.abs(x) - 3.2) > 0.6) dec('feather' + (i % 4), x, z, r.range(0.8, 1.4)); }
    for (let i = 0; i < 10; i++) dec('confetti' + (i % 2), r.range(-5, 5), r.range(-4, 4), r.range(1, 1.6));
    for (let i = 0; i < 8; i++) dec('crumbs' + (i % 2), r.range(-3, 3), r.range(-2, 3.5), 0.9);
    for (let i = 0; i < 9; i++) dec('spill' + (i % 2), r.range(-6, 6), r.range(-4, 4), r.range(0.6, 1.3));
    dec('spill0', 0.1, 0.5, 0.5, t - 0.004);
    for (let i = 0; i < 24; i++) { const x = r.range(-3.5, 3.5), z = r.range(-2, 4); X.pic('feather', 0.03, 0.06, x, onRug(x, z) + 0.012, z, r() * 6, { kind: 'cut', rx: -PI / 2 + r.range(0, 0.5) }); }

    // a torn sheer, streamers and balloons
    k.piece('wcurtain', 5.0, 0.02, -4.85, 0);
    P('wheap1', 5.3, -4.45, 0.2, 0.8);
    for (const [x, z, c] of [[-3, -1, '#c8a040'], [1, 1.5, '#a02a30'], [1.8, -2.4, '#d8d0c0'], [-3.5, 2.0, '#c8a040']]) k.tube(k.c(c, 'cloth'), [[x, 3.5, z], [x + 0.8, 3.0, z + 0.3], [x + 1.6, 2.95, z + 0.5], [x + 2.4, 3.5, z + 0.6]], 0.008, { seg: 3, smooth: 10 });
    for (const [x, z] of [[-4, -2.6], [3.8, 2.6], [-2.5, 2.8], [4.2, -2.8]]) k.piece('wballoon', x, 3.38, z, r() * 6);
    P('wballoons', -6.2, -2.0); P('wballoons', 2.0, 4.6); P('wballoons', -1.0, 9.0);

    k.decal('burn', [4.6, 0, -3.9], [0, 1, 0], { size: 2.2 });
    k.decal('claws', [6.99, 1.3, 4.0], [-1, 0, 0], { size: 0.9 });
    k.decal('claws', [-6.99, 1.2, -3.6], [1, 0, 0], { size: 0.8 });
    k.clutter('party_mess', [-6.5, -4.5, 6.5, 4.5], { density: 0.15, seed: 3, only: ['wrapper', 'crumple', 'streamer', 'glass'] });

    // foyer and bedrooms
    drifts(k, [[0.6, 6.5, 0.8, 5], [-0.7, 8.5, 0.7, 4]], (x, z) => (r() < 0.5 ? can(x, 0, z) : bot(x, 0, z)), x => Math.abs(x) > 1.3);
    S('wheap0', -10.0, 3.7, 0.4); P('vbpillow', -9.8, -0.4); P('vbpillow', -11.5, 3.4); P('wrag0', -9.0, 0.6); P('wrag4', -11, 4.2); P('wlampdown', -12.3, 3.8, 1);
    S('wcase', -9.2, -0.9, 0.3);
    drifts(k, [[-10, 1.5, 1.5, 6], [-11.5, 3.8, 1, 5]], (x, z) => bot(x, 0, z, true), (x, z) => x < -10.3 && z > 0.3 && z < 2.7);
    P('wrag1', 9.6, 3.6); P('vbpillow', 10.0, 2.2); P('wpizza', 8.4, 4.6); P('wcans', 9.8, 1.2);

    // bathroom: towels at the edges, one over the tub, tissue dragged out by the tiger
    bot(11.4, 0.28, -3.5, true); iced(11.6, 0.16, -2.55);
    P('wtowel', 10.3, -4.5, 0.6); P('wtowel', 11.4, -0.9, 2.0, 1.2); P('wtowel1', 8.75, -4.4, 1.2); P('wtowel1', 10.6, -1.2, -0.5); P('wtowel1', 7.75, -4.4, 0.3, 1, 0.08);
    k.piece('vrailtowel', 10.97, 0.76, -3.65, -PI / 2, {}, [0.9, 0.8, 1.6]);
    T.ribbon(k, [[9.86, -4.88], [9.88, -4.6], [9.75, -4.25], [9.95, -4.0]]);
    T.tissueRoll(k, 10.0, 0, -3.95, 0.8);
    bot(10.6, 0, -3.9, true); can(11.0, 0, -1.9, true); cup(8.0, 0, -1.1, true);
    k.decal('pawprints', [9.0, 0, -2.0], [0, 1, 0], { size: 1.4, turn: 1.4, opacity: 0.5 });
    k.decal('claws', [9.95, 1.0, -4.99], [0, 0, 1], { size: 0.6, opacity: 0.7 });
    k.decal('claws', [11.99, 0.6, -1.9], [-1, 0, 0], { size: 0.5, opacity: 0.7 });
  }

  // ------------------------------------------------------------ outside
  const skin = k.c(night ? '#15161c' : '#8a8478', 'matte');
  k.span(skin, -30, -90, -5.6, 30, -0.05, 14, 0); k.span(skin, -30, H + 0.3, -5.6, 30, 30, 14, 0);
  k.span(skin, -30, 0, -5.6, -13.3, H + 0.3, 14, 0); k.span(skin, 13.3, 0, -5.6, 30, H + 0.3, 14, 0); k.span(skin, -7.3, 0, -5.6, -7.12, H, -2.2, 0); k.span(skin, 7.0, 0, -5.6, 13.3, H, -5.2, 0); k.span(skin, -7.2, 3.2, -2.2, -7.1, H, 5, 0); k.span(skin, 7.1, 3.2, -5.2, 7.2, H, 5, 0);
  k.span(skin, -13.3, 0, -5.6, -13.2, H, -2, 0);
  backdrop(k, view, { r: 400, span: 1.5, horizon: 0.55, lit: night ? 0.9 : 3.2 });

  // ------------------------------------------------------------ light
  k.ownLight = true;
  const key = (pos, at, col, p, range, o = {}) => k.light(pos, col, p, range, { at, angle: 0.8, penumbra: 0.85, glow: 0, ...o });
  if (night) {
    k.down(0, 2.5, 0.5, '#ffd8b0', 16, 12, { pri: 30, angle: 0.9, penumbra: 0.8 });
    key([-3, 2.8, -4.5], [0.5, 1.2, 1.5], '#8cc4e8', 26, 14, { shadow: true, pri: 40 });
    key([3.5, 2.8, -4.5], [0, 1.2, 0.5], '#90c0e8', 14, 12, { pri: 20 });
    k.light([-6.2, 1.8, -1.0], '#ff9040', 7, 7, { pri: 16 }); k.light([6.1, 1.9, -0.4], '#ff9040', 6, 6, { pri: 14 }); k.light([5.6, 2.2, 4.2], '#ff9a50', 8, 7, { pri: 16 });
    k.down(0, 2.9, 7.5, '#ffd8b0', 8, 7); k.down(-5, 3.1, -3, '#ffd0a0', 10, 7); k.down(-3.3, 3.1, 4.0, '#ffd8b0', 6, 6);
    key([-8.2, 2.8, -1.4], [-10.5, 1.0, 1.5], '#ffe8d0', 12, 8, { pri: 20 });
    k.light([-10, 2.7, 1.5], '#ffd8b0', 5, 9); k.light([10, 2.7, 3], '#ffd8b0', 7, 9); k.light([8.6, 2.7, -2.2], '#fff0e0', 8, 7, { pri: 20 }); k.light([10.6, 2.6, -3.4], '#ffd8b0', 5, 6);
  } else {
    key([-2.5, 2.9, -4.5], [0.5, 1.0, 0.5], '#eef4ff', 34, 14, { angle: 0.85, shadow: true, pri: 40 });
    key([3.5, 2.9, -4.5], [1.5, 1.0, 1.5], '#eef4ff', 18, 14, { angle: 0.85, pri: 25 });
    key([11.6, 2.4, -3.4], [8.8, 1.0, -2.4], '#f0f4ff', 18, 7, { shadow: true, pri: 30 });
    k.light([0, 3, 1.5], '#fff4e8', wreck ? 7 : 10, 14, { pri: 20 });
    key([1.5, 0.6, -1.5], [0, 3.5, 1.5], '#fff0e0', 10, 10, { angle: 1.2, pri: 10, motivate: false }); // bounce off the sunlit floor
    k.down(0, 2.9, 7.5, '#fff0e0', 7, 7);
    k.light([-6.2, 1.8, -1.0], '#ff9040', 4, 6); k.light([5.6, 2.2, 4.2], '#ff9a50', 5, 6);
    key([-10.2, 2.4, -1.6], [-10.5, 0.8, 2.5], '#eef4ff', 14, 9, { pri: 15 });
    k.light([-10, 2.7, 2], '#fff0e0', 5, 9); k.light([10, 2.7, 3], '#fff0e0', 9, 9); k.light([8.3, 2.6, -1.9], '#fff2e4', 8, 7, { pri: 20 });
    k.shaft([11.9, 2.3, -3.3], [9.6, 0, -2.9], 0.9, '#f0f4ff', 0.5);
    for (const x of [-5, -1.6, 1.8, 5.2]) k.shaft([x, 3.0, -5], [x - 2.2, 0, 0.5], 1.3, '#fff4e0', 0.7);
  }

  const things = { bathdoor: door(V, { size: [1.4, 2.5], data: { style: 'bath', swing: 1 } }) };
  return {
    things, env: { ceiling: 3.6, probe: { pos: [0, 1.6, 2.5], box: [-7, 0, -5, 7, 3.6, 5] }, windows: [{ pos: [-4, 1.8, -4], radius: 7 }, { pos: [0, 1.8, -4], radius: 7 }, { pos: [4, 1.8, -4], radius: 7 }, { pos: [-10.2, 1.6, -1.4], radius: 5 }, { pos: [11.2, 1.8, -3.2], radius: 5 }] },
    thing(t) {
      if (t.data?.scale && V.props.has(t.model)) { const h = V.props.create(Object.assign(Object.create(t), { size: [1.2, 3, 1.2], def: { ...t.def, size: undefined } })); if (h) { const g = new k.THREE.Group(); h.root.scale.setScalar(t.data.scale); g.add(h.root); g.userData.update = dt => h.update?.(dt, t); g.userData.dispose = () => h.dispose(); return g; } }
    },
  };
}
