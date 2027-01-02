import lines from './lines/apology.js';
import { G, act, approach, beat, chapter, chat, choose, dip, during, face, film, gag, glide, go, here, hold, impact, meet, mount, open, prop, pursue, run, scene, steps, swing, talk, walkTalk } from './kit/index.js';

export default chapter('apology', lines, 'shrek donkey dragon', [
  scene('wall', 'Half a Swamp', [4309, 4357], 'swamp-home/wall', async g => {
    const s = g.hero('shrek', 'door'), d = g.add('donkey', 'wallE'); d.hold('branch');
    open(g, 'mischief'); g.sound('thud'); g.sound('wood_crack');
    await g.reach('tugA', { text: 'See who is making that racket', r: 3 });
    await chat(g, 'wall:1-2', { turn: true });
    const stones = [[-8, 3], [6, 3], [-4, -1], [9, -2]];
    const stone = { model: 'k_rock', size: [0.6, 0.5, 0.6], anim: 'kick', sound: 'thud', fx: 'dust', gone: 'fly' };
    await steps(g, [
      { ...stone, at: stones[0], label: 'Kick a stone back', lines: 'wall.3' },
      { ...stone, at: stones[1], label: 'Boot another over the wall', lines: 'wall.4', anim: 'shove' },
      { ...stone, at: stones[2], label: 'Toss the rubble away', lines: 'wall.5', anim: 'throw' },
      { ...stone, at: stones[3], label: 'Pick up the rock that looks like you', lines: 'wall.6', anim: 'pick_up', gone: 'take' },
    ], { text: 'Clear Donkey\'s stones off your half' });
    await g.reach('tugA', { text: 'Go back to Donkey', r: 2.5 });
    await dip(g, () => { s.place('tugA'); d.place('tugB'); d.hold(null); }, 0.2);
    const br = prop(g, 'branch', 'sw_branch', [-1.5, 1.1, 8], [0.3, 0.3, 3]);
    s.mode = d.mode = 'fixed'; d.pose('tug');
    await during(g, 'tug:1-4', () => here(g, () => g.games.tug({ text: 'Tug the branch! Tap {use}', label: 'My swamp!', button: 'Tug', pull: 0.22, sound: 'creak', onUpdate: st => {
      const z = 8 - (st.p - 0.5) * 1.6; br.pos = [-1.5, 1.1, z]; s.pos = [-1.5, 0, z - 1.7]; d.pos = [-1.5, 0, z + 1.8]; } }), { pose: 'tug', cam: { from: [3.2, 1.9, 8], at: [-1.5, 1.2, 8], fov: 45 } }));
    s.mode = d.mode = 'walk'; d.pose(null);
    await film(g, async () => { br.to({ pos: [-1.5, 0.1, 9] }, 0.4, 'in'); d.play('stagger'); await talk(g, 'tug.5'); });
  }),

  scene('listen', 'My Turn', [4357, 4392], 'swamp-home/wall', async g => {
    const d = g.hero('donkey', 'tugB'), s = g.add('shrek', 'tugA');
    g.music('mischief', { energy: 0.3 });
    await pursue(g, s, [[-6, 2], [-9, 12], [-3, 15], [-10, 8], [-6, 4]], 'listen:1-5', { text: 'Go after Shrek and make him listen', speed: 3.2 });
    await approach(g, d, s, 2.6);
    await chat(g, 'listen:6-', { after: async () => {
      g.cam.shot({ from: [-8, 2.5, 6], at: [-16, 1.5, 0], fov: 50 });
      await swing(g, 'outdoor', 1, 0.3); await run(g, s, 'outIn', { max: 4 }); s.show(false); await swing(g, 'outdoor', 0, 0.25, 'door_slam'); g.shake(0.3);
    } });
  }),

  scene('sorry', 'Friends', [4392, 4456], 'swamp-home/wall', async g => {
    const d = g.hero('donkey', [-9, 3]), s = g.add('shrek', 'outIn'); s.show(false);
    g.music('none');
    const cam = { from: [-11.5, 1.8, 3.6], at: [-14.6, 1.3, 0.5], fov: 45 };
    await act(g, 'outhouse', 'Shout through the door', () => during(g, 'door:1-2', () => g.games.tug({ text: 'Hammer on the door! Tap {use}', label: 'Listen to me!', button: 'Knock', sound: 'knock', pull: 0.15, onUpdate: st => { if (!d.act && st.p > 0.1) d.play('headbutt', { dur: 0.6 }); } })),
      { text: 'Talk to Shrek through the outhouse door', stand: G(g, 'outhouse', 1, 0.3), face: 'outIn', cam });
    await steps(g, [
      { at: 'outSide', label: 'Plead through the wall', lines: 'door.3', anim: 'headbutt', sound: 'knock', fx: 'dust', r: 2 },
      { at: G(g, 'outhouse', 1.2, 0.3), label: 'Listen at the door', lines: 'door.4', anim: 'sniff', sound: 'creak', fx: null, r: 2 },
    ], { text: 'Keep talking to Shrek' });
    await here(g, async () => {
      await choose(g, 'Careful. You promised to keep her secret.', [
        { text: 'Blurt out an excuse', line: 'door.5', me: 'worried shake_ears', sound: 'squeak' },
        { text: 'Bite your tongue', line: 'door.5', me: 'sheepish shake_head', sound: 'cricket' },
      ], { talk: { cam: false } });
    }, { face: 'outIn', cam });
    await film(g, async () => { s.show(true); await swing(g, 'outdoor', 1, 0.8, 'creak'); await go(g, s, 'outFront', { direct: true }); d.place(G(g, 'outFront', 2.6, 0.6)); face(s, d); });
    g.become(s);
    await chat(g, 'out', { on: { 'out.2': () => d.turn(d.yaw + 2.5) } });
    await chat(g, 'sorry.1');
    d.play('shake_head');
    await here(g, () => hold(g, 'Swallow your pride', { hold: 1.8 }), { cam: () => g.cam.frame(s, 'close') });
    g.music('tender');
    await chat(g, 'sorry:2-', { on: { 'sorry.4': () => { d.turn(s); }, 'sorry.6': () => { s.emote('smile'); d.emote('grin'); } } });
  }),

  scene('ride', 'A Way to the Wedding', [4456, 4496], 'swamp-home/wall', async g => {
    const s = g.hero('shrek', [-6, 12]), d = meet(g, s, g.add('donkey', [-6, 12]), 2.6);
    g.music('resolve');
    g.secret('twig', [-10, 14], 'A twig from the Great Wall of Donkey');
    gag(g, [6, 11], 'Kick over the wall', () => { s.play('kick'); g.fx('leaves', { pos: [6, 0.5, 9.5], scale: 2 }); }, { sound: 'wood_crack', toast: 'Border dispute resolved.' });
    await walkTalk(g, [[-2, 4], [-4, 11]], 'late:1-2', { with: [d], text: 'Ask Donkey about Fiona' });
    await chat(g, 'late:3-', { turn: true });
    g.become(d);
    await here(g, () => g.games.charge({ text: 'Hold {use} and let go for a piercing whistle', label: 'Whistle', button: 'Whistle', onUpdate: st => d.emote(st.v > 0.2 ? 'pucker' : 'grin') }), { zoom: 0.8 });
    d.emote('neutral'); g.become(s);
    const dr = g.add('dragon', [30, 40, 60], { mode: 'fixed', pose: 'fly' });
    await film(g, async () => {
      g.sound('whistle'); await beat(g, 0.8); g.sound('dragon_roar'); g.sound('wings'); g.music('flight');
      g.cam.shot({ from: [-10, 1.5, 8], at: dr, fov: 55 });
      await glide(g, dr, [[30, 40, 60], [15, 20, 40], [6, 6, 28], [4, 0, 25]], 3.5, { ease: 'out', stay: true });
      dr.turn(s, true); dr.pose(null); dr.play('touchdown'); impact(g, dr, { sound: 'land_heavy', scale: 4, shake: 0.7 });
      await talk(g, 'ride:1-4', { on: { 'ride.3': () => s.play('noogie') } });
      await talk(g, 'ride.5');
    });
    await g.use(G(g, dr, -4, -6), 'Climb aboard', { text: 'Climb onto Dragon', r: 4 });
    await film(g, async () => {
      mount(s, dr); mount(d, dr, { socket: 'seat2', at: [0, 5.4, 1.5] });
      dr.pose('fly'); dr.play('takeoff'); g.sound('wings');
      g.cam.shot({ from: [-12, 3, 6], at: dr, fov: 55 });
      await glide(g, dr, [[4, 0, 25], [8, 10, 30], [20, 30, 50], [40, 60, 90]], 4, { ease: 'in', stay: true });
      await g.fadeOut(0.6);
    });
  }),
]);
