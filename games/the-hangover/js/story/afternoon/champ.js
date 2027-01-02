import lines from './lines/champ.js';
import * as k from './kit.js';
import * as C from './cards.js';
import { photo } from './photos.js';

const V = { variant: 'wrecked' };
const SPOTS = { phil: [-0.9, 0, -1.2, k.N], stu: [0.9, 0, -1.1, k.N], alan: [0, 0, -0.9, k.N] };
function villa(g, lead = 'phil') {
  const f = k.crew(g, [lead, ...['phil', 'stu', 'alan'].filter(n => n !== lead)], SPOTS[lead], 'rough', { swap: false, still: true });
  k.put(g, SPOTS);
  f.ch = g.add('champ', [-0.6, 0, -3.6, k.S]); f.le = g.add('leonard', [1.2, 0, -3.5, -0.3]);
  f.bg = g.add('bodyguard', [-2.2, 0, -3.2, 0.6], { pose: 'arms_crossed' });
  return f;
}

export default {
  id: 'champ', lines, places: ['corridor', 'villa'], cast: [...k.castOf('rough'), 'champ', 'leonard', 'bodyguard'],
  clues: [
    { id: 'owner', title: 'The tiger is the Champ’s', text: 'You took a tiger from a retired heavyweight champion.', time: '??:??', scene: 1 },
    { id: 'jacket', title: 'Doug’s jacket', text: 'Found in the Champ’s tiger enclosure with Doug’s wallet and villa key card.', time: '??:??', scene: 2 },
    { id: 'deadline', title: 'Forty minutes', text: 'Return the tiger to the Champ’s mansion and you may search it for Doug.', time: '??:??', scene: 3 },
  ],
  photos: [photo('champfan')],
  scenes: [
    { id: 'creep', title: 'About that tiger', place: 'corridor', script: [1823, 1835], film: [3468, 3504], async run(g) {
      const f = k.crew(g, ['phil', 'stu', 'alan'], [0, 0, 12, k.N], 'rough', { spots: [[-0.6, 0, 13.2, k.N], [0.6, 0, 13.8, k.N]], pace: 'sneak', swap: false });
      for (const a of f.all) a.gait = 'sneak';
      k.open(g, 'sneak', 'The Palace', 'Late afternoon');
      await g.cut(async () => {
        k.go(g, { phil: [0, 0, 9, k.N], stu: [-0.6, 0, 10, k.N], alan: [0.6, 0, 10.8, k.N] }, { speed: 1.2 });
        await k.establish(g, [0.4, 1.5, 4], [0, 1.4, 11], [0.3, 1.5, 5.5], { sec: 2.6, fov: 40 });
        f.phil.turn(f.stu); await k.talk(g, ['creep.1', 'creep.2', 'creep.3'], { shots: ['medium', 'close'] });
      });
      g.photo('champfan', [-0.9, 0, -14]);
      k.bg(g, ['creep.4', 'creep.5', 'creep.6', 'creep.7', 'creep.8']);
      await g.play('sneak', { to: 'c', text: 'Creep back to the villa', r: 1.8 });
      await k.quiet(g, 12);
      await g.use('door', 'Listen at the door', { text: 'Check the villa door', act: 'peek' });
    } },

    { id: 'chorus', title: 'Backup singers wanted', place: 'villa', with: V, script: [1836, 1860], film: [3504, 3563], async run(g) {
      const f = villa(g);
      k.put(g, { phil: [0, 0, 8.6, k.N], stu: [-0.6, 0, 9.3, k.N], alan: [0.6, 0, 9.4, k.N] });
      for (const a of [f.ch, f.le, f.bg]) a.hide();
      k.open(g, 'ballad'); g.energy(0.2);
      await g.cut(async () => { k.cam(g, [0.5, 1.6, 5.6], [0, 1.5, 9], { fov: 45 }); await k.talk(g, 'music', { shots: ['medium', 'close'] }); });
      for (const a of f.all) a.gait = 'sneak';
      k.release(g, f.all);
      await g.play('sneak', { to: [0, 0, 2.6], text: 'Edge into the living room', r: 1.2 });
      for (const a of f.all) a.gait = '';
      k.hold(f.stu, f.alan);
      await g.cut(async () => {
        k.put(g, SPOTS); f.bg.show(); f.bg.place([-1.8, 0, -2.4, 0.8]); f.bg.setPose('idle');
        f.phil.play('startle'); g.sound('sting_dread');
        await k.talk(g, 'guard');
        f.bg.walk([-2.2, 0, -3.4, 0.6]); f.ch.show(); f.le.show(); f.ch.emote('asleep', 0.6);
        k.cam(g, [1.5, 1.3, -1.6], [-0.6, 1.6, -3.6], { fov: 38, to: [0.8, 1.4, -2.2], sec: 4 });
        await k.talk(g, 'hush.1', { cam: false }); await k.talk(g, ['hush.2', 'hush.3']); f.ch.emote('neutral');
      });
      f.ch.setPose('sing'); g.energy(0.8);
      let n = 0; const angles = [[[2.4, 1.6, -4.4], [0, 1.4, -1]], [[2.3, 2.1, -0.2], [-0.5, 1.4, -3.4]], [[-2.4, 1.2, -0.8], [0, 1.5, -3]]];
      k.cam(g, ...angles[0], { fov: 48 });
      const off = g.on('line', () => { if (++n % 2 === 0) k.cam(g, ...angles[(n / 2) % 3], { fov: 46 }); });
      await g.play('rhythm', { song: 'ballad', lines: 'song', lanes: 2, names: ['Ooh', 'Aah'], text: 'Sing backup for the Champ', act: 'horns', crew: f.all });
      off();
      f.ch.setPose('air_drum'); f.alan.setPose('air_drum');
      k.cam(g, [2.2, 1.4, -2.2], [-0.3, 1.3, -2.4], { fov: 50 });
      await g.play('effort', { label: 'Air drums!', text: 'Join the drum solo', sec: 2.5, sound: 'thud' });
      await g.cut(async () => {
        k.cam(g, [2.2, 1.4, -2.2], [-0.3, 1.3, -2.4], { fov: 50 });
        f.ch.walk([-0.2, 0, -1.9, k.S], { speed: 1.5 }); await k.wait(g, 1.8);
        f.ch.setPose('idle'); f.alan.setPose('idle'); f.ch.place([-0.2, 0, -1.9, k.S]);
        await k.strike(g, f.ch, f.alan, { clip: 'haymaker', at: 0.45, react: 'knocked_out', slow: true, shake: 0.8 });
        g.music('none');
        await k.talk(g, ['ko.1', 'ko.2']);
      });
      g.clue('owner');
    } },

    { id: 'explain', title: 'Explain the tiger', place: 'villa', with: V, script: [1861, 1896], film: [3563, 3618], async run(g) {
      const f = villa(g); k.down(f.alan, [0.2, 0, -0.9, 1.4]); f.alan.solid = false;
      f.phil.place([-1.1, 0, -1.4, k.N]); f.stu.place([1.2, 0, -1.4, k.N]);
      k.open(g, 'menace');
      await k.talk(g, ['ko.3', 'fan']);
      await g.cut(async () => {
        k.frame(g, f.ch, 'low');
        await k.ask(g, 'How do you explain this?', [['explain.a', null, { need: 'phil', good: true }], ['explain.b', 'explain.br']]);
        await k.talk(g, ['explain.c', 'explain.d', 'explain.e']);
        await k.talk(g, ['jacket.1', 'jacket.2']);
        f.le.hold('jacket');
      });
      await g.play('catch', { item: 'jacket', count: 1, from: f.le, actor: f.phil, label: 'Jacket', text: 'Catch whatever Leonard throws' });
      f.le.hold(null); f.phil.hold('jacket');
      await k.talk(g, 'jacket.3', { keepCam: true });
      await g.play('inspect', { title: 'Doug’s jacket', paint: C.jacket, spots: [
        { x: 0.64, y: 0.54, label: 'Villa key card', text: 'This is how the Champ found you.', clue: 'jacket' },
        { x: 0.36, y: 0.68, label: 'Doug’s wallet', text: 'Cash and cards untouched. He didn’t leave on purpose.' },
        { x: 0.8, y: 0.72, label: 'Orange and black fur', text: 'Doug was close enough to pet a tiger.' },
      ] });
      f.phil.hold(null);
      await k.talk(g, ['omar.1', 'omar.2']);
    } },

    { id: 'ultimatum', title: 'Forty minutes', place: 'villa', with: V, script: [1897, 1922], film: [3618, 3667], async run(g) {
      const f = villa(g); k.down(f.alan, [0.2, 0, -0.9, 1.4]); f.alan.solid = false;
      f.phil.place([-1.1, 0, -1.4, k.N]); f.stu.place([1.2, 0, -1.4, k.N]);
      k.open(g, 'menace');
      await k.talk(g, ['omar.3', 'omar.4', 'omar.5']);
      k.frame(g, f.phil, 'close');
      await k.nerve(g, { text: 'Don’t think about Reggie', label: 'Keep cool', sec: 3 });
      await k.talk(g, 'ask');
      const kit = k.prop(g, 'vetkit', 'vetkit', [-0.3, 0.45, 0.0, 0.3], [0.4, 0.28, 0.16]);
      await k.talk(g, 'kit');
      await g.use([0.4, 0, -0.6], 'Take the vet kit', { text: 'Take the Champ’s vet kit', r: 1.8 });
      await g.play('inspect', { title: 'Emergency vet kit', paint: C.vetkit, spots: [{ x: 0.5, y: 0.48, label: 'Knockout drops', text: 'From the Champ’s own vet. For one large, unwilling cat.' }, { x: 0.71, y: 0.37, label: 'Serving suggestion', text: '“Best hidden in a steak.”' }] });
      kit.remove();
      await g.cut(async () => {
        await k.talk(g, 'clock'); g.clue('deadline');
        k.cam(g, [2.2, 1.9, -4.4], [-1.2, 1.2, 1.5], { fov: 50 });
        for (const a of [f.ch, f.le, f.bg]) a.go([[-1.8, 0, -1], [-1.8, 0, 3.5], 'door'], { speed: 2.2 });
        await k.wait(g, 2.5); for (const a of [f.ch, f.le, f.bg]) a.remove(); g.sound('door_close');
        g.music('none');
        await k.talk(g, 'after');
      });
      await g.use(f.alan, 'Check on Alan', { text: 'See if Alan is breathing' });
      f.phil.setPose('kneel');
      await g.play('timing', { rounds: 2, label: 'Pat his cheek', text: 'Wake Alan gently', sound: 'slap' });
      await g.cut(async () => {
        f.phil.setPose('kneel'); await k.talk(g, 'check');
        await g.fadeOut(0.5);
      });
    } },
  ],
};
