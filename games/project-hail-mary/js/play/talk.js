// Conversation in Eridian chords, played out between the two speakers.
import * as THREE from 'three';
import * as K from '../../core/play/talk.js';
import { WORDS, DIGITS, toSix, gloss, rootsOf } from '../../core/eridian.js';
import { T } from '../../core/tuning.js';
import { View, V3, ROLE_COL } from './view.js';
import { field, ping, put } from './backdrops.js';
import { glow, build } from '../gfx/props.js';
import { halo } from '../gfx/scenery.js';
import { hdr } from '../gfx/fx.js';
import { h, btn, icon, chordGlyph, wordIcon, TONE_COL } from '../ui.js';
import { damp } from '../util.js';

const chords = w => (Array.isArray(w) ? w : w.split(' ')).flatMap(x => WORDS[x]?.chords || []);
const list = w => (Array.isArray(w) ? w : w.split(' '));

export class TalkView extends View {
  async init() {
    const d = this.d; this.keys = 0; this.down6 = new Set(); this.sel = 0; this.rotI = 0;
    this.ids = ['grace', this.g.P.partner === 'kids' ? 'kids' : 'rocky'];
    if (d.theme === 'wave') await this.scope();
    else {
      const B = this.g.o.diorama, fits = B && B.actors.has(this.ids[0]) && B.actors.has(this.ids[1]);
      let [id, cast] = d.theme === 'organ' ? ['school', [{ id: 'grace', look: 'old', spot: 'keys' }, { id: 'kids', look: 'kids', spot: 'class' }]] : ['tunnel+lock+laptops', [{ id: 'grace', look: 'grace', spot: 'near' }, { id: 'rocky', look: 'rocky', spot: 'far' }]];
      // replayed on the workbench, a conversation returns to where it happened
      const home = !fits && this.g.o.home?.set && this.ids.every(i => this.g.o.home.cast.some(c => c.id === i)) ? this.g.o.home : null;
      if (home) [id, cast] = [home.set, home.cast];
      const D = await this.inSet(fits ? null : id, cast); if (this.dead) return;
      if (home) { for (const [k, p] of Object.entries(home.poses)) D.pose(k, p, true); for (const p of home.shown) D.show(p, true, true); }
      this.amb = D.def.amb;
      this.A = this.ids.map(i => D.get(i));
      for (const a of this.A) a?.land();
      if (d.theme === 'organ' && this.A[0]?.spot?.sit && this.A[0].poseName !== 'sit') D.pose(this.ids[0], 'sit', true);
      D.speak(this.ids[0], true);
      this.frameCast();
    }
    // six lamps for the six tones, hanging between the speakers
    const mid = this.mid, s = this.scale = this.cam.h / 2.4;
    this.staff = this.add(new THREE.Group(), mid.x, mid.y, mid.z); this.staff.rotation.y = this.cam.yaw;
    this.lamps = TONE_COL.map((c, i) => {
      const y = (i - 2.5) * 0.13 * s, m = glow(c, 1);
      const bar = build(b => { const q = b.box(m, 0, 0, 0, 0.5 * s, 0.035 * s, 0.02 * s); q.userData.ownMat = true; }); bar.position.y = y; this.staff.add(bar);
      const g = halo(0.7 * s, c, 0, { test: false }); g.position.y = y; this.staff.add(g);
      return { bar, g, m, c: new THREE.Color(c), k: 0 };
    });
    this.shown = -1;
  }
  frameCast() {
    const [a, b] = this.A, D = this.D;
    if (!a || !b) { const w = D.kit.wide || {}; this.cam = { x: w.x || 0, y: w.y || 1.4, z: w.z || 0, w: 5, h: 3, pitch: 0.12, yaw: D.yaw }; this.mid = V3(this.cam.x, this.cam.y + 0.6, this.cam.z); return; }
    const ha = a.head(), hb = b.head(), c = ha.clone().lerp(hb, 0.5);
    const yaw = D.yaw, spread = Math.abs((ha.x - hb.x) * Math.cos(yaw) - (ha.z - hb.z) * Math.sin(yaw));
    const kids = b.kind === 'kids';
    if (kids) {
      this.cam = this.tall ? { x: ha.x + 1.2, y: 1.4, z: ha.z - 1.0, w: 3.6, h: 3, pitch: 0.22, yaw: -0.75 } : { x: c.x + 0.2, y: 1.45, z: c.z, w: Math.min(spread + 3, 7.5), h: 3, pitch: 0.2, yaw: -0.15 };
      this.mid = V3(ha.x + 0.75, 2.25, ha.z - 0.6); return;
    }
    const top = Math.max(ha.y, hb.y), low = Math.min(ha.y, hb.y), R = D.kit.round;
    // held upright, look along the line between them so that both stay large
    const turn = this.tall && !R ? yaw - 0.55 : yaw;
    if (this.tall && !R) c.lerp(ha, 0.2);
    const h = R ? 1.9 : Math.max(2.2, top - low + 1.5), y = R ? (top + low) / 2 - 0.2 : Math.max((top + low) / 2 - 0.2, top + 0.45 - h / 2);
    this.cam = { x: R ? c.x * 0.6 : c.x, y, z: c.z, w: Math.min(spread + 1.8, this.tall ? (R ? spread + 1.0 : spread * 0.75 + 0.9) : R ? R * 1.1 : 7), h, pitch: this.tall ? 0.16 : 0.1, yaw: turn };
    this.mid = D.kit.touch ? V3(...D.kit.touch) : ha.clone().lerp(hb, 0.5);
    this.mid.y = R ? top + 0.15 : Math.max(this.mid.y + 0.5, top - 0.1); this.mid.z += 0.35;
  }
  async scope() {
    await this.stage((k, o) => { put(k, field(30, 20, { a: '#0e2a3c', b: '#040a10', c: '#2080a0', grid: 0.5, scan: 0.12, vig: 0.8, view: [8, 5], grain: 0.15, scale: 0.3 }), 0, 0, -2); Object.assign(o, { mood: 'cockpit', r: 5, fog: [50, 100], key: false }); });
    this.amb = 'hum'; this.cam = { x: 0, y: 0, z: 0, w: 6, h: 3.4, pitch: 0, yaw: 0 }; this.mid = V3(-2, 0, 0); this.A = [];
    // a live trace of whatever is sounding
    this.N = 160; this.trace = new Float32Array(this.N * 6); const g = new THREE.BufferGeometry(), idx = []; g.setAttribute('position', new THREE.BufferAttribute(this.trace, 3));
    for (let j = 0; j < this.N - 1; j++) { const q = j * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } g.setIndex(idx);
    const l = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 1.8, 2.2), side: THREE.DoubleSide })); l.frustumCulled = false; l.userData.ownGeo = l.userData.ownMat = true; this.line = this.add(l);
    this.add(build(b => { b.box('!#2a6a90:0.8', 0.75, -1.52, 0, 4.2, 0.02, 0.02); TONE_COL.forEach((c, i) => b.box('!#10283a:0.6', -0.9 + i * 0.65, -0.85, -0.05, 0.4, 1.3, 0.01)); }));
    this.peaks = TONE_COL.map((c, i) => this.add(build(b => b.box('!' + c + ':1.5', 0, 0.5, 0, 0.36, 1, 0.05)), -0.9 + i * 0.65, -1.5, 0));
  }

  get r() { return K.round(this.s); }
  get R() { return this.d.rounds[this.s.i]; }
  name(role) { return this.g.names()[role] || (role ? 'Rocky' : 'Grace'); }

  // ---- sound and light
  light(tones, k = 1) { for (const i of tones) this.lamps[i].k = Math.max(this.lamps[i].k, k); }
  sing(w, role, o = {}) {
    if (this.g.quick) return 0;
    const gap = o.gap || (chords(w).length > 4 ? T.chordShortS : T.chordGapS * 0.85), at = Math.max(0, (this.busyUntil || 0) - this.time) + (o.at || 0);
    const len = this.app.sound.sing(list(w), { gap, at, rate: role === 0 ? 1.5 : 1, gain: role === 0 ? 0.7 : 1, each: (c, i, t) => this.later(t, () => this.sound(c, role, i, o)) });
    this.busyUntil = this.time + len;
    return len;
  }
  sound(c, role, i, o = {}) {
    this.light(c); const a = this.A[role];
    if (a) { a.sing(0.5); if (a.kind === 'person' && i === 0 && this.d.theme === 'organ') a.act('work', 1.2); ping(this, a.head(), ROLE_COL[role], 0.7, true, 0.7); }
    if (o.mark) { const c = this.g.el.ctl.querySelectorAll('.heard .ch')[i]; if (c) { c.classList.remove('lit'); void c.getBoundingClientRect(); c.classList.add('lit'); } }
  }

  // ---- acting
  /** Touch: one finger toggles a key; several fingers down together play a chord at once. */
  finger(i, on) {
    if (on) {
      if (!this.g.myTurn) return;
      this.down6.add(i);
      if (this.down6.size > 1 && !this.multi) { this.multi = true; this.keys = 0; for (const j of this.down6) this.keys |= 1 << j; }
      else if (this.multi) this.keys |= 1 << i;
      else { this.was = this.keys; this.toggle(i); return; }
      this.app.sound.chord([i], { len: 0.4, rate: this.me === 0 ? 1.5 : 1, gain: 0.8 }); this.light([i]); this.paintKeys();
    } else if (this.down6.delete(i) && this.multi && !this.down6.size) { this.multi = false; this.play(); }
  }
  paintKeys() {
    if (!this.kb) return;
    this.kb.forEach((b, i) => { const on = !!(this.keys & (1 << i)); b.classList.toggle('on', on); b.classList.toggle('ghostk', !!(this.gk & (1 << i))); b.classList.toggle('cur', !!this.kbd && this.sel === i); b.setAttribute('aria-pressed', String(on)); });
    this.kbSend.disabled = this.kbClear.disabled = !this.keys;
  }
  keyboard() {
    if (this.kbEl) return this.kbEl;
    this.kb = TONE_COL.map((c, i) => {
      const b = h('button.key', { type: 'button', style: { '--c': c }, 'aria-label': `Tone ${i + 1}`, data: { i } }, h('i', { style: { height: 30 + i * 14 + '%' } }), h('kbd', String(i + 1)));
      b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch { /* synthetic */ } this.finger(i, true); });
      for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => this.finger(i, false));
      b.addEventListener('click', e => { if (e.detail === 0) this.toggle(i); });
      b.addEventListener('contextmenu', e => e.preventDefault());
      return b;
    });
    this.kbClear = btn('Clear', () => { this.keys = 0; this.paintKeys(); }, { id: 'undo', icon: 'undo', cls: 'ghost' });
    this.kbSend = btn('Play chord', () => this.play(), { id: 'send', cls: 'primary', icon: 'note', snd: 'none' });
    return (this.kbEl = [h('div.keys', { 'data-game-controls': '' }, this.kb), h('div.row', this.kbClear, this.kbSend)]);
  }
  toggle(i) {
    if (!this.g.myTurn) return;
    if (this.keys & (1 << i)) { this.keys &= ~(1 << i); this.sfx('undo', 0.4); }
    else { this.keys |= 1 << i; this.app.sound.chord([i], { len: 0.35, rate: this.me === 0 ? 1.5 : 1, gain: 0.8 }); this.light([i]); }
    this.paintKeys();
  }
  play() { if (!this.keys || !this.g.myTurn) return; const m = this.keys; this.keys = 0; this.send([K.OP.CHORD, m, 0]); this.paintKeys(); }
  again() { const r = this.r; if (r.w && (r.k === 'echo' || (r.k === 'hear' && this.s.sung))) { this.busyUntil = 0; for (const e of this.g.el.ctl.querySelectorAll('.heard .ch')) e.classList.remove('lit'); this.sing(r.w, 1 - r.by, { mark: 1 }); } }
  opts() { const r = this.r; return r.k === 'hear' || r.k === 'count' ? r.opts.length : r.pal ? r.pal.length : r.k === 'echo' ? 6 : 0; }
  pick(i) {
    const r = this.r; if (!this.g.myTurn) return;
    if (!this.s.sung) return this.send([K.OP.SING, 0, 0]);
    if (r.k === 'echo') return this.toggle(i);
    if (r.k === 'hear' || r.k === 'count') return this.send([K.OP.PICK, i, 0]);
    if (r.pal) return this.send([K.OP.WORD, i, 0]);
  }
  act(a) {
    const r = this.r, n = this.opts();
    if (this.listen) { if (a === 'confirm' || a === 'use' || a === 'right') { this.onward(); return true; } return a !== 'cancel'; }
    if (a === 'again') { this.again(); return true; }
    if (!this.g.myTurn) return false;
    if (!this.s.sung) { if (a === 'confirm' || a === 'use') { this.send([K.OP.SING, 0, 0]); return true; } return false; }
    if (r.k === 'write') {
      const L = this.s.rot.length;
      if (a === 'left' || a === 'right') { this.rotI = (this.rotI + (a === 'left' ? L - 1 : 1)) % L; this.kbd = true; this.draw(); return true; }
      if (a === 'up' || a === 'down') { this.send([K.OP.ROTOR, this.rotI, a === 'up' ? 1 : 0]); return true; }
      if (a === 'confirm' || a === 'use') { this.send([K.OP.SEND, 0, 0]); return true; }
      return false;
    }
    if (a[0] === 'n' && a.length === 2) { if (+a[1] <= n) this.pick(+a[1] - 1); return true; }
    if (['left', 'right', 'up', 'down'].includes(a)) { const back = r.k === 'echo' ? a === 'down' || a === 'left' : a === 'left' || a === 'up'; this.sel = this.kbd ? (this.sel + (back ? n - 1 : 1)) % n : 0; this.kbd = true; this.draw(); return true; }
    if (a === 'undo') { if (r.k === 'echo') { this.keys = 0; this.draw(); } else this.send([K.OP.UNDO, 0, 0]); return true; }
    if (a === 'use' && r.k === 'echo') { this.play(); return true; }
    if (a === 'confirm') { if (r.k === 'echo' && !this.kbd && this.keys) this.play(); else if (this.kbd) this.pick(this.sel); else if (r.k === 'echo') return false; else { this.kbd = true; this.sel = 0; this.draw(); } return true; }
    return false;
  }
  hint([op, a, b]) {
    const r = this.r;
    if (this.listen) { this.g.hush(); this.heardAll(); }
    if (op === K.OP.SING) return this.point2('#sing');
    if (op === K.OP.CHORD) { this.ghost = a; this.g.note('Play the outlined keys together.'); this.draw(); return true; }
    if (op === K.OP.UNDO) return this.point2('#undo');
    if (op === K.OP.SEND) return this.point2('#send');
    if (op === K.OP.ROTOR) return this.point2(`[data-r="${a}"] [data-b="${b}"]`);
    if (r.k === 'make') this.g.note(`"${WORDS[r.w[0]].gloss}" is built from ${rootsOf(r.w[0]).map(x => WORDS[x].gloss).join(' + ')}.`);
    return this.point2(`[data-i="${a}"]`);
  }
  wait() { return !this.g.quick && (!!this.listen || this.time < (this.busyUntil || 0) + 0.3 || (this.g.speaking && this.time - (this.openedAt || 0) < 6)); }
  aiAfter([op]) { return op === K.OP.ROTOR ? 0.25 : op === K.OP.WORD ? 0.7 : 1.0; }

  event(ev, role) {
    let solved = false;
    for (const e of ev) {
      if (e.e === 'chord') { if (role !== this.me || this.g.auto) this.app.sound.chord(K.tonesOf(e.m), { rate: e.role === 0 ? 1.5 : 1 }); this.light(K.tonesOf(e.m)); this.A[e.role]?.sing(0.4); }
      if (e.e === 'good') {
        solved = true; this.keys = 0; this.ghost = 0; this.tipSel = null; this.sel = 0; this.kbd = false;
        const R = this.s.rounds[e.i];
        this.A[1]?.act(this.A[1].kind === 'kids' ? 'raise' : 'jazz', 1.2); if (this.A[0] && this.d.theme !== 'organ') this.A[0].act('thumbs', 1);
        ping(this, this.mid, '#60e0a0', 1 * this.scale, true, 0.8);
        this.st.fx.burst(this.mid.x, this.mid.y, this.mid.z, hdr('#80ffc0', 2), 16, 1.5, 0.06, 0.8);
        if (!ev.some(x => x.e === 'note' || x.e === 'learn' && x.w.length)) this.g.note(R.w ? `“${this.meaning(R, R.w.join(' '), this.d.rounds[e.i])}”` : `${toSix(R.n)} is ${R.n}.`, 'good');
        this.g.hold(T.roundGapS);
      }
      if (e.e === 'bad') { this.A[1]?.act('shake', 1); this.A[0]?.act('shrug', 1); this.g.hold(0.4); if (this.r.k !== 'echo' && this.s.tries >= (this.g.level === 0 ? 1 : 2) && !this.g.net?.live) this.later(0.1, () => { const a = K.ai(this.s, this.d, this.me); if (a && this.r.k !== 'hear' && this.r.k !== 'count') this.hint(a); }); }
      if (e.e === 'tick') this.sfx('dial', 0.7, 0.8 + this.s.rot[e.i] * 0.08);
      if (e.e === 'sing') {
        if (e.short) this.sing(e.w, e.role, { gap: T.chordShortS });
        else if (!(solved && this.willListen(ev))) { const len = this.sing(e.w, e.role, { at: solved ? 0.9 : 0.5, mark: 1 }); if (len) this.g.hold(Math.min(len, 2.5) * 0.8); }
      }
    }
    if (this.shown !== this.s.i) this.openedAt = this.time;
    // what was just said gets heard before the next exchange begins
    if (solved && this.willListen(ev)) { this.listen = this.time + T.listenMaxS; this.owed = ev.filter(e => e.e === 'sing' && !e.short); }
  }
  willListen(ev) { return !this.s.over && !this.g.quick && !this.g.auto && !this.g.net && ev.some(e => e.e === 'cue' && this.g.o.cues?.[e.c] && !this.g.fired.has(e.c)); }
  tap() { if (this.listen) { this.onward(); return true; } return false; }
  onward() { const g = this.g; g.hurryUp(); if (g.queue.length) { g.gap = 0; g.speak(...g.queue.shift()); } else this.heardAll(); }
  heardAll() { this.listen = 0; this.openedAt = this.time; for (const e of this.owed || []) { const len = this.sing(e.w, e.role, { at: 0.3, mark: 1 }); if (len) this.g.hold(Math.min(len, 2.5) * 0.8); } this.owed = null; this.draw(); }
  meaning(r, o, R = this.R) { return R.mean?.[o] || gloss(o.split(' ')); }
  end(won) { if (won) { this.A[1]?.act('cheer', 1.5); } }

  frame(dt, t) {
    if (this.listen && (!this.g.speaking || t > this.listen)) this.heardAll();
    this.lamps.forEach((L, i) => {
      if (this.keys & (1 << i)) L.k = Math.max(L.k, 0.6);
      L.k = Math.max(0, L.k - dt * 1.6);
      L.m.color.copy(L.c).multiplyScalar(0.4 + L.k * 2.6); L.g.material.uniforms.uA.value = L.k * 1.4; L.bar.scale.x = 0.5 + L.k * 0.9; L.bar.scale.y = 0.6 + L.k;
    });
    if (this.trace) {
      for (let j = 0; j < this.N; j++) { const x = j / (this.N - 1); let y = 0; this.lamps.forEach((L, i) => { y += Math.sin(x * (18 + i * 7) + t * 8) * L.k * 0.3; }); y = (y + Math.sin(x * 40 + t * 3) * 0.02) * Math.sin(x * Math.PI); const X = -1.3 + x * 4.1; this.trace.set([X, 0.98 + y, 0, X, 1.02 + y, 0], j * 6); }
      this.line.geometry.attributes.position.needsUpdate = true;
      this.peaks.forEach((p, i) => { p.scale.y = damp(p.scale.y, 0.05 + this.lamps[i].k * 1.3, 14, dt); });
    }
  }

  // ---- controls
  draw() {
    const s = this.s, r = this.r, R = this.R, d = this.d, mine = this.g.myTurn, other = this.name(1 - this.me);
    this.shown = s.i;
    if (s.over) { this.ctl(h('div.prompt.solo', icon('check'), h('span', 'Understood.'))); return; }
    if (this.listen) { this.ctl(h('div.talk.k-listen', btn('Continue', () => this.onward(), { id: 'onward', icon: 'right', cls: 'ghost' }))); return; }
    const cur = i => (this.kbd && this.sel === i ? ' cur' : '');
    const again = () => btn('Again', () => this.again(), { id: 'again', icon: 'sound', cls: 'ghost', snd: 'none', title: 'Hear it again (R)' });
    const heard = w => h('div.heard', chordGlyph(chords(w), { cls: 'big' }), again());
    const word = (w, o = {}) => [wordIcon(w), h('span', WORDS[w].gloss), o.chord === false ? null : chordGlyph(WORDS[w].chords)];
    let body;
    if (!mine) {
      const secret = r.k === 'hear' && R.free && r.by !== this.me;
      body = [h('div.q', s.sung ? `${this.name(r.by)} is ${r.k === 'hear' ? 'working out what you sang' : 'answering'}…` : `${this.name(1 - r.by)} is about to sing…`),
        secret ? h('div.secret', h('small', 'Your message'), h('b', gloss(r.w)), chordGlyph(chords(r.w), { cls: 'big all' })) : r.pal ? h('div.phrase', s.buf.map(w => h('span.w', word(w)))) : null];
    } else if (!s.sung) {
      body = [h('div.q', R.free ? `Sing this to ${other}. Only you know what it means.` : `Sing to ${other}.`), h('div.secret', h('b', gloss(r.w)), chordGlyph(chords(r.w), { cls: 'big all' })), btn('Sing', () => this.send([K.OP.SING, 0, 0]), { id: 'sing', cls: 'primary', icon: 'note', snd: 'none' })];
    } else if (r.k === 'echo') {
      const want = K.chordsOf(r), now = want[s.buf.length] || [], show = !d.hidden || s.tries > 0 || this.g.level === 0;
      const ghost = this.ghost || (show && (s.tries > 0 || this.g.level === 0 || (this.g.P.id === 'vocab' && s.i < 2)) ? K.mask(now) : 0);
      this.gk = ghost;
      body = [h('div.q', d.hidden ? 'Which notes make up this chord?' : 'Play the chord back.'),
        h('div.echohead', d.hidden ? null : h('div.card-w', wordIcon(r.w[0]), h('b', gloss(r.w))), heard(r.w), want.length > 1 ? h('span.pips', want.map((_, i) => h('i', { cls: i < s.buf.length ? 'done' : i === s.buf.length ? 'now' : '' }))) : null),
      ];
      if (d.hidden && !show) body[1].classList.add('veiled');
    } else if (r.k === 'hear') {
      // the dictionary beside each answer; in a live relay the chords have to be read
      const aid = !(R.free && this.g.net?.live && this.g.level > 1);
      body = [h('div.q', R.ask || `What did ${this.name(1 - r.by)} sing?`), heard(r.w),
        h('div.opts', r.opts.map((o, i) => btn([h('kbd', String(i + 1)), h('span.mean', h('span', this.meaning(r, o)), R.mean?.[o] ? h('small', gloss(o.split(' '))) : null), aid ? chordGlyph(chords(o)) : null], () => this.pick(i), { cls: 'opt' + cur(i) + (s.out.includes(i) ? ' out' : ''), disabled: s.out.includes(i), data: { i }, snd: 'none' })))];
    } else if (r.k === 'speak' || r.k === 'make') {
      body = [h('div.q', R.ask || 'Answer in Eridian.'),
        h('div.phrase', r.k === 'make' ? h('span.target', wordIcon(r.w[0]), h('b', WORDS[r.w[0]].gloss), '=') : null, r.want.map((_, i) => s.buf[i] ? h('span.w', word(s.buf[i], { chord: false })) : h('span.w.empty', '·')), s.buf.length ? btn(null, () => this.send([K.OP.UNDO, 0, 0]), { id: 'undo', icon: 'undo', cls: 'ib', aria: 'Take back a word' }) : null),
        h('div.pal', r.pal.map((w, i) => btn(word(w), () => this.pick(i), { cls: 'word' + cur(i), data: { i }, snd: 'none', title: `${WORDS[w].gloss} (${i + 1})` })))];
    } else if (r.k === 'count') {
      const six = toSix(r.n);
      body = [h('div.q', R.ask || 'What number is this?'), h('div.six', [...six].map((c, i) => h('span.rot', h('b', c), h('small', '×' + 6 ** (six.length - 1 - i))))), this.legend(),
        h('div.opts.nums', r.opts.map((o, i) => btn([h('kbd', String(i + 1)), h('span', String(o))], () => this.pick(i), { cls: 'opt' + cur(i) + (s.out.includes(i) ? ' out' : ''), disabled: s.out.includes(i), data: { i }, snd: 'none' })))];
    } else if (r.k === 'write') {
      body = [h('div.q', R.ask || `Set the rotors to ${r.n}.`),
        h('div.six', s.rot.map((v, i) => h('div.rot', { cls: this.kbd && this.rotI === i ? 'cur' : '', data: { r: i } }, btn(null, () => this.send([K.OP.ROTOR, i, 1]), { icon: 'up', cls: 'ib', aria: 'Rotor up', data: { b: 1 }, snd: 'none' }), h('b', DIGITS[v]), btn(null, () => this.send([K.OP.ROTOR, i, 0]), { icon: 'down', cls: 'ib', aria: 'Rotor down', data: { b: 0 }, snd: 'none' }), h('small', '×' + 6 ** (s.rot.length - 1 - i))))),
        this.legend(), btn('Show it', () => this.send([K.OP.SEND, 0, 0]), { id: 'send', cls: 'primary', icon: 'check', snd: 'none' })];
    }
    if (mine && s.sung && r.k === 'echo') {
      if (!this.echoBox?.isConnected) { this.echoHead = h('div.ehead'); this.echoBox = h('div.talk.k-echo', this.echoHead, this.keyboard()); this.g.el.ctl.replaceChildren(this.echoBox); }
      this.echoBox.dataset.round = s.i; this.echoHead.replaceChildren(...body); this.paintKeys();
    } else this.ctl(h('div.talk.k-' + r.k, { data: { round: s.i } }, body));
    if (this.tipSel) this.markTip();
  }
  legend() { return h('div.legend', DIGITS.map((c, i) => h('span', h('b', c), String(i)))); }
}
