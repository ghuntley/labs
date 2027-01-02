// Deterministic capture hook, loaded only with ?trailer=1.
// No wall clock, audio device or network: the caller advances frames by hand.
import * as THREE from './gfx/three.js';
import { Game, NO_INPUT } from './sim.js';
import { Bot } from './bot.js';
import { sceneById } from './campaign.js';
import { Synth, cuesFor } from './audio.js';
import { rng, lerp } from './util.js';
import { toneTrack, toneAt } from './acting.js';
import { Voice, clipFor, clipOfTalk, speakerAt, spokenS, mouthTrack, mouthAt } from './voice.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Camera moves relative to the player. Angles are offsets from the player's heading.
export function shot(o = {}) {
  let t = 0, base = null, anchor = null;
  return (v, g, dt) => {
    t += dt; const u = Math.min(1, t / (o.dur || 3)), e = u * u * (3 - 2 * u), L = (k, d) => (Array.isArray(o[k]) ? lerp(o[k][0], o[k][1], e) : o[k] ?? d);
    const p = o.on === 'foe' ? g.foes[0] || g.p : o.on === 'shrike' ? g.shrike || g.p : typeof o.on === 'number' ? g.actors[o.on] || g.p : g.p;
    if (base === null) base = o.abs ? 0 : o.yaw ?? (g.mode === 'flight' || g.L.path ? Math.PI : p.yaw);
    if (!anchor || !o.fixed) anchor = V(p.x, p.y, p.z);
    if (o.at) anchor = V(...o.at);
    const a = base + L('a', 0), d = L('d', 5), h = L('h', 1.5), side = L('side', 0);
    const pos = V(anchor.x + Math.sin(a) * d + Math.cos(a) * side, anchor.y + h, anchor.z + Math.cos(a) * d - Math.sin(a) * side);
    const look = o.look ? V(...o.look) : V(anchor.x, anchor.y + L('ly', 1.3), anchor.z);
    if (o.ahead) look.add(V(Math.sin(base) * o.ahead, 0, Math.cos(base) * o.ahead));
    if (!g.L.flight && !o.free) pos.y = Math.max(pos.y, g.L.ground(pos.x, pos.z) + 0.3);
    return { pos, look, fov: L('fov', 45), dof: o.dof || 0, roll: L('roll', 0), k: o.k || 1000 };
  };
}

export async function installTrailer({ view, hud }) {
  const $ = id => document.getElementById(id);
  let g = null, bot = null, log = [], clock = 0, acc = 0, showHud = false, said = null;
  view.R.fixed = 1; view.resize(innerWidth, innerHeight, 1);
  const style = document.createElement('style'); style.textContent = '#hud *{transition:none!important;animation:none!important}'; document.head.append(style);
  view.onCue = c => log.push({ t: clock, n: c === 'thunder' ? 'thunder' : c === 'nova' ? 'boom' : c === 'volley' ? 'volley' : 'boom', v: c === 'distant' ? 0.3 : 0.8, r: 1 });
  const lips = new Voice({ c: new OfflineAudioContext(1, 1, 24000) }, { voice: 1 });
  const input = h => (api.script ? api.script(g, h, clock, bot) || NO_INPUT : api.idle ? NO_INPUT : bot.think(h));
  const api = {
    view, THREE, shot, get game() { return g; },
    async scene(id, o = {}) {
      Math.random = rng(o.seed || 7);
      const s = sceneById(id); g = new Game(s, { seed: o.seed || 1, spoken: o.voiced ? spokenS : null }); g.god = true; said = null;
      bot = new Bot(g, { talkS: o.talkS ?? 99, boost: !!o.boost });
      api.script = null; api.idle = !!o.idle; api.each = null;
      if (o.z !== undefined) { g.p.z = o.z; g.p.x = g.L.path.x(o.z) + (o.x || 0); g.p.y = g.L.ground(g.p.x, g.p.z); for (const a of g.actors) { a.z += o.z - 2; a.x += g.p.x; } }
      if (o.dist) { g.dist = o.dist; g.speed = g.cruise; g.place(); }
      if (o.pos) { [g.p.x, g.p.z] = o.pos; g.p.y = g.L.ground(g.p.x, g.p.z); if (o.pos[2] !== undefined) g.p.yaw = o.pos[2]; }
      for (let i = 0; i < (o.line || 0) && g.talk; i++) { if (g.line.q && !g.talk.reply) g.choose(0); else g.advance(); }
      for (let i = 0; i < Math.round((o.skip || 0) * 60); i++) { g.step(1 / 60, bot.think(1 / 60)); g.events.length = 0; }
      await view.load(g);
      view.fade = 0; view.noMarks = !o.hud; view.cine = o.cam ? shot(o.cam) : null; view.hideHero = !!o.hide; view.autoYaw = null; view.peers = [];
      showHud = !!o.hud; $('hud').hidden = !showHud; hud.clear(); hud.reset(g);
      if (showHud && g.line) hud.line(g, { b: g.line });
      g.events.length = 0; log = []; acc = 0; clock = 0;
      api.skip(o.warm ?? 0.5); log = []; clock = 0;
      return api.state();
    },
    // Speak a line: the one showing, or beat `i` of this scene (or of `scene`) as a subtitle.
    // The clip is logged with the other cues so it can be mixed in.
    async say(i, o = {}) {
      const s = o.scene ? sceneById(o.scene) : g.scene, b = i === undefined ? g.line : s.beats[i];
      const c = i === undefined ? clipOfTalk(g) : clipFor(b, o.pick ?? null); if (!c) return null;
      const buf = await lips.decode(c);
      said = { c, t0: clock - (o.from || 0), mouth: buf && mouthTrack(buf), tone: buf && toneTrack(buf) };
      if (i !== undefined && b.t && showHud && o.sub !== false) { g.bark = b; g.barkT = c.dur; g.holdBark = true; hud.handle(g, { type: 'bark', b }); }
      log.push({ t: clock, clip: c.id, ch: c.ch, off: c.off, len: c.len, dur: c.dur, from: o.from || 0 });
      return { id: c.id, dur: c.dur, who: c.who, turns: c.turns };
    },
    camera(c) { view.cine = !c ? null : typeof c === 'function' ? c : shot(c); view.snap = true; },
    skip(sec) { const r = view.R.render; view.R.render = () => {}; try { for (let i = 0; i < Math.round(sec * 60); i++) api.step(1 / 60); } finally { view.R.render = r; } },
    step(dt = 1 / 60, speed = 1) {
      const sdt = dt * speed, h = 1 / 60; acc += sdt;
      while (acc >= h - 1e-9) {
        const inp = input(h);
        if (g.mode !== 'flight' && !view.cine) view.autoYaw = g.fighting && g.arms === 'rifle' ? inp.yaw : g.p.speed > 1 ? g.p.yaw : view.autoYaw;
        g.step(h, inp); acc -= h; api.each?.(g, h, clock);
      }
      if (said) { const t = clock - said.t0; g.voice = { c: said.c, who: speakerAt(said.c, t), on: t < said.c.dur, t, mouth: mouthAt(said.mouth, t), tone: toneAt(said.tone, t) }; }
      const ev = g.events.splice(0);
      for (const e of ev) {
        view.handle(g, e); if (showHud) hud.handle(g, e);
        if (!(said && e.type === 'line')) for (const [n, v, r] of cuesFor(g, e)) log.push({ t: clock, n, v, r });
        if (e.type === 'note') log.push({ t: clock, voice: g.song.voice, pitch: e.n.pitch });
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
      for (const q of cues) { if (q.t >= sec || q.clip) continue; if (q.voice) s.voice(q.voice, q.pitch, q.t, q.v || 1); else s.play(q.n, q.t, q.v ?? 1, q.r ?? 1); }
      const b = await c.startRendering(), L = b.getChannelData(0), R = b.getChannelData(1), o = new Int16Array(L.length * 2);
      for (let i = 0; i < L.length; i++) { o[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; o[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
      const u = new Uint8Array(o.buffer); let str = ''; for (let i = 0; i < u.length; i += 16384) str += String.fromCharCode(...u.subarray(i, i + 16384));
      return btoa(str);
    },
    state: () => ({ id: g.scene.id, t: g.t, mode: g.mode, progress: g.progress, score: g.score, foes: g.alive.length, pos: { x: g.p.x, y: g.p.y, z: g.p.z } }),
  };
  window.__TRAILER__ = api;
}
