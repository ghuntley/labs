// Chapter 20: Unplugged (5108–5488 s).
import lines from './lines/unplugged.js';
import { TUNE, SHED, SHIP, castOf, chapter, hero, npc, crew, seat, stand, walk, run, face, up, sec, pause, scene, shot, drift, frame, around, ask, say, call, radio, cut, sfx, impact, slow, caption, award, secret, ring, collapse, explore, optional, deck, chair, chairOf, beside, head, deckAt, inChair, headSide, tankShot, consoleShot, bodyShot, leanShot, whisper, whisperShot, kit, ease, CAM_IN, aim, eyeOf, atJack, tip, bend, unbend, hasClip, fire, fail, arc, rack, chaseCam, runWith, isTall, mark, lit } from './lib.js';
import { scan, arcRifle, haul, holdGaze } from './play.js';
import { D } from './draw.js';
import { settle } from './director.js';
import { clamp, dist, dist2, local, mix3, yawTo } from '../../core/util.js';

const FOUR = ['trinity', 'neo', 'apoc', 'switch'];
const INSIDE = ['neo', 'morpheus', 'trinity', 'apoc', 'switch', 'mouse'];
const TANK_DOWN = [-0.6, 0, -4.9, 1.75];
const dur = (g, id) => g.lineDur(g.lineDef(id)) + 0.8;
const everyone = g => [...g.actors.values()];

/** The deck after the ambush. o: {dead, cy, tank} */
function lair(g, o = {}) {
  const A = deck(g, { in: o.in || INSIDE, dead: ['mouse', ...(o.dead || [])], tank: false });
  A.dozer = seat(npc(g, 'dozer', SHIP.dozer, deckAt(g, 'body'), { fx: { burn: 0.9, blood: 0.3 } }), deckAt(g, 'body'), 'dead_back');
  A.tank = seat(npc(g, 'tank', 'tank:burned', TANK_DOWN, { fx: { burn: 0.8, blood: 0.2 }, team: 'hero' }), TANK_DOWN, 'dead_front');
  kit(g, 'btr_rifle', 'arcrifle', [0.9, 0, -5.5, 0.8], { size: [0.15, 0.2, 1.0], visible: o.rifle !== false });
  if (o.cy !== false) {
    A.cypher = o.play ? hero(g, SHIP.cypher, o.cy || 'e') : npc(g, 'cypher', SHIP.cypher, o.cy || 'e');
    A.cypher.data.wear = 'btr-headset';
  }
  return A;
}
const DEAD = { dead: ['apoc', 'switch'], deadAt: { apoc: [0.5, 0, -0.9, Math.PI], switch: [-0.9, 0, -1.2, 2.2] } };
/** The four in the shop. Trinity holds the phone. */
function shop(g, o = {}) {
  const at = { trinity: 't_call', neo: 'n2', apoc: 'ap2', switch: 'sw3', ...(o.at || {}) };
  const A = crew(g, SHED, at, { glasses: false });
  for (const id of o.dead || []) { seat(A[id], o.deadAt?.[id] || at[id], id === 'apoc' ? 'dead_front' : 'dead_back'); A[id].data.jacked = true; }
  if (o.play) hero(g, SHED[o.play], null, { cam: CAM_IN, ...(o.hero || {}) });
  if (o.phone !== false) { A.trinity.hold('cellphone'); A.trinity.pose('phone_talk'); }
  return A;
}
const listening = (g, o = {}) => shop(g, { play: 'trinity', hero: { control: 'none' }, ...o });
/** Coverage that frames whoever is present and otherwise holds on a listener. */
const coverFor = (g, listener, kinds = ['close', 'medium', 'close', 'ots']) => { let n = 0; return (id, a) => {
  const s = a || listener, free = x => x !== s && x.visible && x.mode !== 'fixed' && !x.data.jacked && x.distTo(s) < 4;
  const other = (s !== listener && free(listener) ? listener : null) || [...g.actors.values()].filter(free).sort((p, q) => p.distTo(s) - q.distTo(s))[0];
  frame(g, s, kinds[n++ % kinds.length], { from: other, side: s === listener ? 1 : -1, dur: dur(g, id) });
  if (other) { s.look(other); other.look(s); }
}; };
/** Trinity on the phone in the shop, the barred windows behind her. */
function onLine(g, S, o = {}) {
  const e = eyeOf(S.trinity), s = o.side ?? 1, d = o.d ?? 1.4;
  return aim(g, [e[0] + s * d * 0.35, e[1] - 0.05, e[2] + d], [e[0] - s * (isTall(g) ? 0 : o.off ?? 0.1), e[1] - 0.08, e[2]], { fov: o.fov ?? 27, dur: o.dur, push: o.push ?? 0.08, skip: [S.trinity] });
}
async function zap(g, from, to, o = {}) {
  const m = from.at(0.15, 1.35, 0.8);
  from.anim('rifle_fire', { upper: true });
  g.fx('electric', { pos: m, to: to.chest, kind: 'rifle', dur: o.dur || 1.1 }); g.fx('electric', { actor: to, kind: 'body', dur: o.dur || 1.2 }); g.fx('sparks', { pos: to.chest, scale: 1 });
  g.sfx('zap'); g.sfx('thunder', { vol: 0.6 }); g.flash(o.flash ?? 0.7); impact(g, true);
  to.effect('glow', 0.6); to.anim('electrocute', { loop: true }); const bolt = g.emit('electric_arc', { pos: m, to: to.chest });
  await pause(g, o.dur || 1.1); bolt.stop(); to.effect('glow', 0); to.stopAnim(); to.effect('burn', o.burn ?? 0.8);
}
/** Over-the-shoulder framing for the rifle. */
function aimCam(g, a, t, side = 1) {
  a.turn(t, true); const c = t.chest;
  let s = settle(g, a.at(0.75 * side, 1.8, -1.4), c, { fov: 50, skip: [a, t], spread: 0.25 });
  if (dist2(s.pos, a.pos) < 0.8 || dist2(s.pos, c) < dist2(a.pos, c)) s = { pos: a.at(0.5 * side, 1.9, -0.5), fov: 56 };
  shot(g, s.pos, c, { fov: Math.max(48, s.fov), aperture: 0.1 }); a.pose('rifle_aim'); a.aim = { to: c, w: 1 };
}
/** Side-on view that holds both the shooter and the target. */
function boltCam(g, a, t, o = {}) {
  const m = mix3(a.chest, t.chest, 0.55), L = dist2(a.pos, t.pos), ang = o.ang ?? 1.25;
  // A narrow screen looks along the bolt.
  const y = yawTo(a.pos, t.pos) + (o.side ?? 1) * (isTall(g) ? 2.4 : ang);
  const d = (o.d ?? Math.max(2.6, L * 0.95)) * (isTall(g) && !o.d ? 1.3 : 1);
  return aim(g, [m[0] + Math.sin(y) * d, o.y ?? 1.5, m[2] + Math.cos(y) * d], m, { fov: o.fov ?? 52, skip: [a, t], aperture: 0.1, push: 0.05, fit: [a, t] });
}
const sever = (g, A, id) => { const i = chairOf(id); g.sfx('cable_snap'); g.sfx('jack_out', { rate: 0.7 }); g.fx('sparks', { pos: inChair(g, i, 0, 0.95, -0.75) }); A[id].anim('spasm', { speed: 1.5 }); A[id].effect('blood', 0.5); g.shake(0.3); };
/** Hold the pull_plug clip at its grip, then scrub it toward the tug. */
function grip(g, a, i) { atJack(g, a, i); a.ik = {}; a.anim('pull_plug', { from: 0.45, speed: 0.001, fade: 0.01 }); }
async function pullPlug(g, A, id, text) {
  const i = chairOf(id), cy = A.cypher, s = -headSide(g, i);
  grip(g, cy, i);
  aim(g, inChair(g, i, s * 1.1, 1.35, 0.15), inChair(g, i, -s * 0.15, 1.15, -0.72), { fov: 40, skip: everyone(g), dur: 6, fit: 0.9 });
  await haul(g, { text, sub: 'Pull the plug', tick: st => { if (cy.act) cy.act.t = 0.45 + st.v * 0.4; } });
  if (cy.act) cy.act.speed = 1;
  sever(g, A, id);
}
/** Cypher stands over the head of chair i, looking down, seen from low beside the occupant. */
function loom(g, a, i, o = {}) {
  const s = headSide(g, i), p = inChair(g, i, s * 0.75, 0, -0.55), face = inChair(g, i, 0, 1.0, -0.66);
  stand(a, [...p, yawTo(p, face)]); a.ik = {}; bend(a, 0.25); a.look(inChair(g, i, -s * 0.3, 1.15, -0.5));
  return aim(g, inChair(g, i, -s * 0.6, 1.15, 0.0), up(eyeOf(a), -0.12), { fov: 34, skip: everyone(g), spread: 0.5, ...o });
}
/** Cypher astride Morpheus. */
function astride(g, cy, rad = 0.35) {
  const c = chair(g, 1), p = inChair(g, 1, 0, 0, 0.1);
  const clip = hasClip(g, 'ride', 'kneel'); seat(cy, [...p, c[3] + Math.PI], clip, clip === 'ride' ? 0.72 : undefined); bend(cy, rad);
  cy.ik = { handL: inChair(g, 1, 0.17, 0.98, -0.42), handR: inChair(g, 1, -0.17, 0.98, -0.42) };
}
const release = a => { a.ik = {}; unbend(a); a.look(null); };

export default chapter({
  id: 'unplugged', lines, sets: ['btr-streets', 'neb-core', 'btr-tvshop'],
  cast: [...castOf(SHED, [...FOUR, 'cypher']), ...castOf(SHIP), 'tank:burned', 'cop', 'civilian:casual', 'civilianf:casual'],
  clips: ['phone_talk', 'electrocute', 'pull_plug', 'collapse', 'embrace', 'rifle_aim', 'lie_chair', 'climb_up', 'kneel', 'wake'], fx: ['lightning', 'electric', 'sparks', 'jack_out'],
  beats: [
    { id: 'exit', title: 'Lucky Cypher', film: [5108, 5127], set: 'btr-streets', async run(g) {
      const C = hero(g, SHED.cypher, 'manhole', { control: 'none' }); C.effect('wet', 0.3); C.glasses = false;
      g.prop('cruiser').show(false);
      const mh = g.prop('manhole'); mh.set({ state: 0.45 });
      g.music('noir', { level: 0.35 });
      // Ground-level, looking west down the street as in the film.
      const yaw = Math.PI / 2 + 0.25;
      shot(g, local([2, 0, 1.5], yaw, 0.3, 0.45, 2.6), [2, 0.45, 1.5], { fov: 40 });
      C.mode = 'fixed'; C.place([...local([2, -1.45, 1.5], yaw, 0, 0, -0.22), yaw]); C.ik = { handL: local([2, 0, 1.5], yaw, -0.32, 0.05, 0.08), handR: local([2, 0, 1.5], yaw, 0.32, 0.05, 0.08) }; C.hands = { L: 'grip', R: 'grip' };
      await haul(g, { text: 'Shove the manhole cover aside', sub: 'Push', label: 'Push', sec: 0.8, col: '#ffc35a', sfx: 'impact_metal', tick: s => { mh.state = 0.45 + s.v * 0.55; C.pos[1] = -1.45 + s.v * 0.3; } });
      await scene(g, async () => {
        mh.set({ state: 1 }); C.ik = {}; C.hands = { L: null, R: null };
        const m = g.clip('climb_up'), tr = m.travel || [0, 1.6, 0.8], T = m.dur || 1, p0 = [2, -tr[1], 1.5];
        C.place([...p0, yaw]); C.anim('climb_up', { fade: 0.01 });
        g.tween(sec(g, T), u => {
          const P = m.path; let o = tr.map(v => v * u);
          if (P) { const n = P.length / 3, f = u * n, i = Math.min(n - 1, Math.floor(f)); o = [0, 1, 2].map(k => { const a = i ? P[(i - 1) * 3 + k] : 0; return a + (P[i * 3 + k] - a) * (f - i); }); }
          C.pos = local(p0, yaw, -o[0], o[1], o[2]);
        }, t => t);
        await shot(g, local([2, 0, 1.5], yaw, 0.3, 0.45, 2.6), [2, 0.5, 1.5], { fov: 40, to: { look: [2.4, 1.3, 1.5] }, dur: T });
        stand(C, [...local(p0, yaw, 0, tr[1], tr[2]), yaw]);
        C.turn(-2.0);
        walk(g, C, [3.2, 0, -1.6], { speed: 1.8 });
        await shot(g, [8.5, 1.5, 1.8], [-6, 1.8, -4.5], { fov: 42, to: { pos: [7.6, 1.6, 1.5] }, dur: 2.2, aperture: 0.15 });
      });
      g.control('walk'); g.banner('Unplugged', '', 2.5);
      await g.interact('cy_call', 'Call the operator', { text: 'Get clear and call for an exit', r: 2.5 });
      g.control('none');
      await scene(g, async () => {
        C.place([5.6, 0, -5.6, 1.75]);
        C.hold('cellphone'); C.anim('phone_answer'); g.sfx('dial');
        drift(g, [8.4, 1.6, -4.4], [-6, 1.7, -5.0], { fov: 40, focus: 3 }); await pause(g, 0.8); C.pose('phone_talk');
        frame(g, C, 'close'); await call(g, ['cy.1', 'cy.2']);
        // Over Cypher's shoulder onto the burning van.
        C.place([5.4, 0, -3.6, -1.75]);
        drift(g, [6.9, 1.8, -3.9], [-6, 1.5, -4.6], { fov: 40, dur: dur(g, 'cy.3'), aperture: 0.2, tall: { pos: [7.8, 1.95, -3.3] }, fit: [C, [-6, 1.5, -4.6]] }); await say(g, 'cy.3');
        C.turn(1.2, true); C.emote('smirk'); frame(g, C, 'close', { side: -1 }); await say(g, 'cy.4');
        await cut(g, 'neb-core');
      }, { keepCamera: true });
      const A = deck(g, { dead: ['mouse'] }); hero(g, SHIP.tank, null, { control: 'none' }); A.tank.pose('type');
      consoleShot(g);
      await scan(g, 'map', 'Find the nearest hard line', [{ x: 0.44, y: 0.17, label: 'FRANKLIN & ERIE', ask: 'Locate an exit near Cypher' }]);
      await scene(g, async () => { tankShot(g, A); await say(g, 'cy.6'); }, { keepCamera: true });
    } },

    { id: 'call', title: 'Did he make it?', film: [5127, 5145], set: 'btr-streets', async run(g) {
      g.prop('cruiser').show(false);
      const A = crew(g, SHED, { trinity: 'crew0', neo: 'crew1', apoc: 'crew2', switch: 'crew3' });
      const T = hero(g, SHED.trinity, null, { control: 'none' });
      for (const id of FOUR) { A[id].effect('wet', 0.25); A[id].glasses = false; }
      g.music('tension', { level: 0.4 });
      const [x, , z] = T.pos;
      drift(g, [x - 1.1, 1.6, z + 3.2], [x - 0.1, 1.45, z - 0.5], { fov: 40 });
      await g.interact(null, 'Call Tank');
      await scene(g, async () => {
        T.hold('cellphone'); T.anim('phone_answer'); g.sfx('dial'); await pause(g, 0.7); T.pose('phone_talk');
        g.cam.handheld = 1;
        // Trinity in the foreground against the brick, the others stacked behind her.
        const cy = Math.PI + 0.2, c0 = local([x, 1.6, z], cy, 0, 0, -1.5), tall = isTall(g);
        T.place([x, 0, z, 0.35]);
        A.neo.place(mark(g, c0, cy, 28, 3.0, tall ? 0.6 : 0.55), 0.1); A.switch.place(mark(g, c0, cy, 28, 4.2, tall ? -0.6 : -0.55), 0.4); A.apoc.place(mark(g, c0, cy, 28, 5.2, 0.25), 0.2);
        for (const id of ['neo', 'switch', 'apoc']) A[id].look(T);
        const onT = (id, d = 1.5, fov = 24) => drift(g, local([x, 1.6, z], cy, 0, 0, -d), [x, T.eye[1] - 0.07, z], { fov, dur: dur(g, id), push: 0.06 });
        const cv = (id, a) => {
          if (a === A.neo) { A.neo.look(T); drift(g, local([x, 1.7, z], cy, -0.7, 0, 0.1), up(A.neo.eye, -0.1), { fov: 26, dur: dur(g, id) }); }
          else onT(id, id === 'tr.9' ? 1.15 : id === 'tr.7' ? 2.4 : 1.5, id === 'tr.7' ? 34 : 28);
        };
        await call(g, ['tr.2', 'tr.3', 'tr.4', 'tr.5'], { cover: cv });
        A.neo.emote('sad');
        await call(g, ['tr.7', 'tr.8', 'tr.9'], { cover: cv });
        await cut(g, 'neb-core');
        const B = deck(g, { dead: ['mouse'] }); B.tank.anim('earpiece');
        tankShot(g, B, { side: -1, dur: dur(g, 'tr.10') }); await say(g, 'tr.10');
      }, { keepCamera: true });
    } },

    { id: 'run', title: 'Franklin and Erie', film: [5145, 5147], set: 'btr-streets', stage: { variant: 'chase' }, async run(g) {
      const A = crew(g, SHED, { trinity: 'crew0', neo: 'crew1', apoc: 'crew2', switch: 'crew3' });
      const T = hero(g, SHED.trinity, null, { kit: ['sprint', 'vault', 'slide'], cam: { dist: 3.6, shoulder: 0.4 } });
      for (const id of FOUR) A[id].glasses = false;
      g.music('chase', { level: 0.7 });
      const glide = t => 1 - (1 - t) ** 2;
      const cr = g.prop('cruiser'); cr.set({ pos: [-70, 0, 0.4], state: 1 });
      const cr2 = kit(g, 'btr_cruiser2', 'cruiser', [70, 0, 0.4, -Math.PI / 2], { size: [2.0, 1.5, 5.0], state: 1 });
      const cop = (id, at) => npc(g, id, 'cop', at, { held: { handR: 'pistol' }, solid: false });
      await scene(g, async () => {
        // A cruiser slews across the street beyond the mouth of the alley.
        cr.set({ pos: [-62, 0, 0.4] }); cr.to({ pos: [-42, 0, 0.4], yaw: 1.2 }, sec(g, 2.2), glide); g.sfx('skid', { vol: 0.6 });
        caption(g, '[sirens approaching]'); g.sfx('alarm', { vol: 0.3, rate: 0.8 });
        await shot(g, [-30, 0.7, -2.2], [-44, 1.0, 0.6], { fov: 40, to: { pos: [-31, 0.8, -2.0], look: [-42, 1.0, 0.4] }, dur: 1.8, aperture: 0.2 });
        for (const [i, id] of FOUR.entries()) { A[id].place([-33 + (i % 2 ? 0.9 : -0.7), 0, -17 - i * 1.3, 0]); run(g, A[id], [-33 + (i % 2 ? 0.9 : -0.7), 0, -10.5 - i * 1.3, 0], { speed: 5 }); }
        // The lens backs away ahead of them.
        g.cam.drive(c => { const z = T.pos[2], d = 2.8 - clamp((z + 17) / 6.5, 0, 1) * 0.6; c.pos = [-32.7, 1.5, z + d]; c.look = [-33.4, 1.45, z - 1]; c.fov = isTall(g) ? 46 : 28; c.aperture = 0.4; c.roll = 0; c.focusOverride = d; });
        await say(g, 'run.1'); await pause(g, 0.3);
      });
      for (const [i, id] of FOUR.entries()) A[id].place([-33 + (i % 2 ? 0.9 : -0.7), 0, -10.5 - i * 1.3, 0]);
      g.cam.follow({ dist: 3.6, shoulder: 0.4, snap: true, yaw: 0 });
      const unchase = chaseCam(g);
      cr.set({ pos: [-42, 0, 0.4], yaw: 1.2 });
      g.emit('police_lights', { pos: [-42, 1.8, 0.4] });
      for (const id of ['neo', 'apoc', 'switch']) A[id].solid = false;
      const unpack = runWith(g, T, [[A.neo, 2.2, 1.1], [A.apoc, 3.6, -1.1], [A.switch, 5, 0.3]]);

      // Bystanders scatter as the chase comes through.
      const civs = [[-24, 1.5, [-26, 0, 5.6]], [-12, 1.8, [-10, 0, 5.8]], [2, 1.2, [3, 0, 5.8]], [8, -3, [9, 0, -6]], [21, -24, [22.4, 0, -27]], [40, -34, [44, 0, -31.6]]].map(([x, z, to], i) => {
        const a = npc(g, 'civ' + i, i % 2 ? 'civilianf:casual' : 'civilian:casual', [x, 0, z, i * 1.7], { seed: 30 + i, solid: false }); a.data.to = to; return a;
      });

      // Officers on foot follow the player's own trail. They gain on a dawdler and drop back from a sprinter.
      const k = ease(g), trail = [[...T.pos]];
      const cops = [];
      const chaseFrom = (id, at, lag) => { const c = cop(id, at); c.data.i = 0; c.data.lag = lag; c.data.trail = [[...c.pos], ...trail.slice(-40)]; cops.push(c); return c; };
      let bang = 3, close = 0, started = false;
      const chase = g.every(dt => {
        const last = trail[trail.length - 1];
        if (dist2(last, T.pos) > 1.2) { trail.push([...T.pos]); for (const c of cops) c.data.trail.push([...T.pos]); }
        for (const a of civs) if (!a.data.fled && a.distTo(T) < 12) { a.data.fled = true; a.go(a.data.to, { speed: 5, timeout: 4 }).then(() => a.pose('cower')); }
        if (!started) return;
        bang -= dt; let near = 99;
        for (const c of cops) {
          const P = c.data.trail; let left = (P.length - c.data.i) * 1.2;
          const d = Math.max(c.distTo(T), left * 0.8); near = Math.min(near, d);
          const v = (d > 18 + c.data.lag ? 9 : d > 9 + c.data.lag ? TUNE.runChaseMps : TUNE.runChaseMps * 0.8) / Math.sqrt(k);
          let step = v * dt;
          while (step > 0 && c.data.i < P.length) {
            const p = P[c.data.i], l = dist2(c.pos, p);
            if (l > 0.05) c.yaw = yawTo(c.pos, p);
            if (l <= step) { c.pos = [p[0], 0, p[2]]; step -= l; c.data.i++; } else { c.pos[0] += (p[0] - c.pos[0]) / l * step; c.pos[2] += (p[2] - c.pos[2]) / l * step; step = 0; }
          }
          const moving = c.data.i < P.length; c.speed = moving ? v : 0; c.moveDir = [Math.sin(c.yaw), 0, Math.cos(c.yaw)]; c.vel = [c.moveDir[0] * c.speed, 0, c.moveDir[2] * c.speed];
        }
        if (bang <= 0 && near < 24 && cops.length) {
          bang = g.rand.range(1.1, 2.0); const c = cops[Math.floor(g.rand() * cops.length)];
          if (g.world.clear(c.eye, T.chest)) { fire(g, c, T.at(g.rand.range(-1.8, 1.8), g.rand.range(0, 2.6), 5), { surface: 'brick', vol: 0.6 }); sfx(g, 'bullet_by', { vol: 0.5 }); }
        }
        g.meter('Police closing in', clamp(1 - (near - 2) / 18, 0, 1));
        g.intensity(0.6 + 0.4 * clamp(1 - near / 20, 0, 1));
        close = near < 2.4 && g.free ? close + dt : Math.max(0, close - dt);
        if (close > 1.2 * k && !g.auto) fail(g, 'The police ran you down.');
      });
      const lim = TUNE.runLimitSec * k, t0 = g.time;
      const stop = g.countdown(g.quick ? 30 : lim, () => fail(g, 'The police cordon closed around the block.'), 'Cordon');
      const obj = text => g.objective(text, null, { hint: 'Follow the marker through the alleys' });
      obj('Break for the street');
      // On touch a firm push of the stick sprints, leaving the other thumb free to steer the camera.
      const touchRun = g.input.device === 'touch';
      g.ui.touch = touchRun ? ['jump', 'crouch'] : ['sprint', 'jump'];
      tip(g, touchRun ? 'Push the stick all the way to sprint. Sprint into barriers to vault them.' : 'Hold {sprint} to sprint. Sprint into barriers to vault them.', 6);
      let pushed = false;
      const autoRun = g.every(() => {
        const i = g.input; if (g.auto || i.device !== 'touch') return;
        const on = g.free && Math.hypot(i.mx, i.my) > TUNE.runTouchSprintStick;
        if (on) { i.down.sprint = true; if (T.f) T.f.sprintT = true; pushed = true; }
        else if (pushed) { i.down.sprint = false; if (T.f) T.f.sprintT = false; pushed = false; }
      });
      let vaults = 0; g.on('vault', e => { if (e.actor === T) { vaults++; g.score(TUNE.scoreStep, 'vault'); } });
      const opt = optional(g, [22, 0, -24], 'Grab the dropped newspaper', async () => secret(g, 'paper', 'Headline: manhunt downtown'));
      const leg = (cp, r = 4) => g.reach(cp, { r, keep: true });

      await leg('cpW');
      started = true; chaseFrom('cop0', [-39.5, 0, -1], 0); chaseFrom('cop1', [-40, 0, 2], 3);
      obj('Cross to the far alley');
      await leg('cpM');
      // A second car seals the far end of the street.
      cr2.to({ pos: [29, 0, 0.2], yaw: -2.3 }, sec(g, 3.5), glide).then(() => { g.emit('police_lights', { pos: [29, 1.8, 0.2] }); cr2.set({ solid: true }); });
      g.sfx('skid', { vol: 0.7, pos: [30, 0, 0] }); g.sfx('car_pass', { pos: [30, 0, 0] });
      const block = [cop('blk0', [27, 0, -2.5, -1.57]), cop('blk1', [27.5, 0, 2.8, -1.57])];
      for (const b of block) { b.show(false); g.after(sec(g, 3), () => { b.show(true); b.pose('pistol_aim'); b.turn(T); b.aim = { to: T.chest, w: 1 }; }); }
      await leg('cp0');
      for (const b of block) if (b.visible) fire(g, b, T.at(1.5, 0.2, 3), { surface: 'concrete' });
      await leg('cpA');
      obj('Keep to the alleys');
      await leg('cp1'); await leg('cp2');
      for (const b of block) b.remove();
      await leg('cp3');

      // An officer steps out of a doorway ahead.
      const amb = cop('amb', [49.5, 0, -36.4, 0]); amb.pose('pistol_aim');
      amb.go([49.5, 0, -34.3], { speed: 4, timeout: 2 }).then(() => amb.turn(T));
      g.sfx('door_kick', { pos: amb.pos }); caption(g, '[a door bangs open ahead]');
      await g.task(() => T.distTo(amb) < 5 || T.pos[0] > 48, { kind: 'reach', bot: (i, t) => g.botWalk([46, 0, -34], t), init: () => { g.ui.marker = { target: amb, label: '' }; } });
      g.ui.marker = null; g.control('none');
      amb.place([49.5, 0, -34.3, -Math.PI / 2]); T.place([47.6, 0, -34.2, Math.PI / 2]); amb.aim = { to: T.chest, w: 1 };
      shot(g, [46.2, 1.3, -36.2], [48.8, 1.3, -34.2], { fov: 46, aperture: 0.2, tall: { pos: [45.2, 1.6, -35.3] }, fit: [T, amb] });
      const r1 = await g.qte({ kind: 'press', action: 'attack', label: 'Disarm him', window: 1.5, slow: 0.25, retry: false });
      amb.aim = null;
      if (r1 === 'miss') { fire(g, amb, T.at(0.4, 1.6, -2), { surface: 'brick' }); T.anim('dodge_l'); g.post.damage = 0.5; g.postTarget.damage = 0; if (g.ui.timer) g.ui.timer.left = Math.max(5, g.ui.timer.left - 4); }
      T.anim(r1 === 'miss' ? 'shove' : 'kick_side'); await g.leap(T, [48.6, 0, -34.25], 0.25);
      sfx(g, 'kick_heavy'); impact(g, true, amb.chest); slow(g, 0.6, 0.4);
      collapse(g, amb, 'knockdown'); await pause(g, 0.45);
      if (r1 !== 'miss') award(g, TUNE.scoreStep * 2, 'Disarmed');
      g.control('walk'); g.cam.follow({ dist: 3.6, shoulder: 0.4, snap: true });

      await leg('cp4');
      // Fresh pursuers come in behind.
      for (const c of cops.splice(0)) c.remove();
      trail.length = 0; trail.push([52, 0, -33], [56, 0, -33.5], [...T.pos]);
      chaseFrom('cop2', [48, 0, -34.5], 0); chaseFrom('cop3', [46, 0, -34], 3);
      await leg('cp5'); await leg('cp6');
      obj('Get to the TV repair shop');
      await g.reach('shop', { r: 2.5 });
      stop(); opt(); chase(); unchase(); unpack(); autoRun(); if (pushed) { g.input.down.sprint = false; if (T.f) T.f.sprintT = false; } g.meter(null); g.ui.touch = null;
      if (g.time - t0 < TUNE.runParSec) award(g, TUNE.scoreClean, 'Ahead of the sirens');
      else if (vaults >= 3) award(g, TUNE.scoreStep * 2, 'Over every barrier');
      await scene(g, async () => {
        for (const c of cops) c.remove();
        ['trinity', 'neo', 'apoc', 'switch'].forEach((id, i) => { A[id].follow(null).place([38.5 + i * 1.1, 0, -63 + (i % 2) * 0.8, -1.57]); run(g, A[id], [36, 0, -65.4], { speed: 5 }).then(() => A[id].show(false)); });
        await shot(g, [31, 1.0, -61], [37, 1.8, -65], { fov: 46, to: { pos: [32, 1.2, -61.5] }, dur: 1.8, aperture: 0.2 });
        g.sfx('door_open'); await g.fadeOut(sec(g, 0.3));
      }, { keepCamera: true });
    } },

    { id: 'wake', title: 'First one out', film: [5147, 5173], set: 'btr-tvshop', async run(g) {
      const C = hero(g, SHED.cypher, 'enter', { cam: CAM_IN, glasses: false }); const ph = g.prop('phone');
      g.music('dread', { level: 0.4 });
      await scene(g, async () => {
        walk(g, C, [0, 0, -5.6], { speed: 1.2 });
        await shot(g, [-0.6, 1.1, 1.5], [0, 1.4, -7], { fov: 34, to: { pos: [-0.5, 1.15, 0.8] }, dur: 2.8, aperture: 0.2 });
      });
      const stop = ring(g, ph.pos); ph.set({ state: 1 });
      await g.interact('phone_at', 'Answer', { text: 'Answer the phone', r: 1.8 });
      stop(); g.control('none');
      await scene(g, async () => {
        C.place('phone_at'); drift(g, [1.0, 1.3, 4.05], up(ph.pos, 0.08), { fov: 32 });
        C.anim('phone_answer'); await pause(g, 0.5); g.sfx('phone_pickup'); ph.set({ state: 2 }); C.hold('handset');
        drift(g, [1.5, 1.55, 4.9], up(C.eye, -0.25), { fov: 42 });
        await pause(g, 0.5); g.fx('jack_out', { actor: C, dur: 0.8 }); g.sfx('jack_out'); await pause(g, 0.8); C.show(false);
        await cut(g, 'neb-core');
      }, { keepCamera: true });
      const A = deck(g, { in: [...INSIDE, 'cypher'], dead: ['mouse'] });
      const cy = hero(g, SHIP.cypher, null, { control: 'none' }); seat(cy, chair(g, 3), 'lie_chair'); cy.data.jacked = false;
      await scene(g, async () => {
        tankShot(g, A, { side: -1, fov: 28 }); await say(g, 'wake.1');
        A.tank.pose('idle'); atJack(g, A.tank, 3); A.tank.ik = {};
        leanShot(g, 3); A.tank.anim('pull_plug', { speed: 0.8 }); await pause(g, 1); g.sfx('cable_snap', { vol: 0.5 }); await pause(g, 0.5);
        walk(g, A.tank, 'operator').then(() => A.tank.pose('type'));
        bodyShot(g, 3, { push: 0.25, dur: 5, fov: 30 }); await pause(g, 1);
      }, { keepCamera: true });
      await g.interact(null, 'Open your eyes');
      cy.emote('neutral'); g.grade({ blur: 1 }, true); g.grade({ blur: 0 });
      await pause(g, 0.8);
      cy.anim('wake', { hold: true }); await pause(g, 1.4); stand(cy, beside(g, 3));
      A.tank.place('operator'); A.tank.pose('type');
      g.control('walk'); g.cam.follow({ ...CAM_IN, snap: true });
      await g.interact(A.tank, 'Check on the others', { text: 'See where the others are', r: 2.2 });
      await scene(g, async () => {
        // Leaning in over Tank's shoulder.
        A.tank.place([0, 0, -5.4, Math.PI]);
        cy.place([-0.55, 0, -5.2, Math.PI - 0.3]); bend(cy, 0.4); A.tank.look(cy);
        drift(g, [-0.1, 1.6, -6.55], [-0.27, 1.52, -5.45], { fov: 44, dur: 5, fit: [cy] });
        await pause(g, 1); cy.emote('smirk'); await say(g, 'wake.5');
        unbend(cy);
      }, { keepCamera: true });
    } },

    { id: 'strike', title: 'End of the line', film: [5173, 5200], set: 'btr-tvshop', async run(g) {
      g.music('betrayal', { level: 0.5 });
      await scene(g, async () => {
        // The others reach the shop as the phone rings for them.
        const S = shop(g, { at: { trinity: [0, 0, -7.6, 0], neo: [0.3, 0, -8.2, 0], apoc: [-0.3, 0, -8.3, 0], switch: [0, 0, -8.4, 0] }, phone: false });
        const ph = g.prop('phone'); ph.set({ state: 1 }); const stop = ring(g, ph.pos);
        shot(g, [0.9, 1.2, 4.9], [0, 1.3, -7], { fov: 30, focus: 11, aperture: 0.3 });
        ['trinity', 'neo', 'apoc', 'switch'].forEach((id, i) => g.after(i * 0.4, () => run(g, S[id], [[-0.5, 0.5, -1, 1][i], 0, -4.5 - i * 0.6], { speed: 3.5 })));
        await pause(g, 2.2);
        S.trinity.place([0.5, 0, 1.6, -0.25]); S.neo.place([-0.5, 0, 3.3, 2.6]); S.apoc.place([1.4, 0, -1.5, 0]); S.switch.place([-1.2, 0, -1.8, 0.3]);
        S.neo.turn(S.trinity, true); S.trinity.turn(S.neo, true);
        drift(g, [0.25, 1.6, 3.9], [0.5, 1.42, 1.6], { fov: 30 }); await say(g, 'first.2', { to: S.neo, gesture: 'nod' });
        stop();
        await cut(g, 'neb-core');
      }, { keepCamera: true });
      const A = deck(g, { in: INSIDE, dead: ['mouse'] });
      const cy = hero(g, SHIP.cypher, [-0.7, 0, -5.0, -0.6], { cam: CAM_IN });
      const st = deckAt(g, 'stash');
      const stash = kit(g, 'btr_stash', 'stash', st, { size: [1.2, 0.5, 0.7] });
      await g.interact(stash, 'Uncover the rifle', { text: 'Fetch what you hid', r: 2 });
      g.control('none');
      await scene(g, async () => {
        const sp = local(st, st[3] || 0, 0, 0, 0.8); cy.place(sp, yawTo(sp, st));
        drift(g, local(st, st[3] || 0, 1.1, 1.1, 0.9), up(st, 0.3), { fov: 40 });
        cy.anim('pickup'); stash.to({ state: 1 }, 0.5); sfx(g, 'cloth'); await pause(g, 0.8);
        stash.set({ state: 2 }); cy.hold('lightning_rifle'); cy.pose('rifle_idle'); g.sfx('cock', { rate: 0.7 }); g.sfx('servo');
        frame(g, cy, 'low'); await say(g, 'rifle.1');
      });
      g.control('walk');
      const perch = [-4.4, 0, -3.4, 2.0];
      await g.reach(perch, { text: 'Get a clear shot at Tank', r: 1.5 });
      g.control('none'); cy.place(perch);
      await scene(g, async () => { A.tank.pose('idle'); A.tank.turn(cy); frame(g, A.tank, 'medium', { from: cy }); A.tank.emote('surprise'); await pause(g, 1); }, { keepCamera: true });
      aimCam(g, cy, A.tank);
      await arcRifle(g, A.tank, { text: 'Fire at Tank' });
      await scene(g, async () => {
        boltCam(g, cy, A.tank, { side: 1, ang: 2.2, d: 6.2, fov: 40 });
        await zap(g, cy, A.tank, { dur: 0.7, burn: 0.35 });
        A.tank.anim('stagger'); g.sfx('dry_fire'); g.fx('sparks', { pos: cy.at(0.15, 1.35, 0.8) });
        cy.aim = null; cy.pose('rifle_idle'); frame(g, cy, 'close', { angle: -0.5 }); await say(g, 'zap.1');
      }, { keepCamera: true });
      aimCam(g, cy, A.tank);
      await g.qte({ kind: 'mash', action: 'attack', label: 'Jolt the rifle back to life', count: 6, window: 2 });
      await scene(g, async () => {
        boltCam(g, cy, A.tank, { side: 1 });
        await zap(g, cy, A.tank); A.tank.wear('burned'); collapse(g, A.tank, 'death_front');
        const Z = A.dozer = npc(g, 'dozer', SHIP.dozer, [-6.0, 0, 2.6, 2.9]);
        frame(g, Z, 'close', { push: 0.15 }); await say(g, 'zap.2');
        run(g, Z, [-5.6, 0, -0.4], { speed: 4.5 }); g.say('zap.3', { wait: false });
      }, { keepCamera: true });
      const Z = A.dozer; Z.stop(); Z.place([-5.6, 0, -0.6]); Z.turn(cy, true); Z.anim('windup_heavy', { hold: true }); Z.emote('rage');
      aimCam(g, cy, Z, -1); slow(g, 3, 0.4);
      await arcRifle(g, Z, { text: 'Dozer!', x: 0.4, y: 0.2 });
      g.slowmo(1);
      await scene(g, async () => {
        boltCam(g, cy, Z, { side: -1, ang: 1.3 });
        await zap(g, cy, Z, { flash: 1, burn: 0.9 }); collapse(g, Z, 'death_back'); await pause(g, 1);
        await g.fadeOut(sec(g, 0.5));
      }, { keepCamera: true });
    } },

    { id: 'dead', title: 'Dead line', film: [5200, 5216], set: 'btr-tvshop', async run(g) {
      const A = shop(g, { at: { neo: 'phone_at', trinity: [0.6, 0, 1.5, -0.1], apoc: [1.4, 0, -1.5, 0], switch: 'sw1' }, play: 'neo', phone: false, hero: { control: 'none' } });
      const ph = g.prop('phone');
      g.music('dread', { level: 0.4 });
      ph.set({ state: 2 }); A.neo.hold('handset'); A.neo.pose('phone_talk');
      await scene(g, async () => {
        A.trinity.turn(A.neo, true); shot(g, [-0.45, 1.62, 4.0], [0.6, 1.45, 1.5], { fov: 32 });
        g.flash(0.25); g.sfx('zap', { vol: 0.25 }); await pause(g, 1.4);
        caption(g, '[silence on the line]'); g.music('none');
        await pause(g, 0.8); A.neo.turn(A.trinity, true); A.trinity.turn(A.neo, true);
        frame(g, A.neo, 'close', { from: A.trinity });
        await say(g, 'dead.1', { to: A.trinity });
        A.neo.hold(null); A.neo.pose('idle'); ph.set({ state: 0 }); g.sfx('phone_hangup'); A.neo.turn(null); A.trinity.turn(null);
      });
      // The helpless wait.
      hero(g, SHED.trinity, null, { walkOnly: true, cam: CAM_IN });
      A.trinity.hold('cellphone'); A.trinity.data.phone = false; g.music('sorrow', { level: 0.3 });
      g.bg(async () => { while (A.switch.data.pace !== false) { await walk(g, A.switch, [-1.2, 0, -2.5], { speed: 1.1 }); await g.wait(1); if (A.switch.data.pace === false) break; await walk(g, A.switch, 'sw1', { speed: 1.1 }); await g.wait(1); } });
      const look = (a, label, text, clip) => ({ at: a, label, r: 1.8, run: async () => { a.look(A.trinity); if (clip) a.anim(clip); g.toast(text, 3); g.score(TUNE.scoreStep); await pause(g, 1.5); a.look(null); } });
      await explore(g, { at: 't_call', label: 'Redial the operator', text: 'Call the ship again', r: 1.6 }, {
        neo: look(A.neo, 'Check on Neo', 'Neo stares at the dead receiver.', 'look_around'),
        apoc: look(A.apoc, 'Check on Apoc', 'Apoc keeps one eye on the door.', 'nod'),
      });
      A.switch.data.pace = false; A.switch.stop();
      g.control('none');
      await scene(g, async () => {
        A.trinity.place('t_call'); A.neo.place('n2'); A.apoc.place('ap2'); A.switch.place('sw3');
        delete A.trinity.data.phone; A.trinity.pose('phone_talk'); g.sfx('dial');
        drift(g, [1.2, 1.9, -6.3], [-0.3, 1.1, 0], { fov: 50, aperture: 0.15 });
        await say(g, 'dead.2'); await pause(g, 0.8);
      }, { keepCamera: true });
    } },

    { id: 'hello', title: 'Hello, Trinity', film: [5216, 5280], set: 'neb-core', async run(g) {
      const A = lair(g, { play: true, cy: [1.3, 0, -5.3, -2.2] }); const cy = A.cypher;
      g.music('betrayal', { level: 0.4 });
      await scene(g, async () => {
        const e = eyeOf(A.dozer); drift(g, [e[0] + 0.5, 0.5, e[2] + 1.5], mix3(e, up(A.dozer.pos, 0.2), 0.3), { fov: 40 }); await pause(g, 1.6);
        // Leaning over the console in half light, he takes the call.
        g.btr.rig = 1.2; g.sfx('beep');
        cy.mode = 'fixed'; cy.place([1.5, 0, -5.3, -2.6]); bend(cy, 0.45); cy.ik = { handL: cy.at(-0.25, 1.05, 0.45) };
        const ce = eyeOf(cy);
        drift(g, [ce[0] - 1.0, ce[1] - 0.12, Math.max(-6.0, ce[2] - 0.45)], up(ce, -0.08), { fov: 32, roll: 0.06, dur: 5, push: 0.1 });
        cy.anim('earpiece', { upper: true }); await say(g, 'hello.1');
        cy.ik = {}; unbend(cy); cy.mode = 'ground'; cy.pose('idle_cool'); cy.turn(A.trinity, true);
        frame(g, cy, 'close', { angle: -0.75, up: -0.25, push: 0.12, roll: -0.05 }); cy.emote('smirk'); await radio(g, 'hello.2');
        cy.pose('idle'); g.btr.rig = 1;
      });
      await g.reach(head(g, 2), { text: "Go to Trinity's chair", r: 1.3 });
      g.control('none');
      await scene(g, async () => {
        whisper(g, cy, 2);
        whisperShot(g, cy, 2, { dur: dur(g, 'love.1') }); await say(g, 'love.1');
        await cut(g, 'btr-tvshop');
        const S = listening(g);
        onLine(g, S, { dur: dur(g, 'love.3') }); await say(g, 'love.3');
        S.switch.look(S.trinity); frame(g, S.switch, 'close', { from: S.trinity }); await say(g, 'love.5');
        await cut(g, 'neb-core');
      }, { keepCamera: true });
      const B = lair(g, { cy: head(g, 2) }); whisper(g, B.cypher, 2);
      await scene(g, async () => {
        whisperShot(g, B.cypher, 2, { dur: dur(g, 'tired.1'), push: 0.2, r: 0.8, f: 0.1, u: 1.4 }); await say(g, 'tired.1');
        release(B.cypher); stand(B.cypher, head(g, 2)); B.cypher.turn(B.morpheus, true); B.cypher.look(B.morpheus);
        frame(g, B.cypher, 'close', { from: B.morpheus, dur: dur(g, 'tired.2') }); await say(g, 'tired.2');
      }, { keepCamera: true });
    } },

    { id: 'taunt', title: 'More real than this', film: [5280, 5333], set: 'neb-core', async run(g) {
      const A = lair(g, { play: true, cy: head(g, 2) }); const cy = A.cypher;
      g.music('betrayal', { level: 0.5 });
      await g.interact(beside(g, 1), 'Gloat over Morpheus', { text: "Pay the captain a visit", r: 1.8 });
      g.control('none');
      // Past Morpheus's shoulder, up at Cypher.
      const past = (c, o = {}) => aim(g, inChair(g, 1, o.r ?? 0.45, 1.28, -1.15), mix3(up(eyeOf(c), -0.15), inChair(g, 1, 0, 1.0, -0.7), o.k ?? 0.38), { fov: o.fov ?? 38, dur: o.dur, push: o.push ?? 0.08, skip: everyone(g), spread: 0.3 });
      await scene(g, async () => {
        astride(g, cy, 0.2);
        aim(g, inChair(g, 1, 2.2, 0.8, 0.6), inChair(g, 1, 0, 1.15, -0.2), { fov: 40, skip: everyone(g), dur: dur(g, 'gloat.1') }); await say(g, 'gloat.1');
        astride(g, cy, 0.35);
        past(cy, { dur: dur(g, 'gloat.2'), push: 0.15 }); await say(g, 'gloat.2');
        await radio(g, 'sold.1');
        past(cy, { r: 0.4, fov: 32, k: 0.25, dur: dur(g, 'sold.2') }); g.cam.handheld = 1; await say(g, 'sold.2');
        await cut(g, 'btr-tvshop');
      }, { keepCamera: true });
      const S = listening(g);
      onLine(g, S, { d: 1.3 });
      await ask(g, ['sold.3'], { prompt: 'Answer him', limit: 8 });
      await scene(g, async () => { drift(g, [1.6, 1.8, 3.6], [-0.4, 1.2, -3], { fov: 46, aperture: 0.15 }); await radio(g, 'sold.4'); }, { keepCamera: true });
      onLine(g, S, { d: 1.1, fov: 28, side: -1 });
      await ask(g, ['sold.5'], { prompt: 'Answer him', limit: 8 });
      await scene(g, async () => {
        await cut(g, 'neb-core');
        const B = lair(g, { cy: head(g, 1) }); astride(g, B.cypher, 0.3);
        past(B.cypher, { fov: 30, k: 0.2, dur: dur(g, 'sold.6'), push: 0.15 }); await say(g, 'sold.6');
      }, { keepCamera: true });
    } },

    { id: 'unplug', title: 'One tug', film: [5333, 5385], set: 'neb-core', async run(g) {
      let A = lair(g, { play: true, cy: [5.2, 0, 1.5, -2.5] });
      g.music('betrayal', { level: 0.7 });
      await g.reach(head(g, 4), { text: "Walk to Apoc's chair", r: 1.4 });
      g.control('none');
      await scene(g, async () => { loom(g, A.cypher, 4, { dur: dur(g, 'apoc.1') }); await say(g, 'apoc.1'); A.cypher.look(null); }, { keepCamera: true });
      await pullPlug(g, A, 'apoc', "Apoc's jack");
      await pause(g, 0.6);
      await cut(g, 'btr-tvshop');
      const S = listening(g, { at: { trinity: [-0.3, 0, -2.8, 0.15], apoc: DEAD.deadAt.apoc, neo: [-1.3, 0, -1.2, 2.6], switch: [1.6, 0, -2.2, -2.4] } });
      const kneelers = () => { seat(S.switch, [1.25, 0, -1.5, -1.7], 'kneel'); seat(S.neo, [-0.25, 0, -1.2, 1.9], 'kneel'); };
      await scene(g, async () => {
        // Rack focus from Trinity to Apoc behind her.
        const cam = [0.1, 1.62, -4.4], tall = isTall(g), fov = tall ? 34 : 28, near = tall ? 1.5 : 1.1;
        S.trinity.place(mark(g, cam, 0, fov, near, tall ? 0.4 : 0.42), Math.PI - 0.25); S.apoc.place(mark(g, cam, 0, fov, 3.5, tall ? -0.4 : -0.38), Math.PI + 0.15);
        S.neo.place([-2.4, 0, -2.6, 1.8]); S.switch.place([2.4, 0, -2.8, -2.2]); S.apoc.pose('idle_tense');
        const ap = S.apoc.eye, look = [cam[0], (S.trinity.eye[1] + ap[1]) / 2 - 0.06, 0];
        shot(g, cam, look, { fov, focus: dist(cam, S.trinity.eye), aperture: 0.8 }); await pause(g, 0.8);
        rack(g, dist(cam, ap));
        await say(g, 'apoc.2', { to: S.trinity });
        slow(g, 1, 0.4); collapse(g, S.apoc); S.trinity.turn(S.apoc);
        shot(g, [-1.0, 1.5, -4.6], [0.4, 0.9, -1.3], { fov: 42 }); await pause(g, 1.4);
        g.sfx('flatline', { vol: 0.4 });
        run(g, S.switch, [1.25, 0, -1.5, -1.7]); run(g, S.neo, [-0.25, 0, -1.2, 1.9]);
        await radio(g, 'apoc.3');
        kneelers();
        S.trinity.place([-0.5, 0, -3.4, 0.3]);
        onLine(g, S, { dur: dur(g, 'deal.1') }); await say(g, 'deal.1');
        await cut(g, 'neb-core');
      }, { keepCamera: true });
      A = lair(g, { dead: ['apoc'], cy: head(g, 5) });
      await scene(g, async () => {
        A.cypher.turn(A.switch.eye, true);
        A.cypher.pose('idle_cool'); frame(g, A.cypher, 'low', { dur: dur(g, 'deal.2'), angle: 0.6, zoom: 0.8 }); await say(g, 'deal.2'); A.cypher.pose('idle');
        loom(g, A.cypher, 5, { fov: 30, dur: dur(g, 'deal.3') }); await say(g, 'deal.3');
        await cut(g, 'btr-tvshop');
      }, { keepCamera: true });
      const R = listening(g, { dead: ['apoc'], deadAt: DEAD.deadAt, at: { trinity: [-0.5, 0, -3.4, 0.3] } });
      seat(R.switch, [1.25, 0, -1.5, -1.7], 'kneel'); seat(R.neo, [-0.25, 0, -1.2, 1.9], 'kneel');
      onLine(g, R, { d: 1.2, fov: 28 });
      await ask(g, ['deal.4'], { prompt: 'He is standing over Switch', limit: 6 });
      await scene(g, async () => {
        R.switch.look(R.trinity); R.switch.emote('fear');
        around(g, R.switch, -0.35, 0.35, 1.0, { fov: 26, dy: -0.05, dur: dur(g, 'deal.5') });
        await say(g, 'deal.5');
        collapse(g, R.switch, 'death_back'); g.sfx('flatline', { vol: 0.3 }); await pause(g, 1.1);
        await cut(g, 'neb-core');
      }, { keepCamera: true });
      A = lair(g, { dead: ['apoc'], cy: head(g, 5) });
      await scene(g, async () => {
        atJack(g, A.cypher, 5); A.cypher.ik = {}; leanShot(g, 5);
        A.cypher.anim('pull_plug'); await pause(g, 0.85); sever(g, A, 'switch'); await pause(g, 1.1);
        g.screen({ kind: 'btr-vitals', paint: D.vitals, name: 'SWITCH', after: 0.3 }); g.sfx('flatline', { vol: 0.5 }); await pause(g, 1.3); g.screen(null);
      }, { keepCamera: true });
    } },

    { id: 'proof', title: 'Yes or no', film: [5385, 5438], set: 'btr-tvshop', async run(g) {
      g.music('betrayal', { level: 0.6 });
      const look = { ...DEAD, at: { trinity: 't_look', neo: 'n_look' } };
      await scene(g, async () => {
        const S = listening(g, { ...DEAD, at: { trinity: [-0.5, 0, -3.4, 0.3], neo: [0.6, 0, -2.6, -1.5] } });
        g.cam.handheld = 1.2; onLine(g, S, { d: 1.8, fov: 34 }); await say(g, 'deal.7');
        await cut(g, 'neb-core');
      }, { keepCamera: true });
      const A = lair(g, { dead: ['apoc', 'switch'], cy: [-3.2, 0, 4.6, 1.6] });
      await scene(g, async () => {
        const cy = A.cypher;
        walk(g, cy, [[0, 0, 6.0], [3.4, 0, 4.4], head(g, 0)], { speed: 1.7 });
        g.cam.shot({ pos: [1.5, 1.6, 6.9], look: cy, fov: 36, dur: 6, to: { pos: [4.5, 1.7, 6.2] }, aperture: 0.3 });
        await say(g, 'proof.1');
        cy.stop(); loom(g, cy, 0, { dur: dur(g, 'proof.2') });
        await say(g, 'proof.2');
        cy.look(null); stand(cy, head(g, 0)); cy.turn(A.neo.eye, true);
        frame(g, cy, 'ecu', { dur: dur(g, 'proof.4'), push: 0.12 }); await say(g, 'proof.4');
        await cut(g, 'btr-tvshop');
      }, { keepCamera: true });
      const S = listening(g, look);
      S.neo.turn(S.trinity, true); S.trinity.turn(S.neo, true);
      await scene(g, async () => { frame(g, S.trinity, 'close', { from: S.neo, dur: dur(g, 'proof.5'), push: 0.15 }); S.trinity.look(S.neo); await radio(g, 'proof.5'); }, { keepCamera: true });
      g.music('resolve', { level: 0.4, fade: 2 });
      S.trinity.show(false); S.neo.look(S.trinity.eye); S.neo.data.glance = false; S.neo.data.fidget = false;
      const e0 = S.trinity.eye, e1 = S.neo.at(0, S.neo.eye[1] - S.neo.pos[1] - 0.01, 0.1); let gaze = 0, held = true;
      // Cancel the idle sway of the drawn body so the mark stays between his eyes.
      g.view(V => {
        const l = new V.THREE.Vector3(), r = new V.THREE.Vector3();
        return () => {
          const f = held && V.figure(S.neo), B = f?.bones; if (!B?.eyeL || !B.eyeR) return;
          B.eyeL.getWorldPosition(l).lerp(B.eyeR.getWorldPosition(r), 0.5);
          const dx = e1[0] - l.x, dz = e1[2] - l.z;
          if (Math.hypot(dx, dz) < 0.3) { f.root.position.x += dx; f.root.position.z += dz; f.root.updateMatrixWorld(true); }
        };
      });
      g.cam.drive(c => { c.pos = e0; c.look = e1; c.fov = 36 - gaze * 10; c.aperture = 0.8; c.focusOverride = undefined; });
      await holdGaze(g, { eye: e1 }, { tick: s => { gaze = s.v; g.grade({ vignette: 0.3 + s.v * 0.5 }); } });
      held = false;
      await ask(g, [{ text: 'Yes.', value: 'yes' }], { prompt: 'Do you believe?' });
      await scene(g, async () => {
        S.trinity.show(true); g.grade({ vignette: 0.3 });
        frame(g, S.trinity, 'ecu', { from: S.neo }); await say(g, 'yes.1'); await pause(g, 0.6);
      }, { keepCamera: true });
    } },

    { id: 'rise', title: 'Tank rises', film: [5438, 5452], set: 'neb-core', async run(g) {
      const A = lair(g, { dead: ['apoc', 'switch'], cy: head(g, 0), rifle: false });
      const cy = A.cypher; atJack(g, cy, 0);
      const T = hero(g, 'tank:burned', null, { control: 'none' }); seat(T, TANK_DOWN, 'dead_front');
      g.music('none'); g.grade({ desat: 0.5, vignette: 0.7 }, true);
      shot(g, [T.pos[0] + 1.9, 0.7, T.pos[2] - 0.9], up(T.at(0, 0, 0.3), 0.4), { fov: 44, tall: { pos: up(T.at(0.3, 0, 2.6), 1.1), look: up(T.at(0, 0, 0.3), 0.45) } });
      g.sfx('heartbeat');
      await haul(g, { text: 'Get up, Tank', sub: 'Everything burns', label: 'Rise', sec: 2.2, col: '#8fd3ff', sfx: 'breath', tick: s => {
        g.grade({ desat: 0.5 - s.v * 0.5, vignette: 0.7 - s.v * 0.4 });
        if (s.v > 0 && !T.act) T.anim('get_up_front', { speed: 0.001, from: 0.01 });
        if (T.act) T.act.t = 0.01 + s.v * 0.8;
      } });
      // Tank leans out from beside the core; Cypher stands in the open beyond Neo's chair.
      const spot = [2.3, 0, -1.5, 0.6], mark = [4.6, 0, 1.7, -0.6];
      await scene(g, async () => {
        await g.fadeOut(sec(g, 0.3));
        stand(T, spot); cy.ik = {}; cy.place(mark); T.turn(cy, true); cy.turn(yawTo(spot, mark) + 0.5, true);
        T.hold('lightning_rifle'); T.pose('rifle_idle'); T.effect('blood', 0.25); T.emote('angry', 0.8); T.look(cy);
        g.fadeIn(sec(g, 0.4)); g.music('resolve', { level: 0.8 });
        // Tank is back on his feet beside the core; Cypher hears the rifle and turns.
        const y = yawTo(spot, mark), te = eyeOf(T);
        drift(g, local(te, y, 0.75, -0.05, 1.8), local(te, y, 0.05, -0.26, 0.1), { fov: 34, aperture: 0.5, dur: 2.5, push: 0.15, fit: 0.9 });
        await pause(g, 0.7); g.sfx('cock', { rate: 0.7 }); await pause(g, 0.8);
        frame(g, cy, 'close', { from: T }); cy.turn(T); await pause(g, 0.6); await say(g, 'rise.1', { to: T });
        frame(g, T, 'close', { from: cy, side: -1 }); lit(g, { who: T.id, side: -1, k: 1.8, ang: 60, el: 15, r: 1.6, key: '#d8ecf4' }); await say(g, 'rise.2', { to: cy });
      }, { keepCamera: true });
      cy.turn(T, true); aimCam(g, T, cy, -1);
      await arcRifle(g, cy, { text: 'End it', sway: 1.5, x: 0.35, y: -0.35 });
      award(g, TUNE.scoreClean, 'Believe it or not');
      await scene(g, async () => {
        drift(g, [6.6, 2.0, -2.2], [3.4, 1.2, 0.1], { fov: 52, aperture: 0.1, push: 0.05, tall: { pos: [2.4, 2.1, -3.4] }, fit: [T, cy] });
        slow(g, 1.2, 0.4);
        await zap(g, T, cy, { dur: 1.6, flash: 1 });
        cy.data.wear = null; collapse(g, cy, 'death_back'); g.fx('smoke_puff', { pos: cy.chest, scale: 2 });
        await pause(g, 0.8);
        T.aim = null; T.hold(null); T.pose('idle'); T.effect('glow', 0); around(g, T, 0.6, -0.3, 1.8, { fov: 42, dy: -0.4 }); T.anim('kneel_down', { hold: true }); await pause(g, 1.4);
      }, { keepCamera: true });
    } },

    { id: 'home', title: 'Your turn', film: [5452, 5488], set: 'btr-tvshop', async run(g) {
      const S = shop(g, { ...DEAD, at: { trinity: 't_end', neo: 'n_end' }, play: 'trinity', phone: false, hero: { control: 'none' } });
      const ph = g.prop('phone');
      g.music('sorrow', { level: 0.35 });
      drift(g, [0, 1.55, 0.9], [0, 1.45, 3.4], { fov: 34, aperture: 0.4, dur: 12, push: 0.08, tall: { pos: [0, 1.5, -1.8], look: [0, 1.45, 3.4], fov: 36 }, fit: [S.trinity, S.neo] });
      lit(g, { ang: 35, k: 1.2, r: 1.5 });   // both stand in profile
      await pause(g, 1.2);
      const stop = ring(g, ph.pos); ph.set({ state: 1 });
      await scene(g, async () => { S.neo.look(ph.pos); S.trinity.look(ph.pos); await pause(g, 1.2); S.neo.look(S.trinity); S.trinity.look(S.neo); await say(g, 'home.1', { gesture: 'nod' }); }, { keepCamera: true });
      await g.interact(null, 'Go home');
      stop();
      await scene(g, async () => {
        S.trinity.turn(ph.pos); S.trinity.anim('phone_answer'); await pause(g, 0.5);
        g.sfx('phone_pickup'); ph.set({ state: 2 }); S.trinity.hold('handset');
        g.fx('jack_out', { actor: S.trinity }); g.sfx('jack_out'); await g.fadeOut(sec(g, 0.5), [1, 1, 1]);
        await cut(g, 'neb-core', { fadeIn: 0.8 });
      }, { keepCamera: true });
      const A = lair(g, { dead: ['apoc', 'switch'], cy: false });
      seat(npc(g, 'cypher', SHIP.cypher, [4.6, 0, 1.7, -2.5]), [4.6, 0, 1.7, -2.5], 'dead_back');
      const T = hero(g, SHIP.trinity, null, { control: 'none' }); seat(T, chair(g, 2), 'lie_chair'); T.data.jacked = false; delete T.data.gestures;
      const s = headSide(g, 2), tp = inChair(g, 2, s * 0.7, 0, -0.25);
      seat(A.tank, [...tp, yawTo(tp, inChair(g, 2, 0, 0, -0.6))], 'kneel'); A.tank.look(T);
      const two = o => aim(g, inChair(g, 2, -s * 0.5, 1.45, 1.3), inChair(g, 2, s * 0.35, 1.12, -0.45), { fov: 40, skip: everyone(g), tall: { pos: inChair(g, 2, -s * 0.2, 1.7, 1.8) }, fit: [T, A.tank], ...o });
      await scene(g, async () => {
        bodyShot(g, 2); T.emote('neutral'); await pause(g, 1);
        T.look(A.tank); two(); await say(g, 'home.2', { to: A.tank });
        around(g, A.tank, 0.35 * s, -0.05, 1.1, { fov: 32 }); await say(g, 'home.3', { to: T });
      }, { keepCamera: true });
      await ask(g, [{ line: 'home.4', value: 1 }], { cover: () => bodyShot(g, 2, { fov: 30 }) });
      await scene(g, async () => {
        around(g, A.tank, 0.35 * s, 0, 1.0, { fov: 30, dur: 5 }); A.tank.emote('grief'); A.tank.look(null); await pause(g, 2.2);
        // They hold each other in the open floor beyond the chair.
        const p = [3.9, 0, -4.6, -2.2], gap = (g.clip('embrace').pair?.dist || 0.36) + 0.04;
        stand(T, p); stand(A.tank, [...T.at(0, 0, gap), p[3] + Math.PI]); T.look(null); A.tank.look(null);
        T.solid = A.tank.solid = false; T.mode = A.tank.mode = 'fixed';
        T.anim('embrace', { hold: true }); A.tank.anim('embrace', { hold: true });
        const m = up(T.at(0, 0, gap / 2), 1.56);
        T.emote('grief', 0.7); A.tank.emote('grief', 0.8);
        drift(g, local(m, p[3] + 2.45, 0, 0.05, 1.4), up(m, -0.05), { fov: 26, dur: 6, push: 0.15, aperture: 0.6, fit: 0.7 });
        lit(g, { who: A.tank.id, side: -1, k: 1.6, ang: 60, el: 18, r: 1.6, key: '#d8ecf4' });
        await pause(g, 3.2); await g.fadeOut(sec(g, 1.5));
      }, { keepCamera: true });
    } },
  ],
});
