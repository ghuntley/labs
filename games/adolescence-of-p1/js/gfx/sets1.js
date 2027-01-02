// Interiors: computer rooms, offices, homes and the bunker.
import { N, S, E, W } from './kit.js';

// A warm, slightly faded 1970s film stock.
export const FILM = { bloom: 0.05, contrast: 1.06, sat: 0.95, vig: 0.45, grain: 0.04, lift: [0.012, 0.008, 0.004], gain: [1.04, 1.0, 0.94] };
// age: grime, edge wear, outdoors, dust. vol: haze lit by lamps, its reach, haze lit by the sun, downward bias.
export const roomLook = (o = {}) => ({ env: 'office', envI: 0.35, bg: '#0a0908', fog: ['#2a2420', 0.012], bake: 2.3, rim: ['#ffd8b0', 0.32], fill: ['#fff0e0', 0.16], amb: '#b0a898', ambI: 0.55,
  age: [0.45, 0.6, 0, 0.3], bounce: ['#806040', 0.12], vol: [0.01, 24, 0, 0.6], ...o, grade: { ...FILM, ...o.grade } });
export const hallLook = (o = {}) => roomLook({ env: 'hall', envI: 0.4, fog: ['#1c2026', 0.012], bounce: ['#607080', 0.1], age: [0.4, 0.6, 0, 0.25], rim: ['#c8dcff', 0.35], fill: ['#e8f0ff', 0.16], refl: 0, reflK: 0.45, ...o });
export const dimLook = (o = {}) => roomLook({ env: 'night', envI: 0.12, rim: ['#7090ff', 0.55], fill: ['#8098d0', 0.16], amb: '#6070a0', ambI: 0.35, fog: ['#080a12', 0.025], bounce: ['#405080', 0.06], vol: [0.02, 24, 0, 0.5], ...o, grade: { contrast: 1.1, gain: [0.95, 1, 1.08], lift: [0, 0.004, 0.012], bloom: 0.075, ...o.grade } });

const OUT = { day: ['#cfe0f0', '#90a0b0'], morning: ['#f0e8d8', '#b0b8c0'], rain: ['#98a4b0', '#68727c'], dusk: ['#e8a070', '#6a5878'], evening: ['#c88a70', '#4a4a70'], night: ['#1c2848', '#0c1020'], noir: ['#34405a', '#141a28'], haze: ['#d8c8a8', '#a89880'] };
const outside = v => OUT[v] || OUT.day;

function row(k, name, x0, z0, n, step, ry, o) { const c = Math.cos(ry), s = Math.sin(ry); for (let i = 0; i < n; i++) k.rig(Array.isArray(name) ? name[i % name.length] : name, x0 + c * step * i, z0 - s * step * i, ry, o); }
function papers(k, x, y, z, ry, nx = 4, ny = 2) { for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const o = (i - (nx - 1) / 2) * 0.5; k.sign(k.atlas.printout((i + j) % 4), x + Math.cos(ry) * o, y + j * 0.4 + k.r() * 0.05, z - Math.sin(ry) * o, 0.42, 0.32, ry, 0.05); } }
function scatter(k, x0, z0, x1, z1, n) { for (let i = 0; i < n; i++) { const g = k.g; g.push(k.r.range(x0, x1), 0.005 + i * 0.0005, k.r.range(z0, z1), k.r() * 6); g.set('sign', '#ffffff', { r: 0.9 }).quad([-0.19, 0, 0.14], [0.38, 0, 0], [0, 0, -0.28], { uv: k.atlas.printout(i % 4) }); g.pop(); } }

export const SETS1 = {
  afd(k) {
    const { g, v } = k, gov = v === 'gov', dusk = v === 'dusk'; k.amb = 'machine';
    k.look = hallLook(gov ? { age: [0.6, 0.8, 0, 0.4], grade: { sat: 0.8, gain: [0.98, 1.02, 1.0] } } : dusk ? { envI: 0.28, grade: { gain: [1.06, 0.98, 0.9] } } : {});
    k.shell({ floor: ['raised', gov ? '#b8bcb8' : '#d8d4c8'], wall: gov ? ['block', '#8a9488'] : ['plaster', '#b8b4a8'], ceil: ['acoustic', '#d0d0c8'], trim: '#3a3a3c', wains: gov ? null : ['panels', '#c8a888', 1.0] });
    k.fluoro(-5, -5, 5, 5, 3, 4, 3.2, gov ? '#e0f0e8' : '#fff4e4', 2.6, 7, dusk ? 2 : 1);
    k.rig('cpu', -0.2, -2.9, S, gov ? { tint: '#c8d0c0' } : {}); k.desk('console');
    row(k, 'tape', -5.6, 1.9, 6, 0.8, E);
    k.m('disk', 5.5, 0, -2.4, W); k.m('disk', 5.5, 0, -0.5, W);
    k.m('printer', 3.3, 0, -5.2, S); k.m('paperstack', 4.6, 0, -5.6, 0.3);
    k.m('taperack', -3.3, 0, -5.9, S); k.m('reader', -3.3, 0, -5.1, S);
    k.m('linebox', 4.0, 0, 3.0, 2.4 + Math.PI);
    k.table(-3.9, 4.0, 1.4, 0.8); k.clutter(-3.9, 0.76, 4.0, 6); k.m('clip', -3.7, 0.77, 3.9, 0.4); k.m('phone', -4.3, 0.76, 4.1, 2.6);
    row(k, gov ? 'frame2' : 'frame', -1.6, -5.8, 3, 1.25, S);
    k.door(0, 6.3, N, { w: 1.8, double: true, c: '#8a8478', mat: 'plain' });
    g.plain('#303034', 0.4, 0.5).box(1.5, 1.1, 6.2, 1.7, 1.4, 6.3, ''); g.glow(gov ? '#ff4020' : '#60ff80', 3).box(1.56, 1.3, 6.19, 1.64, 1.35, 6.2, '');
    k.plate(gov ? 'RESTRICTED AREA' : 'DATA PROCESSING', 0, 2.65, 6.28, 0.3, N, { sub: gov ? 'AUTHORIZED PERSONNEL ONLY' : 'AMERICAN FILE DRAWER CO.', bg: gov ? '#7a1c18' : '#2c4c78' });
    k.sign(k.atlas.clock(), 2.6, 2.4, -6.28, 0.45, 0.45, S); k.frame(k.atlas.notice(0), 6.28, 1.7, 1.6, 1.3, 1.0, W);
    k.m('ext', 6.1, 0.6, 5.2, W); k.m('cards', -3.6, 0.76, 4.2, 1.2);
    if (gov) { k.m('cam', -6, 2.8, 6, 2.4); k.plate('NO ADMITTANCE', 6.28, 2.3, -1.5, 0.3, W, { bg: '#7a1c18' }); }
    else { k.blinds(6.28, 1.9, 3.4, 1.6, 1.2, W, ...outside(v), 2); }
    k.lamp(0, 1.6, -1.8, '#ffd8a0', 0.8, 3);
    k.vista = { pos: [3.6, 1.7, 3.6], at: [-0.6, 1.1, -2.4] };
  },

  bureau(k) {
    const { g } = k; k.amb = 'machine';
    k.look = dimLook({ env: 'hall', envI: 0.18, refl: 0, reflK: 0.5 });
    k.shell({ floor: ['lino', '#b0a898'], wall: ['plaster', '#a8a898'], ceil: ['acoustic', '#c0c0b8'], trim: '#2a2a2a' });
    k.fluoro(-4, -4, 4, 4, 2, 3, 3, '#d8ecff', 2.4, 7, 3);
    k.rig('cpu', 0, -3.1, S, { glow: 3 }); k.desk('console');
    row(k, 'tape', 4.1, -1.5, 4, 0.8, W); k.m('disk', -4.1, 0, -1.3, E);
    k.m('keypunch', -3.6, 0, 2.2, E); k.m('paperstack', 3.6, 0, 3.4, 1); k.m('printer', -3.2, 0, -4.0, S);
    k.lamp(0, 1.5, -2.0, '#ffc890', 1.4, 4); k.lamp(3.2, 1.6, 0, '#90b0ff', 1.2, 4);
    k.blinds(-4.78, 1.8, 2.6, 2, 1.2, E, ...OUT.night, 1.5);
    k.door(-1, 4.8, N, { c: '#6a5a48', mat: 'walnut' }); k.plate('BUSINESS SERVICES LTD.', 1.8, 2.2, 4.78, 0.4, N, { sub: 'COMPUTER TIME BY THE HOUR', bg: '#1e3a5a' });
    k.sign(k.atlas.clock(), 2.8, 2.3, -4.78, 0.4, 0.4, S);
    g.plain('#e8e0d0', 0.6).cbox(0.3, 0.725, -1.8, 0.12, 0.08, 0.12);
    k.vista = { pos: [-3, 1.6, 2.5], at: [0.3, 1.1, -2.6] };
  },

  office(k) {
    const { g, v } = k, P = {
      rain: { wall: ['panels', '#d8b898'], floor: ['carpet', '#6a5a40'], name: 'G. BURGESS' },
      day: { wall: ['plaster', '#c8bca0'], floor: ['carpet', '#7a4a2a'], wains: ['panels', '#ffffff', 1.0], name: 'J. MATLACK', exec: 1 },
      lab: { wall: ['plaster', '#b8b8a8'], floor: ['lino', '#c0b8a8'], name: 'DR. W. HUNDLEY', lab: 1 },
      noir: { wall: ['plaster', '#8a8c84'], floor: ['carpet', '#4a4a44'], name: 'INVESTIGATIONS', noir: 1 },
      gov: { wall: ['block', '#9aa0a0'], floor: ['raised', '#b0b4b4'], name: 'BURGESS', gov: 1 },
    }[v] || { wall: ['plaster', '#c0b8a8'], floor: ['carpet', '#6a5a40'], name: '' };
    k.look = P.noir ? dimLook({ envI: 0.15, age: [0.7, 0.8, 0, 0.5], grade: { sat: 0.6 } }) : roomLook(v === 'rain' ? { envI: 0.3, age: [0.6, 0.8, 0, 0.4], grade: { sat: 0.85 } } : P.exec ? { age: [0.2, 0.3, 0, 0.1] } : {});
    if (P.exec) k.dressAs = 'grand';
    k.shell({ floor: P.floor, wall: P.wall, ceil: ['acoustic', '#c8c8c0'], trim: '#3a2c22', wains: P.wains });
    if (P.exec) { k.m('execdesk', 0, 0, -1.2, S); k.chair('desk', 'execchair'); k.chair('front', 'gchair'); k.frame(k.atlas.diploma(), 3.88, 1.8, 1.2, 0.5, 0.4, W); k.frame(k.atlas.diploma(), 3.88, 1.8, 1.9, 0.5, 0.4, W); k.m('globe', 2.8, 0, 2.6); }
    else { k.m('desk', 0, 0, -1.2, N); k.chair('desk'); k.chair('front', 'dchair'); k.clutter(0, 0.79, -1.2, 7, 0.6); k.m('phone', 0.65, 0.79, -1.3, 2.8); k.mug(-0.5, 0.79, -1.0, '#a84a2a'); }
    if (P.lab) { k.m('bookshelf', -3.6, 0, -2.4, E); k.m('bookshelf', -3.6, 0, -1.1, E); k.frame(k.atlas.chalk(0), 0, 1.8, -3.68, 2.8, 1.4, S, '#8a6a48'); k.m('scope', 3.4, 0.9, -1.6, W); k.m('labbench', 3.5, 0, -1.7, W); k.m('paperstack', -2.8, 0, 2.8, 0.4); }
    else {
      for (let i = 0; i < 4; i++) k.m('files', -3.5, 0, -2.9 + i * 0.5, E);
      k.m('drawers', 3.6, 0, -1.8, W, 0.8); k.plant(3.5, -3.2, 1.5);
      if (P.gov) { k.m('crt', -0.2, 0.79, -1.25, N); k.spots.screen = [-0.2, 1.06, -1.36, N, 0.34, 0.24]; k.frame(k.atlas.notice(1), 0, 1.8, -3.68, 1.6, 1.2, S, '#555'); }
      else k.blinds(0, 1.75, -3.68, 2.6, 1.4, S, ...outside(v), P.noir ? 2.5 : 3);
      k.frame(k.atlas.notice(0), -3.88, 1.7, 1.2, 1.3, 1.0, E);
    }
    if (P.noir) { k.m('banklamp', -0.6, 0.79, -1.3, N); k.lamp(-0.5, 1.3, -1.2, '#ffd8a0', 2.2, 5); k.m('briefcase', 0.4, 1.15, -1.1, 1.4); papers(k, 3.88, 1.4, 1.5, W, 3, 2); }
    else k.fluoro(-2.5, -2, 2.5, 2.5, 2, 2, 2.9, '#fff0dc', 2.4, 6);
    if (v === 'rain') { k.m('cards', 0.1, 0.79, -1.1, 1.3); k.m('paperstack', 2.6, 0, 2.8, 0.5); }
    k.door(1.2, 3.7, N, { c: '#ffffff', mat: 'walnut', frame: '#3a2c22' });
    k.plate(P.name, -0.6, 1.7, 3.68, 0.22, N);
    k.sign(k.atlas.clock(), -2.4, 2.2, -3.68, 0.36, 0.36, S);
    g.plain('#555', 0.5, 0.5).cyl(1.4, 0, -1.6, 0.14, 0.35, 12, 0.17);
    k.vista = { pos: [2.8, 1.7, 2.8], at: [-0.3, 1.0, -1.4] };
  },

  pentagon(k) {
    const { g, v } = k, haze = v === 'haze';
    k.look = roomLook({ envI: 0.45, fog: haze ? ['#b8a888', 0.006] : ['#b0c0d0', 0.003], age: [0.2, 0.3, 0, 0.1] });
    for (const x of [-2.85, -0.95, 0.95, 2.85]) k.beam(x, 1.8, -4.3, 1.8, 1.8, S, haze ? '#f0d8b0' : '#e0ecff', 0.035, 4, 0.5);
    const wall = ['plaster', '#b8b09c'];
    k.shell({ floor: ['carpet', '#4a5060'], wall, ceil: ['plaster', '#c8c4b8'], trim: '#3a2c22', wains: ['panels', '#d8c0a8', 1.0], skip: e => e.ry === S });
    k.opening(-4.8, 4.8, -4.3, 3.3, [-3.8, 3.8, 0.9, 2.7], wall, { mull: 1.9, frame: '#d8d4c8' });
    k.sky('atmos', haze ? { top: '#a89878', hor: '#d8c8a8', bot: '#6a6050', sun: '#ffe0b0', dir: [0.3, 0.3, -1], k: 1.2, p: [0.5, 0.3, 0, 0] } : { top: '#5a88c0', hor: '#c0d0e0', bot: '#506048', sun: '#fff0d8', dir: [0.4, 0.5, -1], k: 1.2, p: [0.4, 0.3, 0, 0] });
    g.set('grass', '#5a7a40').floor(-600, -900, 600, -5, -12, { seg: 1e9 });
    k.water(-600, -260, 600, -160, -11.8, '#3a5060', { wave: 0.2 });
    g.plain('#d8d4c8', 0.7).cyl(40, -12, -420, 5, 110, 4, 3).cyl(40, 98, -420, 3, 10, 4, 0.01); // obelisk
    g.plain('#d0ccc0', 0.7).cbox(-70, -12, -380, 80, 18, 40).cyl(-70, 6, -380, 14, 12, 16).sphere(-70, 18, -380, 14, 16);
    k.skyline(0, -300, 60, 300, 26, { y: -12, h0: 15, h1: 40, c: '#a8a094', on: 0.05, e: 0.4, beacon: false });
    for (let i = 0; i < 30; i++) k.tree(k.r.range(-120, 120), k.r.range(-140, -30), k.r.range(10, 16), -12);
    k.lamp(-1.5, 2, -3.4, haze ? '#f0d8b0' : '#d8e8ff', 3, 8); k.lamp(1.5, 2, -3.4, haze ? '#f0d8b0' : '#d8e8ff', 3, 8); k.lamp(0, 2.8, 1.5, '#ffe8c8', 2.5, 8);
    k.m('execdesk', 0, 0, -1.5, S); k.chair('desk', 'execchair'); k.m('redphone', 0.7, 0.775, -1.6, 2.6); k.m('banklamp', -0.75, 0.775, -1.7, N);
    k.m('flag', -4.2, 0, -3.8); k.m('flag', 4.2, 0, -3.8, 0, 1, { tint: '#6070c0' }); k.m('globe', 2.6, 0, -3.4);
    for (let i = 0; i < 3; i++) k.m('bookshelf', -4.55, 0, -1.8 + i * 1.25, E);
    k.m('couch', 4.2, 0, 0.5, W, 1, { tint: '#8a6a60' }); k.frame(k.atlas.painting(1), 4.78, 1.9, 0.5, 1.6, 1.1, W, '#a08040');
    k.decal(k.atlas.rug(2), 0, 0.01, 1.2, 3.2, 3.6);
    k.door(0, 4.3, N, { w: 1.6, double: true, mat: 'walnut', c: '#ffffff', frame: '#3a2c22' });
    k.frame(k.atlas.diploma(), -2.5, 1.8, 4.28, 0.6, 0.48, N); k.frame(k.atlas.painting(0), 2.6, 1.8, 4.28, 1.2, 0.9, N, '#a08040');
    k.vista = { pos: [3.2, 1.8, 3.0], at: [-0.5, 1.2, -2.5] };
  },

  chiefs(k) {
    const { g, v } = k, late = v !== 'day';
    k.look = roomLook({ env: 'warm', envI: late ? 0.22 : 0.35, fog: ['#100c0a', 0.015], rim: ['#90b8ff', 0.4], age: [0.2, 0.3, 0, 0.1], vol: [0.016, 24, 0, 0.8], grade: { contrast: 1.1, vig: 0.55 } });
    k.shell({ floor: ['carpet', '#3a4458'], wall: ['panels', '#c8b0a0'], ceil: ['plaster', '#8a8478'], trim: '#2a1c14' });
    g.plain('#101418', 0.4, 0.5).box(-4.3, 0.7, -5.8, 4.3, 3.4, -5.7, 'z');
    k.sign(k.atlas.world(), 0, 2.05, -5.69, 8.2, 2.5, S, 1.5, { r: 0.3 });
    k.lamp(-2, 2, -4.6, '#70a8ff', 2.5, 7); k.lamp(2, 2, -4.6, '#70a8ff', 2.5, 7);
    k.m('conftable', 0, 0, 0, S);
    for (let i = 1; i <= 6; i++) k.chair('seat' + i, 'execchair');
    k.m('execchair', 1.55, 0, 1.6, W); k.chair('side'); k.table(3.2, 2.6, 0.8, 0.5, 0.74, 'walnut', '#fff', -2.4);
    g.plain('#2a2018', 0.5).box(-0.7, 2.9, -2.4, 0.7, 3.0, 2.4, ''); g.glow('#ffe0b0', 2.5).box(-0.6, 2.89, -2.3, 0.6, 2.9, 2.3, 'Y');
    for (const z of [-1.8, 0, 1.8]) k.lamp(0, 2.5, z, '#ffdcb0', late ? 2.6 : 3.2, 7);
    k.shaft(0, 2.88, 0, '#ffdcb0', 2.2, 2.9, 0.035, 0.6);
    for (const z of [-2, 2]) for (const x of [-0.5, 0.5]) g.plain('#222', 0.5, 0.6).rod([x, 3.0, z], [x, 3.6, z], 0.01, 4);
    k.m('flag', -4.6, 0, -5.2); k.m('flag', 4.6, 0, -5.2, 0, 1, { tint: '#6070c0' });
    for (let i = 0; i < 5; i++) { k.sign(k.atlas.clock(), -5.28, 2.6, -3 + i * 1.5, 0.5, 0.5, E, 0.3); k.plate(['WASHINGTON', 'LONDON', 'MOSCOW', 'SAIGON', 'HONOLULU'][i], -5.28, 2.22, -3 + i * 1.5, 0.14, E, { bg: '#1a1a1a' }); }
    k.m('cabinet', 5.0, 0, -1, W); k.m('redphone', 5.0, 0.68, -1.5, W); k.m('phone', 5.0, 0.68, -0.6, W);
    k.frame(k.atlas.painting(2), 5.28, 1.9, -1, 1.8, 1.2, W, '#a08040');
    k.door(0, 5.8, N, { w: 1.8, double: true, mat: 'walnut', c: '#c0a090', frame: '#2a1c14' });
    k.vista = { pos: [3.8, 2.3, 4.6], at: [0, 1.0, -1.5] };
  },

  flat(k) {
    const { g, r } = k;
    k.look = roomLook({ env: 'warm', envI: 0.3, age: [0.75, 0.9, 0, 0.5] });
    k.shell({ floor: ['planks', '#c8b098'], wall: ['plaster', '#b8a888'], ceil: ['plaster', '#c8c0b0'], trim: '#5a4634' });
    k.m('couch', -0.5, 0, -3.2, S, 1, { tint: '#a8b080' }); k.m('wtable', -0.5, 0, -1.6, S, [0.7, 0.8, 0.9]); k.clutter(-0.5, 0.44, -1.6, 6); k.mug(-0.2, 0.44, -1.5);
    k.m('fridge', -3.7, 0, -3.2, E * 0.5); k.m('kitchen', -3.95, 0, 2.0, E); k.m('stove', -3.9, 0, 0.45, E);
    k.m('bed', 3.2, 0, -2.6, S, [0.9, 0.8, 0.95], { tint: '#c8a080' });
    k.blinds(-0.5, 1.75, -3.78, 1.8, 1.1, S, ...OUT.evening, 2.5);
    k.sign(k.atlas.poster(1), 1.6, 1.7, -3.78, 0.8, 1.07, S); k.sign(k.atlas.poster(0), 4.28, 1.7, 2.6, 0.8, 1.07, W); k.sign(k.atlas.poster(3), -1.8, 1.7, 3.78, 0.8, 1.07, N);
    k.m('floorlamp', 1.0, 0, -3.4); k.lamp(1.0, 1.6, -3.1, '#ffc080', 3, 7); k.hangLamp(-2.6, 2.1, 1.8, 2.7, '#ffd8a0', 2.5, 6);
    k.decal(k.atlas.rug(1), -0.5, 0.01, -1.2, 2.6, 2.2);
    for (let i = 0; i < 9; i++) { g.push(r.range(-2.5, 2.5), 0, r.range(0, 2.5), r() * 3); const n = r.int(1, 3); let y = 0; for (let j = 0; j < n; j++) { const t = 0.025 + r() * 0.03; g.push(r.range(-0.02, 0.02), y, 0, r.range(-0.3, 0.3)); g.plain(r.pick(['#8a3a2a', '#3a5a8a', '#c8a040', '#4a6a4a']), 0.7).box(-0.1, 0, -0.135, 0.1, t, 0.135, 'y'); g.plain('#d8d0b8', 0.9).box(-0.09, 0.004, -0.13, 0.102, t - 0.004, 0.13, 'xyY', { bev: 0 }); g.pop(); y += t; } g.pop(); }
    k.m('toilet', 6.8, 0, 0.2, W); g.set('tiles', '#c8d0c8').quad([7.29, 0, -1.3], [0, 0, 3.1], [0, 1.3, 0]);
    g.plain('#e0dcd0', 0.2).cbox(5.8, 0.8, -1.05, 0.5, 0.15, 0.4); g.set('mirror', '#ffffff').panel(5.8, 1.5, -1.28, 0.5, 0.6, S);
    k.lamp(5.8, 2.3, 0.2, '#fff0d8', 2, 4);
    k.m('laundry', 4.9, 0, 1.45, 0.5, 0.9);
    k.door(0.5, 3.8, N, { mat: 'oak', c: '#c8b0a0', frame: '#5a4634' });
    k.vista = { pos: [3.2, 1.7, 3.0], at: [-0.8, 0.9, -2.4] };
  },

  home(k) {
    const { g, v } = k, night = v === 'night';
    k.look = roomLook({ env: 'warm', envI: night ? 0.2 : 0.32, grade: { gain: [1.06, 1.0, 0.92] } });
    k.shell({ floor: ['carpet', '#8a6a48'], wall: ['plaster', '#c8b498'], ceil: ['plaster', '#d0c8b8'], trim: '#5a4030', wains: ['panels', '#e0c8b0', 0.9] });
    k.m('kitchen', -3.2, 0, -3.45, S); k.m('fridge', -4.4, 0, -2.2, E);
    k.m('dinette', -3.6, 0, -0.6, S, 1.05); k.m('dchair', -3.6, 0, 0.3, N); k.m('dchair', -2.7, 0, -0.6, W);
    g.plain('#f0ece4', 0.3).cyl(-3.6, 0.8, -0.4, 0.13, 0.015, 16).cyl(-3.4, 0.8, -0.7, 0.13, 0.015, 16); g.plain('#6a3a20', 0.7).cbox(-3.6, 0.815, -0.4, 0.12, 0.03, 0.08);
    k.hangLamp(-3.6, 1.9, -0.6, 2.8, '#ffc888', night ? 1.2 : 3, 6);
    k.m('couch', 2.1, 0, -3.2, S, 1, { tint: '#c89070' }); k.m('ctable', 2.1, 0, -1.5, S, 0.8); k.clutter(2.1, 0.42, -1.5, 3);
    k.m('stereo', 4.5, 0, 0.85, W);
    k.m('floorlamp', 3.7, 0, -3.3); k.lamp(3.6, 1.6, -3.0, '#ffb878', 3.2, 7); k.lamp(0.5, 2.3, 0.5, '#ffd8b0', night ? 1.2 : 2.2, 7);
    k.blinds(-0.5, 1.7, -3.78, 1.8, 1.3, S, ...outside(v), night ? 1.5 : 2.5);
    k.frame(k.atlas.painting(1), 2.1, 1.75, -3.78, 1.4, 1.0, S); k.sign(k.atlas.poster(2), 4.78, 1.8, 0.85, 0.8, 1.07, W);
    k.m('side', 0.5, 0, -3.4); k.m('cabinet', -2.4, 0, 3.5, N, 0.8); k.m('tv', -2.4, 0.55, 3.5, N, 1.1);
    k.plant(-4.3, 2.4, 1.8); k.m('lounge', 3.6, 0, 3.0, -2.4, 0.85);
    k.decal(k.atlas.rug(0), 2.1, 0.01, -1.4, 2.8, 2.4);
    k.door(0.6, 3.8, N, { mat: 'walnut', c: '#ffffff', frame: '#5a4030' });
    k.vista = { pos: [-1.5, 1.6, 2.8], at: [1.5, 0.9, -2.4] };
  },

  cafe(k) {
    const { g } = k; k.amb = 'crowd';
    k.look = roomLook({ envI: 0.4 });
    k.shell({ floor: ['terrazzo', '#a89c88'], wall: ['block', '#c8b898'], ceil: ['acoustic', '#c8c8c0'], trim: '#4a3a2a', wains: ['brick', '#ffffff', 1.1] });
    k.fluoro(-5, -4, 5, 4, 3, 3, 3, '#fff0d8', 2.4, 7);
    k.counter(-5.5, -4.6, 5.5, -3.7, 1.0, ['walnut', '#ffffff'], ['#b8bcc0', 0.3, 0.8]);
    k.m('urn', -1.5, 1.0, -4.15, S, 1.1); k.m('register', 2.5, 1.0, -4.15, S, 0.8);
    for (let i = 0; i < 8; i++) k.mug(-0.8 + i * 0.14, 1.0, -4.0);
    for (let i = 0; i < 6; i++) g.plain('#c87a3a', 0.5).cbox(0.6, 1.0 + i * 0.02, -4.1, 0.45, 0.018, 0.34);
    k.plate('CAFETERIA', 0, 2.3, -5.28, 0.5, S, { sub: 'COFFEE 15¢   SOUP 40¢   PIE 35¢', bg: '#5a3a20' });
    for (const b of k.L.blocks.slice(1)) {
      const x = (b[0] + b[2]) / 2, z = (b[1] + b[3]) / 2; k.table(x, z, 1.6, 0.8, 0.76, 'oak');
      for (const o of [-0.45, 0.45]) { if (x === 0) continue; k.m('dchair', x + o, 0, z + 0.85, N); k.m('dchair', x + o, 0, z - 0.85, S); }
    }
    k.chair('table', 'dchair'); k.chair('table2', 'dchair'); k.m('matchboxes', 0, 0.76, 0, 0); k.mug(0.5, 0.76, 0.2); k.mug(-0.5, 0.76, -0.2);
    k.extra('civ0', -3.65, 2.65, N, 'table'); k.extra('civ1', 3.85, 0.65, S, 'table'); k.extra('rich', -3.85, -0.75, N, 'table');
    k.frame(k.atlas.notice(0), -6.28, 1.8, 0, 1.6, 1.2, E); k.frame(k.atlas.notice(1), 6.28, 1.8, -1, 1.6, 1.2, W); k.sign(k.atlas.poster(1), 6.28, 1.8, 2.5, 0.8, 1.07, W);
    k.m('vending', -5.8, 0, 3.8, E);
    k.vista = { pos: [3.5, 1.7, 4.2], at: [-0.5, 1.0, -1] };
  },

  venice(k) {
    const { g, v } = k, night = v === 'night'; k.amb = 'machine';
    k.look = night ? dimLook({ env: 'warm', envI: 0.2, rim: ['#ffb070', 0.4], fill: ['#c0b0c0', 0.16] }) : roomLook({ env: 'day', envI: 0.5 });
    k.shell({ floor: ['planks', '#d8c0a0'], wall: ['stucco', '#d8ccb8'], ceil: ['plaster', '#d8d0c0'], trim: '#6a5040' });
    k.rig('cpu', 0.2, -3.2, S); k.desk('console');
    row(k, 'tape', 3.7, -1.1, 3, 0.8, W);
    k.m('desk', -3.6, 0, 0.1, E, [0.9, 1, 0.9]); k.m('typewriter', -3.6, 0.79, 0.0, W, 1); k.m('phone', -3.5, 0.79, 0.7, E); k.clutter(-3.6, 0.79, -0.5, 4, 0.2);
    k.blinds(-2.8, 1.7, -3.78, 1.8, 1.4, S, ...outside(v), night ? 1 : 4);
    k.blinds(4.28, 1.7, 2.4, 1.6, 1.3, W, ...outside(v), night ? 0.8 : 3);
    if (night) { k.m('floorlamp', -3.6, 0, -3.0); k.lamp(-3.4, 1.6, -2.8, '#ffc080', 3, 7); k.lamp(0.5, 2.4, 0.5, '#ffd8b0', 2, 7); k.lamp(0, 1.4, -1.8, '#80ffa0', 0.8, 3); }
    else k.fluoro(-2, -1, 2, 2.5, 2, 1, 3, '#fff4e4', 2.2, 7);
    k.plate('P-1 ENTERPRISES', -1.8, 1.9, 3.78, 0.4, N, { sub: 'CRYOGENIC RESEARCH', bg: '#1e4a5a' });
    k.m('printer', -2.6, 0, 3.2, N); k.plant(3.7, 3.3, 1.7); k.sign(k.atlas.poster(0), -4.28, 1.8, -2.2, 0.8, 1.07, E);
    k.door(0.5, 3.8, N, { mat: 'plain', c: '#3a6a7a', frame: '#e8e0d0' });
    g.plain('#c8a070', 0.8).cbox(2.6, 0, 3.3, 0.6, 0.5, 0.5);
    k.vista = { pos: [-2.6, 1.7, 2.4], at: [0.6, 1.1, -2.2] };
  },

  lab(k) {
    const { g, r, v, d } = k, night = v === 'night', wreck = v === 'wreck', dusk = v === 'dusk'; k.amb = wreck ? 'room' : 'machine';
    k.look = night ? dimLook({ refl: 0, reflK: 0.6 }) : wreck ? roomLook({ env: 'hall', envI: 0.25, age: [0.9, 1, 0, 0.8], vol: [0.02, 24, 0, 0.6], grade: { sat: 0.8, contrast: 1.1 } }) : hallLook(dusk ? { envI: 0.3, grade: { gain: [1.06, 0.98, 0.9] } } : { env: 'lab', envI: 0.3 });
    k.shell({ floor: ['raised', '#c8ccc8'], wall: ['plaster', '#b0b8b4'], ceil: ['acoustic', '#c8c8c8'], trim: '#3a4044', wains: ['tiles', '#7a9a98', 1.1] });
    k.fluoro(-5, -4, 5, 4, 3, 3, 3.4, '#eef6ff', night ? 1.6 : 2.5, 7, night ? 4 : wreck || dusk ? 2 : 1);
    k.fluoro(7, -3, 13, 3, 2, 2, 3.4, '#d8ecff', 2.4, 7, night ? 3 : 1);
    k.rig('cpu', -0.2, -4.1, S, wreck ? { tint: '#8a8480', share: 0.1 } : {}); k.desk('console');
    row(k, 'tape', -5.6, 0.5, 5, 0.8, E, wreck ? { tint: '#8a8480' } : {});
    if (wreck) k.spin = 0;
    for (let i = 0; i < 4; i++) k.m('files', 3.75 + i * 0.5, 0, -4.9, S);
    k.m('breaker', -6.3, 0, 3, E);
    for (const x of [-1.67, 1.67]) { g.set('grate', '#70767c').box(x - 0.2, 3.12, -5.3, x + 0.2, 3.16, 5.3, ''); g.plain('#1a1a1c', 0.7); for (let i = 0; i < 4; i++) g.rod([x - 0.12 + i * 0.08, 3.19, -5.3], [x - 0.12 + i * 0.08, 3.19, 5.3], 0.025, 5); g.plain('#555', 0.5, 0.7); for (let z = -4; z <= 4; z += 2) for (const s of [-0.2, 0.2]) g.rod([x + s, 3.12, z], [x + s, 3.4, z], 0.01, 4); }
    k.m('disk1', 3.6, 0, 4.6, N); k.m('printer', -3.8, 0, -4.6, S); k.m('reader', 4.6, 0, -2.6, W);
    // cryogenics wing
    k.m('cryostat', 9.5, 0, -1.5, S, 1.15); k.m('cryostat', 8, 0, -3.2, 0.4); k.m('cryostat', 11.5, 0, -3.2, -0.4); k.m('cryostat', 11.5, 0, 0.5, -1.2);
    k.lamp(9.5, 1.3, -0.8, '#70c0ff', 2.2, 5); k.lamp(11, 1.2, -2.5, '#70c0ff', 1.2, 4);
    k.m('labbench', 8.5, 0, 3.8, N); k.m('scope', 8.0, 0.925, 3.8, N); k.m('micro2', 9.2, 0.925, 3.8, N);
    k.m('safe', 12.8, 0, 2.9, W); k.m('dewar', 12.8, 0, -1.2); k.m('dewar', 12.7, 0, -3.8); k.m('dewar', 7.0, 0, -3.9);
    k.frame(k.atlas.chalk(1), 13.28, 1.9, -1.2, 2.6, 1.3, W, '#8a6a48');
    k.pipes([6.5, 3.1, -3.6], [13, 3.1, -3.6], 3, '#a0a8b0', 0.05);
    k.plate('CRYOSTAT 6', 9.5, 2.75, -4.28, 0.25, S, { bg: '#1e3a5a' });
    if (d && !night) k.tick((dt, t, fx) => { if (fx && Math.random() < dt * 6) fx.emit({ x: 9.5 + (Math.random() - 0.5) * 0.5, y: 0.5, z: -1.5 + (Math.random() - 0.5) * 0.5, vx: (Math.random() - 0.5) * 0.4, vy: -0.2, vz: (Math.random() - 0.5) * 0.4, life: 2.5, s: 0.2, s1: 0.8, r: 0.8, gg: 0.9, b: 1, soft: true, k: 1, a: 0.18, drag: 1 }); });
    if (dusk) { k.boxes(4.2, -3.2, 5, 0.7); k.boxes(-4.5, 3.8, 3); }
    if (wreck) {
      scatter(k, -4, -2.5, 4, 3.5, 40);
      k.mark('soot', -0.2, 2.3, -5.3, 3.5, 2.4, S, { a: 0.9 }); k.mark('soot', 0, 0.01, -2.6, 3.5); k.mark('crack', -4.5, 2, -5.3, 1.8, 1.8, S); k.mark('soot', 0, 3.4, -3.5, 4, 4, 'down'); k.mark('crack', -6.3, 2.4, -1, 1.6, 1.6, E);
      for (let i = 0; i < 30; i++) { g.push(r.range(-4, 4), 0, r.range(-3, 3), r() * 6); g.plain(r.pick(['#b8b8b0', '#3f6a9c', '#222']), 0.5).cbox(0, 0, 0, r.range(0.03, 0.15), 0.02, r.range(0.03, 0.12)); g.pop(); }
      for (let i = 0; i < 14; i++) g.plain('#050505', 1).box(-1 + (i * 0.37) % 2.6, 0.4 + (i * 0.53) % 1.1, -3.66, -0.96 + (i * 0.37) % 2.6, 0.44 + (i * 0.53) % 1.1, -3.64, 'z');
      k.m('typewriter', 0.6, 0.05, -1.6, 1, 1.1, { rz: 0.5, tint: '#555' });
    }
    if (night) { k.lamp(0, 1.4, -2.8, '#70ffa0', 1.6, 5); k.lamp(0, 1.6, -3.2, '#ffc890', 1.0, 4); }
    k.door(0, 5.3, N, { w: 1.6, double: true, c: '#6a7478' }); k.plate('EXIT', 0, 2.6, 5.28, 0.22, N, { bg: '#a01818', e: 1.5 });
    k.blinds(-2.8, 1.9, 5.28, 2.2, 1.2, N, ...outside(wreck ? 'night' : v), night || wreck ? 1 : 2);
    k.vista = { pos: [4.5, 1.9, 3.8], at: [-0.5, 1.1, -3] };
  },

  vault(k) {
    const { g, r, v, d } = k, cr = v === 'crysto'; k.amb = 'vault';
    k.look = hallLook({ envI: 0.3, fog: ['#0c1018', 0.018], bake: 2.6, reflK: 0.6, rim: [cr ? '#80c8ff' : '#ffc890', 0.45], age: [0.6, 0.8, 0, 0.5], vol: [0.006, 40, 0, 0.7], grade: { bloom: 0.075, contrast: 1.1 } });
    for (const [x, z] of [[-5, -6], [5, -6], [-5, 6], [5, 0], [0, -6]]) k.shaft(x, 6.9, z, '#c8dcff', 2.6, 6.9, 0.03, 0.5);
    k.shell({ floor: ['polish', '#5a6068'], wall: ['concrete', '#5a5e66'], ceil: ['concrete', '#3a3e44'], pad: 6 });
    // three great machines in a triangle
    const tri = (x, z, ry, main) => {
      k.rig('bigcon', x, z, ry, { pitch: 0.05, glow: 2.6, share: 0.45 });
      k.lamp(x + Math.sin(ry) * 2.2, 2.2, z + Math.cos(ry) * 2.2, '#ffc890', main ? 3 : 2.2, 8);
      for (let i = -3; i <= 3; i++) { const c = Math.cos(ry), s = Math.sin(ry); k.m('frame3', x + c * i * 1.55 - s * 2.2, 0, z - s * i * 1.55 - c * 2.2, ry); }
    };
    tri(0, -8.3, S, true); k.chair('console'); k.spots.screen = [0, 1.95, -8.33, S, 1.0, 0.78];
    tri(-9.6, 3, E); tri(9.6, 3, W);
    for (const s of [-1, 1]) { row(k, 'frame3', s * 4.6, -11.2, 2, 1.55 * s, S); for (let i = 0; i < (d ? 10 : 5); i++) k.m('tape2', s * 16, 0, -8 + i * 1.6 * (d ? 1 : 2), -s * E); }
    for (let i = -6; i <= 6; i++) k.m(i % 2 ? 'frame3' : 'frame2', i * 1.6, 0, -17, S);
    // overhead cable trays and columns
    for (const x of [-12, -6, 6, 12]) { g.set('grate', '#50555c').box(x - 0.4, 5.2, -20, x + 0.4, 5.3, 20, ''); for (let z = -16; z <= 16; z += 8) g.set('concrete', '#6a6e76').cbox(x + (Math.abs(x) === 6 ? Math.sign(x) * 7.5 : Math.sign(x) * 6), 0, z, 0.9, 7, 0.9); }
    for (let x = -10; x <= 10; x += 5) for (let z = -12; z <= 12; z += 6) { g.glow('#d8e8ff', 2).box(x - 1, 6.9, z - 0.2, x + 1, 6.95, z + 0.2, 'Y'); if ((x + z) % 2 === 0 || Math.abs(x) <= 5) k.lamp(x, 4.5, z, '#c8dcff', 3.2, 11, { f: 0.12 }); }
    if (cr) {
      k.m('crysto', 0, 0, 2, 0); k.lamp(0, 2.5, 4.5, '#70c8ff', 4, 9); k.lamp(0, 2.5, -0.5, '#70c8ff', 4, 9); k.halo(0, 1.3, 2, '#60c0ff', 6, 0.25);
      k.plate('P-1 ENTERPRISES', 0, 0.8, 3.33, 0.22, S, { bg: '#e4e4de', fg: '#1e4a7a', edge: false });
      k.m('meters', 6.3, 0, 6.0, N); k.lamp(6.3, 2.2, 4.8, '#ffd8a0', 1.5, 5);
      g.plain('#c8a020', 0.6); for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; g.push(Math.cos(a) * 2.9, 0, 2 + Math.sin(a) * 2.9, -a); g.cbox(0, 0, 0, 0.08, 0.01, 0.4); g.pop(); }
      k.m('cart', -5, 0, 6, 0.5); k.m('dewar', -3.5, 0, 6.5); k.m('dewar', 3.8, 0, 8.5); k.table(-6, 8.5, 2, 0.8, 0.9, 'plain', '#888'); k.m('scope', -6.3, 0.9, 8.5, N); k.m('scope', -5.6, 0.9, 8.5, N + 0.3);
      k.extra('tech', -2.3, 3.4, 2.1, 'work'); k.extra('moore', 1.2, 4.6, N + 0.4, 'read'); k.extra('billy', 7.6, 4.9, 0.3, 'work');
      k.chair('side');
    } else {
      g.set('grate', '#40454c').cyl(0, 0, 2, 1.7, 0.3, 6); k.m('frame3', 0, 0.3, 2, S); k.m('frame3', 0, 0.3, 2, N);
      k.extra('civ1', -7.6, 3.5, W, 'work'); k.extra('joe', 7.8, 1.5, E, 'read');
    }
    g.set('concrete', '#4a4e56').box(-3, 0, 14.5, 3, 4, 15, 'y'); k.m('lift', 0, 0, 14.5, N, 1.2);
    k.plate('LEVEL 17', 0, 3.5, 14.48, 0.4, N, { bg: '#1a1a1a' });
    for (let i = 0; i < 6; i++) { const a = r() * 6.28, b = r.range(-0.3, 0.3); g.plain('#151515', 0.7).tube([1.5, 3, 4.5, 6, 8].map((d, j) => [Math.cos(a + b * j / 4) * d, 0.035, 2 + Math.sin(a + b * j / 4) * d]), 0.035, 5); }
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; k.mark('hazard', Math.cos(a) * 3.4, 0.006, 2 + Math.sin(a) * 3.4, 2.2, 1.2, null, { spin: -a + Math.PI / 2, a: 0.7 }); }
    for (const z of [10, 6]) k.mark('arrow', 0, 0.006, z + 2, 1.6, 1.6, null, { spin: Math.PI / 2, a: 0.6 });
    for (const x of [-12, -6, 6, 12]) for (let z = -16; z <= 16; z += 8) { // plinths and capitals on the columns
      const cx = x + (Math.abs(x) === 6 ? Math.sign(x) * 7.5 : Math.sign(x) * 6); g.set('concrete', '#55585e').cbox(cx, 0, z, 1.2, 0.5, 1.2).box(cx - 0.7, 6.5, z - 0.7, cx + 0.7, 7, z + 0.7, 'Y');
      k.mark('hazard', cx, 1.1, z + 0.45, 0.9, 0.9, S, { a: 0.8 }); k.mark('drips', cx, 5.6, z + 0.45, 0.9, 1.8, S, { a: 0.7 });
    }
    if (d) for (const x of [-12, -6, 6, 12]) { g.plain('#3a3e44', 0.5, 0.7); for (let z = -18; z <= 18; z += 4) for (const s of [-0.4, 0.4]) g.rod([x + s, 5.2, z], [x + s, 7, z], 0.015, 4); g.plain('#18181a', 0.7); for (let i = 0; i < 5; i++) g.rod([x - 0.3 + i * 0.15, 5.34, -20], [x - 0.3 + i * 0.15, 5.34, 20], 0.04, 5); }
    k.camAreas = [[-19, -19, 19, 19]];
    k.vista = { pos: [7, 3.2, 11], at: [-1, 1.6, -4] };
  },

  bunker(k) {
    const { g, r, v } = k, dust = v === 'dust'; k.amb = 'vault';
    k.look = dust ? roomLook({ env: 'hall', envI: 0.2, fog: ['#2a2018', 0.04], rim: ['#ff6040', 0.5], age: [1, 1, 0, 1], vol: [0.03, 30, 0, 0.4], grade: { sat: 0.85, contrast: 1.1 } }) : roomLook({ env: 'hall', envI: 0.35, fog: ['#101410', 0.015], age: [0.7, 0.9, 0, 0.5], vol: [0.014, 30, 0, 0.7], grade: { sat: 0.85 } });
    k.shell({ floor: ['lino', '#a8a898'], wall: ['block', '#9aa494'], ceil: ['concrete', '#707470'], trim: '#3a3e3a', wains: ['block', '#5a6e60', 1.2] });
    for (let z = -14; z <= 14; z += 4) { if (dust && (z / 2) % 4 !== 1) { g.glow('#ff3020', 4).cbox(1.9, 2.5, z, 0.15, 0.15, 0.15); k.lamp(1.2, 2.4, z, '#ff4028', 2.4, 7); } else k.panelLight(0, 3, z, 0.4, 1.4, '#e8f4e8', dust ? 1.5 : 2.4, 7, 2.2); }
    k.pipes([-1.9, 2.75, -16], [-1.9, 2.75, 16], 3, '#7a8078', 0.05);
    k.m('lift', 0, 0, -16.3, S); k.m('lift', 0, 0, 16.3, N);
    k.plate('LEVEL 19', -2.08, 2.0, -14.5, 0.3, E, { bg: '#1a1a1a' });
    k.m('vending', 1.75, 0, 5.5, W); k.lamp(1, 1.3, 5.5, '#ffd0c0', 0.8, 3);
    k.door(-2.1, 6, E, { c: '#5a6066', light: '#ff3020' }); k.plate('STAIRS', -2.08, 2.5, 6, 0.22, E, { bg: '#7a1c18' });
    for (const z of [-14, 0, 11]) k.door(-2.1, z, E, { c: '#6a7068', mat: 'plain' });
    k.door(2.1, -10, W, { c: '#6a7068', mat: 'plain' });
    // Rosen's office
    k.m('desk', 5.9, 0, -0.6, W); k.chair('desk'); k.clutter(5.9, 0.79, -0.6, 8, 0.5); k.m('phone', 5.8, 0.79, 0.1, E); k.mug(6.1, 0.79, -1.2);
    k.m('couch', 4.6, 0, 2.75, N, 1, { tint: '#8a8a70' });
    papers(k, 5, 1.3, -4.28, S, 8, 3); papers(k, 8.28, 1.3, 1.2, W, 4, 2);
    k.table(7.9, -3.2, 1.2, 0.6, 0.8, 'plain', '#6a6e68', W); k.m('phone', 7.9, 0.8, -3.2, W);
    k.m('files', 2.8, 0, -3.9, S); k.m('files', 3.3, 0, -3.9, S); k.m('paperstack', 7.6, 0, 2.6, 1);
    k.panelLight(5, 3, -0.5, 1.4, 0.6, '#fff0dc', 3, 8, 2.2); k.plate('W. ROSEN', 2.08, 2.0, -4.9, 0.2, W);
    // tape room
    for (let i = 0; i < 6; i++) k.m('recorder', -6.95, 0, -11.6 + i * 0.75, E);
    for (let i = 0; i < 3; i++) k.m('recorder', -5.6 + i * 0.9, 0, -11.95, S);
    k.lamp(-5, 2.4, -9.5, '#ffc890', 2.4, 6); g.glow('#ffc890', 3).sphere(-5, 2.8, -9.5, 0.08, 8);
    k.plate('M. HARRISON', -2.08, 2.0, -6.2, 0.2, E);
    // break room
    k.m('coffee', 3.2, 0, 11.85, N); k.m('vending', 4.4, 0, 11.85, N); k.m('cooler', 5.8, 0, 9); k.m('coffee', 5.85, 0, 10.4, W);
    k.panelLight(4, 3, 10, 1.2, 0.5, '#f0f4e8', 2.6, 6, 2.2);
    if (dust) {
      for (let i = 0; i < 50; i++) { g.push(r.range(-1.8, 1.8), 0, r.range(-16, -6), r() * 6); const s = r.range(0.06, 0.3); g.push(0, s * 0.3, 0, 0, [1.3, 0.7, 1], r(), r()); g.set('rubble', '#8a8a84').sphere(0, 0, 0, s * 0.6, 8); g.pop(); g.pop(); }
      for (let i = 0; i < 8; i++) { const s = i % 2 ? 1 : -1; k.mark(i % 3 ? 'crack' : 'soot', s * 2.1, r.range(1.2, 2.2), r.range(-15, -12.5) + (s < 0 ? 6 + i : 0), 1.6, 1.6, s > 0 ? W : E, { spin: r() * 6 }); k.mark('soot', r.range(-1, 1), 0.01, r.range(-15, -4), 2.5); }
      g.plain('#050505', 1).box(-0.7, 0, -16.2, 0.7, 2.2, -16.18, 'z');
      k.weather('motes', 500, '#c8a888', 14);
      k.spots.wall = [-2.1, 1.2, 7.8];
    }
    k.vista = v === 'office' ? { pos: [2.6, 1.8, -3.4], at: [6, 1.0, 0.4] } : v === 'tapes' ? { pos: [-2.4, 1.7, -7.6], at: [-6.5, 1.2, -10] } : { pos: [1.2, 1.7, 15], at: [-0.3, 1.3, 0] };
  },

  tower(k) {
    const { g } = k; k.amb = 'tower'; k.tall = true;
    k.look = roomLook({ env: 'overcast', envI: 0.4, fog: ['#7c848c', 0.0045], rim: ['#80ffa0', 0.35], grade: { sat: 0.75 } });
    g.set('carpet', '#4a4e54').floor(-5.5, -5.5, 5.5, 5.5); g.set('concrete', '#4a4e54').ceil(-6.5, -6.5, 6.5, 6.5, 3.4);
    g.plain('#3a3e44', 0.5, 0.3).room(-5.3, 0, -5.3, 5.3, 0.9, 5.3, 'yY');
    for (let i = -5; i <= 5; i += 2.5) for (const [x, z] of [[i, -5.3], [i, 5.3], [-5.3, i], [5.3, i]]) g.plain('#22262a', 0.4, 0.6).rod([x, 0.9, z], [x * 1.15, 3.4, z * 1.15], 0.06);
    k.sky('atmos', { top: '#4e5660', hor: '#7c848c', bot: '#5a6068', p: [0.75, 0.2, 0, 0], soft: 0.8 });
    g.set('grass', '#3e4a34').floor(-800, -800, 800, 800, -40.2, { seg: 1e9 });
    g.set('asphalt', '#3a3e42').floor(-25, -700, 25, 300, -40, { seg: 1e9 }).floor(-120, -60, 120, 60, -40, { seg: 1e9 }).floor(-300, -200, 300, -180, -40, { seg: 1e9 });
    for (let z = -80; z > -600; z -= 30) g.plain('#b8b8b0', 0.8).floor(-0.6, z - 15, 0.6, z, -39.9, { seg: 1e9 });
    g.set('corr', '#8a9096').box(-160, -40, -150, -110, -26, -90, 'y', { seg: 1e9 }).box(110, -40, -120, 170, -28, -70, 'y', { seg: 1e9 });
    g.plain('#1a1c1e').box(-150, -40, -90, -120, -30, -89.8, 'zy').box(120, -40, -70, 160, -32, -69.8, 'zy');
    k.block(-60, -260, 80, 20, 14, { y: -40, on: 0.6, e: 1.5 }); k.block(90, 80, 40, 30, 10, { y: -40, on: 0.5 });
    for (const [x, z, ry] of [[-70, -20, 0.4], [60, -110, -1.2], [-40, -150, 2]]) { // parked airliners
      g.push(x, -36, z, ry); g.plain('#c8ccd0', 0.4, 0.3).tube([[0, 0, -16], [0, 0, 14]], 2, 10); g.sphere(0, 0, 14, 2, 10); g.tube([[0, 0, -16], [0, 1, -22]], 2, 10, 0.5);
      g.box(-17, -1, -3, 17, -0.6, 3, '').box(-6, 1, -21, 6, 1.3, -18, ''); g.plain('#8a2a2a', 0.5).box(-0.2, 1, -22, 0.2, 8, -17, ''); g.pop();
    }
    k.weather('rain', 1200, '#9098a8', 30);
    for (let i = 0; i < 60; i++) { const x = (i % 2 ? 1 : -1) * k.r.range(180, 400); k.tree(x, k.r.range(-500, 100), k.r.range(14, 22), -40); }
    g.plain('#2a2e32', 0.5, 0.4).box(-5.4, 0.88, -5.4, 5.4, 0.95, -5.1, '').box(-5.4, 0.88, 5.1, 5.4, 0.95, 5.4, '').box(-5.4, 0.88, -5.1, -5.1, 0.95, 5.1, '').box(5.1, 0.88, -5.1, 5.4, 0.95, 5.1, '');
    k.m('cooler', -4.6, 0, 4.4); k.m('files', 4.6, 0, -4.6, W); k.m('wastebin', 3.2, 0, -4.4);
    for (let i = 0; i < 40; i++) for (const s of [-1, 1]) g.glow(i % 5 ? '#ffe0a0' : '#60a0ff', 6).cbox(s * 22, -39.5, -60 - i * 15, 0.8, 0.8, 0.8);
    for (const x of [-1.4, 0, 1.4]) k.rig('radar', x, -3.3, S);
    k.chair('scope'); k.lamp(0, 1.4, -2.6, '#60ff90', 1.2, 4); k.lamp(0, 3, 1, '#c8d0e0', 2, 8);
    k.m('radar', -4.3, 0, 1, E); k.m('radar', 4.3, 0, 1, W); k.m('radar', 4.3, 0, 2.4, W);
    k.extra('civ1', -1.4, -2.4, N, 'table'); k.m('swivel', -1.4, 0, -2.35, N);
    k.vista = { pos: [3, 1.9, 1.5], at: [-0.3, 1.2, -3] };
  },

  checkpoint(k) {
    const { g } = k; k.amb = 'vault';
    k.look = hallLook({ envI: 0.3, fog: ['#0a0c0e', 0.02], age: [0.7, 0.9, 0, 0.5], vol: [0.016, 30, 0, 0.8], grade: { sat: 0.8, contrast: 1.1 } });
    for (const x of [-3.6, 3.6]) k.mark('oil', x, 0.006, 10.5, 2.2, 2.6, null, { r: 0.3 });
    for (const z of k.L.gates) k.mark('hazard', 0, 0.006, z + 0.5, 3, 1.2);
    k.shell({ floor: ['cfloor', '#6a6c70'], wall: ['block', '#8a8e90'], ceil: ['concrete', '#5a5c60'], trim: '#2a2c2e' });
    k.m('sedan2', -3.6, 0, 10.5, N, 0.95); k.m('sedan2', 3.6, 0, 10.5, N, 0.95, { tint: '#c0c0c8' });
    for (const x of [-3, 3]) k.panelLight(x, 3, 10, 0.4, 2, '#e0ecff', 2.5, 8, 2.2);
    k.m('lift', 0, 0, 14.3, N);
    for (let z = 4; z > -16; z -= 4) k.panelLight(0, 3, z, 0.4, 1.4, '#e8f0ff', 2.2, 6, 2.2);
    // guard booth
    g.plain('#2a2e32', 0.4, 0.5).box(1.68, 0.9, 2.6, 1.72, 2.2, 5.4, ''); k.sign(k.atlas.crt(2, '#ffb040'), 1.67, 1.5, 4.8, 0.6, 0.45, W, 1.4);
    g.set('glass', '#607080').panel(1.66, 1.55, 3.6, 1.4, 1.1, W);
    k.m('palmreader', 1.1, 0, 3.9, -0.9);
    for (const z of k.L.gates) {
      const o = k.obj('gate', 0, 0, z, 0, 1.15); k.gates.push({ o, z });
      g.plain('#c8a020', 0.6).box(-1.7, 0, z - 0.1, 1.7, 0.01, z + 0.1, 'y');
    }
    for (let z = -2; z > -12; z -= 3) for (const s of [-1, 1]) { g.plain('#2a2c30', 0.5, 0.6).box(s * 1.7 - 0.03, 1.2, z - 0.4, s * 1.7 + 0.03, 1.8, z + 0.4, ''); for (let i = 0; i < 6; i++) g.plain('#080808').box(s * 1.665 - 0.005, 1.27 + i * 0.09, z - 0.35, s * 1.665 + 0.005, 1.31 + i * 0.09, z + 0.35, ''); }
    g.plain('#2a2c30', 0.5, 0.6).box(-1.72, 1.2, -5.4, -1.66, 1.8, -4.6, '');
    for (const z of [0, -10]) k.m('cam', 1.5, 2.6, z, -0.5);
    for (const z of [-3.5, -11]) { g.plain('#b8b8b0', 0.5).box(-1.3, 0, z - 0.3, -1.15, 2.3, z + 0.3, 'y').box(1.15, 0, z - 0.3, 1.3, 2.3, z + 0.3, 'y').box(-1.3, 2.3, z - 0.3, 1.3, 2.5, z + 0.3, ''); }
    k.m('lift', 0, 0, -16.3, S); k.plate('SECURITY', 0, 2.7, 6.28, 0.3, S, { bg: '#7a1c18', e: 0.8 });
    k.vista = { pos: [1.5, 1.8, 13], at: [0, 1.3, 0] };
  },

  gallery(k) {
    const { g, r, v, d } = k, night = v === 'night', winter = v === 'winter'; k.amb = 'machine';
    k.look = night ? dimLook({ refl: 0, reflK: 0.5, vol: [0.012, 50, 0, 0.6] }) : roomLook({ env: 'hall', envI: winter ? 0.3 : 0.45, fog: ['#20242a', 0.008], vol: [0.004, 50, 0, 0.7], grade: winter ? { sat: 0.7, gain: [0.96, 1, 1.06] } : {} });
    if (d) for (const [x, z] of [[-10, -8], [-18, 0], [-10, 8], [-26, -8], [-18, -16], [-26, 8]]) k.shaft(x, 3.3, z, night ? '#8098d0' : '#e0ecff', 3.2, 8.3, night ? 0.03 : 0.022, 0.8);
    k.shell({ floor: ['terrazzo', '#a8a090'], wall: ['ribbed', '#a8a49c'], ceil: ['concrete', '#8a8884'], trim: '#3a3a3a', skip: e => e.ry === E && e.x < 0 });
    // the long window over the hall
    g.set('concrete', '#8a8884').box(-3.6, -0.4, -14.3, -3.3, 0.8, 8.3, '').box(-3.6, 3.0, -14.3, -3.3, 3.4, 8.3, '');
    g.plain('#2a2a2c', 0.4, 0.6); for (let z = -14; z <= 8; z += 2.75) g.box(-3.5, 0.8, z - 0.04, -3.4, 3.0, z + 0.04, 'yY');
    g.plain('#6a5040', 0.4).box(-3.6, 0.8, -14.3, -3.2, 0.86, 8.3, '');
    if (d) g.set('glass', '#60707a').quad([-3.45, 0.8, 8.3], [0, 0, -22.6], [0, 2.2, 0], { seg: 1e9 });
    // the hall below
    const Y = -5;
    g.set('raised', '#c8c8c0').floor(-50, -40, -3.6, 34, Y, { seg: 4 }); g.set('acoustic', '#b8b8b0').ceil(-50, -40, -3.6, 34, 3.4, { seg: 6 });
    g.set('concrete', '#8a8c90').room(-50, Y, -40, -3.6, 3.4, 34, 'yYX', { seg: 8 }); g.set('concrete', '#7a7a78').quad([-3.6, Y, -40], [0, 0, 74], [0, 4.6, 0]);
    for (let x = -10; x > -48; x -= 8) for (let z = -32; z < 30; z += 8) { g.glow('#e8f0ff', night ? 1.2 : 2.5).box(x - 1.5, 3.3, z - 0.3, x + 1.5, 3.35, z + 0.3, 'Y'); if (!night || (x + z) % 16 === 0 || r() < 0.3) k.lamp(x, 0.5, z, night ? '#8098d0' : '#e0ecff', night ? 3 : 5, 14, { f: 0.06, noReal: true }); }
    const step = d ? 1 : 2;
    k.rig('bigcon', -14, -4, E, { y: Y, pitch: 0.06, glow: 3, tint: winter ? '#d0d8e8' : '#ffffff' });
    k.rig('bigcon', -14, 10, E, { y: Y, pitch: 0.06, glow: 3 });
    for (let x = -20; x > -46; x -= 6 * step) for (let z = -30; z < 28; z += 1.6 * step) { if (Math.abs(z + 4) < 2 || Math.abs(z - 14) < 2) continue; const t = (Math.floor(-x / 6) + (z > 0 ? 1 : 0)) % 3; if (t === 0) k.m('tape2', x, Y, z, E); else k.rig(t === 1 ? (winter ? 'frame3' : 'frame') : 'frame2', x, z, E, { y: Y, pitch: 0.08 }); }
    for (let z = -26; z < 26; z += 3 * step) { k.m('disk', -9, Y, z, E); }
    for (let z = -28; z < -12; z += 0.9 * step) k.m('tape2', -14, Y, z, E);
    k.lamp(-11, -2.5, -4, '#ffc890', 4, 10, { noReal: true });
    if (!night) { k.extra('civ1', -12, -3, W, 'work'); k.extra('billy', -11.5, 9, W, 'idle'); k.extra('civ0', -7.5, -8, W, 'work'); k.lift(-50, -40, -3.7, 34, Y); }
    // gallery and terminal rooms
    for (let z = -12; z <= 6; z += 4.5) { if (night) { g.glow('#ff3020', 3).cbox(3.2, 2.8, z, 0.1, 0.12, 0.3); k.lamp(0, 2.6, z, '#6880c0', 1.3, 7); } else k.panelLight(0, 3.4, z, 0.5, 1.6, '#f4f4ff', 2.6, 8, 2.2); }
    for (const [mk, z0] of [['term', -2], ['term2', -13]]) {
      k.desk(mk, 'termdesk', 0.72, { main: mk === 'term' });
      k.rig('termdesk', 7.0, z0 + 0.53, S); k.m('swivel', 7.0, 0, z0 + 1.3, N + 0.4);
      k.panelLight(5.5, 3.4, z0 + 3, 1.4, 0.5, night ? '#90a8e0' : '#fff4e4', night ? 1.4 : 2.6, 7, 2);
      k.frame(k.atlas.notice(z0 < -5 ? 1 : 0), 5.5, 1.7, z0 + (z0 < -5 ? 5.28 : 6.28), 1.4, 1.05, N);
      k.plate(z0 < -5 ? 'ROOM 235' : winter ? 'ROOM 233' : 'ROOM A-114', 3.28, 2.2, z0 - 0.9, 0.25, W, { bg: '#2a2a2a' });
    }
    k.m('keypunch', 7.6, 0, 1.6, W); k.m('keypunch', 7.6, 0, 2.9, W);
    k.door(0, 8.3, N, { w: 2, double: true, c: '#5a5e64' });
    k.plate('COMPUTING CENTRE', 0, 2.8, 8.28, 0.35, N, { bg: '#2a2a2a' });
    k.m('bench', 2.9, 0, -5, W, 1.3);
    k.vista = { pos: [1.5, 1.9, 4], at: [-10, -2.5, -5] };
    k.reveal = { pos: [-2.6, 2.0, 2], at: [-16, -4, -6] };
  },
};
