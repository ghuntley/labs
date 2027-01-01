// Line icons for the interface.
const P = {
  bolt: 'M13 2 4 14h7l-1 8 9-12h-7z',
  flask: 'M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7.5 15h9',
  surge: 'M5 13l5-9v6h4M12 21l7-10h-5l2-7M3 18h5M2 9h3',
  galaxy: 'M12 12m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M12 5c5-2 10 0 10 3s-6 5-10 8-10 3-10 0 3-4 5-5M12 19c-1 2-4 3-6 3M12 5c1-2 4-3 6-3',
  concord: 'M12 5m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M5 18m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M19 18m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M10.8 7.2 6.2 15.8M13.2 7.2l4.6 8.6M7.5 18h9',
  menu: 'M4 7h16M4 12h16M4 17h16',
  chev: 'M6 15l6-6 6 6',
  lance: 'M12 2v13M7 10l5 5 5-5M5 21h14M8 18h8',
  rotate: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
  check: 'M5 12.5l4.5 4.5L19 7',
  close: 'M6 6l12 12M18 6 6 18',
  cursor: 'M5 3l14 8-6 2-2 6z',
  belt: 'M3 8h18v8H3zM7 10.5 9 12l-2 1.5M12 10.5l2 1.5-2 1.5M17 10.5l2 1.5-2 1.5',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
  undo: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14',
  home: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5',
  back: 'M15 5l-7 7 7 7',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  gift: 'M4 10h16v4H4zM6 14v6h12v-6M12 10v10M12 10C9 4 5 7 8 10M12 10c3-6 7-3 4 0',
  link: 'M4 12h12M12 7l5 5-5 5M20 5v14',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
};
export const glyph = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[n] || ''}"/></svg>`;
export function fillGlyphs(root = document) { for (const e of root.querySelectorAll('i[data-i]')) if (!e.firstChild) e.innerHTML = glyph(e.dataset.i); }
