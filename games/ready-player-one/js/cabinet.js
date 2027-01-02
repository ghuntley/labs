// The cabinet around the arcade games: controls, overlay and results.
import { answeredTouch } from './input.js';
import { $ } from './hud.js';
import { W, H, GAMES, botInput } from '../core/arcade.js';
import { T } from '../core/tuning.js';
import { fmt } from '../core/util.js';

const DIR = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', Space: 'a', Enter: 'a', KeyJ: 'a', KeyK: 'a', KeyE: 'a' };
const LANE = { ArrowLeft: 0, KeyA: 0, KeyD: 0, ArrowDown: 1, KeyS: 1, KeyF: 1, ArrowUp: 2, KeyW: 2, KeyJ: 2, ArrowRight: 3, KeyK: 3 };
const AUTOFIRE = new Set(['galaga', 'robotron', 'tempest']);

export class Cabinet {
  constructor(app) {
    this.app = app; this.cv = $('acanvas'); this.ctx = this.cv.getContext('2d'); this.m = null;
    this.reset();
    $('ago').onclick = () => this.go(); $('askip').onclick = () => this.end('skip');
    $('aleave').onclick = $('aquit').onclick = () => this.end('quit');
    const pos = e => { const r = this.cv.getBoundingClientRect(); this.px = (e.clientX - r.left) / r.width * W; this.py = (e.clientY - r.top) / r.height * H; };
    this.cv.addEventListener('pointerdown', e => {
      if (this.m?.phase !== 'play') return; e.preventDefault(); pos(e);
      try { this.cv.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
      if (this.m.id === 'rhythm') { const l = this.m.g.laneAt(this.px); this.touchLanes.set(e.pointerId, l); this.tap[l] = 1; return; }
      this.ptr = e.pointerId; this.click = true; this.touching = e.pointerType === 'touch'; this.sx = this.px; this.sy = this.py; this.cx = this.px; this.cy = this.py; this.seek = this.m.id === 'scan' ? 0.6 : 0;
      if (!GAMES[this.m.id].point && this.m.id !== 'maze') this.hit = true;
    });
    this.cv.addEventListener('pointermove', e => {
      if (this.m?.phase !== 'play') return;
      const ox = this.px; pos(e);
      if (this.ptr === e.pointerId) { this.drag += this.px - ox; if (this.m.id === 'maze' || this.m.id === 'adventure' || this.m.id === 'daggorath') { const dx = this.px - this.sx, dy = this.py - this.sy; if (Math.hypot(dx, dy) > 18) { this.swipe = Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)]; this.swipeT = this.m.id === 'adventure' ? 9 : 0.05; this.sx = this.px; this.sy = this.py; } } }
      else if (e.pointerType === 'mouse') this.mouse = true;
    });
    const up = e => { this.touchLanes.delete(e.pointerId); if (this.ptr === e.pointerId) { this.ptr = null; if (this.swipeT > 1) this.swipeT = 0; } };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) this.cv.addEventListener(t, up);
    $('arcade').addEventListener('pointerup', e => { if (e.pointerType === 'touch' && e.composedPath().some(n => n === this.cv || n.id === 'apad')) answeredTouch(); }, true);
    this.cv.addEventListener('pointerleave', () => { this.mouse = false; });
    for (const b of $('apad').querySelectorAll('button:not(#adpad button)')) {
      const d = b.dataset.d, l = b.dataset.l;
      b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch { /* synthetic */ } b.classList.add('on'); if (d) { this.held.add(d); if (d === 'a') this.hit = this.alt = true; } else { this.lanes[l] = 1; this.tap[l] = 1; } });
      const off = () => { b.classList.remove('on'); if (d) this.held.delete(d); else this.lanes[l] = 0; };
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, off);
    }
    // The thumb can roll across the arrows, and diagonals work where the game allows them.
    const pad = $('adpad');
    const steer = e => {
      const r = pad.getBoundingClientRect(), dx = (e.clientX - r.left) / r.width * 2 - 1, dy = (e.clientY - r.top) / r.height * 2 - 1, id = this.m?.id;
      let ds = [];
      if (GAMES[id]?.pad === 'lr') ds = [dx < 0 ? 'l' : 'r'];
      else if (Math.hypot(dx, dy) > 0.2) {
        const h = dx < 0 ? 'l' : 'r', v = dy < 0 ? 'u' : 'd', ax = Math.abs(dx), ay = Math.abs(dy);
        ds = [ax > ay ? h : v];
        if ((id === 'robotron' || id === 'adventure') && Math.min(ax, ay) > Math.max(ax, ay) * 0.5) ds.push(ax > ay ? v : h);
      }
      this.steer(ds);
    };
    pad.addEventListener('pointerdown', e => { e.preventDefault(); this.dpad = e.pointerId; try { pad.setPointerCapture(e.pointerId); } catch { /* synthetic */ } steer(e); });
    pad.addEventListener('pointermove', e => { if (e.pointerId === this.dpad) steer(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(t, e => { if (e.pointerId === this.dpad) { this.dpad = null; this.steer([]); } });
  }
  steer(ds) {
    for (const d of this.dirs) if (!ds.includes(d)) this.held.delete(d);
    for (const d of ds) { this.held.add(d); if (!this.dirs.includes(d)) this.nudge = d; }
    this.dirs = ds;
    for (const b of $('adpad').children) b.classList.toggle('on', ds.includes(b.dataset.d));
  }
  reset() { this.held = new Set(); this.lanes = [0, 0, 0, 0]; this.tap = [0, 0, 0, 0]; this.touchLanes = new Map(); this.hit = this.click = this.alt = false; this.ptr = null; this.drag = 0; this.px = W / 2; this.py = H / 2; this.swipeT = 0; this.mouse = false; this.dirs = []; this.dpad = null; this.nudge = null; this.seek = 0; this.padPrev = []; for (const b of document.querySelectorAll('#apad .on')) b.classList.remove('on'); }
  get g() { return this.app.game; }
  sync(m) {
    this.m = m; this.reset(); this.phase = null;
    if (!m) return;
    const def = GAMES[m.id];
    $('atitle').textContent = m.title; $('arcade').dataset.game = m.id; $('arcade').dataset.pad = def.pad || 'all';
    m.g.touch = this.app.input.device === 'touch';
    $('abtn').hidden = !def.btn || !!def.lanes || (AUTOFIRE.has(m.id) && m.id !== 'tempest'); $('abtn').textContent = def.btn || ''; $('adpad').hidden = !!def.lanes; $('alanes').hidden = !def.lanes;
    this.draw(); this.overlay();
  }
  go() { const m = this.m; if (!m || m.t < 0.25) return; if (m.phase === 'intro') { this.g.startGame(); this.reset(); document.activeElement?.blur?.(); this.overlay(); } else if (m.phase === 'end') this.end('go'); }
  end(how) { if (!this.m) return; this.app.sound.play(how === 'quit' ? 'back' : 'ui'); this.g.endGame(how); this.app.ui.sync(); }
  overlay() {
    const m = this.m, def = GAMES[m.id], a = m.g; this.phase = m.phase; $('arcade').dataset.phase = m.phase;
    $('aover').hidden = m.phase === 'play'; $('apad').style.visibility = m.phase === 'play' ? '' : 'hidden';
    if (m.phase === 'play') return;
    const touch = this.app.input.device === 'touch', best = def.slot !== undefined ? this.g.d.best[def.slot] : 0;
    if (m.phase === 'intro') {
      $('akicker').textContent = def.year ? `${def.name} · ${def.year}` : def.name; $('ahead').textContent = m.title === def.name ? 'Get ready' : m.title; $('atext').textContent = a.goal;
      $('ahelp').textContent = (touch ? (def.touch || def.help) + (AUTOFIRE.has(m.id) ? ' Fires automatically.' : '') : def.help + (def.lanes ? '' : ` Arrow keys or WASD${def.btn ? ', Space for ' + (def.key || def.btn).toLowerCase() : ''}.`)) + (best ? ` Best: ${fmt(best)}.` : '');
      $('ago').textContent = 'Start';
    } else {
      $('akicker').textContent = a.won ? (m.best ? 'New personal best' : 'Cleared') : 'Game over'; $('ahead').textContent = a.won ? 'You win' : 'Try again?';
      $('atext').textContent = a.msg || ''; $('ahelp').textContent = `Score ${fmt(a.score)}` + (m.cr ? ` · +${fmt(m.cr)} credits` : '') + (!a.won && m.fails >= T.assistAfterFails ? ' · The next try will be a little easier.' : '');
      $('ago').textContent = a.won && m.story ? 'Continue' : a.won ? 'Play again' : 'Retry';
    }
    $('askip').hidden = !(m.story && !a.won && (m.fails >= 1 || this.app.prefs.diff === 'story' || this.app.prefs.skipGames));
    $('aleave').hidden = m.story && a.won;
    this.app.ui.focus($('ago'));
  }
  key(code, down) {
    const m = this.m; if (!m) return false;
    if (m.phase !== 'play') { if (down && code === 'Escape') { this.end(m.g.won && m.story ? 'go' : 'quit'); return true; } return false; }
    if (down && code === 'Escape') { this.end('quit'); return true; }
    if (m.id === 'rhythm') { const l = LANE[code]; if (l === undefined) return false; this.lanes[l] = down ? 1 : 0; if (down) this.tap[l] = 1; return true; }
    const d = DIR[code]; if (!d) return false;
    if (down) { if (!this.held.has(d) && d === 'a') this.hit = true; this.held.add(d); this.mouse = false; } else this.held.delete(d);
    return true;
  }
  input(dt) {
    const m = this.m, id = m.id, h = this.held, gp = this.app.input.pad;
    let x = (h.has('r') ? 1 : 0) - (h.has('l') ? 1 : 0), y = (h.has('d') ? 1 : 0) - (h.has('u') ? 1 : 0), a = h.has('a');
    if (this.nudge && !x && !y) { x = this.nudge === 'r' ? 1 : this.nudge === 'l' ? -1 : 0; y = this.nudge === 'd' ? 1 : this.nudge === 'u' ? -1 : 0; } // a tap shorter than a frame still counts
    this.nudge = null;
    const lanes = this.lanes.map((v, i) => v || this.tap[i]);
    for (const l of this.touchLanes.values()) lanes[l] = 1;
    const pad = this.app.input.gp;
    if (pad && gp) {
      const b = i => !!pad.buttons[i]?.pressed, edge = i => b(i) && !this.padPrev[i];
      x ||= (b(15) ? 1 : 0) - (b(14) ? 1 : 0) || gp.x; y ||= (b(13) ? 1 : 0) - (b(12) ? 1 : 0) || -gp.y;
      if (b(0) || b(2) || b(7)) a = true; if (edge(0) || edge(2) || edge(7)) this.hit = true;
      [[14, 2], [13, 0], [12, 3], [15, 1]].forEach((ks, i) => { if (ks.some(b)) lanes[i] = 1; });
      this.padPrev = pad.buttons.map(q => q.pressed);
    }
    if (this.swipeT > 0) { this.swipeT -= dt; [x, y] = this.swipe; }
    const i = { x, y, a, hit: this.hit, click: this.click, lanes: id === 'rhythm' ? lanes : undefined };
    const down = this.ptr !== null, touch = this.app.input.device === 'touch';
    if (AUTOFIRE.has(id) && touch) i.auto = true;
    if (id === 'galaga') { if (down) i.px = this.px; if (down) i.a = true; }
    else if (id === 'robotron') { if (down && !this.touching) { i.px = this.px; i.py = this.py; i.a = true; } else if (down) { const dx = this.px - m.g.p.x, dy = this.py - m.g.p.y, l = Math.hypot(dx, dy); if (l > 12) { i.x = dx / l; i.y = dy / l; } } i.hit = false; }
    else if (id === 'tempest') { if (down) { i.px = this.px; i.drag = this.drag; i.a = true; } if (this.alt) i.alt = true; }
    else if (id === 'scan') { if (down) this.seek = 0.6; else this.seek -= dt; if (this.seek > 0 && !x && !y) { i.px = this.px; i.py = this.py; i.a = true; } }
    else if (GAMES[id].point) { if (this.click) { i.px = this.cx; i.py = this.cy; } }
    else if (id === 'joust') { if (down) { i.a = true; if (!x) i.x = this.px < W * 0.4 ? -1 : this.px > W * 0.6 ? 1 : 0; } }
    this.hit = this.click = this.alt = false; this.drag = 0; this.tap = [0, 0, 0, 0];
    return i;
  }
  tick(dt, bot) {
    const m = this.m; if (!m) return;
    if (bot) bot.modal(this.g, dt);
    else if (m.phase === 'play') this.g.tickGame(dt, this.input(dt));
    if (m.g.sfx.length) { for (const c of this.app.sound.cues.arcade(m.g.sfx)) this.app.sound.play(c.name, c.gain, c.rate); m.g.sfx.length = 0; }
  }
  draw() {
    const m = this.m; if (!m) return;
    if (m.phase !== this.phase) { this.reset(); this.overlay(); }
    const a = m.g, r = this.cv.getBoundingClientRect(), k = Math.max(1, Math.min(3, Math.round(r.width * (devicePixelRatio || 1) / W * 2) / 2));
    if (this.cv.width !== W * k) { this.cv.width = W * k; this.cv.height = H * k; }
    a.touch = this.app.input.device === 'touch';
    this.ctx.setTransform(k, 0, 0, k, 0, 0); this.ctx.save(); a.draw(this.ctx); this.ctx.restore();
    const set = (id, t) => { const e = $(id); if (e.textContent !== t) e.textContent = t; };
    set('anote', a.note);
    set('astatus', a.status || ''); set('alives', '♥'.repeat(Math.max(0, Math.min(6, a.lives)))); set('ascore', fmt(a.score));
  }
}
