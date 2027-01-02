import lines from './lines/journey.js';
import { chapter, fit, narrow, GOLDEN, npc, P, at, up, prop, say, chat, bark, banter, line, converse, sit, vehicle, ids, T, N, S, E, W, lerp, mix, clamp } from './lib/kit.js';
import { drive, echo, nerve } from './lib/games.js';
import { C } from './lib/hud.js';
import { ROADS } from './stages/arr-road.js';

async function leg(g, name, o) {
  const r = ROADS[name], v = vehicle(g, 'cart', 'onion', [...r.R.at(4), r.R.yaw(4)]);
  const sh = g.hero('shrek', r.R.at(4), { kit: 'rider' }); sh.ride(v, 'a'); sh.show(false);
  const fi = npc(g, 'fiona', v.pos); fi.ride(v, 'b'); fi.show(false);
  const d = npc(g, 'donkey', v.pos); d.ride(v, 'back', { pose: 'idle' });
  g.vars.calm ??= 1;
  o.signs.forEach(([dist, miles], i) => prop(g, 'sign' + i, 'sign', [...r.R.side(dist, r.half + 1.2), r.R.yaw(dist) + Math.PI - 0.5], { size: [2.4, 2.6, 0.2], data: { text: 'FAR FAR AWAY', sub: `${miles} MILES` } }));
  const B = banter(g); let n = 0;
  const gauges = [{ label: "Shrek's patience", v: g.vars.calm, color: C.green }, { label: o.label, v: 0, color: C.gold }];
  const to = o.to || 290;
  g.music(o.music || 'travel', { level: o.level ?? 0.6 });
  if (o.secret) {
    const p = r.R.side(o.secret, -r.half + 1.2);
    prop(g, 'scenic', 'sign', [...r.R.side(o.secret - 12, -r.half - 1), r.R.yaw(o.secret) + Math.PI + 0.5], { size: [1.6, 2, 0.2], data: { text: 'SCENIC', sub: 'ROUTE' } });
    g.coins([p], { kind: 'star', value: 5, lift: 1.3, onGet: () => { g.secret('The scenic route'); B('secret.1'); } }); g.pickups.at(-1).hidden = true;
  }
  await drive(g, v, { route: r.R, from: 4, to, half: r.half, tune: { ...T.cart, ...(o.tune || {}) }, blocks: r.blocks, clear: o.side, gauges, text: o.text, jumpLabel: 'Hop', boostLabel: 'Giddy up', botBoost: false,
    bumpFx: o.bumpFx || 'dust', coinKind: 'coin',
    makeBlock: (kind, p, yaw) => prop(g, 'b' + n++, kind === 'low' ? o.low : o.high, [...p, yaw], { size: kind === 'low' ? [4.4, 0.7, 1] : [2.2, 2, 2.2] }),
    marks: o.marks.map(([dist, what]) => [dist, typeof what === 'function' ? what : () => { B(what); B(() => { g.vars.calm = Math.max(0.1, g.vars.calm - 0.12); }); }]),
    onBump: s => { g.vars.calm = Math.max(0.05, g.vars.calm - 0.08); if (B.idle()) B(['bump.1', 'bump.2', 'bump.3'][(s.bumps - 1) % 3]); },
    cam: (cam, s) => { if (o.side && s.d > o.side[0] && s.d < o.side[1]) { cam.pos = r.R.side(s.d + 2, o.side[2], o.side[3]); cam.pos[1] = Math.max(cam.pos[1], r.terrain(cam.pos[0], cam.pos[2]) + 1.5); cam.look = up(v.pos, 1.8); cam.fov = 45; return true; } return false; },
    update: s => { gauges[0].v = g.vars.calm; gauges[0].color = g.vars.calm < 0.4 ? C.red : C.green; gauges[1].v = s.d / to; } });
  await B.done(5);
  await g.fadeOut(0.35);
}

function cabin(g) {
  const sh = sit(g.hero('shrek', 'shrek', { control: 'none' }), null, 0.5), fi = sit(npc(g, 'fiona', 'fiona'), null, 0.5), d = npc(g, 'donkey', 'donkey', { mode: 'fixed' });
  d.pos[1] = 0.45;
  g.every(() => { g.cam.sway = 1.5; });
  return { sh, fi, d };
}
const FRONT = { pos: [0, 1.6, 2.3], look: [0, 1.3, -1], fov: 52, fit: 3.4 };
const front = g => (narrow(g) ? g.cam.shot({ pos: [0, 1.7, 3.0], look: FRONT.look, fov: fit(g, FRONT.fov, 3.1, 4) }) : g.cam.shot(FRONT));
const ANG = { '*': FRONT, donkey: [{ pos: [0.3, 1.9, 0.6], look: [0, 1.75, -1.4], fov: 40 }, FRONT], shrek: [{ pos: [-0.2, 1.6, 1.2], look: [0.95, 1.5, -0.9], fov: 40 }, FRONT], fiona: [{ pos: [0.2, 1.55, 1.2], look: [-0.95, 1.38, -0.9], fov: 40 }, FRONT] };

export default chapter({ id: 'journey', lines, vars: { calm: 1 }, stages: ['arr-road', 'arr-cabin'], cast: ['shrek', 'fiona', 'donkey', 'horse:white', 'dwarf:driver'], fx: ['rain', 'snow', 'waterfall'],
  scenes: [
    { id: 'country', title: 'Seven Hundred Miles', film: [539, 572], stage: 'arr-road', variant: 'country', run: g => leg(g, 'country', { label: 'Countryside', low: 'haybale', high: 'haystack', text: 'Drive the onion! Steer with {move}, {jump} to hop bumps',
      signs: [[60, 700], [230, 650]], secret: 170, marks: [[10, 'start'], [150, 'ask1'], [240, 'calm.2']], side: [200, 235, 14, 3] }) },
    { id: 'rain', title: 'Rainy Pass', film: [572, 578], stage: 'arr-road', variant: 'rain', run: g => leg(g, 'rain', { label: 'Mountain pass', low: 'mud', high: 'boulder', to: 230, bumpFx: 'mud_splash', music: 'travel', level: 0.4, text: 'Mind the mud and rocks',
      signs: [[50, 512]], marks: [[20, 'ask2'], [100, () => { g.fx('lightning', { pos: [30, 40, -150] }); g.sound('thunder'); g.flash(0.4); }], [130, 'calm.3']] }) },
    { id: 'snow', title: 'Snowy Ledge', film: [578, 586], stage: 'arr-road', variant: 'snow', run: g => leg(g, 'snow', { label: 'Snow ledge', low: 'snowdrift', high: 'rock', to: 240, bumpFx: 'snow_puff', text: 'Careful on the icy ledge', tune: { steerRespPerSec: 3.5 },
      signs: [[40, 348]], marks: [[20, 'ask3'], [140, 'calm.1']] }) },
    { id: 'falls', title: 'Waterfall Bridge', film: [586, 591], stage: 'arr-road', variant: 'falls', run: g => leg(g, 'falls', { label: 'Waterfalls', low: 'log', high: 'boulder', to: 290, level: 0.8, text: 'Onward over the falls',
      signs: [[40, 120], [250, 12]], marks: [[15, 'ask4'], [200, 'ask5']], side: [125, 175, 30, 9] }) },

    { id: 'cabin', title: 'Quit Copying Me', film: [591, 630], stage: 'arr-cabin', async run(g) {
      const { sh, fi, d } = cabin(g); g.music('comedy', { level: 0.4 });
      front(g);
      await g.cinema(() => converse(g, ['mimic.1', 'mimic.2'], ANG));
      front(g);
      const DIR = { left: -0.5, right: 0.5, up: 0, down: 0 };
      const act = (a, dir) => { a.yaw = DIR[dir]; a.play({ left: 'dodge_l', right: 'dodge_r', up: 'cheer', down: 'duck' }[dir], { upper: true, dur: 0.5 }); };
      await echo(g, { rounds: [2, 3], watch: 'Watch Donkey…', text: 'Copy Donkey with {move}', sound: 'boing', onShow: dir => act(d, dir), onDo: dir => act(sh, dir),
        onRound: r => { if (r === 1) chat(g, ['mimic.3', 'mimic.4']); }, onMiss: () => d.play('laugh') });
      sh.yaw = d.yaw = 0;
      await g.until(() => !g.line, 6);
      await g.cinema(() => converse(g, ['mimic.5', 'mimic.6', ...g.group('bored')], ANG));
    } },

    { id: 'pop', title: 'Five Minutes', film: [630, 672], stage: 'arr-cabin', async run(g) {
      const { sh, fi, d } = cabin(g); g.music('none'); front(g);
      const pokes = []; for (let t = 1; t < 13; t += t < 6 ? 1.1 : 0.6) pokes.push([t, () => { g.sound('cork', { rate: 1.3 + g.rand() * 0.3, vol: 0.7 }); d.play('nod', { dur: 0.3 }); g.fx('bubble_pop', { pos: d.eye, scale: 0.4 }); sh.emote('angry', clamp(0.3 + t / 13)); }]);
      await nerve(g, { dur: 13, pokes, text: 'Donkey keeps popping. Hold {act} to breathe, release to recover', label: 'Breathe', gauge: 'Patience', breakable: true,
        update: (s, dt, on) => { g.grade({ vignette: (1 - s.v) * 0.8 }); sh.roll = on ? 0 : Math.sin(s.t * 40) * (1 - s.v) * 0.02; } });
      sh.roll = 0; g.grade({ vignette: 0 });
      await g.cinema(async () => {
        g.shake(0.5); g.sound('sting_drama'); await converse(g, ['pop.1'], { shrek: ANG.shrek[0] });
      });
      g.cam.shot(ANG.shrek[0]);
      await g.timing({ kind: 'mash', action: 'act', label: 'Lose it!', count: 8 });
      await g.cinema(async () => {
        g.shake(0.6); await converse(g, ['end.1'], { shrek: { pos: [0.6, 1.6, 0.4], look: [0.95, 1.55, -0.9], fov: 40 } });
        g.music('kingdom'); g.hook('vista', true); g.light('golden', GOLDEN, 1);
        await converse(g, ['end.2', 'end.3'], { fiona: ANG.fiona[0], donkey: ANG.donkey[0] });
        fi.turn(2.6); sh.turn(-2.6); d.show(false);
        await g.cam.shot({ pos: [0, 1.7, 1.5], look: [0, 1.8, -3], fov: 50, dur: 2.5, to: { pos: [0, 1.9, -1.6], look: [0, 2.6, -10] } });
        await g.fadeOut(0.5, [1, 0.9, 0.7]);
      });
    } },
  ] });
