// Lists the names the current renderer answers to: materials, decals, signs,
// moods, clips, poses, props, scenery and effects, each with how much it is
// used and the nearest thing in the shared kit.
//   node tests/snow-crash/v2/names.mjs [--out dir]
// Needs inventory/screentime.json and inventory/sets/.
//
// `seconds` is the screen time of the scenes that use a name. `kit` is the
// nearest kit name; `gap` says what that name lacks or that nothing fits.
import fs from 'node:fs';
import path from 'node:path';
import { game, src, args, write, packMeta, HERE, OUT, r2, r3 } from './common.mjs';
import { world, watch } from './world.mjs';
import { kindOf } from './screentime.mjs';

const art = f => fs.readFileSync(path.join(HERE, '../art', f), 'utf8');
const read = f => JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8'));

// ---------------------------------------------------------------- nearest kit names
// name: [kit id, overrides, gap]
const SURFACE = {
  asphalt: ['asphalt'], concrete: ['concrete_wall'], floor: ['concrete_floor'], paving: ['paving_concrete'], stucco: ['plaster_rough'], brick: ['brick_red'],
  block: ['concrete_block'], corrugated: ['metal_corrugated'], container: ['metal_container'], rust: ['metal_rusted'], plate: ['metal_diamond'],
  steel: ['metal_painted', { metal: 0.6 }, 'painted ship steel with welded seams'], shutter: ['metal_corrugated', { rotate: 1.5708 }, 'roll-up shutter'],
  grass: ['grass'], dirt: ['soil_dry'], sand: ['sand'], rock: ['rock_grey'], forest: ['forest_floor'], bark: ['bark_oak'],
  planks: ['planks_weathered'], wood: ['planks_floor'], walnut: ['wood_walnut'], siding: ['wood_siding', null, 'vinyl siding'], roof: ['roof_shingle'],
  tiles: ['roof_clay'], tatami: ['tatami'], tile: ['tile_white'], marble: ['marble_floor'], carpet: ['carpet_office'], ceiling: ['ceiling_office'],
  fabric: ['fabric_linen'], mud: ['mud_cracked'], panel: ['wood_panels'], hangar: ['concrete_polished', { rough: 0.45 }, 'sealed hangar floor'],
  matte: ['plaster_white', { normal: 0.3 }], satin: ['plastic', { rough: 0.45 }], metal: ['metal_brushed'], gloss: ['plastic', { rough: 0.18 }, 'clearcoat paint'],
  chrome: ['metal_chrome'], glass: ['glass_tinted'], mirror: ['marble_black', { rough: 0.08, age: 0 }, 'mirror-black floor that takes the planar reflection'],
  glow: ['emit_strip', null, 'emission from vertex colour'],
  fac0: ['window_home', null, 'one material for a whole facade with recessed lit windows'], fac1: ['window_office', null, 'one material for a whole facade with recessed lit windows'],
  fac2: ['window_office', null, 'one material for a whole facade with recessed lit windows'], fac3: ['window_office', null, 'animated neon facade'],
  sign: ['emit_panel', null, 'sign atlas with its own artwork'], signA: ['emit_screen', null, 'animated sign atlas'],
  leaf: ['nature:foliage'], city: [null, null, 'night city ground seen from the air'],
};
const CUSTOM = {
  glow: 'vertex-coloured light source; the number given as material is its gain',
  fac0: 'procedural facade, punched windows 3.2 x 3.6 m', fac1: 'procedural facade, curtain wall 1.8 x 3.8 m', fac2: 'procedural facade, ribbon windows 4 x 3.2 m',
  fac3: 'procedural Metaverse facade with pulsing neon windows', sign: 'canvas-drawn sign atlas', signA: 'animated sign atlas', leaf: 'canvas-drawn foliage cards',
  city: 'procedural street grid of a city at night, seen from the air',
};
const DECAL = { oil: 'stain', crack: 'crack', stain: 'stain', scorch: 'scorch', manhole: 'road', patch: 'road', skid: 'road', litter: 'grime', leaves: 'grime',
  leak: 'leak', rustleak: 'leak', poster1: 'poster', poster2: 'poster', tag: 'sign', hazard: 'marking', arrow: 'marking' };
const MOOD = { night: ['night', 'orange light pollution on the horizon and under clouds'], dusk: ['dusk'], day: ['hazy'], golden: ['golden'], dawn: ['dawn'], overcast: ['overcast'],
  gloom: ['overcast', 'gloomy twilight'], seanight: ['moonlit'], meta: ['space', 'black starfield while a key light still lights the scene'], void: ['space', 'black starfield while a key light still lights the scene'],
  club: [null], warm: [null], cold: [null], dim: [null], bright: [null], dog: ['overcast', 'monochrome grade'] };

const CLIP = {
  walk: 'walk', jog: 'jog', run: 'run', walkF: 'walk_f', jogF: 'jog_f', runF: 'run_f', sprint: 'sprint', sneak: 'sneak', shamble: 'zombie_walk',
  idle: 'idle', idle2: 'idle_2', idleF: 'idle_f', talk: 'talk', talk2: 'talk_2', talkF: 'talk_f', listen: 'listen', angry: 'idle_angry', nervous: 'idle_nervous',
  cheer: 'cheer', shrug: 'shrug', wave: 'wave', guard: ['sword_idle', 'two-handed katana guard'], crouch: 'crouch', dance: 'dance', drive: 'drive', fall: 'jump_air',
  aim: 'pistol_aim', armed: 'pistol_idle', sit: 'sit', sitTalk: 'sit_talk', cast: 'magic_idle', push: 'push_walk', kneel: 'fix_kneel', crossed: 'idle_arms_folded',
  no: 'shake', phone: 'phone', dazed: 'zombie_idle', slide: 'slide', rail: 'lean_rail', death: 'die_back', hit: 'hit_front', hit2: 'hit_head', interact: 'interact',
  land: 'jump_land', jump: 'jump_start', pickup: 'pickup', shoot: 'pistol_fire', roll: 'roll', zap: 'magic_cast', knock: 'knockdown', stagger: 'stagger',
  block: 'sword_block', yes: 'nod', getup: 'get_up', drink: 'drink',
  cutA: ['sword_attack', 'linked katana chain, contact at 80-100 ms'], cutB: ['sword_attack_2', 'linked katana chain, contact at 80-100 ms'],
  cutC: ['sword_combo', 'third cut of the chain'], cutD: ['sword_heavy', 'overhead finisher'], dash: 'sword_thrust', jab: 'fist_jab', cross: 'fist_cross',
  hook: 'fist_heavy', throw: 'throw', claw: ['fist_attack', 'clawing'], chop: 'chop', recA: [null, 'recovery tail of cutA'], recB: [null, 'recovery tail of cutB'], recH: [null, 'recovery tail of hook'],
};
const POSE = {
  skate: { about: 'sideways on a skateboard, travel toward the figure\'s left', params: { crouch: '0..1', lean: '-1..1', air: '0..1', push: '0..1 phase of a push', tow: 'left arm holds the tow line', reel: '0..1', carry: 'right arm holds a pizza box' },
    kit: null, gap: 'skateboard stance, push, carve, jump, tow and reel' },
  ride: { about: 'astride a motorcycle, hands and feet on grips and pegs by IK', params: { fwd: 'forward lean, 0.75 sport bike, 0.15 chopper', lean: '-1..1', swing: '0..1 one-handed sword swing' },
    kit: 'ride', gap: 'motorcycle posture and a swing from the saddle' },
  hang: { about: 'hanging by both hands', params: {}, kit: 'hang' },
  stand: { about: 'a clip held as a pose', params: { clip: 'clip name' }, kit: 'idle' },
};
// Staging poses of js/view/sceneview.js.
const STAGED = {
  sit: { about: 'seated on a chair, bench or raft floor', kit: 'sit', gap: 'seats on the raft floor want sit_ground' },
  drive: { about: 'at the wheel of a car', kit: 'drive' },
  push: { about: 'pushing a crate out of a helicopter', kit: 'push_walk' },
  lie: { about: 'lying on the back, in bed or on the floor (last frame of death)', kit: 'lie' },
};
const STATE = {
  bw: { about: 'grainy black-and-white avatar', kit: null, gap: 'per-figure monochrome with grain' },
  glitch: { about: 'horizontal slices of the body displaced', kit: 'fx:glitch', gap: 'vertex displacement on a figure' },
  ghost: { about: 'translucent body with a blue rim', kit: 'fx:hologram' },
  cloak: { about: 'body flickers out of sight', kit: 'fx:cloak' },
  flash: { about: 'white hit flash that decays', kit: 'cast:flash' },
  warn: { about: 'held coloured glow before an attack', kit: null, gap: 'held tint in any colour' },
  tint: { about: 'colour multiplied over the whole body', kit: 'cast:tint' },
};

// name: [what it is, kit id or query, gap, anim grip]
const PROP = {
  pizza: ['Deliverator car: low black electric car with an orange grille', 'beasts:car_future', 'hero car'],
  sedan: ['saloon car', 'beasts:car_sedan'], cop: ['police car', 'beasts:car_sedan', 'police car with light bar'], taxi: ['taxi', 'beasts:car_sedan', 'taxi'],
  olds: ['1980s land yacht', 'beasts:car_vintage', '1980s American saloon'], van: ['minivan', 'beasts:car_sedan', 'minivan'], pickup: ['pickup truck', 'beasts:truck', 'pickup'],
  ngvan: ['Ng\'s six-wheeled armoured truck', 'beasts:truck', 'hero armoured truck'], suv: ['SUV', 'beasts:car_sedan', 'SUV'], coupe: ['coupe', 'beasts:car_sedan', 'coupe'],
  semi: ['articulated lorry', 'beasts:truck', 'semi with box trailer'], flatbed: ['flatbed lorry', 'beasts:truck', 'flatbed'], bago: ['motorhome', 'beasts:truck', 'motorhome'],
  bike: ['Hiro\'s black faired sport bike on smartwheels', 'beasts:motorbike', 'hero sport bike'], metabike: ['neon Metaverse motorcycle', 'beasts:motorbike', 'hero neon bike'],
  chopper: ['Raven\'s heavy chopper with sidecar', 'beasts:motorbike', 'hero chopper with sidecar'], plank: ['Kourier skateboard on spoked smartwheels', null, 'hero skateboard'],
  rathing: ['Rat Thing: armoured robot quadruped with a long tail', 'beasts:dog', 'hero robot quadruped'],
  katana: ['katana', 'build:#weapon', 'katana', 'sword'], waki: ['wakizashi', 'build:#weapon', 'wakizashi', 'sword'], sheath: ['sheathed katana worn on the back', null, 'sheathed katana', 'sword'],
  rebar: ['length of rebar with a taped grip', 'build:#weapon', 'rebar', 'club'], knife: ['glass knife', 'build:#weapon', 'glass knife', 'dagger'], razor: ['straight razor (the game shows a shortened knife instead)', 'build:#weapon', 'straight razor', 'dagger'],
  spear: ['bamboo spear', 'build:#weapon', null, 'spear'], harpoon: ['glass-headed harpoon', 'build:#weapon', 'harpoon', 'spear'], machete: ['machete', 'build:#weapon', 'machete', 'sword'],
  bat: ['baseball bat', 'build:#weapon', null, 'club'], pistol: ['generic pistol', 'build:#weapon', null, 'pistol'], rifle: ['generic rifle', 'build:#weapon', null, 'rifle'],
  loogie: ['toy-like stun gun', null, 'stun gun', 'pistol'], reason: ['Reason, a bulky fictional rotary gun', null, 'first-person hero prop', 'rifle'],
  pizzabox: ['CosaNostra pizza box', null, 'pizza box', 'box'], case: ['aluminium briefcase', 'build:#bag', null, 'generic'], card: ['glowing hypercard', null, 'hypercard', 'paper'],
  scroll: ['glowing scroll', 'build:#paper', null, 'paper'], tablet: ['cuneiform clay tablet', null, 'hero relic', 'book'], vial: ['small red-capped vial', 'build:#vessel', null, 'bottle'],
  poon: ['magnetic grapple handle', null, 'grapple handle', 'tool'], guitar: ['electric guitar', null, 'electric guitar', 'generic'], computer: ['black wedge computer', 'build:#device', 'wedge computer'],
  chinook: ['tandem-rotor helicopter', null, 'helicopter'], heli: ['utility helicopter', null, 'helicopter'], gunship: ['gunship helicopter', null, 'helicopter'],
  jet: ['business jet', null, 'jet'], airliner: ['airliner', null, 'airliner'],
  yacht: ['motor yacht', 'beasts:ship_small', 'yacht'], kowloon: ['Kowloon, a small cruise ship', 'beasts:ship_large', 'small cruise ship'], zodiac: ['inflatable boat', 'beasts:ship_small', 'inflatable boat'],
  liferaft: ['round life raft', null, 'life raft'], speedboat: ['speedboat', 'beasts:ship_small', 'speedboat'], kayak: ['kayak', 'beasts:ship_small', 'kayak'], trawler: ['trawler', 'beasts:ship_small', 'trawler'],
  sampan: ['sampan', 'beasts:ship_small', 'sampan'], junk: ['junk', 'beasts:ship_large', 'junk'], houseboat: ['houseboat', 'beasts:ship_small', 'houseboat'], shanty: ['shanty on a raft', null, 'shanty raft'],
  sub: ['submarine', 'beasts:ship_large', 'submarine'], carrier: ['aircraft carrier', 'beasts:ship_large', 'aircraft carrier'], freighter: ['freighter', 'beasts:ship_large'], tanker: ['tanker', 'beasts:ship_large', 'tanker'],
  turret: ['deck gun turret', null, 'turret'],
  barrier: ['concrete barrier', 'build:#fixture'], cone: ['traffic cone', 'build:#fixture'], barrel: ['oil drum', 'build:#container'], crate: ['wooden crate', 'build:crate_*'],
  dumpster: ['dumpster', 'build:#container'], hydrant: ['fire hydrant', 'build:#fixture'], lamp: ['street light', 'build:#lamp'], container: ['shipping container', 'build:#container'],
  hutch: ['Rat Thing kennel', null, 'robot kennel'], desk: ['office desk with CRT', 'build:#desk'], chair: ['plain chair', 'build:#seat'], table: ['wooden table', 'build:#table'],
  rtable: ['floating round table with a neon rim', null, 'floating table'], stool: ['bar stool', 'build:#seat'], sofa: ['sofa', 'build:#sofa'], bed: ['hospital bed', 'build:#bed'],
  tent: ['tent', 'build:#fixture', 'tent'], sandbags: ['sandbag wall', 'build:#fixture'], terminal: ['public Metaverse terminal', 'build:#device', 'terminal booth'],
  amp: ['guitar amplifier stack', 'build:#device', 'amplifier'], dummy: ['training dummy', 'build:#fixture'], egg: ['glowing blue egg', null, 'glowing egg'],
  drone: ['small drone', 'beasts:drone'], monorail: ['Metaverse monorail car', null, 'monorail car'],
};
const PIECE = {
  tree: ['broadleaf tree', 'nature:oak'], pine: ['conifer', 'nature:fir'], palm: ['palm', 'nature:palm', 'tall thin Los Angeles fan palm'], bush: ['bush', 'nature:bush'], tuft: ['grass tuft', 'nature:grass_tuft'],
  cactus: ['saguaro', 'nature:saguaro'], rock: ['boulder', 'nature:boulder'], shop: ['franchise shopfront', 'build:arch.building', 'roadside franchise generator'],
  pole: ['pole sign', null, 'pole sign'], billboard: ['billboard', null, 'billboard'], tower: ['office tower', 'build:arch.building'], house: ['suburban house or colonial mansion', 'build:arch.building'],
  warehouse: ['warehouse', 'build:arch.building'], fence: ['fence', 'build:#fixture'], streetlight: ['street light', 'build:#lamp'], gate: ['guard gate of a burbclave', null, 'guard gate'],
  metaTower: ['impossible neon tower', 'build:arch.skyline', 'Metaverse towers'], blackSun: ['the Black Sun, a squat black truncated pyramid', null, 'hero landmark'],
  room: ['box room', 'build:arch.room'], lampPanel: ['ceiling light panel', 'build:#lamp_ceiling'], shelf: ['bookshelf', 'build:#shelf'], crateS: ['crate', 'build:crate_*'],
  containerS: ['shipping container', 'build:#container'], tableS: ['table', 'build:#table'], counter: ['bar counter', 'build:#counter'], bottles: ['row of bottles', 'build:#vessel'],
};
const OBSTACLE = {
  rock: 'nature:boulder', log: 'nature:log', cactus: 'nature:saguaro', hedge: 'nature:bush', fence: 'build:#fixture', pylon: null, monolith: null, buoy: null, debris: 'build:#debris', ramp: null, wire: null,
};

// name: [call, kind, about, kit, gap]
const EFFECT = {
  sparks: ['sparks(x,y,z,n,col,speed,dir)', 'once', 'bouncing sparks', 'sparks'],
  puff: ['puff(x,y,z,n,{col,size,sp,life,a,up,grow})', 'once', 'smoke or dust', 'fx.puff'],
  pixels: ['pixels(x,y,z,n,col,speed)', 'once', 'burst of square glowing pixels', 'energy_burst', 'square pixel burst'],
  ring: ['ring(x,y,z,r,col,life)', 'once', 'expanding ring facing the camera', 'energy_ring'],
  explode: ['explode(x,y,z,s)', 'once', 'fireball, smoke, sparks and light', 'explosion'],
  splash: ['splash(x,y,z,s)', 'once', 'plume of water', 'splash'],
  fire: ['fire(x,y,z,s,dt)', 'frame', 'flames and smoke', 'fire'],
  light: ['light(x,y,z,col,r,power,life)', 'once', 'fading point light', 'fx.flash'],
  emit: ['emit({x,y,z,vx,vy,vz,life,size,grow,col,gain,a,drag,grav,kind,add,stretch,floor,fadeIn,spin})', 'once', 'one particle: wakes, exhaust, embers, chips, impact flashes', 'fx.emit'],
  'sprite.glow': ['sprite(x,y,z,size,col,gain,0,a)', 'frame', 'soft glow', 'glow', 'one-frame sprite'],
  'sprite.smoke': ['sprite(x,y,z,size,col,gain,1,a)', 'frame', 'smoke puff', 'smoke_puff', 'one-frame sprite'],
  'sprite.ring': ['sprite(x,y,z,size,col,gain,2,a)', 'frame', 'ring facing the camera', 'marker', 'one-frame ring'],
  'sprite.square': ['sprite(x,y,z,size,col,gain,3,a)', 'frame', 'square', 'marker', 'one-frame square'],
  'decal.circle': ['decal(x,y,z,r,col,{fill,a,kind:0})', 'frame', 'circle on the ground that fills', 'telegraph:circle'],
  'decal.lane': ['decal(x,y,z,r,col,{fill,a,kind:1,len,rot})', 'frame', 'lane with chevrons that fills', 'telegraph:rect'],
  'decal.pool': ['decal(x,y,z,r,col,{a,kind:2})', 'frame', 'soft pool of light', 'glow'],
  'decal.cone': ['decal(x,y,z,r,col,{a,kind:3,len,rot})', 'frame', 'headlight pool or guard\'s view cone', 'telegraph:cone'],
  'beam.hard': ['beam(ax,ay,az,bx,by,bz,w,col,gain,0)', 'frame', 'tow cable, tracer, aiming laser', 'laser', 'tow cable'],
  'beam.soft': ['beam(ax,ay,az,bx,by,bz,w,col,gain,1)', 'frame', 'soft shaft', 'energy_beam'],
  'beam.cone': ['beam(ax,ay,az,bx,by,bz,w,col,gain,2)', 'frame', 'shaft fading along its length: stage lights, beacons', 'light_shaft'],
  trail: ['trail(col).track(a,b,centre,dt,on)', 'kept', 'ribbon behind a blade, sampled up to 12 times a frame', 'sword_trail', 'several samples per frame'],
  'screen.blur': ['R.fx.blur', 'screen', 'radial speed blur', 'render:motionBlur'],
  'screen.hurt': ['R.fx.hurt', 'screen', 'red damage vignette', 'screen:vignette'],
  'screen.flash': ['R.fx.flash', 'screen', 'white flash', 'screen:flash'],
  'screen.fade': ['R.fx.fade', 'screen', 'fade from black', 'render:fade'],
  'screen.glitch': ['R.fx.glitch', 'screen', 'tearing with colour split', 'screen:glitch'],
  'screen.snow': ['R.fx.snow', 'screen', 'full-frame television static', null, 'television static'],
  'screen.mono': ['R.fx.mono, mood.mono', 'screen', 'monochrome', 'screen:desaturate'],
  'screen.thermal': ['R.fx.thermal', 'screen', 'thermal palette', null, 'thermal palette'],
  'screen.warp': ['R.fx.warp', 'screen', 'lens warp', null, 'lens warp'],
};
const SPRITE = ['glow', 'smoke', 'ring', 'square'], MARK = ['circle', 'lane', 'pool', 'cone'];

// ---------------------------------------------------------------- what the playthrough touches
let now = null; // per scene: group -> Set of names
const touch = (group, name) => { if (now && name) (now[group] ||= new Set()).add(name); };
watch('js/gfx/models.js', ['model'], (_, [n]) => touch('live', n));
watch('js/world/cast.js', ['wield', 'arm'], (fn, [a, w]) => r => { if (fn === 'wield') touch('held', w); else if (a.back) touch('held', 'sheath'); });

watch('js/gfx/scenery.js', Object.keys(PIECE), n => touch('piece', n));

const W = await world('high');
const { R, V } = W;
const C = await game('core/campaign.js');
const { Actor, POSES } = await game('js/gfx/actors.js');
const { Fx } = await game('js/gfx/fx.js');
const { Trail } = await game('js/gfx/trail.js');
const { Decals, DECALS } = await game('js/gfx/decals.js');
const { SURF, RELIEF, PLAIN } = await game('js/gfx/mats.js');
const { GROUPS } = await game('js/gfx/models.js');
const { SIGNS, STRIP, META } = await game('js/gfx/signs.js');
const { MOODS, SKIES } = await game('js/gfx/sky.js');
const scenery = await game('js/gfx/scenery.js');
const { Bot } = await game('core/bot.js');
const { SIZE } = await game('core/track.js');

const hook = (proto, name, fn) => { const f = proto[name]; proto[name] = function (...a) { fn.call(this, ...a); return f.apply(this, a); }; };
let inside = 0;
const outer = (name, key) => {
  const f = Fx.prototype[name];
  Fx.prototype[name] = function (...a) { if (!inside) touch('fx', key ? key(...a) : name); inside++; try { return f.apply(this, a); } finally { inside--; } };
};
for (const n of ['sparks', 'puff', 'pixels', 'ring', 'explode', 'splash', 'fire', 'light', 'emit']) outer(n);
outer('sprite', (x, y, z, s, c, g, k = 0) => 'sprite.' + SPRITE[k]);
outer('decal', (x, y, z, r, c, o = {}) => 'decal.' + MARK[o.kind || 0]);
outer('beam', (...a) => 'beam.' + ((a[9] ?? 1) > 1.5 ? 'cone' : (a[9] ?? 1) > 0.5 ? 'soft' : 'hard'));
hook(Trail.prototype, 'track', (a, b, c, dt, on) => { if (on) touch('fx', 'trail'); });
hook(Decals.prototype, 'quad', n => touch('decal', n));
hook(Actor.prototype, 'play', (n, o) => { touch('clip', n); if (o?.next) touch('clip', o.next); });
hook(Actor.prototype, 'set', n => touch('clip', n));
hook(Actor.prototype, 'warn', (r = 0, g = 0, b = 0) => { if (r + g + b > 0) touch('state', 'warn'); });
hook(Actor.prototype, 'update', function () {
  if (this.pose) { touch('pose', this.pose); for (const k in this.pa) if (this.pa[k] && k !== 't') touch('param', `${this.pose}.${k}`); }
  else {
    touch('clip', this.base);
    if (Math.abs(this.speed) > 0.5) { const F = this.def.female ? 'F' : ''; touch('clip', this.gait || (Math.abs(this.speed) < 2.2 ? 'walk' : Math.abs(this.speed) < 4.5 ? 'jog' : 'run') + (this.gait ? '' : F)); }
  }
  touch('clip', this.over);
  if (this.o.bw) touch('state', 'bw'); if (this.o.tint) touch('state', 'tint');
  if (this.glitch > 0) touch('state', 'glitch'); if (this.ghost > 0) touch('state', 'ghost');
  if (!this.shown) touch('state', 'cloak'); if (this.flash > 0) touch('state', 'flash');
});

const time = read('screentime.json');
const use = {}; // group -> name -> { seconds, scenes }
const credit = (group, name, sec) => { const u = (use[group] ||= {})[name] ||= { seconds: 0, scenes: 0 }; u.seconds += sec; u.scenes++; };
for (const t of time.beats) {
  now = {};
  const g = C.startBeat(t.ch, t.b, { god: true, speech: 0, auto: true });
  const v = await W.enter(g);
  const kind = kindOf(g);
  if (kind === 'route') {
    touch('driven', g.craft === 'fido' ? 'rathing' : g.craft === 'plank' ? 'plank' : g.model);
    for (const m in v.fleets) touch('fleet', m);
    for (const o of [...g.obs, ...g.cars]) if (o.kind in OBSTACLE) touch('obstacle', o.kind);
    if (g.craft === 'fido') touch('live', 'rathing');
  }
  for (const p of v.people || []) { touch('staged', p.clip); touch('clip', p.idle); touch('clip', p.talk); }
  touch('mood', V.S.mood);
  // Play the scene through, drawing a few frames a second.
  const bot = new Bot(), H = 1 / 30, cap = kind === 'stage' ? Math.min(t.seconds, 40) : 240;
  for (let s = 0, i = 0; s < cap && !g.done; s += H, i++) {
    g.update(H, bot.read(g, H));
    for (const e of g.events.splice(0)) V.handle(e);
    for (const [k, val] of [['glitch', V.glitch], ['snow', V.snow], ['flash', V.flashV], ['hurt', V.hurtV]]) if (val > 0.01) touch('fx', 'screen.' + k);
    if (i % 3 === 0) {
      V.render(H * 3);
      for (const k in R.fx) if (R.fx[k] > 0.01) touch('fx', 'screen.' + k);
    }
  }
  if (R.mood.mono) touch('fx', 'screen.mono');
  for (const group in now) for (const n of now[group]) credit(group, n, t.seconds);
}
now = null;
const used = (group, n) => { const u = use[group]?.[n]; return { seconds: Math.round(u?.seconds || 0), scenes: u?.scenes || 0 }; };

// ---------------------------------------------------------------- what the sets are made of
const area = {}, count = { prop: {}, piece: {}, sign: {} };
const tally = (m, k, n, sec) => { const o = m[k] ||= { n: 0, seconds: 0 }; o.n += n; o.seconds += sec; };
const counts = (list, key) => { const m = {}; for (const x of list) m[x[key]] = (m[x[key]] || 0) + 1; return m; };
const addAll = (L, sec) => {
  for (const [k, a] of Object.entries(L.materials)) tally(area, k, a, sec);
  for (const [k, n] of Object.entries(L.props)) tally(count.prop, k, n, sec);
  for (const [k, n] of Object.entries(L.pieces)) tally(count.piece, k, n, sec);
  for (const [k, n] of Object.entries(L.signs)) tally(count.sign, k, n, sec);
};
for (const row of read('sets/index.json')) {
  const D = read('sets/' + row.file);
  if (D.kind === 'route') for (const r of D.rides) addAll(r, r.seconds);
  else addAll({ materials: D.legacy.materials, props: counts(D.legacy.props, 'prop'), pieces: counts(D.legacy.pieces, 'kind'), signs: counts(D.legacy.signs, 'id') }, D.seconds);
}
const placed = (m, k) => ({ count: m[k]?.n || 0, seconds: Math.round(m[k]?.seconds || 0) });
const byTime = o => Object.fromEntries(Object.entries(o).sort((a, b) => b[1].seconds - a[1].seconds));
const kitOf = (k, gap) => ({ kit: k ?? null, ...(gap ? { gap } : {}) });

// ---------------------------------------------------------------- assemble
const texSrc = Object.fromEntries([...art('textures.py').matchAll(/^\s*'(\w+)': \('(\w+)', (\d+), ([\d.]+), ([\d.]+)\)/gm)].map(m => [m[1], { source: 'polyhaven:' + m[2], px: +m[3], tintable: +m[5] < 1 || +m[4] >= 0.7 }]));
const surfKit = n => { const [kit, over, gap] = SURFACE[n] || []; return { ...kitOf(kit, gap), ...(over ? { overrides: over } : {}) }; };
const cover = n => ({ areaM2: Math.round(area[n]?.n || 0), seconds: Math.round(area[n]?.seconds || 0) });
const materials = byTime({
  ...Object.fromEntries(Object.entries(SURF).map(([n, [tile, rough, metal, macro]]) => [n, { kind: 'textured', tileM: tile, roughScale: rough, metal, macro, depthM: RELIEF[n][0], weather: RELIEF[n][1], wear: RELIEF[n][2], ...(RELIEF[n][3] ? { seamM: RELIEF[n][3] } : {}), ...texSrc[n], ...cover(n), ...surfKit(n) }])),
  ...Object.fromEntries(Object.entries(PLAIN).map(([n, [rough, metal]]) => [n, { kind: 'plain', rough, metal, ...(RELIEF[n][3] ? { seamM: RELIEF[n][3] } : {}), ...cover(n), ...surfKit(n) }])),
  ...Object.fromEntries([...new Set([...Object.keys(CUSTOM), ...Object.keys(area).filter(n => !SURF[n] && !PLAIN[n])])].map(n => [n, { kind: 'custom', about: CUSTOM[n] || 'unknown', ...cover(n), ...surfKit(n) }])),
});

const animSrc = art('anims.py').slice(art('anims.py').indexOf('for n, src, R in'));
const clipSrc = {};
for (const m of animSrc.matchAll(/(?:\(\s*'(\w+)',\s*(?:U\d,\s*)?'(\w+)'|\b(\w+)='(\w+)'|put\('(\w+)',\s*\w+\.clip\('(\w+)')/g)) clipSrc[m[1] || m[3] || m[5]] = m[2] || m[4] || m[6];
const code = ['view/common.js', 'view/duelview.js', 'view/rideview.js', 'view/sceneview.js', 'view/shootview.js', 'view/walkview.js', 'world/cast.js', 'world/sets.js', 'world/routes.js', 'world/dress.js'].map(f => [f.replace(/^.*\/|\.js$/g, ''), src('js/' + f)]);
const named = re => code.filter(([, s]) => re.test(s)).map(([f]) => f);
const A = packMeta('anim.bin');
const clips = byTime(Object.fromEntries(Object.entries(A.clips).map(([n, c]) => {
  const s = clipSrc[n], [kit, gap] = [].concat(CLIP[n] ?? null);
  if (!s) throw new Error('no source for clip ' + n);
  return [n, { dur: r3(c.d), loop: !!c.l, ...(c.hit !== undefined ? { hit: c.hit } : {}), ...(c.v ? { speedMps: r2(c.v * 0.93) } : {}),
    source: (/^[mf]_/.test(s) ? 'rocketbox:' : 'quaternius:') + s, ...used('clip', n), ...kitOf(kit, gap) }];
})));
const poses = Object.fromEntries(Object.keys(POSES).map(n => { const { kit, gap, ...p } = POSE[n]; return [n, { ...p, seen: Object.keys(p.params).filter(k => use.param?.[`${n}.${k}`]), ...used('pose', n), ...kitOf(kit, gap) }]; }));
const staged = Object.fromEntries(Object.entries(STAGED).map(([n, { kit, gap, ...p }]) => [n, { ...p, ...used('staged', n), ...kitOf(kit, gap) }]));
const states = Object.fromEntries(Object.entries(STATE).map(([n, { kit, gap, ...p }]) => [n, { ...p, ...used('state', n), ...kitOf(kit, gap) }]));

const props = {};
for (const group of Object.keys(GROUPS)) {
  const M = packMeta(`models/${group}.bin`).models;
  for (const n of GROUPS[group].split(' ')) {
    const d = M[n], base = n.replace(/_lo$/, ''), col = n === 'rathing' ? 'fido' : base, [about, kit, gap, grip] = PROP[base];
    const st = placed(count.prop, n), live = used('live', n), fleet = used('fleet', n), driven = used('driven', n), held = used('held', n);
    const parts = Object.keys(d.parts).filter(p => p !== 'body');
    props[n] = { group, about: n === base ? about : `${about}, low detail for traffic`, ...(n === base ? {} : { lodOf: base }),
      size: d.hi.map((h, i) => r2(h - d.lo[i])), tris: Object.values(d.parts).reduce((t, p) => t + p.i[1] / 3, 0),
      ...(parts.length ? { parts } : {}), ...(d.marks && Object.keys(d.marks).length ? { sockets: d.marks } : {}), ...(SIZE[col] ? { collision: SIZE[col] } : {}),
      placed: st.count, seconds: Math.max(st.seconds, live.seconds, fleet.seconds),
      ...(driven.scenes ? { drivenSeconds: driven.seconds } : {}), ...(held.scenes ? { heldSeconds: held.seconds } : {}), ...(fleet.scenes ? { trafficSeconds: fleet.seconds } : {}),
      ...(grip ? { grip } : {}), ...kitOf(kit, gap) };
  }
}
const pieces = byTime(Object.fromEntries(Object.keys(scenery).filter(n => typeof scenery[n] === 'function' && n !== 'rockGeo').map(n => {
  const [about, kit, gap] = PIECE[n] || [n, null];
  const p = placed(count.piece, n);
  return [n, { about, namedIn: named(new RegExp(`\\b${n}\\(`)), ...(p.count ? { count: p.count } : {}), seconds: Math.max(p.seconds, used('piece', n).seconds), ...kitOf(kit, gap) }];
})));
const obstacles = byTime(Object.fromEntries(Object.entries(OBSTACLE).map(([n, kit]) => [n, { ...(SIZE[n] ? { collision: SIZE[n] } : {}), ...used('obstacle', n), ...kitOf(kit, kit ? null : 'built in game code') }])));

const effects = Object.fromEntries(Object.entries(EFFECT).map(([n, [call, kind, about, kit, gap]]) => {
  const fn = call.match(/^(\w+)\(/)?.[1], ch = n.startsWith('screen.') && n.slice(7);
  const re = fn ? new RegExp(`fx\\.${fn}\\(`) : new RegExp({ glitch: '(V|S|p)\\.glitch', snow: 'V\\.snow', flash: 'flashV', thermal: 'S\\.thermal', blur: 'fx\\.blur' }[ch] || '$^');
  const always = { hurt: 'view', fade: 'main' }[ch];
  return [n, { call, kind, about, namedIn: always ? [always] : named(re), ...used('fx', n), ...kitOf(kit, gap) }];
}));

const out = {
  about: 'Names used by the current snow-crash renderer. seconds: screen time of scenes using the name, measured in a playthrough that cannot be hurt. kit: nearest shared-kit name; gap: what is missing.',
  conventions: { units: 'metres, +y up, models face +z', heldProps: 'grip at origin, tip along +y, edge toward +z; guns point along +z', surfaces: 'UVs in tiles, vertex colours multiply albedo', collision: '[half width, half length, height, smashes through]',
    rig: { bones: A.bones, parents: A.par, rename: { upper: 'chest2' }, hips: 'absolute position divided by hip height' } },
  materials,
  decals: byTime(Object.fromEntries(Object.entries(DECALS).map(([n, d]) => [n, { rough: d.r, ...used('decal', n), kit: DECAL[n] }]))),
  signs: byTime(Object.fromEntries(Object.entries(SIGNS).map(([n, [text, sub, bg, fg, accent, style]]) => [n, { text, sub, bg, fg, accent, style, ...(STRIP.includes(n) ? { set: 'strip' } : META.includes(n) ? { set: 'metaverse' } : {}), ...placed(count.sign, n) }]))),
  moods: byTime(Object.fromEntries(Object.entries(MOODS).map(([n, M]) => [n, { hdri: SKIES[n][0], indoor: !!M.inside, top: M.top, horizon: M.hor, sun: M.sun, sunK: M.sunK, fog: M.fog, wet: M.wet, exposure: M.exp, ...used('mood', n), ...kitOf(...(MOOD[n] || [null])) }]))),
  clips, poses, staged, states,
  props: byTime(props), pieces, obstacles, effects,
};
const { opt } = args();
write(path.join(opt.out || OUT, 'names.json'), out);
for (const k of ['materials', 'decals', 'signs', 'moods', 'clips', 'poses', 'props', 'pieces', 'obstacles', 'effects']) {
  const e = Object.entries(out[k]);
  console.log(`${k}: ${e.length}, unused: ${e.filter(([, v]) => !v.seconds).map(([n]) => n).join(' ') || '-'}`);
}
