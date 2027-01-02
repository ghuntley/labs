// 11. Instant Cassette.
import { scene, bridge } from '../../core/blocking.js';

function crewUp(g, visor) {
  const B = bridge(g, { visor, crew: 6, helmet: g.free([3.0, 8.6]), sandurz: g.free([4.3, 8.2]) });
  B.corporal = g.spawn('corporal', 'officer:corporal', 'radarTech');
  B.corporal.face(B.helmet, true); B.helmet.face(B.corporal, true); B.sandurz.face(B.helmet, true);
  return B;
}

const search = scene('search', 'Instant cassettes', 35, [2095, 2125], 'bridge', async g => {
  g.music('villain');
  const { helmet, sandurz, corporal } = crewUp(g, 0);
  helmet.hold('mug');
  await g.cut(async () => {
    g.cam.shot('radar'); g.screen({ kind: 'readout', title: 'LONG RANGE SCAN', rows: ['Ships found: 0', 'Clues: 0', 'Ideas: 0'] }); await g.wait(1.5); g.screen(null);
    await g.talk('search', { sip: async () => { g.cam.frame(helmet, 'close'); helmet.do('drink'); await g.wait(0.6); g.sfx('slurp'); g.fx('splash', { at: helmet.eye, color: 0x4a2a10, scale: 0.4 }); await g.wait(0.8); } });
    helmet.hold(null); corporal.hurry('rental');
    await g.talk('idea');
  });
  g.take(sandurz);
  g.merch('m', g.free(g.at('entry', 4, 2)), 'Spaceballs: the commemorative videocassette');
  await g.reach('rental', 'Help the corporal find the tape', { r: 4 });
  const shelf = g.prop('rental'); g.sfx('servo'); await shelf.tween({ open: 1 }, 0.8);
  corporal.place(g.free(g.at('rental', 2.6, 0))); corporal.face(shelf);
  const titles = ['Gone with the Solar Wind', 'It Came from the Deli Counter', 'The Colonel’s Home Aerobics'];
  const spot = i => g.free(g.at('rental', (i - 1.5) * 1.3, 0.6));
  await g.play('search', { text: 'Find the right tape on the rental shelf', style: 'shelf', label: 'Check tape', r: 0.9, mark: true, act: 'reach', ping: false,
    items: [0, 1, 3].map((k, i) => ({ at: spot(k), decoy: true, hidden: true, onFind: () => { g.bark('shelf.' + (i + 1), { force: true }); g.screen({ kind: 'card', lines: [titles[i], 'Be kind, rewind'] }); } }))
      .concat([{ at: spot(2), hidden: true, label: 'Check tape' }]).sort((a, b) => (a.decoy ? 0 : 1) - (b.decoy ? 0 : 1)) });
  g.screen({ kind: 'card', lines: ['SPACEBALLS', 'The Instant Cassette'] });
  await g.chat('found'); g.screen(null);
});

const now = scene('now', 'When will then be now?', 35, [2125, 2233], 'bridge', async g => {
  g.music('mystery');
  const { helmet, sandurz, corporal } = crewUp(g, 1);
  // Watch it on Mister Video when the bridge has one.
  const tv = !!g.set.shots?.tv;
  if (tv) { g.prop('rental').set('open', 1); helmet.place('tv2'); sandurz.place('tv3'); corporal.place('tv'); corporal.face(helmet, true); helmet.face(corporal, true); sandurz.face(helmet, true); }
  const S = { kind: 'tape', v: 0.1, dir: 0, caption: 'THE OPENING CRAWL' };
  await g.cut(async () => { g.screen(S); g.sfx('vhs'); await g.talk('forward', { upto: 4 }); });
  g.possess(sandurz, { control: 'none' });
  if (tv) { helmet.place([-6.9, 0, -14.6]); sandurz.place([-6.1, 0, -13.7]); corporal.place([-7.4, 0, -18.4]); for (const a of [helmet, sandurz, corporal]) a.face([-8.3, -16.4], true); }
  g.cam.shot(tv ? { pos: [-3.4, 1.9, -16.6], at: [-8.2, 1.5, -15.8], fov: 52 } : 'radar');
  const caps = [[0.1, 'THE OPENING CRAWL'], [0.2, 'THE WEDDING'], [0.26, 'RADAR, JAMMED'], [0.3, 'LUDICROUS SPEED'], [0.38, 'NOW'], [0.6, 'SPOILERS'], [1, 'THE END']];
  await g.play('scrub', { text: 'Fast forward to the present', style: 'tape', vhs: true, label: 'Instant cassette', start: 0.1, stops: [{ at: 0.3, label: 'Ludicrous speed' }, { at: 0.38, label: 'Now' }], rate: 0.15, tol: 0.025, gap: 1.5,
    onScrub: (g, s, v, d) => { S.v = v; S.dir = d; S.caption = caps.find(c => v <= c[0] + 0.02)[1]; },
    onStop: (g, s, i) => { if (i === 0) { g.bark('forward.5', { force: true }); helmet.do('tantrum'); g.sfx('crash'); } } });
  g.grade.vhs = 0; S.dir = 0; S.caption = 'NOW';
  await g.cut(async () => {
    if (tv) { helmet.place([-5.3, 0, -14.3]); sandurz.place([-5.3, 0, -15.6]); corporal.place([-6.8, 0, -13.4]); g.pair(helmet, sandurz, true); corporal.face(helmet, true); }
    if (!g.said.has('forward.5')) await g.say('forward.5');
    await g.say('forward.6'); g.sfx('click');
    // The monitor shows the room itself.
    let f;
    if (tv) { f = g.feed('tv', 'comms', { h2: ['helmet', 'host', { st: { visor: 1 } }], s2: ['sandurz', 'side2'] }); f.wide(2.6, 45); g.screen(null); g.cam.shot({ pos: [-6.4, 1.75, -16.4], at: [-8.2, 1.75, -16.4], fov: 40 }); }
    else { f = g.feed('main', 'comms', { h2: ['helmet', 'host', { st: { visor: 1 } }], s2: ['sandurz', 'side2'] }); f.wide(2.6, 45); g.screen(null); g.cam.shot('feed'); }
    await g.wait(1.5);
    g.pair(helmet, sandurz, true);
    const glance = async (a, b) => { a.look('cam'); b.look('cam'); await g.wait(0.6); a.look(null); b.look(null); await g.wait(0.2); };
    await g.talk('now', { glance: async () => { g.cam.frame(helmet, 'two', { from: sandurz, push: 0, angle: 0.25, side: tv ? -1 : undefined }); g.post({ vhs: 0.5 }, 0); await glance(helmet, f.actors.h2); await glance(sandurz, f.actors.s2); await glance(helmet, f.actors.h2); g.post({ vhs: 0 }, 0); },
      cover: (a, L, pre) => { if (pre || g.durOf(L) > 1.6) return false; if (g.cam.s?.kind !== 'pair') { g.cam.frame(helmet, 'two', { from: sandurz, push: 0, angle: 0, side: tv ? -1 : undefined }); g.cam.s.kind = 'pair'; } return true; } });
    if (tv) f.end(); S.caption = 'MOON OF VEGA'; S.v = 0.4; g.screen(S);
    if (tv) { corporal.place([-6.1, 0, -12.8]); sandurz.place([-5.9, 0, -15.7]); helmet.face(corporal, true); corporal.face(helmet, true); sandurz.face(corporal, true); }
    await g.talk('located', { house: tv ? Math.PI / 2 : undefined, each: L => { if (L.id === 'located.4') g.screen(null); } });
    f.end();
  });
});

export default { id: 'cassette', cast: ['helmet', 'sandurz', 'officer:corporal', 'trooper:crew'], optional: ['shelf'], scenes: [search, now] };
