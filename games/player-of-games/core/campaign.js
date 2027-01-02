// The playable beats of the campaign: Azad matches, lesser games, encounters and preparation.
import * as A from './azad.js';
import { buildMatch, PERKS, applyFx } from './meta.js';

const { K, C, G } = A;

// ------------------------------------------------------------------ the campaign ladder
export const LADDER = [
  { name: 'First Round', where: 'Groasnachek', text: 'Group of ten' },
  { name: 'Second Round', where: 'Groasnachek', text: 'Lo Wescekibold Ram' },
  { name: 'Third Round', where: 'Groasnachek', text: 'Group of ten' },
  { name: 'Fourth Round', where: 'Groasnachek', text: 'Judge Bermoiya' },
  { name: 'Klaff Group', where: 'Echronedal', text: 'Qualifier' },
  { name: 'Semi-finals', where: 'Echronedal', text: 'Krowo, Yomonul, Traff' },
  { name: 'The Final', where: 'Echronedal', text: 'Nicosar' },
];
export const STORY_LEVELS = [{ name: 'Story', adj: -0.25, undo: 6 }, { name: 'Player', adj: 0, undo: 3 }, { name: 'Master', adj: 0.2, undo: 1 }];

// ------------------------------------------------------------------ board helpers for scripted moments
const cells = s => Array.from({ length: s.t.length }, (_, c) => c);
const open = (s, c) => !A.at(s, c) && s.t[c] !== G.WATER && !s.traps.some(t => t.c === c);
const ev = (s, e) => s.ev.push(e);

/** Hand out ground: every unclaimed cell nearer to `i` than `r` becomes theirs. */
function grant(s, i, r, from = s.pl[i].home) {
  const g = A.geo(s.R);
  for (const c of cells(s)) if (g.d(c, from) <= r && !A.at(s, c) && (s.own[c] < 0 || s.own[c] === 0 && g.d(c, s.pl[0].home) > 1)) s.own[c] = i;
}
/** Lay hidden traps for player 0 on the approaches to their ground. */
function traps(s, n, turn = 0, near = 0) {
  const g = A.geo(s.R), home = A.premise(s, near)?.c ?? s.pl[near].home;
  const foes = s.pc.filter(p => p.o !== 0);
  const list = cells(s).filter(c => open(s, c) && g.d(c, home) >= 2 && g.d(c, home) <= 4 && foes.length)
    .map(c => [c, Math.min(...foes.map(f => g.d(f.c, c))) + A.rnd(s) * 1.5 - (s.t[c] === G.CRUX ? 2 : 0)]).sort((a, b) => a[1] - b[1]);
  const put = [];
  for (const [c] of list) { if (put.length >= n) break; if (put.some(x => g.d(x, c) < 2)) continue; put.push(c); s.traps.push(turn ? { c, o: 0, turn: 1 } : { c, o: 0 }); }
  return put.length;
}
function reinforce(s, i, kinds, m = 2) {
  const g = A.geo(s.R), pr = A.premise(s, i); if (!pr) return;
  const spots = cells(s).filter(c => open(s, c) && g.d(c, pr.c) <= 3).sort((a, b) => g.d(a, pr.c) - g.d(b, pr.c));
  for (const k of kinds) { const c = spots.shift(); if (c === undefined) break; const p = A.add(s, i, k, c, m); if (p) { s.own[c] = i; ev(s, { e: 'spawn', id: p.id, c }); } }
}
function give(s, i, ...cards) { const pl = s.pl[i]; for (const c of cards) { if (pl.hand.length >= A.handCap(pl)) pl.hand.pop(); pl.hand.unshift(c); } }
function rally(s, i, n = 1) { for (const p of s.pc) if (p.o === i) p.m = Math.max(1, Math.min(3, p.m + n)); }
function turncoat(s, from, n = 1) {
  const g = A.geo(s.R), home = s.pl[0].home;
  const list = s.pc.filter(p => (from < 0 ? p.o !== 0 : p.o === from) && p.k !== K.PREMISE).sort((a, b) => g.d(a.c, home) - g.d(b.c, home)).slice(0, n);
  for (const p of list) { p.o = 0; p.m = 2; p.done = 0; s.own[p.c] = 0; ev(s, { e: 'convert', id: p.id, c: p.c, o: 0 }); }
}
function paint(s, i, el, every = 1) { s.pc.filter(p => p.o === i && p.k !== K.PREMISE).forEach((p, n) => { if (n % every === 0) p.el = el; }); }
function swamp(s) {
  const g = A.geo(s.R), c0 = g.find(0, 0);
  const c = cells(s).filter(c => g.d(c, c0) >= 2 && g.d(c, c0) <= 3 && s.t[c] === G.PLAIN && !A.at(s, c))[0];
  if (c === undefined) return;
  for (const x of [c, ...g.nb[c]]) if (s.t[x] <= G.HIGH) s.t[x] = G.SWAMP;
  ev(s, { e: 'card', card: C.WATER, o: 1, c, to: 0 });
}
function burn(s, i) {
  const g = A.geo(s.R), c0 = g.find(0, 0);
  for (const c of cells(s)) if (s.t[c] === G.FOREST && g.d(c, c0) <= 3 && !A.at(s, c)) { s.t[c] = G.ASH; s.burn[c] = 2; }
  ev(s, { e: 'card', card: C.FIRE, o: i, c: g.find(2, -1), to: 0 });
}
const behind = (s, by = 0) => { const sc = A.scores(s); return sc[0] + by < Math.max(...sc.slice(1)); };
const mod = (s, i, k, v) => { const m = s.pl[i].mods ||= {}; m[k] = (m[k] || 0) + v; };

// ------------------------------------------------------------------ opponents
const F = (name, look, doc, style, skill, o = {}) => ({ name, look, doc, style, skill, ...o });
const EVEN = 0, FIERCE = 1, PATIENT = 2, ERRATIC = 3, IMPERIAL = 4, TURTLE = 5, NET = 6;
const tounse = (k, o) => F('Tounse', 'tounse', 2, PATIENT, k, o);
const ram = (k, o) => F('Ram', 'ram', 4, FIERCE, k, o);
const judge = (k, o) => F('Bermoiya', 'bermoiya', 2, PATIENT, k, o);
const nicosar = (k, o) => F('Nicosar', 'nicosar', 1, IMPERIAL, k, o);
const SHIP = 'Limiting Factor', ME = 'Gurgeh';

const top = n => r => r.place <= n && !r.out[0];
const any = () => true;

/**
 * mode: 'must' (default) the story needs a pass; 'free' the story goes on either way.
 * keep: carry preparation into the next board of the same match.
 */
export const MATCHES = {
  lesson: { title: 'First Lesson', kicker: 'Aboard the Limiting Factor', venue: 'ship', board: 3, rounds: 6, mode: 'free', me: { bonus: 1 },
    foes: [F(SHIP, 'remote', 2, EVEN, 0.25)], brief: 'The ship plays gently. Take the golden crux-point at the centre and hold more ground than it does.',
    goal: { text: 'Hold more ground than the ship', pass: any, won: 'Lesson learned' },
    script: [
      { round: 1, who: SHIP, say: 'Three orders a turn. Every move claims the ground you cross and the open ground around where you stop.' },
      { round: 2, who: SHIP, say: 'Pieces beside a target support the attack. Bring friends before you strike.' },
      { round: 3, who: SHIP, say: 'You may play one card each turn. Cards cost no orders.' },
      { round: 4, who: SHIP, say: 'Guard your Premise. If it falls, everything falls with it.' },
    ] },
  lesser1: { title: 'Precedence', kicker: 'First Round', venue: 'hall', board: 3, rounds: 5, mode: 'free', keep: true,
    foes: [F('Junior clerk', 'rival1', 2, EVEN, 0.3)], brief: 'A short game for precedence. Winning it gives you the first move on the great board.',
    goal: { text: 'Win to move first tomorrow', pass: any, won: 'Precedence won' },
    script: [{ round: 1, who: 'Tounse', say: 'This time there will be no miracles.' }],
    script: [{ round: 1, who: ME, say: 'My first real game. Steady.' }] },
  comeback: { title: 'The Comeback', kicker: 'First Round', venue: 'hall', board: 0, rounds: 8, music: 'tense', fixed: true, pact: 4,
    me: { bonus: 1, extra: 1, hand: [C.DREAD, C.SWAY, C.SURGE, C.MUSTER] },
    foes: [tounse(0.45, { team: 1, glory: 14, focus: 0 }), F('Lo Ivash', 'rival2', 1, EVEN, 0.35, { team: 1, glory: 6, focus: 0, bonus: -1 }), F('Ur Kessin', 'rival3', 2, TURTLE, 0.35, { team: 1, glory: 6, focus: 0, bonus: -1 })],
    brief: 'You trail badly and the coalition holds the board. You have an extra order each turn and cards deposited with the Adjudicator: the first enemies to walk into them change sides.',
    goal: { text: 'Finish first from far behind', won: 'A record recovery' },
    setup(s) { grant(s, 1, 4); grant(s, 2, 3); grant(s, 3, 3); traps(s, 5, 1); },
    script: [
      { round: 1, who: ME, say: 'Let them come. The cards I deposited are waiting.' },
      { round: 4, who: ME, say: 'Now they remember they are rivals.', fx: s => { s.pl[2].focus = 1; s.pl[3].focus = 1; } },
      { round: 5, if: s => behind(s), who: ME, say: 'One more lie in the language of moves.', fx: s => { turncoat(s, -1, 2); } },
    ] },
  enclave: { title: 'Enclaves', kicker: 'First Round', venue: 'hall', board: 1, rounds: 6, keep: true, mode: 'free',
    foes: [tounse(0.5, { style: TURTLE }), F('Lo Ivash', 'rival2', 1, TURTLE, 0.4)], me: { bonus: 1 },
    brief: 'Attrition among the ridges of the Board of Form. Hold your enclaves and finish in the top two.',
    goal: { text: 'Finish in the top two', pass: top(2), won: 'The enclaves hold' },
    script: [{ round: 2, who: 'Tounse', say: 'Dig in. Let the heathen break himself on us.' }] },
  becoming1: { title: 'First Winner', kicker: 'First Round', venue: 'hall', board: 2, rounds: 7, fixed: true,
    foes: [tounse(0.45, { spare: 0, focus: 2 }), F('Lo Ivash', 'rival2', 1, FIERCE, 0.4)], me: { hand: [C.WATER, C.AIR, C.LIFE] },
    brief: 'On the Board of Becoming elements replace dice. Tounse has filed a special objective and is playing only for second place.',
    goal: { text: 'Win the Board of Becoming', won: 'First Winner' },
    script: [{ round: 1, who: ME, say: 'Water quenches Fire, Fire consumes Air, Air wears Earth, Earth dams Water. No dice here.' }] },
  ram1: { title: 'Ram: Origin', kicker: 'Second Round', venue: 'park', board: 0, rounds: 7, keep: true, mode: 'free',
    foes: [ram(0.38)], brief: 'The opening board against the director of the Monopolies. His biotechs mature fast, so contest the power sources.',
    goal: { text: 'Take the opening board', pass: any, won: 'Origin is yours' },
    script: [{ round: 1, who: 'Ram', say: 'Let us see what an alien is worth.' }] },
  ram2: { title: 'Ram: Form', kicker: 'Second Round', venue: 'park', board: 1, rounds: 6, keep: true, mode: 'free', first: 1,
    foes: [ram(0.7, { bonus: 1 })], brief: 'Ram has studied your game overnight and comes out hard.',
    goal: { text: 'Hold Ram on the Board of Form', pass: any, won: 'Form is yours' },
    script: [{ round: 1, who: 'Ram', say: 'I studied you all night. I know your tricks now.' }] },
  ram3: { title: 'Ram: Becoming', kicker: 'Second Round', venue: 'park', board: 2, rounds: 8, music: 'tense',
    foes: [ram(0.45)], me: { glory: 6, bonus: 1 }, brief: 'The deciding board. Finish ahead of Ram.',
    goal: { text: 'Defeat Ram', won: 'Ram is beaten' },
    script: [{ round: 2, who: ME, say: 'He overextends on the flank. He always does.' }] },
  lesser2: { title: 'The Priest Again', kicker: 'Third Round', venue: 'hall', board: 3, rounds: 5, keep: true, mode: 'free',
    foes: [tounse(0.4, { style: FIERCE })], me: { bonus: 1 }, brief: 'Tounse is back, and furious.',
    goal: { text: 'Beat Tounse for precedence', pass: any, won: 'Precedence won' } },
  third: { title: 'Navy and Army', kicker: 'Third Round', venue: 'hall', board: 0, rounds: 7, fixed: true,
    foes: [F('Vice-Admiral', 'admiral', 1, IMPERIAL, 0.55, { focus: 2 }), F('Colonel', 'colonel', 4, FIERCE, 0.55, { focus: 1 }), tounse(0.35, { bonus: -1 })],
    brief: 'The vice-admiral and the colonel would rather fight each other than you. Let them.',
    goal: { text: 'Win the group', won: 'A workmanlike win' },
    script: [{ round: 1, who: ME, say: 'Inter-service rivalry. I need only stay out of the way.' }, { round: 5, who: ME, say: 'They have noticed me at last.', fx: s => { s.pl[1].focus = -1; s.pl[2].focus = -1; } }, { round: 3, who: 'Vice-Admiral', say: 'The Navy yields nothing to foot soldiers.' }] },
  judge1: { title: 'The Judge: Origin', kicker: 'Fourth Round', venue: 'conf', board: 0, rounds: 6, keep: true, mode: 'free', music: 'tense',
    foes: [judge(0.7)], brief: 'The wager is sealed. Bermoiya plays with a century of patience.',
    goal: { text: 'Stay with the judge', pass: any, won: 'First blood' },
    script: [{ round: 2, who: 'Bermoiya', say: 'Patience, young man. The law is never in a hurry.' }] },
  judge2: { title: 'The Verdict', kicker: 'Fourth Round', venue: 'conf', board: 2, rounds: 8, music: 'tense',
    foes: [judge(0.6, { bonus: 1 })], me: { hand: [C.SURGE, C.AIR, C.SWAY] }, brief: 'Play like a ghost, then strike without mercy. Bermoiya will try to drown your flank.',
    goal: { text: 'Break Judge Bermoiya', won: 'The judge falls' },
    script: [
      { round: 3, banner: 'Ferocious attack', sub: '+1 to your attacks', sound: 'surge', fx: s => mod(s, 0, 'atk', 1) },
      { round: 4, who: 'Bermoiya', say: '(Earth and Water. Let him wade through that.)', fx: swamp },
      { round: 6, who: 'Bermoiya', say: '(Why does he say nothing? Why will he not speak?)' },
    ] },
  alliance: { title: 'The Alliance', kicker: 'Klaff Group', venue: 'klaff', board: 0, rounds: 7, keep: true, mode: 'free', fixed: true, pact: 5,
    foes: [F('Admiral', 'admiral', 1, EVEN, 0.5, { team: 0 }), F('Star General', 'colonel', 4, FIERCE, 0.5, { team: 1 }), F('Minister', 'minister', 2, EVEN, 0.45, { team: 0 }), F('Bishop', 'rival3', 3, EVEN, 0.45, { team: 1 })],
    brief: 'For once you are inside the alliance. It holds until round five. Your allies will keep to the letter of it.',
    goal: { text: 'Fight beside your allies', pass: any, won: 'The alliance prevails' },
    script: [{ round: 1, who: 'Minister', say: 'Together, then. For as long as it suits.' }, { round: 5, who: ME, say: 'They were taking position against me all along.' }] },
  qualify: { title: 'Qualifier', kicker: 'Klaff Group', venue: 'klaff', board: 2, rounds: 7,
    foes: [F('Admiral', 'admiral', 1, IMPERIAL, 0.7, { glory: 30 }), F('Star General', 'colonel', 4, FIERCE, 0.4, { focus: 3 }), F('Minister', 'minister', 2, EVEN, 0.35, { focus: 2 })], me: { bonus: 1 },
    brief: 'First place is out of reach. Finish in the top two to go through as Qualifier.',
    goal: { text: 'Finish in the top two', pass: top(2), won: 'Qualified' },
    script: [{ round: 5, who: ME, say: 'One point. It may come down to a single point.' }] },
  krowo: { title: 'Krowo', kicker: 'Echronedal', venue: 'klaff', board: 1, rounds: 7,
    foes: [F('Krowo', 'krowo', 3, ERRATIC, 0.4)], me: { bonus: 1 }, brief: 'The chief of Naval Intelligence plays brilliantly and recklessly. Today fortune favours you.',
    goal: { text: 'Defeat Krowo', won: 'A rout' }, setup(s) { s.luck = 1; },
    script: [{ round: 2, who: 'Krowo', say: 'Bold, I grant you.' }, { round: 5, who: 'Krowo', say: 'The dice themselves have turned against me.' }] },
  rivals: { title: 'A Private War', kicker: 'Semi-final', venue: 'klaff', board: 1, rounds: 7, fixed: true,
    foes: [F('Yomonul', 'yomonul', 1, IMPERIAL, 0.65, { focus: 2, spare: 0 }), F('Traff', 'traff', 4, FIERCE, 0.65, { focus: 1, spare: 0 })],
    brief: 'Yomonul and Traff are settling an old score and ignoring you. Use the time.',
    goal: { text: 'Win the three-handed game', won: 'Into the final' },
    script: [{ round: 1, who: 'Traff', say: 'Today I finish you, old man!' }, { round: 3, who: 'Yomonul', say: 'Come and try, boy!' }, { round: 5, who: ME, say: 'Enough courtesy. Now they will have to look at me.', fx: s => { for (const i of [1, 2]) { s.pl[i].spare = -1; s.pl[i].focus = -1; } } }] },
  final1: { title: 'The Emperor: Origin', kicker: 'The Final', venue: 'klaff', board: 0, rounds: 7, keep: true, mode: 'free', music: 'empire', first: 1,
    foes: [nicosar(0.85, { bonus: 2, extra: 1 })], brief: 'Nicosar at his best. Something in his play escapes you.',
    goal: { text: 'Measure yourself against the Emperor', pass: any, won: 'Origin held' },
    script: [{ round: 1, who: 'Nicosar', say: 'Begin, Mr Gurgeh.' }, { round: 3, who: ME, say: 'That looked like madness. It was not.' }] },
  final2: { title: 'Empire and Net', kicker: 'The Final', venue: 'klaff', board: 1, rounds: 8, mode: 'free', music: 'tense',
    foes: [nicosar(0.85, { bonus: 2, glory: 8 })], me: { doc: 0, bonus: 1 }, brief: 'You play as the Net. Keep your pieces linked: support counts for more, and narrowly beaten enemies join you.',
    goal: { text: 'Hold the Net together', pass: any, won: 'The Net holds' },
    script: [{ round: 2, who: ME, say: 'Strike anywhere. The net has no heart.' }, { round: 4, banner: 'The Culture at war', sub: 'Reinforcements arrive', sound: 'horn', fx: s => reinforce(s, 0, [K.RAIDER, K.SCOUT]) }, { round: 6, who: 'Nicosar', say: 'You fight like a swarm.' }] },
  final3: { title: 'The Slow Move', kicker: 'The Final', venue: 'klaff', board: 2, rounds: 9, music: 'tense',
    foes: [nicosar(0.9, { bonus: 3, glory: 20 })], me: { doc: 0, hand: [C.WATER, C.WATER, C.SWAY], deck: [C.WATER, C.SWAY, C.LIFE, C.WATER] },
    brief: 'Half the imperial army carries Fire, and half of yours carries Water to quench it. Give ground now: the ground he takes will turn his pieces to your side.',
    goal: { text: 'Defeat the Emperor', won: 'The Empire falls' },
    setup(s) { paint(s, 1, 0, 2); paint(s, 0, 1, 2); s.pl[1].deck = [C.FIRE, C.FIRE, C.SURGE]; give(s, 1, C.FIRE, C.FIRE); },
    script: [
      { round: 1, who: ME, say: 'Let him advance.' },
      { round: 3, banner: 'The slow move', sub: 'Ground he takes will turn his pieces', sound: 'seal', fx: s => { traps(s, 3, 1); give(s, 0, C.WATER); } },
      { round: 4, who: 'Nicosar', say: 'Burn.', fx: s => burn(s, 1) },
      { round: 6, if: s => behind(s), who: ME, say: 'What he conquered has conquered him.', fx: s => { turncoat(s, 1, 2); rally(s, 0); } },
    ] },
};

export const PREPS = {
  first: { next: 'comeback', days: 2, text: 'Two days before the Main Series opens.' },
  ram: { next: 'ram1', days: 2, text: 'Prepare for three boards against Ram.' },
  third: { next: 'third', days: 2, text: 'No rest is scheduled. Steal what time you can.' },
  klaff: { next: 'alliance', days: 3, text: 'The heavy days of Echronedal before the group stage.' },
  krowo: { next: 'krowo', days: 2, text: 'Study the games of the intelligence chief.' },
  rivals: { next: 'rivals', days: 2, text: 'Two soldiers at one table.' },
  final: { next: 'final1', days: 3, text: 'Three days before you face the Emperor.' },
  last: { next: 'final3', days: 2, text: 'The last board. Everything rests on it.' },
};

export const LESSER = {
  fourcolours: { id: 'fourcolours', foes: ['Stemli Fors'], skill: 0.3 },
  deploy: { id: 'deploy', foes: ['Yay'], skill: 0.35, opts: { reserve: 5, tail: 6 } },
  bluff: { id: 'bluff', foes: ['Ren Myglan', 'Yay'], skill: 0.4, opts: { lives: 2 } },
  possession: { id: 'possession', foes: ['Mr Dreltram'], skill: 0.4, opts: { variant: 'doomed', lead: 2 }, scripted: true, note: 'You have given Dreltram a lead and sealed your hidden piece without looking.' },
  stricken1: { id: 'stricken', foes: ['Olz Hap'], skill: 0.6, opts: { moves: 9 }, note: 'The opening session. Play until the break is called.' },
  stricken2: { id: 'stricken', foes: ['Olz Hap'], skill: 0.8, opts: { moves: 10, variant: 'cheat' }, mood: 'dawn', note: 'Mawhrin-Skel whispers the value of every hidden bead.' },
  cups: { id: 'cups', foes: ['Vossle Chu'], skill: 0.5 },
  strat1: { id: 'stratagem', foes: [SHIP, 'Second hand'], skill: 0.35, carry: true },
  strat2: { id: 'stratagem', foes: ['Tounse', 'Lo Ivash'], skill: 0.45, carry: true },
  strat3: { id: 'stratagem', foes: ['Nicosar'], skill: 0.8, opts: { seats: 2 }, carry: true },
  elements: { id: 'elements', foes: ['At-sen'], skill: 0.4, opts: { goal: 4 } },
};

const D = 'Flere-Imsaho';
export const ENCOUNTERS = {
  shoot: { free: true, lines: { t1: ['Yay', 'Move off the striped ground, then shoot!'], t3: ['Yay', 'More of them coming round the ridge!'] } },
  storm: { lines: { t1: [ME, 'Keep walking. Keep out of the worst of it.'] } },
  hike: { free: true, lines: { Sunbread: [ME, 'Warm from the branch.'], Wineberries: [ME, 'The feyl left a few.'], 'A clear spring': [ME, 'Cold enough to hurt.'], 'Feyl tracks': [ME, 'Fresh. They passed an hour ago.'] } },
  race: { free: true, lines: { t1: [ME, 'Throttle open.'] } },
  escape: { lines: { t1: ['Za', 'This way! And try to look like you belong here.'], t2: [ME, 'A fist. Stone!'], t3: ['Za', 'They brought friends. How flattering.'] } },
  ambush: { lines: { t1: [ME, 'Get Pequil into cover.'], t3: ['Za', 'Stay down, both of you!'] } },
  nightwalk: { lines: { t1: [D, 'Stay in cover when the patrols pass.'],
    'The evicted': [D, 'A family put out on the street. Their landlord raised the rent for the games.'],
    'A robbed apex': [D, 'Beaten and robbed. Passers-by step around him. No one here helps for nothing.'],
    'Execution tickets': [D, 'They sell seats. The condemned are nearly always poor.'],
    'The charity ward': [D, 'Medicine for those who cannot pay. Which is to say, very little.'],
    'The de-citizenised': [D, 'Struck from the rolls. In law they no longer exist.'] } },
  hunt: { free: true, lines: { t1: [ME, 'Aim well clear of them.'], t3: ['Yomonul', 'You shoot like a clerk, Gurgeh!'] } },
  exo: { lines: { t1: [ME, 'It cannot be stopped. Keep moving.'] } },
  flight: { lines: { t1: ['Nicosar', 'There is nowhere left to run.'], t3: [ME, 'Ship. Anyone.'], t5: ['Nicosar', 'Stand and face your Emperor!'] } },
};

/** Build the AzadGame options for a campaign match. */
export function campaignMatch(id, p, o = {}) {
  const M = MATCHES[id], lv = STORY_LEVELS[o.level ?? 1] || STORY_LEVELS[1], ease = (o.tries || 0) * 0.15;
  const spec = { ...M, adjust: lv.adj + (M.mode === 'free' ? 0 : -ease), me: { ...(M.me || {}) } };
  if (o.tries > 1 && M.mode !== 'free') spec.me.bonus = (spec.me.bonus || 0) + 1;
  if (o.flags?.has('militant') && id === 'final2') spec.me.hand = [C.SURGE, C.SURGE, C.STRIDE];
  if (o.flags?.has('cold') && id === 'judge2') spec.me.glory = 4;
  if (o.flags?.has('hidden') && id === 'comeback') spec.me.glory = 4;
  const m = buildMatch(p, spec, o.seed ?? 1);
  const me = m.opts.players[0];
  if (M.me?.hand) me.hand = M.me.hand.slice();
  if ((o.level ?? 1) === 0) me.mods = { ...me.mods, luck: 0.6 };
  const state = A.create(m.opts);
  M.setup?.(state);
  state.ev = [];
  return { state, reveal: m.reveal, names: ['Gurgeh', ...M.foes.map(f => f.name)], looks: ['gurgehPlay', ...M.foes.map(f => f.look)], title: M.title, kicker: M.kicker, venue: M.venue, music: M.music,
    goal: M.goal.pass === any ? { ...M.goal, free: true } : M.goal, script: (M.script || []).map(b => ({ ...b })), undo: lv.undo + (o.tries ? 2 : 0) };
}

/** What a finished beat does to the campaign profile. Returns the effects applied. */
export function reward(p, kind, id, r) {
  let fx = {};
  if (kind === 'azad') {
    const M = MATCHES[id];
    if (!M.keep) p.prep = {};
    fx = r.won ? { insight: M.board === 3 ? 1 : 2, standing: 4, focus: -4 } : { insight: 1, focus: -6 };
    if (M.keep && M.board === 3 && r.won) fx.lead = 1;
    if (p.focus + fx.focus < 35) fx.focus = 35 - p.focus;
  } else if (kind === 'game') {
    if (r.won || LESSER[id].scripted) fx = { insight: 1 };
    if (r.won && LESSER[id].carry) fx.glory = 5;
  } else if (kind === 'tac') fx = r.won ? { focus: 8 } : { focus: -5 };
  applyFx(p, fx);
  return fx;
}

/** Studies on offer in the campaign grow with progress. */
export const campaignTier = ch => (ch < 16 ? 0 : ch < 21 ? 1 : 2);
export function draftFor(p, ch, seed = 1) {
  const s = { rng: seed >>> 0 }, tier = Math.min(2, campaignTier(ch) + 1);
  const pool = PERKS.filter(k => k.tier <= tier && !p.perks.includes(k.id));
  const out = [];
  while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(A.rnd(s) * pool.length), 1)[0].id);
  return out;
}
/** A fair profile for someone who jumps straight into a later chapter. */
export function catchUp(p, ch) {
  const want = Math.max(0, Math.floor((ch - 12) / 3));
  const order = ['opening', 'survey', 'memory', 'endgame', 'dice', 'resolve', 'spoils'];
  for (const id of order) { if (p.perks.length >= want) break; if (!p.perks.includes(id)) p.perks.push(id); }
  if (ch >= 13) p.insight = Math.max(p.insight, 3);
  return p;
}
