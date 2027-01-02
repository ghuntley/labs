import lines from './lines/arrival.js';
import { chapter, golden, npc, P, at, up, prop, say, chat, bark, banter, line, converse, face, glide, cut, secret, vehicle, travel, crowd, T, N, S, E, W, lerp, mix, clamp, damp } from './lib/kit.js';
import { drive, game } from './lib/games.js';
import { route } from './lib/geo.js';
import { C, mark } from './lib/hud.js';

const road = (z0, z1) => route([[0, 0, z0], [0, 0, (z0 + z1) / 2], [0, 0, z1]], 2);
function party(g, where) {
  const v = vehicle(g, 'cart', 'onion', where);
  const sh = g.hero('shrek', where, { kit: 'rider' }); sh.ride(v, 'a'); sh.show(false);
  const fi = npc(g, 'fiona', v.pos); fi.ride(v, 'b'); fi.show(false);
  const d = npc(g, 'donkey', v.pos); d.ride(v, 'back', { pose: 'idle' });
  return { v, sh, fi, d };
}
const CITY = { ...T.cart, cruiseMps: 9, boostMps: 13, camBackM: 11, camUpM: 5 };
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
  const keeper = npc(g, 'keeper', 'servant', [6, 0, 14, W], { name: 'Dove Keeper' });
  prop(g, 'cage', 'dovecage', [6.8, 0, 15.5], { size: [1, 1.4, 1] });
  const cr = [crowd(g, 'e', 160, { kind: 'town', area: [4.5, -14, 16, 22], mood, face: [0, 0, 4] }), crowd(g, 'w', 160, { kind: 'town', area: [-16, -14, -4.5, 22], mood, face: [0, 0, 4] })];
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
  g.side(async () => { await g.talk(list, { cam: false, look: false }); done = true; });
  g.cam.drive((cam, dt, rdt) => {
    const want = [lead.pos[0] * 0.3 + (o.camX ?? 1.6) * side, lead.pos[1] + 2.1, z + dir * 5.5];
    cam.pos = rdt && o.init ? mix(cam.pos, want, 1 - Math.exp(-6 * rdt)) : want; o.init = true; cam.look = [0, lead.pos[1] + 1.5, z]; cam.fov = 42;
  });
  await game(g, { kind: 'stroll', buttons: ['act'], labels: { act: o.label || 'Smile' }, quick: 99,
    state: { text: o.text || 'Keep walking with {move}. {act} for a brave smile', x: 0, lag: 0, smile: 0, gauges: [{ label: 'Composure', v: 0.6, color: C.gold }] },
    update: (s, dt, g, i) => {
      const moving = i.y > 0.2 || s.lag > 1.5;
      const adv = Math.min(Math.abs(z1 - z), speed * dt * (i.y > 0.2 ? 1.15 : 0.85)); z += dir * adv;
      s.lag = i.y > 0.2 ? Math.max(0, s.lag - dt) : s.lag + dt * 0.5;
      // Camera faces the couple, so screen right is the couple's left.
      s.x = clamp(s.x - i.x * dt * 1.5, -0.6, 0.6);
      const wob = Math.sin(s.t * 1.1) * 0.5; off = damp(off, wob, 2, dt);
      lead.pos = [side * 0.8 + s.x * side * 0.6, ground(z), z + dir * -Math.min(0.8, s.lag * 0.4)]; lead.yaw = yaw; lead.speed = moving ? 1.4 : 0.8;
      mate.pos = [-side * 0.8 + off * 0.3, ground(z), z]; mate.yaw = yaw; mate.speed = 1.4;
      s.smile -= dt;
      if ((i.take('act') || i.take('use')) && s.smile <= 0) { s.smile = 1.5; lead.emote(o.face || 'grin'); lead.play(o.move || 'wave', { upper: true }); g.score(20); g.sound('ui_ok', { vol: 0.3 }); s.gauges[0].v = clamp(s.gauges[0].v + 0.15); g.after(1.2, () => lead.emote('neutral')); }
      s.gauges[0].v = clamp(s.gauges[0].v + (i.y > 0.2 ? 0.03 : -0.05) * dt, 0.1, 1);
      if (s.t > 6) s.text = '';
      if (done) return { won: true, score: s.gauges[0].v };
    },
    bot: (s, i) => { i.y = 1; if (s.smile <= -1) i.tap('act'); },
    end: () => { lead.speed = mate.speed = 0; mate.mode = 'ground'; } });
}

export default chapter({ id: 'arrival', lines, stages: ['city', 'palace-front'], cast: ['shrek', 'fiona', 'donkey', 'harold', 'lillian', 'herald:announcer', 'guard', 'guard:traffic', 'servant', 'townswoman', 'dove', 'horse:white', 'horse:brown', 'dwarf:driver'], fx: ['doves', 'feathers'],
  scenes: [
    { id: 'gate', title: 'The Kingdom Ahead', film: [672, 683], stage: 'city', variant: 'day', async run(g) {
      const { v, d } = party(g, [0, 0, 195, N]); g.music('kingdom'); golden(g);
      await g.cinema(async () => {
        travel(g, v, [[0, 0, 180], [0, 0, 165]], 5);
        g.cam.shot({ pos: [3, 3, 200], look: [0, 4, 170], fov: 45, dur: 5, to: { pos: [14, 48, 225], look: [10, 30, -150] } });
        await g.wait(1); await say(g, 'gate.1'); await g.wait(0.5);
      });
      const R = road(v.pos[2], 112);
      await drive(g, v, { route: R, tune: CITY, half: 5, noJump: true, text: 'Drive into Far Far Away', boostLabel: 'Giddy up', botBoost: false });
    } },

    { id: 'cruise', title: 'The Boulevard', film: [683, 715], stage: 'city', variant: 'day', async run(g) {
      const { v, d } = party(g, [2, 0, 112, N]); g.music('kingdom', { level: 0.7 }); golden(g);
      folk(g, 30, 115, 40);
      const R = route([[2.5, 0, 112], [2.5, 0, 70], [2.5, 0, 32]], 2), B = banter(g);
      traffic(g, v, 2);
      // A valet stand off to the side hides a secret.
      g.coins([R.side(40, 2.6)], { kind: 'star', value: 5, lift: 1.3, onGet: () => { g.secret('Pumpkin valet'); B('secret.1'); } }); g.pickups.at(-1).hidden = true;
      prop(g, 'valet', 'sign', [7.6, 0, 74, -2], { size: [1.4, 2, 0.2], data: { text: 'VALET', sub: 'PUMPKINS ONLY' } });
      let n = 0;
      await drive(g, v, { route: R, tune: { ...CITY, cruiseMps: 6.5, boostMps: 10 }, half: 3.6, noJump: true, text: 'Cruise the boulevard. Steer around parked carts', boostLabel: 'Giddy up', botBoost: false,
        blocks: [[22, -1.5, 'high'], [55, 1.2, 'high']], makeBlock: (k, p, yaw) => prop(g, 'c' + n++, 'crate', [...p, yaw], { size: [1.6, 1.4, 1.6] }),
        marks: [[5, () => B('cruise.1')], [30, () => B('cruise.2')], [58, () => B('cruise.3')]] });
      await B.done(4);
      const cop = npc(g, 'guard', 'guard:traffic', [1, 0, 24, S]);
      const limo = prop(g, 'limo', 'limo', [40, 0, 18, W], { size: [2.2, 2.6, 12] });
      const pull = [-0.6, 0.6].map((s, i) => g.spawn('limoh' + i, 'horse:white', limo.at(s, 0, 7.4), { mode: 'fixed', solid: false }));
      g.every(() => pull.forEach((h, i) => { h.pos = limo.at(i ? 0.6 : -0.6, 0, 7.4); h.yaw = limo.yaw; h.speed = limo.speed; }));
      await g.cinema(async () => {
        g.cam.frame(cop, 'medium', { angle: 0.3 }); g.sound('whistle'); cop.play('point'); await say(g, 'halt.1'); g.sound('carriage_stop');
      });
      g.cam.shot({ pos: [6, 6, 40], look: [0, 1.5, 18], fov: 50, blend: 0.5 });
      limo.drive([[-60, 0, 18]], 14);
      await g.wait(3); chat(g, ['halt.2']);
      await g.timing({ action: 'act', label: 'Gawk at the limo', window: 3, retry: false });
      d.play('cheer'); await g.until(() => limo.pos[0] < -12, 8);
      cop.walk([7.5, 0, 27]);
    } },

    { id: 'parade', title: 'An Adoring Crowd', film: [715, 746], stage: 'city', variant: 'day', async run(g) {
      const { v, d } = party(g, [0, 0, 30, N]); g.music('kingdom', { level: 0.9 }); golden(g);
      const fans = [0, 1, 2].map(i => npc(g, 'fan' + i, 'townswoman', [9.5, 0, 8 + i * 1.3, W]));
      await g.cinema(async () => {
        g.cam.shot({ pos: [5, 1.8, 6], look: fans[0], fov: 40 }); fans[0].play('point'); await say(g, 'crowd.1', { actor: 'fan0' });
        g.sound('crowd_cheer');
      });
      const cr = folk(g, -115, 10, 70, 'cheer');
      const tail = crowd(g, 'tail', 40, { kind: 'town', area: [-5, 0, 5, 14], mood: 'cheer', follow: 'cart', back: 15 });
      fans.forEach(f => f.remove());
      const R = road(30, -112), B = banter(g);
      g.coins([R.side(70, -3.5)], { kind: 'star', value: 5, lift: 1.3, onGet: () => { g.secret('Fashion police'); B('secret.2'); } }); g.pickups.at(-1).hidden = true;
      let waves = 0, cool = 0;
      const gauges = [{ label: 'Adoring fans', v: 0.2, color: C.pink }];
      await drive(g, v, { route: R, tune: { ...CITY, cruiseMps: 8 }, half: 5, gauges, text: 'Lead the parade! {act} to wave at your fans', noJump: true, actionLabel: 'Wave', boostLabel: 'Giddy up', botBoost: false,
        marks: [[10, () => B('crowd.2')], [80, () => B('crowd.3')]],
        action: () => { if (cool > 0) return; cool = 1; waves++; gauges[0].v = clamp(0.2 + waves * 0.12); g.sound('crowd_cheer', { vol: 0.5 }); g.fx('confetti', { pos: up(v.pos, 3) }); g.fx('petals', { pos: v.at(waves % 2 ? 5 : -5, 3, 2) }); g.score(30); d.play('cheer'); },
        update: (s, dt, i) => { cool -= dt; if (g.auto && cool <= -1) i.tap('act'); } });
      void cr; void tail;
      await B.done(4);
      await g.cinema(async () => { travel(g, v, [[0, 0, -136]], 6); await g.cam.shot({ pos: [2, 6, v.pos[2] + 12], look: [0, 8, -160], fov: 50, dur: 3, to: { pos: [4, 14, v.pos[2] + 16], look: [30, 55, -320] } }); });
      await g.fadeOut(0.4);
    } },

    { id: 'palace', title: 'The Palace', film: [746, 787], stage: 'palace-front', variant: 'day', async run(g) {
      const { v } = party(g, [14, 0, 70, -2.8]); const Q = square(g); g.music('kingdom', { level: 1 }); golden(g);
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
      void Q;
    } },

    { id: 'reveal', title: 'Here We Go', film: [787, 822], stage: 'palace-front', variant: 'day', async run(g) {
      const v = vehicle(g, 'cart', 'onion', [0, 0, 28, W]), Q = square(g); golden(g); g.music('tension', { level: 0.5 });
      const sh = g.hero('shrek', [0.8, 0, 25.5, N], { control: 'none' }), fi = npc(g, 'fiona', [-0.8, 0, 25.5, N]), d = npc(g, 'donkey', [2.6, 0, 26, N]);
      for (const a of [sh, fi, d]) a.show(false);
      await g.cinema(async () => {
        g.cam.shot({ pos: [1.5, 2, 22], look: [0, 2, 28], fov: 40 }); await say(g, 'ready.1');
        await line(g, 'ready.2', 'close'); await line(g, 'ready.3', 'close'); await line(g, 'ready.4', 'close');
      });
      g.cam.shot({ pos: [0, 2, 18], look: [0, 1.8, 27], fov: 45 });
      await g.use(null, 'Step out of the carriage');
      await g.cinema(async () => {
        g.sound('door_open'); for (const a of [sh, fi, d]) a.show(true);
        g.prop('cage').set({ state: 1 }); g.fx('doves', { pos: [6.8, 1.5, 15.5], scale: 2 }); g.sound('wings'); g.music('triumph');
        sh.walk([0.8, 0, 22, N]); fi.walk([-0.8, 0, 22, N]); d.walk([2.8, 0, 23, N]);
        await g.cam.shot({ pos: [0, 3, 12], look: [0, 2, 24], fov: 50, dur: 2.2, to: { pos: [0, 2.4, 15] } });
        g.music('none', { fade: 0.05 }); g.sound('record_scratch'); g.sound('crowd_gasp'); g.ambience('none'); Q.mood('gasp');
        await g.cam.shot({ pos: [3, 3, 10], look: [12, 1.5, 6], fov: 45, dur: 1.2 });
        const dove = npc(g, 'dove', [-10, 6, -10], { mode: 'fly' });
        g.cam.shot({ pos: [-14, 6, -20], look: [-20, 7, -31], fov: 45 });
        await glide(g, dove, [-20, 7, -31.5], 0.9, { ease: 'linear' }); g.sound('bonk'); g.fx('feathers', { pos: dove.pos });
        await glide(g, dove, [-20, 0, -31.3], 0.9, { ease: 'in', face: false }); dove.remove();
        Q.k.emote('shock'); Q.q.emote('shock'); g.cam.frame(Q.k, 'two', { from: Q.q, side: 1 }); await g.wait(1.6);
        g.cam.shot({ pos: [0, 2, 16], look: [0.8, 1.6, 22], fov: 45 }); await g.wait(1.2);
        await line(g, 'park.1', 'medium', { from: sh });
        d.run([12, 0, 34]); await g.wait(1.2);
      });
      void v;
    } },

    { id: 'walk', title: 'The Long Walk', film: [822, 876], stage: 'palace-front', variant: 'quiet', async run(g) {
      vehicle(g, 'cart', 'onion', [0, 0, 28, W]); const Q = square(g, 'idle'); golden(g); g.music('awkward');
      const sh = g.hero('shrek', [0.8, 0, 20, N]), fi = npc(g, 'fiona', [-0.8, 0, 20, N]);
      for (let i = 0; i < 4; i++) npc(g, 'pf' + i, 'villager', [(i % 2 ? 1 : -1) * 3.6, 0, 14 - i * 4, i % 2 ? W : E], { held: { hand_r: i % 2 ? 'torch' : 'pitchfork' } });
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
          g.cam.frame(a, i < 3 ? 'medium' : 'close', { angle: 0.25, zoom: lerp(1.2, 0.85, u) });
          await g.say(seq[i], { gap: 0.05 });
        }
      });
    } },

    { id: 'meet', title: 'Meet the Parents', film: [876, 901], stage: 'palace-front', variant: 'quiet', async run(g) {
      vehicle(g, 'cart', 'onion', [0, 0, 28, W]); const Q = square(g, 'idle'); golden(g); g.music('awkward', { level: 0.3 });
      const sh = g.hero('shrek', [0.8, 0, 3, N], { kit: 'stroll' }), fi = npc(g, 'fiona', [-0.8, 0, 1.5, N]);
      Q.k.place([-0.8, 0, -2.5, S]); Q.q.place([0.8, 0, -2.5, S]);
      await g.reach([0.8, 0, 0.5], { text: 'Meet your in-laws', r: 1 });
      await g.cinema(async () => {
        sh.place([1, 0, 0.6, N]);
        g.cam.shot({ pos: [3.8, 2.6, 3.6], look: [0, 1.4, -1], fov: 50 });
        await fi.walk([0.4, 0, -1.5, N]); fi.play('hug'); Q.q.play('hug'); await g.wait(1.6);
        fi.place([-0.6, 0, 0.2, N]);
        await line(g, 'meet.1', 'medium', { from: Q.k });
        g.cam.frame(Q.k, 'close', { from: sh }); await g.wait(1);
      });
      g.cam.frame(sh, 'medium', { from: Q.k });
      await g.timing({ action: 'act', label: 'Say something charming', window: 3 });
      await g.cinema(async () => {
        sh.play('present'); await line(g, 'meet.2', 'medium', { from: Q.q });
        g.sound('sting_comic'); Q.k.emote('disgust'); Q.q.emote('surprise');
        g.cam.shot({ pos: [0.15, 1.8, 0.3], look: [0, 1.6, -2.5], fov: 45, dur: 2.5, to: { pos: [0.1, 1.75, -0.3] } }); await g.wait(2.5);
        await g.fadeOut(0.6);
      });
    } },
  ] });
