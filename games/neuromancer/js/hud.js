// DOM overlay: dialogue, objectives, markers, gauges and tasks.
import { CAST, nameOf } from '../core/cast.js';
import { T } from '../core/tuning.js';
import { dist2, sat } from '../core/util.js';

const $ = id => document.getElementById(id);
export const fmt = n => Math.round(n).toLocaleString('en-US');
const GLYPHS = ['▲', '▶', '▼', '◀'];

export class Hud {
  constructor(prefs) {
    this.prefs = prefs; this.el = {}; for (const e of document.querySelectorAll('#hud [id]')) this.el[e.id] = e;
    this.timers = {}; this.marks = []; this.cache = {}; this.toasts = []; this.log = []; this.shown = 0; this.lag = 1; this.lagT = 0;
    this.root = $('hud'); this.held = {}; this.waited = {}; this.serial = {}; this.tight = {}; this.count = 0;
    // The shape of the screen decides how notices share the edges.
    const mq = q => matchMedia(q);
    this.mq = { narrow: mq('(max-width: 700px)'), short: mq('(max-height: 520px)'), tall: mq('(max-width: 700px) and (min-height: 521px)') };
    GLYPHS.forEach((g, i) => { const b = document.createElement('button'); b.textContent = g; b.setAttribute('aria-label', ['Up', 'Right', 'Down', 'Left'][i]); b.addEventListener('pointerdown', e => { e.preventDefault(); this.onPick?.(i); }); b.addEventListener('click', e => { if (e.detail === 0) this.onPick?.(i); }); this.el.seq.append(b); });
  }
  get touch() { return document.body.classList.contains('touch'); }
  get small() { return this.mq.narrow.matches || this.mq.short.matches; }
  // On upright phones the thumbs own the bottom, so passing notices hang under the corner columns.
  get hangs() { return this.touch && this.mq.tall.matches; }
  measure() {
    if (this.root.hidden || !this.mq.tall.matches) return;
    const { tl, tr } = this.el, right = tr.offsetTop + tr.offsetHeight;
    const first = ['card', 'optic', 'toast', 'hint', 'caption'].map(id => this.el[id]).find(e => e.parentNode === tl && this.up(e.id));
    let drop = 0;
    if (first) { const prev = [...tl.children].slice(0, [...tl.children].indexOf(first)).filter(e => e.offsetHeight).pop(); drop = Math.max(0, right - (tl.offsetTop + (prev ? prev.offsetTop + prev.offsetHeight : 0))); }
    const under = Math.max(right, tl.offsetTop + tl.offsetHeight);
    const put = (k, v) => { if (this.cache[k] !== v) { this.cache[k] = v; this.root.style.setProperty(k, v + 'px'); } };
    put('--drop', drop); put('--under', under);
  }
  on(id) { return this.el[id].classList.contains('on'); }
  up(id) { return this.on(id) && !this.held[id]; }
  // Decide which passing notices may show, and where, so that no stack grows into the middle of the screen.
  arrange() {
    let m = this.root.dataset.mode; if (m === 'next' && this.laid) m = this.laid; else this.laid = m;
    const act = m === 'play' || m === 'run' || m === 'raid', over = m === 'failed' || m === 'chapterEnd';
    const small = this.small, hangs = act && this.hangs, short = this.mq.short.matches, prompt = !this.el.prompt.hidden;
    // On short screens a hint or caption for dialogue joins the corner column, clear of the dialogue box.
    const aside = short && !act && !over;
    if (aside !== !!this.aside) {
      this.aside = aside;
      if (aside) this.el.tl.append(this.el.hint, this.el.caption); else this.el.dock.prepend(this.el.hint, this.el.caption);
    }
    const order = this.lookUp ? ['sub', 'optic', 'toast', 'card', 'hint', 'caption'] : ['sub', 'optic', 'card', 'toast', 'hint', 'caption'];
    const held = {}; let left = 0, low = 0;
    for (const id of order) {
      if (!this.on(id)) continue;
      const side = id === 'card' || id === 'toast' || id === 'optic' || (aside && id !== 'sub');
      let ok = !over;
      if (id === 'hint' && (m === 'task' || m === 'choose' || prompt)) ok = false;
      if (id === 'card' && (m === 'task' || m === 'choose')) ok = false;
      if (ok) {
        if (hangs) ok = left + low === 0;
        else if (side) ok = left === 0 && !(short && act && id === 'toast' && !this.lookUp && m !== 'play');
        else ok = low === 0 || (!small && act && id === 'hint' && low === 1 && this.on('sub'));
      }
      if (ok) { if (side) left++; else low++; } else held[id] = true;
    }
    const put = () => { for (const id of order) if (!!held[id] !== !!this.held[id]) this.el[id].classList.toggle('held', !!held[id]); this.held = { ...held }; };
    this.root.classList.toggle('hangs', hangs); this.root.classList.toggle('acting', act);
    // Whatever would still reach into the middle waits, or is trimmed to fit.
    const sig = [m, innerWidth, innerHeight, hangs, prompt, this.cache.goal, this.prefs.textSize, this.line?.text.length, this.el.crew.childElementCount, this.el.feed.childElementCount, this.el.linkbox.hidden, this.el.bl.hidden, (this.waited.toast || 0) >= T.noticeWaitSec, ...order.map(id => this.on(id) && !held[id] ? this.serial[id] : 0)].join();
    if (sig === this.sig) { Object.assign(held, this.tight); put(); this.measure(); return; }
    this.sig = sig; this.tight = {};
    this.el.toast.style.maxHeight = '';
    put(); this.measure();
    const H = innerHeight, W = innerWidth;
    for (const id of [...order].reverse()) {
      if (!this.up(id) || id === 'sub' || id === 'optic') continue;
      const e = this.el[id], r = e.getBoundingClientRect(), o = e.offsetParent; if (!o) continue;
      const top = o.getBoundingClientRect().top + e.offsetTop, bottom = top + e.offsetHeight;
      if (r.right < W * 0.3 || r.left > W * 0.7 || bottom - 4 < H * T.clearTop || top + 4 > H * T.clearBottom) continue;
      // something the player chose to read is shown regardless, trimmed if it must be
      if (id === 'toast' && (this.lookUp || (this.waited.toast || 0) >= T.noticeWaitSec)) { e.style.maxHeight = Math.max(60, H * T.clearTop - top) + 'px'; continue; }
      held[id] = this.tight[id] = true; put(); this.measure();
    }
  }
  text(id, t) { if (this.cache[id] !== t) { this.cache[id] = t; this.el[id].textContent = t; } }
  vis(id, on) { on = !!on; if (this.el[id].hidden === on) this.el[id].hidden = !on; }
  bar(id, v) { const k = 'b' + id, s = sat(v).toFixed(3); if (this.cache[k] !== s) { this.cache[k] = s; (this.el[id].tagName === 'I' ? this.el[id] : this.el[id].firstElementChild).style.setProperty('--v', s); } }
  anim(id, c) { const e = this.el[id]; e.classList.remove(c); void e.offsetWidth; e.classList.add(c); }
  timed(id, sec) { this.el[id].classList.add('on'); this.timers[id] = sec; this.waited[id] = 0; this.serial[id] = ++this.count; this.arrange(); }
  drop(id) { this.timers[id] = 0; this.waited[id] = 0; this.el[id].classList.remove('on'); }

  reset() {
    for (const id of ['talk', 'choice', 'task', 'failed', 'endc', 'prompt', 'reticle', 'bl', 'g-hp', 'g-en', 'g-al', 'goalbar']) this.vis(id, false);
    $('t-act')?.classList.remove('ready');
    for (const id of ['optic', 'card', 'toast', 'hint', 'caption', 'sub']) this.el[id].classList.remove('on', 'held');
    this.timers = {}; this.waited = {}; this.held = {}; this.lookUp = false; this.laid = ''; this.sig = ''; this.toasts = []; this.line = null; this.choice = null; this.task = null; this.text('goal', ''); this.text('far', ''); this.text('chap', ''); this.el.crew.replaceChildren(); this.el.feed.replaceChildren(); this.el.combo.textContent = '';
    this.setMarks([]); this.shown = 0; this.lag = 1;
  }
  card(k, t, s = '', sec = 3.5) { this.text('cardk', k); this.text('cardt', t); this.text('cards', s); this.timed('card', sec); }
  hint(html, sec = 5) { this.el.hint.innerHTML = html; this.timed('hint', sec); }
  unhint() { this.drop('hint'); }
  // What belonged to the place just left.
  leave() { this.drop('hint'); this.drop('caption'); if (this.lookUp) this.drop('toast'); this.toasts = this.toasts.filter(n => !n.look); }
  caption(t) { if (!this.prefs.captions || !t) return; this.text('caption', `[${t}]`); this.timed('caption', 2.5); }
  optic(t) { this.text('optic', t); this.timed('optic', 3 + t.length * 0.06); }
  combo(t) { this.el.combo.textContent = t; this.anim('combo', 'pop'); }
  feed(t, color) { const d = document.createElement('div'); d.textContent = t; if (color) d.style.color = color; this.el.feed.append(d); while (this.el.feed.children.length > 4) this.el.feed.firstChild.remove(); setTimeout(() => d.remove(), 4000); }
  toast(n, look, sec = 0) { if (look) { this.drop('card'); this.toasts.unshift({ ...n, look, sec }); this.drop('toast'); } else if (this.toasts.length < 3) this.toasts.push(n); }
  goal(t) { if (this.cache.goal !== t) { this.text('goal', t); if (t) this.anim('goal', 'pop'); } }

  say(line) {
    this.line = line; this.typed = 0; const c = CAST[line.who];
    this.log.push(line); if (this.log.length > 60) this.log.shift();
    this.text('who', line.note ? line.title : nameOf(line.who)); this.el.who.style.color = c?.color || '';
    this.el.talk.classList.toggle('narr', !line.who); this.el.talk.classList.toggle('note', !!line.note);
    this.voiced = !!this.voice?.has(line); this.el.talk.classList.toggle('voiced', this.voiced); this.vis('again', this.voiced); this.bar('vbar', 0);
    const a = document.createElement('span'), b = document.createElement('span'); b.className = 'ghost'; this.el.line.replaceChildren(a, b); this.parts = [a, b]; this.n = -1;
    this.typed = this.voiced || this.prefs.textSpeed >= 3 ? 1e9 : 0; this.type(this.typed);
  }
  type(n) { const t = this.line.text; n = Math.min(t.length, Math.floor(n)); if (n === this.n && n) return; this.n = n; this.parts[0].textContent = t.slice(0, n); this.parts[1].textContent = t.slice(n); }
  // returns true when the line was still typing and has now been completed
  finishLine() { if (this.line && this.n < this.line.text.length) { this.typed = 1e9; this.type(1e9); return true; } return false; }
  sub(line, sec = 0) {
    this.log.push(line); const s = document.createElement('span');
    if (sec && !this.prefs.subtitles) { this.drop('sub'); return; }
    if (line.who) { const b = document.createElement('b'); b.textContent = nameOf(line.who) + ': '; b.style.color = CAST[line.who]?.color || ''; s.append(b); }
    s.append(line.text); this.el.sub.replaceChildren(s); this.timed('sub', sec ? sec + 0.4 : 2.5 + line.text.length / 18);
  }
  choose(c) {
    this.choice = c; this.sel = 0; this.text('ask', c.text);
    this.el['opts-c'].replaceChildren(...c.opts.map((o, i) => { const b = document.createElement('button'); const k = document.createElement('kbd'); k.textContent = i + 1; b.append(k, ' ' + o.text); b.onclick = () => this.onPick?.(i); return b; }));
    this.mark();
  }
  mark() { [...this.el['opts-c'].children].forEach((b, i) => b.classList.toggle('sel', i === this.sel)); }
  moveSel(d) { if (!this.choice) return; const n = this.choice.opts.length; this.sel = (this.sel + d + n) % n; this.mark(); }

  setMarks(list) {
    const box = this.el.marks;
    while (this.marks.length < list.length) { const m = document.createElement('div'); box.append(m); this.marks.push(m); }
    this.marks.forEach((m, i) => {
      const d = list[i]; if (!d) { if (!m.hidden) m.hidden = true; return; } m.hidden = false;
      const cls = 'mk ' + (d.cls || ''); if (m.className !== cls) m.className = cls;
      if (d.hp !== undefined) { if (!m.firstChild?.firstChild) m.innerHTML = '<i><b></b></i>'; m.firstChild.firstChild.style.width = (d.hp * 100).toFixed(0) + '%'; }
      else if (m.firstChild) m.textContent = '';
      m.style.color = d.color || '';
      m.style.transform = `translate(${(d.x * innerWidth).toFixed(1)}px,${(d.y * innerHeight).toFixed(1)}px) translate(-50%,-100%)`;
    });
  }
  pin(view, x, y, z, o = {}) {
    const p = view.project(x, y, z); const edge = p.behind || p.x < 0.04 || p.x > 0.96 || p.y < 0.08 || p.y > 0.94;
    if (edge) { if (o.clip) return null; let dx = p.x - 0.5, dy = p.y - 0.5; if (p.behind) { dx = -dx; dy = Math.abs(dy) + 0.3; } const k = 0.44 / Math.max(Math.abs(dx), Math.abs(dy) * 1.1, 1e-3); return { x: 0.5 + dx * k, y: 0.5 + dy * k, cls: 'edge' }; }
    return { x: p.x, y: p.y, ...o };
  }
  health(v, label, dt) {
    this.vis('g-hp', v !== null); if (v === null) return;
    this.text('hplabel', label); this.text('hpv', String(Math.ceil(v * 100)));
    if (v < (this.hp ?? 1) - 0.001) this.lagT = 0.4; this.hp = v;
    if (v > this.lag) this.lag = v; else if ((this.lagT -= dt) < 0) this.lag = Math.max(v, this.lag - dt * 0.8);
    this.bar('hpbar', v); this.bar('hplag', this.lag); this.el.hpbar.parentNode.classList.toggle('low', v < 0.35);
  }
  gauge(id, label, v) { this.vis('g-' + id, v !== null); if (v === null) return; this.text(id + 'label', label); this.bar(id + 'bar', v); }

  tick(dt, score) {
    for (const id in this.timers) {
      if (!(this.timers[id] > 0)) continue;
      // a notice held back for a more urgent one waits its turn
      if (this.held[id] && (id === 'toast' || id === 'hint' || id === 'optic') && (this.waited[id] || 0) < T.noticeWaitSec) { this.waited[id] = (this.waited[id] || 0) + dt; continue; }
      if ((this.timers[id] -= dt) <= 0) this.drop(id);
    }
    if (this.toasts.length && !this.on('toast')) {
      const n = this.toasts.shift(), k = document.createElement('div'), b = document.createElement('b'), p = document.createElement('div');
      k.className = 'lbl'; k.textContent = n.look ? 'Examined' : 'Added to archive'; b.textContent = n.title; p.textContent = n.text; this.el.toast.replaceChildren(k, b, p);
      this.lookUp = !!n.look;
      this.timed('toast', n.look ? Math.max(n.sec ? n.sec + 1 : 0, 4 + n.text.length / 16) : Math.min(9, 3 + n.text.length / 25));
    }
    if (score - (this.lastScore || 0) >= 100) this.anim('score', 'bump');
    this.lastScore = score;
    this.shown = score < this.shown ? score : Math.min(score, this.shown + Math.max(1, (score - this.shown) * Math.min(1, dt * 8)));
    this.text('score', fmt(this.shown));
  }

  // ------------------------------------------------------------ campaign
  update(g, view, dt, keys) {
    this.tick(dt, g.score);
    const m = g.mode; if (this.root.dataset.mode !== m) this.root.dataset.mode = m;
    this.text('chap', `${g.ch.n}. ${g.ch.title}`);
    this.vis('talk', m === 'say'); this.vis('choice', m === 'choose'); this.vis('task', m === 'task'); this.vis('failed', m === 'failed' && g.wait <= 0);
    if (m === 'say') {
      if (this.line !== g.line) this.say(g.line);
      this.typed += dt * T.textCps * this.prefs.textSpeed; this.type(this.typed);
      if (this.voiced) {
        const v = this.voice, live = v.cur?.step === g.line && v.cur.st !== 'none' && v.on;
        this.bar('vbar', live ? v.progress : 1); this.el.talk.classList.toggle('mute', !this.prefs.subtitles && live);
        this.el.talk.classList.toggle('speaking', live && v.speaking);
      } else this.el.talk.classList.remove('mute', 'speaking');
    }
    if (m === 'choose' && this.choice !== g.choice) this.choose(g.choice); if (m !== 'choose') this.choice = null;
    if (m === 'failed') this.text('why', g.why || 'You failed');
    if (m === 'task') this.drawTask(g.task, g.goal?.label, keys);
    const marks = [];
    if (g.course) { this.text('far', ''); if (!this.el.prompt.hidden) { this.vis('prompt', false); $('t-act')?.classList.remove('ready'); } this.course(g.course, view, dt, g.cur?.label); return; }
    this.vis('reticle', false); this.vis('goalbar', false);
    const G = m === 'play' ? g.goal : null;
    let label = G ? G.label : '';
    if (G?.t === 'gather') label += ` (${G.at.length - G.left.length}/${G.at.length})`;
    if (G?.t === 'fight') label += ` · ${g.foes.filter(f => f.st !== 'dead').length} left`;
    if (m !== 'task') this.goal(label);
    this.health(G?.t === 'fight' ? g.p.hp / T.hp : null, 'Health', dt);
    this.gauge('en', g.p.cloaked ? 'Cloaked' : 'Cloak', G?.t === 'sneak' ? g.p.cloak : null);
    this.gauge('al', g.alert > 0 ? 'Spotted!' : 'Alert', G?.t === 'sneak' ? g.alert : null);
    const f = G && g.focus();
    if (this.el.prompt.hidden === !!f) { this.vis('prompt', f); $('t-act')?.classList.toggle('ready', !!f); }
    if (f) { const t = (f.kind === 'look' ? 'Examine: ' : '') + f.label; if (this.cache.prompt !== t + keys.act) { this.cache.prompt = t + keys.act; this.el.prompt.firstChild.textContent = keys.act; this.el.prompt.lastChild.textContent = t; this.el.prompt.classList.toggle('look', f.kind === 'look'); } }
    this.vis('bl', G?.t === 'fight' || G?.t === 'sneak');
    // Markers carry no words; the distance to the nearest one sits under the objective.
    let near = Infinity;
    if (G && view.K && !view.loading) {
      for (const t of g.targets()) { const d = dist2(t, g.p); if (d > 2.5) { near = Math.min(near, d); marks.push(this.pin(view, t.x, view.K.floorAt(t.x, t.z) + 2.3, t.z)); } }
      for (const e of g.foes) if (e.st !== 'dead' && !e.watch) { const k = this.pin(view, e.x, view.K.floorAt(e.x, e.z) + 2.2, e.z); if (k.cls !== 'edge') { k.cls = 'foe'; k.hp = e.hp / e.max; } else k.cls = 'threat'; marks.push(k); }
      if (G.hunter) { const k = this.pin(view, G.hunter.x, 2.2, G.hunter.z); k.cls = 'threat'; marks.push(k); }
    }
    this.text('far', near < Infinity ? `${Math.round(near)} m` : '');
    this.peerMarks(view, marks); this.setMarks(marks); this.arrange();
  }
  peerMarks(view, marks) { if (view.K && !view.cv) for (const e of view.peers.values()) if (e.f && e.f.root.visible) { const k = this.pin(view, e.x, view.K.floorAt(e.x, e.z) + 2.1, e.z, { clip: true, cls: 'peer', color: e.p.color }); if (k) marks.push(k); } }

  drawTask(t, label, keys) {
    const E = this.el;
    if (this.task !== t) {
      this.task = t; this.text('taskl', label || ''); this.text('taskv', t.verb);
      const seq = t.base === 'seq', hold = t.base === 'hold';
      this.vis('seq', seq); this.vis('track', !seq && !hold); this.vis('sweet', t.base === 'timing'); this.vis('taskb', !seq && keys.touch);
      E.taskb.textContent = hold ? 'Hold' : t.base === 'steady' ? 'Hold to push right' : 'Press';
      E.taskp.style.height = hold ? '18px' : '';
      this.text('taskh', keys.touch ? { timing: 'Tap when the needle is in the band', hold: 'Keep holding', steady: 'Hold to push right, release to drift left', seq: 'Watch, then repeat' }[t.base]
        : { timing: `Press ${keys.act} or Space in the band`, hold: `Hold ${keys.act} or Space`, steady: `Steer with ${keys.left} ${keys.right}, or hold Space`, seq: 'Watch, then repeat with the arrow keys or 1–4' }[t.base]);
    }
    this.bar('taskp', t.progress);
    const place = (id, c, w) => { E[id].style.left = ((c - w / 2) * 100).toFixed(1) + '%'; if (w) E[id].style.width = (w * 100).toFixed(1) + '%'; };
    if (t.base === 'timing') { place('band', t.goal, t.window); place('sweet', t.goal, T.taskPerfect); place('needle', t.pos, 0); }
    if (t.base === 'steady') { place('band', t.band, (t.window * 0.75 + 0.04) * 2); place('needle', t.pos, 0); E.track.classList.toggle('in', !!t.inside); }
    if (t.base === 'seq') { const s = t.showing >= 0 ? t.showing : this.litT > performance.now() ? this.lit : -1; [...E.seq.children].forEach((b, i) => b.classList.toggle('lit', i === s)); this.text('taskv', t.show > 0 ? 'Watch the pattern' : `${t.verb} (${t.got}/${t.n})`); }
  }
  taskEv(e) { if (e.i !== undefined) { this.lit = e.i; this.litT = performance.now() + 150; } if (e.type === 'bad') this.anim('task', 'bad'); else if (e.type !== 'done') { this.el.task.classList.add('good'); setTimeout(() => this.el.task.classList.remove('good'), 150); if (e.type === 'perfect') this.combo('Perfect'); } }

  // ------------------------------------------------------------ courses
  course(c, view, dt, label, prog) {
    const d = c.def; this.goal(label || d.label); this.vis('bl', true); this.vis('goalbar', true); this.bar('goalbar', prog ?? c.progress);
    this.health(d.safe ? null : c.hp / T.courseHp, d.kind === 'matrix' ? 'Integrity' : 'Condition', dt);
    this.gauge('en', 'Boost', c.boost); this.gauge('al', c.furyT > 0 ? 'Fury!' : 'Fury', d.fury ? (c.furyT > 0 ? c.furyT / 6 : c.fury) : null);
    const marks = [];
    if (view.cv && !view.loading) {
      const t = c.target; this.vis('reticle', t);
      if (t) { const p = view.project(t.x, t.y, -t.s); this.el.reticle.style.transform = `translate(${p.x * innerWidth}px,${p.y * innerHeight}px) rotate(45deg)`; }
      for (const v of view.cv.peers.values()) { const k = this.pin(view, v.position.x, v.position.y + 3, v.position.z, { clip: true, cls: 'peer', color: v.userData.p.color }); if (k) marks.push(k); }
    } else this.vis('reticle', false);
    this.setMarks(marks); this.arrange();
  }
  runEv(e) {
    const w = { gate: e.perfect ? 'Perfect gate' : 'Gate', kill: 'Destroyed', breach: 'Ice breached', near: 'Near miss', dodge: 'Dodged' }[e.type];
    if (w) this.combo(`${w} +${e.pts}${e.combo > 2 ? `  ×${e.combo}` : ''}`);
    if (e.type === 'fury') this.combo('FURY');
    if (e.type === 'line' && !e.queued) this.sub(e.line);
  }
}
