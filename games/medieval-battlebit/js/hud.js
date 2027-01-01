// Heads-up display: DOM panels plus a 2D canvas for markers in the world.
import { T } from '../core/tuning.js';
import { CLASSES, WEAPONS, VEHICLES, TEAMS, SQUADS, SCORE_TEXT } from '../core/data.js';
import { POINTS, BASES, ground, getMap, BRIDGES } from '../core/map.js';
import { DEAD, ALIVE, DOWN, ACT } from '../core/sim.js';
import { GROUND } from './gfx/level.js';
import { clamp, wrap, damp } from '../core/util.js';
import { icon } from './icons.js';
import { keyName } from './input.js';

const $ = id => document.getElementById(id);
export const US = '#4a9bff', THEM = '#ff5446', SQUAD = '#7dffb0', NEUT = '#e6e0d2';
const MULTI = ['', '', 'Double kill', 'Triple kill', 'Rampage', 'Unstoppable', 'Legend of the Wend'];

export function mapImage(g) {
  const c = document.createElement('canvas'); c.width = g.W; c.height = g.H;
  const x = c.getContext('2d'), im = x.createImageData(g.W, g.H); im.data.set(g.px); x.putImageData(im, 0, 0);
  const o = document.createElement('canvas'); o.width = 800; o.height = 600; const d = o.getContext('2d'), k = 800 / GROUND.w;
  d.drawImage(c, 0, 0, 800, 600);
  d.fillStyle = 'rgba(30,25,20,.18)'; d.fillRect(0, 0, 800, 600);
  const X = v => (v - GROUND.x0) * k, Z = v => (v - GROUND.z0) * k;
  // water
  d.fillStyle = '#4f86b8';
  for (let j = 0; j < 150; j++) for (let i = 60; i < 140; i++) { const wx = GROUND.x0 + i * 2 + 1, wz = GROUND.z0 + j * 2 + 1; if (Math.abs(wx) < 70 && ground(wx, wz) < 0) d.fillRect(X(wx - 1), Z(wz - 1), 4.5, 4.5); }
  const m = getMap();
  d.fillStyle = 'rgba(30,60,25,.55)'; for (const t of m.trees) { d.beginPath(); d.arc(X(t.x), Z(t.z), 3 * t.s * k * 0.8, 0, 7); d.fill(); }
  d.fillStyle = '#6d5a48'; for (const b of BRIDGES) d.fillRect(X(b.x - b.len), Z(b.z - b.w), b.len * 2 * k, b.w * 2 * k);
  return o;
}
export const mapXY = (x, z) => [(x - GROUND.x0) / GROUND.w, (z - GROUND.z0) / GROUND.h];

function flagShape(d, x, y, r, rel, fill = 1) {
  // rel: 1 ours (circle), -1 theirs (diamond), 0 neutral (square)
  d.beginPath();
  if (rel > 0) d.arc(x, y, r, 0, Math.PI * 2);
  else if (rel < 0) { const q = r * 1.25; d.moveTo(x, y - q); d.lineTo(x + q, y); d.lineTo(x, y + q); d.lineTo(x - q, y); d.closePath(); }
  else d.rect(x - r * 0.85, y - r * 0.85, r * 1.7, r * 1.7);
}

export class Hud {
  constructor(view, input) {
    this.v = view; this.input = input; this.el = {};
    for (const n of document.querySelectorAll('#hud [id]')) this.el[n.id] = n;
    this.root = $('hud'); this.cv = $('marks'); this.d = this.cv.getContext('2d'); this.mm = this.el.minimap.getContext('2d');
    this.img = mapImage(view.groundTex); this.cache = {}; this.pt = [0, 0, 0]; this.scale = 1; this.opts = { hints: true, captions: false };
    this.flags = POINTS.map(p => { const f = document.createElement('div'); f.className = 'flag'; f.innerHTML = `<span>${p.id}</span>`; this.el.flags.append(f); return f; });
    this.vig = $('vignette');
    this.reset();
  }
  reset() {
    for (const k of ['feed', 'toasts', 'plist', 'hurt', 'squad', 'kit']) this.el[k].textContent = '';
    this.el.ptotal.textContent = ''; this.el.medal.textContent = ''; this.cache = {}; this.lag = 1; this.lagT = 0; this.total = 0; this.totalT = 0; this.shownTotal = 0;
    for (const k in this.root.dataset) if (k !== 'online' && k !== 'net') delete this.root.dataset[k];
    this.killT = 0; this.float = null; this.lastF = 1;
    this.timers = []; this.time = 0; this.slow = 0; this.kitFor = ''; this.rows = []; this.seen = new Set(); this.hintT = 0; this.hintQ = []; this.capT = 0; this.dmgNums = []; this.el.hint.hidden = true; this.el.caption.hidden = true; this.marks = new Map();
  }
  resize(w, h) { const r = Math.min(devicePixelRatio || 1, 2); this.w = w; this.h = h; this.r = r; this.cv.width = Math.round(w * r); this.cv.height = Math.round(h * r); }
  set(id, v) { if (this.cache[id] !== v) { this.cache[id] = v; this.el[id].textContent = v; } }
  html(id, v) { if (this.cache[id] !== v) { this.cache[id] = v; this.el[id].innerHTML = v; } }
  show(id, on) { if (this.el[id].hidden === on) this.el[id].hidden = !on; }
  width(id, f) { const v = (clamp(f, 0, 1) * 100).toFixed(1) + '%'; if (this.cache['w' + id] !== v) { this.cache['w' + id] = v; this.el[id].style.width = v; } }
  cls(id, c, on) { const k = id + '.' + c; if (this.cache[k] !== on) { this.cache[k] = on; this.el[id].classList.toggle(c, on); } }
  data(k, v) { v = String(v); if (this.root.dataset[k] !== v) this.root.dataset[k] = v; }
  key(a) { return this.input.device === 'keys' ? `<kbd>${keyName(this.input.keys[a])}</kbd>` : ''; }
  later(t, f) { this.timers.push({ t: this.time + t, f }); }
  restart(el, c) { el.classList.remove(c); void el.offsetWidth; el.classList.add(c); }

  toast(title, sub = '', color, dur = 3) {
    const n = document.createElement('div'); n.className = 'toast'; if (color) n.style.setProperty('--c', color);
    const b = document.createElement('b'); b.textContent = title; n.append(b);
    if (sub) { const s = document.createElement('span'); s.textContent = sub; n.append(s); }
    this.el.toasts.append(n); while (this.el.toasts.children.length > 2) this.el.toasts.firstChild.remove();
    this.later(dur, () => { n.style.opacity = 0; }); this.later(dur + 0.4, () => n.remove());
  }
  medal(t, sub = '') { const m = this.el.medal; m.textContent = t; if (sub) { const s = document.createElement('small'); s.textContent = sub; m.append(s); } this.restart(m, 'go'); }
  hint(id, html, dur = 5) {
    if (!this.opts.hints || this.seen.has(id)) return; this.seen.add(id);
    this.hintQ.push({ html, dur }); if (this.hintQ.length > 2) this.hintQ.shift();
  }
  caption(text, dir) {
    if (!this.opts.captions || !text) return;
    const arrow = dir === null || dir === undefined ? '' : Math.abs(dir) < 0.6 ? '▲ ' : Math.abs(dir) > 2.5 ? '▼ ' : dir > 0 ? '▶ ' : '◀ ';
    this.set('caption', arrow + text); this.show('caption', true); this.capT = 2.2;
  }
  name(g, i) { return i === g.me?.i ? 'You' : g.world.men[i]?.name || ''; }

  handle(g, evs) {
    const me = g.me, w = g.world; if (!me) return;
    for (const e of evs) switch (e.type) {
      case 'hit': case 'vhit': {
        const h = this.el.hitmark; if (!(this.killT > this.time)) { h.classList.toggle('kill', false); h.classList.toggle('head', !!e.head); this.restart(h, 'go'); }
        if (e.type === 'hit') { const last = this.dmgNums.find(n => n.s === e.s && n.t < 0.5); if (last) { last.n += e.dmg; last.t = 0; last.head ||= e.head; } else this.dmgNums.push({ s: e.s, x: e.x, y: e.y + 0.6, z: e.z, n: e.dmg, t: 0, head: e.head }); }
        break;
      }
      case 'hurt': if (e.s === me.i && e.by >= 0 && w.men[e.by]) {
        const by = w.men[e.by], i = document.createElement('i'); i.dataset.a = Math.atan2(-(by.x - g.p.x), -(by.z - g.p.z)); this.el.hurt.append(i);
        while (this.el.hurt.children.length > 6) this.el.hurt.firstChild.remove(); this.later(1.4, () => i.remove());
      } else if (e.by === me.i && WEAPONS[e.w] && (WEAPONS[e.w].kind === 'lob' || WEAPONS[e.w].kind === 'blast') && WEAPONS[e.w].id !== 'flames') { if (!(this.killT > this.time)) { this.el.hitmark.classList.remove('kill', 'head'); this.restart(this.el.hitmark, 'go'); } }
        break;
      case 'kill': {
        const v = w.men[e.s], k = w.men[e.by]; if (!v) break;
        if (e.by === me.i && e.s !== me.i) {
          const h = this.el.hitmark; h.classList.remove('head'); h.classList.add('kill'); this.restart(h, 'go'); this.killT = this.time + 0.4;
          if (e.multi >= 2) this.medal(MULTI[Math.min(6, e.multi)], `${e.multi} in a row`); else if (v.seat) this.medal('Rival felled', v.name); else if (e.f & 1) this.medal('Headshot', v.name);
        }
        if (e.s === me.i) { this.killedBy = k && k !== me ? { name: k.name, cls: CLASSES[k.cls].name, w: WEAPONS[e.w]?.name, hp: Math.ceil(k.hp) } : { name: '', w: WEAPONS[e.w]?.name }; }
        const near = Math.hypot(v.x - g.p.x, v.z - g.p.z) < 70;
        if (e.s === me.i || e.by === me.i || v.seat || k?.seat || (near && this.el.feed.children.length < 4)) this.feed(g, e, k, v);
        break;
      }
      case 'score': if (e.s === me.i) this.points(e); break;
      case 'taken': { const P = POINTS[e.p], us = e.team === me.team; this.toast(us ? `${P.name} taken` : `${P.name} lost`, us ? `Banner ${P.id} flies for ${TEAMS[me.team].name}` : `${TEAMS[e.team].name} holds banner ${P.id}`, us ? US : THEM); break; }
      case 'neutral': if (e.team !== me.team) this.toast(`${POINTS[e.p].name} is falling`, `Defend banner ${POINTS[e.p].id}`, '#f2c14e', 2.5); break;
      case 'order': if (e.q === me.squad) { const who = e.s === me.i ? 'Squad' : this.name(g, e.s); if (e.o < 5) this.toast(`${w.points[e.o].owner === me.team ? 'Defend' : 'Attack'} ${POINTS[e.o].name}`, `${who === 'Squad' ? 'Your squad moves' : who + ' gave the order'} on ${POINTS[e.o].id}. Bonus valor there.`, SQUAD, 2.5); else this.toast(e.o === 5 ? 'Squad, on me' : 'Order lifted', e.o === 5 ? 'Your squad will follow you' : '', SQUAD, 2); } break;
      case 'barrage': if (e.team === me.team) this.toast('Barrage inbound', e.s === me.i ? 'Stand clear and enjoy' : `${this.name(g, e.s)} called the trebuchets`, '#ffb347'); else if (Math.hypot(e.x - g.p.x, e.z - g.p.z) < 40) this.toast('Enemy barrage!', 'Get out of the red ring', THEM); break;
      case 'revive': if (e.s === me.i) this.toast('Back on your feet', `${this.name(g, e.by)} revived you`, SQUAD, 2.2); break;
      case 'parry': if (e.s === me.i) this.medal('Parry!', 'Strike now'); break;
      case 'guardbreak': if (e.s === me.i) this.floatText('Guard broken'); break;
      case 'refuse': if (e.why) this.floatText(e.why); break;
      case 'spotted': this.floatText('Foe marked'); break;
      case 'supplied': if (e.s === me.i && e.got) this.floatText('Resupplied'); break;
      case 'wreck': if (e.by === me.i) this.medal(VEHICLES[w.vehs[e.v].type].id === 'horse' ? 'Unhorsed' : `${VEHICLES[w.vehs[e.v].type].name} destroyed`); break;
      case 'gadget': if (e.s === me.i && CLASSES[e.c].gadget === 'mark') { const n = w.men.filter(s => s.team !== me.team && s.st === ALIVE && Math.hypot(s.x - e.x, s.z - e.z) < T.markRadiusM).length; this.floatText(`${n} ${n === 1 ? 'foe' : 'foes'} revealed`); } break;
    }
  }
  floatText(t) { this.float = { t, at: this.time }; }
  feed(g, e, k, v) {
    const me = g.me, n = document.createElement('div'), side = s => s.i === me.i ? 'me' : s.team === me.team ? 'us' : 'them';
    const add = (tag, text, c) => { const s = document.createElement(tag); s.textContent = text; if (c) s.className = c; n.append(s); };
    if (k && k !== v) add('span', this.name(g, k.i), side(k));
    add('em', `[${WEAPONS[e.w]?.name || '—'}${e.f & 1 ? ' · head' : ''}]`); add('span', this.name(g, v.i), side(v));
    if (e.s === me.i || e.by === me.i) n.className = 'mine';
    this.el.feed.append(n); while (this.el.feed.children.length > 5) this.el.feed.firstChild.remove();
    this.later(5, () => { n.style.opacity = 0; }); this.later(5.5, () => n.remove());
  }
  points(e) {
    if (this.time - this.totalT > 3) { this.total = 0; this.shownTotal = 0; this.el.plist.textContent = ''; }
    this.total += e.pts; this.totalT = this.time;
    const L = this.el.plist, txt = SCORE_TEXT[e.k] || e.k; let row = [...L.children].find(c => c.dataset.k === e.k);
    if (row) { row.dataset.n = +row.dataset.n + e.pts; row.lastChild.textContent = '+' + row.dataset.n; L.prepend(row); }
    else { row = document.createElement('div'); row.dataset.k = e.k; row.dataset.n = e.pts; row.append(txt); const b = document.createElement('b'); b.textContent = '+' + e.pts; row.append(b); L.prepend(row); while (L.children.length > 5) L.lastChild.remove(); }
    this.restart(this.el.ptotal, 'bump');
  }

  // ------------------------------------------------------------ per frame
  update(g, dt) {
    const me = g.me, w = g.world, P = g.p; if (!me) return;
    this.time += dt;
    if (this.timers.length) { const due = this.timers.filter(t => t.t <= this.time); if (due.length) { this.timers = this.timers.filter(t => t.t > this.time); due.forEach(t => t.f()); } }
    const us = me.team, them = 1 - us, alive = P.st === ALIVE, C = P.C;
    // vitals
    const veh = alive && P.veh >= 0 ? w.vehs[P.veh] : null, V = veh && VEHICLES[veh.type];
    const hp = veh && !V.exposed ? veh.hp : me.hp, max = veh && !V.exposed ? V.hp : me.maxHp, f = clamp(hp / max, 0, 1);
    if (f < (this.lastF ?? 1) - 0.001) this.lagT = T.hpLagDelayS; this.lastF = f;
    if (f > this.lag) this.lag = f; else if ((this.lagT -= dt) < 0) this.lag = Math.max(f, this.lag - T.hpLagPerS * dt);
    this.set('hpnum', String(Math.ceil(hp))); this.width('hpfill', f); this.width('hplag', this.lag); this.width('stamfill', P.stamina / T.staminaMax); this.cls('vitals', 'low', f < 0.35);
    const hurt = Math.max(this.v.hurtA * 0.7 * Math.max(0.35, this.v.opts.flash), alive ? clamp(1 - me.hp / me.maxHp / 0.4, 0, 1) * 0.6 : P.st === DOWN ? 0.6 : 0);
    const hv = hurt.toFixed(2); if (hv !== this.cache.hv) { this.cache.hv = hv; this.vig.style.setProperty('--hurt', hv); }
    for (const i of this.el.hurt.children) i.style.transform = `rotate(${-wrap(+i.dataset.a - P.yaw)}rad)`;

    // score popups
    if (this.total) {
      if (this.time - this.totalT > 3) { this.total = 0; this.set('ptotal', ''); this.el.plist.textContent = ''; }
      else { this.shownTotal += (this.total - this.shownTotal) * damp(14, dt); if (this.total - this.shownTotal < 1) this.shownTotal = this.total; this.set('ptotal', String(Math.round(this.shownTotal))); }
    }

    // crosshair, prompt, channel
    const W = P.W; this.show('cross', alive && !w.over && V?.id !== 'mangonel'); this.show('right', alive); this.show('left', P.st !== DEAD);
    if (alive) {
      const melee = !veh && W.kind === 'melee';
      let gap = 5 + (W.spreadDeg || 0) * 5 * (1 - P.ads * 0.6) + Math.min(8, Math.hypot(P.vx, P.vz)) * 0.8 + this.v.vm.kick * 8 + (W.drawS ? (1 - P.draw) * 14 : 0);
      const cr = this.el.cross; this.cls('cross', 'melee', melee || (V?.id === 'horse')); this.cls('cross', 'dot', !veh && !melee && P.ads > 0.6 && !W.auto);
      const gs = gap.toFixed(0) + 'px'; if (this.cache.gs !== gs) { this.cache.gs = gs; cr.style.setProperty('--g', gs); }
      if ((this.aimT = (this.aimT || 0) - dt) <= 0) { this.aimT = 0.1; this.cls('cross', 'reach', melee && !!P.pickTarget(W.arcDeg, W.reachM + 1.5)); this.cls('cross', 'foe', !melee && !veh && !!P.pickTarget(1.6, 120)); }
    }
    let ring = -1, rt = '';
    if (alive && P.chan) { ring = P.chan.t / P.chan.dur; rt = P.chan.kind === 'revive' ? 'Reviving ' + this.name(g, P.chan.i) : 'Bandaging'; }
    else if (alive && !veh && P.reloadT > 0 && P.reloadDur > 0.6) { ring = 1 - P.reloadT / P.reloadDur; rt = 'Reloading'; }
    else if (veh && !V.air && V.id !== 'horse' && P.fireCd > 0) { ring = 1 - P.fireCd / WEAPONS[V.w[0]].gapS; rt = ''; }
    this.show('ring', ring >= 0); if (ring >= 0) { this.el.ringfill.style.strokeDashoffset = (119.4 * (1 - clamp(ring, 0, 1))).toFixed(1); this.set('ringtext', rt); }
    let pr = '';
    if (alive && !P.chan && P.ctx) {
      if (P.ctx.kind === 'revive') pr = `${this.key('use')}Hold to revive ${esc(this.name(g, P.ctx.i))}`;
      else if (P.ctx.kind === 'veh') { const t = VEHICLES[w.vehs[P.ctx.i].type]; pr = `${this.key('use')}${t.id === 'horse' ? 'Mount' : t.air ? 'Fly' : 'Crew'} the ${t.name.toLowerCase()}`; }
    }
    if (!pr && this.float && this.time - this.float.at < 1.8) pr = esc(this.float.t);
    this.show('prompt', !!pr && alive); if (pr) this.html('prompt', pr);
    this.floatNow = this.float && this.time - this.float.at < 1.8 ? this.float.t : '';

    // arms
    if (alive) {
      if (veh) {
        const W1 = WEAPONS[V.w[0]];
        this.set('wname', V.name); this.html('walt', `${this.key('use')}Dismount`);
        this.set('mag', V.id === 'horse' ? String(Math.round(Math.abs(P.v.speed) * 3.6)) : P.fireCd > 0 && !W1.auto ? P.fireCd.toFixed(1) : '∞'); this.set('res', V.id === 'horse' ? 'km/h' : W1.name);
        this.cls('ammo', 'low', false);
      } else {
        const a = P.ammo[P.slot], SW = WEAPONS[C.w[P.slot]];
        this.set('wname', W.name); this.html('walt', `${this.key('swap')}${WEAPONS[C.w[1 - P.slot]].name}`);
        if (SW.kind === 'melee') { this.set('mag', ''); this.set('res', ''); this.cls('ammo', 'low', false); }
        else { this.set('mag', String(a.mag)); this.set('res', SW.reloadS ? '/ ' + a.res : ''); this.cls('ammo', 'low', a.mag + a.res <= Math.max(1, (SW.mag + SW.reserve) * 0.15)); }
      }
    }
    // downed
    this.show('downed', P.st === DOWN);
    if (P.st === DOWN) {
      const k = this.killedBy; this.html('dby', k ? (k.name ? `Struck down by <b>${esc(k.name)}</b> · ${esc(k.w || '')}` : esc(k.w || '')) : '');
      let helper = null, hd = 40; for (const s of w.men) if (s !== me && s.team === us && s.st === ALIVE && s.veh < 0) { const d = Math.hypot(s.x - P.x, s.z - P.z) * (s.cls === 1 ? 0.6 : 1); if (d < hd) { hd = d; helper = s; } }
      this.set('dhelp', me.revBy >= 0 ? 'Help is on the way!' : helper ? `${helper.name} (${CLASSES[helper.cls].name}) is ${Math.round(Math.hypot(helper.x - P.x, helper.z - P.z))} m away` : 'No allies nearby');
      this.width('dfill', me.downT / T.downS);
    }

    // slow panels at 10 Hz
    if ((this.slow -= dt) <= 0) { this.slow = 0.1; this.panels(g, veh, V); }
    // hints & captions
    if (this.hintT > 0) { this.hintT -= dt; if (this.hintT <= 0) this.show('hint', false); }
    else if (this.hintQ.length && alive) { const h = this.hintQ.shift(); this.el.hint.innerHTML = h.html; this.show('hint', true); this.hintT = h.dur; }
    if (this.capT > 0 && (this.capT -= dt) <= 0) this.show('caption', false);
    this.drawMarks(g, dt);
    if ((this.mmT = (this.mmT || 0) - dt) <= 0) { this.mmT = 0.05; this.drawMinimap(g); }
  }

  panels(g, veh, V) {
    const me = g.me, w = g.world, P = g.p, us = me.team, C = P.C, q = g.squad;
    const tk = [Math.ceil(w.tickets[us]), Math.ceil(w.tickets[1 - us])];
    this.set('tk-us', String(tk[0])); this.set('tk-them', String(tk[1])); this.width('tkb-us', tk[0] / w.startTickets); this.width('tkb-them', tk[1] / w.startTickets);
    const left = Math.max(0, (w.limitS || T.matchLimitS) - w.t); this.set('clock', `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`);
    let owned = 0, inside = -1;
    w.points.forEach((p, i) => {
      const f = this.flags[i], rel = p.owner < 0 ? 0 : p.owner === us ? 1 : -1; owned += rel;
      const cn = 'flag' + (rel > 0 ? ' own' : rel < 0 ? ' foe' : '') + (p.fight ? ' fight' : '') + (q.order === i ? ' ord' : '');
      if (f.className !== cn) f.className = cn;
      const lean = (us ? p.cap : -p.cap); f.style.setProperty('--f', (Math.abs(p.cap) * 100).toFixed(0) + '%'); f.style.setProperty('--c', Math.abs(lean) < 0.02 ? NEUT : lean > 0 ? US : THEM);
      if (P.st === ALIVE && Math.hypot(POINTS[i].x - P.x, POINTS[i].z - P.z) < POINTS[i].r) inside = i;
    });
    this.el['tk-us'].parentNode.classList.toggle('bleed', owned < 0); this.el['tk-them'].parentNode.classList.toggle('bleed', owned > 0);
    this.show('capture', inside >= 0);
    if (inside >= 0) {
      const p = w.points[inside], lean = us ? p.cap : -p.cap, fill = this.el['cap-fill'], adv = p.n[us] - p.n[1 - us];
      this.set('cap-name', `${POINTS[inside].id} · ${POINTS[inside].name}`);
      fill.style.width = Math.abs(lean) * 50 + '%'; fill.style.left = lean > 0 ? '50%' : 50 + lean * 50 + '%'; fill.style.background = lean > 0 ? US : THEM;
      this.set('cap-state', p.fight ? `Contested · ${p.n[us]} v ${p.n[1 - us]}` : lean >= 1 ? 'Held' : adv > 0 ? (lean < 0 ? 'Lowering their banner' : 'Raising our banner') : 'Losing ground');
      this.cls('cap-state', 'fight', p.fight);
    }
    // squad
    this.set('squadname', `${SQUADS[q.i % SQUADS.length]} squad`);
    this.set('squadorder', q.order < 5 ? `${w.points[q.order].owner === us ? 'Hold' : 'Take'} ${POINTS[q.order].id}` : q.order === 5 ? 'Following' : `→ ${POINTS[q.goal]?.id || ''}`);
    const mates = q.men.filter(s => s !== me);
    if (this.rows.length !== mates.length || this.rowKey !== mates.map(s => s.i + s.name + s.cls).join()) {
      this.rowKey = mates.map(s => s.i + s.name + s.cls).join(); this.el.squad.textContent = '';
      this.rows = mates.map(s => { const li = document.createElement('li'); li.innerHTML = icon(CLASSES[s.cls].id) + '<span></span><u></u>'; li.children[1].textContent = s.name; this.el.squad.append(li); return li; });
    }
    mates.forEach((s, i) => { const li = this.rows[i], cn = (s.seat ? 'human ' : '') + (s.st === DEAD ? 'dead' : s.st === DOWN ? 'down' : ''); if (li.className !== cn) li.className = cn; li.lastChild.style.width = (s.st === ALIVE ? s.hp / s.maxHp * 100 : 0) + '%'; });
    const rdy = q.renown >= T.renownMax; this.cls('renown', 'ready', rdy); this.width('renownfill', q.renown / T.renownMax);
    this.set('renowntext', rdy ? 'Barrage ready' : `Barrage ${Math.floor(q.renown / T.renownMax * 100)}%`);
    if (rdy) this.hint('barrage', `${this.key('barrage')}Your squad earned a trebuchet barrage. Aim at the enemy and call it in.`);

    // kit
    const kitKey = veh ? 'v' + veh.type + this.input.device : C.id + this.input.device + this.input.keys.gadget;
    if (kitKey !== this.kitFor) {
      this.kitFor = kitKey;
      const slot = (k, ic, label) => `<div class="slot"><u></u>${this.key(k)}${icon(ic)}<span>${label}</span><b></b></div>`;
      if (veh) this.el.kit.innerHTML = V.id === 'horse' ? slot('fire', 'sword', 'Lance') + slot('aim', 'charge', 'Spur') + slot('order', 'order', 'Order') : V.air ? slot('fire', 'bow', 'Bolts') + slot('aim', 'firepot', 'Firebomb') + slot('jump', 'jump', 'Climb') : slot('fire', 'barrage', V.id === 'ram' ? 'Ballista' : WEAPONS[V.w[0]].name) + slot('aim', 'aim', 'Zoom') + slot('order', 'order', 'Order');
      else this.el.kit.innerHTML = slot('gadget', C.gadget, C.gadgetName) + slot('throw', C.thrown, WEAPONS[C.tw].name) + slot('bandage', 'bandage', 'Bandage');
    }
    const S = this.el.kit.children, fillK = (i, cd, n) => { const s = S[i]; if (!s) return; s.firstChild.style.height = (clamp(cd, 0, 1) * 100).toFixed(0) + '%'; s.classList.toggle('cd', cd > 0 || n === 0); const t = n === undefined ? '' : String(n); if (s.lastChild.textContent !== t) s.lastChild.textContent = t; };
    if (veh) { fillK(0, P.fireCd / (WEAPONS[V.w[0]].gapS || 0.7)); fillK(1, V.air ? P.fire2Cd / 1.8 : V.id === 'horse' ? P.fire2Cd / 6 : 0); fillK(2, 0); }
    else { fillK(0, P.gadCd / C.gadgetS, P.gadCd > 0 ? Math.ceil(P.gadCd) : undefined); fillK(1, 0, P.throws); fillK(2, 0, P.bandages); }
    // status chips
    let st = '';
    if (P.st === ALIVE) {
      if (me.bleed) { st += '<span class="s-bad">✚ Bleeding</span>'; this.hint('bleed', `${this.key('bandage')}You are bleeding. Use a bandage to patch yourself up.`); }
      if (me.shieldT > 0) st += '<span class="s-good">◈ Spawn shield</span>';
      if (w.gads.some(o => o.k === 0 && o.team === us && Math.hypot(o.x - P.x, o.z - P.z) < T.satchelRadiusM)) st += '<span class="s-good">✚ Healing</span>';
      if (w.gads.some(o => o.k === 1 && o.team === us && Math.hypot(o.x - P.x, o.z - P.z) < T.supplyRadiusM)) st += '<span class="s-gold">▣ Resupply</span>';
      if (P.guard) st += '<span class="s-gold">⛨ Guarding</span>';
      if (me.markT > 0) st += '<span class="s-bad">◉ Spotted</span>';
    }
    this.html('status', st);
    // machine-readable state for tests and tools
    const tot = g.totals();
    this.data('state', ['dead', 'alive', 'down'][P.st] ); this.data('hp', Math.ceil(me.hp)); this.data('maxhp', me.maxHp); this.data('score', tot.score); this.data('kills', tot.k);
    this.data('us', tk[0]); this.data('them', tk[1]); this.data('max', w.startTickets); this.data('cls', C.id); this.data('veh', V ? V.id : ''); this.data('x', P.x.toFixed(1)); this.data('z', P.z.toFixed(1));
    this.data('men', w.men.length); this.data('owned', w.points.filter(p => p.owner === us).length); this.data('throws', P.throws); this.data('mates', mates.length); this.data('swings', P.stats.swings + P.stats.shots);
    this.data('humans', w.men.filter(s => s.seat).length);
  }

  // ------------------------------------------------------------ world markers
  drawMarks(g, dt) {
    const d = this.d, R = this.v.R, w = g.world, me = g.me, P = g.p, pt = this.pt, S = this.scale * (this.w < 700 ? 0.85 : 1), cam = this.v.cam;
    d.setTransform(this.r, 0, 0, this.r, 0, 0); d.clearRect(0, 0, this.w, this.h);
    if (this.noMarks) return;
    d.textAlign = 'center'; d.textBaseline = 'middle'; d.lineJoin = 'round';
    const text = (t, x, y, size, col = '#fff', wt = 800) => { d.font = `${wt} ${Math.round(size * S)}px Cond, sans-serif`; d.lineWidth = 3; d.strokeStyle = 'rgba(0,0,0,.75)'; d.strokeText(t, x, y); d.fillStyle = col; d.fillText(t, x, y); };
    const cx = this.w / 2, cy = this.h / 2;
    // soldiers
    for (const s of w.men) {
      if (s === me || s.st === DEAD) continue;
      const ally = s.team === me.team, mate = s.squad === me.squad, dist = Math.hypot(s.x - cam.x, s.z - cam.z);
      const inV = s.veh >= 0 ? VEHICLES[w.vehs[s.veh].type] : null;
      if (ally) { if (s.st === DOWN ? dist > (P.cls === 1 || s.seat ? 70 : 28) : !(mate || s.seat || dist < 45)) continue; }
      else if (s.st !== ALIVE) continue;
      else if (!(s.markT > 0) && dist > 60) continue;
      R.project(s.x, s.y + (s.st === DOWN ? 1.1 : inV ? inV.height + 1.2 : 2.35), s.z, pt);
      if (pt[2] < 0 || pt[0] < -20 || pt[0] > this.w + 20 || pt[1] < -20 || pt[1] > this.h + 20) continue;
      const [x, y] = pt;
      if (ally) {
        if (s.st === DOWN) { const r = 9 * S; d.fillStyle = 'rgba(20,90,50,.85)'; d.beginPath(); d.arc(x, y, r, 0, 7); d.fill(); d.strokeStyle = SQUAD; d.lineWidth = 2; d.stroke(); d.fillStyle = '#fff'; d.fillRect(x - r * 0.55, y - r * 0.18, r * 1.1, r * 0.36); d.fillRect(x - r * 0.18, y - r * 0.55, r * 0.36, r * 1.1); if (s.seat || dist < 15) text(`${Math.round(dist)}m`, x, y + r + 8, 12, SQUAD); continue; }
        const r = (mate || s.seat ? 5 : 3.5) * S; d.globalAlpha = mate || s.seat ? 0.95 : 0.6; d.fillStyle = mate ? SQUAD : US; d.strokeStyle = 'rgba(0,0,0,.6)'; d.lineWidth = 1.5;
        d.beginPath(); d.arc(x, y, r, 0, 7); d.fill(); d.stroke(); d.globalAlpha = 1;
        if (s.seat || (mate && dist < 25 && Math.hypot(x - cx, y - cy) < 160)) text(s.name, x, y - 12 * S, s.seat ? 15 : 13, s.seat ? '#ffe09a' : SQUAD);
      } else {
        let vis = s.markT > 0;
        const central = Math.hypot(x - cx, y - cy) < 130 * S + 2000 / (dist + 10);
        if (!vis) {
          if (!central && !(s.seat && dist < 50)) continue;
          let m = this.marks.get(s.i); if (!m || this.time - m.t > 0.25) { m = { t: this.time + Math.random() * 0.1, v: w.world.sees(cam.x, cam.y, cam.z, s.x, s.y + 1.5, s.z, me.team) }; this.marks.set(s.i, m); }
          if (!m.v) continue;
        }
        const r = (vis && !central ? 4.5 : 6) * S; d.globalAlpha = vis && !central ? 0.75 : 1; d.fillStyle = THEM; d.strokeStyle = 'rgba(0,0,0,.7)'; d.lineWidth = 1.5; flagShape(d, x, y, r * 0.8, -1); d.fill(); d.stroke(); d.globalAlpha = 1;
        if (s.seat) text(s.name, x, y - 16 * S, 15, '#ffb3a8');
        if (central && !inV && dist < 80) { const bw = 34 * S; d.fillStyle = 'rgba(0,0,0,.6)'; d.fillRect(x - bw / 2 - 1, y + 9 * S, bw + 2, 5); d.fillStyle = THEM; d.fillRect(x - bw / 2, y + 9 * S + 1, bw * clamp(s.hp / s.maxHp, 0, 1), 3); }
        // telegraph for a blow about to land on us
        if (s.act === ACT.wind && dist < 5 && P.st === ALIVE) text('!', x, y - 16 * S, 26, '#ffcf40');
      }
    }
    // engines
    for (const v of w.vehs) {
      if (!v.alive || v.i === P.veh) continue; const V = VEHICLES[v.type], dist = Math.hypot(v.x - cam.x, v.z - cam.z), ally = v.team === me.team;
      if (ally ? (v.driver >= 0 && w.men[v.driver].seat) || dist > 45 || V.id === 'horse' && dist > 25 : v.driver < 0 || dist > 130) continue;
      if (!ally && w.men[v.driver] && V.exposed) continue;
      R.project(v.x, v.y + V.height + (V.air ? 2.5 : 1.8), v.z, pt); if (pt[2] < 0) continue;
      if (ally) { if (P.veh < 0 && P.st === ALIVE) text(`${V.name} · ${Math.round(dist)}m`, pt[0], pt[1], 13, '#ffe09a', 600); }
      else { const bw = 54 * S; d.fillStyle = 'rgba(0,0,0,.6)'; d.fillRect(pt[0] - bw / 2 - 1, pt[1] - 1, bw + 2, 7); d.fillStyle = THEM; d.fillRect(pt[0] - bw / 2, pt[1], bw * clamp(v.hp / V.hp, 0, 1), 5); text('◆ ' + V.name, pt[0], pt[1] - 10, 13, '#ffb3a8'); }
    }
    // banners
    const q = g.squad;
    w.points.forEach((p, i) => {
      const D = POINTS[i], dist = Math.hypot(D.x - P.x, D.z - P.z), rel = p.owner < 0 ? 0 : p.owner === me.team ? 1 : -1, col = rel > 0 ? US : rel < 0 ? THEM : NEUT;
      R.project(D.x, ground(D.x, D.z) + 13, D.z, pt);
      let [x, y, z] = pt; const m = 40, ord = q.order === i; let edge = false;
      if (z < 0 || x < m || x > this.w - m || y < m || y > this.h - m) {
        if (!ord && !(rel <= 0 && i === q.goal)) return;
        edge = true; const a = wrap(Math.atan2(-(D.x - cam.x), -(D.z - cam.z)) - cam.yaw); x = a > 0 ? m : this.w - m; y = clamp(z < 0 ? cy : y, this.h * 0.3, this.h * 0.7);
      }
      if (dist < D.r && !edge) return;
      const focus = Math.hypot(x - cx, y - cy), r = 13 * S; d.globalAlpha = focus < 60 ? 0.45 : 0.92;
      flagShape(d, x, y, r, rel); d.fillStyle = 'rgba(15,12,10,.7)'; d.fill(); d.lineWidth = 2.5; d.strokeStyle = col; d.stroke();
      if (Math.abs(p.cap) > 0.02) { d.save(); flagShape(d, x, y, r, rel); d.clip(); d.fillStyle = (p.cap < 0 ? 0 : 1) === me.team ? 'rgba(74,155,255,.6)' : 'rgba(255,84,70,.6)'; const hh = r * 2.5 * Math.abs(p.cap); d.fillRect(x - r * 1.3, y + r * 1.25 - hh, r * 2.6, hh); d.restore(); }
      if (ord) { d.strokeStyle = SQUAD; d.lineWidth = 2; d.beginPath(); d.arc(x, y, r + 7 + Math.sin(this.time * 5) * 2, 0, 7); d.stroke(); }
      text(D.id, x, y + 1, 16); text(`${Math.round(dist)}m`, x, y + r + 12 * S, 13, '#fff', 600);
      if (ord) text(rel > 0 ? 'DEFEND' : 'ATTACK', x, y - r - 14 * S, 13, SQUAD); else if (focus < 220 && !edge) text(D.name, x, y - r - 12 * S, 14, '#fff', 600);
      d.globalAlpha = 1;
    });
    // damage numbers
    this.dmgNums = this.dmgNums.filter(n => (n.t += dt) < 0.9);
    for (const n of this.dmgNums) { R.project(n.x, n.y + n.t * 0.8, n.z, pt); if (pt[2] > 0) { d.globalAlpha = 1 - n.t / 0.9; text(String(n.n), pt[0] + 18, pt[1] - 10, n.head ? 22 : 17, n.head ? '#ffd24a' : '#fff'); d.globalAlpha = 1; } }
    // who got us
    if (P.st !== ALIVE && g.death && g.death.by >= 0) { const k = w.men[g.death.by]; if (k && k !== me && k.st !== DEAD) { R.project(k.x, k.y + 2.6, k.z, pt); if (pt[2] > 0) text('▼ ' + k.name, pt[0], pt[1], 16, '#ff8a78'); } }
    // off-screen melee threats
    if (P.st === ALIVE) for (const s of w.men) {
      if (s.team === me.team || s.st !== ALIVE || s.act !== ACT.wind) continue; const dx = s.x - P.x, dz = s.z - P.z; if (dx * dx + dz * dz > 25) continue;
      const a = wrap(Math.atan2(-dx, -dz) - P.yaw); if (Math.abs(a) < 0.8) continue;
      d.save(); d.translate(cx, cy); d.rotate(-a); d.fillStyle = '#ffb020'; d.strokeStyle = '#000'; d.lineWidth = 2; d.beginPath(); d.moveTo(0, -120); d.lineTo(14, -96); d.lineTo(-14, -96); d.closePath(); d.fill(); d.stroke(); d.restore();
    }
    if (this.input.device === 'touch' && this.floatNow) text(this.floatNow, cx, cy + 60, 18, '#ffe09a');
    // bow / zoom frame
    if (P.st === ALIVE && P.ads > 0.05 && P.zoomK > 1.6) { const gr = d.createRadialGradient(cx, cy, this.h * 0.35, cx, cy, this.h * 0.8); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, `rgba(0,0,0,${0.6 * P.ads})`); d.fillStyle = gr; d.fillRect(0, 0, this.w, this.h); }
  }
  clearMarks() { this.d.setTransform(1, 0, 0, 1, 0, 0); this.d.clearRect(0, 0, this.cv.width, this.cv.height); this.vig.style.setProperty('--hurt', 0); this.cache.hv = ''; }

  // ------------------------------------------------------------ maps
  drawStructs(d, w, X, Z, k) {
    const dead = w.world.dead; d.fillStyle = 'rgba(40,30,24,.8)';
    for (const p of getMap().pieces) if (!dead[p.id] && !p.roof && p.kind !== 'crown' && p.kind !== 'greyspire') d.fillRect(X(p.x0), Z(p.z0), Math.max(1, (p.x1 - p.x0) * k), Math.max(1, (p.z1 - p.z0) * k));
  }
  layer(w) { // cached map + standing structures
    if (!this.lay || (this.layV !== w.world.version && this.time - this.layT > 2) || this.layW !== w.world) {
      this.lay ||= Object.assign(document.createElement('canvas'), { width: 800, height: 600 }); const d = this.lay.getContext('2d'); d.drawImage(this.img, 0, 0);
      this.drawStructs(d, w, x => (x - GROUND.x0) * 2, z => (z - GROUND.z0) * 2, 2); this.layV = w.world.version; this.layT = this.time; this.layW = w.world;
    }
    return this.lay;
  }
  drawMinimap(g) {
    const d = this.mm, P = g.p, w = g.world, me = g.me, N = 200, range = P.veh >= 0 ? 110 : 75, k = N / 2 / range;
    d.setTransform(1, 0, 0, 1, 0, 0); d.fillStyle = '#2b2620'; d.fillRect(0, 0, N, N);
    d.save(); d.beginPath(); d.arc(N / 2, N / 2, N / 2, 0, 7); d.clip();
    d.translate(N / 2, N / 2); d.rotate(P.yaw); d.scale(k / 2, k / 2); d.globalAlpha = 0.85; d.drawImage(this.layer(w), -(P.x - GROUND.x0) * 2, -(P.z - GROUND.z0) * 2); d.restore();
    const c = Math.cos(P.yaw), s = Math.sin(P.yaw);
    const at = (x, z, clampEdge) => { const dx = (x - P.x) * k, dz = (z - P.z) * k; let u = dx * c - dz * s, v = dx * s + dz * c; const L = Math.hypot(u, v); if (L > N / 2 - 10) { if (!clampEdge) return null; u *= (N / 2 - 10) / L; v *= (N / 2 - 10) / L; } return [N / 2 + u, N / 2 + v]; };
    d.fillStyle = 'rgba(255,255,255,.13)'; d.beginPath(); d.moveTo(N / 2, N / 2); d.arc(N / 2, N / 2, N / 2, -Math.PI / 2 - 0.7, -Math.PI / 2 + 0.7); d.fill();
    for (const o of w.men) {
      if (o === me || o.st !== ALIVE) continue; const ally = o.team === me.team;
      if (!ally && !(o.markT > 0) && !((o.act === ACT.shoot || o.act === ACT.strike) && Math.hypot(o.x - P.x, o.z - P.z) < 50) && o.veh < 0) continue;
      const p = at(o.x, o.z); if (!p) continue;
      d.fillStyle = ally ? (o.squad === me.squad ? SQUAD : US) : THEM; const r = o.veh >= 0 ? 4.5 : o.seat ? 4 : 2.6;
      if (ally) { d.beginPath(); d.arc(p[0], p[1], r, 0, 7); d.fill(); } else { flagShape(d, p[0], p[1], r, -1); d.fill(); }
    }
    d.textAlign = 'center'; d.textBaseline = 'middle'; d.font = '800 13px Cond, sans-serif';
    w.points.forEach((p, i) => { const q = at(POINTS[i].x, POINTS[i].z, true), rel = p.owner < 0 ? 0 : p.owner === me.team ? 1 : -1; flagShape(d, q[0], q[1], 8, rel); d.fillStyle = rel > 0 ? US : rel < 0 ? THEM : '#777'; d.fill(); d.lineWidth = g.squad.order === i ? 3 : 1.5; d.strokeStyle = g.squad.order === i ? SQUAD : '#000'; d.stroke(); d.fillStyle = '#fff'; d.fillText(POINTS[i].id, q[0], q[1] + 1); });
    d.fillStyle = '#fff'; d.strokeStyle = '#000'; d.lineWidth = 2; d.beginPath(); d.moveTo(N / 2, N / 2 - 8); d.lineTo(N / 2 + 6, N / 2 + 6); d.lineTo(N / 2, N / 2 + 3); d.lineTo(N / 2 - 6, N / 2 + 6); d.closePath(); d.stroke(); d.fill();
  }
  drawBigMap(cv, g) {
    const d = cv.getContext('2d'), w = g.world, me = g.me, k = cv.width / GROUND.w, X = x => (x - GROUND.x0) * k, Z = z => (z - GROUND.z0) * k, S = cv.width / 800;
    d.drawImage(this.layer(w), 0, 0, cv.width, cv.height);
    for (const o of w.men) {
      if (o.st !== ALIVE || o === me) continue; const ally = o.team === me.team; if (!ally && !(o.markT > 0)) continue;
      d.fillStyle = ally ? (o.squad === me.squad ? SQUAD : US) : THEM; d.strokeStyle = '#000'; d.lineWidth = 1;
      flagShape(d, X(o.x), Z(o.z), (o.veh >= 0 ? 5 : o.squad === me.squad || o.seat ? 4.5 : 3) * S, ally ? 1 : -1); d.fill(); d.stroke();
    }
    d.textAlign = 'center'; d.textBaseline = 'middle'; d.lineJoin = 'round';
    const label = (t, x, y, sz, col = '#fff') => { d.font = `800 ${sz * S}px Cond, sans-serif`; d.lineWidth = 4 * S; d.strokeStyle = 'rgba(0,0,0,.8)'; d.strokeText(t, x, y); d.fillStyle = col; d.fillText(t, x, y); };
    BASES.forEach((b, t) => { const rel = t === me.team ? 1 : -1; flagShape(d, X(b.x), Z(b.z), 15 * S, rel); d.fillStyle = rel > 0 ? '#1f4fa8' : '#a3221c'; d.fill(); d.lineWidth = 3 * S; d.strokeStyle = '#fff'; d.stroke(); label('⌂', X(b.x), Z(b.z), 20); label(TEAMS[t].name, X(b.x), Z(b.z) + 30 * S, 16); });
    w.points.forEach((p, i) => {
      const D = POINTS[i], rel = p.owner < 0 ? 0 : p.owner === me.team ? 1 : -1, x = X(D.x), y = Z(D.z);
      d.beginPath(); d.arc(x, y, D.r * k, 0, 7); d.fillStyle = rel > 0 ? 'rgba(74,155,255,.25)' : rel < 0 ? 'rgba(255,84,70,.25)' : 'rgba(255,255,255,.15)'; d.fill();
      flagShape(d, x, y, 15 * S, rel); d.fillStyle = rel > 0 ? US : rel < 0 ? THEM : '#6d675e'; d.fill(); d.lineWidth = 3 * S; d.strokeStyle = p.fight ? '#f2c14e' : '#111'; d.stroke();
      label(D.id, x, y + 1, 20); label(D.name, x, y + 32 * S, 17);
    });
    if (g.p.st !== DEAD || g.death) { const x = X(g.p.x), y = Z(g.p.z); d.save(); d.translate(x, y); if (g.p.st === DEAD) { d.strokeStyle = '#fff'; d.lineWidth = 4 * S; d.beginPath(); d.moveTo(-7, -7); d.lineTo(7, 7); d.moveTo(7, -7); d.lineTo(-7, 7); d.stroke(); } else { d.rotate(-g.p.yaw); d.fillStyle = '#ffe09a'; d.strokeStyle = '#000'; d.lineWidth = 2; d.beginPath(); d.moveTo(0, -11); d.lineTo(8, 8); d.lineTo(0, 4); d.lineTo(-8, 8); d.closePath(); d.fill(); d.stroke(); } d.restore(); }
  }
}
export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
