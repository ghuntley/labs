import lines from './lines/fire-escape.js';
import * as S from './lib/stage.js';
import { pursuer, run } from './lib/chase.js';
import { steady, seek, turret } from './lib/play.js';
import { squid, flock, swarm, kill, hullSpots } from './lib/swarm.js';
import { show, alert } from './lib/screens.js';
const { begin, hold, q, hero, runner, npc, seat, stand, face, arm, go, shot, on, scene, talk, chatter, bark, qte, fire, volley, morph, cut, deck, deckShot, deckCover, shipSet, sparks, zap, sfx, add, mix3, dist2, follow, anc, reach, use } = S;

const PI = Math.PI, TEN = 'fin-tenement';
const neoRun = (g, at, o) => { const a = runner(g, at, o); a.hold('cellphone', 'handL'); a.effect('blood', 0.3); return a; };
const agent = (g, id, cast, at) => arm(npc(g, id, cast, at, { team: 'foe' }), 'deagle');

export default {
  id: 'fire-escape', lines, sets: [TEN, 'neb-core', 'sewer', 'hotel'], cast: ['neo:black', 'smith', 'brown', 'jones', 'civilianf:old', 'morpheus:ship', 'trinity:ship', 'tank', 'neo:ship'],
  clips: ['kick_door', 'land_hard', 'duck', 'hit_shot'], fx: ['agent_morph', 'electric', 'sparks', 'blood', 'shell'],
  beats: [
    { id: 'stairs', title: 'Up the stairs', film: [7216, 7228], set: TEN, async run(g) {
      begin(g); g.music('chase', { level: 0.9 });
      const R = g.setDef.route, neo = neoRun(g, [-1.15, 0, 7.2, PI]);
      const sm = agent(g, 'smith', 'smith', [0.8, 0, 8.5, PI]);
      await scene(g, async () => {
        neo.run(R.slice(2, 4), { direct: true, speed: 5 });
        shot(g, [1.6, 0.8, 8.4], [-1, 2.2, 3], { fov: 60, roll: -0.2, track: neo }); g.sfx('door_kick'); await hold(g, 1.3);
      });
      neo.stop();
      const ch = pursuer(g, sm, { via: [[-1.15, 0, 7.2], ...R.slice(2, 9).filter(p => p[1] < neo.pos[1] - 0.3)], grace: 2.5 });
      chatter(g, 'stairs.1');
      const i0 = R.findIndex(p => p[1] >= neo.pos[1] - 0.2 && dist2(p, neo.pos) < 8);
      await run(g, [[...neo.pos], ...R.slice(Math.max(2, i0), 11)], { text: 'Get to the top floor', chasers: [ch], events: { [Math.max(1, 9 - Math.max(2, i0) + 1)]: () => bark(g, 'stairs.2') } });
      ch.end();
    } },

    { id: 'otherleft', title: 'Your other left', film: [7228, 7242], set: TEN, async run(g) {
      begin(g); g.music('chase', { level: 1 });
      const R = g.setDef.route, Y = R[9][1], neo = neoRun(g, [8, Y, 7.6, PI / 2]);
      const sm = agent(g, 'smith', 'smith', [1.2, Y, 7.6, PI / 2]);
      const ch = pursuer(g, sm, { grace: 1.5 });
      const gran = seat(npc(g, 'granny', 'civilianf:old', 'granny', { name: 'Old woman', seed: 404, solid: false }), 'granny', 'sit', 0.5);
      chatter(g, 'left.1');
      await run(g, [[8, Y, 7.6], [19.5, Y, 7.6]], { text: 'The door on your left', chasers: [ch], r: 1.6 });
      ch.hold = 99; sm.place([Math.min(sm.pos[0], 9), Y, 7.6, PI / 2]);
      await use(g, 'left', 'Open the door on the left', { text: 'Open the door on the left', r: 2.2 });
      g.control('none'); g.endLine();
      {
        await scene(g, async () => {
          neo.place('left'); g.prop('doorL').to({ state: 1 }, 0.3); g.sfx('door_open');
          shot(g, [21.5, Y + 1.7, 8.4], [20, Y + 1.3, 5], { fov: 55 });
          await go(g, neo, 'wrong_in', { run: true, direct: true });
          await g.say('left.2');
          neo.turn(0, true); on(g, neo, [0.3, 0, 1.3], { fov: 36 }); await g.say('left.3');
        });
        bark(g, 'left.4');
        let t = 0.5; const off = g.every(dt => { if ((t -= dt) < 0) { t = 0.8; sm.turn(neo, true); fire(g, sm, add(neo.chest, [1, g.rand.range(-0.5, 0.8), g.rand.range(-0.6, 0.6)]), { hit: true }); } });
        await use(g, 'right', 'Open the other door', { text: 'The other door!', r: 1.8 }); off(); g.control('none');
      }
      neo.place('right'); g.prop('doorR').to({ state: 1 }, 0.3); g.sfx('door_kick');
      await scene(g, async () => {
        await go(g, neo, 'living', { run: true, direct: true });
        g.prop('doorR').to({ state: 0 }, 0.3);
        on(g, gran, [0.4, 0.1, 1.6], { fov: 38 }); gran.look(neo); gran.emote('surprise'); await g.say('flat.1');
        on(g, neo, [0.4, 0, 1.5], { fov: 38 }); neo.look(gran); await g.say('flat.3'); neo.look(null);
      });
      bark(g, 'flat.2'); follow(g, { yaw: 1.0 });
      await run(g, [[...neo.pos], ...R.slice(13, 15)], { text: 'Through the kitchen', r: 1.4 });
      // she turns
      g.control('none'); let jo;
      await scene(g, async () => {
        neo.place('kitchen'); neo.turn(PI / 2, true);
        g.say('flat.4', { wait: false });
        stand(gran, [...gran.at(0, 0, 0.9), gran.yaw]);
        on(g, gran, [0.3, 0, 1.8], { fov: 38 });
        jo = await morph(g, gran, 'jones', 'jones', { dur: 1.0 }); jo.hold('knife');
        jo.place('kagent'); face(jo, neo); neo.place([26.6, Y, 13.2]); face(jo, neo);
        shot(g, [28.3, Y + 1.7, 11.6], mix3(jo.eye, neo.eye, 0.5), { fov: 55 }); jo.anim('windup_heavy', { hold: true }); await hold(g, 0.5);
      }, { keep: true });
      await qte(g, { action: 'dodge', label: 'Duck!', slow: 0.25 });
      await scene(g, async () => {
        const k = g.prop('knife'), end = [...k.home.pos], from = jo.at(0.2, 1.6, 0.4);
        jo.anim('throw'); jo.hold(null); neo.anim('duck'); sfx(g, 'whoosh');
        k.set({ pos: from, visible: true, yaw: Math.atan2(end[0] - from[0], end[2] - from[2]) });
        shot(g, add(end, [-0.9, 0.1, -0.9]), end, { fov: 40 });
        g.slowmo(0.3, 0.6); await k.to({ pos: end }, 0.22, u => u);
        g.sfx('impact_wood', { pos: end }); g.fx('dust', { pos: end, scale: 0.5 }); g.shake(0.3); await hold(g, 0.7);
      }, { keep: true });
    } },

    { id: 'drop', title: 'The long way down', film: [7242, 7259], set: TEN, async run(g) {
      begin(g); g.music('chase', { level: 1 });
      const k = g.prop('knife'); k.show(true);
      const neo = neoRun(g, 'kwin', { control: 'none' }), jo = agent(g, 'jones', 'jones', 'kagent');
      const L = g.anchor('ledge'), H = g.anchor('heap');
      await scene(g, async () => {
        shot(g, add(L, [2.5, 1.6, -2.5]), add(L, [0, 1.2, 0]), { fov: 50 });
        neo.anim('vault'); await g.leap(neo, L, 0.6, { arc: 0.4 });
        chatter(g, 'drop.1');
        shot(g, add(L, [1.2, 3.2, 0.3]), H, { fov: 60, dur: 2.5, to: { fov: 50 } }); await hold(g, 1.8);
      }, { keep: true });
      await qte(g, { action: 'jump', label: 'Jump!', window: 2.5 });
      await scene(g, async () => {
        g.world.enable('gap', false);
        shot(g, add(H, [2.8, 0.6, -5]), add(H, [-1, 3, 0]), { fov: 60, track: neo, trackUp: 1 });
        neo.anim('leap', { dur: 1.1 }); sfx(g, 'whoosh_heavy');
        await g.leap(neo, add(H, [0, 0.2, 0]), 1.15, { arc: 1.2, ease: u => u });
        g.sfx('land_hard'); g.sfx('body_fall'); g.shake(0.7); g.fx('paper_burst', { pos: add(H, [0, 0.5, 0]), count: 30 }); g.fx('dust', { pos: H, scale: 2 }); g.fx('debris', { pos: add(H, [0, 0.5, 0]), surface: 'paper' });
        neo.anim('land_hard'); neo.turn(PI, true);
        on(g, neo, [0.6, 0.1, 2.0], { fov: 40 }); await hold(g, 0.6); await g.say('drop.2');
        jo.place(L); jo.turn(neo, true); jo.pose('pistol_aim');
      });
      neo.place([H[0], 0, H[2] - 1.5, PI]); follow(g, { yaw: PI, snap: true });
      bark(g, 'drop.3');
      let ch = null;
      g.bg(async () => { await volley(g, jo, neo, 3, 0.3, { spread: 1.5, hit: true }); jo.pose(null); await g.leap(jo, H, 0.9, { arc: 0.8 }); ch = pursuer(g, jo, { grace: 1 }); });
      await run(g, [[...neo.pos], 'alley1', 'alley2', 'alley_end'], { text: 'Run down the alley', r: 3 });
      ch?.end();
    } },

    { id: 'swarm', title: 'Here they come', film: [7259, 7295], set: 'neb-core', stage: { variant: 'alarm' }, async run(g) {
      begin(g); g.music('dread', { level: 0.8 });
      let C = deck(g, { trinity: 'watch' });
      await scene(g, async () => { g.sfx('alarm'); await talk(g, ['swarm.1', 'swarm.2'], deckCover(g)); }, { keep: true });

      await cut(g, 'sewer', 'attack');
      const ship = g.prop('ship'); ship.set({ pos: [0, -10, 0] }); ship.data.power = 0.5; ship.data.charge = 0.6;
      await scene(g, async () => {
        g.music('action_big', { level: 0.8 });
        const sw = swarm(g, 16, { z: -230, v: 55 });
        shot(g, [8, 6, -120], [0, 8, -230], { fov: 50, dur: 4, to: { pos: [10, 4, -100], look: [0, 6, -200] } }); await hold(g, 3.2);
        sw.forEach((p, i) => { p.pos = [p.pos[0] * 1.2, p.pos[1], -90 - i * 6]; });
        shot(g, [26, 2, 30], [0, 0, -40], { fov: 55, dur: 4, to: { pos: [22, 0, 24] } }); g.sfx('sentinel_attack'); await hold(g, 3.2);
        const spots = hullSpots(-10), cutters = spots.slice(0, 4).map((s, i) => { const p = squid(g, add(s, [s[0], 10, -8]), { mode: 'crawl', v: 14, wob: 0.1, lod: i > 1 ? 1 : 0 }); p.sq.to = s; p.sq.look = [0, -12, s[2] + 4]; p.sq.near = 1.5; p.sq.arrive = m => { m.data.laser = 1; m.data.reach = 2.2; g.emit('sparks', { pos: add(s, [0, -2.5, 0]), steady: true }); }; return p; });
        flock(g, cutters);
        shot(g, [-12, 0, 16], [-3, -4, 6], { fov: 50, dur: 4, to: { pos: [-10, -1, 13] } }); await hold(g, 1.2); g.sfx('laser_cut'); await hold(g, 2.4);
      }, { keep: true });

      await cut(g, 'neb-core', 'alarm'); sparks(g, 2);
      C = deck(g, { morpheus: 'emp', trinity: [3.4, 0, -5.0, -2.3], tank: false });
      const tk = hero(g, 'tank', [0, 0, -5.75, PI], { kit: [], control: 'none' }); tk.pose('operate');
      const pound = g.every(dt => { if (g.rand() < dt * 0.8) { g.shake(0.3); sfx(g, 'impact_metal', { vol: 0.6 }); } });
      await scene(g, async () => {
        C.morpheus.anim('reach'); shot(g, [3.6, 1.8, -6.6], C.morpheus.eye, { fov: 40 });
        await talk(g, ['swarm.3', 'swarm.4'], { trinity: (a, d) => on(g, a, [-0.4, 0, 1.1], { fov: 36, dur: d }), morpheus: (a, d) => { a.turn(C.trinity, true); on(g, a, [0.4, 0, 1.1], { fov: 36, dur: d, push: 0.1 }); } }, { pair: [C.trinity, C.morpheus] });
        deckShot.tank(g, tk);
      }, { keep: true });
      shot(g, [0.6, 2.0, -4.4], [0, 1.6, -7], { fov: 50 });
      await steady(g, { text: 'Bring the EMP charge up to full', label: 'Charge stability', sec: 4, step: s => shipSet(g, { power: 0.5 + s.p * 0.3 }) });
      await scene(g, async () => { await talk(g, ['swarm.5', 'swarm.6'], deckCover(g)); }, { keep: true });
      shot(g, [0.6, 2.0, -4.4], [0, 1.6, -7], { fov: 50 });
      await seek(g, { text: 'Lock onto the hardline in room 303', sub: 'Trace the line through each exchange', sfx: 'dial', targets: [{ x: -0.6, y: -0.3 }, { x: 0.5, y: 0.4 }, { x: -0.1, y: 0.1 }],
        paint: (c, w, h, s, X, Y, R) => { c.fillStyle = 'rgba(0,12,6,0.7)'; c.fillRect(X(-1.2), Y(1.2), R * 2.4, R * 2.4); c.strokeStyle = 'rgba(80,255,140,0.18)'; c.lineWidth = 1; c.beginPath(); for (let i = -6; i <= 6; i++) { c.moveTo(X(i / 5), Y(-1.2)); c.lineTo(X(i / 5), Y(1.2)); c.moveTo(X(-1.2), Y(i / 5)); c.lineTo(X(1.2), Y(i / 5)); } c.stroke();
          c.strokeStyle = '#4dff88'; c.lineWidth = 3; c.beginPath(); c.moveTo(X(-1.1), Y(-1.1)); for (let i = 0; i < s.i; i++) c.lineTo(X(s.blips[i].x), Y(s.blips[i].y)); c.lineTo(X(s.x), Y(s.y)); c.stroke(); } });
      pound();
      await scene(g, async () => { g.sfx('phone_ring', { vol: 0.5 }); deckShot.tank(g, tk); await g.say('swarm.7'); }, { keep: true });
    } },

    { id: 'alley', title: 'Heart O\' the City', film: [7295, 7331], set: 'hotel', stage: { variant: 'escape' }, async run(g) {
      begin(g); g.music('chase', { level: 0.8 });
      const G = -7, neo = neoRun(g, [0, G, -50, 0]), sm = agent(g, 'smith', 'smith', [0.5, G, -62.5, 0]);
      await scene(g, async () => {
        shot(g, [-1.5, G + 1.5, -58], [3, 0.5, -66], { fov: 45, dur: 3, to: { look: [3, 2.8, -66] } }); await hold(g, 2.6);
        sm.look([3, 2.5, -66]); shot(g, [1.6, G + 1.2, -60.5], sm.eye, { fov: 38 }); await g.say('alley.2'); sm.look(null);
        shot(g, [0.8, G + 1.0, -42], [0, G + 1.4, -50], { fov: 40, track: neo }); neo.run([0, G, -44], { direct: true });
        await g.say('alley.1');
      });
      neo.stop();
      const br = agent(g, 'brown', 'brown', [-1.2, G, -63, 0]);
      const chs = [pursuer(g, sm, { grace: 1 }), pursuer(g, br, { grace: 2, shoot: false })];
      await run(g, [[...neo.pos], 'alley_mid', 'yard', g.setDef.climb[0]], { text: 'Reach the fire escape', chasers: chs, r: 2.5 });
      bark(g, 'alley.3');
      for (const c of chs) c.hold = 1.5;
      await run(g, [[...neo.pos], ...g.setDef.climb], { text: 'Climb to the third floor', chasers: chs, r: 1.5, events: { 4: () => bark(g, 'alley.4') } });
      chs.forEach(c => c.end());
    } },

    { id: 'breach', title: 'Inside the hull', film: [7331, 7348], set: 'neb-core', stage: { variant: 'wrecked' }, async run(g) {
      begin(g); g.music('action_big', { level: 1 }); sparks(g, 4);
      const B = anc(g, 'breach', [-4, 6, 2]).slice(0, 3);
      const C = deck(g, { morpheus: false });
      const mo = hero(g, 'morpheus:ship', [-1.5, 0, 6.3, -2.6], { kit: [], control: 'none' }); mo.hold('lightning_rifle'); mo.pose('rifle_aim'); mo.turn(B, true);
      g.emit('smoke', { pos: add(B, [0, -1, 0]), rate: 0.6 }); g.emit('sparks', { pos: add(B, [0, -0.3, 0]), steady: true, dir: [0, -1, 0] });
      const list = []; flock(g, list);
      const spawn = i => { const p = squid(g, add(B, [0, 1.5, 0]), { scale: 0.55, mode: 'attack', v: 3.2, wob: 0.5, lod: i % 2 }); const a = i * 2.1; p.sq.to = [B[0] + Math.cos(a) * 1.6 + 0.5, 2.2 + (i % 3) * 0.8, B[2] + Math.sin(a) * 1.8]; p.sq.look = mo.chest; p.sq.near = 6; p.sq.hp = 2; p.sq.age = 0; list.push(p); g.sfx('sentinel_attack', { pos: p.pos, vol: 0.6 }); return p; };
      await scene(g, async () => {
        g.fx('debris', { pos: add(B, [0, -0.5, 0]), surface: 'metal', scale: 2 }); g.sfx('explosion'); g.shake(0.8);
        spawn(0); spawn(1);
        shot(g, [-1, 1.2, 5.5], add(B, [0, -2, 0]), { fov: 60 }); show(g, alert, { text: 'HULL BREACH' }); await hold(g, 1.2); g.screen(null);
        await talk(g, ['breach.1', 'breach.2'], { ...deckCover(g), trinity: (a, d) => deckShot.over(g, C.neo, a, d) });
        on(g, mo, [0.5, 0, 1.6], { fov: 40 }); await g.say('breach.3');
      }, { keep: true });
      shot(g, mo.at(0.9, 2.1, -1.6), add(B, [0.3, -3, 0]), { fov: 62 });
      let n = 2, next = 1.5, kills = 0, said = false; const need = 6;
      const live = () => list.filter(p => !p.sq.dead);
      await turret(g, { text: 'Hold the Sentinels back', targets: live, cool: 0.3, r: 0.11, max: 40,
        fire: t => { const from = mo.at(0.15, 1.45, 0.8), to = t ? t.pos : add(g.cam.pos, g.cam.forward.map(v => v * 8)); mo.aim = { to, w: 1 }; mo.anim('rifle_fire', { upper: true });
          g.fx('electric', { pos: from, to, kind: 'rifle' }); sfx(g, 'zap'); g.shake(0.15);
          if (t && --t.sq.hp <= 0) { kill(t, 0.4); kills++; g.fx('sparks', { pos: t.pos, count: 40 }); g.fx('explosion', { pos: t.pos, scale: 0.35, kind: 'air', screen: false }); sfx(g, 'explosion', { vol: 0.5 }); } else if (t) { g.fx('sparks', { pos: t.pos }); t.sq.vel = [0, 3, 0]; } },
        step: (s, dt) => { if ((next -= dt) < 0 && live().length < 3) { next = 1.6; spawn(n++); } for (const p of live()) { p.sq.age += dt; if (p.sq.age > 7) { p.sq.age = 3; g.shake(0.4); zap(g, add(mo.pos, [g.rand.range(-1, 1), 1, -1])); g.post.damage = 0.5; g.postTarget.damage = 0; } } if (!said && kills >= 3) { said = true; g.say('breach.4', { wait: false }); } },
        done: () => kills >= need, bar: () => [`Sentinels down ${kills} / ${need}`, kills / need, '#8fd0ff'] });
      if (!said) await g.say('breach.4');
      await g.until(() => !g.line, 4);
    } },

    { id: 'hall', title: 'Room 303', film: [7348, 7372], set: 'hotel', stage: { variant: 'day' }, async run(g) {
      const F = begin(g, { ring: 1 }); g.music('tension', { level: 0.7 });
      const neo = neoRun(g, 'window');
      g.bg(async () => { while (F.ring) { g.sfx('phone_ring', { at: 'phone' }); await g.wait(2.6); } });
      chatter(g, 'hall.1', 'hall.2');
      await reach(g, 'door_out', 'Follow the ringing to room 303', { r: 1.8 });
      g.control('none'); g.endLine(); neo.hold(null, 'handL');
      const sm = agent(g, 'smith', 'smith', 'ambush'); sm.pose('pistol_aim');
      await scene(g, async () => {
        neo.place('door_out');
        shot(g, [0.7, 1.7, 0.5], [1.4, 1.65, 0.5], { fov: 30, dur: 1.5, push: 0.2 }); g.music('none'); await hold(g, 1.3);
        neo.anim('open_door'); g.sfx('door_open'); g.prop('door303').to({ state: 1 }, 0.5);
        shot(g, [4.3, 1.75, 1.1], neo.eye, { fov: 40 }); await hold(g, 0.9);
        on(g, sm, [0.3, 0, 1.2], { fov: 32 }); await hold(g, 0.8);
        neo.emote('surprise'); on(g, neo, [0.1, 0, 0.9], { fov: 30, dur: 2, push: 0.1 }); await hold(g, 1.4);
        // the shot, and the casing falling
        fire(g, sm, neo, { blood: true, shell: true }); g.flash(0.25); g.shake(0.5); neo.anim('hit_shot'); neo.effect('blood', 0.8);
        g.slowmo(0.3, 0, { now: true });
        const c = { pos: sm.at(0.3, 1.4, 0.4), dir: [1, 0.3, 0.2], s: 0.03, trail: 0 }; F.rounds = [c]; let vy = 0.6;
        const off = g.every(dt => { vy -= 9.8 * dt; c.pos = [c.pos[0], Math.max(0.01, c.pos[1] + vy * dt), c.pos[2] + 0.5 * dt]; if (c.pos[1] <= 0.01 && vy < -0.5) { vy = -vy * 0.4; g.sfx('shell'); } c.dir = [Math.cos(g.time * 20), Math.sin(g.time * 20), 0.3]; });
        g.cam.drive(cam => { cam.pos = [c.pos[0] - 0.25, Math.max(0.06, c.pos[1] * 0.8), c.pos[2] + 0.25]; cam.look = [...c.pos]; cam.fov = 35; });
        await g.wait(q(g, 2.6), true); g.slowmo(1); off(); F.rounds = [];
        on(g, neo, [0.2, -0.1, 1.1], { fov: 32 }); neo.emote('pain'); neo.anim('look_hands'); await hold(g, 1.6);
        shot(g, neo.at(0, 1.65, 0.1), neo.at(0.1, 1.1, 0.45), { fov: 50 }); g.post.damage = 0.8; g.sfx('heartbeat', { rate: 0.7 }); await hold(g, 1.8);
        await g.fadeOut(q(g, 0.6));
      }, { keep: true });
    } },
  ],
};
