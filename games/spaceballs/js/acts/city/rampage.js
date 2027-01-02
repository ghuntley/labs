// 22. Not the Hair.
import { scene, beside } from '../../core/blocking.js';
import { party, tag, halt, camper, crossfire } from './common.js';

// Places by the door of the camper, forward of the wing: [out, along].
function flank(g, ship, P) {
  const at = { starr: [1.3, 2.3], barf: [0.7, 0.5], vespa: [2.0, 1.1], dot: [2.9, 2.2] };
  for (const [k, a] of Object.entries(P)) { a.place(beside(g, ship, ...at[k])); }
}
const lock = ship => ship.mark('door');

const locked = scene('locked', 'Keys on the dashboard', 59, [3773, 3796], 'yard', async g => {
  g.music('action');
  const ship = camper(g);
  g.prop('door').set('open', 1);
  const P = party(g, 'entry', { armed: true }), { starr, barf, vespa } = P, all = Object.values(P);
  g.take(starr, { speed: 4.5 }); tag(g, all);
  g.merch('m', [14, 0, -2], 'Spaceballs: the industrial hairspray');
  const fire = crossfire(g, [[-14, 12], [14, 12]], () => starr, 0.7);
  await g.reach(beside(g, ship, 2.5), 'Get everyone to Eagle 5', { r: 3 });
  halt(all); fire();
  await g.cut(async () => {
    flank(g, ship, P);
    const shooters = [[-14, 1.5, 12], [14, 1.5, 12]];
    vespa.face(barf, true); starr.face(barf, true); P.dot.face(barf, true);
    await g.talk('locked', { upto: 8, host: barf, house: -1.2,
      zapdoor: async () => { g.insert(lock(ship), { yaw: ship.yaw - Math.PI / 2, d: 2.5 }); await g.bolt(shooters[0], lock(ship), { color: 0xff3020, hit: 'scorch' }); g.fx('sparks', { at: lock(ship), scale: 1.5 }); g.sfx('sizzle'); await g.wait(0.6); barf.face(lock(ship), true); barf.pose('pull'); await g.wait(0.5); barf.pose('idle'); },
      each: L => { if (L.id === 'locked.2') { barf.face(vespa, true); barf.do('shrug'); } },
      duck: async () => { g.group(all, { yaw: -0.5, span: 2.6, up: 0.4 }); for (const a of all) a.pose('crouch'); for (let i = 0; i < 5; i++) await g.bolt(shooters[i % 2], ship.rel(1.4, g.rand.range(0.5, 1.5), g.rand.range(-3, 3)), { color: 0xff3020, wait: 0.12 }); for (const a of all) a.pose('idle'); } });
  });
  barf.place(beside(g, ship, 0.9, -0.6)); barf.face(vespa, true); P.dot.place(beside(g, ship, 1.2, 3.6)); P.dot.face(vespa, true); vespa.place(beside(g, ship, 2.6, 1.6)); g.pair(starr, vespa, true);
  g.cam.frame(starr, 'two', { from: vespa, side: g.sideFor(starr, vespa) });
  await g.act('Toss Vespa your blaster');
  await g.cut(async () => { await g.toss('rifle', starr, vespa); await g.talk('locked', { from: 9, house: -0.8 }); });
});

const hair = scene('hair', 'Nobody touches the hair', 59, [3796, 3833], 'yard', async g => {
  g.music('tension');
  const ship = camper(g);
  g.prop('door').set('open', 1);
  const P = party(g, 'mid'), { starr, barf, vespa } = P; flank(g, ship, P);
  starr.place(beside(g, ship, 0.7, 0.2)); barf.place(beside(g, ship, 1.0, 2.6)); vespa.place(beside(g, ship, 3.6, 1.2)); P.dot.place(beside(g, ship, 2.6, 2.4)); P.dot.face(vespa, true);
  vespa.hold('rifle'); starr.face(ship, true); starr.pose('work');
  const sniper = g.spawn('sniper', 'trooper:black', 'foe2', { held: 'rifle', pose: 'aim' });
  await g.chat('hair', { upto: 3, turn: false, toward: [-0.8, 1.6, 12],
    singe: async () => {
      g.cam.frame(vespa, 'close', { angle: 0.5, push: 0, size: 1.25 }); g.slowmo(0.4, 0.8);
      const h = vespa.rel(0.15, vespa.h * 0.98, 0);
      await g.bolt(sniper, h, { color: 0xff3020, hit: 'scorch' }); g.fx('smoke', { at: h, scale: 0.5 }); g.sfx('sizzle'); vespa.set('singed', 1); g.music('none');
      await g.wait(0.8);
    } });
  g.possess(vespa, { control: 'none' });
  g.cam.frame(vespa, 'close', { angle: 0.2, push: 0 });
  await g.act('Cock the blaster', async () => { g.sfx('lock'); g.sfx('lever'); await g.cam.zoomTo(g.cam.fov * 0.72, 0.2); }, { kind: 'tap', quiet: false });
  await g.chat('hair', { after: 3, turn: false, toward: [-0.8, 1.6, 12] });
  g.music('action'); sniper.remove();
  g.take(vespa, { at: [0, 0, -0.5, 0] }); g.cam.follow({ ...g.heroCam, yaw: 0 });
  for (const a of [starr, barf, P.dot]) a.pose(a === starr ? 'work' : 'crouch');
  const W = (...n) => n.map(i => (i > 8 ? [i % 2 ? 7 : -7, 4 + (i % 3) * 2] : 'foe' + i));
  await g.play('shoot', { text: 'Avenge the hairdo', preset: 'rampage', weapon: 'rifle', dual: false, cast: 'trooper:black', waves: [W(1, 2, 3, 4), W(5, 6, 7, 8, 9, 10), W(1, 3, 5, 7, 11, 12)], barks: { kill: 'rampage' }, keepBodies: true, soft: true, cam: { dist: 4.8, pitch: 0.36, yaw: 0 } });
  await g.cut(async () => {
    g.music('triumph');
    flank(g, ship, P); for (const a of Object.values(P)) a.pose('idle');
    // step out from under the wing to talk
    for (const [a, out, along] of [[starr, 4.0, 1.3], [barf, 3.8, -0.1], [P.dot, 4.4, -1.4]]) a.place(beside(g, ship, out, along));
    vespa.place(beside(g, ship, 5.8, 0.3)); vespa.face(ship, true); vespa.hold('rifle');
    for (const a of [starr, barf, P.dot]) a.face(vespa, true);
    g.cam.shot({ pos: [6, 5, -4], at: [0, 0, 7], fov: 55 }); await g.wait(1.5);
    await g.talk('after', { host: vespa, house: 1.4, blow: async () => { g.cam.frame(vespa, 'close'); vespa.do('drink', { speed: 1.5 }); g.fx('smoke', { at: vespa.rel(0.1, 1.5, 0.35), scale: 0.3 }); g.sfx('blow', { vol: 0.3 }); await g.wait(1); } });
    vespa.hold(null); g.sfx('unlock'); await ship.tween({ door: 1 }, 0.4);
    g.cam.shot({ pos: [16, 4, 8], at: ship, fov: 50 });
    for (const a of Object.values(P)) a.hide();
    ship.set({ door: 0, thrust: 1, gear: 0 }); g.sfx('ignite'); g.fx('dust', { at: 'park', scale: 4 });
    await ship.move({ y: ship.y + 8 }, 1.5); await ship.move({ to: ship.rel(0, 60, 200), pitch: 0.3 }, 2.2, 'in');
  });
});

export default { id: 'rampage', cast: ['starr:guard', 'barf:guard', 'vespa', 'dot', 'trooper:black'], models: ['eagle5'], scenes: [locked, hair] };
