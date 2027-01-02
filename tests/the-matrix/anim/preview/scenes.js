// Scripted situations for reviewing the runtime animator (node live.mjs).
// Each scene: { set?, view, dist, at: [seconds], dur, setup(g, S) -> focus actor, tick?(g, t, S) }.
import * as meta from '../../../../games/the-matrix/anim/meta.js';

const PI = Math.PI;
const drive = (a, v, dir = [0, 0, 1]) => { a.ctrl = (x, dt) => { x.speed = v; x.moveDir = dir; x.pos[0] += dir[0] * v * dt; x.pos[2] += dir[2] * v * dt; x.settle(dt); }; };
const once = (S, k, c, f) => { if (c && !S[k]) { S[k] = 1; f(); } };
const stairs = Array.from({ length: 6 }, (_, i) => ({ box: [0, 0.09 * (i + 1), 1 + i * 0.35, 3, 0.18 * (i + 1), 0.35] }));
const fight = (o = {}) => ({
  view: o.view || 'side', dist: o.dist || 7, at: o.at || [0.6, 0.75, 0.9, 1.05, 1.2, 1.4, 1.7, 2.2], follow: 1,
  setup(g, S) {
    S.a = g.hero(o.cast || 'neo', [0, 0, 0, 0], { kit: o.kit || 'hero', weapon: o.weapon });
    g.fight({ foes: [{ type: o.foe || 'thug', at: o.at3 || [0, 0, o.d || 1.2], hp: o.hp || 400 }], until: () => false, noFail: true });
    return S.a;
  },
  async tick(g, t, S) {
    S.e ||= [...g.actors.values()].find(x => x !== S.a);
    if (S.e?.f && !o.live && !S.go) S.e.f.t = 1e9;
    if (t > 0.5 && !S.go && S.e) { S.go = 1; const ML = await import('../../../../games/the-matrix/combat/melee.js').catch(() => null); if (ML) o.go(g, S, ML); }
  },
});

export const SCENES = {
  // setoff:cast/speed/dist
  setoff: { view: 'side', follow: 1, dist: 4.5, at: [0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 1.1, 1.3], setup(g, S) { const [c, v, d] = (S.arg || 'neo/1.6/4').split('/'); S.v = +v; S.d = +d; return (S.a = g.spawn('a', c, [0, 0, 0, 0], { seed: 3 })); },
    tick(g, t, S) { once(S, 1, t > 0.5, () => S.a.walk([0, 0, S.d], { direct: true, speed: S.v })); } },
  // dash:cast/speed — driven like a player, stopping dead after a second
  dash: { view: 'side', follow: 1, dist: 4.5, at: [0.55, 0.65, 0.8, 1.5, 1.6, 1.7, 1.8, 2.0], setup(g, S) { const [c, v] = (S.arg || 'neo/3.6').split('/'); S.v = +v; return (S.a = g.spawn('a', c, [0, 0, 0, 0], { seed: 3 })); },
    tick(g, t, S) { once(S, 1, t > 0.5, () => drive(S.a, S.v)); once(S, 2, t > 1.5, () => drive(S.a, 0)); } },
  // spin:cast/angle
  spin: { view: 'q', dist: 4.5, at: [0.5, 0.65, 0.8, 0.95, 1.1, 1.25, 1.4, 1.8], setup(g, S) { const [c, y] = (S.arg || 'neo/1.6').split('/'); S.y = +y; return (S.a = g.spawn('a', c, [0, 0, 0, 0], { seed: 3 })); },
    tick(g, t, S) { once(S, 1, t > 0.5, () => S.a.turn(S.y)); } },
  // pace:cast/speed/angle/base
  pace: { view: 'q', follow: 1, dist: 4.5, at: [1, 1.15, 1.3, 1.45, 1.6, 1.75], setup(g, S) { const [c, v, y = 0, b] = (S.arg || 'neo/1.6').split('/'); S.a = g.spawn('a', c, [0, 0, 0, 0], { seed: 3, base: b || 'idle' }); drive(S.a, +v, [Math.sin(+y), 0, Math.cos(+y)]); return S.a; } },
  walk: { view: 'side', follow: 1, at: [0.1, 0.3, 0.6, 1.0, 1.3, 1.6, 2.2, 2.6], setup(g, S) { S.a = g.spawn('a', 'neo:casual', [0, 0, 0, 0]); S.a.walk([0, 0, 3]); return S.a; } },
  run: { view: 'side', follow: 1, at: [0.1, 0.25, 0.5, 0.8, 1.0, 1.15, 1.3, 1.6], setup(g, S) { S.a = g.spawn('a', 'trinity', [0, 0, 0, 0]); S.a.run([0, 0, 5]); return S.a; } },
  turn: { view: 'q', at: [0.4, 0.6, 0.75, 0.9, 1.05, 1.2, 1.5, 2], setup(g, S) { return (S.a = g.spawn('a', 'morpheus', [0, 0, 0, 0])); }, tick(g, t, S) { once(S, 'k', t > 0.5, () => S.a.turn(2.2)); } },
  stairs: { set: { colliders: stairs }, view: 'side', follow: 1, at: [0.5, 0.9, 1.2, 1.5, 1.8, 2.1, 2.6, 3.2], setup(g, S) { S.a = g.spawn('a', 'civilian', [0, 0, 0, 0]); drive(S.a, 1.2); return S.a; }, tick(g, t, S) { once(S, 'k', t > 1.9, () => drive(S.a, 0)); } },
  slope: { set: { colliders: [{ ramp: [0, 0, 2, 3, 1.5, 4] }] }, view: 'side', follow: 1, at: [0.5, 1.2, 1.6, 2.0, 2.4, 3], setup(g, S) { S.a = g.spawn('a', 'civilian', [0, 0, -0.5, 0]); drive(S.a, 1.3); return S.a; }, tick(g, t, S) { once(S, 'k', t > 2, () => drive(S.a, 0)); } },
  strafe: { view: 'front', follow: 1, at: [0.8, 1.0, 1.2, 1.4, 2.2, 2.4, 2.6, 2.8], setup(g, S) { S.a = g.spawn('a', 'soldier', [0, 0, 0, 0], { held: { handR: 'rifle' } }); S.a.aim = { yaw: 0.3, pitch: 0.1, w: 1 }; drive(S.a, 2.4, [1, 0, 0]); return S.a; }, tick(g, t, S) { once(S, 'k', t > 1.8, () => drive(S.a, 2.4, [0.7, 0, -0.7])); } },
  talk: { view: 'q', dist: 5, at: [0.5, 1.2, 1.8, 2.4, 3, 3.6], setup(g, S) { S.a = g.spawn('a', 'tank', [0, 0, 0, 0]); S.b = g.spawn('b', 'mouse', [0.3, 0, 1.4, PI]); S.a.look(S.b); S.b.look(S.a); g.say({ who: 'tank', text: 'Listen, I have been waiting all week to show you this. You are going to love it, I promise.', emo: 'happy', int: 0.8, dur: 4 }, { actor: 'a' }); return S.a; }, tick(g, t, S) { once(S, 'k', t > 2, () => S.b.anim('nod')); } },
  seated: { view: 'qr', dist: 4, at: [0.5, 1.0, 1.6, 2.2, 3.2, 4.2, 5.0, 5.6], props: 'sit', setup(g, S) { return (S.a = g.spawn('a', 'morpheus', [0, 0, 0, 0], { mode: 'fixed', base: 'sit' })); },
    tick(g, t, S) { once(S, 1, t > 0.6, () => S.a.pose('offer_hands')); once(S, 2, t > 1.4, () => { S.a.pose('sit'); S.a.anim('drink'); }); once(S, 3, t > 3.6, () => { S.a.hold('cellphone'); S.a.anim('phone_answer', { upper: true }); }); once(S, 4, t > 5.2, () => S.a.look([3, 1.3, 2])); } },
  seataim: { view: 'qr', dist: 4, at: [0.3, 1.0, 1.56, 2.5], props: 'sit', setup(g, S) { S.a = g.spawn('a', 'switch', [0, 0, 0, 0], { mode: 'fixed', base: 'sit', held: { handR: 'pistol' } }); return S.a; }, tick(g, t, S) { once(S, 1, t > 0.4, () => (S.a.aim = { to: [0.5, 1.1, 3], w: 1 })); once(S, 2, t > 1.5, () => S.a.anim('pistol_fire', { upper: true })); once(S, 3, t > 1.8, () => (S.a.aim = { to: [1.2, 1.0, 0.2], w: 1 })); } },
  tray: { view: 'q', follow: 1, at: [0.5, 1.0], setup(g, S) { S.a = g.spawn('a', 'trinity', [0, 0, 0, 0], { held: { handR: 'tray' } }); S.a.walk([0, 0, 6]); return S.a; } },
  smoke: { view: 'qr', dist: 4, at: [1, 2.2, 3.4], props: 'sit', setup(g, S) { S.a = g.spawn('a', 'cypher', [0, 0, 0, 0], { mode: 'fixed', base: 'sit_talk', held: { handR: 'cigarette' } }); return S.a; } },
  kneelup: { view: 'side', at: [0.3, 0.6, 0.9, 1.2, 1.6, 2.2], setup(g, S) { return (S.a = g.spawn('a', 'neo', [0, 0, 0, 0], { base: S.arg || 'kneel' })); }, tick(g, t, S) { once(S, 1, t > 0.3, () => { S.a.pose(null); S.a.anim('get_up'); }); } },
  death: { set: { colliders: stairs }, view: 'side', dist: 6, follow: 1, at: [0.4, 0.8, 1.2, 1.6, 2.5, 4], setup(g, S) { return (S.a = g.spawn('a', 'cop', [0, 0.72, 2.05, PI])); }, tick(g, t, S) { once(S, 1, t > 0.3, () => { S.a.alive = false; S.a.anim(S.arg || 'death_front'); }); } },
  downaim: { view: 'side', dist: 4, at: [0.3, 1.2], setup(g, S) { S.a = g.spawn('a', 'trinity', [0, 0, 0, 0], { mode: 'fixed', base: 'down', held: { handR: 'pistol', handL: 'pistol' } }); return S.a; }, tick(g, t, S) { once(S, 1, t > 0.4, () => (S.a.aim = { to: [0, 2.5, 3], w: 1 })); } },
  shake: { view: 'side', dist: 5, at: [0.4, 0.7, 0.9, 1.2, 1.5, 2.2], setup(g, S) { S.a = g.spawn('a', 'neo:casual', [0, 0, 0, 0]); S.b = g.spawn('b', 'morpheus', [0.2, 0, 1.3, PI]); return S.a; }, tick(g, t, S) { once(S, 1, t > 0.3, () => { S.a.anim('handshake'); S.b.anim('handshake'); }); } },
  hug: { view: 'side', dist: 5, at: [0.4, 0.8, 1.2, 2, 3.2], setup(g, S) { S.a = g.spawn('a', 'neo', [0, 0, 0, 0]); S.b = g.spawn('b', 'trinity', [0, 0, 0.7, PI]); return S.a; }, tick(g, t, S) { once(S, 1, t > 0.3, () => { S.a.anim('embrace', { hold: true }); S.b.anim('embrace', { hold: true }); }); } },
  kiss: { view: 'side', dist: 5, at: [0.4, 0.9, 1.6, 2.4], setup(g, S) { S.a = g.spawn('a', 'neo', [0, 0, 0, 0]); S.b = g.spawn('b', 'trinity', [0, 0, 0.6, PI]); return S.a; }, tick(g, t, S) { once(S, 1, t > 0.3, () => { S.a.anim('kiss'); S.b.anim('kiss'); }); } },
  kissover: { view: 'front', dist: 5, props: 'chair', at: [0.4, 0.9, 1.6, 2.4], setup(g, S) { S.b = g.spawn('b', 'neo', [0, 0, 0, 0], { mode: 'fixed', base: 'lie_chair' }); S.a = g.spawn('a', 'trinity', [0.85, 0, -0.5, 0]); S.a.turn(S.b.eye, true); return S.b; }, tick(g, t, S) { once(S, 1, t > 0.3, () => S.a.anim('kiss')); } },
  pair: { view: 'side', dist: 7, at: [0.3, 0.5, 0.7, 0.9, 1.1, 1.3, 1.5, 1.7, 2.0, 2.6], setup(g, S) { S.a = g.spawn('a', 'neo', [0, 0, 0, 0], { base: 'fight_idle' }); S.b = g.spawn('b', 'smith', [0, 0, 1, PI], { base: 'fight_idle_agent' }); return S.a; }, tick(g, t, S) { once(S, 1, t > 0.3, () => meta.playPair(S.a, S.b, S.arg || 'finisher_c')); } },
  ragdoll: { set: { colliders: stairs }, view: 'side', dist: 6, follow: 1, at: [0.4, 0.6, 0.8, 1.0, 1.3, 1.7, 2.5, 3.5], setup(g, S) { return (S.a = g.spawn('a', 'cop', [0, 1.08, 2.75, PI])); }, tick(g, t, S) { once(S, 1, t > 0.3, () => (S.a.ragdoll = { impulse: [0, 1.5, -3], t: 0 })); } },
  carry: { view: 'q', follow: 1, at: [0.5, 1.0, 1.5, 2.0], setup(g, S) { S.a = g.spawn('a', 'trinity', [0, 0, 0, 0], { held: { handR: 'duffel' } }); S.a.walk([0, 0, 6]); return S.a; } },
  fly: { view: 'side', follow: 1, dist: 6, at: [0.3, 0.8, 1.4, 2.0], setup(g, S) { S.a = g.spawn('a', 'neo', [0, 3, 0, 0], { mode: 'fly' }); S.a.ctrl = (x, dt) => { const v = g.time > 0.5 ? [0, 8, 12] : [0, 0, 0]; x.vel = v; x.speed = Math.hypot(...v); for (let i = 0; i < 3; i++) x.pos[i] += v[i] * dt; }; return S.a; } },
  // any clip on a chosen character: clip:cast/clip/prop/base/flags (flags: l = left hand, k = look aside, u = upper body)
  clip: { view: 'qr', at: [0.5, 1.0, 1.5, 2.2], setup(g, S) {
    const [c, clip, prop, base, fl = ''] = S.arg.split('/'); S.clip = clip; S.fl = fl;
    S.a = g.spawn('a', c.replace('+', ':'), [0, 0, 0, 0], { base: base || undefined, mode: /^(sit|lie)/.test(base) ? 'fixed' : 'ground', held: prop ? { [fl.includes('l') ? 'handL' : 'handR']: prop } : {} });
    if (fl.includes('k')) S.a.look([2.5, 1.5, 2]);
    return S.a;
  }, tick(g, t, S) { once(S, 1, t > 0.2, () => { if (meta.CLIP_META[S.clip]?.loop) S.a.pose(S.clip); else if (S.clip) S.a.anim(S.clip, S.fl.includes('u') ? { upper: true } : {}); }); } },
  finisher: fight({ go: (g, S, ML) => ML.startFinisher(g.combat, S.a, S.e, S.arg || 'finisher_a') }),
  // throw:<degrees> aims the throw relative to the thrower's facing
  throw: fight({ go: (g, S, ML) => {
    const r = (+(S.arg || 0) * PI) / 180, d = S.arg ? [Math.sin(r), 0, Math.cos(r)] : undefined;
    if (d) { const y = g.cam.yaw; g.input.my = Math.sin(y) * d[0] + Math.cos(y) * d[2]; g.input.mx = -Math.cos(y) * d[0] + Math.sin(y) * d[2]; g.after(0.3, () => { g.input.mx = g.input.my = 0; }); }
    ML.startThrow(g.combat, S.a, S.e, d);
  } }),
  counter: fight({ go: (g, S, ML) => (S.a.f.ctrN = +(S.arg || 0), ML.doCounter(g.combat, S.a, [S.e], false)) }),
  duel: fight({ foe: 'master', go: (g, S, ML) => (S.a.f.ctrN = +(S.arg || 0), S.e.f.guard = S.e.f.guardMax = 200, ML.doCounter(g.combat, S.a, [S.e], false)) }),
  string: fight({ at: [0.55, 0.62, 0.7, 0.85, 0.95, 1.1, 1.25, 1.4], go: (g, S, ML) => ML.startMove(g.combat, S.a, S.arg || 'cross', { target: S.e, force: true }) }),
  flykick: fight({ d: 4, go: (g, S, ML) => ML.startMove(g.combat, S.a, S.arg || 'flying_kick', { target: S.e }) }),
  crane: fight({ cast: 'trinity', d: 2, go: (g, S, ML) => ML.startMove(g.combat, S.a, 'crane_kick', { target: S.e }) }),
  launch: fight({ go: (g, S, ML) => ML.startMove(g.combat, S.a, 'uppercut', { target: S.e, force: true }) }),
  one: fight({ kit: 'one', go: (g, S, ML) => ML.startMove(g.combat, S.a, 'one_palm', { target: S.e }) }),
  hold: { view: 'q', dist: 4.5, at: [0.6, 1.0, 1.3], setup(g, S) {
    const rear = S.arg === 'rear';
    S.a = g.spawn('a', 'smith', [0, 0, 0, 0], { mode: 'fixed', base: 'choke' }); S.b = g.spawn('b', 'neo', [0, 0, rear ? 0.45 : 1.0, rear ? 0 : PI], { mode: 'fixed', base: 'choked' }); return S.a;
  }, tick(g, t, S) { once(S, 1, t > 1.1, () => S.b.anim('struggle', { dur: 0.4, upper: true })); } },
  grab: fight({ foe: 'agent', go: (g, S, ML) => ML.startGrab(g.combat, S.e, S.a) }),
  // how a blow is taken: hit:<move> on a tough opponent, knock:<move> on a weak one, kill:<move>
  hit: fight({ foe: 'master', dist: 5.5, at: [0.6, 0.68, 0.74, 0.8, 0.9, 1.0, 1.15, 1.4], go: (g, S, ML) => { S.e.f.arch = { ...S.e.f.arch, poise: 0 }; ML.startMove(g.combat, S.a, S.arg || 'kick_round', { target: S.e, force: true }); } }),
  knock: fight({ dist: 8.5, at: [0.7, 0.85, 0.95, 1.05, 1.2, 1.4, 1.8, 2.6], go: (g, S, ML) => ML.startMove(g.combat, S.a, S.arg || 'kick_round', { target: S.e, force: true }) }),
  kill: fight({ hp: 5, at: [0.7, 0.85, 1.0, 1.15, 1.3, 1.5, 1.8, 2.4], go: (g, S, ML) => ML.startMove(g.combat, S.a, S.arg || 'cross', { target: S.e, force: true }) }),
  windup: fight({ d: 1.6, dist: 6, at: [0.55, 0.65, 0.75, 0.9, 1.05, 1.15, 1.25, 1.4], go: async (g, S) => { const AI = await import('../../../../games/the-matrix/combat/ai.js'); S.e.f.target = S.a; AI.beginAttack(g.combat, S.e, S.a, S.arg || 'kick_round'); } }),
  // striking someone off to the side
  snap: fight({ view: 'q', at3: [1.4, 0, -0.4], dist: 6, at: [0.5, 0.54, 0.57, 0.6, 0.64, 0.7, 0.8, 1.0], go: (g, S, ML) => ML.startMove(g.combat, S.a, S.arg || 'cross', { target: S.e, force: true }) }),
  // a body hurled by a script
  hurl: { view: 'side', dist: 8, follow: 1, at: [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.95, 1.3], setup(g, S) { return (S.a = g.spawn('a', 'smith', [0, 0, 2, 0], { base: 'fight_idle_agent' })); },
    tick(g, t, S) { once(S, 1, t > 0.3, () => { S.a.anim('launched', { hold: true }); g.leap(S.a, [0, 0, -2], +(S.arg || 0.45), { arc: 0.5, face: false }); }); } },
  // switching posture directly
  shift: { view: 'q', dist: 5.5, at: [0.3, 0.5, 0.7, 0.9, 1.2, 1.7, 2.0, 2.4, 2.9], setup(g, S) { return (S.a = g.spawn('a', 'trinity', [0, 0, 0, 0])); },
    tick(g, t, S) { once(S, 1, t > 0.3, () => S.a.pose(S.arg || 'kneel')); once(S, 2, t > 1.6, () => S.a.pose(null)); } },
};

// Build a game for one scene. Returns { g, S, focus, step() }.
export async function runScene(name, arg) {
  const { Game, flush } = await import('../../../../games/the-matrix/core/game.js');
  const { makeEnv } = await import('../../../../games/the-matrix/core/headless.js');
  const [id, a2] = name.split(':'), sc = SCENES[id]; if (!sc) throw new Error('unknown scene ' + id);
  const S = { arg: arg || a2, t: 0 };
  const g = new Game(makeEnv({ sets: { t: { id: 't', floor: 0, colliders: [], anchors: {}, bounds: [-60, -10, -60, 60, 60, 60], ...(sc.set || {}) } } }), { headless: true, quiet: true, seed: 7 });
  g.state = 'play'; g.lines = {}; await g.stage('t');
  const focus = sc.setup(g, S); await flush();
  return { g, S, sc, focus, async step(dt = 1 / 60) { S.t += dt; await sc.tick?.(g, S.t, S); g.step(dt); await flush(); if (g.error) throw g.error; } };
}
