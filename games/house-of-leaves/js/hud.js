// The heads-up display: objective, subtitles, vitals, prompts and hints.
import { T } from './tuning.js';
import { CAST, parseLine } from './cast.js';
import { period, feet } from './pieces.js';
import { clamp, dist } from './util.js';

export const $ = id => document.getElementById(id);
export const fmt = n => Math.round(n).toLocaleString('en');
export const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
// The word is always blue.
export function ink(node, text) {
  const parts = String(text).split(/\b(house)\b/i);
  if (parts.length === 1) { node.textContent = text; return node; }
  node.replaceChildren(...parts.map((p, i) => (i % 2 ? el('span', { className: 'blue', textContent: p }) : p)));
  return node;
}
const ABIL = [['strike', 'Strike'], ['dodge', 'Dodge'], ['flash', 'Flash'], ['call', 'Call'], ['flare', 'Flare']];
const HOW = { flash: ['flash', 'Photograph'], call: ['call', 'Call out'], strike: ['strike', 'Strike'] };

// Break a long line into screens of at most `max` characters, at sentence ends where possible.
export function pages(text, max) {
  if (text.length <= max) return [text];
  const n = Math.ceil(text.length / max), want = text.length / n, out = [];
  let rest = text;
  while (rest.length > max) {
    let cut = -1, best = 1e9;
    for (const m of rest.matchAll(/([.?!…]+|[;:,—]|)\s/g)) {
      const i = m.index + m[1].length; if (i > max || i < want * 0.45) continue;
      const cost = Math.abs(i - want) + (!m[1] ? want * 0.5 : /[.?!…]/.test(m[1]) ? 0 : want * 0.2);
      if (cost < best) { best = cost; cut = i; }
    }
    if (cut < 0) cut = max;
    out.push(rest.slice(0, cut).trim()); rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
}

const plainFeet = t => t.replace('¼', ' 1/4').replace('½', ' 1/2').replace('¾', ' 3/4').replace('  ', ' ');

export class Hud {
  constructor(label) {
    this.label = label; this.root = $('hud'); this.c = {}; this.opts = { hints: true, captions: false };
    this.seen = new Set(); this.onHint = () => {}; this.onPick = () => {};
    this.marks = []; this.timers = {}; this.log = []; this.lag = 1; this.lagT = 0; this.blag = 1;
    this.ab = {};
    for (const [a, n] of ABIL) { const k = el('kbd'), s = el('span', { textContent: n }), d = el('div', { className: 'ab' }, k, s); d.dataset.a = a; $('abil').append(d); this.ab[a] = { d, k, s, t: $('t-' + a) }; }
    addEventListener('resize', () => { this.dirty = true; });
    $('pagecard').onclick = () => { this.onCard?.(this.page); this.card(null); };
    this.relabel();
  }
  set(id, v) { if (this.c[id] !== v) { this.c[id] = v; if (id !== 'score' && id !== 'goalfar' && id !== 'gval') this.dirty = true; $(id).textContent = v; } }
  show(id, on) { on = !!on; if (this.c['_' + id] !== on) { if (id !== 'guide') this.dirty = true; this.c['_' + id] = on; $(id).hidden = !on; } }
  bar(id, v) { v = Math.round(clamp(v, 0, 1) * 200) / 200; if (this.c['%' + id] !== v) { this.c['%' + id] = v; $(id).style.setProperty('--v', v); } }
  cls(node, k, on) { node.classList.toggle(k, !!on); }
  data(k, v) { v = String(v); if (this.root.dataset[k] !== v) this.root.dataset[k] = v; }
  relabel() { for (const [a] of ABIL) this.ab[a].k.textContent = this.label(a); this.c.prompt = null; }

  reset(g, where) {
    this.c = {}; this.page = null; this.lag = 1; this.blag = 1; this.log = []; this.line = null; this.choice = null; this.timers = {}; this.hintQ = [];
    for (const id of ['hint', 'caption', 'prompt', 'line', 'skip', 'choice', 'down', 'boss', 'pagecard', 'guide', 'finder', 'steady', 'rhythm', 'gauge']) this.show(id, false);
    this.sub = null;
    $('feed').replaceChildren(); $('marks').replaceChildren(); this.marks = []; $('banner').className = '';
    const C = CAST[g.p.who]; $('whoname').textContent = C.name; $('whoname').style.color = C.col;
    ink($('where'), where);
    this.cls(this.root, 'calm', g.mods.calm || g.mods.noFight);
    this.data('scene', g.scene.key);
    this.hint('move', `${this.k('move')} to walk. Follow the gold marker.`, 6);
  }
  remember(l) { this.log.push(l); if (this.log.length > 60) this.log.shift(); }
  k(a) { return `<kbd>${this.label(a)}</kbd>`; }
  banner(small, big, sub) {
    const b = $('banner'); b.children[0].textContent = small; ink(b.children[1], big); ink(b.children[2], sub || '');
    b.className = ''; void b.offsetWidth; b.className = 'on'; this.timers.banner = 4; this.dirty = true;
  }
  toast(text, col) {
    const t = el('div', { className: 'toast' }); ink(t, text); if (col) t.style.setProperty('--c', col); t.life = 3.6;
    const f = $('feed'); f.append(t); while (f.children.length > 3) f.firstChild.remove(); this.dirty = true;
  }
  hint(id, html, secs = 6, force = false) {
    if (!force && (!this.opts.hints || this.seen.has(id))) return;
    if (!force) { this.seen.add(id); this.onHint(id); }
    this.hintQ.push({ html, secs });
  }
  caption(text) { if (!this.opts.captions || !text) return; $('caption').textContent = `[${text}]`; this.show('caption', true); this.timers.caption = 2.5; }
  card(o, secs) {
    this.page = o;
    if (!o) { this.show('pagecard', false); return; }
    const c = $('pagecard'); ink(c.children[1], o.title); this.show('pagecard', true);
    this.timers.card = secs || 5 + o.text.length * 0.05;
    this.cardSub = { node: c.children[2], parts: pages(o.text, this.room() * 0.9), t: 0, dur: Math.max(1, this.timers.card - 1.5), i: -1 };
    this.turn(this.cardSub, 0);
  }
  // How many characters fit along the bottom edge.
  room() { const w = $('bc').clientWidth || innerWidth * 0.5, h = innerHeight, u = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16; return clamp(Math.round(w / (u * 0.5) * (h < 600 ? 2.6 : 3)), 70, 400); }
  turn(S, k) {
    if (!S) return;
    let i = 0;
    if (S.parts.length > 1) { const all = S.parts.reduce((n, p) => n + p.length, 0); let at = 0; while (i < S.parts.length - 1 && (at += S.parts[i].length) / all < k) i++; }
    if (i !== S.i) { S.i = i; ink(S.node, S.parts[i]); }
  }

  // which kinds of set piece have been met, for tests to observe
  met(k) { this.metSet ||= new Set(); if (!this.metSet.has(k)) { this.metSet.add(k); this.data('met', [...this.metSet].join(' ')); } }
  handle(g, events) {
    for (const e of events) switch (e.type) {
      case 'tape': this.met('measure'); break;
      case 'staged': this.met('talk'); break;
      case 'line': {
        const l = e.line, n = $('line');
        if (l.ask) break;
        if (l.note) { this.card(l.note, l.dur + 1.5); break; }
        if (!l.bark) this.remember(l);
        n.children[0].textContent = l.who; n.children[0].style.color = l.col || ''; n.children[0].hidden = !l.who;
        this.sub = { node: n.children[1], parts: pages(l.text, this.room()), i: -1, line: l }; this.turn(this.sub, 0);
        const typed = l.frame || (!l.who && (l.voice ? l.voice === 'Johnny' : CAST[g.p.who].frame));
        n.className = (typed ? 'frame ' : '') + (l.who ? '' : 'narr') + (l.bark ? ' bark' : '') + (/^(radio|tape|phone)$/.test(l.fx) ? ' wired' : '');
        this.show('line', this.opts.subs !== false || !l.secs); n.style.animation = 'none'; void n.offsetWidth; n.style.animation = '';
        break;
      }
      case 'step': {
        const s = e.step, n = $('goal'); ink($('goaltext'), s.text); this.dirty = true;
        n.className = s.flee ? 'flee' : s.type === 'fight' ? 'fight' : ''; void n.offsetWidth; n.classList.add('new');
        if (s.flee) this.hint('flee', `Run. ${document.body.classList.contains('touch') ? 'Push the stick all the way' : `Hold ${this.k('sprint')}`} to sprint. This thing cannot be killed.`, 5);
        if (s.frame) this.hint('frame', `Get within sight of your subject and press ${this.k('use')} to frame the shot.`, 5);
        else if (s.how === 'flash') this.hint('shoot', `Face the marker and press ${this.k('flash')} to take the picture.`);
        if (s.seek) this.hint('seek', `No marker here. Follow the sound as it grows stronger, or call out with ${this.k('call')} to reveal the way.`, 7);
        if (s.type === 'measure') this.hint('measure', s.laser ? 'Set up the laser, then walk to the far side.' : 'Anchor the tape, then walk it out to the far side.', 5);
        if (s.type === 'lead') this.hint('lead', 'Stay close and follow. They will wait if you fall behind.', 4);
        if (s.carry) this.hint('carry', 'Your hands will be full. You move slower and cannot fight while carrying.', 5);
        if (s.sneak) this.hint('sneak', 'Keep out of its sight. Stand still to be harder to see, and do not run or make noise.', 6);
        if (s.mods?.drift) this.hint('drift', 'The floor is sliding away beneath you. Keep pushing forward.', 5);
        if (s.how === 'call') this.hint('listen', `Stand near the blue ring and press ${this.k('call')} to call out.`);
        if (s.how === 'strike') this.hint('smash', `Press ${this.k('strike')} to break through.`);
        if (s.type === 'hold') this.hint('hold', 'Stay inside the ring until the time runs out.', 4);
        if (s.type === 'escort' && !s.carry) this.hint('escort', 'Reach them, then lead the way. They will follow.', 4);
        break;
      }
      case 'wave': case 'alert':
        this.hint('fight', `${this.k('strike')} strikes. ${this.k('dodge')} dodges through red warnings.`, 6);
        this.hint('flash', `${this.k('flash')} stuns foes and leaves them exposed. ${this.k('flare')} throws a burning flare.`, 6);
        if (g.foes.some(f => f.D.armor && !f.dead)) this.hint('armor', `Keepers shrug off blows. Flash them first with ${this.k('flash')}.`, 5);
        if (g.foes.some(f => f.D.blink && !f.dead)) this.hint('lurker', 'Lurkers vanish and reappear beside you. Be ready to dodge.', 5);
        if (g.foes.some(f => f.k === 'maw' && !f.dead)) this.hint('maw', 'Maws bring the ceiling down. Leave the red circles and close in.', 5);
        if (g.foes.some(f => f.D.veiled && !f.dead)) this.hint('veil', `Echoes are hard to hit. Call out with ${this.k('call')} to expose them.`, 5);
        break;
      case 'page': if (!g.line?.note) this.card(e.o); break;
      case 'deny': this.toast(e.why, '#888'); break;
      case 'immune': this.hint('immune', 'Blows pass through it. A flash will hold it for a moment.', 4); break;
      case 'hit': if (e.weak) this.hint('armor', `Keepers shrug off blows. Flash them first with ${this.k('flash')}.`, 5); break;
      case 'perfect': this.toast('Perfect dodge', '#8fc8ff'); this.hint('riposte', `Now press ${this.k('strike')} to answer with a heavy counter.`, 4); break;
      case 'unheard': this.remember(e.line); this.hint('unheard', 'Lines you hurried past are kept in the journal.', 4); break;
      case 'wind':
        if (e.f.mode === 'wave') this.hint('wave', `A shockwave is coming. Press ${this.k('dodge')} to dash through it.`, 4);
        if (e.f.mode === 'pull') this.hint('pull', 'It is drawing you in. Run outward or dodge before it slams.', 4);
        if (e.f.mode === 'cross') this.hint('cross', 'Step out of the red lanes.', 3);
        break;
      case 'hazard': this.hint('hazard', 'The floor is giving way. Keep moving.', 4); break;
      case 'workStart': {
        this.met('rhythm');
        const s = e.step; $('rverb').textContent = s.verb || 'Work'; $('rkey').textContent = this.label('use'); $('rgrade').textContent = g.o.autoBeat ? '' : 'Press as the ring closes';
        $('rpips').replaceChildren(...Array.from({ length: Math.min(12, s.beats) }, () => el('i'))); $('rhythm').className = '';
        break;
      }
      case 'beat': {
        const r = $('rhythm'); $('rgrade').textContent = { perfect: 'Perfect', good: 'Good', miss: 'Off the beat' }[e.grade];
        r.className = ''; void r.offsetWidth; r.className = e.grade === 'miss' ? 'miss' : 'hit'; break;
      }
      case 'photo': { this.met('frame'); const n = $('snap'); n.className = ''; void n.offsetWidth; n.className = 'on'; break; }
      case 'seekPulse': { const n = $('gauge'); n.classList.remove('ping'); void n.offsetWidth; n.classList.add('ping'); break; }
      case 'caught': this.toast(e.f.dead || g.step?.caught >= 3 ? 'It loses interest' : 'Seen. Try again.', '#ff6040'); break;
      case 'lull': $('goaltext').textContent = 'Listen'; $('goal').className = 'lull'; this.hint('lull', `The next objective follows once this has been said. ${this.k('use')} moves on sooner.`, 5); break;
      case 'stepDone': if (e.step.sneak && !e.step.caught) this.toast('Unseen', '#7dffa8'); break;
      case 'measured': this.toast(plainFeet(e.step.reads || feet(e.step.total))); break;
      case 'pickup': this.toast({ heal: 'Resolve restored', flare: 'Flare found', charge: 'Flash recharged' }[e.kind], '#7dffa8'); break;
      case 'give': if (e.what === 'heal') this.toast('Resolve restored', '#7dffa8'); break;
      case 'ward': this.toast('Your ward holds', '#ffe0a0'); break;
      case 'beacon': this.toast('The expedition\'s beacon flares. Everyone is restored and strengthened.', '#ffc860'); break;
      case 'respawn': if (e.here) this.toast('Helped back to your feet', '#7dffa8'); break;
      case 'revived': this.toast(`You helped ${e.peer.name} up`, '#7dffa8'); break;
      case 'down': $('down').lastElementChild.textContent = g.peers.size ? 'A companion can help you up.' : e.by ? `Overcome by ${e.by}. You will rise at the last objective.` : 'You will rise at the last objective.'; break;
      case 'hint': this.hint('stuck', 'The gold marker shows the way. You can skip a scene from the pause menu.', 5, this.opts.hints); break;
      case 'phase': this.toast(`${e.f.name} grows furious`, '#ff6040'); break;
    }
  }

  update(g, view, dt, info) {
    const p = g.p, s = g.step;
    for (const k in this.timers) if (this.timers[k] > 0 && (this.timers[k] -= dt) <= 0) {
      if (k === 'banner') { $('banner').className = ''; this.dirty = true; } else if (k === 'card') this.show('pagecard', false); else this.show(k, false);
    }
    if (!(this.timers.hint > 0) && this.hintQ.length && !(this.timers.banner > 1)) { const h = this.hintQ.shift(); $('hint').innerHTML = h.html; this.show('hint', true); this.dirty = true; this.timers.hint = h.secs; }
    for (const t of [...$('feed').children]) if ((t.life -= dt) <= 0) t.remove();
    if (this.sub && g.line === this.sub.line) this.turn(this.sub, g.line.t / (g.line.secs ? g.line.secs / g.line.rate : g.line.dur));
    if (this.cardSub && this.page) this.turn(this.cardSub, (this.cardSub.t += dt) / this.cardSub.dur);

    this.set('goalprog', s?.type === 'measure' || s?.type === 'rhythm' ? '' : g.progressText());
    if (g.ending && this.c.ended !== true) { this.c.ended = true; $('goaltext').textContent = 'The scene closes'; $('goal').className = ''; }
    this.set('score', fmt(info.score)); this.set('pagetally', info.pages);
    this.set('net', info.net); this.cls($('net'), 'live', info.live);
    this.show('beacon', info.live && info.roster.length > 0);
    if (info.live) $('beacon').firstChild.style.setProperty('--v', info.beacon.toFixed(2));
    const rk = info.roster.join('|');
    if (this.c.roster !== rk) { this.c.roster = rk; this.dirty = true; $('roster').replaceChildren(...info.roster.map(t => el('li', { textContent: t, className: t.endsWith('down') ? 'down' : '' }))); }
    this.show('pingbtn', info.ping); this.show('joinbtn', info.join); if (info.join) this.set('joinbtn', info.join);
    this.data('hp', Math.ceil(p.hp)); this.data('maxhp', p.maxHp); this.data('st', p.st); this.data('flares', p.flares); this.data('charge', Math.floor(p.charge)); this.data('ch', g.scene.ch); this.data('score', info.score);
    this.data('step', g.si); this.data('peers', g.peers.size); this.data('online', info.live ? 1 : 0);

    if ((!g.line && !g.queue.length) || g.line?.note || g.line?.ask) this.show('line', false);
    this.data('voice', g.line?.secs && !g.line.cut ? g.line.voice : ''); this.data('said', g.line ? (g.line.note ? 'page' : g.line.ask ? 'ask' : this.opts.subs === false && g.line.secs ? 'heard' : 'line') : '');
    const backlog = !g.ending && !g.choice && !g.listening && g.line && g.queue.length >= 2 && !g.combat;
    if ((backlog || g.staged) && !document.body.classList.contains('touch')) this.hint('nextline', `${this.k('use')} moves on to the next line.`, 4);
    this.show('skip', (g.ending && g.endT > 0.6) || ((backlog || (g.staged && g.line)) && document.body.classList.contains('touch')));
    this.pieces(g, view);
    this.set('skip', g.ending ? 'Continue ›' : 'Next line ›');
    this.show('down', p.st === 'down'); this.cls(this.root, 'fallen', p.st === 'down');

    // vitals
    const hp = p.hp / p.maxHp;
    if (hp < (this.lastHp ?? 1)) this.lagT = T.barDelayMs / 1000; this.lastHp = hp;
    if (hp > this.lag) this.lag = hp; else if ((this.lagT -= dt) <= 0) this.lag = Math.max(hp, this.lag - T.barDrainPerSec * dt);
    this.bar('hpfill', hp); this.bar('hplag', this.lag); this.bar('chfill', p.charge / T.chargeMax);
    this.cls($('hpbar'), 'low', hp < 0.3); this.cls($('hpbar'), 'boon', p.boon > 0);
    const b = g.bossFoe; this.show('boss', b);
    if (b) { const v = b.hp / b.maxHp; if (this.c.boss !== b.name) { this.c.boss = b.name; $('boss').firstChild.textContent = b.name; this.blag = v; } this.blag = Math.max(v, this.blag - dt * 0.15); this.bar('bossfill', v); this.bar('bosslag', this.blag); }

    // what the next action is
    const tgt = g.target(), d = tgt ? dist(tgt, p) : 1e9;
    const how = tgt?.how && HOW[tgt.how] && d < (tgt.how === 'flash' ? 11 : tgt.how === 'call' ? 7 : 3.5) ? tgt.how : null;
    const hot = how || (s?.seek && tgt && !this.known(g, tgt) && p.callCd <= 0 ? 'call' : null), answer = p.riposte > 0;
    for (const [a] of ABIL) {
      const A = this.ab[a], cool = !!p.carry || (a === 'flash' ? p.charge < T.flashCost && how !== 'flash' && !g.mods.calm : a === 'call' ? p.callCd > 0 && how !== 'call' : a === 'flare' ? p.flares < 1 : false);
      this.cls(A.d, 'cool', cool); this.cls(A.t, 'cool', cool); this.cls(A.d, 'hot', hot === a); this.cls(A.t, 'hot', hot === a);
    }
    if (this.c.answer !== answer) { this.c.answer = answer; const A = this.ab.strike; this.cls(A.d, 'answer', answer); this.cls(A.t, 'answer', answer); A.s.textContent = A.t.firstChild.textContent = answer ? 'Counter' : 'Strike'; }
    if (this.c.fl !== p.flares) { this.c.fl = p.flares; this.ab.flare.s.textContent = `Flare ${p.flares}`; this.ab.flare.t.lastChild.textContent = p.flares; }

    const f = g.focus;
    const on = !f && g.listening && g.line;
    const pr = f ? (f.kind === 'page' ? 'Read the page' : f.label) : on ? 'Next line' : how ? HOW[how][1] : '';
    const pk = pr + (how || '') + (f ? 'f' : on ? 'n' : '');
    if (this.c.prompt !== pk) {
      this.c.prompt = pk; const n = $('prompt');
      this.show('prompt', pr); this.show('t-use', f || on); this.cls(n, 'soft', on); this.cls($('t-use'), 'soft', on);
      if (pr) { n.children[0].textContent = this.label(f || on ? 'use' : HOW[how][0]); ink(n.children[1], pr); }
      if (f || on) $('t-use').firstChild.textContent = pr;
    }
    $('prompt').style.setProperty('--v', p.st === 'use' && p.using?.hold ? (p.useT / p.using.hold).toFixed(2) : 0);

    // choices
    if (g.choice !== this.choice) {
      this.choice = g.choice; this.show('choice', g.choice); document.body.classList.toggle('choosing', !!g.choice);
      if (g.choice) {
        const q = parseLine(g.choice.q); ink($('choiceq'), q.who ? `${q.who}: ${q.text}` : q.text);
        $('choiceopts').replaceChildren(...g.choice.opts.map((o, i) => { const bt = el('button', {}, el('kbd', { textContent: i + 1 }), ink(el('span'), o.label)); bt.onclick = () => this.onPick(i); return bt; }));
        this.onChoice?.(true);
      } else this.onChoice?.(false);
    }

    if (this.dirty || (this.fitT = (this.fitT || 0) - dt) < 0) this.fit();

    // markers are shapes only; the distance sits beside the objective
    const quiet = g.staged || g.framing || g.listening || (s?.type === 'rhythm' && s.on);
    const lead = tgt && !g.ending && !quiet && this.known(g, tgt) && !(s.type === 'fight' && s.wave >= 0) && !(s.type === 'hold' && s.started) && d >= (s.frame ? 2 : s.type === 'lead' ? 8 : 3);
    this.set('goalfar', lead && !(s.type === 'measure' && s.on) ? `${Math.round(d)} m` : '');
    if (!view?.view) return;
    const R = view.R, W = view.canvas.clientWidth, H = view.canvas.clientHeight, o = [0, 0, 0]; let n = 0;
    const mark = (x, y, z, cls) => {
      R.project(x, y, z, o); if (!o[2] || o[0] < 0 || o[0] > W || o[1] < 0 || o[1] > H) return false;
      let m = this.marks[n]; if (!m) { m = this.marks[n] = el('div'); $('marks').append(m); }
      n++; if (m._c !== cls) { m._c = cls; m.className = 'mk ' + cls; }
      m.style.display = ''; m.style.transform = `translate(${o[0] | 0}px,${o[1] | 0}px) translate(-50%,-100%)`; return true;
    };
    for (const pr of g.peers.values()) { mark(pr.x, pr.y + 2.2, pr.z, pr.down ? 'down' : 'peer'); if (pr.down && !pr.told) this.toast(`${pr.name} is down. Reach them to help.`, '#ff8a70'); pr.told = pr.down; }
    let guide = false;
    if (s?.watch && !s.watch.dead && s.seenK > 0) mark(s.watch.x, s.watch.y + 3.4, s.watch.z, s.seenK > 0.5 ? 'watch alarm' : 'watch');
    if (s?.type === 'use' && !quiet) for (const o of g.active(s)) if (o !== tgt && this.known(g, o) && dist(o, p) > 3) mark(o.x, (o.top ?? o.y + 1.2) + 0.5, o.z, 'other ' + o.how);
    if (lead) {
      const y = (tgt.top ?? tgt.y + (tgt.who ? 1.9 : 1.2)) + 0.6;
      if (!mark(tgt.x, y, tgt.z, 'goal ' + (tgt.how || ''))) {
        guide = true;
        const a = Math.atan2(tgt.x - p.x, tgt.z - p.z) - view.cam.yaw, ang = -a - Math.PI / 2; // screen angle
        const gx = W / 2 + Math.cos(ang) * W * 0.42, gy = H / 2 + Math.sin(ang) * H * 0.32, G = $('guide');
        G.style.transform = `translate(${gx | 0}px,${gy | 0}px)`; G.style.setProperty('--a', ang.toFixed(2) + 'rad');
      }
    }
    this.show('guide', guide);
    for (let i = n; i < this.marks.length; i++) this.marks[i].style.display = 'none';
  }
  // When the top edge fills up, lesser things give way so the middle stays clear.
  fit() {
    this.dirty = false; this.fitT = 1;
    const H = innerHeight, W = innerWidth, root = this.root;
    const tall = () => {
      let low = 0;
      for (const id of ['tl', 'tr', 'tc', 'lc', 'br']) { const r = $(id).getBoundingClientRect(); if (r.height && r.top < H * 0.5 && r.right > W * 0.3 && r.left < W * 0.7) low = Math.max(low, r.bottom); }
      return low > H * 0.34;
    };
    let k = 0; root.dataset.fit = 0;
    while (k < 4 && tall()) root.dataset.fit = ++k;
    root.classList.remove('snug');
    if (this.choice && $('choice').getBoundingClientRect().top < H * 0.66) root.classList.add('snug');
  }
  known(g, o) { return !o.seek || (o.seen || 0) > g.t || dist(o, g.p) < T.seekNearM; }

  // The instruments for set pieces.
  pieces(g, view) {
    const s = g.step, p = g.p, work = s?.type === 'rhythm' && s.on;
    this.cls(this.root, 'staged', g.staged); this.cls(this.root, 'aiming', g.framing); this.cls(this.root, 'working', work);
    const piece = g.listening ? 'listen' : g.staged ? 'talk' : g.framing ? 'frame' : work ? 'rhythm' : s?.type === 'measure' && s.on ? 'measure' : p.carry ? 'carry' : s?.watch ? 'sneak' : s?.seek ? 'seek' : '';
    this.data('piece', piece);
    this.show('finder', g.framing); this.show('steady', g.framing); if (g.framing) this.bar('finder', g.framing.t / T.frameSec);
    this.show('rhythm', work);
    if (work) {
      const P = period(s), ph = ((s.clock % P) + P) % P, to = P - ph, near = Math.min(ph, to) * 1000 <= T.beatGoodMs * 0.7 && s.clock > -0.1;
      const r = $('rclose').style; r.setProperty('--s', (1 + to / P * 0.9).toFixed(3)); r.setProperty('--o', (1 - to / P * 0.7).toFixed(2));
      this.cls($('rhythm'), 'now', near);
      const got = Math.floor(s.got + 1e-6); if (this.c.pips !== got + s.i * 100) { this.c.pips = got + s.i * 100; [...$('rpips').children].forEach((c, i) => c.classList.toggle('on', i < got)); }
    }
    let kind = '', label = '', val = '', v = 0;
    if (s?.type === 'measure' && s.on) { kind = s.laser ? 'laser' : 'tape'; label = s.laser ? 'Laser' : 'Tape'; val = plainFeet(feet(s.total * s.k)); v = s.k; }
    else if (s?.watch) { kind = 'watch'; label = s.seen ? 'It is looking' : s.seenK > 0 ? 'Hold still' : 'Unseen'; v = s.seenK; }
    else if (s?.seek && !g.ending) {
      const o = g.target();
      if (o && !this.known(g, o)) {
        const d = dist(o, p); kind = 'seek'; v = clamp(1 - (d - T.seekNearM) / T.seekFarM, 0.05, 1); label = v > 0.7 ? 'Very close' : v > 0.35 ? 'Nearer' : 'Faint';
        $('gneedle').style.setProperty('--a', (-(Math.atan2(o.x - p.x, o.z - p.z) - (view?.cam?.yaw ?? p.yaw))).toFixed(2) + 'rad');
      }
    }
    this.show('gauge', kind); if (!kind) return;
    const G = $('gauge');
    if (this.c.gauge !== kind) { this.c.gauge = kind; G.className = kind; }
    this.set('glabel', label); this.set('gval', val); this.bar('gfill', v);
    if (kind === 'tape') G.style.setProperty('--o', Math.round(-s.total * s.k * 4) + 'px');
  }
}
