// Reads a line of dialogue: when each word falls, which are stressed, what they ask the body to do,
// and the blended mouth shapes that say them.
import { clamp, hash, rng, smooth } from '../core/math.js';
import { ANIM as T } from './tuning.js';

export const VISEMES = ['A', 'E', 'I', 'O', 'U', 'M', 'F', 'L', 'S', 'C', 'T', 'R', 'W'];
const VI = {}; VISEMES.forEach((k, i) => (VI[k] = i));
const NV = VISEMES.length;
export const blankVisemes = () => Object.fromEntries(VISEMES.map(k => [k, 0]));
// Shapes for faces that know only the first seven.
export const LEGACY = { A: 'A', E: 'E', I: 'I', O: 'O', U: 'U', M: 'M', F: 'F', L: 'E', S: 'I', C: 'I', T: 'E', R: 'U', W: 'U' };
const JAW = { A: 1, E: 0.6, I: 0.4, O: 0.75, U: 0.35, M: 0, F: 0.15, L: 0.5, S: 0.25, C: 0.3, T: 0.35, R: 0.35, W: 0.25 };
const VOWEL = new Set(['A', 'E', 'I', 'O', 'U']);

// ---------------------------------------------------------------- spelling to mouth shapes
const SAY = {
  i: 'AI', im: 'AIM', ill: 'AIL', ive: 'AIF', id: 'AID', a: 'E', the: 'TE', to: 'SU', do: 'SU', you: 'IU', your: 'IOR', youre: 'IOR', of: 'AF', one: 'WAS', once: 'WASS', two: 'SU',
  who: 'U', what: 'WAS', was: 'WAS', were: 'WR', are: 'AR', is: 'IS', my: 'MAI', by: 'MAI', why: 'WAI', no: 'SOU', go: 'SOU', so: 'SOU', oh: 'OU', ooh: 'U', ah: 'A', ha: 'A', haha: 'AA',
  mm: 'MM', mmm: 'MM', hmm: 'MM', shh: 'CC', ugh: 'A', uh: 'A', um: 'AM', er: 'R', hey: 'EI', they: 'TEI', their: 'TER', there: 'TER', where: 'WER', here: 'IR', have: 'AF', give: 'SIF',
  live: 'LIF', love: 'LAF', come: 'SAM', some: 'SAM', done: 'SAS', gone: 'SOS', move: 'MUF', said: 'SES', says: 'SES', does: 'SAS', could: 'SUS', would: 'WUS', should: 'CUS',
  people: 'MIML', eye: 'AI', eyes: 'AIS', friend: 'FRES', heart: 'ARS', great: 'SREIS', break: 'MREIS', been: 'MIS', any: 'ESI', many: 'MESI',
  shrek: 'CRES', fiona: 'FIOUSE', donkey: 'SOSI', puss: 'MUS', charming: 'CARMIS', harold: 'AROLS', lillian: 'LILIES', father: 'FATER', mother: 'MATER', brother: 'MRATER', other: 'ATER',
  water: 'WOSR', want: 'WOS', watch: 'WOC', walk: 'WOS', talk: 'SOS', all: 'OL', call: 'SOL', ball: 'MOL', fall: 'FOL', small: 'SMOL', put: 'MUS', pull: 'MUL', full: 'FUL', push: 'MUC',
  know: 'SOU', now: 'SAU', how: 'AU', out: 'AUS', our: 'AUR', down: 'SAUS', town: 'SAUS', own: 'OUS', show: 'COU', grow: 'SROU', throw: 'TROU', slow: 'SLOU', low: 'LOU',
  sure: 'CUR', only: 'OUSLI', over: 'OUFR', open: 'OUMS', okay: 'OUSEI', ok: 'OUSEI', yes: 'IES', yeah: 'IEA', wow: 'WAU', hello: 'ELOU', good: 'SUS', look: 'LUS', book: 'MUS', took: 'SUS',
  enough: 'ISAF', though: 'TOU', through: 'TRU', thought: 'TOS', laugh: 'LAF', tough: 'SAF', princess: 'MRISES', prince: 'MRIS', king: 'SIS', queen: 'SWIS', fairy: 'FERI', ogre: 'OUSR',
  maybe: 'MEIMI', comes: 'SAMS', coming: 'SAMIS', something: 'SAMTIS', someone: 'SAMWAS', somebody: 'SAMMASI', sometimes: 'SAMSAIMS', everyone: 'EFRIWAS', anyone: 'ESIWAS',
  nothing: 'SATIS', money: 'MASI', honey: 'ASI', wonder: 'WASR', wonderful: 'WASRFUL', world: 'WRLS', work: 'WRS', word: 'WRS', worse: 'WRS', worst: 'WRSS', sorry: 'SORI',
  tonight: 'SUSAIS', today: 'SUSEI', together: 'SUSETR', again: 'ESES', away: 'EWEI', about: 'EMAUS', because: 'MISOS', really: 'RILI', very: 'FERI', every: 'EFRI', never: 'SEFR', ever: 'EFR',
  old: 'OULS', told: 'SOULS', hold: 'OULS', cold: 'SOULS', gold: 'SOULS', most: 'MOUS', both: 'MOUT', find: 'FAIS', kind: 'SAIS', mind: 'MAIS', child: 'CAILS', behind: 'MIAIS',
  being: 'MIIS', going: 'SOUIS', doing: 'SUIS', idea: 'AISIE', family: 'FAMLI', beautiful: 'MIUSIFUL', castle: 'SASL', listen: 'LISS', often: 'OFS', half: 'AF',
  me: 'MI', we: 'WI', he: 'I', she: 'CI', be: 'MI', this: 'TIS', that: 'TAS', then: 'TES', them: 'TEM', with: 'WIT', think: 'TIS', thing: 'TIS', thank: 'TAS', thanks: 'TASS',
  dont: 'SOUS', wont: 'WOUS', cant: 'SAS', isnt: 'ISS', its: 'IS', thats: 'TAS', whats: 'WAS', lets: 'LES',
};
const RULES = [
  ['tion', 'CS'], ['sion', 'CS'], ['ough', 'O'], ['augh', 'A'], ['eigh', 'EI'], ['igh', 'AI'], ['tch', 'C'], ['sch', 'S'], ['dge', 'C'],
  ['th', 'T'], ['sh', 'C'], ['ch', 'C'], ['ph', 'F'], ['wh', 'W'], ['ck', 'S'], ['ng', 'S'], ['qu', 'SW'], ['gh', ''],
  ['ee', 'I'], ['ea', 'I'], ['ie', 'I'], ['ei', 'EI'], ['oo', 'U'], ['ou', 'AU'], ['ow', 'AU'], ['oa', 'OU'], ['oi', 'OI'], ['oy', 'OI'], ['ai', 'EI'], ['ay', 'EI'], ['au', 'O'], ['aw', 'O'], ['ew', 'IU'], ['ue', 'U'], ['ui', 'U'], ['ey', 'I'],
  ['ear', 'IR'], ['er', 'R'], ['ir', 'R'], ['ur', 'R'], ['ar', 'AR'], ['or', 'OR'],
];
const ONE = { a: 'A', e: 'E', i: 'I', o: 'O', u: 'A', y: 'I', m: 'M', b: 'M', p: 'M', f: 'F', v: 'F', l: 'L', r: 'R', w: 'W', j: 'C', s: 'S', z: 'S', t: 'S', d: 'S', n: 'S', k: 'S', g: 'S', c: 'S', x: 'S', q: 'S', h: '' };
const LONG = { a: 'EI', e: 'I', i: 'AI', o: 'OU', u: 'IU' };
const spelled = new Map();
export function shapesOf(word) {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  let s = spelled.get(w); if (s !== undefined) return s;
  s = SAY[w];
  if (s === undefined) {
    s = ''; let x = w;
    if (x.length > 4 && /[^aeiou]es$/.test(x) && !/(s|x|z|ch|sh|g|c)es$/.test(x)) return remember(w, shapesOf(x.slice(0, -1)) + 'S');
    if (x.length > 4 && /[^aeiou]ed$/.test(x) && !/[td]ed$/.test(x)) return remember(w, shapesOf(x.slice(0, -1)) + 'S');
    if (x.length > 5 && x.endsWith('ing')) return remember(w, shapesOf(/[aeiou][^aeiouwxy]ing$/.test(x) && x.length < 8 ? x.slice(0, -3) + 'e' : x.slice(0, -3)) + 'IS');
    if (x.length > 5 && x.endsWith('ly')) return remember(w, shapesOf(x.slice(0, -2)) + 'LI');
    if (x.startsWith('kn') || x.startsWith('wr')) x = x.slice(1);
    const magic = /[aeiou][^aeiouy]e$/.test(x) && x.length > 3;
    if (/[^aeiou]e$/.test(x) && x.length > 3 && !x.endsWith('le')) x = x.slice(0, -1);
    else if (/[^aeiou]le$/.test(x)) x = x.slice(0, -1);
    for (let i = 0; i < x.length;) {
      const ch = x[i], nx = x[i + 1] || '';
      if (ch === nx && ch !== 'e' && ch !== 'o') { i++; continue; }
      let hit = false;
      for (const [p, r] of RULES) if (x.startsWith(p, i)) { if (p.length === 2 && p[1] === 'r' && /[aeiouy]/.test(x[i + 2] || '')) break; s += r; i += p.length; hit = true; break; }
      if (hit) continue;
      if (magic && i === x.length - 2 && LONG[ch]) s += LONG[ch];
      else if (ch === 'c' && /[eiy]/.test(nx)) s += 'S';
      else if (ch === 'g' && /[eiy]/.test(nx) && i > 0) s += 'C';
      else if (ch === 'y' && i === 0) s += 'I';
      else if (ch === 'y' && i === x.length - 1 && x.length <= 3) s += 'AI';
      else s += ONE[ch] || '';
      i++;
    }
    if (!s) s = 'E';
  }
  return remember(w, s);
}
function remember(w, s) { if (spelled.size > 4000) spelled.clear(); spelled.set(w, s); return s; }

// ---------------------------------------------------------------- meaning
const WEAK = new Set('a an the of to in on at for and or but is am are was were be been it its i you he she we they me him her us them my your his our their this that with as by from do does did have has had will would can could shall should may might must so if than then there just im ill ive youre dont thats whats lets'.split(' '));
const STRONG = new Set('no never not nothing nobody stop wait now why what how who yes please help love hate always everything everyone all only must mine really very nevermore impossible'.split(' '));
// Words that suggest a gesture.
const CUES = [
  ['stop', /^(stop|wait|halt|hold|enough|whoa|easy|calm|quiet|silence|freeze|stay|back|listen|excuse|pardon|sorry)$/],
  ['no', /^(no|nope|never|not|nothing|nobody|cannot|cant|wont|dont|didnt|isnt|wasnt|neither|nor|nah|refuse|impossible)$/],
  ['yes', /^(yes|yeah|yep|aye|indeed|exactly|absolutely|certainly|agreed|course|right|true|sure|fine|okay|ok|alright)$/],
  ['self', /^(me|mine|myself|my|im|i|ill|ive)$/],
  ['you', /^(you|your|yours|youre|youll|yourself|thou)$/],
  ['there', /^(there|that|those|over|yonder|look|see|behold|away|go|leave|out|off|beyond|ahead|behind|outside|inside|into)$/],
  ['here', /^(here|this|come|take|give|welcome|closer)$/],
  ['up', /^(up|above|sky|high|higher|top|heaven|heavens|rise|fly|tower|stars|sun|moon|tall|above)$/],
  ['down', /^(down|below|under|low|ground|floor|fall|sit|bottom|drop)$/],
  ['big', /^(big|huge|giant|enormous|great|grand|whole|everything|everyone|everybody|all|world|entire|magnificent|amazing|wonderful|glorious|massive|vast|kingdom|magic|magical|ever|forever|happily)$/],
  ['small', /^(small|little|tiny|bit|wee|slightly|barely|pinch|just|only|merely|simply|teeny)$/],
  ['count', /^(one|two|three|four|five|first|second|third|once|twelve|hundred|thousand|number)$/],
  ['love', /^(love|loved|heart|dear|darling|sweetheart|honey|promise|swear|honest|honestly|truly|believe|trust|feel|thank|thanks|grateful|miss|missed|care)$/],
  ['ask', /^(why|what|how|where|who|huh|maybe|perhaps|whatever|guess|suppose|dunno|eh|um|uh|er|well|anyway)$/],
  ['think', /^(think|thought|wonder|hmm|hm|remember|idea|plan|suppose|consider|curious|interesting|seems)$/],
  ['fight', /^(fight|kill|crush|smash|destroy|attack|charge|strike|punch|hit|power|strong|must|will|ready|now|hurry|quick|run|move)$/],
  ['laugh', /^(ha|haha|hahaha|heh|hehe|ho|hah|hee)$/],
  ['gasp', /^(oh|ooh|wow|whoa|gasp|ah|aah|eek|yikes|whoa|goodness|heavens|egad)$/],
  ['gross', /^(ew|eww|ugh|yuck|gross|disgusting|revolting|hideous|foul|stink|stinks|filthy|vile|bleh)$/],
];
const cueOf = w => { for (const [c, r] of CUES) if (r.test(w)) return c; return null; };

// What stage directions say about delivery.
const DIRS = [
  ['laugh', /laugh|chuckl|giggl|cackl|snicker|guffaw/], ['sigh', /sigh|exhal|groan|weary|exhaust|tired|defl/], ['gasp', /gasp|startl|yelp|shriek|scream|squeal|horrif/],
  ['hush', /whisper|hush|mutter|murmur|under (his|her|my) breath|aside|to (him|her)self|quiet|soft|barely|conspirat|secret/],
  ['loud', /shout|yell|bellow|boom|roar|call|bark|loud|thunder|announc|proclaim/], ['fast', /rapid|quick|frantic|rush|babbl|top speed|breathless|brisk|hurried|rambl/],
  ['slow', /slow|drawl|deliberat|measured|languid|drowsy|sleepy|linger/], ['dry', /dry|flat|deadpan|monoton|sarcas|unimpress|bored|droll/],
  ['proud', /proud|heroic|grand|pompous|smug|boast|regal|lofty|haughty|vain|preen|triumphant|majestic/], ['shy', /sheepish|awkward|hesitan|nervous|timid|shy|embarrass|mortif|bashful|meek|stammer|stutter|fidget/],
  ['lean', /lean|conspirat|confid|intimate|earnest|pressing|insist|peer|squint|suspicious|menac|threat|loom/], ['back', /back(ing)? away|recoil|defensive|winc|flinch|disgust|repuls|appall|offended|indignant|affront/],
  ['icy', /icy|cold|clipped|curt|stiff|stern|through (gritted |clenched )?teeth|gritted|clenched|terse|steely/], ['sweet', /sweet|gentle|tender|sincere|kind|warm|loving|fond|affection|hopeful|soft/],
  ['tears', /sob|cry|crying|tear|weep|sniff|choked|heartbroken|voice crack/], ['bounce', /bounc|giddy|gleeful|delight|bubbl|gush|squeal|elat|overjoy|ecstatic|bursting/],
  ['strain', /strain|grunt|heav|effort|exert|struggl|pant|wheez|winded|out of breath/], ['sly', /sly|silky|schem|wicked|cunning|slyly|purr|seduct|flirt|coy|teas|playful|mischie/],
  ['doubt', /incredul|disbelief|skeptic|doubt|baffl|bewilder|confus|puzzl|dumbfound/], ['fake', /fake|forced|mock|feign|false|phony|overly|too (bright|cheer|sweet)/],
];

// ---------------------------------------------------------------- the score of a line
const cache = new WeakMap();
// Returns { words: [{ t, end, w, raw, s, cue, ph, end?: clause end, q, x }], beats: [[t, s, word]], clauses, dir, peak, dur, ask, shout, laugh }.
export function scoreOf(L) {
  let S = cache.get(L);
  if (S && S.srcW === (L.words || null) && S.srcB === (L.beats || null)) return S;
  S = analyse(L); cache.set(L, S); return S;
}

function analyse(L) {
  const text = String(L.say || L.text || ''), dur = Math.max(0.2, L.dur || 2), dirText = String(L.dir || '').toLowerCase();
  const r = rng(hash(String(L.id || '') + text));
  const dir = {}; for (const [k, re] of DIRS) if (re.test(dirText)) dir[k] = 1;
  const quoted = [...String(L.dir || '').matchAll(/["“'‘]([A-Za-z' ]{2,24})["”'’]/g)].flatMap(m => m[1].toLowerCase().split(' '));
  const raw = text.match(/[^\s—–]+(?:[—–]|$)?|[—–]/g) || [];
  const toks = [];
  for (const tok of raw) {
    const w = tok.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!w) { if (toks.length) toks[toks.length - 1].stop = 1; continue; }
    const stop = /[.!?…]["'”’)]*$/.test(tok) ? 2 : /[,;:—–-]["'”’)]*$/.test(tok) ? 1 : 0;
    toks.push({ raw: tok, w, ph: shapesOf(w), stop, q: /\?/.test(tok), x: /!/.test(tok), trail: /(\.\.\.|…)/.test(tok), caps: tok.length > 2 && /[A-Z]{2}/.test(tok) && tok === tok.toUpperCase() });
  }
  // timing
  const W = Array.isArray(L.words) && L.words.length ? L.words : null;
  let words = toks;
  if (W) {
    words = W.map(([t, s], i) => {
      const w = String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const k = W.length === toks.length ? toks[i] : toks.find((q, j) => q.w === w && Math.abs(j - i) < 4);
      return { raw: String(s), w, ph: shapesOf(w), stop: /[.!?]/.test(s) ? 2 : 0, q: /\?/.test(s), x: /!/.test(s), ...(k || {}), t: +t || 0 };
    });
    words.forEach((o, i) => { const nx = words[i + 1]?.t ?? Math.max(o.t + 0.2, dur - 0.1); o.end = Math.min(nx, o.t + Math.max(0.25, o.ph.length * 0.11 + 0.15)); });
  } else {
    const len = toks.map(o => 1 + [...o.ph].reduce((s, p) => s + (VOWEL.has(p) ? 1.6 : 1), 0)), gap = toks.map((o, i) => (i === toks.length - 1 ? 0 : o.stop === 2 ? 3.5 : o.stop ? 2.2 : 0));
    const total = len.reduce((a, b) => a + b, 0) + gap.reduce((a, b) => a + b, 0) || 1;
    const span = Math.max(0.15, Math.min(dur - 0.2, (total * 0.075) * (dir.fast ? 0.9 : dir.slow ? 1.5 : 1.25)));
    let t = Math.min(0.06, dur * 0.05); const k = span / total;
    toks.forEach((o, i) => { o.t = t; o.end = t + len[i] * k; t = o.end + gap[i] * k; });
  }
  // stress
  words.forEach((o, i) => {
    let s = WEAK.has(o.w) ? 0.2 : 0.45 + Math.min(0.25, o.w.length * 0.03);
    if (STRONG.has(o.w)) s = Math.max(s, 0.75);
    if (o.caps || quoted.includes(o.w)) s = 1;
    if (o.x) s += 0.2; if (o.q) s += 0.12; if (o.stop === 2 && !WEAK.has(o.w)) s += 0.1;
    if (/^[A-Z]/.test(o.raw) && i > 0 && !words[i - 1].stop && o.w !== 'i') s += 0.12;
    o.s = clamp(s + (r() - 0.5) * 0.1); o.cue = cueOf(o.w); o.i = i;
  });
  // clauses
  const clauses = []; let c0 = 0;
  words.forEach((o, i) => {
    const nx = words[i + 1];
    if (!nx || o.stop || nx.t - o.end > 0.25) {
      const ws = words.slice(c0, i + 1), top = ws.reduce((a, b) => (b.s > a.s ? b : a), ws[0]);
      top.s = Math.max(top.s, 0.7); top.top = true;
      clauses.push({ t: ws[0].t, end: o.end, q: o.q, x: o.x, trail: o.trail, top, i: clauses.length });
      for (const q of ws) q.cl = clauses.length - 1;
      c0 = i + 1;
    }
  });
  // beats
  let beats;
  if (Array.isArray(L.beats) && L.beats.length) {
    beats = L.beats.map(([t, s]) => { let w = words[0]; for (const o of words) if (o.t <= t + 0.05) w = o; return [+t, clamp(+s || 0.5), w]; }).sort((a, b) => a[0] - b[0]);
  } else {
    beats = [];
    for (const o of words) {
      if (o.s < 0.5) continue;
      const t = o.t + Math.min(0.08, (o.end - o.t) * 0.3), last = beats[beats.length - 1];
      if (last && t - last[0] < T.beatMinSec) { if (o.s > last[1]) beats[beats.length - 1] = [t, o.s, o]; continue; }
      beats.push([t, o.s, o]);
    }
    // Long stretches without stress still carry some rhythm.
    for (let i = 0; i < words.length; i++) {
      const o = words[i]; if (beats.some(b => Math.abs(b[0] - o.t) < 0.55)) continue;
      let best = o; for (let j = i + 1; j < words.length && words[j].t < o.t + 0.5; j++) if (words[j].s > best.s && !beats.some(b => Math.abs(b[0] - words[j].t) < 0.45)) best = words[j];
      beats.push([best.t + 0.05, Math.max(0.5, best.s), best]); beats.sort((a, b) => a[0] - b[0]);
    }
    if (!beats.length) beats.push([Math.min(0.15, dur * 0.2), 0.6, words[0]]);
  }
  const peak = beats.reduce((a, b) => (b[1] > a[1] ? b : a), beats[0]);
  const last = words[words.length - 1];
  return { words, beats, clauses, dir, peak, dur, end: last ? last.end : dur, ask: !!last?.q, shout: words.some(o => o.x), trail: !!last?.trail,
    laugh: !!dir.laugh || words.some(o => o.cue === 'laugh'), r, seed: r() * 100, srcW: L.words || null, srcB: L.beats || null, track: null };
}

// Emphasis at time t: rises just before each stressed syllable and falls away after.
export function stressAt(S, t, lead = 0.12, fall = 0.35) {
  let v = 0;
  for (const [b, s] of S.beats) {
    const d = t - b;
    if (d < -lead) break;
    if (d > fall * 2) continue;
    v = Math.max(v, s * (d < 0 ? smooth(1 + d / lead) : Math.exp(-d / (fall * 0.5))));
  }
  return v;
}
export function wordAt(S, t) { let w = null; for (const o of S.words) { if (o.t > t) break; w = o; } return w; }
export function clauseAt(S, t) { let c = S.clauses[0] || null; for (const o of S.clauses) { if (o.t - 0.1 > t) break; c = o; } return c; }

// ---------------------------------------------------------------- coarticulated mouth shapes
// Each sound has a dominance curve. Vowels reach far, so the lips round before an O; closures are brief and firm.
const HZ = 50;
function trackOf(S) {
  if (S.track) return S.track;
  const n = Math.ceil((S.dur + 0.3) * HZ), acc = new Float32Array(n * NV), tot = new Float32Array(n), shut = new Float32Array(n);
  for (const o of S.words) {
    const ph = o.ph, len = [...ph].map(p => (VOWEL.has(p) ? 2.2 : p === 'M' ? 1.1 : 1)), sum = len.reduce((a, b) => a + b, 0);
    let t = o.t; const span = Math.max(0.08, o.end - o.t);
    for (let i = 0; i < ph.length; i++) {
      const p = ph[i], d = (len[i] / sum) * span, mid = t + d / 2; t += d;
      const vow = VOWEL.has(p), firm = p === 'M' || p === 'F', round = p === 'O' || p === 'U' || p === 'W';
      const amp = (vow ? 1.6 : firm ? 3 : 0.55) * (0.8 + o.s * 0.4);
      const before = (vow ? (round ? 0.1 : 0.06) : firm ? 0.03 : 0.04) + d * 0.4, after = (vow ? 0.07 : firm ? 0.03 : 0.04) + d * 0.4;
      const i0 = Math.max(0, Math.floor((mid - before * 2.5) * HZ)), i1 = Math.min(n - 1, Math.ceil((mid + after * 2.5) * HZ));
      for (let f = i0; f <= i1; f++) {
        const x = f / HZ - mid, k = Math.exp(-((x / (x < 0 ? before : after)) ** 2)), v = amp * k;
        acc[f * NV + VI[p]] += v; tot[f] += v; if (p === 'M') shut[f] = Math.max(shut[f], k);
      }
    }
  }
  const out = new Float32Array(n * NV), open = new Float32Array(n);
  for (let f = 0; f < n; f++) {
    const T0 = tot[f]; if (T0 < 1e-3) continue;
    const on = clamp(T0 / 0.7), cl = smooth((shut[f] - 0.3) / 0.5); let j = 0;
    for (let k = 0; k < NV; k++) {
      const key = VISEMES[k]; let w = (acc[f * NV + k] / T0) * on;
      w = key === 'M' ? Math.max(w, cl) : w * (1 - cl);
      out[f * NV + k] = w; j += w * JAW[key];
    }
    open[f] = clamp(j * 1.7);
  }
  return (S.track = { n, out, open });
}
// Fills `w` with the shapes at time t and returns how open the mouth is.
export function lipsAt(S, t, w, gain = 1) {
  const tr = trackOf(S), x = clamp((t + T.lipLeadSec) * HZ, 0, tr.n - 1.001), i = Math.floor(x), f = x - i;
  for (let k = 0; k < NV; k++) { const a = tr.out[i * NV + k], b = tr.out[(i + 1) * NV + k]; w[VISEMES[k]] = (a + (b - a) * f) * gain; }
  return (tr.open[i] + (tr.open[i + 1] - tr.open[i]) * f) * gain;
}
export const jawOf = w => { let j = 0; for (let k = 0; k < NV; k++) j += (w[VISEMES[k]] || 0) * JAW[VISEMES[k]]; return j; };
export const topOf = w => { let b = 'E', m = 0; for (let k = 0; k < NV; k++) if (w[VISEMES[k]] > m) { m = w[VISEMES[k]]; b = VISEMES[k]; } return b; };

// Drives one mouth. Uses the recorded blend when there is one, otherwise builds one from the words.
export class Lips {
  constructor(fig) {
    this.fig = fig; this.w = blankVisemes(); this.g = blankVisemes(); this.old = { A: 0, E: 0, I: 0, O: 0, U: 0, M: 0, F: 0, L: 0, S: 0, W: 0, C: 0 };
    this.quiet = 9; this.open = 0; this.live = false;
  }
  // 2: fig.mouth(open, viseme, weights, stress). 1: a rig that takes weights in place of one viseme. 0: plain.
  get mode() {
    const f = this.fig, r = f.faceRig;
    if (this.seen === f.mouth) return this.kind;
    this.seen = f.mouth;
    let k = 0;
    if (f.mouth && (f.mouth.length >= 3 || 'speechLife' in f || 'autoLips' in f || r?.mouth?.length >= 3 || (r && 'speechLife' in r))) k = 2;
    else if (r && 'visW' in r) {
      // An older rig keeps weights handed over in place of a name.
      k = 1; f.mouth?.(0, this.old); if (r.visObj !== this.old) k = 2; f.mouth?.(0);
    }
    return (this.kind = k);
  }
  update(dt, a, S, stress, gain = 1, jaw = 0) {
    const fig = this.fig; if (!fig.mouth) return;
    const L = a.line, mode = this.mode, w = this.w, g = this.g;
    let open = a.mouth || 0, vis = L?.viseme;
    if (!L || !S || !T.on.lips) {
      if (this.live) {
        this.live = false; for (const k of VISEMES) w[k] = 0;
        if (mode === 2) fig.mouth(0, vis, w, 0);
      }
      if (mode !== 1 && jaw > open && !fig.faceRig) { open = jaw; vis = 'A'; }
      this.open = open; fig.mouth(open, vis); return;
    }
    this.live = true;
    if (L.visemes && typeof L.visemes === 'object') {
      for (const k of VISEMES) w[k] = L.visemes[k] || 0;
      if (mode === 1) open = clamp(open * 0.5 + jawOf(w) * 0.9);
    } else if (vis !== undefined && vis !== null) {
      // A single recorded shape: fill in the consonants from the spelling and blend between shapes.
      const t = L.t || 0; lipsAt(S, t, g);
      this.quiet = open > 0.04 ? 0 : this.quiet + dt;
      const on = open > 0.04 || this.quiet < 0.18 ? 1 : 0, loud = clamp(0.45 + open * 0.9) * gain;
      let sum = 0;
      for (const k of VISEMES) {
        let v = 0;
        if (on) {
          if (vis === 'M' || vis === 'F') v = k === vis ? 1 : 0;
          else v = ((k === vis ? 0.55 : 0) + g[k] * (VOWEL.has(k) ? 0.35 : 0.8)) * loud;
        }
        g[k] = v; sum += v;
      }
      const nrm = sum > 1 ? 1 / sum : 1;
      for (const k of VISEMES) { const v = g[k] * nrm, rate = k === 'M' || vis === 'M' ? 45 : v > w[k] ? 32 : 22; w[k] += (v - w[k]) * (1 - Math.exp(-rate * dt)); }
      if (open > 0.04) open = clamp(open * 0.7 + jawOf(w) * 0.45);
    } else {
      open = lipsAt(S, L.t || 0, w, gain);
      vis = LEGACY[topOf(w)];
    }
    this.open = open;
    if (mode === 2) { fig.mouth(open, vis, w, stress); return; }
    if (mode === 1) {
      const o = this.old; let sum = 0;
      for (const k in o) o[k] = 0;
      for (const k of VISEMES) { const v = w[k]; if (!v) continue; sum += v; o[k === 'C' ? 'W' : k === 'T' ? 'L' : k === 'R' ? 'C' : k] += k === 'C' ? v * 0.5 : v; if (k === 'C') o.S += v * 0.5; }
      // This rig scales shapes by loudness, so hand it proportions.
      if (sum > 0.02) for (const k in o) o[k] /= sum;
      // Its narrow vowels barely part the lips.
      const lift = (o.I + o.E + o.S + o.U * 0.6) * 0.35; o.I *= 0.65; o.E *= 0.65; o.S *= 0.65; o.U *= 0.79; o.A += lift;
      fig.mouth(sum > 0.02 ? Math.max(open, w.M > 0.5 ? 0 : 0.05) * (1 - w.M * 0.8) : 0, o);
      return;
    }
    if (jaw > open) { open = jaw; vis = 'A'; }
    fig.mouth(open, vis);
  }
}
