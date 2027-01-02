// Shared vocabulary. Every id listed here must be provided by its owner.
// Owners may add more ids; list additions in your own module's docs.

// ---------------------------------------------------------------- cast (owner: cast)
// id: [display name, height m, build, costumes (first is default)]
export const CAST = {
  neo: ['Neo', 1.85, 'm', ['coat', 'casual', 'office', 'black', 'ship', 'dojo', 'pod', 'shirtless', 'shirt']],
  trinity: ['Trinity', 1.74, 'f', ['leather', 'coat', 'ship', 'club', 'dress', 'assault']],
  morpheus: ['Morpheus', 1.87, 'M', ['coat', 'suit', 'ship', 'dojo', 'captive']],
  smith: ['Agent Smith', 1.86, 'm', ['suit', 'noglasses']],
  brown: ['Agent Brown', 1.85, 'm', ['suit']],
  jones: ['Agent Jones', 1.88, 'm', ['suit']],
  cypher: ['Cypher', 1.83, 'm', ['ship', 'coat', 'dinner']],
  tank: ['Tank', 1.80, 'm', ['ship', 'burned']],
  dozer: ['Dozer', 1.85, 'M', ['ship']],
  mouse: ['Mouse', 1.75, 'm', ['ship', 'coat']],
  apoc: ['Apoc', 1.88, 'm', ['coat', 'ship']],
  switch: ['Switch', 1.75, 'f', ['white', 'ship']],
  oracle: ['The Oracle', 1.63, 'f', ['home']],
  priestess: ['Priestess', 1.72, 'f', ['white']],
  spoonboy: ['Spoon Boy', 1.25, 'c', ['robe']],
  child: ['Child', 1.2, 'c', ['girl', 'boy']],
  choi: ['Choi', 1.78, 'm', ['club']],
  dujour: ['Dujour', 1.68, 'f', ['club']],
  rhineheart: ['Rhineheart', 1.8, 'm', ['suit']],
  courier: ['Courier', 1.78, 'm', ['uniform']],
  reddress: ['Woman in Red', 1.75, 'f', ['dress']],
  lieutenant: ['Lieutenant', 1.8, 'M', ['coat']],
  cop: ['Officer', 1.82, 'm', ['uniform', 'tactical']],
  bigcop: ['Officer', 1.9, 'M', ['uniform']],
  guard: ['Guard', 1.82, 'm', ['uniform']],
  soldier: ['Soldier', 1.83, 'm', ['fatigues']],
  pilot: ['Pilot', 1.8, 'm', ['flight']],
  civilian: ['Passer-by', 1.78, 'm', ['suit', 'casual', 'old', 'vendor', 'club']],
  civilianf: ['Passer-by', 1.67, 'f', ['suit', 'casual', 'old', 'vendor', 'club']],
};
// Speakers are cast ids plus these bodiless voices.
export const VOICES = { narrator: 'Narrator', system: 'System', oldman: 'Old Man', oldwoman: 'Old Woman', businessman: 'Businessman', woman: 'Woman', man: 'Man', swat: 'Officer', kid: 'Girl', pa: 'Announcement' };
export const speakerName = id => CAST[id]?.[0] ?? VOICES[id] ?? id;

// Facial expressions and hand poses.
export const FACES = ['neutral', 'smile', 'smirk', 'angry', 'rage', 'fear', 'pain', 'surprise', 'sad', 'grief', 'disgust', 'focus', 'awe', 'sleep', 'effort'];
export const HANDS = ['relaxed', 'fist', 'open', 'grip', 'point', 'knife', 'claw', 'trigger'];
// Per-character shader effects: figure.setEffect(name, 0..1).
export const BODY_FX = ['chrome', 'code', 'morph', 'glow', 'dissolve', 'wet', 'blood', 'sweat', 'mouthseal', 'flash', 'ghost', 'cracks', 'frost'];

// ---------------------------------------------------------------- animation (owner: anim)
// clip: [seconds, flags]. flags: l loop, h hold last frame, u upper-body capable, r root motion.
// For strikes a third entry lists contact times in seconds.
const C = {};
const def = (s, flags = '') => { for (const e of s.trim().split(/\s+/)) { const [n, rest] = e.split(':'), [d, ...hit] = rest.split(','); C[n] = { dur: +d, loop: flags.includes('l'), hold: flags.includes('h'), upper: flags.includes('u'), root: flags.includes('r'), hits: hit.map(Number) }; } };
// locomotion
def('idle:4 idle_tense:3 idle_cool:4 walk:1.05 jog:0.75 run:0.62 sprint:0.55 walk_back:1.1 strafe_l:0.9 strafe_r:0.9 crouch_idle:3 crouch_walk:1.1 limp:1.4 sneak:1.3 fall:1 fly:1.5 fly_hover:2 swim:1.4 tread:1.6 hang:2 climb:1.2 shimmy:1.2 balance:1.5', 'l');
def('jump_start:0.3 land:0.4 land_hard:0.9 land_hero:1.2 roll:0.8 vault:0.7 leap:1.4 dive:1.0 slide:0.9 turn_l:0.6 turn_r:0.6 stop:0.5 stumble:0.8 climb_up:1.0 wall_run_l:0.9 wall_run_r:0.9 backflip:1.0', 'r');
// acting, loops
def('talk:4 talk_calm:4 talk_intense:3 talk_angry:3 talk_explain:4 listen:4 arms_crossed:4 hands_hips:4 sit:4 sit_talk:4 sit_slump:4 sit_type:2 sit_eat:3 sit_drive:3 sit_floor:4 sit_bound:3 lie:4 lie_chair:4 lie_front:4 kneel:3 cower:2 dance:1.6 dance2:1.2 type:2 phone_talk:4 hands_up:3 hands_head:3 bound:3 struggle:1.2 choke:1.2 choked:1.2 meditate:4 offer_hands:3 aim_hold:2 lean_wall:4 smoke:5 cry:3 search:3 operate:3 carry:2 dead_back:1 dead_front:1', 'l');
// acting, one shots
def('nod:0.8 shake_head:1.0 shrug:1.2 point:1.2 wave:1.4 beckon:1.2 facepalm:1.5 look_around:2.5 look_hands:2.5 gasp:1.0 laugh:1.8 sigh:1.5 drink:2.0 eat:1.8 swallow:1.2 glasses_on:1.0 glasses_off:1.0 earpiece:1.2 salute_bow:1.6 come_on:1.4 wipe_blood:1.2', 'u');
def('interact:1.0 pickup:1.2 reach:1.2 press:0.7 open_door:1.2 kick_door:0.9,0.35 phone_answer:1.2 phone_hangup:1.0 handshake:1.6 give:1.2 take:1.0 sit_down:1.2 stand_up:1.2 lie_down:1.8 get_up:1.6 get_up_front:1.6 wake:2.0 startle:0.9 recoil:0.8 embrace:2.5 kiss:2.5 shove:0.8,0.3 throw:0.8,0.4 headbutt:0.8,0.35 kneel_down:0.8 collapse:1.6 vomit:2.0 spasm:1.5 emerge:3.0 pull_plug:1.2 coat_open:1.5 draw:0.4 holster:0.5', '');
// combat stances
def('fight_idle:1.6 fight_idle_b:1.6 fight_idle_agent:2 fight_walk:1.0 fight_back:1.0 fight_strafe_l:0.9 fight_strafe_r:0.9 guard:1.5 guard_one:1.5 stunned:1.5 down:2', 'l');
// strikes
def(`jab:0.36 jab2:0.36 cross:0.45 hook:0.5 uppercut:0.55 palm:0.45 elbow:0.45 backfist:0.45 knifehand:0.45 hammer:0.6
kick_front:0.55 kick_side:0.65 kick_round:0.65 kick_high:0.7 kick_low:0.5 kick_spin:0.85 kick_axe:0.8 knee:0.5 sweep:0.75
flurry:1.1 combo3:1.0 jump_kick:1.0 flying_kick:1.1 crane_kick:1.6 wall_kick:1.2 superman:0.9 ground_pound:1.0
throw_hip:1.2 disarm:0.9 grab:0.6 finisher_a:1.6 finisher_b:1.6 finisher_c:1.8 counter_a:0.8 counter_b:0.8 counter_c:0.9
charge_punch:1.0 one_inch:0.8`, '');
const HITS = { jab: [.12], jab2: [.12], cross: [.16], hook: [.2], uppercut: [.22], palm: [.16], elbow: [.16], backfist: [.17], knifehand: [.17], hammer: [.28],
  kick_front: [.22], kick_side: [.27], kick_round: [.28], kick_high: [.3], kick_low: [.2], kick_spin: [.42], kick_axe: [.4], knee: [.2], sweep: [.33],
  flurry: [.15, .27, .39, .51, .63, .75, .9], combo3: [.15, .4, .7], jump_kick: [.45], flying_kick: [.5], crane_kick: [1.1], wall_kick: [.65], superman: [.4], ground_pound: [.5],
  throw_hip: [.7], disarm: [.4], grab: [.25], finisher_a: [.4, .8, 1.2], finisher_b: [.5, 1.1], finisher_c: [.4, .9, 1.4], counter_a: [.35], counter_b: [.35], counter_c: [.4],
  charge_punch: [.55], one_inch: [.3] };
for (const k in HITS) C[k].hits = HITS[k];
// defence and reactions
def('block_high:0.35 block_mid:0.35 block_low:0.4 parry_l:0.4 parry_r:0.4 block_one_a:0.35 block_one_b:0.35 dodge_l:0.5 dodge_r:0.5 dodge_back:0.5 duck:0.55 sway:0.6 dodge_roll:0.7 cartwheel:0.9 matrix_dodge:2.4 agent_dodge:0.7 windup_light:0.45 windup_heavy:0.7 taunt:1.5');
def('hit_head_l:0.45 hit_head_r:0.45 hit_face:0.45 hit_body:0.5 hit_heavy:0.8 hit_gut:0.7 stagger:1.0 guard_break:0.9 hit_shot:0.4 knockdown:1.1 launched:1.3 thrown:1.2 wall_slam:1.0 kip_up:0.9 death_back:1.4 death_front:1.4 death_spin:1.5 death_knees:2.0 electrocute:1.5');
for (const k of ['knockdown', 'launched', 'thrown', 'death_back', 'death_front', 'death_spin', 'death_knees', 'collapse', 'vomit', 'sit_down', 'lie_down', 'kneel_down']) C[k].hold = true;
// guns
def('pistol_idle:3 pistol_aim:2 pistol_run:0.62 dual_aim:2 rifle_idle:3 rifle_aim:2 rifle_run:0.65 smg_aim:2 minigun_fire:0.5 cover_idle:2', 'l');
def('pistol_fire:0.25 dual_fire:0.25 rifle_fire:0.2 smg_fire:0.15 reload:1.3 rifle_reload:1.6 pistol_whip:0.5,0.2 dive_shoot:1.2 shoot_dodge:1.0 quickdraw:0.4 standoff:1.5');
// the One
def('stop_bullets:1.2 inspect_bullet:2.5 absorb_dive:1.2 burst_out:2.0 takeoff:1.2 rise:2.5 power_up:1.5');
C.stop_bullets.hold = true;
export const CLIPS = C;

// ---------------------------------------------------------------- dialogue direction
export const EMOTIONS = ['neutral', 'calm', 'warm', 'tender', 'amused', 'joking', 'smug', 'cold', 'menacing', 'angry', 'furious', 'afraid', 'panicked', 'anxious', 'sad', 'grieving', 'desperate', 'awed', 'surprised', 'confused', 'determined', 'commanding', 'urgent', 'weary', 'pained', 'disgusted', 'sarcastic', 'reverent', 'whisper', 'shouting', 'triumphant', 'pleading'];
// Emotion -> facial expression used while the line plays.
export const EMOTION_FACE = { neutral: 'neutral', calm: 'neutral', warm: 'smile', tender: 'smile', amused: 'smile', joking: 'smirk', smug: 'smirk', cold: 'focus', menacing: 'angry', angry: 'angry', furious: 'rage', afraid: 'fear', panicked: 'fear', anxious: 'fear', sad: 'sad', grieving: 'grief', desperate: 'grief', awed: 'awe', surprised: 'surprise', confused: 'surprise', determined: 'focus', commanding: 'focus', urgent: 'effort', weary: 'sad', pained: 'pain', disgusted: 'disgust', sarcastic: 'smirk', reverent: 'awe', whisper: 'neutral', shouting: 'rage', triumphant: 'smile', pleading: 'sad' };

// ---------------------------------------------------------------- looks (owner: gfx)
export const LOOKS = ['matrix-night', 'matrix-day', 'matrix-interior', 'matrix-noir', 'matrix-rain', 'club', 'office', 'interrogation', 'real-world', 'pod', 'construct', 'wasteland', 'dojo', 'warm-interior', 'oracle', 'lobby', 'rooftop', 'subway', 'alarm', 'code', 'neutral'];

// Shared PBR library (owner: gfx). glTF materials named `lib_<id>` use these.
export const MATERIALS = ['concrete', 'concrete_dark', 'concrete_rough', 'asphalt', 'asphalt_wet', 'pavement', 'brick', 'brick_dark', 'brick_painted', 'plaster', 'plaster_peeling', 'plaster_dirty', 'wallpaper', 'wallpaper_old', 'ceiling_tile', 'carpet', 'carpet_dirty', 'wood_floor', 'wood_dark', 'wood_light', 'wood_worn', 'tatami', 'paper_screen', 'marble', 'marble_dark', 'granite', 'stone_tile', 'tile_white', 'tile_green', 'tile_dirty', 'terrazzo', 'linoleum', 'metal_brushed', 'metal_dark', 'metal_rust', 'metal_painted', 'metal_grate', 'metal_diamond', 'chrome', 'brass', 'copper', 'corrugated', 'roof_tar', 'roof_gravel', 'leather_red', 'leather_black', 'fabric', 'fabric_dark', 'fabric_office', 'curtain', 'plastic', 'plastic_beige', 'rubber', 'cardboard', 'glass', 'glass_dirty', 'mirror', 'facade_office', 'facade_glass', 'facade_brick', 'facade_old', 'rock', 'dirt', 'scorched', 'organic', 'flesh_pod', 'foliage', 'emissive', 'screen'];
// Surface classes for impacts and footsteps.
export const SURFACES = ['concrete', 'stone', 'brick', 'plaster', 'wood', 'metal', 'glass', 'tile', 'carpet', 'dirt', 'water', 'flesh', 'paper', 'fabric'];

// ---------------------------------------------------------------- effects (owner: fx)
// One-shot effects: g.fx(name, {pos, dir, normal, surface, scale, color, actor, to, ...})
export const FX = ['impact', 'bullet_hole', 'sparks', 'dust', 'debris', 'splinters', 'glass_shatter', 'muzzle', 'shell', 'tracer', 'blood', 'blood_mist', 'hit', 'hit_heavy', 'shockwave', 'ground_crack', 'explosion', 'fireball', 'smoke_puff', 'steam_puff', 'splash', 'ripple', 'electric', 'emp', 'lightning', 'muzzle_big', 'code_burst', 'jack_in', 'jack_out', 'agent_morph', 'glitch', 'sonic_boom', 'land_dust', 'footstep', 'brass_rain', 'light_burst', 'shatter_body', 'flash', 'paper_burst', 'feathers', 'goo', 'sound_rings'];
// Persistent emitters: g.emit(name, opts) -> handle with stop()
export const EMITTERS = ['rain', 'smoke', 'fire', 'steam', 'sparks', 'dust_motes', 'fog', 'sprinkler', 'drip', 'embers', 'code_rain', 'alarm_light', 'strobe', 'searchlight', 'police_lights', 'electric_arc', 'laser', 'waterfall', 'bubbles', 'ash', 'wind_debris', 'god_rays', 'tv_glow', 'flies'];

// ---------------------------------------------------------------- weapons and shared props (owner: combat)
export const WEAPONS = {
  fists: { kind: 'melee' },
  pistol: { kind: 'gun', mag: 15, rpm: 420, dmg: 22, auto: false, hands: 1 },
  deagle: { kind: 'gun', mag: 8, rpm: 240, dmg: 45, auto: false, hands: 1 },
  dual_pistol: { kind: 'gun', mag: 30, rpm: 700, dmg: 20, auto: false, hands: 2 },
  dual_smg: { kind: 'gun', mag: 64, rpm: 1100, dmg: 12, auto: true, hands: 2 },
  smg: { kind: 'gun', mag: 32, rpm: 800, dmg: 13, auto: true, hands: 1 },
  rifle: { kind: 'gun', mag: 30, rpm: 700, dmg: 20, auto: true, hands: 2 },
  shotgun: { kind: 'gun', mag: 8, rpm: 80, dmg: 70, auto: false, hands: 2, pellets: 8 },
  minigun: { kind: 'gun', mag: 2000, rpm: 3000, dmg: 25, auto: true, hands: 2 },
  lightning_rifle: { kind: 'gun', mag: 5, rpm: 40, dmg: 200, auto: false, hands: 2 },
};
// Small hand props every act can use (owner: combat for weapons, cast for the rest).
export const HAND_PROPS = ['cellphone', 'handset', 'pill_red', 'pill_blue', 'glasses', 'knife', 'spoon', 'cookie', 'cigarette', 'glass_drink', 'bottle', 'mug', 'flashlight', 'baton', 'cuffs', 'briefcase', 'duffel', 'envelope', 'disk', 'book', 'remote', 'battery', 'syringe', 'clipboard', 'tray', 'wand'];

// Enemy and ally archetypes (owner: combat).
export const ARCHETYPES = ['thug', 'cop', 'cop_melee', 'guard', 'soldier', 'heavy', 'swat', 'sparring', 'master', 'agent', 'agent_boss', 'boss_smith', 'ally', 'ally_gunner', 'civilian', 'chaser'];
// Player ability sets (owner: combat).
export const KITS = {
  civilian: [],                                   // walk, run, interact
  runner: ['sprint', 'vault', 'slide', 'leap'],
  trainee: ['melee', 'block', 'dodge', 'counter'],
  fighter: ['melee', 'block', 'dodge', 'counter', 'sprint', 'vault', 'guns'],
  awakened: ['melee', 'block', 'dodge', 'counter', 'sprint', 'vault', 'slide', 'leap', 'wallrun', 'guns', 'focus', 'finisher'],
  hero: ['melee', 'block', 'dodge', 'counter', 'sprint', 'vault', 'slide', 'leap', 'wallrun', 'guns', 'focus', 'finisher', 'bullettime'],
  one: ['melee', 'block', 'dodge', 'counter', 'sprint', 'vault', 'leap', 'focus', 'finisher', 'bullettime', 'stopbullets', 'onehand', 'absorb', 'fly'],
};

// ---------------------------------------------------------------- audio (owner: audio)
export const MUSIC = ['none', 'title', 'mystery', 'tension', 'dread', 'chase', 'action', 'action_big', 'club', 'noir', 'wonder', 'wasteland', 'ship', 'dojo', 'training', 'oracle', 'betrayal', 'sorrow', 'resolve', 'lobby', 'bullet_time', 'rescue', 'duel', 'death', 'rebirth', 'finale', 'stealth'];
export const AMBIENCE = ['none', 'room', 'hotel', 'city_night', 'city_day', 'rain', 'storm', 'wind_high', 'club', 'office', 'hum', 'ship', 'ship_alarm', 'sewer', 'pod_field', 'wasteland', 'void', 'dojo', 'crowd', 'restaurant', 'apartment', 'lobby', 'sprinklers', 'subway', 'market', 'helicopter', 'car', 'code'];
export const SFX = ['ui_move', 'ui_ok', 'ui_back', 'ui_error', 'objective', 'checkpoint', 'success', 'fail', 'qte_ready', 'qte_hit', 'qte_miss',
  'step', 'step_run', 'land', 'land_hard', 'jump', 'cloth', 'roll', 'body_fall',
  'whoosh', 'whoosh_heavy', 'punch', 'punch_heavy', 'kick', 'kick_heavy', 'block', 'parry', 'bone', 'grunt', 'hurt', 'ko',
  'pistol', 'deagle', 'smg', 'rifle', 'shotgun', 'minigun', 'minigun_spin', 'dry_fire', 'reload', 'cock', 'shell', 'ricochet', 'bullet_by', 'bullet_slow',
  'impact_concrete', 'impact_metal', 'impact_wood', 'impact_glass', 'impact_flesh', 'glass_break', 'wall_break', 'wood_break', 'debris', 'explosion', 'explosion_big', 'rumble',
  'slow_in', 'slow_out', 'heartbeat', 'breath', 'sting', 'boom_low', 'riser', 'whoosh_cine',
  'phone_ring', 'cell_ring', 'phone_pickup', 'phone_hangup', 'dial', 'modem', 'typing', 'beep', 'glitch', 'jack_in', 'jack_out', 'download', 'morph', 'code', 'freeze',
  'door_open', 'door_close', 'door_kick', 'knock', 'lock', 'elevator_ding', 'metal_detector', 'alarm', 'thunder', 'click', 'lever',
  'emp', 'zap', 'sentinel', 'sentinel_attack', 'laser_cut', 'servo', 'splash', 'goo', 'gulp', 'glass_clink', 'car_pass', 'car_door', 'engine', 'skid', 'crash', 'train', 'train_brake', 'heli', 'flatline', 'monitor_beep', 'cable_snap', 'takeoff', 'spoon', 'mirror'];
