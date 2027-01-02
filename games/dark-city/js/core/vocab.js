// Names shared by every part of the game. Providers implement all of these;
// scenes use only these, or additions a provider has documented.

const list = s => s.trim().split(/\s+/);

// ---------------------------------------------------------------- people
// id: [display name, voice, height in metres]
export const CAST = {
  john: ['John Murdoch', 'john', 1.83],
  john_wet: ['John Murdoch', 'john', 1.83], // undershirt and trousers, soaked
  john_shirt: ['John Murdoch', 'john', 1.83], // shirt sleeves, no coat
  john_boy: ['Johnny', 'boy', 1.35],
  john_teen: ['Johnny', 'john', 1.7],
  emma: ['Emma Murdoch', 'emma', 1.68],
  emma_gown: ['Emma Murdoch', 'emma', 1.68],
  emma_robe: ['Emma Murdoch', 'emma', 1.68],
  emma_young: ['Emma', 'emma', 1.68],
  anna: ['Anna', 'emma', 1.68],
  bumstead: ['Inspector Bumstead', 'bumstead', 1.85],
  bumstead_home: ['Inspector Bumstead', 'bumstead', 1.85],
  schreber: ['Dr. Schreber', 'schreber', 1.74],
  schreber_swim: ['Dr. Schreber', 'schreber', 1.74],
  schreber_cage: ['Dr. Schreber', 'schreber', 1.74],
  schreber_vendor: ['Dr. Schreber', 'schreber', 1.74],
  schreber_post: ['Dr. Schreber', 'schreber', 1.74],
  schreber_teacher: ['Dr. Schreber', 'schreber', 1.74],
  schreber_fire: ['Dr. Schreber', 'schreber', 1.74],
  schreber_waiter: ['Dr. Schreber', 'schreber', 1.74],
  hand: ['Mr. Hand', 'hand', 1.86],
  hand_bare: ['Mr. Hand', 'hand', 1.86], // no hat
  book: ['Mr. Book', 'book', 1.78],
  wall: ['Mr. Wall', 'wall', 1.84],
  quick: ['Mr. Quick', 'stranger', 1.8],
  sleep: ['Mr. Sleep', 'sleep', 1.25],
  stranger: ['Stranger', 'stranger', 1.82],
  stranger2: ['Stranger', 'wall', 1.78],
  stranger3: ['Stranger', 'stranger', 1.88],
  walenski: ['Eddie Walenski', 'walenski', 1.8],
  kate: ['Kate Walenski', 'kate', 1.64],
  karl: ['Uncle Karl', 'karl', 1.68],
  karl_young: ['Uncle Karl', 'karl', 1.7],
  may: ['May', 'may', 1.68],
  may_robe: ['May', 'may', 1.68],
  girl: ['Girl', '', 1.15],
  husselbeck: ['Husselbeck', 'husselbeck', 1.78],
  chief: ['Chief Inspector', 'chief', 1.74],
  clerk: ['Desk clerk', 'clerk', 1.72],
  clerk2: ['Desk clerk', 'clerk2', 1.8],
  newsvendor: ['Newsvendor', 'clerk', 1.72],
  cop: ['Officer', 'cop', 1.82],
  cop2: ['Officer', 'man', 1.78],
  cabbie: ['Cabbie', 'cabbie', 1.76],
  waitress: ['Waitress', 'waitress', 1.66],
  jeremy: ['Mr. Goodwin', 'jeremy', 1.78],
  sylvia: ['Mrs. Goodwin', 'sylvia', 1.65],
  jeremy_rich: ['Mr. Goodwin', 'jeremy', 1.78],
  sylvia_rich: ['Mrs. Goodwin', 'sylvia', 1.65],
  jane: ['Jane', '', 1.4],
  matthew: ['Matthew', '', 1.2],
  jane_rich: ['Jane', '', 1.4],
  matthew_rich: ['Matthew', '', 1.2],
  mother: ['Mother', 'woman', 1.66],
  father: ['Father', 'man', 1.82],
  victim: ['', '', 1.66],
  musician: ['Musician', 'man', 1.8],
  sweeper: ['Sweeper', 'man', 1.75],
  man: ['Passer-by', 'man', 1.78],
  man2: ['Passer-by', 'cabbie', 1.8],
  man3: ['Passer-by', 'cop', 1.76],
  woman: ['Passer-by', 'woman', 1.66],
  woman2: ['Passer-by', 'kate', 1.64],
  woman3: ['Passer-by', 'waitress', 1.68],
  bather: ['Bather', 'man', 1.78],
  stray: ['Stray', 'man', 1.8], // multiplayer avatar
  stray2: ['Stray', 'woman', 1.68],
};
export const VOICES = { boy: 'Boy', announcer: 'Announcer', vendor: 'Voice behind the wall', chorus: 'The Strangers' };

// Looping poses and one-shot actions. Unknown names fall back to idle.
export const POSES = list(`idle idle2 nervous listen talk talk2 talkAngry talkSad talkNervous armsCrossed handsHips think
  sit sitTalk sitTable sitSlump sitDrive sitGround sitBath sitWheelchair kneel crouch lie lieSide lieStrapped recline
  sleepStand sleepSlump sleepWall leanWall leanRail cower handsUp aim aimRifle holdPhone holdUp read write work playAccordion sing playPiano playBass playGuitar playDrums
  tune tuneUp tuneStrain tunePush command float floatTune hover hang climb row swim tread carried carryBody embrace kiss grapple hostage
  dazed stagger caged sweep smoke drink examine`);
export const ACTS = list(`nod shake shrug wave point gasp recoil startle laugh sigh facepalm reach pickUp give knock openDoor push pull
  punch stab slash shove hit hitHeavy knockdown getUp wake collapse fallBack jump land vault climbUp throw shoot
  tuneBurst tuneLift tuneThrow tuneSlam inject injectSelf tear pry smash hug turnLook lookAround stumble`);
export const GAITS = list('walk walkSlow walkFast run sprint sneak limp glide stagger carry');

// Moods direct the voice and set the face.
export const MOODS = list(`calm flat curious earnest warm hopeful relieved smile amused playful wry smug joy tender whisper wistful sad weary guilty
  pleading grief pain firm stern cold menace defiant irritated angry furious contempt bitter anxious tense urgent fear panic surprise awe proud solemn
  confused eerie manic`);

// ---------------------------------------------------------------- world
export const LOOKS = list(`night rain midnight alley interior dim warm club office bath lab underworld subway aquarium memory flashback
  dawn day space void rooftop dream`);
export const MATERIALS = list(`brick brickDark brickPainted stone limestone concrete plaster plasterWorn wallpaper wallpaper2 damask wood woodDark woodPainted
  floorboards parquet paneling marble tile tileGreen tileWhite checker terrazzo linoleum carpet carpetWorn asphalt cobble paving roof gravel
  iron steel brass copper chrome rust corrugated painted enamel leather fabric velvet curtain paper porcelain rubber glass glassFrosted mirror
  sand rock dirt bark foliage alienMetal alienStone`);
export const DECALS = list(`crack stain leak soot grime scuff poster newspaper puddle oil manhole spiral scrawl blood smear footprints leaves papers chalk`);

export const STYLES = list('tenement deco gothic victorian warehouse hotel office brownstone mansion theatre industrial spire chimney');

// Shared props. Sizes in metres [w, h, d]; origin at base centre, front faces +Z.
export const PROPS = {
  // furniture
  bed: [1.5, 1.0, 2.1], bedSingle: [1.0, 0.9, 2.0], nightstand: [0.5, 0.65, 0.4], wardrobe: [1.2, 2.0, 0.6], dresser: [1.1, 0.9, 0.5],
  vanity: [1.1, 1.6, 0.5], chair: [0.45, 0.9, 0.5], armchair: [0.85, 0.95, 0.85], sofa: [1.9, 0.85, 0.85], table: [1.4, 0.76, 0.9],
  tableRound: [0.8, 0.76, 0.8], tableLong: [3.2, 0.76, 1.1], desk: [1.5, 0.76, 0.8], deskChair: [0.6, 1.0, 0.6], stool: [0.4, 0.75, 0.4],
  bench: [1.6, 0.85, 0.6], benchPlain: [1.6, 0.45, 0.4], bookshelf: [1.0, 2.0, 0.35], cabinet: [1.2, 1.8, 0.45], filing: [0.45, 1.35, 0.65],
  sideboard: [1.6, 0.95, 0.5], coffeeTable: [1.0, 0.45, 0.55], screen: [1.5, 1.7, 0.3], coatRack: [0.5, 1.8, 0.5], rug: [2.4, 0.02, 1.7],
  fireplace: [1.6, 1.3, 0.5], stove: [0.7, 0.9, 0.65], fridge: [0.7, 1.6, 0.7], counter: [2.0, 0.9, 0.6], bar: [4.0, 1.1, 0.7],
  reception: [3.0, 1.1, 0.8], booth: [1.4, 1.1, 1.6], piano: [1.5, 1.0, 1.8], wheelchair: [0.65, 0.95, 0.9],
  // bathroom
  bathtub: [0.8, 0.6, 1.7], sink: [0.6, 0.9, 0.5], toilet: [0.45, 0.8, 0.7], wallMirror: [0.6, 0.8, 0.04], locker: [1.2, 1.9, 0.5],
  // lights
  bulb: [0.3, 0.6, 0.3], lampTable: [0.35, 0.55, 0.35], lampFloor: [0.45, 1.6, 0.45], lampDesk: [0.3, 0.4, 0.25], chandelier: [1.1, 1.0, 1.1],
  sconce: [0.2, 0.35, 0.2], ceilingLamp: [0.5, 0.5, 0.5],
  // architecture
  door: [1.0, 2.15, 0.12], doorGlass: [1.0, 2.15, 0.12], doorDouble: [1.8, 2.4, 0.14], doorCell: [1.0, 2.15, 0.1], window: [1.1, 1.6, 0.15],
  windowBlinds: [1.1, 1.6, 0.18], curtains: [1.8, 2.6, 0.2], radiator: [0.9, 0.65, 0.2], stairs: [1.2, 3.0, 4.0], railing: [2.0, 1.0, 0.08],
  pillar: [0.6, 3.5, 0.6], elevator: [1.6, 2.4, 0.3], phoneBooth: [0.95, 2.3, 0.95], beads: [1.0, 2.1, 0.05],
  // small things
  phone: [0.2, 0.15, 0.25], radio: [0.4, 0.28, 0.2], clockWall: [0.4, 0.4, 0.08], clockGrand: [0.55, 2.1, 0.35], typewriter: [0.4, 0.2, 0.35],
  suitcase: [0.65, 0.45, 0.22], fishbowl: [0.28, 0.26, 0.28], books: [0.3, 0.2, 0.22], papers: [0.35, 0.06, 0.28], files: [0.35, 0.25, 0.3],
  frame: [0.6, 0.75, 0.04], photo: [0.18, 0.22, 0.1], bottle: [0.09, 0.3, 0.09], cup: [0.12, 0.1, 0.1], plate: [0.26, 0.03, 0.26],
  ashtray: [0.15, 0.04, 0.15], vase: [0.2, 0.4, 0.2], plant: [0.6, 1.2, 0.6], crate: [0.8, 0.7, 0.6], barrel: [0.6, 0.9, 0.6],
  boxes: [0.8, 0.9, 0.6], trash: [0.55, 0.85, 0.55], bucket: [0.32, 0.32, 0.32], teddy: [0.25, 0.3, 0.2], accordion: [0.45, 0.42, 0.25],
  projector: [0.25, 0.25, 0.4], microphone: [0.3, 1.6, 0.3], sheet: [1.0, 0.3, 1.9], shoes: [0.25, 0.12, 0.3], clothes: [0.5, 0.15, 0.4],
  doctorBag: [0.45, 0.3, 0.22], vials: [0.4, 0.2, 0.15], glassware: [0.8, 0.5, 0.4], mousetrap: [0.1, 0.03, 0.06], fan: [0.35, 0.45, 0.3],
  // underworld
  slab: [0.9, 0.95, 2.1], lever: [0.5, 1.3, 0.4], workbench: [2.4, 0.95, 0.9], podium: [0.8, 1.2, 0.6], gear: [2.0, 2.0, 0.3],
  pipe: [0.3, 3.0, 0.3], vialShelf: [2.0, 2.6, 0.4],
};
// Things held in a hand. Origin at the grip, +Z along the object, +Y up.
export const HELD = list(`knife revolver shotgun cane syringe postcard wallet key card book notebook photo papers cup cigarette phone suitcase doctorBag
  crowbar pipe accordion clipboard flashlight bottle oar teddy map magnifier umbrella briefcase broom`);

// ---------------------------------------------------------------- effects
export const FX = list(`ripple pulse shockwave spiral burst sparks dust debris rubble splinters glassShatter glassDust splash droplets steamPuff
  muzzle smokePuff embers flash memoryFlash imprint alienGlimpsed alienDeath crumble riseDust impact tuneHit tuneShieldHit explosion arc grit tuneFail paper`);
export const EMITTERS = list(`steam smoke mist motes rain drips fire embersRise bubbles caustics sparksLoop spiralAura tuneAura haze ash
  seaSpray dustFall pour cigarette`);

// ---------------------------------------------------------------- sound
export const MUSIC = list(`title dread mystery noir sorrow tension chase wonder tuning underworld investigation romance memory revelation
  battle triumph dawn club club2 accordion silence`);
export const AMBIENCE = list(`street rain alley room hotel club office bath lab underworld subway train aquarium river canal rooftop car
  frozen space beach sea memory silence`);
export const SFX = list(`step stepWood stepTile stepMetal stepWater stepGravel door doorClose doorSlam doorLocked knock creak elevator phoneRing phonePick
  clockTick clockChime clockStop switchThrow machineStart machineStop rumble grind groan rise sink fuse crash collapse
  tuneStart tuneCharge tuneRelease tunePush tuneFail tuneDoor tuneLift tuneShield clash ripple
  glassBreak glassDust woodBreak brickHit crowbar splash drip pour waterRush wave
  gunshot punch stab whoosh thud bodyFall gasp click hiss alienSqueal alienClick inject paper page keys coins latch
  carStart carDoor brakes horn trainPass trainStop trainDoor projector slide radioOn buzzer thunder wind
  uiMove uiOk uiBack clue found heartbeat sting whooshMemory fireIgnite
  stepSoft land cloth phoneHang phoneDial unlock shopBell cellDoor drawer suitcase cup scribble squeak whistle match tear beads applause cameraFlash settle debris bellToll impact riser tuneHover knife breath splashBig slosh oar trainHorn clockStart clockTickBig bucket deskBell transform beat beatAcc`);
