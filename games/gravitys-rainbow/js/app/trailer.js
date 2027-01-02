// Deterministic capture hook, loaded only with ?trailer=1. The caller advances frames by hand.
import * as THREE from '../gfx/three.js';
import { Game, IDLE } from '../core/game.js';
import { Coop } from '../core/coop.js';
import { Bot } from '../core/bot.js';
import { sceneById, loadChapter, linesOf } from '../core/campaign.js';
import { rng, lerp } from '../core/util.js';
import { createAudio } from '../audio/index.js';
import { cuesFor } from './sound.js';
import { Voices } from './voice.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// A camera move. `on` names a cast member, 'p' the player, or 'thing:<key>'; angles are offsets from its heading.
export function shot(o = {}) {
  let t = 0, base = null, anchor = null;
  return (v, g, dt) => {
    t += dt; const u = Math.min(1, t / (o.dur || 3)), e = o.linear ? u : u * u * (3 - 2 * u), L = (k, d) => (Array.isArray(o[k]) ? lerp(o[k][0], o[k][1], e) : o[k] ?? d);
    let p = g.p;
    if (o.on?.startsWith('thing:')) { const r = v.things.get(o.on.slice(6))?.root; if (r) p = { x: r.position.x, y: r.position.y, z: r.position.z, yaw: r.rotation.y }; }
    else if (o.on && g.cast[o.on]) p = g.cast[o.on];
    else if (g.scene.set === 'ride') p = { x: g.p.x, y: 0, z: 0, yaw: Math.PI };
    if (base === null) base = o.abs ? 0 : o.yaw ?? p.yaw;
    if (!anchor || !o.fixed) anchor = V(p.x, p.y || 0, p.z);
    if (o.at) anchor = V(...o.at);
    const a = base + L('a', 0), d = L('d', 3), h = L('h', 1.6), side = L('side', 0);
    const pos = o.pos ? V(...o.pos[0]).lerp(V(...(o.pos[1] || o.pos[0])), e) : V(anchor.x + Math.sin(a) * d + Math.cos(a) * side, anchor.y + h, anchor.z + Math.cos(a) * d - Math.sin(a) * side);
    const at = o.look ? (Array.isArray(o.look[0]) ? V(...o.look[0]).lerp(V(...o.look[1]), e) : V(...o.look)) : V(anchor.x, anchor.y + L('ly', 1.4), anchor.z);
    return { pos, at, fov: L('fov', 45), dof: o.dof || 0, focus: o.focus || pos.distanceTo(at), roll: L('roll', 0) };
  };
}

export async function installTrailer({ view, hud, L, barks }) {
  const $ = id => document.getElementById(id);
  let g = null, bot = null, log = [], clock = 0, acc = 0, showHud = false, ch = 0, simT = 0;
  const voices = new Voices();
  view.E.dyn = 1; view.E.q = { ...view.E.q, scale: 1, maxPx: 1e8 }; view.resize(innerWidth, innerHeight, 1); hud.resize(innerWidth, innerHeight);
  const style = document.createElement('style'); style.textContent = '#hud *{transition:none!important;animation:none!important} #talkbar,#tr,#hint,#prompts{display:none!important}'; document.head.append(style);
  view.envOf = v => voices.env(v); view.level = (v, t) => voices.level(v, t);
  const input = h => (api.script ? api.script(g, h, clock, bot) || IDLE : api.idle ? IDLE : bot.input(h));
  const api = {
    view, THREE, shot, voices, get game() { return g; },
    // o.line: run ahead to the line containing this text. o.task: run ahead to that kind of task (or true for the first).
    async scene(id, o = {}) {
      Math.random = rng(o.seed || 7);
      const layout = k => L[k], lineLen = l => (o.voice ? voices.len(l) : 0);
      let s = null;
      if (id === 'coop') { ch = 0; if (o.voice) await voices.use(0); simT = 1e6; g = new Coop({ layout, barks, seed: o.seed || 3, clock: () => simT, lineLen }); }
      else {
        s = sceneById(String(id)); ch = s.ch.n; if (o.voice) await voices.use(ch);
        g = new Game(await loadChapter(ch), { layout, scene: s.si, step: o.step || 0, single: true, lineLen, auto: () => !!o.auto });
      }
      const run = new Bot(g, { talkS: 0 });
      const there = o.line ? () => g.line?.t.includes(o.line) : o.task ? () => g.mode === 'play' && g.task && (o.task === true || g.task.kind === o.task) && (!o.goal || g.task.d.goal.includes(o.goal)) : null;
      if (there) { let n = 0; while (!there() && g.mode !== 'done' && n++ < 60000) { g.step(1 / 60, run.input(1 / 60)); g.drain(); } if (!there()) throw new Error('not reached'); }
      bot = new Bot(g, { talkS: o.talkS ?? 1e9 });
      api.script = null; api.idle = !!o.idle; api.each = null;
      if (o.pos) Object.assign(g.p, { x: o.pos[0], z: o.pos[1] });
      for (let i = 0; i < Math.round((o.skip || 0) * 60); i++) { simT += 1000 / 60; g.step(1 / 60, input(1 / 60)); g.drain(); }
      if (o.yaw !== undefined) g.p.yaw = o.yaw; if (o.pitch !== undefined) g.p.pitch = o.pitch;
      if (o.quiet) { g.barks = []; g.cur = null; if (g.task) g.task.cues = []; }
      g.drain();
      view.noMarks = !(o.hud || o.marks); view.cine = null;
      await view.load(g);
      view.fade = 0; view.peers = []; view.cine = o.cam ? shot(o.cam) : null; view.snap = true;
      showHud = !!o.hud; $('hud').hidden = !showHud; hud.clear(); hud.reset(g, s);
      log = []; acc = 0; clock = 0;
      if (o.warm) api.skip(o.warm);
      if (o.cam) api.camera(o.cam);
      log = []; clock = 0;
      if (g.line) { g.lineT = 0; view.speak(g, g.line, g.lineDur); view.snap = true; if (o.line) log.push({ t: 0, say: g.line.v, ch }); }
      return api.state();
    },
    // Speak any line of the chapter over the current shot.
    speak(text, delay = 0) {
      const l = (g.coop ? barks : g.ch.scenes.flatMap(linesOf)).find(l => l.t.includes(text)); if (!l) return 0;
      const d = voices.len(l) || g.lineLen(l); view.speak(g, l, d); log.push({ t: clock + delay, say: l.v, ch }); return d;
    },
    event(name, ...args) { view.storyEvent(g, name, args, false); },
    camera(c) { view.cine = !c ? null : typeof c === 'function' ? c : shot(c); view.snap = true; },
    // Advance without drawing.
    skip(sec, h = 1 / 30) { for (let i = 0; i < Math.round(sec / h); i++) api.step(h, 1, true); },
    step(dt = 1 / 60, speed = 1, blind = false) {
      const sdt = dt * speed, h = 1 / 60; acc += sdt;
      while (acc >= h - 1e-9) { simT += h * 1000; g.step(h, input(h)); acc -= h; api.each?.(g, h, clock); }
      const ev = g.drain();
      for (const e of ev) {
        view.handle(g, e); if (showHud) hud.handle(g, e);
        for (const [n, v, r] of cuesFor(g, e)) log.push({ t: clock, sfx: n, vol: v, rate: r });
        if ((e.type === 'line' || e.type === 'bark') && voices.has(e.line)) log.push({ t: clock, say: e.line.v, ch });
      }
      if (blind) { view.E.time += sdt; view.E.set?.update(sdt, view.E.time); for (const s of view.E.systems) s.update?.(sdt, view.E.time); }
      else view.render(sdt);
      if (showHud) hud.update(g, dt, 'keys');
      clock += dt;
      return ev.map(e => e.type);
    },
    capture: (type = 'image/jpeg', q = 0.93) => view.E.capture(type, q),
    cues: () => log,
    // Renders effect cues to 16-bit stereo PCM, base64.
    async mix(cues, sec, rate = 48000) {
      const b = await createAudio().render(cues, sec, rate), A = b.getChannelData(0), B = b.getChannelData(1), o = new Int16Array(A.length * 2);
      for (let i = 0; i < A.length; i++) { o[i * 2] = Math.max(-1, Math.min(1, A[i])) * 32767; o[i * 2 + 1] = Math.max(-1, Math.min(1, B[i])) * 32767; }
      const u = new Uint8Array(o.buffer); let str = ''; for (let i = 0; i < u.length; i += 16384) str += String.fromCharCode(...u.subarray(i, i + 16384));
      return btoa(str);
    },
    state: () => ({ id: g.sceneKey, t: g.time, mode: g.mode, task: g.task?.kind || '', progress: g.task?.progress || 0, score: g.points, line: g.line?.t || '', pos: { x: g.p.x, y: g.p.y, z: g.p.z }, stats: view.E.stats() }),
  };
  window.__TRAILER__ = api;
}
