// Chapter 16: The Great Potion Heist.
import lines from './lines/heist.js';
import { label, npc, chapter, cam, L, T, N, S, E, W, rel, pos, up, face, faceAll, clear, prop, banter, pals, gatherAt, settle, hop, bonk, poof, zap, cheer, shotOn, twoShot, extras, note, coinPath, coinRing, patrol, crowd, fairy, glide, perch, attach, brawl, take, offset, yawTo, mix, flatDist, clamp, lerp, damp, angle } from './lib/kit.js';
import { trace, hazards, roam, charge, wiggle, route } from './lib/games.js';
import { climb, shelfCoins, JARS, STOPS } from './lib/climb.js';
import { ease, harm } from './lib/tuning.js';
import * as U from './lib/ui.js';
import { PRIZE, shelfAt, shelfAngle, rowY, CLIMB_R } from './stages/vault.js';
import { BELT, BELT_Y, DECK_Y, LINE, CAULDRON } from './stages/factory.js';

const prizeAt = () => shelfAt(PRIZE.u, rowY(PRIZE.row), CLIMB_R + 0.45);
function vaultSet(g) {
  const cart = prop(g, 'cart', 'cart', 'cart', { size: [1.2, 1.1, 1.8], solid: true });
  const prize = prop(g, 'prize', 'potion', [...prizeAt(), shelfAngle(PRIZE.u) + Math.PI], { size: [0.25, 0.4, 0.25], data: { color: '#40a0ff', glow: 1.4 } });
  const pane = prop(g, 'pane', 'pane', [...shelfAt(PRIZE.u, rowY(PRIZE.row), CLIMB_R + 0.2), shelfAngle(PRIZE.u) + Math.PI], { size: [1.1, 0.8, 0.03], surface: 'glass' });
  g.emit('sparkles', { pos: up(prizeAt(), 0.3), size: 0.3, color: '#60b0ff' });
  return { cart, prize, pane };
}
function elves(g, n, area, o = {}) { return crowd(g, n, { kind: 'elves', area, mood: 'idle', ...o }); }

export default chapter({
  id: 'heist', lines, stages: ['pot-factory', 'pot-vault'], cast: ['shrek', 'shrek:hazmat', 'donkey', 'puss', 'elf', 'elf:worker', 'jerome', 'godmother', 'charming', 'dove'],
  fx: ['potion_burst', 'potion_splash', 'doves', 'feathers', 'shatter', 'alarm_light', 'steam'],
  scenes: [
    { id: 'disguise', title: 'Borrowing a Uniform', film: [2624, 2646], stage: 'pot-factory', async run(g) {
      const shrek = g.hero('shrek', 'nook', { kit: ['sneak'] }), donkey = g.spawn('donkey', [18.5, 0, 38, W]), puss = g.spawn('puss', [16, 0, 38, W]);
      const cart = prop(g, 'cart', 'cart', [15, 0, 33, W], { size: [1.2, 1.1, 1.8] });
      const elf = g.spawn('elf1', 'elf', [9.5, 0, 26, S]);
      elves(g, 30, [-9, -30, -7.2, 28], { face: E });
      g.music('sneak', { level: 0.5 });
      patrol(g, elf, [[9.5, 0, 37], [9.5, 0, 27]], { speed: 1.5, pause: 2 });
      await g.cinema(async () => { shrek.place([12.5, 0, 37.6, -1.9]); cam(g, { pos: [9, 2, 39.5], look: [13.5, 1.3, 37.5], fov: 45, dur: 2.5, to: { pos: [9.6, 1.9, 39.2] } }); shrek.play('shush'); await g.wait(2.2); });
      await g.use(elf, 'Grab the worker', { text: 'Borrow a uniform from a passing worker', r: 2.6 });
      await g.cinema(async () => {
        elf.place([10, 0, 33, S]); shrek.place([14, 0, 35]); shrek.show(false);
        cam(g, { pos: [4, 1.8, 35], look: [12, 1.4, 35], fov: 45 });
        await elf.walk([10.5, 0, 37]); g.sound('whoosh'); g.say('disguise.1', { wait: false });
        await g.arc(elf, [15, 0, 36], 0.35, { height: 0.5 }); elf.show(false);
        for (let i = 0; i < 4; i++) { g.fx('dust', { pos: [15, 2.5, 35] }); g.sound(i % 2 ? 'cloth' : 'bonk', { vol: 0.6 }); g.shake(0.1); await g.wait(0.35); }
        donkey.show(false); puss.show(false); shrek.wear('hazmat'); shrek.place([3, 0, 36, N]); shrek.show();
      });
      const off = attach(g, cart, shrek, 0, 0, 1.7);
      g.abilities('walk', { speed: T.cartSpeedMul, noJump: true }); shrek.idle('push'); g.cam.follow({ snap: true, dist: 5.5 });
      g.music('heist', { level: 0.5 });
      const watchers = [[-3.5, 22], [3.8, 8], [-3.5, -6], [3.8, -20], [-3.5, -32]].map(([x, z], i) => g.spawn('elf' + (i + 2), 'elf', [x, 0, z, x < 0 ? E : W], { pose: 'idle', data: { ph: i * 1.7, base: x < 0 ? E : W } }));
      coinPath(g, [[0, 0, 30], [0, 0, -38]], 14);
      const B = banter(g);
      g.hint('When a worker stares, press {act} to act natural.', 6);
      await g.minigame({ kind: 'disguise', control: 'free', buttons: ['act'], labels: { act: 'Wave' }, state: { sus: 0, peak: 0, cool: 0, n: 0 },
        update(s, dt, g, i) {
          g.goal('Wheel the cart to the Potion Room', 'vault');
          if (g.quick && s.t > 1) { shrek.place('vault'); return { won: true, score: 1 }; }
          s.cool -= dt; let seen = null;
          for (const w of watchers) {
            const d = w.distTo(shrek), cyc = (s.t + w.data.ph) % 5, watching = cyc < 2.6 && !(w.data.calm > s.t);
            w.yaw = watching ? yawTo(w.pos, shrek.pos) : w.data.base + Math.PI * 0.8; w.data.watching = watching && d < T.watchRangeM;
            if (w.data.watching) seen = w;
          }
          if (seen) { s.sus += T.suspectPerSec * harm(g) * dt * (g.auto ? 0.3 : 1); if (!s.warned) { s.warned = true; B.add('disguise.3'); } }
          else s.sus -= T.suspectCalmPerSec * dt;
          if ((i.take('act') || i.take('use')) && s.cool <= 0) {
            s.cool = T.greetCoolSec; shrek.play('wave'); g.sound('whistle', { vol: 0.4, rate: 0.9 + (s.n % 3) * 0.1 });
            if (s.n++ === 0) B.add('disguise.2');
            if (seen) { seen.data.calm = s.t + 6; seen.play('wave'); s.sus -= T.greetRelief; g.score(50); g.toast('Nothing to see here', 1.2); }
          }
          s.sus = clamp(s.sus); s.peak = Math.max(s.peak, s.sus); g.meter('Suspicion', s.sus, { color: s.sus > 0.6 ? '#e0503a' : '#e0b040' });
          if (s.sus >= 1) { if (g.difficulty === 0) s.sus = 0.5; else g.fail('The workers saw through that tiny uniform. Wave when they stare.'); }
          if (g.near('vault', 3)) return { won: true, score: clamp(1.3 - s.peak) };
        },
        bot(s, i, g) { const t = (s.bt ||= { t: 0 }); t.t = s.t; g.botWalk('vault', t); i.down.sprint = false; if (s.sus > 0.15 || (s.t > 2 && !s.n)) i.tap('act'); },
        draw(c, w, h, s, g) { for (const a of watchers) if (a.data.watching) { const q = U.project(g, up(a.pos, 1.7), w, h); if (q[2] > 0) { U.disc(c, q[0], q[1], 15, '#ffb030'); c.fillStyle = '#301800'; c.fillRect(q[0] - 2.5, q[1] - 9, 5, 11); c.fillRect(q[0] - 2.5, q[1] + 5, 5, 5); } } },
        end() { g.goal(''); g.meter(null); } });
      off(); await B.flush(3); shrek.idle('idle');
      g.sound('door_open'); g.prop('vault_door').to({ state: 1 }, 0.6); cheer(g, 150); await g.fadeOut(0.6);
    } },

    { id: 'plan', title: 'The Potion Room', film: [2646, 2702], stage: 'pot-vault', async run(g) {
      const { cart } = vaultSet(g);
      const shrek = g.hero('shrek:hazmat', 'shrek', { control: 'none' });
      const donkey = g.spawn('donkey', cart.at(0, 0.4, 0.2), { visible: false }), puss = g.spawn('puss', cart.at(0, 0.4, -0.4), { visible: false });
      g.music('heist', { level: 0.3 }); g.prop('door').set({ state: 0.3 });
      await g.cinema(async () => {
        cam(g, { pos: [2.2, 1.8, 2.6], look: [-1.6, 0.8, 0.8], fov: 48 });
        cart.to({ state: 1 }, 0.3); g.sound('wood_break', { vol: 0.4 });
        donkey.show(); puss.show(); await g.all(g.arc(donkey, [-1.6, 0, 1.4], 0.5, { height: 0.8 }), g.arc(puss, [-1.2, 0, -0.8], 0.6, { height: 1.2 }));
        face(donkey, puss);
        await g.talk(['plan.1', 'plan.2'], { shots: ['close', 'close'] });
        shrek.wear('ogre'); g.sound('cloth');
        donkey.place(g.mark('donkey')); puss.place(g.mark('puss'));
        cam(g, { pos: [0, 1.2, 4.2], look: [0, 2, -3], fov: 55, to: { pos: [0, 1.0, 3.5], look: [0, 12, -4] }, dur: 4 });
        g.music('wonder', { level: 0.5 }); await g.say('plan.3'); await g.wait(0.8);
        await g.talk(L('plan', 4, 7), { shots: ['close', 'medium', 'two', 'low'] });
      });
      take(g, puss, { kit: 'walk', cam: { dist: 3 } }); g.banner('Play as Puss in Boots', '', 2);
      donkey.walk('lookout'); const B = banter(g); B.add('plan.8');
      coinRing(g, [0, 0, -1], 2.5, 8);
      const off = extras(g, [[[4.3, 0, -1.5], 'Sniff a low shelf', g => note(g, 'Bottom shelf', '"Liquid Catnip — Extra Strength." Best left for another day.', 3.5), 'Willpower of a saint']]);
      await g.use('foot', 'Start climbing', { text: 'Go to the foot of the shelves', r: 1.5 });
      off(); await B.flush(3);
    } },

    { id: 'climb', title: 'Cat Burglar', film: [2702, 2740], stage: 'pot-vault', async run(g) {
      vaultSet(g);
      const shrek = npc(g, 'shrek', [0.5, 0, -1.5, N]), donkey = npc(g, 'donkey', 'lookout');
      const puss = g.hero('puss', 'foot', { control: 'none', mode: 'fixed' });
      g.music('heist', { level: 0.6 });
      const st = { u: 0, row: 0 };
      shelfCoins(g, st, [[1, -1], [2, -2.5], [4, 0.5], [4, 2], [6, 2.5], [7, 1], [8, -1.5], [9, -4], [10, 0], [11, 0.5], [12, 1]]);
      JARS.forEach(([r, u], i) => prop(g, 'jar' + i, 'potion', [...shelfAt(u, rowY(r), CLIMB_R + 0.3), 0], { size: [0.3, 0.45, 0.3], data: { color: '#ff4020', glow: 1.5, wobble: 1 }, scale: 1.3 }));
      const stops = [
        { u: STOPS[0][1], row: STOPS[0][0], color: '#c080ff', label: 'Instant Baldness', say: ['climb.2', 'climb.3'] },
        { u: STOPS[1][1], row: STOPS[1][0], color: '#80e040', label: 'Extra Warts', say: ['climb.4', 'climb.5', 'climb.6'] },
        { u: STOPS[2][1], row: STOPS[2][0], color: '#ffa040', label: 'Less Lumpy', say: ['climb.7'] },
      ];
      stops.forEach((t, i) => { t.p = prop(g, 'stop' + i, 'potion', [...shelfAt(t.u, rowY(t.row), CLIMB_R + 0.45), 0], { size: [0.25, 0.4, 0.25], data: { color: t.color, glow: 1.6 }, scale: 1.4 }); });
      const B = banter(g); B.add('climb.1');
      await hop(g, puss, shelfAt(0, rowY(0)), { stay: true, dur: 0.6 });
      g.hint('Avoid the wobbling red jars.', 4);
      for (const t of stops) {
        await climb(g, puss, st, t, { color: t.color, text: 'Climb to the glowing bottle. {move} to climb, {jump} to leap' });
        label(g, t.label, { 'Instant Baldness': 'Results in seconds. Not reversible.', 'Extra Warts': 'Now with 20% more warts.', 'Less Lumpy': 'Some lumps may remain.' }[t.label]);
        B.add(t.say); await g.wait(g.quick ? 0.1 : 1.6); g.overlay(null);
      }
      const near = { u: PRIZE.u - 0.9, row: PRIZE.row };
      await climb(g, puss, st, near, { color: '#60b0ff', text: 'Something blue glows near the top...' });
      await B.flush(6); g.pickups = [];
      await g.cinema(async () => {
        const P = prizeAt(); puss.turn(P, true);
        cam(g, { pos: shelfAt(PRIZE.u + 0.9, P[1] + 0.5, CLIMB_R - 1.3), look: mix(P, puss.chest, 0.4), fov: 40, dur: 4, to: { pos: shelfAt(PRIZE.u + 0.6, P[1] + 0.45, CLIMB_R - 1.0) } });
        g.sound('shimmer'); await g.say('climb.8');
        cam(g, { pos: shelfAt(PRIZE.u, P[1] + 1, CLIMB_R - 0.8), look: shrek.eye, fov: 30 }); await g.say('climb.9');
        cam(g, { pos: shelfAt(PRIZE.u - 0.2, P[1] + 0.35, CLIMB_R - 0.9), look: up(P, 0.2), fov: 35 }); await g.say('climb.10');
        // The lookout.
        donkey.place([0.4, 0, 4.2, N]); g.prop('door').set({ state: 1 });
        const jer = g.spawn('jerome', [0, 0, 19, N]); jer.walk([0, 0, 11]);
        cam(g, { pos: [-0.8, 1.4, 1.5], look: [0.2, 1.2, 6], fov: 42 });
        await g.say('lookout.1');
        g.cam.frame(shrek, 'close'); await g.say('lookout.2');
        cam(g, { pos: [0, 1.5, 5], look: jer.chest, fov: 35 }); jer.play('point'); g.sound('sting_drama'); await g.say('lookout.3');
        g.cam.frame(shrek, 'low'); await g.say('lookout.4', { move: 'point' });
      });
    } },

    { id: 'glass', title: 'Handle with Care', film: [2740, 2767], stage: 'pot-vault', async run(g) {
      const { prize, pane } = vaultSet(g); const P = prizeAt();
      const shrek = npc(g, 'shrek', 'under'), donkey = g.spawn('donkey', [1.5, 0, 1, N]);
      const puss = g.hero('puss', shelfAt(PRIZE.u - 0.8, P[1]), { control: 'none', mode: 'fixed' }); puss.yaw = shelfAngle(PRIZE.u - 0.8) - 0.7;
      g.music('tension', { level: 0.8 });
      cam(g, { pos: shelfAt(PRIZE.u + 0.2, P[1] + 0.45, CLIMB_R - 1.5), look: up(P, 0.3), fov: 42 });
      await trace(g, { text: 'Cut the glass: circle with {move} or hold {act}', onCut: u => { pane.data.cut = u; g.fx('sparks', { pos: up(pane.pos, 0.4), scale: 0.3 }); if (u > 0.4 && !g.vars.hurry) { g.vars.hurry = 1; g.say('glass.1', { wait: false }); } } });
      delete g.vars.hurry;
      pane.set({ state: 1 }); g.sound('glass_clink'); g.fx('shatter', { pos: up(pane.pos, 0.4), scale: 0.3 });
      puss.idle('pull'); g.say('glass.2', { wait: false });
      cam(g, { pos: shelfAt(PRIZE.u + 1.2, P[1] + 0.7, CLIMB_R - 1.6), look: mix(P, puss.chest, 0.5), fov: 45, roll: 0.15 });
      await g.challenge('tug', { text: 'Wrench the bottle free! Mash {act}', label: 'Pull', pull: 0.15, update: v => { prize.pos = shelfAt(PRIZE.u, P[1], CLIMB_R + 0.45 - v * 0.4); prize.rot[2] = Math.sin(g.time * 30) * 0.1 * v; } });
      g.sound('cork'); puss.idle('idle');
      // It slips.
      const land = [shrek.pos[0] - 1.6, 0, shrek.pos[2] + 2.0];
      cam(g, { pos: [2.5, 1.5, 3.5], look: [land[0], 4, land[2]], fov: 55, track: prize });
      prize.to({ pos: up(land, 3) }, 1.6, 'in'); g.sound('slide_whistle'); g.slowmo(0.5);
      donkey.place([land[0] - 2, 0, land[2] + 2.5]); donkey.run(land, { speed: 5 });
      await g.wait(0.5);
      await g.timing({ action: 'act', label: 'Donkey, catch!', window: 2.4, slow: 0.3 });
      g.slowmo(1);
      await g.cinema(async () => {
        donkey.place(land); face(shrek, donkey); prize.remove(); donkey.hold('potion', 'mouth'); g.sound('glass_clink'); g.fx('sparkle', { pos: donkey.eye });
        twoShot(g, shrek, donkey); await g.say('glass.3');
        await hop(g, puss, [1.6, 0, -0.6], { move: 'flip', dur: 0.9, height: 0.5 });
        puss.turn(donkey, true); g.cam.frame(puss, 'medium', { from: donkey }); await g.say('glass.4');
      });
    } },

    { id: 'escape', title: 'Sound the Alarm', film: [2767, 2788], stage: 'pot-vault', variant: 'alarm', async run(g) {
      const shrek = g.hero('shrek', [0, 0, -2.5, S], { kit: 'run' }), donkey = g.spawn('donkey', [-1.5, 0, -3, S], { held: { mouth: 'potion' } }), puss = g.spawn('puss', [1.2, 0, -3, S]);
      const gate = g.prop('gate'); g.music('escape', { level: 1 }); g.sound('alarm'); g.flash(0.4, [1, 0.1, 0.1]);
      for (let i = 0; i < 6; i++) g.after(i * 0.25, () => { g.fx('potion_burst', { pos: shelfAt(g.rand.range(-8, 8), g.rand.range(2, 8)), color: g.rand.pick(['#40ff80', '#ff40a0', '#ffc040']) }); g.sound('glass_break', { vol: 0.4 }); });
      gate.to({ state: 0.7 }, 5, 'linear'); g.sound('gate');
      donkey.follow(shrek, { gap: 1.5 }); puss.follow(shrek, { gap: 1.2 });
      g.say('escape.1', { wait: false });
      await g.reach([0, 0, 3.6], { text: 'Get under the gate!', r: 1.8 });
      g.setControl('none');
      cam(g, { pos: [1.2, 0.6, 10], look: [0, 0.8, 6], fov: 55 });
      await g.timing({ action: 'dodge', label: 'Slide!', window: 2 });
      await g.cinema(async () => {
        shrek.place([0, 0, 4.5, S]); donkey.place([-0.8, 0, 4, S]); puss.place([0.8, 0, 4.2, S]);
        shrek.play('slide'); g.sound('roll');
        await g.all(g.arc(shrek, [0, 0, 8.5], 0.6), g.arc(donkey, [-0.8, 0, 9.5], 0.7), g.arc(puss, [0.8, 0, 7.6], 0.7));
        const hat = prop(g, 'hat', 'hat', [0.6, 0, 5.4], { size: [0.4, 0.2, 0.4] });
        shrek.place([-0.8, 0, 10.5]); cam(g, { pos: [1.4, 0.5, 9.6], look: [0.6, 0.3, 6], fov: 45 });
        await g.arc(puss, [0.7, 0, 5.9], 0.25); hat.remove(); g.sound('whoosh'); await g.arc(puss, [0.8, 0, 7.8], 0.25);
        await gate.to({ state: 1 }, 0.2, 'in'); g.sound('impact_metal'); g.shake(0.5); g.fx('dust', { pos: [0, 0, 6.4] });
        await g.fadeOut(0.3);
      });
      // Out onto the factory floor.
      await g.stage('pot-factory', { variant: 'alarm' });
      const s2 = g.hero('shrek', [0, 0, -40, S], { kit: 'run', cam: { dist: 5.5 } }); const [d2, p2] = pals(g, s2, ['donkey', 'puss']);
      g.sound('alarm');
      const shooters = [[-4.5, -30], [5, -22], [-4.5, -12], [5.5, -2], [-4.5, 8], [5, 16]].map(([x, z], i) => g.spawn('elf' + (i + 3), 'elf:worker', [x, 0, z, x < 0 ? E : W], { held: { hand_r: 'crossbow' }, pose: 'crossbow_aim' }));
      const B = banter(g); B.add('escape.2', 3, 'escape.3');
      coinPath(g, [[0, 0, -36], [-1.5, 0, -20], [1.5, 0, -5], [0, 0, 10], [2, 0, 26], [14, 0, 27]], 4);
      const H = hazards(g, { gap: 0.75, r: 1.4, lives: 5, warn: 0.9, lead: 0.7,
        onWarn: h => { const sh = shooters.reduce((a, b) => (a.distTo(h.pos) < b.distTo(h.pos) ? a : b)); sh.turn(h.pos, true); sh.play('crossbow_fire'); g.sound('crossbow', { at: sh, vol: 0.5 }); h.from = sh.chest; },
        onLand: (h, hit) => { g.fx('arrow_hit', { pos: h.pos }); g.fx('potion_splash', { pos: h.pos, scale: 0.5, color: '#80ff60' }); g.sound(hit ? 'hurt' : 'arrow_hit', { pos: h.pos, vol: 0.6 }); },
        onOut: H => { if (g.difficulty === 0) H.lives = H.max; else g.fail('Pinned down by crossbow elves. Keep moving!'); } });
      await g.reach([1, 0, -8], { text: 'Run for it!', r: 4, keep: true });
      await g.reach([3, 0, 26], { text: 'Run for it!', r: 4, keep: true });
      H.stop(); g.feat(1 - (H.hits || 0) / H.max);
      await g.challenge('escape', { to: 'course', text: 'Head for the machinery!', speed: 4.2, r: 3, chasers: [{ type: 'elf', char: 'elf:worker', at: [-6, 0, 30] }, { type: 'elf', char: 'elf:worker', at: [-4, 0, 33] }, { type: 'elf', char: 'elf:worker', at: [-7, 0, 27] }], failText: 'Swarmed by elves!' });
      B.stop();
    } },

    { id: 'gears', title: 'Through the Works', film: [2788, 2804], stage: 'pot-factory', variant: 'alarm', async run(g) {
      const shrek = g.hero('shrek', 'course', { kit: 'run', cam: { dist: 5.5, pitch: -0.28 } }); const [donkey, puss] = pals(g, shrek, ['donkey', 'puss']);
      g.music('escape', { level: 1 });
      // Steam jets across the belt and low beams to jump.
      const jets = [8, 0, -8].map((z, i) => ({ z, ph: i * 0.9, on: false, em: null }));
      const beams = [4, -4].map((z, i) => prop(g, 'beam' + i, 'beam', [16, BELT_Y, z], { size: [4, 0.7, 0.5], solid: true }));
      jets.forEach((j, i) => prop(g, 'vent' + i, 'vent', [16, BELT_Y, j.z], { size: [4, 0.05, 1.2] }));
      coinPath(g, [[16, 0.6, 22], [16, BELT_Y, 13], [16, BELT_Y, -11], [16, DECK_Y, -23]], 5);
      let lives = 4, mercy = 0, scalds = 0;
      g.hint('Time the steam jets. Jump the beams with {jump}.', 5);
      await roam(g, { kind: 'course', text: 'Race along the conveyor to the great cauldron', target: 'deck_in',
        update(s, dt, g) {
          mercy -= dt; const p = shrek.pos, onBelt = p[2] < BELT.z1 && p[2] > BELT.z0 && p[1] > BELT_Y - 0.2;
          if (onBelt && g.free) p[2] += T.beltMps * dt * 0.8;
          for (const j of jets) {
            const c = (s.t + j.ph) % T.jetPeriodSec, on = c < T.jetOnSec / ease(g) ** 0.5; j.warn = !on && c > T.jetPeriodSec - T.jetWarnSec;
            if (on !== j.on) { j.on = on; if (on) { j.em = g.emit('steam', { pos: [16, BELT_Y, j.z], size: 2.5 }); g.fx('steam_puff', { pos: [16, BELT_Y + 0.5, j.z], scale: 1.5 }); if (Math.abs(p[2] - j.z) < 14) g.sound('fire_whoosh', { pos: [16, BELT_Y, j.z], vol: 0.4 }); } else j.em?.stop(); }
            if (on && onBelt && Math.abs(p[2] - j.z) < 0.6 && mercy <= 0 && !g.auto) {
              mercy = T.mercySec; lives--; scalds++; g.sound('sizzle'); g.sound('hurt'); g.post.hurt = 0.5; g.postGoal.hurt = 0; g.shake(0.3); shrek.play('hit', { upper: true }); p[2] += 1.5;
              if (lives <= 0) { if (g.difficulty === 0) lives = 4; else g.fail('Steamed like a pudding. Wait for the jets to stop.'); }
            }
          }
          return g.near('deck_in', 2.5);
        },
        bot(s, i, g, t) {
          const p = shrek.pos; g.steerTo(clamp((16 - p[0]) * 0.5, -1, 1), -1);
          for (const b of beams) if (p[2] - b.pos[2] < 1.6 && p[2] > b.pos[2] && shrek.grounded) i.tap('jump');
          if (s.t > 25) shrek.place('deck_in');
        },
        finish() { shrek.place('deck_in'); },
        paint(c, w, h, s, g) {
          for (const j of jets) if (j.on || j.warn) U.groundRing(c, g, w, h, [16, BELT_Y, j.z], 1.6, j.on ? '#ff5a3c' : '#ffc040', j.on ? 'rgba(255,80,50,0.35)' : 'rgba(255,200,60,0.2)');
          U.pips(c, U.layout(w, h, g), lives, 4, (c, x, y, r, on) => U.heart(c, x, y, r, on ? '#ff5c6a' : 'rgba(255,255,255,0.25)'));
        } });
      jets.forEach(j => j.em?.stop()); g.feat(1 - scalds * 0.25); cheer(g, 200);
    } },

    { id: 'cauldron', title: 'Bottoms Up', film: [2804, 2825], stage: 'pot-factory', variant: 'alarm', async run(g) {
      const shrek = g.hero('shrek', 'deck_in', { kit: 'ogre', cam: { dist: 4.5, pitch: -0.45 } }); const donkey = g.spawn('donkey', [22, DECK_Y, -39, -0.8]), puss = g.spawn('puss', [21, DECK_Y, -25, -2]);
      const pot = g.prop('cauldron');
      const mob = elves(g, 40, [-4, -36, 6.5, -14], { mood: 'walk', face: E });
      g.music('fight', { level: 1 });
      await brawl(g, { text: 'Hold off the workers', kit: 'ogre', cap: 40, allies: [{ type: 'ally_puss', actor: puss }],
        waves: [{ foes: [{ type: 'elf', char: 'elf:worker', n: 3, at: [[11, DECK_Y, -26], [22, DECK_Y, -29], [21, DECK_Y, -24]] }] },
          { text: 'More of them!', foes: [{ type: 'elf', char: 'elf:worker', n: 3, at: [[10.5, DECK_Y, -27], [22, DECK_Y, -33], [22.5, DECK_Y, -24]] }, { type: 'elf_crossbow', char: 'elf:worker', at: [10, DECK_Y, -24] }] }] });
      g.abilities('walk');
      await g.use('lever', 'Heave the cauldron', { text: 'Get behind the great cauldron', r: 2.5 });
      shrek.place('lever'); shrek.idle('push'); g.setControl('none');
      cam(g, { pos: [23.5, DECK_Y + 3, -26], look: [17.5, DECK_Y + 2, -32], fov: 55 });
      await g.challenge('tug', { text: 'Tip it over! Mash {act}', label: 'Heave', pull: 0.14, update: v => { pot.state = v * 0.25; } });
      await g.cinema(async () => {
        shrek.idle('idle'); g.sound('rumble');
        cam(g, { pos: [-2, 5, -14], look: [10, 6, -30], fov: 55 });
        await pot.to({ state: 1 }, 1.2, 'in'); g.shake(0.7); g.sound('splash_big'); g.sound('crash');
        const flow = g.emit('potion_flow', { pos: [9, DECK_Y + 1, -31], size: 4, color: '#d040ff' });
        const flood = prop(g, 'flood', 'flood', [6, 0.02, -28], { size: [1, 0.1, 1], scale: 0.5 });
        g.slowmo(0.4, 0.8); flood.to({ scale: 16 }, 2.5, 'out'); mob.mood = 'panic';
        const victims = [[4, -30], [2, -26], [5, -23], [0, -31], [3, -20], [-1, -24]].map(([x, z], i) => g.spawn('v' + i, 'elf:worker', [x, 0, z, E], { pose: 'panic' }));
        cam(g, { pos: [-6, 3, -16], look: [3, 1.5, -27], fov: 50, dur: 4, to: { pos: [-7, 5, -15], look: [2, 5, -27] } });
        for (const v of victims) {
          g.fx('potion_burst', { pos: v.chest, color: '#d040ff' }); g.fx('feathers', { pos: v.chest }); g.sound('poof', { at: v, vol: 0.6 });
          const d = g.spawn('d' + v.id, 'dove', up(v.pos, 1), { mode: 'fly' }); v.remove(); d.go([v.pos[0] - 6 + g.rand() * 8, 12 + g.rand() * 5, v.pos[2] + g.rand.range(-5, 8)], { speed: 5 });
          await g.wait(0.3);
        }
        mob.on = false; g.fx('doves', { pos: [2, 3, -26], scale: 3 }); g.sound('wings'); g.sound('coo');
        await g.wait(1.5); flow.stop();
      });
      cheer(g, 300, 'A flock of former employees');
    } },

    { id: 'pulley', title: 'Grand Exit', film: [2825, 2833], stage: 'pot-factory', variant: 'alarm', async run(g) {
      g.prop('cauldron').set({ state: 1 });
      const shrek = g.hero('shrek', [13, DECK_Y, -25, W], { cam: { dist: 5 } }), donkey = g.spawn('donkey', [12, DECK_Y, -27]), puss = g.spawn('puss', [12.5, DECK_Y, -24]);
      g.music('triumph', { level: 0.9 });
      await g.use('hoist', 'Grab the pulley', { text: 'Grab the pulley line', r: 2.5 });
      const [A, Z] = LINE, yaw = yawTo(A, Z), len = flatDist(A, Z);
      const trol = prop(g, 'trolley', 'trolley', [10.5, DECK_Y + 3, -26, yaw], { size: [0.6, 1, 0.6] });
      shrek.ride(trol, [0, -2.6, 0], { pose: 'zipline' }); donkey.ride(trol, [0, -3.6, -0.9], { pose: 'hang' }); puss.ride(trol, [0.5, -1.2, 0.2], { pose: 'hang' });
      g.setControl('none'); g.sound('chain');
      g.cam.drive(c => { c.pos = offset(trol.pos, yaw, 1.2, -0.6, -6.5); c.look = offset(trol.pos, yaw, 0, -2, 6); c.fov = 60; }, { blend: 0.5 });
      await trol.to({ pos: A }, 1.4, 'inOut');
      const B = banter(g); B.add('ride.1', 1.2, 'ride.2');
      // Obstacles hang on alternating sides of the line.
      const obs = [0.2, 0.32, 0.45, 0.58, 0.7, 0.82].map((u, i) => { const side = [1, -1, 1, 1, -1, -1][i], p = offset(mix(A, Z, u), yaw, side * 1.3, -4, 0); return { u, side, p: prop(g, 'hang' + i, 'hanging', p, { size: [1.6, 4, 1.6], data: { i } }), done: false }; });
      const gems = [0.26, 0.39, 0.52, 0.64, 0.76].map((u, i) => ({ u, side: i % 2 ? 1 : -1, p: prop(g, 'gem' + i, 'gem', offset(mix(A, Z, u), yaw, (i % 2 ? 1 : -1) * 1.3, -2, 0), { size: [0.5, 0.5, 0.5] }) }));
      g.fx('doves', { pos: mix(A, Z, 0.3), scale: 3 });
      await g.minigame({ kind: 'zip', state: { text: 'Lean with {move} to swing past the hanging crates', u: 0, lean: 0, hits: 0, bars: [{ label: 'Way out', v: 0, color: '#ffd76a' }] },
        update(s, dt, g, i) {
          if (g.quick && s.t > 0.6) return { won: true, score: 1 };
          s.u += (dt * T.zipMps) / len; s.lean = damp(s.lean, i.x, 6, dt); s.bars[0].v = s.u;
          trol.pos = mix(A, Z, clamp(s.u)); trol.data.lean = s.lean;
          shrek.mount.seat = [s.lean * 1.6, -2.6 + Math.abs(s.lean) * 0.4, 0]; donkey.mount.seat = [s.lean * 1.9, -3.6, -0.9]; puss.mount.seat = [0.5 + s.lean, -1.2, 0.2];
          for (const o of obs) if (!o.done && s.u >= o.u) { o.done = true; if (s.lean * o.side > -T.zipHitLean * 0.5) { s.hits++; bonk(g, shrek, { sound: 'impact_wood', shake: 0.4 }); g.fx('splinters', { pos: shrek.chest }); o.p.to({ pos: up(o.p.pos, -8) }, 1, 'in'); } else { g.score(50); g.sound('whoosh'); } }
          for (const m of gems) if (!m.done && s.u >= m.u) { m.done = true; if (s.lean * m.side > 0.3) { m.p.remove(); g.stats.coins += 2; g.score(40); g.sound('coin'); g.fx('pickup', { pos: shrek.chest }); } }
          if (Math.floor(s.u * 5) !== s.k) { s.k = Math.floor(s.u * 5); g.fx('doves', { pos: up(mix(A, Z, Math.min(1, s.u + 0.15)), -3), scale: 2 }); }
          if (s.u >= 0.97) return { won: true, score: clamp(1 - s.hits * 0.2, 0.2, 1) };
        },
        bot(s, i) { const o = obs.find(o => !o.done), m = gems.find(m => !m.done); if (m && (!o || m.u < o.u)) i.x = m.side; else if (o) i.x = -o.side; },
        draw(c, w, h, s, g) { U.frame(c, w, h, s, g); const o = obs.find(o => !o.done); if (o && o.u - s.u < 0.12) U.arrow(c, w / 2 - o.side * w * 0.22, h * 0.5, 26, o.side > 0 ? Math.PI : 0, '#9cff60'); } });
      await B.flush(2);
      g.sound('glass_break'); g.fx('shatter', { pos: Z, scale: 2 }); g.flash(1); await g.fadeOut(0.6, [1, 1, 1]);
    } },

    { id: 'aftermath', title: 'One Potion Missing', film: [2833, 2886], stage: 'pot-factory', variant: 'wrecked', async run(g) {
      const gm = g.hero('godmother', [0, 0.6, -12, S], { mode: 'fly', pose: 'hover', held: { hand_r: 'wand' }, control: 'none', cam: { dist: 4.5 } });
      const doves = [[-2, -9], [1.5, -8.5], [0, -7.5], [2.5, -10]].map(([x, z], i) => g.spawn('dove' + i, 'dove', [x, 0, z, N]));
      g.music('scheme', { level: 0.3 }); g.banner('Meanwhile, play as the Fairy Godmother', '', 2.5);
      await g.cinema(async () => {
        cam(g, { pos: [3, 0.5, -6], look: [0, 0.3, -9], fov: 45, dur: 2, to: { pos: [2.5, 0.6, -6.5] } }); g.sound('coo'); await g.wait(1.5);
        cam(g, { pos: [1, 1.2, -6], look: gm.eye, fov: 45 }); await g.say('after.1', { move: 'point' });
        cam(g, { pos: [0.5, 0.6, -11], look: [0, 0.3, -8.5], fov: 45 }); doves.forEach(d => d.play('nod')); await g.say('after.2');
        g.cam.frame(gm, 'medium'); await g.say('after.3');
      });
      // Tidy up with magic while she fumes.
      g.setControl('free');
      const mess = [[-3, 0, -4], [3, 0, -18], [-2.5, 0, -22]].map((p, i) => prop(g, 'mess' + i, 'mess', p, { size: [1.5, 0.6, 1.5] }));
      await g.gather(Object.fromEntries(mess.map((m, i) => ['m' + i, { at: [m.pos[0], 0.6, m.pos[2]], label: 'Vanish the mess', r: 3, run: async () => { gm.turn(m.pos, true); await zap(g, gm, up(m.pos, 0.3)); g.fx('dispel', { pos: up(m.pos, 0.4) }); g.sound('poof'); m.remove(); g.score(50); } }])), { text: 'Clean up this disaster', counter: 'Messes' });
      g.setControl('none');
      const ch = g.spawn('charming', [0, 0, 6, N]);
      await g.cinema(async () => {
        gm.place([-1, 0.3, -12, S]); ch.run([1.2, 0, -10.5]);
        cam(g, { pos: [-2.5, 2.2, -15], look: [0.5, 1.5, -6], fov: 45 });
        await g.say('after.4'); await g.until(() => !ch.trip, 3); ch.place([1.2, 0, -11]); face(gm, ch);
        await g.talk(L('after', 5, 7));
        ch.hold('sword'); g.sound('sword_draw'); g.cam.frame(ch, 'full', { from: gm, angle: 0.9 });
        ch.play('flourish'); g.after(1.4, () => ch.play('lunge')); await g.say('after.8');
      }, { keepCamera: true });
      twoShot(g, gm, ch);
      await g.use(null, 'Calm your son down');
      await g.cinema(async () => {
        await zap(g, gm, ch.chest); ch.hold(null); g.fx('poof', { pos: ch.chest, scale: 0.5 }); ch.emote('sad'); ch.idle('idle_sad');
        await g.talk(['after.9'], { shots: ['two'] });
        const clerk = g.spawn('clerk', 'dove', [4, 4, -8], { mode: 'fly', held: { hand_r: 'clipboard' } });
        const board = prop(g, 'board', 'clipboard', [0.2, 0, -9.6, yawTo([0.2, 0, -9.6], gm.pos)], { size: [0.5, 1.2, 0.3] });
        gm.turn(board, true);
        await clerk.go([0.2, 1.42, -9.6], { speed: 5 }); clerk.turn(gm, true);
        cam(g, { pos: board.at(0.5, 1.5, 1.5), look: up(board.pos, 1.3), fov: 40 });
        await g.say('after.10', { actor: clerk });
        g.cam.frame(gm, 'close', { dur: 5, push: 0.25 }); await g.wait(0.8); gm.emote('sly'); g.music('scheme', { level: 0.9 }); g.sound('sting_drama');
        await g.say('after.11'); await g.wait(0.8); await g.fadeOut(0.8);
      });
    } },
  ],
});
