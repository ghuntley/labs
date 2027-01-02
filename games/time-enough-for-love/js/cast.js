// Who is who: the name shown in subtitles and the body each part wears.
const C = (name, body, dye, o) => ({ name, body, dye, ...o });
const KHAKI = 0x6e6446;

export const CAST = {
  laz: C('Lazarus Long', 'laz'), ira: C('Ira Weatheral', 'ira'), justin: C('Justin Foote', 'justin'),
  minerva: C('Minerva', 'minerva', undefined, { holo: true, glow: 0.4 }), athene: C('Athene'),
  ishtar: C('Ishtar', 'ishtar'), galahad: C('Galahad', 'galahad'), tech1: C('Technician', 'tech'), tech2: C('Technician', 'tech'),
  watcher: C('Watcher', 'watcher', 0x2a2c32),
  gramp: C('Gramp', 'gramp'), dave: C('David Lamb', 'dave'), officer: C('Officer', 'officer'), fencer: C('Fencer', 'fencer'),
  merchant: C('Merchant', 'merchant'), crowd: C('The crowd', 'robed', 0x7a5a3a), guard: C('Guard', 'robed', 0x6a1e1e),
  noisy: C('Noisy', 'noisy'), trader: C('Trader of Torheim', 'trader'), cook: C('The cook', 'cook'), libby: C('Andy Libby'),
  buck: C('Buck', 'buck'), clyde: C('Clyde Leamer', 'clyde'), duke: C('Duke Warwick', 'duke'), zack: C('Zaccur Briggs', 'zack'),
  montgomery: C('Montgomery', 'outlaw'), darby: C('Darby', 'outlaw', undefined, { tint: 0xc8b8a0, scale: 0.97 }), raider: C('Raider', 'outlaw', undefined, { tint: 0xa8b0c0 }),
  mule: C('', 'mule'), mule2: C('', 'mule2'), dog: C('', 'dog'), dog2: C('', 'dog2'), loper: C('Loper', 'loper'), bull: C('Bull', 'bull'),
  settler: C('Fellow settler', 'settler', 0x7a5a3a),
  constable: C('Constable', 'constable'), smith: C('Tom Heimenz', 'smith'), chaddock: C('Doctor Chaddock', 'lawyer'), chapman: C('Arthur Chapman', 'lawyer'),
  hustler: C('Pool hustler', 'townsman', 0x5a4a6a), brian: C('Captain Smith', 'brian'), recruit: C('Recruit', 'soldier', KHAKI),
  lieutenant: C('Lieutenant', 'trench', 0x5e5a40), dinkowski: C('Private Dinkowski', 'dinky'), schultz: C('Private Schultz', 'trench', KHAKI),
  gray: C('A gray voice'), briggs: C('Carolyn Briggs'),
};
export const BEASTS = new Set(['buck', 'mule', 'mule2', 'bull', 'cow', 'dog', 'dog2', 'goat', 'loper', 'dragon']);

export const DYES = [0x7a3a2a, 0x3a4a6a, 0x4a5a3a, 0x8a6a40, 0x5a4a5a, 0x6a5a48, 0x4a4a50];
export const PEER_DYES = [0xa83a2a, 0x2a6a9a, 0x3a8a4a, 0xc0902a, 0x7a3a9a, 0x2a8a8a, 0xc0602a, 0x9a2a6a];
const PEER_SIGNS = ['#ff8a78', '#80c0ff', '#8ae0a0', '#ffd070', '#d0a0ff', '#80e8e8', '#ffa868', '#ff98d0'];
// Each traveller's shirt and the brighter sign that marks them.
export function peerLook(id) { let h = 7; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; const i = h % PEER_DYES.length; return { dye: PEER_DYES[i], sign: PEER_SIGNS[i] }; }
// What other players wear in each chapter.
export const peerBody = ch => (ch >= 13 ? 'soldier' : ch >= 11 ? 'townsman' : ch === 8 || ch === 9 || ch === 7 ? 'settler' : 'colonist');

export const nameOf = w => CAST[w]?.name || (w ? w[0].toUpperCase() + w.slice(1) : '');

// The body and dress for a part in a given scene.
export function dress(w, body, ch = 0) {
  const c = CAST[w] || CAST.settler;
  const o = { body: body || c.body || 'colonist', dye: body && body !== c.body ? undefined : c.dye, tint: c.tint, scale: c.scale, width: c.width, glow: c.glow, holo: c.holo };
  if (!c.body && !body) o.dye = DYES[w.length % DYES.length];
  if (w === 'crowd' && ch === 7) { o.body = 'settler'; o.dye = 0x4a5a6a; }
  if (w === 'ishtar' || w === 'galahad') if (ch >= 10) o.tint = 0xe8dcc8;
  return o;
}
