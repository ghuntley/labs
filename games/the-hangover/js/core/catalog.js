// Shared names. Whoever provides a list implements every entry in it;
// everyone else sticks to these entries or to additions the provider documents.
const words = s => s.trim().split(/\s+/);

// ------------------------------------------------------------ people (js/people)
// id: { name, height (m), build: m | f | heavy | big | kid, looks: [first is default], color }
const P = (name, height, build, looks, color) => ({ name, height, build, looks: words(looks), color });
export const PEOPLE = {
  phil: P('Phil', 1.85, 'm', 'rough day night scratched tux', '#7fb6e8'),
  stu: P('Stu', 1.80, 'm', 'rough day night gambler tux', '#e8c27a'),
  alan: P('Alan', 1.75, 'heavy', 'rough day night fitting gambler tux', '#e58f6a'),
  doug: P('Doug', 1.78, 'm', 'day night sunburnt tux', '#b7a6e8'),
  tracy: P('Tracy', 1.68, 'f', 'day robe pool bride', '#f0a8c0'),
  sid: P('Sid', 1.80, 'm', 'day tux', '#c9b79c'),
  linda: P('Linda', 1.68, 'f', 'day gown', '#d8b4a0'),
  melissa: P('Melissa', 1.68, 'f', 'home party', '#d77f8f'),
  jade: P('Jade', 1.70, 'f', 'day glamour', '#8fd6b4'),
  chow: P('Mr. Chow', 1.68, 'm', 'suit robe', '#f2d14b'),
  thug1: P('Chow’s man', 1.80, 'm', 'suit', '#b0b0b0'),
  thug2: P('Chow’s man', 1.78, 'm', 'suit', '#a0a8b8'),
  otherdoug: P('Other Doug', 1.80, 'm', 'casual hooded', '#9ccf7a'),
  champ: P('The Champ', 1.80, 'big', 'track', '#e07070'),
  leonard: P('Leonard', 1.88, 'big', 'suit', '#c0a080'),
  bodyguard: P('Bodyguard', 1.95, 'big', 'suit', '#a89888'),
  franklin: P('Officer Franklin', 1.88, 'big', 'uniform', '#8aa0c8'),
  garden: P('Officer Garden', 1.70, 'f', 'uniform', '#a0b0d0'),
  foltz: P('Officer Foltz', 1.80, 'm', 'uniform', '#90a0b0'),
  eddie: P('Eddie', 1.78, 'm', 'suit', '#e8a0e0'),
  assistant: P('Chapel assistant', 1.68, 'f', 'dress', '#d0a0c0'),
  valsh: P('Dr. Valsh', 1.80, 'm', 'coat', '#a8d8d8'),
  felix: P('Felix', 1.72, 'm', 'gown', '#b8c8c8'),
  lisa: P('Lisa', 1.68, 'f', 'uniform', '#e0c8a0'),
  valet: P('Valet', 1.78, 'm', 'uniform', '#d8b890'),
  tailor: P('Floyd', 1.70, 'm', 'vest', '#c8b8a8'),
  stephanie: P('Stephanie', 1.70, 'f', 'party', '#a8c8e8'),
  kid: P('Kid', 1.30, 'kid', 'boy girl suit', '#c8d8a8'),
  teen: P('Student', 1.65, 'm', 'school', '#b8c8a8'),
  neeco: P('Neeco', 1.80, 'm', 'casual', '#c8c8a8'),
  minister: P('Minister', 1.80, 'm', 'suit', '#c8c8c8'),
  dealer: P('Dealer', 1.78, 'm', 'vest', '#c8b8b8'),
  pitboss: P('Pit boss', 1.82, 'm', 'suit', '#b8b8c8'),
  oddball: P('Odd man', 1.85, 'heavy', 'tourist', '#c8a8a8'),
  man: P('Man', 1.80, 'm', 'casual tourist gambler worker old guest clerk', '#c0c0c0'),
  woman: P('Woman', 1.68, 'f', 'casual tourist gambler nurse old guest bridesmaid', '#c8c0c0'),
};
// Speakers without a body of their own.
export const VOICES = { narrator: '', singer: 'Singer', crowd: 'Crowd', radio: 'Radio' };
// Generic speakers. Give each one a voice from this pool with {voice=m2} and a label with {as="Cabbie"}.
export const EXTRA_VOICES = words('m1 m2 m3 m4 f1 f2 f3 old_m old_f kid1 kid2 teen1 teen2');
export const nameOf = id => PEOPLE[id]?.name ?? VOICES[id] ?? id;
export const PACK = ['phil', 'stu', 'alan', 'doug'];

// The four friends' knacks, used to gate clues and options.
export const KNACKS = {
  phil: { id: 'charm', label: 'Charm', blurb: 'Talks anyone into anything.' },
  stu: { id: 'deduce', label: 'Deduce', blurb: 'Notices the small print.' },
  alan: { id: 'wild', label: 'Wild idea', blurb: 'Sees what nobody else would.' },
  doug: { id: 'steady', label: 'Steady', blurb: 'Keeps everyone in one piece.' },
};

export const FACES = words('neutral smile grin laugh smirk angry furious scared shocked sad confused disgusted smug tired pained asleep sheepish determined awed');
// Per-body overlays, 0..1.
export const MARKS = words('sweat dirt sunburn bruise bandage cuffs hood shades glasses_off tooth ring satchel carrier bracelet flash');

// ------------------------------------------------------------ motion (js/people)
// clip: { sec, loop, hold, upper, hit }  hit = seconds into the clip when contact happens.
export const CLIPS = {};
const clips = (flags, list) => {
  for (const e of words(list)) {
    const [id, sec, hit] = e.split(/[:,]/);
    CLIPS[id] = { sec: +sec, loop: flags.includes('l'), hold: flags.includes('h'), upper: flags.includes('u'), hit: hit ? +hit : null };
  }
};
// moving
clips('l', 'idle:4 idle_tired:4 idle_nervous:3 idle_cool:4 walk:1.1 walk_tired:1.4 walk_drunk:1.4 walk_back:1.2 jog:0.75 run:0.65 run_panic:0.6 sneak:1.4 crouch:3 limp:1.4 carry_walk:1.2 push:1.4 drag:1.5');
// held poses
clips('l', `talk:4 talk_calm:4 talk_excited:3 talk_angry:3 talk_nervous:3 talk_plead:3 listen:4 arms_crossed:4 hands_hips:4 lean:4
  sit:4 sit_talk:4 sit_slump:4 sit_table:4 sit_eat:3 sit_drive:3 sit_ride:4 sit_floor:4 sit_piano:3 sit_cuffed:3 sit_cheer:1.5
  lie:4 lie_front:4 lie_couch:4 kneel:3 cower:2 hands_up:3 hands_head:3 cuffed:3 phone:4 carry:3 hold_baby:4 rock_baby:2
  search:3 rummage:2 pace:3 read:4 count_cash:2 aim:2 threaten:2 brawl_idle:1.5 dazed:2 sing:3 air_drum:1 dance:1.6 dance_silly:1.2 dance_slow:3
  cheer:1.5 clap:1 cry:3 laugh_loop:2 panic:1.2 measure:3 write:3 deal:2 look_out:4 flex:2 down:2`);
// gestures over any pose
clips('u', `nod:0.8 shake_head:1 shrug:1.2 point:1.2 wave:1.4 beckon:1.2 facepalm:1.6 double_take:1.2 gasp:1 laugh:1.8 sigh:1.6 groan:1.6
  rub_head:1.8 rub_eyes:1.5 drink:2 toast:1.6 shot:1.6 eat:1.8 thumbs_up:1.2 fist_pump:1 high_five:1,0.5 shush:1.2 check_pockets:2
  look_around:2.5 look_wrist:1.5 check_watch:1.2 adjust_glasses:1 shades_on:1 shades_off:1 sniff:1.4 think:2 dismiss:1 plead:1.5
  photo:1.4 flash_cash:1.4 show:1.4 yell:1.4 whisper:1.6 kiss_blow:1.2 salute:1.2 horns:1.2`);
// full body actions
clips('', `use:1 pickup:1.3 reach_high:1.2 press:0.7 open_door:1.2 knock:1.2 give:1.2 take:1 sit_down:1.2 stand_up:1.2 get_up:2 get_up_front:2 wake:2.5
  startle:1 recoil:0.8 trip:1.4 stumble:1 hug:2.5 kiss:2.2 handshake:1.6 shove:0.8,0.35 throw:0.9,0.45 toss_dice:1.2,0.6 catch:0.8,0.4
  swing:0.9,0.4 swing_wild:1.1,0.5 punch:0.6,0.25 haymaker:1,0.5 slap:0.6,0.25 kick:0.8,0.35 tackle:1.2,0.5 grab:0.8,0.4
  dodge_l:0.6 dodge_r:0.6 duck:0.7 hit_face:0.6 hit_gut:0.8 stagger:1.1 zap:1.8 bow:1.6 spin:1.2 jump_joy:1 enter_car:1.4 exit_car:1.4
  peek:1.8 feed:1.4,0.7 slam_table:1,0.4 faint_check:1.5`);
clips('h', 'knockdown:1.2 knocked_out:1.4 fall_front:1.2 collapse:1.8 lie_down:1.8 tackled:1.2 faint:1.6');

// ------------------------------------------------------------ delivery
export const MOODS = words('neutral calm warm tender amused joking deadpan smug sarcastic sheepish awkward earnest excited giddy proud triumphant confused surprised awed annoyed exasperated angry furious scared panicked anxious desperate pleading sad weary pained disgusted suspicious menacing cold determined urgent whispering shouting singing drunk');
export const MOOD_FACE = {
  neutral: 'neutral', calm: 'neutral', warm: 'smile', tender: 'smile', amused: 'smile', joking: 'grin', deadpan: 'neutral', smug: 'smug',
  sarcastic: 'smirk', sheepish: 'sheepish', awkward: 'sheepish', earnest: 'smile', excited: 'grin', giddy: 'laugh', proud: 'smug',
  triumphant: 'grin', confused: 'confused', surprised: 'shocked', awed: 'awed', annoyed: 'angry', exasperated: 'tired', angry: 'angry',
  furious: 'furious', scared: 'scared', panicked: 'scared', anxious: 'scared', desperate: 'sad', pleading: 'sad', sad: 'sad', weary: 'tired',
  pained: 'pained', disgusted: 'disgusted', suspicious: 'confused', menacing: 'angry', cold: 'determined', determined: 'determined',
  urgent: 'determined', whispering: 'neutral', shouting: 'furious', singing: 'smile', drunk: 'grin',
};

// ------------------------------------------------------------ look and surfaces (js/render)
export const LOOKS = words('neutral la_day la_interior desert_day desert_dawn desert_dusk vegas_day vegas_dusk vegas_night villa_day villa_wreck villa_night lobby casino clinical office chapel_day home_day mansion_night flashback cctv golden wedding_night snapshot');
export const SURFACES = words(`asphalt asphalt_worn concrete sidewalk pavers stucco brick sandstone limestone marble marble_dark marble_floor granite terrazzo
  plaster plaster_rough drywall wallpaper damask wood_panel wood_dark wood_light wood_floor parquet ceiling_tile carpet carpet_casino carpet_plush rug
  tile_white tile_pool tile_mosaic terracotta roof_tile linoleum felt velvet linen leather leather_tan leather_black fabric upholstery curtain
  gold brass chrome steel brushed_metal painted_metal rust iron corrugated plastic rubber cardboard paper glass mirror
  sand dirt gravel dry_lake rock grass hedge bark palm_bark foliage water emissive screen car_paint`);
// Ground kinds for footsteps and impacts.
export const GROUNDS = words('hard wood carpet tile dirt grass metal water');

// ------------------------------------------------------------ things (js/props)
// Vehicles: origin on the ground at the centre, nose toward +Z, driver on the left (+X).
export const VEHICLES = {
  classic: { size: [1.85, 1.4, 4.9], seats: [[-0.38, 0.42, -0.15], [0.38, 0.42, -0.15], [-0.38, 0.45, -1.0], [0.38, 0.45, -1.0]], states: words('clean topdown wrecked trashed ruined') },
  cruiser: { size: [1.95, 1.5, 5.3], seats: [[-0.4, 0.5, 0.1], [0.4, 0.5, 0.1], [-0.4, 0.52, -0.85], [0.4, 0.52, -0.85]], states: words('clean dented') },
  suv: { size: [2.05, 1.9, 5.1], seats: [[-0.42, 0.75, 0.3], [0.42, 0.75, 0.3], [-0.42, 0.78, -0.7], [0.42, 0.78, -0.7]], states: words('clean dented') },
  van: { size: [2.0, 2.1, 5.2], seats: [[-0.45, 0.8, 1.0], [0.45, 0.8, 1.0]], states: ['clean'] },
  sedan: { size: [1.85, 1.45, 4.7], seats: [[-0.38, 0.5, 0], [0.38, 0.5, 0]], states: ['clean'] },
  taxi: { size: [1.9, 1.6, 5.1], seats: [[-0.4, 0.5, 0.1]], states: ['clean'] },
  pickup: { size: [2.0, 1.9, 5.6], seats: [[-0.42, 0.8, 0.5]], states: ['clean'] },
  truck: { size: [2.5, 4.0, 16], seats: [[-0.6, 1.8, 6.2]], states: ['clean'] },
  limo: { size: [2.0, 1.5, 8.5], seats: [[-0.4, 0.5, 2.2]], states: ['clean'] },
  luxury: { size: [2.0, 1.5, 5.4], seats: [[-0.4, 0.5, 0]], states: ['clean'] },
  hybrid: { size: [1.75, 1.5, 4.45], seats: [[-0.38, 0.5, 0]], states: ['clean'] },
};
// Creatures move like people but have their own clips.
export const CREATURES = {
  tiger: { size: [0.7, 1.05, 2.4], clips: words('idle walk run stalk sit lie sleep wake roar swipe pounce eat groom') },
  chicken: { size: [0.25, 0.42, 0.4], clips: words('idle walk run peck flap') },
  baby: { size: [0.3, 0.5, 0.3], clips: words('idle happy sleep fuss carried wave clap') },
};
// Hand-held things. Origin at the grip, +Z forward, +Y up.
export const ITEMS = words(`phone keys wallet cash cash_stack card envelope receipt ticket paper clipboard book notepad pen shades camera pager
  bottle beer champagne shot_glass cocktail coffee mug water juice soda pizza almonds steak tongs pepper
  ring ringbox tooth cigar shoes bracelet photo frame cap calendar garment_bag suitcase duffel satchel money_bag chips chip dice cards
  bat crowbar taser cuffs radio flashlight remote jacket pillow bouquet cake_slice tray rope extinguisher candy gum bottle_baby teddy plate glass_wine map lighter marker`);
// Free-standing shared models. Origin at the base centre.
export const MODELS = words('mattress luggage_cart covered_cart statue chair_burnt bottle_pins champagne_bottle bottle_empty pizza_box chips_pile cards_house balloon cone barrier trash_can hydrant slot_machine blackjack_table craps_table piano luggage wedding_chair table_round car_seat stroller high_chair');
// Approximate [width, height, depth] of shared models, used when a thing gives no size.
export const MODEL_SIZE = {
  mattress: [1.5, 0.25, 2], luggage_cart: [0.65, 1.9, 1.15], covered_cart: [0.75, 1.5, 1.6], statue: [1.2, 3, 1.2], chair_burnt: [0.55, 0.95, 0.55],
  bottle_pins: [0.8, 0.3, 0.8], champagne_bottle: [0.1, 0.32, 0.1], bottle_empty: [0.08, 0.28, 0.08], pizza_box: [0.4, 0.05, 0.4], chips_pile: [0.25, 0.1, 0.25],
  cards_house: [0.3, 0.3, 0.15], balloon: [0.35, 1.6, 0.35], cone: [0.35, 0.7, 0.35], barrier: [1.8, 1, 0.5], trash_can: [0.55, 0.95, 0.55], hydrant: [0.4, 0.8, 0.4],
  slot_machine: [0.7, 1.8, 0.7], blackjack_table: [2.6, 0.95, 1.4], craps_table: [1.8, 0.95, 4], piano: [1.6, 1, 2], luggage: [0.5, 0.7, 0.3],
  wedding_chair: [0.45, 0.9, 0.45], table_round: [1.6, 0.76, 1.6], car_seat: [0.45, 0.6, 0.65], stroller: [0.55, 1.05, 0.85], high_chair: [0.5, 1, 0.55],
};

// One-shot effects and lasting emitters.
export const EFFECTS = words('dust puff sparks glass debris splinters paper feathers confetti cash chips splash spill fizz cork flash hit zap exhaust skid pop sparkle');
export const EMITTERS = words('smoke steam dust_motes heat_haze fountain sprinkler siren_lights neon_glow tv_glow flies embers confetti_fall bubbles tumbleweed spotlights');

// ------------------------------------------------------------ sound (js/sound)
export const MUSIC = words('none title roadtrip swagger arrival rooftop morning mystery sneak panic caper chase lounge sentimental menace heist triumph desert race wedding party credits ballad lullaby chant');
// Tempo of each cue in beats per minute. The score is written to these and rhythm games follow them.
export const TEMPO = { title: 96, roadtrip: 124, swagger: 108, arrival: 112, rooftop: 92, morning: 76, mystery: 100, sneak: 104, panic: 140, caper: 120, chase: 150, lounge: 100, sentimental: 72, menace: 84, heist: 116, triumph: 120, desert: 80, race: 156, wedding: 84, party: 120, credits: 116, ballad: 96, lullaby: 80, chant: 112 };
export const AMBIENCE = words('none suburb interior school highway desert gas_station lobby villa corridor rooftop_night rooftop_day pool strip_day strip_night hospital chapel apartment station impound casino mansion garden reception car elevator');
// Held sounds for g.hum(name, { at, vol, rate, load }). Engines and sirens of moving cars play by themselves.
export const HUMS = words('engine siren wind crowd_murmur fountain sprinkler hum tv_static heartbeat tension crane alarm piano_vamp');
export const SOUNDS = words(`knack cheer ui_move ui_ok ui_back ui_no goal clue found photo swap checkpoint win fail tick good perfect miss
  step step_run cloth body_fall whoosh punch slap bonk thud shove grab oof
  door_open door_close door_slam knock doorbell lock elevator phone_ring phone_buzz dial hangup voicemail camera_shutter keys zipper paper cash register
  glass_clink gulp pour cork bottle_break glass_break crunch rummage drawer switch beep buzzer
  engine_start engine_rev horn truck_horn skid crash bump car_door trunk_open trunk_thump siren siren_whoop pa_click
  tiger_growl tiger_roar tiger_snore chicken goat baby_coo baby_fuss baby_laugh
  chips_clack chips_win cards_deal card_flip dice_shake dice_roll slot_spin jackpot crowd_cheer crowd_gasp crowd_laugh applause
  taser zap cuffs bat_hit crowbar_clang splash sizzle piano_chord sting_reveal sting_comic sting_dread heartbeat whoosh_cut riser boom flashbulb`);
