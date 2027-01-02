// Audio: voices, layered score, ambience and sound effects on one Web Audio mixer. Must import cleanly in node.
import { TUNE as T } from './tune.js';
import { TEMPO, METER, CHAPTER_CUES } from './cues.js';
import { VOICE, PACKS, CUES } from './manifest.js';
import { readPack, clipBytes, lips, mouthAt, textHash, db, clamp, place, pickVariant, layerMix, nextBar } from './pack.js';
import { spaceFor, impulse } from './space.js';
import { Steps, EMITTER_SOUNDS, surfaceOf, underfoot, gait, waterSounds } from './world.js';
import { behaviour, ALIAS, STREAK, BEAT, toKey, SPRINKLE } from './bank.js';

const ROOT = 'assets/audio/';
const STEP = /^(step|step_run|step_heavy|hoof)$/;

export function createAudio(o = {}) {
  const M = { voice: VOICE, packs: PACKS, cues: CUES, ...o.manifest };
  const capture = !!o.capture;
  const nav = typeof navigator !== 'undefined' ? navigator : {};
  const phone = o.phone ?? (/iPhone|iPad|iPod|Android/i.test(nav.userAgent || '') || (nav.maxTouchPoints > 1 && /Mac/.test(nav.platform || '')) || (nav.deviceMemory || 8) <= 4);
  const url = p => (o.assets?.url ? o.assets.url(ROOT + p) : new URL('../' + ROOT + p, import.meta.url).href);
  const get = o.fetch || (p => fetch(url(p)).then(r => { if (!r.ok) throw new Error(`${r.status} loading ${p}`); return r.arrayBuffer(); }));
  const clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;

  let ctx = null, B = null, paused = false, timer = null, g = null, gen = -1, chapter = null;
  const vol = { master: 0.9, music: 0.6, sfx: 0.85, voice: 1 };
  const ear = { pos: [0, 0, 0], cam: [0, 0, 0], fwd: [0, 0, 1] };
  const packs = new Map(), loading = new Map(), banks = {};
  const stats = { played: 0, dropped: 0, said: 0, missing: new Set() };

  // ------------------------------------------------------------ decoding
  const decoders = {};
  function decoder(rate) {
    if (decoders[rate] !== undefined) return decoders[rate] || ctx;
    const O = typeof OfflineAudioContext !== 'undefined' ? OfflineAudioContext : typeof webkitOfflineAudioContext !== 'undefined' ? webkitOfflineAudioContext : null;
    try { decoders[rate] = O && rate < ctx.sampleRate ? new O(1, 1, rate) : null; } catch { decoders[rate] = null; }
    return decoders[rate] || ctx;
  }
  const raw = (c, buf) => new Promise((ok, no) => { const p = c.decodeAudioData(buf, ok, no); if (p?.catch) p.catch(no); });
  function decode(buf, rate) {
    const d = decoder(rate);
    if (d === ctx) return raw(ctx, buf);
    const spare = buf.slice(0);
    return raw(d, buf).catch(() => { decoders[rate] = null; return raw(ctx, spare); });
  }

  // ------------------------------------------------------------ graph
  const gain = (v = 1, to) => { const n = ctx.createGain(); n.gain.value = v; if (to) n.connect(to); return n; };
  const glide = (p, v, sec = 0.1, at = ctx.currentTime) => { p.cancelScheduledValues(at); p.setTargetAtTime(v, at, Math.max(0.005, sec / 3)); };
  const ramp = (p, v, sec, at = ctx.currentTime) => { p.cancelScheduledValues(at); p.setValueAtTime(p.value, at); p.linearRampToValueAtTime(v, at + Math.max(0.01, sec)); };
  const lowpass = to => { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 20000; f.Q.value = 0.5; f.connect(to); return f; };
  const panner = to => { if (!ctx.createStereoPanner) return null; const p = ctx.createStereoPanner(); p.connect(to); return p; };

  function build(out) {
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -8; lim.knee.value = 6; lim.ratio.value = 8; lim.attack.value = 0.004; lim.release.value = 0.25; lim.connect(out);
    const master = gain(0, lim);
    B = { master, lim };
    B.voice = gain(1, master); B.music = gain(1, master); B.sfx = gain(1, master); B.ui = gain(1, master);
    B.musicDuck = gain(1, B.music); B.musicTone = lowpass(B.musicDuck); B.musicIn = gain(1, B.musicTone);
    B.sfxDuck = gain(1, B.sfx); B.sfxIn = gain(1, B.sfxDuck);
    B.amb = gain(1, B.sfx); B.ambDuck = gain(1, B.amb); B.ambIn = gain(1, B.ambDuck);
    B.verb = gain(1, B.sfxDuck); B.send = gain(0); B.voiceSend = gain(T.voiceReverb, B.send);
    B.sfxIn.connect(B.send);
    B.verbs = [];
  }
  function levels(now) {
    if (!B) return;
    const set = (n, v) => (now ? (n.gain.value = v) : glide(n.gain, v, T.volumeFadeSec));
    set(B.master, vol.master * T.masterGain); set(B.voice, vol.voice * T.voiceGain); set(B.music, vol.music * T.musicGain);
    set(B.sfx, vol.sfx * T.sfxGain); set(B.ui, vol.sfx * T.uiGain); set(B.amb, T.ambGain / T.sfxGain);
  }

  // ------------------------------------------------------------ reverb
  let space = { kind: 'none', wet: 0 };
  const irs = {};
  function setSpace(s) {
    if (!T.on.reverb) s = { kind: 'none', wet: 0 };
    if (s.kind === space.kind && Math.abs(s.wet - space.wet) < 0.01) return;
    const same = s.kind === space.kind; space = s;
    glide(B.send.gain, s.kind === 'none' ? 0 : s.wet * T.reverbSend, T.reverbFadeSec);
    if (same || s.kind === 'none') return;
    let ir = irs[s.kind];
    if (!ir) { const ch = impulse(s.kind, ctx.sampleRate, phone ? 2 : 3.6); ir = irs[s.kind] = ctx.createBuffer(2, ch[0].length, ctx.sampleRate); ch.forEach((c, i) => ir.getChannelData(i).set(c)); }
    const c = ctx.createConvolver(); c.normalize = false; c.buffer = ir;
    const out = gain(0, B.verb); B.send.connect(c); c.connect(out); glide(out.gain, 1, T.reverbFadeSec);
    for (const v of B.verbs) { glide(v.out.gain, 0, T.reverbFadeSec); setTimeout(() => { try { B.send.disconnect(v.c); v.out.disconnect(); } catch {} }, T.reverbFadeSec * 3000); }
    B.verbs = [{ c, out }];
  }

  // ------------------------------------------------------------ ducking
  let impactUntil = 0, duckKey = '';
  function duck() {
    if (!B) return;
    const now = ctx.currentTime, on = T.on.ducking;
    const live = [...talking.values()].filter(v => !v.ended || now < v.holdUntil);
    const story = live.find(v => !v.bark), sung = live.some(v => v.sung), bark = live.length > 0;
    let m = !on ? 0 : sung ? T.duckSungDb : story ? T.duckMusicDb : bark ? T.duckBarkDb : 0;
    if (on && now < impactUntil) m = Math.min(m, T.duckImpactDb);
    if (paused) m = Math.min(m, T.pauseMusicDb);
    const a = !on ? 0 : story ? T.duckAmbDb : 0, s = !on ? 0 : sung ? T.duckSfxSungDb : story ? T.duckSfxDb : 0;
    const key = `${m}|${a}|${s}|${paused}`; if (key === duckKey) return;
    const down = m < (B.duckNow || 0); B.duckNow = m; duckKey = key;
    const t = down ? T.duckAttackSec : T.duckReleaseSec;
    glide(B.musicDuck.gain, db(m), t); glide(B.ambDuck.gain, db(a), t); glide(B.sfxDuck.gain, db(s), t);
    glide(B.musicTone.frequency, paused ? T.pauseCutoffHz : 20000, 0.3);
  }

  // ------------------------------------------------------------ loading
  function fetchPack(name) {
    if (packs.has(name)) return Promise.resolve(packs.get(name));
    if (loading.has(name)) return loading.get(name);
    const p = get(`voice/${name}.mp3`).then(buf => {
      const pk = readPack(buf); pk.name = name; pk.ids = Object.keys(pk.index.clips); pk.dec = new Map();
      if (loading.get(name) === p) packs.set(name, pk);
      return pk;
    }).finally(() => { if (loading.get(name) === p) loading.delete(name); });
    loading.set(name, p); return p;
  }
  function fetchBank(name) {
    if (!M.packs[name]) return Promise.resolve(null);
    return (banks[name + 'P'] ||= get(`${name}.mp3`).then(buf => (banks[name] = readPack(buf))).catch(e => { banks[name + 'P'] = null; console.warn('audio:', e.message); return null; }));
  }
  const cuesOf = ch => (CHAPTER_CUES[ch] || '').split(' ').filter(c => M.cues[c]);
  const within = (p, sec) => Promise.race([p, new Promise(r => setTimeout(r, sec * 1000))]);

  async function load(ch) {
    if (ch !== 'barks' || !chapter) chapter = ch;
    const jobs = [];
    if (M.voice[ch]) jobs.push(fetchPack(ch).then(pk => { if (ctx) warm(pk, pk.ids[0], ch === 'barks' ? 6 : T.preloadLines); }).catch(e => console.warn('audio:', e.message)));
    jobs.push(fetchBank('sfx').then(() => { if (ctx && !capture) prime(); }), fetchBank('amb'));
    if (!capture) for (const c of cuesOf(ch).slice(0, phone ? 1 : 2)) jobs.push(within(cueBytes(c).catch(() => {}), 4));
    await Promise.all(jobs);
  }
  function unload(ch) {
    if (ch === 'barks') return;
    for (const v of [...talking.values()]) if (v.ch === ch) endLine(v, true);
    packs.delete(ch); loading.delete(ch);
    if (chapter === ch) chapter = null;
    for (const id of [...cueData.keys()]) if (id !== want.id && id !== 'title') cueData.delete(id);
  }

  // ------------------------------------------------------------ speech
  const talking = new Map();
  function find(ch, id) {
    let pk = packs.get(ch), c = pk?.index.clips[id];
    if (!c && !pk && ch !== 'barks') { pk = packs.get(chapter); c = pk?.index.clips[id]; }
    return c ? { pk, c } : null;
  }
  const fresh = (c, text) => !c[8] || text === undefined || c[8] === textHash(text);
  function voiceBuf(pk, id) {
    let e = pk.dec.get(id);
    if (e) { pk.dec.delete(id); pk.dec.set(id, e); return e; }
    e = { buf: null }; e.p = decode(clipBytes(pk, pk.index.clips[id]), 24000).then(b => (e.buf = b), err => { pk.dec.delete(id); throw err; });
    e.p.catch(() => {});
    pk.dec.set(id, e);
    const most = pk.name === 'barks' ? (phone ? 10 : 24) : phone ? 6 : 10;
    while (pk.dec.size > most) pk.dec.delete(pk.dec.keys().next().value);
    return e;
  }
  function warm(pk, id, n) {
    const i = pk.ids.indexOf(id); if (i < 0) return;
    for (const k of pk.ids.slice(i, i + n)) voiceBuf(pk, k);
  }
  function startLine(v, from, wait = 0) {
    const s = ctx.createBufferSource(); s.buffer = v.buf;
    s.connect(v.out); v.src = s; v.t0 = ctx.currentTime + wait - from;
    s.onended = () => { if (v.src === s) { v.src = null; v.done = true; } };
    s.start(wait ? ctx.currentTime + wait : 0, clamp(from, 0, Math.max(0, v.buf.duration - 0.01)));
  }
  // Songs keep time: a line follows on from the one before it, or comes in on the beat of a rhythm game or the score when they share a tempo.
  let chain = null;
  function onBeat(c) {
    const S = c[9], prev = chain; chain = null;
    if (!S || !T.on.syncSongs) return 0;
    const beat = 60 / S[0], now = ctx.currentTime;
    if (prev && prev.bpm === S[0] && now - prev.at < T.songChainSec) {
      let at = prev.at - S[1];
      while (at < now - 0.04) at += beat;
      const v = prev.v; if (v.src) { const s = v.src, end = Math.max(now, at + S[1]); ramp(v.out.gain, 0, 0.08, end - 0.04 > now ? end - 0.04 : now); try { s.stop(end + 0.1); } catch {} }
      return Math.max(0, at - now);
    }
    let at, grid = beat; const G = g?.ui?.game, N = G?.kind === 'rhythm' ? G.lane?.notes : null, gap = N?.length > 1 ? N[1].t - N[0].t : 0;
    if (gap > 0 && Math.round(gap / beat) >= 1 && Math.abs(gap - Math.round(gap / beat) * beat) < 0.01) { grid = gap; at = G.t - N[0].t + S[1]; }
    else if (Math.abs((TEMPO[want.id] || 0) - S[0]) > 1) return 0;
    else if (cur?.id === want.id) at = (now - cur.t0) * cur.rate + S[1];
    else if (want.o.sync) at = clock() - want.at - (typeof want.o.sync === 'number' ? want.o.sync : T.rhythmLeadSec) + S[1];
    else return 0;
    const w = nextBar(at, grid); return w > grid - 0.02 ? 0 : w;
  }
  function placeLine(v, now) {
    const a = v.line.by; let gn = v.bark ? T.barkGain : 1, pan = 0;
    if (a?.pos && g) {
      const p = place(ear, a.pos, T, 2);
      gn *= clamp(1 - (p.dist - 8) / T.voiceFarM, v.bark ? 0.4 : T.voiceMinGain, 1);
      pan = p.pan * T.voicePanWidth / T.panWidth;
    }
    if (now) { v.out.gain.value = gn; if (v.pan) v.pan.pan.value = pan; }
    else { glide(v.out.gain, gn, 0.2); if (v.pan) glide(v.pan.pan, pan, 0.2); }
  }
  function say(ch, line) {
    if (!line) return;
    if (!g && line.by?.g) g = line.by.g;
    const bark = !!line.bark || ch === 'barks', f = find(bark ? 'barks' : ch, line.id);
    if (!f || !fresh(f.c, line.text)) return;
    const L = lips(f.c, line.text); line.words = L.words;
    if (!ctx || capture) return;
    if (line.dur < f.c[2] * 0.5 && line.dur <= 0.15) return;   // quick test runs
    for (const v of [...talking.values()]) {
      if (bark && !v.bark && !v.ended) return;                  // a shout never talks over the story
      if (!v.ended) endLine(v, true);
    }
    const v = { line, ch: f.pk.name, c: f.c, bark, sung: !!(f.c[7] & 1) || !!line.sung, asked: ctx.currentTime, ended: false, holdUntil: 0 };
    v.pan = panner(B.voice); v.out = gain(0, v.pan || B.voice);
    if (!v.sung && line.fx !== 'muffled') v.out.connect(B.voiceSend);
    talking.set(line, v); placeLine(v, true); duck();
    const e = voiceBuf(f.pk, line.id);
    const go = buf => {
      if (v.ended || !talking.has(line)) return;
      v.buf = buf; const late = ctx.currentTime - v.asked;
      if (late > f.c[2]) return endLine(v, true);
      if (paused) { v.held = 0; return; }
      v.lag = v.sung ? onBeat(f.c) : 0; if (!v.sung && !bark) chain = null;
      startLine(v, late > T.voiceLateSec && !f.c[9] ? Math.max(0, line.t || 0) : 0, v.lag); stats.said++;
      if (f.c[9]?.[2]) chain = { bpm: f.c[9][0], at: v.t0 + f.c[9][2], v };
    };
    if (e.buf && f.c[9] && !chain) setTimeout(() => go(e.buf), 30);   // a rhythm game often starts in the same tick
    else if (e.buf) go(e.buf); else e.p.then(go, () => endLine(v, true));
    if (!bark) { const i = f.pk.ids.indexOf(line.id); warm(f.pk, f.pk.ids[i + 1], T.preloadLines); }
  }
  function endLine(v, cut) {
    if (v.ended && !cut) return;
    const now = ctx.currentTime, at = v.src ? now - v.t0 : v.held ?? 0;
    v.ended = true; v.holdUntil = now + (cut ? 0.15 : v.sung ? T.sungHoldSec : T.duckHoldSec);
    const early = v.c[2] - at > 0.25 + (v.lag || 0) + (v.c[9] ? 0.6 : 0);
    if ((cut || early) && chain?.v === v) chain = null;
    if (cut && v.buf) v.cut = true;
    if (v.src && (cut || early)) {
      const s = v.src; v.src = null; ramp(v.out.gain, 0, T.hushFadeSec); try { s.stop(now + T.hushFadeSec + 0.02); } catch {}
    } else if (v.src) { const s = v.src; try { s.stop(now + T.tailSec + 1); } catch {} }
    duck();
  }
  function hush(line) {
    if (line) { const v = talking.get(line); if (v) endLine(v, false); return; }
    for (const v of talking.values()) endLine(v, true);
    chain = null; stopLoops();
  }
  function clipOf(line) {
    if (!line) return null;
    const v = talking.get(line); if (v) return v;
    const f = find(line.bark ? 'barks' : line.chapter || g?.chapter?.id || chapter, line.id);
    return f && fresh(f.c, line.text) ? f : null;
  }
  // Measured phonemes, stress, loudness and pitch of a line, for engine/speech.js.
  function speech(line) { const f = clipOf(line); if (!f) return null; const S = lips(f.c, line.text).speech; return S.segs.length ? S : null; }
  function mouth(line) {
    const v = clipOf(line); if (!v) return null;
    const L = lips(v.c, line.text); if (!line.words) line.words = L.words;
    let t = line.t || 0;
    if (v.line && ctx) {
      if (v.cut || v.done) t = Math.max(t, L.speech.dur + 1);
      else if (paused) { if (v.held !== undefined) t = v.held; }
      else if (v.src) t = ctx.currentTime - v.t0 - Math.min(0.1, ctx.outputLatency || 0) * 0.5;
      else if (!v.buf && !v.ended && ctx.currentTime - v.asked < T.voiceLateSec) t = -1;
    }
    line.heard = t;
    const m = mouthAt(L, t + T.lipLeadSec); line.viseme = m.viseme; return m.open;
  }

  // ------------------------------------------------------------ effects
  const cache = new Map(); let cacheBytes = 0;
  const live = [], loops = new Map(), memo = {};
  function sfxBuf(key, c) {
    let e = cache.get(key);
    if (e) { cache.delete(key); cache.set(key, e); return e; }
    e = { buf: null, size: 0 };
    e.p = decode(clipBytes(banks.sfx, c), phone ? 24000 : 32000).then(b => {
      e.buf = b; e.size = b.length * b.numberOfChannels * 4; cacheBytes += e.size;
      const most = (phone ? T.sfxCacheMbPhone : T.sfxCacheMb) * 2 ** 20;
      for (const [k, x] of cache) { if (cacheBytes <= most) break; if (x.buf && x !== e) { cache.delete(k); cacheBytes -= x.size; } }
      return b;
    });
    e.p.catch(() => cache.delete(key));
    cache.set(key, e); return e;
  }
  let primed = false;
  function prime() {
    if (primed || !banks.sfx || !ctx) return; primed = true;
    const names = Object.keys(banks.sfx.index.clips).filter(n => /^(ui_|prompt|punch|slap|smack|whoosh|jump|land|pickup|clang|cloth|step\.|hoof|step_heavy)/.test(n));
    const q = names.flatMap(n => banks.sfx.index.clips[n].slice(0, phone ? 1 : 2).map((c, i) => [n + i, c]));
    const next = () => { const x = q.shift(); if (x) sfxBuf(...x).p.then(next, next); };
    next(); next();
  }
  // Which recordings answer to a name, and any extra layer that goes with it.
  function resolve(name, o) {
    const C = banks.sfx?.index.clips; if (!C) return null;
    name = C[name] || C[name + '.grass'] ? name : ALIAS[name] || name;
    const a = o.actor || (!o.pos && g?.player) || null;
    const surf = () => (o.surface ? surfaceOf(o.surface) : a ? underfoot(a, g?.world) : 'grass');
    if (name === 'step' || name === 'step_run') return { id: `step.${surf()}`, name, rate: name === 'step_run' ? 1.06 : 1, vol: name === 'step_run' ? 1.15 : 1 };
    if (name === 'step_heavy') return { id: C.step_heavy ? 'step_heavy' : `step.${surf()}`, name, also: [`step.${surf()}`, 0.7, 0.85] };
    if (name === 'hoof') { const s = surf(); return { id: C[`hoof.${s}`] ? `hoof.${s}` : 'hoof', name, also: /mud|water/.test(s) ? [`step.${s}`, 0.6, 1.1] : null }; }
    if (name === 'land' || name === 'land_heavy') {
      const G = a && !o.auto ? gait(a) : null, heavy = name === 'land_heavy' || G?.gain > 1.2;
      return { id: heavy ? 'land_heavy' : 'land', name, vol: heavy && name === 'land' ? 0.7 : 1, also: [`step.${surf()}`, 0.9, 0.9] };
    }
    if (g?.ui?.game && !o.loop) {
      if (C[name + '.tap']) return { id: name + '.tap', name };   // one knock per tap
      // A long sound on every beat of a rhythm game would pile up.
      const B = g.ui.game.kind === 'rhythm' && o.rate && BEAT[name];
      if (B) return { id: B[0], name: B[0], vol: B[1], rate: B[2], beat: true };
    }
    return C[name] ? { id: name, name } : null;
  }

  function sound(name, o = {}) {
    o = o || {};
    if (o.stop !== undefined) { stopLoop(o.stop === true ? name : o.stop, o.fade); return; }
    if (g && g.gen !== gen && g === update.g) { gen = g.gen; steps.clear(); stopLoops(); }
    if (!ctx || capture || !name) return;
    if (!banks.sfx) { const t = clock(); fetchBank('sfx').then(b => { if (b && (o.loop || clock() - t < T.lateDropSec)) sound(name, o); }); return; }
    if (STEP.test(name) && !o.auto) steps.hold(o.actor || 'player');
    if (o.delay > 0) { const G = g, era = G?.gen; setTimeout(() => { if (G === g && G?.gen === era) sound(name, { ...o, delay: 0 }); }, o.delay * 1000); return; }
    const R = resolve(name, o);
    if (!R || !banks.sfx.index.clips[R.id]) { stats.missing.add(name); return; }
    if (R.also && banks.sfx.index.clips[R.also[0]] && !o.loop) play({ id: R.also[0], name: R.name, rate: R.also[2], vol: R.also[1] * (R.vol || 1), layer: true }, o);
    return play(R, o);
  }

  function play(R, o) {
    const H = behaviour(R.name), now = ctx.currentTime, C = banks.sfx.index.clips[R.id];
    if (paused && !H.ui && !o.loop) return;
    const st = (memo[R.id] ||= { at: -9, n: 0 });
    if (!o.loop && now - st.at < Math.max(T.minGapSec, H.gap || 0)) { stats.dropped++; return; }
    const pos = o.pos || (o.auto && o.actor === g?.player ? null : o.actor?.pos);
    const range = o.range || H.far || H.near || 1;
    const P = pos && !H.ui ? place(ear, pos, T, range) : { gain: 1, pan: o.pan || 0, cut: 0 };
    if (P.gain < 0.01 && !o.loop) return;
    if (!o.loop) {
      for (let i = live.length - 1; i >= 0; i--) if (live[i].end < now) live.splice(i, 1);
      const same = live.filter(v => v.id === R.id);
      if (same.length >= (H.max || T.maxSame)) kill(same[0]);
      if (live.length >= (phone ? T.maxVoicesPhone : T.maxVoices)) {
        const pri = H.pri ?? 1; let worst = live[0];
        for (const v of live) if (v.pri < worst.pri || (v.pri === worst.pri && v.g < worst.g)) worst = v;
        if (worst.pri > pri) { stats.dropped++; return; }
        kill(worst);
      }
    }
    let rate = (o.rate || 1) * (R.rate || 1), gn = (o.vol ?? 1) * (R.vol || 1);
    if (R.beat && H.tonal) {   // the game steps through four pitches; play them as notes of the key
      const k = Math.max(0, Math.round((o.rate - 1) / 0.12)) % 4, song = [...talking.values()].find(v => v.c[9] && !v.ended);
      rate = R.rate * Math.pow(2, (STREAK[k] + toKey(song?.c[9][3] ?? M.cues[cur?.id]?.key)) / 12);
    }
    if (T.on.variation && !H.fixed && !o.loop) { const j = H.jitter ?? 1; rate *= 1 + (Math.random() * 2 - 1) * T.pitchJitter * j; gn *= db((Math.random() * 2 - 1) * T.gainJitterDb * j); }
    if (T.on.fatigue && !o.loop && !o.auto && !H.ui && !H.fixed && !R.layer) {   // hammering one sound gets tiring, so it eases off
      st.heat = Math.max(0, (st.heat || 0) - (now - st.at) * T.fatigueCoolPerSec) + 1;
      gn *= db(-Math.min(T.fatigueMaxDb, Math.max(0, st.heat - T.fatigueAfter) * T.fatigueDb));
    }
    if (H.tonal && T.on.inKey && cur && !o.rate) rate *= Math.pow(2, toKey(M.cues[cur.id]?.key) / 12);
    if (H.streak && T.on.streaks && !o.rate) { st.n = now - st.at < T.streakResetSec ? Math.min(st.n + 1, STREAK.length - 1) : 0; rate *= Math.pow(2, STREAK[st.n] / 12); }
    if (T.on.slowPitch && !H.ui && speed < 0.95) rate *= 1 - T.slowPitch * (1 - speed);
    st.at = now;
    if (H.ends) for (const v of talking.values()) if (v.c[7] & 2) endLine(v, true);
    if (H.big && !R.layer) { impactUntil = now + T.impactHoldSec + Math.min(1.5, C[0][2] * 0.5); duck(); }
    const i = o.variant !== undefined ? o.variant % C.length : pickVariant(st, C.length), c = C[i];
    const v = { id: R.id, pri: H.pri ?? 1, g: gn * P.gain, base: gn, end: now + c[2] / rate + 0.5, pos, actor: o.actor, range, loop: !!o.loop, key: o.key ?? R.name, rate };
    if (v.loop) { stopLoop(v.key, 0.05); loops.set(v.key, v); } else live.push(v);
    const go = buf => {
      if (v.dead) return;
      if (!v.loop && ctx.currentTime - now > T.lateDropSec) { kill(v); return; }
      const bus = H.ui ? B.ui : o.amb ? B.ambIn : B.sfxIn;
      v.pan = panner(bus); v.out = gain(v.loop ? 0 : gn * P.gain, v.pan || bus);
      if (v.pan) v.pan.pan.value = P.pan;
      let head = v.out;
      if (P.cut > 0.15 && !phone) { const f = lowpass(v.out); f.frequency.value = 16000 * Math.pow(T.airCutoffHz / 16000, P.cut); head = f; }
      const s = v.src = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate; s.connect(head);
      if (v.loop) {
        s.loop = true; const pad = c[4] || 0; if (pad) { s.loopStart = pad; s.loopEnd = pad + c[2]; }
        ramp(v.out.gain, gn * P.gain, o.fade ?? 0.4); s.start(0, pad + Math.random() * c[2] * 0.8);
      } else {
        v.end = ctx.currentTime + buf.duration / rate; s.onended = () => { v.dead = true; v.out.disconnect(); v.pan?.disconnect(); }; s.start();
      }
      stats.played++;
    };
    const e = sfxBuf(R.id + i, c);
    if (e.buf) go(e.buf); else e.p.then(go, () => kill(v));
    return v;
  }
  function kill(v, fade = 0.03) {
    v.dead = true; const i = live.indexOf(v); if (i >= 0) live.splice(i, 1);
    if (v.src) { try { ramp(v.out.gain, 0, fade); v.src.stop(ctx.currentTime + fade + 0.03); } catch {} const out = v.out, pan = v.pan; setTimeout(() => { out.disconnect(); pan?.disconnect(); }, fade * 1000 + 100); }
  }
  function stopLoop(key, fade = 0.3) { const v = loops.get(key); if (v) { loops.delete(key); kill(v, fade); } }
  function stopLoops(all) { for (const [k, v] of loops) if (all || !v.emitter) stopLoop(k); }

  // ------------------------------------------------------------ music
  const cueData = new Map(), cueBufs = new Map(), left = {};
  let want = { id: 'none', o: {} }, cur = null, energy = 0.5, asked = false;
  const cueFile = (id, layer) => `music/${id}${layer ? '.hi' : ''}.mp3`;
  function cueBytes(id) {
    if (!cueData.has(id)) {
      const p = Promise.all([get(cueFile(id)), M.cues[id].layer ? get(cueFile(id, 1)) : null]);
      p.catch(() => cueData.delete(id)); cueData.set(id, p);
    }
    return cueData.get(id);
  }
  function cueBuf(id) {
    let e = cueBufs.get(id);
    if (e) { cueBufs.delete(id); cueBufs.set(id, e); return e.p; }
    const rate = phone ? 22050 : 32000;
    e = { p: cueBytes(id).then(bs => Promise.all(bs.map(b => (b ? decode(b.slice(0), rate) : null)))) };
    e.p.catch(() => cueBufs.delete(id)); cueBufs.set(id, e);
    const most = phone ? T.musicCachePhone : T.musicCache;
    for (const k of cueBufs.keys()) { if (cueBufs.size <= most) break; if (k !== id && k !== cur?.id) cueBufs.delete(k); }
    return e.p;
  }
  const barOf = id => (60 / (TEMPO[id] || 100)) * (METER[id] || 4);
  const posOf = m => (((ctx.currentTime - m.t0) * m.rate) % m.len + m.len) % m.len;

  function music(id, o = {}) {
    o = o || {}; id = id || 'none';
    if (!o.auto) asked = true;
    if (o.energy !== undefined) energy = clamp(o.energy);
    if (id === want.id && !o.restart && !o.sync) { want.o = o; if (cur) { if (o.vol !== undefined) glide(cur.out.gain, o.vol * (cur.g || 1), 0.5); shape(cur, false); } return; }
    want = { id, o, at: clock() };
    startMusic();
  }
  function dropMusic(fade) {
    if (!cur) return; const m = cur; cur = null;
    left[m.id] = { pos: posOf(m), at: clock() };
    ramp(m.out.gain, 0, fade);
    for (const s of m.src) try { s.stop(ctx.currentTime + fade + 0.05); } catch {}
    setTimeout(() => m.out.disconnect(), fade * 1000 + 200);
  }
  function startMusic() {
    if (!ctx || capture) return;
    const w = want, { id, o } = w;
    if (id === 'none' || !M.cues[id]) { if (id !== 'none') stats.missing.add('music:' + id); dropMusic(o.fade ?? T.musicFadeSec); return; }
    if (o.sync || o.restart) dropMusic(0.15);
    cueBuf(id).then(bufs => {
      if (want !== w) return;
      const C = M.cues[id], fade = o.fade ?? (o.sync ? 0.05 : cur ? T.musicFadeSec : 0.6);
      dropMusic(o.fade ?? (o.sync ? 0.1 : T.musicFadeSec));
      const rate = o.bpm && TEMPO[id] ? clamp(o.bpm / TEMPO[id], 0.8, 1.25) : 1, bar = barOf(id);
      let from = 0;
      if (o.sync) { const lead = (typeof o.sync === 'number' ? o.sync : T.rhythmLeadSec) - (clock() - w.at); from = (((-lead * rate) % bar) + bar) % bar; }
      else if (!o.restart && left[id] && clock() - left[id].at < T.resumeWithinSec) from = (Math.floor(left[id].pos / bar) * bar) % C.len;
      const at = ctx.currentTime + 0.03, m = cur = { id, len: C.len, rate, g: C.g || 1, src: [], out: gain(0, B.musicIn), t0: at - from / rate };
      m.tone = lowpass(m.out); m.base = gain(1, m.tone); m.layer = bufs[1] ? gain(0, m.tone) : null;
      bufs.forEach((b, i) => {
        if (!b) return; const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = C.pad; s.loopEnd = C.pad + C.len; s.playbackRate.value = rate;
        s.connect(i ? m.layer : m.base); s.start(at, C.pad + from); m.src.push(s);
      });
      shape(m, true);
      m.out.gain.setValueAtTime(0, ctx.currentTime); m.out.gain.linearRampToValueAtTime((o.vol ?? 1) * m.g, at + fade);
    }).catch(e => console.warn('audio:', e.message));
  }
  function shape(m, now) {
    const X = layerMix(T.on.layers ? energy : 0.5, T, !!m.layer);
    if (now) { m.base.gain.value = X.base; m.tone.frequency.value = X.cutoff; if (m.layer) m.layer.gain.value = X.layer; return; }
    const wait = nextBar(posOf(m), barOf(m.id)) / m.rate, at = ctx.currentTime + (wait > 2.5 ? nextBar(posOf(m), barOf(m.id) / 2) / m.rate : wait);
    if (m.layer) glide(m.layer.gain, X.layer, T.layerFadeSec, at);
    glide(m.base.gain, X.base, T.energyFollowSec * 1.5, at); glide(m.tone.frequency, X.cutoff, T.energyFollowSec * 1.5, at);
  }

  // ------------------------------------------------------------ ambience
  let ambWant = 'none', amb = null; const ambBufs = new Map();
  function ambience(id) { ambWant = id || 'none'; startAmb(); }
  function dropAmb(fade = T.ambFadeSec) {
    if (!amb) return; const a = amb; amb = null; ramp(a.out.gain, 0, fade);
    try { a.src.stop(ctx.currentTime + fade + 0.05); } catch {}
    setTimeout(() => a.out.disconnect(), fade * 1000 + 200);
  }
  function startAmb() {
    if (!ctx || capture) return;
    const id = ambWant; if (amb?.id === id) return;
    if (id === 'none') return dropAmb();
    fetchBank('amb').then(pk => {
      const c = pk?.index.clips[id]; if (!c) { if (pk) stats.missing.add('amb:' + id); return; }
      let p = ambBufs.get(id);
      if (!p) { p = decode(clipBytes(pk, c), 24000); ambBufs.set(id, p); p.catch(() => ambBufs.delete(id)); while (ambBufs.size > 2) ambBufs.delete(ambBufs.keys().next().value); }
      return p.then(b => {
        if (ambWant !== id || amb?.id === id) return;
        dropAmb();
        const out = gain(0, B.ambIn), s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = c[4]; s.loopEnd = c[4] + c[2]; s.connect(out);
        s.start(0, c[4] + Math.random() * c[2] * 0.9); ramp(out.gain, c[5] ?? 1, T.ambFadeSec);
        amb = { id, out, src: s };
      });
    }).catch(e => console.warn('audio:', e.message));
  }

  // ------------------------------------------------------------ per frame
  const steps = new Steps(T, (n, o) => sound(n, o));
  let speed = 1, tick = 0, quiet = 0;
  const phaseOf = a => { const V = typeof window !== 'undefined' ? window.__SHREK__?.V : null; const m = V?.figure?.(a)?.motion; return m && m.speed > 0.2 ? m.phase : undefined; };

  function emitters() {
    const near = [];
    if (T.on.emitters && banks.sfx) for (const e of [...g.emitters.values(), ...waterSounds(g.world?.water, ear.pos)]) {
      const E = EMITTER_SOUNDS[e.name]; if (!E || e.o.quiet || !banks.sfx.index.clips[E[0]]) continue;
      const pos = e.o.actor && !e.o.free ? e.o.actor.pos : e.o.pos; if (!pos) continue;
      const d = Math.hypot(pos[0] - ear.pos[0], pos[1] - ear.pos[1], pos[2] - ear.pos[2]) / E[2];
      if (d < T.emitterRangeM) near.push({ e, E, d, pos });
    }
    near.sort((a, b) => a.d - b.d);
    const keep = new Set(), kinds = {};
    for (const { e, E, pos } of near) {
      if (keep.size >= (phone ? T.maxEmittersPhone : T.maxEmitters)) break;
      if ((kinds[E[0]] = (kinds[E[0]] || 0) + 1) > 2) continue;
      const key = 'emit' + e.id; keep.add(key);
      const had = loops.get(key); if (had) had.pos = pos;
      else { const v = play({ id: E[0], name: E[0] }, { loop: true, key, pos, actor: e.o.actor, vol: E[1] * clamp(e.o.scale ?? 1, 0.4, 1.5), range: E[2] * 0.8, fade: 0.8, amb: true }); if (v) v.emitter = true; }
    }
    for (const [k, v] of loops) if (v.emitter && !keep.has(k)) stopLoop(k, 0.6);
  }

  function update(dt, L, S = {}) {
    if (S.g) g = S.g;
    if (!ctx || capture || !g) return;
    if (g.chapter?.id === 'backdrop') return;
    dt = Math.min(dt || 0, 0.25); speed = S.speed ?? 1;
    if (L?.pos) {
      ear.cam = L.pos; ear.fwd = L.fwd || ear.fwd;
      const p = g.player && !g.cine && g.control !== 'none' ? g.player.pos : null, k = T.listenerTowardPlayer;
      ear.pos = p ? [L.pos[0] + (p[0] - L.pos[0]) * k, L.pos[1] + (p[1] + 1.2 - L.pos[1]) * k, L.pos[2] + (p[2] - L.pos[2]) * k] : L.pos;
    }
    if (g.gen !== gen || g !== update.g) {
      const other = g !== update.g; gen = g.gen; update.g = g; steps.clear(); stopLoops(other);
      if (other) { quiet = 0; if (g.musicId && g.musicId !== 'none' && g.musicId !== want.id) music(g.musicId, { energy: g.energyNow }); }
      if (g.ambId !== ambWant) ambience(g.ambId);
    }
    if (paused) return;
    if (T.on.footsteps && !g.quick && g.state === 'play') steps.update(dt * speed * (g.userSpeed || 1), g, ear.pos, phaseOf);
    if (T.on.autoMusic && !asked && g.state === 'play' && !g.chapter?.mode && (quiet += dt) > T.autoMusicAfterSec) { const c = cuesOf(g.chapter?.id)[0]; asked = true; if (c) music(c, { energy: 0.4, fade: 3, auto: true }); }
    const sp = SPRINKLE[amb?.id];
    if (sp && T.on.sprinkle) for (const [n, every, v] of sp) if (Math.random() < dt / every) sound(n, { vol: v * (0.6 + Math.random() * 0.6), pan: Math.random() * 1.4 - 0.7, amb: true, auto: true });
    if ((tick -= dt) > 0) return; tick = 0.1;
    setSpace(spaceFor(g.set, g.ambId, g.lightId));
    emitters();
    for (const v of loops.values()) if (v.src && (v.pos || v.actor)) {
      const P = place(ear, v.actor?.pos || v.pos, T, v.range); glide(v.out.gain, v.base * P.gain, 0.15); if (v.pan) glide(v.pan.pan, P.pan, 0.15);
    }
    for (const v of talking.values()) {
      if (v.ended) continue;
      placeLine(v, false);
      // After a stall the picture falls behind the sound; bring the sound back to it.
      if (v.src && v.line.t > 0.5 && !v.lag) { const d = ctx.currentTime - v.t0 - v.line.t; if (Math.abs(d) > T.driftSec && v.line.t < v.c[2] - 0.3) { const s = v.src; v.src = null; try { s.stop(); } catch {} startLine(v, v.line.t); } }
    }
  }

  function housekeep() {
    const now = ctx.currentTime;
    for (const [l, v] of talking) if (v.ended && now > v.holdUntil && !v.src) { talking.delete(l); v.out.disconnect(); v.pan?.disconnect(); }
    else if (v.ended && now > v.holdUntil + T.tailSec + 2) { talking.delete(l); v.out.disconnect(); v.pan?.disconnect(); }
    duck();
  }

  function pause(on) {
    on = !!on; if (on === paused) return; paused = on; if (!ctx) return;
    for (const v of talking.values()) {
      if (on) { if (v.ended) { if (v.src) { const s = v.src; v.src = null; try { s.stop(); } catch {} } continue; } if (v.src) { v.held = Math.max(0, ctx.currentTime - v.t0); const s = v.src; v.src = null; try { s.stop(); } catch {} } }
      else if (v.buf && !v.ended && !v.src && !v.done) { startLine(v, v.held || 0); v.lag = 0; }
    }
    if (on) { chain = null; for (const v of [...live]) kill(v, 0.08); }
    glide(B.sfxIn.gain, on ? 0 : 1, 0.1); glide(B.ambIn.gain, on ? 0.4 : 1, 0.3);
    duck();
  }
  function stopAll() {
    want = { id: 'none', o: {} }; ambWant = 'none'; asked = false; energy = 0.5; chain = null; g = null; gen = -1; update.g = null; steps.clear();
    for (const k in left) delete left[k];
    if (!ctx) return;
    for (const v of talking.values()) endLine(v, true);
    stopLoops(true); for (const v of [...live]) kill(v, 0.1);
    dropMusic(0.4); dropAmb(0.4); impactUntil = 0;
    for (const v of B.verbs) { ramp(v.out.gain, 0, 0.4); setTimeout(() => { try { B.send.disconnect(v.c); v.out.disconnect(); } catch {} }, 600); }
    B.verbs = []; space = { kind: 'none', wet: 0 };
    for (const k in left) delete left[k];
  }

  // ------------------------------------------------------------ for trailers
  function locate(kind, id, ch) {
    if (kind === 'line' || kind === 'voice' || kind === 'say') {
      const f = find(ch || chapter, id) || find('barks', id); if (!f) return null;
      return { url: url(`voice/${f.pk.name}.mp3`), start: f.c[3], dur: f.c[2], offset: f.c[0], bytes: f.c[1] };
    }
    if (kind === 'music') { const C = M.cues[id]; return C ? { url: url(cueFile(id)), start: C.pad, dur: C.len, loop: true, bpm: TEMPO[id], layer: C.layer ? url(cueFile(id, 1)) : undefined } : null; }
    if (kind === 'ambience' || kind === 'amb') { const c = banks.amb?.index.clips[id]; return c ? { url: url('amb.mp3'), start: c[3] + c[4], dur: c[2], loop: true, offset: c[0], bytes: c[1] } : null; }
    const R = resolve(id, { surface: typeof ch === 'string' ? ch : undefined }); const c = R && banks.sfx.index.clips[R.id]?.[0];
    return c ? { url: url('sfx.mp3'), start: c[3], dur: c[2], offset: c[0], bytes: c[1] } : null;
  }

  return {
    attach(c, out) {
      if (ctx || !c || capture) return;
      ctx = c; build(out || c.destination); levels(true);
      timer = setInterval(housekeep, 100);
      fetchBank('sfx').then(prime);
      for (const pk of packs.values()) warm(pk, pk.ids[0], T.preloadLines);
      startMusic(); startAmb();
    },
    volumes(v = {}) { for (const k in vol) if (typeof v[k] === 'number') vol[k] = clamp(v[k]); levels(false); },
    load, unload,
    length(ch, id) { const f = find(ch, id); if (!f) return 0; const G = g || (typeof window !== 'undefined' ? window.__SHREK__?.g : null), l = G?.chapter?.id === ch ? G.lines?.[id] : null; return l && !fresh(f.c, l.text) ? 0 : f.c[2]; },
    mouth, speech, say, hush, sound, music,
    energy(v) { energy = clamp(+v || 0); if (cur) shape(cur, false); },
    ambience, update, pause, stopAll, locate,
    tune: T,
    // For tests and debugging.
    debug: () => ({ ctx, buses: B, music: cur?.id || 'none', want: want.id, energy, layer: cur?.layer?.gain.value, amb: amb?.id || 'none', space, voices: live.length, loops: [...loops.keys()], talking: [...talking.values()].filter(v => !v.ended).map(v => v.line.id), packs: [...packs.keys()], cacheMb: cacheBytes / 2 ** 20, duck: B?.duckNow, chain: chain?.at, ...stats, missing: [...stats.missing] }),
    dispose() { stopAll(); clearInterval(timer); },
  };
}
