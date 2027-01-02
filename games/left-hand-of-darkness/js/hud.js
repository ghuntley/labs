// Everything drawn over the scene: subtitles, choices, gauges, markers.
import { T, SURFACES } from './tuning.js';
import { nameOf, peerLook } from './cast.js';
import { APPROACHES } from './modes.js';
import { ROAD } from './journey.js';
import { keyName } from './input.js';
import { clamp, wrap } from './util.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const live = g => (g.mode && g.mode !== g.idle ? g.mode : null);
const GOLD = '#f0c070', BLUE = '#80c0ff', RED = '#ff5040', GREEN = '#a0f0c0';

const HOW = {
  hold: ['Hold KEY', 'Hold anywhere', 'Hold A'], beat: ['Press KEY', 'Tap anywhere', 'Press A'],
  tune: ['Move the mouse or use the arrow keys', 'Drag on the dial', 'Use the left stick'], weave: ['Arrow keys or click', 'Tap the lit sign', 'D-pad'],
};

// Which arrangement of the interface fits this screen.
export function layoutOf(w, h) {
  const wide = w / h >= 1.2 && w >= 560;
  return { wide, tall: !wide, short: wide && h <= 520, squat: !wide && h < 720, compact: w < 700 || h <= 520 };
}

export function speakerName(l) {
  if (l.as === 'mind') return 'Genly, in Arek\'s voice';
  const n = nameOf(l.w);
  return l.fx === 'mind' ? `${n} · mindspeech` : l.fx === 'radio' && l.w !== 'radio' ? `${n} · by ${l.w === 'stabile' || l.w === 'nim' ? 'ansible' : 'radio'}` : n;
}

// Labels for the action buttons in each situation.
export function verbs(g) {
  const m = live(g);
  if (!m) return g.explore ? { act: g.near || g.going ? (g.going && !g.near ? 'Stop' : 'Look') : 'Go' } : {};
  switch (m.k) {
    case 'trek': {
      if (m.camp) return { act: 'Make camp' };
      const call = (m.s.storm || m.s.blind) && m.callCd <= 0;
      return { act: m.sledge ? 'Heave' : 'Stride', alt: m.windy ? 'Brace' : 'Rest', use: call ? 'Call' : m.rations > 0 ? `Eat ${m.rations}` : m.s.coop ? 'Draw' : null };
    }
    case 'ski': return { act: 'Push', alt: 'Brake' };
    case 'drive': return { act: 'Surge', alt: 'Brake' };
    case 'row': return { act: 'Row', alt: 'Duck' };
    case 'march': return { act: 'Step' };
    case 'sneak': return { act: m.tail ? null : 'Take', alt: 'Crouch' };
    case 'duel': return { act: 'Strike', alt: 'Dodge' };
  }
  return {};
}

export function hintFor(g, dev, keys) {
  const m = live(g), k = a => keyName(keys[a][0]), t = dev === 'touch', pad = dev === 'pad';
  const V = m ? verbs(g) : {}, A = t ? V.act || 'the large button' : pad ? 'A' : k('act'), B = t ? V.alt || 'the side button' : pad ? 'B' : k('alt'), U = t ? V.use || 'the top button' : pad ? 'X' : k('use');
  const mv = t ? 'Left thumb' : pad ? 'Left stick' : [k('up'), k('left'), k('down'), k('right')].join(' ');
  if (!m) return g.explore ? (t ? 'Left thumb to walk · tap a place above or its marker to go there' : `${mv} to walk · ${U} to interact · click a place or its marker to go there`) : '';
  switch (m.k) {
    case 'trek': if (t) return `Push up to set off, then steer · tap ${m.sledge ? 'Heave' : 'Stride'} as the ring closes${m.windy ? ' · hold Brace in gusts' : ''}`;
      return `${pad ? 'Push up' : k('up')} to set off, then steer · ${A} as the ring closes${m.windy ? ` · hold ${B} against gusts` : ''}${m.s.storm || m.s.blind ? ` · ${U} to call out` : m.rations ? ` · ${U} to eat` : ''}`;
    case 'ski': return `Steer through the flags · ${A} to push off · ${B} to brake`;
    case 'drive': return m.s.car ? `Steer around traffic · hold ${B} to slow for checkpoints` : `Keep to the road and dodge falling rock · ${A} to surge`;
    case 'row': return `${A} in rhythm to row · hold ${B} to duck the sonic gun`;
    case 'march': return `Stay in your place in the procession · ${A} to keep step`;
    case 'sneak': { return t ? (m.tail ? 'Reach the hiding places · tap Crouch when watched' : 'Tap Crouch to keep low · hold Take at each mark') : m.tail ? `Reach the hiding places · hold ${B} to crouch when watched` : `Hold ${B} to crouch · hold ${A} at each mark`; }
    case 'duel': return `${A} to strike · ${B} to dodge the red strikes`;
  }
  return '';
}

export class Hud {
  constructor(view, prefs) {
    this.v = view; this.prefs = prefs; this.c = {}; this.marks = $('marks'); this.mc = this.marks.getContext('2d');
    this.gc = $('gauge').getContext('2d'); this.rc = $('ritecv').getContext('2d'); this.cc = $('compass').getContext('2d');
    $('gauge').width = $('gauge').height = 260; $('ritecv').width = $('ritecv').height = 600; $('compass').width = 440; $('compass').height = 60;
    this.bannerT = 0; this.warnT = 0; this.hintT = 0; this.toastT = 0; this.shown = 0; this.hits = []; this.rows = []; this.lay = layoutOf(1280, 720);
  }
  resize(w, h) {
    this.w = w; this.h = h; const d = this.dpr = Math.min(2, devicePixelRatio || 1);
    this.marks.width = w * d; this.marks.height = h * d;
    this.lay = layoutOf(w, h); this.c.targets = null;
    for (const k in this.lay) document.body.classList.toggle(k, this.lay[k]);
    // standing waits along the top edge, leaving the lower edge for what is said
    const st = $('standing'), home = this.lay.tall ? $('tc') : $('tl');
    if (st.parentNode !== home) { if (this.lay.tall) home.prepend(st); else home.append(st); }
    if ($('insight').parentNode !== $('sthead')) $('sthead').append($('insight'));
    this.dock();
    // and on short ones the prompt takes the place of the list of places
    const pr = $('prompt');
    if (this.lay.squat) $('frame').append(pr); else $('bc').prepend(pr);
  }
  // On upright screens the question just asked waits at the top and the answers at the bottom.
  dock() {
    const said = $('said'), tell = $('tell'), up = this.lay.tall && !!this.choice, home = up ? $('tc') : $('talkbox');
    if (said.parentNode !== home) { if (up) home.append(said); else home.prepend(said); }
    // on a short phone the reading of their bearing stays with the answers
    const low = up && this.lay.squat, at = low ? $('talkbox') : said;
    if (tell.parentNode !== at) { if (low) at.prepend(tell); else at.append(tell); }
  }
  text(id, s) { s = String(s); if (this.c[id] !== s) { this.c[id] = s; $(id).textContent = s; } }
  vis(id, on) { on = !!on; const k = 'v' + id; if (this.c[k] !== on) { this.c[k] = on; $(id).hidden = !on; } }
  cls(id, c, on) { on = !!on; const k = id + '.' + c; if (this.c[k] !== on) { this.c[k] = on; $(id).classList.toggle(c, on); } }
  bar(id, v) { v = Math.round(clamp(v, 0, 1) * 200) / 200; const k = 'b' + id; if (this.c[k] !== v) { this.c[k] = v; $(id).style.setProperty('--v', v); } }
  data(k, v) { v = String(v); if (document.body.dataset[k] !== v) document.body.dataset[k] = v; }

  clear() { this.mc.setTransform(1, 0, 0, 1, 0, 0); this.mc.clearRect(0, 0, this.marks.width, this.marks.height); this.hits = []; }
  reset(g, kicker, title) {
    this.c = {}; this.shown = g.score; this.clear();
    this.text('chapter', kicker); this.text('scenename', title);
    for (const id of ['talk', 'result', 'prompt', 'vitals', 'rite', 'gauge', 'standing', 'goalbox', 'toast', 'aim', 'targets', 'compass', 'hint']) this.vis(id, false);
    for (const [id, c] of [['hud', 'over'], ['hud', 'talking'], ['hud', 'choosing'], ['hud', 'riting'], ['hud', 'warned'], ['hud', 'titled'], ['hud', 'going'], ['hud', 'idle'], ['banner', 'on'], ['warn', 'on'], ['bark', 'on'], ['judge', 'on']]) this.cls(id, c, false);
    document.body.classList.remove('beating');
    this.text('hint', ''); $('feed').textContent = ''; $('targets').textContent = ''; this.rows = []; this.aimAt = null; this.pinned = false;
    this.bannerT = this.warnT = this.hintT = this.toastT = this.judgeT = 0; this.choice = null; this.dock();
  }
  banner(k, t, s, dur = 3) { this.text('bkicker', k); this.text('btitle', t); this.text('bsub', s || ''); this.cls('banner', 'on', true); this.cls('hud', 'titled', true); this.bannerT = dur; }
  warn(s, dur = 1.8) { this.text('warn', s); this.cls('warn', 'on', true); this.cls('hud', 'warned', true); this.warnT = dur; if (this.lay.compact) this.unbanner(); }
  unbanner() { this.bannerT = 0; this.cls('banner', 'on', false); this.cls('hud', 'titled', false); }
  unwarn() { this.warnT = 0; this.cls('warn', 'on', false); this.cls('hud', 'warned', false); }
  hint(s, dur = 8) { if (!this.prefs.hints) s = ''; this.text('hint', s); this.hintT = s ? dur : 0; this.vis('hint', s); }
  feed(s) { const f = $('feed'), d = el('div', '', s); f.append(d); while (f.children.length > 4) f.firstChild.remove(); setTimeout(() => d.remove(), 2700); }
  toast(title) { this.text('toasttitle', title); this.vis('toast', true); this.toastT = 4.5; }

  // ---------------------------------------------------------------- dialogue
  line(g, l, voiced) {
    this.vis('talk', true); this.cls('hud', 'talking', true); this.cls('talk', 'choosing', false); this.cls('hud', 'choosing', false);
    this.text('talkwho', l.n ? (['teller', 'myth', 'tuhulme', 'chorhawa', 'oppong'].includes(l.w) ? nameOf(l.w) : '') : speakerName(l));
    this.text('talktext', l.x);
    this.cls('talktext', 'narr', l.n); this.cls('talktext', 'mind', l.fx === 'mind' || l.as === 'mind'); this.cls('talktext', 'radio', l.fx === 'radio');
    this.cls('talktext', 'quiet', voiced && !this.prefs.subs);
    this.vis('tell', false); this.vis('insight', false); this.vis('autobtn', true); this.vis('skiptalk', true); this.vis('next', true);
    $('choices').textContent = ''; this.choice = null; this.dock();
  }
  choose(g) {
    const c = g.choice, P = g.parley; this.choice = c; this.dock();
    this.vis('talk', true); this.cls('hud', 'talking', true); this.cls('talk', 'choosing', true); this.cls('hud', 'choosing', true); this.unbanner();
    this.text('talkwho', c.k !== 'parley' ? 'The moment passes' : c.q.w === P.s.with && !P.s.council && !c.q.fx ? '' : speakerName(c.q)); this.text('talktext', c.q.x);
    for (const k of ['narr', 'mind', 'radio', 'quiet']) this.cls('talktext', k, false);
    this.vis('autobtn', false); this.vis('skiptalk', false); this.vis('next', false);
    const par = c.k === 'parley';
    this.vis('tell', par && this.prefs.hints); this.vis('insight', par);
    if (par) { this.text('tell', `${nameOf(c.q.w)} ${P.tell}`); this.text('insight', `Read them (${P.insight})`); $('insight').disabled = P.insight <= 0 || P.read; }
    $('choices').replaceChildren(...c.opts.map((o, i) => {
      const b = el('button', P.read && o.g > 0 ? 'sure' : ''); b.dataset.pick = o.i;
      b.append(el('kbd', '', String(i + 1)));
      if (o.a) { const A = APPROACHES[o.a]; const s = el('span', 'ap', `${A.icon} ${A.name}`); s.title = A.tip; b.append(s); }
      b.append(el('span', '', o.say ? o.say.x : o.label));
      b.onclick = e => { e.stopPropagation(); this.onPick?.(o.i); };
      return b;
    }));
  }
  endTalk() { this.vis('talk', false); this.cls('hud', 'talking', false); this.cls('hud', 'choosing', false); this.choice = null; this.dock(); }

  handle(g, e, dev) {
    switch (e.type) {
      case 'bark': this.text('barkwho', e.l.n ? '' : speakerName(e.l)); this.text('barktext', e.l.x); this.cls('bark', 'mind', e.l.fx === 'mind'); this.cls('bark', 'on', this.prefs.subs || !e.voiced); break;
      case 'barkEnd': this.cls('bark', 'on', false); break;
      case 'score': this.feed(`${e.why} +${e.n}`); break;
      case 'play': case 'explore': this.hint(hintFor(g, dev, this.prefs.keys), 9); break;
      case 'parley': this.hint(''); break;
      case 'wrong': this.feed('A misstep'); break;
      case 'visit': if (e.sp.opt) this.feed('Insight gained'); break;
      case 'fading': this.warn('The dothe is fading. Heave in rhythm!', 2.5); break;
      case 'winded': this.warn('Winded. Let go to find your pace.', 2.2); break;
      case 'surf': this.feed(e.name); break;
      case 'gustWarn': this.warn(e.dir > 0 ? 'Gust from the left → Brace!' : '← Gust from the right. Brace!'); break;
      case 'warn': this.warn(g.mode?.k === 'drive' ? 'Falling rock!' : 'Falling fire!', 1.2); break;
      case 'fall': this.warn(g.mode?.mate || g.mode?.s.coop ? 'Into the crevasse! The rope holds.' : 'The ice gives way!', 1.6); break;
      case 'camp': this.warn('Nightfall. Hold to make camp.', 3); this.hint(`Hold ${dev === 'touch' ? 'the button' : keyName(this.prefs.keys.act[0])} to pitch the tent`, 6); break;
      case 'lost': this.warn(`${nameOf(g.mode.mate.who)} is lost in the whiteout. Call out!`, 3); break;
      case 'check': this.warn('Checkpoint ahead. Slow down.', 2.5); break;
      case 'flagged': this.warn('Too fast through the checkpoint'); break;
      case 'sonicWarn': this.warn('Sonic gun charging. Duck!', 1.4); break;
      case 'spotted': this.warn('Someone is looking', 1.2); break;
      case 'glance': this.warn('Your watcher looks your way. Crouch!', 1.5); break;
      case 'hurt': if (e.kind === 'bump') this.feed('Stumbled'); break;
      case 'collapse': this.warn('Nothing answers', 1.5); break;
      case 'heave': case 'stroke': this.verdict(e.perfect ? 'Perfect' : e.chain > 1 ? `In rhythm ×${e.chain}` : 'Good'); break;
      case 'miss': if (g.mode?.k !== 'rite') this.verdict('Off beat', true); break;
      case 'cleared': this.hint(''); if (e.k !== 'rite') this.unwarn(); break;
    }
  }

  verdict(s, miss) { this.text('judge', s); this.cls('judge', 'miss', miss); this.cls('judge', 'on', true); this.judgeT = 0.8; }

  // ---------------------------------------------------------------- per frame
  update(g, dt, dev) {
    this.dev = dev;
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) this.unbanner();
    if (this.warnT > 0 && (this.warnT -= dt) <= 0) this.unwarn();
    // one thing is read at a time along the lower edge; a hint waits its turn
    const busy = this.c['bark.on'] || (this.lay.compact && (this.c.vprompt || (dev === 'touch' && this.lay.tall && (this.warnT > 0 || this.bannerT > 0))));
    if (this.hintT > 0 && !busy && (this.hintT -= dt) <= 0) this.hint('');
    this.vis('hint', this.hintT > 0 && !busy);
    if (this.toastT > 0 && (this.toastT -= dt) <= 0) this.vis('toast', false);
    if (this.judgeT > 0 && (this.judgeT -= dt) <= 0) this.cls('judge', 'on', false);
    if (!g.talk && !g.choice && this.c.vtalk) this.endTalk();
    this.shown += (g.score - this.shown) * Math.min(1, dt * 8); if (Math.abs(g.score - this.shown) < 1) this.shown = g.score;
    this.text('score', Math.round(this.shown).toLocaleString('en-US'));
    const m = live(g), P = g.parley;
    this.data('mode', g.kind); this.data('score', g.score); this.data('progress', Math.round(g.progress * 100));

    // a nudge when nothing has moved for a while
    const prog = Math.round(g.progress * 200) + (m && ROAD.has(m.k) ? Math.round(m.d / 5) : 0);
    if (prog !== this.prog || g.talk || g.choice) { this.prog = prog; this.idleT = 0; }
    else if ((this.idleT = (this.idleT || 0) + dt) > T.hintAfterS) { this.idleT = 0; this.hint(hintFor(g, dev, this.prefs.keys) || (m?.help ?? ''), 8); }
    const goal = (m || P || g.explore) && g.goal; this.vis('goalbox', goal); this.cls('hud', 'going', goal && !g.talk && !g.choice); if (goal) {
      this.text('goal', g.goal);
      this.bar('goalbar', m ? m.progress : P ? P.score / P.need : g.exploreProgress);
      let cnt = '';
      if (m && ROAD.has(m.k)) cnt = `${Math.max(0, Math.round(m.K.len - m.d))} m to go` + (m.k === 'trek' && m.C.surf ? ` · ${SURFACES[m.surf].name}` : '') + (m.near && m.s.coop ? ' · In company' : '');
      else if (m?.k === 'sneak') cnt = `${m.tasks.filter(t => t.done).length} / ${m.tasks.length}`;
      else if (m?.k === 'duel') cnt = `${m.alive.length} left`;
      else if (g.explore && !m) { const r = g.explore.spots.filter(s => !s.opt); cnt = `${r.filter(s => s.done).length} / ${r.length}`; }
      this.text('goalcount', cnt);
    }
    this.vis('standing', P && (g.talk || g.choice));
    if (P) {
      this.text('stname', P.s.council ? 'The council' : nameOf(P.s.with));
      const key = P.log.join() + P.need;
      if (this.c.pips !== key) { this.c.pips = key; const bad = P.log.filter(v => v < 0).length; $('pips').replaceChildren(...Array.from({ length: P.need }, (_, i) => el(i < P.score ? 'b' : 'i', '', i < P.score ? '◆' : '◇')), ...Array.from({ length: bad }, () => el('s', '', '✕'))); $('pips').setAttribute('aria-label', `Standing ${P.score} of ${P.need}`); }
      this.text('sttemper', `${P.temper[0]}. ${P.temper[1]}`);
    }

    // vitals
    let g1 = null, g2 = null, kind = '';
    if (m?.k === 'trek') {
      if (m.s.chase) { g1 = ['Lead', m.gap / T.chaseMaxM, `${Math.round(m.gap)}m`]; kind = 'red'; }
      else if (m.clockMax) { g1 = ['Time', m.clock / m.clockMax, `${Math.ceil(m.clock)}s`]; kind = 'red'; }
      else if (m.cold) g1 = ['Warmth', m.hp / 100, Math.ceil(m.hp)];
      g2 = [m.s.dothe ? 'Dothe' : 'Strength', m.str / 100, Math.ceil(m.str)];
      if (!g1) { g1 = g2; g2 = null; }
    } else if (m?.k === 'ski' || m?.k === 'drive' || m?.k === 'row') { g1 = [m.k === 'drive' ? 'Hull' : m.k === 'row' ? 'Nerve' : 'Balance', m.hp / 100, Math.ceil(m.hp)]; kind = 'red'; g2 = ['Speed', m.v / (m.pace * 1.5), `${Math.round(m.v * 3.6)}`]; }
    else if (m?.k === 'sneak') { g1 = ['Seen', m.alert, `${Math.round(m.alert * 100)}%`]; kind = 'alert'; }
    else if (m?.k === 'duel') { g1 = ['Health', m.hp / 100, Math.ceil(m.hp)]; kind = 'red'; }
    this.vis('vitals', g1);
    if (g1) {
      this.text('g1label', g1[0]); this.bar('g1bar', g1[1]); this.bar('g1lag', g1[1]); this.text('g1v', g1[2]); this.cls('g1', 'red', kind === 'red'); this.cls('g1', 'alert', kind === 'alert');
      this.vis('g2', g2); if (g2) { this.text('g2label', g2[0]); this.bar('g2bar', g2[1]); this.text('g2v', g2[2]); this.cls('g2', 'hot', m.s.dothe); }
      const V = verbs(g), sk = dev === 'touch' ? '' : Object.entries(V).filter(([, v]) => v).map(([a, v]) => `${dev === 'pad' ? { act: 'A', alt: 'B', use: 'X' }[a] : keyName(this.prefs.keys[a][0])}|${v}`).join(';');
      if (this.c.sk !== sk) { this.c.sk = sk; $('skills').replaceChildren(...(sk ? sk.split(';') : []).map(s => { const [k, v] = s.split('|'), d = el('span', 'skill'); d.append(el('kbd', '', k), ' ' + v); return d; })); }
    }

    // prompt
    const near = !g.talk && !m && g.explore ? g.near : null, task = m?.k === 'sneak' && !m.tail ? m.near : null;
    this.vis('prompt', near || task);
    if (near || task) { this.text('prompttext', near ? near.label : `Hold: ${task.label}`); this.text('promptkey', dev === 'pad' ? 'A' : keyName(this.prefs.keys[near ? 'use' : 'act'][0])); }

    const gz = !!m && (m.k === 'trek' || m.k === 'row' || m.k === 'march');
    this.vis('gauge', gz); if (gz) this.drawGauge(g, m, dev === 'touch');
    if (this.c.beating !== gz) { this.c.beating = gz; document.body.classList.toggle('beating', gz); }
    const lost = m?.k === 'trek' && !m.camp && (m.s.blind || m.lost);
    this.vis('compass', lost); if (lost) this.drawCompass(m);
    this.cls('hud', 'noted', this.toastT > 0);
    this.vis('rite', m?.k === 'rite'); this.cls('hud', 'riting', m?.k === 'rite'); if (m?.k === 'rite') this.drawRite(m);
    this.cls('hud', 'idle', !m && !g.explore);
    this.list(g, m);
    this.drawMarks(g, m);
  }

  drawCompass(m) {
    const c = this.cc, x = 110; c.setTransform(2, 0, 0, 2, 0, 0); c.clearRect(0, 0, 220, 30);
    const err = m.lost ? Math.atan2(m.mate.mo - m.off, m.mate.md - m.d) - m.h : m.bend(m.d + 20) + clamp(-m.off * 0.03, -0.5, 0.5) - m.h;
    c.fillStyle = 'rgba(6,10,16,.7)'; c.fillRect(0, 0, 220, 30);
    c.fillStyle = '#fff8'; for (let i = -4; i <= 4; i++) c.fillRect(x + i * 24, 20, 1, 8);
    const px = x + clamp(err, -1.2, 1.2) * 80; c.fillStyle = Math.abs(err) < 0.2 ? '#8ae0a0' : '#f0b46a';
    c.beginPath(); c.moveTo(px, 26); c.lineTo(px - 9, 6); c.lineTo(px + 9, 6); c.fill();
    c.fillStyle = '#fff'; c.fillRect(x - 1, 2, 2, 26);
  }

  drawGauge(g, m, pad) {
    const c = this.gc; c.setTransform(2, 0, 0, 2, 0, 0); c.clearRect(0, 0, 130, 130);
    const x = 65, y = 65, R = pad ? 40 : 28, out = pad ? 22 : 34;
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = '#000'; c.shadowBlur = 6;
    const ring = (r, a = 1) => { c.beginPath(); c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + a * Math.PI * 2); };
    const label = (s, dy = 0, size = 14) => { c.fillStyle = '#fff'; c.font = `800 ${size}px Alegreya, sans-serif`; c.fillText(s, x, y + dy); };
    if (m.camp) {
      c.lineWidth = 8; c.strokeStyle = 'rgba(0,0,0,.5)'; ring(R + 4); c.stroke();
      c.strokeStyle = '#f0b46a'; ring(R + 4, m.camp.k); c.stroke();
      label('HOLD'); return;
    }
    if (m.k === 'trek' && !m.started) {
      c.fillStyle = 'rgba(6,10,16,.5)'; ring(R); c.fill(); c.lineWidth = 2; c.strokeStyle = '#cfe0f0'; c.stroke();
      label('▲', -9, 14); label('Set off', 9, pad ? 15 : 13); return;
    }
    const beat = m.k === 'row' ? T.rowBeatS : m.k === 'march' ? T.marchBeatS * 2 : T.heaveBeatS, win = (m.k === 'row' ? T.rowWindowS : T.heaveWindowS) * g.win / beat;
    const u = m.pulse, d = Math.min(u, 1 - u), on = d < win;
    c.fillStyle = on ? 'rgba(240,180,106,.6)' : 'rgba(6,10,16,.55)'; ring(R); c.fill();
    c.lineWidth = 3; c.strokeStyle = on ? '#ffd9a0' : '#cfe0f0'; c.stroke();
    c.lineWidth = pad ? 3 : 2; c.strokeStyle = `rgba(255,255,255,${0.3 + u * 0.7})`; ring(R + (1 - u) * out); c.stroke();
    label((verbs(g).act || '').toUpperCase(), pad ? -5 : 1, pad ? 15 : 13);
    for (let i = 0; i < T.heaveChainMax; i++) {
      const a = pad ? 0 : Math.PI / 2 + (2.5 - i) * 0.3, px = pad ? x + (i - 2.5) * 10 : x + Math.cos(a) * (R + 12), py = pad ? y + 16 : y + Math.sin(a) * (R + 12);
      c.fillStyle = i < m.chain ? '#f0b46a' : 'rgba(255,255,255,.3)'; c.beginPath(); c.arc(px, py, 3, 0, 7); c.fill();
    }
  }

  drawRite(m) {
    this.text('ritelabel', m.label); this.text('ritehelp', m.help);
    this.text('ritehow', this.dev === 'touch' ? HOW[m.kind]?.[1] : this.dev === 'pad' ? HOW[m.kind]?.[2] : HOW[m.kind]?.[0].replace('KEY', keyName(this.prefs.keys.act[0])));
    this.text('ritepips', '●'.repeat(Math.min(m.got, m.n)) + '○'.repeat(Math.max(0, m.n - m.got)));
    const c = this.rc, S = 300; c.setTransform(2, 0, 0, 2, 0, 0); c.clearRect(0, 0, S, S);
    const col = { mind: '#8ac0ff', foretell: '#a8b8ff', ansible: '#80f0c0', radio: '#ffc070', seeing: '#ffe0a0', dothe: '#ff9a60', ember: '#ff8a50', create: '#a0e0ff' }[m.skin] || '#f0c080';
    c.lineCap = 'round'; c.textAlign = 'center'; c.textBaseline = 'middle';
    if (m.collapse > 0) c.globalAlpha = 0.3 + Math.random() * 0.4;
    if (m.flash > 0) { c.fillStyle = col; c.globalAlpha = m.flash * 0.15; c.fillRect(0, 0, S, S); c.globalAlpha = 1; }
    const meter = () => {
      c.lineWidth = 5; c.strokeStyle = '#ffffff22'; c.beginPath(); c.moveTo(40, 280); c.lineTo(260, 280); c.stroke();
      if (m.fill > 0.01) { c.strokeStyle = col; c.shadowColor = col; c.shadowBlur = 10; c.beginPath(); c.moveTo(40, 280); c.lineTo(40 + 220 * m.fill, 280); c.stroke(); c.shadowBlur = 0; }
    };
    const rr = (x, y, w, h, r) => { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); };
    if (m.kind === 'hold') {
      const Y = v => 250 - v * 210, w = m.width;
      c.fillStyle = '#ffffff14'; rr(132, 36, 36, 218, 18); c.fill();
      c.strokeStyle = '#ffffff30'; c.lineWidth = 1; for (let i = 0; i <= 10; i++) { const y = Y(i / 10), l = i % 5 ? 6 : 12; c.beginPath(); c.moveTo(100 - l, y); c.lineTo(100, y); c.moveTo(200, y); c.lineTo(200 + l, y); c.stroke(); }
      // a thread that trembles outside the band
      c.strokeStyle = col + '66'; c.lineWidth = 1.5; c.beginPath();
      for (let i = 0; i <= 40; i++) c.lineTo(150 + Math.sin(i * 0.6 + m.t * 9) * (m.inside ? 2 : 8) * Math.sin(i / 40 * 3.14), 40 + i * 5.25); c.stroke();
      const gr = c.createLinearGradient(0, Y(m.band + w), 0, Y(m.band - w)); gr.addColorStop(0, col + '33'); gr.addColorStop(0.5, col + (m.inside ? 'cc' : '77')); gr.addColorStop(1, col + '33');
      c.fillStyle = gr; rr(114, Y(m.band + w), 72, w * 420, 10); c.fill();
      c.strokeStyle = col; c.lineWidth = 2; if (m.inside) { c.shadowColor = col; c.shadowBlur = 14; } c.stroke(); c.shadowBlur = 0;
      c.fillStyle = '#fff'; c.beginPath(); c.moveTo(150, Y(m.y) - 12); c.lineTo(166, Y(m.y)); c.lineTo(150, Y(m.y) + 12); c.lineTo(134, Y(m.y)); c.fill();
      c.fillRect(100, Y(m.y) - 1.5, 100, 3);
      this.text('ritecue', m.y < m.band - w ? 'HOLD ▲' : m.y > m.band + w ? 'RELEASE ▼' : 'STEADY');
      meter();
    } else if (m.kind === 'beat') {
      const X = v => 30 + v * 240, w = m.width;
      c.fillStyle = '#ffffff14'; rr(26, 136, 248, 28, 14); c.fill();
      c.fillStyle = col + '55'; rr(X(m.mark - w), 126, w * 480, 48, 8); c.fill(); c.strokeStyle = col; c.lineWidth = 1.5; c.stroke();
      c.fillStyle = col; c.shadowColor = col; c.shadowBlur = 12; rr(X(m.mark - T.beatPerfect), 126, T.beatPerfect * 480, 48, 5); c.fill(); c.shadowBlur = 0;
      c.fillStyle = '#fff'; c.fillRect(X(m.x) - 3, 112, 6, 76);
      c.beginPath(); c.moveTo(X(m.x), 112); c.lineTo(X(m.x) - 9, 98); c.lineTo(X(m.x) + 9, 98); c.fill();
      this.text('ritecue', 'PRESS ON THE MARK');
    } else if (m.kind === 'tune') {
      this.text('ritecue', m.inside ? 'HOLD IT THERE' : 'FIND THE SIGNAL');
      const X = v => 150 + v * 115, Y = v => 140 - v * 105, r = m.width * 110;
      c.strokeStyle = '#ffffff18'; c.lineWidth = 1; for (let i = 1; i < 4; i++) { c.beginPath(); c.arc(150, 140, i * 38, 0, 7); c.stroke(); }
      // the waveform settles as you close in
      c.strokeStyle = col + '88'; c.lineWidth = 1.5; c.beginPath();
      for (let i = 0; i <= 60; i++) { const a = Math.min(1, m.near || 0) * 18; c.lineTo(20 + i * 4.33, 140 + Math.sin(i * 0.5 + m.t * 8) * a * Math.sin(i * 0.21 + m.t)); } c.stroke();
      c.fillStyle = col + (m.inside ? '88' : '33'); c.beginPath(); c.arc(X(m.tx), Y(m.ty), r, 0, 7); c.fill(); c.strokeStyle = col; c.lineWidth = 2; c.stroke();
      c.strokeStyle = '#fff'; c.lineWidth = 2.5; const px = X(m.cx), py = Y(m.cy);
      c.beginPath(); c.arc(px, py, 9, 0, 7); c.moveTo(px - 16, py); c.lineTo(px - 5, py); c.moveTo(px + 5, py); c.lineTo(px + 16, py); c.moveTo(px, py - 16); c.lineTo(px, py - 5); c.moveTo(px, py + 5); c.lineTo(px, py + 16); c.stroke();
      meter();
    } else {
      this.text('ritecue', m.lit >= 0 ? 'ANSWER' : 'LISTEN');
      const P = [[150, 62], [238, 150], [150, 238], [62, 150]], G = ['▲', '▶', '▼', '◀'];
      c.strokeStyle = col + '44'; c.lineWidth = 1.5; c.beginPath();
      for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) { c.moveTo(...P[i]); c.lineTo(...P[j]); } c.stroke();
      P.forEach(([x, y], i) => {
        const on = m.lit === i;
        if (on) { c.strokeStyle = col; c.lineWidth = 4; c.beginPath(); c.moveTo(150, 150); c.lineTo(x, y); c.stroke(); }
        c.fillStyle = on ? col : '#1a2433'; c.beginPath(); c.arc(x, y, on ? 36 : 30, 0, 7); c.fill(); c.strokeStyle = col; c.lineWidth = 2; c.stroke();
        if (on) { c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, 43, -Math.PI / 2, -Math.PI / 2 + Math.max(0, m.left ?? 1) * Math.PI * 2); c.stroke(); }
        c.fillStyle = on ? '#10141c' : '#cfe0f0'; c.font = '22px sans-serif'; c.fillText(G[i], x, y + 1);
      });
      m.seq.forEach((_, i) => { c.fillStyle = i < m.si ? col : '#ffffff33'; c.beginPath(); c.arc(150 + (i - (m.seq.length - 1) / 2) * 12, 150, 4, 0, 7); c.fill(); });
    }
    c.globalAlpha = 1;
  }

  // Bearing of a point relative to the way the camera looks, clockwise from straight ahead.
  bearing(g, o) { return -wrap(Math.atan2(o.x - g.p.x, o.z - g.p.z) - this.v.yaw); }
  turnTo(node, a) { const q = Math.round(a * 12) / 12; if (node._a !== q) { node._a = q; node.style.setProperty('--a', q); } }
  set(node, s) { if (node._s !== s) { node._s = s; node.textContent = s; } }

  // The names of places to go, kept at the edge of the screen.
  list(g, m) {
    const free = !this.v.noMarks && !g.talk && !g.choice;
    const all = !free ? [] : g.explore && !m ? g.openSpots : m?.k === 'sneak' ? m.open : [];
    const far = o => Math.hypot(o.x - g.p.x, o.z - g.p.z);
    if (!all.includes(this.aimAt)) { this.aimAt = null; this.pinned = false; }
    if (all.length && !this.pinned) {
      // whatever lies ahead and near
      const cost = o => far(o) + Math.abs(this.bearing(g, o)) * 8 + (o.opt ? 6 : 0) - (o === this.aimAt ? 5 : 0);
      this.aimAt = all.reduce((a, b) => (cost(b) < cost(a) ? b : a));
    }
    const one = this.lay.compact || (this.lay.wide && (this.h < 640 || this.w <= 1000)), shown = one ? all.filter(o => o === this.aimAt) : all;
    this.vis('targets', shown.length && !(this.lay.squat && this.c.vprompt));
    this.cls('hud', 'both', shown.length && this.c.vvitals); this.cls('hud', 'seeking', shown.length);
    if (shown.length) {
      const key = shown.map(o => o.i).join() + '/' + all.length + one + (m ? 's' : 'e');
      if (this.c.targets !== key) {
        this.c.targets = key;
        this.rows = shown.map(o => {
          const b = el(m ? 'div' : 'button', o.opt ? 'extra' : ''), dir = el('i'), dist = el('b');
          b.append(dir, el('em', '', o.opt ? '●' : '◆'), el('span', '', o.label), dist);
          if (!m) b.onclick = e => { e.stopPropagation(); b.blur(); this.aimAt = o; this.pinned = true; this.onGo?.(o); };
          return { o, b, dir, dist };
        });
        const kids = this.rows.map(r => r.b);
        if (one && all.length > 1) {
          const c = el('button', '', `${all.indexOf(this.aimAt) + 1}/${all.length} ›`); c.id = 'cycle'; c.setAttribute('aria-label', 'Next place');
          c.onclick = e => { e.stopPropagation(); this.aimAt = all[(all.indexOf(this.aimAt) + 1) % all.length]; this.pinned = true; };
          kids.push(c);
        }
        $('targets').replaceChildren(...kids);
      }
      for (const r of this.rows) {
        this.set(r.dist, `${Math.round(far(r.o))} m`); this.turnTo(r.dir, this.bearing(g, r.o));
        const on = r.o === this.aimAt; if (r.on !== on) { r.on = on; r.b.classList.toggle('on', on); }
      }
    }

    // the next thing worth steering for on the road
    let aim = null;
    if (free && m && ROAD.has(m.k) && m.k !== 'march') {
      const ahead = [];
      if (m.k === 'trek') {
        if (m.lost) { if (m.callT > 0) aim = [m.mate, nameOf(m.mate.who), BLUE]; }
        else {
          const cr = !m.s.blind && m.K.crev.find(k => k.d > m.d + 4 && k.d < m.d + 45);
          if (cr) aim = [{ x: m.K.cx(cr.d) + cr.gapX, z: -cr.d }, 'Snow bridge', GREEN];
          else for (const it of m.items) if (!it.got && !it.used && it.d > m.d && it.d < m.d + 70) ahead.push(it);
          if (!aim && ahead.length) { const it = ahead.reduce((a, b) => (b.d < a.d ? b : a)); aim = it.kind === 'shelter' ? [it, 'Shelter', '#f0a050'] : [it, m.s.mate || m.s.coop ? 'Provisions' : 'Rest', BLUE]; }
        }
      }
      if (!aim && m.K.len - m.d < 150 && !m.s.blind) aim = [m.K.at(m.K.len), 'Goal', GOLD];
    }
    this.vis('aim', aim);
    if (aim) {
      this.text('aimtext', aim[1]); this.text('aimdist', `${Math.round(far(aim[0]))} m`); this.turnTo($('aimdir'), this.bearing(g, aim[0]));
      if (this.c.aimc !== aim[2]) { this.c.aimc = aim[2]; $('aim').style.setProperty('--c', aim[2]); }
    }
  }

  // Signs only: no words are drawn over the world.
  drawMarks(g, m) {
    const c = this.mc; this.clear(); c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (this.v.noMarks || g.talk || g.choice) return;
    const placed = [], W = this.w, H = this.h, pad = 28;
    const mark = (x, y, z, col, shape, ref, always, big) => {
      const q = this.v.project(x, y, z);
      let sx = q.x, sy = q.y; const off = q.behind || sx < pad || sx > W - pad || sy < pad || sy > H - pad;
      c.save(); c.shadowColor = '#000'; c.shadowBlur = 6; c.fillStyle = col; c.strokeStyle = '#000b'; c.lineWidth = 2;
      if (off) {
        if (!always) { c.restore(); return; }
        let dx = sx - W / 2, dy = sy - H / 2; if (q.behind) { dx = -dx; dy = Math.abs(dy) + H * 0.3; }
        const k = Math.min((W / 2 - pad) / (Math.abs(dx) || 1e-3), (H / 2 - pad * 2) / (Math.abs(dy) || 1e-3)); sx = W / 2 + dx * k; sy = H / 2 + dy * k;
        const step = sy > H / 2 ? -26 : 26;
        for (let n = 0; n < 6 && placed.some(p => Math.abs(p.x - sx) < 24 && Math.abs(p.y - sy) < 24); n++) sy += step;
        placed.push({ x: sx, y: sy });
        c.translate(sx, sy); c.rotate(Math.atan2(dy, dx)); c.beginPath(); c.moveTo(11, 0); c.lineTo(-7, -9); c.lineTo(-3, 0); c.lineTo(-7, 9); c.closePath(); c.fill(); c.stroke();
        c.restore(); return;
      }
      const s = big ? 1.35 : 1; c.translate(sx, sy); c.scale(s, s);
      c.beginPath();
      if (shape === 'o') c.arc(0, 0, 6.5, 0, 7);
      else if (shape === '!') { c.moveTo(0, -10); c.lineTo(9, 7); c.lineTo(-9, 7); c.closePath(); }
      else if (shape === 'v') { c.moveTo(0, 7); c.lineTo(8, -6); c.lineTo(-8, -6); c.closePath(); }
      else { c.moveTo(0, -10); c.lineTo(8, 0); c.lineTo(0, 10); c.lineTo(-8, 0); c.closePath(); }
      c.fill(); c.stroke();
      if (shape === '!') { c.shadowBlur = 0; c.fillStyle = '#fff'; c.fillRect(-1.3, -4, 2.6, 6); c.fillRect(-1.3, 3.2, 2.6, 2.4); }
      if (big) { c.shadowBlur = 0; c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.globalAlpha = 0.6 + Math.sin(g.t * 4) * 0.3; c.beginPath(); c.arc(0, 0, 14, 0, 7); c.stroke(); }
      c.restore();
      if (ref) this.hits.push({ x: sx, y: sy, ref });
    };
    if (g.explore && !m) for (const s of g.openSpots) if (s !== g.near) mark(s.x, s.y + (s.npc ? 2.2 : 1.4), s.z, s.opt ? BLUE : GOLD, s.opt ? 'o' : 'd', s, !s.opt || s === this.aimAt, s === this.aimAt);
    if (m?.k === 'sneak') {
      for (const t of m.open) mark(t.x, t.y + 1.6, t.z, GOLD, 'd', null, true, t === this.aimAt);
      for (const a of m.crew) if (a.see || (a.role === 'tail' && a.glance)) mark(a.x, a.y + 2.3, a.z, RED, '!', null, true);
    }
    if (m?.k === 'duel') for (const a of m.alive) if (a.st === 'wind' || a.st === 'close') mark(a.x, a.y + 2.3, a.z, RED, '!', null, true);
    if (m?.k === 'trek') {
      if (m.lost) mark(m.mate.x, m.mate.y + 2.4, m.mate.z, BLUE, 'd', null, m.callT > 0, true);
      for (const it of m.items) if (!it.got && !it.used && it.d > m.d && it.d < m.d + 70) mark(it.x, it.y + 2, it.z, it.kind === 'shelter' ? '#f0a050' : BLUE, 'o');
      const cr = m.K.crev.find(k => k.d > m.d + 4 && k.d < m.d + 45);
      if (cr && !m.s.blind) { const x = m.K.cx(cr.d) + cr.gapX; mark(x, g.L.height(x, -cr.d) + 1.5, -cr.d, GREEN, 'd', null, false, true); }
    }
    if (m && ROAD.has(m.k) && m.k !== 'march' && m.K.len - m.d < 150 && !m.s.blind) { const e = m.K.at(m.K.len); mark(e.x, g.L.height(e.x, e.z) + 4, e.z, GOLD, 'd', null, true, true); }
    for (const p of this.v.peers) mark(p.rx ?? p.x, (p.ry ?? p.y) + 2.3, p.rz ?? p.z, peerLook(p.id).sign, 'v', null, !!m?.s.coop);
    for (const a of m?.guides || []) if (!a.hidden) mark(a.x, a.y + 2.3, a.z, '#c8d4e2', 'v');
  }
  pick(x, y) { let best = null, bd = 48; for (const h of this.hits) { const d = Math.hypot(h.x - x, h.y - y); if (d < bd) { bd = d; best = h.ref; } } return best; }
}
