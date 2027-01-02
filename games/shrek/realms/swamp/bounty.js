import lines from './lines/bounty.js';
import { G, P, beat, burst, camGroup, chapter, chat, crowd, during, each, film, fixed, glide, here, hush, impact, open, quip, rel, roar, roarAt, scatter, scene, steps, talk } from './kit/index.js';

function sale(g) {
  const c = g.add('captain', 'captain');
  const guards = crowd(g, 'guard', ['g0', 'g1', 'g2', 'g3', 'g4', 'g5'], { ids: ['g0', 'g1', 'g2', 'g3', 'g4', 'g5'], held: 'spear', pose: 'guard_pose' });
  fixed(g, 'bear:baby', 'cage0', { id: 'baby' }); fixed(g, 'pig:straw', 'cage1', { id: 'caged1' }); fixed(g, 'dwarf', 'cage2', { id: 'caged2' }); fixed(g, 'wolf', 'cage3', { id: 'caged3' });
  return { c, guards };
}

export default chapter('bounty', lines, 'donkey oldwoman captain guard witch bear:baby pinocchio geppetto peterpan pig:bricks fairy:pixie shrek', [
  scene('queue', 'For Sale', [323, 364], 'swamp-woods/sale', async g => {
    const { c, guards } = sale(g);
    const d = g.hero('donkey', [-1, 70], { kit: 'stroll' }); d.turn('q2', true);
    const w = g.add('oldwoman', rel(g, d, 1.3, 0.3));
    const witch = g.add('witch', 'buyer'), pig = g.add('pig:bricks', 'q1', { id: 'pig0' }), gep = g.add('geppetto', 'q0'), pin = g.add('pinocchio', rel(g, 'q0', 1, 0));
    open(g, 'mischief');
    g.secret('coin', 'secret1', 'A dropped bounty coin');
    guards[0].pose(null); guards[0].walk(rel(g, witch, -1.2, 0));
    w.follow(d, { gap: 1.5, side: 1.2 });
    // shuffle along the queue while the sale goes on ahead
    await steps(g, [
      { at: [-4.5, 65], label: 'Peek in the cage', lines: 'sale:1-2', text: 'Join the queue at the bounty sale', anim: 'look_around', sound: 'squeak', fx: null, do: () => g.actor('caged1').play('wave') },
      { at: [6.5, 63.5], label: 'Look at the caged dwarf', lines: 'sale:3-', text: 'Look around the bounty sale', anim: 'sniff', sound: 'chain_rattle', fx: null, do: () => g.actor('caged2').play('wave') },
      { at: 'q3', label: 'Beg for another chance', lines: null, text: 'Get back in line' },
    ], { on: { 'sale.2+': () => { g.sound('wood_crack'); g.fx('splinters', { pos: witch.chest }); }, 'sale.3': () => { g.sound('coins'); witch.walk('g2'); } } });
    w.follow(null);
    await during(g, 'plead', () => here(g, () => g.games.tug({ text: 'Dig your hooves in! Tap {use}', label: 'Resist', button: 'Resist', sound: 'hoof', onUpdate: st => { d.emote('worried'); if (Math.floor(st.t * 2) !== st.k) { st.k = Math.floor(st.t * 2); w.play('yank', { dur: 0.6 }); } } }), { with: w, pose: 'pull' }), { on: { 'plead.2': () => w.play('yank') } });
    d.emote('neutral');
    w.follow(d, { gap: 1.5, side: 1.2 });
    await g.reach(G(g, 'q1', 1.8, 1.5), 'Shuffle forward in the queue');
    await during(g, 'queue', () => here(g, () => g.games.steady({ dur: 8, text: 'Act like an ordinary donkey. Hold {use} to keep your cool', label: 'Cool', goalLabel: 'Convincing', button: 'Stay cool', onUpdate: st => { d.emote(st.inside ? 'bored' : 'worried'); if (!st.inside && !d.act) d.play('shake_ears'); } }), { with: pig }));
    d.emote('neutral');
    gep.walk('buyer'); pin.walk(rel(g, 'buyer', 1.1, 0));
    await g.reach('q0', 'Move up to the table');
    await chat(g, 'puppet', { on: {
      'puppet.3+': async () => { g.sound('nose_grow'); await g.tween(0.8, u => pin.fx('nose', u)); },
      'puppet.4': () => g.sound('coins'),
      'puppet.5': () => { guards[1].pose(null); guards[1].walk('g3'); pin.run('g3'); },
    } });
  }),

  scene('hush', 'Keep Quiet', [364, 400], 'swamp-woods/sale', async g => {
    const { c, guards } = sale(g);
    const d = g.hero('donkey', G(g, 'buyer', -0.6, 0.6, Math.PI)), w = g.add('oldwoman', 'seller');
    g.music('suspense');
    await chat(g, 'table:1-2');
    await during(g, ['table:3-', 'hush'], () => here(g, () => hush(g, { dur: 14, world: true, text: 'Hold {use} to keep your mouth shut. Let go to breathe.', label: 'Urge to talk', button: 'Hush', spikeSound: 'slap', burstSound: 'squeak',
      onUpdate: s => { d.emote(s.on ? 'effort' : 'worried'); d.fx('inflate', s.v * 0.5); }, onSpike: () => w.play('yank'), onBurst: () => d.play('shake_ears') }), { with: w }));
    d.emote('neutral'); d.fx('inflate', 0);
    await film(g, async () => {
      w.play('stomp_once'); impact(g, d, { sound: 'thud' }); d.play('rear');
      await talk(g, ['slip.1', 'fraud'], { on: { 'fraud.4': () => { each(guards.slice(0, 2), a => { a.pose(null); a.run([14, 62]); }); w.run([14, 62]); } } });
    });
  }),

  scene('fly', 'A Flying Donkey', [400, 442], 'swamp-woods/sale', async g => {
    const { c, guards } = sale(g);
    const d = g.hero('donkey', G(g, 'buyer', 0, 2, Math.PI)), pan = g.add('peterpan', [-4, 57]);
    const fairy = fixed(g, 'fairy:pixie', [-3.5, 2.2, 56.5]);
    g.music('whimsy');
    await film(g, async () => {
      camGroup(g, [d, pan], { yaw: 1.0 });
      await glide(g, fairy, [fairy.pos, [-2, 3, 56], P(g, d, 0, 2.2, 0)], 1.2);
      burst(g, 'fairy_dust', d, 'twinkle', { up: 1.5, scale: 2 }); d.fx('sparkle', 1);
      d.mode = 'fixed'; d.pose('hover_flap'); await d.walk(P(g, d, 0, 2.5, 0), { speed: 2 });
      await talk(g, 'fly');
    });
    g.emit('sparkles', { actor: d, up: 0.8 });
    // While Donkey shows off, the guards drift round behind him and leave the way to the trees open.
    const behind = [[-4, 62], [4, 62], [-7, 59], [7, 59]];
    each(guards.slice(0, 4), (a, i) => { a.pose(null); a.walk(behind[i], { speed: 2.2 }).then(() => a.turn(d)); });
    guards[5].pose(null); guards[5].walk([10, 44], { speed: 2 }).then(() => guards[5].turn(d));
    const base = [...d.pos];
    await during(g, 'brag:1-2', () => here(g, () => g.games.steady({ dur: 10, text: 'Hold {use} to flap higher, let go to sink', label: 'Altitude', goalLabel: 'Showing off', button: 'Flap',
      onUpdate: (s, g, dt) => { d.pos[1] = 1.2 + s.v * 3; d.yaw += dt * 0.6; } }), { cam: { from: [base[0] + 5.5, 3.5, base[2] + 5], at: [base[0], 3.2, base[2]], fov: 50 } }));
    await film(g, async () => {
      d.fx('sparkle', 0); g.cam.frame(d, 'close'); await g.say('brag.3');
      d.pose('fall'); await d.walk([d.pos[0], 0, d.pos[2]], { speed: 12 }); d.mode = 'walk'; d.pose(null); impact(g, d, { sound: 'crash_body', shake: 0.5 });
      await talk(g, 'flee.1');
    });
    each(guards, a => { a.pose(null); a.solid = false; });
    quip(g, 'flee.2'); g.after(3, () => quip(g, 'flee.3'));
    g.sys.speedMul = 1.3;
    await g.games.flee({ to: 't3', via: [[5, 47], 't1', 't2'], chasers: guards.slice(0, 4), text: 'Run for the trees!', gentle: true, speed: 3.4, r: 4 });
    g.sys.speedMul = 1;
  }),

  scene('bump', 'You and What Army?', [442, 477], 'swamp-woods', async g => {
    const s = g.add('shrek', rel(g, 't3', 0, 3, 'back'));
    const d = g.hero('donkey', rel(g, 't3', 0, -6));
    const spots = [-3, -1.5, 1.5, 3, 0].map((x, i) => rel(g, s, x, 7 + (i % 2) + (i === 4 ? 1.5 : 0), 'back'));
    const from = rel(g, 't2', 0, 3), c = g.add('captain', from), guards = crowd(g, 'guard', spots.map((q, i) => rel(g, 't2', (i - 2) * 1.1, 1 - (i % 2) * 1.5)), { held: 'spear' });
    g.music('chase');
    c.run(rel(g, s, 0, 5, 'back'), { speed: 5 }); each(guards, (a, i) => a.run(spots[i], { speed: 5 }));
    await g.reach(rel(g, s, 0, 1.6), { text: 'Keep running!', r: 1.5 });
    await film(g, async () => {
      impact(g, d, { sound: 'bonk', fx: 'bonk' }); g.music('none'); d.turn(s, true); d.play('recoil');
      await talk(g, 'bump.1');
      d.run(rel(g, s, 0.8, -1.8, 'back'));
      await g.until(() => !c.goal, 3); c.turn(s); each(guards, a => a.turn(s));
      g.music('suspense');
      await talk(g, 'bump:2-', { on: { 'bump.4': () => { each(guards, (a, i) => g.after(0.5 + i * 0.5, () => { a.pose('tiptoe'); a.walk(rel(g, 't2', (i % 2 ? 1 : -1) * 3, 2), { speed: 3 }); })); } } });
      c.turn(rel(g, s, 0, 12)); g.cam.frame(c, 'medium'); await beat(g, 1.2); c.emote('fear'); g.sound('cricket'); await beat(g, 1);
    });
    g.become(s); c.turn(s);
    await roarAt(g, c, 'Scare the captain', { text: 'Give the captain a fright', r: 7 });
    await film(g, async () => {
      s.turn(c, true); g.cam.frame(s, 'low');
      await roar(g, s, { then: () => scatter(g, [c], s, { far: 40, speed: 8 }) });
      g.music('triumph'); await beat(g, 1);
    });
  }),
]);
