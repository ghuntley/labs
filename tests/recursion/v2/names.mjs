// Every material, clip, pose, prop and effect the game knows, with how much each is used
// and a first guess at its counterpart in the kit.
//   node tests/recursion/v2/names.mjs [--out dir]
import fs from 'node:fs';
import path from 'node:path';
import { walk } from '../../../games/recursion/core/game.js';
import { CAST } from '../../../games/recursion/core/cast.js';
import { HERE, read, chapters, packMeta, write, isMain, r2 } from './lib.mjs';
import { gfx, record } from './headless.mjs';
import { exportSets } from './sets.mjs';
import { MOOD_MAP } from './voices.mjs';

// old surface -> kit surface id
export const SURFACES = {
  asphalt: 'asphalt', paving: 'paving_concrete', cfloor: 'concrete_floor', polish: 'concrete_polished', marble: 'marble_floor', parquet: 'parquet_oak', floorw: 'planks_floor',
  terrazzo: 'terrazzo', lino: 'linoleum', dtiles: 'tile_checker', tiles: 'tile_white', carpet: 'carpet_plain', concrete: 'concrete_wall', grime: 'concrete_worn', brick: 'brick_red',
  mbrick: 'brick_old', cinder: 'concrete_block', plaster: 'plaster_white', peel: 'plaster_peeling', stone: 'stone_ashlar', rstone: 'stone_rubble', clay: 'plaster_clay',
  ceiling: 'ceiling_office', paper: 'wallpaper_damask', roof: 'roof_shingle', wood: 'wood_walnut', panels: 'wood_panels', planks: 'planks_weathered', siding: 'wood_siding',
  oak: 'wood_oak', walnut: 'wood_walnut', metal: 'metal_brushed', rust: 'metal_rusted', corr: 'metal_corrugated', shutter: 'metal_corrugated', grate: 'grate_steel',
  leather: 'leather_brown', fabric: 'fabric_linen', velvet: 'fabric_velvet', sand: 'sand', desert: 'soil_dry', rock: 'rock_grey', grass: 'grass', meadow: 'grass', gravel: 'gravel',
  snow: 'snow', leaves: 'forest_leaves', forest: 'forest_floor', burnt: 'ground_burnt', rubble: 'scree', bark: 'bark_oak', facade: 'concrete_board',
  plain: 'plastic', glow: 'emit_panel', glass: 'glass_clear', win: 'window_office', water: 'nature:water', mirror: 'metal_chrome',
};
const SPECIAL = {
  plain: 'untextured; roughness and metal per vertex', glow: 'unlit emitter; strength and flicker per vertex', glass: 'clear glass', win: 'interior-mapped windows; lit share per vertex',
  water: 'animated water; wave, foam and scale per vertex', mirror: 'mirror floor',
  hero: 'vertex-coloured models with per-vertex emission, roughness, metal', prop: 'atlas of scanned props', propCut: 'cut-out foliage in the prop atlas',
  sign: 'canvas-drawn signs and screens', add: 'additive signage', cut: 'cut-out signage'
};

// old clip -> kit clip. Clips missing here are never played.
export const CLIPS = {
  walk: 'walk', walkF: 'walk_f', jog: 'jog', jogF: 'jog_f', run: 'run', runF: 'run_f', sprint: 'sprint', idle: 'idle', idleF: 'idle_f', idle2: 'idle_2', idle3: 'idle_wait',
  talk: 'talk', work: 'operate', stun: 'stagger', sit: 'sit', knock: 'lie', float: 'float', crouch: 'crouch', reach: 'interact', shield: 'duck', fall: 'fall', hit: 'hit_front',
};
// pose or state the view asks for -> [kit clip or approach, note]
export const POSES = {
  idle: ['idle', 'standing; clip chosen by mood'], idle2: ['idle_2'], idle3: ['idle_wait'], talk: ['talk'], sit: ['sit', 'by seat: sit_table, sit_relaxed, stool, drive'],
  recline: ['own:recline', 'memory chair, hips 0.66 m, back at 45 degrees'], lie: ['lie'], crouch: ['crouch'], float: ['float'], work: ['operate', 'by place: type, work_bench, cooking, bartending'],
  stun: ['stagger', 'distress in the precinct'], reach: ['interact'], shield: ['duck'], fall: ['fall'],
};
const STATES = {
  move: ['walk/jog/run', '2.8 m/s indoors, 3.8 outdoors, 5.6 running, 8.5 in chases'], floorSit: ['sit_ground'], phone: ['phone', 'right hand to ear, standing or seated'],
  sneak: ['sneak'], use: ['operate', 'holding challenges'], drive: ['drive', 'hands on the wheel'], kayak: ['own:kayak', 'hands follow the paddle'], umbrella: ['own:umbrella', 'crowd in rain'],
  look: ['lookAt', 'head turns up to 1.1 rad toward the partner'], hunch: ['style:old'], talk: ['talk'], frozen: ['play at t', 'a bystander held mid-stride'],
};

// model -> [category, kit counterpart]. 'own' means built for this game.
const PROPS = {
  memchair: ['hero', 'own'], darkchair: ['hero', 'own'], protochair: ['hero', 'own'], pod: ['hero', 'own'], quantum: ['hero', 'own'], bigbend: ['landmark', 'own'], chrysler: ['landmark', 'own'],
  bridge: ['landmark', 'own'], derrick: ['landmark', 'own'], polar: ['landmark', 'own'], marker: ['landmark', 'own'], hatch: ['hero', 'own'],
  server: ['lab', 'build:#device'], station: ['lab', 'build:#desk'], flat: ['lab', 'build:#device'], scope: ['lab', 'build:#device'], tcart: ['lab', 'build:#storage'], medbox: ['lab', 'build:#container'],
  files: ['office', 'build:#cabinet'], officechair: ['office', 'build:#seat'], desk: ['office', 'build:#desk'], worktable: ['office', 'build:#table'], cam: ['office', 'build:#device'],
  fridge: ['home', 'build:#cabinet'], recliner: ['home', 'build:#seat'], couch: ['home', 'build:#sofa'], bigbed: ['home', 'build:#bed'], fireplace: ['home', 'build:#fixture'],
  floorlamp: ['light', 'build:#lamp_floor'], tablelamp: ['light', 'build:#lamp'], banklamp: ['light', 'build:#lamp'], lamppost: ['street', 'build:#lamp_floor'], bookshelf: ['home', 'build:#shelf'],
  dintable: ['home', 'build:#table'], bartable: ['bar', 'build:#table'], poolchair: ['home', 'build:#seat'], umbrella: ['street', 'build:#fixture'], hoop: ['street', 'build:#fixture'],
  brolly: ['hand', 'build:#tool'], phone: ['hand', 'build:#device'], mug: ['hand', 'build:#vessel'], bottle: ['hand', 'build:#vessel'], tumbler: ['hand', 'build:#vessel'], paddle: ['hand', 'own'],
  specs: ['worn', 'attire:glasses_rect'], cap: ['worn', 'attire:hat_cap'],
  sedan: ['vehicle', 'beasts:car_sedan'], taxi: ['vehicle', 'beasts:car_sedan'], cruiser: ['vehicle', 'beasts:car_sedan'], jeep: ['vehicle', 'beasts:truck'], suv: ['vehicle', 'beasts:truck'],
  truck: ['vehicle', 'beasts:truck'], van: ['vehicle', 'beasts:truck'], firetruck: ['vehicle', 'beasts:truck'], heli: ['vehicle', 'own'], rotor: ['vehicle', 'own'], kayak: ['vehicle', 'own'], bike: ['vehicle', 'own'],
  gull: ['creature', 'beasts:raven'], butterfly: ['creature', 'own'], shark: ['creature', 'own'], penguin: ['creature', 'own'], sheep: ['creature', 'beasts:cattle'],
  saguaro: ['nature', 'nature:saguaro'], cactus: ['nature', 'nature:prickly_pear'], pine: ['nature', 'nature:spruce'], broadleaf: ['nature', 'nature:oak'],
  rock: ['nature', 'nature:boulder'], rock2: ['nature', 'nature:rock_slab'], drock: ['nature', 'nature:boulder'], drift: ['nature', 'nature:log'], fern: ['nature', 'nature:fern'], shrub: ['nature', 'nature:bush'],
  signal: ['street', 'build:#fixture'], cone: ['street', 'build:#fixture'], watertower: ['street', 'own'], mailbox: ['street', 'build:#fixture'], buoyf: ['street', 'build:#fixture'],
};
const FITTINGS = {
  table: 'build:#table', rtable: 'build:#table', desk: 'build:#desk', chair: 'build:#seat', stool: 'build:#seat', counter: 'build:#counter', sofa: 'build:#sofa', shelf: 'build:#shelf',
  kitchen: 'build:#counter', rug: 'build:#rug', tree: 'nature:maple', house: 'build:arch.building', front: 'build:arch.building', tower: 'build:arch.skyline',
};

const COMMANDS = {
  shift: ['history changes: ripple, warp, ghosting, glitch, desaturation, flash, shake', 'pass:shift'], deja: ['déjà vu: ghosting, warp, ripple', 'pass:ghost'],
  flash: ['white flash', 'post:flash'], shake: ['camera shake', 'camera'], freeze: ['world stops and drains of colour', 'post:desaturate + timeScale 0'],
  color: ['colour returns with a warm flash', 'post:flash'], dim: ['exposure halves', 'post:exposure'], dark: ['exposure drops to a quarter', 'post:exposure'],
  fog: ['fog thickens sixfold', 'env.fogDensity'], warp: ['sustained wobble', 'pass:warp'], fade: ['slow fade to black', 'post:fade'], holo: ['reveals the hologram over the chair', 'fx:digital_build'],
  echo: ['crosses into the other timeline', 'pass:echo'], look: ['camera tilts up to the landmark', 'camera'],
  'sfx:carby': ['a car passes', 'beasts:car_sedan'], 'sfx:thunder': ['lightning flash', 'fx:lightning'], 'sfx:boom': ['shake', 'camera'], 'sfx:crash': ['shake', 'camera'], 'sfx:rumble': ['shake', 'camera'], 'sfx:pound': ['small shake', 'camera'],
};
const POST = {
  fade: 'post:fade', flash: 'post:flash', flashC: 'post:flashColor', night: 'pass:echo', ripple: 'pass:ripple', ghost: 'pass:ghost', glitch: 'pass:glitch', warp: 'pass:warp',
  desat: 'post:desaturate', hurt: 'post:damage', expo: 'post:exposure', vig: 'post:vignette', tintC: 'post:tint', tintK: 'post:tintAmount', speed: 'pass:speed', dof: 'setFocus.strength', focus: 'setFocus.distance', noAO: 'look.ao',
};
const PRIMS = {
  glow: ['glow', 'markers, pickups, sparks, flames'], beam: ['energy_beam', 'marker columns, memory links'], ring: ['telegraph:ring', 'markers, pickups'], disc: ['telegraph:circle', 'flashlight pool'],
  shadow: ['own:blob', 'contact shadow under people'], puff: ['smoke', 'unused'], emit: ['emit', 'flames'], burst: ['energy_burst', 'clues, pickups, fragments, impacts, wake'], smoke: ['smoke_puff', 'fire smoke, steam, impacts'],
  wave: ['energy_ring', 'clue found, fragment linked'], flash: ['flash', 'unused'], tracer: ['tracer', 'unused'],
};
const PLACED = { fire: 'fire', steam: 'steam', halo: 'glow', shaft: 'light_shaft', brain: 'own:brain', ribbon: 'own:ribbon', 'weather:rain': 'weather:rain', 'weather:snow': 'weather:snow', 'weather:motes': 'weather:motes', 'weather:embers': 'weather:ember_storm', 'weather:ash': 'weather:ash' };
const GAMEPLAY = {
  marker: ['objective marker: rings, orb and column', 'fx:marker'], 'marker.echo': ['blue marker in the other timeline', 'fx:marker'], 'marker.see': ['small pale marker for optional details', 'fx:marker'],
  cone: ['guard sight cone, amber or red', 'fx:telegraph cone'], torch: ['carried flashlight', 'light:spot'], pickup: ['orb on a journey', 'fx:glow'], boost: ['radial blur', 'pass:speed'],
  hit: ['sparks and smoke on impact', 'fx:sparks'], siren: ['alternating red and blue', 'light:flicker'], doom: ['distant glow on the horizon', 'fx:glow'], cloud: ['cloud bank in the flight', 'fx:fog_bank'],
  fragment: ['memory fragment', 'hologram'], shard: ['false fragment, red octahedron', 'hologram'], link: ['chain between fragments', 'fx:energy_beam'], dendrites: ['web under the memory field', 'own'],
  peer: ['translucent figure of another player', 'cast:hologram'], screen: ['recorded face on a TV', 'own:portrait'], alarm: ['red pulse', 'post:tint'], right: ['warm pulse', 'post:tint'],
  wrong: ['red edges, ghosting, shake', 'post:damage'], rewind: ['flash after being caught', 'post:flash'], passenger: ['drained colour until control returns', 'post:desaturate'], layer: ['geometry swapped between timelines', 'set.show(tag)'],
};
const SKIES = { day: 'partly_cloudy', autumn: 'clear', overcast: 'overcast', storm: 'storm', dawn: 'dawn', dusk: 'golden', morning: 'clear', mist: 'hazy', night: 'moonlit', city: 'night', snow: 'night', doom: 'smog', ash: 'ash', aurora: 'arctic', mind: 'nebula' };

const table = (src, name) => { const body = new RegExp(`^${name} = \\{([\\s\\S]*?)\\n\\}`, 'm').exec(src)[1]; return Object.fromEntries([...body.matchAll(/'(\w+)': \(?'(\w+)'/g)].map(m => [m[1], m[2]])); };
const tally = (m, k, sec, where, n = 1) => { const t = m[k] ||= { n: 0, sec: 0, in: new Set() }; t.n += n; t.sec += sec; t.in.add(where); return t; };
const use = t => (t ? { count: t.n, sec: r2(t.sec), in: [...t.in] } : { count: 0, sec: 0, in: [] });
const ranked = o => Object.fromEntries(Object.entries(o).sort((a, b) => (b[1].sec || 0) - (a[1].sec || 0) || (b[1].count || 0) - (a[1].count || 0)));

export async function names() {
  const { materials, pom, models, signs, post, fx, kit } = await gfx();
  const { sets, courses, time } = await exportSets();
  const fetchSrc = fs.readFileSync(path.join(HERE, '../art/fetch.py'), 'utf8'), TEX = table(fetchSrc, 'TEX'), HDRI = table(fetchSrc, 'HDRI'), SCAN = table(fetchSrc, 'MODELS');

  const M = {}, P = {}, F = {}, S = {}, K = {}, E = {}, C = {}, Q = {};
  for (const s of sets) for (const v of Object.values(s.variants)) {
    const sec = v.time.sec, { R } = await record(s.id, v.variant);
    for (const [m, a] of Object.entries(v.coverage)) { const t = tally(M, m, sec, s.id); t.area = (t.area || 0) + a; }
    const seen = {}; for (const p of R.props) seen[p.id] = (seen[p.id] || 0) + 1;
    for (const [p, n] of Object.entries(seen)) tally(P, p, sec, s.id, n);
    const fseen = {}; for (const f of v.fx) fseen[f.name] = (fseen[f.name] || 0) + 1;
    for (const [f, n] of Object.entries(fseen)) tally(F, f, sec, s.id, n);
    const sseen = {}; for (const g of v.signs) sseen[g.kind] = (sseen[g.kind] || 0) + 1;
    for (const [g, n] of Object.entries(sseen)) tally(S, g, sec, s.id, n);
    if (v.sky) tally(K, v.sky.old.name, sec, s.id);
    if (v.old.env) tally(E, v.old.env, sec, s.id);
    for (const e of v.crowd.extras) tally(Q, e.pose || e.clip || 'idle', sec, s.id);
    if (v.flags.umbrellas) tally(P, 'brolly', sec, s.id, v.crowd.count);
  }
  for (const c of courses) {
    if (c.kind !== 'course') continue;
    for (const p of new Set([...c.obstacles, ...(c.vehicle ? [c.vehicle] : []), ...(c.vehicle === 'heli' ? ['rotor'] : c.vehicle === 'kayak' ? ['paddle'] : [])])) tally(P, p, c.time.sec, 'course:' + c.theme);
    for (const m of [c.road, c.ground]) if (m) tally(M, m[0], c.time.sec, 'course:' + c.theme);
    if (c.sky) tally(K, c.sky, c.time.sec, 'course:' + c.theme);
  }
  tally(P, 'phone', time.poses.phone?.est || 0, 'hand');
  for (const [look, c] of Object.entries(CAST)) for (const w of c.wear || []) tally(P, w, time.looks[look]?.est || 0, 'worn:' + look);

  const poseUse = {};
  for (const ch of await chapters()) for (const sc of ch.scenes) {
    const at = `${ch.n}.${sc.id}`;
    for (const c of [sc.play, ...sc.cast]) if (c.pose) tally(poseUse, c.pose, 0, at);
    for (const st of sc.steps) for (const b of [...walk(st.body), ...walk(st.pre), ...(st.spots || []).flatMap(s => [...walk(s.body)])]) {
      if (!b.c) continue;
      if (b.c === 'pose') tally(poseUse, b.a[1], 0, at);
      const key = b.c === 'sfx' ? 'sfx:' + b.a[0] : b.c; if (COMMANDS[key]) tally(C, key, 0, at);
    }
  }

  const mats = {};
  for (const [k, d] of Object.entries(materials.MATS)) mats[k] = { kit: SURFACES[k], ...(d.tex ? { source: 'polyhaven:' + TEX[d.tex], sizeM: d.size, tintable: !!d.n, rough: d.r, metal: d.m, normal: d.k, depthM: pom.RELIEF[d.tex], mode: d.mode || undefined } : { about: SPECIAL[k] }), areaM2: Math.round(M[k]?.area || 0), ...use(M[k]) };
  for (const k of ['hero', 'prop', 'propCut', 'sign', 'add', 'cut']) mats[k] = { about: SPECIAL[k], areaM2: Math.round(M[k]?.area || 0), ...use(M[k]) };

  const anim = packMeta('anim.bin'), src = read('js/gfx/actors.js');
  const clips = {}; for (const [k, c] of Object.entries(anim.clips)) clips[k] = { dur: r2(c.d), loop: !!c.l, speed: c.v ? r2(c.v) : undefined, used: !!CLIPS[k] && new RegExp(`'${k}'|C\\.${k}\\b`).test(src + read('js/gfx/sets3.js')), kit: CLIPS[k] };
  const oldPoses = Object.fromEntries([...src.match(/const POSES = \{([\s\S]*?)\n\};/)[1].matchAll(/(\w+): \{ clip: '(\w+)'(?:, t: ([\d.]+))?/g)].map(m => [m[1], { clip: m[2], t: m[3] ? +m[3] : undefined }]));
  const poses = {};
  for (const k of ['idle', ...Object.keys(oldPoses)]) poses[k] = { ...oldPoses[k], kit: POSES[k]?.[0], note: POSES[k]?.[1], sec: k === 'float' ? time.sets.void.est : time.poses[k === 'idle' ? 'stand' : k]?.est || 0, count: poseUse[k]?.n || 0, crowd: Q[k]?.n || 0, in: [...(poseUse[k]?.in || [])] };

  const props = {};
  for (const [k, m] of Object.entries(models.MODELS)) {
    const hero = m.parts[0].key === 'hero', [cat, to] = PROPS[k] || ['scanned', 'build:polyhaven:' + SCAN[k]];
    props[k] = { cat, kit: to, source: hero ? 'own' : 'polyhaven:' + SCAN[k], size: m.size.map(r2), tris: m.parts.reduce((n, p) => n + p.idx.length / 3, 0), sockets: Object.keys(m.marks || {}).length ? m.marks : undefined, ...use(P[k]) };
  }
  const fittings = Object.fromEntries(Object.entries(FITTINGS).map(([k, to]) => [k, { kit: to, ...use(P['kit:' + k]) }]));

  const setSrc = ['kit', 'sets1', 'sets2', 'sets3', 'course'].map(f => read(`js/gfx/${f}.js`)).join('\n');
  const gfxSrc = read('js/gfx/view.js') + read('js/gfx/course.js');
  const prims = Object.fromEntries(Object.getOwnPropertyNames(fx.Fx.prototype).filter(k => Object.hasOwn(PRIMS, k)).map(k => [k, { kit: PRIMS[k][0], about: PRIMS[k][1], calls: (gfxSrc.match(new RegExp(`fx\\.${k}\\(`, 'g')) || []).length }]));
  const decals = [.../const D = \{([^}]*)\}/.exec(read('js/gfx/dress.js'))[1].matchAll(/(\w+):/g)].map(m => m[1]);

  return {
    note: 'Generated by tests/recursion/v2/names.mjs. sec: estimated seconds on screen of the places that contain it. `kit` is a first mapping; own:* is built for this game, pass:* is a custom full-screen pass.',
    materials: ranked(mats), decals,
    rig: { bones: anim.bones, note: 'Identical to the first 26 bones of the kit rig.' },
    clips, poses: ranked(poses), states: Object.fromEntries(Object.entries(STATES).map(([k, [to, note]]) => [k, { kit: to, note }])),
    moods: MOOD_MAP,
    props: ranked(props), fittings: ranked(fittings), cards: Object.keys(models.CARDS),
    kitCalls: Object.getOwnPropertyNames(kit.Kit.prototype).filter(k => k !== 'constructor'),
    signs: ranked(Object.fromEntries(Object.getOwnPropertyNames(signs.Atlas.prototype).filter(k => !['constructor', 'cell', 'dispose', 'fit'].includes(k)).map(k => [k, { drawn: (setSrc.match(new RegExp(`atlas\\.${k}\\(`, 'g')) || []).length, ...use(S[k]) }]))),
    effects: {
      commands: Object.fromEntries(Object.entries(COMMANDS).map(([k, [about, to]]) => [k, { about, kit: to, count: C[k]?.n || 0, in: [...(C[k]?.in || [])] }])),
      post: POST, grade: post.GRADE, primitives: prims,
      placed: ranked(Object.fromEntries(Object.entries(PLACED).map(([k, to]) => [k, { kit: to, ...use(F[k]) }]))),
      gameplay: Object.fromEntries(Object.entries(GAMEPLAY).map(([k, [about, to]]) => [k, { about, kit: to }])),
    },
    skies: ranked(Object.fromEntries(Object.entries(SKIES).map(([k, to]) => [k, { kit: to, ...use(K[k]) }]))),
    environments: ranked(Object.fromEntries(Object.entries(HDRI).map(([k, h]) => [k, { source: 'polyhaven:' + h, ...use(E[k]) }]))),
  };
}

if (isMain(import.meta.url)) write('names.json', await names());
