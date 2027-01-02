// Turns simulation events into sounds. Shared by live play and the trailer mix.
import { W } from '../core/tuning.js';
import { right } from '../core/math.js';

const GUN = { pod: 'pod', mortar: 'mortar', bolt: 'bolt', spear: 'spear', arrow: 'bow', fire: 'fire', thorn: 'pod', dart: 'dart', seeker: 'spore', flame: 'flame', jet: 'jetgun', lance: 'lance', maser: 'maser', mend: 'dart', spine: 'spine', spore: 'spore', rock: 'thud' };
const GAP = { gun: 0.07, hit: 0.06, hurt: 0.12, boom: 0.08, thud: 0.1, tele: 0.5, deny: 0.3, block: 0.2, bite: 0.15, kill: 0.1, bump: 0.3, wave: 4, roar: 1.5 };
const STEPS = [0, 2, 4, 7, 9, 12, 14];

export class Cues {
  constructor() { this.t = 0; this.last = {}; this.n = 0; this.r = 7; this.chain = 0; this.chainT = 0; this.jetting = false; }
  rnd() { this.r = (this.r * 16807) % 2147483647; return this.r / 2147483647; }

  /** ear: { p, q }. Returns [{ name, gain, rate, pan }]. */
  frame(sim, events, dt, ear) {
    this.t += dt; const out = [], me = sim.me;
    const E = ear?.p || me?.p || [0, 0, 0], R = right(ear?.q || me?.q || [0, 0, 0, 1]);
    const ok = k => { if (this.t - (this.last[k] ?? -9) < (GAP[k] || 0)) return false; this.last[k] = this.t; return true; };
    const add = (name, gain = 1, rate = 1, pan = 0) => out.push({ name, gain, rate, pan });
    const vary = (a = 0.06) => 1 + (this.rnd() - 0.5) * 2 * a;
    const at = (p, range) => { if (!p) return [1, 0]; const x = p[0] - E[0], y = p[1] - E[1], z = p[2] - E[2], d = Math.hypot(x, y, z) || 1; return [Math.max(0, 1 - d / range) ** 1.5, Math.max(-0.9, Math.min(0.9, (x * R[0] + y * R[1] + z * R[2]) / d))]; };
    const far = (k, name, p, range, g, rate = 1) => { const [v, pan] = at(p, range); if (v > 0.03 && ok(k)) add(name, v * g, rate, pan); };
    const climb = () => { this.chain = this.t - this.chainT < 6 ? Math.min(6, this.chain + 1) : 0; this.chainT = this.t; return 2 ** (STEPS[this.chain] / 12); };
    for (const e of events) {
      const mine = me && e.id === me.id;
      switch (e.k) {
        case 'fire': { const w = W[e.w], s = GUN[w.kind] || 'bolt'; if (mine) add(s, w.auto ? 0.45 : 0.7, vary(0.05)); else far('gun', s, e.p, w.splash ? 220 : 140, 0.5, 0.9 * vary(0.1)); break; }
        case 'blast': { const w = W[e.w]; const [v, pan] = at(e.p, 260); if (v > 0.03 && ok('boom')) add(w?.kind === 'spore' ? 'splat' : 'boom' + (this.n++ % 2), v * 0.9, (e.r > 11 ? 0.8 : e.r < 6 ? 1.3 : 1) * vary(0.08), pan); break; }
        case 'hit': if (me && e.by === me.id) { if (e.direct) add('direct', 0.8); else if (ok('hit')) add('hit', 0.6, vary(0.08)); } break;
        case 'puff': far('thud', 'thud', e.p, 50, 0.4, vary(0.2)); break;
        case 'hurt': if (mine && ok('hurt')) add(me.def.carm ? 'hull' : 'hurt', Math.min(1, 0.5 + e.dmg / 40), vary(0.1), at(e.from, 1e9)[1]); break;
        case 'block': if (me && e.by === me.id && ok('block')) add('block', 0.6, vary()); break;
        case 'kill':
          if (e.kind === 'gunship' || e.kind === 'gen' || e.kind === 'turret') { const [v, pan] = at(e.p, 400); add('bigboom', Math.max(0.3, v) * 0.8, 1.2, pan); }
          else if (e.kind === 'signal' || e.kind === 'lock') add('scan', 0.8);
          else if (e.kind === 'cable') add('snap', 1, 0.7);
          else if (e.kind === 'hair' || e.kind === 'plug' || e.kind === 'blaze') add('chop', 0.8, 0.8);
          if (me && e.by === me.id && !mine && ok('kill')) add('kill', 0.7, climb());
          else if (mine) add('dead', 0.9);
          break;
        case 'dash': if (mine) add('dash', 0.7, vary()); break;
        case 'line': if (mine) add('line', 0.7, vary()); break;
        case 'hooked': if (mine) add('hooked', 0.8, vary()); break;
        case 'unline': if (mine) add('unline', 0.6); break;
        case 'refuse': if (mine && ok('deny')) add('deny', 0.6); break;
        case 'bump': if (mine && ok('bump')) add('bump', Math.min(1, e.s / 40), vary()); break;
        case 'swap': if (mine) add('swap', 0.7); break;
        case 'melee': if (mine) { add('swing', 0.7, vary()); if (e.hit) add('chop', 0.8); } break;
        case 'tele': if (me && e.at === me.id) { const b = sim.get(e.id); if (e.big) add(b?.def.human ? 'tele' : 'screech', 0.8, b?.def.human ? 0.7 : 0.6, at(e.p, 500)[1]); else if (ok('tele')) add('tele', 0.5, e.snipe ? 0.7 : 1, at(e.p, 500)[1]); } break;
        case 'roar': { const b = sim.get(e.id); if (b && !b.def.human) far('roar', 'roar', e.p, 300, 0.9, b.r > 10 ? 0.6 : vary(0.1)); break; }
        case 'bite': if (me && e.at === me.id && ok('bite')) add('bite', 0.8, vary(0.1)); break;
        case 'spawn': if (mine) add('spawn', 0.7); break;
        case 'board': if (mine) add('board', 0.8); break;
        // skirmish
        case 'flag': {
          if (!me) break; const ours = e.team === me.team;
          if (e.a === 'take') add(ours ? 'lost' : 'take', 0.8);
          else if (e.a === 'cap') add(ours ? 'cap' : 'lost', 0.9, ours ? 1 : 0.8);
          else if (e.a === 'return') add('ret', ours ? 0.7 : 0.4, ours ? 1 : 0.8);
          break;
        }
        case 'down': if (me && e.what === 'gen' && e.team === me.team) add('alarm', 0.8); break;
        case 'up': if (me && e.team === me.team) add('ret', 0.6, 1.2); break;
        case 'over': if (me) add(e.winner === me.team ? 'victory' : 'defeat', 0.9); break;
        // story
        case 'gate': add('gate', 0.7, climb()); break;
        case 'got': if (e.kind !== 'signal' && e.kind !== 'lock') add('got', 0.7, climb()); break;
        case 'used': add(e.snd || (String(e.kind).startsWith('btn') ? 'beep' : 'used'), 0.8, vary(0.04)); break;
        case 'scan': add('scan', 0.7); break;
        case 'lore': add('lore', 0.8); break;
        case 'won': if (e.big !== false) add('won', 0.6); break;
        case 'wave': if (ok('wave')) add('wave', 0.5); break;
        case 'stroke': add('stroke', e.good ? 0.9 : 0.5, e.good ? 1.2 : 0.8); break;
        case 'fx': {
          const m = { shake: ['rumble', 0.9], copters: ['copters', 0.8], alarm: ['alarm', 0.7], splash: ['splash', 0.8], split: ['bigboom', 1], snap: ['snap', 1], mist: ['mist', 0.8], thunder: ['thunder', 0.8] }[e.fx];
          if (m) add(m[0], m[1], e.fx === 'split' ? 0.7 : 1); break;
        }
      }
    }
    const j = !!me?.jetting && me.alive;
    if (j && !this.jetting) add('jet', 0.5, vary());
    this.jetting = j;
    return out;
  }
}
