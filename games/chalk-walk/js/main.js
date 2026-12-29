import { T, clamp, teams, signs } from './tuning.js';
import { Walk, columns, tile, fromId, hit, sweep } from './walk.js';
import { View } from './view.js';
import { kit } from './kit.js';
import { Sound } from './audio.js';
import { live } from './live.js';

const $ = id => document.getElementById(id);
const key = 'chalk-walk.v1';
const motion = matchMedia('(prefers-reduced-motion: reduce)');
let saved;
try { saved = JSON.parse(localStorage.getItem(key)); } catch { /* Memory only. */ }
const prefs = { sound: saved?.sound !== false, shake: .6, flash: .6, less: saved?.less === true,
  get reduced() { return this.less || motion.matches; } };
for (const name of ['shake', 'flash']) if (Number.isFinite(saved?.[name])) prefs[name] = clamp(saved[name]);
let g = new Walk(Number.isSafeInteger(saved?.best) ? clamp(saved.best, 0, 99_999_999) : 0);
function save() {
  saved = { sound: prefs.sound, shake: prefs.shake, flash: prefs.flash, less: prefs.less, best: g.best };
  try { localStorage.setItem(key, JSON.stringify(saved)); } catch { /* Still playable. */ }
}
const sound = new Sound(prefs);
kit();
const view = new View();
const street = $('street'), menu = $('menu');
const sticks = [...$('tray').querySelectorAll('button')];
let world, peers = new Map(), last, held, wake, dirty = true, tipAt = 0;
const fingers = new Map();
const root = document.body;
root.style.setProperty('--press', T.pressSec + 's');
root.style.setProperty('--bump', T.bumpSec + 's');

function settings() {
  root.dataset.reduced = prefs.reduced;
  $('reduced').checked = prefs.reduced;
  $('reduced').disabled = motion.matches;
  for (const name of ['shake', 'flash']) {
    $(name).value = prefs.reduced ? 0 : prefs[name] * 100;
    $(name).disabled = prefs.reduced;
  }
  $('sound').setAttribute('aria-pressed', prefs.sound);
  sound.mix();
  dirty = true;
}
settings();
motion.addEventListener('change', settings);
$('reduced').onchange = () => { prefs.less = $('reduced').checked; settings(); save(); };
for (const name of ['shake', 'flash']) $(name).oninput = () => { prefs[name] = $(name).valueAsNumber / 100; save(); };
function mute() {
  prefs.sound = !prefs.sound; settings(); sound.pick(g.choice); save();
}
$('sound').onclick = mute;
// WebKit and Chromium restore focus to the opener after a modal. A later
// Space should mark a brick, not re-open Pause or toggle the last colour.
$('game').addEventListener('click', e => {
  if (e.detail && !menu.open && $('walkers').hidden) street.focus({ preventScroll: true });
});

function text(id, value) {
  if ($(id).textContent !== value) $(id).textContent = value;
}
const signature = i => `${signs[i]} ${teams[i][0]}`;
function standings() {
  return [{ ...g.me, name: 'You' }, ...peers.values()].sort((a, b) => b.score - a.score || a.seatId - b.seatId);
}
function roster() {
  if ($('walkers').hidden) return;
  $('powers').hidden = !g.match;
  text('rules', g.match ? 'Most pushes wins. Claim 3 touching rows on the same sidewalk. Overpaint one brick to stop a rival.' :
    'Solo: fill the bottom band in any colours. A second walker starts a competition on the same sidewalk.');
  $('roster').replaceChildren(...standings().map(({ name, colour, score }) => {
    const li = document.createElement('li'), strip = document.createElement('span');
    if (g.match) {
      const sign = document.createElement('strong'); sign.textContent = signs[colour];
      sign.style.setProperty('--team', teams[colour][1]);
      li.append(sign, `${name} · ${teams[colour][0]}`, strip, `↑ ${score}`);
    } else {
      for (const ink of g.ink) {
        const dot = document.createElement('i'); dot.style.background = teams[ink][1]; strip.append(dot);
      }
      li.append(name, strip, String(g.bricks));
    }
    return li;
  }));
}
function message(e) {
  const who = teams[e.colour]?.[0], victim = teams[e.victim]?.[0];
  switch (e.type) {
    case 'start': return 'Competitive mode! Swipe to claim.';
    case 'push': return `3 ${who} rows! ${who} surges up!`;
    case 'cut': return `${who} spoils ${victim} on row ${e.line}!`;
    case 'ward': return `${who} wards row ${e.line}: Elbereth!`;
    case 'fade': return `${who}’s ward fades.`;
    case 'bucket': return `Bucket! ${who} floods row ${e.line}.`;
    case 'bless': return `${who} blessed! 3 double strokes.`;
    case 'pigeon': return 'Pigeon! Tap it before it pecks.';
    case 'shoo': return `${who} shoos the pigeon.`;
    case 'peck': return `The pigeon pecks ${who} chalk!`;
  }
}
let noticeTimer, lastScores, lastLog, lastRun;
function progress() {
  const lines = Math.max(...g.lines.map(l => l.colour === g.tool ? l.run : 0));
  const run = !lines && view.victory?.colour === g.tool ? T.pushRows : lines;
  if (lastRun === run) return;
  if (run > lastRun && run < T.pushRows) sound.event('line', run);
  lastRun = run;
  text('run', `${run}/${T.pushRows}`);
  $('progress').querySelectorAll('i').forEach((n, i) => n.classList.toggle('lit', i < run));
}
function battleHud(events) {
  const rival = standings().find(p => p.seatId !== g.me.seatId);
  const key = `${g.me.score}:${rival.colour}:${rival.score}`;
  if (key !== lastScores) {
    lastScores = key;
    $('scores').replaceChildren(...[g.me, rival].map(({ colour, score }, i) => {
      const n = document.createElement('div'), points = document.createElement('strong');
      n.style.setProperty('--team', teams[colour][1]);
      points.textContent = `↑ ${score}`;
      n.append(i ? signature(colour) : `${signs[colour]} You`, points);
      return n;
    }));
  }
  text('identity', signature(g.tool) + (g.me.blessed ? ` ×2 (${g.me.blessed})` : ''));
  if (lastLog !== g.match.seq) {
    lastLog = g.match.seq;
    $('ticker').replaceChildren(...g.match.log.slice(-2).map(e => {
      const line = document.createElement('div'); line.dataset.event = e.type; line.textContent = message(e);
      return line;
    }));
  }
  // Consume only fresh server events, never play a hot join's history.
  for (const e of events) {
    if (e.type === 'push' || e.type === 'cut') view.impact(e, g, prefs);
    if (e.type !== 'cut' || e.victim === g.tool || e.colour === g.tool) sound.event(e.type);
  }
  progress();
}
function people(others, online, events) {
  peers = others; view.prune(peers); dirty = true;
  $('live').classList.toggle('online', online);
  text('seats', online ? `${1 + peers.size} live` : 'Solo');
  const mode = g.match ? 'competitive' : 'solo';
  if (root.dataset.mode !== mode) {
    clearTimeout(noticeTimer);
    $('notice').hidden = !!g.match || g.paused;
    if (!$('notice').hidden) noticeTimer = setTimeout(() => { $('notice').hidden = true; }, T.soloNoticeMs);
    root.dataset.mode = mode;
    for (const id of ['scores', 'duel', 'ticker']) $(id).hidden = !g.match;
    lastScores = lastLog = lastRun = undefined;
    if (g.match) root.style.setProperty('--team', teams[g.tool][1]);
    clear(); view.resetPavement(); view.resize(!!g.match);
    if (g.paused) view.draw(g, prefs, 0);
  }
  if (g.match) battleHud(events);
  roster();
}
function list(open) {
  $('walkers').hidden = !open;
  $('live').setAttribute('aria-expanded', open); roster();
}
$('live').onclick = () => list($('walkers').hidden);
$('dismiss').onclick = () => list(false);

function hud() {
  for (const id of ['bricks', 'streak']) {
    const n = $(id);
    if (n.textContent === String(g[id])) continue;
    n.textContent = g[id];
    if (prefs.reduced || !g[id]) continue;
    n.getAnimations().forEach(a => a.cancel());
    n.animate([{ transform: 'scale(1.18)', color: '#ffde68' }, { transform: 'scale(1)' }], T.bumpSec * 1000);
  }
  roster();
}
function paint(t, p = t, dx = 0, dy = 0) {
  if (g.match && g.guarded(t)) {
    view.refuse(t, g.time); sound.event('blocked'); dirty = true;
    return;
  }
  const move = g.paint(t, p);
  if (!move) return;
  view.touch(move, g, prefs, p.x, p.y, dx, dy);
  sound.rub(g.streak, move);
  world?.paint(move);
  if (!g.match) hud();
  dirty = true;
}
function choose(index, quiet = false) {
  g.choice = index;
  sticks.forEach((el, i) => el.setAttribute('aria-pressed', i === index));
  sticks[index].append($('rays'));
  dirty = true;
  if (!quiet) sound.pick(index);
}
choose(0, true);
for (const [i, button] of sticks.entries()) {
  // Select on contact so the other thumb can already be rubbing. Retain the
  // native click for keyboards / assistive technology, not a second swap.
  button.onpointerdown = () => choose(i);
  button.onclick = e => { if (!e.detail) choose(i); };
}

function tip(e) {
  view.tip = e && e.clientX > view.left && e.clientX < view.right ? { x: e.clientX, y: e.clientY } : null;
  street.classList.toggle('drawing', !!view.tip);
  world?.point(view.tip && point(e), !!e?.buttons, g.tool);
  tipAt = g.time;
  dirty = true;
}
function release(e) {
  if (!fingers.delete(e.pointerId)) return;
  if (e.type === 'pointerup') sound.unlock(); // Trusted touch activation on iOS.
  if (street.hasPointerCapture(e.pointerId)) street.releasePointerCapture(e.pointerId);
  tip(e.pointerType === 'mouse' && e.type === 'pointerup' ? e : null);
}
function clear() {
  for (const id of fingers.keys()) if (street.hasPointerCapture(id)) street.releasePointerCapture(id);
  fingers.clear(); held = null; view.focus = null; tip(null);
}
function point(e) { return view.point(e.clientX, e.clientY, g); }
street.onpointerdown = e => {
  if (g.paused || e.button !== 0) return;
  list(false); sound.unlock(); tip(e);
  view.focus = held = null;
  street.setPointerCapture(e.pointerId);
  const p = point(e), t = hit(p.x, p.y);
  const finger = { p, seen: new Set(), repaint: !!g.match || (t && g.colour(t) !== undefined) };
  fingers.set(e.pointerId, finger);
  if (t) { finger.seen.add(t.id); paint(t, p); }
};
street.onpointermove = e => {
  const f = fingers.get(e.pointerId);
  if (g.paused) return;
  if (f || e.pointerType === 'mouse') tip(e);
  if (!f) return;
  const b = point(e), a = f.p;
  sweep(a, b, t => {
    if (f.seen.has(t.id) || (!f.repaint && g.colour(t) !== undefined)) return;
    f.seen.add(t.id);
    paint(t, Math.hypot(b.x - t.x, b.y - t.y) < T.contactRadiusU ? b : t, b.x - a.x, b.y - a.y);
  });
  f.p = b;
};
street.onpointerup = street.onpointercancel = street.onlostpointercapture = release;
street.onpointerleave = () => tip(null);

function pause() {
  if (g.paused) return;
  g.paused = true; clear(); list(false); world?.leave(); save();
  $('notice').hidden = true;
  $('record').textContent = `${g.bricks} bricks · Best streak ${g.best}`;
  root.dataset.screen = 'paused'; menu.showModal(); menu.scrollTop = 0;
}
function resume(restart = false) {
  if (!g.paused) return;
  menu.close(); street.focus({ preventScroll: true });
  if (restart) { g = new Walk(g.best); view.resetPavement(); choose(0, true); hud(); }
  g.paused = false; last = performance.now(); dirty = true;
  root.dataset.screen = 'play';
  if (!document.hidden) { sound.pick(g.choice); world?.play(); }
  else pause();
}
menu.oncancel = e => { e.preventDefault(); resume(); };
$('resume').onclick = () => resume();
$('restart').onclick = () => resume(true);
$('pause').onclick = pause;

const keys = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
function action(code) {
  const t = view.focus ?? g.next();
  if (code === 'Space') {
    paint(t);
    view.focus = g.match ? g.next(t.row) : g.next();
    dirty = true;
  } else {
    const [x, y] = keys[code];
    const high = g.match ? g.front + T.arenaRows - 1 : Math.floor((view.anchor / view.rise - 1.5) / 2 + g.camera);
    view.focus = tile(clamp(t.row + y, g.front, Math.max(g.front, high)), clamp(t.col + x, 0, columns - 1));
    world?.point(view.focus, false, g.tool);
    dirty = true;
  }
}
function keyCode(e) {
  if (e.code) return e.code;
  if (e.key === ' ' || e.keyCode === 32) return 'Space';
  if (/^[1-7]$/.test(e.key)) return 'Digit' + e.key;
  return /^[mp]$/i.test(e.key) ? 'Key' + e.key.toUpperCase() : e.key;
}
addEventListener('keydown', e => {
  if (document.hidden || menu.open || e.ctrlKey || e.altKey || e.metaKey) return;
  const code = keyCode(e);
  if (code === 'Escape' && !$('walkers').hidden) { list(false); return; }
  if (code === 'Space' && e.composedPath().some(el => el.matches?.('button:focus-visible'))) return;
  if (code === 'Space' || keys[code]) {
    e.preventDefault();
    if (e.repeat) return;
    sound.unlock(); tip(null); action(code); held = code; wake = g.time + T.repeatDelaySec;
  } else if (!e.repeat) {
    if (/^Digit[1-7]$/.test(code)) {
      const digit = Number(code.at(-1));
      if (!g.match) choose(digit - 1);
      else {
        const item = digit === 6 ? g.match.engraving : g.match.mystery;
        if (digit <= T.arenaRows) view.focus = tile(g.front + digit - 1, 2);
        else if (item !== null) view.focus = fromId(item);
        else sound.event('blocked');
        dirty = true;
      }
    }
    if (code === 'KeyM') mute();
    if (code === 'Escape' || code === 'KeyP') { e.preventDefault(); pause(); }
  }
});
addEventListener('keyup', e => { if (keyCode(e) === held) held = null; });
function resize() { clear(); view.resize(!!g.match); view.draw(g, prefs, 0); }
addEventListener('resize', resize);
addEventListener('blur', clear);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
addEventListener('pagehide', e => { pause(); if (!e.persisted) world?.close(); });
addEventListener('pageshow', () => { last = performance.now(); });

function frame(now) {
  if (!document.hidden && !g.paused) {
    const dt = clamp((now - last) / 1000, 0, T.maxFrameSec);
    const streak = g.streak, age = g.time - g.lastFresh;
    g.step(dt, prefs.reduced);
    if (g.streak !== streak) {
      hud();
      if (g.best > (saved?.best ?? 0)) save();
    }
    if (held && g.time >= wake) { action(held); wake += T.repeatSec; }
    if (fingers.size && view.tip && g.time - tipAt >= T.peerHoldSec) {
      world?.point(view.point(view.tip.x, view.tip.y, g), true, g.tool, true);
      tipAt = g.time;
    }
    if (dirty || view.moves.size || view.dust.length || view.tags.size || view.trauma || view.lastCamera !== g.camera ||
        view.animating(g, prefs, now) ||
        age < T.hintDelaySec && age + dt >= T.hintDelaySec) {
      view.draw(g, prefs, dt, world?.now()); dirty = false;
      if (g.match && lastRun === T.pushRows && !view.victory) progress();
    }
  }
  last = now; requestAnimationFrame(frame);
}
root.dataset.mode = 'solo';
resize(); last = performance.now();
root.dataset.screen = 'play';
if (document.hidden) pause();
requestAnimationFrame(frame);
// No SDK, cookie, storage or network operation gates the first stroke.
import('/sdk/labs.js').then(({ createLabs }) => {
  world = live(createLabs({ game: 'chalk-walk' }), () => g, people,
    (seat, name, count, p) => view.peer(seat, name, count, p, g.time),
    (changes, baseline, shift) => {
      if (baseline) view.resetPavement();
      // A hot join can jump many rows. Keep captured touches anchored to the
      // glass instead of sweeping across the intervening street on next move.
      if (shift) for (const finger of fingers.values()) {
        finger.p.y += shift;
        finger.seen.clear();
      }
      for (const m of changes) {
        view.mark(m, g.time);
        // Swiping back to repair a fresh cut needn't involve lifting a finger.
        if (g.match) for (const finger of fingers.values()) finger.seen.delete(m.t.id);
      }
      if (view.focus && (shift || view.focus.row < g.front || changes.some(m => m.t.id === view.focus.id))) view.focus = g.next();
      dirty = true;
    });
  if (!g.paused) world.play();
}).catch(() => {});
