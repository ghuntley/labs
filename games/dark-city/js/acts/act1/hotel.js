// Room 614: a green-tiled bathroom and the shabby bedroom beyond it.
import { define, N, S, E, W, dim, wob, flashK } from './set.js';
import { room, PR, door, leaf, windowIn, porthole, radiator, sconce, rose, framed, vent, lightSwitch, towel, coat, hat, C, tumbler, bottle, beams, reveal } from './arch.js';
import { ART, spiral, text, fill } from './art.js';
import { swingBulb, goldfish, heel, shroud, workLamp, pressCamera, tent } from './pieces.js';
import { circle } from './geo.js';

const H = 3.5;
const WOOD = ['woodDark', { color: 0x33231a, wear: 1.2 }];
const TRIM = ['woodDark', { color: 0x2e2018, wear: 1.2 }];
const PLASTER = ['plaster', { color: 0x6a7062, grime: 1.5 }];
const BPLASTER = ['plaster', { color: 0x6f7c6c, grime: 1.6 }];
const COLD = 0xcfe8d8, AMBER = 0xffa860;

// Where things stand. Shared with the staging.
export const HOTEL = { tub: [-5.05, -1.9], mirror: [-4.1, -3.0], body: [-0.9, 1.3], bodyYaw: 1.2, phone: [0.35, 0.65, -2.55], bed: [1.6, -1.85] };

const look = {
  amb: [0.06, 0.085, 0.085], gnd: [0.035, 0.045, 0.04], lamps: 1, lampCast: 0.25, lampCol: [1, 0.82, 0.58], meter: 0.011, exp: 1.6,
  sat: 0.9, con: 1.14, shadow: [0.78, 1.05, 1.15], mid: [0.93, 1.07, 0.95], high: [1.0, 1.03, 0.95], haze: 0.9, vol: 1.2, fog: 0.012, fogCol: [0.01, 0.016, 0.015],
  rim: [0.07, 0.1, 0.11], fill: [0.065, 0.072, 0.072], vig: 0.95, bloom: 0.17, olive: 0.5,
};

export default define({ look: 'dim', lookOpts: look, env: { probe: [-0.5, 1.6, -0.5], map: 'dim' }, mats: ['woodDark', 'plaster', 'tileGreen', 'brass', 'fabric'] }, (s, k, o) => {
  const police = !!o.police;
  if (police) k.vary({ lookOpts: { ...look, meter: 0.014, amb: [0.07, 0.09, 0.095], lamps: 1.05 } });

  // ---------------------------------------------------------------- pictures
  s.file('lincrusta', { surf: true, kind: 'paint', grime: 0.8, bump: 1.4, flat: 0x24383a, or: 'damask' });
  s.file('greentile', { surf: true, kind: 'glaze', grime: 0.7, flat: 0x2c5a3c, or: 'tileGreen' });
  s.file('bathfloor', { surf: true, kind: 'glaze', grime: 0.8, flat: 0x2c4a30, or: 'tileGreen', finish: { wet: 0.5 } });
  s.pic('city', 768, 512, ART.city({ signs: [['HOTEL', '#ff6a40', 0.3, 0.42], ['BAR', '#60d0a0', 0.78, 0.6]] }), 'lit');
  s.pic('rules', 192, 256, ART.typed('HOUSE RULES', { stamp: 'PAID' }));
  s.pic('n614', 128, 64, (g, w, h) => { fill(g, w, h, '#2a1c12'); text(g, '614', w / 2, h / 2 + 2, 46, { font: 'deco', color: '#c8a050' }); });
  s.pic('spirals', 512, 512, (g, w, h, r) => {
    g.lineCap = 'round';
    for (const [x, y, R, t, r0] of [[256, 256, 235, 3.2, 0.45], [95, 110, 52, 3.5, 0], [420, 400, 60, 4, 0], [410, 105, 38, 3, 0]]) {
      for (let i = 0; i < 4; i++) { g.strokeStyle = `rgba(${58 + i * 6},11,9,${0.45 - i * 0.08})`; g.lineWidth = (R > 100 ? 11 : 7) * (1 - i * 0.18); g.setLineDash([90 + r() * 90, 4 + r() * 8, 30 + r() * 30, 3]); spiral(g, x + i * 1.5, y - i, R, t, { r, wob: 3, ph: x + i * 0.04, r0 }); }
    }
    g.setLineDash([]);
  }, 'clear');
  if (police) for (let i = 1; i <= 5; i++) s.pic('ev' + i, 64, 80, (g, w, h) => { fill(g, w, h, '#c8b060'); text(g, String(i), w / 2, h / 2 + 4, 56, { font: 'sans', weight: 'bold', color: '#111' }); });
  s.sheetOpts = { lit: { k: 1.3 }, clear: { rough: 0.6 } };

  // ---------------------------------------------------------------- shell
  const tile = b => b.img('greentile'), linc = b => b.img('lincrusta');
  const bed = room(s, -3, -3, 3, 3, {
    h: H, wall: PLASTER, floor: ['carpetWorn', { color: 0x3e3a30, grime: 1.4 }], ceil: ['plaster', { color: 0x6e6c60, grime: 1.6 }], trim: TRIM,
    dado: { h: 1.45, mat: linc, tile: [0.62, 1.24], v0: 0.2, rh: 0.08, rd: 0.045 }, skirtH: 0.22, skirtD: 0.03, crownH: 0.26, crownD: 0.22, picture: 2.95,
    gaps: { w: [{ at: -1.4, w: 1.05, h: 2.3, pass: true }], n: [{ at: -1.2, w: 1.3, h: 1.75, y: 0.95, depth: 0.2 }], e: [{ at: -0.2, w: 1.1, h: 1.7, y: 0.95 }], s: [{ at: 1.2, w: 1.05, h: 2.3, reveal: TRIM }] },
  });
  const bath = room(s, -6.5, -3, -3.2, 0.9, {
    h: H, wall: BPLASTER, floor: null, ceil: ['plaster', { color: 0x7a8070, grime: 1.8 }],
    dado: { h: 1.6, mat: tile, tile: 0.8, railMat: ['porcelain', { color: 0x1c3a2a, grime: 1.2 }], prof: PR.bead(0.06, 0.03) }, skirt: false, crownH: 0.2, crownD: 0.2, crownProf: PR.cove(0.22, 0.22),
    revealMat: ['porcelain', { color: 0x2a4a36 }],
    gaps: { e: [{ at: -1.4, w: 1.05, h: 2.3, pass: true, bare: true }], w: [{ at: -1.9, w: 0.9, h: 0.9, y: 1.75, bare: true }] },
  });
  s.slab(-6.7, -3.2, -3, 1.1);
  s.g(b => { b.img('bathfloor'); b.flat(-4.85, 0, -1.05, 3.3, 3.9, { uv: [0, 0, 3.3 / 1.1, 3.9 / 1.1] }); b.use(TRIM); b.box(-3.1, 0, -1.4, 0.24, 0.02, 1.05); });

  // ---------------------------------------------------------------- bathroom
  const [tx, tz] = HOTEL.tub;
  s.solid(tx, 0, tz, 0.72, 0.6, 1.53, { cam: false });
  s.g(b => b.at(tx, 0, tz, 0, () => clawfoot(b)));
  k.thing('bathwater', { at: [tx, 0.44, tz], show: true }, t => {
    t.water('bath', 0, 0, 0, 0.6, 1.42, { shape: 'tub', agitation: 0.3 });
    // murk that clears once the fish is saved
    t.draw(c => {
      const { THREE } = c, cv = document.createElement('canvas'); cv.width = 64; cv.height = 128; const g = cv.getContext('2d');
      g.filter = 'blur(5px)'; g.fillStyle = '#fff'; g.beginPath(); g.roundRect ? g.roundRect(10, 10, 44, 108, 20) : g.rect(10, 10, 44, 108); g.fill();
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 1.5).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x5a5a48, alphaMap: new THREE.CanvasTexture(cv), transparent: true, opacity: 0.7, roughness: 0.2, depthWrite: false }));
      m.position.y = 0.004; m.renderOrder = 3; m.userData.own = m.userData.ownMat = true; c.root.add(m);
      const set = v => { m.material.opacity = 0.72 * (1 - v); m.visible = v < 0.99; };
      set(police ? 1 : c.thing.v);
      return { set: v => set(police ? 1 : v), dispose: () => m.material.alphaMap.dispose() };
    });
  });
  s.emit('drips', tx, 0.62, tz - 0.68, 0.05, { rate: 0.8 });

  // porthole over the tub
  bath.w.on(-1.9, b => {
    porthole(b, 0.45, 2.2, { wall: BPLASTER, mat: ['iron', { color: 0x3a3a34 }], spokes: 0, d: 0.3, pane: ['glassFrosted', { emit: 0x9ac8c0, emitK: 0.9, color: 0x607a78 }] });
    b.use('iron', { color: 0x3a3a34 }); b.ring(0, 2.2, -0.15, 0.2, 0.014); for (let i = 0; i < 4; i++) b.box(0, 2.2, -0.15, 0.9, 0.022, 0.025, { rz: i * Math.PI / 4 + 0.39, c: true, bev: 0 });
  });
  bath.w.beam(-1.9, 2.2, [0.85, 0.85], 'bars', 260, 0xa8d0d0, { drop: 0.75, slant: 0.25, slats: 4, shaft: { shape: 'beam', radius: 0.42, size: undefined, length: 3.6, intensity: 0.7, spread: 0.3 } });

  // basin and round mirror
  const mx = HOTEL.mirror[0];
  s.prop('sink', mx, -2.72, S, { variant: 'plain' });
  s.prop('wallMirror', mx, -2.99, S, { y: 1.28, variant: 'round', s: 1.15 });
  bath.n.on(mx, b => {
    b.use('chrome', { grime: 1.5 }); b.turn(0, 1.625, 0, [[0.36, 0], [0.37, 0.03], [0.35, 0.055], [0.33, 0.05]], { seg: 40 });
    sconce(b, 0.62, 1.85, { kind: 'tulip', glow: 0xe8f0c8, k: 2.6 });
    // glass shelf with the leavings of other guests
    b.with('glass', () => b.box(-0.75, 1.3, 0.08, 0.5, 0.012, 0.14));
    b.with('chrome', () => { for (const q of [-0.95, -0.55]) b.box(q, 1.26, 0.06, 0.015, 0.04, 0.12); });
    bottle(b, -0.9, 1.312, 0.08, 0x5a3a14, 0.55, 1); bottle(b, -0.78, 1.312, 0.07, 0x2a5a4a, 0.45, 2); tumbler(b, -0.62, 1.312, 0.08, 0x6a6a50);
    // exposed plumbing
    b.use('copper', { grime: 1.6, color: 0x6a5040 });
    b.pipe([[-1.9, 0, 0.06], [-1.9, 2.9, 0.06], [-1.9, 3.2, 0.06], [0.85, 3.2, 0.06]], 0.022, { flange: 1.1 });
    b.pipe([[-1.8, 0, 0.06], [-1.8, 3.08, 0.06], [0.85, 3.08, 0.06]], 0.016, { flange: 1.4 });
    b.pipe([[-0.1, 0.5, 0.05], [-0.1, 0.3, 0.05], [-1.8, 0.3, 0.05]], 0.014); b.pipe([[0.1, 0.5, 0.05], [0.1, 0.22, 0.05], [-1.9, 0.22, 0.05]], 0.014);
  });
  bath.n.light(mx + 0.62, 1.95, 0.35, 3.5, 0xe0ecc8, 4.5);
  // high cistern and pan in the far corner
  s.prop('toilet', -6.12, 0.25, E, { variant: 'poor' });
  bath.w.on(0.25, b => {
    b.use('porcelain', { color: 0xa8a490, grime: 1.5 }); b.box(0, 2.25, 0.13, 0.5, 0.3, 0.24, { bev: 0.02 });
    b.use('iron'); b.pipe([[0, 2.25, 0.08], [0, 0.75, 0.08], [0, 0.7, 0.2]], 0.022); for (const q of [-0.18, 0.18]) b.beam([q, 2.25, 0.2], [q, 2.05, 0.01], 0.02);
    b.use('brass'); b.cyl(0.22, 1.6, 0.2, 0.004, 0.65, { seg: 4 }); b.with('porcelain', () => b.cyl(0.22, 1.52, 0.2, 0.015, 0.09, { seg: 8 }));
  });
  bath.w.on(-0.75, b => { b.use('chrome', { grime: 1.4 }); b.rod([-0.35, 1.25, 0.1], [0.35, 1.25, 0.1], 0.012); for (const q of [-0.33, 0.33]) b.rod([q, 1.25, 0], [q, 1.25, 0.1], 0.01); towel(b, -0.05, 1.26, 0.1, 0.45, 0.6, 0x9a9684); });
  // tiled pier and a blind door on the south wall, as in the long view of the room
  bath.s.on(-5.2, b => {
    door(b, { mat: WOOD, transom: 0.4, glow: 0xd8b070, k: 0.35, bars: 1 });
  });
  bath.s.on(-3.9, b => { radiator(b, 0, 0.7, 0.7, { mat: ['painted', { color: 0x5a6458, wear: 1.6 }] }); });
  bath.s.on(-6.1, b => { b.use('iron', { grime: 1.5 }); b.pipe([[0, 0, 0.1], [0, H, 0.1]], 0.05, { flange: 1.2 }); });
  bath.e.on(null, b => { b.use(TRIM); const x = bath.e.l(-1.4); b.frame(PR.casing(0.11, 0.03), x, 1.15, 0, 1.05, 2.3, { open: true }); lightSwitch(b, x + 0.8); });
  s.g(b => {
    // floor drain and ceiling pipes
    b.use('iron'); b.cyl(-4.6, 0, -0.6, 0.16, 0.006, { seg: 20 }); b.with('rubber', () => { for (let i = -2; i <= 2; i++) b.box(-4.6 + i * 0.045, 0.006, -0.6, 0.02, 0.002, 0.2 - Math.abs(i) * 0.04, { bev: 0 }); });
    b.use('iron', { color: 0x4a4a40 }); b.pipe([[-6.5, 3.25, 0.5], [-3.2, 3.25, 0.5]], 0.035, { flange: 1.2 }); b.pipe([[-6.5, 3.3, 0.36], [-3.2, 3.3, 0.36]], 0.02);
    rose(b, -4.35, H, -0.85, 0.25);
    // a slatted duckboard by the tub
    b.use('wood', { color: 0x4a3a2a, grime: 1.5 }); for (let i = 0; i < 6; i++) b.box(-5.75 + 0, 0.02, -2.3 + i * 0.13, 0.4, 0.02, 0.1, { bev: 0.004 });
  });
  k.thing('bulb', { at: [-4.35, H, -0.85], size: 0.3, lift: -1 }, t => t.draw(swingBulb(0.85, { color: COLD, i: police ? 14 : 12, range: 9, amp: police ? 0.35 : 1 })));
  s.light(-4.2, 1.2, 0.2, 2.2, 0x80b0a0, 5, { haze: 0 });

  // the chair with his clothes
  s.prop('chair', -3.75, 0.35, -2.5, { variant: 'bentwood', solid: false });
  k.mark('chairB', -3.75, 0.35, -2.5);
  k.item('clothes', 'clothes', -3.75, 0.45, 0.35, 0.4);
  k.within('clothes', t => t.draw(s.piece(b => { b.at(0, 0, 0, -2.9, () => { towel(b, 0, 0.45, -0.22, 0.36, 0.4, 0x6a6458); }); })));
  k.thing('syringe', { at: [-4.5, 0.0, -0.9], yaw: 0.8, lift: 0.05, size: 0.25 }, t => {
    t.draw(async c => { const m = await c.props.held('syringe', { frame: 'rest' }); if (m) { c.root.add(m); m.rotation.y = 0.3; } });
    t.draw(s.piece(b => {
      b.use('glass', { opacity: 0.3 }); for (let i = 0; i < 9; i++) { const a = i * 2.4, d = 0.08 + (i % 4) * 0.05; b.box(Math.cos(a) * d, 0.002, Math.sin(a) * d, 0.03, 0.004, 0.015, { yaw: a, bev: 0 }); }
      b.glow(0xffb030, 2.5); b.ball(0.1, 0.006, 0.05, 0.012, { sy: 0.4, seg: 8 }); b.ball(0.14, 0.004, 0.02, 0.006, { sy: 0.4, seg: 6 });
    }));
  });
  s.bit('towel', -6.0, 0, -0.5, 0.7); s.bit('soap', -4.4, 0, -2.6, 1);
  s.decal('puddle', -4.45, 0.004, -1.5, 1.1, { opacity: 0.8 }); s.decal('puddle', -4.0, 0.004, -1.2, 0.7, { opacity: 0.7 });
  bath.n.decal('leak', -5.6, 2.6, 1.6); bath.w.decal('stain', -0.4, 2.7, 1.3); bath.s.decal('stain', -4.2, 2.6, 1.5); bath.e.decal('leak', 0.2, 2.7, 1.4);
  s.decal('stain', -5.5, H - 0.004, -2.2, 1.8, { n: [0, -1, 0] });
  s.emit('haze', -4.8, 1.6, -1.2, [3, 2.5, 3.5], { rate: 0.5 });

  k.mark('tub', tx, tz - 0.12, S, 0.17); k.mark('tubside', -4.3, -1.8, E); k.mark('mirror', mx, -2.1, N); k.mark('bathdoor', -2.5, -1.4, E);

  // ---------------------------------------------------------------- bedroom
  // the bathroom door stands open against the wall side
  s.g(b => {
    b.at(-3.27, 0, -1.4 - 0.56, W, () => b.at(0, 0, 0, Math.PI - 0.1, () => b.at(0.5, 0, 0, 0, () => leaf(b, 1.0, 2.28, { mat: WOOD }))));
    // transom light over the opening
    b.at(-3, 0, -1.4, E, () => { b.use(TRIM); b.frame(PR.casing(0.1, 0.03), 0, 2.68, 0, 1.05, 0.42); b.with(['glassFrosted', { emit: COLD, emitK: 0.5, color: 0x708078 }], () => b.face(0, 2.68, 0.01, 1.05, 0.42)); b.box(0, 2.47, 0.02, 0.03, 0.42, 0.03); });
  });

  // fishbowl table
  s.prop('nightstand', -2.72, -0.4, E, { variant: 'poor' });
  k.item('bowl', 'fishbowl', -2.68, 0.65, -0.4);
  k.thing('flop', { at: [-2.1, 0, -0.5], show: false, size: 0.2 }, t => t.draw(goldfish(true)));
  k.thing('swim', { at: [tx, 0.36, tz + 0.1], show: false, size: 0.2 }, t => t.draw(goldfish(false, { rx: 0.11, rz: 0.2 })));
  // what is left of the bowl
  k.draw(async c => {
    await s.piece(b => {
      b.use('glass', { opacity: 0.35, color: 0x809890 });
      for (let i = 0; i < 30; i++) { const a = b.r() * 6.28, d = b.r() ** 1.5 * 0.45, z = 0.01 + b.r() * 0.03; b.at(-2.2 + Math.cos(a) * d, 0.004, -0.55 + Math.sin(a) * d, a, () => b.prism([[0, 0], [z, 0.01], [z * 0.4, z * 0.8]], 0.004)); }
      b.lathe(-2.3, 0, -0.5, [[0.06, 0], [0.09, 0.03], [0.085, 0.033], [0.055, 0.006], [0, 0.006]], { seg: 12, arc: 4 });
    })(c);
    const g = c.root; c.R.decal?.('puddle', [-2.2, 0.004, -0.55], [0, 1, 0], 1.1, { parent: g, opacity: 0.9 });
    return { update() { g.visible = !c.game.things.bowl.show; } };
  });

  // bed
  const [bx, bz] = HOTEL.bed;
  s.solid(bx, 0, bz, 1.4, 0.9, 2.0, { cam: false });
  s.g(b => b.at(bx, 0, bz, 0, () => ironBed(b, police)));
  s.prop('nightstand', 0.45, -2.72, S, { variant: 'plain' });
  s.prop('lampTable', 0.56, -2.8, 0, { y: 0.65, variant: 'plain', s: 0.95 });
  s.lamp('bedlamp', 0.56, 1.12, -2.62, { color: AMBER, intensity: 5, range: 7.5, priority: 1 });
  s.light(0.56, 1.5, -2.75, 1.5, AMBER, 3, { haze: 0.5 });
  k.item('phone', 'phone', 0.36, 0.65, -2.62, 0.3);
  s.put('ashtray', 0.3, 0.65, -2.84, 0, { variant: 'poor' });
  s.g(b => { tumbler(b, 0.62, 0.65, -2.6); b.use('rubber'); b.tube([[0.36, 0.66, -2.72], [0.3, 0.66, -2.93], [0.25, 0.3, -2.96], [0.1, 0.01, -2.9], [-0.3, 0.01, -2.95]], 0.005); });

  // suitcase lying on the bed; v opens the lid
  k.thing('suitcase', { at: [1.4, 0.57, -1.45], yaw: -1.45, lift: 0.12, size: 0.35, prop: 'suitcase' }, t => t.prop('suitcase', 0, 0, 0, { y: 0.105, z: 0, rx: -Math.PI / 2, solid: false, ready: m => { m.position.z = 0.2; } }));
  k.thing('postcard', { at: [1.4, 0.755, -1.42], yaw: -1.5, lift: 0.05, size: 0.15, show: false }, t => t.picture('postcard', 0, 0.01, 0, 0.15, 0.1, 0, { rx: -Math.PI / 2, px: 512, lit: 0.25 }));

  // wardrobe with oval cane panels
  k.thing('closet', { at: [2.66, 0, 1.6], yaw: W, solid: [1.15, 2.1, 0.6], lift: 1.2, size: 0.8, v: police ? 0.8 : 0 }, t => t.draw(wardrobe(s)));

  // dresser, oval cheval mirror, sconce
  s.prop('dresser', -1.2, 2.72, N, { variant: 'plain', state: { open: 0.25 } });
  s.puts([['bottle', -1.55, 0.9, 2.75, 0, 'poor'], ['cup', -1.35, 0.9, 2.65, 0, 'glass'], ['papers', -0.95, 0.9, 2.7, 2.8, 'letters'], ['vase', -0.8, 0.9, 2.82, 0, 'empty']]);
  s.g(b => b.at(-2.45, 0, 2.55, 2.5, () => cheval(b)));
  bed.s.on(-2.0, b => sconce(b, 0, 1.95, { kind: 'down', glow: 0xffd8a0, k: 2.2 }));
  bed.s.light(-2.0, 1.9, 0.4, 2.6, 0xffc890, 5);
  s.prop('frame', -1.2, 2.99, N, { y: 1.6, variant: 'poor', s: 1.1, rz: 0.04 });
  s.prop('frame', 1.6, -2.99, S, { y: 1.75, variant: 'sea', s: 1.2 });
  s.thing('shoe', { at: [0.2, 0, 0.6], yaw: 1.1, lift: 0.07, size: 0.15 }, b => b.at(0, 0.035, 0, 0, () => heel(b), 0, 1.35));

  // windows
  bed.n.on(-1.2, b => { windowIn(b, 1.3, 1.75, 0.95, { mat: ['woodPainted', { color: 0x4a4a3c }], view: 'city', back: 2.5, blinds: 0.62, crooked: 0.03, tilt: 0.7, cols: 2, rows: 1 }); radiator(b, 0, 1.0, 0.68); });
  bed.n.beam(-1.2, 1.85, [1.3, 1.7], 'blinds', police ? 160 : 300, 0xe0b070, { drop: 0.55, slant: 0.35, slats: 13, priority: 2, vol: 1.3 });
  bed.n.light(-1.2, 2.0, 0.6, 2.0, 0xff7040, 5, { flicker: 'neon', cast: false });
  bed.e.on(-0.2, b => windowIn(b, 1.1, 1.7, 0.95, { mat: ['woodPainted', { color: 0x4a4a3c }], view: 'city', back: 2, vk: 0.6, curtain: 0x3e3424, tie: 0.4, valance: true, shade: 0.35, rows: 1 }));
  bed.e.beam(-0.2, 1.7, [1.0, 1.5], 'window', 120, 0x7898b8, { drop: 0.6, slant: -0.5, shadow: false, shaft: { length: 4, intensity: 0.35 } });

  // entrance, with a glimpse of corridor behind for those who come and go
  bed.s.on(1.2, b => {
    b.use(TRIM); b.frame(PR.casing(0.13, 0.04), 0, 1.42, 0, 1.05, 2.84, { open: true });
    b.box(0, 2.3, 0.0, 1.05, 0.08, 0.1); b.mould(PR.cap(0.07, 0.1), -0.72, 0.72, 2.97);
    b.with(['glassFrosted', { emit: 0xffc070, emitK: 0.55, color: 0x8a7a58 }], () => b.face(0, 2.61, -0.03, 1.05, 0.46));
    for (const q of [-0.18, 0.18]) b.box(q, 2.38, -0.01, 0.03, 0.46, 0.03, { bev: 0 });
    // the corridor outside
    b.at(0, 0, -0.2, 0, () => {
      b.use(['carpet', { color: 0x4a2420 }]); b.flat(0, 0, -1.1, 7, 2.2);
      b.use(['plaster', { color: 0x5a5c50 }]); b.flat(0, 3, -1.1, 7, 2.2, { down: true }); b.face(0, 1.5, -2.2, 7, 3);
      b.at(0, 0, 0, Math.PI, () => { b.face(-2.01, 1.5, 0, 2.97, 3); b.face(2.01, 1.5, 0, 2.97, 3); b.face(0, 2.65, 0, 1.05, 0.7); });
      for (const q of [-1, 1]) b.at(q * 3.5, 0, -1.1, -q * Math.PI / 2, () => b.face(0, 1.5, 0, 2.2, 3));
      b.at(0, 0, -2.2, 0, () => { b.use(['paneling', { color: 0x2e2018 }]); b.face(0, 0.6, 0.01, 7, 1.2); b.use(TRIM); b.mould(PR.rail(), -3.5, 3.5, 1.18); b.at(1.3, 0, 0, 0, () => door(b, { mat: WOOD, head: false })); sconce(b, -0.9, 2.0, { kind: 'down' }); });
    });
    lightSwitch(b, -0.85);
    framed(b, 'rules', 0.98, 1.75, 0.24, 0.32, { fw: 0.02, mat: TRIM });
  });
  s.light(1.6, 2.2, 4.2, 5, 0xffc080, 5, { bounce: 0.5 });
  k.thing('entry', { at: [1.2 + 0.51, 0, 3.08], yaw: N, v: police ? 0.55 : 0, size: 0.8, lift: 1.2 }, t => t.draw(s.piece(b => {
    b.at(0.5, 0, 0, 0, () => { leaf(b, 1.0, 2.28, { mat: WOOD }); b.card('n614', 0, 1.75, 0.03, 0.2, 0.1); });
  }, { then: g => ({ set: v => { g.rotation.y = -v * 1.6; } }) })));
  // hooks and a stranger's hat
  bed.s.on(2.55, b => { b.use(TRIM); b.box(0, 1.75, 0.015, 0.5, 0.1, 0.03); b.use('brass'); for (const q of [-0.15, 0.15]) b.rod([q, 1.8, 0.02], [q, 1.86, 0.1], 0.008); b.at(0.15, 1.86, 0.1, 0, () => hat(b, 0, 0, 0, 0x3a2a2a, 0.9), 1.3); }, 1);

  // architecture that leans a little: a boxed-in flue and ceiling beams
  s.g(b => {
    beams(b, -3, -3, 3, 3, H, 2, { alongX: true, mat: ['plaster', { color: 0x66645a, grime: 1.5 }], w: 0.22, d: 0.16 });
    b.use(PLASTER); b.at(-3, 0, 1.2, E, () => { b.extrude([[-0.5, 0], [0.5, 0], [0.42, H], [-0.56, H]], 0.22, 0, 0, 0, { noback: true }); b.at(-0.03, 0, 0.22, 0, () => { linc(b); b.face(0.02, 0.82, 0.003, 0.96, 1.25, { uv: [0, 0, 1.55, 1] }); b.use(TRIM); b.mould(PR.rail(0.08, 0.045), -0.48, 0.5, 1.42); b.mould(PR.skirt(0.22, 0.03), -0.47, 0.53); vent(b, 0, 2.6, 0.4, 0.25); }); });
    b.use('iron', { color: 0x55504a }); b.pipe([[2.9, 0, -2.9], [2.9, H, -2.9]], 0.03, { flange: 1.5 });
    b.pipe([[-0.7, 0.12, -2.86], [-0.55, 0.12, -2.86], [-0.55, 0, -2.86]], 0.015);
  });
  s.solid(-2.9, 0, 1.2, 0.25, H, 1.0);
  s.prop('armchair', -2.3, 1.25, E + 0.25, { variant: 'poor', color: 0x4a4a3a, s: 0.95 });

  // the body
  const [vx, vz] = HOTEL.body;
  s.thing('victim', { at: [vx, 0, vz], yaw: HOTEL.bodyYaw, lift: 0.3, size: 0.9 }, b => shroud(b, { color: police ? 0x6c6a64 : 0x5e584e }));
  s.g(b => b.lie('spirals', vx, 0.008, vz, 2.7, 2.7, 0.4));
  s.decal('blood', vx + 0.45, 0.01, vz + 0.4, 0.8); s.decal('smear', 0.25, 0.01, 1.0, 0.6);
  k.thing('knife', { at: [0.05, 0.005, 1.75], yaw: 2.2, lift: 0.05, size: 0.25 }, t => t.draw(async c => { const m = await c.props.held('knife', { frame: 'rest' }); if (m) { m.scale.setScalar(1.2); c.root.add(m); } }));
  // a pool of cold light that finds the body when John does
  k.thing('reveal', { at: [vx, 0, vz], lamp: true, v: 0 }, t => t.light(0.6, 3.2, -0.6, { type: 'spot', target: [0, 0, 0], color: 0xb8c8d8, intensity: 34, range: 9, angle: 0.62, penumbra: 0.8, haze: 0.2 }));
  s.fill(2.2, 0xe8dcc8);

  s.marks([['door', 1.2, 2.4, S], ['inside', 1.2, 2.0, N], ['start', -4.3, -1.8, E], ['mid', 0.3, -0.3, S], ['bybed', 0.5, -1.75, 1.9], ['byphone', 0.15, -2.05, N],
    ['window', -1.2, -2.3, N], ['wardrobe', 1.85, 1.6, E], ['bybody', 0.2, 0.9, W - 0.4], ['a', -1.8, 0.2, E], ['b', 1.8, 0.4, W], ['c', -1.5, 2.2, N + 0.6], ['corner', -2.5, 2.2, 2.4]]);

  // wear and leavings
  for (const [x, z, r] of [[0.5, 0.2, 1.6], [-1.5, -1.5, 1.2], [1.2, 2.3, 1.3], [1.8, -0.4, 1.0]]) s.decal(r > 1.25 ? 'grime' : 'stain', x, 0.005, z, r);
  bed.n.decal('leak', 0.4, 2.7, 1.5); bed.e.decal('leak', -1.6, 2.6, 1.6); bed.s.decal('leak', 0.0, 2.7, 1.4); bed.w.decal('stain', -0.2, 2.5, 1.4); bed.e.decal('grime', 2.5, 2.6, 1.0);
  s.decal('stain', 1.5, H - 0.004, 1.5, 2.2, { n: [0, -1, 0] }); s.decal('grime', -1.5, H - 0.004, -1.5, 2, { n: [0, -1, 0] });
  s.bit('newspaper', 2.6, 0, -0.5, 0.4); s.bit('bottleDown', 0.75, 0, -0.75, 1.2); s.bit('clothes', 2.55, 0, 0.55, 0.3); s.bit('wastebin', -0.35, 0, 2.75); s.bit('hatbox', 2.68, 2.2, 1.4, 0.4, { keep: true }); s.bit('case', 2.7, 2.2, 1.85, 1.57, { keep: true, s: 0.8 });
  s.bit('butts', -1.0, 0, -2.5); s.rest('card', -2.75, 0.005, 2.1, 0.6);
  s.emit('motes', -0.8, 1.5, -1.5, [2.5, 2, 2.5], { rate: 0.8 });

  if (police) {
    s.decal('footprints', -2.75, 0.008, -1.25, [0.7, 1.6], { rot: 1.9, opacity: 0.8 }); s.decal('footprints', -3.7, 0.008, -1.5, [0.7, 1.4], { rot: 1.7, opacity: 0.8 });
    s.g(b => {
      b.at(0.9, 0, 2.45, Math.atan2(vx - 0.9, vz - 2.45), () => workLamp(b, 2.0, 0.75));
      b.at(-2.45, 0, 0.4, Math.atan2(vx + 2.45, vz - 0.4) + 0.2, () => pressCamera(b));
      [[0.25, 1.85], [-2.0, -0.75], [0.4, 0.45], [-1.9, 1.0], [-0.3, 2.2]].forEach(([x, z], i) => tent(b, x, z, 'ev' + (i + 1), i * 1.3));
      // a kit case open on the floor
      b.at(2.3, 0, 0.3, 0.4, () => { C.leather(b, 0x2a1c14); b.box(0, 0, 0, 0.5, 0.14, 0.34, { bev: 0.01 }); b.box(0, 0.14, -0.17, 0.5, 0.32, 0.04, { rx: -0.2 }); C.cloth(b, 0x4a1a1a); b.box(0, 0.14, 0, 0.46, 0.005, 0.3, { bev: 0 }); for (let i = 0; i < 4; i++) bottle(b, -0.15 + i * 0.1, 0.14, 0.02, [0x222222, 0x8a8a80, 0x5a3a20, 0x304050][i], 0.4, 1); });
    });
    s.solid(0.9, 0, 2.45, 0.4, 1.5, 0.4, { cam: false }); s.solid(-2.45, 0, 0.4, 0.4, 1.4, 0.4, { cam: false });
    s.spot(0.75, 1.95, 2.35, [vx, 0, vz], 16, 0xfff0dc, 0.6, { shadow: false, priority: 1, penumbra: 0.5 });
    s.light(0.3, 2.9, 0.3, 7, 0xf0e8d8, 8);
    s.puts([['papers', 1.5, 0.57, -1.6, 0.4, 'evidence'], ['papers', 1.9, 0.57, -1.2, 1.9, 'evidence']]);
    s.rest('clipboard', 1.4, 0.58, -2.1, 0.8); s.rest('magnifier', 1.9, 0.58, -1.9, 2);
    // the photographer's flash, now and then
    s.hook(c => { let next = 3; return { update(dt, t) { if (t > next) { next = t + 5 + ((t * 7.3) % 4); if (flashK(c) > 0 && !c.R.capture) c.R.flash?.([-2.1, 1.6, 0.5], 0xe8f0ff, 30, 0.25, 8); } } }; }, 1);
  }

  // ---------------------------------------------------------------- shots
  k.shot('wide', [1.5, 2.6, 2.8], [-1.3, 0.8, -1.3], { fov: 60, to: [1.35, 2.45, 2.6], dur: 8 });
  k.shot('bath', [tx + 0.25, 3.3, tz + 0.25], [tx, 0.3, tz], { fov: 62, to: [tx + 0.5, 2.7, tz + 0.6], at2: [tx, 0.5, tz - 0.1], dur: 7, roll: 0.5, roll2: 0.25 });
  k.shot('top', [-0.6, 3.35, 1.0], [vx, 0, vz], { fov: 62, to: [-0.75, 2.9, 1.1], dur: 5, roll: 0.3, roll2: 0.42 });
  k.bounds = [-6.5, 0, -3, 3, H, 3];
  s.inherit();
});

// ---------------------------------------------------------------- furniture of this room
function ironBed(b, tidy) {
  const w = 0.72, L = 1.02, brass = ['brass', { color: 0x8a7040, grime: 1.6 }];
  b.use(brass);
  for (const [z, h] of [[-L, 1.25], [L, 0.95]]) {
    for (const q of [-1, 1]) { b.cyl(q * w, 0, z, 0.024, h, { seg: 10 }); b.lathe(q * w, h, z, [[0.024, 0], [0.045, 0.03], [0.04, 0.07], [0.015, 0.1], [0, 0.13]], { seg: 10 }); b.cyl(q * w, 0.3, z, 0.034, 0.06, { seg: 8 }); }
    const P = []; for (let i = 0; i <= 12; i++) { const u = i / 12 * 2 - 1; P.push([u * w, h - 0.12 + 0.14 * (1 - u * u), z]); }
    b.tube(P, 0.018, { n: 16 }); b.tube(P.map(p => [p[0], p[1] - 0.16 - 0.05 * (1 - (p[0] / w) ** 2), z]), 0.012, { n: 16 });
    b.rod([-w, 0.36, z], [w, 0.36, z], 0.016);
    const n = b.level ? 9 : 5;
    for (let i = 1; i < n; i++) { const u = i / n * 2 - 1, top = h - 0.28 + 0.09 * (1 - u * u); b.rod([u * w, 0.36, z], [u * w, top, z], 0.008, { seg: 5 }); if (b.level > 1) { b.ball(u * w, (0.36 + top) / 2 + 0.1, z, 0.018, { seg: 6, sy: 1.6 }); if (i < n - 1) b.ring((u + 1 / n) * w, h - 0.2 + 0.11 * (1 - u * u), z, 0.06, 0.006, { seg: 12 }); } }
  }
  b.use('iron'); for (const q of [-1, 1]) b.box(q * w, 0.3, 0, 0.03, 0.08, L * 2);
  // mattress and bedding
  b.use('fabric', { color: 0x8a8474, grime: 1.3 }); b.box(0, 0.36, 0, 1.38, 0.18, 1.98, { bev: 0.05 });
  b.use('fabric', { color: 0x4e4a3a, sheen: 0.6, grime: 1.2 });
  const n = b.level > 1 ? 36 : 14;
  b.grid(n, n, (u, v) => {
    const x = (u - 0.5) * 1.9, z = -0.45 + v * 1.75, ox = Math.max(0, Math.abs(x) - 0.68), oz = Math.max(0, z - 0.97), over = Math.max(ox, oz);
    const rumple = (Math.sin(x * 9 + z * 5) * Math.sin(z * 7 - x * 3) * 0.018 + Math.sin(x * 21 + z * 13) * 0.005) * (tidy ? 0.6 : 1.3) + (z < -0.3 ? 0.03 : 0);
    const px = Math.sign(x) * Math.min(Math.abs(x), 0.7) + Math.sign(x) * Math.min(ox, 0.03) + Math.sin(z * 14) * 0.012 * Math.min(1, ox * 8), pz = Math.min(z, 0.985);
    return [px, 0.555 + rumple * (over > 0 ? 0.3 : 1) - Math.min(over, 0.3) - (oz > 0 ? -oz * 0.6 : 0), pz, 0.8 + rumple * 8];
  }, { flip: true, two: true });
  b.use('fabric', { color: 0xa8a290, grime: 1.2 });
  for (const q of [-1, 1]) b.at(q * 0.33, 0.6, -0.74, q * 0.08, () => b.ball(0, 0, 0, 0.3, { sy: 0.28, sz: 0.62, seg: 14 }), -0.15);
  b.box(0, 0.545, -0.5, 1.4, 0.04, 0.22, { bev: 0.018 });
  b.shadeAt(0, 0, 0, 2.0, 2.6);
}

function cheval(b) {
  b.use(WOOD);
  for (const q of [-1, 1]) { b.lathe(q * 0.36, 0, 0, [[0.03, 0], [0.03, 0.1], [0.018, 0.2], [0.022, 0.9], [0.016, 1.5], [0.03, 1.55], [0, 1.62]], { seg: 8 }); b.box(q * 0.36, 0, 0, 0.05, 0.06, 0.5); }
  b.rod([-0.36, 0.35, 0], [0.36, 0.35, 0], 0.015);
  b.at(0, 1.2, 0, 0, () => {
    b.ring(0, 0, 0, 0.31, 0.03, { sy: 1.45, seg: 32 });
    b.use('mirror', { color: 0x8a9090, rough: 0.12 }); b.disc(0, 0, 0, 0.3, { ry: 0.435, seg: 32 });
    b.use(WOOD); b.disc(0, 0, -0.01, 0.31, { ry: 0.45, seg: 24, back: true });
  }, -0.08);
}

const wardrobe = s => async c => {
  const w = 1.2, h = 2.15, d = 0.6, wood = ['woodDark', { color: 0x3e2a1c, wear: 1.2 }];
  await s.piece(b => {
    b.use(wood);
    b.box(0, 0, 0, w, 0.14, d); b.box(0, h - 0.1, 0, w + 0.04, 0.1, d + 0.02);
    for (let i = 0; i < 4; i++) { const L = i % 2 ? d : w, off = i % 2 ? w / 2 : d / 2; if (i === 2) continue; b.at(0, 0, 0, i * Math.PI / 2, () => b.mould(PR.crown(0.1, 0.06), -L / 2, L / 2, h + 0.06, off, { m0: -1, m1: -1 })); }
    for (const q of [-1, 1]) b.box(q * (w / 2 - 0.02), 0.14, 0, 0.04, h - 0.24, d);
    b.box(0, 0.14, -d / 2 + 0.01, w, h - 0.24, 0.02, { k: 0.5 }); b.box(0, 1.82, 0, w - 0.08, 0.025, d - 0.04);
    b.extrude([[-0.4, 0], ...Array.from({ length: 9 }, (_, i) => [-0.4 + i * 0.1, 0.04 + 0.1 * Math.sin(i / 8 * Math.PI)]), [0.4, 0]], 0.03, 0, h, d / 2 - 0.03);
    b.use('brass'); b.rod([-w / 2 + 0.04, 1.72, 0], [w / 2 - 0.04, 1.72, 0], 0.012);
    b.at(-0.2, 0, -0.08, 0.25, () => coat(b, 0, 1.68, 0, 0x6e6450, 1.15)); b.at(0.25, 0, -0.12, -0.3, () => coat(b, 0, 1.68, 0, 0x2e3034, 0.9));
    b.shadeAt(0, 0, 0.05, 1.6, 1.0);
  })(c);
  const doors = [];
  for (const q of [-1, 1]) await s.piece(b => {
    const dw = w / 2 - 0.01, x = -q * dw / 2;
    b.use(wood);
    const hole = circle(0.17, 20, x, 1.5, 0.3);
    b.extrude([[x - dw / 2, 0.15], [x + dw / 2, 0.15], [x + dw / 2, h - 0.11], [x - dw / 2, h - 0.11]], 0.035, 0, 0, -0.017, { holes: [hole] });
    b.ring(x, 1.5, 0.02, 0.175, 0.018, { sy: 1.74, seg: 28 });
    b.box(x, 0.3, 0.02, dw - 0.2, 0.7, 0.015, { bev: 0.01 });
    b.use('fabric', { color: 0x6a5a40 }); b.disc(x, 1.5, 0, 0.17, { ry: 0.3, seg: 20 }); b.disc(x, 1.5, -0.005, 0.17, { ry: 0.3, seg: 20, back: true });
    if (b.level) { b.use('woodDark'); for (let i = -3; i <= 3; i++) { const e = Math.sqrt(1 - (i / 3.6) ** 2); b.box(x + i * 0.047, 1.5, 0.006, 0.006, 0.58 * e, 0.006, { c: true, bev: 0 }); b.box(x, 1.5 + i * 0.083, 0.006, 0.33 * e, 0.006, 0.006, { c: true, bev: 0 }); } }
    b.use('brass'); b.ball(-q * (dw - 0.05), 1.1, 0.04, 0.02, { seg: 8 });
  }, { at: [q * w / 2, 0, d / 2], then: g => { doors.push([g, q]); } })(c);
  return { set: v => { for (const [g, q] of doors) g.rotation.y = q * v * (q < 0 ? 1.9 : 1.5); } };
};

// A clawfoot bath along Z, taps at -Z. The shell is one profile swept round a stadium.
function clawfoot(b) {
  const R = 0.4, half = 0.45, n = b.level > 1 ? 56 : b.level ? 32 : 20;
  // [inset from the rim, height, shade]
  const sweep = (prof) => b.grid(n, prof.length - 1, (u, v) => {
    const [ins, y, k = 1] = prof[Math.round(v * (prof.length - 1))], r = Math.max(0.004, R - ins), per = 2 * Math.PI * R + 4 * half;
    let d = u * per, x, z; const q = Math.PI * R;
    if (d < q) { const a = d / R; x = Math.cos(a) * r; z = -half - Math.sin(a) * r; }
    else if ((d -= q) < 2 * half) { x = -r; z = -half + d; }
    else if ((d -= 2 * half) < q) { const a = Math.PI + d / R; x = Math.cos(a) * r; z = half - Math.sin(a) * r; }
    else { x = r; z = half - (d - q); }
    return [x, y, z, k];
  });
  b.use('enamel', { color: 0x8e8c7c, grime: 0.6 });
  sweep([[0.4, 0.13, 0.5], [0.2, 0.13, 0.6], [0.13, 0.15, 0.7], [0.085, 0.2, 0.8], [0.06, 0.3, 0.9], [0.04, 0.45], [0.03, 0.57]]);
  b.use('porcelain', { color: 0xc8c4b4, grime: 1 });
  sweep([[0.03, 0.565, 0.7], [0.005, 0.57, 0.8], [-0.004, 0.585], [0.004, 0.602], [0.025, 0.61], [0.05, 0.605], [0.065, 0.585], [0.072, 0.54], [0.085, 0.45, 0.92], [0.1, 0.33, 0.85], [0.125, 0.24, 0.8], [0.17, 0.19, 0.78], [0.24, 0.17, 0.78], [0.32, 0.17, 0.78], [0.4, 0.17, 0.78]]);
  // ball and claw feet, kept outside the shell
  b.use('iron', { color: 0x4a4438, grime: 1.4 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.at(sx * 0.2, 0, sz * 0.56, Math.atan2(sx, sz * 0.7), () => {
    b.tube([[0, 0.17, 0.1], [0, 0.13, 0.085], [0, 0.09, 0.06], [0, 0.06, 0.1]], 0.045, { r1: 0.028, n: 6, seg: 8 });
    b.at(0, 0.175, 0.105, 0, () => b.ball(0, 0, 0, 0.055, { sy: 1.1, sz: 0.4, seg: 8 }), 0.7);
    b.ball(0, 0.035, 0.11, 0.036, { seg: 8 });
    if (b.level) for (const a of [-0.7, 0, 0.7]) b.tube([[0, 0.075, 0.09], [Math.sin(a) * 0.035, 0.06, 0.11 + Math.cos(a) * 0.03], [Math.sin(a) * 0.04, 0.025, 0.11 + Math.cos(a) * 0.04]], 0.011, { r1: 0.005, n: 4, seg: 4 });
  });
  // standing taps and the waste
  b.use('brass', { color: 0x8a7448, grime: 1.5 });
  for (const q of [-1, 1]) {
    b.tube([[q * 0.1, 0, -0.92], [q * 0.1, 0.6, -0.92], [q * 0.1, 0.7, -0.9], [q * 0.1, 0.72, -0.8]], 0.014, { n: 10 });
    b.cyl(q * 0.1, 0, -0.92, 0.03, 0.03, { r2: 0.016, seg: 8 });
    b.cyl(q * 0.1, 0.7, -0.8, 0.02, 0.07, { seg: 8 });
    b.rod([q * 0.1 - 0.04, 0.78, -0.8], [q * 0.1 + 0.04, 0.78, -0.8], 0.007); b.rod([q * 0.1, 0.78, -0.84], [q * 0.1, 0.78, -0.76], 0.007);
    b.with(['porcelain', { color: 0xc8c4b4, grime: 1 }], () => b.ball(q * 0.1, 0.785, -0.8, 0.014, { seg: 8 }));
  }
  b.rod([-0.1, 0.71, -0.8], [0.1, 0.71, -0.8], 0.016);
  b.tube([[0, 0.71, -0.8], [0, 0.73, -0.72], [0, 0.7, -0.68], [0, 0.64, -0.68]], 0.016, { n: 8 });
  b.pipe([[0, 0.14, -0.55], [0, 0.06, -0.55], [0, 0.06, -0.92], [0, 0, -0.92]], 0.02);
  b.disc(0, 0.173, -0.55, 0.03, { up: true, seg: 12 });
  b.disc(0, 0.5, -0.772, 0.028, { seg: 12 });
  if (b.level) b.tube([[0, 0.49, -0.768], [0.01, 0.35, -0.745], [0.02, 0.2, -0.66], [0.05, 0.176, -0.58]], 0.003, { n: 8 });
  b.shadeAt(0, 0, 0, 1.2, 2.1);
}
