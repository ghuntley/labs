// Audio runtime: voices, layered score, effects and ambience. Imports cleanly in node.
// See README.md. Assets are Ogg Opus, decoded by opus.js.
import { MIX } from './tuning.js';
import { LINES } from './lines.js';
import { CUES, SFX, AMB, CHAPTER_CUES } from './cues.js';
import { Bank, wav } from './bank.js';
import { Music, layerGains } from './music.js';
import { roomFor, impulseBuffer, voiceFilter } from './space.js';
import { unpack, sample } from './lips.js';
import { Steps, body, footfall } from './steps.js';
import { EMITTERS, COVERED, BIG, UI, TUNED, FIXED, vehicle } from './world.js';
import * as opus from './opus.js';

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const db = d => 10 ** (d / 20);
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19], MINOR = [0, 3, 5, 7, 10, 12, 15, 17, 19];

/** Finds a recording: [chapter, id, start, length]. Barks answer from any chapter. */
export function lookup(ch, id) {
  if (!id) return null;
  const e = LINES[ch]?.[id]; if (e) return [ch, id, e[0], e[1]];
  const b = LINES.barks?.[id]; return b ? ['barks', id, b[0], b[1]] : null;
}

export function createAudio(o = {}) {
  const bank = new Bank(o.assets), capture = !!o.capture;
  let ctx = null, N = null, music = null, paused = false, game = null, chapter = null;
  const vol = { music: 0.7, sfx: 0.9, voice: 1 };
  const want = { music: null, level: 0.5, amb: null };
  const lips = new Map(), clips = new Map(), packs = new Map(), decoded = new Map();
  const live = new Set(), loops = new Map(), last = new Map(), steps = new Steps();
  let voice = null, bark = null, amb = null, bigUntil = 0, duckNow = -1, bigNow = false;
  let ear = [0, 0, 0], right = [1, 0, 0], fwd = [0, 0, -1], scale = 1, room = { kind: 'none', wet: 0 }, roomKey = '', gen = -1;
  let fight = null, rhythm = null, syncAt = 0, prevLevel = 0.5, barkEnd = -9, ended = false, timer = null;
  const world = new Map(), irs = new Map(), verbs = new Map(), mixed = new Map(), ready = new Map();
  const stats = { sounds: 0, lines: 0, barks: 0, steps: 0, dropped: 0 };

  const now = () => (ctx ? ctx.currentTime : 0);
  const gain = (v = 1, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const glide = (p, v, sec) => { const t = now(); p.cancelScheduledValues(t); p.setTargetAtTime(v, t, Math.max(0.005, sec / 3)); };
  const panner = to => { const p = ctx.createStereoPanner ? ctx.createStereoPanner() : gain(1); p.connect(to); return p; };
  const setPan = (p, v) => { if (p.pan) p.pan.value = clamp(v, -1, 1); };

  // ------------------------------------------------------------ graph
  function attach(c, master) {
    if (ctx || !c) return;
    ctx = bank.ctx = c;
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = MIX.limiterThresholdDb; lim.knee.value = 6; lim.ratio.value = MIX.limiterRatio; lim.attack.value = MIX.limiterAttackSec; lim.release.value = MIX.limiterReleaseSec;
    lim.connect(master || c.destination);
    N = { lim, out: gain(MIX.masterGain, lim) };
    N.musicVol = gain(1, N.out); N.sfxVol = gain(1, N.out); N.voiceVol = gain(1, N.out);
    N.tone = c.createBiquadFilter(); N.tone.type = 'lowpass'; N.tone.frequency.value = 20000; N.tone.Q.value = 0.5; N.tone.connect(N.musicVol);
    N.music = gain(1, N.tone);
    N.world = gain(1, N.sfxVol); N.ui = gain(MIX.uiGain, N.sfxVol);
    N.sfx = gain(1, N.world); N.amb = gain(MIX.ambienceGain / MIX.sfxGain, N.world); N.steps = gain(MIX.stepGain, N.sfx);
    N.voice = gain(1, N.voiceVol);
    N.send = gain(1); N.sendOut = gain(1, N.world); N.vsend = gain(1); N.vsendOut = gain(1, N.voiceVol);
    N.rooms = [];
    const small = typeof navigator !== 'undefined' && (/iPhone|iPad|Android/.test(navigator.userAgent || '') || navigator.deviceMemory <= 4);
    music = new Music(c, N.music, bank, CUES, small ? 24000 : 48000);
    applyVolumes();
    for (const p of ['ui', 'core']) loadPack(p);
    if (LINES.barks) loadLines('barks');
    if (want.music) { music.play(want.music.id, { ...want.music.o, level: want.level }); }
    if (want.amb) ambience(want.amb.id, want.amb.o);
    roomKey = '';
    if (paused) pause(true);
    // Results and pauses never call update(), so housekeeping has its own clock.
    if (typeof setInterval !== 'undefined' && !o.manual) { timer = setInterval(tick, 100); timer.unref?.(); }
  }
  function applyVolumes() {
    if (!N) return;
    const curve = v => clamp(v) ** 1.5;
    glide(N.musicVol.gain, MIX.musicGain * curve(vol.music) / curve(0.7), MIX.volumeGlideSec);
    glide(N.sfxVol.gain, MIX.sfxGain * curve(vol.sfx) / curve(0.9), MIX.volumeGlideSec);
    glide(N.voiceVol.gain, MIX.voiceGain * curve(vol.voice), MIX.volumeGlideSec);
  }
  function tick() {
    if (!N) return;
    const t = now(), talking = voice && t < voice.end + MIX.duckHoldSec, barking = bark && t < bark.end;
    const d = talking ? 2 : barking ? 1 : 0, big = t < bigUntil;
    if (d !== duckNow || big !== bigNow) {
      const down = d > duckNow || (big && !bigNow), sec = down ? MIX.duckAttackSec : MIX.duckReleaseSec;
      duckNow = d; bigNow = big;
      glide(N.music.gain, db(Math.min(d === 2 ? MIX.duckMusicDb : d ? MIX.duckBarkDb : 0, big ? MIX.duckBigSoundDb : 0)), sec);
      glide(N.amb.gain, (MIX.ambienceGain / MIX.sfxGain) * db(d === 2 ? MIX.duckAmbienceDb : 0), sec);
      glide(N.sfx.gain, db(d === 2 ? MIX.duckSfxDb : 0), sec);
    }
    if (game && !ended && (game.state === 'done' || game.state === 'failed' || game.state === 'error')) {
      ended = true; stopLoops(0.5);
      if (game.state !== 'failed') { music?.intensity(0.3, true); if (amb) { amb.dim = 0.4; glide(amb.out.gain, amb.vol * 0.4, MIX.endFadeSec); } }
    }
    if (amb && !paused) spots(t);
  }

  // ------------------------------------------------------------ reverb
  function ir(kind) { if (!irs.has(kind)) irs.set(kind, impulseBuffer(ctx, kind)); return irs.get(kind); }
  function setRoom(r) {
    const key = r.kind + r.wet.toFixed(3); if (!N || key === roomKey) return; roomKey = key; room = r;
    const t = now();
    for (const old of N.rooms) { glide(old.g.gain, 0, MIX.reverbFadeSec); setTimeout(() => { try { old.from.disconnect(old.c); old.g.disconnect(); } catch {} }, 1500); }
    N.rooms = [];
    const b = r.wet > 0 ? ir(r.kind) : null; if (!b) return;
    for (const [from, to, k] of [[N.send, N.sendOut, 1], [N.vsend, N.vsendOut, MIX.voiceReverb]]) {
      const c = ctx.createConvolver(); c.normalize = false; c.buffer = b; const g = gain(0, to); from.connect(c); c.connect(g);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(r.wet * k * 2.2, t + MIX.reverbFadeSec); N.rooms.push({ c, g, from });
    }
  }
  function verb(kind) {
    if (!verbs.has(kind)) { const c = ctx.createConvolver(); c.normalize = false; c.buffer = ir(kind); c.connect(gain(1.6, N.voiceVol)); verbs.set(kind, c); }
    return verbs.get(kind);
  }

  // ------------------------------------------------------------ placement
  function place(pos, far = MIX.farM, k = 1) {
    if (!pos) return { g: 1, pan: 0, d: 0 };
    const x = pos[0] - ear[0], y = pos[1] - ear[1], z = pos[2] - ear[2], d = Math.hypot(x, y, z), near = MIX.nearM * k, F = far * k;
    if (d > F) return { g: 0, pan: 0, d };
    const g = (d <= near ? 1 : (near / d) ** MIX.rolloff) * clamp((F - d) / (F * 0.3));
    const h = Math.hypot(x, z) || 1, side = (x * right[0] + z * right[2]) / h, front = (x * fwd[0] + z * fwd[2]) / h;
    return { g: g * (front < 0 ? 1 + (1 - MIX.behindGain) * front : 1), pan: side * MIX.panWidth * clamp(d / 1.5), d };
  }

  // ------------------------------------------------------------ voices
  function loadLines(ch) {
    if (!LINES[ch]) return Promise.resolve();
    const jobs = [bank.fetch(`voice/${ch}.json`, 'json').then(j => { if (!lips.has(ch)) lips.set(ch, { raw: j, t: {} }); return j; })];
    if (!capture) jobs.push(bank.fetch(`voice/${ch}.ogg`).then(S => ready.set(ch, S)), opus.ready());
    return Promise.all(jobs).catch(() => {});
  }
  function track(ch, id) { const L = lips.get(ch); if (!L?.raw[id]) return null; return (L.t[id] ||= unpack(L.raw[id])); }
  function clip(e) {
    const key = e[0] + '/' + e[2]; let b = clips.get(key);
    if (b) { clips.delete(key); clips.set(key, b); return b; }
    const S = ready.get(e[0]);
    const make = S => { const buf = bank.buffer(opus.decode(S, 24000, e[2], e[3])); clips.set(key, buf); trimClips(); return buf; };
    if (S) { try { return make(S); } catch {} }
    return Promise.all([bank.fetch(`voice/${e[0]}.ogg`), opus.ready()]).then(([S]) => { if (e[0] === chapter || e[0] === 'barks') ready.set(e[0], S); return make(S); });
  }
  function trimClips() { for (const k of clips.keys()) { if (clips.size <= MIX.voiceKeep) break; if (!k.startsWith('barks/')) clips.delete(k); } }
  function prefetch(e) {
    const ids = Object.keys(LINES[e[0]]), i = ids.indexOf(e[1]);
    ids.slice(i + 1, i + 1 + MIX.voicePrefetch).forEach((id, n) => setTimeout(() => { if (ctx && chapter === e[0]) { const r = clip(lookup(e[0], id)); r.catch?.(() => {}); } }, 150 + n * 120));
  }
  function speak(e, buf, line, isBark, late) {
    const t = now(), s = ctx.createBufferSource(), g = gain(isBark ? MIX.barkGain : 1); s.buffer = buf; s.connect(g);
    const f = voiceFilter(ctx, line.filter, verb), p = panner(N.voice);
    if (f) { g.connect(f.input); f.output.connect(p); } else g.connect(p);
    const send = gain(f ? f.send : line.body ? 1 : 0.3, N.vsend); g.connect(send);
    const V = { e, line, s, g, p, f, send, t0: t - late, end: t - late + buf.duration, isBark };
    aim(V); s.start(t, Math.min(late, buf.duration));
    s.onended = () => { V.done = true; setTimeout(() => { f?.stop(); for (const n of [g, p, send]) try { n.disconnect(); } catch {} }, f ? 2500 : 50); };
    return V;
  }
  function aim(V) { const a = V.line.body; setPan(V.p, a?.pos ? place(a.pos, 1e4).pan * MIX.voicePan * (V.isBark ? 1.6 : 1) : 0); }
  function cut(V, sec = MIX.voiceFadeSec) {
    if (!V) return; V.cut = true; if (!V.s) return;
    V.end = Math.min(V.end, now());
    if (!V.done) { const t = now(); V.g.gain.cancelScheduledValues(t); V.g.gain.setValueAtTime(V.g.gain.value, t); V.g.gain.linearRampToValueAtTime(0, t + sec); try { V.s.stop(t + sec + 0.02); } catch {} }
  }
  function begin(e, line, isBark) {
    const V = { e, line, t0: now(), end: now() + e[3] / 48000, isBark };
    const go = buf => {
      if (V.cut || !ctx) return;
      const late = Math.max(0, now() - V.t0); if (late > MIX.voiceLateSec && (isBark || late > buf.duration - 0.2)) return;
      const R = speak(e, buf, line, isBark, late > MIX.voiceLateSec ? late : 0);
      if (isBark) { if (bark === V) bark = R; } else if (voice === V) voice = R;
      stats[isBark ? 'barks' : 'lines']++; tick();
    };
    if (isBark) bark = V; else voice = V;
    const b = clip(e); if (b.then) b.then(go, () => {}); else go(b);
    return V;
  }
  const faces = new WeakMap();
  function dress(line, e) {
    const T = track(e[0], e[1]);
    if (T && line && !faces.has(line)) {
      if (!line.words) line.words = T.words;
      const m = sample(T, line.t || 0); faces.set(line, m);
      line.beats = T.beats; line.visemes = m.visemes; line.stress = m.stress;
    }
    return T;
  }
  const entry = line => line && lookup(line.audioCh || line.chapter || chapter, line.id);

  function say(ch, line) {
    if (!line) return;
    const e = lookup(line.chapter || ch, line.id); if (!e) return;
    line.audioCh = e[0]; dress(line, e); if (!lips.has(e[0])) loadLines(e[0]);
    if (!ctx || capture) return;
    const isBark = e[0] === 'barks' && !line.task;
    if (isBark) return sayBark(e, line);
    if (game?.quick) return;
    cut(voice); cut(bark, MIX.barkFadeSec); bark = null;
    begin(e, line, false);
    if (e[0] !== 'barks') prefetch(e);
  }
  function sayBark(e, line) {
    if (!ctx || paused) return false;
    if ((voice && !voice.cut && now() < voice.end) || game?.line || (bark && !bark.cut && now() < bark.end) || now() - barkEnd < MIX.barkGapSec) { stats.dropped++; return false; }
    begin(e, line, true); barkEnd = now() + e[3] / 48000; return true;
  }
  function hush(line) {
    if (!line) { cut(voice); cut(bark); voice = bark = null; stopLoops(0.2); return; }
    if (voice?.line === line) { if (now() < voice.end - 0.08) cut(voice); }
    if (bark?.line === line) cut(bark);
  }
  function mouth(line) {
    if (!line) return null;
    const e = entry(line); if (!e) return null;
    const T = dress(line, e); if (!T) return null;
    let t = line.t || 0;
    if (voice?.line === line && voice.s && !paused) { const a = now() - voice.t0; if (Math.abs(a - t) < 0.25) t = a; }
    const m = sample(T, t, faces.get(line)); line.viseme = m.viseme; line.visemes = m.visemes; line.stress = m.stress; return m.open;
  }
  /** The mouth at any moment of a line, in a fresh object; null when the line has no track loaded. */
  function lipsAt(line, t) {
    const e = entry(line), T = e && track(e[0], e[1]);
    return T ? sample(T, t ?? line.t ?? 0) : null;
  }

  // ------------------------------------------------------------ effects
  const PACKS = new Set(Object.values(SFX).map(d => d.p));
  function loadPack(p) {
    if (!PACKS.has(p)) return Promise.resolve(null);
    if (!packs.has(p)) packs.set(p, bank.fetch(`sfx/${p}.ogg`).then(async S => { await opus.ready(); decoded.set(p, S); for (const [n, d] of Object.entries(SFX)) if (d.p === p && d.warm) buffers(n); return S; }).catch(() => { packs.delete(p); return null; }));
    return packs.get(p);
  }
  const bufs = new Map();
  function buffers(name) {
    let b = bufs.get(name); if (b) return b;
    const d = SFX[name], S = d && decoded.get(d.p); if (!S) return null;
    b = d.c.map(([a, n]) => bank.buffer(opus.decode(S, 24000, a, n))); bufs.set(name, b); return b;
  }
  function variant(name, b) {
    const L = last.get(name) || { i: -1, t: -9, n: 0 }; let i = Math.floor(Math.random() * b.length);
    if (b.length > 1 && i === L.i) i = (i + 1) % b.length; L.i = i; last.set(name, L); return [b[i], L];
  }
  function tune(name, rate) {
    // A rising streak climbs a pentatonic scale in the key of the music.
    const q = music?.cur?.q, S = q?.minor ? MINOR : SCALE; let semis = 0;
    if (rate > 1.01) {
      const n = name === 'coin' || name === 'pickup' ? Math.round((rate - 1) / 0.06) - 1 : Math.round((12 * Math.log2(rate)) / 2);
      semis = Math.min(MIX.tuneMaxSemis, S[clamp(n, 0, S.length - 1)]); rate = 1;
    }
    if (q && q.key !== undefined) { let k = ((q.key - (SFX[name].key ?? 0)) % 12 + 12) % 12; if (k > 6) k -= 12; if (k + semis > 12) k -= 12; semis += k; }
    return rate * 2 ** (semis / 12);
  }
  /** Maps a request onto a clip, coloured by the body that makes it. */
  function resolve(name, o) {
    let rate = o.rate || 1, g = o.vol ?? 1, clipName = name; const a = o.actor;
    if (name === 'step' || name === 'step_run') {
      const f = footfall(body(a), o.surface || a?.surface || 'stone', name === 'step_run'); clipName = f.clip; rate *= f.rate; g *= f.gain;
    } else if (a && /^(land|land_hard|jump|roll|body_fall)$/.test(name)) {
      const b = body(a); rate *= b.pitch; g *= clamp(b.gain, 0.5, 1.3);
      if (b.kind === 'giant' && name !== 'jump') clipName = 'giant_step';
    } else if (/^(grunt|hurt|ko)$/.test(name)) {
      const b = body(a), v = `${name}_${b.voice}`; if (SFX[v]) clipName = v;
      if (a?.char === 'donkey' && name === 'hurt') { clipName = a.look === 'stallion' ? 'whinny' : 'bray'; g *= 0.5; }
      if (a?.char === 'horse') { clipName = 'whinny'; g *= 0.5; }
      if (b.kind === 'giant') rate *= 0.6;
    }
    return { clipName, rate, g };
  }
  function fire(name, o, r, bus) {
    const d = SFX[r.clipName], b = buffers(r.clipName); if (!b) return null;
    const t = now() + (o.delay || 0), ui = UI.test(name) || bus === N.ui;
    const k = o.actor?.k > 1 ? o.actor.k : 1, P = ui ? { g: 1, pan: 0, d: 0 } : place(o.pos, o.far || MIX.farM, k);
    if (P.g < 0.01) return null;
    const L0 = last.get(r.clipName);
    if (L0 && !o.force) { if (t - L0.t < MIX.sameGapSec && t >= L0.t) return null; if (L0.n >= (d.max || MIX.maxSame)) return null; }
    if (live.size >= MIX.maxVoices) { const old = live.values().next().value; if (old) { try { old.s.stop(); } catch {} live.delete(old); } }
    const [buf, L] = variant(r.clipName, b); L.t = t; L.n++;
    let rate = r.rate, g = r.g * (d.g ?? 1) * P.g;
    if (TUNED.test(name)) rate = tune(name, rate);
    else if (!FIXED.test(name)) { rate *= 1 + (Math.random() * 2 - 1) * MIX.pitchJitter; g *= 1 + (Math.random() * 2 - 1) * MIX.gainJitter; }
    if (!ui && scale < 0.95) rate *= 1 - (1 - scale) * MIX.slowPitch;
    const s = ctx.createBufferSource(), G = gain(g), dest = bus || (ui ? N.ui : N.sfx); s.buffer = buf; s.playbackRate.value = clamp(rate, 0.25, 4); s.connect(G);
    let tail = G, p = null;
    if (o.pos && !ui) {
      if (P.d > 18 * k) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.max(MIX.airHz, 16000 - (P.d / k) * 300); tail.connect(f); tail = f; }
      p = panner(dest); setPan(p, P.pan); tail.connect(p);
    } else tail.connect(dest);
    if (!ui) G.connect(N.send);
    const V = { s, G, name }; live.add(V);
    s.onended = () => { L.n = Math.max(0, L.n - 1); live.delete(V); try { G.disconnect(); p?.disconnect(); } catch {} };
    s.start(t); stats.sounds++;
    if (BIG.test(name) && g > 0.3) { bigUntil = Math.max(bigUntil, t + Math.min(1.5, Math.max(MIX.duckBigSoundSec, buf.duration * 0.6))); tick(); }
    return V;
  }
  function sound(name, o = {}) {
    o = o || {};
    if (!ctx || capture) return;
    if (o.stop !== undefined) { stopLoop(o.stop === true ? o.key || name : o.stop, o.fade); return; }
    if (game?.skipping) return;
    if ((name === 'step' || name === 'step_run') && o.actor) steps.hush(o.actor, now());
    if ((name === 'land' || name === 'land_hard') && o.actor) last.set('land' + o.actor.uid, { t: now() });
    const r = resolve(name, o), d = SFX[r.clipName]; if (!d) return;
    const bus = paused ? N.ui : null;
    if (o.loop) { startLoop(o.key || name, r, o); return; }
    if (decoded.has(d.p)) fire(name, o, r, bus);
    else { const t = performance.now(); loadPack(d.p).then(S => { if (S && (performance.now() - t < MIX.lateSoundSec * 1000 * 4 || d.long)) fire(name, o, r, bus); }); }
  }

  // ------------------------------------------------------------ loops
  function startLoop(key, r, o, map = loops, bus = N.sfx) {
    stopLoop(key, 0.05, map);
    const d = SFX[r.clipName]; if (!d) return null;
    const L = { key, r, o, g: r.g, rate: r.rate, dead: false }; map.set(key, L);
    loadPack(d.p).then(S => {
      if (!S || L.dead) return;
      const b = buffers(r.clipName)[0], s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = L.rate;
      L.G = gain(0); L.p = panner(bus); s.connect(L.G); L.G.connect(L.p); L.G.connect(N.send); L.s = s; L.base = d.g ?? 1;
      steer(L, o.fade ?? MIX.loopFadeSec); s.start(now(), o.random ? Math.random() * b.duration : 0);
    });
    return L;
  }
  function steer(L, sec = 0.1) {
    if (!L.s) return;
    const pos = L.o.actor?.pos || L.o.follow?.pos || L.o.pos, P = place(pos, L.o.far || MIX.farM);
    setPan(L.p, P.pan); glide(L.G.gain, L.g * L.base * P.g, sec); L.s.playbackRate.setTargetAtTime(L.rate, now(), 0.08);
  }
  function stopLoop(key, sec = MIX.loopFadeSec, map = loops) {
    const L = map.get(key); if (!L) return; map.delete(key); L.dead = true;
    if (L.s) { glide(L.G.gain, 0, sec); L.s.stop(now() + sec + 0.1); L.s.onended = () => { try { L.G.disconnect(); L.p.disconnect(); } catch {} }; }
  }
  function stopLoops(sec) { for (const k of [...loops.keys()]) stopLoop(k, sec); for (const k of [...world.keys()]) stopLoop(k, sec, world); movers.clear(); }

  // ------------------------------------------------------------ ambience
  function ambience(id, o = {}) {
    want.amb = { id, o };
    if (!ctx || capture) return;
    const fade = o.fade ?? MIX.ambienceFadeSec;
    if (amb?.id === id) { if (o.vol !== undefined) { amb.vol = o.vol * (AMB[id].g ?? 1); glide(amb.out.gain, amb.vol, fade); } return; }
    stopAmb(fade);
    const A = AMB[id]; if (!A) return;
    const a = (amb = { id, A, vol: (o.vol ?? 1) * (A.g ?? 1), out: gain(0, N.amb), next: (A.spots || []).map(s => now() + s[1] * (0.3 + Math.random())) });
    bank.decode(`amb/${A.f}`, 24000).then(buf => {
      if (amb !== a) return;
      const s = (a.s = ctx.createBufferSource()); s.buffer = buf; s.loop = true; s.connect(a.out); s.start(now(), Math.random() * buf.duration);
      a.out.gain.setValueAtTime(0, now()); a.out.gain.linearRampToValueAtTime(a.vol, now() + fade);
      for (const sp of A.spots || []) if (SFX[sp[0]]) loadPack(SFX[sp[0]].p);
    }, () => {});
  }
  function stopAmb(fade) {
    const a = amb; amb = null; if (!a) return;
    const t = now(); a.out.gain.cancelScheduledValues(t); a.out.gain.setValueAtTime(a.out.gain.value, t); a.out.gain.linearRampToValueAtTime(0, t + fade);
    if (a.s) { a.s.stop(t + fade + 0.05); a.s.onended = () => a.out.disconnect(); } else a.out.disconnect();
  }
  function spots(t) {
    (amb.A.spots || []).forEach((sp, i) => {
      if (t < amb.next[i]) return;
      amb.next[i] = t + (sp[1] + Math.random() * (sp[2] - sp[1])) * MIX.spotGapScale;
      if (!amb.s || ended) return;
      const b = buffers(sp[0]); if (!b) return;
      const [buf] = variant(sp[0], b), s = ctx.createBufferSource(), p = panner(amb.out), G = gain((sp[3] ?? 0.5) * (SFX[sp[0]].g ?? 1) * (0.6 + Math.random() * 0.5), p);
      setPan(p, Math.random() * 1.6 - 0.8); s.buffer = buf; s.playbackRate.value = 0.92 + Math.random() * 0.16; s.connect(G); s.start(t);
      s.onended = () => { try { p.disconnect(); } catch {} };
    });
  }

  // ------------------------------------------------------------ the world each frame
  const movers = new Map(); let scan = 0;
  function listen(l, g) {
    if (!l?.pos) return;
    const f = l.fwd || [0, 0, -1], h = Math.hypot(f[0], f[2]) || 1; fwd = [f[0] / h, 0, f[2] / h]; right = [-fwd[2], 0, fwd[0]];
    // In play the ear sits nearer the hero than the camera, so the hero's own sounds stay close.
    const b = g && !g.cine ? g.body?.() : null, k = MIX.listenerPull;
    ear = b ? [l.pos[0] + (b.pos[0] - l.pos[0]) * k, l.pos[1] + (b.pos[1] + 1.5 - l.pos[1]) * k, l.pos[2] + (b.pos[2] - l.pos[2]) * k] : l.pos;
  }
  function footsteps(g, dt) {
    const t = now(), hero = g.body?.();
    for (const s of steps.update(g, dt, ear, t)) {
      const a = s.a, b = body(a), mine = a === hero ? 1 : MIX.otherStepGain;
      if (s.land) {
        if (a === hero || t - (last.get('land' + a.uid)?.t ?? -9) < MIX.autoLandGapSec) continue;
        const r = resolve(s.land > 11 ? 'land_hard' : 'land', { actor: a, vol: 0.4 * mine }); if (SFX[r.clipName]) fire('land', { pos: a.pos, actor: a }, r, N.steps); continue;
      }
      let surf = s.surface; const w = g.world?.water; if (typeof w === 'number' && a.pos[1] < w - 0.05) surf = 'water';
      const f = footfall(b, surf, s.run), gg = f.gain * mine * (s.sneak ? MIX.sneakStepGain : 1);
      if (fire('step', { pos: a.pos, actor: a, far: b.kind === 'giant' ? 30 : MIX.stepFarM + 8, force: a === hero }, { clipName: f.clip, rate: f.rate, g: gg }, N.steps)) stats.steps++;
      if (b.armor && Math.random() < 0.5) fire('armor', { pos: a.pos }, { clipName: 'armor', rate: 1, g: 0.5 * mine }, N.steps);
    }
  }
  function scenery(g, dt) {
    // moving vehicles
    let scripted = false; for (const l of loops.values()) if (/carriage/.test(l.r.clipName)) scripted = true;
    for (const p of g.props.values()) {
      let m = movers.get(p);
      if (m === undefined) { const v = p.data?.silent ? null : vehicle(p); m = v ? { v, x: p.pos[0], y: p.pos[1], z: p.pos[2], s: 0 } : null; movers.set(p, m); }
      if (!m) continue;
      const d = Math.hypot(p.pos[0] - m.x, p.pos[1] - m.y, p.pos[2] - m.z); m.x = p.pos[0]; m.y = p.pos[1]; m.z = p.pos[2];
      const v = dt > 0 && d < 8 ? d / dt : 0; m.s += (v - m.s) * Math.min(1, dt * 5);
      const on = p.visible && !p.broken && m.s > MIX.carriageMinMps && !scripted;
      const key = 'v' + p.id; let L = world.get(key);
      if (on && !L) L = startLoop(key, { clipName: m.v === 'fly' ? 'amb_fly' : 'carriage_loop', rate: 1, g: 0 }, { follow: p, far: MIX.carriageFarM, random: true }, world);
      if (L) { const u = clamp(m.s / MIX.carriageFullMps); L.g = on ? (0.25 + 0.75 * u) * (m.v === 'cart' ? 0.6 : 1) : 0; L.rate = (m.v === 'cart' ? 1.25 : 0.8) + u * 0.4; if (!on && m.s < 0.2) stopLoop(key, 0.4, world); }
    }
    for (const p of movers.keys()) if (g.props.get(p.id) !== p) { movers.delete(p); stopLoop('v' + p.id, 0.2, world); }
    // emitters
    if ((scan -= dt) > 0) return; scan = 0.4;
    const near = [];
    for (const e of g.emitters.values()) {
      const E = EMITTERS[e.name]; if (!E || !SFX[E[0]] || COVERED[E[0]]?.test(amb?.id || '')) continue;
      const pos = e.o.actor?.pos || e.o.pos, wide = E[2] === 'wide' || !pos;
      const d = wide ? 0 : Math.hypot(pos[0] - ear[0], pos[1] - ear[1], pos[2] - ear[2]);
      if (d < MIX.emitterFarM) near.push({ e, E, d, wide });
    }
    near.sort((a, b) => a.d - b.d); const keep = new Set(), kinds = new Set();
    for (const { e, E, wide } of near) {
      if (keep.size >= MIX.maxEmitters) break;
      if (wide && kinds.has(E[0])) continue; kinds.add(E[0]);
      if (E[2] === 'spot') { if (Math.random() < 0.12) fire(E[0], {}, { clipName: E[0], rate: 1, g: E[1] }); continue; }
      const key = 'e' + e.id; keep.add(key);
      if (!world.has(key)) startLoop(key, { clipName: E[0], rate: 1, g: E[1] }, { pos: wide ? null : e.o.pos, follow: wide ? null : e.o.actor, far: MIX.emitterFarM, fade: 0.8, random: true }, world);
    }
    for (const k of [...world.keys()]) if (k[0] === 'e' && !keep.has(k)) stopLoop(k, 0.6, world);
  }
  function watch(g) {
    if (g === game) return;
    game = g; gen = -1; ended = false; fight = rhythm = null; steps.clear();
  }
  function direct(g, dt) {
    // A brawl that raised the music without naming a cue hands it back afterwards.
    const F = g.play?.fight;
    if (F && !fight) fight = { before: prevLevel, own: !!F.spec?.music, id: g.musicId };
    else if (!F && fight) {
      fight.t = (fight.t || 0) + dt;
      if (fight.t > MIX.fightRelaxSec) { if (!fight.own && g.musicId === fight.id && g.musicLevel >= 0.85 && fight.before < g.musicLevel) setLevel(fight.before); fight = null; }
    }
    if (!F && !fight) prevLevel = want.level;
    const R = g.ui?.game;
    if (R?.kind === 'rhythm' && R.beat) { if ((rhythm !== R || R.t - syncAt > 2) && music.cur && !music.want && R.t > 0.05) { music.follow(R.beat, R.t); rhythm = R; syncAt = R.t; } }
    else rhythm = null;
  }
  function setLevel(v) { want.level = v; music?.intensity(v); }

  function update(dt, listener, state = {}) {
    const g = state.g;
    if (g && g !== game) watch(g);
    if (!ctx || capture || !g || g.chapter?.id === 'backdrop') return;
    scale = state.scale ?? 1;
    if (g.gen !== gen) { gen = g.gen; if (g.state === 'play') { ended = false; steps.clear(); fight = null; if (amb?.dim) { amb.dim = 0; glide(amb.out.gain, amb.vol, 1); } } }
    listen(listener, g);
    setRoom(roomFor(g.stageDef, want.amb?.id || g.ambId));
    if (voice?.s) aim(voice); if (bark?.s) aim(bark);
    const sdt = dt * scale * (g.userSpeed || 1);
    if (!g.skipping && g.state === 'play') { footsteps(g, sdt); scenery(g, sdt); }
    for (const L of loops.values()) steer(L); for (const L of world.values()) steer(L);
    // lips for barks, which the simulation does not drive
    if (bark?.s && bark.line.body) {
      const a = bark.line.body, t = now() - bark.t0;
      if (!a.line) { if (t < bark.s.buffer.duration && !bark.cut) { bark.line.t = t; a.mouth = mouth(bark.line) ?? a.mouth; } else { a.mouth = 0; bark = null; } }
    }
    direct(g, dt); tick();
  }

  // ------------------------------------------------------------ control
  function playMusic(id, o = {}) {
    o = o || {}; want.music = { id, o }; want.level = o.level ?? 0.5;
    if (fight && o.t !== undefined && fight.id !== id) fight = null;
    if (capture) { prepare(id); return; }
    music?.play(id, o);
  }
  function pause(on) {
    paused = !!on; if (!N) return;
    glide(N.world.gain, on ? 0 : 1, 0.15); glide(N.tone.frequency, on ? MIX.pauseMusicHz : 20000, 0.3);
    glide(N.musicVol.gain, MIX.musicGain * clamp(vol.music) ** 1.5 / 0.7 ** 1.5 * (on ? MIX.pauseMusicGain : 1), 0.3);
    for (const [V, isBark] of [[voice, false], [bark, true]]) {
      if (!V) continue;
      if (on) {
        const at = now() - V.t0; cut(V, 0.03);
        const held = at < V.e[3] / 48000 - 0.1 && !isBark ? { e: V.e, line: V.line, at, t0: 0, end: 0, held: true } : null;
        if (isBark) bark = null; else voice = held;
      } else if (V.held) {
        const b = clip(V.e); const go = buf => { if (voice === V && !paused) voice = speak(V.e, buf, V.line, false, V.at); };
        if (b.then) b.then(go, () => {}); else go(b);
      }
    }
  }
  function stopAll() {
    want.music = want.amb = null; want.level = prevLevel = 0.5; fight = rhythm = null; ended = false;
    if (!N) return;
    cut(voice); cut(bark); voice = bark = null; stopLoops(0.1);
    for (const V of live) if (!UI.test(V.name) && V.name !== 'page_turn') try { V.s.stop(); } catch {}
    music.clear(0.4); stopAmb(0.4); game = null; steps.clear(); bigUntil = 0;
  }
  async function load(ch) {
    chapter = ch;
    const jobs = [loadLines(ch), loadLines('barks')];
    if (!capture) {
      for (const p of ['ui', 'core']) if (PACKS.has(p)) bank.fetch(`sfx/${p}.ogg`).catch(() => {});
      const cues = CHAPTER_CUES[ch] || [];
      cues.forEach((id, i) => { for (const f of CUES[id]?.layers || []) { const j = bank.fetch('music/' + f).catch(() => {}); if (i === 0) jobs.push(j); } });
      if (music && cues[0]) music.load(cues[0]).catch(() => {});
      jobs.push(opus.ready().catch(() => {}));
    } else for (const id of CHAPTER_CUES[ch] || []) prepare(id);
    // Never hold a chapter hostage to slow audio.
    let to; await Promise.race([Promise.all(jobs), new Promise(r => { to = setTimeout(r, capture ? 20000 : 8000); })]); clearTimeout(to);
    if (ctx && LINES[ch]) { const first = Object.keys(LINES[ch])[0]; const r = clip(lookup(ch, first)); r.catch?.(() => {}); }
  }
  function unload(ch) {
    if (!ch || ch === 'barks') return;
    lips.delete(ch); ready.delete(ch); bank.drop(`voice/${ch}.ogg`); bank.drop(`voice/${ch}.json`);
    for (const k of [...clips.keys()]) if (k.startsWith(ch + '/')) clips.delete(k);
    if (chapter === ch) chapter = null;
  }

  // ------------------------------------------------------------ offline mixing
  function prepare(id) {
    const q = CUES[id]; if (!q || q.layers.length < 2 || mixed.has(id) || typeof URL.createObjectURL !== 'function') return;
    mixed.set(id, null);
    Promise.all([opus.ready(), ...q.layers.map(f => bank.fetch('music/' + f))]).then(async ([, ...S]) => {
      const G = layerGains(0.8, S.length), out = [new Float32Array(S[0].length), new Float32Array(S[0].length)];
      for (let i = 0; i < S.length; i++) { const d = (await opus.decodeSlowly(S[i], 48000)).data; for (let c = 0; c < 2; c++) { const x = d[c] || d[0]; for (let j = 0; j < out[c].length && j < x.length; j++) out[c][j] += x[j] * G[i]; } }
      mixed.set(id, URL.createObjectURL(new Blob([wav(out, 48000)], { type: 'audio/wav' })));
    }).catch(() => {});
  }
  function find(kind, id, ch) {
    if (kind === 'voice' || kind === 'line' || kind === 'bark') {
      const e = lookup(kind === 'bark' ? 'barks' : ch || chapter, id); return e ? { url: bank.url(`voice/${e[0]}.ogg`), start: e[2] / 48000, dur: e[3] / 48000 } : null;
    }
    if (kind === 'music') {
      const q = CUES[id]; if (!q) return null; const G = layerGains(0.8, q.layers.length), m = mixed.get(id);
      if (capture && !m) prepare(id);
      return { url: m || bank.url('music/' + q.layers[0]), start: 0, dur: q.len, bpm: q.bpm, loop: !q.once, mixed: !!m, layers: q.layers.map((f, i) => ({ url: bank.url('music/' + f), gain: G[i] })) };
    }
    if (kind === 'ambience' || kind === 'amb') { const A = AMB[id]; return A ? { url: bank.url(`amb/${A.f}`), start: 0, dur: A.len, gain: A.g ?? 1, loop: true } : null; }
    if (kind === 'sound' || kind === 'sfx') {
      const d = SFX[id] || SFX[resolve(id, {}).clipName]; if (!d) return null;
      return { url: bank.url(`sfx/${d.p}.ogg`), start: d.c[0][0] / 48000, dur: d.c[0][1] / 48000, gain: d.g ?? 1 };
    }
    return null;
  }

  return {
    attach,
    volumes(v = {}) { for (const k in vol) if (typeof v[k] === 'number' && Number.isFinite(v[k])) vol[k] = clamp(v[k]); applyVolumes(); if (paused && N) pause(true); },
    load, unload,
    duration(ch, id) { const e = lookup(ch, id); return e ? e[3] / 48000 : 0; },
    mouth, lips: lipsAt, say, hush, sound,
    bark(id, actor) { const e = lookup('barks', id); if (!e) return false; const line = { id, body: actor || null, t: 0, dur: e[3] / 48000, audioCh: 'barks' }; dress(line, e); return sayBark(e, line); },
    music: playMusic, intensity: setLevel, ambience, update, pause, stopAll, find,
    /** Seconds into the current cue and its beat, for anything that wants to move in time. */
    beat() { const c = music?.cur; if (!c) return null; const t = music.pos(c); return { id: c.id, t, bpm: c.q.bpm * c.rate, beat: (t * c.q.bpm) / 60 }; },
    debug: () => ({ ctx, N, music, voice, bark, amb, room, live: live.size, loops: [...loops.keys(), ...world.keys()], stats, vol: { ...vol }, paused, want, tick, chapter }),
  };
}
