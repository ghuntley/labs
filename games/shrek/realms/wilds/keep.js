import lines from './lines/keep.js';
import { P, act, beat, breathe, chapter, chat, choose, converse, dip, dodgeRun, during, face, film, gag, heard, here, impact, open, persuade, prop, quip, reveal, scene, steadyOn, steps, sub, swat, unface, unit, walkTalk, warp } from '../swamp/kit/index.js';
import { HOOVES, RUIN, bellow, dragon, faceOff, hunt, loom, prowl } from './common.js';

const PI = Math.PI, WINDOW = [-14, 64, -88];
const at = (x, z, yaw) => (yaw === undefined ? [x, 0, z] : [x, 0, z, yaw]);

export default chapter('keep', lines, 'shrek shrek:helmet donkey dragon:chained', [
  scene('enter', 'Into the Keep', [1925, 1972], 'wilds-keep', async g => {
    const s = g.hero('shrek', 'gate'), d = g.add('donkey', at(1.6, 43, PI));
    open(g, 'dread');
    await film(g, async () => {
      s.walk(at(0, 36)); d.walk(at(1.6, 37));
      await reveal(g, [0, 3, 45], [-3, 9, 40], [0, 8, 0], 3.5, { fov: 55 });
    });
    s.stop(); d.stop();
    g.secret('coin', at(-4, 38), 'A half-melted gold coin', { model: 'wd_coins' });
    const helm = prop(g, 'helm', 'wd_helmet', [4.3, 0, 29.2], [0.4, 0.4, 0.4], { scale: 1.3 });
    await walkTalk(g, [at(-2, 32), at(2, 24), at(-3, 18), at(4, 14)], 'enter:1-4', { with: [d], text: 'Creep into the ruined keep', todo: RUIN, spread: 2.5, r: 2.5, side: 1.5 });
    await converse(g, d, 'enter.5');
    await act(g, at(3.4, 29.5), 'Take the helmet', async () => {
      s.play('pick_up'); await beat(g, 0.6); g.removeProp(helm); s.hold('helmet');
      await g.say('helmet.1');
      s.play('helmet_on'); await beat(g, 0.7); s.hold(null); s.wear('helmet'); g.sound('clang', { vol: 0.6 }); await beat(g, 0.4);
    }, { text: 'Borrow a helmet from the fallen knight', face: [4.6, 0, 29], r: 2.5 });
  }),

  scene('stairs', 'Drastic Steps', [1972, 2012], 'wilds-keep', async g => {
    const s = g.add('shrek:helmet', at(0, 16, PI)), d = g.hero('donkey', at(2.6, 15.5));
    face(s, d);
    g.music('dread', { energy: 0.3 });
    await chat(g, 'split:1-2', { turn: true });
    await choose(g, 'He wants you to find stairs.', [
      { text: 'Listen politely', then: 'split.3', me: 'worried nod', them: 'determined point' },
      { text: 'Heave a dramatic sigh', then: 'split.3', me: 'bored sigh', them: 'annoyed hands_out', sound: 'bray' },
    ], { with: s });
    await chat(g, 'split:4-5', { turn: true });
    unface(s, d); s.walk('look');
    g.music('mischief', { energy: 0.4 });
    g.secret('plume', 'secret2', 'A knight\'s lucky plume');
    gag(g, 'lairDoor', 'Sniff the glowing doorway', () => { d.play('recoil'); g.sound('dragon_growl', { vol: 0.4 }); }, { anim: 'sniff', sound: 'sniff', toast: 'Smells like gold. And lunch.' });
    const look = (m, label, spec, toast, o = {}) => ({ at: m, label, lines: spec, anim: 'sniff', sound: 'sniff', fx: 'dust', toast, r: 2.5, ...o });
    await steps(g, [
      look('s0', 'Sniff around the bones', 'stairs.1', 'No stairs. Just a very large ribcage.'),
      look('s1', 'Check these stairs', 'stairs.2', 'Ten steps, then nothing at all.', { anim: 'hop', sound: 'crumble', fx: 'debris' }),
      look('s2', 'Search the rubble', 'stairs.3', 'Rubble. Not stairs.'),
      look('s3', 'Inspect the empty armour', 'stairs.4', 'That is a lot of empty armour.', { anim: 'startle', sound: 'clang', fx: 'clang' }),
    ], { text: 'Hunt for the stairs', walk: false, todo: HOOVES, range: [3, 7] });
  }),

  scene('wake', 'Dragon!', [2012, 2048], 'wilds-keep', async g => {
    const d = g.hero('donkey', at(-8, 12, PI)), s = g.add('shrek:helmet', 'look');
    const D = dragon(g, 'dragon', { pose: 'sleep' }); D.emote('sleep');
    g.music('suspense');
    await g.reach(at(-6, -4), { text: 'Keep looking for stairs', r: 3 });
    await film(g, async () => {
      s.look(WINDOW); g.cam.shot({ from: [-2, 1.6, -8], at: [-8, 30, -60], fov: 50, dur: 3, to: { at: WINDOW, fov: 30 } });
      await g.say('wake.1'); s.look(null);
      D.pose(null); D.emote('angry'); D.look(d);
      g.cam.shot({ from: [-7.5, 1.2, 0], at: [0, 6, -30], fov: 55 });
      g.sound('dragon_growl'); g.music('dragon_theme', { energy: 1 });
      await g.say('wake.2');
      await bellow(g, D, { dur: 1.8 });
      D.pose('fly'); g.sound('wings'); await prowl(g, D, at(2, -16), { dur: 1.3, arc: 5, pose: 'fly' });
      D.pose(null); D.play('touchdown'); impact(g, D, { sound: 'land_heavy', fx: 'shockwave', scale: 4, shake: 0.6 });
    });
    s.run(at(-12, 6));
    const stop = hunt(g, D, { bounds: [-16, -18, 18, 16], keep: 10 });
    await g.reach('f2', { text: 'Run from the dragon!', r: 3.5, keep: true });
    await g.reach(at(-4, 16), { text: 'Dodge her fire!', r: 3.5, keep: true });
    await g.reach('f3', { text: 'Dodge her fire!', r: 3.5 });
    stop();
    await film(g, async () => {
      warp(g, D, at(4, -4), PI / 2); warp(g, s, at(-10, -4), PI / 2); D.look(d); D.play('inhale');
      g.cam.shot({ from: [8, 3, 8], at: [10, 3, -5], fov: 55 });
      await g.say('flee.1');
    });
    g.become(s);
    d.run('stubEnd');
    await g.use(at(-8, -4), 'Grab her tail', { text: 'Grab Dragon\'s tail!', r: 3 });
  }),

  scene('tail', 'Got You!', [2048, 2086], 'wilds-keep', async g => {
    const D = dragon(g, at(8, -5, PI / 2)), s = g.hero('shrek:helmet', at(-4, -5, PI / 2)), d = g.add('donkey', 'stubEnd');
    g.music('dragon_theme', { energy: 1 });
    await here(g, async () => {
      quip(g, 'flee.2'); s.pose('tug');
      await g.games.tug({ text: 'Hang on to her tail! Tap {use}', label: 'Grip', button: 'Hold on', sound: 'thud', start: 0.5, onUpdate: (st, g, dt) => {
        D.yaw = PI / 2 + Math.sin(st.t * 4) * 0.12; s.mode = 'fixed'; if (Math.floor(st.t / 1.5) !== st.k) { st.k = Math.floor(st.t / 1.5); D.play('roar', { dur: 1.2 }); g.shake(0.3); g.sound('dragon_growl'); g.fx('dust', { pos: s.pos, scale: 1.5 }); }
        s.pos = D.at(0, 0, -12 - st.p); s.yaw = D.yaw; s.reach = { handL: D.at(-0.25, 1.1, -11 - st.p), handR: D.at(0.25, 1.1, -11 - st.p) }; } });
      s.pose(null); s.mode = 'walk';
    }, { cam: { from: [-8, 3.5, 6], at: [0, 2.5, -5], fov: 55 } });
    await film(g, async () => {
      D.play('tail_swipe'); g.sound('whoosh_big'); g.sound('dragon_roar');
      g.cam.shot({ from: [6, 4, 10], at: s, fov: 55, track: s });
      s.play('launched', { dur: 2 });
      await g.arc(s, [-12, 55, -80], 2.2, { height: 12, stay: true, spin: 2 });
      s.show(false); g.fx('debris', { pos: WINDOW, scale: 5 }); g.sound('stone_break');
      await beat(g, 0.8);
    });
    await dip(g, () => { g.become(d); d.place(at(24, -5.5, PI / 2)); g.cam.follow({ snap: true }); });
    D.look(d);
    await dodgeRun(g, [at(24, -5.5), at(37, -5.5)], { kind: 'fire', count: 6, lane: 1.2, gap: 1.1, size: [1, 1.8, 1], text: 'Dodge the flames! Move with {move}', label: 'Escape', warnSound: 'fire_whoosh', back: 6, up: 4.5,
      onWarn: (g, st) => breathe(g, D, st.pos, 0.8) });
  }),

  scene('charm', 'Sweet Talk', [2086, 2139], 'wilds-keep', async g => {
    const d = g.hero('donkey', at(37, -5.5, -PI / 2)), D = dragon(g, at(27.5, -5.5, PI / 2)), H = loom(g, D, d); d.emote('fear'); d.pose('shiver');
    g.music('suspense');
    await film(g, async () => {
      faceOff(g, d, D); g.sound('dragon_growl');
      await g.say('cornered.1');
      D.play('roar', { dur: 1.2 }); g.cam.frame(D, 'close', { with: d }); await beat(g, 1);
      g.cam.frame(d, 'close', { with: D }); await g.say('cornered.2');
      faceOff(g, d, D);
    });
    const growl = () => { D.play('roar', { dur: 1.2 }); g.sound('dragon_growl'); g.shake(0.3); };
    await persuade(g, 'Say something. Anything!', [
      { text: 'Tell her you taste awful', line: 'charm.2', me: 'worried shake_head', do: growl },
      { text: 'Compliment her teeth', right: true, me: 'sheepish nod', them: 'surprise', sound: 'twinkle' },
      { text: 'Command her to sit', line: 'charm.3', me: 'determined rear', do: growl },
    ], { with: D, talk: { shots: ['close'] } });
    d.pose(null); d.emote('worried');
    // Keep her amused while the flattery flows.
    await here(g, () => during(g, ['charm.1', 'charm:4-5'], () => steadyOn(g, { dur: 6, text: 'Keep smiling! Hold {use} to hold your nerve', label: 'Smile', button: 'Smile', good: 'grin', bad: 'fear',
      onUpdate: st => { H.gap = 3.5 - st.p; D.emote(st.inside ? 'love' : 'annoyed'); } }),
      { on: { 'charm.4+': () => { D.play('flutter'); g.sound('dragon_purr'); g.music('romance_comic'); } } }), { face: D, cam: () => faceOff(g, d, D) });
    await film(g, async () => {
      D.emote('love'); D.play('flutter'); g.cam.frame(D, 'close', { with: d }); await beat(g, 0.8);
      g.cam.frame(d, 'medium', { with: D }); await g.say('charm.6');
      D.play('smoke_ring'); g.fx('heart_smoke', { pos: D.eye, dir: unit(sub(d.eye, D.eye)), scale: 2 }); g.sound('dragon_purr');
      faceOff(g, d, D, { side: -1 }); await beat(g, 1.4);
      g.cam.frame(d, 'close', { with: D }); await g.say('charm.7');
    });
    await here(g, () => during(g, 'taken.1', () => swat(g, { targets: [0, 1, 2].map(i => ({ at: P(g, d, -2.5, 1.6 + i * 0.5, (i - 1) * 1.4), move: (t, b, k) => [b[0] + Math.sin(t + k) * 0.6, b[1] + Math.sin(t * 1.3 + k * 2) * 0.5, b[2] + Math.cos(t + k) * 0.5] })),
      need: 4, text: 'Swat away her smoky hearts with {hit}', button: 'Swat', anim: 'buck', fx: 'smoke_puff', hitSound: 'snuff', fxScale: 1.5,
      onUpdate: st => { if (Math.floor(st.t / 1.2) !== st.k) { st.k = Math.floor(st.t / 1.2); for (const t of st.targets) if (t.off <= 0) g.fx('heart_smoke', { pos: t.pos, scale: 0.8 }); } } })),
      { face: D, cam: () => faceOff(g, d, D, { x: 1.5, back: 4, up: 2, bias: 0.4 }) });
    await film(g, async () => {
      H.stop(); D.play('snatch'); await beat(g, 0.6);
      d.attach(D, { socket: 'mouth', pose: 'dangle' }); d.emote('fear');
      g.cam.shot({ from: [22, 6, 14], at: D, fov: 55, track: D });
      g.say('taken.2');
      D.pose('fly'); D.look(null); g.sound('wings');
      await prowl(g, D, [0, 10, -20], { dur: 3.5, arc: 4, pose: 'fly' });
      await heard(g, 6);
    });
  }),
]);
