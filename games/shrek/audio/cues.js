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
  storybook: 'fairytale romp mischief', mob: 'sneaky mischief suspense', bounty: 'mischief suspense whimsy', tagalong: 'travel mischief swamp', squatters: 'sneaky whimsy travel',
  gingerbread: 'villain mischief suspense', duloc: 'travel mischief chase', tournament: 'fanfare peril brawl', onions: 'travel tender lullaby', bridge: 'dread dragon_theme peril',
  keep: 'dread mischief suspense', tower: 'fairytale whimsy romance_comic', escape: 'romance_comic sneaky suspense', unmasked: 'romp fairytale romance_comic',
  stars: 'travel suspense stars', songbird: 'morning whimsy tender', merrymen: 'travel mischief folkdance', arrow: 'travel mischief', courtship: 'courtship',
  supper: 'travel courtship whimsy', secret: 'suspense peril longing', sunrise: 'longing morning sorrow', alone: 'sorrow', apology: 'mischief tender resolve',
  objection: 'flight wedding suspense', trueform: 'longing romance_comic mischief', everafter: 'tender party title', barks: 'brawl',
};
