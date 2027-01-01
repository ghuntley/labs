import { audioSession } from '../../audio-session.js';
import { renderSfx, renderSong, SFX_RATE, MUSIC_RATE, VARIANTS, SFX_NAMES } from './synth.js';
import { VOICE } from './voice-index.js';
import { V } from '../core/tuning.js';

const LIMIT = { boom: 4, brick: 3, drop: 3, wall: 2, hop: 2, appear: 1, land: 2, thud: 2, fizz: 2 };

export function createAudio(prefs, onCaption) {
  let ctx, sfxBus, musicBus, voiceBus, duck;
  const cache = new Map(), songs = new Map(), lastVar = {}, live = {}, lastAt = {};
  let worker, pending = new Set(), want = null, playing = null;
  let voiceBuf = null, voiceLoading = false, voiceSrc = null, voiceEnd = 0, voicePri = 0, lastVoice = -9;
  const lastLine = {};

  const session = audioSession({ gain: 0.9, muted: prefs.mute, connect });

  function connect(c, master) {
    ctx = c;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.2;
    comp.connect(master);
    sfxBus = ctx.createGain(); musicBus = ctx.createGain(); voiceBus = ctx.createGain(); duck = ctx.createGain();
    sfxBus.connect(comp); voiceBus.connect(comp); musicBus.connect(duck); duck.connect(comp);
    mix();
    // Warm the common effects in small slices.
    const queue = ['drop', 'boom', 'brick', 'pick', 'ui', 'select', 'go', ...SFX_NAMES];
    const warm = () => { const n = queue.shift(); if (!n) return; buffers(n); setTimeout(warm, 16); };
    setTimeout(warm, 50);
    try {
      worker = new Worker(new URL('./studio.js', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }) => loaded(data.name, data.ch, data.rate);
      worker.onerror = () => { worker = null; for (const n of pending) fallback(n); };
    } catch { worker = null; }
    loadVoice();
    if (want) music(want);
  }
  function toBuffer(chans, rate) {
    const b = ctx.createBuffer(chans.length, chans[0].length, rate);
    chans.forEach((c, i) => b.getChannelData(i).set(c));
    return b;
  }
  function buffers(name) {
    let list = cache.get(name);
    if (!list) {
      list = Array.from({ length: VARIANTS[name] ?? 1 }, (_, v) => toBuffer([renderSfx(name, v)], SFX_RATE));
      cache.set(name, list);
    }
    return list;
  }
  function mix() {
    session.mute(!!prefs.mute);
    if (!ctx) return;
    const t = ctx.currentTime;
    sfxBus.gain.setTargetAtTime(prefs.sfx * 0.8, t, 0.02);
    musicBus.gain.setTargetAtTime(prefs.music * 0.55, t, 0.05);
    voiceBus.gain.setTargetAtTime(prefs.voice * 1.1, t, 0.02);
    if (prefs.music > 0 && want && !playing) music(want);
  }

  function play(name, { vol = 1, pan = 0, rate = 1, vary = 0.06, delay = 0 } = {}) {
    if (!ctx || prefs.mute || prefs.sfx <= 0 || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const lim = LIMIT[name] ?? 3;
    if ((live[name] ?? 0) >= lim || now - (lastAt[name] ?? -1) < 0.03) return;
    lastAt[name] = now;
    const list = buffers(name);
    let v = Math.floor(Math.random() * list.length);
    if (list.length > 1 && v === lastVar[name]) v = (v + 1) % list.length;
    lastVar[name] = v;
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = list[v];
    src.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary);
    g.gain.value = vol;
    src.connect(g);
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(sfxBus); }
    else g.connect(sfxBus);
    live[name] = (live[name] ?? 0) + 1;
    src.onended = () => { live[name]--; };
    src.start(now + delay);
  }

  function duckFor(sec, db = V.duckDb) {
    if (!ctx) return;
    const t = ctx.currentTime, g = duck.gain;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(10 ** (-db / 20), t, 0.03);
    g.setTargetAtTime(1, t + sec, 0.25);
  }

  // ---- music
  function fallback(name) { setTimeout(() => loaded(name, renderSong(name), MUSIC_RATE), 30); }
  function loaded(name, ch, rate) {
    pending.delete(name);
    songs.set(name, toBuffer(ch, rate));
    // Keep memory bounded: menu, hurry and the two latest arenas.
    for (const k of songs.keys()) if (songs.size > 4 && k !== 'menu' && k !== 'hurry' && k !== want && k !== name) songs.delete(k);
    if (name === want) start(name);
  }
  function request(name) {
    if (!ctx || songs.has(name) || pending.has(name)) return;
    pending.add(name);
    if (worker) worker.postMessage(name); else fallback(name);
  }
  function start(name) {
    if (playing?.name === name) return;
    stopSong(0.4);
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = songs.get(name); src.loop = true;
    g.gain.setValueAtTime(0, ctx.currentTime); g.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.3);
    src.connect(g); g.connect(musicBus); src.start();
    playing = { name, src, g };
  }
  function stopSong(fade = 0.3) {
    if (!playing) return;
    const { src, g } = playing; playing = null;
    g.gain.cancelScheduledValues(ctx.currentTime);
    g.gain.setValueAtTime(g.gain.value, ctx.currentTime);
    g.gain.linearRampToValueAtTime(0, ctx.currentTime + fade);
    src.stop(ctx.currentTime + fade + 0.05);
  }
  function music(name) {
    want = name;
    if (!ctx) return;
    if (!name) return stopSong(0.25);
    if (prefs.music <= 0) return;
    if (songs.has(name)) start(name); else { stopSong(0.5); request(name); }
  }

  // ---- announcer
  function loadVoice() {
    if (voiceLoading || !ctx) return;
    voiceLoading = true;
    fetch(new URL('../assets/voice.mp3', import.meta.url)).then(r => r.arrayBuffer())
      .then(b => new Promise((ok, no) => ctx.decodeAudioData(b, ok, no)))
      .then(b => { voiceBuf = b; }).catch(() => {});
  }
  // pri 0 chatter, 1 notable, 2 important, 3 round flow.
  function say(key, pri = 1, chance = 1) {
    const lines = VOICE[key];
    if (!lines || Math.random() > chance) return false;
    const now = performance.now() / 1000;
    const busy = now < voiceEnd;
    if (busy && pri <= voicePri) return false;
    if (!busy && pri < 2 && now - lastVoice < V.announcerGapSec * (pri === 0 ? 2 : 1)) return false;
    let i = Math.floor(Math.random() * lines.length);
    if (lines.length > 1 && i === lastLine[key]) i = (i + 1) % lines.length;
    lastLine[key] = i;
    const [at, len, text] = lines[i];
    voiceEnd = now + len; voicePri = pri; lastVoice = now + len;
    onCaption?.(text, len);
    if (ctx && voiceBuf && !prefs.mute && prefs.voice > 0 && ctx.state === 'running') {
      try { voiceSrc?.stop(); } catch {}
      voiceSrc = ctx.createBufferSource();
      voiceSrc.buffer = voiceBuf;
      voiceSrc.connect(voiceBus);
      voiceSrc.start(0, at, len);
      duckFor(len);
    }
    return true;
  }

  return { play, music, say, mix, duck: duckFor, preload: request, get ready() { return !!ctx; }, get ctx() { return ctx; } };
}
