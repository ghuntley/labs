// Everything drawn over the world. Text keeps to the edges of the screen.
import { T } from './tuning.js';
import * as R from './rules.js';
import { ABIL, STATUS, COMPANIONS, CLASSES, GODS } from './data.js';
import { isGood } from './battle.js';
import { nameOf } from './game.js';
import { SITES } from '../story/index.js';
import { peerColor } from './net.js';
import { keyName } from './input.js';
import { clamp } from './util.js';

export const $ = id => document.getElementById(id);
export const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
export const btn = (text, fn, cls) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; };
const hex = c => '#' + c.toString(16).padStart(6, '0');
const VILLAIN = new Set(['acererak', 'rasnsi', 'fenthaza', 'withers', 'groat', 'pupu', 'valindra', 'zagmira', 'bag', 'tinder', 'xandala']);
export const tint = w => COMPANIONS[w]?.color || GODS[w]?.color || (VILLAIN.has(w) ? '#ff7a6a' : '#e8c27a');
const ICON = { level: '★', xp: '✦', gold: '◉', item: '◆', charm: '✧', cube: '▣', bond: '♥', rift: '✕', love: '♥', map: '⌖', hurt: '!', heal: '✚', day: '☀' };
const GLYPH = { steel: '⚔', claw: '✊', arrow: '➶', fire: '🔥', frost: '❄', storm: 'ϟ', arcane: '✧', holy: '☀', shadow: '☾', poison: '☠', heal: '✚', song: '♪', vine: '❦', mark: '◎', ward: '⛨' };
const KINDG = { dash: '»', blink: '»', potion: '⚗', guard: '⛨' };
const PIP = { stun: '#ffe060', root: '#60c040', poison: '#80e040', burn: '#ff7020', mark: '#ff5040', weak: '#b090e0', ward: '#80b0ff', fury: '#ff9060', bless: '#ffd060', guard: '#c0d8f0' };
const SIGNS = ['▲', '●', '■', '◆', '★', '☾', '✚', '▼'];

export function hintFor(kind, dev, keys) {
  const k = a => keyName(keys[a][0]), mv = ['up', 'left', 'down', 'right'].map(k).join('');
  const H = {
    walk: [`${mv} or click to walk. ${k('act')} to interact. Drag or ${k('lookL')}/${k('lookR')} to turn the view.`, 'Walk with the stick or tap where you want to go. Drag to turn the view.', 'Left stick to walk, A to interact, Y for the map, B to camp.'],
    fight: [`Click a foe to attack or a blue tile to move. 1–9 pick abilities, ${k('end')} ends the turn.`, 'Tap a foe to attack or a blue tile to move. Pick an ability below for something special.', 'Move the cursor and press A. X cycles abilities, Y ends the turn.'],
    camp: ['Visit your companions by the fire. Gold marks someone with something to say.', 'Tap a companion to spend time together.', 'Walk to a companion and press A.'],
    lanes: [`${k('left')}/${k('right')} change lanes, ${k('act')} jumps.`, 'Swipe or use the arrows to change lanes. Tap to jump.', 'Steer with the stick, A to jump.'],
    flight: [`${mv} to steer. Hold ${k('act')} to soar.`, 'Steer with the stick or drag. Hold Soar for speed.', 'Left stick to steer, hold A to soar.'],
    balance: [`${k('left')} and ${k('right')} to lean. Keep the marker in the middle.`, 'Hold the arrows to lean. Keep the marker in the middle.', 'Lean with the left stick.'],
    rhythm: [`Press ${k('act')} or click on the beat.`, 'Tap anywhere on the beat.', 'Press A on the beat.'],
  }[kind];
  return H ? H[dev === 'touch' ? 1 : dev === 'pad' ? 2 : 0] : '';
}

export class Hud {
  constructor(view, prefs) {
    this.v = view; this.prefs = prefs; this.cache = {}; this.marks = $('marks'); this.ctx = this.marks.getContext('2d'); this.mctx = $('meter').getContext('2d');
    this.order = []; this.kit = []; this.bannerT = this.hintT = this.callT = this.judgeT = 0; this.lag = new Map();
  }
  resize(w, h) {
    this.w = w; this.h = h; const d = this.dpr = Math.min(2, devicePixelRatio || 1);
    this.marks.width = w * d; this.marks.height = h * d;
    this.cls('hud', 'compact', w < 700 || h < 520); this.cls('hud', 'tall', w < h); this.cls('hud', 'big', w >= 1700 && h >= 950);
    this.mkey = '';
  }
  text(id, s) { if (this.cache[id] !== s) { this.cache[id] = s; $(id).textContent = s; } }
  vis(id, on) { const e = $(id); if (e.hidden === !!on) e.hidden = !on; }
  cls(id, c, on) { on = !!on; const k = id + '.' + c; if (this.cache[k] !== on) { this.cache[k] = on; $(id).classList.toggle(c, on); } }
  bar(id, v) { v = Math.round(clamp(v, 0, 1) * 200) / 200; if (this.cache['b' + id] !== v) { this.cache['b' + id] = v; $(id).style.setProperty('--v', v); } }
  data(k, v) { v = String(v); if (this.cache['d' + k] !== v) { this.cache['d' + k] = v; document.body.dataset[k] = v; } }

  reset(g) {
    this.g = g; this.lag.clear(); this.bannerT = this.hintT = 0;
    for (const id of ['notes', 'feed', 'choices', 'log']) $(id).textContent = '';
    for (const id of ['talk', 'fight', 'board', 'sheet', 'card', 'trialhead', 'meterbox', 'prompt', 'leave', 'roll']) this.vis(id, false);
    this.cls('bark', 'on', false); this.cls('banner', 'on', false); this.cls('hud', 'over', false); this.text('hint', ''); this.mode('');
    this.clearMarks();
  }
  clearMarks() { this.ctx.setTransform(1, 0, 0, 1, 0, 0); this.ctx.clearRect(0, 0, this.marks.width, this.marks.height); }
  mode(m) { if ($('hud').dataset.mode !== m) $('hud').dataset.mode = m; this.data('mode', m); }

  banner(kicker, title, sub = '', t = T.bannerS) { this.text('bkicker', kicker); this.text('btitle', title); this.text('bsub', sub); this.bannerT = t; const b = $('banner'); b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); this.cache['banner.on'] = true; this.cls('left', 'titled', true); }
  hint(s, t = 7) { if (!this.prefs.hints || !s) return; this.text('hint', s); this.hintT = t; }
  feed(s) { const f = $('feed'), d = el('div', '', s); f.append(d); while (f.children.length > 3) f.firstChild.remove(); setTimeout(() => d.remove(), 3200); }
  note(n) {
    const box = $('notes'), d = el('div', 'note-' + n.k); d.append(el('i', '', ICON[n.k] || '•'), el('span', '', n.t));
    if (n.d) d.append(el('small', '', n.d));
    if (n.who) d.style.setProperty('--c', tint(n.who));
    box.append(d); while (box.children.length > 5) box.firstChild.remove();
    setTimeout(() => d.remove(), T.noteS * 1000 + (n.d ? 1500 : 0));
  }
  callout(s, foe) { const c = $('callout'); c.textContent = s; c.className = ''; void c.offsetWidth; c.className = 'on' + (foe ? ' foe' : ''); this.callT = 1.3; }
  judge(s, bad) { this.text('judge', s); this.cls('judge', 'bad', bad); this.judgeT = 0.9; }
  // Blows are told at the edge of the screen and flash on the turn order.
  pop(a, s, cls, by) {
    const box = $('log'), d = el('div', cls), n = el('b', '', s);
    d.append(el('span', '', (by && by !== a ? `${by.u.name} → ` : '') + a.u.name), n); box.append(d);
    while (box.children.length > 4) box.firstChild.remove();
    setTimeout(() => d.remove(), 3200);
    a.flash = { s, cls, until: this.g.t + 1.2 }; this.orderKey = '';
  }

  // ------------------------------------------------------------ events
  handle(g, e) {
    switch (e.type) {
      case 'enter': this.refresh(g); this.vis('talk', false); break;
      case 'spots': this.refresh(g); break;
      case 'note': this.note(e); this.refresh(g); break;
      case 'near': this.vis('prompt', !!e.spot); if (e.spot) this.text('prompttext', e.spot.label); break;
      case 'talkStart': this.vis('talk', true); this.vis('prompt', false); this.vis('roll', false); this.say(null); $('choices').textContent = ''; break;
      case 'line': this.vis('talk', true); this.vis('roll', false); $('choices').textContent = ''; this.say(e.line); break;
      case 'choice': this.vis('talk', true); this.ask(g, e.opts); break;
      case 'chose': $('choices').textContent = ''; break;
      case 'roll': this.roll = { res: e.res, t: 0 }; this.vis('roll', true); $('roll').className = ''; this.text('rollname', `${e.res.name} · ${R.member(g.S, e.res.who).name}`); this.text('rollres', `Needs ${e.res.dc}`); break;
      case 'rolled': this.roll = null; this.vis('roll', false); break;
      case 'hush': this.vis('talk', false); break;
      case 'talkEnd': this.vis('talk', false); this.refresh(g); break;
      case 'bark': {
        const l = e.line, on = !!l && (this.prefs.subs || !this.voiced?.(l));
        this.cls('bark', 'on', on);
        if (on) { this.text('barkwho', nameOf(l)); this.text('barktext', l.t); this.cls('bark', 'narr', l.w === 'n'); $('bark').style.setProperty('--c', tint(l.w)); }
        break;
      }
      case 'fightStart': this.vis('talk', false); this.vis('fight', true); $('log').textContent = ''; this.lag.clear(); this.orderKey = this.kitKey = ''; this.fightUi(g); break;
      case 'fightUi': this.fightUi(g); break;
      case 'fightClose': this.vis('fight', false); this.refresh(g); break;
      case 'fx': this.fx(g, e); break;
      case 'deny': if (e.why && g.mode === 'fight') { this.tipHold = 1.6; this.text('tip', e.why); this.cls('tip', 'bad', true); } break;
      case 'trialStart': this.trialStart(g, e.tr); break;
      case 'trialClose': for (const id of ['board', 'trialhead', 'meterbox']) this.vis(id, false); this.tr = null; break;
      case 'tfx': this.tfx(e.e, e.tr); break;
    }
  }
  refresh(g) {
    if (!g.L) return;
    const S = g.S;
    this.text('place', g.kind === 'camp' ? 'Camp' : g.kind === 'enc' ? 'On the road' : SITES[S.site].t);
    this.text('goal', g.kind === 'camp' ? `${S.camp?.left ?? 0} evening ${S.camp?.left === 1 ? 'moment' : 'moments'} left to share` : g.kind === 'enc' ? '' : R.goal(S));
    const left = T.curseDays - S.day;
    const st = [[`Day ${S.day}`, S.flags.cured ? 'Curse broken' : left > 0 ? `${left} days left` : 'The curse has run its course', 'day' + (left < 15 && !S.flags.cured ? ' low' : '')], [`◉ ${S.gold}`, 'Gold', 'gold'], [`❦ ${S.sup}`, 'Supplies', 'sup' + (S.sup < 3 ? ' low' : '')], [`⚗ ${S.pot}`, 'Potions', 'pot']];
    if (S.cubes.length) st.push([`▣ ${S.cubes.length}/9`, 'Puzzle cubes', 'cubes']);
    if (S.key) st.push([`⚿ ${S.key}/5`, 'Skeleton keys', 'keys']);
    const key = st.map(s => s[0]).join();
    if (key !== this.stKey) { this.stKey = key; $('stores').replaceChildren(...st.map(([t, l, c]) => { const s = el('span', c, t); s.title = l; s.setAttribute('aria-label', `${l}: ${t}`); return s; })); }
    const ck = R.fighters(S).map(id => id + R.hpOf(S, id) + '/' + R.maxHp(S, id)).join() + S.lvl + S.hero.name;
    if (ck !== this.cKey) {
      this.cKey = ck;
      $('company').replaceChildren(...R.fighters(S).map(id => {
        const m = R.member(S, id), hp = R.hpOf(S, id), max = R.maxHp(S, id), d = el('div', 'mate' + (hp < max * 0.4 ? ' low' : ''));
        d.style.setProperty('--c', tint(id)); d.title = `${m.name}, ${CLASSES[m.cls].name}: ${hp}/${max}`;
        const b = el('div', 'bar hp'), i = el('i'); i.style.setProperty('--v', hp / max); b.append(i);
        d.append(el('b', '', id === 'hero' ? `${m.name} · ${S.lvl}` : m.name), b); return d;
      }));
    }
    const fire = g.kind === 'camp' ? g.open : [], fk = fire.map(s => s.id + s.main).join();
    this.vis('fireside', fire.length);
    if (fk !== this.fKey) { this.fKey = fk; $('fireside').replaceChildren(...fire.map(s => { const b = btn((s.main ? '◆ ' : '') + s.label, () => { b.blur(); this.onVisit?.(s.id); }); b.style.setProperty('--c', tint(s.id)); b.dataset.mate = s.id; return b; })); }
    this.data('site', S.site); this.data('lvl', S.lvl); this.data('gold', S.gold); this.data('day', S.day); this.data('cubes', S.cubes.length);
  }

  // ------------------------------------------------------------ dialogue
  say(l) {
    this.text('talkwho', l ? nameOf(l) : ''); this.text('talktext', l ? l.t : '');
    $('talk').style.setProperty('--c', l ? tint(l.w) : '');
    this.cls('talktext', 'narr', l?.w === 'n'); this.cls('talktext', 'quiet', l && !this.prefs.subs && this.voiced?.(l));
    this.vis('talkbar', true); this.data('asking', 0);
    if (l) { const p = $('talktext'); p.style.animation = 'none'; void p.offsetWidth; p.style.animation = ''; }
  }
  ask(g, opts) {
    this.cls('talktext', 'quiet', false); this.vis('talkbar', false); this.data('asking', 1);
    this.order = opts.map(o => o.i);
    $('choices').replaceChildren(...opts.map((o, n) => {
      const c = o.c, b = btn('', () => this.onPick?.(o.i), (c.heart ? 'heart ' : '') + (c.leave ? 'leave' : ''));
      b.dataset.pick = o.i; b.disabled = o.poor;
      const body = el('span', 'ctext'); body.append(el('span', '', (c.heart ? '♥ ' : '') + c.l));
      const tags = [];
      if (o.check) tags.push(`${o.check.name} ${Math.round(o.check.odds * 100)}%${o.check.who !== 'hero' ? ' · ' + COMPANIONS[o.check.who].name : ''}`);
      if (c.cost) tags.push(`${c.cost} gold${o.poor ? ' (too dear)' : ''}`);
      if (tags.length) { const t = el('small', o.check ? (o.check.odds >= 0.65 ? 'easy' : o.check.odds >= 0.4 ? 'fair' : 'hard') : '', tags.join(' · ')); body.append(t); }
      b.append(el('kbd', '', String(n + 1)), body); return b;
    }));
  }

  // ------------------------------------------------------------ battle
  fightUi(g) {
    const F = g.fight; if (!F) return;
    const B = F.B, mine = g.myTurn, cur = F.cur?.u;
    const live = B.order.filter(u => F.units[u.uid].hp > 0 || (u.ctl && !u.out));
    const at = Math.max(0, live.indexOf(cur)), seq = [...live.slice(at), ...live.slice(0, at)].slice(0, 9);
    const fl = v => (v.flash && v.flash.until > g.t ? v.flash : null);
    const ok = seq.map(u => u.uid + ':' + F.units[u.uid].hp + (fl(F.units[u.uid])?.s || '')).join() + (cur?.uid ?? '');
    if (ok !== this.orderKey) {
      this.orderKey = ok;
      $('order').replaceChildren(...seq.map((u, i) => {
        const v = F.units[u.uid], li = el('li', (u.side ? 'foe' : u.ally ? 'ally' : 'own') + (i === 0 && cur ? ' now' : '') + (v.hp <= 0 ? ' down' : ''));
        li.title = `${u.name} ${v.hp}/${v.max}`; const f = fl(v); li.append(f ? el('span', 'fl ' + f.cls, f.s) : el('span', '', u.name));
        const b = el('i'); b.style.width = (v.hp / v.max * 100) + '%'; li.append(b); return li;
      }));
    }
    this.cls('fight', 'mine', mine); this.data('turn', mine ? 'mine' : F.over || 'wait');
    $('f-auto').setAttribute('aria-pressed', String(F.auto)); $('f-fast').setAttribute('aria-pressed', String(g.fast));
    $('f-end').disabled = !mine; $('f-undo').disabled = !mine || !F.undo;
    const d = F.dooms[0];
    this.text('warn', d ? `⚠ ${ABIL[d.id].name} incoming from ${d.u.name}. Leave the striped ground!` : '');
    if (cur) { const v = F.cur; this.text('whoname', cur.name); this.text('whohp', `${v.hp}/${v.max}`); $('who').style.setProperty('--c', cur.side ? '#ff7a6a' : tint(cur.id)); }
    this.text('whomove', mine ? `${cur.left} move · ${cur.act ? 'action' : 'acted'}${cur.bonus ? ' · bonus' : ''}` : '');
    if (!cur?.ctl) { if (this.kitKey !== 'none' && !this.kit.length) $('kit').textContent = ''; this.cls('kit', 'off', true); if (!this.tipHold) this.text('tip', F.over ? '' : cur ? `${cur.name} acts…` : ''); return; }
    this.cls('kit', 'off', !mine);
    if (!mine && this.kitFor === cur) return;
    const kit = B.kit(cur), key = cur.uid + kit.map(id => id + (B.ready(cur, id) ? 1 : 0) + (cur.cd[id] || 0)).join() + F.sel + B.pot;
    this.kit = kit; this.kitFor = cur;
    if (key !== this.kitKey) {
      this.kitKey = key;
      $('kit').replaceChildren(...kit.map((id, i) => {
        const a = ABIL[id], b = btn('', () => { this.onKit?.(id); b.blur(); }, 'ab' + (F.sel === id ? ' sel' : '') + (a.b ? ' bonus' : '') + (B.ready(cur, id) ? '' : ' off'));
        b.dataset.ab = id; b.dataset.fx = a.fx; b.setAttribute('aria-label', a.name); b.setAttribute('aria-pressed', String(F.sel === id));
        b.append(el('i', '', KINDG[a.k] || GLYPH[a.fx] || '✦'), el('span', '', a.name), el('kbd', '', String((i + 1) % 10)));
        const cd = cur.cd[id]; if (cd > 0) b.append(el('em', '', cd > 50 ? '✕' : String(cd))); else if (id === 'potion') b.append(el('em', 'n', String(B.pot)));
        b.onpointerenter = e => { if (e.pointerType === 'mouse') { this.hoverAb = id; this.describe(g); } };
        b.onpointerleave = () => { this.hoverAb = null; this.describe(g); };
        b.onfocus = () => { this.hoverAb = id; this.describe(g); }; b.onblur = () => { this.hoverAb = null; };
        return b;
      }));
    }
    this.describe(g);
  }
  describe(g) {
    const F = g.fight; if (!F || this.tipHold > 0) return;
    this.cls('tip', 'bad', false);
    const B = F.B, u = B.cur, id = this.hoverAb || F.sel;
    if (!g.myTurn) return;
    const h = F.hover, t = h && B.at(h.x, h.y);
    let s = '';
    if (t && t.side !== u.side) {
      const pl = g.plan(t);
      if (pl) { const a = ABIL[pl.id], [lo, hi] = B.range(u, pl.id, t); s = `${a.name} → ${t.name}: ${Math.round(B.odds(u, pl.id, t) * 100)}% to hit, ${lo}–${hi} damage${pl.cell ? `, ${pl.cell.c} steps` : ''}`; }
      else if (F.sel && ABIL[F.sel].k === 'blast' && B.can(u, F.sel, h.x, h.y)) { const [lo, hi] = B.range(u, F.sel, t); s = `${ABIL[F.sel].name}: ${lo}–${hi} damage to every foe in the area`; }
      else s = u.act ? `${t.name} is out of reach` : 'No action left this turn';
    } else if (id) {
      const a = ABIL[id], bits = [a.b ? 'Bonus' : 'Action'];
      if (a.r > 1) bits.push(`range ${a.r}`); else if (a.r === 1) bits.push('melee');
      if (a.p && (a.k === 'hit' || a.k === 'blast')) { const [lo, hi] = B.range(u, id); bits.push(`${lo}–${hi}`); }
      if (a.cd) bits.push(a.cd > 50 ? 'once per fight' : `every ${a.cd} turns`);
      s = `${a.name} (${bits.join(', ')}): ${(a.d || '').replace(/^Bonus: /, '')}${F.sel === id ? ' Choose a target.' : ''}`;
    } else s = u.act ? (this.lesson && F.B.round < 3 ? this.lesson : 'Choose a foe, a tile or an ability.') : 'Move, or end your turn.';
    this.text('tip', s);
  }
  inspect(g) {
    const F = g.fight, h = F?.hover, t = h && F.B.at(h.x, h.y);
    const s = t ? `${t.name}|${t.hp}|${Object.keys(t.st)}` : '';
    if (s === this.iKey) return; this.iKey = s;
    const box = $('inspect'); box.textContent = ''; box.className = t ? (t.side ? 'foe' : 'own') : '';
    if (!t) return;
    box.append(el('b', '', t.name), el('span', '', `${t.hp}/${t.max} health · armour ${F.B.acOf(t)}`));
    for (const k in t.st) { const s = el('small', isGood(k) ? 'good' : 'bad', `${isGood(k) ? '●' : '◆'} ${STATUS[k][0]}: ${STATUS[k][2]}`); s.style.color = PIP[k]; box.append(s); }
  }
  fx(g, { e, v, t, by }) {
    switch (e.type) {
      case 'turn': if (v.u.ctl) this.callout(`${v.u.name}’s turn`); this.fightUi(g); break;
      case 'act': { const a = ABIL[e.id]; if (a.cd || a.k === 'doom' || a.k === 'mend') this.callout(a.name, v.u.side); break; }
      case 'hurt': this.pop(v, (e.crit ? 'Crit −' : '−') + e.n, e.crit ? 'crit' : v.u.side ? 'hit' : 'hurt', by); break;
      case 'miss': if (t) this.pop(t, 'Miss', 'miss', v); break;
      case 'heal': if (e.n > 0) this.pop(v, '+' + e.n, 'heal'); break;
      case 'status': if (e.st !== 'guard') this.pop(v, STATUS[e.st][0], isGood(e.st) ? 'buff' : 'hex'); break;
      case 'skip': this.pop(v, 'Stunned', 'hex'); break;
      case 'down': this.callout(`${v.u.name} has fallen`, true); break;
      case 'doom': this.fightUi(g); break;
      case 'land': this.callout(ABIL[e.id].name, true); this.fightUi(g); break;
      case 'over': this.callout(e.won ? 'Victory' : 'Defeat', !e.won); this.callT = 2; this.fightUi(g); break;
    }
  }

  // ------------------------------------------------------------ challenges
  trialStart(g, tr) {
    this.tr = tr; this.vis('talk', false); this.vis('prompt', false); this.text('judge', '');
    if (tr.board) {
      this.vis('board', true); this.text('ptitle', tr.title); this.text('ptip', tr.tip); this.text('pmsg', '');
      const grid = $('grid'); grid.className = 'k-' + tr.kind; grid.style.setProperty('--n', tr.cols); grid.textContent = '';
      this.vis('p-undo', !!tr.undo); this.bkey = '';
      $('pkeys').replaceChildren(...(tr.parts || []).map(k => this.keyEl(k)));
      this.cells = tr.view().map((c, i) => { const b = btn('', () => { tr.press(i); this.drawBoard(); }, 'cell'); b.dataset.i = i; if (c.wall) { b.disabled = true; b.tabIndex = -1; } grid.append(b); return b; });
      this.drawBoard();
    } else {
      this.vis('trialhead', true); this.text('ttitle', tr.title);
      this.vis('meterbox', ['climb', 'beams', 'ritual'].includes(tr.kind)); this.mkey = '';
    }
  }
  keyEl(bits) {
    const k = el('span', 'key'); k.setAttribute('aria-label', 'Teeth at ' + bits.map(b => b + 1).join(', '));
    for (let i = 0; i < 8; i++) k.append(el('i', bits.includes(i) ? 'on' : ''));
    return k;
  }
  drawBoard() {
    const tr = this.tr; if (!tr?.board) return;
    const cells = tr.view(), key = JSON.stringify(cells) + tr.note + tr.status;
    if (key === this.bkey) return; this.bkey = key;
    this.text('pnote', tr.note); this.text('pstatus', tr.status || 'Puzzle');
    cells.forEach((c, i) => {
      const b = this.cells[i], ck = JSON.stringify(c); if (b._k === ck) return; b._k = ck;
      b.className = 'cell' + ['on', 'cur', 'dim', 'hint', 'wall', 'goal', 'open'].filter(f => c[f]).map(f => ' ' + f).join('');
      if (c.color) b.style.setProperty('--c', c.color);
      b.textContent = '';
      if (c.key) b.append(this.keyEl(c.key), el('span', '', c.t));
      else if (c.rot !== undefined) { const gph = el('i', 'cog', '⚙'); gph.style.transform = `rotate(${c.rot * 90}deg)`; b.append(gph, el('span', '', c.t), el('small', '', c.on ? 'Aligned' : `${4 - c.rot} to go`)); }
      else if (tr.kind === 'maze') { b.setAttribute('aria-label', c.cur ? 'You' : c.goal ? 'Key' : 'Passage'); if (c.cur) b.textContent = '●'; else if (c.goal) b.textContent = '⚿'; }
      else { if (c.g !== undefined) b.append(el('i', '', SIGNS[c.g % 8])); b.append(el('span', '', c.t)); if (c.sub) b.append(el('small', '', c.sub)); if (c.on && tr.kind === 'grid') b.append(el('em', '', '✓')); }
    });
  }
  tfx(e, tr) {
    if (tr.board) {
      if (e.type === 'bad') { this.text('pmsg', e.why); const g = $('grid'); g.classList.remove('no'); void g.offsetWidth; g.classList.add('no'); }
      else if (e.type === 'good') this.text('pmsg', '');
      if (e.type === 'won') this.text('pmsg', 'Solved!');
      this.drawBoard(); return;
    }
    if (e.type === 'good') this.judge(e.n > 2 ? `${e.n} in a row` : 'Good');
    else if (e.type === 'bad') this.judge(e.why, true);
    else if (e.type === 'miss') this.judge('Miss', true);
    else if (e.type === 'won') this.judge('Well done!');
  }
  meter(tr) {
    const c = $('meter'), x = this.mctx, w = c.clientWidth, h = c.clientHeight; if (!w) return;
    if (c.width !== w * this.dpr) { c.width = w * this.dpr; c.height = h * this.dpr; }
    x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); x.clearRect(0, 0, w, h);
    const y = h * 0.62;
    x.fillStyle = 'rgba(10,16,12,.7)'; x.beginPath(); x.roundRect?.(4, y - 16, w - 8, 32, 16) ?? x.rect(4, y - 16, w - 8, 32); x.fill();
    if (tr.kind === 'ritual') {
      const hx = 50, sp = (w - 80) / 2.4;
      x.strokeStyle = '#ffe0a0'; x.lineWidth = 3; x.beginPath(); x.arc(hx, y, 15 + Math.max(0, 1 - (((tr.t - 2) / tr.beat) % 1 + 1) % 1 * 3) * 5, 0, 7); x.stroke();
      for (const n of tr.notes) { const px = hx + (n.t - tr.t) * sp; if (px > w - 10 || px < 10 || n.hit) continue; x.fillStyle = n.done ? '#a04040' : '#ffc860'; x.beginPath(); x.arc(px, y, 10, 0, 7); x.fill(); }
    } else {
      const mid = w / 2, half = w / 2 - 24, z = Math.min(1, tr.zone) * half, ok = Math.abs(tr.p) < tr.zone;
      x.fillStyle = 'rgba(255,80,60,.35)'; x.fillRect(mid - half, y - 6, half * 2, 12);
      x.fillStyle = 'rgba(110,220,150,.6)'; x.fillRect(mid - z, y - 8, z * 2, 16);
      const px = mid + clamp(tr.p, -1, 1) * half; x.fillStyle = ok ? '#fff' : '#ffb0a0'; x.strokeStyle = '#000'; x.lineWidth = 2;
      x.beginPath(); x.moveTo(px, y - 14); x.lineTo(px + 10, y); x.lineTo(px, y + 14); x.lineTo(px - 10, y); x.closePath(); x.fill(); x.stroke();
    }
  }

  // ------------------------------------------------------------ per frame
  update(g, dt, dev) {
    this.mode(g.mode);
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) { this.cls('banner', 'on', false); this.cls('left', 'titled', false); }
    if (this.hintT > 0 && (this.hintT -= dt) <= 0) this.text('hint', '');
    if (this.callT > 0 && (this.callT -= dt) <= 0) $('callout').className = '';
    if (this.judgeT > 0 && (this.judgeT -= dt) <= 0) this.text('judge', '');
    if (this.tipHold > 0 && (this.tipHold -= dt) <= 0) { this.tipHold = 0; this.describe(g); }
    if (this.roll) {
      const r = this.roll; r.t += dt;
      if (r.t < T.rollS * 0.6) this.text('dienum', String(1 + Math.floor(Math.random() * 20)));
      else if (!r.done) { r.done = true; const q = r.res; this.text('dienum', String(q.die)); $('roll').className = q.ok ? 'ok' : 'no'; this.text('rollres', `${q.die} ${q.mod < 0 ? '−' : '+'} ${Math.abs(q.mod)} = ${q.total} vs ${q.dc} · ${q.ok ? 'Success' : 'Failure'}`); this.onRolled?.(q); }
    }
    if (g.mode === 'walk') {
      this.text('promptkey', dev === 'pad' ? 'A' : keyName(this.prefs.keys.act[0] === 'Space' ? this.prefs.keys.act[1] || 'Space' : this.prefs.keys.act[0]));
      const hv = this.hover && g.open.includes(this.hover) && this.hover !== g.near ? this.hover : null; this.text('hovername', hv ? '› ' + hv.label : '');
      const o = g.objective; this.vis('target', !!o && o !== g.near); if (o) { this.text('target', (o.main ? '◆ ' : '○ ') + o.label); this.cls('target', 'side', !o.main); }
      const back = g.kind === 'camp' ? 'Break camp' : g.kind === 'site' && R.backFrom(g.S.site) ? `Return to ${SITES[R.backFrom(g.S.site)].t}` : '';
      this.vis('leave', !!back); if (back) this.text('leave', back);
      this.vis('b-map', g.kind === 'site'); this.vis('b-camp', g.canCamp());
      this.cls('b-map', 'call', g.kind === 'site' && !o && R.canTravel(g.S.site) && (g.S.guide || g.S.stats.miles));
      this.cls('b-camp', 'call', R.fighters(g.S).some(id => (g.S.hp[id] ?? 1) < 0.5));
    } else { this.text('hovername', ''); this.vis('leave', false); this.vis('prompt', false); this.vis('target', false); }
    if (g.mode === 'walk' && g.near) { this.vis('prompt', true); this.text('prompttext', g.near.label); }
    if (g.fight) { this.inspect(g); if (g.fight.units.some(v => v.flash && v.flash.until <= g.t)) { for (const v of g.fight.units) if (v.flash && v.flash.until <= g.t) v.flash = null; this.fightUi(g); } if (g.myTurn !== this.wasMine) { this.wasMine = g.myTurn; this.fightUi(g); } }
    const tr = g.trial?.tr;
    if (tr && this.tr === tr) {
      if (tr.board) this.drawBoard();
      else {
        this.bar('tbar', tr.progress); this.text('tstatus', tr.status);
        this.text('lives', tr.maxLives && tr.maxLives < 20 ? '♥'.repeat(Math.max(0, tr.lives)) + '♡'.repeat(Math.max(0, tr.maxLives - tr.lives)) : '');
        if (!$('meterbox').hidden) this.meter(tr);
      }
    }
    this.draw(g, dt);
  }

  draw(g, dt) {
    const x = this.ctx, v = this.v; this.clearMarks();
    if (this.noMarks || v.g !== g) return;
    // Only shapes are drawn over the world. Words stay at the edges.
    x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (g.mode === 'walk') {
      const obj = g.objective;
      for (const sp of g.open) {
        const a = sp.fig && g.actors.find(q => q.spot === sp.id), top = a ? v.headOf(a) + 0.45 : Math.min(sp.h, 3.4) + 0.3;
        const p = v.project(sp.x, top + Math.sin(g.t * 3 + sp.x) * 0.06, sp.z);
        const off = p.behind || p.x < 10 || p.x > this.w - 10 || p.y < 10 || p.y > this.h - 10;
        const camp = g.kind === 'camp', c = camp ? tint(sp.id) : sp.main ? '#ffc850' : sp.exit ? '#a8c0ff' : '#70e0c8';
        if (off) {
          if (sp !== obj) continue;
          let dx = p.x - this.w / 2, dy = p.y - this.h / 2; if (p.behind) { dx = -dx; dy = -dy; }
          const k = Math.min((this.w / 2 - 30) / Math.abs(dx || 1e-3), (this.h / 2 - 30) / Math.abs(dy || 1e-3));
          x.save(); x.translate(this.w / 2 + dx * k, this.h / 2 + dy * k); x.rotate(Math.atan2(dy, dx));
          x.fillStyle = c; x.strokeStyle = '#000a'; x.lineWidth = 3; x.beginPath(); x.moveTo(14, 0); x.lineTo(-8, -11); x.lineTo(-3, 0); x.lineTo(-8, 11); x.closePath(); x.stroke(); x.fill(); x.restore();
          continue;
        }
        const s = sp === g.near || sp === this.hover ? 12 : 8;
        x.lineWidth = 3; x.strokeStyle = 'rgba(0,0,0,.6)'; x.fillStyle = c; x.beginPath();
        if (sp.main) { x.moveTo(p.x, p.y - s * 1.3); x.lineTo(p.x + s, p.y); x.lineTo(p.x, p.y + s * 1.3); x.lineTo(p.x - s, p.y); x.closePath(); x.stroke(); x.fill(); }
        else if (sp.exit) { x.moveTo(p.x - s, p.y - s * 0.6); x.lineTo(p.x, p.y + s * 0.5); x.lineTo(p.x + s, p.y - s * 0.6); x.lineWidth = 6; x.stroke(); x.lineWidth = 3; x.strokeStyle = c; x.stroke(); }
        else { x.arc(p.x, p.y, s * 0.8, 0, 7); x.lineWidth = 6; x.stroke(); x.lineWidth = 3; x.strokeStyle = c; x.stroke(); }
      }
      for (const pr of v.peers) {
        const p = v.project(pr.x, 2.3, pr.z); if (p.behind || g.kind !== 'site') continue;
        x.fillStyle = hex(peerColor(pr.id)); x.strokeStyle = '#000a'; x.lineWidth = 3; x.beginPath(); x.moveTo(p.x - 8, p.y - 8); x.lineTo(p.x + 8, p.y - 8); x.lineTo(p.x, p.y + 4); x.closePath(); x.stroke(); x.fill();
      }
    }
    const F = g.fight;
    if (F && g.mode === 'fight') {
      for (const u of F.units) {
        if (u.hp <= 0 && (u.u.side || u.u.ally)) continue;
        const p = v.project(u.x, v.headOf(u) + 0.35, u.z); if (p.behind) continue;
        const w = u.u.big || u.u.boss ? 70 : 46, f = u.hp / u.max;
        let L = this.lag.get(u); if (!L) this.lag.set(u, L = { v: f, t: 0, last: f });
        if (f < L.last) L.t = T.barLagS; L.last = f;
        if (f > L.v) L.v = f; else if ((L.t -= dt) <= 0) L.v = Math.max(f, L.v - dt * 1.5);
        const bx = Math.round(p.x - w / 2), by = Math.round(p.y);
        x.fillStyle = 'rgba(0,0,0,.7)'; x.fillRect(bx - 2, by - 2, w + 4, 10);
        x.fillStyle = '#ffe8c0'; x.fillRect(bx, by, w * L.v, 6);
        x.fillStyle = u.u.side ? '#e8483a' : u.u.ally ? '#e0c050' : '#58c878'; x.fillRect(bx, by, w * f, 6);
        if (F.cur === u) { x.fillStyle = '#ffe080'; x.strokeStyle = '#000'; x.lineWidth = 2; x.beginPath(); x.moveTo(p.x - 7, by - 14); x.lineTo(p.x + 7, by - 14); x.lineTo(p.x, by - 5); x.closePath(); x.stroke(); x.fill(); }
        if (u.hp <= 0) { x.fillStyle = '#000a'; x.fillRect(p.x - 9, by + 11, 18, 18); x.fillStyle = '#80f0a0'; x.fillRect(p.x - 2.5, by + 13, 5, 14); x.fillRect(p.x - 7, by + 17.5, 14, 5); }
        const st = Object.keys(u.st);
        st.forEach((k, i) => { const px = p.x + (i - (st.length - 1) / 2) * 12, py = by + 16; x.fillStyle = PIP[k] || '#fff'; x.strokeStyle = '#000'; x.lineWidth = 2; x.beginPath(); if (isGood(k)) x.arc(px, py, 4.5, 0, 7); else { x.moveTo(px, py - 5); x.lineTo(px + 5, py); x.lineTo(px, py + 5); x.lineTo(px - 5, py); x.closePath(); } x.stroke(); x.fill(); });
      }
    }
  }
}
