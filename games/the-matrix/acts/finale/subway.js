import lines from './lines/subway.js';
import * as S from './lib/stage.js';
import { struggle, parry } from './lib/play.js';
import { run } from './lib/chase.js';
import { show, code, ecg } from './lib/screens.js';
const { begin, hold, q, hero, npc, seat, stand, face, arm, disarm, go, shot, on, scene, talk, chatter, reply, qte, explore, impact, fire, volley, blow, hurl, jackOut, morph, duel, cut, deck, chairCam, deckShot, deckCover, sfx, clamp, lerp, damp, mix3, add, dist2, rise, follow, carry } = S;

const SET = 'fin-subway', PI = Math.PI;
const ARENA = [-4.4, -30, 3.4, 33];
const neoAt = (g, at, o = {}) => hero(g, 'neo:black', at, { kit: 'hero', glasses: false, ...o });
const smithAt = (g, at, bare = false, o = {}) => npc(g, 'smith', bare ? 'smith:noglasses' : 'smith', at, { team: 'foe', name: 'Agent Smith', glasses: !bare, ...o });
// Slumped against a heap of bags in the alcove. The view poses him and lays the blanket (view/sleeper.js).
const BED = [-6.75, 0, -13.3, 1.25];
function oldman(g) {
  const a = seat(npc(g, 'oldman', 'civilian:old', BED, { name: 'Old man', seed: 1, solid: false, data: { slump: 1, vary: false, fidget: false, glance: false } }), BED, 'sit_floor');
  a.emote('sleep'); g.fin.bed = BED; return a;
}
const wreck = (g, ...k) => { g.prop('boothglass').show(false); g.prop('handset').show(false); for (const x of k) g.fin[x] = 1; if (g.fin.kioskbroken) g.prop('kioskglass').show(false); };

// The train runs toward +Z. Returns a handle whose `v` (m/s) and `stop` (nose z) can be changed.
function train(g, z, v = 22) {
  const p = g.prop('train'); p.set({ pos: [5.75, -1.0, z], visible: true });
  const H = { p, v, stop: null, get z() { return p.pos[2]; }, set z(z) { p.pos[2] = z; } };
  H.off = g.every(dt => {
    if (H.stop !== null) { const d = H.stop - p.pos[2]; H.v = Math.max(d > 0.05 ? 1.5 : 0, Math.min(H.v, Math.sqrt(Math.max(0, 2 * (H.brake || 5) * d)))); if (d <= 0.05) { p.pos[2] = H.stop; H.v = 0; } }
    p.pos[2] += H.v * dt;
    const near = g.player ? Math.abs(g.player.pos[2] - (p.pos[2] - 30)) : 99;
    if (H.v > 8 && near < 40) g.cam.addTrauma(dt * 0.5);
    if (p.pos[2] > 210) { p.show(false); H.off(); }
  });
  return H;
}
function ring(g, on = true) {
  const F = g.fin; F.ring = on; if (!on || F.ringing) return; F.ringing = true;
  g.bg(async () => { while (F.ring && g.fin === F) { g.sfx('phone_ring', { at: 'handset' }); await g.wait(3); } F.ringing = false; });
}
// Point in the booth's frame: x across, z out through the doorway.
const booth = (x, y, z) => [-3.9 + x * Math.cos(2.2) + z * Math.sin(2.2), y, 30.5 - x * Math.sin(2.2) + z * Math.cos(2.2)];
const phoneShot = (g, d = 2) => shot(g, booth(0.12, 1.5, 0.25), booth(-0.1, 1.4, -0.35), { fov: 34, dur: d, push: 0.15, aperture: 0.8 });
const trinityAt = (g, at) => npc(g, 'trinity', 'trinity', at, { glasses: false });
// Side-on two shot across the platform, kept inside the colonnade at x = 2.4.
const across = (g, a, b, o = {}) => { const B = b.pos || b, m = mix3(a.pos, B, 0.5), d = clamp(dist2(a.pos, B) * 0.9 + 2.5, 3.5, 8); return shot(g, [clamp(m[0] + (o.side ?? 1) * d, -4.6, 1.9), m[1] + (o.up ?? 1.3), m[2] + (o.dz ?? 0)], add(m, [0, 1.1, 0]), { fov: 45, keep: [a, b], behind: a, ...o }); };

export default S.chapter({
  id: 'subway', lines, sets: [SET, 'neb-core', 'fin-city'], cast: ['neo:black', 'trinity', 'morpheus', 'smith', 'smith:noglasses', 'civilian:old', 'neo:ship', 'trinity:ship', 'morpheus:ship', 'tank'],
  clips: ['dive_shoot', 'quickdraw', 'standoff', 'choke', 'choked', 'wall_slam', 'launched', 'come_on'], fx: ['jack_out', 'agent_morph', 'glass_shatter', 'debris', 'sparks'],
  beats: [
    { id: 'arrive', title: 'The last train out', film: [6776, 6806], set: SET, async run(g) {
      begin(g); g.music('tension', { level: 0.5 });
      const neo = neoAt(g, 'start', { kit: ['vault'], speed: 1.25 }), tr = trinityAt(g, 'start2'), mo = npc(g, 'morpheus', 'morpheus', 'start3'), om = oldman(g);
      ring(g);
      await scene(g, async () => {
        shot(g, [-4.4, 1.5, 26.5], [-2.2, 1.8, 34], { fov: 40, dur: 2, push: 0.1 }); await hold(g, 1.3); phoneShot(g, 1.4); await hold(g, 1.2);
        shot(g, [-4.6, 1.05, -12.3], [-6.75, 0.35, -13.3], { fov: 42, dur: 3, push: 0.18 }); await hold(g, 2.6);
        for (const [a, x, z] of [[neo, -1.5, -36], [tr, -0.4, -37], [mo, -2.6, -37.5]]) { a.place([x, 0, z, 0]); a.run([x, 0, -5], { speed: 4, direct: true }); }
        S.lamps(g, [{ pos: [-1.5, 3.5, -39], color: '#c8e8e0', intensity: 16, range: 10 }, { pos: [-1.5, 3.2, -27], color: '#e0ece0', intensity: 10, range: 9, only: 'chars' }]);
        shot(g, [0.6, 1.5, -14], [-1.4, 1.4, -34], { fov: 22, dur: 4, to: { fov: 28 }, keep: [neo, tr, mo, [-1.5, 1.7, -20]], margin: 0.6, lift: 0 });
        await g.say('arrive.1');
      });
      neo.stop(); if (neo.pos[2] > -20) { neo.place([-1.5, 0, -22, 0]); tr.place([-0.4, 0, -23, 0]); mo.place([-2.6, 0, -23.5, 0]); }
      const e1 = S.escort(g, tr, [[-0.2, 0, 0], [-0.2, 0, 27.5]]), e2 = S.escort(g, mo, [[-2.6, 0, 0], [-1.4, 0, 26.5]], { lead: 3 });
      chatter(g, 'arrive.2');
      let open = true; g.bg(async () => { await g.until(() => neo.pos[2] > -19); if (open) chatter(g, 'look.1'); });
      await explore(g, { at: 'booth_out', text: 'Reach the ringing phone', r: 3.5 }, {
        sleeper: { at: 'alcove_out', label: 'Check on the sleeper', fn: () => { om.emote('sad', 0.5); g.tween(0.8, u => { om.data.stir = u; }); chatter(g, 'look.2', () => { om.emote('sleep'); g.tween(1.2, u => { om.data.stir = 1 - u; }); }, 'look.3'); g.vars.sleeper = 1; } },
        vend: { at: 'vend', label: 'Read the vending machine', text: 'Out of order since a year that never happened.' },
        map: { at: 'map', label: 'Study the transit map', text: 'Every line loops back on itself. Of course it does.' },
      });
      open = false; e1(); e2();
      await scene(g, async () => {
        mo.place(booth(0.5, 0, 1.3)); neo.place(booth(-0.5, 0, 2.6)); tr.place(booth(0.6, 0, 2.9)); face(neo, mo); tr.turn(mo, true);
        shot(g, booth(2.4, 1.7, 3.4), booth(-0.1, 1.4, 1.6), { fov: 48, dur: 6, push: 0.1, keep: [mo, neo, tr] }); await hold(g, 0.6);
      }, { keep: true });
      await reply(g, ['first.1', 'first.2'], { prompt: 'The line is open' });
      await scene(g, async () => {
        await talk(g, ['first.3'], { morpheus: 'close' }, { pair: [mo, neo] });
        neo.place(booth(-0.9, 0, 1.5)); tr.place(booth(-0.2, 0, 2.2)); neo.turn('booth', true); tr.turn('booth', true);
        shot(g, [-3.6, 1.0, -11.5], [-3.0, 1.4, 30], { fov: 14, dur: 4, to: { fov: 11 }, keep: false }); om.emote('surprise'); om.data.stir = 1;
        await go(g, mo, [booth(0, 0, 1.2), 'booth'], { speed: 1.8, direct: true });
        shot(g, booth(0.9, 1.6, 3.0), booth(-0.4, 1.4, 0.6), { fov: 45, keep: [mo, neo] }); ring(g, false);
        await jackOut(g, mo);
        shot(g, [-5.8, 0.9, -12.8], [-7.05, 0.62, -13.45], { fov: 36, dur: 3, push: 0.1 }); om.data.stir = 1.3; om.flinch = { dir: [-1, 0, 0], k: 0.6, seq: 1 }; await g.say('gasp.1');
      }, { keep: true });
      // Smith, somewhere above the city, receives the call
      await cut(g, 'fin-city', 'roof');
      const sm = smithAt(g, 'roof');
      await scene(g, async () => {
        shot(g, sm.at(0.55, 1.8, -1.3), sm.at(0.1, 1.95, 3), { fov: 40, dur: 3, to: { pos: sm.at(0.7, 1.8, -1.2) }, aperture: 0.3, tall: { pos: sm.at(0.4, 1.85, -1.5), look: sm.at(-0.1, 1.9, 3), to: { pos: sm.at(0.5, 1.85, -1.4) } } });
        await hold(g, 0.6); sm.anim('earpiece'); g.sfx('beep', { vol: 0.5 }); await hold(g, 0.8);
        sm.look(sm.at(3, 1.8, -0.5)); await hold(g, 1.2);
      }, { keep: true });
    } },

    { id: 'confess', title: 'Everything but this', film: [6806, 6857], set: SET, async run(g) {
      begin(g); g.music('sorrow', { level: 0.3 });
      const neo = neoAt(g, 'talk_a', { control: 'none' }), tr = trinityAt(g, 'talk_b'), om = oldman(g); face(neo, tr);
      const cov = { trinity: (a, d, i) => on(g, tr, [0.62, -0.03, 0.9], { fov: 30, dur: d, push: 0.08, look: [0, -0.08, 0.06], exact: true }), neo: (a, d) => on(g, neo, [-0.62, -0.03, 0.98], { fov: 31, dur: d, push: 0.08, look: [0, -0.04, 0.06], exact: true }) };
      const two = (d = 3) => { const m = mix3(neo.eye, tr.eye, 0.5); return shot(g, S.local(m, neo.yaw, 2.3, -0.05, 0.1), add(m, [0, -0.2, 0]), { fov: 40, dur: d, push: 0.1, keep: [neo, tr], margin: 0.2, behind: neo }); };
      const pair = { pair: [neo, tr], keepLook: true };
      await scene(g, async () => { two(3); await hold(g, 1.5); await talk(g, ['tell.1', 'tell.2'], cov, pair); }, { keep: true });
      cov.neo(neo, 4); await reply(g, ['ask.1', 'ask.2']);
      let T;
      await scene(g, async () => {
        ring(g); phoneShot(g, 1.6); await hold(g, 1.5);
        await talk(g, ['tell2.1', 'tell2.2'], cov, pair);
        T = train(g, 4, 20); g.sfx('train'); g.sfx('rumble');
        shot(g, [3.3, 1.5, 33], [5.6, 1.2, 0], { fov: 36 }); await hold(g, 1.5);
        shot(g, [0.6, 1.5, 27], [5.5, 1.4, 22], { fov: 45 }); await hold(g, 1.2);
      }, { keep: true });
      cov.neo(neo, 4);
      const c = await reply(g, ['ask.3', 'ask.4'], { key: 'promise' }); carry(g).promise = c;
      await scene(g, async () => {
        if (c === 1) await talk(g, ['tell2.3'], cov, pair); else { cov.trinity(tr, 3); tr.anim('sigh'); await hold(g, 1.6); }
        phoneShot(g, 1.5); await hold(g, 1.3);
        two(3); await talk(g, ['go.1'], {}, { pair: [neo, tr] });
        shot(g, [-3.4, 1.2, -11.8], [-6.6, 0.8, -13.2], { fov: 42, dur: 3, push: 0.15 }); g.music('dread', { level: 0.6 });
        om.data.slump = 0; om.emote('neutral'); om.pose(null); om.anim('get_up', { dur: 0.9 }); await hold(g, 0.8);
        on(g, om, [0.4, -0.1, 2.0], { fov: 40, look: [0, -0.2, 0] });
        const sm = await morph(g, om, 'smith', 'smith', { dur: 1.6 }); await hold(g, 0.5);
        tr.place('booth'); neo.place(booth(-1.3, 0, 1.6)); neo.turn(tr, true);
        shot(g, booth(1.5, 1.6, 1.2), booth(0, 1.5, 0), { fov: 38 }); tr.anim('phone_answer'); await hold(g, 0.9);
        // Smith strides out of the archway
        sm.place([-5.6, 0, -12.5, 1.2]); sm.mode = 'ground'; arm(sm, 'deagle'); sm.walk([-3.2, 0, -11.5], { speed: 2.4, direct: true });
        shot(g, [-1.0, 1.3, -9.5], [-5, 1.4, -12.8], { fov: 42 }); await hold(g, 1.1);
        sm.place([-1.2, 0, 12, 0]); sm.turn(tr, true); sm.pose('pistol_aim');
        on(g, sm, [0.5, 0, 2.6], { fov: 35 }); sm.anim('draw'); await hold(g, 0.7);
        tr.turn(2.2 + 0.5, true); tr.hold('handset'); tr.look(sm);
        shot(g, booth(0.35, 1.6, 1.5), tr.eye, { fov: 32 }); await hold(g, 0.8);
        shot(g, booth(1.6, 1.6, 2.2), booth(0, 1.4, 0), { fov: 42 });
        ring(g, false); g.slowmo(0.25, 1.2);
        fire(g, sm, g.prop('handset').pos, { w: 'deagle' });
        g.prop('handset').destroy({ dir: [-0.3, 0, 1] }); g.prop('boothglass').destroy({ dir: [-0.3, 0, 1], force: 6 }); g.sfx('glass_break');
        g.fx('jack_out', { actor: tr, dur: 0.5 }); tr.show(false); tr.remove(); g.shake(0.5);
        await g.all(g.say('go.2'), hold(g, 1.4));
      }, { keep: true });
    } },

    { id: 'standoff', title: 'He is starting to believe', film: [6857, 6892], set: 'neb-core', async run(g) {
      begin(g); g.music('tension', { level: 0.7 });
      let C = deck(g, { trinity: 'chair', morpheus: [3.4, 0, -3.6, -2.2] });
      await scene(g, async () => {
        C.trinity.emote('fear'); C.trinity.anim('gasp');
        shot(g, chairCam(g, 0.9, 1.5, 0.5, 'chair2'), C.trinity.eye, { fov: 35 }); await g.say('wake.1');
        const tk = (a, d) => deckShot.one(g, a, d);
        C.tank.pose(null); C.tank.turn(C.trinity, true); await talk(g, ['wake.2', 'wake.3', 'wake.4'], { tank: tk, trinity: (a, d) => shot(g, chairCam(g, 0.8, 1.6, 0.4, 'chair2'), a.eye, { fov: 32, dur: d }) });
      }, { keep: true });

      await cut(g, SET); wreck(g);
      let neo = neoAt(g, [-2.6, 0, 33, 0], { control: 'none' }), sm = smithAt(g, 'stand_smith'); arm(sm, 'deagle');
      await scene(g, async () => {
        shot(g, [-1.9, 1.2, 31], [-2.6, 2.2, 38], { fov: 45, keep: false });
        await go(g, neo, 'stand_neo', { run: true, direct: true });
        neo.mode = 'fixed'; neo.turn(0, true);
        on(g, sm, [0.8, -0.05, 1.7], { fov: 32, look: [0, -0.15, 0] }); await g.say('stand.1');
        neo.turn(sm); shot(g, [-2.0, 3.9, 41], add(neo.eye, [0, -0.2, 0]), { fov: 40, dur: 3, push: 0.1 }); await g.say('stand.2');
        neo.look([-2.6, 8, 50]); shot(g, [-2.2, 2.6, 36.6], [-2.4, 7.5, 50], { fov: 50, dur: 3, to: { fov: 42 }, tall: { pos: [-2.35, 2.9, 36.2], look: [-2.6, 7.0, 50] } }); await hold(g, 1.6); neo.look(null);
        on(g, neo, [0.3, 0, 1.1], { fov: 32 });
      }, { keep: true });
      const c = await reply(g, ['stand.3', 'stand.4'], { prompt: 'Agent Smith is waiting', limit: 8 });
      if (c === 1) await scene(g, async () => { on(g, sm, [0.3, 0, 1.3], { fov: 32 }); await g.say('stand.5'); on(g, neo, [0.3, 0, 1.0], { fov: 30 }); neo.emote('focus'); await g.say('stand.3'); }, { keep: true });
      else { carry(g).belief = (carry(g).belief || 0) + 1; g.score(100); }

      await cut(g, 'neb-core');
      C = deck(g, { trinity: 'watch' }); face(C.trinity, C.morpheus);
      await scene(g, async () => {
        show(g, code); g.sfx('code'); await hold(g, 1.2); g.screen(null);
        await talk(g, ['believe.1', 'believe.2'], deckCover(g), { pair: [C.trinity, C.morpheus] });
      }, { keep: true });

      await cut(g, SET); wreck(g); g.music('none');
      neo = neoAt(g, 'stairs', { control: 'none' }); sm = smithAt(g, 'stand_smith');
      await scene(g, async () => {
        g.music('duel', { level: 0.4 });
        neo.walk('duel_neo', { speed: 2.4 });
        on(g, sm, [0.1, 0, 3], { fov: 30, dur: 2, push: 0.5 }); await hold(g, 1.6);
        neo.place('duel_neo'); face(neo, sm);
        on(g, neo, [0.1, 0, 3], { fov: 30, dur: 2, push: 0.5 }); await hold(g, 1.6);
        // the western: low behind the hip
        shot(g, sm.at(0.75, 0.95, -1.6), neo.chest, { fov: 34, dur: 4, to: { pos: sm.at(0.85, 0.9, -1.3) }, tall: { pos: sm.at(0.9, 1.3, -4.5), look: sm.at(-1.5, 1.1, 13), fov: 36, to: { pos: sm.at(0.9, 1.3, -4.1) } } });
        neo.pose('idle_tense'); sm.pose('idle_cool'); g.sfx('riser'); await hold(g, 2.2);
        on(g, neo, [0.3, 0.0, 0.95], { fov: 26, look: [0, -0.03, 0], exact: true }); await hold(g, 0.8);
        on(g, sm, [-0.3, 0.0, 0.95], { fov: 26, look: [0, -0.03, 0], exact: true }); await hold(g, 0.8);
        shot(g, neo.at(-0.8, 0.95, -1.6), sm.chest, { fov: 34, tall: { pos: neo.at(-0.9, 1.3, -4.5), look: neo.at(1.5, 1.1, 13), fov: 36 } });
      }, { keep: true });
      await qte(g, { action: 'attack', label: 'Draw', slow: 0.3 });
      arm(neo, 'pistol'); arm(sm, 'deagle'); neo.pose(null); sm.pose(null); neo.anim('quickdraw'); sm.anim('quickdraw'); g.sfx('cock'); g.music('duel', { level: 1 });
      await hold(g, 0.4);
    } },

    { id: 'draw', title: 'Empty', film: [6892, 6915], set: SET, async run(g) {
      const F = begin(g); wreck(g); g.music('duel', { level: 1 });
      const neo = neoAt(g, 'duel_neo', { weapon: 'pistol', control: 'none' }), sm = arm(smithAt(g, 'stand_smith'), 'deagle');
      await scene(g, async () => {
        shot(g, [1.6, 1.0, 17], [-1.2, 1.1, 25], { fov: 50, keep: false });
        neo.pose('pistol_run'); sm.pose('pistol_run');
        neo.run([-1.0, 0, 23], { direct: true }); sm.run([-1.4, 0, 18], { direct: true });
        volley(g, sm, neo, 5, 0.16, { spread: 0.8 }); await volley(g, neo, sm, 5, 0.16, { spread: 0.8 });
        F.holes = 1; neo.pose(null); sm.pose(null);
      });
      F.holes = 1;
      g.hint('{attack} to fire, {dodge} to evade. Agents slip past bullets, so keep up the pressure.', 6);
      await duel(g, sm, { text: 'Trade fire with Agent Smith', type: 'agent', weapon: 'pistol', foeWeapon: 'deagle', sec: 14, max: 24, floor: 0.4, bounds: ARENA, meter: 'Closing in', foe: { boss: true } });
      arm(neo, 'pistol'); arm(sm, 'deagle');
      // mirrored dive
      neo.place([-1.2, 0, 20, PI]); sm.place([-1.2, 0, 10, 0]);
      await scene(g, async () => {
        shot(g, [6.5, 1.4, 15], [-1.2, 1.3, 15], { fov: 55, tall: { pos: [1.6, 2.6, 23.5], look: [-1.2, 1.0, 15], fov: 50 } });
        neo.run([-1.2, 0, 18], { direct: true, speed: 7 }); sm.run([-1.2, 0, 12], { direct: true, speed: 7 }); await hold(g, 0.35);
      }, { keep: true });
      await qte(g, { action: 'jump', label: 'Dive', slow: 0.25 });
      await scene(g, async () => {
        neo.place([-1.2, 0, 18, PI]); sm.place([-1.2, 0, 12, 0]);
        g.slowmo(0.2, 0, { now: true }); g.sfx('slow_in');
        const dv = S.alt(g, 'dive_shoot_f', 'dive_shoot'); neo.anim(dv, { dur: 1.0 }); sm.anim(dv, { dur: 1.0 });
        const a = g.leap(neo, [-1.2, 0.5, 15.5], 0.9, { arc: 0.5, stay: true }), b = g.leap(sm, [-1.2, 0.5, 14.5], 0.9, { arc: 0.5, stay: true });
        g.bg(async () => { for (let i = 0; i < 4; i++) { fire(g, neo, sm.at(0.4, 1.3, 0), { anim: false, tracer: false }); fire(g, sm, neo.at(0.4, 1.2, 0), { anim: false, tracer: false });
          for (const [x, y] of [[neo, sm], [sm, neo]]) { const from = S.muzzle(x), dir = S.norm(S.sub(y.at(g.rand.range(-0.5, 0.5), 1.3, 0), from)); F.rounds.push({ pos: from, dir, trail: 0, s: 0.05 }); }
          await g.wait(0.18); } });
        const off = g.every(dt => { for (const r of F.rounds) { r.pos = S.madd(r.pos, r.dir, 14 * dt); r.trail = Math.min(2.5, r.trail + 14 * dt); } });
        if (S.narrow(g)) g.cam.shot({ pos: [1.4, 2.4, 21.5], look: [-1.2, 1.4, 15], fov: 50, dur: 4, to: { pos: [1.9, 1.9, 18.5] } });
        else g.cam.shot({ pos: [3.0, 1.5, 17.5], look: [-1.2, 1.6, 15], fov: 48, dur: 4, to: { pos: [2.6, 1.7, 12.8] } });
        await g.all(a, b); off(); F.rounds = []; g.slowmo(1); g.sfx('slow_out');
        impact(g, [-1.2, 1.6, 15], 0.6, { sfx: 'body_fall' });
        neo.anim('grab'); sm.anim('grab');
        await g.all(g.leap(neo, [-1.0, 0, 15.4], 0.35, { face: false }), g.leap(sm, [-1.4, 0, 14.6], 0.35, { face: false }));
        neo.anim('roll'); sm.anim('roll'); g.fx('dust', { pos: [-1.2, 0, 15], scale: 1.5 }); await hold(g, 0.7);
        // guns to each other's heads
        neo.place([-1.2, 0, 15.5, PI]); sm.place([-1.2, 0, 14.5, 0]);
        for (const [x, y] of [[neo, sm], [sm, neo]]) { x.stopAnim(); x.pose('pistol_aim'); x.aim = { to: y.eye, w: 1 }; }
        shot(g, [0.9, 1.65, 15], [-1.2, 1.6, 15], { fov: 36, dur: 5, push: 0.12, keep: [neo, sm], margin: 0.2, behind: neo }); await hold(g, 0.8);
        await talk(g, ['empty.1', 'empty.2'], { smith: (x, d) => shot(g, [0.15, 1.7, 15.35], add(sm.eye, [0, -0.1, 0.12]), { fov: 30, dur: d }), neo: (x, d) => shot(g, [0.15, 1.7, 14.65], add(neo.eye, [0, -0.1, -0.12]), { fov: 30, dur: d }) });
        g.sfx('dry_fire');
        sm.aim = neo.aim = null; sm.pose(null); neo.pose(null);
        shot(g, [6.0, 1.6, 15], [-1.2, 1.5, 15], { fov: 55, tall: { pos: [1.8, 2.4, 22.5], look: [-1.2, 1.2, 14.5], fov: 50 } }); sm.anim('backflip'); g.leap(sm, [-1.2, 0, 11.5], 0.9, { arc: 0.8, face: false }); neo.anim('dodge_back'); await g.leap(neo, [-1.2, 0, 18], 0.6, { face: false });
        await hold(g, 0.4);
      }, { keep: true });
    } },

    { id: 'first', title: 'First blood', film: [6915, 6948], set: SET, async run(g) {
      const F = begin(g, { holes: 1 }); wreck(g); g.music('duel', { level: 0.6 });
      const neo = neoAt(g, [-1.2, 0, 18, PI], { control: 'none' }), sm = arm(smithAt(g, [-1.2, 0, 11.5, 0]), 'deagle');
      await scene(g, async () => {
        sm.walk([-1.2, 0, 13.5], { speed: 1.2 }); on(g, sm, [0.5, -0.1, 2.4], { fov: 38, track: sm, dur: 2 });
        await hold(g, 0.6); sm.anim('throw'); await hold(g, 0.4); sm.hold(null); g.sfx('impact_metal', { pos: sm.at(2, 0, 0) }); await hold(g, 0.6);
        sm.place([-1.2, 0, 13.5, 0]);
        sm.pose('fight_idle_agent'); on(g, sm, [0.6, -0.2, 2.6], { fov: 40 }); await g.say('duel.1');
        neo.pose('fight_idle'); on(g, neo, [-0.5, -0.15, 2.0], { fov: 40, dur: 2, push: 0.1, look: [0, -0.25, 0] }); await hold(g, 1.0);
        await neo.anim('come_on', { upper: true });
      });
      g.intensity(0.9); g.hint('{attack} strike, {heavy} heavy strike, {counter} counter, {dodge} dodge.', 6);
      await duel(g, sm, { text: 'Fight Agent Smith', sec: 24, floor: 0.3, taken: 0.7, dmg: 0.8, bounds: ARENA, kit: 'hero' });
      neo.place([-1.6, 0, 16.5, -PI / 2]); sm.place([-2.7, 0, 16.5, PI / 2]); neo.pose('fight_idle'); sm.pose('fight_idle_agent');
      shot(g, [0.5, 1.4, 20.5], [-3, 1.2, 16.5], { fov: 45, keep: [neo, sm] });
      await qte(g, { action: 'heavy', label: 'Send him flying', slow: 0.3 });
      await scene(g, async () => {
        neo.place([0.5, 0, 16.5, -PI / 2]); sm.place([-0.6, 0, 16.5, PI / 2]);
        shot(g, [1.5, 1.2, 21.5], [-2.5, 1.3, 16.5], { fov: 50, tall: { pos: [3.6, 2.5, 16.9], look: [-1.8, 0.9, 16.4], fov: 54 } });
        await blow(g, neo, sm, 'kick_side', 'hit_heavy', { k: 0.6, slow: 0.5, wait: false });
        await hurl(g, sm, 'wall_a', { wall: [1, 0, 0], dur: 0.45, arc: 0.3 }); F.crack1 = 1;
        sm.turn(PI / 2, true); sm.anim('wall_slam'); await hold(g, 0.8);
        sm.pose(null); sm.place([-4.0, 0, 16.5, PI / 2]); neo.place([-0.5, 0, 16.5, -PI / 2]);
        g.intensity(0.4); on(g, sm, [0.3, 0, 1.4], { fov: 34, dur: 6, push: 0.2 });
        await g.say('duel.2');
        sm.anim('glasses_off'); await hold(g, 0.6); sm.glasses = false; await hold(g, 0.5);
        sm.emote('rage', 0.6); await talk(g, ['threat.1', 'threat.2'], { smith: (a, d, i) => on(g, sm, [0.6 - i * 0.1, -0.08, 1.15 - i * 0.15], { fov: 31, dur: d, push: 0.08, look: [0, -0.08, 0.04], exact: true }) });
      }, { keep: true });
    } },

    { id: 'beaten', title: 'Overmatched', film: [6948, 6993], set: SET, async run(g) {
      begin(g, { holes: 1, crack1: 1 }); wreck(g); g.music('duel', { level: 1 });
      let neo = neoAt(g, [-0.5, 0, 16.5, -PI / 2], { control: 'none' }), sm = smithAt(g, [-4.0, 0, 16.5, PI / 2], true);
      await scene(g, async () => {
        neo.pose('fight_idle'); sm.pose('fight_idle_agent');
        shot(g, [1.8, 1.3, 12], [-2, 1.2, 16.5], { fov: 45, keep: [neo, [-2.2, 1.7, 16.5]], margin: 0.5 });
        await g.leap(sm, [-1.6, 0, 16.5], 0.3);
        await blow(g, sm, neo, 'combo3', 'stagger', { k: 0.5 });
      });
      g.hint('Smith is stronger now. {counter} to block and {dodge} to stay alive.', 5);
      let said = 0;
      await duel(g, sm, { text: 'Hold your ground', sec: 60, lose: 0.3, wear: 0.025, min: 14, max: 28, mercy: 999, floor: 0.2, taken: 1.5, dmg: 1.3, bounds: ARENA, meter: false,
        update: enc => { if (!said && enc.t > 8) { said = 1; chatter(g, 'beat.1'); } } });
      if (!said) chatter(g, 'beat.1');
      await scene(g, async () => {
        neo.place([0.6, 0, 9, PI]); sm.place([0.6, 0, 8, 0]); neo.pose('fight_idle'); sm.pose('fight_idle_agent'); neo.effect('blood', 0.24);
        shot(g, [-2.5, 1.5, 8.5], [0.6, 1.4, 8.5], { fov: 40, keep: [neo, sm], behind: neo });
        await blow(g, neo, sm, 'cross', 'parry_l', { sfx: 'block' });
        await blow(g, sm, neo, 'charge_punch', 'hit_heavy', { k: 0.7, wait: false, slow: 0.4 });
        shot(g, [-3, 0.5, -6], [0, 1, 6], { fov: 50, track: neo, trackUp: 0.8 });
        await hurl(g, neo, [-0.8, 0, -3], { dur: 0.8, arc: 1.0 });
        neo.stopAnim(); neo.pose('down');
        sm.walk([0, 0, 3], { speed: 1.5 }); on(g, sm, [0.4, -0.3, 3.5], { fov: 36, track: sm, trackUp: 1.5 }); await g.say('beat.2');
      }, { keep: true });
      await cut(g, 'neb-core');
      const C = deck(g, { morpheus: [4.2, 0, 4.6, -2.0] }); C.neo.effect('blood', 0.36); C.neo.emote('pain');
      await scene(g, async () => {
        deckShot.face(g, C.neo); C.neo.anim('spasm'); g.sfx('monitor_beep', { rate: 1.6 }); await hold(g, 1.0);
        C.trinity.pose('kneel'); C.trinity.look(C.neo);
        deckShot.two(g, C.neo, C.trinity, 4);
        show(g, ecg, { full: false, mode: 'beat', bpm: 168 });
        await g.say('beat.3'); g.screen(null);
        deckShot.tank(g, C.tank); await g.say('beat.4');
      }, { keep: true });
    } },

    { id: 'rise', title: 'Come on', film: [6993, 7028], set: SET, async run(g) {
      begin(g, { holes: 1, crack1: 1 }); wreck(g); g.music('resolve', { level: 0.5 });
      const neo = neoAt(g, [-0.8, 0, -3, 0], { control: 'none' }), sm = smithAt(g, [0, 0, 3, PI], true); sm.turn(neo, true);
      neo.pose('down'); neo.effect('blood', 0.3); neo.mode = 'fixed';
      await scene(g, async () => { shot(g, [-1.6, 0.5, -1.2], add(sm.eye, [0, -0.3, 0]), { fov: 36 }); await g.say('rise.1'); shot(g, [1.8, 1.9, -2.4], add(neo.pos, [0, 0.1, -0.1]), { fov: 45 }); }, { keep: true });
      await struggle(g, { text: 'Get back up', btn: 'Rise', gain: 0.09, sfx: 'breath', onTap: () => g.shake(0.05) });
      await scene(g, async () => {
        await rise(g, neo); neo.mode = 'ground'; neo.turn(sm, true);
        on(g, neo, [0.3, 0, 1.3], { fov: 34 }); neo.anim('wipe_blood'); await g.say('rise.2');
        neo.pose(S.alt(g, 'stance_wide', 'fight_idle')); on(g, neo, [-0.5, -0.2, 2.6], { fov: 40, dur: 2, push: 0.15 }); await hold(g, 0.8); neo.pose('fight_idle'); await g.say('rise.3');
      });
      g.music('action_big', { level: 1 }); g.combat.focus = 1;
      g.hint('{focus} slows time. Press the attack.', 5);
      let said = 0;
      await duel(g, sm, { text: 'Drive Smith back', sec: 24, floor: 0.3, taken: 0.6, dmg: 0.8, bounds: ARENA, update: enc => { if (!said && enc.t > 10) { said = 1; chatter(g, 'rise.4'); } } });
      if (!said) chatter(g, 'rise.4');
      neo.place([-2.6, 0, 1, -PI / 2 - 0.6]); sm.place([-1.6, 0, -1.5, -0.5]); sm.turn(neo, true);
      shot(g, [1.0, 1.6, 3.5], [-3.2, 1.4, 0], { fov: 55, tall: { pos: [-0.6, 1.9, 4.6], look: [-2.4, 1.3, -0.6], fov: 55 } });
      await qte(g, { action: 'jump', label: 'Run up the wall', slow: 0.3 });
      await scene(g, async () => {
        shot(g, [1.0, 1.4, 3.5], [-3.5, 1.8, 0], { fov: 55, tall: { pos: [0.2, 1.9, 5.2], look: [-3.0, 1.6, -0.4], fov: 58 } });
        neo.anim('wall_run_r', { dur: 0.7 }); sfx(g, 'whoosh');
        await g.leap(neo, [-4.5, 1.6, 0.2], 0.6, { arc: 0.3, stay: true });
        neo.turn(sm, true); neo.anim('flying_kick', { dur: 0.8 }); g.slowmo(0.3, 0.7);
        await g.leap(neo, sm.at(0, 0.3, 0.9), 0.45, { arc: 0.5 });
        impact(g, sm.chest, 0.7, { sfx: 'kick_heavy' });
        await hurl(g, sm, [0.5, 0, -8], { dur: 0.6 }); sm.stopAnim(); sm.pose('down');
        await hold(g, 0.5); sm.anim('kip_up'); sm.pose('fight_idle_agent'); await hold(g, 0.8);
      }, { keep: true });
    } },

    { id: 'crush', title: 'Enough', film: [7028, 7063], set: SET, async run(g) {
      const F = begin(g, { holes: 1, crack1: 1 }); wreck(g); g.music('dread', { level: 0.9 });
      const neo = neoAt(g, [-1.5, 0, 6, PI], { control: 'none' }), sm = smithAt(g, [-1.5, 0, 2, 0], true); neo.effect('blood', 0.36);
      neo.pose('fight_idle'); sm.pose('fight_idle_agent');
      await scene(g, async () => { on(g, sm, [0.2, -0.1, 1.2], { fov: 34 }); sm.emote('rage'); g.shake(0.3); await g.say('crush.1'); }, { keep: true });
      across(g, neo, [-1.5, 0, 4.9], { keep: [neo, [-1.5, 1.65, 4.9]] });
      await g.leap(sm, [-1.5, 0, 4.9], 0.25);
      // a defence that cannot hold for long
      const moves = ['cross', 'hook', 'kick_front', 'elbow', 'uppercut'];
      await parry(g, { n: 4, text: 'Weather the assault', window: 0.7, wind: i => sm.anim(i % 2 ? 'windup_heavy' : 'windup_light', { hold: true }),
        hit: i => { sm.anim(moves[i % 5]); neo.anim(i % 2 ? 'block_high' : 'block_mid'); impact(g, neo.chest, 0.2, { sfx: 'block' }); },
        miss: i => { sm.anim(moves[i % 5]); neo.anim('hit_face'); impact(g, neo.eye, 0.4); g.post.damage = 0.6; g.postTarget.damage = 0; } });
      await scene(g, async () => {
        // into the kiosk
        neo.place([-1.8, 0, 10, PI / 2]); sm.place([-0.8, 0, 10, -PI / 2]);
        shot(g, [0.5, 1.6, 14.5], [-3.5, 1.3, 10], { fov: 48, keep: [sm, [-4.4, 1.5, 10]], margin: 0.4 });
        await blow(g, sm, neo, 'kick_front', 'hit_heavy', { k: 0.6, wait: false });
        await hurl(g, neo, 'kiosk', { clip: 'hit_heavy', dur: 0.35, arc: 0.2 });
        g.prop('kioskglass').destroy({ dir: [-1, 0, 0], force: 8 }); F.kioskbroken = 1; g.sfx('glass_break'); g.fx('paper_burst', { pos: [-4.5, 1.5, 10] });
        // pounded into the wall, seen from above
        neo.stopAnim(); neo.place('wall_b'); sm.place([-3.6, 0, -4.8, -PI / 2]); neo.pose('stunned');
        shot(g, [-3.2, 4.3, -4.2], [-4.3, 0.8, -4.8], { fov: 60 });
        for (const m of ['cross', 'hook', 'cross', 'hammer']) { await blow(g, sm, neo, m, 'wall_slam', { k: 0.45, wait: false, speed: 1.3 }); g.fx('dust', { pos: [-4.8, 1.5, -4.8], scale: 0.4 }); }
        F.crater = 1; g.fx('debris', { pos: [-4.9, 1.6, -4.8], normal: [1, 0, 0], surface: 'plaster', scale: 0.7 }); g.sfx('wall_break'); g.shake(0.7);
        neo.pose('sit_floor'); neo.mode = 'fixed'; sm.place([-3.4, 0, -3.6, -2.2]);
        shot(g, [-1.6, 1.5, -3.2], [-4.8, 1.3, -4.6], { fov: 45, dur: 4, push: 0.1, keep: [neo, sm], behind: sm });
        g.music('none'); await hold(g, 0.8); g.sfx('rumble'); g.sfx('train', { vol: 0.5 });
        sm.pose(null); sm.look([5.75, 1, -40]); await hold(g, 0.8);
        on(g, sm, [0.4, 0, 1.3], { fov: 34 }); await g.say('crush.2'); sm.look(null);
        // dragged to the edge
        stand(neo, [-3.8, 0, -3]); sm.place([-3.2, 0, -2.6, 1.2]); neo.pose('limp');
        shot(g, [1.2, 1.3, 6.5], [0, 1.2, 0], { fov: 50, track: neo, trackUp: 1.2 });
        sm.walk([2.6, 0, 3.2], { speed: 3.2, direct: true }); await go(g, neo, [2.2, 0, 2.6], { speed: 3.2, direct: true });
        g.world.enable('edge', false);
        sm.anim('throw_hip'); await hold(g, 0.4); neo.pose(null);
        shot(g, [7.5, 0.3, 9], [5, 0.5, 3], { fov: 50, keep: [sm, [5.75, 0.2, 3]], margin: 0.5, lift: 0.3 });
        await hurl(g, neo, [5.75, -1.25, 3], { clip: 'thrown', dur: 0.7, arc: 0.8 }); neo.stopAnim(); neo.pose('down'); await hold(g, 0.6);
      }, { keep: true });
    } },

    { id: 'tracks', title: 'My name is Neo', film: [7063, 7108], set: SET, async run(g) {
      begin(g, { holes: 1, crack1: 1, crater: 1, kioskbroken: 1 }); wreck(g); g.world.enable('edge', false); g.music('dread', { level: 0.7 });
      const neo = neoAt(g, [5.75, -1.25, 3, PI], { control: 'none' }), sm = smithAt(g, [3.4, 0, 3, PI / 2], true); neo.effect('blood', 0.42);
      neo.pose('down'); neo.mode = 'fixed';
      const T = train(g, -185, 0);
      const rear = !!g.env.clips?.choke_rear;
      const lock = () => { stand(neo, [5.75, -1.25, 3, PI]); stand(sm, rear ? [5.75, -1.25, 3.35, PI] : [5.75, -1.25, 2.25, 0]); neo.mode = sm.mode = 'fixed'; neo.pose(rear ? 'choked_rear' : 'choked'); sm.pose(rear ? 'choke_rear' : 'choke'); neo.emote('effort'); };
      const two = (d, s = 1) => shot(g, [5.75 + s * 1.1, 0.45, 1.6], [5.75, 0.35, 3.2], { fov: 34, roll: 0.08 * s, dur: d, push: 0.1, keep: false });
      await scene(g, async () => {
        shot(g, [6.6, -0.9, 4.5], sm.eye, { fov: 40, roll: 0.25 }); await hold(g, 1.2);
        sm.anim('jump_start'); await g.leap(sm, [5.6, -1.25, 4.2], 0.5, { arc: 0.4 }); sm.anim('land'); g.sfx('land'); await hold(g, 0.5);
        lock(); two(5); g.sfx('rumble'); await talk(g, ['tracks.1', 'tracks.2'], { '*': (a, d, i) => two(d, i ? -1 : 1) });
        T.z = -150; T.v = 3; g.sfx('train');
        shot(g, [5.4, 0.2, 0], [5.75, 0.6, -150], { fov: 12, dur: 3, to: { fov: 9 } }); await hold(g, 2.4);
      }, { keep: true });
      lock(); if (T.z < -150) T.z = -150; T.v = 0;
      // the train closes in while Neo fights the hold; it never arrives early
      const grip = (from, to, text) => struggle(g, { text, gain: 0.06, drain: 0.2, sfx: 'grunt', from: 0.2,
        step: (s, dt) => { T.z = damp(T.z, lerp(from, to, clamp(s.t / 8, 0, 1)), 2, dt); g.grade({ vignette: 0.6 - s.v * 0.4, damage: (1 - s.v) * 0.5 }); g.cam.addTrauma(dt * 0.3); },
        onTap: () => { neo.flinch = { dir: [g.rand.range(-1, 1), 0, 0.5], k: 0.5, seq: (neo.flinch?.seq || 0) + 1 }; } });
      two(8); await grip(-150, -110, 'Fight the chokehold');
      await scene(g, async () => { two(4, -1); await g.say('tracks.3'); shot(g, [7.1, 0.6, 2.1], add(sm.eye, [0, -0.05, 0]), { fov: 32, dur: 3, push: 0.1, roll: -0.08 }); await g.say('tracks.4'); }, { keep: true });
      g.music('resolve', { level: 0.8 }); shot(g, [4.7, 0.4, 1.5], [5.75, 0.3, 3.1], { fov: 36, roll: 0.08 });
      await grip(-110, -70, 'Refuse to die');
      g.grade({ vignette: 0, damage: 0 });
      await scene(g, async () => { shot(g, [6.75, 0.4, 1.85], add(neo.eye, [0, -0.2, 0]), { fov: 32, dur: 4, push: 0.12 }); neo.emote('rage'); await g.say('name.1'); }, { keep: true });
      await qte(g, { action: 'jump', label: 'Break free', window: 2.2 });
      await scene(g, async () => {
        chatter(g, 'name.2'); g.music('action_big', { level: 1 }); await hold(g, 0.9);
        T.z = -60; T.v = 30; g.sfx('train');
        shot(g, [0.2, 1.2, 3.4], [5.75, 1.8, 3.2], { fov: 65 });
        g.sfx('whoosh_heavy');
        await g.all(g.leap(neo, [5.75, 2.6, 3], 0.45, { stay: true, face: false }), g.leap(sm, [5.75, 2.6, 3.45], 0.45, { stay: true, face: false }));
        impact(g, [5.75, 4.6, 3.2], 0.8, { sfx: 'wall_break' }); g.fx('debris', { pos: [5.75, 4.7, 3.2], surface: 'concrete', scale: 2 }); g.fx('dust', { pos: [5.75, 4.5, 3.2], scale: 2 });
        await g.all(g.leap(neo, [5.75, -1.25, 3], 0.4, { stay: true, face: false }), g.leap(sm, [5.75, -1.25, 3.45], 0.4, { stay: true, face: false }));
        T.z = Math.max(T.z, -22); T.v = 26;
        sm.pose('down'); neo.pose(null); neo.anim('backflip', { dur: 0.8 }); g.slowmo(0.4, 0.8);
        shot(g, [0.0, 1.3, -2.5], [4.5, 0.8, 3], { fov: 60, tall: { pos: [0.0, 2.7, 3.4], look: [4.6, 0.2, 3.2], fov: 48 } });
        await g.leap(neo, [2.9, 0, 3.5], 0.75, { arc: 1.4 }); neo.mode = 'ground'; neo.anim('land_hard');
        await g.until(() => T.z > 3, 3); sm.remove(); g.fx('sparks', { pos: [5.75, 0, 3], count: 40 }); g.sfx('crash'); g.shake(0.8); g.flash(0.3);
        await hold(g, 1.0);
      }, { keep: true });
    } },

    { id: 'escape', title: 'He is back', film: [7108, 7128], set: SET, async run(g) {
      begin(g, { holes: 1, crack1: 1, crater: 1, kioskbroken: 1 }); wreck(g); g.music('tension', { level: 0.5 });
      const neo = neoAt(g, [1.2, 0, 4, 0], { kit: [], walkOnly: true, speed: 0.8 }); neo.effect('blood', 0.42); neo.pose('limp');
      const T = train(g, 20, 18);
      await scene(g, async () => { shot(g, [-1.5, 1.3, 9], [2, 1.3, 4], { fov: 45, dur: 3, keep: [neo], lift: 0 }); neo.anim('stumble'); await hold(g, 1.8); });
      let braking = true;
      g.bg(async () => { await hold(g, 1); T.z = -20; T.stop = 30; T.brake = 3.5; g.sfx('train_brake'); while (braking && T.v > 0.5) { g.fx('sparks', { pos: [5, -0.9, T.z - 3], dir: [0, 0.3, 1], count: 12 }); await g.wait(0.15); } });
      await S.reach(g, [-1.5, 0, 16], 'Limp toward the stairs', { r: 3, max: 14 });
      g.control('none');
      let sm;
      await scene(g, async () => {
        braking = false; T.z = 9; T.v = 6; T.stop = 14; T.brake = 4; neo.place([-1.0, 0, 16, 0]);
        shot(g, [3.5, 0.3, 16.5], [5, -0.5, 10], { fov: 40 }); g.sfx('train_brake');
        for (let i = 0; i < 6; i++) { g.fx('sparks', { pos: [4.9, -0.9, T.z - 2.5], dir: [0, 0.4, 1], count: 20 }); await hold(g, 0.2); }
        T.stop = null; T.v = 0; T.z = 14; T.p.sync();
        on(g, neo, [0.4, 0, 1.3], { fov: 34 }); neo.look([4, 1.6, 9.7]); await hold(g, 0.8);
        g.sfx('door_open'); g.fx('steam_puff', { pos: [4.3, 0.5, 9.7] });
        sm = smithAt(g, [4.6, 0, 9.7, -PI / 2]); sm.mode = 'fixed';
        shot(g, [0.3, 1.5, 9.2], [4.2, 1.4, 9.7], { fov: 40, dur: 3, push: 0.15 }); g.sfx('sting');
        await go(g, sm, [3.2, 0, 9.7], { direct: true, speed: 1.3 }); sm.mode = 'ground'; sm.turn(neo);
        await hold(g, 0.8);
        neo.look(null); neo.turn(sm, true); on(g, neo, [0.3, 0, 1.2], { fov: 32 }); await g.say('flee.1');
      });
      g.abilities(['vault'], { speed: 1.8, walkOnly: false }); neo.pose(null); neo.turn(0, true); follow(g, { yaw: 0, blend: 0.3 });
      g.music('chase', { level: 1 }); chatter(g, 'flee.2');
      sm.run([[0, 0, 16], [-2.6, 0, 35], [-2.6, 6, 47]], { speed: 5.5, direct: false });
      await run(g, [[-1, 0, 16], [-2.6, 0, 35], [-2.6, 6, 47.5]], { text: 'Escape up the stairs!' });
      await S.heard(g); await g.fadeOut(q(g, 0.5), [1, 1, 1]);
    } },
  ],
});
