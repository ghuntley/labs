// Plays a set piece: controls and readouts in the task panel, a playfield drawn
// over the scene, and the sound, light and voices that answer each move.
import { $, el, text, show, bar, fmt, stat, retrigger, data } from './dom.js';
import { T, FEEL } from '../core/tuning.js';
import { SECTORS } from '../core/galaxy.js';
import { PIECES } from '../core/pieces.js';
import { makeTrial, CLAUSES, SYSTEMS } from '../core/trials.js';
import { DRAW, sparks, PALETTE as C } from './trial-draw.js';
import { clips, packOf } from './voice.js';
import VOICES from '../core/voices.js';
import { codeOf } from './input.js';
import * as THREE from './gfx/three.js';

const HOW = {
  plan: ['Drag in the chart, or hold ↑ ↓, to steer the bright current through each passage.', 'Drag in the chart to steer the bright current through each passage.'],
  logic: ['Strike every clause that binds nobody. Leave those with real force.', 'Tap every clause that binds nobody. Leave those with real force.'],
  balance: ['A red fleet is advancing. Rouse one of its rivals (click, or 1–4) to check it.', 'A red fleet is advancing. Tap one of its rivals to check it.'],
  curse: ['Press Space or click as the closing ring meets the mark.', 'Tap as the closing ring meets the mark.'],
  gold: ['Hold Space or the mouse button to feed power. Let go to ease off. Stay in the green band.', 'Hold anywhere on the machine to feed power. Let go to ease off. Stay in the green band.'],
  record: ['Drag along the timeline, or use ← →, to find the glint. Then freeze the frame.', 'Drag along the timeline to find the glint. Then freeze the frame.'],
  embargo: ['Recall smugglers before they reach Korell. Open new markets to keep Terminus steady.', 'Tap smugglers to recall them. Open new markets to keep Terminus steady.'],
};
const HOW2 = ['Click the glint to place the lens, or move it with the arrow keys. Then enlarge it.', 'Tap the glint to place the lens, then enlarge it.'];
const SOUND = { plan: ['enlighten', 'poor'], logic: ['page', 'refuse'], balance: ['subvert', 'war'], curse: ['power', 'refuse'], gold: ['trade', 'power'], record: ['select', 'refuse'], embargo: ['trade', 'war'] };
const TENSE = new Set(['plan', 'balance', 'curse', 'embargo']);
const _v = new THREE.Vector3();

export class TrialUI {
  constructor(ui) {
    this.ui = ui; this.app = ui.app; this.cv = $('field'); this.c = this.cv.getContext('2d'); this.box = $('trial'); this.keys = new Set();
    const cv = this.cv;
    cv.addEventListener('pointerdown', e => this.down(e));
    cv.addEventListener('pointermove', e => this.drag(e));
    for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(k, e => this.up(e));
    addEventListener('keyup', e => { const k = codeOf(e); if (this.keys.delete(k === 'NumpadEnter' ? 'Enter' : k)) this.steer(); });
    addEventListener('blur', () => this.release());
    // A control that answers on the press may move before the finger lifts. The click that follows belongs to nothing else.
    addEventListener('click', e => { const p = this.pressed; this.pressed = null; if (p && e.detail && !p.contains(e.target)) { e.stopPropagation(); e.preventDefault(); } }, true);
    addEventListener('pointerdown', () => { this.pressed = null; }, true);
  }
  get on() { return !!this.t; }
  // Pieces whose help points at an answer rather than easing the whole.
  get pointed() { return this.id === 'logic' || this.id === 'record'; }

  open(task) {
    const app = this.app, P = PIECES[task.piece];
    // Coming back to the same piece picks it up where it was left.
    this.t = task.trial ||= makeTrial(task.piece, { assist: !!app.prefs.assist, misses: task.misses });
    if (app.prefs.assist) this.t.assist = true;
    this.task = task; this.P = P; this.id = task.piece; this.endT = 0; this.fx = []; this.barkAt = -99; this.ptr = null; this.keys.clear(); this.held = {};
    this.V = { time: 0, dt: 0, s: 1, spots: [], beams: [], hover: -1, lite: ['min', 'low'].includes(app.stage.level), flat: false,
      at: i => app.stage.gal.project(i, {}), color: i => { const s = app.sim(); return s.f[s.own[i]].color; }, hull: i => this.hull(i),
      track: F => ({ x: F.x + 32, y: F.y + F.h - 30, w: F.w - 64 }) };
    this.release();
    show(this.cv, true); show(this.box, true); $('task').classList.add('playing'); data($('task'), 'piece', this.id); data(document.body, 'piece', this.id);
    this.build();
    text('tasknote', this.t.note);
    const t = this.t; this.ui.taskUi(); this.sync();
    if (TENSE.has(this.id)) app.sound?.score('galaxy', this.id === 'plan' ? 0 : 0.7);
    if (P.view === 'map') { app.setView('map'); this.ready = Promise.resolve(); this.frameMap(true); app.sfx('warp', 0.6); }
    else {
      app.sfx(this.id === 'curse' ? 'crisis' : 'radiant', 0.5);
      const was = this.ui.c.stage, st = P.stage ? { seed: was.seed, ...P.stage, key: P.stage.space === was.space && P.stage.kind === was.kind ? was.key : 'piece:' + this.id } : was;
      if (st.dio) app.stage.dio.state = {};
      this.loading = true;
      this.ready = app.stageFor(st).then(ok => {
        if (this.t !== t) return;
        this.loading = false;
        if (!ok) { this.V.flat = true; }
        if (st.dio && ok) { app.stage.dio.state = {}; this.drive(); }
        if (this.id === 'curse' && ok) this.aimCurse();
        this.measure(); this.sync();
      });
    }
    app.layout(); this.stamp = app.lay.stamp; this.measure(); this.sync();
  }
  close() {
    if (!this.t) return;
    this.release();
    const st = this.app.stage;
    this.app.sound?.hum(0); if (TENSE.has(this.id)) this.app.sound?.score('chronicle');
    if (this.id === 'curse') { st.space.camPath = null; st.space.focus = 0; this.camPath = null; }
    if (this.P.stage?.dio) st.dio.spent = true;
    this.t = null; this.loading = false; this.box.replaceChildren(); show(this.box, false); show(this.cv, false);
    $('task').classList.remove('playing'); delete $('task').dataset.piece; delete document.body.dataset.piece;
    for (const k of ['prog', 'live', 'phase']) delete $('task').dataset[k];
    this.c.clearRect(0, 0, this.cv.width, this.cv.height);
  }

  // ---------------------------------------------------------------- layout
  measure() {
    const W = innerWidth, H = innerHeight, f = this.app.lay.free, dpr = Math.min(2, devicePixelRatio || 1);
    if (this.cv.width !== Math.round(W * dpr) || this.cv.height !== Math.round(H * dpr)) { this.cv.width = Math.round(W * dpr); this.cv.height = Math.round(H * dpr); }
    this.dpr = dpr;
    const tall = this.app.lay.lay === 'tall', pad = tall || this.app.lay.compact ? 10 : 28;
    // Leave the strip where captions appear.
    const cap = tall ? 58 : this.app.lay.compact ? 52 : 84;
    const F = this.F = { x: f.l + pad, y: f.t + (tall ? cap : pad), w: Math.max(120, W - f.l - f.r - pad * 2), h: Math.max(120, H - f.t - f.b - (tall ? cap + pad : pad + cap)) };
    this.V.s = Math.max(0.7, Math.min(1.3, Math.min(F.w, F.h * 1.4) / 700));
    const D = this.app.stage.dio;
    // The transmuter stands clear of its gauge.
    const side = this.id === 'gold' ? (tall ? 44 : 70) : 0, low = this.id === 'record' ? (this.app.lay.compact ? 36 : 56) : 0, fw = F.w - side, fh = F.h - low;
    D.offsetX = -((F.x + fw / 2) - W / 2); D.offsetY = -((F.y + fh / 2) - H / 2); D.room = { w: fw / W, h: fh / H };
    if (this.id === 'record' && !this.t.won) {
      const at = D.clues();
      if (at) this.t.place(Object.fromEntries(Object.entries(at).map(([k, [x, y]]) => [k, [(x - F.x) / F.w, (y - F.y) / F.h]])), F.w / F.h);
      else this.t.asp = F.w / F.h;
    }
    if (this.P.view === 'map' && !this.t.won) this.frameMap();
  }
  // Names pinned beside the worlds in play: [sector, offset, colour].
  names() {
    const t = this.t, s = this.V.s;
    if (this.id === 'balance') return [[t.home, 36 * s, '#8fe4ff'], ...t.k.map(k => [k.id, 32 * s, k.push ? '#ff9a9a' : '#f0d49a'])];
    return [[t.foe, 34 * s + 24, '#ffb090'], [t.home, 32 * s, '#8fe4ff']];
  }
  // Fit the worlds in play into the free space, their long axis along its long side.
  frameMap(snap) {
    const G = this.app.stage.gal, P = this.task.at.map(i => SECTORS[i]);
    this.app.lay.measure();
    const f = this.app.lay.free, W = innerWidth, H = innerHeight, m = Math.min(70, Math.min(W, H) * 0.1), cap = this.app.lay.lay === 'tall' ? 30 : 40;
    const tall = this.app.lay.lay === 'tall', fw = Math.max(100, W - f.l - f.r - m * 2), fh = Math.max(100, H - f.t - f.b - m * 2 - cap);
    const xs = P.map(p => p.x), zs = P.map(p => p.z); let cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
    let sxx = 0, szz = 0, sxz = 0; for (const p of P) { const x = p.x - cx, z = p.z - cz; sxx += x * x; szz += z * z; sxz += x * z; }
    const ax = 0.5 * Math.atan2(2 * sxz, sxx - szz), k = 2 * Math.tan(G.cam.fov * Math.PI / 360) / H, pitch = 1.2, sp = Math.sin(pitch);
    let best = null;
    if (snap) this.turn = undefined;
    for (let n = 0; n < 24; n++) {
      // Once chosen, the bearing is kept, so that a change in the panel never spins the map.
      const yaw = this.turn ?? -ax + n * Math.PI / 12, co = Math.cos(yaw), si = Math.sin(yaw);
      const u = P.map(p => (p.x - cx) * co - (p.z - cz) * si), v = P.map(p => ((p.x - cx) * si + (p.z - cz) * co) * sp);
      const u0 = Math.min(...u), u1 = Math.max(...u), v0 = Math.min(...v), v1 = Math.max(...v);
      const dist = Math.max((u1 - u0) / (k * fw), (v1 - v0) / (k * fh));
      if (!best || dist < best.dist - 0.01) best = { yaw, dist, u: (u0 + u1) / 2, v: ((v0 + v1) / 2 + (tall ? -1 : 1) * cap / 2 * k * dist) / sp, co, si };
      if (this.turn !== undefined) break;
    }
    this.turn = best.yaw;
    cx += best.u * best.co + best.v * best.si; cz += -best.u * best.si + best.v * best.co;
    // Turn the short way round.
    const yaw = G.view.yaw + Math.atan2(Math.sin(best.yaw - G.view.yaw), Math.cos(best.yaw - G.view.yaw));
    G.vel.x = G.vel.z = 0;
    Object.assign(G.goal, { x: cx, z: cz, yaw, pitch, dist: Math.max(T.camMinDist, Math.min(T.camMaxDist, best.dist * 1.08)) });
    if (snap) { G.offsetX = G.tx || 0; G.offsetY = G.ty || 0; G.update(0, true); }
  }
  aimCurse() {
    const S = this.app.stage.space, bb = S.F.geo.cruiser.boundingBox; this.bb = bb;
    const len = (bb.max.z - bb.min.z) * 1.6, mid = (bb.max.z + bb.min.z) * 0.8;
    let last = null;
    this.camPath = S.camPath = (c, t) => {
      const F = this.F, W = innerWidth, H = innerHeight, tn = Math.tan(c.fov * Math.PI / 360), upright = F.h > F.w;
      // Seen more from the bow, and from higher, when the space is upright.
      const a = (upright ? 0.75 : 1.2) + Math.sin(t * 0.1) * 0.1 * this.app.prefs.motion + (this.t ? this.t.progress * 0.3 : 0);
      const dt = last === null ? 0 : Math.max(0, Math.min(0.1, t - last)); last = t;
      this.yaw = this.yaw === undefined ? a : this.yaw + (a - this.yaw) * (1 - Math.exp(-1.2 * dt));
      const lift = upright ? 0.75 : 0.34, across = len * Math.abs(Math.sin(this.yaw)), along = len * Math.abs(Math.cos(this.yaw)) * Math.sin(lift);
      const d = Math.max((across * 0.52 + len * 0.06) / (tn * c.aspect * F.w / W), (along * 0.55 + len * 0.18) / (tn * F.h / H)) + len * 0.1;
      c.position.set(Math.sin(this.yaw) * Math.cos(lift) * d, Math.sin(lift) * d, mid - Math.cos(this.yaw) * Math.cos(lift) * d); c.lookAt(0, 0, mid);
      S.offsetX = -((F.x + F.w / 2) - W / 2); S.offsetY = -((F.y + F.h / 2) - H / 2); S.focus = d;
    };
    this.yaw = undefined;
  }
  hull(i) {
    const S = this.app.stage.space, [, , u, v] = SYSTEMS[i], F = this.F;
    if (!S.hero || !this.bb || this.V.flat || this.app.stage.view !== 'space') return [F.x + F.w * (0.5 + u * 0.45), F.y + F.h * (0.5 - v)];
    const bb = this.bb, L = (bb.max.z - bb.min.z) / 2;
    _v.set(0, v * L, (bb.max.z + bb.min.z) / 2 + u * L).applyMatrix4(S.hero.matrixWorld).project(S.cam);
    return [(_v.x * 0.5 + 0.5) * innerWidth, (-_v.y * 0.5 + 0.5) * innerHeight];
  }

  // ---------------------------------------------------------------- controls
  btn(label, fn, o = {}) {
    const { cls = '', key, ...a } = o;
    const b = el('button' + cls, { ...a, onclick: e => fn(e, b) }, key && !this.app.touch ? el('kbd', key) : null, el('span', label));
    return b;
  }
  // Answers on the press itself, for anything timed.
  tap(label, fn, o = {}) {
    const b = this.btn(label, e => { if (!e.detail && !b.pressed) fn(); b.pressed = false; }, o);
    b.addEventListener('pointerdown', e => { if (e.button === 0 && !this.app.paused) { b.pressed = true; this.pressed = b; fn(); } });
    b.addEventListener('keydown', () => { b.pressed = false; });
    b.addEventListener('pointerup', () => setTimeout(() => { b.pressed = false; }, 400));
    return b;
  }
  hold(label, k, o = {}) {
    const press = () => { if (this.app.paused || !this.t || this.t.won) return; this.held[k] = true; b.classList.add('on'); this.steer(); this.handle(); };
    const off = () => { if (this.held[k]) { this.held[k] = false; this.steer(); } b.classList.remove('on'); };
    // A click with no press behind it, as from a screen reader, gives a short push.
    const b = this.btn(label, e => { if (!b.pressed && !e.detail) { press(); this.pulse = { k, t: 0.3 }; } b.pressed = false; }, { ...o, cls: (o.cls || '') + '.hold' });
    b.setAttribute('data-game-controls', '');
    b.addEventListener('pointerdown', e => { if (e.button > 0) return; b.pressed = true; this.pressed = b; try { b.setPointerCapture(e.pointerId); } catch { /* synthetic */ } press(); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, off);
    const isKey = e => ['Space', 'Enter', 'NumpadEnter'].includes(codeOf(e));
    b.addEventListener('keydown', e => { if (!isKey(e)) return; e.preventDefault(); e.stopPropagation(); if (!e.repeat) { b.pressed = true; press(); } });
    b.addEventListener('keyup', e => { if (!isKey(e)) return; e.preventDefault(); off(); });
    b.addEventListener('blur', off);
    return b;
  }
  build() {
    const t = this.t, U = this.U = {}, go = (a, v) => () => this.act(a, v);
    const head = (label) => { U.big = el('b.big'); U.sub = el('span.lbl', label); return el('div.thead', U.sub, U.big); };
    const meter = (k, label, col) => { U[k] = stat(label, col); return U[k].row; };
    U.how = el('p.how', HOW[this.id][this.app.touch ? 1 : 0]);
    const kids = [U.how], row = (...b) => el('div.trow', ...b);
    const begin = label => (U.begin = this.btn(label, go('begin'), { cls: '.primary', id: 'tbegin', key: 'Enter' }));
    switch (this.id) {
      case 'plan':
        kids.push(head('Years of darkness'), meter('m', 'The Plan', C.CYAN), row(begin('Begin'), this.hold('▲ Up', 'up', { 'aria-label': 'Steer up' }), this.hold('▼ Down', 'down', { 'aria-label': 'Steer down' })));
        break;
      case 'logic':
        U.list = CLAUSES.map(([s], i) => { const b = this.btn(s, go('strike', i), { cls: '.clause', 'data-i': i, key: i + 1 }); b.onpointerenter = b.onfocus = () => { this.V.hover = i; }; b.onpointerleave = b.onblur = () => { this.V.hover = -1; }; return b; });
        kids.push(meter('m', 'Struck out', C.CYAN), el('div.clauses.scroll', U.list));
        break;
      case 'balance':
        U.list = t.k.map((k, i) => { const b = this.tap(k.name, go('rouse', i), { cls: '.realm', key: i + 1, 'data-i': i, style: `--c:${this.V.color(k.id)}` }); b.append(el('small'), el('div.bar', el('i'))); return b; });
        kids.push(meter('m', 'Balance', C.GREEN), row(begin('Begin')), el('div.tgrid', U.list));
        break;
      case 'curse':
        U.pips = SYSTEMS.map(([n]) => el('span', n));
        kids.push(el('div.pips', U.pips), row(U.main = this.tap('Lock the relay', go('lock'), { cls: '.primary.wide', id: 'tmain', key: 'Space' })));
        break;
      case 'gold':
        U.toggle = this.btn('Steady feed', go('toggle'), { id: 'ttoggle', 'aria-pressed': 'false', title: 'Switch the feed on or off without holding', key: 'F' });
        kids.push(meter('m', 'Gold', '#ffc94d'), meter('heat', 'Overheat', C.RED), row(U.main = this.hold('Hold to feed power', 'feed', { cls: '.primary.wide', id: 'tmain', key: 'Space' }), U.toggle));
        break;
      case 'record':
        U.seek = row(this.hold('◀ Back', 'left', { 'aria-label': 'Rewind' }), this.hold('Forward ▶', 'right', { 'aria-label': 'Forward' }));
        U.pan = el('div.tpad', [['◀', 'left', 'Lens left'], ['▲', 'up', 'Lens up'], ['▼', 'down', 'Lens down'], ['▶', 'right', 'Lens right']].map(([g, k, l]) => this.hold(g, k, { 'aria-label': l })));
        kids.push(meter('m', 'Glint', C.CYAN), U.seek, U.pan, row(U.main = this.btn('Freeze frame', go('take'), { cls: '.primary.wide', id: 'tmain', key: 'Enter' })));
        break;
      case 'embargo':
        U.demand = el('div.demand', { hidden: true }, el('span.lbl.warn', 'Sutt demands an offensive'), el('div.bar', U.dbar = el('i')),
          row(this.btn('Hold firm', go('hold'), { id: 'thold', key: '1' }), this.btn('Launch the offensive', go('attack'), { id: 'tattack', key: '2' })));
        kids.push(head('The embargo holds'), meter('m', 'Korell', '#ff9a6a'), meter('r', 'Terminus', C.CYAN), U.demand,
          row(begin('Begin'), U.main = this.tap('Recall smuggler', go('recall'), { id: 'tmain', key: 'Space' }), U.aid = this.btn('Open new markets', go('aid'), { id: 'taid', key: 'M' })));
        break;
    }
    this.box.replaceChildren(...kids);
  }
  sync() {
    const t = this.t, U = this.U; if (!t) return;
    const dis = (b, off) => { const v = String(!!off); if (b.getAttribute('aria-disabled') !== v) b.setAttribute('aria-disabled', v); };
    if (U.begin) show(U.begin, !t.live);
    show(U.how, !t.won && (this.id === 'record' || this.id === 'gold' || !(t.live && (t.t > 12 || t.progress > 0.3) && this.app.lay.compact)));
    switch (this.id) {
      case 'plan': {
        this.V.years = this.V.years === undefined ? t.years : this.V.years + (t.years - this.V.years) * (1 - Math.exp(-5 * this.V.dt));
        text(U.big, fmt(Math.abs(this.V.years - t.years) < 20 ? t.years : Math.round(this.V.years / 10) * 10)); U.m.set(t.progress, `${t.g}/${t.gates.length}`); break;
      }
      case 'logic':
        U.m.set(t.progress, `${t.struck}/${t.empty}`);
        U.list.forEach((b, i) => { const k = t.cut[i]; b.classList.toggle('cut', k === 1); b.classList.toggle('kept', k === 2); b.classList.toggle('want', t.mark === i); dis(b, k); });
        break;
      case 'balance':
        U.m.set(t.progress, `${t.months}/6`);
        U.list.forEach((b, i) => { const k = t.k[i]; b.classList.toggle('foe', k.push); dis(b, k.cool > 0 || (!k.push && !t.threats.length)); text(b.children[b.children.length - 2], k.push ? '▲ advancing' : k.cool > 0 ? 'waiting' : t.won || !t.threats.length ? 'holding' : 'rouse'); bar(b.lastChild.firstChild, k.r); b.classList.toggle('want', !t.won && (t.assist || t.checks === 0) && i === t.best()); });
        break;
      case 'curse':
        U.pips.forEach((p, i) => { p.classList.toggle('got', i < t.i); p.classList.toggle('now', i === t.i); });
        dis(U.main, t.rest > 0 || t.won); U.main.classList.toggle('now', t.rest <= 0 && !t.won && t.inside);
        break;
      case 'gold':
        U.m.set(t.fill, Math.round(t.fill * 100) + '%'); U.heat.set(t.burn, t.stall > 0 ? 'cut' : Math.round(t.burn * 100));
        if (U.toggle.getAttribute('aria-pressed') !== String(!!this.latched)) U.toggle.setAttribute('aria-pressed', String(!!this.latched)); dis(U.main, t.stall > 0);
        break;
      case 'record':
        show(U.seek, !t.phase); show(U.pan, !!t.phase); show(U.m.row, !t.phase);
        U.m.set(t.glint, t.glint > 0.6 ? 'here' : t.glint > 0 ? 'near' : '—');
        text(U.main.lastChild, t.phase ? 'Enlarge' : 'Freeze frame');
        if (t.phase) text(U.how, HOW2[this.app.touch ? 1 : 0]);
        break;
      case 'embargo': {
        const mo = Math.floor(t.years * 12); text(U.big, `${Math.floor(mo / 12)} yr ${mo % 12} mo`);
        U.m.set(t.korell); U.r.set(t.resolve); U.r.row.classList.toggle('low', t.resolve < 0.3);
        show(U.demand, t.demand > 0); if (t.demand > 0) bar(U.dbar, t.demand / (T.embargoDemandSec * t.ease));
        show(U.main, t.live); show(U.aid, t.live);
        dis(U.main, !t.ships.some(s => !s.back)); dis(U.aid, t.cool > 0); U.aid.classList.toggle('want', t.resolve < 0.35 && t.cool <= 0);
        break;
      }
    }
    show(this.box, !t.won);
    const box = $('task'); data(box, 'prog', t.progress.toFixed(2)); data(box, 'live', t.live ? 1 : 0); data(box, 'phase', t.won ? 'won' : t.phase ?? (t.live ? 'play' : 'ready'));
  }

  // ---------------------------------------------------------------- input
  act(a, v) {
    const t = this.t; if (!t || t.won || this.app.paused) return;
    if (a === 'toggle') { this.latched = !this.latched; if (this.latched) t.begin(); this.steer(); this.app.sfx('tick'); }
    else t.act(a, v);
    this.handle(); this.sync();
  }
  steer() {
    const t = this.t; if (!t) return;
    const K = this.keys, I = this.app.input, on = (k, ...codes) => !!this.held[k] || codes.some(c => K.has(c)) || [...K].some(c => I.action(c) === k);
    const x = (on('right', 'ArrowRight') ? 1 : 0) - (on('left', 'ArrowLeft') ? 1 : 0), y = (on('down', 'ArrowDown') ? 1 : 0) - (on('up', 'ArrowUp') ? 1 : 0);
    if (this.id === 'plan') t.act('steer', y);
    if (this.id === 'gold') t.act('feed', !!(this.held.feed || this.ptr != null || K.has('Space') || K.has('Enter') || this.latched));
    this.handle();
    if (this.id === 'record') { if (t.phase) t.act('pan', [x, y]); else t.act('roll', x); }
  }
  release() { if (this.id === 'gold' && this.t) this.app.sound?.hum(0); this.keys.clear(); this.held = {}; this.ptr = null; this.latched = false; this.pulse = null; for (const b of this.box.querySelectorAll('.on')) b.classList.remove('on'); this.steer(); }
  // Returns true when the key belongs to the piece.
  key(e, repeat) {
    const t = this.t; if (!t || t.won) return false;
    const code = e.code, a = this.app.input.action(code), n = /^(?:Digit|Numpad)([1-9])$/.exec(code), go = code === 'Enter' || code === 'NumpadEnter', sp = code === 'Space';
    const dir = /^Arrow/.test(code) || ['up', 'down', 'left', 'right'].includes(a);
    if (code === 'Escape') return false;
    if (dir && (this.id === 'plan' || this.id === 'record')) { this.keys.add(code); this.steer(); return true; }
    if (this.id === 'gold') {
      if (sp || go) { this.keys.add(sp ? 'Space' : 'Enter'); this.steer(); return true; }
      if (code === 'KeyF') { if (!repeat) this.act('toggle'); return true; }
      return dir;
    }
    if (repeat) return sp || go || !!n;
    if (!t.live && (go || sp)) { this.act('begin'); return true; }
    switch (this.id) {
      case 'curse': if (sp || go) { this.act('lock'); return true; } break;
      case 'record': if (sp || go) { this.act('take'); return true; } break;
      case 'balance': if (n && +n[1] <= 4) { this.act('rouse', +n[1] - 1); return true; } break;
      case 'logic': if (n && +n[1] <= CLAUSES.length) { this.act('strike', +n[1] - 1); return true; } break;
      case 'embargo':
        if (sp || go) { this.act('recall'); return true; }
        if (code === 'KeyM') { this.act('aid'); return true; }
        if (n && t.demand > 0 && +n[1] <= 2) { this.act(n[1] === '1' ? 'hold' : 'attack'); return true; }
        break;
    }
    return sp || go || !!n || dir;
  }
  local(e) { return [(e.clientX - this.F.x) / this.F.w, (e.clientY - this.F.y) / this.F.h]; }
  down(e) {
    const t = this.t; if (!t || t.won || this.ptr !== null || e.button > 0 || this.app.paused) return;
    this.ptr = e.pointerId; this.app.input.touch = e.pointerType !== 'mouse';
    try { this.cv.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
    const R = e.pointerType === 'mouse' ? T.trialPickPx : T.trialPickTouchPx, x = e.clientX, y = e.clientY;
    switch (this.id) {
      case 'plan': t.act('aim', this.local(e)[1]); break;
      case 'curse': this.act('lock'); break;
      case 'gold': this.steer(); break;
      case 'record':
        if (t.phase) { const [u, v] = this.local(e), again = Math.hypot((u - t.lx) * t.asp, v - t.ly) < t.reach * 0.6; t.act('lens', [u, v]); this.again = again; this.from = [e.clientX, e.clientY]; }
        else this.seek(e);
        break;
      case 'balance': {
        let best = -1, bd = R;
        this.V.spots.forEach((p, i) => { const d = Math.min(Math.hypot(p[0] - x, p[1] - y), Math.hypot(p[2] - x, p[3] - y) * 1.2); if (d < bd) { bd = d; best = i; } });
        if (best >= 0) this.act('rouse', best); else if (!t.live) this.act('begin');
        break;
      }
      case 'embargo': {
        let best, bd = R;
        for (const k in this.V.spots) { const p = this.V.spots[k], d = Math.hypot(p[0] - x, p[1] - y); if (d < bd) { bd = d; best = +k; } }
        if (best !== undefined) this.act('recall', best);
        else if (!t.live) this.act('begin');
        else { const H = this.V.at(t.home); if (Math.hypot(H.x - x, H.y - y) < R * 0.8) this.act('aid'); }
        break;
      }
    }
    this.handle();
  }
  seek(e) { const K = this.V.track(this.F); this.t.act('scrub', (e.clientX - K.x) / K.w); }
  drag(e) {
    const t = this.t; if (!t || t.won) return;
    if (e.pointerId !== this.ptr) return;
    if (this.id === 'plan') t.act('aim', this.local(e)[1]);
    if (this.id === 'record') { if (t.phase) { t.act('lens', this.local(e)); if (Math.hypot(e.clientX - this.from[0], e.clientY - this.from[1]) > 12) this.again = false; } else this.seek(e); }
  }
  up(e) {
    if (e.pointerId !== this.ptr) return;
    this.ptr = null; const t = this.t; if (!t) return;
    if (this.id === 'gold') this.steer();
    // A second press on the lens enlarges.
    if (this.id === 'record' && t.phase && this.again && e.type === 'pointerup') this.act('take');
    this.again = false;
  }

  // ---------------------------------------------------------------- answers
  burst(x, y, c, n = 14, r = 60) {
    this.fx.push({ x, y, c, r: r * this.V.s, t: 0, life: 0.6, ring: true });
    if (!this.app.prefs.motion) return;
    for (let i = 0; i < (this.V.lite ? n / 2 : n); i++) { const a = Math.random() * 6.283, v = 80 + Math.random() * 220; this.fx.push({ x, y, c, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 2 + Math.random() * 2.5, t: 0, life: 0.5 + Math.random() * 0.4 }); }
  }
  where(e) {
    const t = this.t, F = this.F, V = this.V, mid = [F.x + F.w / 2, F.y + F.h / 2];
    switch (this.id) {
      case 'plan': return [F.x + t.x * F.w, F.y + t.y * F.h];
      case 'curse': return e.i !== undefined ? this.hull(e.i) : mid;
      case 'balance': { const p = V.spots[e.on ?? e.i]; return p ? [p[2], p[3]] : mid; }
      case 'record': return t.phase && e.i !== 0 ? [F.x + t.lx * F.w, F.y + t.ly * F.h] : mid;
      case 'embargo': { if (e.ship && V.spots[e.i]) return V.spots[e.i]; const p = V.at(e.aid || e.held || !(e.leak || e.attack) ? t.home : t.foe); return [p.x, p.y]; }
      default: return mid;
    }
  }
  bark(k) {
    const c = this.ui.c, line = this.P.say[k], V = this.app.voice, urgent = /^(s\d|found|y1|start)$/.test(k);
    if (!urgent && (this.V.time - this.barkAt < T.trialBarkGapSec || (V?.busy && V.tag === 'bark'))) return;
    this.barkAt = this.V.time;
    const list = clips(packOf(c.ch.i), `${c.b}.s_${k}`, { t: line[2], k: 'bark', room: 0.4 });
    if (V?.play(list, { delay: 0.05, tag: 'bark', done: heard => { if (!heard && this.t && !this.t.won) this.caption(line); } })) return;
    this.caption(line);
  }
  // Without voices the line is still shown.
  caption([who, , line]) { this.app.toast(`${VOICES.cast.find(c => c[0] === who)?.[1] || who}: “${line}”`, false, 2 + line.length * 0.04); }
  handle() {
    const t = this.t, app = this.app, st = app.stage; if (!t) return;
    for (const e of t.events.splice(0)) {
      const [good, bad] = SOUND[this.id];
      switch (e.type) {
        case 'note': text('tasknote', e.note); break;
        case 'say': this.bark(e.k); break;
        case 'begin': app.sfx('select'); if (this.id === 'plan') text('tasknote', `First passage: ${t.gate.name}.`); if (this.id === 'balance') text('tasknote', 'Anacreon is advancing on Terminus.'); break;
        case 'wait': app.sfx('tick', 0.8); if (this.U.list?.[e.i]) retrigger(this.U.list[e.i], 'nope'); break;
        case 'beat': app.sfx('tick', 1); break;
        case 'threat': { const [x] = this.where(e); app.sfx('war', 0.35, (x / innerWidth - 0.5) * 1.2); text('tasknote', `${t.k[e.i].name} is advancing on Terminus.`); break; }
        case 'chime': app.sfx('ping', 0.5); break;
        case 'warn': { const [x] = this.where(e); app.sfx('refuse', 0.5, (x / innerWidth - 0.5) * 1.2); app.buzz(); break; }
        case 'spawn': app.sfx('tick', 0.6); break;
        case 'demand': app.sfx('crisis', 0.35); app.buzz(2); app.lay.due = true; break;
        case 'lapsed': app.sfx('poor', 0.6); break;
        case 'hit': {
          const [x, y] = this.where(e), pan = (x / innerWidth - 0.5) * 1.2;
          this.burst(x, y, this.id === 'gold' ? C.GOLD : this.id === 'curse' ? C.GOLD : C.CYAN);
          app.sfx('detail', 0.9, pan); app.sfx(good, e.ship ? 0.35 : 0.5, pan);
          app.buzz();
          if (this.id === 'curse') { st.shake(0.35); st.flash(0.08, 1, 0.8, 0.5); }
          if (this.id === 'balance') { this.V.beams.push({ i: e.i, on: e.on, a: 1 }); st.gal.ripple(t.k[e.i].id, C.GOLD, 6); }
          if (this.id === 'embargo' && (e.aid || e.held)) st.gal.ripple(t.home, C.CYAN, 8);
          if (this.id === 'record') { this.keys.clear(); this.held = {}; app.lay.due = true; }
          if (this.U.m) retrigger(this.U.m.row.lastChild, 'bump');
          break;
        }
        case 'miss': {
          const [x, y] = this.where(e);
          this.burst(x, y, C.RED, 10, 50); app.sfx(bad, 0.7); app.buzz(2); st.shake(this.id === 'logic' || this.id === 'record' ? 0.12 : 0.3);
          retrigger($('tasknote'), 'bad');
          if (this.U.list?.[e.i]) retrigger(this.U.list[e.i], 'nope');
          if (this.id === 'gold') { this.latched = false; this.steer(); }
          this.ui.c.slip(); this.ui.sync(); app.checkpoint();
          break;
        }
        case 'won': {
          this.release(); this.endT = app.quick ? 0.2 : T.trialEndSec * (this.id === 'record' || this.id === 'gold' ? 1.5 : 1);
          this.task.misses = Math.min(99, Math.max(this.task.misses, t.misses));
          this.ui.c.win(); app.checkpoint(); this.ui.sync();
          if (TENSE.has(this.id)) app.sound?.score('galaxy', 0);
          app.sfx(this.id === 'curse' ? 'power' : 'triumph', 0.7); st.flash(0.15, 1, 0.9, 0.7); if (this.id === 'curse') st.shake(0.6);
          const [x, y] = this.where({}); this.burst(x, y, C.GOLD, 36, 160);
          if (this.P.view === 'map') for (const i of this.task.at) st.gal.ripple(i, C.GOLD, 10);
          this.ui.taskUi();
          break;
        }
      }
    }
  }
  hint(free) {
    const t = this.t; if (!t || t.won) return;
    t.hint(free === true); this.task.misses = Math.min(99, Math.max(this.task.misses, t.misses)); this.app.sfx('ping');
    this.handle(); this.ui.sync(); this.app.checkpoint(); this.ui.taskUi();
  }
  drive() {
    const t = this.t, st = this.app.stage;
    if (this.id === 'gold') { Object.assign(st.dio.state, { live: t.live && t.stall <= 0, power: t.v, fill: t.fill, burn: t.burn, won: t.won }); this.app.sound?.hum(t.live && t.stall <= 0 && !t.won && !this.app.paused ? Math.max(0.05, t.v) : 0, t.burn); }
    if (this.id === 'record') Object.assign(st.dio.state, { pos: t.pos, glint: t.glint, won: t.won });
    if (this.id === 'curse' && st.view === 'space' && !this.loading && this.camPath) { st.space.setPower(t.power); if (st.space.hero && !st.space.camPath) this.aimCurse(); }
  }
  // For tests and demonstrations: play well for `sec` seconds.
  autoplay(sec = 0.1) { const t = this.t; for (let i = 0; i < sec * 60 && t && !t.won; i++) { t.auto(); t.update(1 / 60); if (this.pointed) break; } this.handle(); this.drive(); this.sync(); }

  update(dt) {
    const t = this.t; if (!t) return;
    this.V.time += dt; this.V.dt = dt;
    if (this.pulse && (this.pulse.t -= dt) <= 0) { this.held[this.pulse.k] = false; this.pulse = null; for (const b of this.box.querySelectorAll('.on')) b.classList.remove('on'); this.steer(); }
    if (this.id === 'curse') t.held = !!this.app.voice?.busy && this.app.voice.tag === 'bark';
    if (!this.loading) t.update(dt);
    if (this.pointed && t.stuck && this.app.prefs.hints && FEEL.hints) this.hint(true);
    this.handle(); this.drive();
    for (const b of this.V.beams) b.a -= dt * 1.5; this.V.beams = this.V.beams.filter(b => b.a > 0);
    // Let the last words of the curse finish before the narrator speaks.
    if (this.endT > 0 && (this.endT -= dt) <= 0) {
      const V = this.app.voice;
      if (V?.busy && V.tag === 'bark' && !this.app.quick) this.endT = 0.2; else { this.endT = 0; this.ui.solved(); }
    }
    this.sync();
  }
  draw(dt) {
    const t = this.t; if (!t) return;
    // Once won, the frame holds still unless the window itself changes.
    if (this.app.lay.stamp !== this.stamp) { const same = this.stamp?.startsWith(`${innerWidth},${innerHeight},`); this.stamp = this.app.lay.stamp; if (!same) this.turn = undefined; if (!(t.won && same)) this.measure(); }
    const c = this.c; c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.clearRect(0, 0, innerWidth, innerHeight);
    if (this.loading) return;
    DRAW[this.id](c, t, this.F, this.V);
    this.fx = sparks(c, this.fx, dt);
  }
}
