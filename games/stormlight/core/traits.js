// Reads what a cast note says about someone's appearance.

// Lasting features of a person. Order matters only for the record.
const TRAITS = {
  old: /(?<![-\w])(?<!years? )(?<!days? )(?<!the )(?<!his )(?<!her )\b(old\b(?! (friend|ally|rival|blade|magic|eyes|foe|enemy|ways|code|codes|comrade|mentor|master|teacher|flame|lover|acquaintance|wound|scar|debt|grudge|habit|sword|spear|hat|coat|uniform|blood|kingdom|city|palace|days|stories|tales|songs|oath|camp|home|house|family|name|life|self|post|rank|unit|squad|crew|army|war|battle|order|tongue|language|lore|text|texts|book|books|map|maps|road|bridge|tower|ruin|ruins|keep|fort))|elderly|aged\b|ancient\b|wizened|grandfather|grandmother|gr[ae]ying|gr[ae]y[- ](and[- ]\w+[- ])?(hair|beard|mustach|moustach|streak|braid)|silver(ed)?[- ]?(hair|braid|beard|mustach|moustach)|white[- ](hair|beard)|seventy|eighty)/i,
  young: /\b(young|youthful|teenage|boyish|girlish)\b(?! (friend|son|daughter|brother|sister|prince|king|lord|ward|charge|master|mistress|heir))/i,
  bald: /\b(bald|balding|shaved[- ]head|shaven[- ]head|hairless|clean-shaven head)/i,
  grizzled: /\bgrizzled\b/i,
  beard: /(?<!clean-)(?<!un)(?<!no )\b(\w+-)?beard(ed)?\b/i,
  longbeard: /\b(long|flowing|waist-length)[- ](\w+[- ])?beard/i,
  shaven: /\b(clean-shaven|beardless|clean shaven)\b/i,
  scruff: /\b(scraggly|scruffy|unshaven|stubbl|unkempt|ragged beard)/i,
  tall: /(?<!too )\b(tall|towering|lanky|gangly|gangling|seven-foot|long-limbed|long-necked)\b(?! tales)/i,
  short: /(?<!too[- ])(?<!cuts? )(?<!cut )\b(short|diminutive|petite|squat)\b(?![- ](hair|temper|sword|spear|beard|bow|blade|time|tempered))/i,
  stout: /\b(portly|stout|plump|rotund|heavyset|heavy-set|fat|corpulent|paunch\w*|round-faced|chubby|pudgy|stocky|thickset|thick-set|thick-limbed|burly|brawny|broad|broad-shouldered|hulking|mountainous|massive|huge|muscular|beefy|barrel-chested|sturdy|hefty)\b(?! (horse|boots|door|table|wall|gate|ryshadium|beast|creature|greatshell|chull|hammer|axe|shield|sword|spear|blade|debt|army|crowd|sum|loss|risk))/i,
  thin: /(?<!worn )\b(thin|gaunt|lean|lanky|gangly|gangling|spindly|slender|slim|wiry|scrawny|skinny|bony|narrow-faced|willowy|emaciated|frail|angular|hawk-faced)\b(?! (air|line|medical|layer|blade|sword|coat|robes?|smile|voice|margin|chance|excuses?))/i,
  red: /\b(red|auburn|ginger|copper|flame)[- ]?(hair|haired|beard|bearded|braid|curls)|\bredhead/i,
  blond: /\b(blond|blonde|golden[- ]hair\w*|gold[- ]hair\w*|fair[- ]hair\w*|pale[- ]hair\w*|yellow[- ]hair\w*|sandy[- ]hair\w*)/i,
  longhair: /\b(long|flowing|waist-length|shoulder-length)[- ,]*(\w+[- ])?hair/i,
  braid: /\bbraid/i,
  dark: /(?<!the )(?<!in )(?<!fine )(?<!fluent in )\b(azish|makabaki|dark-skinned|dark skin|ebony|tashikki|emuli|tukari|marabethian)\b(?! (robes?|affairs|visitors|withdrawal|army|border|court|script|law|tongue|language|palace|empire|forces|troops|soldiers|delegation))/i,
  pale: /(?<!in )(?<!fluent in )\b(pale(?= (man|woman|skin|skinned|young|old|scout|stranger|foreigner|shin|face|scholar|girl|boy|soldier|ardent|merchant))|pale-skinned|fair-skinned|light-skinned|shin|veden|horneater|unkalaki|thaylen|riran)\b(?! (merchant clothing|clothing|dress|clothes|silk|ship|ships|navy|fleet|coast|city|queen.s))/i,
  brown: /(?<!in )(?<!former )\b(reshi|herdazian|purelaker|selay)\b(?! isles)/i,
  iriali: /\biriali\b/i,
  greeneye: /\b(green|emerald)[- ]eye/i, blueeye: /\bblue[- ]eye/i, violeteye: /\bviolet[- ]eye/i, goldeye: /\b(gold|golden|yellow|amber|tan)[- ]eye/i,
  darkeye: /\bdarkeyed\b/i, lighteye: /\blighteyed\b/i,
};

const DYES = { red: '#7a2a26', crimson: '#7a1e24', scarlet: '#8a2a22', maroon: '#5a1e26', blue: '#2c4478', sapphire: '#2a4a9a', navy: '#1e2c50', green: '#2f5a40', emerald: '#2a6a4a', forest: '#2a4a30', violet: '#5a3a7a', purple: '#5a2a6a', lavender: '#7a6a9a', yellow: '#a08a30', gold: '#a07a2a', golden: '#a07a2a', orange: '#a85a22', white: '#d8d4cc', black: '#1e1e24', grey: '#6a6a70', gray: '#6a6a70', brown: '#6a4a30', silver: '#a8acb4', tan: '#a08a68', pink: '#a06070', teal: '#2a6a6a' };
const DYE = Object.keys(DYES).join('|');
const WORN = new RegExp(`\\b(?:in|wearing|wears|dressed in|clad in)\\s+(?:an?\\s+|his\\s+|her\\s+)?(?:[\\w-]+\\s+){0,2}?(${DYE})\\b(?![- ]?(?:eye|hair|skin|light|glow|smoke|mist|tattoo|ink|bead|gem|sphere|glove|mask|hat|lightning|ribbon|fog|fire|flame|sand|stone|glass|crystal|paint|blood|shadow|darkness|sky|sea|water|grass|leaves))|\\b(${DYE})[- ](?:and[- ]\\w+[- ])?(?:silk |wool |dress |formal |open |velvet )?(coat|robes?|uniform|dress|gown|havah|shiqua|takama|jacket|cloak|cape|silks?|tunic|vest|clothes|clothing|livery|garments|plate|shardplate|robed)\\b`, 'i');
const GARB = { hat: /(?<!his )(?<!her )(?<!knit )\b(hat|wide-brimmed)\b/i, hood: /\bhood(ed)?\b/i, mask: /\bmask(ed)?\b/i, cape: /\b(cloak|cloaked|cape|mantle)\b/i, crown: /\b(crown|crowned|circlet|diadem)\b/i, robe: /\b(robes?|robed|shiqua)\b/i, gown: /\b(havah|gown)\b/i, coat: /\b(uniform|coat|jacket)\b/i };

/** Lasting features named in a note, e.g. ['old', 'beard']. */
export function traitsIn(note = '') {
  const t = Object.keys(TRAITS).filter(k => TRAITS[k].test(note));
  const drop = (a, b) => { if (t.includes(a) && t.includes(b)) t.splice(t.indexOf(b), 1); };
  drop('old', 'young'); drop('stout', 'thin'); drop('tall', 'short'); drop('shaven', 'beard'); drop('longbeard', 'beard');
  return t;
}
/** What someone wears in this scene: { dye, garb: [...] }. */
export function garbIn(note = '') {
  const m = WORN.exec(note), c = m && (m[1] || m[2]).toLowerCase();
  return { dye: c ? DYES[c] : undefined, garb: Object.keys(GARB).filter(k => GARB[k].test(note)) };
}
