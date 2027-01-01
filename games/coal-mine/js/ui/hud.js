// Everything drawn over the pit while you work: ledger, vitals, prompts, remarks.
import { $, el, text, show, cls, cssv, data, kbd, kg, replay } from './dom.js';
import { T, F, PACE, clamp } from '../tuning.js';
import * as M from '../mine.js';
import * as P from '../pit.js';
import { SHAPES, decode, lumpKg, lumpValue, lumpName } from '../coal.js';
import { RANKS, KIT, KIT_IDS, kit } from '../career.js';
import { keyName } from '../input.js';
import { line, DEDUCTIONS, FOOTS, CALLS } from '../lines.js';

const PAD = { work: 'A', use: 'B', alt: 'X', pack: 'Y', braceL: 'LB', braceR: 'RB', tea: '↑', frame: '↓', signal: '←', next: '→', steady: 'LB+RB', left: 'L', right: 'R' };
export const COAT_CSS = ['#d9a441', '#d8d2c0', '#c8553d', '#5d8fc0', '#e6dfd0', '#a08a70', '#c08a55', '#7fa67a'];
const TASKS = { heave: 'Heaving', shoulder: 'Shouldering the frame', setdown: 'Setting the frame down', unload: 'Unloading', sharpen: 'Grinding an edge', drink: 'Drinking tea', helpup: 'Helping up', split: 'Splitting', knap: 'Knapping off shale' };
const SHORT = { face: 'Hew', lump: 'Heave', frame: 'Lift', scale: 'Weigh', store: 'Shop', stone: 'Sharpen', water: 'Fill', board: 'Read', cage: 'Leave', helpup: 'Help', help: 'Help', unhelp: 'Let go' };
const ICON = { face: 'pick', lump: 'hand', frame: 'pack', scale: 'down', store: 'hand', stone: 'pick', water: 'flask', board: 'hand', cage: 'back', helpup: 'hand', help: 'hand', unhelp: 'back' };
const CALL = { perfect: 'True strike', clean: 'Clean', fair: 'Fair', weak: 'Too soon', strained: 'Held too long' };
const PLACES = { 'Top Seam': 'House coal', 'Wet Level': 'Steam coal · mud underfoot', 'Cannel Drift': 'Cannel coal', 'Low Seam': 'Brassy coal · low roof', 'Deep Hard': 'Anthracite', 'The Long Brow': '', 'The Ladder': 'Steep going' };

export class Hud {
  constructor(settings, hooks) {
    this.s = settings; this.h = hooks;
    this.root = $('hud');
    const q = (s) => this.root.querySelector(s);
    this.e = {
      rank: $('h-rank'), place: $('h-place'), rankbar: q('#h-rankbar i'), next: $('h-next'), scrip: $('h-scrip'), scripBox: q('.scrip'), goal: $('h-goal'),
      net: $('h-net'), wagon: $('h-wagon'), wagonbar: $('h-wagonbar'), crew: $('crew-list'), crewBtn: $('crew-toggle'),
      toasts: $('toasts'), banner: $('banner'), wind: $('v-wind'), load: $('v-load'), edge: $('h-edge'), tea: $('h-tea'),
      bal: $('balance'), needle: $('needle'), tip: $('balance-tip'), bl: q('#balance [data-k="braceL"]'), br: q('#balance [data-k="braceR"]'),
      hew: $('hewbox'), hname: $('hew-name'), hinfo: $('hew-info'), hfill: $('hew-fill'), hghost: q('.seam s'), gauge: $('gauge'), gfill: $('g-fill'), gmark: $('g-mark'), call: $('hew-call'), help: $('hew-help'),
      prompt: $('prompt'), pkey: q('.p-key'), plabel: q('.p-label'), psub: q('.p-sub'), palt: q('.p-alt'), pmain: q('.p-main'),
      say: $('say'), heard: $('heard'), keys: $('keys'), docket: $('docket'), tags: $('tags'), marker: $('marker'), ledger: $('ledger'),
      work: $('t-work'), use: $('t-use'), alt: $('t-alt'), tnext: $('t-next'), pack: $('t-pack'), ttea: $('t-tea'), frame: $('t-frame'), signal: $('t-signal'), tbl: $('t-bl'), tbr: $('t-br'),
    };
    const zone = (c, a, b) => { const z = q(c); z.style.left = a * 100 + '%'; z.style.width = (b - a) * 100 + '%'; };
    zone('.g-clean', T.cleanFrom, T.cleanTo); zone('.g-perfect', T.perfectFrom, T.perfectTo);
    this.e.crewBtn.onclick = (e) => { const open = this.e.crew.hidden; show(this.e.crew, open); this.e.crewBtn.setAttribute('aria-expanded', String(open)); this.crewSig = ''; if (e.detail) e.currentTarget.blur(); };
    for (const v of [this.e.wind, this.e.load]) { v.i = v.querySelector('i'); v.s = v.querySelector('s'); v.o = v.querySelector('output'); }
    this.tags = new Map();
    this.pt = {};
    this.reset(null);
  }

  reset(g) {
    this.g = g;
    this.t = 0; this.toasts = []; this.queue = []; this.banners = []; this.sayT = 0; this.heardT = 0; this.bannerT = 0; this.bannerQuiet = false;
    this.said = {}; this.quiet = 0; this.docketT = 0; this.callT = 0; this.windGhost = 1; this.ghostHold = 0; this.seamGhost = 1;
    this.shown = g ? g.save.scrip : 0; this.place = ''; this.seen = new Set(); this.haulT = 0; this.weak = 0; this.glance = 0; this.breaks = 0;
    this.wp = null; this.goalT = 0; this.goal = null; this.sig = {}; this.calls = 0; this.stuckT = 0; this.crewSig = ''; this.wasHelped = null; this.taught = {};
    this.e.toasts.replaceChildren(); this.e.tags.replaceChildren(); this.tags.clear();
    for (const k of ['banner', 'docket', 'bal', 'hew', 'prompt', 'marker']) show(this.e[k], false);
    text(this.e.say, ''); text(this.e.heard, ''); text(this.e.call, '');
    for (const k of Object.keys(this.root.dataset)) delete this.root.dataset[k];
  }

  key(a) { return this.h.device() === 'pad' ? PAD[a] || '' : keyName(this.s.keys[a]); }
  get touch() { return this.h.device() === 'touch'; }
  // A phrase naming a control for the device in hand.
  how(a, touchWord) { return this.touch ? touchWord : this.key(a); }

  // ------------------------------------------------------------ messages
  toast(msg, kind = '', sec = T.toastSec) {
    if (!msg) return;
    const same = this.toasts.find((t) => t.msg === msg);
    if (same) { same.t = sec; cls(same.el, 'out', false); return; }
    const e = el('div.toast' + (kind ? '.' + kind : ''), msg);
    this.e.toasts.append(e); this.toasts.push({ el: e, msg, t: sec });
    while (this.toasts.length > 3) this.toasts.shift().el.remove();
  }
  // Old Stannard's remarks. `gap` is the least time between repeats; 0 means once a shift.
  remark(key, { gap = 90, now = false, chance = 1 } = {}) {
    if (!this.s.remarks) return;
    const last = this.said[key];
    if (last !== undefined && (!gap || this.t - last < gap)) return;
    if (chance < 1 && Math.random() > chance) { this.said[key] = this.t - gap * 0.6; return; }
    if (!now && (this.sayT > 0 || this.quiet > 0)) return;
    this.said[key] = this.t;
    const s = line(key);
    if (now && this.sayT > 1.2) { if (this.queue.length < 2) this.queue.push(s); return; }
    this.say(s);
  }
  say(s) {
    text(this.e.say, s); cls(this.e.say, 'fade', false);
    this.sayT = T.captionSec + Math.max(0, s.length - 50) * 0.05;
    this.quiet = this.sayT + 8;
  }
  heard(s, at) {
    if (!this.s.captions || !this.g) return;
    let dir = '';
    if (at) {
      const y = this.h.camYaw(), dx = at[0] - this.g.p.x, dz = at[2] - this.g.p.z, d = Math.hypot(dx, dz) || 1;
      const side = (dx * Math.cos(y) - dz * Math.sin(y)) / d, front = (-dx * Math.sin(y) - dz * Math.cos(y)) / d;
      dir = Math.abs(side) > 0.5 ? (side < 0 ? ' ← left' : ' right →') : front < 0 ? ' behind' : ' ahead';
    }
    text(this.e.heard, s + dir); cls(this.e.heard, 'fade', false); this.heardT = 3;
  }
  banner(small, big, sub, quiet = false) {
    if (quiet) { if (this.bannerT > 0) return; }
    else if (this.bannerT > 0 && !this.bannerQuiet) { this.banners.push([small, big, sub]); return; }
    const b = this.e.banner;
    b.children[0].textContent = small; b.children[1].textContent = big; b.children[2].textContent = sub;
    b.classList.toggle('quiet', quiet);
    b.hidden = true; void b.offsetWidth; b.hidden = false;
    this.bannerT = 4.5; this.bannerQuiet = quiet;
  }
  call(msg, q) { const c = this.e.call; text(c, msg); c.dataset.q = q; replay(c, 'pop'); this.callT = 1.6; }
  bubble(id, msg) { const t = this.tags.get(id); if (t) { t.say = msg; t.sayT = 2.6; } else this.pendingBubble = { id, msg }; }

  docket(d, g) {
    const rows = d.lines.slice(0, 6).map((l) => el('tr.sub', el('td', `${lumpName(l.code)} ${l.kg.toFixed(1)}`), el('td', l.v)));
    if (d.lines.length > 6) { const rest = d.lines.slice(6); rows.push(el('tr.sub', el('td', `${rest.length} more lumps`), el('td', rest.reduce((s, l) => s + l.v, 0)))); }
    const n = g.save.loads;
    const total = el('td', '0');
    this.e.docket.replaceChildren(el('div.paper',
      el('div.co', `Blackhollow Co. · Docket ${4000 + n * 7}`),
      el('h2', 'Weigh docket'),
      el('div.stamp', d.record && n > 1 ? 'Record' : 'Paid'),
      el('table.lines', el('tbody', rows,
        el('tr', el('td', `Gross ${kg(d.kg)}`), el('td', d.base)),
        d.bonus ? el('tr.plus', el('td', `Stowage ${d.mark} (+${Math.round(d.prem * 100)}%)`), el('td', '+' + d.bonus)) : !d.whole ? el('tr.sub', el('td', 'Part load: no stowage'), el('td', '0')) : null,
        d.levy ? el('tr.minus', el('td', `Less: ${DEDUCTIONS[n % DEDUCTIONS.length]}`), el('td', '−' + d.levy)) : null,
        el('tr.total', el('td', 'Scrip paid'), total))),
      el('p.foot', FOOTS[n % FOOTS.length])));
    cls(this.e.docket, 'out', false);
    show(this.e.docket, false); void this.e.docket.offsetWidth; show(this.e.docket, true);
    this.docketT = 8; this.count = { el: total, to: d.pay, t: 0 };
  }

  // ------------------------------------------------------------ events
  fx(type, d, g) {
    switch (type) {
      case 'squareup': this.remark('firstSwing', { gap: 0, now: g.save.loads === 0 }); this.seamGhost = 1; break;
      case 'hit': {
        this.ghostHold2 = 0.45;
        let msg = CALL[d.q] || '';
        if (d.cleat && d.q !== 'weak') msg += ' · cleat';
        if (d.streak >= 3) msg += ` ×${d.streak}`;
        this.call(msg, d.q);
        if (d.q === 'weak' && ++this.weak >= 3) { this.weak = 0; this.remark('weak', { gap: 60, now: true }); if (this.s.hints) this.toast(`Hold ${this.how('work', 'the big button')} longer. Let go in the gold band.`); }
        if (d.q === 'perfect' && this.said.perfect === undefined && g.stats.perfect > 1) this.remark('perfect', { gap: 0 });
        if (d.streak === T.streakMax) this.remark('streak', { gap: 240 });
        if (g.edge < 0.4 && !this.taught.dull) { this.taught.dull = true; this.remark('dull', { gap: 0, now: true }); this.toast('Pick is blunt. Sharpen it at the grindstone.', 'bad'); }
        break;
      }
      case 'glance': this.call('Bare rock', 'bad'); if (++this.glance >= 2) { this.glance = 0; this.remark('glance', { gap: 60, now: true }); } break;
      case 'lodged': this.call('Pick lodged!', 'bad'); this.remark('lodged', { gap: 120, now: this.said.lodged === undefined }); break;
      case 'freed': this.call('Free', 'clean'); break;
      case 'hang': this.call('It’s loose', 'clean'); this.remark('hang', { gap: 0, now: true }); break;
      case 'break': {
        if (!d.mine) break;
        this.breaks++;
        const c = decode(g.world.slots[d.slot][0]), code = g.world.slots[d.slot][0];
        this.call('Down she comes', 'perfect');
        if (c.grade === 5) { this.toast('Whitby jet!', 'good'); this.remark('jet', { gap: 60, now: true }); }
        else if (c.fossil) { this.toast('A fossil in the coal', 'good'); this.remark('fossil', { gap: 60, now: true }); }
        else if (this.breaks === 1 && g.save.loads === 0) this.remark('firstBreak', { gap: 0, now: true });
        else if (c.dirt && this.said.dirt === undefined) this.remark('dirt', { gap: 0, now: true });
        else if (lumpKg(code) > 18) this.remark('heavyLump', { gap: 150 });
        else this.remark('broke', { gap: 150, chance: 0.5 });
        break;
      }
      case 'note': this.toast(d.text, 'crew', 5); break;
      case 'refuse': this.toast(d.text, 'bad', 2.4); break;
      case 'gate': this.toast(d.text, 'bad', 4.5); this.remark('gate', { gap: 0 }); break;
      case 'share': this.toast(d.why === 'shoulder' ? `+${d.scrip} scrip for lending a shoulder` : `+${d.scrip} scrip · your share`, 'good', 2.6); break;
      case 'wagon':
        this.banner(`Wagon ${d.n} filled`, d.work ? d.work.name : 'Another wagon', d.work ? d.work.text : 'The Company is, briefly, satisfied.');
        this.remark('wagon', { gap: 0 });
        break;
      case 'stow': if (d.full) { this.toast('Frame full · +15% pay', 'good'); this.remark('full', { gap: 120 }); } else if (d.course) { this.toast('Full course · +5% pay, steadier load', 'good', 2.4); this.remark('course', { gap: 0 }); } break;
      case 'packed':
        if (g.load.kg > g.comfort) { this.toast('Overloaded. You’ll be slow and unsteady.', 'bad'); this.remark('overload', { gap: 120, now: this.said.overload === undefined }); }
        else if (Math.abs(g.load.cx) > 0.25 && g.ratio > T.balanceFromRatio) this.remark('lopsided', { gap: 120, now: this.said.lopsided === undefined });
        break;
      case 'winded': this.toast(g.brews > 0 ? `Blown. Stand and breathe, or drink tea${this.touch ? '' : ` (${this.key('tea')})`}.` : 'Blown. Stand still and get your breath.', 'bad'); this.remark('winded', { gap: 120, now: this.said.winded === undefined }); break;
      case 'setdown': if (d.kg > 8) this.remark('rest', { gap: 200 }); break;
      case 'drank': this.remark('tea', { gap: 200 }); break;
      case 'fill': this.toast('Canteen filled', '', 2); break;
      case 'sharpened': this.taught.dull = false; this.toast('Pick sharpened', 'good', 2.4); this.remark('sharp', { gap: 0 }); break;
      case 'split': this.remark('split', { gap: 0 }); break;
      case 'knap': this.toast('Shale knocked off. Lighter, and worth more.', 'good'); break;
      case 'fall': {
        this.toast(`${d.why} ${d.spilled.length} lump${d.spilled.length === 1 ? '' : 's'} spilled.`, 'bad', 5);
        if (g.stats.falls === 1) this.remark('fall', { gap: 0.1, now: true }); else this.remark(g.stats.falls % 3 === 0 ? 'fallAgain' : 'fall', { gap: 45 });
        break;
      }
      case 'rose': if (this.s.hints && g.stats.falls === 1) this.toast(this.touch ? 'Brace against the lean, or hold both Brace buttons to grip tight.' : `Brace against the lean with ${this.key('braceL')} and ${this.key('braceR')}, or hold ${this.key('steady')} to grip tight.`, '', 6); break;
      case 'paid':
        this.docket(d, g);
        if (g.save.loads === 1) this.remark('firstPay', { gap: 0, now: true });
        else if (d.record && g.save.loads > 2) this.remark('record', { gap: 60 });
        else if (d.kg > g.comfort * 1.15) this.remark('paidBig', { gap: 90 });
        else this.remark('paid', { gap: 60, chance: 0.7 });
        break;
      case 'promoted':
        this.banner('Promoted', d.name, d.note);
        this.remark(d.rank === RANKS.length - 1 ? 'tonne' : 'promoted', { gap: 0.1, now: true });
        break;
      case 'bought': this.remark('bought', { gap: 0 }); break;
      case 'help': this.toast('Sharing the weight. Let go of the controls to walk alongside.', 'crew'); break;
      case 'aided': this.toast(`${d.name} takes some of the weight`, 'crew'); this.remark('helped', { gap: 0 }); break;
      case 'helpup': this.remark('helpup', { gap: 0 }); break;
      case 'helpedup': this.toast('Helped back to your feet', 'crew'); break;
      case 'matefall': this.toast(`${d.name} has gone over. Give them a hand?`, 'crew', 4.5); this.bubble(d.id, 'Yegods.'); break;
      case 'tipping': if (!this.taught.tip && this.s.hints) { this.taught.tip = true; this.toast(this.touch ? 'The load is tipping! Brace the other way.' : `The load is tipping! Brace the other way with ${this.key('braceL')} or ${this.key('braceR')}.`, 'bad'); } break;
    }
  }

  // ------------------------------------------------------------ objectives
  objective(g) {
    const p = g.p, S = M.STATIONS, novice = g.save.loads === 0;
    const dist = (x, z) => M.pathLength(p.x, p.z, M.pathTo(p.x, p.z, x, z));
    const home = (msg) => ({ msg, at: [S.scale.x, 1.6, S.scale.z], name: 'Weighbridge', len: dist(S.scale.x, S.scale.z) });
    if (g.dropped) return { msg: 'Get your breath, then shoulder your frame.', at: [g.dropped.x, M.floorAt(g.dropped.x, g.dropped.z) + 1.2, g.dropped.z], name: 'Your frame', len: Math.hypot(g.dropped.x - p.x, g.dropped.z - p.z) };
    if (g.mode === 'hew') return { msg: novice ? 'Cut the lump free. Strike the glinting cleat.' : this.longGoal(g) };
    let mine = null, md = 14;
    for (const d of g.world.drops) if (d[4] === g.seat) { const dd = Math.hypot(d[2] / 100 - p.x, d[3] / 100 - p.z); if (dd < md) { md = dd; mine = d; } }
    if (mine && g.load.fill < 0.8) {
      const x = mine[2] / 100, z = mine[3] / 100;
      return { msg: this.touch ? 'Hold Heave to lift your lump.' : `Hold ${this.key('work')} to heave up your lump.`, at: [x, M.floorAt(x, z) + 0.7, z], name: 'Your coal', len: md };
    }
    if (g.load.kg > 0 && (g.ratio > 0.7 || g.load.fill > 0.7 || (novice && g.load.count >= 2) || g.docket)) return home(novice ? 'Carry it up to the weighbridge.' : 'Haul your load to the weighbridge.');
    if (g.load.kg > 0) return home(novice ? 'Cut another lump, or weigh this one in.' : 'Cut more, or weigh in what you have.');
    if (g.edge < 0.4) return { msg: 'Sharpen your pick at the grindstone.', at: [S.stone.x, 1.6, S.stone.z], name: 'Grindstone', len: dist(...S.stone.use) };
    const afford = KIT_IDS.filter((k) => KIT[k].levels[g.save[k] + 1]?.cost <= g.save.scrip);
    if (afford.length && p.z > -6 && !this.taught.shop && KIT_IDS.every((k) => !g.save[k])) return { msg: 'Spend your scrip at the Company Store.', at: [S.store.x + 0.8, 2.0, S.store.z], name: 'Store', len: dist(...S.store.use) };
    // the nearest open face in the richest district open to you
    let best = null, bs = 1e9;
    const top = Math.max(...M.DISTRICTS.map((d, i) => (d.rank <= g.rank ? i : 0)));
    for (const f of M.FACES) {
      if (M.DISTRICTS[f.district].rank > g.rank || !P.faceOpen(g.world, f.id)) continue;
      const l = dist(f.x + f.nx, f.z + f.nz), sc = l + (top - f.district) * 30;
      if (sc < bs) { bs = sc; best = { f, l }; }
    }
    if (!best) return { msg: 'Every face is worked out. Have a breather.' };
    const { f, l } = best, where = M.placeName(f.x + f.nx, f.z + f.nz);
    return { msg: novice ? 'Follow the rails down to the coal face.' : this.longGoal(g), at: [f.x + f.nx * 0.4, f.y + 1.9, f.z + f.nz * 0.4], name: where, len: l };
  }
  longGoal(g) {
    const n = RANKS[g.rank + 1];
    if (!n) return 'Carry what you like. You’ve earned it.';
    return `Carry ${n.kg - g.save.kg} kg more to make ${n.name}.`;
  }

  // ------------------------------------------------------------ per frame
  update(g, view, dt) {
    const e = this.e, p = g.p;
    this.t += dt;

    // timers
    for (const t of this.toasts) { t.t -= dt; if (t.t < 0.4) cls(t.el, 'out', true); if (t.t <= 0) t.el.remove(); }
    this.toasts = this.toasts.filter((t) => t.t > 0);
    this.quiet -= dt;
    if (this.sayT > 0) { this.sayT -= dt; if (this.sayT < 0.5) cls(e.say, 'fade', true); if (this.sayT <= 0) { text(e.say, ''); if (this.queue.length) this.say(this.queue.shift()); } }
    if (this.heardT > 0) { this.heardT -= dt; if (this.heardT < 0.5) cls(e.heard, 'fade', true); if (this.heardT <= 0) text(e.heard, ''); }
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) { show(e.banner, false); const b = this.banners.shift(); if (b) this.banner(...b); }
    if (this.docketT > 0) {
      this.docketT -= dt;
      if (this.count) { this.count.t += dt; const u = clamp((this.count.t - 0.5) / T.countUpSec); text(this.count.el, Math.round(this.count.to * (1 - (1 - u) ** 3))); }
      if (this.docketT < 0.6) cls(e.docket, 'out', true);
      if (this.docketT <= 0) show(e.docket, false);
    }
    if (this.callT > 0 && (this.callT -= dt) <= 0) text(e.call, '');

    // ledger
    const r = g.rank, R = RANKS[r], N = RANKS[r + 1];
    text(e.rank, R.name);
    cssv(e.rankbar, '--v', N ? (g.save.kg - R.kg) / (N.kg - R.kg) : 1);
    text(e.next, N ? `${g.save.kg} / ${N.kg} kg` : `${g.save.kg} kg carried`);
    if (this.shown !== g.save.scrip) {
      if (g.save.scrip > this.shown && !this.counting) replay(e.scripBox, 'bump');
      this.counting = true;
      const diff = g.save.scrip - this.shown, stepv = Math.max(1, Math.ceil(Math.abs(diff) * Math.min(1, dt * 6)));
      this.shown += Math.sign(diff) * Math.min(Math.abs(diff), stepv);
    } else this.counting = false;
    text(e.scrip, this.shown);

    // place
    const place = M.placeName(p.x, p.z);
    if (place !== this.place) {
      this.placeHold = (this.cand === place ? this.placeHold : 0) + dt; this.cand = place;
      if (!this.place || this.placeHold > 0.8) {
        const first = !this.place; this.place = place; text(e.place, place);
        if (!first && !this.seen.has(place) && place in PLACES) {
          this.seen.add(place); this.banner('', place, PLACES[place], true);
          const k = { 'Wet Level': 'mud', 'Low Seam': 'low', 'Deep Hard': 'deep', 'Cannel Drift': 'cannel' }[place];
          if (k) this.remark(k, { gap: 0, now: true });
        }
      }
    }

    // goal
    if ((this.goalT -= dt) <= 0) {
      this.goalT = 0.4;
      this.goal = this.objective(g);
      text(e.goal, this.s.hints || g.save.loads === 0 ? this.goal.msg : '');
      const lh = e.ledger.offsetHeight;
      if (lh && lh !== this.lh) { this.lh = lh; document.body.style.setProperty('--ledger-h', lh + 'px'); }
    }
    this.marker(g, view, dt);

    // crew
    const w = g.world, goal = P.wagonGoal(w.wagons), prev = w.wagons ? P.wagonGoal(w.wagons - 1) : 0, have = w.kg / 10;
    text(e.wagon, `Wagon ${w.wagons + 1} · ${Math.floor(have - prev)}/${goal - prev} kg`);
    cssv(e.wagonbar, '--v', clamp((have - prev) / (goal - prev)));
    text(e.net, this.h.netLabel());
    if (!e.crew.hidden) {
      const rows = w.seats.map((s) => { const m = g.mates.find((o) => o.id === s.id); return s.id === g.seat ? ['You', s.kg / 10, g.coat ?? 0] : m ? [m.name, s.kg / 10, m.coat] : null; }).filter(Boolean).sort((a, b) => b[1] - a[1]);
      const sig = JSON.stringify(rows);
      if (sig !== this.crewSig) { this.crewSig = sig; e.crew.replaceChildren(...rows.map(([n, k, c]) => el('li', { style: `--c:${COAT_CSS[c % 8]}` }, el('span', n), el('span', `${Math.round(k)} kg`)))); }
    }

    // vitals
    const wv = p.wind / T.windMax;
    if (wv < this.lastWind - 0.004) this.ghostHold = 0.4;
    this.lastWind = wv;
    if (this.windGhost < wv) this.windGhost = wv; else if ((this.ghostHold -= dt) < 0) this.windGhost = Math.max(wv, this.windGhost - dt * 0.5);
    cssv(e.wind.i, '--v', wv); cssv(e.wind.s, '--v', this.windGhost);
    text(e.wind.o, p.winded ? 'Blown' : g.teaT > 0 ? `${Math.round(p.wind)} · tea` : Math.round(p.wind));
    cls(e.wind, 'low', p.wind < 30 || p.winded); cls(e.wind, 'out', p.winded);
    const ratio = g.ratio;
    cssv(e.load.i, '--v', clamp(ratio / 1.6));
    text(e.load.o, g.dropped ? 'Set down' : `${g.carried.toFixed(1)}/${g.comfort} kg`);
    cls(e.load, 'over', ratio > 1); cls(e.load, 'heavy', ratio > 0.7 && ratio <= 1);
    text(e.edge.lastElementChild, `${Math.round(g.edge * 100)}%`); cls(e.edge, 'warn', g.edge < 0.4);
    text(e.tea.lastElementChild, `${g.brews}/${kit(g.save, 'flask').brews}`); cls(e.tea, 'warn', g.brews === 0);

    // balance
    const bal = F.balance && g.mode === 'walk' && ratio > T.balanceFromRatio && !g.riding;
    show(e.bal, bal); show(e.tbl, bal); show(e.tbr, bal);
    if (bal) {
      const L = clamp(p.lean, -1, 1), warn = Math.abs(L) > T.warnLean * 0.75;
      e.needle.style.left = (50 + L * 46).toFixed(1) + '%';
      text(e.bl, this.key('braceL')); text(e.br, this.key('braceR'));
      for (const [a, b, s] of [[e.bl, e.tbl, -1], [e.br, e.tbr, 1]]) { const lit = warn && Math.sign(L) === -s; cls(a, 'lit', lit); cls(b, 'lit', lit); cls(a, 'held', p.bracing === s || p.steady); }
      text(e.tip, p.steady ? 'Gripping tight' : g.helpedBy ? 'Shared load' : warn ? (L > 0 ? '◀ Brace left' : 'Brace right ▶') : '');
    }

    this.hewPanel(g, dt);
    this.promptPanel(g);
    this.keyHints(g);
    if (this.touch) this.touchPad(g);
    this.tagMates(g, view, dt);

    // idle chatter
    if (g.mode === 'walk') {
      if (g.carried > 12 && p.speed > 0.3 && p.z < -5) {
        this.haulT += dt;
        if (this.haulT > 9 && !this.taught['haul' + g.stats.loads]) { this.taught['haul' + g.stats.loads] = true; this.remark('haul', { gap: 100, now: g.save.loads === 0 }); }
        if (this.haulT > 40) { this.haulT = 10; this.remark('longHaul', { gap: 120 }); }
      }
      if (g.riding) this.remark('ride', { gap: 0 });
      if (p.idle > T.hintAfterSec && !g.dropped) this.remark('idle', { gap: 120 });
      if (g.helpedBy && g.helpedBy !== this.wasHelped && !g.helpedBy.ai) { this.toast(`${g.helpedBy.name} takes some of the weight`, 'crew'); this.remark('helped', { gap: 0 }); }
      this.wasHelped = g.helpedBy;
    }
    if (g.carried < 1) this.haulT = 0;

    // for automated checks
    const h = this.root;
    data(h, 'mode', g.mode); data(h, 'scrip', g.save.scrip); data(h, 'kg', Math.round(g.load.kg * 10)); data(h, 'wind', Math.round(p.wind));
    data(h, 'swings', g.stats.swings); data(h, 'breaks', this.breaks); data(h, 'loads', g.stats.loads); data(h, 'items', g.load.count);
    data(h, 'loose', g.loose.length); data(h, 'used', g.load.used); data(h, 'cells', g.pack.cells); data(h, 'mates', g.mates.length);
    data(h, 'live', g.online ? 1 : 0); data(h, 'focus', g.focus ? g.focus.kind : ''); data(h, 'phase', g.hew ? g.hew.phase : g.task ? g.task.kind : '');
    data(h, 'x', p.x.toFixed(1)); data(h, 'z', p.z.toFixed(1)); data(h, 'walked', Math.floor(g.stats.walked)); data(h, 'crewkg', w.kg);
    data(h, 'drops', w.drops.length); data(h, 'falls', g.stats.falls); data(h, 'lean', Math.round(p.lean * 100)); data(h, 'calls', this.calls);
    data(h, 'helping', g.helping ? 1 : 0); data(h, 'helped', g.helpedBy ? 1 : 0); data(h, 'rank', r); data(h, 'yaw', view.yaw.toFixed(2));
    if (g.pilot) data(h, 'pilot', g.pilot.phase);
  }

  // Lead the eye along the road, not through the rock.
  waypoint(g, o) {
    const p = g.p, [x, y, z] = o.at;
    if (o.len < 9) return o.at;
    let ax = p.x, az = p.z, left = 9;
    for (const [bx, bz] of M.pathTo(p.x, p.z, x, z)) {
      const d = Math.hypot(bx - ax, bz - az);
      if (d >= left) { const wx = ax + ((bx - ax) * left) / d, wz = az + ((bz - az) * left) / d; return [wx, M.floorAt(wx, wz) + Math.min(1.9, M.roofAt(wx, wz) - 0.5), wz]; }
      left -= d; ax = bx; az = bz;
    }
    return [x, y, z];
  }
  marker(g, view, dt) {
    const m = this.e.marker, o = this.goal;
    const on = o && o.at && this.s.hints && (g.mode === 'walk') && o.len > 3.5;
    show(m, on);
    if (!on) return;
    const w = (o.way ||= this.waypoint(g, o));
    if (!this.wp || Math.hypot(this.wp[0] - w[0], this.wp[2] - w[2]) > 12) this.wp = w.slice();
    else for (let i = 0; i < 3; i++) this.wp[i] += (w[i] - this.wp[i]) * (1 - Math.exp(-7 * dt));
    const q = view.project(this.wp[0], this.wp[1], this.wp[2], this.pt);
    let x = q.x, y = q.y;
    const W = view.w, H = view.h, pad = 50;
    if (q.behind) { x = W - x; y = H * 0.62; x = x < W / 2 ? pad : W - pad; }
    x = clamp(x, pad, W - pad); y = clamp(y, H * 0.16, H * 0.5);
    m.style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px) translate(-50%, -8px)`;
    text(m.children[1], o.name); text(m.children[2], `${Math.round(o.len)} m`);
  }

  hewPanel(g, dt) {
    const e = this.e, h = g.mode === 'hew' ? g.hew : null;
    show(e.hew, h);
    if (!h) return;
    const sl = h.slot >= 0 ? g.world.slots[h.slot] : null;
    if (sl) {
      const c = decode(sl[0]), total = P.slotWork(h.slot, sl[0]), left = clamp(sl[1] / total);
      if (this.seamSlot !== h.slot) { this.seamSlot = h.slot; this.seamGhost = left; }
      text(e.hname, lumpName(sl[0]));
      const others = sl[4].filter((k) => k[0] !== g.seat).length;
      text(e.hinfo, `${kg(lumpKg(sl[0]))} · ${SHAPES[c.shape].n} cells · ${lumpValue(sl[0])} scrip${others ? ' · shared' : ''}${h.tallyFor === h.slot && h.tally >= 3 ? ` · ${h.tally} swings` : ''}`);
      if ((this.ghostHold2 = (this.ghostHold2 || 0) - dt) < 0) this.seamGhost = Math.max(left, this.seamGhost - dt * 0.4);
      this.seamGhost = Math.max(this.seamGhost, left);
      cssv(e.hfill, '--v', left); cssv(e.hghost, '--v', this.seamGhost);
    } else { text(e.hname, 'Freed'); text(e.hinfo, ''); cssv(e.hfill, '--v', 0); cssv(e.hghost, '--v', 0); }
    const lever = h.phase === 'hang' || h.phase === 'lodged';
    const v = h.phase === 'hang' ? clamp(h.lever) : h.phase === 'lodged' ? 1 - h.wrench / T.wrenches : h.phase === 'lift' ? h.charge : h.phase === 'down' || h.phase === 'recover' ? h.from || 0 : 0;
    cls(e.gauge, 'lever', lever);
    cls(e.gauge, 'in', h.phase === 'lift' && v >= T.cleanFrom && v <= T.cleanTo);
    cls(e.gauge, 'strain', h.phase === 'lift' && h.over > 0);
    cssv(e.gfill, '--v', v); cssv(e.gmark, '--v', v);
    show(e.gmark, !lever && v > 0);

    const dev = this.h.device(), state = h.phase === 'hang' ? 'hang' : h.phase === 'lodged' ? 'lodged' : g.p.winded ? 'winded' : 'cut';
    data(e.hew, 'state', state);
    const sig = [dev, state, this.s.keys.work, this.s.autoSwing, this.h.locked()].join();
    if (sig === this.sig.help) return;
    this.sig.help = sig;
    const W = this.key('work'), row = (...k) => el('span', ...k);
    let rows;
    if (dev === 'touch') rows = { hang: ['Hold Lever to bring it down'], lodged: ['Tap Wrench to free the pick'], winded: ['Catch your breath'], cut: ['Hold Swing, release in the gold. Tap the face to aim.'] }[state].map((s) => row(s));
    else if (state === 'hang') rows = [row('Hold', kbd(W), 'to lever it out')];
    else if (state === 'lodged') rows = [dev === 'pad' ? row('Waggle the stick or tap', kbd(W)) : row('Waggle', kbd(this.key('left')), kbd(this.key('right')), 'or tap', kbd(W))];
    else if (state === 'winded') rows = [row('Catch your breath')];
    else rows = [this.s.autoSwing ? row('Hold', kbd(W), 'to keep swinging') : row('Hold', kbd(W), 'release in the gold'), row(dev === 'pad' ? 'Stick' : this.h.locked() ? 'Mouse' : [kbd(this.key('forward')), kbd(this.key('left')), kbd(this.key('back')), kbd(this.key('right'))], 'aim'), row(kbd(this.key('next')), 'next'), row(kbd(this.key('use')), 'back')];
    e.help.replaceChildren(...rows);
  }

  promptPanel(g) {
    const e = this.e;
    let label = '', sub = '', key = 'work', hold = false, blocked = false, alt = '', prog = 0;
    if (g.mode === 'task' && g.task) {
      const k = g.task;
      label = TASKS[k.kind] + '…'; key = k.key; prog = clamp(k.t / k.dur); hold = !k.auto;
      if (k.kind === 'heave') sub = `${lumpName(k.f.code)} · ${kg(lumpKg(k.f.code))}`;
      else if (k.kind === 'unload') sub = `${g.load.count} to go · ${kg(g.docket ? g.docket.kg : 0)} on the scale`;
      else if (!k.held && !k.auto) sub = 'Keep holding';
      if (k.auto) key = '';
    } else if (g.mode === 'walk' && g.focus) {
      const f = g.focus;
      ({ label, sub = '', hold = false, blocked = false } = f); alt = f.alt || '';
      if (this.s.autoHold) hold = false;
      if (f.kind === 'lump' && g.dropped && !blocked) { sub = 'Fetch your frame first'; blocked = true; }
    } else if (g.mode === 'fall' && g.modeT > T.fallSec * 0.5 && g.modeT < T.fallSec) { label = 'Get up'; }
    else if (g.pendingTake) { label = 'Lifting…'; key = ''; }
    show(e.prompt, label);
    if (!label) return;
    text(e.plabel, label); text(e.psub, sub);
    show(e.pkey, key && !blocked); if (key) text(e.pkey, this.key(key));
    cls(e.prompt, 'hold', hold && !blocked && PACE.work === 1); cls(e.prompt, 'blocked', blocked);
    cssv(e.pmain, '--p', prog);
    const sig = alt + this.key('alt') + this.touch;
    if (sig !== this.sig.alt) { this.sig.alt = sig; e.palt.replaceChildren(...(alt ? (this.touch ? [alt] : [kbd(this.key('alt')), alt]) : [])); }
  }

  keyHints(g) {
    if (this.touch) return;
    const loaded = g.carried > 0 && g.ratio > T.balanceFromRatio;
    const sig = [g.mode === 'hew', loaded, !!g.dropped, this.h.device(), this.h.locked(), Object.values(this.s.keys).join(), this.s.mouseLock].join();
    cls(this.e.keys, 'dim', g.time > 60 && g.save.loads > 1);
    if (sig === this.sig.keys) return;
    this.sig.keys = sig;
    const row = (t, ...k) => el('span', t, k.map((a) => kbd(this.key(a))));
    const rows = [];
    if (g.mode !== 'hew') {
      if (this.h.device() === 'keys' && !this.h.locked()) rows.push(el('span', this.s.mouseLock ? 'Click to look around' : 'Drag to look around', kbd('←'), kbd('→')));
      if (loaded) rows.push(row('Brace', 'braceL', 'braceR'), row('Grip tight', 'steady'));
      rows.push(row('Pack frame', 'pack'), row(g.dropped ? 'Shoulder frame' : 'Set frame down', 'frame'), row('Tea', 'tea'), row('Call out', 'signal'));
    }
    rows.push(el('span', 'Pause', kbd(this.h.device() === 'pad' ? 'Start' : 'Esc')));
    this.e.keys.replaceChildren(...rows);
  }

  touchPad(g) {
    const e = this.e, hew = g.mode === 'hew', f = g.focus, k = g.task;
    let label = 'Work', icon = 'pick', idle = false, prog = 0;
    if (hew) {
      const h = g.hew;
      label = h.phase === 'hang' ? 'Lever' : h.phase === 'lodged' ? 'Wrench' : h.phase === 'lift' ? 'Release' : 'Swing';
      prog = h.phase === 'hang' ? h.lever : h.phase === 'lift' ? h.charge : 0;
    } else if (k) { label = k.auto ? '…' : 'Hold'; icon = 'hand'; prog = clamp(k.t / k.dur); }
    else if (g.mode === 'fall') { label = 'Get up'; icon = 'hand'; }
    else if (f) { label = SHORT[f.kind] || 'Use'; icon = ICON[f.kind] || 'hand'; idle = !!f.blocked; }
    else idle = true;
    text(e.work.lastElementChild, label);
    if (this.sig.icon !== icon) { this.sig.icon = icon; e.work.querySelector('use').setAttribute('href', '#i-' + icon); }
    cls(e.work, 'idle', idle); cssv(e.work, '--p', prog);
    show(e.use, hew); show(e.tnext, hew); show(e.pack, !hew);
    const alt = (f && f.alt) || (k && k.key === 'alt' ? TASKS[k.kind] : '');
    show(e.alt, alt); if (alt) text(e.alt.lastElementChild, /split/i.test(alt) ? 'Split' : 'Knap');
    show(e.ttea, !hew); show(e.frame, !hew); show(e.signal, !hew);
    text(e.frame.lastElementChild, g.dropped ? 'Lift' : 'Rest');
  }

  tagMates(g, view, dt) {
    const seen = new Set();
    for (const m of g.mates) {
      seen.add(m.id);
      let t = this.tags.get(m.id);
      if (!t) {
        t = { el: el('div.tag', { style: `--c:${COAT_CSS[(m.coat || 0) % 8]}` }, el('span'), el('em')), sayT: 0 };
        this.e.tags.append(t.el); this.tags.set(m.id, t);
      }
      if (this.pendingBubble && this.pendingBubble.id === m.id) { t.say = this.pendingBubble.msg; t.sayT = 2.6; this.pendingBubble = null; }
      t.sayT -= dt;
      const d = Math.hypot(m.x - g.p.x, m.z - g.p.z);
      const q = view.project(m.x, m.y + 2.15 - (m.stoop || 0) * 0.7 - (m.act === 'fall' ? 1.1 : 0), m.z, this.pt);
      const on = q.vis && d < (m.ai ? 16 : 40) && g.mode !== 'hew';
      show(t.el, on);
      if (!on) continue;
      const talking = t.sayT > 0;
      cls(t.el, 'say', talking);
      text(t.el.firstChild, talking ? t.say : m.name);
      text(t.el.lastChild, m.act === 'fall' ? 'down!' : m.kg > 1 ? `${Math.round(m.kg)} kg` : '');
      t.el.style.transform = `translate(${q.x.toFixed(0)}px, ${q.y.toFixed(0)}px) translate(-50%, -100%)`;
      t.el.style.opacity = clamp(1.4 - d / (m.ai ? 12 : 30), 0.3, 1).toFixed(2);
    }
    for (const [id, t] of this.tags) if (!seen.has(id)) { t.el.remove(); this.tags.delete(id); }
  }
}
export const callFor = (i) => CALLS[Math.abs(i) % CALLS.length];
