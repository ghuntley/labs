import { Game } from './game.js';
import { T, QUALITY } from './tuning.js';
import { View } from './render.js';
import { HUD, $, text } from './hud.js';
import { Sound } from './sound.js';
import { controls, defaults } from './input.js';
import { connect } from './live.js';

const storageKey = 'grand-theft-raccoon.preferences-v1';
const mobile = matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 1;
const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches;
const settings = {
  quality: mobile ? 'Mobile-60' : 'Ultra',
  keys: { ...defaults },
  sound: true,
  music: false,
  crew: true,
  motion: !reduced,
  glow: true,
  shake: reduced ? 0 : 0.62,
  flash: reduced ? 0 : 0.74,
  haptics: false,
  captions: true,
  sprint: false,
};
try {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  if (saved) {
    for (const k of Object.keys(settings))
      if (typeof settings[k] === 'boolean' && typeof saved[k] === 'boolean') settings[k] = saved[k];
    for (const k of ['shake', 'flash']) if (Number.isFinite(saved[k]) && saved[k] >= 0 && saved[k] <= 1) settings[k] = saved[k];
    if (Object.hasOwn(QUALITY, saved.quality)) settings.quality = saved.quality;
    for (const k of Object.keys(defaults))
      if (/^[A-Za-z0-9]{1,24}$/.test(saved.keys?.[k] ?? '')) settings.keys[k] = saved.keys[k];
  }
} catch {
  /* Preferences need not be persistent. */
}
const audio = new Sound(settings),
  hud = new HUD(settings);
let view,
  game,
  network,
  playing = false,
  last = 0,
  clock = 0,
  carry = 0,
  paused = false;
function fx(type, data) {
  audio.fx(type, data, game);
  hud.fx(type, data, game);
  if (['tip', 'jump', 'land', 'scatter', 'bump', 'passed'].includes(type)) view.burst(type, type === 'passed' ? game.p : data);
  if (['tip', 'hit', 'passed'].includes(type) && settings.haptics) navigator.vibrate?.(T.impactPulseMs);
  if (type === 'busted') {
    input.reset();
    input.clear();
  }
}
const screen = () => {
  document.body.dataset.screen = paused ? 'paused' : playing ? 'play' : 'title';
};
function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(settings));
  } catch {
    /* Memory only. */
  }
  $('sound').setAttribute('aria-pressed', String(settings.sound));
  $('sound').setAttribute('aria-label', settings.sound ? 'Mute sound' : 'Unmute sound');
  $('set-sound').setAttribute('aria-pressed', String(settings.sound));
  text($('set-sound'), settings.sound ? 'On' : 'Off');
  text($('mode'), settings.crew ? 'Solo or live co-op · 1–6 players' : 'Solo play · Offline');
  audio.volume(paused);
  hud.keys();
}
function toggleSound() {
  settings.sound = !settings.sound;
  save();
  if (!paused) audio.fx('ui');
}
function setGame() {
  game = new Game(1271, fx);
  network = connect(game);
  view.particles.length = 0;
  view.tumbles.clear();
  hud.toastSec = hud.captionSec = hud.bannerSec = hud.bank = 0;
  $('banner').hidden = true;
}
function start() {
  if (!view || playing || paused) return;
  playing = true;
  screen();
  audio.fx('ui');
  input.reset();
  $('title').hidden = $('settings').hidden = true;
  $('hud').hidden = $('pause').hidden = false;
  view.entrance = T.entranceSec;
  last = carry = 0;
  hud.update(game, view, 0);
  if (settings.crew) network.play();
}
function pause() {
  if (paused) return resume();
  if (!view) return;
  paused = true;
  screen();
  input.clear();
  game.clearInput();
  network.leave();
  audio.volume(paused);
  $('home').hidden = !playing;
  text($('heading'), playing ? 'Paused' : 'Settings');
  text($('resume'), playing ? 'Resume' : 'Back');
  const summary = `${game.task} · Best chain ×${game.progress.best} · ${game.world.jobs} heists${settings.crew ? ' · Pausing releases your crew seat.' : ''}`;
  text($('brief'), playing ? summary : 'Raid the neighbourhood. Lose the heat. Bank the loot.');
  $('panel').showModal();
  $('options').scrollTop = 0;
}
function resume() {
  $('panel').close();
  paused = false;
  screen();
  last = carry = 0;
  input.clear();
  audio.volume(paused);
  audio.fx('ui');
  if (playing && settings.crew) network.play();
  document.activeElement?.blur();
}
function home() {
  network.close();
  playing = false;
  setGame();
  input.reset();
  $('title').hidden = $('settings').hidden = false;
  $('hud').hidden = $('pause').hidden = true;
  resume();
}
const input = controls(settings, {
  playing: () => playing && !paused,
  press: (k) => game.press(k),
  start,
  pause,
  sound: toggleSound,
  save,
});
$('play').onclick = start;
$('pause').onclick = $('settings').onclick = pause;
$('resume').onclick = resume;
$('home').onclick = home;
$('panel').oncancel = (e) => {
  e.preventDefault();
  resume();
};
$('sound').onclick = toggleSound;
$('quality').value = settings.quality;
$('quality').onchange = (e) => {
  settings.quality = e.currentTarget.value;
  view.scale = 1;
  view.resize();
  save();
};
for (const [k, name] of Object.entries({
  crew: 'Join live crew',
  sound: 'Game sound',
  music: 'Night radio',
  captions: 'Captions',
  sprint: 'Auto sprint / boost',
  motion: 'Camera movement & blur',
  glow: 'Neon bloom',
  haptics: 'Vibration',
  shake: 'Shake',
  flash: 'Flashing lights',
})) {
  const row = document.createElement('div'),
    label = document.createElement('label'),
    slider = typeof settings[k] === 'number';
  const el = document.createElement(slider ? 'input' : 'button');
  row.className = 'row';
  row.append(label, el);
  $('switches').append(row);
  text(label, name);
  label.htmlFor = el.id = 'set-' + k;
  if (slider) {
    Object.assign(el, { type: 'range', min: 0, max: 1, step: 0.01, value: settings[k] });
    el.oninput = () => {
      settings[k] = el.valueAsNumber;
      save();
    };
  } else if (k === 'sound') {
    el.onclick = toggleSound;
  } else {
    const update = () => {
      el.setAttribute('aria-pressed', String(settings[k]));
      text(el, settings[k] ? 'On' : 'Off');
    };
    el.onclick = () => {
      settings[k] = !settings[k];
      update();
      save();
    };
    update();
  }
}
function suspend() {
  if (playing && !paused) pause();
  else {
    input.clear();
    game?.clearInput();
  }
  last = 0;
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) suspend();
  else last = 0;
});
window.addEventListener('pagehide', (e) => {
  suspend();
  if (!e.persisted) network?.close();
});
window.addEventListener('pageshow', () => (last = 0));
window.addEventListener('blur', () => {
  input.clear();
  game?.clearInput();
});
window.addEventListener('resize', () => view?.resize());
$('scene').addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  suspend();
});
$('scene').addEventListener('webglcontextrestored', () => {
  last = 0;
  view.resize();
});
function frame(now) {
  requestAnimationFrame(frame);
  if (paused || document.hidden) return;
  const elapsed = last ? (now - last) / 1000 : 0,
    dt = Math.min(T.maxCatchUpSec, elapsed);
  last = now;
  if (playing || settings.motion) clock += dt;
  if (playing) {
    const state = input.read(game.p, dt);
    game.orbit = state.orbit;
    carry += dt;
    while (carry + 1e-10 >= T.stepSec) {
      game.step(state, T.stepSec);
      carry -= T.stepSec;
    }
    network.update(dt);
    audio.update(game);
    view.adapt(elapsed);
  }
  view.draw(game, clock, dt, !playing, input.pitch, Math.max(0, carry / T.stepSec));
  if (playing) hud.update(game, view, dt);
}
try {
  // Never hold startup on optional lettering (e.g. a flaky mobile network).
  await Promise.race([
    Promise.allSettled([document.fonts.load('800 26px Condensed'), document.fonts.load('800 26px Barlow')]),
    new Promise((resolve) => setTimeout(resolve, 750)),
  ]);
  view = new View($('scene'), settings);
  setGame();
  save();
  frame(performance.now());
  $('scene').dataset.engine = 'webgl2';
  $('play').disabled = false;
} catch (err) {
  $('error').hidden = false;
  text($('error'), 'Sunset Keys needs WebGL 2. Enable graphics acceleration and reload.');
  console.error(err);
}
