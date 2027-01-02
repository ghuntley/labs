// Chiba: Ninsei, the Chat, the Jarre, Deane's, the arcade, Cheap Hotel, Sammi's, the port.
import * as THREE from './three.js';
import { N, S, E, W, NEON } from './kit.js';
import { holoMat } from './fx.js';

const JP = ['酒', '寿司', '焼鳥', '薬', '質屋', '電脳', 'ホテル', '麻雀', '夜', '拉麺', '喫茶', '千葉', 'カラオケ', '義体'];
const EN = ['BAR', 'PACHINKO', 'SUSHI', 'CLINIC', 'RAM', 'SAKE', 'HOTEL', 'NOODLE', 'CHIPS', 'LIVE', 'OPEN 24H', 'GENE'];

// "the color of television, tuned to a dead channel"
export const CHIBA_SKY = { top: '#5a5e66', hor: '#8a8c90', bot: '#202024', k: 0.55, p: [0.75, 0.25, 0.12, 0] };
const nightLook = (o = {}) => ({ env: 'night', envI: 0.12, bg: '#15161a', fog: ['#26262e', 0.014], wet: 1, refl: 0, bake: 2.4, rim: ['#ff60a0', 0.5], fill: ['#8090c0', 0.12], amb: '#606080', ambI: 0.35, grade: { bloom: 0.09, sat: 1.1, contrast: 1.06, streak: 0.6, vig: 0.4 }, ...o });
const roomLook = (o = {}) => ({ env: 'bar', envI: 0.25, bg: '#080808', fog: ['#120c0a', 0.02], bake: 3, rim: ['#ffb080', 0.35], fill: ['#ffd0b0', 0.14], amb: '#a09080', ambI: 0.4, grade: { bloom: 0.08, contrast: 1.05, vig: 0.45 }, ...o });
export { nightLook, roomLook };

function arcology(k, x, z, s = 1, c = '#1c1e24') {
  const g = k.g; g.push(x, -5, z, 0.4, s);
  for (let i = 0; i < 6; i++) {
    const w = 120 - i * 16, y = i * 40;
    g.plain(c, 0.6, 0.3).box(-w / 2, y, -w / 2, w / 2, y + 40, w / 2, 'y', { seg: 1e9 });
    g.set('win', i % 2 ? '#ffd0a0' : '#a0c8ff', { e: 1.2, r: 0.5, w: i });
    for (let f = 0; f < 4; f++) { const a = f * Math.PI / 2; g.panel(Math.sin(a) * (w / 2 + 0.3), y + 20, Math.cos(a) * (w / 2 + 0.3), w - 6, 30, a, [0, 0, w / 4, 6]); }
  }
  g.glow('#ff2010', 10, 0.3).cbox(0, 240, 0, 4, 4, 4); g.pop();
}

export const SETS1 = {
  ninsei(k) {
    const { g, r, v } = k, dawn = v === 'dawn', empty = v === 'empty', late = v === 'late', lit = dawn ? 0.25 : empty ? 0.6 : 1;
    k.amb = dawn ? 'dawn' : empty ? 'void' : 'street'; k.music = dawn ? 'sad' : empty ? 'eerie' : late ? 'tense' : 'chiba';
    if (dawn || empty) k.crowd = dawn ? 5 : 0; if (late) k.crowd = 18;
    k.look = dawn ? { env: 'dawn', envI: 0.6, bg: '#8a8e98', fog: ['#8c8e96', 0.016], sun: ['#ffd0b0', 1.2, [0.4, 0.5, -1]], wet: 0.6, refl: 0, bake: 1.5, glow: 0.5, win: 0.4, rim: ['#c0c8e0', 0.3], fill: ['#c0c8e0', 0.15], ambI: 0.8, grade: { sat: 0.8, bloom: 0.05 } }
      : nightLook(empty ? { grade: { bloom: 0.08, sat: 0.5, contrast: 1.1 } } : {});
    if (dawn) k.sky('atmos', { top: '#6a7488', hor: '#c8b0a8', bot: '#404048', sun: '#ffb080', dir: [0.4, 0.12, -1], k: 1, p: [0.6, 0.25, 0.04, 0] });
    else { k.sky('atmos', CHIBA_SKY); if (!empty) k.weather('rain', late ? 2200 : 1200, '#8090b0'); }
    g.set('asphalt', '#55565c').floor(-8, -110, 8, 40);
    for (const s of [-1, 1]) g.set('paving', '#8a8a90').box(s < 0 ? -5.2 : 4.0, 0, -110, s < 0 ? -4.0 : 5.2, 0.08, 40, 'y');
    // named frontages
    const named = { '1:4.5': ['CHATSUBO', '#ffb030'], '1:-16': ['JARRE DE THÉ', '#ff2020'], '-1:-26': ['ARCADE', '#30c0ff'], '1:-36': ['MARINE', '#40ff90'], '-1:-36': ['CLINIC', '#60ffc0'], '1:-48': ['SHIGA', '#ff5030'], '-1:-54': ['J. DEANE', '#ffd080'], '1:-58': ['NAMBAN', '#c060ff'], '-1:0': ['BEAUTIFUL GIRL', '#ff70b0'] };
    let i = 0;
    for (const s of [-1, 1]) {
      const marks = Object.keys(named).filter(q => +q.split(':')[0] === s).map(q => +q.split(':')[1]).sort((a, b) => b - a);
      let z = 30;
      while (z > -100) {
        let w = r.range(5, 8), key = null;
        const nm = marks.find(m => m < z && m > z - w - 3);
        if (nm !== undefined) { if (z - nm > 5) w = z - nm - 3.5; else { w = Math.max(5, (z - nm) * 2); key = `${s}:${nm}`; } }
        const cz = z - w / 2, ry = s > 0 ? W : E, x = s * 5.2; i++;
        const ei = r.int(0, EN.length - 1), ji = r.int(0, JP.length - 1), nc = key ? named[key][1] : NEON[ei % 8], mat = r.pick(['concrete', 'grime', 'tiles', 'cladding', 'brick', 'facade']);
        const c = mat === 'grime' || mat === 'brick' || mat === 'tiles' ? '#b0b0b0' : r.pick(['#6a6c74', '#7a7068', '#5a6068', '#806a60']);
        const kind = key ? (key === '-1:-36' ? 'blank' : key === '-1:-54' ? 'door' : 'shop') : r.pick(['shop', 'shop', 'shutter', 'door', 'shop']);
        const h = r.range(9, 22);
        k.front(x, cz, ry, w, h, { kind, mat, c, i, glow: r.pick(['#ffc890', '#c0e0ff', '#ffd0e0', '#ffe0b0']), lit, neon: key ? named[key][0] : r() < 0.4 ? EN[ei] : null, nc, sign: !key && r() < 0.6 ? [JP[ji], '#fff', ['#a01818', '#18408a', '#1a6a3a', '#b07010'][ji % 4]] : null, awning: !key && r() < 0.3 ? r.pick(['#802020', '#204060', '#306040']) : null, goods: !key });
        if (key === '-1:-36') { // darkened surgical boutique
          k.on(x, cz, ry, g => { g.plain('#0a0c10', 0.05, 0.9).box(-2.5, 0.4, 0, 2.5, 2.8, 0.06, 'zy'); g.plain('#4a8a6a', 0.3).box(-1, 0.4, 0.06, 1, 1.1, 0.5, 'zy'); g.plain('#d8a090', 0.4).sphere(0, 1.3, 0.28, 0.25, 12, 0.7); g.glow('#40ffc0', 4).box(-0.1, 1.3, 0.5, 0.1, 1.36, 0.52, ''); });
          k.lamp(x + 1, 1.6, cz, '#40ffc0', 2, 5);
        }
        if (key === '-1:0') k.sign(k.atlas.box('珈琲', '#fff', '#c03070'), x + 0.1, 2.9, cz, 1.2, 0.3, ry, 1.5 * lit);
        if (r() < 0.75 && lit > 0.3) {
          const bi = r.int(0, JP.length - 1), bc = NEON[(bi * 3) % 8], bh = r.range(2.2, 3.6), by = 5.5 + r() * 3;
          k.blade(bi % 3 ? k.atlas.neon(JP[bi], bc, { vert: true }) : k.atlas.box(JP[bi], '#fff', ['#b01818', '#18408a', '#c06010'][bi % 3 === 0 ? (bi / 3) % 3 : 0], { vert: true }), x, by, z - 0.3, bh, ry);
          k.lamp(x - s * 1.5, by - 1, z - 0.3, bc, 3, 9);
        }
        if (r() < 0.35 && !key && cz < 14 && cz > -62) { if (r() < 0.5) k.m('vending', x - s * 0.4, 0.08, cz + w / 2 - 0.8, ry, 1, { e: lit }); else k.trash(x - s * 0.4, cz - 1, 2); }
        z -= w;
      }
    }
    // stalls and clutter on the blockers
    k.m('stall', -3.5, 0, -6.9, E, 0.9); k.m('stall', 3.5, 0, -28.9, W, 0.9); k.m('stall', -3.5, 0, -42.9, E, 0.9);
    for (const [x, z] of [[-3, -6.9], [3, -28.9], [-3, -42.9]]) { k.lamp(x, 2, z, '#ff9040', 4 * Math.max(lit, 0.5), 7); k.steam.push([x, 1.3, z]); }
    k.m('vending', 4.6, 0.08, 2.6, W); k.m('util', -4.6, 0.08, -19.5, E); k.m('bin', -4.5, 0.08, -14, E); k.trash(-4.5, -13.2, 2);
    // overhead cables and lanterns
    for (let z = 20; z > -90; z -= r.range(3, 7)) {
      g.plain('#0a0a0a', 0.6); const y = r.range(5, 8); g.cable([-5.2, y, z], [5.2, y + r.range(-1, 1), z + r.range(-3, 3)], r.range(0.4, 1.2), 0.02);
      if (k.d) g.cable([-5.2, y + 0.5, z + 1], [5.2, y + 0.3, z - 2], 0.8, 0.012);
      if (r() < 0.4 && z < 12 && z > -64) { g.cable([-5.2, 4.6, z], [5.2, 4.6, z], 0.5, 0.01); for (let x = -3.5; x <= 3.5; x += 1.75) k.m('lantern', x, 4.35 - 0.5 * (1 - (x / 5.2) ** 2), z, 0, 0.8, { e: lit }); if (lit > 0.3) k.lamp(0, 3.8, z, '#ff7040', 3, 8); }
    }
    // end of the street and the arcologies beyond
    k.front(0, -100, S, 12, 26, { kind: 'shop', i: 3, lit, neon: 'NIGHT CITY', nc: '#ff3070' });
    k.front(0, 30, N, 12, 20, { kind: 'shutter', i: 4, lit });
    k.skyline(0, -30, 70, 220, 40, { on: 0.35, e: 1.2 * Math.max(lit, 0.4) });
    arcology(k, -40, -300, 0.8); arcology(k, 120, -280, 0.6);
    if (!dawn) { // Fuji Electric hologram
      const holo = k.holo(new THREE.TorusKnotGeometry(14, 2.5, 96, 8), '#ff3050', 30, 70, -200, 1.5, { freq: 1.5 });
      k.tick((t) => { holo.rotation.y = t * 0.2; holo.rotation.x = t * 0.1; });
      const h2 = k.holo(new THREE.IcosahedronGeometry(1.2, 1), '#40e0ff', 0, 7, -20, 1.2, { wire: true });
      k.tick((t) => { h2.rotation.y = t * 0.8; h2.rotation.z = t * 0.3; });
    }
    k.umbrellas = !dawn && !empty;
    k.vista = { pos: [2.5, 2.2, 13], at: [-0.5, 3.5, -20] };
  },

  chat(k) {
    const { g, r, v } = k, em = v === 'emergency', dawn = v === 'dawn', late = v === 'late';
    k.amb = dawn ? 'room' : 'bar'; k.music = em ? 'tense' : dawn ? 'sad' : 'chiba';
    if (dawn) k.crowd = 0; if (late) k.crowd = 12; if (em) k.crowd = 12;
    const acc = em ? '#30ffb0' : '#ff8a30', acc2 = em ? '#ff30a0' : '#ff3030';
    k.look = roomLook(em ? { env: 'night', envI: 0.1, rim: ['#30ffb0', 0.6], fill: ['#a0c0ff', 0.14], fog: ['#0a1418', 0.04] } : dawn ? { envI: 0.15, grade: { sat: 0.75, bloom: 0.06 } } : { fog: ['#1a100c', 0.03] });
    k.look.refl = 0; k.look.reflK = 0.6;
    k.shell({ floor: em ? ['polish', '#303438'] : ['pine', '#8a7060'], wall: em ? ['tiles', '#6a8a90'] : ['panels', '#c0a090'], ceil: ['planks', '#605048'], trim: '#1a120c' });
    // bar
    k.counter(-6.3, -5.0, 6.3, -4.25, 1.08, em ? ['tiles', '#c0d0d0'] : ['wood', '#c09070'], ['#20160f', 0.15, 0]);
    g.chrome('#b08a48').rod([-6, 0.2, -4.15], [6, 0.2, -4.15], 0.025);
    k.strip(-6, 0.95, -4.22, 6, -4.22, acc, 3);
    g.set('wood', '#806050').box(-6.3, 0, -7.3, 6.3, 1.0, -6.8, 'yz');
    for (let x = -4.5; x <= 4.5; x += 3) k.sign(k.atlas.bottles(), x, 1.75, -7.25, 3, 1.3, S, 0.9);
    k.strip(-6, 2.5, -7.2, 6, -7.2, acc, 4);
    for (let x = -4.5; x <= 4.5; x += 3) k.lamp(x, 2.2, -6.2, acc, 3.5, 7);
    for (const x of [-4.5, -3, 2, 4.2, 5.2]) k.stool(x, -3.85, 0.72, em ? '#206060' : '#7a2020');
    for (let i = 0; i < 10; i++) { const x = r.range(-5.5, 5.5); g.plain('#d89020', 0.1, 0, 0.3).cyl(x, 1.08, -4.6 + r.range(-0.15, 0.15), 0.04, 0.14, 8); }
    g.chrome().cbox(1, 1.08, -4.85, 0.6, 0.4, 0.1); for (let i = 0; i < 4; i++) g.plain('#111').cbox(0.8 + i * 0.13, 1.3, -4.78, 0.03, 0.15, 0.03);
    k.lift(2.5, -5, 3.5, -4.2, 1.08);
    k.neon(em ? 'EMERGENCY' : 'CHATSUBO', acc2, 0, 2.85, -7.15, 0.5, S, { light: 3 });
    for (const b of k.L.blocks.slice(1)) {
      k.m('bartable', b[0], 0, b[1], r() * 6);
      k.hangLamp(b[0], 2.3, b[1], 3.2, em ? acc2 : '#ffb060', dawn ? 2 : 3.5, 6);
    }
    k.chair(-4.75, 3.6, E, '#5a3020'); k.chair(-3.15, 3.6, W, '#5a3020');
    k.door(0.5, 6.3, N, { w: 1.6, mat: 'wood', c: '#a08070', double: true });
    k.neon('EXIT', '#30ff60', 0.5, 2.65, 6.2, 0.3, N, { light: 1.5, r: 5 });
    // wall dressing
    k.neon(em ? 'OPEN' : 'KIRIN', em ? '#ff30a0' : '#ffb020', -6.2, 2.1, -1, 0.6, E, { light: 3 });
    k.neon(em ? 'FREEFALL' : 'SAPPORO', em ? '#4080ff' : '#40a0ff', 6.2, 2.1, 1, 0.6, W, { light: 3 });
    for (let i = 0; i < 4; i++) k.sign(k.atlas.poster(i + (em ? 4 : 0)), i < 2 ? -6.28 : 6.28, 1.6, i % 2 ? 3.5 : -3, 0.7, 1, i < 2 ? E : W, 0.15);
    for (let z = -3; z <= 5; z += 2.5) g.set('wood', '#604030').box(-6.3, 2.95, z - 0.1, 6.3, 3.2, z + 0.1, 'Y');
    k.m('tv', -4, 2.3, -6.9, 0.3, 1.2); k.sign(k.atlas.data(1, '#80c0ff'), -3.93, 2.58, -6.6, 0.45, 0.36, 0.3, 1.5);
    k.m('fan', 0, 2.6, 0, 0, 1.2);
    if (em) for (let i = 0; i < 6; i++) k.strip(-6 + i * 2.4, 3.15, -4, -6 + i * 2.4, 6, i % 2 ? acc : acc2, 3);
    k.lamp(0, 2.6, 1, em ? '#8090ff' : '#ffc090', 2, 9, { noReal: true });
    k.vista = { pos: [4.5, 1.8, 5], at: [-1, 1.3, -5] };
  },

  jarre(k) {
    const { g, r } = k; k.amb = 'cafe'; k.music = 'sad';
    k.look = roomLook({ env: 'night', envI: 0.15, rim: ['#ff3030', 0.6], fill: ['#ffc0c0', 0.14], fog: ['#140608', 0.03], refl: 0, reflK: 0.7 });
    k.shell({ floor: ['polish', '#2a2a2e'], wall: ['plaster', '#c8c0b8'], ceil: ['plaster', '#302a2a'] });
    // mirrors framed in red neon, receding
    const inf = k.atlas.cell('inf', 256, 256, (c, w, h) => { c.fillStyle = '#08080a'; c.fillRect(0, 0, w, h); for (let i = 0; i < 12; i++) { const s = 0.92 ** (i * 2.2), a = 1 - i / 13; c.strokeStyle = `rgba(255,40,40,${a})`; c.shadowColor = '#f00'; c.shadowBlur = 10; c.lineWidth = 6 * s + 1; c.strokeRect(w / 2 - w / 2 * s + 6, h / 2 - h / 2 * s + 6 + i * 2, w * s - 12, h * s - 12); } });
    const mir = (x, z, ry) => { k.sign(inf, x + Math.sin(ry) * 0.02, 1.6, z + Math.cos(ry) * 0.02, 1.8, 1.8, ry, 1.6, { r: 0.05, m: 0.5 }); k.on(x, z, ry, g => { g.glow('#ff2020', 5); g.box(-0.95, 0.65, 0, 0.95, 0.69, 0.05, '').box(-0.95, 2.51, 0, 0.95, 2.55, 0.05, '').box(-0.95, 0.65, 0, -0.91, 2.55, 0.05, '').box(0.91, 0.65, 0, 0.95, 2.55, 0.05, ''); }); k.lamp(x + Math.sin(ry) * 0.8, 1.6, z + Math.cos(ry) * 0.8, '#ff2a2a', 2.5, 6); };
    for (const z of [-2.5, 0, 2.5]) { mir(-4.3, z, E); mir(4.3, z, W); }
    mir(-2.6, 5.3, N); mir(2.6, 5.3, N);
    k.door(0, 5.3, N, { w: 1.4, c: '#202024', double: true });
    k.counter(-4.3, -4.1, 4.3, -3.6, 1.05, ['plain', '#d8d4cc'], ['#e8e4dc', 0.15, 0]);
    for (let x = -3.6; x <= 3.6; x += 1.2) k.sign(k.atlas.shoji(), x, 1.8, -5.28, 1.15, 2.2, S, 0.5);
    k.lamp(0, 2.2, -4.5, '#ffd8b0', 3, 7);
    g.chrome().cbox(-2, 1.05, -3.85, 0.7, 0.45, 0.4);
    for (const b of k.L.blocks.slice(1)) { k.rtable(b[0], b[1], 0.42, 0.75, '#e8e4dc'); g.plain('#fff', 0.2).cyl(b[0] + 0.1, 0.75, b[1], 0.035, 0.06, 10, 0.045); g.plain('#1a0e08', 0.1).disc(b[0] + 0.1, 0.811, b[1], 0.04, 10); k.chair(b[0], b[1] - 0.85, S, '#e0dcd4'); k.chair(b[0], b[1] + 0.85, N, '#e0dcd4'); k.hangLamp(b[0], 2.2, b[1], 3, '#ffd0b0', 2.5, 5); }
    k.vista = { pos: [3, 1.7, 4.5], at: [-1.5, 1.2, -2] };
  },

  deane(k) {
    const { g, r, v } = k, smith = v === 'smith', empty = v === 'empty'; k.amb = 'room'; k.music = empty ? 'eerie' : 'tense';
    k.look = roomLook({ env: 'hotel', envI: 0.2, rim: ['#c0e0c0', 0.3], grade: { bloom: 0.07, sat: empty ? 0.5 : 1, contrast: 1.05 } });
    k.shell({ floor: smith ? ['parquet', '#c0a080'] : ['cfloor', '#6a6a68'], wall: smith ? ['jacquard', '#4a5a4a'] : ['plaster', '#a8a090'], ceil: ['plaster', '#707068'], trim: '#2a2420', wains: smith ? ['panels', '#ffffff', 1] : null });
    if (smith) {
      for (let i = 0; i < 8; i++) { const s = i % 2 ? 1 : -1, z = i < 4 ? 2 + (i >> 1) * 4 : -7.5 + ((i - 4) >> 1) * 4; k.frame(k.atlas.art(i), s * (i < 4 ? 4.3 : 4.8), 2.1, z, 1.4, 1.15, s > 0 ? W : E); k.lamp(s * 3.3, 2.8, z, '#ffe0b0', 3, 5); }
      k.m('statue', -3.2, 0, 4.5, E, 1.2); k.m('vitrine', -4.2, 0, -5.5, E); k.m('vitrine', 4.2, 0, -5.5, W); k.m('cconsole', 1.8, 0, 4.4, 0); k.m('vase', 1.8, 0.95, 4.4, 0, 1.3);
      k.m('desk', 0, 0, -6.05, N); k.m('chand', 0, 2.6, -4, 0, 1.2); k.lamp(0, 2.6, -4, '#ffd8a0', 4, 9); k.lamp(0, 2.8, 4.5, '#ffd8a0', 4, 9);
      k.decal(k.atlas.rug(1), 0, 0.01, -3, 3, 4.5);
      k.spots.head = [0, 0.79, -6.05];
    } else {
      // foyer
      k.m('dali', -4.25, 0.6, 2.2, E, 1.1); k.lamp(-3, 2.5, 2.2, '#ffe0c0', 3, 6);
      k.m('aztec', -4.0, 0, 3.8, E); k.m('aztec', -4.0, 0, 5.3, E);
      g.plain('#c01818', 0.3).box(1.2, 0.7, 4, 2.4, 0.78, 4.8, ''); g.plain('#111').cyl(1.4, 0, 4.2, 0.04, 0.7).cyl(2.2, 0, 4.6, 0.04, 0.7); g.plain('#e0b020', 0.3).cyl(2.2, 0, 4.2, 0.08, 0.7);
      g.plain('#f0f0e0', 0.3, 0, 1.5).sphere(1.8, 1.15, 4.4, 0.22, 12, 1.2); g.plain('#3060c0', 0.3).cyl(1.8, 0.78, 4.4, 0.1, 0.2); k.lamp(1.8, 1.6, 4.4, '#ffe8c0', 2.5, 6);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3 - (i === 2 ? 1 : 0); j++) k.m('module', 3.8, j * 0.8, 3.2 + i * 1.3 + 1.6, W);
      k.panelLight(0, 3.6, 4.5, 1.5, 0.5, '#e8f0ff', 3, 9);
      k.boxSign('JULIUS DEANE', '#e8d8b0', '#1a1a1a', 0, 2.9, 0.85, 0.5, S, { sub: 'IMPORT EXPORT', e: 0.6 });
      // office
      k.m('desk', 0, 0, -6.05, N, [1.1, 1, 1.15], { tint: '#707478' }); k.m('banklamp', -0.7, 0.79, -6.2, 0.4); k.m('typewriter', 0.85, 0.79, -6.1, N + 0.5);
      k.lamp(-0.6, 1.6, -6.3, '#e0f0d8', 1.6, 5); k.lamp(0, 2.8, -5, '#ffd8a0', 3.5, 9);
      for (let i = 0; i < 8; i++) g.plain(r.pick(['#e8e8e0', '#202020', '#c8b890']), 0.7).cbox(r.range(-0.9, 0.9), 0.79, r.range(-6.4, -5.7), 0.2, 0.02 + r() * 0.05, 0.15);
      k.chair(0, -7.3, S, null, 'officechair'); k.chair(0.9, -4.4, N - 0.6, null, 'officechair');
      for (const s of [-1, 1]) for (let z = -8.3; z < -2.5; z += 1.5) k.m(s < 0 ? 'aztec' : 'drawers', s * 4.4, 0, z, s < 0 ? E : W);
      k.win(0, 2, -9.3, 4, 1.6, S, '#80a0ff', { cols: 4, e: 0.8 });
      k.m('chand', 0, 2.7, -5.5, 0, 1);
      k.decal(k.atlas.rug(0), 0, 0.01, -3.5, 3, 4);
    }
    // heavy door frame
    g.set('metal', '#505458').box(-1.3, 2.6, -0.2, 1.3, 3.6, 0.7, ''); g.glow('#ff3020', 4).cbox(1.6, 1.4, 0.72, 0.15, 0.2, 0.05);
    k.door(0, 8.3, N, { w: 1.6, double: true });
    k.vista = { pos: [2.5, 1.8, -1.5], at: [-0.5, 1.1, -6.5] };
  },

  arcade(k) {
    const { g, r, v } = k, mem = v === 'memory'; k.amb = 'arcade'; k.music = mem ? 'sad' : 'tense';
    k.look = { env: 'night', envI: 0.1, bg: '#05060c', fog: ['#101838', 0.045], bake: 3, refl: 0, reflK: 0.7, rim: ['#4080ff', 0.7], fill: ['#6080ff', 0.16], amb: '#4050a0', ambI: 0.4, grade: { bloom: 0.12, sat: mem ? 0.8 : 1.15, contrast: 1.08, vig: 0.5, lift: mem ? [0.02, 0.02, 0.05] : [0, 0, 0.01] } };
    k.shell({ floor: ['polish', '#25252c'], wall: ['concrete', '#3a3a48'], ceil: ['concrete', '#202028'], areas: [k.L.areas[0]], join: [[-1.3, -20, 1.3, -11]] });
    k.shell({ floor: ['osb', '#a09080'], wall: ['osb', '#b0a090'], ceil: ['osb', '#706860'], h: 2.8, pad: 0.2, areas: [[-1.4, -30, 1.4, -12.5], [-4.5, -29.5, -1, -26.5]], skip: e => e.z > -12.4 && e.ry === N });
    g.set('concrete', '#3a3a48').box(-1.7, 2.8, -12.4, 1.7, 4, -12.3, '');
    k.h = 4;
    let i = 0;
    const cab = (x, z, ry) => { k.m('arcade', x, 0, z, ry, 1, { tint: ['#ffffff', '#ffc0c0', '#c0ffc0', '#ffe0a0'][i % 4] }); if (i % 3 === 0) k.lamp(x + Math.sin(ry) * 0.9, 1.5, z + Math.cos(ry) * 0.9, NEON[i % 8], 3.5, 5); i++; };
    const step = k.d ? 0.85 : 1.6;
    for (let z = -8.5; z < 5; z += step) { cab(-4.7, z, E); cab(4.7, z, W); }
    for (let z = -5.5; z < 2; z += step) { cab(-0.3, z, W); cab(0.3, z, E); }
    k.neon('WIZARD\'S CASTLE', '#ff3030', -4.3, 3.1, -12.2, 0.8, S); k.neon('TANK WAR EUROPA', '#30a0ff', 4.3, 3.1, -12.2, 0.7, S);
    for (let j = 0; j < 6; j++) k.sign(k.atlas.game(j), j < 3 ? -7.28 : 7.28, 2.6, -8 + (j % 3) * 5, 2.4, 1.8, j < 3 ? E : W, 1.5);
    for (let z = -10; z <= 6; z += 4) k.strip(-7, 3.95, z, 7, z, z % 8 ? '#ff30a0' : '#30a0ff', 3);
    // holograms overhead
    const castle = new THREE.Group(); k.add(castle, -2.4, 2.9, -3);
    const hm = holoMat('#ff4030', 1.4, { freq: 80 });
    for (const [x, z, h] of [[0, 0, 0.7], [0.4, 0.3, 0.5], [-0.4, 0.3, 0.5], [0.4, -0.3, 0.5], [-0.4, -0.3, 0.5]]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, h, 8), hm); m.position.set(x, 0, z); castle.add(m); const c = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.25, 8), hm); c.position.set(x, h / 2 + 0.12, z); castle.add(c); }
    const city = new THREE.Group(); k.add(city, 2.4, 2.7, 0); const hm2 = holoMat('#ffc040', 1.2, { freq: 80 });
    for (let j = 0; j < 14; j++) { const h = r.range(0.2, 0.9), m = new THREE.Mesh(new THREE.BoxGeometry(0.12, h, 0.12), hm2); m.position.set(r.range(-0.6, 0.6), h / 2, r.range(-0.6, 0.6)); city.add(m); }
    const ball = k.holo(new THREE.SphereGeometry(0.6, 16, 12), '#ff8020', 2.4, 3, -8, 1.5);
    k.tick(t => { castle.rotation.y = t * 0.5; city.rotation.y = -t * 0.3; ball.scale.setScalar(0.8 + 0.3 * Math.sin(t * 2)); });
    k.lamp(-2.4, 2.8, -3, '#ff4030', 3, 6); k.lamp(2.4, 2.8, 0, '#ffc040', 3, 6);
    // back hall
    for (let z = -14; z > -30; z -= 5) k.panelLight(0, 2.8, z, 0.3, 1.2, '#d0ffe0', 2.5, 6, 2);
    for (const z of [-16, -20, -24]) { k.door(-1.6, z, E, { mat: 'planks', c: '#c0b0a0' }); k.door(1.6, z - 2, W, { mat: 'planks', c: '#c0b0a0' }); }
    k.door(0, -30.2, S, { mat: 'planks', c: '#c0b0a0' });
    const greece = k.atlas.cell('gr', 128, 180, (c, w, h) => { c.fillStyle = '#2a70c0'; c.fillRect(0, 0, w, h); c.fillStyle = '#f4f4f0'; for (let j = 0; j < 8; j++) c.fillRect(10 + (j % 4) * 28, 90 + (j >> 2) * 25 - (j % 2) * 8, 24, 24); c.fillStyle = '#1040a0'; c.beginPath(); c.arc(60, 90, 16, Math.PI, 0); c.fill(); c.fillStyle = '#fff'; c.font = 'bold 20px sans-serif'; c.fillText('GREECE', 22, 30); });
    k.sign(greece, 1.58, 1.6, -16, 0.7, 1, W, 0.2);
    k.win(-4.7, 1.5, -28, 1.4, 1.1, E, '#8090c0', { e: 0.6 });
    k.crates(-3.5, -29, 4, 0.5); g.plain('#c08020', 0.5); for (let j = 0; j < 5; j++) g.cable([-4.6, 0.05, -29 + j * 0.4], [-2, 0.05 + r() * 0.1, -27 - r()], -0.2, 0.015);
    k.lamp(-3, 2.3, -28, '#8090c0', 2, 5);
    k.vista = { pos: [2.5, 1.9, 7], at: [-1, 1.6, -6] };
  },

  alley(k) {
    const { g, r, v } = k, ist = v === 'istanbul' || v === 'dark', dark = v === 'dark', sum = v === 'summer', rain = v === 'rain' || v === 'istanbul';
    k.amb = rain ? 'rain' : sum ? 'summer' : 'alley'; k.music = sum ? 'eerie' : dark || v === 'rain' ? 'tense' : ist ? 'istanbul' : 'tense';
    k.look = sum ? { env: 'day', envI: 0.7, bg: '#c8b890', fog: ['#c8b088', 0.02], sun: ['#ffd8a0', 3, [0.12, 1, 0.6]], ambI: 0.8, grade: { sat: 0.7, gain: [1.1, 1.0, 0.85], bloom: 0.1, vig: 0.55 } }
      : ist ? nightLook({ fog: ['#1c2028', dark ? 0.05 : 0.03], envI: dark ? 0.04 : 0.1, rim: ['#ffb060', 0.4], wet: 1 }) : nightLook({ fog: ['#1a1c24', 0.035] });
    if (sum) k.sky('atmos', { top: '#7090b0', hor: '#e0d0b0', sun: '#ffe0b0', dir: [0.3, 1, 0.4], p: [0.3, 0.3, 0, 0] }); else k.sky('atmos', { ...CHIBA_SKY, k: ist ? 0.15 : 0.4 });
    if (rain) k.weather('rain', 2500, '#90a0c0', 18); else if (!sum && !dark) k.weather('rain', 600, '#8090b0', 18);
    g.set(ist ? 'cobble' : 'asphalt', ist ? '#a0a0a0' : '#505058').floor(-4, -45, 4, 25);
    for (const s of [-1, 1]) {
      let z = 22;
      while (z > -42) {
        const w = r.range(6, 10), h = r.range(10, 18), mat = ist ? r.pick(['stone', 'byz', 'plaster', 'peel']) : sum ? 'brick' : r.pick(['grime', 'concrete', 'brick', 'corr']);
        const c = ['concrete', 'plaster', 'corr'].includes(mat) ? r.pick(ist ? ['#a08a70', '#8a8070', '#907060'] : ['#5a5c60', '#6a645c']) : '#c0c0c0';
        k.on(s * 2.9, z - w / 2, s > 0 ? W : E, g => {
          g.set(mat, c).box(-w / 2, 0, -6, w / 2, h, 0, 'yz', { seg: 2.5 });
          for (let y = 4; y < h - 1; y += 3.2) for (let x = -w / 2 + 1.5; x < w / 2 - 1; x += 2.8) { const o = r.int(0, 50); g.plain('#151515').box(x - 0.6, y - 0.8, 0, x + 0.6, y + 0.8, 0.05, 'z'); g.set('win', '#ffc080', { e: 1, r: dark ? 0.1 : 0.3, w: r() * 9 }).panel(x, y, 0.06, 1.05, 1.45, 0, [o, o, o + 1, o + 1]); if (ist && r() < 0.3) g.set('wood', '#a08060').box(x - 1, y - 1.1, 0, x + 1, y + 1, 0.7, 'z'); }
          g.plain('#3a3a3a', 0.5, 0.7).cyl(-w / 2 + 0.3, 0, 0.12, 0.06, h, 8);
          if (!ist && !sum && r() < 0.6) k.sign(k.atlas.tags(r.int(0, 3)), r.range(-1, 1), 1.4, 0.02, 2.4, 1.2, 0, 0, { cut: true });
        });
        z -= w;
      }
    }
    g.set(ist ? 'stone' : 'brick', '#a0a0a0').box(-4, 0, -44, 4, 16, -42, 'y').box(-4, 0, 22, 4, 16, 24, 'y');
    // dumpster and crates on blockers
    g.set('metal', '#2a4a3a').box(1.5, 0.1, -6, 2.8, 1.4, -4, ''); g.plain('#151515').box(1.45, 1.4, -6.05, 2.85, 1.48, -3.95, '');
    k.m('barrel', -2.2, 0, -17.4); k.m('barrel', -2.1, 0, -16.6); k.m('crate', -2.2, 0.88, -17.2, 1.4);
    k.door(2.9, -14, W, { c: ist ? '#a08060' : '#4a5058', mat: ist ? 'wood' : 'metal' });
    k.win(-2.9, 2.6, -5, 1.3, 1.2, E, '#ffd090', { e: 1.2 });
    for (let z = 8; z > -32; z -= 9) {
      const s = (z / 9 | 0) % 2 ? 1 : -1, c = ist ? '#ffa850' : r.pick(['#ffb070', '#80c0ff', '#ff4060']);
      if (dark) continue;
      g.glow(c, 6).cbox(s * 2.6, 3.6, z, 0.3, 0.12, 0.3, ''); g.plain('#222').box(Math.min(s * 2.6, s * 2.9), 3.72, z - 0.03, Math.max(s * 2.6, s * 2.9), 3.78, z + 0.03, '');
      if (!sum) { k.lamp(s * 1.8, 3.3, z, c, 5, 10); k.shaft(s * 2.5, 3.6, z, c, 1.8, 3.6, 0.12); }
    }
    if (dark) { k.lamp(0, 4, 6, '#6070a0', 2, 12); k.lamp(0, 4, -24, '#6070a0', 2, 12); k.lamp(0, 4, -10, '#6070a0', 1.2, 12); }
    for (let z = 10; z > -40; z -= 6) g.plain('#0a0a0a').cable([-2.9, 6 + r() * 2, z], [2.9, 6 + r() * 2, z - 2], 0.6);
    k.trash(2.4, 4); k.trash(-2.4, -10); k.trash(2.4, -24); k.m('bin', -2.5, 0, 2, E);
    if (!ist && !sum) { k.m('arcade', -2.3, 0, -8.5, 1.2, 1, { e: 0, rz: 0.15 }); k.neon('寿司', '#ff4020', 2.8, 3, 0, 1.4, W, { vert: true, light: 3 }); k.steam.push([1, 0, -12]); }
    if (ist && !dark) { k.m('sedan', 0, 0, -36, 0.1); for (let i = 0; i < 4; i++) k.m('statue', -2.3, 0.3 + (i % 2) * 0.5, -24 - i * 0.8, 0, 0.6, { rx: 1.57, tint: '#909090' }); k.boxSign('BAHARAT', '#fff', '#1a5a3a', -2.8, 3.2, -20, 0.6, E, { light: 2, lc: '#60ff90' }); }
    if (sum) { const n = k.obj('nest', -2.6, 2.9, -5, E, 1.1); k.spots.nest = n; }
    k.spots.spot = [0.5, 0, -14];
    k.vista = { pos: [1, 1.7, 9], at: [0, 2, -15] };
  },

  coffin(k) {
    const { g, r } = k; k.amb = 'hum'; k.music = 'chiba';
    k.look = roomLook({ env: 'hall', envI: 0.2, bake: 2, fog: ['#1a2018', 0.025], rim: ['#c0ffc0', 0.3], fill: ['#e0ffe0', 0.15] });
    g.set('grass', '#2e5a30').floor(-9, -9, 9, 9); g.set('concrete', '#505050').ceil(-9, -9, 9, 9, 10);
    g.set('ybrick').room(-8.6, 0, -8.6, 8.6, 10, 7.5);
    // six tiers of coffins on three sides
    const tiers = k.d ? 6 : 4;
    for (let t = 0; t < tiers; t++) for (let i = 0; i < 10; i++) {
      const o = -6.3 + i * 1.4, y = t * 1.45, tint = r() < 0.1 ? '#d8d0b0' : '#ffffff';
      const tn = tint === '#ffffff' ? '#b8b4a8' : '#a09878'; k.m('coffin', o, y, -7.1, S, 1, { tint: tn });
      if (i < 9) { k.m('coffin', -7.1, y, o + 0.7, E, 1, { tint: tn }); k.m('coffin', 7.1, y, o + 0.7, W, 1, { tint: tn }); }
      if (r() < 0.15) g.glow(r.pick(['#ffd090', '#90c0ff', '#ff90c0']), 1.5).cbox(o, y + 0.4, -5.7, 0.6, 0.5, 0.02);
    }
    // catwalks and ladders
    g.plain('#6a6e70', 0.5, 0.8);
    for (let t = 1; t < tiers; t++) { const y = t * 1.45; g.box(-5.8, y - 0.05, -5.8, 5.8, y, -5.3, ''); g.rod([-5.8, y + 0.9, -5.3], [5.8, y + 0.9, -5.3], 0.02); }
    for (const x of [-5.6, 5.6]) { g.rod([x, 0, -2.3], [x, 8.5, -2.3], 0.025).rod([x, 0, -1.7], [x, 8.5, -1.7], 0.025); for (let y = 0.3; y < 8.5; y += 0.35) g.rod([x, y, -2.3], [x, y, -1.7], 0.015, 4); }
    k.boxSign('92', '#000', '#e0c020', 0, 1.38, -5.55, 0.22, S, { w: 128, e: 1 });
    // round desk
    g.plain('#c8c0a8', 0.4).lathe(0, 0, 0, [[1.25, 0], [1.25, 1.05], [1.35, 1.05], [1.35, 1.12], [0.9, 1.12], [0.9, 0]], 28, { a0: -Math.PI * 0.3, a1: Math.PI * 1.3 });
    k.m('tv2', 0.6, 1.12, 0.8, N + 0.6);
    for (const [x, z] of [[-3, -3], [3, -3], [-3, 3], [3, 3], [0, 0]]) { k.panelLight(x, 9.9, z, 2, 0.4, '#e0ffe8', 0, 1); k.lamp(x, 5, z, '#e0ffe8', 3, 14, { f: 0.08 }); }
    k.lamp(0, 2.5, 1.5, '#ffd8a0', 3, 6);
    k.boxSign('CHEAP HOTEL', '#202020', '#e8d040', 0, 3.2, 7.35, 0.8, N, { light: 2, lc: '#ffe080' });
    k.door(0, 7.5, N, { w: 2, double: true, c: '#707880' });
    k.steam.push([3, 0, 4]);
    k.vista = { pos: [4, 1.5, 6.5], at: [-1, 3.5, -5] };
  },

  capsule(k) {
    const { g } = k, dark = k.v === 'dark'; k.amb = 'hum'; k.music = 'sad';
    k.look = roomLook({ env: 'studio', envI: dark ? 0.03 : 0.25, rim: [dark ? '#6080ff' : '#ffffff', 0.4], fill: [dark ? '#6070c0' : '#ffffff', dark ? 0.1 : 0.15], fog: null });
    k.shell({ floor: ['fabric', '#8a8078'], wall: ['plaster', '#b8b4a8'], ceil: ['plaster', '#b0aca0'], pad: 0.25, h: 2.0 });
    g.set('fabric', '#6a7088').box(-1.1, 0, -2.4, 1.1, 0.18, 0.6, 'y');
    g.set('fabric', '#d0c8c0').box(-0.5, 0.18, -2.3, 0.5, 0.3, -1.95, 'y');
    k.seat(0, -1.6, -0.3); k.seat(0.3, -1, -0.3);
    for (let z = -2; z <= 2; z += 1) g.plain('#b8b4a8', 0.4).box(-1.15, 0, z - 0.02, -1.13, 2, z + 0.02, '').box(1.13, 0, z - 0.02, 1.15, 2, z + 0.02, '');
    k.panelLight(0, 2, -0.5, 0.3, 1.6, dark ? '#4060c0' : '#fff4e0', dark ? 0.8 : 1.4, 5, dark ? 0.6 : 2.5);
    g.plain('#222', 0.4).box(-1.15, 0.9, 0.05, -1.08, 1.25, 0.35, 'x'); g.glow('#40ff80', 3).box(-1.08, 1.15, 0.12, -1.07, 1.2, 0.28, '');
    k.m('module', 0.85, 0, -0.6, W, 0.45); g.chrome().cyl(0.85, 0.36, -0.6, 0.05, 0.25, 10);
    k.sign(k.atlas.data(0, '#60a0ff'), 0, 1.3, -2.43, 0.8, 0.5, S, dark ? 1.5 : 1); k.lamp(0, 1.3, -1.8, '#60a0ff', dark ? 1.5 : 0.8, 4);
    k.door(0, 2.45, N, { w: 1.2, h: 1.7, c: '#c8c4b8', mat: 'plain' });
    k.camAreas = [[-1.05, -2.35, 1.05, 2.35]];
    k.vista = { pos: [0.6, 1.5, 2.2], at: [0, 0.8, -1.6] };
  },

  dome(k) {
    const { g, r } = k; k.amb = 'crowd'; k.music = 'tense'; k.open = false; k.h = 14;
    k.look = { env: 'night', envI: 0.08, bg: '#08080a', fog: ['#141018', 0.02], bake: 3, rim: ['#ff5070', 0.6], fill: ['#a0a0c0', 0.14], amb: '#605870', ambI: 0.4, grade: { bloom: 0.1, contrast: 1.08, vig: 0.45 } };
    g.set('cfloor', '#5a5a5e').disc(0, 0, 0, 26, 48);
    const prof = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI / 2; prof.push([Math.max(0.01, Math.cos(a) * 26), Math.sin(a) * 18]); }
    g.set('fabric', '#8a8890').lathe(0, 0, 0, prof, 48, { inside: true, uvs: 3 });
    g.plain('#2a2a30', 0.6); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; g.tube(prof.map(([rr, y]) => [Math.cos(a) * rr * 0.995, y * 0.995, Math.sin(a) * rr * 0.995]), 0.08, 4); }
    // ring
    g.plain('#1a1a20', 0.5).cyl(0, 0, 0, 4.4, 0.9, 40); g.set('fabric', '#b0a8a0').disc(0, 0.91, 0, 4.3, 40);
    g.glow('#ff3050', 4).lathe(0, 0.7, 0, [[4.42, 0], [4.42, 0.08]], 40);
    k.lift(-4, -4, 4, 4, 0.9);
    // tiers around the outside
    for (let t = 0; t < 7; t++) { const r0 = 17 + t * 1.1, y = 0.5 + t * 0.55; g.set('concrete', '#4a4a50').lathe(0, 0, 0, [[r0, y - 0.55], [r0, y], [r0 + 1.1, y]], 48, { inside: true, a0: Math.PI * 0.58, a1: Math.PI * 2.42 }); }
    // seated silhouettes
    const n = k.d ? 260 : 60;
    for (let i = 0; i < n; i++) { const t = r.int(0, 6), a = r.range(Math.PI * 0.6, Math.PI * 2.4), rr = 17.5 + t * 1.1, y = 0.5 + t * 0.55; g.plain(r.pick(['#2a2a30', '#3a3030', '#30383a', '#4a4040']), 0.9).cbox(Math.cos(a) * rr, y, Math.sin(a) * rr, 0.45, 0.75, 0.35); g.plain('#8a6a58', 0.8).cbox(Math.cos(a) * rr, y + 0.78, Math.sin(a) * rr, 0.2, 0.24, 0.2); }
    for (const b of k.L.blocks.slice(1)) { g.set('concrete', '#606068').cyl(b[0], 0, b[1], 0.55, 16, 12); g.glow('#ffb060', 3).lathe(b[0], 3, b[1], [[0.57, 0], [0.57, 0.1]], 12); k.lamp(b[0] * 0.9, 3, b[1] * 0.9, '#ffb060', 3, 9); }
    for (const x of [-3, 0, 3]) { k.m('stall', x, 0, -15.8 + Math.abs(x) * 0.15, -x * 0.06); k.steam.push([x, 1.3, -15.5]); }
    k.lamp(0, 2.5, -14, '#ff9040', 5, 10);
    k.lamp(0, 6, 0, '#ffe8e0', 7, 20, { f: 0.06 }); for (let i = 0; i < 8; i++) { const a = i * 0.785; k.lamp(Math.cos(a) * 18, 8, Math.sin(a) * 18, i % 2 ? '#ff4060' : '#4060ff', 6, 22, { f: 0.03, noReal: true }); } k.lamp(-6, 5, 4, '#ff3050', 6, 16, { f: 0.08 }); k.lamp(6, 5, -4, '#3080ff', 6, 16, { f: 0.08 });
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.78; const s = k.shaft(Math.cos(a) * 5, 13, Math.sin(a) * 5, '#fff0e0', 3, 13, 0.1); if (s) s.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(-s.position.x, -13, -s.position.z).normalize()); }
    k.neon("SAMMI'S", '#ff3050', 0, 5, -16.5, 1.4, S, { light: 0 });
    g.glow('#ffd8a0', 1.5).box(-1.5, 0, 25.5, 1.5, 3, 25.6, '');
    k.vista = { pos: [8, 3, 13], at: [0, 5, 0] };
  },

  port(k) {
    const { g, r } = k; k.amb = 'port'; k.music = 'sad'; k.open = true;
    k.look = { env: 'dawn', envI: 0.55, bg: '#7a808c', fog: ['#7c828e', 0.012], sun: ['#ffc8a0', 1.3, [1, 0.25, -0.4]], wet: 0.7, refl: 0, reflK: 0.8, bake: 2, rim: ['#ffc8a0', 0.4], fill: ['#b0b8d0', 0.12], ambI: 0.8, shadowR: 20, grade: { sat: 0.75, bloom: 0.06, contrast: 1.02 } };
    k.sky('atmos', { top: '#5a6478', hor: '#b8a8a4', bot: '#50555e', sun: '#ffb080', dir: [1, 0.08, -0.4], p: [0.65, 0.2, 0.05, 0] });
    g.set('asphalt', '#5a5a5e').floor(-80, -80, 12, 80); g.set('concrete', '#606060').box(11.5, -4, -80, 12, 0.02, 80, '');
    k.water(12, -600, 600, 600, -1.5, '#10161c', { wave: 0.35, scale: 0.5 });
    // chain link fence with a gap at the dock
    const f = k.atlas.fence();
    for (let z = -40; z < 40; z += 3) { if (z > -19 && z < -13) continue; k.sign(f, 10.3, 1.3, z + 1.5, 3, 2.6, W, 0, { cut: true }); g.plain('#6a6e72', 0.5, 0.8).cyl(10.3, 0, z, 0.04, 2.7, 6); }
    g.plain('#6a6e72', 0.5, 0.8).rod([10.3, 2.6, -13], [10.3, 2.6, 40], 0.03).rod([10.3, 2.6, -40], [10.3, 2.6, -19], 0.03);
    const cont = (x, y, z, c, ry = 0) => { g.push(x, y, z, ry); g.set('corr', c).box(-1.25, 0, -3, 1.25, 2.6, 3, 'y'); g.plain('#222', 0.6, 0.5).box(-1.27, 0, -3.02, 1.27, 0.12, 3.02, 'y').box(-1.27, 2.5, -3.02, 1.27, 2.62, 3.02, ''); g.pop(); };
    const CC = ['#7a2a20', '#20406a', '#3a5a3a', '#8a6a20', '#5a5a5a'];
    cont(-7.75, 0, -7, CC[0]); cont(-7.75, 0, 7, CC[1]); cont(-7.75, 2.6, 7, CC[3]);
    for (let i = 0; i < 24; i++) cont(-14 - (i % 4) * 2.8, ((i / 12) | 0) * 2.6 + (i % 3 === 0 ? 0 : 0), -30 + ((i / 4 | 0) % 3) * 14 + (i % 2) * 6.5, r.pick(CC));
    // cranes
    for (const z of [-45, 30]) { g.plain('#8a3a20', 0.6, 0.4); for (const dx of [-4, 4]) for (const dz of [-4, 4]) g.cbox(4 + dx, 0, z + dz, 0.8, 30, 0.8); g.cbox(14, 30, z, 50, 2, 3, ''); g.cbox(4, 32, z, 2, 12, 2); g.rod([4, 44, z], [38, 32, z], 0.15); g.glow('#ff2010', 8, 0.5).cbox(4, 44, z, 0.6, 0.6, 0.6); }
    for (const z of [-10, 10]) { g.plain('#444', 0.5, 0.8).cyl(-4, 0, z + 8, 0.12, 12, 8); g.glow('#e0f0ff', 8).cbox(-4, 12, z + 8, 1.5, 0.4, 0.6, ''); k.lamp(-4, 8, z + 6, '#d0e0ff', 8, 25, { f: 0.04 }); }
    // pier and hovercraft
    g.set('planks').box(12, -0.2, -18, 22, 0, -14, '');
    const hv = k.obj('hover', 28, -1.6, -16, 0.2, 1.1); k.tick(t => { hv.position.y = -1.6 + Math.sin(t) * 0.08; });
    for (let i = 0; i < 40; i++) g.plain('#e8e8e8', 0.8).cbox(r.range(14, 80), -1.55, r.range(-60, 60), r.range(0.2, 0.8), 0.15, r.range(0.2, 0.6));
    for (let i = 0; i < 8; i++) { const gl = k.obj('gull', 0, 0, 0, 0, 1.2), ph = i * 0.8, R = 10 + i * 2; k.tick(t => { const a = t * 0.3 + ph; gl.position.set(25 + Math.cos(a) * R, 10 + i + Math.sin(t + i), -10 + Math.sin(a) * R); gl.rotation.y = -a; gl.rotation.z = 0.3; }); }
    arcology(k, -300, -150, 1.3, '#2a2e36'); arcology(k, -260, 120, 1, '#2a2e36'); k.skyline(-150, 0, 60, 200, 25, { a0: 1.8, a1: 4.4, c: '#3a3e46', on: 0.2 });
    k.vista = { pos: [-4, 2.5, 14], at: [15, 3, -16] };
  },
};
