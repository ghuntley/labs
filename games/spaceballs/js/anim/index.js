// Moves bodies: locomotion, acting, stunts, faces and lips.
import { Figure, loadClips, LIB } from './figure.js';
import { feeling } from './feel.js';
import { T } from '../core/tuning.js';

export const load = () => loadClips();

// Baseline stand-ins for the vocabulary.
const LOOP = { sit: 'sit', drive: 'sit', ride: 'sit', drums: 'sit', organ: 'sit', tied: 'sit', eat: 'sit', lie: 'die', sleep: 'die', faint: 'die', carried: 'die', kneel: 'crouch', crouch: 'crouch', cower: 'crouch', sneak: 'crouch', beg: 'crouch', play: 'crouch', crawl: 'crouch',
  guard: 'guard', shield: 'shield', castHold: 'castHold', strain: 'castHold', float: 'float', dangle: 'float', tumble: 'fall', work: 'work', type: 'work', comb: 'work', push: 'work', think: 'think', read: 'think', fret: 'fret', shiver: 'fret', mourn: 'mourn', cry: 'mourn', exhausted: 'mourn',
  seethe: 'seethe', look: 'look', attention: 'stand', salute: 'stand', choke: 'stun', stagger: 'stun', flail: 'stun', panic: 'fret', hold: 'umb', cheer: 'sayExcited', clap: 'sayExcited', dance: 'sayExcited', jig: 'sayExcited', laughLoop: 'sayExcited', handsUp: 'castHold' };
const ACT = { punch: 'cross', slap: 'hook', shove: 'bash', kick: 'kick', hit: 'hit', bump: 'hit2', recoil: 'hit2', bonk: 'hit', knock: 'knock', fall: 'die', trip: 'knock', getup: 'getup', wake: 'getup', jump: 'jump', land: 'land', roll: 'roll', dive: 'slide', dodge: 'dash',
  throw: 'throw', toss: 'throw', cast: 'cast', slash: 'slash', slash2: 'slash2', slash3: 'heavy', thrust: 'lunge', parry: 'shield', shoot: 'shoot', cheerOnce: 'raise', wave: 'raise', flex: 'raise', groin: 'stun', tantrum: 'stun', stomp: 'kick' };
const UPPER = new Set(['wave', 'point', 'facepalm', 'shrug', 'press', 'give', 'drink', 'visor', 'saluteOnce', 'grab', 'reach', 'catch', 'shoot', 'spray', 'scratch', 'wipe', 'pinch', 'toss', 'highfive', 'handshake']);

// ctx, refreshed by the view each frame: { mouth (0..1 or undefined), tone [round, wide, hiss], look (yaw offset), lookPitch, far, dist, cam, g }
export function animator(body, actor, V) { return new Animator(body, actor, V); }

class Animator {
  constructor(body, actor) { this.f = new Figure(body, {}); this.s = {}; this.n = 0; }
  update(dt, a, ctx) {
    const s = this.s, f = this.f, C = LIB.clips;
    s.speed = a.speed; s.clip = null; s.clipT = undefined; s.act = null; s.key = undefined; s.aim = a.loop === 'aim'; s.crouch = false; s.combat = false; s.over = null;
    s.talk = !!a.talk; s.hear = !!a.hear; s.still = !!a.talk?.L.still;
    s.mood = feeling(a.mood) || (a.hear ? feeling({ mood: a.hear.L.mood, k: 1 }) : null); s.feelK = a.mood ? 1 : T.hearFeelK;
    s.mouth = ctx.mouth; s.tone = ctx.tone; s.look = a.st.backwards ? Math.PI : ctx.look; s.pitch = ctx.lookPitch; s.far = ctx.far;
    const L = LOOP[a.loop];
    if (L === 'crouch') s.crouch = true;
    else if (L && (a.speed < 0.3 || L === 'die' || L === 'sit')) { s.clip = f.clipFor(L) === 'talk' ? L : f.clipFor(L); if (L === 'die') s.clipT = 9; }
    f.o.gun = a.held.R === 'rifle' || a.held.R === 'blaster';
    if (a.act) {
      const A = a.act, c = ACT[A.name] || (A.name === 'nod' || A.name === 'shake' ? null : 'reach');
      if (A.name === 'nod') s.over = (P, r) => r.rx(P, 'head', Math.sin(A.t / A.d * 12) * 0.2);
      else if (A.name === 'shake') s.over = (P, r) => r.ry(P, 'head', Math.sin(A.t / A.d * 14) * 0.35);
      else if (c && C[c]) {
        const t = A.loop ? A.t : (A.t / A.d) * Math.min(C[c].d, c === 'stun' ? 1.6 : 9); s.key = A.n;
        if (A.upper || UPPER.has(A.name) || (a.speed > 0.5 && !A.down) || s.clip === 'sit') { s.act = 'upper'; s.move = c; s.actT = t; }
        else { s.clip = c; s.clipT = t; }
      }
    }
    f.update(dt, s);
  }
  dispose() { this.f.dispose(); }
}
