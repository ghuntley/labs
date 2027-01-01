// DOM heads-up display.
import { T, ROLES, LEVELS, FOES } from './tuning.js';
import { PH } from './sim.js';
import { objective, HINTS } from './guide.js';
import { roomAt } from './levels.js';
import { clamp, UX, UY } from './util.js';

export const $ = id => document.getElementById(id);
const P = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
export const ICON = {
  extractor: P('M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 7v5l3 3M12 3v2M21 12h-2M12 21v-2M3 12h2'),
  architect: P('M3 20h18M5 20V10l7-6 7 6v10M9 20v-6h6v6M12 4v4'),
  forger: P('M4 5c5-2 11-2 16 0c0 9-3 14-8 15C7 19 4 14 4 5zM8 10h2.5M13.5 10H16M9.5 15c1.5 1 3.5 1 5 0'),
  pointman: P('M12 2l2.5 6.5L21 7l-4 5.5 4 5.5-6.5-1.5L12 22l-2.5-5.5L3 18l4-5.5L3 7l6.5 1.5z'),
  jump: P('M12 20V5M6 11l6-6 6 6'),
  strike: P('M4 18c3-9 9-13 16-13M8 20c3-6 7-9 12-10M4 12c2-4 5-6 8-7'),
  dash: P('M4 7l6 5-6 5M12 7l6 5-6 5M20 6v12'),
  totem: P('M12 2v7M12 9c3 0 8 2 8 4s-6 3-8 9c-2-6-8-7-8-9s5-4 8-4z'),
  roll: P('M20 12a8 8 0 1 1-3-6.2M20 4v5h-5'),
  quake: P('M2 13h4l2-6 4 12 3-9 2 3h5'),
  lurch: P('M3 12h13M12 6l6 6-6 6M21 5v14'),
  steady: P('M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 6-8 11-8 11z'),
};
const CALL = { roll: 'Roll', quake: 'Quake', lurch: 'Jolt', steady: 'Steady' };
export const fmt = n => Math.round(n).toLocaleString('en-US');
export const clock = s => { s = Math.max(0, Math.ceil(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
const ROMAN = ['I', 'II', 'III'];

export class Hud {
  constructor(label) {
    this.label = label; this.el = $('hud'); this.cache = {}; this.marks = new Map(); this.pops = [];
    this.opts = { hints: true, captions: false };
    this.seenHints = new Set();
    $('stack').innerHTML = LEVELS.map((l, i) => `<li><span class="x">×${T.dilation[i]}</span><span class="nm">${l.name}</span><span class="tm"></span><span class="crew"></span><b class="hold"></b></li>`).join('');
    this.rows = [...$('stack').children];
    $('abil').innerHTML = ['dash', 'skill', 'totem', 'call'].map(a => `<div class="ab" id="ab-${a}"><i></i><span></span><kbd></kbd></div>`).join('');
    for (const a of ['jump', 'strike', 'dash', 'totem']) $('t-' + a).querySelector('i').innerHTML = ICON[a];
    this.ab('dash', ICON.dash, 'Dodge', '#d8d0c0'); this.ab('totem', ICON.totem, 'Totem', '#e2b567');
    this.ring = document.querySelector('.k-ring');
  }
  set(id, k, v) { const key = id + k; if (this.cache[key] === v) return false; this.cache[key] = v; const e = $(id); if (k === 't') e.textContent = v; else if (k === 'h') e.innerHTML = v; else if (k === 'hide') e.hidden = v; else if (k === 'c') e.className = v; else e.style.setProperty(k, v); return true; }
  data(k, v) { v = String(v); if (this.el.dataset[k] !== v) this.el.dataset[k] = v; }
  ab(a, icon, text, c) {
    const e = $('ab-' + a), t = $('t-' + a);
    if (this.cache['ab' + a] === text + icon.length + c) return; this.cache['ab' + a] = text + icon.length + c;
    e.querySelector('i').innerHTML = icon; e.querySelector('span').textContent = text; e.style.setProperty('--c', c);
    t.querySelector('i').innerHTML = icon; t.style.setProperty('--c', c); if (a === 'call') t.querySelector('span').textContent = text;
    t.setAttribute('aria-label', text);
  }
  keys(html) { return html.replace(/[&<>]/g, '').replace(/\{(\w+)\}/g, (_, a) => `<kbd>${this.label(a)}</kbd>`); }
  reset(g) {
    this.cache = {}; this.rolled = 0; this.shown = g.score; this.lag = 1; this.lagT = 0; this.blag = 1; this.hintQ = null; this.hintT = 0; this.objT = 0; this.obj = { text: '' }; this.capT = 0;
    for (const m of this.marks.values()) m.remove(); this.marks.clear(); $('marks').replaceChildren(); this.pops = [];
    $('feed').replaceChildren(); $('banner').className = ''; $('hint').hidden = true; $('caption').hidden = true; $('kickui').hidden = true; $('prompt').hidden = true;
    this.relabel();
  }
  relabel() { for (const k of document.querySelectorAll('#hud kbd[data-k]')) k.textContent = this.label(k.dataset.k); for (const a of ['dash', 'skill', 'totem', 'call']) $('ab-' + a).querySelector('kbd').textContent = this.label(a); if (this.hintQ) $('hint').innerHTML = this.keys(this.hintQ.src); this.cache.kicktexth = null; }
  role(r) {
    if (this.cache.role === r) return; this.cache.role = r; const R = ROLES[r];
    document.documentElement.style.setProperty('--role', R.color);
    $('roleicon').innerHTML = ICON[R.id]; $('rolename').textContent = R.name;
    this.ab('skill', ICON[R.id], R.skill, R.color);
  }

  toast(text, pts = '', sub = '', c = '') {
    const f = $('feed'), d = document.createElement('div'); d.className = 'toast'; if (c) d.style.setProperty('--c', c);
    d.append(text); if (pts) { const b = document.createElement('b'); b.textContent = pts; d.append(b); } if (sub) { const s = document.createElement('small'); s.textContent = sub; d.append(s); }
    f.prepend(d); while (f.children.length > 4) f.lastChild.remove();
    if (!this.opts.manual) setTimeout(() => d.remove(), 3700);
  }
  banner(small, big, em = '', d = 3.4, c = '') {
    const b = $('banner'); b.children[0].textContent = small; b.children[1].textContent = big; b.children[2].textContent = em;
    b.style.setProperty('--d', d + 's'); b.style.setProperty('--c', c || 'var(--brass)');
    b.className = ''; void b.offsetWidth; b.className = 'on';
  }
  caption(t) { if (!this.opts.captions) return; $('caption').textContent = t; $('caption').hidden = false; this.capT = 2.5; }
  hint(id, g, force = false) {
    if (!this.opts.hints || (this.seenHints.has(id) && !force)) return;
    if (this.hintQ && this.hintT > 2.5 && !force && this.hintQ.id !== id && ['move', 'fight', 'skill'].includes(id)) return;
    this.seenHints.add(id);
    const src = typeof HINTS[id] === 'function' ? HINTS[id](g.hero.role) : HINTS[id];
    this.hintQ = { id, src }; this.hintT = 6.5; $('hint').innerHTML = this.keys(src); $('hint').hidden = false; $('hint').dataset.id = id;
    this.onHint?.(id);
  }
  clearHint(id) { if (this.hintQ && (!id || this.hintQ.id === id)) { this.hintQ = null; $('hint').hidden = true; } }
  pop(x, y, text, c) {
    const e = document.createElement('div'); e.className = 'mk pop'; e.style.setProperty('--c', c || '#fff'); const d = document.createElement('div'); d.textContent = text; e.append(d); $('marks').append(e);
    this.pops.push({ e, x, y, t: 1.1 });
  }
  levelBanner(g) {
    const l = g.me.lvl, d = T.dilation[l];
    this.banner(`Level ${ROMAN[l]} · ${LEVELS[l].short}`, LEVELS[l].name, l === 0 ? `“${g.W.C.idea}”` : `One waking second lasts ${d} here.`, 3.6);
  }
  who(g, s) { const m = g.W.crew[s]; return !m ? 'The chemist' : m === g.me ? 'You' : m.owner ? `${ROLES[m.role].name} ${m.tag || ''}`.trim() : ROLES[m.role].who; }

  handle(g, events) {
    const h = g.hero, W = g.W;
    for (const e of events) {
      switch (e.type) {
        case 'pts': if (e.s === -1 || e.mine) this.toast(e.why, '+' + fmt(e.p)); break;
        case 'perfect': this.pop(e.x, e.y + 1.6, 'Perfect dodge', '#8fd3ff'); break;
        case 'takedown': if (e.here) this.pop(e.x, e.y + 1.8, 'Takedown', '#e08ad0'); break;
        case 'block': if (e.mine) { this.pop(e.x, e.y + 1.8, 'Blocked', '#aab'); this.hint('shield', g); } break;
        case 'deny': {
          const a = $('ab-' + e.what), t = $('t-' + e.what);
          for (const n of [a, t]) if (n) { n.classList.remove('no'); void n.offsetWidth; n.classList.add('no'); }
          if (e.why && (e.what !== 'call' || !g.callInfo)) this.pop(h.x, h.y + 1.8, e.why, '#cfc8bb');
          break;
        }
        case 'travel': if (e.mine) { this.clearHint(); this.levelBanner(g); } else if (W.crew[e.s]?.owner) this.toast(`${this.who(g, e.s)} ${e.to > e.from ? 'went down to' : 'rose to'} ${LEVELS[e.to].name}`, '', '', ROLES[e.s].color); break;
        case 'done': {
          const o = W.levels[e.l].L.objs[e.id];
          if (o.type === 'whisper') { const n = W.levels[e.l].whispers; if (n === T.whisperNeed) this.banner('The way down is open', 'Go deeper', LEVELS[e.l + 1].name + ' is waiting.', 2.8, '#8fd3ff'); this.clearHint('whisper'); }
          if (o.type === 'sabotage') this.toast(o.effect, '', 'One level down', '#ff9a70');
          if (o.type === 'seam') this.clearHint('seam');
          break;
        }
        case 'thinned': this.toast('A decoy vault crumbles', '', 'Three levels down, in the citadel'); break;
        case 'vial': if (e.mine) this.pop(h.x, h.y + 1.6, `+${T.vialS}s sedative`, '#ffe9a0'); break;
        case 'call': {
          this.pulse(e.l - 1); this.pulse(e.l);
          if (e.mine) { this.clearHint('roll'); this.clearHint('quake'); this.clearHint('brawl'); }
          if (e.here || e.l === g.me.lvl + 1) this.toast(e.kind === 'roll' ? `${this.who(g, e.by)} swerves the van` : e.kind === 'quake' ? `${this.who(g, e.by)} blows a charge` : `${this.who(g, e.by)} jolts the van`, '', e.here ? `Incoming from ${LEVELS[e.l - 1].name}` : `Answering ${this.who(g, e.s)} below`, '#8fd3ff');
          break;
        }
        case 'shift': if (e.here) this.caption(e.kind === 'roll' ? '[The building groans and turns over]' : e.kind === 'quake' ? '[A deep blast rolls through the mountain]' : '[The floor lurches]'); break;
        case 'steady': this.pulse(e.l); if (e.here) { this.toast('Steadied from above', `+${e.heal}`, `${this.who(g, e.s)} · calm lasts ${Math.round(e.dur)}s here`, '#7fd6a0'); } break;
        case 'group': if (e.here) { const k = W.levels[e.l].L.groups[e.g].kind; if (k === 'veil') this.clearHint('veil'); if (k === 'lucid') this.clearHint('lucid'); } break;
        case 'wary': if (e.here) this.toast('The projections are staring', '', 'Ease off, or they turn on you', '#f0b040'); break;
        case 'hunted': if (e.here) { this.toast('Subsecurity is hunting you', '', '', '#ff6a50'); this.caption('[Alarm: subsecurity closing in]'); } break;
        case 'turb': if (e.here) { this.pulse(e.from); this.toast(`Trouble in ${LEVELS[e.from].name}`, '', 'It is coming down on you. Move!', '#ff6a50'); this.caption('[Rumbling from the level above]'); } break;
        case 'raid': if (e.here) this.toast('They are coming for the sleepers', '', 'Keep them off the engine', '#ff6a50'); break;
        case 'fell': if (!e.mine) this.toast(`${this.who(g, e.s)} fell into Limbo`, `−${e.cost}s`, '', '#ff6a50'); else this.lost = e.cost; break;
        case 'down': this.banner('Dragged under by', e.cause || 'the dream', '', 1.6, '#ff6a50'); break;
        case 'limbo': this.clearHint(); this.banner('Below every dream', 'Limbo', `${this.lost ? `${this.lost} seconds of sedative lost. ` : ''}Find the edge.`, 3.2, '#e6d2b0'); this.hint('limbo', g); break;
        case 'back': if (e.mine) this.clearHint('limbo'); break;
        case 'boss': this.banner('She was never part of the plan', 'The Shade', 'Put her to rest.', 3, '#ff5a70'); this.caption('[Low brass. The Shade appears]'); break;
        case 'ambush': if (e.here) this.banner('', 'The Shade', 'She found you early.', 2.4, '#ff5a70'); break;
        case 'banished': this.banner('', 'Laid to rest', 'The vaults are unguarded.', 2.6); break;
        case 'decoy': if (e.here) this.toast('A decoy!', '', 'Its guards are awake', '#ff6a50'); break;
        case 'revealed': this.clearHint('vaults'); break;
        case 'planted': this.clearHint(); this.banner('The idea has taken root', 'Inception', `“${W.C.idea}”`, 3.6); this.caption('[Music begins to play, far above]'); break;
        case 'kick': this.clearHint(); $('banner').className = ''; if (e.beat > 1) this.toast('Missed the first kick', '', 'One more chance', '#ff6a50'); this.caption('[A rising tone. The van leaves the bridge]'); break;
        case 'impact': this.caption('[Impact]'); break;
        case 'kickMiss': if (e.mine) this.missT = 1.2; break;
        case 'join': if (!e.mine && g.shared) this.toast(`${this.who(g, e.s)} joined the crew`, '', '', ROLES[e.s].color); break;
        case 'leave': if (g.shared) this.toast(`${ROLES[e.s].who} takes over as ${ROLES[e.s].name}`, '', 'A crewmate left'); break;
      }
    }
  }
  pulse(l) { const r = this.rows[l]; if (!r) return; r.classList.remove('pulse'); void r.offsetWidth; r.classList.add('pulse'); }

  update(g, view, dt, net) {
    const W = g.W, h = g.hero, m = g.me, lv = W.levels[m.lvl];
    this.role(h.role);
    // vitals
    const hp = g.inLimbo ? 0 : h.hp / h.maxHp;
    if (hp < (this.lastHp ?? 1) - 0.001) this.lagT = 0.4;
    this.lastHp = hp; this.lagT -= dt;
    if (hp > this.lag) this.lag = hp; else if (this.lagT <= 0) this.lag = Math.max(hp, this.lag - dt * 1.5);
    this.set('hpfill', '--v', hp.toFixed(3)); this.set('hplag', '--v', this.lag.toFixed(3));
    this.set('hptext', 't', g.inLimbo ? '—' : String(Math.ceil(h.hp))); this.set('vitals', 'c', hp < 0.3 ? 'low' : '');

    // score rolls up
    const sc = g.score;
    if (sc !== this.shown) { if (sc > this.shown && !this.rolling) { const e = $('score'); e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); } this.rolling = true; this.shown = sc < this.shown ? sc : Math.min(sc, this.shown + Math.max(10, Math.ceil((sc - this.shown) * Math.min(1, dt * 8) / 10) * 10)); } else this.rolling = false;
    this.set('score', 't', fmt(this.shown)); this.set('net', 't', net);

    // clock: waking time left, and what that is worth down here
    const dil = T.dilation[m.lvl];
    if (W.phase === PH.HEIST) {
      this.set('clocklbl', 't', 'Sedative · waking time'); this.set('clockv', 't', clock(W.sedative));
      this.set('clocksub', 't', W.front === 0 ? 'Burns in real time up here' : `${clock(W.sedative * T.dilation[W.front])} of dream time at ×${T.dilation[W.front]}`);
      this.set('clock', 'c', W.sedative * T.dilation[W.front] < 45 ? 'warn' : '');
    } else if (W.phase === PH.ESCAPE) { this.set('clocklbl', 't', 'Until the kick'); this.set('clockv', 't', clock(W.escapeLeft)); this.set('clocksub', 't', 'The dream is collapsing'); this.set('clock', 'c', 'esc'); }
    else { this.set('clocklbl', 't', 'Freefall'); this.set('clockv', 't', W.phase === PH.KICK ? Math.max(0, W.kick.at - W.t).toFixed(1) : '0.0'); this.set('clocksub', 't', 'Every level, one moment'); this.set('clock', 'c', 'esc'); }

    // the stack
    W.levels.forEach((l, i) => {
      const r = this.rows[i], open = i <= W.front;
      r.classList.toggle('locked', !open); r.classList.toggle('here', i === m.lvl && !g.inLimbo);
      const tm = open && W.phase === PH.HEIST ? clock(W.sedative * T.dilation[i]) : '';
      if (r._tm !== tm) { r._tm = tm; r.children[2].textContent = tm; }
      const crew = W.crew.filter(c => c.lvl === i && open);
      const anchor = i < W.front ? W.anchorOf(i) : null;
      const note = i < W.front && W.phase === PH.HEIST ? (anchor ? `${anchor === m ? 'You hold' : (anchor.owner ? anchor.tag || 'Crew' : ROLES[anchor.role].who) + ' holds'} ${LEVELS[i].rig}` : 'Rig unattended') : crew.filter(c => c.owner && c !== m).map(c => c.tag).filter(Boolean).join(' ');
      const key = crew.map(c => c.slot + (c.owner ? 'h' : '') + (c.alive ? '' : 'x')).join() + note + m.slot;
      if (r._k !== key) {
        r._k = key; const box = r.children[3]; box.replaceChildren();
        for (const c of crew) { const d = document.createElement('i'); d.style.setProperty('--c', ROLES[c.role].color); d.className = (c.owner ? 'h ' : '') + (c === m ? 'me ' : '') + (c.alive ? '' : 'ko'); box.append(d); }
        if (note) { const s = document.createElement('span'); s.textContent = note; box.append(s); }
      }
      const hold = i < W.front && W.phase === PH.HEIST ? (l.hold / 100).toFixed(2) : '0';
      if (r._h !== hold) { r._h = hold; r.children[4].style.setProperty('--v', hold); }
    });

    // objective
    this.objT -= dt;
    if (this.objT <= 0) { this.objT = 0.25; this.obj = objective(g); this.coach(g); }
    const O = this.obj;
    this.set('goaltext', 't', O.text); this.set('goal', 'hide', !O.text);
    this.set('pips', 'h', O.pips >= 0 && W.front === m.lvl ? [0, 1, 2].map(i => `<i class="${i < O.pips ? 'on' : i >= T.whisperNeed ? 'opt' : ''}"></i>`).join('') : '');
    const sl = lv.sus >= T.susHunted ? 2 : lv.sus >= T.susWary ? 1 : 0;
    this.set('sus', 'hide', g.inLimbo || W.phase !== PH.HEIST);
    this.set('suslbl', 't', ['Unnoticed', 'Watched', 'Hunted'][sl]); this.set('susfill', '--v', (lv.sus / 100).toFixed(2));
    if ($('sus').dataset.l !== String(sl)) $('sus').dataset.l = sl;
    const boss = !g.inLimbo && W.foes.find(f => f.k === 'shade' && f.lvl === m.lvl && f.st !== 'dead');
    this.set('boss', 'hide', !boss);
    if (boss) { const v = boss.hp / boss.max; this.blag = v > this.blag ? v : Math.max(v, this.blag - dt * 0.25); this.set('bossfill', '--v', v.toFixed(3)); this.set('bosslag', '--v', this.blag.toFixed(3)); }

    // abilities
    const ci = g.callInfo, cd = (a, v) => { v = clamp(v, 0, 1).toFixed(2); this.set('ab-' + a, '--cd', v); this.set('t-' + a, '--cd', v); };
    cd('dash', h.cd.dash / T.dashCooldownS); cd('skill', h.cd.skill / ROLES[h.role].cd); cd('totem', h.cd.totem / (T.totemCooldownS * h.totem.cd));
    if (ci) { this.ab('call', ICON[ci.kind], CALL[ci.kind], ci.kind === 'steady' ? '#7fd6a0' : '#8fd3ff'); cd('call', ci.kind === 'steady' ? lv.steadyCd / T.steadyCooldownS : lv.callCd / (ci.kind === 'roll' ? T.callCooldownS : T.quakeCooldownS)); }
    else { this.ab('call', ICON.roll, 'Call', '#8fd3ff'); cd('call', 0); }
    const flag = (id, c, on) => { const k = id + '.' + c; if (this.cache[k] !== on) { this.cache[k] = on; $(id).classList.toggle(c, on); } };
    flag('ab-call', 'off', !ci); this.set('t-call', 'hide', !ci);
    for (const a of ['call', 'totem']) { const hot = O.act === a && (!O.at || O.upright || Math.hypot(O.at.x - h.x, O.at.y - h.y) < 16); flag('ab-' + a, 'hot', hot); flag('t-' + a, 'hot', hot); }
    this.set('t-skill', 'hide', g.inLimbo); this.set('ab-skill', 'hide', g.inLimbo);

    // prompt
    const N = g.near, touch = document.body.classList.contains('touch');
    this.set('t-use', 'hide', !N);
    if (N) {
      const label = h.channel >= 0 ? `${Math.round((lv.prog[h.channel] || 0) * 100)}%` : N.label;
      if (touch) { if (this.cache.tu !== label) { this.cache.tu = label; $('t-use').firstChild.textContent = label; } flag('t-use', 'nope', !N.ok); }
      else {
        this.set('prompt', 'hide', false); this.set('prompt', 'c', !N.ok ? 'no' : h.channel >= 0 ? 'busy' : '');
        if (this.cache.pl !== label) { this.cache.pl = label; $('prompt').lastChild.textContent = label; }
        const o = N.o, up = o.type === 'vault' ? 4.4 : 3.9, [x, y] = view.toScreen(o.x + UX[o.g] * up, o.y + UY[o.g] * up);
        const pw = this.pw && this.pwl === label ? this.pw : (this.pwl = label, this.pw = $('prompt').offsetWidth);
        $('prompt').style.transform = `translate(${clamp(x - pw / 2, 8, Math.max(8, view.cw - pw - 8)).toFixed(1)}px, ${clamp(y - 44, 90, view.ch - 150).toFixed(1)}px)`;
      }
    } else this.set('prompt', 'hide', true);

    // kick
    const kicking = W.phase === PH.KICK;
    this.set('kickui', 'hide', !kicking);
    if (this.cache.kick !== kicking) { this.cache.kick = kicking; document.body.classList.toggle('kicking', kicking); $('t-strike').lastChild.textContent = kicking ? 'Kick' : 'Strike'; }
    if (kicking) {
      const to = W.kick.at - W.t, R = 40 + Math.min(2.2, Math.max(-0.3, to)) * 30;
      this.ring.setAttribute('r', Math.max(10, R).toFixed(1));
      this.missT = (this.missT || 0) - dt;
      this.set('kickui', 'c', m.kick ? 'done' : Math.abs(to) < T.kickWindowS * 0.6 ? 'now' : '');
      this.set('kicktext', 'h', m.kick ? ['', 'Late', 'Clean kick', 'Perfect kick'][m.kick] : this.missT > 0 || g.kickTried === W.kick.n && to > T.kickWindowS ? 'Too soon' : touch ? 'Kick' : `Kick <kbd>${this.label('use')}</kbd>`);
      this.set('kickcrew', 'h', W.crew.map(c => `<span class="${c.kick ? 'k' : ''}" style="--c:${ROLES[c.role].color}">${ROMAN[c.lvl]} · ${c === m ? 'You' : c.owner ? (c.tag || 'Crew').replace(/[^\w-]/g, '') : ROLES[c.role].who}</span>`).join(''));
    }

    if (this.hintQ && (this.hintT -= dt) <= 0) this.clearHint();
    if (this.opts.manual) for (const d of $('feed').children) if ((d._t = (d._t || 0) + dt) > 3.7) d.remove();
    if (this.capT > 0 && (this.capT -= dt) <= 0) $('caption').hidden = true;
    this.drawMarks(g, view, dt);

    this.data('score', sc); this.data('hp', Math.ceil(h.hp)); this.data('maxhp', h.maxHp); this.data('lvl', g.lvl); this.data('front', W.front); this.data('phase', W.phase);
    this.data('whispers', lv.whispers); this.data('sed', Math.ceil(W.sedative)); this.data('sus', Math.round(lv.sus)); this.data('g', h.b.g); this.data('state', h.st);
    this.data('x', h.x.toFixed(1)); this.data('y', h.y.toFixed(1)); this.data('role', h.role); this.data('crew', W.crew.filter(c => c.owner).length); this.data('shared', g.shared ? 1 : 0);
    this.data('kills', g.stats.kills); this.data('goal', O.kind || ''); this.data('dil', dil); this.data('boss', W.levels[2].boss); this.data('rolled', (this.rolled = (this.rolled || 0) | (1 << h.b.g))); this.data('kick', m.kick || 0);
  }

  coach(g) {
    if (!this.opts.hints) return;
    const O = this.obj, h = g.hero, W = g.W, d = O.at ? Math.hypot(O.at.x - h.x, O.at.y - h.y) : 99;
    if (g.inLimbo) return;
    const lv = W.levels[g.me.lvl];
    if (g.time > 1 && g.me.lvl === 0) this.hint('move', g);
    const foes = W.foes.filter(f => f.lvl === g.me.lvl && f.aggro && f.st !== 'dead' && Math.abs(f.x - h.x) < 10);
    if (foes.length) { if (!this.seenHints.has('fight')) this.hint('fight', g, true); else if (foes.length > 1 && g.time > 20) this.hint('skill', g); }
    if (O.kind === 'seam' && d < 9) this.hint('seam', g);
    if (O.kind === 'veil' && d < 12) this.hint('veil', g);
    if (O.kind === 'whisper' && d < 7) this.hint('whisper', g);
    if (O.kind === 'roll') this.hint('roll', g);
    if (O.kind === 'quake' && d < 16) this.hint('quake', g);
    if (O.kind === 'drop' && d < 10) this.hint('drop', g);
    if (O.kind === 'guard') this.hint('guard', g);
    if (O.kind === 'vaults') this.hint('vaults', g);
    if (O.kind === 'plant') this.hint('plant', g);
    if (O.kind === 'escape' && W.phaseT > 3) this.hint('escape', g);
    const r = roomAt(lv.L, h.x, h.y); if (r?.brawl && foes.length > 1) this.hint('brawl', g);
    if (g.near?.o.type === 'sabotage') this.hint('sabotage', g);
    for (const G of lv.L.groups) if (G.kind === 'lucid' && !lv.on(G.id) && Math.abs(G.x - h.x) < 6) this.hint('lucid', g);
    // stuck at the same obstacle for a while: say it again
    const key = O.kind + (O.at ? O.at.x : '');
    if (key !== this.stuckKey) { this.stuckKey = key; this.stuckT = 0; }
    else if ((this.stuckT += 0.25) > T.nudgeAfterS && !foes.length && d < 25) {
      this.stuckT = 0;
      const id = { seam: 'seam', veil: 'veil', whisper: 'whisper', roll: 'roll', quake: 'quake', drop: 'drop', vaults: 'vaults', plant: 'plant' }[O.kind];
      if (id) this.hint(id, g, true);
    }
    if (this.hintQ?.id === 'move' && g.hero.stats.jumps > 0 && g.time > 5) this.clearHint('move');
    if (this.hintQ?.id === 'fight' && !foes.length) this.clearHint('fight');
  }

  mark(id, cls, html) {
    let e = this.marks.get(id);
    if (!e) { e = document.createElement('div'); e.className = 'mk ' + cls; e.innerHTML = `<div>${html}</div>`; $('marks').append(e); this.marks.set(id, e); }
    e._live = true; return e;
  }
  drawMarks(g, view, dt) {
    for (const e of this.marks.values()) e._live = false;
    const W = g.W, h = g.hero, place = (e, x, y) => { e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; };
    if (!g.inLimbo) {
      for (const f of W.foes) {
        if (f.lvl !== g.me.lvl || f.st === 'dead') continue;
        if (f.st === 'wind' && (f.mode === 'shoot' || f.mode === 'knives')) {
          // someone is aiming from outside the frame
          const [x, y] = view.toScreen(f.x, f.y);
          if (x < 0 || x > view.cw || y < 0 || y > view.ch) place(this.mark('w' + f.id, 'warn', '<i>!</i>'), clamp(x, 18, view.cw - 18), clamp(y, 120, view.ch - 40));
        }
        if (f.hp >= f.max || FOES[f.k].boss) continue;
        const gg = f.b.g, e = this.mark('f' + f.id, 'foe', '<span class="hb"><i></i></span>');
        const [x, y] = view.toScreen(f.x + UX[gg] * 1.5, f.y + UY[gg] * 1.5); place(e, x, y);
        e.firstChild.firstChild.firstChild.style.transform = `scaleX(${(f.hp / f.max).toFixed(2)})`;
      }
      for (const c of W.crew) {
        if (c === g.me || !c.owner || c.lvl !== g.me.lvl || c.limbo) continue;
        const e = this.mark('c' + c.slot, 'tagm', ''); const t = c.tag || ROLES[c.role].name;
        if (e._t !== t) { e._t = t; e.firstChild.textContent = t; e.style.setProperty('--c', ROLES[c.role].color); }
        const [x, y] = view.toScreen(c.x + UX[c.g] * 1.5, c.y + UY[c.g] * 1.5); place(e, clamp(x, 30, view.cw - 30), clamp(y, 30, view.ch - 10));
      }
    }
    const O = this.obj;
    if (O.at && W.phase < PH.KICK && !this.opts.noMarks) {
      const gg = O.at.g || 0, wx = O.at.x + UX[gg] * 2.6, wy = O.at.y + UY[gg] * 2.6, d = Math.hypot(O.at.x - h.x, O.at.y - h.y);
      if (d > 5) {
        const e = this.mark('obj', 'obj', '<i></i><span></span>');
        let [x, y] = view.toScreen(wx, wy);
        const mx = 36, top = view.cw < 760 && view.ch > 520 ? 290 : 150, bot = view.ch - (document.body.classList.contains('touch') ? 250 : 120);
        const edge = x < mx || x > view.cw - mx || y < top || y > bot;
        if (edge) {
          const cx = view.cw / 2, cy = (top + Math.max(top + 10, bot)) / 2, dx = x - cx, dy = y - cy;
          const k = Math.min((view.cw / 2 - mx) / (Math.abs(dx) || 1e-6), ((Math.max(top + 10, bot) - top) / 2) / (Math.abs(dy) || 1e-6));
          x = cx + dx * k; y = cy + dy * k;
          e.style.setProperty('--a', (Math.atan2(dy, dx) * 180 / Math.PI + 45).toFixed(0) + 'deg');
        }
        e.classList.toggle('edge', edge);
        const t = Math.round(d) + 'm'; if (e._t !== t) { e._t = t; e.firstChild.lastChild.textContent = t; }
        e.style.setProperty('--c', O.act === 'call' || O.kind === 'drop' ? '#8fd3ff' : '#e2b567');
        place(e, x, y);
      }
    }
    for (const [k, e] of this.marks) if (!e._live) { e.remove(); this.marks.delete(k); }
    for (const p of this.pops) { p.t -= dt; const [x, y] = view.toScreen(p.x, p.y); place(p.e, x, y); if (p.t <= 0) p.e.remove(); }
    if (this.pops.length) this.pops = this.pops.filter(p => p.t > 0);
  }
}
