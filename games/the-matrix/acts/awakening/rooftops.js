import lines from './lines/rooftops.js';
import { A, frame, begin, hold, q, hero, scene, seat, stand, npc, shot, cover, qte, reveal, drive, follow, diff, clamp, lerp, scrub, mood, sfx, chatter, aside, tallness, aspectOf, HOTEL_NIGHT, fitFov, roomBox, softLens } from './lib.js';
import { overlay, climb, lookAround, struggle, timing, spots } from './play.js';
import { chase } from './run.js';
import { ROUTE, ESCAPE, STAIR, GROUND } from './sets/roofs.js';
import { BOOTH } from './sets/booth.js';

const OUT = { kit: 'awakened', outdoor: true, noFallKill: true, leapMode: false };
const MOOD = { key: 0.5, rim: 1.0, color: '#c8e8e0', rimColor: '#70e0d0' };
const armed = (g, id, at, i) => npc(g, id, 'cop', at, { held: { handR: 'pistol' }, seed: 70 + i, data: { extra: 1 } });
const start = (g, o = {}) => begin(g, { mood: MOOD, ...o });
const INSIDE = { sun: { intensity: 0.15 }, ambient: { sky: '#6a7a70', ground: '#2a2420', intensity: 0.25 }, fog: { density: 0.01, color: '#101816' }, autoExposure: false, exposure: 0.8, vol: { density: 0.004, lights: 0.3, sun: 0, ambient: 0.02 } };

export default {
  id: 'rooftops', lines, sets: ['hotel', 'awk-roofs', 'awk-booth', 'awk-code'], cast: ['trinity', 'brown', 'smith', 'jones', 'cop'],
  clips: ['leap', 'roll', 'vault', 'dive', 'climb'], fx: ['glass_shatter', 'land_dust'],
  beats: [
    { id: 'escape', title: 'Up the fire escape', film: [226, 242], set: 'hotel', stage: { variant: 'night' }, async run(g) {
      const hall = start(g, { mood: { key: 0.7, rim: 1.5, color: '#d8f4f4', rimColor: '#70e8f0' }, room: roomBox(g), torches: [], aim: {}, dropped: [], bulb: 0.4, house: 0.8, hall: 0.6 });
      mood(g, HOTEL_NIGHT); g.addProp('awk303', { model: 'awk303', pos: [0, 0, 0], size: [0.1, 0.1, 0.1] }); g.music('chase', { level: 0.8 });
      const tr = hero(g, 'trinity', [0.3, 0, 0.5, 0], { kit: 'awakened' });
      const br = npc(g, 'brown', 'brown', 'lift', { base: 'idle_cool' });
      const C = [armed(g, 'cop1', 'agent2', 1), armed(g, 'cop2', 'agent3', 2)];
      await scene(g, async () => {
        g.sfx('elevator_ding'); for (const id of ['lift_l', 'lift_r']) g.props.get(id)?.to({ state: 1 }, 0.8);
        C.forEach(c => c.show(false)); br.walk('agent1', { speed: 1.4 });
        frame(g, br, 'mw', { at: [0.3, 1.5, 2.5], track: 6, h: 2.2, dur: 2.5, to: { h: 1.6 }, light: { key: 0.5, rim: 1.8 } }); await hold(g, 1.8);
        frame(g, tr, 'cu', { from: br, ang: 20, x: -0.25, dur: 1, push: 0.15 }); tr.emote('fear', 0.6); g.sfx('sting'); await hold(g, 0.8);
      }, { cam: { yaw: Math.PI } });
      tr.emote('focus'); tr.turn(Math.PI, true); C.forEach(c => c.show()); hall.lit = { who: 'trinity', h: 2.6, key: 0.6, rim: 1.6, follow: true };
      C.forEach((c, i) => c.run([i ? 0.5 : -0.5, 0, -10], { speed: 4 })); br.run([0, 0, -9], { speed: 4.5 });
      const cry = aside(g, 'escape.1');
      await g.reach('window', { text: 'Run for the window', r: 2.2 });
      await qte(g, { action: 'jump', label: 'Through the window', slow: 0.4, window: 1.6 });
      g.sfx('whoosh'); g.sfx('wood_break', { vol: 0.5 });
      await g.fadeOut(q(g, 0.2)); await cry;
      await g.stage('awk-roofs', { fadeIn: false }); const st = start(g, { escape: 1 });
      const t2 = hero(g, 'trinity', 'escape', { ...OUT, control: 'none' }); t2.mode = 'fixed';
      const sm = npc(g, 'smith', 'smith', 'alley', { mode: 'fixed' }); sm.look(t2);
      await scene(g, async () => {
        reveal(g, 0.3); t2.place([-98.1, ESCAPE.y, 12, -Math.PI / 2]); t2.look(sm);
        // Over her shoulder, straight down to the Agent in the alley.
        st.lit = { who: 'smith', h: 3, key: 1.6, rim: 2 };
        shot(g, [-99.2, ESCAPE.y + 2.4, 10.6], [-103, GROUND + 1, 13.2], { fov: 26, dur: 2.5, to: { fov: 11 }, aperture: 0.1 }); await hold(g, 1.8); st.lit = null;
        frame(g, t2, 'cu', { ang: 50, el: -15, x: -0.3, clip: false }); await g.say('alley.1');
      }, { keep: true });
      const lx = -96 - ESCAPE.out - 0.3; t2.look(null); t2.place([lx, ESCAPE.y, 12, Math.PI / 2]);
      st.lit = { who: 'trinity', h: 2, key: 0.6, rim: 2.4, ang: 70 };
      // From above and along the wall, so the stairs and the alley drop away behind her.
      const tall = tallness(aspectOf(g));
      g.cam.drive(c => {
        const u = clamp((t2.pos[1] - ESCAPE.y) / 8, 0, 1), y = t2.pos[1];
        c.pos = [lerp(-99.3, -99.8, u), y + lerp(2.3, 1.6, u), lerp(16.0, 15.6, u)];
        c.look = [lx, y + 0.9, lerp(11.3, 12, tall)]; c.fov = fitFov(54, 2.6, 5, aspectOf(g)); c.roll = 0.06; softLens(c);
      });
      // Gunfire from the window below hurries the climb.
      let ft = 1.5; const stop = g.every(dt => { ft -= dt; if (ft <= 0) { ft = 1.2 + g.rand(); const to = [-96.3, t2.pos[1] + 1 + g.rand(), 12 + (g.rand() - 0.5) * 2]; g.fx('sparks', { pos: to }); sfx(g, 'pistol', { vol: 0.5 }); sfx(g, 'ricochet', { vol: 0.5 }); } });
      await climb(g, t2, [lx, -0.2, 12]); stop();
      t2.anim('climb_up', { dur: 0.8 }); await g.leap(t2, [-94.8, 1, 12], 0.8, { arc: 0.6 });
    } },

    { id: 'chase', title: 'Across the rooftops', film: [242, 274], set: 'awk-roofs', async run(g) {
      start(g, { lit: { who: 'trinity', h: 2.4, key: 0.6, rim: 2.4, follow: true } }); g.music('chase', { level: 0.9 });
      const tr = hero(g, 'trinity', 'start', OUT);
      const br = npc(g, 'brown', 'brown', [-95.5, 1, 12, Math.PI / 2], { visible: false, held: { handR: 'deagle' } });
      const C = [1, 2, 3].map(i => { const c = armed(g, 'cop' + i, [-95.5, 1, 12, Math.PI / 2], i); c.show(false); return c; });
      await scene(g, async () => {
        tr.run([-86, 1, 12], { direct: true });
        await shot(g, [-84, 2.1, 14.6], [-92, 2, 12], { fov: 38, dur: q(g, 2), to: { pos: [-82.5, 2.4, 14.2] }, track: tr, trackUp: 1.2, aperture: 0.2 });
        br.show(); br.place([-95.4, 1, 13, Math.PI / 2]); C[0].show(); C[0].place([-95.2, 1, 11.4, Math.PI / 2]);
        frame(g, C[0], 'ms', { at: [-92.3, 1.6, 12.6], h: 1.6, x: -0.2 }); await g.say('chase.1');
      });
      tr.place([-88, 1, 12, Math.PI / 2]);
      let n = 0; const cries = chatter(g, []); g.after(6, () => cries.over && cries.push('chase.2')); g.after(16, () => cries.push('chaser.1'));
      tr.hold('pistol');
      const r = await chase(g, tr, { route: [...ROUTE.slice(0, 16), [4, 0, 132]], text: 'Outrun the Agent', hint: '{jump} at a roof edge leaps the gap. Jump late for a perfect leap. {attack} fires back, {dodge} evades.', hintSec: 7, shoot: true, fireBack: true, r: 4,
        chasers: [{ a: br }, { a: C[0], off: 1.2, lag: 3 }, { a: C[1], off: -1.2, lag: 5 }, { a: C[2], off: 0.5, lag: 8 }],
        onLeap: m => { if (n++ === 0) cries.push('chase.3'); if (m.perfect) g.slowmo(0.6, 0.25); } });
      g.vars.perfectLeaps = r.perfect; g.control('none'); await cries.cancel();
    } },

    { id: 'leap', title: 'The impossible leap', film: [274, 288], set: 'awk-roofs', async run(g) {
      const st = start(g); g.music('chase', { level: 1 });
      const tr = hero(g, 'trinity', 'r4', OUT), C = [1, 2, 3].map(i => armed(g, 'cop' + i, [2 + i * 1.5, 0, 121, 0], i));
      const boast = aside(g, 'gap.1');
      await chase(g, tr, { route: [[4, 0, 122], [4, 0, 146]], text: 'Sprint for the edge', leaps: false, r: 3, onTick: s => { C.forEach((c, i) => { if (!c.goal && s.t < 0.1) c.run([2 + i * 1.5, 0, 140], { speed: 6 }); }); } });
      await qte(g, { action: 'jump', label: 'Leap the chasm', slow: 0.4 });
      tr.place([4, 0, 149.5, 0]);
      await scene(g, async () => {
        g.music('bullet_time', { level: 1 }); g.sfx('whoosh_cine'); g.slowmo(0.45, 0, { now: true });
        tr.anim('leap', { dur: 2.2, hold: true });
        const fly = g.leap(tr, [3, -3, 171], 2.2, { arc: 4.5, stay: true });
        st.lit = { who: 'trinity', h: 2.2, key: 1.0, rim: 2.8, color: '#d8e8c8', rimColor: '#60f0d0', ang: 70, el: 10, spec: 0.8 }; st.chasm = 0.8;
        // The rolled tracking shot: looking steeply down the canyon, with a facade dropping away beneath her
        // to the traffic. Upright screens need no roll.
        const roll = lerp(1.45, 0.15, tallness(aspectOf(g)));
        g.cam.drive(c => {
          const u = clamp((tr.pos[2] - 150) / 20, 0, 1), p = tr.pos;
          c.pos = [p[0] + 2.0, p[1] + 3.6, p[2] + lerp(1.3, -1.3, u)]; c.look = [p[0], p[1] + 0.85, p[2] + 0.3]; c.fov = 50; c.roll = roll; softLens(c);
        });
        await fly; st.lit = null; st.chasm = 0; g.slowmo(1); g.cam.roll = 0; g.music('chase', { level: 0.8 });
        shot(g, [6, -2.5, 176.5], [3, -2.3, 171.5], { fov: 45, aperture: 0.1 }); g.sfx('land_hard'); g.fx('land_dust', { pos: [...tr.pos], scale: 1.5 }); g.shake(0.4);
        tr.anim('roll'); await g.leap(tr, [3, -3, 174], 0.7); tr.mode = 'ground';
        C.forEach((c, i) => c.place('cop' + (i + 1)));
        const br = npc(g, 'brown', 'brown', [4, 0, 140, 0]);
        shot(g, [8, 1.6, 153], [4, 1.4, 148], { fov: 40, aperture: 0.15 });
        await br.run([4, 0, 149.6], { speed: 9, direct: true });
        st.chasm = 0.8; st.lit = { who: 'brown', h: 2.4, key: 1.8, rim: 3.2, color: '#ffe0c0', ang: 40, el: 20 }; br.anim('leap', { dur: 1.8, hold: true });
        // Alongside and a little above, with the lit street and facades behind him.
        g.cam.drive(c => { const u = clamp((br.pos[2] - 150) / 20, 0, 1); c.pos = [br.pos[0] + 3.2, br.pos[1] + 3.6, br.pos[2] + lerp(2.5, -1, u)]; c.look = [br.pos[0], br.pos[1] + 1.1, br.pos[2]]; c.fov = 50; c.roll = 0; softLens(c); });
        await g.leap(br, [4, -3, 170.5], 1.8, { arc: 4.5 }); br.anim('roll'); g.sfx('land_hard', { pos: br.pos }); st.chasm = 0; st.lit = null;
        await boast; frame(g, C[1], 'ms', { ang: 25, el: -8, clip: false, h: 1.3 }); C.forEach(c => c.emote('surprise')); await g.say('leap.1');
      });
    } },

    { id: 'dive', title: 'Through the window', film: [288, 314], set: 'awk-roofs', async run(g) {
      const st = start(g, { beacon: 1 }); g.music('tension', { level: 0.7 });
      const tr = hero(g, 'trinity', [2.5, -3, 184.65, 0], { ...OUT, control: 'none' }); tr.mode = 'fixed'; tr.pose('lean_wall');
      const br = npc(g, 'brown', 'brown', [4, -3, 173, 0], { base: 'search', held: { handR: 'deagle' } });
      await scene(g, async () => {
        frame(g, tr, 'cu', { ang: 30, x: -0.3, dur: 3, push: 0.1 }); g.sfx('breath'); await g.say('hide.1');
      }, { keep: true });
      tr.show(false);
      await lookAround(g, [1.5, -1.4, 186], -0.5, [
        { at: STAIR.win, label: 'A lit window across the gap', r: 0.14 },
      ], { label: 'Look for a way off this roof', limit: 1.3, dwell: 0.6 });
      tr.show();
      await scene(g, async () => { br.place([-2.5, -3, 178, 0.3]); frame(g, br, 'cu', { ang: 80, x: 0.35, h: 0.45, dur: 1.5 }); g.sfx('sting'); await hold(g, 1.1); }, { keep: true });
      stand(tr, [-2, -3, 186, 0]); g.control('walk'); follow(g, { snap: true }); g.music('chase', { level: 1 });
      br.pose(null); br.run([[-3, -3, 180], [-3, -3, 192]], { speed: 5 });
      await chase(g, tr, { route: [[-2, -3, 186], [-3, -3, 194]], text: 'Dive for the window', leaps: false, r: 2.5 });
      await qte(g, { action: 'jump', label: 'Dive', slow: 0.4 });
      await scene(g, async () => {
        g.slowmo(0.5, 0, { now: true }); g.sfx('whoosh_heavy'); tr.anim('dive', { dur: 1.1, hold: true });
        st.lit = { who: 'trinity', h: 2, key: 1.1, rim: 2.4, color: '#ffd8b0', ang: 50, el: 15 };
        const roll = lerp(-0.9, -0.15, tallness(aspectOf(g)));
        g.cam.drive(c => { c.pos = [tr.pos[0] - 2.4, tr.pos[1] + 1.4, tr.pos[2] - 2.2]; c.look = [tr.pos[0], tr.pos[1] + 1, tr.pos[2] + 1.5]; c.fov = 55; c.roll = roll; softLens(c); });
        await g.leap(tr, [2, -0.6, 207.6], 1.1, { arc: 1.5, stay: true });
        g.slowmo(1); g.cam.roll = 0; st.beacon = 0; mood(g, INSIDE);
        g.prop('glass').destroy({ dir: [0, 0, 1], force: 8 }); g.sfx('glass_break'); g.sfx('wood_break'); g.shake(0.8); g.freeze(0.08);
        shot(g, [5.5, 2.5, 216.5], [2, -3, 211], { fov: 65, aperture: 'wide' });
        tr.anim('roll', { dur: 1.15 }); await g.leap(tr, [2, -3, 211], 0.5, { arc: 0.3, stay: true }); g.sfx('body_fall');
        await g.leap(tr, [2, -6, 214.5], 0.6, { arc: 0.4, stay: true }); g.sfx('body_fall'); g.shake(0.4);
        tr.stopAnim(); tr.pose('down'); tr.yaw = Math.PI; await hold(g, 0.6);
      }, { keep: true });
    } },

    { id: 'stair', title: 'Get up', film: [314, 327], set: 'awk-roofs', stage: { ambience: 'room' }, async run(g) {
      start(g, { inside: 1, mood: { key: 0.6, rim: 1.2, color: '#ffd8b0', rimColor: '#60d0d0' } }); mood(g, INSIDE);
      g.prop('glass').show(false); g.music('none');
      // On her back with her feet toward the window, both pistols trained on it.
      const at = [2.3, -6, 215, Math.PI];
      const tr = seat(hero(g, 'trinity', at, { kit: 'awakened', control: 'none' }), at, 'down');
      tr.hold('pistol'); tr.hold('pistol', 'handL'); tr.aim = { to: STAIR.win, w: 1 }; tr.effect('blood', 0.3); tr.emote('pain', 0.6);
      g.emit('dust_motes', { pos: [2, -2, 210], size: [3, 4, 4] });
      const eye = [2.1, -5.5, 215.6];
      await scene(g, async () => { tr.show(false); shot(g, eye, STAIR.win, { fov: 50, dur: 2, to: { fov: 44 }, aperture: 'wide' }); g.sfx('breath'); await hold(g, 1.2); }, { keep: true });
      // Cover the window until it is clear nobody followed.
      await lookAround(g, eye, Math.PI + 0.2, [{ at: STAIR.win, label: 'Hold your aim on the window', r: 0.2 }], { label: 'Cover the window', limit: 0.8, pitch: 0.45, dwell: 1.6, fov: 50 });
      tr.show();
      await scene(g, async () => { frame(g, tr, 'cu', { yaw: 180, ang: 25, el: 35, h: 0.6, x: 0.2, y: 0.1, dur: 3 }); await g.say('stair.1'); }, { keep: true });
      tr.aim = null; tr.hold(null); tr.hold(null, 'handL');
      frame(g, tr, 'mw', { part: 'chest', yaw: 180, ang: 60, el: 15, h: 1.9, y: 0.1, track: 3 });
      tr.pose('idle'); const up = scrub(tr, 'get_up');
      await struggle(g, { label: 'Force yourself up. Alternate left and right, or tap', need: 9, sfx: 'cloth', color: '#e8c9a0', onPush: () => g.shake(0.08),
        onStep: v => { up(v * 0.75); g.grade({ vignette: 0.8 - v * 0.6, desat: 0.5 * (1 - v) }); } });
      const up2 = aside(g, 'stair.2'); g.grade({ vignette: 0, desat: 0 }); tr.emote('focus');
      if (tr.act) tr.act.speed = 1.2; await g.wait(0.5);
      stand(tr); g.control('walk'); follow(g, { snap: true, yaw: 0 });
      await g.reach('stair_exit', { text: 'Down to the street', r: 1.2 }); await up2; await g.fadeOut(q(g, 0.3));
    } },

    { id: 'booth', title: 'Wells and Lake', film: [327, 351], set: 'awk-booth', async run(g) {
      const st = start(g, { ring: 0, beams: 0.6 }); g.music('tension', { level: 0.8 });
      const tr = hero(g, 'trinity', 'start', OUT), truck = g.prop('truck'); tr.effect('blood', 0.3);
      await scene(g, async () => {
        reveal(g, 0.4); tr.place([8.6, 0, -0.3, -0.8]); tr.walk([7.4, 0, 2.5], { direct: true });
        await shot(g, [8.6, 1.5, -3.2], [7.6, 1.4, 4], { fov: 42, dur: q(g, 1.8), aperture: 0.2 });
        g.sfx('skid'); g.sfx('engine'); truck.set({ pos: [-4, 0, 92], yaw: Math.PI }); st.beams = 0.3; st.head = 0.6;
        // Low and off to one side, so the truck swings out from under the viaduct in three-quarter view.
        shot(g, [-9.5, 0.9, 66], [-4, 2.2, 84], { fov: 42, dur: 2.2, to: { look: [0.5, 1.8, 75] }, aperture: 'wide' });
        await drive(g, truck, [[-4, 0, 84], [-2, 0, 78.5], [2, 0, 75]], 10, { from: 9 }); st.beams = 0.6; st.head = 1;
        st.ring = 1; g.sfx('phone_ring', { pos: BOOTH });
        truck.set({ pos: [-1, 0, 110], yaw: Math.PI }); shot(g, [3.2, 1.5, 57.5], [5.8, 1.4, 62], { fov: 34, dur: 1.6, to: { fov: 26 } }); await hold(g, 1.3);
        shot(g, [5.75, 1.5, 61.8], [6.15, 1.4, 62], { fov: 30, dur: 1, to: { fov: 26 } }); g.sfx('phone_ring', { pos: BOOTH }); await hold(g, 0.8);
        frame(g, tr, 'cu', { ang: -25, x: 0.3, dur: 3 }); await g.say('booth.1');
      });
      tr.place([7, 0, 2.5, 0]); g.music('chase', { level: 1 }); st.ring = 1;
      // The truck bears down from the far end of the street, so its headlights fill the view.
      let ringT = 0, left = A.truckStartM; const sp = A.truckSpeedMps * 0.62 * diff(g, 0.8, 1, 1.12);
      await chase(g, tr, { route: [[7, 0, 2], [7, 0, 61]], text: 'Beat the truck to the phone', hint: 'Run at obstacles to vault them. Each clean vault buys you time.', leaps: false, r: 2.2, speed: A.raceSpeedMps, gapLabel: 'Truck distance',
        onVault: () => { left += 3; },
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
        truck.set({ pos: [3.6, 0, 80], yaw: Math.PI - 0.12 }); tr.turn(-1.2, true);
        frame(g, tr, 'cu', { ang: 10, h: 0.42, dur: 1.5, push: 0.2, clip: false, light: { key: 1.2, color: '#e0f8ff' } });
        truck.to({ pos: [5.2, 0, 67] }, 1.3, t => t); st.head = 0.3; g.tween(1.3, u => { st.glare = u; g.grade({ exposure: u * u * 1.2, whiteout: u ** 4 * 0.8 }, true); });
        await hold(g, 1.2); g.fx('jack_out', { actor: tr, dur: 0.5 }); g.sfx('jack_out'); g.after(0.1, () => tr.show(false));
        g.grade({ exposure: 0, whiteout: 0 }, true); g.flash(1);
        shot(g, [-4, 2, 52], [6, 1.2, 62], { fov: 50, aperture: 'wide' });
        g.prop('booth').destroy({ dir: [0.6, 0.2, -1], force: 14 }); g.sfx('crash'); g.sfx('glass_break'); g.sfx('wall_break'); g.shake(1);
        g.fx('debris', { pos: [6, 1, 62], scale: 3, surface: 'brick' }); g.fx('sparks', { pos: [6, 1, 62], scale: 2 }); g.fx('smoke_puff', { pos: [6, 1, 62], scale: 2 });
        await truck.to({ pos: [5.6, 0, 64.5], yaw: Math.PI - 0.4 }, 0.35); g.prop('wreck').show(); st.glare = 0.3;
        await hold(g, 1.5); await g.fadeOut(q(g, 0.5));
      }, { keep: true });
    } },

    { id: 'wreck', title: 'The next target', film: [351, 402], set: 'awk-booth', async run(g) {
      const st = start(g, { glare: 0, head: 0.35, beams: 0.5, backlight: 1, mood: { key: 0.55, rim: 1.8, color: '#c0e0e8', rimColor: '#a0f0ff' } }); g.music('dread', { level: 0.4 });
      g.prop('booth').show(false); g.prop('wreck').show(); const hs = g.prop('handset').show(); g.prop('truck').set({ pos: [2.4, 0, 66.5], yaw: Math.PI });
      g.emit('smoke', { pos: [3.2, 1.2, 70.5], scale: 0.8, opacity: 0.3, color: [0.1, 0.1, 0.1] });
      const sm = hero(g, 'smith', [4.2, 0, 63.5, -2.6], { walkOnly: true, outdoor: true });
      await scene(g, async () => { reveal(g, 0.8); shot(g, [3.6, 0.3, 60.5], [4.4, 0.4, 63], { fov: 35 }); g.sfx('car_door'); sm.walk([4.8, 0, 61.8]); await hold(g, 1.6); });
      await g.interact('inspect', 'Inspect the wreckage', { text: 'Inspect the wreckage', r: 2 });
      g.control('none'); sm.place([5.6, 0, 60.2, 0.7]); sm.show(false);
      shot(g, [5.4, 1.75, 60.0], [7.2, 0.2, 62.2], { fov: 55, aperture: 0, tall: { pos: [5.6, 3.2, 60.2], look: [7.6, 0.1, 62.0], fov: 45 } });
      await spots(g, { label: 'Search the wreckage. Select with {interact}', need: 3, style: 'box', sfx: 'beep', spots: [
        { at: [7.7, 0.4, 63], label: 'Crushed housing', text: 'Impact at sixty kilometres an hour. Unsurvivable.' },
        { at: [6.8, 0.15, 61.7], label: 'Payphone', text: 'The line was live at the moment of impact.' },
        { at: [8.2, 0.1, 61.4], label: 'Rubble', text: 'No blood. No body. No trace of her at all.' },
      ] });
      sm.show();
      const jo = npc(g, 'jones', 'jones', [0.5, 0, 53, 0]), br = npc(g, 'brown', 'brown', [4.5, 0, 52, 0]);
      const S3 = [[3.3, 0, 59.6, Math.PI], [1.7, 0, 60.5, Math.PI - 0.15], [4.3, 0, 60.2, Math.PI + 0.15]];
      const three = (a, o, i, d) => { st.lit = { who: 'smith', h: 2.2, key: 0.35, rim: 2.4, ang: 80 }; shot(g, [3.1, 1.3, 55.2], [3.0, 1.45, 60], { fov: 30, dur: d, to: { pos: [3.08, 1.32, 55.6] }, linear: true, aperture: 0.3, span: 3.2 }); };
      const one = (ang, x) => (a, o, i, d) => frame(g, a, 'cu', { ang, x, el: -5, h: 0.48, dur: d + 1 });
      await scene(g, async () => {
        sm.walk(S3[0]); jo.walk(S3[1]); br.walk(S3[2]); three(0, 0, 0, 2); await hold(g, 1.5);
        sm.place(S3[0]); jo.place(S3[1]); br.place(S3[2]);
        await cover(g, ['wreck.1', 'wreck.2', 'wreck.3', 'wreck.4', 'wreck.5', 'wreck.6', 'wreck.7'], { '*': three, 'wreck.2': one(15, -0.2), 'wreck.5': one(-20, 0.25), 'wreck.6': one(20, -0.25) }, { look: false });
      }, { keep: true });
      // As the Agents, run the search for the next recruit.
      frame(g, br, 'mcu', { ang: -15, x: -0.35, y: 0.3 }); br.anim('earpiece', { hold: true });
      await timing(g, { label: 'Isolate his signal. Press {interact} in the window', n: 3, sfx: 'beep', onHit: i => { g.post.glitch = 0.25; g.postTarget.glitch = 0; g.toast(['Carrier found', 'Address resolved', 'Subject: Thomas Anderson'][i - 1], 1.5); } });
      await scene(g, async () => {
        br.stopAnim(); await g.say('wreck.8');
        const p = hs.pos; await shot(g, [p[0] - 1.2, 0.7, p[2] - 1.8], [p[0], 0.05, p[2]], { fov: 40, dur: q(g, 2.6), to: { pos: [p[0] - 0.05, 0.16, p[2] - 0.08], fov: 30 }, ease: t => t * t, aperture: 0.1 });
        await g.fadeOut(0.15); await g.stage('awk-code', { fadeIn: false }); begin(g, { mode: 'tunnel' }); g.fadeIn(0.1); g.sfx('modem');
        await shot(g, [0, 4.5, 10], [0, 4.5, 100], { fov: 80, dur: q(g, 1.8), to: { pos: [0, 4.5, 120], look: [0, 4.5, 200] }, linear: true, aperture: 0 });
        overlay(g, 'term', { lines: ['searching...'], big: true, cps: 14 }); await hold(g, 1.6);
      }, { keep: true });
    } },
  ],
};
