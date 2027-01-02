import lines from './lines/merrymen.js';
import { P, around, beat, bonk, brawl, chapter, chat, choose, crowd, drop, during, each, face, film, fixed, fling, gag, glide, go, here, hush, impact, mix3, open, perform, press, quip, regroup, rel, scene, talk, talkLen, tether, timing, walkTalk } from '../swamp/kit/index.js';

const CAVE = [-15, 0, -30], STAGE = [-6, 0, -29], SPOT = [-1, 0, -27];
const LOOKS = ['merryman:green', 'merryman:stout', 'merryman:accordion', 'merryman:archer', 'merryman:green', 'merryman:stout'];
const band = (g, c = STAGE, r = 4) => crowd(g, LOOKS, around(g, c, r, 6, -Math.PI / 2 - 1.3, 2.6), { ids: ['merryman', 'm2', 'm3', 'm4', 'm5', 'm6'], prefix: 'm' });
const watchers = g => ({ s: g.add('shrek', [-2, 0, -14, Math.PI]), d: g.add('donkey', [0.5, 0, -13.5, Math.PI]) });
const knocked = (g, at) => { const a = g.add('hood', at); a.pose('knocked_out'); a.emote('sleep'); return a; };

export default chapter('merrymen', lines, 'fiona shrek donkey hood merryman merryman:stout merryman:accordion merryman:archer', [
  scene('ambush', 'Aha!', [3106, 3146], 'wilds-woods', async g => {
    const f = g.hero('fiona', [-1, 0, 4, Math.PI]), s = g.add('shrek', rel(g, f, 1.8, -1)), d = g.add('donkey', rel(g, f, -1.8, -1.5));
    const h = fixed(g, 'hood', 'bough');
    const men = crowd(g, LOOKS, LOOKS.map((_, i) => [-16, 0, -32 + i * 0.8, Math.PI / 2]), { ids: ['merryman', 'm2', 'm3', 'm4', 'm5', 'm6'] });
    each(men, m => m.show(false));
    open(g, 'travel');
    g.secret('purse', [-8, -2], 'A purse the Merry Men forgot to give away');
    gag(g, [6, 0], 'Inspect the arrow in the stump', () => f.play('look_around'), { sound: 'arrow_hit', toast: 'Someone has been practising. Badly.' });
    await walkTalk(g, ['ambush'], null, { with: [s, d], text: 'Follow the trail through the woods', walk: false });
    await film(g, async () => {
      g.music('mischief');
      g.cam.shot({ from: [1.5, 4.6, -11.5], at: [0, 5.3, -16], fov: 45 });
      await g.say('ambush.1');
      const vine = tether(g, 'vine', [0, 14, -13], h.eye, { kind: 'vine', r: 0.05, sag: 0 });
      const hold_ = g.every(() => { vine.pos = P(g, h, 0, 2, 0); });
      g.cam.shot({ from: [5.5, 2.5, -5], at: [0, 2.5, -13], fov: 55 });
      h.pose('swing'); g.sound('whoosh_big');
      await glide(g, h, [h.pos, [0, 0.5, -12], P(g, f, 0, 0.3, 0)], 0.9, { stay: true });
      f.attach(h, { at: [0.3, 0.3, 0.4], pose: 'struggle' }); g.say('ambush.2');
      await glide(g, h, [h.pos, [-1, 3, -18], SPOT], 1.3, { stay: true });
      hold_(); g.removeProp(vine); h.mode = 'walk'; h.pose(null);
      drop(g, h, f, rel(g, h, 1.4, 0.6)); face(f, h);
      s.run([-2, 0, -14]); d.run([0.5, 0, -13.5]);
      await talk(g, 'ambush:3-4', { turn: true });
    });
    await here(g, () => during(g, 'ambush:5-6', () => g.games.tug({ text: 'Wriggle free of Hood! Tap {use}', label: 'Free', button: 'Wriggle', start: 0.3, onUpdate: st => { if (!f.act) f.play('shove', { dur: 0.6 }); } })), { with: h });
    f.play('shove'); h.play('stagger');
    await choose(g, 'Tell this stranger what you think.', [
      { text: 'Give him a piece of your mind', line: 'intro.1', me: 'angry point', them: 'smug' },
      { text: 'Crack your knuckles', line: 'intro.1', me: 'determined flex', them: 'laugh', sound: 'wood_crack' },
    ], { with: h });
    await chat(g, 'intro:2-3', { turn: true, on: { 'intro.3': () => { h.turn(CAVE, true); } }, after: async () => {
      g.music('folkdance');
      g.cam.shot({ from: [4, 2.5, -24], at: [-12, 2, -30], fov: 50 });
      const spots = around(g, STAGE, 4, 6, -Math.PI / 2 - 1.3, 2.6);
      each(men, (m, i) => { m.show(true); g.after(i * 0.15, () => m.run(spots[i], { speed: 7, direct: true }).then(() => { m.turn(f); m.pose('cheer'); })); });
      g.sound('cheer'); await beat(g, 2.2);
    } });
  }),

  scene('song', 'Monsieur Hood', [3146, 3190], 'wilds-woods', async g => {
    const f = g.hero('fiona', [...SPOT, -Math.PI / 2]), h = g.add('hood', [...STAGE, Math.PI / 2]), men = band(g), { s, d } = watchers(g);
    each(men, (m, i) => { m.turn(f, true); m.pose(['dance', 'dance2', 'dance3'][i % 3]); });
    men[2].pose('play_music'); men[2].hold('accordion');
    h.pose('dance'); f.emote('annoyed');
    g.music('folkdance', { energy: 0.9 });
    const cams = [
      () => g.cam.shot({ from: [2, 1.9, -25], at: [-6, 1.3, -29], fov: 48 }),
      () => g.cam.frame(h, 'medium', { with: f }),
      () => g.cam.shot({ from: [-5, 11, -25], at: [-6, 0, -29], fov: 55 }),
      () => g.cam.frame(f, 'medium', { with: h }),
    ];
    let k = 0; const next = () => cams[k++ % cams.length]();
    const chorus = () => { each(men, (m, i) => { if (i !== 2) m.play('hop', { dur: 0.5 }); }); g.sound('cymbal', { vol: 0.5 }); next(); };
    // Hood's number goes on. Fiona endures it in time with the music.
    await here(g, () => perform(g, 'song:1-6', { actor: h, music: 'folkdance', actions: ['hit', 'use', 'jump'], labels: { hit: 'Dodge', use: 'Sigh', jump: 'Step back' }, sound: 'drum',
      text: 'Endure Hood\'s song! Dodge his advances on the beat',
      on: { 'song.2': next, 'song.3': chorus, 'song.4': () => { h.play('thrust'); next(); }, 'song.5': () => { h.play('blow_kiss'); next(); }, 'song.6': chorus },
      onBeat: (g, i, hit) => { if (hit && i % 2 === 0) f.play(['dodge', 'sigh', 'dismiss'][(i / 2) % 3], { dur: 0.6 }); } }), { face: h, cam: next });
    await here(g, () => during(g, 'song:7-8', () => hush(g, { dur: 7, text: 'Hood is winding up. Hold {use} to keep your temper', label: 'Temper', button: 'Patience', body: 'angry', world: true, spikeSound: 'cymbal', burstSound: 'sting_comic',
      onSpike: () => { h.play('thrust', { dur: 0.7 }); f.emote('angry'); } })), { face: h, cam: () => g.cam.shot({ from: [1, 1.8, -23], at: [-3.5, 1.3, -28], fov: 48 }) });
    await go(g, h, rel(g, f, 0, 1.3), { max: 2, run: true });
    await here(g, async () => {
      await press(g, 'End the song!', { action: 'hit' });
      g.music('none'); each(men, m => m.pose(null)); h.pose(null);
      await bonk(g, f, h, 'haymaker', { down: true, sound: 'smack' });
    }, { with: h });
    await chat(g, 'enough', { on: { 'enough.2': () => each(men, m => { m.emote('angry'); m.turn(f); }) } });
  }),

  scene('fight', 'Who\'s Next?', [3190, 3210], 'wilds-woods', async g => {
    const f = g.hero('fiona', 'glade', { kit: 'kungfu' }), men = band(g, [0, 0, -28], 6), { s, d } = watchers(g);
    knocked(g, [-3, 0, -31]);
    g.hint('{hit} attack · {heavy} flip kick · {dodge} dodge · {grab} throw', 6);
    await brawl(g, 'Flatten the Merry Men', 'glade', [
      { foes: men.slice(0, 3).map(a => ({ type: 'merryman', actor: a })), start: () => quip(g, 'fight.1') },
      { text: 'Here come more!', foes: [...men.slice(3).map((a, i) => ({ type: i === 0 ? 'archer' : 'merryman', actor: a })), { type: 'acrobat', n: 2, at: CAVE }, { type: 'brute', who: 'merryman:stout', held: 'stick', hp: 90, at: CAVE }], start: () => { quip(g, 'fight.2'); s.play('gasp'); d.play('hop'); } },
    ], { music: 'kungfu', from: [CAVE], failText: 'The Merry Men got the better of you.' });
  }),

  scene('flourish', 'Just a Moment', [3210, 3226], 'wilds-woods', async g => {
    const f = g.hero('fiona', [0, 0, -28, 0]), { s, d } = watchers(g);
    knocked(g, [-3, 0, -31]);
    each(crowd(g, LOOKS, around(g, 'glade', 7, 5, 1), { prefix: 'ko', pose: 'knocked_out', solid: false }), a => a.emote('sleep'));
    const trio = crowd(g, ['merryman:green', 'merryman:stout', 'merryman:accordion'], [[-2.5, 0, -24], [0, 0, -23], [2.5, 0, -24]], { prefix: 'last', face: f, pose: 'brawl_idle' });
    trio[2].hold('accordion');
    g.music('kungfu', { energy: 1 });
    await here(g, async () => {
      each(trio, (m, i) => m.run(rel(g, f, (i - 1) * 1.3, 2.2), { speed: 5 }));
      await press(g, 'Leap!', { action: 'jump' });
      // Fiona's own flourish: a high, graceful leap in which she pauses to tidy her hair.
      const base = [...f.pos], top = P(g, base, 0, 1.2, 0.5);
      f.mode = 'fixed'; f.play('leap', { dur: 0.8 }); g.sound('whoosh_big');
      g.cam.orbit(f, { from: 0.3, to: 1.3, radius: 4.2, height: 0.8, up: 1.5, dur: 5, fov: 48 });
      await g.tween(0.6, u => { f.pos = mix3(base, top, u); }, 'out');
      each(trio, m => { m.stop(); m.look(f); m.emote('confused'); });
      f.play('flourish', { dur: Math.max(3, talkLen(g, 'fight.3') + 2) }); g.fx('leaves', { pos: f.chest, scale: 1.5 });
      await g.say('fight.3');
      await timing(g, 'Finish the flourish!', { action: 'hit' });
      each(trio, m => m.look(null));
      f.play('spin_kick', { dur: 0.7 }); g.sound('whoosh');
      g.cam.shot({ from: [6, 2.5, -22], at: [0, 1.5, -26], fov: 50 });
      await g.tween(0.4, u => { f.pos = mix3(top, [0, 0, -26], u); }, 'in');
      f.mode = 'walk';
      impact(g, f, { sound: 'smack', fx: 'hit_big', scale: 2, shake: 0.5, stop: true });
      await Promise.all(trio.map((m, i) => fling(g, m, [(i - 1) * 6, 0, -19 - Math.abs(i - 1) * 2], { dur: 0.8, h: 1.5 })));
    }, { cam: { from: [5, 2, -25], at: [0, 1.2, -26], fov: 50 } });
    await brawl(g, 'See off the last of them', 'glade', [{ foes: { merryman: 2, archer: 1 } }], { music: 'kungfu', from: [CAVE, [10, 0, -38]], teach: false, after: 'triumph' });
    await regroup(g, s, d);
    await chat(g, 'after', { turn: true, before: () => { f.play('brush_off'); s.emote('shock'); d.emote('shock'); } });
  }),
]);
