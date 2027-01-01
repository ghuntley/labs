// Cockpit overlay: DOM readouts plus a 2D canvas for markers in the world.
import { T } from '../core/tuning.js';
import { ST, tierOf } from '../core/battle.js';
import { LIVERIES } from './sim.js';

const $ = id => document.getElementById(id);
const fmt = n => Math.round(n).toLocaleString('en-US');
const css = c => `rgb(${c.map(v => Math.round(80 + v * 175)).join(',')})`;
const FONT = 'Saira, "Arial Narrow", sans-serif';

const CHATTER = {
  start: [['Control', 'Red Squadron, you are cleared to engage. Lock S-foils in attack position.'], ['Rook', 'Right behind you, lead. Let\'s light them up.']],
  coast: [null, ['Control', 'Bombers inbound on the cruiser Resolute. Stop them before they break through!'], ['Vesper', 'Those frigates are holding the blockade. Tear out their guns and bridges.']],
  drift: [null, ['Control', 'Picket frigates ahead. Their bridges are exposed. Hit them hard.'], ['Rook', 'Aces dropping out of the rings. Watch for seekers!']],
  orbit: [null, ['Control', 'Target the shield generators on the command tower.'], ['Control', 'Shields are down! All wings, concentrate fire on the bridge!']],
  gap: [['Rook', 'That\'s the way! Regroup on me.'], ['Vesper', 'Scratch one wave. Reloading torpedoes.'], ['Control', 'Good work, squadron. Stand by for new orders.']],
  kill: [['Rook', 'Nice shooting!'], ['Vesper', 'Beautiful. Save some for us.'], ['Rook', 'You\'re on fire today, lead.']],
  cap: [['Vesper', 'Direct hit! She\'s breaking up!']],
  threat: [['Rook', 'Lead, you\'ve got one on your tail!'], ['Vesper', 'Check six! Fighter behind you.']],
  low: [['Vesper', 'Your hull\'s torn up. Break off and let your shields recover.']],
};

export class Hud {
  constructor(view) {
    this.view = view; this.c = $('hudc'); this.g = this.c.getContext('2d');
    this.el = {}; for (const e of document.querySelectorAll('#hud [id], #t-torps')) this.el[e.id] = e;
    this.cache = {}; this.o = {}; this.o2 = {}; this.L = { x: 0, y: 0, z: 0 };
    this.radioOn = true; this.scale = 1;
    $('torps').innerHTML = '<i></i>'.repeat(T.torpedoMax);
    this.reset();
  }
  reset() {
    this.shown = 0; this.lag = 1; this.lagT = 0; this.hitT = 0; this.killT = 0; this.marks = []; this.pops = []; this.timers = {}; this.radioCd = 0; this.queue = []; this.lastRadio = {};
    for (const k of ['banner', 'radio', 'hint', 'warn']) this.el[k].classList.remove('on');
    this.el.feed.textContent = ''; this.el.warn.textContent = ''; this.cache = {}; this.el.debrief.hidden = true; this.n = 0;
  }
  resize(w, h) { const d = Math.min(devicePixelRatio || 1, 2); this.w = w; this.h = h; this.dpr = d; this.c.width = Math.round(w * d); this.c.height = Math.round(h * d); }
  clear() { this.g.setTransform(1, 0, 0, 1, 0, 0); this.g.clearRect(0, 0, this.c.width, this.c.height); }
  text(id, v) { if (this.cache[id] !== v) { this.cache[id] = v; this.el[id].textContent = v; } }
  bar(id, v) { v = Math.round(Math.max(0, Math.min(1, v)) * 200) / 200; if (this.cache[id] !== v) { this.cache[id] = v; this.el[id].style.setProperty('--v', v); } }
  cls(id, c, on) { const k = id + '.' + c; if (this.cache[k] !== on) { this.cache[k] = on; this.el[id].classList.toggle(c, on); } }
  showFor(id, s) { this.el[id].classList.remove('on'); void this.el[id].offsetWidth; this.el[id].classList.add('on'); this.timers[id] = s; }

  banner(k, t, s, dur = 3.5) { this.el.bkicker.textContent = k; this.el.btitle.textContent = t; this.el.bsub.textContent = s; this.showFor('banner', dur); }
  hint(html, dur = 5) { if (!html) { this.el.hint.classList.remove('on'); return; } this.el.hint.innerHTML = html; this.showFor('hint', dur); }
  say(line, force) {
    if (!this.radioOn || !line) return;
    if (this.radioCd > 0 && !force) return;
    const e = this.el.radio; e.textContent = ''; const b = document.createElement('b'); b.textContent = line[0]; e.append(b, line[1]);
    this.showFor('radio', 3.6); this.radioCd = 5;
  }
  chatter(k, gap = 20) { const now = this.clock || 0; if (now - (this.lastRadio[k] ?? -99) < gap) return; this.lastRadio[k] = now; const l = CHATTER[k]; this.say(l[this.n++ % l.length]); }
  feed(txt, pts, cls = '') {
    const d = document.createElement('div'); d.className = cls; d.textContent = txt;
    if (pts) { const b = document.createElement('b'); b.textContent = '+' + fmt(pts); d.append(b); }
    this.el.feed.prepend(d); while (this.el.feed.children.length > 5) this.el.feed.lastChild.remove();
    (this.feeds ||= []).push({ d, t: 2.7 });
  }
  nameOf(g, slot) { for (const r of g.view.p) if (r[1] === slot) return r[0] === g.seat ? 'You' : g.mates.get(r[0])?.name || 'Wingman'; return 'Wingman'; }

  handle(g, e) {
    const S = g.S;
    switch (e.type) {
      case 'stage': this.shown = 0; this.banner(`Battle ${g.si + 1} of 3${tierOf(g.n) ? ' · Veteran ' + tierOf(g.n) : ''}`, S.name, S.sub, 3.6); this.say(CHATTER.start[g.n % 2], true); break;
      case 'phase':
        if (e.st === ST.FIGHT && e.prev !== ST.FIGHT) { const ph = S.phases[e.ph]; if (e.ph > 0 || e.prev === ST.INTRO) { if (e.ph > 0) this.banner(`Objective ${e.ph + 1} of ${S.phases.length}`, ph.text, '', 2.8); } this.say(CHATTER[S.id][e.ph] || ['Control', ph.text + '.'], true); }
        if (e.st === ST.GAP) { this.banner('Objective complete', 'Area secure', 'Torpedoes reloaded · hull patched · +1 reserve fighter', 3); this.say(CHATTER.gap[this.n++ % 3], true); }
        break;
      case 'hit': this.hitT = 0.15; break;
      case 'blocked': if ((this.clock || 0) - (this.blockT || -9) > 4) { this.blockT = this.clock; this.feed(e.t.sub.phase > g.view.ph ? `${e.t.name} shielded` : 'Target shielded', 0, 'info'); } break;
      case 'kill':
        if (e.mine) {
          this.killT = 0.4; this.feed(e.t.name, e.pts, e.t.heavy ? 'big' : '');
          this.pops.push({ x: e.t.x, y: e.t.y, z: e.t.z, t: 0, s: '+' + fmt(e.pts) });
          if (e.saved >= 0) this.feed(`Saved ${this.nameOf(g, e.saved)}`, T.saveBonus, 'big');
          if (e.streak === 3 || e.streak === 6) this.chatter('kill');
        } else { if (e.savedMe) this.feed(`${this.nameOf(g, e.slot)} saved you`, 0, 'info'); else if (e.t.heavy) this.feed(`${this.nameOf(g, e.slot)} destroyed ${e.t.name}`, 0, 'info'); }
        break;
      case 'capDown': this.feed(e.cap.kind === 'destroyer' ? 'Star Destroyer destroyed' : 'Frigate destroyed', 0, 'big'); this.say(CHATTER.cap[0], true); break;
      case 'hurt': if (e.from) this.marks.push({ ...e.from, t: 0 }); if (g.p.hull < 35 && g.p.alive) this.chatter('low', 30); break;
      case 'evade': if (e.perfect) this.feed('Perfect dodge', T.perfectDodgeBonus, 'big'); break;
      case 'shieldDown': this.feed('Shields down', 0, 'info'); break;
      case 'overheat': this.feed('Cannons overheated', 0, 'info'); break;
      case 'peerJoin': this.feed(`${e.name} joined the squadron`, 0, 'info'); break;
      case 'peerLeave': this.feed(`${e.name} left`, 0, 'info'); break;
      case 'joined': this.feed('Linked with live squadron', 0, 'info'); break;
      case 'death': this.banner('Fighter lost', 'Shot down', `Destroyed by ${e.src}`, T.respawnS); break;
      case 'deny': { const el = e.what === 'torp' ? this.el.torps : e.what === 'evade' ? this.el.evadebar.parentNode : e.what === 'boost' ? this.el.boostbar.parentNode : this.el.heatbar.parentNode; el.animate?.([{ transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'none' }], 180); break; }
    }
  }

  update(g, dt, input) {
    this.clock = (this.clock || 0) + dt; this.radioCd -= dt;
    if (this.feeds?.length) this.feeds = this.feeds.filter(f => (f.t -= dt) > 0 || (f.d.remove(), false));
    for (const k in this.timers) if (this.timers[k] > 0 && (this.timers[k] -= dt) <= 0) this.el[k].classList.remove('on');
    const p = g.p, w = g.view, S = g.S, ph = S.phases[w.ph];
    // score rolls up
    const sc = g.score;
    if (sc !== this.shown) {
      if (sc > this.shown && !this.rolling) { const e = this.el.score; e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); }
      if (sc < this.shown) this.shown = sc; else { this.rolling = true; this.shown += Math.max(1, Math.ceil((sc - this.shown) * Math.min(1, dt * 10))); if (this.shown >= sc) { this.shown = sc; this.rolling = false; } }
    }
    this.text('score', fmt(this.shown));
    this.text('streak', p.streak > 1 ? `${p.streak} streak · ×${g.mult.toFixed(2).replace(/\.?0+$/, '')}` : '');
    this.text('sector', `${S.name} · ${w.ph + 1}/${S.phases.length}`);
    this.text('objective', w.st === ST.GAP ? 'Objective complete' : w.st === ST.WON ? 'Victory' : w.st === ST.LOST ? 'Battle lost' : ph.text);
    let frac = w.go ? w.pr / w.go : 0;
    if (ph.kind === 'strike' && w.st === ST.FIGHT) { let s = 0, n = 0; for (const t of g.targets.values()) if (t.sub && t.obj) { s += 1 - t.hp; n++; } if (n) frac = s / n; }
    this.bar('objbar', w.st === ST.GAP || w.st === ST.WON ? 1 : frac);
    this.text('objcount', w.st === ST.FIGHT || w.st === ST.INTRO ? `${Math.min(w.pr, w.go)} / ${w.go}` : '');
    const def = ph.kind === 'defend'; if (this.el.ally.hidden === def) this.el.ally.hidden = !def; if (def) this.bar('allybar', w.al / 100);

    this.bar('shieldbar', p.shield / T.shieldMax); this.text('shieldv', String(Math.ceil(p.shield)));
    const h = p.hull / T.hullMax; this.bar('hullbar', h); this.text('hullv', String(Math.ceil(p.hull)));
    if (h < this.lag) { if (this.lastH !== h) this.lagT = 0.4; this.lagT -= dt; if (this.lagT <= 0) this.lag = Math.max(h, this.lag - dt * 1.5); } else this.lag = h;
    this.lastH = h; this.bar('hulllag', this.lag);
    if (this.cache.low !== (h < 0.35)) { this.cache.low = h < 0.35; this.el.hullbar.parentNode.parentNode.classList.toggle('low', this.cache.low); }
    this.bar('boostbar', p.boost); this.text('speedv', String(Math.round(p.alive ? p.speed : 0)));
    this.bar('heatbar', w.oc > 0 ? 1 : p.heat); this.text('heatlabel', p.over > 0 ? 'Overheat' : w.oc > 0 ? 'Overcharged' : 'Cannons');
    if (this.cache.over !== (p.over > 0)) { this.cache.over = p.over > 0; this.el.heatbar.parentNode.parentNode.classList.toggle('over', this.cache.over); }
    this.bar('evadebar', 1 - Math.max(0, p.evadeCd) / T.evadeCooldownS);
    if (this.cache.torps !== p.torps) { this.cache.torps = p.torps; [...this.el.torps.children].forEach((c, i) => c.classList.toggle('on', i < p.torps)); this.el['t-torps'].textContent = p.torps; }
    const tb = this.el['t-torps'].parentNode, rd = p.lock >= 1 && p.torps > 0; if (this.cache.rd !== rd) { this.cache.rd = rd; tb.classList.toggle('ready', rd); }
    if (this.cache.lv !== w.lv) { this.cache.lv = w.lv; this.el.lives.innerHTML = '<svg viewBox="0 0 20 20"><path d="M3 5l14 10M17 5L3 15"/></svg>'.repeat(Math.min(w.lv, 6)) + `<span>${w.lv} in reserve</span>`; }
    this.bar('linkbar', w.oc > 0 ? w.oc / 10 / T.overchargeS : w.lk / T.linkMax); this.cls('linkbox', 'on', w.oc > 0); this.text('linklabel', w.oc > 0 ? 'Overcharge active' : 'Squadron charge');

    const key = w.p.map(r => r.join()).join('|') + g.mates.size;
    if (this.cache.sq !== key) {
      this.cache.sq = key; const ol = this.el.squad; ol.textContent = '';
      if (w.p.length > 1) for (const r of [...w.p].sort((a, b) => b[3] - a[3])) {
        const li = document.createElement('li'); li.style.setProperty('--c', css(LIVERIES[r[1] % 4])); if (r[0] === g.seat) li.className = 'me';
        const b = document.createElement('b'); b.textContent = fmt(r[3]); li.append(this.nameOf(g, r[1]), b); ol.append(li);
      }
    }

    let warn = '', sub = '';
    if (p.alive && w.st === ST.FIGHT) {
      if (g.incoming) { warn = 'Missile lock'; sub = this.evadeHint || 'Evade!'; }
      else if (p.oob > 0) { warn = 'Leaving the battle'; sub = 'Turning back'; }
      else if (p.warn) { warn = 'Pull up'; }
      else if (g.threat > 0) { this.chatter('threat', 25); }
    }
    if (this.cache.warn !== warn + sub) { this.cache.warn = warn + sub; const e = this.el.warn; e.textContent = warn; if (sub) { const s = document.createElement('small'); s.textContent = sub; e.append(s); } e.classList.toggle('on', !!warn); }
    const ds = this.el.score.parentNode.parentNode.dataset;
    const put = (k, v) => { v = String(v); if (ds[k] !== v) ds[k] = v; };
    put('score', sc); put('shown', this.shown); put('hull', Math.ceil(p.hull)); put('shield', Math.ceil(p.shield)); put('torps', p.torps); put('lives', w.lv);
    put('stage', g.n); put('st', w.st); put('ph', w.ph); put('kills', g.total.kills); put('squad', w.p.length); put('mates', g.mates.size); put('alive', p.alive ? 1 : 0);
    put('y', Math.round(p.pos.y)); put('foes', w.e.length);
    this.draw(g, dt, input);
  }

  draw(g, dt, input) {
    const c = this.g, V = this.view, p = g.p, W = this.w, H = this.h, o = this.o;
    this.clear(); c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.hitT -= dt; this.killT -= dt;
    const u = Math.max(0.75, Math.min(1.3, Math.min(W, H) / 800)) * this.scale;
    c.lineJoin = 'round'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.shadowColor = 'rgba(0,0,0,.7)'; c.shadowBlur = 3;
    const onScreen = o => !o.behind && Math.abs(o.nx) < 1 && Math.abs(o.ny) < 1;
    const fpx = H / 2 / Math.tan(V.R.cam.fov * Math.PI / 360);

    // edge arrow toward an off-screen point
    const arrow = (o, col, size, label) => {
      let x = o.nx, y = -o.ny; if (o.behind && Math.hypot(x, y) < 0.01) y = 1;
      const a = Math.atan2(y * H, x * W), rx = W * 0.5 - 50 * u, ry = H * 0.5 - 60 * u;
      const k = 1 / Math.max(Math.abs(Math.cos(a)) / rx, Math.abs(Math.sin(a)) / ry);
      const px = W / 2 + Math.cos(a) * k * 0.82, py = H / 2 + Math.sin(a) * k * 0.82;
      c.save(); c.translate(px, py); c.rotate(a); c.fillStyle = col; c.beginPath(); c.moveTo(size, 0); c.lineTo(-size * 0.7, -size * 0.75); c.lineTo(-size * 0.3, 0); c.lineTo(-size * 0.7, size * 0.75); c.closePath(); c.fill(); c.restore();
      if (label) { c.fillStyle = col; c.font = `700 ${12 * u}px ${FONT}`; c.fillText(label, px - Math.cos(a) * 26 * u, py - Math.sin(a) * 20 * u); }
    };

    if (g.view.st < ST.WON) {
      // wingmen
      for (const m of g.mates.values()) {
        if (m.down) continue; V.project(m.x, m.y, m.z, o); if (!onScreen(o)) continue;
        const col = css(LIVERIES[(m.slot || 0) % 4]), y = o.y - Math.max(14, 9 / o.depth * fpx) - 8;
        c.globalAlpha = m.bot ? 0.6 : 0.95; c.fillStyle = col; c.beginPath(); c.arc(o.x, y, 3 * u, 0, 7); c.fill();
        if (!m.bot || o.depth < 500) { c.font = `600 ${12 * u}px ${FONT}`; c.fillText(m.name, o.x, y - 11 * u); }
        c.globalAlpha = 1;
      }
      // hostiles
      for (const t of g.targets.values()) {
        if (!t.open || t.id === p.target) continue;
        V.project(t.x, t.y, t.z, o);
        const col = t.obj ? '#ffc35c' : '#ff5a4a';
        if (!onScreen(o)) { if (t.obj) arrow(o, col, 9 * u); else if (t.tgt === g.seat && t.fire) arrow(o, col, 7 * u); continue; }
        const r = Math.max(7 * u, Math.min(60, t.r / o.depth * fpx * 1.2));
        c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 1.5 * u; c.globalAlpha = t.sub && !t.obj ? 0.45 : 0.9;
        c.beginPath();
        if (t.obj) { const s = Math.max(r, 9 * u); c.moveTo(o.x, o.y - s); c.lineTo(o.x + s, o.y); c.lineTo(o.x, o.y + s); c.lineTo(o.x - s, o.y); c.closePath(); c.stroke(); }
        else if (t.sub) c.strokeRect(o.x - r * 0.6, o.y - r * 0.6, r * 1.2, r * 1.2);
        else { const y = o.y - r - 6 * u, s = 5 * u; c.moveTo(o.x, y + s); c.lineTo(o.x - s, y - s * 0.6); c.lineTo(o.x + s, y - s * 0.6); c.closePath(); if (t.heavy) c.stroke(); else c.fill(); }
        c.globalAlpha = 1;
      }
    }
    if (p.alive) {
      // selected target
      const t = g.targets.get(p.target);
      if (t && t.open && g.view.st === ST.FIGHT) {
        V.project(t.x, t.y, t.z, o);
        const d = Math.hypot(t.x - p.pos.x, t.y - p.pos.y, t.z - p.pos.z), col = t.obj ? '#ffc35c' : '#ff6a50';
        const dl = d > 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d / 10) * 10 + ' m';
        if (onScreen(o)) {
          const r = Math.max(16 * u, Math.min(70 * u, t.r / o.depth * fpx * 1.5)), k = r * 0.4;
          c.strokeStyle = col; c.lineWidth = 2 * u; c.beginPath();
          for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.moveTo(o.x + sx * r, o.y + sy * (r - k)); c.lineTo(o.x + sx * r, o.y + sy * r); c.lineTo(o.x + sx * (r - k), o.y + sy * r); }
          c.stroke();
          c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(o.x - r, o.y + r + 5 * u, r * 2, 4 * u); c.fillStyle = col; c.fillRect(o.x - r, o.y + r + 5 * u, r * 2 * t.hp, 4 * u);
          c.font = `700 ${13 * u}px ${FONT}`; c.fillText(t.name.toUpperCase(), o.x, o.y - r - 10 * u);
          c.font = `500 ${12 * u}px ${FONT}`; c.fillStyle = '#f1ede4'; c.fillText(dl, o.x, o.y + r + 20 * u);
          if (p.lock > 0 && p.lockId === t.id && p.torps > 0) {
            const done = p.lock >= 1, rr = r * 1.25 + (1 - p.lock) * 30 * u;
            c.strokeStyle = done ? '#ff8fb0' : 'rgba(255,143,176,.8)'; c.lineWidth = (done ? 3 : 2) * u; c.beginPath();
            if (done) { c.save(); c.translate(o.x, o.y); c.rotate(Math.PI / 4); c.strokeRect(-rr * 0.8, -rr * 0.8, rr * 1.6, rr * 1.6); c.restore(); c.fillStyle = '#ff8fb0'; c.font = `700 ${13 * u}px ${FONT}`; c.fillText('LOCKED', o.x, o.y + r + 36 * u); }
            else { c.arc(o.x, o.y, rr, -Math.PI / 2, -Math.PI / 2 + p.lock * Math.PI * 2); c.stroke(); }
          }
          if (!t.sub && d < 1300) {
            g.lead(t, this.L); const q = V.project(this.L.x, this.L.y, this.L.z, this.o2);
            if (onScreen(q)) { c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 1; c.beginPath(); c.moveTo(o.x, o.y); c.lineTo(q.x, q.y); c.stroke(); c.strokeStyle = '#fff'; c.lineWidth = 2 * u; c.beginPath(); c.arc(q.x, q.y, 6 * u, 0, 7); c.stroke(); c.fillStyle = '#fff'; c.fillRect(q.x - 1, q.y - 1, 2, 2); }
          }
        } else arrow(o, col, 14 * u, dl);
      }
      // reticle
      if (!V.introK || V.introK < 0.05) {
        V.project(p.pos.x + p.f.x * 600, p.pos.y + p.f.y * 600, p.pos.z + p.f.z * 600, o);
        const x = o.x, y = o.y, r = 15 * u;
        c.strokeStyle = p.over > 0 ? '#ff4b4b' : 'rgba(255,255,255,.9)'; c.lineWidth = 2 * u; c.beginPath();
        for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; c.moveTo(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55); c.lineTo(x + Math.cos(a) * r * 1.15, y + Math.sin(a) * r * 1.15); }
        c.stroke(); c.fillStyle = '#fff'; c.fillRect(x - 1.5, y - 1.5, 3, 3);
        if (p.heat > 0.02) { c.strokeStyle = p.heat > 0.7 ? '#ff5a3a' : 'rgba(255,195,92,.85)'; c.lineWidth = 3 * u; c.beginPath(); c.arc(x, y, r * 1.7, Math.PI * 0.25, Math.PI * 0.25 + Math.PI * 0.5 * p.heat); c.stroke(); }
        if (this.hitT > 0 || this.killT > 0) {
          const kk = this.killT > 0, s = (kk ? 13 + this.killT * 20 : 9) * u; c.strokeStyle = kk ? '#ffc35c' : '#fff'; c.lineWidth = (kk ? 3 : 2) * u; c.beginPath();
          for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; c.moveTo(x + Math.cos(a) * s, y + Math.sin(a) * s); c.lineTo(x + Math.cos(a) * (s + 8 * u), y + Math.sin(a) * (s + 8 * u)); } c.stroke();
        }
        // virtual stick
        if (input?.mouseOn && input.mouse && input.opts.mouse) {
          const [mx, my] = input.mouse; c.strokeStyle = 'rgba(255,255,255,.25)'; c.lineWidth = 1; c.beginPath(); c.moveTo(W / 2, H / 2); c.lineTo(mx, my); c.stroke();
          c.strokeStyle = 'rgba(160,220,255,.9)'; c.lineWidth = 1.5; c.beginPath(); c.arc(mx, my, 7 * u, 0, 7); c.stroke();
        }
        // threats around the reticle
        const ring = Math.min(W, H) * 0.2;
        const dirOf = (dx, dy, dz) => Math.atan2(-(dx * p.u.x + dy * p.u.y + dz * p.u.z), dx * p.r.x + dy * p.r.y + dz * p.r.z);
        for (let i = this.marks.length - 1; i >= 0; i--) {
          const m = this.marks[i]; m.t += dt; if (m.t > 1) { this.marks.splice(i, 1); continue; }
          const a = dirOf(m.x, m.y, m.z); c.strokeStyle = `rgba(255,60,50,${1 - m.t})`; c.lineWidth = 6 * u; c.beginPath(); c.arc(W / 2, H / 2, ring, a - 0.25, a + 0.25); c.stroke();
        }
        for (const e of g.targets.values()) {
          if (e.sub || e.tgt !== g.seat) continue;
          const dx = e.x - p.pos.x, dy = e.y - p.pos.y, dz = e.z - p.pos.z, d = Math.hypot(dx, dy, dz);
          if (d > 1000 || (dx * p.f.x + dy * p.f.y + dz * p.f.z) / d > 0.3) continue;
          const a = dirOf(dx, dy, dz); c.fillStyle = e.fire ? '#7dff8a' : 'rgba(255,90,70,.8)';
          c.save(); c.translate(W / 2 + Math.cos(a) * ring * 0.9, H / 2 + Math.sin(a) * ring * 0.9); c.rotate(a); c.beginPath(); c.moveTo(8 * u, 0); c.lineTo(-5 * u, -7 * u); c.lineTo(-5 * u, 7 * u); c.fill(); c.restore();
        }
        const mi = g.incoming;
        if (mi) { const a = dirOf(mi.x - p.pos.x, mi.y - p.pos.y, mi.z - p.pos.z); c.strokeStyle = '#ffb03a'; c.lineWidth = 4 * u; c.beginPath(); c.arc(W / 2 + Math.cos(a) * ring, H / 2 + Math.sin(a) * ring, 9 * u + 3 * Math.sin(this.clock * 20), 0, 7); c.stroke(); }
      }
    }
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const q = this.pops[i]; q.t += dt; if (q.t > 1.2) { this.pops.splice(i, 1); continue; }
      V.project(q.x, q.y, q.z, o); if (!onScreen(o)) continue;
      c.globalAlpha = 1 - q.t / 1.2; c.fillStyle = '#ffc35c'; c.font = `700 ${18 * u}px ${FONT}`; c.fillText(q.s, o.x, o.y - 20 * u - q.t * 40 * u); c.globalAlpha = 1;
    }
    c.shadowBlur = 0;
  }
}
