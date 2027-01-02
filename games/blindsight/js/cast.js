// Who speaks with which body, and how each body is dressed.
export const BODY = { sascha: 'susan', michelle: 'susan', cruncher: 'susan', panic: 'susan', dead: 'bates', ksiri: 'siri', n: 'siri' };
export const bodyOf = w => BODY[w] || w;

// The three minds Siri keeps an eye on.
export const CREW = { bio: { who: ['ike', 'robert'], color: '#ffb070' }, gang: { who: ['susan'], color: '#d0a0ff' }, bates: { who: ['bates'], color: '#80c8ff' } };
export const crewOf = id => Object.keys(CREW).find(k => CREW[k].who.includes(bodyOf(id)));
export const crewName = (k, ch) => (k === 'bio' ? (ch >= 8 ? 'Cunningham' : 'Szpindel') : k === 'gang' ? 'The Gang' : 'Bates');

// Per-role variations of shared models.
export const LOOK = {
  sarasti: { idle: 'idle', still: true },
  robert: { still: true },
  ike: { twitch: 1 },
  vamp: { still: true },
  clench: { scale: 0.8, tint: 0xc8b8b0 },
  stretch: { scale: 0.9 },
  b4: { tint: 0xc8a8a0, scale: 0.95 },
};
// Pale suits glare under a helmet lamp.
export const SUIT_TINT = 0x9a9aa0;

export const HEIGHT = { kpag: 1.28, bully: 1.42, bully2: 1.42, bully3: 1.42, sarasti: 2.02, sarastiB: 2.02, vamp: 1.98, ike: 1.86, ikeS: 1.86, scrambler: 1.5, grunt: 1.3 };
export const RADIUS = { scrambler: 0.7, grunt: 0.5 };
export const CREATURE = new Set(['scrambler', 'grunt']);
export const heightOf = (who, model) => (HEIGHT[model] || 1.74) * (CREATURE.has(model) ? 1 : LOOK[who]?.scale || 1);

const SUITED = new Set(['ike', 'bates', 'susan', 'robert']);
const BARE = new Set(['summons', 'hunted', 'faces', 'seizure', 'boarded']);
// The body a role wears in a given scene.
export function modelFor(scene, model) {
  if (scene.opt?.suits && SUITED.has(model)) return model + 'S';
  if (model === 'sarasti' && BARE.has(scene.id)) return 'sarastiB';
  return model;
}

// Subtitle colours.
export const TINT = {
  siri: '#d8e0e8', ksiri: '#d8e0e8', sarasti: '#ff6a5a', captain: '#ff9a8a', ike: '#ffb070', robert: '#e0c890', bates: '#80c8ff', dead: '#90a0b0',
  susan: '#d0a0ff', sascha: '#ff90c8', michelle: '#a8e0c0', cruncher: '#c8c0a0', panic: '#ffffff', chelsea: '#70e0a8', pag: '#e8d080', kpag: '#e8d080',
  jim: '#b0c0d8', helen: '#e0b8c8', rold: '#ff5a70', rman: '#ff5a70', rwoman: '#ff5a70', hail: '#90d0e0', probe: '#ffd060', probe2: '#a0d0ff', comet: '#a0d0ff',
  log: '#90c0d0', bully: '#e09070', rebel: '#d0b090', radio: '#c0c0c0',
};

export const FACE = {
  warm: 'smile', joy: 'smile', joke: 'smile', tease: 'smile', wonder: 'smile', hope: 'smile', proud: 'smile', sly: 'smile',
  tender: 'worry', urgent: 'worry', fear: 'worry', dread: 'worry', sad: 'worry', grief: 'worry', weary: 'worry', whisper: 'worry', plead: 'worry', shy: 'worry', confused: 'worry', panic: 'worry', tense: 'worry', surprise: 'worry',
  firm: 'frown', angry: 'frown', cross: 'frown', scorn: 'frown', menace: 'frown', bitter: 'frown', cold: 'frown',
};

export const subtitle = l => l.t || l.q || '';

// Captions for sounds that matter to the story.
export const CAPTION = {
  pickup: 'a stone lifted', thud: 'heavy thud', gasp: 'a ragged breath', hiss: 'pressure hissing', bounce: 'ball bouncing', dome: 'shielding retracts', firefall: 'the sky screams',
  static: 'radio static', chime: 'incoming signal', hangup: 'line goes dead', silence: 'sudden silence', boom: 'explosion', click: 'a dry click', catch: 'something caught in midair',
  groan: 'the hull groans', ping: 'laser ping', skitter: 'skittering', inflate: 'shelter inflating', seal: 'hatch seals', slam: 'membrane slams shut', zap: 'electric discharge',
  swarm: 'a swarm skittering', taps: 'faint tapping', alarm: 'alarm', stab: 'a sharp impact',
};
