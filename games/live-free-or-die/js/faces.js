// Which portrait belongs to each speaker. Each image holds a closed and an open mouth side by side.
import { SPEAKERS } from '../story/index.js';
import { hashStr } from './util.js';

const HAVE = new Set('adm astro audler beetle bell chair chris chu cline cody colonel2 court cran degraff dixie drath driver foster gen givens glatun2 glatun gnad gorku guard has heinsch horvath jeff jojo kelly kinyon koch kolu lisa local lyle man2 man mathilda nurse ogut panda petra pilot poore pres rangora raskob rayl riang saenc sharp soldier spuler steren suit tech tom ty wat woman2 woman'.split(' '));
const OWN = { think: 'ty', pm: 'lyle', afgen: 'pilot', nsa: 'suit', state: 'cody', commerce: 'gnad', nasa: 'man', ussia: 'woman2', secdef: 'lyle', colonel: 'soldier', marin: 'man2', steve: 'man', bidder: 'suit', mabel: 'woman', tomh: 'tom', houseley: 'man2', adele: 'woman2', anchor: 'koch', putman: 'tom', quebec: 'man2', mckenzie: 'raskob', wolff: 'sharp', sarge: 'guard', sentry: 'soldier', lt: 'pilot', knine: 'driver', bruce: 'man2', gill: 'tech', faa: 'suit', eich: 'koch', yanes: 'jeff', tobias: 'nurse', mob: 'man', cfo: 'suit', finn: 'heinsch', builder: 'gnad', eager: 'man', carter: 'lyle', lamarche: 'suit', crosslin: 'woman2', voss: 'cody', christy: 'court', gullick: 'spuler', mcentyre: 'givens', pounders: 'adm', helberg: 'gen', marchant: 'pilot', dinote: 'driver', marine: 'degraff',
  fabet: 'glatun', rirgo: 'glatun2', envoy: 'glatun', hetun: 'gorku', hurin: 'riang', limaror: 'kolu', glad: 'riang', diw: 'glatun2', temar: 'drath', mugger: 'kolu', medic: 'glatun', qalab: 'drath', gvp: 'glatun2', drunk: 'glatun2' };
const POOL = { human: ['man', 'man2', 'suit', 'tech'], woman: ['woman', 'woman2'], officer: ['soldier', 'adm', 'pilot'], glatun: ['glatun', 'glatun2'], glatun2: ['glatun2', 'glatun'] };
const AI = { gran: '#ff9ec7', athena: '#8fc7ff', argus: '#ffc46b', athel: '#7be0c3', paris: '#c3a6ff', louisa: '#ffd9a0', monkey: '#ffa060', ldria: '#7be0c3', grtul: '#e0e8ff', isna: '#a0f0ff' };

export function face(who) {
  const look = SPEAKERS[who]?.[1] || 'human';
  if (look === 'none') return null;
  if (look === 'ai') return { ai: AI[who] || '#9fd0ff' };
  if (HAVE.has(who)) return { img: who };
  if (OWN[who]) return { img: OWN[who] };
  const p = POOL[look]; return { img: p ? p[hashStr(who) % p.length] : HAVE.has(look) ? look : 'man' };
}
export const nameOf = who => SPEAKERS[who]?.[0] || '';
export const FACES = [...HAVE];
