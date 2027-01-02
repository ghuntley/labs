// Vehicles, emplacements and their weapons. Numbers are game values loosely
// following the relative weights in the sourcebook.

// kind: beam (instant), shell (fast projectile), missile (homing), lob (indirect), auto (rapid light fire)
export const WEAPONS = {
  // player
  main20: { kind: 'beam', dmg: 110, cd: 1.7, heat: 0.3, cool: 0.14, splash: 9, range: 700, heavy: true, fx: 'power' },
  tri: { kind: 'auto', dmg: 6, cd: 0.09, heat: 0.035, cool: 0.3, range: 420, fx: 'tri', light: true },
  tri3: { kind: 'auto', dmg: 9, cd: 0.09, heat: 0.032, cool: 0.3, range: 400, fx: 'tri', light: true, ap: 0.6 },
  buzzP: { kind: 'missile', dmg: 80, cd: 4, salvo: 2, speed: 95, turn: 3.2, splash: 8, range: 450, heavy: true, fx: 'missile' },
  // enemies and allies
  howitzer: { kind: 'shell', dmg: 48, cd: 3.4, speed: 260, range: 300, tele: 0.8, fx: 'shell', splash: 5 },
  rail: { kind: 'beam', dmg: 48, cd: 4, range: 340, tele: 1.0, fx: 'rail' },
  coil: { kind: 'beam', dmg: 100, cd: 6.5, range: 330, tele: 1.5, fx: 'coil', heavy: true },
  power15: { kind: 'beam', dmg: 65, cd: 4.5, range: 360, tele: 1.15, fx: 'epower', heavy: true },
  power20: { kind: 'beam', dmg: 80, cd: 6, range: 420, tele: 1.6, fx: 'epower', heavy: true },
  laser: { kind: 'beam', dmg: 46, cd: 3.6, range: 320, tele: 0.9, fx: 'laser' },
  etri: { kind: 'auto', dmg: 5.5, cd: 0.16, burst: 8, rest: 2.2, range: 240, fx: 'etri' },
  mg: { kind: 'auto', dmg: 4.5, cd: 0.12, burst: 10, rest: 1.6, range: 230, fx: 'tracer' },
  rifle: { kind: 'auto', dmg: 8, cd: 0.25, burst: 6, rest: 1.4, range: 250, fx: 'tracer' },
  erifle: { kind: 'auto', dmg: 11, cd: 0.3, burst: 5, rest: 1.4, range: 200, fx: 'etri' },
  snipe: { kind: 'beam', dmg: 30, cd: 5, range: 320, tele: 1.4, fx: 'rail' },
  buzz: { kind: 'missile', dmg: 75, cd: 4, speed: 85, turn: 2.6, range: 280, tele: 0.7, fx: 'missile', splash: 5 },
  kestrel: { kind: 'missile', dmg: 45, cd: 8, salvo: 2, speed: 80, turn: 1.8, range: 320, tele: 0.6, fx: 'missile', splash: 5 },
  rockets: { kind: 'lob', dmg: 40, cd: 7, salvo: 3, flight: 3.2, range: 600, minRange: 90, splash: 13, fx: 'rocket' },
  flak: { kind: 'auto', dmg: 3, cd: 0.12, burst: 10, rest: 2.5, range: 220, fx: 'etri' },
  // allies hit softer so the player leads
  aMain: { kind: 'beam', dmg: 30, cd: 5.5, range: 340, fx: 'power', heavy: true, splash: 6 },
  aTri: { kind: 'auto', dmg: 2.5, cd: 0.14, burst: 8, rest: 1.6, range: 260, fx: 'tri' },
  aGun: { kind: 'shell', dmg: 22, cd: 4, speed: 260, range: 280, fx: 'shell', splash: 4 },
};

// armor: fraction of light damage stopped. drive: hover | track | wheel | foot | air | fixed
const U = (name, model, o) => ({ name, model, hp: 100, r: 4, h: 3.5, speed: 0, accel: 8, turn: 1.2, drive: 'fixed', armor: 0.5, guns: [], score: 100, keep: 150, ...o });

export const UNITS = {
  // Slammers
  tank: U('M2 Ursa blower tank', 'm2', { hp: 600, r: 5.2, h: 4.6, speed: 32, accel: 20, turn: 1.7, drive: 'hover', armor: 0.8, main: 'main20', alt: 'tri', guns: ['aMain', 'aTri'], turret: 2.6, ads: true, airdef: true, mass: 170, score: 400 }),
  car: U('M9 combat car', 'm9', { hp: 380, r: 3.8, h: 3.4, speed: 40, accel: 30, turn: 2.4, drive: 'hover', armor: 0.6, main: 'tri3', alt: 'buzzP', guns: ['aTri'], turret: 5, ads: true, airdef: true, mass: 30, score: 250, swim: true }),
  skimmer: U('Skimmer infantry', 'skimmer', { hp: 70, r: 1.6, h: 1.8, speed: 42, accel: 30, turn: 3, drive: 'hover', armor: 0, guns: ['aTri'], mass: 1, swim: true, keep: 90 }),
  bear: U('Militia armor', 't11', { hp: 260, r: 3.6, h: 3.2, speed: 18, accel: 8, turn: 1.1, drive: 'track', armor: 0.5, guns: ['aGun'], mass: 40 }),
  truckF: U('Supply truck', 'truck', { hp: 320, r: 3.6, h: 3.6, speed: 15, accel: 8, turn: 1.2, drive: 'hover', armor: 0.3, mass: 20, swim: true }),
  outpost: U('Outpost', 'outpost', { hp: 1400, r: 11, h: 8, armor: 0.5, guns: ['aTri'] }),

  // Opposition
  t11: U('T-11 light tank', 't11', { hp: 170, r: 3.6, h: 3.2, speed: 15, accel: 7, turn: 1.1, drive: 'track', armor: 0.55, guns: ['howitzer'], mass: 50, score: 150, crew: true }),
  gladius: U('TR6 Gladius', 'gladius', { hp: 240, r: 3.8, h: 3.3, speed: 18, accel: 9, turn: 1.3, drive: 'track', armor: 0.65, guns: ['rail'], mass: 60, score: 220, crew: true }),
  skorpion: U('Black Skorpion tank killer', 'skorpion', { hp: 210, r: 3.8, h: 2.8, speed: 17, accel: 9, turn: 1.0, drive: 'track', armor: 0.55, guns: ['coil'], mass: 55, score: 300, fixedGun: true, keep: 200, crew: true }),
  sabre: U('Sabre heavy tank', 'sabre', { hp: 750, r: 5, h: 4.2, speed: 11, accel: 5, turn: 0.8, drive: 'track', armor: 0.8, guns: ['coil', 'kestrel'], mass: 114, score: 600, boss: true }),
  m1: U('M1 blower tank', 'm1', { hp: 380, r: 4.8, h: 4, speed: 22, accel: 12, turn: 1.4, drive: 'hover', armor: 0.75, guns: ['power15'], mass: 130, score: 400, ads: true, crew: true }),
  laser: U('Laser tank', 'lasertank', { hp: 290, r: 4, h: 3.4, speed: 18, accel: 9, turn: 1.3, drive: 'track', armor: 0.65, guns: ['laser'], mass: 60, score: 260, crew: true }),
  ecar: U('Hostile combat car', 'ecar', { hp: 160, r: 3.6, h: 3, speed: 30, accel: 18, turn: 2, drive: 'hover', armor: 0.45, guns: ['etri'], mass: 25, score: 180, keep: 110, swim: true, strafe: true }),
  apc: U('Armored carrier', 'apc', { hp: 130, r: 3.5, h: 3, speed: 20, accel: 10, turn: 1.4, drive: 'wheel', armor: 0.4, guns: ['mg', 'buzz'], mass: 20, score: 120, keep: 120, crew: true }),
  rapier: U('Rapier half-track', 'rapier', { hp: 150, r: 3.6, h: 3, speed: 24, accel: 12, turn: 1.8, drive: 'track', armor: 0.45, guns: ['rail'], mass: 30, score: 160, crew: true }),
  jeep: U('Armed jeep', 'jeep', { hp: 60, r: 2.4, h: 2.2, speed: 28, accel: 16, turn: 2.4, drive: 'wheel', armor: 0, guns: ['mg'], mass: 3, score: 60, keep: 90, strafe: true }),
  truck: U('Munitions truck', 'truck', { hp: 90, r: 3.6, h: 3.6, speed: 16, accel: 8, turn: 1.2, drive: 'wheel', armor: 0.1, mass: 15, score: 80, boom: 14 }),
  hover: U('Raider hovercraft', 'hoverboat', { hp: 110, r: 3.4, h: 2.6, speed: 28, accel: 16, turn: 2, drive: 'hover', armor: 0.25, guns: ['mg', 'buzz'], mass: 10, score: 120, keep: 110, swim: true, strafe: true }),
  boat: U('Armed trawler', 'trawler', { hp: 160, r: 6, h: 5, speed: 8, accel: 4, turn: 0.6, drive: 'boat', armor: 0.3, guns: ['mg'], mass: 80, score: 200 }),
  inf: U('Infantry team', 'squad', { hp: 90, r: 3, h: 1.9, speed: 5, accel: 10, turn: 5, drive: 'foot', armor: 0, guns: ['rifle'], mass: 0.3, score: 50, keep: 110, crew: true, soft: true }),
  buzz: U('Buzzbomb team', 'squadAT', { hp: 75, r: 2.6, h: 1.9, speed: 5, accel: 10, turn: 5, drive: 'foot', armor: 0, guns: ['buzz'], mass: 0.3, score: 80, keep: 120, crew: true, soft: true }),
  sniper: U('Sniper', 'squadAT', { hp: 30, r: 2.4, h: 1.9, speed: 3, accel: 10, turn: 5, drive: 'foot', armor: 0, guns: ['snipe'], mass: 0.2, score: 80, keep: 200, soft: true }),
  molt: U('Molt war band', 'molt', { hp: 110, r: 3, h: 2, speed: 7, accel: 14, turn: 5, drive: 'foot', armor: 0.1, guns: ['erifle'], mass: 0.3, score: 90, keep: 60, blink: true, soft: true }),
  bunker: U('Bunker', 'bunker', { hp: 280, r: 6, h: 3.5, armor: 0.7, guns: ['mg', 'buzz'], score: 200 }),
  calliope: U('Calliope battery', 'calliope', { hp: 150, r: 3.5, h: 4, armor: 0.3, guns: ['flak'], score: 200, flak: true }),
  arty: U('Rocket artillery', 'arty', { hp: 160, r: 4, h: 3.8, armor: 0.35, guns: ['rockets'], score: 200 }),
  bastion: U('Powergun bastion', 'bastion', { hp: 1000, r: 11, h: 9, armor: 0.8, guns: ['power20', 'etri'], score: 800, boss: true }),
  depot: U('Ammunition dump', 'depot', { hp: 80, r: 6, h: 4, armor: 0.1, score: 120, boom: 30 }),
  flyer: U('Ground-attack flyer', 'flyer', { hp: 90, r: 5, h: 3, speed: 55, accel: 30, turn: 1.3, drive: 'air', armor: 0.2, guns: ['kestrel'], score: 150, flyH: 38 }),
  drone: U('Scout drone', 'drone', { hp: 40, r: 3, h: 2, speed: 26, accel: 20, turn: 2, drive: 'air', armor: 0, guns: [], score: 60, flyH: 34 }),
  // non-combatants and objectives
  cache: U('Search site', 'cache', { hp: 1, r: 5, h: 3, score: 100, marker: true }),
  civ: U('Civilians', 'civs', { hp: 1, r: 4, h: 1.9, speed: 3.5, accel: 6, turn: 4, drive: 'foot', protected: true }),
  pow: U('Surrendered troops', 'pows', { hp: 1, r: 3, h: 1.9, speed: 2, accel: 6, turn: 4, drive: 'foot', protected: true }),
};
