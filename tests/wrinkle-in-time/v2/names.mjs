#!/usr/bin/env node
// Every material, clip, pose, prop and effect name the shipped game uses, with how much each is used
// and a suggested counterpart in the shared kit.
//   node tests/wrinkle-in-time/v2/names.mjs
// Writes inventory/names.json.
import { statSync, existsSync } from 'node:fs';
import { mod, src, testSrc, pack, files, models, asset, write, isMain, scenes, commands, plain, round } from './lib.mjs';
import { measure } from './screentime.mjs';
import { MOOD_MAP } from './voices.mjs';

const { buildLayout } = await mod('js/places.js');
const { ALBEDO, RELIEF, DECALS, SKIES } = await mod('js/gfx/baked.js');
const { finish, hasFinish, GRAIN, RELIEF_TIERS } = await mod('js/gfx/finish.js');
const { dress } = await mod('js/dressing.js');
const { LOOKS } = await mod('js/looks.js');
const { TRACKS } = await mod('js/anim.js');
const { LOOK, FACE } = await mod('js/cast.js');
const { MOODS } = await import('../story/compile.mjs');

const SURFACE = {
  asphalt: 'asphalt', bark: 'bark_oak', blocks: 'stone_blocks', brick: 'brick_old', carpet: 'carpet_plain', checker: 'tile_checker', cladding: 'metal_plates',
  concrete: 'concrete_wall', cragrock: 'rock_grey', curtain: 'fabric_linen', darkwood: 'wood_walnut', drygrass: 'grass_dry', facade: 'concrete_wall', fieldstone: 'stone_rubble',
  floor: 'planks_floor', formwork: 'concrete_board', fur: 'fabric_hessian', granite: 'granite_grey', grass: 'grass', knit: 'fabric_hessian', leather: 'leather_brown',
  leaves: 'forest_leaves', linen: 'fabric_linen', marble: 'marble_floor', metal: 'metal_brushed', needles: 'forest_floor', oldplaster: 'plaster_peeling', oldsiding: 'planks_weathered',
  panel: 'scifi_tech', paving: 'paving_slabs', pinebark: 'bark_pine', planks: 'planks_old', plaster: 'plaster_white', quilt: 'fabric_quilted', rock: 'rock_mossy', rug: 'carpet_ornate',
  shingle: 'roof_shingle', siding: 'wood_siding', slabs: 'flagstone_slate', smooth: 'stone_smooth', soil: 'soil', stone: 'stone_grey', velvet: 'fabric_velvet', wainscot: 'wood_panels',
  wallpanel: 'scifi_wall_clean', wallpaper: 'wallpaper_damask', windows: 'window_office', wood: 'wood_oak', cloth2: 'fabric_linen', aerial: 'grass', aerialrock: 'rock_grey',
  plain: 'plastic_worn', gloss: 'ceramic', steel: 'metal_steel', glass: 'glass_clear', mirror: 'metal_chrome', wax: 'ceramic', flesh: 'organic_membrane',
  glow: 'emit_strip', lamp: 'emit_panel', pane: 'glass_clear',
};
const SPECIAL = { glow: 'unlit, vertex colour x3 x uGlow', lamp: 'unlit, vertex colour x (0.3 + 1.5 x uLamp)', pane: 'painted outdoor view with rain on the glass', globe: 'earth map on a desk globe', rug: 'alpha-cut, one image, offset off the floor', chalk: 'canvas-drawn blackboard', leaf: 'alpha-cut foliage with wind sway and transmission', cloth2: 'swaying double-sided linen', panel: 'blinking emissive computer panel', windows: 'emissive facade windows' };
const CLIP = {
  idle: 'idle', talk: 'talk', walk: 'walk', march: 'march', jog: 'jog', run: 'sprint', sit: 'sit', sittalk: 'sit_talk', interact: 'interact', pickup: 'pickup', kneel: 'fix_kneel', crouch: 'crouch',
  sneak: 'crouch_walk', push: 'push_walk', reach: 'magic_aim', cast: 'magic_cast', hit: 'hit_front', punch: 'fist_cross', fall: 'die_back', getup: 'get_up', knock: 'knockdown', fold: 'idle_arms_folded',
  no: 'shake', yes: 'nod', phone: 'phone', eat: 'eat', carry: 'carry_walk', throw: 'throw', dance: 'dance', jump: 'jump_air', ride: 'drive', stagger: 'stagger', lunge: 'fist_heavy', call: 'beckon',
  lean: 'lean_rail', swim: 'swim_idle', shamble: 'zombie_walk', slump: 'zombie_idle', work: 'harvest', hold: 'idle_cower',
};
const POSE = {
  lie: ['lie', 'lying on the back, head toward -z'], ride: ['ride', 'astride the winged being'], open: ['present_r', 'both arms open in welcome'], hug: ['embrace', 'arms around another'],
  cheer: ['cheer', 'arms raised'], float: ['float', 'drifting in the void'], bow: ['bow', 'bowing'], bounce: [null, 'dribbling a ball in time with s.beat'], pull: ['struggle', 'pulling with both hands'],
  brace: ['fist_block', 'bracing against a force'], tend: ['operate', 'tending a machine'], skip: [null, 'skipping rope in time with the beat (idle plus a hop)'], hold: ['idle_cower', 'resisting the rhythm of IT'], fly: ['fly', 'the winged being in flight'], kneel: ['kneel', 'kneeling to tend or work'],
};
const NATURE = { maple: 'maple', maple2: 'maple', maplefar: 'maple', oak: 'oak', oakfar: 'oak', elm: 'ash', appletree: 'apple', blossom: 'apple', blossomfar: 'apple', greytree: 'beech', birch: 'birch', pine: 'pine', pine2: 'scots_pine', pinefar: 'pine',
  flowers: 'flowers_mixed', tufts: 'grass_tuft', drytuft: 'grass_tuft', fern: 'fern', bush: 'bush', sumac: 'hazel', rock1: 'boulder', rock2: 'boulder', rock3: 'rock_slab', rock4: 'outcrop', rock5: 'erratic', pebble: 'pebbles', stump: 'stump', log: 'log',
  ixplant: 'alien_fan', ixtree: 'alien_tendril', monolith: 'hoodoo', stalag: 'hoodoo', twigs: 'litter', stones: 'pebbles', mushrooms: 'mushrooms', branch: 'branch' };
const BUILDING = /^(farmhouse|barn|haunthouse|boxhouse|apartments|office|central|itdome|smokestack|treefort|cycle)$/;
const ROLE = [
  [/^(arch|greatarch|pillar|rib|pylon|beam|door|doorframe|celldoor|window|stairs|stonewall|fence|cavemouth|dais|columnbase|canopy|boxlight|hearth|inglenook|bonfire|stove|radiator|coatrack|pingpong|piano|mailbox|hydrant|bollard|postbox|chimes|orbstand|trolley)$/, 'fixture'],
  [/vegrow|corn|pumpkins|bellflower|pods|roots|geranium|houseplant/, 'plant'], [/crystals/, 'statue'], [/cushions|chair|stool|rocker|throne/, 'seat'], [/sofa/, 'sofa'],
  [/labbench/, 'table'], [/bench$/, 'bench'], [/^bed$|nest/, 'bed'], [/coffeetable|lowtable/, 'coffee_table'], [/nightstand|sidetable/, 'side_table'], [/desk/, 'desk'],
  [/table|feast/, 'table'], [/counter|sink/, 'counter'], [/shelf|hutch|pantry/, 'shelf'], [/wardrobe/, 'wardrobe'], [/cabinet|dresser|chest|sideboard|lockers|fridge/, 'cabinet'],
  [/trunk|crate|boxes|barrel|suitcase|basket|sack|canister|bin$/, 'container'], [/rug|pelts/, 'rug'], [/painting|photo|noticeboard|blackboard/, 'art'], [/mirror/, 'mirror'], [/floorlamp|streetlamp/, 'lamp_floor'],
  [/pendant|lanterns/, 'lamp_ceiling'], [/candles/, 'lamp'], [/bookpile/, 'book'], [/papers|printout/, 'paper'], [/satchel/, 'bag'], [/broom|toolbox/, 'tool'],
  [/debris|rubble|shards/, 'debris'], [/bowl|urn|bucket|bottles|jars|cauldron/, 'vessel'], [/phone|console|mainframe|microscope|clock/, 'device'],
];
const HERO = new Set(['throne', 'feast', 'mainframe', 'columnbase', 'dais', 'orbstand', 'itdome', 'central', 'boxhouse', 'cycle', 'farmhouse', 'haunthouse', 'rockhorse', 'dollhouse', 'trains', 'bed', 'ktable', 'stove', 'hearth', 'piano', 'inglenook', 'cauldron', 'rocker', 'ghost', 'bellflower', 'monolith', 'arch', 'nest', 'chimes', 'roundtable', 'greatarch', 'labbench', 'treefort']);
const FX = {
  emitters: { fire: 'hearth', smoke: 'smoke_column', embers: 'embers', mist: 'mist', sparkle: 'sparkles' },
  weather: { rain: 'rain', storm: 'storm', snow: 'snow', ash: 'ash', embers: 'ember_storm', motes: 'motes', fireflies: 'firefly_field', dust: 'dust_storm', petals: 'leaves', bubbles: null, data: 'data_motes', gossamer: 'motes' },
  calls: { emit: 'fx.emit', burst: 'fx.burst', puff: 'fx.puff', glowAt: 'flash', wave: 'energy_ring', explode: 'explosion', beam: 'energy_beam', bolt: 'shock_bolt', decal: 'fx.telegraph' },
  story: { gust: 'leaves', chill: 'post:frost', shimmer: 'materialize', vanish: 'teleport_out', transform: 'holy_impact', taken: null, vision: null, indoors: null, ball: null, open: 'digital_dissolve', table: 'summon', lightsoff: null, lift: 'scan', pass: 'teleport_in', song: null, dark: 'post:fade', frost: 'post:frost' },
  shapes: { light: 'glow', shadow: null, veil: null, wave: null, strike: 'shock_impact', gate: null, beacon: 'light_pillar', wisp: 'glow' },
  extras: { shaft: 'render:shaft', dust: 'star_motes', clouds: 'nature:clouds', cloudsea: 'nature:clouds', flock: 'beasts', paper: null, cavern: null, orb: null, planet: 'nature:planet', disc: 'zone', aura: 'fire', orbglow: 'glow', pane: 'material:shield', column: 'material:shield', lift: 'scan', shell: null, inlay: 'runes', doorway: 'glow', song: null, plain: 'nature:terrain' },
};

const cases = (text, from, to) => {
  const i = text.indexOf(from), j = text.indexOf(to, i + 1);
  if (i < 0 || j < 0) throw new Error(`cannot find ${from} .. ${to}`);
  return [...new Set([...text.slice(i, j).matchAll(/case '(\w+)'/g)].map(m => m[1]))];
};
const inc = (o, k, v = 1) => { o[k] = (o[k] || 0) + v; };
const keys = (text, re) => { const m = re.exec(text); if (!m) throw new Error(`cannot find ${re}`); return [...m[1].matchAll(/(\w+):/g)].map(x => x[1]); };
const words = (text, re) => { const m = re.exec(text); if (!m) throw new Error(`cannot find ${re}`); return m[1].split(',').map(w => w.trim().replace(/'/g, '')); };

export async function names() {
  const S = await measure(), KIT = models(), all = await scenes();
  const view = src('js/view.js'), actors = src('js/gfx/actors.js'), fx = src('js/gfx/fx.js'), scenery = src('js/gfx/scenery.js'), sim = src('js/sim.js'), spells = src('js/gfx/spells.js');

  // Where each prop, material, emitter and extra is used, and how long the player spends near it.
  const propUse = {}, matUse = {}, emitUse = {}, extraUse = {}, crowdPose = {}, seen = new Set(), placed = new Set();
  const touch = (tab, k, set, n = 1) => { const e = tab[k] ||= { count: 0, sets: {}, near: 0 }; inc(e.sets, set, n); e.count += n; return e; };
  for (const s of all) {
    const key = s.set + '.' + s.look; if (seen.has(key)) continue;
    const first = ![...seen].some(k => k.startsWith(s.set + '.')); seen.add(key);
    const L = buildLayout(s.set, s.look);
    const cells = Object.entries(S.dwell[s.set] || {}).map(([k, t]) => [...k.split(',').map(Number), t]);
    const reach = L.indoor ? (L.ceil > 6 ? 30 : 6) : 25, nearCells = {};
    const visit = (n, it) => {
      const m = KIT[n]; if (!m) throw new Error('unknown model ' + n);
      touch(propUse, n, s.set);
      const size = Math.max(m.hi[0] - m.lo[0], m.hi[1] - m.lo[1], m.hi[2] - m.lo[2]) * (it.s || 1), R = reach + size * (L.indoor ? 0.5 : 2);
      const got = nearCells[n] ||= new Set();
      cells.forEach(([x, z], i) => { if (!got.has(i) && Math.hypot(x - it.x, z - it.z) < R) got.add(i); });
    };
    for (const it of L.items) {
      const id = `${s.set} ${it.m} ${it.x} ${it.y} ${it.z}`; if (placed.has(id)) continue; placed.add(id);
      if (it.prim) touch(matUse, it.m, s.set); else visit(it.m, it);
    }
    if (first) {
      for (const p of dress(L, n => KIT[n]).props) visit(p.m, p);
      if (L.terrain) for (const k of [L.terrain.a || 'grass', L.terrain.b || 'soil', L.terrain.rock || 'rock', L.terrain.far || 'aerial']) touch(matUse, k, s.set);
      for (const e of L.emitters) touch(emitUse, e.kind, s.set);
      for (const e of L.extras) { touch(extraUse, e.k, s.set); if (e.k === 'cavern') touch(matUse, e.mat || 'rock', s.set); }
      for (const c of L.crowd) inc(crowdPose, c.pose || (c.march ? 'march' : 'idle'));
    }
    for (const [n, got] of Object.entries(nearCells)) propUse[n].near += cells.length ? [...got].reduce((a, i) => a + cells[i][2], 0) : S.sets[s.set]?.seconds || 0;
  }
  const secs = sets => round(Object.keys(sets || {}).reduce((a, k) => a + (S.sets[k]?.seconds || 0), 0), 0);
  const byTime = o => Object.fromEntries(Object.entries(o).sort((a, b) => (b[1].seconds || 0) - (a[1].seconds || 0) || a[0].localeCompare(b[0])));

  // props
  const props = {};
  for (const [n, m] of Object.entries(KIT)) {
    const u = propUse[n] || { count: 0, sets: {}, near: 0 }, mats = [...new Set(m.g.map(g => g[0]))];
    for (const mat of mats) for (const [set, c] of Object.entries(u.sets)) touch(matUse, mat, set, c);
    props[n] = plain({ group: m.kit, size: m.hi.map((v, i) => v - m.lo[i]), bounds: [...m.lo, ...m.hi], tris: m.g.reduce((a, g) => a + g[2], 0) / 3, materials: mats, scanned: mats.some(x => x.startsWith('scan')) || undefined,
      placed: u.count, sets: Object.keys(u.sets), seconds: Math.round(u.near), hero: HERO.has(n) || undefined,
      kit: NATURE[n] ? { nature: NATURE[n] } : BUILDING.test(n) ? null : { role: ROLE.find(([r]) => r.test(n))?.[1] || 'clutter' } }, 2);
  }

  // materials
  const tex = new Set(files('tex', '.webp').map(f => f.slice(0, -5)));
  const scale = Object.fromEntries([.../SCALE = dict\(([^)]*)\)/.exec(testSrc('art/kit.py'))[1].matchAll(/(\w+)=([\d.]+)/g)].map(m => [m[1], +m[2]]));
  const matNames = [...new Set([...Object.keys(ALBEDO), ...Object.keys(RELIEF), ...GRAIN, ...Object.keys(SPECIAL), ...Object.keys(matUse)])].sort();
  const materials = {};
  for (const n of matNames) {
    const F = finish(n), u = matUse[n] || { count: 0, sets: {} }, own = hasFinish(n);
    const maps = ['', '_n', '_h', '_e'].filter(x => tex.has(F.src + x));
    const kb = maps.reduce((a, x) => a + statSync(asset(`tex/${F.src}${x}.webp`)).size, 0) / 1024;
    materials[n] = plain({ kind: n.startsWith('scan') ? 'scan' : own ? F.kind : 'special', note: SPECIAL[n], maps: maps.map(x => x.slice(1) || 'a'), kb: Math.round(kb), metresPerRepeat: own && !F.grain ? scale[n] || 1 : undefined,
      albedo: ALBEDO[n], rough: own ? F.rough : undefined, metal: own ? F.metal : undefined,
      depth: own && F.depth ? F.depth : undefined, silhouette: own && F.cut ? true : undefined, double: own && F.double ? true : undefined, subsurface: own && F.sss[3] ? F.sss : undefined,
      uses: u.count, sets: Object.keys(u.sets), seconds: secs(u.sets), kit: SURFACE[n] ?? null });
  }

  // clips and poses
  const anims = pack('anims.bin').clips, source = Object.fromEntries([...testSrc('art/anims.py').matchAll(/\('(\w+)', '(\w+)'/g)].map(m => [m[1], m[2]]));
  const acts = {}, storyFx = {}, sfx = {};
  for (const s of all) for (const { c, a } of commands(s)) { if (c === 'act') inc(acts, a[1]); if (c === 'fx') inc(storyFx, a[0]); if (c === 'sfx') inc(sfx, a[0]); }
  const driven = new Set(['idle', 'talk', 'walk', 'march', 'jog', 'run', 'sit', 'sittalk', 'hit', ...Object.values(LOOK).map(l => l.idle).filter(Boolean)]);
  const authored = words(actors, /POSES = \{([^}]+)\}/), upper = words(actors, /UPPER_ONLY = new Set\(\[([^\]]+)\]/);
  const clips = Object.fromEntries(Object.entries(anims).map(([n, c]) => [n, plain({ seconds: round((c.loop ? c.frames : c.frames - 1) / c.fps, 2), loop: !!c.loop, fps: c.fps, source: source[n], used: driven.has(n) || n in acts || (!authored.includes(n) && (n in S.poses || n in crowdPose)), acts: acts[n], kit: CLIP[n] ?? null })]));
  const poses = {};
  for (const n of [...new Set([...Object.keys(S.poses), ...Object.keys(crowdPose), ...authored])]) {
    if (n === 'move') continue;
    poses[n] = plain({ from: authored.includes(n) ? 'authored' : anims[n] ? 'clip' : 'procedural', upperBodyOnly: upper.includes(n) || undefined, seconds: round(S.poses[n] || 0, 1), crowd: crowdPose[n],
      who: Object.keys(S.roles).filter(r => S.roles[r].poses[n]), about: POSE[n]?.[1], kit: POSE[n] ? POSE[n][0] : CLIP[n] ?? null });
  }
  const boneMap = { hips: 'hips', spine: 'spine', chest: 'chest', upperChest: 'chest2', neck: 'neck', head: 'head' };
  for (const s of 'LR') for (const [a, b] of [['shoulder', 'clav'], ['upperArm', 'ua'], ['foreArm', 'fa'], ['hand', 'hand'], ['thigh', 'th'], ['shin', 'sh'], ['foot', 'ft'], ['toe', 'toe'], ['thumb', 'thumb'], ['thumb2', 'thumb2'], ['index', 'idx'], ['index2', 'idx2'], ['fingers', 'fing'], ['fingers2', 'fing2']]) boneMap[a + s] = b + s;
  const rigs = {};
  for (const m of ['meg', 'centaur', 'beast', 'brain', 'dog', 'cat']) { const p = pack(`cast/${m}.bin`); rigs[m === 'meg' ? 'human' : m] = { bones: p.bones, parents: p.parents, marks: plain(p.marks) }; }
  const kinds = [.../KIND = dict\(([^)]*)\)/.exec(testSrc('art/creatures.py'))[1].matchAll(/(\w+)=(\d+)/g)].sort((a, b) => a[2] - b[2]).map(m => m[1]);

  // effects
  const weather = keys(fx, /const W = \{([\s\S]*?)\}\[kind\]/), emitters = keys(fx, /const rate = \{([^}]+)\}/);
  const calls = [...fx.slice(fx.indexOf('export class FX')).matchAll(/^  (\w+)\(/gm)].map(m => m[1]).filter(n => Object.hasOwn(FX.calls, n));
  const story = [...new Set([...cases(sim, 'effect([n, x, y]', 'stepTalk'), ...cases(view, '\n  effect(g, e)', '\n  clearGame()'), ...Object.keys(storyFx)])];
  const shapes = [...spells.matchAll(/export function make(\w+)/g)].map(m => m[1].toLowerCase());
  const table = (list, map, extra = () => ({})) => Object.fromEntries(list.map(n => [n, { kit: map[n] ?? null, ...extra(n) }]));

  return {
    about: 'Names used by the shipped game. `kit` suggests a counterpart in the shared kit; null means the game keeps its own. `seconds` estimates time on screen in one playthrough: for props, time the player spends near one; for materials, time in the sets that use them; for poses, summed over every figure in view.',
    materials: byTime(materials),
    materialFormat: { color: 'vertex rgb tint (sRGB bytes), alpha = baked occlusion', normalMap: 'rg = normal xy, b = roughness', heightMap: 'r = height, g = occlusion, b = where grime settles. depth is a share of one repeat', uv: 'v up. One unit per texture repeat: metresPerRepeat on models, `tile` metres (default 3) on primitives', reliefTiers: RELIEF_TIERS },
    characterSurfaces: kinds,
    decals: DECALS.names,
    skies: [...Object.keys(SKIES), 'grad', 'space', 'void'], probes: [...tex].filter(t => t.startsWith('env_')).map(t => t.slice(4)), looks: Object.keys(LOOKS),
    rig: { tracked: TRACKS, toKit: boneMap, hips: 'absolute offset in hip heights; y = 1 at rest. Kit hips = [x, y - 1, z]', rigs },
    clips, poses: byTime(poses),
    faces: { shipped: words(actors, /EXPR = \[([^\]]+)\]/), moods: Object.fromEntries(Object.keys(MOODS).map(m => [m, { shipped: FACE[m] || null, kit: MOOD_MAP[m] }])) },
    figureStates: { ghost: 'hologram', taken: null, aura: 'fx:aura', dissolve: 'dissolve', pulse: 'beasts:glow' },
    props: byTime(props),
    effects: {
      emitters: table(emitters, FX.emitters, n => ({ sets: Object.keys(emitUse[n]?.sets || {}) })),
      weather: table(weather, FX.weather, n => ({ looks: Object.keys(LOOKS).filter(k => LOOKS[k].weather === n) })),
      calls: table(calls, FX.calls, n => ({ uses: (view.match(new RegExp(`fx\\.${n}\\(`, 'g')) || []).length })),
      telegraphs: { 0: { about: 'circle with fill, danger', kit: { shape: 'circle', style: 'danger' } }, 1: { about: 'lane', kit: { shape: 'line', style: 'danger' } }, 2: { about: 'objective ring', kit: { shape: 'circle', style: 'objective' } }, 4: { about: 'arena boundary', kit: { shape: 'ring', style: 'arcane' } } },
      story: table(story, FX.story, n => ({ uses: storyFx[n] || 0 })),
      shapes: table([...shapes, 'beacon', 'wisp'], FX.shapes),
      scenery: table(cases(scenery, 'extra(e, own, MT, TX, root) {', 'update(dt, t)'), FX.extras, n => ({ sets: Object.keys(extraUse[n]?.sets || {}) })),
      events: cases(view, '\n  handle(g, e)', '\n  effect(g, e)'),
      sounds: sfx,
      screen: { blur: null, edge: 'damage', flash: 'flash', fade: 'fade', frost: 'frost', warp: null, flat: null, warm: 'tint', focus: 'setFocus' },
    },
  };
}

export async function main() { const n = await names(); write('names.json', n); console.log(`names: ${Object.keys(n.materials).length} materials, ${Object.keys(n.clips).length} clips, ${Object.keys(n.poses).length} poses, ${Object.keys(n.props).length} props`); }
if (isMain(import.meta.url)) await main();
