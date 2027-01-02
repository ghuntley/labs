// Spoken text shared by the game and the voice build (tests/templeos/voice).
// A recording is found by the exact words shown on screen.
import { hashStr } from './util.js';
import { layout } from './doldoc.js';

export const NAMES = { narr: 'Narrator', guide: 'Guide', god: 'God', moses: 'Moses', aaron: 'Aaron', man: 'Villager', woman: 'Villager', elder: 'Elder', woman2: 'Villager', young: 'Villager', soldier: 'Commander', announcer: 'Announcer', ship: 'Ship computer', king: 'King Wenceslas', cowboy: 'Trail boss' };

/** Key of the recording for a piece of on-screen text. */
export const lineKey = s => hashStr(String(s).replace(/\s+/g, ' ').trim()).toString(36);

export const LORE = {
  sea: ['The Molten Sea', 'And he made a molten sea, ten cubits from the one brim to the other: it was round all about, and his height was five cubits… It stood upon twelve oxen, three looking toward the north, and three looking toward the west, and three looking toward the south, and three looking toward the east.', '1 Kings 7:23-25'],
  pillars: ['Jachin and Boaz', 'And he set up the pillars in the porch of the temple: and he set up the right pillar, and called the name thereof Jachin: and he set up the left pillar, and called the name thereof Boaz. And upon the top of the pillars was lily work.', '1 Kings 7:21-22'],
};
export const HUB = {
  welcome: 'Welcome, pilgrim. This temple holds one man\'s operating system: its language, its games, its hymns and its oracle. Come inside.',
  back: 'Welcome back, pilgrim. The temple kept your place.',
  hall: 'Gold on every wall, cedar beneath it, and in the middle of it all, a computer.',
  oracle: 'Beyond the veil, between the cherubim, waits the oracle.',
  altarLive: 'Every pilgrim in this temple tends the same fire. Seals earned anywhere, words from the oracle and gifts laid here all feed it.',
  altarSolo: 'Seals you earn and gifts you lay here feed the fire.',
  blaze: 'The altar blazes!',
  blazeLive: 'The altar blazes! Every pilgrim\'s offerings fed this fire.',
  toured: 'The tour is complete. The whole temple is yours to explore.',
  help1: 'TempleOS was an operating system Terry A. Davis built alone over more than a decade. Here it is a temple you can walk. Follow the golden arrows for a twelve-stop tour, or open any of the fifty programs whenever you like.',
  help2: 'Finishing a program earns its seal and up to three stars. Each seal lights a lamp along the temple floor and feeds the altar fire that every pilgrim shares.',
  ask: 'Choose what to ask, then press OKAY. The instant you press feeds the oracle, as it did in TempleOS.',
};

/** What the elders of the camp say when Moses walks up. */
export const ELDERS = {
  god: 'Moses, there is a light on the mountain. Go up and speak with God.',
  water: 'Moses, our jars are empty. The children need water!',
  quail: 'Manna, manna, manna. Please, Moses, ask Him for some meat.',
  court: 'The people are quarrelling again, brother. They need your judgment.',
  battle: 'Amalek is coming over the ridge! Stand where we can see you.',
  clouds: 'Look up, Moses. The pillar of cloud is moving.',
  map: 'How much farther, Moses? Show us the way we have come.',
  comics: 'Moses! Come and hear what the camp is laughing about today.',
};
export const INTRO = ['Leaving all behind, they fled.', 'Found themselves in a desert.', 'God! We\'re gonna die!', '"Trust Me!"'];
export const DISPUTES = [
  ['A shepherd', 'let his goats graze in his neighbour\'s barley.'], ['A merchant', 'sold a cracked water jar as sound.'],
  ['Two brothers', 'both claim the same stray donkey.'], ['A baker', 'gathered twice his share of manna.'],
  ['A neighbour', 'pitched her tent across the path to the well.'], ['A borrower', 'returned a borrowed axe with a broken handle.'],
  ['A singer', 'kept the whole camp awake past midnight.'], ['A trader', 'weighed figs with a light stone.'],
  ['A family', 'moved the boundary stones of the next tent.'], ['A cook', 'burned the elders\' supper and blamed the dog.'],
];
export const dispute = (i, again) => { const [who, what] = DISPUTES[i]; return `${who} ${again ? what.replace(/\.$/, ', again!') : what}`; };
export const EGYPT_HELP = 'Add your own story-line, like old school toys. Each turn the camp grows or shrinks. Finish six different deeds to reach Canaan. When a golden calf appears, walk up to it and cast it down.';
export const CANAAN = 'And so the people came at last to the borders of Canaan.';

/** Two comic lines belong to Aaron. */
const AARON = new Set(['Moses, the ranger says you can\'t talk with God, today.', 'No, Moses, I\'m not going to be your salesman!']);
export const comicLines = lines => lines.map(([w, t]) => [AARON.has(t) ? 'a' : w, t]);

/** Words the oracle speaks aloud. */
export const SPOKEN = 'light glory temple wisdom rejoice covenant behold kingdom mercy peace create wonder fire heaven gold faith hope joy grace truth love courage patience music song mountain garden harvest morning star sun moon bread honey water stone eagle lion shepherd king crown shield psalm praise bless forgive remember journey home friend brother child angel spirit dream vision mystery secret answer question speak write learn teach seek find begin finish rise shine sing laugh rest wait trust believe follow return gather reap plant grow open knock ask receive give share serve lead guide protect comfort heal restore renew humble gentle bold steadfast faithful righteous holy eternal infinite bright golden silver pearl treasure gift promise law justice freedom liberty victory triumph strength power might honour beauty delight gladness laughter kindness compassion charity sanctuary altar candle flame dawn evening spring summer seed root fruit fig wheat field valley wilderness fountain stream ocean shore sky cloud thunder wind storm'.split(' ');

/** Banners and outcomes that carry changing numbers. */
export const PATTERNS = [
  [/^The camp moves on\./, 'The camp moves on.'],
  [/^Turn \d+ · Artillery/, 'Artillery phase.'], [/^Turn \d+ · Move/, 'Movement phase.'], [/^Turn \d+ · Fire/, 'Fire phase.'],
  [/enemy cut off!$/, 'Enemy cut off!'], [/of yours cut off!$/, 'Our men are cut off!'],
  [/^Too fast:/, 'Too fast!'], [/^It was \d\. Watch again\./, 'Watch again.'],
  [/^Finished 1st/, 'First place! What a drive!'], [/^Finished [23]/, 'On the podium!'], [/^Finished/, 'The race is run.'],
  [/^Pass \+/, 'Nice pass!'],
];
export const outcomeKey = (id, won) => `@${id}:${won ? 'won' : 'lost'}`;

/** The readable prose of a library page in chunks of a few sentences. Code samples are skipped. */
export function docParas(body) {
  const out = []; let cur = '', code = false;
  const put = (t, head = false) => out.push({ t, head });
  const end = () => { const t = cur.replace(/[ \t]+/g, ' ').trim(); cur = ''; if (t && !code && !/^(>|ans=)/.test(t)) put(t); code = false; };
  const walk = kids => {
    for (const r of kids) {
      if (r.k === 'tree') { end(); put(r.s, true); walk(r.kids); end(); continue; }
      if (r.k === 'macro' || r.k === 'song' || r.k === 'button' || r.k === 'sprite') { code = true; continue; }
      if (r.k === 'link') { if (!cur.trim()) { code = true; continue; } cur += r.s; continue; }
      if (r.k !== 'text') continue;
      if (r.center || (r.fg === 5 && !cur.trim())) { end(); put(r.s.trim(), true); continue; }
      r.s.split('\n').forEach((p, i) => { if (i) end(); cur += p.replace(/^\* /, ''); });
    }
  };
  walk(layout(body)); end();
  const joined = []; let open = false;
  for (const { t, head } of out) {
    const u = (/[.?!:"']$/.test(t) || /[.?!]\)$/.test(t)) ? t : t + '.', l = joined[joined.length - 1];
    if (l !== undefined && (open || (!head && l.length + u.length < 170))) joined[joined.length - 1] = l + ' ' + u; else joined.push(u);
    open = head;
  }
  return joined;
}

/** The recording for some text: exact words first, then a pattern. */
export function findLine(lines, text) {
  if (!text) return null;
  const l = lines[lineKey(text)]; if (l) return l;
  for (const [re, to] of PATTERNS) if (re.test(text)) return lines[lineKey(to)] || null;
  return null;
}

/** Finds where each spoken chunk sits in the rendered text: [start, end) offsets into `shown`, or null. */
export function locate(shown, chunks) {
  const keep = c => /[a-z0-9]/i.test(c), map = []; let flat = '';
  for (let i = 0; i < shown.length; i++) if (keep(shown[i])) { flat += shown[i].toLowerCase(); map.push(i); }
  const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  let at = 0;
  return chunks.map(c => {
    const n = norm(c); if (!n) return null;
    let s = -1, skip = 0;
    for (const k of [0, 8, 16, 24]) { if (k && k + 12 > n.length) break; s = flat.indexOf(n.slice(k, k + 14), at); if (s >= 0) { skip = k; break; } }
    if (s < 0) return null;
    s = Math.max(at, s - skip);
    let e = flat.indexOf(n.slice(-12), Math.max(s, s + n.length - 40));
    e = e >= 0 && e - s < n.length + 60 ? e + Math.min(12, n.length) : Math.min(flat.length, s + n.length);
    at = e; return [map[s], map[e - 1] + 1];
  });
}

/** Break a long passage into caption-sized pieces at natural pauses. */
export function chunks(text, max = 150) {
  if (text.length <= max) return [text];
  const parts = text.match(/[^,;:.!?]+[,;:.!?]*["')]*\s*/g) || [text], n = Math.ceil(text.length / max), want = text.length / n, out = []; let cur = '';
  for (const p of parts) {
    if (cur && (cur.length + p.length > max || cur.length >= want * .85) && out.length < n + 1) { out.push(cur.trim()); cur = ''; }
    cur += p;
  }
  if (cur.trim()) { if (out.length && cur.length < 30) out[out.length - 1] += ' ' + cur.trim(); else out.push(cur.trim()); }
  return out;
}
/** The piece of a passage being spoken at fraction k. */
export function chunkAt(text, k, max) {
  const c = chunks(text, max); if (c.length === 1) return text;
  let at = 0; const total = c.reduce((a, s) => a + s.length, 0);
  for (const s of c) { at += s.length; if (k * total < at) return s; }
  return c[c.length - 1];
}
