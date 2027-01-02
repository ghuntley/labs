// Deterministic capture hook, loaded only with ?trailer=1.
// No wall clock, audio device or network: the caller advances frames by hand.
import * as THREE from './gfx/three.js';
import { Game, NO_INPUT } from './sim.js';
import { Bot } from './bot.js';
import { sceneById, loadScene, linesOf } from './campaign.js';
import { Synth, cuesFor } from './audio.js';
import { Voices } from './voice.js';
import { rng, lerp } from './util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Camera moves around an actor. Angles are offsets from that actor's heading.
export function shot(o = {}) {
  let t = 0, base = null, anchor = null;
  return (v, g, dt) => {
    t += dt; const u = Math.min(1, t / (o.dur || 3)), e = u * u * (3 - 2 * u), L = (k, d) => (Array.isArray(o[k]) ? lerp(o[k][0], o[k][1], e) : o[k] ?? d);
    const p = (o.on && g.byId[o.on]) || g.p;
    if (base === null) base = o.abs ? 0 : o.yaw ?? (g.game?.kind === 'fly' ? Math.PI : p.yaw);
    if (!anchor || !o.fixed) anchor = V(p.x, p.y, p.z);
    if (o.at) anchor = V(...o.at);
    const a = base + L('a', 0), d = L('d', 5), h = L('h', 1.5), side = L('side', 0);
    const pos = o.pos ? V(...o.pos[0]).lerp(V(...(o.pos[1] || o.pos[0])), e) : V(anchor.x + Math.sin(a) * d + Math.cos(a) * side, anchor.y + h, anchor.z + Math.cos(a) * d - Math.sin(a) * side);
    const look = o.look ? (Array.isArray(o.look[0]) ? V(...o.look[0]).lerp(V(...o.look[1]), e) : V(...o.look)) : V(anchor.x, anchor.y + L('ly', 1.3), anchor.z);
    if (o.ahead) look.add(V(Math.sin(base) * o.ahead, 0, Math.cos(base) * o.ahead));
    if (!g.L.flight && !g.L.float && !o.free) pos.y = Math.max(pos.y, g.L.ground(pos.x, pos.z) + 0.3);
    return { pos, look, fov: L('fov', 45), dof: o.dof || 0, roll: L('roll', 0), k: o.k || 1000 };
  };
}

export async function installTrailer({ view, hud }) {
  const $ = id => document.getElementById(id);
  let g = null, bot = null, log = [], clock = 0, acc = 0, showHud = false, say = null;
  const voices = new Voices();
  view.R.fixed = 1; view.resize(innerWidth, innerHeight, 1);
  const style = document.createElement('style'); style.textContent = '#hud *{transition:none!important;animation:none!important} #talkbar,#tr,#hint{display:none!important} #talkbox{grid-template-columns:1fr;text-align:center} #word{opacity:1}'; document.head.append(style);
  view.onCue = c => log.push({ t: clock, n: c, v: 0.6, r: 1 });
  const input = h => (api.script ? api.script(g, h, clock, bot) || NO_INPUT : api.idle ? NO_INPUT : bot.think(h));
  const api = {
    view, THREE, shot, voices, get game() { return g; },
    // o.line: run ahead to the line containing this text. o.walk / o.game: run ahead to that kind of play.
    async scene(id, o = {}) {
      Math.random = rng(o.seed || 7);
      const s = await loadScene(sceneById(id).i);
      if (o.voice) await voices.use(s.ch.n);
      g = new Game(s, { auto: false, voiceLen: l => (o.voice ? voices.len(l) : 0) }); g.god = true;
      const run = new Bot(g, { talkS: 0.05, secrets: !!o.line });
      const there = o.line ? () => g.line?.t.includes(o.line) : o.walk ? () => g.mode === 'walk' && (!o.goal || g.goal.includes(o.goal)) : o.game ? () => g.game && g.phase === 'play' && (o.game === true || g.def.id === o.game) : null;
      if (there) { let n = 0; while (!there() && !g.done && n++ < 60000) { g.step(1 / 60, run.think(1 / 60)); g.events.length = 0; } }
      bot = new Bot(g, { talkS: o.talkS ?? 99 });
      api.script = null; api.idle = !!o.idle; api.each = null; say = null;
      if (g.game && o.quiet) { g.cueI = 99; g.cueQ = []; g.cue = null; }
      if (o.quiet && g.explore) { g.cueQ = []; g.cue = null; }
      if (o.dist && g.game?.kind === 'fly') { g.game.d = o.dist; for (const q of [...g.game.gates, ...g.game.haz]) if (q.d < o.dist) q.st = 1; g.game.place(); }
      if (o.pos) { g.placeAt(g.p, o.pos[0], o.pos[1], o.pos[2]); }
      for (let i = 0; i < Math.round((o.skip || 0) * 60); i++) { g.step(1 / 60, input(1 / 60)); g.events.length = 0; }
      await view.load(g);
      view.fade = 0; view.noMarks = !(o.hud || o.marks); view.cine = o.cam ? shot(o.cam) : null; view.autoYaw = null; view.autoPitch = 0; view.assist = false; view.peers = []; view.wisps = []; view.mouth = null; view.voice = null;
      if (o.yaw !== undefined) view.yaw = o.yaw;
      showHud = !!o.hud; $('hud').hidden = !showHud; hud.clear(); hud.reset(g);
      if (showHud && g.line) hud.line(g, g.line);
      g.events.length = 0; log = []; acc = 0; clock = 0;
      api.skip(o.warm ?? 0.5); log = []; clock = 0;
      if (o.cam) api.camera(o.cam);
      if (o.fx) for (const n of [].concat(o.fx)) { g.effect([n], false, (type, q) => g.emit(type, q)); }
      if (g.line && o.line) { g.talk.t = 0; say = { l: g.line, t: 0 }; log.push({ t: 0, say: g.line.v, ch: s.ch.n }); }
      return api.state();
    },
    // Speak any line of the chapter over the current shot.
    speak(text, delay = 0) { const l = linesOf(g.scene).find(l => l.t.includes(text)); if (!l) return 0; say = { l, t: -delay, over: true }; log.push({ t: clock + delay, say: l.v, ch: g.scene.ch.n }); return voices.len(l); },
    camera(c) { view.cine = !c ? null : typeof c === 'function' ? c : shot(c); view.snap = true; },
    // Lets temporal accumulation converge before a still is taken.
    async settle(n = view.R.settleFrames || 0) { await view.R.ready?.(); for (let i = 0; i < n; i++) api.step(0); },
    skip(sec) { const r = view.R.render; view.R.render = () => {}; try { for (let i = 0; i < Math.round(sec * 60); i++) api.step(1 / 60); } finally { view.R.render = r; } },
    step(dt = 1 / 60, speed = 1) {
      const sdt = dt * speed, h = 1 / 60; acc += sdt;
      while (acc >= h - 1e-9) {
        if ((g.explore || g.game?.kind === 'dive') && !view.cine && g.p.speed > 1) view.autoYaw = g.p.yaw;
        g.step(h, input(h)); acc -= h; api.each?.(g, h, clock);
      }
      const ev = g.events.splice(0);
      for (const e of ev) {
        view.handle(g, e); if (showHud) hud.handle(g, e);
        for (const [n, v, r] of cuesFor(g, e)) log.push({ t: clock, n, v, r });
        if ((e.type === 'line' || e.type === 'cue') && e.line && voices.has(e.line)) { say = { l: e.line, t: 0 }; log.push({ t: clock, say: e.line.v, ch: g.scene.ch.n }); }
      }
      if (say) { view.mouth = voices.level(say.l.v, say.t); view.voice = { line: say.l, t: say.t, dur: voices.len(say.l), over: say.over }; say.t += dt; } else view.voice = null;
      view.render(g, sdt);
      if (showHud) hud.update(g, dt, 'keys');
      clock += dt;
      return ev.map(e => e.type);
    },
    cues: () => log,
    // Renders a cue list to 16-bit stereo PCM, base64, for offline mixing.
    async mix(cues, sec, rate = 48000) {
      const c = new OfflineAudioContext(2, Math.ceil(sec * rate), rate), s = new Synth(c, c.destination);
      for (const q of cues) if (q.t < sec && q.n) s.play(q.n, q.t, q.v ?? 1, q.r ?? 1);
      const b = await c.startRendering(), L = b.getChannelData(0), R = b.getChannelData(1), o = new Int16Array(L.length * 2);
      for (let i = 0; i < L.length; i++) { o[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; o[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
      const u = new Uint8Array(o.buffer); let str = ''; for (let i = 0; i < u.length; i += 16384) str += String.fromCharCode(...u.subarray(i, i + 16384));
      return btoa(str);
    },
    state: () => ({ id: g.scene.id, t: g.t, mode: g.mode, progress: g.progress, score: g.score, line: g.line?.t || '', pos: { x: g.p.x, y: g.p.y, z: g.p.z } }),
  };
  window.__TRAILER__ = api;
}
