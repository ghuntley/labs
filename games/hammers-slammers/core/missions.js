// Turns a script chapter into a playable mission.
import { CHAPTERS } from './story.js';
import { hashStr } from './util.js';

export const ACTS = [
  null,
  { name: 'But Loyal to His Own', years: '2704–2711' },
  { name: 'Under the Hammer', years: '2712–2720' },
  { name: 'Rolling Hot', years: '2725–2735' },
  { name: 'Wearing the Lion', years: '2737–2739' },
  { name: 'Detached Duty', years: 'Open contracts' },
];

// Per-chapter staging that the script leaves to the engine. Keys inside `ph` are phase indexes.
const EXTRA = {
  auxiliaries: { dmgK: 0.6, rateK: 0.8, tutorial: true },
  york: { ph: { 0: { conv: 3 } } },
  weststar: { opts: { riverLeg: 0 } },
  squires: { noArty: true, ph: { 1: { obj: 'survivor' }, 2: { obj: 'survivor' } }, watchers: true },
  bailey: { allyNames: ["Broglie's tank", "Slick's tank"] },
  primavera: { allyNames: ['Blue Steel'], ph: { 1: { obj: 'jeep' }, 2: { obj: 'site' }, 4: { obj: 'prize' } } },
  pohwiel: { ph: { 3: { civ: 2 } }, allyNames: ["Pritchard's tank"] },
  curwin: { noSurrender: true, dmgK: 1.1, ph: { 3: { stay: true, crippled: true } } },
  sulewesi: { ph: { 2: { close: true } } },
  thrush: { allyNames: ["Pritchard's tank"], ph: { 0: { stay: true } } },
  aberdeen: { close: true },
  bamberia: { allyNames: ["Slick's tank"], ph: { 0: { stay: true, ambush: true } } },
  meridienne: { surrenderK: 1.5 },
  ambiorix: { ph: { 3: { obj: 'hoodoo' } } },
  beresford: { ph: { 0: { close: true } } },
  oltenia: { waves: 2, ph: { 1: { objName: 'Ranch station' } }, allyNames: ['', 'Oltenian regulars'] },
  kobold: { fire: true, allyNames: ["Pritchard's tank", "Jenne's tank"] },
  progress: { ph: { 0: { stay: true } } },
  kohang: { opts: { riverLeg: 1 }, ph: { 2: { spotter: true } }, dmgK: 0.85 },
  kerwi: { ph: { 0: { objName: 'Castle gate' } } },
  friesland: { a4: true },
  peace: { a4: true },
  auerstadt: { a4: true },
  trenches: { ph: { 0: { stay: true }, 2: { objName: 'Firebase' }, 3: { objName: 'Rail crew' } } },
  yansworld: { opts: { fort: true }, ph: { 1: { close: true }, 3: { obj: 'tent' }, 4: { civ: 1 } } },
  kanturk: { a4: true, ph: { 0: { stay: true }, 2: { objName: 'Fort Independence' } } },
  eastport: { a4: true, ph: { 0: { obj: 'survivor' } } },
  acrington: { ph: { 3: { obj: 'cabin' } } },
  falls: { ph: { 1: { convType: 'pow', conv: 3 } } },
  linefire: { ph: { 2: { obj: 'gas', civ: 1, noArty: true } } },
  yourback: { ph: { 0: { civ: 2 }, 2: { objName: 'Supply depot' } } },
  fortress: { opts: { fort: true }, ph: { 2: { obj: 'survivor' } } },
  grace: { ph: { 0: { conv: 1 }, 1: { capture: true } } },
  relief: { ph: { 0: { conv: 2 }, 1: { objName: 'Stricken tank' } } },
  inquiry: { ph: { 1: { civ: 3 } } },
  allies: { ph: { 0: { stay: true }, 1: { stay: true }, 2: { stay: true } } },
  media: { ph: { 1: { civ: 1 } } },
};

export function missionFor(ch, flags = {}) {
  const i = typeof ch === 'number' ? ch : CHAPTERS.indexOf(ch);
  ch = CHAPTERS[i];
  const c = ch.cfg, X = EXTRA[ch.id] || {};
  const phases = ch.steps.filter(s => s.t === 'fight').map((s, k) => ({ k: s.k, goal: s.goal, secs: s.secs, foes: { ...s.foes }, lines: s.lines, ...(X.close ? { close: true } : {}), ...(X.ph?.[k] || {}) }));
  // choices made in the field
  if (ch.id === 'thrush') { if (flags.spare) { phases[3].foes = { skorpion: 2, m1: 3 }; } if (flags.barrage) { phases[3].foes = { skorpion: 2, m1: 2 }; } }
  if (ch.id === 'yansworld') { if (flags.medics) phases[5].foes = { gladius: 1, jeep: 3, inf: 2 }; if (flags.haste) phases[5].foes = { jeep: 2, inf: 3 }; }
  const tier = ch.act === 5 ? 0.5 : i / 32;
  return {
    id: ch.id, index: i, title: ch.title, seed: hashStr(ch.id), map: c.map, sky: c.sky, camo: c.camo || 'standard', foe: c.foe,
    veh: c.veh, vehName: c.name || X.vehName || 'Anvil', a4: !!X.a4,
    allies: (c.allies || '').split(',').filter(Boolean), allyNames: X.allyNames,
    holdFire: !!c.hold, noArty: !!X.noArty || !!c.hold, solo: !!c.solo, tutorial: !!X.tutorial, watchers: !!X.watchers, fire: !!X.fire,
    opts: { shrine: !!c.shrine, castle: !!c.castle, arcology: !!c.arcology, drop: !!c.drop, ...(X.opts || {}) },
    dmgK: X.dmgK ?? 0.75 + tier * 0.2, rateK: X.rateK ?? 0.85 + tier * 0.2, foeK: 1.05 + tier * 0.3, waves: tier > 0.45 && !c.solo ? 2 : 1, noSurrender: !!X.noSurrender, surrenderK: X.surrenderK,
    phases,
  };
}
