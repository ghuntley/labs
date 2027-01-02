// Sets, cast and creatures referenced by the story data. Pure data, shared by simulation and view.

// kind: shape of the play space. r: arena radius (or half width), len: half length for corridors.
// env: which builder dresses it. side: 'h' human scale, 's' spider scale.
const S = (env, o = {}) => ({ env, kind: 'arena', r: 20, ...o });
export const SETS = {
  orbit: S('space', { kind: 'space', name: 'Orbit of Kern\'s World' }),
  sky: S('sky', { kind: 'space', name: 'Above the clouds' }),
  edge: S('edge', { kind: 'space', name: 'The edge of the sky' }),
  grey: S('grey', { kind: 'space', name: 'The grey planet' }),
  brin: S('room', { room: 'set_brin', kind: 'arena', r: 7, name: 'Brin 2 control hub', look: 'brin' }),
  shaft: S('corridor', { kind: 'lane', r: 2, len: 40, name: 'Brin 2 access shaft', look: 'brin' }),
  pod: S('room', { room: 'set_small', kind: 'box', r: 3, len: 3, name: 'Sentry Pod', look: 'pod' }),
  mind: S('mind', { r: 16, name: 'Inside the Sentry Pod' }),
  cryo: S('room', { room: 'set_cryo', kind: 'box', r: 1.6, len: 5, name: 'Key Crew suspension', look: 'cold' }),
  corridor: S('corridor', { kind: 'lane', r: 2, len: 40, name: 'Gilgamesh corridors' }),
  comms: S('room', { room: 'set_comms', kind: 'box', r: 4.6, len: 3.2, cz: 1.2, name: 'Gilgamesh communications' }),
  briefing: S('room', { room: 'set_comms', kind: 'box', r: 4.6, len: 3.2, cz: 1.2, name: 'Briefing room', look: 'warm' }),
  cupola: S('room', { room: 'set_window', kind: 'box', r: 5, len: 3.6, name: 'Observation cupola', look: 'stars' }),
  systems: S('room', { room: 'set_small', kind: 'box', r: 2.4, len: 2.8, name: 'Service room', look: 'dim' }),
  shuttle: S('room', { room: 'set_cabin', kind: 'box', r: 0.8, len: 3.5, name: 'Shuttle cabin', look: 'cabin' }),
  bay: S('room', { room: 'set_hall', kind: 'box', r: 10, len: 10, name: 'Shuttle bay', look: 'bay' }),
  station: S('corridor', { kind: 'lane', r: 2, len: 40, name: 'Abandoned terraforming station', look: 'station' }),
  quarters: S('room', { room: 'set_window', kind: 'box', r: 5, len: 3.6, name: 'Station quarters', look: 'quarters' }),
  shanty: S('room', { room: 'set_hall', kind: 'box', r: 10, len: 10, name: 'The shanty decks', look: 'shanty' }),
  workshop: S('room', { room: 'set_comms', kind: 'box', r: 4.6, len: 3.2, cz: 1.2, name: 'Engineering workshop', look: 'warm' }),
  wreckship: S('corridor', { kind: 'lane', r: 2, len: 40, name: 'The failing Gilgamesh', look: 'wreck' }),
  medlab: S('room', { room: 'set_small', kind: 'box', r: 2.4, len: 2.8, name: 'Science lab', look: 'cold' }),
  shrine: S('room', { room: 'set_small', kind: 'box', r: 2.4, len: 2.8, name: 'Grandmother\'s shrine', look: 'shrine' }),
  hull: S('hull', { r: 20, name: 'Hull of the Gilgamesh' }),
  litter: S('forest', { r: 16, name: 'The forest floor', look: 'macro' }),
  forest: S('forest', { r: 20, name: 'The forest' }),
  canopy: S('canopy', { kind: 'lane', r: 1.3, len: 40, name: 'The high roads' }),
  plantation: S('plantation', { r: 22, name: 'Ant plantations' }),
  ants: S('ants', { r: 22, name: 'The super-colony' }),
  fortress: S('fortress', { r: 20, name: 'The living fortress' }),
  battle: S('battle', { r: 22, name: 'The killing ground' }),
  crash: S('crash', { r: 18, name: 'Crash site' }),
  city: S('city', { r: 20, name: 'Great Nest' }),
  seventrees: S('city', { r: 20, name: 'Seven Trees', look: 'poor' }),
  metropolis: S('city', { r: 22, name: 'Great Nest metropolis', look: 'metro' }),
  ruins: S('city', { r: 20, name: 'A dead city', look: 'ruins' }),
  landing: S('city', { r: 18, name: 'Landing field', look: 'landing' }),
  temple: S('temple', { r: 12, name: 'Temple of the Messenger' }),
  chamber: S('temple', { r: 8, name: 'Peer house', look: 'chamber' }),
  lab: S('cave', { r: 11, name: 'Laboratory' }),
  prison: S('cave', { r: 9, name: 'Ant prison', look: 'prison' }),
  kernnest: S('cave', { r: 10, name: 'Kern\'s colony', look: 'kern' }),
  web: S('web', { kind: 'lane', r: 3, len: 40, name: 'Great Star Nest' }),
  voyager: S('voyager', { r: 9, name: 'Aboard the Voyager' }),
};

// h: human model, c: creature model
const H = (name, h, tint, o = {}) => ({ name, h, tint, ...o });
const B = (name, tint = 0xffffff, scale = 1, o = {}) => ({ name, c: 'portia', tint, scale, ...o });
export const CAST = {
  kern: H('Avrana Kern', 'kern', 0xb8bcc4), mercian: H('Dr Mercian', 'crew', 0x7d8a99), eliza: { name: 'Eliza', voice: true }, kernface: { name: 'Avrana Kern', voice: true, face: true },
  holsten: H('Holsten Mason', 'holsten', 0x4d5d73), lain: H('Isa Lain', 'lain', 0x9a5a2c), guyen: H('Vrie Guyen', 'guyen', 0x2c3446),
  vitas: H('Renas Vitas', 'vitas', 0x7f9a9c), karst: H('Karst', 'karst', 0x4a5238, { scale: 1.06 }),
  karstold: H('Lem Karst', 'karst', 0x3e4434, { scale: 1.06 }), lainold: H('Isa Lain', 'lain', 0x6e4a34, { old: 0.3 }),
  laingrey: H('Isa Lain', 'lain', 0x6a5040, { old: 0.7 }), laincrone: H('Isa Lain', 'lain', 0x5a4c44, { old: 1.4, scale: 0.95 }),
  guyenold: H('Vrie Guyen', 'guyen', 0x5a5650, { old: 1.5 }),
  scoles: H('Scoles', 'scoles', 0x6a6a5a, { scale: 1.04 }), nessel: H('Brenjit Nessel', 'nessel', 0x5d6b58, { scale: 1.03 }),
  tevik: H('Tevik', 'crew', 0x6a5a50), pilot: H('Pilot', 'crew', 0x6a5a50), bales: H('Bales', 'crew2', 0xd0d0c8),
  gunman: H('Mutineer', 'medic', 0x55504a, { armed: true }), crew: H('Crew', 'crew', 0x56606a), crew2: H('Crew', 'crew2', 0x5a5566),
  cultist: H('Acolyte', 'scoles', 0x8a8a86), cultist2: H('Acolyte', 'young', 0x8a8a86), raider: H('Engineer', 'medic', 0x7a5030), engineer: H('Engineer', 'crew2', 0xb0602a),
  ailen: H('"Ailen"', 'young', 0xa85c2c), welcomer: H('Engineer', 'crew', 0xa85c2c), terata: H('"Terata"', 'crew2', 0x9a5a30), refugee: H('Colonist', 'scoles', 0x707880),
  alpash: H('Alpash', 'medic', 0xa0602e), eva: H('Karst', 'eva', 0x8a8e94, { scale: 1.1 }), eva2: H('Soldier', 'eva', 0x70747a, { scale: 1.1 }), eva3: H('Soldier', 'eva', 0x7a7470, { scale: 1.1 }),
  helena: H('Helena Holsten Lain', 'young', 0x6f8f78),
  portia: B('Portia'), bianca: B('Bianca', 0xd8b8a0, 1.15, { wear: [] }), bianca2: B('Bianca', 0xf0e6d8, 1.2), bianca3: B('Bianca', 0xa8b0ff, 1.15, { palp: 0x6a70ff }),
  viola: B('Viola', 0xc8d0b0, 1.05), fabian: B('Fabian', 0xe0c8a8, 0.72), male: B('Male', 0xcfc0b0, 0.72), male2: B('Male', 0xb8b0a8, 0.7),
  chief: B('Matriarch', 0xa89888, 1.3), local: B('Local', 0xc0b0a0, 1), peer: B('Peer', 0xe8d0c0, 1), citizen: B('Citizen', 0xb0b0a0, 1), scholar: B('Scholar', 0xd0d8e0, 1),
  priestess: B('Priestess', 0xfff0d0, 1.05, { palp: 0xffd890 }), crone: B('Elder', 0x9a948c, 1.05),
  knight: B('Warrior', 0xd0b8a0, 1.05, { wear: ['armor'] }), knight2: B('Warrior', 0xb8a898, 1.05, { wear: ['armor', 'shield'] }), knight3: B('Warrior', 0xc8c0b0, 1, { wear: ['armor'] }),
  astro: B('Defender', 0xc8d0d8, 1, { wear: ['astro', 'mask'] }), astro2: B('Defender', 0xd0c8c0, 1, { wear: ['astro', 'mask'] }), astro3: B('Defender', 0xc0c8d0, 1, { wear: ['astro', 'mask'] }),
};

// Speaker label -> cast ids that may voice it.
export const SPEAKERS = {
  Kern: ['kern', 'kernface'], Lain: ['lain', 'lainold', 'laingrey', 'laincrone'], Guyen: ['guyen', 'guyenold'], Karst: ['karst', 'karstold', 'eva'],
  Bianca: ['bianca', 'bianca2', 'bianca3'], Knight: ['knight', 'knight2', 'knight3'], Engineer: ['engineer', 'welcomer', 'raider'], Pilot: ['pilot', 'tevik'],
  Cultist: ['cultist', 'cultist2'], Soldier: ['eva2', 'eva3'], Scientist: ['crew2', 'crew'],
};

// Enemies and quarry. atk: melee | spit | flame | lob | shot
export const FOES = {
  beetle: { name: 'Beetle', c: 'beetle', scale: 0.9, hp: 40, speed: 3.2, dmg: 8, range: 1.3, wind: 0.6, atk: 'melee', rad: 0.5 },
  scytodes: { name: 'Spitter', c: 'scytodes', scale: 1.15, hp: 55, speed: 3.6, dmg: 10, range: 8, wind: 0.8, atk: 'spit', rad: 0.6, keep: 5 },
  tarantula: { name: 'Ground-hunter', c: 'tarantula', scale: 2.3, hp: 200, speed: 3.5, dmg: 25, range: 2.6, wind: 0.8, atk: 'melee', rad: 1.4 },
  ant: { name: 'Ant', c: 'ant', scale: 0.85, hp: 22, speed: 4.4, dmg: 6, range: 1.1, wind: 0.5, atk: 'melee', rad: 0.4 },
  sawant: { name: 'Saw ant', c: 'sawant', scale: 1.0, hp: 40, speed: 3.8, dmg: 10, range: 1.3, wind: 0.6, atk: 'melee', rad: 0.5 },
  soldier: { name: 'Shock trooper', c: 'soldier', scale: 1.2, hp: 60, speed: 3.6, dmg: 12, range: 1.5, wind: 0.65, atk: 'melee', rad: 0.6, armor: 0.3 },
  flamer: { name: 'Fire ant', c: 'flamer', scale: 1.05, hp: 35, speed: 3.2, dmg: 14, range: 4, wind: 0.9, atk: 'flame', rad: 0.5, keep: 3 },
  artillery: { name: 'Artillery ant', c: 'artillery', scale: 1.2, hp: 45, speed: 2.4, dmg: 14, range: 14, wind: 1.0, atk: 'lob', rad: 0.6, keep: 9 },
  chief: { name: 'Matriarch', c: 'portia', tint: 0xa89888, scale: 1.5, hp: 320, speed: 4.6, dmg: 16, range: 2.2, wind: 0.7, atk: 'pounce', rad: 0.9, boss: true },
  feralbianca: { name: 'Bianca', c: 'portia', tint: 0xf0e6d8, scale: 1.45, hp: 300, speed: 4.8, dmg: 15, range: 2.2, wind: 0.7, atk: 'pounce', rad: 0.9, boss: true },
  feral: { name: 'Feral spider', c: 'portia', tint: 0x8a8078, scale: 1.05, hp: 50, speed: 5.2, dmg: 10, range: 1.6, wind: 0.6, atk: 'melee', rad: 0.6 },
  knight: { name: 'Guard', c: 'portia', tint: 0xd0b8a0, scale: 1.1, hp: 60, speed: 4, dmg: 10, range: 1.6, wind: 0.6, atk: 'melee', rad: 0.6, wear: ['armor'] },
  officer: { name: 'Great Nest officer', c: 'portia', tint: 0xe0d0b0, scale: 1.25, hp: 110, speed: 4.2, dmg: 14, range: 1.9, wind: 0.7, atk: 'pounce', rad: 0.7, wear: ['armor'] },
  astro: { name: 'Spider boarder', c: 'portia', tint: 0xc8d0d8, scale: 0.75, hp: 40, speed: 4.6, dmg: 8, range: 7, wind: 0.8, atk: 'spit', rad: 0.5, keep: 3.5, wear: ['astro', 'mask'] },
  cultist: { name: 'Fanatic', h: 'scoles', tint: 0x8a8a86, scale: 1, hp: 60, speed: 4.6, dmg: 9, range: 1.5, wind: 0.6, atk: 'melee', rad: 0.45 },
  engineer: { name: 'Engineer', h: 'crew', tint: 0xb0602a, scale: 1, hp: 40, speed: 4.6, dmg: 8, range: 1.3, wind: 0.6, atk: 'melee', rad: 0.45 },
  eva: { name: 'Armoured giant', h: 'eva', tint: 0x8a8e94, scale: 1.6, hp: 80, speed: 2.2, dmg: 10, range: 12, wind: 0.9, atk: 'shot', rad: 0.8, keep: 6, armed: true, armor: 0.4 },
  marine: { name: 'Giant', h: 'marine', tint: 0x5a6050, scale: 1.6, hp: 50, speed: 2.8, dmg: 9, range: 11, wind: 0.85, atk: 'shot', rad: 0.7, keep: 6, armed: true },
};

export const WEAPONS = {
  bite: { name: 'Bite', alt: 'Pounce', kind: 'pounce' },
  sling: { name: 'Bite', alt: 'Sling', kind: 'shot', dmg: 22, cd: 0.7, speed: 30 },
  scent: { name: 'Bite', alt: 'Scent bomb', kind: 'bomb', dmg: 10, cd: 2.2, speed: 18, radius: 4, confuse: 5 },
  convert: { name: 'Bite', alt: 'Subvert', kind: 'bomb', dmg: 6, cd: 2.4, speed: 18, radius: 4, convert: true },
  web: { name: 'Strike', alt: 'Snare', kind: 'shot', dmg: 18, cd: 0.9, speed: 26, snare: 2.5 },
  dart: { name: 'Strike', alt: 'Dart', kind: 'shot', dmg: 26, cd: 0.6, speed: 32 },
  pistol: { name: 'Fire', alt: 'Burst', kind: 'burst', gun: true, dmg: 12, cd: 0.34, speed: 60 },
  nailgun: { name: 'Fire', alt: 'Burst', kind: 'burst', gun: true, dmg: 10, cd: 0.26, speed: 55 },
  rifle: { name: 'Fire', alt: 'Burst', kind: 'burst', gun: true, dmg: 10, cd: 0.22, speed: 70 },
};

export const isHuman = id => !!CAST[id]?.h;
export const list = v => (v ? String(v).split(',') : []);
export const foeList = v => list(v).flatMap(s => { const [k, n] = s.split(':'); return Array(+n || 1).fill(k); });
export const povOf = (ch, b) => b.p.pov ?? ch.pov;
