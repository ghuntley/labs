// Runs the campaign: scenes, dialogue, choices and the playable beats between them.
import * as THREE from 'three';
import { T } from '../core/tuning.js';
import { Guard, Clock, revealed, autoDelay } from '../core/feel.js';
import { holds, castOf, sceneAt } from '../core/script.js';
import { spokenChoice } from '../core/voice.js';
import * as M from '../core/meta.js';
import * as K from '../core/campaign.js';
import * as P from '../core/profile.js';
import * as A from '../core/azad.js';
import { toMask, fromMask } from '../core/save.js';
import { bookmark, thawGame } from '../core/resume.js';
import { GAMES } from '../core/games/index.js';
import { SCENARIOS } from '../core/scenarios.js';
import { CHAPTERS, PARTS, FLAGS, PEOPLE, lore, stageBefore } from './story/index.js';
import { COL } from './gfx/fx.js';
import { FALLS } from './gfx/actors.js';
import { AzadGame } from './play/azad.js';
import { TacticsGame } from './play/tactics.js';
import { LesserGame } from './play/lesser.js';
import { $, h, fill, btn, ibtn, icon, toast, banner, sheet } from './ui.js';
import { head, fxLabel, prepRoom, draft, ladder, standings, result, foeList } from './panels.js';

const AMB = { desert: 'wind', club: 'sea', balcony: 'wind', university: 'crowd', ikroh: 'rain', lounge: 'fire', tronze: 'sea', hafflis: 'fire', woods: 'rain', village: 'wind', hills: 'wind', space: 'hum', shipboard: 'hum', shippool: 'hum', gsvpark: 'wind',
  port: 'crowd', roof: 'wind', module: 'hum', palace: 'crowd', ballroom: 'crowd', gamehall: 'crowd', hole: 'crowd', nightclub: 'crowd', park: 'wind', street: 'crowd', slum: 'wind', estate: 'sea', klaff: 'wind', klaffhall: 'crowd', rampart: 'wind', huntrun: 'wind', train: 'hum', transit: 'hum', cellar: 'fire' };
export const ambienceOf = d => (d.o.fire ? 'fire' : d.o.snow || d.o.burnt ? 'wind' : d.o.weather && d.name === 'ikroh' ? 'wind' : d.o.empty && AMB[d.name] === 'crowd' ? null : AMB[d.name] || null);
export const lookOf = c => c.look || PEOPLE[c.id]?.look || c.id;
const STOP = Symbol('stop');

/** Story effects staged in the diorama. */
export function stageFx(app, d, name, id) {
  const st = app.stage, fx = st.fx, a = id && d.get(id), snd = (n, g) => app.sound.play(n, g);
  const [cx, cz] = d.centre || [0, 0], at = a ? a.pos.clone() : new THREE.Vector3(cx, d.ground ? d.ground(cx, cz) : 0, cz);
  const mid = at.clone().setY(at.y + (a?.kind === 'drone' ? a.hover : 1.2));
  const flash = (r, g, b) => st.flash.set(r, g, b);
  const far = (right, back, y) => { const [x, z] = d.at ? d.at(right, back) : [cx + right, cz - back]; return new THREE.Vector3(x, y, z); };
  switch (name) {
    case 'hit': a?.act('flinch'); fx.sparks(mid.x, mid.y, mid.z, COL.red, 14, 4); st.shake(0.35); snd('hurt'); break;
    case 'crash': st.shake(0.5); fx.debris(at.x, at.y + 1, at.z, 16, 4); fx.smoke(at.x, at.y, at.z, 6, { size: 1.2 }); snd('block'); snd('heavy'); break;
    case 'arrive': case 'leave': if (a && name === 'leave') a.gone = true; fx.pillar(at.x, at.y, at.z, COL.storm, 6, 0.7, 0.7); fx.motes(at.x, at.y, at.z, COL.storm, 30, 0.6, 2.5); fx.wave(at.x, at.y, at.z, 2, COL.storm); snd('drone'); break;
    case 'star': { const p = far(-8, 30, 9), q = far(10, 34, 13); fx.glow(p.x, p.y, p.z, COL.white, 4, 1.6, 1, 5); fx.dart(p, q, COL.air, 0.3, 1.4); snd('reveal'); break; }
    case 'flash': flash(0.35, 0.35, 0.3); fx.glow(mid.x, mid.y, mid.z, COL.white, 4, 0.5, 0.8 * fx.flashK, 5); fx.burst(mid.x, mid.y, mid.z, COL.gold, 30, 5); snd('zap'); break;
    case 'zap': fx.bolt(mid.clone().add(new THREE.Vector3(1.5, 1, -1)), mid, COL.storm, { life: 0.5 }); fx.sparks(mid.x, mid.y, mid.z, COL.storm, 20, 4); snd('zap'); break;
    case 'holo': for (let i = 0; i < 4; i++) fx.after(i * 0.25, () => fx.wave(at.x, at.y + 0.2 + i * 0.4, at.z, 2.5, COL.storm, 1.4)); fx.motes(at.x, at.y, at.z, COL.storm, 60, 1.6, 1.5, 2.5); fx.pillar(at.x, at.y, at.z, COL.storm, 3, 1.4, 2); snd('reveal'); break;
    case 'horn': snd('horn'); break;
    case 'glass': fx.debris(at.x, at.y + 1.4, at.z, 40, 5, [0.8, 0.9, 1], 0.08); fx.sparks(mid.x, mid.y, mid.z, COL.white, 24, 5); st.shake(0.4); snd('glass'); break;
    case 'gun': for (let i = 0; i < 3; i++) fx.after(i * 0.18, () => { fx.dart(far(-6 + i, 8, 1.6), far(5 - i, -2, 1.2), COL.red, 0.08, 0.25); snd('gun', 0.8); }); st.shake(0.25); break;
    case 'boom': if (a) a.gone = true; fx.explode(at.x, at.y + (a ? 1 : 0), at.z, a ? 1.6 : 2.5); st.shake(0.7); flash(0.3, 0.15, 0.05); snd('boom'); break;
    case 'mirror': flash(0.4, 0.45, 0.5); fx.wave(at.x, at.y, at.z, 4, COL.white, 0.8); fx.glow(mid.x, mid.y, mid.z, COL.white, 3, 0.8, 0.8 * fx.flashK, 5); snd('shield'); snd('zap'); break;
    case 'farewell': for (let i = 0; i < 14; i++) fx.after(i * 0.15, () => { const p = far(-14 + i * 2.2, 40, 11 + i * 0.3); fx.glow(p.x, p.y, p.z, COL.storm, 3, 2.5); }); snd('chapter'); break;
  }
}

export class Director {
  constructor(app) {
    this.app = app; this.st = app.stage; this.clock = new Clock(); this.guard = new Guard(); this.dead = false; this.line = null; this.skipping = false; this.autoSet = null; this.cam = true; this.voice = app.sound.voice; this.log = [];
    const d = app.data; this.p = P.readProfile(d); this.flags = new Set(fromMask(d.flags, FLAGS));
    const x = app.store.get('story');
    if (x && x.ch === d.ch && x.beat === d.beat) { if (x.prep && typeof x.prep === 'object') this.p.prep = { ...x.prep }; if (x.last) this.flags.add(x.last); this.spent = x.spent || 0; this.tries = x.tries || 0; }
    this.build();
  }
  build() {
    this.who = h('div#who'); this.text = h('p#text'); this.opts = h('div#choices'); this.more = h('span.more', icon('right'));
    this.box = h('div#talk.panel', { role: 'button', tabindex: '0', 'aria-label': 'Continue', onclick: () => this.advance(), snd: 'none' }, this.who, this.text, this.more);
    this.autoBtn = btn('Auto', () => { const on = !this.autoOn; this.app.setPref('auto', on); this.autoSet = on; this.showAuto(); this.autoBtn.blur(); }, { id: 'autoplay', cls: 'ghost sm', pressed: false, title: 'Advance automatically' });
    this.againBtn = btn('Replay', () => { this.replay(); this.againBtn.blur(); }, { id: 'replay', cls: 'ghost sm', icon: 'undo', title: 'Hear this line again' });
    this.skipBtn = btn('Skip', () => { this.skip(); this.skipBtn.blur(); }, { id: 'skip', cls: 'ghost sm', icon: 'skip', title: 'Skip to the next choice or game' });
    this.chap = h('div#chap'); this.rung = h('button#rung', { onclick: () => this.showLadder(), title: 'The Main Series', hidden: true });
    fill($('story'), h('div#s-top', this.chap, this.rung, h('div.row', ibtn('chat', 'Lines so far', () => this.showLog(), { id: 's-log' }), ibtn('book', 'Codex', () => this.app.codex(), { id: 's-codex' }), ibtn('menu', 'Menu (Esc)', () => this.app.pause(), { id: 'pause2' }))),
      h('div#s-bot', this.opts, h('div#s-tools', this.againBtn, this.autoBtn, this.skipBtn), this.box));
    this.box.hidden = true;
  }
  get d() { return this.app.view; }
  ok() { if (this.dead) throw STOP; }
  async w(p) { const v = await p; this.ok(); return v; }
  wait(s) { return this.w(this.clock.wait(this.app.quick || this.skipping ? 0 : s)); }

  save(at = this.i) {
    const d = this.app.data, C = CHAPTERS[this.ch];
    if (at >= C.beats.length && CHAPTERS[this.ch + 1]) { P.markDone(d, this.ch); d.ch = this.ch + 1; d.beat = 0; }
    else { d.ch = this.ch; d.beat = Math.min(255, at, C.beats.length - 1); }
    P.writeProfile(d, this.p); d.flags = toMask([...this.flags], FLAGS);
    this.app.store.set('story', { ch: d.ch, beat: d.beat, prep: this.p.prep, spent: this.spent || 0, tries: this.tries || 0, last: this.flags.has('won') ? 'won' : this.flags.has('lost') ? 'lost' : '' });
    this.app.store.set('mark', null);
    this.app.save();
  }
  /** Every line leaves a bookmark on this device. The shared checkpoint follows at scene changes and on leaving. */
  mark() {
    const d = this.app.data; if (this.dead || !this.C || d.ch !== this.ch || this.i <= d.beat) return;
    this.app.store.set('mark', { base: `${d.ch}:${d.beat}`, ch: this.ch, beat: Math.min(255, this.i) });
  }
  flush() {
    const m = bookmark(this.app.data, this.app.store.get('mark'), CHAPTERS);
    if (m && !this.dead && this.C) this.save(m.beat);
  }
  /** Hooks that keep the game in progress for this beat. */
  keeper(kind, id, tries = 0) {
    const at = `${this.ch}:${this.i}:${kind}:${id}`, f = this.app.store.get('game.story');
    const resume = f?.at === at && thawGame(f, kind, this.gameId(kind, id)) ? f : null;
    return { resume, keep: g => { if (!this.dead) this.app.store.set('game.story', { ...g, at, tries }); } };
  }
  gameId(kind, id) { return kind === 'game' ? K.LESSER[id].id : id; }
  drop() { this.app.store.set('game.story', null); }

  async start(ch, beat = 0) {
    const m = bookmark(this.app.data, this.app.store.get('mark'), CHAPTERS);
    if (m && beat > 0 && ch === this.app.data.ch && beat === this.app.data.beat) beat = m.beat;
    this.ch = Math.max(0, Math.min(CHAPTERS.length - 1, ch)); this.i = beat;
    if (beat === 0) { K.catchUp(this.p, this.ch); this.spent = 0; this.tries = 0; this.flags.delete('won'); this.flags.delete('lost'); this.drop(); }
    this.stage = stageBefore(this.ch);
    try {
      while (this.ch < CHAPTERS.length) {
        await this.chapter();
        P.markDone(this.app.data, this.ch); this.ch++; this.i = 0; this.flags.delete('won'); this.flags.delete('lost');
        if (this.ch >= CHAPTERS.length) break;
        this.save();
      }
      await this.ending();
    } catch (e) { if (e !== STOP) { console.error(e); this.app.fail('The story could not continue. Your progress is saved.'); } }
  }

  async chapter() {
    const C = this.C = CHAPTERS[this.ch], part = PARTS[C.part];
    if (this.i >= C.beats.length) this.i = 0;
    document.body.dataset.ch = C.id;
    fill(this.chap, h('div.kicker', `Part ${part.n} · ${part.title}`), h('b', `${C.i + 1}. ${C.title}`));
    this.app.screen('story'); this.talking(false); this.app.input.target = this;
    this.app.preload(C.looks.map(k => PEOPLE[k]?.look || k));
    if (!this.app.quick) this.voice.open(C.id, CHAPTERS[this.ch + 1]?.id);
    if (this.i > 0) {
      const s = sceneAt(C.beats, this.i, this.flags);
      if (s.stage !== null) this.stage = s.stage;
      this.setRung();
      for (const b of C.beats.slice(0, this.i)) if (b.k === 'say' && holds(b, this.flags)) this.remember(b.who, b.text);
      if (s.set) {
        await this.scene(s.set); this.cast(s.cast); if (s.music) this.music(s.music);
        await this.restage(s);
        this.d.frame(null, true); this.fresh = false;
      }
    } else {
      this.setRung(); this.save();
      this.card = true;
    }
    for (; this.i < C.beats.length; this.i++) {
      const b = C.beats[this.i];
      document.body.dataset.beat = this.i;
      if (!holds(b, this.flags)) continue;
      if (this.card && b.k !== 'set' && b.k !== 'cast' && b.k !== 'lore' && b.k !== 'music') {
        this.card = false;
        banner(C.title, '', { kicker: C.i === part.first ? `Part ${part.n} · ${part.title}` : `Chapter ${C.i + 1}`, s: T.chapterCardS, kind: 'big chapter' });
        this.app.sound.play('chapter');
        if (this.d && !this.d.def.vista) { this.d.wide(true); }
        await this.wait(this.app.prefs.motion > 0.3 ? 1.3 : 0.3);
      }
      if (b.k === 'say' || b.k === 'choice') this.mark();
      await this.beat(b);
    }
    this.skipping = false; this.talking(false);
  }

  // ------------------------------------------------------------------ staging
  async scene(id) {
    this.setId = id; this.talking(false);
    const d = await this.w(this.app.scene(id));
    this.userCam = false; this.fresh = true; this.regroup = false;
    this.music(d.def.music); this.app.sound.ambience(ambienceOf(d));
    this.app.input.yawLimit = [d.yaw, 0.8];
  }
  music(m) { this.mus = m; this.app.sound.score(m); }
  cast(list) { this.d.clearCast(); list.forEach((c, i) => this.d.add(c.id, lookOf(c), i, { n: list.length })); this.d.arrange(); }
  /** Put a walking actor straight on its mark. */
  land(act) { if (!act?.path.length) return; const g = act.path[act.path.length - 1]; act.stop(); act.place(g.x, g.z); this.d.settle(act, this.d.actors.size, true); }
  close() { if (this.regroup) { this.regroup = false; this.d?.arrange([], !this.still); } }
  async restore() {
    this.app.screen('story'); this.talking(false); this.app.input.target = this;
    const s = sceneAt(this.C.beats, this.i, this.flags), mus = this.mus;
    if (s.set || this.setId) { await this.scene(s.set || this.setId); this.cast(s.cast); await this.restage(s); this.music(mus || this.d.def.music); this.d.frame(null, true); this.fresh = false; }
  }
  async restage(s) { this.restoring = true; try { for (const b of [...s.holds, ...s.poses]) await this.beat(b); } finally { this.restoring = false; } }
  setRung() {
    this.rung.hidden = this.stage < 0 || this.ch >= CHAPTERS.length - 1;
    if (this.stage >= 0) fill(this.rung, icon('crown'), h('span', K.LADDER[this.stage].name), h('span.rungs', K.LADDER.map((_, i) => h('i', { cls: i < this.stage ? 'done' : i === this.stage ? 'now' : '' }))));
  }
  showLadder() { this.app.dialog('The Main Series', [ladder(K.LADDER, this.stage, { sub: s => `${s.where} · ${s.text}` }), h('h3', 'Gurgeh'), this.app.profileView(this.p)]); }

  /** True when staging should land at once. */
  get still() { return this.skipping || this.app.quick || !!this.restoring; }
  remember(who, text) { this.log.push({ who, text }); if (this.log.length > T.logLines) this.log.shift(); }
  /** What has been said lately, skipped lines included. Any line can be heard again. */
  showLog() {
    const cur = this.line; let heard = false;
    const rows = this.log.map(l => {
      const who = PEOPLE[l.who], can = this.voice.live && this.voice.entry(l.who, l.text);
      return h(can ? 'button.said' : 'div.said', { style: { '--c': who?.col || '#d8c8a8' }, cls: !l.who || l.who === 'think' ? 'told' : '', snd: 'none', onclick: can ? () => { heard = true; this.voice.say(l.who, l.text, { aside: true }); } : null },
        who ? h('b', who.name) : null, h('span', l.text));
    });
    this.app.dialog('Lines so far', rows.length ? h('div.saidlist', rows) : h('p.note', 'Nothing has been said yet.'), { kind: 'log', onclose: () => { if (heard) { this.voice.stop(); if (cur && this.line === cur) this.replay(); } } });
    const body = $('dlg-body'); body.scrollTop = body.scrollHeight;
  }

  async beat(b) {
    const a = b.args || [], d = this.d;
    switch (b.k) {
      case 'set': if (this.i > 0 && this.C.beats[this.i] === b && this.d) this.save(); await this.scene(a[0]); break;
      case 'cast': this.cast(castOf(a)); break;
      case 'enter': {
        if (!d) break;
        const fresh = castOf(a).map(c => d.add(c.id, lookOf(c)));
        d.arrange(fresh, !this.still); this.regroup = false;
        if (!this.still) for (const act of fresh) {
          if (!act.spot) continue;
          const to = act.spot, [fx, fz] = d.wing(d.across(to) < -0.2 ? -1 : 1);
          act.place(fx, fz); act.face(to.x, to.z, true);
          act.go(to, act.kind === 'drone' ? 3.5 : 2.2).then(() => { if (d.get(act.id) === act && !act.lock) { d.settle(act, d.actors.size); if (d.talker) d.speak(d.talker); } });
        }
        break;
      }
      case 'exit': for (const id of a) { if (this.still) d?.remove(id); else d?.leave(id); } this.regroup = true; break;
      case 'act': if (!this.still) { const act = d?.get(a[0]); if (act && !act.lock && !act.path.length) { act.act(a[1], false, 0.25); if (a[2]) await this.wait(+a[2]); } } break;
      case 'mood': d?.get(a[0])?.mood(a[1]); break;
      case 'hold': d?.get(a[0])?.hold(a[1]); break;
      case 'pose': {
        if (a[0] === 'all') { d?.bow(a[1] !== 'idle'); break; }
        const act = d?.get(a[0]); if (!act) break;
        this.land(act);
        if (FALLS.includes(a[1])) { d.brace(act, a[1] === 'topple'); if (this.still) act.place(act.pos.x, act.pos.z, act.goalYaw); act.act(a[1], true, 0.25); act.lock = true; if (this.still && act.p) act.p.t = 99; }
        else { act.lock = a[1] !== 'idle'; act.play(a[1], this.still ? 0 : 0.6); if (this.still && act.once) { act.once = null; act.p.play(act.resting, 0); } }
        break;
      }
      case 'fx': if (a[0] === 'arrive') this.land(d?.get(a[1])); if (!this.skipping && d) { stageFx(this.app, d, a[0], a[1]); await this.wait(0.35); } break;
      case 'music': this.music(a[0]); break;
      case 'cam': if (a[0] === 'wide') d?.wide(); else d?.frame(a[0]); break;
      case 'wait': await this.wait(+a[0] || 1); break;
      case 'title': banner(b.text, '', { s: 2.4, kind: 'big' }); break;
      case 'lore': for (const id of a) { const L = lore(id); if (L && P.learnLore(this.app.data, L.i) && !this.skipping) { toast(L.title, { title: 'Codex', icon: 'book', kind: 'lore' }); this.app.sound.play('lore', 0.5); } } break;
      case 'give': this.apply(b.fx); if (this.C.beats[this.i] === b) this.save(this.i + 1); break;
      case 'flag': this.flags.add(a[0]); break;
      case 'stage': this.stage = +a[0]; this.setRung(); if (!this.skipping) toast(`${K.LADDER[this.stage].where} · ${K.LADDER[this.stage].text}`, { title: K.LADDER[this.stage].name, icon: 'crown' }); break;
      case 'say': this.close(); await this.say(b); break;
      case 'choice': this.close(); await this.choose(b); break;
      case 'play': await this.play(b); break;
    }
  }
  apply(fx) { if (!fx || !Object.keys(fx).length) return; M.applyFx(this.p, fx); toast(fxLabel(fx), { icon: 'focus', kind: 'fx' }); }

  // ------------------------------------------------------------------ dialogue
  /** Voiced lines run on by themselves unless the player says otherwise. */
  get autoOn() { return this.autoSet ?? (!!this.app.prefs.auto && !!this.line?.v); }
  showAuto() { this.autoBtn.setAttribute('aria-pressed', String(this.autoOn)); this.againBtn.hidden = !this.line?.v; }
  speak(who, text) { return this.app.quick ? null : this.voice.say(who, text); }
  replay() { const L = this.line; if (!L) return; L.v = this.speak(L.b.who, L.b.text) || L.v; L.held = 0; if (L.act) L.act.talk(true); }
  done() { const L = this.line; if (!L) return; this.line = null; this.voice.stop(); L.act?.lip(null); L.res(); }
  talking(on) { this.box.hidden = !on; $('s-tools').hidden = !on; document.body.dataset.talk = on ? '1' : ''; }
  async say(b) {
    this.remember(b.who, b.text);
    if (this.skipping) return;
    const who = PEOPLE[b.who], d = this.d, act = b.mood === 'remote' ? null : d?.get(b.who);
    this.talking(true);
    this.box.className = 'panel ' + (!b.who ? 'narration' : b.who === 'think' ? 'think' : b.who === 'narr' ? 'narr' : act ? 'spoken' : 'remote');
    this.box.style.setProperty('--c', who?.col || '#d8c8a8');
    this.who.textContent = who ? who.name + (b.who === 'think' ? ' (thinking)' : '') : '';
    const v = this.speak(b.who, b.text);
    if (v) { const n = this.C.beats.slice(this.i + 1, this.i + 8).find(x => (x.k === 'say' || x.k === 'choice') && holds(x, this.flags)); if (n) this.voice.warm(n.who, n.text); }
    if (d) {
      if (act) { const m = this.voice.entry(b.who, b.text)?.mood || ''; act.mood(b.mood && act.p ? `${b.mood} ${m.split(' ')[1] || ''}` : b.mood || m); }
      d.speak(act ? b.who : null);
      // a stray drag on a touch screen hands the camera back after a couple of lines
      if (this.userCam && this.app.input.device === 'touch' && ++this.adrift > 2) { this.userCam = false; d.resumeCam(); }
      if (!this.userCam) {
        const moving = this.app.prefs.motion > 0.3 && !this.app.quick;
        // a narrated opening holds the wide view of a new place
        if (this.fresh && !act && moving && !b.who) { d.wide(); this.st.look({ size: this.st.goal.size * 0.8 }); }
        else if (moving) d.frame(act ? b.who : null, false, act ? 1 : 1.15);
        else d.frame(null, true);
      }
      this.fresh = false;
    }
    if (!v) this.app.sound.play(act?.kind === 'drone' ? 'drone' : 'voice', 0.35, 0.9 + ((b.who.length * 7) % 5) * 0.06);
    // the unrevealed tail keeps its space so lines never reflow
    const on = h('span'), off = h('span.ghosted', b.text); fill(this.text, on, off);
    this.guard.reset();
    await this.w(new Promise(res => { this.line = { b, t: 0, n: 0, on, off, res, held: 0, v, act }; this.showAuto(); this.reveal(); }));
    this.line = null;
  }
  reveal(all) {
    const L = this.line, len = L.b.text.length, n = all || this.app.quick ? len : revealed(len, L.t, this.app.prefs.text);
    if (n !== L.n || n === len) { L.n = n; L.on.textContent = L.b.text.slice(0, n); L.off.textContent = L.b.text.slice(n); }
    this.box.classList.toggle('full', n >= len);
  }
  advance() {
    const L = this.line; if (!L || this.app.paused) return;
    if (!this.guard.open && !this.app.quick) return;
    if (L.n < L.b.text.length) { this.reveal(true); this.guard.reset(); return; }
    this.done();
  }
  skip() { if (!this.line) return; this.skipping = true; this.done(); }

  async choose(b) {
    this.skipping = false; this.talking(true); $('s-tools').hidden = true;
    this.box.className = 'panel ask'; this.who.textContent = ''; this.text.textContent = b.text;
    this.d?.speak(null); document.body.dataset.talk = 'choice';
    if (this.d && !this.userCam) { this.d.frame(null, this.app.prefs.motion <= 0.3, 1.1); this.fresh = false; }
    if (this.speak('read', b.text)) for (const o of b.opts) { const t = spokenChoice(o); if (t) this.voice.warm('gurgeh', t); }
    const o = await this.w(new Promise(res => {
      this.pick = i => { if (b.opts[i]) { this.pick = null; res(b.opts[i]); } };
      fill(this.opts, b.opts.map((o, i) => h('button.choice', { onclick: () => this.pick?.(i), data: { choice: i } }, h('kbd', String(i + 1)), h('span', o.text), Object.keys(o.fx).length ? h('small', fxLabel(o.fx)) : null)));
    }));
    fill(this.opts); document.activeElement?.blur?.(); this.voice.stop();
    this.remember('', b.text);
    if (o.flag) this.flags.add(o.flag);
    this.apply(o.fx);
    const said = spokenChoice(o);
    if (said && !this.app.quick && this.voice.live && this.voice.entry('gurgeh', said)) await this.say({ k: 'say', who: 'gurgeh', text: said });
    else this.remember('', `› ${o.text}`);
    for (const x of o.then) if (holds(x, this.flags)) await this.beat(x);
    this.skipping = false;
    if (this.C.beats[this.i] === b) this.save(this.i + 1);
  }

  // ------------------------------------------------------------------ playable beats
  async ask(p) { const v = await this.w(p); if (v === null) throw STOP; return v; }
  async play(b) {
    this.skipping = false; this.talking(false); this.save();
    const r = await this[b.kind](b.id);
    this.spent = 0; this.tries = 0; this.drop();
    if (r) { this.flags.delete('won'); this.flags.delete('lost'); this.flags.add(r.won ? 'won' : 'lost'); }
    this.save(this.i + 1);
  }
  async prep(id) {
    const R = K.PREPS[id], N = K.MATCHES[R.next], tier = K.campaignTier(this.ch), group = N.foes.length > 1 && !N.fixed;
    await this.ask(prepRoom({ kicker: N.kicker, title: 'Preparation', text: R.text, p: this.p, days: () => R.days - (this.spent || 0), group, foes: N.foes, next: `${N.title} · ${A.BOARDS[N.board].name}`, tier,
      spend: a => { if ((this.spent || 0) >= R.days || !M.doPrep(this.p, a, { group })) return false; this.spent = (this.spent || 0) + 1; return true; },
      open: { doc: i => i < 3 || M.docOpen(this.app.career, i), tier: Math.max(tier, M.tierOf(this.app.career, 'arms')), fixedDoc: N.me?.doc },
      side: () => ladder(K.LADDER, this.stage, { sub: s => `${s.where} · ${s.text}` }), sideName: 'Ladder', changed: () => this.save() }));
  }
  async draft() {
    const ids = K.draftFor(this.p, this.ch, this.app.seed());
    if (!ids.length) return;
    const v = await this.ask(draft(ids));
    if (v === 'skip') this.apply({ insight: 2 }); else this.apply({ perk: v });
  }
  brief(kicker, title, text, body, o = {}) {
    if (o.resume) return this.ask(sheet([head(kicker, title, 'This game was left unfinished.'), body], [{ label: 'Resume', v: 'resume', icon: 'next' }, { label: 'Start over', v: 'go', cls: 'ghost' }], { kind: 'brief', label: title }));
    const acts = [{ label: o.go || 'Begin', v: 'go', icon: 'next' }];
    if (o.skip || this.app.prefs.level === 0) acts.push({ label: 'Skip', v: 'skip', id: 'skipit', cls: 'ghost' });
    return this.ask(sheet([head(kicker, title, text), body], acts, { kind: 'brief', label: title }));
  }
  earned(kind, id, r) { const fx = K.reward(this.p, kind, id, r); return Object.entries(fx).filter(([, v]) => v).map(([k, v]) => fxLabel({ [k]: v })); }

  async azad(id) {
    const N = K.MATCHES[id], free = N.mode === 'free';
    let kept = this.keeper('azad', id).resume;
    const go = await this.brief(`${N.kicker} · ${A.BOARDS[N.board].name}`, N.title, N.brief, [
      h('div.goal', icon('target'), h('b', N.goal.text), h('small', `${N.rounds} rounds${free ? ' · the story continues either way' : ''}`)), foeList(N.foes, M.prepped(this.p, 'scout') > 0), this.app.boonsView(this.p)], { go: 'To the board', resume: kept });
    if (go === 'skip') { K.reward(this.p, 'azad', id, { won: false }); return { won: !free }; }
    if (go !== 'resume') { kept = null; this.drop(); }
    for (let tries = kept?.tries || this.tries || 0; ; tries++) {
      const o = K.campaignMatch(id, this.p, { seed: this.app.seed(), level: this.app.prefs.level, tries, flags: this.flags });
      if (this.app.quick) o.state.rounds = Math.min(o.state.rounds, 2);
      const r = await this.w(this.app.run(new AzadGame(this.app, { ...o, keep: this.keeper('azad', id, tries).keep, resume: kept })));
      kept = null;
      if (!r) throw STOP;
      this.drop();
      const pass = free || r.passed, good = r.won || (r.passed && !o.goal.free);
      const gains = pass ? [...this.earned('azad', id, r), ...this.app.record('azad', r, { story: true })] : [];
      if (pass) this.settle(r); else { this.tries = tries + 1; this.save(); }
      const v = await this.ask(result({ good, kicker: N.title, title: good ? N.goal.won || 'Victory' : free ? 'Board lost' : 'Defeat', text: good ? '' : free ? 'The match goes on.' : tries ? 'Each attempt leaves your rivals a little less sure of themselves.' : `Objective: ${N.goal.text}.`,
        body: standings(r), gains, actions: pass ? [{ label: 'Continue', v: 'go', icon: 'next' }] : [{ label: 'Try again', v: 'again', icon: 'undo' }, { label: 'Continue the story', v: 'go', cls: 'ghost' }] }));
      if (v === 'go') { if (!pass) { K.reward(this.p, 'azad', id, r); this.settle(r); } await this.restore(); return r; }
    }
  }
  /** Rewards are banked the moment a game ends, so leaving on the result card loses nothing. */
  settle(r) {
    this.flags.delete('won'); this.flags.delete('lost'); this.flags.add(r.won ? 'won' : 'lost');
    this.spent = 0; this.tries = 0; this.save(this.i + 1);
  }
  async game(id) {
    const L = K.LESSER[id], G = GAMES[L.id], kp = this.keeper('game', id);
    const go = await this.brief(G.origin, G.name, L.note || G.blurb, [h('ol.rules', G.rules.map(r => h('li', r))), L.carry ? h('p.note', 'A win earns 5 glory on the next board of Azad.') : null], { go: 'Play', skip: true, resume: kp.resume });
    if (go !== 'resume') { kp.resume = null; this.drop(); }
    if (go === 'skip') return { won: false };
    const skill = Math.max(0.05, Math.min(1, L.skill + K.STORY_LEVELS[this.app.prefs.level].adj));
    const r = await this.w(this.app.run(new LesserGame(this.app, { id: L.id, foes: L.foes, skill, opts: this.app.quick ? { ...L.opts, ...this.app.short(L.id) } : L.opts, mood: L.mood, seed: this.app.seed(), kicker: this.C.title, ...kp })));
    if (!r) throw STOP;
    this.drop();
    const gains = [...this.earned('game', id, r), ...this.app.record('game', r, { id: L.id })];
    this.settle(r);
    await this.ask(result({ good: r.won || !!L.scripted, kicker: G.name, title: L.scripted ? 'Betrayed by the wafer' : r.full ? 'Full Web' : r.won ? 'Victory' : r.draw ? 'A draw' : 'Defeat', text: r.text, gains, actions: [{ label: 'Continue', v: 'go', icon: 'next' }] }));
    await this.restore(); return r;
  }
  async tac(id) {
    const E = K.ENCOUNTERS[id], S = SCENARIOS[id];
    let kept = this.keeper('tac', id).resume;
    const go = await this.brief('Encounter', S.title, S.brief, h('div.goal', icon('target'), h('b', S.goal.text), h('small', S.limit ? `${S.limit} turns` : S.goal.turns ? `${S.goal.turns} turns` : '')), { resume: kept });
    if (go === 'skip') return { won: false };
    if (go !== 'resume') { kept = null; this.drop(); }
    for (let tries = kept?.tries || this.tries || 0; ; tries++) {
      const r = await this.w(this.app.run(new TacticsGame(this.app, { id, lines: E.lines, easy: this.app.prefs.level === 0 || tries > 0, kicker: this.C.title, keep: this.keeper('tac', id, tries).keep, resume: kept })));
      kept = null;
      if (!r) throw STOP;
      this.drop();
      const pass = r.won || E.free, gains = pass ? this.earned('tac', id, r) : [];
      if (pass) this.settle(r); else { this.tries = tries + 1; this.save(); }
      const v = await this.ask(result({ good: r.won, kicker: S.title, title: r.won ? 'Success' : 'Setback', text: r.why, gains,
        actions: pass ? [{ label: 'Continue', v: 'go', icon: 'next' }] : [{ label: 'Try again', v: 'again', icon: 'undo' }, { label: 'Continue the story', v: 'go', cls: 'ghost' }] }));
      if (v === 'go') { if (!pass) { K.reward(this.p, 'tac', id, r); this.settle(r); } await this.restore(); return r; }
    }
  }

  async ending() {
    const d = this.app.data; d.ch = 0; d.beat = 0; d.flags = 0; P.writeProfile(d, M.newProfile()); this.app.store.set('story', null); this.app.store.set('mark', null); this.drop(); this.C = null;
    const gains = this.app.record('home', {});
    this.app.save(); this.app.sound.score('theme');
    const v = await this.ask(result({ good: true, kicker: 'The Player of Games', title: 'The End', text: 'Gurgeh is home. The boards of Azad are still waiting.', gains,
      body: h('p.note.center', `${P.countDone(d)} of ${CHAPTERS.length} chapters played.`), actions: [{ label: 'Enter the Grand Cycle', v: 'cycle', icon: 'crown' }, { label: 'Title', v: 'title' }] }));
    this.app.leave(v === 'cycle' ? 'cycle' : null);
  }

  // ------------------------------------------------------------------ frame and input
  update(dt) {
    this.clock.tick(dt); this.guard.tick(dt);
    const L = this.line; if (!L) return;
    L.t += dt;
    const heard = L.v && L.v.state !== 'lost';
    if (heard) {
      const busy = this.voice.busy(L.v);
      L.act?.lip(this.voice.level(L.v));
      if (L.act && !busy && L.act.talking) L.act.talk(false);
      if (busy) { if (L.n < L.b.text.length) this.reveal(); return; }
    }
    if (L.n < L.b.text.length) this.reveal();
    else if (this.autoOn && (L.held += dt) > (heard ? T.voiceGapS : autoDelay(L.b.text.length))) this.done();
  }
  tap() { this.advance(); }
  camMoved() { this.userCam = true; this.adrift = 0; this.d?.release(); }
  act(a) {
    if (this.pick) {
      const B = [...this.opts.children], i = B.indexOf(document.activeElement);
      if (a[0] === 'n' && a.length === 2) { this.pick(+a[1] - 1); return true; }
      if (a === 'up' || a === 'down') { B[(i + (a === 'up' ? -1 : 1) + B.length) % B.length].focus(); return true; }
      if (a === 'confirm') { if (i >= 0) this.pick(i); else B[0].focus(); return true; }
      return false;
    }
    if (a === 'confirm' || a === 'right') { this.advance(); return true; }
    if (a === 'home' && this.d) { this.userCam = false; this.d.resumeCam(); return true; }
    return false;
  }
  dispose() { this.flush(); this.dead = true; this.voice.stop(); this.voice.id = null; this.clock.kill(); this.line?.res(); this.line = null; $('story').replaceChildren(); delete document.body.dataset.ch; delete document.body.dataset.beat; delete document.body.dataset.talk; }
}
