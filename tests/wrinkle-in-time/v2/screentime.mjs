#!/usr/bin/env node
// Measures how long each place, look, character and pose is on screen, by playing the whole
// book with the autopilot while it listens to every line and visits every optional spot.
//   node tests/wrinkle-in-time/v2/screentime.mjs
// Writes inventory/screentime.json. Times are seconds.
import { mod, voiceIndex, write, isMain, scenes, round } from './lib.mjs';

const { Game } = await mod('js/sim.js');
const { Bot } = await mod('js/bot.js');
const { buildLayout } = await mod('js/places.js');
const { LOOKS } = await mod('js/looks.js');

const HZ = 20, NEAR = 14; // the conversation camera frames people within 14 m
const add = (o, k, v) => { o[k] = (o[k] || 0) + v; };
const sorted = o => Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, round(v, 1)]));
export const lookKey = (set, look) => (LOOKS[`${set}.${look}`] ? `${set}.${look}` : set);

// The pose the view shows for the player during a challenge (mirrors js/view.js).
function shown(g, a) {
  const G = g.game;
  if (g.o.ride) return a.model === 'centaur' ? 'fly' : 'ride';
  if (a !== g.p || !G || g.phase !== 'play' || a.pose !== 'idle') return a.pose;
  if (G.kind === 'hold') return G.cfg.love ? 'open' : G.mode === 'pull' || G.def.id === 'grip' ? 'pull' : G.mode === 'resist' ? 'brace' : G.mode === 'charge' ? 'open' : 'idle';
  if (G.kind === 'rhythm' && G.off) return 'hold';
  return a.pose;
}

let cache;
export async function measure() {
  if (cache) return cache;
  const R = { total: 0, sets: {}, looks: {}, scenes: [], roles: {}, models: {}, poses: {}, modes: {}, cams: {}, dwell: {}, marks: {} };
  const layouts = {};
  for (const s of await scenes()) {
    const idx = voiceIndex(s.ch.n), dt = 1 / HZ;
    const L = layouts[s.set + '.' + s.look] ||= buildLayout(s.set, s.look);
    const g = new Game(s, { layout: L, auto: true, voiceLen: l => idx[l.v]?.[2] || 0 }); g.god = true;
    const bot = new Bot(g, { talkS: 30, secrets: true });
    const S = { id: s.id, chapter: s.ch.n, title: s.title, set: s.set, look: s.look, seconds: 0, modes: {} };
    const set = R.sets[s.set] ||= { seconds: 0, modes: {}, scenes: [] }; set.scenes.push(s.id);
    const cell = L.indoor ? 1 : 4, dwell = R.dwell[s.set] ||= {}, marks = R.marks[s.set] ||= {};
    for (let n = 0; n < 1800 * HZ && !g.done; n++) {
      if (g.talk?.ask && g.talk.t > 3) g.choose(0);
      g.step(dt, bot.think(dt)); g.events.length = 0;
      const mode = g.mode;
      R.total += dt; S.seconds += dt; set.seconds += dt;
      add(S.modes, mode, dt); add(set.modes, mode, dt); add(R.modes, mode, dt); add(R.looks, lookKey(s.set, g.st.look), dt);
      const cam = g.st.vision || g.st.cam || (g.game && L.cams['game:' + g.def.id] ? 'game:' + g.def.id : null);
      if (cam && (g.talk || g.game)) add(R.cams, `${s.set}.${cam}`, dt);
      if (!g.o.vision && !L.flight) add(dwell, `${Math.round(g.p.x / cell) * cell},${Math.round(g.p.z / cell) * cell}`, dt);
      const line = g.line || g.cue?.line || (g.game?.kind === 'quiz' && g.phase === 'play' ? g.game.q?.line : null);
      const spk = line ? g.actor(line.w) : null;
      if (g.o.vision) continue;
      for (const a of g.actors) {
        if (a.hidden || (!g.o.ride && Math.hypot(a.x - g.p.x, a.z - g.p.z) > NEAR)) continue;
        const pose = a.speed > 0.3 && !g.o.ride ? 'move' : shown(g, a);
        for (const [tab, k] of [[R.roles, a.id], [R.models, a.model]]) {
          const e = tab[k] ||= { present: 0, speaking: 0, poses: {}, scenes: new Set(), models: new Set() };
          e.present += dt; if (a === spk) e.speaking += dt; add(e.poses, pose, dt); e.scenes.add(s.id); e.models.add(a.model);
        }
        add(R.poses, pose, dt);
        if (!g.o.ride && a.at && L.marks[a.at] && Math.hypot(L.marks[a.at].x - a.x, L.marks[a.at].z - a.z) < 0.6) add(marks, a.at, dt);
      }
    }
    if (!g.done) throw new Error(`${s.id} did not finish`);
    R.scenes.push(S);
  }
  return (cache = R);
}

const people = t => Object.fromEntries(Object.entries(t).sort((a, b) => b[1].present + b[1].speaking * 4 - a[1].present - a[1].speaking * 4)
  .map(([k, e]) => [k, { present: round(e.present, 1), speaking: round(e.speaking, 1), models: [...e.models], scenes: [...e.scenes], poses: sorted(e.poses) }]));

export async function main() {
  const R = await measure();
  const sets = Object.fromEntries(Object.entries(R.sets).sort((a, b) => b[1].seconds - a[1].seconds).map(([k, e], i) => [k, { rank: i + 1, seconds: round(e.seconds, 1), share: round(e.seconds / R.total), modes: sorted(e.modes), scenes: e.scenes }]));
  write('screentime.json', {
    about: 'Seconds on screen in one full playthrough by the autopilot, hearing every line and visiting every optional spot. A character counts as present within 14 m of the player. Ranked by presence plus four times speaking time.',
    total: round(R.total, 1), modes: sorted(R.modes), sets, looks: sorted(R.looks),
    scenes: R.scenes.map(s => ({ ...s, seconds: round(s.seconds, 1), modes: sorted(s.modes) })),
    roles: people(R.roles), models: people(R.models), poses: sorted(R.poses), fixedCameras: sorted(R.cams),
  });
  console.log(`screentime: ${(R.total / 60).toFixed(1)} min`);
}
if (isMain(import.meta.url)) await main();
