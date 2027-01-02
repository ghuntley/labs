// Deterministic capture hook, loaded only with ?trailer=1.
// No wall clock, audio device or network: the caller advances frames by hand.
import { THREE } from './gfx/assets.js';
import { Game } from '../core/game.js';
import { Coop } from '../core/coop.js';
import { MOMENTS, byId, BARKS } from '../core/book.js';
import { linesOf } from '../core/script.js';
import { VOICE } from '../core/voiceidx.js';
import { Synth, cuesFor, stepCue } from './audio.js';
import { rng, lerp } from '../core/util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** Camera move around an actor. `a` is measured from the actor's heading: 0 is in front. */
export function shot(o = {}) {
  let t = 0, base = null, anchor = null;
  return (v, g, dt) => {
    t += dt; const u = Math.min(1, t / (o.dur || 3)), e = o.linear ? u : u * u * (3 - 2 * u), L = (k, d) => (Array.isArray(o[k]) ? lerp(o[k][0], o[k][1], e) : o[k] ?? d);
    if (o.from) { const f = o.from.map((x, i) => lerp(x, (o.to || o.from)[i], e)), l = o.look.map((x, i) => lerp(x, (o.look2 || o.look)[i], e)); return { pos: V(...f), look: V(...l), fov: L('fov', 45), dof: o.dof || 0, roll: L('roll', 0) }; }
    const p = (o.on && g.who(o.on)) || g.me, y = v.ground(p);
    if (base === null) base = o.yaw ?? p.ry;
    if (!anchor || !o.fixed) anchor = V(p.x, y, p.z);
    const a = base + L('a', 0), d = L('d', 4), h = L('h', 1.5), side = L('side', 0);
    const pos = V(anchor.x + Math.sin(a) * d + Math.cos(a) * side, anchor.y + h, anchor.z + Math.cos(a) * d - Math.sin(a) * side);
    const look = o.look ? V(...o.look) : V(anchor.x, anchor.y + L('ly', 1.3), anchor.z);
    if (!g.set.indoor && !o.free) pos.y = Math.max(pos.y, g.set.h(pos.x, pos.z) + 0.3);
    return { pos, look, fov: L('fov', 45), dof: o.dof || 0, roll: L('roll', 0), k: o.k || 1000 };
  };
}

export async function installTrailer({ view, hud, prefs }) {
  const $ = id => document.getElementById(id);
  let g = null, log = [], clock = 0, acc = 0, showHud = false;
  const style = document.createElement('style'); style.textContent = '#hud *,#scope{transition:none!important;animation:none!important}#corner,#next{display:none!important}'; document.head.append(style);
  view.onStep = (s, sp) => log.push({ t: clock, n: stepCue(s), v: sp > 4 ? 1 : 0.7, r: 1 });
  const dur = (ch, l) => VOICE[ch]?.[l.k]?.[2] || 0;
  const api = {
    view, hud, THREE, shot, MOMENTS, VOICE, get game() { return g; },
    lines: id => { const m = byId(id); return linesOf(m).map(l => ({ ...l, ch: m.ch, dur: dur(m.ch, l) })); },
    /** o: { until: text in a line or a task verb, skip: seconds, cam, hud, idle, pos } */
    async scene(id, o = {}) {
      Math.random = rng(o.seed || 7);
      if (id === 'coop') { g = new Coop(MOMENTS, { seed: o.seed || 5, auto: !o.idle }); if (o.page !== undefined) g.w.at = o.page; g.enter(); }
      else { const m = byId(id); g = new Game(MOMENTS, { auto: !o.idle, duration: l => dur(m.ch, l) }); g.load(m.i); }
      api.script = null; api.each = null;
      if (o.until) {
        const hit = () => (g.line && g.line.text.includes(o.until)) || (g.task && g.task.v === o.until) || (o.until === 'ready' && g.phase === 'ready');
        const was = g.auto; g.auto = false; g.quick = true;
        for (let i = 0; i < 20000 && !hit(); i++) g.update(1 / 30, g.line ? { skip: true } : g.pilot(1 / 30));
        g.quick = false; g.auto = was; if (g.line) { const d = dur(g.mo.ch, g.line); g.line.t = 0; g.line.dur = d || g.line.text.length / 15; }
      }
      if (o.pos) { [g.me.x, g.me.z] = o.pos; if (o.pos[2] !== undefined) g.me.ry = o.pos[2]; }
      if (o.mute) { g.line = null; }
      for (let i = 0; i < Math.round((o.skip || 0) * 30); i++) g.update(1 / 30, {});
      g.events.length = 0;
      await view.load(g);
      view.fade = 0; view.warp = 0; view.noMarks = !o.hud; view.cine = o.cam ? shot(o.cam) : null; view.hideHero = !!o.hide; view.peers = g.coop ? g.bots : []; view.time = 10; view.level = null;
      if (o.yaw !== undefined) view.yaw = o.yaw;
      showHud = !!o.hud; $('hud').hidden = !showHud; prefs.hints = false; hud.clear(); hud.reset(g); hud.device = 'keys';
      log = []; acc = 0; clock = 0;
      api.skip(o.warm ?? 0.6); log = []; clock = 0;
      return api.state();
    },
    camera(c) { view.cine = !c ? null : typeof c === 'function' ? c : shot(c); view.snap = true; },
    say(k) { const b = BARKS[k]; hud.bark = b ? { ...b, t: 0, dur: dur(0, b) || 3, voiced: true } : null; },
    skip(sec) { const r = view.R.render; view.R.render = () => {}; try { for (let i = 0; i < Math.round(sec * 30); i++) api.step(1 / 30); } finally { view.R.render = r; } },
    step(dt = 1 / 60, speed = 1) {
      const sdt = dt * speed, h = 1 / 60; acc += sdt;
      while (acc >= h - 1e-9) { if (g.phase !== 'leaving') g.update(h, api.script ? api.script(g, h, clock) || {} : {}); acc -= h; api.each?.(g, h, clock); }
      const ev = g.events.splice(0);
      for (const e of ev) {
        view.handle(g, e); if (showHud) hud.handle(g, e);
        for (const [n, v, r] of cuesFor(g, e)) log.push({ t: clock, n, v, r });
        if (e.type === 'line') log.push({ t: clock, voice: e.line.k, ch: g.mo.ch, text: e.line.text });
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
      for (const q of cues) if (q.t < sec && q.n) s.play(q.n, q.t, q.v ?? 1, q.r ?? 1);
      const b = await c.startRendering(), L = b.getChannelData(0), R = b.getChannelData(1), o = new Int16Array(L.length * 2);
      for (let i = 0; i < L.length; i++) { o[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; o[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
      const u = new Uint8Array(o.buffer); let str = ''; for (let i = 0; i < u.length; i += 16384) str += String.fromCharCode(...u.subarray(i, i + 16384));
      return btoa(str);
    },
    state: () => ({ id: g.mo.id, t: g.t, task: g.task?.v || null, line: g.line?.text || null, phase: g.phase, pos: [g.me.x, view.ground(g.me), g.me.z, g.me.ry] }),
  };
  window.__TRAILER__ = api;
}
