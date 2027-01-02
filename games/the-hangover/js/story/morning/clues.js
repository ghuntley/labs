import lines from './lines/clues.js';
import * as K from './kit.js';
import * as C from './cards.js';

function table(g, o = {}) {
  const c = K.crew(g, o.order || ['phil', 'stu', 'alan'], 'approach', 'rough', { swap: false, baby: true, idle: false });
  c.phil.sit('s_w', { pose: 'sit_slump' }).mark('shades');
  c.alan.sit('s_n', { pose: 'sit' });
  if (o.stu !== false) c.stu.sit('s_e', { pose: 'sit_table' });
  K.item(g, 'juice', 'juice', [-0.3, 0.76, 2.1], { lie: false });
  K.item(g, 'coffee', 'coffee', [0.3, 0.76, 1.8], { lie: false });
  K.item(g, 'plate', 'plate', [0.1, 0.77, 2.3], { lie: false });
  K.item(g, 'plate2', 'plate', [-0.25, 0.77, 1.7], { lie: false });
  diners(g);
  wide(g, 20);
  return c;
}
function diners(g) {
  [['o1', 'woman:tourist'], ['o2', 'man:tourist'], ['o4', 'man:old'], ['o5', 'man:casual'], ['o6', 'woman:casual']].forEach(([m, w], i) => K.extra(g, 'diner' + i, w, m).sit(m, { pose: i % 2 ? 'sit_eat' : 'sit_table' }));
}
const wide = (g, sec = 6) => K.shot(g, [1.6, 1.35, 8.3], [0, 1.05, 1.6], { fov: 17, sec, fit: 3.2, blur: 0.5, push: 0.04 });
const T = { side: -1 };

export default {
  id: 'clues', lines, places: ['elevator', 'lobby', 'mor-pool'], cast: ['phil:rough', 'stu:rough', 'alan:rough', 'baby', 'woman:guest', 'man:clerk', 'woman:old'],
  props: ['juice', 'coffee', 'plate', 'tooth', 'receipt', 'ticket'],
  memo: { name: 'carlos' },
  clues: [
    { id: 'nowhere', title: 'Doug isn’t in the hotel', text: 'Not at the gym, the casino or the front desk.', time: '10:30 AM', scene: 1 },
    { id: 'timeline', title: 'Blank after 10 PM', text: 'Roof, steaks at the Frond, craps at the Rock House. Then nothing.', time: '10:00 PM', scene: 2 },
    { id: 'pockettooth', title: 'Tooth in Alan’s pocket', text: 'Stu’s incisor turned up in Alan’s trousers.', time: '??:??', scene: 3 },
    { id: 'atm', title: '$800 withdrawal', text: 'Cash machine at the Bellavista.', time: '11:05 PM', scene: 3 },
    { id: 'valet', title: 'Valet ticket', text: 'The car came back to the Palace before dawn.', time: '5:15 AM', scene: 3 },
    { id: 'band', title: 'Hospital wristband', text: 'Phil was admitted to Desert Valley Medical overnight.', time: '??:??', scene: 3 },
  ],
  photos: [
    { id: 'dice', title: 'Hot dice', text: 'Doug blows on the dice while the whole table leans in.', art: 'assets/morning/photos/dice.webp' },
    { id: 'cannonball', title: 'After hours', text: 'Alan, fully dressed, salutes from the edge of the fountain.', art: 'assets/morning/photos/cannonball.webp' },
  ],
  scenes: [
    { id: 'lift', title: 'Going down', place: 'elevator', script: [872, 877], film: [1727, 1737], async run(g) {
      const { phil, stu, alan, baby } = K.crew(g, ['phil', 'stu', 'alan'], [0.85, 0, 0.75, K.PI - 0.3], 'rough', { spots: [[-0.85, 0, 0.85, K.PI + 0.3], [0.05, 0, 0.8, K.PI]], swap: false, baby: true, idle: false });
      K.stay([stu, alan]); g.hold(true);
      const guest = K.extra(g, 'guest', 'woman:guest', 'out', { name: 'Guest' });
      const doors = g.thing('doors'); doors.open = 0;
      K.open(g, 'Empty Your Pockets', '', 'lounge');
      const cam = () => K.shot(g, [0.1, 1.55, -1.15], [0, 1.38, 0.7], { fov: 56, sec: 8, push: 0.02, fit: 2.4, blur: 0.3 });
      await g.cut(async () => {
        // seen from the landing as the doors part
        guest.place([1.5, 0, -2.6, -2.2]);
        K.shot(g, [-0.3, 1.5, -4.7], [0, 1.35, 0.5], { fov: 24, sec: 4, push: 0.08, fit: 2.2, blur: 0.4 });
        await g.wait(0.5); g.sound('elevator');
        await doors.tween({ open: 1 }, 1); await g.wait(0.6);
        await guest.walk([-0.9, 0, 0.05, 1.0], { limit: 3 });
        g.cam.shot({ from: [0.4, 1.8, 1.1], at: [-0.1, 1.3, -3], fov: 56 });
        await doors.tween({ open: 0 }, 0.8);
        // the row the film holds: guest, Alan with the baby, Phil and Stu
        K.stage(g, { guest: [-0.92, 0, 0.55, 2.2], alan: [-0.32, 0, 0.8, K.PI + 0.25], phil: [0.35, 0, 0.95, K.PI + 0.1], stu: [0.92, 0, 0.6, K.PI - 0.4] });
        guest.watch(baby);
        K.shot(g, [0.05, 1.55, -1.15], [-0.05, 1.4, 0.7], { fov: 54, sec: 8, push: 0.02, fit: 2.4, blur: 0.3, subject: alan });
        await g.talk('lift', { cam: false });
      }, { keepCam: true });
      cam();
      const v = await K.pickOne(g, 'What’s the baby called?', [
        { text: '“Ben.”', line: 'ben.1', value: 'ben' },
        { text: 'Let Alan answer', value: 'carlos', need: 'alan', good: true },
      ], { key: 'name', limit: 7 });
      g.carry.babyName = v;
      await g.cut(async () => {
        g.cam.shot({ from: [-0.05, 1.55, -1.1], at: [-0.32, 1.42, 0.8], fov: 32, sec: 2, blur: 0.5, subject: alan }); await g.talk('carlos', { cam: false });
        cam(); if (v === 'ben') await g.talk(['named.1'], { cam: false }); else { phil.emote('confused'); await g.wait(0.8); phil.emote('neutral'); }
        baby.setPose('wave'); g.sound('baby_laugh'); guest.emote('laugh');
        await g.talk(['named.2'], { cam: false });
        g.sound('elevator'); await g.fadeOut(0.5);
      });
    } },

    { id: 'hunt', title: 'Nobody’s seen Doug', place: 'lobby', script: [878, 886], film: [1737, 1750], async run(g) {
      const { stu } = K.crew(g, ['stu'], [10.0, 0, -0.4, -2.0], 'rough');
      const clerk = K.extra(g, 'clerk', 'man:clerk', 'clerk2', { name: 'Clerk' });
      const gambler = K.extra(g, 'gambler', 'woman:old', 'slots2', { name: 'Gambler', pose: 'idle' });
      K.extra(g, 'g1', 'man:tourist', [-4, 6], { pose: 'talk' }); K.extra(g, 'g2', 'woman:tourist', [-4.6, 5], { pose: 'listen' }).turn('g1', true);
      g.find('g1').turn('g2', true);
      K.prop(g, 'cart', 'luggage_cart', [8.5, 0, -7, 0.4], { solid: true });
      g.music('mystery', { energy: 0.4 });
      g.photo('cannonball', 'photo');
      await g.cut(async () => { await K.establish(g, [-6, 1.8, 11], [6, 1.8, -3], [-4, 1.8, 9], { sec: 2.6, fov: 36 }); await g.talk('hunt'); });
      const ask = (who, line) => async () => { await g.cut(async () => { if (who) { stu.turn(who, true); who.turn(stu); } await g.talk(line, who ? {} : { shots: ['medium'] }); }); };
      await g.play('search', { text: 'Ask around for Doug', lateHint: 'Try the front desk, the gym and the casino entrance', items: {
        desk: { at: 'desk2', label: 'Ask the front desk', run: async () => { stu.place('desk2'); await g.cut(() => g.talk('desk', { shots: ['over'] })); } },
        gym: { at: 'gym', label: 'Look into the gym', act: 'peek', run: ask(null, 'gym') },
        slots: { at: gambler, label: 'Ask the regular', r: 2.2, run: ask(gambler, 'slots') },
      } });
      g.clue('nowhere');
      await g.reach('entrance', 'Join the others by the pool', { r: 2.5 });
      await g.fadeOut(0.4);
    } },

    { id: 'table', title: 'Retracing our steps', place: 'mor-pool', script: [887, 916], film: [1750, 1823], async run(g) {
      const { phil, stu, alan, baby } = table(g, { stu: false });
      stu.place('door'); stu.hide(); g.music('lounge', { energy: 0.3 }); g.hold(true);
      await g.cut(() => K.establish(g, [0.8, 2.2, 10.5], [-1, 1.0, -5], [1.2, 1.6, 8], { look2: [-0.3, 1.1, -1], fov: 34, blur: 0.2 }), { keepCam: true });
      g.cam.shot({ from: [1.4, 1.25, 5.2], at: [-0.5, 1.08, 1.5], fov: 20, blur: 0.6, subject: alan });
      await K.over(g, ['five.1']);
      await g.react({ label: 'High five Carlos', sec: 2.4 });
      phil.play('high_five', { with: baby }); baby.setPose('clap'); g.sound('baby_laugh'); g.effect('sparkle', { pos: baby.at(0, 0.4, 0.2) });
      await K.over(g, ['five.2']); baby.setPose('carried');
      await g.cut(async () => {
        stu.show(); g.cam.shot({ from: [-1.8, 1.6, -1.5], at: [0.5, 1.3, 6], fov: 22, track: stu, trackUp: 1.4, blur: 0.5 });
        await stu.walk([1.7, 3.0], { speed: 2.4, limit: 4 });
        stu.sit('s_e', { pose: 'sit_table' }); wide(g);
        await g.talk('report', T);
        await g.talk('track', T);
      }, { keepCam: true });
      wide(g, 10);
      await g.play('deduce', { mode: 'order', text: 'Put last night in order', wrong: 'wrong.1', events: [
        { id: 'roof', text: 'Shots on the roof', short: 'Roof', time: '8:00 PM', line: 'roof.1' },
        { id: 'dinner', text: 'Steaks at the Frond', short: 'Frond', time: '9:00 PM', line: 'dinner.1' },
        { id: 'craps', text: 'Craps at the Rock House', short: 'Rock House', time: '10:00 PM', line: 'craps' },
      ] });
      // Stu fights his stomach.
      g.cam.frame(stu, 'close', { with: phil, sec: 5, push: 0.1 }); stu.emote('disgusted'); g.grade({ daze: 0.35 });
      const r = await K.strain(g, { text: 'Keep breakfast down', label: 'Breathe', meter: 'Stu’s stomach', sec: 4, drain: 0.22, start: 0.7 });
      g.grade({ daze: 0 }); stu.emote('neutral');
      await g.cut(async () => {
        if (r.grade > 0.85) g.note('Nearly kept it together');
        g.cam.frame(stu, 'mcu', { with: alan }); await g.talk('queasy', { cam: false });
        await g.talk('blank', T);
      }, { keepCam: true });
      wide(g, 8);
      await g.play('deduce', { mode: 'ask', text: 'Work out the gap', rounds: [
        { q: 'Memory stops at 10 PM. It’s 10 AM now. How long could Doug be missing?', options: ['Two hours', 'About twelve hours', 'A week, spiritually'], answer: 1, right: 'window.1', wrong: 'wrong.1' },
      ] });
      g.clue('timeline');
    } },

    { id: 'pockets', title: 'Empty your pockets', place: 'mor-pool', script: [917, 943], film: [1823, 1874], async run(g) {
      const { phil, stu, alan } = table(g); g.hold(true); g.music('mystery', { energy: 0.4 });
      await g.cut(async () => {
        alan.play('check_pockets'); await g.wait(0.8); alan.hold('tooth');
        await g.talk('tooth', T);
        g.card({ title: 'Exhibit A', text: 'One lateral incisor.', paint: C.tooth });
        await g.talk('pockets', T); g.card(null);
      }, { keepCam: true });
      g.clue('pockettooth');
      const left = {
        stu: { text: 'Stu’s pockets', need: 'stu', run: async () => {
          stu.play('check_pockets'); g.sound('paper'); await g.wait(0.7); stu.hold('receipt');
          await K.inspect(g, 'ATM receipt', 'Crumpled, from Stu’s back pocket.', C.receipt, [
            { id: 'where', label: 'Where and when', x: 0.5, y: 0.2, line: 'receipt.1' },
            { id: 'sum', label: 'The amount', x: 0.5, y: 0.55, line: 'receipt.2', clue: 'atm' },
          ], { model: 'receipt' });
          stu.hold(null);
        } },
        alan: { text: 'Alan’s pockets', need: 'alan', run: async () => {
          alan.play('check_pockets'); g.sound('paper'); await g.wait(0.7); alan.hold('ticket');
          await K.inspect(g, 'Valet ticket', 'Slightly chewed at one corner.', C.ticket, [
            { id: 'time', label: 'Time stamped', x: 0.4, y: 0.62, line: 'valet.1', clue: 'valet' },
            { id: 'car', label: 'Vehicle notes', x: 0.62, y: 0.8, text: '“blk/wht ??” Somebody at the valet stand had questions.' },
          ], { model: 'ticket' });
          alan.hold(null); await K.scene(g, ['valet.2', 'valet.3'], { ...T, keepCam: true });
        } },
        phil: { text: 'Phil’s pockets', need: 'phil', run: async () => {
          phil.play('check_pockets'); await g.wait(1); phil.play('shrug');
          await K.show(g, { title: 'Phil’s pockets', text: 'Lint, a cocktail umbrella and one cufflink that isn’t his.' }, 2.4);
        } },
      };
      let n = 0;
      while (Object.keys(left).length) {
        wide(g, 8); g.goal(`Search everyone’s pockets (${n}/3)`);
        const keys = Object.keys(left);
        const k = await g.choose(keys.map(k => ({ text: left[k].text, value: k, need: left[k].need })), { title: 'Whose pockets?' });
        g.goal(''); await left[k].run(); delete left[k]; n++;
      }
      g.cam.frame(phil, 'medium', { with: stu, sec: 4 });
      await g.choose([{ text: 'Look closer at Phil’s wrist', need: 'stu' }], { title: 'Something catches Stu’s eye' });
      g.sound('knack');
      await K.scene(g, ['wrist.1'], { ...T, keepCam: true });
      await K.inspect(g, 'Hospital wristband', 'Still fastened around Phil’s wrist.', C.wristband, [
        { id: 'name', label: 'Patient name', x: 0.35, y: 0.42, line: 'wrist.2' },
        { id: 'hosp', label: 'Desert Valley Medical', x: 0.82, y: 0.5, clue: 'band' },
      ]);
      await K.scene(g, ['wrist.3', 'wrist.4', 'lead'], T);
    } },

    { id: 'before', title: 'Prior experience', place: 'mor-pool', script: [944, 957], film: [1874, 1899], async run(g) {
      const { phil, stu, alan, baby } = table(g, { order: ['alan', 'phil', 'stu'] }); g.hold(true); g.music('lounge', { energy: 0.3 });
      g.cam.shot({ from: [0.5, 1.25, 5.5], at: [-0.05, 1.05, 1.0], fov: 17, blur: 0.6, subject: alan });
      await K.over(g, ['raspberry.1']);
      await g.play('timing', { label: 'Cue the raspberry', rounds: 2, sound: 'baby_laugh', text: 'Get Carlos to blow a raspberry' });
      baby.setPose('happy'); g.sound('baby_laugh', { rate: 0.8 }); g.effect('pop', { pos: baby.at(0, 0.35, 0.2), scale: 0.4 });
      await g.cut(async () => {
        await g.talk(['raspberry.2', 'before.1', 'before.2', 'before.3'], T);
        g.music('none'); await g.wait(0.7);
        await g.talk(['before.4']); await K.react(g, alan, 'smile', { sec: 1 });
      }, { keepCam: true });
      baby.setPose('carried');
      for (const a of [phil, stu, alan]) a.stand(g.world.free(a.at(0, 0, -0.7)));
      phil.mark('shades', 1); g.hold(false); g.regroup(); g.cam.chase({ blend: 0.5 }); g.music('caper', { energy: 0.4 });
      g.photo('dice', 'photo');
      await g.reach('door', 'Head to the valet and go to the hospital', { r: 2 });
      await g.fadeOut(0.4);
    } },
  ],
};
