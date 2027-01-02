// The Pit of memory: wave after wave of every foe Hadrian has faced. No story, no end.
export const ARENA_I = 100;
const POOL = [['som', 'som', 'jaddian'], ['somgun', 'legion', 'jaddian'], ['cielcin', 'nahute', 'legion'], ['cielcin', 'cielcin', 'nahute', 'somgun']];
const CHAMPIONS = ['ghen', 'switch', 'siran', 'pallino', 'oalicomn', 'lin', 'calvert'];

export const arenaChapter = () => ({ n: 99, i: ARENA_I, arena: true, title: 'The Pit of Memory', sum: 'Every foe you have faced returns, wave upon wave. How long can you stand?', pages: [0, 0], lore: [], vo: null,
  steps: [{ k: 'fight', a: ['som', 'somgun', 'jaddian', 'legion', 'cielcin', 'nahute', 'brute', ...CHAMPIONS], o: 'Survive as long as you can', pg: [0, 0], env: 'pit', at: 'The Pit of Memory', party: [], pre: [], post: [] }] });

// Foes of wave n (from 1). Every fifth wave brings a champion.
export function wave(n, r) {
  const hurt = 1 + n * 0.07;
  if (n % 5 === 0) return { list: [CHAMPIONS[(n / 5 - 1) % CHAMPIONS.length], ...(n > 5 ? ['nahute', 'nahute'] : [])], scale: 0.6 + n * 0.04, hurt, boss: true };
  const pool = POOL.slice(0, Math.min(POOL.length, 1 + Math.floor(n / 2))).flat(), count = Math.min(12, 3 + Math.floor(n * 0.7));
  const list = Array.from({ length: count }, () => r.pick(pool));
  if (n >= 4 && n % 2 === 0) list[0] = 'brute';
  if (n >= 12) list[1] = 'brute';
  return { list, scale: 0.9 + n * 0.08, hurt, boss: false };
}
