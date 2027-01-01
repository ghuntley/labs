import { createProgress, lifecycle, read, storage } from '../../progress.js';
import { audioSession } from '../../audio-session.js';
import { T, COVE } from './tuning.js';
import { Stage, DEEDS } from './stage.js';
import { Studio } from './audio.js';
import { Arena, pips } from './arena.js';
import { LiveCrew, BotCrew, EMOTES, POSES } from './crew.js';
import { duelOf } from './cove.js';
import * as S from './state.js';
import { CAST, ITEMS, GOALS, STEPS, nextStep, solved, verbFor } from './story.js';
import { INSULTS, SECRETS } from './insults.js';
import { ROOMS, GEO } from './world.js';
import { iconURL } from './props.js';
import { coatColor } from './cast.js';
import { pick, tapper, clamp } from './motion.js';
import { bits } from './duel.js';

const $ = id => document.getElementById(id);
const body = document.body, params = new URLSearchParams(location.search), FILM = params.has('trailer'), QUICK = !FILM && params.has('quick'); // QUICK: hurried, unsaved run for automated play
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(k => k != null && k !== false)); return e; };
const btn = (label, fn, cls = 'btn', id) => { const b = el('button', { className: cls, textContent: label, type: 'button' }); if (id) b.id = id; b.onclick = e => { sfx('click'); fn(e); }; return b; };

// ---------- settings ----------
const KEY = 'monkey-island.settings-v1';
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const DEFAULTS = { music: 0.7, sfx: 0.8, muted: false, shake: reduced ? 0 : 0.7, flash: reduced ? 0.2 : 0.8, calm: reduced, speed: 1, manual: false, big: false, backdrop: false, markers: false, assist: false, online: true, rogues: true };
const set = { ...DEFAULTS };
if (!FILM) { const o = read(KEY) || {}; for (const k in DEFAULTS) if (typeof o[k] === typeof DEFAULTS[k]) set[k] = typeof o[k] === 'number' ? clamp(o[k], 0, k === 'speed' ? 2 : 1) : o[k]; set.speed = Math.round(set.speed); }
const coarse = matchMedia('(pointer: coarse)').matches;

// ---------- audio ----------
let studio = null, wantMusic = null;
const session = FILM ? { mute() {} } : audioSession({ muted: set.muted, connect(ctx, out) {
  studio = new Studio(ctx, out); studio.levels(set.music, set.sfx); studio.run();
  studio.warm(['click', 'step0', 'step1', 'step2', 'pick', 'nope', 'door', 'page', 'bell', 'goal']);
  if (wantMusic) studio.setMusic(wantMusic);
  setTimeout(() => studio.warm(['thunder', 'ghost', 'freeze', 'swish', 'learned', 'deed', 'clash0', 'clash1', 'clash2', 'coin', 'ouch']), 1500);
} });
const sfx = (n, o) => studio?.play(n, o);
const audio = {
  play: sfx, vary: (b, n, o) => studio?.vary(b, n, o), speak: (t, p) => studio?.speak(t, p),
  music(id) { wantMusic = id; studio?.setMusic(id); },
};

// ---------- persistence ----------
const records = {
  initial: { best: 0, run: null, wins: 0 }, legacy: () => null,
  valid: d => !!d && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === 3 && ['best', 'run', 'wins'].every(k => Object.hasOwn(d, k)) &&
    Number.isInteger(d.best) && d.best >= 0 && d.best <= S.MAX_SCORE && Number.isInteger(d.wins) && d.wins >= 0 && d.wins <= 1e6 && (d.run === null || S.validState(d.run)),
  describe: d => `${d.run ? `${GEO[ROOMS[d.run.room]].name}, ${Math.round(S.progress(d.run) / S.MAX_PROGRESS * 100)}% done` : 'No voyage under way'} · best ${d.best} · ${d.wins} finished`,
};
const norm = d => ({ best: d.best, run: d.run ? S.pack(d.run) : null, wins: d.wins });
const progress = FILM || QUICK ? { data: records.initial, checkpoint() {}, start() {}, finish() {}, menu() {} } : createProgress('monkey-island', records);

// ---------- stage + ui ----------
let quality = 1, held = null, lookMode = false, incoming = new Set(), lastItems = '', modal = null, crew = null, live = null, bots = null, screen = 'loading';
const cv = $('stage');
const stage = new Stage(cv, {
  changed: () => refresh(),
  choices: (o, fn, kind) => showChoices(o, fn, kind),
  toast: (...a) => toast(...a),
  said(who, text) { $('sr').textContent = `${CAST[who]?.name || ''}: ${text}`; dock(who, text); },
  hold(i) { incoming.add(i); },
  landed(i) { incoming.delete(i); const b = itemEl(i); if (b) { b.classList.remove('incoming'); b.classList.add('landed'); } },
  slot(i) { const b = itemEl(i); if (!b) return null; const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; },
  save: run => { if (!S.has(run, 'won') && S.has(run, 'intro')) progress.checkpoint(norm({ ...progress.data, run })); },
  duel: d => duelBar(d),
  deed: n => { crew?.send('deed', n); },
  nudge: () => { const b = $('b-hint'); b.classList.remove('nudge'); void b.offsetWidth; b.classList.add('nudge'); },
  goals: () => { if (!FILM) setTimeout(() => stage.free && toast(coarse ? 'Tap to explore. Hold to look closer.' : 'Click to explore. Right-click to look closer. Space shows what\'s useful.', 'goal'), 400); },
  entered: () => { select(null); },
  ended: () => finish(),
}, audio, set);
const arena = new Arena({ stage, audio, onClose: () => { stage.locked = false; stage.music(); body.classList.remove('arena'); refresh(); crewChanged(); } });

function setScreen(s) { screen = s; body.dataset.screen = s; layout(); }

function layout() {
  const w = innerWidth, h = innerHeight, tall = h > w * 1.1, short = !tall && h < 540;
  body.classList.toggle('tall', tall); body.classList.toggle('short', short);
  body.classList.toggle('big', !!set.big); body.classList.toggle('calm', !!set.calm);
  const dpr = Math.min(devicePixelRatio || 1, T.maxDpr, Math.sqrt(3.7e6 / (w * h)) + 0.01);
  let v = { x: 0, y: 0, w, h };
  const playing = screen === 'play' && !stage.fullBleed && (!FILM || stage.filmBar);
  if (playing) {
    const bar = $('bar');
    if (tall) { const sh = Math.round(clamp(h - 330, h * 0.5, Math.min(h * 0.62, w * 1.25))); body.style.setProperty('--bar', `${h - sh - safeBottom()}px`); v = { x: 0, y: 0, w, h: sh }; }
    else if (short) v = { x: 0, y: 0, w: w - bar.offsetWidth, h };
    else {
      const bh = clamp(Math.round(h * 0.1), 76, 104); body.style.setProperty('--bar', bh + 'px');
      const ah = h - bar.offsetHeight; let vw = w, vh = ah;
      if (w / ah > 16 / 9) vw = Math.min(w, Math.round(ah * 16 / 9 * 1.06)); // trim a sliver of sky before widening the gutters
      else vh = Math.min(ah, Math.round(w * 9 / 16 * 1.04)); // keep every exit on screen
      v = { x: Math.round((w - vw) / 2), y: Math.round((ah - vh) / 2), w: vw, h: vh };
    }
  }
  if (!tall && (short || !playing)) body.style.removeProperty('--bar');
  if (tall && !playing) body.style.removeProperty('--bar');
  stage.ui.dockSpeech = tall && playing;
  stage.safeTop = FILM ? (stage.duel ? 90 : 30) : playing ? 58 : 8;
  stage.resize(w, h, FILM ? 1 : Math.max(1, dpr) * quality, v);
}
function safeBottom() { return parseFloat(getComputedStyle($('bar')).paddingBottom) || 0; }

// ---------- toasts & speech ----------
const GLYPH = { goal: '✦', learn: '✎', deed: '★', news: '⚓', info: '✦' };
function toast(text, kind = 'info', extra) {
  const box = $('toasts');
  const t = el('div', { className: 'toast ' + kind });
  if ((kind === 'item' || kind === 'coin') && extra) t.append(el('img', { src: iconURL(extra), alt: '' }));
  else t.append(el('span', { className: 'em', textContent: GLYPH[kind] || '✦' }));
  t.append(el('span', { textContent: kind === 'item' ? text[0].toUpperCase() + text.slice(1) : text }));
  box.append(t);
  while (box.children.length > 3) box.firstChild.remove();
  const life = (kind === 'deed' || kind === 'goal' ? T.toastSec * 1.2 : kind === 'news' ? T.toastSec * 1.3 : T.toastSec * 0.75) * 1000;
  if (FILM) { t.dataset.until = stage.t + life / 1000; return; }
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, life);
}
function dock(who, text) {
  const d = $('dock-speech'); d.replaceChildren();
  if (!text) { d.append(el('span', { className: 'idle', textContent: idleText() })); d.style.color = ''; return; }
  d.style.color = CAST[who]?.color || '#fff';
  d.append(el('small', { textContent: CAST[who]?.name || '' }), el('span', { textContent: text }));
}
function idleText() { return held ? 'Tap something in the scene or another item. Tap the item again to inspect it.' : lookMode ? 'Tap anything for a closer look.' : stage.busy ? '' : `${GEO[stage.room].name}. Tap to explore, hold to inspect, swipe to look around.`; }

// ---------- inventory & hud ----------
const itemEl = i => $('items').querySelector(`[data-item="${i}"]`);
function refresh() {
  if (screen !== 'play') return;
  const inv = S.inventory(stage.state), key = inv.join();
  if (held && !inv.includes(held)) held = null;
  if (key !== lastItems) {
    lastItems = key;
    $('items').replaceChildren(...inv.map(i => {
      const b = el('button', { className: 'item' + (incoming.has(i) ? ' incoming' : ''), type: 'button', title: ITEMS[i].name });
      b.dataset.item = i; b.setAttribute('aria-label', ITEMS[i].name); b.append(el('img', { src: iconURL(i), alt: '', draggable: false }));
      return b;
    }));
  }
  fitItems();
  for (const b of $('items').children) { b.setAttribute('aria-pressed', b.dataset.item === held); if (!incoming.has(b.dataset.item)) b.classList.remove('incoming'); }
  $('b-look').setAttribute('aria-pressed', lookMode);
  const s = stage.state, onShip = S.has(s, 'boarded');
  const done = onShip ? S.count(S.secrets(s)) : GOALS.filter(g => S.has(s, g.flag)).length;
  $('goal-count').textContent = `${done}/3`;
  $('goal-text').textContent = onShip ? (S.has(s, 'beaten') ? 'Finish the job' : done < 3 ? 'Dig up Gloam\'s secrets' : 'Challenge Captain Gloam') : done === 3 ? 'Sail for The Sore Loser' : GOALS.find(g => !S.has(s, g.flag)).text;
  Object.assign(body.dataset, { room: stage.room, items: inv.length, progress: S.progress(s), busy: stage.busy, goals: done });
  sentence();
  if (!stage.line) dock(null);
  bottleCheck();
}
function select(i) { held = i; if (i) lookMode = false; refresh(); }
function sentence(target) {
  const out = $('sentence-text'); let txt = '';
  const tname = target && (typeof target === 'string' ? ITEMS[target].name : target.name);
  if (held) txt = `Use ${ITEMS[held].name} with ${tname && target !== held ? tname : '…'}`;
  else if (target && typeof target === 'string') txt = lookMode ? `Look at ${tname}` : tname[0].toUpperCase() + tname.slice(1);
  else if (target?.peer) txt = `Greet ${target.name}`;
  else if (target) txt = `${lookMode ? 'Look at' : verbFor(target)} ${tname}`;
  else if (lookMode) txt = 'Look at…';
  if (out.textContent !== txt) out.textContent = txt;
}

function useItem(i) {
  if (!stage.free) return;
  sfx('click');
  if (lookMode) { lookMode = false; refresh(); return stage.act({ a: 'look', item: i }); }
  if (held === i) { select(null); return stage.act({ a: 'look', item: i }); }
  if (held) { const a = held; select(null); return stage.act({ a: 'use', item: a, other: i }); }
  select(i);
}

// drag an item out of the satchel, or just tap it
let drag = null, dragged = false;
$('items').addEventListener('pointerdown', e => { const b = e.target.closest('.item'); if (b && e.button === 0) drag = { id: b.dataset.item, x: e.clientX, y: e.clientY, on: false, pid: e.pointerId, touch: e.pointerType !== 'mouse' }; });
addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.pid) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.on) {
    const out = body.classList.contains('short') ? dx < -14 : body.classList.contains('tall') ? Math.hypot(dx, dy) > 16 : drag.touch ? dy < -14 : Math.hypot(dx, dy) > 10;
    if (!out || !stage.free) return;
    drag.on = true; select(drag.id); $('drag').firstChild.src = iconURL(drag.id); $('drag').hidden = false;
  }
  const y = dropY(e, drag);
  $('drag').style.transform = `translate(${e.clientX}px, ${y}px)`;
  hoverAt(e.clientX, y, drag.touch);
});
// Over the scene a dragged item rides above the finger; inside the satchel it stays under it.
const dropY = (e, d) => (d.touch && inView(e.clientX, e.clientY) ? e.clientY - 40 : e.clientY);
// Fingers can drag items out unless the satchel needs that gesture for scrolling.
function fitItems() {
  const box = $('items'), over = box.scrollWidth > box.clientWidth + 8 || box.scrollHeight > box.clientHeight + 8;
  box.toggleAttribute('data-game-controls', !over);
}
const endDrag = (e, drop) => {
  if (!drag || e.pointerId !== drag.pid) return;
  const d = drag; drag = null; $('drag').hidden = true;
  if (!d.on) return;
  dragged = true; setTimeout(() => (dragged = false), 50);
  if (!drop) return select(null);
  const y = dropY(e, d), over = document.elementFromPoint(e.clientX, y)?.closest('.item');
  if (over && over.dataset.item !== d.id) { select(null); return stage.act({ a: 'use', item: d.id, other: over.dataset.item }); }
  const s = !over && inView(e.clientX, y) && spotAt(e.clientX, y, d.touch);
  select(null);
  if (s) stage.act({ a: 'use', item: d.id, spot: s.id });
};
addEventListener('pointerup', e => endDrag(e, true));
addEventListener('pointercancel', e => endDrag(e, false));
$('items').addEventListener('click', e => { const b = e.target.closest('.item'); if (b && !dragged) useItem(b.dataset.item); });
$('items').addEventListener('contextmenu', e => { const b = e.target.closest('.item'); e.preventDefault(); if (b && stage.free && !drag?.touch) { select(null); stage.act({ a: 'look', item: b.dataset.item }); } });
$('items').addEventListener('pointerover', e => { const b = e.target.closest('.item'); if (b && e.pointerType === 'mouse') sentence(b.dataset.item); });
$('items').addEventListener('pointerleave', () => sentence());
$('items').addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) $('items').scrollLeft += e.deltaY; }, { passive: true });

// ---------- choices ----------
let choiceFn = null, choiceAt = 0;
function showChoices(opts, fn, kind) {
  const box = $('choices'), list = $('choice-list');
  choiceFn = fn || null;
  body.dataset.choosing = opts ? kind || 'talk' : '';
  if (!opts) { box.hidden = true; list.replaceChildren(); stage.cover = 0; return; }
  choiceAt = performance.now();
  box.className = kind || 'talk';
  const head = $('choice-head'); head.replaceChildren();
  if (kind === 'attack') head.append('Your attack', el('em', { textContent: stage.duel?.foeId === 'gloam' ? 'Choose a jab that really hurts.' : 'Choose an insult.' }));
  if (kind === 'defend') head.append(stage.duel?.improv ? 'No rehearsed answer. Improvise!' : 'Your comeback to', el('em', { textContent: `“${stage.prompt}”` }));
  list.replaceChildren(...opts.map((o, n) => {
    const b = el('button', { className: 'choice' + (o.seen ? ' seen' : '') + (o.bye ? ' bye' : '') + (o.secret ? ' secret' : ''), type: 'button', textContent: o.text });
    b.setAttribute('role', 'menuitem'); b.dataset.id = o.id; b.dataset.n = n + 1;
    b.onclick = e => { if (e.detail && !QUICK && performance.now() - choiceAt < T.choiceGuardMs) return; sfx('click'); choiceFn?.(o.id); };
    return b;
  }));
  box.classList.toggle('many', opts.length > 3);
  box.hidden = false; list.scrollTop = 0;
  stage.cover = Math.max(0, stage.view.y + stage.view.h - box.getBoundingClientRect().top);
  if (keyNav) list.firstChild?.focus({ preventScroll: true });
}
function duelBar(d) {
  if (d && $('duelbar').hidden) $('toasts').replaceChildren();
  $('duelbar').hidden = !d; body.classList.toggle('dueling', !!d); body.dataset.duel = d ? d.foeId : '';
  if (!d) return;
  $('dn-a').textContent = 'Ned'; $('dn-b').textContent = d.foe.name;
  pips($('dp-a'), d.ned, d.foe.toWin); pips($('dp-b'), d.opp, d.foe.toWin);
}

// ---------- pointer on the scene ----------
const inView = (x, y) => { const v = stage.view; return x >= v.x && y >= v.y && x <= v.x + v.w && y <= v.y + v.h; };
function spotAt(x, y, touch) { const [wx, wy] = stage.toWorld(x, y); return pick(stage.spots(), wx, wy, (touch ? T.touchSlopPx : T.mouseSlopPx) / stage.scale); }
function peerAt(x, y) {
  const [wx, wy] = stage.toWorld(x, y);
  return stage.peers.find(p => p.room === stage.room && Math.abs(wx - p.x) < 45 && wy < p.y && wy > p.y - stage.heightOf(p));
}
function hoverAt(x, y, touch) {
  if (!stage.free) { stage.hover = null; cv.classList.remove('hot'); return; }
  const over = drag?.on && document.elementFromPoint(x, y)?.closest('.item');
  if (over) { stage.hover = null; return sentence(over.dataset.item); }
  const s = inView(x, y) ? spotAt(x, y, touch) : null;
  stage.hover = s?.id || null; cv.classList.toggle('hot', !!s);
  sentence(s || (!held && inView(x, y) && peerAt(x, y)) || null);
}
const dbl = tapper();
let press = null;
cv.addEventListener('pointerdown', e => {
  if (screen !== 'play' || press) return;
  const touch = e.pointerType !== 'mouse';
  press = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, touch, moved: false, long: false, button: e.button };
  try { cv.setPointerCapture(e.pointerId); } catch {}
  if (stage.busy) { press.used = true; if (e.button === 0) stage.advance(); return; }
  if (touch) press.timer = setTimeout(() => { if (press && !press.moved && stage.free) { const s = spotAt(press.x, press.y, true); if (s) { press.long = true; if (set.shake > 0) navigator.vibrate?.(12); select(null); lookMode = false; stage.act({ a: 'look', spot: s.id }); } } }, T.longPressMs);
});
cv.addEventListener('pointermove', e => {
  if (press && e.pointerId === press.id) {
    if (!press.moved && Math.hypot(e.clientX - press.x, e.clientY - press.y) > T.dragStartPx * (press.touch ? 1 : 2)) { press.moved = true; clearTimeout(press.timer); }
    if (press.moved && stage.pannable && !stage.busy) stage.pan(e.clientX - press.lx);
    press.lx = e.clientX;
  } else if (e.pointerType === 'mouse' && !drag) hoverAt(e.clientX, e.clientY, false);
});
const release = (e, cancel) => {
  if (!press || e.pointerId !== press.id) return;
  const p = press; press = null; clearTimeout(p.timer);
  if (cancel || p.used || p.long || (p.moved && stage.pannable)) return;
  tap(e.clientX, e.clientY, p.touch, p.button === 2);
};
cv.addEventListener('pointerup', e => release(e, false));
cv.addEventListener('pointercancel', e => release(e, true));
cv.addEventListener('lostpointercapture', e => release(e, true));
cv.addEventListener('pointerleave', () => { if (!drag) { stage.hover = null; sentence(); } });
cv.addEventListener('contextmenu', e => e.preventDefault());
$('dock-speech').addEventListener('click', () => stage.advance());

function tap(x, y, touch, alt) {
  if (!stage.free || !inView(x, y)) return;
  const edge = stage.edges?.find(q => Math.hypot(q.x - x, q.y - y) < 30);
  if (edge && !held) { sfx('click'); return stage.act({ a: 'act', spot: edge.id, run: true }); }
  const s = spotAt(x, y, touch), twice = dbl(s ? s.id : 'floor', performance.now());
  if (held) {
    const item = held; select(null);
    if (s && !alt) stage.act({ a: 'use', item, spot: s.id });
    return;
  }
  if (s) {
    if (alt || lookMode) { lookMode = false; refresh(); return stage.act({ a: 'look', spot: s.id }); }
    stage.marker = null; sfx('hover', { vol: 3 });
    return stage.act({ a: 'act', spot: s.id }, { now: twice });
  }
  if (alt) return;
  const p = peerAt(x, y);
  if (p) return greet(p);
  const [wx, wy] = stage.toWorld(x, y);
  stage.walk(wx, wy, twice);
}

// ---------- modals ----------
let keyNav = false, lastFocus = null;
function open(title, build, { wide = false, kind = title, onClose } = {}) {
  if (modal) close(true); else lastFocus = document.activeElement;
  modal = { kind, onClose, build, title };
  $('m-title').textContent = title; $('m-body').replaceChildren(); $('modal').firstElementChild.classList.toggle('wide', wide);
  build($('m-body'));
  $('modal').hidden = false; $('m-body').scrollTop = 0; body.dataset.modal = kind;
  stage.paused = true; sfx('page');
  if (keyNav) ($('m-body').querySelector('button, input, select') || $('m-close')).focus({ preventScroll: true });
}
function close(swap) {
  if (!modal) return;
  const m = modal; modal = null; $('modal').hidden = true; body.dataset.modal = ''; stage.paused = false;
  m.onClose?.();
  if (!swap && keyNav) lastFocus?.focus?.({ preventScroll: true });
}
function rebuild() { if (!modal) return; const top = $('m-body').scrollTop; $('m-body').replaceChildren(); modal.build($('m-body')); $('m-body').scrollTop = top; }
$('m-close').onclick = () => { sfx('click'); close(); };
$('modal').addEventListener('pointerdown', e => { if (e.target === $('modal')) close(); });

const P = (t, cls) => el('p', { textContent: t, className: cls || '' }), H3 = t => el('h3', { textContent: t });

function menu() {
  open('Paused', b => b.append(el('div', { className: 'stack' },
    btn('Back to the adventure', () => close(), 'btn gold', 'm-resume'),
    btn('Captain\'s log', log), btn('How to play', help), btn('Settings', settings),
    btn(set.muted ? 'Sound: off' : 'Sound: on', () => { set.muted = !set.muted; applySettings(); rebuild(); }, 'btn', 'm-sound'),
    btn('Save and quit to title', () => { close(); toTitle(); }, 'btn', 'm-quit'))), { kind: 'menu' });
}
function help() {
  open('How to play', b => {
    b.innerHTML = `<h3>Find your sea legs</h3><ul>
<li><b>Click or tap</b> to walk, talk, take and use. Double-tap to hurry, or to leave at once.</li>
<li><b>Look closer</b> with right-click, a long press, or the <b>Look</b> button.</li>
<li><b>Use an item</b> by picking it from your satchel and then choosing a target, or drag it there. Pick two items to combine them. Tap a chosen item again to inspect it.</li>
<li><b>Spot</b> shows everything nearby worth a poke. The <b>lantern</b> gives a hint, in three strengths.</li></ul>
<h3>Insult sword fighting</h3><ul>
<li>Win exchanges by landing an insult your rival can't answer, or by answering theirs with the right comeback.</li>
<li>Every insult thrown at you is one you can throw yourself. Throw it at someone who knows the answer and you'll learn that comeback.</li>
<li>A comeback you know is easy to find. One you don't, you must improvise from a longer list. Losing costs nothing but pride.</li></ul>
<h3>Other pirates</h3><ul>
<li>The crossed swords open the <b>Cove</b>. Challenge anyone to a live duel, trade bottled hints, or just shout "Arrr!"</li>
<li>In a live duel, hit your rival's <b>sore spot</b> to cut their thinking time.</li></ul>
<h3>Keyboard</h3><p><kbd>Space</kbd> spot / next line · <kbd>L</kbd> look · <kbd>H</kbd> hint · <kbd>J</kbd> log · <kbd>Tab</kbd> map · <kbd>C</kbd> cove · <kbd>1</kbd>–<kbd>9</kbd> choose · <kbd>←</kbd><kbd>→</kbd> pick a target, <kbd>Enter</kbd> use, <kbd>I</kbd> inspect · <kbd>M</kbd> mute · <kbd>Esc</kbd> menu</p>`;
  }, { kind: 'help' });
}
function settings() {
  open('Settings', b => {
    const row = (label, input, note) => el('label', { className: 'setting' }, el('span', {}, label, note && el('small', { textContent: note })), input);
    const range = (k, label, dis) => { const i = el('input', { type: 'range', min: 0, max: 100, step: 5, value: Math.round(set[k] * 100), id: 's-' + k, disabled: !!dis }); i.oninput = () => { set[k] = i.value / 100; applySettings(); }; i.onchange = () => sfx('pick'); return row(label, i); };
    const check = (k, label, note, after) => { const i = el('input', { type: 'checkbox', checked: set[k], id: 's-' + k }); i.onchange = () => { set[k] = i.checked; after?.(); applySettings(); }; return row(label, i, note); };
    const sel = el('select', { id: 's-speed' }, ...['Relaxed', 'Normal', 'Brisk'].map((t, i) => new Option(t, i)));
    sel.value = set.speed; sel.onchange = () => { set.speed = +sel.value; applySettings(); };
    b.append(range('music', 'Music'), range('sfx', 'Sound effects'), check('muted', 'Mute everything'),
      row('Text speed', sel), check('manual', 'Wait for a tap on every line'), check('big', 'Larger text'), check('backdrop', 'Dark backing behind speech'),
      check('markers', 'Always mark things I can use'), check('assist', 'Duel assist', 'Only two comebacks to choose from.'),
      check('calm', 'Reduce motion', 'Calmer scenes, no shake or flashes.', () => { set.shake = set.calm ? 0 : DEFAULTS.shake || 0.7; set.flash = set.calm ? 0 : 0.8; rebuild(); }),
      range('shake', 'Screen shake', set.calm), range('flash', 'Flashes', set.calm),
      check('online', 'Sail with live pirates', 'Share the island with other players.'), check('rogues', 'Computer pirates when alone'));
  }, { kind: 'settings' });
}
function applySettings() {
  storage.set(KEY, JSON.stringify(set));
  session.mute(set.muted); studio?.levels(set.music, set.sfx);
  layout(); syncCrew();
}

function log() {
  open('Captain\'s log', b => {
    const s = stage.state;
    b.append(H3(S.has(s, 'boarded') ? 'Aboard The Sore Loser' : 'Before midnight'));
    const goals = S.has(s, 'boarded') ? [['Find what Gloam is hiding (three secrets)', S.count(S.secrets(s)) === 3], ['Beat Gloam at his own game', S.has(s, 'beaten')], ['Laugh last', S.has(s, 'won')]] : [...GOALS.map(g => [g.text, S.has(s, g.flag)]), ...(GOALS.every(g => S.has(s, g.flag)) ? [['Take Tully\'s rowboat out to the ghost ship', false]] : [])];
    b.append(el('ul', { className: 'goals' }, ...goals.map(([t, d]) => el('li', { className: d ? 'done' : '', textContent: t }))));
    b.append(P(`Lost doubloons found: ${S.coins(s)} of 5. They glint in odd corners.`, 'muted'));
    SECRETS.forEach((q, i) => { if (S.secrets(s) & (1 << i)) { if (i === 0 || !b.querySelector('.sec')) b.append(Object.assign(H3('Gloam\'s secrets'), { className: 'sec' })); b.append(el('div', { className: 'quip' }, el('b', { textContent: q.jab }))); } });
    b.append(H3('Cutting remarks'));
    const known = bits(s.jabs | s.backs);
    if (!known.length) b.append(P('None yet. Find a sword and someone to wave it at.', 'muted'));
    for (const i of known) b.append(el('div', { className: 'quip' }, el('b', { textContent: INSULTS[i].jab }), el('span', { textContent: s.backs & (1 << i) ? '↳ ' + INSULTS[i].back : '↳ Comeback unknown. Try it on someone.' })));
  }, { kind: 'log' });
}

const hintLevel = {};
function hint() {
  if (!stage.free) return;
  const i = nextStep(stage.state, stage.prefer); if (i < 0) return;
  $('b-hint').classList.remove('nudge');
  const ask = () => { const n = hintLevel[i] || 0; if (n < 3) { hintLevel[i] = n + 1; if (n > 0) stage.state.hints = Math.min(999, stage.state.hints + 1); } };
  if (!hintLevel[i]) ask();
  open('A moment\'s thought', b => {
    const n = hintLevel[i];
    for (let k = 0; k < n; k++) b.append(P(STEPS[i][3 + k], k === n - 1 ? 'hint-text' : 'muted'));
    b.append(el('div', { className: 'row', style: 'justify-content:center' }, n < 3 && btn(n === 1 ? 'A bit more…' : 'Just tell me', () => { ask(); stage.save(); rebuild(); }, 'btn', 'hint-more'), btn('Got it', () => close(), 'btn gold', 'hint-ok')));
    b.append(P('The first nudge is free. Stronger hints trim a little renown.', 'muted'));
  }, { kind: 'hint' });
}

const thumbs = {};
function thumb(room) {
  if (!thumbs[room]) { const c = el('canvas', { width: 320, height: 180 }); c.getContext('2d').drawImage(stage.bg(room), 0, 0, 320, 180); thumbs[room] = c; }
  const c = el('canvas', { width: 320, height: 180 }); c.getContext('2d').drawImage(thumbs[room], 0, 0); return c;
}
function map() {
  if (!stage.free) return;
  if (stage.room === 'ship') return stage.mutter('No rowing home now. Not without that idol.');
  open('Chart of Gibber Isle', b => {
    b.append(el('div', { className: 'map' }, ...ROOMS.slice(0, 5).map((r, i) => {
      const seen = stage.state.seen & (1 << i), here = r === stage.room, n = stage.peers.filter(p => p.room === r).length;
      const c = el('button', { className: 'place', type: 'button', disabled: !seen }, thumb(r), el('span', { textContent: seen ? GEO[r].name : 'Uncharted' }), n > 0 && seen && el('i', { textContent: `☠ ${n} here` }));
      c.dataset.room = r; c.setAttribute('aria-current', here);
      c.onclick = () => { close(); if (!here) { sfx('page'); stage.fastTravel(r); } };
      return c;
    })));
    b.append(P('Visit a place on foot once and it goes on your chart.', 'muted'));
  }, { kind: 'map', wide: true });
}

// ---------- the cove ----------
let away = false, awayTimer = 0;
function wantLive() { return !FILM && set.online && screen === 'play'; }
function syncCrew() {
  if (live) { if (wantLive() && !away) live.start(); else if (live.want) live.stop(); }
  chooseCrew();
}
function chooseCrew() {
  if (arena.open) return;
  let next = null;
  if (screen === 'play' && !FILM) {
    if (live?.online && live.others.length) next = live;
    else if (set.rogues) next = bots ||= new BotCrew().on(handlers);
    else if (live?.online) next = live;
  }
  if (FILM) next = crew;
  if (next !== crew) {
    const was = crew; crew = next;
    if (next && next === live && was && was === bots) toast(`${live.name(live.others[0].id)} has sailed into the cove!`, 'news');
    crewChanged();
  }
  stage.peers = crew ? [...crew.peers.values()] : [];
}
const handlers = {
  change: c => { if (c === live) chooseCrew(); if (c === crew || c === live) crewChanged(); },
  news: (f, c) => { if (c === crew || (c === live && f.kind !== 'bottle')) news(f, c); },
  emote: (from, e, c) => { if (c !== crew) return; const p = c.peers.get(from); if (p && p.room !== stage.room) { if (e === 2) toast(`${p.name}: “${EMOTES[e]}”`, 'news'); } else sfx('pop', { vol: 0.5 }); },
};
function news(f, c) {
  const a = c.name(f.a), b = c.name(f.b), meA = f.a === c.me, meB = f.b === c.me;
  if (f.kind === 'deed' && !meA) { toast(`${a}: ${DEEDS[f.v]}!`, 'news'); if (!stage.busy && ['docks', 'point'].includes(stage.room)) stage.firework(); else sfx('bell', { vol: 0.3 }); }
  if (f.kind === 'duel' && !meA && !meB) toast(`${a} out-talked ${b}, ${Math.floor(f.v / 10)}–${f.v % 10}`, 'news');
  if (f.kind === 'thank' && meB) { toast(`${a} thanks you for the bottled hint!`, 'news'); sfx('coin'); }
  if (f.kind === 'decline' && meB) toast(`${a} declines the duel. For now.`, 'news');
  if (f.kind === 'bottle' && !meA && f.v === nextStep(stage.state, stage.prefer) && stage.t - (crew.toldAt ?? -99) > 20) { crew.toldAt = stage.t; sfx('bottle'); toast(`Psst. A bottle from ${a} just washed up.`, 'news'); }
}
const readBottles = new Set();
function myBottle() {
  if (!crew?.world) return null;
  const i = nextStep(stage.state, stage.prefer);
  return crew.world.bottles.findLast(b => b.step === i && b.from !== crew.me && !b.by.includes(crew.me)) || null;
}
function bottleCheck() { const b = screen === 'play' && myBottle(); $('b-bottle').hidden = !b || readBottles.has(crew.live + ':' + b.id); }
function openBottle() {
  const b = myBottle(); if (!b || !stage.free) return;
  const c = crew, from = c.world.players.some(p => p.id === b.from) ? c.name(b.from) : 'a passing pirate';
  readBottles.add(c.live + ':' + b.id); bottleCheck(); sfx('bottle');
  hintLevel[b.step] = Math.max(hintLevel[b.step] || 0, 2);
  open('Message in a bottle', m => m.append(P(`Washed ashore from ${from}:`, 'muted'), P(`“${STEPS[b.step][3]} ${STEPS[b.step][4]}”`, 'hint-text'),
    el('div', { className: 'row', style: 'justify-content:center' }, btn('Send thanks', () => { c.send('thank', b.id); close(); stage.mutter('Much obliged!'); }, 'btn gold', 'thank'), btn('Keep it quiet', () => close()))), { kind: 'bottle' });
}
function bottleFor(target) {
  const mask = solved(stage.state); if (!mask) return -1;
  const wants = (target ? [target] : [...crew.peers.values()]).map(p => p.net?.g ?? -1).filter(g => g >= 0 && mask & (1 << g));
  if (wants.length) return wants[0];
  if (stage.prefer >= 0 && mask & (1 << stage.prefer)) return stage.prefer;
  return 31 - Math.clz32(mask);
}
let bottleAt = -1e9;
function sendBottle(target) {
  const i = bottleFor(target);
  if (i < 0) return toast('Solve something first, then bottle the know-how.', 'info');
  if (performance.now() - bottleAt < COVE.bottleGapMs) return toast('The tide needs a moment before the next bottle.', 'info');
  bottleAt = performance.now(); report(); crew.send('bottle', i); sfx('splash', { vol: 0.5 }); close();
  toast('Your bottled hint rides the tide.', 'news'); stage.mutter('May it find some poor, stuck soul.');
}
function challenge(id) { report(); crew.send('invite', id); close(); toast(`Challenge sent to ${crew.name(id)}.`, 'news'); stage.mutter('En garde, you scurvy show-off!'); sfx('swish'); }
let emoteAt = 0;
function emote(i) { if (!crew || performance.now() - emoteAt < T.emoteGapMs) return; emoteAt = performance.now(); report(); if (crew.emote(i)) { close(); stage.mutter(EMOTES[i]); stage.audio.speak(EMOTES[i], 210); } }

function crewRow(p) {
  const pl = crew.world.players.find(q => q.id === p.seat) || { wins: 0, losses: 0, thanks: 0 }, d = duelOf(crew.world, p.seat), fighting = d && d.phase !== 'done';
  const invited = crew.world.invites.some(i => i.from === crew.me && i.to === p.seat);
  const av = el('span', { className: 'av', textContent: p.name.replace(/^(Calico|Barnacle|Salty|One-Boot|Dashing|Rum|Peg-Leg|Mildew|Bosun|Soggy) /, '')[0] }); av.style.background = coatColor(p.look);
  const bar = el('i'); bar.style.width = (p.net.p / 20) * 100 + '%';
  const b = btn(fighting ? 'Dueling' : invited ? 'Asked…' : 'Duel', () => challenge(p.seat), 'btn small gold'); b.disabled = fighting || invited || !stage.free; b.dataset.duel = p.seat;
  return el('li', {}, av, el('div', { className: 'who' }, el('b', { textContent: p.name }), el('small', { textContent: `${GEO[p.room].name} · ${pl.wins} won${pl.thanks ? ` · thanked ${pl.thanks}×` : ''}` }), !p.bot && el('div', { className: 'meter', title: 'Voyage progress' }, bar)), b);
}
function coveMenu() {
  open('The Cove', b => {
    const isLive = !!live?.online, n = live?.online ? live.others.length : 0;
    b.append(el('p', {}, el('span', { className: 'status' + (isLive ? ' live' : ''), textContent: isLive ? 'Live' : set.online ? 'Offline' : 'Sailing solo' }), ' ',
      isLive ? (n ? `${n} other ${n === 1 ? 'pirate is' : 'pirates are'} on the island with you.` : 'No other players just now. Anyone who sets sail will turn up here.') : set.online ? 'Live pirates are out of reach. Your own voyage carries on.' : 'Turn on live pirates in Settings to meet other players.'));
    if (!crew) return;
    const me = crew.mine;
    if (me) b.append(P(`Your record here: ${me.wins} won, ${me.losses} lost, thanked ${me.thanks}×.`, 'muted'));
    const list = [...crew.peers.values()];
    if (list.length) b.append(H3(crew.live ? 'Pirates in port' : 'Local rogues (computer)'), el('ul', { className: 'crew' }, ...list.map(crewRow)));
    b.append(H3('Lend a hand'));
    const i = bottleFor(), needy = list.find(p => p.net.g >= 0 && p.net.g === i);
    const sb = btn(needy ? `Bottle a hint for ${needy.name}` : 'Toss a hint in a bottle', () => sendBottle(), 'btn', 'send-bottle'); sb.disabled = i < 0;
    b.append(P(i < 0 ? 'Once you have solved a puzzle, you can float a hint to someone still stuck on it.' : 'Send a nudge about something you have already worked out. No spoilers outright.', 'muted'), sb);
    b.append(H3('Holler'), el('div', { className: 'emotes' }, ...EMOTES.map((t, k) => { const e = btn(t, () => emote(k), ''); e.disabled = !stage.free; return e; })));
  }, { kind: 'cove' });
}
function greet(p) {
  stage.ned.dir = p.x > stage.ned.x ? 1 : -1;
  open(p.name, b => {
    b.append(el('ul', { className: 'crew' }, crewRow(p)));
    const row = el('div', { className: 'row' }, btn('Ahoy!', () => emote(0)), btn('Nice hat!', () => emote(3)));
    if (bottleFor(p) >= 0) row.append(btn('Pass a hint', () => sendBottle(p)));
    b.append(row);
  }, { kind: 'greet' });
}
let crewKey = '';
function crewChanged() {
  const n = crew ? crew.peers.size : 0, isLive = !!live?.online;
  $('b-crew').classList.toggle('live', isLive);
  $('crew-count').textContent = crew?.live ? (body.classList.contains('tall') ? `${n + 1}` : `${n + 1} aboard`) : isLive ? 'Live' : 'Cove';
  Object.assign(body.dataset, { live: isLive, peers: live?.online ? live.peers.size : 0 });
  stage.peers = crew ? [...crew.peers.values()] : [];
  if (crew?.resuming && arena.open) return;
  if (crew?.world) {
    const d = duelOf(crew.world, crew.me);
    if (arena.open) arena.sync(d && d.id === arena.d.id ? d : crew.world.duels.find(q => q.id === arena.d.id));
    else if (d && d.phase !== 'done' && screen === 'play') enterArena(d);
  } else if (arena.open && !crew?.resuming) arena.sync(null);
  const inv = crew?.world?.invites.find(i => i.to === crew.me);
  const showInv = !!inv && !arena.open && screen === 'play';
  if (showInv && $('invite').hidden) { sfx('clash0', { vol: 0.6 }); }
  $('invite').hidden = !showInv;
  if (showInv) { $('invite-text').textContent = `⚔ ${crew.name(inv.from)} challenges you to an insult duel!`; $('invite').dataset.from = inv.from; $('inv-yes').disabled = !stage.free; $('inv-yes').title = stage.free ? '' : 'Finish what you are doing first'; }
  bottleCheck();
  if (modal?.kind === 'cove' || modal?.kind === 'greet') {
    const k = JSON.stringify([isLive, n, crew?.world?.players, crew?.world?.invites, crew?.world?.duels.map(d => d.phase === 'done'), [...(crew?.peers.values() || [])].map(p => p.room)]);
    if (k !== crewKey) { crewKey = k; if (modal.kind === 'cove') rebuild(); }
  }
}
function enterArena(d) {
  close(); select(null); stage.pending = null; stage.locked = true; stage.bubble = null;
  body.classList.add('arena'); body.dataset.arena = 'on';
  arena.show(crew, d);
}
const prevClose = arena.onClose; arena.onClose = () => { body.dataset.arena = ''; prevClose(); chooseCrew(); };
$('inv-yes').onclick = () => { if (stage.free && crew) { report(); crew.send('accept', +$('invite').dataset.from); } };
$('inv-no').onclick = () => { crew?.send('decline', +$('invite').dataset.from); $('invite').hidden = true; };

function report() {
  if (!crew || screen !== 'play') return;
  const n = stage.ned, s = stage.state;
  const a = n.moving ? 1 : stage.line?.who === 'ned' ? 2 : stage.duel ? 4 : Math.max(0, POSES.indexOf(n.pose));
  const pose = { r: ROOMS.indexOf(stage.room), x: clamp(Math.round(n.x), 0, 1600), y: clamp(Math.round(n.y), 0, 900), d: n.dir > 0 ? 1 : 0, a, p: S.progress(s), g: nextStep(s, stage.prefer), k: solved(s) };
  crew.report(pose); if (live && crew !== live) live.report(pose);
}

// ---------- flow ----------
function titleButtons() {
  const run = progress.data.run;
  $('continue').hidden = !run; $('play').textContent = run ? 'New voyage' : 'Set sail'; $('play').className = run ? 'btn' : 'btn gold big';
}
function toTitle() {
  if (screen === 'play' && !stage.busy) stage.save();
  close(); arena.d = null; $('arena').hidden = true; body.dataset.arena = ''; stage.locked = false;
  stage.load(S.fresh()); stage.mode = 'title'; stage.enter('docks', 560, 800); stage.fade = 1; stage.fadeTo = 0;
  incoming.clear(); held = null; lookMode = false; lastItems = ''; duelBar(null); $('ending').hidden = true; $('toasts').replaceChildren(); $('invite').hidden = true;
  for (const k in hintLevel) delete hintLevel[k];
  body.classList.remove('busy', 'cine', 'arena'); stage.fullBleed = false;
  setScreen('title'); progress.menu(); titleButtons(); syncCrew(); audio.music('title');
}
function play(run) {
  close(); $('ending').hidden = true; incoming.clear(); held = null; lookMode = false; lastItems = '';
  for (const k in hintLevel) delete hintLevel[k];
  body.dataset.runs = +(body.dataset.runs || 0) + 1; body.dataset.score = '';
  progress.start('renown-v1'); stage.fullBleed = false; body.classList.remove('cine');
  stage.load(run || S.fresh());
  setScreen('play'); bots = null; crew = null;
  stage.start(run || S.fresh());
  syncCrew(); refresh();
  if (run) { const i = nextStep(run); toast(`Welcome back. ${i >= 0 ? STEPS[i][3] : ''}`, 'goal'); }
}
$('play').onclick = () => {
  sfx('bell', { vol: 0.5 });
  if (!progress.data.run) return play(null);
  open('Start over?', b => b.append(P('Your current voyage will be replaced. Your best renown stays.'), el('div', { className: 'row' }, btn('Start over', () => play(null), 'btn gold', 'confirm-new'), btn('Keep my voyage', () => close()))), { kind: 'confirm' });
};
$('continue').onclick = () => { sfx('click'); if (progress.data.run) play(progress.data.run); };
$('t-help').onclick = help; $('t-settings').onclick = settings;

function finish() {
  const s = stage.state, { parts, total } = S.score(s), d = progress.data;
  progress.finish(total, norm({ best: Math.max(d.best, total), run: null, wins: Math.min(1e6, d.wins + 1) }));
  setScreen('end'); syncCrew(); duelBar(null);
  const rows = [['Daring deeds', parts.deeds], ['Sharp tongue', parts.wit], [`Lost doubloons (${S.coins(s)}/5)`, parts.coins], ['Steady nerve', parts.nerve], ['Own wits', parts.nous]];
  const dl = $('score'); dl.replaceChildren(...rows.flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: v })]));
  const tot = el('dd', { className: 'total', textContent: '0', id: 'final' }); dl.append(el('dt', { className: 'total', textContent: 'Renown' }), tot);
  const mins = Math.max(1, Math.round(s.secs / 60));
  $('rank').textContent = `${total >= 4600 ? 'Dread Legend of the Seven Seas' : total >= 4100 ? 'Terror of the High Seas' : total >= 3600 ? 'Respectable Scourge' : 'Promising Deckhand'} · ${mins} min`;
  $('ending').hidden = false; body.dataset.score = total;
  const t0 = performance.now(); let lastTick = 0;
  const roll = now => { const u = Math.min(1, (now - t0) / 1400); tot.textContent = Math.round(total * (1 - (1 - u) ** 3)); if (now - lastTick > 70 && u < 1) { lastTick = now; sfx('hover', { vol: 4, rate: 1 + u }); } if (u < 1 && screen === 'end') requestAnimationFrame(roll); else tot.textContent = total; };
  requestAnimationFrame(roll);
}
$('again').onclick = () => play(null);
$('to-title').onclick = toTitle;

$('b-goals').onclick = log; $('b-hint').onclick = hint; $('b-map').onclick = map; $('b-crew').onclick = coveMenu; $('b-menu').onclick = menu; $('b-bottle').onclick = openBottle;
$('bottle-img').src = iconURL('bottle');
$('b-look').onclick = () => { sfx('click'); lookMode = !lookMode; held = null; refresh(); };
const reveal = () => { if (stage.free) { stage.reveal = stage.reveal > 0 ? 0 : T.revealSec; sfx('magic', { vol: 0.25, rate: 1.4 }); } };
$('b-reveal').onclick = reveal;
$('skip').onclick = () => stage.skipScene();

// ---------- keyboard ----------
let kIdx = -1;
addEventListener('pointerdown', () => (keyNav = false), true);
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || FILM) return;
  const k = e.key, onBtn = e.target.closest?.('button, a, select, input');
  if (k === 'Tab' || k.startsWith('Arrow')) keyNav = true;
  if (document.querySelector('#labs-panel[open]')) return;
  if (k === 'm' || k === 'M') { if (e.target.tagName !== 'SELECT') { set.muted = !set.muted; applySettings(); if (screen === 'play') toast(set.muted ? 'Sound off' : 'Sound on'); } return; }
  if (modal) {
    if (k === 'Escape') { e.preventDefault(); close(); }
    else if (k === 'Tab') { const f = [...$('modal').querySelectorAll('button:not(:disabled), input:not(:disabled), select')]; const i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length]?.focus(); }
    return;
  }
  if (arena.open) { if (/^[1-9]$/.test(k)) arena.key1(k - 1); else if (k === 'Escape') arena.leave(); return; }
  if (screen !== 'play') return;
  if (!$('choices').hidden) {
    const list = [...$('choice-list').children], i = list.indexOf(document.activeElement);
    if (/^[1-9]$/.test(k)) { list[k - 1]?.click(); e.preventDefault(); }
    else if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); list[(i + (k === 'ArrowDown' ? 1 : i < 0 ? 0 : -1) + list.length) % list.length].focus(); }
    else if (k === 'Escape') { const bye = list.find(b => b.dataset.id === 'bye'); bye ? bye.click() : menu(); }
    return;
  }
  if (k === 'Escape') { if (held || lookMode) { lookMode = false; select(null); } else menu(); return; }
  if ((k === ' ' || k === 'Enter') && stage.busy) { if (onBtn && e.target.id !== 'skip' && k === 'Enter') return; e.preventDefault(); if (onBtn) e.target.blur(); stage.advance(); return; }
  if (k === '.') return stage.skipScene();
  const low = k.toLowerCase();
  if (k === ' ' && !onBtn) { e.preventDefault(); reveal(); }
  else if (low === 'l') $('b-look').click();
  else if (low === 'h') hint();
  else if (low === 'j') log();
  else if (low === 'c') coveMenu();
  else if (k === 'Tab' && !e.shiftKey && !onBtn && stage.free) { e.preventDefault(); map(); }
  else if (/^[1-9]$/.test(k)) { const i = S.inventory(stage.state)[k - 1]; if (i) useItem(i); }
  else if ((k === 'ArrowRight' || k === 'ArrowLeft') && stage.free) {
    e.preventDefault(); if (onBtn) e.target.blur();
    const spots = stage.spots().filter(s => !s.coin).sort((a, b) => a.box[0] - b.box[0]);
    const cur = spots.findIndex(s => s.id === stage.hover);
    kIdx = ((cur < 0 ? (k === 'ArrowRight' ? -1 : 0) : cur) + (k === 'ArrowRight' ? 1 : -1) + spots.length) % spots.length;
    const s = spots[kIdx]; stage.hover = s.id; sentence(s); $('sr').textContent = $('sentence-text').textContent;
    if (stage.pannable) { stage.cam.x = s.box[0] + s.box[2] / 2; stage.cam.free = 5; stage.clampCam(); }
  } else if ((k === 'Enter' || low === 'i') && stage.hover && stage.free && !onBtn) {
    e.preventDefault(); const id = stage.hover;
    if (held) { const item = held; select(null); stage.act({ a: 'use', item, spot: id }); }
    else stage.act({ a: low === 'i' || lookMode ? 'look' : 'act', spot: id });
  }
});

// ---------- loop ----------
let last = performance.now(), slow = 0, wasBusy = null, skipT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000), dt = Math.min(0.05, raw); last = now;
  // Slow devices trade a little sharpness for a steady frame rate.
  if (!modal && raw < 0.25 && (pace.n++, (pace.t += raw) > 3)) {
    if (pace.t / pace.n > 1 / 28 && quality > 0.6 && cv.width * cv.height > 7e5) { quality -= 0.2; stage.keepBg = true; layout(); stage.keepBg = false; }
    pace.n = pace.t = 0;
  }
  if (QUICK) hurry(dt); else tick(dt);
}
function hurry(dt) {
  for (const a of Object.values(stage.actors)) if (a.moving) { a.x = a.tx; a.y = a.ty; }
  for (const w of stage.waits) if (!w.fn) w.t = 0;
  if (stage.line) stage.line.t = Math.max(stage.line.t, 0.2);
  if (stage.cardT) stage.cardT.t = stage.cardT.dur;
  if (stage.cine) stage.cine.t = stage.cine.dur;
  stage.fade = stage.fadeTo; stage.stop = 0;
  tick(Math.max(dt, 0.1));
  const out = {};
  if (screen === 'play' && stage.free && !stage.pending) for (const s of stage.spots()) {
    const [x, y, w, h] = s.box;
    for (const [u, v] of [[0.5, 0.5], [0.5, 0.3], [0.5, 0.7], [0.3, 0.5], [0.7, 0.5], [0.2, 0.8], [0.8, 0.8], [0.5, 0.9]]) {
      const [px, py] = stage.toScreen(x + w * u, y + h * v).map(Math.round);
      if (document.elementFromPoint(px, py) === cv && spotAt(px, py)?.id === s.id) { out[s.id] = [px, py]; break; }
    }
  }
  const d = stage.duel;
  Object.assign(body.dataset, { spots: JSON.stringify(out), answer: d && stage.choosing ? (d.turn === 'foe' ? d.pending : [...$('choice-list').children].map(b => +b.dataset.id).find(i => i >= 100 || !d.foe.knows.includes(i)) ?? $('choice-list').firstChild.dataset.id) : '', flags: S.FLAGS.filter(f => S.has(stage.state, f)).join(' ') });
}
const pace = { n: 0, t: 0 };
function tick(dt) {
  if (stage.reveal > 0) stage.reveal = Math.max(0, stage.reveal - dt);
  crew?.update(dt);
  if (arena.open) { arena.frame(dt); report(); return; }
  if (!modal || screen !== 'play') stage.update(dt);
  if (screen === 'play') {
    const busy = stage.busy;
    if (busy !== wasBusy) {
      wasBusy = busy; body.classList.toggle('busy', busy); body.dataset.busy = busy; skipT = 0;
      if (busy) { stage.hover = null; cv.classList.remove('hot'); } else { for (const i of incoming) if (!stage.flyers.some(f => f.item === i)) incoming.delete(i); refresh(); }
      if (!$('invite').hidden) $('inv-yes').disabled = busy;
    }
    skipT += dt;
    const canSkip = busy && !stage.choosing && !stage.duel && !stage.cine && !stage.beam && !!stage.skippable && skipT > 0.6;
    if ($('skip').hidden === canSkip) $('skip').hidden = !canSkip;
    const cine = !!stage.cine || !!stage.dawn, bleed = cine && !body.classList.contains('tall');
    body.classList.toggle('cine', cine);
    if (bleed !== !!stage.fullBleed) { stage.fullBleed = bleed; layout(); }
    body.dataset.line = stage.line ? stage.line.who : '';
    if (stage.ui.dockSpeech) { const b = !stage.line && stage.bubble; const key = b ? b.text : stage.line ? 'l' : ''; if (key !== dockKey) { dockKey = key; if (b) dock(b.who, b.text); else if (!key) dock(null); } }
    if ((slow -= dt) <= 0) { slow = 0.2; report(); }
  } else if (!$('skip').hidden) $('skip').hidden = true;
  if (screen !== 'play') wasBusy = null;
  if (modal && screen === 'play' && drawn === stage.t) return;
  drawn = stage.t; stage.draw();
}
let drawn = -1;
let dockKey = '';

addEventListener('resize', () => { layout(); drawn = -1; if (screen === 'play') { fitItems(); crewChanged(); } });
lifecycle(() => {
  press = null; drag = null; $('drag').hidden = true;
  if (screen === 'play' && !stage.busy) stage.save();
  // A glance at another tab shouldn't forfeit a duel or spend a join; a long absence should.
  clearTimeout(awayTimer); awayTimer = setTimeout(() => { away = true; syncCrew(); }, T.awayGraceMs);
}, () => { last = performance.now(); clearTimeout(awayTimer); away = false; syncCrew(); });
addEventListener('pagehide', () => { if (live?.want) live.stop(); });

// ---------- boot ----------
async function boot() {
  const fonts = Promise.all(['800 20px Eczar', '700 20px "Alegreya Sans"', '500 20px "Alegreya Sans"'].map(f => document.fonts.load(f))).catch(() => {});
  await Promise.race([fonts, new Promise(r => setTimeout(r, 2500))]);
  if (FILM) { const { film } = await import('./film.js'); body.classList.add('film'); return film({ stage, audio, setScreen, tick, layout, select, refresh, toast, setCrew: c => { crew = c; stage.peers = [...c.peers.values()]; }, set, arena, ui: { showChoices, useItem, sentence, enterArena } }); }
  toTitle(); stage.fade = 1;
  requestAnimationFrame(t => { last = t; frame(t); });
  // Warm the neighbouring backdrops while the title idles.
  const idle = window.requestIdleCallback || (f => setTimeout(f, 200));
  ['tavern', 'shop'].forEach((r, i) => setTimeout(() => idle(() => stage.bg(r)), 600 + i * 500));
  if (!QUICK) progress.mount({ hosts: [$('labs-host'), $('labs-host-2')], boards: { 'renown-v1': 'Most renown' }, describe: records.describe,
    apply: () => { if (screen === 'title') titleButtons(); },
    ready(client) { live = new LiveCrew(client).on(handlers); syncCrew(); } });
  if (params.has('debug')) window.__isle = { stage, S, set, arena, get crew() { return crew; }, get live() { return live; }, get studio() { return studio; }, play, report, spotAt };
}
boot();
