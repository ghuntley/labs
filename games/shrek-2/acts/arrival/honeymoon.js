import lines from './lines/honeymoon.js';
import { chapter, fit, cradle, P, at, up, prop, say, chat, bark, banter, line, converse, sit, stand, face, glide, cut, door, shut, opened, secret, coinArc, coinPath, N, S, E, W, lerp, mix, clamp, flatDist } from './lib/kit.js';
import { strike, charge, steady, crank, catcher, evade, game } from './lib/games.js';
import { IN } from './stages/arr-cottage.js';
import { SEA } from './stages/arr-beach.js';
import { BATH } from './stages/swamp.js';

const inside = (x, y, z, yaw) => (yaw === undefined ? [IN[0] + x, y, IN[2] + z] : [IN[0] + x, y, IN[2] + z, yaw]);
const carryPose = cradle;
const ROOM = { ambient: { intensity: 0.6 }, sun: { intensity: 2.2 } };
function setDown(sh, fi, to) { sh.stopMove(); fi.dismount(to); }

export default chapter({ id: 'honeymoon', lines, stages: ['arr-cottage', 'arr-beach', 'arr-glade', 'swamp'], cast: ['shrek', 'fiona:white', 'fiona', 'redhood', 'mermaid', 'dwarf:smith', 'villager'], moves: ['carry_person', 'carried', 'hammer', 'toss', 'hang', 'dip_kiss', 'flying_kick'], fx: ['wave_crash', 'sparks', 'fireflies', 'hearts'],
  scenes: [
    { id: 'cottage', title: 'Just Married', film: [154, 179], stage: 'arr-cottage', variant: 'dusk', async run(g) {
      const sh = g.hero('shrek', 'start', { speed: 0.8, noJump: true }), fi = g.spawn('fiona', 'fiona:white', 'start');
      g.music('honeymoon'); carryPose(sh, fi);
      await g.cinema(async () => {
        g.cam.shot({ pos: [-3.2, 2.0, 6], look: sh, track: true, fov: 45, dur: 5, to: { pos: [-3.4, 2.1, 4] } });
        sh.walk([0, 0, 10, N]); await say(g, 'cottage.1'); await say(g, 'cottage.2');
      });
      g.coinLine([0, 0, 8], [0, 0, 0], 5, { kind: 'gumdrop' });
      secret(g, 'knob', 'Taste the doorknob', 'Gumdrop doorknob', 'secret.1', async () => g.sound('munch'));
      await g.use([0, 0, -1.8], 'Carry her inside', { text: 'Carry Fiona to the cottage', r: 1.8 });
      sh.place([0, 0, -2.4, N]); await door(g, 'door');
      g.cam.shot({ pos: [0, 2, 5], look: [0, 1.6, -3], fov: 45, blend: 0.5 });
      await steady(g, { dur: 3.5, text: 'Squeeze through the doorway with {move}', gauge: 'Fit', goal: 'Through the door',
        update: (off, p) => { sh.pos = [off * 0.3, 0, lerp(-2.4, -3.6, p)]; sh.yaw = N + off * 0.6; },
        onWobble: () => { g.sound('thud'); g.fx('crumbs', { pos: [0, 2, -3.9] }); g.shake(0.2); } });
      await g.cinema(async () => {
        await cut(g, () => { g.light('cottage', ROOM); setDown(sh, fi, 'in_a'); sh.place('in_b'); face(sh, fi); g.cam.shot({ pos: inside(0.3, 1.9, 3.7), look: inside(0, 1.6, 0), fov: 50 }); });
        sh.play('kiss'); fi.play('kiss'); g.sound('kiss'); g.fx('hearts', { pos: inside(0, 2.3, 0) });
        await g.cam.shot({ pos: inside(0.3, 1.9, 3.7), look: inside(0, 1.6, 0), fov: 50, dur: 2.2, to: { pos: inside(0, 1.9, 3.1) } });
        await cut(g, () => { g.light('sunset'); sh.show(false); fi.show(false); g.hook('title', true); g.emit('fireflies', { pos: [0, 40, 9], size: [10, 6, 4] }); });
        g.sound('shimmer');
        await g.cam.shot({ pos: [0, 40, 19], look: [0, 40, 8], fov: 45, dur: 3, to: { pos: [0, 40, 16] } });
        g.hook('title', false); await g.fadeOut(0.4);
      });
    } },

    { id: 'morning', title: 'Room Service', film: [179, 202], stage: 'arr-cottage', variant: 'morning', async run(g) {
      const sh = g.hero('shrek', 'mirror', { control: 'none' }); g.music('comedy', { level: 0.4 });
      await g.cinema(async () => { await g.cam.shot({ pos: [5, 4, 24], look: [-1, 3, -6], fov: 45, dur: 2.5, to: { pos: [3, 3, 18] } }); });
      g.light('cottage', ROOM); sh.effect('flour', 0.25); sh.place(inside(3.4, 0, -1.9, -2.3));
      g.cam.shot({ pos: inside(1.0, 2.0, -3.3), look: inside(3.4, 1.7, -1.9), fov: 45 });
      await say(g, 'morning.1');
      await strike(g, { n: 3, text: 'Shave off the icing: press {act} in the green', label: 'Shave', sound: 'whoosh',
        onHit: k => { sh.play('flick'); sh.effect('flour', Math.max(0, 0.25 - k * 0.08)); g.fx('milk_splash', { pos: sh.at(0, 1.8, 0.3), scale: 0.3 }); },
        onMiss: () => { g.sound('splat'); sh.play('hit_head'); } });
      sh.effect('flour', 0);
      await cut(g, () => { g.light('morning'); sh.place([0, 0, -3.6, S]); sh.show(false); });
      const red = g.spawn('redhood', [0, 0, 16, N], { held: { hand_r: 'basket' } });
      g.possess(red, { kit: 'walk' }); g.music('comedy');
      g.coinLine([0, 0, 13], [0, 0, 0], 6, { kind: 'gumdrop' });
      await g.use([0, 0, -2.6], 'Knock', { text: 'Deliver muffins to the newlyweds', r: 1.8 });
      red.place([0, 0, -2.4, N]);
      const fi = g.spawn('fiona', [0.6, 0, -3.7, S], { visible: false });
      await g.cinema(async () => {
        g.cam.shot({ pos: [1.8, 1.3, 0.5], look: [0, 1.3, -3.5], fov: 45 });
        red.play('knock'); g.sound('knock'); await say(g, 'morning.2');
        await door(g, 'door'); sh.place([-0.6, 0, -3.5, S]); sh.show(true); fi.show(true); red.place([0, 0, -1.2, N]);
        g.music('none', { fade: 0.1 }); g.cam.frame(red, 'close', { angle: 0.6 }); red.emote('shock');
        await say(g, 'morning.3');
        red.hold(null); prop(g, 'basket', 'basket', [0.3, 0, -1.4], { size: [0.5, 0.4, 0.4] }); g.sound('thud');
        red.run([0, 0, 30]); g.cam.shot({ pos: [3, 2.5, -1], look: [0, 1, 8], fov: 50 }); await g.wait(1.4);
      });
      g.music('honeymoon', { level: 0.4 }); g.possess(sh); sh.place([-0.6, 0, -3, S]);
      await g.use([0.3, 0, -1.4], 'Take the basket', { text: 'Claim breakfast' });
      g.prop('basket').remove(); sh.hold('basket'); g.sound('munch');
      await g.cinema(async () => { sh.place([-0.7, 0, -2.2, 0.5]); fi.place([0.7, 0, -2.4, -0.5]); g.cam.shot({ pos: [0.4, 1.9, 2.2], look: [0, 1.6, -2.3], fov: 42 }); await say(g, 'morning.4'); });
    } },

    { id: 'beach', title: 'Washed Ashore', film: [202, 221], stage: 'arr-beach', variant: 'day', async run(g) {
      const sh = g.hero('shrek', 'a', { control: 'none' }), fi = g.spawn('fiona', 'fiona', 'b'); g.music('honeymoon');
      prop(g, 'picnic', 'picnic', 'blanket', { size: [3, 0.05, 2.4] });
      sit(sh, null, 0, 'sit_floor'); sit(fi, null, 0, 'sit_floor');
      const b = P(g, 'blanket');
      await g.cinema(async () => { g.cam.shot({ pos: [0, 1.6, 5], look: up(b, 0.8), fov: 45, dur: 4, to: { pos: [0.5, 1.3, 3.5] } }); await say(g, 'beach.1'); });
      // Share the picnic.
      let k = 0;
      await strike(g, { n: 3, text: 'Toss Fiona a treat: press {act} in the green', label: 'Toss', sound: 'munch',
        onHit: () => { sh.play('throw', { upper: true }); const f = prop(g, 'f' + k++, 'food', sh.chest, { size: [0.2, 0.2, 0.2] }); g.arc(f, fi.eye, 0.5, { height: 0.8 }).then(() => { f.remove(); fi.play('eat'); }); },
        onMiss: () => { g.sound('splat'); fi.play('laugh'); } });
      const wave = prop(g, 'wave', 'wave', [0, SEA - 3, -40], { size: [50, 6, 8] });
      await g.cinema(async () => {
        g.cam.shot({ pos: [4, 2.5, 6], look: [0, 1, -12], fov: 50 }); g.sound('wave'); g.music('tension');
        wave.to({ pos: [0, SEA - 0.3, -18] }, 1.8, 'out'); await say(g, 'beach.2');
      });
      await g.timing({ action: 'act', label: 'Brace!', window: 1.6, retry: false });
      const mm = g.spawn('mermaid', 'b', { visible: false, mode: 'fixed' });
      await g.cinema(async () => {
        await wave.to({ pos: [0, SEA - 0.5, 2] }, 0.8, 'in'); g.sound('splash_big'); g.fx('wave_crash', { pos: b, scale: 2 }); g.shake(0.6);
        await g.fadeOut(0.2, [0.85, 0.95, 1]);
        wave.set({ pos: [0, SEA - 6, -30] }); wave.remove(); fi.place(at(g, 'blanket', 4, 3, -2.2)); stand(fi);
        mm.show(true); mm.place(at(g, 'a', 0.9, 0, W)); sh.effect('wet'); fi.effect('wet');
        g.cam.shot({ pos: [b[0] - 0.5, b[1] + 1.5, b[2] + 3.8], look: [b[0] - 0.5, b[1] + 0.9, b[2]], fov: 42 });
        await g.fadeIn(0.5); g.music('comedy'); await say(g, 'beach.3');
      });
      stand(sh); g.possess(fi, { kit: 'walk' });
      await g.use(mm, 'Grab her tail', { text: 'Get that mermaid off your husband' });
      const stop = g.every(() => { mm.pos = fi.at(0, 0, -1.3); mm.yaw = fi.yaw + Math.PI; });
      await g.reach('throw', { text: 'Drag her to the water', r: 2 });
      stop(); fi.place('throw'); mm.place(fi.at(0, 0.8, 1));
      g.cam.shot({ pos: fi.at(3, 1.2, -4), look: fi.at(0, 2, 6), fov: 50, blend: 0.4 });
      await say(g, 'beach.4');
      let spin = 0;
      await crank(g, { dur: 2, text: 'Spin her round! Tap {act} or circle {move}', label: 'Spin', gauge: 'Spin', sound: 'whoosh', update: (v, dt) => { spin += dt * (4 + v * 14); fi.yaw = spin; mm.pos = fi.at(0, 1, 1.4); mm.yaw = spin + Math.PI; } });
      fi.yaw = N;
      await charge(g, { text: 'Hold {act} and release to hurl her out to sea', label: 'Hurl', gauge: 'Throw' });
      await g.cinema(async () => {
        fi.play('toss'); g.sound('whoosh_heavy'); g.cam.shot({ pos: fi.at(-2.5, 0.8, -3.5), look: fi.at(0, 3, 15), fov: 55 });
        const land = [8, SEA, -45]; await g.arc(mm, land, 1.8, { height: 10, stay: true });
        g.sound('splash_big'); g.fx('splash', { pos: land, scale: 3 }); mm.remove(); await g.wait(0.6);
        sh.turn(fi, true); sh.emote('love'); g.music('romance'); g.fx('hearts', { actor: sh });
        await line(g, 'beach.5', 'close');
      });
    } },

    { id: 'forge', title: 'One Ring', film: [221, 236], stage: 'arr-glade', async run(g) {
      const sh = g.hero('shrek', 'start'), fi = g.spawn('fiona', 'fiona', 'watch'); g.music('tender'); g.ambience('forge'); g.light('forest');
      const smiths = ['smith', 'smith2', 'smith3', 'smith4'].map((m, i) => g.spawn(i ? 'smith' + i : 'dwarf', 'dwarf:smith', m, { pose: 'work', held: { hand_r: 'hammer' } }));
      const ring = prop(g, 'ring', 'ring_gold', [0, 0.9, 59], { size: [0.3, 0.1, 0.3], data: { heat: 1 } });
      secret(g, 'bench', 'Sniff the bottle', 'Beard oil', 'secret.2', async () => { sh.play('sniff'); });
      await g.reach('anvil', { text: 'Join the dwarves at the anvil', r: 1.2 });
      sh.place('anvil'); sh.hold('hammer');
      g.cam.shot({ pos: [3.4, 2.3, 60.8], look: [0, 1.2, 59.4], fov: 45 });
      await say(g, 'forge.1');
      await strike(g, { n: 5, text: 'Hammer the ring: press {act} in the gold', label: 'Hammer', sound: 'anvil', speed: 1.1,
        onHit: (k, pf) => { sh.play('hammer'); g.fx('sparks', { pos: [0, 1, 59], scale: pf ? 1.6 : 1 }); g.shake(0.15); ring.data.heat = 1 - k * 0.15; if (k === 2) bark(g, 'forge.2'); },
        onMiss: m => { sh.play('hammer'); g.sound('impact_metal'); if (m === 1) g.say('forge.3', { wait: false }); } });
      sh.hold(null); ring.remove(); sh.hold('ring');
      await g.until(() => !g.line, 3);
      await g.cinema(async () => {
        g.music('romance'); sh.place([1.5, 0, 62.5]); fi.place([3, 0, 62.5]); face(sh, fi);
        g.cam.shot({ pos: [2.2, 1.7, 67.3], look: [2.2, 1.3, 62.5], fov: 42 });
        sh.idle('kneel'); await say(g, 'ring.1'); sh.hold(null); fi.hold('ring'); g.fx('sparkle', { pos: fi.chest, color: '#ffd76a' });
        await line(g, 'ring.2', 'close', { from: fi }); await line(g, 'ring.3', 'close', { from: sh });
        stand(sh); g.fx('hearts', { pos: [2.2, 2.4, 62.5] });
      });
      void smiths;
    } },

    { id: 'meadow', title: 'Daisy Meadow', film: [236, 248], stage: 'arr-glade', async run(g) {
      const sh = g.hero('shrek', 'meadow', { kit: 'run' }), fi = g.spawn('fiona', at(g, 'meadow', 0, -6)); g.music('honeymoon', { level: 0.8 });
      chat(g, ['meadow.1']);
      coinPath(g, ['meadow', 'm1', 'm2'], 6);
      await g.challenge('chase', { target: fi, path: ['m1', 'm2'], speed: 5, text: 'Catch Fiona in the meadow' });
      const mob = [0, 1, 2, 3].map(i => g.spawn('mob' + i, 'villager', at(g, sh, (i - 1.5) * 3, 14, N), { held: { hand_r: i % 2 ? 'torch' : 'pitchfork' } }));
      await g.cinema(async () => {
        g.music('chase'); g.cam.shot({ pos: at(g, sh, 2, 8).slice(0, 3).map((v, i) => v + (i === 1 ? 1.5 : 0)), look: mob[1], fov: 45 });
        for (const m of mob) m.run(at(g, m, 0, -6));
        await say(g, 'meadow.2', { actor: 'mob1' });
      });
      for (const m of mob) m.remove();
      fi.follow(sh, { gap: 1.5, side: 1.2 });
      coinPath(g, [sh.pos, 'm3', 'm4'], 5);
      await g.challenge('escape', { to: 'm4', text: 'Run for the trees!', chasers: [-3, 0, 3].map(x => ({ char: 'villager', at: at(g, sh, x, 16) })), speed: 4.5, r: 4 });
      await g.fadeOut(0.3);
    } },

    { id: 'mob', title: 'Kung Fu Honeymoon', film: [248, 262], stage: 'arr-glade', async run(g) {
      const fi = g.hero('fiona', 'grove', { kit: 'fiona' }), sh = g.spawn('shrek', 'shrek', 'snare'); g.music('chase');
      const net = prop(g, 'net', 'net', 'snare', { size: [2, 2.4, 2] });
      await g.cinema(async () => {
        g.cam.shot({ pos: [6, 2, -54], look: [0, 2.5, -63], fov: 50 });
        g.sound('whoosh'); sh.mode = 'fixed'; sh.idle('hang'); sh.yaw = S;
        say(g, 'meadow.3', { wait: false });
        await g.all(g.arc(sh, [0, 2.2, -64], 0.8, { stay: true, ease: 'out', face: false }), net.to({ pos: [0, 2, -64] }, 0.8, 'out'));
        sh.idle('trapped');
      });
      const sway = g.every(() => { const x = Math.sin(g.time * 1.5) * 0.15; sh.pos = [x, 2.2, -64]; net.pos = [x, 2, -64]; });
      await line(g, 'mob.1', 'medium'); g.cam.follow({ blend: 0.4 });
      const B = banter(g); let kos = 0;
      g.on('ko', () => { kos++; if (kos === 2) B('mob.2'); });
      await g.brawl({ text: 'Send the mob packing', music: 'fight', waves: [
        { foes: [{ type: 'villager', at: ['mob1', 'mob2'], n: 2 }, { type: 'villager_torch', at: 'mob3' }] },
        { text: 'More villagers!', start: () => B('mob.3'), foes: [{ type: 'villager', at: ['mob4', 'mob5', 'mob1'], n: 3 }, { type: 'villager_torch', at: 'mob2' }] }] });
      const last = g.spawn('villager', at(g, fi, 3, 3));
      await g.cinema(async () => {
        g.cam.frame(last, 'medium'); await say(g, 'mob.4'); last.run([0, 0, -20]); await g.wait(0.8);
        sway(); g.music('romance'); fi.place([0, 0, -62.6, N]);
        await g.all(glide(g, sh, [0, 1.2, -63.6], 0.8, { face: false }), net.to({ pos: [0, 1, -63.6] }, 0.8));
        g.cam.shot({ pos: [3.2, 1.9, -63], look: [0, 1.9, -63], fov: 40, dur: 2.5, to: { pos: [2.6, 1.9, -63] } });
        fi.play('kiss'); g.sound('kiss'); g.fx('hearts', { pos: [0, 2.6, -63] }); await g.wait(2.2); await g.fadeOut(0.4);
      });
    } },

    { id: 'bath', title: 'Mud Bath', film: [262, 278], stage: 'swamp', variant: 'night', async run(g) {
      const [bx, bz] = BATH, sh = g.hero('shrek', [bx + 2, -0.7, bz + 4, N]), fi = g.spawn('fiona', [bx, -0.7, bz - 0.8, S], { mode: 'fixed', pose: 'sit_floor' });
      g.light('dusk', { sun: { dir: [-0.5, 0.7, 0.4], color: '#ffb070', intensity: 1.6 }, ambient: { color: '#a89890', intensity: 0.6 }, grade: { adapt: 0.7, target: 52, warmth: 0.15 } }); g.music('tender');
      sh.place([16.2, 0, -4.2, -1.9]);
      const jars = [[-2.8, 1.2], [-2.6, -1.4], [0, 3], [2.8, 1], [2.6, -1.6], [0, -3]].map(([x, z], i) => prop(g, 'jar' + i, 'jar', [bx + x, Math.max(-0.1, g.world.height(bx + x, bz + z)), bz + z], { size: [0.35, 0.5, 0.35], data: { lit: 0, hue: i } }));
      const c = [17.5, 1.9, -6.5];
      g.cam.shot({ pos: [11.5, 2.4, -6.5], look: c, fov: fit(g, 52, 5.6, 6) });
      const net = prop(g, 'catcher', 'jar', c, { size: [0.4, 0.55, 0.4], data: { lit: 0.3 } });
      await catcher(g, { center: c, right: [0, 0, 1], span: [2.6, 1.3], n: 6, catcher: net, text: 'Catch fireflies for the jars with {move}', sound: 'sparkle', fx: 'fairy_dust',
        make: (k, p) => prop(g, 'ff' + k, 'firefly', p, { size: [0.2, 0.2, 0.2], data: { hue: k } }),
        onCatch: (k, p, o) => { o.remove(); jars[k - 1].set({ state: 1 }); } });
      net.remove();
      await g.cinema(async () => {
        await cut(g, () => { sh.mode = 'fixed'; sh.place([bx, -0.7, bz + 0.9, N]); sh.idle('sit_floor'); sh.effect('mud', 0.6); fi.effect('mud', 0.6); g.cam.shot({ pos: [bx - 4.5, 1.2, bz], look: [bx, 0.4, bz], fov: 42 }); });
        await say(g, 'bath.1');
        g.sound('fart'); g.sound('bubbling'); g.fx('stink', { pos: [bx, 0, bz + 0.4] }); await g.wait(0.8);
        await say(g, 'bath.2'); await say(g, 'bath.3'); await say(g, 'bath.4');
      });
      await crank(g, { dur: 2, text: 'Bubble battle! Tap {act}', label: 'Bubble', gauge: 'Bubbles', sound: 'bubbling', color: '#a08050',
        update: (v, dt, s) => { const q = Math.floor(v * 6); if (q > (s.q || 0)) { s.q = q; g.fx('mud_splash', { pos: [bx + g.rand.range(-1, 1), -0.1, bz + g.rand.range(-1, 1)] }); for (const j of jars) j.to({ rot: [0.2, 0, 0.2] }, 0.1).then(() => j.to({ rot: [0, 0, 0] }, 0.2)); } } });
      g.sound('fart', { rate: 0.7 }); g.fx('stink', { pos: [bx, 0.2, bz], scale: 2 }); fi.play('laugh'); sh.play('laugh'); await g.wait(1.5); await g.fadeOut(0.4);
    } },

    { id: 'moon', title: 'Under the Moon', film: [278, 290], stage: 'arr-beach', variant: 'moon', async run(g) {
      const sh = g.hero('shrek', at(g, 'blanket', 0.7, 2, W), { control: 'none' }), fi = g.spawn('fiona', at(g, 'blanket', -0.7, 2, E)); g.music('romance');
      const mid = mix(sh.pos, fi.pos, 0.5);
      g.cam.shot({ pos: [mid[0], mid[1] + 1.4, mid[2] + 5.5], look: up(mid, 2.0), fov: 42 });
      await say(g, 'moon.1');
      await g.use(null, 'Kiss Fiona');
      await g.cinema(async () => {
        sh.play('dip_kiss'); fi.play('dip_kiss'); g.sound('kiss'); g.fx('hearts', { pos: up(mid, 2.5) });
        await g.cam.orbit(mid, { abs: true, from: -0.5, to: 0.5, radius: 5, height: 1.6, up: 1.8, dur: 3, fov: 40 });
        await say(g, 'moon.2');
        await g.fadeOut(0.6);
      });
    } },
  ] });
