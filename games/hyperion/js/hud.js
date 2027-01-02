// Heads-up display, world markers, dialogue and the rhythm lanes.
import { T } from './tuning.js';
import { nameOf } from './cast.js';
import { keyName } from './input.js';
import { clipFor, labelOf } from './voice.js';
import { clamp, hashStr, rng } from './util.js';

const $ = id => document.getElementById(id);
const fmt = n => Math.round(n).toLocaleString('en-US');
const LANE = ['#ffb040', '#60c0ff', '#ff6070', '#80e0a0'];
const LANE_KEYS = ['D', 'F', 'J', 'K'];
const PEERS = ['#6fd6c0', '#8ab8ff', '#e0a0ff', '#b8e070', '#ff9ac8', '#f0f0f0', '#70e0ff'];
// Each fellow pilgrim wears one colour, over their head and in the roster.
export const peerColor = id => PEERS[(Number.isInteger(id) ? Math.abs(id) : hashStr(String(id))) % PEERS.length];

export function hintFor(g, dev, keys) {
  const k = a => keyName(keys[a][0]), t = dev === 'touch', pad = dev === 'pad';
  const A = t ? 'the large button' : pad ? 'X' : `${k('act')} or click`, D = t ? 'Dodge' : pad ? 'A' : k('dodge'), H = t ? 'Heavy' : pad ? 'Y' : `${k('alt')} or right-click`;
  const move = t ? 'Left thumb to move, drag right to look' : pad ? 'Left stick to move' : `${k('up')}${k('left')}${k('down')}${k('right')} to move, drag or ${k('lookL')}/${k('lookR')} to look`;
  switch (g.mode) {
    case 'explore': return `${move}. ${t ? 'Tap the prompt' : pad ? 'Press A' : `Press ${k('use')}`} at each marker.`;
    case 'investigate': return 'Examine the blue clues in any order. The last one closes the case.';
    case 'flight': return `${t ? 'Steer with the left thumb' : pad ? 'Steer with the left stick' : `${k('up')}${k('left')}${k('down')}${k('right')} to steer`} through the rings. ${t ? 'Hold Boost' : `Hold ${pad ? 'RT' : k('sprint')} to boost`}, ${t ? 'Evade' : D} to evade.`;
    case 'rhythm': return t ? 'Tap each lane as its note meets the line.' : pad ? 'Use the D-pad and face buttons in time.' : 'Press D F J K as notes meet the line, or Space for any lane.';
    case 'stealth': return `Keep your distance. When he turns, hold ${t ? 'Hide' : A} to blend in or duck behind cover.`;
    case 'trek': return {
      tesla: `Keep moving. Leave the circles before the lightning falls, or ${D} to roll clear.`, debris: `Watch for falling debris. ${D} to roll clear.`,
      wind: `When the wind rises, hold ${t ? 'Brace' : A} to brace or shelter by the green vines.`, tide: `Slip around the drifting time tides, or ${D} through them.`,
      crowd: `Weave through the press. ${D} to shove past.`, heat: 'Rest in the blue shade before the heat overcomes you.', chase: 'Stay close behind him. Dodge what he throws.', none: 'Walk on with the others.',
    }[g.hz] || '';
  }
  if (g.fighting) {
    if (g.arms === 'rifle') return `${t ? 'Hold Fire' : `Hold ${A} to fire`}. ${t ? 'Burst' : H} for a burst round. ${D} to dodge.${g.core ? ' Keep them off the shield.' : ''}`;
    return `${t ? 'Tap Strike' : `${A} to strike`}, ${H} for a heavy blow, ${D} to dodge.${g.o.timeshift ? ` ${t ? 'Time' : pad ? 'LB' : k('special')} bends time.` : ''}`;
  }
  return '';
}

export class Hud {
  constructor(view, prefs) {
    this.view = view; this.prefs = prefs; this.c = $('marks'); this.x = this.c.getContext('2d');
    this.lc = $('lanes'); this.lx = this.lc.getContext('2d'); this.cache = {}; this.lore = false; this.laneFx = [0, 0, 0, 0];
  }
  text(id, v) { if (this.cache[id] !== v) { this.cache[id] = v; $(id).textContent = v; } }
  bar(id, v) { v = Math.round(clamp(v, 0, 1) * 500) / 500; if (this.cache[id] !== v) { this.cache[id] = v; $(id).style.setProperty('--v', v); } }
  vis(id, on) { on = !on; if (this.cache['h' + id] !== on) { this.cache['h' + id] = on; $(id).hidden = on; } }
  cls(id, c, on) { const k = id + '.' + c; if (this.cache[k] !== on) { this.cache[k] = on; $(id).classList.toggle(c, on); } }
  data(k, v) { v = String(v); if (this.cache['d' + k] !== v) { this.cache['d' + k] = v; $('hud').dataset[k] = v; } }
  resize(w, h) { this.w = w; this.h = h; const s = Math.min(devicePixelRatio || 1, 2); this.s = s; this.c.width = w * s; this.c.height = h * s; this.lw = 0; this.dock(); }
  // Everything written sits along an edge. Where thumbs own the lower corners, or the screen is
  // narrow, gauges move up under the goal. Held upright, subtitles get a strip below the thumbs.
  dock() {
    if (!this.w) return;
    const touch = document.body.classList.contains('touch'), tall = this.h > this.w || this.w < 560, rhythm = this.g?.mode === 'rhythm';
    const raised = touch || tall || this.w < 1100 || this.h <= 520;
    const key = `${touch}${tall}${rhythm}${raised}`; if (key === this.docked) return; this.docked = key;
    const lay = tall ? 'tall' : 'wide'; $('hud').dataset.lay = document.body.dataset.lay = lay;
    $('hud').classList.toggle('raised', raised);
    if (raised) $('lc').append($('vitals')); else $('bc').before($('vitals'));
    if (rhythm && tall) $('tc').append($('subs')); else $('bc').prepend($('subs'));
    if (tall) $('lc').prepend($('banner')); else $('judge').before($('banner'));
  }
  clear() { this.x.setTransform(1, 0, 0, 1, 0, 0); this.x.clearRect(0, 0, this.c.width, this.c.height); }

  reset(g) {
    this.cache = {}; this.docked = ''; this.g = g; this.shown = 0; this.bannerT = 0; this.hintT = 0; this.judgeT = 0; this.order = null;
    for (const k in $('hud').dataset) delete $('hud').dataset[k];
    $('feed').textContent = ''; $('skills').textContent = ''; $('choices').textContent = '';
    const s = g.scene; document.body.dataset.mode = g.mode;
    this.text('chapter', `${s.ch.title} · ${s.si + 1}/${s.ch.scenes.length}`); this.text('scenename', s.title); this.text('goal', s.o.goal || '');
    const armed = g.fighting || g.mode === 'flight' || g.mode === 'stealth' || (g.mode === 'trek' && g.hz !== 'none');
    this.vis('vitals', armed); this.cls('hud', 'armed', armed);
    this.text('hplabel', g.mode === 'flight' ? (g.veh.rider ? 'Nerve' : 'Hull') : 'Health');
    this.vis('rhythm', g.mode === 'rhythm'); this.vis('result', false); this.cls('hud', 'over', false);
    this.vis('talk', false); this.cls('hud', 'talking', false); this.vis('prompt', false); this.cls('hud', 'near', false); document.body.classList.remove('near'); this.vis('boss', false);
    this.cls('bark', 'on', false); this.cls('hud', 'speaking', false); this.cls('warn', 'on', false); this.cls('banner', 'on', false); this.cls('hud', 'intro', false); this.cls('hud', 'titled', false);
    this.text('hint', ''); this.text('judge', '');
    this.skills = [];
    for (const b of $('pads').children) b.style.removeProperty('--v');
    const add = (id, label, key, get) => { const e = document.createElement('span'); e.className = 'skill'; e.innerHTML = '<kbd></kbd> '; e.firstChild.textContent = keyName(this.prefs.keys[key][0]); e.append(label); $('skills').append(e); this.skills.push({ e, get, pad: $('pads').querySelector(`[data-act=${key}]`) }); };
    if (g.fighting) { add('alt', g.arms === 'rifle' ? 'Burst' : 'Heavy', 'alt', () => g.p.cd / (g.arms === 'rifle' ? T.burstCooldownS : T.heavyCooldownS)); if (g.o.timeshift) add('sp', 'Bend time', 'special', () => g.p.shiftCd / (T.shiftS + T.shiftCooldownS)); }
    if (g.mode === 'flight') add('ev', 'Evade', 'dodge', () => g.evadeCd / (T.evadeS + 0.5));
    this.lw = 0; this.dock();
  }
  banner(kicker, title, sub, t = 3.2, intro = false) {
    this.text('bkicker', kicker); this.text('btitle', title); this.text('bsub', sub || ''); this.bannerT = t;
    this.cls('banner', 'on', true); this.cls('hud', 'intro', intro); this.cls('hud', 'titled', true);
  }
  hint(t, dur = 9) { this.text('hint', this.prefs.hints ? t : ''); this.hintT = dur; }
  feed(t) { const f = $('feed'), d = document.createElement('div'); d.textContent = t; f.append(d); while (f.children.length > 3) f.firstChild.remove(); setTimeout(() => d.remove(), 2700); }

  handle(g, e) {
    switch (e.type) {
      case 'score': this.feed(`${e.why} +${e.n}`); break;
      case 'bark': if (e.b) { const c = clipFor(e.b); this.text('barkwho', nameOf(c ? labelOf(c) : e.b.s)); this.text('barktext', e.b.t); } this.cls('bark', 'on', !!e.b); this.cls('hud', 'speaking', !!e.b); break;
      case 'line': this.line(g, e); break;
      case 'talkEnd': this.vis('talk', false); this.cls('hud', 'talking', false); break;
      case 'wrong': { const b = $('choices').querySelector(`[data-pick="${e.i}"]`); if (b) b.disabled = true; this.feed('That does not fit'); break; }
      case 'wave': if (e.of > 1 && e.n > 1) this.banner(`Wave ${e.n} of ${e.of}`, e.n === e.of ? 'The last stand' : 'They come', '', 1.6); break;
      case 'rescue': this.banner('', 'You are not alone', '', 1.8); break;
      case 'phase': this.feed(`${nameOf(e.f.who)} grows fiercer`); break;
      case 'overheat': this.feed('Weapon overheated'); break;
      case 'ring': if (e.streak > 1) this.feed(`${e.streak} rings in a row`); break;
      case 'zone': this.banner('Through the portal', ['The redwoods', 'The violet marsh', 'The frozen wood', 'The olive shore'][e.i] || '', '', 1.6); break;
      case 'shrike': this.banner('', 'The Shrike', '', 2.4); break;
      case 'shift': if (e.on) this.feed('Time slows'); break;
      case 'note': this.laneFx[e.n.lane] = 1; this.judge(e.n.word ? `“${e.n.word}”` : (e.perfect ? 'Perfect' : 'Good') + (e.combo > 2 ? ` ×${e.combo}` : ''), e.n.word ? 0.6 : 1); break;
      case 'miss': this.judge('Missed'); break;
      case 'strum': if (e.lane >= 0) this.laneFx[e.lane] = 0.4; break;
      case 'visited': this.feed(`+${T.scoreStop}`); break;
    }
  }
  judge(t, s = 0.8) { this.text('judge', t); this.judgeT = s; this.cls('judge', 'ahead', false); }

  line(g, e) {
    if (!g.talk) return; // skipped past within the same frame
    const b = e.b, asking = b.q && !e.reply;
    this.vis('talk', true); this.cls('hud', 'talking', true); $('talkbody').scrollTop = 0;
    const c = this.clip = clipFor(b, e.reply ? e.pick ?? g.talk.pick : null);
    const who = c ? labelOf(c) : e.reply ? g.scene.who : b.s;
    this.asking = !!asking; this.reading = false; this.askLabel = b.quiz ? 'Deduction' : 'Choose';
    this.text('talkwho', asking ? (c && who ? nameOf(who) : this.askLabel) : nameOf(who));
    this.text('talktext', asking ? b.q : (c?.lead ? `“${c.lead}” ` : '') + (e.reply || b.t));
    this.cls('talktext', 'narr', !who && !asking);
    const ch = $('choices'); ch.textContent = ''; this.order = [];
    if (asking) {
      const list = (b.quiz || b.opts.map(o => o[0])).map((t, i) => [t, i]);
      if (b.quiz) { const r = rng(hashStr(b.q)); for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } }
      list.forEach(([t, i], n) => {
        const btn = document.createElement('button'); btn.dataset.pick = i;
        const k = document.createElement('kbd'); k.textContent = n + 1; const s = document.createElement('span'); s.textContent = t; btn.append(k, s);
        btn.onclick = ev => { ev.stopPropagation(); this.onPick?.(i); }; ch.append(btn); this.order.push(i);
      });
    }
    this.cls('talk', 'asking', !!asking); this.vis('next', !asking); if (asking) this.vis('autotalk', false); this.vis('skiptalk', !asking); this.vis('more', !!b.d);
    this.cls('talkbar', 'odd', [...$('talkbar').children].filter(b => !b.hidden).length % 2 === 1);
    if (b.d) { this.text('detailh', b.h + '.'); this.text('detaild', b.d); }
    this.vis('talkdetail', !!b.d && this.lore); this.cls('talk', 'reading', !!b.d && this.lore); $('more').setAttribute('aria-expanded', String(this.lore));
    this.data('line', g.talk.i); this.data('asking', asking ? 1 : 0);
  }
  // Follow the voice through a line: name whoever is speaking and fill the Continue button.
  voice(g, auto) {
    const v = g.voice, c = this.clip;
    const mine = !!(v && g.talk && v.c === c);
    // words are hidden only while they can be heard
    const hush = !this.prefs.subs && !!v?.on;
    this.cls('hud', 'hush', hush && !g.talk);
    this.cls('talk', 'hush', hush && mine && !this.asking);
    if (mine && c.turns.length > 1) {
      if (v.who) this.text('talkwho', nameOf(v.who));
      this.cls('talktext', 'narr', !v.who);
    }
    this.vis('autotalk', (!!g.spoken || mine) && !this.asking);
    if (g.talk) this.cls('talkbar', 'odd', [...$('talkbar').children].filter(b => !b.hidden).length % 2 === 1);
    if (this.cache['autotalk.lit'] !== !!this.prefs.auto) $('autotalk').setAttribute('aria-pressed', String(!!this.prefs.auto));
    this.cls('autotalk', 'lit', !!this.prefs.auto);
    this.bar('next', mine && auto ? v.t / c.dur : 0);
    this.data('voice', v ? (v.on ? 'on' : 'done') : 'off'); this.data('clip', v ? v.c.id : ''); this.data('subs', hush ? 0 : 1);
  }
  toggleLore() { this.lore = !this.lore; this.reading = this.lore; this.vis('talkdetail', this.lore && !!this.g.line?.d); this.cls('talk', 'reading', !$('talkdetail').hidden); $('more').setAttribute('aria-expanded', String(this.lore));
    const b = $('talkbody'); b.scrollTop = this.lore && $('talkdetail').offsetLeft <= $('talkline').offsetLeft ? b.scrollHeight : 0; }

  update(g, dt, dev) {
    const p = g.p;
    this.dock();
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) { this.cls('banner', 'on', false); this.cls('hud', 'intro', false); this.cls('hud', 'titled', false); }
    // hints wait their turn behind speech and prompts
    if (this.hintT > 0 && !g.bark && !g.talk && !g.near && (this.hintT -= dt) <= 0) this.text('hint', '');
    if (this.judgeT > 0 && (this.judgeT -= dt) <= 0) this.text('judge', '');
    this.shown = g.score - this.shown < 2 ? g.score : this.shown + (g.score - this.shown) * Math.min(1, dt * 10);
    this.text('score', fmt(Math.floor(this.shown)));
    const hp = Math.ceil(p.hp);
    this.data('score', g.score); this.data('hp', hp); this.data('scene', g.scene.i); this.data('mode', g.mode); this.data('state', g.done ? 'done' : g.failed ? 'failed' : g.talk ? 'talk' : 'live');
    this.data('progress', Math.round(g.progress * 100));
    this.bar('goalbar', g.progress); this.bar('hpbar', p.hp / p.maxHp); this.bar('hplag', p.hp / p.maxHp); this.text('hpv', String(hp));
    for (const s of this.skills) { const v = clamp(s.get(), 0, 1).toFixed(2); if (v !== s.v) { s.v = v; s.e.style.setProperty('--v', v); s.pad?.style.setProperty('--v', v); } }

    let count = '', g2 = null, warn = '';
    if (g.stops.length) {
      const n = g.stops.filter(s => s.done).length; count = `${n} of ${g.stops.length} ${g.mode === 'investigate' ? 'clues' : 'found'}`;
      if (g.idleT > T.hintAfterS && !g.talk) { g.idleT = 0; this.hint('Follow the marker on screen to continue.', 6); }
    } else if (g.mode === 'survive') { count = `Hold for ${Math.ceil(Math.max(0, g.clock))} s`; g2 = ['Shield', g.core.hp / 100, Math.ceil(g.core.hp)]; }
    else if (g.fighting) { count = g.o.boss ? '' : `${g.stats.kills} of ${g.total} defeated`; if (g.arms === 'rifle') g2 = ['Heat', p.heat, p.over > 0 ? 'HOT' : Math.round(p.heat * 100), true]; }
    else if (g.mode === 'flight') { count = `${g.stats.rings} of ${g.rings.length} rings`; g2 = ['Boost', g.boost, Math.round(g.boost * 100)]; if (g.locks.length) warn = 'Incoming fire'; }
    else if (g.mode === 'rhythm') count = `${g.got} of ${g.notes.length}`;
    else if (g.len) {
      count = `${Math.max(0, Math.ceil(g.len + p.z))} m to go`;
      if (g.hz === 'heat') { g2 = ['Heat', g.heat / 100, Math.round(g.heat), true]; if (g.heat > 75 && !g.inShade) warn = 'Find shade'; }
      if (g.hz === 'wind' && g.gust.st !== 'calm') warn = g.holding ? 'Holding fast' : 'Gust coming. Brace!';
      if (g.hz === 'chase') { g2 = ['Gap', 1 - (g.gap || 0) / T.chaseMaxM, Math.max(0, Math.round(g.gap || 0)) + 'm']; if (g.gap > T.chaseMaxM * 0.7) warn = 'He is getting away'; }
      if (g.hz === 'tail') { g2 = ['Suspicion', g.alert, Math.round(g.alert * 100), true]; if (g.glance.st !== 'walk') warn = g.hidden ? 'Hidden' : 'He is looking back'; else if (g.gap < T.sneakNearM + 1) warn = 'Too close'; else if (g.gap > T.sneakFarM) warn = 'Keep up'; }
    }
    if (g.done || g.failed || g.talk) warn = '';
    // distances and names live here, at the edge; the markers themselves carry no words
    const m = o => `${Math.round(Math.hypot(o.x - p.x, o.z - p.z))} m`;
    if (g.stops.length) { const st = this.nearest(g); if (st && st !== g.near && !g.talk) count += ` · ${m(st)} away`; }
    else if (g.mode === 'flight') { const r = g.rings.find(r => r.d > g.dist); if (r) count += ` · next in ${Math.round(r.d - g.dist)} m`; }
    else if (g.quarry) count += ` · ${nameOf(g.quarry.who)}`;
    else if (g.shades) { const s = g.shades.find(s => s.z < p.z - 2); if (s) count += ` · shade in ${m(s)}`; }
    this.text('goalcount', count);
    this.vis('g2', !!g2); if (g2) { this.text('g2label', g2[0]); this.bar('g2bar', g2[1]); this.text('g2v', String(g2[2])); this.cls('g2', 'hot', !!g2[3]); }
    if (warn) this.text('warn', warn); this.cls('warn', 'on', !!warn);
    const boss = g.foes.find(f => f.boss && f.st !== 'dead');
    this.vis('boss', !!boss); if (boss) { this.text('bossname', nameOf(boss.who)); this.bar('bossbar', boss.hp / boss.maxHp); }
    const near = g.near && !g.talk && !g.done;
    this.vis('prompt', !!near); this.cls('hud', 'near', !!near); if (this.cache.near !== !!near) { this.cache.near = !!near; document.body.classList.toggle('near', !!near); }
    if (near) { const who = g.near.npc?.who || g.guide?.who; this.text('prompttext', who ? `Speak with ${nameOf(who)}` : g.near.head?.h || 'Look'); this.text('promptkey', dev === 'pad' ? 'A' : keyName(this.prefs.keys.use[0])); }
    this.draw(g);
    if (g.mode === 'rhythm') {
      if (this.judgeT <= 0 && g.song.words) { const n = g.notes.find(n => !n.st); this.text('judge', n?.word && n.t - g.clockR < T.leadS ? n.word : ''); this.cls('judge', 'ahead', true); }
      this.lanes(g, dt, dev);
    }
  }

  nearest(g) { const p = g.p; let b = null, d = 1e9; for (const s of g.stops) if (g.open(s)) { const k = Math.hypot(s.x - p.x, s.z - p.z); if (k < d) { d = k; b = s; } } return b; }

  draw(g) {
    const x = this.x, V = this.view, w = this.w, h = this.h; this.clear();
    if (g.talk || g.done || g.failed || !w) return;
    x.setTransform(this.s, 0, 0, this.s, 0, 0); x.lineJoin = 'round';
    const mark = (o, dy, c, edge = true) => {
      const s = V.project(o.x, o.y + dy, o.z); let px = s.x, py = s.y; const m = 46;
      const off = s.behind || px < m || px > w - m || py < m || py > h - m;
      if (off) {
        if (!edge) return;
        let dx = px - w / 2, dyy = py - h / 2; if (s.behind) { dx = -dx; dyy = Math.abs(dyy) + h * 0.3; }
        const k = Math.min((w / 2 - m) / (Math.abs(dx) || 1e-3), (h / 2 - m - 40) / (Math.abs(dyy) || 1e-3)); px = w / 2 + dx * k; py = h / 2 + dyy * k;
      }
      x.save(); x.translate(px, py); x.rotate(Math.PI / 4); x.fillStyle = 'rgba(0,0,0,.5)'; x.strokeStyle = c; x.lineWidth = 2.5; x.fillRect(-7, -7, 14, 14); x.strokeRect(-7, -7, 14, 14); x.fillStyle = c; x.fillRect(-3, -3, 6, 6); x.restore();
    };
    for (const st of g.stops) if (g.open(st) && st !== g.near) mark(st, st.npc || st.guided ? 2.3 : 1.6, g.mode === 'investigate' ? '#7cd0ff' : '#f6d080');
    if (g.len && g.mode === 'trek') { const z = -g.len, gx = g.L.path.x(z); mark({ x: gx, y: g.L.ground(gx, z), z }, 3, '#f6d080'); }
    if (g.quarry) mark(g.quarry, 2.3, g.hz === 'tail' ? (g.glance.st === 'walk' ? '#e8e0d0' : '#ff6050') : '#ff8060');
    if (g.shades) { const s = g.shades.find(s => s.z < g.p.z - 2); if (s) mark(s, 2, '#8ad0ff'); }
    for (const f of g.foes) {
      if (f.st === 'dead') continue;
      const s = V.project(f.x, f.y + 2.15, f.z);
      if (s.behind || s.x < 0 || s.x > w) { mark(f, 1.2, '#ff5040'); continue; }
      if (!f.boss) { x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(s.x - 26, s.y - 3, 52, 6); x.fillStyle = f.st === 'wind' ? '#ffb040' : '#e8503c'; x.fillRect(s.x - 25, s.y - 2, 50 * clamp(f.hp / f.maxHp, 0, 1), 4); }
      if (f.st === 'wind') { // a warning wedge
        x.beginPath(); x.moveTo(s.x - 9, s.y - 26); x.lineTo(s.x + 9, s.y - 26); x.lineTo(s.x, s.y - 9); x.closePath(); x.lineWidth = 3.5; x.strokeStyle = 'rgba(0,0,0,.75)'; x.stroke(); x.fillStyle = '#ffb040'; x.fill();
      }
      if (f === g.target) { const c = V.project(f.x, f.y + 1.2, f.z); x.strokeStyle = '#ffd080'; x.lineWidth = 2; for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(c.x, c.y, 18, i * 1.5708 + 0.3, i * 1.5708 + 1.27); x.stroke(); } }
    }
    if (g.fighting && g.arms === 'rifle') { x.strokeStyle = 'rgba(255,255,255,.8)'; x.lineWidth = 2; x.beginPath(); x.arc(w / 2, h / 2 - (V.lift || 0), 5 + g.p.heat * 8, 0, 7); x.stroke(); }
    if (g.mode === 'flight') { const r = g.rings.find(r => r.d > g.dist); if (r) mark(r, 0, '#f6d080'); }
    for (const pr of V.peers) if (g.mode !== 'rhythm' && g.mode !== 'talk') { const s = V.project(pr.x, pr.y + (g.veh ? g.veh.r + 2 : 2.2), pr.z); if (!s.behind) { x.beginPath(); x.arc(s.x, s.y, 6, 0, 7); x.lineWidth = 3; x.strokeStyle = 'rgba(0,0,0,.7)'; x.stroke(); x.fillStyle = peerColor(pr.id); x.fill(); } }
  }

  lanes(g, dt, dev) {
    const c = this.lc, x = this.lx;
    if (!this.lw) { this.lw = c.clientWidth; this.lh = c.clientHeight; c.width = this.lw * this.s; c.height = this.lh * this.s; }
    const w = this.lw, h = this.lh; if (!w) return;
    x.setTransform(this.s, 0, 0, this.s, 0, 0); x.clearRect(0, 0, w, h);
    const lw = w / 4, hit = h - 54;
    const bg = x.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, 'rgba(10,8,12,0)'); bg.addColorStop(0.4, 'rgba(10,8,12,.55)'); bg.addColorStop(1, 'rgba(10,8,12,.8)'); x.fillStyle = bg; x.fillRect(0, 0, w, h);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    for (let i = 0; i < 4; i++) {
      const cx = lw * (i + 0.5), f = this.laneFx[i] = Math.max(0, this.laneFx[i] - dt * 4);
      x.fillStyle = 'rgba(255,255,255,.08)'; x.fillRect(lw * i, h * 0.2, 1, h);
      if (f > 0) { x.globalAlpha = f * 0.35; x.fillStyle = LANE[i]; x.fillRect(lw * i, hit - 160, lw, 160); x.globalAlpha = 1; }
      x.strokeStyle = LANE[i]; x.lineWidth = 2.5; x.beginPath(); x.arc(cx, hit, 20 + f * 6, 0, 7); x.stroke();
      x.fillStyle = '#f1e9da'; x.font = '800 16px Alegreya, sans-serif'; x.fillText(dev === 'keys' ? LANE_KEYS[i] : g.song.labels[i], cx, hit + (dev === 'keys' ? 0 : 38));
    }
    for (const n of g.notes) {
      const d = n.t - g.clockR; if (d > T.leadS || n.st > 0 || d < -0.4) continue;
      const y = hit - d / T.leadS * hit, cx = lw * (n.lane + 0.5);
      x.globalAlpha = n.st < 0 ? 0.3 : clamp((T.leadS - d) * 3, 0, 1);
      x.fillStyle = LANE[n.lane]; x.shadowColor = LANE[n.lane]; x.shadowBlur = 14; x.beginPath(); x.arc(cx, y, 15, 0, 7); x.fill(); x.shadowBlur = 0;
      x.fillStyle = '#fff'; x.beginPath(); x.arc(cx, y, 6, 0, 7); x.fill();
      x.globalAlpha = 1;
    }
  }
}
