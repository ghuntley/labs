import lines from './lines/trace.js';
import { clipOr, begin, hold, q, hero, scene, seat, stand, npc, shot, shotOn, cover, reply, explore, qte, cut, reveal, impact, chatter, fire, drive, follow, local, dist2, yawTo, clamp } from './lib.js';
import { overlay, trace, holdFill } from './play.js';

const NIGHT = { variant: 'night' };
// Dress the shared hotel set for the opening: torch beams, debris, the stencilled wall.
function dress(g, o = {}) {
  const st = begin(g, { torches: [], dropped: [], bulb: 1, room: roomBox(g), ...o });
  g.addProp('awk303', { model: 'awk303', pos: [0, 0, 0], size: [0.1, 0.1, 0.1] });
  return st;
}
// Probe the hotel room so staging fits whatever layout finale ships.
function roomBox(g) {
  const c = g.anchor('room_mid'), o = [c[0], 1.2, c[2]];
  const hit = (d, f) => g.world.raycast(o, d, 12, 'walk')?.t ?? f;
  return { c, e: c[0] + hit([1, 0, 0], 3), n: c[2] - hit([0, 0, -1], 3), s: c[2] + hit([0, 0, 1], 3), w: c[0] - hit([-1, 0, 0], 3) };
}
function openDoor(g, now) { const d = g.prop('door303'); if (g.setDef.anchors.room_back || g.setDef.anchors.escape) return now ? d.set({ state: 1 }) : d.to({ state: 1 }, 0.25); const y = d.home.rot[1] - 1.7; return now ? d.set({ yaw: y }) : d.to({ yaw: y }, 0.25); }
function cops(g, spots) {
  return spots.map((s, i) => npc(g, i ? 'cop' + (i + 1) : 'bigcop', i ? 'cop' : 'bigcop', s, { base: 'pistol_aim', held: { handR: 'pistol', handL: 'flashlight' }, seed: 30 + i }));
}
function bodies(g) {
  const R = roomBox(g), c = R.c;
  return [[c[0] + 1.2, 0, R.n + 0.8, 0.4], [c[0] - 1.3, 0, c[2] + 1.2, 2], [c[0] + 0.5, 0, c[2] - 1.4, 4], [R.w + 1, 0, R.n + 1.2, 1]].map((p, i) => npc(g, 'body' + i, i ? 'cop' : 'bigcop', p, { base: clipOr(g, i % 2 ? 'dead_front' : 'dead_back', 'down'), solid: false, seed: 30 + i }));
}

export default {
  id: 'trace', lines, sets: ['awk-code', 'hotel', 'awk-street'], cast: ['trinity', 'cop', 'bigcop', 'smith', 'brown', 'jones', 'lieutenant'],
  clips: ['crane_kick', 'wall_run_r', 'kick_door', 'hands_head'], fx: ['muzzle', 'debris', 'police_lights'],
  beats: [
    { id: 'signal', title: 'Trace program', film: [0, 86], set: 'awk-code', async run(g) {
      const st = begin(g, { mode: 'screen', lock: 0 });
      g.music('title', { level: 0.5 }); shot(g, [0, 4.5, -12], [0, 4.5, 0]);
      await scene(g, async () => {
        overlay(g, 'rain'); g.sfx('code'); await hold(g, 3);
        overlay(g, 'title', { text: 'THE MATRIX' }); g.sfx('boom_low'); await hold(g, 3.6);
        overlay(g, 'term', { lines: [] }); g.music('mystery', { level: 0.3 });
        g.sfx('phone_ring'); await hold(g, 1.6); g.sfx('phone_ring'); await hold(g, 1.4); g.sfx('phone_pickup');
        overlay(g, 'term', { lines: ['> inbound call logged  02:13:19', '> trace daemon: active'], cps: 30 }); g.sfx('typing');
        await g.talk(['call.1', 'call.2'], { cam: false });
      });
      g.screen(null);
      let done = false;
      g.bg(async () => { for (const id of ['call.3', 'call.4', 'call.5', 'call.6', 'call.7', 'call.8', 'call.9', 'call.10']) { if (done) break; await g.say(id, { gap: 0.25 }); } });
      await trace(g, { onLock: v => { st.lock = v; } });
      done = true; g.endLine();
      await scene(g, async () => {
        overlay(g, 'term', { lines: ['> 312-555-0690', '> TRACE COMPLETE', '> origin: room 303'], cps: 40, big: true, zoom: 0.05 });
        g.sfx('click'); await g.talk('heard', { cam: false, gap: 0.1 }); g.sfx('phone_hangup');
        g.screen(null); st.mode = 'tunnel'; g.sfx('riser'); g.sfx('whoosh_cine'); g.music('tension', { level: 0.6 });
        await shot(g, [0, 4.5, -14], [0, 4.5, 100], { fov: 50, dur: q(g, 3.4), to: { pos: [0, 4.5, 175], look: [0, 4.5, 300], fov: 95, roll: 0.6 }, ease: t => t * t, aperture: 0 });
        g.flash(0.8); await g.fadeOut(q(g, 0.25), [0.8, 1, 0.95]);
      });
    } },

    { id: 'breach', title: 'Room 303', film: [86, 125], set: 'hotel', stage: NIGHT, async run(g) {
      const st = dress(g, { bulb: 0.15 });
      const tr = seat(hero(g, 'trinity', 'desk', { kit: 'awakened', control: 'none' }), 'desk', 'sit_type');
      const out = g.anchor('door_out'), R = roomBox(g);
      const C = cops(g, [0, 1, 2, 3].map(i => [i % 2 ? 0.5 : -0.5, 0, out[2] + 7 + i * 1.3, Math.PI]));
      st.torches = C.map(c => c.id); g.music('tension', { level: 0.5 });
      g.post.fade = 1; g.post.fadeColor = [0, 0, 0];
      await scene(g, async () => {
        shot(g, [0, 1.5, out[2] + 1], [0, 1.5, out[2] + 8], { fov: 30 });
        reveal(g, 1.2); g.emit('fog', { pos: [0, 1.2, out[2] + 4], size: [2.4, 2.4, 14] });
        C.forEach((c, i) => c.walk([i % 2 ? 0.4 : -0.4, 0, out[2] + (i < 2 ? i * 1.1 - 0.5 : 1.6 + i * 0.5)], { speed: 1.5, direct: true }));
        await shot(g, [0, 1.5, out[2] + 1], [0, 1.5, out[2] + 8], { fov: 30, dur: q(g, 2.6), to: { pos: [0.3, 1.3, out[2] - 1.5], fov: 38 } });
        shotOn(g, C[1], [0.25, -0.05, 0.8], { fov: 30 }); await hold(g, 0.9);
        C[0].place([out[0] + 0.1, 0, out[2], Math.PI / 2]); C[0].pose('idle');
        shot(g, [-1, 1.7, out[2] - 1.6], [1.4, 1.3, out[2]], { fov: 45 });
        await hold(g, 0.5); C[0].anim('kick_door'); await g.wait(0.35);
        g.sfx('door_kick'); g.fx('splinters', { pos: [1.4, 1.2, out[2]], dir: [1, 0, 0] }); g.fx('dust', { pos: [1.6, 1.2, out[2]] }); g.shake(0.5); openDoor(g);
        g.say('breach.1', { wait: false });
        const spots = ['cop1', 'cop2', 'cop3', 'cop4'];
        C.forEach((c, i) => { c.pose('pistol_aim'); g.after(i * 0.3, () => c.run(['door_in', spots[i]], { speed: 4.5, timeout: 4 }).then(() => c.turn(tr))); });
        shot(g, [R.e - 0.4, 2.3, R.n + 0.4], [R.c[0] - 1, 1, R.c[2]], { fov: 55 });
        await hold(g, 2.2);
        C.forEach((c, i) => { c.place(spots[i]); c.turn(tr, true); });
        g.cam.frame(C[1], 'close', { from: tr }); await g.say('breach.2');
      }, { keep: true });
      C[0].place(local(tr.pos, tr.yaw, 1.3, 0, -1.6)); C[0].turn(tr, true);
      shotOn(g, tr, [0.5, 0.05, 0.95], { fov: 36, look: [0, -0.05, 0] });
      await holdFill(g, { label: 'Hold {interact} to raise your hands', sec: 1.1, sfx: 'cloth', onStep: v => { if (v > 0.4 && tr.base !== 'hands_up') { stand(tr); tr.turn(C[0], true); tr.pose('hands_up'); shotOn(g, tr, [0.5, 0, 1.4], { fov: 36 }); } } });
      tr.pose('hands_head'); await hold(g, 0.8); await g.fadeOut(q(g, 0.3));
    } },

    { id: 'agents', title: 'The Agents arrive', film: [125, 173], set: 'awk-street', async run(g) {
      begin(g); g.music('noir', { level: 0.5 });
      const L = g.setDef.layout, s1 = g.prop('sedan1'), s2 = g.prop('sedan2');
      const lt = npc(g, 'lieutenant', 'lieutenant', 'lt', { base: 'hands_hips' });
      for (let i = 1; i <= 4; i++) npc(g, 'c' + i, 'cop', 'cop' + i, { seed: 50 + i, base: i % 2 ? 'arms_crossed' : 'idle', data: { lod: i > 1 && i < 4 ? 2 : 1 } });
      const h1 = [...s1.pos], h2 = [...s2.pos]; s1.set({ pos: [h1[0] - 40, 0, h1[2]] }); s2.set({ pos: [h2[0] - 40, 0, h2[2]] });
      let sm, br, jo;
      await scene(g, async () => {
        reveal(g, 0.6);
        await shot(g, [L.sign[0] - 6, 10, 4], [L.sign[0], 12, L.sign[2]], { fov: 45, dur: q(g, 3), to: { pos: [0.5, 3.0, 4.5], look: [L.neon[0], L.neon[1], L.neon[2]] } });
        g.sfx('engine'); shot(g, [8, 5, -5], [-8, 0.5, 1], { fov: 45, to: { look: [-2, 0.8, 1] }, dur: 3.5 });
        await g.all(drive(g, s1, [h1], 14, { stop: true, brake: 16 }), drive(g, s2, [h2], 14, { stop: true, brake: 16 }));
        g.sfx('car_door');
        sm = hero(g, 'smith', 'exit1', { walkOnly: true, outdoor: true }); br = npc(g, 'brown', 'brown', 'exit2'); jo = npc(g, 'jones', 'jones', 'exit3');
        br.walk('brown'); jo.walk('jones');
        shot(g, [3.5, 0.6, 5], [-1.5, 1.3, 1.5], { fov: 40, track: sm, trackUp: 1.3 }); await hold(g, 1.6);
      });
      g.banner('Agent Smith', 'The police moved too early');
      await g.reach(g.anchor('smith'), { text: 'Confront the lieutenant', r: 1.2 });
      await scene(g, async () => {
        sm.place('smith'); br.place('brown'); jo.place('jones'); lt.turn(sm, true);
        const low = (a, o, i, d) => shot(g, [-1.7, 1.05, 6.3], [0.5, 1.6, 6.6], { fov: 40, dur: d, to: { pos: [-1.55, 1.08, 6.35] } });
        const map = { smith: [low, 'close'], lieutenant: (a, o, i, d) => shot(g, [-0.3, 1.6, 7.6], [-1.9, 1.6, 7.25], { fov: 36, dur: d, to: { fov: 33 } }) };
        await cover(g, 'street', map, { pair: [sm, lt] });
      }, { keep: true });
      await reply(g, [['streetask.1', 0], ['streetask2.1', 1]], { prompt: 'Agent Smith' });
      await scene(g, async () => {
        g.cam.frame(lt, 'close', { from: sm }); await g.say('street2.1');
        sm.anim('nod'); await hold(g, 0.5);
        sm.walk([-0.8, 0, 8.8]); br.walk('lobby'); jo.walk([1.5, 0, 8.8]); lt.walk([-1.8, 0, 8.2]);
        shot(g, [2.5, 1.6, 4.5], [-0.5, 1.5, 8], { fov: 42 }); await g.say('street2.2');
        sm.stop(); sm.turn(lt); await hold(g, 0.4);
        shotOn(g, sm, [1.0, 0, 0.25], { fov: 30, dur: 4, push: 0.15 }); g.sfx('sting'); await g.say('street2.3'); await hold(g, 0.5);
        await g.fadeOut(q(g, 0.3));
      }, { keep: true });
    } },

    { id: 'fight', title: 'The crane kick', film: [173, 201], set: 'hotel', stage: NIGHT, async run(g) {
      const st = dress(g); openDoor(g, true); g.music('none');
      const R = roomBox(g), c = [clamp((R.w + R.e) / 2, R.w + 2, R.e - 2), 0, clamp((R.n + R.s) / 2 - 0.4, R.n + 1.8, R.s - 1.8)];
      const tr = hero(g, 'trinity', [...c, -Math.PI / 2], { kit: 'awakened', control: 'none', cam: { dist: 2.8 } }); tr.pose('hands_head');
      const C = cops(g, [local(c, -Math.PI / 2, 0, 0, 0.9), 'cop2', 'cop3', 'cop4']); C.forEach(k => k.turn(tr, true)); st.torches = C.map(k => k.id);
      const big = C[0]; big.pose('idle'); big.hold('cuffs'); big.hold(null, 'handL');
      await scene(g, async () => { reveal(g, 0.3); g.cam.frame(tr, 'high', { from: big, dur: 2 }); big.anim('reach'); await hold(g, 1.6); shotOn(g, tr, [0.05, 0, 0.4], { fov: 28 }); g.sfx('heartbeat'); await hold(g, 0.8); }, { keep: true });
      await qte(g, { action: 'attack', label: 'Strike', slow: 0.3 });
      tr.pose('fight_idle'); tr.anim('palm'); await g.wait(0.15); g.sfx('punch_heavy'); g.fx('blood', { pos: big.eye, dir: [-1, 0, 0] }); impact(g, big.eye, 0.4); big.anim('hit_face');
      await g.wait(0.35); tr.anim('disarm'); const half = clipOr(g, 'disarm_v', null); if (half) big.anim(half, { hold: false }); await g.wait(0.4); g.sfx('bone'); g.sfx('hurt'); big.hold(null); if (!half) big.anim('stagger'); impact(g, big.chest, 0.3, 'hit');
      await g.wait(0.5);
      await qte(g, { action: 'heavy', label: 'Crane kick', slow: 0.3 });
      // The first bullet-time shot: freeze at the apex and orbit.
      const meta = g.clip('crane_kick'), hit = meta.hits?.[0] || 1.1, apex = meta.pose !== undefined ? meta.pose * meta.dur : Math.max(0.3, hit - 0.35), lift = meta.pose !== undefined ? 0 : 0.45;
      big.place(local(c, tr.yaw, 0, 0, (meta.reach || 1.1) + 0.1)); big.turn(tr, true);
      tr.anim('crane_kick'); g.leap(tr, [c[0], lift, c[2]], apex, { face: false, stay: true });
      await g.wait(apex);
      g.slowmo(0.02, 0, { now: true }); g.sfx('slow_in'); g.music('bullet_time', { level: 0.8 });
      const rad = clamp(Math.min(c[0] - R.w, R.e - c[0], c[2] - R.n, R.s - 1.3 - c[2]) - 0.2, 1.8, 3.0);
      C.slice(1).forEach((k, i) => { k.place([R.w + 0.6 + i * 0.7, 0, R.n + 0.6 + (i === 0 ? 0.5 : 0)]); k.turn(tr, true); });
      // Swing round her back so the camera never passes through the officer.
      await g.cam.orbit(tr, { from: 0.9, to: Math.PI * 2 - 0.9, radius: rad, height: 1.1, heightTo: 1.5, up: 1.3, dur: q(g, 3.6), fov: 55 });
      g.slowmo(1); g.sfx('slow_out'); g.music('action', { level: 1 });
      await g.wait(Math.max(0.1, hit - apex)); g.leap(tr, c, 0.3, { face: false });
      g.sfx('kick_heavy'); impact(g, big.chest, 0.8); big.anim('launched', { hold: true });
      const wall = [R.w + 0.5, 0, clamp(c[2] + 1.6, R.n + 0.6, R.s - 0.6)];
      await g.leap(big, wall, 0.45, { arc: 0.5, face: false });
      g.sfx('wall_break'); g.fx('debris', { pos: [R.w, 1.2, wall[2]], normal: [1, 0, 0], surface: 'plaster' }); g.fx('dust', { pos: [R.w + 0.3, 1, wall[2]], scale: 2 }); g.shake(0.6);
      big.alive = false; big.solid = false; big.mode = 'fixed';
      st.dropped.push([wall[0] + 0.6, 0.05, wall[2]]);
      // Wall run.
      await qte(g, { action: 'jump', label: 'Run the wall', slow: 0.35 });
      g.say('fight.1', { wait: false });
      const w0 = [c[0] - 1, 0, R.n + 0.5], w1 = [Math.min(R.e - 1, c[0] + 1.8), 0.9, R.n + 0.5];
      shot(g, [c[0], 1.2, Math.min(R.s - 0.5, c[2] + 2)], [c[0], 1.6, R.n], { fov: 55, track: tr, trackUp: 1 });
      await g.leap(tr, w0, 0.3, { stay: true }); tr.anim('wall_run_l', { dur: 0.8 }); g.sfx('whoosh');
      fire(g, C[1], [w0[0], 1.5, R.n]); g.fx('impact', { pos: [w0[0], 1.5, R.n], normal: [0, 0, 1], surface: 'plaster' });
      await g.leap(tr, w1, 0.7, { arc: 0.4, stay: true }); tr.anim('backflip', { dur: 0.7 });
      await g.leap(tr, [c[0] + 0.6, 0, c[2]], 0.6, { arc: 0.5 }); tr.mode = 'ground'; g.sfx('land');
      C.slice(1).forEach(k => { k.hold(null, 'handL'); st.dropped.push(k.at(0.3, 0.05, 0.3)); }); st.torches = [];
      follow(g, { blend: 0.4 });
      g.on('kill', e => { if (e.target !== tr) st.dropped.push([...e.target.pos]); });
      await g.fight({ kit: 'awakened', style: 'trinity', damageTaken: 0.6, text: 'Take down the officers', failText: 'The officers overwhelmed Trinity.', waves: [
        { foes: [{ type: 'cop_melee', actor: C[1], hp: 60 }, { type: 'cop_melee', actor: C[2], hp: 60 }] },
        { text: 'Take his gun and finish it', foes: [{ type: 'cop', actor: C[3], hp: 70 }], start: () => { g.arm(tr, 'pistol'); g.sfx('cock'); g.say('fight.2', { wait: false }); } },
      ] });
      g.slowmo(0.3, 0.8); await hold(g, 1.2);
    } },

    { id: 'exit', title: 'Another way out', film: [201, 226], set: 'hotel', stage: NIGHT, async run(g) {
      const R = roomBox(g), B = bodies(g); openDoor(g, true);
      dress(g, { dropped: B.map(b => b.at(0.5, 0.05, 0.4)), bulb: 1 });
      g.music('tension', { level: 0.3 });
      const tr = hero(g, 'trinity', 'room_mid', { kit: 'awakened' });
      await scene(g, async () => { shot(g, [R.e - 0.3, 2.9, R.n + 0.3], [R.c[0], 0.3, R.c[2]], { fov: 60, dur: 3, to: { pos: [R.e - 0.6, 2.8, R.n + 0.6] } }); await hold(g, 0.8); await g.say('after.1'); });
      await explore(g, { at: 'desk', label: 'Check the hardline', text: 'Get back to the hardline' }, {
        badge: { at: B[0].pos, label: 'Search the officer', text: 'Orders countersigned an hour ago. Someone knew you would be here.' },
        window: { at: [R.e - 0.8, 0, R.c[2]], label: 'Listen at the boards', text: 'Sirens below. More cars than one squad needs.' },
      });
      g.sfx('phone_pickup'); g.toast('The line is dead.'); await hold(g, 1);
      tr.hold('cellphone'); tr.pose('phone_talk'); g.control('none');
      await scene(g, async () => {
        tr.place([R.c[0], 0, R.c[2], -Math.PI / 2 + 0.5]);
        g.cam.orbit(tr, { from: 1.5, to: 0.7, radius: 1.7, radiusTo: 1.1, height: 1.55, up: 1.55, dur: 22, fov: 35, aperture: 0.6 });
        await g.talk('exit', { cam: false });
      }, { keep: true });
      await reply(g, [['exitask.1', 0], ['exitask2.1', 1]]);
      await scene(g, async () => {
        await g.talk(['exit2.1', 'exit2.2'], { cam: false });
        g.cam.frame(tr, 'close', { angle: 0.5, dur: 10, push: 0.15 });
        await g.talk(['exit2.3', 'exit2.4', 'exit2.5'], { cam: false });
      }, { keep: true });
      await holdFill(g, { label: 'Hold {interact} to steady your breathing', sec: 1.4, sfx: 'breath', onStep: v => g.grade({ desat: 0.4 * (1 - v) }) });
      g.grade({ desat: 0 }); g.music('chase', { level: 0.8 });
      await g.say('exit2.6'); tr.hold(null); tr.pose(null); g.control('walk'); follow(g);
      await g.reach('door_out', { text: 'Get out. Head for Wells and Lake.', r: 1.3 });
    } },
  ],
};
