import { Sound } from './audio.js';
import { cribStars, NightShift } from './live.js';
import { Night } from './night.js';
import { load, save, Setlist } from './progress.js';
import { chart, songs } from './songs.js';
import { levels, T } from './tuning.js';
import { View } from './view.js';

const $ = id => document.getElementById(id);
function text(id, s) {
  if ($(id).textContent !== String(s)) $(id).textContent = s;
}
const prefs = { audio: true, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
  shake: .5, flash: .55, toggle: false, slow: false, online: true };
const saved = load('settings-v1');
const setlist = new Setlist(), view = new View(), sound = new Sound();
const fine = matchMedia('(pointer: fine)');
const held = new Set(), pad = $('pad');
const rate = () => prefs.slow ? T.slowRatio : 1;
const percent = n => `${Math.floor(n * 10) / 10}%`;
const title = score => `${score.song.name} · ${score.level.name}`;
let screen, game, run = 0, last, clock = 0, sendAt = 0;
let shift, loading, closed = false;

function selection() {
  const score = chart(setlist.songIndex, setlist.difficulty);
  text('selection', `${score.songIndex + 1} · ${score.song.name}`);
  text('difficulty', score.level.name);
  text('duration', `${Math.ceil(score.durationSec / rate())} seconds`);
}
function configure(changed = true) {
  $('sound').querySelector('use').setAttribute('href', prefs.audio ? '#sound-icon' : '#mute-icon');
  $('sound').setAttribute('aria-label', prefs.audio ? 'Mute' : 'Unmute');
  $('shake').disabled = $('flash').disabled = prefs.reduced;
  document.body.classList.toggle('still', prefs.reduced);
  sound.mute(!prefs.audio);
  if (changed) {
    save('settings-v1', prefs);
    if (screen === 'title') selection();
  }
}
for (const id in prefs) {
  const el = $(id), flag = el.type === 'checkbox';
  if (flag ? typeof saved?.[id] === 'boolean' : Number.isFinite(saved?.[id]) && saved[id] >= 0 && saved[id] <= 1) prefs[id] = saved[id];
  if (flag) el.checked = prefs[id]; else el.value = prefs[id] * 100;
  el.oninput = () => { prefs[id] = flag ? el.checked : el.valueAsNumber / 100; configure(); };
}
$('sound').onclick = () => {
  prefs.audio = $('audio').checked = !prefs.audio;
  configure();
  sound.play('menu');
};
// Mute changes the gain, never the clock. Retry suspended/interrupted Safari
// contexts on a trusted end gesture as well as the first press.
function unlock() { if (sound.ctx?.state !== 'running') sound.unlock(); }
for (const type of ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'keydown']) {
  document.addEventListener(type, unlock, { capture: true, passive: true });
}

function online(joined, peers, gift) {
  text('live', joined ? `${peers.size + 1} live` : 'Solo');
  if (!joined) game.spare = false;
  if (gift && screen === 'play') game.spare = true;
  // Small anonymous crib indicators: a heart replaces the star during a hug.
  const icons = [...peers.values()].map(s => `${s?.hugging ? '♥' : '★'}${cribStars(s)}`);
  if ($('peers').textContent !== icons.join('')) $('peers').replaceChildren(...icons.map(s => {
    const el = document.createElement('span'); el.textContent = s; return el;
  }));
}
async function connect() {
  if (!prefs.online || loading || screen !== 'play' || closed) return;
  if (!shift) {
    loading = true;
    try {
      const { createLabs } = await import('/sdk/labs.js');
      if (!closed) shift = new NightShift(createLabs({ game: 'one-more-hug' }), online);
    } catch { /* No SDK: keep playing locally. */ }
    finally { loading = false; }
  }
  if (screen === 'play' && prefs.online) shift?.play();
}
function feedback(kind, grade) {
  view.event(game, prefs, kind, grade);
  sound.play(kind, grade, game);
  if (grade || kind === 'reach' || kind === 'letgo') shift?.send(game, run);
}
function clearInput() {
  for (const id of held) if (typeof id === 'number' && pad.hasPointerCapture(id)) pad.releasePointerCapture(id);
  held.clear();
  game.cancel();
  pad.setAttribute('aria-pressed', 'false');
}
function show(next) {
  screen = document.body.dataset.screen = next;
  const playing = next === 'play' || next === 'paused';
  last = undefined;
  $('hud').hidden = $('stats').hidden = !playing;
  $('title').hidden = next !== 'title';
  $('result').hidden = next !== 'result';
  $('camera').hidden = $('settings').hidden = $('help').hidden = playing;
  $('pause').hidden = !playing;
  if (next !== 'paused') $('paused').close();
  if (next !== 'play') { sound.stop(); shift?.leave(); }
  if (next === 'title') selection();
  view.resize();
  if (next === 'play') {
    game.paused = false;
    sendAt = 0;
    sound.start(game.chart, game.t, rate());
    connect();
  } else if (next !== 'result') sound.play('menu');
  draw();
}
function fresh(next) {
  if (game) clearInput();
  game = new Night(feedback, chart(setlist.songIndex, setlist.difficulty));
  view.reset();
  if (next === 'play') run++;
  show(next);
  if (document.hidden) pause();
}
function finish() {
  clearInput();
  const { unlocked, improved, best } = setlist.record(game);
  const { songIndex, cues } = game.chart;
  text('result-song', title(game.chart));
  text('grade', game.grade);
  text('final-score', game.score);
  text('final-accuracy', percent(game.accuracy));
  text('max-combo', game.maxCombo);
  text('stars', game.stars);
  text('total', `${game.stars} / ${cues.length}`);
  for (const [name, count] of Object.entries(game.counts)) text(name, `${count} ${name[0].toUpperCase()}${name.slice(1)}`);
  text('best', `${improved ? 'New best!' : `Best: ${best.score}`}${game.saved ? ` · ${game.saved} shared` : ''}`);
  text('unlock', unlocked ? `Unlocked: ${songs[songIndex + 1].name}` : !game.cleared ? `Reach ${T.clearPercent}% to clear this night` :
    songIndex === songs.length - 1 ? 'Encore clear · Sweet dreams!' : 'Night clear · Next song open');
  $('next').hidden = songIndex + 1 >= setlist.unlocked;
  show('result');
}
function pause() {
  if (screen !== 'play') return;
  game.advanceTo(sound.time());
  if (game.done) return finish();
  clearInput();
  game.pause();
  text('reminder', `${game.stars} / ${game.chart.cues.length} stars · ${prompt()}`);
  show('paused');
  $('paused').showModal();
}
function resume() { if (!document.hidden) show('play'); }
const retry = () => fresh('play');
$('retry').onclick = $('restart').onclick = $('play').onclick = retry;
$('quit').onclick = $('home').onclick = () => fresh('title');
$('pause').onclick = pause;
$('resume').onclick = resume;
$('paused').oncancel = e => { e.preventDefault(); resume(); };
$('settings').onclick = $('options').onclick = () => $('prefs').showModal();
$('help').onclick = $('guide').onclick = () => $('manual').showModal();
for (const el of document.querySelectorAll('.close')) el.onclick = () => el.closest('dialog').close();

function playSong(i) {
  if (!setlist.select(i, setlist.difficulty)) return;
  $('songs').close();
  retry();
}
$('next').onclick = () => playSong(game.chart.songIndex + 1);
function tracks() {
  const d = setlist.difficulty;
  for (const [i, button] of [...$('levels').children].entries()) button.setAttribute('aria-pressed', String(i === d));
  text('setHint', ['Wide windows · follow the pulse', 'Eighth notes · listen for the skips', 'Offbeats · keep a steady hand', 'Fast runs · tiny timing windows'][d]);
  text('goal', `Pick a night to play · ${T.clearPercent}% opens the next`);
  $('tracks').replaceChildren(...songs.map((song, i) => {
    const score = chart(i, d), best = setlist.best(i);
    const button = document.createElement('button');
    button.disabled = i >= setlist.unlocked;
    button.id = `song-${i}`;
    const number = document.createElement('strong'), name = document.createElement('b'), info = document.createElement('small'), status = document.createElement('span');
    number.textContent = `0${i + 1}`;
    name.textContent = song.name;
    info.textContent = `${Math.round(score.bpm * rate())}–${Math.round(score.peakBpm * rate())} BPM` +
      (best ? ` · ${best.score} pts · ${percent(best.accuracy)} · ${best.maxCombo} combo` : ` · ${score.cues.length} stars`);
    status.textContent = button.disabled ? 'Locked' : best?.grade ?? '▶';
    button.append(number, name, info, status);
    button.onclick = () => playSong(i);
    return button;
  }));
}
levels.forEach(({ name }, d) => {
  const button = document.createElement('button');
  button.textContent = name;
  button.onclick = () => {
    setlist.select(setlist.songIndex, d);
    sound.play('menu');
    selection();
    tracks();
  };
  $('levels').append(button);
});
$('setlist').onclick = $('browse').onclick = () => {
  tracks();
  $('songs').showModal();
  sound.play('menu');
};

function down(id) {
  if (screen !== 'play' || held.has(id) || document.hidden) return;
  held.add(id);
  if (held.size > 1) return;
  game.advanceTo(sound.time());
  pad.setAttribute('aria-pressed', 'true');
  if (prefs.toggle && game.hugging) game.lift(); else game.press();
}
function up(id, cancel = false) {
  if (!held.delete(id) || held.size) return;
  game.advanceTo(sound.time());
  pad.setAttribute('aria-pressed', 'false');
  if (cancel) game.cancel(); else if (!prefs.toggle) game.lift();
}
pad.addEventListener('pointerdown', e => {
  if (e.button !== 0 || screen !== 'play') return;
  pad.setPointerCapture(e.pointerId);
  down(e.pointerId);
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(type, e => up(e.pointerId, type !== 'pointerup'));
pad.addEventListener('click', e => { if (!e.detail) { down('assist'); up('assist'); } });
window.addEventListener('keyup', e => up(e.code));
window.addEventListener('keydown', e => {
  if (document.hidden || e.metaKey || e.ctrlKey || e.altKey || $('prefs').open || $('manual').open || $('songs').open) return;
  const code = e.code;
  if (['Space', 'Enter'].includes(code) && e.composedPath().some(n => n !== pad && n.matches?.('button:focus-visible'))) return;
  if (!['KeyF', 'Space', 'Enter', 'KeyM', 'KeyP', 'Escape', 'KeyR'].includes(code)) return;
  e.preventDefault();
  if (e.repeat) return;
  if (code === 'KeyM') $('sound').click();
  else if (code === 'KeyR') retry();
  else if (code === 'KeyP' || code === 'Escape') screen === 'paused' ? resume() : pause();
  else if (screen === 'paused') resume();
  else if (screen !== 'play') retry();
  else down(code);
});

function prompt() {
  if (!prefs.toggle) return game.prompt;
  if (game.hugging) return game.releaseReady ? 'Tap to release' : 'Hugging…';
  if (game.cue?.kind === 'hug' || game.canReach) return 'Tap to hug';
  return game.prompt;
}
function draw() {
  if (screen === 'play' || screen === 'paused') {
    text('stars', game.stars);
    text('target', game.chart.cues.length);
    text('score', game.score);
    text('playing-song', title(game.chart));
    text('tempo', Math.round(game.step.bpm * rate()));
    text('streak', game.streak);
    text('multiplier', `×${game.multiplier}`);
    text('accuracy', game.next ? percent(game.accuracy) : '—');
    $('spare').hidden = !game.spare;
    const call = prompt();
    text('prompt', call);
    const kind = game.cue?.kind ?? 'peek';
    if (pad.dataset.cue !== kind) pad.dataset.cue = kind;
    if (pad.getAttribute('aria-label') !== call) pad.setAttribute('aria-label', call);
    pad.classList.toggle('on-beat', kind !== 'quiet' && Math.abs(game.delta) <= game.chart.level.goodSec && game.delta <= game.early);
    const key = fine.matches ? 'Space or click' : 'Tap anywhere';
    let hint = `${key} when the star reaches the ring`;
    if (kind === 'hug' || kind === 'release') hint = prefs.toggle ? 'Tap once on each heart' : 'Hold from heart to heart';
    else if (kind === 'quiet') hint = game.noisy ? 'Those little eyes…' : 'Stay still for the last star';
    else if (kind === 'peek') hint = game.t < game.chart.poses.peekSec ? ' ' : 'One more?';
    text('hint', hint);
  }
  text('time', `02:17:${String(Math.floor(game.t)).padStart(2, '0')} AM`);
  view.draw(game, prefs, clock, screen, held.size > 0);
}
function frame(now) {
  if (!document.hidden && screen !== 'paused' && !$('prefs').open && !$('manual').open && !$('songs').open) {
    const dt = Math.min(T.maxFrameSec, (now - (last ?? now)) / 1000);
    clock += dt;
    view.budget(dt);
    if (screen === 'play') {
      game.advanceTo(sound.time());
      if (game.done) finish();
      else if (clock >= sendAt) { shift?.send(game, run); sendAt = clock + T.sampleSec; }
    }
    draw();
  }
  last = now;
  requestAnimationFrame(frame);
}
function suspend() { pause(); sound.suspend(); last = undefined; }
document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); else last = undefined; });
window.addEventListener('blur', pause);
window.addEventListener('pagehide', e => {
  suspend();
  if (!e.persisted) { closed = true; shift?.close(); }
});
window.addEventListener('pageshow', () => { last = undefined; });
new ResizeObserver(() => { view.resize(); draw(); }).observe($('safe'));
configure(false);
fresh('title');
requestAnimationFrame(frame);
