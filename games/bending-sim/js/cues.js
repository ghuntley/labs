// Maps battle events to sounds: [name, gain, minGapS, duck].
import { TECH } from './tuning.js';
import { RX } from './sim.js';

const KILL = { drown: 'splash', burn: 'burn', lava: 'burn', shatter: 'shatter', freeze: 'freeze', fling: 'thud', crush: 'thud', shock: 'clank', scald: 'steam', mud: 'thud', raw: 'clank' };
const RXS = { steam: 'steam', obsidian: 'steam', ice: 'freeze', thaw: 'splash', landslide: 'cleave', mudslide: 'cleave', lava: 'smelt', glass: 'freeze', wildfire: 'blaze', firewhirl: 'blaze', waterspout: 'surge', clay: 'thud' };

export function cueFor(e, known = true) {
  switch (e.k) {
    case 'cast': return [TECH[e.tech].id, 0.8, 0.08];
    case 'kill': return e.kind === 'golem' ? ['boom', 0.8, 0.2, true] : [KILL[e.cause] || 'thud', 0.45, 0.09];
    case 'shatter': return ['shatter', 0.5, 0.15];
    case 'frozen': return ['freeze', 0.4, 0.15];
    case 'land': return e.hard ? ['thud', 0.35, 0.1] : null;
    case 'impact': return [e.kind === 2 ? 'shatter' : e.wet ? 'splash' : 'thud', 0.6, 0.12];
    case 'bolt': return ['thunder', 0.8, 0.5, true];
    case 'leak': return e.dmg > 0 ? ['hurt', 0.7, 0.4] : null;
    case 'plate': return ['crack', 1, 0.3, true];
    case 'razed': return ['boom', 1, 0.3, true];
    case 'fshock': return ['shatter', 1, 0.3, true];
    case 'primed': return [e.cold ? 'freeze' : 'burn', 0.7, 0.5];
    case 'unward': return ['clank', 0.7, 0.5];
    case 'wave': return ['horn', 0.6, 2, true];
    case 'ready': return ['ready', 0.7, 1];
    case 'ascend': return ['ascend', 0.9, 1, true];
    case 'link': return ['link', 0.8, 0.5];
    case 'ping': return ['ping', 0.6, 0.3];
    case 'refuse': case 'empty': return ['refuse', 0.6, 0.35];
    case 'rx': {
      if (!known) return ['discover', 0.7, 0.8];
      const s = RXS[RX[e.r]];
      return s ? [s, 0.35, 1.2] : e.minor ? null : ['chime', 0.3, 0.6];
    }
    case 'over': return [e.won ? 'win' : 'lose', 0.9, 1, true];
  }
  return null;
}
