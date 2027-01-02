// Supporting humanoid characters and crowds of Shrek 2. See README.md.
import { who } from '../core/ids.js';
import { SOCKETS } from '../core/rig.js';
import { hash } from '../core/math.js';
import { standIn } from '../app/standin.js';
import { createLibrary } from './runtime/library.js';
import { LIGHT } from './runtime/shade.js';
import { TUNE } from './runtime/tuning.js';
import { BASES, PARTS } from './looks.js';
import { RECIPES, PEOPLE, EYES } from './recipes.js';
import { createCrowds } from './crowd.js';
import { VISEME_KEYS, LEGACY } from './runtime/face.js';

// Hands rim, fill and bounce light to the game renderer when it offers them.
export function hostHook(R) {
  if (!R?.extend || !R.shade || !R.uniforms?.s2Rim) return null;
  return m => {
    const d = m.userData; if (!d.castPost) return m;
    d.hosted = true; m.defines = { ...(m.defines || {}), CAST_HOST: '' };
    if (d.eye) d.cast.uFill = R.uniforms.s2Fill || d.cast.uFill;
    R.shade(m, { character: true, kind: 'character', rim: d.eye ? 0 : 1, fill: d.eye ? 0.5 : 1 });
    R.extend(m, { pre: d.castPre || '', light: d.castPost });
    return m;
  };
}

const mix32 = (a, b) => { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15; return h >>> 0; };
const seedOf = s => (s == null ? 1 : typeof s === 'number' && Number.isFinite(s) ? Math.floor(Math.abs(s)) : hash(String(s)));
const list = v => (v == null ? [] : Array.isArray(v) ? v : [v]);

function keyOf(ref) {
  if (typeof ref === 'string' && ref[0] === '#') return scratch(ref);
  const w = who(ref); let key = `${w.id}:${w.look}`;
  if (!RECIPES[key]) key = `${w.id}:${w.def.looks[0]}`;
  return RECIPES[key] && BASES[RECIPES[key].base] ? key : null;
}

// '#base|pack/part,pack/part' assembles loose parts, for reviewing them in the studio.
function scratch(ref) {
  const [base, list_] = ref.slice(1).split('|'); const key = 'townsman:' + ref.slice(1).replace(/\W/g, '_');
  RECIPES[key] = { base, parts: list_.split(','), scratch: true }; return key;
}

// The combinations of parts a recipe may produce. Kept short so assembled geometry is shared.
const combos = {};
export function variantsOf(key) {
  if (combos[key]) return combos[key];
  const r = RECIPES[key], fixed = list(r.parts), slots = r.pick || [];
  let all = [[]];
  for (const s of slots) { const nx = []; for (const a of all) for (const c of s) nx.push([...a, ...list(c)]); all = nx; }
  const max = r.variants || 8;
  if (all.length > max) {
    // spread the kept combinations over every slot
    const out = [], seen = new Set(), h = hash(key);
    for (let i = 0; out.length < max && i < max * 6; i++) {
      const c = slots.flatMap((s, j) => list(s[(i * (j * 2 + 1) + (j ? mix32(h + j, Math.floor(i / s.length)) : 0)) % s.length]));
      const id = c.join(); if (!seen.has(id)) { seen.add(id); out.push(c); }
    }
    all = out;
  } else if (slots.length > 1) {
    // interleave so neighbours differ in the first slot
    const n = slots[slots.length - 1].length, m = all.length / n; all = all.map((_, i) => all[(i % m) * n + Math.floor(i / m)]);
  }
  return (combos[key] = all.map(c => [...fixed, ...c]));
}

const sc = (v, k) => (Array.isArray(v) ? v.map(x => sc(x, k)) : typeof v === 'number' ? v * k : v);
const defs = {};
export function defOf(key, vi = 0) {
  const vs = variantsOf(key); vi = ((vi % vs.length) + vs.length) % vs.length;
  const id = vs.length > 1 ? `${key}#${vi}` : key;
  if (defs[id]) return [id, defs[id]];
  const r = RECIPES[key], B = BASES[r.base], w = who(key), k = w.height / B.height;
  const bones = B.bones.map(b => b.slice()), at = {}; bones.forEach((b, i) => (at[b[0]] = i));
  const helpers = { ...B.helpers }, sockets = { ...B.sockets }, colliders = [], parts = [], meta = {};
  let face = {};
  for (const name of vs[vi]) {
    const P = PARTS[name]; if (!P) { console.warn(`folk: ${key} wants missing part ${name}`); continue; }
    parts.push(name, ...(P.more || []));
    for (const n in P.set || {}) if (n in at) bones[at[n]] = [n, bones[at[n]][1], ...P.set[n]];
    for (const b of P.bones || []) { at[b[0]] = bones.length; bones.push(b); }
    Object.assign(helpers, P.helpers); Object.assign(sockets, P.sockets);
    for (const c of P.colliders || []) if (!colliders.some(d => d[0] === c[0] && d[1] === c[1])) colliders.push(c);
    const { bones: _b, helpers: _h, sockets: _s, colliders: _c, set: _t, more: _m, face: f, ...rest } = P;
    Object.assign(meta, rest); if (f) face = { ...face, ...f };
  }
  const body = { ...B.body, ...(meta.body || {}), ...(r.body || {}) };
  if (at.eye_l !== undefined) body.eyeY = bones[at.eye_l][3];
  const sb = {}; for (const n in body) sb[n] = n === 'armDown' ? body[n] : sc(body[n], k);
  const sh = {}; for (const n in helpers) { const h = helpers[n]; sh[n] = k === 1 ? h : { ...h, ...(h.tip && { tip: sc(h.tip, k) }), ...(h.rad && { rad: h.rad * k }), ...(h.amt && { amt: h.amt * k }), ...(h.at && { at: sc(h.at, k) }), ...(h.arc && { arc: h.arc * k }) }; }
  const ss = {}; for (const n in sockets) ss[n] = { ...sockets[n], pos: sc(sockets[n].pos, k) };
  let eyes = meta.eyes && r.eyes !== false ? { ...meta.eyes, ...(typeof r.eyes === 'object' ? r.eyes : {}) } : null;
  if (eyes) eyes.r *= k;
  const def = { ...meta, id: w.id, look: w.look, rig: 'biped', height: w.height, k, parts, bones: bones.map(([n, p, x, y, z]) => [n, p, x * k, y * k, z * k]), helpers: sh, sockets: ss,
    colliders: colliders.map(([a, b, rad]) => [a, b, rad * k]), body: sb, eyes, face: { ...face, ...(r.face || {}) } };
  if (B.hero) def.own = true;
  if (r.sss) def.sss = r.sss; if (r.glow) def.glow = r.glow; if (r.fur) def.fur = r.fur; if (r.reach) def.reach = r.reach;
  return [id, (defs[id] = def)];
}

// Colours for one figure. Consecutive seeds walk through each palette.
function dress(key, seed, parts) {
  const r = RECIPES[key], h = hash(key), dye = { ...(r.dye || {}) }, out = { seed, dye };
  const nth = (arr, salt) => arr[(seed + mix32(h, salt)) % arr.length];
  if (r.folk) {
    const P = (parts?.some(p => p.endsWith('/old')) ? PEOPLE.old : PEOPLE[r.folk]) || PEOPLE.any, [skin, hair, eye] = nth(P, 1);
    dye.skin ??= skin; dye.hair ??= hair; out.eyes = { ...EYES[eye] };
  }
  if (r.pal) Object.assign(dye, nth(r.pal, 2));
  let s = 3; for (const slot in r.vary || {}) dye[slot] = nth(r.vary[slot], s++);
  if (typeof r.eyes === 'string') out.eyes = { ...EYES[r.eyes] };
  else if (r.eyes && out.eyes) Object.assign(out.eyes, r.eyes);
  if (r.moods) out.face = { rest: nth(r.moods, 40) };
  return out;
}

export async function createFolk(R) {
  const lib = createLibrary(R, {
    base: 'assets/folk/', sockets: SOCKETS, hook: hostHook(R),
    fallback(fig) { if (fig.dead) return; const s = standIn(`${fig.id}:${fig.look}`); fig.root.add(s.root); },
  });
  const crowds = createCrowds(R, lib.common);
  return {
    lib, light: LIGHT, tuning: TUNE, visemes: { keys: VISEME_KEYS, legacy: LEGACY },
    has: ref => !!keyOf(ref),
    looks: () => Object.keys(RECIPES).filter(k => !RECIPES[k].scratch && keyOf(k) === k),
    variants: ref => { const k = keyOf(ref); return k ? variantsOf(k).length : 0; },
    async preload(refs) {
      const jobs = [];
      for (const ref of refs || []) { if (typeof ref === 'string' && ref.startsWith('crowd:')) { jobs.push(crowds.preload(ref.slice(6))); continue; } const k = keyOf(ref); if (!k) continue; variantsOf(k).forEach((_, i) => jobs.push(lib.load(...defOf(k, i)))); }
      await Promise.allSettled(jobs);
    },
    // Synchronous. A look that was not preloaded gets its true skeleton now and its meshes when they arrive.
    // o: { seed, hero, variant, dye }
    create(ref, o = {}) {
      const k = keyOf(ref); if (!k) return standIn(ref, o);
      const seed = seedOf(o.seed), vi = o.variant ?? (seed + mix32(hash(k), 0));
      const [id, def] = defOf(k, vi), opt = { ...dress(k, seed, def.parts), hero: !!o.hero };
      if (o.dye) Object.assign(opt.dye, o.dye);
      const fig = lib.create(id, def, opt); fig.variant = id; fig.dye = opt.dye;
      return fig;
    },
    // o: { kind:'town'|'gala'|'mob'|'elves'|'guards'|'tavern', area:[x0,z0,x1,z1], y, mood, face }
    crowd(n, o = {}) { return crowds.create(n, o || {}); },
    crowds,
    ready: () => Promise.all([lib.ready(), crowds.ready()]).then(() => {}),
    trim() { lib.trim(); crowds.trim(); },
  };
}
