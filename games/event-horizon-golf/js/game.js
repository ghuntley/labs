// One golfer's progress through a hole, plus scoring. No DOM.
import { launch, step, canDrop, requestDrop, defaultClub, canPutt, lieSurface } from './physics.js';
import { RULES, FEEL, SIM } from './tuning.js';

export const POINTS = { perUnder: 100, base: 3, ace: 300, mote: 50, comet: 250, styleCap: 300 };
export const STYLE = {
  sling: { pts: 50, label: 'Slingshot' },
  orbit: { pts: 150, label: 'Full orbit' },
  skim: { pts: 100, label: 'Horizon skim' },
  portal: { pts: 40, label: 'Wormhole' },
  bank: { pts: 40, label: 'Bank shot' },
  gate: { pts: 30, label: 'Boost gate' },
  long: { pts: 80, label: 'Long bomb' },
};

export const maxStrokes = par => Math.min(RULES.strokeCap, par + RULES.overParCap);

export function strokePoints(strokes, par, sunk = true) {
  if (!sunk) return 0;
  return Math.max(0, par + POINTS.base - strokes) * POINTS.perUnder + (strokes === 1 ? POINTS.ace : 0);
}
export const MAX_HOLE_POINTS = (5 + POINTS.base - 1) * POINTS.perUnder + POINTS.ace + 3 * POINTS.mote + POINTS.comet + POINTS.styleCap;

export function scoreName(strokes, par, sunk = true) {
  if (!sunk) return 'Picked up';
  if (strokes === 1) return 'Hole in one!';
  const d = strokes - par;
  return ({ '-4': 'Condor!', '-3': 'Albatross!', '-2': 'Eagle!', '-1': 'Birdie!', 0: 'Par', 1: 'Bogey', 2: 'Double bogey', 3: 'Triple bogey' })[d] || `+${d}`;
}
export const relPar = d => (d === 0 ? 'E' : d > 0 ? `+${d}` : `−${-d}`);

export const LOSS = {
  horizon: ['Spaghettified', 'Past the event horizon. Nothing comes back.'],
  space: ['Lost in the void', 'No anchor holds out there. Land on turf or the lit grid.'],
  orbit: ['Lost in orbit', 'The ball never came down.'],
  jet: ['Vaporised', 'Caught in the pulsar beam.'],
  star: ['Incinerated', 'Too close to the star.'],
};

export function popcount(n) { let k = 0; while (n) { k += n & 1; n >>= 1; } return k; }

export function styleOf(b) {
  const out = [];
  if (b.state === 'lost' || b.club === 1) return out;
  if (b.maxTurn > 5.5) out.push('orbit');
  else if (b.slings > 0 || b.maxTurn > 1.6) out.push('sling');
  if (b.skim) out.push('skim');
  if (b.portals) out.push('portal');
  if (b.boosted) out.push('gate');
  if (b.bounces && (b.state === 'sunk')) out.push('bank');
  if (b.state === 'sunk' && b.dist > 700) out.push('long');
  return out;
}

export class HolePlay {
  constructor(course, { penalty = RULES.penaltyStrokes } = {}) {
    this.c = course;
    this.penalty = penalty;
    this.lie = { x: course.tee.x, y: course.tee.y };
    this.prev = null;
    this.strokes = 0;
    this.got = 0;
    this.style = 0;
    this.comet = false;
    this.done = false;
    this.sunk = false;
    this.ball = null;
    this.shot = null;
    this.lost = 0;
    this.club = defaultClub(course, this.lie.x, this.lie.y);
    this.cap = maxStrokes(course.par);
    this.history = [];
    this.dropBuffer = 0;
  }
  get surface() { return lieSurface(this.c, this.lie.x, this.lie.y); }
  get canPutt() { return canPutt(this.c, this.lie.x, this.lie.y); }
  get points() {
    return strokePoints(this.strokes, this.c.par, this.sunk) + popcount(this.got) * POINTS.mote + this.style + (this.comet ? POINTS.comet : 0);
  }
  get bonus() { return popcount(this.got) * POINTS.mote + this.style; }

  hit(shot) {
    if (this.done || this.ball) return null;
    this.shot = { a: shot.a, p: shot.p, k: shot.k ? 1 : 0, t: shot.t || 0, m: shot.m || 0, s: shot.s ?? -1, got: this.got, comet: !!shot.comet };
    this.from = { ...this.lie };
    this.ball = launch(this.c, this.lie, this.shot);
    this.ball.events = [];
    this.dropBuffer = 0;
    this.strokes++;
    return this.ball;
  }
  drop() { return this.ball ? requestDrop(this.ball) : false; }
  // 'now', 'queued' (pressed just before a drop is allowed) or 'no'.
  pressDrop() {
    const b = this.ball;
    if (!b) return 'no';
    if (this.drop()) { this.dropBuffer = 0; return 'now'; }
    if (b.mode === 'fly' && !b.dropped && b.dropAt < 0) { this.dropBuffer = Math.round(FEEL.dropBufferSec * SIM.stepHz); return 'queued'; }
    return 'no';
  }
  clearBuffer() { this.dropBuffer = 0; }
  get droppable() { return !!this.ball && canDrop(this.ball); }

  // Advance one fixed step; returns the outcome once the ball is done.
  tick() {
    const b = this.ball;
    if (!b) return null;
    if (this.dropBuffer > 0) { this.dropBuffer--; if (this.drop()) this.dropBuffer = 0; }
    step(this.c, b);
    return b.state === 'live' ? null : this.finish();
  }

  finish() {
    const b = this.ball, c = this.c;
    this.ball = null; this.dropBuffer = 0;
    this.shot.s = b.dropped ? b.dropAt : -1;
    const out = { state: b.state, cause: b.cause, ball: b, style: [], gained: 0, motes: 0, from: this.from, shot: this.shot };
    this.history.push({ from: this.from, shot: this.shot });
    if (b.state === 'lost') {
      this.lost++;
      this.strokes = Math.min(this.cap, this.strokes + this.penalty);
      out.penalty = this.penalty;
    } else {
      this.prev = this.from;
      out.motes = popcount(b.got);
      this.got = b.motes;
      out.style = styleOf(b);
      const raw = out.style.reduce((s, k) => s + STYLE[k].pts, 0);
      out.gained = Math.min(raw, POINTS.styleCap - this.style);
      this.style += out.gained;
      if (b.comet && !this.comet) { this.comet = true; out.comet = true; }
      if (b.state === 'sunk') { this.done = this.sunk = true; this.lie = { x: c.cup.x, y: c.cup.y }; }
      else this.lie = { x: b.x, y: b.y };
    }
    if (!this.done && this.strokes >= this.cap) { this.strokes = this.cap; this.done = true; out.capped = true; }
    this.club = defaultClub(c, this.lie.x, this.lie.y);
    out.done = this.done;
    return out;
  }
  concede() {
    if (this.done) return;
    this.ball = null; this.dropBuffer = 0; this.done = true; this.sunk = false; this.strokes = this.cap;
  }
}

export function totals(card, course) {
  let strokes = 0, par = 0, points = 0, played = 0;
  card.forEach((h, i) => { if (!h) return; strokes += h.strokes; par += course[i].par; points += h.points; played++; });
  return { strokes, par, points, played, rel: strokes - par };
}
