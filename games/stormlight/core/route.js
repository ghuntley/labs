// Reads what an objective describes, so that it is staged the way it reads:
// who stands at the end of a road, how many foes a name means, and the way there.
import { FOES } from './data.js';
import { known } from './looks.js';
import { present } from './stage.js';
import { free, confine, spot } from './layout.js';
import { clamp, dist, yawTo, angDiff } from './util.js';

/** Roughly how long a run of lines takes to say aloud. */
export const speechSec = lines => (lines || []).reduce((s, l) => s + (l?.[1] ? l[1].length / 13 + 0.4 : 0), 0);

const GROUP = /\b(men|women|people|folk|townspeople|crew|squad|(honor|queen's|queen’s|palace|city|royal|kholin|wall|cobalt|night) guard|watch|army|host|crowd|mob|pack|patrol|party|parties|household|cult|team|company|expedition|family|retinue|procession|caravan|parshendi|tukari|wounded|stranded|bridge four|essence|copies|group|companions|parents|line|lines|wedge|platoons?|garrisons?|infantry|cavalry|block|blockade)\b/i;
const PLURAL = /(men|people|[^s'’]s)$/i;

/** Whether a name stands for several foes. */
export function many(name = '') {
  const n = name.replace(/^(the|a|an) /i, '');
  if (/\blone\b/i.test(n) || /^(a|an) /i.test(name)) return false;
  if (/ and |, /.test(n) || GROUP.test(n) || /^(flying |heavenly )?fused\b/i.test(n)) return true;
  if (/\b(death|anger|anticipation|honor|luck|screeching |corrupted )spren\b/i.test(n)) return !/gloryspren/i.test(n);
  const head = n.split(/ (of|in|at|with|from|on|holding|carrying) /i)[0].trim().split(/\s+/).pop() || '';
  return PLURAL.test(head) && !/(ss|us|is|as|os|ys)$/i.test(head) || /^(ones|guards|troops|forces)$/i.test(head);
}

/** The people named in "Relis, Elit and Jakamav". Empty when the name is not a list of individuals. */
export function listed(name = '') {
  if (!/ and /.test(name)) return [];
  const parts = name.split(/, | and /).map(s => s.trim());
  return parts.every(s => /^(King |Queen |Captain |Lady )?[A-Z][\w'’-]+$/.test(s) && !GROUP.test(s)) ? parts : [];
}

/** How many foes a name means: 1, the number listed, or 0 for a crowd. */
export function headcount(kind, name, cast = {}) {
  if (FOES[kind]?.ai === 'giant') return 1;
  const L = listed(name); if (L.length) return L.length;
  if (known(name) || cast[name]) return 1;
  return many(name) ? 0 : 1;
}

const person = (name, cast) => {
  if (!name) return null;
  const n = name.trim();
  if (cast[n]) return { name: n, look: cast[n].look, note: cast[n].note };
  const bare = n.replace(/^(King|Queen|Lady|Captain|Highprince|Brightlord) /, '');
  if (cast[bare]) return { name: bare, look: cast[bare].look, note: cast[bare].note };
  if (known(n) || known(bare)) return { name: known(n) ? n : bare, look: 'commoner_m', note: '' };
  return null;
};

/** People waiting at a destination named after them. */
export function hosts(target = '', cast = {}) {
  const one = person(target, cast); if (one) return [one];
  const L = listed(target).map(n => person(n, cast) || { name: n, look: CHILD.has(n) ? 'child' : 'commoner_m', note: '' });
  if (L.length && L.some(p => person(p.name, cast))) return L.slice(0, 3);
  if (PLACE.test(target)) return [];
  const g = crowdOf(target); return g?.length ? Array.from({ length: 3 }, (_, i) => ({ name: `${target} ${i + 1}`, look: g[i % g.length], note: target, extra: true })) : [];
}

const CHILD = new Set(['Gavinor', 'Oroden']);
const PLACE = /barrack|camp\b|quarters|tent|hall|room|post\b|complex|field|district|table|ship|deck|line\b|station|yard|house|tower|gate|wall|bridge(?! four)/i;
/** What a named crowd looks like, or null. */
export function crowdOf(text = '') {
  const t = text.toLowerCase();
  if (/\b(bridge four|bridgemen|the crew|your crew|crew)\b/.test(t) && !/sail|ship/.test(t)) return ['bridgeman'];
  if (/\bradiants|windrunners\b/.test(t)) return ['radiant'];
  if (/\bsailors\b/.test(t)) return ['thaylen_m', 'commoner_m', 'thaylen_f'];
  if (/\b(warforms)\b/.test(t)) return ['warform'];
  if (/\b(parshmen|singers|listeners)\b/.test(t)) return ['singer_m', 'singer_f'];
  if (/\b(deserters|riders|soldiers|troops|guards|the men|survivors|attendants|rebels|lookouts)\b/.test(t)) return /survivors|attendants|rebels/.test(t) ? ['commoner_m', 'commoner_f', 'soldier'] : ['soldier'];
  if (/\b(captives|townspeople|evacuees|wounded|refugees|expedition|families|landing party|the group|companions|your parents|royal family|the others|stranded|crowd|entourage|procession)\b/.test(t)) return /royal/.test(t) ? ['noble_f', 'noble_m'] : /parents|others|companions/.test(t) ? [] : ['commoner_m', 'commoner_f', 'commoner_m'];
  return null;
}

// What stands at a destination, by the words that name it: [pattern, model outdoors, model indoors].
const LANDMARK = [
  [/campfire|cookfire|bonfire|firelight|fire ?pit|\bfire\b|\bhearth\b/, 'fire', 'brazier'], [/brazier/, 'brazier', 'brazier'],
  [/stew|cauldron/, 'cauldron', 'cauldron'], [/\bmaps?\b/, 'map', 'map'], [/throne|dais/, 'throne', 'throne'], [/pavilion|gazebo/, 'pavilion', 'table'],
  [/\btent/, 'tent', null], [/wagon|cart|caravan|palanquin|sledge/, 'cart', null],
  [/banner|standard|command post|front line|eastern line|western line|battle line/, 'banner', 'banner'],
  [/timber|lumber|woodpile|logs/, 'lumber', 'crates'], [/cellar|casks?|barrels?|wine/, 'barrels', 'barrels'],
  [/\bwell\b|fountain|cistern/, 'well', 'pool'], [/statue|monument|shrine|memorial/, 'statue', 'statue'],
  [/banquet|feast/, 'feast', 'feast'], [/table/, 'table', 'table'], [/desk|study|office|alcove|scriptorium|lectern|writing/, null, 'desk'],
  [/salvage|supplies|storeroom|storehouse|stores\b|larder|warehouse|depot|crates?\b|provisions/, 'crates', 'crates'],
  [/shel(f|ves)|bookcase|archive|stacks/, null, 'shelf'], [/bedroom|\bbed\b/, 'cot', 'bed'], [/\bcots?\b|infirmary|clinic|\bward\b/, 'cot', 'cot'],
  [/bench|seat/, 'bench', 'bench'], [/stall|shop|market|booth|breakaway/, 'stall', 'crates'], [/\bstump\b/, 'stump', null],
  [/labor station|service yard|staging yard/, 'crates', 'crates'], [/spanreed/, 'fabrial', 'fabrial'], [/library/, null, 'shelf'],
  [/nest|place to rest/, 'bedroll', 'bedroll'], [/chair/, 'chair', 'chair'], [/shack|shanties/, 'hut', null],
  [/meeting room|parlor|sitting room|conference/, null, 'table'], [/\bcage\b/, 'cage', 'cage'],
  [/bushes|shrub/, 'bush', 'planter'], [/planter|garden/, 'planter', 'planter'], [/chrysalis|gemheart/, 'chrysalis', null],
  [/fabrial|node\b|device|mechanism|contraption/, 'fabrial', 'fabrial'], [/crystal/, 'crystals', 'crystals'], [/boat|skiff|raft|ferry/, 'skiff', null],
  [/ruin/, 'ruin', 'ruin'], [/practice|training|sparring/, 'dummy', 'weapon'], [/armou?ry|weapon/, 'weapon', 'weapon'],
  [/\bhut\b|shanty|hovel/, 'hut', null], [/^(?!.*\b(edge|gates?) of).*\bcamp\b(?! gates?)|encampment/, 'tent', null],
  [/boulder|rock formation|outcrop|\brock\b/, 'boulder', 'boulder'], [/lamp|lantern/, 'lamp', 'lamp'],
];
export const LANDMARKS = [...new Set(LANDMARK.flatMap(l => l.slice(1)).filter(Boolean))];

/** The model that best stands for a destination, or null when the name is only a direction. */
export function landmark(target = '', out = true, env = '') {
  const t = target.toLowerCase().replace(/’/g, "'");
  for (const [re, o, i] of LANDMARK) if (re.test(t)) {
    const m = out ? o : i;
    if (env === 'ship' && !['bench', 'crates', 'barrels'].includes(m)) return null;
    if (env === 'chasm' && (m === 'hut' || m === 'tent' || m === 'pavilion')) return null;
    return m;
  }
  return null;
}

/** Plain clothes for those who watch or chase but are no soldiers. */
export function plainClothes(name = '', i = 0) {
  const f = i % 2 ? '_f' : '_m';
  if (/ardents/i.test(name)) return 'ardent';
  if (/officials/i.test(name)) return 'azish';
  if (/refugees|revelers/i.test(name)) return 'commoner' + f;
  return null;
}

/** How an escort is walked. */
export function escortKind(b) {
  const o = b.obj.toLowerCase();
  if (/^(follow|tail|go with)\b/.test(o)) return 'follow';
  if (/\b(wagon|sledge|cart|wheel)\b/.test(o)) return 'haul';
  if (/\blitter\b/.test(o)) return 'help';
  if (!b.npc && /boat\b/.test(o)) return 'boat';
  if (!b.npc) return crowdOf(o)?.length || crowdOf(b.target)?.length ? 'lead' : 'carry';
  if (!/\b(water|crate)\b/.test(o) && /\b(carry|drag|help|hobble|pull|get \w+ (up|across)|bring .* in from)\b/.test(o)) return 'help';
  return 'lead';
}

/** How a pursuit plays: run someone down, keep up with them, or reach them where they are. */
export function chaseKind(b, cast = {}) {
  const o = b.obj.toLowerCase(), t = b.target || '';
  if (/^(find|run back for)\b|\bto reach\b|^race (across|back)\b/.test(o)) return 'reach';
  if (/^(follow|tail|keep up|catch up|rally)\b|\bfollow\b/.test(o)) return 'follow';
  if (!b.foe && !person(t, cast) && !crowdOf(t)?.length && !/chicken|bird/i.test(t)) return 'reach';
  if (/banner/i.test(t)) return 'reach';
  return 'pursue';
}

/** Who is chased: [{ name, look, kind, note }]. */
export function quarry(b, cast = {}) {
  const t = b.target || '';
  const one = person(t, cast); if (one) return [one];
  const near = Object.keys(cast).find(n => n.length > 3 && t.toLowerCase().includes(n.toLowerCase()));
  if (near && !b.foe) return [person(near, cast)];
  if (b.npc && !b.foe && /^(keep up|catch up|follow)/i.test(b.obj)) {
    const g = crowdOf(t); return [person(b.npc, cast) || { name: b.npc, look: 'commoner_m' }, ...(g?.length ? [1, 2].map(i => ({ name: `${t} ${i}`, look: g[0], note: t })) : [])];
  }
  const to = /\bto reach ([A-Z]\w+)/.exec(b.obj); if (to && person(to[1], cast)) return [person(to[1], cast)];
  if (/^race across\b/.test(b.obj.toLowerCase())) return [];
  if (b.foe && FOES[b.foe] && !/banner/i.test(t)) return Array.from({ length: many(t) ? 3 : 1 }, () => ({ name: t, kind: b.foe }));
  if (/chicken|bird/i.test(t)) return [{ name: t, look: 'creature', note: t }];
  const g = crowdOf(t); if (g?.length) return [0, 1, 2].map(i => ({ name: /radiants/i.test(t) ? 'Radiant' : `${t} ${i}`, look: g[i % g.length], note: t }));
  if (/voice|song|light|sound/i.test(t)) return [{ name: t, look: 'wisp', note: '' }];
  return [];
}

/** Whether an escape has nothing to flee from but the need to hurry. */
export function hazardFor(b, mood, env) {
  const o = b.obj.toLowerCase();
  if (/^leave\b|^ride for\b|^reach \w+ as\b/.test(o)) return null;
  if (mood === 'everstorm') return 'lightning';
  if (mood === 'highstorm' || /storm/.test(o)) return 'storm';
  if (mood === 'fire') return 'fire';
  if (/\bsea\b|flood|water|beads/.test(o)) return 'flood';
  if (env === 'vision' || env === 'shadesmar' || /thrill|nightmare|light|awakening/.test(o)) return 'voidlight';
  return 'rubble';
}

/** Whether a survival objective is really a dash through danger. */
export const isDash = b => /\b(race|charge|dash|cross|advance|push through|reach|climb|walk east|escape|carry .* out|fight back through|lead the assault|follow)\b/i.test(b.obj);

// ------------------------------------------------------------------ company

const KIN = { Kaladin: { father: 'Lirin', mother: 'Hesina', parents: ['Lirin', 'Hesina'] }, Adolin: { father: 'Dalinar' }, Dalinar: { sons: ['Adolin', 'Renarin'] } };
const SPRITE = new Set(['spren_f', 'spren_m', 'cryptic', 'wisp']);
const BEYOND = new Set(['Odium', 'Stormfather', 'Honor', 'Cultivation', 'Nightwatcher', 'The Sibling', 'Nightblood', 'Sja-anat', 'Syl', 'Pattern', 'Wyndle', 'Timbre', 'Ivory', 'Ulim', 'Rua', 'Chiri-Chiri']);
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** People named straight after one of the given verbs or prepositions. */
function named(o, before, pov, cast) {
  const out = [], re = new RegExp(`\\b(?:${before}) ((?:the )?[A-Z][\\w'’-]+(?: and [A-Z][\\w'’-]+)?|your (?:father|mother|parents|sons))(?!['’]s)`, 'g');
  for (const [, who] of o.matchAll(re)) {
    const kin = /^your /.test(who) ? KIN[pov]?.[who.slice(5)] : who.split(' and ');
    for (const n of [kin || []].flat()) {
      const p = person(n, cast) || person(n.replace(/^the /, 'The '), cast);
      if (p && p.name !== pov && !out.includes(p.name) && (cast[p.name] ? present(p.name, pov, cast[p.name]) : !BEYOND.has(p.name))) out.push(p.name);
    }
  }
  return out;
}

/**
 * Who comes along on a journey and who waits at its end.
 * Returns { with: [names], guide, meet: [names], band: [looks] | null, host: [looks] | null }.
 */
export function company(b, pov, cast = {}) {
  const o = b.obj, t = b.target || '', r = { with: [], guide: null, meet: [], band: null, host: null };
  const says = (L, n) => (L || []).some(l => l[0] === n), told = n => (b.lines || []).some(l => l[1]?.includes(n));
  const follow = /^(follow|tail|go with)\b/i.test(o);
  const led = follow ? named(o, 'Follow|Tail|Go with', pov, cast) : [];
  const beside = named(o, 'with|alongside|beside|close to|^Take|^Lead|^Bring|^Escort|^Pull|^Carry|^Get|^Drag', pov, cast);
  const sought = /detour/.test(o) ? [] : named(o, 'to find|to meet|to see|to intercept|to reach|to join|^Find|^Meet|^Join|^Approach|^Check on|across from|toward|to', pov, cast);
  const add = (L, n) => { if (n && !r.with.includes(n) && !r.meet.includes(n) && r.guide !== n && !(b.foeName || '').includes(n)) L.push(n); };
  const n = b.npc, c = cast[n];
  const foe = n && (b.foeName || '').includes(n);
  if (led[0]) r.guide = led[0];
  else if (follow && n && !foe) r.guide = n;
  else if (follow && b.type === 'explore') {
    const w = /^Follow (?:the )?([\w-]+)/i.exec(o)?.[1]?.toLowerCase();
    r.guide = (w && Object.keys(cast).find(k => k.toLowerCase().endsWith(w) && present(k, pov, cast[k]))) || null;
  }
  for (const x of beside) add(r.with, x);
  for (const x of sought) if (cast[x] || t.includes(x) || (b.after || []).some(l => l[0] === x || l[1]?.includes(x))) add(r.meet, x);
  if (n && !foe && n !== r.guide && !r.with.includes(n) && !r.meet.includes(n) && n !== pov) {
    const sprite = SPRITE.has(c?.look), there = t === n || new RegExp(`^${esc(n)}['’]s`).test(t);
    const alone = /\balone\b/i.test(o), left = new RegExp(`(back on|away from) ${esc(n)}`).test(o);
    const quiet = !says(b.lines, n) && !told(n);
    if (b.type === 'escort' || b.type === 'escape') add(r.with, n);
    else if (left || (c && !sprite && c.look !== 'creature' && !present(n, pov, c))) { /* stays behind */ }
    else if (b.type === 'explore') add(!sprite && (there || alone || r.guide || (quiet && (says(b.after, n) || /^(watch|take stock)/i.test(o)))) ? r.meet : r.with, n);
    else if (there) add(r.meet, n);
    else if (present(n, pov, c) && n !== 'Odium' && (sprite || !quiet || /\b(with|carry|behind)\b/i.test(o) || b.type === 'chase' || b.type === 'stealth')) add(r.with, n);
  }
  if (!r.guide && follow && !r.with.length) {
    const g = /sound|voice/.test(o) ? null : crowdOf(o.split(/ (across|through|into|to|down|out) /)[0]);
    if (g?.length) r.band = g;
  } else if (!/away from|past the|unseen by/i.test(o)) {
    const m = /(?:^Lead|^Collect|^Bring|^Show|^Get|\bwith) ((?:the |your )?[\w'’ -]+?)(?= (?:to|toward|through|across|into|deeper|out|down|and head|the hunting)\b|$)/.exec(o);
    const g = m && crowdOf(m[1]); if (g?.length) r.band = g;
  }
  const h = /\b(?:meet|Approach|Join) (the [\w'’ -]+?)(?= (?:on|at|in|across)\b|$)/.exec(o), hg = h && crowdOf(h[1]);
  if (hg?.length) r.host = hg;
  return r;
}

/** The place an objective heads for, when it names no target. */
export function heading(o = '') {
  const m = /\b(?:to meet|to|toward|into|onto) ((?:the |a |your )?[^,]+?)$/.exec(o.replace(/\b(?:go )?with \w+(?: and [\w ]+?(?= (?:to|toward)\b))?/i, '').split(/ (?:before|after|while|past|for) /)[0].trim());
  return m && !/^(see|face|watch|witness|find|check)\b/.test(m[1]) ? m[1].replace(/^./, s => s.toUpperCase()) : '';
}

/** How a lesson is practised. */
export function drill(b, cast = {}) {
  const o = b.obj.toLowerCase(), c = cast[b.npc];
  if (/stormlight|the light|lashing|connections|grow a way|chasm wall|lantern|spanreeds/.test(o)) return 'hold';
  if (/kata|forms|formations|organize|muster|prepare|basics/.test(o)) return 'seq';
  if (/\b(stances?|stand|spear practice|swordplay|train .*crew|spar)\b/.test(o) && (!c || !SPRITE.has(c.look))) return 'spar';
  return 'timing';
}

/** What a pocket of relief is called while weathering danger. */
export function relief(b) {
  const o = b.obj.toLowerCase();
  if (/draw .*fire|dance/.test(o)) return 'Draw their fire';
  if (/runaway cart/.test(o)) return 'Catch the cart';
  if (b.hazard === 'voidlight' || /odium/.test(o)) return 'Steady yourself';
  if (/hold back|shield|guard|stand (fast|firm)|face the|fight/.test(o)) return 'Hold firm';
  if (/afloat|surface|flood/.test(o)) return 'Catch your breath';
  if (/\bfall\b|collapse|witness/.test(o)) return 'Find footing';
  return 'Shelter';
}

// ------------------------------------------------------------------ ground

const COVER = { boulder: 0.85, boulder2: 0.8, chrysalis: 0.9, tent: 0.85, pavilion: 0.5, crates: 0.9, cart: 0.6, lumber: 0.6, ruinwall: 0.8, ruin: 0.8, house: 0.9, pillar: 1, column: 1, shelf: 1, statue: 0.8, stall: 0.7, stalagmite: 0.8, obelisk: 0.9, crystals: 0.8, cage: 0.6, planter: 0.8, hearth: 0.8, bar: 0.7, barrels: 0.8, mast: 1 };

/** How far a ray from (x, z) along (dx, dz) runs before cover stops it. */
export function sightLine(L, x, z, dx, dz, max) {
  let t = max;
  for (const o of L.solids) {
    const k = COVER[o.model]; if (!k) continue;
    const r = o.r * k, ox = o.x - x, oz = o.z - z, along = ox * dx + oz * dz; if (along < 0 || along > t + r) continue;
    const off2 = ox * ox + oz * oz - along * along; if (off2 >= r * r) continue;
    t = Math.min(t, Math.max(0, along - Math.sqrt(r * r - off2)));
  }
  return t;
}
export const canSee = (L, a, b) => { const d = dist(a, b); return d < 0.01 || sightLine(L, a.x, a.z, (b.x - a.x) / d, (b.z - a.z) / d, d) >= d; };

/**
 * A way of about `len` metres from `from`. Short ways run straight; long ones
 * sweep round the edge of the ground, turning gently and never doubling back.
 * Returns the points to pass, the last being the destination.
 */
export function route(L, R, from, len, { leg = 30, max = 3 } = {}) {
  const room = area(L), span = Math.max(L.hx, L.hz) * 1.3;
  if (L.def.corridor) {
    // down the passage, weaving a little
    const dir = from.z > 0 ? -1 : 1, run = Math.min(len, Math.abs(dir * L.hz * 0.85 - from.z)), n = run < 40 ? 1 : clamp(Math.round(run / 24), 2, max), pts = [];
    for (let k = 1; k <= n; k++) pts.push(clearOf(L, R, { x: (k % 2 ? 1 : -1) * L.hx * R.range(0.2, 0.6), z: from.z + (dir * run * k) / n }, 0, 2.5));
    return pts;
  }
  if (room < 500 || len < leg * 1.6) return [spot(L, R, from, Math.min(len, span))];
  const n = clamp(Math.round(len / leg), 2, max), each = Math.min(len / n, span);
  const ring = (a, k) => { const c = Math.cos(a), s = Math.sin(a), e = L.round ? 1 : 1 / Math.max(Math.abs(c), Math.abs(s)); return { x: c * e * L.hx * k, z: s * e * L.hz * k }; };
  const off = Math.hypot(from.x / L.hx, from.z / L.hz), first = R() < 0.5 ? 1 : -1;
  let best = null, bs = -1e9;
  for (let i = 0; i < 8; i++) {
    const side = i % 2 ? -first : first, lim = 1.7 - Math.floor(i / 2) * 0.2, pts = [];
    let a = off > 0.3 ? Math.atan2(from.z / L.hz, from.x / L.hx) : R.range(0, 6.28), cur = from, swept = 0, turn = 0, head = null;
    for (let k = 0; k < n && swept < 4.4; k++) {
      const rad = R.range(0.6, 0.8); let q = cur, step = 0;
      while (dist(cur, q) < each && step < lim) { step += 0.08; q = ring(a + side * step, rad); }
      a += side * step; swept += step; const nx = clearOf(L, R, q, 0, 2.5), y = yawTo(cur, nx);
      if (head !== null) turn = Math.max(turn, Math.abs(angDiff(head, y)));
      head = y; cur = nx; pts.push(cur);
    }
    const score = Math.min(lengthOf(from, pts), len) - Math.max(0, turn - 1.8) * 60;
    if (score > bs) { bs = score; best = pts; }
    if (turn < 1.9 && lengthOf(from, pts) > len * 0.8) break;
  }
  return best;
}
export const lengthOf = (from, pts) => { let s = 0, c = from; for (const p of pts) { s += dist(c, p); c = p; } return s; };

/** A point `d` metres along a route. */
export function along(from, pts, d) {
  let c = from;
  for (const p of pts) { const l = dist(c, p); if (d <= l) { const k = d / (l || 1); return { x: c.x + (p.x - c.x) * k, z: c.z + (p.z - c.z) * k, yaw: yawTo(c, p) }; } d -= l; c = p; }
  return { x: c.x, z: c.z, yaw: 0 };
}

/** A free point near `c`, kept `gap` metres from everything in `avoid`. */
export function clearOf(L, R, c, rmin, rmax, avoid = [], gap = 6) {
  let best = null, bs = -1;
  for (let i = 0; i < 30; i++) {
    const a = R.range(0, 6.283), d = R.range(rmin, rmax), q = { x: c.x + Math.cos(a) * d, z: c.z + Math.sin(a) * d };
    if (!free(L, q.x, q.z, 1)) continue;
    const g = Math.min(1e9, ...avoid.map(o => dist(o, q)));
    if (g >= gap) return q;
    if (g > bs) { bs = g; best = q; }
  }
  return best || confine(L, { x: c.x, z: c.z }, 1);
}
export const area = L => L.hx * L.hz * (L.round ? Math.PI : 4);
