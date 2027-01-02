import lines from './lines/tagalong.js';
import { G, P, beat, camGroup, camOn, chapter, chat, choose, converse, cut, dip, face, film, gag, here, hop, lie, mash, meet, open, pair, regroup, rel, reveal, roar, roarAt, scene, swing, talk, walkTalk } from './kit/index.js';

export default chapter('tagalong', lines, 'shrek donkey', [
  scene('thanks', 'An Admirer', [477, 528], 'swamp-woods', async g => {
    const s = g.hero('shrek', 't3'), d = g.add('donkey', rel(g, s, 1.5, -2));
    open(g, 'travel');
    await converse(g, d, 'thanks:1-2');
    await walkTalk(g, ['t4'], ['thanks:3-', 'free'], { with: [d], text: 'Walk home' });
    face(s, d, false);
    await roarAt(g, d, 'Roar at the donkey', { text: 'Scare him off', r: 6 });
  }),

  scene('shake', 'Impossible to Shake', [528, 579], 'swamp-woods', async g => {
    const s = g.hero('shrek', 't4'), d = meet(g, s, g.add('donkey', 't4'), 2.8);
    g.music('mischief');
    await film(g, async () => { camGroup(g, [s, d], { yaw: s.yaw + 1.4 }); await roar(g, s); d.play('shake_ears'); await talk(g, 'roar'); });
    await walkTalk(g, ['t5'], 'ramble', { with: [d], text: 'Keep walking' });
    g.secret('shortcut', 'secret2', 'Donkey\'s secret shortcut map');
    g.hint('Try to outrun him! Hold {run}', 5);
    d.follow(s, { gap: 3 });
    await g.reach('t6', { text: 'Lose the donkey', r: 4 });
    await dip(g, () => { d.follow(null); d.place(rel(g, 't6', 0, 4, 'back')); }, 0.2);
    g.sound('sting_comic'); await converse(g, d, 'shake');
    await chat(g, 'why:1-2', { turn: true, on: { 'why.2': () => { d.pose('sing'); g.emit('magic_motes', { actor: d, up: 1.5 }); } } });
    await here(g, () => mash(g, 'Cover your ears!', { count: 8, during: v => { if (!s.act) s.play('cover_ears'); } }), { face: d });
    g.clearEmitters(); d.pose(null);
    await chat(g, 'why:3-');
  }),

  scene('ogre', 'What Am I?', [579, 620], 'swamp-woods', async g => {
    const s = g.hero('shrek', 't6'), d = meet(g, s, g.add('donkey', 't6'), 2.6);
    g.music('swamp', { energy: 0.3 });
    await chat(g, 'ogre:1-2');
    await choose(g, 'What do you tell him?', [['"I\'m an ogre!"', null], ['"Look closer!"', null, () => s.play('flex')]]);
    await chat(g, ['ogre:3-', 'name:1-2'], { on: { 'ogre.5': () => g.music('tender', { energy: 0.3 }) } });
    gag(g, rel(g, 't7', 4, 0), 'Sniff the mushrooms', () => { g.fx('stink', { pos: s.eye }); s.play('sniff'); }, { toast: 'Perfectly rotten.', sound: 'sniff' });
    await walkTalk(g, ['t7', 't8'], 'name.3', { with: [d], text: 'Head home with your new shadow' });
    await g.fadeOut(0.5);
  }),

  scene('home', 'Home Sweet Swamp', [620, 680], 'swamp-home', async g => {
    const s = g.hero('shrek', 'rise'), d = g.add('donkey', rel(g, s, 1.8, 0.5));
    g.music('swamp');
    await film(g, async () => { await reveal(g, P(g, 'rise', 3, 4, 6), P(g, 'rise', 1, 5, 0), [0, 5, -12], 2.5); await talk(g, 'home:1-4', { turn: true }); });
    g.secret('sign', [-8, 34], 'A "Keep Out" sign, slightly chewed');
    await walkTalk(g, ['gate'], 'home.5', { with: [d], text: 'Walk down to the house' });
    await walkTalk(g, [G(g, 'door', 0, 1.5)], null, { with: [d], text: 'Walk down to the house', walk: false });
    regroup(g, d); pair(g, s, d, G(g, 'door', 0, 1.5, 0), 2.8);
    await chat(g, 'stay:1-3');
    await choose(g, 'Can Donkey stay?', [['"Of course!"', null], ['"Absolutely!"', null]]);
    await chat(g, 'stay:4-7', { on: { 'stay.5': () => d.play('hop'), 'stay.7': () => d.pose('beg') } });
    await here(g, () => g.games.tug({ text: 'Resist the puppy eyes! Tap {use}', label: 'Resolve', button: 'Resist', pull: 0.2 }), { cam: () => g.cam.frame(d, 'close') });
    d.pose(null); await chat(g, 'stay.8');
  }),

  scene('inside', 'One Night Only', [680, 726], 'swamp-hut', async g => {
    const s = g.hero('shrek', 'start', { kit: 'stroll', cam: { dist: 3.6 } }), d = g.add('donkey', 'chairTop', { mode: 'fixed' });
    g.music('whimsy');
    const stop = g.every(() => { d.pos[1] = 0.6 + Math.abs(Math.sin(g.time * 6)) * 0.5; });
    await chat(g, 'inside.1');
    await g.use('chairBy', 'Throw him out', { text: 'Get Donkey off your chair', r: 3 });
    stop();
    await film(g, async () => { await talk(g, 'inside.2'); await hop(g, d, 'chairBy'); d.run('doorOut'); await beat(g, 1); });
    await cut(g, 'swamp-home', { light: 'swamp_dusk' });
    const s2 = g.add('shrek', 'doorIn'), d2 = g.hero('donkey', G(g, 'door', 0, 1.5, Math.PI));
    g.prop('door').set({ state: 1 }); g.music('lullaby');
    await chat(g, 'outside.1', { after: async () => { await swing(g, 'door', 0, 0.3, 'door_slam'); s2.remove(); } });
    await walkTalk(g, [G(g, 'door', 3, 3)], 'outside.2', { text: 'Find a spot to sleep outside' });
    await g.use(G(g, 'door', 3, 3), 'Settle down for the night');
    await film(g, async () => { lie(d2, null, 0, 'lie'); g.light('swamp_night', {}, 4); camOn(g, d2, { d: 5, push: -0.4, dur: 6 }); await g.say('outside.3'); await g.fadeOut(1); });
  }),
], { sets: ['swamp-home'] });
