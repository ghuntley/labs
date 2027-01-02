// Franchise signage and foliage cards, painted into shared atlases at load.
import * as THREE from './three.js';
import { rng } from '../../core/util.js';
import { lit, patch } from './mats.js';

// id: [text, sub, bg, fg, accent, style]
export const SIGNS = {
  cosa: ['COSANOSTRA', 'PIZZA · 30 MIN OR FREE', '#0d0d0d', '#ffffff', '#d81e1e', 'band'],
  bnf: ["BUY 'N' FLY", 'OPEN 24 HOURS', '#f4f4f0', '#d01818', '#1848b8', 'band'],
  pearly: ['PEARLY GATES', "REVEREND WAYNE'S", '#f8f4e8', '#b8860b', '#e8c040', 'arch'],
  hk: ['MR. LEE’S', 'GREATER HONG KONG', '#0c6a3a', '#ffffff', '#f0d040', 'band'],
  clink: ['THE CLINK', 'BUDGET INCARCERATION', '#1a1a1a', '#ff8a20', '#ff8a20', 'neon'],
  hoosegow: ['THE HOOSEGOW', 'WE WELCOME BUSLOADS', '#6a3a18', '#ffe0a0', '#e09030', 'band'],
  metacops: ['METACOPS', '1-800-THE COPS', '#101828', '#ffffff', '#3070ff', 'band'],
  enforcers: ['THE ENFORCERS', 'ORDER ENFORCED', '#0c1a10', '#60ff70', '#60ff70', 'neon'],
  sicilia: ['NOVA SICILIA', 'A FRANCHISE NATION', '#8a2a14', '#fff0d8', '#e8b060', 'band'],
  narco: ['NARCOLOMBIA', 'FRANCHULATE', '#e8c010', '#10308a', '#c01818', 'band'],
  metazania: ['METAZANIA', 'NOW HIRING', '#2a0c4a', '#ff60e0', '#ff60e0', 'neon'],
  snooze: ["SNOOZE 'N' CRUISE", 'WE HAVE PULL-THRUS', '#18407a', '#ffffff', '#ff9020', 'band'],
  ustor: ['U-STOR-IT', 'SELF STORAGE', '#e86a10', '#ffffff', '#ffffff', 'band'],
  radiks: ['RADIKS', 'RADIKAL KOURIER SYSTEMS', '#1f50c0', '#ff8a20', '#ff8a20', 'band'],
  enzo: ['UNCLE ENZO', "YOU'VE GOT A FRIEND IN THE FAMILY", '#141414', '#f0e6d0', '#c8a040', 'bill'],
  watch: ['MAFIA WATCH', 'RELAX. UNCLE ENZO FORGIVES', '#f0ece0', '#141414', '#a01818', 'bill'],
  cic: ['CIC', 'CENTRAL INTELLIGENCE CORP', '#0a1420', '#80d0ff', '#80d0ff', 'neon'],
  ng: ['NG SECURITY', 'INDUSTRIES', '#101418', '#ff4030', '#ff4030', 'neon'],
  rife: ['RIFE CABLE', 'A MONOPOLIST’S WORK IS NEVER DONE', '#f0f0f0', '#102a6a', '#d02020', 'bill'],
  mercy: ['MERCY', 'HOSPITAL', '#ffffff', '#c01818', '#c01818', 'cross'],
  chop: ['CHOP SHOP', 'ANY VEHICLE INTO CASH', '#181818', '#ffe020', '#ffe020', 'neon'],
  rest: ['REST STOP', 'LAVATORY GRANDE ROYALE', '#2a1a40', '#f0d080', '#f0d080', 'band'],
  caymans: ['CAYMANS PLUS', 'OFFSHORE ON-RAMP', '#00a0a0', '#ffffff', '#ffe060', 'band'],
  mews: ['THE MEWS', 'AT WINDSOR HEIGHTS', '#e8e0d0', '#3a3028', '#8a7050', 'bill'],
  columns: ['WHITE COLUMNS', 'MEMBERS ONLY', '#f4f4f4', '#1a2a4a', '#1a2a4a', 'bill'],
  greens: ['BLOOMING GREENS', 'A FAIRLANES COMMUNITY', '#2a5a2a', '#f0f0e0', '#f0f0e0', 'bill'],
  tap: ["KELLEY'S TAP", 'COLD BEER', '#100808', '#ff3030', '#30a0ff', 'neon'],
  towne: ['TOWNE HALL', 'LIVE! LOUD!', '#200830', '#ff40c0', '#40e0ff', 'neon'],
  meltdown: ['VITALY CHERNOBYL', 'AND THE MELTDOWNS', '#0a0a0a', '#c8ff20', '#ff4010', 'neon'],
  sushi: ['SUSHI K', 'BUY THE STOCK', '#ffffff', '#e01818', '#ff7a10', 'sun'],
  fed: ['UNITED STATES', 'OF AMERICA', '#1a2a50', '#ffffff', '#b01818', 'band'],
  nooutlet: ['NO OUTLET', '', '#f0c010', '#111111', '#111111', 'road'],
  csv: ['CSV-5', 'FAIRLANES · THROUGHPUT', '#0a6a3a', '#ffffff', '#ffffff', 'road'],
  i5: ['I-5 NORTH', 'SACRAMENTO · PORTLAND', '#0a6a3a', '#ffffff', '#ffffff', 'road'],
  i405: ['405', 'LAX · FEDLAND', '#0a6a3a', '#ffffff', '#ffffff', 'road'],
  alcan: ['ALCAN', 'PRINCE GEORGE 1200', '#0a6a3a', '#ffffff', '#ffffff', 'road'],
  lax: ['LAX', 'DEPARTURES', '#101820', '#ffffff', '#40a0ff', 'road'],
  fuel: ['FUEL', '', '#c01818', '#ffffff', '#ffffff', 'road'],
  ukod: ['THE UKOD SEZ', 'TRY SOME COUNTDOWN TODAY', '#301010', '#ffd040', '#ff4020', 'neon'],
  brew: ['MICROBREWERY', 'HOPS GROWN ON SITE', '#3a2410', '#f0c060', '#f0c060', 'band'],
  noodles: ['金龍 NOODLE', 'OPEN LATE', '#300808', '#ffd040', '#ff3020', 'neon'],
  jade: ['JADE PALACE', 'DIM SUM', '#082018', '#40ffa0', '#ff4060', 'neon'],
  lucky: ['LUCKY 88', 'KARAOKE', '#10082a', '#ff50c0', '#50c0ff', 'neon'],
  motel: ['MOTEL', 'VACANCY', '#0a1020', '#40c0ff', '#ff4040', 'neon'],
  liquor: ['LIQUOR', 'CHECKS CASHED', '#f0e8d0', '#c01010', '#101010', 'band'],
  donut: ['DONUT HOLE', 'COFFEE · 24 HRS', '#ff70a0', '#ffffff', '#ffe040', 'band'],
  burger: ['BIG BUN', 'DRIVE THRU', '#d02010', '#ffe020', '#ffe020', 'band'],
  // Metaverse
  m1: ['HYPERCARD', 'STORE ANYTHING', '#050010', '#00f0ff', '#ff00c0', 'neon'],
  m2: ['AVATAR MART', 'BRANDY · CLINT · $9.99', '#100018', '#ff40ff', '#40ff80', 'neon'],
  m3: ['KONGBUCKS', 'EXCHANGE 24/7', '#001008', '#40ff90', '#ffe040', 'neon'],
  m4: ['BLACK SUN', 'SYSTEMS', '#000000', '#ffffff', '#ff3020', 'sun'],
  m5: ['PORT ZERO', 'MONORAIL', '#000818', '#80c0ff', '#ffffff', 'neon'],
  m6: ['NEO TOKYO', '電脳都市', '#180000', '#ff3030', '#ffffff', 'neon'],
  m7: ['DA5ID LIVE', 'BENEFIT CONCERT', '#080020', '#ffe040', '#a040ff', 'neon'],
  m8: ['CODEWORKS', 'NOW RECRUITING', '#001018', '#40a0ff', '#ff8000', 'neon'],
  m9: ['SNOW?', 'ASK ME', '#000000', '#ffffff', '#ffffff', 'static'],
  m10: ['METAMALL', 'INFINITE AISLES', '#180800', '#ff9020', '#ff2080', 'neon'],
  ad: ['HIRO PROTAGONIST', 'SECURITY ASSOCIATES · HOW’S YOUR SECURITY?', '#000000', '#ffffff', '#40ff80', 'term'],
};
export const STRIP = ['cosa', 'bnf', 'pearly', 'hk', 'clink', 'hoosegow', 'metacops', 'snooze', 'ustor', 'radiks', 'caymans', 'rest', 'chop', 'motel', 'liquor', 'donut', 'burger', 'metazania'];
export const META = ['m1', 'm2', 'm3', 'm5', 'm6', 'm7', 'm8', 'm10', 'm4', 'cic', 'ng', 'sushi'];

const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const FONT = '"SC Display", "Arial Narrow", Impact, sans-serif', COND = '"SC Cond", "Arial Narrow", Arial, sans-serif';

function fit(x, t, w, size, font, style = 'italic 800') {
  x.font = `${style} ${size}px ${font}`; const m = x.measureText(t).width;
  if (m > w) { size *= w / m; x.font = `${style} ${size}px ${font}`; } return size;
}

let atlas = null;
export function signAtlas() {
  if (atlas) return atlas;
  const ids = Object.keys(SIGNS), cols = 4, cw = 512, ch = 192, rows = Math.ceil(ids.length / cols);
  const c = cv(cols * cw, rows * ch), x = c.getContext('2d'), uv = {}; const R = rng(5);
  ids.forEach((id, i) => {
    const [t, sub, bg, fg, ac, st] = SIGNS[id], X = (i % cols) * cw, Y = Math.floor(i / cols) * ch;
    x.save(); x.translate(X, Y); x.beginPath(); x.rect(0, 0, cw, ch); x.clip();
    x.fillStyle = bg; x.fillRect(0, 0, cw, ch); x.textAlign = 'center'; x.textBaseline = 'middle';
    let tx = cw / 2, tw = cw - 50;
    if (st === 'band') { x.fillStyle = ac; x.fillRect(0, 0, cw, 16); x.fillRect(0, ch - 16, cw, 16); x.fillRect(0, 128, cw, 4); }
    if (st === 'road') { x.strokeStyle = fg; x.lineWidth = 6; x.beginPath(); rr(x, 10, 10, cw - 20, ch - 20, 16); x.stroke(); }
    if (st === 'bill') { x.strokeStyle = ac; x.lineWidth = 5; x.strokeRect(12, 12, cw - 24, ch - 24); x.lineWidth = 1.5; x.strokeRect(20, 20, cw - 40, ch - 40); }
    if (st === 'arch') { x.strokeStyle = ac; x.lineWidth = 10; for (let k = 0; k < 3; k++) { x.beginPath(); x.arc(cw / 2, ch + 60, 240 - k * 22, Math.PI, 0); x.stroke(); } }
    if (st === 'cross') { x.fillStyle = ac; x.fillRect(40, 76, 80, 28); x.fillRect(66, 50, 28, 80); tx = 300; tw = 330; }
    if (st === 'sun') { x.fillStyle = ac; x.globalAlpha = 0.5; x.beginPath(); x.arc(cw / 2, ch / 2, 80, 0, 7); x.fill(); for (let k = 0; k < 16; k++) { x.save(); x.translate(cw / 2, ch / 2); x.rotate(k / 16 * 6.283); x.fillRect(90, -6, 200, 12); x.restore(); } x.globalAlpha = 1; }
    if (st === 'static') for (let k = 0; k < 2500; k++) { x.fillStyle = `rgba(255,255,255,${R() * 0.5})`; x.fillRect(R() * cw, R() * ch, 4, 4); }
    if (st === 'neon') { x.strokeStyle = ac; x.lineWidth = 5; x.shadowColor = ac; x.shadowBlur = 14; x.beginPath(); rr(x, 12, 12, cw - 24, ch - 24, 22); x.stroke(); x.shadowColor = fg; x.shadowBlur = 18; }
    x.fillStyle = fg;
    const ty = sub ? 82 : ch / 2 + 4;
    fit(x, t, tw, 92, st === 'term' ? 'monospace' : FONT, st === 'term' ? '700' : st === 'bill' || st === 'road' ? '600' : 'italic 800');
    if (st === 'static' || st === 'sun') { x.lineWidth = 8; x.strokeStyle = bg; x.strokeText(t, tx, ty); }
    x.fillText(t, tx, ty); if (st === 'neon') x.fillText(t, tx, ty);
    if (sub) { x.shadowBlur = st === 'neon' ? 8 : 0; x.fillStyle = st === 'neon' || st === 'term' ? ac : fg; fit(x, sub, tw - 20, 30, COND, '600'); x.fillText(sub, tx, 154); }
    x.restore();
    const e = 2 / c.width, f = 2 / c.height;
    uv[id] = [X / c.width + e, 1 - (Y + ch) / c.height + f, (X + cw) / c.width - e, 1 - Y / c.height - f];
  });
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  // Backlit panels behind a glossy face. The vertex colour carries brightness;
  // dimmer, daylight signs lean more on reflected light.
  const mat = lit({ map: tex, vertexColors: true }, { body: 0.45, rough: 0.4, key: 'sign', emit:
    'totalEmissiveRadiance = diffuseColor.rgb * mix(0.6, 1.0, smoothstep(0.9, 1.6, vColor.r)); diffuseColor.rgb = min(diffuseColor.rgb / max(vColor.r, 0.1), vec3(1.0)) * mix(0.5, 0.15, smoothstep(0.9, 1.6, vColor.r));' });
  // animated variant for the Metaverse
  const anim = lit({ map: tex, vertexColors: true }, { body: 0.15, rough: 0.25, key: 'signA', frag: [['#include <color_fragment>', `#include <color_fragment>
      float ph = dot(floor(vW / 20.0), vec3(1.3, 2.1, 0.7));
      diffuseColor.rgb *= 0.75 + 0.25 * sin(vW.y * 40.0) + 0.5 * smoothstep(0.9, 1.0, sin(vW.y * 0.3 - uTime * 3.0 + ph));
      diffuseColor.rgb *= 0.85 + 0.15 * sin(uTime * 2.0 + ph);`]] });
  mat.userData.shared = anim.userData.shared = true;
  return atlas = { tex, uv, mat, anim };
}
export const signColor = id => (['#ffffff', '#111111', '#101010', '#1a2a4a'].includes(SIGNS[id][4]) ? (SIGNS[id][5] === 'road' ? SIGNS[id][2] : SIGNS[id][3]) : SIGNS[id][4]);

// Place a sign on a kit. Faces +z before rotation.
export function sign(k, id, x, y, z, w, ry = 0, { gain = 1, anim = false, back = true, h = w * 0.375 } = {}) {
  const A = signAtlas(), key = anim ? 'signA' : 'sign'; k.custom[key] = anim ? A.anim : A.mat;
  const [u0, v0, u1, v1] = A.uv[id] || A.uv.bnf;
  k.push(x, y, z, ry);
  if (k.record) k.note(key, 0xffffff, 0, 0, 0, w, h, 0.12, '', null, k.marks);
  const c = new THREE.Color(gain, gain, gain);
  k.quad(key, c, [-w / 2, 0, 0.06], [w / 2, 0, 0.06], [w / 2, h, 0.06], [-w / 2, h, 0.06], [u0, v0, u1, v0, u1, v1, u0, v1]);
  if (back === 2) k.quad(key, c, [w / 2, 0, -0.06], [-w / 2, 0, -0.06], [-w / 2, h, -0.06], [w / 2, h, -0.06], [u0, v0, u1, v0, u1, v1, u0, v1]);
  if (back) k.box('satin', 0x18181a, 0, -0.05, 0, w + 0.1, h + 0.1, 0.1, { skip: 'f' + (back === 2 ? 'k' : '') });
  k.pop();
}

// ---------------------------------------------------------------- foliage atlas: 0 broadleaf, 1 conifer, 2 palm frond, 3 bush/grass
let leaves = null;
export function leafMat() {
  if (leaves) return leaves;
  const S = 256, c = cv(S * 2, S * 2), x = c.getContext('2d'), R = rng(11);
  const leaf = (px, py, l, w, a, col) => { x.save(); x.translate(px, py); x.rotate(a); x.fillStyle = col; x.beginPath(); x.ellipse(0, 0, l, w, 0, 0, 7); x.fill(); x.restore(); };
  const g = (l, h = 95) => `hsl(${h + R() * 25},${30 + R() * 25}%,${l}%)`;
  // broadleaf clump
  for (let i = 0; i < 420; i++) { const a = R() * 6.28, r = Math.sqrt(R()) * 105; const px = 128 + Math.cos(a) * r, py = 128 + Math.sin(a) * r; leaf(px, py, 9 + R() * 7, 5 + R() * 3, R() * 6, g(14 + (1 - py / 256) * 22 + R() * 10)); }
  // conifer bough
  x.save(); x.translate(S, 0);
  for (let i = 0; i < 26; i++) { const t = i / 26, y = 250 - t * 240, w = (1 - t) * 110 + 8; for (const s of [-1, 1]) for (let j = 0; j < 9; j++) leaf(128 + s * w * j / 9, y + j * 2.5, 12, 4, s * 0.4 + R() * 0.5, g(10 + R() * 14 + t * 6, 120)); }
  x.restore();
  // palm frond
  x.save(); x.translate(0, S); x.strokeStyle = '#5a6a30'; x.lineWidth = 5; x.beginPath(); x.moveTo(128, 256); x.lineTo(128, 0); x.stroke();
  for (let i = 0; i < 40; i++) { const t = i / 40, y = 250 - t * 240, l = Math.sin(t * 3.1) * 60 + 15; for (const s of [-1, 1]) leaf(128 + s * l * 0.8, y - 14, l, 4, -s * 0.5 + (s < 0 ? Math.PI : 0) * 0, g(22 + R() * 14, 80)); }
  x.restore();
  // scrub / grass tuft
  x.save(); x.translate(S, S);
  for (let i = 0; i < 160; i++) { const bx = 128 + (R() - 0.5) * 150, h = 80 + R() * 160, lean = (bx - 128) * 0.8 + (R() - 0.5) * 40; x.strokeStyle = g(18 + R() * 25, 60 + R() * 30); x.lineWidth = 3 + R() * 3; x.beginPath(); x.moveTo(bx, 256); x.quadraticCurveTo(bx + lean * 0.3, 256 - h * 0.6, bx + lean, 256 - h); x.stroke(); }
  x.restore();
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.45, side: THREE.DoubleSide, vertexColors: true, roughness: 0.8 });
  patch(m, 'leaf', { macro: 0.3, sss: 1, vmain: 'transformed.x += sin(uTime * 1.3 + position.x * 0.3 + position.z * 0.2) * 0.04 * max(position.y - 1.0, 0.0) * 0.3;', vpars: 'uniform float uTime;\n',
    frag: [['#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'],
      ['#include <emissivemap_fragment>', 'scSss = vec3(.2, .3, .1); scThru = .8;']] });
  m.userData.shared = true;
  return leaves = m;
}
export const LEAF_UV = i => { const u = (i % 2) * 0.5, v = i < 2 ? 0.5 : 0; return [u, v, u + 0.5, v, u + 0.5, v + 0.5, u, v + 0.5]; };
function rr(x, a, b, w, h, r) { if (x.roundRect) x.roundRect(a, b, w, h, r); else x.rect(a, b, w, h); }
