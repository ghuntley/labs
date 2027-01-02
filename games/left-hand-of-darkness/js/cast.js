// Who is who: the name shown in subtitles and the body each part wears.
const C = (name, body, dye, o) => ({ name, body, dye, ...o });
const GREY = 0x55565a, ORG = 0x4a5058, ROYAL = 0x7a1a1a, SHADE = { pale: 0.75, glow: 0.12 };

export const CAST = {
  genly: C('Genly Ai', 'genly'), estraven: C('Estraven', 'estraven'), argaven: C('King Argaven', 'argavenDark'), tibe: C('Tibe', 'tibe'),
  faxe: C('Faxe', 'faxe'), ashe: C('Ashe Foreth', 'ashe'), obsle: C('Obsle', 'obsle'), yegey: C('Yegey', 'yegey'), shusgis: C('Shusgis', 'shusgis'),
  slose: C('Slose', 'slose'), gaum: C('Gaum', 'gaum'), host: C('The landlady', 'host'), goss: C('Goss', 'youth', 0x6a5a40),
  // voices that tell
  teller: C('The teller'), chorhawa: C('Chorhawa', 'elder'), oppong: C('Ong Tot Oppong', 'heohhew', undefined, { tint: 0xc8b8a0 }), tuhulme: C('Tuhulme the High Priest'), myth: C('The old telling'),
  // tales
  getheren: C('Getheren', 'folk3', 0x3a4a6a), hode: C('Hode', 'youth', 0xd0d8e8, { pale: 0.6, glow: 0.1 }), hearthman: C('Hearthman of Shath', 'folk', 0x6a2a20), hearthman2: C('Another of Shath', 'guard', 0x5a3a2a),
  traveller: C('A traveller', 'folk2', 0x6a5a3a), berosty: C('Lord Berosty', 'folk3', 0x6a1a2a, { width: 1.08 }), odren: C('Odren the Weaver', 'robed', 0x8a8070), herbor: C('Herbor', 'youth', 0x3a5a4a),
  arek: C('Arek of Estre', 'youth', 0x7a3a2a), stokven: C('Therem of Stok', 'folk2', 0x2e4a6a), young: C('Young Estraven', 'folk', 0x7a3a2a, { scale: 0.97 }), oldsorve: C('Old Sorve'),
  warder: C('Gate warder', 'guard', 0x5a3a2a), raider: C('Kinsman of Estre', 'folk3', 0x2a2a30),
  meshe: C('Meshe', 'robed', 0xc8b890, { glow: 0.05 }), poor: C('The poor farmer', 'folk', 0x5a4a38), tree: C('The hemmen tree'),
  shape: C('The one who bled', 'folk', 0x8090a0, SHADE), shape2: C('The one who wept', 'folk2', 0x8090a0, SHADE), shape3: C('The one who sweated', 'folk3', 0x8090a0, SHADE),
  edondurath: C('Edondurath', 'guard', 0x30343a, { scale: 1.12, width: 1.1, pale: 0.5 }), haharath: C('Haharath', 'youth', 0x8090a0, SHADE), last: C('The youngest', 'folk2', 0x8090a0, SHADE), dead: C('The dead'),
  // Karhide
  crowd: C('The crowd'), mason: C('Master mason', 'folk3', 0x6a5a48), herald: C('Royal herald'), aide: C('Palace aide'), couple1: C('', 'youth', 0x8a4a3a), couple2: C('', 'folk', 0x3a5a6a),
  adept: C('Adept', 'robed', 0x6a6050), dancer1: C('', 'elder'), dancer2: C('', 'robed', 0x7a6a50), doctor: C('Physician', 'folk2', 0x5a5048),
  cook: C('The cook', 'host', undefined, { tint: 0xc0c8d0 }), fisher: C('Fisher', 'folk3', 0x3a4a50), captain: C('Harbour captain'),
  villager: C('Villager', 'folk2', 0x6a4a30), villager2: C('Villager', 'folk', 0x4a5a3a), elder3: C('Elder of Osnoriner', 'elder'), refugee: C('', 'folk3', 0x4a4038),
  cook2: C('The cook of Kurkurast', 'host', undefined, { tint: 0xe0c8b8 }), thessicher: C('Thessicher', 'folk3', 0x5a4a30), trader: C('Trader', 'folk', 0x6a3a4a),
  healer: C('Healer', 'folk2', 0x8a8478), esvans: C('Esvans Harth', 'elder', undefined, { tint: 0xd0c0b0 }), sorve: C('Sorve Harth', 'youth', 0x6a2a24), child: C('Child', 'child', 0x7a5a2a),
  driver: C('Landboat driver'),
  // Orgoreyn
  physician: C('Physician', 'folk2', 0xb0b4b8), inspector: C('Inspector', 'folk3', ORG), mate: C('Workmate', 'folk', 0x5a5040), clerk: C('Clerk'), radio: C('Commensal radio'),
  mersen: C('Mersen', 'folk3', 0x4a3a5a), alshel: C('Alshel', 'folk', 0x3a3a48), yemenbey: C('Yemenbey', 'folk3', 0x5a4a3a, { width: 1.1 }), kaharosile: C('Kaharosile', 'folk2', 0x3a4a44),
  worker: C('Factory hand', 'folk2', 0x5a6068), sarf: C('Agent of the Sarf', 'folk3', 0x24262a), guard: C('Guard', 'guard', ORG), guard2: C('Guard', 'guard', 0x40464e),
  prisoner: C('Prisoner', 'folk', GREY), prisoner2: C('Prisoner', 'folk2', GREY), prisoner3: C('', 'folk3', GREY), prisoner4: C('', 'youth', GREY), examiner: C('Examiner'),
  asra: C('Asra', 'folk3', GREY, { width: 0.95 }), mavriva: C('Mavriva', 'elder'), watcher: C('Watcher', 'folk3', 0x24262a),
  // the Ekumen
  stabile: C('Spimolle, Stabile on Hain'), nim: C('Otie Nim'), heohhew: C('Lang Heo Hew', 'heohhew'), envoy: C('', 'envoy', 0x6a7a90),
  trekker: C('Fellow traveller', 'trekker', 0x8a3a2a),
};
for (let i = 1; i <= 8; i++) CAST['seer' + i] = C('', i % 3 === 0 ? 'folk2' : 'robed', [0x4a4038, 0x5a5048, 0x3e3a36, 0x6a5a48][i % 4]);

export const DYES = [0x7a2a24, 0x2e4a6a, 0x3a5a3a, 0x8a6a30, 0x5a3a5a, 0x6a5038, 0x4a4a50];
export const PEER_DYES = [0xa83a2a, 0x2a6a9a, 0x3a8a4a, 0xc0902a, 0x7a3a9a, 0x2a8a8a, 0xc0602a, 0x9a2a6a];
const PEER_SIGNS = ['#ff8a78', '#80c0ff', '#8ae0a0', '#ffd070', '#d0a0ff', '#80e8e8', '#ffa868', '#ff98d0'];
// Each traveller's coat and the brighter sign that marks them.
export function peerLook(id) { let h = 7; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; const i = h % PEER_DYES.length; return { dye: PEER_DYES[i], sign: PEER_SIGNS[i] }; }

export const nameOf = w => CAST[w]?.name || (w ? w[0].toUpperCase() + w.slice(1) : '');

// The body and dress for a part in a given scene.
export function dress(w, body, ch = 0) {
  const c = CAST[w] || CAST.villager;
  const o = { body: body || c.body || 'folk', dye: body && body !== c.body ? undefined : c.dye, tint: c.tint, scale: c.scale, width: c.width, pale: c.pale, glow: c.glow };
  if (!c.body && !body) o.dye = DYES[w.length % DYES.length];
  if ((w === 'guard' || w === 'guard2') && (ch < 6 || ch >= 19)) o.dye = ROYAL;
  if (w === 'mavriva') { o.body = 'trekker'; o.dye = 0x6a5a48; }
  return o;
}
// What a companion wears on the road.
export const roadBody = (w, ch) => (ch >= 14 && ch <= 19 ? (w === 'genly' ? 'genlyIce' : w === 'estraven' ? 'harthIce' : undefined) : undefined);
