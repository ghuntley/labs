// DOM heads-up display: rack of dimensions, lift gauge, deck and world tags.
import { T } from './tuning.js';
import { AXES, dist } from './space.js';
import { glyphSVG } from './glyphs.js';
import { fmt } from './sim.js';
import { region, openAxes, across } from './nav.js';
import { keyName } from './input.js';
import { clamp } from './util.js';

const $ = id => document.getElementById(id);
const S = T.stopU, CIRC = 2 * Math.PI * 45;
const setText = (el, t) => { t = String(t); if (el._t !== t) { el._t = t; el.textContent = t; } };
const setW = (el, f) => { const t = (clamp(f) * 100).toFixed(1) + '%'; if (el._w !== t) { el._w = t; el.style.width = t; } };
const cls = (el, c, on) => { if (el.classList.contains(c) !== !!on) el.classList.toggle(c, !!on); };
export const bump = el => { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); };

export class Hud {
  constructor(input) {
    this.input = input; this.tags = []; this.says = [];
    const arc = (el, a, b) => { el.style.strokeDasharray = `${(b - a) * CIRC} ${CIRC}`; el.style.strokeDashoffset = -a * CIRC; };
    const F = T.ripCoughSec;
    arc($('bRip').querySelector('.zone'), T.ripCleanFromSec / F, T.ripCleanToSec / F);
    arc($('bRip').querySelector('.over'), T.ripCleanToSec / F, 1);
    this.arc = $('chargeArc'); this.setCharge(0);
    // Pick on press, so the rack answers while the other thumb is on the stick.
    $('axes').addEventListener('pointerdown', e => { const b = e.target.closest('.axis'); if (b && e.button <= 0) { e.preventDefault(); this.onPick?.(+b.dataset.k); } });
    $('axes').addEventListener('click', e => { const b = e.target.closest('.axis'); if (b) { if (e.detail === 0) this.onPick?.(+b.dataset.k); b.blur(); } });
  }
  k(a) { return `<kbd>${keyName(this.input.keys[a])}</kbd>`; }
  get touch() { return document.body.classList.contains('touch'); }
  keys() { for (const el of document.querySelectorAll('kbd[data-k]')) el.textContent = keyName(this.input.keys[el.dataset.k]); }
  setCharge(f) { const v = f.toFixed(3); if (this._ch !== v) { this._ch = v; this.arc.style.strokeDasharray = `${f * CIRC} ${CIRC}`; this.arc.style.opacity = f > 0 ? 1 : 0; } }

  bind(run, me, { title, from, to, racing }) {
    this.run = run; this.me = me; this.racing = racing;
    const L = run.level;
    setText($('dimN'), L.n); setText($('legName'), title); setText($('fromName'), from); setText($('toName'), to);
    bump($('dims'));
    $('donutStat').hidden = !L.donuts.length;
    for (const id of ['net', 'standings', 'haze', 'emotes']) $(id).hidden = !racing;
    document.body.classList.toggle('racing', !!racing);
    $('feed').replaceChildren(); $('toast').replaceChildren(); $('progDots').replaceChildren();
    this.says = []; this.hint(null); this.survey = null; this.exitKey = ''; this.exitNode = ''; this.dispScore = 0; this._sk = ''; this.nag = false;
    // rack
    const n = L.n - 2; setText($('rackTitle'), `X · Y + ${n} hidden`); cls($('rack'), 'many', n > 6 && n <= 9); cls($('rack'), 'lots', n > 9);
    this.rows = [];
    const frag = document.createDocumentFragment();
    for (let k = 2; k < L.n; k++) {
      const A = AXES[k], lo = Math.round(L.space.lo[k] / S), hi = Math.round(L.space.hi[k] / S), span = Math.max(1, hi - lo);
      const X = v => (hi === lo ? 50 : 8 + (v - lo) / span * 84);
      const b = document.createElement('button'); b.className = 'axis'; b.dataset.k = k; b.style.setProperty('--c', A.color); b.tabIndex = -1;
      b.title = `${A.id}: ${A.name}`;
      let ticks = ''; if (span <= 12) for (let v = lo; v <= hi; v++) ticks += `<u style="left:${X(v)}%"></u>`;
      b.innerHTML = `${glyphSVG(A.glyph)}<b>${A.id}</b><span class="trk">${ticks}<s></s><em style="left:${X(Math.round(L.goal[k] / S))}%">B</em><i></i></span><span class="go"></span>`;
      frag.append(b);
      this.rows.push({ k, b, X, lo, hi, me: b.querySelector('i'), reach: b.querySelector('s'), go: b.querySelector('.go') });
    }
    $('axes').replaceChildren(frag);
  }

  // Which ways out exist in the patch of floor we stand on.
  look() {
    const me = this.me, nav = this.run.level.nav;
    if (me.node < 0) return this.survey;
    if (this.survey?.here.has(me.node)) return this.survey;
    const here = region(nav, me.node), open = openAxes(nav, here), ext = {};
    const P = nav.pos, n = nav.n, base = nav.at(me.node);
    for (const o of open) {
      // furthest stop reachable along this axis without using another
      let d = 0, front = here; const seen = new Set();
      while (front && d < 12) {
        const nx = new Set();
        for (const v of front) { const w = across(nav, v, o.axis, o.dir); if (w >= 0 && !seen.has(w)) for (const u of region(nav, w)) { seen.add(u); nx.add(u); } }
        if (!nx.size) break; d++; front = nx; if (seen.size > 3000) break;
      }
      const e = ext[o.axis] ??= [Math.round(base[o.axis] / S), Math.round(base[o.axis] / S)];
      e[o.dir > 0 ? 1 : 0] = P[me.node * n + o.axis] + o.dir * d;
    }
    return this.survey = { here, open, ext };
  }

  update(dt, view, extra = {}) {
    const { run, me } = this; if (!run) return;
    const L = run.level;
    // stats
    if (extra.clock !== undefined) { setText($('time'), fmt(Math.ceil(extra.clock))); setText($('timeLbl'), extra.clockLbl ?? 'Left'); cls($('timeStat'), 'low', extra.clock < 10); }
    else { setText($('time'), fmt(me.time)); setText($('timeLbl'), `Par ${fmt(L.par)}`); cls($('timeStat'), 'low', false); }
    setText($('snacks'), me.snacks); setText($('donuts'), `${me.donuts}/${L.donuts.length}`);
    const target = (extra.scoreBase ?? 0) + me.score;
    this.dispScore = Math.abs(target - this.dispScore) < 2 ? target : this.dispScore + (target - this.dispScore) * (1 - Math.exp(-10 * dt)) + Math.sign(target - this.dispScore);
    setText($('score'), Math.round(this.dispScore).toLocaleString());
    setW($('progFill'), me.progress);

    // lift
    const hot = run.hotbox > 0, f = hot ? 1 : me.lift / T.liftMaxSec;
    setW($('liftFill'), f); setW($('liftLag'), f);
    const low = !hot && me.lift > 0 && me.lift < T.liftWarnSec;
    cls($('liftBox'), 'low', low); cls($('liftBox'), 'hot', hot);
    setText($('liftTxt'), hot ? 'HOTBOX!' : me.charge >= 0 ? 'Inhaling…' : me.lift <= 0 ? 'Stone-cold sober' : low ? 'Coming down…' : me.clean ? 'Proper lifted' : 'Lifted');
    setText($('liftSec'), hot ? Math.ceil(run.hotbox) + 's' : me.lift > 0 ? Math.ceil(me.lift) + 's' : '');

    // rip
    const rip = $('bRip'), c = me.charge;
    this.setCharge(c >= 0 ? c / T.ripCoughSec : 0);
    const sweet = c >= T.ripCleanFromSec && c <= T.ripCleanToSec, over = c > T.ripCleanToSec;
    cls(rip, 'sweet', sweet); cls(rip, 'over', over);
    setText($('ripTxt'), c >= 0 ? (me.assist.tapRip ? 'Ripping…' : sweet ? 'Let go!' : over ? 'Too much!' : 'Hold…') : me.assist.tapRip ? 'Tap to rip' : 'Hold to rip');

    // rack + shift buttons, refreshed a few times a second or on change
    this.slow = (this.slow ?? 0) - dt;
    const g = me.done ? null : me.ahead();
    const guideOn = this.guide > 0 && me.lifted;
    const major = `${me.node}|${me.focus}|${me.lifted}|${this.guide}`, key = `${major}|${Math.round(me.p[0] * 3)}|${Math.round(me.p[1] * 3)}`;
    if (major !== this.exitNode || key !== this.exitKey && this.slow <= 0) {
      this.exitKey = key; this.exitNode = major; this.slow = 0.08;
      const sv = this.look(), rest = me.rest;
      const canP = !!run.landing(rest, me.focus, 1), canM = !!run.landing(rest, me.focus, -1);
      const A = AXES[me.focus];
      $('deck').style.setProperty('--ax', A.color);
      const hereNow = !!g && g.axis === me.focus && (g.dir > 0 ? canP : canM) && (g.steps === 0 || dist(g.at, rest) < 2.6);
      this.canShift = { 1: canP, [-1]: canM }; this.atDoor = !!(g && hereNow);
      for (const [id, dir, can] of [['bPlus', 1, canP], ['bMinus', -1, canM]]) {
        const b = $(id); setText(b.querySelector('b'), A.id);
        cls(b, 'off', !can || !me.lifted); cls(b, 'hint', guideOn && hereNow && g.axis === me.focus && g.dir === dir);
        const lab = `Shift ${dir > 0 ? 'forward' : 'backward'} along ${A.id}${can ? '' : ' (blocked here)'}`; if (b._l !== lab) { b._l = lab; b.setAttribute('aria-label', lab); }
      }
      cls($('rack'), 'sober', !me.lifted);
      // Small touch screens list only the dimensions in play right here.
      const cap = !this.touch ? 99 : innerHeight < 520 && innerWidth > innerHeight ? 5 : innerWidth < innerHeight ? 8 : 99;
      let keep = null;
      if (this.rows.length > cap) {
        const rank = r => (r.k === me.focus ? -100 : 0) + (g && g.axis === r.k ? -50 : 0) + (sv?.ext[r.k] ? -20 : 0) - Math.min(9, Math.abs(L.goal[r.k] - rest[r.k]) / S);
        keep = new Set(this.rows.slice().sort((a, b) => rank(a) - rank(b)).slice(0, cap).map(r => r.k));
      }
      cls($('rack'), 'few', !!keep);
      for (const r of this.rows) {
        cls(r.b, 'idle', keep && !keep.has(r.k));
        const v = Math.round(rest[r.k] / S), d = Math.round(L.goal[r.k] / S) - v, e = sv?.ext[r.k];
        const left = r.X(v) + '%'; if (r.me._l !== left) { r.me._l = left; r.me.style.left = left; }
        const showE = e && me.lifted;
        const rk = showE ? e.join() : '';
        if (r.reach._k !== rk) { r.reach._k = rk; r.reach.style.display = showE ? '' : 'none'; if (showE) { r.reach.style.left = `calc(${r.X(e[0])}% - 4px)`; r.reach.style.width = `calc(${r.X(e[1]) - r.X(e[0])}% + 8px)`; } }
        const hinted = guideOn && g && g.axis === r.k;
        cls(r.b, 'sel', r.k === me.focus); cls(r.b, 'hint', hinted); cls(r.b, 'shut', me.lifted && !e); cls(r.b, 'aligned', !hinted && d === 0);
        setText(r.go, hinted ? `${g.dir > 0 ? '▲' : '▼'} ${g.dir > 0 ? '+' : '−'}${g.count}` : d === 0 ? '✓' : `${d > 0 ? '+' : '−'}${Math.abs(d)}`);
        const lab = `${AXES[r.k].id} axis. ${d === 0 ? 'Level with B' : `B is ${Math.abs(d)} ${d > 0 ? 'up' : 'down'}`}${hinted ? '. Trail goes this way' : ''}`;
        if (r.b._l !== lab) { r.b._l = lab; r.b.setAttribute('aria-label', lab); }
        if (r.b._s !== (r.k === me.focus)) { r.b._s = r.k === me.focus; r.b.setAttribute('aria-pressed', r.b._s); }
      }
    }
    cls(rip, 'hint', !me.lifted && me.charge < 0 && !me.done && !run.frozen && (this.nag || me.time > 1.5 && me.stats.rips === 0 || (g && g.steps <= 3)));
    if (this.hintT > 0 && (this.hintT -= dt) <= 0) this.hint(null);
    if (this.capT > 0 && (this.capT -= dt) <= 0) $('caption').hidden = true;
    this.drawTags(dt, view);
  }

  drawTags(dt, view) {
    const list = [];
    const W = view.w, H = view.h;
    for (const l of view.labels) {
      if (l.kind === 'door' || l.kind === 'next') {
        const A = AXES[l.axis], act = l.dir > 0 ? 'plus' : 'minus', sign = `${l.dir > 0 ? '+' : '−'}${l.count}`;
        const near = l.kind === 'door' && (l.here || this.atDoor) && l.axis === this.me.focus;
        const html = l.kind === 'next' ? `${glyphSVG(A.glyph)}then ${A.id}${sign}` : near ? `${glyphSVG(A.glyph)}${this.touch || this.noKeys ? (l.dir > 0 ? '▲' : '▼') : this.k(act)} ${A.id}${sign}` : `${glyphSVG(A.glyph)}${A.id}${sign}`;
        list.push({ id: l.kind + html + near, html, cls: l.kind + (near ? '' : ' far'), c: A.color, pos: l.pos, dy: near ? 26 : 8 });
      } else if (l.kind === 'loot') {
        const A = AXES[l.axis], html = `<svg class="loot"><use href="#i-donut"/></svg>${l.pie ? 'Pie' : ''} via ${A.id}${l.dir > 0 ? '+' : '−'}`;
        list.push({ id: html, html: l.pie ? html.replace(/<svg.*?<\/svg>/, '🥧 ') : html, cls: 'loot', c: A.color, pos: l.pos });
      } else if (l.kind === 'goal') list.push({ id: 'g' + l.text, text: l.text, cls: 'goal', pos: l.pos, edge: true });
      else if (l.kind === 'pie') list.push({ id: 'p' + l.text, text: l.text, cls: 'pie', pos: l.pos });
      else list.push({ id: l.kind + l.text + l.sub, text: l.text, sub: l.sub, cls: l.kind, c: l.color, pos: l.pos });
    }
    // Off-screen B gets a marker on the rim even when it shares our slice.
    const B = view.marks?.[1];
    if (B && !B.away && !this.me.done) list.push({ id: 'edgeB', text: 'B', cls: 'edge', pos: B.g.position, edge: true, onlyEdge: true });
    this.says = this.says.filter(s => (s.t -= dt) > 0);
    for (const s of this.says) { const a = view.cast.get(s.who); if (a?.ch.root.visible) list.push({ id: s.id, text: s.text, cls: s.cls, pos: a.pos, up: s.up ?? 3.3 }); }
    const box = $('tags'), o = {};
    let i = 0;
    for (const t of list) {
      let p = t.pos; if (t.up) { p = (this._v ??= p.clone()).copy(t.pos); p.y += t.up; }
      view.toScreen(p, o);
      let x = o.x, y = o.y + (t.dy ?? 0), edge = false, arrow = 0;
      const m = 46, out = o.behind || x < m || y < m || x > W - m || y > H - m;
      if (out) {
        if (!t.edge) continue;
        edge = true;
        const cx = W / 2, cy = H / 2; let dx = x - cx, dy = y - cy; if (o.behind) { dx = -dx; dy = -dy; }
        // Keep the marker inside the part of the screen the HUD leaves free.
        const hw = t.onlyEdge ? 44 : Math.min(W / 2 - 20, 30 + t.text.length * 3.6), tall = W < H, low = !tall && H < 520;
        const l = hw, r = W - hw - (!tall && !low && W > 900 ? 250 : 0), top = tall ? 150 : low ? 125 : 120, bot = H - (tall ? 290 : low ? 180 : 200);
        const sc = Math.min((dx > 0 ? r - cx : cx - l) / (Math.abs(dx) || 1e-6), (dy > 0 ? bot - cy : cy - top) / (Math.abs(dy) || 1e-6));
        x = cx + dx * Math.max(0, sc); y = cy + dy * Math.max(0, sc);
        arrow = Math.atan2(dy, dx);
      } else if (t.onlyEdge) continue;
      if (t.cls.startsWith('say')) { x = clamp(x, 110, W - 110); y = Math.max(y, 60); }
      let el = this.tags[i];
      if (!el) { el = this.tags[i] = document.createElement('div'); el.append(document.createElement('div')); box.append(el); }
      i++;
      const id = t.id + (edge ? '<' + Math.round(arrow * 4) : '');
      if (el._id !== id) {
        el._id = id; el.className = 'tg ' + (edge && t.onlyEdge ? 'edge' : t.cls); el.style.setProperty('--c', t.c ?? '#fff'); el.style.display = '';
        const d = el.firstChild;
        if (t.html) d.innerHTML = t.html;
        else {
          d.textContent = edge ? `${['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'][((Math.round(arrow / (Math.PI / 4)) % 8) + 8) % 8]} ${t.onlyEdge ? 'B' : 'B · ' + t.text}` : t.text;
          if (t.sub) { const s = document.createElement('small'); s.textContent = t.sub; d.append(s); }
        }
      }
      el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
    }
    for (; i < this.tags.length; i++) if (this.tags[i]._id !== '') { this.tags[i]._id = ''; this.tags[i].style.display = 'none'; }
  }
  clearTags() { for (const t of this.tags) { t._id = ''; t.style.display = 'none'; } this.says = []; }

  say(who, text, dur = 2.8, cls = 'say') {
    if (!text) return;
    this.says = this.says.filter(s => s.who !== who || s.cls !== cls);
    this.says.push({ who, text, t: dur, cls, id: Math.random() + text, up: cls === 'emote' ? 3.6 : 3.2 });
  }
  hint(html, dur = 0) {
    const h = $('hint'); this.hintT = dur;
    if (!html) { h.hidden = true; this.hintHtml = null; return; }
    if (this.hintHtml === html && !h.hidden) return;
    this.hintHtml = html; h.innerHTML = html; h.hidden = false; h.style.animation = 'none'; void h.offsetWidth; h.style.animation = '';
  }
  toast(text, color = '#fff', small = false) {
    const box = $('toast'), d = document.createElement('div'); d.textContent = text; d.style.setProperty('--c', color); if (small) d.className = 'sm';
    while (box.children.length > 2) box.firstChild.remove();
    box.append(d); setTimeout(() => d.remove(), 1500);
  }
  banner(kicker, title, sub = '', hold = false) {
    const b = $('banner'); setText($('bnKicker'), kicker); setText($('bnTitle'), title); setText($('bnSub'), sub);
    b.hidden = false; b.classList.toggle('hold', hold); b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
    clearTimeout(this.banT); if (!hold) this.banT = setTimeout(() => { b.hidden = true; }, 3600);
  }
  unbanner() { $('banner').hidden = true; }
  caption(text) { if (!this.captions) return; const c = $('caption'); setText(c, text); c.hidden = false; this.capT = 2.2; }
  feed(text) { const f = $('feed'), d = document.createElement('div'); d.textContent = text; f.append(d); while (f.children.length > 4) f.firstChild.remove(); setTimeout(() => d.remove(), 5000); }
  nope(id) { const el = $(id); el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); setTimeout(() => el.classList.remove('nope'), 320); }

  standings(rows, colorOf) {
    const ol = $('standings'), dots = $('progDots');
    const key = rows.map(r => `${r.id}:${r.place}:${Math.round(r.g / 10)}:${r.name}`).join();
    if (key === this._sk && ol.childElementCount) return; this._sk = key;
    while (ol.children.length > rows.length) ol.lastChild.remove();
    while (dots.children.length > rows.length) dots.lastChild.remove();
    rows.forEach((r, i) => {
      let li = ol.children[i]; if (!li) { li = document.createElement('li'); li.innerHTML = '<i></i><span></span><b></b>'; ol.append(li); }
      li.className = r.me ? 'me' : ''; li.children[0].style.background = colorOf(r); setText(li.children[1], r.name); setText(li.children[2], r.place ? ord(r.place) : Math.round(r.g / 10) + '%');
      let d = dots.children[i]; if (!d) { d = document.createElement('i'); dots.append(d); }
      d.className = r.me ? 'me' : ''; d.style.background = colorOf(r); d.style.left = (r.place ? 100 : r.g / 10) + '%';
    });
  }
}
export const ord = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
