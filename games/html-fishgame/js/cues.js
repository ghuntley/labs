// Maps simulation events to sounds. Pure, so offline renders hear the same game.
import { GUNS } from './content.js';
import { MOVES } from './foes.js';

const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19];
const semi = n => Math.pow(2, n / 12);
const WARN = { arc: 'wMelee', lane: 'wCharge', ring: 'wRing', aim: 'wSpit', target: 'wLeap', rain: 'wRing', self: 'wCharge' };
export const CAPTIONS = { bite: 'Splash! A bite', twitch: 'Something is twitching…', rise: 'A fish stands up!', roar: 'Monstrous roar', wCharge: 'Snarling wind-up', wRing: 'Rising whine', wLeap: 'Boing: incoming leap', wSpit: 'Gurgling', snap: 'Line snaps', horn: 'A horn sounds: King Krab approaches', thunder: 'Thunder', surge: 'The line screams out', ready: 'Frenzy ready' };

export class Cues {
  constructor(play) { this.play = play; this.coinN = 0; this.coinT = -9; this.t = 0; this.reelT = 0; this.strainT = 0; this.flopT = 0; this.gullT = 4; this.n = 0; this.gruntT = 0; }
  // positional helper relative to the listener
  at(x, z, range = 45) {
    const L = this.L; if (!L || x === undefined) return [1, 0];
    const dx = x - L.x, dz = z - L.z, d = Math.hypot(dx, dz), g = Math.max(0, 1 - d / range);
    const pan = d < 0.5 ? 0 : ((-Math.cos(L.yaw) * dx + Math.sin(L.yaw) * dz) / d) * 0.8;
    return [g * g, pan];
  }
  p(name, gain = 1, rate = 1, delay = 0) { this.play(name, gain, rate, delay, 0); }
  s(name, x, z, gain = 1, rate = 1, range = 45, delay = 0) { const [g, pan] = this.at(x, z, range); if (g * gain > 0.02) this.play(name, g * gain, rate, delay, pan); }

  event(e, g) {
    const f = e.f, mine = f && f.owner === g.me;
    const size = f ? f.size || 1.5 : 1, pitch = Math.max(0.55, Math.min(1.5, 1.35 - size * 0.17));
    const F = (n, gain = 1, rate = 1, delay = 0) => (mine ? this.p(n, gain, rate, delay) : this.s(n, f.x, f.z, gain * 0.8, rate, f.big ? 90 : 40, delay));
    switch (e.type) {
      case 'charge': this.p('charge', 0.8); break;
      case 'charged': this.p('charged', 0.7); break;
      case 'cast': this.p('cast', 0.9, 1.1 - Math.min(0.3, e.dist / 150)); break;
      case 'plop': this.p('plop', 0.9); break;
      case 'nibble': this.p('nibble', 0.9); break;
      case 'bite': this.p('bite', 1); break;
      case 'early': case 'cut': this.p('reel', 1, 0.7); this.p('whoosh', 0.3, 1.5); break;
      case 'missed': case 'gotAway': this.p('uiBack', 0.8, 0.8); break;
      case 'hook': this.p('hook', 1); this.p('splashS', 0.8); if (e.perfect) this.p('perfect', 0.9); break;
      case 'surgeWarn': this.play('warn', 0.8, 1, 0, e.side * 0.6); break;
      case 'surge': this.play('surge', 0.9, 1, 0, e.side * 0.5); break;
      case 'snap': this.p('snap', 1); break;
      case 'yank': this.p('yank', 1); this.p(e.big ? 'splashBig' : 'splash', 1); break;
      case 'allyYank': this.s('splash', e.x, e.z, 0.6); break;
      case 'thud': F('thud', 1, pitch); if (e.big) F('slam', 0.9, 0.8); break;
      case 'bounce': F('flop', 0.8, pitch); break;
      case 'caught':
        if (e.odd) this.p(e.odd.id === 'boot' ? 'junk' : e.odd.id === 'duck' ? 'squeak' : 'catch3', 0.9);
        else if (!e.killed) this.p(e.golden || e.sp.rar >= 2 ? 'catch3' : e.sp.rar === 1 || e.first ? 'catch2' : 'catch1', e.golden || e.sp.rar >= 2 ? 0.7 : 0.9);
        else if (e.golden) this.p('catch3', 0.7, 1, 0.2);
        break;
      case 'coin': { if (this.t - this.coinT > 0.7) this.coinN = 0; if (this.t - this.coinT < 0.045) break; this.coinT = this.t; this.p('coin', 0.55, semi(SCALE[Math.min(SCALE.length - 1, this.coinN++)] - 5)); break; }
      case 'twitch': F('twitch', 1, mine ? 1 : pitch); break;
      case 'rise': if (e.big) { F('roar', 1, f.boss ? 0.8 : 1.15); F('rise', 0.8, 0.8); } else F('rise', f.minion ? 0.4 : 0.9, f.minion ? 1.3 : Math.max(0.8, pitch)); break;
      case 'swap': this.p('swap', 0.8, e.what === 'gun' ? 1 : 1.2); break;
      case 'shot': { const id = GUNS[e.gun].id; this.n++; this.p(id, [0.6, 0.42, 0.55, 0.42, 0.36][e.gun], 1); if (this.n % (e.gun > 2 ? 7 : 3) === 0) this.play('shell', 0.5, 1, 0.35, 0.4); if (e.hit === 'water' && this.n % 3 === 0) this.s('splashS', e.x, e.z, 0.4, 1.4); break; }
      case 'allyShot': this.s(GUNS[e.gun].id, e.a.x, e.a.z, 0.22, 1, 50); break;
      case 'empty': this.p('empty'); break;
      case 'spinUp': this.p('spinup', 0.8); break;
      case 'reload': this.p('magout', 0.9, 1, e.dur * 0.18); this.p('magin', 0.9, 1, e.dur * 0.64); this.p('bolt', 0.9, e.gun > 2 ? 0.8 : 1, e.dur * 0.78); break;
      case 'hit': { const fast = GUNS[g.p.gun].rps > 10; if (e.armor) this.p('armor', fast ? 0.4 : 0.7); else { this.p('hit', fast ? 0.5 : 0.9, pitch); if (e.crit) this.p('crit', fast ? 0.45 : 0.8); } if (this.t - this.gruntT > 0.7 && !e.armor) { this.gruntT = this.t; this.s('grunt', f.x, f.z, 0.8, pitch); } break; }
      case 'kill': F('kill', 1, e.big ? 0.7 : 1); F('yelp', 0.9, pitch); if (e.big) { F('boom', 0.9); F('roar', 0.6, 1.3); } break;
      case 'champDown': case 'bossDown': case 'raidWon': this.p('catch3', 1, 1, 0.5); if (e.type !== 'champDown') this.p('quest', 1, 1, 1.6); if (e.type === 'raidWon') this.p('boom', 0.8); break;
      case 'assist': this.p('catch1', 0.7, 1.1); break;
      case 'bottle': this.p('glass', 0.8); break;
      case 'wind': { const m = MOVES[e.move]; if (m && (f.tgt === g.me || f.raid || f.big)) this.s(WARN[m.shape], e.x, e.z, 1.3, m.shape === 'arc' ? pitch : 1, 60); break; }
      case 'act': { const m = MOVES[e.move]; if (m.shape === 'arc' || m.shape === 'lane' || m.shape === 'target') this.s('whoosh', e.x, e.z, 1.2, m.shape === 'lane' ? 0.7 : pitch); break; }
      case 'blast': if (e.move === 'zap') this.s('zap', e.x, e.z, 1.3); else if (e.move === 'quake') this.s('slam', e.x, e.z, 1.3, 1, 60); break;
      case 'slam': this.s('slam', e.x, e.z, 1.3, 1, 60); break;
      case 'splashHit': this.s('splash', e.x, e.z, 1, 0.8); this.s('thud', e.x, e.z, 1, 0.7); break;
      case 'pop': this.s('boom', e.x, e.z, 1.4, 1.1, 60); break;
      case 'bonk': this.s('bonk', e.x, e.z, 1.3); break;
      case 'spit': this.s('spit', e.x, e.z, 1.2, 1, 50); break;
      case 'splat': this.s('splat', e.x, e.z, 1, 1, 25); break;
      case 'escape': this.s('splash', e.x, e.z, 0.8); break;
      case 'hurt': if (e.dmg > 0 || g.o.god) this.p('hurt', 0.9); break;
      case 'down': this.p('down', 1); break;
      case 'revived': case 'respawn': case 'heal': case 'helpedUp': this.p('heal', 0.9); break;
      case 'purse': this.p('buy', 0.8); break;
      case 'dash': this.p('dash', 0.9); break;
      case 'perfectDodge': this.p('dodge', 1); break;
      case 'hop': this.p('whoosh', 0.5, 1.4); break;
      case 'jump': this.p('jump', 1); break;
      case 'land': this.p(e.surf === 'water' ? 'stepWater' : e.surf === 'wood' ? 'stepWood' : 'stepSand', 1.8, 0.8); break;
      case 'step': this.p({ water: 'stepWater', wood: 'stepWood', grass: 'stepGrass' }[e.surf] || 'stepSand', 0.8); break;
      case 'frenzyReady': this.p('ready', 1); break;
      case 'frenzy': this.p('frenzy', 1); break;
      case 'frenzyWarn': for (let i = 0; i < 4; i++) this.p('warn', 0.5, 1.5, i * 0.5); break;
      case 'frenzyEnd': this.p('uiBack', 1, 0.7); break;
      case 'buy': this.p('buy', 1); if (e.gun !== undefined) this.p('bolt', 1, 0.9, 0.3); break;
      case 'refuse': this.p('refuse', 0.8); break;
      case 'quest': this.p('quest', 0.9, 1, 0.3); break;
      case 'champReady': this.p('horn', 0.5, 1.3, 0.6); break;
      case 'cache': this.p('catch3', 0.8); break;
      case 'raidWarn': this.p('horn', 1); break;
      case 'raidStart': this.p('roar', 0.9, 1.1); this.p('splashBig', 0.8); break;
      case 'shop': this.p('uiOk', 1); break;
    }
  }
  // continuous layers
  update(g, dt) {
    this.t += dt; if (!g) return;
    this.L = this.ear || g.p;
    const L = g.line;
    if (L.st === 'reel') {
      this.reelT -= dt * (L.reeling ? 22 * g.st.reelK : L.mode === 'surge' ? 30 : 0);
      if (this.reelT <= 0) { this.reelT = 1; this.p('reel', L.reeling ? 0.5 : 0.35, (L.reeling ? 1 : 1.5) + L.ten * 0.3); }
      this.strainT -= dt; if (L.ten > 0.6 && this.strainT <= 0) { this.strainT = 0.4; this.p('strain', (L.ten - 0.5) * 2, 0.8 + L.ten * 0.6); }
    }
    this.flopT -= dt;
    if (this.flopT <= 0) { this.flopT = 0.16 + ((this.t * 7.3) % 0.2); const f = g.fish.find(f => f.st === 'flop' && !f.odd); if (f) this.s('flop', f.x, f.z, 1, 1, 25); }
    this.gullT -= dt; if (this.gullT <= 0) { this.gullT = 7 + ((this.t * 13.7) % 9); this.play('gull', 0.35, 1, 0, Math.sin(this.t) * 0.7); }
  }
}
