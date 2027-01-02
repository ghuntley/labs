// Chapter 24: Jailbreak.
import lines from './lines/jailbreak.js';
import * as K from './lib/kit.js';
import { L, N, S, E, W, HERO, STEED, npc, prop, say, line, scene, shot, push, glide, rel, two, up, P, mix, lerp, clamp, damp } from './lib/kit.js';
import { lower, noseRun, climb, fill, strike } from './lib/games.js';
import { CELL } from './stages/cell.js';
import { ISLE } from './stages/isle.js';

const SMALL = { kit: 'tiny', speed: 1.5, cam: { dist: 3.2, height: 0.5, pitch: -0.42 } };
const ROOF = CELL.h + 0.5;

function prisoners(g, hero) {
  const mk = (ref, at, o) => (hero === ref ? g.hero(ref, at, { ...o, control: 'none' }) : npc(g, ref, at, o));
  const s = mk(HERO, 'hang_c', { mode: 'fixed', pose: 'shackled' }), d = mk(STEED, 'hang_w', { mode: 'fixed', pose: 'shackled' }), p = mk('puss', 'hang_e', { mode: 'fixed', pose: 'shackled' });
  for (const a of [s, d, p]) { a.mode = 'fixed'; a.idle('shackled'); }
  d.data.chained = true;
  return { s, d, p, all: [s, d, p] };
}
function freed(g, hero = HERO) {
  g.prop('grate').show(false); g.prop('chains').set({ state: 1 }); g.prop('lockbox').set({ state: 1 });
  const mk = (ref, at) => (hero === ref ? g.hero(ref, at, { cam: { dist: 3.6 } }) : npc(g, ref, at));
  return { s: mk(HERO, 'floor_c'), d: mk(STEED, 'floor_w'), p: mk('puss', 'floor_e') };
}
const CELLCAM = { pos: [0.5, 3.2, 3.5], look: [0, 3.4, -4], fov: 55 };
const HANG = {
  shrek: [{ pos: [0.7, 3.9, -1.6], look: [0, 3.8, -4.1], fov: 36 }, { pos: [-0.8, 3.7, -1.2], look: [0, 3.6, -4.1], fov: 42 }],
  donkey: { pos: [-1.7, 4.3, -1.0], look: [-2.6, 4.1, -3.9], fov: 40 },
  puss: { pos: [1.75, 4.05, -2.6], look: [2.2, 3.95, -4.2], fov: 36 },
};
function roofGang(g, o = {}) {
  const at = (x, z) => [x, ROOF, z, K.yawTo([x, 0, z], [0, 0, 0])];
  const G = { pig: npc(g, 'pig', 'pig:horst', at(-2.3, 0.8)), pig2: npc(g, 'pig2', 'pig:dieter', at(-2.2, -1)), pig3: npc(g, 'pig3', 'pig:heim', at(2.3, -0.8)), wolf: npc(g, 'wolf', at(0.4, -2.8)), pinocchio: npc(g, 'pinocchio', at(2.2, 1.1)), mouse: npc(g, 'mouse', at(1.2, 2.1)) };
  G.gingy = o.hero ? g.hero('gingy', at(-0.6, 2.3), { ...SMALL, control: 'none' }) : npc(g, 'gingy', at(-0.6, 2.3));
  G.all = Object.values(G); return G;
}

export default {
  id: 'jailbreak', lines, stages: ['bal-cell', 'bal-isle'],
  cast: [HERO, STEED, 'puss', ...K.GANG_REFS, 'guard', 'guard:visor'],
  moves: ['shackled', 'hang', 'swing', 'balance', 'tiptoe', 'climb'], fx: ['explosion', 'smoke_puff', 'debris'],
  scenes: [
    { id: 'cell', title: 'Hanging Around', film: [4044, 4048], stage: 'bal-isle', async run(g) {
      g.music('tension', { level: 0.4 });
      await g.cinema(async () => {
        await glide(g, [34, 8, 92], [14, 14, 64], [0, 28, -15], [0, 32, -15], 4, { fov: 55 });
        await K.cutTo(g, 'bal-cell');
      });
      const { s, d, p } = prisoners(g, HERO);
      await g.cinema(async () => {
        d.idle('struggle'); push(g, CELLCAM.pos, CELLCAM.look, 4, 0.15, { fov: 55 }); g.sound('chain');
        await say(g, 'cell.1'); await line(g, 'cell.2', HANG.donkey);
      }, { keepCamera: true });
      shot(g, HANG.shrek[1].pos, HANG.shrek[1].look, { fov: 42 });
      await fill(g, { text: 'Hold {act} until you snap', label: 'Seethe', bar: 'Patience wearing thin', color: '#ff6a4a', rate: 0.7, sound: 'chain', tick: 'grunt', onStart: () => s.emote('angry') });
      await g.cinema(async () => {
        await line(g, 'cell.3', HANG.shrek[0]); d.idle('shackled'); g.sound('chain', { vol: 0.5 });
        await line(g, 'cell.4', HANG.puss);
        await g.fadeOut(0.4);
      });
    } },

    { id: 'sneak', title: 'The Rescue Party', film: [4048, 4062], stage: 'bal-isle', async run(g) {
      const gi = g.hero('gingy', [0, 0, 50, N], { ...SMALL, respawn: true });
      const crew = K.pals(g, gi, [['pig', 'pig:horst'], 'pinocchio', 'mouse', 'wolf']);
      crew.forEach((a, i) => { a.place([(i % 2 ? 1 : -1) * 1.3, 0, 51.5 + i * 0.9, N]); a.follow(gi, { gap: 4.2 + i * 0.9, side: (i % 2 ? 1 : -1) * 1.2, speed: 6 }); });
      g.music('heist', { level: 0.5 });
      await g.cinema(async () => { shot(g, [1.0, 0.7, 47], [0, 0.7, 52], { fov: 50 }); await say(g, 'sneak.1'); await line(g, 'sneak.2', 'medium'); await line(g, 'sneak.3', 'medium'); });
      K.coins(g, [[0, 0, 47], [0, 0, 28]], 10, { kind: 'gumdrop' });
      await g.reach('gate', { text: 'Cross the causeway to the prison', r: 2.5 });
      const stash = prop(g, 'stash', 'dynamite', [-12, 0, 3.6]);
      const B = K.banter(g); let warned = false;
      const offSp = g.on('spotted', () => { if (!warned) { warned = true; B('sneak.4', 'sneak.5'); } });
      K.coins(g, [[-2, 0, 22], [-8, 0, 17], [-6, 0, 10], [-11, 0, 6]], 3, { kind: 'gumdrop' });
      for (let tries = 0; ; tries++) {
        const r = await g.challenge('sneak', { to: 'stash', r: 1.6, text: 'Sneak to the guard hut and grab the explosives', noFail: tries > 0, failText: 'The guards spotted a suspicious biscuit!',
          watchers: [{ char: 'guard', at: 'p1', path: ['p2', 'p1'], range: 7, pause: 1.5 }, { char: 'guard:visor', at: 'p3', path: ['p4', [8, 0, 9]], range: 7, pause: 2 }, { char: 'guard', at: [-4, 0, 12, E], sweep: 1.2, range: 6 }],
          lights: [{ path: [[-10, 0, 20], [10, 0, 12]], r: 2.5, speed: 0.2 }],
          cover: [{ at: [-6, 0, 19.6], r: 1.3 }, { at: [-9, 0, 13.4], r: 1.3 }, { at: [-3, 0, 9.6], r: 1.3 }] });
        if (r.won || tries > 1) break;
        await say(g, 'sneak.4', { vo: true }); await K.dip(g, () => { gi.place('gate'); crew.forEach((a, i) => { a.place([i - 1.5, 0, 26]); }); });
      }
      offSp();
      await g.use(stash, 'Grab the explosives', { r: 2 });
      stash.show(false); crew[0].hold('dynamite'); g.sound('pickup'); K.win(g, 100);
      B('sneak.6'); g.intensity(0.8);
      K.coins(g, [[-8, 0, 6], [0, 0, 6], [10, 0, 6], [12, 0, -2]], 4, { kind: 'gumdrop' });
      await g.challenge('searchlights', { to: 'foot', r: 2.2, text: 'Reach the foot of the tower', noFail: true,
        lights: [{ path: [[-6, 0, 4], [-6, 0, 12]], r: 2.4, speed: 0.45 }, { path: [[4, 0, 12], [4, 0, 1]], r: 2.4, speed: 0.4, phase: 0.5 }] });
      const [nx, nz] = ISLE.net, topY = ISLE.roof;
      await g.cinema(async () => { gi.place([nx, 0, nz + 1.5, N]); crew[1].place([nx - 1.2, 0, nz + 2, N]); shot(g, [nx + 2, 0.6, nz + 6], [nx, 5, nz], { fov: 60 }); await say(g, 'climb.1'); await line(g, 'climb.2', 'close'); });
      // Scramble up the net. The climb runs in its own units, scaled down for small legs.
      g.setControl('none'); gi.mode = 'fixed'; gi.idle('climb');
      const H = 18, where = (x, y) => [nx + x * 0.5, (y / H) * topY, nz + 0.35];
      gi.pos = where(0, 0);
      g.cam.drive((cam, dt) => { const want = [nx + (gi.pos[0] - nx) * 0.6 + 0.4, gi.pos[1] + 0.5, nz + 3.6]; cam.pos = dt ? K.damp3(cam.pos, want, 6, dt) : want; cam.look = [cam.pos[0] - 0.4, gi.pos[1] + 0.6, nz]; cam.fov = 55; });
      await climb(g, { height: H, width: 3, speed: 0.8, text: 'Climb with {move} or hold {act}. Dodge the slop buckets!', bar: 'Up the tower', spill: 'rgba(150,130,70,0.7)',
        where, place: (x, y, mv) => { gi.pos = where(x, y); gi.yaw = N; gi.speed = mv ? 1 : 0; },
        onSpill: sp => g.fx('splash', { pos: [nx + sp.x * 0.5, gi.pos[1] + 1.5, nz + 0.5], color: '#8a7a50', scale: 1 }) });
      gi.idle('idle');
      await g.fadeOut(0.4);
    } },

    { id: 'grate', title: 'Fire in the Hole', film: [4062, 4084], stage: 'bal-cell', async run(g) {
      const { s, d, p } = prisoners(g), G = roofGang(g, { hero: true });
      g.music('sneak', { level: 0.5 });
      const UP = { pos: [0.3, 3, -1.5], look: [0, CELL.h, 0.3], fov: 40 };
      await g.cinema(async () => {
        shot(g, UP.pos, UP.look, { fov: 40 }); await say(g, 'cell.5');
        await line(g, 'cell.6', HANG.puss);
        for (const a of [s, d, p]) a.lookAt([0, CELL.h, 0]);
        await line(g, 'cell.7', HANG.shrek[1]);
      });
      g.setControl('free'); K.back(g, { dist: 3.4, pitch: -0.6 });
      const spots = [[1.9, 1.9], [-1.9, 1.9], [1.9, -1.9]].map(([x, z]) => [x, ROOF, z]);
      // Keep small feet out of the hatch until it blows.
      const lid = g.world.add({ min: [-1.7, CELL.h, -1.7], max: [1.7, ROOF, 1.7], hidden: true }); lid.def = { ...lid.def, off: true };
      const charges = [];
      await g.gather(Object.fromEntries(spots.map((at, i) => ['c' + i, { at, label: 'Plant charge', r: 0.9, run: async () => { G.gingy.play('put_down', { dur: 0.5 }); charges.push(prop(g, 'dyn' + i, 'dynamite', at, { scale: 0.7 })); g.sound('thud', { vol: 0.5 }); g.score(30); } }])), { text: 'Plant charges around the grate', counter: 'Charges' });
      await g.cinema(async () => {
        G.mouse.hold('match'); G.mouse.walk([0.6, ROOF, 1.2], { speed: 0.8, direct: true });
        shot(g, [1.8, ROOF + 0.6, 3.4], [0.8, ROOF + 0.1, 1.6], { fov: 40 }); await g.wait(1);
        g.world.remove(lid); say(g, 'grate.1'); g.sound('slide_whistle');
        shot(g, [1.5, 6, 2.5], [0.5, 6, 0.5], { fov: 60, track: G.mouse });
        await g.arc(G.mouse, [0.8, 0, 0.5], 1.6, { ease: 'in', land: true }); g.sound('thud', { vol: 0.4 }); G.mouse.hold(null); G.mouse.play('flattened');
        for (const a of [G.pig, G.pig2, G.pig3]) a.play('shake_head');
        G.pig.hold('match'); await line(g, 'grate.2', 'medium');
      }, { keepCamera: true });
      g.world.remove(lid);
      shot(g, [0, ROOF + 4, 4.5], [0, ROOF, 0], { fov: 55 });
      await strike(g, { text: 'Light the fuse! Press {act} in the zone', label: 'Light', bar: 'Fuse', strict: true, color: '#ff7030' });
      await g.cinema(async () => {
        g.sound('fuse'); const f = g.emit('sparks', { pos: up(spots[0], 0.3) });
        G.all.forEach(a => { if (a !== G.mouse) a.run(a.at(0, 0, -1.8)); });
        await g.wait(1.2); f.stop();
        shot(g, [2, 1.5, 3.5], [0, CELL.h, 0], { fov: 60 });
        K.boom(g, [0, CELL.h, 0], { scale: 2, sound: 'explosion_big', shake: 0.9 }); g.flash(0.7, [1, 0.8, 0.5]);
        g.fx('debris', { pos: [0, CELL.h - 1, 0], scale: 2 }); g.fx('smoke_puff', { pos: [0, CELL.h - 2, 0], scale: 4 });
        charges.forEach(c => c.remove()); g.prop('grate').show(false); G.pig.hold(null);
        await g.wait(1.8);
      });
    } },

    { id: 'descent', title: 'On a String', film: [4084, 4101], stage: 'bal-cell', async run(g) {
      const { s } = prisoners(g), G = roofGang(g); g.prop('grate').show(false);
      G.mouse.place([1.5, 0, 1.5]);
      const pin = G.pinocchio; K.take(g, pin, { control: 'none' }); pin.mode = 'fixed'; pin.idle('hang'); pin.hold('key');
      g.music('heist', { level: 0.6 });
      const top = CELL.h - 1, bot = 3.0, z = -1.2;
      const where = (x, dd) => [x, lerp(top, bot, dd), z];
      pin.place([...where(0, 0), S]);
      K.rope(g, 'strings', () => [pin.pos[0] * 0.3, ROOF + 1, z * 0.3], () => up(pin.pos, 0.8), { n: 3, spread: 0.15, width: 0.012 });
      await g.cinema(async () => { await line(g, 'lower2.1', 'medium'); shot(g, [1.5, top - 1, 2.5], pin, { fov: 45 }); await say(g, 'lower.1', { move: 'flip' }); });
      g.cam.drive((cam, dt) => { const want = [pin.pos[0] * 0.5, pin.pos[1] + 0.6, 4.6]; cam.pos = dt ? K.damp3(cam.pos, want, 8, dt) : want; cam.look = [pin.pos[0] * 0.5, pin.pos[1] - 0.6, z]; cam.fov = 60; });
      const B = K.banter(g);
      await lower(g, { depth: top - bot, span: 3, rows: 5, speed: 0.55, where, bar: 'Down the shaft',
        setup: (obs, stars) => { obs.forEach((b, i) => { b.p = prop(g, 'beam' + i, 'beam', up(where(b.x, b.d), 0.3), { size: [b.w * 2, 0.3, 0.3] }); K.rope(g, 'bc' + i, up(b.p.pos, 20), () => b.p.pos, { width: 0.03, color: '#555' }); });
          stars.forEach((st, i) => { st.p = prop(g, 'st' + i, 'gumdrop', up(where(st.x, st.d), 0.3), { scale: 0.12, data: { spin: true, color: ['#ff4060', '#40d070', '#ffa030'][i % 3] } }); }); },
        place: (x, dd, st) => { pin.pos = where(x, dd); pin.roll = -(st.vx || 0) * 0.08; pin.yaw = Math.sin(g.time) * 0.4; },
        onBump: (b, n) => { pin.play('hit'); g.fx('splinters', { pos: b.p.pos, scale: 0.5 }); if (n === 1) B('lower2.2'); },
        onStar: st => { st.p.show(false); g.fx('pickup', { pos: st.p.pos }); } });
      pin.roll = 0;
      await g.cinema(async () => {
        pin.play('flip'); await g.tween(0.8, u => { pin.yaw = u * 12.56; pin.roll = u * 0.5; }); pin.idle('struggle'); g.sound('boing');
        await line(g, 'lower.2', 'medium');
        G.gingy.mode = 'fixed'; G.gingy.place([pin.pos[0] * 0.3, ROOF, z * 0.3, S]);
        shot(g, [pin.pos[0] + 1.5, pin.pos[1] + 1, 2.5], pin, { fov: 55 });
        say(g, 'lower.3'); g.sound('slide_whistle', { rate: 1.3 });
        await g.arc(G.gingy, up(pin.pos, 0.9), 1.6, { stay: true, ease: 'in' });
        await g.until(() => !g.line, 2);
      });
    } },

    { id: 'lies', title: 'A Necessary Whopper', film: [4101, 4138], stage: 'bal-cell', async run(g) {
      const { s, d, p, all } = prisoners(g); g.prop('grate').show(false);
      // Pinocchio hangs west of the lock; his nose grows east toward it.
      const lock = P(g, 'lock'), len = 4.2, ny = lock[1] + 0.1, nz = -3.3;
      const pin = npc(g, 'pinocchio', [lock[0] - len - 0.15, ny - 0.72, nz, 0.6], { mode: 'fixed', pose: 'hang', data: { perch: true } });
      const gi = g.hero('gingy', up(pin.pos, 0.95), { mode: 'fixed', control: 'none' }); gi.mode = 'fixed'; gi.place([...pin.at(0.2, 0.61, 0.01), 0.9]);
      K.rope(g, 'strings', () => [pin.pos[0], ROOF + 1, -1], () => up(pin.pos, 0.8), { n: 3, spread: 0.15, width: 0.012 });
      const nose = prop(g, 'nose', 'nose', [pin.pos[0] + 0.12, ny, nz, E], { visible: false, data: { len: 0.1 } });
      let grown = 0; const grow = async m => { const a = grown; grown = m; pin.turn(E, true); gi.place([...pin.at(0.2, 0.61, 0.01), 0.8]); nose.show(); g.sound('door_creak', { rate: 1.7, vol: 0.6 }); g.sound('slide_whistle', { vol: 0.3, rate: 1 + m }); await g.tween(0.35, u => { nose.data.len = lerp(a, m, u); }, 'back'); };
      g.music('comedy', { level: 0.5 });
      const PINC = { pos: [pin.pos[0] + 1.0, ny + 0.2, nz + 1.7], look: [pin.pos[0] + 0.2, ny - 0.05, nz], fov: 40 };
      const A = { ...HANG, pinocchio: PINC, gingy: () => g.cam.shot({ pos: [gi.pos[0] + 0.3, gi.pos[1] + 0.28, gi.pos[2] + 0.7], look: up(gi.pos, 0.2), fov: 36, faces: [gi], kind: 'close' }) };
      await g.cinema(async () => { await scene(g, ['lie.1', 'lie.2', 'lie.3', 'lie.4', 1.2, 'lie.5'], A); });
      A.gingy(); await g.choose([{ text: 'Call his bluff' }, { text: 'Just stare at him' }], { prompt: 'His nose did not grow…' });
      await g.cinema(async () => {
        await scene(g, ['lie.6', () => grow(0.5), 'lie.7', 'lie.8', 'lie.9', () => grow(1)], A);
        A.gingy(); const i = await g.choose([{ line: 'opt.1', value: 0 }, { line: 'opt.2', value: 1 }], { prompt: 'Goad him into a bigger lie' });
        await line(g, 'optr.' + (i + 1), PINC); await grow(1.4);
      }, { keepCamera: true });
      pin.hold(null); pin.turn(E, true); gi.hold('key'); delete pin.data.perch;
      const x0 = pin.pos[0] + 0.12;
      await K.hop(g, gi, [x0 + 0.3, ny + 0.025, nz], { dur: 0.4, height: 0.3, stay: true });
      g.cam.drive((cam, dt) => { const want = [gi.pos[0] - 1.6, ny + 0.7, nz + 2.2]; cam.pos = dt ? K.damp3(cam.pos, want, 6, dt) : want; cam.look = [gi.pos[0] + 0.6, ny + 0.1, nz]; cam.fov = 55; });
      const B = K.banter(g), taunts = [['nose.1', 'nose.2'], ['nose.3', 'nose.4']];
      g.music('swashbuckle', { level: 0.6 });
      await noseRun(g, { len: len - 0.2, speed: 0.6, grow: 0.9, bar: 'To the lock',
        onTaunt: n => { gi.play('point', { dur: 0.5 }); const t = taunts[(n - 1) >> 1]; if (t && n % 2) B(t); },
        onSlip: () => gi.play('stumble', { dur: 0.6 }),
        place: (dd, len2, tilt, g, mv) => { nose.data.len = Math.max(grown, len2); gi.pos = [x0 + dd, ny + 0.025, nz + tilt * 0.05]; gi.yaw = E; gi.roll = tilt * 0.6; gi.speed = mv ? 0.8 : 0; gi.idle(mv ? 'idle' : 'balance'); } });
      gi.roll = 0; gi.speed = 0; gi.idle('idle'); await B.done(3);
      await g.cinema(async () => {
        await K.hop(g, gi, [lock[0], lock[1] + 0.5, lock[2] + 0.1], { dur: 0.4, height: 0.3, stay: true });
        gi.turn([lock[0] - 0.8, 0, lock[2] + 1.2], true); shot(g, [lock[0] - 0.8, lock[1] + 0.9, lock[2] + 1.6], up(lock, 0.4), { fov: 40 });
        await say(g, 'free.1'); g.sound('unlock'); g.prop('lockbox').set({ state: 1 }); gi.hold(null);
      }, { keepCamera: true });
      await g.timing({ label: 'Turn the key!', window: 1.8 });
      await g.cinema(async () => {
        g.sound('chain'); g.prop('chains').to({ state: 1 }, 0.5);
        shot(g, CELLCAM.pos, CELLCAM.look, { fov: 55 });
        const l = say(g, 'free.2');
        const drop = async (a, to, wait) => { await g.wait(wait); a.idle('idle'); delete a.data.chained; await g.arc(a, to, 0.45, { ease: 'in', land: true, face: false }); g.sound('body_fall', { at: a }); g.fx('land_dust', { pos: a.pos }); g.shake(0.3); a.play('knockdown', { dur: 0.6 }); };
        await g.all(drop(s, 'floor_c', 0.1), drop(p, 'floor_e', 0.5), drop(d, 'floor_w', 1.4)); await l;
        for (const a of all) a.play('get_up', { dur: 1 }); await g.wait(1);
      });
    } },

    { id: 'resolve', title: 'A Very Large Order', film: [4138, 4186], stage: 'bal-cell', async run(g) {
      const { s, d, p } = freed(g);
      const mouse = npc(g, 'mouse', p.pos, { visible: false });
      const gi = npc(g, 'gingy', 'sill', { mode: 'fixed' });
      g.music('mystery', { level: 0.3 });
      const offS = K.secret(g, 'scrawl', 'Read the scratches', 'Wish you were here', async () => { await K.note(g, 'Scratched in the wall', '"Wuz here. Escaped. Came back for my hat." — Rumpel', 3); await say(g, 'xcell.1'); }, { r: 1.5 });
      K.coinRing(g, [0, 0, 0.5], 2.5, 8);
      await g.reach('window', { text: 'Look out of the window', r: 1.4 });
      offS();
      await g.cinema(async () => {
        s.place([-0.8, 0, 5.2, S]); p.place([1.6, 0, 4.2, -0.5]); d.place([-2.6, 0, 3, 0.8]);
        await glide(g, [0, 2.2, 2.6], [0, 2.3, 5.6], [0, 2.5, 20], [0, 4, 60], 2.5, { fov: 45 });
        await say(g, 'mouse.1'); s.turn(p);
        await line(g, 'mouse.2', 'close', { from: p });
        g.cam.frame(p, 'medium', { from: s }); p.play('cough', { dur: 0.8 }); await g.wait(0.5);
        mouse.place(p.eye); mouse.show(); g.sound('splat'); await g.arc(mouse, p.at(0.3, 0, 1), 0.5, { height: 0.4, land: true }); mouse.effect('wet', 1); mouse.play('shake_off');
        await say(g, 'mouse.3', { move: 'shrug' });
      }, { keepCamera: true });
      g.cam.frame(s, 'close');
      await fill(g, { text: 'Hold {act} to find your resolve', label: 'Resolve', bar: 'Resolve', color: '#9cc93c', rate: 0.6, onStart: () => s.emote('focus') });
      g.music('heroic', { level: 0.6 });
      await g.cinema(async () => {
        K.face(s, d);
        await scene(g, ['resolve.1', 'resolve.2', 'resolve.3', () => { d.play('rear'); g.sound('whinny', { vol: 0.5 }); }, 'resolve.4'], { '*': ['medium', 'close', 'two'] });
        s.turn(p); await line(g, 'resolve.5', 'medium', { from: s });
        // Gingy on the sill, the palace glittering behind.
        const SILLC = { pos: [0.45, 1.3, 5.9], look: [0.47, 1.22, 6.9], fov: 40 };
        gi.turn(s, true);
        await scene(g, ['resolve.6'], { gingy: SILLC }, { look: false });
        g.music('none', { fade: 0.8 }); s.turn(gi); s.lookAt(gi); s.emote('sly');
        await push(g, s.at(0.3, 1.75, 1.6), s.eye, 2, 0.3, { fov: 32 });
        await line(g, 'resolve.7', SILLC);
      }, { keepCamera: true });
      await K.press(g, 'Share your brilliant idea');
      await g.cinema(async () => {
        g.music('scheme', { level: 0.6 });
        const SILLC = { pos: [0.45, 1.3, 5.9], look: [0.47, 1.22, 6.9], fov: 40 };
        await scene(g, ['resolve.8', 'resolve.9'], { gingy: SILLC, shrek: 'close' });
        push(g, s.at(0.2, 1.7, 1.5), s.eye, 4, 0.3, { fov: 32 }); await say(g, 'resolve.10');
        g.sound('thunder'); g.flash(0.5, [0.8, 0.85, 1]); await g.wait(0.6);
      });
    } },
  ],
};
