import lines from './lines/rooftop.js';
import * as K from '../morning/kit.js';
import * as C from '../morning/cards.js';

const NIGHT = { variant: 'night' };
const FOUR = ['phil', 'stu', 'alan', 'doug'];
const HUB = [0, 0, -6.4];
// The circle near the parapet. Alan stands on the south side, the others against the skyline.
const RING = { alan: 'w1', stu: 'w2', doug: 'w3', phil: 'w4' };
const VIEW = { stu: 'v1', doug: 'v2', phil: 'v3', alan: 'v4' };
const WIDE = {};

function circle(g, lead, o = {}) {
  const order = [lead, ...FOUR.filter(n => n !== lead)];
  const c = K.crew(g, order, RING[lead], 'night', { spots: order.slice(1).map(n => RING[n]), swap: false });
  K.stage(g, RING, HUB); K.stay(c.all);
  for (const a of c.all) a.hold('shot_glass');
  g.thing('roofdoor').open = 0.7;
  g.music(o.music || 'rooftop', { energy: o.energy ?? 0.4 });
  return c;
}
// A slow arc around the circle with the skyline behind.
const arc = (g, a0 = -0.5, a1 = 0.3, sec = 12, r = 4.6) => g.cam.orbit(HUB, { abs: true, a0, a1, r: r * 1.6, h: 1.55, up: 1.4, sec, fov: 22, ease: 'linear', blur: 0.45 });
const raise = (g, c) => { c.all.forEach((a, i) => g.after(i * 0.08, () => a.play('toast', { upper: true }))); g.after(0.6, () => g.sound('glass_clink')); };

export default {
  id: 'rooftop', lines, places: ['corridor', 'fri-service', 'roof'], cast: [...FOUR.map(n => n + ':night'), 'man:clerk', 'man:worker'],
  props: ['shot_glass', 'bottle', 'paper', 'radio', 'flashlight'],
  memo: { seen: 0, helped: 0 },
  clues: [
    { id: 'door', title: 'The wedged roof door', text: 'Doug propped the roof door open so nobody would get locked out.', time: '7:45 PM', scene: 0 },
    { id: 'shots', title: 'Shots on the roof', text: 'Alan poured a round of the herbal stuff for everyone.', time: '8:00 PM', scene: 1 },
    { id: 'pack', title: 'The wolf pack', text: 'Four wolves, one pack. Alan has it notarized.', time: '8:05 PM', scene: 3 },
    { id: 'forget', title: 'A night to forget', text: 'Phil toasted to a night none of them would remember.', time: '8:10 PM', scene: 5 },
  ],
  scenes: [
    { id: 'sneak', title: 'Staff only', place: 'corridor', script: [610, 622], film: [1164, 1190], async run(g) {
      K.crew(g, FOUR, [0, 0, -7, K.PI], 'night', { swap: false });
      K.open(g, 'The Wolf Pack', 'Friday, 7:45 PM', 'sneak'); g.energy(0.3);
      await g.cut(async () => {
        K.stage(g, { phil: [0, 0, -8, K.PI], stu: [-0.6, 0, -6.6, K.PI], doug: [0.6, 0, -6.2, K.PI], alan: [0, 0, -5.2, K.PI] });
        g.cam.shot({ from: [0.3, 1.5, -17], at: [0, 1.45, -8], fov: 20, blur: 0.5, sec: 6, to: { from: [0.3, 1.5, -19.5], at: [0, 1.45, -12] } });
        K.moveAll(g, { phil: [0, 0, -13, K.PI], stu: [-0.6, 0, -11.8, K.PI], doug: [0.6, 0, -11.4, K.PI], alan: [0, 0, -10.4, K.PI] }, { speed: 1.5 });
        await g.talk(['sneak.1'], { cam: false });
      });
      await g.reach('far', 'Follow the corridor to the service door', { r: 2 });
      await g.cut(async () => {
        K.stage(g, { phil: [0.3, 0, -18.8, 0.2], stu: [-0.5, 0, -17.2, K.PI - 0.4], doug: [0.6, 0, -16.6, K.PI], alan: [-0.2, 0, -15.6, K.PI] });
        await g.talk(['sneak.2', 'sneak.3'], { shots: ['over', 'close'] });
        g.sound('door_open'); await g.fadeOut(0.4);
      });
      await g.go('fri-service');
      const d = K.crew(g, FOUR, [0.4, 0, 2.6, K.PI], 'night', { swap: false, idle: false });
      g.music('sneak', { energy: 0.5 });
      K.extra(g, 'guard', 'man:clerk', 'w1a', { name: 'Guard', hold: 'radio' });
      const w2 = K.extra(g, 'staff', 'man:worker', 'w2a', { name: 'Staff', hold: 'clipboard' });
      let heard = false;
      const r = await g.play('sneak', {
        to: 'stair', r: 1.8, text: 'Sneak to the roof stairs', hint: 'Hide behind shelves. {alt} makes a noise to distract them',
        noise: 'crowbar_clang', tricks: 3, caught: 'Spotted! Duck back and try again.',
        onSeen: () => { heard = true; g.say('guard.1', { wait: false }); },
        watchers: [
          { actor: 'guard', path: ['w1a', 'w1b'], fov: 1.1, range: 6.5, pause: 2 },
          { actor: 'staff', path: ['w2a', 'w2b'], fov: 1.1, range: 6, pause: 2 },
        ],
      });
      g.memo.seen = r.seen || 0;
      if (!heard) { g.find('guard').place([-3, 0, -14, 0]); g.say('guard.1', { wait: false }); }
      w2.place([6.5, -9]);
      K.stage(g, { phil: [3, 0, -22.6, -K.PI / 2], doug: [0.8, 0, -22.4, K.PI / 2], stu: [-0.6, 0, -21.6, 1.8], alan: [-1.2, 0, -22.8, 1.4] });
      K.stay(d.all);
      await K.hush(g, 3);
      await K.scene(g, 'wedge');
      K.control(g, d.doug); d.doug.stay = false;
      const wedge = K.prop(g, 'wedge', 'fri-wedge', [-4.6, 0, -20.6, 0.4], { size: [0.3, 0.15, 0.2] });
      await g.use('wedge', 'Grab the doorstop', { text: 'Find something to prop the door', r: 1.8, act: 'pickup' });
      wedge.hide(); g.sound('grab');
      await g.use('exit', 'Wedge the roof door open', { text: 'Prop the roof door so it can’t lock', r: 1.8 });
      await g.play('timing', { label: 'Kick the wedge in', rounds: 1, width: 0.3, act: 'kick', sound: 'thud' });
      wedge.place([6.2, 0, -22.5]); wedge.show();
      g.clue('door');
      await g.fadeOut(0.5);
    } },

    { id: 'view', title: 'Take a look at that', place: 'roof', with: NIGHT, script: [623, 647], film: [1190, 1224], async run(g) {
      const c = K.crew(g, ['phil', 'doug', 'stu', 'alan'], [7.6, 0, 5.4, K.PI], 'night', { spots: [[8.4, 0, 6.2, K.PI], [7.2, 0, 6.3, K.PI], [8, 0, 6.6, K.PI]], swap: false });
      g.thing('roofdoor').open = 1; g.music('rooftop', { energy: 0.5 });
      await g.cut(async () => {
        g.cam.shot({ from: [3.5, 1.4, -1.5], at: [7.8, 1.4, 6], fov: 24, sec: 8, blur: 0.4, to: { from: [3.0, 1.5, -2.2], at: [6.5, 1.4, 4] } });
        K.moveAll(g, { phil: [6.2, 0, 3.4, 2.2], doug: [7.2, 0, 4.6, -0.9], stu: [6.0, 0, 5.4, 2.6], alan: [8.0, 0, 6.0, K.PI] }, { speed: 1.6 });
        await g.wait(1);
        await g.talk('roof', WIDE);
      });
      g.thing('roofdoor').open = 0.7;
      // Alan catches a foot on the way across.
      let tripped = false, arrived = false;
      g.side(async () => {
        await g.until(() => c.phil.distTo('door') > 4 || arrived); if (arrived) return;
        tripped = true; c.alan.play('stumble'); g.sound('oof', { at: c.alan }); await K.over(g, 'stumble'); if (arrived) return;
        g.leave(c.alan); await c.alan.walk('prep', { speed: 1.8 }); if (arrived) return;
        c.alan.setPose('rummage'); c.alan.hold('bottle');
      });
      await g.reach('center', 'Walk out toward the skyline', { r: 2.5 });
      arrived = true; await K.hush(g, 3);
      if (!tripped) await K.over(g, 'stumble');
      g.leave(c.alan); c.alan.place('prep'); c.alan.setPose('rummage'); c.alan.hold('bottle');
      for (let i = 0; i < 4; i++) K.item(g, 'glass' + i, 'shot_glass', [8.45, 1.06, 0.1 + i * 0.25], { lie: false, scale: 1.4 });
      await g.cut(async () => {
        K.stage(g, { stu: [-1.6, 0, -4.6, K.PI], doug: [0.4, 0, -5.6, K.PI], phil: [1.9, 0, -4.2, K.PI] });
        g.cam.shot({ from: [-3.2, 1.7, 4.0], at: [1.5, 1.6, -20], fov: 34, sec: 7, blur: 0.1, to: { from: [-1.8, 2.3, 1.5], at: [1.5, 0.6, -40] } });
        await g.talk(['view.1'], { cam: false });
      });
      await g.reach('edge', 'Go to the edge', { r: 2.2 });
      await g.cut(async () => {
        K.stage(g, { stu: 'v1', doug: 'v2', phil: 'v3' });
        K.shot(g, [1.5, 1.6, -15.5], [-0.6, 1.5, -9], { fov: 20, sec: 5, fit: 3.2, blur: 0.5, subject: 'doug' });
        await g.talk(['view.2'], { cam: false });
      });
      K.stay([c.stu, c.doug]);
      await g.gather({
        tower: { at: 'edge2', label: 'Spot the little tower', solo: true, run: () => g.cut(async () => {
          K.stage(g, { stu: 'v1', doug: 'v2', phil: 'v3' });
          g.cam.shot({ from: [-1.8, 1.9, -7.6], at: [-150, 15, -700], fov: 36, sec: 5, blur: 0, to: { fov: 24 } });
          await g.talk(['view.3'], { cam: false });
        }) },
        lights: { at: 'edge3', label: 'Admire the lights', solo: true, run: () => g.cut(() => K.establish(g, [8, 2.5, -6], [150, -10, -600], [4, 4, -8], { sec: 3, fov: 45, look2: [250, 0, -600] })) },
      }, { text: 'Take in the view' });
      K.control(g, c.doug); c.doug.stay = false; K.stay([c.phil, c.stu]);
      await g.use('prep_view', 'Check on Alan', { text: 'See what Alan is up to', r: 2.5 });
      await g.cut(async () => {
        c.doug.place('prep_view');
        // Kept at a distance and from behind: nothing to see but a bottle.
        K.shot(g, [4.2, 1.7, 2.6], [7.8, 1.3, 0.5], { fov: 38, sec: 6 });
        await g.talk('aside', { cam: false, gaze: false });
        g.sound('pour', { vol: 0.5 }); await g.wait(0.8);
        c.alan.setPose('idle'); c.alan.hold(null);
        for (let i = 0; i < 4; i++) g.thing('glass' + i).hide();
        await g.fadeOut(0.3);
        K.stage(g, RING, HUB); c.all.forEach(a => a.hold('shot_glass')); g.fadeIn(0.3);
        arc(g);
        await g.talk('pour');
      });
      g.clue('shots');
    } },

    { id: 'toast', title: 'One tiny pothole', place: 'roof', with: NIGHT, script: [648, 658], film: [1224, 1246], async run(g) {
      const c = circle(g, 'stu');
      await g.use(c.doug, 'Propose a toast', { text: 'Say a few words for the groom', r: 4 });
      await g.cut(async () => { K.stage(g, RING, HUB); g.cam.frame(c.stu, 'over', { with: c.doug, h: 0.85, sec: 20, push: 0.06 }); }, { keepCam: true });
      await g.play('deduce', { rounds: [
        { ask: 'stu.1', q: 'Finish the toast with a tasteful image', answer: 1, options: [
          { text: 'A sinkhole on a doomed highway', why: 'Too grim, even for a dentist' },
          'One tiny pothole on a long, happy road',
          { text: 'A cavity in an otherwise healthy molar', why: 'Leave dentistry out of it' },
        ], right: 'stu.2' },
      ] });
      await g.cut(async () => { await g.talk(['stu.3']); }, { keepCam: true });
      arc(g, 0.2, -0.2, 8, 4.4);
      await g.react({ label: 'Clink glasses', sec: 2.4 });
      await g.cut(async () => { raise(g, c); await g.wait(1.4); await K.react(g, c.alan, 'sheepish', { clip: 'check_pockets', sec: 1.2 }); });
    } },

    { id: 'wolves', title: 'A pack of one', place: 'roof', with: NIGHT, script: [659, 698], film: [1246, 1324], async run(g) {
      const c = circle(g, 'alan', { energy: 0.3 });
      await g.use(null, 'Unfold your remarks', { text: 'Alan has prepared something' });
      c.alan.hold('paper', 'L'); g.sound('paper');
      await g.cut(async () => { await g.talk('prepare', { shots: ['medium'] }); }, { keepCam: true });
      g.cam.frame(c.alan, 'mcu', { with: c.phil, sec: 30, push: 0.1 });
      await g.play('deduce', { text: 'Help Alan through his speech', rounds: [
        { q: 'Open with something breezy', answer: 0, options: ['Comment on the drive in', { text: 'Read the dedication page', why: 'That alone is four pages' }, { text: 'Start with a howl', why: 'The notes say optional' }], right: 'speech1' },
        { q: 'How do people see Alan?', answer: 2, options: [{ text: 'A social butterfly', why: 'Nobody has ever said that' }, { text: 'A team player', why: 'Too ordinary' }, 'A lone wolf'], right: 'speech2' },
        { q: 'Then Doug came along', answer: 1, options: [{ text: 'Wolves: one and a half', why: 'Doug is a whole wolf' }, 'Population: two', { text: 'Wolves: eleven', why: 'Check the arithmetic' }], right: 'speech3' },
      ], onEach: (g, n) => { if (n === 1) g.cam.frame(c.alan, 'close', { with: c.doug, sec: 20, push: 0.1 }); } });
      await g.cut(async () => { await g.talk('speech4', { shots: ['medium'] }); await K.react(g, c.phil, 'confused', { sec: 1 }); await g.talk('lost', { shots: ['close'] }); }, { keepCam: true });
      g.effect('paper', { pos: c.alan.chest }); g.sound('whoosh');
      arc(g, -0.8, -0.3, 12, 4.5);
      await g.play('catch', { item: 'paper', count: 3, from: c.alan, label: 'Catch the pages', text: 'Catch Alan’s runaway pages' });
      g.memo.helped = 1;
      g.cam.frame(c.alan, 'low', { with: c.phil, sec: 20, push: 0.12, h: 1.0 });
      g.energy(0.8);
      await g.play('deduce', { rounds: [
        { q: 'Build to the big finish', answer: 1, options: [{ text: 'Recount the wolves once more', why: 'The crowd has the numbers' }, 'Could the pack be growing again?'], right: 'speech5' },
      ] });
      await g.react({ label: 'Deliver the big finish', sec: 2.6 });
      await g.cut(async () => {
        // Alan takes the stage against the skyline; his audience stands behind the lens.
        K.stage(g, { alan: [0, 0, -8.2, 0], doug: [-3.6, 0, -2.0], phil: [0.1, 0, -1.2], stu: [3.6, 0, -2.0] });
        for (const a of [c.doug, c.phil, c.stu]) a.turn(c.alan, true);
        g.cam.orbit(c.alan, { a0: -0.25, a1: 0.1, r: 5, r1: 4.4, h: 1.85, up: 1.45, sec: 7, fov: 14, blur: 0.8, ease: 'linear', subject: c.alan });
        c.alan.play('fist_pump', { upper: true });
        await g.talk('speech6', { cam: false });
        g.sound('applause', { vol: 0.25 });
        K.stage(g, RING, HUB);
        await g.talk('cheer', { shots: ['close'] });
      });
      g.clue('pack');
    } },

    { id: 'oath', title: 'A sacred oath', place: 'roof', with: NIGHT, script: [699, 725], film: [1324, 1355], async run(g) {
      const c = circle(g, 'doug', { music: 'menace', energy: 0.4 });
      c.alan.hold(null); c.alan.setPose('rummage'); g.sound('zipper');
      await g.cut(async () => {
        await g.talk(['oath.1']);
        c.alan.setPose('idle'); c.alan.hold('paper'); g.sound('sting_dread', { vol: 0.6 });
        for (const a of [c.phil, c.stu, c.doug]) a.play('recoil');
        arc(g, 0.4, 0.1, 8, 4.2);
        await g.talk(['oath.2', 'oath.3']);
      }, { keepCam: true });
      await K.inspect(g, 'The sacred pact', 'Nine pages, notarized.', C.pact, [
        { id: 'art', label: 'Article 2: no take-backs', x: 0.5, y: 0.72, text: 'Legally dubious. Emotionally binding.' },
        { id: 'seal', label: 'A real notary seal', x: 0.5, y: 0.87, text: 'He went to an actual notary for this.' },
      ]);
      await g.cut(async () => {
        c.alan.walk(c.stu.at(0, 0, 1.0), { speed: 1 });
        await g.talk(['refuse.1', 'refuse.2']);
      });
      await g.use(c.alan, 'Talk Alan down', { text: 'Calm Alan down', r: 4 });
      await g.cut(async () => {
        K.stage(g, RING, HUB);
        await g.talk(['refuse.3'], { shots: ['over'] });
        g.cam.frame(c.alan, 'over', { with: c.doug, sec: 10 });
      }, { keepCam: true });
      await g.play('balance', { label: 'Take the pact. Nice and slow', sec: 3.5, drift: 0.8, sway: false, text: 'Ease the pact out of Alan’s hand' });
      c.alan.hold(null); c.doug.hold('paper', 'L'); g.sound('paper');
      g.music('rooftop', { energy: 0.3 });
      await K.scene(g, 'okay');
    } },

    { id: 'memory', title: 'A night to forget', place: 'roof', with: NIGHT, script: [726, 753], film: [1355, 1386], async run(g) {
      const c = circle(g, 'phil', { energy: 0.5 });
      await g.use(null, 'Gather the pack', { text: 'Phil has the last word' });
      await g.cut(async () => {
        g.cam.frame(c.phil, 'mcu', { with: c.alan, sec: 14, push: 0.1 });
        await g.talk('memory');
        await g.talk('deal', WIDE);
      }, { keepCam: true });
      g.cam.frame(c.phil, 'two', { with: c.alan, sec: 14, push: 0.05 });
      await g.play('deduce', { rounds: [
        { q: 'Somebody is still outside the circle', answer: 1, options: [{ text: 'Leave Alan to his paperwork', why: 'A pack of three isn’t a pack' }, 'Pull the wolf in'], right: 'toast.1' },
      ] });
      await g.cut(async () => {
        await K.moveAll(g, { alan: [-0.3, 0, -6.0] }, { speed: 1.2, limit: 1.5 }); c.alan.turn(c.phil);
        g.cam.frame(c.phil, 'over', { with: c.alan, side: -1, fixedSide: true, force: true, soft: true, h: 0.6, sec: 7, push: 0.08 });
        await g.talk(['toast.2'], { cam: false });
      }, { keepCam: true });
      g.clue('forget');
      g.cam.shot({ from: [1.6, 1.9, -2.2], at: [0, 1.5, -6.6], fov: 26, blur: 0.5 });
      await g.react({ kind: 'hold', label: 'Raise your glass', hold: 0.8, sec: 3 });
      await g.cut(async () => {
        raise(g, c); g.music('party', { energy: 1 });
        g.cam.shot({ from: [1.5, 1.4, -1.5], at: [0, 1.4, -6.5], fov: 42, sec: 6, blur: 0.1, to: { from: [3, 5, 4], at: [0, 1, -30] } });
        await g.wait(1.2);
        await g.talk(['toast.3'], { cam: false });
        c.all.forEach(a => a.play('shot', { upper: true }));
        await g.wait(g.quick ? 0 : 1.6);
        g.fx.fade = 1; g.fx.fadeColor = [0, 0, 0]; g.music('none'); g.ambience('none');
        await g.wait(g.quick ? 0 : 1.5);
      }, { keepCam: true });
    } },
  ],
};
