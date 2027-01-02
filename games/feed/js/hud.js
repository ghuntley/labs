// Everything drawn over the scene: subtitles, choices, the feed's offers, gauges and markers.
import { T } from './tuning.js';
import { nameOf, peerLook, speakerName } from './cast.js';
import { APPROACHES, field } from './modes.js';
import { CAT_NAMES, PERKS, persona } from './feed.js';
import { keyName } from './input.js';
import { clamp, wrap } from './util.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const GOLD = '#ffc040', BLUE = '#60c8ff', RED = '#ff5040', GREEN = '#70f0a0', PINK = '#ff4fa8';
const hex = c => '#' + c.toString(16).padStart(6, '0');
const FONT = 'Outfit, system-ui, sans-serif';
export const LANES = [{ c: '#ff4fa8', g: '◀', k: 'left' }, { c: '#40c8ff', g: '▲', k: 'up' }, { c: '#ffc040', g: '▼', k: 'down' }, { c: '#60f090', g: '▶', k: 'right' }];
// lane order on screen, left to right
const LANE_AT = [3, 0, 2, 1];

// Which arrangement of the interface fits this screen.
export function layoutOf(w, h) {
  const wide = w / h >= 1.2 && w >= 560;
  return { wide, tall: !wide, short: wide && h <= 520, squat: !wide && h < 720, compact: w < 700 || h <= 520 };
}
export const paneled = m => !!m && (m.k === 'rite' || !!m.panel);

// Labels for the action buttons in each situation.
export function verbs(g) {
  const m = g.live;
  if (!m) return g.explore ? { act: 'Look' } : {};
  return m.verbs;
}

export function hintFor(g, dev, keys) {
  const m = g.live, k = a => keyName(keys[a][0]), t = dev === 'touch', pad = dev === 'pad';
  const V = m ? verbs(g) : {}, A = t ? V.act || 'the large button' : pad ? 'A' : k('act'), B = t ? V.alt || 'the side button' : pad ? 'B' : k('alt'), U = t ? 'Look' : pad ? 'A' : k('use');
  const mv = t ? 'Left thumb' : pad ? 'Left stick' : [k('up'), k('left'), k('down'), k('right')].join(' ');
  if (!m) return g.explore ? (t ? 'Left thumb to walk · tap a place or its marker to go there' : `${mv} to walk · ${U} to look · click a place or its marker to go there`) : '';
  switch (m.k) {
    case 'fly': return m.style === 'auto' ? `The autopilot is flying · ${A} to boost` : `${mv} to steer through the rings · ${A} to boost · ${B} to brake · pink signs refill boost`;
    case 'roam':
      if (m.skin === 'banners') return `Hold ${A} at each wall of ads to push through`;
      if (m.skin === 'sardines') return `Hold ${A} at each hiding place to search`;
      if (m.chaser) return `Keep away from the old man · ${A} to dash`;
      if (m.shooter) return `Step out of the green circles · ${A} to dash`;
      if (m.lead) return `${mv} to follow`;
      return `${mv} to move to each mark`;
    case 'resist': return `Hold ${A} at a kiosk to browse · let go once the ring turns green`;
    case 'maze': return `Race Violet to the middle · ${A} to dash`;
    case 'bounce': return `${A} to launch at a friend · ${mv} to drift`;
    case 'swarm': return (t ? `Tap each one to ${V.act.toLowerCase()}` : pad ? `Left stick to aim · A to ${V.act.toLowerCase()}` : `Click each one to ${V.act.toLowerCase()}, or aim with ${mv} and press ${A}`) + (m.def.bad ? ' · leave the gifts alone' : '');
    case 'sift': return t ? 'Tap an answer or swipe the card' : pad ? 'A or B to answer' : 'Use the keys shown, the arrow keys, or drag the card';
    case 'dance': return t ? 'Tap each lane as its note lands' : pad ? 'Press the D-pad as each note lands' : `Press the matching arrow or ${['left', 'up', 'down', 'right'].map(k).join(' ')} as each note lands`;
  }
  return '';
}

export class Hud {
  constructor(view, prefs) {
    this.v = view; this.prefs = prefs; this.c = {}; this.marks = $('marks'); this.mc = this.marks.getContext('2d');
    this.rc = $('ritecv').getContext('2d'); this.dc = $('dancecv').getContext('2d');
    $('ritecv').width = $('ritecv').height = 600; $('dancecv').width = 480; $('dancecv').height = 720;
    this.bannerT = 0; this.warnT = 0; this.hintT = 0; this.toastT = 0; this.shown = 0; this.hits = []; this.rows = []; this.cards = new Map(); this.lay = layoutOf(1280, 720);
  }
  resize(w, h) {
    this.w = w; this.h = h; const d = this.dpr = Math.min(2, devicePixelRatio || 1);
    this.marks.width = w * d; this.marks.height = h * d;
    this.lay = layoutOf(w, h); this.c.targets = null;
    for (const k in this.lay) document.body.classList.toggle(k, this.lay[k]);
    // on upright screens standing waits at the top, leaving the answers below
    const st = $('standing'), home = this.lay.tall ? $('tc') : $('talkbox');
    if (st.parentNode !== home) home.prepend(st);
    const ins = $('insight');
    if (this.lay.tall) $('sthead').append(ins); else $('talkbar').prepend(ins);
    // the feed's offers sit under the score on wide screens and in their own row on upright ones
    const ads = $('ads');
    if (this.lay.tall) $('frame').append(ads); else $('party').after(ads);
    this.c.adsHome = null;
    const cv = $('dancecv'); cv.width = this.lay.tall ? 720 : 480; cv.height = this.lay.tall ? 420 : 720;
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
    for (const id of ['talk', 'result', 'prompt', 'vitals', 'rite', 'sift', 'dance', 'standing', 'goalbox', 'toast', 'aim', 'targets', 'hint', 'profile', 'ads']) this.vis(id, false);
    for (const [id, c] of [['hud', 'over'], ['hud', 'talking'], ['hud', 'choosing'], ['hud', 'riting'], ['hud', 'warned'], ['hud', 'titled'], ['hud', 'going'], ['hud', 'idle'], ['hud', 'ads'], ['banner', 'on'], ['warn', 'on'], ['bark', 'on'], ['judge', 'on']]) this.cls(id, c, false);
    this.text('hint', ''); $('feed').textContent = ''; $('targets').textContent = ''; $('ads').textContent = ''; this.cards.clear(); this.rows = []; this.aimAt = null; this.pinned = false;
    this.bannerT = this.warnT = this.hintT = this.toastT = this.judgeT = 0; this.choice = null; this.dealt = -1;
    this.vis('pct', g.scene.pct); if (g.scene.pct) { this.text('pctv', `${g.scene.pct.toFixed(1)}%`); this.bar('pctbar', g.scene.pct / 100); this.cls('pct', 'low', g.scene.pct < 60); }
  }
  banner(k, t, s, dur = 3) { this.text('bkicker', k); this.text('btitle', t); this.text('bsub', s || ''); this.cls('banner', 'on', true); this.cls('hud', 'titled', true); this.bannerT = dur; }
  warn(s, dur = 1.8) { this.text('warn', s); this.cls('warn', 'on', true); this.cls('hud', 'warned', true); this.warnT = dur; if (this.lay.compact) this.unbanner(); }
  unbanner() { this.bannerT = 0; this.cls('banner', 'on', false); this.cls('hud', 'titled', false); }
  unwarn() { this.warnT = 0; this.cls('warn', 'on', false); this.cls('hud', 'warned', false); }
  hint(s, dur = 8) { if (!this.prefs.hints) s = ''; this.text('hint', s); this.hintT = s ? dur : 0; this.vis('hint', s); }
  feed(s) { const f = $('feed'), d = el('div', '', s); f.append(d); while (f.children.length > 4) f.firstChild.remove(); setTimeout(() => d.remove(), 2700); }
  toast(title) { this.text('toasttitle', title); this.vis('toast', true); this.toastT = 4.5; }

  // ---------------------------------------------------------------- dialogue
  tone(id, l) { for (const k of ['chat', 'feed', 'mem']) this.cls(id, k, l?.fx === k); }
  line(g, l, voiced) {
    this.vis('talk', true); this.cls('hud', 'talking', true); this.cls('talk', 'choosing', false); this.cls('hud', 'choosing', false);
    this.text('talkwho', l.n ? '' : speakerName(l));
    this.text('talktext', l.x);
    this.cls('talktext', 'narr', l.n); this.tone('talk', l);
    this.cls('talktext', 'quiet', voiced && !this.prefs.subs);
    this.vis('insight', false); this.vis('autobtn', true); this.vis('skiptalk', true); this.vis('next', true);
    $('choices').textContent = ''; this.choice = null;
  }
  choose(g) {
    const c = g.choice, P = g.chat; this.choice = c;
    this.vis('talk', true); this.cls('hud', 'talking', true); this.cls('talk', 'choosing', true); this.cls('hud', 'choosing', true); this.unbanner();
    this.text('talkwho', c.q.n ? '' : speakerName(c.q)); this.text('talktext', c.q.x);
    this.cls('talktext', 'narr', c.q.n); this.cls('talktext', 'quiet', false); this.tone('talk', c.q);
    this.vis('autobtn', false); this.vis('skiptalk', false); this.vis('next', false);
    const can = P.need > 0 && c.opts.some(o => o.g > 0);
    this.vis('insight', can);
    if (can) { this.text('insight', P.read ? 'Seen clearly' : `Look closer (${T.lookCost} awareness)`); $('insight').disabled = !P.canLook || g.feed.p.aware < T.lookCost; }
    $('choices').replaceChildren(...c.opts.map((o, i) => {
      const b = el('button', (P.read && o.g > 0 ? 'sure ' : '') + 'a-' + o.a); b.dataset.pick = o.i;
      b.append(el('kbd', '', String(i + 1)));
      const A = APPROACHES[o.a]; const s = el('span', 'ap', `${A.icon} ${A.name}`); s.title = A.tip; b.append(s);
      b.append(el('span', o.say ? '' : 'act', o.say ? o.say.x : o.label));
      b.onclick = e => { e.stopPropagation(); this.onPick?.(o.i); };
      return b;
    }));
  }
  endTalk() { this.vis('talk', false); this.cls('hud', 'talking', false); this.cls('hud', 'choosing', false); this.choice = null; }

  handle(g, e, dev) {
    const m = g.mode;
    switch (e.type) {
      case 'bark': this.text('barkwho', e.l.n ? '' : speakerName(e.l)); this.text('barktext', e.l.x); this.tone('bark', e.l); this.cls('bark', 'on', this.prefs.subs || !e.voiced); break;
      case 'barkEnd': this.cls('bark', 'on', false); break;
      case 'score': this.feed(`${e.why} +${e.n}`); break;
      case 'play': case 'explore': this.hint(hintFor(g, dev, this.prefs.keys), 9); break;
      case 'chat': this.hint(''); break;
      case 'wrong': this.feed('That fell flat'); break;
      case 'right': case 'even': if (e.a === 'feed') this.feed('Reply sponsored'); break;
      case 'visit': if (e.sp.opt) this.feed('Awareness up'); break;
      case 'buy': this.feed(PERKS[e.cat] || 'Bought'); this.pulse('profile'); break;
      case 'news': this.feed('Awareness up'); this.pulse('profile'); break;
      case 'reply': this.feed(`${e.c.title} liked that`); break;
      case 'dismiss': if (e.c.kind === 'ad') this.feed('Ad dismissed'); break;
      case 'deny': if (e.why) this.warn(e.why, 1.6); break;
      case 'feedState': if (e.s === 'off') this.warn('Feed disconnected', 2.5); else if (e.s === 'on') this.feed('Feed reconnected'); break;
      case 'gustWarn': this.warn(e.dir > 0 ? 'Crosswind → steer against it' : '← Crosswind. Steer against it'); break;
      case 'warn': this.warn(e.s, 2.2); break;
      case 'incoming': if (!this.warnedBeam) { this.warnedBeam = true; this.warn('Cartoon blast incoming!', 1.4); } break;
      case 'caught': this.warn('He has you', 1.4); break;
      case 'collapse': this.warn(m?.k === 'sift' ? 'Your request has been closed' : 'No signal', 1.5); break;
      case 'decoy': this.verdict('Decoy!', true); break;
      case 'escaped': if (e.push) this.verdict('Got through', true); break;
      case 'grab': this.verdict(e.it.name); break;
      case 'slam': this.verdict(m && m.chain > 1 ? `Slam ×${m.chain}` : 'Slam!'); break;
      case 'gate': this.verdict(e.perfect ? 'Perfect' : e.chain > 1 ? `Gate ×${e.chain}` : 'Clean'); break;
      case 'sponsor': this.verdict('Sponsored!'); break;
      case 'hypeBoost': this.feed('Burning hype for boost'); break;
      case 'swap': this.banner('Upgrade', 'The Swarp', 'Faster. Shinier. Yours?', 2.2); break;
      case 'clearing': this.feed('Above the weather'); break;
      case 'step': this.verdict(e.perfect ? 'Perfect' : 'Good'); break;
      case 'caved': this.warn('You bought it', 1.5); break;
      case 'ready': if (m?.k === 'resist') this.verdict('Let go now'); break;
      case 'sifted': if (!e.free) this.verdict(e.ok ? 'Right' : e.keep === null ? 'Too slow' : 'Wrong', !e.ok); this.cls('siftcard', 'ok', e.ok); this.cls('siftcard', 'bad', !e.ok); break;
      case 'miss': if (m?.k === 'dance') this.verdict('Miss', true); else if (m?.k === 'fly') this.verdict('Missed gate', true); else if (m?.k === 'rite') this.verdict(m.kind === 'wait' ? 'Too soon' : 'Missed', true); break;
      case 'rite': this.verdict(e.perfect ? 'Perfect' : 'Nice'); break;
      case 'cleared': this.hint(''); this.warnedBeam = false; if (e.k !== 'rite') this.unwarn(); break;
    }
  }
  pulse(id) { const n = $(id); n.classList.remove('bump'); void n.offsetWidth; n.classList.add('bump'); }
  verdict(s, miss) { this.text('judge', s); this.cls('judge', 'miss', miss); this.cls('judge', 'on', true); this.judgeT = 0.9; }

  // ---------------------------------------------------------------- per frame
  update(g, dt, dev) {
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) this.unbanner();
    if (this.warnT > 0 && (this.warnT -= dt) <= 0) this.unwarn();
    // one thing is read at a time along the lower edge; a hint waits its turn
    const busy = this.c['bark.on'] || (this.lay.compact && (this.c.vprompt || (dev === 'touch' && this.lay.tall && (this.warnT > 0 || this.bannerT > 0))));
    if (this.hintT > 0 && !busy && (this.hintT -= dt) <= 0) this.hint('');
    this.vis('hint', this.hintT > 0 && !busy);
    // a notebook entry waits while a panel fills its corner
    if (this.toastT > 0) { const held = !!paneled(g.live); if (!held) this.toastT -= dt; this.vis('toast', !held && this.toastT > 0); }
    if (this.judgeT > 0 && (this.judgeT -= dt) <= 0) this.cls('judge', 'on', false);
    if (!g.talk && !g.choice && this.c.vtalk) this.endTalk();
    this.shown += (g.score - this.shown) * Math.min(1, dt * 8); if (Math.abs(g.score - this.shown) < 1) this.shown = g.score;
    this.text('score', Math.round(this.shown).toLocaleString('en-US'));
    const m = g.live, P = g.chat;
    this.data('mode', g.kind); this.data('score', g.score); this.data('progress', Math.round(g.progress * 100));

    // a nudge when nothing has moved for a while
    const prog = Math.round(g.progress * 200) + (m?.k === 'fly' ? Math.round(m.d / 5) : 0);
    if (prog !== this.prog || g.talk || g.choice) { this.prog = prog; this.idleT = 0; }
    else if ((this.idleT = (this.idleT || 0) + dt) > T.hintAfterS) { this.idleT = 0; this.hint(hintFor(g, dev, this.prefs.keys), 8); }
    const goal = (m || P || g.explore) && g.goal; this.vis('goalbox', goal); this.cls('hud', 'going', goal && !g.talk && !g.choice); if (goal) {
      this.text('goal', g.goal);
      this.bar('goalbar', m ? m.progress : P ? P.progress : g.exploreProgress);
      let cnt = '';
      if (m) cnt = m.count + (m.k === 'fly' && g.company ? ' · Drafting: boost refills faster' : '');
      else if (g.explore) { const r = g.explore.spots.filter(s => !s.opt); cnt = `${r.filter(s => s.done).length} / ${r.length}`; }
      this.text('goalcount', cnt);
    }
    this.vis('standing', P && (!this.lay.tall || g.talk || g.choice));
    if (P) {
      this.text('stname', nameOf(P.s.with));
      const key = P.log.join() + P.need;
      if (this.c.pips !== key) { this.c.pips = key; const bad = P.log.filter(v => v < 0).length; $('pips').replaceChildren(...Array.from({ length: P.need }, (_, i) => el(i < P.score ? 'b' : 'i', '', i < P.score ? '◆' : '◇')), ...Array.from({ length: bad }, () => el('s', '', '✕'))); $('pips').setAttribute('aria-label', `Answers that landed: ${P.score} of ${P.need}`); }
      this.text('sttemper', `Awareness ${Math.floor(g.feed.p.aware)} · Hype ${Math.floor(g.feed.p.hype)}`);
    }

    // vitals
    const [g1, g2] = m ? m.meters : [];
    this.vis('vitals', g1);
    if (g1) {
      this.text('g1label', g1[0]); this.bar('g1bar', g1[1]); this.bar('g1lag', g1[1]); this.text('g1v', g1[2]); this.cls('g1', 'red', g1[3] === 'red');
      this.cls('g1', 'zone', m.k === 'resist' && !!m.near);
      this.vis('g2', g2); if (g2) { this.text('g2label', g2[0]); this.bar('g2bar', g2[1]); this.text('g2v', g2[2]); }
      const V = paneled(m) ? {} : verbs(g), sk = dev === 'touch' ? '' : Object.entries(V).filter(([, v]) => v).map(([a, v]) => `${dev === 'pad' ? { act: 'A', alt: 'B', use: 'X' }[a] : keyName(this.prefs.keys[a][0])}|${v}`).join(';');
      if (this.c.sk !== sk) { this.c.sk = sk; $('skills').replaceChildren(...(sk ? sk.split(';') : []).map(s => { const [k, v] = s.split('|'), d = el('span', 'skill'); d.append(el('kbd', '', k), ' ' + v); return d; })); }
    }

    // prompt
    const near = !g.talk && !m && g.explore ? g.near : null, task = (m?.k === 'roam' && m.def.hold) || m?.k === 'resist' ? m.near : null;
    this.vis('prompt', near || task);
    if (near || task) {
      this.text('prompttext', near ? near.label : m.k === 'resist' ? (task.k >= T.browseNeed ? 'Let go now!' : `Hold to browse: ${task.label}`) : `Hold: ${task.label}`);
      this.text('promptkey', dev === 'pad' ? 'A' : keyName(this.prefs.keys[near ? 'use' : 'act'][0]));
      this.bar('prompt', task ? task.k : 0); this.cls('prompt', 'go', m?.k === 'resist' && task?.k >= T.browseNeed);
    }

    this.vis('rite', m?.k === 'rite'); this.vis('sift', m?.k === 'sift'); this.vis('dance', m?.k === 'dance'); this.cls('hud', 'riting', paneled(m));
    if (m?.k === 'rite') this.drawRite(m); else if (m?.k === 'sift') this.drawSift(m, dev); else if (m?.k === 'dance') this.drawDance(m, dev);
    this.cls('hud', 'idle', !m && !g.explore);
    this.drawFeed(g, m, dev);
    // on short screens, and whenever an offer holds the lower edge, the prompt takes the place of the list of places
    const up = this.lay.squat || (this.lay.tall && this.lay.compact && dev === 'touch' && !!this.c['hud.ads']);
    if (this.c.up !== up) { this.c.up = up; if (up) $('frame').append($('prompt')); else $('bc').prepend($('prompt')); }
    this.cls('hud', 'up', up);
    this.list(g, m);
    this.drawMarks(g, m, dev);
  }

  // ---------------------------------------------------------------- the feed
  drawFeed(g, m, dev) {
    const f = g.feed, p = f.p, active = !g.talk && !g.choice && (m ? m.k !== 'rite' && m.k !== 'sift' : !!g.explore);
    this.vis('profile', active && f.state !== 'hush');
    this.data('feed', f.state); this.data('credit', Math.floor(p.credit)); this.data('hype', Math.floor(p.hype)); this.data('aware', Math.floor(p.aware));
    if (active) {
      this.cls('profile', 'off', !f.on);
      this.text('pcredit', f.on ? `$${Math.floor(p.credit)}` : 'No signal');
      this.bar('phype', p.hype / 100); this.bar('paware', p.aware / 100);
      this.text('pname', f.on ? (f.perk ? PERKS[f.perk] : persona(p)) : 'Your feed is offline');
      this.cls('profile', 'perk', !!f.perk);
    }
    // beside a dance the offers move over to the left, and on a phone held sideways they leave room for company
    const left = !this.lay.tall && (m?.k === 'dance' || (this.lay.short && dev === 'touch' && !!this.c.vparty));
    if (this.c.adsHome !== left) { this.c.adsHome = left; if (left) $('frame').append($('ads')); else if (!this.lay.tall) $('party').after($('ads')); }
    const list = active && !(m?.k === 'dance' && (this.lay.tall || this.lay.short)) ? f.cards : [];
    this.vis('ads', list.length); this.cls('hud', 'ads', list.length); this.data('cards', list.length);
    for (const [id, c] of this.cards) if (!list.some(x => x.id === id)) { c.node.remove(); this.cards.delete(id); }
    const max = this.lay.compact || this.lay.tall || this.c.vparty || m?.k === 'dance' ? 1 : 2;
    list.forEach((c, i) => {
      let o = this.cards.get(c.id);
      if (!o) {
        const node = el('article', 'ad ' + c.kind + (c.hot ? ' hot' : '')); node.dataset.cat = c.cat; node.dataset.id = c.id;
        const head = el('div', 'adhead');
        if (c.kind === 'ad' && this.v.thumb) { const im = el('img'); im.alt = ''; im.src = this.v.thumb(c.icon ?? 5); head.append(im); }
        const tt = el('div'); tt.append(el('span', 'lbl', c.kind === 'ad' ? (c.hot ? 'Trending · ' : 'Sponsored · ') + CAT_NAMES[c.cat] : c.kind === 'news' ? 'News bulletin' : 'm-chat'), el('b', '', c.kind === 'news' ? (c.l?.w === 'prez' ? nameOf('prez') : 'Breaking') : c.title)); head.append(tt);
        const yes = el('button', 'yes'), no = el('button', 'no'), yk = el('kbd'), nk = el('kbd');
        yes.append(yk, el('span', '', c.yes)); no.append(nk, el('span', '', c.no));
        const press = (b, fn) => { b.onclick = e => { e.stopPropagation(); b.blur(); fn?.(c.id); }; };
        press(yes, id => this.onAccept?.(id)); press(no, id => this.onDismiss?.(id));
        const row = el('div', 'adrow'); row.append(yes, no);
        const life = el('i', 'life');
        node.append(head, el('p', '', c.text));
        if (c.perk) node.append(el('small', '', c.perk));
        node.append(row, life);
        $('ads').append(node); o = { node, yes, yk, nk, life }; this.cards.set(c.id, o);
      }
      const hide = i >= max; if (o.node.hidden !== hide) o.node.hidden = hide;
      if (hide) return;
      const keys = i === 0 && dev !== 'touch' ? (dev === 'pad' ? 'RB|LB' : `${keyName(this.prefs.keys.buy[0])}|${keyName(this.prefs.keys.skipad[0])}`) : '|';
      if (o.keys !== keys) { o.keys = keys; [o.yk.textContent, o.nk.textContent] = keys.split('|'); }
      const poor = c.kind === 'ad' && p.credit < c.price; if (o.yes.disabled !== poor) o.yes.disabled = poor;
      const v = Math.round((1 - c.t / c.life) * 60) / 60; if (o.v !== v) { o.v = v; o.life.style.transform = `scaleX(${v})`; }
    });
  }

  drawSift(m, dev) {
    this.text('sifthead', m.def.head); this.text('siftcount', `${Math.min(m.n, m.i + 1)} / ${m.n}`);
    this.text('siftrule', m.def.rule || (m.skin === 'loop' ? 'It keeps going. So do you.' : m.skin === 'chat' ? 'Pick a side. Any side.' : 'Keep whatever catches your eye.'));
    const c = m.card, d = c || (m.i >= 0 && m.deck[Math.min(m.i, m.n - 1)]);
    if (d && this.dealt !== m.i) {
      this.dealt = m.i; this.siftLine(m, d.text); $('sift').dataset.skin = m.skin;
      if (c) { this.cls('siftcard', 'ok', false); this.cls('siftcard', 'bad', false); this.pulse('siftcard'); }
      if (this.v.thumb) $('siftimg').src = this.v.thumb(d.icon);
    }
    if (!c && m.i < 0) { this.dealt = -1; this.text('sifttext', '…'); $('sift').dataset.skin = m.skin; this.cls('siftcard', 'ok', false); this.cls('siftcard', 'bad', false); }
    if (m.collapse > 0) this.text('sifttext', 'Connection closed');
    this.bar('siftbar', c ? 1 - c.t / c.life : 0);
    this.cls('siftcard', 'gone', !c);
    const K = dev === 'touch' ? ['', ''] : dev === 'pad' ? ['A', 'B'] : [keyName(this.prefs.keys.act[0]), keyName(this.prefs.keys.alt[0])];
    this.text('siftyes', m.def.yes); this.text('siftno', m.def.no); this.text('siftyesk', K[0]); this.text('siftnok', K[1]);
  }

  siftLine(m, text) {
    const k = m.skin === 'chat' ? text.indexOf(': ') : -1;
    if (k < 0) { this.text('sifttext', text); return; }
    const s = el('span'); s.append(el('b', '', text.slice(0, k)), text.slice(k + 2)); $('sifttext').replaceChildren(s); this.c.sifttext = null;
  }

  drawDance(m, dev) {
    const c = this.dc, cv = c.canvas, W = cv.width, H = cv.height, lw = W / 4, hit = H - 90, span = hit - 20;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const beat = 1 - m.pulse;
    LANE_AT.forEach((lane, i) => {
      const L = LANES[i], x = lw * i + lw / 2, f = m.flash[lane];
      const gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#ffffff00'); gr.addColorStop(1, L.c + (f > 0.05 ? '88' : '30'));
      c.fillStyle = gr; c.fillRect(lw * i + 6, 0, lw - 12, H);
      c.strokeStyle = f > 0.05 ? '#fff' : L.c; c.lineWidth = 5 + f * 6; c.fillStyle = f > 0.05 ? L.c : '#0008';
      c.beginPath(); c.arc(x, hit, 44 + beat * 4 + f * 8, 0, 7); c.fill(); c.stroke();
      c.fillStyle = '#fff'; c.font = `700 36px ${FONT}`; c.fillText(L.g, x, hit + 2);
      if (dev === 'keys') { c.font = `700 24px ${FONT}`; c.fillStyle = '#fffa'; c.fillText(keyName(this.prefs.keys[L.k][0]), x, H - 18); }
    });
    const lead = T.danceLeadS / T.beatS;
    for (const n of m.notes) {
      const d = n.b - m.beat; if (d > lead) break; if (n.done && !n.missed) continue; if (d < -0.6) continue;
      const i = LANE_AT.indexOf(n.lane), L = LANES[i], x = lw * i + lw / 2, y = hit - d / lead * span;
      c.globalAlpha = n.missed ? 0.3 : clamp((lead - d) * 3, 0, 1);
      c.shadowColor = L.c; c.shadowBlur = 18; c.fillStyle = L.c; c.beginPath(); c.arc(x, y, 36, 0, 7); c.fill(); c.shadowBlur = 0;
      c.fillStyle = '#14081e'; c.font = `700 30px ${FONT}`; c.fillText(L.g, x, y + 2);
      c.globalAlpha = 1;
    }
  }
  laneAt(u) { return LANE_AT[clamp(Math.floor(u * 4), 0, 3)]; }
  drawRite(m) {
    this.text('ritelabel', m.label); this.text('ritehelp', m.help);
    this.text('ritepips', '●'.repeat(Math.min(m.got, m.n)) + '○'.repeat(Math.max(0, m.n - m.got)));
    const c = this.rc, S = 300; c.setTransform(2, 0, 0, 2, 0, 0); c.clearRect(0, 0, S, S);
    const col = m.color;
    c.lineCap = 'round'; c.textAlign = 'center'; c.textBaseline = 'middle';
    if (m.collapse > 0) c.globalAlpha = 0.3 + Math.random() * 0.4;
    if (m.flash > 0) { c.fillStyle = col; c.globalAlpha = m.flash * 0.15; c.fillRect(0, 0, S, S); c.globalAlpha = 1; }
    const meter = () => {
      c.lineWidth = 5; c.strokeStyle = '#ffffff22'; c.beginPath(); c.moveTo(40, 280); c.lineTo(260, 280); c.stroke();
      if (m.fill > 0.01) { c.strokeStyle = col; c.shadowColor = col; c.shadowBlur = 10; c.beginPath(); c.moveTo(40, 280); c.lineTo(40 + 220 * m.fill, 280); c.stroke(); c.shadowBlur = 0; }
    };
    const rr = (x, y, w, h, r) => { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); };
    if (m.kind === 'hold' && m.press) {
      c.lineWidth = 16; c.strokeStyle = '#ffffff18'; c.beginPath(); c.arc(150, 140, 90, 0, 7); c.stroke();
      c.strokeStyle = col; c.shadowColor = col; c.shadowBlur = m.inside ? 20 : 0; c.beginPath(); c.arc(150, 140, 90, -Math.PI / 2, -Math.PI / 2 + Math.max(0.001, m.fill) * Math.PI * 2); c.stroke(); c.shadowBlur = 0;
      c.fillStyle = col; c.globalAlpha *= 0.3 + m.y * 0.7;
      if (m.skin === 'drop') for (let i = 0; i < 3; i++) { const y = 100 + ((i * 30 + m.t * 80 * m.y) % 90); c.beginPath(); c.moveTo(120, y); c.lineTo(150, y + 22); c.lineTo(180, y); c.lineTo(180, y - 12); c.lineTo(150, y + 10); c.lineTo(120, y - 12); c.fill(); }
      else if (m.skin === 'sign') {
        // a signature drawn as the hold fills
        c.globalAlpha = 0.35; c.fillRect(95, 168, 110, 2); c.globalAlpha = 1; c.lineWidth = 4; c.beginPath();
        for (let i = 0; i <= 80 * Math.max(0.02, m.fill); i++) { const u = i / 80; c.lineTo(98 + u * 104 + Math.cos(u * 31) * 7, 145 - Math.sin(u * 31) * (18 - u * 10) - Math.sin(u * 7) * 8); }
        c.stroke();
      }
      else for (let i = 0; i < 16; i++) if (i / 16 >= m.fill) c.fillRect(104 + (i % 4) * 24, 94 + (i >> 2) * 24, 20, 20);
      c.globalAlpha = 1;
      this.text('ritecue', m.inside ? 'KEEP HOLDING' : 'HOLD');
    } else if (m.kind === 'wait') {
      const r = 60 + (m.ready ? Math.sin(m.t * 12) * 6 : 0);
      c.lineWidth = 34; c.strokeStyle = '#c88848'; c.beginPath(); c.arc(150, 140, r, 0, 7); c.stroke();
      c.lineWidth = 24; c.strokeStyle = m.ready ? '#ff80b0' : '#a07060'; c.stroke();
      c.lineWidth = 6; c.strokeStyle = '#ffffff22'; c.beginPath(); c.arc(150, 140, 105, 0, 7); c.stroke();
      c.strokeStyle = m.ready ? '#70f0a0' : col; c.beginPath(); c.arc(150, 140, 105, -Math.PI / 2, -Math.PI / 2 + (m.ready ? 1 : Math.max(0.001, m.fill)) * Math.PI * 2); c.stroke();
      this.text('ritecue', m.ready ? 'NOW!' : 'WAIT FOR IT');
    } else if (m.kind === 'hold') {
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
      this.text('ritecue', m.staged && m.got && (m.wait > 0 || m.tail > 0) ? 'NICE' : 'PRESS ON THE MARK');
    } else if (m.kind === 'tune') {
      this.text('ritecue', m.inside ? 'HOLD IT THERE' : m.skin === 'bird' ? 'FOLLOW THE BIRD' : m.skin === 'grid' ? 'LINE IT UP' : m.skin === 'spot' ? 'LOOK CLOSER' : 'FIND THE SIGNAL');
      const X = v => 150 + v * 115, Y = v => 140 - v * 105, r = m.width * 110;
      c.strokeStyle = '#ffffff18'; c.lineWidth = 1; for (let i = 1; i < 4; i++) { c.beginPath(); c.arc(150, 140, i * 38, 0, 7); c.stroke(); }
      // the waveform settles as you close in
      c.strokeStyle = col + '88'; c.lineWidth = 1.5; c.beginPath();
      for (let i = 0; i <= 60; i++) { const a = Math.min(1, m.near || 0) * 18; c.lineTo(20 + i * 4.33, 140 + Math.sin(i * 0.5 + m.t * 8) * a * Math.sin(i * 0.21 + m.t)); } c.stroke();
      c.fillStyle = col + (m.inside ? '88' : '33');
      if (m.skin === 'grid') { c.fillRect(X(m.tx) - r, Y(m.ty) - r, r * 2, r * 2); c.strokeStyle = col; c.lineWidth = 2; c.strokeRect(X(m.tx) - r, Y(m.ty) - r, r * 2, r * 2); c.beginPath(); c.moveTo(X(m.tx), Y(m.ty) - r); c.lineTo(X(m.tx), Y(m.ty) + r); c.moveTo(X(m.tx) - r, Y(m.ty)); c.lineTo(X(m.tx) + r, Y(m.ty)); c.stroke(); }
      else { c.beginPath(); c.arc(X(m.tx), Y(m.ty), r, 0, 7); c.fill(); c.strokeStyle = col; c.lineWidth = 2; c.stroke(); }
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
        c.fillStyle = on ? col : '#241634'; c.beginPath(); c.arc(x, y, on ? 36 : 30, 0, 7); c.fill(); c.strokeStyle = col; c.lineWidth = 2; c.stroke();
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
    const all = !free ? [] : g.explore && !m ? g.openSpots : m?.open && m.k !== 'maze' ? m.open : [];
    const far = o => Math.hypot(o.x - g.p.x, o.z - g.p.z);
    if (!all.includes(this.aimAt)) { this.aimAt = null; this.pinned = false; }
    if (all.length && !this.pinned) {
      // whatever lies ahead and near
      const cost = o => far(o) + Math.abs(this.bearing(g, o)) * 8 + (o.opt ? 6 : 0) - (o === this.aimAt ? 5 : 0);
      this.aimAt = all.reduce((a, b) => (cost(b) < cost(a) ? b : a));
    }
    const one = this.lay.compact || all.length > 5, shown = one ? all.filter(o => o === this.aimAt) : all;
    this.vis('targets', shown.length && !(this.c.up && this.c.vprompt));
    this.cls('hud', 'both', shown.length && this.c.vvitals); this.cls('hud', 'seeking', shown.length);
    if (shown.length) {
      const key = shown.map(o => o.i).join() + '/' + all.length + one + (m ? 's' : 'e');
      if (this.c.targets !== key) {
        this.c.targets = key;
        this.rows = shown.map(o => {
          const b = el('button', o.opt ? 'extra' : ''), dir = el('i'), dist = el('b');
          b.append(dir, el('em', '', o.opt ? '●' : '◆'), el('span', '', o.label), dist);
          b.onclick = e => { e.stopPropagation(); b.blur(); this.aimAt = o; this.pinned = true; this.onGo?.(o); };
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


    // the next thing worth steering for
    let aim = null;
    if (free && m?.k === 'fly') {
      const ad = m.ads.find(q => !q.done && q.d > m.d && q.d - m.d < 160);
      if (m.K.len - m.d < 300) aim = [m.K.at(m.K.len), 'Destination', GOLD, `${Math.round(m.K.len - m.d)} m`];
      else if (ad) aim = [ad, 'Sponsored detour', PINK, `${Math.round(ad.d - m.d)} m`];
    } else if (free && m?.k === 'maze') aim = [m.goal, m.lost ? 'Violet is waiting' : 'Center', m.lost ? BLUE : GOLD, `${Math.round(m.left)} m`];
    else if (free && m?.k === 'swarm') { const it = m.aim || m.items[0]; if (it) aim = [null, it.name, it.bad ? RED : hex(m.def.color), '']; }
    else if (free && m?.k === 'bounce' && m.target) aim = [m.target, nameOf(m.target.who), PINK, `${Math.round(far(m.target))} m`];
    this.vis('aim', aim);
    if (aim) {
      this.text('aimtext', aim[1]); this.text('aimdist', aim[3]); this.vis('aimdir', aim[0]); if (aim[0]) this.turnTo($('aimdir'), this.bearing(g, aim[0]));
      if (this.c.aimc !== aim[2]) { this.c.aimc = aim[2]; $('aim').style.setProperty('--c', aim[2]); }
    }
  }

  // Signs only: no words are drawn over the world.
  drawMarks(g, m, dev) {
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
    const ring = (x, y, r, col, u = 1, w = 3) => { c.strokeStyle = '#0008'; c.lineWidth = w + 3; c.beginPath(); c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + u * Math.PI * 2); c.stroke(); c.strokeStyle = col; c.lineWidth = w; c.stroke(); };
    if (g.explore && !m) for (const s of g.openSpots) if (s !== g.near) mark(s.x, s.y + (s.npc ? 2.2 : 1.4), s.z, s.opt ? BLUE : GOLD, s.opt ? 'o' : 'd', s, !s.opt || s === this.aimAt, s === this.aimAt);
    if (m?.k === 'roam' || m?.k === 'resist' || m?.k === 'maze') {
      const col = m.def ? hex(m.def.color) : GOLD;
      for (const t of m.open) if (t !== m.near) mark(m.k === 'resist' ? t.kx : t.x, t.y + (m.k === 'resist' ? 4.3 : m.skin === 'banners' ? 3.2 : 1.8), m.k === 'resist' ? t.kz : t.z, col, 'd', t, true, t === this.aimAt);
      if (m.chaser) mark(m.chaser.x, m.chaser.y + 2.3, m.chaser.z, RED, '!', null, true);
      if (m.rival) mark(m.rival.x, m.rival.y + 2.3, m.rival.z, BLUE, 'v');
      if (m.near && m.near.k > 0) {
        const q = this.v.project(g.p.x, g.p.y + 2.3, g.p.z);
        if (!q.behind) {
          ring(q.x, q.y, 16, '#fff3', 1, 5);
          if (m.k === 'resist') { c.strokeStyle = GREEN + '66'; c.lineWidth = 9; c.beginPath(); c.arc(q.x, q.y, 16, -Math.PI / 2 + T.browseNeed * 6.283, -Math.PI / 2 + 6.283); c.stroke(); }
          c.strokeStyle = m.k !== 'resist' ? col : m.near.k > 0.85 ? RED : m.near.k >= T.browseNeed ? GREEN : GOLD; c.lineWidth = 5; c.beginPath(); c.arc(q.x, q.y, 16, -Math.PI / 2, -Math.PI / 2 + clamp(m.near.k, 0, 1) * 6.283); c.stroke();
        }
      }
    }
    if (m?.k === 'bounce') { const t = m.target; for (const a of m.foes) if (a.stun <= 0) mark(a.x, a.y + 2.3, a.z, a === t ? PINK : '#c8b8e0', a === t ? 'd' : 'v', null, a === t, a === t); }
    if (m?.k === 'fly') {
      const q = m.nextGate;
      if (q && q.d - m.d > 60) mark(q.x, q.y, q.z, '#40d0ff', 'd', null, true, false);
      // where the nose is pointed
      const n = this.v.project(g.p.x, g.p.y, g.p.z - 60);
      if (!n.behind) { c.strokeStyle = '#fffa'; c.lineWidth = 2; c.beginPath(); for (const s of [-1, 1]) { c.moveTo(n.x + s * 8, n.y); c.lineTo(n.x + s * 18, n.y); c.moveTo(n.x, n.y + s * 8); c.lineTo(n.x, n.y + s * 14); } c.stroke(); }
      for (const o of m.obs) { const d = o.d - m.d; if (!o.hit && d > 10 && d < 110 && Math.hypot(o.ox - m.ox, o.oy - m.oy) < 6) mark(o.x, o.y + 2.5, o.z, RED, '!'); }
      if (m.gust.st !== 'calm') {
        c.fillStyle = m.gust.st === 'blow' ? RED : GOLD; const x0 = m.gust.dir > 0 ? 40 : W - 40;
        for (let i = 0; i < 3; i++) { const x = x0 + m.gust.dir * ((i * 22 + g.t * 60) % 66); c.globalAlpha = 0.8; c.beginPath(); c.moveTo(x + m.gust.dir * 14, H / 2); c.lineTo(x, H / 2 - 18); c.lineTo(x, H / 2 + 18); c.fill(); }
        c.globalAlpha = 1;
      }
      for (const r of m.rivals || []) if ((g.humans || 0) < 1 + r.i) mark(r.x, r.y + 2.5, r.z, hex(r.tint), 'v');
    }
    if (m?.k === 'swarm') {
      const F = field(W, H), R = Math.min(W, H) * 0.11, col = hex(m.def.color);
      for (const it of m.items) {
        const x = F.cx + it.x * F.sx, y = F.cy - it.y * F.sy, left = 1 - it.t / it.life;
        c.globalAlpha = 0.75; ring(x, y, R, it.bad ? RED : col, clamp(left, 0, 1), 2.5); c.globalAlpha = 1;
        if (it.bad) { c.strokeStyle = RED; c.lineWidth = 4; const k = R * 0.5; c.beginPath(); c.moveTo(x - k, y - k); c.lineTo(x + k, y + k); c.moveTo(x + k, y - k); c.lineTo(x - k, y + k); c.stroke(); }
      }
      if (dev !== 'touch' && !this.mouse) { const x = F.cx + m.cx * F.sx, y = F.cy - m.cy * F.sy; ring(x, y, 12, '#fff', 1, 2.5); c.fillStyle = '#fff'; c.fillRect(x - 2, y - 2, 4, 4); }
    }
    for (const p of this.v.peers) mark(p.rx ?? p.x, (p.ry ?? p.y) + 2.3, p.rz ?? p.z, peerLook(p.id).sign, 'v', null, !!m?.s.coop);
  }
  pick(x, y) { let best = null, bd = 48; for (const h of this.hits) { const d = Math.hypot(h.x - x, h.y - y); if (d < bd) { bd = d; best = h.ref; } } return best; }
}
