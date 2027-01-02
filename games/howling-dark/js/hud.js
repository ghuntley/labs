// Heads-up display, world markers and dialogue.
import { T } from './tuning.js';
import { nameOf } from './cast.js';
import { VIRTUE_INFO } from './campaign.js';
import { keyName } from './input.js';
import { clamp, dist2 } from './util.js';
import { Board } from './board.js';

const $ = id => document.getElementById(id);
const fmt = n => Math.round(n).toLocaleString('en-US');
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

export function hintFor(g, dev, keys) {
  const k = a => keyName(keys[a][0]), t = dev === 'touch', pad = dev === 'pad';
  const A = t ? 'Strike' : pad ? 'X' : `${k('act')} or click`, D = t ? 'Dodge' : pad ? 'A' : k('dodge'), P = t ? 'Parry' : pad ? 'RB' : `${k('alt')} or right-click`, S = t ? 'Stun' : pad ? 'Y' : k('special');
  const move = t ? 'Left thumb to move, drag right to look' : pad ? 'Left stick to move' : `${k('up')}${k('left')}${k('down')}${k('right')} to move, drag to look`;
  const use = t ? 'Tap the prompt' : pad ? 'Press A' : `Press ${k('use')}`;
  const press = t ? 'Tap' : pad ? 'Press A' : 'Press Space or click', hold = t ? 'Hold' : pad ? 'Hold A' : 'Hold Space or the mouse';
  if (g.ch.arena) return `${A} to strike, hold it for a heavy blow. ${P} against amber, ${D} against red. ${S} to stun.`;
  switch (g.kind) {
    case 'talk': case 'debate': case 'quiz': case 'ask': return `${move}. ${use} to speak.`;
    case 'follow': return `${move}. Keep up with ${nameOf(g.st.a[0])}.`;
    case 'struggle': return `${press} again and again to break free.`;
    case 'steady': return `${hold} to lift the needle and let go to lower it. Keep it inside the band.`;
    case 'search': return `${move}. Examine each blue marker in any order.`;
    case 'go': return `${move}. Follow the golden marker.`;
    case 'collect': return 'Gather the drifting lights.';
    case 'focus': return `${t ? 'Tap' : pad ? 'Press A' : 'Press Space or click'} as the closing ring meets the circle.`;
    case 'escape': return `Run for the marker. ${D} to roll clear of the marked ground.`;
    case 'chase': return 'Keep close behind.';
    case 'sneak': return g.st.a.length ? 'Wait while a sentry watches the way. Slip past when the gaze turns aside.' : 'Stand still whenever you are watched.';
    case 'defend': return `Keep them off ${nameOf(g.st.a[0])}. ${S} to stun at range.`;
    case 'duel': case 'doom': return `Parry (${P}) just before a cut lands, then strike back. Dodge (${D}) red attacks. Hold ${A} to break a guard.`;
    case 'boss': return `Dodge (${D}) the slams and cut at the joints while it recovers.`;
    case 'fight': case 'survive': return `${A} to strike, hold for a heavy blow. ${P} against amber cuts, ${D} against red. ${S} to stun.`;
  }
  return '';
}

export class Hud {
  constructor(view, prefs) { this.view = view; this.prefs = prefs; this.c = $('marks'); this.x = this.c.getContext('2d'); this.cache = {}; this.board = new Board(prefs); }
  text(id, v) { if (this.cache[id] !== v) { this.cache[id] = v; $(id).textContent = v; } }
  bar(id, v) { v = Math.round(clamp(v, 0, 1) * 500) / 500; if (this.cache[id] !== v) { this.cache[id] = v; $(id).style.setProperty('--v', v); } }
  vis(id, on) { on = !on; if (this.cache['h' + id] !== on) { this.cache['h' + id] = on; $(id).hidden = on; } }
  cls(id, c, on) { on = !!on; const k = id + '.' + c; if (this.cache[k] !== on) { this.cache[k] = on; $(id).classList.toggle(c, on); } }
  data(k, v) { v = String(v); if (this.cache['d' + k] !== v) { this.cache['d' + k] = v; $('hud').dataset[k] = v; } }
  resize(w, h) { this.w = w; this.h = h; const s = Math.min(devicePixelRatio || 1, 2); this.s = s; this.c.width = w * s; this.c.height = h * s; }
  clear() { this.x.setTransform(1, 0, 0, 1, 0, 0); this.x.clearRect(0, 0, this.c.width, this.c.height); }

  reset(g) {
    this.cache = {}; this.g = g; this.shown = g.score; this.bannerT = 0; this.hintT = 0; this.judgeT = 0; this.idleT = 0; this.board.t = null; this.board.update(g, 'keys');
    for (const k in $('hud').dataset) delete $('hud').dataset[k];
    $('feed').textContent = ''; $('skills').textContent = ''; $('choices').textContent = '';
    this.text('scenename', g.ch.title);
    for (const id of ['result', 'talk', 'prompt', 'boss', 'vitals']) this.vis(id, false);
    this.cls('hud', 'over', false); this.cls('hud', 'talking', false);
    for (const id of ['bark', 'warn', 'banner']) this.cls(id, 'on', false);
    this.text('hint', '');
    this.skills = [];
    for (const [key, label, get] of [['act', 'Strike', () => 0], ['alt', 'Parry', () => 0], ['dodge', 'Dodge', () => g.p.rollCd / T.rollCooldownS], ['special', 'Stun', () => g.p.cd / g.perks.stunCd], ['art', 'Art', () => 1 - g.p.resolve / T.resolveMax]]) {
      const e = el('span', 'skill'); e.append(el('kbd', '', keyName(this.prefs.keys[key][0])), ' ' + label); $('skills').append(e); this.skills.push({ e, get, key });
    }
    $('auto').setAttribute('aria-pressed', String(!!this.prefs.auto));
  }
  banner(kicker, title, sub, t = 3.2) { this.text('bkicker', kicker); this.text('btitle', title); this.text('bsub', sub); this.bannerT = t; this.cls('banner', 'on', true); }
  hint(t, dur = 8) { this.text('hint', this.prefs.hints ? t : ''); this.hintT = dur; }
  feed(t) { const f = $('feed'), d = el('div', '', t); f.append(d); while (f.children.length > 4) f.firstChild.remove(); setTimeout(() => d.remove(), 2700); }

  call(t, ok, dur = 0.9) { this.text('judge', t); this.cls('judge', 'bad', !ok); this.judgeT = dur; }
  artKey() { return this.dev === 'touch' ? 'Tap Art' : this.dev === 'pad' ? 'Press LB' : `Press ${keyName(this.prefs.keys.art[0])}`; }
  handle(g, e) {
    switch (e.type) {
      case 'ready': if (!this.toldArt) { this.toldArt = true; this.hint(`Resolve is full. ${this.artKey()} to unleash ${g.art.name}.`, 6); } else this.feed(`${g.art.name} ready`); break;
      case 'art': this.call(g.art.name, true, 1.4); break;
      case 'undying': this.call('Not this way', true, 1.6); break;
      case 'execute': this.feed('Finishing blow'); break;
      case 'shield': if (e.broke) this.feed('Shield spent'); break;
      case 'insight': this.feed('You see through a weak argument'); break;
      case 'pit': this.banner(e.boss ? 'A champion approaches' : 'The Pit of Memory', `Wave ${e.n}`, '', 1.8); break;
      case 'spawn': if (e.f.D.armor && !this.toldArmor) { this.toldArmor = true; this.hint('Armoured foes shrug off light cuts. Hold strike to gather a heavy blow.', 6); } break;
      case 'score': this.feed(`${e.why} +${e.n}`); break;
      case 'bark': if (e.l) { this.text('barkwho', e.l.h || (e.l.w === 'narr' ? '' : nameOf(e.l.w))); this.text('barktext', e.l.t); } this.cls('bark', 'on', !!e.l && this.prefs.subs); break;
      case 'line': this.line(g); break;
      case 'talkEnd': if (!g.talk) { this.vis('talk', false); this.cls('hud', 'talking', false); } break;
      case 'virtue': { const v = VIRTUE_INFO[e.g]; this.feed(`${v.icon} ${v.name} · ${v.text}`); break; }
      case 'right': this.feed(`Well said +${T.scoreRight}`); break;
      case 'wrong': this.feed('That missed the mark'); break;
      case 'lore': this.feed(`Memory: ${e.l.h}`); break;
      case 'phase': this.feed(`${nameOf(e.f.who)} grows fiercer`); break;
      case 'block': if (e.broke) this.feed('Guard broken'); else if (!this.toldBlock) { this.toldBlock = true; this.hint('Your cuts are being turned aside. Parry, or hold strike to gather a blow that breaks the guard.', 6); } break;
      case 'wave': if (g.spawned > 4) this.feed('More are coming'); break;
      case 'focus': if (g.board || (e.ok && e.perfect)) break; this.call(e.ok ? (g.trial?.kind === 'struggle' ? 'Free' : 'Steady') : 'Too soon or too late', e.ok); break;
      case 'step': this.idleT = 0; break;
    }
  }

  line(g) {
    const l = g.line; if (!l) return;
    this.vis('talk', true); this.cls('hud', 'talking', true);
    const asking = !!l.menu;
    this.cls('talk', 'asking', asking);
    const who = l.menu === 'debate' ? 'Persuade' : l.menu === 'ask' ? 'Ask' : l.menu === 'choice' ? '' : l.h || (l.w === 'narr' ? '' : (g.find(l.w)?.guise?.name || nameOf(l.w)) + (l.as === 'off' ? ' · afar' : ''));
    this.text('talkwho', who);
    this.text('talktext', asking ? l.q : l.t);
    this.cls('talktext', 'narr', (!asking || l.menu === 'choice') && l.w === 'narr');
    this.cls('talktext', 'mute', !asking && !this.prefs.subs && !!g.ch.vo?.[l.v] && this.prefs.voice > 0 && !this.prefs.muted);
    const ch = $('choices'); ch.textContent = '';
    if (asking) l.opts.forEach((o, i) => {
      const b = el('button', o.locked ? 'locked' : o.leave ? 'leave' : o.need ? 'rare' : ''); b.dataset.pick = i; b.disabled = !!o.used || !!o.locked;
      b.append(el('kbd', '', o.locked ? '✕' : String(i + 1)), el('span', '', o.t));
      if (o.g) { const v = VIRTUE_INFO[o.g]; b.append(el('em', 'v-' + o.g, `${v.icon} ${v.name}${o.need ? (o.locked ? ` ${g.points(o.g)}/${o.need}` : ` ${o.need}`) : ''}`)); }
      if (o.locked) b.title = `Needs ${o.need} ${VIRTUE_INFO[o.g].name}`;
      b.onclick = ev => { ev.stopPropagation(); this.onPick?.(i); }; ch.append(b);
    });
    const D = g.debate, H = g.hub, n = D ? D.need : H ? H.need : g.quiz != null ? g.st.items.length : 0, got = D ? D.got : H ? Math.min(H.got, H.need) : g.quiz || 0;
    this.vis('insight', l.menu === 'debate' && D?.insight > 0);
    this.vis('pips', n > 0);
    if (n) $('pips').replaceChildren(...Array.from({ length: n }, (_, i) => el('i', i < got ? 'on' : '')), el('span', '', ` ${got} of ${n}`));
    this.vis('next', !asking); this.vis('skiptalk', !asking); this.vis('auto', !asking);
    this.data('line', g.talk.i); this.data('asking', asking ? 1 : 0);
  }

  update(g, dt, dev) {
    const p = g.p, k = g.kind, act = g.phase === 'act' && !g.talk;
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) this.cls('banner', 'on', false);
    if (act && this.hintT > 0 && (this.hintT -= dt) <= 0) this.text('hint', '');
    this.judgeT -= dt; this.dev = dev;
    this.cls('judge', 'on', this.judgeT > 0 && !g.talk);
    this.board.update(g, dev);
    this.shown = g.score - this.shown < 2 ? g.score : this.shown + (g.score - this.shown) * Math.min(1, dt * 10);
    this.text('score', fmt(Math.floor(this.shown)));
    const hp = Math.ceil(p.hp);
    this.data('score', g.score); this.data('hp', hp); this.data('chapter', g.ch.n); this.data('step', g.si); this.data('mode', k);
    this.data('state', g.done ? 'done' : g.failed ? 'failed' : g.talk ? 'talk' : 'live');
    this.data('progress', Math.round(g.progress * 100));
    this.text('chapter', g.pit ? `Wave ${g.pit.n}` : `Chapter ${g.ch.n} · ${g.si + 1}/${g.ch.steps.length}`); this.text('goal', g.st.o);
    this.bar('goalbar', g.pit ? g.sub : g.progress); this.bar('hpbar', p.hp / p.maxHp); this.bar('hplag', p.hp / p.maxHp); this.text('hpv', String(hp));
    const armed = g.fighting || (g.phase === 'act' && ['escape', 'sneak', 'chase'].includes(k));
    this.vis('vitals', armed); this.cls('hud', 'armed', armed); this.vis('skills', g.fighting);
    this.vis('shieldrow', g.fighting); this.vis('resolverow', g.fighting);
    if (g.fighting) {
      for (const s of this.skills) s.e.style.setProperty('--v', clamp(s.get(), 0, 1).toFixed(2));
      const full = p.resolve >= T.resolveMax;
      this.bar('shieldbar', p.shield / g.perks.shield); this.text('shieldv', String(Math.ceil(p.shield)));
      this.bar('resolvebar', p.resolve / T.resolveMax); this.text('resolvev', full ? 'Ready' : String(Math.floor(p.resolve)));
      this.cls('resolverow', 'full', full); this.cls('hud', 'ready', full); this.data('resolve', Math.floor(p.resolve));
    } else this.cls('hud', 'ready', false);

    let count = '', g2 = null, warn = '';
    if (g.phase === 'act') {
      const m = g.marks[0];
      if (k === 'search') {
        const left = g.marks.filter(x => !x.done), nx = left.sort((a, b) => dist2(a, p) - dist2(b, p))[0];
        count = `${g.marks.length - left.length} of ${g.marks.length} examined` + (nx && !g.talk ? ` · ${nx.label}, ${Math.ceil(dist2(nx, p))} m` : '');
      }
      else if (k === 'collect') { const ms = g.pickups.filter(q => q.kind === 'mote'); count = `${ms.filter(q => q.got).length} of ${ms.length} gathered`; }
      else if (k === 'survive' || k === 'defend') { count = `Hold for ${Math.ceil(Math.max(0, g.clock))} s`; if (g.ward) g2 = [nameOf(g.ward.who).split(' ')[0], g.ward.hp / g.ward.maxHp, Math.ceil(g.ward.hp)]; }
      else if (k === 'fight') count = `${g.killed} of ${g.total} defeated`;
      else if (g.focus) count = `${g.focus.got} of ${g.focus.need}`;
      else if (g.trial && !g.board && g.trial.need > 1) count = `${g.trial.got} of ${g.trial.need}`;
      else if (g.guide) { count = `${nameOf(g.guide.a.who)} · ${Math.ceil(dist2(g.guide.a, p))} m`; if (g.guide.wait) warn = `${nameOf(g.guide.a.who)} is waiting for you`; }
      else if (m && !g.talk && (k === 'go' || m.kind === 'meet')) count = `${m.kind === 'meet' ? m.label + ' · ' : ''}${Math.ceil(dist2(m, p))} m`;
      else if (k === 'chase' && g.quarry) { count = nameOf(g.quarry.who); const d = dist2(g.quarry, p); g2 = ['Gap', 1 - d / T.chaseMaxM, Math.round(d) + 'm']; if (d > T.chaseMaxM * 0.75) warn = 'Falling behind'; }
      else if (m && (k === 'escape' || k === 'sneak')) {
        count = `${Math.ceil(dist2(m, p))} m to go`;
        if (k === 'sneak') {
          g2 = ['Suspicion', g.alert, Math.round(g.alert * 100), true];
          const w = g.actors.find(a => a.role === 'guard' && (a.glance ? a.gs !== 'away' : a.sees));
          if (w) warn = w.glance ? (w.gs === 'warn' ? 'About to look back. Stop!' : 'Stay still') : 'You are being watched';
        }
      }
      if (act && g.marks.length && p.speed < 0.5) { this.idleT += dt; if (this.idleT > T.hintAfterS) { this.idleT = 0; this.hint('Follow the marker on screen to continue.', 6); } } else if (p.speed > 1) this.idleT = 0;
    }
    if (g.done || g.failed || g.talk) warn = '';
    this.text('goalcount', count);
    this.vis('g2', !!g2); if (g2) { this.text('g2label', g2[0]); this.bar('g2bar', g2[1]); this.text('g2v', String(g2[2])); this.cls('g2', 'hot', !!g2[3]); }
    if (warn) this.text('warn', warn); this.cls('warn', 'on', !!warn);
    const boss = g.foes.find(f => f.boss && f.st !== 'dead');
    this.vis('boss', !!boss); if (boss) { this.text('bossname', nameOf(boss.who)); this.bar('bossbar', boss.hp / boss.maxHp); }
    const near = g.near && act && !g.near.auto;
    this.vis('prompt', !!near);
    if (near) { this.text('prompttext', g.near.kind === 'meet' ? `Speak with ${g.near.label}` : g.near.label); this.text('promptkey', dev === 'pad' ? 'A' : keyName(this.prefs.keys.use[0])); }
    if (dev === 'touch' && (this.layT = (this.layT || 0) - dt) <= 0) {
      this.layT = 0.25;
      const tl = Math.round($('tl').getBoundingClientRect().bottom), v = $('vitals'), sc = $('score').getBoundingClientRect();
      const under = Math.max(tl, v.hidden ? 0 : Math.round(v.getBoundingClientRect().bottom), this.h > this.w ? Math.round(Math.max(sc.bottom, $('tr').firstElementChild.getBoundingClientRect().bottom)) : 0);
      if (this.cache.lay !== tl + ':' + under) { this.cache.lay = tl + ':' + under; $('hud').style.setProperty('--tl', tl + 'px'); $('hud').style.setProperty('--under', under + 'px'); }
    }
    this.draw(g);
  }

  // Text never sits over the middle of the view: the canvas draws shapes only.
  draw(g) {
    const x = this.x, V = this.view, w = this.w, h = this.h; this.clear();
    if (g.talk || g.done || g.failed || !w || g.phase !== 'act' || g.board) return;
    x.setTransform(this.s, 0, 0, this.s, 0, 0); x.lineJoin = 'round'; x.lineCap = 'round';
    const diamond = (px, py, r, c, fill = true) => {
      x.beginPath(); x.moveTo(px, py - r); x.lineTo(px + r, py); x.lineTo(px, py + r); x.lineTo(px - r, py); x.closePath();
      x.lineWidth = 5; x.strokeStyle = 'rgba(0,0,0,.6)'; x.stroke(); x.fillStyle = 'rgba(0,0,0,.5)'; x.fill(); x.lineWidth = 2.5; x.strokeStyle = c; x.stroke();
      if (fill) { x.beginPath(); const q = r * 0.45; x.moveTo(px, py - q); x.lineTo(px + q, py); x.lineTo(px, py + q); x.lineTo(px - q, py); x.fillStyle = c; x.fill(); }
    };
    const stroke = (pts, c, lw = 4) => { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.lineWidth = lw + 4; x.strokeStyle = 'rgba(0,0,0,.7)'; x.stroke(); x.lineWidth = lw; x.strokeStyle = c; x.stroke(); };
    const mark = (o, dy, c, r = 10) => {
      const s = V.project(o.x, o.y + dy, o.z); let px = s.x, py = s.y; const m = 40;
      if (s.behind || px < m || px > w - m || py < m || py > h - m) {
        let dx = px - w / 2, dyy = py - h / 2; if (s.behind) { dx = -dx; dyy = Math.abs(dyy) + h * 0.3; }
        const k = Math.min((w / 2 - m) / (Math.abs(dx) || 1e-3), (h / 2 - m - 40) / (Math.abs(dyy) || 1e-3)); px = w / 2 + dx * k; py = h / 2 + dyy * k;
        const a = Math.atan2(dyy, dx), ca = Math.cos(a), sa = Math.sin(a), P = (u, v) => [px + ca * u - sa * v, py + sa * u + ca * v];
        stroke([P(r + 4, -7), P(r + 11, 0), P(r + 4, 7)], c, 3);
      }
      diamond(px, py, r, c);
    };
    const bang = (px, py, c) => { stroke([[px, py - 20], [px, py - 9]], c, 5); stroke([[px, py - 2], [px, py - 1.5]], c, 5); };
    for (const m of g.marks) if (!m.done && !m.hidden && m !== g.near) mark(m, m.npc ? V.hOf(m.npc) + 0.5 : 2, m.kind === 'look' ? '#7cd0ff' : '#f6d080');
    for (const q of g.pickups) if (!q.got && q.kind === 'mote') mark(q, 0.6, '#9cc0ff', 7);
    if (g.guide && !g.guide.end && dist2(g.guide.a, g.p) > 4) mark(g.guide.a, V.hOf(g.guide.a) + 0.5, '#f6d080', 8);
    if (g.quarry) mark(g.quarry, 2.4, '#ff8060');
    if (g.ward) mark(g.ward, 2.4, '#7cd0ff');
    for (const a of g.actors) if (a.role === 'guard') {
      const s = V.project(a.x, a.y + V.hOf(a) + 0.4, a.z); if (s.behind) continue;
      const c = a.gs === 'look' ? '#ff5040' : a.gs === 'warn' ? '#ffb040' : '#90a8c8', o = a.gs === 'look' ? 9 : a.gs === 'warn' ? 5 : 0;
      x.beginPath(); x.moveTo(s.x - 14, s.y); x.quadraticCurveTo(s.x, s.y - o * 2, s.x + 14, s.y); x.quadraticCurveTo(s.x, s.y + o * 2, s.x - 14, s.y);
      x.lineWidth = 6; x.strokeStyle = 'rgba(0,0,0,.7)'; x.stroke(); x.fillStyle = 'rgba(0,0,0,.5)'; x.fill(); x.lineWidth = 3; x.strokeStyle = c; x.stroke();
      if (o) { x.beginPath(); x.arc(s.x, s.y, o * 0.5, 0, 7); x.fillStyle = c; x.fill(); }
    }
    for (const f of g.foes) {
      if (f.st === 'dead') continue;
      const s = V.project(f.x, f.y + V.hOf(f) + 0.35, f.z);
      if (s.behind || s.x < 0 || s.x > w) { mark(f, 1.2, '#ff5040', 7); continue; }
      if (!f.boss) {
        const bw = f.D.armor ? 70 : 50; x.fillStyle = f.D.armor ? 'rgba(200,210,230,.8)' : 'rgba(0,0,0,.6)'; x.fillRect(s.x - bw / 2 - 1, s.y - 3, bw + 2, 6);
        x.fillStyle = 'rgba(0,0,0,.8)'; x.fillRect(s.x - bw / 2, s.y - 2, bw, 4);
        x.fillStyle = f.open > 0 ? '#ffd060' : f.st === 'wind' ? '#ffb040' : '#e8503c'; x.fillRect(s.x - bw / 2, s.y - 2, bw * clamp(f.hp / f.maxHp, 0, 1), 4);
        if (f.open > 0 && !f.D.armor && f.hp < f.maxHp * T.executeFrac) diamond(s.x, s.y - 16, 8, '#ffd060');
      }
      if (f.st === 'wind') {
        if (f.mv === 'cut' || f.mv === 'shoot') bang(s.x, s.y - 10, '#ffb040');
        else if (f.mv === 'flurry') { bang(s.x - 6, s.y - 10, '#ffb040'); bang(s.x + 6, s.y - 10, '#ffb040'); }
        else { stroke([[s.x - 9, s.y - 30], [s.x + 9, s.y - 12]], '#ff5040', 5); stroke([[s.x + 9, s.y - 30], [s.x - 9, s.y - 12]], '#ff5040', 5); }
      }
    }
    for (const pr of V.peers) { const s = V.project(pr.x, g.L.ground(pr.x, pr.z) + 2.2, pr.z); if (!s.behind) stroke([[s.x - 7, s.y - 6], [s.x, s.y], [s.x + 7, s.y - 6]], '#7fb0ff', 3); }
    const p = g.p, ring = (cx, cy, R, u, c, lw) => { x.lineWidth = lw; x.strokeStyle = 'rgba(255,255,255,.15)'; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.stroke(); x.strokeStyle = c; x.beginPath(); x.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + clamp(u, 0, 1) * Math.PI * 2); x.stroke(); };
    if (p.act === 'charge') { const s = V.project(p.x, p.y + 1, p.z); if (!s.behind) ring(s.x, s.y, 44, p.hold / g.perks.charge, p.full ? '#ffffff' : '#8ab4ff', 5); }

    // Gauges for moments of focus keep to the side, or low on a tall screen.
    const tall = h > w, cx = tall ? w / 2 : w * 0.78, cy = tall ? h * (this.dev === 'touch' ? 0.78 : 0.68) : h * 0.5, U = Math.min(w, h);
    const pips = (got, need, y) => { for (let i = 0; i < need; i++) { x.fillStyle = i < got ? '#f6d080' : 'rgba(255,255,255,.3)'; x.beginPath(); x.arc(cx + (i - (need - 1) / 2) * 18, y, 5, 0, 7); x.fill(); } };
    const disc = r => { x.fillStyle = 'rgba(0,0,0,.45)'; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); };
    const tr = g.trial, F = g.focus;
    if (tr?.kind === 'struggle') {
      const R = Math.min(U * 0.11, 80) * (1 + tr.kick * 0.08);
      disc(R + 14); ring(cx, cy, R, tr.v, tr.v > 0.7 ? '#ffe0a0' : '#e8503c', 12);
      for (const d of [-1, 1]) stroke([[cx + d * R * 0.2, cy - R * 0.3], [cx + d * R * 0.5, cy], [cx + d * R * 0.2, cy + R * 0.3]], '#fff4e0', 5);
      if (tr.need > 1) pips(tr.got, tr.need, cy + R + 30);
    } else if (tr?.kind === 'steady') {
      const H = Math.min(h * (tall ? 0.26 : 0.5), 360), top = cy - H / 2, Y = v => top + (1 - clamp(v, 0, 1)) * H, b0 = Y(tr.mid + tr.band), b1 = Y(tr.mid - tr.band);
      x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(cx - 34, top - 14, 96, H + 28);
      x.fillStyle = tr.inside ? 'rgba(246,208,128,.55)' : 'rgba(138,180,255,.3)'; x.fillRect(cx - 22, b0, 44, b1 - b0);
      x.strokeStyle = tr.inside ? '#f6d080' : '#8ab4ff'; x.lineWidth = 2; x.strokeRect(cx - 22, b0, 44, b1 - b0);
      const y = Y(tr.y); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(cx - 30, y); x.lineTo(cx, y - 9); x.lineTo(cx + 30, y); x.lineTo(cx, y + 9); x.fill();
      x.fillStyle = 'rgba(255,255,255,.15)'; x.fillRect(cx + 42, top, 8, H); x.fillStyle = '#f6d080'; x.fillRect(cx + 42, Y(tr.v), 8, H * clamp(tr.v, 0, 1));
      if (tr.need > 1) pips(tr.got, tr.need, top + H + 28);
    } else if (F) {
      const R = Math.min(U * 0.05, 44), span = F.per * 0.75, band = Math.min(1, F.win / span) * R * 2.5;
      disc(R * 3.5);
      x.strokeStyle = 'rgba(255,210,120,.3)'; x.lineWidth = Math.max(4, band * 2); x.beginPath(); x.arc(cx, cy, R, 0, 7); x.stroke();
      x.strokeStyle = '#f6d080'; x.lineWidth = 3; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.stroke();
      if (F.t >= 0) { const r = R + (1 - F.u) * R * 2.5, inside = Math.abs(1 - F.u) * span <= F.win; x.strokeStyle = inside ? '#ffffff' : '#8ab4ff'; x.lineWidth = inside ? 6 : 4; x.beginPath(); x.arc(cx, cy, Math.max(2, r), 0, 7); x.stroke(); }
      pips(F.got, F.need, cy);
    }
  }
}
