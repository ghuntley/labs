// Which sound answers which game event: [sound, volume, options]. `cap` captions it.
export function cue(e, g) {
  switch (e.type) {
    case 'hit':
      if (e.src === 'bark') return ['bark', 0.55, { vary: 0.06, also: e.crit ? 'crit' : null }];
      if (e.src === 'counter') return ['chomp', 0.6];
      if (e.src === 'flip') return null;
      if (e.src === 'chomp') return ['chomp', 0.7, { vary: 0.05 }];
      if (e.src === 'ankle') return ['ankle', 0.7];
      return [e.crit ? 'crit' : 'hit', e.crit ? 0.5 : 0.4, { vary: 0.1 }];
    case 'woof': return ['bark', 0.45, { vary: 0.08 }];
    case 'skillUse': return { shake: ['shake', 0.7], flip: ['flip', 0.9, { duck: 1, cap: 'A café table goes flying' }], howl: ['howl', 0.6, { cap: 'War howl' }], lick: ['heal', 0.6], puff: ['buff', 0.6], wind: ['buff', 0.6, { rate: 1.4 }] }[e.id] ?? null;
    case 'hurt': return e.heavy ? ['heavy', 0.8, { cap: 'Heavy hit!' }] : e.frac > 0.01 ? ['hurt', 0.45, { vary: 0.1 }] : null;
    case 'windup': return ['warn', 0.7, { cap: 'Hsss! A heavy attack is coming' }];
    case 'dodge': return e.perfect ? ['perfect', 0.8, { duck: 0.5, cap: 'Perfect dodge' }] : ['dodge', 0.7];
    case 'hop': return ['dodge', 0.35, { rate: 1.3 }];
    case 'kill': return e.kind === 'boss' ? ['bossDown', 0.75, { duck: 1.6 }] : e.kind === 'fiend' || e.kind === 'raid' ? ['bossDown', 0.9, { duck: 3, also: 'fanfare', alsoAt: 1.2 }] : ['kill', e.elite ? 0.6 : 0.4, { vary: 0.1, rate: e.elite ? 0.8 : 1 }];
    case 'spawn': return e.kind === 'boss' ? (g?.a.chain && g.s.boss < g.s.best ? ['meow', 0.4, { rate: 0.7 }] : ['bossIn', 0.7, { duck: 1.2, cap: `${e.name} appears` }]) : e.kind === 'fiend' || e.kind === 'raid' ? ['bossIn', 0.9, { rate: 0.8, duck: 1.6, cap: `${e.name} appears` }] : e.elite ? ['meow', 0.45, { rate: 0.75, cap: 'An elite cat snarls' }] : null;
    case 'kibble': return ['coin', 0.5, { streak: true }];
    case 'loot': return e.dupe ? null : [e.isNew ? 'lootNew' : 'loot', e.isNew ? 0.7 : 0.4];
    case 'nuke': return ['nuke', 0.8, { duck: 1 }];
    case 'ko': return ['ko', 0.7, { duck: 1.4, cap: 'Knocked out' }];
    case 'frenzy': return ['frenzy', 0.85, { duck: 1.2, cap: 'Frenzy!' }];
    case 'hypeFull': return ['ready', 0.6, { cap: 'Frenzy ready' }];
    case 'frenzyEnd': return ['ready', 0.4, { rate: 0.7 }];
    case 'unlock': return ['unlock', 0.75, { duck: 1, at: 0.5 }];
    case 'skill': return ['learn', 0.7];
    case 'trained': return ['learn', 0.35, { rate: 0.8 }];
    case 'ach': return ['ach', 0.55, { at: 0.3 }];
    case 'rebirth': return ['rebirth', 0.9, { duck: 3 }];
    case 'mastered': case 'chalDone': case 'ascend': return ['fanfare', 0.8, { duck: 2.5 }];
    case 'itemMax': case 'floor': case 'quest': case 'wish': return ['ach', 0.5];
    case 'buy': return ['buy', 0.6, { vary: 0.03 }];
    case 'equip': case 'polish': return ['equip', 0.6, { vary: 0.06 }];
    case 'deny': return ['deny', 0.5];
    case 'hole': return ['dig', 0.8, { also: e.kind === 'jackpot' ? 'fanfare' : 'loot', alsoAt: 0.6 }];
    case 'spell': case 'mix': return ['spell', 0.6];
    case 'harvest': return ['loot', 0.6, { rate: 0.8 }];
    case 'pet': return ['pet', 0.6, { vary: 0.1 }];
    case 'howl': return ['howl', 0.7];
    case 'peerHowl': return ['howl', 0.22, { rate: 1.2, vary: 0.1 }];
    case 'chorus': return ['chorus', 0.8, { duck: 2, cap: 'The pack howls together' }];
    case 'gift': return ['gift', 0.7, { cap: 'A packmate tossed you a bone' }];
    case 'raidStart': return ['alarm', 0.55, { cap: `Rift Raid: ${e.name}` }];
    case 'fiendReady': return ['ready', 0.35, { rate: 0.6 }];
    case 'shieldBreak': return ['shield', 0.7];
    case 'enrage': return ['bossIn', 0.5, { rate: 1.2, cap: e.text }];
    case 'surprise': return ['loot', 0.5, { rate: 1.2 }];
    case 'troll': case 'chalFail': return ['deny', 0.7, { rate: 0.7 }];
    case 'liveOn': return ['woof', 0.5];
  }
  return null;
}
export function musicFor(g, scene) {
  if (!g) return 'title';
  if (g.a.frenzy > 0) return 'frenzy';
  if (g.a.mode === 'fiend' || g.a.mode === 'raid') return 'boss';
  if (g.a.mode === 'boss' && !g.a.auto) return 'boss';
  return scene;
}
