// The clip library: lookup with aliases, fallbacks, sexed takes and variants.
import { readClips, makeClip } from './clip.js';

export const ALIASES = {
  stand: 'idle', breathe: 'idle', say: 'talk', speak: 'talk', yes: 'nod', no: 'shake', deny: 'shake', accept: 'nod',
  die: 'die_back', death: 'die_back', dead: 'dead_back', hit: 'hit_front', hurt: 'hit_front', hit_chest: 'hit_front', knock: 'knockdown', knockdown: 'stagger',
  slash: 'sword_attack', attack: 'sword_attack', swing: 'sword_attack', stab: 'sword_thrust', lunge: 'sword_thrust', block: 'sword_block', parry: 'sword_block', guard: 'sword_idle',
  punch: 'fist_cross', jab: 'fist_jab', kick: 'fist_kick', fight: 'fist_idle', fight_idle: 'fist_idle',
  shoot: 'pistol_fire', fire: 'pistol_fire', aim: 'pistol_aim', cast: 'magic_cast',
  dodge: 'dodge_l', seated: 'sit', sitting: 'sit', getup: 'get_up', stand_up: 'stand_up', rise: 'stand_up',
  jump: 'jump_start', fall: 'jump_air', land: 'jump_land', arms_crossed: 'idle_arms_folded', fold: 'idle_arms_folded',
  present: 'present_r', explain: 'talk', work: 'work_bench', use: 'interact', press: 'interact', take: 'pickup', pick_up: 'pickup',
  look: 'idle_look', wait: 'idle_wait', sprint: 'run', jog: 'run', walk_fast: 'walk', walk_slow: 'walk', sneak: 'crouch_walk', crouch_walk: 'sneak',
  talk_calm: 'talk', sit_talk: 'sit', sit_listen: 'sit', sit_relaxed: 'sit', sit_table: 'sit', die_front: 'die_back', die_knees: 'die_back',
  hit_head: 'hit_front', hit_back: 'hit_front', hit_l: 'hit_front', hit_r: 'hit_front', stagger: 'hit_front', dodge_back: 'dodge_l', duck: 'dodge_l',
  sword_heavy: 'sword_attack', sword_thrust: 'sword_attack', sword_combo: 'sword_attack', sword_parry: 'sword_block', sword_run: 'run',
  fist_hook: 'fist_cross', fist_block: 'sword_block', kneel: 'crouch', sleep: 'lie', lie: 'dead_back', cheer: 'clap', recoil: 'hit_front', startle: 'hit_front',
  idle_still: 'idle', idle_sad: 'listen_sad', idle_tired: 'idle', idle_proud: 'idle', idle_guard: 'idle',
  idle_child: 'idle', idle_teen: 'idle', idle_old: 'idle', idle_hurt: 'idle', walk_child: 'walk', walk_teen: 'walk', walk_old: 'walk_slow', run_child: 'run', run_teen: 'run',
  talk_command: 'talk_proud', talk_cool: 'talk_calm', talk_plead: 'talk_nervous', talk_whisper: 'talk_calm', listen_excited: 'listen', listen_nervous: 'listen',
};

// Aliases that also catch qualified names (hit_heavy -> hit_front).
const LOOSE = new Set(['hit', 'die', 'death', 'dead', 'dodge', 'jump', 'land', 'slash', 'attack', 'punch', 'kick', 'shoot', 'cast', 'work', 'talk_calm', 'sit_talk', 'walk_fast', 'walk_slow', 'jog', 'sprint', 'stagger', 'knockdown', 'kneel', 'lie', 'sleep', 'crouch_walk', 'sneak']);

// Locomotion sets: clips per direction. A trailing @m mirrors.
export const GAITS = {
  default: { idle: 'idle', f: ['walk_slow', 'walk', 'walk_fast', 'jog', 'run', 'sprint'], b: ['walk_back', 'run_back'], l: ['walk_l', 'run_l'], r: ['walk_r', 'run_r'] },
  crouch: { idle: 'crouch', f: ['crouch_walk'], b: ['crouch_back'], l: ['crouch_l'], r: ['crouch_r'] },
  sneak: { idle: 'idle', f: ['sneak', 'walk', 'jog', 'run'] },
  sword: { idle: 'sword_idle', f: ['sword_walk', 'sword_run', 'run', 'sprint'], b: ['sword_back'], l: ['sword_l'], r: ['sword_r'] },
  fist: { idle: 'fist_idle', f: ['fist_walk', 'jog', 'run', 'sprint'], b: ['fist_back'], l: ['fist_l'], r: ['fist_r'] },
  swim: { idle: 'swim_idle', f: ['swim'], free: true },
  carry: { idle: 'carry_idle', f: ['carry_walk'] },
  crawl: { idle: 'lie_front', f: ['crawl'], free: true },
  child: { idle: 'idle_child', f: ['walk_child', 'run_child'], b: ['walk_back'], l: ['walk_l'], r: ['walk_r'], fallback: 'default' },
  teen: { idle: 'idle_teen', f: ['walk_teen', 'jog', 'run_teen', 'sprint'], b: ['walk_back'], l: ['walk_l'], r: ['walk_r'], fallback: 'default' },
  old: { idle: 'idle_old', f: ['walk_old', 'walk'], b: ['walk_back'], l: ['walk_l'], r: ['walk_r'], fallback: 'default' },
};
export const ageGroup = age => (!age ? 'adult' : age < 13 ? 'child' : age < 18 ? 'teen' : age >= 68 ? 'old' : 'adult');

// Moves between postures.
export const SHIFTS = { 'stand>sit': 'sit_down', 'sit>stand': 'stand_up', 'stand>kneel': 'kneel_down', 'kneel>stand': 'kneel_up', 'stand>ground': 'sit_ground_down', 'ground>stand': 'sit_ground_up', 'stand>lie': 'lie_down', 'lie>stand': 'get_up', 'stand>crouch': 'crouch_down', 'crouch>stand': 'crouch_up' };

export class Library {
  constructor() { this.clips = new Map(); this.cache = new Map(); this.warned = new Set(); this.aliases = { ...ALIASES }; this.gaits = { ...GAITS }; this.bytes = 0; }

  addPack(pack) {
    const c = readClips(pack);
    for (const n in c) this.clips.set(n, c[n]);
    if (pack.meta.aliases) Object.assign(this.aliases, pack.meta.aliases);
    if (pack.meta.gaits) Object.assign(this.gaits, pack.meta.gaits);
    this.bytes += pack.arrays.data?.byteLength || 0;
    this.cache.clear();
    return this;
  }
  add(def) { const c = def.sample ? def : makeClip(def); this.clips.set(c.name, c); this.cache.clear(); return c; }
  get(name) { return this.clips.get(name) || null; }

  // Exact clip or its other-sex take.
  exact(name, sex) {
    if (sex === 'f') { const c = this.clips.get(name + '_f'); if (c) return c; }
    return this.clips.get(name) || this.clips.get(name + '_f') || null;
  }

  // Resolve a name to { clip, mirror } following aliases and trimming qualifiers.
  find(name, sex) {
    if (!name) return null;
    const key = name + '|' + (sex || '');
    let r = this.cache.get(key);
    if (r !== undefined) return r;
    r = null;
    let n = name, mirror = false, trimmed = false;
    if (n.endsWith('@m')) { n = n.slice(0, -2); mirror = true; }
    const seen = new Set();
    while (n && !seen.has(n)) {
      seen.add(n);
      const c = this.exact(n, sex);
      if (c) { r = { clip: c, mirror }; break; }
      // a missing sided clip mirrors its opposite
      const opp = n.replace(/_(l|r)(\d*)$/, (_, s, d) => '_' + (s === 'l' ? 'r' : 'l') + d);
      if (opp !== n && this.exact(opp, sex)) { r = { clip: this.exact(opp, sex), mirror: !mirror }; break; }
      if (this.aliases[n] && !seen.has(this.aliases[n]) && !(trimmed && !LOOSE.has(n))) { n = this.aliases[n]; continue; }
      const i = n.lastIndexOf('_');
      if (i < 0) break;
      n = n.slice(0, i); trimmed = true;
      if (n === 'sword' || n === 'fist' || n === 'pistol' || n === 'rifle') break;
    }
    this.cache.set(key, r);
    return r;
  }

  variants(name, sex) {
    const out = [], base = this.exact(name, sex);
    if (base) out.push(base);
    for (let i = 2; i < 12; i++) { const c = this.exact(`${name}_${i}`, sex); if (c && c !== base) out.push(c); else if (i > 3) break; }
    // keep to takes of the asked sex when there are any
    const own = sex ? out.filter(c => !c.m.sex || c.m.sex === sex) : out;
    return own.length ? own : out;
  }

  list(filter) {
    const out = [];
    for (const [n, c] of this.clips) {
      const m = c.m;
      if (!filter) { out.push(n); continue; }
      if (typeof filter === 'string') { if (m.cat === filter || m.tags?.includes(filter)) out.push(n); continue; }
      if (filter.cat && m.cat !== filter.cat) continue;
      if (filter.tag && !m.tags?.includes(filter.tag)) continue;
      if (filter.mood && !m.mood?.includes(filter.mood)) continue;
      if (filter.sex && m.sex && m.sex !== filter.sex) continue;
      if (filter.posture && (m.posture || 'stand') !== filter.posture) continue;
      out.push(n);
    }
    return out;
  }

  warn(name) { if (!this.warned.has(name)) { this.warned.add(name); console.warn(`anim: no clip '${name}'`); } }
}
