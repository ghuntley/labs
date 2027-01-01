// The packing board. Drag, tap-tap, or drive it from the keyboard.
import { SHAPES, GRADES, decode, orient, rotate, flip, lumpKg, lumpValue, lumpName, FOSSIL_BONUS } from '../coal.js';
import { FRAMES, fits, findSpot, snap, assess, grade, premium, occupancy, itemAt, snapshot, restore, place, remove } from '../pack.js';
import { drawLump, outlines, TINTS } from './lump2d.js';
import { clamp } from '../tuning.js';

const $ = (id) => document.getElementById(id);

export class PackUI {
  constructor(hooks) {
    this.h = hooks; // { sound(name,o), close(), device() }
    this.el = $('packui'); this.cv = $('pk-canvas'); this.cx = this.cv.getContext('2d');
    this.held = null; this.undo = []; this.anims = []; this.cursor = { x: 0, y: 0 }; this.kb = false; this.t = 0;
    const on = (id, f) => $(id).addEventListener('click', (e) => { f(); if (e.detail) e.currentTarget.blur(); });
    on('pk-rotl', () => this.turn(-1)); on('pk-rotr', () => this.turn(1)); on('pk-flip', () => this.flipIt());
    on('pk-fit', () => this.fit()); on('pk-undo', () => this.back()); on('pk-drop', () => this.leave()); on('pk-done', () => this.done());
    const cv = this.cv;
    cv.addEventListener('pointerdown', (e) => this.pdown(e));
    cv.addEventListener('pointermove', (e) => this.pmove(e));
    cv.addEventListener('pointerup', (e) => this.pup(e));
    cv.addEventListener('pointercancel', (e) => this.pcancel(e));
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('wheel', (e) => { e.preventDefault(); if (!this.held) return; const n = performance.now(); if (n - (this.wheelAt || 0) < 120) return; this.wheelAt = n; this.turn(e.deltaY > 0 ? 1 : -1); }, { passive: false });
    addEventListener('resize', () => { if (this.open) this.layout(); });
  }

  show(g) {
    this.g = g; this.open = true; this.el.hidden = false;
    this.undo = []; this.anims = []; this.held = null; this.drag = null; this.hover = null;
    this.confirm = false; this.msg = ''; this.msgT = 0; this.following = false; this.t0 = this.t; this.seenLoose = g.loose.length;
    this.kb = this.h.device() === 'pad';
    this.layout();
    this.cursor = { x: g.pack.w >> 1, y: g.pack.h - 2 };
    if (g.loose.length) this.takeLoose(0, true);
    this.refresh();
  }
  hide() { this.open = false; this.el.hidden = true; this.held = null; this.drag = null; }

  layout() {
    const p = this.g.pack, W = innerWidth, H = innerHeight;
    const portrait = H > W || W <= 700, short = !portrait && H <= 520;
    const availW = portrait ? W - 28 : W - (short ? 330 : 440), availH = portrait ? H * 0.46 : short ? H - 28 : H - 150;
    this.cell = Math.floor(clamp(Math.min(availW / (p.w + 1), availH / (p.h + 1.1)), 26, 84));
    this.m = Math.round(this.cell * 0.5);
    const cw = p.w * this.cell + this.m * 2, ch = p.h * this.cell + this.m * 2 + Math.round(this.cell * 0.1);
    const dpr = Math.min(2, devicePixelRatio || 1);
    this.cv.style.width = cw + 'px'; this.cv.style.height = ch + 'px';
    this.cv.width = cw * dpr; this.cv.height = ch * dpr; this.cw = cw; this.ch = ch; this.dpr = dpr;
    this.bg = null;
  }

  // ------------------------------------------------------------ holding
  // held: { code, shape, o, fx, fy (top-left in cells, fractional), from: item|null, li }
  takeLoose(i, auto) {
    const g = this.g; if (this.held) this.stowBack();
    const code = g.loose[i]; if (code === undefined) return;
    const shape = decode(code).shape, spot = findSpot(g.pack, shape);
    const b = orient(shape, 0);
    // Offer it the way it came out of the face; finding the right turn is the player's job.
    const o = 0; let x = Math.floor((g.pack.w - b.w) / 2), y = Math.max(0, g.pack.h - b.h);
    if (!fits(g.pack, shape, o, x, y)) { const s = this.nearest(shape, o, x, y); if (s) ({ x, y } = s); }
    this.held = { code, shape, o, fx: x, fy: y, from: null, li: i, gx: b.w / 2, gy: b.h / 2, nofit: !spot };
    this.lift = 1;
    if (!auto) this.h.sound('lift1');
    this.refresh();
  }
  nearest(shape, o, x, y, skip = 0) {
    const p = this.g.pack, occ = occupancy(p, skip); let best = null, bd = 1e9;
    for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) if (fits(p, shape, o, i, j, skip, occ)) { const d = Math.hypot(i - x, (j - y) * 0.8); if (d < bd) { bd = d; best = { x: i, y: j }; } }
    return best;
  }
  takeItem(it, gx, gy) {
    const b = orient(it.shape, it.o);
    this.held = { code: it.code, shape: it.shape, o: it.o, fx: it.x, fy: it.y, from: { ...it }, gx: gx ?? b.w / 2, gy: gy ?? b.h / 2 };
    this.lift = 1; this.h.sound('lift1'); this.refresh();
  }
  stowBack() { this.held = null; this.drag = null; }
  get skip() { return this.held && this.held.from ? this.held.from.id : 0; }
  target() {
    const h = this.held; if (!h) return null;
    return snap(this.g.pack, h.shape, h.o, h.fx, h.fy, this.skip, this.kb ? 0.1 : 0.85);
  }
  record() { this.undo.push({ items: snapshot(this.g.pack), loose: this.g.loose.slice() }); if (this.undo.length > 40) this.undo.shift(); }

  commit() {
    const h = this.held, g = this.g; if (!h) return false;
    const t = this.target();
    if (!t) { this.deny(); return false; }
    if (h.from && h.from.x === t.x && h.from.y === t.y && h.from.o === h.o) { this.stowBack(); this.cursor = { x: t.x + orient(h.shape, h.o).cells[0][0], y: t.y }; this.refresh(); return true; }
    this.record();
    const before = new Set(g.load.courses);
    let it;
    if (h.from) it = g.move(h.from.id, h.o, t.x, t.y);
    else { const i = g.loose[h.li] === h.code ? h.li : g.loose.indexOf(h.code); it = g.stow(i, h.o, t.x, t.y); }
    if (!it) { this.undo.pop(); this.deny(); return false; }
    this.anims.push({ k: 'drop', id: it.id, t: 0 }); this.lastId = it.id;
    for (const c of g.load.courses) if (!before.has(c)) this.anims.push({ k: 'row', y: c, t: 0 });
    if (g.load.fill > 0.999) this.anims.push({ k: 'full', t: 0 });
    this.held = null; this.drag = null;
    const c0 = orient(it.shape, it.o).cells[0]; this.cursor = { x: it.x + c0[0], y: it.y + c0[1] };
    if (g.loose.length) this.takeLoose(0, true); else this.refresh();
    return true;
  }
  deny(msg) {
    this.anims.push({ k: 'deny', t: 0 }); this.h.sound('nope');
    this.say(msg || (this.held && this.held.nofit ? 'No gap left for this one. Shift the others, or leave it for later.' : 'It won’t sit there.'));
  }
  say(t) { this.msg = t; this.msgT = 3.5; $('pk-tip').textContent = t; $('pk-tip').classList.add('now'); }

  // With empty hands the tools pick up the lump last touched, or the one under the cursor.
  grabSome() {
    if (this.held) return true;
    const p = this.g.pack, it = (this.kb ? itemAt(p, this.cursor.x, this.cursor.y) : this.hover) || p.items.find((i) => i.id === this.lastId);
    if (!it || !p.items.includes(it)) { this.h.sound('nope', 0.5); this.say('Pick up a lump first.'); return false; }
    this.takeItem(it); return true;
  }
  reorient(o, rel) {
    const h = this.held;
    const a = orient(h.shape, h.o), b = orient(h.shape, o);
    const cx = h.fx + a.w / 2, cy = h.fy + a.h / 2;
    // carry the grip point through the same transform
    let gx = h.gx - a.w / 2, gy = h.gy - a.h / 2;
    if (rel === 'f') gx = -gx; else if (rel === 1) [gx, gy] = [-gy, gx]; else if (rel === -1) [gx, gy] = [gy, -gx]; else { gx = 0; gy = 0; }
    h.gx = gx + b.w / 2; h.gy = gy + b.h / 2;
    h.o = o; h.fx = cx - b.w / 2; h.fy = cy - b.h / 2;
    if (this.kb || !this.drag) {
      h.fx = clamp(Math.round(h.fx), 0, Math.max(0, this.g.pack.w - b.w)); h.fy = clamp(Math.round(h.fy), 0, Math.max(0, this.g.pack.h - b.h));
      if (!fits(this.g.pack, h.shape, o, h.fx, h.fy, this.skip)) { const s = snap(this.g.pack, h.shape, o, h.fx, h.fy, this.skip, 1.5); if (s) { h.fx = s.x; h.fy = s.y; } }
    }
    this.spin = rel === 'f' ? 0 : rel || 0; this.spinT = 1;
    this.h.sound('turn'); this.refresh();
  }
  turn(d) { if (this.grabSome()) this.reorient(rotate(this.held.o, d), d); }
  flipIt() { if (this.grabSome()) this.reorient(flip(this.held.o), 'f'); }

  fit() {
    const h = this.held, g = this.g;
    if (!h) { this.say('Pick up a lump first.'); this.h.sound('nope', 0.5); return; }
    let spot;
    if (h.from) { const it = remove(g.pack, h.from.id); spot = findSpot(g.pack, h.shape, h.o); g.pack.items.push(it); }
    else spot = findSpot(g.pack, h.shape, h.o);
    if (!spot) { h.nofit = true; return this.deny(); }
    // Only shows the way. The Company docked nothing for looking, yet.
    Object.assign(h, { o: spot.o, fx: spot.x, fy: spot.y });
    const b = orient(h.shape, h.o); h.gx = b.w / 2; h.gy = b.h / 2;
    this.following = false; this.anims.push({ k: 'hint', t: 0 });
    this.h.sound('turn'); this.say(this.h.device() === 'touch' ? 'There. Tap it to set it down.' : 'There. Click it or press Enter to set it down.');
    this.refresh();
  }
  leave() {
    const h = this.held, g = this.g;
    if (!h) { this.say('Pick up the lump you mean to leave.'); this.h.sound('nope', 0.5); return; }
    let i = h.li;
    if (h.from) { g.unstow(h.from.id); i = g.loose.length - 1; } else if (g.loose[i] !== h.code) i = g.loose.indexOf(h.code);
    this.held = null; this.drag = null; this.undo = [];
    g.discard(i, g.online);
    this.say(g.online ? 'Left on the ground for anyone in the crew.' : 'Left on the ground. It will keep for you a while.');
    if (g.loose.length) this.takeLoose(0, true); else this.refresh();
  }
  back() {
    const u = this.undo.pop(), g = this.g;
    if (!u) { if (this.held && this.held.from) { this.stowBack(); this.refresh(); } else this.h.sound('nope', 0.5); return; }
    restore(g.pack, u.items); g.loose = u.loose; g.refresh();
    this.held = null; this.drag = null; this.h.sound('lift1');
    if (g.loose.length) this.takeLoose(0, true); else this.refresh();
  }
  done() {
    const g = this.g;
    if (g.loose.length && !this.confirm) {
      const fitsAny = g.loose.some((c) => findSpot(g.pack, decode(c).shape));
      if (fitsAny) { this.confirm = true; this.say(`Leave ${g.loose.length === 1 ? 'that lump' : g.loose.length + ' lumps'} behind? There is room. Press again to go.`); this.h.sound('nope', 0.6); this.refresh(true); return; }
    }
    this.confirm = false; this.held = null;
    this.h.close();
  }

  // ------------------------------------------------------------ pointer
  cellAt(e) { const r = this.cv.getBoundingClientRect(); return [((e.clientX - r.left) * (this.cw / r.width) - this.m) / this.cell, ((e.clientY - r.top) * (this.ch / r.height) - this.m) / this.cell]; }
  overHeld(x, y) {
    const h = this.held; if (!h) return false;
    return orient(h.shape, h.o).cells.some(([a, b]) => x >= h.fx + a - 0.15 && x < h.fx + a + 1.15 && y >= h.fy + b - 0.15 && y < h.fy + b + 1.15);
  }
  // Tapping a neighbour's cell still places the held lump when it fits there.
  wouldFit(x, y) {
    const h = this.held, b = orient(h.shape, h.o);
    return !!snap(this.g.pack, h.shape, h.o, x - b.w / 2, y - b.h / 2, this.skip, 0.85);
  }
  pdown(e) {
    e.preventDefault();
    this.kb = false; this.confirm = false;
    if (e.button === 2) { this.turn(1); return; }
    if (e.button !== 0 || this.drag) return;
    try { this.cv.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
    const [x, y] = this.cellAt(e), touch = e.pointerType !== 'mouse';
    const it = itemAt(this.g.pack, Math.floor(x), Math.floor(y));
    let mode = 'move';
    if (this.held && (this.overHeld(x, y) || (this.following && !touch))) {
      const h = this.held;
      if (!(this.following && !touch)) { h.gx = x - h.fx; h.gy = y - h.fy; }
      mode = this.following && !touch ? 'place' : 'grab';
    } else if (this.held && (!it || (it.id !== this.skip && this.wouldFit(x, y)))) {
      // jump the held lump under the finger
      const h = this.held, b = orient(h.shape, h.o);
      h.gx = b.w / 2; h.gy = b.h / 2; h.fx = x - h.gx; h.fy = y - h.gy; mode = 'jump';
    } else if (it) {
      if (this.held) this.stowBack();
      this.takeItem(it, x - it.x, y - it.y); mode = 'pick';
    } else return;
    this.drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, moved: false, mode, touch, sx: x, sy: y };
    this.cv.classList.add('drag');
  }
  pmove(e) {
    const [x, y] = this.cellAt(e), d = this.drag;
    if (d && d.id === e.pointerId) {
      if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 7) d.moved = true;
      if (d.moved && this.held) {
        // lift above the fingertip so the thumb doesn't hide it
        d.raise = d.touch ? Math.max(d.raise || 0, Math.min(0.6, Math.hypot(x - d.sx, y - d.sy) * 0.4)) : 0;
        this.held.fx = x - this.held.gx; this.held.fy = y - this.held.gy - d.raise;
        this.preview();
      }
      return;
    }
    if (e.pointerType !== 'mouse') return;
    this.kb = false;
    if (this.held && this.following) { this.held.fx = x - this.held.gx; this.held.fy = y - this.held.gy; this.preview(); return; }
    const it = itemAt(this.g.pack, Math.floor(x), Math.floor(y));
    if (it !== this.hover) { this.hover = it; if (!this.held) this.describe(); }
  }
  pup(e) {
    const d = this.drag; if (!d || d.id !== e.pointerId) return;
    this.drag = null; this.cv.classList.remove('drag');
    const h = this.held; if (!h) return;
    if (d.moved) {
      const [x, y] = this.cellAt(e), p = this.g.pack;
      const outside = x < -0.6 || y < -0.6 || x > p.w + 0.6 || y > p.h + 0.9;
      this.following = false;
      if (outside && !this.target()) { if (h.from) { this.record(); this.g.unstow(h.from.id); this.held = null; this.takeLoose(this.g.loose.length - 1, true); } else this.settleHeld(); this.refresh(); return; }
      if (!this.commit()) { if (h.from) { this.stowBack(); this.refresh(); } else this.settleHeld(); }
      return;
    }
    // taps
    this.lastId = h.from ? h.from.id : this.lastId;
    if (d.mode === 'pick') {
      // click to pick up and click again to put down; on touch, tap where it should go
      this.following = !d.touch;
      if (d.touch) this.say('Tap where it should go, or turn it first.');
      this.refresh(); return;
    }
    this.following = false;
    if (!this.commit()) { if (d.mode === 'place') this.following = true; else this.settleHeld(); }
  }
  pcancel(e) { if (this.drag && this.drag.id === e.pointerId) { this.drag = null; this.cv.classList.remove('drag'); if (this.held?.from) this.stowBack(); else this.settleHeld(); this.refresh(); } }
  settleHeld() {
    const h = this.held; if (!h) return; const b = orient(h.shape, h.o), p = this.g.pack;
    h.fx = clamp(Math.round(h.fx), 0, Math.max(0, p.w - b.w)); h.fy = clamp(Math.round(h.fy), 0, Math.max(0, p.h - b.h));
  }

  // ------------------------------------------------------------ keys
  key(code, e) {
    const g = this.g;
    const mv = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] }[code];
    if (mv) {
      if (e && e.repeat && !this.kb) return true; // still walking
      if (!this.kb) { this.kb = true; this.following = false; this.settleHeld(); }
      this.nudge(mv[0], mv[1]); return true;
    }
    if (e && e.repeat) return ['Space', 'Enter', 'KeyR', 'KeyE', 'KeyQ', 'KeyF'].includes(code);
    switch (code) {
      case 'KeyR': case 'KeyE': this.turn(e && e.shiftKey ? -1 : 1); return true;
      case 'KeyQ': this.turn(-1); return true;
      case 'KeyF': this.flipIt(); return true;
      case 'KeyG': case 'KeyH': this.fit(); return true;
      case 'KeyZ': case 'KeyU': case 'Backspace': this.back(); return true;
      case 'KeyX': case 'Delete': this.leave(); return true;
      case 'Enter': case 'Space': case 'NumpadEnter':
        if (e && code === 'Space' && this.t - this.t0 < 0.45 && g.loose.length) return true; // a stray tap left over from heaving
        if (e && e.composedPath && e.composedPath().some((n) => n.matches?.('button'))) return false;
        this.kb = true; this.following = false; this.act(); return true;
      case 'KeyN': if (g.loose.length > 1) { const i = ((this.held?.li ?? -1) + 1) % g.loose.length; this.takeLoose(i); } return true;
      case 'Escape':
        if (this.held && this.held.from) { this.stowBack(); this.following = false; this.refresh(); return true; }
        this.done(); return true;
      case 'Tab': case 'KeyI': case 'KeyB': case 'KeyP': this.done(); return true;
    }
    return false;
  }
  nudge(dx, dy) {
    const p = this.g.pack, h = this.held; this.confirm = false;
    if (h) {
      const b = orient(h.shape, h.o);
      const nx = clamp(Math.round(h.fx) + dx, 0, Math.max(0, p.w - b.w)), ny = clamp(Math.round(h.fy) + dy, 0, Math.max(0, p.h - b.h));
      if (nx !== h.fx || ny !== h.fy) this.h.sound('tick', 0.5);
      h.fx = nx; h.fy = ny; this.preview();
    } else {
      this.cursor.x = clamp(this.cursor.x + dx, 0, p.w - 1); this.cursor.y = clamp(this.cursor.y + dy, 0, p.h - 1);
      this.h.sound('tick', 0.4); this.describe();
    }
  }
  act() {
    if (this.held) { this.settleHeld(); return this.commit(); }
    const it = itemAt(this.g.pack, this.cursor.x, this.cursor.y);
    if (it) this.takeItem(it); else if (this.g.loose.length) this.takeLoose(0); else this.h.sound('nope', 0.5);
  }

  // ------------------------------------------------------------ side panel
  preview() {
    const h = this.held, t = this.target(), key = t ? `${t.x},${t.y},${h.o}` : '-';
    if (key === this.pkey) return; this.pkey = key;
    this.stats();
  }
  hypothetical() {
    const g = this.g, h = this.held, t = h && this.target();
    if (!t) return null;
    const ghost = { ...g.pack, items: g.pack.items.filter((i) => i.id !== this.skip).map((i) => ({ ...i })) };
    place(ghost, h.code, h.o, t.x, t.y);
    return assess(ghost);
  }
  describe() {
    const h = this.held, it = h || (this.kb ? itemAt(this.g.pack, this.cursor.x, this.cursor.y) : this.hover);
    $('pk-held-k').textContent = h ? (h.from ? 'Shifting' : 'In hand') : it ? 'Stowed' : 'In hand';
    if (!it) { $('pk-name').style.color = ''; $('pk-name').textContent = this.g.pack.items.length ? 'All stowed' : 'Empty frame'; $('pk-desc').textContent = this.g.pack.items.length ? 'Pick any lump back up to shift it.' : 'Nothing but splinters.'; return; }
    const d = decode(it.code), G = GRADES[d.grade];
    $('pk-name').textContent = lumpName(it.code);
    $('pk-name').style.color = TINTS[d.grade].edge;
    $('pk-desc').textContent = `${lumpKg(it.code).toFixed(1)} kg · ${SHAPES[d.shape].n} cells · ${lumpValue(it.code)} scrip. ` + (d.fossil ? `Fossil inside (+${FOSSIL_BONUS}).` : d.dirt ? 'Shale still on it: dead weight. Knap it on the ground next time.' : G.note);
  }
  stats() {
    const g = this.g, a = this.hypothetical() || g.load, real = g.load;
    this.ghost = a === real ? null : a;
    const r = a.kg / g.comfort, gr = grade(a), pr = premium(a);
    $('pk-kg').textContent = `${a.kg.toFixed(1)} / ${g.comfort} kg${r > 1 ? ' · overload' : ''}`;
    const bar = $('pk-kgbar'); bar.style.setProperty('--v', clamp(r / 1.6)); bar.classList.toggle('over', r > 1);
    $('pk-mark').textContent = gr.mark; $('pk-mark').dataset.m = gr.mark; $('pk-grade').textContent = gr.text;
    $('pk-courses').textContent = `${a.courses.length}${pr ? ` · +${Math.round(pr * 100)}% pay` : ''}`;
    $('pk-value').textContent = `${Math.round(a.value * (1 + pr))} scrip`;
    $('pk-pace').textContent = `${Math.round(g.paceFor(a.kg) * 100)}%`;
  }
  refresh(keep) {
    const g = this.g; if (!keep) this.confirm = false;
    this.pkey = null;
    if (!this.held) this.following = false;
    $('pk-title').textContent = FRAMES[g.pack.tier].name;
    $('pk-done').textContent = this.confirm ? 'Leave it' : g.dropped ? 'Done' : g.load.kg > 0 || g.loose.length ? 'Shoulder it' : 'Done';
    for (const id of ['pk-fit', 'pk-drop']) $(id).disabled = !this.held;
    $('pk-drop').lastElementChild.textContent = g.online ? 'Give' : 'Leave';
    $('pk-drop').title = g.online ? 'Leave for the crew (X)' : 'Leave on the ground (X)';
    for (const id of ['pk-rotl', 'pk-rotr', 'pk-flip']) $(id).disabled = !this.held && !g.pack.items.length;
    $('pk-undo').disabled = !this.undo.length;
    const tray = $('pk-tray'), sig = g.loose.join() + '|' + (this.held && !this.held.from ? this.held.li : -1);
    if (sig !== this.sig) {
      this.sig = sig; tray.replaceChildren();
      if (g.loose.length > 1 || (g.loose.length && (!this.held || this.held.from))) g.loose.forEach((code, i) => {
        const b = document.createElement('button'), c = document.createElement('canvas'), sh = SHAPES[decode(code).shape];
        c.width = c.height = 88; const k = 80 / Math.max(sh.w, sh.h, 2);
        drawLump(c.getContext('2d'), code, 0, 44 - (sh.w * k) / 2, 44 - (sh.h * k) / 2, k);
        b.append(c); b.setAttribute('aria-label', lumpName(code)); b.setAttribute('aria-pressed', String(!!this.held && !this.held.from && this.held.li === i));
        b.onclick = () => this.takeLoose(i); tray.append(b);
      });
    }
    if (!(this.msgT > 0) || !this.msg) { $('pk-tip').textContent = this.tip(); $('pk-tip').classList.remove('now'); }
    this.describe(); this.stats();
  }
  tip() {
    const dev = this.h.device(), h = this.held;
    if (h && h.nofit) return 'No gap fits this lump as things stand. Rearrange, or leave it and come back.';
    if (dev === 'touch') return h ? 'Drag the lump or tap where it should go. Heavy coal rides best low and central. Fill a whole row for a stowage bonus.' : 'Tap or drag a stowed lump to shift it.';
    if (dev === 'pad') return 'Stick moves · A places · X / shoulders turn · Y flips · B is done.';
    return h ? 'Drag or click to place. R, right-click or wheel turns; F flips; G finds a gap. Keep weight low and central. Each full row is a course and pays a bonus.' : 'Click a lump to shift it, or use the arrow keys and Enter. Tab shoulders the frame.';
  }

  // ------------------------------------------------------------ drawing
  paintBg() {
    const p = this.g.pack, c = this.cell, m = this.m, bg = document.createElement('canvas');
    bg.width = this.cv.width; bg.height = this.cv.height;
    const x = bg.getContext('2d'); x.scale(this.dpr, this.dpr);
    const cells = []; for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) if (p.open[j * p.w + i]) cells.push([i, j]);
    const loop = outlines(cells)[0];
    const trace = () => { x.beginPath(); loop.forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](m + a * c, m + b * c)); x.closePath(); };
    let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const iron = p.tier >= 2, wood = ['#6d5233', '#7a6247', '#4f4034', '#4a3324'][p.tier];
    // uprights
    for (const u of [0.28, 0.72]) { const ux = m + p.w * c * u - c * 0.14; x.fillStyle = '#2c2017'; x.fillRect(ux, m * 0.25, c * 0.28, p.h * c + m * 1.5); x.fillStyle = '#ffffff10'; x.fillRect(ux, m * 0.25, 3, p.h * c + m * 1.5); }
    x.lineJoin = 'miter';
    x.save(); x.shadowColor = '#000'; x.shadowBlur = 24; x.shadowOffsetY = 10; trace(); x.lineWidth = c * 0.42; x.strokeStyle = '#1a130d'; x.stroke(); x.restore();
    trace(); x.lineWidth = c * 0.36; x.strokeStyle = iron ? '#3b3d40' : wood; x.stroke();
    trace(); x.lineWidth = c * 0.36; x.setLineDash([c * 0.5, 2, c * 1.3, 2]); x.strokeStyle = '#0003'; x.stroke(); x.setLineDash([]);
    trace(); x.lineWidth = c * 0.3; x.strokeStyle = iron ? '#55585c' : wood; x.stroke();
    x.save(); x.globalAlpha = 0.25; for (let i = 0; i < 5; i++) { trace(); x.lineWidth = c * (0.08 + i * 0.055); x.setLineDash([20 + r() * 60, 10 + r() * 40]); x.lineDashOffset = r() * 100; x.strokeStyle = i % 2 ? '#000' : '#e8c89a'; x.lineWidth = 1; x.stroke(); } x.restore();
    // inner shadow well and slats
    x.save(); trace(); x.clip();
    x.fillStyle = '#17110c'; x.fillRect(0, 0, this.cw, this.ch);
    for (let j = 0; j < p.h * 2; j++) {
      const y = m + (j * c) / 2, t = 26 + r() * 12;
      x.fillStyle = `rgb(${t + 12},${t + 3},${t - 4})`; x.fillRect(m, y + 1, p.w * c, c / 2 - 2);
      for (let k = 0; k < 14; k++) { x.fillStyle = `rgba(0,0,0,${r() * 0.3})`; x.fillRect(m + r() * p.w * c, y + r() * c * 0.5, 20 + r() * 80, 1); }
    }
    for (const [i, j] of cells) {
      x.fillStyle = (i + j) % 2 ? 'rgba(255,240,220,.025)' : 'rgba(0,0,0,.08)'; x.fillRect(m + i * c, m + j * c, c, c);
      x.strokeStyle = 'rgba(233,223,201,.13)'; x.lineWidth = 1; x.strokeRect(m + i * c + 0.5, m + j * c + 0.5, c - 1, c - 1);
    }
    trace(); x.shadowColor = '#000'; x.shadowBlur = 18; x.lineWidth = 8; x.strokeStyle = '#000'; x.stroke();
    x.restore();
    trace(); x.lineWidth = 2; x.strokeStyle = '#000a'; x.stroke();
    // pegs or rivets on the corners
    loop.forEach((q, i) => { const a = loop[(i + loop.length - 1) % loop.length], b = loop[(i + 1) % loop.length]; if ((q[0] - a[0]) * (b[1] - q[1]) - (q[1] - a[1]) * (b[0] - q[0]) > 0) {
      const px = m + q[0] * c - Math.sign(a[0] + b[0] - 2 * q[0]) * c * 0.09, py = m + q[1] * c - Math.sign(a[1] + b[1] - 2 * q[1]) * c * 0.09;
      x.beginPath(); x.arc(px, py, Math.max(2.5, c * 0.05), 0, 7); x.fillStyle = iron ? '#c9a45c' : '#2a1d12'; x.fill(); } });
    this.bg = bg; this.bgTier = p.tier;
  }

  draw(dt) {
    if (!this.open) return;
    this.t += dt;
    if (this.msgT > 0 && (this.msgT -= dt) <= 0) { this.msg = ''; $('pk-tip').textContent = this.tip(); $('pk-tip').classList.remove('now'); }
    if (this.g.loose.length && !this.held && !this.drag && this.seenLoose !== this.g.loose.length) this.takeLoose(0, true);
    this.seenLoose = this.g.loose.length;
    const p = this.g.pack, x = this.cx, c = this.cell, m = this.m;
    if (!this.bg || this.bgTier !== p.tier) { if (this.bgTier !== p.tier && this.bg) this.layout(); this.paintBg(); }
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, this.cv.width, this.cv.height); x.drawImage(this.bg, 0, 0);
    x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    for (const a of this.anims) a.t += dt;
    this.anims = this.anims.filter((a) => a.t < 1);
    this.lift = Math.max(0, (this.lift || 0) - dt * 6); this.spinT = Math.max(0, (this.spinT || 0) - dt * 7);
    const X = (i) => m + i * c, h = this.held, tgt = h && this.target();
    const outline = (shape, o, i, j) => { x.beginPath(); for (const loop of outlines(orient(shape, o).cells)) { loop.forEach(([a, b], k) => x[k ? 'lineTo' : 'moveTo'](X(i + a), X(j + b))); x.closePath(); } };

    const hov = !h && (this.kb ? itemAt(p, this.cursor.x, this.cursor.y) : this.hover);
    for (const it of p.items) {
      if (h && h.from && h.from.id === it.id) { outline(it.shape, it.o, it.x, it.y); x.setLineDash([4, 4]); x.strokeStyle = '#e9dfc955'; x.lineWidth = 1.5; x.stroke(); x.setLineDash([]); continue; }
      const an = this.anims.find((a) => a.k === 'drop' && a.id === it.id);
      let sc = 1, dy = 0;
      if (an && an.t < 0.3) { const u = an.t / 0.3; sc = 1 + 0.08 * Math.sin(u * Math.PI) * (1 - u) + 0.06 * (1 - u) ** 3; dy = -6 * (1 - u) ** 2; }
      const b = orient(it.shape, it.o), cx = X(it.x + b.w / 2), cy = X(it.y + b.h / 2);
      x.save(); x.translate(cx, cy + dy); x.scale(sc, sc); x.translate(-cx, -cy);
      x.shadowColor = 'rgba(0,0,0,.7)'; x.shadowBlur = 8; x.shadowOffsetY = 4;
      drawLump(x, it.code, it.o, X(it.x), X(it.y), c);
      x.restore();
      if (hov && hov.id === it.id) { outline(it.shape, it.o, it.x, it.y); x.strokeStyle = '#f0a848'; x.lineWidth = 2; x.stroke(); }
    }
    // full courses get a brass strap
    const load = this.ghost || this.g.load;
    for (const j of load.courses) {
      const an = this.anims.find((a) => a.k === 'row' && a.y === j), real = this.g.load.courses.includes(j);
      let i0 = 0; while (!p.open[j * p.w + i0]) i0++; let i1 = p.w - 1; while (!p.open[j * p.w + i1]) i1--;
      x.fillStyle = real ? '#c9a45c' : '#c9a45c66';
      for (const sx of [X(i0) - c * 0.2, X(i1 + 1) + c * 0.2]) { x.beginPath(); x.moveTo(sx, X(j + 0.5) - 6); x.lineTo(sx + 5, X(j + 0.5)); x.lineTo(sx, X(j + 0.5) + 6); x.lineTo(sx - 5, X(j + 0.5)); x.fill(); }
      if (an) { const u = an.t / 0.7; if (u < 1) { x.save(); x.globalCompositeOperation = 'lighter'; const gx = X(i0) + (X(i1 + 1) - X(i0)) * u; const gr = x.createLinearGradient(gx - c * 1.5, 0, gx + c * 0.3, 0); gr.addColorStop(0, 'rgba(240,168,72,0)'); gr.addColorStop(1, `rgba(255,200,110,${0.55 * (1 - u)})`); x.fillStyle = gr; x.fillRect(X(i0), X(j), gx - X(i0) + c * 0.3, c); x.restore(); } }
    }
    const full = this.anims.find((a) => a.k === 'full');
    if (full) { x.save(); x.globalAlpha = 1 - full.t; x.strokeStyle = '#ffd894'; x.lineWidth = 4; x.strokeRect(m - 6 - full.t * 10, m - 6 - full.t * 10, p.w * c + 12 + full.t * 20, p.h * c + 12 + full.t * 20); x.restore(); }

    // centre of mass plumb line
    if (load.kg > 0) {
      const px = X(((load.cx + 1) / 2) * p.w), py = X((1 - load.cy) * p.h), mid = X(p.w / 2), by = X(p.h) + c * 0.36;
      x.strokeStyle = '#e9dfc940'; x.setLineDash([3, 5]); x.beginPath(); x.moveTo(mid, X(0)); x.lineTo(mid, by); x.stroke(); x.setLineDash([]);
      const off = Math.abs(load.cx) > 0.18;
      x.fillStyle = off ? '#ff8a5c' : '#f0d9a0'; x.strokeStyle = '#000'; x.lineWidth = 2;
      x.beginPath(); x.arc(px, py, 7, 0, 7); x.fill(); x.stroke();
      x.fillStyle = '#000'; x.beginPath(); x.moveTo(px, py); x.arc(px, py, 6, 0, Math.PI / 2); x.fill(); x.beginPath(); x.moveTo(px, py); x.arc(px, py, 6, Math.PI, Math.PI * 1.5); x.fill();
      x.fillStyle = off ? '#ff8a5c' : '#f0d9a0'; x.beginPath(); x.moveTo(px, by - 9); x.lineTo(px + 7, by + 3); x.lineTo(px - 7, by + 3); x.closePath(); x.fill(); x.stroke();
    }
    if (this.kb && !h) { x.strokeStyle = '#fff'; x.lineWidth = 2; x.strokeRect(X(this.cursor.x) + 3, X(this.cursor.y) + 3, c - 6, c - 6); }

    if (h) {
      const b = orient(h.shape, h.o), deny = this.anims.find((a) => a.k === 'deny' && a.t < 0.35), hint = this.anims.find((a) => a.k === 'hint');
      const shake = deny ? Math.sin(deny.t * 70) * 5 * (1 - deny.t / 0.35) : 0;
      const gi = tgt ? tgt.x : Math.round(h.fx), gj = tgt ? tgt.y : Math.round(h.fy);
      for (const [a, bb] of b.cells) {
        const i = gi + a, j = gj + bb; if (i < 0 || j < 0 || i >= p.w || j >= p.h) continue;
        x.fillStyle = tgt ? 'rgba(155,200,120,.30)' : 'rgba(226,80,44,.38)'; x.fillRect(X(i) + 1, X(j) + 1, c - 2, c - 2);
        if (!tgt) { x.strokeStyle = 'rgba(255,170,140,.8)'; x.lineWidth = 2; x.beginPath(); x.moveTo(X(i) + c * 0.35, X(j) + c * 0.35); x.lineTo(X(i) + c * 0.65, X(j) + c * 0.65); x.moveTo(X(i) + c * 0.65, X(j) + c * 0.35); x.lineTo(X(i) + c * 0.35, X(j) + c * 0.65); x.stroke(); }
      }
      outline(h.shape, h.o, gi, gj); x.lineWidth = hint ? 3 + Math.sin(hint.t * 12) * 1.5 : 2.5; x.strokeStyle = tgt ? '#c4e39a' : '#ff7a50'; if (!tgt) x.setLineDash([6, 4]); x.stroke(); x.setLineDash([]);
      const free = (this.drag && this.drag.moved) || this.following;
      // ease the floating lump toward where it will land
      const wx = free ? (tgt ? h.fx + (tgt.x - h.fx) * 0.5 : h.fx) : gi, wy = free ? (tgt ? h.fy + (tgt.y - h.fy) * 0.5 : h.fy) : gj;
      if (h.dx === undefined || this.drag?.moved) { h.dx = wx; h.dy = wy; } else { const k = 1 - Math.exp(-30 * dt); h.dx += (wx - h.dx) * k; h.dy += (wy - h.dy) * k; }
      const cx = X(h.dx + b.w / 2) + shake, cy = X(h.dy + b.h / 2), sc = 1.05 + this.lift * 0.05 + Math.sin(this.t * 4) * 0.006;
      x.save(); x.translate(cx, cy - 3); x.rotate(-(this.spin || 0) * (this.spinT ** 2) * 1.2); x.scale(sc, sc); x.translate(-cx, -cy);
      x.globalAlpha = tgt ? 0.93 : 0.7; x.shadowColor = 'rgba(0,0,0,.75)'; x.shadowBlur = 18; x.shadowOffsetY = 12;
      drawLump(x, h.code, h.o, cx - (b.w * c) / 2, cy - (b.h * c) / 2, c);
      x.restore();
    }
  }
}
