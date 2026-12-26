// App flow: menu -> loading -> countdown -> ride -> results.
// <body data-state="..."> mirrors the current state (used by styles and tests).

import { analyse, toMono, toTrackFeatures } from './audio/offline.js';
import { parseYouTubeId, createPlayer } from './audio/youtube.js';
import { captureSupport, captureTabAudio, LiveAnalyser, LOOKAHEAD } from './audio/live.js';
import { openRemotePlayer } from './audio/remote.js';
import { TrackBuilder, buildFromAnalysis, buildFromTempo, DT } from './track/generate.js';
import { LiveFeeder } from './track/stream.js';
import { Game, multiplier } from './game/play.js';
import { attachInput } from './input.js';
import { tuning } from './tuning.js';
import { motionAt } from './render/motion.js';
import { hashString } from './rng.js';
import { makeDemoBuffer } from './demo.js';
import { createProgress, storage } from '../../progress.js';

const progress = createProgress('surf');

const $ = (id) => document.getElementById(id);
const COUNTDOWN = 3;

let View = null; // three.js is loaded lazily so the menu appears instantly
let view = null;
let audioCtx = null;
let session = null; // the current ride; see ride()
let reducedMotion = false;

function setState(s) {
  document.body.dataset.state = s;
  if (s === 'menu' || s === 'results') progress.menu();
}

function toast(msg, ms = 5000) {
  const el = $('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => (el.hidden = true), ms);
}

function status(msg) {
  $('status-text').textContent = msg;
}

function getCtx() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

async function getView() {
  if (!view) {
    status('Loading graphics…');
    ({ View } = await import('./render/scene.js'));
    view = new View($('game'));
    window.addEventListener('resize', () => view.resize());
  }
  return view;
}

function outLatency(ctx) {
  return ctx.outputLatency || ctx.baseLatency || 0;
}

// --- music sources -----------------------------------------------------------

async function playBuffer(buf, title, songKey, demo64 = false) {
  const ctx = getCtx();
  status('Analysing the song…');
  const a = await analyse(toMono(buf), buf.sampleRate, (p) => status(`Analysing the song… ${Math.round(p * 100)}%`));
  const features = toTrackFeatures(a, DT);
  const builder = buildFromAnalysis(features, a.onsets, hashString(songKey));
  await getView();

  let src = null;
  let startAt = 0;
  const start = () => {
    src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    startAt = ctx.currentTime + COUNTDOWN;
    src.start(startAt);
  };
  ride({
    mode: 'file', demo64,
    badge: `Beat-locked · ${Math.round(a.bpm)} BPM`,
    title,
    songKey,
    builder,
    ahead: 4,
    duration: () => a.duration,
    clock: () => ctx.currentTime - startAt - outLatency(ctx),
    start,
    pause: () => ctx.suspend(),
    resume: () => ctx.resume(),
    stop: () => { try { src && src.stop(); } catch {} },
  });
}

async function playFile(file) {
  if (!file) return;
  setState('loading');
  try {
    const ctx = getCtx();
    status('Decoding…');
    const buf = await ctx.decodeAudioData(await file.arrayBuffer());
    await playBuffer(buf, file.name.replace(/\.[^.]+$/, ''), `file:${file.name}:${file.size}`);
  } catch (e) {
    console.warn(e);
    backToMenu();
    toast(`Could not play that file: ${e.message || e}`);
  }
}

async function playDemo() {
  setState('loading');
  try {
    const ctx = getCtx();
    status('Synthesising the demo…');
    await new Promise((r) => setTimeout(r, 0));
    // ?demo=<seconds> shortens the demo (quick tries, tests).
    const secs = Math.max(4, Math.min(300, Number(new URLSearchParams(location.search).get('demo')) || 64));
    await playBuffer(makeDemoBuffer(ctx, secs), 'Demo groove', `demo:v1:${secs}`, secs === 64);
  } catch (e) {
    console.warn(e);
    backToMenu();
    toast(`Demo failed: ${e.message || e}`);
  }
}

async function playYouTube(input) {
  const id = parseYouTubeId(input);
  if (!id) {
    toast('That does not look like a YouTube link.');
    return;
  }
  const ctx = getCtx();
  const support = captureSupport();
  const forced = $('force-tempo').checked;
  if (!forced && support.ok && support.suppress) {
    // Open the music window now, while we still have the click (popup blocker).
    const remote = openRemotePlayer(id);
    if (remote) return playYouTubeLive(remote, ctx, `yt:${id}`);
    toast('The browser blocked the music window. Allow pop-ups for this site to play in sync; using tempo mode for now.', 9000);
  } else if (!forced) {
    toast(`${support.ok ? 'This browser cannot mute a shared tab.' : support.why} Using tempo mode.`, 7000);
  }
  return playYouTubeTempo(id, ctx);
}

// Beat-locked: music plays in the "surf · music" window, whose audio we
// capture, analyse, and replay here LOOKAHEAD seconds later.
async function playYouTubeLive(remote, ctx, songKey) {
  setState('loading');
  status('Opening the music window…');
  let info;
  try {
    info = await remote.ready;
  } catch (e) {
    remote.destroy();
    backToMenu();
    toast(e.message || String(e), 8000);
    return;
  }

  // Sharing needs its own click (the popup used up the first one).
  $('share-title').textContent = info.title;
  setState('share');
  const capture = await new Promise((resolve) => {
    $('share-btn').onclick = async () => {
      try {
        resolve(await captureTabAudio());
      } catch (e) {
        console.warn(e);
        toast(e.name === 'NotAllowedError' ? 'Sharing was cancelled. Try again, or go back.' : e.message, 7000);
      }
    };
    $('share-cancel').onclick = () => resolve(null);
  });
  if (!capture) {
    remote.destroy();
    backToMenu();
    return;
  }
  setState('loading');
  await getView();

  // If the browser did not mute the music window, don't play a second,
  // delayed copy on top of it.
  const delayed = capture.suppressed;
  if (!delayed) toast('The browser kept playing the music window, so blocks arrive after the beat.', 8000);
  const analyser = new LiveAnalyser(ctx, capture.stream, { routeToOutput: delayed });
  const builder = new TrackBuilder(hashString(songKey));
  let t0 = null;
  let feeder = null;
  let ended = false;
  let endSongT = Infinity;
  let heardAt = null;
  let warnedSilent = false;
  const songT = () => (t0 == null ? -LOOKAHEAD : ctx.currentTime - t0);
  const stopCapture = () => capture.stream.getTracks().forEach((t) => t.stop());
  capture.stream.getAudioTracks()[0].addEventListener('ended', () => {
    if (session && !ended) toast('Tab audio sharing stopped.');
    ended = true;
    endSongT = songT();
  });
  ride({
    mode: 'live',
    badge: delayed ? 'Live · beat-locked' : 'Live',
    title: info.title,
    songKey,
    builder,
    ahead: LOOKAHEAD - 0.15,
    duration: () => remote.duration(),
    clock: () => songT() - LOOKAHEAD - (delayed ? outLatency(ctx) : 0),
    start: () => {
      remote.play();
      waitForPlayback(remote, () => {
        t0 = ctx.currentTime;
        feeder = new LiveFeeder(builder, t0);
      });
    },
    tick: () => {
      const r = analyser.poll();
      if (!feeder) return;
      if (r.rms > 0.002) heardAt = r.t;
      if (!warnedSilent && songT() > 6 && (heardAt == null || r.t - heardAt > 6)) {
        warnedSilent = true;
        toast('No sound is being captured. Did you share the "surf · music" tab with tab audio on?', 9000);
      }
      if (!ended && remote.isEnded()) {
        ended = true;
        endSongT = songT();
      }
      if (!ended) feeder.feed(r);
      else feeder.finish(endSongT);
    },
    isOver: (t) => ended && t > endSongT + 0.5,
    pause: () => { remote.pause(); ctx.suspend(); },
    resume: () => { ctx.resume(); remote.play(); },
    stop: () => {
      analyser.stop();
      stopCapture();
      remote.destroy();
    },
  });
}

// Tempo mode: no audio access, so build from the BPM and sync to an
// in-page player.
async function playYouTubeTempo(id, ctx) {
  setState('loading');
  let player;
  try {
    status('Loading the YouTube player…');
    $('yt').hidden = false;
    player = await createPlayer($('yt-player'), id);
  } catch (e) {
    console.warn(e);
    backToMenu();
    toast(e.message || String(e), 8000);
    return;
  }
  await getView();
  const songKey = `yt:${id}`;
  const bpm = Math.max(40, Math.min(240, Number($('bpm').value) || 120));
  const duration = player.duration() || 240;
  const builder = buildFromTempo(bpm, duration, hashString(songKey));
  let startSec = 0;
  let pausedSec = 0;
  let requested = false;
  let playing = false;
  const nowSec = () => performance.now() / 1000;
  ride({
    mode: 'tempo',
    badge: `Tempo · ${bpm} BPM`,
    title: player.title(),
    songKey: `${songKey}:${bpm}`,
    builder,
    ahead: 4,
    duration: () => duration,
    // Never judge a beat on the countdown clock while waiting for playback.
    clock: () => playing ? player.time() : Math.min(0, nowSec() - startSec),
    start: () => { startSec = nowSec() + COUNTDOWN; },
    tick: () => {
      if (requested || nowSec() < startSec) return;
      requested = true;
      player.play();
      waitForPlayback(player, () => (playing = true));
    },
    isOver: (t) => player.isEnded() || t > duration + 1,
    pause: () => { pausedSec = nowSec(); if (requested) player.pause(); },
    resume: () => { startSec += nowSec() - pausedSec; if (requested) player.play(); },
    stop: () => player.destroy(),
  });
}

// Browsers may block autoplay; if the video has not started after a moment,
// show a button that starts it from a fresh click.
function waitForPlayback(player, onPlaying) {
  const owner = session;
  const started = performance.now();
  const check = () => {
    if (session !== owner) return;
    if (owner.paused) {
      $('tap-start').hidden = true;
      requestAnimationFrame(check);
      return;
    }
    if (player.isPlaying()) {
      $('tap-start').hidden = true;
      onPlaying();
      return;
    }
    if (performance.now() - started > 2500) $('tap-start').hidden = false;
    requestAnimationFrame(check);
  };
  $('tap-start').onclick = () => {
    player.play();
    $('tap-start').hidden = true;
  };
  check();
}

// --- the ride ------------------------------------------------------------------

function ride(opts) {
  const game = new Game(opts.builder);
  view.setTrack(opts.builder);
  view.resize();
  const input = attachInput($('game'), {
    move: (d) => game.move(d, session.clock()),
    setLane: (l) => game.setLane(l, session.clock()),
    pause: () => togglePause(),
  });
  session = { ...opts, game, input, paused: false, raf: 0, shardAtSec: -Infinity };
  if (opts.demo64) progress.start('demo-64-v1');
  else progress.hold();
  $('song-title').textContent = opts.title;
  $('mode').textContent = opts.badge;
  $('yt').classList.toggle('corner', opts.mode === 'tempo');
  $('yt').hidden = opts.mode !== 'tempo';
  setState('countdown');
  opts.start();

  const frame = () => {
    const s = session;
    if (!s) return;
    s.raf = requestAnimationFrame(frame);
    if (s.paused) return;
    if (s.tick) s.tick();
    // Coarse media clocks can briefly correct backwards. Keep drawing,
    // contact and feedback on the same monotonic song time.
    const t = Math.max(game.lastT ?? -Infinity, s.clock());
    const fr = s.builder.frameAt(t);
    if (t >= 0 && document.body.dataset.state === 'countdown') setState('ride');
    if (t < 0) $('countdown').textContent = String(Math.min(COUNTDOWN, Math.ceil(-t)));
    game.update(t);
    for (const e of game.drainEvents()) {
      if (reducedMotion) continue;
      const m = tuning.motion;
      if (e.kind === 'collect') {
        view.burst(view.itemPos(e.item), e.surge ? 0xffd34d : 0x7ffcff, m.pulseBurstCount, m.pulseBurstUnitsPerSec);
      } else if (e.kind === 'shard') {
        view.burst(view.itemPos(e.item), 0xff2d55, m.shardBurstCount, m.shardBurstUnitsPerSec);
        s.shardAtSec = e.item.t;
      }
    }
    const fx = motionAt(t - s.shardAtSec, reducedMotion);
    $('flash').style.opacity = fx.flashRatio;
    updateHud(game, fr, t, s.duration());
    view.render(t, game, s.ahead, fx);
    const over = s.isOver ? s.isOver(t) : t > s.duration() + 1;
    if (over) finish();
  };
  session.raf = requestAnimationFrame(frame);
}

let lastHud = '';
function updateHud(game, fr, t, duration) {
  const key = `${game.score}|${game.flow}|${fr.surge}|${game.lane}`;
  if (key !== lastHud) {
    lastHud = key;
    $('game').setAttribute('aria-label', `Surf · ${['left', 'centre', 'right'][game.lane]} lane`);
    $('score').textContent = game.score.toLocaleString();
    $('flow').textContent = String(game.flow);
    $('mult').textContent = `×${(multiplier(game.flow) * (fr.surge ? 2 : 1)).toFixed(2).replace(/\.?0+$/, '')}`;
    $('surge').hidden = !fr.surge;
  }
  $('progress-bar').style.width = `${duration > 0 ? Math.max(0, Math.min(100, (t / duration) * 100)) : 0}%`;
}

function clearFeedback() {
  if (session) {
    session.shardAtSec = -Infinity;
    // An input may have judged a beat since the last draw. Keep the score,
    // but never replay its cue on resume or when re-enabling effects.
    session.game.drainEvents();
  }
  $('flash').style.opacity = 0;
  view?.clearEffects();
}

function initMotion() {
  const system = matchMedia('(prefers-reduced-motion: reduce)');
  const boxes = [$('motion-menu'), $('motion-pause')];
  const key = 'surf:reduce-motion';
  let preference = storage.get(key) === '1';
  const apply = () => {
    const forced = system.matches || !tuning.motion.enabled;
    reducedMotion = forced || preference;
    document.body.dataset.reducedMotion = String(reducedMotion);
    for (const box of boxes) {
      box.checked = reducedMotion;
      box.disabled = forced;
    }
    if (reducedMotion) clearFeedback();
  };
  for (const box of boxes) box.addEventListener('change', () => {
    preference = box.checked;
    storage.set(key, preference ? '1' : '0');
    apply();
  });
  system.addEventListener('change', apply);
  apply();
}

function togglePause(force) {
  const s = session;
  if (!s) return;
  const st = document.body.dataset.state;
  if (st !== 'ride' && st !== 'countdown' && st !== 'paused') return;
  const pause = force ?? !s.paused;
  if (pause === s.paused) return;
  s.paused = pause;
  s.input.setPaused(pause);
  if (pause) {
    clearFeedback();
    s.stateBeforePause = st;
    s.pause();
    setState('paused');
  } else {
    s.resume();
    setState(s.stateBeforePause || 'ride');
  }
}

function endSession() {
  const s = session;
  if (!s) return;
  session = null;
  cancelAnimationFrame(s.raf);
  clearFeedback();
  s.input.detach();
  try { s.stop(); } catch (e) { console.warn(e); }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  $('tap-start').hidden = true;
  $('yt').hidden = true;
  $('yt').classList.remove('corner');
}

function demoBest({ demo64 }) {
  $('demo-best').textContent = `64-second demo best: ${demo64.toLocaleString()}`;
  if (document.body.dataset.state === 'results' && $('results').dataset.demo64 === 'true') {
    $('r-best').textContent = `Best: ${demo64.toLocaleString()}`;
  }
}

function finish() {
  const s = session;
  if (!s) return;
  const r = s.game.results();
  endSession();
  $('results').dataset.demo64 = String(!!s.demo64);
  let best;
  if (s.demo64) {
    best = progress.data.demo64;
    progress.finish(r.score, r.score > best ? { demo64: r.score } : null);
    demoBest(progress.data);
  } else {
    // These local keys can contain filenames, sizes or media IDs. Never pass
    // them (or a score from a different duration) to the shared checkpoint.
    const key = `surf:best:${s.songKey}`;
    best = Number(storage.get(key)) || 0;
    if (r.score > best) storage.set(key, String(r.score));
  }
  const isBest = r.score > best;
  $('r-title').textContent = s.title;
  $('r-score').textContent = r.score.toLocaleString();
  $('r-acc').textContent = `${Math.round(r.accuracy * 100)}%`;
  $('r-pulses').textContent = `${r.collected} / ${r.pulses}`;
  $('r-flow').textContent = String(r.bestFlow);
  $('r-shards').textContent = String(r.shardsHit);
  $('r-best').textContent = isBest ? 'New best!' : `Best: ${best.toLocaleString()}`;
  setState('results');
}

function backToMenu() {
  endSession();
  setState('menu');
}

// --- menu wiring -------------------------------------------------------------------

function initMenu() {
  const file = $('file');
  file.addEventListener('change', () => playFile(file.files[0]));
  const drop = $('drop');
  drop.addEventListener('dragover', (e) => {
    e.preventDefault();
    drop.classList.add('over');
  });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    drop.classList.remove('over');
    const f = e.dataTransfer.files[0];
    if (f) playFile(f);
  });
  $('demo').addEventListener('click', () => playDemo());
  $('yt-form').addEventListener('submit', (e) => {
    e.preventDefault();
    playYouTube($('yt-url').value);
  });

  // Tap tempo: average the last few intervals.
  let taps = [];
  $('tap').addEventListener('click', () => {
    const now = performance.now();
    taps = taps.filter((t) => now - t < 3000);
    taps.push(now);
    if (taps.length >= 3) {
      const iv = (taps[taps.length - 1] - taps[0]) / (taps.length - 1);
      $('bpm').value = String(Math.round(60000 / iv));
    }
  });

  const support = captureSupport();
  $('capture-note').textContent = support.ok
    ? support.suppress
      ? 'The song plays in a small “surf · music” window. You share that window’s audio and the game plays it in sync with the track.'
      : 'This browser cannot mute a shared tab, so YouTube songs use tempo mode (set the BPM below). Chrome or Edge play in sync with the song.'
    : `${support.why} YouTube songs will use tempo mode (set the BPM below).`;

  $('resume').addEventListener('click', () => togglePause(false));
  $('quit').addEventListener('click', () => backToMenu());
  $('pause-btn').addEventListener('click', () => togglePause(true));
  $('again').addEventListener('click', () => setState('menu'));
  window.addEventListener('pagehide', () => togglePause(true));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) togglePause(true);
  });
  setState('menu');
}

initMotion();
initMenu();
demoBest(progress.data);
progress.mount({
  hosts: [$('demo-best'), $('again')],
  boards: { 'demo-64-v1': 'Demo groove · 64 seconds only' },
  describe: d => `${d.demo64} points · 64-second demo only`,
  apply: demoBest,
});
