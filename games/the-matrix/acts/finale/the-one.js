import lines from './lines/the-one.js';
import * as S from './lib/stage.js';
import { struggle, holdOn, parry, seek, heartbeat } from './lib/play.js';
import { show, ecg } from './lib/screens.js';
import { squid, flock, swarm, kill } from './lib/swarm.js';
const { begin, hold, q, hero, npc, seat, stand, face, arm, go, shot, on, scene, talk, reply, qte, impact, fire, blow, hurl, jackOut, duel, cut, deck, deckShot, deckCover, chairCam, shipSet, sparks, zap, add, sub, mix3, norm, madd, dist, anc, use, rise, carry, muzzle, reveal, kissOver, evAt } = S;

const PI = Math.PI, DAY = { variant: 'day' };
// The wrecked deck without the red alarm wash, for the quiet scenes.
const HUSH = { variant: 'wrecked', look: 'real-world' };
const BODY = [-0.6, 0, 0.9, 0];          // lying along the wall, head toward -Z
const ONE = ['melee', 'block', 'dodge', 'counter', 'stopbullets', 'onehand'];
const neoAt = (g, at, o = {}) => { const a = hero(g, 'neo:black', at, { kit: [], glasses: false, control: 'none', cam: { dist: 2.6 }, ...o }); a.effect('blood', 0.35); return a; };
const agent = (g, id, at, gun = true) => { const a = npc(g, id, id, at, { team: 'foe' }); if (gun) { arm(a, 'deagle'); a.pose('pistol_aim'); } return a; };
const trio = (g, z = 9) => [agent(g, 'smith', [0, 0, z, PI]), agent(g, 'brown', [-0.8, 0, z + 1, PI]), agent(g, 'jones', [0.8, 0, z + 1.2, PI])];
const hall = (g, o = {}) => { const F = begin(g, { blood: 1, ...o }); g.prop('door303').set({ state: 1 }); return F; };
const corpse = g => { const a = neoAt(g, BODY); seat(a, BODY, 'dead_back'); a.emote('sleep'); a.solid = false; return a; };
// The dead Neo is lit low and cold from beyond his head.
const STILL = { key: 1.0, keep: 0.16, angle: 85, up: 0.3, rim: 0.8, color: '#e4ecf0', rimColor: '#a8d8d0', sat: 0.95 };
const bodyCam = (g, a, d = 3) => shot(g, add(a.eye, [0.85, 0.18, 0.42]), add(a.eye, [0, 0, 0.03]), { fov: 35, dur: d, push: 0.1, lit: { ...STILL, on: a } });

// A volley that crawls toward Neo and hangs in the air. Uses combat's stopped rounds when available.
function barrage(g, shooters, neo) {
  const F = g.fin, C = g.combat, real = !!C.stopBullets, list = [];
  const B = { list, stopped: false, real };
  B.fire = (i, n = 1) => {
    const a = shooters[i % shooters.length];
    for (let k = 0; k < n; k++) {
      const from = muzzle(a), to = neo.at(g.rand.range(-0.7, 0.7), g.rand.range(0.9, 1.9), g.rand.range(1.0, 1.9));
      const dir = norm(sub(to, from)), start = madd(from, dir, g.rand.range(0, 2.5));
      if (!k) fire(g, a, to, { tracer: false, vol: 0.7 });
      if (real) { const b = C.fireBullet(start, to, { speed: 5, harmless: true, life: 30, trail: 1, staged: true, weapon: 'deagle', scale: 1.6, src: a, team: 'foe' }); b.goal = to; list.push(b); }
      else { const b = { pos: start, dir, goal: to, trail: 0, s: 0.05 }; F.rounds.push(b); list.push(b); }
    }
  };
  B.off = g.every(dt => {
    for (const b of list) {
      if (b.held || b.fall) { if (b.fall && !real) { b.vy -= 9.8 * dt; b.pos = [b.pos[0], Math.max(0.01, b.pos[1] + b.vy * dt), b.pos[2]]; } continue; }
      const d = dist(b.pos, b.goal);
      if (real) { if (d < 0.4 || B.stopped) { b.held = true; b.frozen = true; b.dir = norm(b.vel); b.stop = { by: neo, to: b.goal, t: 0, ph: g.rand() * 6, scripted: true }; } }
      else { const st = Math.min(d, 5 * dt); b.pos = madd(b.pos, b.dir, st); b.trail = Math.min(3, b.trail + st); if (d < 0.05 || B.stopped) b.held = true; }
    }
  });
  B.stop = () => { if (real) { C.stopBullets({ actor: neo, anim: false, range: 40 }); for (const b of list) if (b.stop) { b.stop.to = b.goal; b.held = true; } } else g.sfx('freeze'); B.stopped = true; };
  B.drop = () => { if (real) C.dropBullets(); for (const b of list) { b.fall = true; b.vy = 0; b.trail = 0; } g.fx('brass_rain', { pos: neo.at(0, 1.2, 1.4), count: 20 }); g.sfx('shell'); g.after(0.5, () => g.sfx('shell', { rate: 1.2 })); };
  return B;
}
function codeVision(g, F, v, now) { F.code = v; g.grade({ code: v }, now); for (const a of g.actors.values()) if (a !== g.player) a.effect('code', v); }

export default S.chapter({
  id: 'the-one', lines, sets: ['hotel', 'neb-core', 'sewer'], cast: ['neo:black', 'smith', 'brown', 'jones', 'neo:ship', 'trinity:ship', 'morpheus:ship', 'tank'],
  clips: ['stop_bullets', 'inspect_bullet', 'guard_one', 'absorb_dive', 'burst_out', 'rise', 'kiss'], fx: ['blood', 'shatter_body', 'light_burst', 'code_burst', 'emp', 'brass_rain'],
  beats: [
    { id: 'fall', title: 'Point blank', film: [7372, 7398], set: 'hotel', stage: DAY, async run(g) {
      const F = hall(g, { blood: 0 }); g.music('death', { level: 0.6 });
      const neo = neoAt(g, [0.2, 0, 0.5, PI / 2]), sm = agent(g, 'smith', [2.6, 0, 0.6, -PI / 2]);
      await scene(g, async () => {
        on(g, neo, [0.1, 0, 0.9], { fov: 30 }); neo.emote('pain'); await hold(g, 1.0);
        on(g, sm, [0.25, -0.1, 1.1], { fov: 32 }); await g.say('ambush.1');
        shot(g, [3.6, 1.7, 1.2], neo.chest, { fov: 45, tall: { pos: [4.4, 1.9, 1.3], look: [-0.4, 1.3, 0.5] } });
        fire(g, sm, neo, { blood: true }); neo.anim('hit_shot'); g.shake(0.4); g.post.damage = 0.5; g.postTarget.damage = 0;
        await g.leap(neo, [-0.95, 0, 0.5], 0.3, { face: false }); F.blood = 1; g.fx('blood_mist', { pos: neo.chest, dir: [-1, 0, 0] }); g.sfx('body_fall');
        neo.anim('hit_gut');
      }, { keep: true });
      shot(g, [0.9, 1.5, -1.2], neo.chest, { fov: 40 });
      // a hopeless effort to stay upright
      let t = 0.8;
      await struggle(g, { text: 'Stay on your feet', btn: 'Stand', gain: 0.05, drain: 0.5, from: 0.6, to: 2, sfx: 'breath', color: '#ff5040', until: s => s.t > 3.5, step: (s, dt) => { g.grade({ desat: Math.min(0.5, 0.1 + s.t * 0.12), damage: 0.35 }); if ((t -= dt) < 0) { t = 0.9; fire(g, sm, neo, { blood: true }); neo.anim('hit_shot'); g.shake(0.3); } } });
      await scene(g, async () => {
        // seen side-on through the dark cross passage
        sm.place([1.6, 0, -5.9]); neo.place([-0.95, 0, -6.9]); face(neo, sm);
        shot(g, [5.4, 1.4, -6.6], [-0.5, 1.2, -6.5], { fov: 42, dur: 3, push: 0.1, tall: { pos: [5.4, 1.9, -5.9], look: [-0.5, 1.2, -6.8], fov: 45 } });
        for (let i = 0; i < 3; i++) { fire(g, sm, neo, { blood: true, shell: true }); neo.anim('hit_shot'); await hold(g, 0.45); }
        neo.place([-0.95, 0, 0.6, PI / 2]); shot(g, [0.8, 1.0, -0.8], [-0.9, 0.9, 0.6], { fov: 42 });
        neo.anim('death_knees', { hold: true }); g.sfx('body_fall'); await hold(g, 1.8);
        g.grade({ desat: 0.3, damage: 0 }); seat(neo, BODY, 'dead_back'); neo.stopAnim(); g.fx('blood', { pos: BODY.slice(0, 3), kind: 'pool', dur: 4 });
        shot(g, [-0.2, 2.9, 0.8], [-0.6, 0, 0.7], { fov: 50, dur: 3, to: { pos: [-0.2, 2.5, 0.8] } }); await hold(g, 1.6);
        await g.fadeOut(q(g, 0.8));
      }, { keep: true });
    } },

    { id: 'gone', title: 'Flatline', film: [7398, 7429], set: 'neb-core', stage: HUSH, async run(g) {
      begin(g); S.hush(g); g.music('sorrow', { level: 0.5 }); sparks(g, 2);
      const C = deck(g, { morpheus: [3.6, 0, 4.4, -2.2] });
      await scene(g, async () => {
        show(g, ecg, { mode: 'flat' }); g.sfx('flatline'); await hold(g, 2.4); g.screen(null);
        C.trinity.emote('grief'); await talk(g, ['flat.1'], { trinity: (a, d) => deckShot.over(g, C.neo, a, d) });
        await talk(g, ['flat.3', 'flat.2'], deckCover(g));
      }, { keep: true });
      await cut(g, 'hotel', 'day', { state: { blood: 1 } }); g.prop('door303').set({ state: 1 });
      const neo = corpse(g), sm = agent(g, 'smith', [0.7, 0, 2.4]); sm.turn(neo, true);
      const br = agent(g, 'brown', [-4.5, 0, 2.6, PI / 2], false), jo = agent(g, 'jones', [-5.5, 0, 3.1, PI / 2], false);
      await scene(g, async () => {
        shot(g, [1.0, 1.5, 3.4], [-5, 1.4, 2.8], { fov: 40 });
        br.walk([-0.3, 0, 2.0], { direct: true }); jo.walk([0.2, 0, 3.4], { direct: true }); await hold(g, 2.2);
        br.place([0.2, 0, 0.6]); jo.place([0.3, 0, 3.2]); face(sm, br); jo.turn(neo, true);
        on(g, sm, [0.3, 0, 1.2], { fov: 34 }); await g.say('check.1');
        br.turn(neo.eye, true); br.pose('kneel'); br.mode = 'fixed'; bodyCam(g, neo, 4); await hold(g, 1.8);
        on(g, br, [0.4, 0.2, 1.2], { fov: 36 }); await g.say('check.2');
        stand(br); br.place([0.5, 0, 1.6]); br.turn(neo, true); sm.place([0.6, 0, 0.4]); sm.turn(neo, true); jo.place([-0.2, 0, 2.6]); jo.turn(neo, true);
        shot(g, [-0.9, 0.35, -1.3], [0.3, 1.2, 2.5], { fov: 62, dur: 3, push: 0.08, keep: [sm, br, jo], fixed: true, margin: 0.3 }); await hold(g, 1.6);
        sm.hold(null); sm.pose(null);
        shot(g, sm.at(-0.5, 0.8, 0.9), sm.eye, { fov: 38, dur: 3 }); await g.say('check.3');
        for (const [a, z] of [[sm, 9], [br, 10], [jo, 10.5]]) a.walk([a.pos[0] * 0.5, 0, z], { speed: 1.4 });
        await hold(g, 1.5);
      }, { keep: true });
    } },

    { id: 'love', title: 'Because I love you', film: [7429, 7491], set: 'neb-core', stage: HUSH, async run(g) {
      begin(g); S.hush(g); g.music('sorrow', { level: 0.4 }); sparks(g, 3);
      const C = deck(g, { morpheus: 'emp' }); C.morpheus.turn(C.tank, true);
      const tr = C.trinity, neo = C.neo; neo.effect('blood', 0.4);
      tr.pose('kneel'); tr.mode = 'fixed'; tr.look(neo.eye);
      const close = (a, d) => deckShot.over(g, neo, tr, d), still = d => deckShot.face(g, neo, d);
      await scene(g, async () => {
        deckShot.wide(g, 4); zap(g, [1.5, 3, -5.5]); zap(g, [-2, 2.5, -5]); g.shake(0.4);
        const L = g.emit('laser', { pos: [-3, 5.8, -3], to: [-3.5, 0, -3.5], kind: 'cut' }); await hold(g, 2.0); L.stop();
        deckShot.two(g, neo, tr, 6); await hold(g, 1.0);
        await talk(g, ['love.1', 'love.2'], { 'love.1': (a, d) => shot(g, chairCam(g, 0.5, 1.6, -1.7), mix3(neo.eye, tr.eye, 0.75), { fov: 40, dur: d, push: 0.1, keep: [neo, tr], margin: 0.2 }), '*': close }, { gap: 0.6 });
        still(2); await hold(g, 1.2);
        await talk(g, ['love.3'], { '*': (a, d) => deckShot.two(g, neo, tr, d) }, { gap: 0.6 });
      }, { keep: true });
      close(tr, 6);
      await holdOn(g, { text: 'Lean closer', btn: 'Lean', sec: 1.2, sfx: 'breath', color: '#ffd0c0' });
      await scene(g, async () => {
        await talk(g, ['love.4'], { '*': close }, { gap: 0.5 }); still(1.5); await hold(g, 1.0);
        await talk(g, ['love.5', 'love.6'], { '*': (a, d, i) => (i ? shot(g, chairCam(g, 0.55, 1.22, -0.05), add(tr.eye, [0, -0.07, 0]), { fov: 30, dur: d, push: 0.1 }) : close(a, d)) }, { gap: 0.6 });
        g.music('rebirth', { level: 0.5 }); await kissOver(g, tr, neo, 4);
        deckShot.deck(g, 3); zap(g, [4, 4, 1]); await hold(g, 1.6);
      }, { keep: true });
      still(8);
      await heartbeat(g, { text: 'Will his heart to beat', n: 5, beat: v => { g.grade({ exposure: v * 0.3 }); g.intensity(0.5 + v * 0.5); } });
      g.grade({ exposure: 0 });
      await scene(g, async () => {
        show(g, ecg, { mode: 'beat', bpm: 64 }); g.sfx('monitor_beep'); await hold(g, 2.0); g.screen(null);
        await talk(g, ['love.7'], deckCover(g));
      }, { keep: true });
    } },

    { id: 'stop', title: 'No', film: [7491, 7535], set: 'hotel', stage: DAY, async run(g) {
      hall(g); g.music('rebirth', { level: 0.6 });
      let neo = corpse(g), A = trio(g, 9); A.forEach(a => { a.turn(0, true); a.pose(null); });
      await scene(g, async () => {
        shot(g, add(neo.eye, [0.72, 0.4, 0.5]), add(neo.eye, [0, 0, 0.02]), { fov: 36, dur: 4, push: 0.2, lit: { ...STILL, on: neo } });
        await hold(g, 1.2); neo.emote('focus'); g.sfx('breath'); g.intensity(0.8); await hold(g, 2.2);
      }, { keep: true });
      await cut(g, 'neb-core', 'wrecked', { stage: { look: 'real-world' } }); S.hush(g);
      let C = deck(g);
      await scene(g, async () => { C.trinity.look(C.neo.eye); C.trinity.emote('smile', 0.6); shot(g, chairCam(g, 0.9, 1.0, 0.6), add(C.trinity.eye, [0, -0.1, 0]), { fov: 34, dur: 3, push: 0.12 }); await g.say('love.8'); }, { keep: true });

      const G = await cut(g, 'hotel', 'day', { state: { blood: 1 } }); g.prop('door303').set({ state: 1 });
      neo = corpse(g); A = trio(g, 9.6); A.forEach(a => { a.turn(0, true); a.pose(null); });
      shot(g, [0.9, 0.8, 3.2], [-0.5, 0.6, 0.8], { fov: 45, tall: { pos: [0.3, 2.2, 4.2], look: [-0.3, 0.3, 0.8] } });
      await holdOn(g, { text: 'Rise', btn: 'Rise', sec: 1.4, action: 'jump' });
      await scene(g, async () => {
        neo.mode = 'ground'; await rise(g, neo, 'rise'); neo.place([0, 0, 1.5, 0]); neo.solid = true;
        shot(g, [0.5, 1.7, 7.9], A[0].eye, { fov: 34, tall: { pos: [0.3, 1.7, 6.4], look: [0, 1.5, 10], fov: 46 } }); await hold(g, 0.4); A.forEach(a => a.turn(neo)); await hold(g, 0.7);
        A.forEach(a => { a.turn(neo, true); a.pose('pistol_aim'); });
        shot(g, [0.2, 1.0, 7.6], [0, 1.7, 10], { fov: 40, roll: 0.1, dur: 3, push: 0.08, tall: { pos: [0.2, 1.0, 6.2], look: [0, 1.5, 10], fov: 48 } }); await hold(g, 1.4);
        on(g, neo, [0, 0, 1.0], { fov: 30, dur: 2, push: 0.1 }); await g.say('stop.1');
      }, { keep: true });
      const B = barrage(g, A, neo);
      shot(g, neo.at(0.6, 1.8, -1.6), neo.at(0, 1.4, 6), { fov: 50, tall: { pos: neo.at(0.35, 2.3, -2.8), look: neo.at(0.1, 1.3, 6) } });
      g.slowmo(0.35, 0, { now: true }); g.sfx('bullet_slow');
      for (let i = 0; i < 6; i++) { B.fire(i, 2); await g.wait(0.12, true); }
      await qte(g, { action: 'special', label: 'Stop the bullets', window: 2.5 });
      await scene(g, async () => {
        neo.anim('stop_bullets', { hold: true }); neo.hands.R = 'open';
        for (let i = 0; i < 9; i++) B.fire(i, 2);
        await g.wait(0.3); B.stop(); g.slowmo(1);
        g.fx('shockwave', { pos: neo.at(0, 1.4, 0.8), dir: [0, 0, 1], kind: 'air', radius: 2 }); g.fx('sound_rings', { pos: neo.at(0, 1.4, 1), dir: [0, 0, 1] });
        g.music('wonder', { level: 0.6 });
        if (S.narrow(g)) await shot(g, [1.0, 1.3, 5.2], [0, 1.45, 2.0], { fov: 52, dur: 5, path: [[1.0, 1.3, 5.2], [0.2, 1.7, 5.0], [-0.9, 1.6, 4.4], [-1.0, 1.7, 3.6]], to: { look: [0, 1.5, 1.8] } });
        else await shot(g, [1.1, 1.3, 4.2], [0, 1.45, 2.2], { fov: 50, dur: 5, path: [[1.1, 1.3, 4.2], [0.2, 1.6, 4.0], [-1.0, 1.5, 3.4], [-1.0, 1.6, 2.0]], to: { look: [0, 1.5, 2.0] } });
        on(g, A[0], [0.2, 0, 1.2], { fov: 32 }); A[0].emote('fear'); await g.say('stop.2');
      }, { keep: true });
      // pluck one round out of the air
      const r = { pos: neo.at(0.08, 1.6, 0.72), dir: [0, 0, -1], s: 0.04, trail: 0 }; G.rounds.push(r);
      // seen from Neo's right, forward is screen right; narrow screens look along his arm
      if (S.narrow(g)) shot(g, neo.at(0.7, 1.8, -0.7), neo.at(0.0, 1.5, 0.7), { fov: 45, keep: false });
      else shot(g, neo.at(1.15, 1.6, 0.45), neo.at(0, 1.55, 0.4), { fov: 42 });
      await seek(g, { text: 'Pluck a bullet from the air', btn: 'Take', sub: 'Reach for it', from: [-0.5, -0.4], targets: [{ x: 0.6, y: 0.12, at: r.pos }], r: 0.2, sfx: 'click', step: s => { neo.ik.handR = { pos: mix3(neo.at(0.15, 1.35, 0.3), r.pos, s.reach), w: 0.8 }; } });
      neo.ik = {};
      await scene(g, async () => {
        neo.hands.R = null; const D = q(g, 5), k = D / g.clip('inspect_bullet').dur, take = evAt(g, 'inspect_bullet', 'take', 0.5) * k, drop = evAt(g, 'inspect_bullet', 'drop', 1.95) * k;
        neo.anim('inspect_bullet', { dur: D });
        await g.wait(take); r.hand = neo; r.pos = neo.at(0.06, 1.6, 0.4);
        shot(g, neo.at(-0.55, 1.66, 1.05), neo.at(0.02, 1.6, 0.25), { fov: 30, dur: 2.6, push: 0.12, aperture: 0.7 });
        await g.tween(drop - take, u => { r.dir = [Math.sin(u * 3), 0.6, Math.cos(u * 3)]; });
        r.hand = null;
        shot(g, neo.at(0.9, 0.2, 2.6), neo.at(0, 0.6, 1.2), { fov: 50 });
        B.drop(); let vy = 0; const off = g.every(dt => { vy -= 9.8 * dt; r.pos = [r.pos[0], Math.max(0.01, r.pos[1] + vy * dt), r.pos[2]]; });
        await hold(g, 1.4); off(); B.off();
      }, { keep: true });
      await cut(g, 'neb-core', 'wrecked', { stage: { look: 'real-world' } }); S.hush(g);
      C = deck(g, { morpheus: [-2.6, 0, -4.2, 2.3] }); shipSet(g, { code: true });
      await scene(g, async () => { C.morpheus.turn(C.tank, true); await talk(g, ['how.1', 'how.2'], deckCover(g)); }, { keep: true });
    } },

    { id: 'code', title: 'Seeing', film: [7535, 7569], set: 'hotel', stage: DAY, async run(g) {
      const F = hall(g); g.music('wonder', { level: 0.6 });
      const neo = neoAt(g, [0, 0, 1.5, 0]), A = trio(g, 9); neo.effect('blood', 0.3); const sm = A[0];
      A.forEach(a => a.pose('idle_tense'));
      await scene(g, async () => { on(g, neo, [0.1, -0.05, 0.9], { fov: 30, dur: 2, push: 0.1 }); neo.look([0, 3, 6]); await hold(g, 1.2); }, { keep: true });
      shot(g, neo.at(0, 1.65, 0.3), [0, 1.5, 9], { fov: 60 });
      await holdOn(g, { text: 'See the world as it is', btn: 'See', sec: 1.5, action: 'focus', sfx: 'code', step: v => codeVision(g, F, v, true) });
      codeVision(g, F, 1, true);
      await scene(g, async () => {
        g.fx('glitch', { dur: 0.5 });
        await shot(g, [0.6, 1.5, 2.5], [0, 1.5, 9], { fov: 60, dur: 3.5, to: { pos: [-0.5, 1.7, 4.5] } });
        codeVision(g, F, 0, true); neo.look(null); neo.emote('awe');
        on(g, neo, [0.3, 0, 1.0], { fov: 32, dur: 2.5, push: 0.1 }); await hold(g, 2.0); neo.emote('neutral');
        sm.hold(null); sm.emote('rage'); g.music('finale', { level: 0.8 });
        on(g, sm, [0.2, 0, 1.4], { fov: 36 }); await g.say('rage.1');
        shot(g, [0.9, 1.3, 3.0], [0, 1.3, 8], { fov: 45 }); await go(g, sm, [0, 0, 4.2], { run: true, speed: 8, direct: true });
      }, { keep: true });
      sm.hold(null); sm.place([0, 0, 2.6, PI]); neo.place([0, 0, 1.5, 0]); neo.pose('guard_one');
      // the cross passage gives room for a side view
      neo.place([0.3, 0, 2.3, 0]); sm.place([0.3, 0, 3.4, PI]);
      shot(g, [-2.6, 1.5, 2.85], [0.3, 1.35, 2.85], { fov: 45, keep: [neo, sm], margin: 0.4, fixed: true });
      const M = ['jab', 'cross', 'hook', 'kick_front', 'uppercut', 'elbow', 'kick_round', 'cross'];
      await parry(g, { n: 8, text: 'Turn his attacks aside', btn: 'Block', window: 0.8, gap: 0.3,
        wind: i => { sm.anim(i % 3 === 2 ? 'windup_heavy' : 'windup_light', { hold: true }); if (i === 4) neo.look([-3, 1.6, 2.8]); },
        hit: (i, perfect) => { sm.anim(M[i % 8], { speed: 1.3 }); neo.anim(i % 2 ? 'block_one_a' : 'block_one_b'); impact(g, mix3(neo.chest, sm.chest, 0.5), perfect ? 0.25 : 0.12, { sfx: 'block' }); if (perfect) g.fx('ripple', { pos: mix3(neo.chest, sm.chest, 0.5), kind: 'air' }); },
        miss: i => { sm.anim(M[i % 8]); neo.anim('sway'); } });
      neo.look(null);
      await qte(g, { action: 'heavy', label: 'Kick', slow: 0.3 });
      await scene(g, async () => {
        await blow(g, neo, sm, 'kick_front', 'hit_heavy', { k: 0.8, wait: false, slow: 0.6 });
        g.fx('shockwave', { pos: sm.chest, dir: [0, 0, 1], kind: 'air' });
        shot(g, [-1.0, 1.1, 3.6], [0, 1, 9], { fov: 55 });
        await hurl(g, sm, [0, 0, 8.5], { dur: 0.6, arc: 0.6 }); sm.stopAnim(); sm.pose('down');
        A[1].anim('recoil'); A[2].anim('recoil');
        neo.pose(null); neo.anim('kick_high', { hold: true });
        shot(g, neo.at(0.9, 0.5, 2.3), neo.at(0, 1.15, 0.2), { fov: 75, dur: 2.5, to: { pos: neo.at(0.2, 0.6, 2.1) } }); await hold(g, 2.2);
        neo.stopAnim();
      }, { keep: true });
    } },

    { id: 'absorb', title: 'The end of Smith', film: [7569, 7616], set: 'hotel', stage: DAY, async run(g) {
      const F = hall(g); g.music('finale', { level: 0.9 });
      const neo = neoAt(g, [0, 0, 0, 0], { kit: ONE, style: 'one' }), A = trio(g, 7); neo.effect('blood', 0.3); const sm = A[0];
      sm.hold(null); sm.glasses = false; sm.pose('fight_idle_agent'); A[1].place([-1.6, 0, 12.5, PI]); A[2].place([1.6, 0, 12.5, PI]);
      for (const a of [A[1], A[2]]) { a.hold(null); a.pose('idle_tense'); }
      g.hint('Nothing can touch you now. {attack} to strike, {counter} to deflect.', 5);
      await duel(g, sm, { text: 'Break Agent Smith', sec: 14, max: 30, floor: 0.8, taken: 0.1, dmg: 0.3, bounds: [-1.0, -6, 1.0, 11], meter: 'Dominance', foe: { absorb: false }, kit: ONE });
      g.abilities([], {}); g.control('none');
      neo.place([0, 0, 2, 0]); sm.place([0, 0, 8, PI]); sm.pose('stunned');
      await scene(g, async () => { on(g, sm, [0.3, 0, 1.3], { fov: 34 }); sm.emote('fear'); await g.say('rage.2'); on(g, neo, [0.2, 0, 1.1], { fov: 32 }); }, { keep: true });
      carry(g).answer = await reply(g, ['rage.3', 'rage.4']);
      await scene(g, async () => { shot(g, [1.05, 1.1, 6.6], neo.chest, { fov: 50, track: neo }); await go(g, neo, [0, 0, 4], { run: true, speed: 8, direct: true }); }, { keep: true });
      await qte(g, { action: 'special', label: 'Dive into him', slow: 0.3 });
      await scene(g, async () => {
        neo.place([0, 0, 4, 0]); sm.pose(null); sm.anim('startle');
        shot(g, [-1.1, 1.3, 6], [0, 1.2, 6.5], { fov: 70, tall: { pos: [-0.9, 1.9, 2.6], look: [0, 1.3, 7.5], fov: 55 } });
        neo.anim('absorb_dive', { dur: 0.8 }); g.sfx('whoosh_cine'); g.slowmo(0.4, 0.8);
        g.tween(0.7, u => neo.effect('code', u));
        await g.leap(neo, [0, 0.2, 7.8], 0.7, { arc: 0.4, stay: true });
        neo.show(false); neo.effect('code', 0);
        g.fx('ripple', { pos: sm.chest, kind: 'air', normal: [0, 0, -1], scale: 2 }); g.fx('shockwave', { pos: sm.chest, kind: 'air', radius: 2.5 }); g.fx('code_burst', { actor: sm }); g.sfx('goo'); g.sfx('morph'); g.shake(0.5);
        sm.anim('spasm', { loop: true }); sm.emote('pain');
        shot(g, [0, 1.5, 9.8], [0, 1.5, 13], { fov: 60, tall: { pos: [0.6, 2.7, 6.2], look: [0, 0.9, 11.5], fov: 60 } }); A[1].anim('recoil'); A[2].anim('recoil'); A[1].turn(sm); A[2].turn(sm); await hold(g, 1.2);
      }, { keep: true });
      let t = 0;
      g.cam.drive((c, dt, rdt) => { t += rdt; const a = PI + Math.sin(t * 0.5) * 1.2; c.pos = [sm.pos[0] + Math.sin(a) * 1.5, 1.6, sm.pos[2] + Math.cos(a) * 1.5]; c.look = add(sm.eye, [0, -0.15, 0]); c.fov = 40; c.roll = Math.sin(t) * 0.08; });
      await struggle(g, { text: 'Tear him apart from within', btn: 'Tear', gain: 0.06, drain: 0.12, from: 0.05, sfx: 'glitch',
        step: (s, dt) => { sm.effect('cracks', s.v); sm.effect('glow', s.v * 0.3); sm.effect('morph', 0.2 + s.v * 0.4); g.cam.addTrauma(dt * s.v); g.grade({ aberration: s.v * 0.6 }); },
        onTap: s => { if (s.n % 6 === 0) g.fx('light_burst', { actor: sm, scale: 0.2 + s.v * 0.3, kind: 'pulse' }); } });
      g.grade({ aberration: 0 });
      await scene(g, async () => {
        // Arms flung wide and trembling while the light tears out. The effects own the lighting of these two shots.
        sm.stopAnim(); sm.pose(null); sm.turn(PI, true); sm.emote('rage'); sm.hands.L = sm.hands.R = 'open'; sm.data.stance = false;
        const k = sm.height / 1.8; let w = 0;
        const strain = dt => {
          w += dt; const u = Math.min(1, w / 2), j = Math.sin(w * 47) * 0.012 * (0.4 + u), y = (1.3 + 0.1 * u) * k;
          sm.ik.handL = sm.at(-0.9 * k, y - 0.05 + j, 0.1); sm.ik.handR = sm.at(0.9 * k, y + 0.03 - j, 0.1);
          sm.look(sm.at(Math.sin(w * 9) * 0.15, (1.55 + 0.4 * u) * k, 2));
        };
        strain(0); const calm = g.every(strain);
        shot(g, [0, 1.5, 6.0], [0, 1.48, 8], { fov: 42, dur: 2.2, push: 0.1, aperture: 0.3, lit: false, tall: { pos: [0, 1.4, 5.1], look: [0, 1.35, 8], fov: 52 } });
        g.fx('light_burst', { actor: sm, dur: 2.2, kind: 'full' }); g.sfx('riser'); await hold(g, 2.0);
        calm();
        // seen from behind the other two Agents. No full-screen flash: the burst carries its own.
        A[1].place([-0.75, 0, 11.0]); A[2].place([0.75, 0, 10.8]);
        for (const a of [A[1], A[2]]) { a.stopAnim(); a.pose(null); a.turn(sm, true); }
        shot(g, [0, 1.6, 12.5], [0, 1.4, 8], { fov: 55, aperture: 0.3, lit: false, tall: { pos: [0.5, 1.5, 3.6], look: [0, 1.4, 8], fov: 50 } });
        g.fx('shatter_body', { actor: sm }); g.fx('light_burst', { pos: sm.chest, scale: 1.2, kind: 'release' }); g.fx('code_burst', { pos: sm.chest });
        g.sfx('glass_break'); g.sfx('boom_low'); g.sfx('explosion', { vol: 0.6 }); g.shake(0.9);
        const at = [...sm.pos, sm.yaw]; await g.wait(0.05); sm.remove();
        stand(neo, at); neo.show(true); neo.effect('blood', 0); neo.anim('burst_out'); neo.emote('sleep'); g.score(500);
        A[1].anim('recoil'); A[2].anim('recoil'); await hold(g, 2.4);
        g.music('none');
        A[1].place([-0.8, 0, 12.6]); A[2].place([0.8, 0, 12.4]); for (const a of [A[1], A[2]]) a.turn(neo, true);
        on(g, neo, [0.2, 0, 1.2], { fov: 32, dur: 4, push: 0.2 }); g.sfx('breath'); await hold(g, 1.8); neo.emote('focus'); await hold(g, 1.0);
        neo.turn(0); shot(g, [0.1, 1.6, 10.2], [0.15, 1.55, 12.5], { fov: 40, tall: { pos: [0.45, 1.65, 10.6], look: A[2].eye, fov: 36 } }); A[2].emote('fear'); await g.say('flee.1');
        shot(g, neo.at(0.6, 1.8, -1.5), [0, 1.3, 13], { fov: 50, tall: { pos: neo.at(0.4, 2.1, -2.0) } });
        F.torn = 1; g.prop('lift_l').to({ state: 1 }, 0.6); g.prop('lift_r').to({ state: 1 }, 0.6); g.sfx('elevator_ding');
        for (const a of [A[1], A[2]]) { a.hold(null); a.mode = 'fixed'; a.walk([a.pos[0] * 0.3, 0, 15.2], { speed: 5, direct: true }); }
        await hold(g, 1.3); g.prop('lift_l').to({ state: 0 }, 0.6); await g.prop('lift_r').to({ state: 0 }, 0.6);
      }, { keep: true });
    } },

    { id: 'emp', title: 'The pulse', film: [7616, 7649], set: 'neb-core', stage: HUSH, async run(g) {
      begin(g); S.hush(g, true); g.music('action_big', { level: 1 });
      const B = () => anc(g, 'breach', [-4, 6, 2]).slice(0, 3);
      const invade = n => { const b = B(), L = []; for (let i = 0; i < n; i++) { const a = i * 2.4, p = squid(g, add(b, [g.rand.range(-1, 1), -1 - (i % 3), g.rand.range(-1, 1)]), { scale: 0.55, mode: 'attack', v: 2.5, wob: 0.6, lod: i < 2 ? 0 : 1 }); p.sq.to = i < 2 ? chairCam(g, i ? 1.2 : 0.2, 2.6 + i * 0.5, 0.6) : [Math.cos(a) * 5.5, 2.5 + (i % 3) * 0.7, Math.sin(a) * 5.5]; p.sq.look = chairCam(g, 0, 1, 0); p.sq.near = 20; L.push(p); } flock(g, L); return L; };
      sparks(g, 4); let C = deck(g, { morpheus: 'emp' }), L = invade(6);
      await scene(g, async () => {
        g.sfx('sentinel_attack'); g.shake(0.6); shot(g, [-0.5, 1.3, 6.2], [-4, 3.6, 2], { fov: 65, dur: 3, push: 0.1 }); await hold(g, 1.8);
        deckShot.over(g, C.neo, C.trinity, 2); await g.say('emp.1');
      }, { keep: true });

      let F = await cut(g, 'hotel', 'day', { state: { blood: 1, ring: 1, torn: 1 } }); g.prop('door303').set({ state: 1 });
      const neo = neoAt(g, [0, 0, 7, PI], { kit: ['sprint'], speed: 1.3 }); neo.effect('blood', 0);
      g.bg(async () => { while (F.ring && g.fin === F) { g.sfx('phone_ring', { at: 'phone' }); await g.wait(2.2); } });
      await scene(g, async () => { on(g, neo, [0.4, 0, 1.4], { fov: 36 }); neo.look([5, 1, 4]); await hold(g, 1.0); neo.look(null); });
      await use(g, 'desk', 'Answer the phone', { text: 'Answer the phone in room 303', r: 2.4 });
      g.control('none');
      await scene(g, async () => { F.ring = 0; neo.place([5.2, 0, 3.3, 0]); shot(g, [3.6, 1.6, 2.2], neo.eye, { fov: 40 }); await jackOut(g, neo); }, { keep: true });

      await cut(g, 'neb-core', 'wrecked', { stage: { look: 'real-world' } }); S.hush(g); sparks(g, 4);
      C = deck(g, { morpheus: false }); L = invade(8); L.forEach(p => { p.pos = mix3(p.pos, p.sq.to, 0.7); });
      const mo = hero(g, 'morpheus:ship', 'emp', { kit: [], control: 'none' });
      await scene(g, async () => { shot(g, chairCam(g, 1.5, 0.8, 2.5), chairCam(g, 0, 2, 0), { fov: 60 }); g.sfx('sentinel'); await hold(g, 1.2); deckShot.tank(g, C.tank, 2); await g.say('emp.2'); shot(g, [3.4, 1.9, -5.2], mo.at(0, 1.2, 0.4), { fov: 45 }); }, { keep: true });
      await holdOn(g, { text: 'Fire the EMP', btn: 'Fire', sec: 0.8, sfx: 'lever', color: '#8fc0ff' });
      await scene(g, async () => {
        mo.anim('press'); g.sfx('click'); g.sfx('emp'); await hold(g, 0.3);
        g.fx('emp', { pos: [0, 3, 0], radius: 10, dur: 1.6, screen: false }); g.flash(0.3); shipSet(g, { power: 0.1, alarm: 0 });
        shot(g, [5.5, 1.5, 5], [-1, 2.5, 1], { fov: 65 });
        L.forEach((p, i) => g.after(i * 0.08, () => { kill(p, 0.4); g.fx('electric', { pos: p.pos }); })); await hold(g, 1.6);
      }, { keep: true });
      F = await cut(g, 'sewer', 'attack');
      const ship = g.prop('ship'); ship.set({ pos: [0, -10, 0] }); ship.data.charge = 1;
      const sw = swarm(g, 18, { z: -30, hero: 0 }); sw.forEach(p => { p.pos = [...p.sq.to]; p.data.mode = 'attack'; });
      await scene(g, async () => {
        shot(g, [4, 40, 8], [0, -10, 0], { fov: 70, dur: 5, to: { pos: [5, 46, 10] }, tall: { fov: 60 } }); await hold(g, 0.6);
        g.fx('emp', { pos: [0, -8, 0], radius: 45, dur: 3.5, charge: 0.3, screen: false }); g.sfx('emp'); g.after(0.3, () => g.shake(0.6));
        for (const p of sw) g.after(0.3 + dist(p.pos, [0, -10, 0]) / 60, () => kill(p, -20));
        await hold(g, 1.5); ship.data.charge = 0; ship.data.power = 0; g.tween(1.5, u => { F.dim = 1 - u * 0.8; }); g.music('none', { fade: 2 });
        await hold(g, 1.5); await g.fadeOut(q(g, 1.0)); await hold(g, 1.0);
      }, { keep: true });
    } },

    { id: 'awake', title: 'Home', film: [7649, 7670], set: 'neb-core', stage: { variant: 'dark', fadeIn: false }, async run(g) {
      begin(g, { light: { key: 0.85, rim: 1.6, keep: 0.25, angle: 75, reach: 0.9, color: '#d8e2f2' } }); S.black(g); g.music('rebirth', { level: 0.3 });
      // The deck stays dark after the pulse. Its variant's `dim` must be left alone: the set scales its lights against it.
      shipSet(g, { power: 0.35 }); g.look('real-world', { ev: [-2, 2.5], fxShare: 0.25 });
      S.lamps(g, [{ pos: chairCam(g, 0.8, 3.4, 0.8), target: chairCam(g, -0.4, 1, -0.5), color: '#c8dcff', intensity: 14, range: 9, specular: 0.5 }, { pos: [3.4, 2.8, 3.8], color: '#a8c8ff', intensity: 6, range: 8, specular: 0.5 },
        { pos: [-5.5, 3.2, 0.5], target: [-4, 0.3, 2.2], color: '#80a8e0', intensity: 30, range: 10 }]);
      const C = deck(g, { morpheus: [4.2, 0, 4.8, -2.0] }); C.neo.effect('blood', 0.3);
      [[-4, 0.4, 2], [-5.5, 0.4, -2], [5.5, 0.4, -3], [-2, 0.4, 6.5]].forEach((p, i) => { const s = squid(g, p, { scale: 0.55, mode: 'dead', yaw: i * 1.7, lod: 1 }); s.data.eyes = 0; });
      g.emit('smoke', { pos: [-4, 0.5, 2], rate: 0.3, opacity: 0.4 });
      C.trinity.pose('kneel'); C.trinity.mode = 'fixed'; C.trinity.look(C.neo.eye);
      await scene(g, async () => {
        shot(g, [-1, 3.5, 7], [-4.5, 0.5, 0], { fov: 55, dur: 4, to: { pos: [0, 3, 7] } }); reveal(g, 2); await hold(g, 3);
        deckShot.over(g, C.neo, C.trinity, 3); await g.say('wake.1');
        deckShot.face(g, C.neo, 3); C.neo.emote('neutral'); g.sfx('breath'); await hold(g, 1.0); C.neo.look(C.trinity);
      }, { keep: true });
      await reply(g, ['wake.2', 'wake.3']);
      await scene(g, async () => {
        C.trinity.emote('smile'); C.neo.emote('smile', 0.6);
        await kissOver(g, C.trinity, C.neo, 3.8);
        deckShot.one(g, C.morpheus, 3); await g.say('wake.4');
        shot(g, [5.2, 3.0, 5.4], chairCam(g, 0, 1, 0), { fov: 50, dur: 4, to: { pos: [5.8, 3.8, 6.0] } }); await hold(g, 1.5); await g.fadeOut(q(g, 2));
      }, { keep: true });
    } },
  ],
});
