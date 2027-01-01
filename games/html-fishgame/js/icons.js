// Hand-drawn SVG icons for the interface.
const S = (body, vb = '0 0 48 48') => `<svg viewBox="${vb}" aria-hidden="true" focusable="false">${body}</svg>`;
const st = 'stroke="#10262e" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';

export const ICON = {
  coin: S(`<circle cx="24" cy="24" r="19" fill="#ffc531" ${st}/><circle cx="24" cy="24" r="12.5" fill="#ffdd6a" stroke="#d98a00" stroke-width="2.5"/><path d="M17 24c3-5 9-5 12 0-3 5-9 5-12 0zm12 0 4-4v8z" fill="#d98a00"/>`),
  health: S(`<path d="M24 41S6 30 6 17.5C6 11 11 7 16 7c3.6 0 6.4 2 8 5 1.6-3 4.4-5 8-5 5 0 10 4 10 10.5C42 30 24 41 24 41z" fill="#ff4d5e" ${st}/><path d="M13 17c0-3 2-5 5-5" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" opacity=".8"/>`),
  bait: S(`<path d="M30 4v22a9 9 0 0 1-18 0v-5l5 5" fill="none" stroke="#10262e" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path d="M30 4v22a9 9 0 0 1-18 0v-5l5 5" fill="none" stroke="#cfd8de" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 30c6-10 10 8 16 0s8 10 16-2" fill="none" stroke="#10262e" stroke-width="11" stroke-linecap="round"/><path d="M8 30c6-10 10 8 16 0s8 10 16-2" fill="none" stroke="#ff8a8a" stroke-width="6" stroke-linecap="round"/>`),
  pole: S(`<path d="M8 42C16 26 26 12 42 6" fill="none" stroke="#10262e" stroke-width="8" stroke-linecap="round"/><path d="M8 42C16 26 26 12 42 6" fill="none" stroke="#e0a050" stroke-width="4" stroke-linecap="round"/><path d="M42 6v22" stroke="#fff" stroke-width="1.8"/><circle cx="42" cy="30" r="4" fill="#ff4d3a" ${st}/><circle cx="19" cy="35" r="6" fill="#9fb0bc" ${st}/><circle cx="19" cy="35" r="1.5" fill="#10262e"/>`),
  bobber: S(`<path d="M24 3v10" stroke="#10262e" stroke-width="4" stroke-linecap="round"/><path d="M10 27a14 14 0 0 1 28 0z" fill="#ff4d3a" ${st}/><path d="M10 27a14 14 0 0 0 28 0z" fill="#fff" ${st}/><path d="M4 44c4-3 6 3 10 0M34 44c4-3 6 3 10 0" fill="none" stroke="#5fe3c8" stroke-width="3" stroke-linecap="round"/>`),
  damage: S(`<path d="M24 3l5 12 12-6-5 13 10 6-13 2 2 14-11-9-11 9 2-14L2 28l10-6-5-13 12 6z" fill="#ff8a2a" ${st}/><circle cx="24" cy="25" r="7" fill="#ffe14a"/>`),
  reel: S(`<circle cx="21" cy="26" r="15" fill="#5fb8ff" ${st}/><circle cx="21" cy="26" r="7" fill="#e8f4ff" ${st}/><path d="M21 26l17-14" stroke="#10262e" stroke-width="7" stroke-linecap="round"/><path d="M21 26l17-14" stroke="#cfd8de" stroke-width="3" stroke-linecap="round"/><circle cx="39" cy="11" r="5" fill="#ffc531" ${st}/>`),
  frenzy: S(`<path d="M27 3L9 27h12l-3 18 21-26H26z" fill="#ffc531" ${st}/>`),
  fish: S(`<path d="M4 24c8-13 24-13 32 0-8 13-24 13-32 0z" fill="#5fe3c8" ${st}/><path d="M35 24l10-10v20z" fill="#2fb8a8" ${st}/><circle cx="14" cy="22" r="3" fill="#10262e"/>`),
  skull: S(`<path d="M24 5C13 5 7 12 7 21c0 6 3 9 6 11v8h22v-8c3-2 6-5 6-11 0-9-6-16-17-16z" fill="#f4ecd8" ${st}/><circle cx="17" cy="22" r="5" fill="#10262e"/><circle cx="31" cy="22" r="5" fill="#10262e"/><path d="M20 40v-6m8 6v-6" ${st}/>`),
  crown: S(`<path d="M6 36L4 14l11 9 9-15 9 15 11-9-2 22z" fill="#ffc531" ${st}/><path d="M8 42h32" ${st}/>`),
  lure: S(`<path d="M24 4c8 8 8 22 0 30-8-8-8-22 0-30z" fill="#ff5d8f" ${st}/><path d="M17 18h14M17 25h14" stroke="#ffe14a" stroke-width="4"/><circle cx="24" cy="12" r="2.5" fill="#10262e"/><path d="M24 34v6a5 5 0 0 1-10 0m10 0a5 5 0 0 0 10 0" fill="none" stroke="#cfd8de" stroke-width="3" stroke-linecap="round"/>`),
  snack: S(`<circle cx="24" cy="28" r="16" fill="#7ab83a" ${st}/><ellipse cx="24" cy="17" rx="10" ry="4" fill="#fff8e8" ${st}/><path d="M26 17l5-13h8" fill="none" stroke="#ff4d6d" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`),
  pause: S(`<rect x="12" y="9" width="9" height="30" rx="2" fill="currentColor"/><rect x="27" y="9" width="9" height="30" rx="2" fill="currentColor"/>`),
  book: S(`<path d="M8 8h13a5 5 0 0 1 3 2 5 5 0 0 1 3-2h13v30H28a5 5 0 0 0-4 3 5 5 0 0 0-4-3H8z" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/><path d="M24 10v30" stroke="currentColor" stroke-width="4"/>`),
  lock: S(`<rect x="10" y="21" width="28" height="21" rx="4" fill="#8a9aa4" ${st}/><path d="M16 21v-6a8 8 0 0 1 16 0v6" fill="none" stroke="#8a9aa4" stroke-width="5"/>`),
  check: S(`<path d="M9 25l10 10L39 13" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`),
  wave: S(`<path d="M3 28c6-10 10-10 14 0s8 10 14 0 8-10 14 0" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><path d="M3 39c6-8 10-8 14 0s8 8 14 0 8-8 14 0" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" opacity=".6"/>`),
  hello: S(`<path d="M14 26V12a3 3 0 0 1 6 0v10-14a3 3 0 0 1 6 0v14-11a3 3 0 0 1 6 0v13-7a3 3 0 0 1 6 0v11c0 9-6 15-14 15-6 0-9-3-12-8l-5-8a3 3 0 0 1 5-3z" fill="currentColor"/>`),
  boot: S(`<path d="M16 6h14v20c6 2 12 4 12 10v6H14z" fill="#7a5a3a" ${st}/><path d="M14 37h28" ${st}/><path d="M20 6c0 6 4 6 4 12" fill="none" stroke="#5fae4a" stroke-width="3"/>`),
  chest: S(`<path d="M6 22c0-10 6-14 18-14s18 4 18 14v18H6z" fill="#a8682e" ${st}/><path d="M6 22h36M14 10v30M34 10v30" stroke="#ffc531" stroke-width="4"/><rect x="20" y="19" width="8" height="10" rx="2" fill="#ffc531" ${st}/>`),
  duck: S(`<path d="M6 28c4 4 10 2 14 0-6-10 2-18 10-16s10 12 4 16c6 2 8 6 6 10-4 6-26 6-30 0-3-4-4-7-4-10z" fill="#ffd83a" ${st}/><path d="M36 18l8 3-8 3z" fill="#ff8a2a" ${st}/><circle cx="30" cy="18" r="2.5" fill="#10262e"/><path d="M18 12l10-8 10 8z" fill="#1f3f7a" ${st}/>`),
  // touch glyphs
  tFire: S(`<circle cx="24" cy="24" r="13" fill="none" stroke="currentColor" stroke-width="4"/><path d="M24 4v10m0 20v10M4 24h10m20 0h10" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><circle cx="24" cy="24" r="3" fill="currentColor"/>`),
  tHook: S(`<path d="M30 6v24a10 10 0 0 1-20 0v-8l7 7" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="30" cy="7" r="4" fill="currentColor"/>`),
  tJump: S(`<path d="M24 38V10M12 22l12-12 12 12" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`),
  tDash: S(`<path d="M8 12l12 12-12 12M24 12l12 12-12 12" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`),
  tReload: S(`<path d="M38 24a14 14 0 1 1-5-10.7" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><path d="M35 5v10H25" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`),
  tSwap: S(`<path d="M8 17h30l-8-8M40 31H10l8 8" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`),
  tAim: S(`<circle cx="24" cy="24" r="16" fill="none" stroke="currentColor" stroke-width="4"/><circle cx="24" cy="24" r="5" fill="currentColor"/>`),
};

const G = (d, extra = '') => S(`<path d="${d}" fill="currentColor"/>${extra}`, '0 0 120 48');
export const GUN_ICON = [
  G('M30 10h62v13H62l-2 6H50l-5 17H30l6-23h-6z', '<path d="M52 23v8h8l3-8" fill="none" stroke="currentColor" stroke-width="3"/>'),
  G('M4 16h22v-4h58v5h14v-3h4v3h14v6H98v5H74v-3h-8l6 22H60l-6-22h-8l-6 16H30l5-17H26v-3H8v10H4z'),
  G('M2 20l30-6h4v-3h44v3h10v-3h6v4h22v5H96v3H78l-2 1c2 8 6 14 12 19l-10 5C70 42 66 34 64 25H50l-5 15H35l4-15h-7L4 34z'),
  G('M2 14h26v-4h50v3h26v2h14v7h-14v3H78v2H66v18H46V27h-6l-5 14H26l4-14h-4L4 32z', '<path d="M84 25l14 16M84 25l-6 16" stroke="currentColor" stroke-width="3"/>'),
  G('M4 18h10v-6h40v4h62v4H60v2h58v5H60v2h56v5H54v4H14v-6H4z', '<path d="M22 12V4h26v8M70 14v22M100 14v22" fill="none" stroke="currentColor" stroke-width="4"/><rect x="24" y="38" width="22" height="10" fill="currentColor"/>'),
];
export const ROD_ICON = S('<path d="M6 44C30 26 70 10 114 6" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><circle cx="30" cy="36" r="7" fill="currentColor"/><path d="M114 6v26" stroke="currentColor" stroke-width="2"/><circle cx="114" cy="35" r="5" fill="currentColor"/>', '0 0 120 48');

// A little portrait of each species for the log and catch cards.
export function fishIcon(sp, hidden = false) {
  const L = sp.look, c = k => (hidden ? '#00000055' : L[k] || L.side), o = hidden ? 'stroke="none"' : 'stroke="#10262e" stroke-width="2.5" stroke-linejoin="round"';
  const eye = (x, y, r = 4) => (hidden ? '' : `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke="#10262e" stroke-width="2"/><circle cx="${x - r * 0.25}" cy="${y}" r="${r * 0.5}" fill="#10262e"/>`);
  const vb = '0 0 96 64';
  let b = '';
  switch (L.body) {
    case 'crab':
      b = `<path d="M28 38L12 50M30 42L18 58M68 38l16 12M66 42l12 16M34 44l-6 14M62 44l6 14" fill="none" stroke="${hidden ? c() : '#10262e'}" stroke-width="5" stroke-linecap="round"/>` +
        `<path d="M30 32L16 22M66 32l14-10" stroke="${c('side')}" stroke-width="6"/><path d="M18 26a11 11 0 1 1 2-18l-6 9 10 1a11 11 0 0 1-6 8zM78 26a11 11 0 1 0-2-18l6 9-10 1a11 11 0 0 0 6 8z" fill="${c('back')}" ${o}/>` +
        `<path d="M40 28v-10M56 28v-10" stroke="${hidden ? c() : '#10262e'}" stroke-width="3"/><ellipse cx="48" cy="38" rx="24" ry="14" fill="${c('side')}" ${o}/>` + eye(40, 16, 5) + eye(56, 16, 5); break;
    case 'lobster': case 'isopod':
      if (L.body === 'isopod') { b = `<path d="M10 44C10 14 86 14 86 44z" fill="${c('side')}" ${o}/>` + (hidden ? '' : [24, 36, 48, 60, 72].map(x => `<path d="M${x} ${x === 48 ? 22 : 25}v19" stroke="${L.pat2}" stroke-width="3"/>`).join('')) + `<path d="M18 44l-3 8M34 44l-2 8M50 44v8M66 44l2 8M80 44l3 8M14 36L4 26" stroke="${hidden ? c() : '#10262e'}" stroke-width="3" fill="none"/>` + eye(18, 37); break; }
      b = `<path d="M30 30C20 10 10 8 4 6M34 28C30 12 24 6 18 2" fill="none" stroke="${c('fin')}" stroke-width="2.5"/><path d="M56 30c14 0 24 6 28 16l8 8-16-2c-4-8-10-10-20-10z" fill="${c('back')}" ${o}/><ellipse cx="44" cy="36" rx="18" ry="11" fill="${c('side')}" ${o}/><path d="M34 40L22 46" stroke="${c('side')}" stroke-width="6"/><path d="M26 50C14 60 2 50 6 40l10 6-4-10c10-2 16 6 14 14z" fill="${c('back')}" ${o}/>` + eye(32, 28); break;
    default: {
      const G2 = { slim: [11, 0], round: [19, 0], disc: [25, 1], torpedo: [15, 0], long: [9, 0], eel: [8, 2], mahi: [17, 3], shark: [14, 4], ball: [24, 5], angler: [22, 6] }[L.body] || [16, 0];
      const [h, kind] = G2, y = 34, x0 = L.bill ? 26 : kind === 5 || kind === 6 ? 18 : 8, x1 = kind === 2 ? 92 : kind >= 5 ? 70 : 74;
      if (kind === 2) {
        const d = 'M8 30c10-12 22-10 30 0s18 14 28 4 14-12 22-6c-8 0-10 8-20 16S44 50 34 40 18 34 12 40z';
        b = `<path d="${d}" fill="${c('side')}" ${o}/>` + (L.crest ? `<path d="M14 24L10 8M18 23l2-15M22 23l8-12" stroke="${c('fin')}" stroke-width="3.5" stroke-linecap="round"/>` : '') + (hidden ? '' : `<path d="M24 30c8 0 10 6 16 10s14 4 20 0" fill="none" stroke="${L.pat2}" stroke-width="3" stroke-dasharray="${L.pat === 'zig' ? '6 3' : '1 7'}" stroke-linecap="round"/>`) + eye(16, 30); break;
      }
      const len = x1 - x0, mx = x0 + len * (kind === 3 ? 0.25 : 0.42);
      const tail = kind === 4 ? `M${x1 - 4} ${y}L94 ${y - 22}L86 ${y}l6 14z` : kind === 5 || kind === 6 || kind === 1 || L.body === 'round' ? `M${x1 - 6} ${y}q14-18 22-14-4 14 0 28-8 4-22-14z` : `M${x1 - 4} ${y}L93 ${y - 17}L85 ${y}l8 17z`;
      const body = kind === 3 ? `M${x0} ${y + 4}C${x0} ${y - h - 6} ${x0 + 14} ${y - h} ${mx + 10} ${y - h + 4}S${x1 - 8} ${y - 4} ${x1} ${y}C${x1 - 10} ${y + 6} ${mx} ${y + h} ${x0 + 12} ${y + h - 4}C${x0 + 4} ${y + h - 6} ${x0} ${y + 8} ${x0} ${y + 4}z`
        : kind >= 5 ? `M${x0} ${y}a${len / 2} ${h} 0 1 0 ${len} 0a${len / 2} ${h} 0 1 0 ${-len} 0z`
        : `M${x0} ${y + 2}C${x0 + 8} ${y - h} ${mx - 6} ${y - h - 3} ${mx + 6} ${y - h + 1}S${x1 - 10} ${y - 5} ${x1} ${y - 2}v4C${x1 - 10} ${y + 5} ${mx + 14} ${y + h} ${mx} ${y + h}S${x0 + 6} ${y + h - 4} ${x0} ${y + 2}z`;
      const fin = kind === 4 || L.body === 'torpedo' ? (L.sail ? `M${mx - 8} ${y - h + 2}C${mx} ${y - h - 22} ${mx + 20} ${y - 20} ${x1 - 12} ${y - 6}z` : `M${mx - 4} ${y - h + 2}L${mx + 10} ${y - h - 13}L${mx + 14} ${y - h + 5}z`) : kind >= 5 ? `M${x1 - 16} ${y - h + 8}l12-8-2 16z` : `M${mx - 12} ${y - h + 3}Q${mx + 4} ${y - h - 12} ${x1 - 14} ${y - 6}z`;
      b = `<path d="${tail}" fill="${c('fin')}" ${o}/><path d="${fin}" fill="${c('fin')}" ${o}/>`;
      if (L.bill) b += `<path d="M${x0 + 4} ${y - 2}L2 ${y}l${x0 + 2} 3z" fill="${c('back')}" ${o}/>`;
      if (L.spikes && !hidden) for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, cx = x0 + len / 2; b += `<path d="M${cx + Math.cos(a) * len * 0.45} ${y + Math.sin(a) * h * 0.9}L${cx + Math.cos(a) * (len / 2 + 7)} ${y + Math.sin(a) * (h + 6)}" stroke="#10262e" stroke-width="3" stroke-linecap="round"/>`; }
      if (L.lure) b += `<path d="M${x0 + 22} ${y - h + 2}C${x0 + 20} 0 ${x0} 2 ${x0 - 8} 14" fill="none" stroke="${hidden ? c() : '#10262e'}" stroke-width="3"/><circle cx="${x0 - 8}" cy="16" r="5" fill="${hidden ? c() : L.glow}" ${o}/>`;
      b += `<path d="${body}" fill="${c('side')}" ${o}/>`;
      if (!hidden) {
        const id = 'fc' + sp.i + '_' + (fishIcon.n = (fishIcon.n || 0) + 1);
        let pat = `<path d="M0 ${y + h * 0.35}Q48 ${y + h * 0.1} 96 ${y + h * 0.3}V64H0z" fill="${L.belly}"/><path d="M0 0h96v${y - h * 0.45}Q48 ${y - h * 0.75} 0 ${y - h * 0.4}z" fill="${L.back}"/>`;
        if (L.pat === 'bars') for (let i = 0; i < 5; i++) pat += `<path d="M${mx - 8 + i * 9} 0l-5 64" stroke="${L.pat2}" stroke-width="4.5" opacity=".85"/>`;
        if (L.pat === 'stripe') pat += `<path d="M0 ${y - 1}h96" stroke="${L.pat2}" stroke-width="4"/>`;
        if (['spots', 'dots', 'glowdots'].includes(L.pat)) for (let i = 0; i < 9; i++) pat += `<circle cx="${mx - 10 + ((i * 17) % 40)}" cy="${y - h * 0.6 + ((i * 7) % Math.max(4, h))}" r="${L.pat === 'spots' ? 3 : 1.8}" fill="${L.pat2}"/>`;
        if (L.pat === 'scars') pat += `<path d="M${mx} ${y - 8}l8 12m2-14 8 12" stroke="${L.pat2}" stroke-width="2.5"/>`;
        b += `<clipPath id="${id}"><path d="${body}"/></clipPath><g clip-path="url(#${id})">${pat}</g><path d="${body}" fill="none" ${o}/>`;
        b += L.spines ? `<path d="M${mx} ${y + 2}l22-14M${mx} ${y + 4}l26-2M${mx} ${y + 6}l22 12M${mx} ${y + 6}l12 20" stroke="${L.fin}" stroke-width="4" stroke-linecap="round"/>` : `<path d="M${mx - 2} ${y + 3}q12 0 14 9-10 2-14-9z" fill="${L.fin}" stroke="#10262e" stroke-width="2"/>`;
        if (L.teeth) b += `<path d="M${x0 + 1} ${y + 5}l${L.teeth > 1 ? 20 : 13} 2-3 4-3-3-3 4-3-4-3 3z" fill="#fff" stroke="#10262e" stroke-width="1.5"/>`;
        if (L.hammer) b += `<rect x="${x0 - 2}" y="${y - 16}" width="9" height="32" rx="4.5" fill="${L.side}" ${o}/>`;
        b += eye(x0 + (L.hammer ? 3 : kind >= 5 ? 13 : 12), L.hammer ? y - 11 : y - (kind >= 5 ? 8 : h * 0.25), kind >= 5 ? 5.5 : 4.2);
      }
    }
  }
  if (L.crown && !hidden && !L.boss) b += `<path d="M36 12l-2-10 7 5 5-7 5 7 7-5-2 10z" fill="#ffc531" stroke="#10262e" stroke-width="2" stroke-linejoin="round"/>`;
  return S(b, L.crown && !hidden ? '0 -2 96 66' : vb);
}
