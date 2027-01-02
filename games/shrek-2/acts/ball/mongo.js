// Chapter 25: Mongo.
import lines from './lines/mongo.js';
import * as K from './lib/kit.js';
import { L, N, S, E, W, T, HERO, STEED, npc, prop, say, line, scene, shot, push, glide, rel, chase, two, up, P, mix, lerp, clamp, damp, flatDist } from './lib/kit.js';
import { temper, strike, fill, roam } from './lib/games.js';
import * as U from './lib/ui.js';
import { giant, smashables, GIANT } from './lib/giant.js';
import { BAKE, INSIDE } from './stages/bakery.js';

const CAFE = [21, 0, 20];

function bakers(g) {
  const s = g.hero(HERO, 'hall', { cam: { dist: 5 } });
  const mm = npc(g, 'muffinman', 'vat_e'), gi = npc(g, 'gingy', 'perch', { mode: 'fixed' });
  const crew = [npc(g, 'puss', [-5, 0, -20, 2.5], { pose: 'work' }), npc(g, 'pig', 'pig:horst', [6, 0, -19, -2.5], { pose: 'work' }), npc(g, 'pig2', 'pig:dieter', [7, 0, -17.5, -2], { pose: 'stir' }), npc(g, 'pinocchio', [-9, 0, -16, E], { pose: 'work' }), npc(g, 'wolf', [11, 0, -6.5, -2.4], { pose: 'arms_crossed' })];
  return { s, mm, gi, crew };
}
// The gang thundering ahead of the giant.
function vanguard(g, at) {
  const d = npc(g, STEED, at);
  const riders = K.mount(g, d, [['puss', 'saddle'], ['pinocchio', 'saddle2']]);
  const pack = [['pig', 'pig:horst'], ['pig2', 'pig:dieter'], ['pig3', 'pig:heim'], ['wolf', 'wolf']].map(([id, r], i) => npc(g, id, r, d.at((i - 1.5) * 1.6, 0, -4 - (i % 2))));
  return { d, riders, pack };
}

export default {
  id: 'mongo', lines, stages: ['bal-bakery', 'city'],
  cast: [HERO, STEED, 'puss', 'muffinman', 'mongo', ...K.GANG_REFS, 'townsman', 'townswoman', 'townsman:commoner', 'townswoman:commoner'],
  moves: ['stir', 'carry', 'stomp', 'roar', 'panic', 'strut'], fx: ['flour_puff', 'crumbs', 'lightning', 'shockwave', 'splinters'],
  scenes: [
    { id: 'door', title: 'Drury Lane', film: [4186, 4195], stage: 'bal-bakery', async run(g) {
      g.ambience('forest_dark'); g.music('scheme', { level: 0.4 });
      const s = g.hero(HERO, 'start', { kit: 'run' }), gi = npc(g, 'gingy', s.pos); gi.ride(s, 'shoulder_l');
      const [d, p] = K.pals(g, s, [STEED, 'puss']);
      await g.cinema(async () => { await glide(g, [-4.4, 2.4, 25], [-3.6, 2.2, 26.5], [-4.8, 2.8, 21], [-2.6, 3.6, 15], 3.5, { fov: 52 }); });
      K.coins(g, [[0, 0, 25], [0, 0, 11]], 7, { kind: 'muffin' });
      const offS = K.secret(g, [-7, 0, 12.5], 'Peek in the bread bin', 'Yesterday\'s specials', () => K.note(g, 'Day-old bin', 'Gingerbread seconds. One (1) slightly burnt cousin. Do not feed after midnight.'));
      await g.use('step', 'Knock', { text: 'Knock on the Muffin Man\'s door', r: 2 });
      offS();
      await g.cinema(async () => {
        s.place([-0.5, 0, 8.0, N]); d.leader = p.leader = null; d.place([-3.5, 0, 11, N]); p.place([2.5, 0, 10.5, N]); shot(g, [1.3, 1.7, 9.6], [-0.2, 1.6, 6.2], { fov: 42 });
        s.play('knock'); g.sound('knock'); await g.wait(1.3);
        const mm = npc(g, 'muffinman', [0, 0, 4.8, S], { face: 'grin' });
        g.sound('door_open'); await g.prop('door').to({ state: 1 }, 0.6);
        s.place([-1.6, 0, 8.2, 2.6]); shot(g, [0.5, 1.7, 8.6], mm, { fov: 40 }); await say(g, 'door.1', { move: 'present' });
        shot(g, s.at(-0.2, 1.9, 1.6), gi, { fov: 36 }); await say(g, 'door.2', { move: 'cheer' });
        g.music('tension', { level: 0.7 });
        await glide(g, [-3.6, 1.8, 26.5], [-4.5, 2.4, 31], [-1.5, 4, 12], [1, 7, -4], 2.5, { fov: 52 });
        g.fx('lightning', { pos: [10, 40, -40], scale: 3 }); g.sound('thunder'); g.flash(0.8, [0.8, 0.85, 1]); await g.wait(1);
      });
    } },

    { id: 'bake', title: 'Bake Big', film: [4195, 4200], stage: 'bal-bakery', async run(g) {
      g.light(...INSIDE); g.prop('door').set({ state: 1 });
      const { s, mm, gi, crew } = bakers(g), dough = g.prop('dough'), spoon = g.prop('spoon'), tray = g.prop('tray'), oven = g.prop('oven');
      g.music('factory', { level: 0.6 });
      await g.cinema(async () => {
        await glide(g, [0, 3, -5], [6, 8, -7], [0, 2, -16], [0, 4, -26], 3, { fov: 60 });
        await line(g, 'bake2.1', 'medium', { from: s, move: 'present' }); await line(g, 'bake.1', 'low', { from: s });
      });
      const B = K.banter(g); B('bake2.2');
      const items = [['flour', 'floursack', 'Hoist the flour'], ['butter', 'butterkeg', 'Lift the butter keg'], ['sugar', 'sugarsack', 'Hoist the sugar']];
      const loads = items.map(([m, model], i) => prop(g, 'load' + i, model, g.mark(m)));
      K.coinRing(g, [0, 0, -15], 6, 10, { kind: 'muffin' });
      await g.challenge('carry', { text: 'Fetch ingredients for the giant bowl', label: 'Ingredients', to: 'vat', dropText: 'Tip it into the mixing bowl', dropLabel: 'Tip in', r: 2.4,
        items: items.map(([m, , label], i) => ({ prop: loads[i], at: g.mark(m), label })),
        onDrop: i => { loads[i].show(false); g.fx('flour_puff', { pos: [0, 2, -13], scale: 2.5, color: ['#fff8e8', '#ffe080', '#ffffff'][i] }); g.sound('poof'); dough.to({ state: dough.state + 0.25 }, 0.5); s.effect('flour', Math.min(0.8, (s.fx.flour || 0) + 0.25)); if (i === 1) { crew[0].effect('flour', 1); B('bake2.5'); } } });
      await B.done(3);
      // Spices.
      await g.use('spice', 'Grab the spices', { text: 'Fetch the ginger and spice', r: 2.4 });
      s.hold('bottle'); await g.use('vat_e', 'Season the dough', { text: 'Bring the spices to the bowl', r: 2.4 });
      mm.place([4.5, 0, -18, -0.8]); s.place('vat_e'); g.setControl('none');
      shot(g, [7, 4.5, -10], [1, 1.8, -15], { fov: 50, blend: 0.5 }); B('bake.2');
      await g.challenge('mix', { text: 'Spice it just right', label: 'Add', steps: [{ label: 'Ginger', color: '#d8902a' }, { label: 'More ginger', color: '#c86a1a' }, { label: 'Cinnamon', color: '#8a4a22' }, { label: 'Treacle', color: '#3a2010' }],
        onStep: (i, gr) => { s.play('throw', { dur: 0.5, upper: true }); g.fx('flour_puff', { pos: [1, 2.2, -15], scale: 1.5, color: ['#d8902a', '#c86a1a', '#8a4a22', '#5a3018'][i] }); dough.data.tint = (i + 1) / 4; } });
      s.hold(null); B('bake.3');
      await g.challenge('crank', { turns: 6, text: 'Stir the giant bowl!', label: 'Stir', sound: 'splat', update: (p, a) => { spoon.rot[1] = spoon.yaw = a; dough.data.swirl = a; dough.state = 0.75 + p * 0.25; if (Math.floor(a / 3) !== spoon.k) { spoon.k = Math.floor(a / 3); g.fx('crumbs', { pos: [g.rand.range(-2, 2), 2, -15 + g.rand.range(-2, 2)], scale: 2 }); } } });
      // Onto the tray.
      await g.cinema(async () => {
        shot(g, [10, 7, -14], [0, 1, -22], { fov: 55 }); dough.to({ state: 0 }, 1); g.sound('splat'); g.fx('flour_puff', { pos: [0, 1, -23], scale: 4 });
        await tray.to({ state: 0.5 }, 1.2, 'back');
      });
      g.setControl('free'); K.back(g);
      await g.use('sweets', 'Collect the gumdrops', { text: 'Fetch the giant gumdrops', r: 2.4 });
      B('bake2.4'); s.idle('carry');
      const gd = prop(g, 'gd', 'gumdrop', s.pos, { scale: 0.3 }); const unglue = K.glue(g, gd, s, 0, 1, 0.7);
      await g.use('tray', 'Decorate', { text: 'Bring the gumdrops to the tray', r: 2.5 });
      unglue(); gd.remove(); s.idle('idle'); s.place([0, 0, -20.5, N]); g.setControl('none');
      shot(g, [0, 11, -17], [0, 0, BAKE.tray + 1.6], { fov: 58, blend: 0.5 });
      await strike(g, { n: 3, text: 'Press each gumdrop into place with {act}', label: 'Press', bar: 'Gumdrop', color: '#b060e0', onHit: k => { tray.to({ state: 0.5 + (k + 1) / 6 }, 0.3, 'back'); g.sound('boing', { rate: 1 + k * 0.2 }); g.fx('sparkle', { pos: [BAKE.drops[k], 1.6, BAKE.tray], color: '#d080ff' }); } });
      await g.cinema(async () => {
        await line(g, 'bake.4', 'medium');
        shot(g, [-8, 5, -15], [0, 3, -26], { fov: 55 }); g.sound('gate'); await oven.to({ state: 1 }, 1);
        g.world.enable('tray', false); g.sound('sizzle'); await tray.to({ pos: [0, 0, BAKE.oven - 3.6] }, 1.5); tray.show(false); await oven.to({ state: 0 }, 0.8); g.sound('thud');
      });
      g.setControl('free'); K.back(g);
      await g.use('bellows', 'Work the bellows', { text: 'Stoke the great oven', r: 2.5 });
      s.place('bellows'); g.setControl('none'); shot(g, [5.5, 3.2, -19.5], [7.5, 2.2, -26.5], { fov: 60, blend: 0.5 }); B('bake2.3');
      const heat = g.emit('embers', { pos: [0, 4, -26.5], size: 8 });
      await temper(g, { text: 'Hold {act} to pump the bellows. Keep the heat just right.', label: 'Pump', bar: 'Oven heat', goal: 'Golden brown', update: (v, p) => { oven.data.heat = v; oven.data.pump = g.input.down.act ? 1 : 0; s.idle(g.input.down.act ? 'push' : 'idle'); } });
      s.idle('idle'); heat.stop(); oven.data.pump = 0;
      await g.cinema(async () => {
        g.music('none', { fade: 0.2 }); gi.place([0, 0.02, -20.2, N]); gi.mode = 'ground';
        [s, mm, ...crew].forEach((a, i) => { a.place(K.clear(g, [(i % 2 ? 1 : -1) * (3 + (i >> 1) * 1.4), 0, -19.6 + (i % 3) * 0.5])); a.turn([0, 0, -30], true); });
        shot(g, [0.6, 0.5, -19.2], [0, 4.5, -27], { fov: 62 });
        g.sound('rumble'); g.shake(0.5); await g.wait(1.2);
        g.fx('lightning', { pos: [0, 20, -24], to: [0, 11, -27], scale: 2 }); g.sound('thunder'); g.flash(1, [0.8, 0.9, 1]);
        oven.to({ state: 1 }, 0.6, 'out'); g.sound('explosion'); g.fx('steam_puff', { pos: [0, 4, -26], scale: 6 });
        const m = npc(g, 'mongo', [0, 0, -31, S], { mode: 'fixed', size: 0.42 });
        K.slide(g, m, [0, 0, -23.5], 3); g.tween(3, u => m.resize(lerp(0.42, 0.52, u)));
        g.music('rampage', { level: 0.8 });
        gi.turn(1.9, true); shot(g, gi.at(0.45, 0.35, 1), gi, { fov: 40 }); gi.play('cheer');
        await say(g, 'bake.5');
        shot(g, [6, 1.5, -11], [0, 6.5, -23.5], { fov: 62 }); m.play('roar'); g.sound('roar_giant'); g.shake(0.8); await g.wait(1.8);
        await g.fadeOut(0.4);
      });
    } },

    { id: 'rampage', title: 'Run, Run, Run', film: [4200, 4225], stage: 'city', variant: 'night', async run(g) {
      g.music('none');
      // Trembling teacups.
      const tab = prop(g, 'tab', 'cafetable', [9.5, 0, 112]);
      const cups = [-0.25, 0.25].map((x, i) => prop(g, 'c' + i, 'teacup', [9.5 + x, 0.78, 112], { data: { fill: 0.8, coffee: true } }));
      const lady = K.sit(npc(g, 'lady', 'townswoman', [9.5, 0, 113, N]), null, 0.45, 'sit_table'), gent = K.sit(npc(g, 'gent', 'townsman', [9.5, 0, 111, S]), null, 0.45, 'sit_table');
      const M = giant(g, [0, 0, 190, N], { control: 'none' });
      const V = vanguard(g, [0, 0, 170, N]);
      await g.cinema(async () => {
        shot(g, [10.1, 1.15, 112.5], [9.5, 0.82, 112], { fov: 38 });
        const rattle = g.every(() => cups.forEach((c, i) => { c.pos[1] = 0.78 + Math.abs(Math.sin(g.time * 40 + i)) * 0.012 * (g.cam.trauma + 0.2); }));
        for (let i = 0; i < 3; i++) { g.sound('giant_step', { vol: 0.5 + i * 0.2 }); g.sound('glass_clink', { vol: 0.5 }); g.shake(0.3 + i * 0.15); await g.wait(0.8); }
        await line(g, 'rampage.1', 'close', { actor: lady }); rattle();
        g.music('rampage', { level: 0.9 });
        K.stand(lady); K.stand(gent); lady.idle('panic'); gent.idle('panic');
        V.d.place([0, 0, 160, N]); V.pack.forEach((a, i) => a.place([(i - 1.5) * 1.6, 0, 164 + (i % 2), N]));
        V.d.go([0, 0, 100], { speed: 13 }); V.pack.forEach((a, i) => a.go([(i - 1.5) * 1.6, 0, 104], { speed: 13 }));
        chase(g, V.d, 2.5, 1.6, 7); await say(g, 'rampage.2');
        lady.run([10, 0, 70]); gent.run([11, 0, 70]);
        M.a.place([0, 0, 185, N]); M.a.go([0, 0, 165], { speed: 8 });
        shot(g, [8, 1, 150], [0, 8, 180], { fov: 60 }); say(g, 'rampage.3'); await g.wait(2.2);
      });
      for (const a of [lady, gent, tab, ...cups]) a.remove();
      M.a.halt(); g.setControl('free'); K.back(g, { yaw: N });
      g.banner('Mongo', 'Stomp through Far Far Away', 3);
      const stuff = smashables(g, M, 150, 45, 14);
      const B = K.banter(g); B('rampage.4'); g.after(4, () => B('rampage2.1'));
      // The gang keeps ahead; townsfolk scatter.
      const lead = g.every(dt => {
        const z = M.a.pos[2] - 32; if (!V.d.trip || V.d.pos[2] > z + 4) { if (V.d.pos[2] > z) V.d.go([clamp(M.a.pos[0], -4, 4), 0, z - 10], { speed: 14, direct: true }); }
        V.pack.forEach((a, i) => { if (a.pos[2] > z + 8 && (!a.trip || a.trip.t > 1)) a.go([(i - 1.5) * 1.8, 0, z - 6], { speed: 14, direct: true }); });
      });
      const folk = Array.from({ length: 10 }, (_, i) => npc(g, 'folk' + i, ['townsman', 'townswoman', 'townsman:commoner', 'townswoman:commoner'][i % 4], [(i % 2 ? 1 : -1) * (2 + (i % 3) * 2), 0, 140 - i * 10, S]));
      let fled = 0;
      const flee = g.every(() => { for (const f of folk) if (!f.data.fled && f.pos[2] > M.a.pos[2] - 40) { f.data.fled = true; f.emote('fear'); f.go([f.pos[0] * 1.5, 0, f.pos[2] - 60], { speed: 8, direct: true }).then(() => f.remove()); if (++fled === 4) B('rampage2.3'); } });
      // A rich man's freshly polished coach, off to one side.
      const prize = prop(g, 'prize', 'coach', [-15, 0, 140, E], { data: { gold: true }, breakable: true });
      const owner = npc(g, 'owner', 'townsman', [-19, 0, 134, E]);
      stuff.push(prize);
      stuff.onSmash = (p, n) => { if (p === prize) { g.secret('Freshly polished'); g.say('xcup.1', { actor: owner, wait: false }); owner.play('tantrum'); } if (n === 3) { B.drop(); B('rampage2.2'); } };
      K.coins(g, [[0, 0, 160], [-3, 0, 130], [3, 0, 95], [0, 0, 60]], 4, { kind: 'cookie', lift: 5 });
      g.hint('{act} to swat, {special} to roar. Walk over carts to flatten them.', 6);
      await g.reach([0, 0, 110], { text: 'Stomp toward the castle', r: 8, keep: true });
      // A brave and very foolish line of guards.
      g.counter(null);
      await K.brawl(g, { text: 'Swat the city watch aside!', foes: [{ type: 'guard_spear', at: [[-5, 0, 80], [-1.5, 0, 79], [1.5, 0, 79], [5, 0, 80]], n: 4, dmg: 2 }, { type: 'crossbow', at: [[-6, 0, 70], [6, 0, 70]], n: 2 }], cap: 40 });
      await g.reach([0, 0, 50], { text: 'Stomp toward the castle', r: 8 });
      g.feat(clamp(stuff.n / 8 + 0.3)); if (stuff.n >= 8) K.win(g, 200, `${stuff.n} things flattened!`);
      lead(); flee(); stuff.stop();
      await g.cinema(async () => { M.face(); await say(g, 'rampage.5', { move: 'point' }); });
    } },

    { id: 'coffee', title: 'Distracted', film: [4225, 4238], stage: 'city', variant: 'night', async run(g) {
      g.music('rampage', { level: 0.5 });
      const M = giant(g, [0, 0, 40, N], { control: 'none' });
      prop(g, 'cafe', 'cafe', [...CAFE, W]); const cup = prop(g, 'cup', 'bigcup', [CAFE[0] - 2, 9.3, CAFE[2], W]);
      vanguard(g, [-3, 0, -10, S]);
      // Wrestle the giant's attention back to the road. He wins.
      g.setControl('free');
      // Frame the giant and his temptation together.
      g.cam.drive(cam => { cam.pos = [-9, 24, 62]; cam.look = [8, 9, 22]; cam.fov = 58; }, {});
      let pull = 0; const B = K.banter(g); B('coffee2.1');
      await roam(g, { kind: 'steer', text: 'Steer Mongo past the giant coffee cup!', buttons: ['act'], label: 'Whoa!',
        update(s, dt, g, i) {
          const tug = i.take('act') || i.take('use');
          pull = clamp(pull + dt * 0.16 - (tug ? 0.05 : 0) + (s.t > 8 ? dt * 0.5 : 0));
          M.a.pos[0] += dt * (0.6 + pull * 1.5); if (M.a.pos[2] > 24) M.a.pos[2] -= dt * 2; M.a.pos[0] = Math.min(M.a.pos[0], 7);
          if (tug) M.s.play('point', { dur: 0.4 });
          g.meter('Coffee craving', pull, { color: '#c8843a' });
          if (pull >= 1 || s.t > 12) return { won: true, score: 0.8 };
        }, bot(s, i) { i.x = -1; i.y = 0.5; if (Math.floor(s.t * 3) !== s.k) { s.k = Math.floor(s.t * 3); i.tap('act'); } },
        paint(c, w, h) { const q = U.at(g, up(cup.pos, 9), w, h); if (q) U.heart(c, q[0], q[1], 20 + Math.sin(g.clock * 8) * 5, '#e0a060'); } });
      g.setControl('none'); B.stop();
      await g.cinema(async () => {
        M.a.place([5, 0, 22, 1.7]); g.music('comedy', { level: 0.6 });
        shot(g, [-8, 10, 46], [11, 11, 20], { fov: 55 });
        M.a.play('reach', { dur: 1.5 }); say(g, 'coffee.1', { move: 'point' });
        const cust = [0, 1, 2, 3].map(i => npc(g, 'cust' + i, i % 2 ? 'townsman' : 'townswoman', [13.5, 0, 14 + i * 4, W], { face: 'fear' }));
        cust.forEach((c, i) => c.go([-8, 0, i % 2 ? 60 : -20], { speed: 8 })); g.sound('crowd_gasp');
        await g.wait(0.8); g.sound('crumble'); g.fx('debris', { pos: cup.pos, scale: 3 });
        await cup.to({ pos: M.a.at(3, 12, 6) }, 1.2);
        await g.until(() => !g.line, 4);
        M.a.turn(0.75, true); M.a.play('drink', { dur: 2.5 }); shot(g, [2, 16, 54], M.a.at(0, 15, 3), { fov: 55 });
        await cup.to({ pos: M.a.at(0, 21, 10), rot: [-2.1, M.a.yaw, 0] }, 1.2); await g.wait(1);
        await say(g, 'coffee.2');
        await cup.to({ pos: M.a.at(6, 0, 8), rot: [1.57, M.a.yaw, 0] }, 0.7, 'in'); K.boom(g, cup.pos, { fx: 'debris', sound: 'crash', scale: 4 }); cup.smash();
        await g.wait(0.8);
      });
    } },

    { id: 'pony', title: 'Follow the Pretty Pony', film: [4238, 4251], stage: 'city', variant: 'night', async run(g) {
      g.music('comedy', { level: 0.6 });
      const M = giant(g, [2, 0, 20, N], { npc: true });
      const d = g.hero(STEED, [-2, 0, -4, S], { kit: ['sprint'], speed: 1.5, cam: { dist: 7 } });
      const p = npc(g, 'puss', d.pos); p.ride(d, 'saddle2');
      await g.cinema(async () => {
        shot(g, d.at(2, 1.2, 4), d, { fov: 50 }); d.play('rear'); await say(g, 'pony.1');
        shot(g, [-4, 3, -12], M.a.at(0, 16, 0), { fov: 55 }); M.a.turn(d); M.a.emote('awe'); await g.wait(1);
      });

      const goal = [0, 0, -128]; let att = 0.5, cool = 0, lost = 0, n = 0; const B = K.banter(g); B('pony.2');
      K.coins(g, [[0, 0, -15], [4, 0, -50], [-4, 0, -90], [0, 0, -125]], 5, { kind: 'star' });
      d.turn(N, true); K.back(g, { yaw: N, dist: 9, height: 3 });
      // Distractions tug at Mongo along the way.
      const lures = [[-17.5, 13.8, -32], [15, 14, -75]].map((q, i) => prop(g, 'lure' + i, i ? 'cake' : 'bigcup', q, { scale: i ? 5 : 0.8 }));
      await roam(g, { kind: 'lure', text: 'Lead Mongo to the castle. Press {act} to prance and keep his eye.', buttons: ['act', 'jump'], label: 'Prance', cap: 150,
        update(s, dt, g, i) {
          cool -= dt; const dd = flatDist(d.pos, M.a.pos);
          const near = lures.some(l => Math.abs(l.pos[2] - M.a.pos[2]) < 14);
          att = clamp(att - T.lureDecayPerSec * (near ? 2.5 : 1) * (dd > T.lureFarM ? 2 : 1) * dt / K.ease(g));
          if ((i.take('act') || i.take('use')) && cool <= 0) {
            cool = 0.8; n++; d.play(['rear', 'buck', 'twirl'][n % 3], { dur: 0.7 }); g.fx('sparkle', { actor: d, scale: 1.5, color: '#fff0b0' }); g.sound(n % 2 ? 'whinny' : 'sparkle', { vol: 0.4, rate: 1 + (n % 5) * 0.06 });
            if (dd < T.lureFarM) { att = clamp(att + T.lureDanceGain); g.score(20); g.fx('hearts', { pos: M.a.eye, scale: 5 }); } else g.toast('Too far ahead! Let Mongo catch up.', 1.5);
            if (n === 3) B('pony.3'); if (n === 6) B('pony2.1');
          }
          if (att < 0.2 && !s.warned) { s.warned = true; B('pony2.2'); }
          // Mongo lumbers after the pony while charmed.
          const go = att > 0.25 && dd > T.lureNearM * 0.8;
          if (go) { if (!M.a.trip || (s.re = (s.re || 0) - dt) <= 0) { s.re = 0.5; M.a.go([clamp(d.pos[0], -5, 5), 0, d.pos[2]], { speed: T.lureFollowMps * (0.6 + att * 0.6), near: 12, direct: true }); } }
          else { if (M.a.trip) M.a.halt(); if (att <= 0.25) { lost += dt; const l = lures.find(l => Math.abs(l.pos[2] - M.a.pos[2]) < 20); if (l) M.a.turn(l.pos); } }
          if (s.t > 60) att = Math.max(att, 0.5);
          g.meter("Mongo's attention", att, { color: att > 0.25 ? U.PINK : U.RED }); g.ui.marker = { target: dd > T.lureFarM || att <= 0.25 ? M.a : goal };
          if (M.a.pos[2] < goal[2] + 22) return { won: true, score: clamp(1 - lost / 15) };
        },
        bot(s, i, g, t) { const dd = flatDist(d.pos, M.a.pos); if (att < 0.6 && cool <= 0) i.tap('act'); if (dd > 40) g.botWalk([0, 0, M.a.pos[2] - 25], t); else if (dd < 32) g.botWalk(goal, t); },
        paint(c, w, h) { U.beacon(c, g, w, h, up(M.a.pos, 24), att > 0.25 ? U.PINK : U.RED, U.heart); },
        finish() { M.a.place([0, 0, -108, N]); } });
      M.a.halt(); await B.done(3);
      await g.cinema(async () => { M.face(); await say(g, 'pony.4'); await glide(g, [10, 4, -100], [16, 20, -90], [0, 12, -115], [0, 40, -260], 3, { fov: 55 }); });
    } },
  ],
};
