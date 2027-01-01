// DOM overlay: gauges, subtitles, actions, markers.
import { T } from './tuning.js';
import { CAST, HOME } from './story.js';
import { STATUS } from './front.js';
import { clamp } from './rng.js';
import { groundY } from './layout.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const setText = (e, t) => { if (e.textContent !== t) e.textContent = t; };
const setAttr = (e, k, v) => { v = String(v); if (e.getAttribute(k) !== v) e.setAttribute(k, v); };

export const keyName = c => ({ Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Shift', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Tab: 'Tab', Enter: 'Enter', ControlLeft: 'Ctrl' }[c] ?? c.replace(/^Key|^Digit/, ''));

const DIR = b => Math.abs(b) < 0.35 ? 'ahead' : Math.abs(b) > 2.5 ? 'behind' : b < 0 ? 'left' : 'right';
const ARROW = { ahead: '↑', behind: '↓', left: '←', right: '→' };

export function speaker(who, w) {
  if (who === 'you') return 'You';
  if (who === 'rescued') return w.rescued?.name ?? '';
  if (who.startsWith('line:')) return w.line[who.slice(5)]?.name ?? 'Runner';
  return CAST[who]?.name ?? who;
}

export class Hud {
  constructor({ onAct, onRelease, prefs, keys }) {
    Object.assign(this, { onAct, onRelease, prefs, keys });
    this.root = $('hud');
    this.g = {};
    for (const id of ['Health', 'Morale', 'Officer', 'Water']) { const e = $('g' + id); this.g[id] = { e, b: e.querySelector('b'), s: e.querySelector('s'), t: e.querySelector('em') }; }
    this.mag = $('mag');
    for (let i = 0; i < T.magSize; i++) this.mag.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 8 24"><use href="#i-round"/></svg>');
    this.faces = Object.fromEntries([...document.querySelectorAll('#compass button')].map(b => [b.dataset.face, b]));
    this.marks = new Map(); this.edges = new Map();
    this.actEls = [];
    this.reset(null);
  }
  reset(w) {
    this.w = w; this.queue = []; this.lines = []; this.alertT = 0; this.hintT = 0; this.hintId = null; this.clueN = -1; this.slow = 0; this.notesOpen = null; this.wasActive = false; this.voicePing = 0; this.hitT = 0;
    for (const id of ['subs', 'toasts', 'acts', 'marks', 'edges', 'clues']) $(id).replaceChildren();
    this.marks.clear(); this.edges.clear(); this.actEls = []; this.actSig = '';
    $('alert').className = ''; $('alert').replaceChildren(); $('hint').hidden = true; this.acts = null; $('notes').hidden = true;
  }

  // ---------- text ----------
  say(who, text, o = {}) {
    const item = { who, text, ...o, at: this.w.t };
    const pri = o.pri ?? (o.idle ? -1 : 0);
    item.pri = pri;
    if (pri < 0 && (this.lines.length || this.queue.length)) return;
    if (this.lines.some(l => l.text === text) || this.queue.some(l => l.text === text)) return;
    // Urgent words and the player's own cut in; the rest wait their turn briefly.
    if (pri >= 2 || who === 'you' || o.now) { this.show(item); return; }
    this.queue.push(item);
    if (this.queue.length > 3) { this.queue.sort((a, b) => b.pri - a.pri); this.queue.length = 3; }
  }
  show(item) {
    const cls = item.cls ?? (item.who === 'you' ? 'you' : item.who?.startsWith('line:') ? 'wire' : '');
    const e = el('div', 'line ' + cls);
    const name = item.name ?? (item.who ? speaker(item.who, this.w) : '');
    if (name) e.append(el('b', '', name));
    e.append(document.createTextNode(item.text));
    $('subs').append(e);
    const dur = clamp(2.2 + item.text.length * 0.055, 2.8, 6.5);
    this.lines.push({ ...item, e, t: dur, age: 0 });
    const max = 2;
    while (this.lines.filter(l => !l.dying).length > max) this.kill(this.lines.find(l => !l.dying));
  }
  kill(l) { l.dying = true; l.t = Math.min(l.t, 0.4); l.e.classList.add('out'); }
  alert(text, sub = '', cls = '', dur = 2.6) {
    const a = $('alert'); a.replaceChildren(document.createTextNode(text)); if (sub) a.append(el('small', '', sub));
    a.className = 'on ' + cls; this.alertT = dur;
  }
  toast(text, cls = '') {
    const box = $('toasts');
    if ([...box.children].some(c => c.textContent === text)) return;
    const t = el('div', 'toast ' + cls, text); box.prepend(t);
    while (box.children.length > 3) box.lastChild.remove();
    setTimeout(() => t.remove(), 4600);
  }
  caption(text, x, z, view) {
    if (!this.prefs.captions) return;
    const d = x === undefined ? '' : DIR(view.bearing(x, z));
    this.toast(d ? `${ARROW[d]} ${text}` : text, 'cap');
  }
  hint(id, html, dur = 7) {
    if (!this.prefs.hints) return;
    const h = $('hint'); h.innerHTML = html; h.hidden = false; this.hintT = dur; this.hintId = id;
    h.style.animation = 'none'; void h.offsetWidth; h.style.animation = '';
  }
  unhint(id) { if (!id || this.hintId === id) { $('hint').hidden = true; this.hintId = null; this.hintT = 0; } }
  k(action) { return `<kbd>${keyName(this.keys[action])}</kbd>`; }

  on(e, view) {
    const w = this.w, touch = document.body.classList.contains('touch');
    const sideName = s => s === 'left' ? 'west' : s === 'right' ? 'east' : s === 'dugout' ? 'shelter' : 'parapet';
    switch (e.type) {
      case 'say': this.say(e.who, e.text, { pri: e.pri ?? (e.story ? 1 : e.idle ? -1 : 0), now: e.shout }); break;
      case 'note': this.say(null, e.text, { cls: 'note', pri: 1 }); break;
      case 'glimpse': this.say(null, e.text, { cls: 'note', name: 'You see', now: true }); this.openNotes(); break;
      case 'voice': {
        const d = DIR(view.bearing(e.x, e.z));
        let text = e.text;
        if (e.muffled && !e.near && !text.startsWith('(')) text = text.split(' ').map((wd, i) => i % 2 ? '…' : wd).join(' ') + ' (muffled)';
        for (const l of this.lines) if (l.cls === 'voice' && !l.dying) this.kill(l);
        this.say(null, text, { cls: 'voice', name: e.who ?? (e.near ? 'The man' : `Voice ${ARROW[d]}`), now: true });
        this.voicePing = 4;
        break;
      }
      case 'refuse': if (e.why) this.toast(e.why); break;
      case 'morale': this.toast(`${e.d > 0 ? '▲' : '▼'} ${e.why}`, e.d > 0 ? 'up' : 'down'); break;
      case 'ammo': this.toast(e.flare ? '+1 flare' : `+${e.n} ${e.n === 1 ? 'round' : 'rounds'}`, 'up'); break;
      case 'misfire': this.toast('Misfire. The round was wet.', 'down'); break;
      case 'dry': if (w.p.spare === 0) this.alert('Empty', 'No rounds left', 'danger', 1.6); break;
      case 'contact': this.alert(e.assault ? 'Stand to!' : 'Movement in front', e.assault ? 'They are coming in force' : `${ARROW[DIR(view.bearing(e.x, -30))]} raiders approaching`, 'danger'); break;
      case 'repelled': this.alert('They fall back', '', '', 2.2); break;
      case 'incoming':
        if (e.gas) this.caption('A soft, dull burst', e.x, e.z, view);
        else if (e.near) { if (w.p.up) this.alert('Get down!', touch ? 'Shell incoming' : `${keyName(this.keys.duck)} to duck`, 'danger', 1.5); this.caption('Shell screaming in close', e.x, e.z, view); }
        break;
      case 'plop': break;
      case 'sniperWarn': this.alert('Sniper', touch ? 'Get your head down' : `Get down · ${keyName(this.keys.duck)}`, 'danger', 2); this.caption('Bullet cracks past'); break;
      case 'glint': this.alert('Down!', '', 'danger', 0.9); break;
      case 'smell': this.alert('A sweetish smell', 'Something on the wind', 'gas', 3.2); break;
      case 'gasIn': this.alert('Gas!', touch ? 'Respirator on' : `Respirator · ${keyName(this.keys.mask)}`, 'gas', 3); break;
      case 'smellFades': this.toast('The smell thins away'); break;
      case 'allClear': this.toast('The gas has passed', 'up'); break;
      case 'bleed': this.toast('✚ Lt. Hale is bleeding', 'down'); break;
      case 'breach': this.toast(`Water breaking in · ${sideName(e.side)}`, 'down'); break;
      case 'manState': {
        const n = CAST[e.who].short;
        if (e.state === 'shaken') this.toast(`${n} is badly shaken`, 'down');
        if (e.state === 'panic') this.alert(`${n} is breaking`, `Go to him · ${sideName(w.men[e.who].side)}`, 'danger');
        if (e.state === 'bolting') this.alert(`${n} is running!`, `Stop him · ${sideName(w.men[e.who].side)}`, 'danger', 3);
        break;
      }
      case 'breaking': this.alert('The post is close to breaking', 'Steady your men', 'danger', 3); break;
      case 'officerDied': this.alert('Lt. Hale is dead', '', '', 3.5); break;
      case 'struggle': if (e.side !== w.p.facing) this.alert(e.kind === 'bomb' ? 'Bomb!' : 'Behind you!', `Turn ${sideName(e.side)}`, 'danger', 1.5); break;
      case 'voiceStart': this.notesOpen = null; break;
      case 'goOut': this.notesOpen = false; for (const l of this.lines) if (l.cls === 'voice' && !l.dying) this.kill(l); this.queue = []; break;
      case 'down': this.unhint('duck'); break;
      case 'discover': this.unhint('crawl'); break;
      case 'clue': this.openNotes(); if (e.note && !this.notesOpen) this.toast('✎ ' + e.note); break;
      case 'learn': this.toast(e.what === 'word' ? `Password: ${w.voice.c.word}` : `Missing: ${w.voice.c.patrol.join(' and ')}`, 'up'); break;
      case 'trap': this.alert('A trap!', w.out ? 'Get back to the trench' : '', 'danger', 2.5); break;
      case 'shot': if (e.who === 'you' && e.hit === 'raider') this.hitT = 0.25; break;
      case 'cue': {
        const C = { clink: 'Metal on metal', wire: 'Wire shaking', splashFar: 'Splashing out there', whistle: 'Whistles blowing', scramble: 'Scrambling at the parapet', wirewind: 'Wind moaning in the wire' };
        if (e.sound === 'gongFar') this.caption('Gas gong along the line', e.side === 'left' ? -30 : 30, 0, view);
        else if (C[e.sound]) this.caption(C[e.sound], e.x, e.z, view);
        break;
      }
      case 'mg': this.caption('Machine-gun fire', e.x, -80, view); break;
      case 'flare': if (e.by === 'left' || e.by === 'right') this.caption(`Flare from ${w.line[e.by]?.name ?? 'next door'}`, e.x, e.z, view); break;
      case 'leak': this.alert('They are through', `${w.overrun} of ${T.overrunCount} before the post falls`, 'danger', 2.5); break;
    }
  }
  openNotes() { if (this.notesOpen === null && innerWidth > 900 && innerHeight > 520) this.notesOpen = true; }
  toggleNotes() { this.notesOpen = !$('notes').hidden ? false : true; this.slow = 0; }

  // ---------- frame ----------
  update(dt, view, input) {
    const w = this.w, p = w.p;
    // subtitles
    for (const l of this.lines) { l.t -= dt; l.age += dt; if (l.t < 0.4 && !l.dying) this.kill(l); if (l.t <= 0) l.e.remove(); }
    this.lines = this.lines.filter(l => l.t > 0);
    this.queue = this.queue.filter(q => w.t - q.at < (q.pri > 0 ? 14 : 6));
    const live = this.lines.filter(l => !l.dying);
    if (this.queue.length && (live.length === 0 || (live.length < 2 && live.every(l => l.age > 2.4)))) {
      this.queue.sort((a, b) => b.pri - a.pri || a.at - b.at); this.show(this.queue.shift());
    }
    if (this.alertT > 0 && (this.alertT -= dt) <= 0) { $('alert').classList.remove('on'); this.alertGone = 0.3; }
    if (this.alertGone > 0 && (this.alertGone -= dt) <= 0 && this.alertT <= 0) $('alert').replaceChildren();
    if (this.hintT > 0 && (this.hintT -= dt) <= 0) this.unhint();
    this.voicePing -= dt; this.hitT -= dt;

    this.drawActs();
    this.drawMarks(view);
    this.drawSight(view, input);

    const s = w.struggle;
    $('struggle').hidden = !s || s.side !== p.facing;
    if (!$('struggle').hidden && this.alertT > 0) { this.alertT = 0; $('alert').classList.remove('on'); $('alert').replaceChildren(); }
    if (s) {
      setText($('struggleText'), s.kind === 'bomb' ? 'Throw it back!' : 'Hold him off!');
      const pips = $('strugglePips');
      if (pips.children.length !== s.need) pips.replaceChildren(...Array.from({ length: s.need }, () => el('s')));
      [...pips.children].forEach((c, i) => c.classList.toggle('on', i < s.hits));
      s.max ??= s.t; $('struggleBar').style.width = `${clamp((s.kind === 'bomb' ? s.ref.t : s.t) / s.max) * 100}%`;
    }
    const o = w.out;
    $('crawl').hidden = !o; $('compass').hidden = !!o; $('moves').hidden = !o;
    if (o) {
      $('crawlDot').style.left = `${o.s / o.goal * 100}%`; $('crawlMid').style.left = `${Math.min(1, w.route.mid / o.goal) * 100}%`;
      const fr = !o.sprung && o.phase !== 'reach' && (o.burn > 0 || o.warn > 0);
      $('crawl').classList.toggle('freeze', fr);
      setText($('crawlText'), o.sprung ? 'Run for the trench!' : o.phase === 'reach' ? '' : o.burn > 0 ? 'FREEZE' : o.warn > 0 ? 'Flare going up. Keep still!' : o.drag ? 'Drag him home' : o.phase === 'back' ? 'Back to the trench' : 'Keep low. Crawl toward the voice.');
      $('mvFwd').hidden = o.phase !== 'go';
      setText($('mvBack').querySelector('span'), o.phase === 'go' ? 'Back' : o.drag ? 'Drag him home' : 'Get back');
    }

    if ((this.slow -= dt) > 0) return;
    this.slow = 0.1;
    this.drawStatus();
  }

  gauge(id, v, text, lvl) {
    const g = this.g[id], pc = `${Math.round(clamp(v) * 100)}%`;
    g.b.style.width = pc; g.s.style.width = pc; setText(g.t, text);
    const c = 'gauge' + (id === 'Water' ? ' inv' : '') + (lvl ? ' ' + lvl : '');
    if (g.e.className !== c) g.e.className = c;
  }
  drawStatus() {
    const w = this.w, p = w.p, o = w.officer;
    setText($('clock'), w.clock);
    const left = Math.ceil((1 - w.frac) * 240 - 1e-6);
    setText($('togo'), left <= 0 ? 'Relief' : `${Math.floor(left / 60) ? Math.floor(left / 60) + ' h ' : ''}${left % 60} min to relief`);
    const mins = w.frac * 240, ha = (60 + mins / 2) , ma = (mins % 60) * 6;
    $('handH').setAttribute('transform', `rotate(${ha} 20 20)`); $('handM').setAttribute('transform', `rotate(${ma} 20 20)`);
    const a0 = Math.PI / 3, a1 = a0 + Math.max(0.001, w.frac) * Math.PI * 2 / 3, pt = a => `${20 + 18 * Math.sin(a)} ${20 - 18 * Math.cos(a)}`;
    $('dialArc').setAttribute('d', `M${pt(a0)}A18 18 0 0 1 ${pt(a1)}`);

    const h = p.health;
    this.gauge('Health', h / 100, p.gassed > 1.5 && w.gas.level > 0.1 && !p.mask ? 'Choking' : h > 75 ? 'Unhurt' : h > 50 ? 'Shaken up' : h > 25 ? 'Wounded' : 'Failing', h > 50 ? (w.gas.level > 0.1 && !p.mask ? 'bad' : '') : h > 25 ? 'warn' : 'bad');
    const m = w.morale;
    this.gauge('Morale', m / 100, m > 70 ? 'Resolute' : m > 50 ? 'Holding' : m > 35 ? 'Fraying' : m > 20 ? 'Close to panic' : 'Breaking', m > 50 ? '' : m > 30 ? 'warn' : 'bad');
    this.gauge('Officer', o.hp / 100, !o.alive ? 'Dead' : o.bleeding ? (o.press > 0 ? 'Seeping' : 'Bleeding') : o.hp > 50 ? 'Weak' : o.hp > 25 ? 'Sinking' : 'Dying', !o.alive ? 'bad' : o.bleeding && o.press <= 0 || o.hp < 25 ? 'bad' : o.hp < 45 || o.bleeding ? 'warn' : '');
    const wa = w.water;
    this.gauge('Water', wa, w.breach ? 'Pouring in' : wa < 0.3 ? 'Ankles' : wa < 0.45 ? 'Shins' : wa < T.waterOfficer ? 'Knees' : wa < T.waterStores ? 'Over the sill' : wa < T.waterDeep ? 'In the stores' : 'Waist deep', w.breach || wa > T.waterStores ? 'bad' : wa > 0.5 ? 'warn' : '');

    [...this.mag.children].forEach((c, i) => c.classList.toggle('spent', i >= p.loaded));
    setText($('ammoN'), String(w.ammo));
    setText($('spare'), p.reload > 0 ? 'Loading…' : `${p.loaded} loaded · ${p.spare} spare`);
    $('ammo').classList.toggle('low', w.ammo <= 3);
    setText($('dressings').querySelector('b'), String(p.dressings));
    setText($('bFlare').querySelector('b'), String(p.flares));
    $('bFlare').classList.toggle('empty', !p.flares);
    $('bReload').classList.toggle('empty', !p.spare || p.loaded >= T.magSize);
    setAttr($('bMask'), 'aria-pressed', p.mask);
    $('bMask').classList.toggle('urgent', (w.gas.level > 0.05 && !p.mask) || (p.mask && w.gas.phase === 'none'));
    const st = $('bStance');
    setAttr(st.querySelector('use'), 'href', p.up ? '#i-down' : '#i-up'); setAttr(st, 'aria-label', p.up ? 'Get down' : 'Stand to');
    const danger = p.up && (p.warned || p.sniper > 0 || w.shells.some(s => s.near && !s.gas));
    st.classList.toggle('urgent', danger); st.classList.toggle('red', danger);
    $('bFire').classList.toggle('off', !(p.up || w.struggle) || !!w.out);
    for (const id of ['bStance', 'bFlare', 'bReload']) $(id).disabled = !!w.out;

    // compass
    const info = this.faceInfo();
    for (const f in this.faces) {
      const b = this.faces[f], [lvl, txt] = info[f];
      setAttr(b, 'aria-current', p.facing === f);
      if (b.className !== lvl) b.className = lvl;
      setText(b.querySelector('small'), txt);
    }
    // neighbours
    for (const [id, s, ar] of [['postL', 'left', '← '], ['postR', 'right', ' →']]) {
      const n = w.line[s], e = $(id);
      if (!n) { if (e.firstChild) e.replaceChildren(); continue; }
      const state = n.need ? (n.need === 'dressing' ? 'needs a dressing' : 'needs rounds') : n.seeking ? 'asks what you hear' : ['holding', 'under attack', 'gas', 'man outside', 'fallen', 'relieved'][n.status] ?? 'holding';
      const sig = n.name + state + n.live;
      if (e.dataset.sig !== sig) {
        e.dataset.sig = sig;
        e.className = 'post' + (n.live ? ' live' : '') + (n.status === STATUS.pressed || n.need ? ' pressed' : n.status === STATUS.gas ? ' gas' : '');
        e.replaceChildren(el('b', '', s === 'left' ? ar + n.name : n.name + ar), document.createTextNode(' '), el('span', '', state));
      }
    }
    // notes
    const v = w.voice, c = v.c;
    const known = [w.know.word && `Password: ${c.word}`, w.know.patrol && `Missing: ${c.patrol.join(', ')} (${c.man} is from ${HOME[c.man]})`].filter(Boolean).join(' · ');
    const active = v.state === 'calling' || v.state === 'coming';
    if (active && v.log.length && this.notesOpen === null) this.openNotes();
    if (this.wasActive && !active) this.notesOpen = null;
    this.wasActive = active;
    const show = !!this.notesOpen;
    $('notes').hidden = !show; setAttr($('bNotes'), 'aria-pressed', show);
    if (show) {
      setText($('known'), known || (v.log.length ? 'You know neither the password nor who is missing.' : 'Nothing yet. Lt. Hale may know more. Hold until 06:00.'));
      if (this.clueN !== v.log.length) {
        this.clueN = v.log.length;
        $('clues').replaceChildren(...v.log.slice(-7).map(l => el('li', /Correct|That is|is one of the missing/.test(l.note) ? 'good' : /Wrong|No \w+ went|second/.test(l.note) ? 'bad' : '', l.note)));
        $('clues').start = Math.max(1, v.log.length - 6);
      }
      const can = v.state === 'calling' && v.heard.length < 5 && !w.out;
      $('listen').hidden = !can;
      if (can) { setText($('listen').firstChild, p.facing === 'front' ? (p.mask ? 'Muffled' : 'Listening') : 'Listen at the parapet'); $('listen').querySelector('b').style.width = `${v.listen / T.listenSecPerClue * 100}%`; }
    }
  }

  faceInfo() {
    const w = this.w, o = w.officer, v = w.voice, s = w.struggle;
    const side = f => {
      const m = w.men[f === 'left' ? 'pike' : 'finch'], n = CAST[m.id].short, base = f === 'left' ? 'pump' : 'stores';
      if (s?.side === f) return ['bad', s.kind === 'bomb' ? 'Bomb!' : 'Raider!'];
      if (m.state === 'bolting') return ['bad', `${n} running`];
      if (m.state === 'panic') return ['bad', `${n} panicking`];
      if (w.gasThreat() && w.gas.real && w.gas.phase !== 'warn' && !m.mask && w.present(m.id) && m.state !== 'ok') return ['bad', `${n} unmasked`];
      if (w.breach?.side === f) return ['bad', 'Wall breached'];
      if (m.state === 'shaken') return ['warn', `${n} shaken`];
      if (f === 'left' && w.water > T.waterOfficer) return ['warn', 'Pump needed'];
      const nb = w.line[f];
      if (nb?.seeking || nb?.need) return ['warn', `${nb.name} calls`];
      return ['', w.present(m.id) ? `${n}, ${base}` : base];
    };
    const threat = w.gas.level > 0.05 || (w.gas.real && w.gas.phase === 'warn' && w.gas.gonged);
    return {
      left: side('left'), right: side('right'),
      front: s?.side === 'front' ? ['bad', 'Raider!'] : w.raids.some(r => !r.done && r.seen && !r.broken) ? ['bad', 'Attack'] : v.state === 'calling' ? ['call', 'A voice'] : v.state === 'coming' ? ['call', 'Coming in'] : ['', 'The wire'],
      dugout: !o.alive ? ['', w.rescued ? w.rescued.name : 'Lt. Hale is dead'] : threat && !o.mask ? ['bad', 'Hale unmasked'] : o.bleeding && o.press <= 0 ? ['bad', 'Hale bleeding'] : o.called ? ['warn', 'Hale calls you'] : ['', o.bleeding ? 'Hale holding on' : 'Lt. Hale'],
    };
  }

  drawActs() {
    const w = this.w, p = w.p;
    let acts = w.actions();
    // While one is under way keep the list stable.
    if (p.act && this.acts?.some(a => a.id === p.act.id)) acts = this.acts;
    const sig = acts.map(a => a.id + a.label + a.ok).join('|');
    if (sig !== this.actSig) {
      // Don't rebuild under a finger that is mid-press on a still-valid button.
      this.actSig = sig; this.acts = acts;
      const old = new Map(this.actEls.map(e => [e.dataset.id, e]));
      this.actEls = acts.map((a, i) => {
        let b = old.get(a.id);
        if (!b) {
          b = el('button', 'act'); b.dataset.id = a.id; b.type = 'button';
          b.append(el('kbd'), el('span'), el('small'));
          b.addEventListener('pointerdown', ev => { ev.preventDefault(); ev.stopPropagation(); try { b.setPointerCapture(ev.pointerId); } catch {} b.held = true; this.onAct(b.dataset.id, 'press', ev.timeStamp); });
          const up = ev => { if (b.held) { b.held = false; this.onRelease(b.dataset.id, ev.timeStamp); } };
          for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, up);
          b.addEventListener('click', ev => { if (ev.detail === 0) this.onAct(b.dataset.id, 'click'); });
        }
        b.className = 'act k-' + a.kind;
        setAttr(b, 'aria-disabled', !a.ok);
        b.children[0].textContent = i === 0 ? keyName(this.keys.act) : String(i + 1);
        b.children[1].textContent = a.label;
        b.children[2].textContent = a.id === 'strike' ? 'repeatedly' : a.id === 'goout' && !this.prefs.toggle ? 'hold' : '';
        b.children[2].hidden = !b.children[2].textContent;
        b.title = a.ok ? '' : a.why;
        return b;
      });
      const box = $('acts');
      for (const c of [...box.children]) if (!this.actEls.includes(c)) { c.held = false; c.remove(); }
      this.actEls.forEach((b, i) => { if (box.children[i] !== b) box.insertBefore(b, box.children[i] ?? null); });
    }
    for (const b of this.actEls) {
      const on = p.act?.id === b.dataset.id;
      b.classList.toggle('on', on);
      b.style.setProperty('--p', on ? (isFinite(p.act.dur) ? (p.act.t / p.act.dur).toFixed(3) : (1 - w.water).toFixed(3)) : 0);
    }
  }

  // Which world anchor each action belongs to.
  static anchorFor(id, f) {
    const man = f === 'left' ? 'pike' : 'finch';
    if (id === 'steady' || id === 'fit:' + man) return man;
    if (f === 'dugout') return id === 'tend' ? 'rescued' : id === 'self' ? null : 'officer';
    return { pump: 'pump', search: 'stores', gong: 'gong', fix: 'breach' }[id] ?? (['seek', 'answer', 'word', 'aid:rounds', 'aid:dressing'].includes(id) ? f : null);
  }

  mark(id, text, sub, cls, pos, view, alpha = 1) {
    let m = this.marks.get(id);
    if (!m) { m = { e: el('div', 'mark'), t: el('span'), s: el('small') }; m.e.append(m.t, m.s); $('marks').append(m.e); this.marks.set(id, m); }
    m.seen = true; m.pos = pos;
    const q = view.project(pos.x, pos.y, pos.z);
    m.q = q; m.on = q.on;
    setText(m.t, text); setText(m.s, sub); m.s.hidden = !sub;
    const c = 'mark ' + cls; if (m.e.className !== c) m.e.className = c;
    let y = q.y, x = q.x;
    if (cls !== 'foe' && q.on) {
      x = clamp(x, 70, view.cw - 70); y = Math.max(y, view.cw < view.ch ? 215 : view.ch < 520 ? 150 : 60);
      for (const o of this.placed) if (Math.abs(o.x - x) < 110 && Math.abs(o.y - y) < 44) y = o.y + (y < o.y ? -46 : 46);
      this.placed.push({ x, y });
    }
    m.e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    m.e.style.opacity = q.on ? alpha : 0;
  }
  edge(id, text, bearing, soft) {
    let e = this.edges.get(id);
    if (!e) { e = { e: el('div', 'edge') }; $('edges').append(e.e); this.edges.set(id, e); }
    e.seen = true;
    const l = bearing < 0;
    e.e.className = `edge ${l ? 'l' : 'r'}${soft ? ' soft' : ''}`;
    setText(e.e, l ? `← ${text}` : `${text} →`);
  }
  drawMarks(view) {
    const w = this.w, p = w.p, v = w.voice;
    this.placed = [];
    for (const m of this.marks.values()) m.seen = false;
    for (const e of this.edges.values()) e.seen = false;
    if (!w.over && !p.act && !(w.struggle && w.struggle.side === p.facing)) {
      if (!w.out && p.facing !== 'front' && p.turnT <= 0) {
        const f = p.facing;
        if (f === 'dugout') {
          const o = w.officer;
          this.mark('officer', 'Lt. Hale', !o.alive ? 'dead' : o.bleeding ? (o.press > 0 ? 'wound held' : 'bleeding') : o.lucid ? (o.mask ? 'masked' : 'conscious') : 'drifting', o.alive && o.bleeding && o.press <= 0 ? 'bad' : '', view.anchor('officer'), view);
          if (w.rescued) this.mark('rescued', w.rescued.name, w.rescued.kind === 'foe' ? 'prisoner, wounded' : 'wounded', '', view.anchor('rescued'), view);
        } else {
          const id = f === 'left' ? 'pike' : 'finch', m = w.men[id];
          if (m.state !== 'gone') {
            const st = { ok: m.mask ? 'masked, watching' : 'watching', shaken: 'badly shaken', panic: 'panicking', bolting: 'running away', down: 'down' }[m.state];
            const a = view.anchor(id); if (m.state === 'shaken' || m.state === 'down') a.y -= 0.6;
            this.mark(id, CAST[id].name, st, m.state === 'panic' || m.state === 'bolting' ? 'bad' : m.state === 'shaken' ? 'warn' : '', a, view);
          }
          if (f === 'left') this.mark('pump', 'Pump', '', w.water > T.waterOfficer ? 'warn' : '', view.anchor('pump'), view, 0.85);
          else {
            if (w.stores.left > 0) this.mark('stores', 'Stores', '', '', view.anchor('stores'), view, 0.85);
            if (w.gasThreat()) this.mark('gong', 'Gas gong', '', 'warn', view.anchor('gong'), view);
          }
          if (w.breach?.side === f) this.mark('breach', 'Breach', 'water pouring in', 'bad', view.anchor('breach'), view);
          const n = w.line[f];
          if (n?.here) this.mark(f, n.name, n.pressed ? 'under attack' : n.need ? 'asks for help' : '', n.pressed ? 'warn' : '', view.anchor(f), view, 0.7);
        }
      }
      if ((v.state === 'calling' || v.state === 'coming') && !(w.out && w.out.phase !== 'go')) {
        const a = view.anchor('voice');
        // Before he is placed by ear the mark wanders.
        const vague = w.out || v.state === 'coming' ? 0 : Math.max(0, 5 - v.calls * 1.5 - v.evidence.length);
        a.x += Math.sin(w.seed) * vague; 
        if ((p.up || w.out) && v.calls > 0) this.mark('voice', w.out ? `${Math.max(1, Math.round((w.out.goal - w.out.s) * w.route.len * 1.09))} yards` : 'The voice', '', 'voice', a, view, w.out ? 0.8 : clamp(0.35 + this.voicePing));
        const q = view.project(a.x, a.y, a.z);
        if (!q.on && this.voicePing > 0 && !w.out) this.edge('voice', 'A voice', view.bearing(v.x, v.z), true);
      }
      if (p.up && !w.out) {
        let l = 0, r = 0;
        for (const e of w.raiders) {
          if (!e.alive || e.gone || e.state === 'back' || e.state === 'in') continue;
          const vis = w.visibility(e); if (vis < 0.25 && e.z < -14) continue;
          const pos = { x: e.x, y: groundY(e.x, e.z) + (e.state === 'rush' || e.state === 'climb' ? 2.1 : 1.2), z: e.z };
          const q = view.project(pos.x, pos.y, pos.z);
          if (q.on) { if (this.prefs.hints || this.prefs.assist) this.mark('f' + e.id, '', '', 'foe', pos, view, clamp(vis * 1.5, 0.4, 0.9)); }
          else if (view.bearing(e.x, e.z) < 0) l++; else r++;
        }
        if (l) this.edge('fl', 'Movement', -1); if (r) this.edge('fr', 'Movement', 1);
      }
    }
    for (const [id, m] of this.marks) if (!m.seen) { m.e.remove(); this.marks.delete(id); }
    let i = { l: 0, r: 0 };
    for (const [id, e] of this.edges) {
      if (!e.seen) { e.e.remove(); this.edges.delete(id); continue; }
      const s = e.e.classList.contains('l') ? 'l' : 'r'; e.e.style.top = `${42 + i[s]++ * 8}%`;
    }
  }
  drawSight(view, input) {
    const w = this.w, p = w.p, s = $('sight');
    const on = p.up && p.stance > 0.6 && !w.out && !w.over && !w.struggle && input.aiming;
    s.classList.toggle('on', on);
    if (!on) return;
    s.style.transform = `translate(${input.x}px, ${input.y}px)`;
    const px = w.spread() * (this.prefs.assist ? 0.5 : 1) / (view.cam.fov * Math.PI / 180) * view.ch;
    s.style.setProperty('--g', `${(7 + px * 1.6).toFixed(1)}px`);
    s.classList.toggle('cool', p.bolt > 0 || p.reload > 0 || !p.loaded);
    s.classList.toggle('hit', this.hitT > 0);
  }
}
