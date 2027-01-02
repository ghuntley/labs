// The book as a playable campaign: chapters, scenes, stations and missions.
import { BOOK } from './book.js';
import { hash } from './util.js';

export const POV = {
  shaftoe: { name: 'Bobby Shaftoe', short: 'Shaftoe', role: 'U.S. Marine Raider', color: '#d98a4e' },
  lawrence: { name: 'Lawrence Waterhouse', short: 'Waterhouse', role: 'Cryptanalyst', color: '#6fa8dc' },
  randy: { name: 'Randy Waterhouse', short: 'Randy', role: 'Epiphyte Corp.', color: '#6fcf97' },
  goto: { name: 'Goto Dengo', short: 'Goto', role: 'Mining engineer', color: '#e0c060' },
  comstock: { name: 'Earl Comstock', short: 'Comstock', role: 'Army Signals', color: '#b39ddb' },
  radio: { name: 'Radio platoon', short: 'Radio platoon', role: '20th Division', color: '#c9a27e' },
  yamamoto: { name: 'Admiral Yamamoto', short: 'Yamamoto', role: 'Combined Fleet', color: '#c9a27e' },
  bischoff: { name: 'Günter Bischoff', short: 'Bischoff', role: 'U-boat captain', color: '#8fb8b8' },
  enoch: { name: 'Enoch Root', short: 'Root', role: 'Societas Eruditorum', color: '#e57373' },
};

export const MODES = {
  cipher: { name: 'Codebreaking', icon: '◆' },
  field: { name: 'Field operation', icon: '▲' },
  tunnel: { name: 'Tunnelling', icon: '■' },
  haven: { name: 'Data haven', icon: '⬢' },
  hunt: { name: 'Search', icon: '●' },
  drive: { name: 'Passage', icon: '➤' },
  task: { name: 'Task', icon: '✦' },
};

// scene environment -> [set, variant]
export const ENV = {
  shanghai: ['shanghai'], church: ['church'], campus: ['estate', { kind: 'campus' }], pines: ['forest', { kind: 'pine' }], deck: ['deck'],
  airport: ['hall', { kind: 'air' }], cabin: ['plane', { kind: 'air' }], bar: ['bar'], manila: ['manila'], hotel: ['hotel'], harbor: ['docks'],
  hut: ['hut'], intramuros: ['intramuros'], office: ['office'], beach: ['beach'], boat: ['boat'], hospital: ['hospital'], study: ['study'],
  london: ['london'], yacht: ['boat', { kind: 'yacht' }], tube: ['plane', { kind: 'tube' }], bletchley: ['estate'], locker: ['hold', { kind: 'locker' }],
  med: ['med', { kind: 'desert' }], autumn: ['forest', { kind: 'autumn' }], plane: ['plane'], house: ['house'], docks: ['docks'], crypt: ['crypt'],
  italy: ['med'], qwghlm: ['moor'], castle: ['castle'], swamp: ['jungle', { kind: 'swamp' }], hold: ['hold'], snow: ['forest', { kind: 'snow' }],
  sub: ['sub'], palace: ['hall', { kind: 'palace' }], pub: ['bar', { kind: 'pub' }], sea: ['open', { look: 'dusk' }], garden: ['garden'],
  kinakuta: ['modern', { kind: 'asia' }], ridge: ['jungle', { kind: 'ridge' }], dive: ['dive'], santamonica: ['bluff'], cabinwood: ['cabinwood'],
  baltic: ['baltic'], nightforest: ['forest', { kind: 'night' }], ballroom: ['hall'], brisbane: ['house'], cellar: ['hold', { kind: 'cellar' }],
  train: ['plane', { kind: 'train' }], road: ['road'], jungle: ['jungle'], mission: ['jungle', { kind: 'mission' }], camp: ['jungle', { kind: 'camp' }],
  quake: ['road', { kind: 'quake' }], lab: ['lab'], highway: ['road', { kind: 'highway' }], command: ['command'], palouse: ['road', { kind: 'palouse' }],
  tunnel: ['tunnel'], seattle: ['house', { kind: 'rich' }], lake: ['lake'], vault: ['vault'], losaltos: ['modern', { kind: 'suburb' }],
  range: ['jungle', { kind: 'range' }], burning: ['ruins'], jail: ['jail'], fortress: ['fortress'], akihabara: ['modern', { kind: 'tokyo' }],
  tokyo: ['tokyo'], cemetery: ['cemetery'], gorge: ['gorge'], goldriver: ['gorge', { gold: true }],
};
// per-scene dressing, matched against the scene title
const DRESS = [
  [/Bolger/, { kind: 'organ' }], [/St\. Agustin/, { kind: 'grand', smoke: true }], [/Caesar's Reef/, { look: 'overcast' }],
  [/Troop transport/, { kind: 'cargo', burn: true, look: 'smoke' }], [/Trinidadian/, { kind: 'cargo', look: 'day' }], [/V-Million$/, { kind: 'uboat' }],
  [/Sultan-Class/, { kind: 'first' }], [/Japanese restaurant/, { kind: 'japan' }], [/night war began/, { night: true }],
  [/The Manila Hotel$/, { kind: 'lobby' }], [/lobby/, { kind: 'lobby' }], [/map-covered/, { kind: 'maps' }], [/room, that night/, { kind: 'night' }], [/Cantrell's room/, { kind: 'phreak' }],
  [/7 December/, { burn: true }], [/Leaving Manila/, { look: 'dawn' }], [/Station Hypo/, { kind: 'hypo' }], [/Central Bureau/, { kind: 'bureau' }], [/Henry Street/, { kind: 'pages' }],
  [/telecom/, { kind: 'gov' }], [/apartment/, { kind: 'flat' }], [/Pacifica$/, { cold: true }], [/citadel/, { kind: 'citadel' }], [/last headland/, { look: 'smoke' }],
  [/pamboat/, { kind: 'pamboat' }], [/Crossing Laguna/, { kind: 'pamboat', look: 'fire' }], [/doctor's|surgeon/, { kind: 'clinic' }],
  [/meeting room|briefing room/, { kind: 'meet' }], [/library|Qwghlm House/, { kind: 'lib' }], [/Pontifex/, { items: ['deck', 'papers', 'desklamp'] }],
  [/at dusk/, { look: 'dusk', dusk: true }], [/Spring at/, { look: 'day' }], [/Under fire/, { kind: 'fire' }], [/hacker house/, { kind: 'hack' }], [/care home/, { kind: 'care' }],
  [/Crypt tour/, { kind: 'built' }], [/chapel/, { set: 'church', kind: 'huff', castle: true }], [/chancel/, { set: 'church', kind: 'safe', castle: true }],
  [/bombed outpost/, { kind: 'camp', burnt: true }], [/U-553|draining wreck/, { kind: 'wreck' }], [/The V-Million/, { kind: 'red' }],
  [/outlying cache/, { kind: 'hoard' }], [/at night|main gate/, { night: true }], [/The Basement/, { kind: 'base' }], [/Project X/, { kind: 'x' }],
  [/burned fortress/, { kind: 'burnt' }], [/sealed vault/, { kind: 'flood' }], [/interview room/, { kind: 'room' }], [/visiting room/, { kind: 'visit' }],
  [/Customs|Ninoy Aquino/, { customs: true }], [/Norrsbruck harbor/, { look: 'dawn' }],
];
export function setFor(env, title = '') {
  const [set, v = {}] = ENV[env] || ['study'];
  const out = { set, v: { ...v } };
  for (const [re, d] of DRESS) if (re.test(title)) { const { set: s, ...rest } = d; if (s) out.set = s; Object.assign(out.v, rest); }
  return out;
}

export const ACTS = [
  [0, 'War comes'], [12, 'Detachment 2702'], [30, 'Conspiracies'], [54, 'Toward Manila'], [71, 'Golgotha'], [83, 'The river of gold'], [103, 'Appendix'],
];
export const actOf = id => { let a = 0; ACTS.forEach(([s], i) => { if (id >= s) a = i; }); return a; };

export const MISSIONS = [];
let noteId = 0;
export const CHAPTERS = BOOK.map(([title, pov, date, place, scenes], id) => {
  const ch = { id, title, pov, date, place, era: pov === 'randy' || pov === 'enoch' ? 90 : 40, act: actOf(id), steps: [], scenes: [], notes: 0, missions: [] };
  scenes.forEach(([env, stitle, cast, steps], si) => {
    const sc = { i: si, env, title: stitle, cast, ...setFor(env, stitle), seed: hash(env + stitle) % 100000, first: ch.steps.length, stations: [] };
    // beats gather at stations, at most three to a station; a mission closes one
    let st = null;
    const open = () => { st = { i: sc.stations.length, first: ch.steps.length, steps: [], who: cast.length ? cast[sc.stations.length % cast.length] : null }; sc.stations.push(st); };
    const list = steps.map(raw => {
      if (raw[0] === 'm') return { t: 'm', page: raw[1], mode: raw[2], kind: raw[3], goal: raw[4], arg: raw[5] };
      if (raw[0] === 'q') return { t: 'q', page: raw[1], q: raw[2], a: raw[3] };
      return { t: 'b', page: raw[0], title: raw[1], text: raw[2], notes: raw[3].map(text => ({ id: noteId++, text })) };
    });
    // spread beats evenly over the stations of each run between missions
    let run = 0;
    list.forEach((x, k) => {
      if (x.t === 'b' && (!st || st.closed || run === 0)) {
        let n = 0; for (let j = k; j < list.length && list[j].t !== 'm'; j++) if (list[j].t === 'b') n++;
        run = Math.ceil(n / Math.ceil(n / 3)); open();
      } else if (!st || (st.closed && x.t !== 'b')) open();
      x.i = ch.steps.length; x.ch = id; x.scene = si; x.station = st.i;
      if (x.t === 'b') { run--; ch.notes += x.notes.length; }
      if (x.t === 'm') { x.mid = MISSIONS.length; x.seed = hash(x.goal) % 1000000; MISSIONS.push(x); ch.missions.push(x); st.closed = true; st.mission = x; }
      st.steps.push(x); ch.steps.push(x);
    });
    sc.last = ch.steps.length - 1;
    ch.scenes.push(sc);
  });
  ch.pages = [ch.steps[0].page, ch.steps[ch.steps.length - 1].page];
  return ch;
});
export const NOTE_COUNT = noteId;
export const chapterLabel = c => (c.id === 0 ? 'Prologue' : c.id === 103 ? 'Appendix' : `Chapter ${c.id}`);
