// Heads-up display: canvas markers in the world, DOM panels around them.
import { T } from './tuning.js';
import * as L from './rules.js';
import { SLOT_COL } from './view.js';

const $ = id => document.getElementById(id);
const FONT = '"Chakra Petch", "Segoe UI", system-ui, sans-serif';
const C = { ink: '#eaf6ff', dim: 'rgba(200,230,255,.55)', cyan: '#6fe3ff', amber: '#ffb23e', red: '#ff4a3d', green: '#6dffa8', pink: '#ff6ad5', blue: '#7fb2ff' };
const fmt = n => Math.round(n).toLocaleString('en-US');

export class Hud {
  constructor() {
    this.cv = $('hudc'); this.x = this.cv.getContext('2d');
    this.el = {};
    for (const id of ['hud', 'score', 'chain', 'chainbar', 'mult', 'armor', 'armorlag', 'armorv', 'fuel', 'fuelv', 'ammo', 'ammov', 'lives', 'locks', 'link', 'linkv', 'squad', 'obj', 'objv', 'stagebar', 'stagename', 'banner', 'btitle', 'bsub', 'feed', 'radio', 'warn', 'boss', 'bossfill', 'bosspips', 'bossname', 'hint', 'tally', 'od', 'net', 'speed'])
      this.el[id] = $(id);
    this.cache = {};
    this.reset();
  }
  reset() {
    this.pops = []; this.shown = 0; this.lag = 1; this.lagT = 0; this.lastArmor = 1;
    this.bannerT = 0; this.radioQ = []; this.radioT = 0; this.feedT = []; this.hintT = 0; this.tallyT = 0;
    this.cache = {};
    this.el.feed.textContent = ''; this.el.squad.textContent = '';
    for (const k of ['banner', 'radio', 'hint', 'tally', 'warn']) this.el[k].classList.remove('on');
    this.calls = [];
  }
  resize(w, h) {
    const d = Math.min(devicePixelRatio || 1, 2);
    this.w = w; this.h = h; this.d = d;
    this.cv.width = Math.round(w * d); this.cv.height = Math.round(h * d);
    this.u = Math.max(0.7, Math.min(1.5, Math.min(w, h * 1.6) / 1100));
  }
  text(id, v) { if (this.cache[id] !== v) { this.cache[id] = v; this.el[id].textContent = v; } }
  style(id, prop, v) { const k = id + prop; if (this.cache[k] !== v) { this.cache[k] = v; this.el[id].style[prop] = v; } }
  cls(id, c, on) { const k = id + '.' + c; if (this.cache[k] !== on) { this.cache[k] = on; this.el[id].classList.toggle(c, on); } }
  bump(id) { const e = this.el[id]; e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); }

  banner(title, sub = '', kind = '', dur = T.bannerSec) {
    this.el.btitle.textContent = title; this.el.bsub.textContent = sub;
    const b = this.el.banner; b.className = ''; void b.offsetWidth; b.className = 'on ' + kind;
    this.bannerT = dur;
  }
  say(who, line, col = C.cyan, prio = false) {
    if (this.radioQ.length > 2 && !prio) return;
    const m = { who, line, col };
    if (prio) { this.radioQ.unshift(m); this.radioT = Math.min(this.radioT, 0.3); } else this.radioQ.push(m);
  }
  feed(text, kind = '') {
    const d = document.createElement('div');
    d.className = 'fi ' + kind; d.textContent = text;
    this.el.feed.prepend(d);
    while (this.el.feed.children.length > 5) this.el.feed.lastChild.remove();
    this.feedT.push({ d, t: 2.6 });
  }
  hint(html, dur = 4) {
    if (this.hintsOff) return;
    this.el.hint.innerHTML = html; this.el.hint.classList.add('on'); this.hintT = dur;
  }
  pop(pos, text, col = C.ink, size = 1) {
    if (this.pops.length > 14) this.pops.shift();
    this.pops.push({ pos: pos.slice(), text, col, size, t: 0 });
  }

  handle(g, events) {
    for (const e of events) {
      switch (e.type) {
        case 'kill':
          if (e.mine) { this.pop(e.pos, '+' + fmt(e.pts), e.e.K.heavy ? C.amber : C.ink, e.e.K.heavy ? 1.6 : 1); this.bump('score'); if (e.e.K.heavy) this.feed(`${e.e.K.name} destroyed`, 'gold'); }
          else if (e.by && e.e.K.heavy) this.feed(`${e.by.name} downed a ${e.e.K.name}`, 'mate');
          break;
        case 'assist': this.pop([e.e.pos[0], e.e.pos[1] - 8, e.e.pos[2]], `ASSIST +${fmt(e.pts)}`, C.cyan, 0.85); break;
        case 'multi': this.callout(['', '', '', 'TRIPLE KILL', 'QUAD KILL', 'MEGA KILL'][Math.min(5, e.n)] + (e.n > 5 ? ` ×${e.n}` : ''), `+${fmt(e.pts)}`, C.amber, 1.1, 'multi'); break;
        case 'dodge': this.callout(e.label, `+${fmt(e.pts)}`, e.perfect ? C.cyan : C.ink, e.perfect ? 1.25 : 1, 'dodge'); break;
        case 'near': this.callout('NEAR MISS', `+${fmt(e.pts)}`, '#cfe3f2', 0.8, 'minor'); break;
        case 'crossfire': this.feed(`Crossfire +${fmt(e.pts)}`, 'mate'); break;
        case 'saved': this.callout('WINGMAN SAVED', `+${fmt(e.pts)}`, C.pink, 1.3); break;
        case 'rescued': this.callout('RESCUED', `+${T.rescueRepair} ARMOR`, C.green, 1.2); this.say(e.m?.name || 'Wingman', pick(LINES.rescued), C.green, true); break;
        case 'cover': this.say(e.m.name, pick(LINES.cover), C.pink, true); break;
        case 'mateHit': if (Math.random() < 0.5) this.say(e.m.name, pick(LINES.ouch), C.dim); break;
        case 'pickup': this.callout({ ammo: `+${T.resupplyMissiles} MISSILES`, repair: `+${T.repairAmount} ARMOR`, fuel: 'BURNER FULL' }[e.kind], '', e.kind === 'repair' ? C.green : e.kind === 'fuel' ? C.blue : C.amber); this.bump(e.kind === 'repair' ? 'armorv' : 'ammov'); break;
        case 'refuse': if (e.what !== 'roll') this.bump(e.what === 'boost' ? 'fuelv' : 'ammo'); if (e.what !== 'roll') this.callout(e.what === 'empty' ? 'NO MISSILES' : e.what === 'nolock' ? 'NO LOCK' : 'BURNER CHARGING', '', '#cfe3f2', 0.75, 'minor'); break;
        case 'extend': this.banner('EXTRA JET', 'One more life in reserve', 'good', 2); break;
        case 'objective': this.feed(`Squadron objective complete +${fmt(e.pts)}`, 'gold'); this.say('Overwatch', 'Objective complete. Outstanding work, all callsigns.', C.amber); break;
        case 'overdrive': this.banner('OVERDRIVE', 'Unlimited missiles · Double score', 'od', 2.2); break;
        case 'overdriveEnd': this.feed('Overdrive ended'); break;
        case 'linked': if (!this.saidLink) { this.saidLink = true; this.feed('Formation link: charging Overdrive', 'mate'); } break;
        case 'decoyed': if (g.time - (this.lastDecoy || -9) > 4) { this.lastDecoy = g.time; this.feed('Missile decoyed by flares. Use the cannon!', 'bad'); } break;
        case 'behind': if (g.time - (this.lastBehind || -9) > 6) { this.lastBehind = g.time; this.say('Overwatch', e.e.kind === 'ace' ? 'Ace inbound from your six. Watch for flares.' : 'Bandits on your six!', C.red); } break;
        case 'heavy': if (e.e.kind !== 'ace' && g.time - (this.lastHeavy || -9) > 8) { this.lastHeavy = g.time; this.say('Overwatch', e.e.kind === 'cruiser' ? 'Enemy cruiser ahead. Sink it.' : 'Heavy gunship ahead. Focus fire.', C.amber); } break;
        case 'boss': this.banner('WARNING', 'Airborne fortress LEVIATHAN', 'boss', 3.5); this.say('Overwatch', 'That thing is enormous. Knock out its four turrets!', C.red, true); break;
        case 'core': this.banner('REACTOR EXPOSED', 'Hit the core with everything', 'boss', 2.5); break;
        case 'death': this.banner(e.last ? 'SHOT DOWN' : 'JET LOST', e.cause, 'bad', 2.2); break;
        case 'join': this.feed(`${e.m.name} joined the squadron`, 'mate'); break;
        case 'leave': this.feed(`${e.m.name} left the squadron`); break;
        case 'hurt': this.bump('armorv'); this.lagT = 0.45; if (g.p.armor > 0 && g.p.armor <= T.lowArmor && g.time - (this.lastLow || -99) > 15) { this.lastLow = g.time; this.say('Overwatch', 'Hull critical! Evade and find repairs.', C.red, true); } break;
        case 'clear': this.tally(g, e); break;
      }
    }
  }
  callout(text, sub, col, size = 1, group = '') {
    this.calls = this.calls.filter(c => c.text !== text && !(c.group && c.group === group));
    this.calls.unshift({ text, sub, col, size, t: 0, group });
    if (this.calls.length > 3) this.calls.length = 3;
  }
  tally(g, e) {
    if (g.over) return;
    this.radioQ = []; this.radioT = Math.min(this.radioT, 0.2); this.hintT = Math.min(this.hintT, 0.01);
    const title = e.final ? (e.won ? 'LEVIATHAN DESTROYED' : 'LEVIATHAN ESCAPED') : 'STAGE CLEAR';
    this.banner(title, e.final ? '' : `${g.info.name} secured`, e.final && !e.won ? 'bad' : 'good', 3);
    const rows = [[`Hostiles downed`, `${e.down} / ${e.total}`], ...e.lines.map(([k, v]) => [k, '+' + fmt(v)])];
    if (!e.final) rows.push(['Rearmed', `+${T.stageResupply} missiles · +${T.stageRepair} armor`]);
    this.el.tally.replaceChildren(...rows.map(([k, v], i) => {
      const r = document.createElement('div'); r.style.animationDelay = `${0.8 + i * 0.25}s`;
      const a = document.createElement('span'), b = document.createElement('b'); a.textContent = k; b.textContent = v; r.append(a, b); return r;
    }));
    this.el.tally.classList.add('on'); this.tallyT = 5.5;
    if (!e.final) this.say('Tanker', 'Tanker on station. Topping you off. Fly safe.', C.green);
  }

  // ------------------------------------------------------------ per frame
  update(g, view, dt) {
    const p = g.p;
    // timers
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) this.el.banner.classList.remove('on');
    if (this.hintT > 0 && (this.hintT -= dt) <= 0) this.el.hint.classList.remove('on');
    if (this.tallyT > 0 && (this.tallyT -= dt) <= 0) this.el.tally.classList.remove('on');
    for (const f of this.feedT) if ((f.t -= dt) <= 0) f.d.remove();
    this.feedT = this.feedT.filter(f => f.t > 0);
    this.radioT -= dt;
    if (this.radioT <= 0) {
      const m = this.radioQ.shift();
      if (m && this.radioOn !== false) {
        const b = document.createElement('b'); b.textContent = m.who; b.style.color = m.col;
        this.el.radio.replaceChildren(b, document.createTextNode(' ' + m.line));
        this.el.radio.classList.add('on'); this.radioT = 3.2; this.onRadio?.();
      } else this.el.radio.classList.remove('on');
    }

    // score rolls up
    if (this.shown > g.score) this.shown = g.score;
    this.shown += (g.score - this.shown) * Math.min(1, dt * 10);
    if (g.score - this.shown < 5) this.shown = g.score;
    this.text('score', fmt(this.shown));
    const mul = g.mul * (p.boosting ? T.boostScoreMul : 1) * (g.overdrive ? T.overdriveScoreMul : 1);
    this.text('mult', `×${+mul.toFixed(1)}`);
    this.text('chain', g.chain > 1 ? `${g.chain} CHAIN` : '');
    this.style('chainbar', 'transform', `scaleX(${(g.chainT / T.chainWindowSec).toFixed(3)})`);
    this.cls('mult', 'hot', mul > 1);

    const ar = p.alive ? p.armor / T.armorMax : 0;
    if (ar < this.lastArmor) this.lagT = 0.45;
    this.lastArmor = ar;
    if (ar > this.lag) this.lag = ar; else if ((this.lagT -= dt) <= 0) this.lag = Math.max(ar, this.lag - dt * 0.8);
    this.style('armor', 'transform', `scaleX(${ar.toFixed(3)})`);
    this.style('armorlag', 'transform', `scaleX(${this.lag.toFixed(3)})`);
    this.text('armorv', String(Math.ceil(ar * 100)));
    this.cls('hud', 'low', ar * 100 <= T.lowArmor);
    this.style('fuel', 'transform', `scaleX(${p.boost.toFixed(3)})`);
    this.cls('hud', 'burning', p.boosting);
    const od = g.overdrive;
    this.text('ammov', od ? '∞' : String(p.missiles));
    this.cls('ammo', 'empty', !od && p.missiles < 6);
    this.text('locks', g.locks.length ? `${g.locks.length} LOCK${g.locks.length > 1 ? 'S' : ''}` : '');
    const lives = Math.max(0, g.lives - (p.alive ? 1 : 0));
    if (this.cache.lives !== lives) { this.cache.lives = lives; this.el.lives.innerHTML = '<i></i>'.repeat(lives); this.el.lives.setAttribute('aria-label', `${lives} spare jets`); }
    this.text('speed', `MACH ${(1.1 + (g.speed / L.CRUISE - 1) * 0.6 + p.burn * 0.6).toFixed(2)}`);

    // squadron
    this.cls('hud', 'overdrive', od);
    const lk = od ? (g.w.od - g.now) / L.R.overdriveMs : g.w.link / L.R.linkMax;
    this.style('link', 'transform', `scaleX(${Math.max(0, lk).toFixed(3)})`);
    this.text('linkv', od ? `OVERDRIVE ${Math.ceil((g.w.od - g.now) / 1000)}` : p.linked ? 'LINKED ▲' : 'OVERDRIVE');
    this.cls('linkv', 'hot', p.linked || od);
    this.squad(g);

    // progress
    const fin = L.isFinal(g.n);
    this.text('stagename', `${g.stage + 1}. ${g.info.name}${g.loop ? ` +${g.loop}` : ''}`);
    this.style('stagebar', 'transform', `scaleX(${Math.min(1, g.t / g.end).toFixed(3)})`);
    const need = Math.ceil(g.list.total * L.R.objective);
    this.text('objv', fin ? (g.w.won ? 'Fortress destroyed' : 'Destroy the Leviathan') : g.w.won ? '✓ Objective complete' : `Squadron kills ${g.w.down}/${need}`);
    this.cls('obj', 'done', !!g.w.won);
    const bh = fin && g.t > L.R.bossAtMs / 1000 && g.phase === 'combat' ? g.bossHealth() : null;
    this.cls('boss', 'on', !!bh);
    if (bh) {
      this.style('bossfill', 'transform', `scaleX(${bh.frac.toFixed(3)})`);
      this.text('bossname', bh.exposed ? 'LEVIATHAN · REACTOR' : 'LEVIATHAN · TURRETS');
      this.text('bosspips', '◆'.repeat(4 - bh.parts) + '◇'.repeat(bh.parts));
    }

    // warnings
    let warn = '';
    if (p.alive && !g.over) {
      if (g.threatened) warn = 'MISSILE';
      else if (g.threats.some(m => m.kind === 'flak' && Math.hypot(m.pos[0] - p.x, m.pos[1] - p.y) < T.flakRadiusM)) warn = 'FLAK · MOVE';
    }
    this.text('warn', warn); this.cls('warn', 'on', !!warn);

    const d = this.el.hud.dataset;
    const data = { score: g.score, armor: Math.ceil(p.alive ? p.armor : 0), lives: g.lives, missiles: p.missiles, stage: g.n, kills: g.stats.kills, locks: g.locks.length, phase: g.phase, squad: g.mates.size + 1, online: g.net ? 1 : 0, rolls: g.stats.rolls, fired: g.stats.missiles, shots: g.stats.shots, seed: g.seed, t: Math.floor(g.t), down: g.w.down, x: Math.round(p.x), y: Math.round(p.y) };
    for (const k in data) { const v = String(data[k]); if (d[k] !== v) d[k] = v; }

    this.draw(g, view, dt);
  }

  squad(g) {
    const list = [{ id: 'me', name: 'You', c: g.me?.c ?? 0, score: g.score, k: g.stats.kills, me: true }];
    for (const m of g.mates.values()) list.push({ id: m.seat, name: m.name, c: m.c, score: m.bot ? null : m.score, k: m.kills || 0, bot: m.bot, down: m.down });
    const key = list.map(r => `${r.id}${r.name}${r.c}${r.score}${r.k}${r.down}`).join('|');
    if (key === this.cache.squadKey) return;
    this.cache.squadKey = key;
    list.sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || b.k - a.k);
    this.el.squad.replaceChildren(...list.map(r => {
      const li = document.createElement('li');
      li.className = (r.me ? 'me ' : '') + (r.down ? 'down' : '');
      li.style.setProperty('--c', SLOT_COL[r.c] || '#fff');
      const n = document.createElement('span'), s = document.createElement('b');
      n.textContent = r.name + (r.bot ? ' · AI' : '');
      s.textContent = r.score === null ? `${r.k} ✕` : fmt(r.score);
      li.append(n, s); return li;
    }));
  }

  // ------------------------------------------------------------ canvas
  draw(g, view, dt) {
    const x = this.x, W = this.w, H = this.h, u = this.u, p = g.p;
    x.setTransform(this.d, 0, 0, this.d, 0, 0);
    x.clearRect(0, 0, W, H);
    if (!view.eye || this.hidden) return;
    const P = [0, 0, 0];
    const pr = (a, b, c) => { view.project(a, b, c, P); return [P[0] * W, P[1] * H, P[2]]; };
    const time = g.time;
    const fpx = (view.R.proj[5] * H) / 2; // pixels per metre at 1 m
    x.lineJoin = 'miter'; x.textAlign = 'center'; x.textBaseline = 'middle';
    const label = (t, X, Y, col, size = 13, align = 'center', wt = 600) => {
      x.font = `${wt === 700 ? 'italic 700' : '600'} ${Math.round(size * u)}px ${FONT}`; x.textAlign = align;
      x.lineJoin = 'round'; x.lineWidth = 3.5; x.strokeStyle = 'rgba(0,8,16,.78)'; x.strokeText(t, X, Y); x.fillStyle = col; x.fillText(t, X, Y); x.lineJoin = 'miter';
    };
    const brackets = (X, Y, r, len = 0.4) => {
      const l = r * len * 1.4; x.beginPath();
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { x.moveTo(X + sx * r, Y + sy * (r - l)); x.lineTo(X + sx * r, Y + sy * r); x.lineTo(X + sx * (r - l), Y + sy * r); }
      x.stroke();
    };
    const diamond = (X, Y, r, rot = 0) => { x.beginPath(); for (let i = 0; i < 4; i++) { const a = rot + i * Math.PI / 2; x[i ? 'lineTo' : 'moveTo'](X + Math.cos(a) * r, Y + Math.sin(a) * r); } x.closePath(); x.stroke(); };

    const live = p.alive && !g.over;

    // wingmen
    for (const m of g.mates.values()) {
      if (m.down) continue;
      const [X, Y, Z] = pr(m.x, m.y + 5, m.z);
      if (Z < 1) continue;
      const col = SLOT_COL[m.c] || '#fff';
      x.globalAlpha = 0.85; x.fillStyle = col;
      x.beginPath(); x.moveTo(X, Y); x.lineTo(X - 5 * u, Y - 7 * u); x.lineTo(X + 5 * u, Y - 7 * u); x.fill();
      label(m.name, X, Y - 16 * u, col, 12);
      x.globalAlpha = 1;
    }

    if (live) {
      // targets
      for (const e of g.targets()) {
        const z = e.pos[2] - p.z;
        if (z < 40 || z > 1500) continue;
        const [X, Y, Z] = pr(e.pos[0], e.pos[1], e.pos[2]);
        if (Z < 1 || X < -50 || Y < -50 || X > W + 50 || Y > H + 50) continue;
        const r = Math.max(10 * u, Math.min(80 * u, (e.r / Z) * fpx * 0.8));
        const inRange = z < T.lockRangeM;
        if (e.isCover) {
          x.strokeStyle = C.pink; x.lineWidth = 2.5;
          const rr = Math.max(r, 18 * u) + Math.sin(time * 12) * 3;
          x.beginPath(); x.arc(X, Y, rr, 0, 7); x.stroke();
          diamond(X, Y, rr + 8 * u, time * 3);
          label(`COVER ${e.mate.name.toUpperCase()}`, X, Y - rr - 18 * u, C.pink, 14, 'center', 700);
        } else {
          const heavy = e.K.heavy, tgt = p.target === e;
          x.globalAlpha = inRange ? 0.95 : 0.45;
          x.strokeStyle = e.wind > 0 ? C.red : tgt ? '#fff' : heavy ? C.amber : 'rgba(255,120,90,.9)';
          x.lineWidth = tgt || heavy ? 2 : 1.5;
          if (e.K.ground) { x.beginPath(); x.moveTo(X - r, Y + r * 0.2); x.lineTo(X - r, Y + r * 0.7); x.lineTo(X + r, Y + r * 0.7); x.lineTo(X + r, Y + r * 0.2); x.stroke(); x.beginPath(); x.moveTo(X - 5, Y - r); x.lineTo(X, Y - r + 6); x.lineTo(X + 5, Y - r); x.stroke(); }
          else if (!e.locks) brackets(X, Y, r, heavy ? 0.3 : 0.3);
          if (e.wind > 0) { label('!', X + r + 8 * u, Y - r, C.red, 18, 'center', 700); }
          if (heavy || (e.hp < e.max && tgt)) {
            const bw = Math.max(r * 2, 34 * u), by = Y + r + 6 * u;
            x.fillStyle = 'rgba(0,0,0,.5)'; x.fillRect(X - bw / 2, by, bw, 4 * u);
            x.fillStyle = heavy ? C.amber : C.red; x.fillRect(X - bw / 2, by, bw * (e.hp / e.max), 4 * u);
            if (heavy && !e.K.boss) label(e.flare ? 'FLARES' : e.K.name.toUpperCase(), X, by + 14 * u, e.flare ? '#fff' : C.amber, 12);
          }
          x.globalAlpha = 1;
        }
        // locks
        if (e.acq > 0 && !e.locks) {
          x.strokeStyle = C.amber; x.lineWidth = 1.5; x.globalAlpha = 0.7;
          diamond(X, Y, r * (2.2 - Math.min(1, e.acq / T.lockAcquireSec)), 0); x.globalAlpha = 1;
        }
        if (e.locks) {
          const l = g.locks.find(l => l.e === e), age = l ? time - l.born : 1;
          const k = 1 + Math.max(0, 1 - age / 0.15) * 1.2;
          x.strokeStyle = C.red; x.lineWidth = 2.2;
          diamond(X, Y, (r + 4 * u) * k, Math.max(0, 1 - age / 0.15));
          x.fillStyle = C.red;
          for (let i = 0; i < e.locks; i++) x.fillRect(X - (e.locks * 7 * u) / 2 + i * 7 * u + 1, Y - r - 13 * u, 5 * u, 5 * u);
          if (e.locks > 1 || g.locks[0]?.e === e) label(e.locks > 1 ? `LOCK ×${e.locks}` : 'LOCK', X, Y - r - 24 * u, '#ff7a6e', 12, 'center', 700);
        }
      }
      // incoming from behind
      for (const e of g.enemies) if (!e.dead && e.pos[2] < p.z && e.pos[2] > -130 && (e.kind === 'hunter' || e.kind === 'ace')) {
        const X = W / 2 + (e.pos[0] / 60) * W * 0.3, Y = H - 90 * u;
        x.fillStyle = C.red; x.globalAlpha = 0.5 + 0.5 * Math.sin(time * 20);
        x.beginPath(); x.moveTo(X, Y - 14 * u); x.lineTo(X - 10 * u, Y); x.lineTo(X + 10 * u, Y); x.fill(); x.globalAlpha = 1;
        label('BEHIND', X, Y + 12 * u, C.red, 12);
      }

      // pickups
      for (const k of g.pickups) {
        const [X, Y, Z] = pr(...k.pos); if (Z < 1) continue;
        const col = k.kind === 'repair' ? C.green : k.kind === 'fuel' ? C.blue : C.amber;
        label(k.kind === 'repair' ? '+ REPAIR' : k.kind === 'fuel' ? '» FUEL' : 'AMMO +', X, Y - Math.max(18, (8 / Z) * fpx), col, 13, 'center', 700);
      }

      // threats
      const [hx, hy] = pr(p.x, p.y, p.z);
      for (const m of g.threats) {
        if (m.kind === 'flak') {
          const [X, Y, Z] = pr(m.pos[0], m.pos[1], m.pos[2]);
          const r = (T.flakRadiusM / Z) * fpx, k = 1 - m.fuse / m.max;
          const inside = Math.hypot(m.pos[0] - p.x, m.pos[1] - p.y) < T.flakRadiusM;
          x.globalAlpha = inside ? 1 : 0.6;
          const gr = x.createRadialGradient(X, Y, r * 0.5, X, Y, r);
          gr.addColorStop(0, 'rgba(255,40,60,0)'); gr.addColorStop(1, `rgba(255,40,60,${0.12 + k * 0.2})`);
          x.fillStyle = gr; x.strokeStyle = C.red; x.lineWidth = 2.5;
          x.beginPath(); x.arc(X, Y, r, 0, 7); x.fill();
          x.setLineDash([14 * u, 10 * u]); x.lineDashOffset = time * 40; x.stroke(); x.setLineDash([]);
          x.beginPath(); x.arc(X, Y, r * (1 - k * 0.85), 0, 7); x.stroke();
          x.globalAlpha = 1;
          x.beginPath(); const c = 8 * u; x.moveTo(X - c, Y - c); x.lineTo(X + c, Y + c); x.moveTo(X + c, Y - c); x.lineTo(X - c, Y + c); x.stroke();
        } else if (m.kind === 'missile' && m.homing && !m.mate && m.age > 0) {
          const [X, Y, Z] = pr(...m.pos); if (Z < 1) continue;
          const tti = g.tti(m), r = 12 * u + Math.min(30, tti * 14) * u;
          x.strokeStyle = C.red; x.lineWidth = 2.5;
          x.beginPath(); for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + i * 2.0944; x[i ? 'lineTo' : 'moveTo'](X + Math.cos(a) * r, Y + Math.sin(a) * r); } x.closePath(); x.stroke();
          x.globalAlpha = 0.35; x.setLineDash([4, 6]); x.beginPath(); x.moveTo(X, Y); x.lineTo(hx, hy); x.stroke(); x.setLineDash([]); x.globalAlpha = 1;
          if (tti < 1.2) label(this.rollKey || 'ROLL', X, Y + r + 6, '#fff', 13, 'center', 700);
        }
      }

      // reticle
      if (g.phase !== 'clear') {
        const [ax, ay] = pr(...p.aim);
        const [nx, ny] = pr(p.x + p.dir[0] * 120, p.y + p.dir[1] * 120, p.z + p.dir[2] * 120);
        const coneR = Math.tan(T.lockConeDeg * Math.PI / 180) * fpx * (T.aimDepthM / (T.aimDepthM + 30));
        const hot = !!p.target, col = g.overdrive ? C.blue : hot ? '#ffffff' : C.cyan;
        x.strokeStyle = col; x.lineWidth = 1.5;
        x.globalAlpha = 0.5; x.beginPath(); x.arc(nx, ny, 5 * u, 0, 7); x.stroke();
        x.globalAlpha = 0.28; x.lineWidth = 1;
        x.beginPath();
        for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; x.moveTo(ax + Math.cos(a - 0.45) * coneR, ay + Math.sin(a - 0.45) * coneR); x.arc(ax, ay, coneR, a - 0.45, a + 0.45); }
        x.stroke();
        x.globalAlpha = 1; x.lineWidth = 2;
        const r = (hot ? 13 : 16) * u;
        x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 3;
        x.beginPath();
        for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + (hot ? Math.PI / 4 : 0), c = Math.cos(a), s = Math.sin(a); x.moveTo(ax + c * r * 0.55, ay + s * r * 0.55); x.lineTo(ax + c * r * 1.25, ay + s * r * 1.25); }
        x.stroke();
        x.beginPath(); x.arc(ax, ay, r, 0, 7); x.globalAlpha = 0.8; x.stroke(); x.globalAlpha = 1;
        x.shadowBlur = 0;
        x.fillStyle = col; x.fillRect(ax - 1.5, ay - 1.5, 3, 3);
        // lock pips around the reticle
        const max = g.overdrive ? T.lockMaxOverdrive : T.lockMax;
        for (let i = 0; i < max; i++) {
          const a = Math.PI / 2 - (i - (max - 1) / 2) * 0.24, rr = r + 12 * u;
          x.fillStyle = i < g.locks.length ? C.red : 'rgba(255,255,255,.22)';
          x.beginPath(); x.arc(ax + Math.cos(a) * rr, ay + Math.sin(a) * rr, 3 * u, 0, 7); x.fill();
        }
        // roll cooldown + burner beside the jet
        if (p.rollCool > 0) {
          const [, , hz] = pr(p.x, p.y, p.z), rr = Math.min(90 * u, (9 / Math.max(hz, 5)) * fpx);
          x.lineWidth = 2.5; x.strokeStyle = 'rgba(255,255,255,.55)';
          x.beginPath(); x.arc(hx, hy, rr, Math.PI * 0.3, Math.PI * (0.3 + 0.4 * (1 - p.rollCool / T.rollCooldownSec))); x.stroke();
        }
      }
    }

    // score pops
    for (const q of this.pops) {
      q.t += dt;
      const [X, Y, Z] = pr(q.pos[0], q.pos[1], q.pos[2]);
      if (Z < 1) continue;
      const k = q.t / T.popupSec, s = q.size * (1 + Math.max(0, 0.25 - q.t) * 2);
      x.globalAlpha = Math.min(1, (1 - k) * 2.5);
      label(q.text, X, Y - 10 * u - k * 40 * u, q.col, 17 * s, 'center', 700);
    }
    x.globalAlpha = 1;
    this.pops = this.pops.filter(q => q.t < T.popupSec);

    // callouts
    if (this.calls) {
      let Y = H * 0.7;
      const X = W / 2 + Math.min(W * 0.22, 300 * u);
      for (const c of this.calls) {
        c.t += dt;
        const k = c.t / 1.4, s = c.size * (1 + Math.max(0, 0.12 - c.t) * 4);
        x.globalAlpha = Math.max(0, Math.min(1, (1 - k) * 3));
        const narrow = W < 700, short = H <= 520, cx = narrow ? W / 2 : short ? W * 0.62 : X, al = narrow ? 'center' : 'left';
        const cy = narrow ? Y - H * 0.3 : short ? Y - H * 0.3 : Y;
        label(c.text, cx, cy, c.col, 20 * s, al, 700);
        if (c.sub) label(c.sub, cx, cy + 20 * u * c.size, C.ink, 14, al);
        Y += 46 * u * c.size;
      }
      x.globalAlpha = 1;
      this.calls = this.calls.filter(c => c.t < 1.4);
    }
  }
  clearCanvas() { this.x.setTransform(1, 0, 0, 1, 0, 0); this.x.clearRect(0, 0, this.cv.width, this.cv.height); }
}

const pick = a => a[Math.floor(Math.random() * a.length)];
const LINES = {
  cover: ['I’ve got a missile on me! Little help?', 'Can’t shake this one. Cover me!', 'They’ve locked me up! Take it out!'],
  rescued: ['Splash one. You’re clear.', 'Got your back. Keep flying.', 'Swatted that missile for you.'],
  ouch: ['I’m hit! Still flying.', 'Took one on the chin. I’m okay.'],
};
