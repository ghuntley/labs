// Shared ids. The owner named above each table provides every id in it.
// Owners may add ids; document additions in your module README.

const words = s => s.trim().split(/\s+/);

// ------------------------------------------------------------------ characters
// id: { name, h (standing height, m), r (body radius, m), eye [up, forward] (m), rig, by (owner), looks: [costumes], first is default }
// rig 'biped' uses engine/rig.js and anim/. rig 'own' is animated by the figure itself.
const C = (name, h, by, looks, o = {}) => ({ name, h, r: o.r ?? Math.min(0.6, Math.max(0.08, h * 0.17)), eye: o.eye ?? [h * 0.92, h * 0.05], head: o.head ?? h * 0.14, rig: o.rig ?? 'biped', by, looks: words(looks), build: o.build ?? 'm', seat: o.seat, neck: o.neck, seats: o.seats });

export const CAST = {
  // heroes
  shrek: C('Shrek', 2.2, 'heroes', 'vest helmet groom bath', { r: 0.55, eye: [1.98, 0.16], head: 0.42, build: 'ogre' }),
  fiona: C('Fiona', 1.68, 'heroes', 'gown bride ogre ogrebride', { eye: [1.55, 0.09], head: 0.25, build: 'f' }),
  farquaad: C('Lord Farquaad', 1.12, 'heroes', 'royal groom crowned nightshirt armor', { r: 0.25, eye: [0.93, 0.1], head: 0.3, build: 'short' }),
  // beasts
  donkey: C('Donkey', 1.45, 'beasts', 'plain party', { r: 0.4, eye: [1.25, 0.55], head: 0.4, rig: 'own', build: 'quad', seat: [0.95, -0.05] }),
  dragon: C('Dragon', 9, 'beasts', 'plain chained party', { r: 3.5, eye: [8, 7], head: 3, rig: 'own', build: 'dragon', seat: [5, 0.9], seats: { seat2: [4.8, -1], mouth: [7.3, 9.1] },
    // Mirrors beasts/dragon.js so the camera knows where her head goes: [up, forward] of the neck base and skull.
    neck: { base: [4.3, 2.3], skull: [7.8, 5.8], len: 5.1, face: [0.3, 1.2], close: 14, gap: 5, low: 1.8 } }),
  horse: C('Horse', 2.0, 'beasts', 'white brown', { r: 0.6, eye: [1.9, 1.0], head: 0.5, rig: 'own', build: 'quad', seat: [1.55, 0] }),
  // folk: the people of the kingdom
  hood: C('Monsieur Hood', 1.85, 'folk', 'green'),
  merryman: C('Merry Man', 1.75, 'folk', 'green stout accordion archer'),
  thelonius: C('Thelonius', 2.15, 'folk', 'hood', { r: 0.5, build: 'big' }),
  captain: C('Captain of the Guards', 1.85, 'folk', 'armor'),
  guard: C('Guard', 1.85, 'folk', 'armor crossbow herald'),
  knight: C('Knight', 1.9, 'folk', 'armor brute lean', { r: 0.38 }),
  villager: C('Villager', 1.75, 'folk', 'peasant farmer old townsman'),
  villagerf: C('Villager', 1.65, 'folk', 'peasant townswoman fan', { build: 'f' }),
  oldwoman: C('Old Woman', 1.5, 'folk', 'shawl', { build: 'f' }),
  geppetto: C('Geppetto', 1.6, 'folk', 'apron'),
  mascot: C('Mascot', 1.9, 'folk', 'head', { r: 0.45 }),
  bishop: C('Bishop', 1.8, 'folk', 'robes'),
  crier: C('Card Holder', 1.75, 'folk', 'livery'),
  peterpan: C('Peter Pan', 1.4, 'folk', 'green', { build: 'child' }),
  cinderella: C('Cinderella', 1.68, 'folk', 'gown', { build: 'f' }),
  snowwhite: C('Snow White', 1.62, 'folk', 'gown', { build: 'f' }),
  witch: C('Witch', 1.6, 'folk', 'hat', { build: 'f' }),
  piper: C('Pied Piper', 1.75, 'folk', 'motley'),
  // folk: fairy-tale creatures
  gingy: C('Gingerbread Man', 0.24, 'folk', 'whole legless mended', { r: 0.06, eye: [0.19, 0.02], head: 0.09, build: 'tiny' }),
  pinocchio: C('Pinocchio', 0.95, 'folk', 'wood', { build: 'child', head: 0.24 }),
  pig: C('Little Pig', 0.95, 'folk', 'straw sticks bricks', { r: 0.3, head: 0.3, build: 'round' }),
  wolf: C('Big Bad Wolf', 1.9, 'folk', 'nightgown', { head: 0.4 }),
  mouse: C('Blind Mouse', 0.16, 'folk', 'cane', { r: 0.05, eye: [0.13, 0.03], head: 0.06, build: 'tiny' }),
  dwarf: C('Dwarf', 1.0, 'folk', 'cap', { r: 0.28, head: 0.28, build: 'short' }),
  bear: C('Bear', 1.9, 'folk', 'papa mama baby', { r: 0.5, head: 0.45, build: 'big' }),
  fairy: C('Fairy', 1.3, 'folk', 'godmother pixie', { build: 'f' }),
  mirror: C('Magic Mirror', 2.2, 'folk', 'frame', { r: 0.6, eye: [1.5, 0.1], head: 0.7, rig: 'own', build: 'prop' }),
  // small animals, animated by their own figures
  bird: C('Bluebird', 0.15, 'folk', 'blue', { r: 0.06, eye: [0.11, 0.05], head: 0.07, rig: 'own', build: 'critter' }),
  critter: C('Critter', 0.2, 'folk', 'toad snake rat fish frog butterfly', { r: 0.1, eye: [0.1, 0.08], head: 0.1, rig: 'own', build: 'critter' }),
};
// Per-costume overrides of size.
export const COSTUME = {
  'fiona:ogre': { h: 1.85, r: 0.45, eye: [1.66, 0.14], head: 0.36, build: 'ogre' },
  'fiona:ogrebride': { h: 1.85, r: 0.45, eye: [1.66, 0.14], head: 0.36, build: 'ogre' },
  'bear:baby': { h: 0.9, r: 0.28, eye: [0.75, 0.12], head: 0.3, build: 'round' },
  'bear:mama': { h: 1.7 },
  'fairy:pixie': { h: 0.15, r: 0.05, eye: [0.13, 0.01], head: 0.03, build: 'tiny' },
  'gingy:legless': { h: 0.16, eye: [0.11, 0.02] },
};
export function castInfo(id) {
  const [base, look] = String(id).split(':');
  const c = CAST[base]; if (!c) return null;
  const costume = look || c.looks[0];
  return { id: base, costume, ...c, ...(COSTUME[`${base}:${costume}`] || {}) };
}

// Speakers without a body of their own, or alternate voices for a shared body.
export const VOICES = {
  narrator: 'Narrator', man2: 'Villager', man3: 'Villager', crowd: 'Crowd', guards: 'Guards', merrymen: 'Merry Men',
  puppets: 'Welcome Puppets', pig2: 'Little Pig', mouse2: 'Blind Mouse', gordo: 'Gordo', babybear: 'Baby Bear',
  whispers: 'Whispers', townsman: 'Townsman', fan: 'Woman in the Crowd',
};
export const speakerName = id => CAST[id]?.name ?? VOICES[id] ?? id;

// Facial expressions. Every speaking figure supports all of them.
export const FACES = words(`neutral smile grin laugh smirk smug brow angry shout fear shock surprise sad cry disgust
  annoyed bored confused sheepish love dreamy determined pain effort sleep wink roar pucker sly worried`);
// Mouth shapes for lip sync.
export const VISEMES = words('rest A E I O U M F L');
// Per-figure effects and toggles, 0..1: actor.fx(name, v).
// mud, soot, wet, sparkle (fairy dust), magic (transformation glow), flash, blush, tears, inflate (puffed up),
// nose (Pinocchio), droop (ears down), ears (ears perk), shadow (silhouette only), fade.
export const BODY_FX = words('mud soot wet sparkle magic flash blush tears inflate nose droop ears shadow fade dizzy');

// ------------------------------------------------------------------ animation
// clip: { dur, loop, hold, upper, hit }
// Bipeds: anim/. Donkey, Dragon and other 'own' rigs map every clip they are given to their nearest equivalent.
export const CLIPS = {};
const clips = (flags, s) => { for (const e of words(s)) { const [n, d, hit] = e.split(/[:,]/); CLIPS[n] = { dur: +d, loop: flags.includes('l'), hold: flags.includes('h'), upper: flags.includes('u'), hit: hit ? +hit : +d * 0.45 }; } };
// moving
clips('l', 'idle:4 walk:1.1 run:0.7 sneak:1.3 strut:1.1 stomp:1.2 tiptoe:1.2 carry_walk:1.2 carried:2 fall:1 fly:1.2 hover:2 swim:1.5 hang:2 climb:1.2 slide:1 balance:1.6 ride:2 dangle:1.5 swing:1.4');
clips('', 'jump:0.6 land:0.4 land_hard:1.0 leap:1.0 trip:1.2 tumble:1.4 hop:0.6 skid:0.7');
// standing and sitting loops
clips('l', `talk:4 talk_big:3 listen:4 arms_crossed:4 hands_hips:4 sit:4 sit_ground:4 sit_edge:4 sit_table:4 lie:4 lie_front:4 sleep:4
  kneel:3 cower:2 cheer:1.5 dance:1.2 dance2:1.0 dance3:1.4 clap:1 cry:3 laugh_loop:1.5 plead:2 struggle:1 held_back:1.2
  push:1.5 pull:1.5 tug:1.2 carry:2 hold_up:2 cook:3 stir:2 dig:1.6 hammer:1.2 scrub:1.5 conduct:1.5 play_music:1.5 sing:3
  look_up:4 lean:4 lurk:3 bound:3 shiver:1 think:4 swoon:3 march:1.1 knocked_out:3 dizzy:2 guard_pose:3 brawl_idle:1.4
  offer:3 bathe:4 peek:3 search:3 wave_loop:1.2 juggle:1.5`);
// gestures
clips('u', `nod:0.8 shake_head:1.0 shrug:1.2 point:1.2 wave:1.4 beckon:1.2 facepalm:1.5 gasp:1.0 laugh:1.8 sigh:1.6 scoff:1.0
  eat:1.6 drink:2.0 sniff:1.4 wipe_face:1.4 flex:1.6 fist_pump:1.0 shush:1.2 scratch:1.6 hands_out:1.4 cross_heart:1.4
  blow_kiss:1.4 fix_hair:1.6 snap:0.6 whistle:1.2 cover_ears:1.4 cover_mouth:1.2 yawn:2.0 stretch:2.0 burp:1.2 look_around:2.4
  present:1.4 dismiss:1.0 clutch:1.2 helmet_off:1.4 helmet_on:1.4 toast:1.4`);
// actions
clips('', `use:1.0,0.5 pick_up:1.1,0.55 put_down:1.0,0.5 give:1.2,0.6 take:1.0,0.5 open:1.2,0.5 slam_door:0.9,0.4 pull_lever:1.0,0.5
  sit_down:1.1 stand_up:1.1 lie_down:1.6 get_up:1.5 wake:2.0 startle:0.9 recoil:0.8 double_take:1.4 bow:1.8 curtsy:1.6
  hug:2.5 kiss:2.5 lift:1.2,0.6 toss:1.0,0.5 throw:0.8,0.4 roar:2.2,0.4 celebrate:2.0 tantrum:1.8 faint:1.6 spin:1.0
  stomp_once:0.8,0.4 shake_off:1.2 transform:3.0,1.5 pluck:0.9,0.45 blow:1.6,0.6 swat:0.7,0.3 yank:1.2,0.7 noogie:1.8
  propose:1.6 tear:1.2,0.6 kick_door:0.9,0.4 high_five:1.0,0.5 tag:0.8,0.4`);
// brawling
clips('', `punch:0.45,0.16 punch2:0.45,0.16 haymaker:0.8,0.36 shove:0.6,0.25 belly_bump:0.8,0.35 clothesline:0.8,0.35
  body_slam:1.3,0.8 elbow_drop:1.2,0.7 headbutt:0.7,0.3 kick:0.6,0.25 kick_high:0.7,0.3 spin_kick:0.9,0.45 flip_kick:1.1,0.55
  chop:0.45,0.18 sweep:0.8,0.35 flurry:1.1,0.5 swing_prop:0.7,0.3 smash_prop:1.0,0.5 thrust:0.7,0.3 grab:0.6,0.25
  hurl:1.1,0.6 ground_pound:1.1,0.6 windup:0.7 taunt:1.5 block:0.5 dodge:0.5 roll:0.7
  hit:0.45 hit_big:0.8 stagger:1.0 slip:1.2 bonk:1.0`);
clips('h', 'knockdown:1.1 launched:1.3 slammed:1.3 collapse:1.6 flattened:1.0');
for (const n of words('faint sit_down lie_down propose')) CLIPS[n].hold = true;
// Donkey and Dragon extras (beasts). Bipeds fall back gracefully.
clips('l', 'hover_flap:1.5 glide:2 perch:3 lounge:4 beg:1.5 prance:0.8 gallop:0.55 breathe_fire:1.5 cower_low:2');
clips('', `buck:0.8,0.35 rear:1.4 bray:1.6 shake_ears:1.0 neck_twist:1.6 nuzzle:2.0 lick:1.4
  takeoff:2.0,0.8 touchdown:2.0,1.2 fire_breath:2.5,0.7 tail_swipe:1.6,0.7 bite:1.2,0.6 gulp:2.0,0.8 smoke_ring:2.0,0.8
  flutter:1.6 purr:2.0 wing_gust:1.5,0.6 snatch:1.2,0.6 whimper:2.0 inhale:1.2`);

// ------------------------------------------------------------------ performance direction
export const MOODS = words(`neutral warm tender joyful excited giddy playful cheeky smug sarcastic deadpan annoyed grumpy angry furious
  menacing sinister afraid panicked nervous awkward embarrassed surprised amazed confused disgusted sad heartbroken lonely
  guilty hopeful determined proud triumphant pleading sly dreamy bored weary pompous showman whisper shouting singing`);
export const MOOD_FACE = {
  neutral: 'neutral', warm: 'smile', tender: 'love', joyful: 'grin', excited: 'grin', giddy: 'laugh', playful: 'smirk', cheeky: 'smirk',
  smug: 'smug', sarcastic: 'brow', deadpan: 'bored', annoyed: 'annoyed', grumpy: 'annoyed', angry: 'angry', furious: 'shout',
  menacing: 'sly', sinister: 'sly', afraid: 'fear', panicked: 'shock', nervous: 'worried', awkward: 'sheepish', embarrassed: 'sheepish',
  surprised: 'surprise', amazed: 'surprise', confused: 'confused', disgusted: 'disgust', sad: 'sad', heartbroken: 'cry', lonely: 'sad',
  guilty: 'sheepish', hopeful: 'dreamy', determined: 'determined', proud: 'smug', triumphant: 'grin', pleading: 'worried', sly: 'sly',
  dreamy: 'dreamy', bored: 'bored', weary: 'bored', pompous: 'smug', showman: 'grin', whisper: 'neutral', shouting: 'shout', singing: 'grin',
};

// ------------------------------------------------------------------ lighting moods (gfx)
export const LIGHTS = words(`neutral storybook swamp_day swamp_dusk swamp_night swamp_party hearth forest_day forest_gold forest_night
  meadow_day sunrise golden sunset moonlit overcast duloc_day duloc_dusk dungeon bedchamber cathedral cathedral_dusk
  volcano lava keep_dark tower_room lair windmill_night sky_flight magic`);

// Shared PBR library (gfx). glTF materials named lib_<id> use these.
export const MATERIALS = words(`mud dirt grass moss forest_floor sand gravel path cobble rock cliff basalt scorched
  stone_wall stone_block stone_castle stone_white flagstone marble brick plaster plaster_white roof_tile roof_slate thatch shingle
  bark bark_moss wood_plank wood_beam wood_rough wood_dark wood_painted wicker rope straw hay
  iron iron_rust steel gold brass copper chainmail
  cloth linen burlap velvet silk leather parchment wax bone terracotta ceramic
  glass stained_glass mirror_glass foliage emissive`);
// Footstep and impact classes.
export const SURFACES = words('grass dirt mud stone wood metal water leaves straw cloth flesh');

// ------------------------------------------------------------------ nature (nature)
export const PLANTS = words(`oak willow birch pine dead_tree swamp_tree cypress sapling bush fern reeds cattail grass tall_grass
  flowers sunflowers bluebells mushrooms toadstools lilypads ivy vines moss_hanging hedge wheat corn bramble clover roots`);
export const SCATTER = words('boulder rocks pebbles log stump branch fallen_leaves twigs');
export const WATERS = words('swamp pond stream river puddle mud waterfall');
export const THEMES = words('swamp forest meadow village cottage duloc dungeon castle cathedral camp windmill lair');
export const DECALS = words('mud_splat scorch crack moss grime stain footprints leaves puddle poster wanted crest cracks_glow soot petals');
// Shared set props: g.addProp(id, { model }) or view.model(id).
export const PROPS = words(`barrel barrel_big crate table chair stool bench throne bed cart cage cage_wagon tent campfire torch_post
  lantern candle sign fence haybale sack bucket cauldron chest banner well ladder rock_big log_bench mug plate bottle
  chandelier chain_pile bones armor_empty`);

// ------------------------------------------------------------------ effects (fx)
export const FX = words(`dust puff land splash mud_splash ripple droplets bubbles_pop leaves petals feathers splinters chips debris
  sparks clang bonk stars hit hit_big shockwave crumbs goo spit stink breath_mist smoke_puff snuff fire_burst explosion
  embers_burst confetti poof sparkle fairy_dust magic_burst transform heart_smoke notes flash glint coins paper glass_break
  milk_splash ale_splash tears zap roar_wave pop`);
export const EMITTERS = words(`fire campfire torch candle hearth smoke chimney steam embers fireflies dust_motes pollen motes_gold
  falling_leaves falling_petals motes_blue butterflies flies gnats mist fog_bank bubbles drips waterfall_mist
  dragon_fire lava_spatter lava_smoke ash rain wind_leaves sparkles magic_swirl magic_motes stink_cloud sunbeams
  confetti_fall ale_gush fountain will_o_wisp`);

// ------------------------------------------------------------------ hand props (folk)
export const HAND_PROPS = words(`torch pitchfork sword spear axe shield crossbow bow arrow dagger rolling_pin chair mug tankard
  onion apple skewer drumstick egg_pan spoon ladle book page scroll deed handkerchief bouquet sunflower flower
  helmet crown tiara broom candle lantern wand cane accordion pipe mirror_hand cookie milk_glass card key rope_end
  stick branch rock balloon_toad balloon_snake web_candy earwax_candle toothbrush telescope coin sack_small`);

// ------------------------------------------------------------------ play (play)
export const KITS = {
  stroll: [],                                   // walk and interact
  roam: ['run', 'jump', 'roar'],                // explore; 'roar' is each hero's signature action
  ogre: ['run', 'jump', 'roar', 'brawl', 'grab', 'dodge', 'props'],
  kungfu: ['run', 'jump', 'roar', 'brawl', 'grab', 'dodge', 'flip'],
  hooves: ['run', 'jump', 'roar', 'brawl', 'dodge'],
  sneak: ['sneak'],
};
export const FOES = words('knight brute lancer guard brawler merryman acrobat archer villager chaser dummy ally');

// ------------------------------------------------------------------ audio (audio)
export const MUSIC = words(`none title fairytale romp mischief swamp sneaky chase whimsy villain gameshow duloc fanfare brawl
  travel dread peril dragon_theme escape romance_comic tender stars morning folkdance kungfu courtship longing
  sorrow resolve flight wedding suspense triumph party lullaby`);
export const AMBIENCE = words(`none swamp_day swamp_night cottage forest_day forest_night meadow wind village crowd_small
  crowd_arena crowd_hush dungeon castle_hall cathedral volcano lava keep windmill campfire stream sky party magic interior`);
export const SFX = words(`ui_move ui_ok ui_back ui_no page_turn goal checkpoint win fail prompt prompt_hit prompt_miss pickup secret chime
  step step_run step_heavy hoof land land_heavy jump cloth whoosh whoosh_big
  punch slap smack bonk clang thud crash_body body_fall boing pop squeak slip
  roar roar_small growl snore burp fart gulp chomp slurp spit sniff kiss whistle gasp_crowd laugh_crowd cheer boo aww applause
  bray dragon_roar dragon_growl dragon_purr dragon_whimper wings fire_breath fire_whoosh ignite snuff sizzle
  splash splash_big mud_squelch plop drip bubble flush
  door_open door_close door_slam door_burst knock creak lock_break lever chain chain_rattle gate crank
  wood_break wood_crack glass_break stone_break crumble rumble boulder_roll explosion_small thunder
  sword_draw sword_clash arrow_shoot arrow_hit coins paper_rip page bell gong trumpet drum cymbal camera_flash
  magic_chime magic_swirl transform poof twinkle nose_grow bird_song bird_pop croak buzz cricket
  heartbeat sting_comic sting_shock sting_sad sting_win cork scrub chop sizzle_pan`);
