// Flying Wedge: a shared checkpoint. Runs on the hub when live, locally otherwise.
import { $, h, fill, show, mode, layout } from './ui.js';
import * as N from '../core/net.js';
import { CATS, MARKS, respond, weight } from '../core/vk.js';
import { T } from '../core/tuning.js';
import { asked } from '../core/voice.js';
import { chartOf, drawChart, perform, needles, frameSubject, dockTop, refill } from './interview.js';

export const CALLS = ['Looks human', 'Looks made', 'Try a decoy', 'Ask about animals', 'Too early to say', 'Agreed'];

export class Wedge {
  constructor(app) { this.app = app; this.g = [0, 0]; this.gv = [0, 0]; this.on = false; }

  async start() {
    this.on = true; this.ready = false; this.actor = null; this.peek = null; this.reading = false; this.hold = null; this.total = 0; this.rounds = 0; this.right = 0; this.src = null; this.w = null; this.r = -1; this.t = 0;
    this.local = N.initial((Math.random() * 2 ** 31) >>> 0); this.clock = 1000; N.presence(this.local, [{ seatId: 1, online: true }], this.clock);
    this.st = { ...N.blankState(), a: N.ACT.WEDGE };
    this.app.voices.open('wedge'); this.app.voices.room = 'open';
    await this.app.loading(this.app.stage.load('checkpoint', { cut: true }));
    if (!this.on) return;
    this.app.stage.frame('wide', { cut: true }); this.app.stage.fadeIn(0.5);
    this.app.sound.score('probe'); this.app.sound.bed('city');
    Object.assign($('vk').dataset, { live: '1', sel: '', wait: '1', armed: '', phase: 'ask' }); $('vk-qs').scrollLeft = 0; $('vk-pat').textContent = N.W.budget; $('vk-heatl').textContent = 'Time'; show('vk'); mode('vk');
    $('v-human').querySelector('small').textContent = 'Vote'; $('v-android').querySelector('small').textContent = 'Vote';
    for (const [v, n] of [['human', 1], ['android', 2]]) $(`v-${v}`).onclick = () => this.vote(n);
    fill($('vk-tactics'), CALLS.slice(0, 4).map((c, i) => h('button', { onclick: () => this.shout(i) }, c)));
    for (const id of ['vk-q', 'vk-a', 'vk-tell', 'vk-read', 'vk-need']) $(id).textContent = '';
    fill($('vk-qs')); fill($('vk-log')); fill($('vk-peers')); show('vk-dodge', false);
    $('vk-name').textContent = 'Next traveller…'; $('vk-file').textContent = ''; $('vk-kicker').textContent = 'Flying Wedge';
    this.app.hint('Hunters share one suspect and six questions. Anyone may ask. Everyone marks and votes for themselves.', 8);
    this.ready = true; const L = this.app.link; this.wait = L.want && !L.live && !L.unavailable ? (this.app.fast ? 15 : 2.5) : 0;
  }
  stop() { this.on = this.ready = false; this.actor = null; this.app.voices.stop(); show('vk', false); $('vk').dataset.live = ''; this.app.stage.setBeam(null); this.app.hint(''); const L = this.app.link.state; Object.assign(L, N.blankState()); }

  get live() { return this.src === 'live'; }
  get seat() { return this.live ? this.app.link.seat : 1; }
  now() { return this.live ? this.app.link.now() : this.clock; }
  name(seat) { return seat === this.seat ? 'You' : seat === 0 ? 'Insp. Okafor' : this.app.link.peers.get(seat)?.name || 'Hunter'; }

  send() {
    if (this.live) { Object.assign(this.app.link.state, this.st); this.app.link.flush(true); }
    else { N.reduce(this.local, { ...this.st }, null, { seatId: 1, now: this.clock }); this.sync(JSON.parse(JSON.stringify(this.local))); }
  }
  use(src) { this.src = src; this.r = -1; this.w = null; Object.assign(this.st, { r: 0, q: 0, m: '', v: 0 }); this.send(); }
  onWorld(w) { if (this.on && this.ready && this.live) this.sync(w); }

  shout(i) { this.app.sound.play('click'); if (this.live) this.app.link.emit(i); this.app.toast(`<b>You:</b> ${CALLS[i]}`); }
  heard(k, seat) { if (this.on && CALLS[k]) { const t = this.app.toast(''); if (t) t.append(h('b', {}, this.name(seat) + ': '), CALLS[k]); this.app.sound.play('tick'); } }

  sync(w) {
    if (!w.ph) return;
    const prev = this.w; this.w = w;
    if (w.r !== this.r) { this.r = w.r; this.begin(w); }
    if (this.st.q && (w.qs.some(q => q[0] === this.st.q - 1) || w.qs.length > this.askedN)) { this.st.q = 0; if (this.live) Object.assign(this.app.link.state, this.st); }
    while (this.seen < w.qs.length) {
      const [qi, seat] = w.qs[this.seen++], q = this.subj.questions[qi], r = respond(this.subj, q);
      const e = { qi, q, r, ch: chartOf(r), seat }; this.log.push(e);
      // join mid-round without replaying stale readings
      if (this.seen === w.qs.length && w.ph === 1 && this.now() < w.nx) this.play(e, Math.max(0, (this.now() - (w.nx - N.gapFor(q))) / 1000));
    }
    if (w.ph === 2 && (prev?.ph !== 2 || prev.r !== w.r)) this.reveal(w);
    this.draw();
  }
  async begin(w) {
    this.subj = N.caseFor(w); this.log = []; this.seen = 0; this.cur = null; this.sel = -1; this.revealed = false;
    Object.assign(this.st, { r: w.r, q: 0, m: '', v: 0 });
    if (this.live) Object.assign(this.app.link.state, this.st);
    $('vk-kicker').textContent = `Flying Wedge · case ${w.r}`; $('vk-name').textContent = this.subj.name; $('vk-file').textContent = this.subj.file;
    $('vk-q').textContent = ''; $('vk-a').textContent = this.subj.opener; $('vk-tell').textContent = ''; $('vk-read').textContent = '';
    const st = this.app.stage, r = w.r; this.actor = null; if (this.app.voices.wanted) this.app.voices.fetch('w_' + this.subj.voice); this.app.voices.use = ['wedge', 'w_' + this.subj.voice]; st.setBeam(null); st.remove('subj');
    const a = await st.add('subj', { who: this.subj.actor, at: 'a', look: this.subj.look });
    if (!a || r !== this.r || !this.on) return;
    this.actor = a; a.follow = 0.85;
    (this.app.voices.wanted ? this.app.voices.fetch('w_' + this.subj.voice) : Promise.resolve()).then(() => { if (this.actor === a && !this.log.length && this.on) a.say(this.subj.opener, 0, this.app.voices.say(this.subj.voice, this.subj.opener)); });
    const f = a.faceWorld();
    const m = st.models.get('vk') || await st.prop('vk', { id: 'vk', at: [f.x - 0.3, 0.76, f.z + 0.75], yaw: Math.PI + 0.3, scale: 0.8 });
    if (m && this.actor === a) { m.noBlob = true; st.setBeam('subj', f.clone().fromArray(m.m.beam).applyMatrix4(m.root.matrixWorld)); }
    this.frameIt(true);
  }
  frameIt(cut) { if (this.actor) this.dock = frameSubject(this.app.stage, 'subj', 'close', cut); }
  play(e, late = 0) {
    this.cur = e; this.sel = this.log.indexOf(e); this.spoke = this.felt = false; this.reading = true;
    // The shared gap leaves room for the spoken question. The trace starts once it has been asked.
    this.hold = late < 1.5 ? this.app.voices.say('deckard', asked(e.q)) : null;
    this.t = (this.hold ? 0 : Math.min(late, 3)) - 0.3; this.actor?.say(null);
    $('vk-q').textContent = `${e.seat === this.seat ? '' : this.name(e.seat) + ': '}${e.q.text}`; $('vk-a').textContent = ''; $('vk-read').textContent = '';
    this.app.sound.play('ask'); this.actor?.emote('neutral');
  }
  markOf(i) { return N.MARK_IDS[+(this.st.m[i] || 0)]; }
  get lean() { return this.log.reduce((a, e, i) => a + (this.markOf(i) ? weight(e.q.cat, this.markOf(i), e.q) : 0), 0); }

  ask(qi) { if (!this.canAsk()) { this.app.sound.play('deny'); return; } this.st.q = qi + 1; this.askedAt = this.now(); this.askedN = this.w.qs.length; this.send(); this.draw(); }
  canAsk() { const w = this.w; return w && w.ph === 1 && !this.st.v && !this.st.q && w.qs.length < N.W.budget && this.now() >= w.nx; }
  mark(m) {
    if (this.sel < 0 || this.st.v || this.w.ph !== 1) return;
    const a = this.st.m.padEnd(this.log.length, '0').split(''); a[this.sel] = N.MARK_IDS.indexOf(m); this.st.m = a.join('');
    this.app.sound.play('mark'); if ($('vk-back')?.offsetParent) this.peek = null; this.send(); this.draw();
  }
  vote(v) { if (!this.w || this.w.ph !== 1 || this.st.v || this.w.qs.length < N.W.minQ) return; this.st.v = v; this.st.q = 0; this.app.sound.play('stamp'); this.send(); this.draw(); }

  reveal(w) {
    this.revealed = true; this.reading = false; this.hold = null; this.spoke = true; this.app.voices.stop();
    const me = w.p.find(p => p[0] === this.seat), truth = w.t === 1 ? 'human' : 'android';
    if (me && me[3]) { this.rounds++; this.total += me[5]; if (me[3] === w.t) this.right++; this.app.wedgeResult(me[5], me[3] === w.t, this.total); }
    const ok = me && me[3] === w.t;
    $('vk-q').textContent = !me?.[3] ? 'No verdict from you.' : ok ? `Correct. +${me[5]}` : 'Wrong call.';
    $('vk-a').textContent = `${this.subj.name} was ${truth === 'human' ? 'human' : 'an android'}.`;
    this.app.sound.play(ok ? 'right' : 'wrong');
    if (this.actor) { this.actor.face.blush = 0; this.actor.emote(truth === 'human' ? 'warm' : 'cold'); if (truth === 'android') { const a = this.actor; this.app.stage.tween(2.5, u => { a.u.uFx.value.y = Math.sin(u * Math.PI) * 0.85; }); } }
  }

  draw() {
    const w = this.w; if (!w || !this.subj) return;
    const asking = w.ph === 1, can = this.canAsk(); this.couldAsk = can;
    const reading = asking && this.reading && !this.markOf(this.sel) && !this.st.v;
    const ph = reading ? 'read' : 'ask', sel = this.cur && this.peek === this.cur ? '1' : ''; $('vk').dataset.phase = ph; $('vk').dataset.sel = sel;
    $('vk-pat').textContent = N.W.budget - w.qs.length;
    refill($('vk-qs'), this.subj.questions.map((q, i) => w.qs.some(x => x[0] === i) ? null : h('button', { class: 'q', 'data-q': q.id, disabled: !can, title: `${q.text}\n\n${CATS[q.cat].hint}`, onclick: () => this.ask(i) },
      h('i', { class: `ic c-${q.cat}` }, CATS[q.cat].icon), h('span', {}, q.label, h('small', { class: `c-${q.cat}` }, CATS[q.cat].name)))));
    $('vk-lean').style.left = `${50 + Math.max(-1, Math.min(1, this.lean / 4)) * 48}%`;
    refill($('vk-log'), this.log.map((e, i) => {
      const m = this.markOf(i), wt = m ? weight(e.q.cat, m, e.q) : 0;
      const label = this.revealed ? `${m === e.r.kind ? '✓' : '✗'} ${MARKS[e.r.kind].name}` : m ? `${MARKS[m].icon} ${MARKS[m].name}` : 'Mark…';
      return h('li', {}, h('button', { class: i === this.sel ? 'sel' : '', onclick: () => { this.sel = i; this.cur = e; this.t = 99; this.hold = null; this.spoke = this.felt = true; this.reading = !this.markOf(i); this.peek = e; $('vk-q').textContent = e.q.text; $('vk-a').textContent = e.q.answer; this.draw(); } },
        h('span', {}, h('i', { class: `c-${e.q.cat}`, style: 'font-style:normal' }, CATS[e.q.cat].icon + ' '), e.q.label), h('em', { class: this.revealed ? (m === e.r.kind ? 'w-h' : 'w-a') : wt > 0 ? 'w-h' : wt < 0 ? 'w-a' : 'w-n' }, label)));
    }));
    fill($('vk-peers'), w.p.slice().sort((a, b) => b[1] - a[1]).slice(0, 5).map(p => h('div', { class: p[0] === this.seat ? 'me' : '' }, h('span', {}, this.name(p[0])),
      h('span', {}, `${w.ph === 2 ? (p[3] ? `${p[3] === 1 ? 'H' : 'A'} +${p[5]} · ` : '– · ') : p[3] ? 'voted · ' : ''}${p[1]}`))));
    const canVote = asking && !this.st.v && w.qs.length >= N.W.minQ;
    $('v-human').disabled = $('v-android').disabled = !canVote; $('vk').dataset.wait = !canVote && !this.st.v ? '1' : '';
    $('v-human').classList.toggle('arm', this.st.v === 1); $('v-android').classList.toggle('arm', this.st.v === 2);
    $('vk-need').textContent = !asking ? 'Next traveller approaching.' : this.st.v ? 'Vote sealed. Waiting for the others.' : w.qs.length < N.W.minQ ? `${N.W.minQ - w.qs.length} more before voting.` : '';
    const mk = asking && !this.st.v && this.sel >= 0 && this.t >= 1.2; this.couldMark = mk;
    fill($('vk-marks'), h('div', { class: 'lbl' }, 'Your reading'), Object.entries(MARKS).map(([id, m]) => h('button', { 'data-m': id, disabled: !mk, 'aria-pressed': String(this.markOf(this.sel) === id), onclick: () => this.mark(id) }, h('span', {}, m.icon), m.name)),
      sel && !reading ? h('button', { id: 'vk-back', onclick: () => { this.peek = null; this.draw(); } }, 'Done') : null);
    if (layout() !== 'wide' && this.actor && dockTop() !== this.dock) this.frameIt();
  }
  key(code) {
    const n = /^Digit([1-9])$/.exec(code)?.[1];
    if (n && this.couldMark && !this.markOf(this.sel) && n <= 3) return this.mark(N.MARK_IDS[n]);
    if (n) return $('vk-qs').children[n - 1]?.click();
    if (code === 'KeyH') this.vote(1); if (code === 'KeyR') this.vote(2);
  }
  update(dt) {
    if (!this.on || !this.ready || !this.app.stage.plate) return;
    const L = this.app.link;
    if (this.wait > 0) { this.wait -= dt; if (!L.live && !L.unavailable && this.wait > 0) return; this.wait = 0; }
    const want = L.live ? 'live' : 'local';
    if (want !== this.src) this.use(want);
    if (!this.live) { this.clock += dt * 1000 * (this.app.fast ? 6 : 1); if (N.tick(this.local, this.clock)) this.sync(JSON.parse(JSON.stringify(this.local))); }
    const w = this.w; if (!w) return;
    if (this.st.q && this.now() - this.askedAt > N.W.earlyMs + 1000) { this.st.q = 0; this.send(); }
    const left = Math.max(0, (w.end - this.now()) / 1000);
    $('vk-heat').style.width = `${Math.min(100, left / (w.ph === 1 ? N.W.roundMs : N.W.revealMs) * 100000)}%`; $('vk-heatv').textContent = `${Math.ceil(left)}s`;
    let a = 0.1, b = 0.08;
    if (this.cur) {
      const e = this.cur;
      if (this.hold?.done()) this.hold = null;
      if (!this.hold) this.t += dt * (this.app.fast && !this.live ? 6 : 1);
      if (!this.felt && this.t >= e.r.onset) { this.felt = true; if (e.r.kind !== 'flat') { this.app.sound.play('beat', 0.5 + e.r.amp); this.actor?.react('flinch', e.r.amp * 1.4); } }
      if (!this.spoke && this.t > 0.6) { this.spoke = true; $('vk-a').textContent = e.q.answer; this.hold = null; const v = this.t < 3 ? this.app.voices.say(this.subj.voice, e.q.answer) : null; this.actor?.say(e.q.answer, 0, v); this.actor?.emote(e.q.expr, 0.8); }
      if (this.t < T.vkWindowSec) { perform(this.actor, e.r, this.t, e.ch.s); [a, b] = e.ch.s[Math.max(0, Math.min(e.ch.s.length - 1, Math.floor((this.t + T.vkLeadSec) * T.vkSampleHz)))]; }
      else if (this.actor) this.actor.face.blush = 0;
      if (this.reading && this.t > 9 && !this.app.voices.speaking) { this.reading = false; this.draw(); }
      if ((this.app.prefs.assist || this.revealed) && this.t > 2) $('vk-read').textContent = e.r.kind === 'flat' ? 'no significant rise' : `onset ${e.r.onset.toFixed(2)}s`;
      drawChart($('vk-chart'), e.ch, this.t + T.vkLeadSec, { guide: this.app.prefs.assist });
    } else drawChart($('vk-chart'), null, 0, { idle: performance.now() / 1000 });
    if (this.canAsk() !== this.couldAsk || (w.ph === 1 && !this.st.v && this.sel >= 0 && this.t >= 1.2) !== this.couldMark) this.draw();
    needles(this, a, b, 0, 0, dt);
    if (this.app.auto && w.ph === 1 && !this.st.v) {
      const i = this.log.findIndex((_, k) => !this.markOf(k));
      if (i >= 0) { if (this.t > 2.5 || i !== this.sel) { this.sel = i; this.mark(this.log[i].r.kind); } }
      else if (this.log.length >= (this.app.fast ? 3 : 4)) this.vote(this.lean < 0 ? 2 : 1);
      else if (this.canAsk() && !this.app.voices.speaking) { const pref = ['animal', 'bait', 'animal', 'trap', 'probe'][this.log.length]; let qi = this.subj.questions.findIndex((q, k) => q.cat === pref && !w.qs.some(x => x[0] === k)); if (qi < 0) qi = this.subj.questions.findIndex((q, k) => !w.qs.some(x => x[0] === k)); this.ask(qi); }
    }
  }
}
