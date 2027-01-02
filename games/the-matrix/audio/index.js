// Audio runtime: Web Audio mixer for dialogue, layered score, ambience and effects.
// Importable in node; nothing touches browser globals until attach() or loadChapter().
import { MIX } from './tuning.js';
import { BANK } from './bank.js';
import { RATE, demux, wasmCodec, nativeCodec, pcmCursor } from './codec.js';
import { createStream, toBuffer } from './stream.js';
import { REVERBS, reverbFor, impulse, surfaceOf, IMPACT } from './space.js';
import { rule, ALIAS, SPOTS, CHAPTER_MUSIC, EMITTER_LOOPS, EMITTER_COVERED, WARM_UI, WARM_PLAY } from './catalog.js';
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
// Phones and tablets get smaller caches. Safari exposes no memory size, so go by touch.
function isMobile() {
  const n = globalThis.navigator; if (!n || !globalThis.document) return false;
  return /iPhone|iPad|iPod|Android|Mobile/.test(n.userAgent || '') || (n.maxTouchPoints > 1 && !!globalThis.matchMedia?.('(pointer: coarse)').matches);
}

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
  const packs = new Map();  // chapter -> {index, p}
  let offline = false, timer = null, attachedAt = 0, epoch = 0, streams = [], wasDown = false, watch = { t: -1, at: 0, tried: 0 };
  let tick = 0, away = false;
  const L = { pos: [0, 0, 0], fwd: [0, 0, 1], ear: [0, 0, 0] };
  let voices = [], line = null, barks = [], tails = [];
  let mus = null, wantMusic = { id: 'none' }, level = 0.5, amb = null, wantAmb = { id: 'none' };
  let slow = 0, scale = 1, duckUntil = 0, hitDuck = 0, hitAt = 0, duckKey = '', inSlow = false, slowAt = 0, spotT = 5;
  let space = { name: 'room', wet: 0.2 }, spaceKey = '', conv = 0;
  const irs = {}, lastVar = {}, lastAt = {}, streak = {};
  let steps = new WeakMap(), seenStep = new WeakMap(), manualStepAt = -9, otherStepAt = -9, manualBullet = false, seenG = null, hooked = null, autoLevel = null;
  const loops = new Map(), beds = new Map();
  const stats = { played: 0, dropped: 0, missing: new Set(), errors: 0, resumes: 0 };
  const now = () => (ctx ? ctx.currentTime : 0);
  const running = () => !!ctx && (offline || ctx.state === 'running' || ctx.state === undefined);
  // Right after the unlocking gesture the context is still starting; sounds asked for then should play.
  const starting = () => ctx?.state === 'suspended' && Date.now() - attachedAt < 1500;
  const waiting = new Set();

  // ------------------------------------------------------------ graph
  const gain = (v = 1, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const filt = (type, f, q = 0.7, g = 0, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = Math.min(f, ctx.sampleRate * 0.45); b.Q.value = q; b.gain.value = g; if (to) b.connect(to); return b; };
  const to = (param, v, tc = 0.05) => { const t = ctx.currentTime; param.cancelScheduledValues(t); param.setTargetAtTime(v, t, Math.max(0.002, tc)); };
  const chain = (...n) => { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); return n[0]; };
  const ambTrim = () => MIX.ambGain / MIX.sfxGain;

  function build(c, out) {
    ctx = c; makeup.clear();
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = MIX.limiterThresholdDb; lim.knee.value = 3; lim.ratio.value = MIX.limiterRatio;
    lim.attack.value = MIX.limiterAttackSec; lim.release.value = MIX.limiterReleaseSec;
    lim.connect(out);
    const master = gain(1, lim), world = gain(1, master);
    const musicV = gain(1, master), sfxV = gain(1, world), voiceV = gain(1, world), ui = gain(1, master);
    const musicDuck = gain(1, musicV), musicEq = filt('peaking', MIX.duckEqHz, 0.8, 0, musicDuck), musicLp = filt('lowpass', 20000, 0, 0, musicEq);
    const glue = c.createDynamicsCompressor(); glue.threshold.value = MIX.glueThresholdDb; glue.knee.value = 8; glue.ratio.value = MIX.glueRatio; glue.attack.value = 0.006; glue.release.value = 0.25; glue.connect(sfxV);
    const sfxDuck = gain(1, glue), sfxLp = filt('lowpass', 20000, 0, 0, sfxDuck), sfxFix = gain(1, sfxDuck);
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
    N = { lim, master, world, musicV, sfxV, voiceV, ui, musicDuck, musicEq, musicLp, sfxDuck, sfxLp, sfxFix, ambDuck, ambLp, verbIn, verbOut, verbs, voiceIn, voiceSend, radio, barkIn, voiceVerb };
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
      if (v.name !== s.name) {
        if (!irs[s.name]) { const ks = Object.keys(irs); if (ks.length >= MEM.reverbs) delete irs[ks.find(k => k !== prev.name) ?? ks[0]]; irs[s.name] = impulse(ctx, s.name); }
        v.cv.buffer = irs[s.name]; v.name = s.name;
      }
      to(prev.g.gain, 0, tc);
    }
    to(N.verbs[conv].g.gain, s.wet, tc);
    to(N.voiceSend.gain, MIX.voiceReverb * (s.name === 'outdoor' || s.name === 'open' ? 0.4 : 1), tc);
  }

  // ------------------------------------------------------------ loading
  // Files stay compressed in memory. Clips decode on demand into small caches; music and ambience stream.
  const mobile = o.mobile ?? isMobile();
  const MEM = mobile ? MIX.memMobile : MIX.memDesktop;
  let codec = o.codec || null, codecP = codec ? Promise.resolve(codec) : null;
  const files = new Map();   // path -> {S, p, used}
  const pools = { voice: { m: new Map(), bytes: 0, cap: MEM.voiceMB * 2 ** 20 }, sfx: { m: new Map(), bytes: 0, cap: MEM.sfxMB * 2 ** 20 } };
  const fail = (what, err) => { stats.errors++; console.warn('audio:', what, err?.message || err); return null; };
  let maker = null;   // context used to create buffers before attach
  function bufCtx() {
    if (ctx) return ctx;
    if (!maker) { const OC = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext; try { maker = OC ? new OC(2, 1, RATE) : null; } catch { maker = null; } }
    return maker;
  }
  function getCodec() {
    if (codecP) return codecP;
    const native = () => { const OC = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext; return nativeCodec(OC ? new OC(2, 1, RATE) : ctx); };
    codecP = (o.native || typeof WebAssembly !== 'object' ? Promise.reject(new Error('no wasm')) : Promise.resolve().then(() => fetchBuf('opus.wasm')).then(wasmCodec).finally(() => drop('opus.wasm')))
      .catch(native).then(c => (codec = c));
    return codecP;
  }
  function load(path) {
    if (capture) return Promise.resolve(null);
    let e = files.get(path);
    if (e) { e.used = ++tick; return e.p; }
    e = { S: null, used: ++tick }; files.set(path, e);
    e.p = Promise.all([getCodec(), Promise.resolve().then(() => fetchBuf(path))])
      .then(async ([c, b]) => {
        const S = (c.demux || demux)(b); drop(path);
        // Without WebAssembly a streamed file is decoded whole, once.
        if (!c.cursor && /^(music|amb)\//.test(path)) { const pcm = await c.slice(S, 0, S.length); S.pcm = pcm; S.codec = { cursor: (_, at) => pcmCursor(pcm, at) }; }
        e.S = S; return S;
      })
      .catch(err => { if (files.get(path) === e) files.delete(path); drop(path); return fail(path, err); });
    return e.p;
  }
  function trimFiles(prefix, keep) {
    const list = [...files].filter(([k, e]) => k.startsWith(prefix) && e.S).sort((a, b) => b[1].used - a[1].used);
    for (const [k] of list.slice(keep)) if (k !== mus?.path && k !== amb?.path) files.delete(k);
  }
  const clipKey = (path, start) => `${path}@${start}`;
  function evict(P, keep) {
    if (P.bytes <= P.cap) return;
    for (const [k, c] of [...P.m].sort((a, b) => a[1].used - b[1].used)) {
      if (P.bytes <= P.cap) break;
      if (c.buf && k !== keep) { P.m.delete(k); P.bytes -= c.bytes; }
    }
  }
  function forget(P, prefix) { for (const [k, c] of P.m) if (k.startsWith(prefix)) { P.m.delete(k); P.bytes -= c.bytes; c.gone = true; } }
  function store(P, k, c, chans) {
    const bc = bufCtx(); if (c.gone || !bc) { if (P.m.get(k) === c) P.m.delete(k); return null; }
    c.buf = toBuffer(bc, chans); c.bytes = chans.length * chans[0].length * 4; P.bytes += c.bytes; c.job = null;
    evict(P, k); return c.buf;
  }
  // Background decoding, a slice per turn of the event loop so frames are not held up.
  const jobs = []; let working = false;
  function work() {
    working = false;
    const clock = () => (globalThis.performance ? performance.now() : Date.now()), t0 = clock();
    const budget = jobs[0]?.urgent ? MIX.decodeUrgentMs : MIX.decodeIdleMs;
    while (jobs.length) {
      const j = jobs[0], c = j.c;
      if (c.job !== j || c.gone) { jobs.shift(); if (c.job === j) { j.cur.close(); c.job = null; j.done(null); } continue; }
      const k = Math.min(j.n - j.w, Math.round(MIX.decodeSliceSec * RATE));
      j.cur.read(j.out, j.w, k); j.w += k;
      if (j.w >= j.n) { jobs.shift(); j.cur.close(); j.done(store(j.P, j.k, c, j.out)); }
      if (clock() - t0 > budget) break;
    }
    if (jobs.length) { working = true; setTimeout(work, jobs[0].urgent ? 0 : 16); }
  }
  function finish(j) { j.cur.read(j.out, j.w, j.n - j.w); j.w = j.n; j.cur.close(); const b = store(j.P, j.k, j.c, j.out); j.done(b); return b; }
  // -> entry {buf, p}. mode: 'now' decodes synchronously when it can, 'soon' and 'later' decode in the background.
  function clip(pool, path, start, dur, mode = 'now') {
    const P = pools[pool], k = clipKey(path, start);
    let c = P.m.get(k);
    if (c) {
      c.used = ++tick;
      if (c.job && mode === 'now') finish(c.job);
      else if (c.job && mode === 'soon' && !c.job.urgent) { c.job.urgent = true; jobs.splice(jobs.indexOf(c.job), 1); jobs.unshift(c.job); }
      return c;
    }
    c = { buf: null, bytes: 0, used: ++tick, job: null, p: null }; P.m.set(k, c);
    const s0 = Math.round(start * RATE), n = Math.max(1, Math.round(dur * RATE));
    const begin = S => {
      if (!S || c.gone) { if (P.m.get(k) === c) P.m.delete(k); return null; }
      if (!codec.cursor) return codec.slice(S, s0, n).then(ch => store(P, k, c, ch), err => { P.m.delete(k); return fail(path, err); });
      if (mode === 'now' || offline) return store(P, k, c, codec.slice(S, s0, n));
      return new Promise(done => {
        const out = []; for (let i = 0; i < S.ch; i++) out.push(new Float32Array(n));
        c.job = { P, k, c, out, n, w: 0, cur: codec.cursor(S, s0), done, urgent: mode === 'soon' };
        if (c.job.urgent) jobs.unshift(c.job); else jobs.push(c.job);
        if (!working) { working = true; setTimeout(work, 0); }
      });
    };
    const S = files.get(path)?.S;
    c.p = Promise.resolve(S ? begin(S) : load(path).then(begin));
    return c;
  }
  const vpath = ch => `voice/${ch}.ogg`;
  const vclip = (f, mode) => clip('voice', vpath(f.ch), f.e[0], f.e[1], mode);
  function loadPack(ch) {
    if (!bank.voice[ch]) return Promise.resolve(null);
    let P = packs.get(ch);
    if (!P) {
      P = { index: null }; packs.set(ch, P);
      P.p = Promise.resolve().then(() => fetchJson(`voice/${ch}.json`)).then(ix => (P.index = ix))
        .catch(err => { packs.delete(ch); return fail(ch, err); });
    }
    return Promise.all([P.p, load(vpath(ch))]).then(r => r[0]);
  }
  function find(ch, id) {
    let ix = packs.get(ch)?.index, e = ix?.lines[id];
    if (e) return { ch, e, ix, id };
    ix = packs.get('barks')?.index; e = ix?.lines[id];
    return e ? { ch: 'barks', e, ix, id } : null;
  }
  // Lines mostly play in the order they were written, so the next few are decoded ahead.
  function prefetch(ch, id, n = MIX.voiceAhead) {
    const P = packs.get(ch), ix = P?.index; if (!ix || capture || ch === 'barks') return;
    const ids = P.order || (P.order = Object.keys(ix.lines));
    const i = id == null ? -1 : ids.indexOf(id);
    for (let k = i + 1; k <= i + n && k < ids.length; k++) vclip({ ch, e: ix.lines[ids[k]] }, 'later');
  }
  function warm(names) {
    for (const n of names) { const v = bank.sfx[n]?.[0]; if (v) clip('sfx', bank.files[v[0]], v[1], v[2], 'later'); }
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
  // A stereo panner drops a centred mono source by 3 dB. Make that up, so placed and unplaced sounds match.
  const makeup = new Map();
  function panner(v, dest) {
    if (!ctx.createStereoPanner) return dest;
    let m = makeup.get(dest); if (!m) makeup.set(dest, m = gain(Math.SQRT2, dest));
    const p = ctx.createStereoPanner(); p.pan.value = clamp(v, -1, 1); p.connect(m); return p;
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
    // Rounds the One stopped, hitting the floor together.
    if (name === 'shell' && bank.sfx.bullets_drop && valid(p.pos) && game()?.combat?.bullets?.some?.(b => b.dropped && valid(b.pos) && Math.hypot(b.pos[0] - p.pos[0], b.pos[2] - p.pos[2]) < 0.5)) return ['bullets_drop', 'bullets_drop'];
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
      const who = p.who || (valid(p.pos) ? actorAt(p.pos) : game()?.player)?.cast;
      if ((p.female || CAST[who]?.[2] === 'f') && bank.sfx[name + '_f']) return [name + '_f', name];
    }
    return [name, name];
  }
  function kill(v, fade = MIX.stealFadeSec) {
    if (!v || v.dead) return; v.dead = true;
    if (!v.src) return;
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
    if (!running() && !starting()) return null;   // interrupted: queued one-shots would all burst out on return
    if (!p.loop && t - (lastAt[id] ?? -1) < (R.gap ?? MIX.retriggerSec)) { stats.dropped++; return null; }
    // Mashed by a set piece: let the sound that is already playing carry on.
    if (R.hold && !p.loop && voices.some(v => !v.dead && v.base === base && t - v.t < v.dur * R.hold)) { stats.dropped++; return null; }
    const sp = valid(p.pos) && !R.ui ? place(p.pos, R) : null;
    if (sp && sp.g < 0.01 && !p.loop) return null;
    let i = Number.isInteger(p.variant) ? Math.abs(p.variant) % vars.length : Math.floor(Math.random() * vars.length);
    if (p.variant == null && vars.length > 1 && i === lastVar[id]) i = (i + 1) % vars.length;
    const [fi, start, dur] = vars[i];
    const C = clip('sfx', bank.files[fi], start, dur, dur <= MEM.syncSec || p.now ? 'now' : 'soon'), buf = C.buf;
    if (!buf) {
      // Long or not yet fetched: play as soon as it is decoded, unless that is too late to matter.
      if (!p.loop) lastAt[id] = t;
      const e0 = epoch;
      C.p.then(b => {
        let v = null;
        if (b && e0 === epoch && (p.loop || ctx.currentTime - t < MIX.sfxLateSec)) { delete lastAt[id]; v = play(name, { ...p, variant: i, now: true }, auto); }
        p.onLate?.(v);
      });
      return null;
    }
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
    lastVar[id] = i;
    const jit = R.j ?? MIX.pitchJitter;
    let rate = clamp(num(p.rate, 1), 0.25, 4) * (jit ? 1 + (Math.random() * 2 - 1) * jit : 1);
    if (id !== base && base === 'step_run' && !id.startsWith('step_run')) rate *= 1.06;
    if (R.streak || p.streak) {
      const s = streak[id] ||= { n: -1, t: -9 }; s.n = t - s.t < MIX.streakResetSec ? Math.min(MIX.streakMaxSteps, s.n + 1) : 0; s.t = t;
      rate *= 2 ** (STEPS[s.n] / 24);
    }
    if (base === 'lightning_rifle' && name === 'emp') { p = { ...p, vol: 0.9 }; rate /= 1.4; }
    if (base === 'bullets_drop' && name === 'shell') p = { ...p, vol: 1 };
    let trim = R.g * clamp(num(p.vol, 1), 0, 4) * (jit ? dbg((Math.random() * 2 - 1) * MIX.gainJitterDb) : 1);
    // Rapid fire and crowds: each further copy of a sound sits a little lower.
    if (!p.loop && !R.ui) { let k = 0; for (const v of voices) if (!v.dead && v.base === base && t - v.t < 0.4) k++; if (k) trim /= Math.sqrt(1 + MIX.crowdDuck * k); }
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
    if (p.loop) { src.loop = true; src.start(at, p.scatter ? Math.random() * dur : 0); g.gain.setTargetAtTime(amp, at, 0.1); }
    else src.start(at);
    const v = { src, g, pn, base, id, p: R.p, amp, trim, rate, bend, loop: !!p.loop, pos: sp ? p.pos : null, R, t: at, dur: dur / rate };
    src.onended = () => { v.dead = true; g.disconnect(); send?.disconnect(); pn?.disconnect(); v.src = null; };
    voices.push(v); stats.played++;
    if (R.duck && amp > 0.3) { duck(); hitDuck = Math.max(hitDuck, R.duck * Math.min(1, amp)); hitAt = t; duck(); }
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

  // ------------------------------------------------------------ streaming
  function stream(S, o2) {
    const st = createStream(ctx, S.codec || codec, S, { chunk: MIX.streamChunkSec, ahead: offline ? ctx.length / ctx.sampleRate : MEM.aheadSec, slice: MIX.decodeSliceSec, ...o2 });
    st.pump(offline); streams.push(st); return st;
  }
  // Runs on its own clock, so title music and ducking work where update() is never called.
  function pulse() {
    if (!ctx) return;
    guard();
    if (streams.length) streams = streams.filter(s => s.pump());
    duck();
  }
  // Survive interruptions (calls, Siri, app switching). audio-session.js owns unlocking; this only helps it along.
  function guard() {
    if (offline || !ctx.resume) return;
    const wall = Date.now(), hidden = away || !!globalThis.document?.hidden;
    if (ctx.state !== 'running') {
      wasDown = true;
      if (!hidden && ctx.state !== 'closed' && wall - watch.tried > 1000) { watch.tried = wall; try { ctx.resume()?.catch?.(() => {}); } catch { /* needs a gesture */ } }
      return;
    }
    if (wasDown) { wasDown = false; recovered(); }
    if (hidden) { watch.armed = true; watch.at = wall; return; }
    if (ctx.currentTime !== watch.t) { watch.t = ctx.currentTime; watch.at = wall; return; }
    // Some iOS versions report 'running' with a frozen clock after an interruption.
    if (watch.armed && wall - watch.at > 1500 && ctx.suspend) {
      watch.armed = false; watch.tried = watch.at = wall;
      try { ctx.suspend().then(() => ctx.resume()).then(recovered, () => {}); } catch { /* ignore */ }
    }
  }
  function recovered() {
    stats.resumes++; watch.armed = true; watch.at = Date.now(); duckKey = ''; duck();
    // The game may have run on while audio was held: rejoin the line where the subtitles are.
    const v = line?.v;
    if (v?.src && !v.done && !paused && line.l.t != null && Math.abs(line.l.t - elapsed(v)) > MIX.voiceDriftSec) {
      hush(v); const l = line.l; line.v = l.t < v.dur - 0.1 ? speak(line.f, l, l.t, l.radio ? N.radio : N.voiceIn, 1, v.pan) || { done: true, dur: v.dur } : { done: true, dur: v.dur };
    }
    if (line && !line.v) beginLine();
  }

  // ------------------------------------------------------------ music
  const layerMix = (v, M) => { const lo = M?.lo ?? MIX.layerLow, hi = M?.hi ?? MIX.layerHigh, u = clamp((v - lo) / (hi - lo), 0, 1); return u * u * (3 - 2 * u); };
  const layerGain = (M, i, mix) => (i ? mix : M.layers.length > 1 ? 1 - (M.thin ?? 0.2) * mix : M.swell ? dbg(-M.swell * (1 - mix)) : 1);
  const effLevel = () => (autoLevel == null ? level : Math.max(level, autoLevel));
  function fadeOut(g, fade) { const t = ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + Math.max(0.02, fade)); }
  function fadeIn(g, v, t, fade) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + Math.max(0.02, fade)); }

  function startMusic(id, p) {
    const M = bank.music[id]; if (!M) return;
    const path = `music/${id}.ogg`, fade = Math.max(0, num(p.fade, M.fade ?? MIX.musicFadeSec));
    if (mus && !files.get(path)?.S) stopMusic(Math.max(fade, 1.5));   // never hold the old cue over a new scene
    load(path).then(S => {
      if (!S || !ctx || wantMusic.id !== id || mus?.id === id) return;
      const t = ctx.currentTime + 0.03, mix = layerMix(effLevel(), M);
      stopMusic(fade);
      const out = gain(0, N.musicLp); fadeIn(out, (M.gain ?? 1) * num(p.vol, 1), t, M.once ? Math.min(fade, 0.3) : fade);
      const layers = M.layers.map((_, i) => ({ g: gain(layerGain(M, i, mix), out) }));
      const st = stream(S, { layers: M.layers, len: M.len, offset: Math.max(0, num(p.offset, 0)) % M.len, loop: !M.once, dest: layers.map(l => l.g), at: t });
      mus = { id, M, path, out, layers, st, mix, at: 0 };
      trimFiles('music/', codec.cursor ? MEM.files : 1);
    });
  }
  function stopMusic(fade = MIX.musicFadeSec) {
    if (!mus) return; const m = mus; mus = null;
    fadeOut(m.out, fade); m.st.stop(fade + 0.1);
  }
  function applyLevel() {
    if (!mus || (mus.layers.length < 2 && !mus.M.swell)) return;
    const mix = layerMix(effLevel(), mus.M), t = ctx.currentTime;
    if (Math.abs(mix - mus.mix) < 0.03 && !(mix !== mus.mix && (mix === 0 || mix === 1))) return;
    let at = t;
    if (MIX.layerQuantize && mus.M.bar && mus.layers.length > 1) {
      const b = mus.M.bar / 2, w = b - (Math.max(0, t - mus.st.t0) % b);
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
    if (amb && !files.get(path)?.S) stopAmb(fade);
    load(path).then(S => {
      if (!S || !ctx || wantAmb.id !== id || amb?.id === id) return;
      const t = ctx.currentTime + 0.03;
      stopAmb(fade);
      const g = gain(0, N.ambLp); fadeIn(g, (M.gain ?? 1) * num(p.vol, 1), t, fade);
      const st = stream(S, { layers: [M.off], len: M.len, offset: Math.random() * M.len, dest: [g], at: t });
      amb = { id, path, g, st }; spotT = 2 + Math.random() * 4;
      trimFiles('amb/', codec.cursor ? MEM.files : 1);
    });
  }
  function stopAmb(fade = MIX.ambFadeSec) {
    if (!amb) return; const a = amb; amb = null;
    fadeOut(a.g, fade); a.st.stop(fade + 0.1);
  }

  // ------------------------------------------------------------ dialogue
  // -> a playing voice, or null while its audio is still decoding.
  function speak(f, l, offset, dest, amp = 1, pan = 0, then) {
    const dur = f.e[1]; if (offset >= dur - 0.05) return null;
    const C = vclip(f, dur - offset <= MEM.syncSec ? 'now' : 'soon'), buf = C.buf;
    if (!buf) { if (then) C.p.then(b => b && then()); return null; }
    const src = ctx.createBufferSource(); src.buffer = buf;
    const g = gain(amp, pan ? panner(pan, dest) : dest); src.connect(g);
    const t = ctx.currentTime;
    if (offset > 0) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + 0.02); }
    src.start(t, offset);
    const v = { src, g, l, f, t0: t - offset, dur, amp, pan, done: false };
    src.onended = () => {
      v.done = true; g.disconnect(); v.src = null;
      if (f.ch !== 'barks') C.used = -1;   // story lines rarely repeat: first out of the cache
      if (line?.v === v) duckUntil = now() + MIX.duckHoldSec; duck();
    };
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
    if (!line || line.v || !ctx || paused || !running()) return;
    const L0 = line, l = line.l, off = (l.t || 0) > 0.2 ? l.t : 0;
    const a = l.actorRef, pan = valid(a?.pos) && !l.radio ? place(a.pos).pan * MIX.voicePan : 0;
    line.v = speak(line.f, l, off, l.radio ? N.radio : N.voiceIn, 1, pan, L0.wait ? null : () => { if (line === L0 && (l.t || 0) < MIX.voiceLateSec) beginLine(); });
    L0.wait = !line.v;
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
    // seconds into the recording as heard, for lip sync
    if (v && l && typeof l === 'object') l.clock = v.done ? v.dur + 1 : t;
    return m;
  }

  // ------------------------------------------------------------ per-frame
  function footstep(a, pos, speed) {
    const g = seenG; if (!g || !a || !MIX.autoSteps || !ctx || paused || a.visible === false) return;
    if (now() - manualStepAt < MIX.manualStepHoldSec && a === g.player) return;
    const d = Math.hypot(pos[0] - L.ear[0], pos[2] - L.ear[2]);
    if (d > MIX.stepRangeM || speed > 14) return;
    let v = MIX.stepGain;
    if (a !== g.player) {
      // Bystanders stay in the background, and a crowd never turns into a clatter.
      const extra = /^(civilian|reddress)/.test(a.cast || '');
      if (d > (extra ? MIX.crowdStepRangeM : MIX.stepRangeM) || now() - otherStepAt < (extra ? 0.3 : 0.09)) return;
      otherStepAt = now(); v = MIX.otherStepGain * (extra ? 0.6 : 1);
    }
    const run = speed > MIX.runSpeed;
    v *= (a.crouch || /crouch|sneak/.test(a.base || '') ? 0.4 : 1) * clamp(0.6 + speed * 0.15, 0.6, 1.3);
    play(run ? 'step_run' : 'step', { pos, surface: a.surface === 'concrete' ? undefined : a.surface, vol: v }, true);   // 'concrete' is also the default of actors moved by script
  }
  // Set pieces often steer actors by script. Count those upright and on the floor, not riders or leapers.
  function onFoot(g, a) {
    if (/sit|lie|drive|ride|fly|fall|hang|swim|kneel|crawl|car/.test(a.base || '') || /leap|vault|jump|dive|fall|fly/.test(a.act?.clip || '')) return false;
    const gr = g.world?.ground?.(a.pos[0], a.pos[1] + 0.2, a.pos[2]);
    return !!gr && Math.abs(gr.y - a.pos[1]) < 0.3;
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
      if (!a.visible || a.mode === 'fly' || a.grounded === false || !(a.speed > 0.5) || a.alive === false) continue;
      if (now() - (seenStep.get(a) ?? -9) < 1.2) continue;
      if (a.mode === 'fixed' && !onFoot(g, a)) continue;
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
    if (!E?.size || !MIX.emitterLoops) return;
    // Only the nearest few sound, so a street of vents does not use up every slot far away.
    const near = [];
    for (const [id, e] of E) {
      const n = EMITTER_LOOPS[e.name]; if (!n || !bank.sfx[n] || !e.o) continue;
      const sc = num(e.o.scale, 1), amt = clamp(num(e.o.intensity, num(e.o.rate, 1)), 0, 1.5) * clamp(num(e.o.opacity, 1) * 1.5, 0.3, 1);
      if (sc < 0.5 || amt <= 0.05 || EMITTER_COVERED[e.name]?.includes(wantAmb.id)) continue;   // a kettle or a cup is silent
      const k = clamp(sc, 0.5, 8), R = rule(n), far = (R.far || 1) * Math.sqrt(k) * 1.3;
      const d = valid(e.o.pos) ? Math.hypot(e.o.pos[0] - L.ear[0], e.o.pos[1] - L.ear[1], e.o.pos[2] - L.ear[2]) : 0;
      if (d > MIX.maxDistM * far * 0.8) continue;
      near.push({ id, e, n, k, far, amt, d: beds.has(id) ? d * 0.8 : d });
    }
    near.sort((a, b) => a.d - b.d); near.length = Math.min(near.length, MIX.maxEmitterLoops);
    for (const [id, v] of beds) if (!near.some(q => q.id === id)) { kill(v, 0.8); beds.delete(id); }
    for (const { id, e, n, k, far, amt } of near) {
      let v = beds.get(id);
      if (!v) {
        const vars = bank.sfx[n][0];
        if (clip('sfx', bank.files[vars[0]], vars[1], vars[2], 'later').buf) v = play(n, { loop: true, scatter: true, pos: e.o.pos, vol: amt * (0.8 + 0.1 * k) }, true);
        if (v) { v.R = { ...v.R, far }; beds.set(id, v); }
      }
      if (v) follow(v, e.o.pos);
    }
  }
  function setSlow(s) {
    slow = s; const r = slowRate(), t = ctx.currentTime;
    for (const v of voices) if (v.bend && !v.dead) v.src.playbackRate.setTargetAtTime(v.rate * r, t, 0.02);
    const cut = Math.min(ctx.sampleRate * 0.45, 20000 * (MIX.slowCutHz / 20000) ** slow);
    N.sfxLp.frequency.setTargetAtTime(cut, t, 0.02); N.ambLp.frequency.setTargetAtTime(cut, t, 0.02);
    N.musicLp.frequency.setTargetAtTime(Math.min(ctx.sampleRate * 0.45, 20000 * (MIX.slowMusicCutHz / 20000) ** slow), t, 0.05);
  }
  function stopLoops() { for (const v of loops.values()) kill(v, 0.2); loops.clear(); for (const v of beds.values()) kill(v, 0.3); beds.clear(); }

  const A = {
    attach(c, master) {
      if (ctx || !c) return;
      offline = typeof c.startRendering === 'function';
      build(c, master || c.destination); maker = null; attachedAt = Date.now();
      if (!offline) {
        c.addEventListener?.('statechange', () => pulse());
        globalThis.addEventListener?.('pagehide', () => { away = true; });
        globalThis.addEventListener?.('pageshow', () => { away = false; });
        timer = setInterval(pulse, MIX.pulseMs); timer.unref?.();
      }
      for (const f of bank.files) load(f).then(S => S && warm(WARM_UI));
      for (const ch of packs.keys()) load(vpath(ch)).then(S => S && prefetch(ch));
      if (wantMusic.id !== 'none') startMusic(wantMusic.id, wantMusic);
      if (wantAmb.id !== 'none') startAmb(wantAmb.id, wantAmb);
      beginLine();
    },
    setVolumes(v = {}) { for (const k in vol) if (Number.isFinite(v?.[k])) vol[k] = clamp(v[k], 0, 1); applyVol(); },
    async loadChapter(id) {
      const jobs = [loadPack('barks')];
      if (id !== 'barks') jobs.push(loadPack(id).then(ix => { if (ix && !capture) prefetch(id); }));
      if (!capture) {
        for (const f of bank.files) jobs.push(load(f).then(S => S && warm(WARM_PLAY)));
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
      packs.delete(id); files.delete(vpath(id)); forget(pools.voice, vpath(id) + '@'); drop(`voice/${id}.json`);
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
      waiting.clear();
      barks = [];
      line = f ? { l, f, v: null } : null;
      if (game()?.quick) return;
      beginLine();
      if (f && ctx) prefetch(f.ch, f.id);
    },
    // Combat chatter on its own channel. Never interrupts story dialogue.
    bark(l, f) {
      if (typeof l === 'string') l = { id: l, t: 0 };
      if (!l) return false;
      f ||= find('barks', l.id);
      if (!f) { if (!packs.has('barks')) loadPack('barks'); return false; }
      if (!ctx || paused || !running()) return false;
      const C = vclip(f, f.e[1] <= MEM.syncSec ? 'now' : 'soon');
      if (!C.buf) { const t = now(); waiting.add(l); C.p.then(b => { if (waiting.delete(l) && b && now() - t < 0.5) A.bark(l, f); }); return true; }
      barks = barks.filter(b => !b.done);
      while (barks.length >= MIX.maxBarks) hush(barks.shift(), 0.08);
      const pos = l.actorRef?.pos || l.pos, sp = valid(pos) && !l.radio ? place(pos, { far: 3, floor: 0.5 }) : null;
      const v = speak(f, l, 0, l.radio ? N.radio : N.barkIn, (sp ? sp.g : 1) * (line ? 0.5 : 1), sp ? sp.pan * 0.7 : 0);
      if (v) { barks.push(v); duck(); }
      return !!v;
    },
    stopVoice(l) {
      if (l && waiting.delete(l)) return;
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
        if (old?.pending) return old.h;
        if (old && !old.dead) { if (valid(p.pos)) old.pos = p.pos; if (p.vol != null) { old.trim = old.R.g * num(p.vol, 1); if (!old.pos) to(old.g.gain, old.trim, 0.08); } if (p.rate != null) { old.rate = clamp(num(p.rate, 1), 0.25, 4); to(old.src.playbackRate, old.rate * (old.bend ? slowRate() : 1), 0.08); } return old.h; }
        const h = { stop: fade => A.sfx(name, { id: key, stop: true, fade }), set: q => A.sfx(name, { ...q, id: key, loop: true }) };
        const hold = { h, dead: false, pending: true };
        const gen = game()?.gen, keep = v => { v.h = h; v.gen = gen; loops.set(key, v); };
        loops.set(key, hold);
        const v = play(name, { ...p, onLate: v => { if (loops.get(key) !== hold) kill(v, 0.01); else if (v) keep(v); else loops.delete(key); } });
        if (v) keep(v); else if (!ctx || (!running() && !starting()) || !bank.sfx[resolve(name, p)[0]]) loops.delete(key);
        return h;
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
      if (g !== seenG) { const first = !seenG; seenG = g; steps = new WeakMap(); seenStep = new WeakMap(); manualBullet = false; spaceKey = ''; autoLevel = null; if (ctx && !first) { epoch++; stopLoops(); } }
      if (valid(listener?.pos)) listen(listener.pos, listener.fwd, g);
      scale = clamp(num(state?.scale, 1), 0, 1.5);
      if (g && g.state && g.state !== 'play' && g.state !== 'idle') scale = 1;
      if (!ctx) { if (g?.line) A.mouth(g.line); return; }
      if (streams.length) streams = streams.filter(s => s.pump());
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
      if (loops.size) for (const [k, v] of loops) { if (v.dead) loops.delete(k); else if (v.gen != null && g?.gen !== v.gen) { kill(v, 0.3); loops.delete(k); } else if (v.pos) follow(v, v.pos); }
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
        vclip(line.f, 'now');
        line.v = speak(line.f, l, held, l.radio ? N.radio : N.voiceIn) || { done: true, dur };
      }
    },
    stopAll() {
      wantMusic = { id: 'none' }; wantAmb = { id: 'none' }; level = 0.5; autoLevel = null; epoch++; waiting.clear();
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
        const mix = layerMix(num(ch?.level ?? ch, 0.5), M);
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
        duck: N ? N.musicDuck.gain.value : 1, loaded: [...files].filter(([, e]) => e.S).map(([k]) => k), packs: [...packs.keys()],
        codec: codec?.kind || null, mobile, resumes: stats.resumes, streams: streams.length, late: streams.reduce((n, s) => n + s.late, 0),
        pcmMB: { voice: pools.voice.bytes / 2 ** 20, sfx: pools.sfx.bytes / 2 ** 20, stream: streams.reduce((n, s) => n + s.bytes, 0) / 2 ** 20 },
        played: stats.played, dropped: stats.dropped, errors: stats.errors, missing: [...stats.missing], volumes: { ...vol } };
    },
    // Release everything. The page normally keeps one instance for its lifetime.
    dispose() {
      A.stopAll(); clearInterval(timer); timer = null;
      for (const s of streams) s.kill(); streams = [];
      files.clear(); packs.clear(); forget(pools.voice, ''); forget(pools.sfx, '');
      for (const k in irs) delete irs[k];
      try { N?.lim.disconnect(); } catch { /* gone */ }
      ctx = null; N = null;
    },
    get context() { return ctx; },
    get output() { return N?.master || null; },
  };
  return A;
}
export { BANK, REVERBS, MIX };
