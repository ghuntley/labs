import { Scene, THREE, loadModels, model } from '../kit/scene.js';
import { P } from '../kit/props.js';
import * as A from '../kit/arch.js';
import { sign, notice, banner, crest, fonts, text, clothBg, charge, frame, stain, speckle } from '../kit/paint.js';
import { motes } from '../kit/glow.js';
import { HALL, GYM, HOOP, LAYOUT, RESERVED } from './school.js';

const PI = Math.PI, RED = '#9a2a24', GOLD = '#e0b040', BLUE = '#2a4a8a', STONE = '#a89c88';

export async function build(ctx) {
  const S = new Scene(ctx, { seed: 30, kit: { grime: 0.4 } }), g = S.geo, r = S.r;
  await Promise.all([loadModels(ctx.R, 'academy'), fonts()]);
  const bans = [S.art('b1', 200, 500, banner(RED, GOLD, 'W')), S.art('b2', 200, 500, banner(BLUE, GOLD, 'swords')), S.art('b3', 200, 500, banner('#2e6a3a', GOLD, 'tower', { text: 'CHAMPS' }))];
  const crestW = S.art('cw', 256, 300, crest(RED, GOLD, 'W', { quarter: BLUE }));

  // ------------------------------------------------------------ corridor
  const [hx0, hz0, hx1, hz1] = HALL;
  A.shell(g, hx0, hz0, hx1, hz1, 6, { floor: 'flag', wall: 'stone', wcol: STONE, ceil: false, skip: 'n', wains: 'panel', wh: 1.3, crown: false });
  g.at(0, 0, (hz0 + hz1) / 2, () => {
    A.vault(g, 7, hz1 - hz0, 6, 3, { mat: 'stone', col: STONE, wcol: STONE });
    for (let z = -20; z <= 20; z += 5) { g.use('trim'); for (const s of [-1, 1]) { g.box(0.4, s < 0 ? 3.4 : 6, 0.5, s * 3.35, s < 0 ? 2.6 : 0, z); g.tube([[s * 3.3, 6, z], [s * 2.2, 7.6, z], [0, 8.9, z]], 0.18, { seg: 6 }); } }
  });
  g.at(0, 0, hz0 + 0.25, () => A.wallWith(g, 7, 6, [{ lx: 0, w: 5, h: 5 }], { wall: 'stone', wcol: STONE, crown: false }));
  for (let z = 24.5; z < 56; z += 10) {
    g.at(hx1, 0, z + 5, -PI / 2, () => A.win(g, 0, 2.2, 1.6, 3.2, { pane: 'stained', glow: 0.8 }));
    S.volume({ type: 'shaft', pos: [3.3, 4.5, z + 5], to: [-1.5, 0, z + 3], radius: 1, intensity: 0.5 });
    g.at(hx0, 3.4, z, PI / 2, () => P.torch(g, { light: 8, range: 11 }));
  }
  g.at(0, 0, hz1, PI, () => A.doorway(g, 0, 3, 4.5, { grand: true }));
  g.put(model('locker'), -3, 0, 38.4, PI / 2);
  const ld = S.object(model('lockerdoor')), lp = new THREE.Group(); lp.add(ld); S.prop('lockerdoor', lp); lp.userData.set = s => { ld.rotation.y = -s * 1.9; };

  // gym doors
  const poster = S.art('rally', 256, 320, notice('PEP RALLY', 'Gymnasium\nTODAY!\nMascots wanted', { icon: 'star', border: RED }));
  const doors = new THREE.Group(), leaves = [];
  for (const s of [-1, 1]) { const piv = new THREE.Group(); piv.position.x = s * 2.5; piv.add(S.make(d => d.at(0, 0, 0, s > 0 ? PI : 0, () => P.door(d, 2.5, 5, { col: '#6a4028' })))); doors.add(piv); leaves.push([piv, s]); }
  const pc = S.atlas.piece(S.R, poster, 0.9, 1.1); pc.position.set(-1.2, 2.4, 0.08); leaves[1][0].add(pc);
  S.prop('gymdoor', doors); doors.userData.set = s => { for (const [p, k] of leaves) p.rotation.y = -k * s * 1.6; };
  g.at(0, 0, 20.25, () => { g.use('trim').extrude(A.archBand(5, 5.6, 0.4, 'flat'), 0.4, 0, 0, 0.1); });
  const gymSign = S.art('gym', 512, 128, sign('Gymnasium'));
  S.atlas.rect(gymSign, 0, 7, 20.3, 3.6, 0.9);

  // ------------------------------------------------------------ gymnasium
  const [x0, z0, x1, z1] = GYM, len = z1 - z0, zc = (z0 + z1) / 2;
  A.shell(g, x0, z0, x1, z1, 12, { floor: 'parquet', fcol: '#8a5e38', wall: 'stone', wcol: STONE, ceil: false, wains: 'panel', wh: 2.4, gaps: [{ side: 's', at: 0, w: 5, h: 5 }] });
  g.at(0, 0, zc, () => { A.vault(g, 32, len, 12, 10, { col: '#6a4a30', wcol: STONE }); A.trusses(g, 32, len, 12, 10, 7, { col: '#4a3020' }); });
  // court markings
  const court = S.art('court', 512, 512, (c, w, h) => { c.strokeStyle = 'rgba(150,40,30,.85)'; c.lineWidth = 14; c.beginPath(); c.arc(w / 2, h / 2, 230, 0, 7); c.stroke(); c.lineWidth = 6; c.beginPath(); c.arc(w / 2, h / 2, 200, 0, 7); c.stroke(); c.globalAlpha = 0.8; text(c, 'W', w / 2, h / 2 + 10, 300, 300, { fill: RED }); });
  S.stain(court, 0, 0, -1, 8);
  g.use('paint', '#8a2a24'); for (const s of [-1, 1]) { g.box(0.12, 0.01, 34, s * 8.5, 0, -1, { bev: 0 }); g.box(17, 0.01, 0.12, 0, 0, -1 + s * 17, { bev: 0 }); } g.box(17, 0.01, 0.12, 0, 0, -1, { bev: 0 });
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
    const z = -16 + i * 6;
    g.at(s * 16, 0, z, -s * PI / 2, () => { A.win(g, 0, 6, 2.2, 4.6, { glow: 0.9, col: '#ffe8c0', mull: 2 }); if (i < 5) S.atlas.hang(g, bans[(i + (s > 0 ? 1 : 0)) % 3], 3, 10.5, 0.3, 1.6, 4, { wind: 0.15, ph: i }); });
    if (s > 0 && i % 2 === 0) S.volume({ type: 'shaft', pos: [15.5, 9, z], to: [2, 0, z - 4], radius: 1.6, intensity: 0.45 });
  }
  // end walls
  const motto = S.art('motto', 1024, 160, (c, w, h, rr) => { clothBg(c, w, h, rr, '#e8dcc0'); frame(c, w, h, 10, RED, 8); text(c, 'Just Say Nay', w / 2, h / 2 + 4, w * 0.8, 100, { fill: RED }); });
  const go = S.art('go', 1024, 160, (c, w, h, rr) => { clothBg(c, w, h, rr, RED); frame(c, w, h, 10, GOLD, 8); text(c, 'Go Knights Go!', w / 2, h / 2 + 4, w * 0.8, 100, { fill: GOLD }); charge(c, 'star', 70, 80, 40, GOLD); charge(c, 'star', w - 70, 80, 40, GOLD); });
  g.at(0, 0, z0, () => {
    // gallery under the great window
    g.use('wood', '#4a3020').box(16, 0.4, 2.4, 0, 8, 1.2); for (let x = -7.5; x <= 7.5; x += 2.5) g.beam([x, 6.6, 0.1], [x, 8, 2], 0.25);
    A.balustrade(g, -8, 2.3, 8, 2.3, 8.4, { mat: 'wood', col: '#4a3020', plain: true }); for (const s of [-1, 1]) A.balustrade(g, s * 8, 0, s * 8, 2.3, 8.4, { mat: 'wood', col: '#4a3020', plain: true });
    for (const x of [-6.5, 6.5]) g.at(x, 8.6, 2.55, () => P.shield(g, { col: x % 2 ? BLUE : RED }));
    A.win(g, 0, 9.6, 10, 9, { kind: 'round', glow: 1, col: '#ffe0b0', mull: 5, t: 0.5 }); g.use('wood', '#4a3020').box(9.2, 1.5, 0.08, 0, 7.7, 2.6); S.atlas.on(g, motto, 0, 8.45, 2.66, 9, 1.4); for (const x of [-9, 9]) { A.doorway(g, x, 3, 4.5); S.atlas.on(g, crestW, x, 7, 0.1, 2, 2.3); } });
  g.at(0, 0, z1, PI, () => { g.use('trim').extrude(A.archBand(5, 5.6, 0.4, 'flat'), 0.4, 0, 0, 0.1); S.atlas.on(g, go, 0, 8.5, 0.1, 10, 1.56); A.rose(g, 0, 15, 3, { glow: 0.8 }); });
  S.volume({ type: 'shaft', pos: [0, 14, z0 + 0.5], to: [0, 0, -8], radius: 3, intensity: 0.35 });
  for (const z of [-12, -1, 10]) for (const x of [-6, 6]) A.chandelier(g, x, 8.5, z, 1.3, { drop: 6, light: 16, range: 20 });
  for (let i = 0; i < 3; i++) P.bunting(g, [-15, 11.5, -12 + i * 11], [15, 11.5, -7 + i * 11], { cols: [RED, GOLD, BLUE], sag: 2.5, gap: 1, drop: 0.7 });
  g.put(model('hoop'), HOOP[0], 0, HOOP[1]);
  // backing for the stands
  for (const s of [-1, 1]) { g.use('panel').box(1.5, 2.8, 30, s * 15.2, 0, -1); for (let i = 1; i < 5; i++) g.use('worn').box(0.8, 0.45 * i, 30, s * (10.1 + i * 0.8), 0, -1, { bev: 0 }); }

  const notes = S.art('notes', 512, 300, (c, w, h, rr) => { c.fillStyle = '#8a6a48'; c.fillRect(0, 0, w, h); speckle(c, w, h, rr, 800, 0.3); [['DETENTION', 'Now with\nextra gruel'], ['BAKE SALE', 'Dragon-fire\ntoasted'], ['TRYOUTS', 'Jousting.\nBring own teeth']].forEach(([t, b], i) => { c.save(); c.translate(20 + i * 165, 40); c.rotate((i - 1) * 0.06); notice(t, b, { size: 0.13, bsize: 0.11 })(c, 145, 210, rr); c.restore(); }); });
  for (const it of LAYOUT.items) {
    if (it.kind === 'locker') { g.put(model('locker'), it.x, 0, it.z, it.yaw); g.put(model('lockerdoor'), it.x + 0.5, 0, it.z + 0.57, it.yaw); continue; }
    if (it.kind === 'bleacher' || it.kind === 'podium') { g.put(model(it.kind), it.x, 0, it.z, it.yaw); continue; }
    g.at(it.x, 0, it.z, it.yaw, () => {
      switch (it.kind) {
        case 'trophies': g.use('fine').box(3, 0.9, 0.7); g.box(3, 1.6, 0.06, 0, 0.9, -0.32); g.box(3.1, 0.12, 0.8, 0, 2.5, 0); for (const s of [-1, 1]) g.box(0.08, 1.6, 0.7, s * 1.46, 0.9, 0); g.box(2.9, 0.04, 0.6, 0, 1.7, 0); for (let i = 0; i < 5; i++) { g.put(model('trophy'), -1.1 + i * 0.55, 0.9, 0, 0, 0.8 + (i % 2) * 0.3); if (i < 4) g.put(model('trophy'), -0.8 + i * 0.55, 1.74, 0, 0, 0.8); } break;
        case 'board': g.use('wood').box(2.7, 1.6, 0.08, 0, 1.3, 0); S.atlas.on(g, notes, 0, 2.1, 0.05, 2.5, 1.46); break;
        case 'bench': P.bench(g); break;
        case 'armour': armour(g); break;
        case 'barrels': P.clutter(g, { k: 0 }); break;
        case 'rack': P.weaponRack(g); break;
      }
    });
  }
  const scuff = S.art('scuff', 128, 128, stain('50,30,15', 0.12)); for (let i = 0; i < 10; i++) S.stain(scuff, r.range(-7, 7), 0, r.range(-16, 16), r.range(1, 3), r() * 6);
  motes(S, { center: [0, 5, 0], size: [24, 9, 36], n: 160, col: '#ffe8c0', vel: [0.05, 0.03, 0.02], r: 0.02, sway: 0.8, k: 1 });

  const seats = [];
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) for (let k = 0; k < 26; k++) if (r() < 0.85) { const x = s * (10.5 + i * 0.8), z = -15.4 + k * 1.13 + r() * 0.2; if (!RESERVED.some(m => Math.abs(m[0] - x) < 0.4 && Math.abs(m[2] - z) < 0.8)) seats.push([x, 0.05 + i * 0.45, z, -s * PI / 2]); }
  const crowd = S.crowd('students', seats, 'sit', { seed: 9 });
  S.wear(['scuff', 'crack', 'papers', 'stain'], [-1.8, 22, 2.4, 62], 18, { size: [0.8, 1.8], opacity: 0.7 }); S.decal('hopscotch', [0.6, 0, 42], { size: 2.6, opacity: 0.7 }); S.wear(['scuff', 'mark', 'confetti', 'scuff'], [-9, -20, 9, 18], 22, { opacity: 0.55 });
  return S.done({ ao: { cell: 0.5 }, update() { crowd.go?.(S.ctl.crowd || 'sit'); } });
}

export function armour(g) {
  g.use('wood').box(0.8, 0.2, 0.8); g.use('steel');
  for (const s of [-1, 1]) { g.lathe([[0.1, 0.2], [0.08, 0.5], [0.1, 0.7], [0.12, 1.05]], s * 0.14, 0, 0, { seg: 8 }); g.tube([[s * 0.3, 1.6, 0], [s * 0.36, 1.3, 0.1], [s * 0.15, 1.15, 0.3]], 0.07, { seg: 6 }); g.ball(0.14, s * 0.3, 1.62, 0); }
  g.lathe([[0.22, 1], [0.2, 1.2], [0.27, 1.5], [0.22, 1.7], [0.08, 1.75]], 0, 0, 0, { seg: 12, sz: 0.7 }); g.lathe([[0.1, 1.75], [0.15, 1.85], [0.15, 2.05], [0.08, 2.15], [0, 2.17]], 0, 0, 0, { seg: 10 });
  g.use('dark').box(0.2, 0.03, 0.05, 0, 1.97, 0.14, { bev: 0 }); g.use('cloth1', '#9a2a24').ball(0.1, 0, 2.25, -0.05, { sy: 1.6 });
  g.use('wood').cyl(0.025, 2.6, 0, 0.2, 0.32, { seg: 5 }); g.use('steel').cone(0.06, 0.4, 0, 2.8, 0.32, { seg: 4 });
}
