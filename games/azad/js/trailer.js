// Deterministic capture hook, loaded only with ?trailer=1. The caller sets up a
// shot and advances it frame by frame; sounds and lines are logged for mixing.
import * as THREE from './gfx/three.js';
import * as E from '../core/engine.js';
import * as AI from '../core/ai.js';
import * as D from '../core/data.js';
import { rng } from '../core/board.js';
import { Synth } from './synth.js';
import { Voices, lengthOf } from './voice.js';
import { lines } from './lines.js';
import { Game } from './game.js';
import { LesserTable } from './lesser-ui.js';
import { boardSpec, build, direct, goalText, PEOPLE } from './campaign.js';
import { VOICES } from './voices.js';

const tick = () => new Promise(r => setTimeout(r, 0));
const ease = u => u * u * (3 - 2 * u);

export async function run(app, { screen }) {
  const st = app.stage, voices = new Voices(), off = new OfflineAudioContext(1, 44100, 44100);
  st.r.fixed = 1; st.r.w = 0; st.resize(innerWidth, innerHeight); await st.castReady;
  const css = document.createElement('style'); css.textContent = '*{transition:none!important;animation:none!important} #talkbar,#t-menu,#controls,#tr,#net,#tip{display:none!important} #banner.on{opacity:1} #sub{bottom:48px}'; document.head.append(css);
  let clock = 0, log = [], say = null, cam = null, each = null, inp = {}, game = null, table = null;
  const snd = { play: (n, v = 1, r = 1) => log.push({ t: clock, n, v, r: n === 'claim' ? r : 0.95 + Math.random() * 0.1 }), voices: { get speaking() { return !!say; }, mouth: () => (say?.clip ? say.clip.env[Math.floor((clock - say.t) * 30)] || 0 : 0) }, setHeat() {}, sting() {}, place: '' };
  st.sound = snd; app.prefs.auto = false; app.prefs.shake = 1; app.prefs.flash = 1; st.apply();
  app.talk.bark = () => {}; app.talk.speak = () => {};
  const $ = id => document.getElementById(id);

  const api = {
    app, st, E, AI, D, THREE, lines, VOICES, lengthOf, get game() { return game; }, get table() { return table; }, get clock() { return clock; },
    async scene(o = {}) {
      Math.random = rng(o.seed || 7);
      game?.destroy(); game = null; app.game = null; table?.destroy(); table = null; app.talk.stop(); app.dir.clear(); app.dir.extra = null; say = null; each = null; cam = null; inp = {};
      let s = null;
      if (o.spec) s = build(boardSpec(o.spec));
      else if (o.board !== undefined) s = E.createGame({ seed: o.seed || 7, board: o.board, players: [...Array(o.n || 2)].map((_, i) => ({ pr: (i + 1) % 6, ai: { lv: 2 }, who: o.who?.[i] || (i ? '' : 'gurgeh'), name: o.names?.[i] || (i ? 'Rival' : 'Gurgeh') })) });
      for (let i = 0; i < (o.turns || 0) && s && !s.over; i++) { const ev = AI.playTurn(s, { lv: 2 }); if (s.story) direct(s, ev); }
      o.edit?.(s);
      await st.open(o.venue || 'prow', s, { R: o.R || 12 }); st.fade = st.fadeTo = 0; st.pieces.speed = 1; api.s = s;
      if (s && o.players !== false) st.seatPlayers(s, 0, { war: !!o.war });
      screen(o.hud ? 'play' : 'scene');
      if (o.hud && s) { game = app.game = new Game(app, { kind: 'story', s, title: o.title || boardSpec(o.spec)?.title || 'Azad', goal: o.spec ? goalText(boardSpec(o.spec).goal) : 'Finish first', onEnd() {} }); game.snd = snd; game.gap = () => 0; app.hud.mount(game); app.hud.show(true); game.refresh(); }
      log = []; clock = 0;
      if (o.cam) api.camera(o.cam);
      for (let i = 0; i < Math.round((o.warm ?? 1) * 30); i++) st.update(1 / 30, {});
      clock = 0; log = [];
      return { R: st.R, round: s?.round, pieces: s?.pcs.length };
    },
    /** cam: {a:[..], d, h, at:[x,y,z], to, fov, dur, follow} or a function (t) => camera */
    camera(c) {
      if (!c) { cam = null; st.rig.cut(null, true); return; }
      const t0 = clock; st.dof = c.dof || 0;
      cam = typeof c === 'function' ? t => c(t - t0) : t => {
        const u = Math.min(1, (t - t0) / (c.dur || 3)), e = c.linear ? u : ease(u), L = (k, d) => (Array.isArray(c[k]) ? c[k][0] + (c[k][1] - c[k][0]) * e : c[k] ?? d);
        const A = c.at || [0, 0, 0], B = c.to || A, x = A[0] + (B[0] - A[0]) * e, y = A[1] + (B[1] - A[1]) * e, z = A[2] + (B[2] - A[2]) * e, a = L('a', 0), d = L('d', 10);
        return { x: x + Math.sin(a) * d, y: y + L('h', 4), z: z + Math.cos(a) * d, tx: x, ty: y + L('ly', 0), tz: z, fov: L('fov', 50) };
      };
    },
    each(f) { each = f; }, input(i) { inp = i; },
    /** Carry out an order (or the house's next one) on the board. */
    act(a) {
      const s = api.s; let ev;
      if (a) { const r = E.act(s, s.cur, a); if (!r.ok) return r.err; ev = r.ev; } else ev = AI.playTurn(s);
      st.play(ev, E.clone(s), { me: ev.find(e => e.o !== undefined)?.o ?? 0 }); return ev.map(e => e.t);
    },
    play(ev) { st.play(ev, E.clone(api.s), { me: 0 }); },
    async speak(ref, { sub = true, delay = 0 } = {}) {
      const l = lines(ref)[0]; if (!l) return 0; const clip = await voices.get(off, l);
      say = { l, clip, t: clock + delay }; log.push({ t: clock + delay, say: l.id });
      for (const a of st.actors.values()) a.talk(a.role === l.who);
      if (sub) { $('talk').hidden = false; $('who').textContent = l.who === 'narr' ? '' : PEOPLE[l.who].name; $('line').textContent = l.text; $('sub').style.setProperty('--c', PEOPLE[l.who].color); $('sub').classList.toggle('narr', l.who === 'narr'); $('sub').classList.remove('quiet'); }
      return lengthOf(l);
    },
    hush() { say = null; $('talk').hidden = true; for (const a of st.actors.values()) a.talk(false); },
    talk(ref, i = 0) { app.dir.scene(ref); app.talk.scene.i = i - 1; app.talk.next(); return lines(ref)[i]; },
    lesser(id, o = {}) { app.prefs.known[id] = 1; table = new LesserTable(app, { id, lv: 2, vs: o.vs || 'Nicosar', seed: o.seed || 5, onEnd() {}, onMenu() {} }); screen('lesser'); return table; },
    async step(dt = 1 / 60, draw = true) {
      if (each) each(clock, dt);
      if (cam) { st.rig.cine = cam(clock); st.rig.blend = 1; }
      game?.update(dt, inp); st.update(dt, inp); await tick();
      if (draw) st.render(dt);
      clock += dt;
    },
    async skip(sec) { for (let i = 0; i < Math.round(sec * 60); i++) await api.step(1 / 60, false); },
    cues: () => log,
    async mix(cues, sec, rate = 48000) {
      const c = new OfflineAudioContext(2, Math.ceil(sec * rate), rate), s = new Synth(c, c.destination);
      for (const q of cues) if (q.n && q.t < sec) s.play(q.n, Math.max(0, q.t), q.v ?? 1, q.r ?? 1);
      const b = await c.startRendering(), L = b.getChannelData(0), R = b.getChannelData(1), o = new Int16Array(L.length * 2);
      for (let i = 0; i < L.length; i++) { o[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; o[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
      const u = new Uint8Array(o.buffer); let str = ''; for (let i = 0; i < u.length; i += 16384) str += String.fromCharCode(...u.subarray(i, i + 16384));
      return btoa(str);
    },
  };
  screen('scene');
  window.__TRAILER__ = api;
}
