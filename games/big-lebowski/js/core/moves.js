import { VOCAB } from './vocab.js';

// Every animation name a scene may use. The cast provides each one; until then a near relative stands in.
// Poses hold until changed. Gestures (ONCE) play once through person.act().
export const MOVES = {
  // standing about
  idle: 'idle', idle2: 'idle2', look: 'look', arms: 'arms', listen: 'listen', think: 'think', nervous: 'nervous', sad: 'sad', angry: 'angry', proud: 'proud',
  slouch: 'idle', hips: 'arms', clasped: 'idle', rail: 'rail', lean: 'lean', pockets: 'idle', bow: 'bow', belly: 'belly', handsUp: 'aimUp',
  // talking
  talk: 'talk', talk2: 'talk2', talkAngry: 'talkAngry', talkSad: 'talkSad', talkNervous: 'talkNervous', laugh: 'laugh', rant: 'talkAngry', conduct: 'cheer', whisper: 'talk', plead: 'talkSad',
  // seated and lying (names starting sit, drive, lie, recline, slump, lounge, kneel, fall, crouch, bath count as seated)
  sit: 'sit', sitTalk: 'sitTalk', sitTable: 'sitTable', sitThink: 'sitThink', sitSlouch: 'sit', sitStool: 'sit', sitGround: 'sitGround', sitChair: 'sit',
  slump: 'slump', drive: 'drive', sitCar: 'sit', recline: 'recline', lounge: 'recline', bath: 'recline', lie: 'lie', lieSide: 'lieSide', lieFront: 'lie',
  sitAngry: 'sitTalk', sitLaugh: 'sitTalk', sitRead: 'sitTable', sitPhone: 'sit', sitBed: 'sitGround', sitForward: 'sitThink', sitCry: 'slump',
  kneel: 'kneel', kneelHold: 'kneelHold', kneelUp: 'kneelUp', kneelReach: 'kneelReach', kneelDunk: 'kneelReach', crouch: 'crouch', fall: 'fall',
  // doing things
  work: 'work', table: 'table', read: 'read', phone: 'phone', hold: 'hold', carry: 'carry', push: 'push', reach: 'reach', pour: 'pour', hands: 'hands',
  offer: 'offer', raise: 'raise', shoo: 'shoo', embrace: 'embrace', aim: 'aim', menace: 'angry', guard: 'arms', cower: 'nervous', stir: 'table', polish: 'work',
  windUp: 'windUp', feel: 'feel', cradle: 'cradle', grab: 'push', grapple: 'push', karate: 'angry', flail: 'cheer', inspect: 'hands', type: 'table', cook: 'table',
  hammer: 'chop', write: 'table', drinkHold: 'torch', bowlHold: 'hands', bowlReady: 'hands',
  // bowlHold: ball cradled at the chest. bowlReady: set at the top of the approach, ball raised. bowl: one full delivery (see BOWL).
  lift: 'carry', hoist: 'raise', sweep: 'work', smoke: 'think', count: 'hands', search: 'work', brace: 'push', clutch: 'belly', peekOver: 'look',
  // dancing and flying
  dance: 'dance', dance2: 'dance2', dance3: 'dance3', jig: 'jig', cheer: 'cheer', cheer2: 'cheer2', strut: 'dance2', modern: 'dance', chorus: 'dance3',
  fly: 'lie', glide: 'lie', swim: 'lie', air: 'air', sling: 'lie', dangle: 'air', tumble: 'air', float: 'recline',
  // fly: arms forward, superhero style. glide: arms at the sides, face down. swim: lazy breaststroke in the air. sling: prone in a harness.
  // float: lounging on a pool float. dangle: held up off the floor. strut: a showboat's victory dance. modern: earnest modern dance. chorus: kick line.
  waltz: 'dance', kickline: 'dance3',
  // gestures
  shrug: 'shrug', wave: 'wave', yes: 'yes', no: 'no', knock: 'knock', pick: 'pick', hit: 'hit', getup: 'getup', swing: 'swing', throw: 'u_throw',
  drink: 'eat', eat: 'eat', point: 'offer', slam: 'swing', punch: 'swing', shove: 'push', facepalm: 'sad', fist: 'raise', clap: 'cheer', toast: 'raise',
  bowl: 'u_throw', flinch: 'hit', duck: 'crouch', peek: 'look', toss: 'u_throw', kick: 'swing', recoil: 'hit', doubletake: 'shrug', offerUp: 'offer', tip: 'wave', sniff: 'eat', cough: 'hit', spit: 'hit', slap: 'swing', headshake: 'no', nod: 'yes', jump: 'cheer', stumble: 'hit', beckon: 'wave', salute: 'wave', cheerOnce: 'cheer', laughOnce: 'laugh',
  lick: 'eat', spin: 'cheer', highfive: 'wave', swipe: 'swing', underhand: 'u_throw', wipe: 'sad', brush: 'shrug', shake: 'no', gasp: 'hit', stretch: 'cheer',
  // lick: tongue to the ball. spin: a showy turn. tip: touches a hat brim. brush: pats dust off oneself. underhand: lobs something low.
};
export const ONCE = new Set(['shrug', 'wave', 'yes', 'no', 'knock', 'pick', 'hit', 'getup', 'swing', 'throw', 'drink', 'eat', 'point', 'slam', 'punch', 'shove', 'facepalm', 'fist', 'clap', 'toast', 'bowl', 'flinch', 'duck', 'peek', 'toss', 'kick', 'recoil', 'doubletake', 'offerUp', 'tip', 'sniff', 'cough', 'spit', 'slap', 'headshake', 'nod', 'jump', 'stumble', 'beckon', 'salute', 'cheerOnce', 'laughOnce', 'lick', 'spin', 'highfive', 'swipe', 'underhand', 'wipe', 'brush', 'shake', 'gasp', 'stretch']);
export const GAITS = ['walk', 'walkSlow', 'walkFast', 'run', 'jog', 'limp', 'sneak', 'carry', 'swagger', 'stagger'];
// What the animals can do.
export const ANIMAL_MOVES = ['idle', 'sit', 'lie', 'bark', 'hop', 'sniff', 'shake', 'flail', 'held'];

Object.assign(MOVES, VOCAB.moves, VOCAB.once);
for (const k in VOCAB.once) ONCE.add(k);

// The `bowl` gesture, agreed between cast and lanes. Play it with person.act('bowl', BOWL.sec).
// The bowler starts BOWL.approachM behind the release point facing down the lane; the clip itself carries the body forward
// (the person's position stays at the start). The ball leaves the right hand at BOWL.releaseSec, at `release` [left, up, ahead] metres
// from the start. `hand` is where the ball sits while held in bowlHold / bowlReady.
export const BOWL = { sec: 2.4, releaseSec: 1.5, approachM: 2.6, release: [-0.28, 0.14, 2.9], hand: [0, 1.25, 0.32] };
// Seat heights the seated poses expect, in metres above the person's position.
export const SEAT = { sit: 0.45, sitStool: 0.75, sitChair: 0.5, lounge: 0.35, sitBed: 0.55 };
