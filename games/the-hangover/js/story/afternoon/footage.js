import lines from './lines/footage.js';
import * as k from './kit.js';
import { photo } from './photos.js';

function den(g, withAlan = true) {
  const f = k.crew(g, withAlan ? ['phil', 'stu', 'alan'] : ['phil', 'stu'], [10, 0, -4], 'hurt', { swap: false, still: true });
  k.sit(f.phil, 'd2'); k.sit(f.stu, 'd1'); if (f.alan) k.sit(f.alan, 'd3');
  f.ch = k.sit(g.add('champ', 'champ', { hold: 'remote' }), 'champ');
  f.le = g.add('leonard', 'leo', { pose: 'arms_crossed' });
  k.axis(g, -2.3); // from the open side of the room
  g.loop('tv_glow', { pos: [10, 2, -11.2], scale: 1.2 });
  return f;
}
const DEN = [[7.4, 1.45, -10.6], [10.6, 1.05, -3.8]];
// The recording: doubles of the four friends on the grounds.
function tape(g) {
  const T = {};
  for (const w of ['phil', 'stu', 'alan', 'doug']) T[w] = g.add('t_' + w, `${w}:night`, [0, 0, 30], { solid: false, fixed: true, marks: w === 'alan' ? ['satchel'] : [] });
  T.tiger = g.add('t_tiger', 'tiger', [22, 0, 18], { solid: false, fixed: true });
  T.car = k.car(g, 't_car', 'cruiser', 'cruiser', 'clean', { solid: false });
  T.all = [T.phil, T.stu, T.alan, T.doug];
  return T;
}
const CAMS = { drive: [[-4.5, 3.2, 8], [-8, 0.9, 15.5], 38], fountain: [[5.5, 3.6, 27], [1.2, 0.9, 20.8], 44], gate: [[7.5, 4.0, 8], [13.5, 0.8, 16.5], 44], lawn: [[8.5, 3.4, 31.5], [12, 0.9, 26], 44] };
// On a tall screen the camera pans after whoever matters.
function tapeCam(g, which, track) {
  const [a, b, fov] = CAMS[which];
  if (!track || (g.aspect || 1.78) >= 1.2) return g.cam.shot({ from: a, at: b, fov, blur: 0 });
  let look = null;
  g.cam.manual((c, dt) => {
    const t = track(), want = [t.pos[0], b[1] + 0.3, t.pos[2]], r = look ? 1 - Math.exp(-14 * dt) : 1;
    look = (look || want).map((v, i) => k.mix(v, want[i], r)); c.pos = [...a]; c.look = [...look]; c.fov = fov;
  });
}
function onTape(g, which, track) {
  g.look('cctv'); g.grade({ cctv: 1, mono: 0.8 }, true); g.sound('switch'); const b = CAMS[which][1]; tapeCam(g, which, track);
  g.tapeLight?.stop(); g.tapeLight = k.lamp(g, { name: 'tape', pos: [b[0], 5, b[2]], color: '#e0f0ff', power: 60, range: 18 });
}
// Push in on whoever is talking on the tape.
function zoomOn(g, which, a, fov = 24) { const [p, b] = CAMS[which]; if (which === 'lawn') return g.cam.shot({ from: p, at: [b[0], 1.0, b[2]], fov: 32, blur: 0 }); g.cam.shot({ from: p, at: [a.pos[0], a.pos[1] + 1.3, a.pos[2]], fov: fov * 0.8, blur: 0 }); }
function offTape(g) { g.tapeLight?.stop(); g.tapeLight = null; g.look('mansion_night'); g.grade({ cctv: 0, mono: 0 }, true); g.sound('switch'); k.cam(g, ...DEN, { fov: 34, subject: 'phil', blur: 0.3 }); }
// Voice from the tape, mouthed by the double.
const tv = (g, id, which) => async () => { const who = 't_' + g.lineOf(id).who; if (which) zoomOn(g, which, g.find(who)); await g.say(id, { actor: who, gap: 0.2 }); };
const along = (a, path, u, moving = true) => {
  const n = path.length - 1, x = k.clamp(u) * n, i = Math.min(n - 1, Math.floor(x)), t = x - i, A = path[i], B = path[i + 1];
  a.pos = [k.mix(A[0], B[0], t), k.mix(A[2] || 0, B[2] || 0, t), k.mix(A[1], B[1], t)];
  a.heading = Math.atan2(B[0] - A[0], B[1] - A[1]); a.speed = moving && u > 0 && u < 1 ? 1.4 : 0;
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
        k.hold(f.all); k.put(g, { phil: [0.4, 0, 3.9, k.N], stu: [-1.1, 0, 4.4, 2.8], alan: [1.7, 0, 4.5, -2.7] });
        const le = g.add('leonard', 'leo_door'); k.cam(g, [2.8, 2.1, 7.0], [0, 1.5, 1.0], { fov: 45 });
        await k.wait(g, 0.6); await k.door(g, 'frontdoor', 1, 1); await le.walk([0, 0, 1.4, k.S], { limit: 3, direct: true });
        await k.talk(g, ['door.1', 'door.2', 'door.3'], { shots: ['medium', 'medium', 'close'] });
        g.sound('tiger_growl', { at: c }); await k.talk(g, 'door.4');
        le.go([[0, 0, -1.2], [2, 0, -3], 'den_door'], { direct: true }); await k.wait(g, 1); await g.fadeOut(0.5);
      });
    } },

    { id: 'tape', title: '3:30 AM', place: 'aft-mansion', script: [2059, 2091], film: [3948, 4006], async run(g) {
      const f = den(g), T = tape(g); k.open(g, 'mystery');
      await g.cut(async () => { k.cam(g, ...DEN, { fov: 34, subject: 'phil', blur: 0.3 }); await k.wait(g, 1); await k.talk(g, 'tape'); });
      const seek1 = (u, v) => {
        const mv = Math.abs(v) > 0.05;
        along(T.phil, [[-8.5, 20], [-7.2, 15.5], [-5.5, 11]], u, mv); along(T.stu, [[-9.8, 20.5], [-8.6, 16.5], [-7, 12]], u, mv);
        along(T.alan, [[-7.5, 21.5], [-6.3, 17.5], [-5.2, 13]], u, mv); along(T.doug, [[-17, 21], [-13, 18], [-9.5, 14.5], [-6.8, 10.5]], seg(u, 0.3, 0.9), mv);
        T.doug.show(u > 0.4); T.phil.gait = 'walk_drunk';
      };
      seek1(0, 0); onTape(g, 'drive', () => (T.doug.visible ? T.doug : T.phil));
      // Clean up the picture first.
      await k.focus(g, { text: 'Sharpen the security footage', label: 'Sharpen' });
      await g.cut(() => tv(g, 'strut.1')(), { keepCam: true });
      await k.scrub(g, { seek: seek1, clock: CLOCK, label: 'CAM 1 · DRIVE', marks: [{ at: 0.62, text: 'Scrub the tape until Doug comes into view' }, { at: 0.95, text: 'Follow them to the front door' }] });
      g.clue('tape');
      await g.cut(async () => { offTape(g); await k.talk(g, 'doug'); });

      const seek2 = (u, v) => {
        const mv = Math.abs(v) > 0.05;
        along(T.alan, [[6.5, 24], [3, 22.3], [1.4, 21.2], [0.8, 20.3, 1.5], [0.3, 19.5, 0.1]], seg(u, 0, 0.7), mv);
        T.alan.setPose(u > 0.7 ? 'cheer' : 'idle');
        along(T.doug, [[6.5, 21], [4.6, 19.5]], seg(u, 0, 0.5), mv); along(T.stu, [[-5, 24], [-2.6, 21.2]], seg(u, 0, 0.5), mv); along(T.phil, [[-2, 25.5], [-1.2, 22.2]], seg(u, 0, 0.5), mv);
        if (u > 0.5) for (const a of [T.doug, T.stu, T.phil]) a.turn(T.alan, true);
      };
      seek2(0, 0); onTape(g, 'fountain', () => T.alan); T.phil.gait = '';
      await g.cut(() => tv(g, 'cannon.1')(), { keepCam: true });
      await k.scrub(g, { seek: seek2, clock: CLOCK + 200, label: 'CAM 2 · FOUNTAIN', marks: [{ at: 0.3, text: 'Find Alan lining up his run' }, { at: 0.54, text: 'Freeze the tape at the top of Alan’s jump' }] });
      await g.cut(async () => {
        await g.tween(g.quick ? 0 : 0.6, u => seek2(0.54 + u * 0.22, 1), 'linear');
        g.effect('splash', { pos: [0.3, 0.7, 19.5], scale: 2.5 }); g.effect('splash', { pos: [0.8, 0.7, 19.8], scale: 1.5 }); g.sound('splash'); g.shake(0.2);
        await k.talk(g, [tv(g, 'cannon.3', 'fountain'), tv(g, 'cannon.4', 'fountain')], { cam: false });
        offTape(g); await k.talk(g, ['cannon.2', 'shame.1', 'shame.2']);
        k.stand(g, f.alan, [11.2, 0, -4.0, k.W]); f.alan.go([[8, 0, -4.1], 'den_door', 'out'], { speed: 2 });
        await k.talk(g, ['shame.3', 'shame.4']);
      });
    } },

    { id: 'tango', title: 'A majestic animal', place: 'aft-mansion', script: [2092, 2115], film: [4006, 4046], async run(g) {
      const f = den(g, false), T = tape(g); k.open(g, 'caper');
      const seek1 = (u, v) => {
        along(T.car, [[9.5, 34], [9.5, 24], [12, 13]], seg(u, 0, 0.5)); T.car.siren = u > 0.2 && u < 0.8; T.car.doors = u > 0.5 ? 1 : 0;
        T.all.forEach((a, i) => { a.show(u > 0.5); along(a, [[13.6 + (i % 2) * 0.4, 12 + i * 0.9], [17.2 - (i % 2) * 0.8, 15.5 + i * 1.4]], seg(u, 0.5, 1), Math.abs(v) > 0.05); });
      };
      seek1(0, 0); onTape(g, 'gate', () => (T.doug.visible ? T.doug : T.car));
      await k.scrub(g, { seek: seek1, from: 0.9, clock: CLOCK - 300, label: 'CAM 3 · GATE', marks: [{ at: 0.45, text: 'Rewind to see how you arrived' }, { at: 0.7, text: 'See who got out of the cruiser' }] });
      // Pick the evidence out of the frozen frame.
      await k.spot(g, { from: [9.5, 3.2, 10.5], fov: 42, text: 'Pick out the evidence in this frame', label: 'Mark', idle: 'Scan the frame', count: 2, spots: [
        { at: [T.car.pos[0], 1.6, T.car.pos[2]], label: 'Flashing light bar', note: 'Definitely a police cruiser.' },
        { at: T.doug, label: 'Doug', note: 'Doug, upright and delighted.' },
        { at: [19, 1.8, 18], label: 'Enclosure gate', note: 'The gate is still shut. For now.' },
      ] });
      g.clue('heist');
      await g.cut(async () => {
        offTape(g); await k.talk(g, 'cruiser');
        g.memo.bragged = (await k.ask(g, 'Where did the cruiser come from?', [['brag.a', null, { need: 'phil', good: true }], ['brag.b']])) === 0;
        await k.talk(g, 'brag.r');
        k.stand(g, f.ch, [12.0, 0, -6.3, k.W]); k.stand(g, f.phil, [11.05, 0, -6.3, k.E]); f.ch.hold(null);
        f.ch.play('high_five', { upper: true, sec: 4 }); k.cam(g, [11.5, 1.6, -9.0], [11.5, 1.5, -6.3], { fov: 44 });
      }, { keepCam: true });
      await g.play('timing', { rounds: 1, label: 'High five', text: 'Don’t leave the Champ hanging', actor: f.phil, act: 'high_five', sound: 'slap', onHit: () => { f.ch.play('high_five', { upper: true }); g.effect('hit', { pos: [11.5, 1.8, -6.3], scale: 0.4 }); } });
      await g.cut(async () => {
        await k.wait(g, 0.6); f.ch.rest(); await k.talk(g, 'praise');
        k.sit(f.phil, 'd2'); k.sit(f.ch, 'champ'); f.ch.hold('remote');
      });
      T.car.place('cruiser'); T.car.siren = false; T.car.doors = 0;
      const seek2 = (u, v) => {
        const a = u * Math.PI * 3, r = 1.5;
        T.phil.pos = [12 + Math.cos(a) * r, 0, 26 + Math.sin(a) * r]; T.tiger.pos = [12 - Math.cos(a) * r, 0, 26 - Math.sin(a) * r];
        T.phil.turn(T.tiger, true); T.tiger.turn(T.phil, true); T.phil.setPose(u > 0.75 ? 'down' : 'dance_slow'); T.tiger.setPose(u > 0.7 ? 'sit' : Math.abs(v) > 0.05 ? 'walk' : 'idle');
        T.phil.speed = T.tiger.speed = Math.abs(v) > 0.05 ? 1.2 : 0;
        [[9.6, 23.6], [14.6, 24], [15.2, 27.5]].forEach(([x, z], i) => { const b = [T.stu, T.doug, T.alan][i]; b.show(); b.pos = [x, 0, z]; b.speed = 0; b.turn([12, 0, 26], true); b.setPose('laugh_loop'); });
      };
      onTape(g, 'lawn'); seek2(0, 0);
      await g.cut(() => tv(g, 'serenade.1')(), { keepCam: true });
      await k.scrub(g, { seek: seek2, clock: CLOCK + 500, label: 'CAM 4 · LAWN', marks: [
        { at: 0.15, text: 'Find the opening bow' },
        { at: 0.4, text: 'Find the dip', run: () => g.cut(async () => { await tv(g, 'serenade.2', 'lawn')(); const [a, b, fov] = CAMS.lawn; g.cam.shot({ from: a, at: b, fov, blur: 0 }); }, { keepCam: true }) },
        { at: 0.8, text: 'See how the dance ends' },
      ] });
      await g.cut(async () => { g.sound('thud'); g.effect('dust', { pos: T.phil.pos, scale: 0.8 }); await tv(g, 'serenade.3')(); offTape(g); await k.talk(g, 'sick.1'); }, { keepCam: true });
      k.frame(g, f.phil, 'close', { with: f.ch, lift: k.K.playLift });
      await k.nerve(g, { text: 'Hold the Champ’s gaze', label: 'Don’t look away', sec: 2.5, step: s => f.phil.emote(s.v < 0.5 ? 'scared' : 'sheepish', 0.8) });
      f.phil.emote('neutral');
      await k.talk(g, 'sick.2');
    } },

    { id: 'peace', title: 'Water under the bridge', place: 'aft-mansion', script: [2116, 2133], film: [4046, 4086], async run(g) {
      const f = den(g, false); k.open(g, 'lounge');
      await g.cut(async () => {
        await k.talk(g, ['end.1', 'end.2']);
        k.stand(g, f.phil, [8.6, 0, -7.0, k.E]); k.stand(g, f.ch, [12.3, 0, -7.0, k.W]); k.stand(g, f.stu, [10.4, 0, -8.6, 0.8]); f.ch.hold(null);
      });
      k.roam(g, { at: [10.5, 1.9, -10.6], fov: 54 });
      await g.gather({
        champ: { at: f.ch, label: 'Face the Champ', r: 1.8 },
        belts: { at: 'trophies', label: 'Admire the belts', extra: true, up: 1.6, r: 2, run: () => k.card(g, { title: 'Twelve title defences', text: 'One belt has teeth marks. Nobody mentions them.' }) },
      }, { text: 'Make peace with the Champ' });
      k.put(g, { phil: [11.0, 0, -7.0, k.E], champ: [12.3, 0, -7.0, k.W] });
      k.frame(g, f.phil, 'two', { with: f.ch, force: true, yaw: k.N, lift: k.K.playLift });
      await k.press(g, 'Apologise to the Champ');
      await g.cut(async () => {
        await k.talk(g, ['end.3', 'end.4']);
        for (const a of [f.phil, f.stu, f.ch]) a.emote('laugh'); await k.pair(g, f.phil, f.ch, 'handshake', { yaw: k.N, wait: 1.5 });
        await g.fadeOut(0.4);
        k.car(g, 'car', 'classic', 'car', 'wrecked'); g.thing('frontdoor').open = 1;
        k.put(g, { phil: [-0.6, 0, 1.5, -0.6], stu: [0.6, 0, 1.8, -0.6] }); f.phil.emote('neutral'); f.stu.emote('neutral');
        k.pal(g, 'alan', [1.8, 0, 2.6, -0.8], 'hurt');
        g.fadeIn(0.4);
        k.put(g, { phil: [-1.6, 0, 4.6], stu: [-0.5, 0, 5.0], alan: [0.7, 0, 4.7] });
        k.go(g, { phil: [-3.4, 0, 9.5], stu: [-2.3, 0, 9.9], alan: [-1.1, 0, 9.6] }, { speed: 0.6, limit: 12 });
        k.cam(g, [-3.0, 1.6, 11.5], [-0.8, 1.4, 5.5], { fov: 34, sec: 8, to: [-4.0, 1.6, 14.5], at2: [-2.0, 1.4, 9.0] });
        await k.talk(g, 'out', { cam: false });
        await g.fadeOut(0.6);
      });
    } },
  ],
};
