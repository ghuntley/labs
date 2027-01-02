// Who is who: the name shown in subtitles and the body each part wears.
const C = (name, body, dye, o) => ({ name, body, dye, ...o });

export const HOUSE = { mars: 0x8a1a14, ceres: 0xb08a20, minerva: 0x2a4a9a, diana: 0x2e6a3a, apollo: 0xc8b8e0, jupiter: 0x5a3a8a, pluto: 0x2a2a30, rogue: 0x5a4a3a, dummy: 0x707880 };
const HOUSE_NAME = { mars: 'Mars', ceres: 'Ceres', minerva: 'Minerva', diana: 'Diana', apollo: 'Apollo', jupiter: 'Jupiter', pluto: 'Pluto' };

export const CAST = {
  darrow: C('Darrow', 'darrow'), eo: C('Eo', 'eo'), narol: C('Uncle Narol', 'narol'), kieran: C('Kieran', 'kieran'), loran: C('Loran', 'loran'),
  barlow: C('Old Barlow', 'minerA'), mother: C('Mother', 'mother'), dago: C('Dago', 'dago'), dio: C('Dio', 'eo', undefined, { tint: 0xe8d8d0 }),
  dan: C('Ugly Dan', 'dan'), bridge: C('Bridge', 'bridge'), podginus: C('MineMagistrate Podginus', 'podginus'), lune: C('Octavia au Lune'),
  augustus: C('Nero au Augustus', 'augustus'), gray: C('Gray', 'tinpot'), gray2: C('Gray', 'tinpot'), crow: C('Obsidian', 'crow'), crow2: C('Obsidian', 'crow'),
  guard: C('Sentry', 'soldier', HOUSE.mars), girl: C('Sentry', 'soldier2', HOUSE.mars),
  dancer: C('Dancer', 'dancer'), harmony: C('Harmony', 'harmony'), ralph: C('Ralph', 'ralph'), bouncer: C('Doorman', 'bouncer'), mickey: C('Mickey', 'mickey'),
  evey: C('Evey', 'evey'), matteo: C('Matteo', 'matteo'), clerk: C('Official', 'clerk'),
  cassius: C('Cassius', 'cassius'), julian: C('Julian', 'julian'), sevro: C('Sevro', 'sevro'), mustang: C('Mustang', 'mustang'), roque: C('Roque', 'roque'),
  fitchner: C('Fitchner', 'fitchner'), titus: C('Titus', 'titus'), antonia: C('Antonia', 'antonia'), priam: C('Priam', 'priam'), quinn: C('Quinn', 'quinn'),
  lea: C('Lea', 'lea'), vixus: C('Vixus', 'vixus'), pollux: C('Pollux', 'pollux'), pax: C('Pax', 'pax'), tamara: C('Tamara', 'tamara'), tactus: C('Tactus', 'tactus'),
  lilath: C('Lilath', 'lilath'), milia: C('Milia', 'milia'), nyla: C('Nyla', 'nyla'), novas: C('Novas', 'novas'), jackal: C('The Jackal', 'jackal'),
  apollo: C('Proctor Apollo', 'apollo'), mercury: C('Proctor Mercury', 'mercury'), jupiter: C('Proctor Jupiter', 'jupiter'), ceres: C('Proctor Ceres', 'ceres'),
  clintus: C('Director Clintus', 'clintus'), thistle: C('Thistle', 'howler2'), clown: C('Clown', 'howler'), howler: C('Howler', 'howler'), howler2: C('Howler', 'howler2'),
  dummy: C('Training dummy', 'knight', HOUSE.dummy, { pale: 0.5, glow: 0.08 }), rogue: C('Oathbreaker', 'soldier', HOUSE.rogue),
  flyer: C('Gold', 'lancer', 0xc8a040), peer: C('Howler', 'lancer', 0x8a1a14),
};
// Rank and file of each House: <house>1, <house>2, <house>3.
for (const h of Object.keys(HOUSE)) if (h !== 'dummy') {
  const n = HOUSE_NAME[h] ? `House ${HOUSE_NAME[h]}` : 'Oathbreaker';
  CAST[h + '1'] = C(n, 'soldier', HOUSE[h]); CAST[h + '2'] = C(n, 'soldier2', HOUSE[h]); CAST[h + '3'] = C(n, h === 'rogue' ? 'soldier' : 'knight', HOUSE[h]);
}
export const troop = (foe, i) => (foe === 'gray' ? 'gray' : foe === 'dummy' || foe === 'narol' ? foe : HOUSE[foe] ? foe + (1 + (i % 3)) : 'rogue1');

export const ALIAS = { gamma: 'Gamma miner', voice: 'A voice', june: 'June', rogue: 'Oathbreaker', lure: "Mustang's voice", lucian: 'Lucian', sentry: 'Captive sentry', besieger: 'Besieger' };

export const CROWDS = {
  gold: { bodies: ['noble', 'noble2'], dyes: [0x1c1c24, 0x6a1a1a, 0x2a3a6a, 0x8a7a60, 0x3a5a4a, 0x5a3a6a], clips: ['stand', 'listen', 'stand'] },
  seated: { bodies: ['noble', 'noble2'], dyes: [0x1c1c24, 0x6a1a1a, 0x2a2a34], clips: ['table'] },
  miners: { bodies: ['minerA', 'redA'], dyes: [0x8a4a2a, 0x7a3a22, 0x9a5a30], clips: ['stand', 'listen', 'laugh', 'stand'] },
  reds: { bodies: ['redA', 'redB', 'minerA'], dyes: [0x8a2a1a, 0x9a4a24, 0x6a2a20, 0xa06030], clips: ['stand', 'listen', 'think'] },
  dance: { bodies: ['redA', 'redB'], dyes: [0xa02a1a, 0xb0602a, 0x8a2a30], clips: ['dance', 'dance', 'clap', 'cheer'] },
  silent: { bodies: ['redA', 'redB', 'minerA'], dyes: [0x7a2a1a, 0x6a3a24, 0x5a2a20], clips: ['stand', 'mourn', 'stand'] },
  city: { bodies: ['citizen', 'citizen2'], dyes: [0x3a6a3a, 0x6a4a2a, 0x3a4a7a, 0x8a6a20, 0x7a7a80, 0x8a4a20], clips: ['stand', 'listen'] },
  mars: { bodies: ['soldier', 'soldier2'], dyes: [0x7a1a14, 0x5a2a20, 0x8a2a1a], clips: ['stand', 'listen', 'think'] },
  army: { bodies: ['soldier', 'soldier2', 'howler'], dyes: [0x7a1a14, 0x2a4a9a, 0xa08020, 0x2e6a3a, 0x5a4a3a], clips: ['stand', 'listen', 'cheer'] },
};

export const PEER_DYES = [0xa83a2a, 0x2a6a9a, 0x3a8a4a, 0xc0902a, 0x7a3a9a, 0x2a8a8a, 0xc0602a, 0x9a2a6a];
const PEER_SIGNS = ['#ff8a78', '#80c0ff', '#8ae0a0', '#ffd070', '#d0a0ff', '#80e8e8', '#ffa868', '#ff98d0'];
// Each packmate's colours and the brighter sign that marks them.
export function peerLook(id) { let h = 7; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; const i = h % PEER_DYES.length; return { dye: PEER_DYES[i], sign: PEER_SIGNS[i] }; }

export const nameOf = w => CAST[w]?.name || (w ? w[0].toUpperCase() + w.slice(1) : '');

// What Darrow wears as the story goes on.
export function heroBody(ch, body, set) {
  if (body === 'armor') return 'darrowArmor';
  if (body === 'gold') return ch < 20 ? 'darrowSuit' : 'darrow';
  if (ch <= 1 || (ch === 2 && (set === 'mine' || set === 'staging'))) return 'darrowRed';
  if (ch < 13) return 'darrowHome';
  if (ch < 20) return 'darrowSuit';
  return ch >= 34 ? 'darrowFur' : 'darrow';
}
const WORN = { masked: 'masked1', masked2: 'masked2', oneeye: 'sevroEye' };

// The body and dress for a part in a given scene.
export function dress(w, body, ch = 0, set) {
  const c = CAST[w] || CAST.rogue1;
  const o = { body: c.body || 'soldier', dye: c.dye, tint: c.tint, scale: c.scale, pale: c.pale, glow: c.glow };
  if (w === 'darrow') o.body = heroBody(ch, body, set);
  else if (body) o.body = WORN[body] || body;
  else if (w === 'mustang' && ch >= 34 && ch < 43) o.body = 'mustangFur';
  else if (w === 'sevro' && ch >= 38) o.body = 'sevroEye';
  if (w === 'girl' && ch === 26) o.dye = HOUSE.minerva;
  return o;
}
export const mountOf = w => (w === 'darrow' ? 'quietus' : w === 'mustang' || w === 'novas' || w === 'lilath' ? 'horse' : 'horse2');
