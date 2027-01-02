// Names, colours and bodies of everyone in the story.
export const SPEAKERS = {
  n: '', yat: 'Yatima', think: 'Yatima', ino: 'Inoshiro', bla: 'Blanca', gab: 'Gabriel', pao: 'Paolo', earth: 'Paolo, from Earth', orl: 'Orlando',
  clone: 'Orlando’s other self', kar: 'Karpal', lia: 'Liana', liana2: 'Liana, remembered', ele: 'Elena', rad: 'Radiya', koz: 'Renata Kozuch',
  her: 'Hermann', han: 'Contingency Handler', lie: 'Liesl', fra: 'Francesca Canetti', eni: 'Enif', mer: 'Merak', sta: 'A static', gua: 'Guard',
  exo: 'An exuberant', cit: 'A citizen', ado: 'A voice in the library', gui: 'Exhibit guide', bri: 'A bridger', mob: 'Someone in Atlanta',
};
export const TINT = {
  yat: '#c9a2ff', think: '#c9a2ff', ino: '#b8c4d0', bla: '#f0f0f0', gab: '#e8b060', pao: '#8ab4ff', earth: '#8ab4ff', orl: '#8fd49a', clone: '#b8e8c8',
  kar: '#ffa860', lia: '#f0a080', liana2: '#f0a080', ele: '#60d8d0', rad: '#d0b088', koz: '#c0c8e0', her: '#f0d8b0', han: '#e0f0ff', lie: '#70e0a0',
  fra: '#e08090', eni: '#a0c0ff', mer: '#d090ff', sta: '#ff8070', gua: '#d0c080', exo: '#80c0e0', cit: '#80b0ff', ado: '#d8b0ff', gui: '#c0d0d8', bri: '#f0c860', mob: '#ff9070',
};
export const nameOf = w => SPEAKERS[w] ?? '';
// Whose body speaks a line.
export const bodyOf = w => (w === 'think' ? 'yat' : w);
export const subtitle = l => l.t;

// look -> { body, ...figure options } or { thing } for creatures and craft.
export const LOOKS = {
  yat: { body: 'yat', glowC: 0xb080ff },
  orphan: { body: 'icon', kind: 'muddle', c1: 0x2a2420, c2: 0xd8b040, scale: 0.9 },
  ino: { body: 'icon', kind: 'metal', c1: 0x9aa0a8, c2: 0x4a5a48, wear: 0 },
  ino2: { body: 'icon', kind: 'metal', c1: 0x8a8e90, c2: 0x6a5a44, wear: 0.5 },
  gab: { body: 'icon2', kind: 'fur', c1: 0xa8743a, c2: 0x7a4e24 },
  bla: { body: 'icon', kind: 'shadow', c1: 0xffffff, glowC: 0xffffff },
  cit: { body: 'icon2', kind: 'glass', c1: 0x3070ff, c2: 0xffb030 },
  cit2: { body: 'icon', kind: 'helix', c1: 0x40ffc0, c2: 0x103030, shadow: false },
  cit3: { body: 'icon2', kind: 'encrust', c1: 0xff6030, c2: 0x401060, shadow: false },
  cit4: { body: 'icon', kind: 'serpent', c1: 0xff30a0, c2: 0x30c0ff, shadow: false },
  cit5: { body: 'icon2', kind: 'metal', c1: 0xd0a050, wear: 0, shadow: false },
  rad: { body: 'rad' },
  robot: { body: 'robot', kind: 'lichen', c1: 0x5a7a30, c2: 0x9aa060, wear: 1 },
  robot1: { body: 'robot1', kind: 'lichen', c1: 0x5a7a30, c2: 0x9aa060, wear: 0.8 },
  robot2: { body: 'robot2', kind: 'lichen', c1: 0x4a6a40, c2: 0xa0a070, wear: 1 },
  orl: { body: 'orl' }, orl2: { body: 'orl2' }, clone: { body: 'orl2', kind: 'ghost', c1: 0x80ffb0, glowC: 0x80ffb0 },
  pao: { body: 'pao', glowC: 0x80a0ff }, lia: { body: 'lia' }, ele: { body: 'ele' },
  koz: { body: 'koz', glow: 0.25, glowC: 0x80a0ff }, fra: { body: 'fra' }, gua: { body: 'gua' }, bri: { body: 'bri' },
  kar: { body: 'kar' }, karpal: { body: 'karpal' },
  eni: { body: 'icon2', kind: 'hide', c1: 0x3a5a9a, c2: 0x80c0ff, scale: 0.95 }, mer: { body: 'icon', kind: 'hide', c1: 0x6a3a9a, c2: 0xe080ff, scale: 0.95 },
  folk: { body: 'folk', dye: 0x8a5a3a, shadow: false }, folk2: { body: 'folk2', dye: 0x3a6a8a, shadow: false },
  child: { body: 'child' }, ape: { body: 'child', kind: 'fur', c1: 0x6a4a30, c2: 0x4a3020 },
  yat5: { body: 'yat', five: 0xb080ff }, pao5: { body: 'pao', five: 0x80a0ff }, orl5: { body: 'orl2', five: 0x80e0a0 }, ele5: { body: 'ele', five: 0x60e0d0 }, kar5: { body: 'kar', five: 0xffa860 },
  her: { thing: 'worm' }, han: { thing: 'worm', pale: true }, lie: { thing: 'butterfly' },
  mote: { thing: 'mote' }, car: { thing: 'car' }, car2: { thing: 'car', c: 0x60c080 },
};
export const heightOf = look => { const l = LOOKS[look] || {}; return l.thing === 'mote' ? 1.3 : l.thing === 'car' ? 0.8 : l.thing ? 1.8 : look === 'child' || look === 'ape' ? 1.2 : 1.8; };

// The body a speaker wears when a cue brings them in, and recastings the script leaves implicit.
export function lookFor(who, look, ch, set) {
  if (who === 'ino' && (!look || look === 'ino') && ch >= 5 && ch < 6) return 'ino2';
  if (who === 'ino' && !look && set === 'storm') return 'robot2';
  if (who === 'kar' && set === 'moon') return 'karpal';
  if (who === 'orl' && !look) return ch > 6 ? 'orl2' : 'orl';
  return look || who;
}

export const CAPTION = {
  chime: 'a chime', chimes3: 'three chimes', sizzle: 'metal sizzles', erase: 'a soft erasure', cut: 'a plasma cutter shrieks', off: 'a screen cuts out',
  burst: 'a vast crackling roar', burstsoft: 'space unfolds', crash: 'a wall collapses', zero: 'silence', boil: 'water boils away', boom: 'a deep boom', thunder: 'thunder',
};
