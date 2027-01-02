// The visiting room: a row of booths split by glass, a telephone on either side.
import { rng, clamp } from '../../core/util.js';
import { model, THREE, PI, H, glow, light, many, paint, basic, mesh, card, std, motion } from './build.js';
import * as A from './arch.js';
import { N, S, hull, collide, spot, lampAt, grime, floorWear, deco, thingOf } from './kit.js';

const X = 4.5, Z = 3, RH = 3, BW = 1.8, TOP = 0.8, HEAD = 2.2;
const WALL = ['plasterWorn', { color: 0x6a7068 }], STEEL = ['painted', { color: 0x3c4446, seam: false, wear: 1.3 }], TOPM = ['wood', { color: 0x6a5440, wear: 1.5 }];

function handset(m, x, y, z) { // a wall telephone, receiver on its hook
  m.box(STEEL, 0.16, 0.26, 0.08, x, y, z + 0.04);
  m.box(0x111111, 0.05, 0.22, 0.05, x, y, z + 0.11, { bevel: 0.015 });
  for (const s of [-1, 1]) m.box(0x111111, 0.07, 0.06, 0.07, x, y + s * 0.1, z + 0.1, { bevel: 0.015 });
}

export default function visit(k) {
  k.vary({ look: 'office', mats: ['plasterWorn', 'wood', 'linoleum', 'tile'],
    lookOpts: { amb: [0.07, 0.085, 0.085], gnd: [0.045, 0.05, 0.05], lampCast: 0.4, shadow: [0.9, 1.05, 1.08], mid: [0.98, 1.04, 1.0], high: [1.02, 1.02, 0.98], olive: 0.4, meter: 0.014, haze: 0.4, fill: [0.06, 0.06, 0.06] },
    env: { probe: [0, 1.5, 1.5], autoFill: false } });
  hull(k, -X, -Z, X, Z, RH);
  collide(k, 0, 0, 0, X * 2, TOP, 0.8, { cam: false });
  const T = thingOf(k, model);
  model(k, room, { seed: 7 });

  for (const [n, z, yaw] of [['jSeat', -0.72, S], ['eSeat', 0.72, N]]) { k.mark(n, 0, z, yaw); }

  // the pane between them: shivers, crazes, and runs down like sand
  T('pane', { at: [0, TOP, 0], lift: 0.6, size: 0.8 }, (m, c) => {
    const w = BW - 0.12, h = HEAD - TOP;
    const smudge = paint(c, 512, 512, (x, W2, H2, r) => {
      x.clearRect(0, 0, W2, H2);
      for (let i = 0; i < 40; i++) { const px = r() * W2, py = r() * H2, s = 20 + r() * 80, g = x.createRadialGradient(px, py, 0, px, py, s); g.addColorStop(0, 'rgba(200,210,210,.10)'); g.addColorStop(1, 'rgba(200,210,210,0)'); x.fillStyle = g; x.fillRect(px - s, py - s, s * 2, s * 2); }
      const g = x.createLinearGradient(0, 0, W2, H2); g.addColorStop(0.3, 'rgba(255,255,255,0)'); g.addColorStop(0.4, 'rgba(255,255,255,.10)'); g.addColorStop(0.45, 'rgba(255,255,255,0)'); g.addColorStop(0.6, 'rgba(255,255,255,0)'); g.addColorStop(0.63, 'rgba(255,255,255,.06)'); g.addColorStop(0.66, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, W2, H2);
      const e = x.createLinearGradient(0, H2, 0, H2 * 0.7); e.addColorStop(0, 'rgba(120,110,90,.25)'); e.addColorStop(1, 'rgba(120,110,90,0)'); x.fillStyle = e; x.fillRect(0, 0, W2, H2);
    });
    const cracks = paint(c, 512, 512, (x, W2, H2, r) => {
      x.strokeStyle = 'rgba(230,240,255,.8)'; x.lineCap = 'round';
      const cx = W2 / 2, cy = H2 * 0.6, rays = [];
      for (let i = 0; i < 16; i++) { let a = i / 16 * 6.283 + r() * 0.3, px = cx, py = cy; const pts = [[px, py]]; x.lineWidth = 1 + r() * 1.5; x.beginPath(); x.moveTo(px, py); for (let j = 0; j < 10; j++) { a += (r() - 0.5) * 0.3; px += Math.cos(a) * 35; py += Math.sin(a) * 35; x.lineTo(px, py); pts.push([px, py]); } x.stroke(); rays.push(pts); }
      x.lineWidth = 1; for (let j = 1; j < 8; j += 1) for (let i = 0; i < 16; i++) if (r() < 0.6) { const a = rays[i][j], b = rays[(i + 1) % 16][j]; x.beginPath(); x.moveTo(...a); x.lineTo(...b); x.stroke(); }
    });
    const glass = mesh(c, card(w, h), std(c, { color: 0x9ab0b8, roughness: 0.1, metalness: 0, transparent: true, opacity: 0.05, depthWrite: false, side: THREE.DoubleSide }), 0, h / 2, 0);
    const film = mesh(c, card(w, h), basic(c, { map: smudge, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, color: 0x606060 }), 0, h / 2, 0.005);
    const craze = mesh(c, card(w, h), basic(c, { map: cracks, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, color: 0x8899aa }), 0, h / 2, 0.01);
    for (const q of [glass, film, craze]) q.castShadow = q.receiveShadow = false;
    const n = m.n_(350, 0.3), r = rng(3);
    const dust = many(c, new THREE.OctahedronGeometry(0.005, 0), glow(0xc8e0ff, 0.5), n, { shadow: false });
    const D = Array.from({ length: n }, () => ({ x: (r() - 0.5) * w, y: r() * h, t: r(), s: 0.5 + r() * 1.5, d: (r() - 0.5) * 0.5 }));
    const L = light(c, { pos: [0, 0.6, 0.3], color: 0xffd8b0, intensity: 0, range: 4, cast: false, haze: 0 });
    return { update(dt, t) {
      const v = c.thing.v, gone = clamp((v - 0.45) / 0.5, 0, 1);
      craze.material.opacity = clamp(v * 2.5, 0, 1) * (1 - gone) * 0.6;
      for (const q of [glass, film, craze]) { q.visible = gone < 1; q.scale.y = Math.max(0.01, 1 - gone); q.position.y = h * (1 - gone) / 2; q.position.z = (v > 0 && gone < 1 ? Math.sin(t * 60) * 0.003 * v * motion(c) : 0); }
      dust.mesh.visible = v > 0.05;
      if (dust.mesh.visible) { D.forEach((p, i) => { const u = clamp((gone * 1.6 - (1 - p.y / h) * 0.8 - p.t * 0.3 + (v > 0.1 && p.t < 0.08 ? v : 0)), 0, 1); const y = Math.max(0.005, p.y * (1 - u * u)); dust.put(i, p.x + Math.sin(t * 3 + i) * 0.01, y, p.d * u * 0.6, t + i, i, 0, u > 0 ? p.s : 0.001); }); dust.done(); }
      L.set({ intensity: v * 1.5 });
    } };
  });

  // receivers left on the counter once they let go
  T('sets', { at: [0, TOP, 0], show: false }, m => { for (const s of [-1, 1]) m.at(-s * 0.5, 0.03, s * 0.22, s * 0.6, () => { m.box(0x111111, 0.05, 0.04, 0.2, 0, 0.02, 0, { bevel: 0.012 }); for (const e of [-1, 1]) m.cyl(0x111111, 0.035, 0.05, 0, -0.02, e * 0.09, { seg: 10 }); }); });

  deco(k, 'bench', -2.5, 2.6, N); k.prop('clockWall', 1.5, -Z + 0.01, S, { y: 2.1, variant: 'station' });
  k.sign('VISITING  ·  15 MINUTES', 1.8, 2.2, Z - 0.02, N, { h: 0.22, w: 1.8, fg: '#d8d0b8', bg: '#2a3032' });
  k.sign('NO CONTACT', -2.2, 2.3, -Z + 0.02, S, { h: 0.2, w: 1.2, fg: '#d8d0b8', bg: '#5a1a14' });
  deco(k, 'trash', 4.1, 2.6, 0); deco(k, 'chair', 3.6, -2.5, -0.4, { variant: 'metal' });
  k.clutter('police', -4.3, -2.9, -3, -1.6, { density: 0.8 }); k.clutter('office', 2.5, 2.2, 4.3, 2.9, { density: 0.8, seed: 2 });
  floorWear(k, -4, -2.8, 4, 2.8, 10, ['scuff', 'stain', 'grime']);
  grime(k, 0, -Z, S, 8, 6, ['stain', 'leak', 'scrawl', 'crack']); grime(k, 0, Z, N, 8, 4, ['stain', 'scuff']);

  // cold on his side, warmer on hers
  spot(k, [0.4, 2.6, -0.25], [0, 1.1, -0.75], 9, { range: 6, angle: 0.8, color: 0xd0e0e8, shadow: true, priority: 2, cast: false, vol: 0.2 });
  spot(k, [-0.4, 2.6, 0.25], [0, 1.1, 0.75], 9, { range: 6, angle: 0.8, color: 0xffe0c0, shadow: true, priority: 2, cast: false, vol: 0.2 });
  lampAt(k, -3, 2.6, -1.8, 4, { range: 6, color: 0xc0d0d8, flicker: 0.2, haze: 0.2 }); lampAt(k, 3, 2.6, 1.8, 4, { range: 6, color: 0xffe0c0, haze: 0.2 }); lampAt(k, 0.2, 2.4, -2.4, 3, { range: 5, color: 0xc0d0d8, haze: 0 });

  k.mark('start', 0, -0.72, S); k.mark('guard', 2.4, -2.3, -0.5); k.mark('guard2', 0.75, -1.7, -0.9); k.mark('jStand', 0, -0.65, S); k.mark('eStand', 0, 0.65, N);
  k.shot('main', [3.8, 1.9, 2.6], [0, 1.2, 0], { fov: 50 }); k.shot('profile', [0.8, 1.3, 0.0], [0, 1.25, 0], { fov: 85 });
}

function room(m, c) {
  A.shell(m, -X, -Z, X, Z, RH, { wall: WALL, floor: ['terrazzo', { color: 0x4a4e4a, rough: 0.45 }], ceil: ['plaster', 0x6a6a64], each(L, side) {
    m.span(['tile', { color: 0x5a6460 }], -L / 2, 0, 0, L / 2, 1.3, 0.015, { bevel: 0 });
    m.mould(STEEL, A.PROF.rail(0.05, 0.03), -L / 2, L / 2, 1.29, 0, { caps: false });
    if (side === 'n') { A.wallDoor(m, 2.5, { mat: STEEL, frame: STEEL, plain: true }); A.vent(m, -0.5, 2.5, 0.8, 0.4); m.pipe('iron', [[-L / 2, 2.85, 0.1], [L / 2, 2.85, 0.1]], 0.04, { flange: 2 }); }
    if (side === 's') { A.wallDoor(m, 2.5, { mat: ['woodDark', 0x4a3424], glass: glow(0xc8b890, 0.2) }); A.radiator(m, -0.3, 1.2); }
    if (side === 'e' || side === 'w') for (const x of [-1.6, 1.6]) A.windowFrame(m, 0.9, 0.7, 1.8, { x, pane: glow(0x50606a, 0.3), mat: STEEL, bars: true, casing: false, cols: 1, rows: 1 });
  } });
  // the counter and the wall above the glass
  m.b(STEEL, X * 2, TOP - 0.04, 0.5, 0, 0, 0); m.b(TOPM, X * 2, 0.04, 0.85, 0, TOP - 0.04, 0);
  m.span(WALL, -X, HEAD, -0.12, X, RH, 0.12, { bevel: 0 }); m.box(STEEL, X * 2, 0.08, 0.3, 0, HEAD + 0.04, 0);
  for (const s of [-1, 1]) for (let i = -2; i <= 2; i++) m.at(i * BW, 0, s * 0.25, s > 0 ? 0 : PI, () => { m.box(STEEL, BW - 0.3, 0.5, 0.02, 0, 0.4, 0.01); });
  const gm = std(c, { color: 0x9ab0b8, roughness: 0.1, metalness: 0, transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide });
  for (let i = -2; i <= 2; i++) {
    const x = i * BW;
    // frame of each pane
    for (const s of [-1, 1]) m.b(STEEL, 0.06, HEAD - TOP, 0.08, x + s * (BW / 2 - 0.03), TOP, 0);
    m.box(STEEL, BW, 0.05, 0.08, x, TOP + 0.025, 0); m.box(STEEL, BW, 0.05, 0.08, x, HEAD - 0.025, 0);
    if (i) { const g = mesh(c, card(BW - 0.12, HEAD - TOP), gm, x, (TOP + HEAD) / 2, 0); g.castShadow = false; }
    for (const s of [-1, 1]) {
      // stool bolted to the floor
      m.cyl(STEEL, 0.04, 0.42, x, 0, s * 0.72, { seg: 10 }); m.cyl(STEEL, 0.15, 0.03, x, 0, s * 0.72, { seg: 14 }); m.cyl(['leather', 0x4a2a20], 0.19, 0.07, x, 0.4, s * 0.72, { seg: 18 });
      // telephone on the divider
      m.at(x - s * (BW / 2 - 0.03), 0, s * 0.28, s * H, () => { if (i) handset(m, 0, 1.25, 0); else { m.box(STEEL, 0.16, 0.26, 0.08, 0, 1.25, 0.04); m.box('chrome', 0.04, 0.08, 0.04, 0, 1.3, 0.1); } });
      m.cable('rubber', [x - s * (BW / 2 - 0.1), 1.12, s * 0.28], [x - s * 0.55, TOP + 0.01, s * 0.3], 0.1, 0.008);
    }
  }
  for (let i = -2; i <= 3; i++) { const x = (i - 0.5) * BW; if (Math.abs(x) < X - 0.1) { m.b(STEEL, 0.05, 1.5, 1.2, x, TOP, 0); m.b(TOPM, 0.07, 0.04, 1.22, x, TOP + 1.5, 0); } }
  // strip lights
  for (const s of [-1, 1]) for (const x of [-2.7, 0, 2.7]) { m.box(STEEL, 1.4, 0.08, 0.3, x, RH - 0.04, s * 1.3); m.noShadow(() => m.box(glow(s < 0 ? 0xd0e4f0 : 0xffe4c4, x ? 1.2 : 2.5), 1.3, 0.03, 0.2, x, RH - 0.09, s * 1.3)); }
}
