// The playable set pieces of the Chronicle: what each is called, where it is
// staged and what is said during it. Their rules are in trials.js.
//
// view: 'map' plays on the Galaxy map, 'trial' over the scene or over `stage`.
// say: lines spoken in passing, as [speaker, mood, text].
// fx: standing earned when the piece is won.
export const PIECES = {
  plan: {
    title: 'Shorten the night', go: 'Chart the Plan', view: 'trial', stage: { space: 'orbit', kind: 'city', shift: 0, ship: 'liner' }, mood: 'epic', fx: { b: 2 },
    done: 'Thirty thousand years of darkness narrow to one. The Plan has its path.',
    say: {
      miss: ['Seldon', 'calm', 'Gently. History has great inertia.'],
      half: ['Seldon', 'warm', 'There. You begin to see it.'],
    },
  },
  logic: {
    title: 'Symbolic logic', go: 'Analyse the treaty', view: 'trial', mood: 'smug', fx: { b: 2 },
    done: 'Nine tenths of the treaty boils away. What remains is independence, plain and complete.',
    say: {
      miss: ['Hardin', 'wry', 'Careful. That one actually binds somebody.'],
      left: ['Hardin', 'wry', "There's still deadwood in there."],
    },
  },
  balance: {
    title: 'The balance of power', go: 'Balance the kingdoms', view: 'map', mood: 'triumph', fx: { a: 2, tech: 1 },
    at: ['terminus', 'anacreon', 'smyrno', 'konom', 'daribow'],
    done: 'Four kingdoms watch one another, and none dares seize Terminus. The balance holds.',
    say: {
      start: ['Hardin', 'sly', 'Let each king worry about the other three.'],
      miss: ['Lee', 'urgent', "Hardin, they're almost on top of us!"],
      half: ['Lee', 'wry', "I'll be damned. It's actually working."],
    },
  },
  curse: {
    title: 'The curse on the flagship', go: 'Open the relay', view: 'trial', mood: 'epic', fx: { b: 3 },
    stage: { space: 'fleet', kind: 'terra', power: 1 }, after: { power: 0.05 },
    done: 'And the ship died. The hyperatomic motors fall silent.',
    say: {
      s0: ['Aporat', 'rite', 'Let its eyes go dark.'],
      s1: ['Aporat', 'rite', 'Let its arms hang powerless.'],
      s2: ['Aporat', 'rite', 'Let its fists fall open.'],
      s3: ['Aporat', 'rite', 'Let its voice be struck dumb.'],
      s4: ['Aporat', 'rite', 'Let its heart beat no more.'],
      miss: ['Lefkin', 'rage', 'Silence that priest!'],
    },
  },
  gold: {
    title: 'Iron into gold', go: 'Work the transmuter', view: 'trial', stage: { dio: 'gold' }, mood: 'triumph', fx: { a: 2 },
    done: 'The crackling stops. On the anode screen, the buckles gleam with gold.',
    say: {
      miss: ['Ponyets', 'worry', 'Easy, easy. Hold together, you brute.'],
      half: ['Pherl', 'hush', 'Your Veneration, this is sorcery.'],
    },
  },
  record: {
    title: 'The Visual Record', go: 'Search the record', view: 'trial', stage: { dio: 'record' }, mood: 'tense', fx: { b: 2 },
    done: 'Frozen in the ultraviolet glow, three letters shine on the missionary\'s hand.',
    say: {
      found: ['Mallow', 'firm', 'Stop there. Watch his hand.'],
      miss: ['Jael', 'hush', 'Nothing there, Mallow. Keep looking.'],
    },
  },
  embargo: {
    title: 'The unfought war', go: 'Hold the embargo', view: 'map', mood: 'triumph', fx: { a: 2, trade: 1 },
    at: ['terminus', 'korell', 'askone', 'whassal', 'smyrno', 'santanni', 'glyptal'],
    done: 'Three years without a battle. Korell\'s factories fall silent, and its rulers ask for terms.',
    say: {
      y1: ['Sutt5', 'angry', 'Attack them, Mallow! The people demand action!'],
      y2: ['Jael', 'worry', 'The traders are restless. We need new markets.'],
      miss: ['Mallow', 'cold', "No battles. That's exactly what they want."],
      leak: ['Jael', 'irked', 'Another smuggler slipped through to Korell.'],
    },
  },
};
