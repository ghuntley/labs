// Keyboard, touch, mouse and gamepad, translated into engine verbs.
import { T } from './tuning.js';

export const ACTIONS = [['s0', 'G string'], ['s1', 'D string'], ['s2', 'A string'], ['s3', 'E string'], ['bowL', 'Bow left (up-bow)'], ['bowR', 'Bow right (down-bow)'], ['vib', 'Vibrato'], ['cresc', 'Crescendo']];
export const LAYOUTS = {
  quick: { s0: 'KeyD', s1: 'KeyF', s2: 'KeyJ', s3: 'KeyK', bowL: 'ArrowLeft', bowR: 'ArrowRight', vib: 'Space', cresc: 'Enter' },
  maestro: { s0: 'KeyA', s1: 'KeyS', s2: 'KeyD', s3: 'KeyF', bowL: 'KeyJ', bowR: 'KeyK', vib: 'Space', cresc: 'KeyL' },
};
// Always-on alternates, unless the player has bound the key elsewhere.
const ALT = {
  quick: { ShiftLeft: 'vib', ShiftRight: 'vib', KeyE: 'cresc', NumpadEnter: 'cresc', ArrowUp: 'cresc' },
  maestro: { ArrowLeft: 'bowL', ArrowRight: 'bowR', ArrowDown: 'bowR', ArrowUp: 'bowL', Enter: 'cresc', NumpadEnter: 'cresc', ShiftLeft: 'vib', Semicolon: 'cresc' },
};
export function keyName(code) {
  if (!code) return '—';
  const M = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'Shift', ShiftRight: 'R Shift', ControlLeft: 'Ctrl', ControlRight: 'R Ctrl', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`', Space: 'Space', Enter: 'Enter' };
  return M[code] || code.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ');
}

export class Input {
  // target: { now(stamp) -> song time | null, press, release, bow, vibrato, crescendo }
  constructor(surface, view) {
    this.surface = surface; this.view = view; this.target = null; this.enabled = false;
    this.held = new Map(); this.ptrs = new Map(); this.vibKeys = new Set(); this.padPrev = [];
    this.setLayout('quick');
    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
    surface.addEventListener('pointerdown', e => this.pdown(e));
    surface.addEventListener('pointermove', e => this.pmove(e));
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) surface.addEventListener(t, e => this.pup(e));
  }
  setLayout(name, custom) {
    this.layout = name; this.keys = { ...LAYOUTS[name], ...(custom || {}) };
    this.map = new Map(Object.entries(ALT[name]));
    for (const [a, c] of Object.entries(this.keys)) this.map.set(c, a);
    this.labels = Object.fromEntries(Object.entries(this.keys).map(([a, c]) => [a, keyName(c)]));
  }
  time(e) { return this.target ? this.target.now(e ? e.timeStamp : performance.now()) : null; }

  act(src, a, down, t) {
    const g = this.target; if (!g) return;
    if (a[0] === 's' && a.length === 2) {
      const l = +a[1];
      if (down) { if (this.held.has(src)) return; this.held.set(src, l); g.press(l, t); }
      else if (this.held.has(src)) { const h = this.held.get(src); this.held.delete(src); g.release(h, t); }
    } else if (a === 'vib') {
      if (down) this.vibKeys.add(src); else this.vibKeys.delete(src);
      g.vibrato(this.vibKeys.size > 0 || this.wiggling, t);
    } else if (down) {
      if (a === 'bowL') g.bow(-1, t); else if (a === 'bowR') g.bow(1, t); else if (a === 'cresc') g.crescendo(t);
    }
  }
  key(e, down) {
    if (!this.enabled) return;
    if (e.ctrlKey || e.metaKey || e.altKey) { if (!down) this.act(e.code, this.map.get(e.code) || '', false, this.time(e) ?? 0); return; }
    const a = this.map.get(e.code); if (!a) return;
    if (e.composedPath?.().some(n => n.matches?.('dialog, input, select, textarea'))) return;
    e.preventDefault();
    if (down && e.repeat) return;
    const t = this.time(e); if (t === null) return;
    this.onDevice?.('keys');
    this.act(e.code, a, down, t);
  }
  clear() {
    const g = this.target, t = g ? (g.now(performance.now()) ?? 0) : 0;
    if (g) { for (const l of this.held.values()) g.release(l, t); g.vibrato(false, t); }
    this.held.clear(); this.ptrs.clear(); this.vibKeys.clear(); this.wiggling = false;
  }

  // ---- pointers
  pickLane(x, y, t) {
    const hw = this.view.hw, f = hw.laneAt(x, Math.min(Math.max(y, hw.hitY - hw.laneW * 2), hw.hitY + 10));
    let l = Math.max(0, Math.min(3, Math.floor(f)));
    // A touch near a boundary goes to the neighbour that is actually due.
    const eng = this.target.engine, frac = f - Math.floor(f);
    if (eng && f > 0 && f < 4) {
      const nb = frac < T.laneSlopRatio ? l - 1 : frac > 1 - T.laneSlopRatio ? l + 1 : -1;
      if (nb >= 0 && nb < 4) { const due = k => eng.find(t, n => n.kind !== 'open' && (n.lane === k || n.lane2 === k)); const a = due(l), b = due(nb); if (b && (!a || b.t < a.t - 0.05)) l = nb; }
    }
    return { l, f };
  }
  pdown(e) {
    if (!this.enabled || !this.target) return;
    const t = this.time(e); if (t === null) return;
    e.preventDefault();
    if (e.pointerType === 'touch') this.onDevice?.('touch');
    try { this.surface.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
    const x = e.clientX, y = e.clientY, v = this.view, id = 'p' + e.pointerId, eng = this.target.engine;
    const P = { id, x, y, x0: x, y0: y, kind: 'lane', wx: x, wdir: 0 };
    this.ptrs.set(e.pointerId, P);
    const mb = v.meterBox, vb = v.vibBox, pads = v.pads;
    if (mb && eng?.ready && x > mb.x - 10 && x < mb.x + mb.w + 10 && y > mb.y && y < mb.y + mb.h) { P.kind = 'btn'; this.act(id, 'cresc', true, t); return; }
    if (vb && Math.hypot(x - vb.x, y - vb.y) < vb.r * 1.35) { P.kind = 'vib'; this.act(id, 'vib', true, t); return; }
    if (pads && x >= pads.x0 && y >= pads.y) { P.kind = 'bow'; P.dir = x < pads.split ? -1 : 1; this.act(id, P.dir < 0 ? 'bowL' : 'bowR', true, t); return; }
    if (e.pointerType === 'mouse' && eng && !eng.auto) { P.kind = 'bow'; this.act(id, e.button === 2 ? 'bowR' : (this.mouseDir = -(this.mouseDir || 1)) < 0 ? 'bowL' : 'bowR', true, t); return; }
    const { l } = this.pickLane(x, y, t); P.lane = l;
    this.act(id, 's' + l, true, t);
  }
  pmove(e) {
    const P = this.ptrs.get(e.pointerId); if (!P || !this.enabled) return;
    const t = this.time(e); if (t === null) return;
    const x = e.clientX, y = e.clientY, eng = this.target.engine, hw = this.view.hw;
    P.x = x; P.y = y;
    if (P.kind === 'bow' && this.view.pads) { // dragging across the divide draws the other way
      const d = x < this.view.pads.split ? -1 : 1;
      if (d !== P.dir && Math.abs(x - this.view.pads.split) > 12) { P.dir = d; this.act(P.id, d < 0 ? 'bowL' : 'bowR', true, t); }
      return;
    }
    if (P.kind !== 'lane' || !eng) return;
    const hold = eng.holds.find(h => h.lane === P.lane || h.lane2 === P.lane);
    if (hold) { // wiggle for vibrato
      const dx = x - P.wx;
      if (Math.abs(dx) > T.wiggleMinPx) { const d = Math.sign(dx); if (d !== P.wdir) { if (P.wdir) { this.wigUntil = t + T.wiggleHoldSec; if (!this.wiggling) { this.wiggling = true; this.target.vibrato(true, t); } } P.wdir = d; } P.wx = x; }
      return;
    }
    // slide into a slurred or following note on another string
    const f = hw.laneAt(x, Math.min(Math.max(y, hw.hitY - hw.laneW * 2), hw.hitY + 10));
    if (f < P.lane - T.slideHystRatio || f > P.lane + 1 + T.slideHystRatio) {
      const l = Math.max(0, Math.min(3, Math.floor(f)));
      if (l === P.lane) return;
      const due = eng.find(t, n => n.kind !== 'open' && (n.lane === l || n.lane2 === l));
      if (due || !eng.auto) {
        const old = this.held.get(P.id);
        this.held.set(P.id, l); P.lane = l; P.wx = x; P.wdir = 0;
        this.target.press(l, t); if (old !== undefined) this.target.release(old, t);
      }
    }
  }
  pup(e) {
    const P = this.ptrs.get(e.pointerId); if (!P) return;
    this.ptrs.delete(e.pointerId);
    const t = this.time(e) ?? this.target?.engine?.t ?? 0;
    if (P.kind === 'lane') this.act(P.id, 's' + P.lane, false, t);
    else if (P.kind === 'vib') this.act(P.id, 'vib', false, t);
  }
  poll(t) {
    if (this.wiggling && t > this.wigUntil) { this.wiggling = false; if (!this.vibKeys.size) this.target?.vibrato(false, t); }
    if (!this.enabled || !navigator.getGamepads) return;
    let pads; try { pads = navigator.getGamepads(); } catch { return; }
    const p = pads && [...pads].find(q => q && q.connected); if (!p) return;
    const B = i => !!p.buttons[i]?.pressed;
    const auto = this.target?.engine?.auto;
    const st = auto ? { s0: B(14) || B(4), s1: B(15) || B(12), s2: B(2) || B(3), s3: B(1) || B(0), vib: B(7) || B(5), cresc: B(6) || B(8) }
      : { s0: B(14), s1: B(12), s2: B(15), s3: B(4), bowL: B(2), bowR: B(0) || B(1), vib: B(7) || B(6), cresc: B(3) || B(5) };
    for (const k in st) if (!!this.padPrev[k] !== st[k]) { this.padPrev[k] = st[k]; this.act('pad' + k, k, st[k], t); }
  }
}
