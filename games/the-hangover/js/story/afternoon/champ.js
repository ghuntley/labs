import lines from './lines/champ.js';
import * as k from './kit.js';
import * as C from './cards.js';
import { photo } from './photos.js';

const V = { variant: 'wrecked' };
const SPOTS = { phil: [-1.0, 0, -1.3, 2.9], stu: [1.3, 0, -1.2, -2.8], alan: [0.2, 0, -1.5, k.N] };
const FLOOR = [0.3, 0, -1.0, k.E];
const floor = f => { k.down(f.alan, FLOOR); f.alan.solid = false; f.phil.place([-1.0, 0, -1.9, 2.8]); f.stu.place([1.7, 0, -1.9, -2.6]); };
function villa(g, lead = 'phil') {
  const f = k.crew(g, [lead, ...['phil', 'stu', 'alan'].filter(n => n !== lead)], SPOTS[lead], 'rough', { swap: false, still: true });
  k.put(g, SPOTS);
  f.ch = g.add('champ', [-0.3, 0, -3.9, k.S]); f.le = g.add('leonard', [1.4, 0, -3.8, -0.3]);
  f.bg = g.add('bodyguard', [-2.5, 0, -2.7, 0.9], { pose: 'arms_crossed' });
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
        const H = { phil: [0.7, 0, 7.2, -0.8], stu: [-0.7, 0, 8.2, 2.1], alan: [0.6, 0, 9.6, -2.6] };
        k.go(g, H, { speed: 1.6 });
        await k.establish(g, [0.4, 1.5, 2.5], [0, 1.4, 10], [0.3, 1.5, 4], { sec: 2.6, fov: 40 });
        k.put(g, H); f.phil.turn(f.stu, true); await k.talk(g, ['creep.1', 'creep.2', 'creep.3'], { shots: ['medium', 'close'] });
      });
      g.photo('champfan', [-0.9, 0, -14]);
      k.bg(g, ['creep.4', 'creep.5', 'creep.6', 'creep.7', 'creep.8']);
      await g.play('sneak', { to: 'c', text: 'Creep back to the villa', r: 1.8 });
      await k.quiet(g, 12);
      await g.use('door', 'Listen at the door', { text: 'Check the villa door', act: 'peek' });
    } },

    { id: 'chorus', title: 'Backup singers wanted', place: 'villa', with: V, script: [1836, 1860], film: [3504, 3563], async run(g) {
      const f = villa(g);
      k.put(g, { phil: [0.4, 0, 7.6, -2.6], stu: [-0.6, 0, 8.2, 2.4], alan: [0.3, 0, 8.9, k.N] });
      k.loose(g, { what: ['soda', 'bottle_empty', 'beer', 'soda'], n: 4, at: [[0.1, 0.02, 6.6], [-0.3, 0.02, 5.8], [0.5, 0.02, 4.6], [-0.2, 0.02, 3.8]], rest: true, lie: true });
      for (const a of [f.ch, f.le, f.bg]) a.hide();
      k.open(g, 'ballad'); g.energy(0.2);
      await g.cut(async () => { k.cam(g, [0.3, 1.6, 4.6], [0, 1.4, 8], { fov: 42 }); await k.wait(g, 0.6); await k.talk(g, 'music', { shots: ['medium', 'close'], with: { phil: f.stu } }); });
      for (const a of f.all) a.gait = 'sneak';
      k.release(g, f.all); k.roam(g, { at: [1.3, 1.8, 1.6], fov: 44 });
      await g.play('sneak', { to: [0, 0, 2.6], text: 'Edge into the living room', r: 1.2 });
      for (const a of f.all) a.gait = '';
      k.hold(f.stu, f.alan);
      await g.cut(async () => {
        k.roam(g, null); k.put(g, SPOTS); f.bg.show(); f.bg.place([-1.6, 0, -2.7, 0.5]); f.bg.setPose('idle');
        f.phil.play('startle'); g.sound('sting_dread');
        await k.talk(g, 'guard', { shots: ['medium', 'close'] });
        f.bg.walk([-2.5, 0, -2.7, 0.9]); f.ch.show(); f.le.show(); f.ch.emote('asleep', 0.6);
        k.cam(g, [0.8, 1.3, -1.9], [-0.3, 1.55, -3.9], { fov: 36, to: [0.5, 1.4, -2.4], sec: 4 });
        await k.talk(g, 'hush.1', { cam: false }); await k.talk(g, ['hush.2', 'hush.3']); f.ch.emote('neutral');
      });
      f.ch.setPose('sing'); g.energy(0.8);
      const angles = { champ: [[0.9, 1.5, -1.9], [-0.3, 1.45, -3.9]], crew: [[0.6, 1.6, -3.5], [0.1, 1.35, -1.3]], wide: [[4.4, 1.9, -1.2], [-0.2, 1.3, -2.6]] };
      let n = 0; k.cam(g, ...angles.wide, { fov: 50 });
      const off = g.on('line', e => { const who = e.line?.who; k.cam(g, ...(++n % 3 === 0 ? angles.wide : who === 'champ' ? angles.champ : angles.crew), { fov: n % 3 === 0 ? 50 : 46 }); });
      await g.play('rhythm', { song: 'ballad', lines: 'song', lanes: 2, names: ['Ooh', 'Aah'], text: 'Sing backup for the Champ', act: 'horns', crew: f.all });
      off();
      f.ch.setPose('air_drum'); f.alan.setPose('air_drum'); f.ch.place([-0.4, 0, -3.0, 0.9]); f.alan.place([0.6, 0, -2.0, 2.2]); f.stu.place([1.9, 0, -0.6, -2.4]);
      k.cam(g, [2.6, 1.5, -3.0], [0.1, 1.25, -2.5], { fov: 50 });
      await g.play('effort', { label: 'Air drums!', text: 'Join the drum solo', sec: 2.5, sound: 'thud' });
      await g.cut(async () => {
        k.put(g, { champ: [1.3, 0, -1.0, k.W], alan: FLOOR, phil: [-1.0, 0, -2.0, 1.0], stu: [0.4, 0, -2.6, 0.3], leonard: [1.6, 0, -3.8, -0.3] });
        k.cam(g, [1.6, 1.5, 1.6], [0.6, 1.2, -1.1], { fov: 48 });
        await k.wait(g, 1.0);
        f.ch.setPose('idle'); f.alan.setPose('idle');
        await k.strike(g, f.ch, f.alan, { clip: 'haymaker', at: 0.45, react: 'knocked_out', slow: true, shake: 0.8, cam: false });
        g.effect('feathers', { pos: f.alan.at(0, 0.2, -0.4), scale: 1.2 });
        const cards = g.things.get('cardhouse'); if (cards) k.smash(g, cards, { vel: [0, 1.5, 0.5] });
        k.loose(g, { what: ['bottle_empty', 'soda', 'pillow'], n: 3, pos: [-0.4, 0.3, -1.0], vel: [-1.5, 1.5, 0.3], jit: 0.8 });
        g.music('none'); await k.wait(g, 0.4);
        k.put(g, { champ: [0.6, 0, -3.6, -0.3] }); floor(f);
        await k.talk(g, ['ko.1', 'ko.2']);
      });
      g.clue('owner');
    } },

    { id: 'explain', title: 'Explain the tiger', place: 'villa', with: V, script: [1861, 1896], film: [3563, 3618], async run(g) {
      const f = villa(g); floor(f);
      k.open(g, 'menace');
      await k.talk(g, ['ko.3', 'fan']);
      await g.cut(async () => {
        k.frame(g, f.ch, 'low');
        await k.ask(g, 'How do you explain this?', [['explain.a', null, { need: 'phil', good: true }], ['explain.b', 'explain.br']], { side: 1 });
        await k.talk(g, ['explain.c', 'explain.d', 'explain.e']);
        await k.talk(g, ['jacket.1', () => { f.le.hold('jacket'); }, 'jacket.2']);
      });
      await g.play('catch', { item: 'jacket', count: 1, from: f.le, actor: f.phil, label: 'Jacket', text: 'Catch whatever Leonard throws' });
      f.le.hold(null); k.show(f.phil, 'jacket');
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
      const f = villa(g); floor(f);
      k.open(g, 'menace');
      await k.talk(g, ['omar.3', 'omar.4', 'omar.5']);
      k.frame(g, f.phil, 'close', { with: f.ch, lift: k.K.playLift });
      await k.nerve(g, { text: 'Don’t think about Reggie', label: 'Keep cool', sec: 3 });
      await k.talk(g, 'ask');
      const kit = k.prop(g, 'vetkit', 'vetkit', [-0.55, 0.465, 0.45, 1.4], [0.4, 0.28, 0.16]);
      await k.talk(g, 'kit');
      await g.use([-1.2, 0, 0.4], 'Take the vet kit', { text: 'Take the Champ’s vet kit', r: 1.4, act: 'pickup' });
      await g.play('inspect', { title: 'Emergency vet kit', paint: C.vetkit, spots: [{ x: 0.5, y: 0.48, label: 'Knockout drops', text: 'From the Champ’s own vet. For one large, unwilling cat.' }, { x: 0.71, y: 0.37, label: 'Serving suggestion', text: '“Best hidden in a steak.”' }] });
      kit.remove();
      await g.cut(async () => {
        await k.talk(g, 'clock'); g.clue('deadline');
        k.put(g, { phil: [0.6, 0, -2.2, -1.2], stu: [1.7, 0, -1.9, -1.4] });
        k.cam(g, [2.4, 1.9, -4.3], [-1.2, 1.2, 1.5], { fov: 50 });
        for (const a of [f.ch, f.le, f.bg]) a.go([[-1.8, 0, -1.2], [-1.8, 0, 3.2], 'door'], { speed: 2.2 });
        await k.wait(g, 2.5); for (const a of [f.ch, f.le, f.bg]) a.remove(); g.sound('door_close');
        g.music('none');
        await k.talk(g, 'after');
      });
      await g.use(f.alan, 'Check on Alan', { text: 'See if Alan is breathing' });
      f.phil.place([-0.3, 0, -1.75, 0]); f.phil.setPose('kneel'); f.stu.place([1.6, 0, -1.8, -1.9]);
      k.cam(g, [0.7, 1.7, 0.9], [-0.2, 0.9, -1.4], { fov: 50 });
      await g.play('timing', { rounds: 2, label: 'Pat his cheek', text: 'Wake Alan gently', sound: 'slap' });
      await g.cut(async () => {
        f.phil.setPose('kneel'); await k.talk(g, 'check', { with: { phil: f.alan, alan: f.phil } });
        await g.fadeOut(0.5);
      });
    } },
  ],
};
