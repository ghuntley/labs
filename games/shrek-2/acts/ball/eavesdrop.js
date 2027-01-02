// Chapter 20: Overheard.
import lines from './lines/eavesdrop.js';
import * as K from './lib/kit.js';
import { L, N, S, E, W, HERO, STEED, npc, prop, say, line, scene, shot, push, glide, rel, chase, two, up, off, P, mix, lerp, clamp, damp } from './lib/kit.js';
import { fill, eavesdrop, barrage } from './lib/games.js';
import { ROAD, MURK } from './stages/road.js';
import { lattice } from './lib/ui.js';

const CAM = { dist: 3.8, fov: 58 };
// Puss on the left of frame, Shrek in the middle, Donkey on the right, as seen from behind the bar.
const SEAT = { shrek: [0, 0, -3.05, N], donkey: [-1.7, 0, -2.3, N], puss: [1.1, 1.1, -3.85, -2.2] };
const FRONT = { pos: [0.3, 1.75, -5.6], look: [-0.2, 1.45, -3], fov: 50 };

function tavern(g) {
  const hook = K.sit(npc(g, 'hook', 'piano'), null, 0.5, 'play_piano');
  const doris = npc(g, 'doris', [1.9, 0, -5.2, -0.5]);
  const folk = [npc(g, 'pirate', 'table1', { held: { hand_r: 'tankard' } }), npc(g, 'witch', 'table2'), npc(g, 'treant', [-5.4, 0, 2.5, E]), npc(g, 'pirate2', 'pirate', [6.2, 0, -0.4, W], { held: { hand_r: 'tankard' } }), npc(g, 'witch2', 'witch', [-6.6, 0, 4.8, 2.4])];
  const jug = prop(g, 'jug', 'milkjug', [0.6, 1.1, -4.1]);
  return { hook, doris, folk, jug };
}
function trio(g, o = {}) {
  const shrek = g.hero(HERO, SEAT.shrek, { cam: CAM, control: 'none', ...o });
  const donkey = npc(g, STEED, SEAT.donkey), puss = npc(g, 'puss', SEAT.puss, { mode: 'fixed' });
  K.sit(shrek, null, 0.75, 'sit_slump'); shrek.hold('mug'); puss.hold('mug'); shrek.emote('sad', 0.7);
  return { shrek, donkey, puss };
}
// Angles from behind the bar.
const ANG = {
  shrek: [{ pos: [0.5, 1.6, -5.1], look: [0, 1.5, -3], fov: 34 }, { pos: [-0.7, 1.55, -4.9], look: [0, 1.5, -3], fov: 30 }],
  donkey: [{ pos: [-0.6, 1.9, -5.3], look: [-1.6, 1.8, -3.3], fov: 40 }, FRONT],
  puss: { pos: [0.5, 1.75, -5.2], look: [1.1, 1.65, -3.85], fov: 32 },
  doris: [{ pos: [0.9, 1.75, -2.6], look: [1.9, 1.65, -5.2], fov: 36 }, { pos: [2.6, 1.7, -2.4], look: [1.2, 1.5, -4.6], fov: 44 }],
};
const bouncers = g => [npc(g, 'brute1', 'henchman', [8.2, 0, -2.4, W], { pose: 'arms_crossed' }), npc(g, 'brute2', 'henchman', [8.2, 0, 0.5, W], { pose: 'arms_crossed' })];

export default {
  id: 'eavesdrop', lines, stages: ['tavern', 'bal-road'],
  cast: [HERO, STEED, 'puss', 'doris', 'hook', 'pirate', 'witch', 'treant', 'harold:cloak', 'harold', 'henchman', 'godmother', 'charming:disguise', 'guard', 'horseman', 'horse:armored'],
  moves: ['sit_slump', 'play_piano', 'drink', 'sneak', 'ride_gallop'], fx: ['wand_bolt', 'magic_burst', 'hearts'],
  scenes: [
    { id: 'bar', title: 'Leave the Bottle', film: [3646, 3693], stage: 'tavern', variant: 'day', async run(g) {
      const tv = tavern(g); tv.jug.show(false);
      const shrek = g.hero(HERO, 'door', { kit: 'stroll', cam: CAM, face: 'sad' });
      const [donkey, puss] = K.pals(g, shrek, [STEED, 'puss']);
      g.music('tavern', { level: 0.4 });
      await g.cinema(async () => {
        shot(g, [-4.2, 1.5, 1.8], [-6.6, 1.2, 0], { fov: 40, dur: 5, to: { pos: [-4.6, 1.4, 1.2] } });
        await say(g, 'hook.1');
      });
      const B = K.banter(g); B('enter');
      const offX = K.secret(g, [-5.6, 0, 0.8], 'Request a song', 'No requests', 'xhook.1', { r: 1.6 });
      const offD = g.extras({ d: { at: [-3.5, 0, -3], label: 'Ask about the tab', r: 1.5, run: 'xdoris' } });
      g.coins([[-2, 0, 3], [2, 0, 2], [-3.5, 0, -1.5], [1, 0, -1]]);
      await g.reach([0.5, 0, -2.2], { text: 'Find a seat at the bar', r: 1.4 });
      offX(); offD(); await B.done(4);
      await K.dip(g, () => {
        for (const a of [donkey, puss]) a.leader = null;
        shrek.place(SEAT.shrek); donkey.place(SEAT.donkey); puss.mode = 'fixed'; puss.place(SEAT.puss);
        K.sit(shrek, null, 0.75, 'sit_slump'); g.setControl('none'); shot(g, FRONT.pos, FRONT.look, { fov: 50 });
      });
      await g.cinema(async () => {
        shot(g, FRONT.pos, FRONT.look, { fov: 50, dur: 4, to: { pos: [0.3, 1.7, -5.3] } });
        tv.doris.play('give'); tv.jug.show(); g.sound('glass_clink'); puss.hold('mug'); shrek.hold('mug');
        await scene(g, ['bar.1', 'bar.2'], ANG, { look: false });
      }, { keepCamera: true });
      shot(g, [0.6, 1.6, -5], [0, 1.45, -3], { fov: 36, blend: 0.5 });
      await fill(g, { text: 'Hold {act} to drown your sorrows', label: 'Drink', bar: 'Sorrows drowned', color: '#e8e0c8', sound: 'gulp', tick: 'gulp', rate: 0.5,
        onStart: () => shrek.play('drink', { dur: 2.2 }) });
      g.sound('thud', { vol: 0.5 });
      await g.cinema(async () => {
        await scene(g, ['bar.3', () => { puss.play('drink', { dur: 1 }); g.sound('slurp'); return g.wait(0.9); }, () => { g.sound('thud'); g.shake(0.15); }, 'bar.4'], ANG, { look: false });
        donkey.turn(shrek); 
        await scene(g, L('sulk', 1, 3), ANG);
        tv.doris.emote('love'); g.fx('hearts', { actor: tv.doris });
        await scene(g, ['sulk.4'], ANG);
      }, { keepCamera: true });
      await g.choose([{ text: 'Glare at everyone', value: 0 }, { text: 'Order another', value: 1 }], { prompt: 'Very comforting', key: 'sulk' }).then(i => { if (i) { shrek.play('drink'); g.sound('gulp'); } else shrek.play('facepalm'); });
      await g.cinema(async () => { await scene(g, ['sulk.5'], ANG); });
    } },

    { id: 'letgo', title: 'Letting Her Go', film: [3693, 3729], stage: 'tavern', variant: 'day', async run(g) {
      const tv = tavern(g), { shrek, donkey, puss } = trio(g), [b1, b2] = bouncers(g);
      g.music('sorrow', { level: 0.35 });
      const king = npc(g, 'harold:cloak', [0, 0, 6.5, N], { visible: false });
      await g.cinema(async () => {
        await scene(g, ['letgo.1'], ANG);
        king.show(); king.walk([3.6, 0, -2.8], { speed: 1.6 });
        await scene(g, ['letgo.2'], ANG);
        push(g, [0.2, 1.6, -5], [0, 1.52, -3], 5, 0.25, { fov: 30 }); await say(g, 'letgo.3'); await g.wait(0.8);
      }, { keepCamera: true });
      king.place([3.6, 0, -2.8, N]); tv.doris.walk([3.4, 0, -5.1], { speed: 2 });
      shot(g, [-0.8, 1.7, -2.2], [3.6, 1.6, -2.8], { fov: 40, blend: 0.6 });
      await K.press(g, 'Look up');
      g.music('mystery', { level: 0.5 }); g.sound('sting');
      await g.cinema(async () => {
        tv.doris.place([3.4, 0, -5.1, S]); shrek.idle('sit'); shrek.emote('surprise'); shrek.lookAt(king);
        shot(g, [1.6, 1.7, -1.2], [3.5, 1.6, -4], { fov: 42 });
        await scene(g, ['king.1', () => { tv.doris.play('point'); }, 'king.2'], { '*': null });
        king.place([5.5, 0, -1.6, E]); king.walk([7, 0, -1], { speed: 1.5 });
        shot(g, [4.2, 1.8, -0.4], [8.5, 1.6, -1], { fov: 48 });
        await g.wait(1); await say(g, 'king.3');
        const d = g.prop('backdoor'); d.data.manual = true; g.sound('door_creak'); d.to({ state: 1 }, 0.6);
        await king.walk([10.5, 0, -1], { speed: 2, timeout: 2.5 }); king.show(false); d.to({ state: 0 }, 0.5); g.sound('door_close');
        shrek.lookAt(donkey); await line(g, 'king.4', ANG.shrek[0], { from: donkey });
      });
      K.stand(shrek, [0, 0, -2.4, S]); shrek.hold(null); shrek.emote('focus'); puss.hold(null);
      await K.hop(g, puss, [0.8, 0, -2], { dur: 0.5, height: 0.5 });
      g.abilities('sneak'); g.setControl('free'); K.back(g, { yaw: S });
      K.tail([puss, donkey], shrek, 1.8);
      g.music('sneak', { level: 0.5 });
      const B = K.banter(g); B('sneak.1');
      K.coins(g, [[0, 0, -1], [-1.5, 0, 3], [0, 0, 6.5]], 3);
      // Slip out the front without the bouncers noticing.
      for (let tries = 0; ; tries++) {
        const r = await g.challenge('sneak', { to: [0, 0, 9], r: 1.8, text: 'Slip out the front door unnoticed', noFail: true,
          watchers: [{ actor: b1, range: 6.5, fov: 1.1, sweep: 0.7, sweepRate: 0.7 }, { actor: b2, range: 6, fov: 1.1, path: [[7.5, 0, 1.5], [2.5, 0, 1.2]], pause: 2, speed: 1.3 }],
          cover: [[-2.6, 0, 2.5], [3, 0, 4.6]] });
        if (r.won) break;
        b2.turn(shrek); b2.play('point'); await say(g, 'sneak.2', { actor: b2 });
        if (tries >= 2) break;
        await K.dip(g, () => { shrek.place([0, 0, -2.4, S]); donkey.place([-1.5, 0, -2, S]); puss.place([1, 0, -2, S]); b2.place([8.2, 0, 0.5, W]); K.tail([puss, donkey], shrek, 1.8); });
      }
      g.light('golden', {}, 1); g.ambience('forest');
      K.coins(g, [[1, 0, 10], [8, 0, 10], [11, 0, 6]], 4);
      await g.reach([12, 0, 5], { text: 'Creep round to the back window', r: 1.8 });
    } },

    { id: 'plot', title: 'At the Window', film: [3729, 3811], stage: 'tavern', variant: 'day', async run(g) {
      const shrek = g.hero(HERO, [12, 0, 4.3, N], { control: 'none', cam: CAM });
      const donkey = npc(g, STEED, [13.6, 0, 5.4, -2.6]), puss = npc(g, 'puss', [11, 0, 4.1, N]);
      const king = npc(g, 'harold', [10.8, 0, 1.2, 1.9]), gm = npc(g, 'godmother', [13, 0, 0.6, -1.6], { held: { hand_r: 'wand' } }), ch = npc(g, 'charming:disguise', [13.6, 0, 1.9, -1.3], { pose: 'arms_crossed' });
      K.face(king, gm); ch.turn(king, true);
      g.music('scheme', { level: 0.45 });
      const WIN = [12, 1.7, 3.15];
      // Inside angles. The window is behind the conspirators' left shoulders.
      const A = {
        harold: [{ pos: [12.6, 1.65, 2.3], look: [10.8, 1.55, 1.2], fov: 34 }, { pos: [12.4, 1.6, 0.2], look: [10.8, 1.55, 1.2], fov: 30 }],
        godmother: [{ pos: [11.2, 1.6, 2.2], look: [13, 1.45, 0.6], fov: 34 }, { pos: [11.4, 1.55, 1.5], look: [13, 1.45, 0.6], fov: 28 }],
        charming: [{ pos: [11.8, 1.75, 2.5], look: [13.6, 1.7, 1.9], fov: 32 }, { pos: [11.6, 1.7, 0.9], look: [13.6, 1.65, 1.9], fov: 34 }],
      };
      const WIDE = { pos: [12, 1.75, 2.85], look: [12.1, 1.35, 0.8], fov: 62 };
      await g.cinema(async () => {
        shrek.idle('crouch');
        await glide(g, [9, 2.2, 9], [11, 1.9, 6.5], [12, 1.5, 3.5], [12, 1.6, 3.2], 2.2);
        shot(g, WIDE.pos, WIDE.look, { fov: 62 }); g.overlay({ kind: 'lattice', paint: (c, w, h, s) => lattice(c, w, h) });
        await scene(g, ['plot.1', 'plot.2'], A, { to: { harold: 'godmother', godmother: 'harold' } });
        g.overlay(null);
      }, { keepCamera: true });

      // While listening the view drifts between the speakers.
      let focus = null, glance = null;
      const offL = g.on('line', e => { focus = e.line.body; });
      g.cam.drive((cam, dt) => {
        const f = glance || focus, want = f && !f.gone && A[f.id] ? A[f.id][0] : WIDE;
        if (cam.cur3 !== want) { cam.cur3 = want; cam.cuts++; }
        cam.pos = [...want.pos]; cam.look = [...want.look]; cam.fov = want.fov;
      }, { blur: 0.4 });

      const lookers = [ch, gm];
      let nLook = 0;
      const listen = parts => eavesdrop(g, { parts,
        onWarn: () => { glance = lookers[nLook++ % 2]; glance.turn(WIN); glance.lookAt(WIN); glance.emote('focus'); const id = ['listen.1', 'listen.2', 'listen.3'][nLook - 1]; if (id) g.say(id, { wait: false }); },
        onCalm: () => { if (glance) { glance.turn(king); glance.lookAt(king); glance.emote('neutral'); glance = null; } },
        onCaught: () => g.toast('Nearly spotted! Duck sooner.', 2) });
      await listen([['plot.3'], ['plot.4'], ['plot.5', 'plot.6'], ['plot.7'], ['plot.8']]);
      g.cam.cur3 = null;
      await g.cinema(async () => {
        gm.turn(king, true); ch.turn(king, true);
        gm.hold('vial', 'hand_l'); gm.play('present'); g.fx('sparkle', { pos: gm.at(-0.2, 1.2, 0.4), color: '#ff4a7a' }); g.sound('shimmer');
        g.intensity(0.8);
        await scene(g, ['vial.1', 0.4, 'vial.2', 'vial.3', 'vial.4'], A, { to: { harold: 'godmother', godmother: 'harold' } });
      }, { keepCamera: true });
      g.cam.drive((cam) => { const f = glance || focus, want = f && A[f.id] ? A[f.id][1] : WIDE; if (cam.cur3 !== want) { cam.cur3 = want; cam.cuts++; } cam.pos = [...want.pos]; cam.look = [...want.look]; cam.fov = want.fov; }, { blur: 0.4 });
      await listen([
        [() => { gm.play('cast'); g.fx('sparkle', { pos: king.at(0.2, 1.6, 0.35), color: '#c070ff' }); g.sound('wand'); king.play('recoil'); }, 'vial.5'],
        ['vial.6', () => { king.emote('fear'); return g.wait(0.4); }, 'vial.7'],
      ]);
      offL(); g.cam.cur3 = null;
      gm.hold(null, 'hand_l'); king.hold('vial');
      await g.cinema(async () => {
        g.music('comedy', { level: 0.4 }); king.emote('sad');
        gm.turn(ch); await scene(g, ['vial.8', () => { ch.idle('idle'); ch.play('hair_flip'); }, 'vial.9'], A, { to: { godmother: 'charming', charming: 'godmother' } });
        // Busted.
        g.music('none', { fade: 0.05 });
        shrek.idle('idle'); donkey.place([12.9, 0, 4.9, N]); puss.ride(shrek, 'shoulder_l');
        const OUT = { pos: [12, 1.7, 0.6], look: [12.2, 1.65, 4.2], fov: 46 };
        shot(g, OUT.pos, OUT.look, { fov: 46 }); donkey.play('startle'); await say(g, 'busted.1');
        for (const a of [king, gm, ch]) { a.turn(WIN, true); a.emote('shock'); a.lookAt(shrek); }
        g.sound('record_scratch');
      }, { keepCamera: true });
      shrek.emote('fear');
      await g.timing({ label: 'Act natural!', window: 2, retry: false, slow: 0.4 });
      await g.cinema(async () => {
        shot(g, [12, 1.7, 0.8], [12.2, 1.65, 4.2], { fov: 42 });
        shrek.play('wave'); await say(g, 'busted.2');
        g.music('tension', { level: 0.8 }); gm.emote('rage');
        await line(g, 'busted.3', 'close', { from: shrek });
        await g.fadeOut(0.25);
      });
    } },

    { id: 'flee', title: 'Stop the Ogre!', film: [3811, 3818], stage: 'tavern', variant: 'day', async run(g) {
      g.light('golden'); g.ambience('forest'); g.music('chase', { level: 0.9 });
      let donkey = npc(g, STEED, [10, 0, 9, W]), shrek = g.hero(HERO, donkey.pos, { kit: 'rider', control: 'none' }), puss = npc(g, 'puss', donkey.pos);
      shrek.ride(donkey, 'saddle'); puss.ride(donkey, 'saddle2');
      const hm = npc(g, 'horseman', [-3, 0, 10, E]); const gs = [npc(g, 'g1', 'guard', [-1.8, 0, 9.5, W], { held: { hand_r: 'spear' } }), npc(g, 'g2', 'guard', [-2, 0, 11.2, W], { held: { hand_r: 'spear' } })];
      let gm = K.fairy(g, [15, 2.5, 6, W]);
      await g.cinema(async () => {
        donkey.go([[3, 0, 13], [0, 0, 18], [0, 0, 40]], { speed: 11 });
        shot(g, [-4, 1.2, 15.5], donkey, { fov: 50, track: true });
        await g.wait(0.7); for (const a of [...gs, hm]) { a.play('startle'); a.turn(donkey); }
        K.fly(gm, [3, 3, 12], 9);
        await say(g, 'flee.1');
        for (const a of gs) a.run([0, 0, 30]);
        await g.fadeOut(0.25);
      });
      await g.stage('bal-road'); g.light('golden', MURK);
      donkey = npc(g, STEED, ROAD[0]); donkey.turn(ROAD[1], true);
      shrek = g.hero(HERO, donkey.pos, { kit: 'rider' }); puss = npc(g, 'puss', donkey.pos);
      shrek.ride(donkey, 'saddle'); puss.ride(donkey, 'saddle2');
      gm = K.fairy(g, donkey.at(3, 5, -10), { pose: 'fly' });
      const trail = g.emit('magic_trail', { actor: gm, color: '#ff8ae0' });
      const riders = [-2.5, 2.5].map((x, i) => { const h = npc(g, 'h' + i, 'horse:armored', donkey.at(x, 0, -16), { mode: 'fixed' }); npc(g, 'k' + i, 'guard', h.pos, { held: { hand_r: 'spear' } }).ride(h); return h; });
      const B = K.banter(g); B('flee.2');
      let side = 1;
      const H = barrage(g, { kind: 'magic', color: '#ff7ad8', width: 4.5, r: 2.4, gap: 1.5, spread: true, from: () => K.tip(gm),
        onFire: () => { gm.play('cast'); g.sound('wand', { vol: 0.4 }); },
        onHit: n => { if (n === 1) B('flee2.1'); } });
      const r = await g.challenge('ride', { path: ROAD.slice(1), mount: donkey, speed: 15, width: 4.5, text: 'Flee the Fairy Godmother! Dodge her spells', obstacles: 9, look: 'hay', coins: 30, cam: { dist: 8, height: 2.6 },
        onPoint: i => { if (i === 3) B('flee.3'); if (i === 7) g.light('golden', {}, 4); if (i === 8) B('flee2.2'); if (i === 12) { g.ambience('meadow'); side = -1; } },
        update: (s, dt) => {
          H.update(s, dt);
          // The Godmother swoops alongside, ahead enough to be seen.
          const want = s.route.side(s.d + 16, side * (6 + Math.sin(s.t) * 2)); want[1] += 4.5 + Math.sin(s.t * 1.7);
          gm.pos = K.damp3(gm.pos, want, 3, dt); gm.yaw = K.yawTo(gm.pos, donkey.pos); gm.speed = s.v;
          riders.forEach((h, i) => { const p = s.route.side(Math.max(0, s.d - 9 - i * 3 - Math.sin(s.t * 0.7 + i) * 2), i ? 2.5 : -2.5); h.pos = p; h.yaw = s.route.yaw(s.d); h.speed = s.v; });
        } });
      H.end(); trail.stop(); g.feat(1 - H.hits * 0.25);
      if (!H.hits && r.won) K.win(g, 200, 'Not a scratch on the stallion!');
      await g.fadeOut(0.5);
    } },
  ],
};
