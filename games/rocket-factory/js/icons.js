// Hand-drawn SVG icon set. Each item has its own silhouette.
import { ITEMS } from './data.js';

const gearPath = (cx, cy, r, n, depth = 0.22) => {
  let d = '';
  for (let i = 0; i < n * 4; i++) {
    const a = (i / (n * 4)) * Math.PI * 2, rr = i % 4 < 2 ? r : r * (1 - depth);
    d += `${i ? 'L' : 'M'}${(cx + Math.cos(a) * rr).toFixed(1)} ${(cy + Math.sin(a) * rr).toFixed(1)}`;
  }
  return d + 'Z';
};
const lump = (a, b, c) => `<path d="M5 20l3-9 8-5 9 3 3 10-6 6H10z" fill="${a}"/><path d="M8 11l8-5 9 3-8 6z" fill="${b}"/><path d="M17 15l8-6 3 10-6 6z" fill="${c}"/>`;

const ITEM_SVG = {
  iron: lump('#8796a8', '#c5d2e0', '#5d6a7b') + '<path d="M10 17l3-2M12 22l3-3" stroke="#e8f0f8" stroke-width="2" stroke-linecap="round"/>',
  copper: lump('#c96f3a', '#f2a868', '#8f4a26') + '<circle cx="11" cy="18" r="2.2" fill="#4fc7ae"/><circle cx="21" cy="19" r="1.8" fill="#4fc7ae"/>',
  coal: lump('#3b3e47', '#6a6f7c', '#24262c') + '<path d="M5 20l3-9 8-5 9 3 3 10-6 6H10z" fill="none" stroke="#8a90a0" stroke-width="1.2"/>',
  quartz: '<path d="M16 3l5 8v15h-10V11z" fill="#e6d2f7"/><path d="M16 3l5 8v15h-5z" fill="#bfa0e6"/><path d="M8 12l4 6-1 9-5-2-1-8z" fill="#f6eeff"/><path d="M25 14l3 6-3 7-5-1 1-8z" fill="#d3b8f0"/>',
  crude: '<path d="M16 4c5 7 9 11 9 16a9 9 0 0 1-18 0c0-5 4-9 9-16z" fill="#6a48a8" stroke="#b79cf0" stroke-width="1.5"/><path d="M12 20a4 4 0 0 0 4 4" stroke="#d9c8ff" stroke-width="2.2" fill="none" stroke-linecap="round"/>',
  plate: '<path d="M4 19l12-6 12 6-12 6z" fill="#7f8c9b"/><path d="M4 19v3l12 6v-3z" fill="#66717f"/><path d="M28 19v3l-12 6v-3z" fill="#525c69"/><path d="M4 13l12-6 12 6-12 6z" fill="#dbe4ee"/><path d="M4 13v3l12 6v-3z" fill="#a9b5c3"/><path d="M28 13v3l-12 6v-3z" fill="#8794a3"/>',
  wire: '<g fill="none" stroke-width="3.4"><ellipse cx="16" cy="20" rx="10" ry="5" stroke="#b8622c"/><ellipse cx="16" cy="16" rx="10" ry="5" stroke="#e88a44"/><ellipse cx="16" cy="12" rx="10" ry="5" stroke="#ffb877"/></g>',
  gear: `<path d="${gearPath(16, 16, 13, 8)}M16 11a5 5 0 1 0 .01 0z" fill="#c3ccd6" fill-rule="evenodd" stroke="#6d7886" stroke-width="1.2"/>`,
  circuit: '<rect x="5" y="6" width="22" height="20" rx="3" fill="#35b562"/><path d="M9 11h5v5M23 21h-5v-4M9 21h4" stroke="#b9f5c8" stroke-width="1.8" fill="none"/><rect x="12" y="12" width="8" height="8" rx="1" fill="#1f2a26"/><path d="M9 26v3M14 26v3M19 26v3M24 26v3" stroke="#e8c060" stroke-width="2"/>',
  steel: '<path d="M6 6h20v5h-7v10h7v5H6v-5h7V11H6z" fill="#6f93c0"/><path d="M6 6h20v5H6z" fill="#a9c4e6"/><path d="M13 11h6v10h-6z" fill="#4d6d96"/>',
  glass: '<path d="M8 5h19l-3 22H5z" fill="#8fe3f0" fill-opacity=".75" stroke="#d8f8ff" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 21l8-11M17 22l4-6" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>',
  fuel: '<rect x="8" y="7" width="16" height="21" rx="4" fill="#ffc928"/><rect x="13" y="3" width="6" height="5" rx="1" fill="#c9ced6"/><rect x="8" y="14" width="16" height="7" fill="#e5482e"/><path d="M16 14.8c2 2.4 2.6 3 2.6 4a2.6 2.6 0 0 1-5.2 0c0-1 .6-1.6 2.6-4z" fill="#ffe9a0"/>',
  frame: '<g fill="none" stroke-linejoin="round" stroke-width="2.6"><path d="M16 4l11 6v12l-11 6-11-6V10z" stroke="#f4efe2"/><path d="M5 10l11 6 11-6M16 16v12" stroke="#ff8a3d"/><path d="M5 22l11-6M27 22L16 16" stroke="#f4efe2" stroke-width="1.4" opacity=".6"/></g>',
  engine: '<rect x="10" y="4" width="12" height="8" rx="2" fill="#ff6a3d"/><path d="M13 12h6l7 14H6z" fill="#c5ccd4"/><path d="M16 12h3l7 14H16z" fill="#8e98a4"/><path d="M11 28h10" stroke="#ffb347" stroke-width="3" stroke-linecap="round"/>',
  avionics: '<rect x="6" y="12" width="20" height="15" rx="3" fill="#e9e4f7"/><rect x="6" y="17" width="20" height="5" fill="#9d6cff"/><circle cx="16" cy="10" r="5" fill="#e8b54a"/><path d="M8 6a11 11 0 0 1 16 0" stroke="#c7a8ff" stroke-width="2.2" fill="none" stroke-linecap="round"/>',
};

const UI = {
  belt: '<rect x="3" y="8" width="26" height="16" rx="8" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M10 12l4 4-4 4M17 12l4 4-4 4" fill="none" stroke="#ffb347" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>',
  split: '<path d="M4 16h10l8-8h6M14 16l8 8h6M14 16h14" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linejoin="round"/><path d="M24 4l4 4-4 4M24 20l4 4-4 4" fill="none" stroke="#ffb347" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>',
  drill: '<path d="M9 20L16 3l7 17M11.5 14h9" fill="none" stroke="#ffc23e" stroke-width="2.6" stroke-linejoin="round"/><rect x="5" y="19" width="22" height="5" rx="2" fill="currentColor"/><path d="M12 25h8l-4 6z" fill="#ff8a3d"/>',
  smelter: '<path d="M8 28l2-14h12l2 14z" fill="currentColor"/><path d="M11 14V5h4v9M18 14V8h4v6" fill="currentColor"/><path d="M16 17c3 3 4 5 4 6.5a4 4 0 0 1-8 0c0-1.5 1-3.5 4-6.5z" fill="#ff7a2e"/>',
  generator: '<path d="M7 28c2-6 3-12 3-20h12c0 8 1 14 3 20z" fill="currentColor"/><path d="M17.5 11l-5 9h4l-1.5 6 6-9h-4z" fill="#ffc23e"/>',
  assembler: `<rect x="4" y="22" width="24" height="6" rx="2" fill="currentColor"/><path d="M8 22V8h14v5" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/><path d="${gearPath(20, 16, 6, 7, 0.3)}" fill="#3fd0c0"/>`,
  solar: '<path d="M8 8h20l-4 13H4z" fill="#4d8fe8" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M14.5 8l-4 13M21 8l-4 13M6 14.5h20M16 21v7M11 28h10" stroke="currentColor" stroke-width="2"/>',
  depot: '<rect x="11" y="15" width="10" height="9" rx="1.5" fill="#ff8a3d"/><path d="M16 15v-4M7 11h18" stroke="currentColor" stroke-width="2.6"/><path d="M3 8h8M21 8h8M5 28h22" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
  refinery: '<rect x="6" y="8" width="9" height="20" rx="4.5" fill="currentColor"/><rect x="18" y="15" width="8" height="13" rx="2" fill="currentColor"/><path d="M10 8V5h12v5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M22 6c2 2.5 3 3.5 3 5a3 3 0 0 1-6 0c0-1.5 1-2.5 3-5z" fill="#ffb02e"/><path d="M6 16h9M6 22h9" stroke="#ff8a3d" stroke-width="2.4"/>',
  fabricator: '<path d="M4 28V12l6-7h12l6 7v16z" fill="currentColor"/><path d="M10 28V15h12v13z" fill="#2c3e5c"/><circle cx="16" cy="20" r="4" fill="none" stroke="#c49bff" stroke-width="2.6"/>',
  hand: '<path d="M8 4l17 11-7.5 1.8L22 25l-3.5 1.8-4.3-8.3L8 24z" fill="currentColor"/>',
  trash: '<path d="M6 9h20M13 9V5h6v4M8.5 9l1.5 18h12l1.5-18M14 14v9M18 14v9" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>',
  rotate: '<path d="M26 16a10 10 0 1 1-3-7.2M24 3v6h-6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  undo: '<path d="M11 7L5 13l6 6M5 13h14a7 7 0 0 1 0 14h-4" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  close: '<path d="M8 8l16 16M24 8L8 24" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>',
  check: '<path d="M6 17l7 7L26 9" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>',
  bolt: '<path d="M18 3L7 18h7l-2 11 13-16h-8z" fill="currentColor"/>',
  menu: '<path d="M6 9h20M6 16h20M6 23h20" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
  flask: '<path d="M12 4h8M13 4v8L6 25a2 2 0 0 0 2 3h16a2 2 0 0 0 2-3l-7-13V4" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M10 20h12l3 6H7z" fill="#3fd0c0"/>',
  book: '<path d="M16 8c-3-2-7-3-12-2v19c5-1 9 0 12 2 3-2 7-3 12-2V6c-5-1-9 0-12 2zm0 0v19" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>',
  bulb: '<path d="M11 20a9 9 0 1 1 10 0v4H11z" fill="#ffd75e"/><path d="M12 28h8" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
  crew: '<circle cx="12" cy="11" r="5" fill="currentColor"/><path d="M3 27c0-6 4-9 9-9s9 3 9 9z" fill="currentColor"/><circle cx="23" cy="12" r="4" fill="currentColor" opacity=".6"/><path d="M23 18c4 0 7 3 7 8h-7c0-3-1-6-3-7z" fill="currentColor" opacity=".6"/>',
  rocket: '<path d="M16 2c5 4 7 10 6 19h-12C9 12 11 6 16 2z" fill="currentColor"/><circle cx="16" cy="12" r="3" fill="#e5482e"/><path d="M10 15l-5 8 6-1zM22 15l5 8-6-1z" fill="#ff8a3d"/><path d="M13 23h6l-3 8z" fill="#ffc23e"/>',
  camL: '<path d="M7 17a10 10 0 1 0 3-8.5M9 3v6.5h6.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  camR: '<path d="M25 17a10 10 0 1 1-3-8.5M23 3v6.5h-6.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  plus: '<path d="M16 7v18M7 16h18" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>',
  minus: '<path d="M7 16h18" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>',
  lock: '<rect x="7" y="14" width="18" height="13" rx="3" fill="currentColor"/><path d="M11 14v-3a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" stroke-width="3"/>',
  sound: '<path d="M5 12h5l7-6v20l-7-6H5z" fill="currentColor"/><path d="M21 11a7 7 0 0 1 0 10M25 7a12 12 0 0 1 0 18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>',
  mute: '<path d="M5 12h5l7-6v20l-7-6H5z" fill="currentColor"/><path d="M21 12l8 8M29 12l-8 8" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>',
  ping: '<path d="M16 29s-9-9-9-16a9 9 0 0 1 18 0c0 7-9 16-9 16z" fill="currentColor"/><circle cx="16" cy="13" r="3.5" fill="#1b2230"/>',
  fast: '<path d="M4 7l12 9-12 9zM16 7l12 9-12 9z" fill="currentColor"/>',
  home: '<path d="M4 16L16 5l12 11M8 14v13h16V14" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>',
  flow: '<path d="M4 24l7-8 6 4 11-12M21 8h7v7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
};

const svg = (body, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 32 32" aria-hidden="true">${body}</svg>`;
export const icon = (name, cls) => svg(UI[name] || '', cls);
export const itemIcon = (i, cls) => svg(ITEM_SVG[ITEMS[i].id], cls);
