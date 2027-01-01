// The five eras. Speeds in u/s, turn rates in rad/s, times in seconds.

// Hostile ordnance. `shootable` kinds can be destroyed by cannon fire.
export const SHOTS = [
  { id: 'bullet', r: 5, life: 3.2, shootable: false },
  { id: 'bomb', r: 7, life: 4, shootable: true, gravity: 150, maxFall: 260 },
  { id: 'shell', r: 6, life: 3.4, shootable: false },
  { id: 'missile', r: 7, life: 3.8, shootable: true, homing: 1.6, accel: 110, maxSpeed: 300 },
  { id: 'rocket', r: 6, life: 3, shootable: true, pts: 0 },
  { id: 'plasma', r: 7, life: 3.6, shootable: true, pts: 0 },
  { id: 'orb', r: 11, life: 4.5, shootable: true },
  { id: 'flak', r: 8, life: 1.1, shootable: false, burst: 6 },
];
export const SHOT = Object.fromEntries(SHOTS.map((s, i) => [s.id, i]));

// Enemy roles, shared across eras so the wire only carries a small index.
export const KIND = { fighter: 0, wing: 1, ace: 2, heavy: 3, rock: 4 };

export const ERAS = [
  {
    year: 1910,
    name: 'Dawn Patrol',
    blurb: 'Canvas biplanes in the morning sun',
    quota: 40,
    maxActive: 7,
    spawnEvery: 1.05,
    tokens: 2,
    fighter: { name: 'Scout biplane', move: 'dogfight', speed: 150, turn: 1.9, hp: 1, r: 17,
      gun: { shot: 'bullet', speed: 230, every: 3.6, count: 1, cone: 0.6 }, drop: { shot: 'bomb', every: 3.5 } },
    ace: { name: 'Red triplane', move: 'dogfight', speed: 185, turn: 2.6, hp: 3, r: 18, pts: 500,
      gun: { shot: 'bullet', speed: 270, every: 2.4, count: 3, gap: 0.14, cone: 0.5 } },
    heavy: { name: 'Goliath bomber', move: 'cruise', speed: 85, hp: 10, r: 34, len: 46,
      drop: { shot: 'bomb', every: 1.6, count: 3 }, gun: { shot: 'bullet', speed: 230, every: 2.8, count: 3, spread: 0.3 } },
    boss: { name: 'Leviathan', title: 'Dreadnought airship', move: 'cruise', speed: 70, hp: 60, len: 150, r: 46,
      attacks: ['bombRain', 'fan', 'aimed', 'launch'], every: 2.3, shot: 'shell', shotSpeed: 220 },
    formation: 'vee',
  },
  {
    year: 1940,
    name: 'Storm Front',
    blurb: 'Fighters and bombers in the thunderheads',
    quota: 44,
    maxActive: 8,
    spawnEvery: 0.95,
    tokens: 2,
    fighter: { name: 'Interceptor', move: 'strafe', speed: 215, turn: 2.1, hp: 1, r: 17,
      gun: { shot: 'bullet', speed: 280, every: 3.0, count: 2, gap: 0.14, cone: 0.45 } },
    ace: { name: 'Ace fighter', move: 'dogfight', speed: 230, turn: 2.8, hp: 4, r: 18, pts: 500,
      gun: { shot: 'bullet', speed: 310, every: 2.2, count: 3, gap: 0.1, cone: 0.5 } },
    heavy: { name: 'Medium bomber', move: 'cruise', speed: 120, hp: 12, r: 28, len: 50,
      gun: { shot: 'shell', speed: 240, every: 2.2, count: 3, spread: 0.28 }, drop: { shot: 'bomb', every: 2.4, count: 2 } },
    boss: { name: 'Iron Matriarch', title: 'Flying fortress', move: 'cruise', speed: 105, hp: 80, len: 160, r: 36,
      attacks: ['fan', 'flak', 'aimed', 'bombRain', 'ring'], every: 2.1, shot: 'shell', shotSpeed: 240 },
    formation: 'echelon',
  },
  {
    year: 1970,
    name: 'Monsoon',
    blurb: 'Gunships rising through the jungle haze',
    quota: 44,
    maxActive: 8,
    spawnEvery: 1.0,
    tokens: 3,
    fighter: { name: 'Gunship', move: 'hover', speed: 165, turn: 3, hp: 1, r: 18,
      gun: { shot: 'rocket', speed: 290, every: 2.8, count: 1, cone: 3.2 },
      alt: { shot: 'missile', speed: 170, chance: 0.25 } },
    ace: { name: 'Hunter chopper', move: 'hover', speed: 200, turn: 3, hp: 4, r: 20, pts: 500,
      gun: { shot: 'missile', speed: 180, every: 3.0, count: 2, gap: 0.3, cone: 3.2 } },
    heavy: { name: 'Assault transport', move: 'hover', speed: 110, hp: 14, r: 30, len: 48,
      gun: { shot: 'rocket', speed: 270, every: 2.4, count: 3, spread: 0.22 }, alt: { shot: 'missile', speed: 170, chance: 0.35 } },
    boss: { name: 'Thunderhead', title: 'Twin-rotor carrier', move: 'hover', speed: 95, hp: 75, len: 130, r: 38,
      attacks: ['missiles', 'fan', 'rockets', 'launch', 'bombRain'], every: 2.1, shot: 'rocket', shotSpeed: 260 },
    formation: 'line',
  },
  {
    year: 1982,
    name: 'Afterburner',
    blurb: 'Supersonic jets at the edge of sunset',
    quota: 48,
    maxActive: 8,
    spawnEvery: 0.9,
    tokens: 3,
    fighter: { name: 'Strike jet', move: 'strafe', speed: 285, turn: 2.0, hp: 1, r: 18,
      gun: { shot: 'bullet', speed: 340, every: 2.8, count: 2, gap: 0.1, cone: 0.5 },
      alt: { shot: 'missile', speed: 210, chance: 0.28 } },
    ace: { name: 'Swing-wing ace', move: 'dogfight', speed: 270, turn: 2.7, hp: 5, r: 20, pts: 500,
      gun: { shot: 'missile', speed: 210, every: 2.8, count: 2, gap: 0.25, cone: 1.2 } },
    heavy: { name: 'Strike bomber', move: 'cruise', speed: 170, hp: 14, r: 26, len: 56,
      gun: { shot: 'missile', speed: 200, every: 2.6, count: 2, gap: 0.3 } },
    boss: { name: 'Stratos', title: 'Strategic bomber', move: 'cruise', speed: 140, hp: 100, len: 175, r: 34,
      attacks: ['missiles', 'flak', 'fan', 'aimed', 'rockets'], every: 1.9, shot: 'shell', shotSpeed: 270 },
    formation: 'vee',
  },
  {
    year: 2001,
    name: 'Far Orbit',
    blurb: 'Saucers among the asteroids',
    quota: 48,
    maxActive: 9,
    spawnEvery: 0.9,
    tokens: 3,
    rocks: true,
    fighter: { name: 'Saucer', move: 'dart', speed: 230, turn: 4, hp: 1, r: 18,
      gun: { shot: 'plasma', speed: 270, every: 2.6, count: 1, cone: 3.2 } },
    ace: { name: 'Warden saucer', move: 'dart', speed: 250, turn: 4, hp: 5, r: 22, pts: 500,
      gun: { shot: 'plasma', speed: 260, every: 2.5, count: 3, spread: 0.3, cone: 3.2 } },
    heavy: { name: 'Tripod walker', move: 'hover', speed: 120, hp: 16, r: 34, len: 30,
      gun: { shot: 'orb', speed: 190, every: 2.6, count: 1 }, alt: { shot: 'plasma', speed: 250, chance: 0.5, count: 5, spread: 0.25 } },
    boss: { name: 'Overmind', title: 'Mothership', move: 'hover', speed: 110, hp: 90, len: 140, r: 48,
      attacks: ['spiral', 'aimed', 'orbs', 'ring', 'launch'], every: 2.3, shot: 'plasma', shotSpeed: 240 },
    formation: 'ring',
  },
];

export const ROCK = { name: 'Asteroid', move: 'drift', speed: 70, hp: 3, r: 22 };

export const eraOf = stage => ERAS[stage % ERAS.length];
export const loopOf = stage => Math.floor(stage / ERAS.length);

export function specOf(stage, kind) {
  const era = eraOf(stage);
  switch (kind) {
    case KIND.ace: return era.ace;
    case KIND.heavy: return era.heavy;
    case KIND.rock: return ROCK;
    default: return era.fighter;
  }
}
