// ?trailer=1: deterministic capture with no audio device or network.
// window.trailer.load(chapter, scene, skip | options), then frame(dt) advances and draws one frame.
import * as THREE from '../gfx/three.js';
import { layoutsFor } from '../core/layouts.js';
import { autopilot } from '../core/director.js';
import { mulberry } from '../core/world.js';
import { lipsAt } from '../core/lips.js';
import { asset } from '../core/rev.js';
import { Synth } from '../audio/synth.js';
import { SAMPLES } from '../audio/tracks.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), lerp = (a, b, t) => a + (b - a) * t;

// A camera move: { from, to, look, look2 } in the world, or an orbit { on, a, d, h, ly, side, follow } around someone.
export function shot(o = {}) {
  let t = 0, base = null, anchor = null;
  return (dt, S) => {
    t += dt; const g = S.d, u = Math.min(1, t / (o.dur || 3)), e = o.linear ? u : u * u * (3 - 2 * u), L = (k, d) => (Array.isArray(o[k]) ? lerp(o[k][0], o[k][1], e) : o[k] ?? d);
    if (o.from) return { pos: V(...o.from).lerp(V(...(o.to || o.from)), e), at: V(...o.look).lerp(V(...(o.look2 || o.look)), e), fov: L('fov', 45) };
    const who = (o.on && g.who(o.on)) || g.me, p = who.b;
    if (base === null) base = o.abs ? 0 : o.yaw ?? p.ry;
    const q = V(p.x, p.y + who.dy, p.z); anchor = anchor && o.damp ? anchor.lerp(q, 1 - Math.exp(-o.damp * dt)) : q;
    const a = (o.follow ? p.ry : base) + L('a', 0), d = L('d', 4), side = L('side', 0);
    const pos = V(anchor.x + Math.sin(a) * d + Math.cos(a) * side, anchor.y + L('h', 1.5), anchor.z + Math.cos(a) * d - Math.sin(a) * side);
    const at = V(anchor.x, anchor.y + L('ly', 1.3), anchor.z);
    if (o.ahead) at.add(V(Math.sin(base) * o.ahead, 0, Math.cos(base) * o.ahead));
    if (!g.w.indoor && !p.free) pos.y = Math.max(pos.y, g.w.height(pos.x, pos.z) + 0.3);
    return { pos, at, fov: L('fov', 45) };
  };
}

export async function installTrailer(api) {
  let g = null, clock = 0, quiet = false, lips = null, mouth = {}, chId = '';
  const size = (new URLSearchParams(location.search).get('size') || '1920x1080').split('x').map(Number);
  api.view.fixed = size; api.view.resize(size[0], size[1]);
  const st = document.createElement('style');
  st.textContent = '#hud,#hud *{transition:none!important;animation:none!important} #arrow,#hint,#toasts{display:none!important} #hud.subsonly>*:not(#bottom):not(#card),#hud.subsonly #bottom>*:not(#sub){display:none!important}';
  document.head.append(st);
  const decoder = new OfflineAudioContext(1, 1, 48000), hudEl = document.getElementById('hud');
  const input = () => (T.script ? T.script(g, clock) || {} : T.idle ? { skipAll: true } : autopilot(g, { talk: true }));
  const tick = (dt, inp) => { g.update(dt, inp); if (g.mode === 'fail') g.pass(); T.each?.(g, dt, clock); };
  const lip = async l => { lips = null; if (!l || l.vo) return; const c = await api.voices.clip(l.key, decoder); if (c) lips = { key: l.key, env: c.env }; };

  const T = window.trailer = {
    ready: true, api, cues: [], shot, get game() { return g; },
    // o: { skip, to: game name | 'roam', line: id or text, cam, hud: true | 'subs' | false, idle, seed, fast }
    async load(id, si = 0, o = 0) {
      if (typeof o === 'number') o = { skip: o };
      Math.random = mulberry(o.seed || 7); T.script = T.each = null; T.idle = false; T.cam = null; lips = null; api.stage.cine = null;
      const C = api.CHAPTERS.find(c => c.id === id) || api.CHAPTERS[+id - 1]; chId = C.id;
      const ch = (await C.load()).default, L = await layoutsFor(ch);
      await api.voices.load(C.id, 30);
      let go, first = true; api.stage.d = null; g?.teardown();
      g = new api.Director(ch, { load: (sc, f) => { if (first) { go = f; first = false; } }, dur: l => api.voices.dur(l), on: (e, x) => {
        api.stage.handle(e, x);
        if (e === 'card') { api.hud.card(x); if (x && !quiet) T.cues.push({ t: clock, card: x.title }); }
        if (quiet) return;
        if (e === 'sfx') T.cues.push({ t: clock, n: x.name, v: x.v, r: x.r });
        if (e === 'line') { T.cues.push({ t: clock, ch: chId, key: x.line.key, text: x.line.text }); lip(x.line); }
      } }, { games: api.GAMES, layouts: L, seed: o.seed || 7 });
      g.start(typeof si === 'string' ? Math.max(0, ch.scenes.findIndex(s => s.id === si)) : si);
      await api.stage.load(g); api.stage.fadeIn = 0; api.hud.clear();
      hudEl.hidden = o.hud === false; hudEl.classList.toggle('subsonly', o.hud === 'subs');
      quiet = true; go();
      const said = () => (g.talk || g.voice)?.line;
      const there = () => o.line ? !!said() && (said().id === o.line || said().text.includes(o.line)) : o.to === 'roam' ? !!g.roam : o.to ? g.game?.name === o.to || o.to === 'game' && !!g.game : true;
      for (let n = 0; n < 30 * 900 && g.mode === 'play' && !there(); n++) tick(1 / 30, autopilot(g, { talk: !!o.line && !!g.voice }));
      T.idle = !!o.idle;
      for (let t = 0; t < (o.skip || 0) - 1e-6; t += 1 / 60) tick(1 / 60, input());
      api.stage.camN = -1; api.stage.trauma = 0; api.stage.flashV = 0; api.stage.fadeIn = 0;
      if (o.cam) { T.cam = shot(o.cam); api.stage.cine = T.cam; }
      for (let i = 0; i < (o.warm ?? 0) * 30; i++) { tick(1 / 30, input()); api.stage.update(1 / 30); }
      if (o.cam) T.cam = shot(o.cam);
      quiet = false; clock = 0; T.cues = [];
      const s = g.talk || g.voice; if (s) { T.cues.push({ t: -s.t, ch: chId, key: s.line.key, text: s.line.text }); await lip(s.line); }
      return g;
    },
    // Fetches the mouth movement of whatever is being said now.
    hear() { return lip((g.talk || g.voice)?.line); },
    camera(c) { T.cam = !c ? null : typeof c === 'function' ? c : shot(c); api.stage.snap = true; },
    // Speak a line of this chapter now, over the action.
    async say(ref, { talk = false } = {}) { const l = g.lines(ref)[0]; await api.voices.clip(l.key, decoder); if (talk) g.say([l], { cam: false }); else { g.over([l], { now: true }); g.speak(0, {}); } await lip(l); return { key: l.key, dur: g.durOf(l), text: l.text }; },
    frame(dt = 1 / 60, cam, speed = 1) {
      api.stage.cine = cam || T.cam || null; api.stage.autoFollow = true;
      const sdt = dt * speed, n = Math.max(1, Math.round(sdt * 60));
      for (let i = 0; i < n; i++) tick(sdt / n, input());
      const s = g.talk || g.voice; api.stage.level = s && lips?.key === s.line.key ? lipsAt(lips.env, s.t, mouth) : null;
      if (api.stage.level) { mouth.t = s.t; mouth.ch = chId; mouth.key = s.line.key; }
      api.stage.update(sdt); if (!T.dry) api.draw(sdt); api.hud.update(g, dt, { voiced: true, controls: null, stage: api.stage });
      clock += dt; return g.mode;
    },
    // Renders sound cues to 16-bit stereo PCM, base64.
    async mix(cues, sec, rate = 48000) {
      const c = new OfflineAudioContext(2, Math.ceil(sec * rate), rate), s = new Synth(c, c.destination);
      await Promise.all(SAMPLES.filter(n => cues.some(q => q.n === n)).map(async n => { try { s.samples[n] = await c.decodeAudioData(await (await fetch(asset(`sfx/${n}.mp3`, 'music'))).arrayBuffer()); } catch { /* synth */ } }));
      for (const q of cues) if (q.n && q.t >= 0 && q.t < sec) s.play(q.n, q.t, q.v ?? 1, q.r ?? 1);
      const b = await c.startRendering(), L = b.getChannelData(0), R = b.getChannelData(1), o = new Int16Array(L.length * 2);
      for (let i = 0; i < L.length; i++) { o[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; o[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
      const u = new Uint8Array(o.buffer); let str = ''; for (let i = 0; i < u.length; i += 16384) str += String.fromCharCode(...u.subarray(i, i + 16384));
      return btoa(str);
    },
  };
}
