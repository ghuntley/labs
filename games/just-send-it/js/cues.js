// Which sounds answer which game events. Shared by live play and capture.
// Each cue: [sound, volume, semitones, delaySec]. `caption` describes
// important sounds for players with the sound off.
import { penta } from './synth.js';

export const CAPTIONS = { warn: 'Whistle: stamp incoming!', thunder: 'Thunder rumbles', full: 'Crowd roars: Full Send!', bossDown: 'Iffy pops like a balloon', go: 'Starting horn', stamp: 'THOOM. Stamp lands', count: 'Countdown beep', skid: 'Screeching stop' };

export function cuesFor(e, st) {
  const c = [];
  const add = (n, v = 1, semi = 0, delay = 0) => c.push([n, v, semi, delay]);
  switch (e.type) {
    case 'count': if (e.n > 0 && e.n <= 3) add('count'); break;
    case 'go': add('go'); add('crowd', 0.7); break;
    case 'hop': add('hop', 0.7); break;
    case 'land': if (e.big) { add('bigland', e.mega ? 1 : 0.7); if (e.mega) add('crowd', 0.8); } else add('land', 0.6); break;
    case 'spark': {
      st.streak = e.r.t - (st.sparkAt ?? -9) < 0.7 ? Math.min(10, (st.streak ?? 0) + 1) : 0; st.sparkAt = e.r.t;
      add('spark', 0.55, penta(st.streak) - 5); break;
    }
    case 'call': add('call', 0.7); break;
    case 'send':
      if (e.grade === 'fearless') add('fearless', 0.9); else if (e.grade === 'sent') add('send', 0.85); else add('weak', 0.8);
      if (e.kind === 'doors' && e.grade !== 'waffled') { add('door', 0.8, 0, 0.08); if (e.grade === 'fearless') add('crowd', 0.5, 0, 0.1); }
      if (e.kind === 'ride') add('ride', 0.9);
      if (e.grade === 'waffled') add('trap', 0.7);
      break;
    case 'launch': if (e.thing.mega) { add('mega', 1); add('cheer', 0.8); } else add('launch', e.grade === 'late' ? 0.4 : 0.75); break;
    case 'chain': add('chain', 0.85, penta(e.n * 2 - 2)); if (e.perfect) add('perfect', 0.7, penta(e.n - 1)); break;
    case 'chainMiss': add('miss', e.early ? 0.8 : 0.5); break;
    case 'flourish': add('swish', 0.6); break;
    case 'smash': if (e.thing.type === 'pins') { add('strike', 0.9); if (!e.thing.loose) add('crowd', 0.45, 0, 0.15); } else add('smash', 0.95); break;
    case 'plough': add('smash', 0.5, 3); break;
    case 'hit': add('hit', 0.9); break;
    case 'bump': add('bump', 0.9); break;
    case 'trap': add('trap', 0.9); break;
    case 'queue': add('miss', 0.8, -5); break;
    case 'shield': add('shield'); break;
    case 'near': add('near', 0.8); break;
    case 'vault': add('near', 0.7, 5); add('spark', 0.4, 7); break;
    case 'stampWarn': add('warn', 0.7); break;
    case 'stamp': add('stamp', 0.6); break;
    case 'stall': add('skid', 0.9); add('think', 1, 0, 0.3); break;
    case 'waffle': add('think', 1, 3); break;
    case 'fumble': add('fumble', 0.9); break;
    case 'button': add('button', 1); add('crowd', 0.8, 0, 0.2); break;
    case 'gold': add('gold', 0.9); break;
    case 'perk': add('perk', 0.9); break;
    case 'pad': add('boost', 0.8); break;
    case 'dismount': add('swish', 0.8, -5); break;
    case 'combo': add('combo', 0.7, (e.mult - 2) * 2, 0.15); break;
    case 'full': add('full', 1); add('crowd', 0.8, 0, 0.4); break;
    case 'fullEnding': add('tick', 1); add('tick', 1, 0, 0.5); add('tick', 1, 3, 1); add('tick', 1, 3, 1.5); break;
    case 'fullEnd': add('fullEnd', 0.8); break;
    case 'bossHit': add('bossHit', 0.55, 0, 0.1); break;
    case 'bossDown': add('bossDown', 1); break;
    case 'leg': if (e.leg === 3) add('thunder', 0.9, 0, 0.3); break;
    case 'train': case 'shove': case 'shoved': add('team', 0.8, 0, 0.1); break;
    case 'snap': add('perk', 0.6, -3); break;
    case 'finish': add('finish', 1); add('crowd', 1); break;
  }
  return c;
}
// Cues big enough to duck the music under.
export const DUCK = new Set(['fearless', 'smash', 'hit', 'mega', 'full', 'button', 'finish', 'bossDown', 'gold', 'fumble', 'stamp']);
