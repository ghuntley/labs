import { cite } from './claims.js';
import { checkClaim, createDesk, current, daySeed, packet, stamp, step } from './desk.js';
import { Sound } from './audio.js';
import { DeskShift } from './live.js';
import { load, readBest, save, writeBest } from './progress.js';
import { T } from './tuning.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const trailer = params.has('trailer');
const demo = params.get('demo');
const prefs = {
  audio: true, online: true, slow: false,
  reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
  shake: 0.55, flash: 0.45,
};
const saved = load('settings-v1');
if (saved && typeof saved === 'object') {
  for (const key of ['audio', 'online', 'slow', 'reduced']) if (typeof saved[key] === 'boolean') prefs[key] = saved[key];
  for (const key of ['shake', 'flash']) if (Number.isFinite(saved[key]) && saved[key] >= 0 && saved[key] <= 1) prefs[key] = saved[key];
}

const sound = new Sound();
let screen = 'title', desk = null, run = 0, last = 0, clock = 0, sendAt = 0;
let shift, loading = false, closed = false, recorded = false;
const held = new Set();

function text(id, value) {
  if ($(id).textContent !== String(value)) $(id).textContent = value;
}
function show(name) {
  screen = name;
  document.body.dataset.screen = name;
  $('title').hidden = name !== 'title';
  $('desk').hidden = name !== 'play' && name !== 'paused';
  $('result').hidden = name !== 'result';
  $('pause').hidden = name !== 'play';
  $('paused').hidden = name !== 'paused';
  $('help').hidden = name !== 'help';
  $('settings').hidden = name !== 'settings';
}
function persist() { save('settings-v1', prefs); }
function applyPrefs() {
  document.body.classList.toggle('still', prefs.reduced);
  document.body.style.setProperty('--shake', String(prefs.reduced ? 0 : prefs.shake));
  document.body.style.setProperty('--flash', String(prefs.reduced ? 0 : prefs.flash));
  sound.mute(!prefs.audio);
  $('audio').checked = prefs.audio;
  $('online').checked = prefs.online;
  $('slow').checked = prefs.slow;
  $('reduced').checked = prefs.reduced;
  $('shake').value = prefs.shake * 100;
  $('flash').value = prefs.flash * 100;
  $('shake').disabled = $('flash').disabled = prefs.reduced;
  $('sound').setAttribute('aria-label', prefs.audio ? 'Mute' : 'Unmute');
}

function online(joined, peers) {
  text('live', joined ? `${peers.size + 1} live` : 'Solo');
  const labels = [...peers.values()].map(peer => {
    const n = peer.state?.n ?? 0;
    const mark = peer.state?.last === 3 ? '×' : peer.state?.last ? '✓' : '·';
    return `${peer.name} ${mark}${n}`;
  });
  if ($('peers').textContent !== labels.join('')) {
    $('peers').replaceChildren(...labels.map(label => {
      const el = document.createElement('span');
      el.textContent = label;
      return el;
    }));
  }
}

async function connect() {
  if (!prefs.online || loading || screen !== 'play' || closed || trailer) return;
  if (!shift) {
    loading = true;
    try {
      const { createLabs } = await import('/sdk/labs.js');
      if (!closed) shift = new DeskShift(createLabs({ game: 'tax-advisor' }), online);
    } catch { /* Solo continues without the SDK. */ }
    finally { loading = false; }
  }
  if (screen === 'play' && prefs.online) shift?.play();
}

function paintClaim() {
  const claim = current(desk);
  if (!claim) return;
  const source = { forum: 'Online post', clip: 'Short clip', model: 'Model answer' }[claim.source];
  text('source', source);
  text('speaker', claim.speaker);
  text('claim', claim.text);
  $('card').dataset.source = claim.source;
  $('card').classList.toggle('teaching', desk.index < T.teachClaims);
  const open = desk.phase === 'open' || desk.phase === 'enter';
  $('catch').disabled = $('clear').disabled = !open && desk.phase !== 'feedback';
  $('check').disabled = desk.phase !== 'open' || desk.checked || desk.checksLeft <= 0;
  text('checks', `${desk.checksLeft} checks left`);
  const citeBox = $('cite');
  if (desk.checked || desk.phase === 'feedback') {
    const src = cite(claim);
    citeBox.hidden = false;
    text('cite-title', src.title);
    text('cite-rule', src.rule);
    $('cite-link').href = src.url;
  } else citeBox.hidden = true;
  const note = $('note');
  if (desk.phase === 'feedback' && desk.last) {
    note.hidden = false;
    note.dataset.ok = desk.last.ok ? '1' : '0';
    text('note', desk.last.ok ? desk.last.claim.why : `${desk.last.timedOut ? 'The claim reached the client. ' : ''}${desk.last.claim.why}`);
  } else note.hidden = true;
  text('file', `${desk.health} file marks`);
  text('score', desk.score);
  text('combo', desk.combo);
  text('claim-n', `${Math.min(desk.index + 1, T.claimsPerDay)} / ${T.claimsPerDay}`);
  $('timer').style.setProperty('--left', String(Math.max(0, desk.timeLeft / (desk.slow ? 14 : 14))));
  $('meter').style.transform = `scaleX(${Math.max(0, desk.timeLeft / 14)})`;
  $('health').dataset.health = String(desk.health);
}

function startDay() {
  recorded = false;
  run++;
  const seed = trailer || demo ? 20270101 : daySeed();
  desk = createDesk(seed, { slow: prefs.slow || demo === '8' });
  show('play');
  paintClaim();
  connect();
  last = performance.now();
}

function finishDay() {
  if (!recorded) {
    recorded = true;
    const best = writeBest(desk.score);
    text('final-score', desk.score);
    text('final-best', best.best);
    text('final-caught', desk.caught);
    text('final-cleared', desk.cleared);
    text('final-misses', desk.misses);
    text('final-health', desk.health);
    text('final-line', desk.health > 0 ? 'The client file held.' : 'The client file took too many hits.');
    sound.play('end');
  }
  shift?.leave();
  show('result');
}

function act(action) {
  if (screen !== 'play' || !desk) { sound.play('refuse'); return; }
  sound.unlock();
  const before = desk.handled;
  const stamped = stamp(desk, action, clock * 1000);
  if (!stamped && desk.buffer) sound.play('stamp');
  if (desk.handled !== before) {
    sound.play(desk.last.ok ? 'good' : 'bad', desk.combo);
    if (!desk.last.ok) bump();
    paintClaim();
    shift?.send(desk, run);
  } else if (!desk.buffer) sound.play('refuse');
}

function bump() {
  if (prefs.reduced || prefs.shake <= 0) return;
  $('game').style.setProperty('--kick', `${T.shakePx * prefs.shake}px`);
  $('game').classList.remove('hit');
  void $('game').offsetWidth;
  $('game').classList.add('hit');
}

function tryCheck() {
  if (screen !== 'play' || !desk) return;
  if (checkClaim(desk)) { sound.play('check'); paintClaim(); }
  else sound.play('refuse');
}

function frame(now) {
  if (closed) return;
  const dt = Math.min(T.maxFrameSec, (now - last) / 1000 || 0);
  last = now;
  clock += dt;
  if (screen === 'play' && desk) {
    const before = desk.handled;
    const phase = desk.phase;
    step(desk, dt, clock * 1000);
    if (desk.handled !== before) {
      sound.play(desk.last.ok ? 'good' : 'bad', desk.combo);
      if (!desk.last.ok) bump();
      shift?.send(desk, run);
    }
    if (desk.phase !== phase || desk.handled !== before) paintClaim();
    else if (desk.phase === 'open') $('meter').style.transform = `scaleX(${Math.max(0, desk.timeLeft / 14)})`;
    if (desk.phase === 'done') finishDay();
    if (now - sendAt > 200) { sendAt = now; shift?.send(desk, run); }
  }
  requestAnimationFrame(frame);
}

function openPanel(name) {
  if (screen === 'play') {
    shift?.leave();
    show('paused');
  }
  show(name === 'help' || name === 'settings' ? name : screen);
  if (name === 'help' || name === 'settings') {
    $(name).hidden = false;
    document.body.dataset.screen = name;
    screen = name;
  }
}

$('play').onclick = () => { sound.unlock(); sound.play('menu'); startDay(); };
$('again').onclick = () => { sound.play('menu'); startDay(); };
$('home').onclick = () => { shift?.leave(); show('title'); };
$('catch').onclick = () => act('catch');
$('clear').onclick = () => act('clear');
$('check').onclick = tryCheck;
$('help-open').onclick = () => openPanel('help');
$('settings-open').onclick = () => openPanel('settings');
$('pause').onclick = () => { shift?.leave(); show('paused'); };
$('resume').onclick = () => { show('play'); last = performance.now(); connect(); };
$('quit').onclick = () => { shift?.leave(); desk = null; show('title'); };
$('help-close').onclick = $('settings-close').onclick = () => {
  if (desk && desk.phase !== 'done') { show('paused'); }
  else if ($('result').hidden) show('title');
  else show('result');
};
$('sound').onclick = () => { prefs.audio = !prefs.audio; applyPrefs(); persist(); sound.play('menu'); };
for (const id of ['audio', 'online', 'slow', 'reduced']) {
  $(id).onchange = () => { prefs[id] = $(id).checked; applyPrefs(); persist(); };
}
for (const id of ['shake', 'flash']) {
  $(id).oninput = () => { prefs[id] = $(id).valueAsNumber / 100; applyPrefs(); persist(); };
}

window.addEventListener('keydown', event => {
  if (event.repeat) return;
  const code = event.code;
  if (code === 'KeyM') { prefs.audio = !prefs.audio; applyPrefs(); persist(); }
  if (code === 'Escape' || code === 'KeyP') {
    if (screen === 'play') { shift?.leave(); show('paused'); }
    else if (screen === 'paused') { show('play'); last = performance.now(); connect(); }
  }
  if (screen !== 'play') return;
  if (code === 'KeyX' || code === 'KeyJ' || code === 'ArrowLeft') act('catch');
  if (code === 'Enter' || code === 'KeyK' || code === 'ArrowRight' || code === 'Space') {
    event.preventDefault();
    act('clear');
  }
  if (code === 'KeyC' || code === 'KeyH') tryCheck();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && screen === 'play') { shift?.leave(); show('paused'); }
  if (!document.hidden) last = performance.now();
});
window.addEventListener('pagehide', () => shift?.leave());

for (const type of ['pointerdown', 'touchend', 'keydown']) {
  document.addEventListener(type, () => sound.unlock(), { capture: true, passive: true });
}

window.__HOLD__ = {
  play: startDay,
  stamp: action => act(action),
  check: tryCheck,
  stampCorrect() {
    const claim = current(desk);
    if (claim) act(claim.bad ? 'catch' : 'clear');
  },
  step(seconds = 1 / 60) {
    if (!desk) return;
    step(desk, seconds, clock * 1000);
    clock += seconds;
    paintClaim();
    if (desk.phase === 'done') finishDay();
  },
  state() {
    return desk && {
      screen, phase: desk.phase, index: desk.index, score: desk.score, health: desk.health,
      combo: desk.combo, handled: desk.handled, bad: current(desk)?.bad ?? null,
    };
  },
};

applyPrefs();
text('best', readBest().best);
show(trailer ? 'title' : 'title');
if (trailer) startDay();
requestAnimationFrame(frame);
