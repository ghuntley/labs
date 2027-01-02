// Who is on stage in each scene, which body speaks each line, and how they are dressed.
import { BODIES } from './manifest.js';

// Script speaker -> cast id.
export const SPEAKER = {
  'Luo Ji': 'luoji', 'Da Shi': 'shi', Beihai: 'beihai', 'Zhuang Yan': 'yan', Dream: 'dream', 'Ye Wenjie': 'ye', Evans: 'evans', 'Wu Yue': 'wu', 'Chang Weisi': 'chang',
  Father: 'father', 'Lao Zhang': 'zhang', 'Lao Yang': 'yang', Miao: 'miao', Xiaoming: 'xiaoming', Wallbreaker: 'breaker', 'Qin Shi Huang': 'emperor', 'King Wen': 'wen',
  Companion: 'date', Kent: 'kent', Say: 'say', Tyler: 'tyler', 'Rey Diaz': 'diaz', Hines: 'hines', Keiko: 'keiko', Garanin: 'garanin', 'Ding Yi': 'ding', 'Old Ding Yi': 'oldding',
  'Xia Xia': 'xia', Delegate: 'delegate', Dongfang: 'dongfang', Commander: 'commander', Xizi: 'xizi', Colonel: 'colonel', Captain: 'captain', 'Xiong Wen': 'xiong', Nurse: 'nurse',
  Jonathan: 'jonathan', Guo: 'guo', 'Lan Xi': 'lanxi', Levine: 'levine', Mayor: 'mayor', Assassin: 'assassin', 'Dr Allen': 'allen', Ringier: 'ringier', Collector: 'collector',
  'Subject 104': 'subject', 'Zhang Yan': 'zyan', Director: 'director', Mozi: 'mozi', Aristotle: 'aristotle', Newton: 'newton', 'Blue Space': 'captain', 'Ultimate Law': 'colonel',
  Enterprise: 'commander', 'Deep Space': 'levine',
};
export const FULL = {
  Beihai: 'Zhang Beihai', Evans: 'Mike Evans', Father: "Beihai's father", 'Lao Zhang': 'Zhang Yuanchao', Miao: 'Miao Fuquan', Xiaoming: 'Shi Xiaoming', Say: 'Secretary General Say',
  Tyler: 'Frederick Tyler', 'Rey Diaz': 'Manuel Rey Diaz', Hines: 'Bill Hines', Keiko: 'Keiko Yamasuki', Fitzroy: 'General Fitzroy', Ringier: 'Dr Ringier', Dongfang: 'Dongfang Yanxu',
  Xizi: 'Major Xizi', 'Old Ding Yi': 'Ding Yi', Guo: 'Officer Guo', Jonathan: 'Ben Jonathan', 'Blue Space': 'Blue Space Actual', Enterprise: 'Enterprise Actual',
  'Deep Space': 'Deep Space Actual', 'Ultimate Law': 'Ultimate Law Actual', Listener: 'Listener 1379', Commander: 'Fleet Commander',
};

const POV = { 'Luo Ji': 'luoji', 'Mike Evans': 'evans', 'Zhang Beihai': 'beihai', 'Zhang Yuanchao': 'zhang', 'Frederick Tyler': 'tyler', 'Bill Hines': 'hines', 'Manuel Rey Diaz': 'diaz',
  'Ensign Zhao Xin': 'crew', 'Ding Yi': 'oldding', 'Dongfang Yanxu': 'dongfang' };
// Scenes seen through someone else's eyes.
const OTHER = {
  '3.1': 'crew', '4.1': 'zhang', '4.3': 'breaker', '4.5': 'wen', '5.2': 'beihai', '5.4': 'beihai',
  '8.0': 'wen', '8.1': 'beihai', '8.2': 'diaz', '8.3': 'keiko', '8.4': 'tyler', '8.5': 'diaz', '8.6': 'luoji',
  '10.2': 'ringier', '10.3': 'ringier', '10.4': 'ringier', '11.0': 'beihai', '11.3': 'luoji', '12.2': 'beihai', '15.0': 'ringier',
  '18.3': 'hines', '20.3': 'luoji', '20.4': 'luoji', '21.0': 'crew', '22.0': 'luoji', '22.2': 'beihai', '22.3': 'oldding', '26.2': 'luoji', '27.4': 'captain',
};
export const heroOf = b => OTHER[`${b.ch.n}.${b.bi}`] || POV[b.ch.pov] || 'luoji';

const FLEET = ['Asian Fleet', 0x34445e, 0xc8b070, 0x80c0ff], EURO = ['European Fleet', 0x4a3a34, 0xc0c8d0, 0xffb070], NORTH = ['North American Fleet', 0x2e4a44, 0xd0d0c0, 0x90ffc0];
const SUIT = ['', 0xb8bcc2, 0xd07a30, 0x60c0ff];

// Which of a person's outfits the story calls for. '' is their usual one.
export function costumeOf(id, body, n, bi, set) {
  switch (body) {
    case 'luoji': return n && n < 6 ? 'early' : n === 18 ? 'ward' : n >= 19 ? 'future' : '';
    case 'beihai': return n && n < 5 ? 'navy' : n >= 20 ? 'fleet' : '';
    case 'wu': return n && n < 5 ? 'navy' : n >= 16 ? 'civil' : '';
    case 'allen': return set === 'desert' ? 'field' : '';
    case 'keiko': return set === 'bamboo' ? 'kimono' : '';
    case 'diaz': return n === 7 ? 'formal' : '';
    case 'officer1': return n && n < 5 ? 'army' : n >= 18 ? 'fleet' : '';
    case 'officer2': return n && n < 5 ? 'air' : n >= 18 ? 'fleet' : '';
    case 'crew': return n && n < 5 ? 'navy' : n && n < 18 ? 'force' : '';
    case 'civ1': case 'civ2': case 'civ3': return n >= 18 ? (set === 'village' ? 'village' : 'future') : set === 'hall' ? 'formal' : '';
    case 'chang': return n && n < 5 ? 'army' : '';
    case 'yan': return n === 6 ? (bi === 4 ? 'fireside' : 'dream') : id === 'dream' ? 'dream' : n >= 32 ? 'end' : set === 'snowline' ? 'snow' : '';
  }
  return '';
}

// Resolves a cast id in a scene to { body, ... } for the renderer.
export function dress(id, b) {
  const n = b.ch?.n || 0, set = b.set;
  let d = { body: id, colors: FLEET };
  if (id === 'dream') d = { body: 'yan', ghost: 0.45, aura: 0xffd8c0, glow: 0.25 };
  else if (id === 'hines' && n >= 22) d.body = 'hines2';
  else if (id === 'luoji' && n >= 28) d.body = 'luoji2';
  else if (id === 'mozi' && n >= 17 && BODIES.mozi2) d.body = 'mozi2';
  else if (id === 'newton' && n === 8) d = { body: 'newton', tint: 0xb0c0e0 };
  if (id === 'colonel') d.colors = EURO; if (id === 'officer3') d.colors = NORTH; if (id === 'oldding') d.colors = ['', 0x6a6e74, 0xa0a8b0, 0xc0e0ff];
  if (id === 'commander' || id === 'captain') d.colors = ['', 0x2a3448, 0xe0c070, 0xffd080];
  if (set === 'mantis') d = { body: BODIES[id + '_s'] ? id + '_s' : 'eva', colors: SUIT };
  if (set === 'station') d = { body: 'eva', colors: SUIT };
  if (set === 'wasteland') d.aura = 0xffc080;
  if (id === 'shi' || id === 'diaz' || id === 'kent') d.idle = 'fold';
  if (id === 'hines' && n >= 22 && n < 26) d.idle = 'slump';
  if (b.mode === 'forest') d.walk = 'sneak';
  if (!BODIES[d.body]) d.body = 'civ1';
  const c = costumeOf(id, d.body, n, b.bi || 0, set); if (c) d.costume = c;
  return d;
}
export const heightOf = (id, b) => BODIES[dress(id, b).body] || 1.75;
export const colorsFor = i => [FLEET, EURO, NORTH][i % 3];

const FACES = { smile: 'warm joke joy proud eager wry', worry: 'fear nervous sad alarm dread wistful weary surprise', frown: 'angry stern scorn cold firm no tense' };
const FACE = {}; for (const f in FACES) for (const m of FACES[f].split(' ')) FACE[m] = f;
export const faceOf = m => FACE[m] || null;

// Voices heard over a link.
const LINK = new Set(['Fleet Control', 'Headquarters', 'Reporter', 'Fleet Command', 'Beifang Actual', 'Nelson Actual', 'Lifeboat', 'Chief of Staff', 'Colonel Scott', 'Imager', 'Counselor', 'Fleet Chair', 'Asian Fleet']);
export function onRadio(b, l) {
  const w = l.w; if (!w) return false;
  if (LINK.has(w)) return true;
  const k = `${b.ch.n}.${b.bi}`;
  if (b.mode === 'fly' || b.mode === 'guard' || b.mode === 'command') return !['Zhao Xin', 'Ding Yi', 'Old Ding Yi', 'Xizi', 'Beihai', 'Tyler', 'Rey Diaz', 'Delegate', 'Pilot'].includes(w) && !(k === '25.1' && w === 'Captain');
  if (k === '4.0') return w === 'Ding Yi';
  if (k === '6.4') return w === 'Bai Rong' || w === 'Da Shi';
  if (k === '9.3') return w === 'Da Shi';
  if (k === '14.3') return w !== 'Luo Ji' && w !== 'Kent';
  if (k === '18.2') return w === 'Chair';
  if (k === '21.4') return w === 'Commander';
  if (k === '24.2') return w === 'Li Wei';
  if (k === '28.2') return w === 'Da Shi';
  if (k === '30.0') return w === 'Chair';
  return false;
}
