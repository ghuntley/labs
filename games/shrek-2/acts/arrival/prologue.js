import lines from './lines/prologue.js';
import { chapter, P, at, up, prop, say, chat, line, converse, sit, glide, door, secret, coinArc, N, S, E, W, lerp, mix, clamp, aim, over, fit, narrow, frame } from './lib/kit.js';
import { mark as ringAt } from './lib/hud.js';
import { drive, charge, steady, strike, crank } from './lib/games.js';
import { ROADS } from './stages/arr-ride.js';
import { ROPE } from './stages/arr-keep.js';

// One leg of the gallop.
async function gallop(g, leg, words, o = {}) {
  const r = ROADS[leg], to = o.to || 230;
  const horse = g.spawn('steed', 'horse:armored', [...r.R.at(4), r.R.yaw(4)]);
  const ch = g.hero('charming:helmet', r.R.at(4), { kit: 'rider' }); ch.ride(horse, 'saddle', { pose: 'ride_gallop' });
  if (o.fx) { ch.effect(o.fx, 0.15); horse.effect(o.fx, 0.1); }
  g.music('heroic', { level: o.level ?? 0.7 });
  let n = 0;
  const res = drive(g, horse, { route: r.R, from: 4, to, tune: o.tune, half: r.half, blocks: r.blocks, clear: o.side, text: o.text, coinKind: 'coin', bumpFx: o.bumpFx, bumpSound: 'thud',
    makeBlock: (kind, p, yaw) => prop(g, 'b' + n++, kind === 'low' ? o.low : o.high, [...p, yaw], { size: kind === 'low' ? [4.4, 0.8, 0.8] : [2.4, 2.4, 2.4] }),
    marks: [[14, () => chat(g, [words])], ...(o.marks || [])],
    cam: (cam, s) => {
      // A brief side-on tracking shot like the film's over a stretch [d0, d1] free of obstacles.
      if (o.side && s.d >= o.side[0] && s.d < o.side[1]) { cam.pos = r.R.side(s.d + 2.5, o.side[2], o.side[3]); cam.pos[1] = Math.max(cam.pos[1], r.terrain(cam.pos[0], cam.pos[2]) + 1.2); cam.look = up(horse.pos, 1.6); cam.fov = o.side[4] || 40; return true; }
      return false;
    },
    onJump: () => g.sound('whinny', { vol: 0.25, rate: 1.1 }), update: o.update });
  await res; return { ch, horse };
}

export default chapter({ id: 'prologue', lines, stages: ['arr-book', 'arr-ride', 'arr-keep', 'arr-chamber'], cast: ['charming:helmet', 'charming:armor', 'horse:armored', 'wolf'], moves: ['hair_flip', 'zipline', 'bow_fire', 'climb'], fx: ['blizzard', 'embers', 'lava_bubbles', 'sand_blow'],
  scenes: [
    { id: 'book', title: 'The Storybook', film: [40, 88], stage: 'arr-book', async run(g) {
      const book = g.prop('book'); g.music('storybook');
      g.cam.shot({ pos: [0, 9, 7], look: [1.5, 0.4, 0], fov: fit(g, 40, 7, 11), blur: 0.2 });
      await g.cinema(async () => {
        g.cam.shot({ pos: [1.5, 3, 9], look: [1.5, 1.5, 0], fov: fit(g, 40, 6, 8.5), dur: 3.5, to: { pos: [0.8, 7.5, 4.5], look: [0.8, 0.3, 0] } });
        await g.wait(2); g.sound('page_turn'); g.fx('glitter', { pos: [1.5, 1, 0], color: '#ffd76a' }); await book.to({ state: 1 }, 1.6);
      });
      g.cam.shot({ pos: [0, 7.2, 3.6], look: [0, 0.3, 0.1], fov: fit(g, 44, 7.4, 7.8), blur: 0.1 });
      const pages = [['book.1'], ['book.2'], ['book.3'], ['book.4', 'book.5'], ['book.6']];
      for (let k = 0; k < pages.length; k++) {
        if (k > 0) {
          await g.use(null, 'Turn the page'); g.sound('page_turn'); g.score(10);
          if (k === 2) g.music('mystery', { fade: 2 });
          await book.to({ state: k + 1 }, 0.9);
        }
        const side = (k % 2 ? -1.2 : 1.2) * (narrow(g) ? 0.3 : 1);
        g.cam.shot({ pos: [side * 0.4, 6.4, 3.0], look: [side * 0.4, 0.4, 0.15], fov: fit(g, 44, 7.2, 6.2), dur: 6, ease: 'linear', blend: 0.8, blur: 0.1, to: { pos: [side * 0.6, 5.6, 2.4] } });
        await g.talk(pages[k], { cam: false });
      }
      await g.cinema(async () => {
        g.music('heroic'); g.sound('whoosh_cine');
        await g.cam.shot({ pos: [1.5, 6, 2.6], look: [1.5, 0.3, 0], fov: 44, dur: 1.6, ease: 'in', to: { pos: [1.5, 1.2, 0.3] } });
        await g.fadeOut(0.4, [1, 0.95, 0.85]);
      });
    } },

    { id: 'forest', title: 'Through the Forest', film: [88, 91], stage: 'arr-ride', variant: 'forest', async run(g) {
      await gallop(g, 'forest', 'forest.1', { low: 'log', high: 'boulder', text: 'Gallop! Steer with {move}, {jump} over logs', side: [0, 40, 7, 1.8, 45] });
      await g.fadeOut(0.3);
    } },

    { id: 'snow', title: 'Through the Blizzard', film: [91, 95], stage: 'arr-ride', variant: 'snow', async run(g) {
      await gallop(g, 'snow', 'snow.1', { to: 200, low: 'snowdrift', high: 'rock', fx: 'frost', tune: { camBackM: 6, camUpM: 2.7 }, bumpFx: 'snow_puff', text: 'Brave the blizzard', level: 0.85 });
      await g.fadeOut(0.3, [0.8, 0.85, 1]);
    } },

    { id: 'desert', title: 'Across the Desert', film: [95, 100], stage: 'arr-ride', variant: 'desert', async run(g) {
      await gallop(g, 'desert', 'desert.1', { to: 220, low: 'log', high: 'rock', text: 'Cross the burning sands', level: 1, side: [70, 125, 16, 1.2, 35],
        marks: [[90, () => g.light('night', {}, 5)]] });
      await g.fadeOut(0.4);
    } },

    { id: 'keep', title: "The Dragon's Keep", film: [100, 107], stage: 'arr-keep', async run(g) {
      const ch = g.hero('charming:helmet', 'start'); g.music('tension');
      const horse = g.spawn('steed', 'horse:armored', [3, 14, 48, N]);
      await g.cinema(async () => {
        g.cam.shot({ pos: [30, 30, 90], look: [-10, 40, -40], fov: 45, dur: 4.5, to: { pos: [14, 22, 62], look: [-4, 26, -30] } });
        await say(g, 'keep.1');
      });
      g.coinLine([0, 14, 43], [0, 14, 35], 5);
      await g.reach('edge', 'Approach the broken bridge');
      ch.place('edge'); g.setControl('none');
      const target = [1.6, 12, -1.5]; let draw = 0;
      ch.turn(target, true); ch.hold('bow', 'hand_l'); ch.idle('bow_aim');
      // Over the shoulder: the archer fills the left third and the post sits right of centre.
      const eye = ch.at(narrow(g) ? 0.8 : 1.5, 2.3, -3.6), mark = mix(ch.at(narrow(g) ? 0.3 : 0.9, 0.9, 0), target, 0.2);
      g.cam.drive(cam => { cam.pos = eye; cam.look = mark; cam.fov = 50 - draw * 6; cam.roll = 0; }, { blend: 0.5 });
      await say(g, 'rope.1');
      await charge(g, { text: 'Hold {act} to draw the bow, release in the green', label: 'Draw', gauge: 'Draw', sound: 'bow_draw', cues: (c, w, h, s) => ringAt(c, g, w, h, target, 34 - s.v * 18, s.v > 0.68 && s.v < 0.9 ? '#9ccc3c' : '#ffd76a'),
        update: v => { draw = v; }, onWeak: () => { g.toast('Not enough draw!', 1.2); } });
      await g.cinema(async () => {
        ch.play('bow_fire'); g.sound('bow_fire');
        const a = prop(g, 'arrow', 'arrow', ch.at(0, 1.5, 0.6), { size: [0.1, 0.1, 1], yaw: Math.atan2(target[0] - ch.pos[0], target[2] - ch.pos[2]) });
        g.cam.shot({ pos: [5, 13.5, 3], look: target, fov: 40 });
        await a.to({ pos: target }, 0.7, 'linear'); g.sound('arrow_hit'); g.fx('arrow_hit', { pos: target }); g.fx('splinters', { pos: target });
        a.remove(); ch.hold(null, 'hand_l'); ch.idle('idle');
      });
      const [A, B] = ROPE;
      const rope = prop(g, 'rope', 'rope', A, { size: [0.05, 0.05, 1], data: { a: A, b: B } });
      say(g, 'rope.2', { wait: false });
      ch.mode = 'fixed'; ch.idle('zipline'); ch.yaw = N;
      // Hands on the rope; the body swings about them.
      const hang = (u, roll = 0) => { const p = mix(A, B, u), h = 2.04; ch.roll = roll; ch.pos = [p[0] - Math.sin(roll) * h, p[1] - Math.cos(roll) * h, p[2]]; };
      hang(0.03);
      g.cam.drive(cam => { cam.pos = [ch.pos[0] + 4.4, ch.pos[1] + 1.4, ch.pos[2] - 3.6]; cam.look = up(ch.pos, 0.45); cam.fov = 50; });
      g.sound('whoosh_heavy');
      await steady(g, { dur: 5, text: 'Hold on! Balance with {move}', gauge: 'Grip', goal: 'Across the lava',
        update: (off, p) => hang(lerp(0.03, 0.92, p), off * 0.4), onWobble: () => { g.sound('grunt', { at: ch }); g.fx('sparks', { pos: up(ch.pos, 2.1) }); } });
      ch.roll = 0; ch.idle('idle'); ch.play('leap', { dur: 0.6 });
      await g.arc(ch, [0, 8, -5], 0.6, { height: 1, land: true });
      g.sound('land_hard'); g.fx('land_dust', { pos: ch.pos }); g.shake(0.3); rope.remove(); horse.remove();
    } },

    { id: 'reveal', title: 'The Handsomest', film: [107, 127], stage: 'arr-keep', async run(g) {
      const ch = g.hero('charming:helmet', [0, 8, -5, N], { control: 'none' }); g.music('pompous'); g.ambience('keep');
      await g.cinema(async () => {
        ch.walk('court');
        g.cam.shot({ pos: [0, 8.6, -16], look: [0, 10.5, -8], fov: 50, dur: 3, to: { pos: [0, 9.5, -15] } });
        await say(g, 'reveal.1');
      });
      ch.place('court');
      frame(g, ch, 'medium', { angle: 0.3, zoom: 1.1 });
      await g.use(null, 'Remove helmet');
      await g.cinema(async () => {
        g.cam.frame(ch, 'medium', { angle: 0.3 });
        ch.play('hat_off'); await g.wait(0.5); ch.wear('armor'); g.sound('cloth');
      });
      g.cam.frame(ch, 'medium', { angle: 0.5 });
      await g.timing({ action: 'act', label: 'Toss that hair!', window: 2.2 });
      await g.cinema(async () => {
        g.slowmo(0.4, 1.6, true); g.sound('slow_in'); g.fx('sparkle', { actor: ch, color: '#ffe9a0' });
        g.cam.orbit(ch, { from: 0.8, to: -0.6, radius: 2.4, height: 1.65, up: 1.55, dur: 3, fov: 38 });
        await say(g, 'reveal.2'); g.slowmo(1);
        await line(g, 'reveal.3', 'low');
      });
      g.cam.frame(ch, 'medium', { angle: -0.8, zoom: 1.15 });
      ch.hold('spray'); over(ch, 'eat');
      await crank(g, { dur: 1.5, text: 'Freshen your breath: tap {act}', label: 'Spritz', gauge: 'Freshness', sound: 'hiss', color: '#7cc4ff', update: (v, dt, s) => { if (Math.floor(v * 4) > (s.q || 0)) { s.q = Math.floor(v * 4); g.fx('sneeze', { actor: ch, scale: 0.35, color: '#bfe8ff' }); } } });
      over(ch, null); ch.hold(null);
      await g.cinema(() => line(g, 'reveal.4', 'close', { angle: 0.7, zoom: 1.2 }));
    } },

    { id: 'climb', title: 'The Loftiest Spire', film: [127, 130], stage: 'arr-keep', async run(g) {
      const ch = g.hero('charming:armor', 'court', { kit: 'run', cam: { dist: 4.5, pitch: -0.4 } }); g.music('adventure'); g.ambience('keep');
      await g.cinema(async () => {
        ch.lookAt([-10, 40, -40]);
        await g.cam.shot({ pos: [3, 9.5, -6], look: [0, 10, -12], fov: 50, dur: 2.5, to: { look: [-10, 45, -42] } });
        ch.lookAt(null);
      });
      secret(g, 'puddle', 'Check reflection', 'Vanity puddle', 'secret.1', async () => { ch.play('hair_flip'); g.fx('ripple', { pos: [-10, 8.05, -16] }); });
      secret(g, 'egg', 'Inspect the egg', 'Dragon egg', 'secret.2', async () => { ch.play('recoil'); });
      g.coinLine([0, 8, -12], [0, 8, -26], 6); g.coinLine([11.5, 9, -11], [11.5, 15, -29], 7); g.coinLine([8, 16.5, -37.5], [-1, 21.5, -37.5], 5);
      chat(g, ['climb.1']);
      await g.reach('stair', { text: 'Climb to the highest tower', r: 2.5 });
      // Dodge falling masonry on the stairs.
      let next = 1, k = 0; const rocks = [];
      const stop = g.every(dt => {
        if ((next -= dt) <= 0 && ch.pos[1] > 9 && ch.pos[1] < 15.5) { next = 1.6; const p = [clamp(ch.pos[0] + g.rand.range(-1, 1), 9.8, 13.2), ch.pos[1] + 1, ch.pos[2] - 3]; p[1] = g.world.height(p[0], p[2]); const r = prop(g, 'fall' + k++, 'rock', up(p, 12), { size: [0.9, 0.9, 0.9] }); g.fx('shockwave', { pos: p, radius: 1.3, dur: 1, color: '#ff6030' }); rocks.push({ r, p, t: 0 }); }
        for (const q of rocks) if (!q.done) { q.t += dt; q.r.pos = up(q.p, 12 * (1 - q.t * q.t)); if (q.t >= 1) { q.done = true; q.r.remove(); g.fx('debris', { pos: q.p }); g.sound('impact_stone', { at: q.p }); if (Math.hypot(ch.pos[0] - q.p[0], ch.pos[2] - q.p[2]) < 1.2 && !g.auto) { ch.play('stumble'); g.shake(0.4); g.score(-20); g.toast('Mind the hair!', 1.2); } } }
      });
      await g.reach('landing', { text: 'Climb the stairs. Dodge the falling stones!', r: 2.5 });
      stop(); for (const q of rocks) q.r.remove();
      await g.use('tower', 'Enter the tower', { text: 'Reach the tower door' });
      await door(g, 'towerdoor'); await g.fadeOut(0.4);
    } },

    { id: 'chamber', title: 'The Slumbering Form', film: [130, 154], stage: 'arr-chamber', async run(g) {
      const ch = g.hero('charming:armor', 'start', { kit: 'stroll' }); g.music('romance', { level: 0.4 });
      const wolf = g.spawn('wolf', [0, 1.2, -5.7, S], { mode: 'fixed', pose: 'sit_floor', held: { hand_r: 'book' }, data: { seat: 0 } });
      over(wolf, 'read');
      await g.cinema(async () => { ch.walk([0, 0, 4, N]); await g.cam.shot({ pos: [5, 6.5, -6], look: [0, 1, 5], fov: 50, dur: 2.5, to: { pos: [4.5, 6, -5] } }); });
      chat(g, ['chamber.1']);
      g.coinLine([0, 0, 3], [0, 0, -1], 3);
      await g.use('veil', 'Draw the veil', { text: 'Approach the bed', r: 1.6 });
      await g.until(() => !g.line, 4);
      await g.cinema(async () => {
        ch.place([0.6, 0.5, -2.7, N]); ch.play('reach'); g.sound('cloth');
        g.cam.shot({ pos: [0, 2.4, 3], look: [0, 2, -5], fov: 40 });
        await g.prop('veil').to({ state: 1 }, 1.2);
        g.music('none', { fade: 0.1 }); g.sound('record_scratch');
        ch.place([0.7, 0.5, -2.6, -2.9]); over(wolf, null); wolf.lookAt(ch); ch.lookAt(wolf);
        const A = { wolf: [{ pos: [-0.5, 2.3, -2.6], look: wolf, fov: 30, drop: 0.12 }, { pos: [-0.6, 2.2, -3.4], look: wolf, fov: 32, drop: 0.1 }], charming: [{ pos: [-0.3, 2.3, -4.8], look: ch, fov: 36 }, { pos: [0.1, 2.3, -4.2], look: ch, fov: 32 }] };
        await converse(g, ['wolf.1', 'wolf.2', 'wolf.3', 'wolf.4', 'wolf.5', 'wolf.6', 'wolf.7'], A);
        g.music('comedy'); g.sound('sting_drama'); ch.emote('rage');
        aim(g, ch, [0.2, 2.2, -4.6], { fov: 34, dur: 0.4, ease: 'out', to: [0.3, 2.2, -4.25] });
        await say(g, 'wolf.8'); await g.wait(0.6);
        await g.fadeOut(0.5);
      });
    } },
  ] });
