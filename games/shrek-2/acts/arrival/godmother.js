import lines from './lines/godmother.js';
import { chapter, npc, P, at, up, prop, say, chat, bark, banter, line, converse, sit, stand, face, hover, glide, cut, door, shut, opened, secret, pick, appear, vanish, zap, vehicle, travel, ids, N, S, E, W, lerp, mix, clamp, flatDist, aim, fit, over } from './lib/kit.js';
import { evade, crank, strike, catcher, nerve, game } from './lib/games.js';
import { C } from './lib/hud.js';
import { TEMPO } from '../../audio/extra.js';

const CAM = { dist: 3.8, fov: 60 };
const MOON = { sun: { dir: [0.5, 0.6, -0.6], color: '#c8d4f0', intensity: 1.2 }, ambient: { color: '#90a0c8', intensity: 0.3 }, rim: { color: '#b0c8ff', intensity: 0.9 }, fill: { color: '#f0e8f0', intensity: 0.32 }, sky: { moonDir: [-0.27, 0.25, -0.93], moonSize: 6 }, fog: { density: 0.003, max: 0.5 }, grade: { target: 42, chroma: 0.42, high: [0.98, 1.0, 1.03] } };
const fairy = (g, where) => { const f = npc(g, 'godmother', where, { mode: 'fly', pose: 'hover', held: { hand_r: 'wand' } }); hover(f); return f; };

export default chapter({ id: 'godmother', lines, stages: ['fiona-room', 'arr-show'], cast: ['fiona', 'fiona:gown', 'godmother', 'kyle', 'puppy', 'shrek', 'donkey'], moves: ['hover', 'cast', 'dance', 'roar', 'twirl'], fx: ['conjure', 'dispel', 'wand_bolt', 'magic_burst', 'bubble_pop', 'transform'],
  scenes: [
    { id: 'room', title: 'Her Old Room', film: [1114, 1135], stage: 'fiona-room', variant: 'evening', async run(g) {
      const fi = g.hero('fiona', 'corridor_far', { cam: CAM }); g.music('sorrow', { level: 0.4 }); opened(g, 'door'); shut(g, 'balcony_doors');
      g.coinLine([-14, 0, 2], [-8, 0, 2], 4);
      await g.reach([-4, 0, 2], { text: "Go to Fiona's old room", r: 1.5 });
      door(g, 'door', 0);
      await g.cinema(async () => { fi.walk([0, 0, 0.5, 1.2]); g.cam.shot({ pos: [3.6, 2.8, 3.2], look: [-2, 1.3, -0.4], fov: 55, dur: 4, to: { pos: [3.2, 2.5, 2.8] } }); await say(g, 'room.1'); });
      prop(g, 'plush', 'plush', [-1.8, 1.4, 4.4, N], { size: [0.4, 0.5, 0.4] });
      const mb = prop(g, 'mbox', 'musicbox', [-0.6, 1.4, 4.4, N], { size: [0.3, 0.25, 0.25] });
      const tiara = prop(g, 'tiara', 'tiara', [4, 0.9, 4.4, N], { size: [0.2, 0.12, 0.2] });
      secret(g, 'dollhouse', 'Peek in the dollhouse', 'Hidden sweets', 'secret.1');
      g.coins([[-3, 0, -2], [1.5, 0, 2.5], [-2.5, 0, 2.5]]);
      await g.gather({
        plush: { at: [-1.8, 0, 3.6], label: 'Greet the plush dragon', r: 1.4, run: () => g.cinema(async () => { fi.place([-2.6, 0, 3.8, 1.1]); fi.lookAt([-1.8, 1.7, 4.4]); fi.play('pat'); g.cam.shot({ pos: [-0.7, 1.95, 2.9], look: [-2.25, 1.7, 4.1], fov: fit(g, 48, 2, 2) }); await say(g, 'room.2'); fi.lookAt(null); }) },
        box: { at: [-0.4, 0, 3.6], label: 'Wind the music box', r: 1.4, run: async () => {
          fi.place([-1.4, 0, 3.8, 1.0]); fi.lookAt(mb.pos); fi.play('interact', { loop: true, upper: true }); g.cam.shot({ pos: [0.7, 2.0, 2.8], look: [-1.05, 1.6, 4.1], fov: fit(g, 50, 2.1, 2.2), blend: 0.4 });
          await crank(g, { dur: 1.5, text: 'Wind it up: circle {move} or tap {act}', label: 'Wind', gauge: 'Spring', sound: 'tick' });
          fi.stopMove(); fi.lookAt(null); mb.set({ state: 1 }); g.sound('music_box'); g.fx('sparkle', { pos: up(mb.pos, 0.3), scale: 0.5 }); await g.wait(1.5); g.cam.follow({ ...CAM, blend: 0.4 }); } },
        tiara: { at: 'vanity', label: 'Try on the tiny tiara', r: 1.5, run: () => g.cinema(async () => {
            fi.place([4, 0, 3.6, -2.2]); over(fi, 'read'); tiara.set({ pos: fi.at(0, 1.21, 0.52), yaw: fi.yaw, scale: 0.75 });
            aim(g, fi, [2.4, 1.8, 2.6], { fov: 42, dur: 3, drop: 0.2 }); await say(g, 'room.3');
            over(fi, null); tiara.set({ pos: [4, 0.9, 4.4], yaw: N, scale: 1 }); }) },
      }, { text: 'Look around your childhood room', counter: 'Memories' });
      await g.use('window', 'Open the balcony doors', { text: 'Get some air on the balcony' });
      await door(g, 'balcony_doors');
    } },

    { id: 'balcony', title: 'One Teardrop', film: [1135, 1208], stage: 'fiona-room', variant: 'evening', async run(g) {
      const fi = g.hero('fiona', 'balcony_in', { cam: CAM }); fi.yaw = N; g.cam.follow({ ...CAM, snap: true }); shut(g, 'door'); opened(g, 'balcony_doors'); g.music('sorrow');
      await g.reach('rail', { text: 'Step out onto the balcony', r: 1 });
      fi.place([0, 0, -7.3, N]); g.light('moonlit', MOON, 1);
      await g.cinema(async () => {
        await g.cam.shot({ pos: [14, 6, -30], look: [0, 1, -7], fov: 40, dur: 3, to: { pos: [8, 3, -18] } });
        g.setControl('none'); g.cam.frame(fi, 'close', { angle: 0.5 }); fi.emote('cry');
      });
      await g.timing({ kind: 'hold', action: 'act', label: 'Let a tear fall', hold: 1.2, window: 4 });
      const bub = prop(g, 'bubble', 'bubble', [0, -6, -12], { size: [2.6, 2.6, 2.6] });
      const gm = npc(g, 'godmother', [0, -6, -12, S], { mode: 'fly', pose: 'hover' });
      await g.cinema(async () => {
        g.fx('tears', { actor: fi }); await g.wait(0.7); g.sound('bubble_pop', { rate: 1.6, vol: 0.4 }); g.fx('ripple', { pos: [0, 1.15, -8.1], scale: 0.3 }); await g.wait(0.5);
        g.music('fairy'); g.sound('shimmer'); g.emit('bubbles', { pos: [0, 0, -11], size: [6, 6, 4] });
        g.cam.shot({ pos: [2.5, 1.7, -5.8], look: [0, 1.8, -12], fov: 50, dur: 4, to: { pos: [2, 2.3, -5.8] } });
        fi.emote('awe');
        await g.tween(3.5, u => { const y = lerp(-6, 1, u); gm.pos = [0, y, -12]; bub.pos = [0, y - 0.45, -12]; });
        gm.idle('sing'); g.cam.shot({ pos: [1.5, 2.2, -7.6], look: [0, 1.9, -12], fov: 42, dur: 4, ease: 'linear', to: { pos: [1.3, 2.2, -8.2] } }); await say(g, 'arrive.1');
        fi.place([-1.5, 0, -7.1, E]); g.cam.shot({ pos: [-2.6, 2.0, -5.9], look: [1.4, 1.5, -8], fov: 55 });
        await g.tween(1.5, u => { gm.pos = mix([0, 1, -12], [1.6, 0.3, -7.1], u); bub.pos = up(gm.pos, -0.45); });
        g.fx('bubble_pop', { pos: up(gm.pos, 0.85), radius: 1.3 }); g.sound('bubble_pop'); bub.remove(); gm.idle('hover');
        fi.emote(null); face(fi, gm); hover(gm);
        // Shot from beyond the rail, looking back at the facade.
        const A = { godmother: [{ pos: [-0.4, 1.9, -8.8], on: gm, fov: 40 }, { pos: [0.1, 1.8, -8.5], on: gm, fov: 38 }], fiona: [{ pos: [0.5, 1.9, -8.8], on: fi, fov: 38 }, { pos: [0.0, 1.9, -8.6], on: fi, fov: 38 }] };
        const F = { from: { fiona: 'godmother', godmother: 'fiona' } };
        await converse(g, ids(g, 'arrive', 2, 5), A, F);
        gm.hold('wand'); g.fx('sparkle', { pos: gm.at(0.35, 1.2, 0.3), scale: 0.6 }); g.sound('wand');
        await converse(g, ['arrive.6'], { godmother: A.godmother[1] }, F);
        aim(g, [fi, gm], [0.1, 2.0, -11.5], { fov: 44 });
        await zap(g, gm, fi); g.flash(0.8, [1, 0.8, 1]); await g.fadeOut(0.3, [1, 0.85, 1]);
      });
    } },

    { id: 'show', title: 'The Makeover Number', film: [1208, 1272], stage: 'arr-show', async run(g) {
      const fi = g.hero('fiona', 'start', { control: 'none' }), gm = fairy(g, 'hover'); g.music('showtune', { level: 0.8 });
      const camShow = () => { g.cam.yaw = N; let live = false; g.cam.drive((cam, dt, rdt) => { const want = [fi.pos[0] * 0.6, 5.4, fi.pos[2] * 0.7 + 8.8]; cam.pos = rdt && live ? mix(cam.pos, want, 1 - Math.exp(-4 * rdt)) : want; live = true; cam.look = [fi.pos[0] * 0.6, 0.6, fi.pos[2] * 0.7 - 1]; cam.fov = fit(g, 55, 9, 11); }); };
      camShow();
      const B = banter(g); let n = 0;
      const dancers = [];
      // One hop per beat of the show tune.
      const bpm = TEMPO.showtune || 132;
      const dance = g.every(() => dancers.forEach((p, i) => { const t = g.time * (bpm / 60) * Math.PI + i * Math.PI / 2; p.pos = [p.home2[0] + Math.sin(t * 0.5) * 0.4, Math.abs(Math.sin(t)) * 0.35, p.home2[2]]; p.rot[1] = p.yaw = Math.sin(t * 0.5) * 0.6; p.rot[2] = Math.sin(t) * 0.12; }));
      const summon = (m, x, z, size) => { const p = prop(g, 'f' + n++, m, [x, 0, z], { size }); p.home2 = [x, 0, z]; appear(g, p); dancers.push(p); return p; };
      const bolts = (dur, text, extra = {}) => evade(g, { center: [0, 0, 1.5], r: 5.5, dur, text, yaw: N, gauge: 'Patience with fairies', color: C.pink, warnColor: C.pink, gap: 0.8,
        make: (p, z) => { if (z.k % 2) { gm.play('flick'); g.sound('zap', { vol: 0.3 }); } z.from = gm.at(0.5, 1.6, 0.3); return prop(g, 'z' + n++, 'orb', z.from, { size: [0.5, 0.5, 0.5] }); },
        fall: (z, u) => { z.obj.pos = mix(z.from, z.pos, u); z.obj.pos[1] += Math.sin(u * Math.PI) * 3; },
        land: (p, o, me) => { o.remove(); g.fx('magic_burst', { pos: up(p, 0.3), scale: 0.7, color: '#ff8fc8' }); g.sound('sparkle', { vol: 0.4 }); if (me) { fi.play('zapped', { dur: 0.6 }); fi.effect('sparkle', 1); g.after(1, () => fi.effect('sparkle', 0)); g.toast('Glamoured!', 1); } }, ...extra });

      gm.idle('sing'); B('show.1');
      await bolts(7, 'Dodge the makeover magic with {move}!');
      await g.cinema(async () => {
        fi.place([0, 0, 0.5, N]); gm.turn(fi, true);
        aim(g, gm, [1.2, 2.8, -1.2], { fov: 42 }); say(g, 'show.2', { wait: false }); await g.wait(0.8); await zap(g, gm, fi);
        fi.turn(S, true); g.cam.shot({ pos: [1.2, 1.6, 5.5], look: [0, 1.4, 0.5], fov: fit(g, 48, 3, 5.1) });
        await g.transform(fi, 'gown', { dur: 1.6, move: 'twirl' }); await g.until(() => !g.line, 3);
      });
      [['wardrobe', -6, -4, [1.6, 2.4, 0.8]], ['armchair', 6, -3, [1, 1.1, 1]], ['lamp', -7, 2, [0.6, 1.8, 0.6]], ['footstool', 6.5, 3, [0.8, 0.5, 0.8]], ['armchair', -3, -7.5, [1, 1.1, 1]]].forEach(a => summon(...a));
      B('show.3');
      // Keep the beat while the furniture dances.
      g.cam.shot({ pos: [0, 2.4, 6.5], look: [0, 0.0, -0.5], fov: fit(g, 55, 9, 7.4), blend: 0.5 });
      await g.challenge('rhythm', { bpm, beats: 8, lanes: ['act', 'jump'], labels: { act: 'Twirl', jump: 'Hop' }, moves: ['twirl', 'cheer'], text: 'The furniture wants a dance! Keep the beat',
        onBeat: (i, ok) => { if (ok) g.fx('glitter', { actor: fi }); } });
      const coach = vehicle(g, 'coach', 'fairy', [4.5, 0, -7.5, -0.9]); coach.show(false);
      const kyle = npc(g, 'kyle', [3.2, 0, -5, -0.5], { visible: false });
      await g.cinema(async () => {
        gm.place([1.2, 0.8, -4.6, 0.3]); fi.place([-1.5, 0, 2, 2.6]);
        g.cam.shot({ pos: [1.5, 2.4, 1.5], look: [3, 1.8, -6], fov: fit(g, 50, 7, 7.6) });
        gm.play('cast'); appear(g, coach); await g.wait(0.5); appear(g, kyle); kyle.play('wave'); await say(g, 'show.4');
        kyle.idle('dance'); gm.place('hover'); fi.turn(N, true);
      });
      camShow(); B('show.5');
      g.coins([[-4, 0, 3], [4, 0, 4], [0, 0, 6], [-3, 0, -2], [3, 0, -1]], { kind: 'star' });
      await bolts(8, 'Dodge again and grab the stars!', { gap: 0.65, botGoal: () => g.pickups[0]?.pos });
      g.pickups = [];
      const pup = npc(g, 'puppy', [0.9, 0, 1.6, -0.4], { visible: false, size: 1.4 });
      await g.cinema(async () => {
        fi.place([0, 0, 1, 0.5]); gm.place([-1.3, 0.6, -0.4, 0.4]);
        g.cam.shot({ pos: [0.6, 1.6, 6.4], look: [-0.2, 1.05, 0.6], fov: fit(g, 46, 4, 5.9) });
        gm.play('cast'); appear(g, pup); g.sound('bark'); pup.play('cheer'); fi.lookAt(pup); await say(g, 'show.6');
      });
      fi.lookAt(null); fi.turn(S, true); aim(g, fi, [0.6, 1.8, 3.6], { fov: 40 });
      await crank(g, { dur: 1.5, text: 'Had enough? Tap {act} to shout!', label: 'Enough!', gauge: 'Fed up', color: C.red, sound: 'grunt' });
      await g.cinema(async () => {
        g.music('none', { fade: 0.05 }); g.shake(0.5); g.fx('sound_rings', { actor: fi, scale: 1.2 }); aim(g, fi, [1.6, 1.8, 3.0], { fov: 40 });
        await say(g, 'show.7'); dance(); g.cam.shot({ pos: [0, 4, 9], look: [0, 1.2, -1], fov: 55 });
        for (const p of dancers) { p.rot[2] = 0; p.to({ pos: p.home2 }, 0.2, 'in'); } g.sound('crash'); kyle.idle('idle'); gm.idle('hover');
        await g.wait(1); await g.fadeOut(0.4);
      });
    } },

    { id: 'guests', title: 'Meet My Husband', film: [1272, 1343], stage: 'fiona-room', variant: 'evening', async run(g) {
      const fi = g.hero('fiona', [0.5, 0, 0.5, -2.4], { cam: CAM }), gm = fairy(g, [-1, 0.4, -1.5, 0.7]); shut(g, 'door'); opened(g, 'balcony_doors'); g.music('fairy', { level: 0.3 });
      const pup = npc(g, 'puppy', [1.5, 0, 1.5, W]);
      const furn = [['wardrobe', -4, -2.4, [1.4, 2.2, 0.7]], ['armchair', 2, -3.3, [1, 1.1, 1]], ['lamp', 1.0, -4.2, [0.6, 1.8, 0.6]]].map(([m, x, z, size], i) => prop(g, 'f' + i, m, [x, 0, z, Math.atan2(-x, -z)], { size }));
      await g.cinema(() => line(g, 'refuse.1', 'ots', { from: gm }));
      g.sound('knock'); await say(g, 'enter.1', { vo: true });
      await g.use('door', 'Let Shrek in', { text: 'Answer the door' });
      const sh = npc(g, 'shrek', [-7.5, 0, 2, E]), d = npc(g, 'donkey', [-9, 0, 2.4, E]);
      await g.cinema(async () => {
        await door(g, 'door'); g.music('comedy', { level: 0.4 });
        g.cam.shot({ pos: [3.8, 2.6, 2.6], look: [-2.5, 1.3, 0.8], fov: 55 });
        fi.walk([0.8, 0, 0.8]); sh.go([-1.8, 0, 1.6], { speed: 2.4 }); d.run([0.6, 0, 2.4]);
        await say(g, 'enter.2');
        fi.place([0.7, 0, 0.8]); sh.place([-1.3, 0, 1.5]); d.place([2.4, 0, 2.8]); pup.place([1.6, 0, 3.2, E]); gm.place([-0.8, 0.4, -1.6]); face(sh, gm); gm.turn(fi, true); fi.turn(gm, true); d.turn(pup, true);
        await converse(g, ids(g, 'enter', 3, 9), {
          'enter.3': { pos: [0.9, 1.95, -1.9], on: [fi, sh], fov: 44 },
          fiona: [{ pos: [1.3, 1.95, -1.2], on: fi, fov: 40 }, { pos: [1.0, 1.9, -1.0], on: fi, fov: 38 }],
          godmother: [{ pos: [1.4, 1.95, -0.8], on: gm, fov: 40 }, { pos: [1.0, 1.9, -0.7], on: gm, fov: 36 }],
          shrek: [{ pos: [-0.2, 2.0, -0.4], on: sh, fov: 48 }, { pos: [-0.5, 2.0, -0.3], on: sh, fov: 46 }] }, { from: { fiona: 'godmother', godmother: 'fiona', shrek: 'godmother' } });
      });
      const card = prop(g, 'card', 'card', [...gm.at(0, 1.2, 0.6), gm.yaw + E], { size: [0.3, 0.2, 0.02], visible: false });
      await g.cinema(async () => {
        aim(g, gm, [1.4, 1.95, -0.8], { fov: 40, dur: 3 }); await say(g, 'card.1');
        card.show(true); gm.play('flick'); g.fx('sparkle', { pos: card.pos, scale: 0.5 }); g.sound('shimmer');
        aim(g, [gm, fi], [2.4, 2.2, -1.2], { fov: 60 });
        card.to({ pos: fi.at(0, 1.4, 0.7) }, 2); await say(g, 'card.2');
      });
      g.possess(sh, { control: 'none' }); sh.place([-0.5, 0, 1.0]); sh.turn(card.pos, true);
      aim(g, [sh, fi], [1.8, 2.0, -2.2], { fov: 46, drop: 0.18 });
      await g.timing({ action: 'act', label: 'Snatch the card', window: 2.2 });
      sh.play('grab'); await g.wait(0.2); card.remove(); sh.hold('card');
      g.possess(fi, { cam: CAM });
      await g.cinema(async () => {
        face(sh, gm); sh.lookAt(gm); gm.lookAt(sh);
        aim(g, sh, [0.6, 2.0, -1.0], { fov: 40, dur: 3 }); await say(g, 'card.3');
        aim(g, gm, [1.2, 1.9, -0.9], { fov: 36, dur: 3 }); await say(g, 'card.4');
        for (const f of furn) vanish(g, f);
        const coach = vehicle(g, 'coach', 'fairy', [0, 0.5, -12, E]); const kyle = npc(g, 'kyle', coach.pos); kyle.ride(coach, 'driver', { pose: 'sit_drive' });
        g.cam.shot({ pos: [-2, 2.5, -6.2], look: [0.5, 2, -12], fov: 55 });
        gm.place([0, 0.8, -6.5]); await glide(g, gm, coach.at(0, 1.3, -1.3), 1.2); gm.ride(coach, 'a');
        g.emit('magic_trail', { pos: coach.pos, color: '#ff8fc8' }); g.sound('whoosh_cine');
        await g.tween(2, u => { coach.pos = [u * 30, 0.5 + u * 12, -12 - u * 20]; coach.yaw = coach.rot[1] = lerp(E, 2.16, Math.min(1, u * 5)); coach.speed = 15; if (Math.floor(u * 10) !== Math.floor((u - 0.02) * 10)) g.fx('smoke_puff', { pos: coach.pos, color: '#ff9ad0' }); }, 'in');
      });
    } },

    { id: 'quarrel', title: 'Like an Ogre', film: [1343, 1396], stage: 'fiona-room', variant: 'evening', async run(g) {
      const fi = g.hero('fiona', [1, 0, -1.5, -0.8], { cam: CAM }), sh = npc(g, 'shrek', [-1.5, 0, 1.5, -0.8], { pose: 'work' }), d = npc(g, 'donkey', [-2.6, 0, -2.6, 0.8]);
      const pup = npc(g, 'puppy', [0.3, 0, 2.6, N], { size: 1.3 }); opened(g, 'door'); g.music('tension', { level: 0.3 });
      prop(g, 'case', 'suitcase', [-2.2, 0, 2.2, 0.8], { size: [0.9, 0.6, 0.4], data: { open: 1 } });
      await g.use(sh, 'Confront Shrek', { text: 'Talk to Shrek', r: 2.5 });
      const A = { shrek: ['ots', 'medium', 'close'], fiona: ['medium', 'ots', 'close'] }, F = { from: { shrek: 'fiona', fiona: 'shrek' } };
      await g.cinema(async () => {
        sh.place([-1.2, 0, 1]); fi.place([1, 0, 0]); face(sh, fi); sh.idle('idle'); g.music('argument', { level: 0.6 });
        await converse(g, 'fight', A, F); await pick(g, 'pick1', { prompt: 'Tell him how you feel', from: sh });
        g.intensity(1); await converse(g, ids(g, 'fight2', 1, 5), A, F);
      });
      g.cam.frame(fi, 'close', { from: sh });
      await g.timing({ action: 'act', label: 'Say it', window: 3 });
      await g.cinema(async () => {
        await line(g, 'fight2.6', 'close', { from: sh });
        g.cam.frame(sh, 'low', { from: fi, zoom: 1.2 }); sh.play('roar'); g.after(0.4, () => { g.sound('roar'); g.fx('roar', { actor: sh, radius: 3 }); g.shake(0.6); });
        await say(g, 'fight2.7');
        g.cam.shot({ pos: [0.0, 0.6, 1.5], look: up(pup.pos, 0.2), fov: 40 }); pup.play('faint'); g.sound('squeak'); await g.wait(1.4);
        g.music('heartbreak'); await line(g, 'fight2.8', 'close', { from: fi }); await line(g, 'fight2.9', 'close', { from: sh, push: 0.12 });
      });
      await g.reach('door', { text: 'Walk out', r: 1.3 });
      await g.fadeOut(0.4);
    } },

    { id: 'after', title: 'Either Side of the Door', film: [1396, 1424], stage: 'fiona-room', variant: 'evening', async run(g) {
      const sh = g.hero('shrek', [-1, 0, 1, W], { cam: CAM }), d = npc(g, 'donkey', [1.5, 0, 2, W]), fi = npc(g, 'fiona', [-8, 0, 2, W]); shut(g, 'door'); g.music('sorrow');
      await g.cinema(async () => { sh.turn(d, true); d.turn(sh, true); d.lookAt(sh); aim(g, d, [-0.1, 1.6, 2.6], { fov: 50, dur: 3 }); await say(g, 'after.1'); d.lookAt(null); });
      await g.use('door', 'Reach for the door', { text: 'Go after Fiona?', r: 1.6 });
      await g.cinema(async () => {
        sh.place([-4.8, 0, 2, W]); sh.play('reach'); aim(g, sh, [-5.6, 2.0, 3.7], { fov: 50 }); await g.wait(1.5);
        fi.place([-8.6, 0, 2, E]); aim(g, fi, [-6.7, 1.9, 2.8], { fov: 42 }); fi.emote('sad'); await g.wait(1.8);
        fi.walk('corridor_far'); await g.wait(1.2);
        sh.idle('idle_sad'); sh.turn(E, true);
        await g.cam.shot({ pos: [0, 2.2, -2.5], look: [-3, 1.5, 1.5], fov: 50, dur: 3.5, to: { pos: [0, 2.6, -16], look: [0, 1.6, 0] } });
        await g.fadeOut(0.8);
      });
    } },
  ] });
