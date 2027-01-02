// Deterministic capture for ?trailer=1. Nothing advances until step() is called.
import { loadSim, byId, PROGRAMS } from '../core/catalog.js';
import { blankInput } from '../core/sim.js';
import * as S from '../core/save.js';
import { $, setText, show } from './dom.js';
import { makeBus, playSfx, arrange, ambience, hall, sungSpans } from './synth.js';
import { HYMNS } from '../core/data/hymns.js';
import { sungClip, LEAD } from '../core/sung.js';
import { T } from '../core/tuning.js';
import { songFor } from './audio.js';
import { sequence } from '../core/music.js';
import { CAST } from '../core/data/voice.js';

const STEP = 1 / 60;
const b64 = f32 => { const i16 = Int16Array.from(f32, v => Math.max(-1, Math.min(1, v)) * 32767), u = new Uint8Array(i16.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
async function offline(sec, fill) {
  const c = new OfflineAudioContext(2, Math.ceil(sec * 44100), 44100), B = makeBus(c, c.destination); fill(B);
  const buf = await c.startRendering(), L = buf.getChannelData(0), R = buf.getChannelData(1), o = new Float32Array(L.length * 2);
  for (let i = 0; i < L.length; i++) { o[i * 2] = L[i]; o[i * 2 + 1] = R[i]; } return b64(o);
}

export async function trailer(G) {
  const { R, view, hud, hub } = G; R.fixed = true; R.resize(true); G.veil(false);
  let sim = null, id = '', cues = [], t = 0, acc = 0, camFn = null, drive = null, showHud = false, labels = false, wrev = 0, peers = [];
  const d = S.blank(); PROGRAMS.forEach((p, i) => { if (i % 3) S.award(d, p.id, 1 + i % 3, 500); }); G.setSave(d);
  const drain = keep => { for (const e of sim.events.splice(0)) { if (!keep) continue; if (e.k === 'sfx') cues.push({ t, n: e.n, v: e.v }); else if (e.k === 'pts') hud.float(e.x, e.y, e.z, '+' + e.v); else view.event(e); } };
  const tick = (dt = STEP) => { sim.tick(dt, drive ? { ...blankInput(), ...drive(sim, t) } : sim.bot()); };
  const api = {
    R, view, hub, hud, ctx: G.ctx, get sim() { return sim; },
    /** Stage a program (or 'hub'). o: {seed, skip, hud, opts, classic, prep(sim)} */
    async setup(name, o = {}) {
      G.closeApp(); id = name; cues = []; t = acc = 0; camFn = drive = null; peers = o.peers || []; showHud = !!o.hud; labels = !!o.labels; show($('banner'), true);
      R.setClassic(!!o.classic); document.body.classList.toggle('classic', !!o.classic);
      if (name === 'hub') { sim = hub; Object.assign(hub.me, { x: 0, y: 0, z: 36, ry: Math.PI, vx: 0, vz: 0, hide: !!o.hide }, o.at || {}); hub.camYaw = hub.cam.yaw = hub.me.ry; hub.o.noEnter = true; hub.goal = o.goal || ''; hub.frozen = !o.walk; if (o.fire !== undefined) hub.setOffering(o.fire); }
      else { const C = await loadSim(name); sim = new C({ seed: o.seed ?? 3, ...o.opts }); }
      for (let i = 0; i < (o.skip || 0) * 60; i++) { tick(); drain(false); }
      o.prep?.(sim);
      await G.stage(sim); wrev = sim.wrev; view.inset = [0, 0];
      G.setScreen(showHud ? (name === 'hub' ? 'hub' : 'play') : 'film'); document.body.dataset.prog = name; setText($('title-now'), byId[name]?.title || 'The Temple'); setText($('net'), 'Live · 3'); $('b-net').dataset.s = 'live'; show($('tour'), false);
      G.input.enable(false); hud.hintT = 99; hud.cache.hintSrc = sim.hint;
      api.warm(1, false);
      return { state: sim.state, t: sim.t };
    },
    /** fn(t, sim) -> {pos, at, fov} */
    camera(fn) { camFn = fn; if (!fn) view.override = null; },
    drive(fn) { drive = fn; },
    /** Advance without drawing, keeping effects alive. */
    warm(sec = 1, run = true) { const r = R.render; R.render = () => {}; try { for (let i = 0; i < sec * 20; i++) { if (run) for (let k = 0; k < 3; k++) { tick(); drain(true); } if (camFn) view.override = { mode: 'fixed', snap: true, keep: true, ...camFn(0, sim) }; view.render(.05, peers); } } finally { R.render = r; } cues = []; hud.floats = []; },
    peers(list) { peers = list; },
    async skip(sec) { for (let i = 0; i < sec * 60; i++) { tick(); drain(false); } if (sim.wrev !== wrev) { await G.stage(sim); wrev = sim.wrev; } },
    async step(dt = STEP, speed = 1) {
      t += dt; acc += dt * speed;
      if (speed !== 1 && dt * speed < STEP) { tick(dt * speed); drain(true); acc = 0; if (sim.wrev !== wrev) { await G.stage(sim); wrev = sim.wrev; } }
      while (acc >= STEP - 1e-6) { acc -= STEP; tick(); drain(true); if (sim.wrev !== wrev) { await G.stage(sim); wrev = sim.wrev; } }
      if (camFn) { const c = camFn(t, sim); view.override = { mode: 'fixed', snap: true, keep: true, ...c }; }
      if (camFn) view.camera(0);
      if (showHud) { hud.update(sim, view, dt, peers, { hub: sim === hub }); show($('hint'), false); show($('banner'), false); show($('card'), false); show($('prompt'), false); } else if (labels) { hud.floats = []; const { ents, tags } = sim; sim.ents = []; sim.tags = []; hud.drawLabels(sim, view, dt, peers, false); sim.ents = ents; sim.tags = tags; } else hud.drawLabels(sim, view, dt, [], true);
      G.app?.frame?.(dt);
      view.render(dt * speed, peers); return sim.state;
    },
    app(name, arg) { return !!G.openApp(name, arg); },
    closeApp() { G.closeApp(); G.setScreen(showHud ? 'play' : 'film'); },
    cues() { return cues.splice(0); },
    /** The recording of a line: {who, text, sec, pcm} with 16-bit stereo PCM at 44.1 kHz, base64. */
    async voice(text) {
      const l = G.voice.find(text); if (!l) return null;
      const buf = await G.voice.decode(l, new OfflineAudioContext(1, 1, 44100));
      const m = buf.getChannelData(0), o = new Float32Array(m.length * 2); for (let i = 0; i < m.length; i++) o[i * 2] = o[i * 2 + 1] = m[i];
      return { who: CAST[l[4]], text: l[5] || text, sec: buf.duration, pcm: b64(o) };
    },
    /** A hymn with its vocal, mixed as the JukeBox plays it. */
    async hymn(name, sec, o = {}) {
      const y = HYMNS.find(q => q[0] === name), c = sungClip(name); if (!y || !c) return null;
      const buf = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await G.voice.bank.get(c)), from = o.from || 0;
      return offline(sec, B => {
        const bus = B.ctx.createGain(); bus.gain.value = 1.1; bus.connect(B.master);
        const src = B.ctx.createBufferSource(), g = B.ctx.createGain(), s = B.ctx.createGain(); src.buffer = buf; g.gain.value = T.singGain; s.gain.value = T.singHall;
        src.connect(g); g.connect(bus); g.connect(s); s.connect(hall(B, bus)); src.start(0, LEAD + from);
        if (o.dry) return;
        for (const e of arrange(sequence(y[4], y[3]), { inst: o.inst || 'harp', under: sungSpans(buf.getChannelData(0), buf.sampleRate, LEAD) })) if (e.t >= from && e.t - from < sec) e.play(B, B.master, e.t - from);
      });
    },
    /** Show the subtitle of a line, or clear it. */
    sub(text) { const l = text && G.voice.find(text); G.showSub(l ? { who: CAST[l[4]], text: l[5] || text, sub: true } : null); },
    cue(n, v = 1) { cues.push({ t, n, v }); },
    /** 16-bit stereo PCM at 44.1 kHz, base64. */
    sfx: (list, sec) => offline(sec, B => { for (const c of list) if (c.t < sec) playSfx(B, c.n, Math.max(0, c.t), c.v ?? 1); }),
    music: (key, sec, o = {}) => offline(sec, B => { const s = songFor(key, key, o.cat || 'action'), ev = arrange(o.notes ? sequence([[o.notes]], o.tempo || 2.5) : s.seq, { inst: s.inst, drums: s.drums, ...o }); const len = (o.notes ? sequence([[o.notes]], o.tempo || 2.5) : s.seq).len; for (let k = 0; k * len < sec; k++) for (const e of ev) if (k * len + e.t < sec) e.play(B, B.music, k * len + e.t + .01); }),
    ambience: (kind, sec) => offline(sec, B => ambience(B, kind, 0)),
  };
  window.__TRAILER__ = api;
}
