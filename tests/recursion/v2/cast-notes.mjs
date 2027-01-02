// Art notes for recasting Recursion. Facts from the novel are paraphrased and carry page numbers
// in `pages`; everything else is a casting choice consistent with the existing cast and voices.
// `kit` is a first draft in the recipe shape of the kit's cast and attire modules.

const it = (id, hex, o = {}) => ({ id, hex, ...o });
const EU = { european: 1 };

export const PEOPLE = {
  barry: {
    name: 'Barry Sutton', role: 'NYPD detective, grieving father. Lead.', tier: 'hero', sex: 'm', age: 50, height: 1.8,
    about: 'Decent, guarded, worn down by eleven years of grief. Sandy hair going silver and thinning, heavier than he was, bags under the eyes, a drinker\'s redness at the nose. Wears a belted wool trench coat over a jacket.',
    pages: [20, 42, 63, 87, 92, 260, 279], rest: 'tired', style: 'tired',
    kit: { build: { weight: 0.45, belly: 0.45, muscle: 0.1, shoulders: 0.2 }, ancestry: EU, face: { jaw: 0.3, jowls: 0.3, noseWidth: 0.2, browRidge: 0.3, asymmetry: 0.5 },
      skin: { tone: 0.2, redness: 0.45, weathering: 0.5, stubble: 0.35, wrinkles: 0.4 }, eyes: { color: 'grey' }, hair: { color: '#8a6c48' } },
    looks: {
      barry: { age: 50, when: '2018 onward', wear: 'Brown-grey wool trench coat, dark jacket and shirt, charcoal trousers, worn shoes.',
        kit: { attire: { items: [it('trenchcoat', '#5a4c40', { fabric: 'heavywool', opts: { open: true } }), it('shirt_button', '#8c96a0'), it('trousers_suit', '#2a2a2e'), 'shoes_oxford'], hair: { style: 'receding', color: '#8a6c48', grey: 0.45 }, beard: 'stubble', wear: 0.35 } } },
      barry2: { age: 39, when: '2007', wear: 'Casual shirt and jeans, barefoot. About 14 kg lighter, full sandy hair, clear jaw.', pages: [87, 88, 92, 94],
        kit: { build: { weight: 0, belly: 0, muscle: 0.25 }, face: { jowls: -0.2, jaw: 0.45 }, skin: { redness: 0.1, weathering: 0.2, wrinkles: 0.1, stubble: 0.2 },
          attire: { items: [it('shirt_button', '#5a6a80', { opts: { sleeves: 'rolled' } }), it('jeans', '#3a4a66')], hair: { style: 'crop_messy', color: '#8a6c48' } } }, note: 'No shoes: the script mentions his bare feet.' },
      barryw: { age: 51, when: 'Denver and Antarctica', wear: 'Red-orange expedition parka, dark snow trousers, boots, gloves.', pages: [260, 269, 308],
        kit: { attire: { items: [it('parka_down', '#a8402a'), it('trousers_snow', '#2c3038'), 'boots_fur', 'gloves_tactical'], hair: { style: 'receding', color: '#8a6c48', grey: 0.5 }, beard: 'stubble', wear: 0.4 } } },
    },
  },
  helena: {
    name: 'Helena Smith', role: 'Neuroscientist who invents the memory chair. Lead.', tier: 'hero', sex: 'f', age: 38, height: 1.56,
    about: 'Very short and slight, with vivid red hair, bright green eyes and pale Celtic colouring. Kind eyes, fierce focus, little patience for grooming. Grew up on a Colorado farm.',
    pages: [9, 12, 25, 156, 177, 201, 243, 257, 300, 325], rest: 'focus', style: 'upright',
    kit: { build: { weight: -0.2, muscle: 0.1 }, ancestry: EU, face: { cheekbones: 0.4, chin: -0.1, eyeSize: 0.3, noseLength: -0.1, asymmetry: 0.4 },
      skin: { tone: 0.08, undertone: -0.2, freckles: 0.45 }, eyes: { color: 'green' }, hair: { color: '#963a1a' } },
    looks: {
      helena: { age: 38, when: '2007–2009 and the DARPA years', wear: 'Sage hoodie over a T-shirt, jeans, sneakers. Hair to the shoulders.', pages: [9, 25],
        kit: { attire: { items: [it('hoodie', '#5c6a5a'), it('jeans', '#34425c'), 'shoes_sneaker'], hair: { style: 'lob', color: 'copper' }, wear: 0.25 } } },
      marie: { age: 40, when: '2008–2010, in hiding', wear: 'Bartender in the Yukon: dark red flannel, dark jeans, boots, a cap.', pages: [129],
        kit: { attire: { items: [it('shirt_flannel', '#7a2a24'), it('jeans', '#2a2c30'), 'boots_work', it('hat_cap', '#3a3a34')], hair: { style: 'ponytail_low', color: 'copper' }, wear: 0.4 } } },
      helena2: { age: 49, when: '2018, New York', wear: 'Black leather jacket over a grey shirt, dark jeans, boots. Chin-length red hair, often damp from rain.', pages: [156, 177],
        kit: { skin: { wrinkles: 0.3 }, attire: { items: [it('jacket_leather', '#1c1c1e'), it('tshirt', '#6a6a6c'), it('jeans', '#262a34'), 'boots_leather'], hair: { style: 'bob_wavy', color: 'copper', grey: 0.05 }, wear: 0.3 } } },
      helena3: { age: 16, when: '1986', wear: 'Teenager. Plain 1980s sweatshirt, jeans and sneakers, loose red hair.', pages: [235, 237], minor: true,
        kit: { height: 1.54, attire: { items: [it('sweater', '#8a4a7a', { fabric: 'jersey' }), it('jeans', '#4a5c80'), 'shoes_sneaker'], hair: { style: 'shoulder_wavy', color: 'copper' } } } },
      helena4: { age: 49, when: 'The long loops: Arizona, Scotland', wear: 'Sun-faded linen shirt, khaki trousers, hiking boots. Short red hair, a little sun on the skin.', pages: [243],
        kit: { skin: { tan: 0.25, weathering: 0.35, wrinkles: 0.3 }, attire: { items: [it('shirt_button', '#a89878', { fabric: 'linen' }), it('chinos', '#5a5044'), 'boots_work'], hair: { style: 'bob', color: 'copper', grey: 0.1 }, wear: 0.35 } } },
      helena5: { age: 49, when: 'Denver loop; also the Antarctic recording', wear: 'Teal parka and snow trousers. Long hair, half white and half red, in a ponytail. A harder face.', pages: [257, 269],
        kit: { skin: { weathering: 0.45, wrinkles: 0.45 }, face: { cheeks: -0.3 }, attire: { items: [it('parka_down', '#2e5a6a'), it('trousers_snow', '#2c3038'), 'boots_fur'], hair: { style: 'ponytail', color: 'copper', grey: 0.5 } } } },
      helena6: { age: 49, when: 'Maine', wear: 'Gaunt and exhausted. Loose mauve cardigan, dark trousers.', pages: [275],
        kit: { build: { weight: -0.6 }, face: { cheeks: -0.6 }, skin: { tone: 0.06 }, attire: { items: [it('cardigan', '#6a5a7a'), it('tshirt', '#8a8480'), it('trousers_suit', '#30343c'), 'shoes_flat'], hair: { style: 'ponytail_low', color: 'copper', grey: 0.3 } } } },
      helena7: { age: 49, when: 'Epilogue, the original timeline', wear: 'Pilled grey sweater, smudged glasses, longer hair in a practical ponytail.', pages: [325],
        kit: { attire: { items: [it('sweater', '#7a7a7c', { wear: 0.7 }), it('jeans', '#2a2c34'), 'boots_leather', 'glasses_rect'], hair: { style: 'ponytail', color: 'copper', grey: 0.1 } } } },
      helena_old: { age: 68, when: 'Antarctic recording (new look, seen only on screen)', extra: true, wear: 'White hair, a blanket over the shoulders.', pages: [300],
        kit: { attire: { items: [it('cardigan', '#7a6a5a'), it('sweater_turtle', '#4a4e58'), it('trousers_suit', '#3a3a40'), 'shoes_flat'], hair: { style: 'shoulder_wavy', color: 'white' } } } },
    },
  },
  slade: {
    name: 'Marcus Slade', role: 'Billionaire founder, antagonist.', tier: 'hero', sex: 'm', age: 34, height: 1.83,
    about: 'Charismatic and unsettling. Wild dark curly hair, unkempt beard, piercing blue eyes. Dresses like a dropout in jeans and old sweatshirts.',
    pages: [25, 64, 89, 106, 184, 291], rest: 'sly', style: 'proud', speakers: ['slade', 'stranger'],
    kit: { build: 'lean', ancestry: EU, face: { cheekbones: 0.5, length: 0.3, noseBridge: 0.3, eyeOpen: 0.2 }, skin: { tone: 0.18 }, eyes: { color: 'blue' }, hair: { color: '#241a14' } },
    looks: {
      slade: { age: 34, when: '2007–2009, Fawkes Station', wear: 'Faded grey sweatshirt, blue jeans, sneakers. Tousled curls and a scruffy beard.', pages: [25, 89],
        kit: { attire: { items: [it('sweater', '#5a5e64', { fabric: 'jersey', wear: 0.5 }), it('jeans', '#34446a'), 'shoes_sneaker'], hair: { style: 'curls_short', color: 'espresso' }, beard: 'beard_full' } } },
      slade2: { age: 45, when: '2018, Hotel Memory', wear: 'Dark, expensive casual clothes. Long wild beard, intense stare.', pages: [64, 184],
        kit: { attire: { items: [it('sweater_turtle', '#1e2026'), it('trousers_suit', '#1a1a1e'), 'boots_leather'], hair: { style: 'slick_back', color: 'espresso', grey: 0.1 }, beard: 'beard_long' } } },
      slade3: { age: 46, when: 'Captive, and the epilogue', wear: 'Neglected: green sweatshirt, grey sweatpants, tangled hair and ragged beard.', pages: [291],
        kit: { build: { weight: -0.3 }, skin: { weathering: 0.5 }, attire: { items: [it('sweater', '#3e5a3a', { fabric: 'jersey' }), it('joggers', '#4a4a4c'), 'shoes_sneaker'], hair: { style: 'curls_long', color: 'espresso', grey: 0.2 }, beard: 'beard_wild', wear: 0.6, dirt: 0.3 } } },
    },
  },
  julia: {
    name: 'Julia', role: 'Barry\'s ex-wife.', tier: 'hero', sex: 'f', age: 49, height: 1.68,
    about: 'Warm, wry, carries the same loss. Talks with her hands when animated. The novel gives no physical description.', pages: [14, 15, 141], rest: 'warm',
    kit: { build: 'average', ancestry: EU, face: { mouthWidth: 0.3, cheeks: 0.2 }, skin: { tone: 0.22 }, eyes: { color: 'hazel' }, hair: { color: '#5a3a28' } },
    looks: {
      julia: { age: 49, wear: 'Autumn weekend clothes: burgundy sweater under a camel coat.', kit: { attire: { items: [it('coat_wool', '#8a6e50', { opts: { open: true } }), it('sweater', '#7a3a3a'), it('trousers_suit', '#2c2c30'), 'boots_leather'], hair: { style: 'shoulder_wavy', color: 'chestnut', grey: 0.1 } } } },
      julia2: { age: 38, when: '2007', wear: 'Soft blue loungewear at home.', kit: { attire: { items: [it('cardigan', '#6a7a9a'), it('tshirt', '#d8d4cc'), it('joggers', '#6a7a9a'), 'shoes_flat'], hair: { style: 'long_wavy', color: 'chestnut' } } } },
    },
  },
  meghan: {
    name: 'Meghan Sutton', role: 'Barry and Julia\'s daughter.', tier: 'support', sex: 'f', age: 26, height: 1.68, speakers: ['meg', 'megan'],
    about: 'Sharp and affectionate. At fifteen: turquoise sweater, jeans, ponytail, backpack on one shoulder. At twenty-six: polished Manhattan professional.', pages: [17, 72, 84, 136], rest: 'amused',
    kit: { build: 'lean', ancestry: EU, face: { mouthWidth: 0.2, jaw: 0.15 }, skin: { tone: 0.2 }, eyes: { color: 'hazel' }, hair: { color: '#5a3c26' } },
    looks: {
      megan: { age: 26, wear: 'Camel blazer, black top and trousers.', kit: { attire: { items: [it('blazer', '#7a5028'), it('blouse', '#1c1c1e'), it('trousers_suit', '#22242a'), 'shoes_heel'], hair: { style: 'long_wavy', color: 'chestnut' } } } },
      meg: { age: 15, minor: true, wear: 'Turquoise sweater, blue jeans, sneakers, backpack, ponytail.', kit: { height: 1.62, tier: 'support', attire: { items: [it('sweater', '#2a9898'), it('jeans', '#3a4a6a'), it('shoes_sneaker', '#d8d8d8'), 'backpack'], hair: { style: 'ponytail', color: 'chestnut' } } } },
    },
  },
  raj: {
    name: 'Rajesh', role: 'Software engineer on the rig, later at DARPA.', tier: 'support', sex: 'm', age: 34, height: 1.76,
    about: 'Soft-spoken, warm and honest eyes. Eleven years later more assured, clean-shaven, fine features, brown eyes, in a suit with a briefcase.', pages: [35, 197], rest: 'warm',
    kit: { build: 'lean', ancestry: { south_asian: 1 }, face: { chinWidth: -0.2, cheekbones: 0.3 }, skin: { tone: 0.58 }, eyes: { color: 'brown' }, hair: { color: '#15110f' } },
    looks: {
      raj: { age: 34, wear: 'Brown sweater over a shirt, dark chinos.', kit: { attire: { items: [it('sweater', '#6a5a48'), it('chinos', '#2e3038'), 'shoes_oxford'], hair: { style: 'crop_messy', color: 'black' } } } },
      raj2: { age: 45, wear: 'Navy suit, open collar.', kit: { attire: { items: [it('blazer', '#2a3040'), it('shirt_button', '#dfe3e8'), it('trousers_suit', '#2a3040'), 'shoes_oxford'], hair: { style: 'side_part', color: 'black', grey: 0.2 } } } },
    },
  },
  shaw: {
    name: 'John Shaw', role: 'DARPA director.', tier: 'hero', sex: 'm', age: 52, height: 1.98,
    about: 'At least six and a half feet tall, with a grand beard and heavy dark brows that nearly meet.', pages: [200, 201], rest: 'stern', style: 'proud',
    kit: { build: { weight: 0.3, muscle: 0.4, shoulders: 0.5 }, ancestry: EU, skin: { tone: 0.25 }, eyes: { color: 'brown' }, brows: { thickness: 1, density: 1 }, hair: { color: '#2a1e16' } },
    looks: { shaw: { wear: 'Charcoal suit, no tie.', kit: { attire: { items: [it('blazer', '#2c2e34'), it('shirt_button', '#c8ccd4'), it('trousers_suit', '#2c2e34'), 'shoes_oxford'], hair: { style: 'crop', color: 'darkbrown', grey: 0.2 }, beard: 'beard_full' } } } },
  },
  lenore: {
    name: 'Lenore', role: 'Imaging technician.', tier: 'support', sex: 'f', age: 30, height: 1.65, about: 'Reassuring and careful. Not described in the novel.', pages: [40], rest: 'warm',
    kit: { build: 'average', ancestry: { african: 1 }, skin: { tone: 0.75 }, eyes: { color: 'dark' }, hair: { color: '#120e0c' } },
    looks: { lenore: { wear: 'Lab coat over scrubs.', kit: { attire: { items: ['labcoat', it('tshirt', '#3a6a8a'), it('trousers_work', '#3a6a8a', { fabric: 'cotton' }), 'shoes_sneaker'], hair: { style: 'afro_puff', color: 'black' } } } } },
  },
  albert: {
    name: 'Albert Kinney', role: 'Systems theorist.', tier: 'support', sex: 'm', age: 42, height: 1.78, about: 'Meticulously groomed, in a made-to-measure black suit. Dry and cerebral.', pages: [208], rest: 'skeptical', style: 'upright',
    kit: { build: 'lean', ancestry: EU, face: { length: 0.4, noseLength: 0.3 }, skin: { tone: 0.15 }, eyes: { color: 'grey' }, hair: { color: '#3a2c22' } },
    looks: { albert: { wear: 'Bespoke black suit and glasses.', kit: { attire: { outfit: 'business_suit', items: [it('blazer', '#141416'), it('trousers_suit', '#141416'), it('tie', '#3a3a44'), 'glasses_rect'], hair: { style: 'side_part', color: 'darkbrown' } } } } },
  },
  sergei: {
    name: 'Sergei', role: 'Electrical engineer from Moscow.', tier: 'support', sex: 'm', age: 34, height: 1.85, about: 'Strikingly handsome, athletic and competitive.', pages: [35], rest: 'smug',
    kit: { build: 'athletic', ancestry: EU, face: { jaw: 0.5, cheekbones: 0.6 }, skin: { tone: 0.15, stubble: 0.2 }, eyes: { color: 'blue' }, hair: { color: '#6a5238' } },
    looks: { sergei: { wear: 'Fitted dark T-shirt and trousers.', kit: { attire: { items: [it('tshirt', '#2e3440'), it('chinos', '#3a3a3c'), 'shoes_sneaker'], hair: { style: 'crop', color: 'brown' } } } } },
  },
  ann: {
    name: 'Ann Voss Peters', role: 'Investment banker with false memories. Opens the game.', tier: 'hero', sex: 'f', age: 41, height: 1.68,
    about: 'Around forty, in a dark blazer and matching skirt, hair flattened by mist, eyeliner running with tears.', pages: [4, 6], rest: 'sad',
    kit: { build: 'lean', ancestry: EU, skin: { tone: 0.18, makeup: { eyes: 0.5 } }, eyes: { color: 'brown' }, hair: { color: '#3a2a20' } },
    looks: { ann: { wear: 'Dark skirt suit.', kit: { attire: { items: [it('blazer', '#22242c'), it('blouse', '#c8c4bc'), it('skirt_pencil', '#22242c'), 'shoes_heel'], hair: { style: 'lob', color: 'darkbrown' }, wet: 0.3 } } } },
  },
  jee: {
    name: 'Jee-woon Chercover', role: 'Slade\'s recruiter.', tier: 'support', sex: 'm', age: 33, height: 1.77, about: 'Unthreatening, with an over-bright smile. Chinos and a white T-shirt.', pages: [11], rest: 'smug',
    kit: { build: 'average', ancestry: { east_asian: 0.6, european: 0.4 }, skin: { tone: 0.3 }, eyes: { color: 'dark' }, hair: { color: '#15110f' } },
    looks: { jee: { wear: 'White T-shirt, chinos, loafers.', kit: { attire: { items: [it('tshirt', '#e4e4e0'), it('chinos', '#9a8a6c'), it('shoes_oxford', '#4a3424')], hair: { style: 'quiff', color: 'black' } } } } },
  },
  gwen: {
    name: 'Gwen Archer', role: 'Counterterrorism commander, Barry\'s friend.', tier: 'support', sex: 'f', age: 35, height: 1.93,
    about: 'Six foot four, short blond hair, Nordic features, a regal and unintentionally stern face. Off duty in running gear.', pages: [19, 20], rest: 'stern', style: 'upright',
    kit: { build: 'athletic', ancestry: EU, face: { cheekbones: 0.6, jaw: 0.3 }, skin: { tone: 0.12 }, eyes: { color: 'blue' }, hair: { color: '#c0a070' } },
    looks: { gwen: { wear: 'Faded marathon T-shirt and running leggings.', kit: { attire: { items: [it('tshirt', '#5a6470', { wear: 0.5 }), it('leggings', '#1e2024'), 'shoes_sneaker'], hair: { style: 'pixie', color: 'blonde' } } } } },
  },
  timoney: {
    name: 'Timoney Rodriguez', role: 'DARPA operative.', tier: 'support', sex: 'f', age: 26, height: 1.7, about: 'Mid-twenties, black fatigues and boots, tattooed sleeves on both arms, black ponytail.', pages: [201], rest: 'wry',
    kit: { build: 'athletic', ancestry: { latino: 1 }, skin: { tone: 0.45 }, eyes: { color: 'dark' }, hair: { color: '#100c0a' } },
    looks: { timoney: { wear: 'Black fatigues with sleeves pushed up, combat boots.', tattoos: ['forearmL', 'forearmR'], kit: { attire: { items: [it('shirt_combat', '#26282c', { opts: { sleeves: 'rolled' } }), it('trousers_cargo', '#26282c'), 'boots_combat'], hair: { style: 'ponytail', color: 'black' } } } } },
  },
  rachel: {
    name: 'Rachel', role: 'Engineer who builds the chair.', tier: 'extra', sex: 'f', age: 31, height: 1.67, about: 'Not described in the novel.', pages: [39],
    kit: { build: 'average', ancestry: { east_asian: 1 }, skin: { tone: 0.3 }, eyes: { color: 'dark' }, hair: { color: '#15110f' } },
    looks: { rachel: { wear: 'Work shirt and jeans.', kit: { attire: { items: [it('shirt_work', '#4a5a6a'), it('jeans', '#2e3440'), 'boots_work'], hair: { style: 'bun', color: 'black' } } } } },
  },
  dorothy: {
    name: 'Dorothy Smith', role: 'Helena\'s mother.', tier: 'support', sex: 'f', age: 43, height: 1.6,
    about: 'Auburn hair in her prime, with an eighties perm and bangs, jeans and a blouse. At sixty-five, with Alzheimer\'s, she looks far older: thin silver hair, papery skin, spotted but graceful hands.', pages: [114, 133, 239], rest: 'warm',
    kit: { build: 'average', ancestry: EU, face: { cheekbones: 0.3, eyeSize: 0.2 }, skin: { tone: 0.12, freckles: 0.25 }, eyes: { color: 'green' }, hair: { color: '#8a3c1c' } },
    looks: {
      dorothy: { age: 43, when: '1986', wear: 'Button-down blouse, high-waisted jeans, perm with bangs.', kit: { attire: { items: [it('blouse', '#b8a890'), it('jeans', '#3a4a6a'), 'shoes_flat'], hair: { style: 'curls_long', color: 'auburn' } } } },
      dorothy2: { age: 65, when: '2010, looks far older', wear: 'Soft lavender cardigan and slacks. Frail and stooped.', kit: { build: { weight: -0.5 }, skin: { wrinkles: 1, weathering: 0.5 }, face: { jowls: 0.5, cheeks: -0.5 }, attire: { items: [it('cardigan', '#8a8aa0'), it('blouse', '#d8d4cc'), it('trousers_suit', '#6a6a78'), 'shoes_flat'], hair: { style: 'thinning_f', color: 'silver' } } }, style: 'old' },
    },
  },
  joe: {
    name: 'Joe Behrman', role: 'The husband Ann remembers.', tier: 'support', sex: 'm', age: 58, height: 1.8, about: 'Looks older than his licence photo: silver-streaked hair, sun-damaged skin, sagging jowls.', pages: [43], rest: 'worried',
    kit: { build: 'heavy', ancestry: EU, face: { jowls: 0.7 }, skin: { tone: 0.25, weathering: 0.7, tan: 0.3 }, eyes: { color: 'brown' }, hair: { color: '#4a3a2c' } },
    looks: { joe: { wear: 'Slate sweater and slacks.', kit: { attire: { items: [it('sweater', '#4a4e5a'), it('chinos', '#6a6254'), 'shoes_oxford'], hair: { style: 'side_part', color: 'brown', grey: 0.6 } } } } },
  },
  franny: {
    name: 'Franny Behrman', role: 'Joe\'s wife.', tier: 'extra', sex: 'f', age: 54, height: 1.66, about: 'Has aged more gracefully than Joe. Gracious but guarded.', pages: [28, 43],
    kit: { build: 'lean', ancestry: EU, skin: { tone: 0.2 }, eyes: { color: 'blue' }, hair: { color: '#9c968e' } },
    looks: { franny: { wear: 'Taupe knit and trousers.', kit: { attire: { items: [it('sweater', '#8a7a6a'), it('trousers_suit', '#3a3836'), 'shoes_flat'], hair: { style: 'bob', color: 'ash' } } } } },
  },
  vince: {
    name: 'Vince', role: 'Ex-cop working for Slade.', tier: 'support', sex: 'm', age: 42, height: 1.83, about: 'Shaved head, restless watchful eyes, leather jacket, an ornate tattoo around the neck. Eleven years earlier leaner, with a full head of hair and no tattoo.', pages: [45, 63, 96], rest: 'cold', style: 'tense',
    kit: { build: 'muscular', ancestry: EU, face: { jaw: 0.5, browRidge: 0.5 }, skin: { tone: 0.25, weathering: 0.4 }, eyes: { color: 'brown' }, hair: { color: '#2a2018' } },
    looks: {
      vince: { age: 42, wear: 'Black leather jacket, dark jeans.', tattoos: ['neck'], kit: { attire: { items: [it('jacket_leather', '#1c1a1a'), it('tshirt', '#2a2a2a'), it('jeans', '#22242a'), 'boots_work'], hair: 'bald', beard: 'stubble' } } },
      vince2: { age: 31, wear: 'Dressed in black.', kit: { build: 'athletic', attire: { items: [it('tshirt', '#1c1c1e'), it('jeans', '#1e1e22'), 'boots_work'], hair: { style: 'crop', color: 'darkbrown' } } } },
    },
  },
  reed: {
    name: 'Reed King', role: 'Test subject.', tier: 'support', sex: 'm', age: 38, height: 1.88, about: 'Tall, wiry and gaunt, with a fresh name tattoo on the left shoulder. Later in torn jeans and a knit sweater, recovering.', pages: [73, 115], rest: 'worried', style: 'timid',
    kit: { build: { weight: -0.7, muscle: -0.2 }, ancestry: EU, face: { cheeks: -0.7 }, skin: { tone: 0.15, weathering: 0.5 }, eyes: { color: 'hazel' }, hair: { color: '#3a2c22' } },
    looks: { reed: { wear: 'Sleeveless undershirt and worn jeans, so the shoulder tattoo shows.', tattoos: ['shoulderL'], kit: { attire: { items: [it('tank', '#8a8478'), it('jeans', '#3a4250', { wear: 0.7 }), 'shoes_sneaker'], hair: { style: 'crop_messy', color: 'darkbrown' }, beard: 'stubble' } } } },
  },
  tonya: {
    name: 'Tonya', role: 'Bartender at Hotel Memory.', tier: 'support', sex: 'f', age: 34, height: 1.7, about: 'Striking, dark-eyed, with early grey hair pinned up with chopsticks and a name tag.', pages: [61], rest: 'sly',
    kit: { build: 'lean', ancestry: { east_asian: 0.7, european: 0.3 }, skin: { tone: 0.3 }, eyes: { color: 'dark' }, hair: { color: '#98989c' } },
    looks: { tonya: { wear: 'Black bartender\'s waistcoat and shirt.', kit: { attire: { items: [it('waistcoat', '#141416'), it('shirt_button', '#1c1c20'), it('trousers_suit', '#141416'), 'shoes_heel'], hair: { style: 'bun', color: 'silver' } } } } },
  },
  amor: {
    name: 'Amor', role: 'Architect, guest at Hotel Memory.', tier: 'support', sex: 'm', age: 73, height: 1.75, about: 'Early seventies, sparse grey hair, gravely thin, with a cigar.', pages: [61], rest: 'proud', style: 'old',
    kit: { build: { weight: -0.8 }, ancestry: EU, face: { cheeks: -0.8 }, skin: { tone: 0.15 }, eyes: { color: 'grey' }, hair: { color: '#9c9a96' } },
    looks: { amor: { wear: 'Loose brown tweed jacket.', kit: { attire: { items: [it('jacket_tweed', '#6a5a4a'), it('shirt_button', '#d8d0c0'), it('trousers_suit', '#3a3632'), 'shoes_oxford'], hair: { style: 'balding', color: 'grey' } } } } },
  },
  man: {
    name: 'Hotel guest', role: 'Nervous guest at the bar.', tier: 'extra', sex: 'm', age: 48, height: 1.78, about: 'Unremarkable clean-shaven face and tired eyes.', pages: [61], rest: 'worried',
    kit: { build: 'average', ancestry: EU, skin: { tone: 0.2 }, eyes: { color: 'brown' }, hair: { color: '#4a3a2c' } },
    looks: { man: { wear: 'Rumpled business suit.', kit: { attire: { outfit: 'business_suit', colors: { main: '#4a4c50' }, hair: { style: 'side_part', color: 'brown' } } } } },
  },
  dad: {
    name: 'Helena\'s father', role: 'Colorado farmer.', tier: 'support', sex: 'm', age: 45, height: 1.8, about: 'Seen young again in 1986, handsome, with a day\'s stubble, in his recliner.', pages: [238], rest: 'warm',
    kit: { build: 'average', ancestry: EU, skin: { tone: 0.22, weathering: 0.5, stubble: 0.5 }, eyes: { color: 'blue' }, hair: { color: '#6a4a30' } },
    looks: { dad2: { age: 45, when: '1986', wear: 'Red flannel shirt and jeans.', kit: { attire: { items: [it('shirt_flannel', '#8a3a30'), it('jeans', '#3a4660'), 'boots_work'], hair: { style: 'side_part', color: 'brown' }, beard: 'stubble' } } } },
  },
  wilson: {
    name: 'Dr. Wilson', role: 'Physician on the rig.', tier: 'extra', sex: 'm', age: 58, height: 1.8, about: 'Wavy silver hair, wears a headset.', pages: [75],
    kit: { build: 'average', ancestry: EU, skin: { tone: 0.2 }, eyes: { color: 'blue' }, hair: { color: '#a4a29e' } },
    looks: { wilson: { wear: 'Lab coat.', kit: { attire: { outfit: 'scientist', hair: { style: 'crop_messy', color: 'silver' } } } } },
  },
  bmom: {
    name: 'Barry\'s mother', role: 'Grandmother in Queens.', tier: 'extra', sex: 'f', age: 66, height: 1.6, about: 'Sixty-six and fond. Not described.', pages: [123], style: 'old',
    kit: { build: 'average', ancestry: EU, skin: { tone: 0.2 }, eyes: { color: 'grey' }, hair: { color: '#a8a6a4' } },
    looks: { bmom: { wear: 'Blue cardigan.', kit: { attire: { items: [it('cardigan', '#5a6a8a'), it('blouse', '#e0dcd4'), it('skirt_midi', '#4a4a50'), 'shoes_flat', 'glasses_round'], hair: { style: 'curls_short', color: 'grey' } } } } },
  },
  guest: {
    name: 'Hotel guest', role: 'Guest leaving room 825.', tier: 'extra', sex: 'f', age: 50, height: 1.65, about: 'Middle-aged, damp black hair, no makeup, navy hotel robe.', pages: [175],
    kit: { build: 'average', ancestry: { mena: 1 }, skin: { tone: 0.4 }, eyes: { color: 'dark' }, hair: { color: '#141010' } },
    looks: { guest: { wear: 'Navy robe over loungewear.', kit: { attire: { items: [it('coat_wool', '#2a3656', { fabric: 'cotton' }), it('joggers', '#2a3656'), 'sandals'], hair: { style: 'shoulder_straight', color: 'black' } } } } },
  },
  jessica: { name: 'Jessica', role: 'Private security.', tier: 'extra', sex: 'f', age: 34, height: 1.7, about: 'Calm and composed.', pages: [195], kit: { build: 'athletic', ancestry: EU, skin: { tone: 0.2 }, hair: { color: '#4a3424' } },
    looks: { jessica: { wear: 'Dark trouser suit.', kit: { attire: { items: [it('blazer', '#24262c'), it('blouse', '#c8c8c8'), it('trousers_suit', '#24262c'), 'shoes_flat'], hair: { style: 'bun_low', color: 'brown' } } } } } },
  alonzo: { name: 'Alonzo', role: 'Private security.', tier: 'extra', sex: 'm', age: 38, height: 1.85, about: 'Calm and composed.', pages: [195], kit: { build: 'muscular', ancestry: { latino: 1 }, skin: { tone: 0.5 }, hair: { color: '#15110f' } },
    looks: { alonzo: { wear: 'Dark suit.', kit: { attire: { outfit: 'business_suit', colors: { main: '#1e1e22' }, hair: { style: 'buzz', color: 'black' } } } } } },
  guard: { name: 'Night watchman', role: 'Lobby guard.', tier: 'extra', sex: 'm', age: 55, height: 1.78, about: 'Gruff New Yorker.', kit: { build: 'heavy', ancestry: { african: 1 }, skin: { tone: 0.7 } },
    looks: { guard: { wear: 'Security uniform.', kit: { attire: { items: [it('shirt_service', '#3a4a66'), it('trousers_suit', '#1e2230'), 'belt_leather', 'shoes_oxford'], hair: { style: 'coils_short', grey: 0.5 } } } } } },
  cop: { name: 'Officer', role: 'Young patrol officer.', tier: 'extra', sex: 'm', age: 26, height: 1.8, about: 'Earnest patrolman.', pages: [139], kit: { build: 'athletic', ancestry: { latino: 1 }, skin: { tone: 0.45 } },
    looks: { cop: { wear: 'Navy police uniform and cap.', kit: { attire: { items: [it('shirt_service', '#1c2438'), it('trousers_suit', '#1c2438'), 'belt_utility', 'shoes_oxford', it('hat_peaked', '#1c2438')], hair: 'crop' } } } } },
  oldman: { name: 'Conductor', role: 'Elderly rail conductor.', tier: 'extra', sex: 'm', age: 70, height: 1.74, about: 'Courtly, old-fashioned manner.', pages: [55], kit: { build: 'average', ancestry: EU, skin: { tone: 0.2 } },
    looks: { oldman: { wear: 'Navy conductor\'s uniform.', kit: { attire: { items: [it('blazer', '#1e2a44'), it('shirt_button', '#e0e0e0'), 'tie', it('trousers_suit', '#1e2a44'), 'shoes_oxford', it('hat_peaked', '#1e2a44')], hair: { style: 'crop', color: 'white' }, beard: 'moustache' } } } } },
  chief: { name: 'Fire lieutenant', role: 'Fire officer.', tier: 'extra', sex: 'm', age: 50, height: 1.83, about: 'Steady and compassionate.', kit: { build: 'heavy', ancestry: EU, skin: { tone: 0.25, weathering: 0.5 } },
    looks: { chief: { wear: 'Turnout coat.', kit: { attire: { items: [it('jacket_field', '#8a7040', { fabric: 'canvas', trim: '#d8d040' }), it('trousers_work', '#8a7040'), 'boots_work', 'gloves_work'], hair: { style: 'crew', grey: 0.5 }, dirt: 0.4 } } } } },
  soldier: { name: 'Strike team', role: 'Tactical officer.', tier: 'extra', sex: 'm', age: 38, height: 1.83, about: 'Hard and controlled.', kit: { build: 'muscular', ancestry: EU, skin: { tone: 0.25 } },
    looks: { soldier: { wear: 'Dark tactical gear.', kit: { attire: { outfit: 'infantry_modern', colors: { main: '#262a30' } } } } } },
  sec: { name: 'Security guard', role: 'Patrolling guard in stealth sections.', tier: 'extra', sex: 'm', age: 36, height: 1.82, about: 'Silent.', kit: { build: 'athletic', ancestry: { mena: 1 }, skin: { tone: 0.4 } },
    looks: { sec: { wear: 'Black security uniform.', kit: { attire: { items: [it('shirt_service', '#1e2024'), it('trousers_cargo', '#1e2024'), 'belt_utility', 'boots_combat'], hair: 'buzz' } } } } },
  tech: { name: 'Lab technician', role: 'Background extra.', tier: 'extra', sex: 'm', age: 30, height: 1.78, about: 'Silent.', kit: { build: 'average', ancestry: { south_asian: 0.5, european: 0.5 }, skin: { tone: 0.4 } },
    looks: { tech: { wear: 'Lab coat.', kit: { attire: { outfit: 'scientist', hair: 'crop' } } } } },
};

// Looks in core/cast.js that no scene uses.
export const UNUSED = { dad: 'Older version of Helena\'s father; he is only heard on the phone as an adult.' };
