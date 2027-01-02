// Audio runtime: voices, score, effects and ambience on Web Audio. Importable in node.
// o: {url(path) -> stamped URL, capture}
import { PACKS } from './packs.js';
import { makeTrack } from './lips.js';
import { SCORE } from './score.js';
import { BANK, BEDS } from './bank.js';
import { TEMPO } from './extra.js';
import { MIX, AMB, STEPS, TUNED, UI, IN_KEY, PENTA, BIG } from './mix.js';

const PAD = 0.5, FPS = 25, LAG = 0.046, DIR = 'assets/audio/';
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const have = new Set(PACKS);

export function createAudio(o = {}) {
  const url = o.url || (p => p);
  let ctx = null, out, bus = {}, verb, verbIn, tone, paused = false, ducked = false;
  const vol = { master: 1, music: 0.6, sfx: 0.8, voice: 1 };
  const packs = new Map(), clips = new Map(), bufs = new Map(), lastAt = new Map(), lastPick = new Map(), loops = new Map(), steps = new WeakMap();
  let live = 0, voice = null, bark = null, ear = { pos: [0, 0, 0], fwd: [0, 0, -1] }, near = null;
  let music = { id: 'none', level: 0.6, cur: null, want: 0 }, amb = { id: 'none', cur: [], spotT: 5, want: 0, gain: 1 }, wet = 0.1;

  const get = async p => { const r = await fetch(url(DIR + p)); if (!r.ok) throw new Error(`${r.status} ${p}`); return r; };
  const decode = ab => new Promise((res, rej) => { const p = ctx.decodeAudioData(ab, res, rej); if (p?.catch) p.catch(rej); });
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const ramp = (param, v, sec) => { const t = ctx.currentTime; param.cancelScheduledValues(t); param.setTargetAtTime(v, t, Math.max(0.005, sec / 3)); };
  const panner = (v, to) => { if (!ctx.createStereoPanner || Math.abs(v) < 0.02) return to; const p = ctx.createStereoPanner(); p.pan.value = clamp(v, -1, 1); p.connect(to); return p; };

  // Decoded buffers, kept in small groups so phones don't run out of memory.
  function buffer(path, group, keep) {
    let e = bufs.get(path);
    if (!e) { e = { group, p: get(path).then(r => r.arrayBuffer()).then(decode) }; e.p.then(b => { e.b = b; }, err => { console.warn('audio', err); bufs.delete(path); }); bufs.set(path, e); }
    e.used = performance.now();
    if (keep) { const same = [...bufs].filter(([, x]) => x.group === group).sort((a, b) => b[1].used - a[1].used); for (const [k] of same.slice(keep)) bufs.delete(k); }
    return e;
  }

  function apply() {
    if (!ctx) return;
    ramp(out.gain, vol.master, 0.05);
    ramp(bus.voice.gain, vol.voice * MIX.voiceGain, 0.05);
    ramp(bus.sfx.gain, vol.sfx * MIX.sfxGain, 0.05); ramp(bus.ui.gain, vol.sfx * MIX.sfxGain, 0.05);
    ramp(bus.music.gain, vol.music * MIX.musicGain * (paused ? MIX.pauseMusic : 1), 0.2);
    ramp(bus.amb.gain, vol.sfx * MIX.ambGain * (paused ? 0.3 : 1) * amb.gain, 0.3);
  }
  function duck(on) {
    if (!ctx || on === ducked) return; ducked = on; const t = on ? MIX.duckInSec : MIX.duckOutSec;
    ramp(bus.duckM.gain, on ? MIX.duckMusic : 1, t); ramp(bus.duckA.gain, on ? MIX.duckAmb : 1, t);
  }
  function impulse(sec) {
    const n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { lp += (Math.random() * 2 - 1 - lp) * 0.35; d[i] = lp * (1 - i / n) ** 3; } }
    return b;
  }
  function setVerb(v) { wet = clamp(v); if (ctx) ramp(verbIn.gain, wet, 0.5); }

  // ------------------------------------------------------------ voices
  const entry = (ch, id) => packs.get(ch)?.idx?.[id];
  function clip(ch, id) {
    const k = ch + '/' + id; let p = clips.get(k);
    if (!p) { const P = packs.get(ch), e = P.idx[id]; p = decode(P.data.slice(e[0], e[0] + e[1])); clips.set(k, p); p.catch(() => clips.delete(k)); if (clips.size > MIX.keepClips) clips.delete(clips.keys().next().value); }
    return p;
  }
  function startVoice(v, from = 0) {
    if (!v.buf || v.dead || paused) return;
    if (from >= v.buf.duration - 0.05) return;
    const s = ctx.createBufferSource(); s.buffer = v.buf; s.connect(v.g); s.start(0, Math.max(0, from));
    v.src = s; v.t0 = ctx.currentTime - from;
    s.onended = () => { if (v.src === s) { v.src = null; v.dead = true; if (voice === v) { voice = null; duck(false); } if (bark === v) bark = null; } };
  }
  function halt(v, fade = 0.06) {
    if (!v) return; v.dead = true;
    if (v.src) { const s = v.src; v.src = null; ramp(v.g.gain, 0, fade); try { s.stop(ctx.currentTime + fade + 0.02); } catch { /* already stopped */ } }
  }
  const where = l => (l.pack && packs.has(l.pack) ? l.pack : l._ch || [...packs.keys()].find(c => packs.get(c).idx?.[l.id]));

  // ------------------------------------------------------------ effects
  function place(pos) {
    if (!pos) return { g: 1, pan: 0 };
    const c = near || ear.pos, dx = pos[0] - c[0], dy = pos[1] - c[1], dz = pos[2] - c[2], d = Math.hypot(dx, dy, dz);
    const g = d <= MIX.nearM ? 1 : clamp(1 - (d - MIX.nearM) / (MIX.farM - MIX.nearM)) ** 1.6;
    const ex = pos[0] - ear.pos[0], ez = pos[2] - ear.pos[2], l = Math.hypot(ex, ez) || 1, f = Math.hypot(ear.fwd[0], ear.fwd[2]) || 1;
    return { g, pan: ((ex * -ear.fwd[2] + ez * ear.fwd[0]) / (l * f)) * MIX.panWidth };
  }
  function play(name, p = {}, to) {
    const list = BANK[name]; if (!list) return null;
    let i = Math.floor(Math.random() * list.length); if (list.length > 1 && i === lastPick.get(name)) i = (i + 1) % list.length; lastPick.set(name, i);
    const [bank, at, len] = list[i], e = buffer(`sfx-${bank}.mp3`, 'sfx');
    if (!e.b) { const t = performance.now(); e.p.then(() => { if (performance.now() - t < 400 && !p.loop) play(name, p, to); }, () => {}); return null; }
    const pos = p.pos || p.actor?.pos, sp = p.pan !== undefined ? { g: 1, pan: p.pan } : place(pos), v = (p.vol ?? 1) * sp.g;
    if (v < 0.01 && !p.loop) return null;
    const now = ctx.currentTime;
    if (!p.loop) { if (live >= MIX.maxVoices || now - (lastAt.get(name) ?? -1) < MIX.sameGapSec) return null; lastAt.set(name, now); }
    const s = ctx.createBufferSource(); s.buffer = e.b;
    let rate = p.rate || 1;
    if (IN_KEY.test(name)) { const st = 12 * Math.log2(rate), snap = PENTA.reduce((a, b) => (Math.abs(b - st) < Math.abs(a - st) ? b : a)); rate = 2 ** ((snap + (music.cur ? SCORE[music.id]?.[2] || 0 : 0)) / 12); }
    else if (!TUNED.test(name)) rate *= 1 + rnd(-MIX.pitchJitter, MIX.pitchJitter);
    s.playbackRate.value = clamp(rate, 0.25, 4);
    if (BIG.test(name) && v > 0.4 && !ducked && !to) { ramp(bus.duckM.gain, MIX.dipMusic, 0.03); bus.duckM.gain.setTargetAtTime(1, now + MIX.dipSec, 0.25); }
    const g = gain(TUNED.test(name) ? v : v * rnd(0.88, 1.05), panner(sp.pan, to || (UI.test(name) ? bus.ui : bus.sfx))); s.connect(g);
    const t = now + Math.max(0, p.delay || 0);
    if (p.loop) { s.loop = true; s.loopStart = at + Math.min(0.1, len * 0.1); s.loopEnd = at + len * 0.8; s.start(t, at); }
    else { live++; s.onended = () => { live--; g.disconnect(); }; s.start(t, at, len); }
    return { s, g };
  }
  function stopLoop(k) { const l = loops.get(k); if (!l) return; loops.delete(k); if (l.h) { ramp(l.h.g.gain, 0, 0.15); try { l.h.s.stop(ctx.currentTime + 0.2); } catch { /* done */ } } }
  const resolve = (name, p) => (name === 'step' ? STEPS[p.surface] || 'step' : name);

  // ------------------------------------------------------------ loops
  function loopIn(b, len, to, v, fade, from = 0, rate = 1) {
    const s = ctx.createBufferSource(), g = gain(fade ? 0 : v, to); s.buffer = b; s.loop = true; s.loopStart = PAD; s.loopEnd = PAD + len; s.playbackRate.value = rate; s.connect(g);
    from = ((from % len) + len) % len; s.start(0, PAD + from); if (fade) ramp(g.gain, v, fade);
    return { s, g, t0: ctx.currentTime - from, len };
  }
  function loopOut(h, fade = 1) { if (!h) return; ramp(h.g.gain, 0, fade); try { h.s.stop(ctx.currentTime + fade + 0.1); } catch { /* done */ } }
  const levelGain = l => 0.55 + 0.6 * clamp(l);
  function shape(sec = 1) { if (!ctx) return; ramp(tone.frequency, 1800 + 18000 * clamp((music.level - 0.1) / 0.5) ** 2, sec); if (music.cur) ramp(music.cur.g.gain, levelGain(music.level), sec); }

  function startMusic(fade, sync) {
    const my = ++music.want, id = music.id, asked = performance.now();
    if (music.cur) { loopOut(music.cur, fade); music.cur = null; }
    if (!ctx || !SCORE[id]) return;
    buffer(`music/${id}.mp3`, 'music', MIX.keepMusic).p.then(b => {
      if (my !== music.want) return;
      music.cur = loopIn(b, SCORE[id][0], bus.duckM, levelGain(music.level), sync ? 0.03 : fade, sync ? (performance.now() - asked) / 1000 : 0);
    }, () => {});
  }
  function startAmb(fade) {
    const my = ++amb.want; for (const h of amb.cur) loopOut(h, fade); amb.cur = [];
    const A = AMB[amb.id]; if (!ctx || !A) return;
    amb.spotT = A.every ? rnd(A.every[0] * 0.5, A.every[1]) : 0;
    for (const [bed, v, rate] of A.beds) if (BEDS[bed]) buffer(`amb/${bed}.mp3`, 'amb', MIX.keepBeds).p.then(b => { if (my === amb.want) amb.cur.push(loopIn(b, BEDS[bed], bus.duckA, v, fade, rnd(0, BEDS[bed]), rate || 1)); }, () => {});
  }

  function footsteps(g, dt) {
    if (!g?.actors || dt <= 0) return;
    const c = g.player && !g.cine ? g.player.pos : ear.pos; let n = 0;
    for (const a of g.actors.values()) {
      if (a.speed < 0.6 || !a.grounded || a.mode !== 'ground' || !a.visible || a.data.silent || a.body === 'bird' || a.body === 'dronkey' || a.mount) continue;
      const me = a === g.player;
      if (!me && (n > 4 || Math.hypot(a.pos[0] - c[0], a.pos[2] - c[2]) > MIX.stepRangeM)) continue;
      n++;
      const stride = clamp(a.height * 0.42, 0.35, 2.2) * (a.speed > 4 ? 1.5 : 1) * (a.body === 'quad' ? 0.7 : 1);
      let d = (steps.get(a) ?? stride * 0.6) + a.speed * dt;
      if (d >= stride) {
        d = 0; const big = a.height > 1.9 && a.body !== 'human' && a.body !== 'quad', small = a.height < 1.2;
        const name = a.body === 'quad' && a.cast !== 'critter' && a.cast !== 'cat' ? 'hoof' : STEPS[a.surface] || 'step';
        const v = (me ? MIX.stepGain : MIX.otherStepGain) * (a.sneak ? 0.35 : 1) * (small ? 0.6 : 1) * clamp(0.5 + a.speed / 6, 0.5, 1.1);
        play(name, { pos: me ? undefined : a.pos, vol: v, rate: big ? 0.8 : small ? 1.3 : a.cast === 'donkey' ? 1.15 : 1 });
        if (big && me) play('thud', { vol: v * 0.22, rate: 0.7 });
      }
      steps.set(a, d);
    }
  }

  const api = {
    attach(c, master) {
      if (ctx) return; ctx = c;
      const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -8; lim.knee.value = 6; lim.ratio.value = 8; lim.attack.value = 0.004; lim.release.value = 0.2; lim.connect(master);
      out = gain(vol.master, lim);
      for (const k of ['voice', 'music', 'sfx', 'amb', 'ui']) bus[k] = gain(0, out);
      tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 20000; tone.Q.value = 0.5; tone.connect(bus.music);
      bus.duckM = gain(1, tone); bus.duckA = gain(1, bus.amb);
      verb = ctx.createConvolver(); verb.buffer = impulse(1.8); verbIn = gain(wet, verb); verb.connect(gain(0.8, out));
      bus.sfx.connect(verbIn); bus.voice.connect(gain(0.35, verbIn));
      apply(); shape(0.05);
      buffer('sfx-core.mp3', 'sfx').p.then(() => buffer('sfx-more.mp3', 'sfx'), () => {});
      if (music.id !== 'none') startMusic(1); if (amb.id !== 'none') startAmb(1.5);
    },
    setVolumes(v) { for (const k in vol) if (typeof v[k] === 'number') vol[k] = clamp(v[k]); apply(); },
    async loadChapter(id) {
      if (!have.has(id)) return;
      let P = packs.get(id);
      if (!P) {
        P = {}; packs.set(id, P);
        P.p = Promise.all([get(`voice/${id}.json`).then(r => r.json()), get(`voice/${id}.mp3`).then(r => r.arrayBuffer())]).then(([idx, data]) => { P.idx = idx; P.data = data; });
        P.p.catch(e => { console.warn('audio', e); packs.delete(id); });
      }
      await P.p.catch(() => {});
    },
    unloadChapter(id) { if (id === 'barks') return; packs.delete(id); for (const k of [...clips.keys()]) if (k.startsWith(id + '/')) clips.delete(k); },
    voiceDur(ch, id) { return entry(ch, id)?.[2] || 0; },
    mouth(line) {
      const ch = line && where(line), e = ch && entry(ch, line.id); if (!e) return null;
      const v = voice?.line === line ? voice : bark?.line === line ? bark : null;
      const t = v?.src ? ctx.currentTime - v.t0 - (v.buf.duration > e[2] + 0.03 ? LAG : 0) : line.t, i = Math.floor(t * FPS); // LAG: MP3 encoder delay
      if (!line.track || line.track.guessed) { const P = packs.get(ch); (P.tracks ||= {})[line.id] ||= makeTrack(e); line.track = P.tracks[line.id]; }
      line.lips = line.track.at(t, line.lips || undefined);
      if (i < 0 || i >= e[3].length) { line.viseme = 'M'; return 0; }
      line.viseme = line.track.aligned ? line.lips.viseme : e[4][i] || 'M';
      return parseInt(e[3][i], 36) / 35;
    },
    say(ch, line) {
      if (!line) return; line._ch = ch;
      if (!ctx || !entry(ch, line.id)) return;
      const isBark = !!line.bark;
      if (isBark) { if (voice) return; halt(bark); } else { halt(voice); halt(bark); bark = null; }
      const a = line.actorRef, pan = a && !line.vo ? place(a.pos).pan * 0.4 : 0;
      const v = { line, g: gain(isBark ? MIX.barkGain : 1, panner(pan, bus.voice)), at: 0 };
      if (isBark) bark = v; else { voice = v; duck(true); }
      const asked = ctx.currentTime;
      clip(ch, line.id).then(b => { v.buf = b; const late = ctx.currentTime - asked; startVoice(v, late > 0.25 ? late : 0); }, () => { if (voice === v) { voice = null; duck(false); } });
      // Decode the line that most likely follows.
      if (!isBark) { const P = packs.get(ch); P.keys ||= Object.keys(P.idx); const nx = P.keys[P.keys.indexOf(line.id) + 1]; if (nx) clip(ch, nx).catch(() => {}); }
    },
    stopVoice(line) {
      if (voice && (!line || voice.line === line)) {
        // A line that ran its course may finish its last breath.
        const left = voice.src ? voice.buf.duration - (ctx.currentTime - voice.t0) : 1;
        if (!(line && left < 0.3)) halt(voice);
        voice = null; duck(false);
      }
      if (bark && (!line || bark.line === line)) { halt(bark); bark = null; }
    },
    sfx(name, p = {}) {
      if (p.stop !== undefined) return stopLoop(p.stop);
      if (!ctx) return;
      name = resolve(name, p);
      if (p.loop) {
        const k = p.key ?? name; stopLoop(k); const l = { h: play(name, p) }; loops.set(k, l);
        const bank = BANK[name]?.[0][0];
        if (!l.h && bank) buffer(`sfx-${bank}.mp3`, 'sfx').p.then(() => { if (loops.get(k) === l) l.h = play(name, p); }, () => {});
        return;
      }
      if (paused && !UI.test(name)) return;
      play(name, p);
    },
    music(id, p = {}) {
      id = id || 'none'; music.level = p.level ?? music.level;
      if (id === music.id && !p.restart) return shape(p.fade ?? 1);
      music.id = id; shape(0.3); startMusic(p.fade ?? (p.restart ? 0.3 : MIX.musicFadeSec), !!p.restart);
    },
    intensity(v) { music.level = clamp(v); shape(1.5); },
    ambience(id, p = {}) {
      id = id || 'none'; const g = p.vol ?? p.level ?? 1;
      if (g !== amb.gain) { amb.gain = g; apply(); }
      if (id === amb.id) return;
      amb.id = id; setVerb(AMB[id]?.verb ?? 0.08); startAmb(p.fade ?? MIX.ambFadeSec);
    },
    update(dt, listener, state = {}) {
      if (listener) ear = listener;
      const g = state.g; if (!ctx || !g) return;
      near = g.player && !g.cine ? g.player.pos : null;
      const r = g.setDef?.env?.reverb; if (typeof r === 'number' && r !== wet) setVerb(r);
      footsteps(g, dt * (state.scale ?? 1));
      const A = AMB[amb.id];
      if (A?.spots && (amb.spotT -= dt) <= 0) { amb.spotT = rnd(...A.every); const [n, v, rate] = A.spots[Math.floor(Math.random() * A.spots.length)]; play(n, { vol: v, rate, pan: rnd(-0.7, 0.7) }, bus.duckA); }
      // Keep the score on the beat of a rhythm game.
      const s = g.ui?.activity, m = music.cur;
      if (s?.kind === 'rhythm' && m && TEMPO[music.id] && Math.abs(60 / TEMPO[music.id] - s.gap) < 0.01 && !s._synced) {
        s._synced = true; const bar = s.gap * 4, pos = ctx.currentTime - m.t0, off = (((pos - s.t) % bar) + bar) % bar;
        if (Math.min(off, bar - off) > 0.06) { loopOut(m, 0.1); music.cur = loopIn(m.s.buffer, m.len, bus.duckM, levelGain(music.level), 0.1, Math.floor(pos / bar) * bar + (s.t % bar)); }
      }
    },
    pause(on) {
      if (paused === !!on) return; paused = !!on; if (!ctx) return;
      apply();
      if (paused) {
        for (const v of [voice, bark]) if (v?.src) { v.at = ctx.currentTime - v.t0; const s = v.src; v.src = null; s.stop(); }
        for (const l of loops.values()) if (l.h) { l.v = l.h.g.gain.value; ramp(l.h.g.gain, 0, 0.05); }
      } else {
        for (const v of [voice, bark]) if (v && !v.src) startVoice(v, v.at);
        for (const l of loops.values()) if (l.h && l.v !== undefined) ramp(l.h.g.gain, l.v, 0.1);
      }
    },
    stopAll() {
      halt(voice); halt(bark); voice = bark = null; duck(false);
      for (const k of [...loops.keys()]) stopLoop(k);
      music.id = 'none'; amb.id = 'none'; amb.gain = 1; near = null; startMusic(0.6); startAmb(0.6);
    },
    // Ends looping effects; called between scenes.
    stopLoops() { for (const k of [...loops.keys()]) stopLoop(k); },
    // -> {url, start, dur} (voices add offset and bytes) for offline mixing.
    locate(kind, id, ch) {
      if (kind === 'voice' || kind === 'line') { const e = entry(ch, id); return e ? { url: url(`${DIR}voice/${ch}.mp3`), file: `${DIR}voice/${ch}.mp3`, offset: e[0], bytes: e[1], start: 0, dur: e[2] } : null; }
      if (kind === 'music') return SCORE[id] ? { url: url(`${DIR}music/${id}.mp3`), file: `${DIR}music/${id}.mp3`, start: PAD, dur: SCORE[id][0], bpm: SCORE[id][1] } : null;
      if (kind === 'ambience') { const b = AMB[id]?.beds[0][0] || id; return BEDS[b] ? { url: url(`${DIR}amb/${b}.mp3`), file: `${DIR}amb/${b}.mp3`, start: PAD, dur: BEDS[b] } : null; }
      const e = BANK[id]?.[0]; return e ? { url: url(`${DIR}sfx-${e[0]}.mp3`), file: `${DIR}sfx-${e[0]}.mp3`, start: e[1], dur: e[2] } : null;
    },
    state: () => ({ on: !!ctx && ctx.state === 'running', music: music.id, playing: !!music.cur, amb: amb.id, beds: amb.cur.length, voice: voice?.line.id || null, speaking: !!voice?.src, packs: [...packs.keys()], live }),
  };
  return api;
}
