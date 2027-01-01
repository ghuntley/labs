// Hand-drawn glyphs on a 24x24 grid.
const P = {
  // pieces (filled)
  pawn: 'M12 3a3.6 3.6 0 0 0-2.3 6.4H8v2h1.6C9.4 14 8.6 16 7 17.5V19h10v-1.5c-1.6-1.5-2.4-3.5-2.6-6.1H16v-2h-1.7A3.6 3.6 0 0 0 12 3zM6 20h12v2H6z',
  rook: 'M5 3h3v2.5h2.5V3h3v2.5H16V3h3v6l-2.5 2 .8 7H18v2H6v-2h.7l.8-7L5 9zM5 21h14v1.5H5z',
  knight: 'M13 2l1 2.2c3.6 1 6 4.6 6 9.3 0 2.5-.6 4-1 5.5H7c0-3 2-4.6 4-6.4 1-1 1.6-1.8 1.7-2.8-1.3 1-2.6 1.3-3.6 2.4L7 14 4.3 12.6c-.5-1 0-2 .8-3L9 5.3 9.5 2.5l1.8 1.3zM6 20h14v2H6z',
  bishop: 'M12 1.5a1.6 1.6 0 0 1 1 2.9c2.6 1.7 4.5 4 4.5 6.6 0 1.8-1 3-2 3.8l1 1.7H16v1.5H8v-1.5h.5l1-1.7c-1-.8-2-2-2-3.8 0-2.6 1.9-4.9 4.5-6.6a1.6 1.6 0 0 1 1-2.9zm2.6 6.3-3.8 3.8 1.1 1.1 3.8-3.8zM6 19.5h12V22H6z',
  queen: 'M12 2a1.7 1.7 0 1 1 0 3.4A1.7 1.7 0 0 1 12 2zM4 5.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zm16 0a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zM8 4a1.4 1.4 0 1 1 0 2.8A1.4 1.4 0 0 1 8 4zm8 0a1.4 1.4 0 1 1 0 2.8A1.4 1.4 0 0 1 16 4zM4 9l4 4 .3-5.5L11 12l1-6 1 6 2.7-4.5L16 13l4-4-3 9H7zM7 19.5h10l1 2.5H6z',
  bolt: 'M13.5 1L4 13.5h6.5L9.5 23 20 9.5h-7z',
  award: 'M12 1.5l3.2 6.8 7.3.9-5.4 5.1 1.4 7.3L12 18l-6.5 3.6 1.4-7.3L1.5 9.2l7.3-.9z',
  flag: 'M5 2h2v20H5zM8 3h12l-3.5 5L20 13H8z',
  king: 'M11 1h2v2h2v2h-2v2.5c1-1 2.4-1.5 3.8-1.5C19.6 6 21.5 8 21.5 10.6c0 2.6-2.3 4.4-4 6.4v1.5h-11V17c-1.7-2-4-3.8-4-6.4C2.5 8 4.4 6 7.2 6c1.4 0 2.8.5 3.8 1.5V5H9V3h2zM6 20h12v2H6z',
};
// stroked glyphs
const L = {
  joust: 'M3 21L19 5M14 4l7-1-1 7M5 15l4 4M8 20l-4-4',
  fork: 'M12 21v-8M12 13L5 5M12 13l7-8M5 10V5h5M14 5h5v5',
  outpost: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM12 8v8M9 11l3-3 3 3',
  nightrider: 'M4 20v-8h5V5h6M15 5l5 4-5 4M4 20h.01M9 17l3 3 3-3M12 20v-6',
  skewer: 'M2 12h20M18 8l4 4-4 4M8 8a4 4 0 0 0 0 8M8 8a4 4 0 0 1 0 8M14 9v6',
  pin: 'M12 2v14M8 12l4 4 4-4M9 2h6M4 19c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3z',
  blessing: 'M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 6-8 11-8 11zM12 10v6M9 13h6',
  greekgift: 'M4 4l16 16M20 4L4 20M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M12 9l3 3-3 3-3-3z',
  quake: 'M12 3v9M8 8l4 4 4-4M2 20h5l2-4 3 5 3-5 2 4h5M4 15l3 1M20 15l-3 1',
  castle: 'M3 8h14l-3-3M21 16H7l3 3M17 8l-3 3M7 16l3-3',
  openfile: 'M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3',
  seventh: 'M7 3h2v2h2V3h2v2h2V3h2v5l-2 2 1 6H8l1-6-2-2zM3 21h18M4 17l2 2M20 17l-2 2',
  lance: 'M21 3L9 15M21 3l-9 3 6 6zM3 21l3-3M4 15l2-2M9 20l2-2',
  dominion: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM7 14l-1-5 3.5 2.5L12 8l2.5 3.5L18 9l-1 5zM8 16.5h8',
  decree: 'M13 2L5 13h6l-1 9 9-12h-6z',
  star: 'M12 1v22M1 12h22M4.2 4.2l15.6 15.6M19.8 4.2L4.2 19.8M12 8l4 4-4 4-4-4z',
  passant: 'M4 18C6 8 14 5 20 8M20 8l-5-1M20 8l-2 5M6 21l6-6M9 21h.01M15 14l4 6M19 14l-4 6',
  chain: 'M7 6a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM17 6a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM3 20c0-5 1.5-7 4-7s4 2 4 7zM13 20c0-5 1.5-7 4-7s4 2 4 7zM10 15h4',
  sacrifice: 'M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11zM12 11v6M9.5 13.5L12 11l2.5 2.5',
  promote: 'M4 9l4 4 4-8 4 8 4-4-2 9H6zM6 21h12',
  // gambits
  g_knight: 'M7 21V6h11M14 2l4 4-4 4M4 21h6',
  g_bishop: 'M5 19L19 5M11 5h8v8M5 13v6h6',
  g_rook: 'M12 21V3M6 9l6-6 6 6M7 21h10M8 16h8',
  g_queen: 'M12 3v18M3 12h18M6 6l12 12M18 6L6 18M10 5l2-2 2 2M10 19l2 2 2-2',
  g_pawn: 'M12 21V4M7 9l5-5 5 5M8 21h8M5 15l3-3M19 15l-3-3',
  // items
  salve: 'M9 2h6M10 2v6l-5 9a3 3 0 0 0 3 4h8a3 3 0 0 0 3-4l-5-9V2M7.5 15h9',
  boots: 'M7 3h7v9l6 3a2 2 0 0 1 1 2v3H6V8zM6 17h15M2 8h3M1 12h4',
  blade: 'M20 4l-1 5-9 9-4-4 9-9zM5 13l6 6M7 17l-4 4',
  mail: 'M8 3l4 3 4-3 5 4-3 4-1-1v11H7V10l-1 1-3-4zM12 10v8M9 13h6',
  tome: 'M4 5c3-1.5 5.5-1.5 8 0 2.5-1.5 5-1.5 8 0v14c-3-1.5-5.5-1.5-8 0-2.5-1.5-5-1.5-8 0zM12 5v14M7 9h2M15 9h2M7 13h2',
  gloves: 'M8 21v-4L5 12l2-1 2 2V5h2v6-8h2v8-7h2v7-5h2v9l-3 6z',
  fang: 'M5 4c5 2 9 2 14 0-1 8-4 13-7 17C9 17 6 12 5 4zM12 10c1 1.5 2 2.5 2 3.7a2 2 0 0 1-4 0c0-1.2 1-2.2 2-3.7z',
  heart: 'M12 21s-9-5.5-9-12a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 6.5-9 12-9 12zM12 17c-3-3-3-6 0-8 3 2 3 5 0 8z',
  chalice: 'M6 3h12c0 6-2 9-6 9S6 9 6 3zM12 12v7M7 21h10M7 7h10',
  thorns: 'M12 5l6 2v5c0 4-3 6-6 7-3-1-6-3-6-7V7zM12 5V1M18 8l4-2M6 8L2 6M18 13l4 1M6 13l-4 1M12 19v4',
  hourglass: 'M6 2h12M6 22h12M7 2c0 6 5 7 5 10s-5 4-5 10M17 2c0 6-5 7-5 10s5 4 5 10M10 19h4',
  cloak: 'M12 2c-3 0-5 3-5 6L3 21c3-2 6 1 9-1 3 2 6-3 9 1L17 8c0-3-2-6-5-6zM9.5 9a2.5 2.5 0 0 0 5 0 2.5 3 0 0 0-5 0z',
  sabre: 'M21 3C19 11 14 15 9 17l-2-2C12 12 16 8 21 3zM5 13l6 6M8 16l-5 5',
  scepter: 'M12 10v12M12 2l4 4-4 4-4-4zM6 5c-2 3 0 7 6 8 6-1 8-5 6-8M10 17h4',
  aegisplate: 'M12 2l9 4v6c0 5-5 9-9 10-4-1-9-5-9-10V6zM8 10h8M8 14h8',
  vorpal: 'M12 1l3 5-1 11h-4L9 6zM6 17h12M12 17v5M12 6v8M4 6l2 2M20 6l-2 2',
  orrery: 'M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM12 3c5 0 9 4 9 9s-4 9-9 9-9-4-9-9 4-9 9-9zM3.5 9c4-2 13-2 17 6M3.5 15c4 2 13 2 17-6',
  colossus: 'M3 8l4.5 4L12 4l4.5 8L21 8l-2 11H5zM5 15h14M12 15v4',
  regalia: 'M12 2l7 7-7 13L5 9zM5 9h14M12 2L9 9l3 13 3-13z',
  // ui
  sword: 'M14.5 17.5L3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2M14.5 6.5L18 3h3v3l-3.5 3.5M5 14l4 4M7 17l-3 3M3 19l2 2',
  recall: 'M12 3a9 9 0 1 1-9 9M3 12V6M3 12h6M12 8l-4 4 4 4M8 12h8',
  home: 'M3 11l9-8 9 8M5 10v10h14V10M10 20v-6h4v6',
  shop: 'M5 8h14l1 13H4zM9 8V6a3 3 0 0 1 6 0v2',
  coin: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7l3 5-3 5-3-5z',
  menu: 'M4 6h16M4 12h16M4 18h16',
  close: 'M6 6l12 12M18 6L6 18',
  gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
  book: 'M4 19V5a2 2 0 0 1 2-2h14v15H6a2 2 0 0 0 0 4h14M8 7h8M8 11h6',
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  friends: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-7 7-7s7 3 7 7M16 3.5a4 4 0 0 1 0 7M18 14c2.5.8 4 3.5 4 7',
  ping: 'M12 22s7-7 7-12a7 7 0 0 0-14 0c0 5 7 12 7 12zM12 7v4M12 14h.01',
  board: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  dice: 'M4 4h16v16H4zM8.5 8.5h.01M15.5 15.5h.01M12 12h.01M15.5 8.5h.01M8.5 15.5h.01',
  plus: 'M12 5v14M5 12h14',
  lock: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4',
  sound: 'M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12',
  mute: 'M4 9h4l5-4v14l-5-4H4zM16 9l6 6M22 9l-6 6',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  tower: 'M7 21l1.5-11L6 8V3h3v2h2V3h2v2h2V3h3v5l-2.5 2L17 21zM10 21v-4a2 2 0 0 1 4 0v4',
  skull: 'M12 3a8 8 0 0 0-5 14v4h10v-4a8 8 0 0 0-5-14zM9 11h.01M15 11h.01M10 21v-3M14 21v-3',
  check: 'M5 12l5 5 9-10',
  target: 'M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM12 1v5M12 18v5M1 12h5M18 12h5',
  swap: 'M4 8h15l-4-4M20 16H5l4 4',
  ladder: 'M7 2v20M17 2v20M7 6h10M7 12h10M7 18h10',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 3',
};

export function icon(name, cls = '') {
  if (P[name]) return `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[name]}" fill="currentColor" fill-rule="evenodd"/></svg>`;
  return `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${L[name] || L.star}"/></svg>`;
}
const paths = {};
export function drawPiece(ctx, name, x, y, size, fill, stroke) {
  const p = paths[name] ||= new Path2D(P[name]);
  ctx.save(); ctx.translate(x - size / 2, y - size / 2); ctx.scale(size / 24, size / 24);
  if (stroke) { ctx.lineWidth = 3.5; ctx.strokeStyle = stroke; ctx.lineJoin = 'round'; ctx.stroke(p); }
  ctx.fillStyle = fill; ctx.fill(p, 'evenodd'); ctx.restore();
}
