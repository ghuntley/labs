import lines from './lines/tagalong.js';
import { G, P, approach, beat, chapter, chat, choose, converse, cut, dip, during, film, gag, here, hop, hush, lie, meet, open, rel, reveal, roar, roarAt, scene, swing, talk, walkTalk } from './kit/index.js';

const TRAIL = [
  { label: 'Kick the branch aside', model: 'c_driftwood', anim: 'kick', sound: 'thud', fx: 'leaves', gone: 'fly' },
  { label: 'Boot the pinecones', model: 'c_pinecones', scale: 2.5, anim: 'kick', sound: 'thud', fx: 'leaves', gone: 'fly' },
  { label: 'Squash the toadstools', model: 'k_mushrooms', anim: 'stomp_once', sound: 'mud_squelch', fx: 'puff' },
  { label: 'Swat the gnats', model: 'k_bugs', up: 1.6, anim: 'swat', sound: 'slap', fx: 'puff' },
];

export default chapter('tagalong', lines, 'shrek donkey', [
  scene('thanks', 'An Admirer', [477, 528], 'swamp-woods', async g => {
    const s = g.hero('shrek', 't2'), d = g.add('donkey', rel(g, s, 1.5, -2));
    open(g, 'travel');
    await converse(g, d, 'thanks:1-2');
    await walkTalk(g, ['t3', 't4', 't5'], ['thanks:3-', 'free'], { with: [d], text: 'Walk home', todo: TRAIL });
    await approach(g, s, d, 3);
    await roarAt(g, d, 'Roar at the donkey', { text: 'Scare him off', r: 6 });
  }),

  scene('shake', 'Impossible to Shake', [528, 579], 'swamp-woods', async g => {
    const s = g.hero('shrek', 't5'), d = meet(g, s, g.add('donkey', 't5'), 2.8);
    g.music('mischief');
    await film(g, async () => { g.cam.frame(s, 'two', { with: d }); await roar(g, s); d.play('shake_ears'); await talk(g, 'roar.1'); });
    await walkTalk(g, ['t6'], ['roar.2', 'ramble'], { with: [d], text: 'Keep walking', todo: TRAIL.slice(2) });
    g.secret('shortcut', 'secret2', 'Donkey\'s secret shortcut map');
    g.hint('Try to outrun him! Hold {run}', 5);
    d.run(rel(g, 't6', -12, -6));
    await g.games.course({ path: ['t6', 't7'], speed: 9, width: 2.5, every: 5, lows: true, obstacle: 'c_driftwood', pickup: 'k_orb', text: 'Lose the donkey! Steer with {move}, {jump} to hop' });
    await dip(g, () => { d.place(rel(g, 't7', 0, 3.5, 'back')); }, 0.2);
    g.sound('sting_comic'); await converse(g, d, 'shake');
    await chat(g, 'why.1', { turn: true });
    d.pose('sing'); g.emit('magic_motes', { actor: d, up: 1.5 });
    await during(g, 'why.2', () => here(g, () => hush(g, { dur: 6, world: true, body: false, text: 'Hold {use} to cover your ears', label: 'Singing', airLabel: 'Patience', button: 'Cover ears', spikeSound: 'bray', burstSound: 'sting_comic',
      onUpdate: st => { s.emote(st.on ? 'annoyed' : 'pain'); if (st.on && !s.act) s.play('cover_ears'); }, onSpike: () => g.fx('notes', { pos: d.eye }) }), { with: d }));
    g.clearEmitters(); d.pose(null); s.emote('neutral');
    await chat(g, 'why:3-');
  }),

  scene('ogre', 'What Am I?', [579, 620], 'swamp-woods', async g => {
    const s = g.hero('shrek', 't7'), d = meet(g, s, g.add('donkey', 't7'), 2.6);
    g.music('swamp', { energy: 0.3 });
    await chat(g, 'ogre:1-2');
    await choose(g, 'How do you make your point?', [
      { text: 'Throw your arms wide', me: 'annoyed hands_out', them: 'confused shake_ears', sound: 'whoosh' },
      { text: 'Bare your teeth', me: 'angry flex', them: 'grin nod', sound: 'growl' },
    ], { with: d });
    await chat(g, 'ogre:3-', { on: { 'ogre.5': () => g.music('tender', { energy: 0.3 }) } });
    gag(g, rel(g, 't8', 4, 0), 'Sniff the mushrooms', () => { g.fx('stink', { pos: s.eye }); s.play('sniff'); }, { toast: 'Perfectly rotten.', sound: 'sniff' });
    await walkTalk(g, ['t8', 't9'], 'name', { with: [d], text: 'Head home with your new shadow', pauses: false });
    await g.fadeOut(0.5);
  }),

  scene('home', 'Home Sweet Swamp', [620, 680], 'swamp-home', async g => {
    const s = g.hero('shrek', 'far'), d = g.add('donkey', rel(g, s, 1.8, 0.5));
    g.music('swamp');
    await film(g, async () => { await reveal(g, P(g, 'rise', 3, 4, 6), P(g, 'rise', 1, 5, 0), [0, 5, -12], 2.5); await talk(g, 'home:1-2', { turn: true }); });
    g.secret('sign', [-8, 34], 'A "Keep Out" sign, slightly chewed');
    await walkTalk(g, ['rise', 'gate', [0, 16]], 'home:3-', { with: [d], text: 'Walk down to the house', stops: [
      { at: [3, 38], label: 'Pat your handsome boulder', anim: 'use', sound: 'knock', fx: 'dust', toast: 'It is a very handsome rock.' },
      { at: [-2, 27], label: 'Straighten the sign', anim: 'shove', sound: 'wood_crack', fx: 'dust' },
    ] });
    await walkTalk(g, [[-6, 10], G(g, 'door', 0, 1.5)], 'stay:1-2', { with: [d], text: 'Head for your front door', stops: [
      { at: [-7, 12], label: 'Kick over a toadstool', model: 'k_mushrooms', anim: 'kick', sound: 'mud_squelch', fx: 'puff' },
    ] });
    await approach(g, s, d, 2.8);
    await chat(g, 'stay:3-6', { turn: true, on: { 'stay.5': () => d.play('hop') } });
    d.pose('beg');
    await during(g, 'stay.7', () => here(g, () => g.games.tug({ text: 'Resist the puppy eyes! Tap {use}', label: 'Resolve', button: 'Resist', pull: 0.2, sound: 'squeak', onUpdate: st => { s.emote('annoyed'); d.emote('worried'); } }), { cam: () => g.cam.frame(d, 'close') }));
    d.pose(null); s.emote('neutral'); d.emote('grin'); await chat(g, 'stay.8');
  }),

  scene('inside', 'One Night Only', [680, 726], 'swamp-hut', async g => {
    const s = g.hero('shrek', 'start', { kit: 'stroll', cam: { dist: 3.6 } }), d = g.add('donkey', 'chairTop', { mode: 'fixed' });
    g.music('whimsy');
    const stop = g.every(() => { d.pos[1] = 0.6 + Math.abs(Math.sin(g.time * 6)) * 0.5; });
    await during(g, 'inside.1', async () => {
      await g.use('chairBy', 'Throw him out', { text: 'Get Donkey off your chair', r: 3 });
      await here(g, () => g.games.tug({ text: 'Haul him off your chair! Tap {use}', label: 'Out!', button: 'Haul', sound: 'boing' }), { with: d, pose: 'pull' });
    });
    stop();
    await film(g, async () => { await talk(g, 'inside.2'); await hop(g, d, 'chairBy'); d.run('doorOut'); await beat(g, 1); });
    await cut(g, 'swamp-home', { light: 'swamp_dusk' });
    const s2 = g.add('shrek', 'doorIn'), d2 = g.hero('donkey', G(g, 'door', 0, 1.5, Math.PI));
    g.prop('door').set({ state: 1 }); g.music('lullaby');
    await chat(g, 'outside.1', { after: async () => { await swing(g, 'door', 0, 0.3, 'door_slam'); s2.remove(); } });
    await walkTalk(g, [[6, 2], [4, 10]], 'outside.2', { text: 'Find a spot to sleep outside', stops: [{ at: [7, 4], label: 'Sniff this patch', model: 'k_flowers', anim: 'sniff', sound: 'sniff', fx: 'petals', gone: 'keep', toast: 'Too lumpy.' }] });
    await g.use(G(g, 'door', 3, 3), 'Settle down by the door', { text: 'Curl up by the door' });
    await film(g, async () => { lie(d2, null, 0, 'lie'); g.light('swamp_night', {}, 4); g.cam.frame(d2, 'full', { push: -0.3, dur: 6 }); await g.say('outside.3'); await g.fadeOut(1); });
  }),
], { sets: ['swamp-home'] });
