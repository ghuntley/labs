// Maps game events to sound cues. Shared by live play and the trailer mix.
import { T } from '../core/tuning.js';

const STORY = { gold: 'chime', login: 'tele', tele: 'tele', levelup: 'level', board: 'chime', gate: 'gate', alarm: 'alarm', boom: 'bigboom', shatter: 'shatter', transform: 'transform', power: 'transform', cataclyst: 'shatter', ending: 'chime' };
const CAST = { nova: 'nova', blast: 'fire', dash: 'dash', chain: 'zap', rain: 'rain', beam: 'beam' };
const BEAST = /wolf|troll|cyclops|minotaur|dragon|Dragon|kaiju|bytor|grue|golem|snowdog|orc/;

export class Cues {
  constructor() { this.t = 0; this.last = {}; this.n = 0; this.streak = 0; this.streakT = 0; this.stepT = 0; }
  frame(g, events, dt, yaw = 0) {
    const out = [], sim = g.sim; if (!sim) return out;
    const p = sim.p, k = sim.k; this.t += dt;
    const add = (name, gain = 1, o = {}) => {
      if (this.t - (this.last[name] ?? -9) < (o.gap ?? 0.05)) return;
      this.last[name] = this.t;
      let pan = 0;
      if (o.at) {
        const dx = o.at.x - p.x, dz = o.at.z - p.z, d = Math.hypot(dx, dz) / k;
        gain *= Math.max(0, 1 - d / (o.range || 50)); if (gain < 0.05) return;
        if (d > 1) pan = Math.max(-0.8, Math.min(0.8, (-dx * Math.cos(yaw) + dz * Math.sin(yaw)) / (d * k)));
      }
      const rate = (o.rate || 1) * (o.fixed ? 1 : 1 + (Math.random() * 2 - 1) * T.pitchJitter);
      out.push({ name, gain: Math.min(1.2, gain), rate, pan, duck: o.duck || 0 });
    };
    const v = (n, c) => n + (this.n++ % c);
    const low = p.form ? 0.6 : 1;
    for (const e of events) switch (e.k) {
      case 'swing': add(e.fin ? 'heavy' : v('swing', 3), 0.7, { rate: low }); break;
      case 'hit': if (e.ally) add(v('hit', 3), 0.25, { at: e, gap: 0.12 }); else add(e.crit ? 'crit' : e.heavy ? 'bighit' : v('hit', 3), e.heavy ? 0.9 : 0.7, { at: e, rate: p.form ? 0.7 : 1, gap: 0.04 }); break;
      case 'kill': if (e.e.boss) { add('bigboom', 1, { duck: 1 }); add('fanfare', 0.6, { fixed: 1 }); } else add(e.e.d.giant ? 'boom1' : 'kill', 0.7, { at: e.e }); break;
      case 'hurt': add('hurt', 0.8, { gap: 0.15 }); break;
      case 'shoot': if (e.team === 0) { if (!e.big) add('bolt', 0.5, { at: e, rate: low, gap: 0.08 }); } else add('ebolt', 0.5, { at: e, gap: 0.1 }); break;
      case 'impact': add('impact', 0.4, { at: e, gap: 0.08 }); break;
      case 'boom': add(e.soft ? 'bighit' : v('boom', 2), e.soft ? 0.6 : 0.7, { at: e, range: 70, gap: 0.1, duck: 0.5 }); break;
      case 'cast': add(CAST[e.ab.kind], 0.8, { rate: p.form ? 0.75 : 1 }); break;
      case 'blast': add(e.h.shape === 'line' ? 'beam' : e.h.shape === 'cone' ? 'fire' : e.h.r > 6 * k ? 'boom0' : 'bighit', 0.6, { at: e.h, range: 60, gap: 0.12 }); break;
      case 'warn': add('warn', 0.5, { gap: 0.6, fixed: 1 }); break;
      case 'windup': if (e.e.mode !== 'melee') add('windup', 0.35, { at: e.e, gap: 0.4 }); break;
      case 'eswing': add(v('swing', 3), 0.4, { at: e.e, rate: 0.8 }); break;
      case 'aggro': if (BEAST.test(e.e.type)) add(e.e.boss ? 'roar' : 'growl', 0.6, { at: e.e, gap: 2, range: 80 }); break;
      case 'boss': case 'rage': add(/sixer|overseer|titan|dread|lich|thief/.test(e.e.type) ? 'gate' : 'roar', 0.9, { duck: 1, gap: 1 }); break;
      case 'dodge': add('dodge', 0.6); break;
      case 'perfect': add('perfect', 0.7, { fixed: 1 }); break;
      case 'jump': add('jump', 0.6); break;
      case 'land': add(p.form ? 'stomp' : 'land', Math.min(1, e.v / 15)); break;
      case 'heal': add('heal', 0.7, { fixed: 1 }); break;
      case 'mount': add('mount', 0.6); break;
      case 'deny': add('deny', e.quiet ? 0.3 : 0.6, { gap: 0.4, fixed: 1 }); break;
      case 'toast': add(e.kind === 'deny' ? 'deny' : e.kind === 'quest' ? 'quest' : 'ui', 0.6, { fixed: 1 }); break;
      case 'loot': this.streak = this.t - this.streakT < T.streakResetS ? Math.min(8, this.streak + 1) : 0; this.streakT = this.t; add(e.c.kind === 'heal' ? 'heal' : 'coin', 0.5, { rate: 2 ** ([0, 2, 4, 5, 7, 9, 11, 12, 14][this.streak] / 12), fixed: 1 }); break;
      case 'got': add('pickup', 0.7, { rate: 2 ** (e.n * 2 / 12), fixed: 1 }); break;
      case 'lore': add('page', 0.8, { fixed: 1 }); break;
      case 'level': add('level', 0.7, { fixed: 1, duck: 1 }); break;
      case 'relic': add(e.major ? 'fanfare' : 'pickup', 0.8, { fixed: 1, duck: 1 }); break;
      case 'gear': add(e.quiet ? 'use' : 'pickup', 0.6, { fixed: 1 }); break;
      case 'perk': case 'credits': add(e.k === 'perk' ? 'right' : 'coin', 0.6, { fixed: 1 }); break;
      case 'score': add('chime', 0.7, { fixed: 1 }); break;
      case 'sidedone': case 'raidwon': add('fanfare', 0.7, { fixed: 1, duck: 1 }); break;
      case 'raid': add('chime', 0.5, { fixed: 1 }); break;
      case 'use': add('use', 0.6); break;
      case 'right': add('right', 0.7, { fixed: 1 }); break;
      case 'wrong': add('wrong', 0.7, { fixed: 1 }); break;
      case 'died': add('die', 0.8, { fixed: 1, duck: 1 }); break;
      case 'respawn': add('tele', 0.5); break;
      case 'trap': add('bighit', 0.6); break;
      case 'wave': if (e.n > 1) add('warn', 0.6, { rate: 0.75, fixed: 1 }); break;
      case 'fx': if (STORY[e.fx]) add(STORY[e.fx], 0.7, { fixed: 1, duck: 0.6 }); break;
      case 'modal': if (e.m?.k === 'panel') add('open', 0.6); if (e.m?.k === 'chapter') add('fanfare', 0.6, { fixed: 1, duck: 1 }); break;
      case 'gamestart': add('a_coin', 0.8, { fixed: 1 }); break;
      case 'peerfx': add(e.kind === 'heal' ? 'heal' : e.kind === 'cheer' ? 'chime' : 'nova', 0.4, { at: e }); break;
    }
    if (p.ground && p.speed > 1.5 && !g.modal) {
      this.stepT -= dt * p.speed / (p.form ? k * 1.3 : p.mount ? 4 : 2.3);
      if (this.stepT <= 0) { this.stepT = 1; add(p.form ? 'stomp' : v('step', 2), p.form ? 0.5 : 0.5); }
    }
    return out;
  }
  arcade(list) {
    const out = [];
    for (const s of list) {
      if (Array.isArray(s)) {
        if (s[0] === 'note') out.push({ name: 'note', gain: 0.7, rate: 2 ** ((s[1] - 69) / 12) });
        else { out.push({ name: 'kick', gain: s[2] % 2 ? 0.4 : 0.7, rate: 1 }); out.push({ name: 'bass', gain: 0.6, rate: 2 ** ((s[1] - 45) / 12) }); }
      } else out.push({ name: 'a_' + s, gain: 0.8, rate: 1 });
    }
    return out;
  }
}

// Loop lengths in seconds; each file carries half a second of padding on both sides.
const BPM = { theme: 96, stacks: 72, home: 92, ludus: 84, wonder: 80, sorrow: 64, ending: 76, east: 76, stealth: 104, tomb: 70, menace: 96, city: 100, club: 124, battle: 138, boss: 150 };
export const LOOPS = Object.fromEntries(Object.entries(BPM).map(([k, b]) => [k, 64 * 60 / b]));
const BY_MOOD = { mystery: 'wonder', explore: 'ludus', chill: 'home', stacks: 'stacks', dungeon: 'tomb', hub: 'theme', ioi: 'menace', club: 'club', battle: 'battle', arcade: 'club', sad: 'sorrow' };
const BY_ZONE = { forest: 'tomb', neonoir: 'city', archaide: 'city', arcade: 'home', lanes: 'home', frobozz: 'ludus', dojo: 'east', axrenox: 'city', tyrell: 'menace', syrinx: 'menace', columbus: 'city', indent: 'stealth', third: 'menace', office: 'ending', tokusatsu: 'east', invitation: 'theme', grail: 'home' };
const BY_CHAPTER = { 14: 'menace', 16: 'sorrow', 19: 'sorrow', 24: 'menace', 25: 'sorrow', 28: 'stealth', 29: 'menace', 30: 'stealth', 31: 'stealth', 39: 'ending' };

/** Which piece of the score suits this moment. */
export function scoreFor(g) {
  const sim = g.sim, L = sim.L, ch = g.run ? g.cur.ch : -1;
  if (g.modal?.k === 'game' && g.modal.phase === 'play') return null;
  if (g.modal?.k === 'chapter' && g.modal.end) return 'ending';
  if (sim.p.combat > 0 && !sim.p.dead) {
    let any = false;
    for (const e of sim.ents) if (e.team === 1 && !e.dead && !e.passive && e.st !== 'idle' && e.st !== 'return') { if (e.boss) return 'boss'; any = true; }
    if (any) return 'battle';
  }
  if (g.look === 'burn') return 'sorrow';
  return BY_CHAPTER[ch] || BY_ZONE[L.id] || BY_MOOD[L.music] || 'ludus';
}
export function ambienceFor(g) {
  const L = g.sim.L;
  if (L.fx.some(f => f.k === 'rain')) return ['rainfall', 0.16];
  if (L.indoor) return ['hum', L.music === 'dungeon' || L.look === 'cold' || L.look === 'hangar' ? 0.12 : 0.04];
  if (L.void || L.look === 'space' || L.look === 'holodeck') return ['hum', 0.1];
  return ['wind', L.real || L.giant ? 0.12 : 0.07];
}
