// Campaign state and the story interpreter. No rendering here, so the whole adventure runs in tests.
import { T, DIFFICULTY, FEEL } from './tuning.js';
import { SKILLS, CLASSES, ANCESTRY, COMPANIONS, PARTY, TRAITS, GIFTS, PAIRS, GUIDES, CHARMS, ITEMS, GODS, XP, MAX_LEVEL, KIT_LEVEL, LEADS } from './data.js';
import { SITES, CHAPTERS } from '../story/index.js';
import { rng, clamp } from './util.js';

export const ABILS = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
export const PORT = { x: 52, y: 24 };
export const CITY = ['harbor', 'market', 'temple', 'oldcity'];
export const WILD = Object.keys(SITES).filter(k => SITES[k].x !== undefined);
export const SHRINES = Object.keys(SITES).filter(k => SITES[k].god);
export const TOMB = ['tomb1', 'level1', 'level2', 'level3', 'level4', 'level5', 'level6', 'nursery'];
export const sitePos = id => (SITES[id]?.x !== undefined ? SITES[id] : SITES[id]?.ch === 'port' || id === 'epilogue' ? PORT : SITES.omu);
export const inCity = id => CITY.includes(id);
export const underground = id => id === 'fane' || (TOMB.includes(id) && id !== 'tomb1');

export const defaultHero = () => ({ name: 'Rowan', gender: 'nonbinary', pr: 'they/them', race: 'human', cls: 'fighter', look: { f: 'fb', skin: 2, hair: 'locs', hc: 0, dye: 0, shape: 'fine', beard: '', extra: '' } });

export function newGame(hero = defaultHero(), seed = 1) {
  const S = {
    v: 1, seed, rolls: 0, hero: JSON.parse(JSON.stringify(hero)), site: 'manor', from: 'harbor',
    day: 1, gold: T.startGold, sup: T.startSup, pot: T.startPot, xp: 0, lvl: 1, clues: 0, eyes: 0, key: 0,
    flags: {}, done: {}, known: {}, seen: {}, items: [], charms: [], gods: [], cubes: [], allies: [], gifts: { tej: 1 },
    guide: '', romance: '', pair: '', active: ['tamsin', 'bram', 'ione'],
    bond: {}, love: {}, stage: {}, friend: {}, hp: {}, traits: {}, sick: 0, campDay: 0, pairs: [], met: [],
    stats: { fights: 0, kills: 0, checks: 0, passed: 0, losses: 0, spots: 0, trials: 0, miles: 0 },
    log: [],
  };
  for (const c of PARTY) { S.bond[c] = 10; S.love[c] = 0; S.stage[c] = 0; }
  for (const k of WILD) if (SITES[k].known) S.known[k] = 1;
  for (const k of ['righteous', 'vorn', 'castigliar', 'mbala']) S.known[k] = 1;
  return S;
}

export function roll(S) { S.rolls = (S.rolls + 1) % 1e9; return rng((S.seed * 7919 + S.rolls * 104729) >>> 0); }
const d20 = r => 1 + Math.floor(r() * 20);

// ------------------------------------------------------------------ boons
export function boons(S) {
  const b = { hp: 0, dmg: 0, ac: 0, mv: 0, check: 0, gold: 0, fast: 0, forage: 0, calm: 0, lost: 0, regen: 0, safe: 0, sk: {}, abil: [] };
  const add = o => {
    if (!o) return;
    for (const k of ['hp', 'dmg', 'ac', 'mv', 'check', 'gold', 'fast', 'forage', 'calm', 'lost', 'regen', 'safe']) b[k] += o[k] || 0;
    for (const k in o.sk || {}) b.sk[k] = (b.sk[k] || 0) + o.sk[k];
    if (o.abil) b.abil.push(o.abil);
  };
  S.items.forEach(i => add(ITEMS[i])); S.charms.forEach(i => add(CHARMS[i])); S.gods.forEach(i => add(GODS[i])); add(GUIDES[S.guide]);
  if (S.bond.tamsin >= T.bondAssistAt) b.ac += 1;
  if (S.bond.dengo >= T.bondAssistAt) b.lost -= 0.12;
  if (S.bond.sable >= T.bondAssistAt) b.gold += 0.2;
  if (S.bond.ione >= T.bondAssistAt) add({ sk: { arc: 2, inv: 2 } });
  if (S.flags.wings) b.fast += 2;
  if (S.flags.volobook) b.dmg += 0.03;
  if (S.flags.summerwise) b.check += 1;
  if (S.flags.decree) add({ sk: { inv: 2, arc: 1 } });
  if (S.flags.hero) add({ sk: { prs: 1 } });
  b.ac = Math.min(b.ac, 3); b.mv = Math.min(b.mv, 2); b.check = Math.min(b.check, 4); b.hp = Math.min(b.hp, 0.6); b.dmg = Math.min(b.dmg, 0.8);
  return b;
}

export const member = (S, id) => (id === 'hero' ? { id, name: S.hero.name, cls: S.hero.cls, race: S.hero.race, pr: S.hero.pr } : { id, ...COMPANIONS[id] });
export const fighters = S => ['hero', ...S.active];
export const prof = lvl => 2 + Math.floor((lvl - 1) / 4);

export function maxHp(S, id, B = boons(S)) {
  const m = member(S, id), c = CLASSES[m.cls], a = ANCESTRY[m.race];
  return Math.round((22 + 9 * (S.lvl - 1)) * c.hp * (1 + B.hp + (a.hp || 0)));
}
export const hpOf = (S, id) => Math.max(0, Math.round(maxHp(S, id) * (S.hp[id] ?? 1)));
export function kitOf(S, id, B = boons(S)) {
  const m = member(S, id), kit = CLASSES[m.cls].kit.filter((_, i) => S.lvl >= KIT_LEVEL[i]);
  if (id === 'hero') { kit.push(...B.abil); if (S.gods.length >= 2 || (S.gods.length && S.lvl >= 10)) kit.push('wrath'); }
  else if (S.bond[id] >= T.bondDevotedAt || S.romance === id) kit.push('rally');
  return kit;
}

// ------------------------------------------------------------------ checks
export function skillOf(S, id, sk) {
  const m = member(S, id), c = CLASSES[m.cls], a = ANCESTRY[m.race];
  return c.mods[ABILS.indexOf(SKILLS[sk][1])] + (c.skills.includes(sk) ? prof(S.lvl) : 0) + (a.check || 0) + (a.sk?.[sk] || 0);
}
// The best hand in the company takes each check.
export function checkInfo(S, [sk, dc], diff = 'normal') {
  let who = 'hero', best = -99;
  for (const id of ['hero', ...PARTY]) { const v = skillOf(S, id, sk); if (v > best) { best = v; who = id; } }
  const B = boons(S), mod = best + B.check + (B.sk[sk] || 0) + (DIFFICULTY[diff]?.check || 0) - (S.sick ? 1 : 0);
  const need = clamp(dc - mod, 2, 20);
  return { sk, name: SKILLS[sk][0], dc, mod, who, odds: (21 - need) / 20 };
}
export function doCheck(S, ck, diff) {
  const info = checkInfo(S, ck, diff), r = roll(S);
  let die = d20(r);
  if (die === 1 && ANCESTRY[member(S, info.who).race].luck) die = d20(r);
  // a run of bad luck earns a kinder die
  if (FEEL.pity && (S.unlucky || 0) >= 2) die = Math.max(die, d20(r));
  const ok = die === 20 || (die !== 1 && die + info.mod >= info.dc);
  S.unlucky = ok ? 0 : (S.unlucky || 0) + 1;
  S.stats.checks++; if (ok) S.stats.passed++;
  return { ...info, die, total: die + info.mod, ok };
}

// ------------------------------------------------------------------ conditions
export const canLove = (S, c) => !COMPANIONS[c].loves || COMPANIONS[c].loves.includes(S.hero.gender);
export function test(S, cond, site = S.site) {
  if (!cond) return true;
  return cond.split('|').some(any => any.split('&').every(t => {
    t = t.trim();
    if (t[0] === '!') return !test(S, t.slice(1), site);
    let m;
    if ((m = t.match(/^([\w.]+)>=(\d+)$/))) {
      const k = m[1], n = +m[2];
      const v = k === 'cubes' ? S.cubes.length : k === 'gods' ? S.gods.length : k.startsWith('love.') ? S.love[k.slice(5)] : S[k];
      return (v || 0) >= n;
    }
    if ((m = t.match(/^(\w+)=(\w+)$/))) return (S[m[1]] || 'none') === m[2];
    if ((m = t.match(/^done:(\w+\.\w+)$/))) return !!S.done[m[1]];
    if ((m = t.match(/^(\w+):(\w+)$/))) {
      const [, k, v] = m;
      return k === 'done' ? !!S.done[site + '.' + v] : k === 'seen' ? !!S.seen[v] : k === 'has' ? S.items.includes(v) : k === 'god' ? S.gods.includes(v) : false;
    }
    if (t === 'guide') return !!S.guide;
    if (t === 'romance') return !!S.romance;
    if (t === 'late') return (S.curedDay || S.day) > T.curseDays;
    return !!S.flags[t];
  }));
}

// ------------------------------------------------------------------ effects
export function gainXp(S, n, out = []) {
  S.xp = Math.min(99999, S.xp + Math.round(n));
  while (S.lvl < MAX_LEVEL && S.xp >= XP[S.lvl + 1]) { S.lvl++; S.hp = {}; out.push({ k: 'level', t: `Level ${S.lvl}`, n: S.lvl }); }
  return out;
}
export function setLevel(S, lvl) { if (lvl > S.lvl) { S.lvl = Math.min(MAX_LEVEL, lvl); S.xp = Math.max(S.xp, XP[S.lvl]); } }
export function addBond(S, c, n) { S.bond[c] = clamp((S.bond[c] || 0) + n, 0, 100); }
export function hurtAll(S, n) {
  // story harm is measured against a first-level hero and never kills
  const f = n / 40;
  for (const id of ['hero', ...PARTY]) S.hp[id] = Math.max(0.15, (S.hp[id] ?? 1) - f);
}
export function healAll(S, f = 1) { for (const id in S.hp) { S.hp[id] = Math.min(1, S.hp[id] + f); if (S.hp[id] >= 1) delete S.hp[id]; } }
export function reveal(S, id, out = []) {
  if (id === 'random') {
    const here = sitePos(S.site), left = WILD.filter(k => !S.known[k] && k !== 'omu').sort((a, b) => Math.hypot(SITES[a].x - here.x, SITES[a].y - here.y) - Math.hypot(SITES[b].x - here.x, SITES[b].y - here.y));
    id = left[0] || 'omu';
  }
  if (S.known[id] || !SITES[id]) return;
  S.known[id] = 1; out.push({ k: 'map', t: `Mapped: ${SITES[id].t}`, id });
}
const push = (list, v) => { if (!list.includes(v)) { list.push(v); return true; } return false; };

export function apply(S, fx, out = []) {
  for (const t of (fx || '').split(/\s+/).filter(Boolean)) {
    let m;
    if (t[0] === '+') { S.flags[t.slice(1)] = 1; if (t === '+cured') S.curedDay = S.day; }
    else if (t[0] === '-') delete S.flags[t.slice(1)];
    else if ((m = t.match(/^(bond|love):(\w+)([+-]\d+)$/))) {
      const [, k, c, n] = m;
      if (k === 'love') S.love[c] = clamp(S.love[c] + +n, 0, 100);
      else { addBond(S, c, +n); out.push({ k: +n > 0 ? 'bond' : 'rift', t: `${COMPANIONS[c].name} ${+n > 0 ? 'approves' : 'disapproves'}`, who: c }); }
    } else if ((m = t.match(/^(\w+)([+-]\d+)$/))) {
      const k = m[1], n = +m[2];
      if (k === 'xp') { gainXp(S, n, out); out.push({ k: 'xp', t: `+${n} XP` }); }
      else if (k === 'gold') { const g = n > 0 ? Math.round(n * (1 + boons(S).gold)) : n; S.gold = clamp(S.gold + g, 0, 999999); out.push({ k: 'gold', t: `${g > 0 ? '+' : ''}${g} gold` }); }
      else if (k === 'hp') { hurtAll(S, -n); out.push({ k: 'hurt', t: `The party is hurt (−${-n})` }); }
      else if (k === 'bondall') { PARTY.forEach(c => addBond(S, c, n)); out.push({ k: n > 0 ? 'bond' : 'rift', t: n > 0 ? 'The company grows closer' : 'The company is displeased' }); }
      else if (k === 'day') { S.day = clamp(S.day + n, 1, 999); out.push({ k: 'day', t: n > 0 ? `${n} day${n > 1 ? 's' : ''} pass${n > 1 ? '' : 'es'}` : 'A day saved' }); }
      else {
        S[k] = clamp((S[k] || 0) + n, 0, 999);
        const name = { sup: 'supplies', pot: Math.abs(n) > 1 ? 'potions' : 'potion', eyes: Math.abs(n) > 1 ? 'crystal eyes' : 'crystal eye', key: 'skeleton key' }[k] || k;
        out.push({ k: 'item', t: `${n > 0 ? '+' : ''}${n} ${name}` });
      }
    } else if ((m = t.match(/^(\w+):(\w+)$/))) {
      const [, k, v] = m;
      if (k === 'item' && push(S.items, v)) out.push({ k: 'item', t: `Found: ${ITEMS[v].name}`, d: ITEMS[v].d });
      else if (k === 'charm') { const c = v === 'random' ? roll(S).pick(['vigor', 'heroism', 'path', 'insight', 'restore']) : v; if (push(S.charms, c)) out.push({ k: 'charm', t: `Blessing: ${CHARMS[c].name}`, d: CHARMS[c].d }); }
      else if (k === 'god' && push(S.gods, v)) out.push({ k: 'charm', t: `${GODS[v].name} joins your spirit`, d: GODS[v].d });
      else if (k === 'cube' && push(S.cubes, v)) out.push({ k: 'cube', t: `Puzzle cube ${S.cubes.length} of 9`, id: v });
      else if (k === 'ally' && push(S.allies, v)) out.push({ k: 'bond', t: `${{ artus: 'Artus Cimber', vorn: 'Vorn', orvex: 'Orvex', lukanu: 'Lukanu' }[v]} will fight beside you` });
      else if (k === 'reveal') reveal(S, v, out);
      else if (k === 'guide') { S.guide = v === 'none' ? '' : v; if (S.guide) out.push({ k: 'bond', t: `Guide: ${GUIDES[v].name}`, d: GUIDES[v].d }); }
      else if (k === 'gift') { S.gifts[v] = (S.gifts[v] || 0) + 1; out.push({ k: 'item', t: `Gift: ${GIFTS[v][0]}` }); }
      else if (k === 'romance') { S.romance = v; S.flags[v + '3'] = 1; S.stage[v] = 3; out.push({ k: 'love', t: `You and ${COMPANIONS[v].name} are together`, who: v }); }
      else if (k === 'friend') { S.friend[v] = 1; S.flags[v + '3'] = 1; S.stage[v] = 3; }
    } else if (TRAITS[t]) {
      S.traits[t] = (S.traits[t] || 0) + 1;
      for (const c of PARTY) {
        if (COMPANIONS[c].likes.includes(t)) { if (COMPANIONS[c].likes[0] === t || S.traits[t] % 2) addBond(S, c, 1); }
        else if (COMPANIONS[c].hates.includes(t)) { addBond(S, c, -2); if (t === 'cruel' || !out.some(o => o.k === 'rift')) out.push({ k: 'rift', t: `${COMPANIONS[c].name} disapproves`, who: c }); }
      }
    } else if (t === 'heal') { S.hp = {}; S.sick = 0; out.push({ k: 'heal', t: 'The party is restored' }); }
    else if (t === 'sick') { S.sick = 3; out.push({ k: 'hurt', t: 'Fever: −1 to checks for three days' }); }
    else if (t === 'clue') { S.clues++; out.push({ k: 'map', t: 'A clue to the Soulmonger' }); if (S.clues >= T.cluesForOmu) reveal(S, 'omu', out); }
  }
  return out;
}

// ------------------------------------------------------------------ spots
const has = (body, f) => (body || []).some(n => f(n) || has(n.ok, f) || has(n.no, f) || (n.c || []).some(c => f(c) || has(c.ok, f) || has(c.no, f)));
export const isExit = sp => sp.look === 'exit';
export const repeats = sp => !!sp.again || isExit(sp);
export function spotsAt(S, site) {
  return site.spots.filter(sp => sp.id !== 'enter' && !sp.hidden && (repeats(sp) || !S.done[site.id + '.' + sp.id]) && test(S, sp.if, site.id));
}
export const spotDone = (S, site, id) => !!S.done[site + '.' + id];
export function siteCleared(S, site) {
  const main = site.spots.filter(sp => sp.main && !sp.again);
  return main.length > 0 && main.every(sp => S.done[site.id + '.' + sp.id] || (sp.if && !test(S, sp.if, site.id) && /has:|romance/.test(sp.if)));
}

// Runs one conversation. `step()` advances to the next thing the player sees.
export class Talk {
  constructor(S, site, spot, o = {}) {
    this.S = S; this.site = site; this.spot = spot; this.o = o; this.out = []; this.stack = [{ body: spot.body, i: 0 }];
    this.now = null; this.result = null; this.heard = []; this.picked = [];
  }
  fx(s) { apply(this.S, s, this.out); }
  finish(keep, go) {
    const S = this.S, sp = this.spot;
    if (!keep && !repeats(sp) && !this.o.loose) { if (!S.done[this.site.id + '.' + sp.id] && sp.id !== 'enter') S.stats.spots++; S.done[this.site.id + '.' + sp.id] = 1; }
    this.result = { keep: !!keep, go: go || null };
    return (this.now = { k: 'end', ...this.result });
  }
  step() {
    const S = this.S;
    if (this.result) return this.now;
    for (;;) {
      const f = this.stack[this.stack.length - 1];
      if (!f) return this.finish(this.o.keep);
      if (f.i >= f.body.length) { this.stack.pop(); continue; }
      const n = f.body[f.i++];
      if (n.w) { this.heard.push(n); return (this.now = { k: 'line', line: n }); }
      if (n.fx) { this.fx(n.fx); continue; }
      if (n.if) { const b = test(S, n.if, this.site.id) ? n.ok : n.no; if (b) this.stack.push({ body: b, i: 0 }); continue; }
      if (n.c) {
        const opts = n.c.map((c, i) => ({ c, i })).filter(({ c }) => test(S, c.if, this.site.id) && !(c.heart && this.heartClosed()));
        if (!opts.length) continue;
        for (const o of opts) { o.poor = !!o.c.cost && S.gold < o.c.cost; if (o.c.ck) o.check = checkInfo(S, o.c.ck, this.o.diff); }
        if (opts.every(o => o.poor)) return this.finish(true);
        return (this.now = { k: 'choice', opts });
      }
      if (n.fight) return (this.now = { k: 'fight', foes: n.fight.split(' ') });
      if (n.play) return (this.now = { k: 'play', id: n.play, no: n.no });
      if (n.ui) return (this.now = { k: 'ui', id: n.ui });
      if (n.vfx) return (this.now = { k: 'vfx', id: n.vfx });
      if (n.go) return this.finish(false, n.go);
      if (n.end) return this.finish(n.end === 1);
      if (n.jump) { const sp = this.site.spots.find(s => s.id === n.jump); this.stack = [{ body: sp.body, i: 0 }]; this.jumped = n.jump; continue; }
    }
  }
  heartClosed() {
    const c = this.spot.look, S = this.S;
    if (!COMPANIONS[c]) return false;
    return !canLove(S, c) || !!S.friend[c] || (!!S.romance && S.romance !== c) || (S.pair && PAIRS[S.pair].includes(c));
  }
  ahead(n = 2) { const f = this.stack[this.stack.length - 1]; return f ? f.body.slice(f.i, f.i + 6).filter(b => b.w).slice(0, n) : []; }
  choose(i) {
    if (this.now?.k !== 'choice') return null;
    const o = this.now.opts.find(q => q.i === i);
    if (!o || o.poor) return null;
    const c = o.c, S = this.S; this.picked.push(c);
    if (c.cost) { S.gold -= c.cost; this.out.push({ k: 'gold', t: `−${c.cost} gold` }); }
    let res = null, body = c.ok;
    if (c.ck) { res = doCheck(S, c.ck, this.o.diff); if (!res.ok) body = c.no; }
    if (!res || res.ok) {
      const key = `${this.site.id}.${this.spot.id}.${i}`;
      // asking a guide for news leaves the offer open, and pays only once
      if (this.inquiry(c)) { if (!S.done[key]) { S.done[key] = 1; this.fx(c.fx); } this.o = { ...this.o, keep: true }; }
      else this.fx(c.fx);
    }
    if (c.leave) { this.finish(true); return { leave: true }; }
    this.stack.push({ body: body || [], i: 0 }); this.now = null;
    return res || {};
  }
  inquiry(c) {
    const hires = q => /guide:/.test(q.fx || '');
    return !c.leave && !c.ck && !hires(c) && this.now.opts.some(q => hires(q.c)) && !has(c.ok, hires);
  }
  // Resume after a fight, challenge or menu.
  resolve(ok = true) {
    const n = this.now; this.now = null;
    if (n?.k === 'play' && !ok && n.no) this.stack.push({ body: n.no, i: 0 });
    if (n?.k === 'play' && ok) this.S.stats.trials++;
  }
}

// ------------------------------------------------------------------ the road
export function legDays(S, to) {
  const a = sitePos(S.site), b = sitePos(to), B = boons(S);
  const d = Math.hypot(a.x - b.x, (a.y - b.y) * 1.3);
  return clamp(Math.round(d / T.mapUnitsPerDay) - B.fast, 1, T.maxLegDays);
}
export function passDays(S, n, out = []) {
  const B = boons(S);
  for (let i = 0; i < n; i++) {
    S.day = Math.min(999, S.day + 1); S.stats.miles += 10;
    S.sup = clamp(S.sup - 1 + Math.min(1, B.forage) + (B.forage > 1 && i % 2 ? 1 : 0), 0, 999);
    if (S.sick) S.sick--;
    if (S.sup <= 0) hurtAll(S, 4); else healAll(S, 0.2 + B.regen);
  }
  if (S.sup <= 0) out.push({ k: 'hurt', t: 'Out of supplies. The party weakens.' });
  return out;
}
const REGION = id => { const p = sitePos(id); return p.y > 56 && p.x < 62 ? 'south' : p.y > 42 ? 'mid' : 'north'; };
const ENC = {
  north: ['e_zombies', 'e_raptors', 'e_cache', 'e_chwinga', 'e_goblins', 'e_statue', 'e_fist', 'e_plants', 'e_flies', 'e_waterfall', 'e_explorers', 'e_frost', 'e_croc', 'e_mist'],
  mid: ['e_ghouls', 'e_rex', 'e_faerie', 'e_grung', 'e_spider', 'e_storm', 'e_tribe', 'e_red', 'e_cache', 'e_waterfall', 'e_croc', 'e_plants', 'e_mist'],
  south: ['e_zrex', 'e_embers', 'e_snake', 'e_red', 'e_tribe', 'e_storm', 'e_chwinga', 'e_statue', 'e_spider', 'e_ghouls'],
};
// Plans a journey: days spent, whether the way was lost, and what waits on it.
export function travel(S, to) {
  const r = roll(S), B = boons(S), out = [];
  let days = legDays(S, to), lost = false, enc = null;
  const first = !S.stats.miles;
  if (!first && !B.safe && !S.seen[to] && !inCity(to) && r() < T.lostChance + B.lost - (S.guide ? 0.1 : 0)) { lost = true; days++; }
  passDays(S, days, out);
  if (first || r() < T.encounterChance + days * 0.05 - B.calm) {
    const pool = ENC[REGION(inCity(to) ? S.site : to)].filter(e => !(e === 'e_rex' && S.lvl < 3) && !(e === 'e_frost' && S.flags.artus));
    const fresh = pool.filter(e => !S.met.includes(e));
    enc = first ? 'e_chwinga' : r.pick(fresh.length ? fresh : pool);
    push(S.met, enc);
  }
  // passing near a place puts it on the map
  const p = sitePos(to);
  for (const k of WILD) if (k !== 'omu' && Math.hypot(SITES[k].x - p.x, SITES[k].y - p.y) < 7) reveal(S, k, out);
  if (!S.known.omu && (S.lvl >= 5 || S.day > 40)) reveal(S, 'omu', out);
  if (SITES[to]?.x !== undefined) S.known[to] = 1;
  return { days, lost, enc, out };
}
export function forage(S) {
  const r = roll(S), n = T.forageSup + r.int(0, 2) + (S.guide === 'qawasha' ? 2 : 0);
  S.day++; S.sup = clamp(S.sup + n - 1, 0, 999); healAll(S, 0.15);
  return n;
}

// ------------------------------------------------------------------ camp
export function rest(S) {
  const out = [];
  S.day = Math.min(999, S.day + 1);
  if (S.sup > 0 || inCity(S.site)) { if (!inCity(S.site)) S.sup--; S.hp = {}; if (S.sick) S.sick = Math.max(0, S.sick - 1); }
  else { healAll(S, 0.5); out.push({ k: 'hurt', t: 'A hungry night. Only half your strength returns.' }); }
  S.campDay++; S.camp = { left: T.campActions, did: [] };
  return out;
}
const STAGE = [[0, 0], [16, 2], [24, 4]];
// Which conversation a companion has ready tonight.
export function talkFor(S, c) {
  const st = S.stage[c];
  if (S.romance === c) return st < 4 ? c + '4' : null;
  if (st >= 3) return null;
  const [need, nights] = STAGE[st];
  return S.bond[c] >= need && (S.campDay >= nights || S.lvl >= 3 + st * 3) ? c + (st + 1) : null;
}
export function talked(S, c, id) {
  const n = +id.slice(c.length);
  if (n >= 1 && n <= 4) S.stage[c] = Math.max(S.stage[c], n);
}
export function campAct(S, c, act, gift) {
  const C = COMPANIONS[c];
  if (!S.camp || S.camp.left <= 0 || S.camp.did.includes(c)) return null;
  let id = `${c}_${act}`, gain = act === C.fav ? 5 : 3;
  if (act === 'gift') {
    if (!S.gifts[gift]) return null;
    if (!--S.gifts[gift]) delete S.gifts[gift];
    const liked = C.gifts.includes(gift); id = `${c}_${liked ? 'gift' : 'gift2'}`; gain = liked ? 7 : 2;
  }
  if (act === 'train') gainXp(S, 10 + S.lvl * 5);
  if (act === 'meal') healAll(S, 0.3);
  S.camp.left--; S.camp.did.push(c); addBond(S, c, gain);
  return { id, gain };
}
// A moment between two companions, now and then.
export function pairScene(S) {
  if (S.campDay < 2) return null;
  const free = c => S.romance !== c && S.love[c] < 10;
  const order = S.campDay >= 5 ? ['ti', 'db', 'td', 'sb', 'is', 'sd'] : ['td', 'sb', 'is', 'sd'];
  for (const k of order) {
    if (S.pairs.includes(k)) continue;
    if (k === 'ti' || k === 'db') { if (S.pair || !PAIRS[k].every(free)) continue; S.pair = k; }
    S.pairs.push(k); return 'pair_' + k;
  }
  return null;
}
export const bondName = (S, c) => (S.romance === c ? 'Beloved' : S.bond[c] >= T.bondDevotedAt ? 'Devoted' : S.bond[c] >= T.bondAssistAt ? 'Trusted' : S.bond[c] >= 15 ? 'Friendly' : S.bond[c] >= 6 ? 'Acquainted' : 'Wary');

// ------------------------------------------------------------------ trade
export function wares(S, arcane) {
  const list = [{ id: 'pot', name: 'Healing potion', d: 'Restores half of one hero’s health', price: T.potPrice }];
  if (!arcane) list.unshift({ id: 'sup', name: 'Five days of supplies', d: 'The company eats one a day on the road', price: T.supPrice * 5 });
  for (const [id, it] of Object.entries(ITEMS)) if (it.price && !!it.arcane === !!arcane && !S.items.includes(id)) list.push({ id, name: it.name, d: it.d, price: it.price });
  if (!arcane) for (const [id, [name, price]] of Object.entries(GIFTS)) list.push({ id: 'gift:' + id, name, d: `A gift. ${PARTY.filter(c => COMPANIONS[c].gifts.includes(id)).map(c => COMPANIONS[c].name).join(' and ')} might like it.`, price });
  return list;
}
export function buy(S, w) {
  if (S.gold < w.price) return false;
  S.gold -= w.price;
  if (w.id === 'pot') S.pot++; else if (w.id === 'sup') S.sup += 5;
  else if (w.id.startsWith('gift:')) S.gifts[w.id.slice(5)] = (S.gifts[w.id.slice(5)] || 0) + 1;
  else push(S.items, w.id);
  return true;
}

// ------------------------------------------------------------------ goals and chapters
export function goal(S) {
  const f = S.flags;
  if (f.won) return 'Find the way out through the Hall of Finality';
  if (S.site === 'nursery') return 'Destroy the Soulmonger';
  if (S.site === 'level6') return 'Pass the five trials and open the skeleton gate';
  if (TOMB.includes(S.site) && S.site !== 'tomb1') return `Find this level’s skeleton key (${S.key}/5) and descend`;
  if (S.site === 'tomb1') return 'Find the true door into the tomb';
  if (S.site === 'fane') return 'Take the ninth cube from Ras Nsi';
  if (S.cubes.length >= 9) return 'Open the tomb behind the black obelisk';
  if (S.cubes.length >= 8) return 'Descend beneath the palace for the ninth cube';
  if (S.seen.omu) return `Gather the puzzle cubes from the shrines (${S.cubes.length}/9)`;
  if (S.known.omu) return 'Travel south to the forbidden city of Omu';
  if (S.site === 'manor') return 'Hear Syndra out';
  if (!S.stats.miles) return S.guide ? 'Open the map and set out into the jungle' : 'Hire a guide in the Market Ward, then open the map';
  const sage = ['orolunga', 'kirsabal'].find(k => S.known[k] && !S.seen[k]);
  if (sage && S.lvl >= 3) return `Seek answers at ${SITES[sage].t}`;
  return 'Search Chult for the source of the death curse';
}
// Errands taken up, open ones first.
export function leads(S) {
  return LEADS.filter(l => test(S, l[1])).map(([title, , end, open, shut]) => { const done = test(S, end); return { title, done, d: done ? shut : open }; }).sort((a, b) => a.done - b.done);
}
export const CHAPTER_START = { port: ['manor', 1], green: ['righteous', 2], heart: ['orolunga', 3], omu: ['omu', 6], fane: ['fane', 7], tomb1: ['tomb1', 8], tomb2: ['level3', 9], tomb3: ['level5', 10] };
// A fresh company equipped to begin at any chapter or place.
export function startAt(site, hero, seed) {
  const S = newGame(hero, seed), ch = SITES[site].ch;
  if (site === 'manor') return S;
  S.flags.arrived = 1; S.done['manor.enter'] = 1; S.site = site;
  const ci = CHAPTERS.findIndex(c => c.id === ch);
  setLevel(S, Math.max(CHAPTER_START[ch]?.[1] || 1, +SITES[site].lvl || 1));
  if (ci >= 1) { S.guide = 'azaka'; S.stats.miles = 50; S.day = 6; S.gold = 300; S.pot = 4; for (const k of ['vengeance', 'orolunga', 'firefinger', 'yellyark']) S.known[k] = 1; }
  if (ci >= 2) { S.day = 20; S.gold = 500; S.sup = 16; for (const c of PARTY) { S.bond[c] = 22; S.stage[c] = 1; } S.campDay = 3; for (const k of WILD) if (SITES[k].ch === 'green') S.known[k] = 1; }
  if (ci >= 3) { S.day = 38; S.known.omu = 1; S.clues = 2; S.gold = 700; S.pot = 6; S.items.push('steel', 'mailkit'); for (const c of PARTY) { S.bond[c] = 32; S.stage[c] = 2; } S.campDay = 6; S.charms.push('saja'); }
  if (ci >= 4) { S.seen.omu = 1; S.guide = ''; S.flags.orvex = 1; S.allies.push('orvex'); S.cubes = SHRINES.slice(0, 8).map(k => SITES[k].god); S.day = 46; }
  if (ci >= 5) { S.cubes.push('ninth'); S.flags.rasdead = 1; S.items.push('serpentblade'); S.day = 50; }
  if (ci >= 6) { S.key = 2; S.gods.push('moa', 'obolaka'); S.day = 53; }
  if (ci >= 7) { S.key = 4; S.gods.push('kubazan', 'shagambi'); S.day = 56; S.pot = 8; }
  const depth = TOMB.indexOf(site); if (depth > 1) S.key = Math.min(5, depth - 1);
  if (site === 'epilogue') { S.flags.won = S.flags.cured = 1; }
  if (SITES[site].x !== undefined) S.known[site] = 1;
  return S;
}
export const renown = S => Math.min(100000, Math.round(S.xp / 2 + S.stats.spots * 20 + S.stats.kills * 10 + S.cubes.length * 200 + leads(S).filter(l => l.done).length * 150 + (S.flags.won ? 5000 + Math.max(0, T.curseDays - (S.curedDay || S.day)) * 100 : 0)));

// ------------------------------------------------------------------ saving
export function validGame(S) {
  try {
    return !!S && S.v === 1 && !!SITES[S.site] && !!CLASSES[S.hero.cls] && !!ANCESTRY[S.hero.race] && typeof S.hero.name === 'string' &&
      ['day', 'gold', 'sup', 'pot', 'xp', 'lvl'].every(k => Number.isFinite(S[k]) && S[k] >= 0) && S.lvl >= 1 && S.lvl <= MAX_LEVEL &&
      Array.isArray(S.active) && S.active.every(c => COMPANIONS[c]) && ['items', 'charms', 'gods', 'cubes', 'allies'].every(k => Array.isArray(S[k])) &&
      S.items.every(i => ITEMS[i]) && S.charms.every(i => CHARMS[i]) && S.gods.every(i => GODS[i]) && !!S.flags && !!S.done && !!S.stats;
  } catch { return false; }
}

// ------------------------------------------------------------------ arriving
// Where leaving a place leads, when it has a fixed way back.
export const backFrom = id => (SITES[id]?.god || id === 'fane' || id === 'tomb1' ? 'omu' : id === 'bay' ? 'harbor' : null);
export const canTravel = id => inCity(id) || SITES[id]?.x !== undefined;
// The last shrine is always found plundered.
export const robbed = (S, id) => !!SITES[id]?.god && S.cubes.length >= 8 && !S.cubes.includes(SITES[id].god);
// Entering a chapter's heart brings the company up to its measure.
export function arrive(S, id) {
  const out = [], m = SITES[id];
  if (S.site !== id && !SITES[S.site]?.hidden) S.from = S.site;
  const first = !S.seen[id]; S.site = id; S.seen[id] = 1;
  if (m.x !== undefined) S.known[id] = 1;
  const floor = CHAPTER_START[m.ch]?.[1] || 1;
  if (m.ch !== 'green' && m.ch !== 'heart' && S.lvl < floor) { setLevel(S, floor); S.hp = {}; out.push({ k: 'level', t: `Level ${S.lvl}`, n: S.lvl }); }
  if (TOMB.includes(id)) { const d = TOMB.indexOf(id) - 1; if (d > S.key) S.key = Math.min(5, d); }
  if (inCity(id)) { S.hp = {}; S.sick = 0; }
  if ((m.god || TOMB.includes(id)) && first) S.day = Math.min(999, S.day + 1);
  return out;
}
export const fightLevel = (S, id = S.site) => SITES[id]?.lvl || (SITES[id]?.god ? 6 : SITES[id]?.ch === 'port' ? 1 : S.lvl);
