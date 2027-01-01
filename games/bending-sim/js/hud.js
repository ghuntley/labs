// DOM heads-up display plus a 2D overlay for labels pinned to the world.
import { TECH, B, F, UNITS } from './tuning.js';
import { RX, W } from './sim.js';
import { ELEMENTS, TECH_TEXT, RX_TEXT, WEAK_TEXT, HURT_TEXT, CAUSE_TEXT, UNIT_TEXT, SLOT_CSS, SLOT_MARK } from './content.js';
import { icon } from './icons.js';
import { keyLabel } from './input.js';

export const $ = id => document.getElementById(id);
export const fmt = n => Math.round(n).toLocaleString('en-US');
const setText = (el, t) => { if (el._t !== t) { el._t = t; el.textContent = t; } };
const WEAK_IC = { flood: '≈', fire: '♨', lava: '▲', shatter: '❄', mud: '●' };
const WEAK_COL = { flood: '#8fd8ff', fire: '#ffb070', lava: '#ff9a60', shatter: '#c8ecff', mud: '#e0b888' };

export class Hud {
  constructor(prefs, on) {
    this.prefs = prefs; this.on = on;
    this.over = $('over'); this.g = this.over.getContext('2d');
    const box = $('techs'); this.btns = [];
    ELEMENTS.forEach((el, e) => {
      const grp = document.createElement('div'); grp.className = 'grp'; grp.style.setProperty('--c', el.col); grp.setAttribute('role', 'group'); grp.setAttribute('aria-label', el.name);
      TECH.forEach((t, i) => {
        if (t.el !== e) return;
        const b = document.createElement('button'); b.className = 'tech'; b.dataset.t = i; b.id = 'tech-' + t.id;
        b.setAttribute('aria-label', `${t.name} (${el.name})`); b.setAttribute('aria-pressed', 'false');
        b.innerHTML = `<kbd></kbd>${icon(t.id)}<span class="lbl">${t.name}</span>`;
        // pointerdown so a second thumb can switch mid-stroke
        b.addEventListener('pointerdown', ev => { ev.preventDefault(); on.tech(i); });
        b.addEventListener('click', ev => { if (ev.detail === 0) on.tech(i); });
        b.addEventListener('pointerenter', ev => { if (ev.pointerType === 'mouse') this.tip(i); });
        grp.append(b); this.btns[i] = b;
      });
      box.append(grp);
    });
    for (const [id, ic] of [['bZoomOut', 'minus'], ['bZoomIn', 'plus'], ['bFast', 'fast'], ['bPing', 'ping'], ['bCodex', 'book'], ['bPause', 'pause'], ['templeIc', 'temple']]) $(id).innerHTML = icon(ic);
    $('bAscend').querySelector('.glyph').innerHTML = icon('ascend');
    this.labels();
    this.reset(null);
  }
  labels() {
    this.btns.forEach((b, i) => { b.querySelector('kbd').textContent = keyLabel(this.prefs.keys['t' + i]); });
    $('bAscend').querySelector('kbd').textContent = keyLabel(this.prefs.keys.ascend);
  }
  resize(w, h) { const d = Math.min(2, devicePixelRatio || 1); this.dpr = d; this.w = w; this.h = h; this.over.width = Math.round(w * d); this.over.height = Math.round(h * d); }
  reset(b) {
    this.b = b; this.floats = []; this.shown = b ? b.score : 0; this.lag = 1; this.lagT = 0; this.lastHp = 1; this.flags = new Map(); this.seenKinds = new Set(); this.capT = 0;
    $('feed').textContent = ''; $('banner').className = ''; $('guide').hidden = true; this.gd = null; document.body.classList.remove('guiding'); $('caption').hidden = true;
    if (!b) return;
    const sb = b.mode === 'sandbox';
    $('forgePips').innerHTML = b.forges.map(() => icon('forge')).join('');
    $('status').hidden = sb; $('score').hidden = sb; $('goalRow').hidden = !b.def.goal || b.mode === 'coop';
    $('sandboxBar').hidden = !sb; $('bFast').hidden = b.mode === 'coop'; $('bPing').hidden = b.mode !== 'coop'; $('allies').hidden = b.mode !== 'coop'; $('net').hidden = b.mode !== 'coop';
    $('allies').textContent = '';
  }
  select(i) {
    this.sel = i;
    this.btns.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
    this.tip(i);
  }
  tip(i) {
    const t = TECH[i], el = $('tip');
    el.style.setProperty('--c', ELEMENTS[t.el].col);
    el.innerHTML = `<b>${t.name}</b> · ${TECH_TEXT[t.id][1]}`;
    el.classList.remove('dim'); this.tipT = F.tipS;
  }
  nope(i) { for (const el of [this.btns[i], $('chiBar')]) { if (!el) continue; el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); } }
  banner(title, sub = '', dur = F.bannerS, minor = false) {
    const el = $('banner'); el.querySelector('h2').textContent = title; el.querySelector('p').textContent = sub;
    el.style.setProperty('--dur', dur + 's'); el.className = ''; void el.offsetWidth; el.className = minor ? 'show minor' : 'show';
    $('announce').textContent = `${title}. ${sub}`;
  }
  toast(title, text = '', col, { kicker = '', life = F.toastS } = {}) {
    const feed = $('feed'), d = document.createElement('div'); d.className = 'toast';
    if (col) d.style.setProperty('--c', col);
    d.style.setProperty('--life', life + 's');
    for (const [tag, s] of [['em', kicker], ['b', title], ['span', text]]) if (s) { const n = document.createElement(tag); n.textContent = s; d.append(n); }
    feed.append(d); while (feed.children.length > 4) feed.firstChild.remove();
    setTimeout(() => d.remove(), (life + 0.5) * 1000);
  }
  caption(text) { if (!this.prefs.captions) return; const c = $('caption'); c.textContent = text; c.hidden = false; this.capT = 2.2; }
  guide(gd, touch) {
    const el = $('guide');
    this.btns.forEach((b, i) => b.classList.toggle('hint', !!gd && gd.tech === i && this.sel !== i));
    document.body.classList.toggle('guiding', !!gd);
    if (!gd) { if (!el.hidden) el.hidden = true; this.gd = null; return; }
    if (this.gd === gd && this.gdSel === this.sel) return;
    this.gd = gd; this.gdSel = this.sel;
    const t = TECH[gd.tech];
    el.hidden = !t; if (!t) return;
    el.style.setProperty('--c', ELEMENTS[t.el].col);
    $('guideIc').innerHTML = icon(t.id);
    const how = this.sel === gd.tech ? '' : touch ? ' (tap it below)' : ` [${keyLabel(this.prefs.keys['t' + gd.tech])}]`;
    $('guideText').innerHTML = `<b>${t.name}${how}</b> `;
    $('guideText').append(gd.text);
  }
  float(x, y, text, col = '#fff', size = 1, z = 3) {
    if (this.floats.length > 24) this.floats.shift();
    // stack labels born at the same spot
    let k = 0; for (const f of this.floats) if (f.t < 0.5 && Math.abs(f.x - x) < 6 && Math.abs(f.y - y) < 4) k++;
    this.floats.push({ x, y, z, text, col, size, t: -k * 0.12, k });
  }

  handle(e, me, known) {
    const b = this.b;
    switch (e.k) {
      case 'rx': {
        const [name, desc, col] = RX_TEXT[RX[e.r]];
        if (!known) { this.toast(name, desc, col, { kicker: 'Discovered', life: 4.5 }); this.float(e.x, e.y, name + '!', col, 1.5, 5); }
        else if (!e.minor && (e.fresh || this.floats.length < 12)) this.float(e.x, e.y, b.mode === 'sandbox' ? name : `${name} +${e.pts}`, col, 1.1, 4);
        break;
      }
      case 'kill': if (b.mode !== 'sandbox' && (e.kind === 'golem' || this.floats.length < (e.pts >= 30 ? 10 : 6))) this.float(e.x, e.y, e.kind === 'golem' ? `Colossus felled +${e.pts}` : `${CAUSE_TEXT[e.cause] || ''} +${e.pts}`, e.o === me ? '#ffe2a6' : '#d8d0c0', e.kind === 'golem' ? 1.5 : 0.8); break;
      case 'leak': if (e.dmg > 0) this.float(b.temple.x, b.temple.y, `−${Math.round(e.dmg)}`, '#ff7a68', 1.3, 12); break;
      case 'wave': {
        this.toast(`Wave ${e.n}`, (e.kinds || []).map(k => UNITS[k]?.name).filter(Boolean).join(', '), '#ff8a5a', { life: 3 });
        this.caption('📯 War horn: a wave approaches');
        for (const k of e.kinds || []) if (k !== 'grunt' && !this.seenKinds.has(k)) { this.seenKinds.add(k); if (this.prefs.hints) { this.toast(UNITS[k].name, UNIT_TEXT[k], '#ff8a5a', { kicker: 'New foe', life: 5 }); break; } }
        break;
      }
      case 'plate': { const f = b.forges[e.i]; this.banner('Armour broken', `${f.name} raises its ward${e.kind ? ` and hardens against ${HURT_TEXT[e.kind]?.toLowerCase() || e.kind}` : ''}. Hold the line!`, 2.6, true); this.caption('💥 Armour shatters'); break; }
      case 'unward': if (b.t > 3) { const f = b.forges[e.i]; if (e.i === b.forges.findIndex(q => !q.dead) || f.plate > 0) this.toast('Ward down', `${f.plate === 0 && b.forges.length > 1 ? 'The foundries are' : f.name + ' is'} exposed.`, '#ffb35a'); } break;
      case 'razed': if (b.forges.some(f => !f.dead && f.i !== e.i)) this.banner('Foundry destroyed', b.forges[e.i].name, 2.4, true); this.caption('💥 Explosion'); break;
      case 'fshock': this.float(e.x, e.y, 'THERMAL SHOCK', '#bfe8ff', 1.7, 12); break;
      case 'primed': this.float(e.x, e.y, e.cold ? 'Brittle! Now burn it' : 'Red hot! Now freeze it', e.cold ? '#9fdcff' : '#ffae6a', 1.15, 13); break;
      case 'ready': this.toast('Harmony is full', `Ascend${document.body.classList.contains('touch') ? '' : ` with [${keyLabel(this.prefs.keys.ascend)}]`} for ${B.ascendS} seconds of unbound power.`, '#9fe8ff', { life: 4 }); break;
      case 'ascend': this.banner('Ascended', 'Chi without end. Every element amplified.', 1.8, true); break;
      case 'link': this.float(e.x, e.y, 'Resonance!', '#fff0a0', 1.6, 6); if (!this.linked) { this.linked = true; this.toast('Resonance', 'Two benders, two elements, one place. Fighting together hits harder.', '#fff0a0', { life: 4 }); } break;
      case 'bolt': this.caption('⚡ Thunder ' + (e.x < W / 2 ? 'to the west' : 'to the east')); break;
      case 'ping': { const p = b.players.get(e.o); if (p && e.o !== me) this.toast(`${p.name} points here`, '', SLOT_CSS[p.slot % 4], { life: 2 }); break; }
    }
  }

  update(dt, me, extra = {}) {
    const b = this.b; if (!b) return;
    const p = b.players.get(me);
    if (this.tipT > 0 && (this.tipT -= dt) <= 0) $('tip').classList.add('dim');
    if (this.capT > 0 && (this.capT -= dt) <= 0) $('caption').hidden = true;
    // temple
    const hp = Math.max(0, b.temple.hp / b.temple.max);
    if (hp < this.lastHp) this.lagT = F.barLagS;
    if (hp > this.lag) this.lag = hp;
    this.lastHp = hp;
    if ((this.lagT -= dt) < 0) this.lag = Math.max(hp, this.lag - F.barDrainPerS * dt);
    const bar = $('hpBar');
    bar.children[0].style.transform = `scaleX(${this.lag})`; bar.children[1].style.transform = `scaleX(${hp})`;
    bar.classList.toggle('low', hp < 0.35); bar.setAttribute('aria-valuenow', Math.round(hp * 100));
    setText($('hpText'), `${Math.ceil(b.temple.hp)} / ${b.temple.max}`);
    const left = b.limit ? Math.max(0, b.limit - b.t) : 0;
    const clock = b.limit ? ` · ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')} to dawn` : '';
    setText($('waveText'), (b.over ? 'Battle over' : b.wave === 0 ? `Invaders in ${Math.ceil(b.waveT)}s` : `Wave ${b.wave}${b.limit ? '' : ` · next ${Math.ceil(Math.max(0, b.waveT))}s`}`) + clock);
    [...$('forgePips').children].forEach((c, i) => c.classList.toggle('dead', !!b.forges[i]?.dead));
    if (b.def.goal && b.mode !== 'coop') { const n = Math.min(b.def.goal.n, b.goalProgress()); setText($('goalText'), `★ ${b.def.goal.text} · ${n}/${b.def.goal.n}`); $('goalRow').classList.toggle('done', n >= b.def.goal.n); }
    // score
    const d = b.score - this.shown;
    if (d !== 0) { this.shown = F.on.countUp && d > 0 ? Math.min(b.score, this.shown + Math.max(1, d * Math.min(1, dt * 8))) : b.score; if (d > 150) { const s = $('scoreText'); s.classList.remove('bump'); void s.offsetWidth; s.classList.add('bump'); } }
    setText($('scoreText'), fmt(this.shown));
    setText($('combo'), b.combo > 1 ? `Chain ×${b.combo}` : '');
    // chi & techniques
    if (p) {
      const inf = b.mode === 'sandbox' || b.ascend > 0, c = inf ? 1 : p.chi / B.chiMax;
      $('chiBar').children[0].style.transform = `scaleX(${c})`; $('chiBar').classList.toggle('low', c < 0.2); $('chiBar').setAttribute('aria-valuenow', Math.round(c * 100));
      setText($('chiText'), inf ? '∞' : String(Math.floor(p.chi))); $('chiRow').classList.toggle('attuned', !inf && !!extra.cheap); $('chiRow').classList.toggle('unbound', inf);
      this.btns.forEach((bt, i) => bt.classList.toggle('poor', !inf && p.chi < TECH[i].tap));
    }
    const asc = $('bAscend'), ready = b.harmony >= B.harmonyMax && b.ascend <= 0;
    asc.style.setProperty('--p', b.ascend > 0 ? b.ascend / B.ascendS : b.harmony / B.harmonyMax);
    asc.disabled = !ready; asc.classList.toggle('ready', ready); asc.classList.toggle('on', b.ascend > 0);
    setText(asc.querySelector('.lbl'), b.ascend > 0 ? Math.ceil(b.ascend) + 's' : ready ? 'Ascend' : 'Harmony');
    if (extra.net) {
      const n = $('net'); n.dataset.s = extra.net;
      setText(n, { live: `Live · ${extra.humans} benders`, open: 'Live · waiting for allies', joining: 'Connecting…', offline: 'Offline · AI ally' }[extra.net]);
      const rows = [...b.players.values()].sort((a, c) => a.slot - c.slot), ol = $('allies');
      while (ol.children.length > rows.length) ol.lastChild.remove();
      rows.forEach((q, i) => {
        let li = ol.children[i]; if (!li) { li = document.createElement('li'); li.innerHTML = '<span></span><span></span><b></b>'; ol.append(li); }
        setText(li.children[0], SLOT_MARK[q.slot % 4]); li.children[0].style.color = SLOT_CSS[q.slot % 4];
        setText(li.children[1], q.id === me ? 'You' : (q.name || 'Ally') + (q.bot ? ' (AI)' : '')); setText(li.children[2], fmt(q.score));
      });
    }
  }

  drawOverlay(dt, V, me) {
    const g = this.g, b = this.b, R = V.R;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); g.clearRect(0, 0, this.w, this.h);
    if (!b) return;
    const P = [0, 0, 0], ui = (this.prefs.ui || 1) * (this.w < 640 ? 0.85 : 1);
    const text = (s, x, y, col, size = 14, font = '700', fam = 'Sans, system-ui') => {
      g.font = `${font} ${Math.round(size * ui)}px ${fam}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineJoin = 'round'; g.lineWidth = 3.5; g.strokeStyle = 'rgba(10,10,14,.85)'; g.strokeText(s, x, y); g.fillStyle = col; g.fillText(s, x, y);
    };
    // the stroke the guide suggests, with a hand tracing it
    if (V.guide && V.guide.path.length > 1 && !this.b.players.get(me)?.s) {
      const col = ELEMENTS[TECH[V.guide.tech].el].col, pts = [];
      const path = V.guide.path;
      for (let i = 0; i < path.length - 1; i++) {
        const [x0, y0] = path[i], [x1, y1] = path[i + 1], n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2));
        for (let k = i ? 1 : 0; k <= n; k++) { const x = x0 + (x1 - x0) * k / n, y = y0 + (y1 - y0) * k / n; R.project(x, V.gy(x, y) + 0.6, y, P); pts.push([P[0], P[1]]); }
      }
      const line = () => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); };
      g.lineCap = g.lineJoin = 'round';
      line(); g.strokeStyle = 'rgba(10,10,14,.45)'; g.lineWidth = 8 * ui; g.stroke();
      g.setLineDash([2 * ui, 11 * ui]); g.lineDashOffset = -V.t * 30; line(); g.strokeStyle = col; g.lineWidth = 5 * ui; g.stroke(); g.setLineDash([]);
      const [ex, ey] = pts[pts.length - 1], [bx, by] = pts[Math.max(0, pts.length - 3)], an = Math.atan2(ey - by, ex - bx);
      g.beginPath(); g.moveTo(ex - Math.cos(an - 0.6) * 13 * ui, ey - Math.sin(an - 0.6) * 13 * ui); g.lineTo(ex, ey); g.lineTo(ex - Math.cos(an + 0.6) * 13 * ui, ey - Math.sin(an + 0.6) * 13 * ui);
      g.strokeStyle = 'rgba(10,10,14,.6)'; g.lineWidth = 7 * ui; g.stroke(); g.strokeStyle = col; g.lineWidth = 3.5 * ui; g.stroke();
      const ph = (V.t / 2.2) % 1, f = Math.min(1, Math.max(0, (ph - 0.15) / 0.65)) * (pts.length - 1), i0 = Math.min(pts.length - 2, Math.floor(f)), u = f - i0;
      const hx = pts[i0][0] + (pts[i0 + 1][0] - pts[i0][0]) * u, hy = pts[i0][1] + (pts[i0 + 1][1] - pts[i0][1]) * u;
      g.globalAlpha = Math.min(1, ph * 8, (1 - ph) * 6);
      g.beginPath(); g.arc(hx, hy, (ph < 0.15 ? 13 - ph * 30 : 8.5) * ui, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 3 * ui; g.strokeStyle = col; g.stroke();
      g.globalAlpha = 1;
    }
    // hurt invaders
    for (const u of b.units) {
      if (u.hp >= u.max || u.hp <= 0) continue;
      const o = V.bodies.get(u.id); if (!o) continue;
      R.project(o.x, o.y + o.s * (u.d.mass > 5 ? 4.6 : 2.6), o.z, P);
      const w = (u.d.mass > 5 ? 54 : 22) * ui, k = u.hp / u.max;
      g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(P[0] - w / 2 - 1, P[1] - 1, w + 2, 5);
      g.fillStyle = u.frozen > 0 ? '#8fd8ff' : '#ff5a40'; g.fillRect(P[0] - w / 2, P[1], w * k, 3);
    }
    // foundries
    for (const f of b.forges) {
      if (f.dead) continue;
      R.project(f.x, b.sim.sites.forges[f.i] + 12.5, f.y, P);
      if (P[2] < 0) continue;
      const w = 104 * ui, h = 9 * ui, x = Math.round(P[0] - w / 2), y = Math.round(Math.max(40, P[1])), k = f.hp / f.max;
      let st = this.flags.get(f.i); if (!st) this.flags.set(f.i, st = { lag: k, t: 0, last: k });
      if (k < st.last) st.t = F.barLagS; st.last = k; if (k > st.lag) st.lag = k;
      if ((st.t -= dt) < 0) st.lag = Math.max(k, st.lag - dt * 0.5);
      g.fillStyle = 'rgba(12,10,10,.8)'; g.fillRect(x - 2, y - 2, w + 4, h + 4);
      g.fillStyle = '#ffe0b0'; g.fillRect(x, y, w * st.lag, h);
      g.fillStyle = f.ward > 0 ? '#8a6a78' : '#f0602e'; g.fillRect(x, y, w * k, h);
      g.fillStyle = 'rgba(12,10,10,.9)'; for (let i = 1; i < f.plates; i++) g.fillRect(x + w * i / f.plates - 1, y - 2, 2, h + 4);
      if (Math.abs(f.heat) > 0.08 || f.chillMark > 0 || f.hotMark > 0) {
        const hk = f.chillMark > 0 ? -1 : f.hotMark > 0 ? 1 : Math.max(-1, Math.min(1, f.heat / 0.6));
        g.fillStyle = 'rgba(12,10,10,.8)'; g.fillRect(x - 2, y + h + 2, w + 4, 6);
        g.fillStyle = hk < 0 ? '#7fd0ff' : '#ffa040'; g.fillRect(hk < 0 ? x + w / 2 + hk * w / 2 : x + w / 2, y + h + 3, Math.abs(hk) * w / 2, 4);
      }
      text(f.name, P[0], y - 11 * ui, '#ffe8d0', 14, '400', 'Zen, serif');
      const sub = f.ward > 0 ? `Warded ${Math.ceil(f.ward)}s` : f.hurtBy ? `${HURT_TEXT[f.hurtBy]}!` : `${WEAK_IC[f.hint] || ''} ${WEAK_TEXT[f.hint] || ''}`;
      text(sub, P[0], y + h + 17 * ui, f.ward > 0 ? '#e0b0c8' : f.hurtBy ? '#ffcf70' : WEAK_COL[f.hint] || '#f0e6d0', 13);
      if (f.resist && f.ward <= 0 && !f.hurtBy) text(`Resists ${HURT_TEXT[f.resist]?.toLowerCase()}`, P[0], y + h + 32 * ui, '#c8a0a0', 12);
    }
    // allies
    if (b.players.size > 1) for (const p of b.players.values()) {
      if (p.id === me) continue; const w = V.wisps.get(p.id); if (!w) continue;
      R.project(w.x, w.y + 5.5, w.z, P); text(`${SLOT_MARK[p.slot % 4]} ${p.name || ''}`, P[0], P[1], SLOT_CSS[p.slot % 4], 13);
    }
    // floaters
    this.floats = this.floats.filter(f => (f.t += dt) < 1.5);
    for (const f of this.floats) {
      if (f.t < 0) continue;
      R.project(f.x, V.gy(f.x, f.y) + f.z, f.y, P);
      const pop = f.t < 0.15 ? 1 + (0.15 - f.t) * 3 : 1;
      g.globalAlpha = Math.min(1, (1.5 - f.t) * 2.5);
      text(f.text, Math.max(50, Math.min(this.w - 50, P[0])), P[1] - f.t * 26 - f.k * 16, f.col, 15 * f.size * pop, f.size > 1.05 ? '400' : '700', f.size > 1.05 ? 'Zen, serif' : 'Sans, system-ui');
    }
    g.globalAlpha = 1;
  }
}
