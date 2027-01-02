import lines from './lines/supper.js';
import { G, act, approach, beat, carryProp, chapter, chat, choose, crank, dip, during, each, face, film, gag, heading, here, lie, open, press, prop, reveal, roundUp, scene, stand, steadyOn, steps, talk, walkTalk } from '../swamp/kit/index.js';
import { DULOC, MILL, cam, goInside, onLog, spit, vista } from './common.js';

const fireCam = g => cam(g, [2.4, 14.2, 3.6], [2, 13.4, -0.8], 46, { on: [g.actor('shrek'), g.actor('fiona')] });
const sideCam = g => cam(g, [5.6, 14, 3.2], [1.8, 13.3, 0.2], 46);

export default chapter('supper', lines, 'shrek fiona donkey critter:rat', [
  scene('view', 'Your Future Awaits', [3440, 3454], 'duloc-mill', async g => {
    const s = g.hero('shrek', [7, -7]), f = g.add('fiona', [9.2, -7.5]), d = g.add('donkey', [5, -6]);
    each([s, f, d], a => a.turn('view', true));
    open(g, 'travel');
    g.secret('cog', 'secret1', 'A wooden cog from the old mill');
    await film(g, async () => {
      each([s, f, d], a => a.turn(MILL.castle));
      const w = g.say('view.1', { vo: true }); await vista(g, 3.2); await w;
      await talk(g, 'view.2', { turn: true });
    });
    await approach(g, s, d, 2.2);
    let w;
    await film(g, async () => { g.cam.cover([s, d], { yaw: heading(s.pos, d.pos) + 1.5, body: 4 }); w = g.say('view.3'); await g.until(() => !g.line || g.line.t > g.line.dur * 0.7, 10); });
    await press(g, 'Swat Donkey before he finishes!', { action: 'hit', window: 3 });
    s.play('swat'); await beat(g, 0.25); g.sound('smack'); g.fx('bonk', { pos: d.eye }); d.play('hit_big');
    await w; await beat(g, 0.5);
  }),

  scene('stall', 'Poor Donkey', [3454, 3479], 'duloc-mill', async g => {
    const s = g.hero('shrek', [6, -10]), f = g.add('fiona', [8.4, -10]), d = g.add('donkey', [5, -7]);
    face(s, f); d.turn(f, true);
    g.music('courtship', { energy: 0.3 });
    await chat(g, 'stall.1', { turn: true, before: () => s.play('scratch') });
    await walkTalk(g, [[10, -4]], 'stall.2', { with: [f, d], text: 'Head on toward DuLoc' });
    await approach(g, f, d, 2);
    await chat(g, 'stall:3-4', { turn: true, on: { 'stall.4': () => d.play('hop') } });
    // Examine the "patient".
    await steps(g, [
      { at: G(g, d, -2, 1), label: 'Check Donkey\'s ears', lines: 'stall.5', anim: 'use', sound: 'squeak', fx: null, r: 2, do: () => { d.play('shake_ears'); } },
      { at: [7, 3], label: 'Have him walk a straight line', lines: null, anim: 'beckon', sound: 'hoof', fx: 'dust', r: 2, do: () => { d.walk([8.5, 2], { speed: 2 }); } },
    ], { text: 'Play along and examine Donkey', spill: true });
    await approach(g, s, d, 2.4);
    await chat(g, 'stall.6', { turn: true });
  }),

  scene('gather', 'Catching Supper', [3479, 3500], 'duloc-mill', async g => {
    const s = g.hero('shrek', [8, 2]), f = g.add('fiona', [10, 0]), d = g.add('donkey', [9, 4]);
    each([s, f], a => a.turn(d, true)); d.turn(s, true);
    const rats = [0, 1, 2, 3].map(i => g.add('critter:rat', [[14, 6], [16, 2], [13, -3], [18, 8]][i], { id: 'rat' + i, size: 2.6, solid: false }));
    g.music('whimsy', { energy: 0.5 });
    await chat(g, 'sick:1-3', { on: { 'sick.1': () => { d.play('neck_twist', { dur: 3 }); }, 'sick.2': () => { s.play('fist_pump'); }, 'sick.3': () => { g.cam.frame(f, 'medium', { angle: -0.6 }); }, 'sick.3+': () => { f.turn(null); f.run([-4, 12]); } } });
    lie(d, null, 0, 'lie');
    await during(g, 'sick.4', () => roundUp(g, rats, { need: 3, text: 'Catch ditch rats for supper', label: 'Ditch rats', around: [15, 3], range: 9, speed: DULOC.ratMps, sound: 'squeak', anim: 'grab' }), { delay: 1.5, tail: 8 });
    // Fiona's turn.
    await dip(g, () => { f.stop(); f.place([4, 10]); g.become(f); s.place([3.5, 4]); s.turn(MILL.fire, true); });
    await g.games.collect({ items: [[-1, 11], [8, 13], [11, 8]], model: 'dl_wood', size: [0.5, 0.3, 0.8], use: 'Gather firewood', label: 'Firewood', text: 'Gather firewood for the camp' });
    await g.use([2, 4], 'Lay the fire', { text: 'Bring the firewood to camp', r: 2.5, anim: 'put_down' });
    await film(g, async () => {
      g.light('sunset', { sun: { elevation: 7, azimuth: 110 } }, 3);
      g.sound('ignite'); g.emit('campfire', { pos: [2, 12.15, 2] }); g.fx('embers_burst', { pos: [2, 12.5, 2] });
      await reveal(g, [14, 15, 14], [10, 16, 10], [0, 14, 0], 3, { fov: 50 });
    });
  }),

  scene('meal', 'Ditch Rat on a Spit', [3500, 3560], 'duloc-mill/sunset', async g => {
    const s = g.hero('shrek', [3.8, 3.2]), f = onLog(g.add('fiona', 'seatB'), 'seatB'), d = lie(g.add('donkey', 'nap'), 'nap', 0, 'lie');
    const sp = spit(g); d.emote('sleep');
    g.music('tender', { energy: 0.4 });
    gag(g, 'nap', 'Check on the patient', () => { d.play('whimper'); g.sound('snore'); }, { toast: 'Donkey is making a remarkable recovery.' });
    await act(g, [3.6, 2.6], 'Turn the spit', () => crank(g, { turns: 3, text: 'Turn the spit! Circle with {move}', label: 'Roasting', button: 'Turn', sound: 'sizzle', world: true, body: 'work',
      onUpdate: st => { sp.rot[0] = st.shown; }, onTurn: () => g.fx('smoke_puff', { pos: MILL.spit, scale: 0.6 }) }),
      { text: 'Roast supper over the fire', stand: [4.1, 2.4], face: MILL.fire, cam: { from: [0.5, 14, 5.8], at: [2.8, 13.3, 2], fov: 48 } });
    await dip(g, () => { onLog(s, 'seatA'); g.control = 'none'; fireCam(g); });
    const food = [s, f].map((a, i) => { const k = prop(g, 'sk' + i, 'dl_skewer', a.pos, [0.2, 0.2, 1]); carryProp(g, k, a, [0.25, i ? 1.15 : 1.3, i ? 0.4 : 0.75]); return k; });
    await here(g, () => during(g, 'meal:1-2', () => g.games.rhythm({ bpm: 72, beats: 8, actions: ['use'], labels: { use: 'Eat' }, sound: 'chomp', text: 'Enjoy supper together',
      onBeat: (g, i, hit) => { if (hit) (i % 2 ? s : f).play('eat', { dur: 0.8, upper: true }); } })), { cam: () => fireCam(g) });
    await choose(g, 'One skewer left on the spit.', [
      { text: 'Keep it for yourself', me: 'grin eat', them: 'brow laugh', sound: 'chomp', flag: ['supper', 'kept'] },
      { text: 'Offer it to Fiona', me: 'sheepish give', them: 'love nod', sound: 'chime', flag: ['supper', 'shared'] },
    ], { with: f, id: 'skewer' });
    await chat(g, 'meal.3');
    await chat(g, 'invite.1', { shots: ['medium'] });
    // Tend the fire while working up to the invitation.
    await here(g, () => during(g, 'invite.2', () => steadyOn(g, { dur: 7, text: 'Keep the fire glowing. Hold {use} to fan it', label: 'Flame', goalLabel: 'Warmth', button: 'Fan', good: 'smile', bad: 'sheepish',
      onUpdate: st => { if (Math.floor(st.t) !== st.k) { st.k = Math.floor(st.t); if (st.inside) g.fx('embers_burst', { pos: [2, 12.6, 2], scale: 0.5 }); } if (st.inside && !s.act) s.play('wave', { dur: 1 }); } })),
      { cam: () => sideCam(g) });
    g.control = 'none';
    await chat(g, 'invite.3', { after: async () => { s.emote('smile'); f.emote('smile'); await g.cam.shot({ from: [2, 14, 8], at: [2, 13.5, -1], to: { from: [2, 16, 13] }, fov: 45, dur: 3 }); } });
    food.forEach(k => k.show(false));
  }),

  scene('almost', 'Will You...', [3560, 3583], 'duloc-mill/sunset', async g => {
    const s = onLog(g.hero('shrek', 'seatA', { control: 'none' }), 'seatA'), f = onLog(g.add('fiona', 'seatB'), 'seatB');
    lie(g.add('donkey', 'nap'), 'nap', 0, 'sleep'); spit(g);
    const k = prop(g, 'sk', 'dl_skewer', f.pos, [0.2, 0.2, 1]); carryProp(g, k, f, [0.25, 1.15, 0.4]);
    g.music('tender', { energy: 0.5 });
    fireCam(g);
    if (g.memory.supper === 'shared') { f.emote('love'); g.toast('Sharing that last skewer has steadied your nerves.', 3); }
    await g.use(null, 'Say something to Fiona');
    await chat(g, 'almost:1-2', { shots: ['medium', 'close'] });
    await here(g, () => during(g, 'almost.3', () => g.games.balance({ dur: 4, drift: g.memory.supper === 'shared' ? 0.9 : 1.3, text: 'Hold your nerve with {move}', label: 'Nerve', goalLabel: 'Courage',
      onUpdate: st => { s.emote(Math.abs(st.x) > 0.5 ? 'worried' : 'determined'); if (Math.floor(st.t * 1.5) !== st.k) { st.k = Math.floor(st.t * 1.5); g.sound('heartbeat', { vol: 0.6 }); } } })),
      { cam: () => g.cam.frame(s, 'close', { with: f }) });
    s.emote('neutral'); g.control = 'none';
    await chat(g, 'almost.4', { before: () => { g.sound('cricket'); }, after: async () => { f.emote('confused'); g.cam.frame(f, 'close', { with: s }); await beat(g, 1.2); } });
  }),

  scene('sunset', 'Sunset', [3583, 3617], 'duloc-mill/sunset', async g => {
    const s = onLog(g.add('shrek', 'seatA'), 'seatA'), f = onLog(g.hero('fiona', 'seatB', { control: 'none' }), 'seatB'), d = g.add('donkey', [5.5, 2.5]);
    d.turn(f, true); spit(g);
    g.music('tender', { energy: 0.4 });
    await film(g, async () => {
      cam(g, [0, 14.5, 7], [3, 13.5, -2], 50);
      await g.say('sunset.1');
      g.music('suspense'); g.sound('sting_shock');
      stand(f, [3.4, 0.4]); f.turn(MILL.castle, true);
      await talk(g, 'sunset.2');
    });
    g.control = 'walk';
    // Edge toward the mill while Donkey guesses.
    await walkTalk(g, [[10, -6], [4, -12]], 'sunset:3-4', { with: [d], text: 'Edge away before the sun goes down' });
    await walkTalk(g, [[-2, -3]], 'sunset.5', { with: [d], text: 'Hurry to the windmill' });
    await g.reach('door', { text: 'Hurry to the windmill', r: 2 });
    d.follow(null);
    await film(g, async () => {
      stand(s, [0.2, 0.6]); s.turn(f, true); f.turn(s, true);
      cam(g, [-1, 13.8, 3.5], [-3, 13.4, -1], 48);
      await talk(g, 'sunset:6-7', { shots: ['medium', 'close'] });
      g.music('longing');
      await goInside(g, f);
    });
  }),

  scene('nudge', 'Instincts', [3617, 3670], 'duloc-mill/sunset', async g => {
    const s = g.hero('shrek', [0.2, 0.6]), d = g.add('donkey', [-1.5, 1.5]);
    s.turn('door', true); d.turn(s, true); spit(g);
    g.music('longing', { energy: 0.3 });
    g.secret('seed', 'secret2', 'A handful of sunflower seeds');
    await chat(g, 'nudge:1-2', { turn: true });
    await walkTalk(g, [[8, 8], [14, 2]], 'nudge:3-4', { with: [d], text: 'Walk it off' });
    await walkTalk(g, [[8, -8], [1, -6]], 'nudge.5', { with: [d], text: 'Donkey steers you back toward the mill' });
    await walkTalk(g, [[-1, 6]], 'nudge.6', { with: [d], text: 'Pace around the camp' });
    await approach(g, s, d, 2.5);
    await chat(g, 'nudge:7-9', { turn: true, shots: ['close', 'medium', 'close'] });
    g.music('sorrow', { energy: 0.3 });
    await walkTalk(g, [[-6, 8], [-14, 14]], 'nudge:10-11', { text: 'Go and fetch more firewood', on: { 'nudge.10': () => d.turn(s) } });
    await film(g, async () => {
      g.light('moonlit', { sun: { elevation: 35, azimuth: 60, intensity: 1.1 }, ambient: 1.0 }, 3);
      s.walk([-22, 22], { speed: 1.5 });
      await reveal(g, [10, 16, 20], [14, 19, 26], [-4, 15, 0], 3.5, { fov: 50 });
    });
  }),
]);
