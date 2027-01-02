// Chapter 13: One Teardrop.
import lines from './lines/teardrop.js';
import { label, chapter, cam, view, cover, L, T, N, S, E, W, rel, pos, up, face, faceAll, clear, prop, banter, pals, gatherAt, settle, hop, bonk, cheer, twoShot, extras, note, coinPath, coinRing, take, fairy, perch, offset, yawTo, mix, flatDist, clamp, damp, lerp, angle } from './lib/kit.js';
import { catcher, resist, roam, charge } from './lib/games.js';
import { harm } from './lib/tuning.js';
import * as U from './lib/ui.js';

const SEAT = [-6, 0, 4.75, S];
function sit(shrek) { shrek.mode = 'fixed'; shrek.place(SEAT); shrek.data.seat = 0.55; shrek.idle('sit_slump'); }
function stand(shrek, at = [-6, 0, 6, S]) { shrek.mode = 'ground'; delete shrek.data.seat; shrek.idle('idle'); shrek.place(at); }
const carving = g => prop(g, 'carve', 'carving', [7.75, 1.3, -7.75, yawTo([9, 0, -9], [0, 0, 0])], { size: [0.6, 0.8, 0.05] });

// Room above Donkey's head while he rears.
const rearShot = (g, d, a) => view(g, offset(d.pos, d.yaw + a, 0, 1.4, 4.6), up(d.pos, 1.35), { fov: 42, skip: [d] });

function trio(g, o = {}) {
  carving(g);
  const shrek = g.hero('shrek:torn', [-3, 0, 6, E], { control: 'none', ...o });
  const donkey = g.spawn('donkey', [0, 0, 6, W]), puss = g.spawn('puss', [-1, 0, 9.5, N]);
  return [shrek, donkey, puss];
}

export default chapter({
  id: 'teardrop', lines, stages: ['forest'], cast: ['shrek:torn', 'donkey', 'puss', 'godmother'], fx: ['tears', 'bubble_burst', 'glitter', 'magic_aura'],
  scenes: [
    { id: 'scruff', title: 'By the Scruff', film: [2101, 2130], stage: 'forest', variant: 'day', async run(g) {
      carving(g);
      const shrek = g.hero('shrek:torn', [0, 0, 2, N], { control: 'none' }), donkey = g.spawn('donkey', [-2.2, 0, 1.5]), puss = g.spawn('puss', [0, 0, 0.6, S], { pose: 'cower' });
      donkey.turn(puss, true); g.music('comedy', { level: 0.3 });
      await g.cinema(async () => {
        cam(g, { pos: [2.6, 1.3, -1.8], look: [-0.6, 1.0, 1.4], fov: 45 });
        puss.idle('idle'); puss.play('startle'); g.sound('meow'); await g.wait(0.7);
      });
      // The cat makes a run for it.
      g.setControl('free'); g.abilities('run'); donkey.follow(shrek, { gap: 3 }); g.music('comedy', { level: 0.6 });
      const lap = [[-4, 0, -6], [-9, 0, -9], [-3, 0, -11], [3, 0, -6], [0, 0, 0.6]];
      coinPath(g, [puss.pos, ...lap], 3);
      await g.challenge('chase', { target: puss, path: lap, speed: 6.5, hold: 0.7, minTime: 4, text: 'Catch the cat before he scarpers!', label: 'Closing in', onPoint: i => { if (i % 2) g.sound('meow', { at: puss, vol: 0.6 }); } });
      g.music('comedy', { level: 0.3 }); g.pickups = [];
      await g.cinema(async () => {
        donkey.leader = null; shrek.place([0, 0, 2, N]); donkey.place([-3.0, 0, 1.6]); puss.place([0, 0, 0.8, S]); donkey.turn(puss, true);
        cam(g, { pos: [2.6, 1.3, -1.8], look: [-0.6, 1.0, 1.4], fov: 45 });
        // Dangled from one raised fist, off to the side so both faces show.
        const grip = [0.8, 1.08, 0.4];
        shrek.play('draw', { hold: true, upper: true, dur: 0.5 }); await g.wait(0.35); puss.ride(shrek, grip, { pose: 'hang', yaw: 0.45 });
        shrek.lookAt(puss); puss.lookAt(shrek);
        const both_ = () => cam(g, { pos: shrek.at(0.9, 1.8, 3.3), look: shrek.at(0.4, 1.65, 0.3), fov: 36, on: [shrek, puss] });
        const cat = (d = 1.3) => cam(g, { pos: shrek.at(0.8 - d * 0.3, 1.75, 0.4 + d * 0.95), look: shrek.at(0.8, 1.68, 0.4), fov: 34, on: puss, kind: 'close', blur: 0.55 });
        const ogre = () => cam(g, { pos: shrek.at(-0.9, 2.0, 2.5), look: shrek.at(0.05, 1.85, 0.3), fov: 34, on: shrek, kind: 'close', blur: 0.55 });
        both_(); await g.say('scruff.1');
        await g.choose([{ text: 'Let Donkey decide', value: 'd' }, { text: 'Give him a little shake', value: 's' }], { prompt: 'What to do with the cat?' }).then(async v => { if (v === 's') { g.sound('meow'); g.shake(0.15); await g.tween(0.7, u => { puss.mount.seat = [grip[0], grip[1] + Math.sin(u * 30) * 0.05, grip[2]]; }, 'linear'); puss.mount.seat = grip; } });
        cover(g, donkey, 'close', { from: shrek }); donkey.lookAt(puss); await g.say('scruff.2');
        cat(); await g.say('scruff.3'); await g.say('scruff.4');
        both_(); await g.say('scruff.5');
        g.music('none', { fade: 0.1 }); g.sound('sting_drama');
        ogre(); await g.say('scruff.6'); cat(1.05); await g.say('scruff.7');
        shrek.lookAt(null); puss.lookAt(null); donkey.lookAt(null); shrek.stopMove();
        cam(g, { pos: [2.6, 1.7, -2.8], look: [-1.2, 1.2, 1.4], fov: 48 });
        puss.dismount(shrek.at(0.3, 0, 1.2)); puss.pos[1] = 0; g.sound('thud', { vol: 0.5 }); g.fx('land_dust', { pos: puss.pos, scale: 0.5 }); puss.play('land');
        shrek.emote('sad'); await g.wait(0.8);
      });
    } },

    { id: 'rock', title: 'Some Fatherly Welcome', film: [2130, 2168], stage: 'forest', variant: 'golden', async run(g) {
      carving(g);
      const shrek = g.hero('shrek:torn', [2, 0, -2, -2], { kit: 'walk', speed: 0.6, face: 'sad' }); const [donkey] = pals(g, shrek, ['donkey']);
      const puss = g.spawn('puss', [3.5, 0, 2, W]);
      g.music('sorrow', { level: 0.4 });
      coinPath(g, [[1, 0, 0], [-5, 0, 6]], 5);
      const onion = prop(g, 'onion', 'onion', [8.2, 0, 8.5], { size: [0.3, 0.3, 0.3] });
      const off = extras(g, [[onion, 'A wild onion', async g => { g.sound('pickup'); onion.show(false); g.memo.potOnion = 1; await note(g, 'Wild onion', 'Layers. Onions have layers. You pocket it for later.', 3); }, 'Layers']]);
      await g.use('rock', 'Sit down', { text: 'Find somewhere to sit', r: 2.2 });
      off();
      await g.cinema(async () => {
        donkey.leader = null; sit(shrek); donkey.place([-3.2, 0, 6.2]); donkey.turn(shrek, true); puss.place([-1.5, 0, 9.5]); puss.turn(shrek, true);
        cam(g, { pos: [-3.6, 1.35, 11.6], look: [-5.0, 1.05, 5.3], fov: 32, dur: 4, to: { pos: [-3.9, 1.3, 10.9] }, on: [shrek, donkey] });
        await g.say('rock.1');
        await g.talk(L('rock', 2, 4), { shots: ['close', 'close', 'medium'] });
        g.cam.frame(puss, 'full', { from: shrek, zoom: 1.3 }); await g.say('rock.5', { move: 'point' });
        shrek.lookAt(puss); donkey.lookAt(puss); donkey.emote('angry');
        cam(g, { pos: [-5.2, 1.3, 12.4], look: [-3.6, 0.9, 7], fov: 42 }); await g.wait(0.8);
        g.cam.frame(puss, 'medium', { from: shrek, zoom: 1.2 }); await g.say('rock.6', { move: 'shrug' }); donkey.emote('neutral');
        await g.talk(['rock.7', 'rock.8'], { shots: ['two', 'close'] });
        cover(g, shrek, 'close', { dur: 2.5, push: 0.1 }); g.music('wonder', { level: 0.4 }); await g.say('rock.9');
      });
    } },

    { id: 'tears', title: 'Think Sad Thoughts', film: [2168, 2208], stage: 'forest', variant: 'golden', async run(g) {
      const [shrek, donkey, puss] = trio(g);
      shrek.hold('card'); g.music('comedy', { level: 0.4 });
      await g.cinema(async () => {
        shrek.idle('read'); cam(g, { pos: shrek.at(0.9, 1.9, 3.4), look: shrek.at(0, g.aspect > 1 ? 2.15 : 2.1, 0), fov: 44, on: shrek }); label(g, 'The Fairy Godmother', 'Wishes, wonders and weddings. Joy is only one teardrop away.');
        await g.say('tears.1'); g.overlay(null); shrek.idle('idle');
        await g.talk(['tears.2'], { shots: ['two'] });
      });
      // Every sad story bounces off.
      const tries = { a: ['xtry.1', 'xtry.2'], b: ['xtry.3', 'xtry.4'] };
      g.meter('Donkey\'s tears', 0.02, { color: '#6ab8ff' });
      for (let n = 0; n < 2; n++) {
        const opts = Object.keys(tries).map(k => ({ text: g.lines[tries[k][0]].text, value: k }));
        if (n) opts.push({ text: 'Let Donkey think of his own', value: 'own' });
        twoShot(g, shrek, donkey, { side: -1 });
        const k = await g.choose(opts, { prompt: 'Make Donkey cry', auto: n ? opts.length - 1 : 0 });
        if (k === 'own') break;
        await g.cinema(() => g.talk(tries[k], { shots: ['ots', 'close'] }), { keepCamera: true }); delete tries[k];
      }
      await g.cinema(async () => {
        puss.place([4, 0, 7.5]); puss.turn(donkey, true);
        await g.talk(L('tears', 3, 6), { shots: ['close', 'ots', 'close', 'medium'] });
      }, { keepCamera: true });
      g.meter(null);
      // Puss takes matters into his own paws.
      puss.place([9, 0, 11]); puss.turn(donkey, true); donkey.place([0, 0, 6, W]);
      take(g, puss, { kit: ['sneak'], cam: { dist: 3, pitch: -0.3, blend: 0.6 } }); g.banner('Play as Puss', 'Creep up behind Donkey', 2.2);
      g.music('sneak', { level: 0.5 });
      const B = banter(g); B.add('tears.7');
      const crept = await roam(g, { kind: 'creep', text: 'Creep up behind Donkey. Freeze when he glances back!', target: donkey, state: { alarm: 0, look: 0, next: 1.6, caught: 0 },
        update(s, dt, g) {
          s.next -= dt;
          if (s.next <= 0 && !s.look) { s.look = 1.8; s.warn = 0.7; g.sound('tick'); }
          if (s.look > 0) {
            s.look -= dt; s.warn -= dt;
            if (s.warn <= 0) { donkey.lookAt(puss); donkey.turn(-2.6); if (puss.speed > 0.6 && !g.auto) s.alarm += dt * 1.6 * harm(g); }
            if (s.look <= 0) { s.look = 0; donkey.lookAt(shrek); donkey.turn(W); s.next = g.rand.range(1.8, 3); }
          }
          s.alarm = clamp(s.alarm - dt * 0.25); g.meter('Suspicion', s.alarm, { color: '#e0503a' });
          if (s.alarm >= 1) { s.alarm = 0.2; s.caught++; g.sound('sting_comic'); puss.place([6, 0, 11]); puss.turn(donkey, true); g.toast('Spotted! Try again.'); }
          return puss.distTo(donkey) < 1.5;
        },
        bot(s, i, g, t) { if (!s.look) g.botWalk(donkey, t); else t.stuck = 0; },
        finish() { puss.place([1.2, 0, 6.2]); },
        paint(c, w, h, s, g) {
          if (s.look > 0) { const q = U.project(g, up(donkey.pos, 2), w, h); if (q[2] > 0) { U.disc(c, q[0], q[1], 20, s.warn > 0 ? '#ffc040' : '#ff5040'); c.fillStyle = '#fff'; c.beginPath(); c.ellipse(q[0], q[1], 13, 8, 0, 0, 7); c.fill(); U.disc(c, q[0], q[1], 5, '#222'); } }
        } });
      g.feat(1 - crept.caught * 0.35); B.stop(); donkey.lookAt(null); donkey.turn(W, true); puss.crouch = false; puss.place([0.5, 0, 7.0]); puss.turn(donkey, true); g.setControl('none');
      cam(g, { pos: [-1.4, 1.0, 10.6], look: [0, 0.85, 6.3], fov: 36 });
      await g.timing({ action: 'act', label: 'Stomp on his hoof!', window: 2.2 });
      await g.cinema(async () => {
        puss.play('stomp'); await g.wait(0.4); bonk(g, donkey, { sound: 'thud', shake: 0.4 }); donkey.play('rear'); g.sound('bray');
        rearShot(g, donkey, 1.0); await g.say('tears.8');
      }, { keepCamera: true });
      g.possess(shrek, { control: 'none' }); shrek.place([-2.6, 0, 6, E]); donkey.emote('cry'); puss.place([1.6, 0, 5]);
      cam(g, { pos: [-1.0, 1.5, 11.6], look: [-1.2, 1.2, 6], fov: 36 });
      await catcher(g, { text: 'Catch a tear on the card with {move}', need: 2, fall: 2, sound: 'shimmer', missSound: 'splash', dropSound: 'tick', color: '#f8d8ec', onCatch: () => g.fx('sparkle', { pos: shrek.at(0.2, 1.2, 0.6) }) });
      g.fx('tears', { actor: donkey }); cheer(g, 100, 'One teardrop!');
      await g.wait(0.8);
    } },

    { id: 'bubble', title: 'Leave a Message', film: [2208, 2241], stage: 'forest', variant: 'golden', async run(g) {
      const [shrek, donkey, puss] = trio(g, { held: { hand_r: 'card' } });
      donkey.place([-3.8, 0, 3.0]); puss.place([-2.6, 0, 8]);
      const at = [1.5, 1.2, 6.5];
      g.music('fairy', { level: 0.5 });
      const bub = prop(g, 'bubble', 'bubble', shrek.at(0.2, 1.3, 0.7), { size: [2.6, 2.6, 2.6], scale: 0.05 });
      let gm;
      await g.cinema(async () => {
        faceAll([shrek, donkey, puss], at);
        cam(g, { pos: [-5, 2.4, 13.5], look: [-0.5, 1.8, 6.5], fov: 48 });
        g.sound('magic'); g.fx('fairy_dust', { pos: bub.pos });
        await bub.to({ pos: [at[0], at[1] - 0.4, at[2]], scale: 1 }, 1.6, 'back');
        gm = fairy(g, [...at, yawTo(at, shrek.pos)], { fx: { ghost: 0.5, glow: 0.3 } }); g.fx('conjure', { actor: gm });
        shrek.hold(null); shrek.emote('awe');
        cam(g, { pos: [-2.6, 2.3, 9.4], look: up(at, 0.9), fov: 42, dur: 8, to: { pos: [-2.2, 2.3, 9.1] } });
        await g.talk(L('bubble', 1, 3), { cam: false });
      }, { keepCamera: true });
      await g.use(null, 'Pop the bubble');
      await g.cinema(async () => {
        cam(g, { pos: [-5, 2.2, 13], look: [-1, 1.6, 6.5], fov: 48 });
        g.fx('bubble_burst', { pos: gm.chest, scale: 1.5 }); g.fx('glitter', { pos: gm.chest }); g.sound('bubble_pop'); gm.remove(); bub.remove(); shrek.emote('neutral');
        await g.wait(0.8); face(shrek, donkey); g.music('adventure', { level: 0.6 });
        await g.talk(['bubble.4'], { shots: ['medium'] });
        rearShot(g, donkey, -1.0); donkey.play('rear'); await g.say('bubble.5');
      });
    } },

    { id: 'eyes', title: 'Those Eyes', film: [2241, 2292], stage: 'forest', variant: 'golden', async run(g) {
      const [shrek, donkey, puss] = trio(g);
      shrek.place([0, 0, 0, N]); donkey.place([1.8, 0, -1, N]); puss.place([0, 0, 3.5, N]);
      g.music('adventure', { level: 0.4 });
      await g.cinema(async () => {
        shrek.walk([0, 0, -3]); donkey.walk([1.8, 0, -4]); puss.run([0, 0, 0.5]);
        cam(g, { pos: [0.9, 0.6, -1.2], look: puss, fov: 42, track: true });
        await g.say('eyes.1'); shrek.place([0, 0, -2.8]); donkey.place([2.0, 0, -3.6]); puss.place([0, 0, 0.3]); face(shrek, puss); donkey.turn(puss, true);
        await g.talk(['eyes.2'], { shots: ['low'] });
        cover(g, puss, 'high', { from: shrek, zoom: 0.95 }); await g.say('eyes.3');
        await g.talk(['eyes.4'], { shots: ['medium'] });
        donkey.walk([2.4, 0, -7]);
        puss.play('hat_off'); puss.idle('beg');
        await g.wait(0.8); donkey.halt(); donkey.turn(shrek, true); await g.talk(['eyes.5'], { shots: ['close'] });
      }, { keepCamera: true });
      // Resistance is futile.
      g.music('tender', { level: 0.6 }); puss.emote('pleading'); puss.turn(shrek, true);
      const base = puss.at(0, 1.0, 1.3), near = puss.at(0, 0.72, 0.75), eye = puss.at(0, 0.6, 0.07); let melt = 0;
      g.cam.drive(c => { c.pos = mix(base, near, melt); c.look = eye; c.fov = 38; }, { blur: 0.6 });
      await resist(g, { text: 'Don\'t look into those eyes! Mash {act}', bar: 'Ogre toughness', update: (v, g, dt) => { melt = damp(melt, 1 - v, 3, dt); puss.effect('bigeyes', 0.4 + 0.6 * melt); g.grade({ dream: melt * 0.5 }); } });
      g.fx('hearts', { actor: shrek }); g.sound('crowd_aww', { vol: 0.5 });
      await g.cinema(async () => {
        g.grade({ dream: 0 });
        g.cam.frame(shrek, 'low', { from: puss }); shrek.emote('love'); await g.say('eyes.6');
        donkey.place(shrek.at(-2.2, 0, 1.2)); donkey.turn(shrek, true);
        shrek.play('pickup'); await g.wait(0.5); puss.effect('bigeyes', 0); puss.emote('smirk'); puss.ride(shrek, 'carry', { pose: 'carried' }); shrek.idle('carry');
        await g.talk(['eyes.7', 'eyes.8'], { shots: ['medium', 'close'] });
        g.sound('purr'); cover(g, shrek, 'close', { zoom: 1.5, angle: -0.5 }); await g.say('eyes.9'); shrek.emote('neutral');
      });
      perch(puss, shrek); shrek.idle('idle'); g.setControl('free'); g.abilities('walk');
      donkey.follow(shrek, { gap: 2.5 }); g.music('travel', { level: 0.5 });
      const B = banter(g); B.add(1, 'eyes.10');
      coinPath(g, [shrek.pos, 'path3', [1, 0, -36]], 6);
      const off = extras(g, [[[7, 0, -6.5], 'Admire the carving', g => note(g, 'A freshly carved "P"', 'Surprisingly neat penmanship for someone with no thumbs.', 3), 'Signed, P']]);
      await g.reach('path3', { text: 'Set off to find the Fairy Godmother', r: 3 });
      off(); await B.flush(4);
      await g.cinema(async () => {
        donkey.leader = null; shrek.walk('exit'); donkey.walk([1.5, 0, -44]);
        await cam(g, { pos: [3, 1.5, -18], look: shrek, fov: 45, track: true, to: { pos: [4, 9, -16] }, dur: 3 });
        await g.fadeOut(0.8);
      });
    } },
  ],
});
