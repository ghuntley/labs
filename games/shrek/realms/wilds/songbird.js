import lines from './lines/songbird.js';
import { P, act, ahead, back, beat, camThing, carryProp, chapter, chat, choose, cut, duet, during, film, fixed, fry, gag, go, heard, here, lie, open, prop, quip, rel, reveal, scene, scrub, sit, stand, stepTo, talk, walkTalk } from '../swamp/kit/index.js';

const FIRE = [3, 6, -6], COOK = [1.6, 6, -6.4, 1.3];
const sleepers = (g, hero) => {
  const mk = (w, m) => (hero === w ? g.hero(w, m, { control: 'none' }) : g.add(w, m));
  const s = lie(mk('shrek', 'lieA'), 'lieA', 0, 'sleep'), d = lie(mk('donkey', 'lieB'), 'lieB', 0, 'sleep');
  return { s, d };
};
const fire = g => g.emit('campfire', { at: FIRE, scale: 0.35, light: 0.4 });
const WAKE = [
  { label: 'Greet the butterflies', model: 'k_bugs', data: { kind: 'butterfly' }, up: 1.3, anim: 'wave', sound: 'twinkle', fx: 'petals' },
  { label: 'Smell the wildflowers', model: 'k_flowers', anim: 'sniff', sound: 'sniff', fx: 'petals', gone: 'keep' },
  { label: 'Gather kindling', model: 'c_firewood', anim: 'pick_up', sound: 'wood_crack', fx: 'leaves' },
];

export default chapter('songbird', lines, 'fiona bird shrek donkey', [
  scene('dawn', 'Early Morning', [2982, 2998], 'swamp-cliff/dawn', async g => {
    const f = g.hero('fiona', 'cave'); sleepers(g);
    open(g, 'morning');
    await film(g, async () => {
      f.walk('caveBy');
      await reveal(g, [10, 10, 8], [6, 8.5, 5], [-2, 7, -3], 3, { fov: 48 });
      await go(g, f, 'caveBy', { max: 2 });
      f.turn('lieA', true); g.cam.frame(f, 'medium');
      await g.say('dawn.1');
    });
    g.secret('feather', 'secret2', 'A blue feather caught in the grass', { model: 'wd_feather' });
    await g.games.collect({ items: ['wood1', 'wood2', 'wood3'], model: 'c_firewood', use: 'Gather kindling', text: 'Gather kindling for breakfast', label: 'Kindling' });
    await cut(g, 'wilds-woods/morning');
    const f2 = g.hero('fiona', 'start');
    g.music('morning');
    gag(g, [-6, 70], 'Twirl in the sunlight', () => { f2.play('spin'); g.fx('petals', { pos: f2.chest, scale: 1.5 }); }, { sound: 'twinkle', toast: 'Nobody saw that. Good.' });
    await walkTalk(g, ['t1', [2, 50]], null, { text: 'Wander into the morning woods', stops: [{ ...WAKE[0], u: 0.35 }, { ...WAKE[1], u: 0.75 }] });
  }),

  scene('duel', 'The Singing Duel', [2998, 3030], 'wilds-woods/morning', async g => {
    const f = g.hero('fiona', [3, 0, 49, 1.57]), b = fixed(g, 'bird', 'perch', { size: 2.2 });
    const eggs = prop(g, 'eggs', 'k_shape', [8.6, 1.28, 49.5], [0.16, 0.1, 0.14], { data: { shape: 'ball', color: '#a8d0e8', rough: 0.3 } });
    g.music('whimsy', { energy: 0.4 });
    g.sound('bird_song', { at: b });
    await g.reach('pond', { text: 'Follow the birdsong', r: 1.5 });
    await stepTo(g, 'pond');
    b.turn(f, true);
    const two = () => g.cam.shot({ from: [8.6, 1.8, 49.6], at: [8.5, 1.65, 46], fov: 45, on: [f, b] });
    const close = () => g.cam.shot({ from: P(g, b, -1.3, 0.4, 1.0), at: P(g, b, 0, 0.3, 0), fov: 38, on: b });
    await film(g, async () => { close(); b.play('hop'); g.sound('bird_song'); await beat(g, 1); g.cam.frame(f, 'medium'); await g.say('wander.1'); });
    await here(g, async () => {
      const rounds = [[0, 1, 0], [0, 1, 2, 1], [1, 2, 1, 2, 2]];
      for (const [i, r] of rounds.entries()) {
        two(); let sung = false;
        await duet(g, b, { rounds: [r], sound: 'bird_song', text: 'Out-sing the bluebird', showText: 'The bluebird sings…', playText: 'Sing it back!', fit: false, body: false,
          onNote: (g, k, mode) => { if (mode === 'play') { f.play('nod', { dur: 0.3 }); if (!sung) { sung = true; g.cam.frame(f, 'close'); g.say(`duel.${i + 1}`); } } } });
        if (!sung) g.say(`duel.${i + 1}`);
        close(); b.fx('inflate', 0.3 + i * 0.35); g.sound('bird_song', { rate: 1.2 + i * 0.25 }); g.sound('squeak', { rate: 1 + i * 0.3 }); await beat(g, 0.9);
      }
      g.cam.frame(f, 'close'); g.say('duel.4');
      await g.games.charge({ text: 'Hold that high note! Hold {use} and release', label: 'High note', button: 'Sing', zone: [0.75, 0.95], sound: 'chime',
        onUpdate: st => { if (st.v > 0.3 && !st.cut) { st.cut = true; close(); } b.fx('inflate', 1 + st.v * 0.8); } });
    }, { face: b, cam: two });
    await film(g, async () => {
      close(); await beat(g, 0.3);
      g.sound('bird_pop'); g.fx('feathers', { pos: P(g, b, 0, 0.2, 0), scale: 2, color: '#4a7ad0' }); g.fx('poof', { pos: P(g, b, 0, 0.2, 0) }); b.remove();
      g.music('none'); await beat(g, 1.2);
      f.emote('sheepish'); g.cam.frame(f, 'close'); await g.say('pop.1');
      f.play('wipe_face'); await beat(g, 0.8);
    });
    await g.use('nest', 'Look in the nest', { text: 'See what the bird left behind', r: 2 });
    await film(g, async () => {
      camThing(g, eggs.pos, { d: 1, el: 0.8, blend: 0 }); await beat(g, 1.2);
      g.cam.frame(f, 'medium'); await g.say('pop.2');
      f.play('pick_up'); await beat(g, 0.5); g.removeProp(eggs); f.emote('neutral');
    });
  }),

  scene('cook', 'Sunny Side Up', [3030, 3051], 'swamp-cliff/dawn', async g => {
    const f = g.hero('fiona', [0, 6, -9, 1.57]); const { s, d } = sleepers(g);
    fire(g); g.music('morning');
    await act(g, COOK, 'Fry the eggs', async () => {
      quip(g, 'cook.1');
      await fry(g, [FIRE[0], FIRE[1] + 0.6, FIRE[2]], { kind: 'egg', n: 3, size: 0.16, legs: 0.6, el: 1.0, text: 'Fry the eggs sunny side up' });
      await heard(g);
    }, { text: 'Cook an apology breakfast', stand: COOK, face: FIRE, pose: 'cook', cam: false });
    back(g);
    g.become(s, { control: 'none' });
    await here(g, () => during(g, 'dream:1-2', () => scrub(g, { strokes: 8, text: 'Nudge Donkey awake with {move}', label: 'Nudge', button: 'Nudge', sound: 'thud', body: false, world: true,
      onUpdate: st => { d.roll = st.x * 0.15; } })), { cam: { from: [3, 9.5, 2], at: [3, 6.3, -3], fov: 45 } });
    d.roll = 0;
    await film(g, async () => {
      g.cam.shot({ from: [3, 8.5, 2.5], at: [2.8, 6.8, -3], fov: 45 });
      stand(s); sit(s, null, 0, 'sit_ground'); stand(d); sit(d, null, 0, 'sit');
      await g.say('dream.3');
    });
  }),

  scene('breakfast', 'Breakfast', [3051, 3080], 'swamp-cliff/dawn', async g => {
    const s = sit(g.hero('shrek', 'lieA', { control: 'none' }), 'lieA', 0, 'sit_ground'), d = sit(g.add('donkey', 'lieB'), 'lieB', 0, 'sit');
    const f = g.add('fiona', [2.6, 6, 0.6, Math.PI]);
    const plate = prop(g, 'plate', 'wd_eggs', f.at(0, 1, 0.4), [0.5, 0.1, 0.4], { scale: 1.4 });
    const hold_ = carryProp(g, plate, f, [0, 1.0, 0.4]); f.pose('carry');
    fire(g); g.music('tender', { energy: 0.3 });
    await chat(g, 'breakfast:1-3');
    hold_(); plate.set({ pos: [1.4, 6.05, -1.2] }); f.pose(null);
    await here(g, () => during(g, 'breakfast.4', () => g.games.rhythm({ bpm: 80, beats: 8, actions: ['use'], labels: { use: 'Eat' }, sound: 'chomp', text: 'Tuck into breakfast on the beat',
      onBeat: (g, i, hit) => { if (hit) { s.play('eat', { dur: 0.7, upper: true }); plate.scale = Math.max(0.4, plate.scale - 0.05); if (i % 3 === 0) d.play('eat', { dur: 0.7 }); } } })),
      { cam: { from: [7, 8, 0.5], at: [2.6, 6.9, -1.5], fov: 48 } });
    await choose(g, 'What do you say to her?', [
      { text: 'Mumble your thanks', line: 'breakfast.5', me: 'sheepish nod', them: 'smile' },
      { text: 'Give a thumbs up, mouth full', line: 'breakfast.5', me: 'grin fist_pump', them: 'laugh', sound: 'gulp' },
    ], { with: f });
    await chat(g, 'breakfast.6');
  }),

  scene('burp', 'A Tribute to the Cook', [3080, 3106], 'wilds-woods', async g => {
    const s = g.hero('shrek', 't3'), f = g.add('fiona', rel(g, s, 1.8, 0.5)), d = g.add('donkey', rel(g, s, -1.8, -0.5));
    g.music('travel', { energy: 0.4 });
    g.secret('acorn', [-8, 26], 'A polished acorn');
    await walkTalk(g, [[3, 20]], null, { with: [f, d], text: 'Set off through the woods' });
    await g.use(null, 'Let out a mighty burp', { text: 'Breakfast is settling in' });
    await film(g, async () => {
      g.cam.frame(s, 'medium'); s.play('burp'); await beat(g, 0.4); g.sound('burp'); g.fx('breath_mist', { pos: s.eye, dir: ahead(s.yaw), scale: 2 }); g.shake(0.3);
      d.play('startle'); await beat(g, 0.8);
      await talk(g, 'burp.1');
    });
    await walkTalk(g, ['t4'], 'burp:2-4', { with: [f, d], text: 'Carry on down the trail', todo: 'ogre', spread: 4 });
    await film(g, async () => {
      g.cam.frame(f, 'medium'); f.play('burp'); await beat(g, 0.4); g.sound('burp', { rate: 1.15 }); g.fx('leaves', { pos: P(g, f, 0, 2, 0), scale: 2 }); g.fx('breath_mist', { pos: f.eye, dir: ahead(f.yaw), scale: 2 });
      await beat(g, 1);
      await talk(g, 'burp.5');
    });
    await walkTalk(g, [[-1, 0]], 'burp:6-7', { with: [f, d], text: 'Walk on with Fiona', todo: 'ogre', spread: 4 });
  }),
]);
