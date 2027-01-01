// Maps game events to sound cues: [name, variant, gain, pan, duck].
import { EV } from './room.js';

export function cuesFor(e, v) {
  const d = v.d, n = (e.ex?.v ?? 0);
  switch (e.type) {
    case 'begin': return [['onair', 0, 0.9, 0, 1]];
    case 'ask': {
      const t = e.ex.type;
      if (e.ex.grill) return [['talk', n % 4, 0.5, 0.3]];
      if (t === 'swerve') return [['wobble', 0, 0.9, 0.3], ['talk', n % 4, 0.7, 0.3]];
      if (t === 'bait') return [['whisper', 0, 1, 0.2]];
      if (t === 'chain') return [['chain', 0, 1, 0.2]];
      if (t === 'decoy') return [['decoy', 0, 1, 0]];
      return [['talk', n % 4, 0.9, 0.3]];
    }
    case 'swerve': return [['swerve', 0, 1, 0.3]];
    case 'reveal': return [['click', 0, 0.8, 0]];
    case 'glint': return e.ex.grill ? [] : [['glint', 0, 0.8, 0.2]];
    case 'hit': {
      const k = e.ex.type === 'decoy' ? 1 : e.k, step = Math.max(0, Math.min(10, (d?.streak ?? 1) - 1));
      const out = [['swing', k, 0.8, -0.3], ['hit', n % 3, e.q === 0 ? 0.5 : e.ex.grill ? 0.7 : 0.9, 0.25], ['note', e.ex.grill ? (d.streak % 8) + 2 : step % 11, 0.8, 0]];
      if (e.q === 2 && !e.ex.grill) out.push(['gotcha', 0, 0.9, 0.1, 1]);
      if (!e.ex.grill || n % 3 === 0) out.push(['ouch', n % 3, 0.8, 0.4]);
      return out;
    }
    case 'link': return [['swing', e.k, 0.6, -0.3], ['link', e.i % 4, 1, 0.2]];
    case 'miss': return e.why === 'link' ? [['miss', 0, 0.5, 0]] : [['miss', 0, 0.9, 0, 1], ['smug', n % 2, 0.8, 0.4]];
    case 'nudge': case 'nope': return [['nope', 0, 0.8, 0]];
    case 'fizzle': return [['nope', 0, 0.6, 0]];
    case 'timeout': return [['dodge', 0, 0.9, 0.3]];
    case 'blurt': return [['blurt', 0, 1, 0.2, 1]];
    case 'shield': return [['shield', 0, 1, 0]];
    case 'gasp': return [['warn', 0, 1, 0]];
    case 'rescued': return [['follow', 0, 0.8, 0]];
    case 'streak': return [['streak', 0, 0.9, 0]];
    case 'spawn': return [[e.c.type === 'slip' ? 'spawn' : 'popup', 0, 0.8, e.c.slot % 2 ? -0.4 : 0.5]];
    case 'slip': return [['grab', 0, 1, 0]];
    case 'swat': return [['swat', 0, 1, 0]];
    case 'popped': return [['miss', 0, 0.45, 0]];
    case 'heatFull': return [['ready', 0, 1, 0.3]];
    case 'grill': return [['grill', 0, 1, 0, 1]];
    case 'grillWarn': return [['warn', 0, 0.8, 0]];
    case 'grillEnd': return [['dodge', 0, 0.7, 0]];
    case 'phase2': return [['phase', 0, 1, 0, 1]];
    case 'pinStart': return [['crack', 0, 1, 0, 1]];
    case 'pinMiss': return [['dodge', 0, 1, 0]];
    case 'pinned': return [['pin', 0, 1, 0.2, 1]];
    case 'end': return [[e.won ? 'win' : 'lose', 0, 1, 0, 1]];
    case 'hurry': return [];
    case 'segLocal': return [['swing', e.k, 0.6, -0.3], ['link', e.i % 4, 0.9, 0.2]];
    case 'room': {
      const me = v.seat?.id;
      switch (e.ev) {
        case EV.HIT: return e.a !== me ? [['mate', e.b, 0.8, -0.2]] : [];
        case EV.SEG: return e.a !== me ? [['mate', e.b, 0.8, 0]] : [];
        case EV.FOLLOW: return [['follow', 0, e.a === me || e.b === me ? 1 : 0.4, 0]];
        case EV.SCRUM: return [['chain', 0, 1, 0], ['phase', 0, 0.5, 0]];
        case EV.SCRUMWIN: return [['gotcha', 0, 1, 0, 1], ['streak', 0, 1, 0]];
        case EV.SCRUMFAIL: return [['miss', 0, 0.8, 0]];
        case EV.TAPE: return [['tape', 0, e.a === me ? 1 : 0.5, 0]];
        case EV.FREE: return e.a ? [['snip', 0, e.a === me || e.b === me ? 1 : 0.4, 0]] : [];
      }
      return [];
    }
  }
  return [];
}
