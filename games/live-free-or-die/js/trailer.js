// Deterministic capture hook, loaded only with ?trailer=1.
// No wall clock, audio device or network: the caller advances frames by hand.
import { createMission, FAMILY } from './sim/index.js';
import { IDLE } from './sim/base.js';
import { CHAPTERS, sceneById, sceneOf, loadChapter, linesOf } from './campaign.js';
import { Synth, cuesFor } from './audio.js';
import { Voices } from './voice.js';
import { mouth } from './hud.js';
import { rng, lerp } from './util.js';
import { V3, THREE } from './view.js';

// A camera move. Each of a, d, h, fov, roll, side may be a number or [from, to].
// on: 'player' follows the player's craft, 'focus' the focused target; at fixes a point; rel scales the scene's own camera.
export function shot(o = {}) {
  let t = 0, base = null;
  return (v, s, dt) => {
    t += dt; const u = Math.min(1, t / (o.dur || 3)), e = o.linear ? u : u * u * (3 - 2 * u), L = (k, d) => (Array.isArray(o[k]) ? lerp(o[k][0], o[k][1], e) : o[k] ?? d), m = s.m;
    if (o.rel) {
      const c = v.c, off = c.pos.clone().sub(c.look).multiplyScalar(L('rel', 1)).applyAxisAngle(V3(0, 1, 0), L('a', 0)); off.y += L('h', 0);
      const look = c.look.clone().add(V3(...(o.off || [0, 0, 0]))); return { pos: look.clone().add(off), look, fov: L('fov', c.fov), roll: L('roll', 0), dof: o.dof };
    }
    if (o.pos) return { pos: V3(...o.pos[0]).lerp(V3(...(o.pos[1] || o.pos[0])), e), look: Array.isArray(o.look[0]) ? V3(...o.look[0]).lerp(V3(...o.look[1]), e) : V3(...o.look), fov: L('fov', 45), roll: L('roll', 0), dof: o.dof };
    let at = V3(...(o.at || [0, 0, 0])), yaw = 0;
    if (o.on === 'player' && m?.p) { at = V3(m.p.x, s.py ?? m.p.y, m.p.z); yaw = s.cy ?? m.p.yaw; }
    if (o.on === 'focus' && m) { const f = m.focus || m.troy?.tgt || m.biggest?.() || o.last; if (f) { o.last = f; at = V3(f.x, f.y || 0, f.z); } }
    if (base === null) base = yaw; const a = (o.follow ? yaw : base) + L('a', 0), d = L('d', 100);
    const pos = V3(at.x + Math.sin(a) * d, at.y + L('h', 20), at.z + Math.cos(a) * d);
    const look = at.clone().add(V3(...(o.off || [0, 0, 0]))); if (o.ahead) look.add(V3(-Math.sin(yaw) * o.ahead, 0, -Math.cos(yaw) * o.ahead));
    if (o.side) { const r = V3(Math.cos(a), 0, -Math.sin(a)).multiplyScalar(L('side', 0)); pos.add(r); look.add(r); }
    return { pos, look, fov: L('fov', 45), roll: L('roll', 0), dof: o.dof };
  };
}

export async function installTrailer({ view, hud, sceneFor, Backdrop }) {
  const $ = id => document.getElementById(id);
  let m = null, log = [], clock = 0, acc = 0, showHud = false, marks = false, say = null;
  const voices = new Voices();
  view.R.fixed = 1; view.resize(innerWidth, innerHeight, 1); hud.resize(innerWidth, innerHeight);
  const style = document.createElement('style'); style.textContent = '#hud *{transition:none!important;animation:none!important} #talkbar,#tr,#hint{display:none!important}'; document.head.append(style);
  const input = h => (api.script ? api.script(m, h, clock) || IDLE : api.idle ? IDLE : m.drive(h));
  const find = async (text, n) => {
    for (const c of n ? [{ n }] : [{ n: 0 }, ...CHAPTERS]) { const ch = await loadChapter(c.n), L = c.n ? ch.scenes.flatMap(linesOf) : Object.values(ch).flat(), l = L.find(l => l.t.includes(text)); if (l) return { l, n: c.n }; }
    throw new Error('no line: ' + text);
  };
  const reset = (o) => {
    api.script = null; api.idle = !!o.idle; api.each = null; say = null; showHud = !!o.hud; marks = !!(o.hud || o.marks);
    view.fade = 0; view.cine = null; view.cineDof = null; view.peers = o.peers || []; view.mouth = 0; view.setFree([0, 0, 0, 0]);
    hud.clear(); $('hud').hidden = !(showHud || o.subs); $('tr').hidden = true;
  };
  const api = {
    view, hud, THREE, shot, voices, get m() { return m; },
    // A mission on autopilot, run ahead by o.skip seconds or until o.until(m).
    async mission(id, o = {}) {
      Math.random = rng(o.seed || 7); reset(o);
      m = createMission(id, { god: true, seed: o.seed }); const h = 1 / 30;
      for (let i = 0; i < (o.skip || 0) * 30 || (o.until && !o.until(m) && i < 20000); i++) { m.step(h, m.drive(h)); m.events.length = 0; }
      const s = sceneOf(id);
      if (showHud) { const ch = s && await loadChapter(s.ch.n), st = ch?.scenes[s.si].steps.find(x => x.id === id); hud.cls('hud', 'playing', true); hud.flying = m.kind === 'fly'; hud.cls('hud', 'flying', hud.flying); hud.text('kicker', `${FAMILY[m.kind]} · ${s?.ch.title || ''}`); hud.text('scenename', st?.title || id); hud.panel(m, 'keys'); view.setFree(hud.insets('play')); }
      await view.show(v => sceneFor(v, m)); view.fade = 0;
      return api.begin(o);
    },
    // A story backdrop, by scene key ('17.sapl') or by set name.
    async scene(key, o = {}) {
      Math.random = rng(o.seed || 7); reset(o); m = null;
      const s = sceneById(key); await view.show(v => new Backdrop(v, o.set || s?.set || key, { key: s?.key || key })); view.fade = 0;
      for (const c of o.past || []) { view.scene.ev[c] = -20; if (c === 'reveal') view.scene.ev.light = -20; }
      return api.begin(o);
    },
    begin(o) {
      log = []; acc = 0; clock = 0; api.skip(o.warm ?? 0.5); log = []; clock = 0;
      if (o.cam) api.camera(o.cam);
      for (const c of o.cues || []) api.cue(c);
      return api.state();
    },
    cue(c) { view.scene.cue(c); for (const [n, v, r] of cuesFor({ type: 'stage', n: c })) log.push({ t: clock, n, v, r }); },
    // Speak any line over the current shot.
    async speak(text, o = {}) {
      const { l, n } = await find(text, o.ch); if (n) await voices.use(n); else await voices.shared();
      const len = voices.len(l) || l.t.length / 15; say = { l, t: -(o.delay || 0), len, show: o.show }; log.push({ t: clock + (o.delay || 0), say: l.v, ch: n }); return len;
    },
    camera(c) { view.cine = !c ? null : typeof c === 'function' ? c : shot(c); if (!c) view.cineDof = null; },
    skip(sec) { const r = view.R.render; view.R.render = () => {}; try { for (let i = 0; i < Math.round(sec * 60); i++) api.step(1 / 60); } finally { view.R.render = r; } },
    step(dt = 1 / 60, speed = 1) {
      const sdt = dt * speed, h = 1 / 60; let ev = [];
      if (m) {
        // Slow motion takes one short step a frame so motion stays smooth.
        if (speed < 1 && sdt > 0) { m.step(sdt, input(sdt)); api.each?.(m, sdt, clock); }
        else if (speed >= 1) { acc += sdt; while (acc >= h - 1e-9) { m.step(h, input(h)); acc -= h; api.each?.(m, h, clock); } }
        ev = m.events.splice(0);
      }
      for (const e of ev) { view.handle(e); for (const [n, v, r] of cuesFor(e)) log.push({ t: clock, n, v, r }); }
      if (say) {
        const on = say.t >= 0 && say.t < say.len; view.mouth = on ? voices.level(say.l.v, say.t) ?? 0 : 0;
        if (say.show === 'talk') { if (on) { hud.line(say.l, true); mouth($('talkface'), view.mouth); } else hud.vis('talk', false); }
        else if (say.show) { hud.bark(on ? say.l : null, true); if (on) mouth($('barkface'), view.mouth); }
        say.t += dt;
      }
      view.render(sdt);
      if (showHud && m) hud.panel(m, 'keys');
      hud.drawMarks(marks ? m : null, view.scene);
      clock += dt; return ev.map(e => e.type);
    },
    cues: () => log,
    // Renders a cue list to 16-bit stereo PCM, base64, for offline mixing.
    async mix(cues, sec, rate = 48000) {
      const c = new OfflineAudioContext(2, Math.ceil(sec * rate), rate), s = new Synth(c, c.destination);
      for (const q of cues) if (q.t < sec && q.n) s.play(q.n, Math.max(0, q.t), q.v ?? 1, q.r ?? 1);
      const b = await c.startRendering(), L = b.getChannelData(0), R = b.getChannelData(1), o = new Int16Array(L.length * 2);
      for (let i = 0; i < L.length; i++) { o[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; o[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
      const u = new Uint8Array(o.buffer); let str = ''; for (let i = 0; i < u.length; i += 16384) str += String.fromCharCode(...u.subarray(i, i + 16384));
      return btoa(str);
    },
    state: () => ({ id: m?.id || view.scene?.set, t: m?.t || 0, progress: m?.progress || 0, state: m?.state || '' }),
  };
  window.__TRAILER__ = api;
}
