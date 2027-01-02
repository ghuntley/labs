import lines from './lines/duloc.js';
import { P, act, approach, beat, camThing, chapter, chase, chat, choose, crowd, during, each, face, film, gag, go, haul, heard, here, hush, mix, open, perform, prop, quip, reveal, scene, steadyOn, stepTo, swing, tagAlong, talk, walkTalk } from '../swamp/kit/index.js';
import { at, cam, toss } from './common.js';

const PI = Math.PI;
const MAZE = [[6, 71.5], [6, 68], [-6, 68], [-6, 64], [6, 64], [6, 60], [-6, 60], [-6, 56]];
const opened = g => { g.prop('gate').set({ state: 1 }); };
const WATCH = at(-3.4, 16.6, -PI / 2 + 0.2), WATCH2 = at(-3.8, 19.4, -PI / 2 - 0.3);
const boothCam = (g, k = 0) => [
  () => cam(g, [-1.6, 3.0, 18.2], [-9, 2.6, 18], 50),
  () => cam(g, [-5.2, 2.2, 16.6], [-9, 2.2, 18.4], 45),
  () => cam(g, [-5.4, 3.0, 19.8], [-9, 2.5, 17.6], 45),
  () => cam(g, [-7.4, 2.0, 18], [-3.6, 1.5, 18], 58),
][k % 4]();

// The puppets bob and sway while the show runs.
function puppets(g) {
  const p = g.prop('puppets'), home = [...p.pos]; let kick = 0, t = 0;
  const stop = g.every(dt => { t += dt; kick = Math.max(0, kick - dt * 4); p.pos = [home[0], home[1] + Math.abs(Math.sin(t * PI * 2)) * 0.06 + kick * 0.08, home[2] + Math.sin(t * PI) * 0.12]; p.rot[2] = Math.sin(t * PI) * 0.03; });
  return { kick: () => { kick = 1; }, stop: () => { stop(); p.set({ pos: home, rot: [0, p.rot[1], 0] }); } };
}
const doors = (g, v, dur = 0.8) => Promise.all([swing(g, 'boothL', v, dur, 'creak'), swing(g, 'boothR', v, dur, null)]);

export default chapter('duloc', lines, 'shrek donkey mascot villager:townsman villagerf:townswoman', [
  scene('arrive', 'There It Is', [1237, 1256], 'duloc-town', async g => {
    const s = g.hero('shrek', at(0, 122, PI)), d = g.add('donkey', at(2, 121, PI));
    open(g, 'travel');
    await film(g, () => reveal(g, [10, 4, 128], [6, 8, 118], [0, 30, 20], 3, { fov: 50, at2: [0, 60, -100] }));
    await walkTalk(g, [[1, 104]], 'arrive:1-2', { with: [d], text: 'Head for DuLoc' });
    await film(g, async () => {
      s.look([0, 120, -150]); d.look([0, 120, -150]);
      await reveal(g, [3, 1.5, 108], [3, 1.5, 107], [0, 30, -150], 2.4, { fov: 40, at2: [0, 140, -150] });
      await talk(g, 'arrive.3');
      d.look(s); d.emote('confused'); g.cam.frame(d, 'close', { with: s }); await beat(g, 1.2);
      s.look(null); await talk(g, 'arrive.4');
    });
    d.emote('neutral'); d.look(null);
  }),

  scene('lot', 'The Car Park', [1256, 1280], 'duloc-town', async g => {
    const s = g.hero('shrek', at(1, 104, PI)), d = g.add('donkey', at(2.5, 110, PI));
    const folk = crowd(g, ['villager:townsman', 'villagerf:townswoman'], [at(-6, 84, PI), at(-5, 85, PI)], { prefix: 'late' });
    const m = g.add('mascot', at(8, 80, -1.2));
    g.music('mischief', { energy: 0.4 });
    g.secret('ticket', 'secret1', 'An expired parking chit');
    gag(g, at(7, 109), 'Read the welcome sign', () => s.play('scoff'), { sound: 'knock', toast: '"Welcome to DuLoc. Loitering is frowned upon."' });
    each(folk, (a, i) => a.run([at(6, 72), ...MAZE.slice(1), at(0, 54)], { speed: 5 + i * 0.3 }).then(() => a.remove()));
    quip(g, 'lot.1'); d.follow(s, { gap: 1.5, side: 1.8 });
    g.after(2, () => quip(g, 'lot.2'));
    await g.reach(at(3, 88), { text: 'Cross the car park', r: 4 });
    await heard(g);
    s.turn(m, true); m.turn(s);
    await chat(g, 'mascot:1-2', { on: { 'mascot.2': () => m.play('startle') } });
    // The mascot bolts round the lot.
    const loop = [at(10, 90), at(-8, 90), at(-8, 76), at(10, 76)];
    g.music('chase', { energy: 0.7 });
    m.run(loop[0], { speed: 4 });
    await during(g, 'mascot.3', () => tagAlong(g, m, loop, { need: 2, speed: 3.8, text: 'Catch up with the mascot!', count: 'Nearly', anim: 'beckon', sound: 'squeak', react: 'startle' }), { delay: 1 });
    await film(g, async () => {
      cam(g, [12, 9, 78], [0, 0, 64], 55);
      m.run([MAZE[0], ...MAZE.slice(1)], { speed: 9 }).then(() => { m.run(at(0, 52)).then(() => m.remove()); });
      g.sound('squeak'); await beat(g, 2.5);
    });
    g.music('mischief', { energy: 0.4 });
    await g.reach('maze', { text: 'Follow the mascot to the rope maze', r: 3 });
    await chat(g, 'mascot.4', { before: () => { s.turn(PI, true); cam(g, [5, 5, 78], [0, 0.5, 64], 50); } });
    const how = await choose(g, 'How do you get past the queue ropes?', [
      { text: 'Wade straight through', me: 'determined flex', them: 'shock gasp', sound: 'growl', flag: ['maze', 'through'] },
      { text: 'Race Donkey through the maze', me: 'smirk beckon', them: 'grin hop', sound: 'bray', flag: ['maze', 'race'] },
    ], { with: d, id: 'maze' });
    if (how === 0) {
      await stepTo(g, at(0, 71.5, PI));
      g.world.toggle('maze', false);
      d.run([MAZE[0], ...MAZE.slice(1), at(-1.5, 55)], { speed: 8 });
      let row = 0;
      await here(g, () => g.games.tug({ text: 'Barge through the ropes! Tap {use}', label: 'Barge', button: 'Barge', sound: 'cloth', start: 0.1, pull: 0.08,
        onUpdate: (st, g, dt) => { const z = mix(71.5, 56, st.p); s.mode = 'fixed'; s.speed = Math.abs(z - s.pos[2]) / Math.max(dt, 0.01); s.pos = [0, 0, z];
          if (z < 70 - row * 4) { row++; g.sound('boing', { rate: 0.7 + row * 0.1 }); g.fx('dust', { pos: [0, 1, z] }); s.play('shove', { dur: 0.5, upper: true }); } } }),
        { pose: 'stomp', cam: () => chase(g, s, { yaw: PI, side: 4, back: 4, up: 3, ahead: 2 }) });
      s.mode = 'walk'; s.speed = 0; s.place(at(0, 56, PI)); g.world.toggle('maze', true);
    } else {
      d.run([MAZE[0], ...MAZE.slice(1), at(-1.5, 55)], { speed: 5.5 });
      for (const q of ['maze1', 'maze2', 'maze3', 'maze4']) { await g.reach(q, { text: 'Race Donkey through the maze!', r: 2.2, keep: true }); g.score(25); }
      g.ui.goal = '';
      if (d.goal) { g.toast('You beat Donkey!', 2.5); g.score(100); } else g.toast('Donkey got there first.', 2.5);
    }
  }),

  scene('gate', 'The Turnstile', [1280, 1300], 'duloc-town', async g => {
    const s = g.hero('shrek', at(0.6, 55.5, PI)), d = g.add('donkey', at(-1.4, 56, PI));
    const stile = g.prop('stile');
    g.music('mischief', { energy: 0.3 });
    await film(g, async () => {
      cam(g, [-3, 2.2, 58], [0.5, 1.2, 52.5], 50);
      stile.to({ state: 1 }, 0.8); g.sound('crank');
      await go(g, d, at(-1, 51.4), { max: 2.5, direct: true, speed: 3 }); d.turn(s);
    });
    if (g.memory.maze === 'through') g.toast('Donkey is still picking rope out of his tail.', 3);
    await act(g, at(0.6, 53.8), 'Push the turnstile', () => during(g, 'gate.1', () => g.games.tug({ text: 'Force the turnstile! Tap {use}', label: 'Shove', button: 'Shove', sound: 'creak', start: 0.2, pull: 0.15,
      onUpdate: st => { stile.state = 1 + st.p * 0.5 + Math.sin(st.t * 30) * 0.02; } })),
      { text: 'Get through the turnstile', stand: at(0.6, 53.9, PI), face: at(0.6, 50), pose: 'push', cam: { from: [-2.6, 2.6, 57.5], at: [0.8, 1.3, 53], fov: 50 } });
    await film(g, async () => {
      cam(g, [-2.5, 2.5, 44], [0, 2, 51], 55);
      g.sound('clang'); g.sound('lock_break'); g.fx('sparks', { pos: [1.2, 1, 52.5], scale: 1.5 }); g.shake(0.4);
      stile.to({ state: 6 }, 1.2, 'out');
      swing(g, 'gate', 1, 1.4, 'gate');
      d.walk(at(-1.8, 45), { speed: 3, direct: true });
      await go(g, s, at(0.6, 46), { max: 4, direct: true, speed: 3 });
    });
    await approach(g, s, d, 2.4);
    await chat(g, 'gate.2', { turn: true });
  }),

  scene('booth', 'Welcome to DuLoc', [1300, 1370], 'duloc-town', async g => {
    opened(g);
    const s = g.hero('shrek', at(0.6, 46, PI)), d = g.add('donkey', at(-1.6, 46.5, PI));
    g.music('none'); g.ambience('none');
    g.secret('key', 'secret2', 'A wind-up key for a puppet');
    await film(g, () => reveal(g, [4, 3, 50], [2, 6, 44], [0, 6, 0], 2.6, { fov: 55 }));
    await walkTalk(g, [[2, 28]], 'empty:1-2', { with: [d], text: 'Look around the empty town' });
    d.run('lever', { speed: 6 }).then(() => d.turn(g.prop('lever')));
    quip(g, 'empty.3');
    await g.reach('booth', { text: 'See what Donkey has found', r: 2.5 });
    await heard(g);
    await g.use(g.prop('lever'), 'Pull the lever', { text: 'Pull the lever on the information booth', r: 3, anim: 'pull_lever' });
    swing(g, 'lever', 1, 0.4, 'lever');
    await film(g, async () => {
      s.place(WATCH); d.place(WATCH2); boothCam(g, 0);
      g.sound('bell'); g.sound('crank'); await doors(g, 1, 1.2);
    });
    const show = puppets(g); d.pose('dance'); s.emote('bored'); s.pose('arms_crossed');
    g.music('duloc', { energy: 0.8 });
    // Donkey can't help dancing along.
    g.become(d);
    await here(g, () => perform(g, 'song:1-3', { music: 'duloc', text: 'Dance along with the puppets!', actions: ['hit', 'use', 'jump'], labels: { hit: 'Prance', use: 'Nod', jump: 'Hop' }, moves: ['hop', 'nod', 'bray', 'buck'], sound: 'bell',
      on: { 'song.2': () => boothCam(g, 1), 'song.3': () => boothCam(g, 3) },
      onBeat: (g, i, hit) => { if (hit) { show.kick(); if (i % 4 === 0) g.fx('notes', { pos: [-8.5, 3, 18] }); } } }), { cam: () => boothCam(g, 0) });
    // Shrek endures the rest.
    g.become(s);
    await here(g, () => during(g, 'song:4-5', () => hush(g, { dur: 10, text: 'Endure the puppets. Hold {use} to keep a straight face', label: 'Irritation', airLabel: 'Patience', button: 'Endure', body: false, world: true, spikeSound: 'cymbal', burstSound: 'growl',
      onSpike: () => { show.kick(); s.emote('annoyed'); g.fx('notes', { pos: [-8.5, 2.8, 17] }); },
      onBurst: () => { s.play('facepalm'); d.play('startle'); },
      onUpdate: st => { if (!s.act) s.emote(st.v > 0.6 ? 'angry' : 'bored'); } }), { on: { 'song.5': () => g.cam.frame(s, 'medium', { angle: -0.4 }) } }),
      { cam: () => cam(g, [-1.2, 2.8, 13.2], [-7, 2.2, 18], 52) });
    await here(g, async () => {
      const w = g.say('song.6');
      await steadyOn(g, { dur: 5, fit: false, text: 'Smile for your portrait! Hold {use} to force a grin', label: 'Smile', goalLabel: 'Portrait', button: 'Grin', good: 'grin', bad: 'annoyed' });
      await w;
      g.flash(1); g.sound('camera_flash'); g.fx('flash', { pos: [-8, 4.5, 18], scale: 2 });
      await beat(g, 0.6);
    }, { cam: () => cam(g, [-7.4, 2.2, 18], [-3.6, 1.5, 18], 58) });
    show.stop(); d.pose(null); s.pose(null); s.emote('neutral'); g.music('none');
    await film(g, async () => {
      boothCam(g, 0); doors(g, 0, 0.8); swing(g, 'lever', 0, 0.4, null);
      const photo = prop(g, 'photo', 'dl_photo', [-7.6, 1.0, 18], [0.5, 0.6, 0.01], { yaw: PI / 2 });
      g.sound('page'); await photo.to({ pos: [-7.2, 1.2, 18] }, 0.6, 'out');
      camThing(g, P(g, photo, 0, 0.3, 0), { d: 1.3, yaw: PI / 2, el: 0.1, blend: 0 }); await beat(g, 1);
      face(s, d); await talk(g, 'again.1');
      d.run('lever', { speed: 5 });
      await talk(g, 'again.2');
    });
    await g.use(d, 'Stop Donkey', { text: 'Stop Donkey pulling the lever again!', r: 3 });
    await haul(g, d, [at(-1, 12)], { text: 'Drag Donkey away from the lever! Tap {use}', label: 'Away', button: 'Drag', other: 'struggle', sound: 'bray' });
  }),

  scene('hunt', 'Where Is Everybody?', [1370, 1377], 'duloc-town', async g => {
    opened(g);
    const s = g.hero('shrek', at(-1, 12, PI)), d = g.add('donkey', at(-2.5, 13.5, PI));
    d.follow(s, { gap: 1.5, side: -1.8 });
    g.music('sneaky', { energy: 0.3 }); g.ambience('none');
    gag(g, at(4.5, -7), 'Trample the perfect lawn', () => { s.play('stomp_once'); g.fx('petals', { pos: [4, 0.4, -7.5], scale: 1.5 }); }, { sound: 'step_heavy', toast: '"Keep off the grass." Too late.' });
    await g.tasks({
      door: { at: at(-14, -15), label: 'Knock on the door', anim: 'punch', do: async () => { g.sound('knock'); g.sound('knock', { rate: 0.9 }); await beat(g, 0.6); s.play('shrug'); await g.say('hunt.1'); } },
      shop: { at: 'shop', label: 'Look at the souvenirs', anim: 'look_around', do: async () => {
        await g.say('hunt.2');
        await choose(g, 'A whole stall of little Farquaads.', [
          { text: 'Flick one off the shelf', flag: ['doll', 'flicked'], me: 'smirk swat', them: 'laugh', sound: 'bonk', do: () => toss(g, 'dl_doll', [12.5, 1.3, 0], [6, 0, 4], { h: 3, dur: 0.8, keep: true }) },
          { text: 'Pocket one for Donkey', flag: ['doll', 'kept'], me: 'sheepish take', them: 'grin hop', sound: 'pickup', toast: 'Donkey now owns a tiny Lord Farquaad.' },
        ], { with: d, id: 'doll' });
      } },
      hedge: { at: at(-11, -27), label: 'Peer behind the topiary', anim: 'look_around', do: async () => { g.fx('leaves', { pos: [-12.5, 1.5, -29] }); g.sound('cloth'); g.toast('Nobody. Just a very well-trimmed hedge.', 3); await beat(g, 1); } },
    }, { text: 'Search for the missing townspeople', label: 'Searched' });
    g.sound('trumpet', { pos: [16, 3, -34] }); g.sound('cheer', { pos: [16, 3, -34], vol: 0.6 });
    await chat(g, 'hunt.3', { before: () => { s.turn('tunnel', true); s.play('point'); } });
    g.music('fanfare', { energy: 0.5 });
    await walkTalk(g, ['tunnel'], null, { with: [d], text: 'Follow the sound of trumpets', walk: false });
    await film(g, async () => { cam(g, [4, 3, -30], [16, 3, -34], 50); g.sound('cheer'); s.walk(at(15, -34)); d.walk(at(15, -35.5)); await beat(g, 1.5); await g.fadeOut(0.6); });
  }),
]);
