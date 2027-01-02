// 6. Save the Car.
import { scene, cab, cabin, planet, flight } from '../../core/blocking.js';

const mayday = scene('mayday', 'A royal mayday', 19, [1104, 1140], 'space', async g => {
  g.music('cruise');
  const s = g.ship('eagle', 'eagle5'); g.drift(s, 10);
  await g.cut(async () => {
    g.shipShot(s, { a: 0.4, a2: 0.9, d: 1.2, d2: 0.9, h: 0.1, dur: 5, wait: 0 }); g.sfx('static');
    await g.wait(0.8); await g.talk('mayday', { nocam: true });
  });
  await g.stage('rv');
  const { starr, barf } = cab(g);
  g.possess(starr, { control: 'none' });
  await g.act('Answer the king', () => { starr.do('press'); g.sfx('tvOn'); });
  g.feed('main', 'royal', { roland: 'host' }).close('roland', 1.9);
  await g.cut(async () => {
    await g.talk('plea', { cover: cabin(g), each: L => { if (L.id === 'plea.5') { barf.tween({ ears: 1, wag: 1 }); g.sfx('boing', { vol: 0.4 }); } } });
    g.cam.shot('cab');
    await g.pick('price', { prompt: 'Name your price', limit: 12 });
  });
});

const haggle = scene('haggle', 'The signal is breaking up', 19, [1140, 1189], 'rv', async g => {
  g.music('tension');
  const { starr, barf } = cab(g), cover = cabin(g);
  const f = g.feed('main', 'royal', { roland: 'host' }).close('roland', 1.9);
  await g.chat('haggle', { upto: 1, cover });
  g.possess(barf, { control: 'none' }); g.cam.shot('feed');
  await g.play('scrub', { text: 'Fake some interference until the king caves', hint: 'Jiggle the signal to each mark and stop.', label: 'Static', style: 'signal', stops: [0.7, 0.25, 0.85], button: 'Crackle',
    onScrub: (g, s, v, d) => { g.grade.vhs = Math.abs(d) * 0.8; f.actors.roland.effect('dissolve', Math.abs(d) * 0.4); },
    onStop: () => { g.sfx('static'); f.actors.roland.do('gasp'); } });
  g.grade.vhs = 0; f.actors.roland.effect('dissolve', 0);
  await g.cut(async () => {
    await g.talk('haggle', { after: 1, cover });
    g.music('heroic');
    await g.talk('car', { cover,
      off: async () => { f.end(); g.sfx('tvOff'); await g.wait(0.4); },
      howl: async () => { g.cam.shot('cab'); starr.do('highfive'); barf.do('highfive'); g.sfx('slap'); await g.wait(0.6); starr.do('howl'); barf.do('howl'); barf.set('wag', 1); g.sfx('howl'); await g.wait(2); },
    });
  });
  await g.stage('space');
  planet(g, 'druidia', [2000, -800, 6000]);
  const e = g.ship('eagle', 'eagle5');
  await flight(g, { merch: 'Spaceballs: the dashboard bobblehead', text: 'Race to the rescue past Jupiter Two', ship: e, path: [[0, 0, 0], [80, 20, 500], [-60, -20, 1000], [0, 40, 1600]], speed: 80, rings: 10, hazards: 10, fire: false, soft: true, quarry: 'mercedes', chaseLabel: 'The princess', endOnCatch: false });
});

export default { id: 'deal', cast: ['starr', 'barf', 'roland'], models: ['eagle5', 'druidia', 'mercedes'], scenes: [mayday, haggle] };
