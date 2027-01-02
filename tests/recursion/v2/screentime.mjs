// How long each place, character and kind of play is on screen.
// Plays the whole campaign on autopilot with the real length of every voiced line.
//   node tests/recursion/v2/screentime.mjs [--out dir]
// `sec` is the autopilot's time. `est` adds what a person typically spends on top:
// thinking over each question, walking instead of running, and looking around.
import { Game, REMOTE } from '../../../games/recursion/core/game.js';
import { T } from '../../../games/recursion/core/tuning.js';
import { chapters, voiceIndex, write, isMain, r2 } from './lib.mjs';

export const HUMAN = { askSec: 6, sortSec: 2, chooseSec: 5, exploreK: 2.5, spotSec: 3, actionK: 1.3 };

export const stageOf = g => {
  const E = g.mode === 'game' ? g.eng : null;
  if (E?.kind === 'run') return { kind: 'course', key: `course:${E.st.id}`, set: `course:${E.cfg.course}` };
  if (E?.kind === 'map') return { kind: 'mind', key: `mind:${E.st.id}`, set: 'mind' };
  if (E?.kind === 'sneak') { const s = E.cfg.route === 'rig' ? 'stealth' : 'floor'; return { kind: 'set', key: `${s}:default`, set: s }; }
  return { kind: 'set', key: `${g.sc.set}:${g.sc.look}`, set: g.sc.set };
};

const bucket = (m, k, o = {}) => (m[k] ||= { ...o, sec: 0, est: 0 });
const add = (b, sec, est) => { b.sec += sec; b.est += est; };
const round = m => Object.fromEntries(Object.entries(m).sort((a, b) => b[1].est - a[1].est).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).map(([a, x]) => [a, typeof x === 'number' ? r2(x) : x]))]));

// each(g, stage, cast, est) observes every slice of time.
export async function measure(each) {
  const total = { sec: 0, est: 0 }, modes = {}, stages = {}, sets = {}, scenes = {}, looks = {}, people = {}, poses = {};
  const dt = 1 / 30;
  for (const ch of await chapters()) {
    const idx = voiceIndex(ch.n);
    const g = new Game(ch, { auto: true, voice: l => idx[l.v]?.[2] || 0 }); g.thorough = true;
    const sid = () => `${ch.n}.${g.sc.id}`;
    for (let i = 0; i < 30 * 3600 && g.mode !== 'end'; i++) {
      if (g.mode === 'load') g.begin();
      const st = stageOf(g), E = g.mode === 'game' ? g.eng : null;
      const mode = E ? E.kind : g.mode === 'choose' ? 'say' : g.mode;
      const line = g.mode === 'say' ? g.line : E?.opts ? E.q : g.cue;
      const spk = line && !REMOTE.has(line.fx) ? g.who(line.w) : null;
      const cast = st.kind !== 'set' ? (E.cfg.mode === 'foot' || E.cfg.mode === 'kayak' ? [{ ...g.p, pose: E.cfg.mode === 'kayak' ? 'kayak' : 'run' }, ...(E.cfg.chase ? [{ who: E.cfg.chase, look: E.cfg.chase, pose: 'run' }] : [])] : [])
        : E?.kind === 'sneak' ? [{ ...g.p, pose: 'sneak' }, { who: 'sec', look: 'sec', pose: '' }] : [g.p, ...g.actors.values()];
      const scene = sid(), phone = !!g.phone && g.mode === 'say';
      const charge = (sec, est) => {
        each?.(g, st, cast, est, mode);
        add(total, sec, est); add(bucket(modes, mode), sec, est);
        const S = bucket(stages, st.key, { set: st.set, kind: st.kind, talk: 0, walk: 0, action: 0, scenes: [] });
        add(S, sec, est); if (!S.scenes.includes(scene)) S.scenes.push(scene);
        const P = bucket(sets, st.set, { kind: st.kind, talk: 0, walk: 0, action: 0, variants: [] });
        add(P, sec, est); if (!P.variants.includes(st.key)) P.variants.push(st.key);
        const cat = mode === 'explore' ? 'walk' : ['say', 'deduce', 'sort'].includes(mode) ? 'talk' : 'action';
        S[cat] += est; P[cat] += est;
        add(bucket(scenes, scene, { title: g.sc.title, date: g.sc.date, set: `${g.sc.set}:${g.sc.look}` }), sec, est);
        for (const a of cast) {
          const pose = a.pose || (a === g.p && phone ? 'phone' : a.speed > 0.3 ? 'move' : 'stand');
          add(bucket(poses, pose), sec, est);
          for (const b of [bucket(looks, a.look, { who: a.who, speak: 0, player: 0, scenes: [] }), bucket(people, a.who, { speak: 0, player: 0, looks: [] })]) {
            add(b, sec, est);
            if (a === spk || (a.who === spk?.who && st.kind === 'set')) b.speak += est;
            if (a === cast[0]) b.player += est;
            if (b.scenes && !b.scenes.includes(scene)) b.scenes.push(scene);
            if (b.looks && !b.looks.includes(a.look)) b.looks.push(a.look);
          }
        }
      };
      charge(dt, dt * (mode === 'explore' ? HUMAN.exploreK : E && !E.opts && !E.done ? HUMAN.actionK : 1));
      g.update(dt);
      for (const e of g.drain()) {
        if (e.type === 'ask') charge(0, E?.kind === 'sort' ? HUMAN.sortSec : HUMAN.askSec);
        if (e.type === 'choose') charge(0, HUMAN.chooseSec);
        if (e.type === 'use') charge(0, HUMAN.spotSec);
      }
    }
    if (g.mode !== 'end') throw new Error(`chapter ${ch.n} stuck`);
  }
  return { note: 'Seconds. sec: autopilot with full voice timing. est: estimate for a person (see HUMAN in screentime.mjs). talk/walk/action/speak/player use est.', human: HUMAN, total: { sec: r2(total.sec), est: r2(total.est) }, modes: round(modes), sets: round(sets), stages: round(stages), people: round(people), looks: round(looks), poses: round(poses), scenes };
}

if (isMain(import.meta.url)) {
  const m = await measure();
  for (const s of Object.values(m.scenes)) { s.sec = r2(s.sec); s.est = r2(s.est); }
  write('screentime.json', m);
}
