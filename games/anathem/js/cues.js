// Maps game events to sounds. Shared by live play and trailer capture.
import { SCALE } from './synth.js';

const STEPS = { stone: 3, grass: 3, wood: 2, snow: 2, sand: 2, metal: 1 };
const semi = i => 2 ** (SCALE[Math.max(0, Math.min(SCALE.length - 1, i))] / 12);

export function cue(g, e, out, rnd = Math.random) {
  const add = (name, gain = 1, rate = 1, duck = 0) => out.push({ name, gain, rate, duck });
  const j = 1 + (rnd() - 0.5) * 0.12;
  switch (e.type) {
    case 'step': { let s = g.L.surface; if (g.ch?.mood === 'winter' && !g.L.indoor) s = 'snow'; const n = STEPS[s]; if (n) add(s + Math.floor(rnd() * n), 0.35, j); break; }
    case 'dash': add('dash', 0.7, j); break;
    case 'refuse': add('refuse', 0.6); break;
    case 'mote': add('mote', 0.5, semi(e.streak - 1)); break;
    case 'lore': add('lore', 0.8); break;
    case 'insight': add('insight', 0.5); break;
    case 'read': add(e.first ? 'claim' : 'read', 0.8, 1, e.first ? 1 : 0); add('page', 0.6); break;
    case 'aread': add('page', 0.6); break;
    case 'closed': add('page', 0.4, 1.2); break;
    case 'rivalClaim': case 'peerClaim': add('rival', 0.6); break;
    case 'power': add(e.key, 0.9, 1, 1); break;
    case 'rivalPower': add(e.key, 0.45, 0.85); break;
    case 'chosen': add('ascend', 1, 1, 1); break;
    case 'phase': if (e.ph === 'study' || e.ph === 'praxis') add('bell', 0.5, 0.75); if (e.ph === 'dialog') add('bigbell', 0.6); if (e.ph === 'brief' || e.ph === 'outro') add('open', 0.7); break;
    case 'gate': add('gate', 0.7, semi(e.i)); break;
    case 'rivalWon': add('rival', 0.8, 0.8); break;
    case 'pick': add('pick', 0.7, semi(e.n * 2)); break;
    case 'deliver': add('deliver', 0.8); break;
    case 'warn': add('warn', 0.5); break;
    case 'impact': { const d = Math.hypot(e.x - g.p.x, e.z - g.p.z); add('impact', Math.max(0.15, 0.8 - d / 25), j); break; }
    case 'hurt': add('hurt', 0.9); break;
    case 'notice': add('notice', 0.7); break;
    case 'caught': add('caught', 0.8); break;
    case 'windup': add('windup', 0.7, e.side < 0 ? 0.9 : 1.15); break;
    case 'vlor': add(e.res === 'perfect' ? 'perfect' : e.res === 'good' ? 'strike' : 'hurt', 0.9, j); break;
    case 'tick': add('tick', 0.5); break;
    case 'note': { if (e.res === 'miss') { add('bad', 0.3); break; } const s = g.P?.def.sound, mel = [0, 2, 4, 3, 4, 6, 7, 4][e.i % 8];
      if (s === 'bell') add('bell', 0.6, semi([0, 2, 4][e.lane] + (e.i % 6 > 2 ? 1 : 0)));
      else if (s === 'chant') { add('chant', 0.6, semi(g.P.lanes === 3 ? [0, 2, 4][e.lane] : mel)); if (g.P.def.act === 'wind') add('drum', 0.7); }
      else add('quill', 0.8, semi(mel)); break; }
    case 'tap': add('tap', 0.5, j); break;
    case 'tone': add('pluck', 0.7, semi([0, 2, 4, 5, 7, 9, 11, 12][e.i % 8])); break;
    case 'good': add('good', 0.7); break;
    case 'bad': add('bad', 0.7); break;
    case 'spark': add('mote', 0.3, 1.5); break;
    case 'lock': add('tap', 0.4, 1.5); break;
    case 'praxisEnd': add(e.score > 0.5 ? 'done' : 'read', 0.8, 1, 1); break;
    case 'ask': add('ask', 0.6); break;
    case 'rivalAnswered': add('tap', 0.5, 0.7); break;
    case 'answer': add(e.ok ? 'right' : 'wrong', 0.8, e.ok ? semi(Math.min(4, e.streak - 1)) : 1, 1); break;
    case 'saved': case 'a_saved': add('foresee', 0.6, 1.3); break;
    case 'end': add(e.won ? 'win' : 'lose', 0.9, 1, 1); break;
    case 'emote': case 'peerJoin': add('mote', 0.4, 0.75); break;
    case 'a_claim': add(e.mine ? 'claim' : 'gate', e.mine ? 0.8 : 0.25, e.f === 1 ? 1 : 1.12); break;
    case 'a_read': if (e.mine) add('read', 0.7); break;
    case 'a_revise': case 'a_misdirect': case 'a_foresee': case 'a_shift': add(e.type.slice(2), e.mine ? 0.9 : 0.3); break;
    case 'a_right': if (e.mine) add('right', 0.8, 1, 1); break;
    case 'a_wrong': if (e.mine) add('wrong', 0.8); break;
    case 'aphase': if (e.ph === 1) add('bigbell', 0.7); if (e.ph === 2) add('ask', 0.7); break;
    case 'aend': add(e.won ? 'win' : 'lose', 0.9, 1, 1); break;
  }
  return out;
}

// Which music suits the moment.
export function moodOf(g) {
  if (!g) return ['theme', 0.5];
  if (g.mode === 'arena') return ['arena', g.v.ph === 1 ? 1 : g.v.ph === 2 ? 0.6 : 0.3];
  const c = g.ch, m = c.mood;
  const song = ['eruption', 'alarm', 'storm'].includes(m) ? 'peril' : g.L.space || c.env === 'hedron' || c.env === 'orb' ? 'cosmos' : ['fire', 'dark', 'night', 'moon', 'rain'].includes(m) || c.id === 20 ? 'night' : c.part >= 6 && c.part <= 8 ? 'road' : 'cloister';
  const lvl = g.ph === 'study' ? (g.reading ? 0.25 : 0.65) : g.ph === 'praxis' ? (g.P.kind === 'rhythm' ? 0.1 : 0.9) : g.ph === 'dialog' ? 0.45 : 0.3;
  return [g.ph === 'dialog' && g.D.duel ? 'arena' : song, lvl];
}
export function ambienceOf(L, look) {
  if (!L) return null;
  if (L.space) return 'space'; if (look.weather === 'rain') return 'rain'; if (look.weather === 'blizzard') return 'storm'; if (look.weather === 'ash') return 'rumble';
  if (L.id === 'foundry' || L.id === 'hedron') return 'hum'; if (L.indoor) return 'room'; if (look.stars) return 'nightair'; if (L.id === 'town') return 'town'; return 'wind';
}
