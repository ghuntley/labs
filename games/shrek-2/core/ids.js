// Shared names. Providers implement every id in their list; consumers use these ids
// or additions a provider has documented in its README.

const list = s => s.trim().split(/\s+/);

// ---------------------------------------------------------------- characters
// name, height (m, top of head), build, looks (first is default), rig, owner
// rig: 'biped' | 'quad' | 'custom' (custom figures animate themselves through fig.animate)
const ch = (owner, name, height, build, looks, rig = 'biped', extra = {}) => ({ name, height, build, looks: list(looks), rig, owner, ...extra });
const L = (...a) => ch('cast', ...a), F = (...a) => ch('folk', ...a), B = (...a) => ch('beasts', ...a);

export const CHARACTERS = {
  // leads (owner: cast)
  shrek: L('Shrek', 2.15, 'heavy', 'ogre human human_baggy human_wig hazmat torn', 'biped', { heights: { human: 1.88, human_baggy: 1.88, human_wig: 1.88 }, color: '#7da33a' }),
  fiona: L('Fiona', 2.0, 'f', 'ogre white human ball gown nightgown', 'biped', { heights: { human: 1.68, ball: 1.7 }, color: '#8fae4a' }),
  donkey: L('Donkey', 1.45, 'm', 'donkey stallion', 'quad', { heights: { stallion: 2.05 }, color: '#8a8580' }),
  puss: L('Puss in Boots', 0.72, 'small', 'boots cape noboots', 'biped', { color: '#d9822b' }),
  charming: L('Prince Charming', 1.88, 'm', 'royal armor helmet disguise ball', 'biped', { color: '#b3262e' }),
  godmother: L('Fairy Godmother', 1.6, 'f', 'blue red cloak', 'biped', { color: '#5aa0e0' }),
  harold: L('King Harold', 1.78, 'heavy', 'royal cloak nightshirt armor', 'biped', { color: '#7a2a6a' }),
  lillian: L('Queen Lillian', 1.74, 'f', 'royal nightgown ball', 'biped', { color: '#3f8a7a' }),

  // fairy-tale friends (owner: beasts)
  gingy: B('Gingy', 0.32, 'small', 'cookie', 'biped', { color: '#b06a30' }),
  pinocchio: B('Pinocchio', 0.95, 'small', 'puppet real', 'biped', { color: '#d8b080' }),
  wolf: B('Big Bad Wolf', 1.9, 'm', 'nightgown', 'biped', { color: '#d8a0b0' }),
  pig: B('Little Pig', 1.0, 'small', 'horst dieter heim', 'biped', { color: '#e8a8a0' }),
  mouse: B('Blind Mouse', 0.22, 'small', 'mouse', 'biped', { color: '#a09890' }),
  // palace and city (owner: folk)
  herald: F('Royal Messenger', 1.75, 'm', 'herald announcer trumpeter'),
  guard: F('Guard', 1.9, 'm', 'armor visor captain traffic', 'biped', { color: '#a0a8b0' }),
  cedric: F('Cedric', 1.75, 'm', 'servant'),
  chef: F('Chef', 1.75, 'heavy', 'chef'),
  servant: F('Servant', 1.75, 'm', 'servant'),
  kyle: F('Kyle', 1.85, 'm', 'chauffeur'),
  henchman: F('Henchman', 2.0, 'heavy', 'suit'),
  priscilla: F('Priscilla', 1.65, 'f', 'uniform'),
  reporter: F('Red Carpet Reporter', 1.62, 'f', 'gala'),
  townsman: F('Townsman', 1.78, 'm', 'noble gala commoner musician'),
  townswoman: F('Townswoman', 1.66, 'f', 'noble gala commoner'),
  // country
  villager: F('Villager', 1.78, 'm', 'mob farmer'),
  maiden: F('Maiden', 1.65, 'f', 'jill maiden maiden2'),
  lord: F('Nobleman', 1.65, 'heavy', 'finery undies'),
  heir: F('Young Nobleman', 1.85, 'm', 'finery undies'),
  dwarf: F('Dwarf', 1.15, 'small', 'driver smith miner'),
  redhood: F('Little Red Riding Hood', 1.3, 'small', 'hood', 'biped', { color: '#c02020' }),
  mermaid: B('Mermaid', 1.6, 'f', 'mermaid', 'custom'),
  // the Poison Apple
  doris: F('Doris', 1.85, 'heavy', 'barmaid'),
  cyclops: F('Cyclops', 2.3, 'heavy', 'doorman'),
  hook: F('Captain Hook', 1.8, 'm', 'captain'),
  horseman: F('Headless Horseman', 1.9, 'm', 'horseman'),
  witch: F('Witch', 1.65, 'f', 'witch'),
  pirate: F('Pirate', 1.8, 'm', 'pirate'),
  treant: B('Tree', 2.4, 'heavy', 'tree'),
  // potion factory
  jerome: F('Jerome', 1.25, 'small', 'clerk'),
  elf: F('Elf Worker', 1.2, 'small', 'hazmat worker'),
  // others
  muffinman: F('Muffin Man', 1.8, 'heavy', 'baker'),
  beauty: F('Sleeping Beauty', 1.68, 'f', 'gown'),
  kid: F('Child', 1.25, 'small', 'hansel gretel'),
  tiny: F('Tiny Guest', 0.2, 'small', 'tom thumbelina'),
  // creatures (owner: beasts)
  mongo: B('Mongo', 22, 'heavy', 'mongo foam armless', 'biped', { color: '#a8602a' }),
  frog: B('King Harold', 0.18, 'small', 'king lady', 'custom', { color: '#5a8a30' }),
  horse: B('Horse', 2.0, 'm', 'white brown black armored', 'quad'),
  puppy: B('Puppy', 0.35, 'small', 'puppy', 'quad', { color: '#f0ece4' }),
  dragon: B('Dragon', 9, 'f', 'dragon', 'custom', { color: '#a03a50' }),
  dronkey: B('Dronkey', 0.7, 'small', 'dronkey', 'custom'),
  dove: B('Dove', 0.3, 'small', 'dove crow', 'custom', { color: '#f4f4f4' }),
};

// 'shrek:human' -> { id, look, def, height }
export function who(ref) {
  const [id0, look0] = String(ref).split(':');
  const id = CHARACTERS[id0] ? id0 : 'townsman', def = CHARACTERS[id];
  const look = look0 || def.looks[0];
  return { id, look, def, height: def.heights?.[look] || def.height, known: !!CHARACTERS[id0] && def.looks.includes(look) };
}

// Voices without a body of their own. Any CHARACTERS id can speak too.
export const VOICES = {
  narrator: 'Narrator', mirror: 'Magic Mirror', announcer: 'Announcer', tvhost: 'TV Announcer', furniture: 'Furniture', toy: 'Toy Princess',
  crowd: 'Crowd', man: 'Man', woman: 'Woman', girl: 'Girl', boy: 'Boy', oldman: 'Old Man', oldwoman: 'Old Woman',
  youngfiona: 'Young Fiona', pig2: 'Little Pig', maiden2: 'Maiden', guard2: 'Guard',
};
export const speakerName = id => CHARACTERS[id]?.name ?? VOICES[id] ?? id;
export const canSpeak = id => !!(CHARACTERS[id] || VOICES[id]);

export const FACES = list('neutral smile grin laugh smirk angry rage fear pain surprise shock sad grief cry disgust focus awe love sly bored confused pleading sleep effort kiss');
// Per-figure effects, fig.effect(name, 0..1).
// glow, sparkle, morph (shimmer mid-transformation), dissolve, bubbles (breaking up into bubbles),
// wet, mud, soot, flour, flash (hit), ghost, frost, gold, shadow (body in darkness, eyes lit),
// nose (Pinocchio's nose length), bigeyes (Puss pleading), dizzy.
export const BODY_FX = list('glow sparkle morph dissolve bubbles wet mud soot flour flash ghost frost gold shadow nose bigeyes dizzy');

// ---------------------------------------------------------------- moves (owner: anim)
// name:seconds[:contact,contact]. The same names drive every rig; quadrupeds and
// custom rigs play their nearest equivalent.
export const MOVES = {};
function moves(kind, s) {
  for (const e of list(s)) {
    const [n, d, h] = e.split(':');
    MOVES[n] = { dur: +d, loop: kind === 'loop', hold: kind === 'hold', upper: kind === 'upper', hits: h ? h.split(',').map(Number) : [] };
  }
}
moves('loop', `idle:4 idle_nervous:3 idle_proud:4 idle_sad:4 idle_bored:5 walk:1.05 jog:0.75 run:0.62 sprint:0.55 sneak:1.3 tiptoe:1.2 strut:1.1 skip:0.8 limp:1.4
  crouch:3 crouch_walk:1.1 fall:1 fly:1.5 hover:2.5 swim:1.4 tread:1.6 hang:2 climb:1.2 shimmy:1.2 balance:1.5 swing:1.4 zipline:1.2
  talk:4 talk_calm:4 talk_excited:3 talk_angry:3 talk_explain:4 listen:4 arms_crossed:4 hands_hips:4
  sit:4 sit_table:4 sit_talk:4 sit_slump:4 sit_eat:3 sit_drive:3 sit_floor:4 sit_throne:4 ride:2 ride_gallop:0.6 ride_shoulder:3
  lie:4 lie_front:4 sleep:4 kneel:3 cower:2 beg:2 cry:3 lean:4 read:4 think:4
  dance:1.6 dance_slow:3 dance_ball:2 dance_party:1.2 sing:3 play_piano:2 play_trumpet:2 play_drum:1.5 clap:1.2 cheer_loop:1.5
  shackled:3 struggle:1.2 trapped:2 panic:1 writhe:1.5 dizzy:2 knocked_out:3
  carry:2 carry_person:2 carried:2 push:1.5 pull:1.5 tug:1.2 stir:2 sweep_floor:2 work:2 search:3 hold_hands:3 bang_door:1
  fight_idle:1.6 fence_idle:1.6 guard:1.5 bow_aim:2 crossbow_aim:2`);
moves('upper', `nod:0.8 shake_head:1 shrug:1.2 point:1.2 wave:1.4 beckon:1.2 facepalm:1.5 look_around:2.5 look_hands:2.5 gasp:1 laugh:1.8 sigh:1.5
  drink:2 eat:1.8 cheer:1.5 wink:0.8 blow_kiss:1.4 flex:1.6 hair_flip:1.4 hat_off:1.2 hat_on:1.2 sniff:1.4 sneeze:1.2 burp:1.2 cough:1.4
  yawn:2 stretch:2.2 shush:1.2 thumbs_up:1 toast:1.6 whisper:1.8 pat:1.4 present:1.4 cast:1:0.45 flick:0.6:0.25 whistle:1.2 knock:1.2
  give:1.2 take:1 draw:0.5 sheathe:0.6 bow_fire:0.6:0.1 crossbow_fire:0.3:0.05`);
moves('once', `jump:0.35 land:0.4 land_hard:0.9 roll:0.8 vault:0.7 leap:1.2 dive:1 slide:0.9 stumble:0.8 climb_up:1 flip:1 cartwheel:0.9
  interact:1 pickup:1.2 reach:1.2 open_door:1.2 kick_door:0.9:0.35 handshake:1.6 sit_down:1.2 stand_up:1.2 lie_down:1.8 get_up:1.6 wake:2
  startle:0.9 recoil:0.8 hug:2.5 kiss:2.5 dip_kiss:3 shove:0.8:0.3 throw:0.8:0.4 headbutt:0.8:0.35 hairball:2.5
  bow:1.8 curtsy:1.8 roar:2 fart:1.4 celebrate:2 tantrum:2 twirl:1.2 mount:1 dismount:0.9 lift:1.2 put_down:1 stomp:0.9:0.45
  carve:1.2:0.3,0.6,0.9 rear:1.6 buck:1:0.4 shake_off:1.2 plead:2 huff:1.8 transform:3 takeoff:1.2
  punch:0.4:0.14 punch2:0.4:0.14 hook:0.5:0.2 uppercut:0.55:0.22 hammer:0.65:0.3 slap:0.5:0.2
  kick:0.55:0.22 kick_high:0.7:0.3 kick_spin:0.85:0.42 sweep:0.75:0.33 flying_kick:1.1:0.5 flurry:1.1:0.15,0.35,0.55,0.75,0.95
  slam:1:0.5 belly_bump:0.7:0.3 charge:0.9:0.4 spin_attack:1.2:0.3,0.6,0.9 grab:0.6:0.25 toss:1:0.5
  slash:0.45:0.16 slash2:0.45:0.16 slash3:0.6:0.25 thrust:0.5:0.2 lunge:0.8:0.35 spin_slash:0.9:0.45 flourish:1.4:0.5,0.8,1.1
  swing_weapon:0.6:0.25 overhead:0.9:0.45 claw:0.5:0.18 pounce:0.9:0.45 bite:0.5:0.2
  block:0.4 parry:0.4 dodge_l:0.5 dodge_r:0.5 dodge_back:0.5 duck:0.55 windup:0.5 windup_heavy:0.8 taunt:1.5 counter:0.8:0.35 finisher:1.6:0.5,1.1
  hit:0.45 hit_head:0.45 hit_gut:0.7 hit_heavy:0.8 stagger:1 zapped:1.5`);
moves('hold', 'collapse:1.6 faint:1.6 knockdown:1.1 launched:1.3 tossed:1.2 ko:1.4 ko_front:1.4 flattened:1.5 trip:1.4 pose_hero:1.8 kneel_down:0.8');

// ---------------------------------------------------------------- direction for voices
export const MOODS = {
  neutral: 'neutral', calm: 'neutral', warm: 'smile', tender: 'love', cheerful: 'smile', excited: 'grin', amused: 'smile', joking: 'grin',
  smug: 'smirk', sly: 'sly', sarcastic: 'smirk', flirty: 'smirk', grandiose: 'smirk', triumphant: 'grin', singing: 'smile',
  annoyed: 'angry', angry: 'angry', furious: 'rage', shouting: 'rage', menacing: 'sly', cold: 'focus', commanding: 'focus', determined: 'focus', urgent: 'effort',
  afraid: 'fear', panicked: 'fear', anxious: 'fear', desperate: 'grief', pleading: 'pleading',
  sad: 'sad', grieving: 'grief', weary: 'sad', embarrassed: 'sad', pained: 'pain',
  surprised: 'surprise', awed: 'awe', confused: 'confused', disgusted: 'disgust', bored: 'bored', whisper: 'neutral',
};

// ---------------------------------------------------------------- lighting moods (owner: gfx)
export const LIGHTING = list(`neutral storybook day morning golden sunset dusk night moonlit overcast storm rain snow desert beach
  swamp forest forest_dark lava keep city city_night cottage palace palace_night bedroom_night tavern factory alarm magic dungeon barn forge ball party tv`);

// Shared PBR library (owner: gfx). glTF materials named lib_<id> use it.
export const MATERIALS = list(`stone_wall stone_castle stone_dark stone_mossy cobble flagstone brick marble marble_dark marble_check rock rock_mossy rock_volcanic sandstone
  plaster plaster_rough stucco wallpaper paint roof_tile roof_slate roof_shingle thatch tile_floor
  wood_floor wood_parquet wood_dark wood_light wood_worn wood_rough wood_painted bark bark_pale wicker
  grass grass_dry dirt mud forest_floor moss sand sand_wet snow ice gravel hay scorched foliage
  iron iron_rust steel gold brass copper silver
  fabric linen velvet silk carpet carpet_red rug curtain leather rope
  gingerbread icing candy wax parchment ceramic bone
  glass glass_stained mirror water lava glow`);
// Surface classes for footsteps and impacts.
export const SURFACES = list('stone wood metal glass tile carpet dirt grass mud sand snow water flesh paper fabric food');

// ---------------------------------------------------------------- effects (owner: fx)
export const EFFECTS = list(`hit hit_heavy bonk stars impact sparks dust land_dust debris splinters shatter shockwave crack explosion fireball smoke_puff steam_puff
  splash ripple lightning flash feathers paper_burst sound_rings
  sparkle poof magic_burst wand_bolt wand_beam reflect_beam transform conjure dispel bubble_pop bubble_burst hearts glitter fairy_dust potion_splash potion_burst
  slash claw_marks roar stink sneeze tears sweat mud_splash snow_puff leaves petals confetti coins crumbs food_splat flour_puff milk_splash foam_burst pepper
  firework doves wave_crash pickup arrow_hit fire_breath smoke_heart`);
export const EMITTERS = list(`rain snow blizzard smoke chimney fire torch candle steam sparks dust_motes fog drip embers alarm_light spotlight stage_lights waterfall bubbles ash god_rays flies
  fireflies fairies leaves_fall petals_fall pollen confetti_rain fireworks magic_aura magic_trail sparkles cauldron potion_flow milk_pour lava_bubbles stink_cloud dizzy_stars heat_haze sand_blow sea_spray`);

// Shared models (owner: fx). Use as prop { model: id } or await V.model(id).
export const MODELS = list(`onion_carriage royal_carriage fairy_carriage coach limo_coach prison_wagon cart catapult cauldron
  barrel crate hay_bale sack table chair throne bench stool chest signpost lamp_post torch_stand chandelier candelabra banner fence well market_stall
  piano magic_mirror potion_shelf feast treasure storybook suitcase
  palace_far castle_far farfaraway_sign oak pine palm willow dead_tree bush boulder`);

// Hand props (owner: beasts). Held with actor.hold(id).
export const HAND_PROPS = list(`wand rapier sword spear halberd pitchfork torch club axe crossbow bow shield
  potion potion_red potion_green vial card scroll book diary letter mug tankard goblet teacup tray bottle milk spoon fork knife drumstick food burger bag
  coins coin key ring rose flower basket suitcase bucket clipboard quill trumpet megaphone cane hammer broom hat hand_mirror pepper lantern doll match dynamite net spray onion apple glasses crown blanket towel`);

// ---------------------------------------------------------------- gameplay (owner: play)
export const FOES = list('villager villager_torch guard guard_heavy guard_spear crossbow captain elf elf_crossbow henchman pirate witch furniture puss_boss charming_boss godmother_boss ally ally_donkey ally_puss ally_fiona ally_shrek bystander chaser');
// Ability sets. Without one, the hero gets the set named for its character.
export const KITS = {
  walk: [],
  stroll: ['stroll'],
  run: ['sprint', 'dodge', 'slide'],
  sneak: ['sneak', 'dodge'],
  ogre: ['brawl', 'dodge', 'sprint', 'special', 'grab', 'roar'],
  fiona: ['brawl', 'dodge', 'counter', 'sprint', 'special', 'hangtime'],
  donkey: ['brawl', 'dodge', 'sprint', 'special'],
  puss: ['brawl', 'dodge', 'counter', 'sprint', 'special', 'doublejump', 'climb'],
  hero: ['brawl', 'dodge', 'counter', 'sprint', 'special'],
  tiny: ['sneak', 'dodge', 'sprint', 'doublejump', 'climb'],
  giant: ['brawl', 'special', 'grab', 'stomp'],
  rider: ['sprint'],
};
export const DEFAULT_KIT = { 'shrek:human': 'hero', 'shrek:human_baggy': 'hero', 'shrek:human_wig': 'hero', shrek: 'ogre', fiona: 'fiona', donkey: 'donkey', puss: 'puss', charming: 'hero', gingy: 'tiny', pinocchio: 'tiny', mouse: 'tiny', mongo: 'giant' };

// ---------------------------------------------------------------- sound (owner: audio)
export const MUSIC = list(`none title storybook heroic pompous honeymoon swamp home comedy travel fanfare kingdom awkward tension argument sorrow tender fairy showtune
  scheme noir tavern mystery forest swashbuckle fight adventure factory sneak heist chase wonder transformation triumph heartbreak copshow escape rampage
  powerballad siege showdown sacrifice romance fiesta lonely credits`);
export const AMBIENCE = list(`none room cottage palace palace_night swamp swamp_night forest forest_dark meadow beach wind blizzard desert lava keep rain storm barn
  city city_night crowd crowd_cheer redcarpet dining carriage tavern factory factory_alarm magic dungeon forge bakery battle ballroom party`);
export const SOUNDS = list(`ui_move ui_ok ui_back ui_error objective checkpoint success fail prompt_ready prompt_hit prompt_miss coin pickup secret tick
  step step_run land land_hard jump cloth roll body_fall hoof gallop giant_step
  whoosh whoosh_heavy punch punch_heavy kick kick_heavy block parry bonk slap grunt hurt ko dizzy
  sword_draw sword_swing sword_clash sword_stab claw bow_draw bow_fire crossbow arrow_hit catapult
  impact_stone impact_metal impact_wood impact_glass glass_break wall_break wood_break ceramic_break debris crumble explosion explosion_big rumble crash thud
  slow_in slow_out heartbeat breath sting sting_comic sting_drama boom_low riser whoosh_cine record_scratch boing slide_whistle
  door_open door_close door_kick door_creak knock lock unlock chain gate drawbridge lever click alarm thunder bell clock_chime cuckoo music_box page_turn
  cork gulp pour glass_clink munch slurp sizzle anvil cash horn rewind intercom fuse
  magic sparkle poof wand zap beam transform bubble_pop bubbling potion shimmer
  splash splash_big mud splat fire_whoosh fire_breath wave
  roar roar_giant dragon_roar burp fart sneeze purr meow hiss hairball bray whinny bark ribbit coo caw wings squeak oink howl kiss whistle
  crowd_gasp crowd_cheer crowd_laugh crowd_aww applause baby_cry fanfare fanfare_fail firework carriage_roll carriage_stop`);
