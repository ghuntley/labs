// Plays a chapter script on the stage.
import { $, h, fill, show, mode, leave, money, layout } from './ui.js';
import { T } from '../core/tuning.js';
import * as G from '../core/rpg.js';
import { NAMES } from '../story/cast.js';
import { CODEX } from '../story/codex.js';
import { assetUrl } from './gfx/assets.js';
import { cardLines, spans, MOODS } from '../core/voice.js';
import { roomFor } from './voice.js';

const ON_AIR = new Set(['buster', 'amanda', 'announcer', 'klugman', 'researcher']);

const AMBIENCE = { roof: 'wind', roof_night: 'wind', menagerie: 'wind', tenderloin: 'wind', waste: 'wind', hill: 'wind', garden: 'wind', street: 'city', street2: 'city', checkpoint: 'city', car: 'engine', car_day: 'engine',
  office: 'hum', vet: 'hum', lobby: 'hall', museum: 'hall', opera: 'hall', elevator: 'hum', tomb: 'void', mission: 'hum', hall: 'void', stairwell: 'void' };
const CAPTIONS = { knock: 'Knocking at the door', ring: 'Vidphone ringing', alarm: 'An alarm sounds', laser: 'Laser fire', door: 'A door opens', static: 'Static', applause: 'Applause', bleat: 'A sheep bleats', glass: 'Glass clinks', elevator: 'Elevator chime', sting: 'A dissonant chord', fall: 'Something heavy falls', engine: 'An engine starts', rumble: 'The ground rumbles' };

export class Director {
  constructor(app) { this.app = app; this.st = app.stage; this.snd = app.sound; this.vox = app.voices; this.history = []; this.pending = null; this.skipping = false; this.spots = []; this.ghosting = null; }
  get assist() { return !!this.app.prefs.assist; }
  get quick() { return this.skipping || this.app.fast || !!this.replaying; }

  reset(ch) {
    this.cancel(); this.ch = ch; this.history = []; this.skipping = false; this.ghosting = null; this.lastOn = null; this.lines = 0; this.caller = null;
    $('skip').setAttribute('aria-pressed', 'false');
  }
  cancel() {
    this.vox.stop(); this.pending = null; this.spots = []; fill($('spots')); this.block = null;
    for (const id of ['talk', 'choices', 'explore', 'sheetcard', 'titlecard', 'callbox']) show(id, false);
    this.st.dropCaller(); this.app.vk.close(); this.app.trials.abort(); this.st.layout = null; this.st.instant = false; this.app.hint('');
  }
  // Await a player decision; resolves through `this.pending`.
  ask(kind, setup) { return new Promise(res => { const p = this.pending = { kind, t: 0, res: v => { if (this.pending !== p) return; this.pending = null; res(v); } }; setup(p); }); }
  stopSkip() { if (this.skipping) { this.skipping = false; this.st.instant = false; $('skip').setAttribute('aria-pressed', 'false'); } }

  // ---------------------------------------------------------------- replay of a saved chapter
  async ghost(fn, a) {
    const g = this.ghosting ||= { ops: [] };
    if (fn === 'scene') { g.scene = a; g.ops = []; }
    else if (['enter', 'exit', 'act', 'call', 'shot'].includes(fn) || fn === 'fx' && ['tv', 'grade', 'music', 'goal', 'prop', 'unprop', 'black', 'unblack'].includes(a[0])) g.ops.push([fn, a]);
    else if (fn === 'line') this.remember(a[0]);
  }
  async resync() {
    const g = this.ghosting; this.ghosting = null; if (!g?.scene) return;
    this.st.instant = true; this.replaying = true;
    try {
      await this.scene(g.scene[0], { ...g.scene[1], cut: true });
      for (const [fn, a] of g.ops) await this[fn](...a);
    } finally { this.replaying = false; }
    this.st.instant = false; for (const a of this.st.actors.values()) a.snap();
    this.app.refreshHud();
    if (!this.st.fadeTo) this.st.fadeIn(0.4);
  }
  saved(script) { this.app.saveLog(script); }

  // ---------------------------------------------------------------- staging
  spec(key, s) { return typeof s === 'string' ? (s.includes('@') ? s : `${key}@${s}`) : { who: key, ...s }; }
  async scene(set, o = {}) {
    const cast = Object.fromEntries(Object.entries(o.cast || {}).filter(([, v]) => v).map(([k, v]) => [k, this.spec(k, v)]));
    const props = Object.fromEntries(Object.entries(o.props || {}).filter(([, v]) => v));
    this.hideAll(); mode('scene');
    if (this.quick && !o.cut) this.st.instant = true;
    const p = this.st.load(set, { ...o, cast, props, cut: o.cut || this.quick });
    await this.app.loading(p);
    if (this.quick || o.cut) { this.st.fade = this.ghosting ? 1 : 0; this.st.fadeTo = this.st.fade; }
    this.st.instant = this.skipping || !!this.ghosting;
    this.o = o; this.lastOn = null; this.lines = 0; this.vox.room = roomFor(set);
    this.snd.bed(o.bed || AMBIENCE[set] || 'room'); if (o.music !== undefined) this.snd.score(o.music);
    if (o.goal !== undefined) this.app.goal(o.goal);
    if (o.place && !this.quick && !this.ghosting) this.app.toast(o.place, 'place');
  }
  hideAll() { for (const id of ['talk', 'choices', 'explore']) show(id, false); fill($('spots')); this.spots = []; }
  shot(s, o) { this.st.frame(s, o); this.lastOn = typeof s === 'string' ? s.split(':')[1] : s.on; }
  async enter(key, spec, o = {}) {
    const a = await this.app.loading(this.st.add(key, this.spec(key, spec)));
    if (a && o.from && !this.quick) { const to = a.at; a.root.position.copy(this.st.spot(o.from).pos); await this.st.walk(key, to, o.sec); }
    if (a && this.st.shot && !this.st.shot.on && this.st.R.cam.aspect < 1.2) this.st.reframe(false);
  }
  async exit(key, o = {}) { if (o.to && !this.quick) await this.st.walk(key, o.to, o.sec); this.st.remove(key); if (this.lastOn === key) this.lastOn = null; }
  async act(key, what, arg) {
    const a = this.st.get(key); if (!a) return;
    const st = this.st;
    switch (what) {
      case 'emote': a.emote?.(arg); break;
      case 'react': a.react?.(arg); break;
      case 'look': st.look(key, arg); break;
      case 'turn': await st.turn(key, arg); break;
      case 'walk': await st.walk(key, arg); break;
      case 'place': { const s = typeof arg === 'string' ? { at: arg } : arg; if (a.faceWorld) { st.place(a, s.at, s); a.spec = { ...a.spec, ...s, away: s.away }; if (s.expr) a.emote(s.expr); a.gaze = s.away ? null : st.plate.cam.clone(); a.follow = s.away ? 0 : 0.7; a.snap(); } else { const m = st.spot(s.at); a.root.position.copy(m.pos); a.root.rotation.y = m.yaw ?? 0; } break; }
      case 'pose': a.base = arg; a.play(arg, 0.4); break;
      case 'aim': if (a.faceWorld) st.draw(a, arg === false ? 0 : 1, arg); break;
      case 'shoot': if (!this.quick) { this.snd.play('laser'); st.shoot(key, arg); await st.wait(0.5); } break;
      case 'fire': if (!this.quick) { this.snd.play('zap'); st.shootAt(key); st.shake(0.4); await st.wait(0.4); } break;
      case 'down': if (this.quick) st.remove(key); else { this.snd.play('power'); await st.down(key); this.snd.play('fall'); } break;
      case 'xray': if (!this.quick) { this.snd.play('static'); await st.tween(1.6, u => { a.u.uFx.value.y = Math.sin(u * Math.PI); }); a.u.uFx.value.y = 0; } break;
      case 'still': a.still = arg ?? 1; break;
      case 'hide': a.hidden = true; a.root.visible = false; break;
      case 'show': a.hidden = false; a.root.visible = true; break;
      case 'close': a.closed = arg !== false; break;
      case 'fade': if (a.u.uGhost) { if (this.quick) a.u.uGhost.value = arg; else { const f = a.u.uGhost.value; await st.tween(1.2, u => { a.u.uGhost.value = f + (arg - f) * u; }); } } break;
    }
  }
  async fx(name, arg) {
    const st = this.st;
    switch (name) {
      case 'music': this.snd.score(arg); break;
      case 'goal': this.app.goal(arg); break;
      case 'tv': st.tv(arg); break;
      case 'grade': Object.assign(st.gradeTo, arg); break;
      case 'prop': await this.app.loading(st.prop(arg[0], arg[1])); break;
      case 'unprop': st.remove(arg); break;
      case 'hint': if (!this.quick) this.app.hint(arg, 7); break;
      case 'toast': this.app.toast(arg); break;
      case 'shake': st.shake(arg ?? 0.5); break;
      case 'flash': st.kick(arg ?? 0.25); break;
      case 'black': if (!this.quick) await st.fadeOut(arg ?? 0.6); else st.fade = st.fadeTo = 1; break;
      case 'unblack': if (!this.quick) await st.fadeIn(arg ?? 0.6); else st.fade = st.fadeTo = 0; break;
      case 'caption': this.app.caption(arg, 3, true); break;
      default: if (!this.quick) { this.snd.play(name, arg); if (CAPTIONS[name]) this.app.caption(`[${CAPTIONS[name]}]`, 2.5); }
    }
  }
  async wait(s) { if (!this.quick) await this.st.wait(s); }
  async card(title, sub, kicker = '', o) {
    if (this.quick) return;
    this.hideAll(); mode('card');
    $('tc-kicker').textContent = kicker; $('tc-title').textContent = title; $('tc-sub').textContent = sub || ''; show('titlecard'); this.snd.play('card');
    const v = this.vox.queue(cardLines(title, sub, o).map(t => ['narrator', t, 'dry']));
    await this.ask('card', p => { p.v = v; p.limit = Math.max(T.titleCardSec + (sub ? 1 : 0), v ? v.dur + 0.7 : 0); $('titlecard').onclick = () => p.t > 0.4 && p.res(); });
    this.vox.stop(); show('titlecard', false); leave('card');
  }

  // ---------------------------------------------------------------- speech
  nameOf(who) { return NAMES[who] || who; }
  remember(l) { this.history.push({ who: l.who ? l.name || this.nameOf(l.who) : l.kind === 'think' ? this.nameOf(l.voice || this.ch?.who || 'deckard') : '', text: l.text }); if (this.history.length > 200) this.history.shift(); }
  direct(l) {
    const st = this.st; if (!st.plate) return;
    if (l.shot) { this.shot(l.shot); return; }
    if (this.o?.fixed || !l.who || l.hold) return;
    const a = st.actors.get(l.who);
    if (!a) return;
    this.lines++;
    for (const [k, b] of st.actors) if (k !== l.who && !b.spec.away && b.follow) b.gaze = this.lines % 3 === 0 || st.actors.size === 1 ? st.plate.cam.clone() : a.faceWorld();
    if (!a.spec.away && a.follow) a.gaze = st.plate.cam.clone();
    if (this.lastOn === l.who && this.lines % 4) return;
    const kind = l.frame || (['grief', 'fear', 'shock', 'pain', 'angry'].includes(l.expr) || this.lines % 5 === 0 ? 'close' : 'mid');
    this.lastOn = l.who;
    const lay = layout(), portrait = lay === 'tall';
    if (portrait) st.frame({ on: l.who, kind, ay: 0.36, size: kind === 'close' ? 0.95 : 1.5, minW: 0.42, ax: 0 });
    else st.frame({ on: l.who, kind, ay: kind === 'close' ? (lay === 'short' ? 0.36 : 0.3) : 0.42, size: kind === 'close' ? 0.7 : 1.35, ax: this.caller ? -0.25 : (this.lines % 2 ? 0.18 : -0.18) });
  }
  // Shift the subject clear of a panel docked at the right or the bottom.
  aside(id, on) {
    const st = this.st, s = st.shot?.from || st.shot; if (!st.plate) return;
    const key = on || (s?.on && st.get(s.on) ? s.on : null); if (!key) return;
    const r = $(id).getBoundingClientRect(); if (!r.width) return;
    const tall = layout() === 'tall', base = on ? { on, kind: 'mid', size: st.actors.has(on) ? 1.35 : undefined } : { ...s };
    if (tall) { const free = r.top / innerHeight; st.frame({ ...base, from: base, ax: 0, ay: 1 - free * (st.actors.has(on) ? 0.95 : 1.1), minW: 0.42, size: (base.size || (st.actors.has(on) ? 1.3 : 0)) * Math.min(1.8, Math.max(1, 0.8 / free)) || undefined }); }
    else st.frame({ ...base, from: base, ax: Math.max(-0.6, r.left / innerWidth - 1) });
  }
  unshift() { if (this.st.shot?.from) this.st.frame(this.st.shot.from); }
  async line(l) {
    this.remember(l);
    const a = l.who && this.st.actors.get(l.who);
    const c = this.caller && l.who === this.caller ? this.st.call?.a : null;
    if (a && l.expr) a.emote(l.expr);
    if (c && l.expr) c.emote(l.expr);
    if (this.skipping) return;
    if (this.app.fast && this.app.auto) { this.direct(l); return; }
    this.direct(l);
    const v = this.vox.say(l.voice, l.text, this.treatment(l, a));
    c?.say(l.text, 0, v);
    this.st.say(a ? l.who : null, l.text, v);
    // later turns of feeling within the same line
    let at = 0; const turns = l.raw && (a || c) ? spans(l.raw, l.face).map(s => { const t = { at: at / Math.max(1, l.text.length), expr: MOODS[s.mood] }; at += s.text.length + 1; return t; }).slice(1) : [];
    show('choices', false); show('explore', false); show('talk'); mode('talk');
    const box = $('line'); box.className = l.kind || 'say';
    $('speaker').textContent = l.who ? l.name || this.nameOf(l.who) : l.kind === 'think' ? this.nameOf(l.voice || this.ch?.who || 'deckard') : '';
    const shown = document.createTextNode(''), rest = h('span', { class: 'ghost' }, l.text);
    fill($('text'), shown, rest); $('text').setAttribute('aria-label', l.text); show('more', false);
    const cps = T.textCharsPerSec * this.app.prefs.text;
    await this.ask('line', p => {
      p.len = l.text.length; p.n = cps > 400 ? p.len : 0;
      p.draw = () => { const n = Math.floor(p.n); shown.data = l.text.slice(0, n); rest.textContent = l.text.slice(n); if (n >= p.len) show('more'); };
      p.cps = cps; p.draw(); p.v = v;
      if (turns.length) p.turn = u => { while (turns.length && u >= turns[0].at) (a || c).emote(turns.shift().expr); };
      p.adv = () => { if (p.t * 1000 < T.advanceGuardMs && !this.app.auto) return; if (p.n < p.len) { p.n = p.len; p.draw(); p.full = p.t; return; } this.snd.play('next'); p.res(); };
    });
    this.vox.stop();
    if (a) a.say(null);
    if (c) c.say(null);
  }
  treatment(l, a) {
    if (l.fx) return l.fx;
    if (l.kind === 'think') return 'think';
    if (!l.who) return 'dry';
    if (l.who === 'mercer' || l.who === 'crowd') return 'spirit';
    if (l.who === this.caller) return 'phone';
    if (a) return this.vox.room;
    if (ON_AIR.has(l.who)) return 'tv';
    if (l.who === (this.ch?.who || 'deckard') || l.who === 'clerk') return this.vox.room;
    const set = this.st.plate?.name;
    return set === 'mission' ? 'phone' : set === 'tomb' ? 'spirit' : 'far';
  }
  advance() { const p = this.pending; if (!p) return; if (p.kind === 'line') p.adv(); else if (p.kind === 'card' || p.kind === 'doc') { if (p.t > 0.3) p.res(p.def); } }

  async call(who, o = {}) {
    const was = this.caller; this.caller = who;
    if (!who) { show('callbox', false); this.st.dropCaller(); if (was && !this.quick) this.snd.play('hang'); return; }
    if (o.ring !== false && !this.quick && !this.ghosting) { this.snd.play('ring'); this.app.caption('[Vidphone ringing]', 1.5); }
    $('callname').textContent = o.name || this.nameOf(who); show('callbox');
    await this.app.loading(this.st.caller(o.look || who, $('callcam')));
  }

  // ---------------------------------------------------------------- choices
  async choose(opts, prompt, o = {}) {
    this.stopSkip(); this.st.say(null);
    show('talk', false); show('explore', false); show('choices'); mode('choose');
    $('prompt').textContent = prompt || '';
    if (o.shot) this.shot(o.shot);
    const v = await this.ask('choose', p => {
      p.opts = opts; p.def = (opts.find(x => !x.locked && x.auto) || opts.find(x => !x.locked) || opts[0]).v;
      fill($('opts'), opts.map((x, i) => h('button', { class: 'opt', disabled: x.locked, style: `animation-delay:${i * 40}ms`, 'data-v': String(x.v), onclick: () => { this.snd.play('select'); p.res(x.v); } },
        h('span', { class: 'k' }, i + 1), x.need ? h('span', { class: 'chk' }, `${x.locked ? '🔒︎ ' : ''}${G.STATS[x.need[0]].name} ${x.need[1]}`) : null, h('span', {}, x.t),
        x.tag || x.end ? h('span', { class: 'end' }, x.tag || '→') : null)));
      $('opts').scrollTop = 0;
      if (!o.shot) this.aside('choices');
    });
    show('choices', false); leave('choose'); this.unshift(); return v;
  }
  async explore(d) {
    this.stopSkip(); this.st.say(null);
    show('talk', false); show('choices', false); show('explore'); mode('explore');
    this.app.goal(d.goal + (d.left ? ` (${d.left} more)` : ''));
    for (const a of this.st.actors.values()) if (!a.spec.away && a.follow) a.gaze = this.st.plate.cam.clone();
    this.st.frame(this.o?.look || 'wide', { zoom: 1 }); this.lastOn = null;
    const v = await this.ask('explore', p => {
      const next = d.spots.find(x => !x.seen && !x.exit) || d.spots.find(x => x.exit); p.def = next ? next.v : -1; p.opts = d.spots;
      const go = i => { this.snd.play('click'); p.res(i); };
      const cls = s => (s.seen && !s.again ? 'seen' : (s.req || s.exit) && !s.seen ? 'req' : '');
      // Markers in the scene carry no text; their names are listed along the bottom edge.
      const rows = new Map(d.spots.map(s => [s.v, h('button', { class: cls(s), onclick: () => go(s.v) }, s.t)]));
      this.spots = d.spots.filter(s => s.at).map(s => {
        const el = h('button', { class: `spot ${cls(s)}`, 'aria-label': s.t, tabIndex: -1, onclick: () => go(s.v) }, h('i')), row = rows.get(s.v);
        for (const e of [el, row]) for (const [ev, on] of [['pointerenter', true], ['pointerleave', false], ['focus', true], ['blur', false]]) e.addEventListener(ev, () => { el.classList.toggle('lit', on); row.classList.toggle('lit', on); });
        return { el, s, at: this.st.target(s.at) };
      });
      fill($('spots'), this.spots.map(s => s.el));
      fill($('spotlist'), [...rows.values()]);
      show('leave', !!d.leave); $('leave').textContent = d.leave || ''; $('leave').onclick = () => go(-1);
      this.placeSpots();
    });
    const s = d.spots.find(x => x.v === v);
    this.hideAll(); leave('explore');
    if (s?.at && !s.stay && !this.app.fast) {
      const isA = this.st.actors.has(s.at), isM = this.st.models.has(s.at);
      this.st.frame({ on: s.at, kind: 'mid', size: s.size || (isA ? 1.35 : isM ? undefined : 1.8), ay: isA ? 0.4 : 0.15 }); this.lastOn = s.at;
    }
    return v;
  }
  placeSpots() {
    for (const s of this.spots) {
      const p = this.st.toScreen(this.st.actors.has(s.s.at) ? this.st.target(s.s.at) : s.at);
      s.el.style.transform = `translate(${(p.x * innerWidth).toFixed(1)}px,${(p.y * innerHeight).toFixed(1)}px)`; s.el.style.visibility = p.vis ? '' : 'hidden';
    }
  }

  // ---------------------------------------------------------------- paper
  async paper(kids, buttons = [{ t: 'Continue', v: true, primary: true }], img) {
    this.stopSkip(); show('talk', false); mode('doc'); this.snd.play('paper');
    const v = await this.ask('doc', p => {
      p.def = buttons[0].v;
      fill($('paper'), kids, h('div', { class: 'row' }, buttons.map((b, i) => h('button', { class: b.primary ? 'primary' : '', id: i ? `doc${i}` : 'docok', onclick: () => { this.snd.play('click'); p.res(b.v); } }, b.t))));
      show('plate', !!img); if (img) { $('plateimg').src = img.src; $('plateimg').alt = img.alt; }
      show('sheetcard'); $('paper').scrollTop = 0;
    });
    show('sheetcard', false); leave('doc'); return v;
  }
  doc({ title, body, kicker, img }) {
    if (this.skipping) return;
    return this.paper([kicker ? h('div', { class: 'lbl' }, kicker) : null, h('h3', {}, title), ...[].concat(body).map(t => h('p', {}, t))], undefined, img && { src: assetUrl(`img/${img}.webp`), alt: title });
  }

  // ---------------------------------------------------------------- trials
  async interview(iv, o) {
    this.stopSkip(); this.hideAll(); this.st.say(null);
    const key = o.key || iv.s.who, a = this.st.actors.get(key), prev = this.snd.want;
    this.app.goal(o.goal || `Test ${iv.s.name}`);
    if (!o.keepMusic) this.snd.score('probe');
    let from;
    if (a) {
      a.gaze = this.st.plate.cam.clone(); a.follow = 0.85; a.play(a.base, 0.3);
      for (const b of this.st.actors.values()) if (b !== a) b.gaze = a.faceWorld();
      const desk = o.desk ?? this.st.cfg.desk;
      if (desk && a.base !== 'idle') {
        const yaw = a.root.rotation.y, f = a.faceWorld(), d = o.reach ?? 0.72;
        const pos = [f.x + Math.sin(yaw) * d - Math.cos(yaw) * 0.28, desk, f.z + Math.cos(yaw) * d + Math.sin(yaw) * 0.28];
        const m = await this.app.loading(this.st.prop('vk', { id: 'vk', at: pos, yaw: yaw + Math.PI + 0.3, scale: 0.8 }));
        if (m) { m.noBlob = true; from = f.clone().fromArray(m.m.beam).applyMatrix4(m.root.matrixWorld); }
      }
      this.st.setBeam(key, from);
    }
    this.snd.play('switch');
    const r = await this.app.vk.run(iv, { ...o, key });
    leave('vk'); this.st.setBeam(null); this.st.remove('vk'); if (a) a.follow = 0.7;
    this.snd.score(prev); this.lastOn = null; this.app.goal('');
    return r;
  }
  async trial(kind, o) {
    this.stopSkip(); this.hideAll(); this.st.say(null); this.app.goal('');
    const prev = this.snd.want, bed = this.snd.wantBed;
    if (kind === 'duel') this.snd.score('tense'); if (kind === 'climb') this.snd.score('mercer'); if (kind === 'fly') this.snd.score(o.music || 'city');
    if (kind === 'fly') this.app.activity = { a: 3, h: 0, l: 1 };
    const r = await this.app.trials[kind](o);
    this.app.activity = null; this.snd.score(prev); this.snd.bed(bed); this.lastOn = null;
    if (kind === 'fly' && !o.dark) this.st.fadeIn(0.3);
    return r;
  }
  duel(o) { return this.trial('duel', o); } fly(o) { return this.trial('fly', o); } climb(o) { return this.trial('climb', o); }
  search(o) { return this.trial('search', o); } haggle(o) { return this.trial('haggle', o); } dial(o) { return this.trial('dial', o); }

  cue(kind, n, why) {
    const A = this.app;
    if (kind === 'xp') { if (why) A.toast(`<b>+${n} XP</b> ${why}`); this.snd.play('xp', 2); }
    if (kind === 'cash') { A.toast(`<b>${n < 0 ? '−' : '+'}${money(Math.abs(n))}</b> ${why || ''}`); this.snd.play('cash'); }
    if (kind === 'emp') { A.toast(n > 0 ? '<b>♥ Empathy</b> stirs' : '<b>◇ Empathy</b> cools', n > 0 ? 'emp' : 'cold'); this.snd.play(n > 0 ? 'emp' : 'cold'); }
    if (kind === 'level') { A.toast(`Level ${n}<div class="note" style="font-family:var(--sans)">Aptitude point earned. Open the case file.</div>`, 'level', 4.5); this.snd.play('level'); }
    if (kind === 'codex') { A.toast(`<b>Filed:</b> ${CODEX[n][0]}`); this.snd.play('codex'); }
    if (kind === 'pet') { A.toast(`<b>On your roof:</b> ${G.ANIMALS.find(a => a.id === n).name}`, 'emp'); }
    if (kind === 'mood') { const m = G.MOODS.find(x => x.code === n); A.toast(`<b>${n}</b> ${m.name}`); }
    A.refreshHud();
  }

  // ---------------------------------------------------------------- per frame
  update(dt) {
    if (this.spots.length) this.placeSpots();
    const p = this.pending; if (!p) return;
    p.t += dt;
    const auto = this.app.auto;
    if (p.kind === 'line') {
      const go = auto || this.app.prefs.auto;
      if (p.v) { p.turn?.(p.v.time() / p.v.dur); if (p.end === undefined && p.v.done()) p.end = p.t; } else p.turn?.(p.t / (0.4 + p.len * 0.05));
      if (p.n < p.len) { p.n = Math.min(p.len, p.n + p.cps * dt); p.draw(); if (p.n >= p.len) p.full = p.t; }
      else if (go && p.v) { if (p.end !== undefined && p.t - Math.max(p.end, p.full || 0) > T.voiceTailSec) p.res(); }
      else if (go && p.t - (p.full || 0) > (this.app.fast ? 0 : T.autoAdvanceBaseSec + p.len * T.autoAdvancePerCharSec * (auto ? 0.6 : 1))) p.res();
      if (this.skipping) p.res();
    } else if (p.kind === 'card') { if (p.t > p.limit && (!p.v || p.v.done()) || auto && !p.v && p.t > (this.app.fast ? 0 : 2)) p.res(); }
    else if (auto && p.t > (this.app.fast ? 0.02 : this.app.autoDelay ?? 1.5)) p.res(p.def);
    else if (p.kind === 'explore' && p.t > T.hintAfterSec && !p.hinted) { p.hinted = true; this.app.hint('Marked points ◆ move the story on. Drag to look around.', 6); }
  }
  key(code) {
    const p = this.pending; if (!p) return false;
    if (code === 'Space' || code === 'Enter' || code === 'ArrowRight' && p.kind === 'line') { if (document.activeElement?.tagName === 'BUTTON' && code !== 'ArrowRight' && p.kind !== 'line') return false; this.advance(); return true; }
    const n = /^Digit([1-9])$/.exec(code)?.[1];
    if (n && p.kind === 'choose') { $('opts').children[n - 1]?.click(); return true; }
    if (n && p.kind === 'explore') { $('spotlist').children[n - 1]?.click(); return true; }
    return false;
  }
}
