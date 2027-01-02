import lines from './lines/bounty.js';
import { G, P, banter, beat, burst, camGroup, camOn, chapter, chat, converse, crowd, each, film, finish, fixed, gag, glide, heard, here, hush, impact, open, paced, quip, rel, reveal, roar, roarAt, scatter, scene, talk } from './kit/index.js';

function sale(g) {
  const c = g.add('captain', 'captain');
  const guards = crowd(g, 'guard', ['g0', 'g1', 'g2', 'g3', 'g4', 'g5'], { ids: ['g0', 'g1', 'g2', 'g3', 'g4', 'g5'], held: 'spear', pose: 'guard_pose' });
  fixed(g, 'bear:baby', 'cage0', { id: 'baby' }); fixed(g, 'pig:straw', 'cage1', { id: 'caged1' }); fixed(g, 'dwarf', 'cage2', { id: 'caged2' }); fixed(g, 'wolf', 'cage3', { id: 'caged3' });
  return { c, guards };
}

export default chapter('bounty', lines, 'donkey oldwoman captain guard witch bear:baby pinocchio geppetto peterpan pig:bricks fairy:pixie shrek', [
  scene('queue', 'For Sale', [323, 364], 'swamp-woods/sale', async g => {
    const { c, guards } = sale(g);
    const d = g.hero('donkey', 'q3', { kit: 'stroll' });
    const w = g.add('oldwoman', rel(g, d, 1.3, 0.3));
    const witch = g.add('witch', 'buyer'), pig = g.add('pig:bricks', 'q1', { id: 'pig0' }), gep = g.add('geppetto', 'q0'), pin = g.add('pinocchio', rel(g, 'q0', 1, 0));
    open(g, 'mischief');
    await film(g, async () => {
      await reveal(g, [14, 8, 70], [8, 4, 64], [0, 1.5, 52], 2.5);
      guards[0].pose(null); guards[0].walk(rel(g, witch, -1.2, 0));
      await talk(g, 'sale', { on: { 'sale.2+': () => { g.sound('wood_crack'); g.fx('splinters', { pos: witch.chest }); }, 'sale.3': () => { g.sound('coins'); witch.walk('g2'); } } });
    });
    await converse(g, w, 'plead');
    w.follow(d, { gap: 1.5, side: 1.2 });
    g.secret('coin', 'secret1', 'A dropped bounty coin');
    gag(g, [-4.5, 65], 'Peek in the cage', () => { g.sound('squeak'); g.actor('caged1').play('wave'); }, { toast: 'The pig waves back hopefully.' });
    await g.reach(G(g, 'q1', 1.8, 1.5), 'Shuffle forward in the queue');
    await converse(g, pig, 'queue');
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
    await chat(g, 'table');
    const next = paced(g, 'hush');
    await here(g, () => hush(g, { dur: 12, text: 'Hold {use} to keep your mouth shut. Let go to breathe.', label: 'Urge to talk', button: 'Hush', spikeSound: 'slap', burstSound: 'squeak',
      onUpdate: s => { next(s.p); d.emote(s.on ? 'effort' : 'worried'); }, onSpike: () => w.play('yank'), onBurst: () => d.play('shake_ears') }), { cam: () => camGroup(g, [d, w, c], { yaw: 1.2 }) });
    await heard(g); await next.rest(); d.emote('neutral');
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
    const base = [...d.pos], b = banter(g, 'brag:1-2');
    await here(g, () => g.games.steady({ dur: 10, text: 'Hold {use} to flap higher, let go to sink', label: 'Altitude', goalLabel: 'Showing off', button: 'Flap',
      onUpdate: (s, g, dt) => { d.pos[1] = 0.8 + s.v * 4; d.yaw += dt * 0.6; } }), { cam: { from: [base[0] + 8, 4, base[2] + 7], at: [base[0], 3, base[2]], fov: 50 } });
    await finish(g, b);
    await film(g, async () => {
      d.fx('sparkle', 0); g.cam.frame(d, 'close'); await g.say('brag.3');
      d.pose('fall'); await d.walk([d.pos[0], 0, d.pos[2]], { speed: 12 }); d.mode = 'walk'; d.pose(null); impact(g, d, { sound: 'crash_body', shake: 0.5 });
      await talk(g, 'flee.1');
    });
    each(guards, a => a.pose(null));
    quip(g, 'flee.2'); g.after(3, () => quip(g, 'flee.3'));
    await g.games.flee({ to: 't3', via: [[5, 47], 't1', 't2'], chasers: guards.slice(0, 4), text: 'Run for the trees!', gentle: true, speed: 4.4 });
  }),

  scene('bump', 'You and What Army?', [442, 477], 'swamp-woods', async g => {
    const s = g.add('shrek', rel(g, 't3', 0, 3, 'back'));
    const d = g.hero('donkey', rel(g, 't3', 0, -6));
    g.music('chase');
    await g.reach(rel(g, s, 0, 1.6), { text: 'Keep running!', r: 1.5 });
    await film(g, async () => {
      impact(g, d, { sound: 'bonk', fx: 'bonk' }); g.music('none'); d.place(rel(g, s, 0, 1.8, 'back'));
      await talk(g, 'bump.1');
      d.run(rel(g, s, 0.8, -1.8, 'back'));
      const c = g.add('captain', rel(g, s, 0, 5, 'back'));
      const guards = crowd(g, 'guard', [-3, -1.5, 1.5, 3, 0].map((x, i) => rel(g, s, x, 7 + (i % 2) + (i === 4 ? 1.5 : 0), 'back')), { held: 'spear' });
      g.music('suspense');
      await talk(g, 'bump:2-', { on: { 'bump.4': () => { each(guards, (a, i) => g.after(0.5 + i * 0.5, () => { a.pose('tiptoe'); a.walk(rel(g, s, (i % 2 ? 1 : -1) * 12, 16), { speed: 3 }); })); } } });
      c.turn(rel(g, s, 0, 12)); g.cam.frame(c, 'medium'); await beat(g, 1.2); c.emote('fear'); g.sound('cricket'); await beat(g, 1);
    });
    const c = g.actor('captain');
    g.become(s); c.turn(s);
    await roarAt(g, c, 'Scare the captain', { text: 'Give the captain a fright', r: 7 });
    await film(g, async () => {
      s.turn(c, true); camOn(g, s, { ang: 0.5, up: 1 });
      await roar(g, s, { then: () => scatter(g, [c], s, { far: 40, speed: 8 }) });
      g.music('triumph'); await beat(g, 1);
    });
  }),
]);
