import lines from './lines/betrayal.js';
import { chapter, sit, stand, pin, react, lookAll, idle, glide, carry, drop, prop, breakables, thud, bonk, chat, shot, move, frame, line, scene, intro, fix, unfix, beat, mustQte, go, act, extra, trail, end, exit, facing, local, yawTo, dist2, N, S, E, W } from './lib/kit.js';
import { micro, calls } from './lib/games.js';
import { stride, whack } from './lib/games2.js';
import { LADIES, tell } from './lib/party.js';
import { BRAZIERS } from './sets/catacombs.js';
import { HIDE, ROUTE } from './sets/courtyard.js';

const CAM = { cam: { dist: 5, pitch: -0.32 } }, DARK = { cam: { dist: 4.4, height: 1.9, pitch: -0.36 }, speed: 0.9 };
const FILE = ['lillian', 'cinderella', 'snow', 'rapunzel', 'doris', 'beauty'];

// Fiona and her six companions.
function party(g, at, o = {}) {
  const w = g.where(at), P = { fiona: g.hero('fiona', at, o.hero || CAM) };
  FILE.forEach((c, i) => { P[c] = g.spawn(c, g.world.spot(local(w.pos, w.yaw || 0, (i % 2 ? 0.8 : -0.8), 0, -1.8 - i * 1.1), 0.4), { yaw: w.yaw || 0 }); });
  P.all = FILE.map(c => P[c]);
  if (o.torch) { P.fiona.hold('torch'); g.call('carry', 'fiona'); }
  return P;
}
// Companions walk in Fiona's footsteps, two abreast, so nobody snags on corners.
function conga(g, P, list = P.all, o = {}) {
  const lead = P.fiona, crumbs = [[...lead.pos]]; let on = true, members = [...list];
  for (let i = 1; i < 30; i++) crumbs.unshift(lead.at(0, 0, -i * 0.5));
  const stop = g.every(dt => {
    if (!on) return;
    if (dist2(crumbs[crumbs.length - 1], lead.pos) > 0.4) { if (dist2(crumbs[crumbs.length - 1], lead.pos) > 8) { crumbs.length = 0; for (let i = 30; i > 0; i--) crumbs.push(lead.at(0, 0, -i * 0.5)); } crumbs.push([...lead.pos]); if (crumbs.length > 80) crumbs.shift(); }
    members.forEach((a, i) => {
      if (a.removed || a.mount) return;
      const back = Math.round(((o.gap || 2.6) + Math.floor(i / 2) * 1.5) / 0.45), k = Math.max(0, crumbs.length - 1 - back), c = crumbs[k], n = crumbs[Math.min(crumbs.length - 1, k + 1)];
      const yaw = dist2(c, n) > 0.01 ? yawTo(c, n) : lead.yaw, side = (i % 2 ? 1 : -1) * (o.spread ?? 0.6);
      let to = local(c, yaw, side, 0, 0); if (!g.world.walkable(c, to, 0.3)) to = c;
      const d = dist2(a.pos, to);
      if (d > 14) { a.place(g.world.spot(to, 0.3)); return; }
      if (d > 0.25) { const v = Math.min(o.max || 10, Math.max(lead.speed * 1.05, 1.5) + d * 1.5), s = Math.min(d, v * dt) / d; a.yaw = yawTo(a.pos, to); a.pos[0] += (to[0] - a.pos[0]) * s; a.pos[2] += (to[2] - a.pos[2]) * s; a.speed = v; a.moveDir = [Math.sin(a.yaw), 0, Math.cos(a.yaw)]; }
      else { a.speed = 0; if (dist2(a.pos, lead.pos) > 0.5) a.turn(lead); }
    });
  });
  return { stop() { on = false; members.forEach(a => { a.speed = 0; }); }, go() { on = true; members.forEach(a => a.turn(null)); }, drop(a) { members = members.filter(m => m !== a); a.speed = 0; }, add(a) { if (!members.includes(a)) members.push(a); }, end: stop };
}
// Arrange the party for a conversation: Fiona in front, the rest fanned behind her.
function muster(g, P, c, yaw, list = P.all) {
  P.fiona.place([...c, yaw]);
  const slots = [[-1.3, -1.6], [1.3, -1.7], [-0.4, -2.8], [2.2, -3.0], [-2.2, -3.1], [0.9, -3.9]];
  list.forEach((a, i) => { const [r, f] = slots[i % 6]; a.place([...g.world.spot(local(c, yaw, r, 0, f), 0.35), yaw + (r > 0 ? -0.25 : 0.25)]); a.speed = 0; });
}
const sleepOn = (g, P) => { P.beauty.emote('sleep'); carry(P.beauty, P.doris, { off: [0, 0.95, 0.55], socket: null, yaw: 1.57 }); P.doris.pose('carry'); };
// A squabble covered from the cistern side: the speaker opens up toward the camera.
function bicker(g, id, a, to, anim) {
  const d = Math.sign(to.pos[0] - a.pos[0]) || 1; a.turn(d * 2.3, true); to.turn(-d * 2.3, true);
  g.cam.shot({ pos: [a.pos[0] + d * 1.3, 1.75, a.pos[2] - 2.3], look: [a.pos[0], 1.35, a.pos[2]], fov: 40, dur: 4, linear: true, to: { pos: [a.pos[0] + d * 1.2, 1.75, a.pos[2] - 2.1] }, single: true });
  a.look(to); to.look(a); return g.say(id, { anim, gap: g.quick ? 0 : 0.2 });
}
const wakeUp = (g, P, at) => { drop(g, P.beauty, at); P.beauty.emote('angry'); P.doris.pose('idle'); };
const lightAll = g => BRAZIERS.forEach((_, i) => g.call('brazier', i));
const openGate = g => { g.prop('grate').set({ state: 1 }); g.world.enable('grate', false); };
const lowerBridge = g => { g.prop('bridge').set({ state: 1 }); g.world.enable('gap', false); };
const say = (g, id, o) => tell(g, id, o?.kind || 'medium', o);

// Villains at work on the set.
function workers(g) {
  const W_ = [];
  [[-21, -6.5, 0.4], [-19.5, -7.5, 2.8], [-23.5, -6, 3.4], [-14, 18.8, 0], [-2, 16.8, 0], [11, 9.8, 0]].forEach(([x, z, y], i) => W_.push(g.spawn('dw' + i, 'dwarf:evil', [x, 0, z, y], { base: i % 2 ? 'scrub' : 'hammer_work', held: i % 2 ? 'paintbrush' : 'hammer', seed: i + 2 })));
  [[-8, 2, -14, 0.3], [4, 2, -16, -0.5], [-16, 2, -14, 1]].forEach(([x, y, z, r], i) => W_.push(g.spawn('hand' + i, i % 2 ? 'pirate' : 'actor:stagehand', [x, y, z, r], { base: 'hammer_work', held: 'hammer', mode: 'fixed' })));
  // Two stagehands haul the pantomime dragon back and forth.
  const dr = prop(g, 'dragon', 'c-propdragon', [-10, 0, -6, E], { size: [1.5, 3, 4] });
  const bearers = [0, 1].map(i => g.spawn('bearer' + i, 'actor:stagehand', [-10, 0, -6], { mode: 'fixed', base: 'carry_walk', seed: 7 + i }));
  let t = 0;
  g.every(dt => { t += dt; const u = Math.sin(t * 0.12), dir = Math.cos(t * 0.12) > 0 ? 1 : -1; dr.pos = [-4 + u * 12, Math.abs(Math.sin(t * 5)) * 0.06, -6]; dr.rot[1] = dr.yaw = dir > 0 ? E : W; bearers.forEach((b, i) => { b.pos = local(dr.pos, dr.rot[1], i ? 0.75 : -0.75, 0, i ? -1.2 : 0.6); b.pos[1] = 0; b.yaw = dr.rot[1]; b.speed = 1.4; }); });
  let n = 0; g.every(dt => { if ((n -= dt) <= 0) { n = g.rand.range(0.8, 2); const w = g.rand.pick(W_); g.sfx(g.rand.pick(['knock', 'thud', 'creak']), { at: w, vol: 0.25 }); } });
  return W_;
}

// The ambush in the entrance hall.
function ambush(g) {
  const P = party(g, [0, 0, 9, N]), fi = P.fiona, rest = P.all.filter(a => a !== P.rapunzel);
  const ch = g.spawn('charming', [0.45, 0, -5.5, -0.4]), rap = P.rapunzel; rap.place([-0.45, 0, -5.5, 0.5]);
  const guards = g.extras('gd', 'knight:evil', [[-7, 0, -4], [7, 0, -4], [-7, 0, 2], [7, 0, 2], [-6, 0, 7], [6, 0, 7], [-3, 0, -9], [3, 0, -9]], { held: 'halberd', visible: false });
  const ring = [[-4, -1], [4, -1], [-4.2, 2.5], [4.2, 2.5], [-3, 6], [3, 6], [-3.4, -3.2], [3.4, -3.2]];
  const onF = (k = 'medium') => frame(g, fi, k, { angle: 0.25 }), onC = (k = 'medium') => frame(g, ch, k, { angle: -0.3 }), onR = (k = 'medium') => frame(g, rap, k, { angle: 0.3 });
  const couple = () => move(g, [0.3, 1.6, -2.4], [0.2, 1.6, -2.8], [0, 1.4, -5.5], 5, { fov: 42 });
  const group = () => shot(g, [0.5, 2.6, -3.2], [0, 1.3, 3], { fov: 50 });
  const form = () => { muster(g, P, [0, 0, 1.5], N, rest); };
  const post = () => guards.forEach((a, i) => { a.show(true); a.place(facing([ring[i][0], 0, ring[i][1]], [0, 0, 2.5])); a.pose('fight_idle'); });
  return { P, fi, rest, ch, rap, guards, ring, onF, onC, onR, couple, group, form, post };
}

export default chapter({
  id: 'betrayal', lines, cast: ['fiona', 'lillian', ...LADIES, 'charming', 'knight:evil', 'knight:royal', 'dwarf:evil', 'actor:stagehand', 'pirate'],
  beats: [
    { id: 'descent', title: 'Into the Dark', film: [2974, 3010], set: 'c-catacombs', async run(g) {
      const P = party(g, [-2, 0, 34, N], { hero: DARK, torch: true }), fi = P.fiona;
      P.all.forEach((a, i) => a.place([-2.8 + (i % 2) * 1.5, 0, 36 + Math.floor(i / 2) * 1.6, N]));
      sleepOn(g, P);
      g.music('sneak', { level: 0.4 });
      await intro(g, 'intro.1', { pos: [1.5, 3.2, 22], look: [-2, 1.5, 36], to: { pos: [0.5, 2.2, 29], look: [-2, 1.5, 35] }, fov: 50, reframe: false });
      const C = conga(g, P, P.all.filter(a => a !== P.beauty), { spread: 0.6 });
      let z = 0; g.every(dt => { if (P.beauty.mount && (z -= dt) <= 0) { z = 3; g.fx('zzz', { pos: P.beauty.top }); } });
      trail(g, [[-2, 0, 32], [-2, 0, 27]], 5);
      await go(g, [-2, 0, 27], 'Lead the princesses through the catacombs', { chat: ['tunnel.1'], r: 2 });
      // cobwebs
      const web = prop(g, 'web', 'c-cobweb', [-2, 0, 25], { data: { w: 4 } });
      g.world.enable('web', true);
      await act(g, [-2, 0, 26], 'Burn away the cobwebs', 'Clear the cobwebs', { r: 2.5 });
      await micro(g, { verb: 'Burn!', text: 'Wave the torch through the cobwebs', kind: 'alt', n: 6, label: 'Sweep left and right', sfx: 'fire_whoosh', hint: 'Sweep {move} left and right', onStep() { fi.anim('slash', { dur: 0.3 }); g.fx('flame_puff', { pos: [-2 + g.rand.range(-1, 1), 1.8, 25], scale: 0.6 }); } });
      web.remove(); g.world.enable('web', false); g.fx('smoke_puff', { pos: [-2, 1.5, 25] });
      trail(g, [[-2, 0, 23], [-2, 0, 13], [-1, 0, 10]], 6);
      breakables(g, [[-3.3, 0, 18], [-0.8, 0, 15]], 'barrel');
      await go(g, [0, 0, 9.5], 'Press on into the cistern hall', { chat: ['tunnel.2'], r: 2.5 });
      C.stop();
      await scene(g, async () => {
        // Lined up along the south wall, cameras on the cistern side.
        fi.place([4.2, 0, 8.6, -2.0]); P.rapunzel.place([2.2, 0, 9.8, -2.5]); P.snow.place([0.2, 0, 9.6, 2.8]); P.doris.place([-3.6, 0, 10.2, 2.6]); P.lillian.place([1.2, 0, 11.2, N]); P.cinderella.place([-5.2, 0, 9.4, 2.4]);
        wakeUp(g, P, [-1.8, 0, 9.8, 2.5]);
        shot(g, [0, 2.2, 4.2], [0, 1.4, 9.8], { fov: 55 }); P.beauty.anim('yawn', { dur: 0.8 }); await beat(g, 0.7);
        await bicker(g, 'tunnel.3', P.beauty, P.snow);
        await bicker(g, 'tunnel.4', P.snow, P.beauty, 'hair_flip');
        await bicker(g, 'tunnel.5', P.rapunzel, P.snow, 'shrug');
      });
      // Break up the squabble.
      fi.place([3.6, 0, 8.4, -2.2]); fix(g, [1, 2.4, 4.0], [1, 1.3, 9.6], { fov: 55, keep: [fi, P.snow, P.rapunzel] });
      P.snow.pose('talk_angry'); P.rapunzel.pose('talk_angry'); P.beauty.pose('arms_crossed');
      await calls(g, { text: 'Keep the peace between the princesses', window: 2.8, gap: 0.7, labels: { attack: 'Shush', jump: 'Step between', heavy: 'Glare' },
        calls: [{ a: 'attack', text: 'Snow is getting loud. Shush her!', who: P.snow }, { a: 'jump', text: 'Rapunzel is squaring up. Step between them!', who: P.rapunzel }, { a: 'heavy', text: 'Give them all your sternest glare', who: P.beauty }],
        onCall(g, c) { g.fx('anger', { pos: c.who.top }); },
        onStep(g, i, ok, c) { fi.anim({ attack: 'shush', jump: 'shove', heavy: 'roar' }[c.a], { dur: 0.7 }); if (ok) { c.who.anim('recoil'); c.who.emote('sheepish'); } else { c.who.anim('tantrum'); g.fx('anger', { pos: c.who.top }); } } });
      P.all.forEach(a => { a.pose('idle'); a.emote('neutral'); });
      await g.scene(async () => {
        P.snow.turn(2.5, true); P.rapunzel.turn(-2.5, true);
        await bicker(g, 'tunnel.6', P.snow, P.rapunzel);
        P.rapunzel.anim('gasp'); P.rapunzel.emote('rage');
        P.lillian.place([1.2, 0, 10.6, N]); P.snow.place([-0.3, 0, 9.8, 2.2]); P.rapunzel.place([2.7, 0, 9.8, -2.2]);
        await say(g, 'tunnel.7', { angle: 0.1, anim: 'point' });
        react([P.snow, P.rapunzel], 'sigh', 'angry');
        shot(g, [1, 2.2, 4.5], [1, 1.4, 9.8], { fov: 50 }); await beat(g, 1.2);
      });
    } },

    { id: 'cistern', title: 'Light the Way', film: [3010, 3018], set: 'c-catacombs', async run(g) {
      const P = party(g, [0, 0, 9, N], { hero: DARK, torch: true }), fi = P.fiona;
      muster(g, P, [0, 0, 9], E); fi.turn(N, true);
      g.music('sneak', { level: 0.45 });
      g.secret('cistern', 'secret');
      trail(g, [[-6, 0, 8], [-10, 0, 4], [-15, 0, 0]], 4);
      breakables(g, [[-10.5, 0, 5.5], [10.5, 0, -6], [-5, 0, -10.5], [6, 0, 10.8]], ['barrel', 'crate']);
      // Three stragglers have wandered off into the dark.
      const lost = [[P.cinderella, [-10, 0, -7]], [P.snow, [10, 0, 7.5]], [P.rapunzel, [5.6, 0, -10.4]]];
      const C = conga(g, P, [P.lillian, P.doris, P.beauty]);
      lost.forEach(([a, p]) => { a.place(facing(p, [0, 0, 0])); a.pose('cower'); a.emote('fear'); });
      chat(g, 'plan.1');
      const map = {}; BRAZIERS.forEach(([x, z], i) => { map['b' + i] = { at: [x, 0, z], label: 'Light the brazier' }; });
      const lines_ = ['Cinderella stops mourning her slippers.', 'Snow White agrees to keep walking. For now.', 'Rapunzel was whispering to someone. Odd.'];
      await g.useAll(map, { text: 'Light the braziers and gather the stragglers', count: 'Braziers', r: 2.6, each: async k => {
        const i = +k[1], [x, z] = BRAZIERS[i], [a] = lost[i];
        fi.turn([x, 0, z]); fi.anim('use'); g.call('brazier', i); g.sfx('fire_ignite'); g.fx('flame_puff', { pos: [x, 1.5, z], scale: 0.8 });
        a.pose('idle'); a.emote('smile'); a.anim('cheer_once'); g.toast(lines_[i]); C.add(a); g.score(50, 'rescue');
      } });
      extra(g, [-16, 0, 2.5], 'Sniff the glowing mushrooms', () => { fi.anim('sniff'); g.fx('stink', { pos: [-16, 0.5, 3] }); g.toast('Earthy. Shrek would love these.'); });
      await act(g, 'gate', 'Haul up the portcullis', 'Open the portcullis');
      C.stop(); fi.place([10.8, 0, 0, E]); fi.pose('tug');
      fix(g, [6.5, 3, 5], [12.5, 2.2, 0], { fov: 55, tall: 1 });
      const grate = g.prop('grate');
      await g.game('mash', { text: 'Heave the rusty portcullis up', label: 'Heave', count: 14, sfx: 'chain', quiet: true, onTick(g, s) { grate.state = s.v * 0.9; } });
      fi.pose('idle'); openGate(g); g.sfx('gate'); g.shake(0.3);
      await g.scene(async () => {
        muster(g, P, [10.5, 0, 0], W); fi.turn(-1.9, true);
        shot(g, [7.6, 1.8, -1.2], fi, { fov: 45 }); await line(g, 'plan.2', null, { anim: 'point' });
      });
    } },

    { id: 'crossing', title: 'The Way Out', film: [3018, 3040], set: 'c-catacombs', async run(g) {
      lightAll(g); openGate(g);
      const P = party(g, [16, 0, 0, E], { hero: DARK, torch: true }), fi = P.fiona;
      g.music('sneak', { level: 0.45 });
      const C = conga(g, P);
      const crank = prop(g, 'crank', 'c-crank', [21, 0, 3, E], { scale: 1.3 });
      await act(g, [20, 0, 2.4], 'Work the crank', 'Lower the drawbridge', { r: 2.2 });
      C.stop(); muster(g, P, [14.5, 0, 0.5], E); fi.place([20, 0, 2.6, E]); fi.pose('push');
      fix(g, [17.2, 2.9, -3.0], [23.5, 1.3, 1.2], { fov: 60, keep: [fi, [27, 2, 0]], swing: false });
      const br = g.prop('bridge');
      await stride(g, { text: 'Crank the drawbridge down', goal: 'Drawbridge', label: 'Cranking', button: 'Crank', dur: 5, sfx: 'crank', hint: 'Alternate left and right with {move} to crank',
        onSpeed(g, v, dt) { crank.state += v * dt * 8; br.state = Math.min(1, g.ui.activity.d); } });
      fi.pose('idle'); lowerBridge(g); thud(g, [22, 0, 0], 0.5); g.fx('splash', { pos: [24, -0.8, 0], scale: 2 }); unfix(g);
      C.go();
      trail(g, [[23, 0, 0], [38, 0, 0], [42, 0, -5.5], [48, 0, -8]], 6);
      breakables(g, [[35, 0, 3], [54, 0, -3], [41.5, 0, 3]], 'crate');
      chat(g, 'plan.3', 'plan.4', () => { react([P.rapunzel, P.snow, P.cinderella], 'disgusted', 'disgust'); });
      // Sleeping Beauty nods off on the way.
      await go(g, [42, 0, -5], 'Cross the drawbridge', { r: 3 });
      C.drop(P.beauty); P.beauty.place([33, 0, -1.5, E]); sit(P.beauty, 0, 'sit_floor'); P.beauty.emote('sleep'); g.sfx('snore'); g.fx('zzz', { pos: P.beauty.chest });
      g.toast('Sleeping Beauty has dozed off again!');
      await act(g, P.beauty, 'Wake Sleeping Beauty', 'Go back for Sleeping Beauty', { r: 2.5 });
      await micro(g, { verb: 'Wake her!', text: 'Shake Sleeping Beauty awake', kind: 'mash', n: 8, button: 'Shake', sfx: 'snore', onStep() { P.beauty.boing(0.4); g.fx('zzz', { pos: P.beauty.chest }); } });
      stand(P.beauty); P.beauty.emote('surprise'); P.beauty.anim('startle'); C.add(P.beauty);
      await go(g, [48, 0, -22], 'Follow the draught of fresh air', { r: 3 });
      C.stop();
      await scene(g, async () => {
        muster(g, P, [48, 0, -26], N);
        shot(g, [48.8, 1.6, -29.5], fi, { fov: 42 }); fi.emote('awe'); await line(g, 'exit.1', null, { anim: 'point' });
        move(g, [48, 2, -28], [48, 2.5, -33], [48, 6, -44], 2.5, { fov: 55 }); await beat(g, 2);
      });
      C.go(); g.intensity(0.7);
      trail(g, [[48, 0, -30], [48, 0, -40]], 6);
      await act(g, 'ladder', 'Climb the ladder', 'Climb up to the daylight');
      C.stop(); fi.hold(null); g.call('carry', null);
      pin(fi); fi.place([48, 0, -44.1, N]); fi.pose('climb');
      g.cam.drive(c => { c.pos = [50.5, fi.pos[1] + 1, -39.5]; c.look = [48, fi.pos[1] + 1.5, -44]; c.fov = 55; });
      P.all.forEach((a, i) => a.place(facing([46 + (i % 3) * 2, 0, -41 + Math.floor(i / 3) * 1.5], [48, 0, -45])));
      await g.game('mash', { text: 'Climb!', label: 'Climb', count: 16, sfx: 'step', quiet: true, onTick(g, s, dt) { fi.pos[1] += (s.v * 12 - fi.pos[1]) * Math.min(1, dt * 6); } });
      await g.scene(async () => { shot(g, [48, 1, -41], [48, 18, -43.5], { fov: 60 }); g.sfx('creak'); await g.fadeOut(0.8, [1, 0.95, 0.85]); });
    } },

    { id: 'sneak', title: 'Under Construction', film: [3040, 3056], set: 'c-courtyard', async run(g) {
      const P = party(g, [-24, 0, 21, E]), fi = P.fiona;
      workers(g); g.music('heist', { level: 0.35 });
      muster(g, P, [-23, 0, 20], 2.2);
      await g.scene(async () => {
        shot(g, [-24, 1.2, 19.5], [-27, 1.2, 25.5], { fov: 50 }); g.sfx('gate', { vol: 0.6 });
        P.all.concat(fi).forEach(a => a.show(false)); fi.show(true); fi.place([-27, 0, 25, N]);
        await glide(g, fi, [-26, 0, 22.5], g.dur(1.2, 0.1));
        P.all.forEach(a => a.show(true)); muster(g, P, [-23, 0, 20], 2.4);
        move(g, [-20, 4, 16], [-14, 6, 10], [-8, 7, -18], 4, { fov: 55, aperture: 0 }); await beat(g, 3);
        shot(g, [-17, 1.6, -2], [-21.5, 0.8, -7], { fov: 50 }); await beat(g, 1.8);
        move(g, [-4, 6, -6], [-6, 9, -8], [-12, 16, -20], 2.5, { fov: 55, aperture: 0 }); await beat(g, 2);
        await say(g, 'sneak.2', { to: fi });
        await say(g, 'sneak.1', { anim: 'shush' });
      });
      const g1 = g.spawn('guard1', 'knight:evil', [-8, 0, 6, W], { held: 'halberd', name: 'Guard' });
      const g2 = g.spawn('guard2', 'knight:evil', [6, 0, 14, E], { held: 'halberd' });
      const g3 = g.spawn('guard3', 'knight:evil', [16, 0, 6, -0.6], { held: 'halberd' });
      const g4 = g.spawn('guard4', 'dwarf:evil', [-6, 0, 23, E], { held: 'hammer' });
      chat(g, 'sneak.3');
      const C = conga(g, P, P.all, { gap: 1.8, spread: 0.5 });
      P.all.forEach(a => { a.sneak = true; });
      trail(g, [[-20, 0, 17], [-13, 0, 22], [-3, 0, 20], [8, 0, 22], [17, 0, 23], [22, 0, 16]], 4);
      const gasp = () => react(P.all, 'gasp');
      await g.game('sneak', { text: 'Sneak over to the painted scenery', hint: 'Stay out of the guards\' sight. Green circles behind cover hide you', goal: [-13, 0, 21.8], r: 2, hide: HIDE, quiet: true, onStep: gasp,
        guards: [{ actor: g1, path: [[-18, 0, 7], [-6, 0, 6]], range: 11 }, { actor: g4, path: [[-17, 0, 23.5], [-6, 0, 23.5]], range: 6, speed: 1.2, pause: 2.5 }] });
      // Eavesdrop on the painters.
      C.stop(); muster(g, P, [-13, 0, 21.5], N); g4.place([-4, 0, 23.5, E]);
      fix(g, [-10, 4.2, 24.5], [-14, 0.8, 18.5], { fov: 50, tall: 1 });
      await g.game('balance', { text: 'Listen in on the painters without being heard', label: 'Keep quiet', dur: 5, quiet: true, onTick(g, s) { if (!s.ok && !s.warned) { s.warned = true; g.actor('dw3').anim('look_around'); } } });
      g.toast('"Opening night is Friday. And the ogre gets a nasty surprise!"', 4); g.score(100, 'eavesdrop');
      unfix(g); C.go();
      await g.game('sneak', { text: 'Slip across to the far corner', goal: 'corner', r: 3, hide: HIDE, checkpoints: [[-3, 0, 19.6], [12, 0, 12.6]], onStep: gasp,
        guards: [{ actor: g2, path: [[-1, 0, 14], [9, 0, 15]], range: 9, pause: 2 }, { actor: g3, at: [16, 0, 6], range: 11, scan: 0.8 }, { actor: g4, path: [[0, 0, 23.5], [12, 0, 23.5]], range: 6, speed: 1.2, pause: 2.5 }] });
      C.stop(); P.all.forEach(a => { a.sneak = false; });
    } },

    { id: 'chase', title: 'This Way!', film: [3056, 3070], set: 'c-courtyard', async run(g) {
      const P = party(g, [21, 0, 17, E]), fi = P.fiona;
      workers(g); g.music('heist', { level: 0.5 });
      // Hug the wall while a patrol marches past.
      const row = [fi, ...P.all];
      row.forEach((a, i) => { a.place([22.2, 0, 7.5 - i * 1.3, W]); a.pose('sneak_wall'); });
      const patrol = g.extras('pat', 'knight:evil', [0, 1, 2, 3].map(i => [18 + (i % 2) * 1.4, 0, -6 - Math.floor(i / 2) * 2, S]), { held: 'halberd', base: 'march' });
      patrol.forEach(p => p.walk([p.pos[0], 0, 24], { speed: 2.2, gait: 'march' }));
      fix(g, [18.5, 2.0, 12.5], [20.5, 1.4, 3], { fov: 55, keep: [fi, [18.5, 1.5, 2]], swing: false });
      await g.game('balance', { text: 'Flatten against the wall while the patrol passes', label: 'Hold still', dur: 6, quiet: true, onTick(g, s) { fi.emote(s.ok ? 'determined' : 'fear'); } });
      patrol.forEach(p => p.remove()); row.forEach(a => a.pose('idle')); fi.emote('neutral');
      await g.scene(async () => {
        muster(g, P, [22, 0, 14], E, P.all.filter(a => a !== P.rapunzel));
        P.rapunzel.place([28.5, 0, 11, -1.1]);
        shot(g, [25.8, 1.8, 13.2], P.rapunzel, { fov: 42 }); await line(g, 'chase.1', null, { to: fi });
        P.rapunzel.run(ROUTE[2], { speed: 6 });
        shot(g, [24.5, 1.9, 12.8], fi, { fov: 42 }); await line(g, 'chase.2', null, { anim: 'reach' });
      });
      g.music('betrayal', { level: 0.6 });
      P.rapunzel.place(ROUTE[2]); fi.place([24, 0, 13, 2.2]); g.cam.follow({ ...CAM.cam, snap: true });
      const C = conga(g, P, P.all.filter(a => a !== P.rapunzel));
      trail(g, ROUTE.slice(1), 3);
      await g.game('chase', { text: 'Follow Rapunzel!', target: P.rapunzel, path: ROUTE.slice(3), speed: 6, r: 5, quiet: true });
      C.stop();
      await g.scene(async () => { shot(g, [29, 2, -28], [31, 2.5, -39], { fov: 50 }); P.rapunzel.show(false); g.sfx('door_open'); fi.run([31, 0, -38.5]); await beat(g, 1); await g.fadeOut(0.4); });
    } },

    { id: 'trap', title: 'The Trap', film: [3070, 3098], set: 'c-vestibule', async run(g) {
      const { P, fi, rest, ch, rap, guards, ring, onF, onC, onR, couple, group, form, post } = ambush(g);
      g.prop('doors').set({ state: 1 }); g.music('betrayal', { level: 0.6 });
      await g.scene(async () => {
        form(); [fi, ...rest].forEach(a => { const to = [...a.pos]; a.place([a.pos[0] * 0.6, 0, a.pos[2] + 8]); a.run(to, { speed: 6 }); });
        shot(g, [1.5, 1.6, -1.5], [0, 1.6, 6], { fov: 50 }); await beat(g, 1.6); form();
        g.prop('doors').to({ state: 0 }, 0.5); g.sfx('door_slam');
        shot(g, [1.2, 1.8, 3.5], [0, 1.5, -5.5], { fov: 45 }); await beat(g, 1);
        onF(); await line(g, 'trap.1', null, { to: ch, anim: 'point' });
        guards.forEach((a, i) => { a.show(true); a.run(facing([ring[i][0], 0, ring[i][1]], [0, 0, 2.5]), { speed: 6 }); });
        g.sfx('sword_draw'); g.sfx('clang', { delay: 0.3 });
        shot(g, [5, 6, 9], [0, 1, 1], { fov: 55 }); react(rest, 'gasp', 'fear'); await beat(g, 1.5);
      });
      post();
      // A short, hopeless scuffle. The others draw back to clear the floor.
      fi.place([0, 0, 2, N]);
      rest.forEach((a, i) => { a.place([-6.6 + (i % 2) * 1.0, 0, 3.4 + i * 0.9, 1.9]); a.pose('cower'); });
      guards.forEach((a, i) => a.place(facing([[-6.5, 6.5][i % 2], 0, -4 + (i >> 1) * 1.6], [0, 0, 2])));
      fix(g, [0, 4.6, 8.2], [0, 0.8, 0.2], { fov: 55, tall: 1 });
      const spots = [[-3, 0, 1.4], [3, 0, 1.4], [-2.2, 0, -0.4], [2.2, 0, -0.4], [-0.9, 0, -1.4], [0.9, 0, -1.4]];
      await whack(g, { text: 'Fend off the guards lunging at you!', hint: 'Aim at a lunging guard and press {attack}', button: 'Strike', count: 'Fended off', spots, n: 8, up: 1.8, every: 0.9, popSfx: 'swish', sfx: 'clang', fx: 'clang',
        make(g, i, p) { const a = g.spawn('lunge' + i, 'knight:evil', facing(p, fi.pos), { held: 'halberd', mode: 'fixed' }); a.anim('windup', { dur: 1.2 }); return a; },
        onHit(g, a, i, m) { m.keep = true; fi.turn(a, true); fi.anim(['kick_high', 'kick_spin', 'hook', 'uppercut'][i % 4]); a.anim('knockdown'); g.after(0.9, () => { g.fx('poof', { pos: a.chest }); a.remove(); }); },
        onMiss(g, a) { fi.anim('hit'); g.shake(0.25); g.sfx('punch'); } });
      await g.scene(async () => {
        await g.fadeOut(0.2); form(); post(); rest.forEach(a => a.pose('idle')); fi.turn(N, true); g.fadeIn(0.3);
        const more = g.extras('more', 'knight:evil', [[-5, 0, 0.8], [5, 0, 0.8], [-5, 0, 4.5], [5, 0, 4.5]].map(([x, z]) => facing([x, 0, z], [0, 0, 2.5])), { held: 'halberd', base: 'fight_idle' });
        shot(g, [-5, 6, 8], [0, 1, 2], { fov: 55 }); g.sfx('sword_draw'); fi.anim('sigh'); g.toast('Too many guards!'); await beat(g, 1.2);
        onC(); await line(g, 'trap.2', null, { to: fi });
        ch.turn(rap); rap.turn(ch);
        couple(); await line(g, 'trap.3', null, { to: ch });
        ch.place([0.35, 0, -5.5, W]); rap.place([-0.35, 0, -5.5, E]); ch.anim('kiss'); rap.anim('kiss'); g.sfx('kiss', { delay: 0.8 }); g.fx('hearts', { pos: [0, 2.1, -5.5] }); await beat(g, 1.6);
        group(); react([fi, ...rest], 'gasp', 'surprise'); g.sfx('gasp'); await beat(g, 0.8);
        onF('close'); await line(g, 'trap.4');
        ch.place([0.5, 0, -5.5, -0.2]); rap.place([-0.5, 0, -5.5, 0.2]); couple(); await line(g, 'trap.5');
        await say(g, 'trap.6', { anim: 'cheer_once' }); g.sfx('applause', { vol: 0.3 });
        lookAll(rest.filter(a => a !== P.cinderella).concat(fi), P.cinderella); rest.forEach(a => a !== P.cinderella && a.emote('angry'));
        group(); await beat(g, 1.2); P.cinderella.emote('sheepish'); lookAll([fi, ...rest], null);
        more.forEach(a => a.remove());
        onF(); await line(g, 'trap.7', null, { to: rap });
        onR('close'); await line(g, 'trap.8', null, { to: fi, anim: 'hair_flip' });
      });
    } },

    { id: 'threat', title: 'Doomed', film: [3098, 3139], set: 'c-vestibule', async run(g) {
      const { P, fi, rest, ch, rap, guards, onF, onC, onR, form, post } = ambush(g);
      form(); post(); g.music('betrayal', { level: 0.5 }); rest.forEach(a => a.emote('angry'));
      // Shove back against the closing ring.
      fix(g, [2.2, 3.2, -4.0], [0, 1.2, 2], { fov: 52, keep: [fi, [-1.5, 1.4, 3], [1.5, 1.4, 3]], swing: false });
      await calls(g, { text: 'Don\'t let the guards herd you like sheep', window: 2.4, labels: { attack: 'Shove', heavy: 'Kick', dodge: 'Duck' },
        calls: [{ a: 'attack', text: 'A guard grabs your arm. Shove!' }, { a: 'dodge', text: 'A halberd swings in. Duck!' }, { a: 'heavy', text: 'Kick that spear away!' }],
        onStep(g, i, ok, c) { const gd = guards[i * 2]; if (ok) { fi.anim({ attack: 'shove', heavy: 'kick_high', dodge: 'dodge' }[c.a]); bonk(g, gd, { clip: 'stagger' }); } else { fi.anim('hit'); g.sfx('clang'); } } });
      await g.scene(async () => {
        ch.place([0.7, 0, -3.6, S]); rap.place([-0.7, 0, -4.2, 0.3]);
        onC(); await line(g, 'threat.1', null, { to: fi });
        ch.turn(-0.9, true); rap.turn(0.9, true);
        shot(g, [0.6, 1.6, -2.4], rap, { fov: 38 }); await line(g, 'threat.2', null, { to: ch, anim: 'plead' });
        shot(g, [-0.4, 1.7, -2.0], ch, { fov: 36 }); await line(g, 'threat.3', null, { to: rap });
        ch.turn(N); rap.turn(N);
      });
      fix(g, [1.6, 1.9, -1.2], [0, 1.6, 1.5], { fov: 45, tall: 1 });
      await mustQte(g, 'Defy Charming', { action: 'attack' });
      await g.scene(async () => {
        onF('close'); fi.emote('determined'); await line(g, 'threat.4', null, { to: ch, anim: 'point' });
        ch.place([0.4, 0, -3.6, S]); rap.place([-1.2, 0, -5, 0.3]); await beat(g, 0.4);
        move(g, ch.at(0.3, 1.7, 1.8), ch.at(0.2, 1.7, 1.2), ch.eye, 5, { fov: 36 }); await line(g, 'threat.5', null, { to: fi });
        g.sfx('dun');
        ch.walk([1, 0, -12]); rap.walk([-0.5, 0, -12]); rap.look(fi);
        shot(g, [2, 2, 0], [0, 1.5, -8], { fov: 45 }); await beat(g, 1.6);
        rest.forEach(a => { a.emote('sad'); a.pose('idle_sad'); });
        move(g, [0, 1.8, -1.5], [0, 2.4, -3.5], [0, 1.4, 2.5], 3, { fov: 45 }); await beat(g, 2);
        await g.fadeOut(0.6);
        // locked away
        g.music('sorrow', { level: 0.4 }); g.ambience('dungeon'); g.look('dungeon', { exposure: 1.5 });
        [ch, rap, ...guards].forEach(a => a.remove());
        fi.place([60, 0, 0, S]); fi.emote('sad'); fi.pose('idle_sad');
        rest.forEach((a, i) => a.place([57.6 + i * 1.2, 0, -1.8 - (i % 2) * 0.8, S]));
        g.sfx('door_slam'); g.sfx('lock', { delay: 0.4 });
        move(g, [60.3, 1.75, 2.8], [60, 1.75, 2.0], [60, 1.65, 0], 4, { fov: 42 });
        await g.fadeIn(0.6); await beat(g, 2.6); await end(g, 1);
      });
    } },
  ],
});
