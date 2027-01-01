// Original procedural models. Machines face +x; the output chute is at z = +0.5.
import * as THREE from 'three';
import { Kit, rng, shared } from './geo.js';
import { ITEMS } from './data.js';

export const C = {
  cream: '#efe6d2', white: '#f7f4ec', orange: '#f2762e', red: '#d8402f', teal: '#1f8a8a', tealD: '#17606a',
  navy: '#2c3e5c', dark: '#353a44', darker: '#23262d', steel: '#9aa5b1', steelD: '#66707c', yellow: '#f5b82e',
  concrete: '#b9b2a6', concreteD: '#8f897f', rubber: '#2a2b30', hot: '#ff8a2a', cyan: '#5fe3ff', brass: '#d6a04a',
};
const PI = Math.PI;

function plinth(k, trim = C.orange) {
  k.matte().box(1.9, 0.14, 1.9, 0, 0, 0, C.concreteD, 0.05);
  k.box(1.74, 0.06, 1.74, 0, 0.13, 0, C.concrete, 0.02);
  k.paint();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.26, 0.05, 0.26, sx * 0.78, 0.16, sz * 0.78, trim, 0);
}
function chute(k, color = C.dark) {
  k.paint().box(0.5, 0.42, 0.62, 0.72, 0.16, 0.5, color, 0.05);
  k.matte().box(0.06, 0.26, 0.46, 0.96, 0.2, 0.5, '#111216', 0);
  k.paint().box(0.52, 0.07, 0.66, 0.72, 0.56, 0.5, C.yellow, 0.02);
  for (let i = 0; i < 3; i++) k.cbox(0.08, 0.075, 0.2, 0.56 + i * 0.16, 0.6, 0.5, C.darker, 0, 0.5, 0);
}
function hazard(k, x, y, z, len, ry = 0, n = 5) {
  k.push(x, y, z, ry);
  k.paint().box(len, 0.1, 0.04, 0, 0, 0, C.yellow, 0);
  for (let i = 0; i < n; i++) k.cbox(len / n / 2, 0.1, 0.05, -len / 2 + (i + 0.5) * (len / n), 0.05, 0, C.darker, 0, 0, 0.5);
  k.pop();
}
function vents(k, x, y, z, w, n, ry = 0) {
  k.push(x, y, z, ry).matte();
  for (let i = 0; i < n; i++) k.box(w, 0.035, 0.04, 0, i * 0.08, 0, C.darker, 0);
  k.pop().paint();
}
function lamp(k, x, y, z, color = C.hot) {
  k.metal().cyl(0.05, 0.06, 0.08, x, y, z, C.dark, 6);
  k.glow(2.2).ball(0.07, x, y + 0.12, z, color, 1, 1, 1, 0);
  k.paint();
}

// Each model: { body, parts: [{ geo, at:[x,y,z], anim }], smoke: [[x,y,z]], top }
const builders = {
  drill() {
    const k = new Kit(); k.ao = 0.8;
    k.matte();
    for (const sz of [-1, 1]) {
      k.box(1.8, 0.3, 0.4, 0, 0, sz * 0.72, C.rubber, 0.1);
      k.metal();
      for (let i = 0; i < 4; i++) k.ccyl(0.11, 0.44, -0.6 + i * 0.4, 0.15, sz * 0.72, C.steelD, 'z', 8);
      k.matte();
    }
    k.paint().box(1.6, 0.22, 1.5, 0, 0.28, 0, C.yellow, 0.06);
    k.box(0.7, 0.55, 0.8, -0.45, 0.48, -0.3, C.orange, 0.08);
    vents(k, -0.45, 0.62, -0.71, 0.45, 4);
    k.box(0.5, 0.4, 0.5, -0.5, 0.48, 0.45, C.cream, 0.06);
    k.surf(0.15, 0.5).box(0.52, 0.16, 0.4, -0.5, 0.66, 0.45, '#27455e', 0.02);
    // Gantry
    k.paint();
    const top = [0.1, 2.35, -0.05];
    for (const [a, b] of [[-0.35, -0.6], [0.6, -0.6], [-0.2, 0.55], [0.6, 0.2]]) k.beam([a, 0.45, b], [top[0] + a * 0.25, top[1], top[2] + b * 0.25], 0.09, C.yellow);
    for (const y of [1.1, 1.7]) {
      const s = 1 - (y - 0.45) / 2.5;
      k.beam([0.1 - 0.45 * s, y, -0.6 * s], [0.1 + 0.5 * s, y, -0.6 * s], 0.06, C.orange);
      k.beam([0.1 + 0.5 * s, y, -0.6 * s], [0.1 + 0.5 * s, y, 0.3 * s], 0.06, C.orange);
      k.beam([0.1 - 0.45 * s, y, -0.6 * s], [0.1 - 0.3 * s, y, 0.55 * s], 0.06, C.orange);
    }
    k.box(0.5, 0.3, 0.5, 0.1, 2.25, -0.05, C.orange, 0.07);
    lamp(k, 0.1, 2.55, -0.05, '#ff4030');
    k.metal().cyl(0.07, 0.07, 0.6, -0.65, 1.0, -0.5, C.steelD, 8);
    chute(k);
    const bit = new Kit().metal();
    bit.cyl(0.09, 0.09, 1.9, 0, 0.3, 0, C.steel, 8);
    for (let i = 0; i < 7; i++) bit.cbox(0.5 - i * 0.0, 0.05, 0.16, 0, 0.15 + i * 0.13, 0, i % 2 ? C.brass : C.steel, 0.3, i * 0.9, 0);
    bit.cyl(0.24, 0.02, 0.3, 0, -0.1, 0, C.steelD, 8);
    bit.paint().cyl(0.2, 0.2, 0.25, 0, 1.3, 0, C.dark, 8);
    return { body: k.build(), top: 2.7, smoke: [[-0.65, 1.65, -0.5]], parts: [{ geo: bit.build(), at: [0.1, 0, -0.05], anim: 'drill' }] };
  },
  pump() {
    const k = new Kit(); k.ao = 0.8;
    plinth(k, '#8a5cd6');
    k.paint().box(1.5, 0.2, 0.7, 0, 0.18, -0.3, C.navy, 0.05);
    for (const s of [-1, 1]) {
      k.beam([-0.3, 0.35, -0.3 + s * 0.28], [0.05, 1.6, -0.3 + s * 0.08], 0.1, C.teal);
      k.beam([0.4, 0.35, -0.3 + s * 0.28], [0.05, 1.6, -0.3 + s * 0.08], 0.1, C.teal);
    }
    k.box(0.45, 0.45, 0.5, -0.6, 0.38, -0.3, C.orange, 0.06);
    k.metal().cyl(0.1, 0.12, 0.5, 0.72, 0.18, -0.3, C.steelD, 8);
    k.paint().cyl(0.36, 0.36, 0.7, -0.4, 0.18, 0.5, C.cream, 14);
    k.cyl(0.37, 0.37, 0.14, -0.4, 0.5, 0.5, '#7b4fc9', 14);
    k.ball(0.36, -0.4, 0.88, 0.5, C.cream, 1, 0.4, 1);
    k.metal().pipe([[0.72, 0.5, -0.3], [0.5, 0.5, 0.1], [-0.1, 0.5, 0.4]], 0.06, C.steel);
    chute(k);
    const arm = new Kit().paint();
    arm.cbox(1.6, 0.16, 0.16, 0, 0, 0, C.yellow, 0, 0, 0, 0.03);
    arm.prism([[0.7, 0.25], [0.95, 0.15], [1.0, -0.15], [0.9, -0.4], [0.75, -0.35]], 0.24, 0, 0, 0, C.orange, 0.03);
    arm.cbox(0.4, 0.4, 0.36, -0.75, -0.1, 0, C.dark, 0, 0, 0, 0.06);
    return { body: k.build(), top: 2.1, smoke: [], parts: [{ geo: arm.build(), at: [0.05, 1.62, -0.3], anim: 'nod' }] };
  },
  smelter() {
    const k = new Kit(); k.ao = 0.8;
    plinth(k);
    k.matte().cyl(0.62, 0.78, 1.0, -0.15, 0.18, -0.1, '#a8553c', 14);
    k.paint().cyl(0.8, 0.8, 0.12, -0.15, 0.3, -0.1, C.dark, 14).cyl(0.7, 0.72, 0.12, -0.15, 0.85, -0.1, C.dark, 14);
    k.metal().lathe([[0.66, 0], [0.6, 0.15], [0.4, 0.35], [0.25, 0.42], [0, 0.42]], -0.15, 1.18, -0.1, C.steelD, 14);
    // twin stacks
    for (const [x, z, h] of [[-0.55, -0.55, 2.3], [-0.1, -0.62, 1.9]]) {
      k.paint().cyl(0.15, 0.2, h, x, 0.18, z, C.cream, 10);
      k.cyl(0.165, 0.17, 0.22, x, h - 0.35, z, C.red, 10);
      k.metal().cyl(0.19, 0.19, 0.1, x, h + 0.14, z, C.dark, 10);
      k.glow(1.6).cyl(0.12, 0.12, 0.02, x, h + 0.24, z, C.hot, 8);
    }
    // furnace mouths
    for (const ry of [0, PI / 2, PI]) {
      k.push(-0.15, 0, -0.1, ry);
      k.paint().box(0.3, 0.5, 0.56, 0.68, 0.36, 0, C.dark, 0.05);
      k.glow(2.6).box(0.04, 0.28, 0.38, 0.83, 0.45, 0, C.hot, 0);
      k.paint();
      for (let i = -1; i <= 1; i++) k.box(0.06, 0.3, 0.03, 0.84, 0.44, i * 0.11, C.darker, 0);
      k.pop();
    }
    k.glow(2).torus(0.42, 0.04, -0.15, 1.53, -0.1, C.hot);
    k.metal().pipe([[0.2, 1.4, 0.2], [0.55, 1.3, 0.4], [0.65, 0.6, 0.5]], 0.08, C.brass);
    chute(k);
    return { body: k.build(), top: 2.6, smoke: [[-0.55, 2.6, -0.55], [-0.1, 2.2, -0.62]], parts: [], fire: [-0.15, 0.7, -0.1] };
  },
  generator() {
    const k = new Kit(); k.ao = 0.8;
    plinth(k, C.yellow);
    k.paint().box(1.5, 0.7, 1.0, 0, 0.18, 0.3, C.teal, 0.1);
    k.box(1.54, 0.12, 1.04, 0, 0.5, 0.3, C.cream, 0.03);
    vents(k, 0, 0.26, 0.81, 1.0, 3);
    // cooling stack
    k.matte().lathe([[0.5, 0], [0.4, 0.5], [0.33, 1.1], [0.36, 1.6], [0.42, 1.9], [0.36, 1.9], [0.3, 1.6]], -0.35, 0.18, -0.42, C.cream, 16);
    k.paint().lathe([[0.365, 1.55], [0.395, 1.72]], -0.35, 0.18, -0.42, C.red, 16);
    k.lathe([[0.4, 1.7], [0.37, 1.55]], -0.35, 0.18, -0.42, C.red, 16);
    k.glow(1.8).cyl(0.3, 0.3, 0.02, -0.35, 1.85, -0.42, C.hot, 12);
    // transformer coils
    for (let i = 0; i < 3; i++) {
      k.metal().cyl(0.05, 0.05, 0.5, 0.1 + i * 0.25, 0.88, 0.45, C.steel, 6);
      for (let j = 0; j < 3; j++) k.paint().cyl(0.1, 0.1, 0.05, 0.1 + i * 0.25, 0.98 + j * 0.12, 0.45, C.cream, 8);
      k.glow(2.4).ball(0.07, 0.1 + i * 0.25, 1.42, 0.45, C.cyan, 1, 1, 1, 0);
    }
    k.paint().box(0.5, 0.5, 0.5, 0.55, 0.18, -0.55, C.dark, 0.06);
    k.glow(2).box(0.3, 0.16, 0.04, 0.55, 0.36, -0.81, C.hot, 0);
    hazard(k, 0, 0.68, 0.81, 1.2);
    const fan = new Kit().metal();
    fan.cyl(0.08, 0.08, 0.1, 0, 0, 0, C.dark, 8);
    for (let i = 0; i < 5; i++) { fan.push(0, 0.05, 0, (i * PI * 2) / 5); fan.cbox(0.3, 0.02, 0.12, 0.18, 0, 0, C.steel, 0.4); fan.pop(); }
    k.paint().cyl(0.36, 0.38, 0.12, -0.38, 0.88, 0.3, C.dark, 14);
    return { body: k.build(), top: 2.2, smoke: [[-0.35, 2.15, -0.42]], steam: true, parts: [{ geo: fan.build(), at: [-0.38, 1.0, 0.3], anim: 'spin' }] };
  },
  assembler() {
    const k = new Kit(); k.ao = 0.8;
    plinth(k, C.teal);
    k.paint().box(1.6, 0.5, 1.6, 0, 0.18, 0, C.cream, 0.08);
    k.box(1.64, 0.12, 1.64, 0, 0.3, 0, C.teal, 0.03);
    k.metal().box(1.2, 0.05, 1.2, 0, 0.68, 0, C.steelD, 0.02);
    // open frame with corner posts and a back housing
    k.paint();
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.16, 0.85, 0.16, sx * 0.68, 0.66, sz * 0.68, C.orange, 0.04);
    for (const s of [-1, 1]) {
      k.box(1.56, 0.16, 0.2, 0, 1.45, s * 0.68, C.cream, 0.05);
      k.box(0.2, 0.16, 1.56, s * 0.68, 1.45, 0, C.cream, 0.05);
    }
    k.box(0.3, 0.14, 1.3, -0.1, 1.47, 0, C.teal, 0.04);
    k.box(0.36, 0.6, 1.0, -0.62, 0.68, 0, C.teal, 0.06);
    k.glow(1.8).box(0.04, 0.2, 0.6, -0.43, 0.95, 0, C.cyan, 0);
    k.glow(1.8).box(0.5, 0.14, 0.04, 0.2, 0.47, 0.81, '#7dffa8', 0);
    k.paint();
    lamp(k, -0.68, 1.6, -0.68, '#7dffa8');
    chute(k);
    const head = new Kit();
    head.paint().box(0.4, 0.26, 0.4, 0, -0.1, 0, C.yellow, 0.06);
    head.metal().cyl(0.06, 0.06, 0.4, 0, -0.5, 0, C.steel, 8);
    head.paint().box(0.34, 0.08, 0.34, 0, -0.56, 0, C.dark, 0.02);
    const gear = new Kit().metal();
    gearGeo(gear, 0.3, 0.08, 8, C.brass);
    return { body: k.build(), top: 1.9, smoke: [], spark: [-0.1, 0.85, 0], parts: [
      { geo: head.build(), at: [-0.1, 1.45, 0], anim: 'press' }, { geo: gear.build(), at: [-0.1, 0.76, 0], anim: 'spin' }] };
  },
  solar() {
    const k = new Kit(); k.ao = 0.5;
    k.matte().box(1.8, 0.08, 1.8, 0, 0, 0, C.concreteD, 0.03);
    for (const z of [-0.45, 0.45]) {
      k.metal();
      for (const x of [-0.55, 0.55]) k.box(0.07, 0.5, 0.07, x, 0.05, z, C.steel, 0);
      k.push(0, 0.6, z, 0, 0.42);
      k.paint().cbox(1.75, 0.05, 0.82, 0, 0, 0, C.cream);
      k.surf(0.18, 0.6);
      for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) k.cbox(0.26, 0.03, 0.24, -0.7 + i * 0.28, 0.03, -0.26 + j * 0.26, (i + j) % 2 ? '#1d3f7a' : '#24508f');
      k.pop();
    }
    return { body: k.build(), top: 1.1, smoke: [], parts: [] };
  },
  depot() {
    const k = new Kit(); k.ao = 0.6;
    plinth(k, C.yellow);
    k.paint().cyl(0.85, 0.92, 0.4, 0, 0.18, 0, C.navy, 8);
    k.cyl(0.86, 0.86, 0.08, 0, 0.56, 0, C.yellow, 8);
    k.matte().cyl(0.74, 0.74, 0.03, 0, 0.63, 0, C.dark, 16);
    k.paint().box(0.08, 0.02, 0.6, -0.2, 0.66, 0, C.white, 0).box(0.08, 0.02, 0.6, 0.2, 0.66, 0, C.white, 0).box(0.4, 0.02, 0.08, 0, 0.66, 0, C.white, 0);
    for (let i = 0; i < 4; i++) {
      k.push(0, 0, 0, (i * PI) / 2);
      k.matte().box(0.1, 0.24, 0.6, 0.86, 0.22, 0, '#111216', 0);
      k.glow(2).box(0.1, 0.05, 0.5, 0.86, 0.48, 0, C.cyan, 0);
      k.pop();
    }
    k.metal().cyl(0.03, 0.04, 1.3, -0.75, 0.18, -0.75, C.steel, 6);
    lamp(k, -0.75, 1.48, -0.75, C.cyan);
    return { body: k.build(), top: 1.8, smoke: [], parts: [{ geo: droneGeo(C.yellow, true), at: [0, 1.15, 0], anim: 'hover' }] };
  },
  refinery() {
    const k = new Kit(); k.ao = 0.8;
    plinth(k, C.yellow);
    const col = (x, z, r, h, c) => {
      k.metal().cyl(r, r, h, x, 0.18, z, c, 14);
      k.ball(r, x, h + 0.18, z, c, 1, 0.6, 1);
      for (let y = 0.7; y < h; y += 0.6) k.paint().cyl(r + 0.04, r + 0.04, 0.08, x, y, z, C.orange, 14);
    };
    col(-0.4, -0.4, 0.36, 2.5, '#c9ced4');
    col(0.4, -0.45, 0.26, 1.7, '#aeb6bf');
    k.paint().ccyl(0.34, 1.0, -0.3, 0.58, 0.48, C.yellow, 'x', 14);
    k.ball(0.34, -0.8, 0.58, 0.48, C.yellow, 0.4, 1, 1).ball(0.34, 0.2, 0.58, 0.48, C.yellow, 0.4, 1, 1);
    k.box(0.1, 0.3, 0.5, -0.6, 0.18, 0.48, C.dark, 0).box(0.1, 0.3, 0.5, 0, 0.18, 0.48, C.dark, 0);
    k.metal().pipe([[-0.4, 2.8, -0.4], [-0.1, 3.0, -0.4], [0.4, 2.6, -0.45], [0.4, 1.9, -0.45]], 0.07, C.steel);
    k.pipe([[0.4, 1.2, -0.2], [0.5, 1.1, 0.3], [0.65, 0.6, 0.5]], 0.07, C.brass);
    k.pipe([[-0.4, 1.0, -0.1], [-0.4, 1.05, 0.4], [-0.4, 0.85, 0.48]], 0.07, C.steel);
    // flare stack
    k.cyl(0.05, 0.07, 3.1, 0.78, 0.18, -0.78, C.steelD, 6);
    k.paint().cyl(0.08, 0.08, 0.2, 0.78, 3.0, -0.78, C.red, 6);
    k.glow(2).box(0.05, 0.5, 0.12, -0.04, 1.0, -0.4, C.hot, 0);
    chute(k);
    const fl = new Kit().glow(3);
    fl.lathe([[0, 0], [0.1, 0.08], [0.09, 0.2], [0, 0.45]], 0, 0, 0, '#ffa030', 8);
    return { body: k.build(), top: 3.2, smoke: [[0.78, 3.7, -0.78]], parts: [{ geo: fl.build(), at: [0.78, 3.25, -0.78], anim: 'flame' }] };
  },
  fabricator() {
    const k = new Kit(); k.ao = 0.8;
    plinth(k, '#8a5cd6');
    k.paint().box(1.7, 0.6, 1.7, 0, 0.18, 0, C.navy, 0.1);
    k.box(1.74, 0.1, 1.74, 0, 0.55, 0, C.orange, 0.03);
    k.prism([[-0.85, 0], [0.85, 0], [0.85, 0.9], [0.5, 1.35], [-0.5, 1.35], [-0.85, 0.9]], 0.5, 0, 0.75, -0.58, C.cream, 0.05);
    k.prism([[-0.85, 0], [-0.45, 0], [-0.45, 1.2], [-0.85, 0.8]], 1.0, 0, 0.75, 0.15, C.white, 0.04);
    k.box(1.2, 0.2, 1.5, -0.1, 2.05, -0.05, C.navy, 0.07);
    k.box(0.7, 0.25, 0.7, -0.2, 2.25, -0.2, C.orange, 0.07);
    k.glow(2.2).box(1.0, 0.06, 0.05, 0.1, 1.5, -0.31, '#c49bff', 0).box(1.0, 0.06, 0.05, 0.1, 1.2, -0.31, '#c49bff', 0);
    k.box(0.05, 0.5, 0.7, -0.43, 1.1, 0.2, C.cyan, 0);
    k.box(1.3, 0.08, 0.04, 0, 0.36, 0.86, '#c49bff', 0);
    k.metal().cyl(0.4, 0.45, 0.12, 0.2, 0.78, 0.2, C.steelD, 14);
    for (const x of [-0.5, 0.3]) k.cyl(0.1, 0.12, 0.5, x, 2.2, -0.6, C.steel, 8);
    lamp(k, -0.2, 2.5, -0.2, '#c49bff');
    chute(k, C.navy);
    const ring = new Kit();
    ring.glow(2.5).torus(0.36, 0.035, 0, 0, 0, '#c49bff', 'y', 20);
    ring.metal();
    for (let i = 0; i < 3; i++) { ring.push(0, 0, 0, (i * PI * 2) / 3); ring.cbox(0.12, 0.12, 0.12, 0.38, 0, 0, C.steel, 0, 0, 0, 0.02); ring.pop(); }
    const core = new Kit().metal();
    core.lathe([[0.26, 0], [0.14, 0.25], [0.1, 0.35], [0.18, 0.45], [0.18, 0.6], [0, 0.62]], 0, 0, 0, C.brass, 12);
    return { body: k.build(), top: 2.8, smoke: [[-0.5, 2.75, -0.6]], spark: [0.2, 1.3, 0.2], parts: [
      { geo: ring.build(), at: [0.2, 1.3, 0.2], anim: 'scan' }, { geo: core.build(), at: [0.2, 0.9, 0.2], anim: 'spin' }] };
  },
};

function gearGeo(k, r, h, teeth, color) {
  k.cyl(r * 0.8, r * 0.8, h, 0, 0, 0, color, 14);
  for (let i = 0; i < teeth; i++) { k.push(0, 0, 0, (i * PI * 2) / teeth); k.box(r * 0.3, h, r * 0.32, r * 0.88, 0, 0, color, 0); k.pop(); }
  k.cyl(r * 0.35, r * 0.35, h + 0.02, 0, -0.01, 0, C.darker, 10);
}

export function droneGeo(color, cargo = false) {
  const k = new Kit();
  k.paint().ball(0.24, 0, 0, 0, C.white, 1.2, 0.6, 1);
  k.box(0.3, 0.08, 0.3, 0, 0.08, 0, color, 0.03);
  k.surf(0.1, 0.6).ball(0.1, 0.24, 0, 0, '#1b2a3a', 1, 0.8, 1.2, 0);
  k.glow(2.5).ball(0.05, 0.31, 0, 0, C.cyan, 1, 1, 1, 0);
  for (let i = 0; i < 4; i++) {
    k.push(0, 0.04, 0, PI / 4 + (i * PI) / 2);
    k.paint().cbox(0.4, 0.05, 0.06, 0.25, 0, 0, color);
    k.torus(0.15, 0.025, 0.46, 0.03, 0, C.dark, 'y', 12);
    k.matte().cyl(0.13, 0.13, 0.01, 0.46, 0.03, 0, '#cfd8e0', 10);
    k.pop();
  }
  if (cargo) { k.paint().box(0.26, 0.22, 0.26, 0, -0.36, 0, C.orange, 0.03); k.box(0.27, 0.05, 0.27, 0, -0.27, 0, C.cream, 0); }
  return k.build();
}

const models = {};
export function machineModel(id) { return (models[id] ||= builders[id]()); }

// ---------------------------------------------------------------- items
export function itemGeo(i) {
  const { id, color } = ITEMS[i];
  const k = new Kit();
  switch (id) {
    case 'iron': case 'copper': case 'coal':
      k.surf(id === 'coal' ? 0.4 : 0.7, id === 'coal' ? 0.3 : 0.35);
      k.rock(0.15, 0, 0.1, 0, color, 1.1, 0.85, 1, 1).rock(0.1, 0.12, 0.07, 0.08, color, 1, 1, 1, 2).rock(0.09, -0.1, 0.07, -0.09, color, 1, 1, 1, 3);
      if (id !== 'coal') k.surf(0.3, 0.9).rock(0.07, 0.03, 0.2, 0.03, id === 'iron' ? '#d5e2ee' : '#ffb070', 1, 1, 1, 4);
      break;
    case 'quartz':
      k.surf(0.15, 0.2, 0.25);
      k.cyl(0, 0.09, 0.3, 0, 0.02, 0, color, 5);
      k.push(0.08, 0.02, 0.04, 0, 0, -0.5).cyl(0, 0.07, 0.22, 0, 0, 0, '#d7b8f0', 5).pop();
      k.push(-0.07, 0.02, -0.05, 0.4, 0.3, 0.5).cyl(0, 0.06, 0.2, 0, 0, 0, '#f4e8ff', 5).pop();
      break;
    case 'crude': case 'fuel':
      k.paint().cyl(0.14, 0.14, 0.3, 0, 0, 0, color, 10);
      k.metal().cyl(0.15, 0.15, 0.04, 0, 0.06, 0, C.dark, 10).cyl(0.15, 0.15, 0.04, 0, 0.2, 0, C.dark, 10);
      if (id === 'fuel') k.paint().cyl(0.145, 0.145, 0.08, 0, 0.11, 0, C.red, 10);
      else k.surf(0.1, 0.5).cyl(0.11, 0.11, 0.02, 0, 0.3, 0, '#1a1024', 10);
      break;
    case 'plate':
      k.metal();
      for (let j = 0; j < 3; j++) k.box(0.34, 0.05, 0.28, 0, j * 0.065, 0, j === 1 ? '#aab6c2' : color, 0.012, j * 0.12);
      break;
    case 'wire':
      k.surf(0.35, 0.8);
      for (let j = 0; j < 3; j++) k.torus(0.12, 0.04, 0, 0.05 + j * 0.07, 0, color, 'y', 10);
      break;
    case 'gear': k.metal(); gearGeo(k, 0.18, 0.1, 8, '#b8c2cc'); break;
    case 'circuit':
      k.paint().box(0.34, 0.05, 0.28, 0, 0.02, 0, color, 0.01);
      k.box(0.13, 0.05, 0.13, -0.04, 0.07, 0, C.darker, 0);
      k.metal().box(0.06, 0.03, 0.2, 0.11, 0.07, 0, C.brass, 0);
      k.glow(1.5).box(0.04, 0.03, 0.04, -0.12, 0.07, 0.09, '#b6ff9a', 0);
      break;
    case 'steel':
      k.metal().box(0.42, 0.04, 0.18, 0, 0, 0, color, 0).box(0.42, 0.12, 0.05, 0, 0.04, 0, '#4b6a90', 0).box(0.42, 0.04, 0.18, 0, 0.16, 0, color, 0);
      break;
    case 'glass':
      k.surf(0.08, 0.4, 0.2).box(0.34, 0.04, 0.3, 0, 0.02, 0, color, 0.01).box(0.3, 0.04, 0.26, 0, 0.08, 0, '#c8f6ff', 0.01, 0.3);
      break;
    case 'frame':
      k.paint();
      for (const s of [-1, 1]) for (const y of [0, 0.24]) { k.box(0.34, 0.05, 0.05, 0, y, s * 0.14, color, 0); k.box(0.05, 0.05, 0.3, s * 0.15, y, 0, color, 0); }
      for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(0.05, 0.28, 0.05, a * 0.15, 0, b * 0.14, C.orange, 0);
      break;
    case 'engine':
      k.metal().lathe([[0.17, 0], [0.1, 0.14], [0.07, 0.2], [0.12, 0.24], [0.12, 0.32], [0, 0.33]], 0, 0, 0, '#c0c6cc', 10);
      k.paint().cyl(0.13, 0.13, 0.06, 0, 0.25, 0, color, 10);
      break;
    case 'avionics':
      k.paint().box(0.3, 0.2, 0.26, 0, 0, 0, '#e8e4f4', 0.04);
      k.glow(2).box(0.31, 0.06, 0.27, 0, 0.08, 0, color, 0);
      k.metal().ball(0.09, 0, 0.24, 0, C.brass, 1, 0.7, 1, 0);
      break;
  }
  return k.build();
}

// ---------------------------------------------------------------- deposits
export function depositGeo(ore, seed) {
  const k = new Kit(), r = rng(seed + 7);
  const id = ITEMS[ore].id;
  const base = { iron: '#77706e', copper: '#8f6448', coal: '#45413f', quartz: '#a99c9c', crude: '#5a4c48' }[id];
  if (id === 'crude') {
    k.matte().rock(1.0, 0, -0.05, 0, base, 1.15, 0.14, 1.1, seed, 1);
    k.surf(0.08, 0.6).cyl(0.72, 0.8, 0.05, 0, 0.04, 0, '#1c1426', 12);
    k.surf(0.1, 0.8, 0.15).cyl(0.4, 0.4, 0.01, 0.12, 0.09, 0.05, '#5a3a8a', 10);
    k.surf(0.1, 0.8, 0.15).cyl(0.2, 0.2, 0.01, -0.25, 0.092, -0.15, '#2a7a80', 8);
    for (let i = 0; i < 7; i++) { const a = (i / 7) * PI * 2; k.matte().rock(0.2, Math.cos(a) * 0.85, 0.08, Math.sin(a) * 0.85, '#6d625c', 1.2, 0.7, 1, i); }
    return k.build();
  }
  const col = { iron: ['#7d8794', '#a9b8c8', '#8c5b48'], copper: ['#c8703c', '#e89a5a', '#3fae9a'], coal: ['#26272c', '#34363d', '#1b1c20'], quartz: ['#f0e2fa', '#d9c2f2', '#ffffff'] }[id];
  const lite = shared.lite;
  k.matte().rock(0.9, 0, -0.12, 0, base, 1.3, 0.3, 1.3, seed, lite ? 0 : 1);
  for (let i = 0; i < (lite ? 6 : 11); i++) {
    const a = r() * PI * 2, d = i === 0 ? 0 : 0.25 + r() * 0.85, s = i === 0 ? 0.46 : (0.14 + r() * 0.24) * (1.25 - d * 0.5);
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (id === 'quartz') {
      k.surf(0.12, 0.25, 0.18).push(x, 0, z, r() * 3, (r() - 0.5) * 0.9, (r() - 0.5) * 0.9);
      const h = s * 2.2;
      k.cyl(s * 0.4, s * 0.45, h * 0.7, 0, 0, 0, col[i % 3], 6).cyl(0, s * 0.4, h * 0.35, 0, h * 0.7, 0, col[i % 3], 6).pop();
    } else {
      k.surf(id === 'coal' ? 0.35 : 0.6, id === 'coal' ? 0.3 : 0.45).rock(s, x, s * 0.35, z, col[i % 3 === 2 && id !== 'coal' ? 0 : i % 2], 1.1, 0.8 + r() * 0.4, 1, i + seed, i === 0 && !lite ? 1 : 0);
      if (id !== 'coal' && i % 2) k.surf(0.3, 0.8, id === 'copper' ? 0.1 : 0).rock(s * 0.45, x * 1.05, s * 0.95, z, col[i % 4 === 1 ? 1 : 2], 1, 1, 1, i);
    }
  }
  return k.build();
}

// ---------------------------------------------------------------- the rocket
// Origin at the engine exit plane. Total height about 17.
export function rocketGeos() {
  const R = 1.25;
  const g = {};
  let k = new Kit();
  // engines
  k.metal();
  for (let i = 0; i < 5; i++) {
    const a = (i * PI) / 2 + PI / 4, x = i === 4 ? 0 : Math.cos(a) * 0.68, z = i === 4 ? 0 : Math.sin(a) * 0.68;
    k.surf(0.35, 0.8).lathe([[0.4, 0], [0.36, 0.2], [0.24, 0.55], [0.14, 0.8], [0.2, 0.95], [0.2, 1.2]], x, 0, z, '#6d6a70', 14);
    k.lathe([[0.13, 0.8], [0.22, 0.55], [0.34, 0.2], [0.38, 0]], x, 0, z, '#2a2224', 14);
    k.torus(0.3, 0.03, x, 0.38, z, C.brass, 'y', 14);
  }
  k.paint().cyl(R, R * 0.95, 0.5, 0, 1.0, 0, C.dark, 28);
  g.engines = k.build();

  k = new Kit().surf(0.4, 0.1);
  k.cyl(R, R, 7.0, 0, 1.5, 0, C.white, 32);
  k.cyl(R + 0.015, R + 0.015, 0.9, 0, 6.6, 0, C.orange, 32);
  k.cyl(R + 0.015, R + 0.015, 0.18, 0, 6.3, 0, C.dark, 32);
  k.cyl(R + 0.015, R + 0.015, 0.5, 0, 2.0, 0, C.dark, 32);
  for (let i = 0; i < 4; i++) {
    // roll pattern
    k.add(new THREE.CylinderGeometry(R + 0.012, R + 0.012, 1.0, 8, 1, true, (i * PI) / 2, PI / 4), C.dark, 0, 4.6, 0);
    k.push(0, 0, 0, (i * PI) / 2 + PI / 4);
    k.surf(0.4, 0.15).prism([[R - 0.1, 3.6], [R + 1.25, 1.3], [R + 1.3, 0.3], [R + 0.9, 0.3], [R - 0.1, 1.3]], 0.16, 0, 0, 0, C.orange, 0.04);
    k.prism([[R + 0.9, 1.9], [R + 1.25, 1.3], [R + 1.3, 0.3], [R + 0.95, 0.3]], 0.19, 0, 0, 0, C.dark, 0.02);
    k.surf(0.4, 0.1).box(0.1, 5.5, 0.16, R, 2.2, 0.5, '#d9d6cf', 0.02);
    k.pop();
  }
  for (const y of [3.2, 5.6, 7.9]) k.metal().torus(R, 0.025, 0, y, 0, '#c9c9c9', 'y', 32);
  g.booster = k.build();

  k = new Kit().surf(0.4, 0.1);
  k.cyl(R, R, 0.8, 0, 8.5, 0, C.dark, 32);
  for (let i = 0; i < 16; i++) { k.push(0, 0, 0, (i * PI) / 8); k.box(0.05, 0.7, 0.08, R, 8.55, 0, '#555b66', 0); k.pop(); }
  k.cyl(R, R, 3.0, 0, 9.3, 0, C.white, 32);
  k.cyl(R + 0.015, R + 0.015, 0.3, 0, 11.6, 0, C.teal, 32);
  k.cyl(R + 0.015, R + 0.015, 0.12, 0, 9.6, 0, C.orange, 32);
  for (let i = 0; i < 3; i++) {
    k.push(0, 10.6, 0, (i * PI * 2) / 3 + 0.5);
    k.ccyl(0.42, 0.06, R, 0, 0, C.navy, 'x', 20);
    k.glow(0.6).ccyl(0.3, 0.08, R + 0.01, 0, 0, '#ffd36a', 'x', 20);
    k.surf(0.4, 0.1);
    k.pop();
  }
  k.metal().lathe([[0.8, 7.6], [0.5, 8.2], [0.3, 8.6], [0.5, 9.3]], 0, 0, 0, '#6d6a70', 18);
  k.paint().cyl(1.0, R, 0.5, 0, 12.3, 0, C.dark, 28);
  g.upper = k.build();

  // Payload adapter and fairing halves sized to swallow the car.
  k = new Kit().metal();
  k.cyl(0.5, 0.95, 0.7, 0, 12.8, 0, C.steelD, 16);
  k.box(0.5, 0.5, 0.5, 0, 13.4, 0, C.steel, 0.05);
  g.adapter = k.build();
  const prof = [];
  prof.push([R, 12.3], [1.55, 12.9], [1.75, 13.5], [1.75, 15.6]);
  for (let i = 1; i <= 10; i++) { const t = i / 10; prof.push([Math.max(0.02, 1.75 * Math.sqrt(1 - t * t) * (1 - 0.25 * t * t)), 15.6 + t * 3.0]); }
  g.fairing = [0, 1].map((h) => {
    const f = new Kit().surf(0.38, 0.1);
    const a0 = h * PI;
    f.lathe(prof, 0, 0, 0, C.white, 18, a0, PI);
    f.lathe(prof.map(([r, y]) => [r * 0.96, y]).reverse(), 0, 0, 0, '#8d929c', 18, a0, PI);
    f.lathe([[1.765, 14.9], [1.765, 15.4]], 0, 0, 0, C.orange, 18, a0, PI);
    f.lathe([[1.765, 13.7], [1.765, 13.85]], 0, 0, 0, C.dark, 18, a0, PI);
    f.lathe(prof.slice(10).map(([r, y]) => [r + 0.012, y]), 0, 0, 0, C.red, 18, a0, PI);
    return f.build();
  });
  return g;
}
export const CAR_MOUNT_Y = 14.9;
