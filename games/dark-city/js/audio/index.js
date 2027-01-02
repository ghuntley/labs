// Music, ambience and effects for Dark City. See README.md beside this file.
import { clamp } from '../core/util.js';
import { T } from './tuning.js';
import { BANK } from './bank.js';
import { Engine, vec, sceneFiles, loopFiles } from './engine.js';
import { Store, prefetch } from './store.js';
import { LOOPS, SCENES, soundDef, surface, own, resolve } from './defs.js';
import { SPACES } from './spaces.js';
import { cityVoice } from './citysound.js';

export { T as TUNING };

const arr = v => (v == null ? [] : Array.isArray(v) ? v : typeof v === 'string' ? [v] : typeof v[Symbol.iterator] === 'function' ? [...v] : []);
const isPhone = () => { const n = globalThis.navigator; return !!n && (/iPhone|iPad|iPod|Android/i.test(n.userAgent || '') || (n.platform === 'MacIntel' && n.maxTouchPoints > 1) || (n.deviceMemory && n.deviceMemory <= 4)); };

// Plain, serialisable copy of call options.
function plain(o) {
  if (o === null || o === undefined || typeof o !== 'object') return o;
  const v = (Array.isArray(o) || o.isVector3 || o.isObject3D) ? vec(o) : null; if (v) return v.map(r3);
  const out = {};
  for (const k in o) {
    const x = o[k];
    if (typeof x === 'function' || x === undefined) continue;
    if (x && typeof x === 'object') { const p = vec(x); if (p) out[k] = p.map(r3); }
    else out[k] = typeof x === 'number' ? r3(x) : x;
  }
  return out;
}
const r3 = x => Math.round(x * 1000) / 1000;
const r2 = x => Math.round(x * 100) / 100;

function filesFor({ music, sfx, ambience, loops } = {}) {
  const out = new Set();
  const all = (v, table) => (v === true || v === 'all' ? Object.keys(table) : arr(v));
  for (const m of all(music, BANK.music)) for (const f of own(BANK.music, m)?.f || []) out.add('music:' + f[0]);
  for (const s of all(sfx, BANK.sfx)) {
    const id = resolve(s);
    if (id) out.add(BANK.sfx[id].b); else if (own(BANK.banks, s)) out.add(s);
    for (const f of loopFiles(s)) out.add(f);
  }
  for (const a of all(ambience, SCENES)) for (const f of sceneFiles(a)) out.add(f);
  for (const l of all(loops, LOOPS)) for (const f of loopFiles(l)) out.add(f);
  return [...out];
}

export function createAudio({ capture = false, quality, seed = 1, onCaption = null } = {}) {
  const log = [];
  let t = 0, E = null, store = null, handleN = 0, lastTick = 0, timer = null;
  const tier = quality == null ? null : typeof quality === 'object' ? quality.level : typeof quality === 'number' ? quality : ['min', 'low', 'medium', 'high', 'ultra'].indexOf(quality);
  const low = tier === 0 || tier === 1 || (isPhone() && !(tier > 2)), min = tier === 0;
  // state asked for before a context arrives
  const S = { music: null, musicO: {}, inten: null, amb: null, ambO: {}, duck: 0, muffle: 0, reverb: undefined, vols: {}, paused: false, pos: [0, 0, 0], fwd: [0, 0, 1] };
  const early = new Set(), cities = new Set();
  let caption = onCaption, wanted = [], wantedMusic = [];

  // ---- capture log
  const lastRec = {};
  const rec = (type, id, o) => { if (capture) log.push({ t: r3(t), type, id, o: plain(o) }); };
  const recSlow = (key, type, id, o, force) => {
    if (!capture) return;
    const L = lastRec[key] ||= { t: -1, q: null };
    const c = { t: r3(t), type, id, o: plain(o) };
    if (L.q && type === 'set') c.o = { ...L.q.o, ...c.o };
    else if (L.q && type === 'stop') log.push(L.q);
    if (force || t - L.t >= 1 / T.captureHz) { L.t = t; L.q = null; log.push(c); } else L.q = c;
  };
  const flush = all => { for (const k in lastRec) { const L = lastRec[k]; if (L.q && (all || t - L.t >= 1 / T.captureHz)) { log.push(L.q); L.t = t; L.q = null; } } };

  const tick = dt => { if (!E) return; for (const c of cities) c.update(dt); E.update(dt); };

  function handle(id, kind) {
    const h = { id, n: ++handleN, stopped: false, duration: 0 };
    const inner = {}, born = t;
    let live = true;
    Object.defineProperty(h, '_', { value: inner });
    Object.defineProperty(h, 'playing', { enumerable: true, set(v) { live = v; }, get() {
      if (!live || h.stopped || inner.done) return false;
      if (kind === 'loop') return true;
      return inner.v ? !inner.v.dead && (!E || E.now < inner.v.end) : t - born < h.duration;
    } });
    h.stop = f => {
      if (h.stopped) return h; h.stopped = true; h.playing = false;
      if (kind === 'loop') { recSlow('h' + h.n, 'stop', h.n, f, true); early.delete(h); E?.stopLoop(inner, f); }
      else { rec('stop', h.n, f); inner.stopped = true; if (inner.v && E) E.kill(inner.v, E.now, typeof f === 'number' ? Math.max(0.01, f) : T.stopFadeSec); }
      return h;
    };
    h.set = o => {
      if (h.stopped || o == null) return h;
      if (typeof o === 'number') o = { vol: o };
      if (kind === 'loop') { recSlow('h' + h.n, 'set', h.n, o); if (E && inner.o) E.setLoop(inner, o); else Object.assign((h._o ||= {}), o); }
      else if (inner.v && E && !inner.v.dead && E.now < inner.v.end && o.vol !== undefined) inner.v.A.glide(clamp(+o.vol || 0, 0, 4), E.now, 0.05);
      return h;
    };
    return h;
  }

  const api = {
    attach(ctx, out) {
      if (!ctx || capture) return api;
      if (E) { if (E.c === ctx) return api; E.dispose(); store.clear(); }
      store = new Store(ctx, { low });
      E = new Engine(ctx, out || ctx.destination, store, { low, min, seed });
      E.onCaption = caption;
      E.volumes(S.vols); E.listener(S.pos, S.fwd); E.inten = S.inten;
      if (S.duck) E.duck(S.duck); if (S.muffle) E.muffle(S.muffle, 0);
      if (S.amb) E.ambience(S.amb, S.ambO);
      if (S.reverb !== undefined) E.reverb(S.reverb);
      if (S.music) E.music(S.music, S.musicO);
      for (const h of early) E.loop(h.id, h._o, h._);
      early.clear();
      if (S.paused) E.pause(true);
      for (const k of ['core', ...(min ? [] : ['tune']), ...wanted]) store.load(k);
      if (wantedMusic.length) api.preload({ music: wantedMusic });
      wanted = []; wantedMusic = [];
      // fetch the remaining banks quietly, one at a time, so that a first use is not late
      if (!min) (async st => {
        await new Promise(r => setTimeout(r, T.warmDelaySec * 1000));
        for (const k of ['loop:tuneHum', 'loop:tuneHigh', 'city', 'fight', 'world', 'street', 'loop:machine']) {
          if (st.dead) return;
          if (low && (k === 'street' || k === 'world')) await prefetch(k).catch(() => {}); else await st.load(k);
        }
      })(store);
      // keep housekeeping alive if the host stops calling update()
      clearInterval(timer);
      timer = setInterval(() => { const n = Date.now(); if (E && n - lastTick > 500) tick(0.25); }, 250);
      timer?.unref?.();
      return api;
    },

    async preload(o = {}) {
      if (capture) return;
      o = o || {};
      if (Array.isArray(o)) o = { music: o.filter(i => own(BANK.music, i)), sfx: o.filter(i => !own(BANK.music, i)), ambience: o.filter(i => own(SCENES, i)) };
      const files = filesFor(o);
      const mus = arr(o.music === true || o.music === 'all' ? [] : o.music).filter(m => own(BANK.music, m));
      if (!store) {
        wanted = [...new Set([...wanted, ...files.filter(f => !f.startsWith('music:'))])];
        wantedMusic = [...new Set([...mus, ...wantedMusic])].slice(0, T.musicCacheCount);
        await Promise.all(['core', ...files].map(f => prefetch(f).catch(() => {})));
        return;
      }
      for (const m of mus.slice(0, T.musicCacheCount)) store.touch(BANK.music[m].f.map(f => 'music:' + f[0]));
      if (E.cur) store.touch(E.cur.M.f.map(f => 'music:' + f[0]));
      const keep = new Set(store.recent.slice(-T.musicCacheCount).flat());
      await Promise.all(['core', ...files].filter(f => !f.startsWith('music:') || keep.has(f)).map(f => store.load(f)));
    },

    sfx(id, o) {
      o = o || {};
      const h = handle(id, 'sfx'), key = resolve(id), B = key && BANK.sfx[key];
      if (B) h.duration = B.v[0][1] / (o.rate || 1);
      if (capture) { rec('sfx', id, { ...plain(o), h: h.n }); if (!B) h.playing = false; }
      else if (E) { E.sfx(id, o, h._); if (h._.dur) h.duration = h._.dur; if (!h._.id) h.playing = false; }
      else { h.playing = false; const D = B && soundDef(key); if (D?.cap && caption) caption({ id: key, text: D.cap, pan: 0, dist: 0, pos: vec(o.pos) }); }
      return h;
    },
    // Footstep for a material id from core/vocab.js.
    step(material, o) { return api.sfx(surface(material), o); },

    loop(id, o) {
      o = o || {}; const h = handle(id, 'loop');
      if (capture) { rec('loop', id, { ...plain(o), h: h.n }); if (!loopFiles(id).length) h.playing = false; }
      else if (E) { E.loop(id, { ...o }, h._); if (!h._.D) h.playing = false; }
      else { h._o = { ...o }; early.add(h); }
      return h;
    },

    music(id, o) {
      if (typeof o === 'number') o = { fade: o };
      rec('music', id ?? null, o);
      S.music = own(BANK.music, id) ? id : null; S.musicO = o || {};
      if (o && o.intensity !== undefined) S.inten = o.intensity;
      E?.music(id, o || {});
    },
    intensity(v) {
      const jump = v === null || S.inten === null || Math.abs(v - (lastRec.i?.v ?? -1)) > 0.08;
      if (capture) { recSlow('i', 'intensity', v, undefined, jump); if (jump) lastRec.i.v = v; }
      S.inten = v ?? null; E?.intensity(v);
    },
    ambience(id, o) {
      if (typeof o === 'number') o = { fade: o };
      rec('ambience', id ?? null, o);
      if (id !== S.amb && !E && t - (S.pinAt ?? -9) > 0.5) S.reverb = undefined;
      S.amb = own(SCENES, id) ? id : null; S.ambO = o || {};
      E?.ambience(id, o || {});
    },
    listener(pos, fwd) {
      if (pos && pos.isObject3D && !fwd) { const e = pos.matrixWorld.elements; fwd = [-e[8], -e[9], -e[10]]; }
      else if (typeof fwd === 'number') fwd = [Math.sin(fwd), 0, Math.cos(fwd)];
      const p = vec(pos), f = vec(fwd);
      if (p) S.pos = p; if (f) S.fwd = f;
      if (capture) {
        const a = S.pos.map(r2), b = S.fwd.map(r2), key = a + '|' + b;
        if (key !== lastRec.lk) { lastRec.lk = key; recSlow('l', 'listener', a, b); }
      }
      E?.listener(p, f);
    },
    listenerPos: () => S.pos,
    backdrop: () => !S.amb && S.music === 'title',
    duck(v) { v = clamp(+v || 0, 0, 1); if (v !== S.duck) recSlow('d', 'duck', v, undefined, v === 0 || v === 1 || S.duck === 0); S.duck = v; E?.duck(v); },
    muffle(v, sec) { v = clamp(+v || 0, 0, 1); if (v !== S.muffle) recSlow('m', 'muffle', v, sec, v === 0 || v === 1); S.muffle = v; E?.muffle(v, sec); },
    reverb(kind, o) { rec('reverb', kind ?? null, o); S.reverb = kind === 'auto' ? undefined : kind; S.pinAt = t; E?.reverb(kind === undefined ? 'auto' : kind, o); },
    volumes(v) { if (!v) return { ...S.vols }; rec('volumes', null, v); Object.assign(S.vols, v); E?.volumes(v); return { ...S.vols }; },
    pause(on) { on = on === undefined ? true : !!on; if (on !== S.paused) rec('pause', on); S.paused = on; E?.pause(on); },
    update(dt) {
      dt = +dt || 0; t += dt;
      if (capture) { for (const c of cities) c.update(dt); flush(false); return; }
      lastTick = Date.now(); tick(dt);
    },
    stopAll(f) {
      rec('stopAll', null, f);
      for (const c of cities) c.stop(0.05);
      cities.clear(); early.clear();
      Object.assign(S, { music: null, amb: null, duck: 0, muffle: 0, reverb: undefined, inten: null });
      E?.stopAll(f);
    },

    // Voices a core City automatically until the returned handle (or stopAll) stops it.
    city(city, o) {
      if (!capture) api.preload({ sfx: ['city', 'grind', 'strain', 'city'] });
      const c = cityVoice(api, city, o || {}); const w = { update: c.update, stop: f => { c.stop(f); cities.delete(w); } }; cities.add(w); return w; },
    captions(fn) { caption = fn; if (E) E.onCaption = fn; },
    has: id => !!(resolve(id) || own(BANK.music, id) || own(SCENES, id) || own(LOOPS, id)),
    state: () => ({ attached: !!E, music: E ? E.want : S.music, playing: E?.cur?.id || null, intensity: E?.cur?.k ?? S.inten, ambience: E ? E.wantScene : S.amb,
      reverb: E?.space || 'none', duck: S.duck, muffle: S.muffle, paused: S.paused, voices: E ? E.voices.length : 0, loops: E ? E.loops.size : early.size,
      time: E?.cur ? E.cur.srcs[0].pos(E.now) : 0, memoryMB: store ? +(store.bytes() / 1e6).toFixed(1) : 0 }),
    dispose() { clearInterval(timer); api.stopAll(0.05); E?.dispose(); store?.clear(); E = store = null; },

    cues: () => { if (capture) { flush(true); log.sort((a, b) => a.t - b.t); } return log; },
    clearCues() { log.length = 0; },
    // Offline render of recorded cues for the trailer: returns a stereo AudioBuffer.
    async mix(cues, seconds, sampleRate = 48000, o = {}) { return mixCues(cues || log, seconds, sampleRate, { seed, ...o }); },
  };
  return api;
}

export const CATALOG = {
  music: Object.keys(BANK.music), ambience: Object.keys(SCENES), sfx: Object.keys(BANK.sfx).filter(k => !k.startsWith('_')),
  loops: Object.keys(LOOPS), reverbs: Object.keys(SPACES),
  info: id => own(BANK.music, id) || null,
};

// ---------------------------------------------------------------- offline
const STATE = new Set(['music', 'ambience', 'intensity', 'listener', 'duck', 'muffle', 'reverb', 'volumes', 'pause']);

function normalise(cues) {
  const out = [];
  for (const c of cues || []) {
    if (!c) continue;
    let { type, id, o } = c; const t = +(c.t ?? c.time ?? c.at ?? 0) || 0;
    if (!type) for (const k of ['sfx', 'music', 'ambience', 'loop', 'intensity', 'duck', 'muffle', 'reverb']) if (c[k] !== undefined) { type = k; id = c[k]; o = { ...c }; break; }
    if (type === 'volume' || type === 'vol') type = 'volumes';
    if (type === 'sound' || type === 'play') type = 'sfx';
    if (type === 'amb') type = 'ambience';
    if (o === undefined && (c.vol !== undefined || c.pos || c.rate || c.fade !== undefined)) o = c;
    if (type === 'volumes' && !o) o = id;
    if (typeof o === 'number' && (type === 'music' || type === 'ambience')) o = { fade: o };
    out.push({ t, type, id, o, h: c.h });
  }
  return out.map((c, i) => [c, i]).sort((a, b) => a[0].t - b[0].t || a[1] - b[1]).map(a => a[0]);
}

export async function mixCues(cues, seconds, rate = 48000, { from = 0, seed = 1, tail = 0, normalize = 0 } = {}) {
  const C = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  if (!C) throw new Error('audio.mix needs OfflineAudioContext: call it in a browser page');
  let list = normalise(cues);
  if (!seconds) seconds = Math.max(1, ...list.map(c => c.t - from)) + 2;
  if (from) list = list.map(c => ({ ...c, t: c.t - from }));
  list = list.filter(c => c.t < seconds);
  // the limiter needs a moment to settle after a context starts, so render a lead-in and cut it off
  const lead = Math.round(0.4 * rate / 128) * 128, len = Math.max(1, Math.ceil(seconds * rate)), t0 = lead / rate;
  const ctx = new C(2, lead + len, rate);
  const store = new Store(ctx, { keepAll: true });
  const need = { music: [], sfx: [], ambience: [], loops: [] };
  for (const c of list) {
    if (c.type === 'music') need.music.push(c.id); else if (c.type === 'sfx') need.sfx.push(c.id);
    else if (c.type === 'ambience') need.ambience.push(c.id); else if (c.type === 'loop') need.loops.push(c.id);
  }
  if (need.sfx.includes('radioOn') && need.ambience.includes('club')) need.ambience.push('radio');
  await Promise.all(filesFor(need).map(f => store.load(f)));
  const E = new Engine(ctx, ctx.destination, store, { offline: true, seed });
  E.clock = t0;
  const H = new Map(); let auto = 0;

  const apply = (c, pre) => {
    const o = c.o && typeof c.o === 'object' ? c.o : {};
    const lead = pre ? -c.t : 0;
    switch (c.type) {
      case 'sfx': {
        if (pre) break;
        const h = {}; E.sfx(c.id, o, h); if (o.h !== undefined) H.set(o.h, h); break;
      }
      case 'loop': { const h = E.loop(c.id, pre ? { ...o, fade: 0.01 } : { ...o }); H.set(o.h ?? c.h ?? `_${auto++}`, h); break; }
      case 'set': { const h = H.get(c.id); if (h?.o) E.setLoop(h, pre ? { ...o, glide: 0 } : o); break; }
      case 'stop': {
        let h = H.get(c.id);
        if (!h) for (const x of H.values()) if (x.id === c.id && x.o && !x.done) { h = x; break; }
        if (h?.o) E.stopLoop(h, pre ? 0.02 : c.o); else if (h?.v) E.kill(h.v, E.now, typeof c.o === 'number' ? Math.max(0.01, c.o) : T.stopFadeSec);
        break;
      }
      case 'music': E.music(c.id, pre ? { ...o, fade: 0.01, skip: lead } : o); break;
      case 'intensity': E.intensity(c.id, pre || o.now); break;
      case 'ambience': E.ambience(c.id, pre ? { ...o, fade: 0.02 } : o); break;
      case 'listener': E.listener(c.id ?? o.pos, Array.isArray(c.o) ? c.o : o.fwd); break;
      case 'duck': E.duck(c.id, pre); break;
      case 'muffle': E.muffle(c.id, pre ? 0 : typeof c.o === 'number' ? c.o : o.fade); break;
      case 'reverb': E.reverb(c.id === undefined ? 'auto' : c.id, pre ? { fade: 0.01 } : c.o); break;
      case 'volumes': E.volumes(o); break;
      case 'pause': E.pause(c.id); break;
      case 'stopAll': E.stopAll(pre ? 0.02 : typeof c.o === 'number' ? c.o : 0.3); break;
    }
  };

  // Before the window: collapse to the state in force at t = 0.
  const pre = list.filter(c => c.t < 0), run = list.filter(c => c.t >= 0);
  if (pre.length) {
    let start = 0; pre.forEach((c, i) => { if (c.type === 'stopAll') start = i + 1; });
    const keep = [], lastOf = {};
    pre.forEach((c, i) => { if (STATE.has(c.type) && (i >= start || ['intensity', 'listener', 'volumes', 'pause'].includes(c.type))) { if (c.type === 'music' && lastOf.music && lastOf.music.id === c.id) c = { ...c, t: lastOf.music.t, o: { ...lastOf.music.o, ...c.o } }; if (c.type === 'volumes' && lastOf.volumes) c = { ...c, o: { ...lastOf.volumes.o, ...c.o } }; lastOf[c.type] = c; } });
    const dead = new Set(pre.filter(c => c.type === 'stop' && c.id != null).map(c => c.id));
    for (const k of ['volumes', 'listener', 'intensity', 'ambience', 'reverb', 'music', 'duck', 'muffle', 'pause']) if (lastOf[k]) {
      if (k === 'reverb' && lastOf.ambience && lastOf.ambience.t - lastOf.reverb.t > 0.5) continue;
      keep.push(lastOf[k]);
    }
    for (const c of keep) apply(c, true);
    pre.forEach((c, i) => { if (i >= start && ((c.type === 'loop' && !dead.has(c.o?.h ?? c.h)) || c.type === 'set')) apply(c, true); });
  }
  const dt = 1 / 60; let i = 0;
  for (let f = 0, n = Math.ceil(seconds / dt); f < n; f++) {
    const end = (f + 1) * dt;
    while (i < run.length && run[i].t < end) { E.clock = Math.max(E.clock, t0 + run[i].t); apply(run[i++], false); E.update(0); }
    E.clock = Math.max(E.clock, t0 + end); E.update(dt);
  }
  if (tail > 0) E.gateA.ramp(0, t0 + Math.max(0, seconds - tail), Math.min(tail, seconds));
  const full = await new Promise((ok, no) => { ctx.oncomplete = e => ok(e.renderedBuffer); const p = ctx.startRendering(); if (p?.then) p.then(ok, no); });
  const buf = ctx.createBuffer(2, len, rate);
  let pk = 0; const ch = [buf.getChannelData(0), buf.getChannelData(1)];
  for (let c = 0; c < 2; c++) ch[c].set(full.getChannelData(c).subarray(lead, lead + len));
  for (const d of ch) for (let k = 0; k < d.length; k++) { const a = Math.abs(d[k]); if (a > pk) pk = a; }
  const g = normalize ? normalize / (pk || 1) : pk > 0.98 ? 0.98 / pk : 1;
  if (g !== 1) for (const d of ch) for (let k = 0; k < d.length; k++) d[k] *= g;
  return buf;
}

// 16-bit WAV bytes of an AudioBuffer, for saving a mix.
export function toWav(buf) {
  const n = buf.length, ch = buf.numberOfChannels, out = new DataView(new ArrayBuffer(44 + n * ch * 2));
  const str = (o, s) => { for (let i = 0; i < s.length; i++) out.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); out.setUint32(4, 36 + n * ch * 2, true); str(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, ch, true);
  out.setUint32(24, buf.sampleRate, true); out.setUint32(28, buf.sampleRate * ch * 2, true); out.setUint16(32, ch * 2, true); out.setUint16(34, 16, true);
  str(36, 'data'); out.setUint32(40, n * ch * 2, true);
  const d = [...Array(ch)].map((_, c) => buf.getChannelData(c));
  for (let i = 0, o = 44; i < n; i++) for (let c = 0; c < ch; c++, o += 2) out.setInt16(o, clamp(d[c][i], -1, 1) * 32767, true);
  return new Uint8Array(out.buffer);
}
