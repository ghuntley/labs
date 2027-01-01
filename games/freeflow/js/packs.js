// Built-in and user-supplied content packs.
import { loadPack, compilePack, mergePacks, PackError, arenaData } from '../engine/js/content.js';
import { resolveLook } from '../engine/js/scene.js';
import { buildCharacter } from '../engine/js/character.js';
import { MoveBook } from '../engine/js/poses.js';

export const BUILTIN = { dbz: 'Dragon Ball showcase', starter: 'Skywardens (starter kit)' };
const url = id => new URL(`../content/${id}/pack.json`, import.meta.url).href;
const KEY = 'freeflow.custom-v1';
const raw = {};

export async function builtin(id) { return (raw[id] ??= await loadPack(url(id))); }

/** A template that layers a few changes over a built-in pack. */
export function template(id, pack) {
  const hero = compilePack(pack).fighters.find(f => f.playable)?.id ?? Object.keys(pack.fighters)[0];
  const enc = Object.keys(pack.encounters).find(k => pack.encounters[k].mode === 'crowd') ?? Object.keys(pack.encounters)[0];
  const E = pack.encounters[enc], foe = E.stages.find(s => s.spawn?.length)?.spawn[0].fighter;
  return {
    format: 1, id: 'my-pack', name: 'My pack', extends: id,
    rules: { gravityMps2: 18 },
    fx: { mint: { core: '#ffffff', glow: '#30ffb0', arcs: true } },
    moves: { mintRay: { kind: 'beam', name: 'Mint ray', anim: 'beam', flags: ['launch', 'pierce'], damage: 120, radius: 2, fx: 'mint', crater: 6 } },
    looks: { rookie: { body: { lean: 0.5, hero: 0.5 }, skin: { human: true }, hair: { style: 'mohawk', color: '#30c890' },
      outfit: [{ type: 'suit', color: '#203040' }, { type: 'vest', color: '#30c890' }, { type: 'boots', color: '#111820' }], parts: [{ type: 'cape', color: '#30c890', color2: '#104030' }] } },
    fighters: { rookie: { extends: hero, name: 'Rookie', title: 'Fresh from the editor', blurb: 'Your own fighter.', hp: 500, look: { model: 'rookie', aura: '#60ffc0', ki: 'mint' }, moves: { beam: 'mintRay' } } },
    encounters: { first: { name: 'First contact', mode: 'crowd', order: -1, arena: E.arena, player: 'rookie', blurb: 'A fight from your own pack.', stages: [{ title: 'Here they come', spawn: [{ fighter: foe, count: 6 }] }] } },
  };
}

/** Parse, merge, compile and test-build a pack written by the player. */
export async function custom(text, kit) {
  if (text.length > 2e6) throw new PackError(['That pack is larger than 2 MB']);
  let p;
  try { p = JSON.parse(text); } catch (e) { throw new PackError([`Not valid JSON: ${e.message}`]); }
  if (!p || typeof p !== 'object' || Array.isArray(p)) throw new PackError(['A pack must be a JSON object']);
  if (p.files) throw new PackError(['Custom packs must be a single file. Inline the sections named in "files".']);
  if (p.extends) {
    const base = String(p.extends).replace(/^.*content\//, '').replace(/\/pack\.json$/, '').replace(/^\.\.\//, '');
    if (!Object.hasOwn(BUILTIN, base)) throw new PackError([`"extends" must name a built-in pack: ${Object.keys(BUILTIN).join(', ')}`]);
    p = { ...mergePacks(await builtin(base), p), extends: undefined };
  }
  p = { ...p, id: 'custom-' + Math.random().toString(36).slice(2, 8), name: String(p.name ?? 'Custom pack').slice(0, 60), custom: true };
  let c;
  try {
    c = compilePack(p);
    const errors = [], seen = new Set(), book = new MoveBook(kit.anims, p.anims);
    for (const k of Object.keys(p.anims ?? {})) try { if (book.defs[k]) book.pose(k); else book.pick(k); } catch (e) { errors.push(`anims.${k}: ${e.message}`); }
    for (const f of c.fighters) {
      try {
        const L = resolveLook(c, f), key = JSON.stringify(L); if (seen.has(key)) continue; seen.add(key);
        const ch = buildCharacter(kit.body, L, 2);
        if (ch.bones.length > 64) errors.push(`fighters.${f.id}.look: too many moving parts`);
        if (!ch.geo.pos.every(Number.isFinite)) errors.push(`fighters.${f.id}.look: produced invalid geometry`);
      } catch (e) { errors.push(`fighters.${f.id}.look: ${e.message}`); }
    }
    for (const e of Object.values(c.encounters)) {
      delete e.board;
      try { const a = arenaData(c, e.arena); if (!a.heights.every(Number.isFinite)) errors.push(`arenas.${e.arena}: terrain produced invalid heights`); } catch (err) { errors.push(`arenas.${e.arena}: ${err.message}`); }
    }
    if (errors.length) throw new PackError([...new Set(errors)]);
  } catch (e) { throw e instanceof PackError ? e : new PackError([String(e.message || e)]); }
  return c;
}
export const savedCustom = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
export const saveCustom = t => { try { localStorage.setItem(KEY, t); return true; } catch { return false; } };
