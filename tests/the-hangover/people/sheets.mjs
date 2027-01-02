// Contact sheets for shoot.mjs: node tests/the-hangover/people/shoot.mjs tests/the-hangover/people/sheets.mjs --only leads
import { readFileSync } from 'node:fs';
import { PEOPLE, FACES, CLIPS as CAT } from '../../../games/the-hangover/js/core/catalog.js';
import { CLIP_INFO } from '../../../games/the-hangover/js/people/clips.js';
const CLIPS = { ...CAT, ...CLIP_INFO };

const cast = JSON.parse(readFileSync(new URL('../../../games/the-hangover/assets/people/cast.json', import.meta.url))).cast;
const LEADS = ['phil', 'stu', 'alan', 'doug'];
const looks = who => PEOPLE[who].looks.filter(l => cast[who]?.[l]).map(l => `${who}:${l}`);
const one = (who, cam, o = {}) => ({ cast: [{ who, warm: 0.6, ...o }], cam });
const sheets = [];

sheets.push({ name: 'faces', cols: 4, size: [320, 320], shots: LEADS.flatMap(w => [one(w, 'head:15'), one(w, 'head:70')]) });
sheets.push({ name: 'leads', cols: 7, size: [220, 380], shots: LEADS.flatMap(looks).map(w => one(w, 'full:20:0.95')) });
sheets.push({ name: 'leadbacks', cols: 6, size: [220, 380], shots: ['phil:rough', 'stu:rough', 'alan:rough', 'alan:fitting', 'doug:sunburnt', 'phil:tux'].map(w => one(w, 'full:150:0.95')) });
sheets.push({ name: 'variants', cols: 5, size: [280, 280], shots: ['phil:rough', 'phil:scratched', 'stu:rough', 'alan:gambler', 'doug:sunburnt', 'doug:tux'].flatMap(w => [one(w, 'head:25'), one(w, 'head:100')]) });
sheets.push({ name: 'expr', cols: 5, size: [240, 240], shots: FACES.map(face => one('phil:day', 'face:10', { face })) });
sheets.push({ name: 'mouth', cols: 4, size: [280, 280], shots: ['aa', 'oo', 'ee', 'rest'].map(viseme => ({ ...one('stu:rough', 'face:0:0.8', { mouth: 1, viseme }), label: viseme })) });

const rest = Object.keys(PEOPLE).filter(w => !LEADS.includes(w) && cast[w]);
const named = rest.filter(w => !['man', 'woman', 'kid', 'teen'].includes(w)).flatMap(looks);
for (let i = 0; i < named.length; i += 14) sheets.push({ name: 'cast' + (i / 14 + 1), cols: 7, size: [220, 380], shots: named.slice(i, i + 14).map(w => one(w, 'full:20:0.95')) });
for (let i = 0; i < rest.length; i += 16) sheets.push({ name: 'castfaces' + (i / 16 + 1), cols: 8, size: [200, 200], shots: rest.slice(i, i + 16).map(w => one(w, 'head:20')) });
const gen = ['man', 'woman', 'kid', 'teen'].filter(w => cast[w]).flatMap(looks);
for (let i = 0; i < gen.length; i += 8) sheets.push({ name: 'extras' + (i / 8 + 1), cols: 8, size: [200, 340], shots: [1, 2].flatMap(seed => gen.slice(i, i + 8).map(w => one(w, 'full:20:0.95', { seed }))) });

sheets.push({ name: 'marks', cols: 6, size: [260, 340], shots: [
  one('phil:day', 'head:25', { marks: ['shades'] }), one('alan:day', 'head:25', { marks: ['shades'] }), one('stu:day', 'head:60', { marks: ['shades'] }), one('doug:day', 'head:25', { marks: ['shades'] }),
  one('stu:day', 'head:60'), one('otherdoug:hooded', 'bust:25'),
  one('alan:rough', 'full:25:0.9', { marks: ['satchel'] }), one('alan:rough', 'full:150:0.9', { marks: ['satchel'] }), one('alan:rough', 'full:25:0.9', { marks: ['carrier'] }), one('alan:rough', 'full:140:0.9', { marks: ['carrier'] }),
  one('phil:rough', 'full:25:0.9', { marks: ['cuffs'], pose: 'cuffed' }), one('phil:rough', 'full:25:0.9', { marks: ['dirt', 'sweat'] }),
  one('phil:day', 'head:20', { marks: ['bruise', 'sweat'] }), one('doug:day', 'head:20', { marks: ['sunburn'] }), one('phil:day', 'head:20', { marks: ['bandage'] }), one('phil:day', 'bust:20', { marks: ['bracelet', 'ring'], act: 'look_wrist' }),
] });

const clips = Object.keys(CLIPS);
const poses = clips.filter(c => CLIPS[c].loop && !/walk|jog|run|sneak|limp/.test(c)), acts = clips.filter(c => !CLIPS[c].loop);
const camFor = c => (/^(lie|down|knock|fall|collapse|tackled|faint|get_up|wake)/.test(c) ? 'low:60:1.1' : 'full:30:1.05');
for (let i = 0; i < poses.length; i += 16) sheets.push({ name: 'poses' + (i / 16 + 1), cols: 8, size: [200, 300], shots: poses.slice(i, i + 16).map(pose => one('phil:day', camFor(pose), { pose, warm: 1.3 })) });
for (let i = 0; i < acts.length; i += 16) sheets.push({ name: 'acts' + (i / 16 + 1), cols: 8, size: [200, 300], shots: acts.slice(i, i + 16).map(act => one('phil:day', camFor(act), { act, warm: 0.5, ...(CLIPS[act].hold ? { t: CLIPS[act].sec } : {}) })) });
sheets.push({ name: 'gaits', cols: 8, size: [200, 320], shots: [['walk', 1.5], ['walk_tired', 1], ['walk_drunk', 1], ['walk_back', 1], ['jog', 3.4], ['run', 5], ['run_panic', 5], ['sneak', 1.3], ['limp', 1], ['carry_walk', 1.2], ['push', 1], ['drag', 1]].map(([gait, speed]) => ({ ...one('phil:day', 'full:60', { gait, speed }), label: gait })) });
sheets.push({ name: 'holds', cols: 8, size: [200, 320], shots: ['beer', 'phone', 'clipboard', 'bouquet', 'tray', 'suitcase', 'bat', 'taser', 'keys', 'shot_glass', 'camera', 'book', 'duffel', 'money_bag', 'glass_wine', 'pizza'].map(hold => ({ ...one('stu:day', 'full:30:0.9', { hold }), label: hold })) });
const row = ['idle', 'talk', 'clap', 'cheer', 'deal', 'sit', 'sit_table', 'sit_eat', 'sit_talk'];
const line = (kind, seed = 3) => ({ kind, seed, spots: row.map((clip, i) => [(i - 4) * 1.1, 0, 0, 0.3, clip]) });
sheets.push({ name: 'crowds', cols: 2, size: [800, 400], shots: [
  ...['tourist', 'street', 'casino', 'wedding'].map(kind => ({ crowd: line(kind), cam: [0, 1.8, 11, 0, 0.9, 0, 40], label: kind })),
  { crowd: { n: 40, kind: 'street', area: [-20, -2, 20, 2], seed: 5, warm: 3 }, cam: [-14, 2.2, 7, 0, 1, 0, 45], label: 'street walking' },
  { crowd: { n: 60, kind: 'wedding', seed: 2, spots: Array.from({ length: 60 }, (_, i) => [((i % 10) - 4.5) * 0.7 + (i % 10 < 5 ? -1 : 1), 0, Math.floor(i / 10) * 1.4, Math.PI, 'sit']) }, cam: [3, 3, -6, 0, 0.6, 3, 50], label: 'wedding seated' },
] });
sheets.push({ name: 'crowdnear', cols: 2, size: [800, 450], shots: ['tourist', 'wedding', 'casino', 'street'].map(kind => ({ crowd: line(kind, 8), cam: [1.5, 1.6, 5, 0.5, 1, 0, 50], label: kind })) });
export default sheets;
