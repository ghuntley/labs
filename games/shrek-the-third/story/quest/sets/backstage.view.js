import { Scene, THREE, SHARED, loadModels, model } from '../kit/scene.js';
import { P } from '../kit/props.js';
import '../kit/things.js';
import * as A from '../kit/arch.js';
import { fonts, sign, stain, starPath } from '../kit/paint.js';
import { flatArt, playbill, portrait, motto } from '../kit/art.js';
import { halos, motes } from '../kit/glow.js';
import { STORE, HALL, ROOM, UNDER, LIFT, LAYOUT, VK } from './backstage.js';

const PI = Math.PI, RED = '#7a1424', WOOD = '#4e3424';

export async function build(ctx) {
  const S = new Scene(ctx, { seed: 60, kit: { grime: 0.35 } }), g = S.geo, r = S.r;
  await Promise.all([loadModels(ctx.R, 'stage'), fonts()]);
  const bill = S.art('bill', 400, 560, playbill);
  const arts = [['tree', 320, 480], ['waves', 768, 256], ['rocks', 512, 512], ['dunes', 640, 320], ['deer', 256, 256]].map(([k, w, h]) => S.art(k, w, h, flatArt(k)));
  const glow = [];
  const hangLamp = (x, y, z, top, k = 16, range = 14) => { g.use('iron').tube([[x, y + 0.5, z], [x, top, z]], 0.015, { seg: 3 }); g.at(x, y, z, () => P.lantern(g, { always: true, light: k, range }), 1.3); glow.push([x, y + 0.3, z, 1.2]); };

  // ------------------------------------------------------------ prop store
  const [sx0, sz0, sx1, sz1] = STORE, scz = (sz0 + sz1) / 2;
  A.shell(g, sx0, sz0, sx1, sz1, 7, { floor: 'worn', wall: 'brick', wcol: '#7a5a4a', ceil: 'plank', ccol: '#4a3a2c', crown: false, gaps: [{ side: 'n', at: 0, w: 5, h: 4.5 }] });
  g.use('wood', WOOD); for (let z = sz0 + 3; z < sz1; z += 5) { g.box(26, 0.4, 0.35, 0, 6.5, z); for (const s of [-1, 1]) { g.box(0.35, 7, 0.35, s * 12.8, 0, z); g.beam([s * 12.8, 5, z], [s * 11.3, 6.6, z], 0.2); } }
  for (const [x, z] of [[-5, 46], [5, 38], [-4, 28], [5, 20], [0, 33]]) hangLamp(x, 4.6, z, 7, 22, 16);
  g.at(0, 0, sz1, PI, () => { A.doorway(g, 0, 3.5, 4.5, { kind: 'rect', frame: 'wood' }); S.atlas.on(g, S.art('sd', 512, 128, sign('Stage Door')), 0, 5.4, 0.05, 3, 0.75); });
  S.atlas.rect(S.art('dr', 512, 128, sign('Dressing Rooms', { bg: '#5a1a2a' })), 0, 5.3, sz0 + 0.05, 3.6, 0.9);
  for (const [s, z] of [[1, 41], [-1, 36], [-1, 26], [1, 35.5]]) S.atlas.rect(bill, s * 12.97, 2.6, z, 1.3, 1.8, -s * PI / 2);
  for (const [x, z] of [[-10, 50], [9, 50.5]]) S.atlas.rect(bill, x, 2.6, sz1 - 0.03, 1.3, 1.8, PI);
  for (let i = 0; i < 5; i++) { const x = r.range(-9, 9), z = 18 + i * 7; g.put(model('cloud' + (i % 3)), x, 5.6, z, r() * 3, 0.6); g.use('rope').tube([[x, 5.6, z], [x, 7, z]], 0.015, { seg: 3 }); }
  const scuff = S.art('scuff', 128, 128, stain('30,20,10', 0.35)); for (let i = 0; i < 16; i++) S.stain(scuff, r.range(-11, 11), 0, r.range(16, 50), r.range(1.5, 3), r() * 6);
  const paint = S.art('splat', 128, 128, stain('60,90,160', 0.6)); for (let i = 0; i < 6; i++) S.stain(paint, r.range(6, 11), 0, r.range(19, 26), 1.2, r() * 6);

  // ------------------------------------------------------------ corridor
  A.shell(g, ...HALL, 5, { floor: 'parquet', wall: 'wallpaper', wcol: '#6a2a3a', ceil: 'plaster', ccol: '#c8b090', skip: 'ns', wains: 'panel', wh: 1.2, crown: 'gold' });
  g.at(0, 0, 7, () => P.rug(g, 2.4, 14, { col: '#8a1a2a' }));
  for (const z of [4, 10]) for (const s of [-1, 1]) { g.at(s * 2.5, 2.4, z, -s * PI / 2, () => { g.use('gold').box(0.15, 0.3, 0.1, 0, 0, 0.05); g.beam([0, 0.1, 0], [0, 0.2, 0.3], 0.04); g.use('glow', '#ffc070').ball(0.1, 0, 0.35, 0.3); }); glow.push([s * 2.2, 2.75, z, 0.8]); }
  S.light([0, 3.5, 7], { intensity: 12, range: 12 });
  g.at(0, 0, 0.3, () => A.wallWith(g, 5, 5, [{ lx: 0, w: 3, h: 3.6 }], { wall: 'wallpaper', wcol: '#6a2a3a', crown: false }));
  const star = S.art('star', 256, 256, (c, w, h) => { starPath(c, w / 2, h / 2, 120); c.fillStyle = '#f0c040'; c.fill(); c.strokeStyle = '#a07010'; c.lineWidth = 8; c.stroke(); });

  // double doors
  const doors = new THREE.Group(), leaves = [];
  for (const s of [-1, 1]) {
    const piv = new THREE.Group(); piv.position.x = s * 1.5;
    piv.add(S.make(d => { d.use('carved', '#6a2a24').box(1.5, 3.6, 0.12, -s * 0.75, 0, 0); d.use('gold'); for (const y of [0.4, 2]) d.box(1, 1.2, 0.16, -s * 0.75, y, 0); d.use('carved', '#7a3028'); for (const y of [0.5, 2.1]) d.box(0.8, 1, 0.18, -s * 0.75, y, 0); d.use('gold').ball(0.07, -s * 1.35, 1.2, 0, { sz: 2.5 }); }));
    const st = S.atlas.piece(S.R, star, 0.6, 0.6); st.position.set(-s * 0.75, 2.6, 0.1); piv.add(st);
    doors.add(piv); leaves.push([piv, s]);
  }
  S.prop('door', doors); doors.userData.set = v => { for (const [p, k] of leaves) p.rotation.y = -k * v * 1.6; };

  // ------------------------------------------------------------ dressing room
  const [x0, z0, x1, z1] = ROOM;
  A.shell(g, x0, z0, x1, z1, 6, { floor: 'parquet', fcol: '#6a3a24', wall: 'wallpaper', wcol: '#7a2034', ceil: 'plaster', ccol: '#d8c0a0', wains: 'carved', wh: 1.3, rail: 'gold', crown: 'gold', gaps: [{ side: 's', at: 0, w: 3, h: 3.6 }] });
  g.use('carpet', '#6a1a3a').cyl(4.5, 0.02, 0, 0, -6.5, { seg: 40, bev: 0 }); g.use('gold').torus(4.5, 0.05, 0, 0.02, -6.5, { seg: 48, tube: 4, sy: 0.4 });
  g.at(0, 0.025, -6.5, () => g.rot(-PI / 2, 0, 0, () => g.use('cloth1', '#a8843a').extrude(A.star(1.3, 0.6, 8), 0.01, 0, 0, 0, { bev: 0 })));
  // gilded pilasters and swags
  for (const s of [-1, 1]) for (let z = -13.8; z <= 0; z += 4.6) { g.use('gold').box(0.2, 6, 0.4, s * 7.95, 0, z); g.box(0.3, 0.3, 0.6, s * 7.9, 5.2, z); }
  for (const [x, z, a, len] of [[0, z0, 0, 16], [x0, -7, PI / 2, 14], [x1, -7, -PI / 2, 14], [0, z1, PI, 16]]) g.at(x, 0, z, a, () => {
    const n = 4, w = len / n;
    for (let i = 0; i < n; i++) g.use('velvet', RED).grid(10, 4, (u, v) => [-len / 2 + i * w + u * w, 5.6 - v * (0.3 + Math.sin(u * PI) * 0.9), 0.25 + Math.sin(u * PI) * 0.2 + Math.sin(v * 9) * 0.03, 0.7 + 0.3 * Math.sin(v * 9)]);
    for (let i = 0; i <= n; i++) g.use('gold').cone(0.08, 0.3, -len / 2 + i * w, 4.9, 0.3, { seg: 6 });
  });
  for (const s of [-1, 1]) { g.at(s * 3.7, 0, z0 + 0.3, () => P.curtain(g, 1.6, 5.6, { col: RED, tie: s })); g.at(s * 2.3, 0, z1 - 0.3, PI, () => P.curtain(g, 1.4, 5.6, { col: RED, tie: s })); }
  g.at(0, 0, z1, PI, () => g.use('gold').extrude(A.archBand(3, 4.1, 0.25, 'flat'), 0.3, 0, 0, 0.1));
  A.chandelier(g, 0, 4.4, -6.5, 1.1, { mat: 'gold', drop: 1.6, light: 26, range: 18 }); g.lights[g.lights.length - 1].priority = 2;
  glow.push([0, 4.6, -6.5, 2.5]);
  // portraits and mottos
  const pics = [
    portrait({ crown: true, coat: '#a01e28', rays: true, bg: '#5a4a9a', caption: 'King Me' }), motto('BELIEVE', 'in yourself. Nobody else will.'),
    portrait({ hat: '#2a2a3a', coat: '#3a3a4a', bg: '#6a5a3a', caption: 'The Swordsman' }), motto('SHINE', 'Brighter than everyone.', '#2a3a6a'),
    portrait({ coat: '#2a6a5a', bg: '#7a3a4a', caption: 'The Hero' }), motto('WINNING', 'is its own reward.', '#2a5a3a'),
    portrait({ hat: '#8a1a2a', coat: '#c8a040', bg: '#3a5a6a', caption: 'The Admiral' }),
  ].map((f, i) => S.art('pic' + i, 300, 400, f));
  const hangPic = (i, x, y, z, a, s = 1) => g.at(x, y, z, a, () => { g.use('gold').box(1.7 * s, 2.2 * s, 0.1, 0, -1.1 * s, 0.05, { bev: 0.03 }); S.atlas.on(g, pics[i], 0, 0, 0.11, 1.5 * s, 2 * s); });
  hangPic(0, x0, 3, -7, PI / 2, 1.2); hangPic(1, x0, 3, -11.5, PI / 2); hangPic(2, x0, 3, -2.4, PI / 2); hangPic(3, x1, 3, -11.5, -PI / 2); hangPic(4, x1, 3.2, -7, -PI / 2, 1.1); hangPic(5, x1, 3.2, -2.4, -PI / 2); hangPic(6, 5.5, 3, z1, PI); hangPic(0, -5.5, 3, z1, PI, 0.9);
  hangPic(4, 5.6, 3, z0, 0, 0.9);
  // mirrors
  const vz = -13.2 - 0.36 * VK;
  if (S.R.addReflector) S.R.addReflector({ pos: [0, 1.95 * VK, vz], size: [1.8 * VK, 1.7 * VK], yaw: 0 }); else g.use('mirror').box(1.8 * VK, 1.7 * VK, 0.02, 0, 1.1 * VK, vz);
  g.at(0, 0, -13.2, 0, () => { for (const s of [-1, 1]) g.at(s * 1.55, 1.15, -0.1, -s * 0.6, () => g.use('mirror').box(0.9, 1.5, 0.02, 0, 0, -0.02, { bev: 0 })); }, VK);
  S.light([0, 3, -11.6], { color: '#ffd8a0', intensity: 16, range: 10, priority: 2 });
  for (const s of [-1, 1]) glow.push([s * 0.97 * VK, 2 * VK, vz + 0.15, 1.4]);
  g.put(model('statuette'), -0.8, 0.92 * VK, -12.95, 0.4, 1.8);

  // ------------------------------------------------------------ under the stage
  const [ux0, uz0, ux1, uz1] = UNDER;
  A.shell(g, ux0, uz0, ux1, uz1, 5, { floor: 'dirt', fcol: '#5a4a3a', wall: 'worn', wcol: '#5a4636', ceil: 'plank', ccol: '#5a4636', crown: false, skirt: false });
  g.use('wood', WOOD); for (let x = ux0 + 1; x < ux1; x += 2) g.box(0.3, 0.4, 16, x, 4.6, 0); for (const z of [-5.5, 5.5]) { g.box(20, 0.4, 0.4, 50, 4.2, z); for (const x of [43, 53]) g.beam([x, 0.5, z], [x + 4, 4.2, z], 0.18); }
  const [lx, lz] = LIFT;
  g.use('plank').box(3.2, 0.4, 3.2, lx, 0, lz); g.use('iron'); for (const sx of [-1, 1]) for (const sz of [-1, 1]) { g.box(0.15, 5, 0.15, lx + sx * 1.7, 0, lz + sz * 1.7); g.torus(0.12, 0.03, lx + sx * 1.3, 0.43, lz + sz * 1.3, { seg: 10, tube: 4 }); }
  g.use('glow', '#ffb060'); for (let i = -3; i <= 3; i++) g.box(0.03, 0.02, 3, lx + i * 0.45, 4.58, lz, { bev: 0 });
  S.volume({ type: 'shaft', pos: [lx, 4.8, lz], to: [lx, 0.4, lz], radius: 1.5, intensity: 0.7, color: '#ffc080' });
  S.light([lx + 1, 4, lz + 1.5], { color: '#ffb870', intensity: 18, range: 12, priority: 2 });
  hangLamp(45, 3, 2, 4.6, 12, 10); hangLamp(56, 3, -2, 4.6, 10, 10);
  g.use('rope').rope([44.5, 1, 0], [lx - 1.7, 4.5, -1.7], 0.03, 0.2);
  for (let i = 0; i < 6; i++) g.at(42 + i * 3.2, 2.5 + (i % 3) * 0.5, -7.5, () => { P.sandbag(g); g.use('rope').tube([[0, 0.4, 0], [0, 3, 0]], 0.015); }, 1.4);
  motes(S, { center: [lx, 2.5, lz], size: [8, 5, 8], n: 80, col: '#ffd8a0', vel: [0.03, 0.05, 0], r: 0.02, sway: 0.6 });

  // ------------------------------------------------------------ furniture
  let k = 0;
  for (const it of LAYOUT.items) g.at(it.x, 0, it.z, it.yaw, () => {
    k++;
    switch (it.kind) {
      case 'crates': for (const [x, y, z, s] of [[-0.8, 0, 0, 1.3], [0.6, 0, 0.1, 1.4], [-0.1, 1.35, 0, 1.2], [0.9, 1.4, -0.1, 0.8]]) g.at(x, y, z, (k + x) * 0.3 % 0.4, () => P.crate(g, { s })); break;
      case 'flats': for (let i = 0; i < 3; i++) g.at((i - 1) * 0.5, 0, (i - 1) * 0.3, (i - 1) * 0.08, () => { g.use('worn').box(3, 3.4 - i * 0.3, 0.08); S.atlas.on(g, arts[(k + i) % 5], 0, (3.4 - i * 0.3) / 2, 0.05, 2.9, 3.3 - i * 0.3); }); break;
      case 'clutter': P.clutter(g, { k: k % 3 }); break;
      case 'bench': P.table(g, { w: 3, d: 1, h: 0.9, mat: 'wood' }); for (let i = 0; i < 5; i++) { g.use('iron').cyl(0.12, 0.25, -1.2 + i * 0.5, 0.9, (i % 2) * 0.3 - 0.15, { seg: 10 }); g.use('gloss', ['#c03a3a', '#3a6ac0', '#e0c040', '#3a9a5a', '#f0f0f0'][i]).cyl(0.11, 0.01, -1.2 + i * 0.5, 1.15, (i % 2) * 0.3 - 0.15, { seg: 10, bev: 0 }); } break;
      case 'wardrobe': g.use('carved', '#5a2420').box(2.4, 3, 0.9); g.use('gold').box(2.6, 0.2, 1.05, 0, 3, 0); for (const s of [-1, 1]) { g.use('gold').box(1, 2.4, 0.04, s * 0.58, 0.3, 0.46); g.use('mirror').box(0.8, 2.2, 0.05, s * 0.58, 0.4, 0.47, { bev: 0 }); } break;
      case 'flowers': A.column(g, 0, 0, 0, 0.18, 1, { mat: 'marble' }); g.at(0, 1, 0, () => P.vase(g, { col: '#e8e0f0' }), 0.8); for (let i = 0; i < 16; i++) { const a = i * 2.4, d = 0.4 * Math.sqrt(i / 16); g.use('soft', ['#d0203a', '#f06080', '#f8e8e8'][i % 3]).ball(0.1, Math.sin(a) * d, 1.75 - d * 0.6, Math.cos(a) * d, { rows: 4 }); } g.use('leaf').blob(0.4, 0, 1.55, 0, { sy: 0.6, det: 1 }); break;
      case 'screen': for (let i = 0; i < 3; i++) g.at((i - 1) * 0.8, 0, i % 2 ? 0.15 : 0, i % 2 ? 0.3 : -0.3, () => { g.use('gold').box(0.84, 2.2, 0.05); g.use('brocade', '#8a2a4a').box(0.7, 1.9, 0.07, 0, 0.15, 0, { bev: 0 }); }); break;
      case 'gifts': g.push(0, 0, 0, 0, 1.4); SHARED.gifts(g); g.pop(); break;
      case 'vanity': g.put(model('vanity'), 0, 0, 0, 0, VK); break;
      case 'pillar': g.use('wood', WOOD).box(0.5, 7, 0.5); g.use('iron').box(0.56, 0.15, 0.56, 0, 1, 0); if (k % 2) S.atlas.on(g, bill, 0, 2, 0.26, 0.48, 0.67); break;
      case 'serpent': g.put(model('serpent'), 0, 0, 0, 0, 0.8); g.put(model('serpenthead'), 0.96, 1.9, 0, 0, 0.8); break;
      case 'shelf': g.use('wood', WOOD); for (const x of [-2, 0, 2]) g.box(0.1, 3, 0.7, x, 0, 0); for (let y = 0.2; y < 3; y += 0.9) { g.use('plank').box(4, 0.06, 0.7, 0, y, 0); for (let i = 0; i < 6; i++) { const x = -1.6 + i * 0.64, t = (i + Math.round(y * 3) + k) % 5; g.at(x, y + 0.06, 0, i, () => { if (t === 0) P.vase(g, { col: '#a04a3a' }); else if (t === 1) P.books(g, { k: i }); else if (t === 2) P.crate(g, { s: 0.45 }); else if (t === 3) SHARED.hat(g, { col: ['#6a2a6a', '#2a4a6a', '#8a2a2a'][i % 3] }); else P.pot(g); }, t === 0 ? 0.7 : 1); } } break;
      case 'post': g.use('wood', WOOD).box(0.4, 5, 0.4); break;
      default: g.stamp(model(it.kind));
    }
  });
  halos(S, glow, { k: 0.35 });
  motes(S, { center: [0, 3, scz], size: [22, 6, 34], n: 120, col: '#ffd8a0', vel: [0.04, 0.03, 0], r: 0.02, sway: 0.8, k: 0.8 });
  S.wear(['scuff', 'splat', 'papers', 'dust', 'stain', 'mark'], [-11, 16, 11, 50], 30, { opacity: 0.7 }); S.wear(['petals'], [-6, -12, 6, -2], 5, { size: [1, 1.6], ok: (x, z) => Math.abs(x) > 3.5 || z < -10 }); S.wear(['dust', 'scuff', 'soot', 'stain'], [42, -7, 58, 7], 14, { ok: (x, z) => Math.hypot(x - 50, z) > 3.5 });
  return S.done({ ao: { cell: 0.4 } });
}
