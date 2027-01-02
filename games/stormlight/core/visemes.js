// Lip sync fitted at runtime. A line's words become phonemes, the phonemes are
// aligned to the decoded recording, and each mouth shape blends into its neighbours.
// Nothing here needs the browser, and a line costs a few milliseconds.
import { clamp } from './util.js';

// name: [jaw, round, wide, dominance, class, length, acoustic template]
// Templates are [loudness, low share, mid share, high share, hiss].
const V = {
  sil: [0, 0, 0, 1, 'sil', 0, [0.02, 0.5, 0.3, 0.2, 0.2]],
  aa: [0.78, 0.08, 0.12, 1.2, 'v', 1.5, [0.95, 0.3, 0.55, 0.15, 0.15]],
  ae: [0.62, 0, 0.4, 1.1, 'v', 1.3, [0.9, 0.32, 0.48, 0.2, 0.2]],
  eh: [0.46, 0, 0.42, 1, 'v', 1.1, [0.85, 0.38, 0.42, 0.2, 0.2]],
  ih: [0.3, 0, 0.5, 0.9, 'v', 0.9, [0.75, 0.5, 0.28, 0.22, 0.25]],
  ee: [0.2, 0, 0.72, 1.1, 'v', 1.2, [0.7, 0.55, 0.2, 0.25, 0.28]],
  uh: [0.36, 0.1, 0.12, 0.7, 'v', 0.8, [0.75, 0.42, 0.45, 0.13, 0.15]],
  oh: [0.5, 0.62, 0, 1.3, 'v', 1.4, [0.9, 0.5, 0.45, 0.05, 0.08]],
  oo: [0.16, 0.95, 0, 1.6, 'v', 1.2, [0.7, 0.68, 0.27, 0.05, 0.08]],
  er: [0.3, 0.35, 0.05, 1, 'v', 1.1, [0.75, 0.45, 0.45, 0.1, 0.12]],
  w: [0.1, 1, 0, 2.2, 'l', 0.7, [0.55, 0.75, 0.22, 0.03, 0.06]],
  r: [0.2, 0.45, 0, 0.9, 'l', 0.6, [0.6, 0.5, 0.42, 0.08, 0.12]],
  l: [0.3, 0.08, 0.15, 0.5, 'l', 0.6, [0.6, 0.6, 0.32, 0.08, 0.1]],
  y: [0.16, 0, 0.6, 1, 'l', 0.6, [0.6, 0.55, 0.22, 0.23, 0.28]],
  m: [0, 0.05, 0, 6, 'n', 0.8, [0.5, 0.8, 0.17, 0.03, 0.05]],
  n: [0.2, 0.05, 0.2, 0.4, 'n', 0.7, [0.5, 0.75, 0.2, 0.05, 0.08]],
  p: [0, 0.08, 0, 8, 's', 0.8, [0.12, 0.6, 0.3, 0.1, 0.2]],
  b: [0, 0.06, 0, 8, 's', 0.7, [0.22, 0.8, 0.17, 0.03, 0.1]],
  t: [0.18, 0.04, 0.28, 0.4, 's', 0.7, [0.18, 0.4, 0.3, 0.3, 0.5]],
  d: [0.2, 0.04, 0.22, 0.4, 's', 0.6, [0.28, 0.65, 0.22, 0.13, 0.25]],
  k: [0.24, 0.06, 0.18, 0.3, 's', 0.8, [0.2, 0.45, 0.35, 0.2, 0.35]],
  f: [0.06, 0.05, 0.3, 4, 'f', 1, [0.2, 0.3, 0.25, 0.45, 0.6]],
  v: [0.08, 0.05, 0.28, 3, 'f', 0.8, [0.35, 0.6, 0.2, 0.2, 0.3]],
  th: [0.16, 0.05, 0.25, 1, 'f', 0.7, [0.35, 0.55, 0.25, 0.2, 0.3]],
  s: [0.1, 0, 0.5, 1.6, 'f', 1.2, [0.3, 0.1, 0.15, 0.75, 0.95]],
  z: [0.12, 0, 0.45, 1.3, 'f', 0.9, [0.35, 0.35, 0.15, 0.5, 0.7]],
  sh: [0.14, 0.6, 0.1, 2, 'f', 1.2, [0.4, 0.12, 0.25, 0.63, 0.75]],
  h: [0.3, 0.1, 0.15, 0.2, 'f', 0.6, [0.3, 0.35, 0.4, 0.25, 0.4]],
};

const LEX = {};
for (const e of ('the:th uh|of:uh v|to:t oo|you:y oo|your:y oh r|you\'re:y oh r|i:aa ih|i\'m:aa ih m|i\'ll:aa ih l|i\'ve:aa ih v|i\'d:aa ih d|a:uh|are:aa r|was:w uh z|were:w er|one:w uh n|once:w uh n s|two:t oo|who:h oo|whose:h oo z|what:w uh t|where:w eh r|there:th eh r|their:th eh r|they:th eh ih|here:h ih r|have:h ae v|give:k ih v|live:l ih v|come:k uh m|some:s uh m|done:d uh n|gone:k oh n|none:n uh n|love:l uh v|move:m oo v|prove:p r oo v|do:d oo|does:d uh z|said:s eh d|says:s eh z|been:b ih n|know:n oh oo|now:n aa oo|how:h aa oo|down:d aa oo n|town:t aa oo n|own:oh oo n|our:aa oo r|hour:aa oo r|out:aa oo t|could:k oo d|would:w oo d|should:sh oo d|people:p ee p uh l|woman:w oo m uh n|women:w ih m ih n|any:eh n ee|many:m eh n ee|only:oh oo n l ee|other:uh th er|mother:m uh th er|father:f aa th er|brother:b r uh th er|again:uh k eh n|great:k r eh ih t|break:b r eh ih k|eye:aa ih|eyes:aa ih z|friend:f r eh n d|though:th oh oo|through:th r oo|thought:th oh t|enough:ih n uh f|rough:r uh f|laugh:l ae f|because:b ih k uh z|sure:sh oo r|oh:oh oo|oath:oh oo th|water:w oh t er|want:w aa n t|watch:w aa sh|war:w oh r|word:w er d|words:w er d z|work:w er k|world:w er l d|won\'t:w oh oo n t|don\'t:d oh oo n t|can\'t:k ae n t|is:ih z|his:h ih z|as:ae z|has:h ae z|this:th ih s|yes:y eh s|us:uh s|put:p oo t|pull:p oo l|full:f oo l|push:p oo sh|good:k oo d|look:l oo k|took:t oo k|book:b oo k|stood:s t oo d|blood:b l uh d|door:d oh r|floor:f l oh r|heart:h aa r t|heard:h er d|learn:l er n|earth:er th|early:er l ee|answer:ae n s er|sword:s oh r d|walk:w oh k|talk:t oh k|half:h ae f|calm:k aa m|listen:l ih s uh n|often:oh f uh n|build:b ih l d|busy:b ih z ee|dead:d eh d|death:d eh th|head:h eh d|ready:r eh d ee|breath:b r eh th|weapon:w eh p uh n|heavy:h eh v ee|instead:ih n s t eh d|meant:m eh n t|beauty:b y oo t ee|beautiful:b y oo t ih f uh l|use:y oo z|used:y oo z d|human:h y oo m uh n|music:m y oo z ih k|few:f y oo|new:n oo|view:v y oo|true:t r oo|truth:t r oo th|lose:l oo z|choose:sh oo z|above:uh b uh v|son:s uh n|front:f r uh n t|month:m uh n th|among:uh m uh n|wonder:w uh n d er|won:w uh n|young:y uh n|touch:t uh sh|country:k uh n t r ee|couple:k uh p uh l|trouble:t r uh b uh l|double:d uh b uh l|soul:s oh oo l|four:f oh r|pour:p oh r|course:k oh r s|journey:sh er n ee|power:p aa oo er|tower:t aa oo er|allow:uh l aa oo|crowd:k r aa oo d|brown:b r aa oo n|crown:k r aa oo n|bow:b aa oo|vow:v aa oo|cow:k aa oo|owl:aa oo l|frown:f r aa oo n|drown:d r aa oo n|found:f aa oo n d|around:uh r aa oo n d|ground:k r aa oo n d|sound:s aa oo n d|about:uh b aa oo t|without:w ih th aa oo t|house:h aa oo s|mouth:m aa oo th|south:s aa oo th|loud:l aa oo d|cloud:k l aa oo d|proud:p r aa oo d|doubt:d aa oo t|shout:sh aa oo t|count:k aa oo n t|mountain:m aa oo n t ih n|thousand:th aa oo z uh n d|into:ih n t oo|onto:aa n t oo|today:t oo d eh ih|together:t oo k eh th er|tomorrow:t oo m aa r oh oo|toward:t oh r d|towards:t oh r d z|always:oh l w eh ih z|already:oh l r eh d ee|also:oh l s oh oo|almost:oh l m oh oo s t|although:oh l th oh oo|all:oh l|call:k oh l|fall:f oh l|wall:w oh l|small:s m oh l|tall:t oh l|hall:h oh l|go:k oh oo|no:n oh oo|so:s oh oo|both:b oh oo th|most:m oh oo s t|post:p oh oo s t|ghost:k oh oo s t|old:oh oo l d|cold:k oh oo l d|hold:h oh oo l d|told:t oh oo l d|gold:k oh oo l d|find:f aa ih n d|mind:m aa ih n d|kind:k aa ih n d|behind:b ih h aa ih n d|bind:b aa ih n d|blind:b l aa ih n d|child:sh aa ih l d|wild:w aa ih l d|children:sh ih l d r uh n|get:k eh t|girl:k er l|gift:k ih f t|begin:b ih k ih n|forget:f oh r k eh t|forgive:f oh r k ih v|anger:ae n k er|finger:f ih n k er|longer:l oh n k er|very:v eh r ee|every:eh v r ee|even:ee v uh n|evil:ee v uh l|open:oh oo p uh n|over:oh oo v er|moment:m oh oo m uh n t|ocean:oh oo sh uh n|idea:aa ih d ee uh|real:r ee l|really:r ee l ee|being:b ee ih n|create:k r ee eh ih t|quiet:k w aa ih uh t|science:s aa ih uh n s|lion:l aa ih uh n|iron:aa ih er n|fire:f aa ih er|tired:t aa ih er d|maybe:m eh ih b ee|someone:s uh m w uh n|something:s uh m th ih n|everyone:eh v r ee w uh n|anyone:eh n ee w uh n|everything:eh v r ee th ih n|anything:eh n ee th ih n|nothing:n uh th ih n|myself:m aa ih s eh l f|yourself:y oh r s eh l f|itself:ih t s eh l f|ourselves:aa oo r s eh l v z|themselves:th eh m s eh l v z|before:b ih f oh r|believe:b ih l ee v|become:b ih k uh m|between:b ih t w ee n|beyond:b ih y aa n d|beside:b ih s aa ih d|remember:r ih m eh m b er|return:r ih t er n|perhaps:p er h ae p s|away:uh w eh ih|alone:uh l oh oo n|alive:uh l aa ih v|afraid:uh f r eh ih d|across:uh k r oh s|against:uh k eh n s t|another:uh n uh th er|until:uh n t ih l|upon:uh p aa n|understand:uh n d er s t ae n d|important:ih m p oh r t uh n t|impossible:ih m p aa s ih b uh l|possible:p aa s ih b uh l|probably:p r aa b uh b l ee|family:f ae m l ee|enemy:eh n uh m ee|army:aa r m ee|city:s ih t ee|body:b aa d ee|story:s t oh r ee|sorry:s aa r ee|worry:w er ee|hurry:h er ee|carry:k ae r ee|honor:aa n er|honest:aa n ih s t|whole:h oh oo l|whose:h oo z|whom:h oo m|why:w aa ih|my:m aa ih|by:b aa ih|try:t r aa ih|sky:s k aa ih|fly:f l aa ih|die:d aa ih|lie:l aa ih|died:d aa ih d|lied:l aa ih d|lies:l aa ih z|dies:d aa ih z|life:l aa ih f|light:l aa ih t|right:r aa ih t|night:n aa ih t|fight:f aa ih t|might:m aa ih t|high:h aa ih|eight:eh ih t|weight:w eh ih t|height:h aa ih t|either:ee th er|neither:n ee th er|weird:w ih r d|seize:s ee z|piece:p ee s|field:f ee l d|shield:sh ee l d|chief:sh ee f|thief:th ee f|grief:k r ee f|caught:k oh t|taught:t oh t|daughter:d oh t er|brought:b r oh t|bought:b oh t|fought:f oh t|sought:s oh t|ought:oh t|Kaladin:k ae l uh d ih n|Shallan:sh uh l aa n|Dalinar:d ae l ih n aa r|Adolin:ae d oh l ih n|Navani:n uh v aa n ee|Jasnah:y ae s n uh|Syl:s ih l|Szeth:s eh th|Moash:m oh aa sh|Odium:oh oo d ee uh m|Urithiru:oo r ih th ih r oo|Alethkar:ae l eh th k aa r|Kholinar:k oh l ih n aa r|Gavilar:k ae v ih l aa r|Elhokar:eh l oh k aa r|Renarin:r eh n aa r ih n|Sadeas:s uh d ee uh s|Amaram:ae m uh r ae m|Parshendi:p aa r sh eh n d ee|Radiant:r eh ih d ee uh n t|Radiants:r eh ih d ee uh n t s|spren:s p r eh n|Taravangian:t ae r uh v ae n j ee uh n|Rysn:r ih s uh n|Lirin:l ih r ih n|Tien:t ee eh n|Eshonai:eh sh oh n aa ih|Venli:v eh n l ee|Rlain:r l eh ih n|Nale:n ae l|Wyndle:w ih n d uh l|Kholin:k oh l ih n|Stormlight:s t oh r m l aa ih t|Shardblade:sh aa r d b l eh ih d|Voidbringers:v oh ih d b r ih n er z|bridgeboy:b r ih sh b oh ih|gancho:k aa n sh oh oo|ha:h aa|hmm:m m|mm:m m|mmm:m m m|ah:aa|uh:uh|um:uh m|oh:oh oo|wow:w aa oo|hey:h eh ih').split('|')) {
  const [k, v] = e.split(':'); LEX[k.toLowerCase()] = v.split(' ').map(p => (p === 'j' ? 'sh' : p));
}
const NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];

const isV = c => 'aeiou'.includes(c) && c !== undefined;
/** Spelling to sound, good enough for lips. */
export function sounds(word) {
  let w = word.toLowerCase().replace(/’/g, "'").replace(/[^a-z']/g, '').replace(/^'+|'+$/g, '');
  if (!w) return [];
  if (LEX[w]) return LEX[w];
  let tail = [];
  const m = /^(.+?)('s|'re|'ll|'ve|'d|n't)$/.exec(w);
  if (m) { w = m[1]; tail = { "'s": ['z'], "'re": ['r'], "'ll": ['l'], "'ve": ['v'], "'d": ['d'], "n't": ['n', 't'] }[m[2]]; if (LEX[w]) return [...LEX[w], ...tail]; }
  w = w.replace(/'/g, '');
  for (const [suf, add] of [['ing', ['ih', 'n']], ['ed', ['d']], ['es', ['ih', 'z']], ['s', ['z']], ['ly', ['l', 'ee']], ['er', ['er']]]) {
    if (w.length > suf.length + 2 && w.endsWith(suf)) {
      const st = w.slice(0, -suf.length), hit = LEX[st] || LEX[st + 'e'];
      if (hit) return [...hit, ...(suf === 'ed' && /[td]$/.test(hit[hit.length - 1]) ? ['ih', 'd'] : add), ...tail];
    }
  }
  const o = [], n = w.length, at = i => w[i] || '', nx = (i, s) => w.startsWith(s, i);
  const vowels = (w.match(/[aeiouy]+/g) || []).length;
  // a final silent e lengthens the vowel before it
  let end = n, magic = -1;
  if (vowels > 1 && /[^aeiou]e$/.test(w) && !/[^aeiou]le$/.test(w)) { end = n - 1; if (/[aeiou][^aeiouwxy]e$/.test(w) || /[aeiou][ct]he$/.test(w)) magic = w.search(/[aeiou][^aeiou]+e$/); }
  else if (vowels > 1 && /[^aeioudtszcghx]ed$/.test(w)) { end = n - 2; tail = ['d', ...tail]; if (/[aeiou][^aeiouwxy]ed$/.test(w)) magic = n - 4; }
  else if (vowels > 1 && /[aeiou][^aeiouwxszy]es$/.test(w)) { end = n - 2; tail = ['z', ...tail]; magic = n - 4; }
  else if (vowels > 1 && /[aiou][^aeiouwxy]ing$/.test(w) && vowels === 2) magic = n - 5;
  for (let i = 0; i < end; i++) {
    const c = w[i], d = at(i + 1), e = at(i + 2), last = i === end - 1;
    if (isV(c) || (c === 'y' && i > 0)) {
      const two = c + d;
      if (nx(i, 'igh')) { o.push('aa', 'ih'); i += 2; continue; }
      if (nx(i, 'ough') || nx(i, 'augh')) { o.push('oh'); i += 3; continue; }
      if (nx(i, 'eigh')) { o.push('eh', 'ih'); i += 3; continue; }
      if (two === 'ai' || two === 'ay' || two === 'ei' || two === 'ey') { o.push(...(two === 'ey' && i > 1 ? ['ee'] : ['eh', 'ih'])); i++; continue; }
      if (two === 'ee' || two === 'ea' || two === 'ie' || two === 'eo') { if (two === 'ea' && e === 'r' && i + 3 < end) { o.push('er'); i += 2; } else { o.push(two === 'ie' && i + 2 >= end ? 'aa' : 'ee'); if (two === 'ie' && i + 2 >= end) o.push('ih'); i++; } continue; }
      if (two === 'oa' || two === 'oe') { o.push('oh', 'oo'); i++; continue; }
      if (two === 'oo') { o.push('oo'); i++; continue; }
      if (two === 'ou') { o.push(...(nx(i, 'ous') ? ['uh'] : e === 'r' ? ['oh'] : ['aa', 'oo'])); i++; continue; }
      if (two === 'ow') { o.push(...(i + 2 >= end ? ['oh', 'oo'] : ['aa', 'oo'])); i++; continue; }
      if (two === 'oi' || two === 'oy') { o.push('oh', 'ih'); i++; continue; }
      if (two === 'au' || two === 'aw') { o.push('oh'); i++; continue; }
      if (two === 'ew' || two === 'eu' || two === 'ue' || two === 'ui') { if (two === 'ew' || two === 'eu') o.push('y'); o.push('oo'); i++; continue; }
      if (d === 'r' && !isV(e) && e !== 'r') { o.push(...{ a: ['aa', 'r'], o: ['oh', 'r'], e: ['er'], i: ['er'], u: ['er'], y: ['er'] }[c]); i++; continue; }
      if (i === magic) { o.push(...{ a: ['eh', 'ih'], e: ['ee'], i: ['aa', 'ih'], o: ['oh', 'oo'], u: ['oo'] }[c]); continue; }
      if (last && i > 0) { o.push(...{ a: ['uh'], e: ['ee'], i: ['ee'], o: ['oh', 'oo'], u: ['oo'], y: [vowels === 1 ? 'aa' : 'ee'] }[c]); if (c === 'y' && vowels === 1) o.push('ih'); continue; }
      if (c === 'a' && (d === 'l' && (e === 'l' || e === 'k' || e === 't') || at(i - 1) === 'w')) { o.push('oh'); continue; }
      if (c === 'e' && nx(i, 'ed') && i + 2 === end) { o.push('ih'); continue; }
      o.push({ a: i > 1 && vowels > 2 ? 'uh' : 'ae', e: 'eh', i: 'ih', o: 'aa', u: 'uh', y: 'ih' }[c]);
      continue;
    }
    if (c === d && c !== 'c') continue;
    const two = c + d;
    if (nx(i, 'tion') || nx(i, 'sion') || nx(i, 'cian')) { o.push('sh', 'uh', 'n'); i += 3; continue; }
    if (nx(i, 'ture')) { o.push('sh', 'er'); i += 3; continue; }
    if (nx(i, 'tch')) { o.push('t', 'sh'); i += 2; continue; }
    if (two === 'sh') { o.push('sh'); i++; continue; }
    if (two === 'ch') { o.push('t', 'sh'); i++; continue; }
    if (two === 'th') { o.push('th'); i++; continue; }
    if (two === 'ph') { o.push('f'); i++; continue; }
    if (two === 'wh') { o.push('w'); i++; continue; }
    if (two === 'ck') { o.push('k'); i++; continue; }
    if (two === 'gh') { if (i === 0) o.push('k'); i++; continue; }
    if (two === 'qu') { o.push('k', 'w'); i++; continue; }
    if (two === 'ng') { o.push('n'); i++; continue; }
    if (two === 'dg') { o.push('d', 'sh'); i++; continue; }
    if ((two === 'kn' || two === 'gn' || two === 'wr' || two === 'ps') && i === 0) continue;
    if (two === 'mb' && i + 2 >= end) { o.push('m'); i++; continue; }
    if (two === 'le' && i + 2 === n && !isV(at(i - 1))) { o.push('uh', 'l'); i++; continue; }
    if (c === 'c') { o.push('eiy'.includes(d) && d ? 's' : 'k'); continue; }
    if (c === 'g') { o.push('eiy'.includes(d) && d ? 'sh' : 'k'); continue; }
    if (c === 'j') { o.push('d', 'sh'); continue; }
    if (c === 'x') { o.push('k', 's'); continue; }
    if (c === 'q') { o.push('k'); continue; }
    if (c === 's') { o.push(isV(at(i - 1)) && (isV(d) || (last && vowels > 1 && !'aeiou'.includes(at(i - 1)))) ? 'z' : 's'); continue; }
    if (c === 'h' && i > 0 && !isV(d)) continue;
    if (V[c]) o.push(c);
  }
  return [...o, ...tail];
}

const SMALL = new Set('a an the of to in on at and or but is am are was be it its as for with by from that this i you he she we they me my your his her our their do did not so if'.split(' '));

/** Words of a line with their sounds and the pause that follows each. */
export function words(text) {
  const out = [], src = String(text || '').replace(/\d/g, d => ` ${NUM[d]} `).replace(/[—–]/g, ' — ').replace(/\.\.\.|…/g, ' … ');
  for (const tok of src.split(/[\s-]+/)) {
    if (!tok) continue;
    const ph = sounds(tok), prev = out[out.length - 1];
    const stop = /[.!?…]/.test(tok) ? 1 : /[,;:—:]/.test(tok) ? 0.6 : 0;
    if (!ph.length) { if (prev) { prev.stop = Math.max(prev.stop, stop); if (/\?/.test(tok)) prev.ask = true; } continue; }
    const bare = tok.toLowerCase().replace(/[^a-z']/g, '');
    out.push({ w: tok, ph, stop, ask: /\?/.test(tok), cry: /!/.test(tok), weak: SMALL.has(bare) });
  }
  return out;
}

// ------------------------------------------------------------ listening
export const RATE = 100;
/** Loudness, three band shares and hiss for every hundredth of a second. */
export function features(d, sr) {
  const hop = Math.max(1, Math.round(sr / RATE)), n = Math.max(1, Math.floor(d.length / hop));
  const E = new Float32Array(n), lo = new Float32Array(n), mid = new Float32Array(n), hi = new Float32Array(n), zc = new Float32Array(n);
  // one-pole splits at 450 Hz and 1800 Hz, doubled for a steeper edge
  const k1 = 1 - Math.exp((-2 * Math.PI * 450) / sr), k2 = 1 - Math.exp((-2 * Math.PI * 1800) / sr);
  let a1 = 0, a2 = 0, b1 = 0, b2 = 0, prev = 0;
  for (let f = 0; f < n; f++) {
    let s = 0, l = 0, m = 0, h = 0, z = 0;
    for (let i = f * hop, e = i + hop; i < e; i++) {
      const x = d[i]; a1 += (x - a1) * k1; a2 += (a1 - a2) * k1; b1 += (x - b1) * k2; b2 += (b1 - b2) * k2;
      const mm = b2 - a2, hh = x - b2; s += x * x; l += a2 * a2; m += mm * mm; h += hh * hh * 4; if ((x > 0) !== (prev > 0)) z++; prev = x;
    }
    const t = l + m + h + 1e-12; E[f] = Math.sqrt(s / hop); lo[f] = l / t; mid[f] = m / t; hi[f] = h / t; zc[f] = clamp(((z / hop) * sr) / 9000, 0, 1);
  }
  const sorted = Float32Array.from(E).sort(), top = Math.max(1e-4, sorted[Math.floor(n * 0.95)] || 0), floor = Math.min(top * 0.2, sorted[Math.floor(n * 0.05)] || 0);
  // loudness on a rough decibel scale, 0 at the noise floor and 1 near the peaks
  const db = x => 20 * Math.log10(x + 1e-6), T0 = db(top), span = clamp(T0 - db(floor), 18, 40);
  const L = new Float32Array(n); for (let f = 0; f < n; f++) L[f] = clamp(1 + (db(E[f]) - T0) / span, 0, 1);
  // each voice has its own colour, so centre the band shares on this speaker
  let ml = 0, mm = 0, mh = 0, c = 0; for (let f = 0; f < n; f++) if (L[f] > 0.6) { ml += lo[f]; mm += mid[f]; mh += hi[f]; c++; }
  if (c > 5) { const gl = 0.45 / (ml / c + 1e-3), gm = 0.4 / (mm / c + 1e-3), gh = 0.15 / (mh / c + 1e-3); for (let f = 0; f < n; f++) { const l = lo[f] * gl, m = mid[f] * gm, h = hi[f] * gh, t = l + m + h + 1e-9; lo[f] = l / t; mid[f] = m / t; hi[f] = h / t; } }
  return { n, L, lo, mid, hi, zc };
}

function cost(A, tp, f, cls) {
  const L = A.L[f];
  if (cls === 'sil') return L < 0.3 ? 0.05 : 0.05 + (L - 0.3) * 4;
  const dl = L - tp[0];
  let c = dl * dl * (cls === 's' ? 1.2 : 2.2) + (L < 0.25 ? (cls === 's' ? 0.25 : 0.9) : 0);
  if (L > 0.3) {
    const a = A.lo[f] - tp[1], b = A.mid[f] - tp[2], h = A.hi[f] - tp[3], z = A.zc[f] - tp[4];
    c += (a * a + b * b + h * h) * 1.6 + z * z * 2.4;
  }
  return c;
}

/** Finds where each sound falls in the recording: a search over whole segments,
 *  so every sound keeps a believable length. Returns [{p, t0, t1, w}]. */
function align(W, A) {
  const n = A.n, S = [];
  W.forEach((w, i) => {
    for (const p of w.ph) S.push({ p, w: i, len: V[p][5] * (w.weak ? 0.8 : 1), gap: -1 });
    if (i < W.length - 1) S.push({ p: 'sil', w: -1, len: 0, gap: w.stop >= 1 ? 0.3 : w.stop ? 0.8 : 16 });
  });
  const K = S.length; if (!K) return null;
  let total = 0, voiced = 0; for (const s of S) total += s.len;
  for (let f = 0; f < n; f++) if (A.L[f] > 0.3) voiced++;
  const unit = clamp((voiced * 1.08) / Math.max(1, total), 3, 18);
  const C = {}; for (const p of ['sil', ...S.map(s => s.p)]) if (!C[p]) { const a = new Float64Array(n + 1), v = V[p]; for (let f = 0; f < n; f++) a[f + 1] = a[f] + cost(A, v[6], f, v[4]); C[p] = a; }
  // where each sound would fall if only voiced time counted
  const vt = new Float32Array(n + 1); for (let f = 0; f < n; f++) vt[f + 1] = vt[f] + (A.L[f] > 0.3 ? 1 : 0);
  const INF = 1e18, band = Math.max(200, voiced * 0.3);
  let prev = new Float64Array(n + 1), prev2 = new Float64Array(n + 1), cur = new Float64Array(n + 1);
  for (let f = 0; f <= n; f++) prev[f] = C.sil[f];
  const from = new Int16Array(K * (n + 1)); let acc = 0;
  for (let k = 0; k < K; k++) {
    const s = S[k], c = C[s.p], o = k * (n + 1); cur.fill(INF);
    if (s.gap >= 0) {
      // a pause of any length, or none at all
      let best = INF, at = -1;
      for (let f = 0; f <= n; f++) {
        const e = f - 8; if (e >= 0 && prev[e] < INF && prev[e] - c[e] < best) { best = prev[e] - c[e]; at = e; }
        let v = prev[f], g = f;
        if (at >= 0 && best + c[f] + s.gap < v) { v = best + c[f] + s.gap; g = at; }
        cur[f] = v; from[o + f] = g;
      }
    } else {
      const mu = s.len * unit, lo = Math.max(2, Math.round(mu * 0.4)), hi = Math.round(mu * 2.6) + 4; acc += s.len;
      const want = (acc / total) * voiced, pen = [];
      for (let d = lo; d <= hi; d++) { const r = Math.log(d / mu); pen.push(r * r * 2.2); }
      for (let f = lo; f <= n; f++) {
        if (Math.abs(vt[f] - want) > band) continue;
        let best = INF, at = -1; const top = Math.min(hi, f);
        for (let d = lo; d <= top; d++) { const v = prev[f - d] - c[f - d] + pen[d - lo]; if (v < best) { best = v; at = f - d; } }
        if (at >= 0) { cur[f] = best + c[f]; from[o + f] = at; }
      }
    }
    [prev2, prev, cur] = [prev, cur, prev2];
  }
  let end = -1, best = INF; for (let f = 0; f <= n; f++) { const v = prev[f] + C.sil[n] - C.sil[f]; if (prev[f] < INF && v < best) { best = v; end = f; } }
  if (end < 0) return null;
  const seg = []; if (end < n) seg.push({ p: 'sil', t0: end / RATE, t1: n / RATE, w: -1 });
  let f = end;
  for (let k = K - 1; k >= 0; k--) { const a = from[k * (n + 1) + f]; if (f > a) seg.push({ p: S[k].p, t0: a / RATE, t1: f / RATE, w: S[k].w }); f = a; }
  if (f > 0) seg.push({ p: 'sil', t0: 0, t1: f / RATE, w: -1 });
  return seg.reverse();
}

/** Timing for a line nobody recorded. */
function pace(W, dur) {
  let total = 0; for (const w of W) { for (const p of w.ph) total += V[p][5] * (w.weak ? 0.8 : 1); total += w.stop * 4; }
  const u = dur ? dur / Math.max(1, total) : 0.062, seg = []; let t = 0.04;
  W.forEach((w, i) => {
    for (const p of w.ph) { const l = V[p][5] * (w.weak ? 0.8 : 1) * u; seg.push({ p, t0: t, t1: t + l, w: i }); t += l; }
    if (w.stop && i < W.length - 1) { seg.push({ p: 'sil', t0: t, t1: t + w.stop * 4 * u, w: -1 }); t += w.stop * 4 * u; }
  });
  return seg;
}

// ------------------------------------------------------------ shaping
const CH = 5; // jaw, round, wide, level, stress
/**
 * A performance track for one line. With `pcm` the sounds are fitted to the recording.
 * Returns { dur, words, phrases, beats, seg, data }.
 */
export function perform(text, pcm, sr, dur) {
  const W = words(text); let A = null, seg = null;
  if (pcm && pcm.length > sr * 0.1) { A = features(pcm, sr); dur = pcm.length / sr; if (W.length && W.length < 400) seg = align(W, A); }
  if (!seg) seg = pace(W, dur);
  if (!dur) dur = (seg.length ? seg[seg.length - 1].t1 : 0.5) + 0.1;
  const n = Math.ceil(dur * RATE) + 1, data = new Float32Array(n * CH);

  // loudness, smoothed
  const lev = new Float32Array(n);
  if (A) { for (let f = 0; f < n; f++) lev[f] = clamp((A.L[Math.min(f, A.n - 1)] - 0.3) / 0.65, 0, 1); }
  else for (const s of seg) if (s.w >= 0) for (let f = Math.floor(s.t0 * RATE); f < Math.min(n, s.t1 * RATE); f++) lev[f] = V[s.p][6][0] * (W[s.w].weak ? 0.75 : 1);
  const sm = new Float32Array(n); for (let f = 0; f < n; f++) { let a = 0, c = 0; for (let j = -4; j <= 4; j++) { const g = f + j; if (g >= 0 && g < n) { a += lev[g]; c++; } } sm[f] = a / c; }

  // word spans and stress
  for (const w of W) { w.t0 = -1; w.t1 = 0; w.peak = 0; w.at = 0; }
  for (const s of seg) {
    if (s.w < 0) continue; const w = W[s.w]; if (w.t0 < 0) w.t0 = s.t0; w.t1 = s.t1;
    if (V[s.p][4] === 'v') { const a = Math.floor(s.t0 * RATE), b = Math.min(n - 1, Math.ceil(s.t1 * RATE)); for (let f = a; f <= b; f++) { const v = sm[f] + (w.weak ? -0.25 : 0) + (w.cry ? 0.1 : 0); if (v > w.peak || !w.at) { w.peak = Math.max(w.peak, v); w.at = f / RATE; } } }
  }
  const spoken = W.filter(w => w.t0 >= 0); for (const w of spoken) if (!w.at) w.at = (w.t0 + w.t1) / 2;

  // phrases break at pauses and full stops
  const phrases = []; let cur = null;
  spoken.forEach((w, i) => {
    if (!cur) phrases.push((cur = { t0: w.t0, t1: w.t1, words: [], text: '' }));
    cur.words.push(w); cur.t1 = w.t1; cur.text += (cur.text ? ' ' : '') + w.w; cur.ask = w.ask; cur.cry = cur.cry || w.cry;
    const nx = spoken[i + 1]; if (!nx || nx.t0 - w.t1 > 0.22 || w.stop >= 1 || (w.stop && cur.t1 - cur.t0 > 1.2) || (cur.t1 - cur.t0 > 2.6 && nx.weak && !w.weak)) cur = null;
  });
  // the strongest words, spaced out, carry the beats of head and hands
  const beats = [];
  for (const ph of phrases) {
    const cand = ph.words.filter(w => !w.weak || ph.words.length < 3).sort((a, b) => b.peak - a.peak), mine = [];
    for (const w of cand) if (mine.length < Math.max(1, Math.round((ph.t1 - ph.t0) / 0.9)) && mine.every(b => Math.abs(b.t - w.at) > 0.55)) mine.push({ t: w.at, k: clamp(0.35 + (w.peak - 0.5) * 1.1 + (w.cry ? 0.2 : 0) + (mine.length ? -0.15 : 0.1), 0.35, 1), w: w.w });
    mine.sort((a, b) => a.t - b.t); ph.beats = mine; beats.push(...mine);
  }
  for (const b of beats) for (let f = Math.max(0, Math.floor((b.t - 0.2) * RATE)); f < Math.min(n, (b.t + 0.5) * RATE); f++) {
    const x = f / RATE - b.t, v = b.k * (x < 0 ? Math.exp(-(x * x) / 0.006) : Math.exp(-(x * x) / 0.03)); data[f * CH + 4] = Math.max(data[f * CH + 4], v);
  }

  // Coarticulation after Cohen and Massaro: every sound pulls on the mouth around it.
  // Rounding reaches furthest ahead, closures dominate, tongue sounds give way.
  const acc = new Float32Array(n * 5);
  const add = (s, gain) => {
    const v = V[s.p], sil = v[4] === 'sil', len = s.t1 - s.t0;
    if (sil && len < 0.12) return;
    const dom = sil ? 0.8 : v[3], pre = sil ? 0.06 : v[1] > 0.5 ? 0.11 : v[4] === 'v' ? 0.07 : 0.04, post = sil ? 0.05 : v[1] > 0.5 ? 0.07 : 0.045;
    const a = Math.max(0, Math.floor((s.t0 - pre * 3) * RATE)), b = Math.min(n - 1, Math.ceil((s.t1 + post * 3) * RATE));
    // closures are held a touch longer than they sound, so they read on screen
    const pad = v[0] < 0.1 && !sil ? 0.015 : 0;
    for (let f = a; f <= b; f++) {
      const t = f / RATE, dt = t < s.t0 - pad ? (s.t0 - pad - t) / pre : t > s.t1 + pad ? (t - s.t1 - pad) / post : 0;
      const k = dom * Math.exp(-dt * dt * 1.5) * (dt > 0 && dom > 3 ? 0.35 : 1), o = f * 5;
      acc[o] += v[0] * gain * k; acc[o + 1] += v[1] * k; acc[o + 2] += v[2] * k; acc[o + 3] += k;
      if (!sil) acc[o + 4] = Math.max(acc[o + 4], Math.exp(-dt * dt));
    }
  };
  for (const s of seg) {
    let g = 1;
    if (s.w >= 0 && V[s.p][4] === 'v') { const f = Math.min(n - 1, Math.round(((s.t0 + s.t1) / 2) * RATE)); g = (W[s.w].weak ? 0.8 : 1) * (A ? 0.6 + 0.6 * sm[f] : 1) + data[f * CH + 4] * 0.15; }
    add(s, g);
  }
  for (let f = 0; f < n; f++) {
    const o = f * 5, k = acc[o + 3], on = acc[o + 4], q = f * CH;
    if (k > 1e-4) {
      // a silent stretch inside a phrase still closes the jaw
      const gate = A ? clamp(0.35 + sm[f] * 1.6, 0, 1) : 1;
      data[q] = clamp((acc[o] / k) * on * gate, 0, 1); data[q + 1] = clamp((acc[o + 1] / k) * on, 0, 1); data[q + 2] = clamp((acc[o + 2] / k) * on, 0, 1);
    } else if (A && sm[f] > 0.2) { data[q] = sm[f] * 0.5; data[q + 2] = sm[f] * 0.2; }
    data[q + 3] = sm[f];
  }
  // the jaw has mass
  for (let c = 0; c < 3; c++) { let y = 0; for (let f = 0; f < n; f++) { y += (data[f * CH + c] - y) * 0.6; data[f * CH + c] = y; } y = 0; for (let f = n - 1; f >= 0; f--) { y += (data[f * CH + c] - y) * 0.6; data[f * CH + c] = y; } }
  return { text, dur, words: spoken, phrases, beats, seg, data, n, voiced: !!A };
}

/** Samples a track. Lips lead the sound by a few hundredths of a second. */
export function sample(P, t, out = {}) {
  const x = clamp((t + 0.03) * RATE, 0, P.n - 1), i = Math.floor(x), j = Math.min(P.n - 1, i + 1), u = x - i, D = P.data, live = t >= -0.05 && t <= P.dur ? 1 : 0;
  const g = c => (D[i * CH + c] * (1 - u) + D[j * CH + c] * u) * live;
  out.open = g(0); out.round = g(1); out.wide = g(2); out.level = g(3); out.stress = g(4);
  let s = P.cur || 0; const S = P.seg; if (!S[s] || S[s].t0 > t) s = 0; while (s < S.length - 1 && S[s].t1 <= t) s++; P.cur = s;
  out.viseme = live && S[s] && S[s].t0 <= t && t < S[s].t1 ? S[s].p : 'sil';
  out.word = out.viseme !== 'sil' ? P.words.find(w => w.t0 <= t && t < w.t1)?.w || '' : '';
  let ph = -1; for (let k = 0; k < P.phrases.length; k++) if (P.phrases[k].t0 - 0.25 <= t) ph = k;
  out.phrase = ph; return out;
}
