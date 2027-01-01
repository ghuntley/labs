// DOM heads-up display and world-anchored labels.
import { T, RACE_SEC } from './tuning.js';
import { CAST, nextUnlock, UNLOCKS } from './cast.js';
import { legStart, clamp } from './course.js';
import { dangerous, threatening } from './sim.js';

export const $ = id => document.getElementById(id);
export const fmt = n => Math.round(n).toLocaleString('en-AU');
export const hex = c => '#' + c.toString(16).padStart(6, '0');
export function text(id, s) { const e = typeof id === 'string' ? $(id) : id; s = String(s); if (e.textContent !== s) e.textContent = s; }
export function el(tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; }
export function retrigger(e, cls) { e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); }
const SVG = 'http://www.w3.org/2000/svg';

export function ordinal(n) { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }

export class Hud {
  constructor() {
    this.pops = []; this.tags = new Map(); this.shown = 0; this.lastSay = -9; this.time = 0;
    this.hintT = 0; this.capT = 0; this.warnT = 0; this.boardKey = '';
    this.chatter = true; this.captions = false;
  }
  reset(g) {
    $('pops').replaceChildren(); $('tags').replaceChildren();
    this.pops = []; this.tags.clear(); this.shown = g.score; this.boardKey = ''; this.lastSay = -9; this.lives = -1;
    $('banner').className = ''; text('hint', ''); text('caption', ''); $('warn').hidden = true; $('chain').hidden = true;
    this.hintT = this.capT = this.warnT = 0;
    const L = $('lives'); L.replaceChildren();
    for (let i = 0; i < g.maxLives; i++) { const s = document.createElementNS(SVG, 'svg'), u = document.createElementNS(SVG, 'use'); u.setAttribute('href', '#i-feather'); s.append(u); L.append(s); }
    const race = g.mode === 'race';
    $('clock').hidden = !race; $('board').hidden = !race; $('live').hidden = !race; $('goal').hidden = race;
    text('score', fmt(g.score)); $('score').dataset.v = g.score;
    $('board').replaceChildren();
    $('hud').dataset.run = (this.runs = (this.runs || 0) + 1);
    this.update(g, null, 0);
  }

  banner(main, sub = '', tone = '', dur = 1.6) {
    const b = $('banner'); text('bannerMain', main); text('bannerSub', sub);
    b.className = ''; void b.offsetWidth; b.style.setProperty('--d', dur + 's'); b.className = `show ${tone}`;
  }
  hint(s, dur = 3) { text('hint', s); this.hintT = dur; }
  caption(s) { if (!this.captions) return; text('caption', s); this.capT = 2.2; }

  pop(x, y, main, sub, cls = '', z = 0.4) {
    if (this.pops.length > 14) this.pops.shift().e.remove();
    const e = el('div', 'pt ' + cls);
    if (sub) e.append(el('small', '', sub));
    e.append(main);
    // Nudge stacked popups apart.
    let near = 0; for (const p of this.pops) if (p.kind === 'pt' && p.t < 0.5 && Math.abs(p.x - x) < 2) { near++; p.y += 0.6; p.t = Math.max(p.t, p.max * 0.45); }
    const lift = near ? -0.1 : 0;
    $('pops').append(e);
    this.pops.push({ e, x, y: y + lift, z, t: 0, max: T.feel.popupSec * (cls ? 1.35 : 1), kind: 'pt' });
  }
  say(g, id, line, mad = false, force = false) {
    if (!this.chatter || (!force && (this.time - this.lastSay < T.feel.bubbleGapSec || Math.random() > T.feel.bubbleChance))) return;
    const p = g.people.find(q => q.id === id); if (!p || Math.abs(p.x) > 9) return;
    for (const o of this.pops) if (o.kind === 'say' && o.id === id) o.t = o.max;
    this.lastSay = this.time;
    const e = el('div', 'say' + (mad ? ' mad' : ''), line);
    $('pops').append(e);
    this.pops.push({ e, id, x: p.x, y: p.top + 0.75, z: 0, t: 0, max: T.feel.bubbleSec, kind: 'say' });
  }

  event(e, g) {
    const pickL = a => a[Math.floor(Math.random() * a.length)];
    switch (e.type) {
      case 'points': {
        const s = '+' + fmt(e.pts);
        if (e.kind === 'hit') this.pop(e.x, e.y + 0.5, s, e.perfect ? 'Sweet!' : e.chain > 1 ? `×${e.chain}` : '', e.perfect ? 'blue' : e.chain >= 4 ? 'gold' : '');
        else if (e.kind === 'ambush') this.pop(e.x, e.y + 0.6, s, 'Ambushed!', 'red');
        else if (e.kind === 'shave') this.pop(e.x, e.y + 0.3, s, 'Close shave', 'blue');
        else if (e.kind === 'jackpot') this.pop(e.x, e.y + 0.6, s, 'Bullseye!', 'gold');
        else if (e.kind === 'streak') this.banner(`${e.chain} in one!`, `Swoop streak ${s}`, '', 1.3);
        else this.pop(e.x, e.y + 0.5, s, '', 'gold');
        retrigger($('score'), 'bump');
        break;
      }
      case 'hit':
        if (e.chain > 1) { $('chain').hidden = false; text('chainN', '×' + e.chain); $('chain').classList.toggle('hot', e.chain >= 4); retrigger($('chain'), 'bump'); }
        this.say(g, e.id, pickL(CAST[e.kind].lines), false, e.ambush);
        break;
      case 'land': case 'transit': $('chain').hidden = true; break;
      case 'hurt':
        $('chain').hidden = true;
        this.say(g, e.id, pickL(CAST[e.kind].whack), true, true);
        this.pop(e.x, e.y + 0.8, e.kind === 'cyclist' ? 'OUCH!' : 'WHACK!', '', 'red');
        this.caption(e.kind === 'cyclist' ? '[Spiked! Feathers fly]' : '[Whack!]');
        break;
      case 'splat': if (e.id !== undefined) this.say(g, e.id, pickL(['EWWW!', 'Are you serious?!', 'Not the hair!', 'Disgusting!', 'Why me?!']), false, true); break;
      case 'bell': this.warnT = T.crowd.cyclistWarnSec + 1.5; this.warnId = e.id; this.caption('[Bike bell, right →]'); break;
      case 'guard': this.say(g, e.id, 'Right, that’s it!', true, true); this.caption('[Kelpie barking]'); break;
      case 'refuse': retrigger($(e.what === 'poop' ? 'drop' : 'boost'), 'nope'); break;
      case 'charged': this.hint(this.touch ? 'Cassowary ready! Tap the button' : `Cassowary ready! Press ${this.keyName}`, 3); this.caption('[Cassowary ready]'); break;
      case 'cassowary': this.banner('Cassowary!', 'Clear the footpath', 'red', 1.5); this.caption('[Cassowary booming]'); text('hint', ''); break;
      case 'stampede': if (e.hits) this.banner('+' + fmt(e.pts), `${e.hits} bowled over`, '', 1.5); break;
    }
  }

  tag(key, cls) {
    let t = this.tags.get(key);
    if (!t) { t = { e: el('div', cls), s: '' }; $('tags').append(t.e); this.tags.set(key, t); }
    t.used = true; return t;
  }
  place(e, x, y, extra = '') { e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%) ${extra}`; }

  update(g, view, dt, info = {}) {
    this.time += dt;
    const b = g.bird;
    // score rolls up quickly; the true value is in g.score
    if (this.shown !== g.score) {
      const d = g.score - this.shown;
      this.shown = d < 0 || d < 15 ? g.score : this.shown + Math.max(10, Math.ceil((d * Math.min(1, dt * 14)) / 10) * 10);
      if (this.shown > g.score) this.shown = g.score;
    }
    text('score', fmt(this.shown));
    $('score').dataset.v = g.score;

    if (g.lives !== this.lives) {
      [...$('lives').children].forEach((s, i) => {
        const lost = i >= g.lives;
        if (lost && this.lives > i && !s.classList.contains('lost')) s.classList.add('losing');
        if (!lost) s.classList.remove('losing');
        s.classList.toggle('lost', lost);
      });
      $('lives').setAttribute('aria-label', `${g.lives} feather${g.lives === 1 ? '' : 's'} left`);
      $('lives').dataset.n = g.lives;
      this.lives = g.lives;
    }
    text('dropN', g.poops); $('drop').classList.toggle('empty', !g.poops); $('drop').setAttribute('aria-disabled', String(!g.poops));
    const f = g.cass ? clamp((g.cass.x - T.boost.cassowaryStartXM) / (T.boost.cassowaryEndXM - T.boost.cassowaryStartXM)) : g.charge / T.boost.maxCharge;
    const fill = (g.cass ? 1 - f : f).toFixed(3);
    if (fill !== this.fill) { this.fill = fill; const m = $('boostFill'); m.style.transform = `scaleX(${fill})`; m.style.setProperty('--f', fill); }
    const bs = g.cass ? 'run' : g.charged ? 'ready' : 'wait';
    if (bs !== this.bs || this.bsG !== g) {
      this.bs = bs; this.bsG = g; const bt = $('boost');
      bt.disabled = bs !== 'ready'; bt.classList.toggle('ready', bs === 'ready'); bt.classList.toggle('running', bs === 'run');
      text('boostLbl', bs === 'ready' ? 'Release!' : bs === 'run' ? 'Stampede!' : 'Cassowary');
    }

    if (this.hintT > 0 && (this.hintT -= dt) <= 0) text('hint', '');
    if (this.capT > 0 && (this.capT -= dt) <= 0) text('caption', '');
    if (this.warnT > 0) this.warnT -= dt;

    if (g.mode === 'race') {
      const left = Math.max(0, Math.ceil(RACE_SEC - Math.max(0, info.clock ?? g.t)));
      text('clockT', `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`);
      $('clock').classList.toggle('low', left <= 10);
      [...$('legs').children].forEach((i, k) => i.style.setProperty('--p', clamp((g.t - legStart(k)) / T.race.legSec).toFixed(3)));
      if (info.table) this.table(info.table);
    } else if (info.total !== undefined) {
      const tot = info.total + g.swoops, nx = nextUnlock(tot);
      if (this.goalFor !== tot) {
        this.goalFor = tot;
        if (nx) {
          const prev = Math.max(0, ...UNLOCKS.map(k => CAST[k].unlock).filter(u => u <= tot));
          text('goalText', `Next local in ${CAST[nx].unlock - tot}`);
          $('goalFill').style.transform = `scaleX(${(tot - prev) / (CAST[nx].unlock - prev)})`;
        } else { text('goalText', `${fmt(tot)} lifetime swoops`); $('goalFill').style.transform = 'scaleX(1)'; }
      }
    }
    if (!view) return;

    // The warning only shows while the cyclist is still off screen.
    let warn = false;
    if (this.warnT > 0 && !g.transit) { const c = g.people.find(p => p.id === this.warnId); warn = !!c && view.project(c.x - 0.8, 1, view.v2).x > view.w; }
    if ($('warn').hidden === warn) $('warn').hidden = !warn;

    // floating text
    const W = view.w, v = view.v2;
    for (const p of this.pops) {
      p.t += dt;
      if (p.t >= p.max || (g.transit && p.kind === 'say')) { p.e.remove(); p.dead = true; continue; }
      const u = p.t / p.max;
      if (p.kind === 'say') {
        const who = g.people.find(q => q.id === p.id); if (who) p.x = who.x;
        view.project(p.x, p.y + 0.5, v);
        const s = Math.min(1, p.t * 8), half = (p.w ??= p.e.offsetWidth / 2);
        this.place(p.e, clamp(v.x, half + 6, W - half - 6), v.y - view.h * 0.13, `scale(${0.6 + 0.4 * s + Math.sin(s * Math.PI) * 0.15})`);
        p.e.style.opacity = u > 0.8 ? (1 - u) * 5 : 1;
      } else {
        view.project(p.x, p.y + (1 - (1 - u) ** 3) * 1.1, v);
        const s = p.t < 0.12 ? 0.5 + (p.t / 0.12) * 0.8 : Math.max(1, 1.3 - (p.t - 0.12) * 2);
        this.place(p.e, clamp(v.x, 40, W - 40), v.y, `scale(${s.toFixed(3)})`);
        p.e.style.opacity = u > 0.7 ? ((1 - u) / 0.3).toFixed(2) : 1;
      }
    }
    if (this.pops.some(p => p.dead)) this.pops = this.pops.filter(p => !p.dead);

    // Overview strip when a narrow screen hides part of the street.
    const narrow = view.w < view.h * 1.1 && !info.clean && !info.noRadar;
    const rc = $('radar'); if (rc.hidden === narrow) rc.hidden = !narrow;
    if (narrow) this.radar(rc, g, view);

    // hazard and repeat markers
    for (const t of this.tags.values()) t.used = false;
    if (!g.transit && !g.over && !info.clean) {
      for (const p of g.people) {
        const hz = threatening(p);
        if (!hz && !(p.hits > 1 && g.t - p.hitAt < 6 && g.t - p.hitAt > 0.8)) continue;
        view.project(p.x, p.top + (p.kind === 'postie' || p.guard ? 1.25 : p.kind === 'cyclist' ? 0.75 : 0.45), v);
        if (v.x < -20 || v.x > W + 20) {
          // Off-screen threats on narrow screens get an edge marker.
          if (hz && Math.abs(p.x) < 10.5 && narrow) { const t = this.tag(p.id, 'mark'), rt = v.x > W; this.setTag(t, 'mark', rt ? '! ▸' : '◂ !'); this.place(t.e, rt ? W - 24 : 24, v.y + 30); }
          continue;
        }
        const t = this.tag(p.id, 'mark');
        if (hz) {
          const bad = dangerous(p, b.dir);
          if (CAST[p.kind].hazard === 'always') this.setTag(t, 'mark', '✕ Spikes');
          else this.setTag(t, bad ? 'mark' : 'mark ok', bad ? '✕ Guarded' : '✓ Ambush');
        } else this.setTag(t, 'mark x', `×${Math.min(p.hits + 1, T.score.repeatCap)}`);
        this.place(t.e, v.x, v.y + Math.sin(this.time * 6 + p.id) * 2);
      }
    }
    if (info.me && !g.over && !g.transit && b.state === 'hover') {
      view.project(b.x, b.y + 0.95, v);
      const t = this.tag('me', 'who me'); this.setTag(t, 'who me', 'You');
      this.place(t.e, v.x, v.y);
    }
    for (const r of info.rivals || []) {
      if (r.sx === undefined || g.transit) continue;
      if (info.me && r.swoop) continue;
      view.projectW(r.sx, r.sy + 0.75, r.sz, v);
      if (v.z > 1 || v.x < 0 || v.x > W) continue;
      const t = this.tag('r' + r.id, 'who');
      if (t.s !== r.name) { t.s = r.name; t.e.textContent = r.name; t.e.style.borderBottomColor = hex(r.color); }
      this.place(t.e, v.x, v.y);
    }
    for (const [k, t] of this.tags) if (!t.used) { t.e.remove(); this.tags.delete(k); }
  }
  radar(c, g, view) {
    const x = c.getContext('2d'), W = c.width, H = c.height, R = 10.5, X = v => ((v + R) / (2 * R)) * (W - 40) + 20;
    x.clearRect(0, 0, W, H);
    x.fillStyle = 'rgba(21,21,28,.6)'; x.beginPath(); if (x.roundRect) x.roundRect(0, 0, W, H, 32); else x.rect(0, 0, W, H); x.fill();
    const fr = view.frame();
    x.save(); x.clip();
    x.fillStyle = 'rgba(255,255,255,.18)'; x.fillRect(X(view.cx - fr.halfW), 0, X(fr.halfW) - X(-fr.halfW), H);
    x.restore();
    if (!g.transit) for (const p of g.people) {
      if (Math.abs(p.x) > R) continue;
      const px = X(p.x), hz = threatening(p), bad = hz && dangerous(p, g.bird.dir);
      x.fillStyle = bad ? '#ff4a3d' : hz ? '#3ddc84' : '#fff8e8';
      x.beginPath();
      if (bad) { x.moveTo(px, 32); x.lineTo(px + 12, 56); x.lineTo(px - 12, 56); } else if (hz) x.rect(px - 9, 36, 18, 18); else x.arc(px, 46, 8, 0, 7);
      x.fill();
    }
    const b = g.bird, bx = X(b.x), by = 16 + (1 - clamp((b.y - 1.5) / 4.6)) * 22;
    x.fillStyle = '#ffc21a'; x.strokeStyle = '#15151c'; x.lineWidth = 3; x.beginPath();
    x.moveTo(bx + b.dir * 16, by); x.lineTo(bx - b.dir * 11, by - 12); x.lineTo(bx - b.dir * 11, by + 12); x.closePath(); x.fill(); x.stroke();
  }
  setTag(t, cls, s) { if (t.s !== s) { t.s = s; t.e.className = cls; t.e.textContent = s; } }

  table(rows) {
    const key = rows.map(r => r.id + r.score).join();
    if (key === this.boardKey) return;
    this.boardKey = key;
    // Keep the board short: the leaders, plus you.
    const me = rows.findIndex(r => r.me), max = 5;
    const shown = rows.map((r, i) => [r, i]).filter(([, i]) => i < max - 1 || i === me || (me < max - 1 && i === max - 1));
    $('board').replaceChildren(...shown.map(([r, i]) => row(r, i)));
  }
}

export function row(r, i) {
  const li = el('li', r.me ? 'me' : '');
  const d = el('i', 'dot'); d.style.background = hex(r.color);
  li.append(el('b', '', i + 1), d, el('span', '', r.me ? 'You' : r.name));
  if (r.bot) li.append(el('em', 'ai', 'AI'));
  li.append(el('b', '', fmt(r.score)));
  return li;
}
