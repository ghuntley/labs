import lines from './lines/arrival.js';
import { chapter, golden, GOLDEN, npc, P, at, up, prop, say, chat, bark, banter, line, converse, face, glide, cut, secret, vehicle, travel, crowd, T, N, S, E, W, lerp, mix, clamp, damp, aim, fit, perch } from './lib/kit.js';
import { drive, game } from './lib/games.js';
import { route } from './lib/geo.js';
import { C, mark } from './lib/hud.js';

const road = (z0, z1) => route([[0, 0, z0], [0, 0, (z0 + z1) / 2], [0, 0, z1]], 2);
function party(g, where) {
  const v = vehicle(g, 'cart', 'onion', where);
  const sh = g.hero('shrek', where, { kit: 'rider' }); sh.ride(v, 'a'); sh.show(false);
  const fi = npc(g, 'fiona', v.pos); fi.ride(v, 'b'); fi.show(false);
  const d = perch(npc(g, 'donkey', v.pos), v);
  return { v, sh, fi, d };
}
// The sun rakes down the boulevard so both rows of shops catch some of it.
const TOWNLIGHT = { sun: { ...GOLDEN.sun, dir: [-0.38, 0.55, 0.75], keep: true }, exposure: 0.88, fog: { color: '#e8c8b0', density: 0.0013 } };
const COURTLIGHT = { sun: { color: '#ffd8a8', intensity: 4.2, dir: [-0.75, 0.5, 0.6] }, ambient: { color: '#a8b4e0', intensity: 0.45 }, fog: { color: '#d8c4c0', density: 0.0009 }, vol: 0.35, exposure: 0.92 };
const CITY = { ...T.cart, cruiseMps: 9, boostMps: 13, camBackM: 10, camUpM: 4.6 };
const folk = (g, z0, z1, n = 60, mood = 'walk') => [crowd(g, 'e', n, { kind: 'town', area: [8.6, z0, 11.5, z1], mood }), crowd(g, 'w', n, { kind: 'town', area: [-11.5, z0, -8.6, z1], mood })];

// Traffic coming the other way, purely scenic on the far lane.
function traffic(g, v, n = 3) {
  const cars = Array.from({ length: n }, (_, i) => prop(g, 'car' + i, 'coach', [-5.5, 0, v.pos[2] - 40 - i * 45, S], { size: [2, 2.6, 3.6], data: { v: i } }));
  const team = cars.map((c, i) => g.spawn('carh' + i, i % 2 ? 'horse:brown' : 'horse:white', c.at(0, 0, 3.4), { mode: 'fixed', solid: false }));
  return g.every(dt => { cars.forEach((c, i) => { c.pos = [c.pos[0], 0, c.pos[2] + 6 * dt]; c.speed = 6; if (c.pos[2] > v.pos[2] + 30) c.pos = [-5.5, 0, v.pos[2] - 110]; team[i].pos = c.at(0, 0, 3.4); team[i].yaw = c.yaw; team[i].speed = 6; }); });
}

function square(g, mood = 'cheer') {
  const k = npc(g, 'harold', 'king'), q = npc(g, 'lillian', 'queen'), h = npc(g, 'herald', 'herald:announcer', 'herald', { name: 'Royal Announcer' });
  npc(g, 'g1', 'guard', 'guard1', { held: { hand_r: 'halberd' } }); npc(g, 'g2', 'guard', 'guard2', { held: { hand_r: 'halberd' } });
  const keeper = npc(g, 'keeper', 'servant', [4.4, 0, 19.6, W], { name: 'Dove Keeper' });
  prop(g, 'cage', 'dovecage', [4.4, 0, 20.6], { size: [1, 1.4, 1] });
  const cr = [crowd(g, 'e', 200, { kind: 'town', area: [5.4, -14, 13, 22], mood, face: W, bias: [0, -1], more: 1.5 }), crowd(g, 'w', 200, { kind: 'town', area: [-13, -14, -5.4, 22], mood, face: E, bias: [0, 1], more: 1.5 })];
  return { k, q, h, keeper, mood: m => cr.forEach(c => { c.data.mood = m; }) };
}

// Walk a couple along the carpet while lines play. The pair advances with the dialogue; the player keeps pace.
async function stroll(g, lead, mate, z0, z1, list, o = {}) {
  const dir = Math.sign(z1 - z0), yaw = dir < 0 ? N : S, total = list.reduce((t, id) => t + (g.quick ? 0.1 : g.lineDur(g.lineDef(id)) + 0.25), 0);
  const side = dir < 0 ? 1 : -1;
  const ground = z => g.world.height(0, z);
  lead.place([side * 0.8, ground(z0), z0, yaw]); mate.place([-side * 0.8, ground(z0), z0, yaw]); mate.mode = 'fixed';
  let z = z0, done = false, off = 0;
  const speed = Math.abs(z1 - z0) / Math.max(total, 1);
  g.side(async () => { await g.talk(list, { cam: false }); done = true; });
  g.cam.drive((cam, dt, rdt) => {
    const h = lead.height, want = [lead.pos[0] * 0.3 + (o.camX ?? 1.2) * side, lead.pos[1] + h * 0.95, z + dir * 4.6];
    cam.pos = rdt && o.init ? mix(cam.pos, want, 1 - Math.exp(-6 * rdt)) : want; o.init = true; cam.look = [0, lead.pos[1] + h * 0.68, z]; cam.fov = fit(g, 40, 3.4, 4.7);
  });
  await game(g, { kind: 'stroll', buttons: ['act'], labels: { act: o.label || 'Smile' }, quick: 99,
    state: { text: o.text || 'Keep walking with {move}. {act} for a brave smile', x: 0, lag: 0, smile: 0, gauges: [{ label: 'Composure', v: 0.6, color: C.gold }] },
    update: (s, dt, g, i) => {
            const adv = Math.min(Math.abs(z1 - z), speed * dt * (i.y > 0.2 ? 1.15 : 0.85)); z += dir * adv;
      s.lag = i.y > 0.2 ? Math.max(0, s.lag - dt) : s.lag + dt * 0.5;
      // Camera faces the couple, so screen right is the couple's left.
      s.x = clamp(s.x - i.x * dt * 1.5, -0.6, 0.6);
      const wob = Math.sin(s.t * 1.1) * 0.5; off = damp(off, wob, 2, dt);
      lead.pos = [side * 0.8 + s.x * side * 0.6, ground(z), z + dir * -Math.min(0.8, s.lag * 0.4)]; lead.yaw = yaw; const pace = adv > 0 ? Math.max(0.7, adv / dt) : 0; lead.speed = pace;
      mate.pos = [-side * 0.8 + off * 0.3, ground(z), z]; mate.yaw = yaw; mate.speed = pace;
      s.smile -= dt;
      if ((i.take('act') || i.take('use')) && s.smile <= 0) { s.smile = 1.5; lead.emote(o.face || 'grin'); lead.play(o.move || 'wave', { upper: true }); g.score(20); g.sound('ui_ok', { vol: 0.3 }); s.gauges[0].v = clamp(s.gauges[0].v + 0.15); g.after(1.2, () => lead.emote('neutral')); }
      s.gauges[0].v = clamp(s.gauges[0].v + (i.y > 0.2 ? 0.03 : -0.05) * dt, 0.1, 1);
      if (s.t > 6) s.text = '';
      if (done) return { won: true, score: s.gauges[0].v };
    },
    bot: (s, i) => { i.y = 1; if (s.smile <= -1) i.tap('act'); },
    end: () => { lead.speed = mate.speed = 0; mate.mode = 'ground'; } });
}

export default chapter({ id: 'arrival', lines, stages: ['city', 'palace-front'], cast: ['shrek', 'fiona', 'donkey', 'harold', 'lillian', 'herald:announcer', 'guard', 'guard:traffic', 'servant', 'townswoman', 'townsman', 'dove', 'horse:white', 'horse:brown', 'dwarf:driver'], fx: ['doves', 'feathers'],
  scenes: [
    { id: 'gate', title: 'The Kingdom Ahead', film: [672, 683], stage: 'city', variant: 'day', async run(g) {
      const { v, d } = party(g, [0, 0, 195, N]); g.music('kingdom'); golden(g, TOWNLIGHT);
      await g.cinema(async () => {
        travel(g, v, [[0, 0, 180], [0, 0, 165]], 5);
        g.cam.drive(cam => { cam.pos = v.at(2.0, 2.9, -6.4); cam.look = v.at(0.1, 2.5, -2.0); cam.fov = fit(g, 45, 3.6, 4.8); });
        d.play('cheer'); await say(g, 'gate.1');
        await g.cam.shot({ pos: [...g.cam.pos], look: [...g.cam.look], fov: 45, dur: 3.5, to: { pos: [14, 48, 225], look: [10, 30, -150] } });
      });
      const R = road(v.pos[2], 112);
      await drive(g, v, { route: R, tune: CITY, half: 5, noJump: true, text: 'Drive into Far Far Away', boostLabel: 'Giddy up', botBoost: false });
    } },

    { id: 'cruise', title: 'The Boulevard', film: [683, 715], stage: 'city', variant: 'day', async run(g) {
      const { v, d } = party(g, [2, 0, 112, N]); g.music('kingdom', { level: 0.7 }); golden(g, TOWNLIGHT);
      folk(g, 30, 115, 40);
      const R = route([[2.5, 0, 112], [2.5, 0, 70], [2.5, 0, 32]], 2), B = banter(g);
      traffic(g, v, 2);
      // A valet stand off to the side hides a secret.
      g.coins([R.side(40, 2.6)], { kind: 'star', value: 5, lift: 1.3, onGet: () => { g.secret('Pumpkin valet'); B('secret.1'); } }); g.pickups.at(-1).hidden = true;
      prop(g, 'valet', 'sign', [7.6, 0, 74, -2], { size: [1.4, 2, 0.2], data: { text: 'VALET', sub: 'PUMPKINS ONLY' } });
      let n = 0;
      await drive(g, v, { route: R, tune: { ...CITY, cruiseMps: 6.5, boostMps: 10 }, half: 3.6, noJump: true, text: 'Cruise the boulevard. Steer around the crates', boostLabel: 'Giddy up', botBoost: false,
        blocks: [[22, -1.5, 'high'], [55, 1.2, 'high']], makeBlock: (k, p, yaw) => prop(g, 'c' + n++, 'crate', [...p, yaw], { size: [1.6, 1.4, 1.6] }),
        marks: [[5, () => B('cruise.1')], [30, () => B('cruise.2')], [58, () => B('cruise.3')]] });
      await B.done(4);
      const cop = npc(g, 'guard', 'guard:traffic', [0.5, 0, 23.5, 0.3]);
      const limo = prop(g, 'limo', 'limo', [40, 0, 18, W], { size: [2.2, 2.6, 12] });
      const pull = [-0.6, 0.6].map((s, i) => g.spawn('limoh' + i, 'horse:white', limo.at(s, 0, 7.8), { mode: 'fixed', solid: false }));
      g.every(() => pull.forEach((h, i) => { h.pos = limo.at(i ? 0.6 : -0.6, 0, 7.8); h.yaw = limo.yaw; h.speed = limo.speed; }));
      await g.cinema(async () => {
        g.cam.frame(cop, 'medium', { angle: -0.3 }); g.sound('whistle'); cop.play('point'); await say(g, 'halt.1'); g.sound('carriage_stop');
      });
      g.cam.shot({ pos: [-4, 5.2, 46], look: [1.5, 1.2, 22], fov: 54, blend: 0.5 });
      limo.set({ pos: [26, 0, 18] }); limo.drive([[-60, 0, 18]], 11);
      await g.wait(2.2); chat(g, ['halt.2']);
      await g.timing({ action: 'act', label: 'Gawk at the limo', window: 3, retry: false });
      d.play('cheer'); await g.until(() => limo.pos[0] < -12, 8);
      cop.walk([7.5, 0, 27]);
    } },

    { id: 'parade', title: 'An Adoring Crowd', film: [715, 746], stage: 'city', variant: 'day', async run(g) {
      const { v, d } = party(g, [0, 0, 30, N]); g.music('kingdom', { level: 0.9 }); golden(g, TOWNLIGHT);
      const fans = [0, 1, 2].map(i => npc(g, 'fan' + i, 'townswoman', [9.2 + (i % 2) * 0.6, 0, -9 - i * 1.2, -1.0]));
      await g.cinema(async () => {
        aim(g, fans, [5.4, 1.7, -7.6], { fov: 40, dur: 3 }); fans[0].play('point'); fans[1].play('gasp'); fans[2].play('cheer'); await say(g, 'crowd.1', { actor: 'fan0' });
        g.sound('crowd_cheer');
      });
      // Spectators crowd the kerbs just ahead of the carriage.
      for (const s of [1, -1]) crowd(g, s > 0 ? 'e' : 'w', 130, { kind: 'town', area: s > 0 ? [7.3, 0, 10.5, 70] : [-10.5, 0, -7.3, 70], mood: 'cheer', face: -s * E, bias: [0, -s], wrap: 'cart' });
      crowd(g, 'tail', 30, { kind: 'town', area: [-5, 0, 5, 12], mood: 'cheer', follow: 'cart', back: 16 });
      fans.forEach(f => f.remove());
      const R = road(30, -112), B = banter(g);
      g.coins([R.side(70, -3.5)], { kind: 'star', value: 5, lift: 1.3, onGet: () => { g.secret('Fashion police'); B('secret.2'); } }); g.pickups.at(-1).hidden = true;
      let waves = 0, cool = 0;
      const gauges = [{ label: 'Adoring fans', v: 0.2, color: C.pink }];
      await drive(g, v, { route: R, tune: { ...CITY, cruiseMps: 8, camFovDeg: 60 }, half: 4.5, gauges, text: 'Lead the parade! {act} to wave at your fans', noJump: true, actionLabel: 'Wave', boostLabel: 'Giddy up', botBoost: false,
        marks: [[10, () => B('crowd.2')], [80, () => B('crowd.3')]],
        action: () => { if (cool > 0) return; cool = 1; waves++; gauges[0].v = clamp(0.2 + waves * 0.12); g.sound('crowd_cheer', { vol: 0.5 }); g.fx('confetti', { pos: up(v.pos, 3) }); g.fx('petals', { pos: v.at(waves % 2 ? 5 : -5, 3, 2) }); g.score(30); d.play('wave'); },
        update: (s, dt, i) => { cool -= dt; if (g.auto && cool <= -1) i.tap('act'); } });
      await B.done(4);
      await g.cinema(async () => { travel(g, v, [[0, 0, -136]], 6); await g.cam.shot({ pos: [1, 6, v.pos[2] + 12], look: [0, 8, -160], fov: 50, dur: 3, to: { pos: [0, 20, v.pos[2] + 14], look: [30, 55, -320] } }); });
      await g.fadeOut(0.4);
    } },

    { id: 'palace', title: 'The Palace', film: [746, 787], stage: 'palace-front', variant: 'day', async run(g) {
      const { v } = party(g, [14, 0, 70, -2.8]); square(g); g.music('kingdom', { level: 1 }); golden(g, COURTLIGHT);
      await g.cinema(async () => {
        await g.cam.shot({ pos: [40, 30, 80], look: [0, 25, -40], fov: 45, dur: 4, to: { pos: [15, 16, 60], look: [0, 18, -40] } });
      });
      const R = route([[14, 0, 70], [12, 0, 50], [9, 0, 36], [4, 0, 29], [-2, 0, 28]], 1);
      await drive(g, v, { route: R, tune: { ...CITY, cruiseMps: 7, boostMps: 10 }, half: 3, noJump: true, text: 'Pull up at the red carpet', boostLabel: 'Giddy up', botBoost: false });
      v.set({ pos: [0, 0, 28], yaw: W });
      await g.cinema(async () => {
        g.cam.shot({ pos: [0, 2.5, 24], look: [0, 5, -28], fov: 40, dur: 5, to: { pos: [0, 4, 10] } });
        g.sound('fanfare'); await say(g, 'palace.1'); g.sound('crowd_cheer');
        await g.cam.shot({ pos: [20, 25, 30], look: [0, 0, 5], fov: 50, dur: 2.5, to: { pos: [16, 22, 26] } });
      });
    } },

    { id: 'reveal', title: 'Here We Go', film: [787, 822], stage: 'palace-front', variant: 'day', async run(g) {
      vehicle(g, 'cart', 'onion', [0, 0, 28, W]); const Q = square(g); golden(g, COURTLIGHT); g.music('tension', { level: 0.5 });
      const sh = g.hero('shrek', [0.8, 0, 25.5, N], { control: 'none' }), fi = npc(g, 'fiona', [-0.8, 0, 25.5, N]), d = npc(g, 'donkey', [2.6, 0, 26, N]);
      for (const a of [sh, fi, d]) a.show(false);
      await g.cinema(async () => {
        g.cam.shot({ pos: [1.5, 2, 22], look: [0, 1.9, 28], fov: 40, dur: 3, ease: 'linear', to: { pos: [1.2, 2, 23] } }); await say(g, 'ready.1');
        await line(g, 'ready.2', 'close', { angle: 0.3 }); await line(g, 'ready.3', 'close', { angle: -0.3 });
        const man = npc(g, 'man', 'townsman', [-4.8, 0, 12, 1.2]);
        await line(g, 'ready.4', 'close', { angle: -0.3 }); man.remove();
      });
      g.cam.shot({ pos: [0, 2, 18], look: [0, 1.8, 27], fov: 45 });
      await g.use(null, 'Step out of the carriage');
      await g.cinema(async () => {
        g.sound('door_open'); for (const a of [sh, fi, d]) a.show(true);
        Q.keeper.play('present'); g.prop('cage').set({ state: 1 }); g.fx('doves', { pos: [4.4, 1.3, 20.6], scale: 2 }); g.sound('wings'); g.music('triumph');
        sh.walk([0.8, 0, 22, N]); fi.walk([-0.8, 0, 22, N]); d.walk([2.6, 0, 23, N]);
        await g.cam.shot({ pos: [0.8, 3, 12], look: [1, 2, 24], fov: 50, dur: 2.2, to: { pos: [0.8, 2.4, 15] } });
        g.music('none', { fade: 0.05 }); g.sound('record_scratch'); g.sound('crowd_gasp'); g.ambience('none'); Q.mood('gasp');
        await g.cam.shot({ pos: [0.5, 2.2, 12], look: [9, 1.4, 8], fov: 45, dur: 1.2 });
        // Straight into the crest over the doors.
        const dove = npc(g, 'dove', [-3, 12.5, -22], { mode: 'fly', size: 2 });
        g.cam.shot({ pos: [3.5, 13.6, -25], look: [0, 13.8, -31.5], fov: 45 });
        await glide(g, dove, [0, 14.2, -31.2], 0.9, { ease: 'linear' }); g.sound('bonk'); g.fx('feathers', { pos: dove.pos });
        dove.roll = 2.6; await glide(g, dove, [0, 6, -31], 0.9, { ease: 'in', face: false }); dove.remove();
        Q.k.emote('shock'); Q.q.emote('shock'); aim(g, [Q.k, Q.q], [0, 4.7, -24.4], { fov: 40, dur: 1.6 }); await g.wait(1.6);
        sh.place([0.8, 0, 22, N]); fi.place([-0.8, 0, 22, N]); d.place([2.6, 0, 23, N]);
        aim(g, [fi, sh, d], [0.9, 1.9, 16.5], { fov: 42 }); await g.wait(1.2);
        d.place([3.4, 0, 22.4, N + 0.2]); d.lookAt(sh); aim(g, d, [3.0, 1.6, 20.0], { fov: 50, dur: 3 }); await say(g, 'park.1');
        d.run([12, 0, 34]); await g.wait(1.2);
      });
    } },

    { id: 'walk', title: 'The Long Walk', film: [822, 876], stage: 'palace-front', variant: 'quiet', async run(g) {
      vehicle(g, 'cart', 'onion', [0, 0, 28, W]); const Q = square(g, 'idle'); golden(g, COURTLIGHT); g.music('awkward');
      const sh = g.hero('shrek', [0.8, 0, 20, N]), fi = npc(g, 'fiona', [-0.8, 0, 20, N]);
      for (let i = 0; i < 4; i++) npc(g, 'pf' + i, 'villager', [(i % 2 ? 1 : -1) * 4.6, 0, 13 - i * 4, i % 2 ? W + 0.4 : E - 0.4], { held: { hand_r: i % 2 ? 'torch' : 'pitchfork' } });
      await stroll(g, sh, fi, 20, 14, g.group('walk1'), {});
      g.possess(Q.k);
      await stroll(g, Q.k, Q.q, -27, -17, g.group('walk2'), { text: 'Now walk as the king. {move} forward, {act} to keep a straight face', label: 'Compose', face: 'fear', move: 'cough' });
      g.possess(sh);
      await stroll(g, sh, fi, 14, 7, g.group('walk3'), { text: 'Keep walking past the pitchforks' });
      g.possess(Q.k);
      await stroll(g, Q.k, Q.q, -17, -11, g.group('walk4'), { text: 'No turning back, Your Majesty', label: 'Compose', face: 'fear', move: 'cough' });
      g.possess(sh);
      await g.cinema(async () => {
        const seq = [...g.group('walk5'), ...g.group('walk6')];
        for (let i = 0; i < seq.length; i++) {
          const u = i / seq.length, zs = lerp(7, 1.2, u), zk = lerp(-11, -3, u);
          sh.place([0.8, 0, zs, N]); fi.place([-0.8, 0, zs, N]); Q.k.place([-0.8, 0, zk, S]); Q.q.place([0.8, 0, zk, S]);
          const a = g.speaker(g.lineDef(seq[i]));
          g.cam.frame(a, i < 3 ? 'medium' : 'close', { angle: (a.pos[0] > 0) === (a.pos[2] > 0) ? -0.25 : 0.25, zoom: lerp(1.25, 1.12, u) });
          await g.say(seq[i], { gap: 0.05 });
        }
      });
    } },

    { id: 'meet', title: 'Meet the Parents', film: [876, 901], stage: 'palace-front', variant: 'quiet', async run(g) {
      vehicle(g, 'cart', 'onion', [0, 0, 28, W]); const Q = square(g, 'idle'); golden(g, COURTLIGHT); g.music('awkward', { level: 0.3 });
      const sh = g.hero('shrek', [0.8, 0, 3, N], { kit: 'stroll' }), fi = npc(g, 'fiona', [-0.8, 0, 1.5, N]);
      Q.k.place([-0.8, 0, -2.5, S]); Q.q.place([0.8, 0, -2.5, S]);
      await g.reach([0.8, 0, 0.5], { text: 'Meet your in-laws', r: 1 });
      await g.cinema(async () => {
        sh.place([1.4, 0, 1.8, N]);
        g.cam.shot({ pos: [4.4, 2.0, -2.4], look: [0.3, 1.4, -2.0], fov: fit(g, 46, 3.6, 4.1) });
        await fi.walk([0.8, 0, -1.5, N], { timeout: 3, speed: 2.6 }); fi.place([0.8, 0, -1.5, N]); fi.play('hug'); Q.q.play('hug'); await g.wait(1.8);
        fi.stopMove(); Q.q.stopMove(); fi.place([-0.9, 0, 0.4, N]); sh.place([1.4, 0, 1.6, N]); sh.turn(Q.k, true); Q.k.turn(sh, true);
        aim(g, fi, [-0.6, 1.8, -1.7], { fov: 44, dur: 3 }); fi.lookAt(Q.k); await say(g, 'meet.1');
        aim(g, Q.k, [0.2, 1.7, -0.6], { fov: 34, dur: 1 }); await g.wait(1);
      });
      aim(g, sh, [0.4, 1.9, -1.3], { fov: 46, drop: 0.16 });
      await g.timing({ action: 'act', label: 'Say something charming', window: 3 });
      await g.cinema(async () => {
        sh.turn(Q.q, true); sh.lookAt(Q.q); sh.play('present'); aim(g, sh, [0.7, 1.9, -1.3], { fov: 44, dur: 4 }); await say(g, 'meet.2');
        g.sound('sting_comic'); Q.k.emote('disgust'); Q.q.emote('surprise'); Q.k.turn(S, true);
        aim(g, [Q.k, Q.q], [0.1, 1.75, 0.6], { fov: 42, dur: 2.5, push: 0.12 }); await g.wait(2.5);
        await g.fadeOut(0.6);
      });
    } },
  ] });
