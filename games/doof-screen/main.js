import { createProgress, formats, lifecycle } from '../progress.js';
import { HZ, END, BAR, BEAT, deck, parts, phases, price, buy, reward, clamp, battery, sweet,
  beatPhase, multiplier, startSet, step, switchMeme, nudge } from './set.js';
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
const fingers = new Map(), keys = new Set();
let view = 'title', stage = 'title', set, panel, publish;
let last = 0, debt = 0, dirty = true, previousPop;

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
function clearInput() {
  keys.clear(); fingers.clear();
  for (const b of pads) b.dataset.held = 'false';
}
function show(next) {
  clearInput();
  $(view).hidden = true; $(next).hidden = false;
  view = document.body.dataset.screen = next;
  if (['title','shed','hud'].includes(next)) stage = next;
  dirty = true;
  last = 0;
}
function menu() {
  publish = null;
  show('title');
  progress.menu(); records();
}
function play() {
  // Enter solo synchronously. Neither publishing nor unlocking audio is a gate.
  set = startSet(progress.data.upgrades);
  previousPop = null; debt = 0;
  show('hud'); hud();
  progress.hold();
  try { publish = { streak: panel?.begin('streak-v1'), hype: panel?.begin('hype-v1') }; }
  catch { publish = null; }
  fx.unlock(); fx.play('click');
}
function pause() {
  clearInput();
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
function choose(id) {
  const hit = set.hit;
  switchMeme(set, id);
  if (!hit && set.hit) {
    fx.play(set.hit === 'Perfect' ? 'jackpot' : 'click');
    if (set.hits % 2) fx.play('crowd');
  } else fx.play('click');
  hud();
}
function pad(id) {
  if (id === 'left' || id === 'right') nudge(set, id === 'left' ? -1 : 1);
  else choose(Number(id[1]));
}
function press(id, detail) {
  const button = $(id);
  if (!button || button.disabled || !$(view).contains(button)) return;
  if (button.classList.contains('pad')) {
    if (!detail) pad(id); // keyboard / assistive click; pointers act on down
    return;
  }
  if (['play','again','replay'].includes(id)) return play();
  if (id === 'pause') return pause();
  if (id === 'resume') { show('hud'); fx.unlock(); return; }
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
    const id = target.id;
    fingers.set(e.pointerId, { id, x: e.clientX, drag: 0 });
    try { target.setPointerCapture(e.pointerId); } catch {}
    if (target !== surface) { target.dataset.held = 'true'; pad(id); }
    else if (Math.abs(e.clientX - innerWidth / 2) > innerWidth * .22) nudge(set, Math.sign(e.clientX - innerWidth / 2));
  });
  for (const type of ['pointerup','pointercancel','lostpointercapture']) target.addEventListener(type, e => {
    fingers.delete(e.pointerId);
    if (![...fingers.values()].some(p => p.id === target.id)) target.dataset.held = 'false';
  });
}
let lastTap = -Infinity;
surface.addEventListener('touchstart', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
surface.addEventListener('touchend', e => {
  if (e.timeStamp - lastTap < 330) e.preventDefault();
  lastTap = e.timeStamp;
}, { passive: false });
surface.addEventListener('pointermove', e => {
  const p = fingers.get(e.pointerId);
  if (p) p.drag = clamp((e.clientX - p.x) / Math.min(68,innerWidth*.14), -1, 1);
});
const directions = { KeyA: -1, ArrowLeft: -1, KeyD: 1, ArrowRight: 1 };
addEventListener('keydown', e => {
  if (e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]')) return;
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (!e.repeat) {
      if (view === 'hud') pause(); else if (view === 'paused') press('resume'); else menu();
    }
  } else if (view === 'hud' && directions[e.code]) {
    e.preventDefault();
    if (!keys.has(e.code)) nudge(set, directions[e.code]);
    keys.add(e.code);
  } else if (view === 'hud' && /^(Digit|Numpad)[1-4]$/.test(e.code) && !e.repeat) {
    choose(Number(e.code.slice(-1)) - 1);
  } else if (!e.repeat && e.code === 'Enter' && e.target === document.body) {
    if (view === 'title' || view === 'result' || view === 'shed') play();
  }
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', clearInput);
function steering() {
  let value = 0;
  for (const key of keys) value += directions[key];
  for (const p of fingers.values()) value += p.id === 'left' ? -1 : p.id === 'right' ? 1 : p.drag;
  return clamp(value, -1, 1);
}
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
  const pulse = Math.exp(-beatPhase(set) * 5).toFixed(2);
  $('cue').style.setProperty('--pulse', pulse);
  if (!hit) memes[cue.id].style.setProperty('--jump', pulse);
  Array.from($('beats').children).forEach((b,i) => b.classList.toggle('lit', i === Math.floor(tick % BAR / BEAT)));
  memes.forEach((b,i) => {
    const pressed = String(i === set.live);
    if (b.getAttribute('aria-pressed') !== pressed) b.setAttribute('aria-pressed', pressed);
    b.classList.toggle('target', i === cue.id && !hit);
  });
  const danger = Math.abs(tilt) >= .78;
  text('multi', '×' + multiplier(set));
  const withArrow = (label, dir) => dir > 0 ? label + ' →' : '← ' + label;
  text('force', danger ? withArrow('Save it', -tilt) : set.bank !== null ? withArrow('Catch +', set.bank - tilt) :
    cue.event && tick % BAR < HZ ? withArrow(cue.event, cue.side) : sweet(set) ? 'Sweet spot' : 'Balance');
  $('level').classList.toggle('danger', danger);
  const position = v => (50 + clamp(v * 41, -49, 49)).toFixed(1) + '%';
  $('needle').style.left = position(tilt);
  $('pack').hidden = set.bank === null;
  if (set.bank !== null) $('pack').style.left = position(set.bank);
  $('reaction').hidden = !pop || tick - pop.tick > HZ * .93;
  if (pop && pop !== previousPop) {
    previousPop = pop;
    if (pop.type === 'bank' || pop.type === 'bonk') fx.play(pop.type);
    $('reaction').dataset.type = pop.type; text('verdict', pop.label); text('quip', pop.detail);
    $('reaction').animate?.([{ transform:'translate(-50%,6px) scale(.8)' },
      { transform:'translate(-50%,-3px) scale(1.07)' }, { transform:'translate(-50%,0)' }], 170);
  }
}
function frame(now) {
  const dt = last ? Math.min(.1, (now - last) / 1000) : 0;
  last = now;
  if (view === 'hud') {
    debt += dt * HZ;
    const steer = steering();
    while (debt >= 1 && !set.end) { step(set, steer); debt--; }
    hud();
    if (set.end) finish();
  }
  // Overlays leave the last scene frozen. On rotation remeasure the hidden
  // anchor in the same task, before the browser can paint the new frame.
  if (dirty || view === stage) {
    if (dirty) {
      $(stage).hidden = false;
      scene.resize(stage);
      $(stage).hidden = stage !== view;
      dirty = false;
    }
    scene.draw(stage === 'hud' ? set.tick / HZ : now / 1000, set, set?.upgrades ?? progress.data.upgrades);
  }
  requestAnimationFrame(frame);
}
addEventListener('resize', () => { dirty = true; });
document.fonts.ready.then(() => { dirty = true; });
lifecycle(pause, () => { dirty = true; last = 0; });
records(); sound(); $('game').bind(press);
requestAnimationFrame(frame);
try {
  progress.mount({ hosts: [$('host')], describe: formats['doof-screen'].describe,
    boards: { 'hype-v1': 'Set hype', 'streak-v1': 'Best streak' },
    ready: (_, p) => { panel = p; }, apply: records });
} catch { /* Local mirror and game remain usable. */ }
