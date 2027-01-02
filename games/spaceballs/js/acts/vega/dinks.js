// 13. One More Dune.
import { scene, drive, setFx } from '../../core/blocking.js';
import { party, halt, dinks, cruiser, along, lead } from './common.js';
import { v3, vadd } from '../../core/util.js';

const HARSH = { stage: { variant: 'harsh' } };
const carry = (who, load) => { who.pose('carryPerson'); load.pose('carried'); load.ride(who, 0, 0.9, 0.35, Math.PI / 2); };

const march = scene('march', 'Water. Water.', 37, [2446, 2525], 'desert', async g => {
  g.music('desert');
  const start = along(g, 'camp', 'trek2', 0.2), mid = along(g, 'trek2', 'trek3', 0.2), end = along(g, 'trek2', 'trek3', 0.8);
  const { starr, barf, vespa, dot } = party(g, start, { pose: 'exhausted' });
  g.emitter('sandBlow', g.pos(mid), { scale: 4 }); setFx(g, 'wind', 1.6);
  await g.cut(async () => {
    g.cam.shot({ pos: vadd(g.pos(start), v3(0, 2, 0)), at: vadd(g.pos(start), v3(20, 30, 30)), fov: 40 }); g.post({ white: 0.25 }, 0); await g.wait(1.5); g.post({ white: 0 }, 0.5);
    for (const a of [starr, barf, vespa, dot]) { a.pose('stagger'); a.go(g.by(a, 0, 12), { speed: 0.8 }); }
    await g.talk('thirst', { turn: false, cover: a => { a.look(a.rel(0, 1.2, 6)); g.cam.frame(a, 'mcu', { track: true, angle: 0.3, y: 0.1 }); return true; } });
  });
  g.possess(starr, { control: 'none' });
  for (const a of [starr, barf, vespa, dot]) { a.stop(); a.look(null); a.pose('stagger'); }
  starr.face(mid, true);
  // walk abreast, so the whole sorry procession is in the picture
  const abreast = [[barf, 1.7, -0.6], [vespa, -1.3, -1.2], [dot, 3, -1.6]];
  for (const [a, r, f] of abreast) { a.place(g.by(starr, r, f)); a.follow(null); }
  const file = g.every(dt => { for (const [a, r, f] of abreast) { if (a.attach) continue; const q = starr.rel(r, 0, f), k = Math.min(1, dt * 4); a.driven = true; a.x += (q.x - a.x) * k; a.z += (q.z - a.z) * k; a.y = g.world.ground(a.x, a.z); a.yaw = starr.yaw; a.speed = starr.speed; } });
  lead(g, starr, { ahead: 5, side: 0.6, up: 0.9, look: 1.05, shift: 0.8, fov: 36 });
  const route = [along(g, starr, mid, 0.5), mid];
  await g.play('balance', { text: 'Stagger on through the heat', style: 'march', pose: null, keepCam: true, path: route, speed: 1.3, tip: 1.1, label: 'Footing', goalLabel: 'One more dune', onLeg: (g, s, i) => { if (i === 1) { halt([vespa, dot]); carry(starr, vespa); carry(barf, dot); lead(g, starr, { ahead: 4.2, side: 1.2, up: 0.9, look: 1.1, shift: 0.9, fov: 36, blend: 1.5 }); } } });
  file(); for (const [a] of abreast) { a.driven = false; a.speed = 0; }
  if (!vespa.attach) { halt([vespa, dot]); carry(starr, vespa); carry(barf, dot); }
  halt([barf]);
  await g.cut(async () => {
    barf.place(g.by(starr, 1.8, -0.5)); barf.yaw = starr.yaw;
    await g.talk('carry', { turn: false,
      drop1: async () => { g.cam.frame(barf, 'full', { angle: 0.6 }); dot.ride(null); dot.place(g.by(barf, 0.8, 0.6)); dot.pose('faint'); g.sfx('clang'); await g.flatten(barf, { act: 'fall' }); },
      cover: (a, L, pre) => { if (!L || a.loop !== 'carryPerson') return false; g.cam.frame(a, pre ? 'mcu' : 'medium', { angle: 0.5, side: a === starr ? -1 : 1, track: !!a.path }); return true; },
      each: L => { if (L.id === 'carry.5') starr.go(end, { speed: 0.9 }); if (L.id === 'carry.6') starr.stop(); },
      drop2: async () => { g.cam.frame(starr, 'full', { angle: 0.7, side: -1 }); vespa.ride(null); vespa.place(g.by(starr, -0.6, 0.8)); vespa.pose('faint'); g.sfx('thud'); await g.wait(0.5); await g.flatten(starr, { act: 'fall', wait: 1.2 }); } });
  });
}, HARSH);

const rescue = scene('rescue', 'Dink, dink, dink', 38, [2525, 2608], 'desert', async g => {
  g.music('dinks');
  const at = along(g, 'trek2', 'trek3', 0.8);
  const fallen = ['starr', 'barf', 'vespa', 'dot'].map((k, i) => g.spawn(k, k, g.by(at, [-2, 2, -3.5, 3.5][i], [0, -3, -1.5, -4.5][i], i), { pose: 'faint', solid: false }));
  const from = g.by(at, 0, -30), D = dinks(g, from, 10);
  D.forEach((d, i) => d.place(g.by(from, (i % 2) * 0.5 - 0.25, -i * 1.15)));
  await g.cut(async () => { D.forEach(d => d.go(g.by(d, 0, 8), { speed: 1.5 })); lead(g, D[0], { ahead: 0.5, side: 5, up: 0.4, look: 0.6, fore: -2.2, fov: 40 }); await g.say('march.1', { nocam: true }); });
  g.possess(D[0], { control: 'none' });
  D.forEach((d, i) => { d.stop(); d.place(g.by(from, (i % 2) * 1 - 0.5, 8 - i * 1.1)); });
  lead(g, D[0], { ahead: 2.6, side: 2.4, up: 0.55, look: 0.55, fore: -1.2, fov: 40, blend: 0.5 });
  g.bark('march.2', { force: true });
  await g.play('rhythm', { text: 'March with the Dinks', style: 'dinks',
    onBeat: (g, s, i, r) => { for (const d of D) { const q = d.rel(0, 0, r === 'miss' ? 0.3 : 0.9); if (d !== D[0]) d.do('jump', { speed: 1.8 }); g.slide(d, [q.x, q.z], 0.35); } if (i === 6) g.bark('march.1'); } });
  await g.chat('chief', { kind: 'medium', each: L => { if (L.id === 'chief.1') D[0].do('gasp'); else D[0].do('point'); } });
  g.take(D[0], { speed: 3.2 });
  D.slice(1).forEach((d, i) => d.follow(D[0], 1.2 + i * 0.5, (i % 3) - 1));
  g.merch('m', g.by(at, 8, 4), 'Spaceballs: the Dink canteen');
  await g.errands(Object.fromEntries(fallen.map((a, i) => [a.id, { at: a, label: `Tend to ${a.name}`, r: 2.2, fn: async () => {
    D[0].do('give'); g.sfx(a.id === 'dot' ? 'pour' : 'gulp'); g.fx(a.id === 'dot' ? 'oil' : 'splash', { at: a, scale: 0.6 }); g.bark('tend.' + (i % 3 + 1), { force: true });
    await g.wait(0.6); a.pose('kneel'); g.emote(a, 'relief'); g.award(200, 'tend');
  } }])), { text: 'Revive the fallen travellers' });
  await g.cut(async () => {
    // gather them in a loose arc facing the chief, with the Dinks in ranks behind him
    const [S, B, V, T] = fallen;
    [[S, -0.7, 0], [B, 0.7, 0.1], [V, -1.8, -0.6], [T, 1.9, -0.5]].forEach(([a, r, f]) => a.place(g.by(at, r, f)));
    D.forEach((d, i) => { d.follow(null); d.place(i ? g.by(at, ((i - 1) % 5 - 2) * 0.95 + (i > 5 ? 0.45 : 0), 2.9 + (i > 5 ? 1 : 0) + (i % 2) * 0.25) : g.by(at, 0.3, 1.7)); d.face(g.by(at, 0, -1), true); });
    for (const a of fallen) { a.pose('idle'); a.face(D[0], true); }
    D[0].face(B, true);
    await g.talk('revive', { each: L => { D[0].look(L.who === 'dinks' ? D[0].rel(0, 0.9, 5) : null); if (L.who === 'dinks') { g.group(D.slice(0, 6), { yaw: D[3].yaw, up: 0.5 }); g.react(D, 'cheerOnce'); } } });
    for (const a of [...D, ...fallen]) a.go(along(g, at, 'temple', 0.9), { speed: 1.6 });
    g.cam.shot({ pos: vadd(g.pos(at), v3(10, 4, -10)), at: g.pos(along(g, at, 'temple', 0.5)), fov: 50 }); await g.wait(2.5);
  });
}, HARSH);

const patrol = scene('patrol', 'Drive the thing!', 39, [2608, 2626], 'desert', async g => {
  g.music('villain');
  const { c, helmet, sandurz, driver } = cruiser(g, 'cruiser');
  // His lordship insists on standing.
  const bk = c.def.marks.back; helmet.pose('idle'); helmet.ride(c, bk[0], bk[1] - 0.4, bk[2] + 0.38);
  let n = 0;
  const wide = () => g.rel(c, [2.3, 2.3, 3.6], [0, 1.75, 0.1], { fov: 36, subject: helmet });
  const cover = (a, L, pre) => {
    if (!pre && !L.beat && n++ % 3 === 0) { wide(); return true; }
    // each rider from their own side of the car; Helmet over the heads in front
    const e = a.eye, d = pre || L.beat ? 1.9 : 2.4, p = a === helmet ? a.rel(2.2, 0, 1.6) : a.rel((a === sandurz ? 1 : -1) * 1.5, 0, d * 0.8);
    g.cam.shot({ pos: [p.x, e.y + (a === helmet ? 0.1 : 0.2), p.z], at: [e.x, e.y - 0.12, e.z], fov: a === helmet ? 27 : 24, dof: 0.6 }); Object.assign(g.cam.s, { auto: true, on: a, kind: 'mcu', fit: { a, ea: e, k: 1 } }); return true;
  };
  await g.chat('cruiser', { turn: false, cover, lurch: () => {} });
  g.possess(driver, { control: 'none' }); wide();
  await g.act('Floor it', null, { kind: 'tap', quiet: false });
  await g.cut(async () => {
    g.shipShot(c, { a: 1.2, a2: 1.8, d: 1.5, h: 0.3, dur: 3, wait: 0 });
    c.set('thrust', 1); g.sfx('ignite'); g.sfx('skid'); g.fx('sand', { at: c, scale: 3 });
    helmet.ride(c, bk[0], bk[1] - 0.45, bk[2]); helmet.pose('sit');
    helmet.do('recoil'); g.tween(1.2, u => { helmet.pitch = -0.6 * (1 - u); }, 'elastic');
    const to = c.rel(0, 0, 14); await c.move({ to: [to.x, to.z] }, 1.3, 'in');
  });
  helmet.pitch = 0; g.music('chase');
  const f = g.mark('field'), P = (x, z) => [f.x + x, f.z + z];
  await g.play(drive, { text: 'Drive the thing across the dunes', car: c, riders: [helmet, sandurz], path: [P(10, 10), P(30, 40), P(-10, 50), P(-60, 20), P(-80, -40), P(-70, -110)], speed: 15, rocks: 10, goalLabel: 'Grid seventy-eight',
    onBump: () => { g.toast(g.rand.pick(['Lord Helmet felt that.', 'Sandurz makes a note.', 'The suspension files a complaint.'])); } });
  await g.cut(async () => { cover(helmet, {}, true); g.emote(helmet, 'annoy'); g.fx('dust', { at: c, scale: 2 }); await g.wait(1.2); });
});

export default { id: 'dinks', cast: ['starr', 'barf', 'vespa', 'dot', 'dink', 'dink:chief', 'helmet:desert', 'sandurz:desert', 'trooper:desert'], models: ['cruiser', 'play/boulder'], scenes: [march, rescue, patrol] };
