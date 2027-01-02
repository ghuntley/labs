import lines from './lines/tagalong.js';
import { lens, lensAt } from './common.js';
import { G, P, approach, beat, chapter, chat, choose, converse, cut, dip, during, film, frameOn, gag, go, here, hop, hush, lie, meet, onFace, open, rel, reveal, roar, roarAt, scene, swing, talk, walkTalk } from './kit/index.js';

const TRAIL = [{ label: 'Kick the branch aside', model: 'c_driftwood', anim: 'kick', sound: 'thud', fx: 'leaves', gone: 'fly' }];

export default chapter('tagalong', lines, 'shrek donkey', [
  scene('thanks', 'An Admirer', [477, 528], 'swamp-woods', async g => {
    const s = g.hero('shrek', 't1'), d = g.add('donkey', rel(g, s, 1.5, -2));
    open(g, 'travel');
    await converse(g, d, 'thanks:1-2');
    await walkTalk(g, ['t2', 't3', 't4'], ['thanks:3-', 'free'], { with: [d], text: 'Walk home', stops: [{ ...TRAIL[0], u: 0.5 }] });
    await approach(g, s, d, 3);
    await roarAt(g, d, 'Roar at the donkey', { text: 'Scare him off', r: 6 });
  }),

  scene('shake', 'Impossible to Shake', [528, 579], 'swamp-woods', async g => {
    const s = g.hero('shrek', 't4'), d = meet(g, s, g.add('donkey', 't4'), 2.8);
    g.music('mischief');
    await film(g, async () => { g.cam.frame(s, 'two', { with: d }); await roar(g, s); d.play('shake_ears'); await talk(g, 'roar.1'); });
    await walkTalk(g, ['t5'], ['roar.2', 'ramble'], { with: [d], text: 'Keep walking' });
    g.secret('shortcut', 'secret2', 'Donkey\'s secret shortcut map');
    g.hint('Try to outrun him! Hold {run}', 5);
    d.run(rel(g, 't5', -12, -6));
    await g.games.course({ path: ['t5', 't6', 't7'], speed: 7, width: 2.5, every: 6, lows: true, obstacle: 'c_driftwood', pickup: 'k_orb', text: 'Lose the donkey! Steer with {move}, {jump} to hop' });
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
    await chat(g, 'stay.7', { shots: ['close'], on: { 'stay.7': () => { s.emote('annoyed'); d.emote('worried'); } } });
    await choose(g, 'Those eyes are unbearable.', [
      { text: 'Give in', me: 'annoyed facepalm', them: 'grin hop', sound: 'sting_comic' },
      { text: 'Lay down the rules first', me: 'determined point', them: 'grin nod', sound: 'ui_ok' },
    ], { with: d });
    d.pose(null); s.emote('neutral'); d.emote('grin'); await chat(g, 'stay.8');
  }),

  scene('inside', 'One Night Only', [680, 726], 'swamp-hut', async g => {
    const s = g.hero('shrek', [0.2, 0, 2.6, -2.3], { kit: 'stroll', cam: { dist: 3.6 } }), d = g.add('donkey', rel(g, 'chair', 0, 0.2, 0.9), { mode: 'fixed' });
    g.music('whimsy');
    const stop = g.every(() => { const u = (g.time * 1.7) % 1; d.pos = [d.pos[0], 0.58 + Math.sin(u * Math.PI) * 0.35, d.pos[2]]; });
    const lamp = { preset: 'three', from: [-2.4, 2.1, -4.1], color: '#ffd8b0' };
    // dusk still shows through the windows
    g.light('hearth', { sat: 0.75, grade: { gain: [0.92, 1.02, 1.05] }, ambient: { sky: '#808890', ground: '#34302a', intensity: 0.2 }, lamps: { intensity: 1, reach: 1, sat: 0.45 } });
    // Donkey bouncing on the good chair, seen past Shrek's shoulder
    await film(g, async () => {
      s.turn(d, true); d.emote('grin');
      lensAt(g, 'chair', [0.2, 1.7, 4.3], [0.1, 1.7, 0.2], 38, { on: d, wide: 3, back: 1.3, push: 0.1, dur: 6, light: { ...lamp, ev: 0.5 } });
      g.after(3.4, () => { if (g.cine) frameOn(g, s, 'close', { ang: -0.5, x: 0.25, light: 'side' }); });
      await g.say('inside.1');
    });
    await g.use('chairBy', 'Throw him out', { text: 'Get Donkey off your chair', r: 3 });
    await here(g, async () => {
      s.touch('both', d, 'side');
      await g.games.tug({ text: 'Haul him off your chair! Tap {use}', label: 'Out!', button: 'Haul', sound: 'boing' });
      s.touch('both', null);
    }, { with: d, before: () => go(g, s, rel(g, 'chair', 0.9, 1.1), { max: 1.5, direct: true }).then(() => s.turn(d, true)), cam: () => lensAt(g, 'chair', [-1.6, 1.9, 3.0], [0.3, 1.5, 0.6], 40, { on: [s, d], wide: 2.8, blend: 0.4, light: lamp }) });
    stop(); d.pos = [d.pos[0], 0.6, d.pos[2]];
    await film(g, async () => {
      s.place(rel(g, 'chair', 1.1, 1.7)); s.turn(d, true);
      await talk(g, 'inside.2', { cams: { 'inside.2': onFace('bust', { ang: -0.6, lift: -0.4, zoom: 1.15, light: 'hard' }) } });
      lens(g, [1.6, 1.5, -1.6], [-1.2, 1.1, 1.6], 44, { subject: d, wide: 4 });
      await hop(g, d, [-1.6, 0, -0.6]); d.run('doorOut'); await beat(g, 1.2);
    });
    await cut(g, 'swamp-home', { light: 'swamp_dusk' });
    const s2 = g.add('shrek', 'doorIn'), d2 = g.hero('donkey', G(g, 'door', 0, 1.5, Math.PI));
    g.prop('door').set({ state: 1 }); g.music('lullaby');
    await chat(g, 'outside.1', { after: async () => { await swing(g, 'door', 0, 0.3, 'door_slam'); s2.remove(); } });
    await walkTalk(g, [[6, 2], [4, 10]], 'outside.2', { text: 'Find a spot to sleep outside', stops: [{ at: [7, 4], label: 'Sniff this patch', model: 'k_flowers', anim: 'sniff', sound: 'sniff', fx: 'petals', gone: 'keep', toast: 'Too lumpy.' }] });
    await g.use(G(g, 'door', 3, 3), 'Settle down by the door', { text: 'Curl up by the door' });
    await film(g, async () => { lie(d2, null, 0, 'lie'); g.light('swamp_night', {}, 4); g.cam.frame(d2, 'full', { push: -0.3, dur: 6 }); await g.say('outside.3'); await g.fadeOut(1); });
  }),
], { sets: ['swamp-home'] });
