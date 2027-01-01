// DOM heads-up display. Writes only when something changed.
import { T } from './tuning.js';
import { valueText, optText, ruleText, SUM } from './math.js';
import { isOpen, multiplier, waveCount, PH, ST } from './world.js';
import { PROGRAMS, SHELL } from './content.js';
import { SHELL_INFO } from './overlay.js';
import { paint } from './editor.js';
import { counter } from './game.js';

export const $ = id => document.getElementById(id);
export const fmt = n => Math.round(n).toLocaleString('en-US');
const KCOL = ['#ffd23f', '#4dffc3', '#ff9be0', '#8fd8ff'];
const PCOL = { magnet: ['', '#f0384e', '#2f74f0'], circuit: ['', '#e89a10'], thermal: ['', '#f0601a', '#2a9ae8'], light: ['', '#b07cff'] };
const PICON = { magnet: ['', 'N', 'S'], circuit: ['', 'ϟ', ''], thermal: ['', '🔥', '❄'], light: ['', '✦'] };
const PERK_ICON = { zap: '⚡', dash: '💨', cell: '🔋', coil: '🌀', lens: '🔭', plating: '🛡️', static: '✨', mend: '💚', amp: '🔆' };
export const SEAT_CSS = ['#35e0ff', '#ffb02e', '#8dff6a', '#ff6ad5'];

export function rich(node, s) {
  node.textContent = '';
  for (const part of s.split(/(\d+\/\d+)/)) {
    if (!part) continue;
    const m = /^(\d+)\/(\d+)$/.exec(part);
    if (!m) { node.append(part); continue; }
    const f = document.createElement('span'); f.className = 'fr';
    for (const t of [m[1], m[2]]) { const i = document.createElement('i'); i.textContent = t; f.append(i); }
    node.append(f);
  }
}

export class Hud {
  constructor() {
    this.root = $('hud'); this.cache = {}; this.rounds = [...document.querySelectorAll('.round')];
    this.E = {}; for (const id of ['hpfill', 'hplag', 'shfill', 'hpv', 'score', 'mult', 'meterfill', 'meterlbl', 'stagename', 'wavetxt', 'pips', 'bossbar', 'bossname', 'bosspips', 'bossprog', 'net', 'squad', 'goal', 'codecard', 'nrg', 'listing', 'vars', 'banner', 'bkicker', 'btitle', 'bsub', 'coach', 'coachtxt', 'feed', 'caption', 'perks', 'perkrow', 'deck', 'rule', 'tval', 'tpips', 'pw1', 'pw2', 'pwdash', 'pwswap', 'btn-code', 'codekey']) this.E[id] = $(id);
    this.onPerk = () => {};
  }
  set(k, v, fn) { if (this.cache[k] !== v) { this.cache[k] = v; fn(v); } }
  txt(id, v) { this.set(id, v, x => { this.E[id].textContent = x; }); }
  bar(id, f) { this.set(id, Math.round(Math.max(0, Math.min(1, f)) * 200), x => { this.E[id].style.transform = `scaleX(${x / 200})`; }); }
  cls(id, c, on) { this.set(id + '.' + c, !!on, x => this.E[id].classList.toggle(c, x)); }
  data(k, v) { this.set('d.' + k, String(v), x => { this.root.dataset[k] = x; }); }
  bump(id) { const e = typeof id === 'string' ? this.E[id] : id; e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); }

  reset(g, keys) {
    this.cache = {}; this.shown = 0; this.lag = 1; this.lagT = 0; this.g = g; this.coachQ = []; this.coachT = 0; this.capT = 0; this.hintT = 0;
    this.E.feed.textContent = ''; this.E.caption.textContent = ''; this.E.coach.classList.remove('on'); this.E.banner.classList.remove('on'); this.E.perks.hidden = true; this.root.classList.remove('picking'); this.offer = null;
    this.rounds.forEach((b, i) => { b.querySelector('kbd').textContent = keys['r' + (i + 1)]; b.classList.remove('hint'); });
    for (const [id, a] of [['pw1', 's1'], ['pw2', 's2'], ['pwdash', 'dash'], ['pwswap', 'target']]) { this.E[id].querySelector('kbd').textContent = keys[a]; this.E[id].classList.remove('hint'); }
    this.E.codekey.textContent = keys.code; this.E.squad.textContent = ''; this.E.goal.textContent = ''; this.E['btn-code'].classList.remove('nudge');
    delete this.root.dataset.score;
  }
  banner(kicker, title, sub = '', kind = '') {
    const b = this.E.banner; this.E.bkicker.textContent = kicker; this.E.btitle.textContent = title; this.E.bsub.textContent = sub;
    b.className = ''; void b.offsetWidth; b.className = 'on ' + kind;
  }
  coach(text, sec = 5, now = false) {
    if (!text) return;
    if (now || this.coachT <= 0) { this.E.coachtxt.textContent = text; this.E.coach.classList.add('on'); this.coachT = sec; if (now) this.coachQ = []; }
    else if (this.coachQ.length < 2 && !this.coachQ.some(q => q[0] === text) && this.E.coachtxt.textContent !== text) this.coachQ.push([text, sec]);
  }
  hush() { this.coachT = 0; this.coachQ = []; this.E.coach.classList.remove('on'); }
  feed(text, tip = false) {
    if (!text) return; const d = document.createElement('div'); d.textContent = text; if (tip) d.className = 'tip';
    this.E.feed.append(d); while (this.E.feed.children.length > 2) this.E.feed.firstChild.remove();
    setTimeout(() => d.remove(), 3000);
  }
  caption(t) { if (!this.captions) return; this.E.caption.textContent = t; this.capT = 2; }
  flashRound(i) { const b = this.rounds[i]; if (!b) return; b.classList.add('fire'); setTimeout(() => b.classList.remove('fire'), 90); }

  listing(pre, lines, now, key, mark) {
    this.set(key, lines.join('\n'), () => { pre.textContent = ''; lines.forEach(l => { const d = paint(l || ' ', document.createElement('div')); if (mark && mark(l)) d.classList.add('rest'); pre.append(d); }); this.cache[key + 'n'] = -2; });
    this.set(key + 'n', now, n => { [...pre.children].forEach((d, i) => d.classList.toggle('now', i === n)); });
  }

  update(g, dt, o) {
    const E = this.E, p = g.p, w = g.w, me = g.me, def = g.def, wd = g.world;
    // vitals
    const hp = Math.ceil(p.hp), f = p.hp / T.maxHp;
    this.txt('hpv', String(hp)); this.bar('hpfill', f); this.bar('shfill', p.shield / 30);
    this.set('low', hp < 35, v => E.hpv.parentNode.classList.toggle('low', v));
    if (f < this.lag - 0.001) { if (this.lastF !== f) this.lagT = 0.4; this.lagT -= dt; if (this.lagT <= 0) this.lag = Math.max(f, this.lag - dt * 0.8); } else this.lag = f;
    this.lastF = f; this.bar('hplag', this.lag);
    const score = o.score;
    if (score < this.shown) this.shown = score; else if (score > this.shown) this.shown = Math.min(score, this.shown + Math.max(1, Math.ceil((score - this.shown) * Math.min(1, dt * 10))));
    this.txt('score', fmt(this.shown));
    const m = me ? multiplier(me) : 1;
    this.set('mult', m, v => { E.mult.textContent = '×' + v; E.mult.classList.toggle('hot', v > 1); if (v > 1) this.bump('mult'); });
    const eu = w.eureka > 0; this.bar('meterfill', eu ? w.eureka / T.eurekaSec : w.meter / T.eurekaMax); this.txt('meterlbl', eu ? 'EUREKA ×2' : 'EUREKA');
    this.set('eu', eu, v => E.meterlbl.parentNode.classList.toggle('on', v));

    // stage
    this.set('stage', w.stage, () => {
      E.stagename.textContent = `${def.world + 1}-${(w.stage % 3) + 1}  ${def.name}`;
      [E.pw1, E.pw2].forEach((b, i) => { const md = wd.modes[i]; b.hidden = !md; if (!md) return; b.style.setProperty('--p', PCOL[wd.sci][md.id]); b.querySelector('b').textContent = PICON[wd.sci][md.id]; b.querySelector('span').textContent = md.name; b.setAttribute('aria-label', md.name); });
    });
    const nw = waveCount(w), left = w.left ?? (w.queueF.length + w.queueC.length);
    const coresLeft = w.foes.filter(q => q.core).length + (w.queueC ? w.queueC.length : 0);
    this.txt('wavetxt', w.phase === PH.INTRO ? 'Get ready' : w.phase === PH.CLEAR ? 'Wave clear' : w.phase === PH.DONE ? 'Stage clear!' : w.bossId ? 'Boss battle' : `Wave ${w.wave + 1}/${nw} · ${w.queueC ? (coresLeft ? `${coresLeft} core${coresLeft > 1 ? 's' : ''}` : `${left + w.foes.length} bots`) : `${left + w.foes.length} left`}`);
    this.txt('pips', '●'.repeat(Math.min(nw, w.wave + (w.phase >= PH.CLEAR ? 1 : 0))) + '○'.repeat(Math.max(0, nw - w.wave - (w.phase >= PH.CLEAR ? 1 : 0))));
    const boss = w.bossId ? w.foes.find(q => q.id === w.bossId) : null;
    this.set('boss', !!boss, v => { E.bossbar.hidden = !v; this.root.classList.toggle('bossy', v); });
    if (boss) { this.txt('bossname', wd.boss.name.split(',')[0]); this.txt('bosspips', '◆'.repeat(Math.max(0, boss.hp)) + '◇'.repeat(Math.max(0, boss.maxHp - boss.hp))); this.listing(E.bossprog, PROGRAMS[boss.prog].lines, boss.st === ST.STUN || boss.st === ST.SPAWN ? -1 : boss.line, 'bp', l => l.includes('rest')); }

    // squad
    this.set('net', o.net, v => { E.net.textContent = v; E.net.classList.toggle('live', v.startsWith('LIVE')); });
    if (w.squad) {
      let i = 0; const rows = [...w.players.values()].map(q => { i++; return [q.id === g.host.me ? 'You' : q.name || (q.bot ? 'Wingmate' : 'Cadet'), q.id === g.host.me ? score : q.score, q.down, SEAT_CSS[(q.seat ?? i) % 4]]; });
      this.set('squad', JSON.stringify(rows), () => { E.squad.textContent = ''; for (const [n, s, d, c] of rows) { const li = document.createElement('li'); li.style.setProperty('--c', c); if (d) li.className = 'down'; const a = document.createElement('span'), b = document.createElement('b'); a.textContent = d ? `✚ ${n}` : n; b.textContent = fmt(s); li.append(a, b); E.squad.append(li); } });
    }
    this.txt('goal', o.goal || ''); this.cls('goal', 'got', o.goalDone);

    // code card
    const d = g.drone; this.bar('nrg', d.energy / T.droneEnergyMax); this.cls('codecard', 'err', d.error); this.cls('codecard', 'wait', d.waiting);
    const lines = d.src ? d.src.split('\n') : ['# no code yet'];
    const start = Math.max(0, Math.min(lines.length - 8, d.line - 4));
    this.listing(E.listing, d.error ? [`# line ${d.error.line}: error`, '# open to fix'] : lines.slice(start, start + 8), d.error || !d.vm ? -1 : d.line - 1 - start, 'ls');
    this.txt('vars', d.vars && d.vars.size ? [...d.vars].slice(0, 3).map(([k, v]) => `${k} = ${Math.round(v * 100) / 100}`).join('  ') : '');

    // deck
    const t = g.target, show = !!t && !p.down && !g.over && w.phase === PH.FIGHT;
    this.cls('deck', 'none', !show);
    if (show) {
      const c = t.core, open = isOpen(t), info = SHELL_INFO[t.shell];
      this.set('kcol', c.k, k => E.deck.style.setProperty('--k', KCOL[k]));
      this.txt('rule', open ? ruleText(c) : info ? `${info.name}: ${t.type === 'vault' ? 'bounce light in' : info.how}` : 'Armoured until rest()');
      this.set('tval', valueText(c) + (c.k === SUM && c.s ? '°C' : ''), v => rich(E.tval, v));
      this.txt('tpips', c.p0 > 1 ? '●'.repeat(Math.max(0, c.p)) + '○'.repeat(Math.max(0, c.p0 - c.p)) : '');
      this.cls('deck', 'shut', !open); this.cls('deck', 'cool', g.cd.miss > 0);
      const hint = o.hint ? g.hint() : -1;
      c.o.forEach((r, i) => {
        const b = this.rounds[i], s = optText(c, r);
        this.set('r' + i, s, v => { rich(b.lastChild, v.replace('x=', 'x = ')); b.classList.toggle('long', v.length > 5); b.setAttribute('aria-label', `Fire ${v}`); b.dataset.v = r; });
        this.set('h' + i, hint === i, v => b.classList.toggle('hint', v));
      });
      const want = !open && t.shell && o.coachPowers ? counter(t.shell) : 0;
      this.cls('pw1', 'hint', want === 1); this.cls('pw2', 'hint', want === 2 || (t.shell === SHELL.iron && want));
    } else { this.cls('pw1', 'hint', false); this.cls('pw2', 'hint', false); }
    const scd = g.cd.surge > 0 ? g.cd.surge / (g.surgeMax || T.surgeCooldownSec) : 0;
    for (const id of ['pw1', 'pw2']) this.set(id + 'cd', Math.round(scd * 40), v => E[id].style.setProperty('--cd', v / 40));
    this.set('dcd', Math.round(Math.max(0, p.dashCd / (T.dashCooldownSec * g.mods.dashCd)) * 40), v => E.pwdash.style.setProperty('--cd', v / 40));
    this.set('swap', g.cores().length > 1, v => { E.pwswap.style.visibility = v ? '' : 'hidden'; });

    // perks
    if (g.offer !== this.offer) {
      this.offer = g.offer; E.perks.hidden = !g.offer; this.root.classList.toggle('picking', !!g.offer); E.perkrow.textContent = '';
      (g.offer || []).forEach((u, i) => {
        const b = document.createElement('button'); b.type = 'button';
        for (const [tag, tx] of [['kbd', String(i + 1)], ['em', PERK_ICON[u.id] || '★'], ['b', u.name], ['span', u.text]]) { const n = document.createElement(tag); n.textContent = tx; b.append(n); }
        b.onclick = () => this.onPerk(i); E.perkrow.append(b);
      });
    }
    // timers
    if (this.coachT > 0 && (this.coachT -= dt) <= 0) { const n = this.coachQ.shift(); if (n) this.coach(n[0], n[1]); else E.coach.classList.remove('on'); }
    if (this.capT > 0 && (this.capT -= dt) <= 0) E.caption.textContent = '';

    // machine-readable state for tests and assistive tooling
    this.data('score', score); this.data('hp', hp); this.data('stage', w.stage); this.data('wave', w.wave); this.data('phase', ['intro', 'fight', 'clear', 'done', 'fail'][w.phase]);
    this.data('foes', w.foes.length); this.data('solves', g.stats.solves || 0); this.data('squad', w.players.size); this.data('online', g.host.local ? 0 : 1);
    this.data('x', p.x.toFixed(1)); this.data('z', p.z.toFixed(1)); this.data('mult', m); this.data('lock', show ? 1 : 0); this.data('runs', g.stats.runs || 0);
    this.data('dashes', g.stats.dashes || 0); this.data('surges', g.stats.surges || 0); this.data('misses', g.stats.misses || 0);
  }
}
