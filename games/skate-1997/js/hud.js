// DOM heads-up display, minimap and cinematic overlays.
import { XROADS, ZROADS, BOUNDS, DISTRICTS } from './city.js';
import { CAST, PHOTOS } from './missions.js';
import * as L from './rules.js';
import { fmt, clock, clamp } from './util.js';
import { keyName } from './input.js';

export const $ = id => document.getElementById(id);
const TOUCH = { up: 'the stick', jump: 'OLLIE', flip: 'FLIP', grab: 'GRAB', boost: 'FIZZ', act: 'the yellow button', manual: 'MANUAL', pose: 'POSE', join: 'Join' };
const PAD = { up: 'L-stick', jump: 'A', flip: 'X', grab: 'B', boost: 'RT', act: 'Y', manual: 'LB', pose: 'LT', join: 'D-pad ↑' };

export const HINTS = {
  push: 'Hold {up} to push. Steer with left and right.',
  jump: 'Press {jump} to ollie. Hold it for more height.',
  flip: 'Press {flip} to flip the board. It works from the ground too.',
  grab: 'Hold {grab} in the air for a grab.',
  grind: 'Ollie alongside a rail or ledge to grind it automatically.',
  boost: 'Hold {boost} to burn Fizz for a burst of speed.',
  combo: 'Chain different tricks before the meter drops: flip, then grab, then {manual} for a manual.',
  skitch: 'Get behind a moving car and press {act} to skitch.',
  smash: 'Ride straight through the glowing No Skating signs.',
  evade: 'Break line of sight. Cut through parks and alleys where cars can\'t follow.',
};

export class Hud {
  constructor(input) {
    this.input = input; this.el = {};
    for (const id of ['hud', 'score', 'scorelbl', 'cash', 'stars', 'hp', 'fizz', 'clock', 'obj', 'objtext', 'objbar', 'objsub', 'ev', 'evname', 'evtext', 'evbar', 'joinbtn', 'radio', 'banner', 'toasts', 'combo', 'tricks', 'comboval', 'bal', 'alert', 'hint', 'prompt', 'pager', 'caption', 'district', 'mapwrap', 'minimap', 'marker', 'keys', 'tags', 'net', 'nettext', 'crew', 'bigcard', 'cine', 'bug', 'lower', 'subs', 'ctitle', 'ccard', 'freeze', 'tcode', 't-act', 'skip']) this.el[id] = $(id);
    this.cache = {}; this.timers = {}; this.tagPool = []; this.shown = 0; this.shownCash = 0;
    this.mm = this.el.minimap.getContext('2d');
  }
  txt(id, v) { if (this.cache[id] !== v) { this.cache[id] = v; this.el[id].textContent = v; } }
  vis(id, v) { v = !v; if (this.el[id].hidden !== v) this.el[id].hidden = v; }
  data(k, v) { v = String(v); if (this.el.hud.dataset[k] !== v) this.el.hud.dataset[k] = v; }
  later(k, sec, fn) { this.timers[k] = { t: sec, fn }; }
  anim(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }

  label(a) { const d = this.input.device; return d === 'touch' ? TOUCH[a] || a : d === 'pad' ? PAD[a] || a : keyName(this.input.keys[a]); }
  fill(el, s) {
    el.replaceChildren();
    for (const part of s.split(/(\{\w+\})/)) {
      const m = /^\{(\w+)\}$/.exec(part);
      if (!m) { el.append(part); continue; }
      const k = document.createElement(this.input.device === 'touch' ? 'b' : 'kbd'); k.textContent = this.label(m[1]); el.append(k);
    }
  }

  reset(g) {
    this.g = g; this.cache = {}; this.timers = {}; this.comboHold = 0; this.slowT = 0; this.pendingToast = null;
    for (const k of Object.keys(this.el.hud.dataset)) delete this.el.hud.dataset[k]; this.shown = g.player.score; this.shownCash = g.save.cash;
    for (const id of ['hint', 'pager', 'bigcard', 'alert', 'prompt', 'obj', 'ev', 'clock', 'marker']) this.vis(id, false);
    this.el.toasts.replaceChildren(); this.el.crew.replaceChildren(); this.el.tags.replaceChildren(); this.tagPool = [];
    this.el.banner.className = ''; this.el.district.className = ''; this.el.radio.className = ''; this.combo('', '', '');
    const free = g.mode === 'free';
    for (const id of ['cash', 'stars', 'hp']) this.vis(id, free);
    this.el.keys.replaceChildren();
    for (const [a, t] of [['jump', 'Ollie'], ['flip', 'Flip'], ['grab', 'Grab'], ['boost', 'Boost'], ['act', 'Action'], ['manual', 'Manual'], ['pose', 'Pose']]) { const d = document.createElement('div'); this.fill(d, `${t} {${a}}`); this.el.keys.append(d); }
    this.el.keys.classList.remove('dim'); this.later('keys', 25, () => this.el.keys.classList.add('dim'));
    if (!this.mapImg) this.mapImg = drawMap(g.city);
  }

  // ---------- transient ----------
  banner(t, sub = '', cls = '') { const b = this.el.banner; b.className = cls; b.firstChild.textContent = t; b.lastChild.textContent = sub; this.anim(b, 'show'); }
  toast(t) { const d = document.createElement('div'); d.textContent = t; this.el.toasts.append(d); while (this.el.toasts.children.length > 4) this.el.toasts.firstChild.remove(); setTimeout(() => d.remove(), 3300); }
  hint(k, sec = 9) { if (!HINTS[k]) return this.vis('hint', false); this.fill(this.el.hint, HINTS[k]); this.vis('hint', true); this.later('hint', sec, () => this.vis('hint', false)); }
  pager(who, text) { const c = CAST[who] || CAST.you; this.el.pager.firstChild.textContent = c.name; this.el.pager.lastChild.textContent = text; this.vis('pager', false); void this.el.pager.offsetWidth; this.vis('pager', true); this.later('pager', 3 + text.length * 0.05, () => this.vis('pager', false)); }
  caption(t) { if (!this.captions) return; this.txt('caption', t); this.later('cap', 2.2, () => this.txt('caption', '')); }
  radio(s) { const r = this.el.radio; r.replaceChildren(s.name); if (s.track) { const m = document.createElement('small'); m.textContent = s.track; r.append(m); } r.classList.add('show'); this.later('radio', 3, () => r.classList.remove('show')); }
  card(t, sub = '', em = '', cls = '', sec = 3) { const c = this.el.bigcard; c.hidden = true; void c.offsetWidth; c.className = cls; c.children[0].textContent = t; c.children[1].textContent = sub; c.children[2].textContent = em; c.hidden = false; this.later('card', sec, () => (c.hidden = true)); }
  combo(tricks, val, cls) { this.txt('tricks', tricks); this.txt('comboval', val); if (this.el.combo.className !== cls || cls) { this.el.combo.className = ''; if (cls) this.anim(this.el.combo, cls); } }

  event(e, g) {
    switch (e.type) {
      case 'trick': this.comboHold = 0; this.anim(this.el.comboval, 'pop'); if (e.trick.id === 'sync' || e.trick.id === 'carhop') this.toast(e.trick.name + '!'); break;
      case 'bank': this.combo(this.cache.tricks || '', '+' + fmt(e.value), 'banked'); this.comboHold = 1.4; if (e.value >= 5000) this.banner(e.value > 15000 ? 'Front page!' : e.value > 9000 ? 'Unreal!' : 'Mint!', fmt(e.value) + ' point combo', 'green'); break;
      case 'bail': if (e.lost > 100) { this.combo('Bailed!', fmt(e.lost), 'lost'); this.comboHold = 1; } break;
      case 'gap': this.banner(e.gap.name, e.fresh ? `Gap found · ${L.popcount(g.save.gaps)}/${L.N_GAPS} · +$50` : `${fmt(e.gap.pts)} point gap`, 'green'); break;
      case 'tape': this.banner('Lost tape!', `${e.n} of ${L.N_TAPES} found · +$100`); break;
      case 'cash': this.anim(this.el.cash, 'bump'); break;
      case 'district': this.txt('district', e.name); this.anim(this.el.district, 'show'); break;
      case 'toast': this.toast(e.text); break;
      case 'say': this.pager(e.who, e.text); break;
      case 'hint': this.hint(e.hint); break;
      case 'step': this.anim(this.el.obj, 'in'); if (e.step.hint) this.hint(e.step.hint); else this.vis('hint', false); break;
      case 'heat': if (e.up && e.stars === 1 && !this.warned) { this.warned = true; this.toast('The rangers are onto you!'); this.hint('evade', 6); } break;
      case 'escaped': this.banner('Got away', `+$${25 * e.was}`, 'cyan'); break;
      case 'roadblock': this.toast('Roadblock ahead!'); break;
      case 'grabbed': this.banner('Got the tape!', '', 'green'); break;
      case 'drop': this.toast('Delivered! +$10 tip'); break;
      case 'gate': if (e.n === e.of) this.banner('Finished!', '', 'cyan'); break;
      case 'refuse': if (e.what === 'fizz') this.toast('Out of Fizz. Land tricks to refill.'); break;
      case 'out': this.card(e.kind === 'busted' ? 'Busted' : 'Stacked it', e.fine ? `-$${e.fine}` : '', e.kind === 'busted' ? 'Keep moving when officers close in.' : ({ car: 'Traffic wins. Watch the intersections.', tackle: 'Dodge sideways when an officer winds up.', wall: 'That wall came out of nowhere.' }[e.cause] || ''), e.kind === 'busted' ? 'bad' : 'ko', g.out?.dur || 3); break;
      case 'passed': this.vis('hint', false); this.card('Story filed!', `+$${e.pay + e.bonus}`, e.bonus ? `${e.m.title} · includes $50 quick bonus` : e.m.title, '', 3.6); break;
      case 'failed': case 'missionEnd': this.vis('hint', false); this.vis('pager', false); break;
      case 'peerJoin': this.toast(`${e.name} rolled into town`); break;
      case 'emote': this.toast(`${e.name}: ${e.text}`); break;
      case 'decoy': this.banner('Decoy!', `You took ${e.peer.name}'s heat`, 'red'); break;
      case 'photo': this.vis('prompt', false); if (e.fresh) this.pendingToast = `Photo op ${L.popcount(g.save.photos)}/${L.N_PHOTOS} · +$75`; break;
      case 'event': {
        const I = L.EVENT_INFO[e.kind];
        if (g.mission) break;
        if (e.phase === 'play') this.banner(I.name, I.blurb, 'cyan');
        if (e.phase === 'result') {
          if (e.won) this.banner(e.kind === 'crew' ? 'Crew did it!' : 'You won!', `${I.name} · +$${e.pay}`, 'green');
          else if (e.mine) this.banner(e.kind === 'crew' ? 'So close' : `${this.nameOf(e.winner)} wins`, `+$${e.pay} for showing up`, 'cyan');
        }
        break;
      }
    }
  }
  nameOf(id) { const g = this.g; if (id === g.me) return 'You'; const c = g.bots.find(b => b.id === id) || g.peers.find(p => p.id === id); return c ? c.name : 'Someone'; }

  // ---------- per frame ----------
  update(g, dt, view, net) {
    for (const k in this.timers) { const t = this.timers[k]; t.t -= dt; if (t.t <= 0) { delete this.timers[k]; t.fn(); } }
    const p = g.player, E = this.el;
    // rolling counters
    const roll = (cur, to) => cur === to ? to : Math.abs(to - cur) < 2 ? to : cur + (to - cur) * Math.min(1, dt * 8) + Math.sign(to - cur);
    this.shown = p.score < this.shown ? p.score : Math.min(p.score, roll(this.shown, p.score));
    this.shownCash = roll(this.shownCash, g.save.cash); if (Math.abs(this.shownCash - g.save.cash) < 1.5) this.shownCash = g.save.cash;
    this.txt('score', fmt(Math.floor(this.shown))); this.txt('cash', '$' + fmt(this.shownCash));
    this.data('score', p.score); this.data('cash', g.save.cash); this.data('heat', g.heat.stars); this.data('hp', Math.ceil(g.health)); this.data('mode', p.mode);
    this.data('x', p.x.toFixed(1)); this.data('z', p.z.toFixed(1)); this.data('speed', p.speed.toFixed(1)); this.data('tricks', p.stats.tricks); this.data('fizz', Math.round(p.fizz));

    const h = g.heat;
    if (this.cache.stars !== h.stars) { this.cache.stars = h.stars; E.stars.dataset.n = h.stars; [...E.stars.children].forEach((s, i) => s.classList.toggle('on', i < h.stars)); E.mapwrap.classList.toggle('hot', h.stars > 0); }
    E.stars.classList.toggle('cold', h.stars > 0 && !h.seen);
    const bar = (k, el, v) => { v = Math.round(clamp(v, 0, 1) * 200) / 200; if (this.cache[k] !== v) { this.cache[k] = v; el.style.transform = `scaleX(${v})`; } };
    this.bars ||= { hp: E.hp.querySelector('.fill'), lag: E.hp.querySelector('.lag'), fizz: E.fizz.querySelector('.fill'), obj: E.objbar.firstChild, ev: E.evbar.firstChild, al: E.alert.querySelector('i'), alt: E.alert.firstChild, mk: E.marker.lastChild, pk: E.prompt.firstChild, pt: E.prompt.lastChild, bali: E.bal.firstChild };
    const B = this.bars;
    bar('bhp', B.hp, g.health / 100); bar('blag', B.lag, g.health / 100); bar('bfz', B.fizz, p.fizz / 100);
    E.fizz.classList.toggle('on', p.boosting);

    // combo
    this.comboHold = (this.comboHold || 0) - dt;
    if (p.combo.list.length) {
      const l = p.combo.list.filter((t, i, a) => !(t.id === 'ollie' && a.length > 1));
      const names = l.slice(-5).map(t => t.name).join(' + ');
      this.combo((l.length > 5 ? '… + ' : '') + names, `${fmt(p.combo.base)}${p.comboMult > 1 ? ' × ' + p.comboMult : ''}`, '');
    } else if (this.comboHold <= 0 && this.cache.comboval) this.combo('', '', '');
    const balOn = (p.mode === 'grind' && p.grindT > 1) || (p.manual && p.manualT > 1);
    E.bal.classList.toggle('on', !!balOn); if (balOn) B.bali.style.left = 50 + clamp(p.bal, -1, 1) * 48 + '%';

    // alert
    const al = h.bust > 0.05 ? 'bust' : h.stars && h.evade > 0.05 ? 'cool' : '';
    this.vis('alert', !!al);
    if (al) { const t = al === 'bust' ? 'BUSTING! MOVE!' : 'Losing them…'; if (B.alt.textContent !== t) { B.alt.textContent = t; E.alert.className = al === 'cool' ? 'cool' : ''; } bar('bal', B.al, al === 'bust' ? h.bust : h.evade); }

    // objective + clock
    const m = g.mission, st = m && m.step;
    const clk = g.mode === 'session' ? g.clock : m ? (m.stepClock || m.clock) : 0;
    this.vis('clock', g.mode === 'session' || clk > 0); if (clk > 0 || g.mode === 'session') { this.txt('clock', clock(clk)); E.clock.classList.toggle('low', clk < 10.5); }
    this.data('mission', m ? m.def.id : ''); this.data('step', m ? m.i : -1); this.data('done', g.save.done);
    let obj = '', sub = '', frac = -1;
    if (st) {
      obj = st.t === 'combo' ? `Bank a ${fmt(m.need)} point combo` : st.t === 'score' ? `Score ${fmt(m.need)} at Town Hall` : st.t === 'smash' ? `Smash ${m.need} No Skating sign${m.need > 1 ? 's' : ''}` : st.text;
      if (st.t === 'do' || st.t === 'smash') { sub = `${m.n} / ${m.need}`; frac = m.n / m.need; }
      if (st.t === 'score') { sub = `${fmt(m.n)} / ${fmt(m.need)}`; frac = m.n / m.need; }
      if (st.t === 'skitch') { sub = `${m.n.toFixed(1)} / ${m.need}s`; frac = m.n / m.need; }
      if (st.t === 'combo') { sub = `Current: ${fmt(p.comboValue)}`; frac = p.comboValue / m.need; }
      if (st.t === 'evade') { frac = h.evade; sub = h.seen ? 'They can see you!' : 'Stay out of sight'; }
    } else if (g.mode === 'free' && !g.out) {
      const nm = g.nextMission;
      if (nm && !(g.ref && g.ref.phase === 'play' && g.ev.v)) { obj = `Meet ${CAST[nm.giver].name}`; sub = `Next story: ${nm.title}`; }
    } else if (g.mode === 'session') { obj = g.save.best ? `Best ${fmt(g.save.best)}` : 'Land your biggest combos'; }
    this.vis('obj', !!obj);
    if (obj) { this.txt('objtext', obj); this.txt('objsub', sub); E.objbar.hidden = frac < 0; if (frac >= 0) bar('bobj', B.obj, frac); }

    // prompt
    const pr = g.prompt; this.vis('prompt', !!pr && !(this.input.device === 'touch'));
    if (pr) { const k = pr.k === 'none' ? '' : this.label('act'); if (B.pk.textContent !== k) { B.pk.textContent = k; B.pk.hidden = !k; } if (B.pt.textContent !== pr.text) B.pt.textContent = pr.text; }
    const ta = !!pr && pr.k !== 'none'; this.vis('t-act', ta);
    if (ta) this.txt('t-act', { skitch: 'SKITCH', release: 'DROP', mission: 'START', shop: 'SHOP', pose: 'SNAP' }[pr.k]);
    if (this.input.device === 'touch' && pr && (pr.k === 'mission' || pr.k === 'none')) { this.vis('prompt', true); }

    this.updateEvent(g, net, bar);
    this.updateMarker(g, view);
    this.slowT = (this.slowT || 0) - dt;
    if (this.slowT <= 0) { this.slowT = 1 / 30; this.drawMini(g, view); }
    this.drawTags(g, view);
  }

  updateEvent(g, net, bar) {
    const E = this.el, w = g.ref;
    const live = net && net.status === 'live';
    this.txt('nettext', live ? `LIVE · ${g.peers.length + 1} skating` : net && (net.status === 'connecting') ? 'CONNECTING…' : net && net.status === 'retrying' ? 'RECONNECTING…' : 'SOLO');
    if (E.net.dataset.s !== (net ? net.status : 'off')) E.net.dataset.s = net ? net.status : 'off';
    this.data('online', live ? 1 : 0); this.data('peers', g.peers.length);
    const on = !!w && !g.mission && g.mode === 'free' && (w.phase === 'gather' || w.phase === 'play');
    this.vis('ev', on); this.data('event', on ? w.phase : '');
    let rows = [];
    if (on) {
      const k = g.eventKind, I = L.EVENT_INFO[k], left = (w.at - (g.live ? net.now() : g.refNow)) / 1000;
      const where = k === 'sprint' ? L.SPRINTS[w.venue].name : L.VENUES[w.venue].name;
      this.txt('evname', `${I.name} · ${clock(left)}`);
      const mine = w.scores[g.me] || 0;
      const t = w.phase === 'gather' ? `${where}. ${I.blurb}` : k === 'rush' ? `${mine} cans · ${L.RUSH_CANS - w.total} left` : k === 'sprint' ? `Gate ${Math.min(mine + 1, L.SPRINTS[w.venue].gates.length)} / ${L.SPRINTS[w.venue].gates.length}` : k === 'crew' ? `Crew ${fmt(w.total)} / ${fmt(w.goal)}` : `${where} · you have ${fmt(mine)}`;
      this.txt('evtext', t);
      E.evbar.hidden = !(k === 'crew' && w.phase === 'play'); if (k === 'crew') bar('bev', this.bars.ev, w.total / w.goal);
      const tg = g.eventTarget(), far = tg && Math.hypot(tg.x - g.player.x, tg.z - g.player.z) > (k === 'sprint' ? 45 : L.VENUES[w.venue].r + 25);
      const canJoin = far && !g.heat.stars && !(k === 'sprint' && mine > 0) && (w.phase === 'gather' || left > 20);
      this.vis('joinbtn', !!canJoin); if (canJoin) this.txt('joinbtn', this.input.device === 'touch' ? 'Join now' : `Join now [${this.label('join')}]`);
      if (w.phase === 'play') rows = Object.keys(w.scores).map(Number).sort((a, b) => w.scores[b] - w.scores[a]).slice(0, 5).map(id => [this.nameOf(id), fmt(w.scores[id]), id === g.me]);
    } else if (live) rows = g.peers.slice(0, 5).map(p => [p.name, p.heat ? '★'.repeat(p.heat) : Math.round(Math.hypot(p.x - g.player.x, p.z - g.player.z)) + 'm', false]);
    const key = JSON.stringify(rows);
    if (key !== this.cache.crew) {
      this.cache.crew = key; E.crew.className = on ? 'ev' : '';
      E.crew.replaceChildren(...rows.map(([n, v, me]) => { const li = document.createElement('li'); if (me) li.className = 'me'; const a = document.createElement('span'), b = document.createElement('b'); a.textContent = n; b.textContent = v; li.append(a, b); return li; }));
    }
  }

  updateMarker(g, view) {
    let t = g.mission ? g.missionTarget() : null;
    if (!g.mission && g.mode === 'free') t = g.waypoint || (g.ref && (g.ref.phase === 'gather' || (g.ref.phase === 'play' && g.eventKind === 'sprint')) ? g.eventTarget() : null) || g.target();
    const M = this.el.marker;
    const d = t ? Math.hypot(t.x - g.player.x, t.z - g.player.z) : 0;
    if (!t || d < 12 || g.out) { this.vis('marker', false); return; }
    this.vis('marker', true);
    const y = (t.y ?? g.world.base(t.x, t.z)) + 3, s = view.project(t.x, y, t.z, this._p || (this._p = {}));
    const W = view.W, H = view.H; let x = s.x, yy = s.y;
    const edge = !s.on || x < 30 || x > W - 30 || yy < 60 || yy > H - 40;
    if (edge) {
      let a = Math.atan2(t.x - g.view.x, t.z - g.view.z) - g.view.yaw; a = Math.atan2(Math.sin(a), Math.cos(a));
      const ex = -Math.sin(a), ey = -Math.cos(a) * 0.6 + (Math.abs(a) > 1.6 ? 0.5 : 0);
      const k = Math.min((W / 2 - 40) / (Math.abs(ex) || 1e-3), (H / 2 - 90) / (Math.abs(ey) || 1e-3));
      x = W / 2 + ex * k; yy = H / 2 + ey * k;
      M.style.setProperty('--a', Math.atan2(ex, -ey) + 'rad');
    }
    M.classList.toggle('edge', edge);
    M.style.transform = `translate(${x.toFixed(0)}px,${yy.toFixed(0)}px) translate(-50%,-50%)`;
    const txt = Math.round(d) + 'm'; if (this.bars.mk.textContent !== txt) this.bars.mk.textContent = txt;
  }

  drawTags(g, view) {
    let n = 0; const P = this._t || (this._t = {});
    const tag = (x, y, z, text, cls) => {
      view.project(x, y, z, P); if (!P.on || n > 14) return;
      let el = this.tagPool[n]; if (!el) { el = this.tagPool[n] = document.createElement('div'); this.el.tags.append(el); }
      n++; if (el.textContent !== text) el.textContent = text; if (el.className !== cls) el.className = cls; el.hidden = false;
      el.style.transform = `translate(${P.x.toFixed(0)}px,${P.y.toFixed(0)}px) translate(-50%,-100%)`;
    };
    const p = g.player, near = (o, r) => Math.abs(o.x - p.x) < r && Math.abs(o.z - p.z) < r;
    for (const u of g.heat.units) if (!u.car && near(u, 40)) { if (u.state === 'windup') tag(u.x, u.y + 2.1, u.z, '!', 'warn'); else if (u.sayT > 0) tag(u.x, u.y + 2.2, u.z, u.say, 'say'); }
    for (const q of g.peers) if (near(q, 120)) { tag(q.x, q.y + 2.1, q.z, q.name, 'name'); if (q.sayT > 0) tag(q.x, q.y + 2.6, q.z, q.say, 'say'); }
    for (const b of g.bots) if (near(b.sk, 35)) { tag(b.sk.x, b.sk.y + 2.1, b.sk.z, b.name, 'name bot'); if (b.sayT > 0) tag(b.sk.x, b.sk.y + 2.6, b.sk.z, b.say, 'say'); }
    for (const q of g.crowd.peds) if (q.sayT > 0 && near(q, 25)) tag(q.x, q.y + 2.2, q.z, q.say, 'say');
    for (let i = n; i < this.tagPool.length; i++) this.tagPool[i].hidden = true;
  }
  clearTags() { for (const t of this.tagPool) t.hidden = true; }

  // ---------- maps ----------
  blips(g) {
    const out = [];
    if (g.mode === 'free') {
      const sh = g.city.spots.shop; out.push({ x: sh.x, z: sh.z, c: '#3fd07a', t: '$' });
      if (!g.mission) {
        PHOTOS.forEach((f, i) => { if (!(g.save.photos >> i & 1)) out.push({ x: f.x, z: f.z, c: '#b48cff', t: '◉', minor: true }); });
        const m = g.nextMission; if (m) out.push({ x: m.at.x, z: m.at.z, c: '#ffc21a', t: CAST[m.giver].tag, major: true });
        const e = g.eventTarget(); if (e) out.push({ x: e.x, z: e.z, c: '#39d0ff', t: '★', major: true });
        if (g.waypoint) out.push({ ...g.waypoint, c: '#fff', t: '•', major: true });
      } else {
        if (g.mission.step?.t === 'smash') for (const s of g.smash) if (!s.down && s.kind === 'sign') out.push({ x: s.x, z: s.z, c: '#ffc21a', r: 3.5 });
        const t = g.missionTarget(); if (t) out.push({ x: t.x, z: t.z, c: '#ffc21a', t: '!', major: true });
      }
    }
    for (const b of g.bots) out.push({ x: b.sk.x, z: b.sk.z, c: '#e0e0e0', r: 3.5 });
    for (const q of g.peers) out.push({ x: q.x, z: q.z, c: '#39d0ff', r: 5, major: true });
    const fl = Math.floor(g.time * 4) % 2;
    for (const u of g.heat.units) if (!u.leaving) out.push({ x: u.x, z: u.z, c: u.kind === 'cop' ? (fl ? '#ff4f6a' : '#4a7bff') : '#ff9a2a', tri: true, r: u.car ? 6 : 4.5 });
    for (const c of g.heat.blocks) out.push({ x: c.x, z: c.z, c: '#ff4f6a', tri: true, r: 5 });
    return out;
  }
  drawMini(g, view) {
    const c = this.mm, S = 200, p = g.player, k = 1.25 - clamp(p.speed / 20, 0, 1) * 0.4, yaw = g.view.yaw;
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#39404a'; c.fillRect(0, 0, S, S);
    // rotate so the camera looks up
    const rot = yaw + Math.PI;
    c.translate(S / 2, S / 2); c.rotate(rot); c.scale(k, k); c.translate(-p.x, -p.z);
    c.drawImage(this.mapImg, MAP.x0, MAP.z0, MAP.w, MAP.h);
    this.drawOverlay(c, g, 1 / k);
    const cs = Math.cos(rot), sn = Math.sin(rot);
    c.setTransform(1, 0, 0, 1, 0, 0);
    for (const b of this.blips(g)) {
      const dx = (b.x - p.x) * k, dz = (b.z - p.z) * k; let x = dx * cs - dz * sn, y = dx * sn + dz * cs; const d = Math.hypot(x, y);
      if (d > 88) { if (!b.major) continue; x *= 88 / d; y *= 88 / d; }
      blip(c, S / 2 + x, S / 2 + y, b, 1);
    }
    // north
    const nx = sn * 86, ny = -cs * 86; c.fillStyle = '#000'; c.beginPath(); c.arc(S / 2 + nx, S / 2 + ny, 9, 0, 7); c.fill(); c.fillStyle = '#fff'; c.font = 'bold 12px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('N', S / 2 + nx, S / 2 + ny + 1);
    arrow(c, S / 2, S / 2, rot - p.yaw + Math.PI, 1);
  }
  drawOverlay(c, g, px) {
    const st = g.mission?.step, w = g.ref;
    const zone = st?.zone || (!g.mission && w && (w.phase === 'play' || w.phase === 'gather') && g.eventKind !== 'sprint' ? L.VENUES[w.venue] : null);
    if (zone) { c.fillStyle = 'rgba(255,80,160,.25)'; c.strokeStyle = '#ff4fa0'; c.lineWidth = 2 * px; c.beginPath(); c.arc(zone.x, zone.z, zone.r, 0, 7); c.fill(); c.stroke(); }
    if (g.gps) { c.strokeStyle = '#ffc21a'; c.lineWidth = 4 * px; c.lineJoin = 'round'; c.beginPath(); g.gps.forEach(([x, z], i) => i ? c.lineTo(x, z) : c.moveTo(x, z)); c.stroke(); }
  }
  drawBig(cv, g) {
    const c = cv.getContext('2d'), k = Math.min(cv.width / MAP.w, cv.height / MAP.h), ox = (cv.width - MAP.w * k) / 2, oy = (cv.height - MAP.h * k) / 2;
    this.bigT = { k, ox, oy };
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#1d3a52'; c.fillRect(0, 0, cv.width, cv.height);
    c.setTransform(k, 0, 0, k, ox - MAP.x0 * k, oy - MAP.z0 * k);
    c.drawImage(this.mapImg, MAP.x0, MAP.z0, MAP.w, MAP.h); this.drawOverlay(c, g, 1 / k);
    c.setTransform(1, 0, 0, 1, 0, 0);
    const X = x => ox + (x - MAP.x0) * k, Y = z => oy + (z - MAP.z0) * k;
    c.font = '700 15px "Archivo Narrow", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 4; c.strokeStyle = 'rgba(0,0,0,.75)'; c.fillStyle = '#fff';
    for (const [n, x, z] of [...DISTRICTS.map(d => [d.name, (d.x0 + d.x1) / 2, (d.z0 + d.z1) / 2]), ['The Foreshore', 0, -128], ['Southside Beach', 180, 130], ['The Hill', -35, 125], ['The Lookout', 20, 190]]) { c.strokeText(n.toUpperCase(), X(x), Y(z)); c.fillText(n.toUpperCase(), X(x), Y(z)); }
    for (const b of this.blips(g)) blip(c, X(b.x), Y(b.z), b, 1.4);
    arrow(c, X(g.player.x), Y(g.player.z), Math.PI - g.player.yaw, 1.5);
  }
  bigToWorld(cv, cx, cy) { const r = cv.getBoundingClientRect(), s = Math.min(r.width / cv.width, r.height / cv.height), x = (cx - r.left - (r.width - cv.width * s) / 2) / s, y = (cy - r.top - (r.height - cv.height * s) / 2) / s; const { k, ox, oy } = this.bigT; return { x: clamp((x - ox) / k + MAP.x0, BOUNDS.x0, BOUNDS.x1), z: clamp((y - oy) / k + MAP.z0, BOUNDS.z0, BOUNDS.z1) }; }

  // ---------- cinema ----------
  cinema(on, s) {
    const E = this.el; E.cine.hidden = !on;
    E.cine.className = on ? (s.kind === 'intro' || s.kind === 'photo' ? 'news ' : '') + s.kind : '';
    this.newsBug(false); this.subtitle(null); this.cineCard(null); this.freeze(false); E.ctitle.className = '';
    E.skip.textContent = 'Skip ▸▸';
    if (on) this.clearTags();
  }
  tickCine(t) { const f = Math.floor(t * 25); this.txt('tcode', `17:5${8 + Math.floor(f / 1500) % 2}:${String(Math.floor(f / 25) % 60).padStart(2, '0')}:${String(f % 25).padStart(2, '0')}`); }
  newsBug(on, head, sub) { this.vis('bug', on); const l = this.el.lower; l.className = head ? '' : 'off'; if (head) { l.firstChild.textContent = head; l.lastChild.textContent = sub || ''; l.style.animation = 'none'; void l.offsetWidth; l.style.animation = ''; } }
  subtitle(who, text) {
    this.vis('subs', !!who); if (!who) return;
    const c = CAST[who] || CAST.you, s = this.el.subs; s.firstChild.textContent = who === 'you' ? (this.heroName || 'You') : c.name; s.firstChild.style.color = c.col; s.lastChild.textContent = text;
    s.classList.toggle('boxed', !!this.captions);
  }
  cineTitle(t, sub) { const e = this.el.ctitle; e.firstChild.textContent = t; e.lastChild.textContent = sub || ''; this.anim(e, 'show'); }
  freeze(on, label = "King St, '97") { this.el.cine.classList.toggle('frozen', on); this.el.freeze.firstChild.textContent = label; }
  cineCard(kind) {
    const c = this.el.ccard; c.className = kind || '';
    const wm = '<h1 class="wordmark"><span>Six O\'Clock</span><strong>Menace</strong></h1>';
    c.innerHTML = kind === 'news' ? '<div class="n"><i class="dots"></i>NEWS 3</div><div class="s">LIVE AT SIX</div><div class="d">PORT HUNTER · SUMMER 1997</div>' : kind === 'title' ? wm : kind === 'end' ? wm + '<p>Thanks for watching. The city is yours.</p>' : '';
    if (kind === 'title') this.el.freeze.firstChild.textContent = '';
  }
}

// ---------- static map ----------
const MAP = { x0: -200, z0: -150, w: 430, h: 360 };
function drawMap(C) {
  const S = 2, cv = document.createElement('canvas'); cv.width = MAP.w * S; cv.height = MAP.h * S;
  const c = cv.getContext('2d'); c.scale(S, S); c.translate(-MAP.x0, -MAP.z0);
  c.fillStyle = '#4a505c'; c.fillRect(MAP.x0, MAP.z0, MAP.w, MAP.h);
  c.fillStyle = '#2b5d80'; c.fillRect(MAP.x0, MAP.z0, MAP.w, 12); c.fillRect(214, MAP.z0, 30, MAP.h);
  c.fillStyle = '#c9b48a'; c.fillRect(198, -138, 16, MAP.h);
  const col = { parkpath: '#7d8a6a', skatepark: '#8a8f9a', wharf: '#6a645c', promenade: '#9a8f80', hillside: '#5d6a50', paving: '#7a7680', carpark: '#555a64', asphalt: '#555a64', lane: '#8a8a90' };
  for (const z of C.zones) if (col[z.look]) { c.fillStyle = col[z.look]; c.fillRect(z.x0, z.z0, z.x1 - z.x0, z.z1 - z.z0); }
  c.fillStyle = '#4f7a45'; for (const l of C.lawns) c.fillRect(l[0], l[1], l[2] - l[0], l[3] - l[1]);
  c.fillStyle = '#a4a9b4';
  for (const r of ZROADS) c.fillRect(r.x0 - 6, r.z - r.hw, r.x1 - r.x0 + 12, r.hw * 2);
  for (const r of XROADS) c.fillRect(r.x - r.hw, -98, r.hw * 2, r.z1 + 104);
  for (const it of C.items) {
    if (it.type === 'bldg') { c.fillStyle = '#2c303a'; c.fillRect(it.x0, it.z0, it.x1 - it.x0, it.z1 - it.z0); }
    else if (it.type === 'slab') { c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(it.x0, it.z0, it.x1 - it.x0, it.z1 - it.z0); }
    else if (it.type === 'ramp' || it.type === 'stairs') { c.fillStyle = 'rgba(255,220,150,.35)'; c.fillRect(it.x0, it.z0, it.x1 - it.x0, it.z1 - it.z0); }
  }
  return cv;
}
function blip(c, x, y, b, s) {
  c.fillStyle = b.c; c.strokeStyle = '#000'; c.lineWidth = 2;
  c.beginPath();
  if (b.tri) { const r = b.r * s; c.moveTo(x, y - r); c.lineTo(x + r, y + r * 0.8); c.lineTo(x - r, y + r * 0.8); c.closePath(); c.fill(); c.stroke(); return; }
  const r = (b.t ? (b.minor ? 6.5 : 9) : b.r) * s; c.arc(x, y, r, 0, 7); c.fill(); c.stroke();
  if (b.t) { c.fillStyle = '#000'; c.font = `bold ${Math.round(r * 1.35)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(b.t, x, y + 1); }
}
function arrow(c, x, y, a, s) {
  c.save(); c.translate(x, y); c.rotate(a); c.scale(s, s);
  c.beginPath(); c.moveTo(0, -10); c.lineTo(7, 8); c.lineTo(0, 4); c.lineTo(-7, 8); c.closePath();
  c.fillStyle = '#fff'; c.strokeStyle = '#000'; c.lineWidth = 2.5; c.stroke(); c.fill(); c.restore();
}
