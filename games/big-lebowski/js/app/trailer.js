// Deterministic capture hook, loaded only with ?trailer=1. No wall clock, audio device or network.
import * as THREE from '../gfx/three.js';
import { Director } from '../core/director.js';
import { pilot } from '../core/pilot.js';
import { chapterIndex } from '../core/chapters.js';
import { loadChapter, loadLayout, prepare } from '../core/load.js';
import { allLines } from '../core/lines.js';
import { mulberry } from '../core/world.js';
import { lipsAt } from '../core/lips.js';
import { offline } from '../sound/index.js';

export async function installTrailer({ view, stage, hud, voices, draw }) {
  const $ = id => document.getElementById(id);
  let g = null, log = [], clock = 0, acc = 0, showHud = false, seen = [], lips = null, quiet = false;
  view.fixed = [innerWidth, innerHeight]; view.resize(); stage.voices = voices;
  const style = document.createElement('style');
  style.textContent = '#hud *,#hud{transition:none!important;animation:none!important} #tr,#hint,#feed,#touch{display:none!important} #hud.subsonly #tl,#hud.subsonly #banner,#hud.subsonly #dock>*:not(#subs){display:none!important} #pop.on{opacity:1}';
  document.head.append(style);
  const decoder = new OfflineAudioContext(1, 1, 48000);
  const hooks = {
    dur: l => voices.dur(l),
    on: (e, x) => {
      if (!g || stage.g !== g) return;
      stage.handle(e, x); if (showHud) hud.handle(e, x);
      if (quiet) return; seen.push(e);
      if (e === 'sfx') log.push({ t: clock, ...x });
      if (e === 'line') { log.push({ t: clock, voice: x.line.key, ch: g.ch.id, text: x.line.text }); lips = null; if (voices.entry(x.line) && !voices.track(x.line)) voices.clip(x.line.key, decoder).then(c => { if (c) lips = { env: c.env, s: x }; }); }
    },
  };
  const input = () => (api.script ? api.script(g, clock) || {} : api.idle ? {} : pilot(g, { pace: Infinity }));
  const api = {
    view, stage, hud, THREE, Director, get game() { return g; },
    // Opens a scene. o: { mark, line, game, block, skip, cam, hud: true|'subs', idle, seed, warm, mute (time lines by their text), exact (scripted cameras as written) }
    async scene(chId, si = 0, o = {}) {
      const ch = chId === 'league' ? prepare({ id: 'league', n: 0, i: 63, title: 'League Night' }, (await import('../bowl/league.js')).league({ live: false, seed: o.seed || 7, board: { start() {}, finish() {} } }))
        : typeof chId === 'object' ? prepare({ id: 'preview', n: 0, i: 0, title: '' }, chId) : await loadChapter(chapterIndex(chId));
      Math.random = mulberry(o.seed || 7);
      Object.assign(api, { script: null, idle: !!o.idle, each: null, peers: [] }); lips = null; stage.unload();
      if (typeof chId !== 'object' && !o.mute) await voices.load(ch.id, 30);
      else if (o.mute) { voices.stop(); voices.id = null; voices.pack = null; }
      g = new Director(ch, si, await loadLayout(ch.scenes[si].set), hooks, { until: o.mark ?? -1, seed: o.seed, aspect: innerWidth / innerHeight, flags: o.flags });
      g.start(); if (o.look) g.look = o.look;
      const there = () => (o.line ? (g.dlg || g.bg)?.line?.text.includes(o.line) : o.block ? g.talking?.id === o.block || (g.dlg?.line?.block === o.block) : o.game ? g.game?.kind === o.game || g.ctl === o.game : true);
      for (let n = 0; n < 60000 && g.mode === 'play' && !there(); n++) g.update(1 / 30, pilot(g, { pace: 0.05, wander: !!o.wander }));
      for (let k = 0; k < Math.round((o.skip || 0) * 60); k++) g.update(1 / 60, input());
      await stage.load(g);
      showHud = !!o.hud; api.touch = !!o.touch; document.body.classList.toggle('touch', api.touch); $('hud').hidden = !showHud; $('hud').classList.toggle('subsonly', o.hud === 'subs'); hud.noMarks = o.hud !== true;
      hud.reset(`${ch.n}. ${ch.title}`); stage.noBars = !o.bars; stage.exact = !!o.exact; stage.autoFollow = true; stage.fadeIn = 0; stage.snap = true; g.jumped = false;
      if (g.dlg) { stage.n = 1; stage.cut(g.dlg); if (stage.shot?.opener) stage.cut(g.dlg); }
      stage.cine = (typeof o.cam === 'string' ? g.camNamed(o.cam) : o.cam) || null;
      acc = 0; clock = 0; quiet = true; api.skip(o.warm ?? 0.4); quiet = false; log = []; clock = 0;
      if (o.cam) { stage.camT = 0; stage.snap = true; }
      return api.state();
    },
    // A bare look at a set: preview({ set, look, inside, cast, props, tags, cam }).
    preview(sc) { const gfx = typeof sc.gfx === 'string' ? () => import(`../${sc.gfx}`) : sc.gfx; return api.scene({ lines: sc.lines || '', scenes: [{ me: null, ...sc, gfx, *run(g) { if (sc.talk) yield g.talk(sc.talk); for (;;) yield 10; } }] }, 0, sc.o || {}); },
    camera(c) { stage.cine = typeof c === 'string' ? g.camNamed(c) : c; stage.camT = 0; stage.base = undefined; stage.anchorAt = null; stage.snap = true; },
    find(text) { return allLines(g.ch.blocks).find(l => l.text.includes(text)); },
    // Speaks one line of the chapter over whatever is happening.
    async say(text, { who, cut = false } = {}) {
      const l0 = api.find(text); if (!l0) throw new Error('No line ' + text);
      const l = { ...l0, who: who ?? l0.who, how: undefined }, c = voices.entry(l) && !voices.track(l) ? await voices.clip(l.key, decoder) : null;
      g.quiet(); g.say([l], { now: true }); g.stepBg(0);
      if (c) lips = { env: c.env, s: g.bg };
      if (cut && g.bg) stage.cut(g.bg);
      return { key: l.key, ch: g.ch.id, dur: voices.dur(l), text: l.text, role: l.role };
    },
    skip(sec) { api.dry = true; try { for (let i = 0; i < Math.round(sec * 30); i++) api.step(1 / 30); } finally { api.dry = false; api.stale = true; } },
    // Draws the present moment with any temporal accumulation converged.
    still(n) { api.stale = false; view.cut?.(); draw(1 / 60); if (view.settle) view.settle(n); else for (let i = 0; i < (view.settleFrames ? n || view.settleFrames : 0); i++) draw(0); },
    step(dt = 1 / 60, speed = 1) {
      const sdt = dt * speed, h = 1 / 60; acc += sdt; seen = [];
      while (acc >= h - 1e-9) { g.update(h, input()); acc -= h; api.each?.(g, h, clock); }
      stage.level = lips && (g.dlg === lips.s || g.bg === lips.s) ? lipsAt(lips.env, lips.s.t) : null;
      stage.update(sdt, api.peers);
      if (!api.dry) { if (api.stale) { api.stale = false; view.cut?.(); if (view.settle) { draw(sdt); view.settle(); } else draw(sdt); } else draw(sdt); }
      if (showHud) hud.update(g, dt, api.touch ? 'touch' : 'keys', stage, true);
      clock += dt; return seen;
    },
    cues: () => log,
    async mix(cues, sec, rate = 48000) {
      const c = new OfflineAudioContext(2, Math.ceil(sec * rate), rate), s = await offline(c, c.destination, cues.map(q => q.n));
      for (const q of cues) if (q.n && q.t < sec) s.play(q.n, q.t, q.v ?? 1, q.r ?? 1);
      const b = await c.startRendering(), L = b.getChannelData(0), R = b.getChannelData(1), o = new Int16Array(L.length * 2);
      for (let i = 0; i < L.length; i++) { o[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; o[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
      const u = new Uint8Array(o.buffer); let str = ''; for (let i = 0; i < u.length; i += 16384) str += String.fromCharCode(...u.subarray(i, i + 16384));
      return btoa(str);
    },
    state: () => ({ t: g.time, mode: g.mode, ctl: g.ctl, game: g.game?.kind, mark: g.markAt, marks: g.marks, line: (g.dlg || g.bg)?.line?.text, pos: { x: g.me.x, y: g.me.y, z: g.me.z } }),
  };
  window.__TRAILER__ = api;
}
