import { Scene, THREE, loadModels, model, sharedGeo } from '../kit/scene.js';
import '../kit/things.js';
import { P } from '../kit/props.js';
import * as A from '../kit/arch.js';
import { farCastle } from '../kit/land.js';
import { banner, fonts, notice, stain, text, clothBg, frame, charge } from '../kit/paint.js';
import { backdrop, flatArt, playbill, portrait, stageFloor, ogreShadow } from '../kit/art.js';
import { flames, halos, motes } from '../kit/glow.js';
import { GROUND as G, WING, HOUSE, BIG, TK, FALL, TOWER, CLAMK, TRAP, CATWALK, SEATS, seatY, LAYOUT, RESERVED } from './theatre.js';

const PI = Math.PI, RED = '#8a1a26', GOLD = '#e0b040', WOOD = '#5a3a26', STONE = '#a89c90';

export async function build(ctx) {
  const S = new Scene(ctx, { seed: 77, kit: { grime: 0.3 } }), g = S.geo, r = S.r, v = S.variant, night = !v, empty = v === 'rehearsal';
  await Promise.all([loadModels(ctx.R, 'stage'), fonts()]);
  const glowList = [];

  // ------------------------------------------------------------ courtyard
  g.use('cobble', '#a89a88').with({ uvK: 1.2 }, () => g.quad([-60, G, 70], [60, G, 70], [60, G, -60], [-60, G, -60]));
  const wallO = { wcol: STONE, rcol: '#4a5a8a', floors: 3, fh: 5, kind: 'round', arcade: true, glow: 0.25, sides: false, chimneys: 0, bays: 14, quoins: false };
  for (const s of [-1, 1]) g.at(s * 40, G, 10, -s * PI / 2, () => A.hall(g, 80, 12, wallO));
  g.at(0, G, 52, PI, () => A.hall(g, 70, 12, { ...wallO, door: true, arcade: false }));
  g.at(0, G, -36, 0, () => A.hall(g, 80, 12, { ...wallO, floors: 4, arcade: false }));
  for (const [x, z] of [[-36, 48], [36, 48], [-36, -32], [36, -32]]) A.tower(g, x, z, 6, 30, { y: G, col: STONE, rcol: '#4a5a8a', spire: 16, glow: 1 });
  S.root.add(S.make(f => farCastle(f, 20, 10, -150, 2.2, { wall: '#d0c4b4', roof: '#4a5a8a' }), { shadow: false }));
  const ban = S.art('ban', 200, 500, banner(RED, GOLD, 'crown', { text: 'C' })), ban2 = S.art('ban2', 200, 500, banner('#4a2a6a', GOLD, 'C'));
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) g.at(s * 33.6, G, -10 + i * 10, -s * PI / 2, () => S.atlas.hang(g, i % 2 ? ban : ban2, 0, 14, 0.3, 2.2, 5.5, { ph: i, wind: 0.3 }));
  for (let i = 0; i < 6; i++) g.at(-25 + i * 10, G, 45.6, PI, () => S.atlas.hang(g, i % 2 ? ban2 : ban, 0, 14, 0.3, 2.2, 5.5, { ph: i, wind: 0.3 }));
  // market stalls along the back of the house
  for (let i = 0; i < 7; i++) g.at(-24 + i * 8, G, 41, PI, () => A.house(g, 5, 4, { floors: 1 + (i % 2), chimney: false, glow: 1, rcol: ['#8a4a3a', '#5a6a4a', '#6a5a7a'][i % 3] }));
  for (const s of [-1, 1]) P.bunting(g, [s * 33, 13, 40], [s * 24, 17, 9], { cols: [RED, GOLD, '#4a2a6a'], sag: 2, gap: 1.2, drop: 0.8 });
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const x = s * 20, z = 14 + i * 7; g.at(x, G, z, () => P.brazier(g, { light: i % 2 ? 0 : 14 })); glowList.push([x, G + 1.4, z, 2.2]); }

  // ------------------------------------------------------------ stage deck
  g.use('deck', '#8a7c58').span(-14, -0.2, -12, 14, 0, 8, { bev: 0 });
  for (const s of [-1, 1]) g.use('worn').span(s * 14, -0.2, -12, s * WING, 0, 8, { bev: 0 });
  g.use('panel', '#6a3a2a').span(-WING, G, 7.7, WING, -0.2, 8, { bev: 0 });
  for (const s of [-1, 1]) g.use('worn').span(s * WING - 0.1, G, -12, s * WING + 0.1, -0.2, 8, { bev: 0 });
  g.use('gold').box(48, 0.12, 0.2, 0, -0.25, 8.05);
  for (let x = -22; x <= 22; x += 4) g.at(x, G + 0.75, 8.05, () => { g.use('gold').extrude(A.star(0.4, 0.18), 0.06, 0, 0, 0, { bev: 0 }); });
  const floorArt = S.art('floor', 1024, 600, stageFloor);
  S.atlas.quad(floorArt, [-13.5, 0.02, 7.5], [13.5, 0.02, 7.5], [13.5, 0.02, -10], [-13.5, 0.02, -10], { decal: true });
  for (const s of [-1, 1]) g.at(s * 12, G, 12, () => A.stairs(g, 3, 1.6, 4, { mat: 'plank', n: 8 }));

  // ------------------------------------------------------------ proscenium and fly tower
  for (const s of [-1, 1]) {
    g.use('paint', '#5a1a2a').box(10, 18, 1.5, s * 19, 0, 7.75);
    g.use('gold'); for (const x of [14.2, 23.8]) g.box(0.4, 18, 1.7, s * x, 0, 7.75);
    for (let y = 0; y < 18; y += 6) g.box(10, 0.3, 1.7, s * 19, y, 7.75);
    for (const x of [14.8, 23.2]) A.column(g, s * x, 0, 8.9, 0.45, 14, { mat: 'marble', col: '#d8ccb8', flutes: true });
    g.at(s * 19, 0, 8.52, () => {
      const pt = S.art('pt' + s, 400, 560, portrait({ crown: s > 0, hat: s < 0 ? '#6a2a8a' : null, coat: s > 0 ? '#a01e28' : '#2a6a5a', rays: true, bg: s > 0 ? '#4a5a9a' : '#8a4a6a', caption: s > 0 ? 'His Majesty' : 'The Star' }));
      g.use('gold').box(5.4, 7.4, 0.15, 0, 3.3, 0.05); S.atlas.on(g, pt, 0, 7, 0.15, 5, 7);
      S.atlas.hang(g, ban, 0, 17, 0.2, 2.2, 5, { wind: 0.2 });
    });
    g.use('worn', '#7a6450').span(s * WING, 0, -12.5, s * (WING + 0.4), 20, 8, { bev: 0 });
    // scaffold on the outside
    g.use('wood', WOOD); for (let z = -12; z <= 8; z += 5) { g.box(0.3, 22, 0.3, s * 25, G, z); for (let y = 2; y < 20; y += 6) g.beam([s * 25, y, z], [s * 25, y + 6, Math.min(8, z + 5)], 0.18); }
    for (let y = 2; y < 22; y += 6) g.box(0.25, 0.25, 20, s * 25, y, -2);
  }
  g.use('paint', '#5a1a2a').box(48.4, 4, 1.6, 0, 14, 7.75); g.use('gold').box(48.6, 0.4, 1.9, 0, 14, 7.75); g.box(48.8, 0.5, 2, 0, 18, 7.75);
  const title = S.art('title', 1600, 180, (c, w, h, rr) => { clothBg(c, w, h, rr, '#3a1030'); frame(c, w, h, 10, GOLD, 8); text(c, 'The Ballad of Prince Me', w / 2, h / 2 + 6, w * 0.8, 120, { fill: '#f4cc60', shadow: 'rgba(0,0,0,.8)' }); charge(c, 'star', 90, 90, 50, GOLD); charge(c, 'star', w - 90, 90, 50, GOLD); });
  S.atlas.rect(title, 0, 16.1, 8.6, 26, 2.9, 0, { lit: night });
  g.put(model('crestpiece'), 0, 18.5, 8, 0, 1.6);
  for (let x = -13.5; x <= 13.5; x += 1.5) { g.use('glow', '#ffd890').ball(0.13, x, 14.2, 8.75, { rows: 4 }); if (x % 3 === 0) glowList.push([x, 14.2, 8.9, 0.9]); }
  // valance
  for (let i = 0; i < 7; i++) g.use('velvet', RED).grid(10, 4, (u, w) => [-14 + i * 4 + u * 4, 14 - w * (0.8 + Math.sin(u * PI) * 1.2), 7.6 + Math.sin(u * PI) * 0.3, 0.7 + 0.3 * Math.sin(u * PI)]);
  // fly grid
  g.use('wood', WOOD); for (let z = -12; z <= 8; z += 4) g.box(48, 0.5, 0.4, 0, 20, z); for (let x = -24; x <= 24; x += 8) g.box(0.4, 0.4, 20, x, 20.5, -2);
  g.use('worn', '#4a3a30').span(-WING, 0, -12.6, WING, 20, -12.2, { bev: 0 });
  // catwalk
  const C = CATWALK;
  const cl = C.z1 - C.z0, cz = (C.z0 + C.z1) / 2;
  g.use('plank').box(2.4, 0.15, cl, C.x, C.y - 0.15, cz);
  g.use('wood', WOOD); for (const s of [-1, 1]) { g.box(0.08, 0.08, cl, C.x + s * 1.2, C.y + 1, cz, { bev: 0 }); for (let z = C.z0; z <= C.z1; z += 2) { g.box(0.08, 1, 0.08, C.x + s * 1.2, C.y, z, { bev: 0 }); if (s < 0 && (z - C.z0) % 6 === 0) g.box(0.25, C.y, 0.25, C.x - 1.2, 0, z); } }
  g.at(C.x - 1.4, 0, C.z0 + 1, PI / 2, () => P.ladder(g, C.y + 1));
  S.light([C.x + 2.5, C.y + 3, 1], { color: '#ffd0a0', intensity: 45, range: 16, priority: 1 });
  if (night) S.light([HOUSE[0] - 3, 3.5, HOUSE[1] + 5.5], { color: '#ffc890', intensity: 22, range: 10 });
  // a follow spot on the gallery that chapters can aim: ctl.gallery = [x,y,z] | actor id
  const galSrc = [C.x + 1.7, C.y + 1.1, C.z1 - 0.6];
  g.use('iron').beam([C.x + 1.1, C.y - 0.1, galSrc[2]], [galSrc[0], C.y - 0.05, galSrc[2]], 0.12);

  // ------------------------------------------------------------ scenery
  const sky = S.art('sky', 2000, 1100, backdrop);
  S.atlas.rect(sky, 0, 9, -12, 32, 18, 0, { lit: 'soft' });
  const arts = { waves: S.art('waves', 768, 256, flatArt('waves')), tree: S.art('tree', 320, 480, flatArt('tree')), dunes: S.art('dunes', 640, 320, flatArt('dunes')), deer: S.art('deer', 256, 256, flatArt('deer')), hills: S.art('hills', 768, 256, flatArt('hills')), rocks: S.art('rocks', 512, 512, flatArt('rocks')), griffin: S.art('griffin', 320, 320, flatArt('griffin')), cactus: S.art('cactus', 256, 320, flatArt('cactus')), sun: S.art('sun', 320, 320, flatArt('sun')), wave: S.art('wave', 320, 256, flatArt('wave')) };
  const FL = { waves: [9, 3], tree: [4, 6], dunes: [8, 4], deer: [2, 2], hills: [12, 4], rocks: [8, 8], griffin: [2.6, 2.6], cactus: [1.4, 1.75], sun: [5, 5], wave: [2.2, 1.75] };
  const flat = (k, x, z, a = 0, s = 1, y = 0) => { const [w, h] = FL[k]; g.at(x, y, z, a, () => { S.atlas.on(g, arts[k], 0, h * s / 2, 0, w * s, h * s, { lit: 'soft' }); g.use('wood').beam([0, 0, -1], [0, h * s * 0.5, -0.05], 0.08, 0.08, { bev: 0 }); }); };
  flat('rocks', 1, -11.3, 0, 1.5); flat('hills', -7, -10.8, 0, 1.3); flat('hills', 7, -10.6, 0, 1.3); flat('tree', -3.8, -10.2, 0.1, 1.4); flat('tree', 4.5, -10.3, -0.1, 1.2); flat('tree', -14, -10, 0.4, 1.5); flat('tree', 14.5, -10.5, -0.4, 1.5);
  for (const s of [-1, 1]) for (const z of [-9, -4.5, 6.3]) { flat('tree', s * 14.6, z, -s * 0.6, z > 0 && s < 0 ? 1 : 1.3); g.at(s * 17.3, 0, z - 0.3, () => P.curtain(g, 2.4, z > 0 && s < 0 ? 8 : 14, { col: '#2a1a2a', folds: 5 })); }
  // clouds hanging in banks
  const clouds = [[], [], []];
  for (let i = 0; i < 26; i++) { const s = i % 2 ? 1 : -1, t = r(), x = s * (5.5 + t * 9), y = 7 + r() * 8, z = -11.5 + r() * 1.2; clouds[i % 3].push([x, Math.min(y, 16), z, r.range(-0.2, 0.2), r.range(0.9, 1.5)]); g.use('rope').tube([[x, y, z], [x, 20, z]], 0.015, { seg: 3 }); }
  clouds.forEach((l, i) => S.inst(model('cloud' + i), l));
  g.put(model('swamphouse'), HOUSE[0], 0, HOUSE[1], HOUSE[2], BIG);
  // run-time flats for the musical
  for (const k of Object.keys(arts)) S.maker('flat_' + k, p => { const [w, h] = FL[k], s = p.data.s || 1, grp = new THREE.Group(), pc = S.atlas.piece(S.R, arts[k], w * s, h * s, { base: true, lit: 'soft' }); if (p.data.flip) pc.scale.x = -1; grp.add(pc); return grp; });
  // Falling bakes for the catch game.
  const bakes = {};
  S.maker('drop', p => { const k = p.data.drop; bakes[k] ||= S.object(sharedGeo(k)); const o = bakes[k].clone(), grp = new THREE.Group(); o.scale.setScalar(k === 'cake' ? 1 : 1.6); grp.add(o); return grp; });
  // giant ogre shadow thrown on the backdrop: ctl.shade 0..1
  const shadeC = document.createElement('canvas'); shadeC.width = shadeC.height = 256; ogreShadow(shadeC.getContext('2d'), 256, 256);
  const shadeT = new THREE.CanvasTexture(shadeC), shadeM = new THREE.MeshBasicMaterial({ map: shadeT, transparent: true, opacity: 0, depthWrite: false, color: 0x000000, fog: false });
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(12, 12).translate(0, 6, 0), shadeM); shade.position.set(TRAP[0] - 1, 0, -8.5); shade.renderOrder = 3; shade.visible = false; S.root.add(shade); S.trash.push(shadeT, shadeM, shade.geometry);
  const glowC = document.createElement('canvas'); glowC.width = glowC.height = 128; { const c = glowC.getContext('2d'), gr = c.createRadialGradient(64, 64, 4, 64, 64, 64); gr.addColorStop(0, 'rgba(255,170,80,1)'); gr.addColorStop(0.6, 'rgba(255,110,40,0.6)'); gr.addColorStop(1, 'rgba(255,80,20,0)'); c.fillStyle = gr; c.fillRect(0, 0, 128, 128); }
  const glowT = new THREE.CanvasTexture(glowC), glowM = new THREE.MeshBasicMaterial({ map: glowT, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(20, 20).translate(0, 5, -0.2), glowM); halo.renderOrder = 2; shade.add(halo); S.trash.push(glowT, glowM, halo.geometry);

  // ------------------------------------------------------------ moving parts
  const part = (id, ...kids) => { const grp = new THREE.Group(); grp.add(...kids); return S.prop(id, grp); };
  const sized = (name, k) => { const o = S.object(model(name)); o.scale.setScalar(k); const w = new THREE.Group(); w.add(o); return w; };
  // state topples the tower along FALL, twisting so its window ends up facing the house.
  const tilt = new THREE.Group(), body = sized('stagetower', TK); tilt.rotation.order = 'YXZ'; tilt.rotation.y = FALL - TOWER[2]; body.rotation.y = TOWER[2] - FALL; tilt.add(body);
  part('tower', tilt).userData.set = s => { tilt.rotation.x = s * 1.5; tilt.position.y = s * 1.35 * TK; body.rotation.y = (TOWER[2] - FALL) * (1 - s) - 1.6 * s; };
  const leaf = sized('swampdoor', BIG); part('swampdoor', leaf).userData.set = s => { leaf.rotation.x = s * 1.5; };
  const halves = [-1, 1].map(s => { const h = S.make(c => { c.at(-s * 7, 0, 0, () => P.curtain(c, 14, 14, { col: RED, folds: 20, depth: 0.25 })); c.use('gold').box(14, 0.3, 0.5, -s * 7, 0.2, 0, { bev: 0 }); }); h.position.x = s * 14; return h; });
  part('curtain', ...halves).userData.set = s => { for (const h of halves) h.scale.x = 1 - s * 0.86; };
  const lids = [-1, 1].map(s => { const l = S.make(c => c.use('plank', '#6a5a3a').box(1.5, 0.06, 3, -s * 0.75, 0, 0)); l.position.x = s * 1.5; l.userData.s = s; return l; });
  const hole = S.make(c => c.use('dark').box(3, 0.03, 3, 0, 0, 0, { bev: 0 }));
  part('trap', hole, ...lids).userData.set = s => { for (const l of lids) l.rotation.z = -l.userData.s * s * 1.7; };
  const lid = S.object(model('clamlid')); lid.position.set(0, 1.3, -1.6);
  const shell = new THREE.Group(); shell.scale.setScalar(CLAMK); shell.add(S.object(model('clambase')), lid);
  part('clam', shell).userData.set = s => { lid.rotation.x = -s * 1.5; };

  // ------------------------------------------------------------ wings
  for (const it of LAYOUT.items) {
    if (it.kind === 'clutter') g.at(it.x, 0, it.z, it.yaw, () => P.clutter(g, { k: 1 }));
    else if (it.kind === 'desk') g.at(it.x, 0, it.z, it.yaw, () => { P.table(g, { w: 1.6, d: 0.8, h: 0.9 }); g.at(-0.4, 0.9, 0, () => P.lantern(g, { always: true, light: 6 })); g.at(0.3, 0.9, 0, () => P.books(g)); });
    else g.put(model(it.kind), it.x, 0, it.z, it.yaw);
  }
  for (const s of [-1, 1]) {
    g.use('wood', WOOD).box(0.2, 0.2, 16, s * 23.6, 1.2, -2);
    for (let i = 0; i < 14; i++) { const z = -9.5 + i * 1.1; g.use('rope').tube([[s * 23.5, 1.3, z], [s * 23.5, 20, z]], 0.02, { seg: 3 }); if (i % 3 === 0) g.at(s * 23.2, 3 + (i % 4), z, () => P.sandbag(g), 1.5); }
    g.at(s * 20, 6, -3, () => { g.use('rope').tube([[0, 0.5, 0], [0, 14, 0]], 0.02); P.lantern(g, { always: true, light: 60, range: 22 }); }); g.lights[g.lights.length - 1].priority = 1;
    S.light([s * 19, 3, 3], { color: '#ffc890', intensity: 25, range: 14 });
  }
  const cue = S.art('cue', 256, 320, notice('CUES', '1. Lights\n2. Cherubs\n3. Clam\n4. Ogre\n5. Applause\n(mandatory)', { bsize: 0.08 }));
  S.atlas.rect(cue, 23.9, 2.2, 4.5, 1, 1.25, -PI / 2);
  if (empty) { // building work in progress
    for (const [x, z, a] of [[-1, -9, 0.2], [12.5, 4, -0.6], [-12.5, 3, 0.5]]) g.at(x, 0, z, a, () => { g.rot(-0.2, 0, 0, () => P.ladder(g, 5)); });
    for (const [x, z] of [[-12, -1], [12, 0], [3, -9.5]]) g.at(x, 0, z, x, () => { P.bucket(g); g.at(0.6, 0, 0.3, () => P.crate(g, { s: 0.7 })); });
    flat('waves', -20, -10, 0.3, 0.6); flat('dunes', 20, -9.5, -0.3, 0.6);
  }

  // ------------------------------------------------------------ orchestra and audience
  g.use('carpet', '#6a1a2a').box(16, 0.04, 3.5, 0, G, 11.75, { bev: 0 });
  g.use('carved', '#6a2a24').box(16.4, 1, 0.2, 0, G, 13.5); g.use('gold').box(16.6, 0.1, 0.3, 0, G + 1, 13.5);
  for (const s of [-1, 1]) g.use('carved', '#6a2a24').box(0.2, 1, 3.5, s * 8.1, G, 11.75);
  for (let i = 0; i < 6; i++) g.put(model('stand'), -6 + i * 2.4, G, 11.6, PI);
  g.put(model('timpani'), -7, G, 10.6); g.put(model('timpani'), -5.8, G, 10.5, 0, 0.85); g.put(model('harp'), 7, G, 10.7, 0.5);
  const seats = [];
  for (const s of [-1, 1]) for (let i = 0; i < SEATS.rows; i++) {
    const z = SEATS.z0 + i * SEATS.gap, y = seatY(i), w = SEATS.x1 - SEATS.x0, cx = s * (SEATS.x0 + w / 2);
    if (i) g.use('worn').box(w, y - G, SEATS.gap, cx, G, z, { bev: 0, skip: 'b' });
    g.use('plank', '#7a4a2a').box(w - 0.2, 0.08, 0.45, cx, y + 0.4, z + 0.1, { bev: 0 }); g.box(w - 0.2, 0.4, 0.06, cx, y + 0.6, z + 0.35, { bev: 0 });
    g.use('wood', WOOD); for (let x = SEATS.x0 + 0.3; x < SEATS.x1; x += 3) g.box(0.1, 1, 0.4, s * x, y, z + 0.15, { bev: 0 });
    for (let x = SEATS.x0 + 0.6; x < SEATS.x1 - 0.3; x += 0.95) if (r() < 0.85 && !RESERVED.some(m => Math.abs(m[0] - s * x) < 0.5 && Math.abs(m[2] - z) < 0.5)) seats.push([s * x, y, z + 0.1, PI]);
  }
  g.use('carpet', '#7a1a2a').box(3, 0.03, 30, 0, G, 28.5, { bev: 0 });
  const bill = S.art('bill', 400, 560, playbill);
  for (const s of [-1, 1]) g.at(s * 4, G, 35, () => { g.use('wood').box(1.8, 2.4, 0.1, 0, 0.6, 0); for (const x of [-0.8, 0.8]) g.box(0.1, 3, 0.1, x, 0, -0.1); S.atlas.on(g, bill, 0, 1.8, 0.06, 1.6, 2.24); });
  const scuff = S.art('scuff', 128, 128, stain('30,20,10', 0.3)); for (let i = 0; i < 12; i++) S.stain(scuff, r.range(-14, 14), 0.01, r.range(-9, 7), r.range(1, 2.5), r() * 6);

  // ------------------------------------------------------------ light
  const foot = []; for (let x = -10; x <= 10; x += 2) { g.use('brass').ball(0.2, x, 0, 7.8, { half: true, rows: 4 }); g.use('glow', '#ffc070').ball(0.1, x, 0.15, 7.65, { rows: 3 }); foot.push([x, 0.25, 7.6, 0.8]); }
  const wash = [];
  if (night) {
    for (const x of [-7, 7]) wash.push(S.light([x, 2.5, 8], { color: '#ffb870', intensity: 30, range: 18, priority: 1 }));
    wash.push(S.light([0, 12, 14], { type: 'spot', target: [0, 0, -1], angle: 0.75, color: '#ffd8a8', intensity: 90, range: 40, priority: 2 }));
    wash.push(S.light([0, 10, -9], { color: '#7080ff', intensity: 30, range: 22 }));
  }
  else for (const x of [-7, 7]) S.light([x, 6, 6], { color: '#ffc890', intensity: 40, range: 22, priority: 1 });
  const lamps = halos(S, [...glowList, ...(night ? foot : [])], { k: night ? 0.6 : 0.25 });
  // follow spots: ctl.spot = [x,y,z] | actor id, ctl.spot2 likewise
  const spots = ['spot', 'spot2', 'gallery'].map((key, i) => {
    const src = i === 2 ? galSrc : [i ? 10 : -10, 13.2, 10], L = S.light(src, { type: 'spot', target: [0, 0, 0], angle: i === 2 ? 0.13 : 0.12, penumbra: 0.4, color: '#fff0d0', intensity: 220, range: 45, beam: 0.6, priority: 3 });
    const head = S.add(S.object(model('spotlight')), ...src); if (i < 2) g.use('iron').box(0.1, 0.1, 2.5, src[0], 11.5, 9.5); else { head.rotation.y = PI / 2; head.scale.setScalar(0.7); } L.set({ visible: false });
    return { key, L, head, at: new THREE.Vector3(0, 0, 0), on: false };
  });
  const flares = flames(S, [-6, -3, 0, 3, 6, 9].map(x => [x - 1.5, 0, TRAP[1] - 3, 1.6]), { k: 2.5 }); flares.level(0);
  const flareL = S.light([TRAP[0], 2, TRAP[1] - 2], { color: '#ff8030', intensity: 60, range: 20, flicker: 'fire' }); flareL.level(0);
  const petals = motes(S, { center: [0, 6, 0], size: [26, 12, 14], n: 300, col: '#ff4060', col2: '#ff90a0', vel: [0.2, -1.2, 0], r: 0.07, sway: 0.6, add: false, leaf: true, k: 1, twinkle: 0 }); petals.visible = false;
  if (night) motes(S, { center: [0, 6, 0], size: [30, 12, 16], n: 120, col: '#ffe0b0', vel: [0.05, 0.05, 0], r: 0.025, sway: 1, k: 0.8 });

  const crowd = empty ? null : S.crowd('audience', seats, 'sit', { seed: 4, staySeated: true, shadows: false, k: S.lod < 0.6 ? 0.55 : 0.8 });
  // Villains massed along the back of the stage for the finale: ctl.horde = crowd anim.
  const hordeSpots = [];
  for (let i = 0; i < 44; i++) { const row = i % 3, x = -13 + (Math.floor(i / 3) / 14) * 26 + row * 0.6 + r.range(-0.3, 0.3), z = -9.3 + row * 1.5 + r.range(-0.3, 0.3); if (Math.hypot(x + 9, z + 6.5) < 3.4 || Math.hypot(x - HOUSE[0], z - HOUSE[1]) < 4) continue; hordeSpots.push([x, 0, z, Math.atan2(-x * 0.5, 6 - z)]); }
  for (const s of [-1, 1]) for (let i = 0; i < 8; i++) hordeSpots.push([s * (11.5 + (i % 2) * 1.4), 0, -2.5 + Math.floor(i / 2) * 1.8 + (i % 2) * 0.8, -s * 1.3]);
  let horde = null;
  const fl = S.ease('flares', 0, 6), dim = S.ease('dim', 0, 3), sh = S.ease('shade', 0, 2.5), tmp = new THREE.Vector3(); let washCol = '';
  S.wear(['scuff', 'mark', 'dust', 'scuff'], [-12, -8, 12, 6.5], 22, { y: 0, opacity: 0.6, ok: (x, z) => Math.hypot(x - 1.5, z + 2.5) > 3.2 }); S.wear(['splat', 'papers', 'scuff', 'dust'], [-23, -10, 23, 6], 16, { y: 0, ok: x => Math.abs(x) > 15.5 }); S.wear(['crack', 'stain', 'moss'], [-32, 14, 32, 44], 24, { y: -1.6, size: [2, 4], ok: (x, z) => Math.abs(x) > 19 || z > 35 });
  return S.done({ ao: { bounds: [-26, -2, -14, 26, 22, 14], cell: 0.6 }, chunk: 50, update(dt, gm) {
    const c = S.ctl;
    if (crowd) { crowd.go?.(c.crowd || 'sit'); crowd.object.visible = !c.empty; }
    for (const s of spots) {
      const t = c[s.key], a = typeof t === 'string' ? gm.actor(t) : null, p = a ? a.chest : Array.isArray(t) ? t : null;
      if (!!p !== s.on) { s.on = !!p; s.L.set({ visible: s.on }); if (p) s.at.fromArray(p); }
      if (p) { s.at.lerp(tmp.fromArray(p), c.snapSpot ? 1 : 1 - Math.exp(-dt * 8)); s.L.set({ target: s.at.toArray(), color: c[s.key + 'Col'] || '#fff0d0' }); s.head.lookAt(s.at); }
    }
    const f = fl(dt); flares.level(f); flareL.level(f);
    const d = 1 - dim(dt) * 0.85; for (const l of wash) l.level(d); if (night) lamps.level(0.6 * d);
    if ((c.wash || '') !== washCol) { washCol = c.wash || ''; if (wash[2]) wash[2].set({ color: washCol || '#ffd8a8' }); }
    const k = sh(dt); shade.visible = k > 0.01; if (shade.visible) { shadeM.opacity = Math.min(0.9, k * 1.5); glowM.opacity = Math.min(0.8, k * 1.5); shade.scale.setScalar(0.3 + k * 0.7); }
    if (c.horde && !horde) horde = S.crowd('villains', hordeSpots, c.horde, { seed: 9, k: S.lod < 0.6 ? 0.6 : 1 });
    if (horde) { horde.object.visible = !!c.horde; if (c.horde) horde.go?.(c.horde); }
    petals.visible = !!c.petals;
  } });
}
