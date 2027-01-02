// What stands in the world for lore, clues and crafts, and how a craft is acted out.
// The categories in the data are broad, so the wording decides.

const WILD = new Set(['plains', 'chasm', 'wilds', 'battlefield', 'shore', 'depths']);
const OTHER = new Set(['shadesmar', 'vision', 'sky']);
const TOWN = new Set(['warcamp', 'village', 'city', 'market']);
const ROOMS = new Set(['palace', 'library', 'chamber', 'tavern']);
const low = s => (s || '').toLowerCase().replace(/’/g, "'");
const PEOPLE = /\b(man|woman|men|women|officers?|watchers?|figures?|companions|cultists|scribes|residents|initiate|cult|ardents?|guards?|guardsmen|soldiers|warriors|patrol|sentries|recruits|merchants|traders|barkeep|crews?|crowd|delegates|refugees|haulers|shardbearers|pursuers|force|army|faction)\b/;

// Small things that lore may lie about as, when its title names one.
const NAMED = {
  book: /book|tome|journal|notebook|codex|volume|folio|memoir|account|histor|writings|the way of kings|words of radiance/,
  scroll: /letter|note|scroll|report|message|map|sketch|drawing|record|writ|diagram|ledger|page|document|orders|proclamation|glyphward/,
  gem: /gem|crystal|ruby|sapphire|emerald|topaz|garnet|diamond|amethyst|heliodor|zircon|smokestone|polestone|king's drop/,
  spheres: /sphere|broam|chips?\b|money|coin/,
  fabrial: /fabrial|spanreed|soulcaster|conjoin|rial\b|device|clock|half-shard/,
  food: /food|stew|wine|bread|feast|meal|ration|fruit|lavis|tallew|curry|chouta|pancake|tea\b|cook|jam|soup/,
  clothing: /coat|dress|havah|uniform|cloth|cloak|boots|fashion|attire|disguise|mask|glove|sleeve|girth/,
  jewelry: /ring\b|chain|necklace|jewel|bracelet|circlet|crown|pendant/,
  plant: /plant|rockbud|weed|vine|tree|flower|bloom|bark|moss|grass|fern|garden|farm|crop|seed|leaf|leaves/,
  rock: /\brocks?\b|stone\b|stones\b|marble|granite|boulder/,
};

/**
 * The model that stands for a piece of lore or a clue. Large things appear only
 * when the name and the place both suit them. 'glow' marks something that is
 * only seen, heard or remembered.
 */
export function token(kind, name = '', env = '', clue = false) {
  const t = low(name), room = ROOMS.has(env), field = WILD.has(env) || TOWN.has(env), hall = room || env === 'tower', none = 'glow';
  if (env === 'sky') return none;
  if (clue && PEOPLE.test(t) && kind !== 'body' && kind !== 'statue') return none;
  switch (kind) {
    case 'door': return /tent/.test(t) && field ? 'tent' : none;
    case 'statue':
      if (/missing/.test(t)) return none;
      if (/model|fragment/.test(t)) return /fragment/.test(t) ? 'rock' : none;
      if (/statue|sculpt|monument|idol|effig/.test(t) && env !== 'ship') return 'statue';
      if (clue && /sentinel|sentr|creature|soldier|shardbearer/.test(t) && OTHER.has(env)) return 'statue';
      return clue && /ruin/.test(t) && field ? 'ruin' : none;
    case 'banner': return /banner|flag|standard|pennant/.test(t) && !room && env !== 'ship' && !OTHER.has(env) ? 'banner' : none;
    case 'weapon':
      if (/\brack\b|armou?ry|arsenal|weapons|practice swords|guard post|barrels of swords/.test(t) && !OTHER.has(env)) return 'weapon';
      if (!clue) return none;
      return /shardblade|honorblade|\bblades?\b/.test(t) ? 'shardblade' : /sword|sheath/.test(t) ? 'sword' : /knife|dagger|razor|dart/.test(t) ? 'knife' : /spear|pike|harpoon|lance/.test(t) ? 'spear'
        : /\bbow\b|arrow/.test(t) ? 'bow' : /shield/.test(t) ? 'shield' : /\baxe\b/.test(t) ? 'axe' : /hammer|cudgel|mace/.test(t) ? 'mace' : /plate|armou?r|gear/.test(t) ? 'shield' : /report|writing|note/.test(t) ? 'scroll' : none;
    case 'map': return /\bmaps?\b|chart|atlas/.test(t) ? (hall || env === 'warcamp' ? 'map' : clue ? 'scroll' : none) : clue && /report|note|request/.test(t) ? 'scroll' : none;
    case 'fire':
      if (OTHER.has(env) || /burn marks|cold hearth|unlit|burned|spren|behind the mask/.test(t) || (!clue && !/brazier|campfire|cookfire|cook fire/.test(t))) return none;
      if (/brazier|incense|hearth/.test(t)) return 'brazier';
      if (/\bpot\b/.test(t)) return 'cauldron';
      if (/\bfire\b|campfire|cookfire|smou?lder|flame|\bcamp\b/.test(t) && !/candle/.test(t)) return field ? 'fire' : hall ? 'brazier' : none;
      return none;
    case 'pool': return /basin|cistern|\bwell\b|fountain|\bpool\b/.test(t) && (hall || TOWN.has(env)) ? 'pool' : none;
    case 'cage': return (clue ? /\bcaged?\b|chicken|skyeel|larkin|whitespine/ : /\bcaged?\b/).test(t) && !/sphere/.test(t) && !OTHER.has(env) ? 'cage' : none;
    case 'instrument': return /flute|enthir|drum|lyre|harp|instruments/.test(t) && !/surgic/.test(t) ? 'instrument' : /thermo|lens|instrument/.test(t) && clue ? 'fabrial' : none;
    case 'furniture':
      if (/throne/.test(t)) return room ? 'throne' : none;
      if (/chair|stool|seats?\b/.test(t) && clue && !/design/.test(t)) return hall ? 'chair' : none;
      if (/table|desk|hutch|workstation/.test(t)) return hall ? 'table' : none;
      if (/\brugs?\b|carpet|\bmats\b/.test(t)) return room ? 'rug' : none;
      return clue && /cupboard|dresser|furniture/.test(t) ? 'furniture' : none;
    case 'crate':
      if (clue && /wagon|sledge|\bcart\b/.test(t) && field) return 'cart';
      if (clue && /barrel|churn/.test(t)) return 'barrel';
      if (clue && /bridge|plank|driftwood/.test(t) && field) return 'lumber';
      if (/cube/.test(t)) return 'fabrial';
      if ((clue ? /crate|\bbox|trunk|chest|suppl|cargo|stores|goods|basket|barricade|salvage|\bpack\b|belongings|reserves|wood|poles/ : /crate|\btrunk\b|supplies|cargo/).test(t)) return 'crate';
      return none;
    case 'bones': return (clue ? /remains|carapace|skull|shell|husk|bone/.test(t) : WILD.has(env) && /bone|skull|carapace|husk|fossil|remains|chasmfiend/.test(t)) ? 'bones' : none;
    case 'body': return clue && /fallen|dead|corpse|slumped|body|husk/.test(t) && !room ? 'body' : none;
    case 'rock':
      if (clue && /boulder|mound|ridge|fallen thunderclast/.test(t) && WILD.has(env)) return 'boulder';
      if (clue) return /wall|ceiling|floor|view|cliff|hillside|plateau|plain|roofs|building|pillar|windblade|foundation|palisade|ward\b|grounded|ripples|strata/.test(t) ? none : 'rock';
      break;
    case 'plant':
      if (clue) return /frillbloom/.test(t) ? 'frillbloom' : /rockbud/.test(t) ? 'rockbud' : /crystal/.test(t) ? 'crystals' : 'plant';
      if (room) return none;
      break;
    case 'glyph': return clue ? (/note|records/.test(t) ? 'scroll' : 'glyph') : /glyph|sigil|symbol|prayer|mosaic|inscription/.test(t) ? 'glyph' : none;
    case 'fabrial': if (clue && /spanreed/.test(t)) return 'spanreed'; break;
    case 'book': if (clue && /shelves/.test(t) && hall) return 'shelf'; break;
  }
  if (!NAMED[kind]) return none;
  if (clue) return /empty air|missing/.test(t) ? none : kind;
  return NAMED[kind].test(t) ? kind : none;
}

/** What the hero works at in a craft done alone: a model, or 'glow' when the work is in the mind or the hand. */
export function workbench(b, env = '') {
  const t = low(b.obj), room = ROOMS.has(env) || env === 'tower', field = WILD.has(env) || TOWN.has(env);
  if (/spanreed/.test(t)) return 'spanreed';
  if (/\bfire\b/.test(t) && field) return 'fire';
  if (/burn a prayer/.test(t)) return 'brazier';
  switch (b.skill) {
    case 'heal': return /knobweed/.test(t) ? 'plant' : /support group|teach/.test(t) ? 'glow' : field ? 'bedroll' : room ? 'cot' : 'glow';
    case 'fabrial': return /oathgate|realms|purge/.test(t) ? 'glow' : /platform/.test(t) ? 'lumber' : 'fabrial';
    case 'sketch': return /glyphward/.test(t) ? 'glyph' : /shalebark/.test(t) ? 'shalebark' : /garden/.test(t) ? 'planter' : /hiding place/.test(t) ? 'table' : room ? 'desk' : 'book';
    case 'study': return /adhesion|recite|language|rehearse|experiments/.test(t) ? 'glow' : /cube|measure/.test(t) ? 'fabrial' : room ? 'desk' : 'book';
    case 'trade': return /spheres|accounts/.test(t) ? 'spheres' : 'crates';
    case 'rhythm': return /drum|flute|enthir/.test(t) ? 'instrument' : /tone/.test(t) ? 'fabrial' : 'glow';
    case 'cook': return 'cauldron';
    case 'soulcast': return /stone|breach/.test(t) ? 'boulder' : /soulcaster/.test(t) && field ? 'shalebark' : 'glow';
    case 'scheme':
      if (/trunk/.test(t)) return 'crate';
      if (/emerald/.test(t)) return 'gem';
      if (/fabrial defen/.test(t)) return 'fabrial';
      if (/spheres/.test(t)) return 'spheres';
      if (/instructions/.test(t)) return 'scroll';
      return /\bplan\b|\bplot\b|design|devise|assault|shortages|coalition/.test(t) && room ? 'map' : 'glow';
    case 'sail': return /navigate/.test(t) ? 'wheel' : 'glow';
    case 'build': return /clothes|trousers|outfit/.test(t) ? 'clothing' : /node/.test(t) ? 'fabrial' : /barricade/.test(t) ? 'crates' : /roof/.test(t) && field ? 'lumber' : /carve|crem|temple/.test(t) ? 'rock' : 'glow';
    case 'train': return /plank/.test(t) ? 'lumber' : /shardblade|sword|spear|stances/.test(t) ? (field ? 'dummy' : 'weapon') : /lamp|lantern/.test(t) ? 'lamp' : 'glow';
    default: return 'glow';
  }
}

const HELPER = /assist lirin|help lirin|help lift|let talik|organize|tend balat|tend the wounded$/;
/**
 * How a craft is acted out.
 * pose: what the hero holds while working; act: what each finished step plays;
 * fx: the effect each step leaves; patient: whether the other person lies hurt;
 * held: a weapon taken up for the drill.
 */
export function craftLook(b, env = '', beside = false) {
  const t = low(b.obj), o = { pose: 'idle', act: 'interact', fx: 'plain', color: '#ffd890', patient: false, held: null };
  const set = (pose, act, fx, color, more) => Object.assign(o, { pose, act, fx, color: color || o.color }, more);
  switch (b.skill) {
    case 'heal': {
      if (/support group|teach|organize|diagnose|let talik/.test(t)) return set(beside ? 'reason' : 'explain', 'nod', 'plain', '#a8e8b0');
      const surge = /\bheal\b|legend/.test(t), patient = beside && !HELPER.test(t) && /wound|treat|tend|save|collaps|fallen|injur|bandage|bind/.test(t) && !/arm\b|bandage/.test(t);
      return set(patient || !beside || /wounded/.test(t) ? 'kneel' : 'present', null, surge ? 'mend' : 'tend', surge ? '#90ffb0' : '#c8f0c0', { patient });
    }
    case 'cook': return /drink/.test(t) ? set('present', 'interact', 'plain', '#ffc080') : set('kneel', null, 'steam', '#ffb070');
    case 'fabrial': return /oathgate|realms|purge/.test(t) ? set('channel', 'cast', 'surge', '#8ac8ff') : set('present', 'interact', 'spark', '#ff8090');
    case 'sketch': return set(beside || ROOMS.has(env) ? 'muse' : 'ponder', 'interact', 'sketch', '#f0e6d0');
    case 'study': return /adhesion|experiments/.test(t) ? set('channel', 'cast', 'surge', '#8ac8ff') : set(beside ? 'reason' : 'ponder', beside ? 'explain' : 'nod', 'plain', '#e8dcc0');
    case 'scheme': return /lure|trap|break in|descend|watch|stage a fall|cover your tracks/.test(t) ? set('crouch', null, 'plain', '#c8b8ff') : set(beside ? 'folded' : 'ponder', beside ? 'reason' : 'nod', 'plain', '#c8b8ff');
    case 'trade': return set(beside ? 'reason' : 'present', beside ? 'explain' : 'interact', 'coin', '#ffd060');
    case 'rhythm': return /tell|speech|story|voice before|recite|recall|prompt/.test(t) ? set('explain', 'present', 'song', '#ffb0a0') : set(/drum/.test(t) ? 'kneel' : 'heart', /drum/.test(t) ? null : 'present', 'song', /tempest|rider/.test(t) ? '#ff5040' : '#ffc890');
    case 'soulcast': return set('channel', 'cast', /fire/.test(t) ? 'flame' : /stone|wall|breach|passage|way through|shelter/.test(t) ? 'shape' : 'surge', /fire/.test(t) ? '#ff8030' : '#c0a0ff');
    case 'lightweave': return set('channel', 'cast', /decoy|army|illusion of|becom|disguise|new face|imitation|self-sustaining|a lie/.test(t) ? 'weave' : 'surge', '#ff9ad0');
    case 'sail': return set('command', 'point', 'plain', '#bfe6ff');
    case 'build':
      if (/explain/.test(t)) return set('explain', 'point', 'spark', '#8ac8ff');
      if (/mend the temple|infused|handholds/.test(t)) return set('channel', 'cast', 'shape', '#8ac8ff');
      if (/dig|roof|destroy|barricade|carve a shelter|eaves|force open/.test(t)) return set('work', null, 'chips', '#e0c8a0');
      return set(/shardplate/.test(t) ? 'stand' : 'kneel', /shardplate/.test(t) ? 'interact' : null, 'chips', '#e0c8a0');
    case 'train':
      if (/light|lashing|connection|grow a way|chasm wall|flying/.test(t)) return set('channel', 'cast', 'surge', /grow/.test(t) ? '#80e090' : /connection/.test(t) ? '#ffe9a0' : '#7cc4ff');
      if (/kata|forms|stances|sword|blade|spar/.test(t)) return set('guard', 'strike', 'strike', '#fff0d8', { held: /spear/.test(t) ? 'spear' : /blade/.test(t) ? 'shardblade' : 'sword' });
      if (/drill|muster|organize|formations|lead/.test(t)) return set('command', 'point', 'plain', '#ffd27a');
      if (/strength/.test(t)) return set('guard', 'strike', 'strike', '#fff0d8');
      return set('stand', 'interact', 'plain');
    default: return o;
  }
}
