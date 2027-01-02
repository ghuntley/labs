import lines from './lines/onions.js';
import { G, P, act, approach, back, beat, chapter, chat, choose, cut, during, face, film, gag, go, heard, here, lie, mash, meet, open, pal, peel, quip, rel, reveal, scene, talk, throwAt, walkTalk } from './kit/index.js';

const FARM = [
  { label: 'Swat the bees', model: 'k_bugs', up: 1.6, data: { color: '#e0b020' }, anim: 'swat', sound: 'slap', fx: 'puff' },
  { label: 'Boot a pumpkin', model: 'k_plant', data: { kind: 'pumpkin', scale: 1.3 }, anim: 'kick', sound: 'thud', fx: 'leaves', gone: 'fly' },
  { label: 'Kick over a stook', model: 'k_plant', data: { kind: 'stook' }, anim: 'kick', sound: 'thud', fx: 'leaves', fxScale: 2, gone: 'fly' },
];

export default chapter('onions', lines, 'shrek donkey', [
  scene('road', 'The Long Road', [1605, 1640], 'swamp-fields', async g => {
    const s = g.hero('shrek', 't0'), d = g.add('donkey', rel(g, s, 1.8, 0));
    open(g, 'travel');
    await film(g, () => reveal(g, P(g, 't0', 14, 10, 6), P(g, 't0', 6, 4, 8), P(g, 't1', 0, 1, 0), 3));
    g.secret('seed', 'secret1', 'A giant sunflower seed');
    await walkTalk(g, ['t1', 't2', 't3'], ['recap', 'why'], { with: [d], text: 'Travel the road to the dragon\'s keep', todo: FARM.slice(0, 2), spread: 3 });
  }),

  scene('layers', 'Layers', [1640, 1672], 'swamp-fields', async g => {
    const s = g.hero('shrek', 't3'), d = pal(g, 'donkey');
    g.music('travel');
    await g.games.collect({ items: [[-11, 28], [-13, 31], [-12, 33]], model: 'sw_onion', need: 1, use: 'Pull up an onion', text: 'Find an example in the onion patch', label: 'Onion' });
    s.hold('onion'); await approach(g, s, d, 2.6);
    await chat(g, 'onion:1-2', { turn: true });
    await choose(g, 'Do ogres reek like onions?', [
      { text: '"Well... yes. No!"', line: 'onion.3', me: 'confused shrug', them: 'grin nod' },
      { text: 'Sniff yourself first', line: 'onion.3', me: 'sheepish sniff', them: 'laugh', sound: 'sniff' },
    ], { with: d });
    await chat(g, 'onion.4');
    await choose(g, 'Do ogres make people weep?', [
      { text: 'Snap back', line: 'onion.5', me: 'angry dismiss', them: 'surprise startle' },
      { text: 'Bury your face in your hand', line: 'onion.5', me: 'bored facepalm', them: 'confused shake_ears', sound: 'slap' },
    ], { with: d });
    await chat(g, 'onion.6');
    s.hold(null);
    await here(g, () => during(g, 'onion.7', () => peel(g, { n: 6, text: 'Show him the layers! Peel with {use}', label: 'Layers' })), { face: d, cam: false });
    back(g); s.hold('onion');
  }),

  scene('trifle', 'Trifle', [1672, 1728], 'swamp-fields', async g => {
    const s = g.hero('shrek', 't3'), d = meet(g, s, g.add('donkey', 't3'), 2.6); s.hold('onion');
    g.music('travel');
    g.secret('cob', 'secret2', 'A golden ear of corn');
    await walkTalk(g, ['t4', 't5'], 'cake:1-4', { with: [d], text: 'Press on through the stubble field', todo: FARM.slice(1) });
    await approach(g, s, d, 2.8);
    await chat(g, 'cake.5', { turn: true });
    await here(g, async () => {
      const to = G(g, s, 6, -12);
      await throwAt(g, [P(g, to, 0, 0.5, 0)], { model: 'crate', size: [1, 1, 1], need: 1, text: 'Hurl the onion at a crate in frustration', projectile: 'sw_onion', button: 'Hurl', fx: 'splinters', hitSound: 'wood_break', onShot: () => s.hold(null) });
    }, { cam: false });
    s.hold(null);
    gag(g, rel(g, 't6', 3, 0), 'Kick a corn stook', () => { s.play('kick'); g.fx('leaves', { pos: s.at(0, 1, 1.5), color: 0xd8b860, scale: 2 }); }, { sound: 'thud', toast: 'Straw everywhere. Very satisfying.' });
    g.light('golden', {}, 30);
    await walkTalk(g, ['t6', 't7'], 'after', { with: [d], text: 'Stomp off up the road' });
    await g.fadeOut(0.5);
  }),

  scene('camp', 'Under the Moon', [1728, 1752], 'swamp-fields/sunset', async g => {
    const s = g.hero('shrek', 't7'), d = pal(g, 'donkey');
    g.music('tender', { energy: 0.3 });
    await film(g, async () => { s.walk('t8'); d.walk(rel(g, 't8', 1.5, -1)); await g.cam.shot({ from: P(g, 't7', 22, 2, -10), at: P(g, 't7', 0, 3, -10), fov: 40, dur: 3.5, to: { from: P(g, 't7', 22, 3, -16) } }); });
    s.stop();
    await walkTalk(g, ['t9'], null, { with: [d], text: 'Climb to the standing stones', walk: false });
    await cut(g, 'swamp-fields/night');
    lie(g.hero('shrek', 'lieA', { control: 'none' }), 'lieA', 0, 'stargaze'); lie(g.add('donkey', 'lieB'), 'lieB');
    g.music('lullaby');
    await chat(g, 'camp');
    await g.use(null, 'Sleep until morning');
    await cut(g, 'swamp-fields/dawn');
    const s3 = g.hero('shrek', G(g, 'fire', -1.8, 1)), d3 = g.add('donkey', G(g, 'fire', 3, 2));
    face(s3, d3); s3.turn(g.pos('fire'), true);
    const fire = g.emit('campfire', { at: 'fire', scale: 0.6 });
    g.music('morning');
    await act(g, G(g, 'fire', -1.2, 0.8), 'Stamp out the fire', async () => {
      quip(g, 'fire.1');
      await mash(g, 'Stamp out the embers', { count: 8, during: v => { fire.set({ scale: 0.6 - v * 0.35 }); if (!s3.act) { s3.play('stomp_once', { dur: 0.5 }); g.fx('embers_burst', { at: 'fire' }); } } });
      await heard(g);
    }, { text: 'Put out the campfire', face: 'fire', on: P(g, 'fire', 0, 0.3, 0) });
    await film(g, async () => {
      await talk(g, 'fire.2'); await go(g, d3, G(g, 'fire', 0.8, 0)); d3.turn(G(g, 'fire', 3, 0), true);
      g.cam.frame(s3, 'close'); g.sound('sizzle'); fire.stop(); g.fx('snuff', { at: 'fire', scale: 2 }); await beat(g, 1);
      await g.say('fire.3');
    });
  }),
]);
