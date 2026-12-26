import { createProgress, formats, lifecycle, storage } from '../progress.js';
import { HZ, END, BAR, BEAT, deck, parts, phases, price, buy, reward, clamp, battery, sweet,
  timeSec, barTimeSec, pulse, multiplier, startSet, advance, switchMeme, nudge, callPreview,
  bufferOpen, shoveWarning } from './set.js';
import { createControls } from './input.js';
import { tuning } from './tuning.js';
import { createScene } from './rig.js';
import { keyArt } from './pixels.js';
import { effects } from './effects.js';

const $ = id => document.getElementById(id);
function text(id, value) {
  const node = $(id);
  if (node.textContent !== String(value)) node.textContent = value;
}
const format = n => n.toLocaleString('en-AU');
const progress = createProgress('doof-screen'), fx = effects();
const scene = createScene($('scene'));
const pads = Array.from(document.querySelectorAll('.pad'));
const memes = Array.from($('deck').children);
const controls = createControls();
const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
const motionKey = 'doof-screen:motion';
let view = 'title', stage = 'title', set, panel, publish;
let lastSec = 0, dirty = true, previousPop, reduced;

for (const [id, name, desc] of parts) {
  const btn = document.createElement('button');
  btn.id = id; btn.className = 'part';
  btn.innerHTML = `<span>${name}</span><small>${desc}</small><i></i><strong><svg><use href="#coin"/></svg><span></span></strong>`;
  $('parts').append(btn);
}
memes.forEach((btn, id) => {
  btn.style.setProperty('--color', deck[id].color);
  keyArt(btn.querySelector('canvas'), id);
});
function records() {
  const { credits, upgrades, best, streak } = progress.data;
  text('best', format(best)); text('credits', format(credits));
  text('records', `${format(best)} hype · ${streak} streak`);
  for (const [id] of parts) {
    const btn = $(id), level = upgrades[id], cost = price(level);
    btn.disabled = cost === undefined || credits < cost;
    btn.dataset.level = level;
    btn.querySelector('i').textContent = `Lv ${level}/3`;
    btn.querySelector('strong span').textContent = cost ?? 'Max';
  }
}
function sound() {
  $('sound').setAttribute('aria-pressed', String(!fx.muted));
  $('sound').querySelector('use').setAttribute('href', fx.muted ? '#soundOff' : '#soundOn');
  text('effects', fx.muted ? 'Sound off' : 'Sound on');
}
function motion() {
  const choice = storage.get(motionKey);
  setMotion(choice === 'off' || (choice !== 'on' && motionQuery.matches));
}
function setMotion(off) {
  reduced = off;
  document.body.dataset.motion = off ? 'off' : 'on';
  for (const id of ['motion', 'guideMotion']) {
    text(id, off ? 'Motion off' : 'Motion on');
    $(id).setAttribute('aria-pressed', String(!off));
  }
  if (off) $('reaction').getAnimations?.().forEach(animation => animation.cancel());
  dirty = true;
}
motionQuery.addEventListener('change', motion);
function clearInput() {
  controls.clear(set);
  for (const b of pads) b.dataset.held = 'false';
}
function show(next) {
  clearInput();
  $(view).hidden = true; $(next).hidden = false;
  view = document.body.dataset.screen = next;
  if (['title','shed','hud'].includes(next)) stage = next;
  dirty = true;
  lastSec = performance.now() / 1000;
}
function menu() {
  publish = null;
  show('title');
  progress.menu(); records();
}
function play() {
  // Enter solo synchronously. Neither publishing nor unlocking audio is a gate.
  set = startSet(progress.data.upgrades);
  previousPop = null;
  show('hud'); hud();
  progress.hold();
  try { publish = { streak: panel?.begin('streak-v1'), hype: panel?.begin('hype-v1') }; }
  catch { publish = null; }
  fx.unlock(); fx.play('click');
}
function pause() {
  if (view === 'hud') show('paused');
  fx.suspend();
}
const outcomes = {
  bonks: ['Three bonks', 'You’ve been politely escorted to the sausage sizzle.'],
  crash: ['Pole down!', 'The crowd did the wave. Horizontally.'],
  battery: ['Flat as!', 'Should’ve unplugged Damo’s air fryer.'],
  sunrise: ['Sunrise encore', 'You’re the main stage now. +1,000 hype!'],
};
function finish() {
  if (view !== 'hud') return;
  const saved = progress.data, send = publish;
  publish = null;
  show('result');
  const [title, line] = outcomes[set.end];
  $('result').dataset.reason = set.end;
  text('outcome', set.end === 'sunrise' ? 'Set complete' : 'Set over');
  text('headline', title); text('punchline', line);
  text('total', format(set.score)); text('recordLabel', set.score > saved.best ? 'New best hype!' : 'Hype');
  text('longest', set.longest); text('perfect', set.perfect); text('found', set.mates);
  text('earned', '+' + set.earned);
  progress.checkpoint(reward(saved, set));
  records();
  fx.play(set.end === 'sunrise' ? 'crowd' : 'bonk');
  send?.streak?.(set.longest); send?.hype?.(set.score);
}
// Input and paints share one monotonic clock. A paint timestamp can precede
// the most recent pointer event; never count that interval a second time.
function sync(nowMs = performance.now()) {
  if (view !== 'hud') return false;
  const nowSec = Math.min(nowMs, performance.now()) / 1000;
  if (nowSec > lastSec) {
    advance(set, nowSec - lastSec, controls.steer);
    lastSec = nowSec;
  }
  if (!set.end) return true;
  hud(); finish();
  return false;
}
function pad(id) {
  if (id === 'left' || id === 'right') return nudge(set, id === 'left' ? -1 : 1);
  const hits = set.hits;
  switchMeme(set, Number(id[1]));
  if (set.hits === hits) fx.play('click');
  hud();
}
function down(source, id, e) {
  if (!sync(e.timeStamp) || !controls.press(source, id, e.clientX)) return;
  if (id === 'scene') {
    const dx = e.clientX - innerWidth / 2;
    if (Math.abs(dx) > innerWidth * tuning.edgeTapWidthRatio) nudge(set, Math.sign(dx));
  } else {
    $(id).dataset.held = 'true';
    pad(id);
  }
}
function up(source, e) {
  if (!controls.has(source) || !sync(e.timeStamp)) return;
  const id = controls.release(source);
  if (id && id !== 'scene') $(id).dataset.held = 'false';
}
function press(id, detail) {
  const button = $(id);
  if (!button || button.disabled || !$(view).contains(button)) return;
  if (button.classList.contains('pad')) {
    if (!detail && sync()) pad(id); // assistive click; pointers act on down
    return;
  }
  if (['play','again','replay'].includes(id)) return play();
  if (id === 'pause') return pause();
  if (id === 'resume') { show('hud'); hud(); fx.unlock(); return; }
  if (id === 'motion' || id === 'guideMotion') {
    setMotion(!reduced);
    // Follow future system changes when the player returns to its default.
    storage.set(motionKey, reduced === motionQuery.matches ? '' : document.body.dataset.motion);
    return;
  }
  if (id === 'sound' || id === 'effects') { fx.toggle(); sound(); return; }
  if (id === 'scores') {
    if (panel) $('labs-open').click(); else show('offline');
    return;
  }
  if (id === 'help') return show('guide');
  if (['workshop','upgrade'].includes(id)) {
    progress.menu(); records(); show('shed');
  } else if (parts.some(([key]) => id === key)) {
    progress.checkpoint(buy(progress.data, id)); records(); fx.play('jackpot');
  } else menu();
}

// Only the canvas and pointer controls suppress Safari gestures. Menus and
// native UI buttons retain their synthesized click, scroll and accessibility.
const surface = $('scene');
for (const target of [surface, ...pads]) {
  for (const type of ['gesturestart','gesturechange','gestureend','touchmove']) {
    target.addEventListener(type, e => {
      if (type !== 'touchmove' || e.touches.length > 1) e.preventDefault();
    }, { passive: false });
  }
  target.addEventListener('contextmenu', e => e.preventDefault());
  target.addEventListener('pointerdown', e => {
    if (view !== 'hud' || e.button !== 0) return;
    try { target.setPointerCapture(e.pointerId); } catch {}
    down(e.pointerId, target.id, e);
  });
  for (const type of ['pointerup','pointercancel','lostpointercapture']) {
    target.addEventListener(type, e => up(e.pointerId, e));
  }
}
let lastTapSec = -Infinity;
surface.addEventListener('touchstart', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
surface.addEventListener('touchend', e => {
  const nowSec = e.timeStamp / 1000;
  if (nowSec - lastTapSec < tuning.doubleTapSec) e.preventDefault();
  lastTapSec = nowSec;
}, { passive: false });
surface.addEventListener('pointermove', e => {
  if (controls.has(e.pointerId) && sync(e.timeStamp)) controls.drag(e.pointerId, e.clientX, innerWidth);
});
const directions = { KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };
addEventListener('keydown', e => {
  if (e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]')) return;
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (!e.repeat) {
      if (view === 'hud') pause(); else if (view === 'paused') press('resume'); else menu();
    }
  } else if (view === 'hud') {
    let id = directions[e.code];
    if (/^(Digit|Numpad)[1-4]$/.test(e.code)) id = 'm' + (Number(e.code.slice(-1)) - 1);
    if ((e.code === 'Space' || e.code === 'Enter') && e.target.classList?.contains('pad')) id = e.target.id;
    if (!id) return;
    e.preventDefault();
    if (!e.repeat) down(e.code, id, e);
  } else if (!e.repeat && e.code === 'Enter' && e.target === document.body) {
    if (view === 'title' || view === 'result' || view === 'shed') play();
  }
});
addEventListener('keyup', e => up(e.code, e));
addEventListener('blur', clearInput);
function hud() {
  const { cue, tick, tilt, hit, pop } = set;
  const target = deck[cue.id], power = battery(set);
  const left = Math.ceil((END - tick) / HZ);
  text('score', format(set.score)); text('clock', left === 60 ? '1:00' : '0:' + String(left).padStart(2,'0'));
  text('phase', phases[cue.phase]); text('streak', set.streak); text('mates', set.mates);
  text('charge', power + '%');
  $('battery').classList.toggle('low', power <= 20);
  $('battery').firstElementChild.firstElementChild.style.transform = `scaleX(${power / 100})`;
  Array.from($('health').children).forEach((heart, i) => heart.classList.toggle('lost', i >= 3 - set.bonks));
  if ($('cue').dataset.call !== cue.call) {
    $('cue').dataset.call = cue.call; $('cue').dataset.target = cue.id;
    $('cue').style.setProperty('--color', target.color);
    $('pulse').firstChild.getContext('2d').clearRect(0, 0, 16, 16);
    keyArt($('pulse').firstChild, cue.id);
    text('call', cue.call);
  }
  text('instruction', hit ? hit + '!' : 'Tap ' + target.name);
  const strength = reduced ? '0' : pulse(timeSec(set)).toFixed(2);
  $('cue').style.setProperty('--pulse', strength);
  if (!hit) memes[cue.id].style.setProperty('--jump', strength);
  const preview = callPreview(set), badge = $('next');
  badge.hidden = !preview;
  if (preview) {
    if (badge.parentElement !== memes[preview.id]) memes[preview.id].append(badge);
    text('next', set.queued ? 'Queued' : bufferOpen(set, preview) ? 'Tap' : 'Next');
  }
  Array.from($('beats').children).forEach((b,i) => b.classList.toggle('lit', i === Math.floor(tick % BAR / BEAT)));
  memes.forEach((b,i) => {
    const pressed = String(i === set.live);
    if (b.getAttribute('aria-pressed') !== pressed) b.setAttribute('aria-pressed', pressed);
    b.classList.toggle('target', i === cue.id && !hit);
    b.classList.toggle('preview', i === preview?.id);
  });
  const danger = Math.abs(tilt) >= tuning.saveTilt, warning = shoveWarning(set);
  $('warning').hidden = !warning;
  if (warning) {
    const lean = warning.side > 0 ? 'left' : 'right';
    $('warning').dataset.lean = lean;
    $('warning').setAttribute('aria-label', `Brace ${lean} for ${warning.event}`);
  }
  text('multi', '×' + multiplier(set));
  const withArrow = (label, dir) => dir > 0 ? label + ' →' : '← ' + label;
  text('force', danger ? withArrow('Save it', -tilt) : warning ? warning.event :
    set.bank !== null ? withArrow('Catch +', set.bank - tilt) :
    cue.event && barTimeSec(set) < tuning.shoveLabelSec ? cue.event : sweet(set) ? 'Sweet spot' : 'Balance');
  $('level').classList.toggle('danger', danger);
  const position = v => (50 + clamp(v * 41, -49, 49)).toFixed(1) + '%';
  $('needle').style.left = position(tilt);
  $('pack').hidden = set.bank === null;
  if (set.bank !== null) $('pack').style.left = position(set.bank);
  $('reaction').hidden = !pop || timeSec(set) - pop.timeSec > tuning.reactionSec;
  if (pop && pop !== previousPop) {
    previousPop = pop;
    if (pop.type === 'bank' || pop.type === 'bonk') fx.play(pop.type);
    if (pop.type === 'perfect' || pop.type === 'good') {
      fx.play(pop.type === 'perfect' ? 'jackpot' : 'click');
      if (set.hits % 2) fx.play('crowd');
    }
    $('reaction').dataset.type = pop.type; text('verdict', pop.label); text('quip', pop.detail);
    if (!reduced) $('reaction').animate?.([{ transform:'translate(-50%,6px) scale(.8)' },
      { transform:'translate(-50%,-3px) scale(1.07)' }, { transform:'translate(-50%,0)' }], tuning.reactionEaseSec * 1000);
  }
}
function frame(now) {
  if (sync(now)) hud();
  // Overlays leave the last scene frozen. On rotation remeasure the hidden
  // anchor in the same task, before the browser can paint the new frame.
  if (dirty || view === stage) {
    if (dirty) {
      $(stage).hidden = false;
      scene.resize(stage);
      $(stage).hidden = stage !== view;
      dirty = false;
    }
    scene.draw(stage === 'hud' ? timeSec(set) : now / 1000, set, set?.upgrades ?? progress.data.upgrades, reduced);
  }
  requestAnimationFrame(frame);
}
addEventListener('resize', () => { dirty = true; });
document.fonts.ready.then(() => { dirty = true; });
lifecycle(pause, () => { dirty = true; lastSec = performance.now() / 1000; });
records(); sound(); motion(); $('game').bind(press);
requestAnimationFrame(frame);
try {
  progress.mount({ hosts: [$('host')], describe: formats['doof-screen'].describe,
    boards: { 'hype-v1': 'Set hype', 'streak-v1': 'Best streak' },
    ready: (_, p) => { panel = p; }, apply: records });
} catch { /* Local mirror and game remain usable. */ }
