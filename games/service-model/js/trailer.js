// Deterministic capture hook, loaded only with ?trailer=1.
// No wall clock, audio or network: the caller loads a shot and steps frames by hand.
import { Game, noInput, makeActor } from './sim.js';
import { Pilot } from './pilot.js';
import { cues } from './cues.js';
import { CHAPTERS } from './story/index.js';
import { script as linesOf, lineKey } from './story/script.js';
import { VOICE } from './voices.js';
import { T, F } from './tuning.js';
import { LIVERY } from './live.js';
import { actOf, perform } from './act.js';
import * as util from './util.js';

const { lerp, smooth, rng } = util;
const dur = (ch, key) => (VOICE[ch]?.l[key]?.[2] || 0) / 1000;
const act = (ch, key) => VOICE[ch]?.l[key]?.[3];

// cam: { on: actor id or spot, from: [angle, dist, height, aim], to: [...], fov, follow, world }
// Angles are in radians from the subject's facing (0 looks at its face).
export const SHOTS = {
  morning: { ch: 'c1', from: 9, line: 'ph75rt', len: 2.5, cam: { on: 'me', from: [0.7, 3.2, 1.5, 1.45], to: [0.45, 2.5, 1.55, 1.5], fov: 0.6 } },
  confession: { ch: 'c3', from: 3, line: 'l4njr0', len: 4, cam: { on: 'me', from: [-0.6, 2.6, 1.6, 1.55], to: [-0.4, 2.1, 1.6, 1.58], fov: 0.55 } },
  inspector: { ch: 'c3', from: 16, line: 'k8alt4', len: 3.5, cam: { on: 'B', from: [0.5, 3, 1.3, 1.5], to: [0.3, 2.4, 1.3, 1.55], fov: 0.6 } },
  road: { ch: 'i1', from: 3, skip: 3, len: 3, cam: { on: 'me', follow: true, from: [2.6, 7, 2.5, 1.4], to: [2.2, 5.5, 1.6, 1.5], fov: 0.8 } },
  queue: { ch: 'c5', from: 2, skip: 1, len: 3, cam: { on: 'me', from: [2.8, 9, 5, 1.5], to: [2.5, 7, 3, 1.5], fov: 0.85 } },
  wonk: { ch: 'c6', from: 10, line: 'bjpfqv', len: 3.5, cam: { on: 'W', from: [0.5, 2.6, 1.5, 1.5], to: [0.3, 2.1, 1.55, 1.52], fov: 0.58 } },
  escape: { ch: 'c8', from: 3, skip: 3, len: 3, hud: true, cam: { on: 'me', follow: true, from: [0.8, 6, 2, 1.2], to: [1.4, 5.5, 1.6, 1.2], fov: 0.85 } },
  haul: { ch: 'i3', from: 11, skip: 8, len: 3, cam: { on: 'ride', follow: true, from: [0.9, 16, 3, 2.5], to: [1.5, 14, 4, 2.5], fov: 0.8 } },
  archive: { ch: 'c18', from: 1, skip: 4, len: 3, cam: { on: 'me', follow: true, from: [2.7, 6, 1.2, 2.5], to: [3.0, 8, 3, 3], fov: 0.95 } },
  king: { ch: 'c25', from: 11, line: 'l78oxg', len: 3.5, cam: { on: 'K', from: [0.5, 22, 2, 6], to: [0.25, 18, 3, 6.5], fov: 0.8 } },
  war: { ch: 'c26', from: 8, skip: 4, len: 3, cam: { on: 'me', follow: true, from: [0.6, 6, 1.4, 1.3], to: [1.1, 5, 1.2, 1.3], fov: 0.85 } },
  god: { ch: 'c29', from: 8, line: '49xbve', len: 3, cam: { on: 'Gd', from: [0.3, 7, 0.2, 1.6], to: [0.1, 5.5, 0.6, 1.7], fov: 0.7 } },
  dawn: { ch: 'e', from: 8, line: 'v2p0ug', len: 4, cam: { on: 'me', from: [0.6, 3, 1.4, 1.4], to: [0.9, 4.5, 1.8, 1.4], fov: 0.7 } },
};

export async function install({ view, hud }) {
  const $ = id => document.getElementById(id);
  let g = null, pilot = null, S = null, clock = 0, log = [], said = [], queue = [], base = 0, focus = null;
  hud.prefs.hints = false; hud.prefs.subs = true;
  document.body.classList.remove('touch');
  await Promise.all(['500 40px Josefin', '400 30px Literata', 'italic 400 30px Literata'].map(f => document.fonts?.load(f).catch(() => {})));
  view.onStep = a => { if (clock >= 0) log.push({ t: clock, name: (g.roomAt(a.x, a.z) ? 'hard' : 'step') + (log.length % 4), vol: 0.25 }); };

  const subject = on => (on === undefined || on === 'me' ? g.p : on === 'ride' ? g.p.ride || g.p : g.who(on) || g.at(on));
  function camera() {
    const c = S.cam; if (!c) return null;
    if (typeof c === 'function') return c(clock, g, api);
    const a = subject(c.on), u = (c.ease === false ? x => x : smooth)(util.clamp(clock / S.len, 0, 1));
    const A = c.from, B = c.to || c.from, [ang, d, h, aim] = A.map((v, i) => lerp(v, B[i], u));
    const o = c.follow || !focus ? a : focus, y = o.y + (o.lift || 0), w = (c.world ? 0 : base) + ang;
    const eye = [o.x + Math.sin(w) * d, y + h, o.z + Math.cos(w) * d];
    eye[1] = Math.max(eye[1], g.G.height(eye[0], eye[2]) + 0.3);
    const t = c.aim ? subject(c.aim) : o;
    return { eye, at: [t.x + (c.dx || 0), t.y + (t.lift || 0) + aim, t.z + (c.dz || 0)], fov: c.fov || 0.8, focus: [t.x, t.y, t.z], dof: c.dof === false ? undefined : [d, c.near || 3, 6, c.blur ?? 0.6] };
  }
  const input = dt => {
    let I = S.still || (g.dlg && S.hold) ? noInput() : pilot.input(g, dt);
    if (S.script) I = S.script(g, I, clock, dt) || I;
    return I;
  };
  const speak = l => {
    const v = l.dur || dur(S.ch, l.key) || Math.max(1.5, l.text.length / 14), sp = g.speaker(l.who);
    g.barks = [{ who: l.who, text: l.text, sp, t: v + 0.3, dur: v + 0.3, v }];
    if (sp.actor) { sp.actor.talkT = v; if (l.pose) { sp.actor.gesture = l.pose; sp.actor.gT = Math.min(v, 2.5); } perform(sp.actor, actOf(act(l.ch, l.key), l.em), v, said.length + S.seed, sp.actor === g.p); }
    said.push({ t: clock, ch: l.ch, key: l.key, who: l.who, text: l.text, dur: v });
  };
  const tick = dt => {
    while (queue.length && queue[0].at <= clock + 1e-6) speak(queue.shift());
    for (const c of S.cues || []) if (!c.done && c[0] <= clock + 1e-6) { c.done = true; g.run(c[1].split(';')); }
    g.update(dt, input(dt));
    for (const q of g.peers.values()) { // colleagues walk alongside
      q.clipT += dt; if (q.gT > 0 && (q.gT -= dt) <= 0) q.gesture = null;
      if (q.speed) { q.x += Math.sin(q.yaw) * q.speed * dt; q.z += Math.cos(q.yaw) * q.speed * dt; q.y = g.G.height(q.x, q.z); }
    }
  };

  const api = {
    view, hud, T, F, util, noInput, CHAPTERS, shots: Object.keys(SHOTS), defs: SHOTS,
    get game() { return g; }, get clock() { return clock; },
    lines: id => linesOf(CHAPTERS.find(c => c.id === id)).map(l => ({ ...l, dur: dur(id, l.key) })),
    async load(shot = 'morning', extra = {}) {
      S = { len: 3, skip: 0, seed: 7, ...(typeof shot === 'string' ? SHOTS[shot] : shot), ...extra };
      S.cues = (S.cues || []).map(c => [...c]);
      const ch = CHAPTERS.find(c => c.id === S.ch); if (!ch) throw new Error('no chapter ' + S.ch);
      Math.random = rng(S.seed * 31 + 5);
      const scene = await view.prepare(ch);
      const all = linesOf(ch), find = (k, L = all) => L.find(l => l.key === k || l.text.startsWith(k));
      const first = S.line ? find(S.line) : null;
      if (S.line && !first) throw new Error('no line ' + S.line);
      g = new Game(ch, scene.W, { idx: ch.idx, from: S.from ?? first?.i ?? 0, seed: S.seed, god: true, voice: k => dur(ch.id, k) || 2.5, act: k => act(ch.id, k) });
      pilot = new Pilot({ read: 0.13, watch: false, walk: !!S.walk, think: 0.3 });
      const quiet = () => { g.update(1 / 60, pilot.input(g, 1 / 60)); g.events.length = 0; };
      if (first) { // play on until that line is spoken
        for (let i = 0; i < 60 * 120 && !(g.dlg && lineKey(g.dlg.line.who, g.dlg.line.text) === first.key); i++) quiet();
        S.hold = true; g.o.follow = false;
        for (let i = 0; i < 60; i++) { g.update(1 / 60, noInput()); g.events.length = 0; }
      } else {
        for (let i = 0; i < 600 && (g.locked || g.S?.phase !== 'main'); i++) quiet();
        for (let i = 0; i < Math.round(S.skip * 60); i++) quiet();
        pilot = new Pilot({ read: 99, watch: true, walk: !!S.walk, think: 99, pace: 0.4 });
      }
      g.barks.length = 0; g.barkQ.length = 0; g.holdBarks = true;
      if (g.dlg) { g.held = g.dlg; g.dlg = null; S.still = true; }
      for (const a of [g.p, ...g.actors.values()]) { a.talkT = 0; a.gesture = null; }
      if (S.cmds) g.run(S.cmds.split(';'), true);
      if (S.look) g.look = S.look;
      (S.peers || []).forEach(([dx, dz, speed = 0, gesture], i) => {
        const col = LIVERY[(i * 2 + 1) % 8][1], p = g.p, c = Math.cos(p.yaw), s = Math.sin(p.yaw), x = p.x + dx * c + dz * s, z = p.z - dx * s + dz * c;
        g.peers.set(i, makeActor('peer' + i, 'peer', { name: ['Perkins', 'Maud', 'James'][i % 3], x, z, y: g.G.height(x, z), yaw: p.yaw, speed, wear: ['suit'], col, rim: [1, 3, 5].map(k => (parseInt(col.slice(k, k + 2), 16) / 255) ** 2).concat(0.4), gesture, gT: gesture ? 3 : 0 }));
      });
      S.prep?.(g, api);
      // a line may be borrowed from another chapter as "c3:key"
      const pick = k => { const m = /^(\w+):(.+)$/.exec(k), o = m && CHAPTERS.find(c => c.id === m[1]), l = o ? find(m[2], linesOf(o)) : find(k); if (!l) throw new Error('no line ' + k); return { ...l, ch: o ? o.id : ch.id }; };
      queue = (S.say || (first ? [[S.at ?? 0.15, first.key]] : [])).map(([at, k, pose, who]) => { const l = pick(k); return { ...l, who: who || l.who, at, pose }; });
      g.events.length = 0;

      view.enter(g); view.time = 10 + S.seed; view.frameN = 0; view.weather = []; view.fade = 0; view.fadeHold = 0;
      view.hideMarks = !S.hud; view.noCine = true; view.cam.yaw = g.p.yaw + (S.yaw || 0); view.cam.pitch = S.pitch ?? 0.16; view.cam.fov = T.camFov; view.cam.idle = 0;
      view.opts.shake = S.shake ?? 0.6; view.envMod = S.env || null;
      const a = subject(S.cam?.on); base = a.yaw || 0; focus = { x: a.x, y: a.y, z: a.z, lift: a.lift || 0 };
      view.override = S.cam ? camera : null;
      $('hud').hidden = !(S.hud || S.subs !== false); $('hud').classList.toggle('onlysubs', !S.hud);
      hud.reset(); hud.hud.classList.toggle('onlysubs', !S.hud); hud.noMarks = !S.hud;
      log = []; said = [];
      const lead = Math.round((S.warm ?? 0.5) * 60); clock = -lead / 60;
      api.dry(() => { for (let i = 0; i < lead; i++) api.frame(1 / 60); });
      clock = 0; log = []; said = [];
      return api.state();
    },
    dry(fn) { const r = view.R.render; view.R.render = () => {}; try { return fn(); } finally { view.R.render = r; } },
    frame(dt = 1 / 60, speed = S.speed || 1) {
      const sim = dt * speed, n = Math.max(1, Math.ceil(sim * 60 - 1e-6));
      if (sim > 0) for (let i = 0; i < n; i++) tick(sim / n);
      const ev = g.events.splice(0).filter(e => e.type !== 'warp' && e.type !== 'fade');
      view.handle(g, ev);
      for (const [name, vol, o] of cues(g, ev, view.cam.yaw)) log.push({ t: clock, name, vol, pan: o?.pan || 0, rate: o?.rate || 1 });
      view.draw(g, sim, dt);
      if (!$('hud').hidden) {
        if (S.hud) hud.handle(g, ev.filter(e => e.type !== 'hint'));
        hud.update(g, view, null, dt);
        $('hud').classList.toggle('onlysubs', !S.hud);
        for (const an of document.getAnimations()) { if (an.playState !== 'paused') { an.pause(); an.currentTime = 0; } else an.currentTime = (an.currentTime || 0) + dt * 1000; }
      }
      clock += dt;
      return ev.map(e => e.type);
    },
    skip(s) { api.dry(() => { for (let i = 0; i < Math.round(s * 60); i++) api.frame(1 / 60); }); return api.state(); },
    cues: () => log, said: () => said,
    state: () => ({ ch: S.ch, step: g.si, t: +g.time.toFixed(3), x: +g.p.x.toFixed(3), z: +g.p.z.toFixed(3), len: S.len, eye: view.C.eye.map(v => +v.toFixed(3)), said: said.map(s => s.key) }),
  };
  window.__TRAILER__ = api;
  return api;
}
