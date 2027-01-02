// Deterministic capture hook, loaded only with ?trailer=1.
// No wall clock, audio device or network: the caller advances frames by hand.
import * as THREE from './gfx/three.js';
import { Game, NO_INPUT } from './sim.js';
import { Bot } from './bot.js';
import { sceneById, walk } from './campaign.js';
import { Synth, cuesFor, envelope } from './audio.js';
import { VOICES } from './voices.js';
import { rng, lerp } from './util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Camera moves around a subject. Angles are offsets from its heading.
export function shot(o = {}) {
  let t = 0, base = null, anchor = null;
  return (v, dt) => {
    const g = v.g; t += dt; const u = Math.min(1, t / (o.dur || 3)), e = o.linear ? u : u * u * (3 - 2 * u), L = (k, d) => (Array.isArray(o[k]) ? lerp(o[k][0], o[k][1], e) : o[k] ?? d);
    if (o.from) return { p: V(...o.from).lerp(V(...(o.to || o.from)), e), l: V(...o.look).lerp(V(...(o.look2 || o.look)), e), fov: L('fov', 45), dof: o.dof || 0 };
    const p = (o.on && g.cast[o.on]) || g.p;
    if (base === null) base = o.yaw ?? p.a;
    if (!anchor || !o.fixed) anchor = V(p.x, p.y + (v.S.carry || 0), p.z);
    if (o.at) anchor = V(...o.at);
    const a = base + L('a', 0), d = L('d', 4), h = L('h', 1.5), side = L('side', 0);
    const pos = V(anchor.x + Math.sin(a) * d + Math.cos(a) * side, anchor.y + h, anchor.z + Math.cos(a) * d - Math.sin(a) * side);
    const look = o.look ? V(...o.look) : V(anchor.x, anchor.y + L('ly', 1.3), anchor.z);
    if (o.ahead) look.add(V(Math.sin(base) * o.ahead, 0, Math.cos(base) * o.ahead));
    return { p: pos, l: look, fov: L('fov', 45), dof: o.dof || 0 };
  };
}

export async function installTrailer({ view, hud }) {
  const $ = id => document.getElementById(id);
  let g = null, bot = null, log = [], clock = 0, acc = 0, showHud = false, env = null, noise = rng(3);
  const packs = {};
  view.R.fixed = devicePixelRatio || 1; view.resize(innerWidth, innerHeight, view.R.fixed);
  const style = document.createElement('style'); style.textContent = '#hud *, #bars i{transition:none!important;animation:none!important}'; document.head.append(style);
  view.voiceLevel = () => (env && g?.line ? env[Math.floor(g.line.t * 50)] || 0 : -1);
  view.voiceClock = line => (env && g?.line === line ? line.t : -1);
  const input = h => (api.script ? api.script(g, h, clock, bot) || NO_INPUT : api.idle ? NO_INPUT : bot.think(h));
  const voiceOf = (s, id) => VOICES[s.ch.id]?.[id];
  async function loadEnv(s, id) {
    const e = voiceOf(s, id); if (!e) return null;
    const buf = await (packs[s.ch.id] ||= fetch(new URL(`../assets/voice/${s.ch.id}.bin`, import.meta.url)).then(r => r.arrayBuffer()));
    return envelope(await new OfflineAudioContext(1, 1, 24000).decodeAudioData(buf.slice(e[0], e[0] + e[1])));
  }
  const api = {
    view, hud, THREE, shot, NO_INPUT, get game() { return g; }, get bot() { return bot; },
    // o.beat: index or kind to start from. o.line: text of the line to start on.
    async scene(id, o = {}) {
      Math.random = rng(o.seed || 7); noise = rng(o.seed || 7);
      const s = sceneById(id), S = await view.enter(s);
      let at = typeof o.beat === 'number' ? o.beat : o.beat ? s.beats.findIndex(b => b.k === o.beat) : o.line ? s.beats.findIndex(b => b.t?.includes(o.line)) : 0;
      if (at < 0) at = Math.max(0, s.beats.findIndex(b => { let f = false; walk([b], x => { if (x.t?.includes(o.line)) f = true; }); return f; }));
      g = new Game(s, S.L, { seed: o.seed || 1, beat: at, picks: o.picks || '', timer: o.timer ?? 1, durOf: i => voiceOf(s, i)?.[2] || 0 }); g.noIntro = !o.intro;
      bot = new Bot(g, { talkS: o.talkS ?? 99, gap: o.gap ?? 0.5 });
      api.script = null; api.idle = !!o.idle; api.each = null; env = null;
      view.bind(g); view.fade = 0; view.noMarks = !o.hud; view.cine = null; view.autoYaw = null; view.peers = [];
      showHud = !!o.hud; $('hud').hidden = !showHud; hud.clear(); hud.dev = 'keys'; hud.reset(g); hud.taught = new Set();
      if (!showHud) document.body.classList.remove('cine');
      if (o.line) {
        const fast = new Bot(g, { talkS: 0, gap: 0 });
        for (let i = 0; i < 20000 && !g.done; i++) { g.step(1 / 30, g.line ? NO_INPUT : fast.think(1 / 30)); if (g.line?.b.t.includes(o.line)) break; if (g.line) g.advance(true); }
        env = await loadEnv(s, g.line.b.id);
      } else g.step(1 / 60);
      for (const e of g.events.splice(0)) { if (e.type === 'line' && e.line !== g.line) continue; if (e.type === 'beat' && e.beat !== g.beat) continue; if (['beatEnd', 'chose', 'card', 'fact', 'use', 'act'].includes(e.type)) continue; view.handle(e); if (showHud) hud.handle(g, e); }
      for (const a of view.actors.values()) if (a.act && !a.act.hold) a.stop(0);
      if (o.cam) view.cine = shot(o.cam);
      log = []; acc = 0; clock = 0;
      if (g.line && o.line) g.line.dur = 1e6; // the chosen line holds for the whole shot
      api.skip(o.warm ?? 0.5); log = []; clock = 0;
      if (o.cam) view.cine = shot(o.cam);
      if (o.cover !== undefined && g.line) api.cover(g.line.b.w, o.cover);
      if (g.line && o.line) { g.line.t = o.offset || 0; log.push({ t: 0, voice: g.line.b.id, ch: s.ch.id, at: o.offset || 0 }); }
      return api.state();
    },
    // Film someone with the game's own coverage: 0 over the shoulder, 1 mid, 2 two-shot, 3 close.
    cover(id, n = 1) {
      const c = g.cast[id]; if (!c) return;
      const o = c.me ? (g.partner && !g.partner.gone ? g.partner : g.nearestPerson()) : g.p;
      if (c.me) view.turnTo(o);
      view.cine = null; view.shot = view.coverage(c, o, { e: 'calm' }, n); view.cut();
    },
    camera(c) { view.cine = !c ? null : typeof c === 'function' ? c : shot(c); view.snap = true; },
    skip(sec) { const r = view.R.render; view.R.render = () => {}; try { for (let i = 0; i < Math.round(sec * 30); i++) api.step(1 / 30); } finally { view.R.render = r; } },
    step(dt = 1 / 60, speed = 1) {
      const sdt = dt * speed, h = 1 / 60; acc += sdt;
      while (acc >= h - 1e-9) {
        const inp = input(h); if (g.p.speed > 0.5) view.autoYaw = g.p.a;
        g.step(h, inp); acc -= h; api.each?.(g, h, clock);
      }
      const ev = g.events.splice(0);
      for (const e of ev) {
        view.handle(e); if (showHud) hud.handle(g, e);
        for (const [n, v, r] of cuesFor(g, e, 0.92 + noise() * 0.16)) log.push({ t: clock, n, v, r });
        if (e.type === 'line') { env = null; log.push({ t: clock, voice: e.b.id, ch: g.scene.ch.id, at: 0 }); }
      }
      view.render(sdt);
      if (showHud) hud.update(g, dt, 'keys');
      clock += dt;
      return ev.map(e => e.type);
    },
    cues: () => log,
    // Renders a cue list to 16-bit stereo PCM, base64, for offline mixing.
    async mix(cues, sec, rate = 48000) {
      const c = new OfflineAudioContext(2, Math.ceil(sec * rate), rate), s = new Synth(c, c.destination);
      for (const q of cues) if (q.n && q.t < sec) s.play(q.n, Math.max(0, q.t), q.v ?? 1, q.r ?? 1);
      const b = await c.startRendering(), L = b.getChannelData(0), R = b.getChannelData(1), o = new Int16Array(L.length * 2);
      for (let i = 0; i < L.length; i++) { o[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; o[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
      const u = new Uint8Array(o.buffer); let str = ''; for (let i = 0; i < u.length; i += 16384) str += String.fromCharCode(...u.subarray(i, i + 16384));
      return btoa(str);
    },
    state: () => ({ id: g.scene.key, speaking: view.speaking(), t: +g.t.toFixed(4), mode: g.mode, beat: g.beat?.k || '', progress: g.progress, score: g.score, pos: { x: g.p.x, y: g.p.y, z: g.p.z } }),
  };
  window.__TRAILER__ = api;
}
