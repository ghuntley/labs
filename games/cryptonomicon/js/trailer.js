// Deterministic capture hook, loaded only with ?trailer=1.
// No wall clock, audio device or network: the caller advances frames by hand.
import { Synth, Score, MOOD_NAMES } from './synth.js';
import { rng } from '../core/util.js';
import { settled } from './gfx/materials.js';
import { LocalDig } from '../core/games/dig.js';
import { lookFor } from '../core/cast.js';
import { Voice } from './voice.js';
import { packCues, speaker } from '../core/voice.js';
import { loadFaces } from './gfx/actors.js';
import { buildSet, layout } from './gfx/sets.js';

export async function installTrailer(api) {
  const { G, W, X } = api, V = a => new X.THREE.Vector3(...a);
  let cues = [], clock = 0, cam = null, follow = null;
  W.resize(innerWidth, innerHeight, 1, true); await loadFaces();
  const style = document.createElement('style');
  style.textContent = '*,*::before,*::after{transition:none!important;animation:none!important} #tr .row,#guide,#dpause,#dskip,#dhint,.deskpanel footer{display:none!important} body.clean #tags,body.clean #waypoint,body.clean #prompt{display:none!important}';
  document.head.append(style);
  await Promise.all(['20px Type', '700 20px Type', '20px Book', 'italic 20px Book', '500 20px Cond'].map(f => document.fonts.load(f).catch(() => {})));
  api.setSound({ play: (name, o = {}) => cues.push({ t: clock, name, ...o }), note: (voice, midi, dur) => cues.push({ t: clock, voice, midi, dur }), morse: code => cues.push({ t: clock, morse: code }), setMood() {}, setAmb() {}, apply() {}, engine() {} });

  const idle = async () => { while (G.busy) await new Promise(r => setTimeout(r, 20)); if (G.screen === 'error') throw new Error('stage failed'); await Promise.all([...W.actors].map(a => a.loaded)); await settled(); };
  const subject = () => G.m?.p || G.ex?.p || (G.m?.view === 'drive' ? { x: G.m.x, z: 0, y: G.view.alt + G.m.y, yaw: Math.PI } : { x: 0, z: 0, yaw: 0 });
  G.camHook = dt => {
    if (!cam) return;
    const s = subject(), y = s.y ?? W.h(s.x, s.z) + (G.view?.lift || G.ex?.lift || 0);
    let c = cam;
    if (typeof cam === 'function') c = cam(clock, s, T);
    if (c.rel) { // orbit around the subject: [angle from behind, distance, height]
      const k = Math.min(1, clock / (c.dur || 4)), L = (a, b) => a + (b - a) * k, [a0, d0, h0] = c.rel, [a1, d1, h1] = c.to || c.rel;
      if (!follow) follow = { x: s.x, y, z: s.z, yaw: c.yaw ?? s.yaw };
      const f = 1 - Math.exp(-dt * (c.lag || 6)); follow.x += (s.x - follow.x) * f; follow.y += (y - follow.y) * f; follow.z += (s.z - follow.z) * f;
      const a = follow.yaw + Math.PI + L(a0, a1), d = L(d0, d1);
      W.cpos.set(follow.x + Math.sin(a) * d, follow.y + L(h0, h1), follow.z + Math.cos(a) * d);
      W.cat.set(follow.x + (c.look?.[0] || 0), follow.y + (c.look?.[1] ?? 1.3), follow.z + (c.look?.[2] || 0));
    } else {
      const k = Math.min(1, clock / (c.dur || 4)), e = c.linear ? k : k * k * (3 - 2 * k);
      W.cpos.lerpVectors(V(c.from), V(c.to || c.from), e); W.cat.lerpVectors(V(c.at), V(c.at2 || c.at), e);
    }
    if (c.fov) W.fov = c.fov; W.talkFov = 0;
    W.R.fx.dof = c.dof || 0; W.R.fx.focus = c.focus || W.cpos.distanceTo(W.cat);
    W.clearCut(); W.R.focus.set(s.x, y, s.z);
    if (G.ex) { for (const a of G.ex.cast.values()) if (!W.set.swim && G.ex.shot?.cover) a.root.visible = true; G.ex.me.root.visible = !c.hide; if (G.ex.beacon && c.clean !== false) G.ex.beacon.visible = false; } if (G.view?.me) G.view.me.root.visible = !c.hide;
  };

  const T = {
    api, G, W, X, moods: MOOD_NAMES,
    get clock() { return clock; },
    find: (mode, kind, arg) => api.MISSIONS.find(m => m.mode === mode && (!kind || m.kind === kind) && (!arg || m.arg === arg))?.mid,
    // setup({ch, step}) | setup({op}) | setup({dig: true}) | setup({set, v, era})
    async setup({ ch, step = 0, op, dig, set, v = {}, era = 40, seed = 7, skip = 0, hud = false, clean = true, cam: c = null, gap = 0.4, god = true, attempt = 0, talk = false, walk = false, pilot = true } = {}) {
      Math.random = rng(seed); W.fx.r = rng(seed + 1); W.time = 10; W.R.time = 10;
      cam = null; follow = null; G.drive = G.script = null; G.pilot = false; cues = []; clock = 0;
      document.body.classList.toggle('nohud', !hud); document.body.classList.toggle('clean', clean);
      if (op !== undefined) { const d = api.MISSIONS[op]; api.playSingle(d); await idle(); if (attempt) { G.attempt = attempt; await api.startMission(d); await idle(); } }
      else if (dig) { await api.startDig(); G.m.src = new LocalDig(seed); G.m.round = -1; G.m.sync(); }
      else if (set) { api.teardown(); G.ch = null; api.setScreen('play'); api.setMode('none'); await W.setStage({ set, v, era, seed }); W.cut = true; W.place(V([0, 2, 10]), V([0, 2, 0]), 0); }
      else { await api.startChapter(ch, step); await idle(); }
      if (G.m) { G.m.o.god = god; G.m.o.autoGap = gap; G.pilot = pilot; }
      if (G.ex && talk) { G.ex.placeNear(); api.interact(); }
      if (G.ex && walk) G.ex.guide();
      cam = c; T.skip(skip); cues = []; clock = 0; follow = null;
      await Promise.all([...W.actors].map(a => a.loaded)); await settled();
      return T.state();
    },
    state: () => ({ mode: G.mode, view: G.m?.view, title: G.m?.title || G.ch?.title, status: G.m?.status, progress: G.m?.progress, at: { ...subject() } }),
    camera(c) { cam = c; follow = null; if (!c) W.fov = 0; },
    drive(fn) { G.drive = fn; },
    script(fn) { G.script = fn; },
    async actor(name, x, z, yaw = 0, era = 40) { const a = W.actor(lookFor(name, era), x, z, yaw); await a.loaded; return a; },
    skip(sec) { const r = W.R.render; W.R.render = () => {}; try { for (let i = 0; i < Math.round(sec * 60); i++) T.step(1 / 60); } finally { W.R.render = r; W.R.fresh = W.R.meter = true; } },
    step(dt = 1 / 60, speed = 1) { api.tick(dt * speed); clock += dt; return clock; },
    cues: () => cues.splice(0),
    // The recorded lines of a chapter (or 'barks'), and staging one in the open passage.
    lines: key => packCues(key),
    line(k, from = 0) {
      const s = G.ch.steps[G.step], c = packCues(G.ch.id).find(c => c.id === `${s.i}.${k}`); if (!c) return null;
      api.markLine(k); document.getElementById('twho').textContent = speaker(c.who); G.ex.speak(c.who === 'narr' || c.via ? '' : speaker(c.who), Object.assign(W.spoken(G.ch.id, c), { from })); return c;
    },
    // Have any actor perform a recorded line.
    say(a, key, id, from = 0) { const c = packCues(key).find(c => c.id === id); if (c) a.say(Object.assign(W.spoken(key, c), { from })); return c; },
    caption: c => api.subtitle(c),
    // collision, walkable area, marks, lights and openings of a set
    layout(spec) { if (!spec) return layout(W.set); const S = buildSet(spec), l = layout(S); S.dispose(); return l; },
    // Render a soundtrack offline. cues: [{t, name|voice|morse}], music: [{t, mood, bars, from, vol}] or a custom function.
    // lines: [{t, pack, id, vol}] mixes recorded speech over a ducked score.
    async audio(sec, { cues: list = [], music = [], lines = [], score = null, sfxVol = 0.8, musicVol = 0.7, voiceVol = 1.4, duck = 0.45, rate = 48000 } = {}) {
      const ctx = new OfflineAudioContext(2, Math.ceil(sec * rate), rate), comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.connect(ctx.destination);
      const syn = new Synth(ctx, comp), fx = ctx.createGain(), mu = ctx.createGain(); fx.gain.value = sfxVol; mu.gain.value = musicVol; fx.connect(comp); mu.connect(comp);
      const sc = new Score(syn, mu);
      if (lines.length) {
        const V = new Voice({ ctx }, { voice: 1 }), out = ctx.createGain(); out.gain.value = voiceVol; out.connect(comp);
        for (const l of lines) {
          const buf = await V.clip(l.pack, l.id); if (!buf) throw new Error(`no line ${l.pack}:${l.id}`);
          const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = buf; g.gain.value = l.vol ?? 1; src.connect(g).connect(out); src.start(l.t);
          mu.gain.setTargetAtTime(musicVol * duck, Math.max(0, l.t - 0.15), 0.08); mu.gain.setTargetAtTime(musicVol, l.t + buf.duration, 0.25);
        }
      }
      for (const m of music) { const g = ctx.createGain(); g.gain.value = m.vol ?? 1; g.connect(mu); let t = m.t; for (let i = 0; i < (m.bars || 1); i++) t += sc.play(m.mood, t, g, (m.from || 0) + i); if (m.end) { g.gain.setValueAtTime(m.vol ?? 1, m.end - 0.3); g.gain.linearRampToValueAtTime(0, m.end); } }
      score?.(syn, mu, fx);
      for (const c of list) {
        if (c.t < 0 || c.t > sec) continue;
        if (c.voice) syn.inst(c.voice, c.t, c.midi, c.dur || 0.3, 0.16, fx);
        else if (c.morse) { let t = c.t; for (const s of c.morse) { const d = s === '.' ? 0.07 : 0.21; syn.tone(t, 700, 0.01, { vol: 0.1, hold: d, dest: fx }); t += d + 0.07; } }
        else syn.sfx(c.name, c.t, fx, c);
      }
      const buf = await ctx.startRendering(), n = buf.length, out = new DataView(new ArrayBuffer(44 + n * 4)), L = buf.getChannelData(0), R = buf.getChannelData(1);
      const str = (o, s) => [...s].forEach((ch, i) => out.setUint8(o + i, ch.charCodeAt(0)));
      str(0, 'RIFF'); out.setUint32(4, 36 + n * 4, true); str(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 2, true); out.setUint32(24, rate, true); out.setUint32(28, rate * 4, true); out.setUint16(32, 4, true); out.setUint16(34, 16, true); str(36, 'data'); out.setUint32(40, n * 4, true);
      for (let i = 0; i < n; i++) { out.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true); out.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32767, true); }
      const u8 = new Uint8Array(out.buffer); let s = ''; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode(...u8.subarray(i, i + 32768));
      return btoa(s);
    },
  };
  window.__TRAILER__ = T;
}
