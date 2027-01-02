// What everyone wears. Pure data: the renderer turns these into figures.
import { rng, hash } from './util.js';
import { FOES } from './data.js';
import { traitsIn, garbIn } from './traits.js';
import { PEOPLE as KNOWN } from './people.js';
import { heroOf } from './heroes.js';

const SKIN = { alethi: '#b88a6c', tan: '#a87a5c', fair: '#d6aa90', pale: '#e0b6a0', dark: '#744e38', deep: '#62402e', brown: '#8e6248', herdaz: '#a67658' };
const HAIR = ['#1a1410', '#241a14', '#2e2016', '#16110e', '#3a281c'];
const EYES = ['#5a3a22', '#4a3020', '#6a4a2a', '#3e2a1c'], LIGHT_EYES = ['#5a7a9a', '#6a8a6a', '#8a8a70', '#7a8aa0', '#a08a50'];
const CLOTH = ['#2c4478', '#6e2a26', '#2f5a40', '#5a3a6a', '#8a6a30', '#3a5a66', '#7a4a2a', '#4a4a58', '#7a3a50'];
const EARTH = ['#8a7a62', '#6e6454', '#9a8a70', '#6a5a48', '#7c7068', '#a09078'];
const BLUE = '#243c72';
const B = ['head', 'hands', 'brows'];

const coat = (o = {}) => ({ body: 'm', skin: SKIN.alethi, hair: '#15100e', main: BLUE, second: '#cfc6b0', under: '#2a2c36', parts: [...B, 'coat', 'trousers', 'boots', 'belt'], weapon: 'sword', ...o });
const gown = (o = {}) => ({ body: 'f', skin: SKIN.alethi, hair: '#15100e', main: '#5a3a6a', second: '#3a2848', parts: ['head', 'handR', 'brows', 'gown'], weapon: 'knife', ...o });
const plain = (o = {}) => ({ body: 'm', skin: SKIN.alethi, hair: '#1e1612', second: '#8a7a62', under: '#4a4036', parts: [...B, 'tunic', 'tails', 'trousers', 'boots', 'belt'], weapon: 'mace', ...o });
const bridge = (o = {}) => plain({ second: '#8c7c64', leather: '#5a3c26', parts: [...B, 'upperarms', 'forearms', 'tunic', 'tails', 'vest', 'trousers', 'boots', 'belt'], weapon: 'spear', ...o });
/** A deeper shade of the same dye. */
const shade = (c, k = 0.72) => '#' + [1, 3, 5].map(i => Math.round(parseInt(c.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
const robe = (o = {}) => ({ body: 'm', skin: SKIN.alethi, hair: '#2a201a', main: '#6e6a66', second: shade(o.main || '#6e6a66'), parts: [...B, 'robe'], weapon: 'staff', ...o });
const plate = (o = {}) => ({ body: 'm', metal: '#6a7078', under: '#2a2a30', glow: '#9fd0ff', trim: '#b8a070', parts: ['suit', 'plate', 'helm'], weapon: 'shardblade', scale: 1.08, bulk: 1.05, ...o });
const dress = (o = {}) => ({ body: 'f', skin: SKIN.alethi, hair: '#1e1612', main: '#5a4a3a', second: '#a89880', accent: '#6a3a2a', parts: [...B, 'shirt', 'skirt', 'sash', 'boots'], weapon: 'knife', ...o });
const soldier = (o = {}) => ({ body: 'm', skin: SKIN.alethi, hair: '#15100e', second: BLUE, under: '#2a2c36', metal: '#7a8088', parts: [...B, 'shirt', 'trousers', 'boots', 'cuirass', 'cap', 'bracers'], weapon: 'spear', ...o });
const singer = (o = {}) => ({ body: 'm', marble: 0.7, main: '#6a4a34', second: '#8a6a4a', under: '#3a2a22', accent: '#a04a2a', hair: '#a8482a', shell: '#8a4a34', parts: ['head', 'hands', 'ridges', 'cords', 'tunic', 'tails', 'trousers', 'boots', 'sash'], weapon: 'axe', scale: 1.04, ...o });
const warform = (o = {}) => ({ body: 'm', marble: 0.7, under: '#4a1812', shell: '#a8452a', parts: ['head', 'hands', 'forearms', 'upperarms', 'suit', 'carapace'], weapon: 'axe', scale: 1.12, bulk: 1.08, ...o });
const fused = (o = {}) => ({ body: 'm', marble: 0.7, under: '#2a1012', shell: '#7a2a24', glow: '#ff3020', accent: '#5a1a1a', parts: ['head', 'hands', 'suit', 'carapace', 'spines'], eyeGlow: 1, eye: '#ff3020', weapon: 'axe', scale: 1.2, ...o });
const spren = (body, c, o = {}) => ({ body, skin: c, hair: '#e8f4ff', main: c, second: '#e0f0ff', under: c, leather: c, trim: '#ffffff', aura: c, kind: 'spren',
  parts: body === 'f' ? ['head', 'handR', 'hair_long01', 'gown'] : ['head', 'hands', 'hair_short02', 'coat', 'trousers', 'boots'], ...o });
const add = (l, ...p) => ({ ...l, parts: [...l.parts, ...p] });
const minus = (l, ...p) => ({ ...l, parts: l.parts.filter(q => !p.includes(q)) });

const FEMALE = new Set(['Rushu', 'Azure', 'Cord', 'Ishnah', 'Lyn', 'Tyn', 'Beryl', 'Zu', 'Malata', 'Noura', 'Raboniel', 'Leshwi', 'Hauka', 'Eshonai', 'Palona', 'Geranid', 'Kaza', 'Mem', 'Ellista', 'Ash', 'Malli', 'Ki', 'The Stump', 'Arshqqam', 'Liss', 'Amber knight', 'Bila', 'Lead ardent', 'Ivis', 'Lead vizier', 'Iyatil', 'Pai', 'Reshi initiate', 'Kholin scout', 'Hornhollow ardent', 'Betha', 'Den keeper', 'Voidbringer leader', 'Ishal', 'Ethid', 'Jevena', 'Rehabilitation ardent', 'Deepest One scout', 'Deepest One', 'Ka', 'Kara', 'Rira', 'Dova', 'Battah', 'Chanarach', 'Lithima', 'Brightness Lithima', 'Jayla', 'Teshav', 'Inadara', 'Adrotagia', 'Palona', 'Khen', 'Jaxlim', 'Drlwan', 'Laral', 'Ialai']);
const MALE = new Set(['Stargyle', 'Thude', 'Macob', 'Vathah', 'Street guard', 'Kholin guard', 'Sidin', 'Edgedancer']);
const isF = (name, note = '', look = '') => /_f$/.test(look) || !/_m$/.test(look) && !MALE.has(name) && (FEMALE.has(name) || /\b(woman|girl|queen|mother|sister|daughter|wife|widow|lady|princess|aunt|niece|matron|she|her|grandmother|empress|brightness|maid|waitress|barmaid|seamstress|midwife|actress|matriarch|swordswoman)\b/i.test(note)) || /^(Queen|Brightness|Lady|Mother|Aunt|Sister|Old woman|Woman)\b/.test(name);

// ---------------------------------------------------------------- generic cast
/** Lasting features of someone: what every chapter says of them, or failing that this scene's note. */
function traitsOf(name, note) {
  const own = traitsIn(note), known = KNOWN[name]?.split(' ');
  if (!known) return new Set(own);
  // One who is young in a vision or a memory is young there.
  return new Set(own.includes('young') ? [...known.filter(t => t !== 'old'), 'young'] : known);
}
const EYE_OF = { greeneye: '#5a8a5a', blueeye: '#5a7aa8', violeteye: '#8070b0', goldeye: '#a88a40' };
const ORDER = [[/skybreaker/i, '#1c1c22', '#a0b0ff'], [/edgedancer/i, '#5a6a4a', '#70e080'], [/lightweaver/i, '#6a3a4a', '#ff8a6a'], [/dustbringer|releaser/i, '#7a3a24', '#ff7030'], [/stoneward/i, '#7a5a2a', '#ffa040'], [/truthwatcher/i, '#3a5a5a', '#60e0c0'], [/willshaper/i, '#5a4a2a', '#ffb070'], [/elsecaller/i, '#4a3a6a', '#b080ff']];

function generic(look, name, note) {
  const T = traitsOf(name, note), { dye, garb } = garbIn(note);
  const l = outfit(look, name, note, T, dye, garb);
  if (!l.parts || l.kind) return l;
  const f = l.body === 'f', kid = l.body === 'c', has = p => l.parts.includes(p);
  if (T.has('tall')) l.scale = (l.scale || 1) * 1.06; else if (T.has('short')) l.scale = (l.scale || 1) * 0.94;
  if (T.has('stout')) l.bulk = Math.max(l.bulk || 1, 1.12); else if (T.has('thin')) l.bulk = 0.93;
  if (l.marble || !has('head')) return l;
  const fixed = /thaylen|shin|azish|horneater/.test(look);
  if (!fixed) { if (T.has('dark')) l.skin = SKIN.dark; else if (T.has('pale')) l.skin = SKIN.fair; else if (T.has('brown')) l.skin = SKIN.herdaz; }
  for (const k in EYE_OF) if (T.has(k)) l.eye = EYE_OF[k];
  if (T.has('darkeye')) l.eye = EYES[0]; else if (T.has('lighteye') && !l.eye) l.eye = LIGHT_EYES[hash(name) % LIGHT_EYES.length];
  if (kid) return l;
  const drop = re => { l.parts = l.parts.filter(p => !re.test(p)); };
  if (!f) {
    if (T.has('bald')) { drop(/^hair_/); l.fuzz = 0.25; }
    if (T.has('shaven') || (T.has('young') && !T.has('beard') && look !== 'ardent')) { drop(/^(beard|scruff|longbeard)$/); l.stubble = 0.05; }
    else if (T.has('longbeard') || T.has('beard') || T.has('scruff')) { drop(/^(beard|scruff|longbeard)$/); l.parts.push(T.has('longbeard') ? 'longbeard' : T.has('beard') ? 'beard' : 'scruff'); }
    if (T.has('longhair') || T.has('braid')) { drop(/^hair_/); if (!has('cap')) l.parts.push('hair_long01'); }
  } else if (T.has('braid') && l.parts.some(p => /^hair_/.test(p))) { drop(/^(hair_|spikes)/); l.parts.push('hair_braid01'); }
  if (garb.includes('cape') && !has('cape') && !has('plate')) { l.parts.push('cape'); if (dye) l.accent = dye; else l.accent ||= l.main || l.second; }
  if (garb.includes('hat') && !has('hat') && !has('fez')) { drop(/^cap$/); l.parts.push(['hat', '#4a3a2c']); }
  if (garb.includes('hood') && !has('hood')) { drop(/^(hair_|spikes|cap|hat|fez)/); l.parts.push('hood'); l.accent ||= '#3a3430'; }
  if (garb.includes('mask') && !has('mask')) { drop(/^(beard|scruff|longbeard)$/); l.parts.push(['mask', /white/i.test(note) ? '#c8c4bc' : /carapace/i.test(note) ? '#8a5a3a' : '#1c1c20']); }
  if (garb.includes('crown') && !has('crown')) l.parts.push('crown');
  return l;
}

function outfit(look, name, note, T, dye, garb) {
  const R = rng(name), f = isF(name, note, look), old = T.has('old');
  const h0 = R.pick(HAIR), hair = old ? '#9a948c' : T.has('red') ? '#8e4426' : T.has('blond') || T.has('iriali') ? '#b08a48' : T.has('grizzled') ? '#4e4844' : h0;
  const tex = old ? (f ? 'skin_of' : 'skin_o') : undefined, body = f ? 'f' : 'm';
  const skin = R.pick([SKIN.alethi, SKIN.tan, SKIN.herdaz, SKIN.alethi]);
  const cut = f ? R.pick(['hair_long01', 'hair_braid01', 'hair_ponytail01', 'hair_updo']) : R.pick(['hair_short01', 'hair_short02', 'hair_short04', 'hair_swept', 'hair_long01']);
  const b0 = R() < 0.35, b1 = R() < 0.5, beard = !f && b0 ? [b1 ? 'beard' : 'scruff'] : [];
  const k1 = R.pick(CLOTH), c1 = dye || k1, c2 = R.pick(EARTH), base = { body, skin, hair, tex, scale: R.range(0.95, 1.05) };
  const or = c => dye || c;
  const civil = /^(noble_|commoner_|scholar_f|merchant|rogue|officer|soldier)/.test(look) || !look;
  if (civil && garb.includes('robe')) return add(robe({ ...base, main: c1 }), cut, ...beard);
  if (civil && f && garb.includes('coat') && !/soldier|officer|rogue/.test(look)) return add(coat({ ...base, main: c1 }), cut);
  if (civil && f && garb.includes('gown') && !/noble|scholar/.test(look)) return add(gown({ ...base, main: c1, second: k1 }), cut);
  switch (look) {
    case 'noble_m': case 'noble_f': return f ? add(gown({ ...base, eye: R.pick(LIGHT_EYES), main: c1, second: R.pick(CLOTH) }), cut === 'hair_braid01' ? cut : 'hair_updo', ...(cut === 'hair_braid01' ? [] : ['spikes'])) : add(coat({ ...base, eye: R.pick(LIGHT_EYES), main: c1, accent: R.pick(CLOTH) }), cut, ...beard, ...(R() < 0.3 ? ['cape'] : []));
    case 'scholar_f': return add(gown({ ...base, main: or(R.pick(['#3a4a5a', '#4a3a5a', '#3a5048'])), second: '#2a2a34', trim: '#a0a0a0' }), 'hair_braid01');
    case 'officer': return add(coat({ ...base, main: or(R.pick([BLUE, BLUE, '#2f5a40', '#5a2a26'])), trim: '#c0c0c8' }), cut, ...beard);
    case 'soldier': {
      const l = soldier({ ...base, second: or(R.pick([BLUE, '#2f5a40', '#5a3a2a', '#6a5a30'])), weapon: R.pick(['spear', 'sword']) });
      // Those the story knows by name go without a helm.
      return KNOWN[name] || f || T.size ? add(minus(l, 'cap'), cut, ...beard) : l;
    }
    case 'bridgeman': return add(bridge({ ...base, second: c2, grime: 0.6, stubble: 0.6 }), cut, ...beard.map(() => 'scruff'));
    case 'commoner_f': return add(dress({ ...base, main: c1, second: c2 }), cut === 'hair_updo' ? 'hair_bob02' : cut);
    case 'ardent': return add(robe({ ...base, ...(dye ? { main: dye } : {}) }), ...(f ? [] : ['beard']));
    case 'merchant': return add(coat({ ...base, main: or(R.pick(['#7a5a2a', '#5a4a6a', '#6a3a2a'])), accent: c1, bulk: 1.08, weapon: 'knife' }), cut, 'sash', ...(R() < 0.4 ? ['fez'] : []));
    case 'child': return { body: 'c', skin, hair: T.has('red') || T.has('blond') || T.has('iriali') ? hair : R.pick(HAIR), second: f ? c2 : or(c2), under: '#4a4036', main: c1, accent: c1, scale: R.range(0.8, 1), weapon: 'staff', parts: f ? [...B, R.pick(['hair_ponytail01', 'hair_long01']), 'shirt', 'skirt', 'boots'] : [...B, R.pick(['hair_short02', 'hair_short04']), 'tunic', 'tails', 'trousers', 'boots'] };
    case 'shardbearer': return plate({ body, metal: or(R.pick(['#7a8088', '#8a3a2a', '#3a6a4a', '#a08040', '#5a4a7a', '#40444c'])) });
    case 'radiant': { const o = ORDER.find(q => q[0].test(note)) || [0, 0, '#5aa8ff']; return add(coat({ ...base, main: or(o[1] || R.pick([BLUE, '#6a4a2a', '#3a5a4a', '#5a5a6a'])), trim: '#d0d8e0', aura: o[2], weapon: R.pick(['shardspear', 'shardblade']) }), cut, ...beard); }
    case 'singer_m': case 'singer_f': return singer({ body, marble: R.range(0.1, 0.95), second: c2, accent: c1, scale: R.range(1, 1.08), parts: ['head', 'hands', 'ridges', 'cords', 'tunic', f ? 'skirt' : 'tails', ...(f ? [] : ['trousers']), 'boots', 'sash'] });
    case 'warform': return warform({ body, marble: R.range(0.1, 0.95), shell: R.pick(['#a8452a', '#b05a30', '#8a3a28']), weapon: R.pick(['axe', 'mace', 'spear']) });
    case 'fused': return add(fused({ body, marble: R.range(0.1, 0.95) }), 'train');
    case 'spren_f': case 'spren_m': {
      const c = /ink|black|dark|shadow/i.test(note) ? '#2a2a40' : /vine|cultivation|green/i.test(note) ? '#5a9a50' : /bronze|reacher/i.test(note) ? '#b08a50' : /red|void/i.test(note) ? '#ff5040' : /stone|peak/i.test(note) ? '#c08050' : /yellow/i.test(note) ? '#ffd060' : '#8ac0ff';
      return spren(look === 'spren_f' ? 'f' : 'm', c, { hair: c, full: /full|human size|captain|reacher|guard|emissary|caretaker|jailer/i.test(note) });
    }
    case 'cryptic': return { body: 'm', kind: 'cryptic', main: '#141418', second: '#1c1c24', dark: '#2a2a34', aura: '#8060ff', parts: ['hands', ['robe', '#141418'], 'cryptic'], skin: '#202024' };
    case 'wisp': return { kind: 'wisp', color: /red|ruby/i.test(note) ? '#ff5040' : /yellow/i.test(note) ? '#ffd060' : /flame|fire/i.test(note) && /hearth|dance/i.test(note) ? '#ff8030' : /shadow/i.test(note) ? '#8060c0' : '#fff0c8' };
    case 'thaylen_m': return add(coat({ ...base, skin: SKIN.fair, hair: T.has('red') ? hair : '#d8d4cc', main: or(R.pick(['#7a3a2a', '#2a5a6a', '#6a5a2a'])), weapon: 'knife' }), 'hair_short02', 'longbrows', ...(R() < 0.5 ? ['fez'] : []));
    case 'thaylen_f': return add(dress({ ...base, skin: SKIN.fair, hair: '#d8d4cc', main: c1, second: '#c8bca8', accent: '#2a5a6a' }), 'hair_braid01', 'longbrows');
    case 'shin': return add(robe({ ...base, skin: SKIN.pale, main: or('#c8c0b0'), second: '#a89c88' }), ...(f ? ['hair_braid01'] : R() < 0.5 ? ['hair_short04'] : []));
    case 'azish': return add(robe({ ...base, skin: SKIN.dark, hair: old ? hair : '#100c0a', main: or(R.pick(['#8a4a1a', '#6a2a4a', '#2a5a5a', '#7a6a2a'])), second: '#c8a050' }), ...(f ? ['hair_braid01'] : ['hair_short04', 'fez']));
    case 'horneater': return add(plain({ ...base, skin: SKIN.fair, hair: '#8e4426', second: '#7a6a50', scale: f ? 1.08 : 1.12, bulk: 1.12 }), f ? 'hair_braid01' : 'hair_short01', 'vest', ...(f ? [] : ['beard']));
    case 'rogue': return add(plain({ ...base, second: or('#4a4440'), under: '#2a2624', accent: R.pick(['#3a3430', '#4a2a2a', '#2a3a30']), weapon: 'knife', grime: 0.3 }), cut, 'vest', 'bracers', ...(R() < 0.4 ? ['cape'] : []));
    case 'creature': {
      const t = name + ' ' + note;
      if (/hound/i.test(t)) return { kind: 'creature', model: 'axehound', scale: 0.8 };
      if (/ryshadium|horse|stallion|mare/i.test(t)) return { kind: 'creature', model: 'whitespine', scale: 0.9, tint: '#4a4a55' };
      if (/chasmfiend/i.test(t)) return { kind: 'creature', model: 'chasmfiend', scale: 0.6 };
      if (/chull|greatshell/i.test(t)) return { kind: 'creature', model: 'chull', scale: 1 };
      if (/larkin|cremling|bird|chicken|crab/i.test(t)) return { kind: 'creature', model: 'larkin', scale: 0.7, fly: 1.5, tint: /red/i.test(t) ? '#ff5040' : undefined };
      if (/swarm|sleepless|hordeling/i.test(t)) return { kind: 'swarm', color: '#8a7a60' };
      return { kind: 'wisp', color: '#70c0ff', big: true };
    }
    default: return f ? add(dress({ ...base, second: c2 }), cut) : add(plain({ ...base, second: or(c2) }), cut, ...beard);
  }
}

// ---------------------------------------------------------------- named people
// ctx: { at, after(id), era, fight, look, env }
const N = {
  Kaladin: x => {
    if (x.era && !/One year/.test(x.era)) return { body: 'c', skin: SKIN.alethi, hair: '#15100e', second: '#8a8070', under: '#4a4036', parts: [...B, 'hair_short02', 'tunic', 'tails', 'trousers', 'boots'], weapon: 'staff', scale: /Nine|Seven/.test(x.era) ? 0.95 : 1.1 };
    const o = { skin: SKIN.alethi, hair: '#1a1410', scale: 1.06, stubble: 0.3 };
    if (x.era) return add(soldier({ ...o, second: '#3a5a34' }), 'hair_short02');
    if (!x.after('wok-002')) return add(minus(soldier({ ...o, second: '#3a5a34' }), 'cap'), 'hair_short02');
    if (!x.after('wor-prologue')) return add(bridge({ ...o, tex: 'skin_k', grime: 0.7, aura: x.ideal >= 2 ? '#5aa8ff' : undefined }), 'hair_long01', 'scruff');
    if (x.ideal >= 4 && x.fight) return plate({ metal: '#8ab8f0', glow: '#c0e8ff', trim: '#d0e8ff', aura: '#5aa8ff', weapon: 'shardspear' });
    return add(coat({ ...o, tex: x.ideal >= 4 ? undefined : 'skin_k', trim: '#c8c8d0', weapon: x.ideal >= 3 ? 'shardspear' : 'spear', aura: x.ideal >= 2 ? '#5aa8ff' : undefined }), 'hair_long01');
  },
  Shallan: x => {
    const o = { skin: SKIN.pale, hair: '#8e3418', eye: '#4a78a8', tex: 'skin_f3' };
    if (x.era && /Six|Five/.test(x.era)) return { ...gown({ ...o, main: '#6a7a8a', second: '#4a5a6a' }), body: 'c', parts: ['head', 'handR', 'brows', 'gown', 'hair_long01'], scale: 1.05 };
    if (x.look === 'rogue') return add(coat({ ...o, body: 'f', skin: SKIN.alethi, tex: 'skin_f2', eye: '#4a3020', hair: '#1a1410', main: '#d8d4cc', second: '#e0dcd4', under: '#3a3430', trim: '#8a8070' }), 'hair_long01', 'hat');
    if (x.fight && x.ideal >= 3) return x.ideal >= 4 ? plate({ body: 'f', metal: '#b04a3a', glow: '#ffc0a0', aura: '#ff8a6a' }) : add(coat({ ...o, body: 'f', main: '#8a3a2a', weapon: 'shardblade', aura: '#ff8a6a' }), 'hair_braid01');
    return add(gown({ ...o, main: x.after('ob-prologue') ? '#2a6a5a' : '#2c4a8a', second: '#1c2c55', weapon: x.ideal >= 3 ? 'shardblade' : 'knife', aura: x.ideal >= 2 ? '#ff8a6a' : undefined }), 'hair_long01');
  },
  Dalinar: x => {
    const young = x.era && /Thirty|Twenty/.test(x.era), o = { skin: SKIN.alethi, hair: young ? '#1a1410' : '#3e3a38', eye: '#5a7a9a', tex: young ? 'skin_m2' : 'skin_o', bulk: 1.1, scale: 1.04, stubble: 0.2 };
    if (x.fight && !x.after('wor-089')) return plate({ metal: '#5e646c', trim: '#8a8e94', glow: '#a0c0ff', scale: 1.1, bulk: 1.1 });
    return add(coat({ ...o, main: young ? '#3a3a40' : '#2a3c66', trim: '#8a8a90', second: '#2a3c66', weapon: x.after('wor-089') ? 'sword' : 'shardblade', aura: x.ideal >= 3 ? '#ffe9a0' : undefined }), 'hair_short02');
  },
  Adolin: x => {
    if (x.look === 'child') return generic('child', 'Adolin', 'boy');
    if (x.fight || x.look === 'shardbearer') return plate({ metal: '#2e4c9a', trim: '#d0b060' });
    return add(coat({ hair: '#a07a4a', eye: '#5a80a8', trim: '#d8b860', weapon: 'shardblade', stubble: 0.05 }), 'hair_short01');
  },
  Navani: x => add(gown({ tex: 'skin_of', hair: '#3a3638', main: '#6a2a4a', second: '#3a1a2e', weapon: 'gauntlet', aura: x.ideal >= 3 ? '#80ffe0' : undefined }), 'hair_updo', 'spikes'),
  Jasnah: x => x.fight && x.ideal >= 4 ? plate({ body: 'f', metal: '#6a5a9a', glow: '#d0b0ff', aura: '#b080ff' }) : add(gown({ main: '#4a2a7a', second: '#2a1a4a', eye: '#8070b0', tex: 'skin_f2', scale: 1.05, weapon: 'shardblade', aura: '#b080ff' }), 'hair_updo', 'spikes'),
  Venli: x => x.era ? singer({ body: 'f', marble: 0.15, main: '#5a4a6a', parts: ['head', 'hands', 'ridges', 'cords', 'tunic', 'skirt', 'boots', 'sash'] })
    : singer({ body: 'f', marble: 0.15, main: '#6a2a3a', second: '#3a2a3a', scale: x.after('ob-prologue') ? 1.15 : 1.04, parts: ['head', 'hands', 'ridges', 'cords', 'gown'], aura: x.ideal >= 1 ? '#ffb070' : undefined }),
  Eshonai: x => x.civil || x.era && !/year and a half|Fourteen/.test(x.era) ? singer({ body: 'f', marble: 0.8, second: '#7a5a3a' }) : plate({ body: 'f', metal: '#9a4a34', trim: '#c08050', glow: x.after('wor-i5') ? '#ff3020' : '#ffb080' }),
  Lift: () => ({ body: 'c', skin: SKIN.brown, hair: '#120e0c', second: '#9a8a70', under: '#5a4a3a', accent: '#a04a2a', parts: [...B, 'hair_long01', 'tunic', 'tails', 'trousers', 'boots', 'sash'], weapon: 'staff', scale: 0.98, aura: '#70e080' }),
  Rysn: x => add(dress({ skin: SKIN.fair, hair: '#dcd8d0', eye: '#5a7a9a', main: '#2a5a7a', second: '#d8ccb8', accent: '#a06a2a', aura: x.ideal >= 3 ? '#fff0d0' : undefined }), 'hair_braid01', 'longbrows'),
  Szeth: x => x.after('ob-prologue') ? add(coat({ skin: SKIN.pale, eye: '#5a7a5a', stubble: 0, main: '#1c1c22', second: '#2a2a30', under: '#1a1a1e', trim: '#b0b0b8', weapon: 'nightblood', aura: '#c0c8ff' })) : robe({ skin: SKIN.pale, eye: '#5a7a5a', stubble: 0, main: '#e8e6e0', second: '#d8d6d0', weapon: 'shardblade', aura: '#c0d8ff' }),
  Teft: x => add((x.after('wor-prologue') ? coat : bridge)({ tex: 'skin_o', hair: '#6a625a', weapon: x.ideal >= 3 ? 'shardspear' : 'spear' }), 'hair_short02', 'scruff'),
  Rock: x => add((x.after('wor-prologue') ? coat : bridge)({ skin: SKIN.fair, hair: '#8e4426', tex: 'skin_m2', scale: 1.14, bulk: 1.15, weapon: 'bow' }), 'hair_short01', 'beard'),
  Lopen: x => add((x.after('wor-prologue') ? coat : bridge)({ skin: SKIN.herdaz, scale: 0.96, weapon: 'spear' }), 'hair_short04'),
  Huio: x => add((x.after('wor-prologue') ? coat : bridge)({ skin: SKIN.herdaz, scale: 0.94, bulk: 1.15, weapon: 'spear' }), 'hair_short02'),
  Sigzil: x => add((x.after('wor-prologue') ? coat : bridge)({ skin: SKIN.dark, hair: '#100c0a', weapon: 'spear' }), 'hair_short04'),
  Skar: x => add((x.after('wor-prologue') ? coat : bridge)({ scale: 0.95, weapon: 'spear' }), 'hair_short01', 'beard'),
  Dabbid: x => add(bridge({ scale: 0.97 }), 'hair_short04'),
  Rlain: x => x.after('wor-050') || x.fight ? warform({ marble: 0.75 }) : singer({ marble: 0.75 }),
  Renarin: x => x.look === 'child' ? generic('child', 'Renarin', 'boy') : add(coat({ hair: '#6a5030', eye: '#5a7a9a', stubble: 0.1, scale: 0.98, weapon: 'shardblade' }), 'hair_short02'),
  Moash: x => x.after('ob-prologue') ? add(coat({ main: '#1e1e22', second: '#2a2a2e', under: '#18181c', trim: '#5a5a60', weapon: 'shardblade', eye: '#8a60c0' }), 'hair_short01') : x.fight && x.after('wor-060') ? plate({ metal: '#6a5a48' }) : add((x.after('wor-prologue') ? coat : bridge)({ weapon: 'spear', tex: 'skin_m2' }), 'hair_short01'),
  Taravangian: () => add(robe({ skin: SKIN.fair, tex: 'skin_o2', hair: '#c8c4bc', main: '#b06a2a', second: '#d8b070', weapon: 'tome' }), 'hair_short04', 'longbeard'),
  Wit: () => add(coat({ skin: SKIN.fair, hair: '#16141a', stubble: 0.05, main: '#18181c', second: '#2a2a30', under: '#141418', trim: '#c0c4cc', eye: '#5a8ad0', scale: 1.04 }), 'hair_swept'),
  Elhokar: x => x.fight || x.look === 'shardbearer' ? plate({ metal: '#c8a040', glow: '#fff0c0' }) : add(coat({ main: '#2a3a6a', accent: '#8a6a20', eye: '#8a9a60' }), 'hair_short02', 'crown', 'cape'),
  Gavilar: x => x.fight || x.look === 'shardbearer' ? plate({ metal: '#3a5aa0', trim: '#d0b060' }) : add(coat({ bulk: 1.08 }), 'hair_short02', 'beard', 'crown'),
  Sadeas: x => x.fight || x.look === 'shardbearer' ? plate({ metal: '#8a2a24', trim: '#c0a060' }) : add(coat({ main: '#2f5a36', tex: 'skin_o', bulk: 1.08 }), 'hair_short01'),
  Amaram: x => x.fight || x.look === 'shardbearer' ? plate({ metal: '#b89848', glow: x.foe ? '#c060ff' : '#fff0c0' }) : add(coat({ main: '#3a5a34', hair: '#3a2a1a', eye: '#a08a60', tex: 'skin_m2' }), 'hair_swept'),
  Lirin: () => plain({ tex: 'skin_o', hair: '#5a5450', second: '#9a9488', weapon: 'knife', scale: 0.96, fuzz: 0.3 }),
  Hesina: () => add(dress({ tex: 'skin_f4', main: '#5a4a5a', scale: 1.04 }), 'hair_braid01'),
  Tien: () => ({ body: 'c', skin: SKIN.alethi, hair: '#2a1c14', second: '#8a7a5a', under: '#4a4036', parts: [...B, 'hair_short02', 'tunic', 'tails', 'trousers', 'boots'], scale: 0.9 }),
  Cenn: () => add(minus(soldier({ second: '#3a5a34', scale: 0.95 }), 'cap'), 'hair_short02'),
  Gaz: () => add(minus(soldier({ second: '#3a5a34', scale: 0.94, weapon: 'mace' }), 'cap'), 'hair_short04'),
  Kabsal: () => add(robe({ skin: SKIN.herdaz, eye: '#5a7aa8', main: '#7a7672' }), 'beard'),
  Raboniel: () => fused({ body: 'f', marble: 0.6, main: '#3a2a4a', second: '#5a3a6a', shell: '#c0603a', hair: '#c0603a', parts: ['head', 'handR', 'ridges', 'cords', 'spines', 'gown'], eyeGlow: 1, eye: '#ff3020', scale: 1.25, weapon: 'knife' }),
  Leshwi: () => add(fused({ body: 'f', marble: 0.4, shell: '#c8b8a8', under: '#5a1a1a', accent: '#8a1a1a', weapon: 'lance' }), 'train'),
  'The Pursuer': () => fused({ marble: 0.9, shell: '#5a2a20', under: '#1a0e0e', weapon: null, scale: 1.3, bulk: 1.12 }),
  Odium: () => add(robe({ skin: SKIN.pale, tex: 'skin_o2', hair: '#dcd8d0', eye: '#c0a050', main: '#e8e0d0', second: '#d0a840', aura: '#ffb040', weapon: 'staff', scale: 1.08 }), 'hair_short02', 'longbeard'),
  Nale: () => add(coat({ skin: SKIN.deep, hair: '#0e0c0a', main: '#1a1a20', second: '#2a2a30', under: '#16161a', trim: '#c0c4cc', weapon: 'shardblade', scale: 1.1, aura: '#a0b0ff' }), 'hair_short04'),
  Mraize: () => add(coat({ skin: SKIN.fair, main: '#3a2a4a', second: '#1a1a20', trim: '#8a70b0' }), 'hair_short04'),
  Azure: () => add(coat({ body: 'f', skin: SKIN.fair, hair: '#0e0e10', main: '#2a4a8a', accent: '#2a4a8a', metal: '#8a9098' }), 'hair_bob02', 'cuirass', 'cape'),
  Zahel: () => add(robe({ skin: SKIN.fair, hair: '#2a201a', tex: 'skin_m2', main: '#7a6a54', second: '#5a4a3a', weapon: 'sword' }), 'hair_long01', 'scruff'),
  Taln: () => add(plain({ skin: SKIN.deep, hair: '#0e0c0a', scale: 1.14, bulk: 1.15, second: '#6a5a48', weapon: 'shardblade', grime: 0.5 }), 'hair_long01', 'scruff'),
  Ash: () => add(dress({ skin: SKIN.deep, hair: '#0e0c0a', main: '#4a3a3a', second: '#6a5a50', weapon: 'shardblade' }), 'hair_long01'),
  Kalak: x => x.after('wok-prologue') ? add(robe({ tex: 'skin_o', hair: '#5a5048', main: '#5a3a7a', scale: 0.94, bulk: 0.94, fuzz: 0.35, weapon: 'tome' })) : add(coat({ skin: SKIN.fair, main: '#5a4a6a', accent: '#6a5a7a', weapon: 'shardblade', scale: 1.06 }), 'hair_long01', 'cape'),
  Cord: x => x.look === 'shardbearer' || x.fight ? plate({ body: 'f', metal: '#8a8a90' }) : generic('horneater', 'Cord', 'woman'),
  Vstim: () => add(coat({ skin: SKIN.fair, tex: 'skin_o', hair: '#dcd8d0', main: '#6a3a5a', accent: '#a04a2a' }), 'hair_short04', 'longbrows', 'fez'),
  Fen: () => add(gown({ skin: SKIN.fair, tex: 'skin_of', hair: '#dcd8d0', main: '#2a4a6a' }), 'hair_updo', 'longbrows', 'crown'),
  Evi: () => add(gown({ skin: SKIN.pale, hair: '#c09a68', eye: '#b0a060', main: '#7a8a5a' }), 'hair_long01'),
  Rushu: () => robe({ body: 'f' }),
  Tyn: () => add(coat({ body: 'f', main: '#6a4a3a', weapon: 'knife' }), 'hair_bob02'),
  Yanagawn: () => add(robe({ skin: SKIN.dark, main: '#8a5a1a', second: '#d8b050' }), 'hair_short04', 'crown'),
  Ishikk: () => add(plain({ skin: SKIN.brown, second: '#a89a78' }), 'hair_short04'),
  // supporting cast
  Nikli: () => add(plain({ skin: SKIN.brown, hair: '#15100e', second: '#8a7a5a', accent: '#3a5a66', weapon: 'knife' }), 'hair_short04', 'sash'),
  Arclo: () => add(robe({ skin: SKIN.brown, tex: 'skin_o', hair: '#b8b4ac', main: '#8a7a5a' }), 'hair_short04', 'beard'),
  Kadash: () => add(robe({ tex: 'skin_o', hair: '#4e4844', bulk: 1.06 }), 'beard'),
  Vathah: x => add(plain({ hair: '#2e2016', second: '#4a4a40', under: '#2e2a26', leather: '#3e2c20', scale: 1.08, weapon: 'sword', grime: 0.3, aura: x.after('row-prologue') ? '#ff8a6a' : undefined }), 'hair_short02', 'beard', 'vest', 'bracers'),
  Sebarial: () => add(coat({ tex: 'skin_o', hair: '#2a2420', main: '#8a6a2a', second: '#e0d4b8', trim: '#e0c070', bulk: 1.16, scale: 0.98, eye: '#6a8a6a' }), 'hair_short01', 'beard', 'sash'),
  Aladar: () => add(coat({ skin: SKIN.brown, main: '#3a2a30', second: '#c8b8a0', trim: '#c8a860', scale: 1.07, bulk: 0.95, eye: '#a08a50' }), 'scruff'),
  Ialai: x => add(gown({ tex: 'skin_of', main: x.after('row-prologue') ? '#2a3a2e' : '#2f5a36', second: '#1e3a26', eye: '#6a8a6a', bulk: x.after('row-prologue') ? 0.94 : 1.04 }), 'hair_updo', 'spikes'),
  Palona: () => add(gown({ skin: SKIN.herdaz, tex: 'skin_f2', hair: '#1a1410', main: '#8a4a2a', second: '#5a2a1a' }), 'hair_long01'),
  'Lin Davar': () => add(coat({ skin: SKIN.pale, tex: 'skin_o', hair: '#6a3a24', main: '#6e2a26', second: '#3a2a24', trim: '#b8a070', eye: '#6a8a6a', bulk: 1.08 }), 'hair_short02', 'beard'),
  Balat: x => x.look === 'soldier' ? add(minus(soldier({ skin: SKIN.pale, hair: '#4a2c1c', second: '#8a6a2a', eye: '#6a8a6a' }), 'cap'), 'hair_short01') : add(coat({ skin: SKIN.pale, hair: '#4a2c1c', main: '#6e2a26', second: '#c8b8a0', eye: '#6a8a6a' }), 'hair_short01'),
  Jushu: () => add(coat({ skin: SKIN.pale, hair: '#5a3020', main: '#5a3a30', second: '#a89880', eye: '#6a8a6a', bulk: 0.95 }), 'hair_short04', 'scruff'),
  Wikim: () => add(coat({ skin: SKIN.pale, hair: '#3a2418', main: '#3a3a44', second: '#8a8078', eye: '#6a8a6a', bulk: 0.92, stubble: 0.05 }), 'hair_short02'),
  'The Mink': () => add(coat({ skin: SKIN.herdaz, tex: 'skin_o', hair: '#a8a49c', main: '#5a4a3a', second: '#b8a888', trim: '#8a7a60', scale: 0.93, bulk: 0.95 }), 'hair_short04', 'scruff'),
  Nohadon: x => x.note && /silver|old|spry/i.test(x.note) ? add(robe({ skin: SKIN.brown, tex: 'skin_o2', hair: '#c8c4bc', main: '#b8ac90' }), 'hair_short02', 'beard') : add(robe({ skin: SKIN.brown, hair: '#15100e', main: '#cfc8b8', second: '#b09a70', scale: 1.05 }), 'hair_long01', 'beard', 'crown'),
  Roshone: x => x.look === 'commoner_m' ? add(plain({ tex: 'skin_o', hair: '#4e4844', eye: '#5a8a5a', second: '#6e6454', grime: 0.5 }), 'hair_short02', 'scruff') : add(coat({ tex: 'skin_o', hair: '#2a201a', eye: '#5a8a5a', main: '#5a3a7a', second: '#b08a30', bulk: 1.08 }), 'hair_short02', 'beard'),
  Drehy: x => add((x.after('wor-prologue') ? coat : bridge)({ skin: SKIN.fair, hair: '#b08a48', scale: 1.07, bulk: 0.95, weapon: 'spear' }), 'hair_short01'),
  Drlwan: () => add(coat({ body: 'f', skin: SKIN.fair, hair: '#d8d4cc', main: '#1f5a4a', second: '#d8ccb8', trim: '#d8b860', scale: 0.95 }), 'hair_braid01', 'longbrows'),
  Tozbek: () => add(coat({ skin: SKIN.fair, hair: '#d8d4cc', main: '#7a2a26', second: '#b08a30', bulk: 1.12, weapon: 'knife' }), 'hair_short02', 'longbrows'),
  Tvlakv: () => add(coat({ skin: SKIN.fair, tex: 'skin_o', hair: '#c8c4bc', main: '#6a5a3a', second: '#8a7a62', accent: '#5a3a2a', bulk: 1.14, weapon: 'knife' }), 'hair_short02', 'longbrows', 'fez'),
  Mrall: () => add(minus(soldier({ skin: SKIN.fair, hair: '#d8d4cc', second: '#a85a22', scale: 1.14, bulk: 1.16, weapon: 'axe' }), 'cap'), 'longbrows'),
  Noura: () => add(robe({ body: 'f', skin: SKIN.dark, tex: 'skin_of', hair: '#a8a49c', main: '#6a2a4a', second: '#c8a050' }), 'hair_braid01'),
  Gawx: x => x.after('ed-001') ? N.Yanagawn(x) : { body: 'c', skin: SKIN.dark, hair: '#100c0a', second: '#7c7068', under: '#3a3430', parts: [...B, 'hair_short04', 'tunic', 'tails', 'trousers', 'boots'], weapon: 'knife', scale: 1.05 },
  'The Stump': () => add(dress({ skin: SKIN.dark, tex: 'skin_of', hair: '#b0aca4', main: '#5a4a3a', second: '#8a7a62', bulk: 0.92 }), 'hair_braid01'),
  Ki: () => add(coat({ body: 'f', skin: '#c8a070', hair: '#c09a48', main: '#1c1c22', second: '#2a2a30', under: '#16161a', trim: '#c0c4cc', weapon: 'shardblade', aura: '#a0b0ff' }), 'hair_braid01'),
  Godeke: () => add(robe({ main: '#5a6a4a', scale: 1.05, bulk: 0.93, aura: '#70e080' }), 'scruff'),
  Malata: () => add(coat({ body: 'f', skin: SKIN.fair, hair: '#5a3020', main: '#7a3a24', second: '#3a2a24', aura: '#ff7030', weapon: 'shardblade' }), 'hair_bob02'),
  Zu: () => add(coat({ body: 'f', skin: '#c8a070', hair: '#c09a48', main: '#7a5a2a', second: '#a08a68', aura: '#ffa040', weapon: 'hammer' }), 'hair_long01'),
  Iyatil: () => add(plain({ body: 'f', second: '#2e2a2c', under: '#1e1c20', accent: '#4a2a2a', dark: '#8a5a3a', weapon: 'knife', scale: 0.95 }), 'hair_bob02', 'mask', 'vest', 'bracers'),
  Aesudan: () => add(gown({ main: '#7a1e24', second: '#3a1a1e', eye: '#a08a50' }), 'hair_updo', 'crown', 'spikes'),
  Relis: x => x.look === 'shardbearer' || x.fight ? plate({ metal: '#2a2a30', trim: '#8a8a90' }) : add(coat({ main: '#2a2a30', second: '#7a2a26', eye: '#8a8a70' }), 'hair_swept'),
  // spren
  Syl: () => spren('f', '#8ac4ff'),
  Pattern: () => ({ ...generic('cryptic', 'Pattern', ''), small: true }),
  Wyndle: () => spren('m', '#5a9a48', { hair: '#3a7a30', main: '#4a7a3a', second: '#8ac070' }),
  Timbre: () => ({ kind: 'wisp', color: '#ffe8c0' }),
  Stormfather: () => ({ kind: 'wisp', color: '#90b8ff', big: true, storm: true }),
  'The Sibling': () => ({ kind: 'wisp', color: '#80ffe0', big: true }),
  Nightblood: () => ({ kind: 'sword', color: '#a060ff' }),
  Maya: () => spren('f', '#8a7a5a', { hair: '#6a5a40', aura: '#6a8a5a', full: true }),
  Ivory: () => spren('m', '#24242e', { hair: '#18181e', main: '#1a1a22', second: '#2a2a34', aura: '#6050a0' }),
  Ulim: () => spren('m', '#ff5040', { hair: '#ff8060' }),
  Rua: () => spren('m', '#8ac4ff'),
  Notum: () => spren('m', '#8ac4ff', { full: true }),
  'Sja-anat': () => spren('f', '#1a1a24', { hair: '#101018', main: '#121218', second: '#1a1a24', aura: '#a0a0ff', full: true, weapon: 'staff' }),
  Honor: () => add(robe({ skin: SKIN.deep, tex: 'skin_o2', hair: '#dcd8d0', main: '#c8a040', second: '#f0e0b0', aura: '#ffe9a0', scale: 1.1 }), 'hair_short02', 'beard'),
  Jezrien: () => add(coat({ main: '#d8d4c8', second: BLUE, accent: BLUE, trim: '#c8a040', weapon: 'shardblade', scale: 1.08 }), 'hair_short02', 'beard', 'cape'),
  Ishar: x => x.foe ? plate({ metal: '#b8b0a0', glow: '#ffe9a0' }) : add(robe({ skin: SKIN.pale, tex: 'skin_o2', hair: '#dcd8d0', main: '#b8b0a0', second: '#8a8478', weapon: 'shardblade', aura: '#ffe9a0' }), 'hair_long01', 'longbeard'),
  Cultivation: () => add(gown({ skin: SKIN.brown, hair: '#1a1410', tex: 'skin_f2', main: '#3a6a34', second: '#5a8a40', aura: '#80ff90', scale: 1.1 }), 'hair_long01'),
  Nightwatcher: () => spren('f', '#2a5a3a', { hair: '#3a7a4a', aura: '#50c080', full: true, scale: 1.3 }),
  'Chiri-Chiri': () => ({ kind: 'creature', model: 'larkin', scale: 0.8, fly: 1.4, tint: '#c0a0ff' }),
};
Object.assign(N, { Kelek: N.Kalak, Arshqqam: N['The Stump'], 'Herdazian general': N['The Mink'], 'Figure in gold': N.Honor, 'The Mistress': N.Ash, Pom: N.Ash, 'Azish ambassador': N.Nale, Constable: N.Nale, 'Caravan scout': N.Tyn, 'The Messenger': N.Wit, 'Fused hunter': N['The Pursuer'], 'Scarred stranger': N.Mraize, 'Red spren': N.Ulim, 'Sword-nimi': N.Nightblood, 'The Sword': N.Nightblood, 'King Gavilar': N.Gavilar, 'King Elhokar': N.Elhokar, 'Assassin in White': N.Szeth, 'Parshendi Shardbearer': N.Eshonai, 'Amaram, host of Yelig-nar': N.Amaram, Darkness: N.Nale, Hoid: N.Wit, Vyre: N.Moash, 'Face in the storm': N.Stormfather, 'Voice in the storm': N.Stormfather });
N.Veil = x => N.Shallan({ ...x, look: 'rogue' }); // Before Shallan's personas, a "Radiant" is an ancient knight in silver Plate.
N.Radiant = x => x.after('ob-prologue') ? N.Shallan({ ...x, fight: true, ideal: 3 }) : plate({ metal: '#c8ccd4', trim: '#e0e4ec', glow: '#bfe0ff', aura: '#9fd0ff' });

const POV_LOOK = { Ishikk: 'commoner_m', Balat: 'noble_m', Axies: 'rogue', Baxil: 'rogue', Geranid: 'scholar_f', Ym: 'commoner_m', Lhan: 'ardent', Hauka: 'soldier', Puuli: 'commoner_m', Ellista: 'ardent', Kaza: 'rogue', Mem: 'commoner_f', Sheler: 'officer', Palona: 'noble_f', Yalb: 'thaylen_m', Nikli: 'commoner_m', Adin: 'child' };

// ---------------------------------------------------------------- faces
/** Axes along which faces differ, in the order tests/stormlight/art/faces.py stores them. */
export const FACE_AXES = ['jaw', 'chin', 'nose', 'nostrils', 'cheeks', 'cheekbones', 'lips', 'brow', 'eyes', 'west', 'south', 'age',
  'length', 'width', 'hook', 'mouth', 'stern', 'tilt', 'skew', 'skew2', 'taper', 'profile', 'singer', 'grown'];
const FACES = {
  Kaladin: { jaw: 0.3, chin: 0.3, nose: 0.3, cheeks: -0.6, cheekbones: 0.7, brow: 0.5, west: -0.3, length: 0.5, width: -0.2, stern: 0.6, tilt: 0.3, lips: -0.1 },
  Shallan: { jaw: -0.3, chin: -0.1, nose: -0.3, cheeks: 0.1, eyes: 0.3, lips: 0.1, west: 0.8, hook: -0.5, taper: 0.3, tilt: -0.3, stern: -0.3, grown: 0.4 },
  Dalinar: { jaw: 1, chin: 0.4, nose: 0.3, nostrils: 0.8, cheeks: 0, cheekbones: 0.4, brow: 0.9, eyes: -0.3, age: 0.8, width: 0.6, hook: 0.6, stern: 0.7, skew: 1, skew2: 0.8, lips: -0.3, mouth: 0.3 },
  Adolin: { jaw: 0.5, chin: 0.4, nose: 0, cheeks: 0, cheekbones: 0.5, lips: 0.3, eyes: 0.3, west: 0.5, stern: -0.5, taper: 0.1, grown: 0.5, mouth: 0.2 },
  Jasnah: { jaw: 0, chin: 0.2, nose: 0.2, nostrils: -0.3, cheeks: -0.3, cheekbones: 0.8, lips: 0.4, eyes: 0.1, west: 0, length: 0.3, width: -0.2, tilt: 0.6, stern: 0.4, taper: 0.4, brow: 0.2 },
  Navani: { jaw: 0.4, cheeks: 0.5, cheekbones: 0.5, lips: 0.4, age: 0.7, width: 0.5, length: -0.2, hook: 0.3, stern: 0.2, mouth: 0.3, west: -0.3 },
  Szeth: { jaw: -0.5, chin: -0.5, nose: -0.5, nostrils: -0.2, cheeks: -0.2, brow: -0.6, eyes: 1, west: 1, tilt: -0.8, length: -0.2 },
  Teft: { jaw: 0.3, nose: 0.4, nostrils: 0.5, cheeks: -0.8, brow: 0.5, age: 0.9, hook: 0.5, stern: 0.6, length: 0.3, skew: -0.8 },
  Rock: { jaw: 0.8, chin: 0.2, nostrils: 0.6, cheeks: 0.6, brow: 0.4, west: 0.7, width: 0.7, stern: -0.5, mouth: 0.5 },
  Lopen: { jaw: -0.3, nose: -0.2, nostrils: 0.5, cheeks: 0.2, lips: 0.4, eyes: 0.4, stern: -0.9, mouth: 0.6, length: -0.3 },
  Huio: { jaw: 0.4, cheeks: 1, nose: -0.3, nostrils: 0.6, width: 0.8, length: -0.5 },
  Sigzil: { jaw: -0.3, cheeks: -0.4, lips: 0.4, south: 1, length: 0.3, width: -0.3, taper: 0.4, stern: 0.2 },
  Renarin: { jaw: -0.5, chin: -0.2, cheeks: -0.4, brow: -0.3, eyes: 0.3, length: 0.4, width: -0.4, taper: 0.5, grown: 0.5 },
  Moash: { jaw: 0.4, chin: 0.5, nose: 0.7, cheeks: -0.7, cheekbones: 0.7, brow: 0.5, hook: 0.9, stern: 0.7, length: 0.3 },
  Taravangian: { jaw: -0.4, chin: 0.4, nose: 0.7, cheeks: -0.8, age: 1, west: 0.6, length: 0.5, hook: 0.6, stern: -0.3 },
  Wit: { jaw: -0.2, chin: 0.5, nose: 0.7, nostrils: -0.5, cheeks: -0.5, cheekbones: 0.7, brow: 0.2, west: 1, length: 0.5, width: -0.4, hook: 0.5, taper: 0.4, stern: -0.3, skew2: 0.6, lips: -0.4 },
  Elhokar: { jaw: -0.3, chin: -0.5, nose: 0.5, cheeks: 0.2, lips: 0.4, hook: 0.4, length: 0.3 },
  Gavilar: { jaw: 0.8, chin: 0.5, nose: 0.4, brow: 0.5, age: 0.4, width: 0.3 },
  Sadeas: { jaw: 0.5, cheeks: 0.9, nostrils: 0.6, eyes: -0.5, age: 0.6, width: 0.7, stern: 0.4 },
  Amaram: { jaw: 0.8, chin: 0.6, cheekbones: 0.6, age: 0.3, cheeks: -0.3 },
  Lirin: { jaw: -0.4, nose: 0.5, cheeks: -0.7, age: 0.6, length: 0.4, width: -0.4 },
  Hesina: { cheeks: 0.4, cheekbones: 0.3, age: 0.5, stern: -0.5, width: 0.3 },
  Nale: { jaw: 0.6, chin: 0.4, cheeks: -0.7, cheekbones: 0.9, brow: 0.6, south: 1, stern: 0.8, length: 0.4 },
  Taln: { jaw: 1, cheeks: -0.3, brow: 0.8, nostrils: 0.5, south: 1, width: 0.5, stern: 0.6 },
  Ash: { cheeks: -0.5, cheekbones: 0.9, lips: 0.4, south: 1, length: 0.4 },
  Rysn: { cheeks: 0.3, nose: -0.3, eyes: 0.3, west: 0.8, length: -0.3, grown: 0.5 },
  Lift: { cheeks: 0.3, nose: -0.3, eyes: 0.4, lips: 0.3, stern: -0.5 },
  Syl: { jaw: -0.4, chin: -0.2, nose: -0.5, eyes: 0.6, cheekbones: 0.3, taper: 0.6, grown: 0.3 },
  Odium: { nose: 0.6, cheekbones: 0.7, brow: 0.5, age: 0.8, west: 0.8, hook: 0.5 },
  Mraize: { jaw: 0.3, nose: 0.6, cheeks: -0.8, cheekbones: 0.8, west: 0.7, hook: 0.5, stern: 0.5 },
  Zahel: { jaw: 0.5, nose: 0.4, brow: 0.6, age: 0.4, west: 0.8, stern: 0.6 },
  Gaz: { jaw: 0.3, nostrils: 0.7, cheeks: 0.5, age: 0.5, stern: 0.6, width: 0.5 },
  Yanagawn: { jaw: -0.4, cheeks: 0.3, eyes: 0.4, south: 0.9, age: -0.6, grown: 0 },
  Cenn: { jaw: -0.4, cheeks: 0.3, eyes: 0.4, age: -0.6, grown: 0 },
  Sebarial: { jaw: 0.5, cheeks: 1, nose: 0.2, nostrils: 0.6, eyes: -0.3, age: 0.6, width: 0.9, stern: -0.4 },
  Aladar: { jaw: -0.2, chin: 0.5, nose: 0.6, cheeks: -0.7, cheekbones: 0.7, age: 0.4, length: 0.7, width: -0.5 },
  Ialai: { cheeks: 0.4, lips: 0.6, cheekbones: 0.4, age: 0.6, width: 0.4 },
  Vathah: { jaw: 0.5, nose: 0.4, cheeks: -0.5, brow: 0.6, age: 0.4, length: 0.6, stern: 0.6 },
  Kadash: { jaw: 0.7, brow: 0.6, nose: 0.3, age: 0.6 },
  'The Mink': { nose: 0.7, cheeks: -0.6, cheekbones: 0.7, age: 0.8, hook: 0.7, stern: -0.5 },
  'Lin Davar': { jaw: 0.6, cheeks: 0.3, brow: 0.6, west: 0.6, age: 0.6, stern: 0.7 },
  Noura: { cheekbones: 0.6, south: 1, age: 0.7, stern: 0.4 },
  'The Stump': { cheeks: -0.9, cheekbones: 0.8, nose: 0.4, south: 0.9, age: 0.9, stern: 0.8 },
  Venli: { singer: 0.7, length: 0.4, taper: 0.4, tilt: 0.5, cheeks: -0.3 },
  Eshonai: { singer: 0.8, jaw: 0.5, stern: 0.5, width: 0.2 },
  Rlain: { singer: 0.8, jaw: 0.5, brow: 0.4, width: 0.3 },
  Leshwi: { singer: 1, length: 0.6, stern: 0.6, tilt: 0.6 },
  Raboniel: { singer: 1, length: 0.8, width: -0.4, stern: -0.3 },
};
const PEOPLE = { shin: { west: 1, eyes: 0.7, jaw: -0.3, brow: -0.4 }, azish: { south: 0.9 }, horneater: { west: 0.6, jaw: 0.5, cheeks: 0.4 }, thaylen_m: { west: 0.7 }, thaylen_f: { west: 0.7 } };
const q = v => Math.round(Math.max(-1, Math.min(1, v)) * 10) / 10;

/** Gives a look its own face, skin and eyes. The same name always gets the same face. */
function person(l, name, look = '', T) {
  if (!l.parts || !l.parts.includes('head') || l.lurk) return l;
  const R = rng('face:' + name), b = l.body || 'm', own = FACES[name], old = /^skin_o/.test(l.tex || '');
  const kin = { ...PEOPLE[look], ...(T?.has('stout') ? { cheeks: 0.8, jaw: 0.5 } : T?.has('thin') ? { cheeks: -0.7, jaw: -0.3 } : {}), ...(T?.has('young') ? { age: -0.5 } : {}) };
  const spread = b === 'c' ? 0.6 : b === 'f' ? 0.75 : 0.9, young = T?.has('young');
  // The first twelve axes keep their old draws; later ones draw from a stream of their own.
  const R2 = rng('face2:' + name);
  const face = FACE_AXES.map((a, i) => {
    const Q = i < 12 ? R : R2, r = (Q() + Q() - 1) * spread;
    if (a === 'skew' || a === 'skew2') return q(own?.[a] ?? (Q() * 2 - 1) * (b === 'c' ? 0.4 : 0.9));
    if (a === 'grown') return b === 'c' ? 0 : q(own?.grown ?? (young ? 0.1 : l.kind ? 0.5 : 0.6 + Q() * 0.4));
    if (a === 'singer') return q(own?.singer ?? (l.marble ? 0.6 + Q() * 0.4 : 0));
    if (own) return q(own[a] ?? (a === 'age' && old ? 0.6 : i >= 12 ? r * 0.3 : 0));
    if (a in kin) return q(kin[a] + r * 0.4);
    if (a === 'age') return q(old ? 0.5 + R() * 0.5 : b === 'c' ? r * 0.3 : 0.15 + r * 0.5);
    if (a === 'south') return q(l.skin === SKIN.dark || l.skin === SKIN.deep ? 0.8 : r * 0.4);
    if (a === 'west') return q(l.skin === SKIN.fair || l.skin === SKIN.pale ? 0.7 : r * 0.7 - 0.1);
    return q(a === 'eyes' || a === 'brow' || a === 'profile' ? r * 0.7 : r);
  });
  // Many strong features at once would tear a face apart.
  const free = i => i < 9 || (i > 11 && i < 18) || i === 20 || i === 21, sum = face.reduce((s, w, i) => s + (free(i) ? Math.abs(w) : 0), 0);
  if (sum > 5) face.forEach((w, i) => { if (free(i)) face[i] = q((w * 5) / sum); });
  const out = { ...l, face };
  const pick = R(), eye = R.pick(EYES), stubble = q(R.range(0.05, 0.5));
  if (l.marble) out.eye ||= '#2a1c18';
  if (l.kind || l.marble) return out;
  if (!out.tex) {
    const west = face[9] > 0.4, worn = face[11] > 0.25;
    out.tex = b === 'c' ? 'skin_c' : b === 'f' ? (own ? 'skin_f' : worn && pick < 0.6 ? 'skin_f4' : pick < 0.5 || west ? 'skin_f' : 'skin_f2')
      : own ? (worn ? 'skin_m2' : 'skin_m') : west && pick < 0.7 ? 'skin_m3' : pick < 0.55 && !worn ? 'skin_m' : 'skin_m2';
  }
  else if (out.tex === 'skin_o' && !own && pick < 0.3) out.tex = 'skin_o2';
  if (b === 'c') out.tex = 'skin_c';
  out.eye ||= eye;
  if (b === 'm' && out.stubble === undefined && !l.parts.some(p => p === 'beard' || p === 'scruff' || p === 'longbeard')) out.stubble = own ? 0.2 : stubble;
  return out;
}
const CANON = new Map(); for (const [n, f] of Object.entries(N)) if (!CANON.has(f)) CANON.set(f, n);
const who = name => (name === 'Veil' || name === 'Radiant' ? 'Shallan' : CANON.get(N[name]) || name);

/** Context for a point in the chronicle. */
export function lookCtx(C, at, o = {}) { return { at, after: id => at >= (C?.at[id] ?? 1e9), ideal: 0, ...o }; }

const HEADWEAR = /^(head|brows|hair_|beard|scruff|longbeard|longbrows|ridges|cords)/;
/** Out of battle a Shardbearer goes bareheaded, so that their face can be seen. */
function bare(l, civil) {
  if (!civil.parts?.includes('head') || (civil.body || 'm') !== (l.body || 'm')) return l;
  const o = { ...l, parts: [...civil.parts.filter(p => HEADWEAR.test(p)), ...l.parts.filter(p => p !== 'helm')] };
  for (const k of ['skin', 'hair', 'eye', 'tex', 'stubble', 'marble', 'shell', 'brow', 'fuzz']) if (civil[k] !== undefined) o[k] = civil[k];
  return o;
}

/** Whether the story knows someone by this name. */
export const known = name => !!name && (Object.hasOwn(N, name) || Object.hasOwn(POV_LOOK, name));
export function lookFor(name, look, note = '', ctx = lookCtx(null, 0)) {
  const x = { ...ctx, look, note };
  if (N[name]) {
    let l = N[name](x);
    if (look === 'shardbearer' && !l.kind && !l.parts.includes('plate') && !['Kaladin', 'Shallan', 'Szeth', 'Nale'].includes(name)) l = plate({ body: l.body === 'f' ? 'f' : 'm', ...(name === 'Dalinar' ? { metal: '#5e646c', trim: '#8a8e94', glow: '#a0c0ff', scale: 1.1, bulk: 1.1 } : {}) });
    if (!x.fight && l.parts?.includes('helm') && name !== 'Radiant') l = bare(l, N[name]({ ...x, look: '', civil: true }));
    return heroOf(person(l, who(name)), who(name), x);
  }
  const kind = look || POV_LOOK[name] || 'commoner_m', said = note || (name === 'Puuli' || name === 'Ym' ? 'old man' : '');
  let l = generic(kind, name || '?', said);
  if (kind === 'shardbearer' && !x.fight && name && !/shardbearer|knight|warrior|champion|guard|soldier|duelist|opponent|foe|enemy|rival|radiant/i.test(name)) l = bare(l, generic(isF(name, said) ? 'noble_f' : 'noble_m', name, said));
  return person(l, name || '?', kind, traitsOf(name, said));
}

// ---------------------------------------------------------------- foes
export function foeLook(kind, name = '', ctx = lookCtx(null, 0), v = 0) { return N[name] ? heroOf(person(foe(kind, name, ctx, v), who(name)), who(name), ctx) : person(foe(kind, name, ctx, v), `${kind}${name}${v}`); }
function foe(kind, name, ctx, v) {
  const D = FOES[kind] || FOES.soldier;
  if (D.model) return { kind: 'creature', model: D.model, scale: D.scale, fly: kind === 'swarm' ? 1 : 0 };
  if (N[name] && !N[name](ctx).kind) { const l = N[name]({ ...ctx, fight: true, foe: true, look: kind === 'shardbearer' ? 'shardbearer' : '' }); return l; }
  const R = rng(name + v), m = R.range(0.1, 0.95), t = name.toLowerCase();
  const livery = /sadeas|amaram/.test(t) ? '#2f5a36' : /kholin/.test(t) ? BLUE : /veden|jah keved/.test(t) ? '#6a2a26' : /tukar|iriali/.test(t) ? '#8a7a3a' : ['#6a2e28', '#5a4a2a', '#3a4a3a', '#4a3a4a'][hash(name) % 4];
  const base = { skin: R.pick([SKIN.alethi, SKIN.tan, SKIN.fair]), hair: R.pick(HAIR), scale: R.range(0.97, 1.05) };
  if (/parsh|singer|listener/.test(t) && ['soldier', 'spearman', 'archer', 'brute', 'thug'].includes(kind)) return warform({ marble: m, weapon: kind === 'archer' ? 'bow' : kind === 'spearman' ? 'spear' : 'axe' });
  switch (kind) {
    case 'soldier': return soldier({ ...base, second: livery, weapon: 'sword' });
    case 'spearman': return soldier({ ...base, second: livery });
    case 'archer': return add(plain({ ...base, second: livery, weapon: 'bow' }), 'hair_short04', 'vest', 'bracers');
    case 'brute': return add(soldier({ ...base, second: livery, scale: 1.14, bulk: 1.18, weapon: 'hammer' }));
    case 'duelist': return add(coat({ ...base, main: livery, weapon: 'sword' }), 'hair_short01');
    case 'assassin': return /white/.test(t) ? N.Szeth(lookCtx(null, 0)) : add(plain({ ...base, second: '#26262c', under: '#1c1c20', accent: '#2a2a30', weapon: 'knife' }), 'hood', 'mask', 'bracers', 'sash');
    case 'thug': return add(plain({ ...base, second: R.pick(EARTH), weapon: R.pick(['mace', 'knife', 'axe']), grime: 0.4 }), 'hair_short04', 'vest', 'scruff');
    case 'shardbearer': return plate({ metal: /gold/.test(t) ? '#c8a040' : /blue/.test(t) ? '#3a5aa0' : R.pick(['#7a8088', '#8a3a2a', '#3a6a4a', '#a08040', '#5a4a7a', '#40444c']) });
    case 'warform': return warform({ marble: m, weapon: R.pick(['axe', 'mace', 'spear']) });
    case 'stormform': return { ...warform({ marble: m, shell: '#6a3a5a', under: '#2a1a2a', glow: '#ff3020', weapon: null, aura: '#ff3040' }), parts: ['head', 'hands', 'suit', 'carapace', 'spines'], eyeGlow: 1, eye: '#ff3020' };
    case 'regal': return { ...warform({ body: v % 2 ? 'f' : 'm', marble: m, shell: '#8a5a7a', under: '#2a2030', glow: '#ff3020', weapon: 'sword' }), parts: ['head', 'hands', 'suit', 'carapace'], eyeGlow: 1, eye: '#ff3020' };
    case 'heavenly': return add(fused({ body: v % 2 ? 'f' : 'm', marble: m, weapon: 'lance', accent: R.pick(['#7a1a1a', '#3a2a5a', '#5a3a1a']) }), 'train');
    case 'pursuer': return N['The Pursuer']();
    case 'deepest': return fused({ marble: m, shell: '#8a8478', under: '#4a4640', weapon: 'knife', bulk: 0.9, parts: ['head', 'hands', 'forearms', 'upperarms', 'suit', 'ridges'], eyeGlow: 1, eye: '#ff3020' });
    case 'fused': return fused({ marble: m, weapon: 'hammer', bulk: 1.15 });
    case 'midnight': return { body: 'm', skin: '#0c0c10', under: '#0a0a0e', glow: '#e0e0ff', aura: '#402060', parts: ['head', 'hands', ['suit', '#0a0a0e', 4]], eyeGlow: 1, eye: '#c8c8ff', weapon: null, lurk: true };
    case 'spren': return spren(v % 2 ? 'f' : 'm', '#2a2440', { hair: '#1a1628', main: '#1a1628', second: '#2a2440', aura: '#9060ff', full: true, weapon: 'sword' });
    case 'skybreaker': return add(coat({ ...base, main: '#1a1a20', second: '#2a2a30', under: '#16161a', trim: '#c0c4cc', weapon: 'shardblade', aura: '#a0b0ff' }), 'hair_short04');
    default: return add(plain({ ...base, weapon: 'staff' }), 'hair_short02', 'vest');
  }
}

export function allyLook(a, hero, ctx, v = 0) { return person(ally(a, hero, ctx, v), `ally${hero}${v}`); }
function ally(a, hero, ctx, v) {
  const R = rng('ally' + v);
  if (a.summoned === 'warpair' || (!a.summoned && hero === 'venli')) return warform({ marble: R.range(0.1, 0.9) });
  if (a.summoned === 'army') return { ...soldier({ second: '#8a3a5a', under: '#3a2434', metal: '#a08898', weapon: v % 2 ? 'sword' : 'spear' }), aura: '#ff7ac0', ghostly: true };
  if (a.summoned === 'bargain' || hero === 'rysn') return add(generic('thaylen_m', 'guard' + v, ''), 'cuirass');
  if (a.summoned === 'edict' || hero === 'taravangian') return soldier({ second: '#a0602a', weapon: 'spear' });
  if (hero === 'kaladin' || hero === 'bridge') return add((ctx.after('wor-prologue') ? coat : bridge)({ weapon: 'spear', skin: R.pick([SKIN.alethi, SKIN.tan, SKIN.dark]) }), R.pick(['hair_short01', 'hair_short02', 'hair_short04']));
  return soldier({ weapon: R.pick(['spear', 'sword']) });
}

export function companionFor(pov, ctx) {
  const c = { Kaladin: ctx.after('wok-002') && !ctx.era && 'Syl', Shallan: ctx.after('wor-006') && !ctx.era && 'Pattern', Lift: 'Wyndle', Venli: ctx.after('ob-i6') && !ctx.era && 'Timbre', Rysn: ctx.after('ob-prologue') && 'Chiri-Chiri' }[pov];
  return c || null;
}
