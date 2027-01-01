// Maps game events to sounds. Shared by live playback and trailer capture.
import { ATK } from './attacks.js';
import { ENEMIES } from './tuning.js';

export const REGION_SONG = ['cradle', 'court', 'salt', 'garden', 'throne'];
const SCALE = [0, 2, 3, 7, 9, 12, 14, 15];
// caption text for players who turn captions on
export const CAPTIONS = { roar: 'A warden wakes', seal: 'Barriers rise', clear: 'The way opens', fuse: 'Fuse ticking', warnBeam: 'Lance charging', boom: 'Explosion', ready: 'Chorus ready', chorus: 'Chorus released', key: 'Sigil claimed', lever: 'Machinery moves', die: 'Signal lost', stagger: 'Warden staggered', glitchBoss: 'The signal tears' };

export class Cues {
  constructor() { this.seen = new Set(); this.streak = 0; this.lastPick = -9; this.stepT = 0; this.last = {}; }
  frame(g, events, dt, out = []) {
    const p = g.p, now = g.time;
    const add = (name, vol = 1, o = {}) => {
      const gap = o.gap ?? 0.04;
      if (now - (this.last[name] ?? -9) < gap && now >= (this.last[name] ?? -9)) return;
      this.last[name] = now;
      let pan = 0;
      if (o.x !== undefined) { const dx = o.x - p.x, d = Math.hypot(dx, o.z - p.z); if (d > 32) return; vol *= Math.max(0.15, 1 - d / 32); pan = Math.max(-0.8, Math.min(0.8, dx / 16)); }
      out.push({ name, vol, rate: o.rate || 1, pan, duck: o.duck || 0, vary: o.vary ?? 0.06 });
    };
    for (const e of events) {
      const at = { x: e.x, z: e.z };
      switch (e.type) {
        case 'slash': add(e.n === 4 ? 'spin' : e.n === 3 ? 'slash2' : 'slash' + e.n, 0.8, { rate: e.n === 3 ? 1.3 : 1 }); break;
        case 'allySlash': add('slash' + Math.min(2, e.n), 0.3, at); break;
        case 'allyShoot': add('shoot', 0.25, at); break;
        case 'allyDash': add('dash', 0.25, at); break;
        case 'hit': if (e.ally) add('hit', 0.25, at); else add(e.heavy ? 'hitHeavy' : 'hit', e.shot && !e.heavy ? 0.45 : 0.8, { rate: e.shot ? 1.3 : 1, vary: 0.1 }); break;
        case 'blocked': add('block', e.shot ? 0.4 : 0.8); break;
        case 'dash': add(e.chain ? 'chain' : 'dash', 0.7, { rate: 1 + Math.min(e.chain, 6) * 0.06, vary: 0.03 }); break;
        case 'perfect': add('perfect', 0.8, { vary: 0, duck: 0.5 }); break;
        case 'shoot': add(e.gun === 'spark' ? 'shoot' : e.gun, 0.7); break;
        case 'empty': add('empty', 0.8, { gap: 0.2 }); break;
        case 'refuse': if (e.what !== 'ammo') add('refuse', 0.8, { gap: 0.2 }); break;
        case 'swap': add('swap', 0.8); break;
        case 'hurt': add('hurt', 0.9, { duck: 0.6 }); break;
        case 'dead': add('die', 0.9, { vary: 0, duck: 1 }); break;
        case 'downed': add('die', 0.6, { rate: 1.4, duck: 1 }); break;
        case 'revived': case 'echoUp': add('revive', 0.8, { vary: 0 }); break;
        case 'respawn': case 'warp': add('glitch', 0.5); break;
        case 'fall': add('splash', 0.8); add('glitch', 0.4); break;
        case 'healStart': add('healStart', 0.8, { vary: 0 }); break;
        case 'heal': add('heal', 0.8, { vary: 0 }); break;
        case 'healTick': add('tick', 0.6, { rate: 1 + e.hp * 0.08, vary: 0 }); break;
        case 'charged': add('tick', 0.9, { rate: 1.5, vary: 0 }); break;
        case 'ammo': add('ammo', 0.7, { rate: 2 ** (SCALE[e.n % 8] / 12), vary: 0, gap: 0.06 }); break;
        case 'pickup': this.streak = now - this.lastPick < 1 ? this.streak + 1 : 0; this.lastPick = now; add(e.kind === 'kit' ? 'heal' : 'pickup', 0.7, { rate: e.kind === 'kit' ? 1.2 : 2 ** (SCALE[Math.min(7, this.streak)] / 12), vary: 0 }); break;
        case 'cache': add('cache', 0.8, { vary: 0, duck: 0.5 }); break;
        case 'gun': case 'r:key': add('key', 0.9, { vary: 0, duck: 0.8 }); break;
        case 'buy': add('buy', 0.8, { vary: 0 }); break;
        case 'crate': add('crate', 0.7, { vary: 0.12 }); break;
        case 'crystal': add('crystal', 0.7, { rate: 2 ** (SCALE[(this.cr = ((this.cr || 0) + 1) % 6)] / 12), vary: 0 }); break;
        case 'cut': add('block', 0.3, { rate: 1.6 }); break;
        case 'reflect': case 'veil': add('crystal', 0.5, { rate: 1.3 }); break;
        case 'rest': if (e.healed) add('rest', 0.7, { vary: 0 }); break;
        case 'r:switch': add('lever', 0.8, { vary: 0 }); break;
        case 'r:pad': if (e.mine) add('rest', 0.6, { vary: 0, gap: 1 }); break;
        case 'r:kill': {
          const d = ENEMIES[e.k];
          if (d.boss !== undefined) { add('boom', 1, { vary: 0, duck: 1 }); add('roar', 0.8, { rate: 0.8 }); add('choir', 0.8, { vary: 0 }); }
          else if (e.k === 'dummy') add('crate', 0.8);
          else if (e.near) add('kill', e.mine ? 0.75 : 0.4, { ...at, rate: d.hp > 40 ? 0.8 : 1.1, gap: 0.06 });
          break;
        }
        case 'r:drown': add('splash', 0.7, at); break;
        case 'r:break': add('stagger', 0.6, { ...at, rate: 1.4 }); break;
        case 'r:res': if (e.mine) add('tick', 0.5, { rate: 1.8, gap: 0.15 }); break;
        case 'r:chorusReady': add('ready', 0.8, { vary: 0 }); break;
        case 'r:chorus': add('chorus', 1, { vary: 0, duck: 1 }); break;
        case 'r:encStart': if (g.activeEnc?.e.id === e.id || e.mine) { const b = g.activeEnc?.e.boss; add('seal', 0.7, { vary: 0 }); if (b) add(b === 'harbour' ? 'roar' : 'choir', 1, { vary: 0, duck: 1 }); } break;
        case 'r:wave': if (e.w > 0 && g.activeEnc?.e.id === e.id) add('glitch', 0.5); break;
        case 'r:encClear': if (e.here) add('clear', 0.8, { vary: 0, duck: 0.7 }); break;
        case 'r:phase': add('glitch', 0.9); add(e.k === 'harbour' ? 'roar' : 'choir', 0.9, { rate: 1.1, duck: 1 }); break;
        case 'r:stagger': add('stagger', 0.8, at); break;
        case 'r:crash': add('boom', 0.9, at); break;
        case 'r:rewind': case 'r:blink': add('glitch', 0.7, { rate: 0.7 }); break;
        case 'r:eclipse': add('choir', 1, { rate: 0.75, duck: 1 }); break;
      }
    }
    // telegraphs and their release
    const t = g.R.t;
    for (const a of g.R.atks) {
      const d = ATK[a.k];
      if (Math.abs(a.x - p.x) > 30 || Math.abs(a.z - p.z) > 30 || t < a.t0) continue;
      const at = { x: a.x, z: a.z };
      if (d.shape === 'beam' || d.shape === 'safe' || d.mid) { at.x = (a.x + p.x) / 2; at.z = (a.z + p.z) / 2; }
      if (!this.seen.has(a.id * 2)) {
        this.seen.add(a.id * 2);
        if (t - a.t0 < 0.3) {
          if (a.k === 'burst') add('fuse', 0.9, at);
          else if (d.shape === 'beam' || d.shape === 'sweep' || d.shape === 'wave') add('warnBeam', 0.8, { ...at, gap: 0.3 });
          else if (d.shape === 'shots') add('warnShot', 0.7, { ...at, gap: 0.15 });
          else add('warn', d.big ? 1 : 0.7, { ...at, rate: d.big ? 0.6 : a.k === 'bite' ? 1.4 : 1, gap: 0.1 });
        }
      }
      if (t >= a.t0 + d.wind && !this.seen.has(a.id * 2 + 1)) {
        this.seen.add(a.id * 2 + 1);
        if (t - a.t0 - d.wind > 0.3) continue;
        if (d.shape === 'shots') add('eshoot', 0.8, { ...at, rate: d.ring || d.arms ? 0.7 : 1, gap: 0.08 });
        else if (d.shape === 'beam' || d.shape === 'sweep') add('beam', 0.8, { ...at, gap: 0.12 });
        else if (a.k === 'burst' || a.k === 'slam' || a.k === 'drop' || d.shape === 'wave' || d.shape === 'safe') add('boom', a.k === 'drop' ? 0.55 : 0.8, { ...at, gap: 0.1, rate: a.k === 'drop' ? 1.3 : 1 });
        else if (d.shape === 'disc') add('thud', 0.8, { ...at, gap: 0.08 });
        else add('eswing', 0.8, { ...at, rate: a.k === 'charge' ? 0.5 : a.k === 'bite' ? 1.4 : 1 });
      }
    }
    if (this.seen.size > 800) this.seen.clear();
    if (p.st === 'move' && p.moving > 4) { this.stepT -= dt; if (this.stepT <= 0) { this.stepT = 0.27; add('step', 0.8, { vary: 0.15 }); } }
    return out;
  }
}
export function songFor(g) {
  if (g.over) return g.wonT > 3 ? 'dawn' : null;
  const b = g.boss, enc = g.activeEnc;
  if (enc?.e.boss) return b && b.st === 'spawn' && b.stT < 1.2 ? null : enc.e.boss === 'queen' ? 'queen' : 'boss';
  if (g.bossDown && g.time - g.bossDown < 5) return null;
  return REGION_SONG[g.region] || 'court';
}
export function intensity(g) {
  if (g.activeEnc) return 1;
  for (const f of g.R.foes) if (f.kind !== 'dummy' && (f.awake || f.st === 'wind') && Math.hypot(f.x - g.p.x, f.z - g.p.z) < 14) return 0.7;
  return 0;
}
