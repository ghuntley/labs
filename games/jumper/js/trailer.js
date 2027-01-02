// Deterministic capture hook, loaded only with ?trailer=1.
// No wall clock, audio device or network: the caller advances frames by hand.
import * as THREE from './gfx/three.js';
import { Game, NO_INPUT } from './sim.js';
import { Relay } from './relay.js';
import { Bot } from './bot.js';
import { sceneById, loadScene, loadChapter, linesOf } from './campaign.js';
import { Synth, cuesFor } from './audio.js';
import { Voices } from './voice.js';
import { rng, lerp, damp } from './util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// A camera move around Davy, another actor (`on`) or a fixed point (`at`).
// Any of a (orbit), d (distance), h (height), x, ly, fov, roll may be [from, to].
export function shot(o = {}) {
  let t = 0, anchor = null;
  return (v, g, dt) => {
    t += dt; const u = Math.min(1, t / (o.dur || 3)), e = o.linear ? u : u * u * (3 - 2 * u);
    const L = (k, d) => (Array.isArray(o[k]) ? lerp(o[k][0], o[k][1], e) : o[k] ?? d);
    const p = (o.on && (g.actor(o.on) || g.actors.find(a => a.who === o.on))) || g.p;
    if (o.at) anchor = V(o.at[0], o.at[1], o.at[2] || 0);
    else if (!anchor) anchor = V(p.x, p.y, p.z || 0);
    else if (!o.fixed) { const k = o.k || 6; anchor.x = damp(anchor.x, p.x, k, dt); anchor.y = damp(anchor.y, p.y, k, dt); }
    const a = L('a', 0), d = L('d', 8), x = anchor.x + L('x', 0), y = anchor.y + L('ly', 1.2);
    const look = V(x, y, anchor.z), pos = V(x + Math.sin(a) * d, anchor.y + L('h', 1.6), anchor.z + Math.cos(a) * d);
    return { pos, look, fov: L('fov', 34), roll: L('roll', 0), track: true };
  };
}

export async function installTrailer({ view, hud }) {
  const $ = id => document.getElementById(id);
  let g = null, s = null, bot = null, log = [], clock = 0, acc = 0, showHud = false, say = null, ms = 0, book = [];
  const voices = new Voices();
  view.R.fixed = 1; view.resize(innerWidth, innerHeight, 1);
  const style = document.createElement('style'); style.textContent = '#hud *{transition:none!important;animation:none!important} #talkbar,#tr,#hint,#prompts{display:none!important}'; document.head.append(style);
  view.voice = () => (say ? voices.level(say.l.v, say.t) ?? 0 : null);
  const input = h => ({ ...NO_INPUT, ...(api.script ? api.script(g, h, clock, bot) : api.idle ? null : bot.think(h)) });
  const api = {
    view, THREE, shot, voices, get game() { return g; },
    // o.line: start at the line containing this text. o.task: start at that kind of task (or o.step).
    // o.relay: a seed for a Rescue Relay round.
    async scene(id, o = {}) {
      Math.random = rng(o.seed || 7); view.time = 0; view.R.time = 0;
      api.script = null; api.idle = !!o.idle; api.each = null; say = null;
      const dur = l => (o.voice ? voices.len(l) : 0);
      if (o.relay !== undefined) {
        s = null; book = (await loadChapter(0)).scenes[0].steps; if (o.voice) await voices.use(0);
        ms = 1000; g = new Relay({ seed: o.relay, clock: () => ms, calls: o.quiet ? [] : book, dur });
      } else {
        s = sceneById(id); const { scene, next } = await loadScene(s.i);
        book = (await loadChapter(s.ch.n)).scenes.flatMap(linesOf); if (o.voice) await voices.use(s.ch.n);
        let from = o.step || 0;
        if (o.line) from = scene.steps.findIndex(st => st.t?.includes(o.line));
        else if (o.task) from = scene.steps.findIndex(st => st.k && (o.task === true || st.k === o.task || st.goal.includes(o.task)));
        if (from < 0) throw new Error(`Nothing like that in ${id}`);
        g = new Game({ ...scene, ...(o.look && { look: o.look }) }, { ch: s.ch.n, next: o.next ?? next, auto: !!o.auto, dur, from, manual: true, seed: o.seed });
        if (o.look) g.look = g.homeLook = o.look;
        g.god = o.god ?? true; g.step(1 / 60);
      }
      bot = new Bot(g, { talkS: o.talkS ?? 99, pause: o.pause ?? 0.5 });
      if (o.pos) g.put(g.p, o.pos[0], o.pos[1]);
      if (o.face) g.p.face = o.face;
      for (let i = 0; i < Math.round((o.skip || 0) * 60); i++) { ms += 1000 / 60; g.step(1 / 60, input(1 / 60)); g.loaded(); g.events.length = 0; }
      if (o.quiet) { g.cues = []; g.cue = null; }
      await view.load(g);
      Object.assign(view, { fade: 0, black: 0, trauma: 0, hurtV: 0, flashV: 0, shiftV: 0, kick: 0, noMarks: !(o.hud || o.marks), cine: null, focusD: 0, hideHero: !!o.hide, peers: [], aim: null, doorK: o.door || 1, dofK: o.dof, dof: o.dof, zoom: o.zoom || 1 });
      view.cam.ahead = 0;
      showHud = !!o.hud; $('hud').hidden = !showHud; hud.clear(); hud.reset(g, s);
      if (showHud && g.talk) hud.line(g, g.talk.l);
      g.events.length = 0; log = []; acc = 0; clock = 0;
      api.camera(o.cam);
      const idle = api.idle; api.idle = true; api.skip(o.warm ?? 0.5); api.idle = idle; log = []; clock = 0;
      api.camera(o.cam);
      if (g.talk && o.line) { g.talk.t = 0; if (o.voice) { say = { l: g.talk.l, t: -(o.delay || 0) }; log.push({ t: o.delay || 0, say: g.talk.l.v, ch: s.ch.n }); } }
      return api.state();
    },
    // Speak any line of the chapter over the current shot.
    speak(text, delay = 0) {
      const l = book.find(l => l.t.includes(text)); if (!l) return 0;
      say = { l, t: -delay }; log.push({ t: clock + delay, say: l.v, ch: s ? s.ch.n : 0 });
      g.cue = { l, t: -delay, dur: voices.len(l) || 2, who: l.fx ? null : g.actor(l.w) };
      return voices.len(l);
    },
    camera(c) { view.cine = !c ? null : typeof c === 'function' ? c : shot(c); if (!c) view.focusD = 0; view.snap = true; },
    skip(sec) { const r = view.R.render; view.R.render = () => {}; try { for (let i = 0; i < Math.round(sec * 60); i++) api.step(1 / 60); } finally { view.R.render = r; } },
    // Resolves once a change of place has been built.
    async settle() { if (!g.loading) return; await view.load(g); view.fade = 0; g.loaded(); view.handle(g, { type: 'arrive' }); },
    step(dt = 1 / 60, speed = 1) {
      const sdt = dt * speed, h = 1 / 60; acc += sdt;
      while (acc >= h - 1e-9 && !g.loading) { ms += h * 1000; g.step(h, input(h)); acc -= h; api.each?.(g, h, clock); }
      if (g.loading) acc = 0;
      const ev = g.events.splice(0);
      for (const e of ev) {
        if (!g.loading) view.handle(g, e); if (showHud) hud.handle(g, e);
        for (const [n, v, r] of cuesFor(g, e)) log.push({ t: clock, n, v, r });
        if ((e.type === 'line' || e.type === 'cue') && voices.has(e.l)) { say = { l: e.l, t: 0 }; log.push({ t: clock, say: e.l.v, ch: s ? s.ch.n : 0 }); }
      }
      if (say) say.t += dt;
      if (!g.loading) view.render(g, sdt);
      if (showHud) hud.update(g, dt, 'keys');
      clock += dt;
      return ev.map(e => e.type);
    },
    cues: () => log,
    // Renders a cue list to 16-bit stereo PCM, base64, for offline mixing.
    async mix(cues, sec, rate = 48000) {
      Math.random = rng(11);
      const c = new OfflineAudioContext(2, Math.ceil(sec * rate), rate), syn = new Synth(c, c.destination);
      for (const q of cues) if (q.t < sec && q.n) syn.play(q.n, Math.max(0, q.t), q.v ?? 1, q.r ?? 1);
      const b = await c.startRendering(), L = b.getChannelData(0), R = b.getChannelData(1), out = new Int16Array(L.length * 2);
      for (let i = 0; i < L.length; i++) { out[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; out[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
      const u = new Uint8Array(out.buffer); let str = ''; for (let i = 0; i < u.length; i += 16384) str += String.fromCharCode(...u.subarray(i, i + 16384));
      return btoa(str);
    },
    state: () => ({ id: s ? s.key : 'relay', set: g.L.id, t: g.t, mode: g.mode, task: g.task?.k || '', loading: g.loading, score: g.score, line: g.talk?.l.t || '', pos: { x: g.p.x, y: g.p.y } }),
  };
  window.__TRAILER__ = api;
}
