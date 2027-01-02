// Audio runtime: Web Audio mixer for dialogue, layered score, ambience and effects.
// Importable in node; nothing touches browser globals until attach() or loadChapter().
import { MIX } from './tuning.js';
import { BANK } from './bank.js';
import { decode } from './codec.js';
import { REVERBS, reverbFor, impulse, surfaceOf, IMPACT } from './space.js';
import { rule, ALIAS, SPOTS, CHAPTER_MUSIC, EMITTER_LOOPS, EMITTER_COVERED } from './catalog.js';
import { CAST } from '../core/vocab.js';

const ROOT = 'assets/audio/';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const dbg = d => 10 ** (d / 20);
const ALPHA = '0123456789abcdefghijklmnopqrstuv';
const LEVEL = {}; for (let i = 0; i < 32; i++) LEVEL[ALPHA[i]] = i / 31;
const STEPS = [0, 2, 3, 5, 7, 8, 10, 12];
const curve = v => v * v * 0.5 + v * 0.5;
const valid = p => Array.isArray(p) && p.length >= 3 && Number.isFinite(p[0] + p[1] + p[2]);
const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

export function createAudio(o = {}) {
  const assets = o.assets || null, capture = !!o.capture;
  const bank = o.bank || BANK;
  const url = p => (assets ? assets.url(ROOT + p) : new URL('../' + ROOT + p, import.meta.url).href);
  const get = p => fetch(url(p)).then(r => { if (!r.ok) throw new Error(`${r.status} ${p}`); return r; });
  const fetchBuf = p => (assets ? assets.buffer(ROOT + p) : get(p).then(r => r.arrayBuffer()));
  const fetchJson = p => (assets ? assets.json(ROOT + p) : get(p).then(r => r.json()));
  const drop = p => assets?.release?.(ROOT + p);
  const app = () => globalThis.__MX__ || null;
  const game = () => (o.game ? o.game() : app()?.g || null);

  let ctx = null, N = null, paused = false;
  const vol = { master: 0.9, music: 0.6, sfx: 0.85, voice: 1 };
  const bufs = new Map();   // path -> {buf, p, used}
  const packs = new Map();  // chapter -> {index, p}
  const decoders = {};
  let tick = 0;
  const L = { pos: [0, 0, 0], fwd: [0, 0, 1], ear: [0, 0, 0] };
  let voices = [], line = null, barks = [], tails = [];
  let mus = null, wantMusic = { id: 'none' }, level = 0.5, amb = null, wantAmb = { id: 'none' };
  let slow = 0, scale = 1, duckUntil = 0, hitDuck = 0, hitAt = 0, duckKey = '', inSlow = false, slowAt = 0, spotT = 5;
  let space = { name: 'room', wet: 0.2 }, spaceKey = '', conv = 0;
  const irs = {}, lastVar = {}, lastAt = {}, streak = {};
  let steps = new WeakMap(), seenStep = new WeakMap(), manualStepAt = -9, manualBullet = false, seenG = null, hooked = null, autoLevel = null;
  const loops = new Map(), beds = new Map();
  const stats = { played: 0, dropped: 0, missing: new Set(), errors: 0 };
  const now = () => (ctx ? ctx.currentTime : 0);

  // ------------------------------------------------------------ graph
  const gain = (v = 1, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const filt = (type, f, q = 0.7, g = 0, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = Math.min(f, ctx.sampleRate * 0.45); b.Q.value = q; b.gain.value = g; if (to) b.connect(to); return b; };
  const to = (param, v, tc = 0.05) => { const t = ctx.currentTime; param.cancelScheduledValues(t); param.setTargetAtTime(v, t, Math.max(0.002, tc)); };
  const chain = (...n) => { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); return n[0]; };
  const ambTrim = () => MIX.ambGain / MIX.sfxGain;

  function build(c, out) {
    ctx = c;
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = MIX.limiterThresholdDb; lim.knee.value = 3; lim.ratio.value = MIX.limiterRatio;
    lim.attack.value = MIX.limiterAttackSec; lim.release.value = MIX.limiterReleaseSec;
    lim.connect(out);
    const master = gain(1, lim), world = gain(1, master);
    const musicV = gain(1, master), sfxV = gain(1, world), voiceV = gain(1, world), ui = gain(1, master);
    const musicDuck = gain(1, musicV), musicEq = filt('peaking', MIX.duckEqHz, 0.8, 0, musicDuck), musicLp = filt('lowpass', 20000, 0, 0, musicEq);
    const sfxDuck = gain(1, sfxV), sfxLp = filt('lowpass', 20000, 0, 0, sfxDuck), sfxFix = gain(1, sfxDuck);
    const ambDuck = gain(ambTrim(), sfxV), ambLp = filt('lowpass', 20000, 0, 0, ambDuck);
    const verbOut = gain(MIX.reverbGain, sfxDuck), verbIn = filt('highpass', 160, 0);
    const verbs = [0, 1].map(() => { const cv = c.createConvolver(); cv.normalize = false; const g = gain(0, verbOut); chain(verbIn, cv, g); return { cv, g, name: '' }; });
    // Voice reverb follows the voice slider, so muting dialogue mutes its tail too.
    const voiceVerb = gain(1, verbIn), voiceIn = gain(1, voiceV), voiceSend = gain(MIX.voiceReverb, voiceVerb); voiceIn.connect(voiceSend);
    // Telephone band: steep band-pass, a presence peak, light saturation and hard compression.
    const shaper = c.createWaveShaper(), k = new Float32Array(1025);
    for (let i = 0; i < 1025; i++) { const x = i / 512 - 1; k[i] = Math.tanh(x * 2.4) / Math.tanh(2.4); }
    shaper.curve = k;
    const rc = c.createDynamicsCompressor(); rc.threshold.value = -28; rc.ratio.value = 6; rc.knee.value = 6; rc.attack.value = 0.004; rc.release.value = 0.12;
    const radio = chain(filt('highpass', MIX.radioLowHz, 0.5), filt('highpass', MIX.radioLowHz, 0.5), filt('lowpass', MIX.radioHighHz, 0.5), filt('lowpass', MIX.radioHighHz, 0.5),
      filt('peaking', 1600, 1.1, 6), rc, shaper, gain(MIX.radioGain, voiceV));
    const barkIn = gain(MIX.barkGain, voiceV); barkIn.connect(gain(MIX.voiceReverb * 1.5, voiceVerb));
    N = { master, world, musicV, sfxV, voiceV, ui, musicDuck, musicEq, musicLp, sfxDuck, sfxLp, sfxFix, ambDuck, ambLp, verbIn, verbOut, verbs, voiceIn, voiceSend, radio, barkIn, voiceVerb };
    applyVol(true); setSpace(space, true);
  }
  function applyVol(instant) {
    if (!N) return;
    const s = (p, v) => (instant ? (p.value = v) : to(p, v, 0.03));
    s(N.master.gain, curve(vol.master)); s(N.musicV.gain, curve(vol.music) * MIX.musicGain * (paused ? MIX.pauseMusicGain : 1));
    s(N.sfxV.gain, curve(vol.sfx) * MIX.sfxGain); s(N.ui.gain, curve(vol.sfx) * MIX.sfxGain); s(N.voiceV.gain, curve(vol.voice) * MIX.voiceGain); s(N.voiceVerb.gain, curve(vol.voice) * MIX.voiceGain);
  }
  function setSpace(s, instant) {
    space = s; if (!N) return;
    const prev = N.verbs[conv], tc = instant ? 0.005 : MIX.reverbSwapSec / 3;
    if (prev.name !== s.name) {
      conv ^= 1; const v = N.verbs[conv];
      if (v.name !== s.name) { v.cv.buffer = irs[s.name] ||= impulse(ctx, s.name); v.name = s.name; }
      to(prev.g.gain, 0, tc);
    }
    to(N.verbs[conv].g.gain, s.wet, tc);
    to(N.voiceSend.gain, MIX.voiceReverb * (s.name === 'outdoor' || s.name === 'open' ? 0.4 : 1), tc);
  }

  // ------------------------------------------------------------ loading
  // Decoding happens off the live context, so packs are ready before the first gesture.
  function decoder(rate) {
    const OC = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
    if (!OC) return ctx;
    if (!decoders[rate]) try { decoders[rate] = new OC(1, 1, rate); } catch { return ctx; }
    return decoders[rate];
  }
  const rateFor = p => (p.startsWith('voice/') ? MIX.voiceRateHz : p.startsWith('sfx/') ? MIX.sfxRateHz : MIX.musicRateHz);
  function load(path) {
    let e = bufs.get(path);
    if (e) { e.used = ++tick; return e.p; }
    const dc = !capture && decoder(rateFor(path));
    if (!dc) return Promise.resolve(null);
    e = { buf: null, used: ++tick }; bufs.set(path, e);
    e.p = Promise.resolve().then(() => fetchBuf(path)).then(b => decode(dc, b))
      .then(buf => { e.buf = buf; drop(path); return buf; })
      .catch(err => { stats.errors++; if (bufs.get(path) === e) bufs.delete(path); drop(path); console.warn('audio:', path, err?.message || err); return null; });
    return e.p;
  }
  const ready = path => { const e = bufs.get(path); if (!e?.buf) return null; e.used = ++tick; return e.buf; };
  function trimCache(prefix, keep) {
    const list = [...bufs].filter(([k, e]) => k.startsWith(prefix) && e.buf).sort((a, b) => b[1].used - a[1].used);
    for (const [k] of list.slice(keep)) if (k !== mus?.path && k !== amb?.path) bufs.delete(k);
  }
  const vpath = ch => `voice/${ch}.ogg`;
  function loadPack(ch) {
    if (!bank.voice[ch]) return Promise.resolve(null);
    let P = packs.get(ch);
    if (!P) {
      P = { index: null }; packs.set(ch, P);
      P.p = Promise.resolve().then(() => fetchJson(`voice/${ch}.json`)).then(ix => (P.index = ix))
        .catch(err => { stats.errors++; packs.delete(ch); console.warn('audio:', err?.message || err); return null; });
    }
    return Promise.all([P.p, load(vpath(ch))]).then(r => r[0]);
  }
  function find(ch, id) {
    let ix = packs.get(ch)?.index, e = ix?.lines[id];
    if (e) return { ch, e, ix };
    ix = packs.get('barks')?.index; e = ix?.lines[id];
    return e ? { ch: 'barks', e, ix } : null;
  }

  // ------------------------------------------------------------ spatial
  function listen(pos, fwd, g) {
    L.pos = pos; if (fwd) L.fwd = fwd;
    // In follow view the ear sits between camera and hero, so the hero's own sounds stay full.
    const p = g?.player?.pos;
    if (valid(p) && g.cam?.mode === 'follow' && !g.cine) { const k = MIX.earToHero; L.ear = [pos[0] + (p[0] - pos[0]) * k, pos[1] + (p[1] + 1.5 - pos[1]) * k, pos[2] + (p[2] - pos[2]) * k]; }
    else L.ear = pos;
  }
  function place(pos, R = {}) {
    const far = R.far || 1;
    const d = Math.hypot(pos[0] - L.ear[0], pos[1] - L.ear[1], pos[2] - L.ear[2]);
    const dx = pos[0] - L.pos[0], dz = pos[2] - L.pos[2];
    const fl = Math.hypot(L.fwd[0], L.fwd[2]) || 1, fx = L.fwd[0] / fl, fz = L.fwd[2] / fl;
    const h = Math.hypot(dx, dz) || 1, side = (dx * -fz + dz * fx) / h, front = (dx * fx + dz * fz) / h;
    const ref = MIX.refDistM * far, max = MIX.maxDistM * far;
    let g = d <= ref ? 1 : ref / (ref + MIX.rolloff * (d - ref));
    g = Math.max(R.floor || 0, g * clamp(1 - (d - max * 0.7) / (max * 0.3), 0, 1));
    const near = clamp(h / 2, 0, 1);
    const air = 20000 * (MIX.airAbsorbHz / 20000) ** clamp((d - ref) / (max - ref), 0, 1);
    const cut = Math.min(air, front < 0 ? 20000 + (MIX.behindCutHz - 20000) * -front * near : 20000);
    return { g, pan: side * MIX.panWidth * near, cut, d };
  }
  function panner(v, dest) {
    if (!ctx.createStereoPanner) return dest;
    const p = ctx.createStereoPanner(); p.pan.value = clamp(v, -1, 1); p.connect(dest); return p;
  }

  // ------------------------------------------------------------ effects
  function actorAt(pos) {
    const g = game(); if (!g?.actors || !valid(pos)) return null;
    let best = null, bd = 0.6;
    for (const a of g.actors.values()) { const d = Math.hypot(a.pos[0] - pos[0], a.pos[2] - pos[2]); if (d < bd) { bd = d; best = a; } }
    return best;
  }
  function resolve(name, p) {
    name = ALIAS[name] || name;
    // Combat voices the arc rifle as a zap plus a quick, quiet EMP.
    if (name === 'emp' && p.rate > 1.25 && p.vol <= 0.5 && bank.sfx.lightning_rifle) return ['lightning_rifle', 'lightning_rifle'];
    if (name === 'impact') name = IMPACT[p.surface] || IMPACT[surfaceOf(p.surface)] || 'impact_concrete';
    if (name === 'step' || name === 'step_run' || name === 'land') {
      const g = game();
      let m = p.surface;
      if (!m && g?.world && valid(p.pos)) m = g.world.ground?.(p.pos[0], p.pos[1] + 0.2, p.pos[2])?.mat;
      m ||= g?.setDef?.floorMat;
      let s = surfaceOf(m);
      if (s === 'concrete' && (g?.setDef?.env?.wet > 0.4 || /wet/.test(m || '') || wantAmb.id === 'rain' || wantAmb.id === 'storm')) s = 'wet';
      if (bank.sfx[`${name}_${s}`]) return [`${name}_${s}`, name];
      if (name === 'step_run' && bank.sfx[`step_${s}`]) return [`step_${s}`, name];
    }
    if (name === 'grunt' || name === 'hurt') {
      const who = p.who || actorAt(p.pos)?.cast;
      if ((p.female || CAST[who]?.[2] === 'f') && bank.sfx[name + '_f']) return [name + '_f', name];
    }
    return [name, name];
  }
  function kill(v, fade = MIX.stealFadeSec) {
    if (!v || v.dead) return; v.dead = true;
    const t = ctx.currentTime; v.g.gain.cancelScheduledValues(t); v.g.gain.setValueAtTime(v.g.gain.value, t); v.g.gain.linearRampToValueAtTime(0, t + fade);
    try { v.src.stop(t + fade + 0.02); } catch { /* already stopped */ }
  }
  const slowRate = () => 1 - (1 - MIX.slowPitchFloor) * slow;
  const live = () => (voices = voices.filter(v => !v.dead));

  function play(name, p = {}, auto = false) {
    if (!name) return null;
    const [id, base] = resolve(name, p), vars = bank.sfx[id];
    if (!vars) { stats.missing.add(name); return null; }
    if (!ctx) return null;
    const R = rule(base), t = ctx.currentTime;
    if (paused && !R.ui) return null;
    if (!auto) {
      if (base === 'step' || base === 'step_run') manualStepAt = t;
      if (base === 'bullet_slow') manualBullet = true;
    }
    const file = bank.files[vars[0][0]], buf = ready(file);
    if (!buf) { load(file); return null; }
    if (!p.loop && t - (lastAt[id] ?? -1) < (R.gap ?? MIX.retriggerSec)) { stats.dropped++; return null; }
    const sp = valid(p.pos) && !R.ui ? place(p.pos, R) : null;
    if (sp && sp.g < 0.01 && !p.loop) return null;
    live();
    if (R.cuts) for (const v of voices) if (R.cuts.includes(v.base)) kill(v, 0.06);
    if (!p.loop) {
      const same = voices.filter(v => !v.dead && v.base === base && !v.loop);
      if (same.length >= (R.n || MIX.maxPerSound)) kill(same[0], R.n === 1 ? 0.12 : MIX.stealFadeSec);
      else if (voices.length >= MIX.maxVoices) {
        let w = null; for (const v of voices) if (!v.loop && (!w || v.p < w.p || (v.p === w.p && v.amp < w.amp))) w = v;
        if (w && w.p > R.p) { stats.dropped++; return null; }
        kill(w);
      }
      lastAt[id] = t;
    }
    let i = Number.isInteger(p.variant) ? Math.abs(p.variant) % vars.length : Math.floor(Math.random() * vars.length);
    if (p.variant == null && vars.length > 1 && i === lastVar[id]) i = (i + 1) % vars.length;
    lastVar[id] = i;
    const [, start, dur] = vars[i];
    const jit = R.j ?? MIX.pitchJitter;
    let rate = clamp(num(p.rate, 1), 0.25, 4) * (jit ? 1 + (Math.random() * 2 - 1) * jit : 1);
    if (id !== base && base === 'step_run' && !id.startsWith('step_run')) rate *= 1.06;
    if (R.streak || p.streak) {
      const s = streak[id] ||= { n: -1, t: -9 }; s.n = t - s.t < MIX.streakResetSec ? Math.min(MIX.streakMaxSteps, s.n + 1) : 0; s.t = t;
      rate *= 2 ** (STEPS[s.n] / 24);
    }
    if (base === 'lightning_rifle' && name === 'emp') { p = { ...p, vol: 0.9 }; rate /= 1.4; }
    const trim = R.g * clamp(num(p.vol, 1), 0, 4) * (jit ? dbg((Math.random() * 2 - 1) * MIX.gainJitterDb) : 1);
    const amp = trim * (sp ? sp.g : 1);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const bend = !R.ui && !R.fix;
    src.playbackRate.value = rate * (bend ? slowRate() : 1);
    const dest = R.ui ? N.ui : p.amb ? N.ambLp : R.fix ? N.sfxFix : N.sfxLp;
    let out = dest, pn = null;
    if (R.sweep) {
      out = panner(0, dest);
      if (out.pan) { const s = (sp && Math.abs(sp.pan) > 0.1 ? Math.sign(sp.pan) : Math.random() < 0.5 ? -1 : 1) * 0.85; out.pan.setValueAtTime(-s * 0.2, t); out.pan.linearRampToValueAtTime(s, t + dur * 0.7); }
    } else if (sp) { out = pn = panner(sp.pan, dest); if (sp.cut < 16000 && !p.loop) out = filt('lowpass', sp.cut, 0, 0, out); }
    else if (p.pan) out = panner(p.pan, dest);
    const g = gain(p.loop ? 0 : amp, out); src.connect(g);
    let send = null;
    if (!R.ui && R.r > 0) { send = gain(R.r * (sp ? 0.7 + clamp(sp.d / 30, 0, 1.5) : 0.6), N.verbIn); g.connect(send); }
    const at = t + clamp(num(p.delay, 0), 0, 10);
    if (p.loop) { src.loop = true; src.loopStart = start; src.loopEnd = start + dur; src.start(at, start + (p.scatter ? Math.random() * dur : 0)); g.gain.setTargetAtTime(amp, at, 0.1); }
    else src.start(at, start, dur);
    const v = { src, g, pn, base, id, p: R.p, amp, trim, rate, bend, loop: !!p.loop, pos: sp ? p.pos : null, R };
    src.onended = () => { v.dead = true; g.disconnect(); send?.disconnect(); };
    voices.push(v); stats.played++;
    if (R.duck && amp > 0.3) { hitDuck = Math.max(hitDuck, R.duck * Math.min(1, amp)); hitAt = t; duck(); }
    return v;
  }

  function duck() {
    if (!N) return;
    const t = now();
    hitDuck = Math.max(0, hitDuck - (t - hitAt) / MIX.hitDuckSec); hitAt = t;
    const talking = (line?.v && !line.v.done) || t < duckUntil;
    const bark = !talking && barks.some(b => !b.done);
    const dk = talking ? 1 : bark ? 0.4 : 0, key = `${dk}/${Math.round(hitDuck * 8)}`;
    if (key === duckKey) return;
    const rising = dk > (duck.k || 0) || hitDuck > (duck.h || 0);
    const tc = rising ? MIX.duckAttackSec / 2.5 : MIX.duckReleaseSec / 3;
    duckKey = key; duck.k = dk; duck.h = hitDuck;
    to(N.musicDuck.gain, dbg(Math.min(dk * MIX.duckMusicDb, hitDuck * MIX.hitDuckDb)), tc);
    to(N.musicEq.gain, dk * MIX.duckEqDb, tc);
    to(N.ambDuck.gain, ambTrim() * dbg(dk * MIX.duckAmbDb), tc);
    to(N.sfxDuck.gain, dbg(dk * MIX.duckSfxDb), tc);
  }

  // ------------------------------------------------------------ music
  const layerMix = v => { const u = clamp((v - MIX.layerLow) / (MIX.layerHigh - MIX.layerLow), 0, 1); return u * u * (3 - 2 * u); };
  const layerGain = (M, i, mix) => (i ? mix : M.layers.length > 1 ? 1 - (M.thin ?? 0.2) * mix : 1);
  const effLevel = () => (autoLevel == null ? level : Math.max(level, autoLevel));
  function fadeOut(g, fade) { const t = ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + Math.max(0.02, fade)); }
  function fadeIn(g, v, t, fade) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + Math.max(0.02, fade)); }

  function startMusic(id, p) {
    const M = bank.music[id]; if (!M) return;
    const path = `music/${id}.ogg`, fade = Math.max(0, num(p.fade, M.fade ?? MIX.musicFadeSec));
    if (mus && !ready(path)) stopMusic(Math.max(fade, 1.5));   // never hold the old cue over a new scene
    load(path).then(buf => {
      if (!buf || !ctx || wantMusic.id !== id || mus?.id === id) return;
      const t = ctx.currentTime + 0.02, mix = layerMix(effLevel());
      stopMusic(fade);
      const out = gain(0, N.musicLp); fadeIn(out, (M.gain ?? 1) * num(p.vol, 1), t, M.once ? Math.min(fade, 0.3) : fade);
      const off = clamp(num(p.offset, 0), 0, 1e6) % M.len;
      const layers = M.layers.map((s0, i) => {
        const s = ctx.createBufferSource(), g = gain(layerGain(M, i, mix), out); s.buffer = buf; s.connect(g);
        if (M.once) s.start(t, s0 + off, M.len - off);
        else { s.loop = true; s.loopStart = s0; s.loopEnd = s0 + M.len; s.start(t, s0 + off); }
        return { s, g };
      });
      mus = { id, M, path, out, layers, t0: t - off, mix, at: 0 };
      trimCache('music/', MIX.musicCacheCount);
    });
  }
  function stopMusic(fade = MIX.musicFadeSec) {
    if (!mus) return; const m = mus; mus = null;
    fadeOut(m.out, fade);
    for (const l of m.layers) l.s.stop(ctx.currentTime + fade + 0.1);
  }
  function applyLevel() {
    if (!mus || mus.layers.length < 2) return;
    const mix = layerMix(effLevel()), t = ctx.currentTime;
    if (Math.abs(mix - mus.mix) < 0.03 && !(mix !== mus.mix && (mix === 0 || mix === 1))) return;
    let at = t;
    if (MIX.layerQuantize && mus.M.bar) {
      const b = mus.M.bar / 2, w = b - (Math.max(0, t - mus.t0) % b);
      if (w < MIX.layerMaxWaitSec) at = t + w;
    }
    // A ramp already waiting for the beat is retargeted on the same beat.
    if (mus.at > t) at = mus.at;
    mus.mix = mix; mus.at = at;
    mus.layers.forEach((l, i) => {
      const q = l.g.gain; q.cancelScheduledValues(t); q.setValueAtTime(q.value, t);
      q.setTargetAtTime(layerGain(mus.M, i, mix), at, MIX.layerFadeSec / 3);
    });
  }

  // ------------------------------------------------------------ ambience
  function startAmb(id, p) {
    const M = bank.amb[id]; if (!M) return;
    const path = `amb/${id}.ogg`, fade = Math.max(0, num(p.fade, MIX.ambFadeSec));
    if (amb && !ready(path)) stopAmb(fade);
    load(path).then(buf => {
      if (!buf || !ctx || wantAmb.id !== id || amb?.id === id) return;
      const t = ctx.currentTime + 0.02;
      stopAmb(fade);
      const g = gain(0, N.ambLp), s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = M.off; s.loopEnd = M.off + M.len; s.connect(g);
      s.playbackRate.value = 1 - (1 - slowRate()) * 0.6;
      fadeIn(g, (M.gain ?? 1) * num(p.vol, 1), t, fade);
      s.start(t, M.off + Math.random() * M.len);
      amb = { id, path, g, s }; spotT = 2 + Math.random() * 4;
      trimCache('amb/', 3);
    });
  }
  function stopAmb(fade = MIX.ambFadeSec) {
    if (!amb) return; const a = amb; amb = null;
    fadeOut(a.g, fade); a.s.stop(ctx.currentTime + fade + 0.1);
  }

  // ------------------------------------------------------------ dialogue
  function speak(f, l, offset, dest, amp = 1, pan = 0) {
    const buf = ready(vpath(f.ch)); if (!buf) return null;
    const [start, dur] = f.e; if (offset >= dur - 0.05) return null;
    const src = ctx.createBufferSource(); src.buffer = buf;
    const g = gain(amp, pan ? panner(pan, dest) : dest); src.connect(g);
    const t = ctx.currentTime;
    if (offset > 0) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + 0.02); }
    src.start(t, start + offset, dur - offset);
    const v = { src, g, l, f, t0: t - offset, dur, amp, done: false };
    src.onended = () => { v.done = true; g.disconnect(); if (line?.v === v) duckUntil = now() + MIX.duckHoldSec; duck(); };
    return v;
  }
  function hush(v, fade = MIX.voiceFadeSec) {
    if (!v || v.done) return; v.done = true;
    if (!v.src) return;
    fadeOut(v.g, fade);
    try { v.src.stop(ctx.currentTime + fade + 0.02); } catch { /* done */ }
  }
  const elapsed = v => (v.held != null ? v.held : ctx.currentTime - v.t0);
  // A line that ran its course in simulation time may finish its last syllable.
  function release(v, l) {
    if (!v || v.done) return;
    if (l && v.src && l.t >= v.dur - 0.05 && v.dur - elapsed(v) < MIX.voiceTailGraceSec) { tails = tails.filter(x => !x.done); tails.push(v); }
    else hush(v);
  }
  function beginLine() {
    if (!line || line.v || !ctx || paused) return;
    const l = line.l, off = (l.t || 0) > 0.2 ? l.t : 0;
    const a = l.actorRef, pan = valid(a?.pos) && !l.radio ? place(a.pos).pan * MIX.voicePan : 0;
    line.v = speak(line.f, l, off, l.radio ? N.radio : N.voiceIn, 1, pan);
    if (line.v) { if (l.radio && !off) play('radio_click', { vol: 0.6 }, true); duck(); }
  }
  function envAt(f, t) {
    const s = f.e[2], x = Math.max(0, t + MIX.mouthLeadSec) * (f.ix.hz || 30), i = Math.floor(x);
    if (i >= s.length) return 0;
    const a = LEVEL[s[i]] || 0, b = LEVEL[s[i + 1]] || 0;
    return a + (b - a) * (x - i);
  }
  function visAt(f, t) {
    const s = f.e[3]; if (!s) return null;
    return s[Math.floor(Math.max(0, t + MIX.mouthLeadSec) * (f.ix.hz || 30) / 2)] || 'sil';
  }
  const lineTime = (l, v) => (v ? (v.done ? 1e9 : elapsed(v)) : l.t || 0);
  function lip(l, f, v) {
    const t = lineTime(l, v), m = envAt(f, t), s = visAt(f, t);
    if (s && l && typeof l === 'object') l.viseme = s === '-' ? 'sil' : s;
    return m;
  }

  // ------------------------------------------------------------ per-frame
  function footstep(a, pos, speed) {
    const g = seenG; if (!g || !a || !MIX.autoSteps || !ctx || paused || a.visible === false) return;
    if (now() - manualStepAt < MIX.manualStepHoldSec && a === g.player) return;
    if (Math.hypot(pos[0] - L.ear[0], pos[2] - L.ear[2]) > MIX.stepRangeM) return;
    const run = speed > MIX.runSpeed;
    const v = (a === g.player ? MIX.stepGain : MIX.otherStepGain) * (a.crouch ? 0.4 : 1) * clamp(0.6 + speed * 0.15, 0.6, 1.3);
    play(run ? 'step_run' : 'step', { pos, surface: a.surface, vol: v }, true);
  }
  function foley(g, dt) {
    if (!g?.actors || dt <= 0) return;
    const an = app()?.V?.anim;
    if (an && an !== hooked && 'onStep' in an && !an.onStep) {
      hooked = an;
      an.onStep = (a, side, pos, speed) => { if (a && speed > 0.5 && valid(pos)) { seenStep.set(a, now()); footstep(a, pos, speed); } };
    }
    // Actors the animator is not stepping get steps by distance covered.
    if (MIX.autoSteps) for (const a of g.actors.values()) {
      if (!a.visible || a.mode !== 'ground' || a.grounded === false || !(a.speed > 0.5) || a.alive === false) continue;
      if (now() - (seenStep.get(a) ?? -9) < 1.2) continue;
      const stride = (a.speed > MIX.runSpeed ? MIX.runStrideM : MIX.stepStrideM) * (0.85 + a.speed * 0.06) * (hooked ? 1.6 : 1);
      let d = (steps.get(a) ?? stride * 0.6) + a.speed * dt * (a.timeScale || 1);
      if (d >= stride) { d = 0; footstep(a, a.pos, a.speed); }
      steps.set(a, d);
    }
    if (MIX.autoSlowBullets && !manualBullet && scale < 0.5 && now() - (lastAt.bullet_slow ?? -9) > MIX.slowBulletGapSec) {
      const bs = g.combat?.bullets, c = g.player?.pos || L.pos;
      if (bs?.length) for (const b of bs) {
        if (b.frozen || b.dropped || b.rest || !valid(b.pos) || steps.has(b)) continue;
        if (Math.hypot(b.pos[0] - c[0], b.pos[2] - c[2]) < 6) { steps.set(b, 1); play('bullet_slow', { vol: 0.8, pos: b.pos }, true); break; }
      }
    }
  }
  function follow(v, pos) {
    if (!v || v.dead || !valid(pos)) return;
    const sp = place(pos, v.R); v.amp = v.trim * sp.g;
    v.g.gain.setTargetAtTime(v.amp, ctx.currentTime, 0.08);
    v.pn?.pan?.setTargetAtTime(clamp(sp.pan, -1, 1), ctx.currentTime, 0.08);
  }
  function emitters(g) {
    const E = g?.emitters;
    for (const [id, v] of beds) if (!E?.has(id)) { kill(v, 0.6); beds.delete(id); }
    if (!E || !MIX.emitterLoops) return;
    for (const [id, e] of E) {
      const n = EMITTER_LOOPS[e.name]; if (!n || !bank.sfx[n]) continue;
      const covered = EMITTER_COVERED[e.name]?.includes(wantAmb.id);
      let v = beds.get(id);
      if (covered) { if (v) { kill(v, 0.8); beds.delete(id); } continue; }
      if (!v && beds.size < 4) {
        const sc = clamp(num(e.o.scale, 1), 0.5, 8);
        v = play(n, { loop: true, scatter: true, pos: e.o.pos, vol: clamp(num(e.o.intensity, 1), 0, 1.5) * (0.8 + 0.1 * sc) }, true);
        if (v) { v.R = { ...v.R, far: v.R.far * Math.sqrt(sc) * 1.3 }; beds.set(id, v); }
      }
      if (v) follow(v, e.o.pos);
    }
  }
  function setSlow(s) {
    slow = s; const r = slowRate(), t = ctx.currentTime;
    for (const v of voices) if (v.bend && !v.dead) v.src.playbackRate.setTargetAtTime(v.rate * r, t, 0.02);
    if (amb) amb.s.playbackRate.setTargetAtTime(1 - (1 - r) * 0.6, t, 0.03);
    const cut = Math.min(ctx.sampleRate * 0.45, 20000 * (MIX.slowCutHz / 20000) ** slow);
    N.sfxLp.frequency.setTargetAtTime(cut, t, 0.02); N.ambLp.frequency.setTargetAtTime(cut, t, 0.02);
    N.musicLp.frequency.setTargetAtTime(Math.min(ctx.sampleRate * 0.45, 20000 * (MIX.slowMusicCutHz / 20000) ** slow), t, 0.05);
  }
  function stopLoops() { for (const v of loops.values()) kill(v, 0.2); loops.clear(); for (const v of beds.values()) kill(v, 0.3); beds.clear(); }

  const A = {
    attach(c, master) {
      if (ctx || !c) return;
      build(c, master || c.destination);
      for (const f of bank.files) load(f);
      for (const ch of packs.keys()) load(vpath(ch));
      if (wantMusic.id !== 'none') startMusic(wantMusic.id, wantMusic);
      if (wantAmb.id !== 'none') startAmb(wantAmb.id, wantAmb);
      beginLine();
    },
    setVolumes(v = {}) { for (const k in vol) if (Number.isFinite(v?.[k])) vol[k] = clamp(v[k], 0, 1); applyVol(); },
    async loadChapter(id) {
      const jobs = [loadPack('barks')];
      if (id !== 'barks') jobs.push(loadPack(id));
      if (!capture) {
        for (const f of bank.files) jobs.push(load(f));
        const cues = (CHAPTER_MUSIC[id] || []).filter(m => bank.music[m]);
        if (cues[0]) jobs.push(load(`music/${cues[0]}.ogg`));
        for (const m of cues.slice(1)) assets?.prefetch?.(ROOT + `music/${m}.ogg`);
      }
      // Audio must never hold up the game for long; late arrivals join in.
      let timer;
      const cap = new Promise(r => { timer = setTimeout(r, MIX.loadCapSec * 1000); });
      await Promise.race([Promise.all(jobs), cap]);
      clearTimeout(timer);
    },
    unloadChapter(id) {
      if (!id || id === 'barks') return;
      if (line?.f.ch === id) { hush(line.v); line = null; }
      packs.delete(id); bufs.delete(vpath(id)); drop(`voice/${id}.json`);
    },
    voiceDur(ch, id) { const f = find(ch, id); return f ? f.e[1] : 0; },
    mouth(l) {
      if (!l) return null;
      if (line && line.l === l) return lip(l, line.f, line.v);
      const f = find(l.chapter || game()?.chapter?.id, l.id);
      return f ? lip(l, f, barks.find(b => b.l === l)) : null;
    },
    // Mouth shape of a line right now: A E I O U M F or 'sil'. Also written to line.viseme.
    viseme(l) {
      l ||= line?.l; if (!l) return 'sil';
      const f = line?.l === l ? line.f : find(l.chapter || game()?.chapter?.id, l.id); if (!f) return 'sil';
      const s = visAt(f, lineTime(l, line?.l === l ? line.v : barks.find(b => b.l === l)));
      return !s || s === '-' ? 'sil' : s;
    },
    say(ch, l) {
      if (!l) return;
      if (typeof l === 'string') l = { id: l, t: 0 };
      const f = find(ch, l.id);
      if (ch === 'barks' || l.bark) { A.bark(l, f); return; }
      if (line) hush(line.v);
      for (const b of barks) hush(b, 0.15);
      barks = [];
      line = f ? { l, f, v: null } : null;
      if (game()?.quick) return;
      beginLine();
    },
    // Combat chatter on its own channel. Never interrupts story dialogue.
    bark(l, f) {
      if (typeof l === 'string') l = { id: l, t: 0 };
      if (!l) return false;
      f ||= find('barks', l.id);
      if (!f) { if (!packs.has('barks')) loadPack('barks'); return false; }
      if (!ctx || paused) return false;
      barks = barks.filter(b => !b.done);
      while (barks.length >= MIX.maxBarks) hush(barks.shift(), 0.08);
      const pos = l.actorRef?.pos || l.pos, sp = valid(pos) && !l.radio ? place(pos, { far: 3, floor: 0.5 }) : null;
      const v = speak(f, l, 0, l.radio ? N.radio : N.barkIn, (sp ? sp.g : 1) * (line ? 0.5 : 1), sp ? sp.pan * 0.7 : 0);
      if (v) { barks.push(v); duck(); }
      return !!v;
    },
    stopVoice(l) {
      if (l) {
        const i = barks.findIndex(b => b.l === l);
        if (i >= 0) { release(barks[i], l); barks.splice(i, 1); duck(); return; }
        if (l.bark || l.chapter === 'barks') return;
      } else { for (const b of barks) hush(b); for (const v of tails) hush(v); barks = []; tails = []; }
      if (!line || (l && l !== line.l)) return;
      const v = line.v;
      release(v, l);
      if (v && l?.radio && l.t >= v.dur - 0.05) play('radio_click', { vol: 0.4, rate: 0.8 }, true);
      if (v) duckUntil = now() + MIX.duckHoldSec;
      line = null; duck();
    },
    // p: {pos, vol, rate, surface, variant, delay, who, loop, id, stop}
    sfx(name, p = {}) {
      p = p || {};
      const key = p.id ?? name;
      if (p.stop) { kill(loops.get(key), num(p.fade, 0.25)); loops.delete(key); if (p.id == null) for (const v of voices) if (v.base === (ALIAS[name] || name)) kill(v, num(p.fade, 0.25)); return; }
      if (p.loop) {
        const old = loops.get(key);
        if (old && !old.dead) { if (valid(p.pos)) old.pos = p.pos; if (p.vol != null) { old.trim = old.R.g * num(p.vol, 1); if (!old.pos) to(old.g.gain, old.trim, 0.08); } if (p.rate != null) { old.rate = clamp(num(p.rate, 1), 0.25, 4); to(old.src.playbackRate, old.rate * (old.bend ? slowRate() : 1), 0.08); } return old.h; }
        const v = play(name, p); if (!v) return { stop() {}, set() {} };
        v.h = { stop: fade => A.sfx(name, { id: key, stop: true, fade }), set: q => A.sfx(name, { ...q, id: key, loop: true }) };
        loops.set(key, v); return v.h;
      }
      play(name, p);
    },
    music(id, p = {}) {
      id = id || 'none'; p = p || {};
      if (Number.isFinite(p.level)) level = clamp(p.level, 0, 1);
      wantMusic = { ...p, id };
      if (id !== 'none' && !bank.music[id]) stats.missing.add('music:' + id);
      if (!ctx) { if (bank.music[id]) load(`music/${id}.ogg`); return; }
      if (!bank.music[id]) return stopMusic(Math.max(0, num(p.fade, MIX.musicFadeSec)));
      if (mus?.id === id) return applyLevel();
      startMusic(id, p);
    },
    intensity(v) { if (!Number.isFinite(v)) return; level = clamp(v, 0, 1); applyLevel(); },
    ambience(id, p = {}) {
      id = id || 'none'; p = p || {}; wantAmb = { ...p, id };
      if (spaceKey !== 'manual') spaceKey = '';
      if (id !== 'none' && !bank.amb[id]) stats.missing.add('amb:' + id);
      if (!ctx) { if (bank.amb[id]) load(`amb/${id}.ogg`); return; }
      if (!bank.amb[id]) return stopAmb(Math.max(0, num(p.fade, MIX.ambFadeSec)));
      if (amb?.id !== id) startAmb(id, p);
    },
    // Override the room: a preset name, a 0..1 amount, {preset, wet}, or null to follow the set again.
    reverb(r) {
      if (r == null) { spaceKey = ''; return; }
      setSpace(reverbFor({ env: { reverb: r } }, wantAmb.id)); spaceKey = 'manual';
    },
    update(dt, listener, state = {}) {
      dt = clamp(num(dt, 0), 0, 0.25);
      const g = state?.g || game();
      if (g !== seenG) { seenG = g; steps = new WeakMap(); seenStep = new WeakMap(); manualBullet = false; spaceKey = ''; autoLevel = null; if (ctx) stopLoops(); }
      if (valid(listener?.pos)) listen(listener.pos, listener.fwd, g);
      scale = clamp(num(state?.scale, 1), 0, 1.5);
      if (g && g.state && g.state !== 'play' && g.state !== 'idle') scale = 1;
      if (!ctx) { if (g?.line) A.mouth(g.line); return; }
      if (paused) return;
      const t = ctx.currentTime;
      if (spaceKey !== 'manual') {
        const k = `${g?.setId}/${g?.variant}/${wantAmb.id}/${g?.lookId}`;
        if (k !== spaceKey) { spaceKey = k; setSpace(reverbFor(g?.setDef, wantAmb.id !== 'none' ? wantAmb.id : g?.ambId, g?.lookId)); }
      }
      // slow motion
      const target = scale < MIX.slowMinScale ? clamp((1 - scale) / 0.8, 0, 1) : 0;
      if (MIX.autoSlowCues) {
        const goal = g?.state === 'play' || !g ? num(g?.scaleTarget, scale) : 1;
        const left = g?.slowT > 0 ? g.slowT : g?.combat?.slowmo?.left || 0, brief = left > 0 && left < MIX.slowCueMinSec;
        if (!inSlow && goal < 0.6 && !brief) { inSlow = true; slowAt = t; if (t - (lastAt.slow_in ?? -9) > MIX.slowCueGapSec) play('slow_in', { vol: 0.6 }, true); }
        else if (inSlow && goal > 0.9) { inSlow = false; if (t - slowAt > MIX.slowCueMinSec && t - (lastAt.slow_out ?? -9) > MIX.slowCueGapSec) play('slow_out', { vol: 0.5 }, true); }
      }
      if (slow !== target) { const ns = slow + (target - slow) * (1 - Math.exp(-Math.max(dt, 1 / 120) / MIX.slowEaseSec)); setSlow(Math.abs(ns - target) < 0.003 ? target : ns); }
      // dialogue that arrived before its audio
      if (line && !line.v && !g?.quick && (line.l.t || 0) < MIX.voiceLateSec) beginLine();
      if (line) lip(line.l, line.f, line.v);
      for (const b of barks) lip(b.l, b.f, b);
      // fights lift the score when nothing else drives it
      if (MIX.autoIntensity && g?.combat) {
        const enc = g.combat.enc, n = enc && !enc.spec?.music && !enc.spec?.calm ? (g.combat.enemies?.length || 0) : 0;
        const want = n ? clamp(MIX.fightLevel + n * 0.05, 0, 1) : null;
        if (want !== autoLevel) { autoLevel = want; applyLevel(); }
      }
      duck();
      if (amb && (spotT -= dt) <= 0) {
        spotT = MIX.spotMinSec + Math.random() * (MIX.spotMaxSec - MIX.spotMinSec);
        const s = SPOTS[amb.id];
        if (s) { const [n, v] = s[Math.floor(Math.random() * s.length)]; play(n, { vol: v * (0.7 + Math.random() * 0.5), pan: Math.random() * 1.4 - 0.7, amb: true }, true); }
      }
      foley(g, g?.dt != null && dt > 0 ? Math.min(dt, g.dt * Math.max(1, Math.round(dt * 60))) : dt * scale);
      if (loops.size) for (const [k, v] of loops) { if (v.dead) loops.delete(k); else if (v.pos) follow(v, v.pos); }
      emitters(g);
    },
    pause(on) {
      on = !!on; if (on === paused) return; paused = on;
      if (!ctx) return;
      to(N.world.gain, on ? 0 : 1, MIX.pauseFadeSec / 3); applyVol();
      if (on) {
        for (const v of voices) if (!v.loop && !v.R.ui) kill(v, MIX.pauseFadeSec);
        for (const b of [...barks, ...tails]) hush(b); barks = []; tails = [];
        if (line?.v && !line.v.done) { const e = elapsed(line.v), d = line.v.dur; hush(line.v); line.v = { held: e, dur: d, done: false }; }
      } else if (line?.v?.held != null) {
        const { held, dur } = line.v, l = line.l;
        line.v = speak(line.f, l, held, l.radio ? N.radio : N.voiceIn) || { done: true, dur };
      }
    },
    stopAll() {
      wantMusic = { id: 'none' }; wantAmb = { id: 'none' }; level = 0.5; autoLevel = null;
      if (line) hush(line.v); line = null;
      for (const b of [...barks, ...tails]) hush(b); barks = []; tails = [];
      if (ctx) { stopMusic(0.4); stopAmb(0.4); for (const v of voices) if (!v.R.ui) kill(v, 0.15); }
      voices = []; loops.clear(); beds.clear(); scale = 1; hitDuck = 0; duckUntil = 0; inSlow = false; spaceKey = '';
      for (const k in lastAt) delete lastAt[k];
      if (N) { setSlow(0); duckKey = ''; duck(); }
    },
    // For trailers: raw audio for offline mixing. kind: 'voice' | 'sfx' | 'music' | 'ambience' (event names work too).
    // -> {url, path, start, dur, gain, ...} | null. Voice needs its chapter loaded; loadChapter works without a context.
    locate(kind, id, ch) {
      const at = (p, start, dur, x) => ({ url: url(p), path: ROOT + p, start, dur, ...x });
      const sfxK = MIX.sfxGain * curve(0.85);
      if (kind === 'voice' || kind === 'line' || kind === 'say' || kind === 'bark') {
        const f = find(kind === 'bark' ? 'barks' : ch, id);
        return f ? at(vpath(f.ch), f.e[0], f.e[1], { gain: MIX.voiceGain * (f.ch === 'barks' ? MIX.barkGain : 1), chapter: f.ch }) : null;
      }
      if (kind === 'music') {
        const M = bank.music[id]; if (!M) return null;
        const mix = layerMix(num(ch?.level ?? ch, 0.5));
        return at(`music/${id}.ogg`, M.layers[0], M.len, { gain: MIX.musicGain * curve(0.6) * (M.gain ?? 1), loop: !M.once, bar: M.bar, layers: M.layers.map((s, i) => ({ start: s, dur: M.len, gain: layerGain(M, i, mix) })) });
      }
      if (kind === 'ambience' || kind === 'amb') { const M = bank.amb[id]; return M ? at(`amb/${id}.ogg`, M.off, M.len, { gain: MIX.ambGain * curve(0.85) * (M.gain ?? 1), loop: true }) : null; }
      if (kind === 'sfx') {
        const q = ch && typeof ch === 'object' ? ch : {}, [k, base] = resolve(id, q), vars = bank.sfx[k]; if (!vars) return null;
        const v = vars[Math.abs(Math.floor(num(ch, num(q.variant, 0)))) % vars.length];
        return at(bank.files[v[0]], v[1], v[2], { gain: rule(base).g * sfxK * num(q.vol, 1), variants: vars.length });
      }
      return null;
    },
    // Resolve a cue list from the capture hook into clips for an offline mixer.
    async mixdown(cues = [], length) {
      const chs = new Set(cues.map(c => c.chapter).filter(Boolean));
      await Promise.all([...chs, 'barks'].map(c => loadPack(c)));
      const end = length ?? Math.max(0, ...cues.map(c => c.t || 0)) + 5, out = [], open = {}, n = {};
      const close = (k, t) => { for (const c of open[k] || []) c.dur = Math.max(0, t - c.t); open[k] = []; };
      for (const c of cues) {
        const t = c.t || 0, id = c.name ?? c.id;
        if (c.type === 'sfx') {
          const r = A.locate('sfx', id, { ...c.o, variant: (n[id] = (n[id] ?? -1) + 1) }); if (!r) continue;
          let g = r.gain; if (valid(c.o?.pos) && valid(c.cam)) { const d = Math.hypot(c.o.pos[0] - c.cam[0], c.o.pos[1] - c.cam[1], c.o.pos[2] - c.cam[2]), ref = MIX.refDistM * (rule(ALIAS[id] || id).far || 1); g *= d <= ref ? 1 : ref / (ref + MIX.rolloff * (d - ref)); }
          out.push({ t, kind: 'sfx', id, url: r.url, path: r.path, start: r.start, dur: r.dur, gain: g, rate: num(c.o?.rate, 1) });
        } else if (c.type === 'line') {
          const r = A.locate('voice', id, c.chapter); if (!r) continue;
          const k = r.chapter === 'barks' ? 'bark' : 'voice'; close(k, t);
          const clip = { t, kind: 'voice', id, url: r.url, path: r.path, start: r.start, dur: r.dur, gain: r.gain }; out.push(clip); open[k] = [clip];
        } else if (c.type === 'lineEnd') {
          for (const k of ['voice', 'bark']) for (const clip of open[k] || []) if (clip.id === id) clip.dur = Math.min(clip.dur, t - clip.t + 0.05);
        } else if (c.type === 'music' || c.type === 'ambience') {
          if (open[c.type]?.[0]?.id === id) continue;
          close(c.type, t + 1);
          const r = A.locate(c.type, id, c.level); if (!r) continue;
          open[c.type] = (r.layers || [{ start: r.start, gain: 1 }]).filter(l => l.gain > 0.01).map(l => ({ t, kind: c.type, id, url: r.url, path: r.path, start: l.start, dur: Math.max(0, end - t), loop: r.loop ? r.dur : 0, gain: r.gain * l.gain, fade: 1 }));
          for (const clip of open[c.type]) { if (!r.loop) clip.dur = Math.min(clip.dur, r.dur); out.push(clip); }
        }
      }
      return out.filter(c => c.dur > 0.01);
    },
    get state() {
      return { ready: !!ctx, ctx: ctx?.state || 'none', music: wantMusic.id, playing: mus?.id || null, level: effLevel(), mix: mus?.mix ?? 0, ambience: amb?.id || 'none', reverb: space.name,
        voices: live().length, line: line?.l.id || null, speaking: !!(line?.v && !line.v.done), radio: !!line?.l.radio, barks: barks.filter(b => !b.done).length, slow, paused,
        duck: N ? N.musicDuck.gain.value : 1, loaded: [...bufs].filter(([, e]) => e.buf).map(([k]) => k), packs: [...packs.keys()],
        played: stats.played, dropped: stats.dropped, errors: stats.errors, missing: [...stats.missing], volumes: { ...vol } };
    },
    get context() { return ctx; },
    get output() { return N?.master || null; },
  };
  return A;
}
export { BANK, REVERBS, MIX };
