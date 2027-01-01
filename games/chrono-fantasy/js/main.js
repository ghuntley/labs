// Boot, persistence and input.
import { CAPTURE as capture } from './seed.js';
import { createProgress, lifecycle, storage, read } from '../../progress.js';
import { Game } from './game.js';
import { Sound } from './audio.js';
import { loadFont } from './font.js';
import { $, ui } from './ui.js';
import { T } from './tuning.js';
import { newGame, validSave, level } from './state.js';
import { chapterOf } from './story.js';
import { stick } from './nav.js';

const q = new URLSearchParams(location.search);

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;
const OPTS = 'chrono-fantasy.settings-v1';
const defaults = { music: 0.8, sfx: 0.8, muted: false, wait: T.waitModeDefault, speed: 1, timing: true, assist: false, shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, quality: 1, text: 1, guide: true, run: false, online: true, open: false };
const opts = { ...defaults, auto: false };
if (!capture) { const saved = read(OPTS); if (saved && typeof saved === 'object') for (const k in defaults) if (typeof saved[k] === typeof defaults[k]) opts[k] = typeof saved[k] === 'number' ? Math.min(k === 'text' ? 9 : k === 'speed' ? 2 : 1, Math.max(k === 'text' || k === 'speed' ? 1 : 0, saved[k])) : saved[k]; }

const blank = newGame();
// ?demo=1 runs the clock four times faster, for automated playtests.
const pace = !capture && q.has('demo') ? 4 : 1;
const progress = capture ? null : createProgress('chrono-fantasy', { initial: blank, valid: validSave, legacy: () => null });
const describe = d => `${chapterOf(d.stage)[0]}: ${chapterOf(d.stage)[1]} · Level ${level(d)} · ${Math.floor(d.secs / 60)} min`;
let game;
const store = {
  load: () => (progress && progress.data !== blank && (progress.data.x || progress.data.stage) ? progress.data : null),
  save: d => { if (validSave(d)) progress?.checkpoint(d); else console.error('invalid save'); },
  saveOpts: o => { if (!capture) storage.set(OPTS, JSON.stringify(Object.fromEntries(Object.keys(defaults).map(k => [k, o[k]])))); },
  hold: () => progress?.hold(), menu: () => progress?.menu(), start: b => progress?.start(b), finish: s => progress?.finish(s),
};
const sound = capture ? { music(n) { if (n !== this.m) { this.m = n; this.log?.({ music: n }); } }, sfx(n, o) { this.log?.({ sfx: n, vol: o?.vol ?? 1 }); }, apply() {} } : new Sound(opts);

await Promise.race([loadFont(), new Promise(r => setTimeout(r, 1500))]);
game = new Game({ opts, sound, store, capture });
const setTouch = on => { ui.touch = on; document.body.classList.toggle('touch', on); };
setTouch(coarse && !capture);
game.resize();
addEventListener('resize', () => game.resize());
const inv = /^([a-f0-9]{8})\.(\d{1,6})$/.exec(q.get('join') ?? '');
if (inv) game.invite = [inv[1], +inv[2]];

// ---------------------------------------------------------------- keyboard
const held = new Set();
const MOVE = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const KEYS = { Enter: 'ok', NumpadEnter: 'ok', Space: 'ok', KeyE: 'ok', KeyZ: 'ok', KeyJ: 'ok', Escape: 'back', Backspace: 'back', KeyX: 'back', KeyQ: 'back', KeyK: 'back', KeyM: 'menu', KeyC: 'menu', Tab: 'next', KeyF: 'auto', KeyR: 'speed', KeyG: 'go', KeyT: 'live', KeyP: 'menu' };
const NAV = { '0,-1': 'up', '0,1': 'down', '-1,0': 'left', '1,0': 'right' };
let repeat = null;
const inField = () => game.mode === 'field' && !game.panels.open;
const typing = e => e.composedPath().some(n => n.matches?.('input:not([type=range]), textarea, select, #labs-panel'));

addEventListener('keydown', e => {
  if (capture || typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
  const code = e.code || ({ Enter: 'Enter', ' ': 'Space', Escape: 'Escape', ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight' })[e.key] || (/^[a-z]$/i.test(e.key) ? 'Key' + e.key.toUpperCase() : e.key);
  if (document.activeElement?.classList?.contains('labs-open') && (code === 'Enter' || code === 'Space')) return;
  const mv = MOVE[code];
  if (code.startsWith('Shift')) { held.add(code); return; }
  if (mv) {
    e.preventDefault();
    if (e.repeat) return;
    held.add(code);
    if (!inField()) { const k = NAV[mv.join()]; game.key(k, code); repeat = { code, k, t: T.repeatDelayMs / 1000 }; }
    return;
  }
  if (inField() && /^Digit[1-8]$/.test(code)) { game.emote(+code[5] - 1); return; }
  if (inField() && code === 'KeyY' && !$('invite').hidden) { $('accept-link')?.click(); return; }
  let k = KEYS[code];
  if (!k) return;
  if (code === 'Tab' && !game.arena && !game.panels.open) return;
  e.preventDefault();
  if (e.repeat) return;
  if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
  if (game.panels.open && (code === 'KeyQ' || code === 'KeyE')) { if (game.panels.top.el.id === 'menu') { game.key(code === 'KeyQ' ? 'tabL' : 'tabR'); return; } }
  if (game.panels.open && code === 'Tab') { game.key(e.shiftKey ? 'tabL' : 'tabR'); return; }
  if (inField() && code === 'Escape') k = 'menu';
  if (inField() && (code === 'KeyX' || code === 'Backspace' || code === 'KeyQ' || code === 'KeyK')) return;
  if (game.arena && !game.panels.open && code === 'Escape') k = game.arena.menu && game.arena.menu.page !== 'root' ? 'back' : 'menu';
  if (game.arena && !game.panels.open && code === 'KeyC') return;
  game.key(k, code);
});
addEventListener('keyup', e => { held.delete(e.code); if (!e.code) held.clear(); if (repeat?.code === e.code) repeat = null; });
addEventListener('blur', () => clearInput());
function clearInput() { held.clear(); repeat = null; endStick(); game.input.x = game.input.y = 0; }

// ---------------------------------------------------------------- pointer & touch
const cv = $('game'), pad = $('stick'), knob = $('knob');
let drag = null;
function endStick() { drag = null; pad.classList.remove('on'); pad.style.cssText = ''; knob.style.transform = ''; }
cv.addEventListener('pointerdown', e => {
  if (capture) return;
  if (e.pointerType === 'touch' && !ui.touch) setTouch(true);
  if (e.pointerType === 'mouse' && e.button !== 0) { if (e.button === 2 && game.arena) game.key('back'); return; }
  if (e.pointerType !== 'mouse' && inField() && !drag) {
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, on: false, t: performance.now() };
    try { cv.setPointerCapture(e.pointerId); } catch { }
    return;
  }
  if (game.arena && game.arena.cur?.win && !game.arena.cur.win.used && game.arena.menu?.page !== 'target') { game.tap(e.clientX, e.clientY); return; }
  game.tap(e.clientX, e.clientY);
});
cv.addEventListener('pointermove', e => {
  if (drag && e.pointerId === drag.id) {
    drag.dx = e.clientX - drag.x; drag.dy = e.clientY - drag.y;
    const d = Math.hypot(drag.dx, drag.dy);
    if (!drag.on && d > 10) { drag.on = true; pad.classList.add('on'); pad.style.left = drag.x - 60 + 'px'; pad.style.top = drag.y - 60 + 'px'; pad.style.bottom = 'auto'; }
    if (drag.on) { const R = T.stickRadiusPx, k = Math.min(1, R / d); knob.style.transform = `translate(${drag.dx * k}px,${drag.dy * k}px)`; }
  } else if (e.pointerType === 'mouse' && game.arena) game.arena.hover(...game.toWorld(e.clientX, e.clientY));
});
const up = e => { if (!drag || e.pointerId !== drag.id) return; const d = drag; endStick(); if (!d.on && e.type === 'pointerup') game.tap(d.x, d.y); };
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(t, up);
const act = $('btn-act');
act.addEventListener('pointerdown', e => { e.preventDefault(); if (inField()) game.key('ok'); });
act.addEventListener('click', e => { if (e.detail === 0 && inField()) game.key('ok'); });

function poll(dt) {
  let x = 0, y = 0, run = held.has('ShiftLeft') || held.has('ShiftRight');
  for (const c of held) { const m = MOVE[c]; if (m) { x += m[0]; y += m[1]; } }
  const l = Math.hypot(x, y); if (l) { x /= l; y /= l; }
  if (drag?.on) { const [sx, sy, m] = stick(drag.dx, drag.dy); x = sx; y = sy; run = m > 0.92; if (run) { const n = Math.hypot(x, y) || 1; x /= n; y /= n; } }
  // gamepad
  const gp = navigator.getGamepads?.()[0];
  if (gp?.connected) {
    const b = i => !!gp.buttons[i]?.pressed;
    let gx = gp.axes[0] ?? 0, gy = gp.axes[1] ?? 0;
    if (b(14)) gx = -1; if (b(15)) gx = 1; if (b(12)) gy = -1; if (b(13)) gy = 1;
    const [sx, sy] = stick(gx * 50, gy * 50, 50);
    if (sx || sy) { x = sx; y = sy; run = run || b(1) || b(7); }
    const now = { ok: b(0), back: b(1), menu: b(9), next: b(5), auto: b(3), up: gy < -0.5, down: gy > 0.5, left: gx < -0.5, right: gx > 0.5 };
    for (const k in now) if (now[k] && !poll.gp?.[k]) { if (inField() && ['up', 'down', 'left', 'right', 'back'].includes(k)) continue; game.key(k, k === 'ok' ? 'Space' : ''); }
    poll.gp = now;
  }
  if (drag && !inField()) endStick();
  game.input.x = x; game.input.y = y; game.input.run = run;
  if (repeat) { repeat.t -= dt; if (repeat.t <= 0) { repeat.t = T.repeatEveryMs / 1000 * 1.4; if (!inField()) game.key(repeat.k, repeat.code); } }
}

// ---------------------------------------------------------------- loop
$('loading').remove();
if (capture) {
  const { install } = await import('./capture.js');
  install(game, sound);
} else {
  game.toTitle();
  let last = performance.now(), slow = 0, frames = 0;
  const loop = now => {
    requestAnimationFrame(loop);
    const raw = (now - last) / 1000; last = now;
    const dt = Math.min(Math.max(raw, 0), T.maxCatchUpSteps / T.stepHz);
    poll(dt);
    if (pace > 1) { for (let i = 1; i < pace; i++) { game.skipDraw = true; game.frame(dt); } game.skipDraw = false; }
    game.frame(dt);
    // step quality down once if this device is struggling
    if (opts.quality && pace === 1 && !loop.checked && game.mode === 'field' && raw < 0.5) { frames++; if (raw > 1 / 28) slow++; if (frames > 240) { loop.checked = true; if (slow > 150) { opts.quality = 0; game.applyOpts(); } } }
  };
  requestAnimationFrame(loop);
  lifecycle(() => {
    clearInput(); if (game.s) game.save();
    // Free the seat when away, unless allies are counting on a quick return (the hub holds it for 30 s).
    if (game.net.want && !game.net.mates.length && !game.remote) { game.net.stop(); game.away = true; }
    if (game.arena && !game.arena.src.remote && game.arena.phase === 'fight' && !game.panels.open && !game.autoplay) game.pauseBattle();
  }, () => { last = performance.now(); clearInput(); if (game.away && !document.hidden) { game.away = false; game.syncNet(); } });
  progress.mount({ hosts: [$('labs-host')], boards: { 'raid-v1': 'Echo Raid score' }, describe, apply: () => game.drawTitle(), ready: client => game.net.attach(client) });
  window.__aeon = game;
}
