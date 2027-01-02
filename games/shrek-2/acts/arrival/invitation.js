import lines from './lines/invitation.js';
import { chapter, npc, P, at, up, prop, say, chat, bark, banter, line, converse, face, glide, cut, door, shut, opened, secret, pick, vehicle, travel, N, S, E, W, lerp, mix } from './lib/kit.js';
import { carry, crank, strike, nerve } from './lib/games.js';

function band(g) {
  const h = npc(g, 'herald', 'herald', { held: { hand_r: 'scroll' } }), list = [];
  for (let i = 0; i < 8; i++) { const s = i % 2 ? 1 : -1, r = i >> 1; list.push(npc(g, i ? 'band' + i : 'trumpeter', 'herald:trumpeter', [s * 2.6, 0, 6 + r * 1.8, s > 0 ? W : E], { held: { hand_r: 'trumpet' }, name: i ? 'Trumpeter' : 'Percival' })); }
  return { h, list };
}
const couple = g => [g.hero('shrek', [0.9, 0, -5.5, S]), npc(g, 'fiona', [-0.9, 0, -5.5, S]), npc(g, 'donkey', [2.8, 0, -4.5, -0.4])];

export default chapter({ id: 'invitation', lines, stages: ['swamp'], cast: ['shrek', 'fiona', 'donkey', 'herald', 'herald:trumpeter', 'gingy', 'pinocchio', 'wolf', 'pig', 'pig:dieter', 'pig:heim', 'mouse', 'horse:white', 'dwarf:driver'], moves: ['play_trumpet'],
  scenes: [
    { id: 'fanfare', title: 'A Royal Summons', film: [417, 461], stage: 'swamp', variant: 'day', async run(g) {
      const [sh, fi, d] = couple(g), { h, list } = band(g); g.light('golden'); opened(g, 'door');
      for (const t of list) t.idle('play_trumpet');
      await g.cinema(async () => {
        g.music('fanfare'); g.sound('fanfare');
        await g.cam.shot({ pos: [0, 2.2, -7.5], look: [0, 1.5, 8], fov: 50, dur: 3.5, to: { pos: [0, 1.8, -2] } });
        g.music('none', { fade: 0.2 }); for (const t of list.slice(1)) t.idle('idle');
      });
      // Let the player be the over-eager soloist for a moment.
      g.possess(list[0], { control: 'none' });
      g.cam.shot({ pos: [0.6, 1.8, 4.6], look: [-2.6, 1.5, 6.2], fov: 45 });
      await crank(g, { dur: 2, text: 'You are Percival. Keep that solo going! Tap {act}', label: 'Toot', gauge: 'Solo', sound: 'fanfare_fail', color: '#ffd76a',
        update: (v, dt, s) => { const q = Math.floor(v * 5); if (q > (s.q || 0)) { s.q = q; g.fx('sound_rings', { pos: list[0].at(0, 1.6, 0.6) }); } } });
      g.possess(sh);
      await g.cinema(async () => {
        await h.walk([-1.6, 0, 5.6]); h.turn(list[0], true); h.play('slap'); g.sound('slap'); g.fx('bonk', { actor: list[0] }); list[0].idle('idle'); list[0].play('hit_head');
        await line(g, 'fanfare.1', 'medium', { from: list[0] });
        h.place(g.stageDef.marks.herald); g.music('pompous', { level: 0.3 });
        g.cam.shot({ pos: [3, 2.5, 8], look: [0, 1.6, -5], fov: 45 });
        sh.walk([0.9, 0, -1.5, S]); fi.walk([-0.9, 0, -1.5, S]); d.walk([3, 0, -1, -0.3]); await g.wait(2.5);
      });
      sh.place([0.9, 0, -1.5, S]); fi.place([-0.9, 0, -1.5, S]); d.place([3, 0, -1, -0.3]);
      await g.use(h, 'Hear the summons', { text: 'Approach the royal messenger', r: 4 });
      sh.place([0.9, 0, 0.5, S]); fi.place([-0.9, 0, 0.5, S]);
      await g.cinema(async () => {
        const A = { herald: [{ pos: [0, 1.9, 1.2], look: h, fov: 38 }, { pos: [-1.4, 1.7, 1.8], look: h, fov: 34 }, { pos: [0.6, 1.75, 2.4], look: h, fov: 30 }, { pos: [1.6, 2.3, 5.2], look: [0, 1.6, 0.5], fov: 48 }] };
        await converse(g, ['summons.1', 'summons.2', () => { h.lookAt(sh); g.sound('record_scratch', { vol: 0.4 }); }, 0.5, 'summons.3', 'summons.4'], A);
      });
    } },

    { id: 'argue', title: 'Not Happening', film: [461, 523], stage: 'swamp', variant: 'day', async run(g) {
      const [sh, fi, d] = couple(g), { h, list } = band(g); g.light('golden'); opened(g, 'door'); g.music('awkward');
      sh.place([1, 0, -3, -0.6]); fi.place([-1, 0, -3, 0.6]); d.place([3, 0, -2.5, -0.8]);
      const A = { shrek: ['medium', 'ots', 'close'], fiona: ['medium', 'close', 'medium'], '*': 'two' };
      const talk = l => converse(g, l === 'argue2' ? ['argue2.1', 'argue2.2'] : l, A, { from: { shrek: 'fiona', fiona: 'shrek' } });
      let heat = 0;
      const jab = async grp => { await pick(g, grp, { prompt: 'Shrek digs in his heels', from: fi }); heat++; g.meter('Hot water', heat / 3, { color: '#e8604a' }); g.intensity(0.4 + heat * 0.2); g.score(25); fi.emote('angry'); };
      await g.cinema(async () => {
        await line(g, 'react.1', 'close'); await line(g, 'react.2', 'close'); await line(g, 'react.3', 'medium');
        g.cam.shot({ pos: [0.5, 2, 3], look: [0.5, 1.5, -3], fov: 45 }); await say(g, 'react.4');
        face(sh, fi); await line(g, 'react.5', 'close', { from: fi });
        g.music('argument', { level: 0.4 });
        await talk('argue1'); await jab('pick1'); await talk('argue2');
        g.cam.shot({ pos: [0, 2.4, -1.5], look: [0, 1.5, 5], fov: 45 }); await say(g, 'argue2.3');
        h.run([0, 0, 30]); list.forEach((t, i) => t.run([(i % 2 ? 1 : -1) * 1.5, 0, 32])); await g.wait(1.5);
        h.remove(); list.forEach(t => t.remove());
        await talk(['argue2.4']); await jab('pick2'); await talk('argue3'); await jab('pick3');
        g.meter(null);
        await talk(['argue4.1', 'argue4.2', 'argue4.3']);
      });
      g.cam.frame(sh, 'low', { from: fi });
      await crank(g, { dur: 1.5, text: 'Put your foot down! Tap {act}', label: 'Insist', gauge: 'Stubbornness', color: '#e8604a', sound: 'grunt' });
      await g.cinema(async () => {
        sh.play('stomp'); g.shake(0.4); g.fx('dust', { pos: sh.pos });
        await line(g, 'argue4.4', 'close', { from: fi, push: 0.2 }); g.music('none', { fade: 0.05 });
      });
    } },

    { id: 'pack', title: 'End of Discussion', film: [523, 539], stage: 'swamp', variant: 'day', async run(g) {
      const sh = g.hero('shrek', [0, 0, -6, S]); g.light('golden'); g.music('comedy'); opened(g, 'door');
      const v = vehicle(g, 'cart', 'onion', [10, 0, 8, 0.7]);
      const d = npc(g, 'donkey', v.pos); d.ride(v, 'back', { pose: 'idle', yaw: Math.PI });
      const fi = npc(g, 'fiona', [...v.at(2.4, 0, 0), v.yaw + E]);
      await g.cinema(async () => { g.cam.shot({ pos: v.at(5, 2.5, -5), look: v.at(0, 2, -1), fov: 45 }); await say(g, 'pack.1'); await line(g, 'pack.2', 'medium', { from: sh }); await line(g, 'pack.3', 'close'); });
      secret(g, 'outhouse', 'Check the outhouse', 'Road wax', 'secret.1');
      const B = banter(g);
      const spots = [[-4, 0, -5], [5, 0, -6.5], [-6, 0, 3]];
      const bags = spots.map((p, i) => prop(g, 'bag' + i, 'suitcase', [...p, i], { size: [0.8, 0.6, 0.35], data: { v: i } }));
      const squat = [['gingy', 'gingy'], ['pig', 'pig'], ['pig2', 'pig:dieter'], ['pig3', 'pig:heim'], ['wolf', 'wolf'], ['mouse', 'mouse'], ['mouse2', 'mouse'], ['mouse3', 'mouse']];
      const rush = (from, to, words) => {
        squat.slice(from, to).forEach(([id, ref], i) => { const a = npc(g, id, ref, [-14 - i, 0, 4 + i * 1.2, E]); g.side(async () => { await g.wait(i * 0.4); await a.go([[-3, 0, -3], [0, 0, -7.6]], { speed: 5, timeout: 8 }); if (id === 'mouse') { a.play('trip'); g.sound('bonk'); await g.wait(1); } a.remove(); }); });
        if (words) B(words);
      };
      const pin = npc(g, 'pino', 'pinocchio', [-8, 0, -1, E], { name: 'Pinocchio' });
      secret(g, pin, 'Question Pinocchio', 'Cross his heart', 'secret.2', async () => { g.tween(2, u => pin.effect('nose', u)); g.sound('slide_whistle'); });
      g.coinLine([0, 0, -3], [7, 0, 5], 5, { kind: 'onion' });
      const words = [[0, 1, 'squatters.1'], [1, 5, 'squatters.2'], [5, 8, 'squatters.3']];
      await carry(g, bags.map((b, i) => ({ prop: b, label: 'Grab suitcase', onGet: () => rush(...words[i]),
        onDrop: (g, n) => { b.set({ pos: v.at(n % 2 ? 0.5 : -0.5, 0.9 + (n > 2 ? 0.5 : 0), -1.6), yaw: v.yaw }); if (n === 2) { g.sound('ceramic_break', { at: [0, 0, -9] }); B('squatters.4'); } } })),
        v.at(2, 0, -1.5), { text: 'Fetch the luggage', dropText: 'Load it onto the onion carriage', counter: 'Suitcases' });
      await B.done(6);
      g.hook('party', true); g.music('fiesta', { level: 0.5 }); g.fx('confetti', { pos: [0, 2.5, -7.5] });
      await g.use(v.at(1.8, 0, 0.5), 'Climb aboard', { text: 'Board the carriage', r: 2.5 });
      await g.cinema(async () => {
        sh.show(false); fi.show(false);
        g.cam.shot({ pos: v.at(3, 2.6, -5), look: d, fov: 40, dur: 4, to: { pos: [4, 9, 26], look: [14, 1, 14] } });
        await say(g, 'go.1');
        travel(g, v, [[16, 0, 16], [22, 0, 30]], 6); await g.wait(3); await g.fadeOut(0.5);
      });
    } },
  ] });
