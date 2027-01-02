// Which built model stands for each id in core/roster.js, and stand-ins for animation not yet made.
import { personOf } from '../core/roster.js';

// Ids with their own assets/cast/<id>.bin. The cast owner adds to this.
export const BUILT = new Set(['renton', 'spud', 'sickboy', 'begbie', 'tommy', 'dog', 'kitten']);
const F = new Set(['allison', 'lizzy', 'gail', 'mum', 'mrsmurphy', 'mrshouston', 'panel3', 'woman', 'woman2', 'woman3', 'oldwoman', 'londoner2', 'hostess', 'nurse', 'hiker2', 'clubber2', 'clubber4']);
const FIXED = { renton: 0, spud: 1, sickboy: 2, begbie: 3, tommy: 4, swanney: 5, mikey: 6, dad: 7, gav: 8, guard: 9 };
export function fileFor(id) {
  if (BUILT.has(id)) return id;
  const p = personOf(id); if (BUILT.has(p)) return p;
  let h = 0; for (const c of p) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return F.has(p) ? `_f${h % 6}` : `_m${FIXED[p] ?? h % 12}`;
}

export const ALIAS2 = {
  lieFront: 'lie', sleep: 'lieSide', sprawl: 'lie', cue: 'lean', drink: 'eat', smoke: 'think', cower: 'crouch', guard: 'angry', swim: 'lie', tread: 'idle',
  crawl: 'sneak', drag: 'push', stagger: 'nervous', bonnet: 'recline', mourn: 'sad', clap: 'cheer', punch: 'swing', punch2: 'swing', headbutt: 'hit', shove: 'push',
  kick: 'swing', tackle: 'fall', dive: 'fall', header: 'air', save: 'air', jump: 'air', vault: 'air', roll: 'air', dodge: 'hit', stumble: 'hit', pot: 'push',
  slap: 'swing', toast: 'cheer', shake: 'reach', grab: 'reach', sprint: 'run', swagger: 'walk',
};
export const MORE_POSES = {};

// How carried things sit in the hand (see grip.js). Anything not listed is gripped according to its shape.
// `fixed` entries keep a rigid offset from a bone instead; in the T-pose the right hand points along -X.
const H = Math.PI / 2, BASE = { bone: 'handR', off: [-0.08, -0.05, 0.02], rot: [H, 0, 0], clasp: 1.1 };
export const GRIP = { default: BASE };
const grip = (kind, names, o = {}) => { for (const n of names.split(' ')) GRIP[n] = { ...BASE, kind, ...o }; };
grip('cup', 'pint stout halfpint emptyglass g_pint', { r: 0.04, y: 0.07, top: 0.15 });
grip('cup', 'tankard', { r: 0.044, y: 0.07, top: 0.14, turn: [-1, 0.3] });
grip('cup', 'can can2 can3', { r: 0.033, y: 0.07, top: 0.15 });
grip('cup', 'fizzy g_can soup', { r: 0.035, y: 0.055, top: 0.115 });
grip('cup', 'bottle bottle2 g_bottle', { r: 0.032, y: 0.08, top: 0.24 });
grip('cup', 'tonic whisky thermos mouthwash wineglass', { r: 0.036, y: 0.08 });
grip('cup', 'milkshake', { r: 0.032, y: 0.11, top: 0.2 });
grip('cup', 'shakecup', { r: 0.038, y: 0.07, top: 0.17 });
grip('cup', 'mug', { r: 0.042, y: 0.05, top: 0.1 });
grip('palm', 'chips chipplate plate s_teacup s_biscuits ball_red ball_yellow ball_black ball_white g_pool_red g_pool_yellow g_pool_black g_pool_white g_ball keys chain ring s_shades g_jewel g_stereo s_tapes');
grip('flat', 'cash banknote g_cash g_note passport passport2 envelope stuffed letter ticket betslip bingocard cards wallet g_wallet cigs crisps newspaper vhs vhs2 vhscase book paper s_book s_atlas s_folder s_notes s_envelope g_loot0 g_loot1 g_loot3 g_loot4');
grip('flat', 's_cuecard', { upright: 1 });
grip('hang', 'holdall sportsbag kitbag carrier suitcase briefcase boombox bucket bucket2 bucket3 basket g_bag s_handbag s_case s_basket cashbag');
GRIP.boombox.y = 0.37; GRIP.bucket.y = GRIP.bucket2.y = GRIP.bucket3.y = 0.3;
grip('bar', 'dumbbell cashroll');
grip('bar', 's_torch', { point: 1 });
grip('both', 'pinttray bartray tray s_tray tv tvon tvbars tvquiz bigtv bigtvon g_tv flattv crate beercrate cardboard blankets icecream football s_crate s_boxset cashpile computer vcr bedding');
grip('cue', 'cue g_cue');
grip('rifle', 'airrifle', { x: 0, y: -0.01, z: 0 });
grip('cig', 'cigarette');
grip('phone', 'handset');
grip('mic', 's_mic', { r: 0.018, y: 0.02 });
grip('specs', 'binoculars');
// Things carried in both arms in front of the body by the stage itself.
export const ARMFUL = new Set();
