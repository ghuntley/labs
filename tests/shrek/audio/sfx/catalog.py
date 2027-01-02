"""What each recorded sound should be. find.py searches Freesound's CC0 recordings for candidates
and chooses among them by listening; build.py shapes, layers and packs the chosen ones.

R(query, like, len, n, db, **k)
  query  Freesound searches, separated by |
  like   what the result should sound like, for the listener that chooses
  len    longest clip kept, seconds
  n      variants
  db     level against an ordinary effect
  find   (shortest, longest) source recording to look for
  cut    'one' takes the whole sound; 'many' slices separate hits out of a longer recording
  tag    AudioSet labels that confirm it
  no     words in a title or description that rule a recording out
  pitch  semitones applied in build
  under  [(synth layer, gain, delay)] laid beneath
  deep   gain of a copy an octave down; many: stack detuned copies into a crowd
  own    gain of a roar performed in Shrek's voice, laid under the recording
"""


def R(q, like, len=1.0, n=2, db=0, **k): return dict(q=q, like=like, len=len, n=n, db=db, **k)


STEP = dict(len=.4, n=5, db=-9, cut='many', find=(1.5, 40), tag='Walk, footsteps')
SOUNDS = {
    # ------------------------------------------------------------ interface
    'page_turn': R('page turn|turning page book', 'a page of a book being turned', .9, 3, -6),
    'page': R('paper rustle|paper handling', 'a sheet of paper rustling', .7, 3, -8),
    'paper_rip': R('paper rip|paper tear', 'paper being ripped in half', 1.1, 2, -3, tag='Tearing'),

    # ------------------------------------------------------------ movement
    'step.grass': R('footsteps grass|walking on grass', 'footsteps on grass', **STEP),
    'step.dirt': R('footsteps dirt|footsteps gravel', 'footsteps on a dirt path', **STEP),
    'step.mud': R('footsteps mud|walking in mud', 'footsteps squelching in mud', **{**STEP, 'len': .45}),
    'step.stone': R('footsteps stone|footsteps concrete boots', 'footsteps on stone', **STEP),
    'step.wood': R('footsteps wood floor|footsteps wooden', 'footsteps on wooden floorboards', **STEP),
    'step.metal': R('footsteps metal|footsteps metal grate', 'footsteps on metal', **STEP),
    'step.water': R('footsteps water|walking through water', 'footsteps splashing through shallow water', **{**STEP, 'len': .5}),
    'step.leaves': R('footsteps leaves|footsteps forest', 'footsteps crunching on dry leaves', **STEP),
    'step.straw': R('footsteps hay|straw rustle|walking on straw', 'footsteps rustling in straw', **STEP),
    'step.cloth': R('footsteps carpet|footsteps rug', 'soft footsteps on carpet', **{**STEP, 'db': -11}),
    'hoof': R('horse hooves|coconut horse|horse walking', 'horse hooves clopping', .35, 5, -8, cut='many', find=(1.5, 40), tag='Clip-clop|Horse'),
    'hoof.grass': R('horse hooves grass|horse walking dirt', 'horse hooves on soft ground', .35, 4, -9, cut='many', find=(1.5, 40), tag='Clip-clop|Horse'),
    'armor': R('chainmail|armor movement|armour foley', 'metal armour clinking', .5, 4, -14, cut='many', find=(.5, 30)),
    'step_heavy': R('heavy footstep|giant footstep|stomp', 'a heavy stomping footstep', .5, 4, -7, cut='many', find=(.2, 20), pitch=-3, under=[('thump', .6, 0)]),
    'land': R('body landing|jump landing|footstep land', 'someone landing on the ground after a jump', .5, 3, -5),
    'land_heavy': R('heavy thud|heavy impact ground|body fall heavy', 'a very heavy body landing with a thud', 1.0, 2, -1, under=[('sub', .5, 0)]),
    'cloth': R('cloth foley|clothing rustle|fabric movement', 'clothing rustling', .6, 4, -9),
    'whoosh': R('whoosh|swish|swoosh fast', 'a quick whoosh through the air', .6, 4, -5, tag='Whoosh, swoosh, swish'),
    'whoosh_big': R('big whoosh|heavy whoosh|cinematic whoosh', 'a big heavy whoosh', 1.3, 3, -2, tag='Whoosh, swoosh, swish'),

    # ------------------------------------------------------------ fighting
    'punch': R('punch|punch impact|body hit punch', 'a punch impact', .5, 5, 0, tag='Whack, thwack|Slap, smack', under=[('thump', .5, 0)]),
    'slap': R('slap|face slap', 'a slap', .4, 3, -1, tag='Slap, smack'),
    'smack': R('smack|whack|thwack', 'a sharp smack', .5, 3, -1, tag='Whack, thwack|Slap, smack'),
    'bonk': R('bonk|cartoon bonk|frying pan hit', 'a comical bonk on the head', .8, 3, -1, under=[('knock', .5, 0)]),
    'clang': R('metal clang|anvil hit|metal impact', 'a metal clang', 1.2, 4, -2, tag='Clang'),
    'thud': R('thud|dull thud impact', 'a dull heavy thud', .6, 4, -2, tag='Thump, thud'),
    'crash_body': R('body crash|crash impact|body slam', 'a body crashing into things', 1.5, 3, 0, under=[('sub', .4, 0), ('clatter', .4, .05)]),
    'body_fall': R('body fall|bodyfall', 'a body falling to the floor', 1.0, 3, -1, tag='Thump, thud'),
    'squeak': R('squeaky toy|rubber squeak|squeak', 'a rubbery squeak', .6, 3, -6, tag='Squeak'),

    # ------------------------------------------------------------ bodies
    'roar': R('monster roar|ogre roar|beast roar|troll|roar', 'a huge monster roaring', 2.6, 3, 3, tag='Roar|Growling', under=[('sub', .2, 0)], deep=.2, own=.3),
    'roar_small': R('small monster roar|creature roar short|human roar|short roar|lion roar', 'a short creature roar', 1.4, 3, 0, tag='Roar|Growling', own=.3),
    'growl': R('growl|monster growl|bear growl|lion growl|creature growl', 'a low growl', 1.6, 3, -2, tag='Growling|Roar', own=.3),
    'snore': R('snore|snoring', 'someone snoring', 3.0, 3, -6, tag='Snoring', cut='many', find=(1.5, 30)),
    'burp': R('burp|belch', 'a loud burp', 1.6, 4, -1, tag='Burping, eructation', no='monster|zombie'),
    'fart': R('fart', 'a fart', 1.4, 4, -2, tag='Fart'),
    'gulp': R('gulp|swallow', 'a gulp', .7, 3, -4),
    'chomp': R('bite crunch|chomp|eating apple crunch', 'a crunchy bite of food', .8, 3, -3, tag='Biting|Chewing, mastication|Crunch'),
    'slurp': R('slurp|slurping', 'slurping', 1.2, 2, -4),
    'spit': R('spit|spitting', 'someone spitting', .7, 2, -4),
    'sniff': R('sniff|sniffing', 'sniffing', .9, 3, -6, tag='Sniff'),
    'kiss': R('kiss|kissing smack', 'a kiss', .5, 3, -4),
    'whistle': R('human whistle|whistling|wolf whistle', 'a person whistling', 1.3, 2, -6, tag='Whistling'),
    'gasp_crowd': R('crowd gasp|audience gasp', 'a crowd gasping in shock', 2.0, 2, -2, tag='Gasp|Crowd', find=(.5, 15), many=True),
    'laugh_crowd': R('crowd laugh|audience laughter', 'a crowd laughing', 3.5, 3, -2, tag='Laughter|Crowd', find=(1, 30)),
    'cheer': R('crowd cheer|crowd cheering', 'a crowd cheering', 3.5, 3, -1, tag='Cheering|Crowd', find=(1.5, 30)),
    'boo': R('crowd boo|booing', 'a crowd booing', 3.0, 2, -2, tag='Crowd', find=(1, 30)),
    'aww': R('crowd aww|audience aww|aww', 'a crowd going aww', 2.5, 2, -2, find=(.5, 20), many=True),
    'applause': R('applause|clapping crowd', 'applause', 3.5, 2, -3, tag='Applause|Clapping', find=(2, 40)),

    # ------------------------------------------------------------ creatures and fire
    'bray': R('donkey bray|donkey', 'a donkey braying', 2.8, 3, 0, tag='Neigh, whinny|Livestock, farm animals, working animals', find=(.8, 30)),
    'dragon_roar': R('dragon roar|dinosaur roar|t-rex roar', 'an enormous dragon roaring', 3.8, 3, 4, tag='Roar', find=(1.5, 15), pitch=-2, under=[('sub', .4, 0)], deep=.4),
    'dragon_growl': R('dragon growl|monster growl deep|creature growl', 'a huge creature growling deeply', 2.8, 3, 1, tag='Growling|Roar', pitch=-3),
    'dragon_purr': R('cat purr|purring|tiger purr', 'a deep contented purr', 3.0, 2, -1, tag='Purr', find=(2, 60), cut='bed', pitch=-9),
    'dragon_whimper': R('dog whimper|whimper|creature moan', 'a sad whimpering moan', 2.2, 2, -1, tag='Whimper (dog)|Whimper', pitch=-7),
    'wings': R('wings flap|wing flap|dragon wings', 'large wings flapping', 1.2, 3, -2, tag='Flap', cut='many', find=(.4, 20), pitch=-4, under=[('flap', .6, 0)]),
    'fire_breath': R('flamethrower|fire breath|dragon fire', 'a roaring jet of fire', 2.6, 2, 3, tag='Fire', find=(1.2, 30), cut='bed', under=[('blaze', .8, 0)]),
    'fire_whoosh': R('fire whoosh|flame whoosh|fireball', 'a whoosh of fire', 1.6, 3, 0),
    'ignite': R('fire ignite|torch ignite|match strike', 'a flame igniting', 1.2, 3, -3),
    'snuff': R('blow out candle|extinguish fire|fire extinguish hiss', 'a flame being put out', 1.0, 2, -5),
    'sizzle': R('sizzle|sizzling', 'sizzling', 1.8, 2, -6, tag='Sizzle', find=(.8, 40), cut='bed'),
    'sizzle_pan': R('frying pan sizzle|frying eggs|bacon frying', 'food frying in a pan', 2.0, 2, -7, tag='Frying (food)|Sizzle', find=(2, 60), cut='bed'),

    # ------------------------------------------------------------ water
    'splash': R('water splash|splash', 'a splash in water', 1.3, 4, -2, tag='Splash, splatter'),
    'splash_big': R('big splash|large water splash', 'a huge splash in water', 2.4, 2, 1, tag='Splash, splatter'),
    'mud_squelch': R('mud squelch|squelch|slime', 'a wet squelch in mud', .9, 4, -3, tag='Squish'),
    'plop': R('plop|water plop|stone drop water', 'a plop into water', .7, 3, -4),
    'drip': R('water drip|single drip', 'a single water drip', .6, 4, -8, tag='Drip', cut='many', find=(.2, 20)),
    'bubble': R('bubbles|water bubble|mud bubble', 'bubbles gurgling', 1.2, 4, -7, tag='Gurgling', cut='many', find=(.3, 30)),
    'flush': R('toilet flush', 'a toilet flushing', 4.0, 1, -3, tag='Toilet flush', find=(2, 20)),

    # ------------------------------------------------------------ doors and mechanisms
    'door_open': R('wooden door open|door open creak', 'an old wooden door opening', 1.6, 3, -3, tag='Door|Squeak'),
    'door_close': R('wooden door close|door close', 'a wooden door closing', 1.0, 3, -3, tag='Door'),
    'door_slam': R('door slam', 'a door slamming', 1.3, 2, 1, tag='Slam|Door'),
    'door_burst': R('door kick|door break|door burst open', 'a door being kicked open violently', 1.6, 2, 2, tag='Slam|Breaking'),
    'knock': R('knock door|knocking wood', 'knocking on a wooden door', 1.3, 3, -3, tag='Knock'),
    'knock.tap': R('knock door|knocking wood', 'a single knock on a wooden door', .3, 4, -5, tag='Knock', cut='many', find=(.4, 4)),
    'creak': R('wood creak|creaking|floor creak', 'wood creaking', 1.4, 4, -6, tag='Creak|Squeak'),
    'lock_break': R('lock break|padlock break|metal break', 'a metal lock breaking', 1.2, 2, -1),
    'lever': R('lever|lever pull|mechanical lever', 'a heavy lever being pulled', 1.2, 2, -3, tag='Mechanisms'),
    'chain': R('chain|heavy chain|chains', 'heavy chains moving', 1.6, 3, -4, find=(.5, 20), pitch=-5),
    'chain_rattle': R('chain rattle|chains rattling', 'chains rattling', 1.4, 3, -5, find=(.5, 20), pitch=-3),
    'gate': R('iron gate|metal gate|portcullis', 'a heavy iron gate moving', 2.8, 2, -1, find=(1, 20)),
    'crank': R('crank|winch|ratchet', 'a crank or ratchet turning', .7, 3, -5, tag='Ratchet, pawl|Mechanisms', find=(.4, 20), cut='many'),

    # ------------------------------------------------------------ destruction
    'wood_break': R('wood break|wood smash|crate smash', 'wood smashing apart', 1.5, 3, 0, tag='Breaking|Wood|Splinter'),
    'wood_crack': R('wood crack|branch snap|stick break', 'wood cracking', .8, 3, -2, tag='Crack|Splinter'),
    'glass_break': R('glass break|glass shatter', 'glass shattering', 1.8, 3, -1, tag='Shatter|Glass'),
    'stone_break': R('rock break|stone smash|rock impact', 'stone breaking apart', 1.6, 3, 0),
    'crumble': R('rocks falling|debris falling|rubble', 'rocks and debris crumbling', 2.4, 3, -2, find=(1, 20)),
    'rumble': R('earthquake rumble|rumble|low rumble', 'a deep rumbling', 3.5, 2, 0, tag='Rumble', find=(2, 40), cut='bed'),
    'boulder_roll': R('boulder rolling|rock rolling|rockslide', 'a boulder rolling', 3.0, 2, 0, find=(1.5, 30), cut='bed', under=[('rumble_s', .6, 0)]),
    'explosion_small': R('small explosion|explosion', 'a small explosion', 2.4, 2, 2, tag='Explosion|Burst, pop'),
    'thunder': R('thunder|thunder clap', 'a clap of thunder', 5.0, 2, 1, tag='Thunder', find=(3, 30)),

    # ------------------------------------------------------------ props
    'sword_draw': R('sword draw|sword unsheathe', 'a sword being drawn from its sheath', 1.2, 3, -3),
    'sword_clash': R('sword clash|sword hit|sword fight', 'swords clashing', 1.0, 4, -2, tag='Clang'),
    'arrow_shoot': R('bow arrow shoot|arrow release|crossbow', 'an arrow shot from a bow', .8, 3, -3, tag='Arrow', under=[('zip', .5, .03)]),
    'arrow_hit': R('arrow hit|arrow impact', 'an arrow thudding into a target', .7, 3, -3),
    'coins': R('coins|coin drop|coins jingle', 'coins jingling', 1.0, 3, -4, tag='Coin (dropping)'),
    'camera_flash': R('camera flash|old camera|camera shutter', 'an old camera shutter and flash', 1.0, 2, -3, tag='Single-lens reflex camera'),
    'cork': R('cork pop|bottle cork', 'a cork popping out of a bottle', .6, 2, -3),
    'scrub': R('scrubbing|scrub brush', 'scrubbing with a brush', .5, 4, -6, find=(.8, 30), cut='many'),
    'chop': R('chopping|axe chop|knife chop', 'chopping', .6, 4, -3, tag='Chop', cut='many', find=(.2, 20)),

    # ------------------------------------------------------------ magic and nature
    'poof': R('poof|magic poof|puff of smoke', 'a magical puff of smoke', 1.2, 3, -2, under=[('glint', .2, .05)]),
    'bird_song': R('bird song|bird chirp|songbird', 'a songbird singing', 2.2, 4, -7, tag='Bird vocalization, bird call, bird song|Chirp, tweet', cut='many', find=(.8, 40)),
    'croak': R('frog croak|frog', 'a frog croaking', 1.2, 4, -7, tag='Croak|Frog', cut='many', find=(.3, 40)),
    'buzz': R('fly buzzing|bee buzz|insect buzz', 'an insect buzzing', 2.0, 3, -9, tag='Fly, housefly|Buzz|Bee, wasp, etc.', find=(1, 40), cut='bed'),
    'cricket': R('cricket chirp|cricket', 'a cricket chirping', 1.8, 3, -10, tag='Cricket', find=(1, 60), cut='bed'),
}

# Loops that follow emitters in the world.
LOOPS = {
    'loop_fire': R('campfire crackling|fireplace', 'a crackling campfire', 8, 1, -6, tag='Fire|Crackle', find=(10, 180)),
    'loop_torch': R('torch fire|fire burning', 'a burning torch', 6, 1, -10, tag='Fire', find=(8, 180)),
    'loop_falls': R('waterfall', 'a waterfall', 8, 1, -4, tag='Waterfall', find=(10, 180)),
    'loop_fountain': R('fountain|water fountain', 'a splashing fountain', 8, 1, -8, tag='Water', find=(10, 180)),
    'loop_rain': R('rain|steady rain', 'steady rain', 8, 1, -6, tag='Rain', find=(10, 180)),
    'loop_flies': R('flies buzzing|swarm of flies', 'flies buzzing', 6, 1, -12, tag='Fly, housefly|Buzz', find=(6, 120)),
    'loop_roarfire': R('flamethrower|fire roaring|large fire', 'a roaring blaze of fire', 6, 1, -2, tag='Fire', find=(5, 120), mix=[('blaze', .8)]),
    'loop_lava': R('bubbling mud|lava|boiling mud', 'thick bubbling mud', 8, 1, -6, tag='Gurgling|Boiling', find=(8, 180), pitch=-4),
    'loop_steam': R('steam hiss|steam release', 'hissing steam', 6, 1, -12, tag='Steam|Hiss', find=(5, 120)),
    'loop_bubbles': R('bubbling water|cauldron bubbling|boiling water', 'water bubbling', 6, 1, -10, tag='Boiling|Gurgling', find=(6, 180)),
    'loop_drips': R('cave drips|dripping water cave', 'water dripping in a cave', 8, 1, -12, tag='Drip', find=(10, 180)),
}

# Ambience beds. `mix` adds other beds, loops or synthesised layers beneath.
def A(q, like, db=0, **k): return R(q, like, 22, 1, db, **{'find': (25, 150), **k})
AMB = {
    'swamp_day': A('swamp ambience|marsh ambience|wetland birds frogs', 'a swamp in daytime with frogs, insects and birds', tag='Frog|Insect|Bird', mix=[('swamp_night', .5)]),
    'swamp_night': A('swamp night|frogs night|night frogs crickets', 'frogs and crickets at night in a swamp', tag='Frog|Cricket'),
    'cottage': A('fireplace room|cozy fireplace|room tone fireplace', 'a quiet cottage room with a fireplace', -4, tag='Fire', mix=[('loop_fire', .3)]),
    'forest_day': A('forest ambience birds|forest morning', 'a forest in daytime with birdsong', tag='Bird'),
    'forest_night': A('forest night|night forest owl crickets', 'a forest at night with crickets', tag='Cricket|Owl'),
    'meadow': A('meadow ambience|field birds breeze|countryside ambience', 'a sunny meadow with birds and a light breeze', -2, tag='Bird'),
    'wind': A('wind|wind blowing|strong wind', 'wind blowing', -2, tag='Wind', mix=[('breeze', .7)]),
    'village': A('medieval village|village ambience|medieval market', 'a medieval village with distant chatter and activity', -2, find=(20, 150), lp=4000),
    'crowd_small': A('small crowd|crowd murmur|walla', 'a small crowd murmuring', -2, tag='Crowd|Hubbub, speech noise, speech babble', lp=3500),
    'crowd_arena': A('stadium crowd|arena crowd|large crowd cheering', 'a huge excited crowd in an arena', 2, tag='Crowd|Cheering'),
    'crowd_hush': A('crowd murmur quiet|audience murmur|church murmur', 'a hushed crowd murmuring quietly', -6, tag='Crowd|Hubbub, speech noise, speech babble', lp=2500),
    'volcano': A('volcano|lava rumble|earthquake ambience', 'a rumbling volcano with hot wind', 0, tag='Rumble|Eruption', mix=[('drone', .6), ('gust', .3)]),
    'lava': A('lava|bubbling mud|geothermal mud', 'bubbling lava', 0, tag='Gurgling|Boiling', pitch=-3, mix=[('drone', .3)]),
    'windmill': A('windmill|wooden mill creaking|old barn wind', 'inside an old wooden windmill, creaking', -4, find=(15, 150), mix=[('air', .3)]),
    'campfire': A('campfire night|campfire crickets', 'a campfire at night with crickets', -2, tag='Fire|Crackle', mix=[('loop_fire', .6)]),
    'stream': A('stream|brook|creek water', 'a babbling stream', -2, tag='Stream'),
    'sky': A('high wind|wind rushing|skydiving wind', 'rushing wind high in the sky', -1, tag='Wind', mix=[('breeze', .5)]),
    'party': A('party crowd|celebration crowd|festival crowd', 'a lively outdoor party crowd', 0, tag='Crowd|Cheering|Laughter', no='music|dj', lp=5000, mix=[('crowd_arena', .25)]),
}

# Beds made wholly from layers.
BUILT = {
    'dungeon': dict(db=-4, mix=[('drone', .6), ('air', .4), ('loop_drips', .7)]),
    'castle_hall': dict(db=-7, mix=[('air', 1), ('gust', .25), ('loop_torch', .25)]),
    'cathedral': dict(db=-6, mix=[('hall', 1), ('crowd_hush', .35)]),
    'keep': dict(db=-3, mix=[('gust', .8), ('drone', .6), ('loop_drips', .3)]),
    'interior': dict(db=-10, mix=[('air', 1)]),
}

# More AudioSet labels that confirm a recording.
TAGS = {
    'page_turn': 'Rustle|Crumpling, crinkling|Shuffling cards', 'page': 'Rustle|Crumpling, crinkling', 'armor': 'Keys jangling|Jingle, tinkle|Clatter|Rattle',
    'step_heavy': 'Thump, thud|Walk, footsteps|Thunk', 'land': 'Thump, thud|Thunk|Walk, footsteps', 'land_heavy': 'Thump, thud|Boom|Thunk', 'cloth': 'Rustle|Flap|Rub',
    'bonk': 'Thunk|Clang|Boing|Wood block|Whack, thwack', 'crash_body': 'Smash, crash|Thump, thud|Bang',
    'gulp': 'Gargling|Hiccup|Plop', 'slurp': 'Gargling|Gush|Liquid', 'spit': 'Throat clearing|Cough|Plop', 'kiss': 'Plop|Burst, pop', 'aww': 'Crowd|Wail, moan|Sigh',
    'wings': 'Flap|Bird flight, flapping wings|Whoosh, swoosh, swish', 'dragon_roar': 'Roar|Roaring cats (lions, tigers)|Growling', 'roar': 'Roar|Growling|Roaring cats (lions, tigers)|Bellow',
    'dragon_whimper': 'Whimper (dog)|Whimper|Wail, moan|Howl', 'fire_whoosh': 'Whoosh, swoosh, swish|Fire', 'ignite': 'Fire|Crackle|Whoosh, swoosh, swish', 'snuff': 'Hiss|Steam|Sizzle',
    'plop': 'Plop|Drip|Splash, splatter', 'bubble': 'Gurgling|Boiling|Plop', 'door_burst': 'Slam|Breaking|Smash, crash|Bang', 'lock_break': 'Breaking|Clang|Smash, crash|Chink, clink',
    'lever': 'Mechanisms|Ratchet, pawl|Thunk|Creak', 'chain': 'Keys jangling|Rattle|Clatter|Jingle, tinkle', 'chain_rattle': 'Keys jangling|Rattle|Clatter|Jingle, tinkle',
    'gate': 'Creak|Door|Squeak|Clang|Slam', 'crank': 'Ratchet, pawl|Mechanisms|Gears|Pulleys', 'stone_break': 'Breaking|Crushing|Smash, crash|Crunch', 'crumble': 'Crunch|Crushing|Rumble|Clatter',
    'boulder_roll': 'Rumble|Roll|Scrape', 'sword_draw': 'Scrape|Zing|Clang|Whoosh, swoosh, swish', 'arrow_hit': 'Thunk|Thump, thud|Arrow', 'cork': 'Burst, pop|Plop',
    'scrub': 'Rub|Scratch|Scrape|Sanding', 'poof': 'Burst, pop|Whoosh, swoosh, swish|Explosion', 'chop': 'Chop|Chopping (food)', 'coins': 'Coin (dropping)|Jingle, tinkle|Chink, clink',
    'step.mud': 'Squish|Walk, footsteps|Slosh', 'step.water': 'Splash, splatter|Slosh|Water|Walk, footsteps', 'step.leaves': 'Rustling leaves|Crunch|Walk, footsteps|Rustle',
    'step.straw': 'Rustle|Crunch|Walk, footsteps|Rustling leaves', 'step.grass': 'Walk, footsteps|Rustle|Rustling leaves',
    'loop_fountain': 'Water|Trickle, dribble|Pour|Stream', 'loop_roarfire': 'Fire|Rumble|Wind',
    'village': 'Chatter|Crowd|Outside, rural or natural|Livestock, farm animals, working animals|Hubbub, speech noise, speech babble',
    'windmill': 'Creak|Mechanisms|Wind|Gears', 'wind': 'Wind|Rustling leaves',
    'forest_night': 'Cricket|Owl|Insect|Hoot', 'meadow': 'Bird|Outside, rural or natural|Insect',
}
for _n, _t in TAGS.items(): {**SOUNDS, **LOOPS, **AMB}[_n]['tag'] = _t

# Hits start at once; swings keep a short run-up; heavy sounds may keep more bass.
HIT = set('land land_heavy punch slap smack bonk clang thud crash_body body_fall chomp kiss splash splash_big mud_squelch plop drip door_close door_slam door_burst knock lock_break '
          'wood_break wood_crack glass_break stone_break explosion_small sword_clash arrow_shoot arrow_hit cork chop poof spit'.split())
SWING = {'whoosh': .08, 'whoosh_big': .25, 'fire_whoosh': .15, 'wings': .12, 'roar': .15, 'roar_small': .08, 'dragon_roar': .25, 'gasp_crowd': .1, 'thunder': .4, 'ignite': .05}
HEAVY = set('rumble thunder boulder_roll explosion_small dragon_roar dragon_growl dragon_purr roar fire_breath land_heavy volcano lava loop_lava loop_roarfire keep dungeon'.split())

# Recordings chosen by hand where the tagger misjudged them.
PICK = {
    'armor': [770072, 361798], 'step_heavy': [75266, 622737], 'land_heavy': [504626, 389636], 'punch': [104183, 423526, 276600, 390462, 460509],
    'thud': [209012, 209015, 339114, 616295], 'crash_body': [675924, 502553, 447922], 'roar': [344903, 410343, 442561], 'roar_small': [326288, 675443, 132874],
    'growl': [707685, 516829, 763026], 'sniff': [202101, 151218, 445975], 'gasp_crowd': [635110, 324898], 'laugh_crowd': [242244, 507983, 581528],
    'boo': [264378, 619047], 'aww': [124996, 518860], 'bray': [675411, 157763, 759893], 'dragon_roar': [466830, 320345, 504747], 'dragon_growl': [469123, 222523, 368255],
    'fire_breath': [323496, 157616], 'snuff': [242867, 656818], 'wood_break': [66780, 443293, 500901], 'stone_break': [524312, 109360, 711657],
    'door_slam': [164664, 571797], 'door_open': [125957, 125958, 321086], 'drip': [792932, 533146, 166325, 410335], 'lever': [696746, 623712], 'crank': [591528, 395042],
    'step.straw': [542690], 'step.leaves': [420390], 'chomp': [275015, 106392, 364923], 'bonk': [466202, 573047, 529567], 'splash_big': [442773, 583348],
    'mud_squelch': [445109, 536765, 649982, 445117], 'crumble': [389303, 389618, 336023], 'boulder_roll': [558216, 488660], 'explosion_small': [182429, 271979],
    'arrow_shoot': [443832, 384918, 561475], 'arrow_hit': [708223, 534956, 205938], 'gate': [277279, 682776], 'poof': [208111, 512217, 643876], 'chop': [421928, 421929, 536736],
    'loop_rain': [200273], 'loop_roarfire': [363091], 'loop_bubbles': [366110], 'swamp_day': [847253], 'swamp_night': [32655], 'forest_night': [719558], 'meadow': [456766],
    'wind': [156414], 'village': [617585], 'crowd_small': [653920], 'crowd_arena': [160493], 'crowd_hush': [196099], 'volcano': [176589], 'windmill': [345846],
    'campfire': [62487], 'sky': [559095], 'party': [160494], 'loop_torch': [363092],
    'body_fall': [454418, 417994, 346695], 'dragon_whimper': [495661], 'whistle': [151091, 19825], 'sword_clash': [30248, 471095, 547042, 364530], 'door_close': [117614, 216879, 402465],
    'creak': [119837, 502511, 502505, 502504], 'cheer': [346689, 221567, 397434],
    'fire_whoosh': [475879, 267887, 442872], 'wings': [162141, 389634, 240476], 'whoosh': [60013, 372899, 719636, 423799], 'whoosh_big': [877977, 237980, 475135],
    'chain': [370877, 448917, 387240], 'sword_draw': [788532, 107589, 320521], 'slap': [444407, 539163, 522596], 'rumble': [222521, 184313],
}
