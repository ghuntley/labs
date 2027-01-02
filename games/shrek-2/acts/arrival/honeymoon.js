import lines from './lines/honeymoon.js';
import { chapter, fit, cradle, P, at, up, prop, say, chat, bark, banter, line, converse, sit, stand, face, glide, cut, door, shut, opened, secret, coinArc, coinPath, N, S, E, W, lerp, mix, clamp, flatDist, aim, act, yawTo } from './lib/kit.js';
import { strike, charge, steady, crank, catcher, evade, game } from './lib/games.js';
import { IN } from './stages/arr-cottage.js';
import { SEA } from './stages/arr-beach.js';
import { BATH } from './stages/swamp.js';

const inside = (x, y, z, yaw) => (yaw === undefined ? [IN[0] + x, y, IN[2] + z] : [IN[0] + x, y, IN[2] + z, yaw]);
const ROOM = { ambient: { intensity: 0.6 }, sun: { intensity: 2.2 } };
function setDown(sh, fi, to) { sh.stopMove(); fi.dismount(to); }
const kiss = (g, sh, fi, move = 'kiss') => { face(sh, fi); sh.play(move); fi.play(move); g.after(0.8, () => { g.sound('kiss'); g.fx('hearts', { pos: up(mix(sh.pos, fi.pos, 0.5), 2.4) }); }); };

export default chapter({ id: 'honeymoon', lines, stages: ['arr-cottage', 'arr-beach', 'arr-glade', 'swamp'], cast: ['shrek', 'fiona:white', 'fiona', 'redhood', 'mermaid', 'dwarf:smith', 'villager'], moves: ['carry_person', 'carried', 'hammer', 'toss', 'hang', 'dip_kiss', 'flying_kick'], fx: ['wave_crash', 'sparks', 'fireflies', 'hearts'],
  scenes: [
    { id: 'cottage', title: 'Just Married', film: [154, 179], stage: 'arr-cottage', variant: 'dusk', async run(g) {
      const sh = g.hero('shrek', 'start', { speed: 0.8, noJump: true }), fi = g.spawn('fiona', 'fiona:white', 'start');
      g.music('honeymoon'); cradle(sh, fi);
      await g.cinema(async () => {
        sh.walk([0, 0, 10, N]);
        aim(g, [sh, fi], [1.4, 2.5, 9.6], { fov: 42, drop: 0.16 }); await say(g, 'cottage.1'); await say(g, 'cottage.2');
      });
      g.coinLine([0, 0, 8], [0, 0, 0], 5, { kind: 'gumdrop' });
      secret(g, 'knob', 'Taste the doorknob', 'Gumdrop doorknob', 'secret.1', async () => g.sound('munch'));
      await g.use([0, 0, -1.8], 'Carry her inside', { text: 'Carry Fiona to the cottage', r: 1.8 });
      sh.place([0, 0, -2.4, N]); await door(g, 'door');
      g.cam.shot({ pos: [1.6, 2.0, 2.8], look: [0, 1.2, -3], fov: fit(g, 48, 3.6, 5.8), blend: 0.5 });
      await steady(g, { dur: 3.5, text: 'Squeeze through the doorway with {move}', gauge: 'Fit', goal: 'Through the door',
        update: (off, p) => { sh.pos = [off * 0.3, 0, lerp(-2.4, -3.6, p)]; sh.yaw = N + off * 0.6; },
        onWobble: () => { g.sound('thud'); g.fx('crumbs', { pos: [0, 2, -3.9] }); g.shake(0.2); } });
      await g.cinema(async () => {
        await cut(g, () => { g.light('cottage', ROOM); setDown(sh, fi, inside(-0.65, 0, 0)); sh.place(inside(0.65, 0, 0)); face(sh, fi); aim(g, [sh, fi], inside(0.3, 1.9, 3.4), { fov: 46, drop: 0.18 }); });
        kiss(g, sh, fi);
        await aim(g, [sh, fi], inside(0.3, 1.9, 3.4), { fov: 46, drop: 0.18, dur: 2.3, push: 0.12 });
        await cut(g, () => { g.light('sunset'); sh.show(false); fi.show(false); g.hook('title', true); });
        g.sound('shimmer');
        await g.cam.shot({ pos: [0, 40, 19], look: [0, 40, 8], fov: fit(g, 45, 7.5, 9), dur: 3.4, to: { pos: [0, 40, 17] } });
        g.hook('title', false); await g.fadeOut(0.4);
      });
    } },

    { id: 'morning', title: 'Room Service', film: [179, 202], stage: 'arr-cottage', variant: 'morning', async run(g) {
      const sh = g.hero('shrek', 'mirror', { control: 'none' }); g.music('comedy', { level: 0.4 });
      await g.cinema(async () => { await g.cam.shot({ pos: [5, 4, 24], look: [-1, 3, -6], fov: 45, dur: 2.5, to: { pos: [3, 3, 18] } }); });
      g.light('cottage', ROOM); sh.effect('flour', 0.25);  sh.place(inside(3.2, 0, -2.2, -2.2));
      aim(g, sh, inside(0.8, 2.0, -3.3), { fov: 46, drop: 0.2 });
      await say(g, 'morning.1');
      await strike(g, { n: 3, text: 'Shave off the icing: press {act} in the green', label: 'Shave', sound: 'whoosh',
        onHit: k => { sh.data.shave = true; sh.play('think', { dur: 0.7 }); sh.effect('flour', Math.max(0, 0.25 - k * 0.08)); g.fx('milk_splash', { pos: sh.at(0.15, 1.7, 0.45), scale: 0.25 }); },
        onMiss: () => { g.sound('splat'); sh.play('hit_head'); } });
      sh.effect('flour', 0); delete sh.data.shave;
      await cut(g, () => { g.light('morning'); sh.place([0, 0, -3.6, S]); sh.show(false); });
      const red = g.spawn('redhood', [0, 0, 16, N], { held: { hand_l: 'basket' } });
      g.possess(red, { kit: 'walk' }); g.music('comedy');
      g.coinLine([0, 0, 13], [0, 0, 0], 6, { kind: 'gumdrop' });
      await g.use([0, 0, -2.6], 'Knock', { text: 'Deliver muffins to the newlyweds', r: 1.8 });
      red.place([0.5, 0, -3.3, N + 0.9]);
      const fi = g.spawn('fiona', [0.75, 0, -3.4, -0.2], { visible: false });
      await g.cinema(async () => {
        aim(g, red, [-1.1, 1.3, -3.5], { fov: 46, drop: 0.2 });
        red.play('knock'); g.sound('knock'); await say(g, 'morning.2');
        await door(g, 'door'); sh.place([-0.7, 0, -3.3, 0.2]); sh.show(true); fi.show(true); red.place([0, 0, -1.2, N]);
        g.music('none', { fade: 0.1 }); aim(g, red, [0.05, 1.4, -3.1], { fov: 34 }); red.emote('shock'); red.play('startle');
        await say(g, 'morning.3');
        red.hold(null, 'hand_l'); prop(g, 'basket', 'basket', [0.4, 0, -1.3], { size: [0.5, 0.4, 0.4] }); g.sound('thud');
        red.idle('panic'); red.run([0, 0, 30]); g.cam.shot({ pos: [3, 2.2, -1.5], look: [0, 1, 8], fov: 50 }); await g.wait(1.4);
      });
      g.music('honeymoon', { level: 0.4 }); g.possess(sh); sh.place([-0.6, 0, -3, S]);
      await g.use([0.4, 0, -1.3], 'Take the basket', { text: 'Claim breakfast' });
      g.prop('basket').remove(); sh.hold('basket'); g.sound('munch');
      await g.cinema(async () => { sh.place([-0.7, 0, -2.2, 0.5]); fi.place([0.7, 0, -2.4, -0.5]); fi.lookAt(sh); aim(g, [sh, fi], [0.4, 2.0, 2.2], { fov: 42, dur: 3, drop: 0.14 }); await say(g, 'morning.4'); });
    } },

    { id: 'beach', title: 'Washed Ashore', film: [202, 221], stage: 'arr-beach', variant: 'day', async run(g) {
      const sh = g.hero('shrek', 'a', { control: 'none' }), fi = g.spawn('fiona', 'fiona', 'b'); g.music('honeymoon');
      const b = P(g, 'blanket'), sand = (x, z, yaw, dy = 0) => [x, g.world.height(x, z) + dy, z, yaw];
      // The blanket lies along the slope, its basket on the seaward side.
      prop(g, 'picnic', 'picnic', [0, b[1] + 0.01, -1], { size: [3, 0.05, 2.4], rot: [-0.075, 0, 0] });
      sh.mode = fi.mode = 'fixed';
      sit(sh, sand(-1.05, -1.1, 1.25, 0.02), 0, 'sit_floor'); sit(fi, sand(1.05, -1.1, -1.25, 0.02), 0, 'sit_floor');
      await g.cinema(async () => { aim(g, [sh, fi], [0.3, 1.5, 4.2], { fov: 42, dur: 4, push: 0.1, drop: 0.14 }); await say(g, 'beach.1'); });
      // Share the picnic.
      let k = 0;
      await strike(g, { n: 3, text: 'Toss Fiona a treat: press {act} in the green', label: 'Toss', sound: 'whoosh',
        onHit: () => act(sh, 'throw', () => { const f = prop(g, 'f' + k++, 'food', sh.at(0.15, 0.75, 0.8), { size: [0.2, 0.2, 0.2], data: { v: k } }); g.arc(f, up(fi.at(0, 0, 0.2), 0.85), 0.5, { height: 0.8 }).then(() => { f.remove(); g.sound('munch'); fi.play('eat'); }); }, { dur: 0.5, upper: true }),
        onMiss: () => { g.sound('splat'); fi.play('laugh'); } });
      const wave = prop(g, 'wave', 'wave', [0, SEA - 3, -40], { size: [50, 6, 8] });
      await g.cinema(async () => {
        g.cam.shot({ pos: [2.6, 1.7, 3.6], look: [0.3, 1.3, -12], fov: 52 }); g.sound('wave'); g.music('tension');
        fi.lookAt([0, 2, -20]); sh.lookAt([0, 2, -20]); fi.play('point');
        wave.to({ pos: [0, SEA - 0.3, -16] }, 1.2, 'out'); await say(g, 'beach.2');
      });
      await g.timing({ action: 'act', label: 'Brace!', window: 1.6, retry: false });
      const mm = g.spawn('mermaid', 'b', { visible: false, mode: 'fixed' });
      await g.cinema(async () => {
        await wave.to({ pos: [0, SEA - 0.5, 2] }, 0.8, 'in'); g.sound('splash_big'); g.fx('wave_crash', { pos: b, scale: 2 }); g.shake(0.6);
        await g.fadeOut(0.2, [0.85, 0.95, 1]);
        wave.set({ pos: [0, SEA - 6, -30] }); wave.remove(); fi.mode = 'ground'; fi.lookAt(null); sh.lookAt(null); stand(fi, at(g, 'blanket', 4, 3, -2.2));
        // She lands in his lap.
        sh.place(sand(-1.05, -1.1, 1.3, 0.02)); mm.show(true); mm.place([...sh.at(0.1, 0.12, 0.95), sh.yaw + Math.PI + 0.65]); mm.play('hug'); mm.lookAt(sh);
        sh.effect('wet'); fi.effect('wet'); sh.emote('shock');
        aim(g, [sh, mm], [0.6, 1.5, 2.8], { fov: 40, drop: 0.16 });
        await g.fadeIn(0.5); g.music('comedy'); await say(g, 'beach.3');
      });
      stand(sh); sh.mode = 'ground'; sh.emote(null); mm.lookAt(null); mm.place(sand(-0.1, -0.9, 0.6)); g.possess(fi, { kit: 'walk' });
      await g.use(mm, 'Grab her tail', { text: 'Get that mermaid off your husband' });
      mm.solid = false; mm.play('struggle', { loop: true });
      // Dragged by the tail, which trails from Fiona's hand.
      const stop = g.every(() => { const p = fi.at(0.45, 0, -1.3); p[1] = g.world.height(p[0], p[2]); mm.pos = p; mm.yaw = yawTo(p, fi.at(0.35, 0, 0)); });
      await g.reach('throw', { text: 'Drag her to the water', r: 2 });
      stop(); fi.place('throw');
      // Held by the tail, head outward. While she moves her own rig lays her back with the tail raised toward Fiona.
      const hold = (lift, tilt) => { mm.pos = fi.at(-0.1, lift, 1.15); mm.yaw = fi.yaw + Math.PI; mm.pitch = tilt; };
      const drag = g.every(() => { mm.speed = 2; });
      hold(0.7, 0); fi.idle('pull');
      g.cam.shot({ pos: fi.at(4.6, 1.9, -2.6), look: fi.at(0, 1.0, 0.8), fov: fit(g, 50, 4.6, 5.8), blend: 0.4 });
      await say(g, 'beach.4');
      let spin = N;
      await crank(g, { dur: 2, text: 'Spin her round! Tap {act} or circle {move}', label: 'Spin', gauge: 'Spin', sound: 'whoosh', update: (v, dt) => { spin += dt * (4 + v * 14); fi.yaw = spin; hold(0.7 + v * 0.1, -v * 0.15); } });
      fi.yaw = N; hold(0.7, 0);
      await charge(g, { text: 'Hold {act} and release to hurl her out to sea', label: 'Hurl', gauge: 'Throw' });
      await g.cinema(async () => {
        fi.idle('idle'); fi.play('toss', { dur: 0.7 }); g.cam.shot({ pos: fi.at(-3, 1.6, -5), look: fi.at(1.5, 4.5, 15), fov: 62 });
        await g.wait(0.3); g.sound('whoosh_heavy'); drag(); mm.speed = 0; mm.pitch = 0;
        const land = [8, SEA, -45]; await g.arc(mm, land, 1.8, { height: 7, stay: true });
        g.sound('splash_big'); g.fx('splash', { pos: land, scale: 3 }); mm.remove(); await g.wait(0.6);
        sh.turn(fi, true); sh.emote('love'); g.music('romance'); g.fx('hearts', { actor: sh });
        await line(g, 'beach.5', 'close');
      });
    } },

    { id: 'forge', title: 'One Ring', film: [221, 236], stage: 'arr-glade', async run(g) {
      const sh = g.hero('shrek', 'start'), fi = g.spawn('fiona', 'fiona', 'watch'); g.music('tender'); g.ambience('forge'); g.light('forest');
      const smith = g.spawn('dwarf', 'dwarf:smith', [-1.1, 0, 59, E], { pose: 'work', held: { hand_r: 'hammer' } });
      g.spawn('smith1', 'dwarf:smith', [-0.2, 0, 57.9, 0.2], { pose: 'work', held: { hand_r: 'hammer' } });
      g.spawn('smith2', 'dwarf:smith', [-2.3, 0, 56.3, 2.1], { pose: 'work' }); g.spawn('smith3', 'dwarf:smith', [2.9, 0, 56.2, -2.1], { pose: 'work' });
      const ring = prop(g, 'ring', 'ring_gold', [0, 0.9, 59], { size: [0.3, 0.1, 0.3], data: { heat: 1 } });
      secret(g, 'bench', 'Sniff the bottle', 'Beard oil', 'secret.2', async () => { sh.play('sniff'); });
      await g.reach('anvil', { text: 'Join the dwarves at the anvil', r: 1.2 });
      sh.place([0.1, 0, 60.1, N]); sh.hold('hammer'); smith.place([-1.2, 0, 58.3, 0.9]); smith.idle('hands_hips'); smith.lookAt(sh);
      g.cam.shot({ pos: [3.6, 2.0, 58.0], look: [-0.3, 1.1, 59.3], fov: fit(g, 54, 4, 4.1) });
      await say(g, 'forge.1');
      const blow = fn => act(sh, 'overhead', fn, { dur: 0.5, hitAt: 0.3 });
      await strike(g, { n: 5, text: 'Hammer the ring: press {act} in the gold', label: 'Hammer', sound: null, speed: 1.1,
        onHit: (k, pf) => blow(() => { g.sound('anvil', { rate: 1 + k * 0.05 }); g.fx('sparks', { pos: [0, 1, 59], scale: pf ? 1.6 : 1 }); g.shake(0.15); ring.data.heat = 1 - k * 0.15; if (k === 2) bark(g, 'forge.2'); }),
        onMiss: m => blow(() => { g.sound('impact_metal'); if (m === 1) g.say('forge.3', { wait: false }); }) });
      await g.wait(0.4);
      sh.hold(null); ring.remove(); sh.hold('ring');
      await g.until(() => !g.line, 3);
      await g.cinema(async () => {
        g.music('romance'); sh.place([1.5, 0, 62.5]); fi.place([2.9, 0, 62.5]); face(sh, fi); sh.lookAt(fi); fi.lookAt(sh);
        sh.idle('kneel'); sh.play('give', { dur: 3 });
        aim(g, [sh, fi], [2.2, 1.6, 66.8], { fov: 44, dur: 3, drop: 0.2 });
        await say(g, 'ring.1'); fi.play('take'); await g.wait(0.4); sh.hold(null); fi.hold('ring'); g.fx('sparkle', { pos: fi.at(0.2, 1.2, 0.6), color: '#ffd76a', scale: 0.5 });
        aim(g, sh, [2.5, 1.6, 64.0], { fov: 40, dur: 3 }); await say(g, 'ring.2');
        aim(g, fi, [1.9, 1.7, 63.9], { fov: 38, dur: 3 }); await say(g, 'ring.3');
        stand(sh); g.fx('hearts', { pos: [2.2, 2.4, 62.5] });
      });
    } },

    { id: 'meadow', title: 'Daisy Meadow', film: [236, 248], stage: 'arr-glade', async run(g) {
      const sh = g.hero('shrek', 'meadow', { kit: 'run' }), fi = g.spawn('fiona', at(g, 'meadow', 0, -6)); g.music('honeymoon', { level: 0.8 });
      chat(g, ['meadow.1']);
      coinPath(g, ['meadow', 'm1', 'm2'], 6);
      await g.challenge('chase', { target: fi, path: ['m1', 'm2'], speed: 5, text: 'Catch Fiona in the meadow' });
      const arms = i => ({ hand_r: i % 2 ? 'torch' : 'pitchfork' }), mx = clamp(sh.pos[0], -12, 12), mz = Math.min(sh.pos[2] + 14, 26);
      const mob = [0, 1, 2, 3].map(i => g.spawn('mob' + i, 'villager', [mx + (i - 1.5) * 2.4, mz + (i % 2) * 1.5], { yaw: N, held: arms(i) }));
      await g.cinema(async () => {
        g.music('chase');
        for (const m of mob) m.run([m.pos[0], mz - 5 + (m.pos[2] - mz)], { speed: 3 });
        g.cam.shot({ pos: [mx + 1.2, 2.3, mz - 10], look: [mx, 1.2, mz - 4], fov: fit(g, 42, 8, 6), dur: 2.5, to: { pos: [mx + 1, 2.2, mz - 9.6] } });
        await say(g, 'meadow.2', { actor: 'mob1' });
      });
      for (const m of mob) m.remove();
      fi.follow(sh, { gap: 1.5, side: 1.2 });
      coinPath(g, [sh.pos, 'm3', 'm4'], 5);
      await g.challenge('escape', { to: 'm4', text: 'Run for the trees!', chasers: [-3, 0, 3].map((x, i) => ({ char: 'villager', at: at(g, sh, x, 16), spawn: { held: arms(i) } })), speed: 4.5, r: 4 });
      await g.fadeOut(0.3);
    } },

    { id: 'mob', title: 'Kung Fu Honeymoon', film: [248, 262], stage: 'arr-glade', async run(g) {
      const fi = g.hero('fiona', 'grove', { kit: 'fiona' }), sh = g.spawn('shrek', 'shrek', 'snare'); g.music('chase');
      const net = prop(g, 'net', 'net', 'snare', { size: [2, 2.4, 2] });
      await g.cinema(async () => {
        g.cam.shot({ pos: [4, 2.6, -58], look: [0, 3, -63.8], fov: 50 });
        g.sound('whoosh'); sh.mode = 'fixed'; sh.idle('struggle'); sh.yaw = S;
        say(g, 'meadow.3', { wait: false });
        await g.all(g.arc(sh, [0, 2.3, -64], 0.8, { stay: true, ease: 'out', face: false }), net.to({ pos: [0, 2, -64] }, 0.8, 'out'));
        sh.mode = 'fly'; sh.idle('trapped'); await g.until(() => !g.line, 2);
      });
      const sway = g.every(() => { const x = Math.sin(g.time * 1.5) * 0.15; sh.pos = [x, 2.3, -64]; net.pos = [x, 2, -64]; });
      fi.turn(S, true); await line(g, 'mob.1', 'medium'); fi.turn(N, true); g.cam.follow({ blend: 0.4 });
      const B = banter(g); let kos = 0;
      g.on('ko', () => { kos++; if (kos === 2) B('mob.2'); });
      await g.brawl({ text: 'Send the mob packing', music: 'fight', waves: [
        { foes: [{ type: 'villager', at: ['mob1', 'mob2'], n: 2 }, { type: 'villager_torch', at: 'mob3' }] },
        { text: 'More villagers!', start: () => B('mob.3'), foes: [{ type: 'villager', at: ['mob4', 'mob5', 'mob1'], n: 3 }, { type: 'villager_torch', at: 'mob2' }] }] });
      const last = g.spawn('villager', [clamp(fi.pos[0] + 3, -8, 8), 0, clamp(fi.pos[2] + 3, -66, -52)]); last.turn(fi, true);
      await g.cinema(async () => {
        last.emote('fear'); g.cam.frame(last, 'medium'); await say(g, 'mob.4'); last.run([0, 0, -20]); await g.wait(0.8); last.remove();
        sway(); g.music('romance');
        await cut(g, () => {
          fi.place([0, 0, -62.2, N]); sh.mode = 'fixed'; sh.place([0, 0, -63.3, S]); net.show(false);
          g.cam.shot({ pos: [3.8, 1.8, -62.2], look: [0, 1.55, -62.75], fov: fit(g, 40, 3.2, 3.8), dur: 3, ease: 'linear', to: { pos: [3.4, 1.8, -62.3] } });
        });
        sh.play('kiss'); fi.play('kiss'); g.after(0.8, () => { g.sound('kiss'); g.fx('hearts', { pos: [0, 2.5, -62.7] }); }); await g.wait(2.3); await g.fadeOut(0.4);
      });
    } },

    { id: 'bath', title: 'Mud Bath', film: [262, 278], stage: 'swamp', variant: 'night', async run(g) {
      const [bx, bz] = BATH, sh = g.hero('shrek', [bx + 2, -0.7, bz + 4, N]), fi = g.spawn('fiona', [bx, -0.55, bz - 0.8, S - 0.4], { mode: 'fixed', pose: 'sit_floor' });
      g.light('dusk', { sun: { dir: [-0.5, 0.7, 0.4], color: '#ffb070', intensity: 1.6 }, ambient: { color: '#a89890', intensity: 0.6 }, grade: { adapt: 0.7, target: 52, warmth: 0.15 } }); g.music('tender');
      sh.place([16.4, 0, -3.2, 2.5]);
      const jars = [[-2.8, 1.2], [-2.6, -1.4], [0, 3], [2.8, 1], [2.6, -1.6], [0, -3]].map(([x, z], i) => prop(g, 'jar' + i, 'jar', [bx + x, Math.max(-0.1, g.world.height(bx + x, bz + z)), bz + z], { size: [0.35, 0.5, 0.35], data: { lit: 0, hue: i } }));
      const c = [17.5, 1.9, -6.5];
      g.cam.shot({ pos: [11.5, 2.4, -6.5], look: c, fov: fit(g, 52, 5.6, 6) });
      const net = prop(g, 'catcher', 'jar', c, { size: [0.4, 0.55, 0.4], data: { lit: 0.3 } });
      await catcher(g, { center: c, right: [0, 0, 1], span: [2.6, 1.3], n: 6, catcher: net, text: 'Catch fireflies for the jars with {move}', sound: 'sparkle', fx: 'fairy_dust',
        make: (k, p) => prop(g, 'ff' + k, 'firefly', p, { size: [0.2, 0.2, 0.2], data: { hue: k } }),
        onCatch: (k, p, o) => { o.remove(); jars[k - 1].set({ state: 1 }); } });
      net.remove();
      await g.cinema(async () => {
        const both = () => aim(g, [sh, fi], [bx - 4.2, 1.1, bz], { fov: 40, dur: 4 });
        await cut(g, () => { sh.mode = 'fixed'; sh.place([bx, -0.7, bz + 0.9, -N + 0.4]); sh.idle('sit_floor'); sh.effect('mud', 0.6); fi.effect('mud', 0.6); sh.lookAt(fi); fi.lookAt(sh); both(); });
        await say(g, 'bath.1');
        g.sound('fart'); g.sound('bubbling'); g.fx('stink', { pos: [bx, 0, bz + 0.4] }); await g.wait(0.8);
        await converse(g, ['bath.2', 'bath.3', 'bath.4'], { 'bath.2': { pos: [bx - 1.9, 0.8, bz + 0.1], look: fi, fov: 38 }, 'bath.3': { pos: [bx - 2.1, 0.9, bz + 0.1], look: sh, fov: 42 }, '*': both });
      });
      aim(g, [sh, fi], [bx - 4.4, 1.5, bz], { fov: 44, drop: 0.2 });
      await crank(g, { dur: 2, text: 'Bubble battle! Tap {act}', label: 'Bubble', gauge: 'Bubbles', sound: 'bubbling', color: '#a08050',
        update: (v, dt, s) => { const q = Math.floor(v * 6); if (q > (s.q || 0)) { s.q = q; g.fx('mud_splash', { pos: [bx + g.rand.range(-1, 1), -0.1, bz + g.rand.range(-1, 1)] }); for (const j of jars) j.to({ rot: [0.2, 0, 0.2] }, 0.1).then(() => j.to({ rot: [0, 0, 0] }, 0.2)); } } });
      g.sound('fart', { rate: 0.7 }); g.fx('stink', { pos: [bx, 0.2, bz], scale: 2 }); fi.play('laugh'); sh.play('laugh'); await g.wait(1.5); await g.fadeOut(0.4);
    } },

    { id: 'moon', title: 'Under the Moon', film: [278, 290], stage: 'arr-beach', variant: 'moon', async run(g) {
      const sh = g.hero('shrek', at(g, 'blanket', 0.7, 2, W), { control: 'none' }), fi = g.spawn('fiona', at(g, 'blanket', -0.7, 2, E)); g.music('romance');
      const mid = mix(sh.pos, fi.pos, 0.5);
      sh.lookAt(fi); fi.lookAt(sh);
      aim(g, [sh, fi], [mid[0], mid[1] + 1.5, mid[2] + 5], { fov: 40, drop: 0.15 });
      await say(g, 'moon.1');
      await g.use(null, 'Kiss Fiona');
      await g.cinema(async () => {
        kiss(g, sh, fi, 'dip_kiss');
        await g.cam.orbit(mid, { abs: true, from: -0.5, to: 0.5, radius: 5, height: 1.4, up: 1.25, dur: 3, fov: fit(g, 40, 3.4, 5) });
        aim(g, [sh, fi], [mid[0] - 1.6, mid[1] + 1.6, mid[2] + 4], { fov: 38, dur: 4 });
        await say(g, 'moon.2');
        await g.fadeOut(0.6);
      });
    } },
  ] });
