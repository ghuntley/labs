// Deterministic capture hook, loaded only with ?trailer=1.
// No wall clock, audio device or network: the caller advances frames by hand.
import { $, show, mode } from './ui.js';
import { rng } from '../core/rng.js';
import { packFor, clipId, plain } from '../core/voice.js';
import { voiceOf } from '../story/cast.js';
import { Abort } from '../core/script.js';
import { Synth } from './synth.js';
import { voiceBuses, envelope } from './voice.js';

const tick = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });

export async function install(app, { Script, CASES, CODEX, CHAPTERS, G }) {
  const st = app.stage, snd = app.sound, dir = app.dir;
  st.R.fixed = 1; app.stage.resize(innerWidth, innerHeight, 1);
  const style = document.createElement('style');
  style.textContent = '#hud *,#title *,#hud,#title{transition:none!important;animation:none!important} #bar,#talkbar,#more,#trial-skip,#peers,#hint{display:none!important}';
  document.head.append(style);
  snd.cues = []; snd.envs = {};
  Object.assign(app.prefs, { auto: false, text: 10, hints: false, captions: false });
  let clock = 0, g = null, pending = 0;
  const load = app.loading; app.loading = p => { pending++; const d = () => pending--; p.then(d, d); return load(p); };
  const settle = async () => { await tick(); while (pending) { await new Promise(r => setTimeout(r, 10)); await tick(); } await tick(); };
  // The clock only moves between loads, so a change of set cuts and fades in.
  const loadSet = st.load.bind(st);
  st.load = async (name, o = {}) => { const r = await loadSet(name, { ...o, cut: true }); if (r && !o.cut) { st.fade = 1; st.fadeIn(); } return r; };

  const clips = new Map();
  async function decode(ids) {
    const ctx = new OfflineAudioContext(1, 1, 48000);
    for (const id of ids) {
      if (clips.has(id)) continue;
      for (const p of app.voices.packs.values()) {
        const pk = p.ready, e = pk?.index[id]; if (!e) continue;
        const b = await ctx.decodeAudioData(pk.buf.slice(pk.base + e[0], pk.base + e[0] + e[1]));
        clips.set(id, b); snd.envs[id] = envelope(b); break;
      }
    }
  }
  const idOf = (who, text) => clipId(voiceOf(who), plain(text));

  const api = {
    app, get g() { return g; }, each: null,
    // Open a chapter's cast and voices. `body` is an async function(g) written like a chapter.
    async setup({ ch = 1, packs = [], seed = 7, hud = true, sheet } = {}) {
      if (g) g.dead = true;
      dir.cancel(); st.token++; st.clear(); st.waits = []; st.tweens = []; st.custom?.dispose?.(); st.custom = null;
      Math.random = rng(seed); st.t = 0; st.rig.t = 0; st.stop = st.slow = 0; st.flash = 0; st.rig.trauma = 0;
      app.auto = false; app.fast = false; app.chapter = ch; app.sheet = G.clone(sheet || G.sheetFor(ch));
      const C = CHAPTERS[ch - 1];
      g = app.script = new Script(app.sheet, dir, { cases: CASES, codex: CODEX, chapter: ch, who: C.who });
      dir.reset(C); $('chap').textContent = `${ch} · ${C.title}`; app.goal(''); app.caption(''); app.refreshHud();
      show('hud', hud); show('title', false); mode('scene');
      await app.voices.open(packFor(ch), ...packs.map(p => (typeof p === 'number' ? packFor(p) : p)));
      clock = 0; snd.clock = 0; snd.cues = []; snd.want = snd.wantBed = null; api.each = null;
      return api.state();
    },
    async scene(set, o = {}) { await dir.scene(set, { ...o, cut: true }); st.rig.snap(); st.fade = st.fadeTo = 0; snd.cues = []; },
    // Start a script; it advances as frames are stepped.
    async run(body) { const me = g; Promise.resolve().then(() => body(me, api)).catch(e => { if (!(e instanceof Abort)) { console.error(e); api.error = String(e); } }); await settle(); },
    async preload(lines) { await decode(lines.map(([w, t]) => idOf(w, t))); return lines.map(([w, t]) => app.voices.length(w, t)); },
    length: (who, text) => app.voices.length(who, text),
    async step(dt = 1 / 60, draw = true) {
      app.step(dt); clock += dt; api.each?.(clock, dt);
      await settle();
      if (draw) st.render();
    },
    async skip(sec, dt = 1 / 30) { for (let i = 0; i < Math.round(sec / dt); i++) await api.step(dt, false); },
    next() { const p = dir.pending; if (p) p.res(p.def); return settle(); },
    title(on = true) { show('title', on); show('hud', !on); document.body.dataset.screen = on ? 'title' : 'trailer'; },
    cues: () => snd.cues,
    // Renders a cue list ({t, name, k} | {t, voice, fx, end} | {t, score} | {t, bed}) to base64 16-bit stereo PCM.
    async mix(cues, sec, { rate = 48000, music = 0.5, sfx = 0.8, voice = 1.1, duck = 0.4 } = {}) {
      cues = cues.filter(c => c.t < sec).sort((a, b) => a.t - b.t);
      await decode(cues.filter(c => c.voice).map(c => c.voice));
      const c = new OfflineAudioContext(2, Math.ceil(sec * rate), rate), s = new Synth(c, c.destination);
      s.mus.gain.value = music; s.sfx.gain.value = sfx; s.amb.gain.value = sfx * 0.5;
      const out = c.createGain(); out.gain.value = voice; out.connect(c.destination);
      const buses = voiceBuses(c, out, s.verb.buffer);
      cues.forEach((q, i) => {
        s.at = q.t;
        if (q.name) s.play(q.name, q.k);
        else if ('bed' in q) s.bed(q.bed);
        else if ('score' in q && q.score) {
          const end = cues.slice(i + 1).find(n => 'score' in n)?.t ?? sec;
          s.bus = c.createGain(); s.bus.connect(s.duckG);
          s.bus.gain.setValueAtTime(0, q.t); s.bus.gain.linearRampToValueAtTime(q.k ?? 1, q.t + 0.4); s.bus.gain.setValueAtTime(q.k ?? 1, Math.max(q.t + 0.4, end - 0.3)); s.bus.gain.linearRampToValueAtTime(0, end + 0.4);
          for (let t = q.t, n = q.bar || 0; t < end; n++) t += s.bar(q.score, n, t);
          s.bus = null;
        } else if (q.voice && clips.has(q.voice)) {
          const b = clips.get(q.voice), src = c.createBufferSource(), gn = c.createGain(), end = Math.min(q.end ?? 1e9, q.t + b.duration);
          if (end <= q.t) return;
          src.buffer = b; src.connect(gn); gn.connect(buses[q.fx] || buses.dry);
          gn.gain.setValueAtTime(q.k ?? 1, q.t); gn.gain.setValueAtTime(q.k ?? 1, Math.max(q.t, end - 0.05)); gn.gain.linearRampToValueAtTime(0, end);
          src.start(q.t); src.stop(end + 0.01);
          s.vox.gain.setTargetAtTime(duck, Math.max(0, q.t - 0.1), 0.08); s.vox.gain.setTargetAtTime(1, end, 0.3);
        }
      });
      const b = await c.startRendering(), L = b.getChannelData(0), R = b.getChannelData(1), o = new Int16Array(L.length * 2);
      for (let i = 0; i < L.length; i++) { o[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; o[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
      const u = new Uint8Array(o.buffer); let str = ''; for (let i = 0; i < u.length; i += 16384) str += String.fromCharCode(...u.subarray(i, i + 16384));
      return btoa(str);
    },
    state: () => ({ t: +clock.toFixed(4), set: st.plate?.name || null, mode: document.body.dataset.mode, pending: dir.pending?.kind || null, phase: app.vk.active ? app.vk.ph : null,
      text: $('text').getAttribute('aria-label') || '', cam: st.R.cam.position.toArray().map(v => +v.toFixed(4)), fov: +st.R.cam.fov.toFixed(3), error: api.error }),
  };
  window.__TRAILER__ = api;
}
