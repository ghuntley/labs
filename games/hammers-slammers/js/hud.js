// Heads-up display. Text stays at the edges; the middle of the view only carries markers.
import { T } from '../core/tuning.js';
import { clamp, wrap, yawTo, fwdX, fwdZ } from '../core/util.js';

const $ = id => document.getElementById(id);
export const fmt = n => Math.round(n).toLocaleString('en-US');
const SLOTS = ['fire', 'alt', 'jink', 'sweep', 'arty'];
const _p = { x: 0, y: 0, vis: false };

export class Hud {
  constructor(prefs) {
    this.prefs = prefs; this.cv = $('marks'); this.g = this.cv.getContext('2d'); this.rg = $('radar').getContext('2d');
    this.cache = {}; this.slots = {}; this.pads = {};
    for (const a of SLOTS) {
      const d = document.createElement('div'); d.className = 'slot'; d.innerHTML = '<kbd></kbd><b></b><i></i>'; $('br').append(d); this.slots[a] = d; this.pads[a] = $('t-' + a);
    }
    this.hurts = []; this.reset();
  }
  reset() { this.cache = {}; this.ghost = 1; this.ghostT = 0; this.hitT = 0; this.killT = 0; this.hurts = []; this.alertT = 0; this.capT = 0; this.score = 0; $('feed').replaceChildren(); $('crew').replaceChildren(); this.sub(null); this.text('hint', ''); this.text('caption', ''); $('alert').className = ''; this.glow(null); }
  text(id, s) { if (this.cache[id] !== s) { this.cache[id] = s; $(id).textContent = s; } }
  bar(el, v) { el.style.setProperty('--v', clamp(v, 0, 1).toFixed(3)); }
  // Small screens stack the panels in columns so that none can overlap or drift into the middle.
  arrange() {
    const w = this.w, h = this.h, touch = document.body.classList.contains('touch');
    const lay = h <= 520 && w > h ? 'wide' : h >= w && (w <= 760 || (touch && w <= 1100)) ? 'tall' : 'full';
    const key = lay + touch; if (key === this.lay) return; this.lay = key;
    const hud = $('hud'); hud.dataset.lay = lay;
    const put = (id, parent, before = null) => $(parent).insertBefore($(id), before);
    put('alert', 'hud'); put('dock', 'hud'); put('sub', 'dock');
    if (lay === 'full') { put('bl', 'hud', $('br')); put('feed', 'tr'); }
    else if (lay === 'tall') { put('bl', 'dock'); put('feed', 'dock', $('hint')); put('sub', 'head'); put('alert', 'dock', $('hint')); }
    else { put('bl', 'colC'); put('alert', 'colC'); put('feed', 'colL'); }
  }
  resize(w, h) { const k = Math.min(devicePixelRatio || 1, 2); this.w = w; this.h = h; this.k = k; this.cv.width = Math.round(w * k); this.cv.height = Math.round(h * k); this.arrange(); }

  setup(S, keys, title) {
    this.reset(); const car = S.player.main.w.kind === 'auto';
    this.text('chap', title); this.text('vehname', S.player.name || (car ? 'Combat car' : 'Hull'));
    const names = { fire: car ? 'Tribarrel' : 'Main gun', alt: car ? 'Missiles' : 'Tribarrel', jink: 'Jink', sweep: 'Sweep', arty: 'Barrage' };
    for (const a of SLOTS) { this.slots[a].querySelector('b').textContent = names[a]; this.slots[a].querySelector('kbd').textContent = keys[a]; const off = (a === 'arty' && S.m.noArty) || ((a === 'fire' || a === 'alt') && S.holdFire); this.slots[a].hidden = off; this.pads[a].hidden = off; }
    this.pads.alt.firstChild.textContent = car ? 'Missile' : 'Tri';
    this.score = S.stats.score; this.shown = null; this.shownT = 0; this.g0 = undefined;
    const ob = S.objective(); this.text('goal', ob?.text || S.ph?.goal || ''); this.text('info', ob?.info || ''); this.text('score', fmt(this.score)); const hp = clamp(S.player.hp / S.player.maxHp, 0, 1); this.ghost = this.lastHp = hp; this.text('hullv', Math.ceil(hp * 100) + '%'); this.mark(S, this.score, hp);
  }
  mark(S, score, hp) { const D = $('hud').dataset; D.score = Math.round(score); D.hp = Math.ceil(hp * 100); D.goal = S.st?.k || ''; }
  feed(t, color) { const f = $('feed'), d = document.createElement('div'); d.textContent = t; if (color) d.style.color = color; f.append(d); while (f.children.length > 5) f.firstChild.remove(); setTimeout(() => d.remove(), 3600); }
  sub(l) { const s = $('sub'); const on = !!l && this.prefs.subtitles; s.classList.toggle('on', on); if (on) { s.firstChild.textContent = l.n; s.lastChild.textContent = l.x; } }
  alert(t, sec = 1.5, info = false) { this.text('alert', t); $('alert').className = 'on' + (info ? ' info' : ''); this.alertT = sec; }
  caption(t) { if (!this.prefs.captions) return; this.text('caption', `[${t}]`); this.capT = 2.5; }
  deny(a) { const s = this.slots[a]; if (!s) return; s.classList.remove('deny'); void s.offsetWidth; s.classList.add('deny'); }
  glow(a) { for (const k of SLOTS) { this.slots[k].classList.toggle('glow', k === a); this.pads[k].classList.toggle('glow', k === a); } }

  event(e, S) {
    const P = S.player;
    switch (e.t) {
      case 'hit': if (e.u.isPlayer) { if (e.src && e.amt > 2) { const a = yawTo(e.src.x - P.x, e.src.z - P.z); const h = this.hurts.find(q => Math.abs(wrap(q.a - a)) < 0.4); if (h) { h.t = 1; h.a = a; } else this.hurts.push({ a, t: 1 }); } }
        else if (e.src?.isPlayer && !e.pd) { this.hitT = 0.15; if (e.amt > 30 && !e.splash && !e.u.def.soft && e.u.def.drive !== 'fixed') { if (e.face === 2) this.feed('Rear armor hit', '#ffd27a'); else if (e.face === 0 && !this.toldFront) { this.toldFront = true; this.feed('Front armor is thick. Flank them.', '#ccc'); } } }
        if (e.u.isPlayer && e.hullDown) this.feed('Hull down: cover took the hit', '#8fdc7a');
        break;
      case 'kill': if (e.src?.isPlayer && e.u.team === 1) { this.killT = 0.4; this.feed(`${e.u.def.name} ${e.u.def.soft ? 'driven off' : 'destroyed'}${S.streak > 1 ? ` ×${S.streak}` : ''}`, '#ffd27a'); } else if (e.u.ally) this.feed(`${e.u.name || 'Ally'} knocked out`, '#ff8a70'); else if (e.u.convoy) this.feed('Convoy vehicle lost', '#ff8a70'); break;
      case 'captured': this.feed('Vehicle stopped, passenger safe', '#8fdc7a'); break;
      case 'surrender': this.feed(`${e.u.def.name} surrendered`, '#9fd0ff'); break;
      case 'jink': if (e.perfect) this.feed('Perfect dodge +50', '#6fd8ff'); break;
      case 'intercept': if (e.s.team === 1) this.feed('Intercepted', '#6fd8ff'); break;
      case 'ads': if (e.u.isPlayer) this.feed('Defence strip stopped a missile', '#6fd8ff'); break;
      case 'deny': this.deny({ hold: 'fire', heat: 'fire', noarty: 'arty' }[e.what] || e.what); if (e.what === 'hold') this.alert('Weapons hold', 1.5, true); break;
      case 'checkfire': this.alert(e.shrine ? 'Check fire: shrine' : 'Check fire: noncombatants', 1.6, true); break;
      case 'overheat': this.alert('Gun overheated', 1.8); break;
      case 'launch': if (e.warn) { this.alert('Missile inbound', 1.4); this.caption('missile launch'); } break;
      case 'telegraph': if (e.g.w.heavy) this.caption('heavy gun charging'); break;
      case 'arty': this.feed(e.flak ? 'Barrage called. Enemy calliopes will thin it.' : 'Fire mission away', '#6fd8ff'); break;
      case 'found': this.feed(`${e.n} contact${e.n > 1 ? 's' : ''} revealed`, '#6fd8ff'); break;
      case 'secured': this.feed('Site secured +100', '#8fdc7a'); break;
      case 'mines': this.alert('Minefield ahead', 2); break;
      case 'wave': if (e.reinf) this.alert('Reinforcements inbound', 2); break;
      case 'phase': { const g = $('goal'); g.classList.remove('flash'); void g.offsetWidth; g.classList.add('flash'); break; }
      case 'phaseDone': if (!e.last) this.alert('Objective complete', 2, true); break;
    }
  }

  update(dt, S, V, aim) {
    const P = S.player, ob = S.objective();
    if (ob) {
      this.text('goal', ob.text); this.text('info', S.st.away ? 'Return to the zone' : ob.info);
      $('goalbar').hidden = ob.prog < 0; if (ob.prog >= 0) this.bar($('goalbar').firstChild, ob.prog);
      $('wardrow').hidden = ob.hp === undefined; if (ob.hp !== undefined) this.bar($('wardbar'), ob.hp);
    }
    const hp = clamp(P.hp / P.maxHp, 0, 1);
    if (hp < (this.lastHp ?? 1) - 0.001) this.ghostT = 0.4; this.lastHp = hp;
    if ((this.ghostT -= dt) <= 0 || hp > this.ghost) this.ghost = hp > this.ghost ? hp : Math.max(hp, this.ghost - dt * 0.8);
    this.bar($('hullbar'), hp); this.bar($('hullghost'), this.ghost); this.text('hullv', Math.ceil(hp * 100) + '%');
    $('hullbar').parentNode.className = 'bar hull' + (hp < 0.3 ? ' low' : hp < 0.6 ? ' mid' : '');
    if (this.cache.ads !== P.ads) { this.cache.ads = P.ads; $('ads').innerHTML = 'Defence ' + Array.from({ length: T.adsCharges }, (_, i) => `<i class="${i < P.ads ? 'on' : ''}"></i>`).join(''); }
    this.text('speed', Math.round(Math.abs(P.speed) * 3.6) + ' km/h');
    const target = this.scoreOverride ?? S.stats.score;
    if (target - this.score > 40 && !this.bumped) { const s = $('score'); s.classList.remove('bump'); void s.offsetWidth; s.classList.add('bump'); this.bumped = 0.4; }
    this.bumped = Math.max(0, (this.bumped || 0) - dt);
    this.score = Math.abs(target - this.score) < 2 ? target : this.score + (target - this.score) * Math.min(1, dt * 8);
    this.text('score', fmt(this.score)); this.mark(S, target, hp);

    const gun = g => g.lock > 0 ? [g.heat, 'over'] : g.w.kind === 'auto' ? [1 - g.heat, g.heat > 0.7 ? 'hot' : ''] : g.cd > 0 ? [1 - g.cd / g.w.cd, 'cool'] : [1, g.heat > 0.6 ? 'hot' : ''];
    const cd = (v, m) => (v > 0 ? [1 - v / m, 'cool'] : [1, '']);
    const st = { fire: gun(P.main), alt: gun(P.alt), jink: cd(P.jinkCd, T.jinkCooldownSec), sweep: cd(P.sweepCd, T.sweepCooldownSec), arty: cd(P.artyCd, T.artyCooldownSec) };
    for (const a of SLOTS) { const [v, c] = st[a]; if (a === 'arty' && !S.m.noArty) this.slots.arty.hidden = this.pads.arty.hidden = S.noArty; for (const el of [this.slots[a], this.pads[a]]) { if (el._c !== c) { el.classList.remove('cool', 'hot', 'over'); if (c) el.classList.add(c); el._c = c; } } this.bar(this.slots[a], v); this.pads[a].style.setProperty('--c', (1 - clamp(v, 0, 1)).toFixed(2)); }

    const t = aim.target && !aim.target.isShot && aim.target.alive ? aim.target : null;
    if (t) { this.shown = t; this.shownT = 2; } else this.shownT -= dt;
    const sh = this.shownT > 0 && this.shown?.alive ? this.shown : null;
    $('tgt').hidden = !sh;
    if (sh) { this.text('tgtname', sh.def.name + (sh.marked > 0 ? ' ◆' : '')); this.text('tgtdist', Math.round(Math.hypot(sh.x - P.x, sh.z - P.z)) + ' m'); this.bar($('tgtbar'), sh.hp / sh.maxHp); }

    // threat warning
    let threat = null; for (const u of S.units) if (u.alive && u.team === 1) for (const g of u.guns) if (g.tele > 0 && g.tgt === P && !g.dodged && g.w.kind !== 'missile' && (!threat || g.w.heavy)) threat = g;
    if (threat && (this.alertT <= 0 || this.cache.alert?.startsWith('Targeted'))) this.alert(threat.w.heavy ? 'Targeted · heavy gun · jink!' : 'Targeted · jink', 0.15);
    if (this.alertT > 0 && (this.alertT -= dt) <= 0) $('alert').className = '';
    if (this.capT > 0 && (this.capT -= dt) <= 0) this.text('caption', '');
    this.hitT -= dt; this.killT -= dt;
    this.draw(dt, S, V, aim, ob);
    if ((this.rt = (this.rt || 0) - dt) <= 0) { this.rt = 0.05; this.radar(S, V, ob); }
  }

  draw(dt, S, V, aim, ob) {
    const g = this.g, W = this.w, H = this.h, P = S.player, yaw = V.cam.yaw;
    g.setTransform(this.k, 0, 0, this.k, 0, 0); g.clearRect(0, 0, W, H); g.lineJoin = 'round';
    const edge = (x, z, col, size, shape) => {
      const a = wrap(yawTo(x - P.x, z - P.z) - yaw), rx = W * 0.5 - 26, ry = H * 0.5 - 26, sx = -Math.sin(a), sy = -Math.cos(a);
      const k = 1 / Math.max(Math.abs(sx) / rx, Math.abs(sy) / ry), px = W / 2 + sx * k, py = H / 2 + sy * k;
      g.save(); g.translate(px, py); g.rotate(Math.atan2(sy, sx)); g.fillStyle = col; g.strokeStyle = 'rgba(0,0,0,.7)'; g.lineWidth = 2;
      g.beginPath(); if (shape === 'd') { g.moveTo(size, 0); g.lineTo(0, size * 0.8); g.lineTo(-size, 0); g.lineTo(0, -size * 0.8); } else { g.moveTo(size, 0); g.lineTo(-size * 0.7, size * 0.8); g.lineTo(-size * 0.3, 0); g.lineTo(-size * 0.7, -size * 0.8); }
      g.closePath(); g.stroke(); g.fill(); g.restore();
    };
    const onScreen = p => p.vis && p.x > 0 && p.x < W && p.y > 0 && p.y < H;
    const fpx = H / (2 * Math.tan(V.R.cam.fov * Math.PI / 360));
    for (const u of S.units) {
      if (!u.alive || u.isPlayer || u.hidden) continue;
      const d = Math.hypot(u.x - P.x, u.z - P.z); if (d > 700) continue;
      const tele = u.team === 1 && u.guns.some(q => q.tele > 0 && q.tgt === P);
      V.project(u.x, S.center(u), u.z, _p);
      if (!onScreen(_p)) { if (tele) edge(u.x, u.z, '#ff4a30', 13); else if (u.quarry || (u.site && !u.taken)) edge(u.x, u.z, '#e8b23a', 9, 'd'); continue; }
      const s = clamp(u.r / Math.max(d, 1) * fpx, 7, 90), x = _p.x, y = _p.y;
      if (u.team === 1) {
        if (u.ai.mode === 'rout') continue;
        const sel = aim.target === u, top = y - s - 8;
        g.fillStyle = tele ? '#fff' : u.quarry ? '#e8b23a' : '#ff5a40'; g.strokeStyle = 'rgba(0,0,0,.75)'; g.lineWidth = 2;
        g.beginPath(); const m = u.def.boss ? 8 : 5.5; g.moveTo(x - m, top - m); g.lineTo(x + m, top - m); g.lineTo(x, top); g.closePath(); g.stroke(); g.fill();
        if (u.marked > 0) { g.strokeStyle = '#6fd8ff'; g.lineWidth = 1.5; g.strokeRect(x - m - 3, top - m - 3, m * 2 + 6, m + 6); }
        if (u.hp < u.maxHp || sel) { const w = clamp(s * 1.6, 26, 70); g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(x - w / 2 - 1, top - m - 10, w + 2, 5); g.fillStyle = '#ff5a40'; g.fillRect(x - w / 2, top - m - 9, w * clamp(u.hp / u.maxHp, 0, 1), 3); }
        if (sel || tele) {
          const r = Math.max(s, 12) + (tele ? 4 + 3 * Math.sin(S.time * 30) : 3), c = r * 0.45; g.strokeStyle = tele ? '#ff4a30' : '#ffd27a'; g.lineWidth = 2; g.beginPath();
          for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.moveTo(x + i * r, y + j * (r - c)); g.lineTo(x + i * r, y + j * r); g.lineTo(x + (i * (r - c)), y + j * r); } g.stroke();
        }
      } else if (u.protected || u.ward) { // shield
        const top = y - s - 10; g.fillStyle = '#bfe0ff'; g.strokeStyle = 'rgba(0,0,0,.75)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 6, top - 12); g.lineTo(x + 6, top - 12); g.lineTo(x + 6, top - 6); g.lineTo(x, top); g.lineTo(x - 6, top - 6); g.closePath(); g.stroke(); g.fill();
      } else if (u.def.marker) { if (u.site && !u.taken) this.diamond(x, y - s - 12, '#e8b23a', 8); }
      else if (u.team === 0) {
        const top = y - s - 8; g.fillStyle = u.color || (u.convoy ? '#e8b23a' : '#8fdc7a'); g.strokeStyle = 'rgba(0,0,0,.7)'; g.lineWidth = 2; g.beginPath(); g.arc(x, top - 4, u.remote ? 5 : 3.5, 0, 7); g.stroke(); g.fill();
        if ((u.convoy || u.remote) && u.hp < u.maxHp) { g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x - 15, top - 14, 30, 4); g.fillStyle = '#8fdc7a'; g.fillRect(x - 15, top - 14, 30 * u.hp / u.maxHp, 4); }
      }
    }
    for (const s of S.shots) {
      if (!s.alive || s.team !== 1 || s.kind === 'shell') continue;
      V.project(s.x, s.y, s.z, _p);
      if (!onScreen(_p)) { if (s.kind === 'lob' || s.tgt === P) edge(s.x, s.z, '#ff9a40', 9); continue; }
      g.strokeStyle = aim.target === s ? '#ffd27a' : '#ff9a40'; g.lineWidth = 2; g.beginPath(); g.arc(_p.x, _p.y, s.kind === 'lob' ? 13 : 8, 0, 7); g.stroke();
    }
    if (ob && !ob.none && ob.k !== 'fight' && ob.k !== 'sky' && ob.k !== 'chase' && Math.hypot(ob.x - P.x, ob.z - P.z) > 30) {
      V.project(ob.x, S.world.surf(ob.x, ob.z) + 14, ob.z, _p);
      if (onScreen(_p)) this.diamond(_p.x, _p.y, '#e8b23a', 10); else edge(ob.x, ob.z, '#e8b23a', 12, 'd');
    }
    // damage direction
    this.hurts = this.hurts.filter(h => (h.t -= dt * 0.9) > 0);
    for (const h of this.hurts) { const a = -wrap(h.a - yaw) - Math.PI / 2, r = Math.min(W, H) * 0.3; g.strokeStyle = `rgba(255,60,40,${h.t * 0.85})`; g.lineWidth = 7; g.beginPath(); g.arc(W / 2, H / 2, r, a - 0.25, a + 0.25); g.stroke(); }
    // reticle
    if (P.alive && aim.show !== false && !S.holdFire) {
      const x = aim.sx ?? W / 2, y = aim.sy ?? H / 2, G = P.main, ready = G.cd <= 0 && G.lock <= 0;
      g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.45)'; this.cross(x, y); g.lineWidth = 2; g.strokeStyle = aim.target ? '#ffb347' : 'rgba(255,255,255,.9)'; this.cross(x, y);
      const f = G.w.kind === 'auto' ? G.heat : G.lock > 0 ? 1 : clamp(1 - G.cd / G.w.cd, 0, 1);
      if (G.w.kind === 'auto' ? f > 0.02 : !ready) { g.strokeStyle = G.lock > 0 ? '#ff5a40' : G.w.kind === 'auto' ? (f > 0.7 ? '#ffb347' : '#6fd8ff') : 'rgba(255,255,255,.7)'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 20, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2); g.stroke(); }
      if (!P.onTarget) { const d = Math.hypot(aim.x - P.x, aim.z - P.z); V.project(P.x + fwdX(P.tyaw) * d, aim.y, P.z + fwdZ(P.tyaw) * d, _p); if (_p.vis) { g.strokeStyle = 'rgba(111,216,255,.8)'; g.lineWidth = 2; g.beginPath(); g.arc(_p.x, _p.y, 6, 0, 7); g.stroke(); } }
      const hm = this.killT > 0 ? 1 : this.hitT > 0 ? 0.6 : 0;
      if (hm) { g.strokeStyle = this.killT > 0 ? '#ff5a40' : '#fff'; g.lineWidth = this.killT > 0 ? 3.5 : 2; const a = 7, b = 7 + 9 * hm; g.beginPath(); for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { g.moveTo(x + i * a, y + j * a); g.lineTo(x + i * b, y + j * b); } g.stroke(); }
    }
  }
  cross(x, y) { const g = this.g; g.beginPath(); for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(x + i * 6, y + j * 6); g.lineTo(x + i * 14, y + j * 14); } g.moveTo(x + 1, y); g.arc(x, y, 1, 0, 7); g.stroke(); }
  diamond(x, y, c, s) { const g = this.g; g.fillStyle = c; g.strokeStyle = 'rgba(0,0,0,.75)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s * 0.75, y); g.lineTo(x, y + s); g.lineTo(x - s * 0.75, y); g.closePath(); g.stroke(); g.fill(); }

  radar(S, V, ob) {
    const g = this.rg, P = S.player, C = 120, R = 450, k = (C - 8) / R, yaw = V.cam.yaw, c = Math.cos(yaw), s = Math.sin(yaw);
    const at = (x, z, clampIt) => { const dx = x - P.x, dz = z - P.z; let a = (dx * c - dz * s) * k, b = (dx * s + dz * c) * k; const l = Math.hypot(a, b); if (l > C - 10) { if (!clampIt) return null; a *= (C - 10) / l; b *= (C - 10) / l; } return [C + a, C + b]; };
    g.clearRect(0, 0, 240, 240); g.save(); g.beginPath(); g.arc(C, C, C - 2, 0, 7); g.clip();
    g.strokeStyle = 'rgba(232,178,58,.18)'; g.lineWidth = 1.5; for (const r of [40, 80]) { g.beginPath(); g.arc(C, C, r, 0, 7); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,.06)'; g.beginPath(); g.moveTo(C, C); g.arc(C, C, C, -Math.PI / 2 - 0.7, -Math.PI / 2 + 0.7); g.fill();
    g.strokeStyle = 'rgba(236,230,214,.22)'; g.lineWidth = 4; g.beginPath();
    S.world.road.forEach((p, i) => { if (i % 3) return; const dx = p.x - P.x, dz = p.z - P.z; g.lineTo(C + (dx * c - dz * s) * k, C + (dx * s + dz * c) * k); }); g.stroke();
    if (ob && (ob.zone || ob.area) && !ob.none) { const dx = S.st.A.x - P.x, dz = S.st.A.z - P.z; g.strokeStyle = ob.area ? 'rgba(111,216,255,.6)' : 'rgba(232,178,58,.7)'; g.lineWidth = 2; g.beginPath(); g.arc(C + (dx * c - dz * s) * k, C + (dx * s + dz * c) * k, (ob.zone || ob.area) * k, 0, 7); g.stroke(); }
    for (const u of S.units) {
      if (!u.alive || u.isPlayer || u.hidden || u.taken) continue; const p = at(u.x, u.z, u.team === 1 && !u.optional); if (!p) continue;
      const r = u.def.boss ? 7 : u.def.soft ? 3.5 : 5;
      if (u.team === 1) { g.fillStyle = u.quarry ? '#e8b23a' : '#ff5a40'; g.fillRect(p[0] - r, p[1] - r, r * 2, r * 2); }
      else { g.fillStyle = u.color || (u.protected ? '#bfe0ff' : u.def.marker || u.convoy ? '#e8b23a' : '#8fdc7a'); g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill(); }
    }
    if (ob && !ob.none) { const p = at(ob.x, ob.z, true); g.strokeStyle = '#e8b23a'; g.lineWidth = 3; g.beginPath(); g.arc(p[0], p[1], 9, 0, 7); g.stroke(); }
    g.translate(C, C); g.rotate(-wrap(P.yaw - yaw)); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -10); g.lineTo(7, 8); g.lineTo(0, 4); g.lineTo(-7, 8); g.fill();
    g.restore();
  }
}
