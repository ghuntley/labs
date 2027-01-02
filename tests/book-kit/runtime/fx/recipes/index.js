// All built effects, the flipbooks they need, and stand-ins for names not built yet.
import fire from './fire.js';
import combat from './combat.js';
import magic from './magic.js';
import space from './space.js';
import weather from './weather.js';
import gameplay from './gameplay.js';

export const RECIPES = { ...fire, ...combat, ...magic, ...space, ...weather, ...gameplay };

// Flipbook files in assets/kit/fx and their layout.
export const BOOKS = {
  fire_loop: 'fire', fire_small: 'fire', fireball: 'fire', wisp: 'fire',
  explosion: 'blast', explosion_air: 'blast',
  smoke_puff: 'lit', smoke_billow: 'lit', smoke_wisp: 'lit', dust_burst: 'lit', dust_kick: 'lit', steam_loop: 'lit',
};

export function booksOf(r) {
  const out = new Set(r.books || []);
  const scan = L => {
    if (!L || typeof L !== 'object') return;
    for (const b of [].concat(L.book || L.flipbook || L.sprite || [])) if (BOOKS[b]) out.add(b);
    if (L.sub) for (const k of ['emit', 'hit', 'death']) [].concat(L.sub[k] || []).forEach(scan);
    scan(L.trail); scan(L.emit);
  };
  (r.layers || []).forEach(scan);
  return [...out];
}

const SURF = { rock: 'stone', concrete: 'stone', brick: 'stone', gravel: 'dirt', mud: 'dirt', leaves: 'grass', soil: 'dirt', steel: 'metal', iron: 'metal', energy: 'shield', force: 'shield', skin: 'flesh', fabric: 'cloth' };
const KNOWN = 'stone metal wood dirt sand grass snow ice glass water flesh cloth shield'.split(' ');
export function surfaceOf(s) {
  if (!s) return null; s = String(s).toLowerCase();
  if (KNOWN.includes(s)) return s; if (SURF[s]) return SURF[s];
  for (const k of [...KNOWN, ...Object.keys(SURF)]) if (s.includes(k)) return SURF[k] || k;
  return 'stone';
}

// Nearest built effect for each catalogue name still to come.
const NEAR = {
  candle: 'torch', candles: 'torch', brazier: 'campfire', hearth: 'campfire', bonfire: 'campfire', fire: 'campfire', fire_wall: 'campfire', burning_ground: 'campfire',
  burning_building: 'campfire', burning_wreck: 'campfire', smoulder: 'campfire', embers: 'torch', gas_flame: 'thrust_ion', flamethrower: 'thrust_rocket', heat_haze: 'smoke',
  fire_burst: 'explosion_small', chimney_smoke: 'smoke', smoke_plume: 'smoke_column', incense: 'smoke', steam: 'smoke', exhaust: 'smoke', gas_leak: 'steam_vent',
  explosion_space: 'explosion_air', explosion_dirt: 'explosion', explosion_energy: 'explosion_air', fireball: 'explosion_air', nuke: 'explosion_large', emp: 'energy_ring',
  vehicle_damage: 'smoke_column', hull_breach: 'steam_vent', muzzle_heavy: 'muzzle_flash', muzzle_energy: 'muzzle_flash', impact: 'impact_stone', impact_shield: 'shield_hit',
  block_sparks: 'impact_metal', spark_shower: 'arc', rocket_trail: 'thrust_rocket', rcs: 'smoke_puff', reentry: 'thrust_rocket', crackle: 'arc', charge: 'portal', glow: 'runes',
  light_pillar: 'runes', ward: 'force_field', shield_break: 'shield_hit', buff: 'heal', pickup: 'heal', summon: 'heal', aura: 'runes', drain: 'energy_beam',
  sandstorm: 'ash', dust_storm: 'ash', spindrift: 'blizzard', leaves: 'ash', spore_field: 'firefly_field', star_motes: 'motes', data_motes: 'motes', fog: 'motes', speed_lines: 'rain',
};
const SCHOOL = { fire: [1, 0.4, 0.1], frost: [0.4, 0.75, 1], shock: [0.45, 0.6, 1], arcane: [0.7, 0.3, 1], necrotic: [0.4, 0.9, 0.3], holy: [1, 0.8, 0.35], poison: [0.4, 0.9, 0.1], heal: [0.35, 1, 0.45] };
const BY_GROUP = { fire: ['campfire', 'explosion_small'], smoke: ['smoke', 'smoke_puff'], dust: ['smoke', 'dust_burst'], ambient: ['runes', 'energy_burst'], weather: ['motes', 'motes'], weapons: ['arc', 'impact_stone'],
  blasts: ['smoke', 'explosion'], space: ['thrust', 'flash'], energy: ['arc', 'energy_burst'], melee: ['arc', 'sparks'], magic: ['runes', 'energy_burst'], tech: ['force_field', 'energy_burst'], water: ['smoke', 'smoke_puff'], gameplay: ['zone', 'telegraph'] };

export function standinFor(info) {
  const [school, form] = info.name.split('_');
  let id = NEAR[info.name], color;
  if (SCHOOL[school] && form) { color = SCHOOL[school]; id = { cast: 'energy_burst', bolt: 'blaster_bolt', impact: 'frost_impact', zone: 'runes' }[form]; if (school === 'fire' && form === 'impact') { id = 'explosion_small'; color = null; } }
  if (info.name.startsWith('impact_')) id = info.name === 'impact_glass' ? 'impact_metal' : 'impact_stone';
  id ||= info.kind === 'beam' ? 'energy_beam' : (BY_GROUP[info.group] || ['smoke', 'energy_burst'])[info.loop ? 0 : 1];
  const base = RECIPES[id];
  const k = info.kind === 'weather' || info.kind === 'beam' || !base.size ? 1 : Math.min(20, Math.max(0.1, info.size / base.size));
  const defaults = { ...(Math.abs(k - 1) > 0.2 ? { scale: k } : {}), ...(color ? { color } : {}) };
  if (info.group === 'water') defaults.color = [0.8, 0.9, 1];
  return { ...base, defaults, standin: id };
}
