// Dialogue, choices, deduction, interrogation and rites. Each returns a promise.
import { $, el } from './hud.js';
import { T } from '../core/tuning.js';
import { Probe, Deduce, Rite, LEVERS, GUARDS, RITE_TEXT, GLYPHS } from '../core/mind.js';
import { clamp } from '../core/util.js';

const SIDE = { p: 'Puritan', r: 'Radical', n: 'Pragmatic' };
const FULL = { Eisenhorn: 'Gregor Eisenhorn', Fischig: 'Godwyn Fischig', Aemos: 'Uber Aemos', Bequin: 'Alizebeth Bequin', Betancore: 'Midas Betancore', Medea: 'Medea Betancore', Nayl: 'Harlon Nayl', Ravenor: 'Gideon Ravenor', Maxilla: 'Tobias Maxilla', Voke: 'Commodus Voke', Heldane: 'Golesh Heldane', Endor: 'Titus Endor', Pontius: 'Pontius Glaw', Glaw: 'Pontius Glaw', Oberon: 'Oberon Glaw', Urisel: 'Urisel Glaw', Locke: 'Gorgone Locke', Crezia: 'Crezia Berschilde', Kara: 'Kara Swole', Osma: 'Leonid Osma', Rorken: 'Lord Rorken', Molitor: 'Konrad Molitor', Inshabel: 'Nathun Inshabel', Tantalid: 'Arnaut Tantalid', Eyclone: 'Murdin Eyclone', Mandragore: 'Mandragore Carrion', Bure: 'Magos Bure', Lugenbrau: 'Hetris Lugenbrau', Farseer: 'Eldar Farseer', Vibben: 'Lores Vibben' };
export const fullName = n => FULL[n] || n;
// Share of the screen a box takes from the right or the bottom edge.
function measure(e) {
  const r = e.getBoundingClientRect(), W = innerWidth, H = innerHeight;
  if (!r.width || !r.height) return null;
  if (r.left > W * 0.35 && r.top < H * 0.4) return { x: (W - r.left) / W, y: 0 };
  return { x: 0, y: (H - r.top) / H };
}

export class Story {
  constructor({ view, sound, input, prefs, voice, onPref }) {
    Object.assign(this, { view, sound, input, prefs, voice, onPref });
    this.cur = null; this.auto = false; this.log = []; this.beat = 0;
    $('autovoice').onclick = e => { e.stopPropagation(); this.onPref?.('autoVoice', !this.prefs.autoVoice); this.syncBar(); };
    $('replay').onclick = e => { e.stopPropagation(); this.cur?.replay?.(); };
    $('next').onclick = e => { e.stopPropagation(); this.cur?.next?.(); };
    $('skip').onclick = e => { e.stopPropagation(); this.cur?.skip?.(); };
    // Taps on the words advance on release, so quick taps are not taken for a double-tap zoom.
    const talk = $('talk'); let tap = null, tapped = -1e9;
    addEventListener('pointerdown', () => { tapped = -1e9; }, true);
    addEventListener('click', e => { if (e.detail && performance.now() - tapped < 700) { tapped = -1e9; e.stopPropagation(); e.preventDefault(); } }, true);
    talk.addEventListener('pointerdown', e => { tap = e.pointerType === 'touch' && !e.target.closest('button') ? [e.clientX, e.clientY] : null; });
    talk.addEventListener('pointercancel', () => { tap = null; });
    talk.addEventListener('pointerup', e => {
      if (!tap || e.pointerType !== 'touch') return;
      const far = Math.hypot(e.clientX - tap[0], e.clientY - tap[1]) > 14; tap = null;
      if (!far) { tapped = performance.now(); this.cur?.next?.(); }
    });
    talk.onclick = () => this.cur?.next?.();
  }
  // Install a handler; resolves when it calls done.
  run(kind, setup) {
    this.cancel();
    return new Promise(res => {
      const h = this.cur = { kind, t: 0, done: v => { if (this.cur !== h) return; this.cur = null; this.hide(); res(v); } };
      document.body.dataset.phase = kind === 'talk' ? 'talk' : kind === 'rite' ? 'rite' : 'panel';
      $('hud').dataset.ui = kind;
      setup(h);
    });
  }
  cancel() { this.cur = null; this.hide(); }
  say(keys, o) { return (this.said = this.auto ? null : this.voice?.play([].concat(keys).map(k => `${this.beat}.${k}`), o) || null); }
  // How wide the speaker's mouth is: follows the voice, or undefined to mime a silent line.
  mouth() {
    const h = this.said; if (!h || !this.voice) return undefined;
    if (h.done) return 0;
    if (!this.voice.live) return undefined;
    return this.voice.speaker(h) === '' ? 0 : this.voice.level(h);
  }
  syncBar() { const b = $('autovoice'); b.setAttribute('aria-pressed', String(!!this.prefs.autoVoice)); }
  // Point the camera and gestures at whoever is speaking inside a mixed clip.
  follow(h, fallback) {
    if (!h || h.done) return;
    const w = this.voice.speaker(h);
    if (w !== undefined && w !== h.shown) { h.shown = w; this.view.say(w || fallback || null); }
  }
  hide() { this.voice?.stop(); this.said = null; for (const id of ['talk', 'panel', 'rite']) $(id).hidden = true; $('panel').replaceChildren(); delete $('hud').dataset.ui; this.frame(null); this.view.probing = this.view.listening = false; this.view.heroPose = null; this.view.riteK = 0; this.view.talkClue = null; }
  update(dt) { const h = this.cur; if (!h) return; h.t += dt; if (this.box && (this.reframe = (this.reframe || 0) - dt) <= 0) { this.reframe = 0.25; this.frame(this.box); } h.update?.(dt); if (this.auto && this.cur === h && h.t > (h.wait || 0.25)) { h.t = 0; h.auto?.(); } }
  key(e) {
    const h = this.cur; if (!h || e.repeat) return false;
    if (h.key?.(e)) return true;
    if (['Space', 'Enter', 'NumpadEnter', 'KeyE'].includes(e.code) && h.next) {
      // let a focused option button take Enter itself
      if (e.code !== 'KeyE' && e.code !== 'Space' && document.activeElement?.matches?.('#panel .opt-b')) return false;
      if (e.code === 'Space' && document.activeElement?.matches?.('#panel .opt-b')) return false;
      h.next(); return true;
    }
    const m = /^(Digit|Numpad)([1-9])$/.exec(e.code);
    if (m) { const b = $('panel').querySelectorAll('.opt-b')[+m[2] - 1]; if (b && !b.disabled) { b.click(); return true; } }
    return false;
  }
  pad(i) {
    const h = this.cur; if (!h) return;
    if (h.pad?.(i)) return;
    const bs = [...$('panel').querySelectorAll('button:not(:disabled)')];
    if (i === 0) { const f = bs.includes(document.activeElement) ? document.activeElement : null; if (f) f.click(); else if (h.next) h.next(); else bs[0]?.focus(); }
    else if ((i === 12 || i === 13) && bs.length) { const k = bs.indexOf(document.activeElement); bs[(k + (i === 13 ? 1 : bs.length - 1)) % bs.length].focus(); }
    else if (i === 3) h.skip?.();
  }
  panel(...kids) { const p = $('panel'); p.replaceChildren(...kids.flat().filter(Boolean)); p.hidden = false; p.scrollTop = 0; this.frame(p); return p; }
  // Tell the camera how much of the view a docked box covers.
  frame(e) { this.box = e; if (this.view) this.view.inset = e ? measure(e) : null; }
  opt(i, main, sub, fn, cls = '', tag) { return el('button', { class: 'opt-b ' + cls, onclick: () => { this.sound.play('ui'); fn(); } }, el('span', { class: 'k', text: i + 1 }), el('span', {}, sub && el('small', { text: sub }), main), tag); }
  go(text, fn, id = 'pgo') { const b = el('button', { class: 'primary go', id, text, onclick: () => { this.sound.play('ui'); fn(); } }); setTimeout(() => { if (b.isConnected && this.input.device !== 'touch') b.focus({ preventScroll: true }); }, 0); return b; }

  // ------------------------------------------------------------ dialogue
  talk(lines, o = {}) {
    if (!lines?.length) return Promise.resolve();
    return this.run('talk', h => {
      let i = clamp(o.from || 0, 0, lines.length - 1) - 1, shown = 0, text = '', v = null, after = 0, who = '', tried = false;
      for (let k = 0; k <= i; k++) this.log.push([o.title || lines[k][0], lines[k][1]]); // heard before leaving
      const L = $('line'), a = document.createTextNode(''), b = el('span', { class: 'ghosted' });
      $('talk').hidden = false; $('skip').hidden = lines.length < 2 && !o.skip; $('skip').textContent = o.skip || 'Skip';
      const paint = () => { const n = Math.floor(shown); a.data = text.slice(0, n); b.textContent = text.slice(n); };
      const key = () => (o.keys ? o.keys[i] : o.key ? o.key + i : null);
      const speak = () => {
        v = this.said = key() ? this.say(key(), { delay: T.voiceLeadMs / 1000 }) : null; after = 0;
        $('talk').classList.toggle('voiced', !!v);
        $('talk').classList.toggle('nosubs', !!v && !this.prefs.subtitles);
        $('replay').hidden = $('autovoice').hidden = !v; this.syncBar();
      };
      const show = () => {
        i++; if (i >= lines.length) { this.view.say(null); return h.done(); }
        const [w, t] = lines[i]; who = w; text = t; h.t = 0; o.onLine?.(i); h.wait = o.wait || 0.15;
        $('speaker').textContent = o.title || fullName(who); L.className = who || o.title ? '' : 'narr';
        L.replaceChildren(a, b); speak(); tried = !!v;
        shown = v || this.prefs.textSpeed >= 3 || this.auto ? text.length : 0; paint();
        this.view.say(who || null); this.log.push([o.title || who, t]); if (this.log.length > 80) this.log.shift();
        $('next').textContent = i === lines.length - 1 ? (o.last || 'Continue') : 'Continue';
        this.frame($('talk'));
        this.sound.play('page', v ? 0.25 : 0.6);
      };
      h.replay = () => speak();
      h.update = dt => {
        // voices that arrive late, or audio unlocked late, still join in
        if (!v && !tried && key() && this.voice?.live && this.voice.has(`${this.beat}.${key()}`)) { tried = true; speak(); if (v) { shown = text.length; paint(); } }
        if (v) {
          this.follow(v, who);
          $('talk').classList.toggle('speaking', !v.done);
          if (!v.done && !this.voice.live) $('talk').classList.remove('nosubs');
          if (v.done && this.prefs.autoVoice && (after += dt) > (o.keys ? T.voiceClueAdvanceMs : T.voiceAdvanceMs) / 1000) show();
          return;
        }
        if (shown < text.length) { shown = Math.min(text.length, shown + dt * 70 * this.prefs.textSpeed); paint(); } else if (this.prefs.autoText && h.t > 1.5 + text.length * 0.05) show();
      };
      h.next = () => { if (shown < text.length) { shown = text.length; paint(); } else show(); };
      h.skip = () => { this.view.say(null); h.done('skip'); };
      h.auto = show;
      show();
    });
  }

  // ------------------------------------------------------------ choice
  choice(c, { onPick } = {}) {
    return this.run('choice', h => {
      const pick = o => {
        if (h.picked) return; h.picked = true; onPick?.(o);
        this.sound.play(o.k === 'r' ? 'dark' : 'choice', 0.8);
        h.auto = () => h.done(o);
        if (!o.r) return h.done(o);
        h.next = () => h.done(o);
        const n = c.o.indexOf(o), v = this.say([`c${n}a`, `c${n}r`], { delay: 0.25 });
        h.update = () => this.follow(v);
        this.panel(el('div', { class: 'lbl', text: SIDE[o.k] }), el('div', { class: 'say ' + (o.k === 'r' ? 'forced' : ''), text: o.r }), this.go('Continue', h.next));
      };
      this.say('c');
      this.panel(el('div', { class: 'lbl', text: 'Judgement' }), el('h3', { text: c.q }),
        el('div', { class: 'opts' }, c.o.map((o, i) => this.opt(i, o.a, SIDE[o.k] + (o.k === 'p' ? ' · earns trust' : o.k === 'r' ? ' · costs trust' : ''), () => pick(o), 'side-' + o.k))));
      h.auto = () => pick(c.o[0]);
    });
  }

  // ------------------------------------------------------------ deduction
  deduce(qs, o) {
    const D = new Deduce(qs, o);
    return this.run('deduce', h => {
      this.view.probing = this.view.cast.length > 0;
      const draw = () => {
        h.next = null;
        const why = el('div'), box = el('div', { class: 'opts' });
        const bs = D.q.opts.map((op, i) => this.opt(i, op.t, '', () => {
          const r = D.answer(i); if (!r) return;
          if (!r.ok) { bs[i].classList.add('wrong'); bs[i].disabled = true; this.sound.play('bad', 0.7); why.replaceChildren(el('p', { class: 'note', text: 'That does not fit the evidence.' })); return; }
          this.sound.play('good'); bs.forEach((b, k) => { b.disabled = true; if (k === i) b.classList.add('right'); });
          h.next = () => { if (D.next()) draw(); else h.done(D); };
          const v = this.say(`q${D.i}w`, { delay: 0.2 }); h.update = () => this.follow(v);
          why.replaceChildren(el('div', { class: 'say good' }, el('b', { text: `Deduced · +${r.pts}` }), r.why), this.go(D.i < D.qs.length - 1 ? 'Next question' : 'Continue', h.next));
          why.scrollIntoView?.({ block: 'nearest' });
          h.auto = h.next;
        }));
        box.append(...bs);
        this.panel(el('div', { class: 'lbl', text: `Deduction ${D.qs.length > 1 ? `${D.i + 1} of ${D.qs.length}` : ''}` }), el('h3', { text: D.q.q }), box, why);
        h.update = null; this.say(`q${D.i}`);
        h.auto = () => bs[D.q.opts.findIndex(x => x.ok)].click();
      };
      draw();
    });
  }

  // ------------------------------------------------------------ interrogation
  probe(beat, o) {
    const P = new Probe(beat, o), who = fullName(beat.who);
    return this.run('probe', h => {
      this.view.probing = true; this.view.say(beat.who);
      const meters = () => {
        const m = (n, v, c) => { const b = el('div', { class: 'bar ' + c }, el('i')); b.style.setProperty('--v', v / 100); return el('div', { class: 'vrow' }, el('span', { class: 'lbl', text: n }), b, el('output', { text: Math.round(v) })); };
        return [m('Resolve', P.resolve, 'will'), m('Tension', P.tension, 'hp')];
      };
      const head = () => el('div', { class: 'lbl', text: `Questioning · ${who}` });
      const finish = () => h.done(P);
      const result = r => {
        h.update = null; this.view.listening = false; this.view.say(beat.who);
        const word = { good: 'Struck home', ok: 'Some ground given', bad: 'Miscalculated', forced: 'Torn from the mind' }[r.r];
        this.sound.play({ good: 'good', ok: 'ok', bad: 'bad', forced: 'backlash' }[r.r], 0.8);
        if (r.r === 'good' || r.r === 'forced') this.view.react = { name: beat.who, t: 0.4 };
        if (r.l.k === 'will' || r.r === 'forced') { this.view.warpK = r.r === 'forced' ? 1.5 : 0.6; this.view.psi = 0.5; this.sound.play('will', 0.5); }
        const kids = [head(), ...meters(), el('p', { class: 'note', text: r.l.a }), el('div', { class: 'say ' + r.r }, el('b', { text: `${word} · +${r.pts}` }), r.l.r)];
        this.log.push([beat.who, r.l.r]);
        const keys = r.r === 'forced' ? [`l${r.l.i}r`] : [`l${r.l.i}a`, `l${r.l.i}r`];
        if (P.broken && !P.done) {
          kids.push(el('p', { text: `${who}'s resistance is broken.` }));
          for (const l of P.confess()) { kids.push(el('div', { class: 'say' }, l.r)); this.log.push([beat.who, l.r]); keys.push(`l${l.i}r`); }
        }
        const v = this.say(keys, { delay: 0.15 });
        h.update = () => this.follow(v, beat.who);
        if (r.locked && !P.done) kids.push(el('p', { class: 'note', text: 'The subject has shut down completely.' }));
        h.next = h.auto = () => (P.done ? finish() : ask());
        kids.push(this.go(P.done ? 'Conclude' : 'Press on', h.next));
        this.panel(kids);
      };
      const focus = l => {
        const n = el('i', { class: 'n' }), z = el('i', { class: 'z' }), pz = el('i', { class: 'pz' });
        const ease = o.ease || 1, W = T.probeFocusWindow * ease, PW = T.probePerfectWindow * ease;
        z.style.width = W * 100 + '%'; pz.style.width = PW * 100 + '%';
        let t = 0, x = 0;
        h.update = dt => { t += dt / (T.probeFocusMs / 1000 * ease); x = 1 - Math.abs((t % 2) - 1); n.style.left = x * 100 + '%'; };
        h.next = () => { const d = Math.abs(x - 0.5); result(P.use(l.i, d < PW / 2 ? 1 : d < W / 2 ? 0.7 : 0.2)); };
        h.auto = () => result(P.use(l.i, 1));
        this.panel(head(), ...meters(), el('h3', { text: l.a }), el('div', { class: 'focus' }, z, pz, n), el('p', { class: 'note', text: 'Deliver the line as the needle crosses the bright band.' }), this.go('Speak', h.next, 'pfocus'));
      };
      const ask = () => {
        h.next = h.update = null; this.view.listening = true; this.view.say(beat.who); this.voice?.stop();
        const G = GUARDS[P.guard], list = [];
        if (!P.locked) for (const l of P.left) {
          const r = P.rate(l.k), tag = this.prefs.hints ? el('span', { class: 'tagx ' + r, text: r === 'good' ? '▲ strong' : r === 'bad' ? '▼ risky' : '' }) : null;
          list.push(this.opt(list.length, l.a, `${LEVERS[l.k].icon} ${LEVERS[l.k].name}`, () => focus(l), '', tag));
        }
        if (P.locked || P.tension > 20) list.push(this.opt(list.length, 'Let the silence stretch.', 'Wait · lowers tension, shifts their guard', () => { P.calm(); ask(); }));
        if (P.canForce) list.push(this.opt(list.length, 'Tear the answer from their mind.', 'Forbidden · certain, and corrupting', () => result(P.force()), 'force'));
        this.panel(head(), ...meters(), el('div', { class: 'guard' }, el('b', { text: P.locked ? 'Shut down' : G.name }), el('span', { text: P.locked ? 'Nothing more will come by ordinary means.' : G.tell })), el('div', { class: 'opts' }, list));
        h.auto = () => { if (P.locked) { P.calm(); return ask(); } const l = P.left.find(l => P.rate(l.k) === 'good') || P.left[0]; result(P.use(l.i, 1)); };
      };
      ask();
    });
  }

  // ------------------------------------------------------------ rites
  rite(beat, o) {
    const R = new Rite(beat, o), [name, help] = RITE_TEXT[R.mode];
    return this.run('rite', h => {
      const box = $('rite'), cv = $('ritec'), pad = $('ritepad'), g = cv.getContext('2d');
      box.hidden = false; box.dataset.k = R.kind; this.view.heroPose = 'channel'; this.view.riteK = 0.25;
      const touch = this.input.device === 'touch';
      $('ritehelp').textContent = help + ' ' + ({ hold: touch ? 'Drag to steer.' : 'Steer with A/D or drag.', trace: touch ? 'Drag to follow.' : 'Follow with the mouse or WASD.', pulse: touch ? 'Tap the circle.' : 'Press Space or click.', seq: touch ? 'Watch, then repeat.' : 'Watch, then repeat with 1–4.' }[R.kind]);
      let ptr = null, last = -1, held = 0;
      const at = e => { const r = pad.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width * 2 - 1, -1, 1), clamp((e.clientY - r.top) / r.height * 2 - 1, -1, 1)]; };
      pad.onpointerdown = e => { e.preventDefault(); try { pad.setPointerCapture(e.pointerId); } catch { /* */ } ptr = at(e); R.strike(); };
      pad.onpointermove = e => { if (ptr || (e.pointerType === 'mouse' && R.kind === 'trace')) ptr = at(e); };
      pad.onpointerup = pad.onpointercancel = e => { if (!(e.pointerType === 'mouse' && R.kind === 'trace')) ptr = null; };
      const gb = R.kind === 'seq' ? GLYPHS.map((s, i) => {
        let touched = false; // fingers act on contact; the click that follows is ignored
        return el('button', { text: s, 'aria-label': `Sign ${i + 1}`, onpointerdown: e => { touched = e.pointerType === 'touch'; if (touched) R.glyph(i); }, onclick: () => { if (touched) touched = false; else R.glyph(i); } });
      }) : [];
      box.onclick = e => { if (R.pause > 0 && !pad.contains(e.target)) R.strike(); };
      $('glyphs').replaceChildren(...gb);
      const pitch = i => [1, 1.189, 1.335, 1.498][i];
      const flash = (i) => { gb[i].classList.add('lit'); setTimeout(() => gb[i].classList.remove('lit'), 200); };
      h.key = e => {
        const m = /^Digit([1-4])$/.exec(e.code); if (m && gb.length) { R.glyph(+m[1] - 1); return true; }
        if (['Space', 'Enter', 'KeyE', 'KeyJ'].includes(e.code)) { R.strike(); return true; }
        const a = this.input.actionFor(e.code); if (['up', 'down', 'left', 'right'].includes(a)) { this.input.held.set(a, ++this.input.order); ptr = null; return true; }
        return false;
      };
      h.pad = i => { if (gb.length) { const k = { 2: 0, 3: 1, 1: 2, 0: 3 }[i]; if (k != null) { R.glyph(k); return true; } } else if (i === 0) { R.strike(); return true; } return false; };
      h.auto = () => { if (R.kind === 'pulse') R.strike(); if (R.kind === 'seq' && !R.showing) R.glyph(R.seq[R.pos]); };
      h.wait = 0.1;
      const step = () => { $('ritekind').textContent = `${name} · ${R.i + 1} of ${R.steps.length}`; $('ritetitle').textContent = R.step.t; $('ritetext').textContent = R.step.d; box.classList.remove('sealed'); this.log.push([R.step.t, R.step.d]); this.say(`k${R.i}`); };
      h.update = dt => {
        const [x, y] = this.input.stick(); let inp = { x, y };
        if (this.auto) inp = { target: R.zone, tx: R.zone, ty: R.zy };
        else if (ptr) inp = R.kind === 'hold' ? { target: ptr[0] } : { tx: ptr[0], ty: ptr[1] };
        // let the spoken line finish before moving on; a press still skips ahead
        if (R.pause > 0 && R.pause - dt <= 0 && !R.skipped && this.voice?.busy && this.voice.live && (held += dt) < T.voiceRiteHoldSec) R.pause = dt + 0.01;
        R.update(dt, inp);
        for (const e of R.events.splice(0)) {
          if (e.type === 'step') { held = 0; step(); }
          else if (e.type === 'sealed') { box.classList.add('sealed'); this.sound.play('good'); this.view.psi = 0.8; const p = this.view.sim.p; this.view.fx.ring(p.x, p.z, 6, this.view.willC, 0.7); }
          else if (e.type === 'miss') { box.classList.remove('miss'); void box.offsetWidth; box.classList.add('miss'); this.sound.play('bad', 0.6); }
          else if (e.type === 'pulse') { this.sound.play('glyph', 0.8, e.perfect ? 1.5 : 1); this.view.psi = 0.6; }
          else if (e.type === 'glyph') { this.sound.play('glyph', 0.8, pitch(e.g)); flash(e.g); }
        }
        if (R.done) { this.input.held.clear(); box.onclick = null; pad.onpointerdown = pad.onpointermove = pad.onpointerup = pad.onpointercancel = null; return h.done(R); }
        $('ritefill').parentNode.style.setProperty('--v', R.fill);
        if (gb.length) { const l = R.lit; if (l !== last) { gb.forEach((b, i) => b.classList.toggle('lit', i === l)); if (l >= 0) this.sound.play('glyph', 0.7, pitch(l)); last = l; } gb.forEach(b => { b.disabled = false; b.style.opacity = R.showing ? 0.85 : 1; }); return; }
        const W = cv.clientWidth, H = cv.clientHeight; if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
        g.clearRect(0, 0, W, H); const c = R.inside || R.pause > 0 ? '#f0d9a0' : '#6ab4ff', w = R.w || T.riteZone;
        g.lineWidth = 2; g.strokeStyle = c; g.fillStyle = c;
        if (R.kind === 'hold') {
          const X = v => (v * 0.5 + 0.5) * (W - 20) + 10;
          g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(10, H / 2 - 3, W - 20, 6);
          g.fillStyle = R.inside ? 'rgba(240,217,160,.35)' : 'rgba(106,180,255,.25)'; g.fillRect(X(R.zone - w), 12, X(R.zone + w) - X(R.zone - w), H - 24); g.strokeRect(X(R.zone - w), 12, X(R.zone + w) - X(R.zone - w), H - 24);
          g.fillStyle = '#fff'; g.save(); g.translate(X(R.x), H / 2); g.rotate(Math.PI / 4); g.fillRect(-8, -8, 16, 16); g.restore();
        } else if (R.kind === 'trace') {
          const X = v => (v * 0.5 + 0.5) * W, Y = v => (v * 0.5 + 0.5) * H;
          g.fillStyle = R.inside ? 'rgba(240,217,160,.3)' : 'rgba(106,180,255,.2)'; g.beginPath(); g.ellipse(X(R.zone), Y(R.zy), w * 1.5 * W / 2, w * 1.5 * H / 2, 0, 0, 7); g.fill(); g.stroke();
          g.fillStyle = '#fff'; g.beginPath(); g.arc(X(R.x), Y(R.y), 7, 0, 7); g.fill();
        } else {
          const cx = W / 2, cy = H / 2, r0 = 26, r1 = H / 2 - 4;
          g.strokeStyle = '#f0d9a0'; g.lineWidth = 4; g.beginPath(); g.arc(cx, cy, r0, 0, 7); g.stroke();
          if (R.pause <= 0) { const near = Math.abs(1 - R.ring) * R.period <= R.win; g.strokeStyle = near ? '#fff' : '#6ab4ff'; g.lineWidth = near ? 5 : 3; g.beginPath(); g.arc(cx, cy, Math.max(4, r0 + (1 - R.ring) * (r1 - r0) * 1.6), 0, 7); g.stroke(); }
          for (let i = 0; i < R.need; i++) { g.fillStyle = i < R.got ? '#f0d9a0' : 'rgba(255,255,255,.2)'; g.beginPath(); g.arc(cx + (i - (R.need - 1) / 2) * 14, cy, 4, 0, 7); g.fill(); }
        }
      };
      h.R = R; this.frame(box);
    });
  }
}
