import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (s: string) => d.querySelector<HTMLElement>(s);
  const text = (s: string) => el(s)?.textContent ?? '';
  const click = (node?: HTMLElement | null) => {
    if (!node?.offsetHeight) return;
    const r = node.getBoundingClientRect();
    const point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    if (node.contains(d.elementFromPoint(point.x, point.y))) return { Click: { point, fingerprint: getFingerprint(node) } };
  };
  const all = (s: string) => [...d.querySelectorAll<HTMLElement>(s)];
  const board = all('#board button'), radar = all('#radar button');
  const nums = board.map(n => n.matches('.placed,.clue') ? Number(n.dataset.digit) : 0);
  const row = (i: number) => Math.floor(i / 9), col = (i: number) => i % 9;
  const box = (i: number) => Math.floor(row(i) / 3) * 3 + Math.floor(col(i) / 3);
  const near = (i: number, j: number) => row(i) === row(j) || col(i) === col(j) || box(i) === box(j);
  const chosen = board.findIndex(n => n.classList.contains('chosen'));
  const candidates = nums.map((n, i) => n ? [] : [1,2,3,4,5,6,7,8,9].filter(v => !nums.some((m,j) => v === m && near(i,j))));
  const next = candidates.findIndex(c => c.length === 1);
  const play = d.body?.dataset.screen === 'play';
  const link = 'a[href="/games/raccoon-sudoku/"]';
  const energy = Number(text('#bank'));
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) || all(link).length === 1 && text(link) === 'Paw Pop Sudoku',
    entry: click(el(link)), ready: !!el('#scene svg') && board.length === 81 && radar.length === 81,
    screen: d.body?.dataset.screen, play, solo: click(el('#solo')), restart: click(el('#retry')),
    settings: click(el('#options')), menu: click(el('#pause')), notes: click(el('#notes')),
    valid: nums.every((n,i) => !n || n <= 9 && n > 0 && !nums.some((m,j) => i !== j && n === m && near(i,j))),
    count: all('#board .placed').length, clues: all('#board .clue').length, chosen: all('#board .chosen').length,
    health: all('.health').map(n => Number(n.dataset.hp)), energy, lights: all('#meter .on').length,
    fog: radar.every(n => ['?', '!', 'x', '.', 'o'].includes(n.dataset.mark ?? '') && !/\d/.test(n.textContent ?? '')),
    locked: all('#numbers, #board, #radar').every(n => w.getComputedStyle(n).touchAction === 'none'),
    fits: all('#arena, #numbers, #tabs, #weapons').every(n => {
      const b = n.getBoundingClientRect();
      return b.left >= -1 && b.right <= w.innerWidth + 1 && b.top >= -1 && b.bottom <= w.innerHeight + 1;
    }),
    attacked: !!el('#radar [data-mark="x"], #radar [data-mark="o"]'), won: text('#result-title') === 'You win!',
    next: next < 0 ? undefined : chosen === next ? click(el(`#numbers [data-digit="${candidates[next][0]}"]`)) : click(board[next]),
    switch: click(el('#to-radar')), back: click(el('#to-board')), grid: !!el('#board')?.offsetWidth,
    splash: click(el('#splash[aria-pressed=false]')), fire: click(radar[40]),
  };
});
