import lines from './lines/go-go-away.js';
import { chapter, chaseCam, stand, pin, idle, prop, breakables, toss, wobble, bonk, good, chat, hush, shot, move, frame, line, scene, intro, fix, unfix, beat, go, act, extra, trail, end, take, pick, exit, facing, local, yawTo, mix3, dist2, clamp, lerp, linear, N, S, E, W } from './lib/kit.js';
import { hit, timing, micro, charge, stance, activity } from './lib/games.js';
import { tell } from './lib/party.js';

const OCC = { variant: 'occupied' }, CAM = { cam: { dist: 5.6 } };
const say = (g, id, o) => tell(g, id, o?.kind || 'medium', o);

// Shrek and company. Donkey is in Puss's body (`cat`) and Puss in Donkey's (`ass`).
function gang(g, at, o = {}) {
  const w = g.where(at), y = w.yaw || 0, L = (r, f) => [...g.world.spot(local(w.pos, y, r, 0, f), 0.4), y];
  const sh = o.hero === false ? g.spawn('shrek', at) : g.hero('shrek', at, CAM);
  const cat = g.spawn('puss', 'puss:swapped', L(-1.6, -0.8), { data: { voice: 'donkey' } });
  const ass = g.spawn('donkey', 'donkey:swapped', L(1.9, -1.2), { data: { voice: 'puss' } });
  const art = g.spawn('artie', L(0.4, -2.4));
  const G = { sh, cat, ass, art, pals: [cat, ass, art] };
  G.follow = (on = true) => G.pals.forEach((a, i) => a.follow(on ? sh : null, { gap: 2.4 + i * 0.5, side: i % 2 ? 1 : -1 }));
  G.put = (list) => [sh, cat, ass, art].forEach((a, i) => { if (list[i]) { a.follow(null); a.place(list[i]); } });
  if (o.follow !== false) G.follow();
  return G;
}
// Pinocchio on strings inside the booth.
function puppet(g, open = true) {
  const p = g.spawn('pinocchio', 'pinocchio:strings', [8.75, 1.18, -40, W], { mode: 'fixed', base: 'puppet_dance', scale: 0.95 });
  const cur = g.prop('curtain'); cur.set({ state: open ? 0 : 1 });
  const set = async (o, d = 0.6) => { g.sfx('curtain'); if (o) { g.music('showtune', { level: 0.3 }); g.sfx('tada', { vol: 0.4 }); } else g.music('none', { fade: 0.3 }); await cur.to({ state: o ? 0 : 1 }, g.dur(d, 0.1)); };
  return { p, cur, set };
}
const BOOTH = { sh: [6.6, 0, -40.9, 1.25], cat: [6.2, 0, -38.6, 1.9], ass: [4.6, 0, -38.2, 2.0], art: [4.8, 0, -41.8, 1.2] };
const atBooth = G => G.put([BOOTH.sh, BOOTH.cat, BOOTH.ass, BOOTH.art]);
const onPuppet = (g, d = 2.0) => move(g, [8.75 - d, 1.95, -39.55], [8.75 - d * 0.9, 1.95, -39.6], [8.75, 1.9, -40], 4, { fov: 40 });
const onShrekB = g => shot(g, [7.9, 2.1, -38.9], g.actor('shrek'), { fov: 50 });
const boothWide = g => shot(g, [2.6, 2.4, -36.2], [7, 1.5, -40.2], { fov: 50 });

// A joyriding witch in a runaway carriage.
function joyride(g, id = 'joy') {
  const car = prop(g, id, 'c-carriage', [0, 0, 60, N], { size: [2, 3, 4], data: { color: '#3a1a4a' } });
  const w = g.spawn(id === 'joy' ? 'witch1' : id + 'w', 'witch:hag', [0, 0, 60], { name: 'Witch' });
  w.attach(car, [0, 1.45, 1.6], { base: 'cheer' });
  const w2 = g.spawn(id + 'w2', 'witch:crone', [0, 0, 60]); w2.attach(car, [0, 2.6, 0], { base: 'cheer' });
  const horse = g.spawn(id + 'h', 'horse:black', [0, 0, 60], { mode: 'fixed', base: 'run' });
  const sync = v => { horse.pos = local(car.pos, car.rot[1], 0, 0, 3.8); horse.pos[1] = 0; horse.yaw = car.rot[1]; horse.speed = v; };
  const drive = (from, to, dur) => { car.rot[1] = car.yaw = yawTo(from, to); g.sfx('gallop', { pos: from }); g.sfx('carriage', { pos: from }); return g.tween(dur, (u, raw) => { car.pos = mix3(from, to, u); car.rot[2] = Math.sin(raw * 9) * 0.12; sync(dist2(from, to) / dur); }, linear); };
  return { car, w, w2, horse, drive, sync, remove() { [w, w2, horse].forEach(a => a.remove()); car.remove(); } };
}

// Villains loitering about town.
function loiterers(g) {
  const L = [['pirate', [-8, 0, -12]], ['witch:crone', [8.5, 0, -18]], ['dwarf:evil', [-8, 0, 2]], ['pirate:burly', [11, 0, 22]], ['witch', [-11, 0, 18]], ['dwarf:evil', [8, 0, 32]]].map(([c, p], i) => g.spawn('loit' + i, c, facing(p, [0, 0, p[2]]), { base: ['dance', 'laugh_loop', 'idle', 'cheer', 'dance_silly', 'sit_floor'][i], seed: i + 4 }));
  return L;
}
function guards(g, c, yaw, n = 6) {
  const out = [];
  for (let i = 0; i < n; i++) { const row = i < 3 ? 0 : 1, k = i % 3; out.push(g.spawn('guard' + (i + 1), 'knight:evil', [...local(c, yaw, (k - 1) * 1.7 + row * 0.8, 0, -row * 1.8), yaw], { held: i % 2 ? 'halberd' : 'sword', name: 'Guard', seed: i + 1 })); }
  // guard1 in the middle of the front row
  [out[0].pos, out[1].pos] = [out[1].pos, out[0].pos];
  return out;
}

export default chapter({
  id: 'go-go-away', lines, cast: ['shrek', 'puss:swapped', 'donkey:swapped', 'artie', 'pinocchio:strings', 'witch:hag', 'witch:crone', 'dwarf:evil', 'redhood', 'knight:evil', 'horse:black', 'pirate', 'pirate:burly'],
  beats: [
    { id: 'arrive', title: 'Go Go Away', film: [3458, 3471], set: 'rodeo', stage: OCC, async run(g) {
      const G = gang(g, [0, 0, -67, S]), { sh, cat, ass, art } = G;
      g.music('mischief', { level: 0.4 });
      await intro(g, 'intro.1', { pos: [3.5, 2.5, -66], look: [7.4, 2.6, -60], to: { pos: [1.5, 3.5, -69], look: [2, 5, -50] }, fov: 50 });
      await g.scene(async () => { cat.place([-1.5, 0, -66, 0.4]); shot(g, [-0.8, 0.8, -64.2], cat, { fov: 42 }); cat.anim('stumble'); await line(g, 'arrive.1'); });
      // Donkey hobbles behind in borrowed boots.
      cat.follow(sh, { gap: 2.2, side: -1, speed: 3 }); cat.pose('stagger_walk');
      trail(g, [[0, 0, -64], [0, 0, -50]], 7);
      extra(g, [6, 0, -61.5], 'Straighten the welcome sign', () => { sh.anim('shove'); g.sfx('knock'); g.toast('Still says "Go Go Away". Rude.'); });
      let ouch = 1; const limp = g.every(dt => { if (cat.speed > 0.5 && (ouch -= dt) <= 0) { ouch = g.rand.range(1, 1.8); g.sfx('squeak', { vol: 0.4, rate: 0.7 }); cat.boing(-0.5); } });
      await go(g, [0, 0, -48], 'Head through the town gate', { r: 3 });
      limp(); cat.pose('idle');
      const J = joyride(g), dw = g.spawn('dwarf1', 'dwarf:evil', [6, 0, -32, W], { name: 'Evil Dwarf' }), hood = g.spawn('redhood', [8.5, 0, -30, W], { visible: false });
      await g.scene(async () => {
        G.put([[0, 0, -46, S], [-1.6, 0, -46.8, S], [2, 0, -47, S], [3.2, 0, -48, S]]);
        move(g, [-3, 5, -48], [2, 3.5, -42], [0, 3, 0], 3.5, { fov: 55, aperture: 0 }); await beat(g, 2.6);
        frame(g, sh, 'close', { angle: 0.3 }); await line(g, 'arrive.2');
        // the runaway carriage
        dw.walk([-3, 0, -32], { speed: 1.8, gait: 'stagger_walk' });
        const run = J.drive([-1, 0, 30], [-1, 0, -60], g.dur(4, 0.5));
        g.cam.drive(c => { c.pos = local(J.car.pos, J.car.rot[1], -2.5, 3.4, 6); c.look = local(J.car.pos, J.car.rot[1], 0, 2.4, 1); c.fov = 55; });
        await line(g, 'arrive.3');
        shot(g, [-3.5, 1.8, -39], [0.5, 1.2, -32], { fov: 55 });
        await g.until(() => J.car.pos[2] < -27, 3);
        dw.stop(); g.leap(dw, [2.5, 0, -32.5], 0.6, { arc: 1, spin: 1, clip: 'launched' }); g.sfx('whoosh_heavy');
        G.put([[4.5, 0, -46, S], [3.4, 0, -46.8, S], [5.5, 0, -48, S], [4, 0, -49, S]]);
        await run; J.remove(); g.sfx('crash', { delay: 0.3 }); g.sfx('explosion', { delay: 0.9, vol: 0.7 }); g.shake(0.4);
        dw.place([2.5, 0, -32.5, N]); dw.pitch = 0;
        shot(g, [1.8, 1.2, -35.2], dw, { fov: 42 }); await line(g, 'arrive.4', null, { anim: 'fist_pump' });
        // ...and a pickpocket
        hood.show(true); hood.place([4.5, 0, -31, -2.2]);
        shot(g, [0.5, 1.5, -35.5], [2.8, 0.9, -32], { fov: 45 });
        await hood.run([3.1, 0, -31.9], { speed: 5, timeout: 1 });
        toss(g, 'c-purse', dw.chest, hood.chest, 0.3, { arc: 0.3 }); g.sfx('coins', { vol: 0.5 });
        exit(g, hood, [8, 0, -22], { speed: 7 }); dw.walk([-5, 0, -33], { speed: 1.2, gait: 'stagger_walk' }); await beat(g, 1);
      });
      hood.remove(); dw.remove();
      G.put([[0, 0, -46, S], [-1.6, 0, -46.8, S], [2, 0, -47, S], [3.2, 0, -48, S]]); G.follow();
      g.cam.follow({ ...CAM.cam, snap: true });
    } },

    { id: 'street', title: 'Trashed', film: [3471, 3474], set: 'rodeo', stage: OCC, async run(g) {
      const G = gang(g, [0, 0, -45, S]), { sh } = G;
      loiterers(g); g.music('villain_comic', { level: 0.5 });
      g.secret('alley', [-19, 0, -40.5]);
      trail(g, [[0, 0, -42], [-2, 0, -32], [1, 0, -22]], 5);
      breakables(g, [[-3.5, 0, -38], [4, 0, -33], [-3, 0, -22], [3.5, 0, -14]], ['crate', 'barrel']);
      extra(g, [6.2, 0, -20], 'Check the royal mail', () => { g.sfx('paper'); g.toast('Nothing but overdue hex bills.'); });
      await go(g, [0, 0, -24], 'Search the wrecked street for anyone you know', { r: 4 });
      // Dodge the joyriders.
      await g.scene(async () => {
        G.put([[0, 0, -22, S], [-8, 0, -18, E], [8.3, 0, -17, W], [-8.2, 0, -16.5, E]]);
        shot(g, [0, 2.5, -27], [0, 2, 10], { fov: 50 }); g.sfx('gallop'); g.sfx('neigh'); sh.anim('startle'); await beat(g, 1.2);
      });
      const sp = g.aspect < 1 ? 2.5 : 3.6;
      fix(g, [0, 4.2, -29.5], [0, 1.2, -14], { fov: 58, keep: [[-sp - 0.6, 1, -22], [sp + 0.6, 1, -22]], swing: false });
      await dodgeCarts(g, sh, -22, sp);
      unfix(g); G.follow();
      // Looters.
      const loot = [[-3, 0, -10], [3, 0, -6], [0, 0, -2]].map((p, i) => prop(g, 'loot' + i, 'c-loot', p, { size: [1.2, 1, 1] }));
      await go(g, [0, 0, -14], 'See who is looting the shops', { r: 4 });
      await g.brawl({ text: 'Run the looters out of town', waves: [{ foes: [{ type: 'dwarf', at: [[-3, 0, -8], [3, 0, -5]], n: 2 }, { type: 'pirate', at: [0, 0, -2] }] }, { text: 'Reinforcements!', foes: [{ type: 'witch', at: [-4, 0, 4] }, { type: 'pirate', at: [4, 0, 4] }, { type: 'dwarf', at: [0, 0, 6] }] }], allies: ['donkey', 'puss', 'artie'], music: 'brawl' });
      g.kit('explore'); loot.forEach(l => l.remove()); G.follow();
      g.music('showtune', { level: 0.25 });
      // A burning wheel rolls past toward the puppet booth.
      puppet(g);
      await g.scene(async () => {
        sh.place([0, 0, -16, N]); G.put([null, [-1.8, 0, -15, N], [2, 0, -15, N], [3.2, 0, -14, N]]);
        const wh = prop(g, 'wheel', 'c-firewheel', [3, 0.6, -8, N]), fire = g.emit('fire', { at: wh, scale: 0.8 });
        g.cam.drive(c => { c.pos = [wh.pos[0] - 4, 1.6, wh.pos[2] - 3]; c.look = [wh.pos[0] + 1, 1, wh.pos[2] - 2]; c.fov = 55; });
        g.sfx('fire_whoosh');
        await g.tween(g.dur(3, 0.3), u => { wh.pos = [lerp(3, 5.5, u), 0.6, lerp(-10, -48, u)]; wh.rot[0] = u * 60; }, linear);
        fire.stop(); wh.remove();
        shot(g, [4.5, 2, -38.5], [8.7, 1.8, -40], { fov: 45 }); await beat(g, 1);
        frame(g, sh, 'close', { angle: 0.3 }); await line(g, 'puppet.1');
      });
      G.follow();
      trail(g, [[1, 0, -20], [4, 0, -30], [6, 0, -38]], 5);
      await go(g, [6.3, 0, -40], 'Hurry over to Pinocchio', { r: 2.2 });
    } },

    { id: 'puppet', title: 'Five Coins a Show', film: [3474, 3518], set: 'rodeo', stage: OCC, async run(g) {
      const G = gang(g, BOOTH.sh, { follow: false }), { sh, cat, ass, art } = G; atBooth(G);
      const P = puppet(g); g.music('showtune', { level: 0.3 }); g.control('none');
      await g.scene(async () => {
        onPuppet(g); await line(g, 'puppet.2', null, { to: sh });
        onShrekB(g); await line(g, 'puppet.3', null, { to: P.p });
        onPuppet(g, 1.8); const d = g.lineDur(g.lineDef('puppet.4'));
        g.after(Math.max(0, d - 0.7), () => P.set(false, 0.7));
        await line(g, 'puppet.4', null, { to: sh });
        P.cur.set({ state: 1 }); g.music('none');
      });
      fix(g, [5.2, 2.3, -37.8], [8.2, 1.6, -40.2], { fov: 50, tall: 1 });
      await micro(g, { verb: 'Bang!', text: 'Bang on the puppet booth', kind: 'mash', n: 10, button: 'Bang', sfx: 'knock', onStep() { sh.anim('jab', { dur: 0.25 }); wobble(g, P.cur, 0.03, 0.2); } });
      await g.scene(async () => {
        onShrekB(g); await line(g, 'puppet.5', null, { anim: 'tantrum' });
        move(g, [7.2, 0.9, -40.3], [7.5, 0.75, -40.4], [8.22, 0.68, -40.42], 2, { fov: 40, fit: 0.6 }); g.sfx('cash', { vol: 0.5 }); await beat(g, 1.6);
        sh.turn(ass); await say(g, 'money.1', { to: ass });
        await say(g, 'money.2', { to: sh });
      });
      // Shake out the boot as Donkey.
      take(g, cat, { control: 'none' });
      const boot = prop(g, 'boot', 'c-boot', cat.at(0, 0.45, 0.3), { scale: 1.3 }); boot.rot[0] = Math.PI;
      fix(g, cat.at(0.8, 0.9, 1.8), cat.at(0, 0.45, 0.2), { fov: 45, tall: 1 });
      await micro(g, { verb: 'Shake!', text: 'Something is rattling in that boot. Shake it out!', kind: 'alt', n: 8, label: 'Shake left and right', sfx: 'coins', hint: 'Shake {move} left and right', dur: 8, onStep(g, v, sd) { boot.pos = cat.at(sd * 0.12, 0.75, 0.3); boot.rot[2] = sd * 0.4; cat.boing(0.3); } });
      boot.remove();
      const purse = prop(g, 'purse', 'c-purse', cat.at(0, 0, 0.6), { scale: 1.3 }); g.sfx('coins'); g.fx('coins', { pos: purse.pos });
      take(g, sh, { ...CAM, control: 'none' });
      await g.scene(async () => {
        await say(g, 'money.3', { anim: 'cheer_once' });
        purse.remove(); toss(g, 'c-purse', cat.chest, sh.chest, 0.5, { arc: 1 });
        await say(g, 'money.4', { to: sh });
      });
      sh.place(BOOTH.sh);
      fix(g, [6.9, 1.2, -39.6], [8.22, 0.7, -40.42], { fov: 45, fit: 0.7 });
      await g.game('mash', { text: 'Feed five coins into the slot', label: 'Insert coin', count: 5, sfx: 'coin', quiet: true, onStep() { g.fx('sparkle', { pos: [8.2, 0.75, -40.42], scale: 0.4 }); } });
      await g.scene(async () => {
        g.sfx('cash'); onPuppet(g, 2); await P.set(true);
        onShrekB(g); await line(g, 'again.1', null, { to: P.p });
      });
      // Keep the mechanism running long enough to hear the answer.
      fix(g, [6.4, 2.1, -39.0], [8.6, 1.8, -40], { fov: 48, tall: 1 });
      chat(g, 'again.2');
      await g.game('balance', { text: 'Hold the curtain open while Pinocchio talks!', label: 'Curtain', dur: 5, quiet: true, onTick(g, s) { P.cur.state = s.ok ? Math.max(0, P.cur.state - 0.03) : Math.min(0.7, P.cur.state + 0.02); } });
      await hush(g, 8);
      await g.scene(async () => {
        onPuppet(g, 1.6); await P.set(false, 0.4);
        onShrekB(g); await line(g, 'again.3', null, { anim: 'reach' });
        const hand = prop(g, 'hand', 'c-puppethand', [8.3, 1.2, -40, -2.6], { scale: 1.6 });
        shot(g, [7.3, 1.5, -39.2], [8.2, 1.3, -39.9], { fov: 40 });
        await hand.to({ pos: [8.0, 1.25, -39.8] }, g.dur(0.5, 0.1)); g.sfx('squeaky', { vol: 0.5 }); await beat(g, 1);
      });
    } },

    { id: 'poster', title: 'Farewell Performance', film: [3518, 3549], set: 'rodeo', stage: OCC, async run(g) {
      const G = gang(g, [6.5, 0, -39, 0.8]), { sh, cat, ass, art } = G;
      puppet(g, false); g.music('mischief', { level: 0.3 });
      await act(g, [8.3, 0, -36], 'Read the poster', 'See what Pinocchio is pointing at');
      await g.scene(async () => {
        G.put([[6.6, 0, -38.4, 0.9], [8.6, 0, -34.2, 2.4], [6.8, 0, -33.6, 2.4], [6.2, 0, -36, E]]);
        move(g, [7.2, 1.9, -36], [7.7, 1.9, -36], [9.95, 1.9, -36], 4, { fov: 45, aperture: 0.1, fit: 1.1 });
        await g.say('poster.1');
        shot(g, [8.6, 1.5, -36], [9.95, 1.5, -36], { fov: 40, aperture: 0.1, fit: 1.0 }); await g.say('poster.2');
        G.put([[7.4, 0, -37.4, -0.7], [6.8, 0, -35.6, -2.2], [5.0, 0, -34.6, 2.6], [8.6, 0, -35.2, -1.8]]);
        shot(g, [5.9, 0.75, -36.4], cat.at(0, 0.55, 0), { fov: 45 }); await line(g, 'poster.3', null, { to: sh, anim: 'cheer_once' });
        shot(g, [5.8, 2.0, -36.2], sh, { fov: 42 }); await line(g, 'poster.4', null, { to: cat });
      });
      // Ambushed.
      const gd = guards(g, [3, 0, -18], N);
      g.music('showdown', { level: 0.6 });
      await g.scene(async () => {
        shot(g, [4, 1.8, -24], [3, 1.6, -18], { fov: 50 }); gd.forEach(a => a.anim('draw')); g.sfx('sword_draw');
        await line(g, 'guards.1', null, { anim: 'point' });
      });
      // Back off slowly as the guards advance.
      standoff(G, gd); [sh, ...G.pals, ...gd].forEach(a => { a.pos[2] += 6; });
      pin(sh); sh.pose('hands_up');
      chaseCam(g, () => [[sh.pos[0] - 3.2, 3.3, sh.pos[2] - 5], [sh.pos[0] - 0.6, 1.2, sh.pos[2] + 3], 55], { blend: 0 });
      await activity(g, 'backpedal', { text: 'Back away slowly from the guards', hint: 'Hold {move} back to retreat. Keep your hands where they can see them' }, {
        touch: ['attack'], tap: true, labels: { attack: 'Back off' }, state: { d: 0, push: 0, gauges: [{ label: 'Retreat', v: 0 }] },
        update(s, dt, g, i) {
          if (hit(i)) s.push = 0.4; s.push -= dt;
          const v = (Math.abs(i.my) > 0.3 || Math.abs(i.mx) > 0.3 || s.push > 0 || (g.opts.autoMash && i.down.attack)) ? 2.2 : 0.25, st = Math.min(6 - s.d, v * dt); s.d += st;
          [sh, ...G.pals, ...gd].forEach(a => { a.pos[2] -= st; a.speed = v; a.moveDir = [0, 0, -1]; });
          s.gauges[0].v = s.d / 6; if (s.d >= 6) return { score: 1 };
        },
        bot(s, i) { i.my = -1; },
        end() { stand(sh); [sh, ...G.pals, ...gd].forEach(a => { a.speed = 0; }); },
      });
      await g.scene(async () => {
        await g.fadeOut(0.2); standoff(G, gd); ass.place([4.2, 0, -34.5, S]); g.fadeIn(0.3);
        overUs(g); await beat(g, 0.8);
        ass.turn(2.2, true); shot(g, [6.3, 1.6, -35.4], ass, { fov: 45 }); await line(g, 'guards.2', null, { to: sh });
      });
      standoff(G, gd); ass.place([4.2, 0, -34.5, S]);
      take(g, ass, { control: 'none' });
      fix(g, [4.8, 2.3, -31.8], [4.2, 1.2, -34.3], { fov: 45, tall: 1 });
      await charge(g, { text: 'Unleash the irresistible kitten eyes', label: 'Maximum cuteness', button: 'Pout', sec: 1.6, hint: 'Hold {attack} to widen those eyes. Release in the green', onCharge(g, v) { ass.effect('bigeyes', v); ass.emote('pleading', v); } });
      await g.scene(async () => {
        ass.effect('bigeyes', 1); ass.emote('pleading'); g.music('none'); g.sfx('harp');
        move(g, [4.2, 2.2, -32.4], [4.2, 1.9, -32.8], ass.eye, 3, { fov: 38 }); g.fx('sparkle', { pos: ass.eye }); await beat(g, 1.8);
        onGuards(g); gd.forEach(a => { a.pose('idle'); a.emote('love'); }); g.sfx('aww', { vol: 0.6 }); await beat(g, 1.2);
        g.sfx('record_scratch'); gd.forEach(a => { a.emote('disgust'); a.anim('recoil'); });
        shot(g, gd[1].at(-0.7, 1.7, 2), gd[1], { fov: 40 }); await line(g, 'guards.3', null, { anim: 'point' });
        ass.effect('bigeyes', 0); ass.emote('fear'); g.music('showdown', { level: 0.5 });
        onUs(g); ass.run([3, 0, -39.5], { speed: 7 }); await beat(g, 1);
      });
      take(g, sh, CAM);
    } },

    { id: 'bluff', title: 'Do You Know Who This Is?', film: [3549, 3588], set: 'rodeo', stage: OCC, async run(g) {
      const G = gang(g, [5.5, 0, -37, S], { follow: false }), { sh, cat, ass, art } = G;
      const gd = guards(g, [4.5, 0, -31], N); gd.forEach(a => a.pose('fight_idle')); standoff(G, gd);
      g.music('showdown', { level: 0.4 }); g.control('none');
      let cred = 0; const meter = () => g.meter('Star power', cred / 5);
      const win = () => { cred++; meter(); gd.forEach(a => { a.emote(cred > 3 ? 'fear' : 'confused'); if (cred === 3) a.pose('idle'); }); g.rand.pick(gd).anim(cred > 3 ? 'recoil' : 'look_around'); };
      const flop = async () => { g.rand.pick(gd).anim('taunt'); art.anim('facepalm'); g.toast('The guards tighten their grip.'); await beat(g, 0.8); };
      const onS = (d = 2.6) => shot(g, sh.at(-0.6, 1.95, d), sh.at(0, 1.8, 0), { fov: 42 });
      const onA = () => shot(g, art.at(0.5, 1.65, 2.1), art.at(0, 1.5, 0), { fov: 42 });
      const ask = async (prompt, opts) => { onUs(g); meter(); await pick(g, prompt, opts.map(o => (o.good ? { ...o, then: () => win() } : { ...o, then: flop }))); };

      await g.scene(async () => {
        art.look([10, 1.8, -36]); shot(g, art.at(0.3, 1.65, 1.4), art, { fov: 38 }); g.fx('idea', { pos: art.top }); g.sfx('chime'); await beat(g, 1); art.look(null);
        g.music('mischief', { level: 0.5 });
        onA(); await line(g, 'bluff.1', null, { to: gd[0] });
        onGuards(g); gd.forEach(a => a.emote('confused')); await beat(g, 0.8);
      });
      await ask('Artie has a plan. Play along!', [
        { text: 'Roar and charge the guards.' },
        { line: 'bluff.2', good: true },
        { text: '"Who, me? Never heard of Shrek."' }]);
      await g.scene(async () => {
        art.place([6.4, 0, -34.6, -0.3]);
        const pst = prop(g, 'pst', 'c-showposter', art.at(0.42, 0.95, 0.35), { scale: 0.42, yaw: art.yaw }); art.ik.handR = art.at(0.24, 1.25, 0.33); g.sfx('rip');
        shot(g, art.at(0.2, 1.5, 2.6), art.at(0.25, 1.35, 0), { fov: 45, keep: [art, art.at(0.5, 1.15, 0.35)], swing: false }); await line(g, 'bluff.3', null, { to: gd[0] });
        pst.remove(); art.ik = {};
      });
      // Diva tantrum, part one.
      fix(g, sh.at(-1, 2.2, 3.6), sh.at(0, 1.6, 0), { fov: 48, tall: 1 });
      await timing(g, { text: 'Throw a proper diva tantrum', rounds: 2, label: 'Outrage', button: 'Huff', onStep(g, i, ok) { sh.anim(ok ? ['stomp', 'hair_flip'][i] : 'shrug'); if (ok) g.fx('anger', { pos: sh.top }); } });
      await g.scene(async () => { onS(); await line(g, 'bluff.4', null, { anim: 'tantrum' }); win(); onA(); await line(g, 'bluff.5', null, { to: gd[0] }); });
      await ask('What does a star demand in his dressing room?', [
        { text: '"A bucket of swamp water will do."' },
        { text: '"Nothing. We\'re very low maintenance."' },
        { text: 'Let Donkey handle the catering.', good: true }]);
      await g.scene(async () => {
        cat.place([4.4, 0, -33.8, S]);
        move(g, cat.at(0.5, 0.6, 1.9), cat.at(0.3, 0.6, 1.5), cat.at(0, 0.55, 0), 6, { fov: 45 }); cat.pose('talk_excited'); await line(g, 'bluff.6', null, { to: gd[0] }); cat.pose('idle'); cat.place([4.0, 0, -36.6, 0.1]);
      });
      fix(g, sh.at(-1, 2.2, 3.6), sh.at(0, 1.6, 0), { fov: 48, tall: 1 });
      await g.game('mash', { text: 'Lose it completely!', label: 'Lose it', count: 14, sfx: 'grunt', anim: 'tantrum', quiet: true, onStep(g, i) { if (i % 4 === 0) { g.fx('anger', { pos: sh.top }); g.shake(0.2); } } });
      await g.scene(async () => {
        onS(2); await line(g, 'bluff.7', null, { anim: 'roar' }); win(); g.fx('roar', { pos: sh.eye, dir: [0, 0, 1] }); g.shake(0.5);
        gd.forEach(a => { a.pose('idle_nervous'); a.anim('recoil'); });
        shot(g, gd[0].at(-0.7, 1.7, 2), gd[0], { fov: 40 }); await line(g, 'bluff.8', null, { to: sh });
      });
      await ask('How does a star make an exit?', [
        { text: 'Apologise for the misunderstanding.' },
        { text: 'Sweep past them without a second glance.', good: true },
        { text: 'Ask the guards for directions.' }]);
      g.meter(null);
      gd.forEach((a, i) => { a.hold(null); a.walk([i % 2 ? 8.5 : -1.5, 0, -32 + Math.floor(i / 2) * 1.5, i % 2 ? W : E], { speed: 3.5 }); });
      g.control('walk'); g.cam.follow({ ...CAM.cam, snap: true }); G.follow(); g.music('triumph', { level: 0.5 });
      stance(g, 'strut');
      chat(g, 'bluff.9');
      trail(g, [[4, 0, -33], [2, 0, -26], [0, 0, -18]], 6);
      await go(g, [0, 0, -16], 'Strut off toward the castle like the star you are', { r: 4 });
      await scene(g, async () => {
        gd.forEach((a, i) => { a.place([2 + (i % 3) * 1.4, 0, -31 - Math.floor(i / 3) * 1.5, 0]); a.emote('confused'); a.anim(i % 2 ? 'shrug' : 'scratch'); });
        shot(g, [4, 1.8, -26.5], [3.4, 1.5, -31.5], { fov: 48 }); await beat(g, 1.6);
        move(g, [sh.pos[0] + 1, 2.6, sh.pos[2] - 7], [sh.pos[0] + 0.5, 4.5, sh.pos[2] - 10], [0, 8, 60], 3, { fov: 55, aperture: 0 });
        [sh, ...G.pals].forEach(a => { a.follow(null); a.walk([a.pos[0], 0, a.pos[2] + 15], { speed: 2.5 }); });
        await beat(g, 2.2); await end(g);
      });
    } },
  ],
});

// Cornered beside the poster wall: the gang faces uptown (+Z), the guards face them.
function standoff(G, gd) {
  G.put([[5.5, 0, -37, -0.1], [4.0, 0, -36.6, 0.1], [3.0, 0, -38.6, 0.2], [7.0, 0, -36.0, -0.4]]);
  gd.forEach((a, i) => { const row = i < 3 ? 0 : 1, k = [0, -1, 1][i % 3]; a.place([4.8 + k * 1.7 + row * 0.8, 0, -31 + row * 1.8, N]); });
}
const onGuards = g => shot(g, [4.2, 1.9, -35.2], [4.8, 1.6, -31], { fov: 52 });
const onUs = g => shot(g, [3.6, 2.0, -32.6], [5.4, 1.4, -37], { fov: 52 });
const overUs = g => shot(g, [3.5, 3.2, -42], [4.8, 1.4, -31], { fov: 55 });

// Sidestep runaway carriages thundering down the street.
function dodgeCarts(g, sh, z, sp = 3.6) {
  const n = g.quick ? 2 : 7, lanesX = [-sp, 0, sp], hitR = sp * 0.47;
  sh.place([0, 0, z, S]); pin(sh);
  const carts = [];
  return activity(g, 'carts', { text: 'Dodge the joyriding witches!', hint: 'Move with {move} to get out of the red lanes' }, {
    touch: [], state: { x: 0, made: 0, next: 0.8, hits: 0, ok: 0 },
    update(s, dt, g, i) {
      const vx = -i.mx * 9; // camera looks toward +Z, so screen right is -X
      s.x = clamp(s.x + vx * dt, -sp - 1, sp + 1); sh.pos[0] = s.x; sh.speed = Math.abs(vx) * 0.6; sh.moveDir = [Math.sign(vx), 0, 0];
      if (s.made < n && (s.next -= dt) <= 0) {
        s.next = [1.9, 1.5, 1.25][g.difficulty] ?? 1.5;
        const near = lanesX.reduce((a, b) => (Math.abs(b - s.x) < Math.abs(a - s.x) ? b : a)), x = s.made % 2 ? g.rand.pick(lanesX) : near;
        const c = prop(g, 'rc' + s.made, 'c-carriage', [x, 0, z + 40, N], { size: [2, 3, 4], data: { color: ['#3a1a4a', '#5a1a2a', '#1a3a2a'][s.made % 3] } });
        const r = prop(g, 'rw' + s.made, 'c-flywitch', [x, 3.1, z + 40, N], { data: { i: s.made } });
        const m = prop(g, 'rm' + s.made, 'c-warn', [x, 0.05, z], { scale: 1.6 });
        carts.push({ c, r, m, x, d: 40 }); s.made++; g.sfx('gallop', { vol: 0.6 });
      }
      for (const k of carts) {
        k.d -= dt * 22 * ([0.8, 1, 1.15][g.difficulty] ?? 1); k.c.pos[2] = k.r.pos[2] = z + k.d; k.c.rot[2] = Math.sin(k.d * 0.5) * 0.1;
        if (!k.done && k.d < 1.5) { k.done = true; k.m.remove(); if (Math.abs(k.x - s.x) < hitR) { s.hits++; bonk(g, sh, { clip: 'hit_heavy', shake: 0.5 }); } else { s.ok++; g.score(20, 'dodge'); g.sfx('whoosh_heavy', { vol: 0.6 }); } }
        if (k.d < -12) { k.gone = true; k.c.remove(); k.r.remove(); }
      }
      for (let j = carts.length - 1; j >= 0; j--) if (carts[j].gone) carts.splice(j, 1);
      g.counter('Dodged', s.ok, n);
      if (s.made >= n && carts.every(k => k.done)) return { score: clamp(s.ok / n, 0.3, 1) };
    },
    bot(s, i) { const danger = x => carts.some(k => !k.done && Math.abs(k.x - x) < hitR * 1.15); if (danger(s.goal ?? s.x) || s.goal === undefined) s.goal = lanesX.filter(x => !danger(x)).sort((a, b) => Math.abs(a - s.x) - Math.abs(b - s.x))[0] ?? 0; i.mx = -clamp((s.goal - s.x) * 2, -1, 1); },
    end() { for (const k of carts) { k.c.remove(); k.r.remove(); k.m.remove(); } stand(sh); sh.speed = 0; },
  });
}
