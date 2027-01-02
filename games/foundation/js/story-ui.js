// Presents the Chronicle: pages, details, choices and tasks.
import { $, el, text, show, bar, fmt, stat, retrigger, data } from './dom.js';
import { T, FEEL } from '../core/tuning.js';
import { SECTORS, BY_ID } from '../core/galaxy.js';
import { ACTS, STAT_NAMES } from '../core/sim.js';
import { Chronicle, bookmark } from '../core/chronicle.js';
import { EPILOGUE, VERDICTS, blurb, beatItems, detailItems, taskLine } from '../core/cues.js';
import { clips, packOf } from './voice.js';
import { PIECES } from '../core/pieces.js';
import { TrialUI } from './trial-ui.js';

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];
export const roman = n => ROMAN[n];
// How much of each set's reverberation the cast carries.
const ROOM = { hall: 1.6, court: 1.3, vault: 1.5, palace: 1.1, council: 0.9, foundry: 1.4, reactor: 1.4, tower: 0.5, ruins: 0.6, office: 0.5, study: 0.4, bridge: 0.5 };
const VERDICT = [['A misstep', '#ff7a7a', 'poor'], ['A fair course', '#e8c060', 'fair'], ['As history records', '#7fe0b0', 'good']];

export class StoryUI {
  constructor(app, book) {
    this.app = app; this.book = book; this.c = new Chronicle(book); this.cardT = 0;
    $('next').onclick = () => this.next();
    $('taskdo').onclick = () => this.taskDo();
    $('taskhint').onclick = () => this.hint(true);
    $('taskskip').onclick = () => { app.sfx('back'); this.c.skip(); app.checkpoint(); this.leaveTask(); };
    $('taskback').onclick = () => { app.sfx('back'); this.leaveTask(); };
    $('smap').onclick = () => { app.sfx('swoosh'); app.view === 'map' ? this.leaveTask() : this.enter('map'); };
    $('srad').onclick = () => { app.sfx('swoosh'); app.view === 'radiant' ? this.leaveTask() : this.enter('radiant'); };
    $('dnext').onclick = () => { app.sfx('page'); if (this.c.lastOfPart) app.playPart(this.c.part.n + 1); else this.start(this.c.ch.i + 1); };
    $('dagain').onclick = () => { app.sfx('page'); this.start(this.c.ch.i); };
    $('dquit').onclick = () => { app.sfx('back'); app.toTitle(); };
    $('dgal').onclick = () => { app.sfx('warp'); app.fromChronicle(this.c, $('dgal')); };
    $('page').addEventListener('click', () => { if (this.cardT > 0) this.endCard(); });
    this.trial = new TrialUI(this);
    this.autoT = 0; this.items = {}; this.nodes = {}; this.script = [];
    $('fold').onclick = () => { app.sfx('ui'); this.fold(!$('page').classList.contains('folded')); };
    $('vreplay').onclick = () => { app.sfx('ui'); this.touched = false; this.say(this.script, 0.05); };
    $('vauto').onclick = () => { app.sfx('ui'); app.setPref('auto', !app.prefs.auto); if (app.prefs.auto && !this.voice?.busy) this.arm(); else this.disarm(); };
    $('vmute').onclick = () => { app.sfx('ui'); app.setPref('voice', app.prefs.voice > 0 ? 0 : 1); if (app.prefs.voice > 0) this.say(this.script, 0.05); };
    $('pagebody').addEventListener('wheel', () => { this.touched = true; this.disarm(); }, { passive: true });
    $('pagebody').addEventListener('touchmove', () => { this.touched = true; this.disarm(); }, { passive: true });
    $('pagebody').addEventListener('scroll', () => this.more(), { passive: true });
    // Never move the text under a finger or pointer that is about to press.
    const body = $('pagebody');
    body.addEventListener('pointerdown', () => { this.down = true; });
    body.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && e.target.closest?.('button')) this.aim = performance.now(); });
    for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { if (this.down) { this.down = false; this.aim = performance.now(); } }, true);
  }

  // On upright screens the text can be folded away to look at the scene.
  fold(on) {
    $('page').classList.toggle('folded', on); $('fold').setAttribute('aria-expanded', String(!on));
    $('fold').setAttribute('aria-label', on ? 'Show the text' : 'Fold the text away');
    if (on) this.disarm();
    this.app.recaption?.();
  }
  get folded() { return this.app.lay.lay === 'tall' && $('page').classList.contains('folded'); }

  // ---- the spoken cast
  get voice() { return this.app.voice; }
  voiceUi() {
    const on = !!this.voice?.enabled, p = this.app.prefs;
    show('vctl', !!this.voice);
    show('vreplay', on); show('vauto', on);
    $('vauto').setAttribute('aria-pressed', String(!!p.auto));
    $('vmute').setAttribute('aria-pressed', String(p.voice > 0 && !p.muted));
    $('vmute').setAttribute('aria-label', p.voice > 0 ? 'Turn voices off' : 'Turn voices on');
    if (!on) { this.voice?.stop(); this.disarm(); this.mark(null); }
  }
  cues(k, gap) {
    const it = this.items[k], c = this.c, st = c.stage;
    const list = clips(packOf(c.ch.i), `${c.b}.${k}`);
    list.forEach((q, i) => {
      q.k = k; q.t = it?.segs[i]?.t || (k === 'done' && c.task ? this.taskResult(c.task) : '');
      if (q.who !== 'N') {
        q.room = (ROOM[st.plate] || 0.3) * (q.who === 'Seldon' && st.plate === 'vault' ? 1.8 : 1);
        q.pan = (([...q.name].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 7) - 3) * 0.07;
      }
    });
    if (list[0] && gap) list[0].gap = gap;
    return list;
  }
  // Fill an element with the text of one item, each spoken piece in its own span.
  fill(node, k, fallback) {
    const it = this.items[k];
    if (!it) { node.textContent = fallback; return node; }
    const list = clips(packOf(this.c.ch.i), `${this.c.b}.${k}`), parts = [];
    let at = 0;
    this.nodes[k] = it.segs.map((s, i) => {
      if (s.a > at) parts.push(it.src.slice(at, s.a));
      const q = list[i], sp = el('span.seg' + (s.q && !it.who ? '.q' : ''), { title: q && s.q && !it.who ? q.name : null }, it.src.slice(s.a, s.b));
      parts.push(sp); at = s.b; return sp;
    });
    if (at < it.src.length) parts.push(it.src.slice(at));
    node.replaceChildren(...parts);
    return node;
  }
  say(list, delay = T.voiceLeadSec) {
    this.disarm(); this.script = list; this.owed = null;
    const ok = this.voice?.play(list, { delay, tag: 'page', done: heard => { this.mark(null); if (heard) { this.reveal(); this.arm(); } } });
    this.mark(null, ok ? list : null);
  }
  get aiming() { return this.down || performance.now() - (this.aim ?? -1e9) < T.pressGuardMs; }
  more() { const b = $('pagebody'); b.classList.toggle('more', b.scrollHeight - b.scrollTop - b.clientHeight > 12); }
  // Bring the choices into view once the page has been read.
  reveal() {
    const box = $('choices'), body = $('pagebody');
    if (this.c.ready || this.held || this.touched || this.aiming || !box.children.length) return;
    const over = box.getBoundingClientRect().bottom - body.getBoundingClientRect().bottom;
    if (over > 0) body.scrollBy({ top: over + 4, behavior: this.app.prefs.motion ? 'smooth' : 'auto' });
  }
  // Light the piece being spoken and hold later ones back a little.
  mark(clip, ahead) {
    for (const k in this.nodes) for (const n of this.nodes[k]) n.classList.remove('on', 'ahead');
    for (const p of $('lines').children) p.classList.remove('on');
    const rest = ahead || (clip ? this.voice.queue : []);
    for (const q of rest) this.nodes[q.k]?.[q.i]?.classList.add('ahead');
    const n = clip && this.nodes[clip.k]?.[clip.i];
    if (n) {
      n.classList.add('on'); n.closest('#lines p')?.classList.add('on');
      const body = $('pagebody'), r = n.getBoundingClientRect(), b = body.getBoundingClientRect();
      if (r.height && !this.aiming && !(this.touched && clip.k[0] !== 'd') && (r.bottom > b.bottom || r.top < b.top)) body.scrollBy({ top: r.top - b.top - 8, behavior: this.app.prefs.motion ? 'smooth' : 'auto' });
    }
    const who = clip && clip.who !== 'N' ? clip.name : '';
    text('vwho', clip ? who || 'Narrator' : '');
    $('vctl').classList.toggle('live', !!clip);
  }
  arm() {
    const c = this.c;
    if (!this.app.prefs.auto || !c.ready || c.over || this.app.view !== 'scene' || this.open >= 0 || this.held) return;
    this.autoMax = this.autoT = c.chosen || c.task ? T.voiceAutoAfterSec : T.voiceAutoSec;
    $('next').classList.add('auto');
  }
  disarm() { this.autoT = 0; $('next').classList.remove('auto'); $('next').style.removeProperty('--v'); }
  get active() { return this.on; }

  // o.journal: the saved journal of this part. o.resume: return to where it left off.
  start(i, beat = 0, o = {}) {
    const prev = this.on ? this.c.part : null;
    if (!this.on) this.c.forget();
    this.trial.close();
    this.on = true; this.inTask = false; this.owed = null;
    const part = this.book.chapters[i]?.part || 1;
    let back = false;
    if (o.journal && (o.resume || this.c.part?.n !== part)) back = this.c.resume(part, o.journal) && !!o.resume;
    if (back && this.c.over && !this.c.lastOfPart) { i = this.c.ch.i + 1; beat = 0; back = false; }
    if (!back) this.c.start(i, beat);
    const P = this.c.part, ch = this.c.ch;
    text('spart', `Part ${ROMAN[P.n]} · ${P.title}`); text('schap', `${ch.n}. ${ch.title}`);
    this.meters = P.meters.map((n, k) => { const s = stat(n, ['#e6c27e', '#6fdcff', '#c8b8ff'][k]); s.row.className = 'meter'; s.row.append(s.row.children[1]); return s; });
    $('meters').replaceChildren(...this.meters.map(m => m.row));
    show('done', false); show('task', false); show('page', true);
    this.app.oracle.clear(); this.app.stage.gal.setRoute(null);
    if (back && this.c.over) {
      this.cardT = 0; show('card', false); $('page').classList.remove('wait'); this.voiceUi();
      this.voice?.enabled && this.voice.load('common');
      this.render(true); this.finish(true); return;
    }
    const intro = prev !== P && this.c.b === 0 && !back;
    text('cardk', intro ? `Part ${ROMAN[P.n]} · ${this.c.date}` : back ? `Welcome back · ${this.c.date}` : `${this.c.date} · Chapter ${ch.n}`);
    text('cardt', intro ? P.title : ch.title); text('cardb', intro ? `${blurb(P)}` : back ? `Chapter ${ch.n} · page ${this.c.b + 1} of ${ch.beats.length}` : '');
    this.cardT = this.app.quick ? 0.01 : intro ? T.cardSec * 1.4 : back ? T.cardSec * 0.5 : T.cardSec * 0.6;
    show('card', true); $('card').classList.remove('out'); $('page').classList.add('wait');
    this.app.sfx(intro ? 'radiant' : 'swoosh', 0.7);
    this.voiceUi();
    const V = this.voice;
    if (V?.enabled) {
      V.load(packOf(ch.i)); V.load('common');
      const list = intro ? clips('common', 'intro' + P.n) : back ? [] : clips(packOf(ch.i), 'title');
      if (!this.app.quick && V.play(list, { delay: 0.5, tag: 'card', done: () => { if (this.cardT > 0.5) this.cardT = 0.5; } })) this.cardT = T.voiceCardMaxSec;
    }
    this.render(back);
  }
  stop() { this.trial.close(); this.inTask = false; this.owed = null; this.on = false; this.cardT = 0; this.voice?.stop(); this.disarm(); show('card', false); show('task', false); show('done', false); this.app.stage.gal.setRoute(null); }
  endCard() {
    this.cardT = 0; $('card').classList.add('out'); $('page').classList.remove('wait'); this.cardOut = 0.8;
    // Returning to a settled page: leave it for the reader, who may ask to hear it again.
    if (this.back && this.c.ready && (this.c.chosen || this.c.task)) { this.back = false; this.held = true; this.voice?.stop(); this.mark(null); $('outcome').scrollIntoView?.({ block: 'nearest' }); return; }
    this.back = false; this.say(this.script);
  }

  render(back = false) {
    const c = this.c, b = c.beat, app = this.app;
    this.back = back; this.owed = null; this.touched = false; this.fold(false);
    app.backdrop(c.scene);
    text('pageno', `${c.date} · ${SECTORS[BY_ID[c.ch.at]].name} · p. ${b.page}`);
    bar($('pagebar'), (c.b + 1) / c.ch.beats.length);
    $('page').classList.toggle('crisis', b.crisis);
    const step = app.prefs.text === 'instant' || app.quick ? 0 : 60 / T.typeCharsPerSec;
    let d = 0;
    this.items = Object.fromEntries([...beatItems(b), ...detailItems(b)].map(i => [i.k, i])); this.nodes = {}; $('outcome').replaceChildren(); $('detaild').replaceChildren(); this.held = false; this.solvedNow = false;
    $('lines').replaceChildren(...b.lines.map((l, i) => {
      const body = this.fill(el('span'), 'l' + i, l.t);
      const p = l.who ? el('p.say', el('b', l.who), body) : el('p', body);
      p.style.animationDelay = d + 's'; d += step * 0.5;
      p.onclick = () => { if (this.voice?.enabled) { this.touched = false; this.say(this.page(i), 0.05); } };
      return p;
    }));
    $('details').replaceChildren(...b.details.map((x, i) => el(c.seen.has(i) ? 'button.seen' : 'button', { 'aria-pressed': 'false', onclick: () => this.look(i) }, x.t)));
    show('detail', false); this.open = -1;
    this.controls(); this.sync();
    $('pagebody').scrollTop = 0;
    app.checkpoint();
    if (this.cardT > 0) { this.script = this.page(0); this.disarm(); } else this.say(this.page(0));
  }
  // What is read on this page from line i on.
  page(i) {
    const c = this.c, b = c.beat, list = b.lines.flatMap((_, k) => k >= i ? this.cues('l' + k) : []);
    if (c.chosen && c.task?.after) list.push(...this.reply(), ...(c.due ? this.cues('t', T.voiceAskGapSec) : []));
    else if (c.due) list.push(...this.cues('t', T.voiceAskGapSec));
    else if (c.chosen) list.push(...this.reply());
    else if (b.ask) list.push(...this.cues('a', T.voiceAskGapSec));
    return list;
  }
  reply() { const i = this.c.beat.choices.indexOf(this.c.chosen); return [...this.cues('c' + i), ...this.cues('r' + i)]; }
  sync() {
    const c = this.c, s = $('story');
    this.meters.forEach((m, i) => { const v = c.run.m[i]; if (m.v !== undefined && m.v !== v) retrigger(m.row, 'bump'); m.v = v; m.set(v / T.meterMax, v); });
    data(s, 'ch', c.ch.i); data(s, 'beat', c.b); data(s, 'page', c.beat.page); data(s, 'ready', c.ready ? 1 : 0); data(s, 'task', c.task ? (c.task.done ? 'done' : c.due ? c.task.kind : '') : ''); data(s, 'over', c.over ? 1 : 0); data(s, 'pts', c.run.pts); data(s, 'm', c.run.m.join(',')); data(s, 'sig', c.journal());
  }
  look(i) {
    const c = this.c, x = c.beat.details[i]; if (!x) return;
    const fresh = c.look(i);
    this.open = this.open === i ? -1 : i;
    [...$('details').children].forEach((b, k) => { b.setAttribute('aria-pressed', String(k === this.open)); b.classList.toggle('seen', c.seen.has(k)); });
    show('detail', this.open >= 0);
    this.held = true; this.disarm();
    for (const k in this.nodes) if (/^d\d/.test(k)) delete this.nodes[k];
    $('detaild').replaceChildren();
    if (this.open >= 0) { text('detailt', x.t); this.fill($('detaild'), 'd' + i, x.d); }
    this.app.sfx(fresh ? 'detail' : 'ui');
    if (this.voice?.enabled) {
      const V = this.voice, list = this.open >= 0 ? this.cues('d' + i) : [];
      // A page cut short by a detail picks up again afterwards.
      if (list.length && V.busy && V.tag !== 'detail') {
        const now = V.cur?.clip, from = now ? this.script.findIndex(q => q.key === now.key && q.i === now.i) : this.script.length - V.queue.length;
        this.owed = from >= 0 ? this.script.slice(from) : null;
      }
      const after = () => {
        this.mark(null);
        const rest = this.owed; this.owed = null;
        if (rest?.length && this.app.view === 'scene') V.play(rest, { delay: T.voiceAskGapSec, tag: 'page', done: () => this.mark(null) });
      };
      if (list.length) { V.play(list, { delay: 0.2, tag: 'detail', done: after }); this.mark(null, list); }
      else if (V.tag === 'detail') { V.stop(); after(); }
    }
    if (this.open >= 0) {
      const body = $('pagebody'), r = $('detail').getBoundingClientRect(), b = body.getBoundingClientRect(), over = Math.min(r.bottom - b.bottom + 8, r.top - b.top - 52);
      if (over > 0) body.scrollBy({ top: over, behavior: this.app.prefs.motion ? 'smooth' : 'auto' });
    }
    if (fresh) { this.app.found(1); this.sync(); this.app.checkpoint(); }
  }
  controls() {
    const c = this.c, b = c.beat, t = c.task, box = $('choices'), out = $('outcome');
    box.replaceChildren(); $('taskgo')?.remove(); show(out, false); out.replaceChildren(); text('fxline', '');
    // A task that follows a choice is asked beneath its outcome.
    const late = !!(t?.after && c.due);
    if (late) out.after($('ask'), box); else box.after(out);
    $('page').classList.toggle('late', late);
    for (const k in this.nodes) if (k[0] !== 'l' && !(k[0] === 'd' && k !== 'done')) delete this.nodes[k];
    const verdict = (q, head, ...body) => { out.style.setProperty('--c', q < 0 ? '#888' : VERDICT[q][1]); out.replaceChildren(el('span.lbl', head), ...body.map(x => el('p', x))); show(out, true); };
    const opener = () => {
      const go = el('button.go', { id: 'taskgo', onclick: () => this.enter(t.view) }, t.kind === 'play' ? PIECES[t.piece].go : t.view === 'map' ? 'Open the Galaxy map' : 'Open the projection');
      // On small screens the way onward stays in reach beside the voice controls.
      if (this.app.lay.compact) { go.classList.add('primary'); $('next').before(go); } else box.append(go);
    };
    const graded = () => t.q < 0 ? 'Passed over' : t.kind === 'guess' ? ['Wide of the mark', 'Close', 'Exact'][t.q] : t.kind === 'play' ? ['Hard won', 'Well played', 'Masterfully done'][t.q] : 'Accomplished';
    if (c.due && !t.after) {
      this.fill($('ask'), 't', t.text);
      if (t.kind === 'guess') {
        const o = el('output', t.value.toFixed(1) + '%');
        const r = el('input', { type: 'range', id: 'guess', min: t.lo, max: t.hi, step: 0.1, value: t.value, 'aria-label': 'Your estimate', oninput: () => { t.value = +r.value; o.textContent = t.value.toFixed(1) + '%'; }, onchange: () => { this.sync(); this.app.checkpoint(); } });
        box.append(el('div.guess', o, r, el('button.primary', { id: 'guessgo', onclick: () => { c.guess(t.value); this.app.sfx(VERDICT[t.q][2]); this.controls(); this.sync(); this.app.checkpoint(); this.say(this.cues('done')); } }, 'Commit')));
      } else opener();
    } else {
      if (c.chosen) text('ask', ''); else this.fill($('ask'), 'a', b.ask);
      if (c.chosen) {
        const ch = c.chosen, best = b.choices.find(x => x.q === 2);
        const body = [ch.r]; if (ch.q < 2 && best && this.app.prefs.reveal) body.push(`History records: ${best.t}`);
        verdict(ch.q, VERDICT[ch.q][0], ...body);
        const i = b.choices.indexOf(ch); this.fill(out.children[1], 'r' + i, ch.r);
        out.children[1].before(this.fill(el('p.chose'), 'c' + i, ch.t));
        if (t?.after) {
          if (t.done) { const o = el('div.after', { style: `--c:${t.q < 0 ? '#888' : VERDICT[t.q][1]}` }, el('span.lbl', graded()), el('p', this.taskResult(t))); out.append(o); }
          else { this.fill($('ask'), 't', t.text); opener(); }
        }
        $('fxline').replaceChildren(...Object.entries(ch.fx).flatMap(([k, v]) => { const mi = 'abc'.indexOf(k), n = mi >= 0 && k.length === 1 ? c.part.meters[mi] : STAT_NAMES[k]; const good = (v > 0) !== (k === 'chaos'); return [el('span.' + (good ? 'up' : 'down'), `${v > 0 ? '▲' : '▼'} ${n} ${Math.abs(v)}`), '  ']; }));
      } else {
        if (t?.done) verdict(t.q, graded(), this.taskResult(t));
        c.choices.forEach((ch, i) => box.append(el('button', { 'data-i': i, style: `animation-delay:${i * 0.06}s`, onclick: () => this.choose(i) }, el('kbd', i + 1), el('span', ch.t))));
      }
    }
    show('next', c.ready);
    requestAnimationFrame(() => this.more());
    text('next', c.b < c.ch.beats.length - 1 ? 'Continue' : 'End chapter');
  }
  taskResult(t) {
    if (t.kind === 'guess' && t.q >= 0) return `You reckoned ${t.value.toFixed(1)}%. Seldon's figure is ${t.target}%.`;
    return taskLine(t, SECTORS, ACTS);
  }
  choose(i) {
    const c = this.c; if (this.cardT > 0) this.endCard();
    const ch = c.choose(i); if (!ch) return;
    const app = this.app;
    app.sfx(VERDICT[ch.q][2]);
    if (c.beat.crisis) { app.stage.flash(0.25, ch.q === 2 ? 1 : 1, ch.q === 2 ? 0.85 : 0.3, ch.q === 2 ? 0.6 : 0.3); app.stage.shake(ch.q === 2 ? 0.3 : 0.6); app.sfx(ch.q === 2 ? 'triumph' : 'fall', 0.7); }
    else if (ch.q === 0) app.stage.shake(0.25);
    if (c.beat.page === 8) { app.stage.warp(1); app.sfx('warp'); }
    app.buzz(ch.q === 2 ? 1 : 2);
    this.controls(); this.sync(); app.checkpoint();
    $('outcome').scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
    this.held = false; this.touched = false;
    this.say(c.due ? [...this.reply(), ...this.cues('t', T.voiceAskGapSec)] : this.reply(), c.beat.crisis ? 1.2 : 0.45);
  }
  next() {
    if (this.cardT > 0) { this.endCard(); return; }
    const c = this.c, before = c.stage, r = c.next();
    if (!r) { this.app.refuse($('choices'), c.due ? 'Finish the task first.' : 'Make a choice first.'); return; }
    if (r === 'beat') {
      this.app.sfx('page'); this.render();
      const s = c.scene;
      if ((s.dark || 0) > (before.dark || 0) + 0.3 || (s.power ?? 1) < (before.power ?? 1) - 0.3) { this.app.sfx('power'); this.app.stage.shake(0.5); }
      if (c.beat.crisis) this.app.sfx('crisis', 0.7);
    } else this.finish();
  }
  finish(back = false) {
    const c = this.c, r = c.result, app = this.app;
    if (!back) app.chapterDone(r, c);
    this.sync(); this.disarm(); this.mark(null);
    if (!back) this.voice?.play(clips('common', r.part ? 'end' + c.part.n : 'grade' + r.grade), { delay: r.part ? 1.6 : 1, tag: 'done' });
    if (this.voice?.enabled && !r.end) this.voice.load(packOf(c.ch.i + 1));
    show('page', false); show('done', true);
    text('donek', r.end ? 'The Chronicle is complete' : r.part ? `Part ${ROMAN[c.part.n]} complete` : `Chapter ${c.ch.n} complete`);
    text('donet', r.part ? c.part.title : c.ch.title);
    $('stars').replaceChildren('◆'.repeat(r.grade), el('i', '◆'.repeat(3 - r.grade))); $('stars').setAttribute('aria-label', `${r.grade} of 3`);
    const total = c.ch.beats.reduce((a, b) => a + b.details.length, 0);
    text('donex', r.part ? EPILOGUE[c.part.n] : VERDICTS[r.grade]);
    $('donestats').replaceChildren(...[['Score', fmt(r.pts)], ['Details found', `${r.seen} / ${total}`], ['Insight banked', `+${r.insight}`]].flatMap(([k, v]) => [el('dt', k), el('dd', v)]));
    show('dnext', !r.end); text('dnext', r.part && !r.end ? `${bookmark(this.book, c.part.n + 1, app.journal(c.part.n + 1))?.touched ? 'Return to ' : ''}Part ${ROMAN[c.part.n + 1]}: ${this.book.parts[c.part.n].title}` : 'Next chapter');
    show('dgal', r.part); $('dgal').classList.toggle('primary', r.end);
    if (!back) { app.sound?.sting(r.part ? 'victory' : 'clear'); if (r.part) app.stage.flash(0.2); }
    if (!app.touch) (r.end ? $('dgal') : $('dnext')).focus({ preventScroll: true });
  }

  // ---- excursions to the map and the projection
  enter(view) {
    const c = this.c, app = this.app, t = c.due && c.due.view === view ? c.due : null;
    if (this.trial.on) this.trial.close();
    if (this.cardT > 0) this.endCard();
    this.disarm(); this.owed = null;
    if (t && this.voice?.cur?.clip.k !== 't') { const list = this.cues('t'); this.voice?.play(list, { delay: 0.5, tag: 'task' }); }
    this.inTask = !!t; this.hinted = false; show('task', true); show('done', false);
    app.select(-1);
    text('taskk', t ? 'Task' : `${c.date}`); text('taskt', t ? t.text : view === 'map' ? 'The Galaxy as it stands in this chapter.' : 'The futures that lie ahead of this chapter.'); text('tasknote', '');
    if (t?.kind === 'play') { text('taskk', PIECES[t.piece].title); this.trial.open(t); }
    else if (view === 'map') {
      const G = app.stage.gal; G.setRoute(t?.got.length > 1 ? t.got : null);
      app.setView('map');
      if (t) { G.frame(t.ids.length > 1 ? t.ids : [t.ids[0], 0], 1.8); G.goal.dist = Math.max(G.goal.dist, t.ids.length > 1 ? 90 : 170); }
      else G.flyTo(BY_ID[c.ch.at], 130);
      app.sfx('warp', 0.6);
    } else { app.setView('radiant', t ? { series: t.series, focus: t.focus } : { series: 'found' }); }
    this.taskUi();
  }
  taskUi() {
    const t = this.inTask ? this.c.task : null;
    if (this.trial.on) {
      const over = this.trial.t.won, shown = over && this.trial.endT <= 0;
      $('tasksteps').replaceChildren();
      show('taskdo', shown); text('taskdo', 'Return to the story');
      show('taskhint', !over && !this.trial.t.helped && !(this.trial.t.assist && !this.trial.pointed)); text('taskhint', this.trial.pointed ? 'Hint' : 'Easier');
      show('taskskip', !over); show('taskback', !over);
      data($('task'), 'state', shown ? 'done' : 'open');
      this.app.lay.due = true;
      return;
    }
    text('taskhint', 'Hint');
    $('tasksteps').replaceChildren(...(t?.ids || []).map(i => el('span' + (t.got.includes(i) ? '.got' : ''), SECTORS[i].name)));
    show('taskdo', !!t && (t.done || t.kind === 'proj')); text('taskdo', !t ? '' : t.done ? 'Return to the story' : t.label);
    show('taskhint', !!t && !t.done && !!t.ids); show('taskskip', !!t && !t.done); show('taskback', !t || !t.done);
    data($('task'), 'state', !t ? 'free' : t.done ? 'done' : 'open');
  }
  taskDo() {
    const t = this.c.task; if (!t) return;
    if (t.done) return this.leaveTask();
    if (t.kind === 'proj') { this.c.inspect(); this.solved(); }
  }
  solved() {
    const t = this.c.task; this.app.sfx('good');
    this.solvedNow = true; this.app.checkpoint();
    this.voice?.play(this.cues('done'), { delay: 0.6, tag: 'task' }); text('tasknote', this.taskResult(t)); this.taskUi(); this.sync();
    if (!this.app.touch) $('taskdo').focus({ preventScroll: true });
  }
  leaveTask() {
    const c = this.c, played = this.trial.on; this.trial.close(); this.inTask = false; show('task', false); this.app.select(-1); this.app.stage.gal.setRoute(null);
    if (c.over) { show('done', true); this.app.backdrop(c.scene); return; }
    this.app.backdrop(c.scene); this.controls(); this.sync();
    if (c.task?.after && c.task.done) $('outcome').lastElementChild?.scrollIntoView?.({ block: 'nearest' });
    const V = this.voice;
    if (!V?.enabled) return;
    const after = heard => { this.mark(null); if (heard) this.arm(); };
    if (this.solvedNow) {
      this.solvedNow = false;
      const ask = c.beat.ask && !c.chosen ? this.cues('a', T.voiceAskGapSec) : [];
      this.script = [...this.cues('done'), ...ask];
      if (V.busy) { V.queue.push(...ask); V.done = after; } else if (ask.length) this.say(ask); else this.arm();
    } else if (played && V.tag === 'bark') { V.stop(); this.arm();
    } else if (V.busy) { if (!V.done) V.done = after; } else this.arm();
  }
  pick(i) {
    const c = this.c, t = c.task, app = this.app;
    if (this.trial.on) return;
    if (!this.inTask || t.done) { app.select(i); return; }
    if (i < 0) return;
    const r = c.visit(i);
    if (r && r !== 'done') { data($('story'), 'sig', c.journal()); app.checkpoint(); }
    if (r === 'miss') {
      app.sfx('refuse'); text('tasknote', `That is ${SECTORS[i].name}. Look for ${SECTORS[t.ids.find(k => !t.got.includes(k))].name}.`);
      if (FEEL.hints && t.misses >= T.hintMisses) this.hint();
      return;
    }
    if (t.kind === 'act') { app.select(i); text('tasknote', `Now choose ${ACTS[t.act].name}.`); this.taskUi(); return; }
    if (r) { app.stage.gal.ripple(i, '#ffd27a', 12); if (t.got.length > 1) app.stage.gal.setRoute(t.got.slice()); }
    if (r === 'hit') { app.sfx('detail'); text('tasknote', ''); this.taskUi(); }
    if (r === 'done') this.solved();
  }
  perform(a, i, btn) {
    const t = this.c.task, r = this.c.perform(a, i);
    if (r === 'miss') { this.sync(); this.app.checkpoint(); return this.app.refuse(btn, `This moment calls for ${ACTS[t.act].name} at ${SECTORS[t.ids[0]].name}.`); }
    if (r === 'done') { this.app.actFx(a, i); this.app.stage.gal.sync(this.c.sim, true); this.app.oracle.clear(); this.app.select(-1); this.solved(); }
  }
  hint(manual) {
    if (this.trial.on) return this.trial.hint();
    const t = this.c.task; if (!t?.ids || t.done) return;
    const i = t.ids.find(k => !t.got.includes(k)) ?? t.ids[0];
    this.hinted = true; if (manual) { t.misses = Math.max(t.misses, 1); this.app.sfx('ping'); this.sync(); this.app.checkpoint(); }
    this.app.stage.gal.flyTo(i, 90); this.app.stage.gal.ripple(i, '#ffd27a', 16);
  }
  marks() {
    const t = this.inTask && this.c.task;
    if (this.trial.on) return { only: this.trial.names() };
    if (!t?.ids) return { named: true };
    // The first tasks and every intervention are marked; others reward searching.
    const easy = t.kind === 'act' || this.hinted || this.app.prefs.assist || this.c.ch.i === 0;
    return { named: true, got: t.got, goals: easy ? t.ids.filter(i => !t.got.includes(i)) : [], prefer: t.ids };
  }
  update(dt) {
    if (this.cardT > 0) { this.cardT -= dt; if (this.cardT <= 0) this.endCard(); }
    if (this.autoT > 0) {
      this.autoT -= dt; $('next').style.setProperty('--v', (1 - this.autoT / this.autoMax).toFixed(3));
      if (this.autoT <= 0) { this.disarm(); this.next(); }
    }
    else if (this.cardOut > 0) { this.cardOut -= dt; if (this.cardOut <= 0) show('card', false); }
    const t = this.c.task;
    if (this.trial.on) { this.trial.update(dt); return; }
    if (this.inTask && t && !t.done) { t.t += dt; if (FEEL.hints && t.ids && !this.hinted && t.t > T.hintAfterSec) this.hint(); }
  }
  key(e) {
    if (this.cardT > 0 && ['Enter', 'Space', 'Escape'].includes(e.code)) { this.endCard(); return true; }
    if (this.trial.on && this.trial.t.won && e.code === 'Escape') return false;
    if (this.app.view !== 'scene') { if (e.code === 'Escape') { this.leaveTask(); return true; } if (e.code === 'Enter' && !$('taskdo').hidden) { this.taskDo(); return true; } return false; }
    if (this.c.over) return false;
    if (e.code === 'Enter' || e.code === 'Space' || e.code === 'ArrowRight') { if (!$('taskgo') || !this.c.due) this.next(); else this.enter(this.c.task.view); return true; }
    const n = /^Digit([1-3])$/.exec(e.code); if (n) { this.choose(+n[1] - 1); return true; }
    if (e.code === 'KeyR' && this.voice?.enabled) { this.say(this.script, 0.05); return true; }
    if (e.code === 'KeyA' && this.voice?.enabled) { $('vauto').click(); return true; }
    if (e.code === 'KeyG') { this.enter('map'); return true; }
    if (e.code === 'KeyP') { this.enter('radiant'); return true; }
    if (e.code === 'KeyE' && this.c.beat.details.length) { const k = this.c.beat.details.findIndex((_, i) => !this.c.seen.has(i)); this.look(k < 0 ? (this.open + 1) % this.c.beat.details.length : k); return true; }
    return false;
  }
}
