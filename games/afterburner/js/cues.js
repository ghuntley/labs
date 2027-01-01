// Maps simulation events to sound cues: [name, gain, rate, pan, duck].
// Shared by live playback and offline capture mixing.

const PENTA = [0, 2, 4, 7, 9, 12, 14, 16];
const st = n => 2 ** (n / 12);

export class Cues {
  constructor(rand = Math.random) { this.rand = rand; this.last = {}; this.rot = {}; this.shots = 0; this.t = 0; }
  vary(k = 0.06) { return 1 + (this.rand() * 2 - 1) * k; }
  pick(base, n) { let i = Math.floor(this.rand() * n); if (i === this.rot[base]) i = (i + 1) % n; this.rot[base] = i; return base + i; }
  gate(k, gap) { if (this.t - (this.last[k] ?? -9) < gap) return false; this.last[k] = this.t; return true; }

  // Returns a list of cues for this frame.
  frame(g, events, dt) {
    this.t += dt;
    const out = [], p = g.p;
    const add = (name, gain = 1, rate = 1, pan = 0, duck = 0) => out.push({ name, gain, rate, pan, duck });
    const pan = pos => Math.max(-0.8, Math.min(0.8, (pos[0] - p.x) / 120));
    const far = pos => Math.max(0.35, Math.min(1, 1.25 - Math.abs(pos[2] - p.z) / 900));

    if (g.stats.shots !== this.shots) {
      if (g.stats.shots > this.shots && this.gate('gun', 0.06)) add(this.pick('gun', 3), 0.32, this.vary(0.05));
      this.shots = g.stats.shots;
    }
    for (const e of events) {
      switch (e.type) {
        case 'lock': add(e.n >= 6 ? 'lockFull' : 'lock', 0.5, st(PENTA[Math.min(7, e.n - 1)] - 5), pan(e.e.pos) * 0.5); break;
        case 'launch': if (e.mine) { if (this.gate('launch', 0.06)) add(this.pick('launch', 2), 0.5, this.vary(0.08), Math.sign(e.m.vel[0]) * 0.4); } else if (this.gate('mlaunch', 0.4)) add('launch1', 0.12, 1.1, pan(e.m.pos)); break;
        case 'hit': if (this.gate('hit', 0.07)) add('hit', 0.35, this.vary(0.1), pan(e.pos)); break;
        case 'impact': if (!e.e.dead && this.gate('impact', 0.08)) add('pop', 0.4 * far(e.pos), this.vary(), pan(e.pos)); break;
        case 'kill': {
          const k = e.e.K, gn = (e.mine ? 1 : 0.5) * far(e.pos);
          if (e.e.kind === 'core') { add('bigboom', 1, 0.8, 0, 1); add('bigboom', 0.8, 0.6, 0.3); }
          else if (k.heavy) add('bigboom', 0.9 * gn, this.vary(0.05), pan(e.pos) * 0.6, 0.8);
          else if (this.gate('boom', 0.07)) add(this.pick('boom', 3), 0.6 * gn, this.vary(0.1), pan(e.pos) * 0.7, 0.25);
          break;
        }
        case 'multi': if (this.gate('multi', 0.3)) add('multi', 0.3, st(PENTA[Math.min(7, e.n - 3)])); break;
        case 'pop': if (this.gate('pop', 0.1)) add('pop', (e.big ? 0.5 : 0.25) * far(e.pos), this.vary(0.1) * 1.2, pan(e.pos)); break;
        case 'flak': add('flak', 0.6, this.vary(0.1), Math.max(-0.8, Math.min(0.8, (e.pos[0] - p.x) / 25))); break;
        case 'flakWarn': if (this.gate('fw', 0.5)) add('windup', 0.5, 0.7); break;
        case 'windup': if (e.attack === 'gun' && this.gate('wu', 0.6)) add('windup', 0.35, 1.2, pan(e.e.pos)); break;
        case 'enemyGun': if (this.gate('eg', 0.3)) add('enemyGun', 0.3, this.vary(), pan(e.e.pos)); break;
        case 'incoming': if (this.gate('warn', 1.2)) add('warn', 0.45, 1, pan(e.e.pos) * 0.5); break;
        case 'hurt': add('hurt', 0.8, this.vary(0.05), 0, 0.6); if (p.armor > 0 && p.armor <= 30) add('alarm', 0.4); break;
        case 'death': add('bigboom', 1, 1, 0, 1); break;
        case 'respawn': add('boost', 0.5, 1.2); break;
        case 'roll': add('roll', 0.6, this.vary(), e.dir * 0.5); add('flares', 0.5, this.vary(), -e.dir * 0.3); break;
        case 'flare': add('flares', 0.3, 0.8, pan(e.e.pos)); break;
        case 'boost': add('boost', 0.6, this.vary(0.04), 0, 0.3); break;
        case 'dodge': add(e.perfect ? 'perfect' : 'dodge', e.perfect ? 0.55 : 0.4); break;
        case 'near': add('near', 0.4, this.vary(0.1), Math.max(-0.8, Math.min(0.8, (e.pos[0] - p.x) / 12))); break;
        case 'flyby': if (this.gate('flyby', 0.5)) add('flyby', 0.55, this.vary(0.1), Math.max(-0.8, Math.min(0.8, (e.e.pos[0] - p.x) / 40))); break;
        case 'pickup': add(e.kind === 'repair' ? 'repair' : 'pickup', 0.5); break;
        case 'refuse': if (this.gate('refuse', 0.25)) add('refuse', 0.5); break;
        case 'saved': case 'rescued': add('save', 0.5); break;
        case 'crossfire': if (this.gate('cf', 1)) add('multi', 0.25, 0.75); break;
        case 'cover': case 'join': if (this.gate('radio', 1)) add('radio', 0.6); break;
        case 'extend': case 'objective': add('extend', 0.5); break;
        case 'overdrive': add('overdrive', 0.7, 1, 0, 0.6); break;
        case 'boss': add('boss', 0.8, 1, 0, 1); break;
        case 'core': add('alarm', 0.5, 0.8); break;
        case 'clear': if (!e.final || e.won) add('clear', 0.6, 1, 0, 0.7); break;
      }
    }
    return out;
  }
}

export const STAGE_SONG = [['sortie', 0], ['canyon', 0], ['sortie', 2], ['canyon', 0], ['sortie', 2]];

// Which song and how intense, for the current game state.
export function scoreFor(g) {
  if (!g) return { song: 'menu', tr: 0, drive: 0, lead: 1 };
  const [song, tr] = STAGE_SONG[g.stage];
  if (g.over) return g.victory ? { song: 'menu', tr: 0, drive: 0, lead: 1 } : { song, tr, drive: 0, lead: 0, level: 0.5 };
  if (g.stage === 4 && g.t > 13 && g.phase === 'combat') return g.t < 15.5 ? { song: 'boss', tr: 0, drive: 0, lead: 0, level: 0 } : { song: 'boss', tr: 0, drive: 1, lead: 1 };
  if (g.phase === 'intro') return { song, tr, drive: g.t > 2 ? 1 : 0, lead: 0 };
  if (g.phase === 'clear') return { song, tr, drive: 0, lead: 0, level: 0.7 };
  return { song, tr, drive: 1, lead: g.overdrive || g.chain >= 5 || g.t > 14 ? 1 : 0 };
}
