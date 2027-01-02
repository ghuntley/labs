// Deterministic capture hook, loaded only with ?trailer=1.
// No wall clock, audio device or network: the caller advances frames by hand.
import * as THREE from './gfx/three.js';
import { Game, NO_INPUT } from './sim.js';
import { Bot } from './bot.js';
import { BEATS, CHAPTERS } from './campaign.js';
import { SURVEY_BEAT, TITLE_BEAT } from './modes/index.js';
import { Synth, cuesFor, onRadio } from './audio.js';
import { clips, packUrl, duration } from './voice.js';
import { rng, lerp } from './util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Where the subject of a shot stands in the scene.
function subject(v, g) {
  const p = g.m.p;
  if (g.mode === 'rig' || g.mode === 'guard' || g.mode === 'command' || g.mode === 'scan') return v.camAt.clone();
  return V(p.x, p.y, p.z);
}

// Camera moves. { pos, look } in scene space, or an orbit { a, d, h, ly } about the subject.
// Any number may be [from, to] to ease over `dur` seconds. `dof` opens the aperture (about .6 is shallow); `focus` defaults to the look point.
export function shot(o = {}) {
  let t = 0;
  return (v, g, dt) => {
    t += dt; const u = Math.min(1, t / (o.dur || 3)), e = o.linear ? u : u * u * (3 - 2 * u);
    const L = (k, d) => (Array.isArray(o[k]) ? lerp(o[k][0], o[k][1], e) : o[k] ?? d);
    const P = k => (Array.isArray(o[k][0]) ? V(...o[k][0]).lerp(V(...o[k][1]), e) : V(...o[k]));
    let pos, look;
    if (o.pos) { pos = P('pos'); look = o.look ? P('look') : subject(v, g).add(V(0, L('ly', 1), 0)); if (o.rel) { const s = subject(v, g); pos.add(s); if (o.look) look.add(s); } }
    else {
      const c = o.at ? V(...o.at) : subject(v, g), a = (o.abs ? 0 : g.mode === 'fly' || g.mode === 'drive' || g.mode === 'walk' ? g.m.p.yaw : 0) + L('a', 0), d = L('d', 8);
      pos = V(c.x + Math.sin(a) * d, c.y + L('h', 2), c.z + Math.cos(a) * d);
      look = o.look ? P('look') : V(c.x, c.y + L('ly', 1), c.z);
      if (o.ahead) look.add(V(-Math.sin(a) * o.ahead, 0, -Math.cos(a) * o.ahead));
    }
    return { pos, look, fov: L('fov', 50), roll: L('roll', 0), dof: L('dof', 0), focus: L('focus', undefined) };
  };
}

export async function installTrailer({ view, hud }) {
  const $ = id => document.getElementById(id);
  let g = null, bot = null, log = [], clock = 0, acc = 0, showHud = false;
  view.R.fixed = 1; view.resize(innerWidth, innerHeight, 1);
  const style = document.createElement('style'); style.textContent = '#hud *{transition:none!important;animation:none!important}'; document.head.append(style);
  const input = h => (api.script ? { ...NO_INPUT, ...(api.script(g, h, clock, bot) || {}) } : api.idle ? NO_INPUT : bot.input(g, h));
  const api = {
    view, THREE, shot, BEATS, get game() { return g; },
    async scene(i, o = {}) {
      Math.random = rng(o.seed || 7);
      const b = i === 'title' ? TITLE_BEAT : i === SURVEY_BEAT.i ? SURVEY_BEAT : typeof i === 'string' ? BEATS.find(q => `${q.ch.n}.${q.bi}` === i) : BEATS[i];
      g = new Game(b, { seed: o.seed || 1, dur: l => duration(b.ch.n, l.v) }); g.god = true;
      bot = new Bot({ skip: !o.talk, dwell: o.talk ? 99 : 0 });
      api.script = null; api.idle = !!o.idle; api.each = null;
      view.time = 10; view.R.time = 10; view.cine = null;
      await view.load(g);
      view.fade = 0; view.noMarks = !o.hud; view.peers = [];
      const pre = new Bot({ skip: true, dwell: 0 });
      const run = () => { g.step(1 / 60, pre.input(g, 1 / 60)); for (const e of g.events.splice(0)) view.handle(g, e); };
      if (o.until) for (let k = 0; k < 12000 && !g.task(o.until).done && !g.done; k++) run();
      for (let k = 0; k < Math.round((o.skip || 0) * 60); k++) run();
      if (o.pos) Object.assign(g.m.p, o.pos);
      for (const c of o.cue || []) { g.fx.add(c); g.m.cue?.(c); view.cue(c, true); }
      await view.relighting;
      view.trauma = 0; view.fl = 0; view.dip = 0; view.warp = 0; view.hurtV = 0; view.snap = true;
      view.cine = o.cam ? (typeof o.cam === 'function' ? o.cam : shot(o.cam)) : null;
      showHud = !!o.hud; $('hud').hidden = !showHud; hud.clear(); hud.reset(g);
      g.events.length = 0; log = []; acc = 0; clock = 0;
      api.skip(o.warm ?? 0.5); log = []; clock = 0;
      if (o.cam && typeof o.cam !== 'function') view.cine = shot(o.cam);
      return api.state();
    },
    cue(c) { g.cue(c); },
    camera(c) { view.cine = !c ? null : typeof c === 'function' ? c : shot(c); view.snap = true; },
    skip(sec) { const r = view.R.render; view.R.render = () => {}; try { for (let i = 0; i < Math.round(sec * 30); i++) api.step(1 / 30); } finally { view.R.render = r; } },
    step(dt = 1 / 60, speed = 1) {
      const sdt = dt * speed, h = 1 / 60; acc += sdt;
      while (acc >= h - 1e-9) { g.step(h, input(h)); acc -= h; api.each?.(g, h, clock); }
      const ev = g.events.splice(0);
      for (const e of ev) {
        view.handle(g, e); if (showHud) hud.handle(g, e);
        for (const [n, v, r] of cuesFor(g, e)) log.push({ t: clock, n, v, r });
        if (e.type === 'line' && e.l.v !== undefined) log.push({ t: clock, voice: api.voice(g.beat.ch.n, e.l.v) });
      }
      view.render(g, sdt);
      if (showHud) hud.update(g, dt, 'keys'); else view.shift = null;
      clock += dt;
      return ev.map(e => e.type);
    },
    // Draws enough frames for anything gathered over time to settle.
    settle(n = 6, more = false) { const k = view.R.settleFrames || 0; if (!k) { for (let i = 0; i < (more ? 1 : n); i++) api.step(1 / 60); return; } if (!more) view.R.cut?.(); for (let i = 0; i < Math.max(n, more ? 2 : k); i++) { view.R.hold = i < Math.max(n, k) - 1; api.step(i === 0 ? 1 / 60 : 1e-4, i === 0 ? 1 : 0); } view.R.hold = false; },
    cues: () => log,
    // Where a spoken line lives, for offline mixing.
    voice(n, i) {
      const c = clips(n)?.[i], l = CHAPTERS[n - 1]?.lines[i]; if (!c || !l) return null;
      return { url: packUrl(n), o: c.o, len: c.len, dur: c.dur, who: l.w || 'Narrator', text: l.t ?? l.q, radio: g ? onRadio(g, l) : false };
    },
    find(text) { for (const c of CHAPTERS) for (const l of c.lines) if ((l.t ?? l.q).includes(text)) return api.voice(c.n, l.v); return null; },
    // Renders a cue list to 16-bit stereo PCM, base64, for offline mixing.
    async mix(cues, sec, rate = 48000) {
      const c = new OfflineAudioContext(2, Math.ceil(sec * rate), rate), s = new Synth(c, c.destination);
      for (const q of cues) if (q.n && q.t < sec) s.play(q.n, q.t, q.v ?? 1, q.r ?? 1);
      const b = await c.startRendering(), L = b.getChannelData(0), R = b.getChannelData(1), o = new Int16Array(L.length * 2);
      for (let i = 0; i < L.length; i++) { o[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; o[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
      const u = new Uint8Array(o.buffer); let str = ''; for (let i = 0; i < u.length; i += 16384) str += String.fromCharCode(...u.subarray(i, i + 16384));
      return btoa(str);
    },
    state: () => ({ i: g.beat.i, t: g.t, mode: g.mode, progress: g.progress, score: g.score, pos: { x: g.m.p.x, y: g.m.p.y, z: g.m.p.z } }),
  };
  window.__TRAILER__ = api;
}
