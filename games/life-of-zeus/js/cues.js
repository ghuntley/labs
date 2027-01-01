// Which sound answers which event. Shared by live playback and offline capture.
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19];
const semi = n => 2 ** (n / 12);
const VOICE = { muse: 'v_muse', cronus: 'v_low', zeus: 'v_mid', poseidon: 'v_mid', hades: 'v_low', brontes: 'v_low', hera: 'v_high', rhea: 'v_high', metis: 'v_high', demeter: 'v_high', hestia: 'v_high', atropos: 'v_high', kampe: 'v_high', typhon: 'v_beast', amalthea: 'v_goat', kid: 'v_high' };
const STRIKE = { rock: 'impact', goblet: 'block', slam: 'impact', fist: 'impact', grab: 'impact', sting: 'splat', spit: 'splat', flame: 'fire', bite: 'bite', cut: 'slice', sickle: 'slice' };

// → [name, volume, { rate, vary, at, duck, gap }] or a list of them.
export function cue(e, mine = true) {
  const q = mine ? 1 : 0.3, boss = e.boss ?? e.f?.boss, obj = e.obj ?? e.f?.objective;
  switch (e.type) {
    case 'jump': return mine ? ['jump', 0.6, { vary: 0.06 }] : null;
    case 'jump2': return mine ? ['jump2', 0.6] : null;
    case 'land': return mine && e.v > 600 ? ['land', 0.6, { vary: 0.1 }] : null;
    case 'dash': return ['dash', 0.7 * q, { vary: 0.06 }];
    case 'shoot': return [e.heavy ? 'heavy' : e.kind === 'spark' ? 'spark' : 'bolt', (e.heavy ? 0.6 : 0.42) * q, { vary: 0.07 }];
    case 'wail': return ['wail', 0.6, { vary: 0.05 }];
    case 'hit': return e.kind === 'ally' ? null : ['hit', (e.kind === 'heavy' ? 0.7 : 0.45) * q, { vary: 0.1, gap: 0.04 }];
    case 'block': return mine ? ['block', 0.5, { vary: 0.08, gap: 0.08 }] : null;
    case 'kill': return boss || obj ? null : ['kill', 0.65 * (mine ? 1 : 0.5), { vary: 0.08, gap: 0.05 }];
    case 'smite': return e.ghost ? ['heavy', 0.3] : ['smite', 0.85 * (mine ? 1 : 0.35), { duck: mine ? 0.5 : 0, vary: 0.05 }];
    case 'blast': return e.kind === 'smite' ? ['clap', 0.8, { duck: 0.4 }] : ['heavy', 0.5];
    case 'hurt': return mine ? ['hurt', 0.85, { duck: 0.4 }] : null;
    case 'dodge': return mine ? ['dodge', 0.7] : null;
    case 'aegis': return ['block', 0.8, { rate: 0.7 }];
    case 'refuse': return mine ? ['refuse', 0.6, { gap: 0.25 }] : null;
    case 'stormReady': return mine ? ['ready', 0.5, { gap: 2 }] : null;
    case 'revive': return ['chime', 0.7];
    case 'down': return mine ? ['fall', 0.8, { duck: 1.5 }] : ['hurt', 0.3];
    case 'mult': return mine ? ['coin', 0.5, { rate: semi(e.mult ?? 2) }] : null;
    case 'pickup': {
      if (!mine) return null;
      if (e.kind === 'nectar') return ['heal', 0.7];
      if (e.kind === 'glory') return ['coin', 0.6, { rate: semi(SCALE[Math.min(8, e.n || 0)]) }];
      if (e.kind === 'charge') return ['ready', 0.6];
      return ['pickup', 0.7, { rate: semi(SCALE[Math.min(8, e.n || 0)]) * (e.kind === 'ember' || e.kind === 'memory' ? 0.75 : 1) }];
    }
    case 'warn': return ['warn', 0.45, { gap: 0.25, rate: e.kind === 'cut' ? 1.5 : e.kind === 'grab' ? 0.6 : 1 }];
    case 'windup': return e.kind === 'harpy' ? ['shriek', 0.5, { vary: 0.1, gap: 0.3 }] : ['windup', 0.55, { gap: 0.15, rate: e.kind === 'brute' ? 0.6 : 1 }];
    case 'lunge': return ['lunge', 0.6, { vary: 0.1, gap: 0.1 }];
    case 'foeShoot': return ['shootFoe', 0.55, { vary: 0.1, gap: 0.08 }];
    case 'strike': { const s = STRIKE[e.kind]; return s ? [s, s === 'impact' ? 0.6 : 0.55, { vary: 0.08, gap: 0.09 }] : null; }
    case 'burst': return ['boom', 0.6];
    case 'crash': return ['impact', 0.9, { rate: 0.8 }];
    case 'exposed': return ['ready', 0.8, { rate: 0.75 }];
    case 'rage': return ['roar', 0.8, { duck: 1 }];
    case 'bossMove': return ['windup', 0.7, { rate: 0.5 }];
    case 'bossIn': return [['gong', 0.8, { duck: 1.5 }], ['roar', e.kind === 'atropos' ? 0 : 0.7, { at: 0.2, rate: e.kind === 'kampe' ? 1.4 : 0.9 }]];
    case 'bossDown': return [['boom', 0.9, { duck: 2 }], ['shatter', 0.6], ['fanfare', 0.7, { at: 0.9 }]];
    case 'blink': return ['jump2', 0.5, { rate: 0.7 }];
    case 'kindle': return e.n >= 3 ? [['kindle', 0.9, { rate: 1.5 }], ['ascend', 0.8]] : ['kindle', 0.8, { rate: semi(e.n * 5 - 5) }];
    case 'gulp': return ['gulp', 0.9, { at: 0.3 }];
    case 'swallow': return ['gulp', 0.8, { rate: 0.6 }];
    case 'escaped': case 'unseen': case 'stoneIn': case 'exitOpen': case 'rallyReady': return ['ready', 0.6, { rate: 0.8 }];
    case 'grow': return ['grow', 0.8, { duck: 1 }];
    case 'combDrop': return ['land', 0.8, { rate: 1.6 }];
    case 'clash': return ['clash', 0.32, { vary: 0.04 }];
    case 'gazeWarn': return ['dread', 0.9, { duck: 1.2 }];
    case 'herb': case 'brew': case 'served': case 'lot': return ['chime', 0.7];
    case 'rally': return [['chime', 0.8], ['cheer', 0.4]];
    case 'unchain': return [['chain', 0.8], ['chime', 0.5, { at: 0.2 }]];
    case 'spew': return ['spew', 0.8];
    case 'rumble': return ['rumble', 0.9, { duck: 1 }];
    case 'ascend': return ['ascend', 1, { duck: 2.5 }];
    case 'rampage': return ['gong', 0.5, { rate: 1.5 }];
    case 'rampageEnd': return ['warn', 0.6, { rate: 0.7 }];
    case 'year': return ['gong', 0.25, { rate: 1.5, gap: 1 }];
    case 'hundred': return ['roar', 0.35, { rate: 0.7 }];
    case 'boulder': return ['impact', 0.5, { at: 0.25, gap: 0.1 }];
    case 'prayer': return ['v_muse', 0.6, { rate: e.req === 'hubris' ? 0.7 : 1.2, gap: 0.5 }];
    case 'answered': return e.req === 'hubris' ? ['smite', 0.6, { duck: 0.4 }] : e.req === 'rain' ? ['rain', 0.9] : ['chime', 0.6];
    case 'unanswered': return ['refuse', 0.8, { rate: 0.7 }];
    case 'snipFar': return ['snip', 0.7];
    case 'snip': return [['snip', 1], ['gong', 0.5, { rate: 0.6, at: 0.1 }]];
    case 'theend': return ['gong', 0.5, { rate: 0.5, at: 0.4 }];
    case 'knock': return ['knock', 0.8];
    case 'crack': return ['crack', 0.9, { rate: 0.8 + e.n * 0.15 }];
    case 'shatterEnd': return [['shatter', 0.9], ['fanfare', 0.7, { at: 1.0 }]];
    case 'loop': return [['grow', 0.9, { rate: 0.8 }], ['kindle', 0.8, { at: 2.4 }]];
    case 'clear': return ['fanfare', 0.7, { duck: 2 }];
    case 'concord': return mine ? ['coin', 0.35, { rate: 0.75, gap: 0.6 }] : null;
    case 'wrath': return [['ascend', 0.8, { duck: 1.5 }]];
    case 'breach': return ['hurt', 0.4, { rate: 0.7, gap: 0.3 }];
    case 'wave': return ['gong', 0.5, { rate: 1.2 }];
    case 'say': return [VOICE[e.who] || 'v_mid', 0.55, { vary: 0.06 }];
  }
  return null;
}
export const cues = (e, mine) => { const c = cue(e, mine); return !c ? [] : (Array.isArray(c[0]) ? c : [c]).filter(x => x[1] > 0); };
