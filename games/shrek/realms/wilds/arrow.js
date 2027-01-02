import lines from './lines/arrow.js';
import { approach, around, beat, chapter, chat, choose, converse, during, face, film, gag, here, impact, lie, open, prop, pursue, rel, safeCam, scene, sit, stand, steadyOn, stepTo, tagAlong, talk, walkTalk, warp } from '../swamp/kit/index.js';

// An arrow stuck in Shrek's backside. `out` 0..1 draws it partway.
function stuck(g, s) {
  const a = prop(g, 'arrow', 'wd_arrow', s.pos, [0.1, 0.1, 0.9], { scale: 1.1 }); a.out = 0;
  const put = () => {
    const lying = /lie/.test(s.stance);
    a.pos = lying ? s.at(0.15, 0.85 + a.out * 0.3, -0.15) : s.at(0.2, 1.0, -0.6 - a.out * 0.35);
    a.rot = lying ? [1.4, s.yaw, 0] : [0.25, s.yaw, 0];
  };
  put(); const stop = g.every(put);
  a.free = () => { stop(); g.removeProp(a); };
  return a;
}
const FLOWERS = [['wd_redflower', 'Red petals, blue thorns. Backwards!'], ['wd_blueplain', 'Blue, but no thorns at all.'], ['wd_yellowflower', 'Yellow? Even you can tell that\'s wrong.'], ['wd_blueflower'], ['wd_pinkflower', 'Pink. Definitely not.'], ['wd_redflower', 'Red again.']];

export default chapter('arrow', lines, 'fiona shrek donkey', [
  scene('where', 'Where Did That Come From?', [3226, 3252], 'wilds-woods', async g => {
    const f = g.hero('fiona', [-2, 0, -38, Math.PI]), s = g.add('shrek', rel(g, f, 2, -2));
    stuck(g, s);
    open(g, 'travel');
    g.secret('fletching', [-14, -48], 'A striped arrow fletching', { model: 'wd_feather' });
    await walkTalk(g, ['t7', [-5, -56]], 'where:1-3', { with: [s], text: 'Walk on from the glade', todo: 'fiona', spread: 4 });
    await approach(g, f, s, 2.6);
    await film(g, async () => {
      s.turn(s.yaw + 2.4); await beat(g, 0.6);
      g.cam.shot({ from: s.at(2.6, 1.4, -1.2), at: s.at(0.2, 1.1, -0.6), fov: 40 });
      await g.say('where.4'); g.sound('sting_comic');
      s.look(s.at(0.5, 1, -1));
      await talk(g, 'where:5-6'); s.look(null);
    });
  }),

  scene('panic', 'First Aid', [3252, 3286], 'wilds-woods', async g => {
    const s = g.add('shrek', 'fork'), f = g.hero('fiona', 'forkBy'), d = g.add('donkey', [-3, 0, -44, Math.PI]);
    stuck(g, s); face(s, f);
    g.music('mischief');
    d.run([-4, 0, -59.5]);
    await during(g, 'panic:1-2', () => g.reach(d, { text: 'Meet Donkey on the trail', r: 3 }));
    await chat(g, 'panic.3', { turn: true });
    // Donkey gallops in circles.
    d.emote('fear');
    await during(g, 'panic:4-5', () => tagAlong(g, d, around(g, 'fork', 5, 6, 1), { need: 2, text: 'Catch Donkey and calm him down', count: 'Calmed', anim: 'shush', speed: 3.5 }));
    await approach(g, f, d, 2.4);
    await choose(g, 'How do you get Donkey out of the way?', [
      { text: 'Send him on an errand', line: 'errand.1', me: 'sly point', them: 'determined nod' },
      { text: 'Make it sound heroic', line: 'errand.1', me: 'determined present', them: 'grin rear', sound: 'trumpet' },
    ], { with: d });
    await chat(g, 'errand.2', { turn: true });
    d.emote('worried'); d.turn(null); d.walk([-6, 0, -72], { speed: 1.5 });
    await during(g, 'errand.3', () => g.use(d, 'Point him the right way', { text: 'Donkey is heading the wrong way', r: 3, anim: 'point' }));
    await film(g, async () => { await g.say('errand.4'); await g.say('errand.5'); d.emote('neutral'); d.turn(null); d.run([[6, -66], [16, -72]], { speed: 8 }); await beat(g, 1.2); });
    await converse(g, s, 'why');
  }),

  scene('pull', 'Keep Still', [3286, 3304], 'wilds-woods', async g => {
    const s = g.add('shrek', 'fork'), f = g.hero('fiona', rel(g, 'fork', 0.2, -1.5));
    const a = stuck(g, s); f.turn(s, true);
    g.music('mischief', { energy: 0.6 });
    await g.use(s, 'Grab the arrow', { text: 'Take hold of the arrow', r: 2.5 });
    await stepTo(g, rel(g, s, 0.2, -1.5));
    const side = () => g.cam.shot({ from: safeCam(g, s.chest, s.at(3.6, 1.5, -0.8)), at: s.at(0, 1.2, -0.8), fov: 45 });
    await here(g, () => during(g, 'pull:1-2', () => g.games.tug({ text: 'Tug the arrow! Tap {use}', label: 'Tug', button: 'Tug', sound: 'squeak', start: 0.2,
      onUpdate: st => { a.out = st.p * 0.4; f.reach = { handR: a.pos }; s.emote('pain'); if (!s.act && Math.floor(st.t / 2.5) !== st.k) { st.k = Math.floor(st.t / 2.5); s.play('hit', { dur: 0.5 }); } } })), { face: s, pose: 'tug', cam: side });
    // He bolts.
    s.emote('worried'); s.play('hop');
    await pursue(g, s, [[-10, -60], [-8, -68], [-1, -66], [-2, -58]], 'pull:3-4', { text: 'Chase down your patient', speed: 3.2, r: 3.5, rest: 0.8, pose: 'limp' });
  }),

  scene('hunt', 'Blue Flower, Red Thorns', [3304, 3316], 'wilds-woods', async g => {
    const d = g.hero('donkey', [8, 0, -67, 1.9]);
    g.music('mischief', { energy: 0.8 });
    g.secret('clover', 'secret3', 'A four-leaf clover');
    gag(g, [22, -74], 'Roll in the flowers', () => { d.play('roll'); g.fx('petals', { pos: d.pos, scale: 2 }); }, { sound: 'cloth', toast: 'No time for this. Well, a little time.' });
    const spots = {};
    FLOWERS.forEach(([m, no], i) => {
      const p = prop(g, 'fl' + i, m, 'fl' + i, [0.4, 0.8, 0.4], { scale: 1.6 });
      spots['fl' + i] = { at: 'fl' + i, label: 'Sniff this flower', right: !no, do: async () => {
        d.play('sniff'); g.sound('sniff');
        if (no) { g.toast(no, 2.5); g.sound('ui_no'); d.play('shake_head'); }
        else { g.removeProp(p); d.hold('flower'); g.fx('sparkle', { pos: d.eye }); g.sound('sting_win'); }
      } };
    });
    await during(g, 'hunt:1-2', async (g, b) => {
      // Donkey's view of the world loses its colour.
      await g.games.search({ spots, text: 'Find a blue flower with red thorns' });
    }, { on: { 'hunt.2': () => { g.grade({ desat: 0.8 }); g.after(5, () => g.grade({ desat: 0 })); } } });
    g.grade({ desat: 0 });
    await during(g, 'hunt.3', () => g.reach([-1, -63], { text: 'Race back to Shrek!', r: 3 }));
  }),

  scene('caught', 'Ahem', [3316, 3355], 'wilds-woods', async g => {
    const s = lie(g.add('shrek', 'fork'), 'fork', 0, 'lie_front'), f = g.hero('fiona', rel(g, 'fork', 1.3, 0));
    const a = stuck(g, s); a.out = 0.5; f.turn(s, true);
    const d = g.add('donkey', [14, 0, -71], { held: { mouth: 'flower' } });
    g.music('mischief', { energy: 0.5 });
    await g.use(s, 'Brace yourself and pull', { text: 'Finish pulling the arrow', r: 2.5 });
    sit(f, [...s.at(0.1, 0, -0.7), s.yaw], 0.6, 'sit');
    await here(g, () => during(g, 'nearly', () => steadyOn(g, { dur: 6, text: 'Ease it out gently. Hold {use} to pull, release to ease off', label: 'Pull', button: 'Pull',
      onUpdate: st => { a.out = 0.5 + st.p * 0.5; f.reach = { handR: a.pos, handL: a.pos }; s.emote(st.inside ? 'effort' : 'pain'); } })), { cam: () => g.cam.shot({ from: safeCam(g, s.chest, s.at(3.6, 1.6, 1.2)), at: s.at(0, 0.8, 0), fov: 45 }) });
    await film(g, async () => {
      warp(g, d, s.at(-3.5, 0, 2.5)); d.turn(s, true); g.music('none');
      g.cam.frame(d, 'medium'); await g.say('caught.1');
      g.sound('sting_comic');
      stand(f, s.at(1.4, 0, 0.6)); stand(s); a.out = 0.6; s.turn(d, true); f.turn(d, true); s.emote('sheepish'); f.emote('sheepish');
      g.cam.frame(s, 'two', { with: d });
      await talk(g, 'caught.2');
    });
    await during(g, 'caught.3', () => g.reach(s.at(0.3, 0, -1.5), { text: 'Slip behind Shrek while he explains', r: 1.5 }));
    await film(g, () => g.cam.frame(f, 'medium', { with: s }));
    await choose(g, 'Donkey has the wrong idea.', [
      { text: 'Yank it out while he talks', me: 'determined nod', them: 'worried', sound: 'cloth' },
      { text: 'Roll your eyes and grab it', me: 'annoyed scoff', them: 'confused', sound: 'ui_ok' },
    ], { with: s });
    await stepTo(g, rel(g, s, 0.3, -1.5));
    await here(g, () => during(g, 'caught.4', () => g.games.charge({ rounds: 2, text: 'One good yank! Hold {use} and release', label: 'Yank', button: 'Yank', sound: 'squeak',
      onUpdate: st => { a.out = 0.6 + (st.n + st.v) * 0.2; f.reach = { handR: a.pos }; } }), { tail: 8 }), { face: s, pose: 'pull', cam: () => g.cam.shot({ from: safeCam(g, s.chest, s.at(4, 1.6, -0.5)), at: s.at(0, 1.3, -0.6), fov: 48 }) });
    await film(g, async () => {
      a.free(); f.hold('arrow'); f.play('yank'); g.sound('cork'); g.sound('pop');
      g.cam.frame(s, 'close'); await g.say('caught.5');
      s.play('hop'); s.emote('pain');
      g.cam.frame(d, 'medium'); await g.say('faint.1');
      d.hold(null); d.play('faint', { hold: true }); await beat(g, 0.8); impact(g, d, { sound: 'body_fall' }); g.sound('sting_comic');
      await beat(g, 1);
    });
  }),
]);
