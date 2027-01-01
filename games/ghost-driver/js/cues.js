// Maps simulation events to sounds, music layers and spoken lines.
// Pure logic shared by live playback and offline capture.
import { T } from './tuning.js';
import { VOICE } from './voice.js';

const SCALE = [0, 3, 5, 7, 10, 12, 15, 17]; // C minor pentatonic
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

export class Cues {
  constructor(rand = Math.random) { this.rand = rand; this.last = {}; this.t = 0; this.cool = {}; this.heart = 0; this.count = 0; }
  pick(base, n) { let i = Math.floor(this.rand() * n); if (i === this.last[base]) i = (i + 1) % n; this.last[base] = i; return i; }
  vary(a = 0.06) { return 1 + (this.rand() * 2 - 1) * a; }

  frame(g, events, dt) {
    this.t += dt;
    const out = [], p = g.p;
    const add = (name, gain = 1, o = {}) => {
      const gap = o.gap ?? 0.04;
      if (this.cool[name] > this.t) return;
      this.cool[name] = this.t + gap;
      out.push({ name, gain, rate: o.rate || 1, pan: o.pan || 0, duck: o.duck || 0 });
    };
    const pan = x => x === undefined ? 0 : clamp((x - p.x) / 8, -0.8, 0.8);
    const far = s => s === undefined ? 1 : clamp(1 - Math.abs(s - p.s) / 160, 0.15, 1);
    const alt = (a, b) => this.pick(a, 2) ? b : a;

    for (const e of events) switch (e.type) {
      case 'go': add('go', 0.7); break;
      case 'surge': if (g.phase !== 'escape' && p.possessT <= 0) add('surge', 0.8, { duck: 0.5 }); break;
      case 'surgeEnd': add('surgeEnd', 0.6); break;
      case 'refuse': add('refuse', 0.7, { gap: 0.3 }); break;
      case 'charged': add('charged', 0.5); break;
      case 'vanish': add('vanish', 0.8); if (e.perfect) add('perfect', 0.8, { duck: 1 }); break;
      case 'appear': add('appear', 0.6); break;
      case 'wisp': add('wisp', 0.32, { rate: 2 ** (SCALE[Math.min(SCALE.length - 1, e.n)] / 12), gap: 0.03 }); break;
      case 'hurt': add(alt('crash', 'crash2'), 1, { rate: this.vary(), duck: 1 }); break;
      case 'scrape': case 'clip': add('clip', 0.6, { rate: this.vary(0.1), pan: e.side ? e.side * 0.7 : pan(e.x), gap: 0.2 }); break;
      case 'bump': add('bump', 0.8, { rate: this.vary(0.1), pan: pan(e.x), gap: 0.2 }); break;
      case 'smash': add(alt('smash', 'smash2'), e.big ? 0.9 : 0.6, { rate: this.vary(0.1) * (e.big ? 0.8 : 1), pan: pan(e.x), gap: 0.08 }); break;
      case 'dent': add('smash', 1, { rate: 0.7, duck: 0.5 }); break;
      case 'takedown': add(alt('boom', 'boom2'), 0.85 * far(e.c.s), { rate: this.vary(0.08) * (e.c.kind === 'heavy' ? 0.8 : 1), pan: pan(e.c.x), duck: 0.7, gap: 0.12 }); break;
      case 'thud': add('thud', 0.5 * far(e.s), { rate: this.vary(0.1), pan: pan(e.x), gap: 0.15 }); break;
      case 'breakthrough': add('boom', 1, { rate: 0.9, duck: 1 }); add('crash2', 0.7); break;
      case 'windup': {
        const n = { side: 'warnSide', ram: 'warnRam', check: 'warnCheck', drop: 'warnDrop' }[e.c.move] || 'warnSide';
        add(n, 0.8, { pan: pan(e.c.x) }); break;
      }
      case 'strike': if (e.c.move !== 'drop') add('strike', 0.7, { pan: pan(e.c.x), rate: this.vary() }); break;
      case 'snareWarn': add('warnFlare', 0.7, { pan: pan(e.z.x) }); break;
      case 'mines': add('warnDrop', 0.5, { rate: 1.4, gap: 0.5 }); break;
      case 'snare': add('zap', 0.6, { pan: pan(e.z.x), rate: this.vary(), gap: 0.1 }); break;
      case 'blockAhead': add('alarm', e.m.sealed ? 0.9 : 0.6, { rate: e.m.sealed ? 0.8 : 1 }); break;
      case 'fenceAhead': add('alarm', 0.9, { rate: 0.7 }); add('riser', 0.5, { rate: 0.5 }); break;
      case 'feintReady': add('feintReady', 0.8); break;
      case 'feint': add('feint', 0.9, { duck: 1 }); break;
      case 'possess': add('possess', 0.9, { duck: 1 }); break;
      case 'possessWarn': add('possessWarn', 0.7); break;
      case 'riftAhead': add('riftNear', 0.8, { pan: pan(e.r.x) }); break;
      case 'rift': add('rift', 0.9, { duck: 1 }); break;
      case 'riftExit': add('riftExit', 0.9, { duck: 0.8 }); break;
      case 'mult': add('mult', 0.6, { rate: 2 ** ([0, 0, 0, 3, 5, 7][e.mult] / 12) }); break;
      case 'chainEnd': add('chainEnd', 0.5); break;
      case 'clear': add('clear', 0.8, { duck: 1 }); break;
      case 'busted': add(g.mode === 'pack' ? 'boom' : 'busted', 1, { duck: 1 }); break;
      case 'respawn': add('appear', 0.9, { rate: 0.8 }); break;
      case 'escape': add('escape', 1, { duck: 1 }); break;
      case 'relic': if (e.mine) add('relic', 0.8); break;
      case 'cover': if (e.mine || e.saved) add('cover', 0.8); break;
      case 'enforcer': add('alarm', 0.9, { rate: 0.7 }); break;
      case 'enfKill': add('boom', 1, { rate: 0.75, duck: 1 }); if (e.mine || e.helped) add('clear', 0.6); break;
      case 'heatEnd': add('clear', 0.9, { duck: 1 }); break;
      case 'draft': add('pass2', 0.4, { rate: 0.7 }); break;
      case 'style':
        if (e.kind === 'near') add('pass' + (this.pick('pass', 3) + 1), 0.7, { rate: this.vary(0.08), pan: e.side * 0.7 });
        else if (e.kind === 'close') { add('close', 0.8, { pan: e.side * 0.7 }); add('pass3', 0.5, { rate: 1.1, pan: e.side * 0.7 }); }
        else if (e.kind === 'phase') add('phase', 0.6, { rate: this.vary(0.1), gap: 0.1 });
        else if (e.kind === 'dodge') add('dodge', 0.7);
        else if (e.kind === 'thread' || e.kind === 'lost') add('dodge', 0.6, { rate: 1.26 });
        else if (e.kind === 'ghosted') add('perfect', 0.5, { rate: 1.2 });
        break;
    }
    // passing traffic is audible even without a near miss
    for (const c of g.cars) {
      if (c.skip || c.hit || c.heard) continue;
      const d = c.s - p.s;
      if (d < 6 && d > -4) { c.heard = true; if (Math.abs(c.x - p.x) < 7 && p.riftT <= 0) add('pass' + (this.pick('pass', 3) + 1), 0.22, { rate: this.vary(0.1) * (c.kind >= 4 ? 0.7 : 1), pan: pan(c.x), gap: 0.15 }); }
    }
    if (p.alive && p.hp < 30 && g.phase === 'run') { this.heart -= dt; if (this.heart <= 0) { this.heart = 1.0; add('heart', 0.7); } }
    if (g.phase === 'count') { const n = Math.ceil(-g.heatMs / 1000); if (n !== this.count && n > 0 && n <= 3) add('tick', 0.8); this.count = n; }
    if (this.watching && !out) {
      const r = this.watching, d = (r.s - g.p.s) / Math.max(30, g.p.v);
      if (r.used || d < 0) this.watching = null;
      else if (d < 1.3 && this.busy <= 0.3) { this.watching = null; say('watch', true); }
    }
    return out;
  }
}

// Continuous layers: [gain, rate] per loop.
export function loopsFor(g) {
  const p = g.p, on = p.alive ? 1 : 0, sp = clamp(p.v / 130, 0, 1.2);
  // fake gearbox so the engine climbs and drops
  const gears = [0, 30, 45, 58, 72, 90, 140];
  let gi = 0; while (gi < gears.length - 2 && p.v > gears[gi + 1]) gi++;
  const rpm = clamp((p.v - gears[gi]) / (gears[gi + 1] - gears[gi]), 0, 1);
  let siren = 0;
  for (const c of g.cops) if (!c.dead && c.state !== 'leave') siren = Math.max(siren, 1 - Math.abs(c.s - p.s) / 120);
  if (g.enforcer && !g.enforcer.dead) siren = Math.max(siren, 0.6);
  const ghost = p.vanishT > 0 || p.riftT > 0;
  const slow = 0.6 + 0.4 * g.timeScale;
  return {
    engine: [on * (ghost ? 0.05 : 0.16 + sp * 0.08), (0.75 + gi * 0.12 + rpm * 0.55) * slow],
    wind: [on * (0.05 + sp * sp * 0.3), 0.7 + sp * 0.6],
    rush: [on && (p.surge || p.burst > 10) ? 0.3 : 0, 0.8 + sp * 0.3],
    siren: [siren * (ghost ? 0.03 : 0.09), slow],
    skid: [on && !ghost ? (p.drift > 0.6 ? 0.07 : 0) + (p.brake && p.v > 36 ? 0.12 : 0) : 0, 1],
    rotor: [g.heli ? g.heli.on * 0.3 : 0, 1],
    grind: [on && p.scrape ? 0.18 : 0, 1],
  };
}

export const SONG_FOR = ['coast', 'coast', 'cliffs', 'cliffs', 'fence'];
export function scoreFor(g) {
  if (!g) return { song: 'coast', base: 1, drums: 0, bass: 0.5, lead: 0, rush: 0, cut: 5000, level: 0.8 };
  const p = g.p, song = SONG_FOR[((g.chapter % 5) + 5) % 5];
  const s = { song, base: 1, drums: 1, bass: 1, lead: 0, rush: 0, cut: 16000, level: 1 };
  const hunted = g.cops.some(c => !c.dead && c.state !== 'leave') || !!g.enforcer;
  if (g.phase === 'intro' || g.phase === 'count') return { ...s, drums: 0, bass: 0.6, cut: 3000 };
  if (g.phase === 'busted' || (g.over && !g.won)) return { ...s, drums: 0, bass: 0, cut: 900, level: 0.7 };
  if (g.phase === 'escape' || g.phase === 'podium' || g.over) return { ...s, drums: g.phase === 'escape' ? 1 : 0, bass: 0.7, lead: 1, level: 0.85 };
  if (p.riftT > 0) return { ...s, drums: 0, bass: 0.8, lead: 0.8, cut: 1400 };
  if (g.fence && !g.fence.done && g.fence.s - p.s < 260) return { ...s, drums: 0, bass: 0, rush: 0.6, cut: 2500, level: 0.8 };
  if (hunted || g.mult >= 2 || g.chapter % 5 === 4) s.lead = 1;
  if (p.surge || p.possessT > 0) { s.rush = 1; s.lead = 1; }
  if (p.vanishT > 0) s.cut = 1200;
  if (p.brake) s.cut = 1800;
  if (!p.alive) { s.cut = 700; s.drums = 0.4; }
  return s;
}

// ------------------------------------------------------------ narration
// [priority, cooldown seconds, chance]
const LINES = {
  intro: [9, 0], ch1: [9, 0], ch2: [9, 0], ch3: [9, 0], ch4: [9, 0], fence: [10, 0], escape: [10, 0], escapeTorn: [10, 0], busted: [10, 0], pack: [9, 0], packWin: [9, 0],
  possess: [7, 30], riftAhead: [7, 40], watch: [8, 40], riftExit: [6, 30], feint: [6, 25], glimpse: [5, 200],
  perfect: [4, 40, 0.7], ghosted: [5, 30], surge: [3, 45, 0.5], vanish: [3, 50, 0.35], takedown: [3, 40, 0.4], bait: [4, 60, 0.5], chain: [4, 60], low: [5, 60],
  dStart: [5, 60], dBlock: [5, 20, 0.7], dSealed: [7, 10], dSpikes: [2, 40, 0.5], dHeli: [6, 30], dHeavy: [5, 40], dEnforcer: [7, 20], dLost: [3, 40],
  cChase: [2, 25, 0.4], cRam: [2, 30, 0.4], cGone: [3, 25, 0.5], cDown: [2, 25, 0.35], cFast: [2, 35, 0.3], cFeint: [6, 20],
};

export class Narrator {
  constructor(rand = Math.random) { this.rand = rand; this.reset(); this.idx = {}; }
  reset() { this.t = 0; this.busy = 0; this.pri = 0; this.quiet = 0; this.said = {}; this.queue = null; this.who = ''; this.watching = null; }
  line(key) {
    const set = VOICE[key]; if (!set) return null;
    const i = this.idx[key] === undefined ? Math.floor(this.rand() * set.length) : (this.idx[key] + 1) % set.length;
    this.idx[key] = i;
    const [at, len, text, who] = set[i];
    return { key, at, len, text, who };
  }
  want(key, force = false) {
    const [pri, cool, chance = 1] = LINES[key] || [1, 10];
    if (!force) {
      if (this.said[key] !== undefined && this.t - this.said[key] < cool) return null;
      if (this.rand() > chance) return null;
      if (this.busy > 0 && !(pri >= 9 && pri > this.pri) && !(pri >= 7 && this.pri <= 3)) {
        if (pri >= 6 && (!this.queue || this.queue.pri < pri)) this.queue = { key, pri, until: this.t + 5 };
        return null;
      }
      if (pri < 6 && this.quiet > 0) return null;
    }
    const l = this.line(key); if (!l) return null;
    this.said[key] = this.t; this.busy = l.len; this.pri = pri; this.who = l.who;
    this.quiet = l.len + (l.who === 'n' ? T.narrationGapSec : T.narrationGapSec * 0.6);
    return l;
  }
  frame(g, events, dt) {
    this.t += dt; this.busy -= dt; this.quiet -= dt;
    let out = null;
    const say = (k, f) => { if (out && (LINES[k]?.[0] || 0) <= this.pri) return; const l = this.want(k, f); if (l) out = l; };
    if (this.queue && this.busy <= 0) { const q = this.queue; this.queue = null; if (q.until > this.t) say(q.key, true); }
    for (const e of events) switch (e.type) {
      case 'intro': say(g.mode === 'pack' ? 'pack' : 'intro', true); break;
      case 'go': if (g.mode === 'solo' && g.chapter === 0) this.queue = { key: 'dStart', pri: 5, until: this.t + 8 }; break;
      case 'chapter': { const c = e.chapter % 5; if (c > 0) say('ch' + c, true); else if (e.chapter >= 5) say('glimpse'); break; }
      case 'heat': if (this.said.pack === undefined) say('pack', true); break;
      case 'heatEnd': if (g.standings()[0]?.me) say('packWin', true); break;
      case 'surge': if (g.phase === 'run' && g.p.possessT <= 0) say(this.rand() < 0.7 ? 'surge' : 'cFast'); break;
      case 'vanish': if (g.fence && g.fence.s - g.p.s < 200) break; say(e.perfect ? 'perfect' : this.rand() < 0.5 ? 'vanish' : 'cGone'); break;
      case 'feintReady': say('cFeint'); break;
      case 'feint': say('feint', this.said.feint === undefined); break;
      case 'possess': say('possess'); break;
      case 'riftAhead': say('riftAhead'); if (out?.key === 'riftAhead') this.watching = e.r; break;
      case 'riftExit': say('riftExit'); break;
      case 'takedown': if (e.how !== 'feint' && e.how !== 'blast') say(e.how === 'bait' || e.how === 'decoy' ? 'bait' : this.rand() < 0.5 ? 'takedown' : 'cDown'); break;
      case 'cop': if (e.c.kind === 'heavy') say('dHeavy'); else say('cChase'); break;
      case 'windup': if (e.c.move === 'side') say('cRam'); break;
      case 'blockAhead': say(e.m.sealed ? 'dSealed' : 'dBlock'); break;
      case 'spikes': say('dSpikes'); break;
      case 'heli': say('dHeli'); break;
      case 'enforcer': say('dEnforcer'); break;
      case 'lost': say('dLost'); break;
      case 'mult': if (e.mult === 3) say('chain'); else if (e.mult === 4) say('glimpse'); break;
      case 'style': if (e.kind === 'ghosted') say('ghosted'); break;
      case 'hurt': if (g.p.hp < 30 && g.p.hp > 0 && g.mode === 'solo') say('low'); break;
      case 'fenceAhead': say('fence', true); break;
      case 'escape': say(e.ghosted ? 'escape' : 'escapeTorn', true); break;
      case 'busted': if (g.mode === 'solo') say('busted', true); break;
    }
    if (this.watching && !out) {
      const r = this.watching, d = (r.s - g.p.s) / Math.max(30, g.p.v);
      if (r.used || d < 0) this.watching = null;
      else if (d < 1.3 && this.busy <= 0.3) { this.watching = null; say('watch', true); }
    }
    return out;
  }
}
