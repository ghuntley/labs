// Ability and item icons, painted once on a canvas.
import { rng } from './util.js';

const S = 96, cache = new Map();
const PAL = { rage: ['#ffb060', '#c8401a', '#2a0804'], blood: ['#ff8070', '#a01020', '#200306'], gold: ['#fff0a0', '#d09a20', '#2a1a04'], venom: ['#d0ff90', '#40a020', '#081a04'],
  storm: ['#e0f4ff', '#3a78e0', '#060c2a'], heal: ['#d0ffe0', '#20a070', '#04201a'], shadow: ['#e0c0ff', '#7030b0', '#10061e'], frost: ['#f0ffff', '#50b0e0', '#081828'],
  fire: ['#fff0a0', '#f06010', '#2a0802'], steel: ['#f4f4f0', '#8090a0', '#14181e'], earth: ['#f0d0a0', '#906030', '#1e1208'], spirit: ['#e0ffff', '#30a0c0', '#061a28'] };

// Each glyph draws in a 0..100 box with the light colour as fill.
const G = {
  axe(g) { g.rotate(0.6); rect(g, -4, -40, 8, 84); path(g, [[2, -34], [34, -44], [40, -14], [30, 12], [2, 0]]); path(g, [[-2, -30], [-20, -18], [-2, -8]]); },
  sword(g, r = 0.78) { g.rotate(r); path(g, [[0, -46], [7, -34], [6, 18], [-6, 18], [-7, -34]]); rect(g, -18, 18, 36, 7); rect(g, -4, 25, 8, 16); circ(g, 0, 43, 6); },
  dagger(g, r = 0.78) { g.save(); g.rotate(r); path(g, [[0, -40], [9, -10], [6, 12], [-6, 12], [-8, -14]]); rect(g, -14, 12, 28, 6); rect(g, -4, 18, 8, 16); g.restore(); },
  twin(g) { G.dagger(g, 0.7); G.dagger(g, -0.7); },
  x(g) { slash(g, -36, -36, 36, 36, 9); slash(g, 36, -36, -36, 36, 9); },
  slashes(g) { for (let i = -1; i <= 1; i++) slash(g, -30 + i * 16, -36 + i * 4, 26 + i * 14, 34 + i * 4, 7); },
  arc(g) { crescent(g, 0, 14, 42, 3.5, 5.9, 16); crescent(g, 0, 22, 26, 3.7, 5.7, 7); },
  skull(g, s = 1) { g.save(); g.scale(s, s); g.beginPath(); g.arc(0, -8, 28, Math.PI * 0.8, Math.PI * 2.2); g.lineTo(14, 30); g.lineTo(-14, 30); g.closePath(); g.fill(); cut(g, () => { circ(g, -11, -4, 8); circ(g, 11, -4, 8); path(g, [[0, 6], [5, 15], [-5, 15]]); for (const x of [-7, 0, 7]) rect(g, x - 1.5, 20, 3, 12); }); g.restore(); },
  rush(g) { for (let i = -1; i <= 1; i++) slash(g, -46, i * 18, -6, i * 14, 5); g.translate(12, 0); G.skull(g, 0.85); },
  roar(g) { for (let i = 0; i < 3; i++) { g.lineWidth = 7 - i; g.beginPath(); g.arc(-30, 0, 26 + i * 18, -0.8, 0.8); g.stroke(); } path(g, [[-44, -16], [-22, -8], [-30, 0], [-22, 8], [-44, 16]]); },
  whirl(g) { for (let i = 0; i < 3; i++) { g.rotate(Math.PI * 2 / 3); crescent(g, 0, 0, 36, 0, 2.2, 14); } circ(g, 0, 0, 7); },
  avatar(g) { burst(g, 12, 46, 26); cut(g, () => circ(g, 0, 0, 27)); G.skull(g, 0.75); },
  shield(g) { g.beginPath(); g.moveTo(0, -40); g.quadraticCurveTo(20, -30, 34, -30); g.quadraticCurveTo(34, 20, 0, 42); g.quadraticCurveTo(-34, 20, -34, -30); g.quadraticCurveTo(-20, -30, 0, -40); g.fill(); cut(g, () => { rect(g, -3, -26, 6, 52); rect(g, -20, -10, 40, 6); }); },
  step(g) { g.globalAlpha = 0.4; g.save(); g.translate(-18, 6); G.dagger(g, 0.78); g.restore(); g.globalAlpha = 1; g.translate(12, -4); G.dagger(g, 0.78); },
  stab(g) { burst(g, 8, 30, 10, 14, 14); g.translate(-8, -8); G.dagger(g, 2.36); },
  fan(g) { g.translate(0, 26); for (let i = -2; i <= 2; i++) { g.save(); g.rotate(i * 0.5); g.translate(0, -34); g.scale(0.7, 0.7); G.dagger(g, 0); g.restore(); } },
  smoke(g) { for (const [x, y, r] of [[-18, 10, 18], [4, 0, 24], [22, 12, 16], [-4, 18, 18], [8, -16, 14]]) circ(g, x, y, r); cut(g, () => { path(g, [[-16, 2], [-4, 8], [-14, 10]]); path(g, [[18, 2], [6, 8], [16, 10]]); }); },
  drop(g) { g.beginPath(); g.moveTo(0, -42); g.bezierCurveTo(14, -16, 28, 0, 28, 14); g.arc(0, 14, 28, 0, Math.PI); g.bezierCurveTo(-28, 0, -14, -16, 0, -42); g.fill(); },
  frenzy(g) { G.slashes(g); },
  arrow(g, r = 0.78, s = 1) { g.save(); g.rotate(r); g.scale(s, s); rect(g, -2.5, -26, 5, 64); path(g, [[0, -46], [12, -22], [-12, -22]]); path(g, [[0, 22], [11, 32], [11, 46], [0, 38], [-11, 46], [-11, 32]]); g.restore(); },
  arrows(g) { g.translate(-14, 16); for (let i = -1; i <= 1; i++) { g.save(); g.rotate(0.78 + i * 0.45); g.translate(0, -18); G.arrow(g, 0, 0.8); g.restore(); } },
  pierce(g) { g.lineWidth = 6; g.beginPath(); g.arc(6, -6, 24, 0, 7); g.stroke(); G.arrow(g, 0.78, 1.1); },
  leap(g) { g.lineWidth = 9; g.beginPath(); g.arc(0, 20, 30, Math.PI * 1.05, Math.PI * 1.95); g.stroke(); path(g, [[-44, 6], [-14, 10], [-32, 32]]); G.flake(g, 14, 26, 14); },
  flake(g, x = 0, y = 0, r = 36) { g.save(); g.translate(x, y); g.lineWidth = r / 6; for (let i = 0; i < 6; i++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -r); g.moveTo(0, -r * 0.6); g.lineTo(r * 0.25, -r * 0.85); g.moveTo(0, -r * 0.6); g.lineTo(-r * 0.25, -r * 0.85); g.stroke(); } g.restore(); },
  sting(g) { G.arrow(g, 0.78, 1); g.translate(20, 20); g.scale(0.45, 0.45); G.drop(g); },
  rain(g) { for (const [x, y] of [[-22, -14], [4, -4], [26, -18], [-8, 20], [20, 22]]) { g.save(); g.translate(x, y); G.arrow(g, 2.7, 0.5); g.restore(); } },
  bolt(g, s = 1) { g.save(); g.scale(s, s); path(g, [[10, -46], [-22, 6], [-2, 6], [-12, 46], [24, -10], [4, -10]]); g.restore(); },
  chain(g) { g.lineWidth = 6; g.beginPath(); g.moveTo(-34, 30); g.lineTo(-14, 4); g.lineTo(-22, -2); g.lineTo(4, -14); g.lineTo(0, -4); g.lineTo(30, -30); g.moveTo(2, -8); g.lineTo(18, 14); g.lineTo(12, 16); g.lineTo(30, 34); g.stroke(); for (const [x, y] of [[-34, 30], [30, -30], [30, 34]]) circ(g, x, y, 9); },
  cross(g) { path(g, [[-11, -34], [11, -34], [11, -11], [34, -11], [34, 11], [11, 11], [11, 34], [-11, 34], [-11, 11], [-34, 11], [-34, -11], [-11, -11]]); },
  mend(g) { g.lineWidth = 6; for (let i = 0; i < 2; i++) { g.beginPath(); for (let x = -40; x <= 40; x += 4) g.lineTo(x, 22 + i * 13 + Math.sin(x / 8) * 5); g.stroke(); } g.translate(0, -14); g.scale(0.7, 0.7); G.cross(g); },
  totem(g) { rect(g, -13, -34, 26, 76); path(g, [[-13, -26], [-44, -36], [-36, -14], [-13, -8]]); path(g, [[13, -26], [44, -36], [36, -14], [13, -8]]); cut(g, () => { rect(g, -9, -18, 7, 6); rect(g, 2, -18, 7, 6); rect(g, -8, 0, 16, 5); rect(g, -9, 16, 7, 6); rect(g, 2, 16, 7, 6); rect(g, -14, 8, 28, 3); }); },
  wolf(g) { path(g, [[-30, -42], [-12, -20], [12, -20], [30, -42], [34, -4], [40, 10], [22, 16], [10, 40], [-10, 40], [-22, 16], [-40, 10], [-34, -4]]); cut(g, () => { path(g, [[-22, -4], [-6, 4], [-18, 8]]); path(g, [[22, -4], [6, 4], [18, 8]]); circ(g, 0, 28, 6); }); },
  spirit(g) { burst(g, 16, 46, 30); cut(g, () => circ(g, 0, 0, 28)); g.beginPath(); g.arc(0, -8, 13, 0, 7); g.fill(); g.beginPath(); g.arc(0, 26, 24, Math.PI * 1.15, Math.PI * 1.85); g.lineTo(0, 26); g.fill(); },
  links(g) { g.rotate(-0.78); g.lineWidth = 8; for (const y of [-24, 24]) { g.beginPath(); g.ellipse(0, y, 12, 18, 0, 0, 7); g.stroke(); } rect(g, -4, -14, 8, 28); },
  roll(g) { g.lineWidth = 11; g.beginPath(); g.arc(0, 0, 28, 0.3, 5.2); g.stroke(); path(g, [[34, -30], [30, -2], [6, -20]]); },
  potion(g) { rect(g, -9, -40, 18, 10); rect(g, -7, -30, 14, 14); circ(g, 0, 12, 28); cut(g, () => { g.beginPath(); g.arc(0, 12, 21, Math.PI * 1.05, Math.PI * 1.95); g.fill(); }); },
  scroll(g) { rect(g, -24, -30, 48, 60); circ(g, -24, -30, 9); circ(g, 24, 30, 9); rect(g, -30, -38, 60, 14); rect(g, -30, 24, 60, 14); cut(g, () => { for (let i = 0; i < 4; i++) rect(g, -15, -15 + i * 9, i === 3 ? 18 : 30, 4); }); },
  crown(g) { path(g, [[-36, 26], [-42, -22], [-18, -2], [0, -34], [18, -2], [42, -22], [36, 26]]); rect(g, -36, 30, 72, 8); },
  web(g) { g.lineWidth = 3.5; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 44, Math.sin(a) * 44); g.stroke(); } for (const r of [14, 26, 38]) { g.beginPath(); for (let i = 0; i <= 8; i++) { const a = i * Math.PI / 4; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.stroke(); } },
  sun(g) { burst(g, 12, 46, 24); cut(g, () => circ(g, 0, 0, 22)); circ(g, 0, 0, 17); },
  flame(g) { g.beginPath(); g.moveTo(4, -46); g.bezierCurveTo(10, -20, 34, -10, 30, 16); g.bezierCurveTo(26, 46, -26, 46, -30, 16); g.bezierCurveTo(-32, 0, -20, -8, -18, -24); g.bezierCurveTo(-10, -14, -8, -10, -6, -8); g.bezierCurveTo(-6, -24, -4, -34, 4, -46); g.fill(); cut(g, () => { g.beginPath(); g.ellipse(0, 20, 10, 14, 0, 0, 7); g.fill(); }); },
  heart(g) { g.beginPath(); g.moveTo(0, 38); g.bezierCurveTo(-60, -4, -30, -50, 0, -20); g.bezierCurveTo(30, -50, 60, -4, 0, 38); g.fill(); },
  eye(g) { g.beginPath(); g.moveTo(-44, 0); g.quadraticCurveTo(0, -44, 44, 0); g.quadraticCurveTo(0, 44, -44, 0); g.fill(); cut(g, () => circ(g, 0, 0, 16)); circ(g, 0, 0, 7); },
  coin(g) { circ(g, 0, 0, 34); cut(g, () => { g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 25, 0, 7); g.stroke(); rect(g, -5, -14, 10, 28); }); },
  boot(g) { path(g, [[-14, -40], [14, -40], [14, 6], [40, 18], [40, 34], [-18, 34]]); for (let i = 0; i < 3; i++) slash(g, -46, -24 + i * 18, -22, -24 + i * 18, 4); },
  glass(g) { rect(g, -26, -42, 52, 8); rect(g, -26, 34, 52, 8); path(g, [[-20, -34], [20, -34], [3, 0], [20, 34], [-20, 34], [-3, 0]]); },
  drum(g) { g.beginPath(); g.ellipse(0, -8, 34, 13, 0, 0, 7); g.fill(); rect(g, -34, -8, 68, 34); g.beginPath(); g.ellipse(0, 26, 34, 12, 0, 0, 7); g.fill(); cut(g, () => { g.lineWidth = 4; g.beginPath(); for (let i = 0; i <= 8; i++) g.lineTo(-32 + i * 8, i % 2 ? 26 : 8); g.stroke(); }); slash(g, -30, -44, -6, -14, 5); slash(g, 30, -44, 6, -14, 5); },
  tusk(g) { g.beginPath(); g.moveTo(-30, 30); g.quadraticCurveTo(20, 40, 30, -42); g.quadraticCurveTo(6, 6, -34, 6); g.closePath(); g.fill(); },
  feather(g) { g.rotate(0.6); g.beginPath(); g.moveTo(0, -46); g.quadraticCurveTo(30, -10, 4, 28); g.lineTo(2, 46); g.lineTo(-2, 46); g.lineTo(-4, 28); g.quadraticCurveTo(-30, -10, 0, -46); g.fill(); cut(g, () => rect(g, -1.5, -30, 3, 60)); },
  fist(g) { for (let i = 0; i < 4; i++) { g.beginPath(); rrect(g, -30 + i * 15, -30 + (i % 3 ? -4 : 2), 14, 34, 6); g.fill(); } g.beginPath(); rrect(g, -30, -4, 58, 40, 10); g.fill(); cut(g, () => rect(g, -30, 8, 40, 4)); },
  hammer(g) { g.rotate(0.6); rect(g, -4, -20, 8, 64); rect(g, -28, -40, 56, 28); },
  armor(g) { path(g, [[-14, -38], [-40, -26], [-34, -2], [-24, -4], [-22, 38], [22, 38], [24, -4], [34, -2], [40, -26], [14, -38], [0, -24]]); cut(g, () => { rect(g, -2, -16, 4, 50); rect(g, -22, 14, 44, 4); }); },
  gem(g) { path(g, [[-20, -30], [20, -30], [38, -8], [0, 40], [-38, -8]]); cut(g, () => { g.lineWidth = 3; g.beginPath(); g.moveTo(-38, -8); g.lineTo(38, -8); g.moveTo(-12, -8); g.lineTo(0, 40); g.lineTo(12, -8); g.lineTo(0, -30); g.closePath(); g.stroke(); }); },
  star(g) { burst(g, 5, 44, 18); },
  bow(g) { g.rotate(0.78); g.lineWidth = 8; g.beginPath(); g.arc(-30, 0, 50, -1.1, 1.1); g.stroke(); g.lineWidth = 2.5; g.beginPath(); g.moveTo(-7, -44); g.lineTo(-7, 44); g.stroke(); G.arrow(g, Math.PI / 2, 0.9); },
  staff(g) { g.rotate(0.5); rect(g, -4, -16, 8, 62); g.lineWidth = 6; g.beginPath(); g.arc(0, -28, 15, 0, 7); g.stroke(); circ(g, 0, -28, 8); },
  target(g) { g.lineWidth = 7; for (const r of [34, 18]) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); } circ(g, 0, 0, 6); },
  thorns(g) { burst(g, 10, 44, 26); cut(g, () => circ(g, 0, 0, 18)); },
  belt(g) { rect(g, -44, -12, 88, 24); rect(g, -18, -20, 36, 40); cut(g, () => rect(g, -9, -10, 18, 20)); },
  spider(g) { circ(g, 0, 8, 18); circ(g, 0, -14, 11); g.lineWidth = 5; for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(s * 8, -6 + i * 6); g.lineTo(s * 30, -26 + i * 14); g.lineTo(s * 42, -8 + i * 16); g.stroke(); } },
  helm(g) { g.beginPath(); g.arc(0, 0, 32, Math.PI, 0); g.lineTo(28, 36); g.lineTo(-28, 36); g.closePath(); g.fill(); rect(g, -5, -46, 10, 20); cut(g, () => { rect(g, -22, -2, 44, 7); rect(g, -3, -2, 6, 40); }); },
  rock(g) { path(g, [[-30, -30], [10, -42], [38, -14], [34, 26], [0, 42], [-36, 22], [-42, -6]]); cut(g, () => { g.lineWidth = 4; g.beginPath(); g.moveTo(-10, -34); g.lineTo(0, -10); g.lineTo(-14, 6); g.lineTo(6, 20); g.lineTo(2, 40); g.moveTo(0, -10); g.lineTo(24, -4); g.stroke(); }); },
};
function rect(g, x, y, w, h) { g.fillRect(x, y, w, h); }
function circ(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
function rrect(g, x, y, w, h, r) { g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function path(g, p) { g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); }
function cut(g, f) { g.save(); g.globalCompositeOperation = 'destination-out'; g.shadowBlur = 0; f(); g.restore(); }
function slash(g, x0, y0, x1, y1, w) { const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy), nx = -dy / l * w * 1.6, ny = dx / l * w * 1.6; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mx + nx, my + ny, x1, y1); g.quadraticCurveTo(mx - nx * 0.4, my - ny * 0.4, x0, y0); g.fill(); }
function crescent(g, x, y, r, a0, a1, w) { g.beginPath(); for (let i = 0; i <= 20; i++) { const a = a0 + (a1 - a0) * i / 20; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } for (let i = 20; i >= 0; i--) { const a = a0 + (a1 - a0) * i / 20, k = r - w * Math.sin(i / 20 * Math.PI); g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); } g.fill(); }
function burst(g, n, R, r, x = 0, y = 0) { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i / n * Math.PI - Math.PI / 2, k = i % 2 ? r : R; g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); } g.closePath(); g.fill(); }

const MAP = {
  hew: ['axe', 'rage'], rush: ['rush', 'rage'], cleave: ['arc', 'fire'], bellow: ['roar', 'earth'], whirl: ['whirl', 'steel'], avatar: ['avatar', 'blood'],
  cut: ['twin', 'gold'], step: ['step', 'shadow'], evisc: ['stab', 'blood'], fan: ['fan', 'venom'], veil: ['smoke', 'shadow'], frenzy: ['frenzy', 'blood'],
  quick: ['arrow', 'earth'], pierce: ['pierce', 'gold'], volley: ['arrows', 'venom'], leap: ['leap', 'frost'], sting: ['sting', 'venom'], rain: ['rain', 'fire'],
  bolt: ['bolt', 'storm'], mend: ['mend', 'heal'], chain: ['chain', 'storm'], totem: ['totem', 'spirit'], wolves: ['wolf', 'spirit'], ancestors: ['spirit', 'spirit'],
  lash: ['links', 'steel'], roll: ['roll', 'earth'], potion: ['potion', 'blood'], scroll: ['scroll', 'gold'],
  roar: ['crown', 'gold'], ironskin: ['shield', 'steel'], thunder: ['bolt', 'storm'], rebirth: ['feather', 'gold'], web: ['web', 'steel'], holy: ['sun', 'gold'],
  whetstone: ['sword', 'blood'], drum: ['drum', 'earth'], tuskcharm: ['tusk', 'earth'], fangnecklace: ['drop', 'blood'], hourglass: ['glass', 'gold'], stormglass: ['gem', 'storm'],
  emberheart: ['flame', 'fire'], executioner: ['skull', 'blood'], phoenix: ['feather', 'fire'], idol: ['crown', 'gold'], thornmail: ['thorns', 'steel'], giantsbelt: ['belt', 'earth'],
  might: ['fist', 'rage'], vigor: ['heart', 'blood'], keen: ['eye', 'gold'], swift: ['twin', 'venom'], hide: ['shield', 'earth'], purse: ['coin', 'gold'], thirst: ['drop', 'blood'],
  flow: ['gem', 'storm'], tempo: ['glass', 'spirit'], fleet: ['boot', 'venom'], scavenger: ['tusk', 'venom'], brutality: ['x', 'blood'], champion: ['crown', 'gold'], giantslayer: ['hammer', 'fire'], wildheart: ['wolf', 'fire'],
  weapon: ['hammer', 'fire'], armor: ['armor', 'steel'], draught: ['potion', 'heal'],
  c_axe: ['axe', 'rage'], c_fang: ['twin', 'gold'], c_bow: ['bow', 'venom'], c_staff: ['staff', 'storm'],
  f_wolf: ['wolf', 'earth'], f_spider: ['spider', 'shadow'], f_human: ['helm', 'storm'], f_ogre: ['fist', 'earth'], f_colossus: ['rock', 'fire'], f_boss: ['skull', 'blood'],
  target: ['target', 'blood'], talent: ['star', 'gold'],
};

export const hasIcon = id => !!MAP[id];
const layers = {};
const layer = () => { const c = document.createElement('canvas'); c.width = c.height = S; return [c, c.getContext('2d', { willReadFrequently: true })]; };
export function icon(id) {
  let url = cache.get(id);
  if (url) return url;
  const [glyph, pal] = MAP[id] || ['star', 'steel'], [hi, mid, lo] = PAL[pal];
  let seed = 7; for (const ch of id) seed = seed * 31 + ch.charCodeAt(0) >>> 0;
  const R = rng(seed);
  const [c, g] = (layers.bg ||= layer());
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.shadowBlur = 0; g.shadowColor = 'transparent';
  let gr = g.createRadialGradient(S * 0.45, S * 0.4, 2, S / 2, S / 2, S * 0.72); gr.addColorStop(0, mid); gr.addColorStop(0.55, lo); gr.addColorStop(1, '#000');
  g.fillStyle = lo; g.fillRect(0, 0, S, S); g.globalAlpha = 0.85; g.fillStyle = gr; g.fillRect(0, 0, S, S);
  // brushwork
  g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
  for (let i = 0; i < 26; i++) { g.strokeStyle = i % 3 ? mid : hi; g.globalAlpha = 0.05 + R() * 0.12; g.lineWidth = 1 + R() * 7; const a = R() * 6.3, r = 10 + R() * 40; g.beginPath(); g.arc(S / 2 + R.range(-8, 8), S / 2 + R.range(-8, 8), r, a, a + 0.5 + R() * 1.5); g.stroke(); }
  for (let i = 0; i < 14; i++) { g.fillStyle = hi; g.globalAlpha = 0.2 + R() * 0.5; circ(g, R() * S, R() * S, 0.5 + R() * 1.3); }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  // glyph on its own layer so cut-outs show the ground
  const [l, q] = (layers.fg ||= layer());
  q.setTransform(1, 0, 0, 1, 0, 0); q.globalAlpha = 1; q.globalCompositeOperation = 'source-over'; q.clearRect(0, 0, S, S);
  q.translate(S / 2, S / 2); q.scale(0.78, 0.78); q.lineCap = 'round'; q.lineJoin = 'round';
  gr = q.createLinearGradient(-30, -45, 30, 45); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.45, hi); gr.addColorStop(1, mid);
  q.fillStyle = q.strokeStyle = gr;
  G[glyph](q);
  g.shadowColor = 'rgba(0,0,0,0.9)'; g.shadowBlur = 6; g.shadowOffsetY = 3; g.drawImage(l, 0, 0);
  g.shadowOffsetY = 0; g.shadowColor = mid; g.shadowBlur = 14; g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.5; g.drawImage(l, 0, 0);
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.shadowBlur = 0;
  gr = g.createRadialGradient(S / 2, S / 2, S * 0.3, S / 2, S / 2, S * 0.75); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.7)'); g.fillStyle = gr; g.fillRect(0, 0, S, S);
  url = c.toDataURL('image/jpeg', 0.9); cache.set(id, url);
  return url;
}
export const iconImg = (id, cls = '') => `<img class="ic ${cls}" src="${icon(id)}" alt="" draggable="false">`;
