// The villa. Living room x -7..7, z -5..5 behind north glass; foyer south; Doug's room west; second bedroom and bath east.
import { place } from '../arch/kit.js';
import * as F from '../arch/furn.js';
import { skyline } from '../arch/city.js';
import { door } from '../arch/models.js';
import * as D from '../arch/dress.js';
import * as T from '../arch/cloth.js';

const PI = Math.PI;

const wrecked = (variant, def) => variant === 'wrecked' || variant === 'night' || !!def?.env?.wrecked;

// From `medium` up the suite is furnished from authored packs (villa-rich.js); lighter tiers build it here from the kit.
export const build = place(async (k, ctx) => {
  if (k.has('vsofa') && (!wrecked(ctx.variant, ctx.def) || k.has('wheap0'))) return (await import('./villa-rich.js')).rich(k, ctx);
  return lite(k, ctx);
}, { packMin: 1, packs: ctx => (wrecked(ctx.variant, ctx.def) ? ['assets/morning/villa', 'assets/morning/wreck'] : ['assets/morning/villa']) });

async function lite(k, { V, variant, def }) {
  const wreck = variant === 'wrecked' || variant === 'night' || !!def.env?.wrecked, night = k.night, lit = night;
  const r = k.rand;
  const M = {
    floor: k.m('marble_floor', '#b9b0a4', { rough: 0.16 }), inlay: k.m('marble_dark', '#2a2624'), wood: k.m('wood_panel', '#4a2a1a', { scale: 1.33, relief: 0.015 }), dark: k.m('wood_dark', '#2e1c14'),
    cherry: k.m('wood_dark', '#7a3a1c', { seams: [1.2, 3.2] }), plaster: k.m('plaster', '#d8d0c4'), white: k.m('plaster', '#ece8e0'), ceil: k.m('plaster', '#e8e4dc'),
    sofa: k.m('upholstery', '#8f8a84'), rust: k.m('velvet', '#b4521e'), gold: k.m('fabric', '#b89a5a'), carpet: k.m('carpet_plush', '#8a7c6c'),
    stone: k.m('marble', '#8c847a'), chrome: k.m('chrome'), bronze: k.m('brushed_metal', '#6a5440'), drape: k.m('curtain', '#5a5048'), sheer: k.m('linen', '#f4f0e8', { opacity: 0.45 }),
    strip: k.glow('#fff0dc', night ? 2.2 : 1.1),
  };

  // ------------------------------------------------------------ shell
  k.floor(M.floor, -7, -5, 7, 5); k.floor(M.floor, -1.5, 5, 1.5, 10.2);
  // inlaid border and a lozenge chain down the foyer
  for (const [x0, z0, x1, z1] of [[-6.4, -4.4, 6.4, -4.3], [-6.4, 4.3, 6.4, 4.4], [-6.4, -4.4, -6.3, 4.4], [6.3, -4.4, 6.4, 4.4], [-1.1, 5, -1.02, 10], [1.02, 5, 1.1, 10]]) k.floor(M.inlay, x0, z0, x1, z1, 0.003);
  if (!k.lite) for (let i = 0; i < 9; i++) for (const s of [-1, 1]) k.box(M.inlay, 0.09, 0.004, 0.09, s * 0.5, 0, 5.6 + i * 0.5, { ry: PI / 4, b: 0 });
  F.rug(k, 5.4, 4.6, 0, 0.5, k.m('carpet_plush', '#b8ab98'), 0, k.m('carpet', '#6a5a4a'));

  const H = 3.6, wallO = { base: M.dark, crown: M.white, frame: M.dark, fw: 0.12, t: 0.1, fo: { d: 0.2 } };
  k.room(M.wood, -7, -5, 7, 5, H, { ...wallO, skip: 'n', doors: [{ side: 's', at: 0, w: 3, h: 3 }, { side: 'w', at: 1.5, w: 1.4, h: 2.5 }, { side: 'e', at: 2.5, w: 1.4, h: 2.5 }, { side: 'e', at: -2.5, w: 1.4, h: 2.5 }] });
  F.coffers(k, M.white, -7, -5, 7, 5, H, 5, 4, { panel: M.ceil, cove: night ? '#ffd8a8' : null, k: 1.2, lights: '#fff0dc', d: 0.3, bw: 0.35 });

  // north glass with piers
  k.box(M.dark, 14, 0.12, 0.3, 0, 0, -5.1); k.box(M.white, 14.4, 0.4, 0.5, 0, H - 0.4, -5.0);
  k.at(0, 0, -5.15, 0, () => k.glazing(14, H - 0.5, 0, 0.1, 0, { n: 8, frame: M.bronze, t: 0.07, glass: k.glass('#8aa0b0', night ? 0.12 : 0.1) }));
  for (const x of [-3.5, 3.5]) pier(x, -4.85, 0.5, 0.4);
  for (const s of [-1, 1]) {
    k.drape(M.drape, 1.3, H - 0.45, s * 6.35, 0.02, -4.8, { amp: 0.07 });
    k.drape(M.drape, 0.9, H - 0.45, s * 3.5, 0.02, -4.6, { amp: 0.06 });
    if (!(wreck && s > 0)) k.drape(M.sheer, 1.6, H - 0.45, s * 5.0, 0.02, -4.95, { amp: 0.03, folds: 14 });
  }
  function pier(x, z, w, d) { // dark pier with a glowing slot, as in the film's suite
    k.box(M.dark, w, H, d, x, 0, z, 0.015);
    for (const s of [-1, 1]) k.box(M.strip, 0.07, H - 0.9, 0.02, x + s * w * 0.22, 0.45, z + d / 2 + 0.005, 0);
  }
  // pilasters flanking the foyer mouth and along the side walls
  for (const s of [-1, 1]) { k.at(s * 1.85, 0, 4.85, PI, () => pier(0, 0, 0.5, 0.3)); }
  for (const [x, z, ry] of [[-6.9, 3.2, PI / 2], [-6.9, -2.6, PI / 2], [6.9, 0.9, -PI / 2], [6.9, -4.0, -PI / 2]]) k.at(x, 0, z, ry, () => pier(0, 0, 0.6, 0.2));

  // foyer
  k.room(M.cherry, -1.5, 5.2, 1.5, 10, 3.2, { skip: 'n', base: M.dark, crown: M.white, frame: M.dark, t: 0.1, fo: { d: 0.2 }, ceil: M.ceil, doors: [{ side: 's', at: 0, w: 1.8, h: 2.6 }] });
  k.box(M.white, 3, 0.2, 0.2, 0, 3.0, 5.1); // lintel
  for (const s of ['w', 'e']) for (const z of [6.6, 8.6]) k.on(s, s === 'w' ? -1.5 : 1.5, z, () => { k.box(M.strip, 0.08, 2.2, 0.02, 0, 0.5, 0.01, 0); });
  k.on('w', -1.5, 7.6, () => F.picture(k, k.atlas.art(0), 0.9, 1.2, 0, 1.6, { frame: M.dark }));
  k.on('e', 1.5, 7.6, () => F.picture(k, k.atlas.art(2), 0.9, 1.2, 0, 1.6, { frame: M.dark }));
  for (const z of [6.2, 7.6, 9]) F.downlight(k, 0, 3.2, z);
  // a glimpse of corridor beyond the front door
  k.room(k.m('wallpaper', '#cfc6b4'), -2, 10.2, 2, 13, 3, { skip: 'n', floor: k.m('carpet', '#5a4a3a'), ceil: M.ceil });
  k.span(k.m('wallpaper', '#cfc6b4'), -2, 0, 10.2, -0.9, 3, 10.25); k.span(k.m('wallpaper', '#cfc6b4'), 0.9, 0, 10.2, 2, 3, 10.25);
  k.on('s', 13, 0, () => F.picture(k, k.atlas.art(1), 1.2, 0.9, 0, 1.6));

  // ------------------------------------------------------------ living room
  const sofaS = { cloth: M.sofa, cloth2: M.rust };
  F.put(k, 'sofa', -3.2, 0.5, PI / 2, sofaS); F.put(k, 'sofa', 3.2, 0.5, -PI / 2, sofaS);
  F.put(k, 'ctable', 0, 0.5, 0, { wood: M.dark });
  F.put(k, 'stable', -3.2, -1.55, 0, { wood: M.dark }); F.put(k, 'stable', 3.2, 2.55, 0, { wood: M.dark });
  F.lamp(k, -3.2, 0.6, -1.55, { lit, power: lit ? 6 : 0, s: 1.15 });
  if (!wreck) F.lamp(k, 3.2, 0.6, 2.55, { lit, power: lit ? 6 : 0, s: 1.15 });
  // sensor tray for the almonds
  k.box(M.chrome, 0.3, 0.012, 0.22, 0.5, 0.462, 0.6, 0.004); k.box(k.glow(wreck ? '#ff3020' : '#40ff80', 2), 0.02, 0.005, 0.02, 0.62, 0.474, 0.68, 0);

  F.put(k, 'piano', -5, -3.5, 0); F.put(k, 'pbench', -5, -2.15, 0);
  k.piece('pendant', 0, H + 0.25, 0.5, 0, { shade: k.glow('#ffe6c8', night ? 1.5 : 0.8) }, [1.3, 0.9, 1.3]);

  // console and mirror
  F.put(k, 'console', -3.3, 4.72, PI, { wood: M.dark });
  k.on('s', 5, -3.3, () => F.mirror(k, 1.5, 1.1, 0, 1.75, { frame: M.bronze }));
  if (!wreck) { F.on(k, 'orchid', -3.9, 0.85, 4.72); F.on(k, 'vase', -2.7, 0.85, 4.72, 0, { ceramic: k.c('#b4521e', 'gloss') }); }
  // television wall
  k.on('s', 5, 3.0, () => { k.box(M.inlay, 2.2, 2.6, 0.06, 0, 0.3, 0.03); k.at(0, 0, 0.06, 0, () => F.tv(k, 1.9, 0, 1.65, { on: night || wreck })); });
  // closet
  k.span(M.dark, -6.8, 0, 4.8, -4.8, 2.5, 5); k.span(M.dark, -6.8, 0, 4.0, -6.7, 2.5, 4.8); k.span(M.dark, -4.9, 0, 4.0, -4.8, 2.5, 4.8); k.span(M.dark, -6.8, 2.3, 4.0, -4.8, 2.6, 5);
  k.span(M.wood, -6.7, 0, 4.05, -4.9, 0.55, 4.8); k.span(k.m('wood_light', '#8a6a4a'), -6.7, 0.55, 4.78, -4.9, 2.3, 4.8, 0);
  k.rod(M.chrome, [-6.7, 2.0, 4.45], [-4.9, 2.0, 4.45], 0.015);
  for (const x of [-6.55, -6.4, -5.1]) k.piece('suit', x, 2.0, 4.45, PI / 2, { cloth: k.c(x < -6 ? '#2a2e3a' : '#8a8070', 'cloth') }, 0.9);
  k.box(k.glow('#ffe0b0', 1.5), 1.2, 0.02, 0.05, -5.8, 2.27, 4.3, 0);

  // the ember-coloured feature wall and bottle library on the west
  k.on('w', -7, -0.9, () => {
    k.box(M.dark, 2.6, 2.9, 0.08, 0, 0.2, 0.04);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) k.pic(k.atlas.art(0), 0.76, 1.0, (i - 1) * 0.8, 1.45 + j * 1.04, 0.085, 0, { glow: night ? 0.5 : 0.25, rz: (i + j) % 2 ? PI : 0 });
  });
  k.on('e', 7, -0.75, () => F.shelves(k, 1.5, 2.8, 0, { kind: 'bottles', real: true, m: M.dark, backM: night ? k.glow('#c88a50', 0.5) : M.inlay, n: 6, d: 0.3 }));

  // bar in the south-east corner
  k.at(5.6, 0, 5, PI, () => {
    F.shelves(k, 2.4, 2.7, 0, { kind: 'bottles', real: true, m: M.dark, backM: k.m('mirror'), n: 5, d: 0.28, y0: 1.1 });
    k.box(M.dark, 2.4, 1.1, 0.3, 0, 0, 0.15);
    k.box(M.cherry, 2.4, 1.05, 0.5, 0, 0, 0.82, 0.01); k.box(M.inlay, 2.5, 0.05, 0.62, 0, 1.05, 0.8, 0.012);
    if (!k.lite) for (let i = 0; i < 12; i++) k.box(M.bronze, 0.03, 0.8, 0.02, -1.1 + i * 0.2, 0.15, 1.075, 0);
    k.rod(M.chrome, [-1.2, 0.2, 1.16], [1.2, 0.2, 1.16], 0.02);
    F.on(k, 'bucket', -0.8, 1.1, 0.8); F.bottle(k, -0.8, 1.2, 0.8, false, '#1e3a1a');
    for (let i = 0; i < 4; i++) k.piece('glassw', 0.3 + i * 0.14, 1.1, 0.75 + (i % 2) * 0.1);
    if (night) k.box(k.glow('#ffb060', 2), 2.3, 0.02, 0.03, 0, 1.02, 1.09, 0);
  });
  F.put(k, 'plant', 6.4, -4.4, 0, { ceramic: k.c('#2a2624', 'gloss') });
  F.put(k, 'branches', 1.15, 9.5, 0, { petal2: k.c('#e0602a', 'leaf') }, 0.9); F.put(k, 'branches', -1.15, 9.5, 1, { petal2: k.c('#e0602a', 'leaf') }, 0.9);

  if (!wreck) {
    F.on(k, 'flowers', -0.3, 0.462, 0.2, 0, { petal: k.c('#f4f0e8', 'leaf'), petal2: k.c('#e8a040', 'leaf') });
    F.books(k, 0.2, 0.462, 1.0); F.on(k, 'orchid', -5.3, 0.99, -3.0);
  }

  // ------------------------------------------------------------ Doug's bedroom
  const bedO = { base: M.dark, crown: M.white, frame: M.dark, ceil: M.ceil, floor: M.carpet, t: 0.1 };
  k.room(M.plaster, -13, -2, -7.2, 5, 3.2, { ...bedO, w: M.dark, doors: [{ side: 'e', at: 1.5, w: 1.4, h: 2.5 }, { side: 'n', at: -10.2, w: 3.6, y0: 0.3, h: 2.8 }] });
  k.floor(M.floor, -7.2, 0.8, -7, 2.2); k.floor(M.floor, 7, 1.8, 7.2, 3.2); k.floor(M.floor, 7, -3.2, 7.2, -1.8);
  k.at(-10.2, 0, -2.1, 0, () => { k.glazing(3.6, 2.5, 0, 0.3, 0, { n: 3, frame: M.bronze }); F.curtains(k, M.drape, 3.6, 3.0, 0, { z: 0.25, cw: 0.8 }); });
  bedroom(-13, 1.5, PI / 2, !wreck, k.m('upholstery', '#a89880'), k.m('fabric', '#4a5a78'));
  F.put(k, 'dresser', -7.5, 3.8, -PI / 2, { wood: M.dark }, [0.9, 1, 1]);
  k.on('e', -7.2, 3.8, () => F.tv(k, 1.3, 0, 1.7, { on: night }));
  F.put(k, 'armchair', -8.2, -1.1, -0.7, { cloth: k.m('upholstery', '#c8bca8'), cloth2: k.m('fabric', '#4a5a78') });
  k.on('s', 5, -10.5, () => F.picture(k, k.atlas.art(2), 2.2, 1.2, 0, 1.7, { frame: M.dark }));
  if (!wreck) F.on(k, 'flowers', -7.5, 0.87, 3.3, 0, { petal: k.c('#f8f8f0', 'leaf') });

  function bedroom(x, z, ry, made, pad, throwM) {
    k.at(x, 0, z, ry, () => {
      F.put(k, 'headboard', 0, 0, 0, { cloth: pad });
      for (const s of [-1, 1]) k.box(M.strip, 0.12, 1.8, 0.12, s * 2.45, 0.7, 0.1, 0);
      if (made) F.put(k, 'bed', 0, 1.4, 0, { cloth2: throwM, wood: M.dark }); else F.put(k, 'bedframe', 0, 1.4, 0, { wood: M.dark });
      for (const s of [-1, 1]) { F.put(k, 'nstand', s * 1.6, 0.32, 0, { wood: M.dark }); if (made || s < 0) F.lamp(k, s * 1.6, 0.6, 0.3, { lit, col: '#e8ecf0', shade: '#9aa0a8', power: lit && s < 0 ? 5 : 0 }); }
    });
  }

  // ------------------------------------------------------------ second bedroom
  k.room(M.plaster, 7.2, 0.2, 13, 6, 3.2, { ...bedO, e: M.cherry, doors: [{ side: 'w', at: 2.5, w: 1.4, h: 2.5 }] });
  bedroom(13, 3.4, -PI / 2, true, k.m('upholstery', '#8a8478'), M.rust);
  F.put(k, 'dresser', 9.6, 5.72, PI, { wood: M.dark }, [0.9, 1, 1]);
  k.on('s', 6, 9.6, () => F.tv(k, 1.3, 0, 1.7, { on: false }));
  k.on('n', 0.2, 9.3, () => F.picture(k, k.atlas.art(3), 1.8, 1.1, 0, 1.7, { frame: M.dark }));

  // ------------------------------------------------------------ bathroom
  // The middle of the floor (x 7.4..10.8, z -3.6..-1.2) stays clear for the tiger.
  const bathWall = k.m('marble', '#8a8680', { seams: [1.2, 0.8] });
  k.room(bathWall, 7.2, -5, 12, -0.2, 3.2, { t: 0.1, frame: M.dark, ceil: M.ceil, crown: M.white, base: M.inlay, bh: 0.12, floor: k.m('marble_floor', '#a8a094'), doors: [{ side: 'w', at: -2.5, w: 1.4, h: 2.5 }] });
  const deck = k.m('marble', '#b8b0a4');
  k.box(deck, 1.15, 0.16, 2.5, 11.42, 0, -3.65, 0.02); k.box(M.inlay, 0.02, 0.04, 2.5, 10.845, 0, -3.65, 0);
  F.put(k, 'tub', 11.4, -3.65, PI, {}, [0.95, 0.95, 1.0], 0.14);
  // a tall frosted window behind the tub
  const pane = k.atlas.cell('bathwin', 256, 256, (c, w, h, rr) => {
    const gr = c.createLinearGradient(0, 0, 0, h);
    if (night) { gr.addColorStop(0, '#0c1430'); gr.addColorStop(1, '#3a3050'); } else { gr.addColorStop(0, '#cfe0f0'); gr.addColorStop(0.6, '#f4f4f0'); gr.addColorStop(1, '#e0d8cc'); }
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
    if (night) for (let i = 0; i < 90; i++) { c.fillStyle = ['#ffc070', '#ff6080', '#80c0ff', '#fff0c0'][i % 4]; c.globalAlpha = 0.5; c.beginPath(); c.arc(rr() * w, h * 0.45 + rr() * h * 0.55, 3 + rr() * 7, 0, 7); c.fill(); }
    else for (let i = 0; i < 7; i++) { c.fillStyle = 'rgba(150,150,150,.18)'; c.fillRect(rr() * w, h * 0.5 + rr() * 60, 30 + rr() * 40, h); }
    c.globalAlpha = 1;
    for (let y = 0; y < h * 0.42; y += 9) { c.fillStyle = night ? 'rgba(120,110,100,.5)' : 'rgba(120,105,90,.35)'; c.fillRect(0, y, w, 5); }
  });
  k.on('e', 12, -3.3, () => {
    k.box(M.inlay, 2.5, 1.9, 0.04, 0, 0.95, 0.02, 0.01);
    k.pic(pane, 2.3, 1.7, 0, 1.9, 0.045, 0, { glow: night ? 0.75 : 1.5 });
    k.glazing(2.3, 1.7, 0, 1.05, 0.07, { frame: M.bronze, glass: false, n: 3, t: 0.05 });
    k.box(deck, 2.6, 0.05, 0.16, 0, 0.93, 0.08, 0.01);
    for (const s of [-1, 1]) F.sconce(k, s * 1.5, 1.9, { k: night ? 1.8 : 1.2 });
    if (!k.lite) { D.pumpBottle(k, -0.9, 0.98, 0.11, '#6a4a2a'); D.jar(k, -0.78, 0.98, 0.11, '#d8d0c0', 0.7); F.candle(k, 0.85, 0.98, 0.11, 0.12); F.candle(k, 0.95, 0.98, 0.11, 0.08); }
  });
  // toiletries on the deck
  if (!k.lite) { T.rolled(k, 11.2, 0.16, -2.52, 0, { band: '#8a7a66' }); T.rolled(k, 11.2, 0.16, -2.66, 0.05, { band: '#8a7a66' }); F.candle(k, 11.75, 0.16, -2.55, 0.14); D.pumpBottle(k, 11.0, 0.16, -4.78, '#3a4a44'); }
  k.on('s', -0.2, 9, () => {
    F.counter(k, 2.4, 0, { body: M.dark, top: deck, h: 0.9, d: 0.6 });
    k.box(deck, 2.4, 0.25, 0.02, 0, 0.9, 0.01, 0);
    for (const s of [-0.6, 0.6]) { k.lathe(k.c('#f4f4f0', 'gloss'), [[0, 0], [0.14, 0], [0.22, 0.12], [0.2, 0.12], [0.12, 0.03], [0, 0.03]], s, 0.9, 0.32, { key: 'basin' }); k.tube(M.chrome, [[s, 0.9, 0.08], [s, 1.15, 0.08], [s, 1.15, 0.22]], 0.015); }
    F.mirror(k, 2.3, 1.1, 0, 1.85, { frame: M.bronze }); k.box(M.strip, 2.3, 0.05, 0.05, 0, 2.5, 0.05, 0);
    T.stack(k, 0, 0.9, 0.3, 3, 0.1, { w: 0.3, d: 0.24, band: '#8a7a66' });
    if (!k.lite) { D.pumpBottle(k, -1.05, 0.9, 0.15, '#6a4a2a'); D.pumpBottle(k, 1.05, 0.9, 0.15, '#d8d0c0'); F.tumbler(k, -0.98, 0.9, 0.4, '#c8d8dc'); F.tumbler(k, 1.0, 0.9, 0.42, '#c8d8dc'); D.budVase(k, 0.25, 0.9, 0.1, '#f4f0e8'); }
  });
  T.bathMat(k, 9.0, -1.2, wreck ? 0.12 : 0);
  // shower enclosure, kept tight in the corner
  k.box(deck, 1.25, 0.08, 1.15, 7.825, 0, -4.425); k.quad(k.glass('#c0d8e0', 0.16), 1.25, 2.2, 7.825, 0.08, -3.86); k.quad(k.glass('#c0d8e0', 0.16), 1.14, 2.2, 8.45, 0.08, -4.43, PI / 2);
  k.box(M.chrome, 0.03, 2.2, 0.03, 8.45, 0.08, -3.86); k.box(M.chrome, 1.25, 0.03, 0.03, 7.825, 2.28, -3.86); k.box(M.chrome, 0.03, 0.03, 1.14, 8.45, 2.28, -4.43);
  k.cyl(M.chrome, 0.16, 0.02, 7.8, 2.4, -4.45); k.rod(M.chrome, [7.8, 2.42, -4.45], [7.8, 3.2, -4.45], 0.012);
  k.on('w', 7.2, -4.43, () => { k.cyl(M.chrome, 0.06, 0.03, 0, 1.2, 0, { rx: PI / 2 }); k.rod(M.chrome, [0.3, 1.0, 0.05], [0.3, 2.0, 0.05], 0.012); k.box(M.inlay, 0.6, 0.03, 0.12, -0.15, 1.45, 0.06, 0); if (!k.lite) for (let i = 0; i < 3; i++) D.pumpBottle(k, -0.35 + i * 0.14, 1.48, 0.06, ['#6a4a2a', '#d8d0c0', '#3a4a44'][i]); });
  k.rod(M.chrome, [8.48, 1.0, -4.0], [8.48, 1.4, -4.0], 0.012);
  F.put(k, 'toilet', 9.3, -4.65, 0);
  k.on('n', -5, 9.3, () => {
    k.at(0, 0, 0, 0, () => F.picture(k, k.atlas.art(1), 0.6, 0.8, 0, 1.9, { frame: M.dark, mat: true }), 1, 0, wreck ? 0.09 : 0);
    k.rod(M.chrome, [0.5, 0.75, 0], [0.5, 0.75, 0.1], 0.01); T.tissueRoll(k, 0.56, 0.695, 0.1, 0);
  });
  // heated towel rail and robes
  k.on('n', -5, 10.25, () => {
    for (const s of [-0.3, 0.3]) k.rod(M.chrome, [s, 0.4, 0.08], [s, 1.7, 0.08], 0.016);
    for (let i = 0; i < 7; i++) k.rod(M.chrome, [-0.3, 0.5 + i * 0.19, 0.08], [0.3, 0.5 + i * 0.19, 0.08], 0.01);
    T.overRail(k, 0, 1.64, 0.08, 0.5, { front: 0.7, back: 0.5, band: '#8a7a66', seed: 2, skew: wreck ? 0.08 : 0.02 });
  });
  k.on('e', 12, -1.1, () => {
    k.rod(M.chrome, [-0.5, 1.3, 0.09], [0.5, 1.3, 0.09], 0.014); for (const s of [-0.5, 0.5]) k.rod(M.chrome, [s, 1.3, 0], [s, 1.3, 0.09], 0.012);
    T.overRail(k, -0.2, 1.3, 0.09, 0.42, { front: 0.62, back: 0.5, band: '#8a7a66', seed: 3 });
    if (!wreck) T.overRail(k, 0.24, 1.3, 0.09, 0.4, { front: 0.55, back: 0.5, col: '#cfc6b6', band: '#8a7a66', seed: 4 });
    F.picture(k, k.atlas.art(3), 0.7, 0.5, 0, 2.0, { frame: M.dark, mat: true });
  });
  k.piece('robe', 10.8, 0, -0.2, PI, { linen: T.terry(k, '#e2dccf') }, [0.8, 1, 1.6]);
  if (!wreck) k.piece('robe', 11.4, 0, -0.2, PI, { linen: T.terry(k, '#d6cfc2') }, [0.8, 1, 1.6]);
  else k.on('s', -0.2, 11.4, () => k.rod(M.chrome, [0, 1.8, 0], [0, 1.84, 0.1], 0.012));
  k.on('w', 7.2, -1.0, () => { F.picture(k, k.atlas.art(2), 0.6, 0.8, 0, 1.7, { frame: M.dark, mat: true }); D.lightSwitch(k, 0.6, 1.15, 2); });
  for (const [x, z] of [[8.4, -2.5], [10.2, -2.5], [9.3, -4.2]]) F.downlight(k, x, 3.2, z, '#fff0dc', 2.5);
  D.wearFloor(k, 7.2, -5, 12, -0.2, wreck ? 0.8 : 0.4);

  // ------------------------------------------------------------ the morning after
  if (wreck) aftermath();
  function aftermath() {
    const clear = (x, z) => (Math.abs(Math.abs(x) - 3.2) < 0.7 && z > -1.3 && z < 2.3) || (Math.abs(x) < 0.9 && z > -0.4 && z < 1.4) || (x < -4 && z < -2.2) || (x > 4.2 && z > 3.7) || (x < -4.7 && z > 3.9) || Math.hypot(x - 4.7, z + 1.2) < 1.1 || Math.hypot(x + 1.5, z - 3) < 1.0;
    const A = [-6.6, -4.6, 6.6, 4.6];
    // a pyramid of cans on the bar
    const pyr = (x, y, z, ry, n = 6) => k.at(x, y, z, ry, () => { for (let j = 0; j < n; j++) for (let i = 0; i < n - j; i++) F.can(k, (i - (n - j - 1) / 2) * 0.075, j * 0.123, 0, false, (i + j) % 2 ? '#c02020' : '#2050b0'); });
    pyr(5.9, 1.1, 4.2, 0, 6);
    // toppled things
    k.piece('lamp', 2.6, 0.2, 3.3, 0.8, { shade: k.c('#e8e0d0', 'cloth') }, 1.15, 0, PI / 2 - 0.1);
    k.piece('dchair', -1.8, 0.25, -3.6, 0.7, { cloth: M.rust }, 1, 0, PI / 2);
    k.piece('dchair', 5.6, 0.25, 1.6, 2.2, { cloth: M.rust }, 1, -PI / 2 + 0.2, 0);
    k.piece('armchair', -2.6, 0, -4.2, 0.5, { cloth: k.m('leather', '#1e3a4a'), cloth2: M.rust });
    k.piece('swing', 6.3, 0.2, 0.9, 1.2, { accent: k.c('#c01818', 'cloth') });
    k.piece('mess', -3.0, 0.44, 1.5, 1.6, {}, [0.7, 1, 0.45]); k.piece('mess', 2.2, 0, -2.0, 1, {}, [0.6, 1.3, 0.6]); k.piece('mess', -10.2, 0, 3.6, 0.4, {}, [0.7, 1.3, 0.7]);
    for (const [x, y, z] of [[-2.2, 0, 0.2], [2.0, 0, 1.8], [3.1, 0.45, -0.4], [-0.6, 0, -1.2], [-9.8, 0, -0.6], [4, 0, 0.2]]) k.piece('pillow', x, y, z, r() * 6, {}, 1, 0.1, 0.1);
    for (let i = 0; i < 7; i++) k.piece('garment', r.range(-6, 6), 0.02, r.range(-4.5, 4.5), r() * 6, { cloth: k.c(r.pick(['#e8e8e8', '#30406a', '#a03030', '#d8c8a0', '#202020']), 'cloth') });
    F.scatter(k, 46, A, (x, z) => F.bottle(k, x, 0.01, z, r() < 0.75), clear);
    F.scatter(k, 40, A, (x, z) => F.can(k, x, 0.01, z, r() < 0.7), clear);
    F.scatter(k, 22, A, (x, z) => F.cup(k, x, 0.01, z, r.pick(['#c82020', '#c82020', '#2050c0']), r() < 0.6), clear);
    F.scatter(k, 6, A, (x, z) => F.pizzaBox(k, x, 0.015, z, r() * 6, r() < 0.5), clear);
    F.scatter(k, 14, [-12.5, -1.5, -7.8, 4.5], (x, z) => F.bottle(k, x, 0.01, z, true), (x, z) => x < -10.3 && z > 0.3 && z < 2.7);
    F.scatter(k, 10, [-1.2, 5.5, 1.2, 9.5], (x, z) => F.can(k, x, 0.01, z, true));
    F.papers(k, 14, A, 0.02); F.confetti(k, 160, [-3, -3, 3, 3], 0.02);
    // feathers
    F.scatter(k, 160, [-4, -2, 4, 4], (x, z) => k.ball(k.c('#fafafa', 'matte'), 0.025, x, 0.025, z, [1.6, 0.3, 0.7], 5));
    // coffee table debris
    for (let i = 0; i < 9; i++) F.bottle(k, r.range(-0.7, 0.7), 0.462, r.range(-0.2, 1.2), i % 3 === 0);
    for (let i = 0; i < 6; i++) F.cup(k, r.range(-0.7, 0.7), 0.462, r.range(-0.2, 1.2));
    F.pizzaBox(k, -0.4, 0.462, 0.9, 0.4, true); F.chips(k, -0.4, 0.462, 0.1, 14); F.cards(k, 0.1, 0.464, 0.9, 16);
    F.on(k, 'bucket', 0.55, 0.462, -0.05);
    // wrecked bed 2 and the bath
    k.piece('mess', 11.4, 0.55, 3.6, 1.2, {}, 0.8); F.bottle(k, 11.4, 0.3, -3.5, true); F.on(k, 'bucket', 11.6, 0.16, -2.55);
    // towels flung about the edges of the floor, one over the tub, and tissue dragged out by the tiger
    const band = '#8a7a66';
    T.heap(k, 10.3, 0, -4.45, 0.6, { seed: 1, band });
    T.heap(k, 11.3, 0, -1.0, 2.0, { seed: 2, col: '#d6cfc2', band, w: 0.9, l: 1.5, heap: 0.22 });
    T.heap(k, 8.75, 0, -4.3, 1.2, { seed: 3, col: '#c8bba6', w: 0.5, l: 0.8, heap: 0.1 });
    T.heap(k, 10.5, 0, -1.25, -0.5, { seed: 4, band, heap: 0.07, gather: 0.8 });
    T.heap(k, 7.75, 0.08, -4.4, 0.3, { seed: 5, col: '#b8b0a2', heap: 0.1 });
    T.overRail(k, 10.95, 0.735, -3.65, 0.5, { ry: -PI / 2, r: 0.045, front: 0.5, back: 0.3, band, seed: 6, skew: 0.06, amp: 0.03 });
    T.ribbon(k, [[9.86, -4.88], [9.88, -4.6], [9.75, -4.25], [9.95, -4.0]]);
    T.tissueRoll(k, 10.0, 0, -3.95, 0.8);
    F.bottle(k, 10.6, 0.01, -3.9, true); F.can(k, 11.0, 0.01, -1.9, true); F.cup(k, 8.0, 0.01, -1.1, '#c82020', true);
    k.decal('puddle', [10.4, 0, -3.3], [0, 1, 0], { size: 1.3, opacity: 0.6 });
    k.decal('pawprints', [9.0, 0, -2.0], [0, 1, 0], { size: 1.4, turn: 1.4, opacity: 0.5 });
    k.decal('claws', [9.95, 1.0, -4.99], [0, 0, 1], { size: 0.6, opacity: 0.7 });
    k.decal('claws', [11.99, 0.6, -1.9], [-1, 0, 0], { size: 0.5, opacity: 0.7 });
    // a torn drape and streamers
    k.piece('garment', 4.8, 0.02, -4.5, 0.2, { cloth: k.c('#f4f0e8', 'cloth') }, 2.2);
    for (let i = 0; i < 5; i++) { const x = r.range(-6, 4), z = r.range(-4, 4); if (!k.lite) k.tube(k.c(r.pick(['#c8a040', '#a02a30', '#e8e0d0']), 'cloth'), [[x, 3.3, z], [x + 0.8, 2.85, z + 0.3], [x + 1.6, 2.8, z + 0.5], [x + 2.4, 3.3, z + 0.6]], 0.01, { seg: 3, smooth: 10 }); }
    // balloons sagging in the corners
    for (let i = 0; i < 6; i++) { const x = r.range(-6.5, 6.5), z = r.range(-4.5, 4.5); if (!k.lite) k.ball(k.c(r.pick(['#a02028', '#c8a040', '#c0c0c8']), 'gloss'), 0.16, x, i < 3 ? 3.1 : 0.2, z, [1, 1.2, 1], 10); }
    // scorch and stains
    k.decal('burn', [4.6, 0, -3.9], [0, 1, 0], { size: 2.2 });
    for (let i = 0; i < 10; i++) k.decal(i % 3 ? 'stain' : 'spill', [r.range(-6, 6), 0.018, r.range(-4, 4)], [0, 1, 0], { size: r.range(0.6, 1.4), turn: r() * 6, opacity: 0.7 });
    k.decal('claws', [6.99, 1.3, 0.6], [-1, 0, 0], { size: 0.9 });
    k.clutter('party_mess', [-6.5, -4.5, 6.5, 4.5], { density: 0.3, seed: 3, exclude: ['balloon', 'cushion'] });
  }

  // ------------------------------------------------------------ outside
  // the building's own face below and beside the glass
  const skin = k.c(night ? '#15161c' : '#8a8478', 'matte');
  k.span(skin, -30, -90, -5.6, 30, -0.05, 14, 0); k.span(skin, -30, H + 0.3, -5.6, 30, 30, 14, 0);
  k.span(skin, -30, 0, -5.6, -13.3, H + 0.3, 14, 0); k.span(skin, 13.3, 0, -5.6, 30, H + 0.3, 14, 0); k.span(skin, -7.3, 0, -5.6, -7.12, H, -2.2, 0); k.span(skin, 7.0, 0, -5.6, 13.3, H, -5.2, 0); k.span(skin, -7.2, 3.2, -2.2, -7.1, H, 5, 0); k.span(skin, 7.1, 3.2, -5.2, 7.2, H, 5, 0);
  k.span(skin, -13.3, 0, -5.6, -13.2, H, -2, 0);
  skyline(k, { y: -80, x: 40, z: -150, arc: 2.4, near: 500, seed: 8, lx: -60, lz: -420 });

  // ------------------------------------------------------------ light
  if (night) {
    k.light([0, 2.6, 0.5], '#ffd2a0', 16, 14, { pri: 30 });
    k.light([0, 2.8, -3], '#ffd8b0', 12, 10); k.light([5.4, 2.4, 3.2], '#ffb070', 8, 7); k.light([0, 2.7, 7.5], '#ffd8b0', 8, 7);
    k.light([-10, 2.7, 1.5], '#ffd8b0', 12, 9); k.light([10, 2.7, 3], '#ffd8b0', 10, 9); k.light([8.6, 2.7, -2.2], '#fff0e0', 10, 7, { pri: 20 }); k.light([10.6, 2.6, -3.4], '#ffd8b0', 6, 6);
    k.light([-5, 2.6, -3], '#ffc890', 8, 7); k.light([0, 1.5, -4.5], '#6080ff', 6, 8);
  } else {
    k.light([0, 3, 1], '#fff4e8', wreck ? 8 : 14, 14, { pri: 30 }); k.light([0, 2.7, 7.5], '#fff0e0', 8, 7);
    k.light([-10, 2.7, 1.5], '#fff0e0', 10, 9); k.light([10, 2.7, 3], '#fff0e0', 12, 9); k.light([8.3, 2.6, -1.9], '#fff2e4', 11, 7, { pri: 20 }); k.light([11.3, 2.2, -3.3], '#e4eeff', 9, 6, { pri: 10 });
    k.shaft([11.9, 2.3, -3.3], [9.6, 0, -2.9], 0.9, '#f0f4ff', 0.5);
    k.light([0, 2.5, -3.5], '#e8f0ff', wreck ? 7 : 12, 10);
    for (const x of [-5, -1.6, 1.8, 5.2]) k.shaft([x, 3.0, -5], [x - 2.2, 0, 0.5], 1.3, '#fff4e0', wreck ? 0.9 : 0.8);
  }
  if (!wreck) k.clutter('hotel', [-3.9, 4.6, -2.7, 4.85], { y: 0.85, count: 3, only: ['candle', 'books', 'bowl'], seed: 2 });

  // ------------------------------------------------------------ bound things
  const things = { bathdoor: door(V, { size: [1.4, 2.5], data: { style: 'bath', swing: 1 } }) };
  return {
    things, env: { ceiling: 3.6, looks: { villa_wreck: { exposure: -0.5, haze: 0.01, shafts: 0.9, ambient: 0.3, sat: 0.9, contrast: 1.16 } }, probe: { pos: [0, 1.6, 2.5], box: [-7, 0, -5, 7, 3.6, 5] }, windows: [{ pos: [-4, 1.8, -4], radius: 7 }, { pos: [0, 1.8, -4], radius: 7 }, { pos: [4, 1.8, -4], radius: 7 }, { pos: [-10.2, 1.6, -1.4], radius: 5 }, { pos: [11.2, 1.8, -3.2], radius: 5 }] },
    thing(t) {
      if (t.data?.scale && V.props.has(t.model)) { const h = V.props.create(Object.assign(Object.create(t), { size: [1.2, 3, 1.2], def: { ...t.def, size: undefined } })); if (h) { const g = new k.THREE.Group(); h.root.scale.setScalar(t.data.scale); g.add(h.root); g.userData.update = dt => h.update?.(dt, t); g.userData.dispose = () => h.dispose(); return g; } }
    },
  };
}
