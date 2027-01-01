// In-race interface: score, prompts, callouts, Iffy's heckling.
import * as THREE from 'three';
import { T } from './tuning.js';
import { CUP } from './cup.js';
import { icon } from './gfx/icons.js';
import { mult, nextChain, chainWindow, isMoment } from './sim.js';
import { standings, field } from './race.js';
import { PRAISE, HELPERS, BUTTONS, TRAP_LINES, IFFY_LINES, OVERTHINK, PERKS, SKINS, DISTRICTS } from './content.js';
import { clamp } from './rng.js';

export const $ = id => document.getElementById(id);
export const fmt = n => Math.round(n).toLocaleString('en-US');
export const ordinal = n => n + ([11, 12, 13].includes(n % 100) ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
export const clock = t => { t = Math.max(0, Math.ceil(t)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const pick = l => l[Math.floor(Math.random() * l.length)];
const V3 = new THREE.Vector3();

const VERBS = { gap: ['SEND IT!', 'up', 'go'], wall: ['SMASH!', 'smash', 'go'], pins: ['STRIKE!', 'smash', 'go'], doors: ['PICK ONE!', 'door', 'go'], ride: ['RIDE IT!', 'wheel', 'ride'] };
const CONS = ['might look silly', 'crosswind (probably)', 'didn’t stretch', 'what will the group chat say', 'gravity: still on', 'no feasibility study', 'Mercury in retrograde', 'forgot a form', 'is this brand-aligned?', 'left the oven on?'];
const HIT_WHY = { wall: 'Press SEND to smash walls', hurdle: 'Hop the low barriers', block: 'Steer around the heavy stuff', crosser: 'Watch the crossing traffic', roller: 'Sidestep rolling things', stamp: 'Leave the red target!' };

export class Hud {
  constructor(view, input, prefs) {
    this.view = view; this.input = input; this.prefs = prefs;
    this.el = {}; for (const n of document.querySelectorAll('#hud [id], #tint, #tags, #t-send, #hud')) this.el[n.id] = n;
    this.cache = {}; this.tags = new Map(); this.timers = [];
  }
  set(id, v, prop = 'textContent') { const k = id + prop; if (this.cache[k] !== v) { this.cache[k] = v; if (prop === 'w') this.el[id].style.width = v; else if (prop === 'hidden') this.el[id].hidden = v; else this.el[id][prop] = v; } }
  after(sec, fn) { this.timers.push({ t: this.now + sec, fn }); }

  reset(race) {
    this.race = race; this.now = 0; this.timers = []; this.cache = {}; this.shown = race.me.score; this.bumpAt = -1; this.lag = race.me.vibes; this.lagWait = 0; this.bossLag = 1;
    this.hurt = 0; this.slow = 0; this.holdUntil = 0; this.iffyNext = 6; this.hintT = 0; this.taught = this.taught ?? new Set(); this.promptFor = null; this.sayUntil = 0; this.quipAt = -9; this.lastVibes = race.me.vibes;
    for (const id of ['pops', 'feed', 'toasts', 'tags', 'h-perks', 'board', 'track-dots']) this.el[id].replaceChildren();
    for (const id of ['prompt', 'banner', 'count', 'bubble', 'thoughts', 'hint', 'caption', 'boss', 'h-combo']) this.el[id].hidden = true;
    this.el.thoughts.querySelectorAll('.eq').forEach(n => n.remove());
    this.tags.clear(); this.dots = new Map();
    document.body.classList.remove('full');
    for (const p of race.me.perks) this.addPerk(p);
  }
  addPerk(p) { const i = document.createElement('i'); i.innerHTML = icon(PERKS[p].icon); i.title = PERKS[p].name; this.el['h-perks'].append(i); }

  // ------------------------------------------------------------ callouts
  pop(text, { kind = '', sub = '', pts = 0, hold = 0 } = {}) {
    const box = this.el.pops;
    // Headline moments keep the stage; lesser callouts move to the side.
    if (!hold && this.now < this.holdUntil) { this.feed(text, pts); return; }
    this.holdUntil = this.now + hold;
    for (const o of [...box.children]) { if (o.classList.contains('gone')) o.remove(); else { o.classList.add('gone'); this.after(0.15, () => o.remove()); } }
    const d = document.createElement('div'); d.className = `pop ${kind}`;
    const b = document.createElement('b'); b.textContent = text; d.append(b);
    if (pts) { const e = document.createElement('em'); e.textContent = `+${fmt(pts)}`; d.append(e); }
    if (sub) { if (pts) d.append(document.createElement('br')); const s = document.createElement('span'); s.textContent = sub; d.append(s); }
    box.append(d); this.after(1.3, () => d.remove());
    if (!this.el.banner.hidden && (kind === 'mega' || kind === 'bad' || this.now > this.bannerEnd - 2.2)) this.el.banner.hidden = true;
  }
  feed(text, pts) {
    const d = document.createElement('div'); d.textContent = text + ' ';
    if (pts) { const b = document.createElement('b'); b.textContent = `+${fmt(pts)}`; d.append(b); }
    this.el.feed.prepend(d); while (this.el.feed.children.length > 4) this.el.feed.lastChild.remove();
    this.after(1.3, () => d.remove());
  }
  toast(text) { const d = document.createElement('div'); d.textContent = text; this.el.toasts.append(d); while (this.el.toasts.children.length > 3) this.el.toasts.firstChild.remove(); this.after(3.2, () => d.remove()); }
  banner(kicker, title, sub) {
    this.el.pops.replaceChildren();
    const b = this.el.banner; this.el['b-kicker'].textContent = kicker; this.el['b-title'].textContent = title; this.el['b-sub'].textContent = sub;
    b.hidden = true; void b.offsetWidth; b.hidden = false; this.bannerEnd = this.now + 3;
  }
  count(n) { const c = this.el.count; c.hidden = false; c.className = ''; c.textContent = n > 0 ? n : 'SEND IT!'; c.style.fontSize = n > 0 ? '' : 'min(6em, 15vw)'; void c.offsetWidth; c.className = n > 0 ? 'n' : 'go'; this.countEnd = this.now + 0.95; }
  caption(text) { if (!this.prefs.captions) return; this.el.caption.textContent = `[${text}]`; this.el.caption.hidden = false; this.capEnd = this.now + 1.8; }
  restartAnim(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }

  hint(id, html, dur = 3.2, force = false) {
    if (!this.prefs.hints || (this.taught.has(id) && !force) || this.quiet) return false;
    this.taught.add(id); this.el.hint.innerHTML = html; this.el.hint.hidden = false; this.hintT = this.now + dur; return true;
  }
  key(a = 'send') { const l = this.input.label(a); return this.input.device === 'touch' ? (a === 'send' ? '<b>SEND IT!</b>' : 'the arrows') : `<kbd>${l}</kbd>`; }

  // Iffy heckles, but not too often.
  iffy(kind, mood = 'worry', force = false, dur = 2.4) {
    if (this.quiet || (!force && this.now < this.iffyNext)) return;
    const lines = IFFY_LINES[kind]; let line = pick(lines); if (line === this.lastLine) line = lines[(lines.indexOf(line) + 1) % lines.length];
    this.lastLine = line; this.iffyNext = this.now + 9 + Math.random() * 5; this.sayUntil = this.now + dur;
    this.el['bubble-t'].textContent = line; this.el.bubble.hidden = false; this.restartAnim(this.el.bubble, 'in');
    this.view.say(mood, dur); this.onIffy?.(mood);
  }

  onEvent(e) {
    const race = this.race, me = race.me;
    if (e.type === 'count') { if (e.n >= 1 && e.n <= 3) this.count(e.n); return; }
    if (e.type === 'go') { this.count(0); this.after(1.0, () => this.legBanner(me.leg)); this.after(0.6, () => { if (!this.hint('steer', this.input.device === 'touch' ? 'Steer with your left thumb. Grab the sparks!' : `Steer with ${this.key('left')} ${this.key('right')} and grab the sparks`, 2.4)) this.after(3, () => this.iffy('start')); }); return; }
    if (e.type === 'crown') { if (e.by && e.by !== me && Math.abs(e.by.s - me.s) < 150) this.toast(`${e.by.name} snatched a crown`); return; }
    if (e.type === 'bossDown') { this.pop('IFFY BURST!', { kind: 'mega', pts: e.pts, sub: 'Forecast: sunny', hold: 1.1 }); this.after(1.2, () => this.iffy('beaten', 'happy', true, 3)); return; }
    if (e.r !== me) return;
    const D = DISTRICTS[me.leg];
    switch (e.type) {
      case 'call': {
        const t = e.thing;
        if (t.type === 'gap') this.hint(t.kickHalf < 50 ? 'kick' : 'gap', t.kickHalf < 50 ? 'Line up with the <b>orange ramp</b> for a fearless send' : `Gap ahead! Hit ${this.key()} right away. Don’t think!`);
        if (t.type === 'wall') this.hint('wall', `Red tape means smashable. Hit ${this.key()}!`);
        if (t.type === 'doors') this.hint('doors', 'Every door is the right door. Just pick one fast!');
        if (t.type === 'ride') this.hint('ride', 'Grab a ride and plough through everything');
        if (t.mega) this.el.banner.hidden = true;
        else if (Math.random() < 0.25) this.iffy('warn', 'worry', false, 1.6);
        break;
      }
      case 'send': {
        this.el.thoughts.hidden = true;
        const g = e.grade, t = e.thing;
        if (e.twitchy) this.feed('Too twitchy for Fearless!');
        let sub = '';
        if (e.kind === 'doors') sub = g === 'waffled' ? 'You compared them. Twice.' : `${D.doors[t.set][e.lane]}: ${e.prize}`;
        if (e.kind === 'gap' && g !== 'late' && g !== 'waffled') { const h = HELPERS[this.view.helperKind({ grade: g, gap: t }, 3)]; if (this.now - this.quipAt > 5 || g === 'scrappy') { sub = h.quip; this.quipAt = this.now; } }
        if (e.kind === 'ride') sub = 'Borrowed. Indefinitely.';
        if (t.mega && g !== 'late') this.pop(t.final ? 'FINAL SEND!!' : 'MEGA SEND!!', { kind: 'mega', pts: e.pts, sub: D.mega.split(': ')[1] });
        else if (g === 'waffled') this.pop('TOO MUCH COMPARING', { kind: 'bad', sub });
        else this.pop(pick(PRAISE[g]), { kind: { fearless: 'top', sent: '', scrappy: 'meh', late: 'meh' }[g], pts: e.pts, sub: sub || (g === 'late' ? 'Next time, skip the thinking' : '') });
        if (g === 'fearless' && Math.random() < 0.3) this.after(0.5, () => this.iffy('shocked', 'shock'));
        if (e.kind === 'gap' && g !== 'late') this.after(0.25, () => this.hint('air', `In the air, hit ${this.key()} when the rings meet`));
        break;
      }
      case 'chain': { const h = HELPERS[this.view.helperKind(me.flight ?? { grade: 'sent', gap: { leg: me.leg, helper: 0 } }, e.chain.i)]; this.pop(e.perfect ? 'PERFECT!' : pick(['BOING!', 'YOINK!', 'NICE CATCH!', 'WHEEE!']), { kind: 'air', pts: e.pts, sub: h?.name }); break; }
      case 'chainMiss': if (e.early) this.feed('Too eager', e.pts); break;
      case 'smash': if (e.pts) this.feed(e.thing.type === 'pins' ? `Strike! ${e.thing.n} forms filed` : 'Smashed', e.pts); break;
      case 'plough': this.feed('Ploughed', e.pts); break;
      case 'near': this.feed('Close one!', e.pts); break;
      case 'vault': this.feed('Hurdled', e.pts); break;
      case 'land': if (e.mega && !e.gap.final) this.after(0.3, () => this.legBanner(Math.min(3, e.gap.leg + 1))); break;
      case 'hit': this.hurt = 1; this.pop(pick(['OOF!', 'BONK!', 'DENIED!', 'YOWCH!']), { kind: 'bad', sub: HIT_WHY[e.kind] }); if (Math.random() < 0.5) this.after(0.4, () => this.iffy('smug', 'smug')); break;
      case 'bump': this.feed('Tangled in paperwork'); this.hint('pins', `Hit ${this.key()} to bowl through the clerks`); break;
      case 'trap': this.hurt = 0.6; this.pop('STUCK!', { kind: 'bad', sub: pick(TRAP_LINES) }); break;
      case 'queue': this.pop('PLEASE HOLD', { kind: 'meh', sub: 'Smashing through is quicker' }); break;
      case 'shield': this.feed('Bubble wrap saved you'); break;
      case 'comboLost': this.feed('Combo dented'); break;
      case 'combo': this.restartAnim(this.el['h-combo'], 'bump'); this.feed(`Combo ×${e.mult}!`); break;
      case 'stampWarn': this.hint('stamp', 'Red target = incoming stamp. Steer out of it!'); break;
      case 'stall': this.think(e.thing); break;
      case 'waffle': this.feed('Waffling…'); this.iffy('waffle', 'smug', true, 1.8); break;
      case 'fumble': this.el.thoughts.hidden = true; this.pop('OVERTHOUGHT IT', { kind: 'bad', sub: e.thing.type === 'gap' ? 'Carried across by one tired pigeon' : 'Processed through the proper channels' }); break;
      case 'button': this.pop('YOU PRESSED IT!', { kind: 'top', pts: e.pts, sub: BUTTONS[e.thing.label] }); break;
      case 'gold': this.pop('CROWN GRABBED!', { kind: 'gold', pts: e.pts }); break;
      case 'perk': this.addPerk(e.perk); this.pop(PERKS[e.perk].name.toUpperCase(), { kind: 'team', sub: PERKS[e.perk].text }); break;
      case 'pad': this.feed('Boost!'); break;
      case 'full': this.pop('FULL SEND!!!', { kind: 'mega', sub: 'Unstoppable · double glory', hold: 1 }); this.after(1.3, () => this.iffy('full', 'shock', true)); break;
      case 'fullEnding': this.feed('Full Send ending…'); break;
      case 'snap': this.feed('Snapped out of it!'); break;
      case 'train': this.feed(`Send train with ${e.mate?.name ?? 'a rival'}`, e.pts); break;
      case 'shove': this.feed(`Shoved ${e.mate?.name ?? 'a rival'} into action`, e.pts); break;
      case 'shoved': this.el.thoughts.hidden = true; this.feed('A rival shoved you in. Rude. Helpful.'); break;
      case 'bossHit': if (race.boss.hp > 0) this.feed('Iffy rattled!'); break;
      case 'finish': this.el.thoughts.hidden = true; this.el.prompt.hidden = true; this.el.hint.hidden = true; this.pop(me.place === 1 ? 'FIRST ACROSS!' : 'FINISHED!', { kind: 'mega', pts: me.finishPts, sub: `${ordinal(me.place)} over the line`, hold: 3 }); break;
    }
  }
  legBanner(i) {
    if (this.bannered === `${i}` && this.bannerRace === this.race) return;
    this.bannered = `${i}`; this.bannerRace = this.race;
    const D = DISTRICTS[i]; this.banner(i === 3 ? 'FINAL LEG' : `LEG ${i + 1} OF 4`, D.name, D.sub);
    if (i === 3) this.after(3, () => this.iffy('boss', 'angry', true, 2.6));
    if (i === 1) this.after(0.5, () => this.hint('perk', 'Steer through a perk. Any perk. Choosing is free.'));
  }
  think(t) {
    const th = this.el.thoughts; th.hidden = false; this.el.bubble.hidden = true; this.sayUntil = 0;
    this.el['th-title'].textContent = t.type === 'gap' ? pick(['Hmm. Is this gap… safe?', 'Let me think about this.', 'Wait. Wait wait wait.']) : pick(['Should I fill in a form?', 'Is smashing allowed?', 'Let me read the policy.']);
    this.el['th-calc'].textContent = pick(IFFY_LINES.stall);
    const cons = [...CONS].sort(() => Math.random() - 0.5).slice(0, 5);
    this.el['th-con'].textContent = '';
    cons.forEach((c, i) => this.after(i * 0.22, () => { this.el['th-con'].textContent += (i ? '\n' : '') + '• ' + c; }));
    for (let i = 0; i < 9; i++) this.after(i * 0.16, () => {
      if (th.hidden) return;
      const s = document.createElement('span'); s.className = 'eq'; s.textContent = pick(OVERTHINK);
      const side = i % 2 ? 1 : -1; s.style.left = `${50 + side * (14 + Math.random() * 24)}%`; s.style.top = `${48 + Math.random() * 30}%`; s.style.setProperty('--r', `${side * 12}deg`);
      th.append(s); this.after(1.8, () => s.remove());
    });
  }

  // ------------------------------------------------------------ per frame
  update(dt) {
    const race = this.race; if (!race) return;
    const me = race.me, E = this.el;
    this.now += dt;
    if (this.timers.length) { const due = this.timers.filter(t => t.t <= this.now); if (due.length) { this.timers = this.timers.filter(t => t.t > this.now); due.forEach(t => t.fn()); } }
    if (!E.banner.hidden && this.now > this.bannerEnd) E.banner.hidden = true;
    if (!E.count.hidden && this.now > this.countEnd) E.count.hidden = true;
    if (!E.hint.hidden && this.now > this.hintT) E.hint.hidden = true;
    if (!E.caption.hidden && this.now > this.capEnd) E.caption.hidden = true;

    // score rolls up
    const diff = me.score - this.shown;
    if (diff > 0) { if (diff > 150 && this.now - (this.bumpAt ?? -1) > 0.3) { this.bumpAt = this.now; this.restartAnim(E['h-score'], 'bump'); } this.shown = Math.min(me.score, this.shown + Math.max(diff * Math.min(1, dt * 9), 60 * dt + 1)); } else this.shown = me.score;
    this.set('score', fmt(this.shown));
    const m = mult(me);
    this.set('h-combo', me.combo < 2, 'hidden'); this.set('mult', `×${m}`); this.set('combo', `${me.combo} in a row`);

    // vibes, with a trailing bar for losses
    const v = me.vibes;
    if (v < this.lastVibes - 2) this.lagWait = 0.45;
    this.lastVibes = v;
    if (v >= this.lag) this.lag = v; else if ((this.lagWait -= dt) < 0) this.lag = Math.max(v, this.lag - 60 * dt);
    this.set('vibes-fill', `${v.toFixed(1)}%`, 'w'); this.set('vibes-lag', `${this.lag.toFixed(1)}%`, 'w');
    const lvl = me.full > 0 ? 'full' : v < T.vibesLow ? 'low' : v >= T.vibesHigh ? 'high' : 'mid';
    if (E.vibes.dataset.l !== lvl) { E.vibes.dataset.l = lvl; document.body.classList.toggle('full', lvl === 'full'); }
    this.set('vibes-name', me.full > 0 ? 'FULL SEND' : 'VIBES');
    this.set('vibes-word', me.full > 0 ? `${Math.ceil(me.full)}` : { low: 'WOBBLY', mid: 'CRUISING', high: 'ON FIRE' }[lvl]);

    this.hurt = Math.max(0, this.hurt - dt * 2.2);
    const fl = this.prefs.flash;
    E.tint.style.setProperty('--hurt', (this.hurt * fl).toFixed(2));
    E.tint.style.setProperty('--glow', ((me.full > 0 ? 0.5 : me.flight?.gap.mega && me.state === 'fly' ? 0.35 : 0) * fl).toFixed(2));

    this.prompt(me);
    E.hud.classList.toggle('air', !!me.flight);
    this.slow -= dt;
    if (this.slow <= 0) { this.slow = 0.2; this.standings(); }
    this.set('track-fill', `${(clamp(me.s / race.course.length, 0, 1) * 100).toFixed(1)}%`, 'w');
    for (const r of field(race)) { const d = this.dots.get(r.id); if (d) d.style.left = `${(clamp(r.s / race.course.length, 0, 1) * 100).toFixed(1)}%`; }

    // boss bar
    const bossOn = me.leg === CUP.legs - 1 && race.boss.max > 0 && (race.boss.hp > 0 || this.bossLag > 0.01) && !me.finished;
    this.set('boss', !bossOn, 'hidden');
    if (bossOn) { const k = race.boss.hp / race.boss.max; this.bossLag = k > this.bossLag ? k : Math.max(k, this.bossLag - dt * 0.35); this.set('boss-fill', `${k * 100}%`, 'w'); this.set('boss-lag', `${this.bossLag * 100}%`, 'w'); }

    if (me.state !== 'stall' && !E.thoughts.hidden) E.thoughts.hidden = true;
    this.labels(dt);
    this.lookAhead(me);
  }

  lookAhead(me) {
    if (!this.prefs.hints || this.quiet || me.finished) return;
    const th = me.course.things;
    for (let i = me.cursor; i < th.length && th[i].s < me.s + 55; i++) {
      const t = th[i]; if (t.s < me.s + 15) continue;
      if (t.type === 'hurdle') this.hint('hurdle', `Tap ${this.key()} to hop low barriers`);
      else if (t.type === 'trap') this.hint('trap', 'Purple patches are meetings. Steer clear!');
      else if (t.type === 'block') this.hint('block', 'Heavy purple stuff won’t smash. Go around.');
      else if (t.type === 'gold') this.hint('gold', 'Golden crown! First racer there keeps it');
      else if (t.type === 'button') this.hint('button', 'A big red button. You know what to do.');
      else if (isMoment(t)) break;
    }
  }

  prompt(me) {
    const E = this.el; let k = null, verb = '', ic = 'up', fill = 0, id = null;
    if (!me.finished && this.race.t > 0) {
      if (me.state === 'stall' && me.stall.counted) { k = 'late'; verb = 'JUST GO!'; ic = 'bolt'; fill = 1 - me.st / T.stallMaxSec; id = 'stall'; }
      else if (me.state === 'fly') { const c = nextChain(me); if (c && c.at - me.flight.t < 0.6) { k = 'air'; verb = c.at - me.flight.t <= chainWindow(me).good ? 'NOW!' : 'GRAB…'; ic = 'star'; id = c; } }
      else if (me.target && (me.state === 'run' || me.state === 'hop') && !(me.full > 0)) {
        const t = me.target, win = t.type === 'doors' ? T.doorWindowSec : T.windowSec, since = me.t - (me.seen.get(t.id) ?? me.t);
        [verb, ic, k] = VERBS[t.type]; id = t; fill = clamp(1 - since / win, 0, 1);
        if (t.mega) verb = t.final ? 'FINAL SEND!' : 'MEGA SEND!';
        if (!me.locked) { k = 'steer'; const left = t.x < me.x; verb = 'GET IN LANE'; ic = left ? 'left' : 'right'; }
      }
    }
    this.set('prompt', !k, 'hidden');
    E['t-send'].classList.toggle('hot', !!k && k !== 'steer');
    if (!k) { this.promptFor = null; return; }
    if (E.prompt.dataset.k !== k) E.prompt.dataset.k = k;
    this.set('p-verb', verb); this.set('p-key', k === 'steer' ? '' : this.input.label('send'));
    if (this.cache.ic !== ic) { this.cache.ic = ic; E['p-icon'].innerHTML = icon(ic); }
    if (this.promptFor !== id) { this.promptFor = id; this.restartAnim(E.prompt, 'on'); }
    E['p-fill'].style.transform = `scaleX(${clamp(fill, 0, 1).toFixed(3)})`;
    const fresh = me.target && k !== 'late' && k !== 'air' && me.t - (me.seen.get(me.target.id) ?? 0) < T.fearlessSec;
    E['p-fill'].style.background = fresh ? '#ff4b6e' : '#fff';
  }

  standings() {
    const race = this.race, me = race.me, tab = standings(race), i = tab.findIndex(r => r.me);
    this.place = i + 1;
    this.set('place', ordinal(i + 1)); this.set('field', `of ${tab.length}`);
    this.set('leg', DISTRICTS[me.leg].name);
    const left = race.endAt - Math.max(0, race.t), hurry = left < 30 && !me.finished;
    this.set('clock', hurry ? `HURRY ${clock(left)}` : clock(Math.floor(Math.max(0, me.finished ? me.finishAt : race.t))));
    this.el.clock.classList.toggle('hurry', hurry);
    const rows = tab.slice(0, 5).map((r, j) => [r, j]); if (i >= 5) rows[4] = [tab[i], i];
    const sig = rows.map(([r, j]) => `${r.id}${r.score}${j}`).join();
    if (sig !== this.cache.sig) {
      this.cache.sig = sig;
      this.el.board.replaceChildren(...rows.map(([r, j]) => {
        const li = document.createElement('li'); li.className = (r.me ? 'me' : '') + (r.remote ? ' live' : '');
        const d = document.createElement('i'); d.style.background = r.me ? '#ff4b6e' : SKINS[r.r.skin % 8].suit;
        const n = document.createElement('span'); n.textContent = `${j + 1}. ${r.name}`; const b = document.createElement('b'); b.textContent = fmt(r.score);
        li.append(d, n, b); return li;
      }));
    }
    const ids = new Set();
    for (const r of tab) { ids.add(r.id); if (!this.dots.has(r.id)) { const d = document.createElement('i'); d.className = r.me ? 'me' : r.remote ? 'live' : ''; d.style.background = SKINS[r.r.skin % 8].suit; this.dots.set(r.id, d); this.el['track-dots'].append(d); } }
    for (const [id, d] of this.dots) if (!ids.has(id)) { d.remove(); this.dots.delete(id); }
  }
  net(state, n) {
    const txt = { off: '', joining: 'Finding rivals…', waiting: 'Live race ending · joining next', offline: 'Offline · racing bots', live: n > 1 ? `LIVE · ${n} players` : 'LIVE · waiting for rivals' }[state] ?? '';
    this.el.net.hidden = !txt; this.el.net.textContent = txt; this.el.net.dataset.s = state;
  }

  say(r, text) { const t = this.tag(r); t.say = text; t.until = this.now + 2; }
  tag(r) { let t = this.tags.get(r.id); if (!t) { t = { el: document.createElement('div'), txt: '' }; t.el.className = 'tag'; t.el.style.setProperty('--c', SKINS[r.skin % 8].suit); this.el.tags.append(t.el); this.tags.set(r.id, t); } return t; }
  labels() {
    const race = this.race, me = race.me, view = this.view, o = {};
    const seen = new Set(), boxes = [];
    const order = field(race).filter(r => r === me || this.tags.get(r.id)?.until > this.now || r.s > me.s).sort((p, q) => (!!q.remote - !!p.remote) || p.s - q.s);
    for (const r of order) {
      const a = view.actors.get(r.id); let t = this.tags.get(r.id);
      const saying = t && t.until > this.now;
      if (!a || (r === me && !saying)) continue;
      const d = r.s - me.s;
      if (!saying && (d < 1 || d > (r.remote ? 160 : 70) || this.quietTags)) continue;
      if (!a.c.root.visible) continue;
      view.project(V3.set(a.pos.x, a.pos.y + 2.9, a.pos.z), o);
      if (!o.on) continue;
      if (!saying && (boxes.length >= 3 || (me.flight && !r.remote) || boxes.some(b => Math.abs(b[0] - o.x) < 110 && Math.abs(b[1] - o.y) < 24))) continue;
      boxes.push([o.x, o.y]);
      t ??= this.tag(r); seen.add(r.id);
      const stalled = r.remote ? r.pose === 'stall' : r.state === 'stall';
      const txt = saying ? t.say : stalled ? `${r.name} · hmm…` : r.name;
      if (txt !== t.txt) { t.txt = txt; t.el.textContent = txt; t.el.className = `tag${r.remote ? ' live' : ''}${saying ? ' say' : ''}`; }
      t.el.style.transform = `translate(${o.x.toFixed(1)}px, ${o.y.toFixed(1)}px) translate(-50%, -100%)`;
      t.el.style.opacity = saying ? 1 : clamp(1.4 - d / 60, r.remote ? 0.7 : 0.35, 1).toFixed(2);
      t.el.hidden = false;
    }
    for (const [id, t] of this.tags) if (!seen.has(id)) t.el.hidden = true;

    const b = this.el.bubble;
    if (!b.hidden) {
      if (this.now > this.sayUntil || me.finished) { b.hidden = true; return; }
      const p = view.iffy.root.position; view.project(V3.set(p.x, p.y + 0.9, p.z), o);
      const w = b.offsetWidth, h = b.offsetHeight, side = view.iffyA.side ?? 1;
      let x = o.x + (side > 0 ? 30 : -w - 30), y = o.y - h - 6;
      if (!o.on || view.iffyA.show < 0.05) { x = this.bx ?? innerWidth * 0.6; y = this.by ?? innerHeight * 0.3; }
      x = clamp(x, 10, innerWidth - w - 10); y = clamp(y, 90, innerHeight - h - 120);
      this.bx = x; this.by = y;
      b.style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px)`;
    }
  }
}
