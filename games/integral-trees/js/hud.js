// Everything drawn over the scene. Markers are shapes on a canvas; all words stay at the edges.
import { W, T } from '../core/tuning.js';
import { TEAMS } from '../core/arenas.js';
import { clamp, dist, len, sub, norm, dot, fwd, qrot, qinv, madd } from '../core/math.js';

const $ = id => document.getElementById(id);
const GOLD = '#ffd98f', RED = '#ff6a4c', BLUE = '#8ccaff';
const clock = s => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const FLAG = ['Home', 'Taken', 'Dropped'];

export class Hud {
  constructor(view) {
    this.v = view; this.c = $('hudc'); this.g = this.c.getContext('2d');
    this.root = $('hud'); this.el = {}; for (const e of document.querySelectorAll('#hud [id]')) this.el[e.id] = e;
    this.cache = {}; this.P = {}; this.subs = true; this.reset();
  }
  resize(w, h) { this.w = w; this.h = h; this.dpr = Math.min(2, devicePixelRatio || 1); this.c.width = Math.round(w * this.dpr); this.c.height = Math.round(h * this.dpr); this.arrange(); }
  /** Move the panels between edges to suit the screen, so that none of them reaches the middle. */
  arrange() {
    const E = this.el, touch = document.body.classList.contains('touch');
    const lay = this.h > this.w ? 'tall' : this.h <= 520 ? 'short' : 'wide', key = lay + touch;
    if (key === this.lay) return;
    this.lay = key; this.compact = lay !== 'wide'; this.el.tc.className = this.el.bc.className = ''; this.cache['.tc'] = this.cache['.bc'] = ''; this.root.dataset.lay = lay;
    E.vitals.append(E.bl, E.br); E.bc.append(E.sub);
    if (lay === 'tall' && touch) { E.top.append(E.tl, E.tr, E.tc, E.vitals, E.bc); E.bot.append(E.sub); }
    else if (lay === 'tall') { E.top.append(E.tl, E.tr, E.tc); E.bot.append(E.bc, E.vitals); }
    else if (lay === 'short' || touch) { E.top.append(E.tl, E.tc, E.tr); E.tl.append(E.vitals); E.bot.append(E.bc); }
    else { E.top.append(E.tl, E.tc, E.tr); E.bot.append(E.vitals, E.bc); }
  }
  clear() { this.g.setTransform(1, 0, 0, 1, 0, 0); this.g.clearRect(0, 0, this.c.width, this.c.height); }
  reset() {
    this.cache = {}; this.hitT = 0; this.hitK = 0; this.lag = 1; this.lagT = 0; this.blag = 1; this.hurts = []; this.bannerT = 0; this.hintT = 0; this.hintS = ''; this.held = null; this.t = 0; this.subT = 0;
    for (const k of ['feed', 'kills', 'arms']) this.el[k].replaceChildren();
    for (const k of ['kicker', 'goal', 'count', 'target', 'hint', 'prompt', 'score', 'who', 'line']) this.el[k].textContent = '';
    for (const k of Object.keys(this.root.dataset)) if (k !== 'lay') delete this.root.dataset[k];
    this.el.sub.className = ''; this.el.banner.className = ''; this.el.boss.hidden = this.el.meter.hidden = this.el.scorebar.hidden = true;
    this.clear();
  }
  text(k, s) { s = String(s ?? ''); if (this.cache[k] !== s) { this.cache[k] = s; this.el[k].textContent = s; } }
  html(k, s) { if (this.cache[k] !== s) { this.cache[k] = s; this.el[k].innerHTML = s; } }
  bar(k, v) { v = Math.round(clamp(v, 0, 1) * 400) / 400; if (this.cache[k] !== v) { this.cache[k] = v; this.el[k].style.setProperty('--v', v); } }
  show(k, on) { if (this.el[k].hidden === !!on) this.el[k].hidden = !on; }
  cls(k, c) { if (this.cache['.' + k] !== c) { this.cache['.' + k] = c; this.el[k].className = c; } }

  feed(text, kind = '') { const d = document.createElement('div'); d.textContent = text; d.className = kind; this.el.feed.append(d); while (this.el.feed.children.length > 4) this.el.feed.firstChild.remove(); setTimeout(() => d.remove(), 4600); }
  kill(a, b, how) {
    const li = document.createElement('li'), s = (p) => { const e = document.createElement('span'); e.className = 't' + p.team; e.textContent = p.name; return e; };
    if (a && a !== b) li.append(s(a), how === 'direct' ? ' ✦ ' : ' › '); li.append(s(b));
    this.el.kills.prepend(li); while (this.el.kills.children.length > 4) this.el.kills.lastChild.remove(); setTimeout(() => li.remove(), 5000);
  }
  banner(title, kicker = '', kind = '', dur = 3) { this.text('btitle', title); this.text('bkicker', kicker); this.el.banner.className = 'on ' + kind; this.bannerT = dur; }
  hint(html, dur = 8) { this.hintS = html; this.hintT = dur; this.html('hint', html); }
  sub(who, text, dur = 0, key = '') {
    if (!text || !this.subs) { this.el.sub.className = ''; this.subT = 0; return; }
    this.text('who', who); this.text('line', text); this.el.sub.className = 'on' + (who ? '' : ' narr') + (key === 'kendy' || key === 'voice' ? ' kendy' : ''); this.subT = dur;
  }
  hit(kind = 0) { this.hitT = T.hitMarkerS * (kind ? 2 : 1); this.hitK = kind; }
  hurt(from) { if (from) { this.hurts.push({ from, t: 1 }); if (this.hurts.length > 5) this.hurts.shift(); } }

  // ------------------------------------------------------------ shared
  begin(dt) {
    this.t += dt; this.hitT -= dt;
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) this.el.banner.classList.remove('on');
    if (this.hintT > 0 && (this.hintT -= dt) <= 0) this.hintS = '';
    if (this.subT > 0 && (this.subT -= dt) <= 0) this.sub();
    this.clear(); this.g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); this.g.lineCap = 'round'; this.g.lineJoin = 'round';
  }
  /** A few facts for automated checks. */
  facts(o) { for (const k in o) { const v = String(o[k]); if (this.cache['#' + k] !== v) { this.cache['#' + k] = v; this.root.dataset[k] = v; } } }
  /** Fill the message stack. On small screens the most pressing messages win, so the stack stays at its edge. */
  stack(prompt, M) {
    this.html('prompt', prompt);
    this.show('meter', !!M);
    if (M) { this.text('meterlabel', prompt.includes(M.label) ? '' : M.label); this.bar('meterbar', M.v); this.show('beat', M.beat !== undefined); if (M.beat !== undefined) this.bar('beat', M.beat); }
    const busy = (prompt ? 1 : 0) + (M ? 1 : 0) + (this.el.sub.className ? 1 : 0);
    const hush = this.hintS && (this.compact ? busy > 1 || (busy && (prompt || M)) : busy > 2);
    if (hush) this.hintT = Math.max(this.hintT, 3);
    this.html('hint', hush ? '' : this.hintS);
    if (!this.compact) return;
    const E = this.el, bars = !E.boss.hidden || !E.scorebar.hidden, idle = !prompt && !M && (hush || !this.hintS);
    // a passing title gives way when the top edge is crowded
    if (bars && !idle && this.bannerT > 0 && E.bc.parentNode === E.top) { this.bannerT = 0; E.banner.classList.remove('on'); }
    this.cls('tc', !bars && !E.banner.classList.contains('on') ? 'empty' : ''); this.cls('bc', idle ? 'idle' : '');
  }
  vitals(me, dt, ammo) {
    const hp = me.alive ? me.hp / me.max : 0;
    if (hp > this.lag) this.lag = hp; else if (hp < this.lag) { if (this.lastHp !== hp) this.lagT = T.barLagS; if ((this.lagT -= dt) < 0) this.lag = Math.max(hp, this.lag - dt * 0.8); }
    this.lastHp = hp;
    this.bar('hpbar', hp); this.bar('hplag', this.lag); this.text('hpv', Math.ceil(Math.max(0, me.hp)));
    this.bar('enbar', me.en / me.maxEn); this.text('spdv', Math.round(len(me.v)));
    const low = hp < 0.35; if (low !== this.cache.low) { this.cache.low = low; this.el.hpbar.closest('.gauge').classList.toggle('low', low); }
    if (me.skim !== this.cache.skim) { this.cache.skim = me.skim; this.el.enbar.closest('.gauge').classList.toggle('skim', !!me.skim); }
    this.html('arms', me.kit.map((k, i) => `<div class="${i === me.wi ? 'on' : ''}"><small>${i + 1}</small>${W[k].name}${ammo && W[k].ammo ? ' · ' + me.ammo[i] : ''}</div>`).join(''));
  }
  reticle(me, o) {
    const g = this.g, x = this.w / 2, y = this.h / 2, w = W[me.kit[me.wi]];
    if (!me.alive) return;
    g.strokeStyle = o.hot ? RED : 'rgba(255,248,230,.9)'; g.fillStyle = g.strokeStyle; g.lineWidth = 1.8;
    g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 3;
    g.beginPath(); g.arc(x, y, 1.8, 0, 7); g.fill();
    if (w) {
      const r = w.splash ? 13 : w.auto ? 9 : 11;
      g.beginPath();
      if (w.splash) g.arc(x, y, r, 0, 7);
      else for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + (w.auto ? 0 : Math.PI / 4); g.moveTo(x + Math.cos(a) * (r - 5), y + Math.sin(a) * (r - 5)); g.lineTo(x + Math.cos(a) * r + Math.cos(a) * 2, y + Math.sin(a) * r + Math.sin(a) * 2); }
      g.stroke();
      if (me.cd > 0 && w.cd > 0.3) { g.strokeStyle = 'rgba(255,217,143,.7)'; g.beginPath(); g.arc(x, y, r + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - me.cd / w.cd)); g.stroke(); }
    }
    if (o.line) { g.strokeStyle = 'rgba(140,202,255,.9)'; g.beginPath(); g.arc(x, y, 22, Math.PI * 0.3, Math.PI * 0.7); g.stroke(); }
    if (this.hitT > 0) {
      g.strokeStyle = this.hitK === 2 ? RED : this.hitK === 1 ? GOLD : '#fff'; g.lineWidth = this.hitK ? 3 : 2; const a = 7, b = this.hitK ? 17 : 13;
      g.beginPath(); for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { g.moveTo(x + i * a, y + j * a); g.lineTo(x + i * b, y + j * b); } g.stroke();
    }
    // where Voy lies, so that there is always an "in"
    if (o.voy) {
      const d = qrot(qinv(this.v.cam.q), [0, -1, 0]), a = Math.atan2(-d[1], d[0]), R = 46;
      if (Math.hypot(d[0], d[1]) > 0.2) { g.fillStyle = 'rgba(170,205,255,.85)'; g.beginPath(); g.arc(x + Math.cos(a) * R, y + Math.sin(a) * R, 3, 0, 7); g.fill(); }
    }
    g.shadowBlur = 0;
    for (const h of this.hurts) {
      h.t -= o.dt; const d = qrot(qinv(this.v.cam.q), norm(sub(h.from, me.p))), a = Math.atan2(-d[1], d[0]), R = Math.min(this.w, this.h) * 0.2;
      g.strokeStyle = `rgba(255,70,40,${clamp(h.t, 0, 1) * 0.8})`; g.lineWidth = 5; g.beginPath(); g.arc(x, y, R, a - 0.3, a + 0.3); g.stroke();
    }
    this.hurts = this.hurts.filter(h => h.t > 0);
  }
  /** A marker on screen, or an arrow at the edge. Returns whether it was on screen. */
  mark(p, color, shape = 'diamond', s = 9, edge = true) {
    const P = this.v.project(p, this.P), g = this.g, m = 34;
    const on = P.front && P.x > m && P.x < this.w - m && P.y > m && P.y < this.h - m;
    g.strokeStyle = color; g.fillStyle = color; g.lineWidth = 2;
    if (on) {
      const { x, y } = P; g.beginPath();
      if (shape === 'diamond') { g.moveTo(x, y - s); g.lineTo(x + s, y); g.lineTo(x, y + s); g.lineTo(x - s, y); g.closePath(); g.stroke(); g.beginPath(); g.arc(x, y, 2.5, 0, 7); g.fill(); }
      else if (shape === 'flag') { g.moveTo(x, y - s * 1.3); g.lineTo(x + s, y - s * 0.3); g.lineTo(x, y + s * 1.3); g.lineTo(x - s, y - s * 0.3); g.closePath(); g.globalAlpha = 0.35; g.fill(); g.globalAlpha = 1; g.stroke(); }
      else if (shape === 'foe') { g.moveTo(x - s, y - s * 1.6); g.lineTo(x, y - s * 0.8); g.lineTo(x + s, y - s * 1.6); g.stroke(); }
      else if (shape === 'ally') { g.arc(x, y - s * 1.4, 3, 0, 7); g.fill(); }
      else if (shape === 'ring') { g.arc(x, y, s, 0, 7); g.stroke(); }
      else if (shape === 'box') { g.rect(x - s, y - s, s * 2, s * 2); g.stroke(); }
      return true;
    }
    if (!edge) return false;
    let dx = P.vx, dy = -P.vy; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    const rx = this.w * (this.w < this.h ? 0.4 : 0.36), ry = this.h * (this.w < this.h ? 0.2 : 0.3), k = 1 / Math.sqrt((dx / rx) ** 2 + (dy / ry) ** 2); s = Math.min(s, 9);
    const x = this.w / 2 + dx * k, y = this.h / 2 + dy * k, a = Math.atan2(dy, dx);
    g.save(); g.translate(x, y); g.rotate(a); g.globalAlpha = 0.85; g.beginPath(); g.moveTo(s, 0); g.lineTo(-s * 0.7, -s * 0.8); g.lineTo(-s * 0.3, 0); g.lineTo(-s * 0.7, s * 0.8); g.closePath(); g.fill(); g.restore();
    return false;
  }
  hpPip(b, color) {
    const P = this.v.project(b.p, this.P); if (!P.front) return;
    const d = dist(b.p, this.v.cam.p), off = clamp(b.r / d * this.h * 0.9, 10, 80) + 10, w = 36;
    this.g.fillStyle = 'rgba(0,0,0,.55)'; this.g.fillRect(P.x - w / 2 - 1, P.y - off - 1, w + 2, 5);
    this.g.fillStyle = color; this.g.fillRect(P.x - w / 2, P.y - off, w * clamp(b.hp / b.max, 0, 1), 3);
  }
  leadPip(sim, me, t) {
    const w = W[me.kit[me.wi]]; if (!w || !t || w.speed > 500) return;
    const P = this.v.project(sim.lead(me.p, me.fixed ? [0, 0, 0] : me.v, t, w.speed), this.P); if (!P.front) return;
    const g = this.g; g.strokeStyle = 'rgba(255,217,143,.85)'; g.lineWidth = 1.5; g.beginPath(); g.arc(P.x, P.y, 5, 0, 7); g.stroke();
  }

  // ------------------------------------------------------------ story
  story(c, dt, o) {
    this.begin(dt);
    const me = c.me, sim = c.sim;
    this.text('kicker', `${c.n ? 'Chapter ' + c.n : 'Prologue'} · ${me.name}`);
    this.text('goal', o.goal); this.text('count', c.progress()); this.text('score', Math.round(c.score).toLocaleString('en-US'));
    this.vitals(me, dt, false);
    this.facts({ ch: c.n, beat: c.i, score: Math.round(c.score), state: c.state, task: c.active[0]?.t || '', voice: o.voice || '' });
    const objs = c.objectives(); let near = null, nd = 1e9, foes = 0, shown = 0;
    for (const ob of objs) {
      const d = dist(ob.p, me.p);
      if (ob.kind === 'foe') { if (foes++ < 8) this.mark(ob.p, RED, 'foe', 6, foes < 4); if (ob.b !== c.boss && ob.b.hp < ob.b.max) this.hpPip(ob.b, RED); continue; }
      if (d < nd) { nd = d; near = ob; }
      const edge = shown++ < 3;
      if (ob.kind === 'look') { if (!this.mark(ob.p, BLUE, 'ring', 26, edge)) continue; if (ob.b.scan > 0) { const P = this.P; this.g.lineWidth = 4; this.g.beginPath(); this.g.arc(P.x, P.y, 26, -Math.PI / 2, -Math.PI / 2 + ob.b.scan * 6.283); this.g.stroke(); } }
      else this.mark(ob.p, ob.kind === 'shoot' ? '#ffa060' : ob.kind === 'hook' ? BLUE : GOLD, ob.kind === 'hook' ? 'box' : 'diamond', 10, edge);
    }
    const aimed = objs.filter(ob => ob.label && ob.kind !== 'foe').sort((a, b) => dot(norm(sub(b.p, me.p)), fwd(me.q)) - dot(norm(sub(a.p, me.p)), fwd(me.q)))[0];
    const tgt = aimed || near;
    this.text('target', [this.compact ? me.name : '', tgt?.label, tgt && !me.fixed ? `${Math.round(dist(tgt.p, me.p))} m` : ''].filter(Boolean).join(' · '));
    for (const b of sim.bodies) if (b.lore && b.alive && dist(b.p, me.p) < 90) this.mark(b.p, 'rgba(255,230,170,.6)', 'ring', 6, false);

    const B = c.boss && c.boss.alive && c.boss.team === 1 ? c.boss : null;
    this.show('boss', !!B);
    if (B) { const v = B.hp / B.max; this.blag = v > this.blag ? v : Math.max(v, this.blag - dt * 0.3); this.text('bossname', B.name); this.bar('bossbar', v); this.bar('bosslag', this.blag); }

    if (c.line) this.sub(c.line.name, c.line.text, 0, c.line.who); else if (this.el.sub.className) this.sub();
    const P = c.prompt;
    this.stack(c.state === 'dead' ? 'You have fallen. Rising again…' : P ? (P.info ? P.label : P.work ? (o.useKey ? `${o.useKey} Press in time: ${P.label}` : `Tap in time: ${P.label}`) : P.hold ? `Hold ${o.useKey || 'Use'}: ${P.label}` : `${o.useKey} ${P.label}`) : me.out ? 'Turn back' : '', c.meter);
    this.leadPip(sim, me, o.target);
    this.reticle(me, { hot: !!o.target, line: o.line, dt, voy: !c.w.inside.length && this.v.env?.mode === 'sky' });
  }

  // ------------------------------------------------------------ skirmish
  war(w, dt, o) {
    this.begin(dt);
    const m = w.m, me = w.me, sim = m.sim, mine = m.flags[me.team], theirs = m.flags[1 - me.team];
    this.show('scorebar', true);
    this.text('s0', m.score[0]); this.text('s1', m.score[1]); this.text('clock', clock(m.clock));
    for (const i of [0, 1]) { this.text('f' + i, FLAG[m.flags[i].state] + (m.powered(i) ? '' : ' · no power')); this.cls('f' + i, m.flags[i].state ? 'away' : ''); this.cls('side' + i, 'side' + (i === me.team ? ' me' : '')); }
    this.text('kicker', TEAMS[me.team].name); this.text('score', `${me.score} pts`);
    let goal, at = null;
    if (me.carryFlag) { goal = mine.state === 0 ? 'Carry the standard home' : 'Hold on until your standard is home'; at = mine.home; }
    else if (mine.state === 1) { goal = 'Run down their carrier'; at = mine.p; }
    else if (mine.state === 2) { goal = 'Return your standard'; at = mine.p; }
    else if (theirs.state === 1) { goal = 'Escort your carrier'; at = theirs.p; }
    else if (!m.powered(me.team) && dist(me.p, mine.home) < 120) { goal = 'Repair the generator'; at = m.gen(me.team).p; }
    else if (me.ship) { goal = 'Break their defences'; at = m.gen(1 - me.team).p; }
    else { goal = theirs.state === 2 ? 'Recover the enemy standard' : 'Take the enemy standard'; at = theirs.p; }
    this.text('goal', goal); this.text('target', at ? `${Math.round(dist(at, me.p))} m` : '');
    this.text('count', me.kit.some((k, i) => W[k].ammo && me.ammo[i] === 0) ? 'Low on ammunition: visit your station' : '');
    this.vitals(me, dt, true);
    this.facts({ ch: -1, score: me.score, state: m.phase, riders: m.players.length, team: me.team });
    for (const b of m.players) {
      if (b === me || !b.alive) continue;
      const d = dist(b.p, me.p), col = TEAMS[b.team].color;
      if (b.team === me.team) this.mark(b.p, col, 'ally', 10, false);
      else if (d < 160 || b === o.target) { this.mark(b.p, RED, 'foe', 6, d < 70); if (d < 120 || b.hp < b.max) this.hpPip(b, RED); }
    }
    m.flags.forEach((f, i) => { if (f.by !== me.id) this.mark(f.state === 1 ? madd(f.p, [0, 4, 0], 1) : f.p, TEAMS[i].color, 'flag', 11); });
    if (me.carryFlag && mine.state !== 0) this.mark(mine.home, GOLD, 'diamond', 10);
    const B = m.w.bases[me.team];
    if (me.hp < me.max * 0.5 || me.ammo.some((a, i) => W[me.kit[i]].ammo && a < W[me.kit[i]].ammo * 0.25)) this.mark(B.station, '#9affc0', 'box', 7);
    if (m.ships[me.team].ready && dist(me.p, B.pad) < 80 && !me.carryFlag) this.mark(B.pad, 'rgba(255,255,255,.6)', 'ring', 8, false);
    this.stack(!me.alive ? `Back in the air in ${Math.max(1, Math.ceil(me.respawnT || 0))}` : w.canBoard() ? `${o.useKey} ${me.ship ? 'Leave gunship' : 'Board gunship'}` : me.out ? 'Turn back to the battle' : '', null);
    this.leadPip(sim, me, o.target);
    this.reticle(me, { hot: !!o.target, line: o.line, dt, voy: true });
  }
}
