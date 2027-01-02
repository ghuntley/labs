// Content packs: validation, inheritance and compilation into core tables.
// See engine/GUIDE.md for the format.
import { KIND, FLAG, SLOT, ROLE, STAGE, UNTIL, SFLAG, CTRL, RELEASE, DOMAIN, VERSUS } from './consts.js';
import { choreoFor } from './clips.js';
import { RULES } from './tuning.js';
import { buildHeights, buildProps, PROP_KINDS } from './terrain.js';

export const REACT = { head: 0, body: 1, spin: 2, stagger: 3, up: 4, down: 5 };

// Move fields: [default, min, max]. Times in seconds, distances in metres.
export const MOVE_FIELDS = {
  startup: [0.18, 0, 10], active: [0.06, 0, 20], recover: [0.5, 0, 10], cancel: [0.2, 0, 10], hold: [0, 0, 10],
  damage: [10, 0, 1e5], knock: [4, 0, 300], lift: [0, -100, 200], hitstun: [0.6, 0, 10], hitstop: [0, 0, 1], stun: [0, 0, 10],
  reach: [0.45, 0, 10], cost: [0, 0, 1000], gain: [3, 0, 1000], meter: [1.2, 0, 100], score: [0, 0, 1e5], weight: [1, 0, 100],
  cooldown: [0, 0, 120], windup: [0.6, 0.05, 10], belowHp: [0, 0, 1], maxRange: [0, 0, 2000], minRange: [0, 0, 2000],
  speed: [60, 0, 2000], radius: [0.4, 0, 200], count: [1, 1, 64], spread: [0, 0, 180], homing: [0, 0, 50], life: [3, 0.1, 30],
  ticks: [1, 1, 64], range: [120, 0, 3000], crater: [0, 0, 80], propDmg: [0, 0, 1e5], shake: [0, 0, 2],
  contact: [0, 0, 10], toss: [0, 0, 40], tossTime: [0, 0, 5], tossAngle: [0, -180, 180], minTurn: [0, 0, 180], maxTurn: [0, 0, 180], hop: [0, 0, 5],
};
const MOVE_OTHER = ['kind', 'flags', 'anim', 'react', 'fall', 'fx', 'name', 'extends', 'abstract', 'merge', 'sound', 'note', 'airAnim', 'domain', 'versus', 'release'];
const MELEE = new Set(['melee', 'counter', 'finisher']);
const KIND_DEFAULTS = {
  blast: { startup: 0.06, active: 0.05, recover: 0.18, cancel: 0.12, cost: 4, gain: 0, meter: 1, hitstun: 0.25, hitstop: 0.02, knock: 3, homing: 3, speed: 70 },
  beam: { startup: 0.6, active: 1.4, recover: 0.3, cost: 40, gain: 0, meter: 4, ticks: 10, radius: 1.4, speed: 160, range: 220, homing: 2, hitstun: 0.4, hitstop: 0, knock: 30, crater: 5 },
  burst: { startup: 0.12, active: 0.1, recover: 0.35, cancel: 0.14, hitstun: 0.5, hitstop: 0.06, cost: 25, gain: 0, radius: 9, knock: 22, lift: 6, cooldown: 4 },
  finisher: { startup: 0.15, active: 0.8, recover: 0.4, cancel: 0.14, ticks: 6, damage: 80, knock: 40, gain: 10, meter: 5, hitstop: 0.12 },
  rush: { startup: 0.08, recover: 0.28, hitstop: 0.06, active: 0.7, speed: 55, radius: 0.8, homing: 1, knock: 25 },
  hex: { startup: 0.1, active: 0.2, recover: 0.5, stun: 1.5, damage: 0, range: 40, knock: 0 },
  rain: { startup: 0.3, active: 1.5, recover: 0.4, count: 10, spread: 14, speed: 45, radius: 0.8, gain: 0 },
  counter: { startup: 0.12, damage: 16, knock: 18, gain: 8, meter: 4 },
};
export const FIGHTER_FIELDS = {
  hp: [100, 1, 1e6], ki: [100, 0, 1e4], kiStart: [0.5, 0, 1], speed: [9, 0, 100], flySpeed: [20, 0, 200], radius: [0.4, 0.1, 10], height: [1.8, 0.3, 30],
  mass: [1, 0.1, 50], power: [1, 0, 100], defense: [1, 0.01, 100], armor: [0, 0, 1], poise: [0, 0, 1e5], aggression: [1, 0.05, 10],
  preferRange: [0, 0, 300], preferAlt: [0, -100, 300], guard: [0, 0, 1], evade: [0, 0, 1], counter: [0, 0, 1], vanish: [0, 0, 1],
  score: [0, 0, 1e6], lunge: [1, 0.1, 10], regen: [0, -100, 1000], aiGap: [1.5, 0.05, 60], chain: [1, 1, 12], breakout: [0, 0, 100], tenacity: [0, 0, 1],
};
const FIGHTER_MAP = { guard: 'guard_chance', evade: 'evade_chance', counter: 'counter_chance', vanish: 'vanish_chance', lunge: 'lunge_mult' };
const snake = s => s.replace(/[A-Z]/g, c => '_' + c.toLowerCase());
const isObj = o => o !== null && typeof o === 'object' && !Array.isArray(o);
const SECTIONS = ['moves', 'fighters', 'arenas', 'encounters', 'fx', 'looks', 'anims'];

export class PackError extends Error { constructor(list) { super(list.slice(0, 8).join('\n') + (list.length > 8 ? `\n…and ${list.length - 8} more` : '')); this.list = list; } }

/** Layer `over` on top of `base`. Entries with the same id are merged field by field. */
export function mergePacks(base, over) {
  const out = { ...base, ...over, rules: { ...base.rules, ...over.rules } };
  for (const s of SECTIONS) {
    out[s] = { ...base[s] };
    for (const [id, v] of Object.entries(over[s] ?? {})) out[s][id] = isObj(v) && isObj(out[s][id]) && v.merge ? { ...out[s][id], ...v } : v;
  }
  return out;
}

function inherit(table, id, what, errors, seen = []) {
  const v = table[id];
  if (!isObj(v)) { errors.push(`${what} "${id}" must be an object`); return {}; }
  if (!v.extends) return v;
  if (seen.includes(id)) { errors.push(`${what} "${id}" extends itself`); return v; }
  if (!Object.hasOwn(table, v.extends)) { errors.push(`${what} "${id}" extends unknown "${v.extends}"`); return v; }
  const p = inherit(table, v.extends, what, errors, [...seen, id]);
  const o = { ...p, ...v, abstract: v.abstract ?? false };
  for (const k of ['moves', 'look', 'ai']) if (isObj(p[k]) && isObj(v[k])) o[k] = { ...p[k], ...v[k] };
  return o;
}

function num(src, key, [def, lo, hi], where, errors) {
  const v = src[key];
  if (v === undefined) return def;
  if (typeof v !== 'number' || !Number.isFinite(v)) { errors.push(`${where}.${key} must be a number`); return def; }
  if (v < lo || v > hi) { errors.push(`${where}.${key} = ${v} is outside ${lo}..${hi}`); return Math.min(hi, Math.max(lo, v)); }
  return v;
}
function bits(list, table, where, errors) {
  let b = 0;
  if (list !== undefined && !Array.isArray(list)) { errors.push(`${where}.flags must be a list`); return 0; }
  for (const f of list ?? []) { if (!Object.hasOwn(table, f)) errors.push(`${where}: unknown flag "${f}" (try ${Object.keys(table).join(', ')})`); else b |= table[f]; }
  return b;
}
function pickEnum(v, table, def, where, errors) {
  if (v === undefined) return def;
  if (!Object.hasOwn(table, v)) { errors.push(`${where}: unknown value "${v}" (try ${Object.keys(table).join(', ')})`); return def; }
  return table[v];
}
function checkRules(r, where, errors) {
  if (r !== undefined && !isObj(r)) { errors.push(`${where} must be an object`); return; }
  for (const [k, v] of Object.entries(r ?? {})) {
    if (!Object.hasOwn(RULES, k)) errors.push(`${where}: unknown rule "${k}"`);
    else if (typeof v !== 'number' || !Number.isFinite(v)) errors.push(`${where}.${k} must be a number`);
    else if (k === 'stepHz' && (v < 20 || v > 240)) errors.push(`${where}.stepHz = ${v} is outside 20..240`);
  }
}

/** Resolve and validate a pack. Throws PackError listing every problem. */
export function compilePack(pack) {
  const errors = [];
  if (!isObj(pack)) throw new PackError(['A pack must be a JSON object']);
  for (const s of ['moves', 'fighters', 'arenas', 'encounters']) if (!isObj(pack[s]) || !Object.keys(pack[s]).length) errors.push(`Pack needs a "${s}" section`);
  if (errors.length) throw new PackError(errors);
  checkRules(pack.rules, 'rules', errors);

  let choreo;
  try { choreo = choreoFor(isObj(pack.anims) ? pack.anims : {}); } catch (e) { errors.push(`anims: ${e.message}`); choreo = choreoFor(); }
  const names = { anim: [], fx: [], move: [], fighter: [], react: Object.keys(REACT) };
  const keys = [], paths = new Map();
  // A reaction is one of the six classic kinds, or a keyed reaction and knockdown.
  const reactId = (react, fall, where) => {
    const classic = react === undefined || Object.hasOwn(REACT, react);
    if (!classic && !choreo.has(react)) { errors.push(`${where}.react: unknown value "${react}" (try ${Object.keys(REACT).join(', ')} or a keyed reaction)`); return 0; }
    if (fall !== undefined && !choreo.has(fall)) { errors.push(`${where}.fall: unknown knockdown "${fall}"`); return 0; }
    if (classic && fall === undefined) return REACT[react ?? 'head'];
    return index('react', `${react ?? 'head'}|${fall ?? ''}`);
  };
  const index = (kind, name) => { const l = names[kind]; let i = l.indexOf(name); if (i < 0) { i = l.length; l.push(name); } return i; };
  for (const k of Object.keys(pack.fx ?? {})) index('fx', k);

  const moves = [], moveList = [];
  for (const id of Object.keys(pack.moves)) {
    const src = inherit(pack.moves, id, 'move', errors);
    if (src.abstract) continue;
    const where = `moves.${id}`, kind = src.kind ?? 'melee';
    const clip = MELEE.has(kind) ? choreo.get(src.anim ?? 'jab') : null;
    const rec = { kind: pickEnum(kind, KIND, 0, `${where}.kind`, errors), flags: bits(src.flags, FLAG, where, errors),
      anim: index('anim', src.anim ?? 'jab'), react: reactId(src.react ?? clip?.react, src.fall ?? clip?.fall, where), fx: src.fx ? index('fx', src.fx) : -1,
      domain: pickEnum(src.domain, DOMAIN, 0, `${where}.domain`, errors), versus: pickEnum(src.versus, VERSUS, 0, `${where}.versus`, errors) };
    // Keyed choreography supplies its own spacing and timing unless the move says otherwise.
    const kd = { ...KIND_DEFAULTS[kind] };
    if (clip) {
      if (clip.contact) kd.contact = +clip.contact.toFixed(2);
      if (clip.hop) kd.hop = clip.hop;
      if (clip.toss && !clip.pair) kd.toss = clip.toss;
      if (clip.tossAngle) kd.tossAngle = clip.tossAngle;
      if (clip.alt && !clip.pair) rec.alt = 1;
    }
    if (clip?.pair) {
      Object.assign(kd, { active: clip.dur, recover: +clip.recover.toFixed(2), cancel: 0.25, ticks: 1, toss: clip.release === 'stand' ? 0 : clip.toss, hitstop: 0 });
      if (!paths.has(clip.name)) { paths.set(clip.name, keys.length); keys.push(...clip.path); }
      rec.pair_start = paths.get(clip.name); rec.pair_len = clip.path.length; rec.pair_count = clip.count;
      rec.release = pickEnum(src.release, RELEASE, RELEASE[clip.release], `${where}.release`, errors);
    } else if (src.release !== undefined) errors.push(`${where}.release only applies to a paired animation`);
    const m = { ...src, id, kind, index: moves.length, flags: src.flags ?? [], paired: !!clip?.pair };
    for (const [k, spec] of Object.entries(MOVE_FIELDS)) { const v = num(src, k, [kd[k] ?? spec[0], spec[1], spec[2]], where, errors); m[k] = v; rec[snake(k)] = v; }
    // A paired move lasts as long as its choreography, whatever it inherits.
    if (clip?.pair) { m.active = rec.active = clip.dur; m.ticks = rec.ticks = 1; }
    for (const k of Object.keys(src)) if (!(k in MOVE_FIELDS) && !MOVE_OTHER.includes(k)) errors.push(`${where}: unknown field "${k}"`);
    if (src.fx && pack.fx && !pack.fx[src.fx]) errors.push(`${where}.fx: unknown effect "${src.fx}"`);
    names.move.push(id); moves.push(rec); moveList.push(m);
  }
  const moveId = (id, where) => { const i = names.move.indexOf(id); if (i < 0) errors.push(`${where}: unknown move "${id}"`); return i; };

  const resolved = {};
  for (const id of Object.keys(pack.fighters)) { const f = inherit(pack.fighters, id, 'fighter', errors); if (!f.abstract) { resolved[id] = f; names.fighter.push(id); } }
  const fighterId = (id, where) => { const i = names.fighter.indexOf(id); if (i < 0) errors.push(`${where}: unknown fighter "${id}"`); return i; };
  const defs = [], set = [], fighterList = [];
  for (const id of names.fighter) {
    const src = resolved[id], where = `fighters.${id}`;
    const flat = { ...src, ...(src.ai ?? {}) };
    const rec = {}, f = { ...src, id, index: defs.length, stats: {} };
    for (const [k, spec] of Object.entries(FIGHTER_FIELDS)) { const v = num(flat, k, spec, where, errors); f.stats[k] = v; rec[FIGHTER_MAP[k] ?? snake(k)] = v; }
    rec.can_fly = src.flies === false ? 0 : 1;
    rec.role = pickEnum(flat.role, ROLE, 0, `${where}.role`, errors);
    rec.boss = src.boss === 'duelist' ? 2 : src.boss ? 1 : 0;
    const tr = src.transform;
    rec.transform_to = -1;
    if (tr) {
      rec.transform_to = tr.into ? fighterId(tr.into, `${where}.transform.into`) : f.index;
      rec.transform_cost = num(tr, 'cost', [100, 1, 100], where, errors); rec.transform_time = num(tr, 'time', [1.6, 0.3, 10], where, errors);
      rec.form_power = num(tr, 'power', [1.3, 0.1, 10], where, errors); rec.form_speed = num(tr, 'speed', [1.2, 0.1, 10], where, errors);
      rec.form_drain = num(tr, 'drain', [0, 0, 100], where, errors);
    } else if (src.form) {
      rec.form_power = num(src.form, 'power', [1, 0.1, 10], where, errors); rec.form_speed = num(src.form, 'speed', [1, 0.1, 10], where, errors);
      rec.form_drain = num(src.form, 'drain', [0, 0, 100], where, errors);
    }
    rec.set_start = set.length;
    f.moves = {};
    for (const [slot, list] of Object.entries(src.moves ?? {})) {
      if (!Object.hasOwn(SLOT, slot)) { errors.push(`${where}.moves: unknown slot "${slot}" (try ${Object.keys(SLOT).join(', ')})`); continue; }
      f.moves[slot] = [];
      for (const mid of [].concat(list ?? [])) { const mv = moveId(mid, `${where}.moves.${slot}`); if (mv >= 0) { set.push({ slot: SLOT[slot], mv }); f.moves[slot].push(mv); } }
    }
    rec.set_len = set.length - rec.set_start;
    if (typeof src.look === 'string' && !pack.looks?.[src.look]) errors.push(`${where}.look: unknown look "${src.look}"`);
    else if (isObj(src.look) && src.look.model && !pack.looks?.[src.look.model]) errors.push(`${where}.look: unknown model "${src.look.model}"`);
    else if (src.look !== undefined && typeof src.look !== 'string' && !isObj(src.look)) errors.push(`${where}.look must be a name or an object`);
    f.look = typeof src.look === 'string' ? pack.looks?.[src.look] ?? {} : src.look ?? {};
    f.name = String(src.name ?? id);
    if (src.stance !== undefined && !Object.hasOwn(choreo.poses, src.stance)) errors.push(`${where}.stance: unknown stance "${src.stance}"`);
    defs.push(rec); fighterList.push(f);
  }
  if (moves.length > 384) errors.push('At most 384 moves'); if (defs.length > 48) errors.push('At most 48 fighters'); if (set.length > 1536) errors.push('At most 1536 move-set entries'); if (keys.length > 2048) errors.push('At most 2048 paired path keys');

  const encounters = compileEncounters(pack, fighterId, moveId, errors);
  for (const [id, a] of Object.entries(pack.arenas)) {
    if (!isObj(a)) { errors.push(`arenas.${id} must be an object`); continue; }
    if (['props', 'scatter'].some(k => a[k] !== undefined && !Array.isArray(a[k]))) { errors.push(`arenas.${id}: props and scatter must be lists`); continue; }
    for (const p of [...(a.props ?? []), ...(a.scatter ?? [])]) {
      if (!isObj(p) || !Object.hasOwn(PROP_KINDS, p.kind)) errors.push(`arenas.${id}: unknown prop kind "${p?.kind}" (try ${Object.keys(PROP_KINDS).join(', ')})`);
      else if (p.segs !== undefined && !(Number.isInteger(p.segs) && p.segs >= 1 && p.segs <= 8)) errors.push(`arenas.${id}: segs must be 1..8`);
    }
    const g = a.terrain?.grid ?? 193; if (!Number.isInteger(g) || g < 17 || g > 257) errors.push(`arenas.${id}.terrain.grid must be 17..257`);
    const sz = a.terrain?.size ?? 480; if (!(sz >= 50 && sz <= 4000)) errors.push(`arenas.${id}.terrain.size must be 50..4000`);
    const total = (a.props?.length ?? 0) + (a.scatter ?? []).reduce((s, g) => s + (g?.count ?? 0), 0);
    if (!(total <= 320)) errors.push(`arenas.${id}: at most 320 props`);
  }
  if (!defs.length) errors.push('Pack needs at least one fighter that is not abstract');
  if (errors.length) throw new PackError(errors);
  return { pack, names, moves, defs, set, keys, choreo, moveList, fighters: fighterList, encounters, arenas: pack.arenas, fx: pack.fx ?? {}, cache: {} };
}

function compileEncounters(pack, fighterId, moveId, errors) {
  const encounters = {};
  for (const [id, e] of Object.entries(pack.encounters)) {
    const where = `encounters.${id}`;
    if (!isObj(e)) { errors.push(`${where} must be an object`); continue; }
    if (!Object.hasOwn(pack.arenas, e.arena)) errors.push(`${where}: unknown arena "${e.arena}"`);
    checkRules(e.rules, `${where}.rules`, errors);
    const player = fighterId(e.player, `${where}.player`);
    if (e.start !== undefined && !(Array.isArray(e.start) && e.start.length === 3 && e.start.every(Number.isFinite))) errors.push(`${where}.start must be [x, y, z]`);
    const allies = [].concat(e.allies ?? []).map(a => fighterId(a, `${where}.allies`));
    const stages = [], spawns = [], meta = [];
    if (!Array.isArray(e.stages) || !e.stages.length) errors.push(`${where}.stages must be a non-empty list`);
    (Array.isArray(e.stages) ? e.stages : []).forEach((s, i) => {
      const w = `${where}.stages[${i}]`;
      if (!isObj(s)) { errors.push(`${w} must be an object`); return; }
      const vec = (v, d = [0, 0, 0]) => (Array.isArray(v) && v.length === 3 && v.every(Number.isFinite) ? v : (v !== undefined && errors.push(`${w}: positions are [x, y, z]`), d));
      const A = vec(s.at), B = vec(s.rivalAt);
      const rec = { kind: pickEnum(s.kind, STAGE, 0, `${w}.kind`, errors), until: pickEnum(s.until, UNTIL, 0, `${w}.until`, errors),
        value: num(s, 'value', [0, 0, 1e4], w, errors), time_max: num(s, 'maxTime', [0, 0, 1e4], w, errors), time_min: num(s, 'minTime', [0, 0, 1e4], w, errors),
        spawn_start: spawns.length, ax: A[0], ay: A[1], az: A[2], bx: B[0], by: B[1], bz: B[2], place: s.place ? 1 : 0,
        floor_a: num(s, 'playerFloor', [0, 0, 1], w, errors), floor_b: num(s, 'rivalFloor', [0, 0, 1], w, errors), heal: num(s, 'heal', [0, 0, 1], w, errors),
        aggression: num(s, 'aggression', [0, 0, 10], w, errors), tokens: num(s, 'tokens', [0, 0, 16], w, errors),
        dmg_mult: num(s, 'damage', [1, 0, 100], w, errors), taken_mult: num(s, 'taken', [1, 0, 100], w, errors),
        flags: bits(s.flags, SFLAG, w, errors), beat_move: s.move ? moveId(s.move, `${w}.move`) : -1, radius: num(s, 'radius', [0, 0, 500], w, errors),
        tag: i, give_meter: num(s, 'meter', [0, 0, 100], w, errors), give_ki: num(s, 'ki', [0, 0, 1e4], w, errors) };
      for (const sp of Array.isArray(s.spawn) ? s.spawn : []) {
        if (!isObj(sp)) { errors.push(`${w}.spawn entries must be objects`); continue; }
        const P = vec(sp.at);
        spawns.push({ def: fighterId(sp.fighter, `${w}.spawn`), count: num(sp, 'count', [1, 1, 200], w, errors), team: sp.team ?? 1, x: P[0], y: sp.at ? P[1] : (sp.alt ?? 0), z: P[2],
          spread: sp.at ? (sp.spread ?? 0) : -(sp.around ?? 12), delay: num(sp, 'delay', [0, 0, 600], w, errors), hp_mult: num(sp, 'hp', [1, 0.01, 100], w, errors),
          ctrl: sp.ctrl ? pickEnum(sp.ctrl, CTRL, 0, `${w}.spawn.ctrl`, errors) : 0 });
      }
      rec.spawn_len = spawns.length - rec.spawn_start;
      stages.push(rec); meta.push(s);
    });
    if (stages.length > 32) errors.push(`${where}: at most 32 stages`); if (spawns.length > 256) errors.push(`${where}: at most 256 spawn groups`);
    encounters[id] = { ...e, id, player, allies, stages, spawns, meta, name: String(e.name ?? id) };
  }
  return encounters;
}

export function arenaData(c, id) {
  if (c.cache[id]) return c.cache[id];
  const a = c.arenas[id];
  const t = buildHeights(a.terrain ?? {});
  const props = buildProps(a, t.fn);
  const table = props.map(p => ({ x: p.x, y: p.y, z: p.z, radius: p.radius, height: p.height, segs: p.segs, hp: p.hp, kind: PROP_KINDS[p.kind], taper: p.taper, yaw: p.yaw, solid: p.solid }));
  return (c.cache[id] = { id, def: a, ...t, props, table, radius: a.radius ?? t.size * 0.4, ceiling: a.ceiling ?? 220, floor: a.water ? a.water.level - 0.6 : -1000 });
}

/** Load an encounter into a core and spawn the heroes. Returns their indices. */
export function setup(core, c, id, o = {}) {
  const e = c.encounters[id]; if (!e) throw new Error(`Unknown encounter "${id}"`);
  const arena = arenaData(c, o.arena ?? e.arena);
  core.setRules({ ...c.pack.rules, ...e.rules, ...o.rules }, o.switches);
  core.setTerrain(arena);
  core.compile({ moves: c.moves, defs: c.defs, set: c.set, keys: c.keys, props: arena.table, stages: o.stages ?? e.stages, spawns: o.spawns ?? e.spawns });
  core.reset(o.seed ?? 1);
  const [x, y, z] = e.start ?? [0, 0, 0];
  const g = (px, pz) => Math.max(arena.fn(px, pz), arena.floor);
  const heroes = [];
  const list = o.heroes ?? [{ def: o.player ?? e.player, ctrl: o.ctrl ?? CTRL.player }, ...e.allies.map(def => ({ def, ctrl: CTRL.auto }))];
  list.forEach((h, i) => {
    const px = x + i * 3, def = typeof h.def === 'string' ? c.names.fighter.indexOf(h.def) : h.def;
    const half = c.fighters[def].stats.height / 2;
    heroes.push(core.spawn(def, h.team ?? 0, h.ctrl ?? CTRL.player, h.x ?? px, h.y ?? g(px, z) + y + half, h.z ?? z, e.facing ?? 0));
  });
  if (o.start !== false) core.start(o.stage ?? 0); else core.publish();
  return { core, enc: e, arena, heroes, content: c };
}

/** Fetch a pack manifest and the section files it names. */
export async function loadPack(url, fetcher = async u => { const r = await fetch(u); if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json(); }, depth = 0) {
  if (depth > 4) throw new PackError(['Packs extend each other too deeply']);
  const base = new URL(url, globalThis.location?.href ?? 'file:///');
  const man = await fetcher(base.href);
  if (!isObj(man)) throw new PackError(['A pack must be a JSON object']);
  const pack = { ...man, base: base.href };
  await Promise.all(Object.entries(man.files ?? {}).map(async ([k, f]) => {
    const parts = await Promise.all([].concat(f).map(p => fetcher(new URL(p, base).href)));
    pack[k] = Object.assign({}, man[k], ...parts);
  }));
  delete pack.files;
  if (man.extends) { const parent = await loadPack(new URL(man.extends, base).href, fetcher, depth + 1); return { ...mergePacks(parent, pack), extends: undefined, base: parent.base }; }
  return pack;
}

/** Register an encounter built at runtime (live arenas, tools). */
export function addEncounter(c, id, e) {
  const errors = [], find = (list, what) => (n, where) => { const i = list.indexOf(n); if (i < 0) errors.push(`${where}: unknown ${what} "${n}"`); return i; };
  const out = compileEncounters({ ...c.pack, encounters: { [id]: e } }, find(c.names.fighter, 'fighter'), find(c.names.move, 'move'), errors);
  if (errors.length) throw new PackError(errors);
  return (c.encounters[id] = out[id]);
}
