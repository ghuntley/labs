// DOM heads-up display. Writes only when something changed.
import { MapView } from './map.js';
import { T } from './tuning.js';
import { clamp, dist } from './util.js';
import { route, DISTRICTS } from './city.js';
import { STORY, CAST } from './story.js';
import { EVENT_INFO } from './street.js';
import { KIND, PHASE, EV, LOOPS } from './rules.js';

export const $ = (id) => document.getElementById(id);
export const rupees = (n) => '₹' + Math.round(n).toLocaleString('en-IN');
const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const css = (c) => (typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : c);
export function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const k in props) { if (k === 'class') e.className = props[k]; else if (k === 'text') e.textContent = props[k]; else if (k.startsWith('on')) e.addEventListener(k.slice(2), props[k]); else if (k === 'style') e.style.cssText = props[k]; else e.setAttribute(k, props[k]); }
  for (const c of kids) if (c != null) e.append(c);
  return e;
}
const HONKS = ['PEEP!', 'paaam!', 'pom pom!', 'HOONK', 'peeep peep', 'beep!'];

export class Hud {
  constructor(settings) {
    this.s = settings; this.root = $('hud'); this.c = {}; this.ids = {};
    for (const e of this.root.querySelectorAll('[id]')) this.ids[e.id] = e;
    this.map = new MapView(this.ids.minimap);
    this.tall = matchMedia('(orientation: portrait)');
    addEventListener('resize', () => this.layout());
    const stars = this.ids.stars;
    for (let i = 0; i < 5; i++) stars.insertAdjacentHTML('beforeend', '<svg><use href="#i-star"/></svg>');
    this.timers = {}; this.subs = []; this.subT = 0; this.shown = 0; this.tags = new Map(); this.honkEls = []; this.slow = 0; this.routeT = 0; this.pt = {};
    this.markers = []; this.path = null;
  }
  // In portrait the event card joins the left column so nothing overlaps.
  layout() {
    const I = this.ids, stack = this.tall.matches && document.body.classList.contains('touch');
    if (stack && I.event.parentNode !== I.left) I.left.insertBefore(I.event, I.toasts);
    else if (!stack && I.event.parentNode === I.left) I.right.insertBefore(I.event, I.feed);
    if (stack && I.subs.parentNode !== I.left) I.left.append(I.subs);
    else if (!stack && I.subs.parentNode === I.left) this.root.insertBefore(I.subs, I.prompt);
  }
  // cached setters
  text(id, v) { if (this.c[id] !== v) { this.c[id] = v; this.ids[id].textContent = v; } }
  show(id, on) { const k = id + '?'; if (this.c[k] !== on) { this.c[k] = on; this.ids[id].hidden = !on; } }
  cls(id, c, on) { const k = id + '.' + c; if (this.c[k] !== on) { this.c[k] = on; this.ids[id].classList.toggle(c, on); } }
  bar(id, f) { const v = Math.round(clamp(f, 0, 1) * 200) / 200; if (this.c[id] !== v) { this.c[id] = v; this.ids[id].style.transform = `scaleX(${v})`; } }
  anim(e, c) { e.classList.remove(c); void e.offsetWidth; e.classList.add(c); }
  flash(id, sec, c = 'show') { this.ids[id].classList.add(c); this.timers[id + ':' + c] = sec; }

  reset(g) {
    this.layout();
    this.c = {}; this.timers = {}; this.subs = []; this.subT = 0; this.shown = g.save.cash; this.path = null; this.routeT = 0; this.delta = 0;
    for (const id of ['toasts', 'feed', 'tags', 'sub', 'radioSub', 'meters', 'evBoard']) this.ids[id].replaceChildren();
    for (const id of ['style', 'radioTag', 'zone', 'hint', 'cashDelta', 'marker']) this.ids[id].className = '';
    for (const id of ['banner', 'big', 'bust', 'event', 'prompt', 'shouts']) this.ids[id].hidden = true;
    this.tags.clear(); this.honkEls = []; this.later = []; this.bannerT = this.radioT = this.styleHold = this.slow = this.mapT = 0; this.ids.marker.firstChild.style.transform = '';
  }

  toast(text, col) {
    if (!text) return;
    const box = this.ids.toasts;
    if ([...box.children].some((c) => c.textContent === text && !c.classList.contains('out'))) return;
    const t = el('div', { class: 'toast', text }); if (col) t.style.borderLeftColor = col;
    t.life = 3.6; box.append(t);
    while (box.children.length > 3) box.firstChild.remove();
  }
  feed(name, text, col) {
    const d = el('div', {}, el('b', { text: name + ' ', style: `color:${css(col || '#ffd21f')}` }), text); d.life = 5;
    this.ids.feed.append(d); while (this.ids.feed.children.length > 4) this.ids.feed.firstChild.remove();
  }
  banner(title, sub = '', cash = '', kind = '', sec = 3.5, col) {
    const b = this.ids.banner; b.hidden = false; b.className = kind;
    if (col) b.style.setProperty('--c', col); else b.style.removeProperty('--c');
    b.children[0].textContent = title; b.children[1].textContent = sub; b.children[2].textContent = cash;
    void b.offsetWidth; this.bannerT = sec;
  }
  hint(html, sec = 6) { this.ids.hint.innerHTML = html; this.flash('hint', sec); }
  setSub(id, who, text, col) {
    const e = this.ids[id]; e.replaceChildren();
    if (!text) return;
    e.style.setProperty('--c', col || '#fff'); e.append(el('b', { text: who }), document.createTextNode(text));
  }
  station(st, song) {
    const t = this.ids.radioTag;
    t.children[0].textContent = st ? `${st.freq} ${st.name}` : 'Radio off'; t.children[1].textContent = st ? song : '';
    t.style.setProperty('--c', st ? st.color : '#ccc'); this.flash('radioTag', 3.2);
  }
  radioLine(who, text, col) { if (!this.s.radioSubs) return; this.setSub('radioSub', who, text, col); this.radioT = Math.min(8, 3 + text.length * 0.05); }

  // ------------------------------------------------------------ events from the sim
  on(type, d, g) {
    const I = this.ids;
    switch (type) {
      case 'say': this.subs.push(d); if (this.subs.length > 5) this.subs.splice(1, this.subs.length - 5); break;
      case 'toast': this.toast(d.text); break;
      case 'deny': if (d.why) this.toast(d.why, '#ff5252'); break;
      case 'cash': if (d.n) { this.delta = (this.timers['cashDelta:show'] > 0 ? this.delta : 0) + d.n; I.cashDelta.textContent = (this.delta < 0 ? '−' : '+') + rupees(Math.abs(this.delta)); I.cashDelta.style.color = this.delta < 0 ? '#ff6b6b' : '#8dffa8'; this.flash('cashDelta', 2.2); this.anim(I.cash, 'bump'); } break;
      case 'style': I.style.className = 'show'; this.styleHold = 0; this.text('styleLabel', d.label); this.anim(I.styleLabel, 'pop'); break;
      case 'bank': I.style.className = 'show bank'; this.text('styleLabel', 'Style banked'); I.stylePts.textContent = '+' + rupees(d.cash); this.c.sp = ''; this.styleHold = 1.6; break;
      case 'styleLost': I.style.className = 'show lost'; this.text('styleLabel', 'Wiped out!'); this.styleHold = 1.2; break;
      case 'heat': if (d.up) { this.anim(I.stars, 'pop'); if (d.why) this.toast(`Heat: ${d.why}`, '#ff5252'); } break;
      case 'escaped': this.banner('Lost them!', d.stars > 1 ? 'The traffic police have given up. Chai, anyone?' : 'Clean getaway.', '', 'start', 2.4, '#6fd8ff'); break;
      case 'down': I.big.hidden = false; I.big.style.setProperty('--c', d.kind === 'busted' ? '#5c9dff' : '#ff4d4d'); I.big.children[0].textContent = d.kind === 'busted' ? 'Challan!' : 'Flattened!'; I.big.children[1].textContent = (d.kind === 'busted' ? 'Busted by the traffic police. Fine: ' : 'Patched up at City Hospital. Bill: ') + rupees(d.fine); this.anim(I.big, 'x'); break;
      case 'respawn': I.big.hidden = true; break;
      case 'missionStart': this.subs = []; this.subT = 0; this.banner(d.m.title, d.m.blurb, '', 'start', 3.2, CAST[d.m.giver].color); this.routeT = 0; break;
      case 'objective': this.anim(I.objText, 'bump'); this.routeT = 0; break;
      case 'missionPass': this.banner(d.last && d.i === STORY.length - 1 ? 'Kesarabad is free!' : 'Ekdum Jhakaas!', d.last ? 'Every job in the book is done. The city is yours.' : `Job done · ${d.m.title}`, '+' + rupees(d.reward), '', 4.5); break;
      case 'missionFail': this.subs = []; this.subT = 0; this.setSub('sub'); this.banner('Arre, no!', d.why, '', 'fail', 3.5); break;
      case 'enter': if (d.stolen) this.toast(`Borrowed: ${d.car.spec.name}`); break;
      case 'rideOn': this.toast(`Riding with ${d.name}. You share their event winnings. Hit to toss coconuts!`, '#6fd8ff'); break;
      case 'stunt': this.toast(`Stunt jump discovered: ${d.name} (${d.n}/${d.of}) +₹250`, '#ff8a3d'); break;
      case 'kite': this.toast(d.n === d.of ? 'Every lost kite found! +₹5,000' : `Lost kite found (${d.n}/${d.of}) +₹200`, '#ff4fa0'); break;
      case 'pickup': if (d.text) this.toast(d.text, '#ffb74d'); break;
      case 'respray': this.toast(d.hot ? `Fresh paint, clean record. Ustad charged ${rupees(d.cost)}.` : 'Ustad hammered out the dents. On the house!', '#40ffb0'); break;
      case 'best': if (d.pts > 1500) this.toast(`New best style chain: ${d.pts.toLocaleString('en-IN')}`, '#6fd8ff'); break;
      case 'district': { const D = DISTRICTS[d.id]; I.zone.replaceChildren(el('small', { text: 'KESARABAD' }), D.name); I.zone.style.setProperty('--c', D.color); this.flash('zone', 3); break; }
      case 'eventStart': if (!g.missions.cur) this.toast(`${d.info.name} at ${d.where}! ${d.info.blurb}`, d.info.color); break;
      case 'eventEnd': {
        const place = d.row?.fin ? ['1st', '2nd', '3rd'][d.row.fin - 1] || `${d.row.fin}th` : '';
        const title = d.kind === KIND.RACE ? (d.row?.fin === 1 ? 'You won!' : place ? `${place} place` : 'Race over') : d.won ? (d.kind === KIND.CHASE ? 'Truck stopped!' : 'Mangoes saved!') : 'Time’s up';
        this.banner(title, d.info.name + (d.winner && !d.winner.me ? ` · top driver: ${d.winner.name}` : ''), d.pay ? '+' + rupees(d.pay) : '', d.pay ? 'start' : 'fail', 3.5, d.pay ? d.info.color : undefined);
        break;
      }
      case 'fare': if (d.stage === 2) this.toast(`Fare collected: ${rupees(d.pay)}. Shabash!`, '#8dffa8'); if (d.stage === 0) this.toast('A passenger is waving nearby. Follow the blue marker.', '#4fc3ff'); this.routeT = 0; break;
      case 'checkpoint': case 'mango': this.routeT = 0; break;
      case 'shout': if (d.delay) (this.later ||= []).push({ t: d.delay, d }); else this.feed(d.name, d.text, d.color); break;
      case 'shared': if (d.on) this.toast('Shared street events are on. Team up or race the other drivers!', '#6fd8ff'); break;
      case 'peerJoin': this.feed(d.name, 'hit the streets', '#6fd8ff'); break;
      case 'peerLeave': this.feed(d.name, 'left town', '#aaa'); break;
      case 'roadblock': this.toast('Police barricade ahead! Find the gap or smash through.', '#5c9dff'); break;
      case 'heli': this.toast('That’s a police helicopter. This is serious now.', '#ff5252'); break;
    }
  }

  // ------------------------------------------------------------ per frame
  update(g, view, dt) {
    const I = this.ids, p = g.player, M = g.missions, S = g.street;
    for (const k in this.timers) if (this.timers[k] > 0 && (this.timers[k] -= dt) <= 0) { const [id, c] = k.split(':'); I[id].classList.remove(c); }
    for (const id of ['toasts', 'feed']) for (const c of [...I[id].children]) { c.life -= dt; if (c.life < 0.4) c.style.opacity = 0; if (c.life <= 0) c.remove(); }
    if (this.later?.length) { for (const l of this.later) if ((l.t -= dt) <= 0) this.feed(l.d.name, l.d.text, l.d.color); this.later = this.later.filter((l) => l.t > 0); }
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0.5) { if (!I.banner.classList.contains('out')) I.banner.classList.add('out'); if (this.bannerT <= 0) I.banner.hidden = true; }
    // dialogue queue
    this.subT -= dt;
    if (this.subT <= 0 || (this.subs.length > 2 && this.subT < 1)) {
      const n = this.subs.shift();
      if (n) { this.setSub('sub', n.name, n.text, n.color); this.subT = clamp(1.6 + n.text.length * 0.052, 2.6, 6.5); }
      else if (I.sub.firstChild) this.setSub('sub');
    }
    if (this.radioT > 0 && ((this.radioT -= dt) <= 0 || (!p.car && !p.ride))) { this.radioT = 0; this.setSub('radioSub'); }

    // money rolls up
    const cash = g.save.cash;
    if (this.shown !== cash) { const d = cash - this.shown; this.shown = Math.abs(d) < 2 ? cash : this.shown + d * Math.min(1, dt * 7) + Math.sign(d); if (Math.sign(cash - this.shown) !== Math.sign(d)) this.shown = cash; }
    this.text('cash', rupees(this.shown));

    // heat
    const pol = g.police;
    if (this.c.stars !== pol.stars) { this.c.stars = pol.stars; [...I.stars.children].forEach((s, i) => s.classList.toggle('on', i < pol.stars)); I.stars.setAttribute('aria-label', `Wanted level ${pol.stars} of 5`); }
    this.cls('stars', 'idle', !pol.stars); this.cls('stars', 'evade', !!pol.stars && !pol.seen); this.cls('mapBtn', 'hot', !!pol.stars && pol.seen);
    this.text('heatNote', !pol.stars ? '' : pol.seen ? (g.hidden ? 'Hiding…' : 'Police on your tail!') : `Losing them… ${Math.round(pol.evadeLeft * 100)}%`);
    this.show('bust', pol.bust > 0.05); if (pol.bust > 0.05) this.bar('bustBar', pol.bust);

    // gauges
    this.bar('hpBar', p.hp / T.footMaxHp); this.bar('hpLag', p.hp / T.footMaxHp); this.bar('boostBar', g.boost);
    const c = p.car;
    if (c) { const f = c.hp / c.spec.hp; this.bar('carBar', f); const low = f < 0.35; if (this.c.low !== low) { this.c.low = low; I.carBar.parentNode.parentNode.classList.toggle('low', low); } }
    if (this.c.inCar !== !!c) { this.c.inCar = !!c; I.carBar.parentNode.parentNode.style.display = c ? '' : 'none'; }
    this.show('speedo', !!c);
    if (c) { this.text('speed', String(Math.round(Math.abs(c.v) * 3.6))); this.text('carName', c.gold ? 'Golden Auto' : c.spec.name); this.cls('speedo', 'boost', !!c.boost); }

    // style chain
    const st = g.style;
    if (this.styleHold > 0) { this.styleHold -= dt; if (this.styleHold <= 0) I.style.className = ''; }
    else if (st.t > 0 && st.pts >= 10) {
      if (!I.style.classList.contains('show')) I.style.className = 'show';
      this.text('styleLabel', st.label);
      const key = `${Math.floor(st.pts)}|${st.combo}`;
      if (this.c.sp !== key) { this.c.sp = key; I.stylePts.replaceChildren(Math.floor(st.pts).toLocaleString('en-IN'), el('em', { text: st.combo > 1 ? `×${(1 + (st.combo - 1) * 0.25).toFixed(2).replace(/\.?0+$/, '')}` : '' })); }
      this.bar('styleBar', st.t / T.comboWindowSec);
    } else if (I.style.classList.contains('show')) I.style.className = '';

    // slower refresh for text-heavy widgets
    this.slow -= dt;
    if (this.slow <= 0) { this.slow = 0.1; this.slowUpdate(g); }
    this.markers = M.markers().concat(S.markers());
    if (g.waypoint) { if (dist(g.waypoint, p) < 14) { g.waypoint = null; this.toast('You have arrived.'); } else this.markers.push({ ...g.waypoint, kind: 'zone', r: 5, color: '#e040fb', wp: true }); }

    // route
    let goal = this.markers.find((m) => m.gps && !m.ev) || this.markers.find((m) => m.wp) || this.markers.find((m) => m.gps);
    if (!goal && !M.cur && !M.fare && this.s.guide !== false) { let bd = 1e9; for (const m of this.markers) if (m.kind === 'giver') { const d = dist(m, p) - (m.i === this.track ? 1e4 : 0); if (d < bd) { bd = d; goal = m; } } }
    this.goal = goal;
    this.routeT -= dt;
    if (!goal) this.path = null;
    else if (this.routeT <= 0 || this.goalRef !== (goal.kind + (goal.i ?? ''))) { this.routeT = goal.chase ? 0.5 : 0.8; this.goalRef = goal.kind + (goal.i ?? ''); this.path = dist(goal, p) < 25 ? [{ x: goal.x, z: goal.z }] : route(p.x, p.z, goal.x, goal.z); }
    else if (this.path && goal.chase) { const l = this.path[this.path.length - 1]; l.x = goal.x; l.z = goal.z; }
    view.markers = this.markers; view.path = this.path; view.pathColor = goal?.color;
    this.mapT = (this.mapT || 0) - dt;
    if (this.mapT <= 0) { this.map.drawMini(g, view.heading, this.markers.filter((m) => !m.wp), this.path, goal?.color, 1 / 30); this.mapT = 1 / 30 - 0.001; }
    this.drawMarker(g, view, goal);
    this.drawTags(g, view);
  }

  slowUpdate(g) {
    const I = this.ids, M = g.missions, p = g.player, S = g.street;
    // objective
    let title = M.title, text = M.text, col = M.cur ? CAST[M.cur.m.giver].color : '#4fc3ff';
    this.cls('objective', 'free', !title && !g.police.stars);
    if (!title) {
      const av = M.available();
      if (g.police.stars) { title = 'Wanted'; text = g.police.seen ? 'Break line of sight, slip into the back lanes, or reach a garage (G)' : 'Stay out of sight until the stars fade'; col = '#ff5252'; }
      else if (av.length) { const i = av.includes(this.track) ? this.track : this.goal?.kind === 'giver' ? this.goal.i : av[0]; title = 'Next job: ' + STORY[i].title; text = `Meet ${CAST[STORY[i].giver].name}. ${STORY[i].blurb}`; col = CAST[STORY[i].giver].color; }
      else { title = 'Free roam'; text = 'Run fares, chase street events, hunt kites and stunt jumps.'; col = '#ffd21f'; }
    }
    this.text('objTitle', title); this.text('objText', text);
    if (this.c.ocol !== col) { this.c.ocol = col; I.objective.style.setProperty('--c', col); }
    const ms = M.meters(), key = JSON.stringify(ms.map((m) => [m.label, m.value, m.frac !== undefined && Math.round(m.frac * 50), m.warn]));
    if (key !== this.c.meters) {
      this.c.meters = key;
      I.meters.replaceChildren(...ms.map((m) => el('div', { class: `meter${m.bad ? ' bad' : ''}${m.warn ? ' warn' : ''}` }, el('span', { text: m.label }), m.value !== undefined ? el('b', { text: m.value }) : null, m.frac !== undefined ? el('div', { class: 'bar' }, el('i', { style: `transform:scaleX(${clamp(m.frac, 0, 1)})` })) : null)));
    }
    // context prompt + touch buttons
    const ctx = g.context(); this.ctx = ctx;
    const car = !p.car && !p.ride ? g.nearestCar() : null, peer = !p.car && !p.ride ? g.rideChoice(car) : null;
    let label = ctx?.label, k = 'E', minor = !!ctx?.minor;
    // the ever-present fare offer only shows while cruising slowly
    if (minor && p.car && Math.abs(p.car.v) > 9) label = null;
    if ((!ctx || minor) && (car || peer)) { label = peer ? `Ride with ${peer.name}` : `${car.driver ? 'Borrow' : 'Drive'} ${car.gold ? 'Golden Auto' : car.spec.name}`; k = 'F'; minor = false; }
    this.promptAct = k === 'F' ? 'enter' : 'use';
    this.show('prompt', !!label); this.cls('subs', 'lift', !!label);
    if (label && this.c.prompt !== label + k) { this.c.prompt = label + k; I.prompt.children[0].textContent = this.pad ? (k === 'F' ? 'Y' : '▲') : k; I.prompt.children[1].textContent = label; }
    this.cls('prompt', 'minor', minor);
    if (document.body.classList.contains('touch')) {
      this.show('tUse', !!ctx); if (ctx) { const s = I.tUse.lastChild; if (s.textContent !== ctx.short) s.textContent = ctx.short; this.cls('tUse', 'minor', !!ctx.minor); }
      this.show('tEnter', !!(p.car || p.ride || car || peer));
      const lab = p.car || p.ride ? 'Exit' : peer ? 'Ride' : 'Drive'; if (I.tEnter.lastChild.textContent !== lab) I.tEnter.lastChild.textContent = lab;
    }
    // street event card
    const w = S.w, on = !S.suspended && w.start > 0 && w.phase !== PHASE.DONE && !w.idle;
    this.show('event', on);
    if (on) {
      const info = EVENT_INFO[w.kind], live = w.phase === PHASE.LIVE, row = S.myRow();
      this.text('evName', info.name); this.text('evTime', clock(Math.ceil(S.timeLeft())));
      this.cls('event', 'waiting', !live);
      if (this.c.evc !== info.color) { this.c.evc = info.color; I.event.style.setProperty('--c', info.color); }
      let t, f = 0;
      if (!live) t = `Starting soon · ${LOOPS[w.loop].name}`;
      else if (w.kind === KIND.MANGO) { t = `${w.prog}/${w.goal} mangoes rescued${w.won ? ' · goal met!' : ''}`; f = w.prog / w.goal; }
      else if (w.kind === KIND.CHASE) { t = row ? 'Keep ramming that truck!' : info.blurb; f = 1 - w.prog / w.goal; }
      else { t = !row ? `Drive to the start gate · ${LOOPS[w.loop].name}` : row.fin ? `Finished #${row.fin}!` : `Gate ${row.pts}/${EV.gates}`; f = row ? row.pts / EV.gates : 0; }
      this.text('evText', t); this.bar('evBar', f);
      this.show('evGo', !row && !S.joined);
      this.cls('evGo', 'on', !!S.track);
      const go = S.track ? 'Route on · cancel' : 'Route me there';
      if (this.c.go !== go) { this.c.go = go; I.evGo.lastChild.textContent = go; }
      const rows = live ? S.standings().slice(0, 5) : [];
      const bk = rows.map((r) => r.id + ':' + r.pts + ':' + r.fin).join() + w.kind;
      if (bk !== this.c.board) { this.c.board = bk; I.evBoard.replaceChildren(...rows.map((r, i) => el('li', { class: r.me ? 'me' : '' }, el('span', { text: `${i + 1}. ${r.name}` }), el('span', { text: w.kind === KIND.RACE ? (r.fin ? 'Done' : `${r.pts}/${EV.gates}`) : String(r.pts) })))); }
    }
  }

  drawMarker(g, view, goal) {
    const e = this.ids.marker;
    const d = goal ? dist(goal, g.player) : 0;
    const on = !!goal && d > 18 && !g.player.down;
    this.cls('marker', 'show', on); if (!on) return;
    const W = view.r.w, H = view.r.h, q = view.project(goal.x, (goal.y || 4) + 3, goal.z, this.pt);
    let x = q.x, y = q.y; const m = 46;
    const edge = q.behind || x < m || x > W - m || y < m || y > H - m;
    if (edge) {
      // park on an ellipse around the screen centre, pointing the way
      const rel = Math.atan2(goal.x - g.player.x, goal.z - g.player.z) - view.heading;
      const a = Math.atan2(-Math.cos(rel), -Math.sin(rel));
      const tall = H > W;
      x = W / 2 + Math.cos(a) * (W / 2 - m) * (tall ? 0.85 : 0.62); y = H * (tall ? 0.52 : 0.46) + Math.sin(a) * (H / 2 - m) * (tall ? 0.12 : 0.5);
      e.firstChild.style.transform = `rotate(${a + Math.PI * 0.75}rad)`;
    } else if (this.c['marker.edge']) e.firstChild.style.transform = '';
    this.cls('marker', 'edge', edge);
    if (this.c.mc !== goal.color) { this.c.mc = goal.color; e.style.setProperty('--c', goal.color); }
    e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    const t = d > 950 ? (d / 1000).toFixed(1) + ' km' : Math.round(d / 5) * 5 + ' m';
    if (this.c.md !== t) { this.c.md = t; e.lastChild.textContent = t; }
  }

  drawTags(g, view) {
    const seen = new Set();
    for (const o of g.street.others()) {
      const d = dist(o, g.player);
      if (d > (o.bot ? 90 : 260) || (o.ride && o.ride === g.street.seat)) continue;
      const q = view.project(o.x, (o.y || 0) + (o.ride ? 4.2 : o.type ? 3 : 2.4), o.z, this.pt);
      if (!q.vis) continue;
      seen.add(o.id);
      let t = this.tags.get(o.id);
      if (!t) { t = el('div', { class: 'tagp', style: `--c:${css(o.color)}` }, el('em', { hidden: '' }), el('span')); this.ids.tags.append(t); this.tags.set(o.id, t); }
      const label = o.name + (o.heat ? ' ' + '★'.repeat(o.heat) : '') + (o.f & 64 ? ' · on a job' : '');
      if (t.l !== label) { t.l = label; t.lastChild.textContent = label; }
      const sh = o.shoutT > 0 ? o.shout : '';
      if (t.s !== sh) { t.s = sh; t.firstChild.textContent = sh; t.firstChild.hidden = !sh; }
      t.style.transform = `translate(${q.x.toFixed(0)}px,${q.y.toFixed(0)}px) translate(-50%,-100%)`;
    }
    for (const [id, t] of this.tags) if (!seen.has(id)) { t.remove(); this.tags.delete(id); }
    // comic honks over impatient drivers
    const hs = this.s.captions ? view.honkers || [] : [];
    let n = 0;
    for (const c of hs) {
      if (n >= 4) break;
      if (c.id % 2) continue;
      const q = view.project(c.x, c.spec.hgt + 0.7, c.z, this.pt); if (!q.vis) continue;
      let e = this.honkEls[n]; if (!e) { e = this.honkEls[n] = el('div', { class: 'honk' }); this.ids.tags.append(e); }
      const w = c.spec.heavy ? 'PAAAM!' : c.spec.key === 'cart' ? 'tring!' : HONKS[c.id % HONKS.length];
      if (e.w !== w) { e.w = w; e.textContent = w; }
      e.style.display = ''; e.style.transform = `translate(${q.x.toFixed(0)}px,${q.y.toFixed(0)}px) translate(-50%,-50%) rotate(${(c.id % 5 - 2) * 5}deg)`;
      n++;
    }
    for (; n < this.honkEls.length; n++) this.honkEls[n].style.display = 'none';
  }
}
