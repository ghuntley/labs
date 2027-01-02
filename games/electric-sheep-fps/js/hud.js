// DOM overlay: dialogue, objectives, markers, gauges, the empathy apparatus and tasks.
import { T, FOES } from '../core/tuning.js';
import { needle } from '../core/tasks.js';
import { NAMES } from '../core/game.js';
import { sat, wrap, clamp } from '../core/util.js';

const $ = id => document.getElementById(id);
export const fmt = n => Math.round(n).toLocaleString('en-US');
const COLORS = { rick: '#f0b45a', isidore: '#9fd8c0', iran: '#e8a0b8', rachael: '#c8b0f0', pris: '#b8c8f0', roy: '#f09070', irmgard: '#f0c0a0', luba: '#f0d890', mercer: '#ffe8b0', voices: '#ffe8b0', bryant: '#c8c0a8', resch: '#a8c0d8', garland: '#d8b890', buster: '#ffb060' };

const BOSSES = new Set(Object.values(FOES).filter(f => f.boss && !f.armor).map(f => f.name));
export function cause(by) {
  if (!by || by === 'the dark') return 'You went down';
  if (BOSSES.has(by)) return `Brought down by ${by}`;
  if (by === 'Kipple' || by === 'Misfiring stock') return `Overwhelmed by ${by.toLowerCase()}`;
  const n = /^(T-14|Mission|Nexus)/.test(by) ? by : by.toLowerCase(); return `Brought down by ${/^[aeiou]/i.test(n) ? 'an' : 'a'} ${n}`;
}

export class Hud {
  constructor(prefs) {
    this.prefs = prefs; this.el = {}; for (const e of document.querySelectorAll('#hud [id]')) this.el[e.id] = e;
    this.root = $('hud'); this.cache = {}; this.marks = []; this.timers = {}; this.queue = []; this.log = [];
    this.vk = this.el.vkc.getContext('2d'); this.useBtn = $('t-use'); this.stBtn = $('t-stasis');
    this.tall = matchMedia('(max-width: 700px) and (min-height: 521px)'); this.short = matchMedia('(max-height: 520px)'); this.narrow = matchMedia('(max-width: 1000px)');
    this.reset();
  }
  text(id, t) { if (this.cache[id] !== t) { this.cache[id] = t; this.el[id].textContent = t; } }
  vis(id, on) { on = !!on; if (this.el[id].hidden === on) this.el[id].hidden = !on; }
  cls(id, c, on) { const k = id + '.' + c; on = !!on; if (this.cache[k] !== on) { this.cache[k] = on; (id === 'hud' ? this.root : this.el[id]).classList.toggle(c, on); } }
  bar(id, v) { const k = 'b' + id, s = sat(v).toFixed(3); if (this.cache[k] !== s) { this.cache[k] = s; (this.el[id].tagName === 'I' ? this.el[id] : this.el[id].firstElementChild).style.setProperty('--v', s); } }
  data(k, v) { v = String(v); if (this.root.dataset[k] !== v) this.root.dataset[k] = v; }
  anim(id, c) { const e = this.el[id]; e.classList.remove(c); void e.offsetWidth; e.classList.add(c); }

  reset() {
    for (const id of ['talk', 'choice', 'task', 'vk', 'failed', 'endc', 'prompt', 'cross', 'vitals', 'arms', 'boss', 'goalbar', 'g-stasis']) this.vis(id, false);
    this.el.notice.classList.remove('on'); for (const id of ['hint', 'caption', 'sub']) this.cls(id, 'on', false);
    for (const id of ['goal', 'far', 'chap', 'bounty', 'combo']) this.text(id, '');
    this.el.crew.replaceChildren(); this.el.feed.replaceChildren(); this.el.hurts.replaceChildren();
    this.timers = {}; this.queue = []; this.line = this.choice = this.task = this.subLine = this.vkAct = null; this.shown = 0; this.lastScore = 0; this.lag = 1; this.lagT = 0; this.hp = 1; this.blag = 1; this.blagT = 0; this.side = null; this.crewKey = '';
    this.setMarks([]); this.mode(''); this.cls('hud', 'armed', false); this.cls('hud', 'acting', false); this.cls('hud', 'testing', false); this.cls('hud', 'bossy', false);
  }
  // Health and ammunition live in the bottom corners, or under the objective when thumbs cover those.
  arrange(touch) {
    const tall = this.tall.matches, tight = tall || this.short.matches || this.narrow.matches, key = `${touch}${tall}${tight}`;
    if (this.laid === key) return; this.laid = key; this.cls('hud', 'touchy', touch); this.cls('hud', 'tall', tall);
    const E = this.el;
    // On upright phones notices and the apparatus share a shelf under both corners.
    if (tall) E.shelf.append(E.notice, E.vk); else { E.tl.append(E.notice); E.prompt.after(E.vk); }
    if (touch) E.goalbar.after(E.vitals, E.arms); else E.dock.before(E.vitals, E.arms);
    if (tight) E.goalbar.after(E.boss); else E.tr.before(E.boss);
    this.under = 0;
  }
  mode(m) { this.data('mode', m); }

  // ------------------------------------------------------------ passing notices
  // One notice at a time under the objective. `now` pushes aside whatever is showing.
  note(k, t, s = '', sec = 3.5, kind = '', now = false) {
    const n = { k, t, s, sec, kind, at: this.clock || 0 };
    if (now || !this.timers.notice) this.showNote(n); else { this.queue.push(n); if (this.queue.length > 3) this.queue.shift(); }
  }
  showNote(n) {
    this.text('notek', n.k); this.text('notet', n.t); this.text('notes', n.s);
    this.el.notice.className = n.kind; void this.el.notice.offsetWidth; this.el.notice.classList.add('on'); this.timers.notice = n.sec;
  }
  hint(html, sec = 6) { this.el.hint.innerHTML = html; this.timers.hint = sec; this.waited = 0; }
  unhint() { this.timers.hint = 0; this.cls('hint', 'on', false); }
  caption(t) { if (!this.prefs.captions || !t) return; this.text('caption', `[${t}]`); this.timers.caption = 2.6; }
  leave() { this.unhint(); this.timers.caption = 0; this.side = null; this.queue = []; }
  combo(t) { this.text('combo', t); this.anim('combo', 'pop'); }
  feed(t, color) { const d = document.createElement('div'); d.textContent = t; if (color) d.style.color = color; this.el.feed.append(d); while (this.el.feed.children.length > 3) this.el.feed.firstChild.remove(); setTimeout(() => d.remove(), 4000); }
  crew(rows) {
    const key = JSON.stringify(rows); if (key === this.crewKey) return; this.crewKey = key;
    this.el.crew.replaceChildren(...rows.map(([a, b, c]) => { const li = document.createElement('li'); li.textContent = `${a} · ${typeof b === 'number' ? fmt(b) : b}`; li.style.color = c || ''; return li; }));
  }
  goal(t) { if (this.cache.goal !== t) { this.text('goal', t); if (t) this.anim('goal', 'pop'); } }
  remember(l) { this.log.push(l); if (this.log.length > 60) this.log.shift(); }
  // A line heard in passing, outside the story's own clock.
  aside(l, sec) { this.side = { l, t: sec }; }

  tick(dt, score) {
    this.clock = (this.clock || 0) + dt;
    if (this.timers.notice > 0 && !this.cache['hud.yield'] && (this.timers.notice -= dt) <= 0) { this.timers.notice = 0; this.el.notice.classList.remove('on'); }
    if (!this.timers.notice && this.queue.length) { const n = this.queue.shift(); if (this.clock - n.at < T.noticeWaitSec) this.showNote(n); }
    if (this.side && (this.side.t -= dt) <= 0) this.side = null;
    if (score - this.lastScore >= 100) this.anim('score', 'bump');
    this.lastScore = score;
    this.shown = score < this.shown ? score : Math.min(score, this.shown + Math.max(1, (score - this.shown) * Math.min(1, dt * 8)));
    this.text('score', fmt(this.shown));
  }
  // Subtitles, captions and hints share the dock, the most urgent first.
  lower(dt, line, busy) {
    const show = l => l && !(l.voiced !== false && !this.prefs.subtitles);
    const l = show(line) ? line : this.side && this.prefs.subtitles ? this.side.l : null;
    const sub = !!l && !busy;
    if (sub && this.subLine !== l) {
      this.subLine = l; const s = document.createElement('span'), name = l.name ?? NAMES[l.who];
      if (name) { const b = document.createElement('b'); b.textContent = name + ': '; if (COLORS[l.who]) b.style.color = COLORS[l.who]; s.append(b); }
      s.append(l.text); this.el.sub.replaceChildren(s); this.el.sub.classList.toggle('narr', !name);
    }
    this.cls('sub', 'on', sub);
    const small = this.tall.matches || this.short.matches;
    const cap = this.timers.caption > 0 && !busy && !(sub && small);
    if (this.timers.caption > 0) this.timers.caption -= dt;
    this.cls('caption', 'on', cap);
    const hint = this.timers.hint > 0 && !busy && !(small && (sub || cap)) && this.el.prompt.hidden;
    if (hint) this.timers.hint -= dt; else if (this.timers.hint > 0 && (this.waited += dt) > T.noticeWaitSec) this.timers.hint = 0;
    this.cls('hint', 'on', hint);
    if (this.tall.matches) {
      const E = this.el, u = Math.round(Math.max(E.tl.offsetTop + E.tl.offsetHeight, E.tr.offsetTop + E.tr.offsetHeight));
      if (u !== this.under) { this.under = u; this.root.style.setProperty('--under', u + 'px'); }
      // a subtitle outranks a passing notice when both will not fit above the middle
      const acting = this.cache['hud.acting'];
      const room = innerHeight * T.clearTop - u, need = acting ? E.dock.offsetHeight : 0, nh = E.notice.classList.contains('on') ? (E.notice.offsetHeight || this.nh || 80) : 0; if (nh) this.nh = nh;
      const yieldN = acting && nh > 0 && need > 0 && nh + need + 16 > room; this.cls('hud', 'yield', yieldN);
      const v = u + (yieldN ? 0 : E.shelf.offsetHeight); if (v !== this.below) { this.below = v; this.root.style.setProperty('--below', v + 'px'); }
    } else this.cls('hud', 'yield', false);
  }

  // ------------------------------------------------------------ dialogue
  say(l) {
    this.line = l; this.remember(l);
    this.text('who', l.name || ''); this.el.who.style.color = l.wire ? '' : COLORS[l.who] || '';
    this.text('line', l.text);
    this.cls('talk', 'narr', !l.name); this.cls('talk', 'inner', l.inner); this.cls('talk', 'wire', l.wire);
  }
  choose(c) {
    this.choice = c; this.sel = 0; this.text('ask', c.text); this.cls('choice', 'row3', c.kind !== 'choice');
    this.el['opts-c'].replaceChildren(...c.opts.map((o, i) => { const b = document.createElement('button'), k = document.createElement('kbd'); k.textContent = i + 1; b.append(k, ' ' + o); b.onclick = () => this.onPick?.(i); return b; }));
    this.mark();
  }
  mark() { [...this.el['opts-c'].children].forEach((b, i) => b.classList.toggle('sel', i === this.sel)); }
  moveSel(d) { if (!this.choice) return; const n = this.choice.opts.length; this.sel = (this.sel + d + n) % n; this.mark(); }

  // ------------------------------------------------------------ markers
  setMarks(list) {
    const box = this.el.marks, W = innerWidth, H = innerHeight;
    while (this.marks.length < list.length) { const m = document.createElement('div'); box.append(m); this.marks.push(m); }
    this.marks.forEach((m, i) => {
      const d = list[i]; if (!d) { if (!m.hidden) m.hidden = true; return; } if (m.hidden) m.hidden = false;
      const cls = 'mk ' + (d.cls || ''); if (m.className !== cls) m.className = cls;
      if (d.hp !== undefined) { if (!m.firstChild) m.innerHTML = '<i><b></b></i>'; m.firstChild.firstChild.style.width = (d.hp * 100).toFixed(0) + '%'; }
      else if (m.firstChild) m.textContent = '';
      if (m.style.color !== (d.color || '')) m.style.color = d.color || '';
      if (d.a !== undefined) m.style.setProperty('--a', d.a.toFixed(0) + 'deg');
      m.style.transform = `translate(${(d.x * W).toFixed(1)}px,${(d.y * H).toFixed(1)}px) translate(-50%,-50%)`;
    });
  }
  // Where a world point sits on screen, or on the rim in its direction.
  pin(view, p, x, y, z, o = {}) {
    const q = view.project(x, y, z), off = q.behind || q.x < 0.03 || q.x > 0.97 || q.y < 0.06 || q.y > 0.94;
    if (!off) return { x: q.x, y: q.y, ...o };
    if (o.clip) return null;
    const a = wrap(Math.atan2(x - p.x, z - p.z) - p.yaw), sx = -Math.sin(a), sy = -Math.cos(a);
    return { x: 0.5 + sx * 0.45, y: 0.5 + sy * 0.4, cls: 'edge', a: Math.atan2(sx, -sy) * 180 / Math.PI, off: true };
  }
  hurt(ang) { const i = document.createElement('i'); i.style.transform = `rotate(${(-ang * 180 / Math.PI).toFixed(0)}deg)`; this.el.hurts.append(i); while (this.el.hurts.children.length > 4) this.el.hurts.firstChild.remove(); setTimeout(() => i.remove(), 900); }
  hit(kill) { const h = this.el.hitm; if (!kill && this.killAt > performance.now()) return; if (kill) this.killAt = performance.now() + 250; h.className = ''; void h.offsetWidth; h.className = kill ? 'kill' : 'on'; }

  // ------------------------------------------------------------ combat
  combat(sim, view, dt, marks, on, keys) {
    const p = sim.p, a = sim.arm, armed = on && !!a && !p.dead;
    this.vis('vitals', on && !p.dead); this.vis('arms', armed); this.cls('hud', 'armed', on && !p.dead);
    let boss = null;
    if (on) {
      const v = p.hp / T.maxHp;
      if (v < this.hp - 0.001) this.lagT = T.barHoldSec; this.hp = v;
      if (v > this.lag) this.lag = v; else if ((this.lagT -= dt) < 0) this.lag = Math.max(v, this.lag - dt / T.barDrainSec * 0.5);
      this.bar('hpbar', v); this.bar('hplag', this.lag); this.text('hpv', String(Math.ceil(p.hp))); this.text('hplabel', v < 0.35 ? 'Wounded' : 'Health');
      this.el.hpbar.parentNode.classList.toggle('low', v < 0.35);
      this.bar('dashbar', 1 - Math.max(0, p.dashCd) / T.dashCooldownSec);
      this.vis('g-stasis', sim.stasis);
      if (sim.stasis) { const r = sim.stasisCd <= 0; this.bar('stbar', 1 - Math.max(0, sim.stasisCd) / T.stasisCooldownSec); this.cls('g-stasis', 'ready', r); this.text('stlabel', r ? `Stasis [${keys('stasis')}]` : 'Stasis'); this.stBtn.classList.toggle('cool', !r); }
      for (const f of sim.foes) {
        if (f.dead) continue; if (f.d.boss) boss = f;
        const top = f.y + (f.d.fly ? 0.7 : f.d.h + 0.3), k = this.pin(view, p, f.x, top, f.z);
        if (k.off) { if (!f.d.soft || f.st === 'wind') marks.push({ ...k, cls: f.st === 'wind' ? 'threat wind' : 'threat' }); }
        else if (!f.d.boss && f.hp < f.max && !f.d.soft) marks.push({ x: k.x, y: k.y, cls: 'foe', hp: f.hp / f.max });
        else if (sim.fight && sim.fight.left <= 2 && sim.fight.t > 12 && !f.vis) marks.push({ x: k.x, y: k.y, cls: 'threat', a: 180 });
      }
    }
    if (armed) {
      const w = a.w, rl = sim.reloadT > 0;
      this.text('wname', rl ? 'Reloading' : w.name);
      this.text('ammov', w.mag ? String(a.ammo) : '∞'); this.text('ammom', w.mag ? '/' + w.mag : '');
      this.bar('ammobar', !w.mag ? 1 : rl ? 1 - sim.reloadT / w.reloadSec : a.ammo / w.mag); this.cls('arms', 'low', w.mag && a.ammo <= w.mag * 0.25);
      const sk = sim.arms.length > 1 ? sim.cur + ':' + sim.arms.length : '';
      if (this.cache.slots !== sk) { this.cache.slots = sk; this.el.slots.innerHTML = sk ? sim.arms.map((s, i) => (i === sim.cur ? `<b>${i + 1}</b>` : i + 1)).join('  ') : ''; }
    }
    this.vis('boss', boss && !p.dead); this.cls('hud', 'bossy', boss && !p.dead);
    if (boss) {
      const v = boss.hp / boss.max; if (this.boss !== boss) { this.boss = boss; this.blag = this.bhp = v; }
      if (v < this.bhp) this.blagT = T.barHoldSec; this.bhp = v; if (v > this.blag) this.blag = v; else if ((this.blagT -= dt) < 0) this.blag = Math.max(v, this.blag - dt * 0.4);
      this.text('bossn', boss.d.name); this.bar('bossbar', v); this.bar('bosslag', this.blag);
    }
    return armed;
  }
  cross(sim, view, show, armed, hot) {
    this.vis('cross', show); if (!show) return;
    const w = sim.arm?.w; this.cls('cross', 'calm', !armed); this.cls('cross', 'hot', hot); this.cls('cross', 'wide', armed && (w.pellets > 1 || w.wide)); this.cls('cross', 'aimed', armed && sim.aimK > 0.5);
    if (armed) { const deg = w.spreadDeg * (1 - sim.aimK * 0.6) + sim.bloom + (sim.p.speed > 3 ? 0.6 : 0), g = Math.round(clamp(4 + deg / (view.fov || 60) * innerHeight, 4, 60)); if (g !== this.gap) { this.gap = g; this.el.cross.style.setProperty('--g', g + 'px'); } }
  }
  peers(view, sim, list, marks) { for (const q of list || []) { const k = this.pin(view, sim.p, q.x, q.y + 2.15, q.z, { clip: true, cls: 'peer', color: q.color }); if (k) marks.push(k); } }

  // ------------------------------------------------------------ campaign
  update(g, view, dt, keys, touch, peers) {
    const sim = g.sim, p = sim.p, a = g.act;
    this.arrange(touch); this.tick(dt, g.points);
    const k = a?.task, taskOn = !!k && !g.choice && !!(k.ready || k.done || k.mode === 'react' || (this.task === k && this.taskOn && k.k > 0));
    this.taskOn = taskOn;
    const mode = g.over ? 'end' : p.dead ? 'down' : g.choice ? 'choose' : g.line && !g.line.carried ? 'talk' : taskOn ? 'task' : a?.type === 'fight' ? 'fight' : a?.type === 'fly' ? 'fly' : a ? 'walk' : 'wait';
    this.mode(mode); this.data('goal', a?.type || '');
    this.text('chap', `${g.ch.n}. ${g.ch.title}`);
    const b = g.bounty > 0 && g.sc.me === 'rick' ? `$${fmt(g.bounty)}` : ''; if (b !== this.cache.bounty) { this.text('bounty', b); if (b) this.anim('bounty', 'bump'); }

    // dialogue
    this.vis('talk', mode === 'talk'); this.vis('choice', mode === 'choose'); this.vis('task', mode === 'task'); this.vis('failed', mode === 'down' && g.downT > T.retrySec * 0.6);
    if (mode === 'talk') {
      const l = g.line; if (this.line !== l) this.say(l);
      this.cls('talk', 'voiced', l.voiced); this.vis('again', l.voiced); this.cls('talk', 'mute', l.voiced && !this.prefs.subtitles); if (l.voiced) this.bar('vbar', l.t / l.dur);
    }
    if (g.choice && this.choice !== g.choice) this.choose(g.choice); if (!g.choice) this.choice = null;
    if (mode === 'down') this.text('why', cause(g.downBy));
    if (mode === 'task') this.drawTask(k, keys, touch);
    const test = a?.type === 'test' && !g.over; this.vis('vk', test); this.cls('hud', 'testing', test); if (test) this.drawTest(a);

    // objective
    let label = a && !g.over ? a.label : '';
    if (a?.type === 'seek') label += ` (${a.s.at.length - a.left.length}/${a.s.at.length})`;
    this.goal(label);
    let far = '';
    if (a?.type === 'fight' && sim.fight) far = `${sim.fight.left} left`;
    if (a?.arrived) far = 'Listening…';
    const acting = mode === 'walk' || mode === 'fight' || mode === 'fly' || (mode === 'wait' && !!this.wasActing);
    this.wasActing = acting; this.cls('hud', 'acting', acting);

    const marks = [];
    const armed = this.combat(sim, view, dt, marks, a?.type === 'fight', keys);
    const q = mode === 'walk' ? g.prompt : null;
    this.vis('prompt', q); this.useBtn.classList.toggle('ready', !!q);
    if (q) { const key = keys('use'), t = q.text; if (this.cache.prompt !== t + key) { this.cache.prompt = t + key; this.el.prompt.firstChild.textContent = key; this.el.prompt.lastChild.textContent = t; } this.cls('prompt', 'look', q.look); }

    if (mode === 'walk' && !a.arrived) {
      let near = Infinity;
      for (const t of g.targets()) {
        const d = Math.hypot(t.x - p.x, t.z - p.z); near = Math.min(near, d);
        if (k?.mode === 'scan' && k.ready) continue;
        if (q?.id === t.id) continue;
        marks.push(this.pin(view, p, t.x, t.y + (t.who ? 0.45 : 0.25), t.z));
      }
      if (near < Infinity && near > 3) far = `${Math.round(near)} m`;
      for (const l of g.looks) if (!l.seen && q?.id !== l.at) { const t = g.aimAt(l.at); if (t && Math.hypot(t.x - p.x, t.z - p.z) < 14) { const m = this.pin(view, p, t.x, t.y, t.z, { clip: true, cls: 'look' }); if (m) marks.push(m); } }
    }
    this.vis('goalbar', mode === 'fly');
    if (mode === 'fly') {
      const f = a.fly, n = f.R.gates; this.bar('goalbar', f.i / n); far = f.R.ride ? 'Passenger' : f.i >= n ? 'Holding course' : `Gate ${f.i + 1} of ${n}`;
      if (!f.R.ride) { const m = this.pin(view, f, f.gate.x, f.gate.y, f.gate.z); if (m.off) marks.push(m); }
    }
    this.text('far', far);
    this.cross(sim, view, (mode === 'walk' || mode === 'fight' || (mode === 'task' && (k.aim || k.mode === 'scan'))) && !g.flight, armed, armed ? !!sim.target(0) : !!q);
    this.peers(view, sim, peers, marks); this.setMarks(marks);
    const bg = g.bgLine || (g.line?.carried ? g.line : null);
    if (bg && this.heard !== bg) { this.heard = bg; this.remember(bg); }
    this.lower(dt, bg, mode === 'talk' || mode === 'choose' || mode === 'down' || mode === 'end' || (mode === 'task' && this.short.matches));
    return mode;
  }

  drawTest(a) {
    const c = this.vk, W = 720, H = 120, n = a.s.qs.length, live = a.answered === a.q && a.phase !== 'verdict';
    if (this.vkAct !== a) { this.vkAct = a; this.verdict('', ''); }
    this.text('vkq', a.phase === 'verdict' ? 'Verdict' : `Question ${a.q + 1} of ${n}`);
    this.text('vklog', a.reads.map(r => (r.ok ? '●' : '○')).join(' '));
    c.clearRect(0, 0, W, H);
    c.strokeStyle = 'rgba(140,220,160,0.13)'; c.lineWidth = 1; c.beginPath();
    for (let x = 0; x <= W; x += 40) { c.moveTo(x + 0.5, 0); c.lineTo(x + 0.5, H); } for (let y = 0; y <= H; y += 30) { c.moveTo(0, y + 0.5); c.lineTo(W, y + 0.5); } c.stroke();
    const Y = v => H - 10 - v * (H - 20);
    // guide levels for a strong and a weak response
    c.setLineDash([6, 6]); c.strokeStyle = 'rgba(240,200,120,0.35)'; c.beginPath(); for (const v of [0.86, 0.4]) { c.moveTo(0, Y(v)); c.lineTo(W, Y(v)); } c.stroke(); c.setLineDash([]);
    const span = T.traceWindowSec, lead = 0.8, now = live ? Math.min(a.qt, span - lead) : -1;
    const X = t => (t + lead) / span * W;
    if (live) { c.fillStyle = 'rgba(240,200,120,0.5)'; c.fillRect(X(0), 0, 2, H); }
    [['#8ff0b0', 0, 1], ['#f0b45a', 1.7, 0.82]].forEach(([col, seed, k]) => {
      c.strokeStyle = col; c.lineWidth = seed ? 2 : 3; c.beginPath();
      const end = live ? now : 0.6;
      for (let t = -lead; t <= end; t += 0.03) { const v = live && t >= 0 ? needle(a.read, t - seed * 0.04, seed) * k + (1 - k) * 0.05 : needle('flat', t + (this.clock || 0), seed); const x = X(t), y = Y(v); t === -lead ? c.moveTo(x, y) : c.lineTo(x, y); }
      c.stroke();
    });
  }
  verdict(t, cls) { this.text('vkr', t); this.el.vkr.className = cls; }

  drawTask(k, keys, touch) {
    const E = this.el, key = keys('use');
    if (this.task !== k || this.taskKey !== key + touch) {
      this.task = k; this.taskKey = key + touch; this.text('taskv', k.hint);
      this.vis('lamp', k.mode === 'react'); this.vis('track', k.mode === 'timing' || k.mode === 'scan'); this.vis('needle', k.mode === 'timing'); this.vis('taskp', k.mode !== 'press');
      this.vis('taskb', touch && k.mode !== 'scan'); E.taskb.textContent = k.mode === 'hold' ? 'Hold' : 'Press';
      this.taskHelp = k.mode === 'scan' ? 'Keep the signal at its peak' : touch ? '' : `${k.mode === 'hold' ? 'Hold' : 'Press'} ${key} or Space`;
    }
    this.bar('taskp', k.k);
    if (k.mode === 'react') this.cls('lamp', 'lit', k.lit);
    if (k.mode === 'timing') { E.band.style.left = ((k.c0 - T.catchWindow / 2) * 100).toFixed(1) + '%'; E.band.style.width = T.catchWindow * 100 + '%'; E.needle.style.left = (k.x * 100).toFixed(1) + '%'; }
    if (k.mode === 'scan') { E.band.style.left = '0'; E.band.style.width = (k.sig * 100).toFixed(0) + '%'; }
    this.text('taskh', k.done ? 'Done' : k.note || this.taskHelp || (k.n > 1 ? `${k.i} of ${k.n}` : ''));
  }
  taskEv(e) { if (e === 'miss') this.anim('task', 'bad'); else if (e === 'ok') { this.el.task.classList.add('good'); clearTimeout(this.goodT); this.goodT = setTimeout(() => this.el.task.classList.remove('good'), 200); } }
  reading(e) { this.verdict(e.ok ? `✓ ${e.read}` : `✗ It was ${e.read.toLowerCase()}`, e.ok ? 'ok' : 'no'); }

  // ------------------------------------------------------------ sweep
  sweep(s, view, dt, keys, touch, now) {
    const sim = s.sim, S = s.view; this.arrange(touch); this.tick(dt, s.score); this.data('goal', 'sweep');
    if (!sim || !S) { this.mode('wait'); this.goal('Joining the sweep'); return; }
    const p = sim.p; this.mode(p.dead ? 'down' : 'fight'); this.cls('hud', 'acting', true);
    const left = Math.max(0, Math.ceil((S.end - now) / 1000));
    let goal, far = `${S.lives} revive${S.lives === 1 ? '' : 's'} left`;
    if (S.st === 0) goal = `Wave ${S.wave + 1} of 5 in ${left}s`;
    else if (S.st === 1) goal = `Wave ${S.wave + 1} of 5 · ${S.foes.length + S.queue.length} left`;
    else { goal = S.st === 2 ? 'Site cleared' : 'Sweep failed'; far = `Next site in ${left}s`; }
    if (p.dead && S.st < 2) { goal = s.out ? 'Out of revives' : `Back in ${Math.max(1, Math.ceil(T.reviveSec - s.downT))}s`; far = s.out ? 'Your team must clear this wave' : far; }
    this.goal(goal); this.text('far', far);
    const marks = []; const armed = this.combat(sim, view, dt, marks, true, keys);
    this.cross(sim, view, armed, armed, armed && !!sim.target(0));
    this.peers(view, sim, s.peers, marks); this.setMarks(marks); this.lower(dt, null, false);
  }
}
