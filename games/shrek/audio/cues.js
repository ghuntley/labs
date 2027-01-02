// Pure data about the score, safe to import from simulation code.
// TEMPO[id] is beats per minute. METER[id] is beats per bar where it is not 4.
export const TEMPO = {
  title: 96, fairytale: 84, romp: 124, mischief: 112, swamp: 88, sneaky: 100, chase: 152, whimsy: 132, villain: 92, gameshow: 128,
  duloc: 120, fanfare: 112, brawl: 140, travel: 108, dread: 60, peril: 132, dragon_theme: 76, escape: 156, romance_comic: 138, tender: 72,
  stars: 66, morning: 96, folkdance: 120, kungfu: 136, courtship: 104, longing: 70, sorrow: 60, resolve: 84, flight: 120, wedding: 80,
  suspense: 90, triumph: 116, party: 120, lullaby: 72,
};
export const METER = { whimsy: 3, romance_comic: 3, lullaby: 3, stars: 3, fairytale: 3, duloc: 3 };

// Cues each chapter is likely to use, fetched while it loads. Any other cue loads on demand.
export const CHAPTER_CUES = {
  storybook: 'fairytale romp', mob: 'sneaky mischief', bounty: 'mischief chase', tagalong: 'travel swamp', squatters: 'suspense whimsy',
  gingerbread: 'villain gameshow', duloc: 'duloc travel', tournament: 'fanfare brawl', onions: 'travel', bridge: 'dread peril',
  keep: 'suspense dragon_theme romance_comic', tower: 'fairytale peril', escape: 'escape romance_comic', unmasked: 'triumph mischief',
  stars: 'stars tender', songbird: 'morning', merrymen: 'folkdance kungfu', arrow: 'mischief chase', courtship: 'courtship',
  supper: 'tender longing', secret: 'suspense sorrow', sunrise: 'sorrow fanfare', alone: 'sorrow', apology: 'resolve flight',
  objection: 'flight wedding suspense', trueform: 'tender triumph peril', everafter: 'party triumph', barks: 'brawl',
};
