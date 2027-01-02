// Deterministic capture hook, loaded only with ?trailer=1.
// No wall clock, audio device or network: the caller advances frames by hand.
import * as THREE from './gfx/three.js';
import { Director, autopilot } from './core/director.js';
import { Run, runPilot } from './core/run.js';
import { CHAPTERS, SCENES } from './campaign.js';
import { chapterLines } from './core/script.js';
import { mulberry } from './core/world.js';
import { lipsAt } from './core/lips.js';
import { Synth, cuesFor, audioUrl, SAMPLES } from './audio.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const lerp = (a, b, t) => a + (b - a) * t;

// Camera moves around a subject. Angles are offsets from the subject's heading.
export function shot(o = {}) {
  let t = 0, base = null, anchor = null;
  return (dt, S) => {
    t += dt; const g = S.d, u = Math.min(1, t / (o.dur || 3)), e = o.linear ? u : u * u * (3 - 2 * u), L = (k, d) => (Array.isArray(o[k]) ? lerp(o[k][0], o[k][1], e) : o[k] ?? d);
    if (o.from) { const f = V(...o.from).lerp(V(...(o.to || o.from)), e), l = V(...o.look).lerp(V(...(o.look2 || o.look)), e); return { pos: f, at: l, fov: L('fov', 45) }; }
    const who = o.on ? g.who(o.on) || g.me : g.me, p = who.b;
    if (base === null) base = o.abs ? 0 : o.yaw ?? p.ry;
    if (!anchor || !o.fixed) { const q = V(p.x, p.y, p.z); anchor = anchor && o.damp ? anchor.lerp(q, 1 - Math.exp(-o.damp * dt)) : q; }
    if (o.at) { const q = typeof o.at === 'string' ? g.pos(o.at) : { x: o.at[0], y: o.at[1], z: o.at[2] }; anchor = V(q.x, q.y, q.z); }
    const a = (o.follow ? p.ry : base) + L('a', 0), d = L('d', 5), h = L('h', 1.5), side = L('side', 0);
    const pos = V(anchor.x + Math.sin(a) * d + Math.cos(a) * side, anchor.y + h, anchor.z + Math.cos(a) * d - Math.sin(a) * side);
    const at = o.look ? V(...o.look) : V(anchor.x, anchor.y + L('ly', 1.3), anchor.z);
    if (o.ahead) at.add(V(Math.sin(base) * o.ahead, 0, Math.cos(base) * o.ahead));
    if (!g.w.indoor) pos.y = Math.max(pos.y, g.w.height(pos.x, pos.z) + 0.3);
    return { pos, at, fov: L('fov', 45) };
  };
}

export async function installTrailer({ view, stage, hud, voices, draw }) {
  const $ = id => document.getElementById(id);
  let g = null, log = [], clock = 0, acc = 0, showHud = false, seen = [], speaking = null, quiet = false;
  view.fixed = [innerWidth, innerHeight]; view.resize();
  const style = document.createElement('style');
  style.textContent = '#hud *,#hud{transition:none!important;animation:none!important} #tr,#hint,#talkbar,#feed{display:none!important} #hud.subsonly>*:not(#talk):not(#dock),#hud.subsonly #dock>*:not(#over){display:none!important}';
  document.head.append(style);
  const decoder = new OfflineAudioContext(1, 1, 48000);
  const hooks = {
    dur: (l, sc) => voices.dur(l, sc),
    load: () => {}, // a shot never leaves its scene
    on: (e, x) => {
      if (!g || stage.d !== g) return;
      stage.handle(e, x); if (showHud) hud.handle(g, e, x);
      if (!quiet) { seen.push(e); for (const [n, v, r] of cuesFor(g, e, x)) log.push({ t: clock, n, v, r }); }
    },
  };
  const input = h => {
    if (api.script) return api.script(g, h, clock) || {};
    if (api.idle || g.dlg) return {};
    return g instanceof Run ? runPilot(g) : autopilot(g, h, { pace: 99 });
  };
  const api = {
    view, stage, hud, THREE, shot, get game() { return g; },
    // o: { to: step kind or index, line: text to stop at, skip, cam, hud: true | 'subs', idle, seed }
    async scene(i, o = {}) {
      Math.random = mulberry(o.seed || 7);
      api.script = null; api.idle = !!o.idle; api.each = null; api.peers = []; speaking = null; stage.level = null; stage.cine = null; stage.d = null;
      let begin;
      const h = { ...hooks, load: (sc, go) => { begin = go; } };
      if (i === 'run') { g = new Run(h, { seed: o.seed || 7, bots: 3 }); g.god = true; g.start(); }
      else {
        const s = SCENES[i]; g = new Director(CHAPTERS, h);
        await voices.load(s.ch.n, 30); g.start(s.ci, s.si);
        if (o.look) g.look = o.look;
      }
      await stage.load(g); g.h = hooks;
      showHud = !!o.hud; $('hud').hidden = !showHud; $('hud').classList.toggle('subsonly', o.hud === 'subs'); hud.noMarks = o.hud !== true; hud.flows = true; stage.cover = null;
      hud.reset(g, g.ch ? `${g.ch.n}. ${g.ch.title}` : 'Leaflet Run');
      stage.noBars = true; stage.autoFollow = true; stage.dof = o.dof || 0;
      quiet = true; begin();
      const there = () => (o.line ? g.dlg?.cur?.text.includes(o.line) : o.to === undefined || (typeof o.to === 'number' ? g.idx >= o.to : g.step?.k === o.to || g.step?.kind === o.to));
      for (let n = 0; n < 4000 && g.mode === 'play' && !there(); n++) {
        if (g.dlg?.kind === 'say' && o.line && g.dlg.lines.some(l => l.text.includes(o.line))) { g.dlg.t = 1; g.advance(); }
        else if (g.step.k === 'do') g.update(1 / 20, {});
        else if (g.dlg?.kind === 'choose') g.pick(o.pick || 0);
        else if (g.step.k === 'debate' && o.line) { g.dlg.t = 1; if (g.dlg.kind === 'debate') g.pick(o.answer ?? g.ch_.best()); else g.advance(); }
        else g.pass();
      }
      if (o.pos) { const [x, z, ry = 0] = o.pos; g.me.b.place({ x, z, y: g.w.height(x, z), ry }); g.camYaw = stage.yaw = ry; }
      for (let k = 0; k < Math.round((o.skip || 0) * 60); k++) g.update(1 / 60, input(1 / 60));
      stage.fadeIn = 0; stage.fade = g.fadeTo || 0; stage.snap = true; stage.yaw = g.camYaw; stage.trauma = 0; stage.flashV = 0;
      if (g.dlg) { stage.shot = null; stage.cutFor = null; stage.update(0.05); stage.cut(g.dlg.cur || { who: g.dlg.who || '', ask: true }); }
      stage.cine = o.cam ? shot(o.cam) : null;
      acc = 0; clock = 0; api.skip(o.warm ?? 0.3); log = []; clock = 0; quiet = false;
      if (o.cam) stage.cine = shot(o.cam);
      return api.state();
    },
    camera(c) { stage.cine = !c ? null : typeof c === 'function' ? c : shot(c); stage.snap = true; },
    // Finds a line anywhere in a chapter.
    find(n, text) { const l = chapterLines(CHAPTERS[n - 1]).find(l => l.text.includes(text)); return l && { ...l, n }; },
    // Speaks a line from the current chapter's pack, moving the speaker's lips.
    async say(text, { who, show = true } = {}) {
      const l = api.find(g.ch.n, text); if (!l) throw new Error('No line ' + text);
      const e = voices.entry(l, g.sc), c = e ? await voices.clip(l.key, decoder) : null;
      const line = { who: who ?? l.who, text: l.text, mood: l.mood, as: l.as };
      if (show) { g.overQ = []; g.overCur = null; g.talk([line], () => {}, {}); }
      speaking = { env: c?.env, t0: clock };
      return { key: l.key, n: g.ch.n, dur: e ? e[2] / 100 : 0, text: l.text, role: l.role };
    },
    hush() { g.dlg = null; speaking = null; stage.level = null; },
    skip(sec) { api.dry = true; try { for (let i = 0; i < Math.round(sec * 30); i++) api.step(1 / 30); } finally { api.dry = false; } },
    step(dt = 1 / 60, speed = 1) {
      const sdt = dt * speed, h = 1 / 60; acc += sdt; seen = [];
      while (acc >= h - 1e-9) { g.update(h, input(h)); acc -= h; api.each?.(g, h, clock); }
      stage.level = api.lips || (speaking?.env ? lipsAt(speaking.env, clock - speaking.t0) : null);
      if (showHud) stage.cover = hud.cover();
      stage.update(sdt, api.peers);
      if (stage.dof) { view.grade.dof = stage.dof; view.grade.dead = 0.05; view.grade.nearDof = 1; view.grade.focus = stage.pos.distanceTo(stage.at); }
      if (!api.dry) draw(sdt);
      if (showHud) hud.update(g, dt, 'keys', true, api.peers);
      clock += dt;
      return seen;
    },
    cues: () => log,
    // Renders a cue list to 16-bit stereo PCM, base64, for offline mixing.
    async mix(cues, sec, rate = 48000) {
      const c = new OfflineAudioContext(2, Math.ceil(sec * rate), rate), s = new Synth(c, c.destination);
      await Promise.all(SAMPLES.filter(n => cues.some(q => q.n === n)).map(async n => { s.samples[n] = await c.decodeAudioData(await (await fetch(audioUrl(n))).arrayBuffer()); }));
      for (const q of cues) if (q.t < sec) s.play(q.n, q.t, q.v ?? 1, q.r ?? 1);
      const b = await c.startRendering(), L = b.getChannelData(0), R = b.getChannelData(1), o = new Int16Array(L.length * 2);
      for (let i = 0; i < L.length; i++) { o[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; o[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
      const u = new Uint8Array(o.buffer); let str = ''; for (let i = 0; i < u.length; i += 16384) str += String.fromCharCode(...u.subarray(i, i + 16384));
      return btoa(str);
    },
    state: () => ({ t: g.time, mode: g.mode, idx: g.idx ?? g.round, k: g.step?.k, score: g.score, pos: { x: g.me.b.x, y: g.me.b.y, z: g.me.b.z } }),
  };
  window.__TRAILER__ = api;
}
