// Chapter 11: Dear Diary. A sleepless night in Fiona's old bedroom.
import lines from './lines/diary.js';
import { chapter, cam, cover, L, T, rel, up, face, clear, prop, banter, cheer, twoShot, extras, offset, yawTo, mix, flatDist, clamp } from './lib/kit.js';
import { room, inBed, outOfBed, openLeaves } from './lib/room.js';
import { eyes } from './lib/director.js';
import { wiggle, steady, step, mash } from './lib/games.js';
import { harm } from './lib/tuning.js';
import { paintDiary } from './lib/pages.js';
import * as U from './lib/ui.js';

const CAM = { dist: 3.4, fov: 58 };

function furnish(g) {
  const R = room(g);
  g.thing('diary')?.show(false);
  R.clock = prop(g, 'clock', 'clock', R.clockAt || R.headWall(R.bedSide * (R.bedHalf + 2.3), 1.9), { size: [0.6, 0.9, 0.3] });
  R.poster = prop(g, 'poster', 'poster', [...offset(R.bed_r, R.bed_r[3], -R.bedSide * 0.2, 2.55, -0.3), R.bed_r[3]], { size: [0.9, 0.02, 1.2] });
  R.toys = prop(g, 'toys', 'toys', R.mantelTop(R.known ? 0.75 : -0.55), { size: [0.7, 0.35, 0.3] });
  R.doll = prop(g, 'doll', 'doll', R.mantelTop(R.known ? -0.1 : 0.6), { size: [0.2, 0.4, 0.2] });
  if (!R.chestHasTable) prop(g, 'stand', 'sidetable', [R.chestTop[0], 0, R.chestTop[2], R.chest[3]], { size: [0.8, R.chestTop[1], 0.6], data: { h: R.chestTop[1] }, solid: true });
  R.box = prop(g, 'musicbox', 'musicbox', [...R.chestTop, R.chest[3] + Math.PI], { size: [0.5, 0.32, 0.36] });
  if (!(g.stageDef.emitters || []).some(e => e.fx === 'fire')) g.emit('fire', { pos: R.hearth, size: 0.7 });
  return R;
}
const sleeper = (g, R) => inBed(g.spawn('fiona', 'fiona:nightgown', R.bed_l, { face: 'sleep' }), R.bed_l, { cover: true });
// A view of a sleeper's face from beside the pillow.
const pillow = (g, R, a, o = {}) => { const e = eyes(a), y = R.bedMid[3]; return cam(g, { pos: offset(e, y, o.r ?? R.bedSide * 1.3, o.u ?? 1.25, o.f ?? 1.1), look: up(e, -0.05), fov: o.fov || 38, on: a, dur: o.dur, to: o.dur ? { fov: (o.fov || 38) * 0.85 } : undefined }); };
const look = (g, p, from, o = {}) => cam(g, { pos: from, look: p, fov: o.fov || 35, dur: o.dur, to: o.dur ? { pos: mix(from, p, o.push ?? 0.15) } : undefined, blur: 0.6 });

// Noise made by a large ogre in a small room.
function quiet(g, R, fiona, boards) {
  const Q = { v: 0, stirred: 0, on: true, said: 0 };
  const cool = boards.map(() => 0);
  Q.add = n => { if (Q.on) Q.v = clamp(Q.v + n * harm(g) * (g.auto ? 0.3 : 1)); };
  let air = false;
  const stop = g.every(dt => {
    const a = g.player; if (!a || !Q.on) return;
    if (g.free) {
      const near = a.distTo(fiona) < 5 ? 1.6 : 1;
      if (a.speed > 5) Q.add(T.noiseRunPerSec * dt * near); else if (a.speed > 2.6 && !a.crouch) Q.add(T.noiseWalkPerSec * dt * near);
      if (!a.grounded) air = true; else if (air) { air = false; Q.add(T.noiseJump); g.sound('thud', { at: a }); g.fx('sound_rings', { pos: a.pos }); }
      boards.forEach((b, i) => {
        cool[i] -= dt;
        if (cool[i] <= 0 && flatDist(a.pos, b.pos) < T.creakRadiusM) {
          cool[i] = T.creakCoolSec; Q.add(a.crouch ? T.noiseCreak * 0.5 : T.noiseCreak);
          g.sound(b.data.squeak ? 'squeak' : 'door_creak', { pos: b.pos, rate: 1.2 }); g.fx('sound_rings', { pos: up(b.pos, 0.1) }); b.to({ state: 1 }, 0.1).then(() => b.to({ state: 0 }, 0.3));
        }
      });
    }
    Q.v = clamp(Q.v - T.noiseCalmPerSec * dt);
    g.meter('Noise', Q.v, { color: Q.v > T.stirAt ? '#e0503a' : '#e0b040' });
    if (Q.v > T.stirAt && !Q.warned) { Q.warned = true; if (!g.line) g.say(Q.said++ % 2 ? 'noise.3' : 'noise.1'); fiona.emote('confused'); }
    if (Q.v < 0.3) { Q.warned = false; fiona.emote('sleep'); }
    if (Q.v >= 1) {
      Q.stirred++; Q.v = 0.45; g.say('noise.2'); g.sound('heartbeat');
      if (Q.stirred >= 3 && g.difficulty > 0) g.fail('Fiona woke up. Tiptoe with {sneak} and avoid the squeaky toys.'.replace('{sneak}', g.input.label('sneak')));
      else g.hint('She is stirring! Stand still, or tiptoe with {sneak}.', 4);
    }
  });
  Q.stop = () => { stop(); g.meter(null); };
  return Q;
}

export default chapter({
  id: 'diary', lines, stages: ['fiona-room'], cast: ['shrek', 'fiona:nightgown', 'harold'], fx: ['fire', 'sound_rings', 'sparkle'],
  scenes: [
    { id: 'restless', title: 'Two in the Morning', film: [1762, 1798], stage: 'fiona-room', variant: 'night', async run(g) {
      const R = furnish(g), fiona = sleeper(g, R), shrek = inBed(g.hero('shrek', R.bed_r, { control: 'none', cam: CAM }), R.bed_r);
      shrek.idle('lie'); g.music('lonely', { level: 0.3 });
      const C = R.clock, bedCam = offset(R.bedMid, R.bedMid[3], R.bedSide * 0.3, 1.7, 4.2);
      await g.cinema(async () => {
        look(g, up(C.pos, 0.48), C.at(0, 0.5, 2.2), { dur: 2.5 });
        g.sound('clock_chime', { pos: C.pos }); C.to({ state: 1 }, 1.5);
        await g.wait(2.2);
        cam(g, { pos: C.at(0, 0.5, 1.9), look: up(C.pos, 0.48), fov: 35, to: { pos: bedCam, look: up(R.bedMid, 0.3), fov: 45 }, dur: 3 });
        await g.wait(1.5); await g.say('restless.1');
      });
      cam(g, { pos: offset(shrek.pos, R.bed_r[3], -R.bedSide * 0.7, 2.2, 1.7), look: mix(eyes(shrek), up(shrek.pos, 0.3), 0.45), fov: 50, blend: 0.6, on: shrek });
      await wiggle(g, { text: 'Can\'t sleep. Toss and turn with {move}', label: 'Toss', bar: 'Restless', gain: 1.3, onShake: s => { shrek.play('writhe', { dur: 0.6 }); }, update: (v, k) => { shrek.roll = k * 0.15; } });
      shrek.roll = 0;
      await g.cinema(async () => {
        look(g, up(C.pos, 0.2), C.at(-0.15, 0.25, 1.0), { dur: 3 }); C.set({ state: 1 }); C.to({ state: 2 }, 2); g.sound('cuckoo', { pos: C.pos }); g.sound('music_box', { vol: 0.4 });
        await g.wait(1.2); await g.say('restless.2');
        const P = R.poster, head = eyes(shrek);
        cam(g, { pos: offset(head, R.bed_r[3], 0, 1.7, 0.7), look: head, fov: 44, on: shrek, kind: 'close' }); await g.say('restless.3');
        shrek.show(false); cam(g, { pos: P.at(0, -2.3, -0.35), look: P.pos, fov: 48, dur: 2.5, to: { pos: P.at(0, -2.05, -0.3) } });
        await g.say('restless.4');
      });
      await g.timing({ kind: 'hold', action: 'jump', label: 'Heave yourself out of bed', window: 3 });
      await g.cinema(async () => {
        shrek.show(); cam(g, { pos: bedCam, look: mix(up(R.bedMid, 0.5), up(R.getUp, 1), 0.5), fov: 50 });
        outOfBed(shrek, R.getUp); shrek.play('stretch'); g.sound('cloth'); await g.wait(1.4);
      });
    } },

    { id: 'creep', title: 'Tiptoe', film: [1798, 1836], stage: 'fiona-room', variant: 'night', async run(g) {
      const R = furnish(g), fiona = sleeper(g, R), shrek = g.hero('shrek', R.getUp, { kit: ['sneak'], cam: CAM });
      g.music('sneak', { level: 0.25 });
      const spots = [R.between(R.getUp, R.window, 0.5), R.between(R.window, R.mantel, 0.45, 0.3), R.between(R.getUp, R.mantel, 0.55, -0.4), R.between(R.center, R.wardrobe, 0.5)];
      const boards = spots.map((p, i) => prop(g, 'squeak' + i, i % 2 ? 'squeaky' : 'creak', p, { size: [0.9, 0.05, 0.5], data: { squeak: i % 2 } }));
      g.coins([R.between(R.getUp, R.window, 0.3, 1.2), R.between(R.getUp, R.window, 0.7, 1.2), R.between(R.window, R.mantel, 0.3, 1.3), R.between(R.window, R.mantel, 0.65, 1.3), R.spot(...[R.balcony[0] + 1.5, R.balcony[2]])]);
      const Q = quiet(g, R, fiona, boards);
      g.hint('Tiptoe with {sneak}. Steer around loose boards and squeaky toys.', 6);
      const sword = prop(g, 'woodsword', 'woodsword', rel(g, R.vanity, 0.9, 0.5), { size: [0.1, 0.7, 0.1] });
      const off = extras(g, [
        [R.wardrobe, 'Peek in the wardrobe', async g => { g.sound('door_creak', { vol: 0.5 }); Q.add(0.1); await g.say('xtra.1'); }],
        [sword, 'Look at the wooden sword', 'xtra.2', 'Fiona\'s first sword'],
      ]);
      const beat = async (at, fn) => { Q.on = false; shrek.crouch = false; await g.cinema(async () => { shrek.place(at); await fn(); }); Q.on = true; };
      const insert = (p, from, o) => { shrek.show(false); look(g, p, from, o); };
      await g.gather({
        window: { at: R.window, label: 'Look outside', r: 1.6, run: () => beat(R.window, async () => {
          shrek.place(rel(g, R.window, 0, -0.5));
          cam(g, { pos: shrek.at(1.0, 2.1, -2.4), look: shrek.at(0, 2.6, 20), fov: 45, dur: 3, to: { pos: shrek.at(0.9, 2.1, -1.6) } });
          await g.wait(1); cam(g, { pos: shrek.at(-0.6, 2.0, 2.3), look: up(eyes(shrek), -0.08), fov: 36, dur: 3, to: { pos: shrek.at(-0.55, 2.0, 2.1) }, blur: 0.6, on: shrek, kind: 'close' }); await g.say('creep.1', { move: 'sigh' });
        }) },
        fire: { at: rel(g, R.mantel, R.known ? 0.9 : -0.8, 0), label: 'Warm your hands', r: 1.3, run: () => beat(rel(g, R.mantel, 0, -0.7), async () => {
          cam(g, { pos: offset(R.hearth, R.mantel[3], 0.9, 0.3, -0.5), look: up(eyes(shrek), -0.25), fov: 55, dur: 2.5, to: { fov: 50 }, on: shrek });
          shrek.play('sigh', { dur: 1.6 }); g.sound('fire_whoosh', { vol: 0.3 }); await g.wait(1.5);
          const t = up(R.toys.pos, 0.15); insert(t, R.toys.at(0.15, 0.3, 1.1), { dur: 3 }); await g.say('creep.2'); shrek.show();
        }) },
        doll: { at: rel(g, R.mantel, R.known ? -0.9 : 0.9, 0), label: 'Squeeze the doll', r: 1.3, run: async () => {
          await beat(rel(g, R.mantel, R.known ? -0.3 : 0.6, -0.4), async () => {
            insert(up(R.doll.pos, 0.22), R.doll.at(-0.25, 0.3, 0.9), { dur: 3 }); shrek.play('take'); g.sound('squeak');
            R.doll.to({ state: 1 }, 0.2, 'back'); await g.say('creep.3'); R.doll.to({ state: 0 }, 0.3); shrek.show();
            shrek.turn(R.center, true); g.cam.frame(shrek, 'close', { dur: 2 }); await g.say('creep.4');
          });
          Q.add(0.25);
        } },
      }, { text: 'Look around without waking Fiona', counter: 'Nosiness', hint: 'Follow the markers. {sneak} keeps you quiet.' });
      off(); Q.stop(); g.feat(1 - Q.stirred * 0.4); if (!Q.stirred) cheer(g, 200, 'Light on your feet!');
    } },

    { id: 'box', title: 'The Music Box', film: [1836, 1856], stage: 'fiona-room', variant: 'night', async run(g) {
      const R = furnish(g), fiona = sleeper(g, R), at = clear(g, R.chest, 0.4, 0);
      const shrek = g.hero('shrek', clear(g, R.mantel, 0.4, 0), { kit: ['sneak'], cam: CAM, yaw: yawTo(R.mantel, at) });
      g.music('mystery', { level: 0.3 }); const glint = g.emit('sparkles', { pos: up(R.box.pos, 0.4), size: 0.4 });
      await g.use(at, 'Open the carved box', { text: 'See what is in the corner', r: 1.8 }); glint.stop();
      const B = R.box, top = up(B.pos, 0.25), back = clear(g, B.at(0.9, 0, 1.3), 0.4, 0), stand = [...back.slice(0, 3), yawTo(back, B.pos)];
      const peek = (r, u, f, o) => { shrek.show(false); look(g, top, B.at(r, u, f), o); };
      const side = () => { shrek.show(); cover(g, shrek, 'medium', { angle: -0.7 }); };
      await g.cinema(async () => { shrek.place(stand); peek(-0.5, 0.7, 1.2, { dur: 2 }); await g.say('box.1', { move: 'reach' }); B.to({ state: 1 }, 0.4, 'back'); g.sound('music_box', { pos: B.pos }); g.fx('sound_rings', { pos: top }); g.music('none', { fade: 0.1 }); });
      side(); shrek.emote('shock'); g.say('box.2', { wait: false });
      const stopTune = g.every((dt, r, t) => { if (Math.floor(t.t / 1.6) !== t.k) { t.k = Math.floor(t.t / 1.6); g.sound('music_box', { pos: B.pos, vol: 0.8 }); g.fx('sparkle', { pos: top, scale: 0.4 }); } });
      await g.timing({ kind: 'mash', label: 'Shut the lid!', count: 7, window: 2.5 });
      stopTune(); B.set({ state: 0 }); g.sound('thud', { pos: B.pos }); g.shake(0.25); shrek.emote('fear');
      // Freeze while she stirs.
      pillow(g, R, fiona, { fov: 44 }); fiona.emote('confused'); fiona.emote('pain', 0.6);
      await g.minigame({ kind: 'freeze', state: { text: 'Don\'t move a muscle!', v: 0, bars: [{ label: 'Hold your breath', v: 0, color: '#8ab8ff' }] },
        update(s, dt, g, i) {
          const moving = Math.hypot(i.x, i.y) > 0.3 || i.any;
          if (moving && s.t > 0.5) { if (!s.bad) { g.sound('heartbeat'); g.say('noise.2', { wait: false }); } s.bad = true; s.v = Math.max(0, s.v - dt * 1.5); } else { s.bad = false; s.v += dt / 3; }
          s.bars[0].v = s.v; s.bars[0].color = s.bad ? '#e0503a' : '#8ab8ff';
          if (moving && s.t > 0.5) s.twitch = (s.twitch || 0) + dt;
          if (s.v >= 1 || s.t > 12 || (g.quick && s.t > 0.5)) return { won: true, score: clamp(1 - (s.twitch || 0)) };
        }, bot() {}, draw: U.frame });
      fiona.emote('sleep');
      await g.cinema(async () => { shrek.turn(R.center, true); g.cam.frame(shrek, 'close', { dur: 2 }); shrek.emote('neutral'); await g.say('box.3', { move: 'sigh' }); });
      shrek.show(false); cam(g, { pos: B.at(-0.3, 1.0, 1.5), look: up(B.pos, 0.25), fov: 38 }); B.to({ state: 0.35 }, 0.5); g.sound('click', { vol: 0.5 });
      await steady(g, { text: 'Ease the book out without a sound. Balance with {move}', bar: 'Steady hands', goal: 'Lift', dur: 3.5, slipSound: 'music_box', update: (d, p) => { B.data.lift = p; B.data.tilt = d; } });
      shrek.show(); cheer(g, 100);
    } },

    { id: 'pages', title: 'Dear Diary', film: [1856, 1898], stage: 'fiona-room', variant: 'night', async run(g) {
      const R = furnish(g); sleeper(g, R);
      const at = clear(g, R.between(R.chest, R.center, 0.5), 0.4, 0), shrek = g.hero('shrek', at, { control: 'none', cam: CAM, held: { hand_r: 'diary' } });
      shrek.turn(R.center, true); shrek.idle('read'); g.music('tender', { level: 0.35 });
      const D = { page: 0, turn: 0, show: 0, shake: 0 };
      const ov = g.overlay({ kind: 'diary', paint: (c, w, h, s, g) => paintDiary(c, w, h, D, g) });
      const low = () => g.aspect > 1.5 ? cam(g, { pos: shrek.at(0.6, 1.5, 3.0), look: shrek.at(-1.3, 1.72, 0), fov: 44, blur: 0.5, on: shrek }) : cam(g, { pos: shrek.at(0.4, 1.2, 3.2), look: shrek.at(0, 0.9, 0), fov: 42, blur: 0.6 });
      const flip = async (n, dur = 0.35) => { g.sound('page_turn', { rate: 0.95 + g.rand() * 0.15 }); await g.tween(dur, u => { D.turn = u; if (u > 0.5) D.page = n; }, 'linear'); D.turn = 0; D.page = n; };
      const next = label => step(g, { text: '{act} ' + label, label: 'Turn', wait: 0.3 });
      low(); g.grade({ dream: 0.12 }); await g.tween(0.5, u => { D.show = u; }, 'linear');
      await g.say('pages.1'); await next('to turn the page'); await flip(1); await g.say('pages.2');
      await g.tween(0.25, u => { D.show = 1 - u; }); g.cam.frame(shrek, 'close', { dur: 2 }); await g.say('pages.3');
      low(); await flip(2, 0.01); await g.tween(0.3, u => { D.show = u; }, 'linear'); await g.say('pages.4');
      await next('to turn the page'); await flip(3); await g.say('pages.5');
      await next('to keep reading'); g.music('tension', { level: 0.4 }); await flip(4, 0.25);
      const B = banter(g); B.add('pages.6', 'pages.7');
      await g.minigame({ kind: 'flip', stick: false, buttons: ['act'], labels: { act: 'Flip' }, tap: true, state: { text: 'Flip faster! Tap {act}', n: 0, bars: [{ label: 'Pages about Prince Charming', v: 0, color: '#e05a90' }] },
        update(s, dt, g, i) {
          if (g.quick && s.t > 0.6) return { won: true, score: 1 };
          if (mash(s, i, g, dt)) { s.n += T.flipPerPress; s.count = (s.count || 0) + 1; D.page = 4 + (s.count % 4); D.turn = 0.01; g.sound('page_turn', { rate: 1 + s.n * 0.04, vol: 0.7 }); }
          if (D.turn > 0) { D.turn += dt * 6; if (D.turn >= 1) D.turn = 0; }
          s.n = Math.max(0, s.n - T.flipDecayPerSec * 0.5 * dt) + (s.t > 12 ? dt * 3 : 0);
          const u = clamp(s.n / T.flipNeed); s.bars[0].v = u; D.shake = u; g.intensity(0.4 + u * 0.6); g.grade({ vignette: u * 0.6 });
          if (u >= 1) return { won: true, score: clamp(1.6 - s.t / 10, 0.4, 1) };
        }, bot(s, i) { const k = Math.floor(s.t * 5); if (k !== s.k) { s.k = k; i.tap('act'); } }, draw: U.frame });
      await B.flush(4); B.stop(); D.turn = 0; D.shake = 0;
      await g.tween(0.2, u => { D.show = 1 - u; }); if (g.ui.overlay === ov) g.overlay(null);
      g.music('none', { fade: 0.2 }); g.grade({ dream: 0, vignette: 0.5 });
      await g.cinema(async () => { g.sound('sting_drama'); cover(g, shrek, 'close', { dur: 2.5, push: 0.1, angle: 0.15 }); shrek.emote('shock'); await g.wait(0.6); await g.say('pages.8'); });
    } },

    { id: 'knock', title: 'A Knock at the Door', film: [1898, 1959], stage: 'fiona-room', variant: 'night', async run(g) {
      const R = furnish(g), fiona = sleeper(g, R), door = g.prop('door');
      const shrek = g.hero('shrek', clear(g, R.center, 0.4, 0), { cam: CAM, held: { hand_r: 'diary' }, control: 'none' });
      shrek.turn(R.door, true); g.music('none');
      const inside = clear(g, rel(g, R.door, 0, 2.5), 0.4, 0);
      await g.cinema(async () => {
        g.cam.frame(shrek, 'medium'); g.sound('knock', { pos: door.pos }); await g.wait(0.5); shrek.play('startle'); shrek.hold(null);
        const d = prop(g, 'dropped', 'diary', up(shrek.at(0.2, 0, 0.5), 1.2), { size: [0.25, 0.06, 0.3] }); await d.to({ pos: [d.pos[0], 0, d.pos[2]] }, 0.35, 'in'); g.sound('thud', { vol: 0.5 });
        cam(g, { pos: shrek.at(1.2, 2.2, -2.5), look: up(door.pos, 1.4), fov: 45 }); g.sound('knock', { pos: door.pos }); await g.wait(0.8);
      });
      g.setControl('free');
      await g.use(inside, 'Answer the door', { text: 'See who is knocking', r: 2 });
      // The king steps just inside, clear of the doorway.
      const hasHall = !!g.stageDef.marks.corridor, out = offset(door.pos, R.door[3], 0, 0, -0.9), step_ = offset(door.pos, R.door[3], 0, 0, 1.5);
      const hAt = hasHall ? [out[0], 0, out[2], R.door[3]] : [R.door[0], 0, R.door[2], R.door[3]];
      const harold = g.spawn('harold', hAt, { visible: false });
      await g.cinema(async () => {
        shrek.place([...inside.slice(0, 3), yawTo(inside, hAt)]); shrek.play('open_door'); g.sound('door_open', { pos: door.pos });
        harold.show(); cam(g, { pos: shrek.at(1.1, 2.1, -2.2), look: up(hAt, 1.5), fov: 42 });
        await door.to({ state: 1 }, 0.7); openLeaves(g, R); face(shrek, harold); g.music('awkward', { level: 0.35 });
        if (hasHall) { await harold.walk([step_[0], 0, step_[2]], { timeout: 2 }); face(shrek, harold); }
        g.cam.frame(harold, 'medium', { from: shrek }); await g.say('knock.1');
        const pick = await g.choose([{ line: 'knock.2', value: 'joke' }, { line: 'xopt.1', value: 'gruff' }, { line: 'xopt.2', value: 'kind' }], { prompt: 'The king is at the door', key: 'greet' });
        g.memo.potGreet = pick;
        if (pick === 'gruff') await g.talk(['xopt.3']);
        await g.talk(L('knock', 3, 5));
        twoShot(g, harold, shrek, { dur: 5 });
        await g.say('knock.6', { move: 'present' }); await g.wait(0.5); await g.say('knock.7');
        await g.talk(['knock.8', 'knock.9'], { shots: ['close', 'ots'] });
        pillow(g, R, fiona, { fov: 36, dur: 2.5, r: R.bedSide * 1.6, u: 1.3, f: 1.8 }); shrek.lookAt(fiona); g.music('tender', { level: 0.3 });
        await g.wait(1.8); shrek.lookAt(harold);
        cover(g, shrek, 'close', { from: harold }); await g.say('knock.10', { move: 'nod' });
        g.cam.frame(harold, 'medium', { from: shrek }); await g.say('knock.11');
        g.music('scheme', { level: 0.5 }); harold.emote('sly'); await g.wait(0.8);
        await g.fadeOut(1);
      });
    } },
  ],
});
