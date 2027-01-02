// The interview at the apparatus: questions, live needles, the chart and the verdict.
import { $, h, fill, show, mode, layout } from './ui.js';
import { CATS, MARKS, trace } from '../core/vk.js';
import { T } from '../core/tuning.js';
import { record } from '../core/script.js';
import * as G from '../core/rpg.js';
import { TACTICS, DODGES, STOCK, asked, direct, plain } from '../core/voice.js';
import { Voices } from './voice.js';


export function drawGauges(cv, a, b, pa, pb) {
  const c = cv.getContext('2d'), W = cv.width, H = cv.height; c.clearRect(0, 0, W, H);
  [[a, pa, 'CAPILLARY', '#e58f7f'], [b, pb, 'PUPIL', '#7fc4d9']].forEach(([v, pk, name, col], i) => {
    const x = W * (0.25 + i * 0.5), y = H * 0.56, r = 70;
    const g = c.createRadialGradient(x, y - 20, 5, x, y, r); g.addColorStop(0, '#efe6d0'); g.addColorStop(1, '#b9ab8e');
    c.fillStyle = '#0a0908'; c.beginPath(); c.arc(x, y, r + 7, 0, 7); c.fill(); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    const ang = t => Math.PI * (0.8 + 1.4 * t);
    c.lineWidth = 7; c.strokeStyle = '#5d8a6a'; c.beginPath(); c.arc(x, y, r - 12, ang(0), ang(0.35)); c.stroke();
    c.strokeStyle = '#b23a2a'; c.beginPath(); c.arc(x, y, r - 12, ang(0.35), ang(1)); c.stroke();
    c.strokeStyle = '#2a241c'; c.lineWidth = 1.5;
    for (let k = 0; k <= 20; k++) { const t = ang(k / 20), l = k % 5 ? 6 : 12; c.beginPath(); c.moveTo(x + Math.cos(t) * (r - 18), y + Math.sin(t) * (r - 18)); c.lineTo(x + Math.cos(t) * (r - 18 - l), y + Math.sin(t) * (r - 18 - l)); c.stroke(); }
    c.fillStyle = '#2a241c'; c.font = '600 13px Cond, sans-serif'; c.textAlign = 'center'; c.fillText(name, x, y + 34);
    if (pk > 0) { const t = ang(pk); c.strokeStyle = col; c.lineWidth = 3; c.beginPath(); c.moveTo(x + Math.cos(t) * (r - 20), y + Math.sin(t) * (r - 20)); c.lineTo(x + Math.cos(t) * (r - 2), y + Math.sin(t) * (r - 2)); c.stroke(); }
    const t = ang(Math.max(-0.03, Math.min(1.03, v))); c.strokeStyle = '#15110d'; c.lineWidth = 3; c.beginPath(); c.moveTo(x - Math.cos(t) * 12, y - Math.sin(t) * 12); c.lineTo(x + Math.cos(t) * (r - 10), y + Math.sin(t) * (r - 10)); c.stroke();
    c.fillStyle = '#15110d'; c.beginPath(); c.arc(x, y, 6, 0, 7); c.fill();
    c.fillStyle = 'rgba(255,255,255,.12)'; c.beginPath(); c.ellipse(x - 18, y - 34, 40, 18, -0.4, 0, 7); c.fill();
  });
}

export function drawChart(cv, tr, upto, { guide = false, idle = 0, base = 0.12 } = {}) {
  const dpr = Math.min(2, devicePixelRatio || 1), W = Math.max(100, Math.round(cv.clientWidth * dpr)), H = Math.max(40, Math.round(cv.clientHeight * dpr));
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const c = cv.getContext('2d'); c.fillStyle = '#0d1210'; c.fillRect(0, 0, W, H);
  const span = T.vkLeadSec + T.vkWindowSec, X = t => (t + T.vkLeadSec) / span * W, Y = v => H - 6 * dpr - v * (H - 14 * dpr);
  if (tr) {
    c.fillStyle = guide ? 'rgba(111,183,173,.16)' : 'rgba(111,183,173,.07)'; c.fillRect(X(0), 0, X(T.vkReflexMaxSec) - X(0), H);
    if (guide) { c.fillStyle = 'rgba(224,164,88,.5)'; c.fillRect(0, Y(tr.base + T.vkFlatMax), W, dpr); }
  }
  c.strokeStyle = 'rgba(120,200,160,.10)'; c.lineWidth = 1; c.beginPath();
  for (let t = -0.5; t <= T.vkWindowSec; t += 0.5) { c.moveTo(X(t), 0); c.lineTo(X(t), H); }
  for (let v = 0.2; v < 1; v += 0.2) { c.moveTo(0, Y(v)); c.lineTo(W, Y(v)); } c.stroke();
  c.font = `${11 * dpr}px Cond, sans-serif`; c.textBaseline = 'top';
  if (!tr) {
    c.strokeStyle = 'rgba(229,143,127,.5)'; c.lineWidth = 1.5 * dpr; c.beginPath();
    for (let x = 0; x <= W; x += 4) c.lineTo(x, Y(base + Math.sin(x * 0.05 / dpr + idle * 3) * 0.01 + Math.sin(x * 0.013 + idle) * 0.01)); c.stroke();
    c.fillStyle = '#6f8a7c'; c.fillText('AWAITING QUESTION', 8 * dpr, 6 * dpr); return;
  }
  c.strokeStyle = 'rgba(255,255,255,.35)'; c.setLineDash([4 * dpr, 4 * dpr]); c.beginPath(); c.moveTo(X(0), 0); c.lineTo(X(0), H); c.stroke(); c.setLineDash([]);
  const low = W < 420 * dpr, clear = low ? X(0) + 40 * dpr : 0;
  c.fillStyle = '#8fa89a'; for (let t = 1; t < T.vkWindowSec; t += W < 260 * dpr ? 2 : 1) if (X(t) > clear) c.fillText(t + 's', X(t) + 3 * dpr, H - 14 * dpr);
  c.fillStyle = '#7fc4b0'; c.fillText('REFLEX', X(0) + 3 * dpr, low ? H - 14 * dpr : 4 * dpr);
  const n = Math.min(tr.s.length, Math.floor(upto * T.vkSampleHz));
  [['#7fc4d9', 1, [5 * dpr, 3 * dpr]], ['#f0917f', 0, []]].forEach(([col, ch, dash]) => {
    c.strokeStyle = col; c.lineWidth = 2 * dpr; c.setLineDash(dash); c.beginPath();
    for (let i = 0; i < n; i++) c.lineTo(i / tr.s.length * W, Y(tr.s[i][ch])); c.stroke();
  });
  c.setLineDash([]);
  if (n < tr.s.length && n > 0) { c.fillStyle = '#fff'; c.beginPath(); c.arc(n / tr.s.length * W, Y(tr.s[n - 1][0]), 3 * dpr, 0, 7); c.fill(); }
  if (H > 70 * dpr) { c.fillStyle = '#f0917f'; c.fillText('— BLUSH', 6 * dpr, 4 * dpr); c.fillStyle = '#7fc4d9'; c.fillText('- - EYE', 6 * dpr, 17 * dpr); }
}
export const chartOf = r => ({ s: trace(r), base: r.base });

// Keep the subject's face in the part of the screen the apparatus leaves clear.
// Top of the apparatus in the layouts where it changes height.
export function dockTop() { const d = $('vk-desk').getBoundingClientRect(); return Math.round(d.height ? d.top : $('vk-left').getBoundingClientRect().top); }
// A mouse wheel turns sideways strips.
export function sideways(el) { el.addEventListener('wheel', e => { if (el.scrollWidth > el.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { el.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false }); }
// Replace a strip's contents without losing its place.
export function refill(el, ...kids) { const x = el.scrollLeft, y = el.scrollTop; fill(el, ...kids); el.scrollLeft = x; el.scrollTop = y; }

export function frameSubject(stage, key, kind = 'close', cut = false) {
  const W = innerWidth, H = innerHeight, box = id => $(id).getBoundingClientRect(), tall = layout() === 'tall';
  const desk = box('vk-desk'), L = box('vk-left'), R = box('vk-side');
  // in portrait the transcript hangs from the top edge; allow for a typical exchange so the camera holds still
  const rail = box('rail'), inVk = $('rail').parentNode.id === 'vk-side';
  const top = tall ? Math.max(box('vk-mid').top, 56) + (H < 740 ? 80 : 100) + (inVk && $('hint').textContent ? Math.min(rail.height, 60) : 0) : layout() === 'short' ? 4 : 16;
  const bottom = Math.max(top + 100, desk.height ? desk.top : L.height ? L.top : H * 0.7);
  const band = tall ? Math.min(bottom - top, H * 0.36) : bottom - top, cx = tall || !L.width ? W / 2 : (L.right + R.left) / 2 - (layout() === 'short' ? 22 : 0);
  const span = tall || !L.width ? W : R.left - L.right - (layout() === 'short' ? 50 : 0);
  const eye = kind === 'eye';
  let size = (eye ? T.vkEyeFrameM : T.vkHeadFrameM * (tall && W >= 700 ? 0.85 : 1)) * H / band;
  if (!eye) size = Math.max(size, 0.3 * H / Math.max(span, 120));
  const y = (top + bottom) / 2 - band * (eye ? 0 : 0.05);
  stage.frame({ on: key, kind, size, minW: 0.3, ax: cx / W * 2 - 1, ay: 1 - y / H * 2, dof: eye ? 2.5 : 1.1 }, { cut });
  return dockTop();
}

// Drives the face from the same curve the needles follow.
export function perform(actor, r, t, s) {
  if (!actor) return;
  const i = Math.min(s.length - 1, Math.max(0, Math.floor((t + T.vkLeadSec) * T.vkSampleHz)));
  const cap = Math.max(0, s[i][0] - r.base), eye = Math.max(0, s[i][1] - r.base * 0.8);
  actor.face.blush = Math.min(1, cap * 1.8); actor.face.pupil = 0.34 + eye * 0.5 - (t > r.onset && t < r.onset + 0.15 && r.amp > 0.2 ? 0.12 : 0);
}

export class InterviewView {
  constructor(app) { this.app = app; this.g = [0, 0]; this.gv = [0, 0]; this.active = false; sideways($('vk-qs')); sideways($('vk-log')); }

  run(iv, o = {}) {
    this.iv = iv; this.o = o; this.s = iv.s; this.active = true; this.sel = -1; this.armed = null; this.known = new Set(iv.open.map(q => q.id)); this.cur = null; this.t = 0;
    const sh = this.app.sheet;
    this.caliper = o.tutorial || this.app.prefs.assist || G.hasPerk(sh, 'caliper');
    this.tells = G.hasPerk(sh, 'tells') || o.tutorial; this.second = G.hasPerk(sh, 'second') ? 1 : 0;
    this.key = o.key || this.s.who; this.actor = this.app.stage.actors.get(this.key);
    $('vk').dataset.live = ''; $('vk-heatl').textContent = 'Agitation'; show('vk'); mode('vk');
    $('vk-kicker').textContent = o.kicker || this.s.kicker || 'Voigt-Kampff empathy test';
    $('vk-name').textContent = this.s.name; $('vk-file').textContent = this.s.file || '';
    $('v-human').querySelector('small').textContent = this.s.release || 'Release'; $('v-android').querySelector('small').textContent = this.s.condemn || 'Retire';
    $('v-human').querySelector('b').textContent = 'Human'; $('v-android').querySelector('b').textContent = 'Android';
    fill($('vk-peers')); this.asker = this.s.asker || 'deckard'; this.them = this.s.voice || this.s.who;
    $('vk-q').textContent = ''; $('vk-a').textContent = ''; $('vk-tell').textContent = ''; $('vk-read').textContent = '';
    if (iv.restored) {
      for (const e of iv.log) e.ch = chartOf(e.r);
      if (iv.second === 0) this.second = 0;
      const e = iv.log.at(-1);
      if (e) { this.cur = { e, ch: e.ch, done: true }; $('vk-q').textContent = plain(e.q.text); $('vk-a').textContent = plain(e.q.answer); this.readout(e); }
    } else if (this.s.opener) this.exchange([], this.s.opener);
    for (const v of ['human', 'android']) $(`v-${v}`).onclick = () => this.verdict(v);
    $('vk-qs').scrollLeft = $('vk-qs').scrollTop = 0; this.fresh = new Set();
    this.ph = 'ask'; this.phase('ask'); this.refresh(); this.frame('close');
    if (o.tutorial) { this.app.hint('Begin with a Baseline question to see where the needles rest. Then try an Empathy question.', 9); this.frame(); }
    return new Promise(r => { this.done = r; });
  }
  frame(kind = this.zoom ? 'eye' : 'close') { if (this.actor && this.active) this.dock = frameSubject(this.app.stage, this.key, kind); }
  phase(p) { this.ph = p; $('vk').dataset.phase = p; show('vk-dodge', p === 'dodge'); }
  // The examiner speaks, then the subject answers. Returns the voice handle.
  exchange(mine, theirs, expr, k = 1) {
    const v = this.app.voices.queue([...mine.filter(Boolean).map(t => [this.asker, t]), [this.them, theirs]]);
    $('vk-a').textContent = plain(theirs);
    this.pendingFace = null;
    if (this.actor) {
      const d = theirs ? direct(theirs, expr) : null;
      if (v) this.actor.say(this.them === this.s.who ? d?.text : plain(mine.filter(Boolean).join(' ')), 0, Voices.lips(v, this.s.who));
      else this.actor.say(this.them === this.s.who ? d?.text : null);
      if (d?.expr && this.them === this.s.who) { if (v && v.parts.length > 1) this.pendingFace = [d.expr, k]; else this.actor.emote(d.expr, k); }
    }
    return v;
  }
  // Impatient examiners may cut a question short.
  hurry() { if (this.cur?.hold) { this.app.voices.stop(); this.release(); } }
  release() { this.cur.hold = null; $('vk').dataset.hold = ''; this.app.sound.play('ask'); }

  refresh() {
    const iv = this.iv, asking = this.ph === 'ask';
    $('vk-pat').textContent = iv.patience;
    $('vk-heat').style.width = `${Math.round(iv.heat * 100)}%`;
    $('vk-heatv').textContent = iv.heat > 0.75 ? 'Breaking' : iv.heat > 0.5 ? 'Heated' : iv.heat > 0.25 ? 'Uneasy' : 'Calm';
    if (this.actor) { this.actor.face.sweat = iv.heat * 0.8; this.actor.darting = iv.heat > 0.6; }
    let open = iv.over ? [] : iv.open;
    for (const q of open) if (!this.known.has(q.id)) this.fresh.add(q.id);
    // on a phone the list runs sideways, so newly opened questions lead it
    if (layout() === 'tall' && this.fresh.size) { open = [...open.filter(q => this.fresh.has(q.id)), ...open.filter(q => !this.fresh.has(q.id))]; if (open.some(q => !this.known.has(q.id))) $('vk-qs').scrollLeft = 0; }
    refill($('vk-qs'), open.map(q => {
      const C = CATS[q.cat], fresh = !this.known.has(q.id);
      return h('button', { class: `q${fresh ? ' new' : ''}`, 'data-q': q.id, disabled: !asking || iv.patience <= 0, title: `${plain(q.text)}\n\n${C.hint}`, onclick: () => this.ask(q.id) },
        h('i', { class: `ic c-${q.cat}` }, C.icon), h('span', {}, q.label, h('small', { class: `c-${q.cat}` }, C.name + ((q.cost || 1) > 1 ? ` · costs ${q.cost}` : '') + (q.cost === 0 ? ' · free' : ''))));
    }));
    if (asking) open.forEach(q => this.known.add(q.id));
    const tac = (id, name, tip) => h('button', { 'data-t': id, title: tip, disabled: !asking || !iv.uses[id] || !!iv.over, 'aria-pressed': String((id === 'press' && iv.pressed) || (id === 'steady' && iv.calmed)), onclick: () => this.tactic(id) }, `${name} ${iv.uses[id] || ''}`);
    fill($('vk-tactics'), tac('reassure', 'Reassure', 'Lower agitation and gain one more question.'), tac('press', 'Press', 'Amplify the next response. Raises agitation.'),
      tac('steady', 'Steady', 'Clear the noise from the next reading.'),
      h('button', { 'data-t': 'eye', 'aria-pressed': String(!!this.zoom), title: 'Look closely at the eye (Z)', onclick: () => this.toggleZoom() }, 'Eye'),
      this.second ? h('button', { 'data-t': 'second', disabled: !asking || !iv.log.length, title: 'Check your latest mark', onclick: () => this.check() }, 'Verify') : null);
    $('vk-lean').style.left = `${50 + Math.max(-1, Math.min(1, iv.lean / 4)) * 48}%`;
    refill($('vk-log'), iv.log.map((e, i) => h('li', {}, h('button', { class: i === this.sel ? 'sel' : '', title: 'Review this trace and change your mark', onclick: () => this.review(i) },
      h('span', {}, h('i', { class: `c-${e.q.cat}`, style: 'font-style:normal' }, CATS[e.q.cat].icon + ' '), e.q.label),
      h('em', { class: e.w > 0 ? 'w-h' : e.w < 0 ? 'w-a' : 'w-n' }, `${MARKS[e.mark].icon} ${MARKS[e.mark].name}${e.w > 0 ? ' ▸H' : e.w < 0 ? ' ◂A' : ''}`)))));
    const can = iv.canJudge && asking;
    for (const v of ['human', 'android']) { const b = $(`v-${v}`); b.disabled = !can; b.classList.toggle('arm', this.armed === v); }
    $('vk-need').textContent = this.armed ? `Press again to confirm: ${this.armed}.` : iv.over === 'broke' ? 'The subject has broken off. Decide now.' : iv.over ? 'The interview is over. Decide now.' :
      !iv.canJudge && asking ? `${iv.minQ - iv.log.length} more reading${iv.minQ - iv.log.length > 1 ? 's' : ''} before a verdict.` : iv.exhausted ? 'No questions left. Give your verdict.' : '';
    const d = $('vk').dataset; d.sel = this.sel >= 0 ? '1' : ''; d.wait = !iv.canJudge && asking ? '1' : ''; d.armed = this.armed ? '1' : '';
    this.marks();
    if (layout() !== 'wide' && this.ph !== 'done' && dockTop() !== this.dock) this.frame();
    if (asking && this.active) this.app.saveInterview?.({ ...iv.snapshot(), second: this.second });
  }
  marks() {
    const live = this.ph === 'read', ready = live && this.t >= T.vkReadLockSec, edit = this.ph === 'ask' && this.sel >= 0;
    if (live && this.cur?.hold) { fill($('vk-marks'), h('div', { class: 'lbl' }, 'Asking'), h('button', { id: 'vk-hurry', onclick: () => this.hurry() }, h('span', {}, '▸▸'), 'Skip to reading')); return; }
    fill($('vk-marks'), h('div', { class: 'lbl' }, edit ? 'Revise mark' : 'Your reading'),
      Object.entries(MARKS).map(([id, m]) => h('button', { 'data-m': id, disabled: !(ready || edit), 'aria-pressed': edit ? String(this.iv.log[this.sel].mark === id) : undefined, onclick: () => this.mark(id) }, h('span', {}, m.icon), m.name)),
      edit ? h('button', { id: 'vk-back', onclick: () => this.review(this.sel) }, 'Done') : null);
  }
  toggleZoom() { this.zoom = !this.zoom; this.frame(this.zoom ? 'eye' : 'close'); this.app.sound.play('click'); this.refresh(); }
  check() {
    const e = this.iv.log[this.sel >= 0 ? this.sel : this.iv.log.length - 1]; this.second = 0;
    this.app.toast(e.right ? `<b>Verified.</b> ${e.q.label} was read correctly.` : `<b>Misread.</b> ${e.q.label} was ${MARKS[e.r.kind].name}. Corrected.`);
    if (!e.right) this.iv.remark(this.iv.log.indexOf(e), e.r.kind);
    this.refresh();
  }
  tactic(id) {
    if (!this.iv.tactic(id)) { this.app.sound.play('deny'); return; }
    this.app.sound.play(id === 'press' ? 'swell' : 'emp');
    const L = [TACTICS[id][0], id === 'reassure' ? this.s.calm || TACTICS[id][1] : id === 'press' ? this.s.pressed || TACTICS[id][1] : ''];
    $('vk-q').textContent = plain(L[0]); $('vk-tell').textContent = '';
    this.exchange([L[0]], L[1]);
    this.actor?.react(id === 'press' ? 'angry' : 'calm', 0.7);
    if (this.iv.over) this.ended();
    this.sel = -1; this.cur = null; this.refresh();
  }

  ask(id) {
    if (this.ph !== 'ask') return;
    const res = this.iv.ask(id); if (!res) { this.app.sound.play('deny'); return; }
    this.armed = null; this.sel = -1; this.app.hint('');
    $('vk-q').textContent = plain(res.q.text); $('vk-tell').textContent = '';
    if (res.evade) return this.dodge(res);
    this.start(res);
  }
  dodge({ evade, q }) {
    this.phase('dodge'); this.cur = null; this.app.sound.play('deny');
    this.exchange([asked(q)], evade.text, evade.expr || 'wary');
    const opts = evade.options || DODGES;
    fill($('vk-dodge'), opts.map((d, i) => {
      const locked = d.need && !G.passes(this.app.sheet, d.need[0], d.need[1]) && !this.app.prefs.assist;
      return h('button', { class: 'opt', disabled: locked, onclick: () => this.handle(d) }, h('span', { class: 'k' }, i + 1),
        d.need ? h('span', { class: 'chk' }, `${G.STATS[d.need[0]].name} ${d.need[1]}`) : null, h('span', {}, d.t),
        h('span', { class: 'end' }, d.ok ? (d.heat > 0.1 ? 'angers' : d.cost ? `−${d.cost}` : '') : `skip${d.cost ? ` −${d.cost}` : ''}`));
    }));
    this.refresh();
  }
  handle(d) {
    this.app.sound.play('select');
    if (d.sets) this.iv.flags.add(d.sets);
    const res = this.iv.handle(d.ok, d);
    if (res) { if (d.say) $('vk-q').textContent = `${plain(d.say)} ${plain(res.q.text)}`; this.start(res, d.say); }
    else { this.actor?.emote(this.rest()); if (d.say) $('vk-q').textContent = plain(d.say); this.exchange([d.say], d.reply || STOCK.skip); this.phase('ask'); if (this.iv.over) this.ended(); this.refresh(); }
  }
  rest() { return this.s.rest || (this.iv.heat > 0.6 ? 'wary' : 'neutral'); }
  start(e, lead) {
    this.cur = { e, ch: chartOf(e.r), spoke: false, felt: false }; this.t = -T.vkLeadSec * 0.5; e.ch = this.cur.ch;
    this.phase('read'); $('vk-read').textContent = '';
    this.actor?.emote(this.rest());
    // The clock on the trace starts as the question lands.
    const v = this.exchange([lead, asked(e.q)], '');
    if (v) { this.cur.hold = v; $('vk').dataset.hold = '1'; } else this.app.sound.play('ask');
    this.unlocked = false; this.refresh();
  }
  speak() {
    const { e } = this.cur, q = e.q; this.cur.spoke = true;
    this.exchange([], q.answer, q.expr, 0.85);
    if (q.tell && (this.tells || q.loud || G.stat(this.app.sheet, 'eye') >= (q.eyeReq || 3))) $('vk-tell').textContent = q.tell;
    else if (this.tells && e.r.kind !== 'flat') $('vk-tell').textContent = e.r.kind === 'late' ? 'The reaction arrives a beat after the words.' : 'The reaction is there before the words.';
  }
  review(i) {
    if (this.ph !== 'ask') return;
    this.sel = this.sel === i ? -1 : i; this.app.sound.play('tick');
    const e = this.iv.log[i];
    if (this.sel >= 0) { this.cur = { e, ch: e.ch, done: true }; $('vk-q').textContent = plain(e.q.text); $('vk-a').textContent = plain(e.q.answer); this.readout(e); }
    else { this.cur = null; $('vk-read').textContent = ''; }
    this.refresh();
  }
  readout(e) { $('vk-read').textContent = !this.caliper ? '' : e.r.kind === 'flat' ? 'no significant rise' : `onset ${e.r.onset.toFixed(2)}s · rise ${Math.round(Math.max(e.r.amp, e.r.eye) * 100)}`; }

  mark(m) {
    if (this.ph === 'ask' && this.sel >= 0) { this.iv.remark(this.sel, m); this.app.sound.play('mark'); if ($('vk-back')?.offsetParent) return this.review(this.sel); this.refresh(); return; }
    if (this.ph !== 'read' || this.t < T.vkReadLockSec) return;
    if (!this.cur.spoke) this.speak();
    const e = this.iv.mark(m); this.app.sound.play('mark');
    if (this.o.tutorial || this.app.prefs.assist && this.o.coach) {
      if (e.right) this.app.toast(`<b>Correct.</b> ${CATS[e.q.cat].name}: ${MARKS[m].name}.`, 'emp');
      else { this.app.toast(`That was <b>${MARKS[e.r.kind].name}</b>. ${e.r.kind === 'late' ? 'The rise came well after the shaded window.' : e.r.kind === 'flat' ? 'The trace never cleared the line.' : 'The rise began inside the shaded window.'}`, 'cold', 5); this.iv.remark(this.iv.log.length - 1, e.r.kind); }
    }
    if (e.q.after_ && !this.iv.over) this.app.hint(e.q.after_, 6);
    if (this.o.tutorial && this.iv.log.length === 1) this.app.hint('A human reflex starts inside the shaded band. A rise that comes later, or not at all, points to an android.', 8);
    if (this.o.tutorial && this.iv.log.length === 3) this.app.hint('Decoys harm nothing, so expect Flat. When your notes lean one way, give a verdict.', 8);
    this.cur.done = true; this.phase('ask');
    if (this.actor) { this.actor.face.blush = 0; this.actor.face.pupil = 0.36; this.actor.emote(this.rest()); }
    if (e.q.stop) { this.iv.over = 'stopped'; }
    if (this.iv.over) this.ended();
    this.refresh();
    const log = $('vk-log'); log.scrollTop = log.scrollHeight; log.scrollLeft = log.scrollWidth;
  }
  ended() {
    const txt = this.iv.over === 'broke' ? this.s.breaks || STOCK.breaks : this.s.stops;
    if (txt) this.exchange([], txt);
    if (this.iv.over === 'broke') { this.actor?.emote('angry'); this.app.sound.play('sting'); this.app.stage.shake(0.25); }
  }
  verdict(v) {
    if (this.ph !== 'ask' || !this.iv.canJudge) return;
    if (this.armed !== v) { this.armed = v; this.app.sound.play('click'); this.refresh(); return; }
    this.finish(v);
  }
  async finish(v) {
    const iv = this.iv, res = iv.judge(v), rec = record(iv, res);
    this.phase('done'); this.app.hint('');
    if (this.actor) { this.actor.face.blush = 0; this.actor.face.sweat = 0; this.actor.face.pupil = 0.36; this.actor.darting = false; }
    this.app.sound.play('stamp');
    this.close();
    if (!this.o.silent) await this.app.verdictCard(this.s, iv, res, this.o);
    this.done({ ...rec, result: res });
  }
  close() { if (this.active) { this.app.voices.stop(); this.actor?.say(null); } $('vk').dataset.hold = ''; this.active = false; this.zoom = false; show('vk', false); }

  key_(code) {
    const n = /^(Digit|Numpad)(\d)$/.exec(code)?.[2];
    if (code === 'KeyZ') return this.toggleZoom();
    if (this.cur?.hold && (code === 'Space' || code === 'Enter')) return this.hurry();
    if (this.ph === 'read' && n >= 1 && n <= 3) return this.mark(Object.keys(MARKS)[n - 1]);
    if (this.ph === 'dodge' && n) return $('vk-dodge').children[n - 1]?.click();
    if (this.ph === 'ask') {
      if (n) { if (this.sel >= 0 && n <= 3) return this.mark(Object.keys(MARKS)[n - 1]); return $('vk-qs').children[(n === '0' ? 10 : +n) - 1]?.click(); }
      if (code === 'KeyH') this.verdict('human'); if (code === 'KeyR') this.verdict('android');
    }
  }

  update(dt) {
    if (!this.active) return;
    this.idle = (this.idle || 0) + dt;
    if (this.pendingFace && (!this.app.voices.speaking || this.app.voices.cur.part()?.who === this.them)) { this.actor?.emote(...this.pendingFace); this.pendingFace = null; }
    let a = 0.1 + Math.sin(this.idle * 2) * 0.01, b = 0.08, pa = 0, pb = 0;
    const speed = this.app.fast ? 8 : 1;
    if (this.cur) {
      const { e, ch } = this.cur;
      if (this.ph === 'read') {
        if (this.cur.hold) { const v = this.cur.hold; if (v.done() || v.time() >= v.dur - T.vkLeadSec * 0.5) { this.release(); this.marks(); } }
        if (!this.cur.hold) this.t += dt * speed * 1.15;
        const r = e.r, sayAt = e.q.delay ?? (r.kind === 'late' ? Math.max(0.5, r.onset - 0.5) : 0.55);
        if (!this.cur.felt && this.t >= r.onset && r.kind !== 'flat') {
          this.cur.felt = true; this.app.sound.play('beat', 0.5 + r.amp);
          const felt = e.q.felt || { animal: 'flinch', social: 'angry', self: 'fear', trap: 'shock', probe: 'nervous', bait: 'flinch' }[e.q.cat] || 'flinch';
          this.actor?.react(felt, Math.min(1, r.amp * 1.5)); if (this.actor && r.amp > 0.4) this.actor.recoil = r.amp * 0.5;
        }
        if (!this.cur.spoke && this.t >= sayAt) this.speak();
        perform(this.actor, r, this.t, ch.s);
        if (!this.unlocked && this.t >= T.vkReadLockSec) { this.unlocked = true; this.marks(); }
        if (this.t > Math.max(2.2, r.onset + 0.6)) this.readout(e);
        const i = Math.min(ch.s.length - 1, Math.max(0, Math.floor((this.t + T.vkLeadSec) * T.vkSampleHz)));
        [a, b] = ch.s[i];
        for (let k = 0; k < i; k += 2) { pa = Math.max(pa, ch.s[k][0]); pb = Math.max(pb, ch.s[k][1]); }
        drawChart($('vk-chart'), ch, this.t + T.vkLeadSec, { guide: this.caliper });
      } else drawChart($('vk-chart'), ch, 99, { guide: this.caliper });
    } else drawChart($('vk-chart'), null, 0, { idle: this.idle });
    needles(this, a, b, pa, pb, dt);
  }
}

export function needles(v, a, b, pa, pb, dt) {
  [a, b].forEach((x, i) => { const k = T.vkNeedleSpring * 10, d = 2 * Math.sqrt(k) * T.vkNeedleDamp, s = Math.min(dt, 0.033); v.gv[i] += ((x - v.g[i]) * k - v.gv[i] * d) * s; v.g[i] += v.gv[i] * s; });
  const cv = $('vk-gauges'); if (cv.offsetParent) drawGauges(cv, v.g[0], v.g[1], pa, pb);
}
