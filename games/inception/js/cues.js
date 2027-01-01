// Maps game events to sounds. Shared by live play and trailer capture.
import { getU } from './physics.js';

const SKILL = ['lock', 'conjure', 'guise', 'breach'];
export class Cues {
  constructor() { this.stepD = 0; this.beat = 0; this.tickT = 0; }
  frame(g, events, dt) {
    const out = [], h = g.hero, add = (name, vol = 1, o = {}) => out.push({ name, vol, ...o });
    const near = e => (e.x === undefined ? 1 : Math.max(0, 1 - Math.abs(e.x - h.x) / 28));
    const pan = e => (e.x === undefined ? 0 : Math.max(-0.7, Math.min(0.7, (e.x - h.x) / 16)));
    let hits = 0;
    for (const e of events) {
      if (e.w && e.l !== undefined && !e.here) {
        if (e.type === 'call' && e.l === g.me.lvl + 1 && !g.inLimbo) add('call', 0.5);
        if (e.type === 'done' && e.what === 'whisper') add('whisper', 0.35);
        if (e.type === 'kicked') add('confirm', 0.5);
        continue;
      }
      switch (e.type) {
        case 'jump': add(e.air ? 'airjump' : 'jump', 0.6); break;
        case 'land': add('land', Math.min(1, 0.25 + e.v / 25)); break;
        case 'swing': add('swing' + e.n, 0.7, { vary: 0.08 }); break;
        case 'dash': add('dash', 0.7); break;
        case 'perfect': add('perfect', 0.8, { vary: 0, duck: 0.4 }); break;
        case 'hurt': add('hurt', 0.9); break;
        case 'down': add('down', 1, { vary: 0, duck: 0.7 }); break;
        case 'deny': if (e.what !== 'use' || e.why) add('deny', 0.6, { gap: 0.25 }); break;
        case 'use': add('use', 0.6); break;
        case 'rescue': add('dash', 0.6, { rate: 0.6 }); break;
        case 'limboLeap': add('descend', 0.7, { rate: 1.3 }); break;
        case 'totem': if (!e.w || !e.mine) add('totem', e.w ? 0.4 : 1, { vary: 0 }); break;
        case 'hit': if (hits++ < 2) add(e.h ? 'hit2' : 'hit' + (e.id + hits) % 2, e.mine ? 0.9 : 0.3 * near(e), { vary: 0.08, pan: pan(e) }); break;
        case 'block': add('block', 0.7, { pan: pan(e) }); break;
        case 'kill': add('kill', e.mine ? 0.8 : 0.35 * near(e), { pan: pan(e), rate: e.k === 'shade' ? 0.5 : 1 }); break;
        case 'takedown': add('hit2', 0.8, { rate: 0.8 }); break;
        case 'skill': add(SKILL[e.role], e.mine ? 0.85 : 0.35 * near(e), { pan: pan(e) }); break;
        case 'call': add('call', 0.7, { vary: 0 }); break;
        case 'shift': add(e.kind === 'quake' ? 'quake' : 'roll', e.kind === 'lurch' ? 0.6 : 1, { vary: 0.02, duck: 0.4 }); break;
        case 'steady': add('steady', 0.8, { vary: 0 }); break;
        case 'group': {
          const G = g.W.levels[e.l].L.groups[e.g];
          if (G.kind === 'fold') add(G.style === 'grand' ? 'grand' : 'fold', 0.9, { duck: G.style === 'grand' ? 0.6 : 0.2, vary: 0.02 });
          else if (G.kind === 'veil' || G.kind === 'lucid') add('reveal', 0.8);
          else if (G.kind === 'brittle') add('shatter', 1);
          else if (G.kind !== 'postern') add('crash', 0.9, { rate: 0.7 });
          break;
        }
        case 'done': if (e.what === 'whisper') add('whisper', 0.9, { vary: 0, duck: 0.4 }); else if (e.what === 'cache' || e.what === 'sabotage') add('pickup', 0.9, { vary: 0, rate: 0.8 }); break;
        case 'vial': add('pickup', 0.7, { vary: 0 }); break;
        case 'revealed': add('reveal', 0.8); break;
        case 'decoy': add('alarm', 0.9); break;
        case 'travel': if (e.mine) add('descend', 0.9, { vary: 0, duck: 0.6, rate: e.to > e.from ? 1 : 1.25 }); break;
        case 'wind': {
          const f = g.W.foes.find(q => q.id === e.id); if (!f || near(f) < 0.3) break;
          add(e.mode === 'shoot' || e.mode === 'knives' ? 'aim' : 'warn', 0.55 * near(f) + 0.2, { pan: pan(f), rate: e.k === 'brute' || e.k === 'shade' ? 0.7 : 1, gap: 0.12 });
          break;
        }
        case 'bolt': add('shot', 0.6 * near(e), { pan: pan(e), gap: 0.06 }); break;
        case 'atk': if (e.kind === 'zone') add('crash', 0.6 * near(e), { pan: pan(e), gap: 0.1 }); else if (near(e) > 0.5) add('swing1', 0.4, { rate: 0.8 }); break;
        case 'hunted': case 'raid': case 'ambush': add('alarm', 0.6, { vary: 0, gap: 2 }); break;
        case 'unmasked': add('warn', 0.8, { rate: 0.6 }); break;
        case 'turb': add('rumble', 0.7); break;
        case 'boss': add('boss', 1, { vary: 0, duck: 0.6 }); break;
        case 'bossStage': add('alarm', 0.7, { rate: 0.8 }); break;
        case 'blink': add('dash', 0.7, { rate: 0.6 }); break;
        case 'planted': add('planted', 1, { vary: 0, duck: 0.6 }); break;
        case 'kick': add('riser', 0.8, { vary: 0, rate: 3.2 / Math.max(1, e.at - g.W.t) }); break;
        case 'impact': add('kickHit', 1, { vary: 0, duck: 0.8 }); break;
        case 'kicked': add(e.q === 3 ? 'perfect' : 'confirm', e.mine ? 0.9 : 0.4, { vary: 0 }); break;
        case 'kickMiss': if (e.mine) add('deny', 0.8); break;
      }
    }
    // continuous
    const sp = Math.abs(getU(h.b));
    if (h.b.ground && sp > 2 && h.st === 'move') { this.stepD += sp * dt; if (this.stepD > 2.1) { this.stepD = 0; add(g.lvl === 2 && h.x < (g.view.L.ambushX || 0) + 75 ? 'stepSnow' : 'step', 0.35, { vary: 0.12 }); } }
    if (h.channel >= 0) { this.tickT -= dt; if (this.tickT <= 0) { this.tickT = 0.18; const p = g.W.levels[g.me.lvl].prog[h.channel] || 0; add('tick', 0.5, { rate: 0.7 + p * 0.8, vary: 0 }); } }
    if (!g.inLimbo && h.hp > 0 && h.hp < h.maxHp * 0.3) { this.beat -= dt; if (this.beat <= 0) { this.beat = 0.9; add('heartbeat', 0.6, { vary: 0 }); } }
    return out;
  }
}
