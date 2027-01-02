// A sample of every activity, used by tests and by ?play=<id>.
export const arena = { look: 'day', bounds: [-25, -25, 25, 25], walls: [{ box: [-8, 4, 3, 3], y1: 2.5 }, { box: [9, -2, 2, 6], y1: 2.5 }], marks: { start: [0, 0, -15, 0], end: [0, 0, 18, 0], mid: [0, 0, 0, 0] }, shots: { est: { pos: [0, 3, -20], at: [0, 2, 0], fov: 55 } } };
const foes = [[-4, 10], [4, 12], [0, 16]];
export const demos = {
  fly: { space: 1, o: { len: 1200, foes: 4 } },
  aim: { o: { cam: 'est', targets: [[-6, 3, 0], [0, 4, 5], [6, 3, 0]].map(at => ({ at, move: [2, 1, 0, 1] })) } },
  shoot: { o: { waves: [foes, foes.slice(0, 2)] } },
  brawl: { o: { foes: [[-2, -8], [2, -8]] } },
  duel: { pre: g => g.spawn('helmet', 'helmet', [0, -10]), o: { foe: 'helmet', zaps: true } },
  dodge: { pre: g => g.spawn('helmet', 'helmet', [0, -5]), o: { from: 'helmet', n: 5 } },
  rhythm: { o: { pattern: 'a.b.a.b.ab.a', bpm: 110, act: 'stomp' } },
  focus: { o: { dur: 4, beam: { from: 'player', to: [0, 2, 0] } } },
  balance: { o: { path: [[0, -5], [4, 5]], drops: 3 } },
  sneak: { o: { to: 'end', guards: [{ path: [[-12, 0], [6, 0]] }, { at: [10, 0, 10, -1.57], sweep: 0.8 }], caught: 'reset' } },
  search: { o: { items: [[-12, -5], [12, 8], { at: [3, 0], decoy: true }, [0, 15]], scan: true } },
  run: { o: { path: ['start', [0, 0], [5, 20]] } },
  scrub: { o: { stops: [0.8, 0.4] } },
  keypad: { o: { code: '12345' } },
  steps: { o: { steps: [{ label: 'Pull lever' }, { label: 'Flip switch', button: 'b' }, { label: 'Press button', button: 'c' }] } },
};
export function demoChapter(id) {
  const d = demos[id];
  return { id: 'demo', cast: ['starr', 'helmet', 'trooper'], scenes: [{ id, set: d.space ? 'space' : 'arena', async run(g) { if (!d.space) g.hero('starr', 'start'); d.pre?.(g); await g.play(id, { text: `Demo: ${id}`, ...d.o }); } }] };
}
