// The heads-up display. Text stays at the edges; only wordless marks float over the world.
import { CAST, VOICES } from '../core/vocab.js';
import { clamp } from '../core/util.js';

export const $ = id => document.getElementById(id);
const set = (el, t) => { if (el._t !== t) { el._t = t; el.textContent = t; } };
const show = (el, on) => { if (el.hidden === !!on) el.hidden = !on; };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const WORDS = { perfect: ['Nailed it!', 'Killed!', 'Bravo!', 'Showstopper!'], good: ['Nice!', 'Solid!', 'Got a laugh'], ok: ['Meh.', 'It’ll do', 'Polite cough'], miss: ['Bombed!', 'Oof.', 'Crickets'] };
const MARK = { target: '#ffc93c', foe: '#ff6a5a', warn: '#ff3b30', goal: '#ffc93c', ally: '#6dff7a' };

export class Hud {
  constructor(ctl, prefs) {
    this.ctl = ctl; this.prefs = prefs;
    for (const id of ['hud', 'touch', 'stickzone', 'where', 'goal', 'count', 'bars', 'bucks', 'judge', 'toasts', 'timer', 'titlecard', 'tcTitle', 'tcSub', 'screenbox', 'hint', 'panel', 'choices', 'prompt', 'cue', 'cueRing', 'cueText', 'subs', 'subWho', 'subText', 'keys', 'skip', 'slate', 'slateWhy', 'barT', 'barB', 'over']) this[id] = $(id);
    this.ctx = this.over.getContext('2d'); this.tb = [...document.querySelectorAll('.tb')];
    this.btn = 'a';
    ctl.bindButton(this.prompt, () => this.btn); ctl.bindButton(this.cue, () => this.btn); ctl.bindButton(this.skip, () => 'skip');
    this.barEls = [];
  }
  resize(w, h) { this.w = w; this.h = h; const d = Math.min(devicePixelRatio || 1, 2); this.over.width = w * d; this.over.height = h * d; this.dpr = d; }
  open(on) { show(this.hud, on); if (!on) { this.ctx.clearRect(0, 0, this.over.width, this.over.height); this.barT.style.height = this.barB.style.height = '0'; this.toasts.textContent = ''; } }
  toast(text, kind = '') { const t = el('div', 'toast ' + kind, text); this.toasts.append(t); while (this.toasts.children.length > 3) this.toasts.firstChild.remove(); setTimeout(() => t.remove(), 3300); }
  pop(e, cls) { e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); }

  event(e, g) {
    if (e.type === 'toast') this.toast(e.text, e.kind);
    else if (e.type === 'caption') this.toast(e.text);
    else if (e.type === 'goal') this.pop(this.goal, 'new');
    else if (e.type === 'award' && e.n >= 100) this.pop(this.bucks, 'bump');
    else if (e.type === 'rate') {
      const w = WORDS[e.r]; this.judge.className = e.r; this.judge.textContent = w[(Math.random() * w.length) | 0];
      if (e.streak > 2) this.judge.append(el('small', '', `${e.streak} in a row`));
      this.pop(this.judge, 'show');
    }
  }

  update(g, V, dt) {
    const C = this.ctl, A = g.activity && (!g.cutscene || g.activity.def.inCut) ? g.activity : null, s = A?.s, touch = C.device === 'touch';
    const bars = Math.round(g.grade.bars * this.h * 0.07); if (bars !== this._b) { this._b = bars; this.barT.style.height = this.barB.style.height = bars + 'px'; }
    set(this.where, g.cutscene ? '' : `${g.ch.title || ''}${g.scene?.title && g.scene.title !== g.ch.title ? ' · ' + g.scene.title : ''}`);
    set(this.goal, g.cutscene ? '' : g.goalS?.text || '');
    set(this.count, s?.count || g.ui.count || '');
    set(this.bucks, '$' + g.score.toLocaleString('en-US'));
    set(this.hint, g.ui.hint?.text || '');
    // bars
    const list = [...g.ui.bars, ...(s?.bars || [])];
    while (this.barEls.length < list.length) { const d = el('div', 'bar'), n = el('span'), i = el('i'), b = el('b'); i.append(b); d.append(n, i); this.bars.append(d); this.barEls.push({ d, n, b }); }
    this.barEls.forEach((o, i) => { const q = list[i]; show(o.d, q); if (!q) return; set(o.n, q.label); o.b.style.transform = `scaleX(${clamp(q.v, 0, 1)})`; if (o.c !== q.color) { o.c = q.color; o.b.style.background = q.color || ''; } });
    show(this.timer, g.timer);
    if (g.timer) { const t = Math.ceil(g.timer.left), k = t + g.timer.label; if (this._tm !== k) { this._tm = k; this.timer.textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; if (g.timer.label) this.timer.append(el('small', '', g.timer.label)); } }
    const T = g.ui.title; this.titlecard.classList.toggle('on', !!T); if (T) { set(this.tcTitle, T.text); set(this.tcSub, T.sub); }
    // subtitles
    const L = g.line, on = !!L && this.prefs.subs;
    this.subs.classList.toggle('on', on);
    if (on && this._l !== L.id) { this._l = L.id; this.subWho.textContent = L.name || ''; this.subWho.style.color = (L.a?.def || CAST[VOICES[L.who]?.a] || CAST[VOICES[L.who]?.v])?.tint || '#ffc93c'; this.subText.textContent = L.text; this.subs.classList.toggle('vo', !L.name); }
    this.subs.classList.toggle('wait', !!L?.waiting);
    // choices
    const ch = g.choice; show(this.choices, ch);
    if (ch) {
      if (this._c !== ch) { this._c = ch; this.choices.textContent = ''; if (ch.prompt) this.choices.append(el('div', 'q', ch.prompt)); ch.opts.forEach((o, i) => { const b = el('button'); if (!touch && C.device === 'keys') b.append(el('kbd', '', String(i + 1))); b.append(o.text); b.onclick = () => { C.pick = i; }; this.choices.append(b); }); }
      [...this.choices.querySelectorAll('button')].forEach((b, i) => b.classList.toggle('sel', i === ch.sel && (ch.nav || C.device === 'pad')));
    }
    // timing cue and quick presses
    const q = g.qte, c = g.cue; show(this.cue, q || c);
    if (q || c) {
      const ring = this.cueRing.firstChild, fill = q && (q.kind === 'mash' || q.kind === 'hold');
      this.btn = q ? q.b : 'a'; this.cue.classList.toggle('fill', !!fill);
      let k = 1, now = false, label;
      if (c) { const e = c.t - c.lead; k = 1 + Math.max(0, -e / c.lead) * 1.6; now = Math.abs(e) < c.win; label = c.a ? `Land ${c.name || c.a.name}’s line!` : 'Land the line!'; }
      else if (fill) { this.cueRing.style.setProperty('--v', clamp(q.v, 0, 1)); label = `${q.label || (q.kind === 'mash' ? 'Mash!' : 'Hold!')}${q.kind === 'mash' ? ' (mash)' : ' (hold)'}`; }
      else if (q.kind === 'now') { k = 1.2 + Math.sin(q.t * 8) * 0.2; now = true; label = q.label || 'Now!'; }
      else { const e = (q.t - q.dur * 0.7) / q.dur; k = 1 + Math.max(0, -e / 0.7) * 1.6; now = Math.abs(e) < q.win; label = q.label || 'Now!'; }
      ring.style.transform = `scale(${k})`; this.cue.classList.toggle('now', now);
      set(this.cueText.firstChild, C.label(this.btn)); set(this.cueText.lastChild, label);
    }
    const pr = !q && !c && g.prompt; show(this.prompt, pr);
    if (pr) { this.btn = pr.b || 'a'; set(this.prompt.children[0], C.label(this.btn)); set(this.prompt.children[1], pr.label); }
    const talking = !!g.cutscene && !ch && !q; show(this.skip, talking && !this.noSkip);
    if (talking) { this.skip.firstChild.style.transform = `scaleX(${clamp(C.skipT / 0.6, 0, 1)})`; set(this.skip.lastChild, touch ? 'Hold to skip' : `Hold ${C.label('skip')} to skip`); }
    document.body.classList.toggle('talking', talking);
    // controls
    const walk = g.control === 'walk' && !!g.player && !ch, stick = !ch && (walk || !!(A && (A.stick ?? A.def.stick)));
    const btns = A ? A.buttons : {};
    const showTouch = touch && !g.failed && (stick || (A && Object.keys(btns).length > 0));
    show(this.touch, showTouch); document.body.classList.toggle('touching', !!showTouch);
    if (showTouch) { show(this.stickzone, stick); for (const b of this.tb) { const t = btns[b.dataset.btn]; show(b, t); if (t) set(b, t); } }
    const kk = !touch && A ? C.device + JSON.stringify(btns) : '';
    if (kk !== this._k) { this._k = kk; this.keys.textContent = ''; if (kk) for (const [b, t] of Object.entries(btns)) { if (!t) continue; const sp = el('span'); sp.append(el('kbd', '', C.label(b)), t); this.keys.append(sp); } }
    const P = s?.panel;
    C.mode = { talk: !!g.cutscene && !ch, aim: !!A?.def.aim, tapNow: !!(q || c) || (!!A && !A.def.stick && !A.stick && !walk && A.def.id !== 'steps'), fight: !!A && walk && !!btns.a && A.def.id !== 'search' && A.def.id !== 'steps', look: walk, fly: A?.def.id === 'fly', nIsA: !!(q || pr || A),
      picks: ch ? d => +d - 1 : P?.kind === 'keys' ? d => P.keys.indexOf(d) : null };
    show(this.slate, g.failed); if (g.failed) set(this.slateWhy, g.failed.why);
    document.body.classList.toggle('paneled', !!P); document.body.classList.toggle('keying', P?.kind === 'keys');
    this.drawPanel(P);
    this.drawScreen(g, V, dt);
    this.drawOver(g, V, A);
  }

  drawPanel(P) {
    show(this.panel, P); if (!P) { this._p = null; return; }
    if (this._p !== P) {
      this._p = P; this.panel.textContent = '';
      if (P.kind === 'keys') {
        const sh = el('div', 'shown'), code = el('div', 'code', P.hint ? `Code: ${P.hint}` : ''), ks = el('div', 'keys'); ks.style.gridTemplateColumns = `repeat(${P.cols}, 1fr)`;
        P.keys.forEach((k, i) => { const b = el('button', '', k); b.addEventListener('pointerdown', e => { e.preventDefault(); this.ctl.pick = i; }); b.onclick = e => { if (e.detail === 0) this.ctl.pick = i; }; ks.append(b); });
        this.panel.append(sh, code, ks); this.pk = { sh, ks };
      } else {
        const [w, h] = P.size || { lanes: [Math.max(120, (P.n || 1) * 70), 150], meter: [300, 44], track: [340, 50], zone: [150, 150] }[P.kind] || [300, 80];
        const cv = this.pc = el('canvas'); cv.width = w * 2; cv.height = h * 2; cv.style.width = w + 'px'; cv.style.height = h + 'px'; this.panel.append(cv);
      }
    }
    if (P.kind === 'keys') { set(this.pk.sh, P.shown); [...this.pk.ks.children].forEach((b, i) => b.classList.toggle('sel', i === P.sel)); return; }
    const c = this.pc.getContext('2d'), w = this.pc.width / 2, h = this.pc.height / 2; c.setTransform(2, 0, 0, 2, 0, 0); c.clearRect(0, 0, w, h);
    const gold = '#ffc93c', green = '#6dff7a';
    c.font = '700 12px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle';
    if (P.draw) P.draw(c, w, h, P);
    else if (P.kind === 'lanes') {
      const lw = w / P.n, y0 = h - 22;
      for (let i = 0; i < P.n; i++) { const x = lw * (i + 0.5); c.fillStyle = 'rgba(255,255,255,.07)'; c.fillRect(x - 20, 0, 40, h); c.strokeStyle = gold; c.lineWidth = 3; c.beginPath(); c.arc(x, y0, 16 + (1 - (((P.pulse || 0) % 1) + 1) % 1) * 3, 0, 7); c.stroke(); c.fillStyle = '#fff'; c.fillText((this.ctl.label(P.btn[i]) || '●').slice(0, 5), x, y0); }
      for (const n of P.notes) { c.fillStyle = ['#ffc93c', '#6cc8ff', '#ff7ab0'][n.lane % 3]; c.beginPath(); c.arc(lw * (n.lane + 0.5), y0 - (n.t / P.lead) * (y0 - 10), 12, 0, 7); c.fill(); }
    } else if (P.kind === 'meter') {
      c.fillStyle = '#fff'; c.fillText(P.label || '', w / 2, 8);
      c.fillStyle = 'rgba(255,80,60,.5)'; c.fillRect(0, 20, w, 16); c.fillStyle = 'rgba(109,255,122,.6)'; c.fillRect(P.lo * w, 20, (P.hi - P.lo) * w, 16);
      c.fillStyle = '#fff'; c.fillRect(clamp(P.v, 0, 1) * (w - 8), 16, 8, 24);
    } else if (P.kind === 'track') {
      c.fillStyle = P.on ? green : '#fff'; c.fillText(`${P.dir > 0.1 ? '▶▶' : P.dir < -0.1 ? '◀◀' : '❚❚'} ${P.label || ''}`, w / 2, 9);
      c.fillStyle = 'rgba(255,255,255,.15)'; c.fillRect(0, 26, w, 12); c.fillStyle = `rgba(109,255,122,${(P.heat || 0) * 0.8})`; c.fillRect(0, 26, w * P.v, 12);
      c.fillStyle = gold; for (const m of P.marks || []) c.fillRect(m * w - 5, 22, 10, 20);
      c.fillStyle = '#fff'; c.fillRect(P.v * (w - 4), 18, 4, 28);
    } else if (P.kind === 'zone') {
      const X = v => w / 2 + v * w * 0.42, Y = v => h / 2 - v * h * 0.42;
      c.strokeStyle = P.on ? green : gold; c.lineWidth = 3; c.fillStyle = P.on ? 'rgba(109,255,122,.2)' : 'rgba(255,201,60,.12)'; c.beginPath(); c.arc(X(P.tx), Y(P.ty), P.r * w * 0.42, 0, 7); c.fill(); c.stroke();
      c.fillStyle = '#fff'; c.shadowColor = gold; c.shadowBlur = 12; c.beginPath(); c.arc(X(P.x), Y(P.y), 7, 0, 7); c.fill(); c.shadowBlur = 0;
    }
  }

  // g.screen({ kind, text, draw, w, h }) shows an inset monitor at the edge.
  drawScreen(g, V, dt) {
    const S = g.screenS; show(this.screenbox, S); if (!S) { this._s = null; return; }
    const fn = S.draw || V.lib.screens[S.kind];
    if (this._s !== S) {
      this._s = S; this.screenbox.textContent = ''; this.sc = this.stx = null;
      if (fn) { this.sc = el('canvas'); this.sc.width = S.w || 480; this.sc.height = S.h || 300; this.screenbox.append(this.sc); }
      if (!fn || S.text) { this.stx = el('div', 'txt'); this.screenbox.append(this.stx); }
    }
    if (this.stx) set(this.stx, S.text || '');
    if (this.sc && fn) { try { fn(this.sc.getContext('2d'), this.sc.width, this.sc.height, S, g, dt); } catch (e) { if (!S.err) { S.err = 1; console.error(e); } } }
  }

  drawOver(g, V, A) {
    const c = this.ctx, w = this.w, h = this.h; c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.clearRect(0, 0, w, h);
    if (g.failed || g.loading) return;
    const t = g.time;
    const mark = (at, kind, edge) => {
      let p; try { p = at.isActor ? at.head : g.pos(at); } catch { return; }
      const lift = at.isActor || (typeof at === 'string' && g.actors.has(at)) ? 0.35 : kind === 'goal' ? 1.2 : 0;
      const q = at.isActor || typeof at !== 'string' ? p : g.actors.has(at) ? g.actors.get(at).head : p;
      const s = V.project(q.x, q.y + lift, q.z); let { x, y } = s; const off = s.behind || x < 20 || x > w - 20 || y < 20 || y > h - 20;
      c.strokeStyle = c.fillStyle = MARK[kind] || MARK.goal; c.lineWidth = 3; c.shadowColor = '#000'; c.shadowBlur = 4;
      if (off) {
        if (!edge) return;
        let dx = x - w / 2, dy = y - h / 2; if (s.behind) { dx = -dx; dy = Math.abs(dy) + h / 2; }
        const k = Math.min((w / 2 - 30) / (Math.abs(dx) || 1e-6), (h / 2 - 30) / (Math.abs(dy) || 1e-6)); x = w / 2 + dx * k; y = h / 2 + dy * k;
        c.save(); c.translate(x, y); c.rotate(Math.atan2(dy, dx)); c.beginPath(); c.moveTo(14, 0); c.lineTo(-8, -11); c.lineTo(-3, 0); c.lineTo(-8, 11); c.closePath(); c.fill(); c.restore(); return;
      }
      c.beginPath();
      if (kind === 'goal') { const b = Math.sin(t * 4) * 4; c.moveTo(x, y - 12 + b); c.lineTo(x + 9, y + b); c.lineTo(x, y + 12 + b); c.lineTo(x - 9, y + b); c.closePath(); c.globalAlpha = 0.9; c.fill(); c.globalAlpha = 1; }
      else if (kind === 'warn') { c.moveTo(x, y - 16); c.lineTo(x + 13, y + 8); c.lineTo(x - 13, y + 8); c.closePath(); c.fill(); c.fillStyle = '#fff'; c.fillRect(x - 1.5, y - 8, 3, 9); c.fillRect(x - 1.5, y + 3, 3, 3); }
      else if (kind === 'foe') { c.moveTo(x - 7, y - 6); c.lineTo(x + 7, y - 6); c.lineTo(x, y + 4); c.closePath(); c.fill(); }
      else { const r = 18; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; c.moveTo(px, py - Math.sign(Math.sin(a)) * 8); c.lineTo(px, py); c.lineTo(px - Math.sign(Math.cos(a)) * 8, py); } c.stroke(); }
    };
    if (!g.cutscene) {
      if (g.goalS?.at != null) mark(g.goalS.at, 'goal', true);
      for (const m of g.marks) mark(m.at, m.kind, m.edge);
      if (A) {
        for (const m of A.s.marks || []) mark(m.at, m.kind, m.edge ?? m.kind === 'foe');
        const r = A.s.reticle;
        if (r) { const x = (r.x * 0.5 + 0.5) * w, y = (0.5 - r.y * 0.5) * h; c.strokeStyle = r.lock ? '#ff5a4a' : '#fff'; c.lineWidth = 2.5; c.shadowColor = '#000'; c.shadowBlur = 3; c.beginPath(); c.arc(x, y, r.lock ? 12 : 16, 0, 7); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; c.moveTo(x + Math.cos(a) * 8, y + Math.sin(a) * 8); c.lineTo(x + Math.cos(a) * 22, y + Math.sin(a) * 22); } c.stroke(); }
        c.shadowBlur = 0;
        const d = A.def.draw || V.lib.plays[A.def.id]?.draw; if (d) { c.save(); try { d(c, w, h, A.s, g, V); } catch (e) { if (!A.err) { A.err = 1; console.error(e); } } c.restore(); }
      }
      for (const p of this.peers || []) mark(p, 'ally', false);
    }
    c.shadowBlur = 0;
  }
}
