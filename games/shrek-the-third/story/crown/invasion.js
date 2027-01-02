import lines from './lines/invasion.js';
import { chapter, sit, pin, fly, react, idle, glide, mount, prop, breakable, breakables, pop, wobble, thud, chat, hush, shot, move, frame, line, fix, unfix, beat, mustQte, go, act, extra, trail, exit, scatterProps, local, yawTo, mix3, linear, N, S, E, W } from './lib/kit.js';
import { ferry, micro, fling, timing } from './lib/games.js';
import { PARTY_CAST, ladies, critters, tell } from './lib/party.js';
import { FLIGHT } from './sets/sky.js';

const CAM = { cam: { dist: 4.8 } }, SIEGE = { variant: 'siege' };
// A broom carrying riders: [[actor, forward offset]].
function broom(g, id, at, riders, big) {
  const b = prop(g, id, big ? 'c-bigbroom' : 'c-broom', at, { scale: big ? 1 : 1.5, size: [1, 1, 4] });
  riders.forEach(([a, f, u = 0.02]) => a.attach(b, [0, u, f], { base: u < -2 ? 'hang' : 'broom_ride' }));
  return b;
}
const at = (b, r, u, f) => local(b.pos, b.rot[1], r, u, f);
const flyTo = (g, b, to, dur) => { b.rot[1] = b.yaw = yawTo(b.pos, to); return b.to({ pos: to }, dur, linear); };
const bash = g => { g.sfx('door_bash'); g.shake(0.35); g.fx('dust', { pos: [10.8, 2.5, 0], scale: 1.5 }); wobble(g, g.prop('doors'), 0.03, 0.4); };
const FURN = [['c-wardrobe', [7, 0, -4.5], [10, 0, -0.9, W]], ['c-dresser', [6.5, 0, 3], [10, 0, 1, W]], ['c-shelf', [-1, 0, -6.5], [9, 0, 0, W]], ['c-armchair', [-6, 0, -5], [9, 0, -1.6, W]]];

export default chapter({
  id: 'invasion', lines, cast: [...PARTY_CAST, 'lillian', 'charming', 'hook', 'horseman', 'cyclops', 'witch:hag', 'witch:crone', 'tree:ed', 'tree:steve', 'dragon', 'dragon:netted', 'horse:black', 'horse:barded', 'townswoman:mother', 'child:boy', 'townsman', 'dwarf:evil', 'knight:evil', 'knight:royal', 'pirate'],
  beats: [
    { id: 'sky', title: 'Broomsticks at Dawn', film: [2088, 2112], set: 'c-sky', async run(g) {
      const P0 = FLIGHT[0], ch = g.hero('charming', P0), w1 = g.spawn('witch1', 'witch:hag', P0, { name: 'Witch' });
      const b = broom(g, 'broom', [...P0, N], [[w1, 0.7], [ch, -0.6]]);
      const t1 = g.spawn('tree1', 'tree:ed', P0, { name: 'Evil Tree', scale: 0.8 }), t2 = g.spawn('tree2', 'tree:steve', P0, { scale: 0.8 });
      const carriers = [t1, t2].map((t, i) => { const w = g.spawn('cw' + i, 'witch:crone', P0); return broom(g, 'big' + i, at(b, i ? 9 : -9, 3, -6), [[w, 1.5, 0.1], [t, -1, -3.6]], true); });
      const swarm = prop(g, 'swarm', 'c-swarm', at(b, 0, 4, -35), { data: { n: 40, r: 30 } });
      const escorts = [0, 1, 2, 3].map(i => prop(g, 'esc' + i, 'c-flywitch', P0, { scale: 1.3, data: { i } }));
      const follow = g.every(dt => {
        const put = (p, o) => { p.pos = mix3(p.pos, at(b, ...o), Math.min(1, dt * 3)); p.rot[1] = p.yaw = b.rot[1]; };
        put(swarm, [0, 5, -40]); carriers.forEach((c, i) => put(c, [i ? 12 : -12, 5, -12]));
        escorts.forEach((e, i) => put(e, [(i % 2 ? 1 : -1) * (5 + i * 1.5), 1 + (i % 3) + Math.sin(g.time + i), -5 - i * 2]));
      });
      swarm.pos = at(b, 0, 5, -40);
      g.music('invasion', { level: 0.6 });
      flyTo(g, b, mix3(P0, FLIGHT[1], 0.5), 14);
      await g.scene(async () => {
        g.cam.drive(c => { c.pos = at(b, 14, 6, 22); c.look = at(b, 0, 2, -20); c.fov = 55; });
        await g.say('sky.1');
        g.cam.drive(c => { c.pos = at(b, 3.0, 1.1, 0.6); c.look = at(b, 0, 0.6, -0.5); c.fov = 45; });
        await line(g, 'sky.2', null, { anim: 'fist_pump' });
        const bug = prop(g, 'bug', 'c-beetle', at(b, 0, 0.8, 8), { scale: 2 });
        await g.tween(0.5, u => { bug.pos = mix3(at(b, 0.5, 1, 8), ch.eye, u); }); bug.remove();
        g.sfx('gulp'); ch.anim('cough'); await line(g, 'sky.3');
        g.cam.drive(c => { c.pos = at(b, 3, 1.1, 4); c.look = at(b, 0, 0.5, 0.1); c.fov = 50; });
        await line(g, 'sky.4', null, { anim: 'point' });
      });
      await g.scene(async () => {
        for (const t of [t1, t2]) { t.attach(null, null, { base: 'fall' }); t.mode = 'fixed'; }
        t2.place(t1.at(-8, 2, -3));
        for (const t of [t1, t2]) glide(g, t, [t.pos[0], t.pos[1] - 30, t.pos[2] - 20], 5, { stay: true, ease: linear, face: false });
        g.cam.drive(c => { c.pos = t1.at(6, 2, 13); c.look = t1.at(-2.5, 3, 0); c.fov = 55; }); g.sfx('slide_down');
        await g.say('sky.5');
        const chutes = [t1, t2].map((t, i) => { const c = prop(g, 'chute' + i, 'c-canopy', t.top, { scale: 1.2 }); pop(g, c); g.fx('leaves', { pos: t.top, scale: 2 }); return [c, t]; });
        g.sfx('whoosh'); const stop = g.every(() => { for (const [c, t] of chutes) c.pos = t.at(0, t.height - 0.3, 0); });
        await beat(g, 1.4); stop(); chutes.forEach(([c]) => c.remove());
      });
      t1.remove(); t2.remove();
      chat(g, 'sky.6');
      await g.game('fly', { text: 'Lead the witches over the forest to Far Far Away', vehicle: b, path: [[...b.pos], ...FLIGHT.slice(1)], speed: 30, width: 10, vheight: 5, gates: 14, obstacles: 10, obstacle: 'c-canopy', count: 'Rings', camDist: 7, camHeight: 2.4, anim: 'broom_ride',
        onStep(g, i, ok) { if (ok && i % 6 === 0) g.sfx('whoosh'); } });
      follow(); await hush(g);
      await g.fadeOut(0.5);
    } },

    { id: 'raid', title: 'Raid on Rodeo Drive', film: [2112, 2155], set: 'rodeo', stage: { variant: 'attack' }, async run(g) {
      const hk = g.hero('hook', [0, 0, -44, S], { held: 'cutlass' });
      const h1 = g.spawn('h1', 'horse:black', [1.5, 0, -46, S]), h2 = g.spawn('h2', 'horse:barded', [-2, 0, -46, S]), hm = g.spawn('horseman', [-2, 0, -46]);
      mount(hk, h1); mount(hm, h2);
      const ch = g.spawn('charming', [0, 8, -30]), w1 = g.spawn('witch1', 'witch:hag', [0, 8, -30]);
      const b = broom(g, 'broom', [0, 7, -60, S], [[w1, 0.7], [ch, -0.6]]);
      const trees = [g.spawn('tree1', 'tree:ed', [-3, 30, -30], { mode: 'fixed' }), g.spawn('tree2', 'tree:steve', [3, 34, -24], { mode: 'fixed' })];
      const folk = g.extras('f', ['townsman', 'townswoman', 'townsman:noble', 'townswoman:noble'], [[-2, 0, -27], [2, 0, -28], [0, 0, -25], [3, 0, -31]]);
      const mom = g.spawn('mom', 'townswoman:mother', [-3, 0, -36, 2.6], { name: 'Mother' }), kid = g.spawn('kid', 'child:boy', [-2.4, 0, -36.8, 2.8], { name: 'Kevin' });
      const cyc = g.spawn('cyclops', [5.4, 0, -20, E]);
      const dw = g.extras('dw', 'dwarf:evil', [[7.5, 0, 7.5, E], [7.5, 0, 9.5, E]]);
      g.music('invasion', { level: 0.7 });
      await g.scene(async () => {
        shot(g, [4, 2, -18], [0, 6, -30], { fov: 60, aperture: 0 });
        trees.forEach((t, i) => glide(g, t, [t.pos[0], 0, t.pos[2]], 1.2 + i * 0.3, { face: false }).then(() => { thud(g, t, 0.7); t.anim('roar'); }));
        await beat(g, 1.5); g.sfx('scream'); g.sfx('creak_tree');
        folk.forEach((f, i) => exit(g, f, [i % 2 ? 4 : -4, 0, 20], { speed: 7, gait: 'panic_run' }));
        await beat(g, 1);
        b.set({ pos: [0, 6, -40], yaw: S }); flyTo(g, b, [0, 6, -10], 6);
        g.cam.drive(c => { c.pos = at(b, 3.0, 1.1, 0.6); c.look = at(b, 0, 0.6, -0.5); c.fov = 45; });
        await line(g, 'street.1', null, { anim: 'present' });
        h1.walk([0.5, 0, -40], { speed: 4 }); h2.walk([-2.5, 0, -41], { speed: 4 });
        shot(g, [-4.5, 1, -34.5], [-0.5, 2.6, -40], { fov: 50 }); g.sfx('neigh'); await beat(g, 1.6);
        h1.place([0.5, 0, -40, -0.5]); h2.place([-3.2, 0, -42.5, 0.3]); shot(g, [-1.6, 2.6, -36.8], [0.4, 2.0, -39.8], { fov: 50 }); await line(g, 'street.2', null, { to: kid });
        await tell(g, 'street.3', 'medium', { to: hk });
        h1.place([0.5, 0, -40, -0.5]); h2.place([-3.2, 0, -42.5, 0.3]); shot(g, [-1.6, 2.6, -36.8], [0.4, 2.0, -39.8], { fov: 50 }); await line(g, 'street.4', null, { to: mom, anim: 'point' });
        g.sfx('scream', { rate: 1.2 }); exit(g, mom, [-16, 0, -40], { speed: 6, gait: 'panic_run' }); exit(g, kid, [-16, 0, -41], { speed: 6, gait: 'panic_run' });
        await beat(g, 1);
      });
      folk.forEach(f => f.remove()); mom.remove(); kid.remove();
      hk.attach(null, null, { base: 'idle' }); hk.place([0, 0, -38, S]); h1.place([3, 0, -44, S]); h2.place([-3, 0, -45, S]);
      trees[0].mode = trees[1].mode = 'ground'; trees[0].place([-8, 0, 24, E]); trees[1].place([8, 0, 16, W]);
      b.set({ pos: [0, 9, 10], yaw: S });
      g.cam.follow({ snap: true });
      g.secret('alley', 'alleyDeep');
      breakables(g, [[4.5, 0, -30], [-4.5, 0, -24], [-4.5, 0, 8], [5, 0, 24], [4, 0, 32]], ['crate', 'barrel', 'vase']);
      extra(g, 'cafe', 'Steal an abandoned coffee', async () => { hk.anim('drink'); g.sfx('gulp'); g.toast('Oat milk. These people are monsters.'); });
      const mischief = {
        mail: { at: [4.2, 0, -18.5], label: 'See what Cyclops is up to' },
        boot: { at: [6, 0, 8.5], label: 'Help the dwarves redecorate' },
        bake: { at: [-5, 0, 40], label: 'Redecorate the bakery window' },
      };
      const prank = async k => {
        if (k === 'mail') {
          await g.scene(async () => {
            hk.place([3.5, 0, -17, 2.6]); cyc.turn(W, true); cyc.hold('letter');
            shot(g, [1.2, 2.6, -21.5], [5.4, 2, -20], { fov: 50 }); g.sfx('rip'); scatterProps(g, ['c-stamp'], cyc.chest, 6, 1.5, { scale: 1.5 });
            await line(g, 'street.5', null, { anim: 'laugh' });
          });
        } else if (k === 'boot') {
          hk.place([6.5, 0, 4.5, 1]); fix(g, [2, 2.6, 8.5], [10, 2.2, 8.5], { fov: 50, fit: 6 });
          await micro(g, { verb: 'Pry!', text: 'Pry the T off the Bootery sign', kind: 'alt', n: 8, sfx: 'creak', label: 'Wiggle left and right', onStep() { dw.forEach(d => d.boing(0.4)); } });
          g.prop('bootery').set({ state: 1 }); g.sfx('tada'); g.fx('poof', { pos: [9.5, 2.4, 8.5] }); react(dw, 'cheer_once'); g.toast('"Ye Olde Boo-ery." Business is booming.'); await beat(g, 2); unfix(g);
        } else {
          hk.place([-4, 0, 38, -1.9]); const cart = prop(g, 'cart', 'c-cart', [-5.5, 0, 40, W]);
          fix(g, [1, 3.5, 36], [-8, 1.8, 40], { fov: 50 });
          await mustQte(g, 'Heave the cart through the window', { action: 'attack' });
          hk.anim('hurl'); await g.leap(cart, [-9.6, 1, 40], 0.5, { arc: 1, spin: 1 });
          g.prop('bakeryGlass').destroy(); g.fx('shatter', { pos: [-9.8, 2, 40], scale: 2 }); g.shake(0.5); cart.remove();
          scatterProps(g, ['c-cupcake', 'c-cake', 'c-donut'], [-9, 1.5, 40], 8, 4); await beat(g, 1.2); unfix(g);
        }
      };
      const doIt = (k, text) => g.useAll({ [k]: mischief[k] }, { text, count: false, r: 2.5, each: prank });
      trail(g, [[0, 0, -34], [3, 0, -20]], 6);
      await doIt('mail', 'Check on Cyclops at the mailbox');
      const stalls = [[-4, 0, -14, E], [4, 0, -11, W], [-4, 0, -6, E], [4, 0, -3, W], [-4, 0, 1, E], [3.5, 0, 3, W]].map((p, i) => breakable(g, 'st' + i, 'c-stall', p, { size: [2, 2.2, 1.1], hp: 2, coins: 5, data: { color: ['#b03a3a', '#3a6ab0', '#3a8a4a'][i % 3] }, onBreak: (g, s) => scatterProps(g, ['c-tomato', 'c-cabbage', 'c-pie'], s.center, 5, 3) }));
      g.cam.follow({ dist: 7.5, pitch: 0.35, blend: 0.5 });
      await g.game('smash', { text: 'Wreck the market stalls as Captain Hook', props: stalls, need: 5, count: 'Stalls wrecked', label: 'Wreck' });
      g.cam.follow({ blend: 0.5 });
      await doIt('boot', 'Join the dwarves at the Bootery');
      trail(g, [[4, 0, 10], [0, 0, 18]], 5);
      await g.brawl({ text: 'Rout the royal guard', foes: [{ type: 'guard', n: 4, at: [[-3, 0, 26], [3, 0, 26], [0, 0, 30]] }], noFail: true });
      g.kit('explore');
      trail(g, [[0, 0, 28], [-4, 0, 38]], 5);
      await doIt('bake', 'Pay the bakery a visit');
      await g.scene(async () => {
        b.set({ pos: [0, 6, hk.pos[2] + 6], yaw: S });
        g.cam.drive(c => { c.pos = at(b, 3.0, 1.1, 0.6); c.look = at(b, 0, 0.6, -0.5); c.fov = 45; });
        await line(g, 'street.6', null, { anim: 'point' });
        flyTo(g, b, [0, 14, 90], 4); trees.forEach(t => t.run([t.pos[0], 0, 68])); cyc.run([2, 0, 68]); hk.run([0, 0, 68]);
        move(g, [3, 3, hk.pos[2] - 8], [2, 6, hk.pos[2] - 4], [0, 14, 90], 3, { fov: 55, aperture: 0 }); g.sfx('cheer'); await beat(g, 2.8);
      });
    } },

    { id: 'dragon', title: 'Dragon in Trouble', film: [2155, 2168], set: 'c-library', stage: SIEGE, async run(g) {
      const fi = g.hero('fiona:flowers', [2, 0, 2, W], CAM), qu = g.spawn('lillian', [-6, 0, 4, W]);
      const L = ladies(g, [[-4, 0, -2, W], [-5, 0, 1.5, W], [-3.5, 0, 0, W], [-7, 0, -1.5, W], [-3, 0, 3, W]]);
      const dr = pin(g.spawn('dragon', [-21, 0, 0, W - 0.5], { base: 'idle' }));
      const ws = [0, 1, 2, 3, 4, 5, 6, 7].map(i => { const w = g.spawn('w' + i, i % 2 ? 'witch:crone' : 'witch:hag', [-36, 10, 0], { held: 'broom', base: 'broom_ride', mode: 'fixed', scale: 1.5, seed: i + 3 }); return w; });
      // Each witch weaves around her own patch of sky.
      const spots = [[-3, 9], [3, 8], [9, 10], [14, 8.5], [0, 14], [6, 14.5], [12, 14.5], [16, 13]];
      let ang = 0; const weave = () => ws.forEach((w, i) => { if (w.data.out) return; const a = ang + i * 1.7, [z, y] = spots[i]; w.pos = [-33 - (i % 3) * 2 + Math.cos(a) * 1.2, y + Math.sin(a * 1.3) * 0.7, z + Math.sin(a) * 1.8]; w.yaw = Math.cos(a) > 0 ? 0.3 : Math.PI - 0.3; w.roll = Math.cos(a) * 0.25; });
      weave(); const orbit = g.every(dt => { ang += dt * 0.9; weave(); });
      const outside = { interior: false, sun: { dir: [-0.45, 0.75, 0.55], color: '#ffeed2', intensity: 3.2 }, sky: { zenith: '#2f66c4', horizon: '#a8c8ec', clouds: 0.42 }, fog: { color: '#a8c4e4', density: 0.0015 }, ambient: 1.1, exposure: 1.0 };
      g.music('invasion', { level: 0.7 });
      await g.scene(async () => { await tell(g, 'window.1', 'medium', { to: fi }); g.sfx('dragon_roar'); react(L.all, 'gasp', 'fear'); });
      await go(g, 'window', 'Run to the window');
      // A moment as Dragon.
      await g.scene(async () => {
        fi.place('window'); g.look('day', outside); move(g, [-33, 3, 10], [-31, 4, 8.5], [-23, 6, 0], 2.5, { fov: 60, aperture: 0, keep: [dr] });
        dr.anim('breathe_fire'); g.fx('fire_breath', { actor: dr, to: [-36, 11, 12], dur: 1.4 }); g.sfx('fire_breath'); await beat(g, 1.6);
      });
      dr.place([-23, 0, -2.5, W + 0.6]); dr.pose('idle');
      fix(g, [-12.6, 7.5, 10], [-34, 10, 2.5], { fov: 64, blend: 0, keep: spots.map(([z, y]) => [-34, y, z]), pad: 1.5, swing: false, dolly: false });
      await fling(g, { text: 'Help Dragon scorch the circling witches', hint: 'Aim and press {attack} to breathe fire', targets: ws, need: 6, aimUp: 0.2, from: [-26, 7.4, -0.5], anim: null, flight: 0.35, fx: 'smoke_puff', sfx: 'explosion', button: 'Fire', count: 'Scorched', radius: 0.12,
        onFire(g, to, w, fl) { dr.turn(yawTo(dr.pos, to)); dr.anim('breathe_fire', { speed: 2 }); const m = dr.at(0, 7.4, 3.8); g.fx('fire_breath', { actor: dr, to, dur: 0.45, scale: 0.6 }); g.fx('fireball', { pos: m, to, scale: 1.1, speed: Math.hypot(to[0] - m[0], to[1] - m[1], to[2] - m[2]) / fl }); g.sfx('fire_whoosh'); },
        onHit(g, i, w) { w.data.out = true; w.anim('hit'); const p0 = [...w.pos], p1 = [p0[0] - 30, p0[1] + 18, p0[2] * 3]; g.tween(1, u => { w.pos = mix3(p0, p1, u); w.roll = u * 12; }, linear).then(() => w.show(false)); } });
      orbit();
      await g.scene(async () => {
        ws.forEach((w, i) => { w.show(true); w.roll = 0; const a = i * 0.785; w.place([-20 + Math.sin(a) * 7, 17, Math.cos(a) * 7, a + Math.PI]); });
        dr.place([-20, 0, 0, W - 0.6]); dr.turn(null); dr.pose('idle');
        const net = prop(g, 'net', 'c-net', [-20, 15, 0], { scale: 1.3 });
        shot(g, [-35, 4.5, 12], [-20, 7, 0], { fov: 60, aperture: 0, keep: [dr] });
        await net.to({ pos: [-20, 0, 0] }, 1.2); net.remove(); g.sfx('chain'); g.shake(0.5); dr.wear('netted'); dr.pose('struggle'); g.sfx('dragon_roar'); await beat(g, 1.4);
        g.look('palace');
        await tell(g, 'window.2', 'close', { angle: 0.5 });
        await tell(g, 'window.3', 'medium', { to: fi, anim: 'beckon' });
      });
    } },

    { id: 'barricade', title: 'Barricade!', film: [2168, 2188], set: 'c-library', stage: SIEGE, async run(g) {
      const fi = g.hero('fiona:flowers', [4, 0, 1, E], CAM), qu = g.spawn('lillian', [0, 0, -5, 1]);
      const L = ladies(g, [[1, 0, 2.5, 1.3], [6, 0, -3, 1.8], [-1, 0, 1, 1.3], [-1.5, 0, 3, 1.5], [2.4, 0, 2.8, -1.8]]);
      const F = critters(g, [7.5, 0, 0.5], [11, 0, 0]);
      const furn = FURN.map(([k, p], i) => prop(g, 'fu' + i, k, p, { size: [1.5, 1.5, 1] }));
      g.music('invasion', { level: 0.8 });
      await g.scene(async () => {
        shot(g, [3, 2.5, -2], [11, 2.2, 0], { fov: 55 }); bash(g); await beat(g, 0.7); bash(g);
        L.snow.pose('idle_nervous'); shot(g, [1.9, 1.7, 5.0], [1.6, 1.35, 2.6], { fov: 48, keep: [L.snow, L.doris] }); await line(g, 'barricade.1', null, { to: L.doris, anim: 'tantrum' });
      });
      fix(g, [1.6, 2, 6.2], [1.7, 1.4, 2.7], { fov: 50, keep: [L.snow, L.doris] });
      await mustQte(g, 'Have Doris calm Snow down', { action: 'attack' });
      await g.scene(async () => {
        shot(g, [1.6, 1.8, 6], [1.7, 1.4, 2.7], { fov: 45 }); L.doris.anim('slap'); await beat(g, 0.25); g.sfx('slap'); g.fx('bonk', { pos: L.snow.top }); L.snow.pose('idle'); L.snow.anim('hit');
        shot(g, [0.6, 1.8, 4.8], L.doris, { fov: 42 }); await line(g, 'barricade.2', null, { to: L.snow });
        await tell(g, 'barricade.3', 'medium', { angle: 0.4, anim: 'point' });
      });
      let t = 2; const knocks = g.every(dt => { if ((t -= dt) <= 0) { t = 3; bash(g); } });
      F.pig1.pose('push'); F.pig2.pose('push'); F.pig3.pose('push'); F.pin.pose('push');
      await ferry(g, { text: 'Haul furniture in front of the door', items: furn.map((p, i) => ({ prop: p, label: ['Grab the wardrobe', 'Grab the dresser', 'Grab the bookshelf', 'Grab the armchair'][i], off: [0, 0.3, 1.1], to: [8.2, 0, FURN[i][2][2]] })), dropLabel: 'Wedge it in', count: 'Barricade', r: 2.2,
        onDrop(g, it, n) { const d = FURN[it.i][2]; it.prop.set({ pos: d.slice(0, 3), yaw: d[3] }); g.fx('dust', { pos: it.prop.pos }); g.shake(0.2); if (n === 1) chat(g, 'barricade.5'); if (n === 2) chat(g, 'barricade.6', () => { g.sfx('bonk'); bash(g); }); } });
      await hush(g);
      // Villains slip in over the terrace.
      chat(g, 'barricade.7');
      // Close the pockets behind the tables for the fight.
      const pens = [{ min: [-8.5, 0, 7.2], max: [-5.5, 4, 9], clip: true }, { min: [-0.5, 0, 8.2], max: [4.5, 4, 9], clip: true }, { min: [-4.7, 0, -3.7], max: [-1.3, 4, -0.1], clip: true }].map(c => g.world.add(c));
      const keepIn = g.every(() => { const [x, , z] = fi.pos; if (Math.abs(x) > 11 || Math.abs(z) > 9) fi.place([3, 0, -4]); });
      await g.game('defend', { text: 'Hold the library while the others get ready', at: [3, 0, -5], postLabel: 'The passage', dur: 22, r: 4, max: 4, every: 3, label: 'Holding', allies: ['cinderella', 'doris'],
        foes: [{ type: 'dwarf', at: [[-9, 0, -2], [-9, 0, 2]] }, { type: 'pirate', at: [-9, 0, 0] }, { type: 'witch', at: [-8, 0, 2.5] }] });
      keepIn(); pens.forEach(c => g.world.remove(c));
      // Leave her on open floor, clear of any nook the brawl pushed her into.
      const [fx, , fz] = fi.pos; if (Math.abs(fx) > 9.5 || fz > 5.5 || fz < -7.5 || g.world.push([fx, 0, fz], 1.1)) fi.place([1, 0, -4.5, 0.8]);
      L.cinderella.follow(null); L.doris.follow(null); g.kit('explore'); knocks();
      // The others step aside so nobody blocks the way to the hearth.
      const aside = [[-0.6, -6.4], [-1.6, -5.4], [-0.4, -4.6], [-2.6, -6.4], [-3, -5], [5.6, -4.4]];
      [qu, ...L.all].forEach((a, i) => { const [x, z] = aside[i % 6]; a.solid = false; a.walk([x, 0, z, 1.6], { speed: 3 }); });
      await act(g, 'hearth', 'Shove the fireplace aside', 'Open the secret passage', { r: 3 });
      fi.place([6.2, 0, -7.6, W]); fi.pose('push');
      fix(g, [5, 3, -2.5], [3.5, 2, -8.5], { fov: 55, keep: [fi, [3, 2, -8.5]] });
      const hearth = g.prop('hearth');
      await g.game('mash', { text: 'Heave!', label: 'Heave', count: 14, sfx: 'crumble', quiet: true, onTick(g, s) { hearth.state = s.v * 0.8; } });
      hearth.set({ state: 1 }); fi.pose('idle'); g.sfx('gate'); unfix(g);
      await g.scene(async () => {
        F.gingy.place([4.5, 0, -3.5, -2.8]); fi.place([4, 0, -5.5, 0.2]);
        shot(g, [4.2, 0.5, -4.5], F.gingy, { fov: 40 }); await line(g, 'barricade.4', null, { to: fi });
      });
    } },

    { id: 'escape', title: 'Into the Passage', film: [2188, 2199], set: 'c-library', stage: SIEGE, async run(g) {
      const fi = g.hero('fiona:flowers', [5, 0, -6.5, 0.5], CAM), qu = g.spawn('lillian', [1, 0, -7, 0.3]);
      g.prop('hearth').set({ state: 1 }); g.world.enable('hearthc', false); g.world.enable('passage', false);
      const L = ladies(g, [[-6, 0, 2], [6, 0, 5], [-1, 0, 5], [7, 0, -3], [-7, 0, -4]], { base: 'cower', face: 'fear' });
      const F = critters(g, [7.5, 0, 0.5], [11, 0, 0]); F.all.forEach(a => a.pose('push'));
      FURN.forEach(([k, , d], i) => prop(g, 'fu' + i, k, d));
      g.music('invasion', { level: 0.8 });
      let t = 1; g.every(dt => { if ((t -= dt) <= 0) { t = 2.2; bash(g); } });
      await g.scene(async () => { await tell(g, 'escape.1', 'medium', { anim: 'beckon' }); await tell(g, 'escape.2', 'medium', { anim: 'wave' }); });
      const map = {}; L.all.forEach(a => { map[a.id] = { at: a, label: a.id === 'beauty' ? 'Wake Sleeping Beauty' : `Send ${a.name} through` }; });
      await g.useAll(map, { text: 'Round up the princesses', count: 'Princesses', r: 2.4, each: async k => {
        const a = L[k]; a.pose('idle'); a.emote('determined'); if (k === 'beauty') { a.anim('startle'); g.sfx('snore', { vol: 0.5 }); }
        a.run([3, 0, -8.5], { speed: 7, timeout: 4 }).then(() => glide(g, a, [3, 0, -14], 1)).then(() => a.remove());
      } });
      await g.scene(async () => {
        L.all.forEach(a => a.remove()); fi.place([3.6, 0, -8, 0.8]); qu.place([2.6, 0, -10, S]);
        F.gingy.place([4.2, 0, -5, -2.9]); F.gingy.pose('idle');
        shot(g, [3.9, 0.5, -6], F.gingy, { fov: 40 }); await line(g, 'escape.3', null, { to: fi, anim: 'fist_pump' });
        await beat(g, 0.3); frame(g, fi, 'close', { angle: 0.3 }); fi.anim('nod'); await beat(g, 0.8);
        shot(g, [4, 2.2, -3], [3, 1.5, -9], { fov: 50 });
        glide(g, fi, [3.4, 0, -13], 1.2); glide(g, qu, [2.8, 0, -14], 1.2); await beat(g, 1);
        g.sfx('gate'); await g.prop('hearth').to({ state: 0 }, 0.8);
      });
    } },

    { id: 'tea', title: 'Tea for Five', film: [2199, 2239], set: 'c-library', stage: SIEGE, async run(g) {
      const gi = g.hero('gingy', [-7, 0.87, 6.3, N], { cam: { dist: 2 } }); pin(gi);
      const F = { pin: g.spawn('pinocchio', [-8.9, 0, 6.5, E]), pig1: sit(g.spawn('pig1', 'pig:horst', [-7.8, 0, 7.65, N], { name: 'Horst' }), 0.5), pig2: sit(g.spawn('pig2', 'pig:dieter', [-6.2, 0, 7.65, N]), 0.5), pig3: g.spawn('pig3', 'pig:heimie', [-5.1, 0, 6.5, W]) };
      const all = Object.values(F); all.forEach(a => a.hold('teacup'));
      prop(g, 'cup', 'c-teacup', [-6.75, 0.87, 6.2], { scale: 1.3 }); prop(g, 'pot', 'c-teapot', [-7.5, 0.87, 6.6], { scale: 1.3 }); prop(g, 'cake', 'c-cake', [-6.3, 0.87, 6.7], { scale: 0.6 });
      const ch = g.spawn('charming', [16, 0, 0, W]), hk = g.spawn('hook', [17.5, 0, 1, W]), cyc = g.spawn('cyclops', [18.5, 0, -1, W]);
      const mob = g.extras('mob', ['pirate', 'knight:evil', 'dwarf:evil', 'witch'], [[19, 0, 1.5, W], [20, 0, -1.5, W], [20.5, 0, 0, W], [21, 0, 2, W]]);
      g.music('none'); g.ambience('room');
      await g.scene(async () => {
        shot(g, [2, 2.5, 3], [11, 2, 0], { fov: 55 }); bash(g); await beat(g, 0.6);
        g.sfx('wall_crash'); g.shake(0.8); g.fx('splinters', { pos: [11, 2, 0], scale: 3 }); g.fx('smoke_puff', { pos: [10.5, 1.5, 0], scale: 3 });
        g.prop('doors').to({ state: 1 }, 0.25); scatterProps(g, ['c-chair', 'c-plank'], [10.5, 1, 0], 5, 4);
        g.world.enable('gate', false); ch.walk([8, 0, 0], { speed: 5 }); hk.walk([9, 0, 1.2], { speed: 5 }); cyc.walk([9.5, 0, -1.4], { speed: 5 });
        await beat(g, 1.8);
        shot(g, [-5, 2.2, 2.5], [-7, 1, 6.5], { fov: 50 }); g.music('princess', { level: 0.35 }); all.forEach(a => a.anim('drink')); await beat(g, 1.5);
      });
      const place = () => { ch.place([-6.6, 0, 3.6, 0]); hk.place([-5.2, 0, 3.4, -0.3]); cyc.place([-9.4, 0, 2.2, 0.4]); mob.forEach((m, i) => m.place([-8 + i * 1.3, 0, 1.2, 0])); g.prop('doors').set({ state: 1 }); };
      place();
      const onG = () => shot(g, [-6.8, 1.25, 5.5], gi, { fov: 40 }), onC = () => shot(g, [-7.2, 1.3, 5.9], ch, { fov: 40 });
      fix(g, [-6.3, 1.5, 5.3], [-6.9, 1.05, 6.25], { fov: 45, keep: [gi, [-6.75, 1.0, 6.2]], pad: 0.1, swing: false });
      await timing(g, { text: 'Dunk your biscuit with perfect innocence', rounds: 3, label: 'The perfect dunk', button: 'Dunk', onStep(g, i, ok) { gi.anim('bow', { dur: 0.5 }); g.sfx(ok ? 'drip' : 'splat'); g.fx('sparkle', { pos: [-6.75, 1.05, 6.15], scale: 0.15 }); } });
      await g.scene(async () => {
        onG(); await g.say('tea.1');
        g.music('villain', { level: 0.5 });
        onC(); await line(g, 'tea.2', null, { to: gi });
        onG(); await line(g, 'tea.3', null, { anim: 'shrug' });
        shot(g, [-7.6, 1.7, 6.2], F.pig1, { fov: 45 }); await line(g, 'tea.4', null, { to: ch });
        onC(); await line(g, 'tea.5', null, { to: gi, anim: 'stomp' });
      });
      fix(g, [-5.8, 1.8, 7.8], [-6.8, 1.4, 4], { fov: 50, tall: 1 });
      await mustQte(g, 'Sass the new king', { action: 'attack' });
      await g.scene(async () => {
        onG(); await line(g, 'tea.6', null, { anim: 'taunt' });
        react(all, 'laugh'); g.sfx('oink');
        onC(); ch.emote('rage'); await beat(g, 0.6); await line(g, 'tea.7', null, { anim: 'point' });
        hk.place([-6.6, 0, 5.3, 0]);
        shot(g, [-7.3, 1.1, 6.9], hk, { fov: 50 }); await line(g, 'tea.8', null, { to: gi, anim: 'point' });
      });
      hk.place([-6.6, 0, 5.3, 0]);
      fix(g, [-7.3, 1.35, 5.5], [-7, 1.0, 6.3], { fov: 45, tall: 1 });
      await g.game('mash', { text: 'Hold your nerve!', label: 'Stay tough', count: 30, dur: 3.5, sfx: 'heartbeat', quiet: true, onStep() { gi.emote('effort'); } });
      await g.scene(async () => {
        onG(); gi.emote('dizzy'); g.sfx('slide_down'); gi.anim('faint'); await beat(g, 1);
        g.sfx('harp'); await g.fadeOut(0.8, [1, 1, 1]);
      });
    } },
  ],
});
