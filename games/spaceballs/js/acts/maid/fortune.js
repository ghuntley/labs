// 29. Check the Cookie.
import { scene, cab, cabin, wedding } from '../../core/blocking.js';
import { v3, vadd, vmix } from '../../core/util.js';

const again = scene('again', 'Take two', 96, [5070, 5108], 'grounds', async g => {
  g.music('royal');
  await g.cut(async () => { g.push('sign', 3, 0.2); await g.wait(2.5); });
  await g.stage('chapel', { variant: 'again' });
  wedding(g, { n: 10 });
  const vespa = g.spawn('vespa', 'vespa', [0.7, 0, -15.5], { held: 'bouquet' }), roland = g.spawn('roland', 'roland', [-0.7, 0, -15.5]), usher = g.spawn('usher', 'usher', 'usher');
  g.spawn('dot', 'dot', [1.6, 0, -16.8], { face: vespa }); g.pair(vespa, roland, true); usher.face(roland, true);
  usher.do('wave'); await g.chat('again', { upto: 3, house: 0 });
  g.possess(roland, { control: 'none' });
  await g.act('Tell her the truth');
  await g.chat('again', { after: 3, house: 0 });
}, { stage: { variant: 'again' } });

const cookie = scene('cookie', 'Check the cookie', 98, [5108, 5186], 'rv', async g => {
  g.music('sad');
  const { starr, barf } = cab(g), cover = cabin(g), o = { cover, turn: false };
  await g.chat('hungry', { ...o, upto: 5, each: L => { if (L.id === 'hungry.3') { starr.do('give', { upper: true }); barf.hold('cookie'); } } });
  g.possess(barf, { control: 'none' }); g.cam.frame(barf, 'medium', { yaw: 0.45, size: 0.95, x: 0 });
  await g.play('mash', { text: 'Crack open the fortune cookie', label: 'Squeeze', goalLabel: 'Cracking', need: 14, sfx: 'crunch', onPress: (g, s, n) => { if (n % 3 === 1) barf.do('bump', { upper: true }); g.fx('crumbs', { at: barf.chest, scale: 0.2 }); } });
  let yogurt, aura;
  await g.cut(async () => {
    await g.talk('hungry', { ...o, after: 5, crack: async () => {
      g.sfx('crunch'); g.sfx('magic'); barf.hold(null); g.fx('crumbs', { at: barf.chest, scale: 0.5 }); g.music('temple');
      const mote = g.prop('mote', { shape: 'orb', size: [0.08, 0.08, 0.08], color: 0xffc040, at: barf.rel(0, 1.1, 0.4) }), trail = g.emitter('glitter', mote, { color: 0xffc040 });
      const spot = g.by(g.mark('doorway'), 0, -0.3, 0, 0.5);
      g.cam.shot('est'); await mote.move({ to: [spot[0], 1.2, spot[2]], arc: 0.4 }, 1.5); mote.remove(); trail.stop();
      yogurt = g.spawn('yogurt', 'yogurt:spirit', spot, { fixed: true, solid: false, fx: { gold: 1, dissolve: 1 } });
      g.fx('appear', { at: yogurt, color: 0xffc040 }); aura = g.emitter('aura', yogurt, { off: [0, 0.5, 0], color: 0xffc040 });
      await g.tween(1, u => yogurt.effect('dissolve', 1 - u));
      starr.look(yogurt); barf.look(yogurt);
    } });
    const both = { turn: false, cover: (a, L, pre) => (a === yogurt ? false : cover(a, L, pre)) };
    await g.talk('fortune', { ...both, upto: 7, medallion: async () => { starr.hold('medallion'); const m = g.item('medallion', starr.rel(0, 1.1, 0.45), { scale: 1.5 }); g.insert(m, { yaw: starr.yaw, d: 0.45 }); g.fx('glitter', { at: m, scale: 0.3 }); g.sfx('chime'); await g.wait(1.5); m.remove(); starr.hold(null); } });
  });
  await g.act('Thank Yogurt');
  await g.chat('fortune', { after: 7, turn: false, cover: (a, L, pre) => (a === yogurt ? false : cover(a, L, pre)),
    melt: async () => { g.cam.frame(yogurt, 'full'); g.sfx('shimmer'); g.tween(4, u => { yogurt.effect('dissolve', u * 0.9); yogurt.y = 0.5 - u * 0.25; }); } });
  await g.cut(async () => { aura.stop(); g.fx('glitter', { at: yogurt, color: 0xffc040, scale: 1.5 }); yogurt.remove(); starr.look(null); barf.look(null); });
});

const fuel = scene('fuel', 'Liquid Schwartz', 98, [5186, 5226], 'rv', async g => {
  g.music('heroic');
  const { starr, barf } = cab(g), cover = cabin(g), o = { cover: (a, L, pre) => (['sit', 'drive'].includes(a?.loop) ? cover(a, L, pre) : false), turn: false };
  await g.chat('fuel', { ...o, upto: 2 });
  g.possess(barf, { control: 'none' }); g.cam.shot('cab');
  await g.act('Open the glove box');
  await g.chat('fuel', { ...o, after: 2, upto: 4, open: async () => { barf.do('reach', { upper: true }); g.sfx('click'); await g.prop('glovebox').tween({ open: 1 }, 0.4); g.prop('glovebox').set('empty', 1); barf.hold('can'); g.fx('glitter', { at: barf.chest, color: 0xffc040, scale: 0.5 }); } });
  g.take(barf, { walk: true, at: g.free('aisle') });
  g.merch('m', g.free('rear'), 'Spaceballs: the Schwartz air freshener');
  await g.use('tank', 'Open the reserve tank', { text: 'Pour the liquid Schwartz into the reserve tank', r: 1.5 });
  const tank = g.prop('tank'); tank.tween({ open: 1 }, 0.4);
  barf.place([tank.x, 0, tank.z + 0.65], Math.PI); barf.pose('kneel'); g.perform(barf, { with: [[tank.x, 0.5, tank.z]], angle: 0.55, span: 1.8, below: 0.8, lift: 0.4, fov: 44 });
  const glow = g.emitter('glitter', tank, { color: 0xffc040 });
  await g.play('mash', { text: 'Fill her up', label: 'Pour', goalLabel: 'Reserve tank', need: 12, sfx: 'pour', decay: 0.03, onK: (g, s, k) => { tank.set('glow', k); glow.k = k; } });
  await g.cut(async () => {
    barf.face(starr, true);
    await g.talk('fuel', { ...o, after: 4, pour: async () => { g.sfx('pour'); g.fx('glitter', { at: tank, color: 0xffc040 }); await g.wait(0.8); }, each: L => { if (L.id === 'fuel.7') { barf.hold(null); tank.set('open', 0); glow.stop(); tank.set('glow', 0); barf.place('copilot'); barf.pose('sit'); } } });
  });
  await g.stage('space');
  await g.play('fly', { text: 'Lay some rubber on the cosmos', preset: 'uturn', len: 1600, soft: true, st: { hyper: 1 } });
});

const apes = scene('apes', 'So much for the neighborhood', 100, [5226, 5285], 'beach', async g => {
  g.music('none');
  const H = g.mark('head'), gy = g.world.ground(H.x, H.z);
  const head = g.prop('head', { model: 'maidHead', at: [H.x, gy + 500, H.z + 100], yaw: H.yaw, roll: 0.3, st: { noArm: 1 } });
  const riders = [['ape', 'ape', 0], ['ape2', 'ape:b', 2.4]].map(([id, cast, dx]) => {
    const p = g.at('ride', dx, -dx), horse = g.prop('horse_' + id, { model: 'horse', at: p });
    const a = g.spawn(id, cast, p, { pose: 'ride', solid: false }), s = horse.def.marks.saddle; a.ride(horse, s[0], s[1] - 0.45, s[2]);
    return { a, horse, dx };
  });
  const [A, B] = riders, lead = A.horse;
  await g.cut(async () => {
    g.cam.shot({ pos: vadd(g.pos('stop'), v3(10, 4, -20)), at: head, fov: 55 }); g.sfx('slideDown');
    const smoke = g.emitter('smoke', head, { off: [0, 40, 0], scale: 20 });
    await head.move({ to: [H.x, gy - 0.3, H.z], roll: 0 }, 2.5, 'in'); smoke.stop(); head.set('noArm', 0);
    g.cam.shot('est'); g.sfx('crash'); g.sfx('bigExplode'); g.shake(1); g.fx('sand', { at: [H.x, gy, H.z], scale: 40 }); g.fx('dust', { at: [H.x, gy, H.z], scale: 40 }); head.set('rope', 1);
    await g.wait(1.5);
  });
  // Gallop up the beach.
  g.possess(A.a, { control: 'none' });
  g.cam.drive(c => { c.at = v3(lead.x - 1.2, lead.y + 2.4, lead.z + 3); c.pos = v3(lead.x + 4.5, lead.y + 2.0, lead.z - 6.5); c.pos.y = Math.max(c.pos.y, g.world.ground(c.pos.x, c.pos.z) + 1); c.fov = 52; }, 0, { subject: A.a });
  const z0 = lead.z, z1 = g.mark('stop').z;
  for (const r of riders) r.horse.set('gallop', 1);
  await g.play('mash', { text: 'Ride out to investigate the wreck', label: 'Gallop', goalLabel: 'Beach', need: 16, decay: 0, sfx: 'gallop', par: 6,
    onK: (g, s, k, dt) => { s.d = (s.d || 0) + (k - (s.d || 0)) * Math.min(1, dt * 3); for (const r of riders) { r.horse.z = z0 + (z1 - z0) * s.d - r.dx; r.horse.y = g.world.ground(r.horse.x, r.horse.z); } } });
  for (const r of riders) { r.horse.set('gallop', 0); r.horse.z = z1 - r.dx * 0.4; r.horse.y = g.world.ground(r.horse.x, r.horse.z); r.horse.face(head); r.a.syncRide(); }
  g.sfx('neigh');
  // The survivors climb down the rope from her nostril.
  const nose = head.mark('nose');
  // turned out from the rope so their faces show through the binoculars
  const on = k => { const q = head.rel(-1.2, (nose.y - head.y) * k, 37.7 - k * 0.8); return [q.x, q.y, q.z, head.yaw + 0.75]; };
  const skroob = g.spawn('skroob', 'skroob:cap', on(0.62), { pose: 'climb', fixed: true, solid: false });
  const helmet = g.spawn('helmet', 'helmet', on(0.47), { pose: 'climb', fixed: true, solid: false, st: { visor: 1 } });
  g.spawn('sandurz', 'sandurz', g.by(head, -4, 42), { face: lead });
  const scope = (a) => { const m = a ? a : vmix(skroob, helmet, 0.5), y = m.y - head.y + 1.1; g.cam.shot({ pos: head.rel(-5.5, y + 0.3, 50), at: head.rel(-1.2, y, 37.3), fov: a ? 11 : 20, subject: a || skroob }); };
  await g.chat('apes', { turn: false, crashdown: () => {}, cover: a => { if (a === skroob || a === helmet) { scope(a); return true; } return false; },
    look: async () => { B.a.hold('binoculars'); g.cam.frame(B.a, 'close'); await g.wait(0.8); scope(); await g.wait(0.8); },
    each: L => { if (L.id === 'apes.4') B.a.hold(null); } });
});

export default { id: 'fortune', cast: ['vespa', 'roland', 'usher', 'dot', 'starr', 'barf', 'yogurt:spirit', 'ape', 'ape:b', 'skroob:cap', 'helmet', 'sandurz'], models: ['eagle5', 'maidHead', 'horse'], scenes: [again, cookie, fuel, apes] };
