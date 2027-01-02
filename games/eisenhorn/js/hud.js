// DOM readouts along the screen edges, plus a 2D overlay of bars and markers.
// The overlay draws shapes only: no words sit over the middle of the view.
import { T } from '../core/tuning.js';
import { STANCES, stance } from '../core/data.js';

export const $ = id => document.getElementById(id);
export const fmt = n => Math.round(n).toLocaleString('en-US');
export function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const k in attrs) { const v = attrs[k]; if (v == null || v === false) continue; if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v); }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c);
  return e;
}
const txt = (e, s) => { s = String(s); if (e.textContent !== s) e.textContent = s; };
const bar = (e, v) => e.style.setProperty('--v', Math.max(0, Math.min(1, v)).toFixed(3));
const vis = (e, on) => { if (e.hidden === !!on) e.hidden = !on; };
// Each fellow inquisitor's marker colour, shared by the roster and the overlay.
export const peerColor = id => { let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return ['#7fd6a0', '#7fd0e8', '#d8e07a', '#f0a8c8', '#b8b0ff', '#f0c090'][h % 6]; };

export class Hud {
  constructor(view) {
    this.view = view; this.c = $('hudc'); this.g = this.c.getContext('2d');
    this.chain = { n: 0, hits: 0, t: 0 }; this.call = null; this.bannerT = 0; this.queue = []; this.shown = 0; this.score = 0; this.hintT = 0; this.capT = 0; this.o = {}; this.numbers = true; this.abs = {};
    this.hp = document.querySelector('.bar.hp'); this.will = document.querySelector('.bar.will'); this.boss = document.querySelector('.bar.boss'); this.peril = document.querySelector('.bar.peril');
    this.pad = Object.fromEntries([...document.querySelectorAll('#pad [data-act]')].map(b => [b.dataset.act, b]));
  }
  resize(w, h) { this.w = w; this.h = h; this.dpr = Math.min(devicePixelRatio || 1, 2); this.c.width = w * this.dpr; this.c.height = h * this.dpr; this.arrange(); }
  // On touch screens the thumbs own the bottom corners, so vitals and hints move up.
  arrange() {
    const touch = this.touchUI = document.body.classList.contains('touch');
    const put = (id, home) => { const e = $(id), h = $(home); if (e.parentNode !== h) h.prepend(e); };
    put('vitals', touch ? 'dock' : 'bot'); put('hint', touch ? 'tdock' : 'bcol');
  }
  clearOverlay() { this.g.setTransform(1, 0, 0, 1, 0, 0); this.g.clearRect(0, 0, this.c.width, this.c.height); }
  reset() { this.queue = []; this.shown = this.score = 0; $('toasts').replaceChildren(); this.hint(''); this.capT = 0; vis($('caption'), false); this.idle(); }
  idle() { for (const id of ['vitals', 'boss', 'prompt', 'leave', 'progbar', 'callout']) vis($(id), false); $('banner').classList.remove('on'); this.bannerT = 0; this.call = null; this.chain = { n: 0, hits: 0, t: 0 }; txt($('progress'), ''); this.clearOverlay(); this.mode = ''; }

  scene(kick, place, goal) { txt($('chapter'), kick); txt($('place'), place); txt($('goal'), goal); }
  setScore(n, snap) { this.score = Math.max(0, Math.round(n)); $('hud').dataset.score = this.score; if (snap || this.score < this.shown) { this.shown = this.score; txt($('score'), fmt(this.shown)); } }
  setStance(rad) { const s = STANCES[stance(rad)]; txt($('stancename'), s.name); $('stancename').style.color = s.color; $('stancemark').style.setProperty('--v', rad + '%'); $('hud').dataset.rad = Math.round(rad); }

  banner(kick, title, sub = '', d = 3) {
    const b = $('banner'); txt($('bkick'), kick); txt($('btitle'), title); txt($('bsub'), sub);
    b.style.setProperty('--d', d + 's'); b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); this.bannerT = d;
  }
  get compact() { return this.w <= 640 || this.h <= 500 || this.w <= this.h; }
  toast(title, text = '', cls = '') {
    // small screens show one notice at a time, and let guidance go first; long notices take turns everywhere
    if (this.compact || text.length > 120) { this.queue.push([title, text, cls]); if (this.queue.length > 4) this.queue.shift(); this.nextToast(); return; }
    this.showToast(title, text, cls);
  }
  nextToast() {
    if (!this.queue.length || $('toasts').children.length || (this.compact && this.hintT > 0 && document.body.dataset.phase === 'act')) return;
    this.showToast(...this.queue.shift());
  }
  showToast(title, text, cls) {
    const box = $('toasts'), t = el('div', { class: 'toast ' + cls }, el('b', { text: title }), text ? el('span', { text }) : null);
    box.append(t); while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => t.remove(), 5000);
    this.fitToasts();
  }
  // Notices keep clear of the middle of the view and of whatever sits below them.
  fitToasts() {
    const box = $('toasts'); if (!box.children.length) return;
    const W = this.w, H = this.h;
    box.style.visibility = '';
    for (const s of box.querySelectorAll('span')) { s.style.webkitLineClamp = ''; s.hidden = false; }
    let r = box.getBoundingClientRect(); if (!r.height) return;
    let floor = H - 12;
    if (r.left - 20 < W * 0.6 && r.right > W * 0.4) floor = H * 0.4 - 6;
    const below = [...['talk', 'panel', 'rite', 'vitals', 'hint', 'prompt'].map($), ...(this.touchUI ? $('pad').children : [])];
    for (const e of below) {
      if (!e.getClientRects().length) continue;
      const o = e.getBoundingClientRect();
      if (o.height && o.top > r.top && o.left < r.right - 20 && o.right > r.left + 20) floor = Math.min(floor, o.top - 8);
    }
    const over = () => (r = box.getBoundingClientRect()).bottom > floor;
    while (over() && box.children.length > 1) box.firstChild.remove();
    if (!over()) return;
    const s = box.querySelector('span');
    if (s) {
      const lh = parseFloat(getComputedStyle(s).lineHeight) || s.offsetHeight / 4, n = Math.floor((s.offsetHeight - (r.bottom - floor)) / lh);
      if (n >= 1) s.style.webkitLineClamp = n; else s.hidden = true;
      if (over()) s.hidden = true;
    }
    if (over()) box.style.visibility = 'hidden';
  }
  hint(html, d = 5) { const h = $('hint'); if (!html) { vis(h, false); this.hintT = 0; return; } h.innerHTML = html; vis(h, true); this.hintT = d; }
  caption(s) { txt($('caption'), s); vis($('caption'), true); this.capT = 1.6; }

  tick(dt) {
    if (this.shown < this.score) { this.shown = Math.min(this.score, this.shown + Math.max(1, Math.ceil((this.score - this.shown) * Math.min(1, dt * 8)))); txt($('score'), fmt(this.shown)); }
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) $('banner').classList.remove('on');
    if (this.hintT > 0 && (this.hintT -= dt) <= 0) vis($('hint'), false);
    if (this.capT > 0 && (this.capT -= dt) <= 0) vis($('caption'), false);
    if (this.queue.length) this.nextToast();
    if ((this.fitT = (this.fitT || 0) - dt) <= 0) { this.fitT = 0.25; this.fitToasts(); }
  }

  // Which verbs this scene offers.
  layout(sim, keys, forbidLabel) {
    const mode = sim.ride ? (sim.combat ? 'dogfight' : 'ride') : sim.combat ? 'combat' : sim.kind;
    vis(this.pad.ping, this.view.peers.size > 0);
    if (mode === this.mode) return; this.mode = mode; $('hud').dataset.mode = mode;
    const psy = sim.psyker;
    let list;
    if (mode === 'combat') list = [['strike', 'Strike'], ['shoot', 'Fire'], ['dodge', 'Dodge'], ...(psy ? [['will', 'Will']] : []), ...(sim.canForbid() ? [['forbid', forbidLabel]] : [])];
    else if (mode === 'search') list = [['use', 'Examine'], ['will', psy ? 'Sight' : 'Focus']];
    else if (mode === 'sneak') list = [['strike', 'Subdue'], ['walk', 'Sneak'], ...(psy ? [['will', 'Cloud mind']] : [])];
    else if (mode === 'run') list = [['dodge', 'Dodge']];
    else if (mode === 'ride') list = [['strike', 'Boost'], ['dodge', 'Evade']];
    else list = [['strike', 'Fire'], ['dodge', 'Evade']];
    this.abs = {};
    $('abilities').replaceChildren(...list.map(([a, n]) => (this.abs[a] = el('div', { class: 'ab', 'data-a': a, title: n }, el('i'), el('kbd', { text: keys(a) }), el('span', { text: a === 'forbid' ? (n.length > 14 ? n.split(' ').pop() : n) : n })))));
    for (const a in this.pad) { if (a === 'ping') continue; const it = list.find(l => l[0] === a || (a === 'strike' && l[0] === 'use')); vis(this.pad[a], !!it); if (it) { txt(this.pad[a].firstChild, a === 'forbid' ? 'Warp' : a === 'will' && mode === 'sneak' ? 'Will' : it[1]); this.pad[a].style.setProperty('--c', 0); this.pad[a].className = ''; } }
    vis($('vitals'), true);
    vis($('willrow'), mode === 'combat' ? psy : mode !== 'search');
    txt($('willlbl'), { combat: 'Will', sneak: 'Alarm', run: sim.mode === 'flee' ? 'Escape' : 'Pursuit', ride: 'Boost', dogfight: 'Heat' }[mode] || 'Will');
    $('willrow').querySelector('i').style.background = mode === 'sneak' || mode === 'dogfight' ? 'linear-gradient(#ffb040,#c05010)' : '';
    vis($('perilrow'), false);
  }
  ab(a, cd, off, ready, label) {
    for (const e of [this.abs[a], this.pad[a]]) {
      if (!e) continue; e.style.setProperty('--c', Math.max(0, Math.min(1, cd)).toFixed(2)); e.classList.toggle('off', !!off); e.classList.toggle('ready', !!ready);
    }
    if (label && this.abs[a]) txt(this.abs[a].lastChild, label);
  }
  deny(a) { const e = this.abs[a]; if (e) { e.classList.remove('no'); void e.offsetWidth; e.classList.add('no'); } }

  // A brief word in the top band: the weight of a chain of blows, a parry, a perfect dodge.
  say(text, color = '#f0d9a0', d = 1.1, rank = 0) {
    if (this.call && this.call.rank > rank && this.call.t > 0.4) return;
    this.call = { text, color, t: d, rank }; const e = $('callout');
    e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop');
  }
  handle(sim, e) {
    switch (e.type) {
      case 'hit': if (this.numbers && e.how !== 'ally' && e.how !== 'net' && e.n >= 1) {
        const c = this.chain; if (c.t <= 0) c.n = c.hits = 0;
        c.n += e.n; c.hits++; c.t = 1.6;
        this.say(c.hits > 1 ? `${c.hits} hits · ${Math.round(c.n)}` : `${Math.round(c.n)}`, e.how === 'will' ? '#8cc8ff' : e.how === 'forbid' ? '#d59bff' : e.n > 25 ? '#ffd070' : '#f4ead8');
      } break;
      case 'guard': this.say('Parried', '#c8c8c8', 1, 1); break;
      case 'deflect': this.say('Deflected', '#8cc8ff', 1, 1); break;
      case 'perfect': this.say(sim.combat ? 'Riposte!' : 'Perfect dodge', '#8cc8ff', 1.4, 2); break;
      case 'hurt': this.chain.t = 0; break;
      case 'deny': this.deny(e.a === 'use' && !this.abs.use ? 'strike' : e.a); break;
      case 'hint': this.hint(e.text, 5); break;
      case 'boss': this.banner('', e.f.tier >= 4 ? 'An archenemy approaches' : 'A foe approaches', '', 2.2); break;
      case 'wave': if (e.n > 1 && e.i > 0) this.banner('', `Wave ${e.i + 1} of ${e.n}`, '', 1.8); else if (!e.n) this.banner('', `Wave ${e.i + 1}`, '', 2); break;
      case 'phase': this.banner('', 'Grows desperate', '', 1.8); break;
      case 'alarm': this.banner('', 'Discovered', 'Fight through or run for the exit', 2.2); break;
      case 'backlash': this.banner('Perils of the Warp', 'Backlash', 'Something followed your power through', 2.4); break;
      case 'rad': this.toast('The price of power', 'Your conviction shifts toward radicalism.', 'r'); break;
      case 'sanction': this.banner('The Conclave', 'Sanction granted', 'Healed, and 40% more damage', 2.4); break;
      case 'score': if (e.why === 'ghost') this.toast('Unseen', '+300 for passing unnoticed'); break;
      case 'gate': if (e.n % 5 === 0) this.toast(`${e.n} gates in a row`); break;
    }
  }

  update(sim, dt, keys, forbidLabel) {
    this.layout(sim, keys, forbidLabel);
    const p = sim.p, d = $('hud').dataset;
    const hp = Math.ceil(p.hp); bar(this.hp, p.hp / p.max); txt($('hpv'), hp); d.hp = hp; d.max = Math.round(p.max);
    $('vitals').classList.toggle('low', p.hp < p.max * 0.3);
    let w = 0, prog = '', frac = -1;
    if (sim.ride) {
      w = sim.combat ? Math.min(1, p.heat) : p.boost;
      this.ab('dodge', p.rollCd / 1.1); this.ab('strike', sim.combat ? (p.over ? p.heat : 0) : 1 - p.boost, sim.combat ? p.over : p.boost < 0.1);
      frac = sim.progress; prog = sim.combat ? `Wave ${Math.max(1, Math.min(sim.waves.length, sim.wave + 1))} of ${sim.waves.length}` : `${Math.round(frac * 100)}%`;
    } else if (sim.combat) {
      w = p.will / T.willMax;
      this.ab('shoot', p.reload / (T.reloadMs / 1000), false, false, p.reload > 0 ? 'Reload' : `Fire ${p.ammo}`);
      this.ab('dodge', p.dodgeCd / 0.68); this.ab('strike', 0, false, p.riposte > 0, p.riposte > 0 ? 'Riposte' : 'Strike');
      this.ab('will', p.willCd / (T.willCooldownMs / 1000), p.will < sim.S.willCost);
      const story = sim.mode === 'unleash' || sim.mode === 'necroteuch';
      this.ab('forbid', sim.mode === 'necroteuch' ? 0 : p.forbidCd / (T.forbidCooldownMs / 1000 * sim.S.forbidCd), sim.mode === 'necroteuch' && !sim.boss?.exposed, story && (sim.mode === 'unleash' ? p.forbidCd <= 0 : !!sim.boss?.exposed));
      vis($('perilrow'), p.peril > 1); bar(this.peril, p.peril / 100); txt($('perilv'), sim.overreach() ? '!' : Math.round(p.peril));
      const n = sim.live().length; d.foes = n;
      if (sim.external) prog = sim.pwave ? `Wave ${sim.pwave} · ${n} remaining` : 'Stand ready';
      else if (sim.surviveT !== undefined) { prog = `Hold out ${Math.ceil(Math.max(0, sim.surviveT))}s`; frac = 1 - sim.surviveT / T.surviveSec; }
      else if (sim.kind === 'sneak') prog = `${n} guards alerted`;
      else if (sim.waves?.length > 1) prog = `Wave ${Math.max(1, sim.wave + 1)} of ${sim.waves.length}`;
    } else if (sim.kind === 'search') {
      const req = sim.clues.filter(c => !c.h), got = req.filter(c => c.got).length, ex = sim.clues.length - req.length, exg = sim.clues.filter(c => c.h && c.got).length;
      prog = `Evidence ${got}/${req.length}` + (ex ? ` · Hidden ${exg}/${ex}` : ''); d.found = sim.found;
      this.ab('will', p.willCd);
      vis($('leave'), !!sim.searchClear && !sim.done);
    } else if (sim.kind === 'sneak') { w = sim.alarm; prog = sim.alarm > 0.05 ? 'Suspicion rising' : 'Unseen'; this.ab('will', p.willCd / 1.5, p.will < sim.S.willCost); }
    else if (sim.kind === 'run') { w = (sim.gap + 1) / 1.6; frac = sim.progress; prog = `${Math.round(frac * 100)}%`; this.ab('dodge', p.dodgeCd / 0.68); }
    if (!sim.ride && sim.L.exit && !sim.done && sim.kind === 'sneak') prog += ` · Exit ${Math.round(Math.hypot(sim.L.exit.x - p.x, sim.L.exit.z - p.z))} m`;
    bar(this.will, w); txt($('willv'), Math.round(w * 100));
    txt($('progress'), prog); vis($('progbar'), frac >= 0); if (frac >= 0) bar($('progbar'), frac);
    const b = sim.boss, bon = !!b && b.st !== 'dead';
    vis($('boss'), bon); if (bon) { txt($('bossname'), b.name); bar(this.boss, b.hp / b.max); }
    // prompt
    let pr = '';
    if (!sim.ride && !sim.done) {
      if (sim.kind === 'search') { const c = sim.nearestClue(); if (c) pr = `<kbd>${keys('use')}</kbd> ${c.p === 'person' ? 'Speak' : 'Examine'}: ${esc(c.t)}`; }
      else if (sim.kind === 'sneak' && !sim.combat && sim.takedownTarget()) pr = `<kbd>${keys('use')}</kbd> Subdue guard`;
    }
    vis($('prompt'), !!pr); if (pr && pr !== this.pr) $('prompt').innerHTML = pr; this.pr = pr;
    // the readout under the boss bar
    this.chain.t -= dt; this.focus = null;
    let call = '', color = '#f0d9a0';
    if (this.call && (this.call.t -= dt) > 0) ({ text: call, color } = this.call);
    else {
      this.call = null;
      if (!sim.ride && sim.kind === 'search' && !pr && !sim.done) {
        let bd = sim.hint || p.sight > 0 ? 30 : 7;
        for (const c of sim.clues) { if (c.got || !c.seen) continue; const d = Math.hypot(c.x - p.x, c.z - p.z); if (d < bd) { bd = d; this.focus = c; } }
        if (this.focus) { call = `${this.focus.t} · ${Math.round(bd)} m`; if (this.focus.h) color = '#8cc8ff'; }
      }
    }
    const co = $('callout'); vis(co, !!call); if (call) { txt(co, call); if (co.style.color !== color) co.style.color = color; }
    if ((this.measureT = (this.measureT || 0) - dt) <= 0) { this.measureT = 0.5; this.topH = $('top').getBoundingClientRect().bottom + 16; }
    this.draw(sim, dt);
  }

  draw(sim, dt) {
    const g = this.g, V = this.view, o = this.o; this.clearOverlay(); g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.lineJoin = 'round'; g.lineCap = 'round';
    const shape = (c, w = 2) => { g.lineWidth = w + 2; g.strokeStyle = 'rgba(0,0,0,.75)'; g.stroke(); g.lineWidth = w * 0.6; g.strokeStyle = c; g.fillStyle = c; g.fill(); g.stroke(); };
    const gem = (x, y, r, c) => { g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); shape(c); };
    // a downward chevron over whoever is about to strike
    const chevron = (x, y, r, c) => { g.beginPath(); g.moveTo(x - r, y - r); g.lineTo(x, y - r * 0.35); g.lineTo(x + r, y - r); g.lineTo(x, y + r * 0.5); g.closePath(); shape(c); };
    const marker = (x, y, z, c, big) => {
      V.project(x, y, z, o); let sx = o.x, sy = o.y;
      if (!o.on) {
        if (o.behind) { sx = this.w - sx; sy = this.h; }
        const cx = this.w / 2, cy = this.h / 2, dx = sx - cx, dy = sy - cy, lim = Math.min(cy * 0.6, dy < 0 ? Math.max(90, this.topH) : this.touchUI && this.h > this.w ? 210 : 90), k = Math.min((cx - 28) / Math.abs(dx || 1e-3), (cy - lim) / Math.abs(dy || 1e-3));
        sx = cx + dx * k; sy = cy + dy * k;
        g.save(); g.translate(sx, sy); g.rotate(Math.atan2(dy, dx)); g.beginPath(); g.moveTo(11, 0); g.lineTo(-7, -9); g.lineTo(-3, 0); g.lineTo(-7, 9); g.closePath(); shape(c); g.restore();
        return;
      }
      gem(sx, sy, big ? 9 : 6.5, c);
      if (big) { g.beginPath(); g.arc(sx, sy, 15, 0, 7); g.lineWidth = 2; g.strokeStyle = c; g.stroke(); }
    };
    if (sim.ride) {
      const t = sim.combat && sim.target();
      for (const f of sim.foes) {
        V.project(f.x, f.y, f.z, o); if (!o.on) continue;
        const lock = f === t && Math.hypot(f.x - sim.p.x, f.y - sim.p.y) < 7, r = 26;
        g.strokeStyle = f.wind > 0 ? '#ff5040' : lock ? '#ffd070' : 'rgba(255,255,255,.6)'; g.lineWidth = lock ? 3 : 1.5;
        g.beginPath(); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.moveTo(o.x + a * r, o.y + b * (r - 9)); g.lineTo(o.x + a * r, o.y + b * r); g.lineTo(o.x + a * (r - 9), o.y + b * r); } g.stroke();
        g.fillStyle = '#000a'; g.fillRect(o.x - r, o.y + r + 5, r * 2, 5); g.fillStyle = '#ff7050'; g.fillRect(o.x - r, o.y + r + 5, r * 2 * Math.max(0, f.hp / f.max), 5);
        if (f.wind > 0) chevron(o.x, o.y - r - 10, 10, '#ff5040');
      }
      if (sim.combat) { V.project(sim.p.x, sim.p.y, sim.p.z - 90, o); g.strokeStyle = '#f0d9a0'; g.lineWidth = 2; g.beginPath(); g.arc(o.x, o.y, 10, 0, 7); g.stroke(); }
      return;
    }
    const p = sim.p;
    for (const f of sim.foes) {
      if (f.st === 'dead' || f.hidden) continue;
      const h = Math.min(V.heightOf(f), 10); V.project(f.x, h + 0.35, f.z, o);
      if (!o.on) { if (sim.combat && (f.st === 'wind' || sim.live().length <= 3)) marker(f.x, 1, f.z, '#ff6a55'); continue; }
      if (!f.boss && (f.hp < f.max || f.shield > 0)) {
        const w = 44; g.fillStyle = 'rgba(0,0,0,.7)'; g.fillRect(o.x - w / 2 - 1, o.y - 1, w + 2, 6); g.fillStyle = '#e04a35'; g.fillRect(o.x - w / 2, o.y, w * f.hp / f.max, 4);
        if (f.shield > 0) { g.fillStyle = '#c07dff'; g.fillRect(o.x - w / 2, o.y - 4, w * Math.min(1, f.shield / 40), 3); }
      }
      if (f.st === 'wind' && f.stT > f.windT * 0.3) { const c = f.stT > f.windT * 0.7 ? '#fff' : '#ff7050'; if (f.move === 'shoot') gem(o.x, o.y - 14, 6, c); else chevron(o.x, o.y - 12, 10, c); }
      if (f.guard && !sim.combat && (f.sees || sim.alarm > 0.1)) {
        // an eye that fills as suspicion grows
        const c = f.sees ? '#ff7050' : '#ffc060', y = o.y - 16;
        g.beginPath(); g.moveTo(o.x - 13, y); g.quadraticCurveTo(o.x, y - 13, o.x + 13, y); g.quadraticCurveTo(o.x, y + 13, o.x - 13, y); g.closePath();
        g.fillStyle = 'rgba(0,0,0,.7)'; g.fill(); g.lineWidth = 2; g.strokeStyle = c; g.stroke();
        g.beginPath(); g.arc(o.x, y, 2 + 4 * Math.min(1, sim.alarm + (f.sees ? 0.3 : 0)), 0, 7); g.fillStyle = c; g.fill();
      }
    }
    for (const c of sim.clues) {
      if (c.got || !c.seen) continue;
      const d = Math.hypot(c.x - p.x, c.z - p.z), h = (V.world.clueH[c.i] || 1.3) + 0.7;
      if (d < T.interactRangeM) continue;
      if (sim.hint || p.sight > 0 || c === this.focus) marker(c.x, h, c.z, c.h ? '#8cc8ff' : '#f0c860', c === this.focus);
    }
    if (sim.L.exit && !sim.done) marker(sim.L.exit.x, 2.5, sim.L.exit.z, '#7fd6a0');
    for (const [id, pr] of V.peers) { V.project(pr.x, 2.3, pr.z, o); if (o.on) chevron(o.x, o.y, 9, peerColor(id)); }
  }
}
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
