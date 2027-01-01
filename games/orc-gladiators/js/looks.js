// How each fighter is dressed and armed.
export const SKINS = [[1, 1, 1], [0.82, 0.95, 0.8], [1.25, 0.95, 0.72], [0.78, 0.82, 0.86], [1.1, 1.08, 0.85], [0.95, 0.78, 0.7]];
const CLOTH = { axe: [1.0, 0.16, 0.1], fang: [0.22, 0.3, 0.16], bow: [0.75, 0.42, 0.12], staff: [0.14, 0.36, 0.8] };

export function heroLook(id, wt, at, skin = 0) {
  const p = ['body', 'head', 'loinF', 'loinB'];
  const both = (n, t) => { if (t) p.push(`${n}L${t}`, `${n}R${t}`); };
  if (!at) p.push('shackleL', 'shackleR');
  let style = id, R = `${id}${wt}`, L = null;
  switch (id) {
    case 'axe':
      p.push('topknot', 'harness');
      if (at === 1) p.push('paulL1', 'tasset1'); if (at === 2) p.push('paulL2', 'paulR2', 'tasset2');
      both('bracer', at); break;
    case 'fang':
      style = 'twin'; L = R; p.push('hood');
      if (at) p.push('jerkin'); else p.push('harness');
      if (at === 2) p.push('tasset2');
      both('bracer', at); break;
    case 'bow':
      L = R; R = null; p.push('mohawk', 'pelt');
      if (at === 2) p.push('paulR2', 'tasset1'); else if (at) p.push('tasset1');
      both('bracer', at); break;
    case 'staff':
      p.push('mane', 'fetish');
      if (at === 2) p.push('paulL2', 'tasset2'); else if (at) p.push('tasset1');
      both('bracer', at); break;
  }
  return { model: 'orc', parts: p, style, R, L, tint: SKINS[skin % SKINS.length], tint2: CLOTH[id], height: 2.3, hold2: 0.46, ws: { axe: 1.12, fang: 1.2, bow: 1.2, staff: 1.1 }[id] };
}

const H = (parts, o) => ({ model: 'human', parts: ['body', ...parts], height: 1.95, jaw: 0, ...o });
export const LOOKS = {
  footman: H(['kettle', 'tabard'], { style: 'sword', R: 'sword', shield: 'shield', tint2: [0.2, 0.3, 0.75] }),
  archer: H(['cowl'], { style: 'xbow', R: 'xbow', tint2: [0.25, 0.4, 0.3] }),
  priest: H(['mitre', 'robe'], { style: 'caster', R: 'mace', tint2: [0.9, 0.6, 0.15], stride: 0.6 }),
  knight: H(['helm', 'plate', 'tabard'], { style: 'sword', R: 'sword', shield: 'shield', tint2: [0.2, 0.3, 0.75], cape: 0x24386a }),
  justicar: H(['helm', 'regalia', 'tabard'], { style: 'sword', R: 'gsword', shield: 'gshield', ws: 0.8, tint2: [0.9, 0.85, 0.7], all: [1.5, 1.35, 1.1], cape: 0xd8d0c0 }),
  warden: H(['crown', 'regalia', 'tabard'], { style: 'axe', R: 'hammer', ws: 0.72, hold2: 0.32, tint2: [0.6, 0.08, 0.1], cape: 0x6a0c10 }),
  wolf: { model: 'wolf', anim: 'quad', height: 1.4 },
  spirit: { model: 'wolf', anim: 'quad', height: 1.4, ghost: true },
  spider: { model: 'spider', anim: 'spider', height: 1.3 },
  ogre: { model: 'ogre', parts: ['body'], style: 'club', R: 'club', ws: 1.25, height: 3.1, jaw: 0.3 },
  colossus: { model: 'colossus', parts: ['body'], style: 'fist', height: 3.9, jaw: 0.3, glow: 4 },
};
