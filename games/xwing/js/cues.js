// Maps game events to sounds. Pure, so the trailer mix hears what players hear.
import { ST } from '../core/battle.js';

const GAP = { laser: 0.07, ally: 0.12, elaser: 0.09, turbo: 0.25, hit: 0.06, boom: 0.08, whizz: 0.15, hurt: 0.12, deny: 0.4, pop: 0.08, flyby: 2.5, charge: 1.2, warn: 2, droid: 6, tick: 0.09 };

export class Cues {
  constructor() { this.t = 0; this.last = {}; this.n = 0; this.passed = new Set(); this.alarmT = 0; this.tickT = 0; this.oc = false; this.r = 7; }
  rnd() { this.r = (this.r * 16807) % 2147483647; return this.r / 2147483647; }
  frame(g, events, dt, ear) {
    this.t += dt; const out = [];
    const E = ear || { x: g.p.pos.x, y: g.p.pos.y, z: g.p.pos.z, rx: g.p.r.x, ry: g.p.r.y, rz: g.p.r.z };
    const ok = k => { if (this.t - (this.last[k] ?? -9) < (GAP[k] || 0)) return false; this.last[k] = this.t; return true; };
    const add = (name, gain = 1, rate = 1, pan = 0, duck = 0) => out.push({ name, gain, rate, pan, duck });
    const vary = (a = 0.06) => 1 + (this.rnd() - 0.5) * 2 * a;
    const at = (o, range) => { const dx = o.x - E.x, dy = o.y - E.y, dz = o.z - E.z, d = Math.hypot(dx, dy, dz) || 1; return [Math.max(0, 1 - d / range) ** 1.5, Math.max(-0.9, Math.min(0.9, (dx * E.rx + dy * E.ry + dz * E.rz) / d))]; };
    for (const e of events) {
      switch (e.type) {
        case 'fire':
          if (e.own) { if (ok('laser')) add('laser' + (this.n++ % 3), 0.32, vary(0.05), this.n % 2 ? 0.25 : -0.25); }
          else if (e.heavy) { const [v, p] = at(e, 2500); if (v > 0.02 && ok('turbo')) add('turbo', v * 0.5, vary(0.1), p); }
          else if (e.enemy) { const [v, p] = at(e, 1100); if (v > 0.02 && ok('elaser')) add('elaser', v * 0.4, vary(0.08), p); }
          else { const [v, p] = at(e, 700); if (v > 0.02 && ok('ally')) add('laser1', v * 0.18, 0.9 * vary(), p); }
          break;
        case 'hit': if (ok('hit')) add('hit', e.heavy ? 0.6 : 0.3, vary(0.1)); break;
        case 'blocked': if (ok('deny')) add('shield', 0.25, 1.4); break;
        case 'kill': {
          const [v, p] = at(e.t, e.t.sub ? 3000 : 1600);
          if (e.t.sub) add('bigboom', Math.max(0.5, v), e.t.kind === 'turret' ? 1.3 : 1, p, 1);
          else if (v > 0.02 && ok('boom')) add('boom' + (this.n++ % 3), Math.max(e.mine ? 0.45 : 0, v) * 0.85, (e.t.heavy ? 0.75 : 1) * vary(0.1), p, e.mine ? 0.5 : 0);
          if (e.mine) { const steps = [0, 2, 3, 5, 7, 10, 12]; add('kill', 0.35, 2 ** (steps[Math.min(6, e.streak - 1)] / 12) * 0.75); if (e.streak === 4 && ok('droid')) add('droid1', 0.5); }
          break;
        }
        case 'capDown': add('bigboom', 1, 0.8, 0, 1); break;
        case 'boom': { const [v, p] = at(e, 1200); if (v > 0.02 && ok('pop')) add('pop', v * 0.7, vary(0.1), p); break; }
        case 'hurt': if (ok('hurt')) { add(e.shield ? 'shield' : 'hull', e.shield ? 0.45 : 0.7, vary(0.1)); if (!e.shield && g.p.hull < 40 && ok('droid')) add('droid2', 0.6); } break;
        case 'shieldDown': add('warn', 0.5, 0.8); break;
        case 'crash': add('hull', 0.9, 0.7); break;
        case 'death': add('bigboom', 0.9, 1.2, 0, 1); break;
        case 'torpedo': add('torpedo', 0.6, vary(0.04)); break;
        case 'lock': add('lock', 0.5); break;
        case 'target': add('tick', 0.5, 0.8); break;
        case 'deny': if (ok('deny')) add('deny', 0.5); break;
        case 'overheat': add('overheat', 0.6); break;
        case 'evade': add('evade', 0.6, vary()); if (e.perfect) add('power', 0.4, 1.5); break;
        case 'boost': add('boost', 0.5, vary(0.04)); break;
        case 'whizz': if (ok('whizz')) add('whizz', 0.35, vary(0.15), at(e, 100)[1]); break;
        case 'windup': if (ok('charge')) add('charge', 0.35, 1, at(e.t, 2000)[1]); break;
        case 'missile': add('alarm', 0.6); this.alarmT = 1.2; break;
        case 'oob': add('warn', 0.5); break;
        case 'spawn': if (e.first) { this.foilT = 1.8; this.passed.clear(); } break;
        case 'phase': if (e.st === ST.FIGHT && ok('droid')) add('droid0', 0.45); break;
      }
    }
    if (this.foilT > 0 && (this.foilT -= dt) <= 0) add('foil', 0.5);
    const p = g.p;
    if (p.alive) {
      if (g.incoming && (this.alarmT -= dt) <= 0) { this.alarmT = 0.9; add('alarm', 0.4, 1.1); }
      if (p.lock > 0 && p.lock < 1 && p.torps > 0 && (this.tickT -= dt) <= 0) { this.tickT = 0.22 - p.lock * 0.14; add('tick', 0.35, 0.8 + p.lock * 0.5); }
      if (p.warn && ok('warn')) add('warn', 0.35, 1.2);
    }
    const oc = g.view.oc > 0; if (oc && !this.oc) add('power', 0.6); this.oc = oc;
    for (const t of g.targets.values()) {
      if (t.sub || this.passed.has(t.id)) continue;
      const d = Math.hypot(t.x - E.x, t.y - E.y, t.z - E.z);
      if (d < 260 && ok('flyby')) { this.passed.add(t.id); add('flyby', 0.55, vary(0.1) * (t.heavy ? 0.8 : 1), at(t, 400)[1]); if (this.passed.size > 30) this.passed.clear(); }
    }
    return out;
  }
}
