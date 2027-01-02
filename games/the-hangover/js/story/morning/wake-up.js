import lines from './lines/wake-up.js';
import * as K from './kit.js';

const W = { variant: 'wrecked' };
const STU_FLOOR = [-1.5, 0, 3.0, 1.9];
const PHIL_FLOOR = [4.7, 0, -1.2, 0.2];
const ALAN_COUCH = [-3.05, 0, 0.6, 0];

function chicken(g) {
  const hen = g.add('chicken', [1.2, 0, 3.4, 2]);
  const spots = [[1.2, 3.4], [2.2, 2.6], [-0.4, 3.9], [1.6, -0.9], [-1.6, -1.0], [0.6, 2.4]];
  let i = 0;
  g.side(async () => {
    for (;;) {
      hen.setPose('peck'); await g.wait(g.rand.range(1.5, 3.5));
      if (g.rand.chance(0.4)) g.sound('chicken', { at: hen, vol: 0.5 });
      hen.setPose('idle'); i = (i + 1 + g.rand.int(0, 2)) % spots.length;
      await hen.go(spots[i], { speed: 0.8, limit: 6 });
    }
  });
  return hen;
}
function tiger(g, pose = 'sit') { return g.add('tiger', 'tiger', { pose, fixed: true }); }
// Where the tiger's face is for each pose: [up, forward], standing and mid-roar.
const FACE = { sit: [0.95, 0.8], sit_roar: [0.9, 0.84], idle: [0.85, 0.9], idle_roar: [0.72, 0.98] };
// A hero shot of the tiger's face, `ang` off its facing. Hide whoever stands in front of it first.
function tigerShot(g, t, o = {}) {
  const [up, fw] = FACE[t.pose + (o.roar ? '_roar' : '')] || FACE.idle, f = t.at(0, up, fw), a = t.heading + (o.ang ?? 0.25), d = o.d ?? 1.7;
  const from = [f[0] + Math.sin(a) * d, o.h ?? up, f[2] + Math.cos(a) * d];
  t.watch(from);
  return K.shot(g, from, [f[0], f[1] - (o.drop ?? 0.1), f[2]], { fov: o.fov ?? 32, sec: o.sec ?? 3, push: o.push ?? 0.1, blur: 0.55, fit: 0.75 });
}
function sleepers(g, who = ['alan', 'phil']) {
  const o = {};
  if (who.includes('alan')) { o.alan = K.pal(g, 'alan', ALAN_COUCH); o.alan.lie(ALAN_COUCH, { seat: 0.45, pose: 'lie_couch' }).emote('asleep'); }
  if (who.includes('phil')) { o.phil = K.pal(g, 'phil', PHIL_FLOOR); o.phil.lie(PHIL_FLOOR, { seat: 0.02, pose: 'lie' }).emote('asleep'); }
  return o;
}
const shut = g => { g.thing('bathdoor').open = 0; };
async function rise(g, a, to, front) {
  a.emote('tired', 0.7);
  const p = a.play(front ? 'get_up_front' : 'get_up');
  await g.race(p, g.wait(g.quick ? 0.05 : 1.6));
  a.stand(to || [...g.world.free(a.pos), a.heading]); a.gait = 'walk_tired';
}

export default {
  id: 'wake-up', lines, places: ['villa'], cast: ['stu:rough', 'alan:rough', 'phil:rough', 'jade:day', 'tiger', 'chicken', 'baby'],
  props: ['chair_burnt', 'statue', 'bottle_pins', 'cards_house', 'car_seat', 'phone'],
  memo: { surveyed: 0 },
  clues: [
    { id: 'wreck', title: 'A demolished villa', text: 'Burnt chair, stolen emperor, champagne bowling. All on Stu’s card.', time: '??:??', scene: 0 },
    { id: 'tooth', title: 'Stu’s missing tooth', text: 'One lateral incisor, gone without a trace.', time: '??:??', scene: 0 },
    { id: 'tiger', title: 'Tiger in the bathroom', text: 'Very real. Very orange. Nobody knows whose.', time: '??:??', scene: 2 },
    { id: 'mattress', title: 'Doug’s mattress is gone', text: 'An empty bed frame and no groom.', time: '??:??', scene: 3 },
    { id: 'phone', title: 'Doug’s phone', text: 'Found in Alan’s pocket. Doug can’t be called.', time: '??:??', scene: 3 },
    { id: 'baby', title: 'A baby in the closet', text: 'Cheerful, well fed and buckled into a carrier. Whose is he?', time: '??:??', scene: 4 },
  ],
  photos: [
    { id: 'strike', title: 'Strike!', text: 'Phil lines up a champagne-bottle spare while Doug keeps score.', art: 'assets/morning/photos/strike.webp' },
    { id: 'emperor', title: 'Hail, Alan', text: 'Alan crowns a borrowed emperor with a party hat.', art: 'assets/morning/photos/emperor.webp' },
  ],
  scenes: [
    { id: 'wake', title: 'Face down', place: 'villa', with: W, script: [754, 754], film: [1386, 1474], async run(g) {
      shut(g); chicken(g); sleepers(g);
      const stu = K.pal(g, 'stu', STU_FLOOR); stu.mark('glasses_off').lie(STU_FLOOR, { seat: 0.02, pose: 'lie_front' }).emote('asleep');
      const specs = K.item(g, 'specs', 'mor-glasses', [-0.5, 0.02, 3.5, 0.6], { custom: true });
      const jade = g.add('jade', 'jade:day', [0.6, 0, 1.9, 0.2], { hold: 'shoes' });
      g.music('none'); K.black(g); g.grade({ blur: 0.8, daze: 0.7 }, true);
      await g.cut(async () => {
        g.cam.shot({ from: [0.2, 0.22, 4.3], at: [-0.9, 0.25, 3.2], fov: 40, blur: 0.7, sec: 7, ease: 'linear', to: { from: [0.0, 0.25, 4.1] } });
        g.fadeIn(2.5); g.grade({ blur: 0.15, daze: 0.35 });
        await g.wait(1.5);
        g.cam.shot({ from: [-0.2, 0.3, 2.2], at: [0.3, 0.8, 8], fov: 42, blur: 0.6 });
        jade.walk([[0.4, 4.5], [0.2, 9.2]], { speed: 1.3 });
        await g.wait(3.2); g.sound('door_close', { at: 'door', vol: 0.6 }); jade.remove();
        g.cam.shot({ from: [-0.3, 0.35, 3.9], at: stu.eye, fov: 38, blur: 0.6 });
        stu.emote('pained', 0.8); await g.talk(['wake.1'], { cam: false });
      });
      jade.gone || jade.remove();
      g.lead('stu'); g.music('morning', { energy: 0.3 });
      g.title('The Morning After', 'Saturday, sometime before noon');
      g.cam.shot({ from: [0.6, 1.3, 4.6], at: [-1.4, 0.3, 3.0], fov: 45 });
      K.teach(g, 'Press {use} to get off the floor');
      await g.use(null, 'Peel yourself off the floor', { text: 'Wake up' });
      await g.react({ kind: 'mash', label: 'Get up', count: 6, sec: 3 });
      await rise(g, stu, [-1.4, 0, 2.6, 0.8], true);
      g.cam.chase({ blend: 0.8 }); g.grade({ blur: 0.75, daze: 0.4 });
      K.bg(g, ['wake.2']);
      await g.use(specs, 'Grab your glasses', { text: 'Find your glasses', r: 1.6, hint: 'They glint on the floor near where you woke' });
      await K.take(g, stu, specs); stu.mark('glasses_off', 0); g.grade({ blur: 0, daze: 0.08, glare: 0.12 });
      await g.cut(async () => {
        g.cam.frame(stu, 'close', { sec: 2 }); await g.talk(['glasses.1'], { cam: false });
        g.sound('sting_reveal'); g.grade({ glare: 0.3 }); g.after(0.8, () => g.grade({ glare: 0, daze: 0 }));
        stu.place([-1.2, 0, 2.6, 2.8]);
        K.shot(g, [5.6, 1.35, 3.2], [-2.5, 0.95, -1.2], { fov: 40, sec: 5, blur: 0.25, to: { from: [4.9, 1.3, 3.5] } });
        await g.wait(1.6); await g.talk(['glasses.2'], { cam: false });
      });
      g.grade({ glare: 0, daze: 0 });
      const look = (line, from, to) => async () => { await g.cut(async () => { stu.hide(); K.shot(g, from, to, { fov: 42, sec: 4 }); await g.talk(line, { cam: false }); }); stu.show(); g.memo.surveyed++; };
      await g.play('search', { text: 'Survey the damage', count: 3, lateHint: 'Follow the markers. {clue} sharpens Stu’s eye', items: {
        chair: { at: 'chair', label: 'Inspect the burnt chair', run: look('chair', [2.6, 1.3, -2.2], [4.6, 0.5, -3.9]) },
        statue: { at: [-5.4, -0.6], label: 'Inspect the statue', run: look('statue', [-3.9, 1.5, 0.4], [-6.4, 1.4, -1.0]) },
        pins: { at: 'pins', label: 'Inspect the bottles', run: look('pins', [1.6, 0.5, -2.6], [2.9, 0.15, -3.6]) },
        hen: { at: 'chicken', label: 'Greet the chicken', r: 1.8, run: async () => { const h = g.find('chicken'); g.sound('chicken', { at: h }); await g.cut(async () => { h.stop(); stu.hide(); const from = [[0.6, 1.1], [-0.6, 1.1], [0, 1.3], [1.2, 0.3], [-1.2, 0.3], [0, -1.3]].map(([x, z]) => h.at(x, 0.55, z)).find(p => !g.world.blocked(p[0], 0, p[2], 0.2)) || h.at(0.6, 0.8, 1.1); g.cam.shot({ from, at: h.at(0, 0.25, 0), fov: 40 }); await g.talk('chicken', { cam: false }); }); stu.show(); g.memo.surveyed++; } },
      } });
      g.clue('wreck');
      await g.use('console', 'Check yourself in the mirror', { text: 'Something feels wrong in your mouth. Find a mirror', hint: 'There is a mirror over the console by the entrance' });
      stu.place('console');
      await g.cut(async () => {
        g.cam.shot({ from: [-2.7, 1.7, 4.85], at: [stu.eye[0], stu.eye[1] - 0.08, stu.eye[2]], fov: 30, sec: 4, subject: stu, blur: 0.6, to: { from: [-2.8, 1.68, 4.75] } });
        await g.talk(['mirror.1'], { cam: false });
        g.sound('sting_comic'); g.shake(0.2);
        g.cam.shot({ from: [-3.05, 1.68, 4.85], at: [stu.eye[0], stu.eye[1] - 0.05, stu.eye[2]], fov: 26, sec: 2, subject: stu, blur: 0.7, to: { from: [-3.07, 1.68, 4.78] } });
        await g.talk(['mirror.2'], { cam: false });
      });
      g.clue('tooth'); g.hint('{board} opens the case board', 5); await g.wait(g.quick ? 0 : 1.2);
    } },

    { id: 'tiger', title: 'Do not open that door', place: 'villa', with: W, script: [755, 774], film: [1474, 1541], async run(g) {
      shut(g); chicken(g); const t = tiger(g); const { alan, phil } = sleepers(g);
      const stu = K.pal(g, 'stu', [-4.6, 0, 2.6, 1.2], 'rough', { pose: 'hands_head' }); stu.emote('scared', 0.6);
      g.music('morning', { energy: 0.3 }); g.lead('alan');
      await g.cut(async () => {
        g.cam.shot({ from: [-1.4, 1.5, 1.6], at: [-3, 0.6, 0.2], fov: 42 });
        alan.emote('tired'); await g.talk('alanwake', { cam: false });
        await rise(g, alan, [-2.1, 0, 0.2, 2.6]);
      });
      g.cam.chase({ yaw: 2.2 });
      g.hint('You are Alan now. Head for the bathroom', 5);
      await g.use('bath_door', 'Open the bathroom door', { text: 'Shamble to the bathroom', r: 1.6 });
      await g.cut(async () => {
        alan.place([6.3, 0, -2.5, K.PI / 2]); K.door(g, 'bathdoor', 1);
        t.hide();
        g.cam.shot({ from: [10.3, 1.55, -1.5], at: [7.4, 1.35, -2.5], fov: 46, blur: 0.3 });
        await alan.walk([8.1, 0, -2.2, 1.9], { speed: 1.3 });
        g.music('none'); g.sound('tiger_growl', { at: t, vol: 0.7 });
        await g.wait(g.quick ? 0 : K.FEEL.tigerBeatSec);
        // the reveal: nothing between the lens and the tiger
        alan.hide(); t.place('tiger'); t.show();
        tigerShot(g, t, { d: 1.8, ang: 0.25, h: 0.95, fov: 29, drop: 0.08, sec: 4, push: 0.12 });
        await g.wait(g.quick ? 0 : 0.5);
        await g.talk(['tiger.1'], { cam: false });
        alan.place([8.0, 0, -2.3, 1.75]); alan.show(); t.hide();
        g.cam.shot({ from: [10.2, 1.6, -2.7], at: [8.0, 1.52, -2.3], fov: 22, blur: 0.6, subject: alan });
        alan.turn(0.5); await g.wait(0.7);
        alan.turn(1.75, true); alan.emote('shocked');
        g.cam.shot({ from: [10.2, 1.62, -2.65], at: [8.0, 1.56, -2.3], fov: 15, blur: 0.7, subject: alan });
        await g.say('tiger.2');
        alan.hide(); t.place('tiger'); t.show();
        tigerShot(g, t, { roar: true, d: 1.35, ang: 0.2, h: 0.88, fov: 36, drop: 0.08, sec: 1.2, push: 0.12 });
        t.play('roar'); g.sound('tiger_roar', { at: t }); g.shake(0.5);
        await g.wait(K.FEEL.roarHoldSec);
        alan.place([7.9, 0, -2.5, -K.PI / 2]); alan.show(); t.watch(null);
      });
      g.music('panic', { energy: 0.8 }); alan.gait = 'run_panic'; alan.turn(-K.PI / 2, true);
      t.hide(); // the chase camera would otherwise sit on its back
      g.cam.chase({ yaw: -K.PI / 2 });
      g.hint('Run! Hold {run}', 3);
      await g.reach([5.4, -2.2], 'Get away from the tiger!', { r: 1.3 });
      await g.cut(async () => {
        K.door(g, 'bathdoor', 0, 0.25);
        alan.place([5.9, 0, -2.3, -0.9]);
        g.cam.shot({ from: [0.8, 1.2, -4.2], at: [4.8, 0.7, -1.3], fov: 32, blur: 0.4 });
        await alan.run([5.0, -1.6], { speed: 4.5, limit: 1.5 });
        alan.play('trip'); g.sound('body_fall'); g.sound('oof'); K.impact(g, alan.pos, { fx: 'feathers', shake: 0.4 });
        await g.wait(0.9);
        alan.gait = ''; alan.place([5.6, 0, -0.4, -2.2]); alan.setPose('panic');
        phil.emote('pained'); await g.talk(['trip.1'], { cam: false });
        await rise(g, phil, [4.5, 0, -1.6, 0.8]); phil.gait = '';
        alan.setPose('idle_nervous'); alan.turn(phil, true); phil.turn(alan, true);
        await g.talk(['trip.2', 'trip.3']);
      });
      g.energy(0.4);
    } },

    { id: 'check', title: 'Very orange', place: 'villa', with: W, script: [775, 810], film: [1541, 1604], async run(g) {
      shut(g); chicken(g); const t = tiger(g, 'idle');
      const { phil, alan, stu } = K.crew(g, ['phil', 'alan', 'stu'], [4.4, 0, -1.8, 1.9], 'rough', { spots: [[1.6, 0, -2.6, 1.6], [0.6, 0, -1.6, 1.8]], swap: false });
      K.stay([alan, stu]); alan.setPose('cower'); stu.setPose('idle_nervous');
      g.music('sneak', { energy: 0.4 }); g.gaitLimit = 'walk';
      K.bg(g, 'check');
      await g.use('bath_door', 'Check for the “tiger”', { text: 'Prove Alan wrong', r: 1.7 });
      await g.react({ kind: 'hold', label: 'Ease the door open', hold: 0.9, sec: 3 });
      await g.cut(async () => {
        // Phil eases the door, seen side-on; then his own view straight through the doorway.
        phil.place([6.45, 0, -2.75, K.PI / 2]); t.place([9.5, 0, -2.5, -K.PI / 2]); t.setPose('idle');
        K.door(g, 'bathdoor', 1, 0.6);
        g.cam.shot({ from: [5.0, 1.6, -3.7], at: [6.8, 1.45, -2.6], fov: 42, blur: 0.3 });
        await g.wait(0.6);
        phil.hide();
        g.cam.shot({ from: [5.9, 1.15, -2.5], at: [8.6, 0.8, -2.5], fov: 40, blur: 0.4, sec: 0.5, ease: 'out', to: { from: [7.0, 0.9, -2.5], at: [8.55, 0.7, -2.5], fov: 30 } });
        t.watch([6.9, 0.95, -2.5]);
        t.play('roar'); g.sound('tiger_roar', { at: t }); g.shake(0.6); g.music('panic', { energy: 0.7 });
        await g.wait(K.FEEL.roarHoldSec * 0.8);
        phil.turn(K.PI / 2, true); phil.show(); phil.emote('shocked'); phil.play('recoil');
        g.cam.shot({ from: [7.9, 1.55, -2.75], at: [6.4, 1.55, -2.75], fov: 40, blur: 0.4 });
        await g.wait(0.5);
        K.door(g, 'bathdoor', 0, 0.2); g.hitStop(0.08); phil.emote('neutral'); t.watch(null);
        K.stage(g, { phil: [2.0, 0, -2.4], alan: [0.2, 0, -3.3], stu: [0.0, 0, -1.5] }, [0.8, 0, -2.4]);
        alan.setPose('idle'); stu.setPose('idle');
        await g.talk('roar');
        g.clue('tiger'); g.music('mystery', { energy: 0.3 });
      });
      g.gaitLimit = null; K.control(g, stu); stu.place([0.2, 0, -1.6]); g.cam.chase({ yaw: K.headingTo(stu.pos, phil.pos) + 0.35 });
      await g.use(phil, 'Show Phil your mouth', { text: 'Show Phil the damage', r: 2.4 });
      await g.cut(async () => {
        stu.turn(phil, true); phil.turn(stu, true);
        await g.talk(['showtooth.1']);
        g.cam.frame(stu, 'tight', { with: phil, sec: 1.5 }); stu.emote('grin'); await g.wait(1);
        stu.emote('neutral'); await g.talk(['showtooth.2', 'showtooth.3', 'plan.1']);
      });
    } },

    { id: 'search', title: 'Where’s Doug?', place: 'villa', with: W, script: [811, 830], film: [1604, 1657], async run(g) {
      shut(g); chicken(g);
      const { alan, phil, stu } = K.crew(g, ['alan', 'phil', 'stu'], [1.0, 0, -1.6, -1.2], 'rough');
      g.music('mystery', { energy: 0.4 });
      g.photo('strike', 'hide_photo'); g.photo('emperor', [-12.2, -1.0]);
      g.hint('{swap} switches friends. Each one notices different things', 7);
      await g.play('search', { text: 'Find Doug', lateHint: 'Check both bedrooms and behind the bar. {clue} reveals more', items: {
        bed2: { at: 'bed2_room', label: 'Check under the duvet', need: 'alan', act: 'use', run: () => K.over(g, 'bed2') },
        bar: { at: 'bar', label: 'Check behind the bar', need: 'phil', act: 'use', run: () => K.over(g, 'bar') },
        cards: { at: 'cards', label: 'Study the house of cards', need: 'stu', extra: true, hidden: true, run: () => K.show(g, { title: 'House of cards', text: 'Four storeys, structurally perfect. The only intact thing in the suite.' }) },
        frame: { at: 'doug_room', label: 'Check Doug’s room', solo: true, run: async () => {
          await g.cut(async () => {
            K.stage(g, { alan: [-9.4, 0, 1.2, -1.5], phil: [-8.2, 0, 2.2, -1.8], stu: [-8.3, 0, 0.7, -1.3] });
            K.shot(g, [-7.8, 1.6, 4.5], [-11.4, 0.7, 1.4], { fov: 40, sec: 4, blur: 0.3 });
            g.sound('sting_comic'); await g.wait(0.8); await g.talk('frame', { cam: false });
          });
        } },
      } });
      g.clue('mattress');
      await K.dip(g, () => { K.stage(g, { phil: [-1.2, 0, -2.2, 1.57], alan: [1.4, 0, -2.4, -1.57], stu: [0.2, 0, -3.6, 0] }); K.stay([alan, phil, stu]); K.control(g, phil); });
      await K.scene(g, 'gone');
      g.cam.shot({ from: [1.2, 1.6, 3.6], at: [0.1, 1.4, -2.6], fov: 24, blur: 0.4 });
      await g.use(null, 'Call Doug’s cell', { text: 'Call Doug' });
      phil.hold('phone');
      await g.play('fiddle', { kind: 'dial', label: 'Dial Doug', number: '3105', text: 'Dial Doug' });
      await g.cut(async () => {
        phil.setPose('phone'); g.sound('phone_ring', { at: alan });
        g.cam.shot({ from: [0.8, 1.6, 3.8], at: [0.1, 1.4, -2.6], fov: 22, blur: 0.45 });
        await g.wait(1.2); alan.play('check_pockets'); await g.wait(1.2);
        alan.hold('phone'); alan.setPose('phone');
        await g.talk(['phone.1', 'phone.2', 'phone.3']);
        await g.talk(['phone.4', 'phone.5']);
        for (const a of [phil, alan]) { a.hold(null); a.setPose('idle'); }
      });
      g.clue('phone');
    } },

    { id: 'baby', title: 'Follow that sound', place: 'villa', with: W, script: [831, 850], film: [1657, 1700], async run(g) {
      shut(g); chicken(g);
      const { alan, phil, stu } = K.crew(g, ['alan', 'phil', 'stu'], [1.0, 0, -2.2, -1.2], 'rough', { spots: [[2.0, -3.0], [2.2, -1.4]], swap: false });
      const seat = K.prop(g, 'carrier', 'car_seat', [-5.8, 0.55, 4.45, K.PI]);
      const baby = g.add('baby', [-5.8, 4.45], { fixed: true }); baby.mount(seat, [0, 0.12, 0.02]); baby.setPose('happy');
      g.music('none');
      await g.cut(async () => { g.sound('baby_coo', { at: seat }); await g.wait(0.8); await g.talk('sound'); });
      g.music('mystery', { energy: 0.2 });
      // Follow the cooing by ear.
      const src = g.where('closet').pos; let t = 0, total = 0;
      g.goal('Follow the cooing', null, { hint: 'The sound comes from the closet in the far corner' });
      g.hint('The cooing gets louder as you get closer', 5);
      const stop = g.every(dt => {
        total += dt; t -= dt; const d = g.me.distTo(src), near = K.clamp(1 - (d - K.FEEL.cooNearM) / (K.FEEL.cooFarM - K.FEEL.cooNearM));
        g.meter('coo', 'Cooing', 0.1 + near * 0.9);
        if (t <= 0) { t = K.FEEL.cooEverySec * (1.2 - near * 0.5); g.sound(near > 0.6 ? 'baby_laugh' : 'baby_coo', { at: seat, vol: 0.35 + near * 0.65 }); }
        if (total > K.FEEL.cooRevealSec && !g.ui.pins.length) g.ui.pins = [{ at: 'closet' }];
      });
      await g.job(() => g.near(src, 2.2), { kind: 'reach', bot: (i, j) => g.botGo('closet', j, 1.5) });
      stop(); g.meter('coo', null); g.ui.pins = []; g.goal('');
      await g.use('closet', 'Open the closet', { text: 'See what’s in the closet', r: 2.6 });
      await g.cut(async () => {
        K.stage(g, { alan: [-4.9, 0, 3.0, -0.6], phil: [-4.6, 0, 2.0, -0.5], stu: [-6.6, 0, 2.4, 0.4] });
        K.door(g, 'closetdoor', 1, 0.9);
        g.cam.shot({ from: [-5.8, 1.05, 1.0], at: [-5.8, 0.85, 4.45], fov: 24, sec: 3, blur: 0.5, to: { from: [-5.8, 1.0, 2.2] } });
        g.sound('baby_laugh', { at: seat }); g.music('sentimental', { energy: 0.2 });
        await g.wait(1.4);
        g.cam.shot({ from: [-5.6, 1.0, 4.3], at: [-5.6, 1.6, 2.6], fov: 50, subject: alan });
        await g.talk(['baby.1'], { cam: false });
        K.stage(g, { alan: [-5.0, 0, 2.9, 1.2], phil: [-4.0, 0, 1.6, -0.6], stu: [-5.6, 0, 1.5, 0.6] });
        await g.talk(['baby.2', 'baby.3']);
      });
      g.clue('baby');
      await g.use('closet', 'Gently pick up the baby', { text: 'Look after the little guy', r: 3 });
      await g.play('balance', { label: 'Lift gently', sec: 3, drift: 0.7, sway: false, text: 'Lift him out gently' });
      baby.carriedBy(alan); g.sound('baby_coo'); seat.hide();
      await g.cut(async () => {
        K.stage(g, { alan: [-2.0, 0, 3.0, 1.4], phil: [0.2, 0, 3.6, -1.8], stu: [-1.0, 0, 2.2, 0.6] });
        await g.talk('take');
      });
    } },

    { id: 'spiral', title: 'Lighten up', place: 'villa', with: W, script: [851, 871], film: [1700, 1727], async run(g) {
      shut(g); chicken(g);
      const { stu, phil, alan, baby } = K.crew(g, ['stu', 'phil', 'alan'], [-0.9, 0, -2.0, 1.4], 'rough', { spots: [[0.9, 0, -2.3, -1.7], [0.5, 0, -3.6, -0.9]], swap: false, baby: true });
      phil.setPose('arms_crossed');
      K.stay([phil, alan]); g.music('morning', { energy: 0.3 });
      await K.scene(g, 'spiral');
      g.cam.frame(stu, 'group', { all: [stu, phil, alan], yaw: -0.55, h: 1.6, fov: 24 });
      g.hold(true);
      const rants = [
        { id: 'rant.1', text: 'The missing tooth', at: null },
        { id: 'rant.2', text: 'The tiger. The demolished suite', from: [2.0, 1.5, -1.0], look: [6.8, 1.2, -2.8] },
        { id: 'rant.3', text: 'THE BABY', at: alan },
      ];
      for (let i = 0; i < rants.length; i++) {
        const r = rants[i]; g.meter('rage', 'Stu’s composure', 1 - i / 3 - 0.1);
        await g.choose([{ text: r.text }], { title: i ? 'And another thing…' : 'Why can’t Stu lighten up?', limit: g.easy ? 0 : 6 });
        g.points(40 + i * 30);
        if (r.from) K.shot(g, r.from, r.look, { fov: 30, sec: 3, blur: 0.3 }); else if (i === 0) g.cam.frame(stu, 'group', { all: [stu, phil, alan], yaw: -0.6, h: 1.35, fov: 22, sec: 4, push: 0.06, pad: 0.7 }); else g.cam.frame(r.at, 'medium', { sec: 3, with: stu });
        g.energy(0.4 + i * 0.3); if (i === 2) { g.shake(0.25); g.music('panic', { energy: 0.6 }); }
        await g.say(r.id);
      }
      g.meter('rage', null); g.music('none'); baby.setPose('carried');
      await K.scene(g, ['hush.1', 0.5, 'hush.2']);
      phil.setPose('idle'); g.hold(false); K.stay([phil, alan], false); g.music('caper', { energy: 0.3 });
      await g.reach('door', 'Head downstairs to find Doug', { r: 1.5 });
      await g.fadeOut(0.6);
    } },
  ],
};
