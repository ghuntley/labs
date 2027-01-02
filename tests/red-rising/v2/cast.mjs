#!/usr/bin/env node
// Cast inventory: inventory/cast.json, ranked by screen time, and inventory/cast.recipe.json
// in the input format of the kit's cast builder (py/cast/build.py).
//   node tests/red-rising/v2/cast.mjs
// Joins the book's descriptions (cast-notes.mjs), the existing models (art/roster.py, assets/cast),
// the voice cast (voice/cast.py) and one measured playthrough.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { HERE, asset, list, pack, write, survey, scenes, sceneLines, round, hex, secs, isMain } from './lib.mjs';
import { CASTES, PEOPLE, COSTUMES, GOLD_DARROW, EXTRAS } from './cast-notes.mjs';
import { CAST, CROWDS, HOUSE, ALIAS } from '../../../games/red-rising/js/cast.js';

const HEROES = new Set(['darrow', 'cassius', 'mustang', 'sevro', 'fitchner', 'roque', 'dancer', 'eo', 'pax', 'titus', 'augustus', 'harmony']);

// Stand-ins from the kit's wardrobe: [item, slot colour 'main' | 'accent' | hex, fabric].
// Kits worn by students use only items the wardrobe allows under 18, so classmates dress alike.
const KITS = {
  frysuit: { wear: 0.6, dirt: 0.6, items: [['coverall_miner', 'main', 'ripstop'], ['belt_tool', 'accent'], ['gloves_work', 'accent'], ['boots_work', '#2a201a']] },
  miner: { wear: 0.6, dirt: 0.4, items: [['tunic', 'main', 'wool'], ['trousers_work', 'accent', 'canvas'], ['belt_leather'], ['boots_work', '#2e241c']] },
  kirtle: { wear: 0.5, dirt: 0.3, items: [['kirtle', 'main', 'wool'], ['belt_leather'], ['boots_leather', '#2e241c']] },
  gown: { wear: 0.1, items: [['kirtle', 'main', 'wool'], ['shoes_flat', 'accent']] },
  rebel: { wear: 0.6, dirt: 0.3, items: [['shirt_work', 'accent'], ['trousers_work', '#2e2a28'], ['coat_wool', 'main', 'leather_worn'], ['belt_leather'], ['boots_leather', '#2a201a']] },
  masked: { wear: 0.6, items: [['tunic', 'main'], ['trousers_work', '#2a2624'], ['hood_up', '#2e2624'], ['mask_cloth', 'accent'], ['boots_leather']] },
  gray: { wear: 0.6, items: [['shirt_combat', '#3a3c40'], ['trousers_cargo', '#3a3c40'], ['vest_flak', 'main', 'painted_matte'], ['holster_belt', 'accent'], ['kneepads'], ['gloves_tactical'], ['boots_combat']] },
  street: { wear: 0.3, items: [['jacket_flight', 'main'], ['trousers_tech', '#3a3c44'], ['boots_scifi']] },
  uniform: { wear: 0.05, items: [['tunic_gold', 'main', 'suiting'], ['trousers_scifi', 'main', 'suiting'], ['sash', 'accent', 'brocade'], ['boots_riding', '#161616']] },
  cadet: { wear: 0.05, items: [['tunic_cadet', 'main', 'suiting'], ['trousers_cadet', 'main', 'suiting'], ['sash', 'accent', 'brocade'], ['belt_cadet'], ['boots_riding', '#161616']] },
  coat: { wear: 0.05, items: [['coat_officer', 'main', 'suiting'], ['trousers_scifi', 'main', 'suiting'], ['sash', 'accent', 'brocade'], ['boots_riding', '#161616']] },
  war: { wear: 0.5, dirt: 0.4, items: [['tunic_cadet', 'main'], ['trousers_cadet', '#2e2a28'], ['armour_cadet_torso', 'accent'], ['leather_bracers'], ['belt_cadet'], ['boots_combat']] },
  heavy: { wear: 0.5, dirt: 0.3, items: [['gambeson_cadet', 'main'], ['trousers_cadet', '#2e2a28'], ['armour_cadet_torso', 'accent'], ['armour_cadet_limbs', 'accent'], ['belt_cadet'], ['boots_combat']] },
  hunter: { wear: 0.6, dirt: 0.5, items: [['tunic', 'main'], ['trousers_loose', '#3a3428'], ['jerkin_leather', 'accent'], ['leather_bracers'], ['cloak_short', '#6a5a48', 'fur'], ['boots_leather']] },
  fur: { wear: 0.7, dirt: 0.4, fray: 0.3, items: [['tunic_cadet', 'main'], ['trousers_cadet', '#2e2a28'], ['armour_cadet_torso', '#3a3230'], ['leather_bracers'], ['scarf_arctic', 'accent', 'fur'], ['cloak', 'accent', 'fur'], ['boots_fur']] },
  pelt: { missing: ['eyepatch'], wear: 0.7, dirt: 0.5, fray: 0.4, items: [['tunic', 'main'], ['trousers_loose', '#2e2a28'], ['leather_bracers'], ['scarf_arctic', 'accent', 'fur'], ['cloak', 'accent', 'fur'], ['boots_leather']] },
  recruit: { wear: 0.2, items: [['tunic_cadet', '#2a2420'], ['trousers_cadet', '#2a2420'], ['armour_cadet_torso', 'main', 'gold'], ['armour_cadet_limbs', 'main', 'gold'], ['cloak_cadet', 'accent', 'wool'], ['gloves_scifi', '#2a2420'], ['boots_scifi', '#2a2420']] },
  proctor: { wear: 0.1, items: [['hardsuit_under', '#2a2420'], ['hardsuit_torso', 'main', 'gold'], ['hardsuit_arms', 'main', 'gold'], ['hardsuit_legs', 'main', 'gold'], ['cape_court', 'accent', 'wool']] },
  obsidian: { wear: 0.3, items: [['gambeson', 'main'], ['plate_cuirass', 'accent'], ['plate_pauldrons', 'accent'], ['plate_arms', 'accent'], ['plate_legs', 'accent'], ['plate_tassets', 'accent'], ['plate_sabatons', 'accent']] },
};
// `missing`: extras the wardrobe has no version of for under-18s yet.
const CAPE = { war: 'cloak_cadet', heavy: 'cloak_cadet' };

// Garments above that the wardrobe marks suitable for figures under 18.
export const MODEST = new Set(['coverall_miner', 'belt_tool', 'gloves_work', 'boots_work', 'tunic', 'trousers_work', 'belt_leather', 'kirtle', 'boots_leather', 'shoes_flat',
  'shirt_work', 'coat_wool', 'hood_up', 'mask_cloth', 'tunic_cadet', 'trousers_cadet', 'sash', 'belt_cadet', 'boots_riding', 'armour_cadet_torso', 'armour_cadet_limbs',
  'leather_bracers', 'boots_combat', 'gambeson_cadet', 'trousers_loose', 'jerkin_leather', 'cloak_short', 'scarf_arctic', 'cloak', 'boots_fur', 'cloak_cadet',
  'gloves_scifi', 'boots_scifi', 'bandana', 'gloves_leather', 'helmet_cadet']);

// Colours of the fixed under-layer cast gives figures under 18, matched to what goes over it.
function cover(d) {
  const it = attire(d, '#000000', 'crop').items, top = it[0].hex, low = it.find(i => /trousers/.test(i.id))?.hex || top;
  return { top, bottom: low };
}

function attire(d, hairColor, style) {
  const k = KITS[d.kit], [main, accent] = d.col || ['#8c8c8c', '#6a6a6a'], pick = c => (c === 'main' ? main : c === 'accent' ? accent : c);
  const items = k.items.map(([id, c, fabric]) => ({ id, ...(c ? { hex: pick(c) } : {}), ...(fabric ? { fabric } : {}) }));
  if (d.cape) items.push({ id: CAPE[d.kit] || 'cloak', hex: d.cape, fabric: 'wool' });
  for (const id of d.extra || []) if (!k.missing?.includes(id)) items.push({ id, ...(id === 'bandana' ? { hex: '#8a2a20' } : id === 'gloves_leather' ? { hex: '#e8e0e0' } : {}) });
  const hair = { style, hex: hairColor, ...(d.grey ? { grey: d.grey } : {}), ...(d.tip ? { tip: d.tip } : {}) };
  return { items, colors: { main, trim: accent }, hair, wear: k.wear, ...(k.dirt ? { dirt: k.dirt } : {}), ...(k.fray ? { fray: k.fray } : {}) };
}

// What art/roster.py builds for each body.
function roster() {
  const src = fs.readFileSync(path.join(HERE, '../art/roster.py'), 'utf8'), out = {};
  const consts = Object.fromEntries([...src.matchAll(/\b([A-Z0-9]+(?:, [A-Z0-9]+)*) = ('[^'\n]+'(?:, '[^'\n]+')*)/g)].flatMap(([, a, b]) => { const v = b.split(', ').map(x => x.slice(1, -1)); return a.split(', ').map((k, i) => [k, v[i]]); }));
  const val = t => (!t ? undefined : t.startsWith("'") ? t.slice(1, -1) : consts[t]);
  const hero = new Set([...src.match(/HERO = \{([^}]*)\}/)[1].matchAll(/'(\w+)'/g)].map(m => m[1]));
  for (const [, name, body] of src.matchAll(/@who\ndef (\w+)\(\):([\s\S]*?)(?=\n@who|\n# -|\nHERO|\ndef )/g)) {
    const call = body.match(/(red|gold|person|masked)\(([^)]*)\)/) || [], args = (call[2] || '').split(/,\s*/).map(s => s.trim());
    const masked = call[0].startsWith('masked'), src2 = masked ? body.match(/F\((\w+), '(\w+)'\), '(#[0-9a-f]+)'/) : null;
    const dress = [...body.matchAll(/\b(miner|uniform|war|armor|gray|masked)\(f([^)]*)\)/g)][0];
    const pieces = [...body.matchAll(/f\.(\w+)\(/g)].map(m => m[1]).filter(p => !['swatch', 'hide_legs', 'mark', 'paint'].includes(p));
    out[name] = {
      source: masked ? [consts[src2[1]], src2[2]] : [val(args[0]), val(args[1])],
      hair: masked ? undefined : val(args[2]) || (call[1] === 'red' ? consts.AUBURN : call[1] === 'gold' ? consts.BLOND : undefined),
      outfit: masked ? 'masked' : dress ? dress[1] : 'custom', pieces: [...new Set(pieces)],
      colors: [...new Set([...body.matchAll(/'(#[0-9a-f]{6})'/g)].map(m => m[1]))],
      marks: [...body.matchAll(/mark\('(\w+)'\)/g)].map(m => m[1]),
      hero: hero.has(name),
    };
  }
  return out;
}

function voices() {
  const py = `import sys, json\nsys.dont_write_bytecode = True\nsys.path.insert(0, sys.argv[1])\nfrom cast import CAST\nprint(json.dumps({k: v[4] for k, v in CAST.items()}))`;
  const all = JSON.parse(execFileSync('python3', ['-c', py, path.join(HERE, '../voice')], { encoding: 'utf8' }));
  // Keep manner and accent only: the voice briefs describe older speakers than the book does.
  return Object.fromEntries(Object.entries(all).map(([k, v]) => [k, v.replace(/^[^.]*?\.\s/, '')]));
}

function legacy(name, R, S) {
  const m = pack(`cast/${name}.bin`).meta, b = S.bodies[name] || {};
  const bytes = fs.readdirSync(asset('cast')).filter(f => f.split(/[._]/)[0] === name).reduce((a, f) => a + fs.statSync(asset(`cast/${f}`)).size, 0);
  return { body: name, sex: m.f ? 'f' : 'm', height: round((m.eye[1] + 0.12) * (m.s || 1)), scale: m.s || 1, verts: m.n, shapes: m.shapes || [], kb: Math.round(bytes / 1024), ...R[name],
    screenS: round(b.present || 0, 1), ...(b.crowd ? { crowdS: round(b.crowd, 1) } : {}) };
}

function recipe(id, d, tier, seed) {
  const C = CASTES[d.c], hair = d.hair?.[1] || C.hair, style = d.hair?.[0] || (d.s === 'f' ? 'ponytail' : 'crop');
  const skin = { tone: d.tone ?? C.tone, ...(d.skin || {}) };
  if (d.scar) skin.scars = [...(skin.scars || []), { at: 'cheekR', len: 0.05, angle: 70 }];
  const r = { seed, sex: d.s, age: d.age, height: d.h, build: d.b || 'average', ancestry: d.anc || C.anc, ...(d.face ? { face: d.face } : {}), skin,
    eyes: { color: d.eyes || C.eyes }, hair: { color: hair }, tier, tags: [d.c, ...(d.house ? [d.house] : [])], attire: attire(d, hair, style) };
  if (d.base) r.base = d.base;
  const young = [].concat(d.age)[0] < 18;
  if (d.age < 18) r.minor = true;
  if (young) r.cover = cover(d);
  const extra = COSTUMES[id];
  if (extra) r.costumes = Object.fromEntries(Object.entries(extra).map(([k, c]) => {
    if (c.gold) { const G = GOLD_DARROW, g = CASTES.gold; return [k, { age: G.age, height: G.h, build: G.b, eyes: { color: g.eyes }, hair: { color: G.hair[1] }, skin: { tone: 0.2 }, tags: ['gold', 'mars'], cover: cover(c), attire: attire(c, G.hair[1], c.hair || G.hair[0]) }]; }
    return [k, { ...(young ? { cover: cover(c) } : {}), attire: attire({ ...c, grey: d.grey }, hair, c.hair || style) }];
  }));
  return r;
}

export function main() {
  const S = survey(), R = roster(), V = voices(), bodies = list('cast');
  const lines = {}, seen = new Set(), alias = {};
  for (const s of scenes(false)) {
    for (const [l] of sceneLines(s.scene.steps)) {
      if (seen.has(l.id)) continue; seen.add(l.id);
      const e = (lines[l.w] ||= { lines: 0, narration: 0, first: s.ch, last: s.ch }); e.lines++; if (l.n) e.narration++; e.last = s.ch;
      if (l.as) (alias[l.w] ||= new Set()).add(ALIAS[l.as] || l.as);
    }
    for (const c of s.scene.cast) if (c.as) (alias[c.w] ||= new Set()).add(ALIAS[c.as] || c.as);
  }
  const missing = Object.keys({ ...lines, ...S.people }).filter(w => !PEOPLE[w] && !EXTRAS[CAST[w]?.body]);
  if (missing.length) throw new Error(`no notes for ${missing}`);

  const people = Object.entries(PEOPLE).map(([id, d]) => {
    const P = S.people[id] || { present: 0, speaking: 0, focus: 0, bodies: {}, scenes: new Set(), roles: new Set() }, C = CASTES[d.c], L = lines[id];
    const chapters = [...P.scenes].map(s => parseInt(s)).concat(L ? [L.first, L.last] : []);
    const looks = Object.entries(COSTUMES[id] || {}).map(([k, c]) => ({ id: `${id}:${k}`, body: c.body, wardrobe: c.wear, traits: c.traits, ...(c.gold ? { age: GOLD_DARROW.age, height: GOLD_DARROW.h, look: GOLD_DARROW.look } : {}) }));
    return { id, name: CAST[id].name, caste: d.c, house: d.house, sex: d.s, age: d.age, ageSource: d.stated ? 'book' : 'inferred', minor: d.age < 18 || undefined,
      height: d.h, build: d.b, ancestry: d.anc || C.anc, skinTone: d.tone ?? C.tone, hair: { style: d.hair[0], color: d.hair[1], grey: d.grey, tip: d.tip }, eyes: d.eyes || C.eyes, sigil: C.sigil,
      look: d.look, wardrobe: d.wear, traits: [...(d.traits || []), ...(d.scar ? ['crescent scar on the right cheek'] : [])], posture: d.posture || 'neutral', gait: d.gait, rest: d.rest, manner: V[id],
      aliases: alias[id] ? [...alias[id]] : undefined, tier: HEROES.has(id) ? 'hero' : P.present ? 'support' : 'voice-only',
      screenS: round(P.present, 1), speakingS: round(P.speaking, 1), focusS: round(P.focus, 1), lines: L?.lines || 0, narration: L?.narration || undefined,
      scenes: P.scenes.size, chapters: chapters.length ? [Math.min(...chapters), Math.max(...chapters)] : [], roles: [...P.roles].sort(),
      defaultBody: id === 'darrow' ? 'darrowHome' : CAST[id].body, costumes: looks.length ? looks : undefined, bodies: secs(P.bodies) };
  }).sort((a, b) => b.screenS - a.screenS).map((p, i) => ({ rank: i + 1, ...p }));

  const extras = Object.entries(EXTRAS).map(([id, d]) => {
    const B = S.bodies[id] || { present: 0, crowd: 0, who: new Set() };
    return { id, caste: d.c, sex: d.s, age: d.age, look: d.look, screenS: round(B.present, 1), crowdS: round(B.crowd, 1), parts: [...B.who].sort(),
      crowds: Object.keys(CROWDS).filter(c => CROWDS[c].bodies.includes(id)) };
  }).sort((a, b) => b.screenS + b.crowdS - a.screenS - a.crowdS);

  write('cast.json', {
    about: 'Ranked by seconds on screen in one playthrough. focusS is time the camera favours the character. Ages from the book or inferred; minors stay at their age and everyone is fully dressed.',
    castes: Object.fromEntries(Object.entries(CASTES).map(([k, c]) => [k, c])),
    houses: Object.fromEntries(Object.entries(HOUSE).map(([k, c]) => [k, hex(c)])),
    people, extras,
    crowds: Object.fromEntries(Object.entries(CROWDS).map(([k, c]) => [k, { ...c, dyes: c.dyes.map(hex), screenS: round(S.crowds[k] || 0, 1) }])),
    parts: Object.fromEntries(Object.entries(CAST).map(([k, c]) => [k, { ...c, dye: hex(c.dye), tint: hex(c.tint) }])),
    bodies: Object.fromEntries(bodies.map(b => [b, legacy(b, R, S)])),
  });

  const cast = {};
  Object.entries(PEOPLE).forEach(([id, d], i) => { if (S.people[id]) cast[id] = recipe(id, d, HEROES.has(id) ? 'hero' : 'support', 100 + i); });
  Object.entries(EXTRAS).forEach(([id, d], i) => {
    const h = d.h || (d.c === 'red' ? 1.65 : d.c === 'gold' ? 1.9 : 1.78) - (d.s === 'f' ? 0.1 : 0);
    const r = recipe(id, { ...d, h }, 'extra', 500 + i);
    if (d.c !== 'red' && d.c !== 'obsidian') { delete r.ancestry; delete r.skin; } // left to the seed, for variety
    cast[id] = { ...r, count: 3 };
  });
  write('cast.recipe.json', { defaults: { tier: 'support' }, cast });
}
if (isMain(import.meta.url)) main();
