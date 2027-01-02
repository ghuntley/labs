// DOM and canvas interface: HUD, dialogue, task panels and the command plot.
import { T } from './tuning.js';
import { clamp } from './util.js';
import { CONTACTS } from './modes.js';
import { pages } from './lines.js';

export const $ = id => document.getElementById(id);
export const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const k in props) { if (k === 'class') e.className = props[k]; else if (k === 'text') e.textContent = props[k]; else if (k.startsWith('on')) e[k] = props[k]; else if (k in e && k !== 'list') e[k] = props[k]; else e.setAttribute(k, props[k]); } e.append(...kids); return e; };
const setText = (e, t) => { t = String(t); if (e._t !== t) { e._t = t; e.textContent = t; } };
const setBar = (e, v) => { v = Math.round(clamp(v, 0, 1) * 200) / 200; if (e._v !== v) { e._v = v; e.style.transform = `scaleX(${v})`; } };
const show = (e, on) => { if (e.hidden === !!on) e.hidden = !on; };
export { setText, setBar, show };
export const fmtTime = y => (y >= 10 ? `${Math.round(y)} yr` : y >= 1 ? `${y.toFixed(1)} yr` : y * 12 >= 1.5 ? `${(y * 12).toFixed(0)} mo` : `${Math.max(0, Math.round(y * 365))} d`);

const PEER = ['#7fb6d9', '#8fc28a', '#d7a0e8', '#f0d070', '#70d8c8', '#f09aa0', '#b8c0ff', '#e8e8e8'];
export const peerColor = id => { let h = 0; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return PEER[h % PEER.length]; };

export class UI {
  constructor() {
    this.c = $('hudc'); this.g = this.c.getContext('2d'); this.timers = {}; this.radioQ = []; this.radioT = 0; this.subs = true; this.hitT = 0; this.hurtDirs = [];
    this.layout(false);
  }
  // ------------------------------------------------------------ transient
  later(k, s, f) { clearTimeout(this.timers[k]); this.timers[k] = setTimeout(f, s * 1000); }
  banner(kicker, title, s = 3.5) { setText($('bkicker'), kicker); setText($('btitle'), title); $('banner').classList.add('on'); this.later('banner', s, () => $('banner').classList.remove('on')); }
  hint(html, s = 6) { const h = $('hint'); h.innerHTML = html; h.classList.add('on'); this.later('hint', s, () => h.classList.remove('on')); }
  warn(t, s = 1.6) { setText($('warn'), t); this.later('warn', s, () => setText($('warn'), '')); }
  feed(t, cls = '') { const f = $('feed'), d = el('div', { class: cls, text: t }); f.prepend(d); while (f.children.length > 4) f.lastChild.remove(); setTimeout(() => d.remove(), 4600); }
  radio(who, text, src) { if (!this.subs && who && !this.voiceLen?.(src)) return; this.radioQ.push([who, text, src]); if (this.radioQ.length > 3) this.radioQ.shift(); }
  clearRadio() { this.radioQ = []; this.radioT = 0; this.radioOn = false; $('radio').replaceChildren(); }
  tick(dt) {
    this.radioT -= dt; this.hitT -= dt;
    if (this.radioT <= 0 && !(this.radioOn && this.radioBusy?.())) {
      const r = $('radio'); this.radioOn = false;
      if (this.radioQ.length) {
        const [who, text, src] = this.radioQ.shift(), len = this.onRadio?.(who, src) || 0;
        if (this.subs || !who || !len) r.replaceChildren(who ? el('div', {}, el('b', { text: who }), text) : el('div', { class: 'nar', text })); else r.replaceChildren();
        this.radioOn = len > 0;
        this.radioT = len ? len + T.voiceRadioGapS : clamp(text.length * 0.06, 2.6, 6) * (this.radioQ.length ? 0.75 : 1);
      }
      else if (r.firstChild) r.replaceChildren();
    }
    for (const h of this.hurtDirs) h.t -= dt; this.hurtDirs = this.hurtDirs.filter(h => h.t > 0);
  }
  reset() { this.clearRadio(); for (const k in this.timers) clearTimeout(this.timers[k]); $('banner').classList.remove('on'); $('hint').classList.remove('on'); setText($('warn'), ''); this.hurtDirs = []; this.readout(null); show($('boss'), false); this.g.clearRect(0, 0, this.c.width, this.c.height); }

  // ------------------------------------------------------------ dialogue
  line(l, pick) {
    show($('talk'), !!l); if (!l) return;
    $('talk').classList.toggle('nar', !l.name); $('talk').classList.toggle('asking', !!l.opts); $('who').textContent = l.name; $('line').textContent = l.text; show($('line'), !!l.text);
    const ch = $('choices'); ch.replaceChildren();
    show($('talkrow'), !l.opts);
    (l.opts || []).forEach((o, i) => ch.append(el('button', { onclick: e => { e.stopPropagation(); pick(i); } }, el('span', { text: i + 1 }), o.t)));
    $('talk').scrollTop = 0;
  }
  card(b, fill) { show($('card'), !!b); if (!b) return; $('ksub').textContent = fill(b.sub || ''); $('ktitle').textContent = fill(b.title); const t = fill(b.text || '');
    this.pages = pages(t); this.page = 0; $('card').classList.toggle('long', this.pages.length > 1); this.turn(0); $('card').firstElementChild.scrollTop = 0; }
  turn(i) { this.page = i; $('ktext').textContent = this.pages[i].text; setText($('knext'), this.pages.length > 1 ? `Continue ${i + 1}/${this.pages.length}` : 'Continue'); }
  // Follow a spoken passage. `snap` moves each boundary onto a pause in the recording.
  follow(f, snap) {
    if (!(this.pages?.length > 1)) return;
    if (snap && !this.pages.snapped) { this.pages.snapped = true; for (const p of this.pages) if (p.at) p.at = snap(p.at); }
    let i = this.page; while (i + 1 < this.pages.length && f >= this.pages[i + 1].at) i++;
    if (i !== this.page) this.turn(i);
  }

  // ------------------------------------------------------------ HUD
  objective(text, frac, count, rival) {
    $('tl').classList.toggle('off', !text); setText($('objective'), text || '');
    show($('objwrap'), frac !== null && frac !== undefined); if (frac != null) setBar($('objbar'), frac);
    setBar($('rivalbar'), rival || 0); setText($('objcount'), count || '');
  }
  ground(sim, keyFor, touch) {
    const p = sim.p, ob = sim.obj, w = p.weapon;
    if (ob) {
      let f = null, c = '';
      const left = Math.max(0, Math.ceil((ob.limit || 0) - ob.el));
      switch (ob.t) {
        case 'fight': { const n = ob.skeet ? (sim.quick ? 1 : ob.skeet) : ob.need; f = ob.n / Math.max(1, n); c = `${ob.n} / ${n}` + (ob.waves.length > 1 ? `  ·  wave ${ob.wave} of ${ob.waves.length}` : ''); break; }
        case 'survive': case 'wait': f = ob.el / ob.time; c = `${Math.ceil(Math.max(0, ob.time - ob.el))} s`; break;
        case 'hold': if (!ob.goal) { f = ob.el / ob.time; c = `${Math.ceil(Math.max(0, ob.time - ob.el))} s`; } break;
        case 'use': case 'carry': f = ob.n / ob.need; c = ob.need > 1 ? `${ob.n} / ${ob.need}` : ''; if (ob.race) c += ob.rival < 1 ? '  ·  rivals in red' : '  ·  rivals finished'; break;
        case 'free': f = ob.need ? ob.n / ob.need : null; c = ob.n >= ob.need ? 'Move on when ready' : `${ob.n} / ${ob.need}`; break;
        case 'escort': f = ob.leg / ob.route.length; c = ob.waiting ? 'Waiting for you' : ''; break;
        case 'go': c = `${Math.round(Math.hypot(ob.goal.x - p.x, ob.goal.z - p.z))} m`; break;
      }
      if (ob.limit && !ob.soft) c = `${c}  ·  ${left} s left`;
      this.objective(ob.text, f, c, ob.race ? ob.rival : 0);
    }
    const armed = w.kind !== 'none', danger = armed || p.hp < p.maxHp || sim.hazard;
    show($('bl'), !!danger); show($('br'), armed);
    if (danger) { this.hp(p.hp / p.maxHp); setBar($('dodgebar'), 1 - p.dodgeCd / T.dodgeCooldownS); setBar($('rallybar'), 1 - p.rallyCd / T.rallyCooldownS); show($('g-rally'), armed); }
    if (armed) {
      setText($('wname'), w.label); let a = '', h = null, alt = '';
      if (w.kind === 'beam') { a = p.lock > 0 ? 'HOT' : `${Math.round(p.heat * 100)}%`; h = p.heat; if (w.alt) alt = `${w.alt === 'rocket' ? 'Rockets' : 'Grenades'} ${'●'.repeat(p.nades)}${'○'.repeat(T.grenadeMax - p.nades)} ${touch ? '' : keyFor('alt')}`; }
      else if (w.kind === 'gun') { a = p.reload > 0 ? '···' : `${p.ammo}/${p.mag}`; h = p.reload > 0 ? 1 - p.reload / T.reloadS : p.ammo / p.mag; }
      else if (w.kind === 'bow') { a = `${p.ammo}`; h = p.draw; alt = `${touch ? '' : keyFor('alt') + ' '}Draw sword`; }
      else if (w.kind === 'throw') { a = p.cd > 0 ? '···' : 'Ready'; h = 1 - p.cd / T.spearCooldownS; }
      else if (w.kind === 'melee') { a = p.combo ? `×${p.combo}` : '—'; alt = `${touch ? '' : keyFor('alt') + ' '}Block` + (sim.stash > 0 ? `  ·  ${touch ? '' : keyFor('reload') + ' '}Bow (${sim.stash})` : ''); }
      setText($('ammo'), a); show($('heatbar').parentNode, h !== null); if (h !== null) setBar($('heatbar'), h); setText($('altinfo'), alt);
      $('br').classList.toggle('hot', p.lock > 0);
    }
    const f = p.focus; show($('prompt'), !!f && !touch);
    if (f) { setText($('ptext'), f.label || 'Use'); setText($('pkey'), keyFor('use')); setBar($('pbar'), f.prog); }
  }
  readout(n, sim) {
    const e = $('near'); let t = '';
    if (n) { const { m, d } = n, name = m.label && (d < 40 || !m.opt) ? m.label : ''; if (name) t = `${name} · ${Math.round(d)} m`; else if (sim.obj?.t !== 'go') t = `${Math.round(d)} m`; }
    setText(e, t); e.classList.toggle('opt', !!n?.m.opt);
  }
  hp(v) { setBar($('hpbar'), v); setBar($('hplag'), v); setText($('hpv'), Math.ceil(v * 100)); $('hud').dataset.hp = Math.ceil(v * 100); $('hpbar').parentNode.classList.toggle('low', v < 0.35); }

  // Arrange the HUD along the edges for the screen and the input in use.
  layout(touch = this.touchy || false) {
    const W = innerWidth, H = innerHeight, lay = W < H ? 'tall' : H <= 520 ? 'short' : 'wide', key = lay + touch;
    this.touchy = touch; if (key === this.lay) return; this.lay = key;
    document.body.dataset.lay = lay;
    const put = (dock, ...ids) => $(dock).append(...ids.map($));
    const L = ['banner', 'tl', 'transit'], top = ['clocks', 'boss', 'warn'];
    if (lay === 'tall') { put('d-tl', 'tl', 'transit', 'bl'); put('d-tr', 'tr', 'br'); put('d-r', 'tgauge'); put('d-tm', ...top, 'banner', 'feed'); put('d-bc', 'prompt', 'hint', 'radio'); }
    else if (lay === 'short') { put('d-tl', 'tl', 'transit', ...(touch ? ['bl'] : [])); put('d-tc', ...top, 'banner', 'hint'); put('d-tr', 'tr', ...(touch ? ['br'] : []), 'feed', 'tgauge'); put('d-bc', 'prompt', 'radio'); if (!touch) { put('d-bl', 'bl'); put('d-br', 'br'); } }
    else if (touch) { put('d-tl', ...L, 'bl', 'hint'); put('d-tc', ...top); put('d-tr', 'tr', 'br', 'feed', 'tgauge'); put('d-bc', 'prompt', 'radio'); }
    else { put('d-tl', ...L); put('d-tc', ...top); put('d-tr', 'tr', 'feed', 'tgauge'); put('d-bl', 'bl'); put('d-br', 'br'); put('d-bc', 'prompt', 'radio', 'hint'); }
  }

  // World-anchored markers and the reticle. The canvas carries shapes only;
  // names and distances are read out in the docks at the edge.
  overlay(view, sim, tags) {
    const c = this.c, g = this.g, dpr = Math.min(devicePixelRatio || 1, 2), W = c.clientWidth, H = c.clientHeight;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    if (!sim || view.cine) { this.readout(null); show($('boss'), false); return; }
    const p = sim.p, o = {};
    g.lineJoin = 'round';
    let foes = 0, near = null, best = Infinity, boss = null, bossK = Infinity;
    for (const m of sim.markers()) {
      const y = (m.y ?? sim.w.height(m.x, m.z)) + (m.foe ? 0.6 : 2.2), d = Math.hypot(m.x - p.x, m.z - p.z);
      view.project(m.x, y, m.z, o);
      if (m.foe) { if (++foes > 8) continue; }
      let x = o.x * W, yy = o.y * H;
      const col = m.foe ? '#ff6a50' : m.opt ? '#7fb6d9' : '#e8a04a';
      if (!m.foe) { const k = d + (o.on ? Math.abs(o.x - 0.5) * 30 : 25) + (m.opt ? 15 : 0); if (k < best) { best = k; near = { m, d }; } }
      if (!o.on) {
        if (m.opt) continue;
        let dx = x - W / 2, dy = yy - H / 2; if (o.behind) { dx = -dx; dy = Math.abs(dy) + H; }
        const a = Math.atan2(dy, dx), r = Math.min(W, H) * 0.4; x = W / 2 + Math.cos(a) * r * 1.2; yy = H / 2 + Math.sin(a) * r * 0.8;
        g.save(); g.translate(x, yy); g.rotate(a); g.fillStyle = col; g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 2; g.beginPath(); g.moveTo(10, 0); g.lineTo(-6, -8); g.lineTo(-6, 8); g.closePath(); g.stroke(); g.fill(); g.restore();
        continue;
      }
      g.fillStyle = col; g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 2; g.beginPath();
      if (m.foe) { g.moveTo(x - 6, yy - 6); g.lineTo(x + 6, yy - 6); g.lineTo(x, yy + 3); }
      else if (m.opt) g.arc(x, yy, 6, 0, 7);
      else { g.moveTo(x, yy - 9); g.lineTo(x + 8, yy); g.lineTo(x, yy + 9); g.lineTo(x - 8, yy); }
      g.closePath(); g.stroke(); if (m.opt) { g.strokeStyle = col; g.lineWidth = 2.5; g.stroke(); } else g.fill();
    }
    this.readout(near, sim);
    // health of wounded enemies
    for (const e of sim.ents) if (e.team === 'foe' && e.alive && (e.hp < e.maxHp || e.d.duel || e.d.ai === 'boss') && !e.d.harmless) {
      const guarded = (e.d.duel && e.st !== 'stun' && e.st !== 'swing') || (e.d.ai === 'boss' && !['wind', 'charge', 'reel'].includes(e.st)), open = (e.d.duel || e.d.ai === 'boss') && !guarded;
      const c3 = sim.center(e); view.project(c3.x, c3.y + Math.max(1.2, e.h * 0.6), c3.z, o);
      if ((e.d.hp > 250 || e.d.duel || e.d.big) && e.d.name) { const k = Math.hypot(e.x - p.x, e.z - p.z) + (o.on ? Math.abs(o.x - 0.5) * 20 : 40) + (e === this.boss ? -4 : 0); if (k < bossK) { bossK = k; boss = { e, guarded, open }; } }
      if (!o.on) continue;
      const w = e.maxHp > 250 ? 90 : 44, x = o.x * W - w / 2, y = o.y * H - 14; g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x - 1, y - 1, w + 2, 6);
      g.fillStyle = guarded ? '#8fa6b8' : open ? '#ffd060' : '#ff6a50'; g.fillRect(x, y, w * e.hp / e.maxHp, 4);
    }
    this.boss = boss?.e; const B = $('boss'); show(B, !!boss);
    if (boss) { setText($('bossname'), boss.e.d.name + (boss.open ? ' · open' : boss.guarded ? ' · guarded' : '')); setBar($('bossbar'), boss.e.hp / boss.e.maxHp); B.classList.toggle('open', !!boss.open); B.classList.toggle('guard', !!boss.guarded); }
    for (const t of tags || []) { view.project(t.x, t.y + 2.3, t.z, o); if (!o.on) continue; g.fillStyle = peerColor(t.id); g.strokeStyle = 'rgba(0,0,0,.7)'; g.lineWidth = 2; g.beginPath(); g.arc(o.x * W, o.y * H, 6, 0, 7); g.stroke(); g.fill(); }
    for (const h of this.hurtDirs) {
      const a = Math.atan2(h.x - p.x, h.z - p.z) - view.cam.yaw, r = Math.min(W, H) * 0.22, ang = -a - Math.PI / 2;
      g.strokeStyle = `rgba(255,60,40,${h.t})`; g.lineWidth = 6; g.beginPath(); g.arc(W / 2, H / 2, r, ang - 0.3, ang + 0.3); g.stroke();
    }
    const k = p.weapon.kind;
    if (k !== 'none' && k !== 'melee' && !p.carry) {
      const x = W / 2, y = H / 2, s = 7 + (p.weapon.kind === 'bow' ? (1 - p.draw) * 10 : 0) + view.cam.kick * 5;
      g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.45)'; const cross = () => { g.beginPath(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(x + a * s, y + b * s); g.lineTo(x + a * (s + 7), y + b * (s + 7)); } g.stroke(); };
      cross(); g.lineWidth = 2; g.strokeStyle = '#fff'; cross(); g.fillStyle = '#fff'; g.fillRect(x - 1, y - 1, 2, 2);
      if (k === 'beam' && p.heat > 0.02) { g.strokeStyle = p.lock > 0 ? '#ff4030' : '#e8a04a'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 24, Math.PI * 0.6, Math.PI * (0.6 + 0.8 * p.heat)); g.stroke(); }
    }
    if (this.hitT > 0) { const x = W / 2, y = H / 2, s = this.hitKill ? 14 : 10; g.strokeStyle = this.hitKill ? '#ff5040' : '#fff'; g.lineWidth = 2.5; g.beginPath(); for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { g.moveTo(x + a * 5, y + b * 5); g.lineTo(x + a * s, y + b * s); } g.stroke(); }
  }

  transit(m, ch) {
    show($('transit'), !!m); show($('tgauge'), !!m); if (!m) return;
    setText($('t-earth'), fmtTime(m.earth)); setText($('t-felt'), fmtTime(m.felt));
    const y = v => `${(1 - (v + 1) / 2) * 100}%`;
    $('tband').style.top = y(m.band + T.transitBand); $('tband').style.height = `${T.transitBand * 100}%`; $('tmark').style.top = y(m.c);
    const yrs = m.drift * (ch.scale || 0);
    setText($('tinfo'), `${m.beta.toFixed(3)} c  ·  time ×${m.gamma.toFixed(1)}  ·  jump ${m.hop + 1}/${m.hops}  ·  ${Math.abs(yrs) < 0.05 ? 'on schedule' : `${fmtTime(Math.abs(yrs))} ${yrs > 0 ? 'late' : 'early'}`}`);
    this.objective(`${m.def.from} → ${m.def.to}`, m.u, m.inside ? 'On course' : m.c < m.band ? 'Drifting late: climb' : 'Running hot: ease down');
  }
  ride(m) { show($('bl'), true); this.hp(m.hp / 100); this.objective(m.def.text, m.progress, `Gates ${m.passed} / ${m.gates}` + (m.def.targets ? `  ·  ${m.kills} downed` : '')); }

  // ------------------------------------------------------------ tasks
  task(b, m) {
    show($('task'), !!m); this.tm = m; if (!m) return;
    const body = $('tbody'), panel = body.closest('.panel'); body.replaceChildren(); panel.className = 'panel'; panel.scrollTop = 0;
    const names = { gauge: 'Timing', balance: 'Control', hold: 'Pressure', mash: 'Effort', seq: 'Procedure', code: 'Keypad', pick: 'Provisions' };
    $('tkind').textContent = names[m.kind]; $('ttitle').textContent = b.title; $('ttext').textContent = b.text; setText($('tfoot'), '');
    const holdBtn = (t, on, off, cls = 'wide primary') => { const e = el('button', { class: cls, text: t, 'data-game-controls': '' }); e.addEventListener('pointerdown', ev => { ev.preventDefault(); try { e.setPointerCapture(ev.pointerId); } catch { /* */ } on(); }); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) e.addEventListener(k, off); e.addEventListener('click', ev => { if (ev.detail === 0) { on(); setTimeout(off, 250); } }); return e; };
    this.tin = { mx: 0 };
    if (['gauge', 'balance', 'hold'].includes(m.kind)) {
      this.zone = el('i', { class: 'zone' }); this.needle = el('i', { class: 'needle' }); this.meter = el('div', { class: 'meter' }, this.zone, this.needle);
      this.tprog = el('i'); body.append(this.meter, el('div', { class: 'bar' }, this.tprog));
      if (m.kind === 'gauge') body.append(el('button', { class: 'wide primary', id: 'tact', text: 'Now', 'data-game-controls': '', onpointerdown: e => { e.preventDefault(); m.press(); }, onclick: e => { if (!e.detail) m.press(); } }));
      if (m.kind === 'hold') body.append(holdBtn('Hold', () => { m.held = true; }, () => { m.held = false; }));
      if (m.kind === 'balance') body.append(el('div', { class: 'lr', style: 'margin-top:12px' }, holdBtn('◀', () => { this.tin.mx = -1; }, () => { this.tin.mx = 0; }, ''), holdBtn('▶', () => { this.tin.mx = 1; }, () => { this.tin.mx = 0; }, '')));
    } else if (m.kind === 'mash') {
      this.tprog = el('i'); body.append(el('div', { class: 'bar', style: 'height:14px' }, this.tprog), el('button', { class: 'wide primary', id: 'tact', text: 'Push!', 'data-game-controls': '', onpointerdown: e => { e.preventDefault(); m.press(); }, onclick: e => { if (!e.detail) m.press(); } }));
    } else if (m.kind === 'seq') {
      this.seq = el('div', { class: 'seqline' }, ...m.order.map(i => el('span', { text: m.keys[i] })));
      body.append(this.seq, el('div', { class: 'keys' }, ...m.keys.map((k, i) => el('button', { onclick: () => m.press(i) }, el('kbd', { text: i + 1 }), ' ' + k))));
    } else if (m.kind === 'code') {
      this.codeEl = el('div', { class: 'code' });
      body.append(this.codeEl, el('div', { class: 'keys pad' }, ...'123456789'.split('').map(k => el('button', { text: k, onclick: () => m.press(k) })), el('span'), el('button', { text: '0', onclick: () => m.press('0') }), el('button', { text: '⌫', 'aria-label': 'Delete', onclick: () => m.press('x') })));
    } else if (m.kind === 'pick') {
      this.items = b.items.map((it, i) => el('button', { class: 'item', onclick: () => m.press(i) }, el('span', {}, it.t, el('small', { text: [it.req ? 'required' : '', it.val ? `+${it.val}` : ''].filter(Boolean).join(' · ') })), el('b', { text: `${m.price(i)} ${b.unit || ''}` })));
      this.ok = el('button', { class: 'wide primary', text: 'Confirm', onclick: () => m.press('ok') });
      body.append(...this.items, this.ok);
    }
    this.drawTask();
  }
  taskFx(good) { const p = $('tbody').closest('.panel'); p.classList.remove('good', 'bad'); void p.offsetWidth; p.classList.add(good ? 'good' : 'bad'); }
  drawTask() {
    const m = this.tm; if (!m) return; const b = m.def; let foot = '';
    if (['gauge', 'balance', 'hold'].includes(m.kind)) {
      this.zone.style.left = `${(m.target - m.zone / 2) * 100}%`; this.zone.style.width = `${m.zone * 100}%`; this.needle.style.left = `${m.v * 100}%`; this.meter.classList.toggle('in', !!m.inside);
      setBar(this.tprog, (m.kind === 'gauge' ? m.n : m.prog) / m.need);
      foot = m.kind === 'gauge' ? `${m.n} of ${m.need} · stop the needle in the green` : m.kind === 'hold' ? 'Hold to raise, release to lower. Stay in the green.' : 'Steer left and right to stay in the green.';
    } else if (m.kind === 'mash') { setBar(this.tprog, m.n / m.need); foot = 'Press repeatedly'; }
    else if (m.kind === 'seq') { [...this.seq.children].forEach((s, i) => { s.className = i < m.n ? 'ok' : i === m.n ? 'now' : ''; }); foot = 'Follow the order shown'; }
    else if (m.kind === 'code') setText(this.codeEl, m.entry.padEnd(m.need, '_'));
    else if (m.kind === 'pick') {
      this.items.forEach((e, i) => { const on = m.chosen.has(i); e.setAttribute('aria-pressed', on); e.disabled = !on && m.price(i) > m.left; });
      this.ok.disabled = !m.canFinish(); foot = `Remaining ${m.left} of ${m.budget} ${b.unit || ''}` + (b.goal ? `  ·  value ${m.value} / ${b.goal}` : '');
    }
    if (m.limit) foot += `  ·  ${Math.ceil(m.limit - m.t)} s`;
    setText($('tfoot'), foot);
  }
  taskKey(e) {
    const m = this.tm; if (!m) return false; const d = /^(?:Digit|Numpad)(\d)$/.exec(e.code)?.[1];
    if (m.kind === 'code') { if (d) { m.press(d); return true; } if (e.code === 'Backspace') { m.press('x'); return true; } }
    if (m.kind === 'seq' && d && +d >= 1 && +d <= m.keys.length) { m.press(+d - 1); return true; }
    return false;
  }

  // ------------------------------------------------------------ command
  cmd(b, m) {
    show($('cmd'), !!m); this.cm = m; this.bursts = []; if (!m) return;
    $('cmdtitle').textContent = b.title; $('cmdtext').textContent = b.text; setText($('cmdheatl'), b.heat ? 'Heat' : 'Damage');
    setText($('cmdbase'), `Defending ${!m.def.center || m.def.center === 'Base' ? 'the base' : m.def.center}`);
    const c = $('cmdc');
    c.onpointerdown = e => {
      const r = c.getBoundingClientRect(), R = Math.min(r.width, r.height) / 2 / 1.15, f = m.nearest((e.clientX - r.left - r.width / 2) / R, (e.clientY - r.top - r.height / 2) / R, Math.max(0.25, 36 / R));
      if (e.button === 2 || e.shiftKey) m.intercept(f || undefined); else if (!m.lasers.some(l => l.cd <= 0) && f && m.icept > 0 && (f.hp > 1 || Math.hypot(f.x, f.y) < 0.4)) m.intercept(f); else m.engage(f || undefined);
    };
    c.oncontextmenu = e => e.preventDefault();
    $('cmdfire').onclick = () => m.engage(); $('cmdint').onclick = () => m.intercept(); $('cmdshield').onclick = () => m.shelter();
  }
  cmdFx(e) { if (e.x !== undefined) this.bursts.push({ x: e.x, y: e.y, t: 0, k: e.type, big: e.big }); }
  drawCmd(dt) {
    const m = this.cm; if (!m) return;
    const c = $('cmdc'), g = c.getContext('2d'), dpr = Math.min(devicePixelRatio || 1, 2), W = c.clientWidth, H = c.clientHeight;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const R = Math.min(W, H) / 2 / 1.15; g.translate(W / 2, H / 2);
    g.strokeStyle = 'rgba(127,182,217,.18)'; g.lineWidth = 1;
    for (let i = 1; i <= 4; i++) { g.beginPath(); g.arc(0, 0, R * i / 4, 0, 7); g.stroke(); }
    g.beginPath(); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; g.moveTo(Math.cos(a) * R * 0.1, Math.sin(a) * R * 0.1); g.lineTo(Math.cos(a) * R, Math.sin(a) * R); } g.stroke();
    const sw = m.t * 1.2; const grd = g.createConicGradient ? g.createConicGradient(sw, 0, 0) : null;
    if (grd) { grd.addColorStop(0, 'rgba(127,182,217,.16)'); grd.addColorStop(0.1, 'rgba(127,182,217,0)'); grd.addColorStop(1, 'rgba(127,182,217,0)'); g.fillStyle = grd; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill(); }
    g.fillStyle = '#7fb6d9'; g.beginPath(); g.arc(0, 0, R * 0.05, 0, 7); g.fill();
    if (m.shield > 0) { g.strokeStyle = `rgba(127,200,255,${0.5 + Math.sin(m.t * 10) * 0.2})`; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, R * 0.14, 0, 7); g.stroke(); }
    for (const l of m.lasers) { const x = Math.cos(l.a) * R * 0.1, y = Math.sin(l.a) * R * 0.1; g.fillStyle = l.cd <= 0 ? '#8fc28a' : '#445'; g.fillRect(x - 4, y - 4, 8, 8); }
    for (const b of m.beams) { g.strokeStyle = `rgba(255,90,70,${b.t / 0.4})`; g.lineWidth = 3; g.beginPath(); g.moveTo(Math.cos(b.a) * R * 0.1, Math.sin(b.a) * R * 0.1); g.lineTo(b.x * R, b.y * R); g.stroke(); }
    const th = m.threat();
    for (const f of m.foes) {
      const x = f.x * R, y = f.y * R, a = Math.atan2(-f.y, -f.x), s = f.big ? 16 : f.kind === 'carrier' || f.kind === 'split' ? 11 : 8;
      g.strokeStyle = 'rgba(255,140,60,.25)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x * 1.15, y * 1.15); g.stroke();
      g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = f.flash > 0 ? '#fff' : '#ff9a40'; g.beginPath();
      if (f.kind === 'missile' || f.kind === 'mirv') { g.moveTo(s * 1.4, 0); g.lineTo(-s, -s * 0.5); g.lineTo(-s, s * 0.5); }
      else if (f.kind === 'split' || f.big) { g.moveTo(s, 0); g.lineTo(0, -s * 0.8); g.lineTo(-s, 0); g.lineTo(0, s * 0.8); }
      else if (f.kind === 'carrier') g.rect(-s, -s * 0.7, s * 2, s * 1.4);
      else g.arc(0, 0, s * 0.75, 0, 7);
      g.closePath(); g.fill(); g.restore();
      if (f === th) { g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.strokeRect(x - s - 6, y - s - 6, s * 2 + 12, s * 2 + 12); }
      if (f.max > 1) { g.fillStyle = '#300'; g.fillRect(x - 16, y + s + 8, 32, 4); g.fillStyle = '#ff9a40'; g.fillRect(x - 16, y + s + 8, 32 * f.hp / f.max, 4); }
      if (f.big) { g.strokeStyle = 'rgba(255,154,64,.6)'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, s + 8, 0, 7); g.stroke(); }
    }
    g.fillStyle = '#9fe8ff'; for (const q of m.flying) { g.beginPath(); g.arc(q.x * R, q.y * R, 4, 0, 7); g.fill(); }
    for (const b of this.bursts) { b.t += dt; g.strokeStyle = b.k === 'chit' ? `rgba(255,50,40,${1 - b.t * 2})` : `rgba(255,200,120,${1 - b.t * 2})`; g.lineWidth = 2; g.beginPath(); g.arc(b.x * R, b.y * R, 4 + b.t * (b.big ? 160 : 60), 0, 7); g.stroke(); }
    this.bursts = this.bursts.filter(b => b.t < 0.5);
    const big = m.foes.find(f => f.big && f !== th);
    setText($('cmdtarget'), (th ? `Target: ${CONTACTS[th.kind].label}` : 'No contacts') + (big ? ` · ${CONTACTS[big.kind].label} inbound` : ''));
    setBar($('cmdheat'), m.heat / 100); setText($('cmdwave'), `Wave ${Math.max(1, m.wave + 1)} of ${m.waves.length}` + (m.def.heat ? `  ·  ${Math.round(50 + m.heat * 7.5)} K` : ''));
    const ready = m.lasers.filter(l => l.cd <= 0).length;
    $('cmdfire').disabled = !ready; setText($('cmdn'), `×${m.icept}`); $('cmdint').disabled = m.icept <= 0; $('cmdshield').disabled = m.shieldCd > 0;
  }
}
