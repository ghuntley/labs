// Static game data shared by the browser and the live hub.
// Order matters: indices travel over the wire and into saves. Append only.

export const ELEMENTS = ['none', 'fire', 'frost', 'storm', 'light', 'shadow'];
export const ELEM_INFO = {
  none: { name: 'Physical', icon: '◆', color: '#f0e6d0' },
  fire: { name: 'Fire', icon: '▲', color: '#ff8a3c' },
  frost: { name: 'Frost', icon: '❄', color: '#7ad8ff' },
  storm: { name: 'Storm', icon: 'ϟ', color: '#ffe14a' },
  light: { name: 'Light', icon: '✦', color: '#fff2b0' },
  shadow: { name: 'Shadow', icon: '☾', color: '#c08aff' },
};

export const MAX_LEVEL = 20;
export const PARTY_SIZE = 3;
// Total XP needed to reach a level. Each level costs 100 + 50 per level.
export const xpStep = lv => 100 + 50 * (lv - 1);
export const xpFor = lv => { let t = 0; for (let l = 1; l < lv; l++) t += xpStep(l); return t; };
export const levelFor = xp => { let l = 1; while (l < MAX_LEVEL && xp >= xpFor(l + 1)) l++; return l; };

// ---------------------------------------------------------------- skills
// shape: one | circle | line | all | ally | allies | self | fallen
// kind: phys | mag | heal | buff | revive
// r: radius in arena units (arena is 100 wide, 60 deep)
const S = (id, name, o) => ({ id, name, mp: 0, pow: 1, el: 'none', kind: 'phys', shape: 'one', r: 16, fx: 'slash', ...o });
export const SKILLS = [
  S('attack', 'Attack', { fx: 'slash' }),
  // Lyra
  S('cyclone', 'Whirlblade', { mp: 3, pow: 1.25, shape: 'circle', r: 17, fx: 'cyclone', desc: 'Spin through a cluster of foes.' }),
  S('flare', 'Ember Arc', { mp: 4, pow: 1.7, el: 'fire', kind: 'mag', shape: 'line', r: 7, fx: 'fireline', desc: 'A line of fire through every foe in its path.' }),
  S('mend', 'Mend', { mp: 3, pow: 1.6, kind: 'heal', shape: 'ally', fx: 'heal', desc: 'Restore one ally’s HP.' }),
  S('thunderfall', 'Skyfall', { mp: 8, pow: 1.9, el: 'storm', kind: 'mag', shape: 'all', fx: 'storm', desc: 'Call lightning down on every foe.' }),
  S('sunburst', 'Dawnbreak', { mp: 12, pow: 3.4, el: 'light', kind: 'mag', shape: 'circle', r: 18, fx: 'holy', desc: 'A pillar of dawn. Devastating in a wide circle.' }),
  // Tamsin
  S('volley', 'Rivet Volley', { mp: 3, pow: 1.3, shape: 'line', r: 7, fx: 'volley', desc: 'Bolts pierce every foe in a line.' }),
  S('tonic', 'Field Tonic', { mp: 4, pow: 1.0, kind: 'heal', shape: 'allies', fx: 'heal', desc: 'Patch up the whole party.' }),
  S('firebomb', 'Flashpowder', { mp: 6, pow: 1.9, el: 'fire', kind: 'mag', shape: 'circle', r: 18, fx: 'bomb', desc: 'Lob a firebomb into a cluster.' }),
  S('overclock', 'Overclock', { mp: 6, kind: 'buff', buff: 'haste', shape: 'allies', fx: 'haste', desc: 'Haste the party: gauges fill faster.' }),
  S('rocket', 'Grand Rocket', { mp: 11, pow: 4.6, el: 'fire', shape: 'one', fx: 'rocket', brk: 2, desc: 'One enormous rocket. Breaks charging foes.' }),
  // Bram
  S('cleave', 'Oath Cleave', { mp: 3, pow: 2.3, fx: 'cleave', brk: 2, desc: 'A crushing blow that breaks a charging foe.' }),
  S('tide', 'Riptide', { mp: 5, pow: 1.45, el: 'frost', kind: 'mag', shape: 'all', fx: 'tide', desc: 'A cold wave over every foe.' }),
  S('balm', 'Knight’s Mercy', { mp: 5, pow: 1.2, kind: 'heal', shape: 'allies', fx: 'heal', desc: 'Heal the whole party.' }),
  S('leap', 'Heron Drop', { mp: 8, pow: 2.6, shape: 'circle', r: 15, fx: 'quake', desc: 'Leap high and crash down on a cluster.' }),
  S('valor', 'Undying Oath', { mp: 10, pow: 2.2, fx: 'valor', desperate: true, desc: 'Stronger the lower Bram’s HP.' }),
  // Isolde
  S('lance', 'Rime Lance', { mp: 3, pow: 1.6, el: 'frost', kind: 'mag', shape: 'line', r: 7, fx: 'iceline', desc: 'Ice spears along a line.' }),
  S('aria', 'Aria of Dawn', { mp: 5, pow: 1.1, kind: 'heal', shape: 'allies', fx: 'song', regen: true, desc: 'Heal the party and grant Regen.' }),
  S('raise', 'Rekindle', { mp: 7, pow: 0.5, kind: 'revive', shape: 'fallen', fx: 'raise', desc: 'Revive a fallen ally.' }),
  S('blizzard', 'White Requiem', { mp: 9, pow: 2.1, el: 'frost', kind: 'mag', shape: 'all', fx: 'blizzard', desc: 'A blizzard over every foe.' }),
  S('judg', 'Moonlit Verdict', { mp: 12, pow: 5.0, el: 'light', fx: 'verdict', desc: 'Seven moonlit cuts on one foe.' }),
  // Hob
  S('piston', 'Piston Rush', { mp: 3, pow: 2.4, fx: 'rush', desc: 'A flurry of piston punches.' }),
  S('steam', 'Mending Steam', { mp: 5, pow: 1.15, kind: 'heal', shape: 'allies', fx: 'steam', desc: 'Warm steam heals the party.' }),
  S('arc', 'Arc Coil', { mp: 6, pow: 2.0, el: 'storm', kind: 'mag', shape: 'circle', r: 18, fx: 'coil', desc: 'Discharge lightning around a foe.' }),
  S('iron', 'Iron Mantra', { mp: 6, kind: 'buff', buff: 'shell', shape: 'allies', fx: 'shell', desc: 'Shield the party against damage.' }),
  S('nova', 'Furnace Heart', { mp: 12, pow: 2.8, el: 'fire', shape: 'all', fx: 'nova', desc: 'Open the furnace on every foe.' }),

  // Aeon-taught spells
  S('fire', 'Fire', { mp: 3, pow: 2.1, el: 'fire', kind: 'mag', fx: 'fire', spell: 1, desc: 'Fire on one foe.' }),
  S('frost', 'Frost', { mp: 3, pow: 2.1, el: 'frost', kind: 'mag', fx: 'frost', spell: 1, desc: 'Frost on one foe.' }),
  S('spark', 'Spark', { mp: 3, pow: 2.1, el: 'storm', kind: 'mag', fx: 'spark', spell: 1, desc: 'Lightning on one foe.' }),
  S('cure', 'Cure', { mp: 3, pow: 1.7, kind: 'heal', shape: 'ally', fx: 'heal', spell: 1, desc: 'Restore one ally’s HP.' }),
  S('shade', 'Shade', { mp: 4, pow: 2.4, el: 'shadow', kind: 'mag', fx: 'shade', spell: 1, desc: 'Shadow on one foe.' }),
  S('gleam', 'Gleam', { mp: 4, pow: 2.4, el: 'light', kind: 'mag', fx: 'gleam', spell: 1, desc: 'Light on one foe.' }),
  S('inferno', 'Inferno', { mp: 8, pow: 1.8, el: 'fire', kind: 'mag', shape: 'all', fx: 'inferno', spell: 1, desc: 'Fire on every foe.' }),
  S('haste', 'Haste', { mp: 4, kind: 'buff', buff: 'haste', shape: 'ally', fx: 'haste', spell: 1, desc: 'One ally’s gauge fills faster.' }),
  S('shell', 'Shell', { mp: 4, kind: 'buff', buff: 'shell', shape: 'ally', fx: 'shell', spell: 1, desc: 'Shield one ally.' }),
  S('life', 'Life', { mp: 8, pow: 0.4, kind: 'revive', shape: 'fallen', fx: 'raise', spell: 1, desc: 'Revive a fallen ally.' }),
  S('tempest', 'Tempest', { mp: 8, pow: 1.8, el: 'storm', kind: 'mag', shape: 'all', fx: 'storm', spell: 1, desc: 'Lightning on every foe.' }),
  S('comet', 'Comet', { mp: 10, pow: 3.0, kind: 'mag', shape: 'circle', r: 18, fx: 'comet', spell: 1, desc: 'Drop a star on a cluster.' }),

  // Signature arts
  S('ascend', 'Ascend', { art: 1, kind: 'buff', buff: 'ascend', shape: 'self', fx: 'ascend', desc: 'Take Aeon form for 4 turns: +50% power. Once per battle.' }),
  S('filch', 'Filch', { art: 1, pow: 0.7, fx: 'filch', steal: true, desc: 'Strike and pocket the foe’s treasure.' }),
  S('oath', 'Oathguard', { art: 1, kind: 'buff', buff: 'cover', shape: 'self', fx: 'shell', desc: 'Take hits meant for allies and counter, until next turn.' }),
  S('ward', 'Spellward', { art: 1, kind: 'buff', buff: 'ward', shape: 'self', fx: 'ward', desc: 'Absorb the next enemy spell as MP. Halves charged spells.' }),
  S('heave', 'Heave', { art: 1, pow: 1.9, fx: 'heave', heave: true, brk: 2, desc: 'Suplex a foe. Double on machines and giants. Breaks charges.' }),

  // Resolve (limit) arts
  S('l_lyra', 'Aeon Ascendant', { limit: 1, pow: 5.5, el: 'light', kind: 'mag', shape: 'all', fx: 'l_lyra', desc: 'Wings of light scour every foe.' }),
  S('l_tam', 'Clockwork Barrage', { limit: 1, pow: 5.5, el: 'fire', shape: 'all', fx: 'l_tam', desc: 'Every gadget at once.' }),
  S('l_bram', 'Thousandfold Oath', { limit: 1, pow: 10, fx: 'l_bram', desc: 'The blade of a fallen brother strikes with him.' }),
  S('l_isolde', 'Grand Aria', { limit: 1, pow: 3, kind: 'heal', shape: 'allies', fx: 'l_isolde', fullRaise: true, desc: 'Fully restore and revive the party.' }),
  S('l_hob', 'Heaven Suplex', { limit: 1, pow: 10, fx: 'l_hob', heave: true, brk: 3, desc: 'Carry one foe into the sky. Bring it back down.' }),

  // Summons
  S('s_ember', 'Cinderwing', { summon: 1, pow: 3.0, el: 'fire', kind: 'mag', shape: 'all', fx: 's_ember', desc: 'The phoenix Pyrrha burns every foe.' }),
  S('s_rime', 'Glacier Crown', { summon: 1, pow: 3.0, el: 'frost', kind: 'mag', shape: 'all', fx: 's_rime', desc: 'Nivara the frost queen freezes every foe.' }),
  S('s_storm', 'Gavel of Storms', { summon: 1, pow: 3.2, el: 'storm', kind: 'mag', shape: 'all', fx: 's_storm', desc: 'Old Thunderhead strikes every foe.' }),
  S('s_grove', 'Evergreen Grace', { summon: 1, pow: 2.2, kind: 'heal', shape: 'allies', fx: 's_grove', fullRaise: true, regen: true, desc: 'Sylvene revives and heals the party.' }),
  S('s_dusk', 'Eclipse', { summon: 1, pow: 3.6, el: 'shadow', kind: 'mag', shape: 'all', fx: 's_dusk', desc: 'Nocturne swallows the sun.' }),
  S('s_aurenne', 'First Light', { summon: 1, pow: 4.4, el: 'light', kind: 'mag', shape: 'all', fx: 's_aurenne', desc: 'Aurenne, mother of Aeons, descends.' }),

  // Dual techs
  S('d_lt', 'Firestorm Waltz', { duo: ['lyra', 'tam'], mp: 7, pow: 3.6, el: 'fire', kind: 'mag', shape: 'circle', r: 24, fx: 'd_fire', desc: 'A whirling ring of fire.' }),
  S('d_lb', 'Cross Oath', { duo: ['lyra', 'bram'], mp: 7, pow: 6.5, fx: 'd_cross', brk: 3, desc: 'Two blades cross through one foe.' }),
  S('d_li', 'Antiphon', { duo: ['lyra', 'isolde'], mp: 8, pow: 4.0, el: 'shadow', kind: 'mag', shape: 'circle', r: 22, fx: 'd_anti', desc: 'Fire meets frost in a burst of dusk.' }),
  S('d_lh', 'Thunder Piledriver', { duo: ['lyra', 'hob'], mp: 8, pow: 6.8, el: 'storm', fx: 'd_pile', brk: 3, desc: 'A lightning-charged slam.' }),
  S('d_tb', 'Steam Cannon', { duo: ['tam', 'bram'], mp: 8, pow: 3.9, el: 'frost', kind: 'mag', shape: 'line', r: 12, fx: 'd_steam', desc: 'A scalding-cold blast down a wide line.' }),
  S('d_ti', 'Clockwork Hymn', { duo: ['tam', 'isolde'], mp: 8, pow: 2.0, kind: 'heal', shape: 'allies', fx: 'd_hymn', buff: 'haste', desc: 'Heal and haste the party.' }),
  S('d_th', 'Rocket Punch Mk II', { duo: ['tam', 'hob'], mp: 8, pow: 4.1, el: 'fire', shape: 'line', r: 11, fx: 'd_rocket', desc: 'Hob’s fist, with extra rocket.' }),
  S('d_bi', 'Glacier Vow', { duo: ['bram', 'isolde'], mp: 8, pow: 3.6, el: 'frost', kind: 'mag', shape: 'all', fx: 'blizzard', desc: 'Drown every foe in ice.' }),
  S('d_bh', 'Twin Avalanche', { duo: ['bram', 'hob'], mp: 8, pow: 3.8, shape: 'all', fx: 'd_quake', desc: 'Two titans hit the ground together.' }),
  S('d_ih', 'Aurora Engine', { duo: ['isolde', 'hob'], mp: 8, pow: 3.7, el: 'light', kind: 'mag', shape: 'all', fx: 'd_aurora', desc: 'Prism light through every foe.' }),
  // Triple tech
  S('t_all', 'Requiem Trinity', { trio: 1, mp: 16, pow: 8, cd: 30, el: 'light', kind: 'mag', shape: 'all', fx: 'trinity', brk: 3, desc: 'Three hearts, one chord. Shatters any charge. Recharges slowly.' }),

  // Strider prologue
  S('beam_f', 'Cinder Beam', { pow: 1.6, el: 'fire', kind: 'mag', shape: 'line', r: 9, fx: 'fireline', desc: 'Strider cannon: fire in a line.' }),
  S('beam_i', 'Rime Beam', { pow: 2.4, el: 'frost', kind: 'mag', fx: 'frost', desc: 'Strider cannon: frost on one foe.' }),
  S('beam_s', 'Storm Beam', { pow: 1.3, el: 'storm', kind: 'mag', shape: 'all', fx: 'storm', desc: 'Strider cannon: lightning on all.' }),
  S('beam_h', 'Repair Mist', { pow: 1.5, kind: 'heal', shape: 'ally', fx: 'heal', desc: 'Strider vents mend one ally.' }),

  // Enemy skills
  S('e_bite', 'Bite', { fx: 'claw' }),
  S('e_hit', 'Strike', { fx: 'slash' }),
  S('e_shot', 'Rifleshot', { fx: 'shot' }),
  S('e_fire', 'Cinder', { pow: 1.2, el: 'fire', kind: 'mag', fx: 'fire' }),
  S('e_frost', 'Chill', { pow: 1.2, el: 'frost', kind: 'mag', fx: 'frost' }),
  S('e_spark', 'Jolt', { pow: 1.2, el: 'storm', kind: 'mag', fx: 'spark' }),
  S('e_shade', 'Gloom', { pow: 1.2, el: 'shadow', kind: 'mag', fx: 'shade' }),
  S('e_gleam', 'Glare', { pow: 1.2, el: 'light', kind: 'mag', fx: 'gleam' }),
  S('e_heal', 'Patch Up', { pow: 1.4, kind: 'heal', shape: 'ally', fx: 'heal' }),
  S('e_sweep', 'Sweep', { pow: 0.7, shape: 'all', fx: 'quake' }),
  S('e_spores', 'Spore Cloud', { pow: 0.65, kind: 'mag', shape: 'all', fx: 'spores' }),
  S('e_heavy', 'Crushing Blow', { pow: 2.3, charge: 1, fx: 'cleave' }),
  S('e_cannon', 'Siege Cannon', { pow: 1.35, el: 'fire', kind: 'mag', shape: 'all', charge: 1, fx: 'inferno' }),
  S('e_ink', 'Ink Deluge', { pow: 1.2, el: 'shadow', kind: 'mag', shape: 'all', charge: 1, fx: 'ink' }),
  S('e_slap', 'Tentacle Slap', { pow: 1.3, fx: 'claw' }),
  S('e_bile', 'Bile Flood', { pow: 1.3, el: 'shadow', kind: 'mag', shape: 'all', charge: 1, fx: 'spores' }),
  S('e_train', 'Full Steam', { pow: 1.5, shape: 'all', charge: 1, fx: 'quake' }),
  S('e_wail', 'Mourning Wail', { pow: 0.8, el: 'shadow', kind: 'mag', shape: 'all', fx: 'shade' }),
  S('e_discord', 'Dissonance', { pow: 0.85, el: 'shadow', kind: 'mag', shape: 'all', fx: 'discord' }),
  S('e_crescendo', 'Crescendo', { pow: 1.6, el: 'fire', kind: 'mag', shape: 'all', charge: 1, fx: 'inferno' }),
  S('e_scythe', 'Reaping Moon', { pow: 2.4, el: 'shadow', charge: 1, fx: 'verdict' }),
  S('e_nightfall', 'Nightfall', { pow: 1.0, el: 'shadow', kind: 'mag', shape: 'all', fx: 's_dusk' }),
  S('e_meteor', 'Starfall', { pow: 1.6, kind: 'mag', shape: 'all', charge: 1, fx: 'meteor' }),
  S('e_needles', 'Hollow Needles', { pow: 0.8, shape: 'all', fx: 'needles' }),
  S('e_ruin', 'Light of Ruin', { pow: 2.6, el: 'light', kind: 'mag', charge: 1, fx: 'holy' }),
  S('e_finale', 'The Last Chord', { pow: 1.9, el: 'shadow', kind: 'mag', shape: 'all', charge: 1, fx: 'finale' }),
  S('e_gale', 'Gale', { pow: 0.6, el: 'storm', kind: 'mag', shape: 'all', fx: 'storm' }),
  S('e_howl', 'Howl', { kind: 'buff', buff: 'haste', shape: 'allies', fx: 'haste' }),
  S('e_guardup', 'Bulwark', { kind: 'buff', buff: 'shell', shape: 'allies', fx: 'shell' }),
  S('e_drain', 'Leech', { pow: 1.1, el: 'shadow', kind: 'mag', fx: 'shade', drain: true }),
];
export const SK = Object.fromEntries(SKILLS.map((s, i) => [s.id, Object.assign(s, { i })]));

// ---------------------------------------------------------------- heroes
export const HEROES = [
  { id: 'lyra', name: 'Lyra', title: 'Aeon-blooded Blade', color: '#ff9a5a',
    base: { hp: 120, mp: 24, str: 14, mag: 15, def: 10, res: 11, spd: 11 }, grow: { hp: 24, mp: 4, str: 2.6, mag: 2.9, def: 1.5, res: 1.6 },
    art: 'ascend', limit: 'l_lyra', melee: true, techs: [['cyclone', 1], ['flare', 1], ['mend', 3], ['thunderfall', 6], ['sunburst', 11]] },
  { id: 'tam', name: 'Tamsin', title: 'Treasure Engineer', color: '#ffd25a',
    base: { hp: 108, mp: 24, str: 13, mag: 13, def: 9, res: 10, spd: 12.5 }, grow: { hp: 22, mp: 4, str: 2.5, mag: 2.5, def: 1.4, res: 1.5 },
    art: 'filch', limit: 'l_tam', melee: false, techs: [['volley', 1], ['tonic', 1], ['firebomb', 4], ['overclock', 7], ['rocket', 11]] },
  { id: 'bram', name: 'Sir Bram', title: 'Cursed Knight of Aldermoor', color: '#7ad87a',
    base: { hp: 150, mp: 20, str: 16, mag: 11, def: 13, res: 9, spd: 9.5 }, grow: { hp: 29, mp: 3.4, str: 3.0, mag: 2.2, def: 1.9, res: 1.4 },
    art: 'oath', limit: 'l_bram', melee: true, techs: [['cleave', 1], ['tide', 1], ['balm', 4], ['leap', 7], ['valor', 11]] },
  { id: 'isolde', name: 'Isolde', title: 'Oathbroken General', color: '#c8a8ff',
    base: { hp: 112, mp: 30, str: 12, mag: 17, def: 10, res: 13, spd: 11 }, grow: { hp: 22, mp: 5, str: 2.3, mag: 3.1, def: 1.5, res: 1.9 },
    art: 'ward', limit: 'l_isolde', melee: true, techs: [['lance', 1], ['aria', 1], ['raise', 5], ['blizzard', 8], ['judg', 11]] },
  { id: 'hob', name: 'Hob', title: 'Clockwork Monk', color: '#6ad8f0',
    base: { hp: 160, mp: 20, str: 17, mag: 11, def: 13, res: 8, spd: 9 }, grow: { hp: 30, mp: 3.4, str: 3.1, mag: 2.2, def: 1.9, res: 1.3 },
    art: 'heave', limit: 'l_hob', melee: true, techs: [['piston', 1], ['steam', 1], ['arc', 6], ['iron', 8], ['nova', 11]] },
];
export const HERO = Object.fromEntries(HEROES.map((h, i) => [h.id, Object.assign(h, { i })]));

// ---------------------------------------------------------------- aeons
export const AEONS = [
  { id: 'ember', name: 'Pyrrha', title: 'the Cinder Phoenix', summon: 's_ember', teaches: ['fire', 'inferno'], color: '#ff7a3c', bonus: { mag: 3 } },
  { id: 'rime', name: 'Nivara', title: 'Queen of Rime', summon: 's_rime', teaches: ['frost', 'shell'], color: '#7ad8ff', bonus: { res: 3 } },
  { id: 'storm', name: 'Thunderhead', title: 'the Old Judge', summon: 's_storm', teaches: ['spark', 'tempest'], color: '#ffe14a', bonus: { str: 3 } },
  { id: 'grove', name: 'Sylvene', title: 'the Evergreen', summon: 's_grove', teaches: ['cure', 'life'], color: '#7ae08a', bonus: { hp: 40 } },
  { id: 'dusk', name: 'Nocturne', title: 'the Eclipse Wolf', summon: 's_dusk', teaches: ['shade', 'haste'], color: '#b08aff', bonus: { spd: 1.5 } },
  { id: 'aurenne', name: 'Aurenne', title: 'Mother of Aeons', summon: 's_aurenne', teaches: ['gleam', 'comet'], color: '#fff0b0', bonus: { mag: 5, def: 3 } },
];
export const SPELLS = SKILLS.filter(s => s.spell).map(s => s.id);
export const LEARN_WINS = 2; // victories with a shard before its spells are permanent

// ---------------------------------------------------------------- items & relics
export const ITEMS = [
  { id: 'tonic', name: 'Tonic', price: 30, heal: 120, shape: 'ally', desc: 'Restore 120 HP (or 40%).' , pct: 0.4 },
  { id: 'ether', name: 'Ether', price: 80, mana: 25, shape: 'ally', desc: 'Restore 25 MP.' },
  { id: 'plume', name: 'Phoenix Plume', price: 100, revive: 0.5, shape: 'fallen', desc: 'Revive a fallen ally.' },
  { id: 'hi', name: 'Hi-Tonic', price: 120, heal: 400, pct: 0.75, shape: 'ally', desc: 'Restore 400 HP (or 75%).' },
  { id: 'elixir', name: 'Elixir', price: 600, heal: 9999, mana: 999, shape: 'ally', desc: 'Fully restore HP and MP.' },
  { id: 'mist', name: 'Mending Mist', price: 250, heal: 200, pct: 0.5, shape: 'allies', desc: 'Restore half the party’s HP.' },
];
export const ITEM = Object.fromEntries(ITEMS.map((s, i) => [s.id, Object.assign(s, { i })]));

export const RELICS = [
  { id: 'none', name: '—', desc: 'No relic.' },
  { id: 'bangle', name: 'Brawler’s Bangle', price: 200, desc: 'Attack strikes twice.', fx: 'twice' },
  { id: 'hourglass', name: 'Quickened Hourglass', price: 300, desc: 'Start each battle with a full gauge.', fx: 'quick' },
  { id: 'locket', name: 'Ember Locket', price: 250, desc: 'Resolve builds twice as fast.', fx: 'resolve' },
  { id: 'glove', name: 'Magpie Glove', price: 150, desc: '+20% crit. Filch always succeeds and hits harder.', fx: 'crit' },
  { id: 'prism', name: 'Prism Earring', price: 350, desc: 'Techs cost 25% less MP; magic +15%.', fx: 'prism' },
  { id: 'aegis', name: 'Aegis Brooch', price: 350, desc: 'Take 20% less damage.', fx: 'aegis' },
  { id: 'ribbon', name: 'Duettist’s Ribbon', price: 400, desc: 'Dual and triple techs +35%.', fx: 'duet' },
  { id: 'sprout', name: 'Evergreen Seed', price: 0, desc: 'Regenerate HP every turn.', fx: 'regen' },
  { id: 'crown', name: 'Broken Crown', price: 0, desc: '+30% power, but take 15% more damage.', fx: 'crown' },
  { id: 'bell', name: 'Jubilee Bell', price: 0, desc: 'Once per battle, survive a fatal blow with 1 HP... and Haste.', fx: 'bell' },
];

// ---------------------------------------------------------------- enemies
// Stats are derived from a level and a role so balance stays in one place.
const E = (id, name, o) => ({ id, name, hp: 1, atk: 1, def: 1, res: 1, spd: 9, weak: [], resist: [], moves: ['e_hit'], xp: 1, gold: 1, size: 1, ...o });
export const ENEMIES = [
  E('wolf', 'Rimefang', { hp: 0.8, spd: 11, weak: ['fire'], resist: ['frost'], moves: ['e_bite', 'e_bite', 'e_frost'], steal: 'tonic', drift: 1 }),
  E('sentry', 'Gate Sentry', { hp: 1.1, def: 1.2, weak: ['storm'], moves: ['e_hit', 'e_shot'], steal: 'tonic', mech: 1 }),
  E('trooper', 'Imperial Trooper', { hp: 0.9, moves: ['e_hit', 'e_hit', 'e_shot'], weak: ['fire'], steal: 'tonic' }),
  E('hound', 'Brass Hound', { hp: 0.8, spd: 12, weak: ['storm'], mech: 1, moves: ['e_bite', 'e_spark'], steal: 'ether', drift: 1 }),
  E('imp', 'Moss Imp', { hp: 0.75, spd: 11, weak: ['fire'], moves: ['e_hit', 'e_fire', 'e_heal'], steal: 'tonic', drift: 1 }),
  E('shroom', 'Gloomcap', { hp: 1.1, spd: 7, weak: ['fire', 'frost'], moves: ['e_hit', 'e_spores'], steal: 'ether' }),
  E('wisp', 'Bog Wisp', { hp: 0.7, def: 1.8, res: 0.7, spd: 10, weak: ['light', 'frost'], resist: ['shadow'], moves: ['e_shade', 'e_drain'], steal: 'ether', drift: 1, fly: 1 }),
  E('beetle', 'Ironshell Beetle', { hp: 1.3, def: 1.7, res: 0.8, spd: 7, weak: ['storm'], moves: ['e_hit', 'e_heavy'], steal: 'plume' }),
  E('drone', 'Rust Drone', { hp: 0.8, spd: 11, weak: ['storm'], mech: 1, fly: 1, moves: ['e_shot', 'e_spark'], steal: 'tonic', drift: 1 }),
  E('crawler', 'Scrap Crawler', { hp: 1.3, def: 1.3, spd: 8, weak: ['storm', 'frost'], mech: 1, moves: ['e_hit', 'e_heavy'], steal: 'hi' }),
  E('shade', 'Ashen Shade', { hp: 0.9, weak: ['light', 'fire'], resist: ['shadow'], moves: ['e_shade', 'e_drain', 'e_wail'], steal: 'ether', fly: 1, drift: 1 }),
  E('rat', 'Rafter Rat', { hp: 0.8, spd: 13, weak: ['fire'], moves: ['e_bite'], steal: 'hi', drift: 1 }),
  E('mask', 'Hollow Mask', { hp: 1, weak: ['shadow'], resist: ['light'], moves: ['e_gleam', 'e_discord'], steal: 'ether', fly: 1 }),
  E('seraph', 'Gilded Sentinel', { hp: 1.4, def: 1.3, spd: 8, weak: ['shadow', 'storm'], resist: ['light'], mech: 1, moves: ['e_hit', 'e_gleam', 'e_hit'], steal: 'hi' }),
  E('ray', 'Sky Ray', { hp: 0.9, spd: 12, weak: ['storm'], resist: ['frost'], fly: 1, moves: ['e_frost', 'e_frost', 'e_gale'], steal: 'ether', drift: 1 }),
  E('spawn', 'Hollow Spawn', { hp: 1.2, weak: ['light'], resist: ['shadow'], moves: ['e_bite', 'e_needles', 'e_drain'], steal: 'plume', drift: 1 }),
  E('revenant', 'Cinder Revenant', { weak: ['frost', 'light'], resist: ['fire'], moves: ['e_hit', 'e_fire', 'e_heavy'], steal: 'hi' }),

  // bosses
  E('b_strider', 'Strider Mk. Iron', { boss: 1, hp: 6, atk: 1, spd: 9, weak: ['storm'], mech: 1, giant: 1, moves: ['e_hit', 'e_shot', 'e_cannon', 'e_fire'], steal: 'ether', xp: 6, gold: 6, size: 2 }),
  E('b_inkwell', 'Count Inkwell', { boss: 1, hp: 7, atk: 1, spd: 10, weak: ['storm', 'fire'], resist: ['frost'], giant: 1, moves: ['e_slap', 'e_slap', 'e_ink', 'e_frost'], steal: 'plume', xp: 7, gold: 8, size: 2.2 }),
  E('b_engine', 'The Bile Engine', { boss: 1, hp: 10, atk: 1, def: 1.2, spd: 9, weak: ['storm', 'light'], resist: ['shadow'], mech: 1, giant: 1, moves: ['e_hit', 'e_bile', 'e_shade', 'e_heavy'], steal: 'ether', xp: 8, gold: 8, size: 2.2 }),
  E('b_train', 'The Mourning Express', { boss: 1, hp: 11, atk: 1, def: 1.2, spd: 9, weak: ['light', 'fire'], resist: ['shadow'], mech: 1, giant: 1, moves: ['e_hit', 'e_wail', 'e_train', 'e_fire'], steal: 'elixir', xp: 9, gold: 9, size: 2.6 }),
  E('b_rictus', 'Maestro Rictus', { boss: 1, hp: 13, atk: 1, spd: 11, weak: ['frost'], moves: ['e_fire', 'e_discord', 'e_crescendo', 'e_spark', 'e_frost'], steal: 'elixir', xp: 9, gold: 10, size: 1.2 }),
  E('b_cael', 'The Dusk Regent', { boss: 1, hp: 14, atk: 1, spd: 11, weak: ['light'], resist: ['shadow'], moves: ['e_hit', 'e_nightfall', 'e_scythe', 'e_hit', 'e_nightfall', 'e_frost'], steal: 'elixir', xp: 10, gold: 10, size: 1.2, shift: ['fire', 'frost', 'storm'] }),
  E('b_warden', 'Warden of Ilios', { boss: 1, hp: 10, atk: 1, def: 1.3, spd: 9, weak: ['shadow', 'storm'], resist: ['light'], mech: 1, giant: 1, moves: ['e_hit', 'e_gleam', 'e_heavy', 'e_gale', 'e_meteor'], steal: 'elixir', xp: 10, gold: 10, size: 2.4 }),
  E('b_shell', 'Erebon, the Hollow Star', { boss: 1, hp: 15, atk: 1, def: 1.2, spd: 10, weak: ['light'], resist: ['shadow'], giant: 1, moves: ['e_needles', 'e_heavy', 'e_meteor', 'e_drain', 'e_cannon'], phase2: ['e_meteor', 'e_needles', 'e_heavy', 'e_cannon', 'e_drain'], phase2say: 'Erebon’s shell cracks. It thrashes in fury!', steal: 'elixir', xp: 14, gold: 14, size: 3.2 }),
  E('b_god', 'Rictus, God of the Last Hour', { boss: 1, hp: 17, atk: 1, spd: 11, weak: ['light'], shift: ['fire', 'frost', 'storm'], giant: 1, fly: 1, moves: ['e_discord', 'e_ruin', 'e_gale', 'e_hit', 'e_crescendo', 'e_hit'], phase2: ['e_finale', 'e_hit', 'e_discord', 'e_ruin', 'e_meteor', 'e_gale'], phase2say: 'Rictus: “On to the FINAL movement!”', steal: 'elixir', xp: 20, gold: 20, size: 3.2 }),
  E('b_tyrant', 'Ashen Tyrant', { boss: 1, hp: 11, atk: 1, spd: 10, weak: ['frost'], resist: ['fire'], giant: 1, moves: ['e_bite', 'e_heavy', 'e_fire', 'e_cannon'], steal: 'elixir', xp: 10, gold: 12, size: 2.6 }),
  E('b_echo', 'Echo of Erebon', { boss: 1, hp: 11, atk: 1, spd: 10, weak: ['light'], giant: 1, moves: ['e_needles', 'e_heavy', 'e_meteor', 'e_wail'], phase2: ['e_meteor', 'e_wail', 'e_heavy', 'e_needles', 'e_cannon'], phase2say: 'The Echo resonates across every age!', steal: 'elixir', xp: 12, gold: 15, size: 3.2 }),
];
export const ENEMY = Object.fromEntries(ENEMIES.map((s, i) => [s.id, Object.assign(s, { i })]));

// ---------------------------------------------------------------- encounters
const F = (id, lv, foes, o = {}) => ({ id, lv, foes, ...o });
export const FIGHTS = [
  F('p1', 1, ['wolf', 'wolf'], { hp: 1.8, strider: 1, music: 'battle' }),
  F('p2', 1, ['sentry', 'wolf', 'sentry'], { hp: 1.5, strider: 1 }),
  F('f1', 1, ['trooper', 'hound']),
  F('f2', 2, ['trooper', 'trooper', 'hound']),
  F('b1', 2, ['b_strider'], { hp: 0.9, atk: 0.75, boss: 1 }),
  F('v1', 3, ['imp', 'imp', 'shroom']),
  F('v2', 3, ['shroom', 'wisp', 'imp']),
  F('v3', 3, ['beetle', 'imp', 'wisp']),
  F('v4', 4, ['wisp', 'wisp', 'beetle']),
  F('b2', 4, ['b_inkwell'], { hp: 1, atk: 0.95, boss: 1 }),
  F('b3', 5, ['b_engine', 'trooper'], { hp: 0.59, atk: 1.07, boss: 1 }),
  F('a1', 5, ['drone', 'drone', 'crawler']),
  F('a2', 6, ['shade', 'crawler', 'drone']),
  F('a3', 6, ['shade', 'shade', 'crawler']),
  F('b4', 6, ['b_train'], { hp: 0.81, atk: 1.07, boss: 1 }),
  F('o1', 7, ['rat', 'rat', 'rat', 'mask']),
  F('o2', 8, ['mask', 'hound', 'trooper']),
  F('b5', 8, ['b_inkwell', 'rat', 'rat'], { hp: 0.77, atk: 1.15, boss: 1 }),
  F('b6', 8, ['b_rictus'], { hp: 0.62, atk: 0.95, boss: 1, endAt: 0.4 }),
  F('s1', 9, ['ray', 'ray', 'seraph']),
  F('s2', 9, ['seraph', 'mask', 'ray']),
  F('s3', 10, ['spawn', 'ray', 'spawn']),
  F('b7', 10, ['b_warden'], { hp: 0.57, atk: 1.15, boss: 1 }),
  F('b8', 11, ['b_cael'], { hp: 0.75, atk: 1.15, boss: 1, endAt: 0.5 }),
  F('r1', 11, ['revenant', 'shade'], { hp: 1.6, atk: 0.9 }),
  F('r2', 11, ['spawn', 'revenant']),
  F('r3', 12, ['revenant', 'shade', 'spawn']),
  F('q_tam', 12, ['b_strider', 'crawler', 'drone'], { hp: 0.8, atk: 1.15, boss: 1 }),
  F('q_bram', 12, ['b_cael'], { hp: 0.42, atk: 1.13, boss: 1 }),
  F('q_hob', 12, ['b_tyrant'], { hp: 0.56, atk: 1.15, boss: 1 }),
  F('q_lyra', 12, ['b_engine', 'spawn', 'spawn'], { hp: 0.68, atk: 1.15, boss: 1 }),
  F('z1', 13, ['spawn', 'revenant', 'seraph']),
  F('z2', 14, ['revenant', 'spawn', 'mask', 'shade']),
  F('final1', 14, ['b_shell'], { hp: 0.57, atk: 1.07, boss: 1, final: 1 }),
  F('final2', 14, ['b_god'], { hp: 0.78, atk: 1.07, boss: 1, final: 2 }),
  F('early', 14, ['b_shell'], { hp: 0.8, atk: 1.25, boss: 1, final: 3 }),
  F('raid', 0, ['b_echo'], { atk: 0.9, boss: 1, raid: 1 }),
  F('x1', 13, ['b_inkwell', 'b_inkwell'], { hp: 0.61, atk: 0.8, boss: 1 }),
];
export const FIGHT = Object.fromEntries(FIGHTS.map((s, i) => [s.id, Object.assign(s, { i })]));

export function heroStats(h, lv, gear = 0, aeon = -1) {
  const H = typeof h === 'number' ? HEROES[h] : HERO[h] ?? h;
  const n = lv - 1, out = {};
  for (const k of ['hp', 'mp', 'str', 'mag', 'def', 'res']) out[k] = Math.round(H.base[k] + H.grow[k] * n);
  out.spd = H.base.spd + n * 0.12;
  // Forge tier from the smith: a single party-wide upgrade track.
  out.str = Math.round(out.str * (1 + gear * 0.08)); out.mag = Math.round(out.mag * (1 + gear * 0.08));
  out.def = Math.round(out.def * (1 + gear * 0.08)); out.res = Math.round(out.res * (1 + gear * 0.08));
  out.hp = Math.round(out.hp * (1 + gear * 0.05));
  if (aeon >= 0 && AEONS[aeon]) for (const [k, v] of Object.entries(AEONS[aeon].bonus)) out[k] += v;
  return out;
}
export const BAL = { hp0: 120, hp1: 46, hp2: 2.2, foeHp: 1.45, atk0: 28, atk1: 7.2, bossHp: 1.0, bossAtk: 1.0 };
export function enemyStats(e, lv) {
  const n = lv - 1;
  return {
    hp: Math.round((BAL.hp0 + BAL.hp1 * n + BAL.hp2 * n * n) * e.hp * (e.boss ? BAL.bossHp : BAL.foeHp)),
    str: Math.round((BAL.atk0 + BAL.atk1 * n) * e.atk * (e.boss ? BAL.bossAtk : 1)), mag: Math.round((BAL.atk0 + BAL.atk1 * n) * e.atk * (e.boss ? BAL.bossAtk : 1)),
    def: Math.round((8 + 1.6 * n) * e.def), res: Math.round((8 + 1.6 * n) * e.res), spd: e.spd,
  };
}
export const GEAR_MAX = 5;
export const gearCost = t => [0, 150, 400, 800, 1400, 2200][t] ?? 0;
