import lines from './lines/footage.js';
import * as k from './kit.js';
import { photo } from './photos.js';

function den(g, withAlan = true) {
  const f = k.crew(g, withAlan ? ['phil', 'stu', 'alan'] : ['phil', 'stu'], [10, 0, -4], 'hurt', { swap: false, still: true });
  k.sit(f.phil, 'd2'); k.sit(f.stu, 'd1'); if (f.alan) k.sit(f.alan, 'd3');
  f.ch = k.sit(g.add('champ', 'champ', { hold: 'remote' }), 'champ');
  f.le = g.add('leonard', 'leo', { pose: 'arms_crossed' });
  return f;
}
const DEN = [[8.2, 1.9, -9.6], [10.4, 1.0, -3.6]];
// The recording: doubles of the four friends on the grounds.
function tape(g) {
  const T = {};
  for (const w of ['phil', 'stu', 'alan', 'doug']) T[w] = g.add('t_' + w, `${w}:night`, [0, 0, 30], { solid: false, fixed: true, marks: w === 'alan' ? ['satchel'] : [] });
  T.tiger = g.add('t_tiger', 'tiger', [22, 0, 18], { solid: false, fixed: true });
  T.car = k.car(g, 't_car', 'cruiser', 'cruiser', 'clean', { solid: false });
  T.all = [T.phil, T.stu, T.alan, T.doug];
  return T;
}
const CAMS = { drive: [[-13, 5, 12], [-7, 0.5, 21]], fountain: [[6, 5, 26], [1, 0.8, 20.5]], gate: [[5, 5.5, 8], [12.5, 0.8, 17]], lawn: [[7, 4.5, 32], [12, 0.8, 26]] };
function onTape(g, which) { g.look('cctv'); g.grade({ cctv: 1, mono: 0.8 }, true); g.sound('switch'); const [a, b] = CAMS[which]; g.cam.shot({ from: a, at: b, fov: 55, blur: 0 }); }
function offTape(g) { g.look('mansion_night'); g.grade({ cctv: 0, mono: 0 }, true); g.sound('switch'); k.cam(g, ...DEN, { fov: 50 }); }
// Voice from the tape, mouthed by the double.
const tv = (g, id) => async () => { await g.say(id, { actor: 't_' + g.lineOf(id).who, gap: 0.2 }); };
const along = (a, path, u, moving = true) => {
  const n = path.length - 1, x = k.clamp(u) * n, i = Math.min(n - 1, Math.floor(x)), t = x - i, A = path[i], B = path[i + 1];
  a.pos = [k.mix(A[0], B[0], t), k.mix(A[2] || 0, B[2] || 0, t), k.mix(A[1], B[1], t)];
  a.heading = Math.atan2(B[0] - A[0], B[1] - A[1]); a.speed = moving ? 1.4 : 0;
};
const seg = (u, a, b) => k.clamp((u - a) / (b - a));
const CLOCK = 3 * 3600 + 28 * 60;

export default {
  id: 'footage', lines, places: ['aft-mansion'], cast: [...k.castOf('hurt'), ...k.castOf('lost', 'phil', 'stu', 'alan', 'doug'), 'champ', 'leonard', 'tiger'], props: ['classic', 'cruiser'],
  memo: { bragged: true },
  clues: [
    { id: 'tape', title: 'Doug on camera', text: 'Security footage shows Doug alive and laughing at the Champ’s mansion.', time: '3:30 AM', scene: 1 },
    { id: 'heist', title: 'How you took the tiger', text: 'You arrived in the stolen cruiser and left with the tiger in the back.', time: '3:40 AM', scene: 2 },
  ],
  photos: [photo('splash')],
  scenes: [
    { id: 'door', title: 'Fashionably late', place: 'aft-mansion', script: [2050, 2058], film: [3927, 3948], async run(g) {
      const c = k.car(g, 'car', 'classic', 'car', 'wrecked');
      const f = k.crew(g, ['phil', 'stu', 'alan'], [-5.6, 0, 11, 2.6], 'hurt', { spots: [[-6.4, 0, 12.6, 2.6], [-5, 0, 12.6, 2.6]] });
      for (const a of f.all) { a.mark('sweat'); a.gait = 'walk_tired'; }
      k.open(g, 'menace', 'The Champ’s estate');
      await g.cut(() => k.establish(g, [14, 5, 32], [0, 3.5, 0], [9, 2.5, 20], { at2: [0, 3, 0], sec: 3.5 }));
      g.photo('splash', 'photo');
      await g.gather({
        steps: { at: 'steps', label: 'Ring the doorbell', act: 'press', sound: 'doorbell' },
        fountain: { at: 'fount_w', label: 'Study the fountain', need: 'stu', extra: true, run: () => k.card(g, { title: 'A single wet sock', text: 'Draped over the rim. It matches the one Alan is missing.' }) },
        pen: { at: 'pen', label: 'Sniff the enclosure', need: 'alan', extra: true, run: () => k.card(g, { title: 'Home sweet home', text: 'The gate hangs open. Someone tied a party hat to it.' }) },
      }, { text: 'Ring the Champ’s doorbell', hint: 'The front doors are straight ahead' });
      for (const a of f.all) a.gait = '';
      await g.cut(async () => {
        k.hold(f.all); k.put(g, { phil: 'st1', stu: 'st2', alan: 'st3' });
        const le = g.add('leonard', 'leo_door'); k.cam(g, [0.4, 2.3, 6], [0, 1.5, 0.5], { fov: 45 });
        await k.wait(g, 0.6); await k.door(g, 'frontdoor', 1, 1); await le.walk([0, 0, 0.3, k.S], { limit: 2 });
        await k.talk(g, ['door.1', 'door.2', 'door.3']);
        g.sound('tiger_growl', { at: c }); await k.talk(g, 'door.4');
        le.go([[2, 0, -3], 'den_door']); await k.wait(g, 1); await g.fadeOut(0.5);
      });
    } },

    { id: 'tape', title: '3:30 AM', place: 'aft-mansion', script: [2059, 2091], film: [3948, 4006], async run(g) {
      const f = den(g), T = tape(g); k.open(g, 'mystery');
      await g.cut(async () => { k.cam(g, ...DEN, { fov: 50 }); await k.wait(g, 1); await k.talk(g, 'tape'); });
      const seek1 = (u, v) => {
        const mv = Math.abs(v) > 0.05;
        along(T.phil, [[-9, 28], [-7, 20], [-5.5, 13]], u, mv); along(T.stu, [[-10, 29], [-8.2, 21], [-6.8, 14]], u, mv);
        along(T.alan, [[-8, 30], [-6, 22], [-5, 16]], u, mv); along(T.doug, [[-14, 30], [-12, 24], [-6.5, 18], [-5.2, 12]], seg(u, 0.3, 0.9), mv);
        T.phil.gait = 'walk_drunk';
      };
      onTape(g, 'drive'); seek1(0, 0);
      await g.cut(() => tv(g, 'strut.1')(), { keepCam: true });
      await k.scrub(g, { seek: seek1, clock: CLOCK, label: 'CAM 1 · DRIVE', marks: [{ at: 0.62, text: 'Scrub the tape until Doug comes into view' }, { at: 0.95, text: 'Follow them to the front door' }] });
      g.clue('tape');
      await g.cut(async () => { offTape(g); await k.talk(g, 'doug'); });

      const seek2 = (u, v) => {
        const mv = Math.abs(v) > 0.05;
        along(T.alan, [[8, 26], [3, 22.5], [1.2, 21], [0.4, 20.2, 1.6], [0, 19.4, 0.3]], seg(u, 0, 0.7), mv);
        T.alan.setPose(u > 0.7 ? 'cheer' : 'idle');
        along(T.doug, [[5, 24], [5, 19]], seg(u, 0, 0.5), mv); along(T.stu, [[-6, 25], [-4.8, 19.5]], seg(u, 0, 0.5), mv); along(T.phil, [[-3, 27], [-2, 22]], seg(u, 0, 0.5), mv);
        if (u > 0.5) for (const a of [T.doug, T.stu, T.phil]) a.turn(T.alan, true);
      };
      onTape(g, 'fountain'); seek2(0, 0);
      await g.cut(() => tv(g, 'cannon.1')(), { keepCam: true });
      await k.scrub(g, { seek: seek2, clock: CLOCK + 200, label: 'CAM 2 · FOUNTAIN', marks: [{ at: 0.3, text: 'Find Alan lining up his run' }, { at: 0.54, text: 'Freeze the tape at the top of Alan’s jump' }] });
      await g.cut(async () => {
        await g.tween(g.quick ? 0 : 0.6, u => seek2(0.54 + u * 0.22, 1), 'linear');
        g.effect('splash', { pos: [0, 0.8, 19.4], scale: 2 }); g.sound('splash');
        await k.talk(g, [tv(g, 'cannon.3'), tv(g, 'cannon.4')], { cam: false });
        offTape(g); await k.talk(g, ['cannon.2', 'shame.1', 'shame.2']);
        k.stand(g, f.alan, [11.5, 0, -4.2, k.W]); f.alan.go(['den_door', 'out'], { speed: 2 });
        await k.talk(g, ['shame.3', 'shame.4']);
      });
    } },

    { id: 'tango', title: 'A majestic animal', place: 'aft-mansion', script: [2092, 2115], film: [4006, 4046], async run(g) {
      const f = den(g, false), T = tape(g); k.open(g, 'caper');
      const seek1 = (u, v) => {
        along(T.car, [[10, 40], [9, 26], [12, 13]], seg(u, 0, 0.5)); T.car.siren = u > 0.2 && u < 0.8;
        T.all.forEach((a, i) => { a.show(u > 0.5); along(a, [[13.5, 12 + i], [16.5, 15 + i * 1.6]], seg(u, 0.5, 1), Math.abs(v) > 0.05); });
      };
      onTape(g, 'gate'); seek1(0, 0);
      await k.scrub(g, { seek: seek1, from: 0.9, clock: CLOCK - 300, label: 'CAM 3 · GATE', marks: [{ at: 0.45, text: 'Rewind to see how you arrived' }, { at: 0.7, text: 'See who got out of the cruiser' }] });
      g.clue('heist');
      await g.cut(async () => {
        offTape(g); await k.talk(g, 'cruiser');
        g.memo.bragged = (await k.ask(g, 'Where did the cruiser come from?', [['brag.a', null, { need: 'phil', good: true }], ['brag.b']])) === 0;
        await k.talk(g, 'brag.r'); f.ch.play('high_five', { upper: true, sec: 3 }); k.cam(g, ...DEN, { fov: 50 });
      }, { keepCam: true });
      await g.play('timing', { rounds: 1, label: 'High five', text: 'Don’t leave the Champ hanging', actor: f.phil, act: 'high_five', sound: 'slap' });
      await g.cut(async () => {
        f.ch.rest(); await k.talk(g, 'praise');
      });
      T.car.place('cruiser'); T.car.siren = false;
      const seek2 = (u, v) => {
        const a = u * Math.PI * 3, r = 1.8;
        T.phil.pos = [12 + Math.cos(a) * r, 0, 26 + Math.sin(a) * r]; T.tiger.pos = [12 - Math.cos(a) * r, 0, 26 - Math.sin(a) * r];
        T.phil.turn(T.tiger, true); T.tiger.turn(T.phil, true); T.phil.setPose(u > 0.75 ? 'down' : 'dance'); T.tiger.setPose(u > 0.7 ? 'sit' : 'walk');
        T.phil.speed = T.tiger.speed = Math.abs(v) > 0.05 ? 1.2 : 0;
        [[9, 23], [15, 23.5], [15.5, 29]].forEach(([x, z], i) => { const b = [T.stu, T.doug, T.alan][i]; b.show(); b.pos = [x, 0, z]; b.speed = 0; b.turn([12, 0, 26], true); b.setPose('laugh_loop'); });
      };
      onTape(g, 'lawn'); seek2(0, 0);
      await g.cut(() => tv(g, 'serenade.1')(), { keepCam: true });
      await k.scrub(g, { seek: seek2, clock: CLOCK + 500, label: 'CAM 4 · LAWN', marks: [
        { at: 0.15, text: 'Find the opening bow' },
        { at: 0.4, text: 'Find the dip', run: () => g.cut(() => tv(g, 'serenade.2')(), { keepCam: true }) },
        { at: 0.8, text: 'See how the dance ends' },
      ] });
      await g.cut(async () => { g.sound('thud'); await tv(g, 'serenade.3')(); offTape(g); await k.talk(g, 'sick'); });
    } },

    { id: 'peace', title: 'Water under the bridge', place: 'aft-mansion', script: [2116, 2133], film: [4046, 4086], async run(g) {
      const f = den(g, false); k.open(g, 'lounge');
      await g.cut(async () => {
        await k.talk(g, ['end.1', 'end.2']);
        k.stand(g, f.phil, [9.5, 0, -6.6, k.E]); k.stand(g, f.ch, [12.3, 0, -6.4, k.W]); k.stand(g, f.stu, [10.2, 0, -7.6, 1.3]); f.ch.hold(null);
      });
      await g.gather({
        champ: { at: f.ch, label: 'Face the Champ', r: 1.8 },
        belts: { at: 'trophies', label: 'Admire the belts', extra: true, up: 1.6, r: 2, run: () => k.card(g, { title: 'Twelve title defences', text: 'One belt has teeth marks. Nobody mentions them.' }) },
      }, { text: 'Make peace with the Champ' });
      k.put(g, { phil: [11.2, 0, -6.4, k.E], champ: [12.3, 0, -6.4, k.W] });
      k.frame(g, f.phil, 'two', { with: f.ch });
      await k.press(g, 'Apologise to the Champ');
      await g.cut(async () => {
        await k.talk(g, ['end.3', 'end.4']);
        f.phil.play('handshake'); f.ch.play('handshake'); for (const a of [f.phil, f.stu, f.ch]) a.emote('laugh'); await k.wait(g, 1.5);
        await g.fadeOut(0.4);
        k.car(g, 'car', 'classic', 'car', 'wrecked'); g.thing('frontdoor').open = 1;
        k.put(g, { phil: [-0.6, 0, 1.5, -0.6], stu: [0.6, 0, 1.8, -0.6] }); f.phil.emote('neutral'); f.stu.emote('neutral');
        k.pal(g, 'alan', [1.8, 0, 2.6, -0.8], 'hurt');
        g.fadeIn(0.4);
        k.go(g, { phil: [-3.6, 0, 7], stu: [-2.4, 0, 7.4], alan: [-1.4, 0, 8.2] }, { speed: 0.9 });
        k.cam(g, [-5.5, 1.6, 12], [-1, 1.4, 4], { fov: 40, sec: 8 });
        await k.talk(g, 'out', { cam: false });
        await g.fadeOut(0.6);
      });
    } },
  ],
};
