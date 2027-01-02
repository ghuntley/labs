// Chooses the shots that cover a conversation. Remembers the last few across calls to g.talk, so a run of
// short exchanges in one scene is cut like one scene.
import { TUNE } from './tune.js';
import { dist, flat, random, hash, angle, heading } from './math.js';

const INTIMATE = /^(tender|heartbroken|sad|lonely|guilty|pleading|whisper|hopeful|dreamy|afraid|embarrassed)$/;
const FORCEFUL = /^(furious|shouting|angry|menacing|sinister|determined|panicked|triumphant)$/;
const BROAD = /^(joyful|excited|giddy|showman|singing|pompous|playful|amazed|proud)$/;
const STINGS = /^(furious|shouting|sarcastic|disgusted|menacing|heartbroken|smug|cheeky|surprised)$/;
const ORDER = ['two', 'over', 'medium', 'close', 'over', 'medium', 'two', 'close', 'medium', 'over'];
const SOLO = ['medium', 'close', 'medium'];

// How strongly a line asks to be seen up close, -1..1.
export function intimacy(l) {
  const p = l.power ?? 0.6; let k = (p - 0.6) * 0.8 + (l.key ? 0.6 : 0);
  if (INTIMATE.test(l.mood)) k += 0.6; else if (FORCEFUL.test(l.mood)) k += 0.4; else if (BROAD.test(l.mood)) k -= 0.4;
  return Math.max(-1, Math.min(1, k));
}

export class Director {
  constructor(g) { this.g = g; this.reset(); }
  reset() { this.n = 0; this.last = null; this.at = -99; this.pair = ''; this.axis = null; this.since = 0; this.rand = random(hash(String(this.g.scene?.id || 'x')) ^ (this.g.seed || 0)); this.reacted = -9; }
  // Begin or continue covering a pair.
  open(a, b) {
    const pair = [a?.id, b?.id].sort().join('|');
    if (this.g.clock - this.at > TUNE.coverMemorySec) { this.n = 0; this.last = null; this.axis = null; this.since = 0; }
    else if (pair !== this.pair && b) { this.axis = null; if (this.n > 0) this.since = Math.max(this.since, 3); }
    if (b) this.pair = pair;
  }
  // Whom a lone line is said to: whoever the speaker looks at or last talked with.
  partner(a) {
    const ok = b => b && b !== a && b.eye && !b.gone && b.visible && flat(a.pos, b.pos) < 6;
    if (ok(a.gaze)) return a.gaze;
    if (this.g.clock - this.at > TUNE.coverMemorySec || !this.pair.split('|').includes(a.id)) return null;
    const b = this.g.actor(this.pair.split('|').find(i => i !== a.id)); return ok(b) ? b : null;
  }
  // { kind, then: { at, kind, who } | null } for one line.
  choose(l, a, b, len, o = {}) {
    const r = this.rand, feel = intimacy(l), n = this.n++, last = this.last;
    const gap = b ? flat(a.pos, b.pos) : 0, reach = b ? Math.max(a.h, b.h) : 0;
    const together = b && dist(a.pos, b.pos) <= 6 + reach * 2 && !(Math.max(a.h, b.h) / Math.min(a.h, b.h) > 4 && dist(a.eye, b.eye) > 9);
    const snug = together && (gap < reach * TUNE.twoShotGap * (n === 0 ? 1.25 : 1) || a.info.neck || b.info.neck);
    const faces = (x, y) => Math.abs(angle(heading(x.pos, y.pos) - this.g.cam.facing(x))) < 1.0, mutual = together && (a.info.neck || b.info.neck || (gap < 4.2 && this.g.cam.canOver(a, b) && faces(a, b) && faces(b, a)));
    const lying = /^(lie|sleep|stargaze)/.test(a.stance) || (b && /^(lie|sleep|stargaze)/.test(b.stance));
    let kind = l.shot || (o.shots ? o.shots[(o.i ?? n) % o.shots.length] : null);
    const free = !kind;
    if (free) {
      if (!together) kind = SOLO[n % SOLO.length];
      else kind = ORDER[n % ORDER.length];
      if (snug && n > 0 && this.since >= 4 && feel < 0.5) kind = 'two';
      if (feel > 0.5 && (n > 0 || len > 2.5)) kind = kind === 'two' && n === 0 && snug && feel < 0.8 ? 'two' : r() < 0.6 || !together ? 'close' : 'over';
      else if (feel < -0.25 && kind === 'close') kind = snug && r() < 0.5 ? 'two' : 'medium';
      if (kind === 'two' && !snug) kind = together && !a.info.neck && !b.info.neck ? 'over' : 'medium';
      if (len < 1.6 && kind === 'two' && n > 0) kind = 'medium';
      if (kind === 'over' && !mutual) kind = feel > 0.5 ? 'close' : 'medium';
      if (last && last.who === a && last.kind === kind) kind = kind === 'close' ? 'medium' : kind === 'two' ? 'over' : 'close';
      else if (last && last.who === a && kind === 'over' && last.kind === 'over') kind = 'close';
      if (kind === 'over' && !mutual) kind = 'medium';
    }
    if ((kind === 'over' || kind === 'two') && (!together || (kind === 'over' && Math.max(a.h, b.h) / Math.min(a.h, b.h) > 4))) kind = 'medium';
    if (kind === 'over' && !l.shot && lying) kind = 'medium';
    // A second shot inside a long line.
    let then = null;
    if (free && TUNE.coverSplit && len > TUNE.coverSplitSec) {
      const at = len * (0.45 + r() * 0.15);
      if (together && !lying && STINGS.test(l.mood) && n - this.reacted > 3 && !b.info.neck && len - at > 1.8) { then = { at: Math.max(at, len - 2.6), kind: 'close', who: b, with: a }; this.reacted = n; }
      else then = { at, kind: kind === 'close' ? (together ? 'over' : 'medium') : kind === 'two' ? 'medium' : 'close', who: a, with: b };
      if (then.kind === 'over' && (lying || !mutual)) then.kind = 'medium';
    }
    this.since = kind === 'two' ? 0 : this.since + 1;
    this.last = { who: then?.who || a, kind: then?.kind || kind }; this.at = this.g.clock + len;
    return { kind, then, feel };
  }
}
