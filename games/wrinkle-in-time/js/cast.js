// Who speaks with which body, and how each body is dressed.
export const BODY = { think: 'meg', taken: 'cw' };
export const bodyOf = w => BODY[w] || w;

// Per-role variations of shared models.
export const LOOK = {
  which: { ghost: 0.75, aura: 0x9ab0ff, scale: 1.08 },
  tall: { scale: 1.18, width: 1.05, tint: 0xc8c0b8 },
  mid: { scale: 1.05, tint: 0xb0b8c8 },
  thin: { scale: 1.08, width: 0.78, tint: 0xd8d0c0 },
  beast: { tint: 0xe0d4c8 },
  it: { scale: 2.4 },
  uriel: { aura: 0xfff0d0 },
  red: { idle: 'idle' },
  jenkins: { idle: 'fold' },
  porter: { idle: 'fold' },
  cat: { scale: 1.2 },
};

export const HEIGHT = { charles: 1.12, charlespj: 1.12, kid: 1.2, kidgirl: 1.25, sandy: 1.4, dennys: 1.4, mrswho: 1.42, whatsit: 1.48, meg: 1.52, megnight: 1.52, megfur: 1.52, dog: 0.85, cat: 0.35, centaur: 2.9, beast: 3, brain: 3 };
export const RADIUS = { centaur: 1.1, beast: 0.8, brain: 3, dog: 0.35, cat: 0.2 };
export const heightOf = (who, model) => (HEIGHT[model] || 1.72) * (model === 'brain' ? 1 : LOOK[who]?.scale || 1);

// Subtitle colours.
export const TINT = {
  meg: '#8fb8ff', think: '#8fb8ff', cw: '#ff9a80', taken: '#7fb0ff', cal: '#ffb060', mom: '#a8d8a0', dad: '#d8c8a0', sandy: '#e8d080', dennys: '#e8d080',
  whatsit: '#ff8ac8', uriel: '#e8e0ff', who: '#f0e6c8', which: '#b0a8ff', medium: '#d890ff', red: '#ff6050', it: '#ff4060', beast: '#e0c0a0', tall: '#c8c0b8', mid: '#b8c0d0', thin: '#d8d0c0',
};

export const FACE = {
  warm: 'smile', joy: 'smile', joke: 'smile', tease: 'smile', wonder: 'smile', hope: 'smile', proud: 'smile', sly: 'smile', eerie: 'smile',
  tender: 'worry', urgent: 'worry', fear: 'worry', dread: 'worry', sad: 'worry', grief: 'worry', weary: 'worry', whisper: 'worry', plead: 'worry', shy: 'worry', confused: 'worry',
  firm: 'frown', angry: 'frown', cross: 'frown', scorn: 'frown',
};

// Mrs. Which draws out her words.
export function subtitle(l) {
  if (l.w !== 'which') return l.t;
  let n = 0;
  return l.t.replace(/\b([A-Za-z]{4,})\b/g, w => (n++ % 3 === 1 ? w.replace(/([aeiou])/i, '$1$1').replace(/([sS])$/, '$1$1') : w));
}

// Captions for sounds that matter to the story.
export const CAPTION = { thunder: 'thunder', meow: 'kitten mews', bark: 'dog barking', growl: 'low growl', door: 'door opens', pop: 'boot pops off', slam: 'door slams', crow: 'crows cawing', creak: 'hinges creak', gust: 'gust of wind', bell: 'doorbell', slide: 'door slides open', hit: 'a blow', thud: 'thud', pulse: 'deep pulse', smash: 'crash', boom: 'thunderclap', howl: 'angry howl' };

export const GIFTS = {
  faults: ['A gift from Mrs. Whatsit', 'Your faults', 'Anger, impatience and stubbornness. Hold on to them.'],
  glasses: ['A gift from Mrs. Who', 'Her spectacles', 'Use them only as a last resort.'],
  used: ['Mrs. Who’s spectacles', 'The wall gives way', ''],
  love: ['A gift from Mrs. Whatsit', 'Her love', 'Never forget it.'],
};
