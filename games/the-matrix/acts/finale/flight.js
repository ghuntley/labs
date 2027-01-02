import lines from './lines/flight.js';
import * as S from './lib/stage.js';
import { holdOn, seek, survey, act, pressed } from './lib/play.js';
import { show, transmission, earpiece, title, relays, hud, keyName } from './lib/screens.js';
import { airborne, glide, fly } from './lib/fly.js';
const { begin, hold, q, hero, npc, go, shot, on, orbit, scene, talk, chatter, reply, qte, add, local, clamp, carry, evAt, easeOut } = S;

const PI = Math.PI, Y = 0.15, IN = PI / 4, OUT = -PI * 0.75;
const BOOTH = [17.5, Y, 17.5], SPOT = [14.2, Y, 14.2, OUT];
const at = (r, u, f) => local(BOOTH, IN, r, u, f);   // booth frame: f toward the phone
// The crowd walks around Neo, and `sight` keeps the view from a camera to him open.
const room = (F, r, snap) => { F.clear = [SPOT[0], SPOT[2], r]; if (snap) F.snapClear = (F.snapClear || 0) + 1; };
const sight = (F, cam, to, w, keep = false) => { F.wedge = [cam[0], cam[2], to[0], to[2], w, keep]; };
const neoAt = (g, where, o = {}) => hero(g, 'neo:coat', where, { kit: [], glasses: false, control: 'none', walkOnly: true, cam: { dist: 3 }, ...o });

// Pedestrians crossing the corner around Neo.
const KINDS = ['civilian:suit', 'civilianf:suit', 'civilian:casual', 'civilianf:casual', 'civilian:suit', 'civilianf:old', 'civilian:old', 'civilianf:suit'];
const LANES = [[[11, 34], [11, -8]], [[34, 11], [-8, 11]], [[12.6, 40], [12.6, 13], [40, 12.6]], [[16, 40], [16, 16], [40, 16]], [[-8, 12.5], [12.5, 12.5], [12.5, -8]], [[13.5, -8], [13.5, 30]]];
function passersby(g, n = 10) {
  const list = [];
  for (let i = 0; i < n; i++) {
    let L = LANES[i % LANES.length].map(([x, z]) => [x + (i % 3) * 0.4 - 0.4, Math.max(x, z) < 9 ? 0 : Y, z]);
    if (i % 2) L = L.reverse();
    const u = 0.15 + ((i * 0.37) % 0.6), a0 = L[0], a1 = L[1];
    const a = npc(g, `passer${i}`, KINDS[i % KINDS.length], [a0[0] + (a1[0] - a0[0]) * u, Y, a0[2] + (a1[2] - a0[2]) * u], { seed: 300 + i * 11, solid: false, data: { lod: i < 4 ? 1 : 2, extra: true } });
    a.turn(a1, true); list.push(a);
    if (i % 4 === 1) a.hold('briefcase', 'handL');
    g.bg(async () => {
      let path = L; const sp = 1.2 + (i % 4) * 0.12;
      while (!a.removed && !a.data.stopped) {
        await a.walk(path.slice(1), { speed: sp, direct: true, timeout: 60 });
        if (a.data.stopped || a.removed) break;
        if (a.data.lane) { path = a.data.lane; a.data.lane = null; await a.walk(path[0], { speed: sp, direct: true, timeout: 30 }); continue; }
        path = path.slice().reverse();
      }
    });
  }
  return list;
}
// Send the crowd along the kerbs and the shop fronts, wide of the spot where Neo stands.
const WIDE = [[[9.8, 34], [9.8, -8]], [[34, 9.8], [-8, 9.8]], [[20.5, 40], [20.5, 20.5], [40, 20.5]], [[21.8, 40], [21.8, 21.8], [40, 21.8]], [[-8, 10.2], [10.2, 10.2], [10.2, -8]], [[21, 11], [21, 20]]];
function makeRoom(list) {
  list.forEach((a, i) => {
    let L = WIDE[i % WIDE.length].map(([x, z]) => [x, Y, z]);
    if (S.dist2(a.pos, L[L.length - 1]) < S.dist2(a.pos, L[0])) L = L.reverse(); // join at the nearer end
    a.data.lane = a.data.wide = L; a.stop();
  });
}
function gawk(g, list, target) {
  list.forEach((a, i) => {
    a.data.stopped = true; a.stop(); a.turn(target); a.look(target);
    g.after(0.2 + (i % 5) * 0.15, () => { a.emote(i % 2 ? 'surprise' : 'awe'); a.anim(['gasp', 'point', 'startle', 'gasp', 'point'][i % 5]); });
  });
}
// Wait for any press, with a quiet prompt.
function prompt(g, text, o = {}) {
  return act(g, { kind: 'prompt', touch: ['interact'], name: 'Call', tap: true, state: {},
    update(s, dt, g, inp) { if ((s.t > 0.3 && pressed(inp)) || s.t > (o.max ?? 30)) { g.sfx(o.sfx || 'ui_ok'); return true; } },
    bot(s, inp) { if (s.t > 0.6) inp.tap('interact'); },
    draw(c, w, h, s, g) { const D = hud(c, w, h, g); c.globalAlpha = clamp(s.t - 0.3, 0, 1) * (0.75 + 0.25 * Math.sin(s.t * 3)); D.caption(text, D.touch ? 'Tap anywhere' : `Press ${keyName(g, 'interact')}`, { dock: 'bottom' }); } });
}
function glimpse(g, F, list) {
  const k = (F.glimpse = (F.glimpse || 0) + 1);
  const set = v => { if (F.glimpse !== k) return; F.code = v; g.grade({ code: v }); for (const a of list) a.effect('code', v); };
  set(0.85); g.sfx('glitch', { vol: 0.4 }); g.after(1.3, () => set(0));
}

export default S.chapter({
  id: 'flight', lines, sets: ['fin-city'], cast: ['neo:coat', ...new Set(KINDS)],
  clips: ['phone_talk', 'phone_hangup', 'glasses_on', 'look_around', 'takeoff', 'fly', 'fly_hover'], fx: ['sonic_boom', 'shockwave', 'code_burst', 'paper_burst'],
  beats: [
    { id: 'call', title: 'The last call', film: [7670, 7719], set: 'fin-city', stage: { ambience: 'code' }, async run(g) {
      const F = begin(g); g.ambience('code'); g.music('none');
      const scr = show(g, transmission, { phase: 'black' }), phase = (p, o) => Object.assign(scr, { phase: p, pt: g.realTime }, o);
      shot(g, [0, 300, 0], [0, 400, 10]);
      g.sfx('phone_ring', { vol: 0.7 }); const ringing = g.every(() => { if (g.beatT > (F.next || 2.6)) { F.next = g.beatT + 2.6; g.sfx('phone_ring', { vol: 0.6 }); } });
      await hold(g, 0.8);
      await prompt(g, 'Put the call through', { sfx: 'phone_pickup', max: 6 }); ringing();
      g.sfx('modem', { vol: 0.5 });
      await scene(g, async () => {
        phase('trace'); g.music('finale', { level: 0.3 }); g.sfx('typing', { vol: 0.5 }); await hold(g, 1.2);
        await talk(g, ['call.1', 0.5, 'call.2'], {}, { gap: 0.4 });
        phase('digits'); g.sfx('download'); g.intensity(0.5); await hold(g, 1.0);
        await talk(g, ['call.3'], {}, { gap: 0.3 });
      }, { keep: true });
      await seek(g, { text: 'Break through their trace', sub: 'Steer the signal into each relay', sfx: 'glitch', all: true, paint: relays, lock: 0.4,
        targets: [{ x: -0.6, y: 0.35, name: 'RELAY 0413' }, { x: 0.55, y: 0.5, name: 'SWITCH 2290' }, { x: 0.5, y: -0.45, name: 'TRUNK 7718' }, { x: -0.45, y: -0.4, name: 'CORE' }],
        found: i => { g.intensity(0.55 + i * 0.1); g.sfx('beep', { rate: 1 + i * 0.2 }); } });
      await scene(g, async () => {
        phase('fail'); g.sfx('boom_low'); g.sfx('alarm', { vol: 0.35 }); g.intensity(0.8);
        await talk(g, ['call.4', 0.6, 'call.5', 'call.6', 'call.7'], {}, { gap: 0.4 });
      }, { keep: true });
      carry(g).farewell = await reply(g, ['call.8', 'call.9', 'call.10'], { prompt: 'One last thing' });
      await scene(g, async () => {
        await hold(g, 0.6); const len = q(g, 3.6); phase('tunnel', { len }); g.sfx('riser'); g.sfx('jack_in'); g.intensity(1);
        await g.wait(len); S.black(g);
      }, { keep: true });
    } },

    { id: 'street', title: 'Into the crowd', film: [7719, 7759], set: 'fin-city', stage: { ambience: 'city_day' }, async run(g) {
      const F = begin(g); g.ambience('city_day'); g.music('finale', { level: 0.45 }); g.look('matrix-day');
      const neo = neoAt(g, [...at(0, 0, -0.05), IN]); neo.hold('handset'); neo.pose('phone_talk');
      const crowd = passersby(g, 8);
      await scene(g, async () => {
        // pull back out of the receiver
        const ear = neo.at(0.12, neo.height * 0.92, 0.02), E = show(g, earpiece, { k: 0 });
        shot(g, neo.at(0.42, neo.height * 0.92, 0.12), ear, { fov: 40, dur: 5, to: { pos: neo.at(1.25, 1.62, 0.75), look: neo.at(0, 1.55, 0.05) }, ease: easeOut, aperture: 0.6 });
        await g.tween(q(g, 2.2), u => { E.k = u; }, u => u); g.screen(null);
        await hold(g, 1.6);
        const done = neo.anim('phone_hangup'); neo.pose(null);
        await hold(g, evAt(g, 'phone_hangup', 'hangup', 0.55)); neo.hold(null); g.sfx('phone_hangup', { pos: neo.pos });
        await g.race(done, hold(g, 0.8));
        // out of the booth while the crowd streams past
        shot(g, at(2.2, 1.5, -7.5), at(0, 1.35, -1.5), { fov: 40, dur: 5, to: { pos: at(1.6, 1.55, -7.2), look: at(0, 1.45, -4) } });
        sight(F, at(2, 0, -7.4), BOOTH, 1.6);
        await go(g, neo, SPOT, { direct: true, speed: 1.3 }); neo.turn(OUT, true);
        neo.anim('look_around', { dur: 5 });
        F.wedge = null; room(F, S.T.crowdRoomM, true); g.after(q(g, 2.5), () => makeRoom(crowd));
        await orbit(g, neo, { from: -0.9, to: 1.2, radius: 1.9, radiusTo: 1.5, height: 1.6, up: 1.55, fov: 42, dur: 5.5 });
      }, { keep: true });
      neo.place(SPOT);
      const see = () => glimpse(g, F, crowd);
      F.wedge = null; if (!F.clear) makeRoom(crowd);
      room(F, S.T.crowdSurveyM);
      // anyone still close steps out of the way while the view changes
      for (const a of crowd) if (S.dist2(a.pos, SPOT) < 5 && a.data.wide) { const L = a.data.wide; a.place(S.mix3(L[0], L[1], 0.3)); }
      await survey(g, neo, { text: 'Take in the city', need: 3, dist: 3.2, marks: [
        { at: [-40, 30, 40], label: 'The towers', text: 'Every window, every floor: lines of falling green.', fn: see },
        { at: [40, 60, -40], label: 'The skyline', text: 'They built it tall so no one would look past it.', fn: see },
        { at: [0, 2, 40], label: 'The traffic', text: 'Thousands of lives, each one on its own loop.', fn: see },
        { at: [40, 2, 0], label: 'The crowd', text: 'None of them know. Not yet.', fn: see },
        { at: [45, 30, 45], label: 'Behind you', text: 'Somewhere in there, something is watching back.', fn: see },
      ] });
      F.glimpse++; F.code = 0; g.grade({ code: 0 }); for (const a of crowd) a.effect('code', 0);
      neo.turn(OUT);
      await hold(g, 0.5); neo.turn(OUT, true);
      room(F, S.T.crowdCloseM, true); F.throng = 'face'; sight(F, neo.at(0.4, 0, 1.6), neo.pos, 1.2, true);
      on(g, neo, [0.25, -0.02, 1.3], { fov: 34, look: [0, -0.2, 0] });
      await qte(g, { action: 'interact', label: 'Put on your glasses', window: 3, retry: false });
      await scene(g, async () => {
        on(g, neo, [0.2, -0.03, 0.95], { fov: 32, dur: 3, push: 0.12 });
        neo.hold('glasses'); const done = neo.anim('glasses_on');
        await hold(g, evAt(g, 'glasses_on', 'on', 0.6)); neo.hold(null); neo.glasses = true; g.sfx('cloth');
        await g.race(done, hold(g, 1.2));
        neo.emote('smirk', 0.5); neo.look(neo.at(0, 2.05, 5));
        shot(g, neo.at(0.1, 1.66, 1.25), neo.at(0, 1.66, 0), { fov: 36, dur: 2.5, to: { pos: neo.at(0.1, 1.62, 1.05), look: neo.at(0, 1.7, 0) } });
        g.intensity(0.8); await hold(g, 1.8);
      }, { keep: true });
      await holdOn(g, { text: 'Take to the sky', btn: 'Launch', action: 'jump', sec: 1.1, sfx: 'riser', step: v => { g.grade({ aberration: v * 0.5 }); g.cam.fov = 36 + v * 14; } });
      neo.look(null); g.grade({ aberration: 0 });
    } },

    { id: 'sky', title: 'Anything is possible', film: [7759, 7766], set: 'fin-city', stage: { ambience: 'city_day' }, async run(g) {
      const F = begin(g); g.ambience('city_day'); g.music('finale', { level: 1 }); g.look('matrix-day');
      const neo = neoAt(g, SPOT, { glasses: true }), course = g.setDef.course;
      const crowd = passersby(g, 8);
      room(F, S.T.crowdSurveyM, true); F.throng = 'rise'; sight(F, neo.at(0.8, 0, 4.2), neo.pos, 3.2, true);
      // a horseshoe of onlookers, open on the side the camera stands
      crowd.forEach((a, i) => { const an = OUT + 1.1 + (i / 7) * (PI * 2 - 2.2), r = 2.6 + (i % 3) * 0.8, p = [SPOT[0] + Math.sin(an) * r, Y, SPOT[2] + Math.cos(an) * r]; if (S.dist2(p, BOOTH) < 1.4) p[0] -= 1.6; a.data.stopped = true; a.stop(); a.place(p); a.turn(neo, true); });
      await scene(g, async () => {
        shot(g, neo.at(0.8, 0.9, 4.2), neo.at(0, 1.7, 0), { fov: 58, aperture: 0.2 });
        neo.anim('takeoff'); await hold(g, evAt(g, 'takeoff', 'launch', 0.4));
        shot(g, neo.at(0.8, 0.9, 4.2), neo.at(0, 1.7, 0), { fov: 58, aperture: 0.15, dur: 1.0, to: { look: neo.at(0, 14, 0), fov: 70 }, ease: t => t * t, keep: false });
        const base = [...neo.pos]; airborne(g, neo); F.gawk = base;
        g.sfx('takeoff'); g.sfx('boom_low'); g.shake(0.6);
        g.fx('shockwave', { pos: base, radius: 7, kind: 'ground', dust: false }); g.fx('land_dust', { pos: base, scale: 1.2 }); g.fx('paper_burst', { pos: add(base, [0, 0.5, 0]), count: 16, dir: [0, 1, 0] });
        gawk(g, crowd, neo);
        chatter(g, 0.6, 'street.1', 'street.2');
        await glide(g, neo, add(base, [0, 9, 0]), q(g, 0.7), { ease: t => t * t, speed: 30 });
        // break the sound barrier while the camera still holds him
        g.fx('sonic_boom', { pos: neo.chest, dir: [0, 1, 0], actor: neo, radius: 7 }); g.sfx('boom_low', { vol: 0.8 }); g.shake(0.4);
        glide(g, neo, add(base, [0, 60, 0]), q(g, 1.1), { ease: t => t * (0.6 + 0.4 * t), speed: 60 }); await hold(g, 0.8);
        // the crowd stares after him
        F.wedge = null; room(F, S.T.crowdCloseM, true);
        shot(g, add(base, [-0.4, 3.0, -0.4]), add(base, [2.0, 1.5, 2.0]), { fov: 62, dur: 2.4, to: { pos: add(base, [-1.0, 4.6, -1.0]) }, aperture: 0.2 });
        glide(g, neo, [8, 90, 12], q(g, 2.4)); await hold(g, 2.4);
        // straight down on the city as he climbs toward the lens
        g.ambience('wind_high'); g.look('matrix-day', g.setDef.aloft);
        neo.place([0, 30, 10], 0);
        shot(g, [0, 190, 9.5], [0, 0, 10], { fov: 50, aperture: 0, dur: 3.2, to: { pos: [0, 200, 9.5] }, linear: true });
        await glide(g, neo, [0, 194, 10], q(g, 3.2), { ease: t => t * t, speed: 60 });
        g.sfx('whoosh_cine'); g.shake(0.3);
        neo.place([0, 70, -10], 0); neo.vel = [0, 0, 40];
      }, { keep: true });
      g.ambience('wind_high'); g.look('matrix-day', g.setDef.aloft); for (const a of crowd) a.remove(); F.gawk = F.clear = F.throng = F.wedge = null;
      chatter(g, 0.8, 'sky.4');
      const say = { 2: 'sky.1', 6: 'sky.2', 10: 'sky.3' };
      const res = await fly(g, neo, { course, text: 'Show them what is possible', onRing: i => { if (say[i]) chatter(g, say[i]); }, linger: () => S.chatting(g) });
      carry(g).cleanRings = res.perfect;
      g.control('none'); await S.heard(g);
      const more = await g.choose([{ text: 'Climb out over the city', value: 0 }, { text: 'Keep flying', value: 1 }], { prompt: 'The sky is open', limit: 12, timeout: 0 });
      if (more) await fly(g, neo, { course: [] });
      await scene(g, async () => {
        S.quiet(g);
        const p = [neo.pos[0], Math.max(neo.pos[1], 240), neo.pos[2]]; neo.place(p, 0);
        shot(g, add(p, [0, 130, -0.5]), add(p, [0, -300, 0]), { fov: 55, aperture: 0 });
        g.sfx('takeoff'); g.sfx('riser');
        await glide(g, neo, add(p, [0, 122, 0]), q(g, 3.5), { ease: t => t * t, speed: 60 });
        S.black(g); g.sfx('boom_low'); await hold(g, 0.5);
        show(g, title, { text: 'THE MATRIX', sub: 'Anything is possible', bg: '#000' });
        await hold(g, 5);
      }, { keep: true });
    } },
  ],
});
