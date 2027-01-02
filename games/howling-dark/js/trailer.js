// Deterministic capture hook, loaded only with ?trailer=1.
// No wall clock, audio device or network: the caller advances frames by hand.
import * as THREE from './gfx/three.js';
import { Game, NO_INPUT } from './sim.js';
import { Bot } from './bot.js';
import { CHAPTERS } from './campaign.js';
import { Synth, cuesFor, Voices } from './audio.js';
import { rng, lerp } from './util.js';
import { arenaChapter } from './arena.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Camera moves around a subject. Angles are offsets from the subject's heading.
export function shot(o = {}) {
  let t = 0, base = null, anchor = null;
  return (v, g, dt) => {
    t += dt; const u = Math.min(1, t / (o.dur || 3)), e = o.linear ? u : u * u * (3 - 2 * u), L = (k, d) => (Array.isArray(o[k]) ? lerp(o[k][0], o[k][1], e) : o[k] ?? d);
    const p = o.on === 'foe' ? g.foes[0] || g.p : o.on === 'speaker' ? g.speaker() || g.p : typeof o.on === 'string' ? g.find(o.on) || g.p : g.p;
    if (base === null) base = o.abs ? 0 : o.yaw ?? p.yaw;
    if (!anchor || !o.fixed) anchor = V(p.x, p.y, p.z);
    if (o.at) anchor = V(...o.at);
    const a = base + L('a', 0), d = L('d', 5), h = L('h', 1.5), side = L('side', 0);
    const pos = V(anchor.x + Math.sin(a) * d + Math.cos(a) * side, anchor.y + h, anchor.z + Math.cos(a) * d - Math.sin(a) * side);
    const look = o.look ? V(...o.look) : V(anchor.x, anchor.y + L('ly', 1.3), anchor.z);
    if (o.ahead) look.add(V(Math.sin(base) * o.ahead, 0, Math.cos(base) * o.ahead));
    if (!o.free) pos.y = Math.max(pos.y, g.L.ground(pos.x, pos.z) + 0.3);
    return { pos, look, fov: L('fov', 45), dof: o.dof || 0, roll: L('roll', 0), k: o.k || 1000 };
  };
}

export async function installTrailer({ view, hud }) {
  const $ = id => document.getElementById(id);
  let g = null, bot = null, log = [], clock = 0, acc = 0, showHud = false, env = null;
  view.R.fixed = 1; view.resize(innerWidth, innerHeight, 1);
  const style = document.createElement('style'); style.textContent = '#hud *{transition:none!important;animation:none!important}'; document.head.append(style);
  view.onCue = () => log.push({ t: clock, n: 'boom', v: 0.25, r: 0.7 });
  const input = h => (api.script ? api.script(g, h, clock, bot) || NO_INPUT : api.idle || g.talk ? NO_INPUT : bot.think(h));
  const api = {
    view, THREE, shot, CHAPTERS, get game() { return g; },
    // o.step, o.talk (line index to hold), o.line (voice id of a line to hold), o.skip (seconds of autopilot), o.cam, o.hud, o.game
    // Chapter 99 is the Pit.
    async scene(n, o = {}) {
      Math.random = rng(o.seed || 7);
      g = new Game(n === 99 ? arenaChapter() : CHAPTERS[n - 1], { seed: o.seed || 1, step: o.step || 0, auto: false, brief: true, ...o.game }); g.god = true;
      bot = new Bot(g, { talkS: 0 });
      api.script = null; api.idle = !!o.idle; api.each = null; env = null;
      await view.load(g); g.enter();
      if (o.line) {
        const find = x => (!x || typeof x !== 'object' ? null : x.v === o.line ? x : Object.values(x).reduce((f, y) => f || find(y), null));
        const l = find(g.st) || find(g.ch); if (!l) throw new Error('no such line');
        for (let i = 0; i < 3000 && !g.talk && g.phase === 'act' && g.marks[0]?.kind === 'meet'; i++) g.step(1 / 60, bot.think(1 / 60));
        // whatever was staged before this line still stands
        const seq = [g.st.pre, g.st.post].find(s => s.includes(l)) || [];
        for (const c of seq.slice(0, seq.indexOf(l))) if (c.cue || (c.fx && (c.fx === 'dark' || c.fx === 'light'))) g.cue(c);
        g.say([{ w: l.w, e: l.e, t: l.t, v: l.v, ...(l.as ? { as: l.as } : {}) }]);
        for (let i = 0; i < 90; i++) g.step(1 / 60);
        g.talk.t = 0;
      } else if (o.talk !== undefined) {
        for (let i = 0; i < 3000 && !g.talk; i++) g.step(1 / 60, bot.think(1 / 60));
        for (let i = 0; i < o.talk && g.talk; i++) { if (g.line.menu) g.choose(g.line.opts.findIndex(c => !c.used && !c.locked && (c.c.ok ?? true))); else g.advance(); }
        for (let i = 0; i < 90; i++) g.step(1 / 60);
        if (g.talk) g.talk.t = 0;
      } else for (let i = 0; i < 60 + Math.round((o.skip || 0) * 60) && g.phase !== 'load'; i++) { if (i >= 60 || g.talk) g.step(1 / 60, bot.think(1 / 60)); }
      if (o.pos) { g.place(o.pos[0], o.pos[1], o.pos[2]); }
      view.fade = 0; view.noMarks = !o.hud; view.cine = o.cam ? shot(o.cam) : null; view.hideHero = !!o.hide; view.autoYaw = null; view.peers = []; view.snap = true; view.yaw = g.p.yaw; view.level = -1;
      showHud = !!o.hud; $('hud').hidden = !showHud; hud.clear(); hud.reset(g);
      if (showHud && g.line) hud.line(g);
      g.events.length = 0; log = []; acc = 0; clock = 0;
      api.skip(o.warm ?? 0.5); log = []; clock = 0;
      if (o.cam) { view.cine = shot(o.cam); view.snap = true; }
      if (g.talk) g.talk.t = 0;
      return api.state();
    },
    camera(c) { view.cine = !c ? null : typeof c === 'function' ? c : shot(c); view.snap = true; },
    // Speak the held line: logs it for the mix and drives the speaker's jaw.
    async speak(delay = 0) {
      const l = g.line; if (!l?.v) return 0;
      const c = new OfflineAudioContext(1, 48000, 48000), b = await new Voices(g.ch).clip(c, l.v); if (!b) return 0;
      const d = b.getChannelData(0), hop = 800; env = { at: clock + delay, v: [] };
      for (let i = 0; i < d.length; i += hop) { let s = 0; for (let j = i; j < Math.min(d.length, i + hop); j++) s += d[j] * d[j]; env.v.push(Math.min(1, Math.sqrt(s / hop) * 6)); }
      log.push({ t: clock + delay, voice: l.v, ch: g.ch.n });
      return b.duration;
    },
    skip(sec) { const r = view.R.render; view.R.render = () => {}; try { for (let i = 0; i < Math.round(sec * 60); i++) api.step(1 / 60); } finally { view.R.render = r; } },
    step(dt = 1 / 60, speed = 1) {
      const sdt = dt * speed, h = 1 / 60; acc += sdt;
      while (acc >= h - 1e-9) {
        const inp = input(h);
        if (!view.cine && g.p.speed > 1) view.autoYaw = g.p.yaw;
        if (g.phase !== 'load') g.step(h, inp);
        acc -= h; api.each?.(g, h, clock);
      }
      const ev = g.events.splice(0);
      for (const e of ev) { view.handle(g, e); if (showHud) hud.handle(g, e); for (const [n, v, r] of cuesFor(g, e)) log.push({ t: clock, n, v, r }); }
      if (env) { const i = Math.floor((clock - env.at) * 60); view.level = env.v[i] ?? 0; }
      view.render(g, sdt);
      if (showHud) hud.update(g, dt, 'keys');
      clock += dt;
      return ev.map(e => e.type);
    },
    cues: () => log,
    // Renders a cue list to 16-bit stereo PCM, base64, for offline mixing.
    async mix(cues, sec, rate = 48000) {
      const c = new OfflineAudioContext(2, Math.ceil(sec * rate), rate), s = new Synth(c, c.destination), packs = {};
      for (const q of cues) {
        if (q.t >= sec) continue;
        if (q.voice) { const b = await (packs[q.ch] ||= new Voices(CHAPTERS[q.ch - 1])).clip(c, q.voice); if (b) { const src = c.createBufferSource(), gn = c.createGain(); src.buffer = b; gn.gain.value = q.v ?? 1; src.connect(gn).connect(c.destination); src.start(q.t); } }
        else s.play(q.n, q.t, q.v ?? 1, q.r ?? 1);
      }
      const b = await c.startRendering(), L = b.getChannelData(0), R = b.getChannelData(1), o = new Int16Array(L.length * 2);
      for (let i = 0; i < L.length; i++) { o[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; o[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
      const u = new Uint8Array(o.buffer); let str = ''; for (let i = 0; i < u.length; i += 16384) str += String.fromCharCode(...u.subarray(i, i + 16384));
      return btoa(str);
    },
    state: () => ({ ch: g.ch.n, step: g.si, kind: g.kind, phase: g.phase, env: g.L.id, t: g.t, progress: g.progress, score: g.score, foes: g.alive.length, line: g.line?.t || g.line?.q || null, pos: { x: g.p.x, y: g.p.y, z: g.p.z } }),
  };
  window.__TRAILER__ = api;
}
