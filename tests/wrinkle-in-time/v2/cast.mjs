#!/usr/bin/env node
// The cast list: what the book says about each character (paraphrased, with PDF page numbers),
// what the shipped game built for them, how long they are on screen, and a draft kit recipe.
//   node tests/wrinkle-in-time/v2/cast.mjs
// Writes inventory/cast.json.
import { statSync } from 'node:fs';
import { mod, testSrc, pack, files, asset, write, isMain, scenes, round } from './lib.mjs';
import { measure } from './screentime.mjs';
import { voiceLines } from './voices.mjs';

const { LOOK, HEIGHT, RADIUS, BODY, SPEAKERS } = { ...(await mod('js/cast.js')), ...(await mod('js/campaign.js')) };
const { buildLayout } = await mod('js/places.js');

const it = (id, hex, fabric, opts) => ({ id, ...(hex && { hex }), ...(fabric && { fabric }), ...(opts && { opts }) });
const EU = { european: 1 };

// `recipe` follows the kit's cast and attire formats. `want` names what those catalogues lack.
// Ages and looks the book leaves open are marked in `assumed`.
const PEOPLE = [
  { id: 'meg', name: 'Meg Murry', roles: ['meg'], speakers: ['meg', 'think'], tier: 'hero', child: true,
    models: { meg: 'default', megnight: 'night', megfur: 'fur' },
    book: { age: 'About 13: newly in high school, the eldest child, younger than Calvin (14).', pages: [1, 2, 3, 8, 9, 126, 174],
      look: 'Plain, awkward girl with glasses and a full set of metal braces. Shaggy mouse-brown hair, recently cut short, curly on one side and straight on the other. A bruise under one eye from a fight on the way home.',
      wears: 'A blouse is the only school garment named, and something with pockets. Barefoot at night. On Ixchel she is given a light garment of pale fur.',
      manner: 'Guarded, stubborn, quick to anger and to tears; pushes her glasses up her nose; fists in pockets.' },
    assumed: 'Eye colour and the cut of her school clothes and nightwear.',
    recipe: { sex: 'f', age: 13, height: 1.52, build: 'slight', ancestry: EU, face: { noseTip: 0.3, mouthWidth: 0.3, chinWidth: -0.2 }, skin: { tone: 0.15, freckles: 0.15 }, eyes: { color: 'brown' }, hair: { color: '#6b5040' },
      attire: { hair: { style: 'shag', hex: '#6b5040' }, items: [it('blouse', '#d8d0c0', 'cotton'), it('cardigan', '#2c4468', 'knit'), it('skirt_pleated', '#4a4650', 'wool'), it('shoes_flat', '#3a2a20'), it('glasses_round', '#3b2418')] },
      costumes: { night: { attire: { hair: { style: 'shag', hex: '#6b5040' }, items: [it('shirt_button', '#a9b6cc', 'cotton'), it('jeans', '#98a6c0', 'cotton'), it('glasses_round', '#3b2418')] } },
        fur: { attire: { hair: { style: 'shag', hex: '#6b5040' }, items: [it('tunic_long', '#cfc6b8', 'fur'), it('trousers_loose', '#b3a898', 'fur'), it('boots_fur', '#9a9084'), it('glasses_round', '#3b2418')] } } } },
    want: ['dental braces', 'bruise under one eye, switchable', 'half-curly unruly bob', 'child flannel pyjamas', 'light pale fur garment for a child'] },
  { id: 'charles', name: 'Charles Wallace Murry', roles: ['cw'], speakers: ['cw', 'taken'], tier: 'hero', child: true,
    models: { charles: 'default', charlespj: 'night' },
    book: { age: '5.', pages: [5, 7, 50, 115, 122, 126, 147],
      look: 'Small and slight, with a soft round face that has kept its baby fullness, sandy-blond hair and clear blue eyes.',
      wears: 'Faded blue footed pyjamas at night. Day clothes are not described.',
      manner: 'Unusually still and grave for his age; hands on hips when indignant; feet dangle well above the floor when seated.',
      possessed: 'Pupils shrink away until the eyes are opaque blue and later seem to roll; cheeks go white; a fixed, alien smile or slack jaw; a jerky, gliding, mechanical walk.' },
    assumed: 'Day clothes.',
    recipe: { sex: 'm', age: 5, height: 1.12, build: 'average', ancestry: EU, face: { cheeks: 0.6, eyeSize: 0.3, width: 0.3 }, skin: { tone: 0.12 }, eyes: { color: 'blue' }, hair: { color: '#a88a60' },
      attire: { hair: { style: 'crop_messy', hex: '#a88a60' }, items: [it('sweater', '#a8432f', 'knit'), it('jeans', '#5a5048', 'wool'), it('shoes_flat', '#3a2a20')] },
      costumes: { night: { attire: { hair: { style: 'crop_messy', hex: '#a88a60' }, items: [it('shirt_button', '#8fa9c9', 'jersey'), it('jeans', '#7f9abb', 'jersey')] } } } },
    want: ['age 5 body and face', 'footed one-piece pyjamas', 'opaque blue eyes at runtime'] },
  { id: 'calvin', name: "Calvin O'Keefe", roles: ['cal'], speakers: ['cal'], tier: 'hero', child: true, models: { calvin: 'default' },
    book: { age: '14, in the eleventh grade.', pages: [26, 27, 34, 157, 158],
      look: 'Very tall and skinny, bony wrists, overgrown orange hair, plenty of freckles, strikingly bright blue eyes and short dark lashes. A huge smile.',
      wears: 'Blue sweater with sleeves too short, worn corduroy trousers three inches above the ankle.',
      manner: 'Lanky, open and warm; restless like a colt when anxious.' },
    recipe: { sex: 'm', age: 14, height: 1.76, build: { weight: -0.9, legLength: 1.06, armLength: 1.05 }, ancestry: EU, face: { length: 0.4, noseLength: 0.3 }, skin: { tone: 0.08, freckles: 0.8 }, eyes: { color: 'blue' }, hair: { color: '#c05a24' },
      attire: { hair: { style: 'crop_messy', hex: '#c05a24' }, wear: 0.5, items: [it('sweater', '#3d64a8', 'knit'), it('jeans', '#7a5a3a', 'twill'), it('shoes_sneaker', '#8a8070')] } },
    want: ['corduroy fabric', 'outgrown sleeves and hems', 'overgrown shaggy crop'] },
  { id: 'whatsit', name: 'Mrs Whatsit', roles: ['whatsit'], speakers: ['whatsit'], tier: 'hero', models: { whatsit: 'default' },
    book: { age: 'Looks very old; claims over two billion years.', pages: [12, 13, 16, 47, 56, 71, 179],
      look: 'Short, plump, shapeless little body. Bright eyes, a soft round bulb of a nose, a small puckered mouth, sparse grey hair in a tidy knot on top.',
      wears: "Bundled like a tramp: rough overcoat with the collar up, a shocking pink stole, four scarves tied round her head (blue-green paisley, red and yellow flowers, gold Liberty print, red and black bandanna), a man's felt hat on top, black rubber boots.",
      manner: 'Mischievous, motherly, surprisingly agile. In the council hall her outline blurs like wet watercolour.' },
    recipe: { sex: 'f', age: 82, height: 1.48, build: { weight: 1, belly: 0.6, legLength: 0.94 }, ancestry: EU, face: { noseWidth: 1, noseTip: 0.8, noseLength: -0.4, mouthWidth: -0.7, width: 0.6 }, skin: { tone: 0.2, redness: 0.4, wrinkles: 0.9 }, eyes: { color: 'hazel' }, hair: { color: '#9a968f' },
      attire: { hair: { style: 'topknot', hex: '#9a968f' }, wear: 0.6, items: [it('coat_wool', '#5e4c3c', 'heavywool'), it('stole', '#ff3d9a', 'knit'), it('headscarf', '#2f5fa8'), it('bandana', '#b02020'), it('hat_fedora', '#4a4038', 'felt'), it('boots_leather', '#121212', 'rubber')] } },
    want: ['several patterned head scarves layered', 'paisley, floral, Liberty and bandanna prints', 'rubber wellington boots', 'watercolour half-materialised state'] },
  { id: 'who', name: 'Mrs Who', roles: ['who'], speakers: ['who'], tier: 'hero', models: { mrswho: 'default' },
    book: { age: 'Unstated; an ancient star in the guise of a little old woman.', pages: [30, 51, 66],
      look: 'Small and plump, beaming, in enormous gleaming spectacles twice the size and thickness of Meg\'s.',
      wears: 'A long white robe sewn from stolen bedsheets.', manner: 'Scholarly and amused; quotes in many languages; sews in a rocking chair.' },
    assumed: 'Apparent age, hair and features.',
    recipe: { sex: 'f', age: 70, height: 1.42, build: { weight: 1, legLength: 0.93 }, ancestry: EU, face: { width: 0.7, cheeks: 0.8 }, skin: { tone: 0.2 }, eyes: { color: 'brown' }, hair: { color: '#8c8680' },
      attire: { hair: { style: 'bob_wavy', hex: '#8c8680' }, items: [it('robe_scholar', '#ece8de', 'cotton'), it('glasses_round', '#2a2430')] } },
    want: ['oversized thick magnifying spectacles, removable', 'robe pieced from bedsheets'] },
  { id: 'which', name: 'Mrs Which', roles: ['which'], speakers: ['which'], tier: 'support', models: { which: 'default' },
    book: { age: 'The eldest of the three stars.', pages: [48, 52, 73, 179],
      look: 'Usually only a silver shimmer. Once, as a joke, she takes the form of a storybook witch: beady eyes, hooked nose, long grey hair, bony hands.',
      wears: 'Black robe, black peaked hat, broomstick.', manner: 'Stern, slow and commanding; seldom fully solid.' },
    recipe: { sex: 'f', age: 85, height: 1.85, build: { weight: -1 }, ancestry: EU, face: { noseHump: 1, noseLength: 1, noseOut: 0.8, chinOut: 1, eyeSize: -0.8, cheeks: -1 }, skin: { tone: 0.2 }, eyes: { color: 'dark' }, hair: { color: '#a0a0a4' },
      attire: { hair: { style: 'long_straight', hex: '#a0a0a4' }, items: [it('robe_wizard', '#17151c', 'wool')] } },
    want: ['pointed witch hat', 'broomstick in hand', 'shimmering half-materialised state'] },
  { id: 'father', name: 'Mr Murry', roles: ['dad'], speakers: ['dad'], tier: 'hero', models: { father: 'default' },
    book: { age: 'Unstated; a physicist with a teenage daughter.', pages: [34, 133, 157, 158],
      look: 'Tall and thin, high forehead, blue eyes. After long captivity his brown hair, the same colour as Meg\'s, is swept back almost to his shoulders and his silky beard is streaked with grey. His usual horn-rimmed glasses are gone.',
      wears: 'Not described beyond being in shirt sleeves on Ixchel.', manner: 'Gentle, weary, inward at first.' },
    assumed: 'Age and clothes.',
    recipe: { sex: 'm', age: 46, height: 1.84, build: { weight: -0.8 }, ancestry: EU, face: { forehead: 0.6, cheeks: -0.7, cheekbones: 0.5 }, skin: { tone: 0.15 }, eyes: { color: 'blue' }, hair: { color: '#6b5040' },
      attire: { hair: { style: 'long_m', hex: '#6b5040', grey: 0.2 }, beard: { style: 'beard_full', grey: 0.35 }, wear: 0.6, items: [it('shirt_button', '#a8a294'), it('trousers_high', '#4c4640', 'wool'), it('shoes_oxford', '#2a2018')] } },
    want: ['Mrs Who\'s spectacles worn in later scenes'] },
  { id: 'mother', name: 'Mrs Murry', roles: ['mom'], speakers: ['mom'], tier: 'hero', models: { mother: 'default' },
    book: { age: 'Unstated; a scientist and mother of four.', pages: [8, 33],
      look: 'Strikingly beautiful: flaming red hair, creamy skin, violet eyes with long dark lashes.', wears: 'Not described.', manner: 'Composed, warm, quietly humorous.' },
    assumed: 'Age, hairstyle and clothes.',
    recipe: { sex: 'f', age: 42, height: 1.7, build: 'lean', ancestry: EU, face: { cheekbones: 0.5, noseWidth: -0.3 }, skin: { tone: 0.08 }, eyes: { color: '#5a4a80' }, hair: { color: '#b5401a' },
      attire: { hair: { style: 'chignon', hex: '#b5401a' }, items: [it('blouse', '#5d7a5a'), it('skirt_a', '#4a4038', 'wool'), it('shoes_flat', '#3a2a20')] } },
    want: ['dressing gown for the midnight scene'] },
  { id: 'redeyes', name: 'The Man with Red Eyes', roles: ['red'], speakers: ['red'], tier: 'hero', models: { redeyes: 'default' },
    book: { age: 'Impossible to tell.', pages: [108, 109, 112, 126],
      look: 'Fiery red eyes and thin, nearly colourless lips. The rest of the face resists being read as young or old, kind or cruel.',
      wears: 'Not described.', manner: 'Always seated on a platform under a pulsing light. His lips never move; his smile is a grimace; he lifts one finger to command.' },
    assumed: 'Build, hair and clothes.',
    recipe: { sex: 'm', age: 45, height: 1.82, build: 'lean', face: { lips: -1, cheekbones: 0.6 }, skin: { tone: 0.2 }, eyes: { color: '#ff2010' }, hair: { color: '#2a2624' },
      attire: { hair: { style: 'slick_back', hex: '#2a2624' }, items: [it('blazer', '#2a2a30'), it('shirt_button', '#3a3a40'), it('trousers_suit', '#2a2a30'), it('shoes_oxford', '#111111')] } },
    want: ['glowing red eyes'] },
  { id: 'medium', name: 'The Happy Medium', roles: ['medium'], speakers: ['medium'], tier: 'support', models: { medium: 'default' },
    book: { age: 'Unstated.', pages: [74, 75, 87], look: 'A jolly, laughing woman.', wears: 'A turban of pale mauve silk and a long flowing gown of purple satin. Holds a crystal ball.', manner: 'Merry, easily moved, fond of people.' },
    assumed: 'Age, build and features.',
    recipe: { sex: 'f', age: 55, height: 1.62, build: 'heavy', ancestry: { mena: 0.5, south_asian: 0.3, european: 0.2 }, face: { width: 0.6, cheeks: 0.5 }, skin: { tone: 0.45 }, eyes: { color: 'brown' }, hair: { color: '#3a2a24' },
      attire: { items: [it('robe_scholar', '#6a2c8c', 'satin')] } },
    want: ['silk turban', 'flowing satin gown'] },
  ...['sandy', 'dennys'].map((id, i) => ({ id, name: i ? 'Dennys Murry' : 'Sandy Murry', roles: [id], speakers: [id], tier: 'support', child: true, models: { [id]: 'default' },
    book: { age: '10, twin brothers.', pages: [2, 4], look: 'Strong, fast and good at games. Nothing else is said.', wears: 'Not described.', manner: 'Easygoing and practical.' },
    assumed: 'Colouring and clothes.',
    recipe: { ...(i ? { base: 'sandy' } : { sex: 'm', age: 10, height: 1.4, build: 'athletic', ancestry: EU, skin: { tone: 0.15, freckles: 0.3 }, eyes: { color: 'blue' }, hair: { color: '#8a5a34' } }),
      attire: { hair: { style: i ? 'side_part' : 'crew', hex: '#8a5a34' }, items: [it('tshirt', i ? '#4f7a48' : '#b8862e'), it('jeans', '#3e4c66'), it('shoes_sneaker', '#d0c8b8')] } } })),
  { id: 'jenkins', name: 'Mr Jenkins', roles: ['jenkins'], speakers: ['jenkins'], tier: 'support', models: { jenkins: 'default' },
    book: { age: 'Unstated.', pages: [20, 21], look: 'The school principal. Not described.', wears: 'Not described.', manner: 'Surface concern over prying curiosity.' }, assumed: 'Everything visible.',
    recipe: { sex: 'm', age: 55, height: 1.76, build: 'stout', ancestry: EU, hair: { color: '#7a746e' }, attire: { outfit: 'business_suit', colors: { main: '#5a5048' }, hair: 'receding', items: ['glasses_rect'] } } },
  { id: 'porter', name: 'Miss Porter', roles: ['porter'], speakers: ['porter'], tier: 'support', models: { porter: 'default' },
    book: { age: 'Unstated.', pages: [1, 20], look: 'A cross teacher. Not described.', wears: 'Not described.', manner: 'Prim and disapproving.' }, assumed: 'Everything visible.',
    recipe: { sex: 'f', age: 52, height: 1.64, build: 'average', ancestry: EU, hair: { color: '#4a3a30' }, attire: { hair: 'bun', items: [it('blouse', '#8a7a9a'), it('cardigan', '#5a5068'), it('skirt_a', '#3a3a48'), it('shoes_heel', '#2a2020')] } } },
  { id: 'paperboy', name: 'The paper boy', roles: ['paperboy'], speakers: ['paperboy'], tier: 'support', child: true, models: { paperboy: 'default' },
    book: { age: "About Calvin's age (14).", pages: [96, 97], look: 'Not described.', wears: 'A bag of rolled papers slung over one shoulder.', manner: 'Rides a slim powered cycle; recites rules anxiously.' }, assumed: 'Looks and clothes.',
    recipe: { sex: 'm', age: 14, height: 1.66, build: 'lean', hair: { color: '#3a302a' }, attire: { hair: 'side_part', items: [it('shirt_button', '#6a6e78'), it('jeans', '#44464c', 'twill'), it('shoes_flat', '#222222'), it('satchel', '#b0a890', 'canvas')] } } },
  { id: 'matron', name: "The boy's mother", roles: ['matron'], speakers: ['matron'], tier: 'support', models: { matron: 'default' },
    book: { age: 'Unstated.', pages: [93, 94, 96], look: 'One of a row of mothers who seem identical, like paper dolls.', wears: 'A printed dress; the prints differ but all look alike.', manner: 'Nervous and brittle; claps in unison with the others.' }, assumed: 'Age and features.',
    recipe: { sex: 'f', age: 34, height: 1.66, build: 'average', hair: { color: '#6a4a30' }, attire: { hair: 'bob_fringe', items: [it('dress_1950s', '#a8a8a8'), it('shoes_flat', '#444444')] } },
    want: ['printed fabric variants'] },
  { id: 'clerk', name: 'The man on the bench', roles: ['clerk'], speakers: ['clerk'], tier: 'support', models: { citizen: 'default' },
    book: { age: 'Unstated.', pages: [104, 105, 107], look: 'Individual features under a shared, commuter-like sameness; faces look sickly in the green marble light.', wears: 'A nondescript business suit; carries a folder of papers in every colour.', manner: 'Fussy and anxious.' }, assumed: 'Age and features.',
    recipe: { sex: 'm', age: 48, height: 1.76, build: 'average', ancestry: { south_asian: 1 }, hair: { color: '#2a2420' }, attire: { outfit: 'business_suit', colors: { main: '#4a4c52' }, hair: 'side_part' } } },
  { id: 'late', name: 'A hurrying man', roles: ['late'], speakers: ['late'], tier: 'extra', models: { citizen: 'default' },
    book: { age: 'Unstated.', pages: [102], look: 'Reminds Meg of the White Rabbit.', wears: 'Not described.', manner: 'Flustered.' }, assumed: 'Everything visible.',
    recipe: { sex: 'm', age: 50, height: 1.7, build: 'slight', ancestry: EU, hair: { color: '#c8c0b0' }, attire: { outfit: 'business_suit', colors: { main: '#6a6c70' }, hair: 'balding' } } },
  { id: 'okeefe', name: "Calvin's mother", roles: [], speakers: [], tier: 'extra', models: { okeefe: 'default' },
    book: { age: 'Unstated; mother of eleven.', pages: [33, 34, 85], look: 'Unkempt, stringy grey hair about her face, upper teeth missing.', wears: 'Not described.', manner: 'Seen for a moment in the crystal, scolding two small children.' }, assumed: 'Age and clothes.',
    recipe: { sex: 'f', age: 50, height: 1.62, build: 'average', ancestry: EU, skin: { tone: 0.15, weathering: 0.6 }, hair: { color: '#8a8680' }, attire: { hair: 'thinning_f', wear: 0.8, dirt: 0.4, items: [it('dress_1940s', '#7a6a58'), it('apron', '#a09888')] } } },
  { id: 'kid', name: 'Camazotz boy', roles: ['boy'], speakers: [], tier: 'extra', child: true, models: { kid: 'default' },
    book: { age: 'About 5 for the boy who drops his ball.', pages: [92, 94, 96], look: 'Children playing in perfect unison; one bounces his ball clumsily.', wears: 'Not described.' }, assumed: 'Looks and clothes.',
    recipe: { sex: 'm', age: 5, height: 1.14, attire: { hair: 'crop', items: [it('shirt_button', '#b0b0b0'), it('jeans', '#6a6a70', 'twill'), it('shoes_flat', '#333333')] } } },
  { id: 'kidgirl', name: 'Camazotz girl', roles: [], speakers: [], tier: 'extra', child: true, models: { kidgirl: 'default' },
    book: { age: 'Unstated.', pages: [92, 93], look: 'Children skipping rope in unison.', wears: 'Not described.' }, assumed: 'Looks and clothes.',
    recipe: { sex: 'f', age: 8, height: 1.27, attire: { hair: 'braids_twin', items: [it('blouse', '#d0d0cc'), it('dress_pinafore', '#a8a8a8'), it('shoes_flat', '#333333')] } } },
  { id: 'citizen', name: 'Camazotz citizens', roles: [], speakers: [], tier: 'crowd', models: { citizen: 'default', citizeness: 'f' },
    book: { age: 'Adults.', pages: [99, 101, 104], look: 'Varied features with an underlying sameness.', wears: 'Nondescript business suits and briefcases.', manner: 'An odd automatic stride, eyes straight ahead.' },
    recipe: { count: 6, age: [25, 60], sex: ['m', 'f'], attire: { outfit: 'business_suit', colors: { main: '#4a4c52' } } }, want: ['briefcase'] },
  { id: 'guard', name: 'Men in dark smocks', roles: ['g1', 'g2'], speakers: [], tier: 'extra', models: { guard: 'default' },
    book: { age: 'Adults.', pages: [110, 114, 118], look: 'Four men.', wears: 'Dark smocks.', manner: 'Move smoothly and swiftly.' },
    recipe: { sex: 'm', age: 32, height: 1.82, build: 'athletic', attire: { hair: 'crop', items: [it('tunic_long', '#2c2c32'), it('trousers_suit', '#26262a'), it('shoes_oxford', '#111111')] } } },
  { id: 'attendant', name: 'Machine attendants', roles: [], speakers: [], tier: 'extra', models: { attendant: 'default' },
    book: { age: 'Adults.', pages: [107], look: 'Not described.', wears: 'White robes.', manner: 'Tend the computing machines and ignore visitors.' },
    recipe: { sex: 'm', age: 35, height: 1.78, ancestry: { east_asian: 0.7, european: 0.3 }, attire: { hair: 'crop', items: [it('robe_scholar', '#e4e4e0', 'cotton')] } } },
];

const BEASTS = [
  { id: 'uriel', name: 'Mrs Whatsit transformed', roles: ['uriel'], speakers: ['uriel'], tier: 'hero', models: { centaur: 'default' },
    book: { pages: [56, 57, 61], look: 'A marble-white body with powerful flanks, horse-like yet unlike a horse, rising into a noble torso, arms and a head like a man\'s but beyond human. Wings unfold from the shoulders, made of rainbow light on water.',
      manner: 'Radiant joy and dignity. Kneels so the children can climb on; carries three riders, Charles in front and Meg in the middle; flies smoothly.' },
    plan: 'centaur', clips: ['idle', 'walk', 'kneel', 'talk', 'takeoff', 'flap', 'glide', 'bank'], sockets: ['seat0', 'seat1', 'seat2'],
    want: ['cast head and torso with lip sync on a quadruped', 'clothed torso', 'iridescent translucent wings', 'cheap flock variant'] },
  { id: 'beast', name: 'Aunt Beast', roles: ['beast'], speakers: ['beast'], tier: 'hero', models: { beast: 'default' },
    book: { pages: [161, 162, 164, 167, 174], look: 'The smallest of the three, yet far taller than a man, upright, covered in soft dull grey fur. Four arms; each hand ends in many long waving tentacles, with more where hair and ears would be. No eyes, only soft indentations.',
      manner: 'Tender and maternal. The voice seems to come from the moving tentacles. Cradles Meg and flings out all four arms in helplessness.' },
    plan: 'biped4', clips: ['idle', 'walk', 'kneel', 'sit', 'talk', 'cradle', 'shrug', 'bow'], want: ['four arms', 'tentacle fingers and crown driven by speech', 'soft fur'] },
  ...[['tall', 'The tallest beast', 'The tallest of the three who find the travellers; grave and commanding.', [162]], ['mid', 'The middle beast', 'One of the three; cautious.', [164]], ['thin', 'A thin beast', 'A tall, thin beast at the council table, curious and wistful.', [178, 179]]]
    .map(([id, name, look, pages]) => ({ id, name, roles: [id], speakers: [id], tier: 'support', models: { beast: id }, base: 'beast', book: { pages, look }, plan: 'biped4', clips: ['idle', 'walk', 'sit', 'talk', 'bow'] })),
  { id: 'it', name: 'IT', roles: ['it'], speakers: ['it'], tier: 'hero', models: { brain: 'default' },
    book: { pages: [146, 147], look: 'A living, disembodied brain on a round dais, oversized just enough to horrify. (The game makes it far larger so it reads across the dome.)', manner: 'Pulses and quivers; the pulse seizes the breath of everyone near.' },
    plan: 'blob', clips: ['pulse', 'quiver'], want: ['anatomical gyri', 'wet membrane over deep subsurface scattering', 'inner glow driven by a pulse value'] },
  { id: 'fort', name: 'Fortinbras', roles: ['fort'], speakers: [], tier: 'support', models: { dog: 'default' },
    book: { pages: [3, 5, 11, 25], look: 'A big black dog, part Llewellyn setter and part greyhound, with a slender dark head.', manner: 'Lies under the table thumping his tail, growls with hackles up, bays, runs ahead.' },
    plan: 'quadruped', clips: ['idle', 'lie', 'sit', 'walk', 'run', 'bark', 'growl'] },
  { id: 'cat', name: 'The kitten', roles: ['cat'], speakers: [], tier: 'extra', models: { cat: 'default' },
    book: { pages: [2, 3, 18], look: 'A fluff of grey kitten with huge eyes.', manner: 'Sleeps curled on the pillow, stretches, yawns.' }, plan: 'quadruped', clips: ['sleep', 'sit', 'stretch', 'walk'] },
];

// What tests/wrinkle-in-time/art/people.py built.
function shipped() {
  const py = testSrc('art/people.py'), out = {};
  const consts = Object.fromEntries([...py.matchAll(/^([A-Z]+) = \{(.*)\}$/gm)].map(m => [m[1], m[2]]));
  const helpers = Object.fromEntries([...py.matchAll(/^def (\w+)\([^)]*\):\n((?:[ \t].*\n)+)/gm)].map(m => [m[1], m[2]]));
  const defs = [...py.matchAll(/@who\ndef (\w+)\(\):(?: (.*)\n|\n((?:[ \t].*\n)+))/g)];
  for (const [, name, one, body] of defs) {
    let b = body || '';
    if (one) { const h = /return (\w+)\(/.exec(one)[1]; b = helpers[h] + one; }
    for (const [k, v] of Object.entries(consts)) if (new RegExp(`\\b${k}\\b`).test(b)) b = `macro${v.slice(v.indexOf('('))}\n` + b;
    for (const h of ['meg_face', 'cw_face']) if (b.includes(h + '(')) b += helpers[h];
    const P = /Person\([^,]+, .*?, ([\d.]+), '(\w+)'/.exec(b) || /extra\(name, .*?, ([\d.]+), '(\w+)'/.exec(b) || /extra\('\w+', .*?, ([\d.]+), '(\w+)'/.exec(b);
    const wear = [...b.matchAll(/s\.wear\('(\w+)'([^\n]*)/g)].map(m => ({ item: m[1], hair: /hair=True/.test(m[2]) || undefined, colors: [...m[2].matchAll(/#[0-9a-f]{6}/g)].map(c => c[0]) }));
    const shells = [...b.matchAll(/s\.(shell|skirt|scarf|hat|boots|stockings|glasses|lenses)\((?:'(\w+)')?([^\n]*)/g)].map(m => ({ kind: m[1], name: m[2], colors: [...m[3].matchAll(/#[0-9a-f]{6}/g)].map(c => c[0]) }));
    for (const m of b.matchAll(/\b(stockings)\(s(?:, '(#\w+)')?/g)) shells.push({ kind: m[1], colors: m[2] ? [m[2]] : [] });
    if (one) shells.push({ kind: 'variant', colors: [...one.matchAll(/#[0-9a-f]{6}/g)].map(c => c[0]) });
    const ages = /\{((?:'(?:baby|child|young|old)': [\d.]+(?:, )?)+)\}/.exec(b)?.[1];
    const dflt = /skin = '(\w+)'/.exec(helpers.smock)?.[1];
    out[name] = { skin: P?.[2] || (one?.includes('smock') ? /'(young_\w+)'/.exec(one)?.[1] || dflt : undefined), makehumanAges: ages && Object.fromEntries([...ages.matchAll(/'(\w+)': ([\d.]+)/g)].map(m => [m[1], +m[2]])),
      hair: wear.filter(w => w.hair).map(({ item, colors }) => ({ item, colors })), clothes: [...wear.filter(w => !w.hair).map(({ item, colors }) => ({ item, colors })), ...shells],
      eyes: /finish_skin\('\w+', '#\w+', '(\w+)'/.exec(b)?.[1] };
  }
  return out;
}

export async function castList() {
  const T = await measure(), lines = voiceLines(), made = shipped();
  const vcast = JSON.parse(testSrc('voice/cast.json'));
  const all = await scenes(), crowd = {};
  const seen = new Set();
  for (const s of all) {
    if (seen.has(s.set + s.look)) continue; seen.add(s.set + s.look);
    const n = {}; for (const c of buildLayout(s.set, s.look).crowd) n[c.model] = (n[c.model] || 0) + 1;
    for (const [m, k] of Object.entries(n)) (crowd[m] ||= {})[s.set] = Math.max(k, crowd[m]?.[s.set] || 0);
  }
  const model = m => { const p = pack(`cast/${m}.bin`); return { model: m, height: round(p.height, 2), gameHeight: HEIGHT[m], radius: RADIUS[m], tris: p.v.tri.length / 3, bones: p.bones.length, expressions: p.expr, marks: p.marks, kb: Math.round((statSync(asset(`cast/${m}.bin`)).size + statSync(asset(`cast/${m}.webp`)).size) / 1024), crowd: crowd[m], ...made[m] }; };
  const entry = (e, kind) => {
    const said = lines.filter(l => e.speakers.includes(l.speaker));
    const present = e.roles.reduce((s, r) => s + (T.roles[r]?.present || 0), 0), speaking = said.reduce((s, l) => s + l.duration, 0);
    const poses = {}; for (const r of e.roles) for (const [p, t] of Object.entries(T.roles[r]?.poses || {})) poses[p] = round((poses[p] || 0) + t, 1);
    const moods = {}; for (const l of said) moods[l.tag] = (moods[l.tag] || 0) + 1;
    const v = vcast[e.speakers[0]];
    return { id: e.id, name: e.name, kind, tier: e.tier, child: !!e.child, roles: e.roles, speakers: e.speakers.map(w => ({ id: w, label: SPEAKERS[w], body: BODY[w] || w })),
      screen: { present: round(present, 1), speaking: round(speaking, 1), lines: said.length, poses, scenes: [...new Set(e.roles.flatMap(r => [...(T.roles[r]?.scenes || [])]))] },
      moods: Object.fromEntries(Object.entries(moods).sort((a, b) => b[1] - a[1])),
      book: e.book, assumed: e.assumed, voice: v && { design: v.design, sex: v.sex },
      shipped: Object.entries(e.models).map(([m, costume]) => ({ costume, ...model(m) })), gameLook: Object.fromEntries(e.roles.filter(r => LOOK[r]).map(r => [r, LOOK[r]])),
      recipe: e.recipe && { tier: e.tier, ...(e.child && { minor: true }), ...e.recipe }, creature: kind === 'creature' ? { plan: e.plan, base: e.base, clips: e.clips, sockets: e.sockets } : undefined, want: e.want };
  };
  const cast = [...PEOPLE.map(e => entry(e, 'human')), ...BEASTS.map(e => entry(e, 'creature'))]
    .sort((a, b) => b.screen.present + b.screen.speaking * 4 - a.screen.present - a.screen.speaking * 4).map((e, i) => ({ rank: i + 1, ...e }));
  const covered = new Set(cast.flatMap(c => c.shipped.map(s => s.model)));
  const missing = files('cast', '.bin').map(f => f.slice(0, -4)).filter(m => !covered.has(m));
  if (missing.length) throw new Error('cast list misses ' + missing);
  return {
    about: 'Cast of A Wrinkle in Time, ranked by screen time. `book` paraphrases the novel and cites PDF pages. `assumed` marks what the novel leaves open. `recipe` is a draft for the kit cast builder; `want` lists what its catalogues lack.',
    rules: ['The leads are children. Keep their stated ages and real child proportions.', 'Children wear plain, modest, age-appropriate clothes.', 'Meg and Calvin are friends. No kisses and no romantic staging.', 'Original designs only: no likeness of any film actor or film costume.'],
    narrator: { speaking: round(lines.filter(l => l.speaker === 'n').reduce((s, l) => s + l.duration, 0), 1), voice: vcast.n.design },
    cast,
  };
}

export async function main() { const c = await castList(); write('cast.json', c); console.log(`cast: ${c.cast.length} entries`); }
if (isMain(import.meta.url)) await main();
