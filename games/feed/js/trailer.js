// Deterministic capture hook, loaded only with ?trailer=1.
// No wall clock, audio device or network: the caller advances frames by hand.
import * as THREE from './gfx/three.js';
import { Game, NO_INPUT } from './sim.js';
import { Bot } from './bot.js';
import { RUSH } from './flight.js';
import { sceneById, chapter, bank } from './campaign.js';
import { blankProfile } from './feed.js';
import { Synth, cuesFor } from './audio.js';
import { VOICES } from './voices.js';
import { rng, lerp } from './util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Camera moves around a subject. Angles are offsets from the subject's heading.
export function shot(o = {}) {
  let t = 0, base = null, anchor = null;
  return (v, g, dt) => {
    t += dt; const u = Math.min(1, t / (o.dur || 3)), e = o.linear ? u : u * u * (3 - 2 * u), L = (k, d) => (Array.isArray(o[k]) ? lerp(o[k][0], o[k][1], e) : o[k] ?? d);
    if (o.from) {
      const pos = V(...o.from[0]).lerp(V(...(o.from[1] || o.from[0])), e), look = V(...o.to[0]).lerp(V(...(o.to[1] || o.to[0])), e);
      return { pos, look, fov: L('fov', 45), dof: o.dof || 0, focus: o.focus, depth: o.depth, roll: L('roll', 0) };
    }
    const p = (o.on && g.who(o.on)) || g.p;
    if (base === null) base = o.abs ? 0 : o.yaw ?? (g.L.course ? Math.PI : p.yaw);
    if (!anchor || !o.fixed) anchor = V(p.x, p.y, p.z);
    if (o.at) anchor = V(...o.at);
    const a = base + L('a', 0), d = L('d', 5), h = L('h', 1.5), side = L('side', 0);
    const pos = V(anchor.x + Math.sin(a) * d + Math.cos(a) * side, anchor.y + h, anchor.z + Math.cos(a) * d - Math.sin(a) * side);
    const look = o.look ? V(...o.look) : V(anchor.x, anchor.y + L('ly', 1.3), anchor.z);
    if (o.ahead) look.add(V(Math.sin(base) * o.ahead, 0, Math.cos(base) * o.ahead));
    if (o.shift) look.add(V(Math.cos(a) * o.shift, 0, -Math.sin(a) * o.shift));
    if (!g.L.indoor && !g.L.void && !o.free) pos.y = Math.max(pos.y, g.L.floorAt(pos.x, pos.z) + 0.3);
    return { pos, look, fov: L('fov', 45), dof: o.dof || 0, focus: o.focus || (o.ahead ? d : undefined), depth: o.depth, roll: L('roll', 0), k: o.k || 1000 };
  };
}

export async function installTrailer({ view, hud }) {
  const $ = id => document.getElementById(id);
  let g = null, bot = null, log = [], clock = 0, acc = 0, showHud = false, tab = {};
  view.R.fixed = 1; view.smooth = true; view.resize(innerWidth, innerHeight, 1); hud.resize(innerWidth, innerHeight);
  const style = document.createElement('style'); style.textContent = '#hud *{transition:none!important;animation:none!important} #tr>.row,#talkbar,#toast,#hint,#feed{display:none!important}'; document.head.append(style);
  view.voice = null;
  const lines = await bank();
  const input = h => (api.script ? api.script(g, h, clock, bot) || NO_INPUT : api.idle ? NO_INPUT : bot.think(h));
  const api = {
    view, hud, THREE, shot, get game() { return g; },
    // o.until: 'play' | a kind of game | 'choice' | 'explore' | a fragment of a line to stop at
    async scene(id, o = {}) {
      Math.random = rng(o.seed || 7);
      const rush = id === 'rush', s = rush ? { ch: { n: 9, f: '', title: 'Live on the feednet' }, title: RUSH.title } : sceneById(id);
      const sc = { ...(rush ? RUSH : (await chapter(s.ci)).scenes[s.si]), ...(o.mood ? { mood: o.mood } : {}) };
      tab = VOICES[s.ch.f] || {};
      g = new Game(sc, { ch: s.ch.n, seed: o.seed || 1, auto: false, skipBarks: true, bank: lines, profile: blankProfile(), dur: l => tab[l.id]?.[2] || 0 }); g.god = true;
      bot = new Bot(g, { talkS: 0, calm: true });
      const stop = () => {
        const u = o.until; if (!u) return true;
        if (u === 'play') return !!g.live;
        if (['choice', 'explore', 'rite', 'roam', 'bounce', 'swarm', 'sift', 'dance', 'resist', 'maze', 'fly'].includes(u)) return g.kind === u;
        return g.talk?.l.x.includes(u);
      };
      g.step(1 / 60);
      for (let i = 0; i < 60 * 400 && !stop() && !g.done; i++) g.step(1 / 60, bot.think(1 / 60));
      if (o.n) for (let i = 0; i < o.n; i++) { g.advance(); for (let j = 0; j < 600 && g.kind === 'wait'; j++) g.step(1 / 60); }
      bot.o.talkS = o.talkS ?? 1e9;
      if (g.mode?.k === 'fly' && o.d) { g.mode.join(o.d); g.mode.v = g.mode.pace; g.barks = g.barks.filter(b => b.at > g.mode.progress); }
      if (!o.barks) g.barks = [];
      if (o.pos) { [g.p.x, g.p.z] = o.pos; g.p.y = g.L.floorAt(g.p.x, g.p.z); if (o.pos[2] !== undefined) g.p.yaw = o.pos[2]; }
      for (let i = 0; i < Math.round((o.skip || 0) * 60); i++) g.step(1 / 60, bot.think(1 / 60));
      g.events.length = 0; g.bark = null;
      g.feed.cards = []; g.feed.next = o.ads ? 0.2 : 1e9; g.feed.noise = o.noise || 0;
      api.script = null; api.idle = !!o.idle; api.each = null;
      await view.load(g);
      view.fade = 0; view.noMarks = view.noUi = !o.hud; view.cine = o.cam ? shot(o.cam) : null; view.cineFx = !!o.noise; view.hideHero = !!o.hide; view.autoYaw = null; view.peers = []; view.n = o.shotN || 1;
      g.float = g.floatTo; g.dark = g.darkTo;
      if (g.live) view.handle(g, { type: 'play', m: g.live });
      showHud = !!o.hud; $('hud').hidden = !showHud; hud.clear(); hud.reset(g, s.ch.f ? `${s.ch.n} · ${s.ch.title}` : s.ch.title, s.title);
      if (showHud && g.talk) hud.line(g, g.talk.l, false);
      if (showHud && g.choice) hud.choose(g);
      log = []; acc = 0; clock = 0;
      api.skip(o.warm ?? 0.5); log = []; clock = 0;
      if (o.cam) api.camera(o.cam);
      return api.state();
    },
    camera(c) { view.cine = !c ? null : typeof c === 'function' ? c : shot(c); view.snap = true; },
    skip(sec) { const r = view.R.render; view.R.render = () => {}; try { for (let i = 0; i < Math.round(sec * 60); i++) api.step(1 / 60); } finally { view.R.render = r; } },
    step(dt = 1 / 60, speed = 1) {
      const sdt = dt * speed, h = 1 / 60; acc += sdt;
      while (acc >= h - 1e-9) {
        const inp = input(h);
        if (g.mode?.k !== 'fly' && !view.cine) view.autoYaw = g.p.speed > 1 ? g.p.yaw : view.autoYaw;
        g.step(h, inp); acc -= h; api.each?.(g, h, clock);
      }
      const ev = g.events.splice(0);
      for (const e of ev) {
        view.handle(g, e);
        if (showHud) { hud.handle(g, e, 'keys'); if (e.type === 'line') hud.line(g, e.l, false); if (e.type === 'choice' && g.choice) hud.choose(g); }
        for (const [n, v, r] of cuesFor(g, e)) log.push({ t: clock, n, v, r });
        if ((e.type === 'line' || e.type === 'bark') && e.l) log.push({ t: clock, voice: e.l.id });
      }
      view.render(g, sdt);
      if (showHud) hud.update(g, dt, 'keys');
      clock += dt;
      return ev.map(e => e.type);
    },
    cues: () => log,
    // Renders a cue list to 16-bit stereo PCM, base64, for offline mixing.
    async mix(cues, sec, rate = 48000) {
      const c = new OfflineAudioContext(2, Math.ceil(sec * rate), rate), s = new Synth(c, c.destination);
      for (const q of cues) if (q.n && q.t < sec) s.play(q.n, q.t, q.v ?? 1, q.r ?? 1);
      const b = await c.startRendering(), L = b.getChannelData(0), R = b.getChannelData(1), o = new Int16Array(L.length * 2);
      for (let i = 0; i < L.length; i++) { o[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; o[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
      const u = new Uint8Array(o.buffer); let str = ''; for (let i = 0; i < u.length; i += 16384) str += String.fromCharCode(...u.subarray(i, i + 16384));
      return btoa(str);
    },
    state: () => ({ t: g.t, kind: g.kind, progress: g.progress, score: g.score, line: g.talk?.l.x, pos: { x: g.p.x, y: g.p.y, z: g.p.z } }),
  };
  window.__TRAILER__ = api;
}
