// Keyboard, gamepad and touch, merged into one intent per local player.
import { V, FEEL } from '../core/tuning.js';

export const ACTIONS = ['up', 'right', 'down', 'left', 'bomb', 'act'];
export const DEFAULT_KEYS = [
  { up: ['ArrowUp', 'KeyW'], right: ['ArrowRight', 'KeyD'], down: ['ArrowDown', 'KeyS'], left: ['ArrowLeft', 'KeyA'], bomb: ['Space', 'KeyJ'], act: ['Enter', 'KeyE', 'ShiftLeft', 'KeyK'] },
  { up: ['KeyW'], right: ['KeyD'], down: ['KeyS'], left: ['KeyA'], bomb: ['Space', 'KeyF'], act: ['KeyG', 'ShiftLeft'] },
];
// With two people on one keyboard, player one keeps the arrows.
export const SPLIT_KEYS = { up: ['ArrowUp'], right: ['ArrowRight'], down: ['ArrowDown'], left: ['ArrowLeft'], bomb: ['Enter', 'Slash', 'Numpad0'], act: ['ShiftRight', 'Period', 'Numpad1'] };

export const keyName = code => ({ ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'Space', Enter: 'Enter', ShiftLeft: 'L-Shift', ShiftRight: 'R-Shift', ControlLeft: 'L-Ctrl', ControlRight: 'R-Ctrl', Slash: '/', Period: '.' }[code] ?? code.replace(/^Key|^Digit/, ''));

// Some virtual and synthetic keyboards only fill in keyCode.
const LEGACY = { 32: 'Space', 13: 'Enter', 27: 'Escape', 16: 'ShiftLeft', 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown' };
export const codeOf = e => e.code || LEGACY[e.keyCode] || (e.keyCode >= 65 && e.keyCode <= 90 ? 'Key' + String.fromCharCode(e.keyCode) : e.keyCode >= 48 && e.keyCode <= 57 ? 'Digit' + (e.keyCode - 48) : '');

function pad() {
  return { held: [], bomb: false, act: false, hold: false, src: { key: [], touch: [], pad: [] }, holds: { key: false, touch: false, pad: false } };
}

export function createInput({ onPause, onMute, active }) {
  const pads = [pad(), pad()];
  const inp = { pads, keys: DEFAULT_KEYS, split: false, enabled: true, lastDevice: 'key' };

  function setDir(p, src, d, on) {
    const list = p.src[src];
    const i = list.indexOf(d);
    if (on && i < 0) list.push(d);
    if (!on && i >= 0) list.splice(i, 1);
    const j = p.held.indexOf(d);
    if (on) { if (j >= 0) p.held.splice(j, 1); p.held.push(d); }
    else if (j >= 0 && !Object.values(p.src).some(l => l.includes(d))) p.held.splice(j, 1);
  }
  function press(p, src, a, on) {
    if (a === 'bomb') {
      if (on && !p.holds[src]) p.bomb = true;
      p.holds[src] = on;
      p.hold = p.holds.key || p.holds.touch || p.holds.pad;
    } else if (on) p.act = true;
  }
  const mapFor = i => (inp.split ? (i === 0 ? SPLIT_KEYS : inp.keys[1]) : i === 0 ? inp.keys[0] : null);

  function lookup(code) {
    for (let i = 0; i < 2; i++) {
      const m = mapFor(i); if (!m) continue;
      for (let a = 0; a < ACTIONS.length; a++) if (m[ACTIONS[a]]?.includes(code)) return [pads[i], a];
    }
    return null;
  }
  addEventListener('keydown', e => {
    const code = codeOf(e);
    if (e.target.closest?.('input, textarea, select') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!inp.enabled) return;
    if (code === 'KeyM' && !lookup('KeyM')) { onMute(); return; }
    if (!active()) return;
    if (code === 'Escape' || code === 'KeyP') { e.preventDefault(); if (!e.repeat) onPause(); return; }
    const hit = lookup(code);
    if (!hit) return;
    e.preventDefault();
    inp.lastDevice = 'key';
    if (e.repeat) return;
    const [p, a] = hit;
    if (a < 4) setDir(p, 'key', a, true); else press(p, 'key', ACTIONS[a], true);
  });
  addEventListener('keyup', e => {
    const code = codeOf(e);
    const hit = lookup(code);
    if (!hit) return;
    if (active()) e.preventDefault();
    const [p, a] = hit;
    if (a < 4) setDir(p, 'key', a, false); else press(p, 'key', ACTIONS[a], false);
  });
  inp.clear = () => { for (let i = 0; i < 2; i++) Object.assign(pads[i], pad()); resetStick(); };
  addEventListener('blur', () => inp.clear());

  // Read intent: newest direction first, plus the one held before it.
  inp.read = (i, out) => {
    const p = pads[i], h = p.held;
    if (FEEL.newestDirectionWins) { out.dir = h.length ? h[h.length - 1] : -1; out.alt = h.length > 1 ? h[h.length - 2] : -1; }
    else { out.dir = h.length ? h[0] : -1; out.alt = -1; }
    if (p.bomb) out.bomb = true;
    if (p.act) out.act = true;
    out.hold = p.hold;
    p.bomb = p.act = false;
    return out;
  };

  // ---- analog → digital with hysteresis, shared by stick and gamepad
  function stickDirs(x, y, prev) {
    const mag = Math.hypot(x, y);
    if (mag < V.stickDeadZone) return [];
    const ax = Math.abs(x) / mag, ay = Math.abs(y) / mag;
    const h = x > 0 ? 1 : 3, v = y > 0 ? 2 : 0;
    let primary = ax > ay ? h : v;
    // Stay on the current axis near the diagonal.
    if (prev.length && (prev[0] === h || prev[0] === v) && Math.abs(ax - ay) < V.stickHysteresis * 1.5) primary = prev[0];
    const other = primary === h ? v : h;
    const minor = Math.min(ax, ay);
    return minor > 0.42 ? [primary, other] : [primary];
  }
  function applyStick(p, src, dirs) {
    for (const d of p.src[src].slice()) if (!dirs.includes(d)) setDir(p, src, d, false);
    // secondary first so the primary is newest
    if (dirs[1] !== undefined && !p.src[src].includes(dirs[1])) { setDir(p, src, dirs[1], true); if (p.src[src].includes(dirs[0])) setDir(p, src, dirs[0], true); }
    if (dirs[0] !== undefined && (!p.src[src].includes(dirs[0]) || p.held[p.held.length - 1] !== dirs[0])) setDir(p, src, dirs[0], true);
  }

  // ---- touch
  let stick = null, stickEl, knob, zone, cur = [];
  function resetStick() {
    stick = null; cur = [];
    if (knob) knob.style.transform = '';
    stickEl?.classList.remove('on');
    if (stickEl) { stickEl.style.left = ''; stickEl.style.top = ''; }
  }
  inp.bindTouch = (root) => {
    zone = root.querySelector('#stickZone'); stickEl = root.querySelector('#stick'); knob = root.querySelector('#knob');
    const p = pads[0];
    const move = e => {
      let dx = e.clientX - stick.x, dy = e.clientY - stick.y;
      const R = stick.r, len = Math.hypot(dx, dy);
      if (len > R * 1.6) { // drag the base along so reversing is quick
        const pull = len - R * 1.6; stick.x += dx / len * pull; stick.y += dy / len * pull;
        dx = e.clientX - stick.x; dy = e.clientY - stick.y; place();
      }
      const l = Math.min(1, R / (Math.hypot(dx, dy) || 1));
      knob.style.transform = `translate(${dx * l}px, ${dy * l}px)`;
      cur = stickDirs(dx / R, dy / R, cur);
      applyStick(p, 'touch', cur);
    };
    const place = () => { const b = zone.getBoundingClientRect(); stickEl.style.left = `${stick.x - b.left}px`; stickEl.style.top = `${stick.y - b.top}px`; };
    zone.addEventListener('pointerdown', e => {
      if (stick) return;
      e.preventDefault(); inp.lastDevice = 'touch';
      zone.setPointerCapture?.(e.pointerId);
      const b = stickEl.getBoundingClientRect(), r = b.width / 2;
      const bx = b.left + r, by = b.top + r;
      // Touching the drawn pad uses it as a d-pad; elsewhere the stick jumps to the thumb.
      const onPad = Math.hypot(e.clientX - bx, e.clientY - by) < r * 1.1;
      stick = { id: e.pointerId, x: onPad ? bx : e.clientX, y: onPad ? by : e.clientY, r: r * 0.8 };
      stickEl.classList.add('on'); place(); move(e);
    });
    zone.addEventListener('pointermove', e => { if (stick && e.pointerId === stick.id) move(e); });
    const end = e => { if (stick && e.pointerId === stick.id) { applyStick(p, 'touch', []); resetStick(); } };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, end);
    for (const [id, a] of [['#btnBomb', 'bomb'], ['#btnAct', 'act']]) {
      const el = root.querySelector(id); let pid = null;
      el.addEventListener('pointerdown', e => { e.preventDefault(); inp.lastDevice = 'touch'; pid = e.pointerId; el.setPointerCapture?.(pid); el.classList.add('on'); press(p, 'touch', a, true); });
      const up = e => { if (e.pointerId !== pid) return; pid = null; el.classList.remove('on'); press(p, 'touch', a, false); };
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, up);
    }
  };

  // ---- gamepads
  const prevBtn = [{}, {}], padDirs = [[], []];
  inp.poll = (menuNav) => {
    const list = navigator.getGamepads ? [...navigator.getGamepads()].filter(g => g && g.connected) : [];
    list.slice(0, 2).forEach((g, gi) => {
      const i = inp.split ? gi : 0;
      if (!inp.split && gi > 0) return;
      const p = pads[i], b = n => !!g.buttons[n]?.pressed, was = prevBtn[gi];
      const edge = n => b(n) && !was[n];
      let dirs = [];
      const dp = [12, 15, 13, 14].map((n, d) => (b(n) ? d : -1)).filter(d => d >= 0);
      if (dp.length) {
        const old = padDirs[gi], rank = d => (old.includes(d) ? 1 + old.indexOf(d) : 0);
        dirs = dp.sort((m, n) => rank(m) - rank(n)).slice(0, 2); // newest first
      } else dirs = stickDirs(g.axes[0] ?? 0, g.axes[1] ?? 0, padDirs[gi]);
      if (active()) {
        applyStick(p, 'pad', dirs);
        const bombOn = b(0) || b(5), actOn = b(1) || b(2) || b(7);
        if (bombOn !== !!was.bomb) press(p, 'pad', 'bomb', bombOn);
        if (actOn && !was.act) press(p, 'pad', 'act', true);
        was.bomb = bombOn; was.act = actOn;
        if (edge(9)) onPause();
      } else {
        was.bomb = b(0) || b(5); was.act = b(1) || b(2) || b(7);
        if (dirs[0] !== undefined && dirs[0] !== padDirs[gi][0]) menuNav?.(ACTIONS[dirs[0]]);
        if (edge(0)) menuNav?.('ok');
        if (edge(1) || edge(9)) menuNav?.('back');
      }
      if (dirs.length || b(0)) inp.lastDevice = 'pad';
      padDirs[gi] = dirs;
      for (const n of [0, 1, 9]) was[n] = b(n);
    });
  };
  return inp;
}
