// 30. The Short Short Version.
import { scene, wedding, pulpit, setFx } from '../../core/blocking.js';

const AGAIN = { stage: { variant: 'again' } };
function altar(g) {
  const W = wedding(g);
  W.vespa = g.spawn('vespa', 'vespa', 'bride', { held: 'bouquet' }); W.dot = g.spawn('dot', 'dot', 'maid'); W.roland = g.spawn('roland', 'roland', 'father');
  W.roland.face(W.vespa, true);
  return W;
}

const ceremony = scene('ceremony', 'Once more assembled', 102, [5285, 5350], 'chapel', async g => {
  g.music('wedding');
  const A = altar(g), first = A.vespa, cover = pulpit(g);
  await g.cut(async () => { await g.push('altar', 2); await g.talk('ceremony', { upto: 8, turn: false, cover }); });
  g.possess(first, { control: 'none' }); g.cam.frame(first, 'close');
  await g.act('Blurt it out');
  await g.chat('ceremony', { after: 8, turn: false, cover, each: L => { if (L.who === 'pair') { A.vespa.face(-0.3, true); A.valium.face(0.3, true); g.cam.frame(A.vespa, 'two', { from: A.valium, yaw: 0.45, size: 1.15 }); } }, cams: { 15: 'hold' } });
  await g.chat('flyover', { upto: 1, turn: false, cover });
  // Race the last stretch to the chapel.
  await g.stage('grounds', { variant: 'again' });
  await g.play('fly', { text: 'Race back to the chapel before she says yes', theme: 'sky', path: [[300, 160, -1300], [150, 120, -900], [-100, 90, -500], [0, 60, -150], [0, 55, 150]], speed: 80, rings: 10, hazards: 6, soft: true, st: { hyper: 1 } });
  await g.stage('chapel', { variant: 'again', cut: true });
  const { guests, minister, vespa, roland, valium } = altar(g), again = pulpit(g);
  await g.cut(async () => {
    await g.talk('flyover', { after: 1, turn: false, cover: again, roar: async () => {
      g.cam.shot('est'); g.sfx('flyby'); g.rumble(1.8, 0.6, 'engine'); g.fx('dust', { at: g.by('aisle', 0, 0, 0, 8), scale: 3 });
      g.react(guests, 'gasp', { look: g.by('aisle', 0, 0, 0, 12) }); for (const a of [minister, vespa, roland, valium]) a.look(g.by('aisle', 0, 0, 0, 12));
      await g.wait(1.2); for (const a of [minister, roland, valium, ...guests]) a.look(null);
    } });
    vespa.look(null);
    await g.talk('short', { cover: again });
  });
}, AGAIN);

const entrance = scene('entrance', 'She declines!', 102, [5350, 5400], 'chapel', async g => {
  g.music('none');
  const { guests, minister, vespa, roland, valium, dot } = altar(g);
  const starr = g.spawn('starr', 'starr:prince', 'door', { visible: false }), barf = g.spawn('barf', 'barf:tux', g.at('door', 1.1, -0.6), { visible: false });
  g.possess(starr, { control: 'none' }); g.cam.shot('back');
  await g.act('Object!');
  await g.chat('entrance', { upto: 2, doors: async () => { g.cam.shot('back'); g.sfx('doorSlam'); await g.door('door', 1, 0.3); starr.show(); barf.show(); g.music('heroic'); g.sfx('gasp'); g.react(guests, 'gasp', { look: starr }); for (const a of [vespa, roland, valium, dot]) a.face(starr); await g.wait(0.4); } });
  g.take(starr); barf.follow(starr, 2, 1);
  g.merch('m', g.free('side'), 'Spaceballs: the wedding cake topper');
  g.leadWalk(starr, { to: 'halfway', angle: 0.22, side: -1, dist: 4.2, up: 1.6, look: 1.3, shift: -0.2, with: barf });
  await g.play('balance', { keepCam: true, text: 'Stride down the aisle like royalty', hint: 'You have been a prince for ten minutes. Keep your composure.', style: 'march', pose: 'swagger', crew: [barf], path: ['aisle', 'halfway'], speed: 2.2, tip: 0.8, label: 'Composure', goalLabel: 'Aisle', sfx: 'gasp', fx: 'sweat', loops: false });
  await g.cut(async () => {
    barf.follow(null);
    await g.talk('entrance', { after: 2, stride: async () => { g.cam.frame(starr, 'medium', { track: true }); await starr.go([0.2, 0, 9.6], { speed: 2.5 }); barf.place([-1.0, 0, 8.6]); barf.face(minister, true); starr.face(vespa, true); },
      each: L => { if (L.id === 'entrance.6') { starr.hold('medallion'); starr.do('give'); } },
      shove: async () => { starr.hold(null); g.cam.shot('altar'); vespa.face(valium, true); await g.wait(0.3); await g.smack(vespa, valium, 'shove', { down: true, sfx: 'boing', push: 2 }); g.sfx('laugh'); } });
    g.cam.shot('altar'); barf.hurry(g.at('groom', 0.8, -1.5)); await starr.hurry('groom'); g.pair(starr, vespa, true);
    await g.talk('best', { cover: pulpit(g), each: L => { if (L.id === 'best.2') { barf.place([-2.0, 0.6, 12.7]); barf.face(minister, true); } if (L.id === 'best.10') minister.do('point'); } });
    await barf.go('best');
  });
}, AGAIN);

const vows = scene('vows', 'The extremely abridged edition', 102, [5400, 5455], 'chapel', async g => {
  g.music('romance');
  const { guests, vespa, roland, valium, dot } = altar(g);
  valium.place(g.free(g.at('father', 1.5, -1))); valium.face('bride', true);
  const starr = g.spawn('starr', 'starr:prince', 'groom'), barf = g.spawn('barf', 'barf:tux', 'best');
  g.pair(starr, vespa, true);
  g.possess(starr, { control: 'none' });
  const cover = pulpit(g);
  await g.chat('vows', { upto: 1, turn: false, cover });
  await g.act('Willing!');
  await g.chat('vows', { after: 1, upto: 3, turn: false, cover });
  g.possess(vespa, { control: 'none' });
  await g.act('Willing!');
  await g.cut(async () => {
    await g.talk('vows', { after: 3, turn: false, cover: (a, L, pre) => (L.id < 'vows.6' ? cover(a, L, pre) : false),
      kiss: async () => { g.pair(starr, vespa, true); g.cam.frame(vespa, 'two', { from: starr, yaw: 0.5, size: 1.1 }); await starr.go(vespa, { near: 0.45, face: vespa }); starr.pose('kiss'); vespa.pose('kiss'); g.fx('hearts', { at: vespa.head }); g.sfx('kiss'); g.sfx('aww'); await g.wait(2); },
      applause: async () => { g.cam.shot('back'); g.music('triumph'); g.sfx('applause'); g.sfx('cheer'); setFx(g, 'petals', 1); g.emitter('confettiFall', g.by('bride', 0, 0, 0, 6), { scale: 2 }); g.react(guests, 'cheerOnce', { pose: 'clap' }); roland.pose('clap'); barf.pose('cry'); g.fx('tears', { at: barf.eye }); await g.wait(2); } });
    await g.stage('space');
    g.prop('world', { model: 'druidia', at: [0, -1500, -2500] });
    const ship = g.ship('eagle', 'eagle5', [0, 0, 0], { st: { married: 1 } });
    g.emitter('glitter', ship, { off: [0, 0, -5], scale: 4, color: 0xffc040 }); g.emitter('trail', ship, { off: [0, 0, -5], scale: 3, color: 0xffc040 });
    g.drift(ship, 25);
    g.shipShot(ship, { a: 2.6, a2: 3.0, d: 1.8, d2: 3, h: 0.3, dur: 8, wait: 0 });
    await g.talk('end', { nocam: true });
    const sign = g.prop('farewell', { model: 'farewell', at: [0, 10, ship.z + 160], yaw: Math.PI });
    g.cam.shot({ pos: [0, 6, ship.z - 30], at: sign, fov: 50 });
    await sign.tween({ k: 1 }, 2.5); g.sfx('shimmer'); await g.wait(3);
  });
}, AGAIN);

export default { id: 'finale', cast: ['starr:prince', 'barf:tux', 'vespa', 'dot', 'roland', 'valium', 'minister', 'organist', 'guest', 'guestf', 'guest:b', 'guestf:b'], models: ['eagle5', 'druidia', 'farewell'], scenes: [ceremony, entrance, vows] };
