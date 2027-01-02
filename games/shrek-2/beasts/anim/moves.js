// Reactions shared by every self-animating creature. Each fills generic channels that a
// creature's driver turns into its own bones:
//   lift fwd side   body offset in body heights (side toward the left)
//   pitch yaw roll  body rotation, rad (pitch > 0 nose down)
//   nod turn tilt   head rotation, rad (nod > 0 down)
//   armL armR       raise the front limbs 0..1;  reach  push them forward
//   kick            extend the hind limbs;  crouch  lower the body;  spread  open wings
//   jaw             open the mouth;  wag  extra tail motion;  face, faceW  expression
const { sin, cos, abs, PI, max, min } = Math;
export const CHANNELS = ['lift', 'fwd', 'side', 'pitch', 'yaw', 'roll', 'nod', 'turn', 'tilt', 'armL', 'armR', 'reach', 'kick', 'crouch', 'spread', 'jaw', 'wag', 'down', 'stretch'];
export const blank = () => { const c = { face: null, faceW: 0 }; for (const k of CHANNELS) c[k] = 0; return c; };
export const clear = c => { for (const k of CHANNELS) c[k] = 0; c.face = null; c.faceW = 0; return c; };
const sm = x => { x = max(0, min(1, x)); return x * x * (3 - 2 * x); };
const bump = u => sin(PI * max(0, min(1, u)));
const both = (c, v) => { c.armL += v; c.armR += v; };
const face = (c, f, w = 1) => { c.face = f; c.faceW = w; };

// One-shots: (c, u 0..1, e envelope, t seconds)
const ONCE = {
  nod: (c, u, e) => { c.nod += 1 * (0.5 - 0.5 * cos(u * PI * 4)) * e + 0.2 * e; },
  shake: (c, u, e) => { c.turn += sin(u * PI * 5) * 0.4 * e; },
  sigh: (c, u, e) => { const up = bump(u / 0.45), dn = bump((u - 0.35) / 0.65); c.lift += 0.03 * up - 0.03 * dn; c.nod += -0.5 * up + 0.7 * dn; c.stretch += 0.5 * up - 0.4 * dn; c.jaw += 0.25 * dn; c.spread -= 0.3 * dn; face(c, 'love', 0.8 * e); },
  jump: (c, u, e) => { const a = bump(u); c.lift += a; c.kick += a; c.crouch += bump(u / 0.2) * 0.6 + bump((u - 0.85) / 0.15) * 0.5; c.stretch += a * 0.6; both(c, 0.6 * a); c.spread += a; },
  flip: (c, u, e) => { const a = bump(u); c.lift += 1.4 * a; c.pitch -= 2 * PI * sm((u - 0.12) / 0.76); c.kick += a; both(c, 0.8 * a); c.spread += a; face(c, 'grin', e); },
  twirl: (c, u, e) => { c.yaw += 2 * PI * sm(u); c.lift += 0.3 * bump(u); both(c, 0.7 * e); c.spread += e; face(c, 'grin', e); },
  land: (c, u) => { const a = bump(u); c.crouch += a; c.stretch -= a; c.nod += 0.4 * a; },
  cheer: (c, u, e, t) => { both(c, e); c.lift += 0.35 * abs(sin(u * PI * 2)) * e; c.nod -= 0.5 * e; c.spread += e; c.wag += e; c.jaw += 0.3 * e; face(c, 'grin', e); },
  laugh: (c, u, e, t) => { const b = sin(t * 22); c.nod -= (0.6 + 0.2 * b) * e; c.stretch += 0.4 * b * e; c.pitch -= 0.1 * e; c.jaw += 0.4 * e; face(c, 'laugh', e); },
  roar: (c, u, e, t) => { const w = bump(u / 0.25), r = sm((u - 0.15) / 0.15) * e; c.nod += -0.6 * w + 0.1 * r; c.fwd += 0.08 * r; c.jaw += r; c.spread += r; c.turn += sin(t * 30) * 0.03 * r; face(c, 'roar', r); },
  startle: (c, u, e) => { const a = bump(u); c.lift += 0.4 * a; c.fwd -= 0.1 * a; c.pitch -= 0.2 * a; both(c, 0.8 * a); c.spread += a; face(c, 'surprise', a); },
  hit: (c, u) => { const a = bump(u); c.fwd -= 0.12 * a; c.pitch -= 0.25 * a; c.nod -= 0.6 * a; c.roll += 0.1 * a; face(c, 'pain', a); },
  attack: (c, u, e) => { const w = bump(u / 0.35), s = bump((u - 0.25) / 0.6); c.fwd += 0.2 * s - 0.06 * w; c.pitch += 0.2 * s - 0.1 * w; c.reach += s; c.armR += 0.5 * s; c.jaw += 0.8 * s; face(c, 'angry', e); },
  kick: (c, u, e) => { const s = bump(u); c.kick += s; c.pitch -= 0.3 * s; c.fwd += 0.08 * s; },
  wave: (c, u, e, t) => { c.armR += e * (0.85 + 0.15 * sin(t * 14)); c.tilt += 0.15 * e; face(c, 'smile', e); },
  point: (c, u, e) => { c.reach += e; c.armR += 0.5 * e; c.pitch += 0.08 * e; },
  shrug: (c, u, e) => { both(c, 0.5 * e); c.tilt += 0.25 * e; c.stretch += 0.5 * e; face(c, 'confused', 0.6 * e); },
  look: (c, u, e) => { c.turn += sin(u * PI * 2) * 0.7 * e; },
  bow: (c, u, e) => { c.pitch += 0.45 * e; c.nod += 0.6 * e; c.crouch += 0.3 * e; },
  rear: (c, u, e) => { c.pitch -= 0.5 * e; both(c, e); c.lift += 0.2 * e; c.spread += e; },
  yawn: (c, u, e) => { c.jaw += e; c.nod -= 0.5 * e; c.stretch += 0.6 * e; both(c, 0.6 * e); face(c, 'yawn', e); },
  eat: (c, u, e, t) => { c.nod += 0.8 * e; c.jaw += (0.3 + 0.3 * sin(t * 16)) * e; c.pitch += 0.15 * e; },
  kiss: (c, u, e) => { c.fwd += 0.08 * e; c.pitch += 0.15 * e; c.tilt += 0.2 * e; face(c, 'kiss', e); },
  wink: (c, u, e) => { c.tilt += 0.15 * e; face(c, 'wink', e); },
  wiggle: (c, u, e, t) => { c.roll += sin(t * 25) * 0.2 * e; c.turn += sin(t * 25) * 0.3 * e; c.wag += e; },
  dodgeL: (c, u) => { const a = bump(u); c.side += 0.3 * a; c.roll -= 0.3 * a; },
  dodgeR: (c, u) => { const a = bump(u); c.side -= 0.3 * a; c.roll += 0.3 * a; },
  duck: (c, u) => { const a = bump(u); c.crouch += a; c.nod += 0.5 * a; },
  down: (c, u) => { c.down += sm(u / 0.6); face(c, 'sleep', sm(u / 0.5)); },
  getup: (c, u) => { c.down += 1 - sm(u); },
  flex: (c, u, e) => { both(c, 0.8 * e); c.stretch += 0.8 * e; c.spread += e; c.nod -= 0.3 * e; face(c, 'smirk', e); },
  takeoff: (c, u, e) => { c.spread += e; c.crouch += bump(u / 0.4); c.lift += 0.4 * sm(u) * e; },
  generic: (c, u, e) => { c.nod += 0.4 * bump(u); c.reach += 0.5 * e; },
};

const FAMILY = {};
const fam = (f, s) => { for (const n of s.split(' ')) FAMILY[n] = f; };
fam('nod', 'nod'); fam('shake', 'shake_head shush'); fam('sigh', 'sigh huff facepalm');
fam('jump', 'jump leap vault pounce dive climb_up mount dismount'); fam('flip', 'flip roll cartwheel buck');
fam('twirl', 'twirl spin_attack spin_slash kick_spin transform hair_flip'); fam('land', 'land land_hard sit_down');
fam('cheer', 'cheer celebrate pose_hero thumbs_up toast present'); fam('laugh', 'laugh taunt'); fam('roar', 'roar cast sneeze burp cough');
fam('startle', 'startle gasp'); fam('hit', 'hit hit_head hit_gut hit_heavy stagger recoil stumble block parry');
fam('attack', 'punch punch2 hook uppercut hammer slap flurry slam belly_bump charge grab toss shove throw headbutt bite claw slash slash2 slash3 thrust lunge flourish swing_weapon overhead counter finisher carve knock flick bow_fire crossbow_fire');
fam('kick', 'kick kick_high sweep flying_kick kick_door stomp'); fam('wave', 'wave beckon'); fam('point', 'point reach interact give take handshake pat open_door draw sheathe');
fam('shrug', 'shrug'); fam('look', 'look_around sniff'); fam('bow', 'bow curtsy plead kneel_down'); fam('rear', 'rear windup windup_heavy');
fam('yawn', 'yawn stretch wake'); fam('eat', 'eat drink pickup'); fam('kiss', 'kiss dip_kiss blow_kiss hug whistle whisper'); fam('wink', 'wink');
fam('wiggle', 'shake_off zapped tantrum hairball fart'); fam('dodgeL', 'dodge_l'); fam('dodgeR', 'dodge_r'); fam('duck', 'duck dodge_back slide look_hands put_down');
fam('down', 'collapse faint knockdown launched tossed ko ko_front flattened trip lie_down'); fam('getup', 'get_up stand_up'); fam('flex', 'flex lift hat_off hat_on'); fam('takeoff', 'takeoff');

export function once(c, m, T) {
  const f = ONCE[FAMILY[m.name] || 'generic'], d = max(0.05, m.dur || 1), u = max(0, min(1, m.t / d));
  const e = sm(m.t / min(T.moveInSec, d * 0.3)) * (m.hold ? 1 : sm((d - m.t) / min(T.moveOutSec, d * 0.4)));
  f(c, u, e, m.t);
  return FAMILY[m.name] || 'generic';
}

// Looping poses: (c, t seconds)
const LOOP = {
  dance: (c, t) => { const b = t * 2 * PI * 1.25; c.side += sin(b) * 0.12; c.roll += sin(b) * 0.18; c.lift += abs(sin(b)) * 0.25; c.yaw += sin(b * 0.5) * 0.35; c.armL += 0.5 + 0.5 * sin(b); c.armR += 0.5 - 0.5 * sin(b); c.tilt -= sin(b) * 0.2; c.nod += sin(b * 2) * 0.25; c.wag += 1; c.spread += 0.5; },
  party: (c, t) => { const b = t * 2 * PI * 1.67; c.lift += abs(sin(b)) * 0.45; c.crouch += (1 - abs(sin(b))) * 0.4; c.yaw += sin(b * 0.25) * 0.6; c.roll += sin(b * 0.5) * 0.15; both(c, 0.6 + 0.4 * sin(b * 2)); c.kick += abs(sin(b)) * 0.6; c.nod += sin(b * 2) * 0.4; c.wag += 1; c.spread += 0.8; c.stretch += sin(b * 2) * 0.5; },
  slow: (c, t) => { const b = t * 2.1; c.side += sin(b) * 0.1; c.roll += sin(b) * 0.1; c.yaw += sin(b * 0.5) * 0.3; c.tilt += sin(b) * 0.12; both(c, 0.4); c.reach += 0.4; },
  cheer: (c, t) => { const b = t * 8; both(c, 0.8 + 0.2 * sin(b)); c.lift += abs(sin(b * 0.5)) * 0.3; c.spread += 1; c.wag += 1; c.jaw += 0.3; face(c, 'grin', 0.8); },
  bored: (c, t) => { c.crouch += 0.5; c.nod += 0.45; c.tilt += 0.15 + sin(t * 0.7) * 0.05; c.turn += sin(t * 0.5) * 0.3; face(c, 'bored', 0.8); },
  sad: (c, t) => { c.crouch += 0.5; c.nod += 0.8; c.pitch += 0.1; face(c, 'sad', 0.8); },
  cry: (c, t) => { c.crouch += 0.5; c.nod += 0.7; c.stretch += sin(t * 14) * 0.3; face(c, 'cry', 0.9); },
  proud: (c, t) => { c.nod -= 0.4; c.pitch -= 0.1; c.stretch += 0.5; c.spread += 0.3; },
  nervous: (c, t) => { c.crouch += 0.3; c.turn += sin(t * 2.3) * 0.4; c.roll += sin(t * 30) * 0.015; face(c, 'fear', 0.5); },
  panic: (c, t) => { c.roll += sin(t * 18) * 0.15; c.turn += sin(t * 11) * 0.5; c.armL += 0.5 + 0.5 * sin(t * 16); c.armR += 0.5 - 0.5 * sin(t * 16); c.kick += 0.5 + 0.5 * sin(t * 14); c.wag += 1; c.spread += 1; face(c, 'fear', 0.8); },
  crouch: (c, t) => { c.crouch += 1; c.nod += 0.3; },
  down: (c, t) => { c.down += 1; face(c, 'sleep', 1); },
  lie: (c, t) => { c.crouch += 1; c.down += 0.4; },
  dizzy: (c, t) => { c.roll += sin(t * 3) * 0.15; c.pitch += cos(t * 3) * 0.1; c.tilt += sin(t * 3) * 0.2; face(c, 'dizzy', 1); },
  fight: (c, t) => { c.crouch += 0.4; c.pitch += 0.12; c.reach += 0.5; c.spread += 0.6; c.stretch += sin(t * 5) * 0.3; face(c, 'angry', 0.6); },
  talk: (c, t) => { c.nod += sin(t * 5) * 0.2; c.armR += 0.3 + 0.2 * sin(t * 3); },
  excited: (c, t) => { c.nod += sin(t * 8) * 0.3; both(c, 0.5 + 0.3 * sin(t * 7)); c.lift += abs(sin(t * 5)) * 0.15; c.wag += 1; },
  sing: (c, t) => { c.nod -= 0.4; c.roll += sin(t * 2) * 0.1; both(c, 0.6); c.jaw += 0.4 + 0.3 * sin(t * 4); c.spread += 0.5; },
  work: (c, t) => { c.reach += 0.6; c.armL += 0.3 + 0.2 * sin(t * 8); c.armR += 0.3 - 0.2 * sin(t * 8); c.nod += 0.4; },
  push: (c, t) => { c.reach += 1; c.pitch += 0.25; c.stretch += sin(t * 6) * 0.3; face(c, 'effort', 0.7); },
  air: (c, t) => { c.kick += 1; both(c, 0.8 + 0.2 * sin(t * 12)); c.spread += 1; },
  swim: (c, t) => { c.kick += 0.5 + 0.5 * sin(t * 5); c.reach += 0.5 + 0.5 * sin(t * 5); c.wag += 1; },
  beg: (c, t) => { c.pitch -= 0.2; both(c, 0.5); c.reach += 0.5; c.nod -= 0.4; face(c, 'pleading', 0.8); },
  eat: (c, t) => { c.nod += 0.6; c.jaw += 0.25 + 0.25 * sin(t * 12); },
  think: (c, t) => { c.tilt += 0.2; c.armR += 0.5; c.reach += 0.3; c.nod -= 0.2; },
};
const POSE = {};
const pose = (f, s) => { for (const n of s.split(' ')) POSE[n] = f; };
pose('dance', 'dance'); pose('party', 'dance_party'); pose('slow', 'dance_slow dance_ball'); pose('cheer', 'cheer_loop clap');
pose('bored', 'idle_bored lean arms_crossed sit_slump'); pose('sad', 'idle_sad shackled'); pose('cry', 'cry'); pose('proud', 'idle_proud hands_hips');
pose('nervous', 'idle_nervous trapped'); pose('panic', 'panic struggle writhe'); pose('crouch', 'crouch crouch_walk cower kneel sneak');
pose('down', 'sleep knocked_out'); pose('lie', 'lie lie_front'); pose('dizzy', 'dizzy'); pose('fight', 'fight_idle fence_idle guard bow_aim crossbow_aim');
pose('talk', 'talk talk_calm talk_explain sit_talk'); pose('excited', 'talk_excited talk_angry'); pose('sing', 'sing play_trumpet');
pose('work', 'work stir sweep_floor play_piano play_drum read search'); pose('push', 'push pull tug bang_door carry carry_person');
pose('air', 'fall hang climb swing zipline shimmy balance carried'); pose('swim', 'swim tread'); pose('beg', 'beg'); pose('eat', 'sit_eat'); pose('think', 'think');
export function loop(c, name, t) { const f = LOOP[POSE[name]]; if (f) f(c, t); return POSE[name] || null; }
export const isAir = n => /^(fly|hover)$/.test(n || '');
export const walkPose = n => ({ walk: 1, sneak: 0.6, tiptoe: 0.6, strut: 1, skip: 1.5, limp: 0.6, crouch_walk: 0.6, jog: 2, run: 3, sprint: 4 })[n] || 0;
