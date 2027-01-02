// Chapter 19: Inside the Walls (4878–5108 s).
import lines from './lines/walls.js';
import { TUNE, SHED, SHIP, castOf, chapter, hero, npc, crew, seat, walk, run, up, sec, pause, scene, shot, drift, frame, around, say, cut, sfx, impact, slow, award, collapse, deck, tankShot, revive, ease, lastStand } from './lib.js';
import { descend, stifle, wallFire, slideDown, haul } from './play.js';
import { BATH_Y as B, BARS, SHAFT } from './sets/walls.js';
import { damp, clamp } from '../../core/util.js';

const HANG = { mode: 'fixed', base: 'hang', solid: false, fx: { wet: 0.5 } };
const SPOTS = { trinity: 'sh_a', apoc: 'sh_b', morpheus: 'sh_c', cypher: 'sh_d', switch: 'sh_e' };
const trooper = (g, id, at, o = {}) => npc(g, id, 'cop:tactical', at, { held: { handR: 'smg' }, base: 'rifle_aim', team: 'foe', ...o, data: { torch: 1, ...(o.data || {}) } });
function shaft(g, at = 'sh_mid', dy = 0) {
  const neo = hero(g, SHED.neo, at, { ...HANG, control: 'none' });
  const A = crew(g, SHED, Object.fromEntries(Object.entries(SPOTS).map(([k, v]) => { const p = g.anchor(v); return [k, [p[0], p[1] + dy, p[2], p[3]]]; })), { ...HANG, fx: { wet: 0.5 } });
  return { neo, A };
}
/** Close-up inside the narrow shaft, from along its length. */
const tight = (g, a, side = 1, o = {}) => { const e = a.eye; return drift(g, [clamp(e[0] + 0.35, -0.3, 0.55), e[1] + 0.05, clamp(e[2] + side * 0.85, -1.95, 1.95)], up(e, -0.08), { fov: 44, push: 0.08, ...o }); };
/** The film's cross-section: the near end of the shaft is removed. */
function cutaway(g, on) { g.prop('cutaway').show(!on); g.btr.cutaway = on; }
function holes(g, n, seed = 1) { const w = g.prop('plaster'); w.data.holes ||= []; for (let i = 0; i < n; i++) { const k = i * 12.9898 + seed * 78.233, r1 = Math.abs(Math.sin(k) * 43758.5453) % 1, r2 = Math.abs(Math.sin(k * 1.7) * 24634.6345) % 1; w.data.holes.push([(r1 - 0.5) * 3.4, 0.6 + r2 * 1.9]); } }
function punch(g, p) { const w = g.prop('plaster'); (w.data.holes ||= []).push([p[2], p[1] - B]); if (w.data.holes.length > TUNE.wallMaxHoles) w.data.holes.shift(); g.fx('dust', { pos: [0.65, p[1], p[2]], dir: [-1, 0, 0], scale: 0.6 }); g.fx('debris', { pos: [0.65, p[1], p[2]], dir: [-1, 0.2, 0], surface: 'plaster', scale: 0.4 }); }
const breach = g => { g.prop('plaster').set({ state: 1 }); g.world.enable('plaster', false); };

export default chapter({
  id: 'walls', lines, sets: ['btr-eighth', 'btr-walls', 'neb-core', 'btr-streets'],
  cast: [...castOf(SHED, ['neo', 'morpheus', 'trinity', 'cypher', 'apoc', 'switch']), 'smith', 'brown', 'cop:tactical', SHIP.tank],
  clips: ['hang', 'climb', 'choke', 'choked', 'struggle', 'wall_slam', 'pistol_fire'], fx: ['debris', 'dust', 'muzzle', 'splash', 'blood'],
  beats: [
    { id: 'search', title: 'Empty rooms', film: [4878, 4889], set: 'btr-eighth', async run(g) {
      g.prop('hole').set({ state: 1 }); g.prop('coats').show(true); g.prop('drape').set({ state: 1 });
      const S = hero(g, 'smith', [-2.6, 0, -12, -1.57], { walkOnly: true }), Br = npc(g, 'brown', 'brown', [-2.2, 0, -11.3, -1.57]);
      trooper(g, 't0', [-3.5, 0, -10.5, -2.2]); trooper(g, 't1', [-4.5, 0, -13.8, -1.2]);
      g.music('dread', { level: 0.4 });
      await scene(g, async () => {
        walk(g, S, 'agent1', { speed: 1.1 }); walk(g, Br, 'agent2', { speed: 1.1 });
        await shot(g, [-8.8, 1.3, -12.4], [-4, 1.6, -11.8], { fov: 40, to: { pos: [-8.2, 1.35, -12.3] }, dur: 2.6 });
        frame(g, Br, 'medium', { from: S }); await say(g, 'search.1', { to: S });
      });
      g.banner('Agent Smith', '', 2);
      Br.follow(S, { gap: 1.6 });
      await g.interact('coats_at', 'Examine the coats', { text: 'Search the room', r: 2 });
      await scene(g, async () => {
        S.look([-7.2, 0, -13.2]); frame(g, S, 'close', { angle: 0.5 }); await pause(g, 1.2);
        const t = trooper(g, 't2', [-11, 0, -10.6, Math.PI]); walk(g, t, [-12.8, 0, -13.2], { speed: 1.3 });
        await shot(g, [-11.5, 0.2, -13.3], [-13.9, 0.5, -12], { fov: 50, to: { pos: [-11.8, 0.2, -13.0] }, dur: 2.4 });
      }, { keepCamera: true });
    } },

    { id: 'descend', title: 'Down the wet wall', film: [4889, 4925], set: 'btr-walls', async run(g) {
      const top = 22.4, { neo, A } = shaft(g, [0, top, 0, -Math.PI / 2]);
      const rel = { apoc: [-3.6, 0.8], switch: [-2.4, -0.9], trinity: [-1.2, 1.1], morpheus: [1.0, -1.1], cypher: [2.0, 1.0] };
      for (const id in A) A[id].place([0, top + rel[id][0], rel[id][1], -Math.PI / 2]);
      g.music('stealth', { level: 0.3 });
      await scene(g, async () => {
        await shot(g, [0.1, 26.8, 0.3], [0, 15, 0], { fov: 55, to: { pos: [0.1, 26.5, 0.2] }, dur: 2, aperture: 0.2 });
        tight(g, A.morpheus, -1); await say(g, 'search.2');
      }, { keepCamera: true });
      cutaway(g, true);
      let cy = neo.pos[1] + 1;
      g.cam.drive((c, dt) => { cy = dt ? damp(cy, neo.pos[1] + 0.6, 4, dt) : neo.pos[1] + 0.6; c.pos = [0.3, cy + 0.3, -7.5]; c.look = [0, cy, 0]; c.fov = 42; c.aperture = 0; });
      const W = g.prop('plaster');
      let warned = false;
      const r = await descend(g, neo, {
        len: top - (B + 0.1),
        onPhase: (ph, s) => { W.data.sweep = ph === 'go' ? 0 : ph === 'warn' ? 0.4 : 1; W.data.sweepY = neo.pos[1]; if (ph === 'warn' && !warned) { warned = true; g.say('search.3', { wait: false }); } if (ph === 'hold') { sfx(g, 'step'); g.after(0.8, () => sfx(g, 'step')); g.after(1.6, () => sfx(g, 'step')); } },
        tick: (s, dt) => { for (const id in A) { const a = A[id]; a.pos[1] = damp(a.pos[1], neo.pos[1] + rel[id][0], 3, dt); a.base = Math.abs(a.pos[1] - neo.pos[1] - rel[id][0]) > 0.15 ? 'climb' : 'hang'; } },
      });
      W.data.sweep = 0; cutaway(g, false);
      if (r.t < 22) award(g, TUNE.scoreClean, 'Silent descent');
    } },

    { id: 'dust', title: 'Dust', film: [4925, 4947], set: 'btr-walls', async run(g) {
      const { neo, A } = shaft(g, [0, B + 0.1, 0, -Math.PI / 2]);
      g.music('dread', { level: 0.5 });
      const cop = trooper(g, 'cop0', 'b_door');
      await scene(g, async () => {
        g.cam.handheld = 1.2; tight(g, A.cypher, 1);
        g.leap(A.cypher, up(A.cypher.pos, -0.4), 0.25, { face: false, stay: true }); sfx(g, 'impact_metal', { vol: 0.5 });
        g.fx('dust', { pos: A.cypher.pos, scale: 1.5 });
        await say(g, 'slip.1');
        tight(g, A.morpheus, -1); await say(g, 'slip.2');
      }, { keepCamera: true });
      g.emit('dust_motes', { pos: up(A.cypher.pos, 1.5), size: [1.2, 2, 2], count: 400 });
      // The player takes Cypher's side of the struggle.
      hero(g, SHED.cypher, null, { control: 'none' }); A.cypher.mode = 'fixed';
      g.banner('Cypher', 'Keep quiet', 1.8);
      tight(g, A.cypher, 1, { dur: 12 }); A.cypher.emote('effort');
      g.say('cough.1', { wait: false });
      walk(g, cop, 'b_cop', { speed: 0.8 });
      const r = await stifle(g, { onSpike: () => { g.fx('dust', { pos: up(A.cypher.eye, 0.6), scale: 0.5 }); A.cypher.anim('gasp', { upper: true }); } });
      if (r.clean) award(g, TUNE.scoreClean, 'Held it in');
      await scene(g, async () => {
        cop.place('b_cop');
        drift(g, [1.2, B + 1.5, -1.6], up(cop.eye, -0.2), { fov: 42 }); await pause(g, 1);
        tight(g, A.cypher, 1); g.cam.handheld = 1.5;
        await say(g, 'cough.2'); g.fx('dust', { pos: A.cypher.eye });
        const S = npc(g, 'smith', 'smith', 'b_door');
        around(g, S, 0.4, -0.1, 1.1, { fov: 34 }); await say(g, 'found.1');
        g.music('action', { level: 0.9 });
        frame(g, cop, 'medium'); await say(g, 'found.2');
      }, { keepCamera: true });
    } },

    { id: 'fire', title: 'Through the plaster', film: [4947, 4962], set: 'btr-walls', async run(g) {
      const { neo, A } = shaft(g);
      neo.hold('pistol'); A.apoc.hold('pistol'); A.apoc.place([0, B - 0.2, 1.5, Math.PI / 2]);
      g.music('action', { level: 0.9 });
      const camP = [-0.62, B + 1.55, 0], fov = 78, d = SHAFT.wallX - camP[0], th = Math.tan(fov * Math.PI / 360) * d;
      const toWorld = (x, y) => [SHAFT.wallX, camP[1] + y * th, x * th * 16 / 9];
      await scene(g, async () => {
        neo.place([0, B + 0.1, 0, 0.6]); g.cam.handheld = 1.5;
        tight(g, neo, 1);
        for (let i = 0; i < 8; i++) { punch(g, [0.7, B + g.rand.range(0.8, 2.4), g.rand.range(-1.6, 1.6)]); sfx(g, 'smg', { vol: 0.7 }); g.shake(0.3); await g.wait(g.quick ? 0.02 : 0.09); }
        neo.anim('recoil');
        drift(g, [-0.3, B + 1.2, -1.9], [0.3, B + 1.5, 1.5], { fov: 60 });
        await say(g, 'fire.1');
      }, { keepCamera: true });
      holes(g, 10);
      neo.place([0, B + 0.1, -0.5, Math.PI / 2]); neo.show(false); neo.pose('pistol_aim');
      for (const id of ['trinity', 'morpheus']) A[id].pos[1] -= id === 'trinity' ? 1.8 : -2.2;
      shot(g, camP, [SHAFT.wallX, camP[1], 0], { fov, aperture: 0 });
      const W = g.prop('plaster'); W.data.shadows = [];
      g.after(sec(g, 5), () => g.say('fire.2', { wait: false }));
      const r = await wallFire(g, {
        toWorld,
        onSpawn: f => { f.a = trooper(g, 'w' + f.id, [2.2, B, 0, -Math.PI / 2]); f.sh = { z: 0, y: 0, k: 0 }; W.data.shadows.push(f.sh); },
        onMove: f => { const p = toWorld(f.x, f.y); f.sh.z = p[2]; f.sh.y = p[1] - B; f.sh.k = f.tele; f.a.pos[0] = 1.6; f.a.pos[2] = clamp(p[2] * 1.4, -1.9, 1.9); },
        onShot: (p, hit) => { sfx(g, 'pistol'); g.fx('muzzle', { pos: [-0.2, B + 1.3, 0.2], dir: [1, 0, 0], weapon: 'pistol' }); punch(g, p); g.shake(0.12); W.data.kick = 1; if (hit) { sfx(g, 'impact_flesh', { pos: p }); if (hit.alive) hit.a.anim('hit_shot'); } },
        onKill: f => { f.sh.dead = true; W.data.shadows = W.data.shadows.filter(s => s !== f.sh); collapse(g, f.a, 'death_back'); sfx(g, 'ko', { pos: f.a.pos }); },
        onIncoming: (f, hit) => { const p = toWorld(f.x, f.y); for (let i = 0; i < 4; i++) g.after(i * 0.07, () => { punch(g, [0.7, p[1] + g.rand.range(-0.4, 0.4), clamp(p[2] + g.rand.range(-0.5, 0.5), -1.9, 1.9)]); sfx(g, 'smg', { vol: 0.6 }); }); sfx(g, 'bullet_by'); g.shake(hit ? 0.4 : 0.15); },
      });
      if (r.acc > 0.6) award(g, TUNE.scoreClean, 'Dead eye');
    } },

    { id: 'grab', title: 'An Agent', film: [4962, 4989], set: 'btr-walls', async run(g) {
      const { neo, A } = shaft(g); holes(g, 40, 3); neo.hold('pistol'); neo.pose('pistol_idle');
      A.morpheus.place([0, B + 0.2, 1.2, Math.PI / 2]); A.cypher.place([0, B + 1.2, -1.5, 0.8]); A.trinity.place([0, B - 0.6, -1.1, 0.5]);
      const S = npc(g, 'smith', 'smith', [4, B, 0.4, -Math.PI / 2], { team: 'foe' });
      g.music('dread', { level: 0.7 });
      await scene(g, async () => {
        walk(g, S, [1.5, B, 0.1, -Math.PI / 2], { speed: 1.6 });
        await shot(g, [1.1, B + 0.15, -0.9], [2.6, B + 0.25, 0.3], { fov: 40, dur: 1.8 });
        tight(g, neo, 1); neo.anim('reload'); g.sfx('reload'); await pause(g, 1);
        S.place([1.25, B, 0, -Math.PI / 2]);
        g.prop('plaster').set({ state: 0.4 }); g.fx('debris', { pos: [0.7, B + 1.5, 0], dir: [-1, 0, 0], surface: 'plaster', scale: 1.5 });
        g.sfx('wall_break'); impact(g, true);
        neo.hold(null); neo.place([0.25, B + 0.05, 0, Math.PI / 2]); neo.pose('choked'); S.pose('choke'); S.ik = { handR: up(neo.eye, -0.2) };
        g.music('action_big', { level: 1 });
        tight(g, A.cypher, 1); await say(g, 'grab.1');
      }, { keepCamera: true });
      g.cam.handheld = 1.5; tight(g, neo, -1, { fov: 50 });
      g.say('grab.2', { wait: false }); g.grade({ vignette: 0.8, desat: 0.4 });
      await g.qte({ kind: 'mash', action: 'attack', label: 'Struggle', count: 10, window: 2.5, retry: false });
      await scene(g, async () => {
        g.grade({ vignette: 0, desat: 0 });
        tight(g, A.trinity, 1); await say(g, 'go.1');
        // Morpheus goes through the wall.
        shot(g, [4.5, B + 3.4, 0.6], [2.5, B, 0], { fov: 65, aperture: 0.1 });
        breach(g); S.ik = {}; neo.pose('hang'); neo.place([-0.1, B + 0.1, -0.3, Math.PI / 2]);
        g.fx('debris', { pos: [0.9, B + 1.5, 0.5], dir: [1, 0.2, 0], surface: 'plaster', scale: 3, size: [0.2, 2.5, 3] }); g.fx('dust', { pos: [1.5, B + 1.2, 0.5], scale: 3 });
        g.sfx('wall_break'); g.sfx('boom_low'); impact(g, true); slow(g, 1.2, 0.3);
        A.morpheus.pose('idle'); A.morpheus.anim('dive', { hold: true }); S.pose('idle'); S.anim('knockdown', { hold: true });
        g.leap(S, [3.6, B, 0.2], 0.6, { face: false, stay: true, arc: 0.2 });
        await g.leap(A.morpheus, [3.0, B, 0.5], 0.6, { stay: true, arc: 0.3 });
        g.sfx('body_fall'); g.shake(0.5);
        seat(S, [3.6, B, 0.2, -Math.PI / 2], 'lie', 0); seat(A.morpheus, [3.3, B, 0.75, -2.6], 'kneel'); A.morpheus.pose('struggle');
        drift(g, [5.6, B + 0.6, -1.8], [3.3, B + 0.6, 0.4], { fov: 48 });
        await say(g, 'go.2', { to: A.trinity });
        tight(g, neo, 1); await say(g, 'go.3');
        around(g, A.morpheus, 0.5, 0.1, 1.2); await say(g, 'go.4');
      }, { keepCamera: true });
    } },

    { id: 'escape', title: 'Let go', film: [4989, 5003], set: 'btr-walls', async run(g) {
      const { neo, A } = shaft(g, [0, B - 0.6, 0, -Math.PI / 2]); breach(g); A.morpheus.remove();
      A.trinity.place([0, B - 0.8, -1.0, 0]); neo.yaw = Math.PI;
      g.music('chase', { level: 0.8 });
      await scene(g, async () => {
        tight(g, A.trinity, 1); await say(g, 'go.5');
        shot(g, [0.1, B + 4, 0.2], [0, 4, 0], { fov: 55, aperture: 0.1 });
        for (const id of ['apoc', 'switch', 'cypher']) { A[id].pose('fall'); g.leap(A[id], [0, 0.5, A[id].pos[2]], 2.2, { face: false, stay: true, ease: t => t * t }).then(() => { A[id].show(false); g.sfx('splash', { vol: 0.5 }); }); }
        await pause(g, 1.4);
        neo.look(A.trinity); A.trinity.look(neo);
        drift(g, [0.5, B + 1.0, 0.9], up(neo.eye, -0.1), { fov: 44 }); await say(g, 'go.6');
        drift(g, [0.55, B + 0.9, 0.6], up(A.trinity.eye, -0.1), { fov: 36 }); await say(g, 'go.7');
      }, { keepCamera: true });
      for (const id of ['apoc', 'switch', 'cypher']) A[id].remove();
      neo.look(null); A.trinity.look(null);
      await g.interact(null, 'Let go');
      neo.pose('fall'); neo.yaw = -Math.PI / 2; A.trinity.pose('fall'); A.trinity.yaw = -Math.PI / 2; g.sfx('whoosh_heavy');
      A.trinity.show(false);
      // Looking down from the plaster side, screen right is -Z.
      g.cam.drive(c => { c.pos = [0.55, neo.pos[1] + 4.2, neo.pos[2] * 0.5]; c.look = [-0.1, neo.pos[1] - 2, neo.pos[2] * 0.5]; c.fov = 60 + 12 * clamp(1 - neo.pos[1] / 14, 0, 1); c.aperture = 0; });
      const r = await slideDown(g, neo, { floor: 0.3, bars: BARS, flip: -1 });
      if (!r.hits) award(g, TUNE.scoreClean, 'Clean drop');
      g.fx('splash', { pos: [0, 0.1, neo.pos[2]], scale: 2 }); g.sfx('splash'); g.sfx('land_hard'); g.shake(0.6);
      await g.fadeOut(sec(g, 0.25));
    } },

    { id: 'basement', title: 'The drain', film: [5003, 5024], set: 'btr-walls', async run(g) {
      const neo = hero(g, SHED.neo, 'land', { kit: 'fighter', weapon: 'pistol', ammo: 200, hp: 150, cam: { dist: 2.8, shoulder: 0.5 } });
      neo.effect('wet', 0.8);
      const A = crew(g, SHED, { trinity: 'land1', apoc: 'land2', switch: 'land3', cypher: 'land4' }, { fx: { wet: 0.8 } });
      for (const id in A) A[id].hold('pistol');
      g.music('action', { level: 0.9 });
      await scene(g, async () => {
        neo.anim('land_hard'); g.fx('splash', { pos: neo.pos, scale: 1.5 }); g.sfx('splash');
        shot(g, [2.8, 0.5, -1.5], [0, 1, 0], { fov: 50 }); await pause(g, 1.2);
        const t = [trooper(g, 'p0', 'f1'), trooper(g, 'p1', 'f2')]; run(g, t[0], 'f3'); run(g, t[1], 'f4');
        shot(g, [5.5, 0.6, 1.5], [11, 1.3, -3], { fov: 50 }); await pause(g, 1.3);
        t.forEach(a => a.remove());
      });
      run(g, A.trinity, 'drain_at2').then(() => { A.trinity.hold(null); A.trinity.pose('kneel'); });
      run(g, A.cypher, 'lost');
      await lastStand(g, { sec: TUNE.basementSurviveSec, hp: 150, weapon: 'pistol', text: 'Cover Trinity while she finds a way out', meter: 'Trinity searching', spots: ['f1', 'f2', 'f3', 'f4'], max: 4, every: 2.5, prefix: 'b',
        allies: [{ type: 'ally_gunner', actor: 'apoc', weapon: 'pistol' }, { type: 'ally_gunner', actor: 'switch', weapon: 'pistol' }],
        foe: i => ({ type: i % 3 === 2 ? 'cop' : 'swat', cast: 'cop:tactical', hp: 55, dmgMul: 0.6 }) }).then(r => { if (r.down) return g.fail('The troopers overran the basement.'); });
      g.arm(neo, 'fists');
      const gas = trooper(g, 'gas0', 'f3');
      await scene(g, async () => {
        frame(g, gas, 'medium'); gas.anim('throw'); await say(g, 'base.1');
        g.sfx('impact_metal', { pos: [3, 0, 0] });
        g.emit('smoke', { pos: [3, 0.3, 0], scale: 3, color: '#bfe8e0' }); g.emit('fog', { pos: [3, 1, 0], size: [12, 3, 12], color: '#a8d8d0', intensity: 1.5 });
        g.fx('smoke_puff', { pos: [3, 0.5, 0], scale: 4, color: '#cfeee8' });
        shot(g, [-1, 1.2, 2.5], [4, 0.8, 0], { fov: 50 }); await pause(g, 1.3);
      });
      gas.remove();
      A.trinity.place('drain_at2'); A.trinity.pose('kneel');
      run(g, A.apoc, [-5.2, 0, 6.6]); run(g, A.switch, [-7.8, 0, 6.4]);
      g.say('base.2', { wait: false });
      const stopT = g.countdown(g.quick ? 10 : 25 * ease(g), () => g.fail('The gas overcame you.'), 'Gas');
      await g.interact('drain_at', 'Lift the grate', { text: 'Help Trinity with the drain', r: 2 });
      stopT(); g.control('none'); neo.place('drain_at'); neo.pose('kneel');
      const grate = g.prop('grate');
      shot(g, [-5.0, 2.2, 7.2], [-6.5, 0.3, 5.5], { fov: 50 });
      await haul(g, { text: 'Haul the grate open', sub: 'Lift together', sec: 1.6, col: '#8fd3ff', sfx: 'impact_metal', tick: s => { grate.state = s.v * 0.3; } });
      await scene(g, async () => {
        g.sfx('impact_metal'); await grate.to({ state: 1 }, sec(g, 0.5));
        neo.pose('idle'); A.trinity.pose('idle');
        drift(g, [-3.2, 2.4, 6.8], [-6.5, 0.4, 5.5], { fov: 50 });
        for (const a of [A.apoc, A.switch]) { a.hold(null); g.leap(a, [-6.5, -2, 5.5], 0.7, { arc: 0.5, stay: true }).then(() => a.show(false)); await pause(g, 0.5); }
        A.trinity.turn(A.cypher); frame(g, A.trinity, 'close', { from: A.cypher }); await say(g, 'base.4');
        g.leap(neo, [-6.5, -2, 5.5], 0.7, { arc: 0.5, stay: true }); await pause(g, 0.5);
        await g.fadeOut(sec(g, 0.3));
      }, { keepCamera: true });
    } },

    { id: 'meet', title: 'Introductions', film: [5024, 5040], set: 'btr-walls', async run(g) {
      breach(g);
      const M = hero(g, SHED.morpheus, [3.4, B, 0.6, -2.4], { control: 'none' }), S = npc(g, 'smith', 'smith', [3.8, B, 0, -Math.PI / 2], { team: 'foe' });
      seat(S, [3.8, B, 0, -Math.PI / 2], 'lie', 0); seat(M, [3.9, B, 0.6, Math.PI], 'kneel');
      M.ik = { handR: up(S.eye, -0.05), handL: [S.eye[0] + 0.15, S.eye[1] - 0.05, S.eye[2]] };
      g.music('duel', { level: 0.4 });
      await scene(g, async () => {
        g.flash(0.5); g.fx('debris', { pos: [3.5, B + 1.5, 3.1], surface: 'tile' });
        shot(g, [4.2, B + 2.6, -0.6], [4.2, B + 0.4, 0.2], { fov: 45, to: { pos: [4.3, B + 2.2, -0.5] }, dur: 8 });
        await say(g, 'meet.1', { to: M });
        drift(g, [4.6, B + 0.5, -0.7], up(M.eye, -0.05), { fov: 38 }); await say(g, 'meet.2', { to: S });
        drift(g, [S.eye[0] - 0.3, B + 1.1, -0.5], S.eye, { fov: 38 }); await say(g, 'meet.3', { to: M });
        drift(g, [4.6, B + 0.5, -0.7], up(M.eye, -0.05), { fov: 34 }); await say(g, 'meet.4', { to: S });
      }, { keepCamera: true });
      g.banner('Morpheus', 'Buy them time', 2);
      await g.qte({ kind: 'mash', action: 'attack', label: 'Hold him down', count: 10, window: 2.2, retry: false });
      await scene(g, async () => {
        M.ik = {}; impact(g, true); g.sfx('punch_heavy');
        for (const a of [M, S]) { a.stopAnim(); a.mode = 'ground'; a.solid = true; delete a.data.seat; a.pose('fight_idle'); a.look(null); }
        M.place('b_morph'); S.place('b_smith'); S.pose('fight_idle_agent'); M.anim('stagger'); S.anim('kip_up');
        shot(g, [4.4, B + 1.4, -3.0], [4.4, B + 1.2, 0], { fov: 55 }); await pause(g, 1);
      }, { keepCamera: true });
    } },

    { id: 'duel', title: 'Morpheus against Smith', film: [5040, 5082], set: 'btr-walls', async run(g) {
      breach(g); g.world.enable('plaster', true);
      const M = hero(g, SHED.morpheus, 'b_morph', { kit: ['melee', 'block', 'dodge', 'counter', 'focus'], hp: TUNE.duelHp, style: 'morpheus', cam: { dist: 3, shoulder: 0.4 } });
      const S = npc(g, 'smith', 'smith', 'b_smith', { team: 'foe', base: 'fight_idle_agent' });
      M.pose('fight_idle');
      await scene(g, async () => {
        await g.talk(['duel.1', 'duel.2'], { kinds: ['ots', 'close'] });
      });
      const phase = g.quick ? 1 : TUNE.duelSurviveSec / 3;
      const slams = [['tiles1', [3.5, B, 2.75, Math.PI], [3.5, B, 1.7, 0]], ['tiles2', [2.5, B, -2.75, 0], [2.5, B, -1.7, Math.PI]]];
      let landed = 0; g.on('hit', e => { if (e.src === M && e.target === S) { landed++; S.effect('blood', Math.min(0.6, landed * 0.03)); } if (e.target === M) M.effect('blood', clamp(1 - M.hp / M.maxHp, 0, 0.9)); });
      for (let i = 0; i < 3; i++) {
        let down = false; const offK = g.on('kill', e => { if (e.target === M) down = true; });
        const hp = M.hp;
        await g.fight({ text: i === 2 ? 'Hold on a little longer' : 'Keep Smith busy', music: 'duel', noFail: true, keep: true, duel: true, barks: false, drops: false,
          foes: [{ type: 'agent_boss', actor: 'smith', weapon: 'fists', style: 'melee', hp: TUNE.smithHp, floor: 0.5, boss: true, name: 'Agent Smith', phases: false, dmgMul: 0.8 + i * 0.25, heavies: ['charge_punch', 'kick_side', 'grab'], noFinish: true }],
          until: (g, enc) => down || !M.alive || enc.t >= phase,
          update: (g, enc) => { g.meter('Crew escaping', (i + Math.min(1, enc.t / phase)) / 3); if (i === 2 && enc.t > phase * 0.6) M.hp = Math.max(1, M.hp - M.maxHp * 0.12 * (g.dt || 0.016)); } });
        offK(); g.meter(null);
        const left = down ? 0 : M.hp; revive(g, M); M.hp = Math.max(M.maxHp * 0.45, Math.min(hp, left || hp));
        g.control('none'); S.ctrl = null; S.stop(); S.mode = 'ground';
        if (i < 2) {
          const [tile, at, from] = slams[i];
          await scene(g, async () => {
            M.stopAnim(); S.stopAnim(); M.place(from); S.place([from[0], B, from[2] - Math.sign(at[2]) * 1.0, from[3]]);
            shot(g, [at[0] + 2.6, B + 1.3, at[2] * 0.35], [at[0], B + 1.3, at[2] * 0.8], { fov: 50 });
            S.anim('charge_punch', { speed: 1.6 }); await pause(g, 0.3);
            g.sfx('punch_heavy'); slow(g, 1.3, 0.3);
            M.anim('wall_slam'); await g.leap(M, at, 0.25, { face: false });
            g.prop(tile).destroy({ dir: [0, 0.3, -Math.sign(at[2])], force: 6 });
            g.prop(i ? 'sink2' : 'sink1').destroy({ force: 5 }); if (!i) g.prop('mirror1').destroy({ force: 4 });
            g.fx('debris', { pos: up(at, 1.4), dir: [0, 0.2, -Math.sign(at[2])], surface: 'tile', scale: 2 });
            g.sfx('wall_break'); impact(g, true, M.chest); M.effect('blood', 0.3 + i * 0.3);
            await pause(g, 0.7);
            if (i === 0) { frame(g, S, 'close', { from: M }); await say(g, 'duel.3', { to: M }); }
          }, { keepCamera: true });
          await g.qte({ kind: 'press', action: 'dodge', label: 'Get off the wall', window: 1.6 });
          M.anim('roll'); g.sfx('roll');
        }
        g.control('walk'); g.cam.follow({ dist: 3, shoulder: 0.4, blend: 0.4 });
      }
      g.vars.landed = landed; if (landed >= 15) award(g, TUNE.scoreClean, 'Went down swinging');
      g.control('none');
      await scene(g, async () => {
        M.stopAnim(); S.stopAnim(); M.place([4.2, B, 0, Math.PI / 2]); S.place([5.1, B, 0, -Math.PI / 2]);
        shot(g, [4.6, B + 1.5, -2.2], [4.6, B + 1.4, 0], { fov: 45 }); g.cam.handheld = 1.2;
        for (const [c, h] of [['cross', 'hit_face'], ['hook', 'hit_head_l'], ['uppercut', 'hit_heavy']]) { S.anim(c); await g.wait(0.18); M.anim(h); sfx(g, 'punch_heavy'); g.fx('blood', { actor: M }); impact(g, false, M.eye); await g.wait(0.2); }
        slow(g, 1, 0.35); collapse(g, M, 'knockdown'); await pause(g, 1.2);
      }, { keepCamera: true });
    } },

    { id: 'taken', title: 'Taken', film: [5082, 5108], set: 'btr-walls', async run(g) {
      breach(g); for (const id of ['tiles1', 'tiles2', 'sink1', 'sink2', 'mirror1']) g.prop(id).show(false);
      const M = seat(hero(g, SHED.morpheus, [4.3, B, 0.2, 1.2], { control: 'none' }), [4.3, B, 0.2, 1.2], 'down'); M.effect('blood', 0.9); M.emote('pain');
      const S = npc(g, 'smith', 'smith', [5.6, B, -0.4, -1.3]); S.effect('blood', 0.3);
      const T = ['b_out', 'b_out2', 'b_out3', 'b_out4'].map((p, i) => trooper(g, 'k' + i, p, { held: { handR: 'baton' }, base: 'idle' }));
      g.music('sorrow', { level: 0.5 });
      await scene(g, async () => { drift(g, [M.eye[0] + 0.3, B + 0.25, M.eye[2] - 1.0], M.eye, { fov: 40 }); await pause(g, 1.8); }, { keepCamera: true });
      const r = await g.qte({ kind: 'mash', action: 'interact', label: 'Try to rise', count: 14, window: 1.6, retry: false });
      await scene(g, async () => {
        M.anim('get_up', { speed: 0.5 }); await pause(g, r === 'miss' ? 0.6 : 1); M.stopAnim(); g.sfx('body_fall', { vol: 0.6 });
        S.anim('wipe_blood'); S.turn('b_door');
        shot(g, [3.2, B + 0.9, 0.3], [8.4, B + 1.5, 0], { fov: 45 });
        await pause(g, 0.8); await say(g, 'take.1');
        walk(g, S, [7.2, B, 1.8]);
        g.world.enable('bathgate', false);
        shot(g, [4.4, B + 3.5, 0.25], [4.4, B, 0.2], { fov: 75, aperture: 0 });
        T.forEach((t, i) => { const a = i * 1.57 + 0.6; run(g, t, [[7.6, B, 0], [4.3 + Math.sin(a), B, 0.2 + Math.cos(a), a + Math.PI]]); });
        await pause(g, 1.6);
        for (let i = 0; i < 6; i++) { T[i % 4].anim(i % 2 ? 'hammer' : 'kick_low'); sfx(g, 'punch', { vol: 0.6 }); await pause(g, 0.25); }
        await cut(g, 'neb-core');
        const D = deck(g, { dead: ['mouse'] }); D.morpheus.anim('spasm');
        tankShot(g, D, { fov: 24 }); g.shake(0.4); await say(g, 'take.2');
        await cut(g, 'btr-streets');
        const C = npc(g, 'cypher', SHED.cypher, [2, -1.5, 1.5, -0.6], { mode: 'fixed' });
        const tr = g.prop('truck'); tr.set({ visible: true, pos: [-24, 0, -0.4] }); tr.to({ pos: [44, 0, -0.4] }, 4, t => t); g.sfx('car_pass');
        shot(g, [0.4, 0.3, 3.6], [2, 0.35, 1.5], { fov: 45 });
        g.prop('manhole').to({ state: 0.5 }, 1); g.leap(C, [2, -1.25, 1.5], 1, { face: false, stay: true });
        await pause(g, 2.2);
      }, { keepCamera: true });
    } },
  ],
});
