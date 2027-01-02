import lines from './lines/onions.js';
import { G, P, act, beat, camGroup, chapter, chat, choose, cut, face, film, gag, go, heard, here, lie, mash, meet, open, pal, pluck, quip, regroup, rel, reveal, scene, talk, throwAt, walkTalk } from './kit/index.js';

export default chapter('onions', lines, 'shrek donkey', [
  scene('road', 'The Long Road', [1605, 1640], 'swamp-fields', async g => {
    const s = g.hero('shrek', 't0'), d = g.add('donkey', rel(g, s, 1.8, 0));
    open(g, 'travel');
    await film(g, () => reveal(g, P(g, 't0', 14, 10, 6), P(g, 't0', 6, 4, 8), P(g, 't1', 0, 1, 0), 3));
    g.secret('seed', 'secret1', 'A giant sunflower seed');
    await walkTalk(g, ['t1', 't2'], ['recap', 'why'], { with: [d], text: 'Travel the road to the dragon\'s keep' });
  }),

  scene('layers', 'Layers', [1640, 1672], 'swamp-fields', async g => {
    const s = g.hero('shrek', 't2'), d = pal(g, 'donkey');
    g.music('travel');
    await g.games.collect({ items: [[-11, 28], [-13, 31], [-12, 33]], model: 'sw_onion', need: 1, use: 'Pull up an onion', text: 'Find an example in the onion patch', label: 'Onion' });
    s.hold('onion'); d.follow(null); regroup(g, d); meet(g, s, d, 2.6);
    await chat(g, 'onion:1-2');
    for (const [a, b] of [['onion.3', 'onion.4'], ['onion.5', 'onion.6']]) {
      await choose(g, 'Is that why ogres are like onions?', [['No!', a, b], ['Absolutely not!', a, b]]);
    }
    await here(g, async () => {
      await pluck(g, { n: 6, text: 'Peel the onion layer by layer with {use}', button: 'Peel', color: '#d8b070', center: '#f0e0b0', big: true, sound: 'cloth', onPluck: () => s.play('pluck', { dur: 0.4 }) });
    }, { cam: () => camGroup(g, [s, d], { yaw: s.yaw + 1.5 }) });
    await chat(g, 'onion.7');
  }),

  scene('trifle', 'Trifle', [1672, 1728], 'swamp-fields', async g => {
    const s = g.hero('shrek', 't3'), d = meet(g, s, g.add('donkey', 't3'), 2.6); s.hold('onion');
    g.music('travel');
    await chat(g, 'cake:1-4');
    await here(g, async () => { await throwAt(g, [P(g, s, 8, 1.5, -10), P(g, s, -6, 2, -12), P(g, s, 0, 3, -14)], { model: 'sw_stook', need: 1, text: 'Hurl the onion in frustration', projectile: 'sw_onion', button: 'Hurl', fx: 'leaves', hitSound: 'thud' }); });
    s.hold(null); await chat(g, 'cake.5');
    g.secret('cob', 'secret2', 'A golden ear of corn');
    gag(g, rel(g, 't5', 3, 0), 'Kick a corn stook', () => { s.play('kick'); g.fx('leaves', { pos: s.at(0, 1, 1.5), color: 0xd8b860, scale: 2 }); }, { sound: 'thud', toast: 'Straw everywhere. Very satisfying.' });
    g.light('golden', {}, 30);
    await walkTalk(g, ['t4', 't5', 't6'], 'after', { with: [d], text: 'Press on through the cornfield' });
    await g.fadeOut(0.5);
  }),

  scene('camp', 'Under the Moon', [1728, 1752], 'swamp-fields/sunset', async g => {
    const s = g.hero('shrek', 't7'), d = pal(g, 'donkey');
    g.music('tender', { energy: 0.3 });
    await film(g, async () => { s.walk('t8'); d.walk(rel(g, 't8', 1.5, -1)); await g.cam.shot({ from: P(g, 't7', 22, 2, -10), at: P(g, 't7', 0, 3, -10), fov: 40, dur: 3.5, to: { from: P(g, 't7', 22, 3, -16) } }); });
    await walkTalk(g, ['t9'], null, { with: [d], text: 'Climb to the standing stones', walk: false });
    await cut(g, 'swamp-fields/night');
    const s2 = lie(g.hero('shrek', 'lieA', { control: 'none' }), 'lieA', 0, 'stargaze'), d2 = lie(g.add('donkey', 'lieB'), 'lieB');
    g.music('lullaby');
    await chat(g, 'camp', { before: () => g.cam.shot({ from: [2, 20, -104], at: [2, 11, -111], fov: 45, dur: 1.5 }) });
    await g.use(null, 'Sleep until morning');
    await cut(g, 'swamp-fields/dawn');
    const s3 = g.hero('shrek', G(g, 'fire', -1.8, 1)), d3 = g.add('donkey', G(g, 'fire', 3, 2));
    face(s3, d3); s3.turn(g.pos('fire'), true);
    const fire = g.emit('campfire', { at: 'fire', scale: 0.6 });
    g.music('morning');
    await act(g, G(g, 'fire', -1.2, 0.8), 'Stamp out the fire', async () => {
      quip(g, 'fire.1');
      await mash(g, 'Stamp out the embers', { count: 8, during: v => { if (!s3.act) { s3.play('stomp_once', { dur: 0.5 }); g.fx('embers_burst', { at: 'fire' }); } } });
      await heard(g);
    }, { text: 'Put out the campfire', face: 'fire' });
    await film(g, async () => {
      await talk(g, 'fire.2'); await go(g, d3, G(g, 'fire', 0.8, 0)); d3.turn(G(g, 'fire', 3, 0), true);
      g.cam.frame(s3, 'close'); g.sound('sizzle'); fire.stop(); g.fx('snuff', { at: 'fire', scale: 2 }); await beat(g, 1);
      await g.say('fire.3');
    });
  }),
]);
