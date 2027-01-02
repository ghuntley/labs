// Showrooms built only with the builder's tools. Loaded in the page by shoot.mjs to judge surfaces, dressing and looks.
const PI = Math.PI;
const G = new URL('../../../games/spaceballs/js/', import.meta.url).href;

const indoor = (look, w, h, d, o = {}) => ({ look, bounds: [-w / 2, -d / 2, w / 2, d / 2], room: [-w / 2, 0.2, -d / 2, w / 2, h, d / 2], marks: { a: [0.8, 0, 0, PI], b: [-0.9, 0, 0.4, PI + 0.3] }, ...o });

export const rooms = {
  // every surface on a swatch
  swatches: {
    def: { look: { base: 'day', az: -1.9, el: 0.6 }, bounds: [-30, -30, 30, 30], marks: {} },
    async build(B) {
      const { LIB, FINISH } = await import(G + 'gfx/library.js');
      B.box('matte', 0, -0.5, 0, 200, 0.5, 200, 0x505050);
      const names = [...Object.keys(LIB), ...Object.keys(FINISH)];
      names.forEach((n, i) => {
        const x = (i % 12 - 5.5) * 2.6, z = Math.floor(i / 12) * 7;
        B.box(n, x - 0.5, 0, z, 1.3, 2, 0.6); B.cyl(n, x + 0.75, 0, z - 0.2, 0.4, 1.6);
        B.stencil(n, x, 2.3, z - 0.3, PI, 1.6, { style: 'label' });
      });
    },
  },
  hangar: {
    def: indoor('bridge', 16, 7, 20),
    build(B) {
      B.room(16, 7, 20, { floor: 'deckplate', wall: 'panel', ceil: 'hull', wt: 0x8a9098, ct: 0x50545a, mirror: { k: 0.6, blur: 1.5 } });
      B.ribs('paint', 16, 7, 20, { every: 5, t: 0.5, depth: 0.4, knee: 1.2, tint: 0x4a4e56 });
      B.moulding('gunmetal', 16, 20, 0, { profile: 'tech', h: 0.4, depth: 0.12 });
      for (const s of [-1, 1]) {
        B.pipes([[s * 7.3, 4.6, -9.8], [s * 7.3, 4.6, 9.8]], 3, { step: [0, 0.3, 0], r: 0.09, wall: [s * 0.7, 0, 0], valve: true });
        B.cables([s * 7.5, 6, -5], [s * 7.5, 6, 0], 5, { sag: 0.8 });
        for (const z of [-7.5, -2.5, 2.5, 7.5]) {
          B.fixture('bulkhead', s * 8, 3.4, z, { yaw: -s * PI / 2, light: z === 2.5 || z === -7.5 });
          if (z > 0) B.greebles(s * 8, 1.7, z, -s * PI / 2, 3.6, 2.2); else B.vent(s * 8, 1.6, z, -s * PI / 2, 2, 1.2, { glow: z < -5 ? [0.2, 0.4, 0.8] : undefined });
        }
        B.console(s * 5.5, 0, 6, -s * PI / 2, { w: 2.4, light: true });
        B.lightStrip([s * 7.86, 0.45, -9], [s * 7.86, 0.45, 9], { n: [-s, 0, 0], color: 0x90b8ff, wash: 0.5 });
      }
      for (let z = -7.5; z <= 7.5; z += 5) B.fixture('panel', 0, 7, z, { w: 3, d: 1, i: 16, range: 16 });
      B.duct([[-3, 6.3, -10], [-3, 6.3, 10]]);
      B.panels('paint', 0, 0.4, 10, PI, 8, 4, { cols: 6, rows: 2, inset: 0.12, tint: 0x70767e });
      B.console(-5.5, 0, 9.9, PI, { kind: 'wall', w: 2 }); B.console(5.8, 0, 9.6, PI, { kind: 'bank', w: 1.6 });
      B.junction(3 + 1.4, 1.5, 10, PI, { up: 3 }); B.hatch(-4.3 + 8.6, 5.2, 10, PI, 1, 0.8);
      B.crates(-6, 0, -6, 6, { yaw: 0.3 }); B.crates(5, 0, 1, 4, { yaw: 2 });
      for (let i = 0; i < 4; i++) B.barrel(6.5 - (i % 2) * 0.7, 0, -4 + (i >> 1) * 0.7);
      B.shelf(-7.5, 0, 1, PI / 2);
      B.hazard([-3, 0, 8], [3, 0, 8], 0.4); B.decal('pad', 0, 4, 5); B.decal('chevrons', 0, -2, 1.5, { yaw: PI });
      B.stencil('HANGAR 87', 0, 5.3, 10, PI, 6, { style: 'stencil', tint: 0xe0b020 });
      B.stencil(['AUTHORISED', 'VILLAINS ONLY'], -2.6, 2.6, 9.95, PI, 1.1, { style: 'warning' });
      B.wallDecal('emblem', 1.5, 3.2, 9.95, PI, 1.6); B.wallDecal('blast', 7.99, 2.5, -5.8 + 1.2, -PI / 2, 1.5);
      B.grime([-7, -9, 7, 9], 18, { kinds: ['oil', 'scuff', 'smear', 'grime', 'blast'] });
      B.sign('NOW LEAVING', 0, 6.3, 9.8, 3, 0.5, { yaw: PI, style: 'screen' });
      B.railing([-7, 0, 8.5], [-4, 0, 8.5]);
    },
  },
  cabin: {
    def: indoor('rv', 3.4, 2.4, 8, { env: { sky: 'space', noSky: false, fogSky: 0 } }),
    build(B) {
      B.room(3.4, 2.4, 8, { floor: 'shag', wall: 'paneling', ceil: 'ceiling', open: ['n'], ft: 0x8a5a30 });
      B.box('paneling', 0, 0, 4.1, 3.6, 1, 0.2, undefined, { shell: true }); B.box('ceiling', 0, 2, 4.1, 3.6, 0.4, 0.2, undefined, { shell: true });
      B.moulding('veneer', 3.4, 8, 0, { skip: ['n'] });
      B.cushion('vinyl', 0, 0.9, 3.75, 3.3, 0.2, 0.5, 0x4a3020); B.box('console', 0, 1.1, 3.7, 1.6, 0.02, 0.3);
      for (const s of [-1, 1]) { B.cushion('tufted', s * 0.7, 0.3, 2.8, 0.6, 0.18, 0.6, 0x7a4a30); B.cushion('tufted', s * 0.7, 0.4, 2.5, 0.6, 0.8, 0.16, 0x7a4a30, { rx: -0.15 }); }
      B.box('veneer', 1.4, 0, 0, 0.6, 0.9, 2.4); B.box('formica', 1.38, 0.9, 0, 0.66, 0.04, 2.44); B.box('veneer', 1.5, 1.6, 0, 0.4, 0.6, 2.4);
      B.tabletop(1.35, 0.94, 0, 2, 0.4, { kind: 'galley', yaw: PI / 2 });
      B.cushion('plaid', -1.3, 0, -1, 0.8, 0.45, 2.2); B.cushion('plaid', -1.6, 0.45, -1, 0.2, 0.5, 2.2);
      B.curtain(-1.68, 2.1, 1.2, PI / 2, 1.2, 1, { tint: 0xb08a50 }); B.curtain(0, 2.3, -3.9, 0, 3.2, 2.2, { tint: 0x8a6a40 });
      for (const z of [-2, 0.5, 2.5]) B.fixture('dome', 0, 2.4, z, { color: 0xffd8a8, r: 0.18 });
      B.fixture('desk', 1.45, 0.94, 1, {});
    },
  },
  hall: {
    def: indoor('chapel', 14, 9, 24),
    build(B) {
      B.room(14, 9, 24, { floor: 'ivory', wall: 'wainscot', ceil: 'ivory', wt: 0xe8e0d0, mirror: { k: 0.7, blur: 1 } });
      B.moulding('ivory', 14, 24, 0, { h: 0.3, depth: 0.06 }); B.moulding('gold', 14, 24, 3, { profile: 'rail', h: 0.12, depth: 0.06 }); B.moulding('ivory', 14, 24, 8.4, { profile: 'crown', h: 0.6, depth: 0.5 });
      for (let z = -9; z <= 9; z += 4.5) for (const s of [-1, 1]) {
        B.lathe('ivory', s * 5.5, 0, z, [[0, 0], [0.5, 0], [0.5, 0.3], [0.4, 0.4], [0.42, 0.5], [0.34, 0.6], [0.3, 7.6], [0.36, 7.7], [0.5, 8.1], [0.55, 8.2], [0.55, 9], [0, 9]]);
        B.torus('gold', s * 5.5, 7.65, z, 0.33, 0.04);
        if (z < 9) { B.box('light', s * 6.98, 3.6, z + 2.25, 0.04, 3.6, 1.8, [0.9, 0.85, 0.75]); B.curtain(s * 6.8, 7.6, z + 1.2, -s * PI / 2, 0.8, 4.4, { tint: 0x8a1828, gather: 0.5 }); B.fixture('sconce', s * 7, 2.2, z + 2.25, { yaw: -s * PI / 2, light: false }); }
      }
      for (const z of [-6, 0, 6]) B.fixture('chandelier', 0, 9, z, { drop: 2 });
      B.rug(0, 0, 2.6, 22, { m: 'carpet', tint: 0x8a1420 });
      B.stairs('ivory', 0, 0, 9, 6, 0.6, 1.5, 4, undefined, { yaw: PI }); B.box('ivory', 0, 0, 10.9, 8, 0.6, 2.3);
      B.arch('gold', 0, 4.5, 11.9, 2.5, 0.3, 0.2); B.curtain(0, 7, 11.8, PI, 5, 6.4, { tint: 0xf0e8dc });
      B.box('veneer', 0, 0.6, 10.6, 2.4, 1, 0.8); B.tabletop(0, 1.6, 10.6, 2, 0.5, { kind: 'royal', n: 6 });
      B.shaft([-6.5, 7, 2], [-1, 0, 4], 0.8, 0xfff0d0, 0.12, 1.6);
    },
  },
  suite: {
    def: indoor('office', 12, 4.5, 12),
    build(B) {
      B.room(12, 4.5, 12, { floor: 'lacquer', ft: 0x24262a, wall: 'panel', wt: 0x9aa0a8, ceil: 'paint', ct: 0x70747a, mirror: { k: 0.9, blur: 0.8 } });
      B.panels('satin', 0, 0, 6, PI, 12, 4.5, { cols: 8, rows: 1, tint: 0x80868e, gap: 0.04 });
      for (let x = -4.5; x <= 4.5; x += 3) B.lightStrip([x, 0.3, 5.96], [x, 4.2, 5.96], { n: [0, 0, -1], color: 0xc0d8ff });
      for (const x of [-3, 3]) B.fixture('strip', x, 4.5, 0, { w: 6, yaw: PI / 2 });
      B.cushion('lacquer', 0, 0, 3, 3.4, 0.8, 1.3, 0x101012, { r: 0.08 }); B.tabletop(0, 0.8, 3, 2.6, 0.8, { kind: 'office' });
      B.cyl('carpet', 0, 0, 0, 2.5, 0.012, 0x6a6e76, { n: 48 });
      B.cushion('vinyl', -4.5, 0, -1, 1, 0.45, 3, 0x30343a); B.cushion('vinyl', -4.9, 0.4, -1, 0.25, 0.5, 3, 0x30343a);
      B.console(5.9, 0, 0, -PI / 2, { kind: 'wall', w: 3 });
      B.monitor('main', 0, 2.4, 5.9, 3, 1.7, { yaw: PI });
    },
  },
  crypt: {
    def: indoor('temple', 12, 8, 20),
    build(B) {
      B.room(12, 8, 20, { floor: 'flag', wall: 'carved', ceil: 'rock' });
      for (let z = -8; z <= 8; z += 4) for (const s of [-1, 1]) {
        B.cyl('carved', s * 4, 0, z, 0.6, 8); B.box('sandstone', s * 4, 0, z, 1.6, 0.5, 1.6); B.box('sandstone', s * 4, 7.4, z, 1.6, 0.6, 1.6);
        if (z % 8 === 0 || Math.abs(z) === 4) B.fixture('brazier', s * 2.6, 0, z + 2 > 9 ? z - 2 : z + 2);
      }
      B.clutter('rubble', [-5.5, -9, 5.5, 9], 8, { m: 'sandstone', avoid: x => Math.abs(x) < 3 });
      B.ball('gold', 0, 2, 8.5, 1.4); B.box('sandstone', 0, 0, 8.5, 3, 0.8, 2.5);
      B.shaft([0, 8, 6], [0, 0, 7], 1, 0xffc890, 0.1, 2.5);
    },
  },
  diner: {
    def: indoor('diner', 10, 3.4, 12),
    build(B) {
      B.room(10, 3.4, 12, { floor: 'checker', wall: 'subway', ceil: 'ceiling', wt: 0xd8c8b0 });
      B.panels('veneer', 0, 0, 6, PI, 10, 1.2, { cols: 8 });
      B.moulding('chrome', 10, 12, 1.2, { profile: 'round', h: 0.08, depth: 0.04 });
      B.lightStrip([-5, 3.1, 5.98], [5, 3.1, 5.98], { n: [0, 0, -1], color: 0xff2010, m: 'neon', w: 0.06 });
      B.sign('Eat at Gus', 0, 2.3, 5.95, 4, 1.1, { yaw: PI, style: 'neon', fg: '#40c0ff' });
      B.box('enamel', 2.5, 0, 0, 0.7, 1, 7, 0xa02020); B.cushion('formica', 2.5, 1, 0, 1, 0.06, 7.2, 0xd0d0c8, { r: 0.02 });
      B.tabletop(2.5, 1.06, 0, 6, 0.5, { kind: 'galley', yaw: PI / 2, n: 14 });
      for (let z = -3; z <= 3; z += 1.5) { B.cyl('chrome', 1.5, 0, z, 0.04, 0.7); B.cushion('vinyl', 1.5, 0.7, z, 0.4, 0.1, 0.4, 0xb01818); B.fixture('pendant', 2.5, 3.4, z, { light: Math.abs(z) !== 1.5, drop: 0.9 }); }
      for (let z = -4; z <= 4; z += 2.6) { B.cushion('tufted', -4, 0, z - 0.8, 1.8, 1.1, 0.5, 0xa01820); B.cushion('tufted', -4, 0, z + 0.8, 1.8, 1.1, 0.5, 0xa01820); B.box('formica', -4, 0.72, z, 1.6, 0.04, 0.8); B.cyl('chrome', -4, 0, z, 0.05, 0.72); }
      B.fixture('panel', -3, 3.4, 0, { color: 0xfff0e0 });
    },
  },
  street: {
    def: { look: 'city', bounds: [-30, -30, 30, 30], marks: { a: [0.8, 0, 0, PI], b: [-0.9, 0, 0.4, PI] } },
    build(B) {
      B.box('asphalt', 0, -0.5, 0, 200, 0.5, 200);
      for (const s of [-1, 1]) {
        B.box('concrete', s * 9, 0, 0, 5, 0.15, 80, 0x808080);
        for (let i = 0; i < 6; i++) { const h = 14 + B.rand() * 30; B.box('facade', s * 18, 0, -30 + i * 13, 12, h, 12); B.box('cinder', s * 11.9, 0, -30 + i * 13, 0.4, 4, 12); }
        for (let z = -20; z <= 20; z += 12) B.fixture('post', s * 7, 0.15, z + s * 3, { yaw: -s * PI / 2, light: Math.abs(z) < 10 });
        B.sign(s > 0 ? 'NO PARKING' : 'Open Late', s * 11.6, 5, 4, 4, 1.2, { yaw: -s * PI / 2, style: s > 0 ? 'lightbox' : 'neon' });
      }
      for (let z = -30; z < 30; z += 5) B.decal('line', 0, z, 2.5, { yaw: PI / 2 });
      B.grime([-6, -20, 6, 20], 14, { kinds: ['puddle', 'oil', 'crack', 'skid'] });
      B.sign('PALACE', 0, 6, 30, 8, 2.5, { yaw: PI, style: 'marquee' }); B.box('rivet', 0, 0, 34, 30, 12, 8);
      B.crates(-9, 0.15, 8, 3);
    },
  },
  dunes: {
    def: { look: 'desert', bounds: [-100, -100, 100, 100], marks: { a: [0.8, 0, 0, PI], b: [-0.9, 0, 0.4, PI] }, terrain: (x, z) => { const r = Math.hypot(x, z), k = Math.min(1, Math.max(0, (r - 12) / 30)); return k * (Math.sin(x * 0.05 + Math.sin(z * 0.03) * 2) * 4 + Math.sin(z * 0.07 + x * 0.02) * 2.5 + 4) + Math.max(0, r - 150) * 0.15; } },
    async build(B, def) {
      await B.terrain({ a: 'dune', b: 'dune', rock: 'cliff', tintB: [1.05, 0.97, 0.92] });
      const far = (x, z) => Math.hypot(x, z) < 6;
      B.rocks(120, [-80, -80, 80, 80], { avoid: far, max: 2.5, tint: [1.2, 1.05, 0.95] }); B.scrub(260, [-60, -60, 60, 60], { avoid: far });
      for (const [x, z, r] of [[-25, 45, 9], [30, 60, 14], [8, 90, 18]]) B.rock(x, def.terrain(x, z) - 2, z, r, { kind: 'spire', m: 'cliff' });
      B.decal('footprints', 2, 6, 1.2); B.decal('tread', -4, 4, 2.5, { yaw: 0.3 });
      if (B.look.id === 'night') { for (let i = 0; i < 9; i++) B.rock(Math.cos(i * 0.7) * 0.6, 0, 2 + Math.sin(i * 0.7) * 0.6, 0.18); (B.flames ||= []).push({ fx: 'fire', at: [0, 0.05, 2], scale: 0.8 }); }
    },
  },
  decals: {
    def: indoor('studio', 24, 12, 30),
    async build(B) {
      const { MARK_NAMES, MARKS } = await import(G + 'gfx/marks.js');
      B.room(24, 12, 30, { wall: 'matte', wt: 0x6a6e74 });
      MARK_NAMES.forEach((k, i) => { const x = 10 - (i % 11) * 2, y = 10.5 - Math.floor(i / 11) * 2.4, ar = MARKS[k].ar || 1, s = ar > 1 ? 1.7 / ar : 1.7; B.wallDecal(k, x, y, 15, PI, s); B.label(k, x, y - 1.05, 15, PI, 0.9); });
      for (const x of [-8, 0, 8]) B.light(x, 7, 6, 0xffffff, 25, 30);
    },
  },
  relief: {
    def: { look: { base: 'golden', az: -2.6, el: 0.35 }, bounds: [-30, -30, 30, 30], marks: {} },
    build(B) {
      B.box('dune', 0, -0.5, 0, 100, 0.5, 100);
      ['hull', 'greeble', 'brick', 'rock', 'paneling', 'carved'].forEach((n, i) => { const x = (i - 2.5) * 3.2; B.box(n, x, 0, 0, 2.4, 2.4, 2.4, undefined, { yaw: 0.6, tile: n === 'hull' || n === 'greeble' ? 3 : undefined }); B.cyl(n, x, 2.4, 0, 0.8, 1.6, undefined, { tile: n === 'hull' || n === 'greeble' ? 3 : undefined }); });
      // a low drift, its ripples running across the crest
      B.surface('dune', 32, 40, (v, u) => { const x = (u - 0.5) * 10, z = (v - 0.5) * 8, c = z + Math.sin(x * 0.6) * 0.4, w = Math.max(0, 1 - (x / 5) ** 2); return [16 + x, 1.6 * w * w * (3 - 2 * w) * Math.exp(-(c * c) / (c < 0 ? 2.2 : 0.9)) - 0.12, z]; });
    },
  },
};

// Stage a showroom inside the running capture page.
export async function show(g, V, name, { look, cast = ['starr', 'vespa'], env } = {}) {
  const R = rooms[name], id = 'gallery_' + name + '_' + (typeof look === 'string' ? look : '');
  g.sets[id] = { ...R.def, ...(env ? { env } : {}) }; V.lib.sets[id] = R.build;
  await g.stage(id, { cut: true, look });
  g.grade.fade = 0;
  cast.forEach((c, i) => { if (R.def.marks[i ? 'b' : 'a']) g.spawn(c, c, i ? 'b' : 'a'); });
  return id;
}
