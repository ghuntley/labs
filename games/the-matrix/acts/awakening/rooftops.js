import lines from './lines/rooftops.js';
import { A, begin, hold, q, hero, scene, seat, stand, npc, shot, shotOn, cover, qte, cut, reveal, chatter, bark, fire, drive, follow, diff, clamp, lerp, dist2 } from './lib.js';
import { overlay, climb, holdFill, lookAround } from './play.js';
import { chase, route } from './run.js';
import { ROUTE, ESCAPE, STAIR, GROUND } from './sets/roofs.js';
import { BOOTH } from './sets/booth.js';

const OUT = { kit: 'awakened', outdoor: true, noFallKill: true, leapMode: false };
const armed = (g, id, at, i) => npc(g, id, 'cop', at, { held: { handR: 'pistol' }, seed: 70 + i });

export default {
  id: 'rooftops', lines, sets: ['hotel', 'awk-roofs', 'awk-booth', 'awk-code'], cast: ['trinity', 'brown', 'smith', 'jones', 'cop'],
  clips: ['leap', 'roll', 'vault', 'dive', 'climb'], fx: ['glass_shatter', 'land_dust'],
  beats: [
    { id: 'escape', title: 'Up the fire escape', film: [226, 242], set: 'hotel', stage: { variant: 'night' }, async run(g) {
      begin(g); g.music('chase', { level: 0.8 });
      const tr = hero(g, 'trinity', [0.3, 0, 0.5, 0], { kit: 'awakened' });
      const br = npc(g, 'brown', 'brown', 'lift', { base: 'idle_cool' });
      const C = [armed(g, 'cop1', 'agent2', 1), armed(g, 'cop2', 'agent3', 2)];
      await scene(g, async () => {
        g.sfx('elevator_ding'); br.walk('agent1', { speed: 1.4 });
        shot(g, [0.3, 1.5, 3], [0, 1.5, 12], { fov: 22, dur: 2.5, to: { fov: 18 } }); await hold(g, 1.8);
        g.cam.frame(tr, 'close', { from: br }); tr.emote('fear', 0.6); g.sfx('sting'); await hold(g, 0.8);
      }, { cam: { yaw: Math.PI } });
      tr.emote('focus'); tr.turn(Math.PI, true);
      C.forEach((c, i) => c.run([i ? 0.5 : -0.5, 0, -10], { speed: 4 })); br.run([0, 0, -9], { speed: 4.5 });
      g.after(0.6, () => g.say('escape.1', { wait: false }));
      await g.reach('window', { text: 'Run for the window', r: 1.6 });
      await g.fadeOut(q(g, 0.2));
      await g.stage('awk-roofs', { fadeIn: false }); begin(g);
      const t2 = hero(g, 'trinity', 'escape', { ...OUT, control: 'none' }); t2.mode = 'fixed';
      const sm = npc(g, 'smith', 'smith', 'alley', { mode: 'fixed' }); sm.look(t2);
      await scene(g, async () => {
        reveal(g, 0.3); t2.turn(-Math.PI / 2, true); t2.look(sm);
        shot(g, [-96.6, ESCAPE.y + 2.3, 12.6], [-103, GROUND, 13.5], { fov: 30, dur: 2.5, to: { fov: 16 } }); await hold(g, 1.8);
        g.cam.frame(t2, 'close', { angle: 0.6, noclip: true }); await g.say('alley.1');
      }, { keep: true });
      t2.look(null); t2.place([-96.45, ESCAPE.y, 12, Math.PI / 2]);
      g.cam.drive(c => { c.pos = [-99.6, t2.pos[1] + 0.6, 14.6]; c.look = [-96.4, t2.pos[1] + 1.3, 12]; c.fov = 50; c.roll = 0; });
      await climb(g, t2, [-96.45, -0.2, 12]);
      t2.anim('climb_up', { dur: 0.8 }); await g.leap(t2, [-94.8, 1, 12], 0.8, { arc: 0.6 });
    } },

    { id: 'chase', title: 'Across the rooftops', film: [242, 274], set: 'awk-roofs', async run(g) {
      begin(g); g.music('chase', { level: 0.9 });
      const tr = hero(g, 'trinity', 'start', OUT);
      const br = npc(g, 'brown', 'brown', [-95.5, 1, 12, Math.PI / 2], { visible: false, held: { handR: 'deagle' } });
      const C = [1, 2, 3].map(i => { const c = armed(g, 'cop' + i, [-95.5, 1, 12, Math.PI / 2], i); c.show(false); return c; });
      await scene(g, async () => {
        tr.run([-88, 1, 12], { direct: true });
        await shot(g, [-80, 6, 20], [-92, 2, 12], { fov: 50, dur: q(g, 2.2), to: { pos: [-78, 5, 19] }, track: tr });
        br.show(); br.place([-95.4, 1, 13, Math.PI / 2]); C[0].show(); C[0].place([-95.4, 1, 11, Math.PI / 2]);
        shot(g, [-91, 1.5, 15], [-95.5, 2.4, 12.5], { fov: 40 }); await g.say('chase.1');
      });
      tr.place([-88, 1, 12, Math.PI / 2]);
      let n = 0; g.after(6, () => bark(g, 'chase.2')); g.after(16, () => g.say('chaser.1', { wait: false }));
      g.hint('Press {jump} at a roof edge to leap the gap. Jump late for a perfect leap. {attack} fires back.', 7); tr.hold('pistol');
      const r = await chase(g, tr, { route: [...ROUTE.slice(0, 16), [4, 0, 132]], text: 'Outrun the Agent', shoot: true, fireBack: true, r: 4,
        chasers: [{ a: br }, { a: C[0], off: 1.2, lag: 3 }, { a: C[1], off: -1.2, lag: 5 }, { a: C[2], off: 0.5, lag: 8 }],
        onLeap: () => { if (n++ === 0) g.say('chase.3', { wait: false }); } });
      g.vars.perfectLeaps = r.perfect;
    } },

    { id: 'leap', title: 'The impossible leap', film: [274, 288], set: 'awk-roofs', async run(g) {
      begin(g); g.music('chase', { level: 1 });
      const tr = hero(g, 'trinity', 'r4', OUT), C = [1, 2, 3].map(i => armed(g, 'cop' + i, [2 + i * 1.5, 0, 121, 0], i));
      g.say('gap.1', { wait: false });
      await chase(g, tr, { route: [[4, 0, 122], [4, 0, 146]], text: 'Sprint for the edge', leaps: false, r: 3, onTick: s => { C.forEach((c, i) => { if (!c.goal && s.t < 0.1) c.run([2 + i * 1.5, 0, 140], { speed: 6 }); }); } });
      await qte(g, { action: 'jump', label: 'Leap the chasm', slow: 0.4 });
      tr.place([4, 0, 149.5, 0]);
      await scene(g, async () => {
        g.music('bullet_time', { level: 1 }); g.sfx('whoosh_cine'); g.slowmo(0.45, 0, { now: true });
        tr.anim('leap', { dur: 2.2, hold: true });
        const fly = g.leap(tr, [3, -3, 171], 2.2, { arc: 4.5, stay: true });
        // The rolled tracking shot: the facade slides beneath her.
        g.cam.drive(c => { c.pos = [tr.pos[0] + 4.5, tr.pos[1] + 3.2, tr.pos[2] - 1.5]; c.look = [tr.pos[0], tr.pos[1] + 0.9, tr.pos[2]]; c.fov = 55; c.roll = 1.2; c.aperture = 0.2; });
        await fly; g.slowmo(1); g.cam.roll = 0; g.music('chase', { level: 0.8 });
        shot(g, [6, -2.6, 176], [3, -2.4, 171], { fov: 45 }); g.sfx('land_hard'); g.fx('land_dust', { pos: [...tr.pos], scale: 1.5 }); g.shake(0.4);
        tr.anim('roll'); await g.leap(tr, [3, -3, 174], 0.7); tr.mode = 'ground';
        C.forEach((c, i) => c.place('cop' + (i + 1)));
        const br = npc(g, 'brown', 'brown', [4, 0, 140, 0]);
        shot(g, [8, 1.6, 153], [4, 1.4, 148], { fov: 40 });
        await br.run([4, 0, 149.6], { speed: 9, direct: true });
        br.anim('leap', { dur: 1.8, hold: true }); shot(g, [-14, 4, 159], [4, 0, 159], { fov: 60, track: br });
        await g.leap(br, [4, -3, 170.5], 1.8, { arc: 4.5 }); br.anim('roll'); g.sfx('land_hard', { pos: br.pos });
        g.cam.frame(C[1], 'medium', { angle: 0.4, noclip: true }); C.forEach(c => c.emote('surprise')); await g.say('leap.1');
      });
    } },

    { id: 'dive', title: 'Through the window', film: [288, 314], set: 'awk-roofs', async run(g) {
      const st = begin(g, { beacon: 1 }); g.music('tension', { level: 0.7 });
      const tr = hero(g, 'trinity', 'hide', { ...OUT, control: 'none' }); tr.pose('lean_wall');
      const br = npc(g, 'brown', 'brown', [4, -3, 173, 0], { base: 'search' });
      await scene(g, async () => { shotOn(g, tr, [0.5, 0, 1.2], { fov: 35 }); g.sfx('breath'); await g.say('hide.1'); }, { keep: true });
      tr.show(false);
      await lookAround(g, [1.5, -1.4, 186], 0.3, [{ at: STAIR.win, label: 'A lit window across the gap', r: 0.14 }], { label: 'Look for a way off this roof', limit: 1.3, dwell: 0.6 });
      tr.show(); stand(tr, [-2, -3, 186, 0]); g.control('walk'); follow(g, { snap: true }); g.music('chase', { level: 1 });
      br.pose(null); br.run([[-3, -3, 180], [-3, -3, 192]], { speed: 5 });
      await chase(g, tr, { route: [[-2, -3, 186], [-3, -3, 194]], text: 'Dive for the window', leaps: false, r: 2.5 });
      await qte(g, { action: 'jump', label: 'Dive', slow: 0.4 });
      await scene(g, async () => {
        g.slowmo(0.5, 0, { now: true }); g.sfx('whoosh_heavy'); tr.anim('dive', { dur: 1.1, hold: true });
        g.cam.drive(c => { c.pos = [tr.pos[0] - 4, tr.pos[1] + 1.2, tr.pos[2] - 2]; c.look = [tr.pos[0], tr.pos[1] + 1, tr.pos[2] + 1]; c.fov = 55; c.roll = -0.9; });
        await g.leap(tr, [2, -0.6, 207.6], 1.1, { arc: 1.5, stay: true });
        g.slowmo(1); g.cam.roll = 0; st.beacon = 0;
        g.prop('glass').destroy({ dir: [0, 0, 1], force: 8 }); g.sfx('glass_break'); g.sfx('wood_break'); g.shake(0.8); g.freeze(0.08);
        shot(g, [5.5, 2.5, 216.5], [2, -3, 211], { fov: 65 });
        tr.anim('roll', { dur: 1 }); await g.leap(tr, [0, -3, 212], 0.5, { arc: 0.3, stay: true }); g.sfx('body_fall');
        await g.leap(tr, [2, -6, 213.5], 0.6, { arc: 0.4, stay: true }); g.sfx('body_fall'); g.shake(0.4);
        tr.stopAnim(); tr.pose('down'); tr.yaw = Math.PI; await hold(g, 0.6);
      }, { keep: true });
    } },

    { id: 'stair', title: 'Get up', film: [314, 327], set: 'awk-roofs', stage: { ambience: 'room' }, async run(g) {
      begin(g, { inside: 1 }); g.prop('glass').show(false); g.music('none');
      const tr = seat(hero(g, 'trinity', 'stair', { kit: 'awakened', control: 'none' }), 'stair', 'down');
      tr.hold('pistol'); tr.hold('pistol', 'handL'); tr.aim = { to: STAIR.win, w: 1 }; tr.effect('blood', 0.3);
      await scene(g, async () => {
        shot(g, [2.5, -5.6, 215], STAIR.win, { fov: 50, dur: 3, to: { fov: 42 } }); g.sfx('breath'); g.emit('dust_motes', { pos: [2, -2, 210], size: [3, 4, 4] }); await hold(g, 2.6);
        shot(g, [3.6, -4.6, 211.6], [2, -5.7, 214], { fov: 45 }); await g.say('stair.1');
      }, { keep: true });
      await holdFill(g, { label: 'Hold {interact} to force yourself up', sec: 2, drain: 0.6, sfx: 'grunt', color: '#e8c9a0', onStep: v => { tr.effect('blood', 0.3); g.grade({ vignette: 0.8 - v * 0.6, desat: 0.5 * (1 - v) }); } });
      await g.say('stair.2'); g.grade({ vignette: 0, desat: 0 });
      tr.aim = null; tr.hold(null); tr.hold(null, 'handL'); stand(tr); await tr.anim('get_up');
      g.control('walk'); follow(g, { snap: true, yaw: 0 });
      await g.reach('stair_exit', { text: 'Down to the street', r: 1.2 }); await g.fadeOut(q(g, 0.3));
    } },

    { id: 'booth', title: 'Wells and Lake', film: [327, 351], set: 'awk-booth', async run(g) {
      const st = begin(g, { ring: 0 }); g.music('tension', { level: 0.8 });
      const tr = hero(g, 'trinity', 'start', OUT), truck = g.prop('truck');
      await scene(g, async () => {
        reveal(g, 0.4); tr.walk([7, 0, 2]);
        await shot(g, [4, 1.6, 6], [8, 1.4, 0], { fov: 40, dur: q(g, 1.8) });
        g.sfx('skid'); g.sfx('engine'); truck.set({ pos: [-7, 0, 70], yaw: 0 });
        shot(g, [6, 1.2, 58], [-3, 1.5, 80], { fov: 45 });
        await drive(g, truck, [[-7, 0, 76], [-4, 0, 80], [0, 0, 79], [1, 0, 74]], 9, { from: 6 });
        st.ring = 1; g.sfx('phone_ring', { pos: BOOTH });
        shot(g, [7, 1.6, 50], [5.8, 1.4, 62], { fov: 30, dur: 1.6, to: { fov: 24 } }); await hold(g, 1.4);
        g.cam.frame(tr, 'close'); await g.say('booth.1');
      });
      tr.place([7, 0, 2, 0]); g.music('chase', { level: 1 }); st.ring = 1;
      // The truck bears down from the far end of the street, so its headlights fill the view.
      let ringT = 0, left = A.truckStartM; const sp = A.truckSpeedMps * 0.62 * diff(g, 0.8, 1, 1.12);
      await chase(g, tr, { route: [[7, 0, 2], [7, 0, 61]], text: 'Beat the truck to the phone', leaps: false, r: 2.2, speed: A.raceSpeedMps, gapLabel: 'Truck distance',
        onTick: (s, dt) => {
          ringT -= dt; if (ringT <= 0) { ringT = 2.2; g.sfx('phone_ring', { pos: BOOTH }); }
          // Rubber band: the truck closes in step with the runner and only wins if the player stalls.
          const mine = clamp(1 - tr.pos[2] / 60, 0, 1), want = mine * A.truckStartM + A.truckHoldM * 0.5;
          const v = sp * clamp(1 + (left - want) / 25, 0.55, 1.6) * (g.quick ? 3 : 1);
          if (s.t > 0.8) left -= v * dt; if (g.auto) left = Math.max(left, 12);
          const u = clamp(1 - left / A.truckStartM, 0, 1);
          truck.pos = [lerp(-3, 3.6, u), 0, 66 + left]; truck.rot[1] = Math.PI - 0.07;
          s.gap = clamp(left / A.truckStartM, 0, 1); s.danger = clamp(1 - left / 25, 0, 1);
          if (left <= 0) return g.fail('The truck reached the booth first. Keep sprinting.');
        } });
      await qte(g, { action: 'interact', label: 'Answer', slow: 0.3, window: 1.8 });
      await scene(g, async () => {
        st.ring = 0; seat(tr, 'booth', 'phone_talk'); tr.hold('handset'); g.sfx('phone_pickup'); g.music('none');
        truck.set({ pos: [3.6, 0, 80], yaw: Math.PI - 0.12 }); tr.turn(-0.5, true);
        shotOn(g, tr, [0.1, 0, 0.75], { fov: 40, dur: 1.5, push: 0.2 });
        truck.to({ pos: [5.2, 0, 67] }, 1.3, t => t); g.tween(1.3, u => { st.glare = u; g.grade({ exposure: u * 1.5, whiteout: u * u * 0.8 }, true); });
        await hold(g, 1.2); g.fx('jack_out', { actor: tr, dur: 0.5 }); g.sfx('jack_out'); g.after(0.1, () => tr.show(false));
        g.grade({ exposure: 0, whiteout: 0 }, true); g.flash(1);
        shot(g, [-4, 2, 52], [6, 1.2, 62], { fov: 50 });
        g.prop('booth').destroy({ dir: [0.6, 0.2, -1], force: 14 }); g.sfx('crash'); g.sfx('glass_break'); g.sfx('wall_break'); g.shake(1);
        g.fx('debris', { pos: [6, 1, 62], scale: 3, surface: 'brick' }); g.fx('sparks', { pos: [6, 1, 62], scale: 2 }); g.fx('smoke_puff', { pos: [6, 1, 62], scale: 4 });
        await truck.to({ pos: [5.6, 0, 64.5], yaw: Math.PI - 0.4 }, 0.35); g.prop('wreck').show(); st.glare = 0.3;
        await hold(g, 1.5); await g.fadeOut(q(g, 0.5));
      }, { keep: true });
    } },

    { id: 'wreck', title: 'The next target', film: [351, 402], set: 'awk-booth', async run(g) {
      const st = begin(g, { glare: 0.4 }); g.music('dread', { level: 0.4 });
      g.prop('booth').show(false); g.prop('wreck').show(); const hs = g.prop('handset').show(); g.prop('truck').set({ pos: [3.2, 0, 66.5], yaw: Math.PI });
      g.emit('smoke', { pos: [7.5, 0.5, 64], scale: 1.5 }); g.emit('dust_motes', { pos: [4, 1.5, 60], size: [8, 3, 8] });
      const sm = hero(g, 'smith', [3.6, 0, 62, -2.4], { walkOnly: true, outdoor: true });
      await scene(g, async () => { reveal(g, 0.8); shot(g, [2.4, 0.25, 60.8], [3.6, 0.3, 62], { fov: 35 }); g.sfx('car_door'); sm.walk([3.4, 0, 60.5]); await hold(g, 1.6); });
      await g.interact('inspect', 'Inspect the wreckage', { text: 'Inspect the wreckage', r: 2 });
      await scene(g, async () => { sm.anim('look_around'); shot(g, [3.5, 1.3, 58], [6, 1.2, 61], { fov: 40 }); await hold(g, 1.8); g.toast('No body.'); }, { keep: true });
      const jo = npc(g, 'jones', 'jones', [0, 0, 52, 0]), br = npc(g, 'brown', 'brown', [4, 0, 51, 0]);
      await scene(g, async () => {
        sm.walk([3.2, 0, 59.5, Math.PI]); jo.walk([1.8, 0, 59.8, Math.PI]); br.walk([4.6, 0, 59.8, Math.PI]); await hold(g, 1.5);
        sm.place([3.2, 0, 59.5, Math.PI]); jo.place([1.8, 0, 59.8, Math.PI]); br.place([4.6, 0, 59.8, Math.PI]);
        const three = (a, o, i, d) => shot(g, [3.2, 1.3, 54.5], [3.2, 1.5, 60], { fov: 40, dur: d, to: { pos: [3.2, 1.35, 55] } });
        await cover(g, 'wreck', { '*': three, 'wreck.5': 'close', 'wreck.6': 'close', 'wreck.8': 'close', jones: [three, 'medium'] }, { look: false });
      }, { keep: true });
      await holdFill(g, { label: 'Hold {interact} to begin the search', sec: 1.2, sfx: 'modem', onStep: v => br.pose(v > 0 ? 'idle_cool' : null) });
      await scene(g, async () => {
        const p = hs.pos; await shot(g, [p[0] - 1.5, 0.6, p[2] - 2], [p[0], 0.05, p[2]], { fov: 40, dur: q(g, 2.6), to: { pos: [p[0] - 0.05, 0.16, p[2] - 0.08], fov: 30 }, ease: t => t * t });
        await g.fadeOut(0.15); await g.stage('awk-code', { fadeIn: false }); begin(g, { mode: 'tunnel' }); g.fadeIn(0.1); g.sfx('modem');
        await shot(g, [0, 4.5, 10], [0, 4.5, 100], { fov: 80, dur: q(g, 1.8), to: { pos: [0, 4.5, 120], look: [0, 4.5, 200] }, linear: true, aperture: 0 });
        overlay(g, 'term', { lines: ['searching...'], big: true, cps: 14 }); await hold(g, 1.6);
      }, { keep: true });
    } },
  ],
};
