// Voices, music, ambience and effects. Importable in node.
// The shell owns the AudioContext (through ../../audio-session.js) and hands it over in attach().
import { VOICED } from './voices.js';
import { SCORE } from './score.js';
import { BANK } from './bank.js';
import { MIX, FLAT, LOOSE, SONGS, STEP, ROOMS, roomFor, SCATTER, FOLEY, IDLE, ENGINE } from './mix.js';
import { TEMPO } from '../core/catalog.js';
import { clamp, hash } from '../core/math.js';
import { decodeTrack } from '../core/lips.js';

const DIR = 'assets/sound/';
const SHAPES = ['aa', 'oo', 'ee'];
const curve = v => clamp(v) ** 1.6;

export const hasVoice = (ch, id, text) => { const e = VOICED[ch]?.[id]; return !!e && (text === undefined || e[4] === (hash(text) & 0xffffff)); };

export function createSound(o = {}) {
  const url = p => (o.assets ? o.assets.url(p) : p);
  const get = async p => { const r = await fetch(url(p)); if (!r.ok) throw new Error(`${p}: ${r.status}`); return r.arrayBuffer(); };
  const phone = o.lite ?? (typeof navigator !== 'undefined' && /iPhone|iPad|iPod|Android|Mobile/.test(navigator.userAgent || ''));
  const vol = { master: 1, voice: 1, music: 0.8, effects: 0.9 };
  let ctx = null, B = null, paused = false, ducked = false, room = 'open', clock = 0;
  const stats = { voices: 0, shots: 0, errors: 0 };
  const fail = () => { stats.errors++; return null; };

  // ------------------------------------------------------------ decoding
  const decoders = {};
  const raw = (c, b) => new Promise((ok, no) => { const r = c.decodeAudioData(b, ok, no); r?.catch?.(no); });
  // Decoding at a lower rate keeps memory down; any context can play the result.
  function decode(b, rate) {
    if (rate && rate < ctx.sampleRate && decoders[rate] !== false) {
      try {
        const O = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
        decoders[rate] ||= new O(1, 1, rate);
        const copy = b.slice(0);
        return raw(decoders[rate], b).catch(() => { decoders[rate] = false; return raw(ctx, copy); });
      } catch { decoders[rate] = false; }
    }
    return raw(ctx, b);
  }
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const filter = (type, f, q = 0.7, db = 0) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.gain.value = db; return n; };
  const chain = (...n) => { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); return n[0]; };
  const glide = (p, v, sec = 0.05) => { p.cancelScheduledValues(ctx.currentTime); p.setTargetAtTime(v, ctx.currentTime, Math.max(0.005, sec)); };
  const panner = v => { if (!ctx.createStereoPanner) return gain(1); const p = ctx.createStereoPanner(); p.pan.value = v; return p; };
  const end = (s, at = 0) => { try { s.stop(at); } catch {} };

  // ------------------------------------------------------------ graph
  const irs = {};
  function impulse(name) {
    if (irs[name]) return irs[name];
    const [sec, , bright] = ROOMS[name], sr = ctx.sampleRate, n = Math.ceil(sec * sr), b = ctx.createBuffer(2, n, sr), k = 1 - Math.exp(-2 * Math.PI * bright / sr);
    let seed = hash(name) || 1;
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c); let lp = 0;
      for (let i = 0; i < n; i++) { seed = (seed * 1664525 + 1013904223) >>> 0; lp += ((seed / 2147483648 - 1) - lp) * k; d[i] = lp * Math.exp(-6.9 * i / n) * Math.min(1, i / (sr * 0.012)); }
    }
    return (irs[name] = b);
  }
  function acoustics(name) {
    room = name; if (!B) return;
    if (B.room !== name) { B.room = name; B.verb.buffer = impulse(name); }
    glide(B.send.gain, ROOMS[name][1] * 2.2, 0.1);
  }
  function levels() {
    if (!B) return;
    const song = SONGS.has(want.music);
    glide(B.master.gain, curve(vol.master));
    glide(B.voice.gain, curve(vol.voice) * MIX.voiceGain);
    const d = ducked ? MIX.duckInSec : MIX.duckOutSec;
    glide(B.music.gain, curve(vol.music) * MIX.musicGain * (ducked ? (song ? MIX.duckSong : MIX.duckMusic) : 1) * (paused ? MIX.pauseMusic : 1), d);
    glide(B.fx.gain, curve(vol.effects) * MIX.effectsGain * (paused ? 0 : ducked ? MIX.duckEffects : 1), paused ? 0.05 : d);
    glide(B.ui.gain, curve(vol.effects) * MIX.effectsGain);
    glide(B.amb.gain, curve(vol.effects) * MIX.ambGain * (paused ? 0.3 : ducked ? MIX.duckAmb : 1), d);
  }
  const duck = on => { if (on !== ducked) { ducked = on; levels(); } };

  // ------------------------------------------------------------ listener
  const ear = { x: 0, y: 0, z: 0, rx: 1, rz: 0 };
  function listen(g) {
    const c = g.cam; if (!c) return;
    let fx = c.look[0] - c.pos[0], fz = c.look[2] - c.pos[2]; const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l;
    // In play, hear from near the player so distance reads naturally.
    const me = g.me && c.mode === 'chase' ? g.me.pos : null;
    ear.x = me ? (me[0] * 2 + c.pos[0]) / 3 : c.pos[0]; ear.y = me ? me[1] + 1.5 : c.pos[1]; ear.z = me ? (me[2] * 2 + c.pos[2]) / 3 : c.pos[2];
    ear.rx = -fz; ear.rz = fx;
  }
  const away = p => Math.hypot(p[0] - ear.x, (p[1] - ear.y) * 0.5, p[2] - ear.z);
  function spot(p, far = MIX.farM) {
    if (!p) return [1, 0];
    const d = away(p), dx = p[0] - ear.x, dz = p[2] - ear.z, l = Math.hypot(dx, dz) || 1;
    const g = d <= MIX.nearM ? 1 : d >= far ? 0 : (MIX.nearM / d) ** 0.8 * clamp((far - d) / (far * 0.4));
    return [g, clamp((dx * ear.rx + dz * ear.rz) / l, -1, 1) * MIX.panWidth * clamp(l / 1.5)];
  }

  // ------------------------------------------------------------ effects bank
  let pack = null, packP = null, held = 0;
  const clips = new Map(), lastPick = {}, lastAt = {};
  let live = [];
  const loadPack = () => (packP ||= get(DIR + 'fx.mp3').then(b => (pack = b)).catch(e => { packP = null; return fail(e); }));
  function clip(e) {
    let c = clips.get(e[0]);
    if (c) { clips.delete(e[0]); clips.set(e[0], c); return c.p; }
    c = { buf: null };
    c.p = (pack ? Promise.resolve(pack) : loadPack()).then(b => b && decode(b.slice(e[0], e[0] + e[1]), 24000)).then(b => {
      if (!b) { clips.delete(e[0]); return null; }
      c.buf = b; held += b.duration;
      const max = phone ? MIX.cacheSecPhone : MIX.cacheSec;
      for (const [k, v] of clips) { if (held <= max) break; if (v.buf && v !== c && !v.keep) { held -= v.buf.duration; clips.delete(k); } }
      return b;
    }).catch(err => { clips.delete(e[0]); return fail(err); });
    clips.set(e[0], c); return c.p;
  }
  function warm(names) { if (!ctx) return; for (const n of names) for (const e of BANK.shots[n] || []) { clip(e); const c = clips.get(e[0]); if (c && BANK.core.includes(n) && e[2] < 1.2) c.keep = true; } }

  function play(name, p = {}) {
    if (!B) return;
    let v = p.vol ?? 1, r = p.rate || 1;
    if (name === 'step' || name === 'step_run') { if (name === 'step_run') { v *= 1.4; r *= 1.08; } name = STEP[p.ground] || 'step_hard'; }
    const list = BANK.shots[name]; if (!list) return;
    const flat = FLAT.has(name);
    if (paused && !flat) return;
    const now = ctx.currentTime;
    if (now - (lastAt[name] ?? -1) < MIX.sameShotGapSec) return;
    lastAt[name] = now;
    const [att, pan] = flat ? [1, 0] : p.pan !== undefined ? [1, p.pan] : spot(p.pos);
    if (att * v < 0.01) return;
    let i = Math.floor(Math.random() * list.length); if (list.length > 1 && i === lastPick[name]) i = (i + 1) % list.length; lastPick[name] = i;
    if (LOOSE.test(name)) { r *= 0.95 + Math.random() * 0.1; v *= 0.9 + Math.random() * 0.15; }
    const start = b => {
      if (!b || ctx.currentTime - now > MIX.lateShotSec) return;
      if (live.length >= MIX.maxShots) { const old = live.shift(); end(old.s); }
      const s = ctx.createBufferSource(), g = gain(v * att); s.buffer = b; s.playbackRate.value = clamp(r, 0.25, 4); s.connect(g);
      const out = flat ? B.ui : p.bus || B.fx;
      if (pan) chain(g, panner(pan), out); else g.connect(out);
      const h = { s, flat }; live.push(h); s.onended = () => { const k = live.indexOf(h); if (k >= 0) live.splice(k, 1); g.disconnect(); };
      s.start(); stats.shots++;
    };
    const c = clips.get(list[i][0]);
    if (c?.buf) start(c.buf); else clip(list[i]).then(start);
  }

  // ------------------------------------------------------------ held sounds
  const loops = new Set();
  function loop(name, p = {}) {
    const e = BANK.loops[name], L = { name, o: { ...p }, s: null, dead: false };
    const apply = (now) => {
      if (!L.s) return;
      const [att, pan] = spot(L.o.pos, L.o.far || MIX.farM), load = L.o.load;
      let r = L.o.rate || 1, v = (L.o.vol ?? 1) * att * MIX.loopGain;
      if (load !== undefined) { r *= 0.85 + 0.4 * clamp(load); v *= 0.7 + 0.4 * clamp(load); if (L.f) glide(L.f.frequency, 900 + 6000 * clamp(load), 0.1); }
      if (now) { L.s.playbackRate.value = clamp(r, 0.3, 3); glide(L.g.gain, v, L.o.fade ?? 0.12); }
      else { glide(L.s.playbackRate, clamp(r, 0.3, 3), 0.08); glide(L.g.gain, v, 0.08); }
      if (L.p.pan) glide(L.p.pan, pan, 0.08);
    };
    L.apply = apply;
    L.h = { set(q) { Object.assign(L.o, q); if (L.s) apply(); }, stop() { if (L.dead) return; L.dead = true; loops.delete(L); if (L.s) { glide(L.g.gain, 0, 0.08); end(L.s, ctx.currentTime + 0.5); } } };
    if (!e) return L.h;
    loops.add(L);
    L.begin = () => clip(e).then(b => {
      if (!b || L.dead || L.s) return;
      const s = L.s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = BANK.pad; s.loopEnd = Math.min(b.duration, BANK.pad + e[2]);
      L.g = gain(0); L.p = panner(0);
      if (name === 'engine' || name === 'crane' || name === 'tension') { L.f = filter('lowpass', 6000); chain(s, L.f, L.g); } else s.connect(L.g);
      chain(L.g, L.p, B.fx); apply(true); s.start(0, BANK.pad + Math.random() * e[2] * 0.9);
    });
    if (B) L.begin();
    return L.h;
  }

  // ------------------------------------------------------------ music and beds
  const tracks = new Map();
  function track(path, rate, max) {
    let t = tracks.get(path);
    if (t) { tracks.delete(path); tracks.set(path, t); return t; }
    t = get(path).then(b => decode(b, rate)).catch(e => { tracks.delete(path); return fail(e); });
    tracks.set(path, t);
    for (const k of tracks.keys()) { if (tracks.size <= max) break; if (!k.includes('/' + want.music) && !k.includes('/' + want.amb + '.')) tracks.delete(k); }
    return t;
  }
  const want = { music: 'none', amb: 'none', energy: 0.5 };
  const deck = { music: null, amb: null };
  function drop(kind, sec) {
    const d = deck[kind]; if (!d) return; deck[kind] = null; d.dead = true;
    if (d.g) { glide(d.g.gain, 0, sec / 3); for (const s of d.s) end(s, ctx.currentTime + sec * 1.6); }
  }
  const hiLevel = v => clamp((v - 0.25) / 0.6);
  function startDeck(kind, id, sec, fade, offset) {
    drop(kind, fade);
    const d = deck[kind] = { id, s: [], asked: ctx.currentTime, sync: offset !== undefined };
    const music = kind === 'music', two = music && SCORE[id][1] > 1, base = DIR + (music ? 'music/' : 'amb/') + id;
    const rate = music ? (phone ? 24000 : 32000) : 22050, max = phone ? 4 : 8;
    Promise.all([track(base + '.mp3', rate, max), two ? track(base + '-hi.mp3', rate, max) : null]).then(([a, b]) => {
      if (d.dead || !a) return;
      d.g = gain(0, music ? B.music : B.amb);
      const at = ctx.currentTime + 0.03, from = offset !== undefined ? (offset + (at - d.asked)) % sec : music ? 0 : Math.random() * sec;
      d.t0 = at - from; d.sec = sec;
      for (const [i, buf] of [a, b].entries()) {
        if (!buf) continue;
        const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = 0.5; s.loopEnd = Math.min(buf.duration, 0.5 + sec);
        if (i) { d.hi = gain(hiLevel(want.energy), d.g); s.connect(d.hi); } else s.connect(d.g);
        s.start(at, 0.5 + from); d.s.push(s);
      }
      glide(d.g.gain, 1, fade / 3);
    });
  }
  function music(id, p = {}) {
    id = SCORE[id] ? id : 'none';
    if (p.energy !== undefined) energy(p.energy);
    const same = id === want.music && deck.music?.id === id;
    want.music = id;
    if (!B) return;
    const fade = p.fade ?? (p.sync !== undefined ? 0.15 : MIX.musicFadeSec);
    if (same && p.sync === undefined) return;
    if (id === 'none') drop('music', fade); else startDeck('music', id, SCORE[id][0], fade, p.sync);
    levels();
  }
  function energy(v) { want.energy = clamp(v); if (deck.music?.hi) glide(deck.music.hi.gain, hiLevel(want.energy), MIX.energySec); }
  let scatter = [];
  function ambience(id) {
    id = BANK.beds[id] ? id : 'none';
    if (id === want.amb && (deck.amb?.id === id || id === 'none')) return;
    want.amb = id;
    scatter = (SCATTER[id] || []).map(s => ({ s, t: s[1] * (0.4 + Math.random()) }));
    if (!B) return;
    if (id === 'none') drop('amb', MIX.ambFadeSec); else startDeck('amb', id, BANK.beds[id], MIX.ambFadeSec);
  }

  // ------------------------------------------------------------ voices
  const packs = new Map(), said = new Map();
  let cur = null, chapter = null;
  function load(ch) {
    if (!VOICED[ch]) return Promise.resolve();
    if (!packs.has(ch)) {
      const P = { buf: null, ids: Object.keys(VOICED[ch]) };
      P.p = get(`${DIR}voice/${ch}.mp3`).then(b => { P.buf = b; }).catch(e => { packs.delete(ch); fail(e); });
      packs.set(ch, P);
      for (const k of packs.keys()) if (packs.size > 3 && k !== ch) unload(k);
    }
    // Never hold the game up for long; lines fall back to subtitles until the pack lands.
    return Promise.race([packs.get(ch).p, new Promise(r => setTimeout(r, 8000))]);
  }
  const lipPacks = new Map();
  function loadLips(ch) {
    if (!VOICED[ch]) return Promise.resolve();
    if (!lipPacks.has(ch)) {
      const T = { d: null, made: {} }; lipPacks.set(ch, T);
      T.p = get(`${DIR}lips/${ch}.json`).then(b => { T.d = JSON.parse(new TextDecoder().decode(b)); }).catch(() => {});
      for (const k of lipPacks.keys()) if (lipPacks.size > 4 && k !== ch) lipPacks.delete(k);
    }
    return lipPacks.get(ch).p;
  }
  function lips(line) {
    const ch = line.chapter || chapter, T = lipPacks.get(ch), d = T?.d?.[line.id]; if (!d) return null;
    return (T.made[line.id] ||= decodeTrack(d, line.text, VOICED[ch]?.[line.id]?.[2]));
  }
  function unload(ch) { packs.delete(ch); for (const k of said.keys()) if (k.startsWith(ch + '/')) said.delete(k); }
  function voiceClip(ch, id) {
    const e = VOICED[ch]?.[id], P = packs.get(ch); if (!e || !P || !ctx) return Promise.resolve(null);
    const k = ch + '/' + id;
    if (!said.has(k)) {
      said.set(k, P.p.then(() => P.buf && decode(P.buf.slice(e[0], e[0] + e[1]), 24000)).catch(fail));
      if (said.size > MIX.voiceCache) said.delete(said.keys().next().value);
    }
    return said.get(k);
  }
  function ahead(ch, id) { const P = packs.get(ch); if (!P) return; const i = P.ids.indexOf(id); for (let k = 1; k <= 3; k++) if (P.ids[i + k]) voiceClip(ch, P.ids[i + k]); }

  function speak(ch, line, from = 0) {
    hush();
    const e = VOICED[ch]?.[line.id]; if (!B || !e) return;
    chapter = ch;
    const c = cur = { ch, line, asked: ctx.currentTime - from, s: null };
    if (paused) { c.held = from; return; }
    if (!packs.has(ch)) load(ch);
    voiceClip(ch, line.id).then(b => {
      if (cur !== c || !b || c.held !== undefined) return;
      const lag = ctx.currentTime - c.asked, off = from ? lag : Math.max(0, lag - 0.08);
      if (off > b.duration - 0.05) return;
      const s = c.s = ctx.createBufferSource(); s.buffer = b; c.g = gain(0);
      c.g.gain.setValueAtTime(0, ctx.currentTime); c.g.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.012);
      s.connect(c.g);
      if (line.phone) c.g.connect(B.phone); else if (line.radio) c.g.connect(B.radio);
      else if (line.body && !line.off) { chain(c.g, panner(spot(line.body.pos)[1] * 0.3), B.spoken); }
      else c.g.connect(line.off ? B.spoken : B.voice);
      c.t0 = ctx.currentTime - off; s.start(0, off); stats.voices++; duck(true);
      s.onended = () => { if (cur === c && c.s === s) { cur = null; duck(false); } };
      ahead(ch, line.id);
    });
  }
  function silence(c) { if (c?.s) { const s = c.s; c.s = null; glide(c.g.gain, 0, 0.015); end(s, ctx.currentTime + 0.1); } }
  function hush(line) {
    if (!cur || (line && cur.line !== line)) return;
    const c = cur; cur = null; duck(false);
    // A line that ran its course may finish its last breath.
    if (line && c.s && line.t >= line.sec - 0.05 && c.s.buffer.duration - (ctx.currentTime - c.t0) < 0.4) return;
    silence(c);
  }
  function mouth(line) {
    const ch = line.chapter || (cur?.line === line ? cur.ch : chapter), e = VOICED[ch]?.[line.id]; if (!e) return null;
    const t = cur?.line === line && cur.s ? ctx.currentTime - cur.t0 : line.t, m = e[3], i = Math.floor(t * 25);
    if (i < 0 || i >= m.length) { line.viseme = 'rest'; return 0; }
    const k = m.charCodeAt(i) - 65, k2 = i + 1 < m.length ? (m.charCodeAt(i + 1) - 65) % 6 : 0, u = t * 25 - i, v = ((k % 6) * (1 - u) + k2 * u) / 5;
    line.viseme = v < 0.08 ? 'rest' : SHAPES[Math.floor(k / 6)];
    return v;
  }

  // ------------------------------------------------------------ sounds that follow the world
  const feet = new Map(), motors = new Map(); let wind = null, pending = [], recent = {};
  function foley(name, pos, v, delay) { pending.push({ name, pos, v, at: clock + delay }); }
  function heardLately(name) {
    const fam = /body_fall|thud/.test(name) ? ['body_fall', 'thud', 'punch', 'bonk'] : /tiger/.test(name) ? ['tiger_roar', 'tiger_growl'] : [name];
    return fam.some(n => clock - (recent[n] ?? -9) < 1.2);
  }
  function stopWorld() { for (const m of motors.values()) { m.e?.stop(); m.s?.stop(); } motors.clear(); wind?.stop(); wind = null; feet.clear(); pending = []; }

  function world(dt, g) {
    if (g.skipping || g.state !== 'play') { if (motors.size || wind) stopWorld(); return; }
    const sim = g.dt ?? dt;
    for (const a of g.actors.values()) {
      if (!a.visible) continue;
      let f = feet.get(a.uid);
      if (!f) feet.set(a.uid, f = { d: 0.4, n: a.acts, idle: 3 + Math.random() * 6 });
      const d = away(a.pos);
      if (!a.creature && !a.ride && a.speed > 0.5 && d < MIX.stepRangeM && (!a.fixed || a.pose === 'push')) {
        f.d += a.speed * sim;
        const run = a.speed > 3, stride = run ? MIX.runStrideM : MIX.stepStrideM * (0.8 + a.speed * 0.15);
        if (f.d >= stride) {
          f.d = 0; const sneak = a.gait === 'sneak' || (a === g.me && g.gaitLimit === 'sneak');
          play(run ? 'step_run' : 'step', { pos: a.pos, ground: a.ground, vol: (a === g.me ? MIX.stepVol : MIX.otherStepVol) * (sneak ? 0.4 : 1) });
        }
      }
      if (a.acts !== f.n) {
        f.n = a.acts; const k = a.act && FOLEY[a.creature ? `${a.creature}.${a.act.clip}` : a.act.clip];
        if (k && d < 25 && !a.act.loop) foley(k[0], a.pos, k[2], Math.max(0.06, k[1] * a.act.sec / (a.act.rate || 1)));
      }
      if (a.creature && d < 20 && (f.idle -= dt) <= 0) {
        const k = IDLE[`${a.creature}.${a.speed > 0.3 ? 'walk' : a.pose}`]; f.idle = 6;
        if (k) { f.idle = k[1] + Math.random() * (k[2] - k[1]); if (!g.line && !a.data?.quiet) play(k[0], { pos: a.pos, vol: k[3] }); }
      }
    }
    if (feet.size > g.actors.size + 20) for (const id of feet.keys()) if (![...g.actors.values()].some(a => a.uid === id)) feet.delete(id);
    if (pending.length) pending = pending.filter(p => { if (clock < p.at) return true; if (!heardLately(p.name)) { play(p.name, { pos: p.pos, vol: p.v }); recent[p.name] = clock; } return false; });

    // engines and sirens
    const mine = g.me?.ride?.host, cars = [];
    for (const t of g.things.values()) {
      if (!t.vehicle || !t.visible || t.data?.silent) continue;
      const sp = Math.abs(t.speed || 0), on = sp > 0.8 || (t === mine && g.ui.game?.kind === 'drive');
      if (g.ui.game?.kind === 'push' && !t.data?.traffic) continue;
      if (!on && !t.siren) continue;
      const d = t === mine ? 0 : away(t.pos);
      if (d < MIX.carFarM) cars.push({ t, d, sp, on });
    }
    cars.sort((a, b) => a.d - b.d);
    const keep = new Set();
    for (const { t, sp, on } of cars.slice(0, MIX.maxEngines)) {
      keep.add(t.uid); let m = motors.get(t.uid);
      if (!m) motors.set(t.uid, m = { sp, acc: 0 });
      const own = t === mine, [pitch, loud] = ENGINE[t.model] || [1, 1];
      m.acc += ((sp - m.sp) / Math.max(dt, 1e-3) - m.acc) * Math.min(1, dt * 4); m.sp = sp;
      // rough gearing: revs climb through each band and drop at the shift
      const band = 11, gear = Math.min(4, Math.floor(sp / band)), rev = clamp((sp - gear * band) / band);
      const rate = pitch * (0.7 + gear * 0.12 + rev * 0.55), load = clamp(0.3 + rev * 0.4 + m.acc * 0.08);
      if (on) {
        const q = { pos: own ? null : t.pos, far: MIX.carFarM, rate, load, vol: (own ? MIX.engineVol : MIX.trafficVol) * loud };
        if (m.e) m.e.set(q); else m.e = loop('engine', q);
      } else if (m.e) { m.e.stop(); m.e = null; }
      if (t.siren) { const q = { pos: own ? null : t.pos, far: 160, vol: MIX.sirenVol }; if (m.s) m.s.set(q); else m.s = loop('siren', q); }
      else if (m.s) { m.s.stop(); m.s = null; }
    }
    for (const [id, m] of motors) if (!keep.has(id)) { m.e?.stop(); m.s?.stop(); motors.delete(id); }
    const rush = mine?.vehicle ? clamp((Math.abs(mine.speed) - 8) / 30) : 0;
    if (rush > 0.02) { const q = { vol: rush * MIX.windVol * (mine.model === 'classic' ? 1.3 : 0.7), rate: 0.8 + rush * 0.5 }; if (wind) wind.set(q); else wind = loop('wind', q); }
    else if (wind) { wind.stop(); wind = null; }

    for (const x of scatter) if ((x.t -= dt) <= 0) { const [n, a, b, v, r] = x.s; x.t = a + Math.random() * (b - a); play(n, { vol: v, rate: r, pan: Math.random() * 1.4 - 0.7, bus: B.amb }); }
  }

  // ------------------------------------------------------------ interface
  const api = {
    stats,
    attach(context, destination) {
      if (ctx) return;
      ctx = context;
      const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -8; lim.knee.value = 6; lim.ratio.value = 8; lim.attack.value = 0.004; lim.release.value = 0.2;
      B = { master: gain(1) }; chain(B.master, lim, destination);
      for (const k of ['voice', 'music', 'fx', 'ui', 'amb']) B[k] = gain(0, B.master);
      B.verb = ctx.createConvolver(); B.send = gain(0); chain(B.send, B.verb, B.master);
      B.fx.connect(B.send);
      B.spoken = gain(1, B.voice); chain(B.spoken, gain(0.6), B.send);
      const grit = ctx.createWaveShaper(), cv = new Float32Array(256); for (let i = 0; i < 256; i++) cv[i] = Math.tanh((i / 127.5 - 1) * 2.2) / Math.tanh(2.2); grit.curve = cv;
      B.phone = chain(filter('highpass', 380, 0.9), filter('lowpass', 3200, 0.9), filter('peaking', 1600, 1, 5), gain(1.25), B.voice);
      B.radio = chain(filter('highpass', 500, 1), filter('lowpass', 2800, 1.2), grit, filter('peaking', 1200, 1.2, 6), gain(0.8), B.voice);
      acoustics(room); levels();
      loadPack().then(() => warm(BANK.core));
      const m = want.music, a = want.amb; want.music = want.amb = 'none';
      if (m !== 'none') music(m); if (a !== 'none') ambience(a);
      for (const L of loops) L.begin();
    },
    get ready() { return !!ctx; },
    get musicNow() { return want.music; },
    get speaking() { return !!cur?.s; },
    volume(v) { for (const k in vol) if (Number.isFinite(v[k])) vol[k] = v[k]; levels(); },
    load(ch) { chapter = ch; loadLips(ch); const p = load(ch); if (ctx && VOICED[ch]) p.then(() => { for (const id of (packs.get(ch)?.ids || []).slice(0, 3)) voiceClip(ch, id); }); return p; },
    unload,
    // Seconds of recorded speech, or 0 when the line has no recording.
    length(ch, id) { return VOICED[ch]?.[id]?.[2] || 0; },
    // Whether that recording can be heard right now.
    audible(ch, id) { return !!VOICED[ch]?.[id] && ctx?.state === 'running' && !!packs.get(ch)?.buf && vol.voice > 0 && vol.master > 0; },
    // Mouth openness 0..1 for a playing line, or null if unknown. Sets line.viseme to 'rest' | 'aa' | 'oo' | 'ee'.
    mouth,
    // The aligned lip sync track of a recorded line (see core/lips.js), once loadLips(chapter) has settled.
    lips, loadLips,
    // Seconds into the recording being heard, or 0.
    heard: line => (cur?.line === line && cur.s ? Math.max(0, ctx.currentTime - cur.t0) : 0),
    speak(ch, line) { line.chapter = ch; chapter = ch; if (line.sec < 0.2 && this.length(ch, line.id) > 0.3) return; speak(ch, line); },
    hush,
    play(name, p = {}) { recent[name] = clock; play(name, p); },
    loop, music, energy, ambience, warm,
    // Beats elapsed in the current cue, or -1.
    beat() { const d = deck.music; return d?.s.length && TEMPO[d.id] ? ((ctx.currentTime - d.t0) * TEMPO[d.id]) / 60 : -1; },
    place(def) { acoustics(roomFor(def)); stopWorld(); },
    update(dt, g) {
      if (!B || !g || paused) return;
      clock += dt; listen(g);
      for (const L of loops) if (L.o.follow) { L.o.pos = L.o.follow.pos; L.apply(); }
      if (g.chapter) chapter = g.chapter.id;
      world(dt, g);
    },
    event(e, g) {
      if (!B) return;
      if (e.type === 'sceneDone' && g.index < g.chapter.scenes.length - 1 && !g.quick) play('checkpoint', { vol: 0.35 });
      else if (e.type === 'goal' && clock - (recent._goal ?? -99) > 6 && g.sceneT > 1) { recent._goal = clock; play('goal', { vol: 0.4 }); }
      else if (e.type === 'menu') play('ui_move', { vol: 0.8 });
      else if (e.type === 'fail' || e.type === 'chapterDone') { stopWorld(); for (const L of [...loops]) L.h.stop(); }
    },
    clear() { stopWorld(); },
    pause(on) {
      if (paused === !!on) return; paused = !!on; if (!B) return;
      if (paused) {
        for (const h of live) if (!h.flat) end(h.s);
        if (cur) { cur.held = Math.max(0, ctx.currentTime - (cur.s ? cur.t0 : cur.asked)); silence(cur); ducked = false; }
      } else if (cur && cur.held !== undefined) { const c = cur; cur = null; speak(c.ch, c.line, c.held || 0.001); }
      levels();
    },
    stopAll() {
      hush(); stopWorld(); for (const L of [...loops]) L.h.stop();
      if (B) { for (const h of live) end(h.s); live = []; drop('music', 0.4); drop('amb', 0.4); }
      want.music = want.amb = 'none'; want.energy = 0.5; scatter = []; recent = {}; ducked = false; levels();
    },
    // For the trailer: where a recorded line lives. -> { url, offset, bytes, start, sec } | null
    locate(ch, id) { const e = VOICED[ch]?.[id]; return e ? { url: url(`${DIR}voice/${ch}.mp3`), path: `${DIR}voice/${ch}.mp3`, offset: e[0], bytes: e[1], start: 0, sec: e[2] } : null; },
  };
  return api;
}
