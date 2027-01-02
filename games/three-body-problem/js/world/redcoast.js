// Radar Peak and the rooms of Red Coast Base.
import { PEAKS } from './redcoast_peak.js';
import { monitor, transmit } from './redcoast_rooms.js';
import { PI, N, E, W, face, THREE, win, wallPane, entry, hung, item, frame, outside, motes, smooth, terrain, fbm2, woods, undergrowth, ribbon, boulder, rail, fenceRun, flock, cloudSea, peaks, hut, block, shader, fxMesh, ADD } from './common.js';

const WARM = 0xffc890, GREEN = 0x50ff80;
const base = { wall: 'concrete', wc: 0x9a9c94, floor: 'floor', fc: 0x7a7c78, ceil: 'concrete', cc: 0x5a5c58, trim: null, dado: 0x4a5a50, dadoM: 'plaster', dadoC: 0x7a8a80 };

export const REDCOAST = {
  monitor: S => monitor(S, false),
  monitornight: S => monitor(S, true),
  transmit: S => transmit(S, false),
  transmitdawn: S => transmit(S, true),
  rcoffice(S) {
    const late = S.sceneId === 'leioffice';
    S.setMood(late ? 'dim' : 'warm', late ? { sun: '#c0b0a0' } : { sunK: 1.1 }); S.style('office', 0.4);
    const r = S.room(8, 7, 3.2, { wall: 'oldplaster', wc: 0xc8c4b0, floor: 'planks', fc: 0xdddddd, ceil: 'plaster', cc: 0x999999, dado: 0x4a6a5a, dadoM: 'plaster', dadoC: 0x7a9a88 });
    wallPane(S, r, 'n', 6, 1.1, 2, 1.5, late ? 0x30406a : 0xe0a070, 0.8, 0, 0.8);
    S.prop('wooddesk', -0.5, -1.6); S.on('rotary', -0.95, 0.785, -1.7); S.on('desklamp', 0, 0.785, -1.8, -0.4); S.on('papers', -0.5, 0.785, -1.55); S.on('mug', -0.1, 0.785, -1.45);
    S.light(0, 1.5, -1.6, WARM, 5, 1, { p: 6 });
    S.wallPic(r, 'n', 2.5, 1.9, 'oldmap', 2.4, { frame: 0x4a3020 }); S.wallPic(r, 'w', 3, 1.8, 'schem', 2, { frame: 0x333333 });
    for (let i = 0; i < 4; i++) S.against(r, 'e', 1 + i * 0.5, 'cabinet'); S.against(r, 'e', 4.5, 'oldshelf');
    S.prop('woodchair', -0.5, -2.4, 0, undefined, { solid: false });
    S.bulb(0, 3.2, 0, WARM, { drop: 0.6, r: 8, p: 9 }); entry(S, r, 's', 6, { to: 0 });
    if (late) { S.seat('a', -0.5, -2.4, 0, null); S.start(2, 2.8, N); S.spot('front', -0.5, -0.3, 1.4, { r: 0.9, a: N }); }
    else { S.mark('a', -1.4, -0.6); S.mark('b', 0.8, -0.7); S.start(0, 1.3, N); S.extra('soldier67', -2.8, -1.5, 1.2, 'guard'); S.extra('cmdr', 2.4, -1.8, -1, 'crossed'); S.extra('soldier67', 2.6, 0.4, -1.4, 'idle'); }
    S.cam('open', [-3.2, 2.4, 3], [0.3, 1.2, -1], 50); S.L.surface = 'wood';
  },
  rcarchive(S) {
    S.setMood('dim', { fog: 0.02, sun: '#c8c0a8' }); S.style('works', 0.45);
    const r = S.room(10, 12, 3.6, base);
    for (const z of [-1, 2.5]) { S.prop('archive', -3.2, z, E); S.prop('archive', 3.2, z, W); }
    for (let i = 0; i < 6; i++) S.against(r, 'w', 1 + i * 0.5, 'cabinet');
    S.prop('woodtable', 0, -2.2); S.on('desklamp', 0.5, 0.775, -2.4, -0.5); S.light(0.4, 1.5, -2.2, WARM, 6, 1.3, { p: 8 });
    item(S, 'f1', 'folder', -0.3, 0.78, -2.1, 0.2); item(S, 'f2', 'folder', -2.7, 1.315, 2.4, E); item(S, 'f3', 'folder', 2.7, 1.315, -1, W);
    S.wallPic(r, 'n', 5, 2, 'term', 3.4, { frame: 0x222222 }); frame(S, 'proj', 0, 2, -5.9, 1.6, 1.2); S.light(0, 2, -5, GREEN, 6, 0.8, { p: 6 });
    S.prop('teletype', 2.6, -5.3); S.prop('mainframe', 3.8, -5.5);
    S.lamp(0, 3.6, 2, 0xffe0b8, { r: 8, p: 9 }); motes(S, -3, 0.5, -5, 3, 3, 5);
    entry(S, r, 's', 5, { c: 0x4a5a50, to: 0 }); S.start(0.5, 4.5, N); S.mark('a', -1.2, -1.2);
    S.cam('open', [1.5, 2.8, 5.5], [0, 1.2, -3], 50);
  },
  rclibrary(S) {
    S.setMood('office', { az: 250, el: 25, sun: '#ffe0b8' }); S.style('study', 0.35);
    const r = S.room(10, 9, 3.4, { wall: 'oldplaster', wc: 0xc8c0a8, floor: 'planks', fc: 0xdddddd, ceil: 'plaster', cc: 0x999999, holes: { w: [win(2.5, 2, 1, 2.8), win(6.5, 2, 1, 2.8)] } });
    outside(S, { y: -2, avoid: x => x > -12, kind: 'pine', mat: 'needles', c: 0x888888 }); S.daylight(-4, 2, -2, 0xffe8c8, 8, 1); S.daylight(-4, 2, 2, 0xffe8c8, 8, 1);
    for (let i = 0; i < 6; i++) S.against(r, 'e', 0.8 + i * 1.3, 'bookcase'); for (let i = 0; i < 4; i++) S.against(r, 's', 1 + i * 1.3, 'bookcase');
    S.prop('woodtable', -2, -1); S.prop('woodtable', 1.5, 1.5, E); S.prop('woodtable', 2, -1.8);
    for (const [x, z] of [[-2, -0.3], [0.8, 1.5], [2, -1.1]]) S.prop('woodchair', x, z, x === 0.8 ? E : N, undefined, { solid: false });
    item(S, 'journal', 'book', -2.2, 0.775, -1, 0.3, 0x24406a); item(S, 'diary', 'book', 1.5, 0.775, 1.4, 1.2, 0x6a2a24); item(S, 'ephem', 'books', 1.8, 0.775, -1.8, 0.2);
    S.on('papers', -1.6, 0.775, -1.1); S.on('books', 1.5, 0.775, 1.9, 1); S.on('mug', 2.4, 0.775, -1.7);
    S.wallPic(r, 'n', 5, 1.8, 'chalk2', 4, { frame: 0x5a3a20 }); frame(S, 'proj', 0, 1.8, -4.4, 1.8, 1.05);
    S.wallPic(r, 'n', 1.5, 1.8, 'chart', 1.6); S.wallPic(r, 'n', 8.5, 1.8, 'stars', 1.3, { frame: 0x333333 });
    S.bulb(-2, 3.4, -1, WARM, { r: 7, p: 6 }); S.bulb(2, 3.4, 0, WARM, { r: 7, p: 6 }); motes(S, -4.5, 0.5, -3, 0, 2.8, 3);
    S.door(r, 's', 8); S.start(2.8, 3.4, N); S.cam('open', [4, 2.6, 3.8], [-1, 1.2, -2], 50); S.L.surface = 'wood';
  },

  ...PEAKS,
};
