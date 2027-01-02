// Fixed geography of the Galaxy. Positions are in map units (radius 100).
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Spiral structure shared with the renderer (tests/foundation/art/galaxy.py).
export const ARMS = 4, TWIST = 2.3;
export const armAngle = (r, k) => k * Math.PI / 2 + TWIST * Math.log(1 + r / 12);

// id, name, radius, angle (deg), kind, blurb
const NAMED = [
  ['trantor', 'Trantor', 0, 0, 'city', 'Capital of the Galactic Empire. Seventy-five million square miles of one city, forty billion administrators, fed daily by twenty agricultural worlds.'],
  ['terminus', 'Terminus', 97, 118, 'ocean', 'Sole planet of an isolated sun on the fringe of the spiral. Poor in metals, home of Encyclopedia Foundation Number One.'],
  ['anacreon', 'Anacreon', 86, 121, 'terra', 'Once the richest prefecture of the Periphery. Twenty-five stellar systems and nineteen billion people; seat of the Nyak hunt and the Argolid Temple.'],
  ['smyrno', 'Smyrno', 90, 110, 'desert', 'Kingdom less than fifty parsecs from Terminus, and birthplace of Hober Mallow.'],
  ['konom', 'Konom', 88, 131, 'ice', 'One of the Four Kingdoms that broke from the old Province of Anacreon.'],
  ['daribow', 'Daribow', 80, 111, 'terra', 'Innermost of the Four Kingdoms named by Anselm haut Rodric.'],
  ['loris', 'Loris', 82, 129, 'desert', 'A world of the Periphery remembered for its wars in the age of the Four Kingdoms.'],
  ['askone', 'Askone', 76, 120, 'terra', 'Ancestor-worshipping world that banned atomics until Limmar Ponyets sold it gold made from iron.'],
  ['korell', 'Korell', 70, 108, 'desert', 'A republic in name, ruled by the Argo family. Site of the most unfought war on record.'],
  ['siwenna', 'Siwenna', 55, 116, 'terra', 'Former capital of the Normannic Sector, sacked by its own admiral. Home of the patrician Onum Barr.'],
  ['orsha', 'Orsha II', 49, 124, 'ice', 'Seat of the Viceroy of the Normannic Sector, twenty parsecs from Siwenna.'],
  ['santanni', 'Santanni', 62, 132, 'terra', 'Waystation on the old trade road to Trantor, famed for its silverwork.'],
  ['vega', 'Vega', 40, 150, 'ocean', 'Rich inner world and source of the finest tobacco in the Empire.'],
  ['helicon', 'Helicon', 30, 205, 'terra', 'In the Arcturus sector. Birthplace of Hari Seldon.'],
  ['arcturus', 'Arcturus', 36, 222, 'desert', 'Lameth claimed its third planet held human remains older than spaceflight.'],
  ['synnax', 'Synnax', 58, 300, 'ocean', 'Gaal Dornick\'s home at the edge of the Blue Drift, with a single moon.'],
  ['sirius', 'Sirius', 64, 250, 'ice', 'Heart of the Sirius sector, where scholars place the origin of humanity.'],
  ['sol', 'Sol', 70, 262, 'ocean', 'One candidate among several for the forgotten birthplace of the human race.'],
  ['gamma', 'Gamma Andromeda', 44, 40, 'ember', 'A badly repaired power plant on its fifth planet killed millions and ruined half the world.'],
  ['glyptal', 'Glyptal IV', 80, 100, 'ice', 'Traders\' port where Les Gorm collected a personal capsule.'],
  ['lucreza', 'Lucreza', 74, 140, 'terra', 'Far enough that only the priests\' outcry over Wienis\'s temple tax could reach it.'],
  ['redstars', 'The Red Stars', 60, 100, 'ember', 'Hunting ground of Wiscard\'s remnant pirates.'],
  ['whassal', 'Whassallian Rift', 66, 96, 'ice', 'A dark rift on the approach to Korell.'],
  ['redcorridor', 'Red Corridor', 92, 115.5, 'ember', 'Sparsely settled worlds disputed between Anacreon and Smyrno.'],
];

const PRE = ['Al', 'Bel', 'Cor', 'Dar', 'Es', 'Fen', 'Gal', 'Hor', 'Is', 'Jor', 'Kal', 'Lun', 'Mar', 'Nev', 'Or', 'Pell', 'Quen', 'Ros', 'Sar', 'Tal', 'Ul', 'Vor', 'Wen', 'Xan', 'Yr', 'Zef', 'Thal', 'Mir', 'Aur', 'Cyr'];
const MID = ['a', 'e', 'i', 'o', 'a', 'e', 'i', 'o', 'ar', 'en'];
const END = ['dor', 'nia', 'tis', 'vane', 'rix', 'mos', 'lune', 'gard', 'phis', 'sara', 'thea', 'kon', 'bar', 'nis', 'mere', 'lion', 'dax', 'reth', 'cora', 'mund'];
const KINDS = ['terra', 'ocean', 'desert', 'ice', 'terra', 'desert', 'ocean', 'ember'];

export const N_SECTORS = 180;

function build() {
  const R = rng(12067);
  const out = NAMED.map(([id, name, r, a, kind, blurb]) => {
    const t = a * Math.PI / 180;
    return { id, name, x: +(r * Math.cos(t)).toFixed(2), z: +(r * Math.sin(t)).toFixed(2), kind, blurb, named: true };
  });
  const used = new Set(out.map(s => s.name));
  let minD = 9.5, tries = 0;
  while (out.length < N_SECTORS) {
    if (++tries % 400 === 0) minD *= 0.95;
    const r = 8 + 88 * Math.pow(R(), 0.85);
    let t;
    if (R() < 0.6) t = armAngle(r, Math.floor(R() * ARMS)) + (R() - 0.5) * 0.9;
    else t = R() * Math.PI * 2;
    const x = +(r * Math.cos(t)).toFixed(2), z = +(r * Math.sin(t)).toFixed(2);
    const d = minD * (0.75 + r / 160);
    if (out.some(s => (s.x - x) ** 2 + (s.z - z) ** 2 < d * d)) continue;
    let name;
    do name = PRE[Math.floor(R() * PRE.length)] + MID[Math.floor(R() * MID.length)] + END[Math.floor(R() * END.length)]; while (used.has(name));
    used.add(name);
    out.push({ id: 's' + out.length, name, x, z, kind: KINDS[Math.floor(R() * KINDS.length)], blurb: '', named: false });
  }
  const term = out[1];
  out.forEach((s, i) => {
    s.i = i;
    s.r = +Math.sqrt(s.x * s.x + s.z * s.z).toFixed(2);
    s.d = +(Math.sqrt((s.x - term.x) ** 2 + (s.z - term.z) ** 2) / 200).toFixed(4); // depth from Terminus
    s.b = Math.min(9, Math.floor(s.d * 10));
    s.y = +((R() - 0.5) * 3 * (1.2 - s.r / 100)).toFixed(2);
    s.rich = +(0.35 + 0.5 * (1 - s.r / 100) + R() * 0.25).toFixed(3);
  });
  out[0].rich = 1.2; out[1].rich = 0.3;
  // Neighbour graph: k nearest, symmetric.
  const nb = out.map(() => new Set());
  for (const a of out) {
    const near = out.filter(b => b !== a).map(b => [(a.x - b.x) ** 2 + (a.z - b.z) ** 2, b.i]).sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    for (let k = 0; k < 5; k++) if (k < 3 || near[k][0] < 26 * 26) { nb[a.i].add(near[k][1]); nb[near[k][1]].add(a.i); }
  }
  out.forEach((s, i) => { s.nb = [...nb[i]].sort((p, q) => p - q); });
  const edges = [];
  for (const s of out) for (const j of s.nb) if (j > s.i) edges.push([s.i, j]);
  return { sectors: out, edges };
}

export const { sectors: SECTORS, edges: EDGES } = build();
export const BY_ID = Object.fromEntries(SECTORS.map(s => [s.id, s.i]));
export const region = s => s.r < 25 ? 'Core' : s.r < 55 ? 'Inner Reach' : s.r < 78 ? 'Mid Rim' : 'Periphery';
