// How long each scene stays on screen when the scripted player goes through the
// campaign with full voice timing, the way js/main.js runs it.
//   node tests/snow-crash/v2/screentime.mjs [--out file]
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { game, args, write, OUT, r2 } from './common.mjs';

const C = await game('core/campaign.js');
const { Narration, beatClips } = await game('core/voice.js');
const { emptyInput } = await game('core/sim.js');
const { Bot } = await game('core/bot.js');

export const kindOf = g => (g.track ? 'route' : g.mode === 'explore' || g.mode === 'hound' ? 'walk' : g.mode === 'duel' ? 'duel' : g.mode === 'shoot' ? 'shoot' : 'stage');

export function timeBeat(ch, b, H = 1 / 30) {
  const g = C.startBeat(ch, b, { god: true, auto: true }), clips = beatClips(ch, b);
  const N = new Narration(g, clips, { after: true, auto: true }), bot = new Bot();
  let t = 0, play = 0, coda = 0, roam = 0;
  const spoken = {};
  while (t < 900) {
    const I = N.coda ? emptyInput() : bot.read(g, H);
    g.update(H, I);
    for (const e of g.events.splice(0)) N.handle(e);
    N.update(H, N.coda ? emptyInput() : undefined);
    for (const e of N.events.splice(0)) if (e.type === 'speak') { const w = e.line.who || 'Narrator'; spoken[w] = r2((spoken[w] || 0) + e.dur); }
    t += H;
    if (N.coda) coda += H; else if (g.roam) roam += H; else if (!g.over) play += H;
    if (g.done && (g.state !== 'won' || !N.linger())) break;
  }
  return { id: `${ch}.${b}`, ch, b, title: C.chapter(ch).title, mode: g.mode, kind: kindOf(g), set: g.set, pov: g.pov, goal: g.beat.goal,
    seconds: r2(t), play: r2(play), roam: r2(roam), coda: r2(coda), voice: r2(clips.reduce((a, k) => a + (k ? k.dur : 0), 0)), state: g.state, spoken };
}

export function screenTime() {
  const beats = C.CHAPTERS.flatMap(c => c.beats.map((_, i) => timeBeat(c.n, i)));
  const total = beats.reduce((a, x) => a + x.seconds, 0);
  const sum = key => {
    const m = {};
    for (const x of beats) { const k = key(x), o = m[k] ||= { seconds: 0, beats: 0 }; o.seconds += x.seconds; o.beats++; }
    return Object.fromEntries(Object.entries(m).sort((a, b) => b[1].seconds - a[1].seconds).map(([k, o]) => [k, { seconds: Math.round(o.seconds), share: r2(o.seconds / total * 100), beats: o.beats }]));
  };
  const speakers = {};
  for (const x of beats) for (const [w, s] of Object.entries(x.spoken)) speakers[w] = (speakers[w] || 0) + s;
  return { totalSeconds: Math.round(total), byMode: sum(x => x.mode), byKind: sum(x => x.kind), byPov: sum(x => x.pov),
    byPlace: sum(x => (x.kind === 'route' ? 'route:' : 'set:') + x.set),
    speakers: Object.fromEntries(Object.entries(speakers).sort((a, b) => b[1] - a[1]).map(([k, s]) => [k, Math.round(s)])), beats };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { opt } = args(), S = screenTime();
  write(opt.out || path.join(OUT, 'screentime.json'), S);
  console.log(`${(S.totalSeconds / 60).toFixed(1)} min`);
  for (const k of ['byMode', 'byPov']) console.log(Object.entries(S[k]).map(([n, o]) => `${n} ${(o.seconds / 60).toFixed(1)}m`).join(', '));
  console.log(Object.entries(S.byPlace).map(([n, o]) => `${n} ${(o.seconds / 60).toFixed(1)}m/${o.beats}`).join(', '));
  console.log(Object.entries(S.speakers).slice(0, 30).map(([n, s]) => `${n} ${(s / 60).toFixed(1)}m`).join(', '));
  const bad = S.beats.filter(x => x.state !== 'won'); if (bad.length) console.log('unfinished', bad.map(x => x.id));
}
