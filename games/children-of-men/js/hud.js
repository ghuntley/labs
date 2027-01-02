// Everything drawn over the scene.
import { T } from './core/tuning.js';
import { parseLine } from './core/director.js';
import { clamp, dist2, mulberry } from './core/world.js';
import { speaker } from './campaign.js';
import { keyName } from './input.js';
import { CAPTIONS } from './audio.js';
import { pages, pageAt } from './core/subs.js';

const $ = id => document.getElementById(id);
const fmtT = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function hintFor(d, dev, keys) {
  const st = d.step; if (!st) return '';
  const k = a => keyName(keys[a][0]), t = dev === 'touch', p = dev === 'pad';
  const act = t ? 'Tap' : p ? 'Press A' : `Press ${k('act')}`, hold = t ? 'Hold' : p ? 'Hold A' : `Hold ${k('act')}`;
  const move = t ? 'Left thumb to walk, drag right to look' : p ? 'Left stick to walk, right stick to look' : `${['up', 'left', 'down', 'right'].map(k).join(' ')} to walk, drag to look, ${k('run')} to hurry`;
  switch (st.k) {
    case 'go': return move;
    case 'explore': return `${move}. ${t ? 'Tap the prompt' : act} to look closer.`;
    case 'stealth': return t ? 'Quiet keeps you hidden. Distract draws a patrol away.' : `${p ? 'B' : k('sneak')} to move quietly, ${p ? 'X' : k('alt')} to throw a distraction. Keep out of the light.`;
    case 'follow': return st.escort ? 'Keep up.' : 'Stay close, but not too close.';
    case 'surf': return `${hold} to brace as each wave breaks.`;
    case 'hide': return 'Reach cover when the warning sounds, and wait there.';
    case 'drive': return t ? 'Push the stick to drive and steer.' : p ? 'RT to drive, left stick to steer.' : `${k('up')} to drive, ${k('left')} ${k('right')} to steer. Avoid the potholes.`;
    case 'aim': return t ? 'Drag to aim. Hold Steady, then Fire.' : p ? 'Aim with the stick, hold LT to steady, RT to fire.' : `Move the mouse or use the arrow keys to aim. Hold ${k('alt')} to steady. Click or ${k('act')} to fire.`;
    case 'act': return { timing: `${act} as the marker crosses the band.`, hold: `${hold}, and release inside the band.`, effort: d.assist ? `${hold} to keep going.` : `${act} again and again.`, balance: t ? 'Drag left and right to keep the marker in the band.' : `${p ? 'Left stick' : `${k('left')} and ${k('right')}`} to keep the marker in the band.` }[st.kind];
  }
  return '';
}

export class Hud {
  constructor(stage, prefs) {
    this.stage = stage; this.prefs = prefs; this.cache = {}; this.cv = $('marks'); this.g = this.cv.getContext('2d');
    this.bannerT = 0; this.hintT = 0; this.capT = 0; this.lag = 1; this.lagT = 0; this.shown = null; this.order = [];
  }
  text(id, s) { if (this.cache[id] !== s) { this.cache[id] = s; $(id).textContent = s; } }
  vis(id, on) { on = !!on; if (this.cache['v' + id] !== on) { this.cache['v' + id] = on; $(id).hidden = !on; } }
  cls(id, c, on) { const k = id + '.' + c; on = !!on; if (this.cache[k] !== on) { this.cache[k] = on; $(id).classList.toggle(c, on); } }
  bar(id, v) { v = Math.round(clamp(v, 0, 1) * 500) / 500; if (this.cache['b' + id] !== v) { this.cache['b' + id] = v; $(id).style.setProperty('--v', v); } }
  data(k, v) { v = String(v); if (this.cache['d' + k] !== v) { this.cache['d' + k] = v; $('hud').dataset[k] = v; } }
  resize(w, h) { const s = Math.min(2, devicePixelRatio || 1); this.cv.width = w * s; this.cv.height = h * s; this.w = w; this.h = h; this.s = s;
    this.lay = w / h >= 1.15 ? 'wide' : 'tall'; $('hud').dataset.lay = this.lay; this.paged = {}; this.seatDash();
  }
  // Where thumbs hold the lower corners, the dashboard joins the column above them.
  seatDash() {
    const d = $('dash'), up = this.lay === 'tall' || document.body.classList.contains('touch');
    if (up && d.parentElement.id !== 'tr') $('trrow').after(d); else if (!up && d.parentElement.id !== 'hud') $('dock').after(d);
  }
  // How many characters of subtitle fit in two lines here.
  room(id) {
    const el = $(id), fs = parseFloat(getComputedStyle(el).fontSize) || 20;
    const w = (id === 'line' ? $('talkbox').clientWidth : $('dock').clientWidth - 32) || Math.min(this.w - 40, 700);
    return clamp(Math.floor(w / (fs * 0.47)) * (this.lay === 'tall' && id === 'line' ? 3 : 2) - 8, 44, 170);
  }
  sub(id, text, u, fresh) {
    let p = this.paged[id];
    if (fresh || !p) p = this.paged[id] = { list: pages(text, this.room(id)), i: -1, held: -1 };
    const i = p.held >= 0 ? p.held : pageAt(p.list, u); if (i !== p.i) { p.i = i; this.text(id, p.list[i]); }
  }
  // A reader setting their own pace turns each page of a long line.
  turn() { const p = this.paged.line; if (!p || p.held < 0 || p.held >= p.list.length - 1) return false; p.held++; return true; }
  // The share of the picture a side or bottom panel covers, so the camera can frame around it.
  cover() {
    const c = this.cov ||= { x: 0, y: 0 }; c.x = c.y = 0;
    const k = this.cache.state, el = this.cache.vresult ? $('result').firstElementChild : k === 'doc' ? $('docbox') : k === 'choose' || k === 'debate' ? $('talkbox') : null;
    if (!el && k === 'act' && this.w) { c.y = T.actLift; return c; } // the gauge lies along the bottom edge
    if (!el || !this.w) return c;
    if (this.lay === 'wide') c.x = clamp((this.w - el.getBoundingClientRect().left) / this.w, 0, 0.5);
    else c.y = clamp((this.h - el.getBoundingClientRect().top) / this.h, 0, 0.55);
    return c;
  }
  replay(id, c) { const e = $(id); e.classList.remove(c); void e.offsetWidth; e.classList.add(c); }

  clear() { this.g.setTransform(1, 0, 0, 1, 0, 0); this.g.clearRect(0, 0, this.cv.width, this.cv.height); }
  reset(d, kicker) {
    this.cache = {}; this.paged = {}; this.shown = null; this.overShown = null; this.lag = 1; this.ping = null;
    for (const id of ['talk', 'over', 'card', 'doc', 'prompt', 'game-act', 'dash', 'meter', 'timer', 'alert', 'reticle', 'result']) this.vis(id, false);
    this.cls('hud', 'over', false); this.cls('hud', 'talking', false); this.cls('banner', 'on', false); this.cls('tl', 'titled', false); this.cls('hint', 'on', false);
    $('feed').textContent = ''; this.text('verdict', ''); this.text('caption', ''); this.text('chapter', kicker); this.bannerT = this.hintT = 0; this.clear();
  }
  banner(k, t, s = '', sec = 3.5) { this.text('bkicker', k); this.text('btitle', t); this.text('bsub', s); this.bannerT = sec; this.cls('banner', 'on', true); this.cls('tl', 'titled', true); }
  hint(s, sec = 7) { this.text('hint', s || ''); this.hintT = s ? sec : 0; this.cls('hint', 'on', !!s); }
  feed(s) { const li = document.createElement('li'); li.textContent = s; const f = $('feed'); f.append(li); while (f.children.length > 4) f.firstChild.remove(); setTimeout(() => li.remove(), 4500); }
  caption(n) { if (this.prefs.captions && CAPTIONS[n]) { this.text('caption', `[${CAPTIONS[n]}]`); this.capT = 2.5; } }
  pop(s, good) { this.text('actpop', s); this.replay('actpop', 'on'); const a = $('game-act'); a.classList.remove('good', 'bad'); this.replay('game-act', good ? 'good' : 'bad'); clearTimeout(this.popT); this.popT = setTimeout(() => a.classList.remove('good', 'bad'), 300); }

  handle(d, e, x) {
    if (e === 'sfx') this.caption(x);
    if (e === 'answer') { const v = $('verdict'); v.className = 'q' + x.q; this.text('verdict', x.timeout ? 'You hesitated' : ['A misjudgement', 'Passable', 'Well judged'][x.q]); this.lagT = 0.45; }
    if (e === 'ask') this.text('verdict', '');
    if (e === 'step' && x.k !== 'debate') this.text('verdict', '');
    if (e === 'ch') {
      if (d.step?.k === 'act') { if (x.e === 'perfect') this.pop('Perfect', true); else if (x.e === 'hit') this.pop('Good', true); else if (x.e === 'miss') this.pop('Missed', false); }
      if (d.step?.k === 'aim' && d.step.prop && x.e === 'hit') this.feed('A hit');
      if (x.e === 'warn' && d.step?.k === 'hide') this.caption('warn');
      if (x.e === 'braced') this.feed('Braced');
    }
    if (e === 'hint') this.hint(this.prefs.hints ? 'Follow the gold marker. You can skip ahead from the pause menu.' : '', 6);
  }

  dialogue(d, voiced) {
    const g = d.dlg, kind = g?.kind;
    this.vis('talk', kind === 'say' || kind === 'choose' || kind === 'debate'); this.vis('card', kind === 'card'); this.vis('doc', kind === 'doc');
    this.cls('hud', 'talking', !!g);
    const sig = g ? (g.cur || g) : null;
    if (sig !== this.shown) {
      this.shown = sig;
      if (kind === 'say') {
        const who = speaker(d.sc, g.cur);
        this.cls('talk', 'brief', false); this.cls('talk', 'split', false); this.cls('talk', 'n', !g.cur.who); this.cls('talk', 'ask', false); this.cls('talk', 'nosub', false); this.text('who', who); this.sub('line', g.cur.text, 0, true);
        $('choices').textContent = ''; this.order = []; this.vis('talkbar', !g.o.quick); this.vis('asktimer', false); this.vis('skiptalk', g.lines.length > 1);
        const l = $('line'); l.style.animation = 'none'; void l.offsetWidth; l.style.animation = '';
      } else if (kind === 'choose' || kind === 'debate') {
        const q = kind === 'debate' ? parseLine(g.who + ': ' + g.q) : { who: '', text: g.q || '' };
        this.text('who', speaker(d.sc, q)); this.text('line', q.text); this.cls('talk', 'n', !q.who); this.cls('talk', 'ask', true);
        this.vis('talkbar', false); this.vis('asktimer', kind === 'debate' && d.ch_.limit && !d.assist);
        // answers are written best first, so deal them out in another order
        this.order = g.opts.map((_, i) => i);
        if (kind === 'debate') { const r = mulberry(d.ci * 977 + d.idx * 31 + d.ch_.i * 7 + 3); for (let i = this.order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [this.order[i], this.order[j]] = [this.order[j], this.order[i]]; } }
        $('choices').replaceChildren(...this.order.map((i, n) => {
          const b = document.createElement('button'), k = document.createElement('kbd'), s = document.createElement('span');
          b.dataset.pick = i; k.textContent = n + 1; s.textContent = g.opts[i].text; b.append(k, s);
          b.onclick = e => { e.stopPropagation(); this.onPick?.(i); }; return b;
        }));
        // when the answers need the room, the question moves aside or, having just been heard, yields
        this.cls('talk', 'brief', false); this.cls('talk', 'split', false);
        const ch = $('choices'), full = () => ch.scrollHeight > ch.clientHeight + 2;
        if (this.lay === 'wide' && q.text && full()) this.cls('talk', 'split', true);
        if (kind === 'debate' && full()) this.cls('talk', 'brief', true);
      } else if (kind === 'card') { this.text('cardtitle', g.title || g.text); this.text('cardtext', g.title ? g.text || '' : ''); }
      else if (kind === 'doc') { this.text('doctitle', g.title); this.text('doctext', g.text); this.cls('doc', 'leaflet', g.fish); this.cls('doc', 'big', g.big); $('doctext').parentElement.scrollTop = 0; }
    }
    if (kind === 'say') {
      const p = this.paged.line;
      if (!d.auto && !voiced && !g.o.quick && !this.flows) { if (p && p.held < 0) p.held = Math.max(0, p.i); } else if (p) p.held = -1;
      this.sub('line', g.cur.text, g.t / (g.dur || 1), false);
    }
    this.cls('talk', 'nosub', kind === 'say' && !this.prefs.subs && voiced);
    if (kind === 'debate' && d.ch_.limit) this.bar('askbar', d.ch_.left / d.ch_.limit);
  }

  update(d, dt, dev, voiced, peers = []) {
    if (dev !== this.dev) { this.dev = dev; this.seatDash(); }
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) { this.cls('banner', 'on', false); this.cls('tl', 'titled', false); }
    if (this.hintT > 0 && !d.dlg && (this.hintT -= dt) <= 0) this.cls('hint', 'on', false);
    if (this.capT > 0 && (this.capT -= dt) <= 0) this.text('caption', '');
    const st = d.step || {}, c = d.ch_, k = st.k;
    this.data('state', d.mode === 'play' ? (d.dlg ? d.dlg.kind : d.tail ? 'tail' : k || 'none') : d.mode);
    this.dialogue(d, voiced);

    const o = !d.dlg && d.overCur && (this.prefs.subs || !voiced) ? d.overCur : null;
    this.vis('over', o);
    if (o && o !== this.overShown) { this.text('overwho', speaker(d.sc, o)); this.cls('over', 'n', !o.who); }
    if (o) this.sub('overtext', o.text, 1 - (o.t - (o.dur ? T.lineGapSec : 0)) / (o.dur || 1), o !== this.overShown);
    this.overShown = o;

    if (this.cache.goal !== d.goal && d.goal) this.replay('goal', 'new');
    this.text('goal', d.goal || '');
    let count = '';
    if ((k === 'explore' || k === 'stealth') && !d.tail) { count = d.need > 1 ? `${Math.min(d.got, d.need)} of ${d.need}` : ''; const opt = d.items.filter(i => i.opt && !i.done).length; if (opt) count += `${count ? ' · ' : ''}${opt} optional`; }
    if (d.world) count = `${d.got} of ${d.need} posted · alarm ${d.world.strikes}/${3}`;
    if (k === 'aim' && c && isFinite(c.ammo)) count = `${c.ammo} shot${c.ammo === 1 ? '' : 's'} · ${c.targets.filter(t => t.hit).length}/${c.targets.length}`;
    this.far = ''; if (this.ping) this.ping.t -= dt; this.marks(d, peers);
    this.text('count', [count, this.far].filter(Boolean).join(' · '));
    const lim = d.limit || (k === 'aim' && c?.limit ? Math.max(0.01, c.limit - c.t) : k === 'drive' && c?.limit ? Math.max(0.01, c.limit - c.t) : 0);
    this.vis('timer', lim > 0); if (lim > 0) { this.text('timer', fmtT(Math.ceil(lim))); this.cls('timer', 'low', lim < 10); }

    // one meter for whatever is at stake
    let m = null, alert = '', ok = false;
    if (c && !d.tail) {
      if (k === 'debate') m = ['Composure', c.composure / T.composure, c.composure < 40];
      else if (k === 'stealth') { m = ['Suspicion', c.alert, true]; if (c.guards.some(g => g.mode === 'chase')) alert = 'Spotted! Run'; }
      else if (k === 'follow' && !st.escort) { m = ['Notice', Math.max(c.spot, c.lost / T.followLoseSec), true]; if (c.spot > 0.2) alert = 'Too close'; else if (c.lost > 0.5) alert = 'Falling behind'; }
      else if (k === 'surf') { m = ['Strength', c.stamina, c.stamina < 0.3]; if (c.warn || c.wave > 0) { alert = c.braced ? 'Braced' : 'Wave! Brace'; ok = c.braced; } }
      else if (k === 'hide') { m = ['Exposure', c.exposed / 1.2, true]; if (c.phase !== 'calm') { ok = c.covered; alert = c.covered ? 'Hidden. Wait' : st.kind === 'heli' ? 'Helicopter! Take cover' : 'Headlights! Take cover'; } }
      else if (k === 'aim') m = ['Breath', c.breath, false];
    }
    this.vis('meter', m);
    if (m) {
      this.text('meterlabel', m[0]); this.bar('meterbar', m[1]); this.cls('meter', 'bad', m[2]);
      if (m[1] >= this.lag || k !== 'debate') this.lag = m[1]; else if ((this.lagT -= dt) <= 0) this.lag = Math.max(m[1], this.lag - dt);
      this.bar('meterlag', this.lag);
    }
    this.vis('alert', alert); if (alert) { this.text('alert', alert); this.cls('alert', 'ok', ok); }

    const f = d.free && d.focusItem;
    this.vis('prompt', f);
    // on small screens the hint gives way to whatever else needs the edge
    const tight = dev === 'touch' || this.h < 520;
    if (tight && (o || f) && this.hintT > 0) this.hintT = Math.max(this.hintT, 3);
    this.cls('dock', 'busy', tight && (o || f));
    if (f) { this.text('prompttext', f.label); this.text('promptkey', dev === 'pad' ? 'A' : keyName(this.prefs.keys.act[0])); }

    this.vis('game-act', k === 'act' && c);
    if (k === 'act' && c) {
      const z = $('zone'), n = $('needle'); let lo = 0, hi = 0, at = -1, fill = 0, prog = 0, pips = '';
      if (st.kind === 'timing') { lo = c.zone - c.half; hi = c.zone + c.half; at = c.pos; prog = c.hits / c.need; pips = '●'.repeat(c.hits) + '○'.repeat(Math.max(0, c.need - c.hits)) + (c.misses ? '  ' + '×'.repeat(c.misses) : ''); }
      if (st.kind === 'hold') { lo = c.lo; hi = c.hi; fill = c.v; at = c.v; prog = c.hits / c.need; pips = '●'.repeat(c.hits) + '○'.repeat(Math.max(0, c.need - c.hits)); }
      if (st.kind === 'effort') { fill = c.v; prog = c.v; lo = hi = 0; }
      if (st.kind === 'balance') { lo = 0.5 - c.zone / 2; hi = 0.5 + c.zone / 2; at = 0.5 + c.v / 2; prog = c.prog; pips = c.out > 1 ? 'Slipping' : ''; }
      this.text('actverb', st.verb || 'Act');
      z.style.display = hi > lo ? '' : 'none'; z.style.left = lo * 100 + '%'; z.style.width = (hi - lo) * 100 + '%';
      n.style.display = at >= 0 ? '' : 'none'; n.style.left = clamp(at, 0, 1) * 100 + '%';
      this.bar('fill', fill); this.bar('actprog', prog); this.text('pips', pips);
    }
    this.vis('reticle', k === 'aim' && c);
    if (k === 'aim' && c) this.cls('reticle', 'on', c.targets.some(t => !t.hit && Math.hypot(t.yaw - c.yaw - c.sy, t.pitch - c.pitch - c.sp) < (Math.atan((t.r || T.aimTargetRadiusM) / t.d) * c.ease + T.aimAssistRad * 0.5) * (dev !== 'keys' ? T.aimThumbMul : 1)));
    if (dev === 'touch' && this.lay === 'tall' && !d.dlg) {
      // the thumbs rest above the words; the resting place only ever rises within a step
      const need = Math.max(k === 'act' ? 150 : 120, Math.ceil($('dock').offsetHeight / 10) * 10 + 20);
      if (this.liftFor !== st) { this.liftFor = st; this.lift = 0; }
      if (need > this.lift) { this.lift = need; $('hud').style.setProperty('--lift', need + 'px'); }
    }
    this.vis('dash', k === 'drive' && c);
    if (k === 'drive' && c) { this.text('speed', String(Math.round(Math.abs(c.car.v) * 2.237))); this.bar('carbar', c.prog); this.vis('fuelrow', c.fuel !== null); if (c.fuel !== null) this.bar('fuelbar', c.fuel); }
  }

  marks(d, peers) {
    this.clear(); const g = this.g, S = this.stage; if (!S.d || d.mode !== 'play') return;
    // Shapes only: words belong at the edges of the screen.
    g.setTransform(this.s, 0, 0, this.s, 0, 0);
    const P = {}, W = this.w, H = this.h, t = d.time;
    const ring = (x, y, r, col, w = 2, to = 7) => { g.beginPath(); g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + to); g.lineWidth = w + 3; g.strokeStyle = 'rgba(0,0,0,.6)'; g.stroke(); g.lineWidth = w; g.strokeStyle = col; g.stroke(); };
    for (const p of peers) { S.project(p.x, p.y + 2.05, p.z, P); if (!P.behind && P.x > 0 && P.x < 1) { const x = P.x * W, y = P.y * H; g.beginPath(); g.moveTo(x - 7, y - 6); g.lineTo(x + 7, y - 6); g.lineTo(x, y + 4); g.closePath(); g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.6)'; g.stroke(); g.fillStyle = '#a8d8f0'; g.fill(); } }
    if (d.step?.k === 'aim' && d.step.prop && d.ch_ && !d.dlg && !this.noMarks) {
      const k = H / 2 / Math.tan(S.v.cam.fov * Math.PI / 360);
      for (const q of d.ch_.targets) if (!q.hit) { S.project(q.x, q.y, q.z, P); if (!P.behind) { g.globalAlpha = 0.35 + 0.15 * Math.sin(t * 3 + q.x); ring(P.x * W, P.y * H, Math.max(14, (q.r || T.aimTargetRadiusM) / q.d * k + 6), '#f0d49c', 1.5); g.globalAlpha = 1; } }
    }
    if (this.ping && this.ping.t > 0) { S.project(this.ping.x, this.ping.y + 1, this.ping.z, P); if (!P.behind) { g.strokeStyle = '#a8d8f0'; g.lineWidth = 2; g.beginPath(); g.arc(P.x * W, P.y * H, 10 + (t * 20) % 14, 0, 7); g.stroke(); } }
    if (d.dlg || !d.free || this.noMarks) return;
    const b = d.me.b, lift = d.w.indoor ? 1.1 : 1.6;
    const draw = (p, opt, main) => {
      const dist = dist2(p, b); S.project(p.x, (p.y ?? b.y) + lift, p.z, P);
      let x = P.x * W, y = P.y * H; const inside = !P.behind && x > 30 && x < W - 30 && y > 60 && y < H - 60;
      if (!inside) {
        if (!main) return;
        let dx = x - W / 2, dy = y - H / 2; if (P.behind) { dx = -dx; dy = Math.abs(dy) + H; }
        const a = Math.atan2(dy, dx), r = Math.min((W / 2 - 36) / Math.abs(Math.cos(a) || 1e-6), (H / 2 - 70) / Math.abs(Math.sin(a) || 1e-6));
        x = W / 2 + Math.cos(a) * r; y = H / 2 + Math.sin(a) * r;
        g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = '#e8c583'; g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 2; g.beginPath(); g.moveTo(12, 0); g.lineTo(-7, -9); g.lineTo(-3, 0); g.lineTo(-7, 9); g.closePath(); g.stroke(); g.fill(); g.restore();
        return;
      }
      const s = (opt ? 6 : 8) + Math.sin(t * 3 + p.x) * 1;
      g.globalAlpha = opt ? clamp(1.4 - dist / (d.w.indoor ? 8 : 30), 0.25, 0.85) : 0.95;
      g.lineWidth = 2; g.strokeStyle = 'rgba(0,0,0,.55)'; g.beginPath();
      if (opt) { g.arc(x, y, s, 0, 7); g.lineWidth = 4; g.stroke(); g.lineWidth = 2; g.strokeStyle = '#dfe8ee'; g.stroke(); }
      else { g.moveTo(x, y - s); g.lineTo(x + s * 0.75, y); g.lineTo(x, y + s); g.lineTo(x - s * 0.75, y); g.closePath(); g.stroke(); g.fillStyle = '#e8c583'; g.fill(); }
      g.globalAlpha = 1;
    };
    const ms = d.markers();
    let near = ms[0]; for (const m of ms) if (dist2(m, b) < dist2(near, b)) near = m;
    if (near && dist2(near, b) > 6) this.far = `${Math.round(dist2(near, b))} m`;
    for (const it of d.items) if (it.opt && !it.done && it !== d.focusItem) draw(it.p, true, false);
    for (const m of ms) if (m !== d.focusItem?.p) draw(m.y === undefined ? { x: m.x, z: m.z, y: d.w.height(m.x, m.z) } : m, false, m === near);
    if (d.step.k === 'hide' && d.ch_.phase === 'calm') for (const c of d.covers) if (dist2(c, b) < 40) draw(c, true, false);
    if (d.step.k === 'stealth') for (const gd of d.ch_.guards) if (gd.alert > 0.05) { S.project(gd.x, d.w.height(gd.x, gd.z) + 2.2, gd.z, P); if (!P.behind) { const hot = gd.alert > 0.7, x = P.x * W, y = P.y * H, r = hot ? 11 : 8; ring(x, y, r, 'rgba(255,255,255,.25)'); ring(x, y, r, hot ? '#ff6a55' : '#f0d49c', 3, Math.min(1, gd.alert) * Math.PI * 2); if (hot) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fillStyle = '#ff6a55'; g.fill(); } } }
  }
}
