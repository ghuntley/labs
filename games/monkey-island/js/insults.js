// The island's common stock of rudeness. Order is part of the save format and the wire format.
// sore: 0 = looks, 1 = wits, 2 = seamanship.
export const SORES = ['Looks', 'Wits', 'Seamanship'];

export const INSULTS = [
  { sore: 2, jab: 'I have seen better swordplay from a weather vane!',
    back: 'Then you know all about pointing where the wind tells you.',
    grand: 'Your blade wavers like a weathervane in a squall.' },
  { sore: 0, jab: 'Your face looks like the back end of a manatee!',
    back: 'Funny. Your mother said I had your father\'s smile.',
    grand: 'I once apologized to a manatee, mistaking its rear for your portrait.' },
  { sore: 1, jab: 'Is your skull full of seawater, or just echoes?',
    back: 'Hold it to your ear. You might finally hear some sense.',
    grand: 'I suspect the tide comes and goes between your ears.' },
  { sore: 2, jab: 'You handle a sword like a cow handles a teaspoon!',
    back: 'And yet here you are, about to be stirred.',
    grand: 'Cattle at afternoon tea show a defter grip than yours.' },
  { sore: 0, jab: 'That smell! Did something crawl into your coat and die?',
    back: 'Yes. The last fool who stood this close to me.',
    grand: 'Some poor creature has plainly perished inside your tailoring.' },
  { sore: 1, jab: 'I\'ve had deeper conversations with a plank!',
    back: 'Then go and walk it. It misses you.',
    grand: 'The average deck board offers me livelier debate.' },
  { sore: 2, jab: 'My grandmother fights dirtier than you!',
    back: 'I know. She taught me everything, then stole my purse.',
    grand: 'My aged grandmama brawled with more venom than this.' },
  { sore: 0, jab: 'You look like you lost a fight with a pair of curtains!',
    back: 'Then it\'s curtains for you.',
    grand: 'You appear to have been savaged by the drawing-room drapes.' },
  { sore: 1, jab: 'Even the ship\'s rats think you\'re a waste of cheese!',
    back: 'Bold talk from the rat who keeps asking me for some.',
    grand: 'Vermin in the hold begrudge you every crumb of cheddar.' },
  { sore: 2, jab: 'You couldn\'t hit the sea if you fell off the pier!',
    back: 'Why aim at the sea when I was aiming at you?',
    grand: 'Dropped from the jetty, you would somehow fail to strike water.' },
  { sore: 0, jab: 'Who cut your hair? A blindfolded crab?',
    back: 'No, but I see the crab brought a friend.',
    grand: 'Some sightless crustacean has clearly been at your scalp.' },
  { sore: 1, jab: 'If brains were gunpowder, you couldn\'t blow your nose!',
    back: 'Then stand back. Mine\'s got a very short fuse.',
    grand: 'Had you gunpowder for brains, a sneeze would be beyond you.' },
  { sore: 2, jab: 'You sail like a bathtub with a bedsheet tied to it!',
    back: 'At least my deck gets washed once a week.',
    grand: 'Your navigation calls to mind bath-time, with linen for a sail.' },
  { sore: 0, jab: 'Those boots have seen more running away than fighting!',
    back: 'Only when I\'m chasing cowards like you.',
    grand: 'Your footwear is worn smooth from hasty retreats.' },
  { sore: 1, jab: 'Are you always this slow, or is today a special occasion?',
    back: 'I slow down for beginners. It\'s in the regulations.',
    grand: 'Is this torpor habitual, or laid on for my benefit?' },
  { sore: 2, jab: 'I\'ll skewer you like a shrimp at a fish fry!',
    back: 'Careful. This shrimp bites back, and he brought sauce.',
    grand: 'I shall spit you like a prawn over a seaside griddle.' },
];

// Weak lines for when a tongue fails.
export const FLUBS = [
  'Well... so\'s your face! In general!',
  'Well, you smell like... a thing! A bad thing!',
  'That\'s not what the pamphlet said!',
  'Hold on, I had a good one this morning.',
  'Oh yeah? Neat sword. I mean—curse you!',
  'Your argument is... noted. With concerns.',
];

// What Gloam says instead of being hurt by common abuse.
export const SNEERS = [
  'I wrote that one. In 1640. In ink made of critics.',
  'How quaint. Have you any material from this century?',
  'I have heard scarier things from a damp hymn book.',
  'Yawn. That is the sound of my yawn. I am narrating it.',
];

// Gloam's private embarrassments and the lines that land on them.
export const SECRETS = [
  { id: 'wings', jab: 'Nice water wings, Captain! Afraid of a little splash?',
    ouch: 'They are TACTICAL flotation! The ducks on them mean nothing!' },
  { id: 'snuffles', jab: 'Does Mr. Snuffles the manatee know you\'re out this late?',
    ouch: 'You leave Mr. Snuffles out of this! He is a decorated officer!' },
  { id: 'beard', jab: 'Is that a beard, or did a horse sit on your chin?',
    ouch: 'It is PREMIUM horsehair! I paid forty doubloons and a goat!' },
];

export const GLOATS = [3, 9, 12, 5, 14];
