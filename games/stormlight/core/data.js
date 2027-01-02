// Heroes, Surges, Ideals, foes and gear.

export const BOOKS = [
  { id: 'wok', name: 'The Way of Kings', short: 'I' }, { id: 'wor', name: 'Words of Radiance', short: 'II' }, { id: 'ed', name: 'Edgedancer', short: 'II·½' },
  { id: 'ob', name: 'Oathbringer', short: 'III' }, { id: 'ds', name: 'Dawnshard', short: 'III·½' }, { id: 'row', name: 'Rhythm of War', short: 'IV' },
];

// Ability shapes understood by sim.js:
//  dash, nova, bolt, cone, pull, launch, heal, shield, decoy, summon, root, blink, rain, buff, mark, wall
const A = (name, kind, cost, cd, o = {}) => ({ name, kind, cost, cd, dmg: 0, r: 5, dur: 0, color: '#7cc4ff', ...o });
export const ABILITIES = {
  // mundane training
  kata: A('Spear Kata', 'nova', 20, 6, { dmg: 28, r: 3.6, color: '#e8dcc0', desc: 'A whirling sweep that strikes every foe nearby.' }),
  rally: A('Rally', 'buff', 25, 14, { dur: 8, color: '#ffd27a', desc: 'You and your allies deal 40% more damage for 8 seconds.' }),
  triage: A('Field Surgery', 'heal', 30, 14, { heal: 0.35, color: '#9fe8a0', desc: 'Bind wounds and restore 35% health.' }),
  charge: A('Shoulder Charge', 'dash', 20, 5, { dmg: 24, r: 8, color: '#e8dcc0', desc: 'Barrel forward, knocking foes down.' }),
  feint: A('Feint', 'blink', 15, 5, { dmg: 22, r: 10, color: '#e8dcc0', desc: 'Slip behind the nearest foe and strike.' }),
  stance: A('Ironstance', 'shield', 20, 12, { dur: 6, color: '#c8d0e0', desc: 'Take half damage for 6 seconds.' }),
  knives: A('Throwing Knives', 'bolt', 15, 3, { dmg: 16, n: 3, color: '#e8dcc0', desc: 'Fan three knives at your foes.' }),
  wit: A('Cutting Remark', 'mark', 15, 10, { r: 12, dur: 8, color: '#ffb0d0', desc: 'Rattle nearby foes: they take 50% more damage.' }),
  thrall: A('The Thrill', 'buff', 30, 16, { dur: 8, color: '#ff4030', desc: 'Battle fury: 40% more damage and life on every hit.', leech: 0.2 }),
  command: A('Call the Guard', 'summon', 35, 20, { n: 2, dur: 20, color: '#6a8cff', desc: 'Two soldiers fight beside you.' }),
  painrial: A('Painrial Burst', 'nova', 20, 6, { dmg: 18, r: 6, stun: 1.6, color: '#ff7040', desc: 'A fabrial pulse that stuns nearby foes.' }),
  heatrial: A('Heatrial Vent', 'cone', 20, 5, { dmg: 30, r: 7, color: '#ff9030', desc: 'Vent a cone of fabrial heat.' }),
  halfshard: A('Half-shard Ward', 'shield', 25, 12, { dur: 7, color: '#ff6080', desc: 'A fabrial ward halves damage for 7 seconds.' }),
  bargain: A('Hired Blades', 'summon', 35, 20, { n: 2, dur: 20, color: '#e0c080', desc: 'Pay two guards to fight beside you.' }),
  larkin: A('Chiri-Chiri', 'bolt', 15, 4, { dmg: 26, n: 1, drain: 20, color: '#c0a0ff', desc: 'Your larkin dives at a foe and feeds you Light.' }),
  snare: A('Weighted Net', 'root', 20, 9, { r: 7, dur: 3, color: '#e0c080', desc: 'Pin nearby foes in place.' }),
  scheme: A('Foreseen', 'mark', 20, 10, { r: 14, dur: 8, color: '#e0e0ff', desc: 'The Diagram reveals every weakness.' }),
  edict: A('Royal Edict', 'summon', 35, 20, { n: 2, dur: 20, color: '#e0a060', desc: 'Call the king’s guard.' }),
  insight: A('Day of Brilliance', 'rain', 35, 12, { dmg: 40, r: 6, color: '#e0e0ff', desc: 'Spring a prepared trap on your foes.' }),
  song: A('Rhythm of Resolve', 'buff', 25, 14, { dur: 8, color: '#ff9070', desc: 'Attune Resolve for 40% more damage.' }),
  warpair: A('War Pair', 'summon', 30, 18, { n: 1, dur: 25, color: '#ff9070', desc: 'Your warpair partner joins the fight.' }),
  leap: A('Warform Leap', 'dash', 20, 5, { dmg: 28, r: 10, color: '#ff9070', desc: 'Leap through the enemy line.' }),
  snack: A('Stolen Lunch', 'heal', 10, 10, { heal: 0.3, light: 40, color: '#ffd080', desc: 'Eat something. Restores health and Awesomeness.' }),
  // Surges
  lash: A('Basic Lashing', 'launch', 25, 6, { dmg: 30, r: 12, color: '#7cc4ff', surge: 'Gravitation', desc: 'Lash a foe into the sky and let it fall.' }),
  fulllash: A('Full Lashing', 'root', 25, 10, { dmg: 10, r: 7, dur: 3.5, color: '#a8dcff', surge: 'Adhesion', desc: 'Bind nearby foes to the ground.' }),
  skydrop: A('Reverse Lashing', 'pull', 40, 14, { dmg: 55, r: 10, color: '#bfe6ff', surge: 'Gravitation', desc: 'Drag every foe inward and crush them.' }),
  windspren: A('Windspren Plate', 'shield', 50, 24, { dur: 10, heal: 0.4, color: '#d0f0ff', surge: 'Fourth Ideal', desc: 'Living Plate: heal and shrug off blows.' }),
  weave: A('Lightweaving', 'decoy', 25, 10, { dur: 6, dmg: 20, r: 4, color: '#ff9ad0', surge: 'Illumination', desc: 'An illusory double draws attacks, then bursts.' }),
  soulfire: A('Soulcast Flame', 'cone', 25, 6, { dmg: 38, r: 8, color: '#ff7a40', surge: 'Transformation', desc: 'Transform the air into fire.' }),
  army: A('Illusory Host', 'summon', 45, 22, { n: 3, dur: 18, color: '#ff9ad0', surge: 'Illumination', desc: 'Three soldiers of solid light join you.' }),
  crystal: A('Soulcast Crystal', 'root', 30, 10, { dmg: 35, r: 8, dur: 3, color: '#c8a0ff', surge: 'Transformation', desc: 'Encase nearby foes in crystal.' }),
  elsegate: A('Elsecall', 'blink', 20, 5, { dmg: 40, r: 14, color: '#c8a0ff', surge: 'Transportation', desc: 'Step through Shadesmar behind a foe.' }),
  unite: A('Spiritual Adhesion', 'buff', 30, 16, { dur: 10, heal: 0.25, color: '#ffe9a0', surge: 'Adhesion', desc: 'Unite your allies: heal and empower them.' }),
  mend: A('Tension', 'wall', 25, 10, { dmg: 35, r: 7, stun: 1.5, color: '#ffe9a0', surge: 'Tension', desc: 'Hurl a ridge of reshaped stone.' }),
  perp: A('Honor’s Perpendicularity', 'nova', 60, 28, { dmg: 90, r: 14, heal: 1, light: 60, color: '#fff4c0', surge: 'Third Ideal', desc: 'Merge the realms in a pillar of glory.' }),
  towerlight: A('Towerlight', 'nova', 35, 10, { dmg: 50, r: 10, stun: 1.5, color: '#80ffe0', surge: 'Bondsmith', desc: 'The tower itself answers.' }),
  slick: A('Abrasion Slide', 'dash', 15, 3, { dmg: 22, r: 11, color: '#a0ffb0', surge: 'Abrasion', desc: 'Go Slick and skid through your foes.' }),
  regrowth: A('Regrowth', 'heal', 30, 10, { heal: 0.5, allies: true, color: '#80ff90', surge: 'Progression', desc: 'Heal yourself and nearby allies.' }),
  vines: A('Wyndle’s Vines', 'root', 30, 10, { dmg: 30, r: 8, dur: 3.5, color: '#60e080', surge: 'Progression', desc: 'Vines erupt and hold foes fast.' }),
  stoneshape: A('Stoneshaping', 'wall', 25, 8, { dmg: 40, r: 8, stun: 1.2, color: '#ffb070', surge: 'Cohesion', desc: 'The stone flows up at your song.' }),
  freedom: A('Willshaper’s Step', 'blink', 20, 6, { dmg: 30, r: 14, color: '#ffd0a0', surge: 'Transportation', desc: 'No chain holds you. Step behind a foe.' }),
  division: A('Division', 'nova', 30, 7, { dmg: 50, r: 6, color: '#ff6030', surge: 'Division', desc: 'Burn everything around you to ash.' }),
  nightblood: A('Draw Nightblood', 'nova', 60, 25, { dmg: 140, r: 9, selfDmg: 0.2, color: '#a060ff', surge: 'Nightblood', desc: 'Destroy evil. Costs a fifth of your health.' }),
  redlight: A('Red Lightning', 'rain', 30, 8, { dmg: 45, r: 6, color: '#ff3040', surge: 'Stormform', desc: 'Call red lightning down on your foes.' }),
  maya: A('Maya Awakens', 'buff', 40, 20, { dur: 10, heal: 0.3, leech: 0.15, color: '#90e0a0', surge: 'Unoathed', desc: 'Your Blade answers in seven heartbeats.' }),
  change: A('Dawnshard: Change', 'nova', 50, 22, { dmg: 80, r: 12, heal: 0.5, color: '#fff0d0', surge: 'Dawnshard', desc: 'The command to remake things better.' }),
  story: A('Wit’s Tale', 'decoy', 25, 10, { dur: 6, dmg: 30, r: 5, color: '#e0e0e0', desc: 'A story so good the enemy stops to listen.' }),
};

const FIRST = 'Life before death. Strength before weakness. Journey before destination.';
// ideals: [chapter id where it is sworn, level, words]. kit(ideal, chapterIndex) picks three abilities.
export const HEROES = [
  { id: 'kaladin', name: 'Kaladin', title: 'Stormblessed', order: 'Windrunner', surges: 'Gravitation · Adhesion', spren: 'Syl', color: '#5aa8ff', povs: ['Kaladin', 'Lirin', 'Hesina', 'Syl', 'Cenn'],
    blurb: 'Surgeon’s son, spearman, slave, bridgeleader. He protects those who cannot protect themselves.', weapon: 'spear', hp: 120, stats: [3, 3, 2, 2],
    ideals: [['wok-059', 1, FIRST], ['wok-067', 2, 'I will protect those who cannot protect themselves.'], ['wor-084', 3, 'I will protect even those I hate, so long as it is right.'], ['row-108', 4, 'I accept that there will be those I cannot protect!']],
    kits: [['kata', 'triage', 'rally'], ['kata', 'fulllash', 'rally'], ['lash', 'fulllash', 'rally'], ['lash', 'fulllash', 'skydrop'], ['lash', 'skydrop', 'windspren']] },
  { id: 'shallan', name: 'Shallan Davar', title: 'Lightweaver', order: 'Lightweaver', surges: 'Illumination · Transformation', spren: 'Pattern', color: '#ff8a6a', povs: ['Shallan', 'Balat'],
    blurb: 'A scholar and artist with a stolen plan, a perfect memory and truths she would rather forget.', weapon: 'knife', hp: 100, stats: [1, 3, 4, 2],
    ideals: [['wok-045', 1, 'I’m terrified.'], ['wok-070', 2, 'I killed my father.'], ['wor-088', 3, 'I killed my mother.'], ['row-093', 4, 'I choose to be me.']],
    kits: [['knives', 'wit', 'feint'], ['knives', 'wit', 'weave'], ['weave', 'wit', 'soulfire'], ['weave', 'soulfire', 'army'], ['weave', 'crystal', 'army']] },
  { id: 'dalinar', name: 'Dalinar Kholin', title: 'The Blackthorn', order: 'Bondsmith', surges: 'Tension · Adhesion', spren: 'The Stormfather', color: '#e8c060', povs: ['Dalinar'],
    blurb: 'A warlord haunted by visions, trying to unite a kingdom that thinks him mad.', weapon: 'shardblade', hp: 150, stats: [4, 1, 2, 3],
    ideals: [['wor-089', 2, 'I will unite instead of divide. I will bring men together.'], ['ob-119', 3, 'I am Unity.']],
    kits: [['charge', 'thrall', 'command'], ['charge', 'unite', 'command'], ['mend', 'unite', 'command'], ['mend', 'unite', 'perp']] },
  { id: 'adolin', name: 'Adolin Kholin', title: 'Duelist', order: 'Unoathed', surges: 'Ten stances · A living Blade', spren: 'Maya', color: '#6a7cff', povs: ['Adolin'],
    blurb: 'The finest duelist in Alethkar, who talks to his sword and means every word.', weapon: 'shardblade', hp: 140, stats: [4, 3, 1, 2],
    ideals: [['wor-014', 1, 'Win Shards for the kingdom.'], ['ob-120', 2, 'Thank you, Maya.'], ['row-094', 3, 'Take my strength.']], idealName: 'Bond',
    kits: [['feint', 'stance', 'charge'], ['feint', 'stance', 'charge'], ['feint', 'stance', 'maya'], ['feint', 'stance', 'maya']] },
  { id: 'navani', name: 'Navani Kholin', title: 'Artifabrian', order: 'Bondsmith', surges: 'Fabrials · Towerlight', spren: 'The Sibling', color: '#50e0c8', povs: ['Navani'], support: true,
    blurb: 'Queen, patron and engineer. She insists she is no scholar while rewriting what fabrials can do.', weapon: 'gauntlet', hp: 105, stats: [1, 2, 4, 3],
    ideals: [['wor-035', 1, 'The study of fabrials.'], ['row-076', 2, 'The Rhythm of War.'], ['row-110', 3, 'Journey before destination.']], idealName: 'Discovery',
    kits: [['painrial', 'heatrial', 'halfshard'], ['painrial', 'heatrial', 'halfshard'], ['painrial', 'heatrial', 'halfshard'], ['painrial', 'heatrial', 'towerlight']] },
  { id: 'jasnah', name: 'Jasnah Kholin', title: 'Elsecaller', order: 'Elsecaller', surges: 'Transformation · Transportation', spren: 'Ivory', color: '#b080ff', povs: ['Jasnah'], support: true,
    blurb: 'Heretic, historian and the most feared scholar alive.', weapon: 'shardblade', hp: 115, stats: [2, 2, 4, 2],
    ideals: [['wok-036', 3, 'A Truth long since spoken.'], ['ob-120', 4, 'The Fourth Ideal.']],
    kits: [['soulfire', 'elsegate', 'wit'], ['soulfire', 'elsegate', 'wit'], ['soulfire', 'elsegate', 'crystal'], ['soulfire', 'elsegate', 'crystal'], ['soulfire', 'elsegate', 'crystal']] },
  { id: 'venli', name: 'Venli & Eshonai', title: 'Listeners', order: 'Willshaper', surges: 'Cohesion · Transportation', spren: 'Timbre', color: '#ff7050', povs: ['Venli', 'Eshonai'],
    blurb: 'Two sisters of the listeners: one who longed to explore, one who longed to matter.', weapon: 'axe', hp: 125, stats: [3, 2, 3, 2],
    ideals: [['ob-120', 1, FIRST], ['row-060', 2, 'I will seek freedom for those in bondage.']],
    kits: [['leap', 'song', 'warpair'], ['leap', 'song', 'stoneshape'], ['stoneshape', 'freedom', 'song']] },
  { id: 'lift', name: 'Lift', title: 'Edgedancer', order: 'Edgedancer', surges: 'Abrasion · Progression', spren: 'Wyndle', color: '#70e080', povs: ['Lift', 'Wyndle', 'Hauka'], support: true,
    blurb: 'Thief, pancake scholar and definitely ten. She turns lunch into Awesomeness.', weapon: 'staff', hp: 100, stats: [1, 5, 2, 2],
    ideals: [['wor-i9', 2, 'I will remember those who have been forgotten.'], ['ed-019', 3, 'I will listen to those who have been ignored.']],
    kits: [['slick', 'snack', 'feint'], ['slick', 'snack', 'feint'], ['slick', 'regrowth', 'snack'], ['slick', 'regrowth', 'vines']] },
  { id: 'rysn', name: 'Rysn', title: 'Rebsk', order: 'Bearer of the Dawnshard', surges: 'Trade · The Dawnshard', spren: 'Chiri-Chiri', color: '#f0e0c0', povs: ['Rysn', 'Chiri-Chiri', 'Nikli'],
    blurb: 'A Thaylen apprentice merchant who learns that every trade begins with what the other side needs.', weapon: 'knife', hp: 100, stats: [1, 2, 4, 3],
    ideals: [['wor-i3', 1, 'A trade with the Relu-na.'], ['ob-i13', 2, 'Captain of the Wandersail.'], ['ds-019', 3, 'Change.']], idealName: 'Venture',
    kits: [['knives', 'snare', 'bargain'], ['larkin', 'snare', 'bargain'], ['larkin', 'snare', 'bargain'], ['larkin', 'snare', 'change']] },
  { id: 'szeth', name: 'Szeth', title: 'Truthless', order: 'Skybreaker', surges: 'Gravitation · Division', spren: 'Nightblood', color: '#e8e8f0', povs: ['Szeth'], support: true,
    blurb: 'The Assassin in White, bound to obey whoever holds his Oathstone.', weapon: 'shardblade', hp: 115, stats: [3, 4, 1, 2],
    ideals: [['ob-090', 1, FIRST], ['ob-092', 2, 'I will seek justice.'], ['ob-121', 3, 'I swear to follow the will of Dalinar Kholin.']],
    kits: [['lash', 'fulllash', 'skydrop'], ['lash', 'division', 'nightblood'], ['lash', 'division', 'nightblood'], ['lash', 'division', 'nightblood']] },
  { id: 'bridge', name: 'Bridge Four', title: 'Squires and Knights', order: 'Windrunners', surges: 'Gravitation · Adhesion', spren: 'Phendorana, Rua and others', color: '#80b0d0', povs: ['Teft', 'Rock', 'Lopen', 'Sigzil', 'Skar', 'Rlain', 'Dabbid', 'Huio', 'Renarin', 'Moash'],
    blurb: 'Teft, Rock, the Lopen, Rlain and the rest of the crew nobody expected to live.', weapon: 'spear', hp: 120, stats: [3, 2, 2, 3],
    ideals: [['wor-087', 1, FIRST], ['ob-037', 2, 'I will protect those who cannot protect themselves.'], ['ob-119', 3, 'I will protect those I hate. Even if the one I hate most is myself.']],
    kits: [['kata', 'charge', 'rally'], ['kata', 'fulllash', 'rally'], ['lash', 'fulllash', 'rally'], ['lash', 'fulllash', 'skydrop']] },
  { id: 'taravangian', name: 'Taravangian', title: 'King of Kharbranth', order: 'The Diagram', surges: 'Intellect · Compassion', spren: '', color: '#d0a070', povs: ['Taravangian'], support: true,
    blurb: 'Brilliant or compassionate, never both on one day, and certain only he can save anyone.', weapon: 'tome', hp: 100, stats: [1, 1, 5, 3],
    ideals: [['wor-i14', 1, 'The Diagram.'], ['ob-i5', 2, 'King of two nations.'], ['row-113', 3, 'Ascension.']], idealName: 'Design',
    kits: [['scheme', 'edict', 'insight'], ['scheme', 'edict', 'insight'], ['scheme', 'edict', 'insight'], ['scheme', 'edict', 'insight']] },
  { id: 'tales', name: 'Tales of Roshar', title: 'Interludes', order: 'Wanderers', surges: 'Many paths', spren: '', color: '#c0c0c0', povs: [],
    blurb: 'Heralds, fishermen, cobblers, thieves and one insufferable storyteller.', weapon: 'sword', hp: 115, stats: [2, 3, 3, 2],
    ideals: [], kits: [['charge', 'knives', 'story']] },
];
export const HERO = Object.fromEntries(HEROES.map((h, i) => [h.id, Object.assign(h, { index: i })]));
export const arcOf = pov => (HEROES.find(h => h.povs.includes(pov)) || HERO.tales).id;

// Foes. ai: melee | brute | ranged | caster | skirmisher | flyer | blink | giant
const E = (name, ai, hp, dmg, o = {}) => ({ name, ai, hp, dmg, speed: 4.6, range: 2.3, windup: 0.6, cd: 1.6, r: 0.45, armor: 0, ...o });
export const FOES = {
  soldier: E('Soldier', 'melee', 45, 9), spearman: E('Spearman', 'melee', 40, 9, { range: 3 }), archer: E('Archer', 'ranged', 30, 8, { range: 16, windup: 0.8, cd: 2.4 }),
  brute: E('Brute', 'brute', 90, 16, { speed: 3.6, windup: 0.9, range: 3, r: 0.6 }), duelist: E('Duelist', 'skirmisher', 60, 11, { speed: 5.6, windup: 0.5 }),
  assassin: E('Assassin', 'blink', 55, 12, { speed: 6, windup: 0.5 }), thug: E('Thug', 'melee', 35, 8),
  shardbearer: E('Shardbearer', 'brute', 130, 18, { speed: 4.4, windup: 0.8, range: 3.6, r: 0.6, armor: 0.25 }),
  warform: E('Warform', 'melee', 55, 10, { armor: 0.15 }), stormform: E('Stormform', 'caster', 50, 14, { range: 14, windup: 1.1, cd: 3 }),
  regal: E('Regal', 'skirmisher', 70, 12), heavenly: E('Heavenly One', 'flyer', 70, 12, { speed: 7, range: 3.4, windup: 0.7 }),
  pursuer: E('Pursuer', 'blink', 90, 14, { speed: 6, windup: 0.55 }), deepest: E('Deepest One', 'blink', 60, 12), fused: E('Fused', 'brute', 100, 15, { windup: 0.8, range: 3.2, r: 0.6 }),
  thunderclast: E('Thunderclast', 'giant', 500, 24, { speed: 3, range: 9, windup: 1.4, cd: 2.6, r: 3.5, model: 'thunderclast', scale: 0.5 }),
  chasmfiend: E('Chasmfiend', 'giant', 420, 20, { speed: 4, range: 7, windup: 1.1, cd: 2.2, r: 3, model: 'chasmfiend', scale: 0.9 }),
  greatshell: E('Greatshell', 'giant', 320, 16, { speed: 3.2, range: 6, windup: 1.2, cd: 2.4, r: 2.6, model: 'chull', scale: 1.9 }),
  whitespine: E('Whitespine', 'skirmisher', 110, 14, { speed: 7, range: 3, r: 1, model: 'whitespine', scale: 1 }),
  axehound: E('Axehound', 'melee', 30, 7, { speed: 7, windup: 0.45, model: 'axehound', scale: 1 }),
  midnight: E('Midnight Essence', 'melee', 35, 8, { speed: 5.4 }), unmade: E('Unmade', 'giant', 450, 18, { speed: 1.5, range: 9, windup: 1.3, cd: 2.2, r: 3, model: 'unmade', scale: 1.1 }),
  spren: E('Spren', 'caster', 40, 10, { range: 13, windup: 1, cd: 2.6 }), swarm: E('Hordeling', 'melee', 18, 5, { speed: 6.5, windup: 0.45, model: 'larkin', scale: 2.2, r: 0.4 }),
  skybreaker: E('Skybreaker', 'flyer', 70, 12, { speed: 7, range: 3, windup: 0.65 }),
  dummy: E('Sparring partner', 'melee', 40, 4, { speed: 3.5, windup: 0.9, cd: 2.5 }),
};
export const FOE_IDS = Object.keys(FOES);

export const STATS = [
  { id: 'might', name: 'Might', desc: '+4% weapon damage' }, { id: 'grace', name: 'Grace', desc: 'Faster movement and dodges, more critical hits' },
  { id: 'insight', name: 'Insight', desc: '+5% ability power, +4 Stormlight' }, { id: 'resolve', name: 'Resolve', desc: '+5% health' },
];
export const VIRTUES = [
  { id: 'honor', name: 'Honor', desc: '+1% healing received' }, { id: 'wit', name: 'Wit', desc: '+1% critical chance' }, { id: 'guile', name: 'Guile', desc: '+2% spheres found' },
  { id: 'resolve', name: 'Resolve', desc: '+1% health' }, { id: 'mercy', name: 'Mercy', desc: '+1% Light regained' },
];
// Three branches of three talents, shared in shape by every hero.
export const TALENTS = [
  { name: 'Keen Edge', desc: 'Light attacks deal 15% more.', req: -1 }, { name: 'Breaking Blow', desc: 'Heavy attacks stagger and deal 25% more.', req: 0 }, { name: 'Tempest', desc: 'Finishers release a shockwave.', req: 1 },
  { name: 'Deep Breath', desc: '+30 maximum Stormlight.', req: -1 }, { name: 'Efficient Lashing', desc: 'Abilities recharge 20% faster.', req: 3 }, { name: 'Overflowing', desc: 'Abilities deal 30% more damage.', req: 4 },
  { name: 'Second Wind', desc: 'Once per fight, survive a fatal blow.', req: -1 }, { name: 'Riposte', desc: 'Parries and perfect dodges grant 50% more Light.', req: 6 }, { name: 'Unbroken', desc: 'Regenerate health out of danger; +15% health.', req: 7 },
];
export const GEAR = { weapon: 0, armor: 1, charm: 2, relic: 2, fabrial: 2, gem: 2, tonic: -1 };
export const SLOT_NAMES = ['Weapon', 'Armor', 'Charm'];
