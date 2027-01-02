// Display names. Every speaker has a recorded voice (tests/electric-sheep/voice/cast.py).
export const NAMES = {
  deckard: 'Rick Deckard', iran: 'Iran Deckard', barbour: 'Bill Barbour', bryant: 'Insp. Harry Bryant', marsten: 'Ann Marsten',
  rachael: 'Rachael Rosen', pris: 'Pris Stratton', eldon: 'Eldon Rosen', isidore: 'J. R. Isidore', sloat: 'Hannibal Sloat',
  milt: 'Milt Borogrove', pilsen: 'Mrs. Pilsen', polokov: 'Max Polokov', kadalyi: 'Sandor Kadalyi', luba: 'Luba Luft',
  crams: 'Officer Crams', garland: 'Insp. Garland', resch: 'Phil Resch', roy: 'Roy Baty', irmgard: 'Irmgard Baty',
  buster: 'Buster Friendly', amanda: 'Amanda Werner', mercer: 'Wilbur Mercer',
  announcer: 'Announcer', klugman: 'Mrs. Klugman', dealer: 'Animal dealer', mcrae: 'Dr. McRae',
  sergeant: 'Desk sergeant', director: 'Conductor', papageno: 'Papageno', ackers: 'Mr. Ackers', french: 'Miss French',
  researcher: 'Earl Parameter', clerk: 'Shop clerk', operator: 'Operator', crowd: 'Voices in fusion',
  hedy: 'Hedy Marsh', kessler: 'Anton Kessler',
};

// Identities that share one recorded voice.
export const VOICE_OF = { kadalyi: 'polokov', papageno: 'tomas' };
export const voiceOf = who => VOICE_OF[who] || who;
