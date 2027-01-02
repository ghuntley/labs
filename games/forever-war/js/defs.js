// Weapons and the things that fight back.
import { T } from './tuning.js';

export const WEAPONS = {
  none: { kind: 'none', label: '' },
  laser: { kind: 'beam', label: 'Laser finger', alt: 'grenade', color: 0xff3020 },
  practice: { kind: 'beam', label: 'Practice laser', alt: 'grenade', color: 0xff6040, dps: 0.8 },
  laser2: { kind: 'beam', label: 'Laser finger', alt: 'rocket', color: 0xff4030, dps: 1.3 },
  cutter: { kind: 'beam', label: 'Cutting laser', color: 0xff5030, dps: 0.7 },
  rifle: { kind: 'gun', label: 'T-16 rifle', dmg: 'rifleDamage', rate: 'rifleIntervalS', mag: 'rifleMag', range: 120, prop: 'rifle', color: 0x9fe8ff, quiet: true },
  pistol: { kind: 'gun', label: 'Six-shooter', dmg: 'pistolDamage', rate: 'pistolIntervalS', mag: 'pistolMag', range: 45, prop: 'pistol', color: 0xffc070, spread: true },
  carbine: { kind: 'gun', label: 'Pulse carbine', dmg: 'rifleDamage', rate: 'rifleIntervalS', mag: 'rifleMag', range: 80, prop: 'rifle', color: 0x80d0ff },
  sword: { kind: 'melee', label: 'Short sword', alt: 'block', prop: 'sword', off: 'shield', moves: ['slash', 'slash2', 'heavy'] },
  epee: { kind: 'melee', label: 'Épée', alt: 'block', prop: 'epee', moves: ['slash', 'slash2', 'lunge'] },
  fists: { kind: 'melee', label: 'Unarmed', alt: 'block', moves: ['jab', 'cross', 'kick'] },
  bow: { kind: 'bow', label: 'War bow', alt: 'sword', prop: 'bow' },
  spear: { kind: 'throw', label: 'Spear', prop: 'spear', alt: 'fists' },
  harpoon: { kind: 'throw', label: 'Jet spear', prop: 'harpoon' },
};

// guard: share of a blow that gets through unless the fighter is stunned or recovering.
// duel: a duelist answers repeated blows on its guard, chains attacks and backs off to reset.
// ai: shoot | rush | melee | flee | graze | static | turret | strafe | brute | dummy | boss
export const FOES = {
  target: { body: 'prop:target', hp: 30, r: 0.6, h: 1.9, ai: 'static', name: 'Target' },
  rockT: { body: 'prop:rock3', hp: 40, r: 0.9, h: 1.2, ai: 'static', name: 'Boulder', s: 0.8 },
  skeet: { body: 'prop:rock3', hp: 10, r: 0.7, h: 0.8, ai: 'fly', name: 'Thrown rock', s: 0.35 },
  drone: { body: 'prop:drone', hp: 85, r: 1.2, h: 1.2, ai: 'strafe', speed: 9, dmg: 7, rate: 2.2, range: 45, hover: 5, s: 0.5, name: 'Drone', bolt: 0xff8030 },
  tdrone: { body: 'prop:tdrone', hp: 100, r: 1.2, h: 1.2, ai: 'strafe', speed: 11, dmg: 10, rate: 2.0, range: 50, hover: 6, s: 0.5, name: 'Tauran drone', bolt: 0xff9020 },
  robot: { body: 'prop:robot', hp: 650, r: 4, h: 4, ai: 'turret', dmg: 9, rate: 1.3, range: 110, weak: 'blast', name: 'Robot defender', bolt: 0xff4020 },
  tturret: { body: 'prop:turret', hp: 380, r: 1.6, h: 2.6, ai: 'turret', dmg: 10, rate: 1.4, range: 80, name: 'Sentry', bolt: 0xff9020 },
  egg: { body: 'prop:egg', hp: 200, r: 4.5, h: 7, ai: 'static', weak: 'blast', name: 'Tauran hut', big: true },
  tank: { body: 'prop:tank', hp: 240, r: 3.8, h: 12, ai: 'static', weak: 'blast', name: 'Launch cylinder', big: true },
  dish: { body: 'prop:dish', hp: 420, r: 5, h: 10, ai: 'static', weak: 'blast', name: 'Antenna', big: true },
  outpost: { body: 'prop:toutpost', hp: 600, r: 8, h: 8, ai: 'turret', dmg: 10, rate: 1.5, range: 90, weak: 'blast', name: 'Tauran emplacement', big: true, bolt: 0xff9020 },
  grazer: { body: 'grazer', hp: 60, r: 0.9, h: 1.9, s: 1.3, ai: 'graze', speed: 1.2, name: 'Grazer', harmless: true },
  tauran: { body: 'tauran', hp: 40, r: 0.6, h: 1.9, ai: 'flee', speed: 5, name: 'Tauran', bubble: true, harmless: true },
  captive: { body: 'tauran', hp: 9999, r: 0.7, h: 1.9, ai: 'flee', speed: 6.5, name: 'Tauran', bubble: true, capture: true, harmless: true },
  tsoldier: { body: 'tauran2', hp: 130, r: 0.6, h: 1.9, ai: 'shoot', speed: 5, dmg: 11, rate: 1.6, range: 40, keep: 18, prop: 'tgun', name: 'Tauran soldier', bolt: 0xff9020 },
  trusher: { body: 'tauran2', hp: 100, r: 0.6, h: 1.9, ai: 'melee', speed: 8.5, dmg: 14, rate: 1.2, prop: 'scimitar', name: 'Tauran lancer' },
  tsniper: { body: 'tauran2', hp: 70, r: 0.6, h: 1.9, ai: 'shoot', speed: 4, dmg: 16, rate: 4, range: 80, keep: 40, wind: 1.4, prop: 'tgun', name: 'Tauran marksman', bolt: 0xffd040, snipe: true },
  theavy: { body: 'tauran2', hp: 450, r: 0.9, h: 2.6, s: 1.4, ai: 'shoot', speed: 3, dmg: 16, rate: 2.6, range: 50, keep: 22, prop: 'tgun', lob: true, name: 'Tauran heavy', bolt: 0xff6020 },
  tblade: { body: 'tauran2', hp: 100, r: 0.6, h: 1.9, ai: 'melee', speed: 4.6, dmg: 11, rate: 1.3, prop: 'scimitar', off: 'tshield', name: 'Tauran swordsman', march: true },
  tdart: { body: 'tauran2', hp: 50, r: 0.6, h: 1.9, ai: 'shoot', speed: 4, dmg: 8, rate: 2.4, range: 30, keep: 14, dart: true, name: 'Tauran darter', off: 'tshield' },
  raider: { body: 'raider', hp: 110, r: 0.45, h: 1.8, ai: 'shoot', speed: 4.5, dmg: 11, rate: 1.7, range: 45, keep: 16, prop: 'rifle', name: 'Jumper', bolt: 0xffb060 },
  thug: { body: 'raider2', hp: 180, guard: 0.5, r: 0.45, h: 1.8, ai: 'melee', speed: 5.5, dmg: 9, rate: 1.2, name: 'Attacker', moves: ['cross', 'hook'] },
  bruiser: { body: 'raider', hp: 400, guard: 0.35, duel: true, r: 0.5, h: 1.95, s: 1.08, ai: 'melee', speed: 4.8, dmg: 12, rate: 1.1, name: 'Bruiser', moves: ['hook', 'cross', 'kick'] },
  gunman: { body: 'raider2', hp: 110, r: 0.45, h: 1.8, ai: 'shoot', speed: 4, dmg: 9, rate: 1.9, range: 30, keep: 10, prop: 'pistol', name: 'Gunman', bolt: 0xffb060 },
  truck: { body: 'prop:truck', hp: 600, r: 3, h: 3, ai: 'turret', dmg: 8, rate: 0.7, range: 70, name: 'Raider truck', bolt: 0xffb060, big: true },
  ghost: { body: 'trooper', hp: 300, guard: 0.35, duel: true, r: 0.45, h: 1.8, ai: 'melee', speed: 4.5, dmg: 10, rate: 1.3, prop: 'epee', name: 'Fencing master', moves: ['slash', 'slash2'], ghost: true },
  ghost2: { body: 'gamma', hp: 90, r: 0.45, h: 1.8, ai: 'shoot', speed: 4.5, dmg: 8, rate: 1.8, range: 40, keep: 15, prop: 'rifle', name: 'Simulated soldier', bolt: 0x60c0ff, ghost: true },
  brawler: { body: 'gamma', hp: 850, guard: 0.3, duel: true, r: 0.45, h: 1.8, ai: 'melee', speed: 5, dmg: 12, rate: 1.1, name: 'Graubard', moves: ['kick', 'cross', 'kick2'], spare: true },
  dummy: { body: 'tauran2', hp: 90, r: 0.6, h: 1.9, ai: 'static', name: 'Training dummy' },
  shark: { body: 'shark', hp: 2200, r: 2.6, h: 3, ai: 'boss', speed: 10, dmg: 20, rate: 2.6, name: 'Shark', s: 0.8 },
};

export const weaponStat = (w, k) => T[w[k]];
