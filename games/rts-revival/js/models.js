// Every unit, building and prop, modelled in code. Units face +X.
import { Kit, TEAM, TEAM2, rng } from './kit.js';

const PI = Math.PI;
// Sunforge palette
const IV = '#efe6d2', IV2 = '#cfc3a8', BR = '#d9a441', BR2 = '#9a6a2a', SL = '#4a4f63', SUN = '#ffd27a';
// Wildbloom
const BARK = '#6b4a3a', BARK2 = '#4a3329', MOSS = '#5f9e4a', LEAF = '#3f8f5a', CORAL = '#ff8a6b', CORAL2 = '#e0607e', SHELL = '#e9d3b0', SPORE = '#b6ff7a', TEAL = '#2f7f78';
// Stormwake
const WOOD = '#6e4b36', WOOD2 = '#4a3226', IRON = '#4b5263', IRON2 = '#2e3340', CANVAS = '#e8dcc0', COP = '#c8743c', VOLT = '#9fe8ff';

function legs(k, hipY, spread, len, r, col, foot = col) {
  k.both(s => {
    k.anim(s > 0 ? 'legA' : 'legB', 0, hipY, s * spread);
    k.beam([0, hipY, s * spread], [0.03, 0.08, s * spread], r, col, r * 0.8);
    k.box(len, 0.1, r * 2.1, 0.05, 0, s * spread, foot);
  });
  k.still();
}
function banner(k, x, y, z, h, w, pole = BR2) {
  k.cyl(0.04, 0.05, h, x, y, z, pole, 5);
  k.anim('cloth', x, y + h, z);
  k.sheet(4, 1, (u, v) => [x - u * w, y + h - 0.05 - v * w * 0.55 * (1 - u * 0.5) - u * 0.05, z + Math.sin(u * 3) * 0.05], TEAM);
  k.still();
}

// ------------------------------------------------------------------ Sunforge
const sunUnits = [
  k => { // Tinker: hovering drone with claws
    k.anim('bob', 0, 0.8, 0);
    k.ball(0.3, 0, 0.85, 0, IV, 1.1, 0.85, 1);
    k.cyl(0.31, 0.31, 0.1, 0, 0.82, 0, TEAM, 10);
    k.metal().ring(0.36, 0.04, 0, 0.8, 0, BR);
    k.glow(2).ball(0.11, 0.28, 0.88, 0, SUN);
    k.metal().both(s => k.beam([0.1, 0.7, s * 0.2], [0.38, 0.5, s * 0.14], 0.04, BR2));
    k.anim('spin', 0, 1.15, 0).box(0.7, 0.03, 0.08, 0, 1.13, 0, BR).box(0.08, 0.03, 0.7, 0, 1.13, 0, BR);
  },
  k => { // Bulwark
    k.metal(0.5); legs(k, 0.55, 0.17, 0.3, 0.11, SL, BR2);
    k.matte().box(0.42, 0.55, 0.56, 0, 0.5, 0, IV, 0.08);
    k.box(0.46, 0.14, 0.6, 0, 0.52, 0, BR);
    k.box(0.44, 0.3, 0.3, 0.01, 0.7, 0, TEAM);
    k.metal().both(s => k.ball(0.2, 0, 1.05, s * 0.36, BR, 1, 0.8, 1));
    k.matte().ball(0.18, 0.02, 1.22, 0, IV);
    k.glow(2).box(0.06, 0.05, 0.22, 0.18, 1.2, 0, SUN);
    k.matte().slab([[-0.2, 0], [0.15, 0], [0.05, 0.2], [-0.25, 0.22]], 0.06, 0, 1.34, 0, TEAM);
    // tower shield
    k.anim('arm', 0.1, 0.95, 0.4);
    k.at(0.42, 0.68, 0.22, -0.25);
    k.slab([[-0.36, -0.5], [0.36, -0.5], [0.42, 0.3], [0, 0.58], [-0.42, 0.3]], 0.1, 0, 0, 0, TEAM, PI / 2);
    k.metal().slab([[-0.4, 0.28], [0.4, 0.28], [0, 0.56]], 0.13, 0, 0, 0, BR, PI / 2);
    k.box(0.14, 0.9, 0.08, 0, -0.45, 0, BR);
    k.glow(1.8).gem(0.13, 0.08, 0.02, 0, SUN);
    k.end().matte();
    k.anim('armB', 0, 0.95, -0.38).metal().beam([0, 0.9, -0.4], [0.25, 0.7, -0.45], 0.08, SL);
    k.beam([0.1, 0.65, -0.45], [0.75, 0.95, -0.45], 0.04, BR2).gem(0.16, 0.8, 0.97, -0.45, BR, 1.2, 1, 1);
  },
  k => { // Sunrunner: two-legged strider
    k.metal(0.6).both(s => {
      k.anim(s > 0 ? 'legA' : 'legB', 0, 0.75, s * 0.2);
      k.limb([[0, 0.75, s * 0.2], [-0.22, 0.42, s * 0.24], [0.05, 0.05, s * 0.24]], 0.07, SL, 0.05);
      k.box(0.3, 0.06, 0.14, 0.12, 0, s * 0.24, BR);
    });
    k.still().matte();
    k.hull([[-0.5, 0.08, 0.78, 0.9], [-0.15, 0.26, 0.66, 1.02], [0.25, 0.22, 0.7, 1.0], [0.6, 0.04, 0.8, 0.88]], IV);
    k.hull([[-0.45, 0.06, 0.9, 0.98], [-0.1, 0.2, 0.98, 1.1], [0.3, 0.12, 0.96, 1.04]], TEAM);
    k.glow(2.2).box(0.2, 0.06, 0.2, 0.42, 0.86, 0, SUN);
    k.metal().both(s => {
      k.anim(s > 0 ? 'arm' : 'armB', 0.1, 0.8, s * 0.28);
      k.plate([[0, 0], [0.5, s * 0.12], [0.95, 0], [0.4, -s * 0.04]].map(([a, b]) => [a, b]), 0.04, 0.05, 0.74, s * 0.3, BR);
    });
    k.still().matte().anim('cloth', -0.4, 0.95, 0);
    k.sheet(4, 1, (u, v) => [-0.4 - u * 0.7, 1.0 - u * 0.15 + v * 0.14 * (1 - u), 0], TEAM);
  },
  k => { // Prism Lancer
    k.matte(); legs(k, 0.6, 0.12, 0.22, 0.08, SL, BR2);
    k.cyl(0.16, 0.3, 0.5, 0, 0.4, 0, TEAM, 8);
    k.box(0.28, 0.4, 0.38, 0, 0.82, 0, IV, 0.05);
    k.ball(0.15, 0, 1.36, 0, IV);
    k.metal().cone(0.12, 0.3, -0.02, 1.44, 0, BR, 6);
    k.ring(0.3, 0.03, -0.2, 1.35, 0, BR, 'x', 12);
    k.glow(2).box(0.05, 0.05, 0.16, 0.14, 1.34, 0, SUN);
    k.anim('recoil', 0, 1.0, 0.25).metal();
    k.tube(0.06, 1.2, 0.4, 1.02, 0.24, BR2, 'x', 6);
    k.tube(0.1, 0.3, 0.15, 1.02, 0.24, IV, 'x', 6);
    k.ring(0.13, 0.03, 0.85, 1.02, 0.24, BR, 'x', 8);
    k.glow(2.4).gem(0.12, 1.08, 1.02, 0.24, SUN, 1.8, 0.8, 0.8);
  },
  k => { // Dawn Mortar
    k.metal(0.4).both(s => { k.box(1.5, 0.36, 0.34, 0, 0.02, s * 0.55, SL, 0.12); for (let i = -1; i <= 1; i++) k.tube(0.15, 0.38, i * 0.48, 0.2, s * 0.55, BR2, 'z', 8); });
    k.matte().hull([[-0.8, 0.4, 0.25, 0.6], [-0.5, 0.5, 0.2, 0.78], [0.5, 0.5, 0.2, 0.72], [0.85, 0.35, 0.3, 0.5]], IV);
    k.box(0.9, 0.08, 0.7, -0.1, 0.74, 0, TEAM);
    k.both(s => k.box(1.2, 0.08, 0.3, 0, 0.38, s * 0.58, TEAM));
    k.metal().cyl(0.36, 0.42, 0.2, -0.1, 0.8, 0, BR, 10);
    k.anim('recoil', -0.1, 1.0, 0).at(-0.15, 1.05, 0, 0, 0.75);
    k.tube(0.2, 1.2, 0.4, 0, 0, BR, 'x', 10, 0.26);
    k.tube(0.29, 0.12, 0.95, 0, 0, BR2, 'x', 10);
    k.tube(0.25, 0.12, 0.3, 0, 0, IV, 'x', 10);
    k.glow(2.5).tube(0.18, 0.05, 1.02, 0, 0, SUN, 'x', 8);
    k.end().still().matte();
    banner(k, -0.7, 0.6, 0.3, 1.0, 0.5);
  },
  k => { // Helios Colossus
    k.both(s => {
      k.anim(s > 0 ? 'legA' : 'legB', 0, 1.5, s * 0.55);
      k.metal(0.5).beam([0, 1.5, s * 0.55], [0.15, 0.8, s * 0.62], 0.26, SL, 0.22, 8);
      k.matte().beam([0.15, 0.85, s * 0.62], [0, 0.15, s * 0.62], 0.3, IV, 0.24, 8);
      k.metal().ball(0.24, 0.25, 0.85, s * 0.62, BR);
      k.box(0.85, 0.25, 0.6, 0.12, 0, s * 0.62, BR2, 0.08);
    });
    k.still().metal(0.5).box(0.7, 0.4, 1.3, 0, 1.35, 0, SL, 0.1);
    k.matte().cyl(0.95, 0.6, 1.1, 0, 1.65, 0, IV, 8, true);
    k.cyl(1.0, 0.98, 0.22, 0, 2.6, 0, TEAM, 8, true);
    k.slab([[-0.3, 0], [0.3, 0], [0.2, -0.9], [0, -1.1], [-0.2, -0.9]], 0.06, 0.42, 1.6, 0, TEAM, PI / 2);
    k.glow(2.6).ball(0.3, 0.78, 2.2, 0, SUN);
    k.metal().ring(0.36, 0.07, 0.8, 2.2, 0, BR, 'x', 12);
    k.matte().ball(0.32, 0.15, 3.0, 0, IV, 1.1, 0.9, 1);
    k.glow(2.5).box(0.1, 0.08, 0.36, 0.47, 2.98, 0, SUN);
    // halo
    k.anim('orbit', -0.55, 2.9, 0).metal();
    k.ring(1.05, 0.07, -0.6, 2.9, 0, BR, 'x', 20);
    for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2; k.glow(1.6).gem(0.16, -0.6, 2.9 + Math.cos(a) * 1.3, Math.sin(a) * 1.3, SUN, 0.6, 1, 1); }
    k.both(s => {
      k.still().metal().ball(0.5, 0, 2.75, s * 1.05, BR, 1, 0.75, 1, 1);
      k.matte().cone(0.2, 0.6, 0, 3.0, s * 1.1, IV, 6);
      k.anim(s > 0 ? 'recoil' : 'armB', 0, 2.6, s * 1.1);
      k.metal(0.5).beam([0, 2.6, s * 1.15], [0.1, 1.9, s * 1.25], 0.2, SL);
      k.matte().tube(0.3, 1.0, 0.5, 1.85, s * 1.25, IV, 'x', 8, 0.24);
      k.tube(0.33, 0.2, 0.3, 1.85, s * 1.25, TEAM, 'x', 8);
      k.glow(2.5).gem(0.22, 1.1, 1.85, s * 1.25, SUN, 1.5, 1, 1);
    });
  },
];

// ------------------------------------------------------------------ Wildbloom
function bugLegs(k, n, len, y, w, reach, col, r = 0.05) {
  for (let i = 0; i < n; i++) k.both(s => {
    const x = (i - (n - 1) / 2) * len / Math.max(1, n - 1);
    k.anim((i + (s > 0 ? 1 : 0)) % 2 ? 'legA' : 'legB', x, y, s * w);
    k.limb([[x, y, s * w], [x * 1.3, y + reach * 0.35, s * (w + reach * 0.6)], [x * 1.5, 0, s * (w + reach)]], r, col, r * 0.4);
  });
  k.still();
}
function frond(k, x, y, z, len, w, yaw, lift, col) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  k.sheet(4, 1, (u, v) => {
    const d = u * len, ww = Math.sin(u * PI) * w * (v - 0.5) * 2 + 0.01, h = Math.sin(u * PI * 0.8) * lift * len - u * u * len * 0.3;
    return [x + c * d - s * ww, y + h, z + s * d + c * ww];
  }, col);
}
const bloomUnits = [
  k => { // Pollen drifter
    k.anim('bob', 0, 0.8, 0);
    k.ball(0.26, 0, 0.8, 0, '#f0c75e', 1.1, 1, 1);
    k.ball(0.2, -0.12, 0.86, 0, TEAM, 1.1, 1.05, 1.25);
    k.glow(1.5).ball(0.08, 0.26, 0.85, 0.1, SPORE).ball(0.08, 0.26, 0.85, -0.1, SPORE);
    k.matte().both(s => { k.anim(s > 0 ? 'flapA' : 'flapB', 0, 1.0, 0); k.ball(0.25, -0.05, 1.05, s * 0.3, '#e8fff4', 0.7, 0.08, 1.2, 0); });
  },
  k => { // Shellback crab
    bugLegs(k, 3, 0.6, 0.4, 0.35, 0.4, CORAL2, 0.07);
    k.ball(0.55, 0, 0.55, 0, CORAL, 1, 0.6, 1.15);
    k.dome(0.5, -0.05, 0.62, 0, TEAM, 0.75, 10);
    k.matte();
    for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; k.cone(0.09, 0.25, -0.05 + Math.cos(a) * 0.28, 0.85, Math.sin(a) * 0.28, SHELL, 5); }
    k.cone(0.12, 0.35, -0.05, 0.95, 0, SHELL, 5);
    k.both(s => { k.beam([0.4, 0.6, s * 0.15], [0.5, 0.85, s * 0.18], 0.03, CORAL2); k.glow(1.5).ball(0.06, 0.5, 0.87, s * 0.18, SPORE, 1, 1, 1, 0); k.matte(); });
    k.both(s => {
      k.anim(s > 0 ? 'arm' : 'armB', 0.3, 0.5, s * 0.45);
      const big = s > 0 ? 1.35 : 1;
      k.beam([0.3, 0.5, s * 0.45], [0.6, 0.55, s * 0.6], 0.09, CORAL2);
      k.ball(0.24 * big, 0.78, 0.58, s * 0.58, CORAL, 1.3, 0.9, 0.9);
      k.beam([0.95, 0.65, s * 0.55], [1.0 + 0.3 * big, 0.6, s * 0.45], 0.1 * big, SHELL, 0.01);
    });
  },
  k => { // Reef skitter
    bugLegs(k, 2, 0.4, 0.45, 0.12, 0.5, TEAL, 0.04);
    k.ball(0.22, 0, 0.5, 0, TEAL, 2.2, 0.8, 0.9);
    k.ball(0.17, 0.45, 0.58, 0, '#57b8a8', 1.3, 0.9, 1);
    k.ball(0.16, -0.5, 0.55, 0, TEAM, 1.8, 0.9, 1);
    k.slab([[-0.4, 0], [0.3, 0], [-0.3, 0.35], [-0.6, 0.3]], 0.04, 0, 0.62, 0, TEAM);
    k.glow(2).both(s => k.ball(0.06, 0.6, 0.64, s * 0.1, SPORE, 1, 1, 1, 0));
    k.matte().both(s => { k.anim(s > 0 ? 'arm' : 'armB', 0.3, 0.5, s * 0.15); k.limb([[0.3, 0.5, s * 0.15], [0.6, 0.8, s * 0.3], [0.95, 0.45, s * 0.2]], 0.05, SHELL, 0.01); });
  },
  k => { // Spinecaster
    legs(k, 0.5, 0.16, 0.3, 0.08, BARK, BARK2);
    k.ball(0.3, 0, 0.8, 0, MOSS, 0.9, 1.3, 1);
    k.ball(0.2, 0.12, 1.25, 0, SHELL, 1.1, 1, 1);
    k.glow(2).ball(0.06, 0.31, 1.27, 0, SPORE, 1, 1, 1.6, 0);
    k.matte();
    for (let i = 0; i < 5; i++) frond(k, 0, 1.3, 0, 0.55, 0.14, PI + (i - 2) * 0.6, 0.5, i % 2 ? TEAM : CORAL);
    for (let i = -1; i <= 1; i++) k.beam([-0.15, 0.95, i * 0.15], [-0.55, 1.5 - Math.abs(i) * 0.15, i * 0.35], 0.06, SHELL, 0.005);
    k.anim('recoil', 0, 0.95, 0.3);
    k.beam([0, 0.95, 0.28], [0.7, 1.0, 0.25], 0.1, CORAL, 0.14, 7);
    k.beam([0.7, 1.0, 0.25], [1.05, 1.02, 0.25], 0.06, SHELL, 0.005);
    k.ball(0.14, 0.1, 0.98, 0.3, TEAM);
  },
  k => { // Spore lobber
    bugLegs(k, 3, 0.9, 0.5, 0.4, 0.5, BARK, 0.1);
    k.ball(0.65, 0, 0.7, 0, '#7a8f4a', 1.25, 0.7, 1);
    k.ball(0.3, 0.75, 0.65, 0, MOSS, 1.2, 0.9, 1);
    k.glow(1.6).both(s => k.ball(0.07, 1.05, 0.75, s * 0.14, SPORE, 1, 1, 1, 0));
    k.matte().both(s => k.ball(0.4, 0, 0.85, s * 0.42, TEAM, 1.5, 0.5, 0.6));
    k.anim('recoil', -0.1, 1.0, 0).at(-0.15, 0.95, 0, 0, -0.6);
    k.lathe([[0.3, 0], [0.22, 0.4], [0.3, 0.8], [0.5, 1.05], [0.42, 1.08], [0.2, 0.9]], 0, 0, 0, CORAL2, 10);
    k.ring(0.47, 0.06, 0, 1.06, 0, TEAM, 'y', 12);
    k.glow(2.2).ball(0.24, 0, 1.05, 0, SPORE);
    k.end().still().matte();
    for (let i = 0; i < 4; i++) k.ball(0.14, -0.6 + (i % 2) * 0.2, 1.0, (i - 1.5) * 0.22, i % 2 ? CORAL : SHELL, 1, 1, 1, 0);
  },
  k => { // Elder tortoise
    for (const [x, s, a] of [[0.8, 1, 'legA'], [0.8, -1, 'legB'], [-0.8, 1, 'legB'], [-0.8, -1, 'legA']]) {
      k.anim(a, x, 0.9, s * 0.85);
      k.beam([x, 0.95, s * 0.8], [x * 1.1, 0.1, s * 1.05], 0.36, '#6f8f78', 0.32, 8);
      k.cyl(0.36, 0.4, 0.2, x * 1.1, 0, s * 1.05, '#58705f', 8);
    }
    k.still();
    k.ball(1.35, 0, 1.05, 0, '#c9b48a', 1.15, 0.4, 1, 1);
    k.dome(1.4, 0, 1.1, 0, '#7a5a48', 0.85, 12);
    k.cyl(1.5, 1.55, 0.22, 0, 1.05, 0, TEAM, 12);
    for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; k.ico(0.36, Math.cos(a) * 1.05, 1.75, Math.sin(a) * 1.05, i % 2 ? '#9a7658' : TEAM, 1, 0.6, 1, 0, a); }
    k.dome(0.95, 0, 1.85, 0, MOSS, 0.6, 10);
    // tree on its back
    k.limb([[-0.1, 2.2, 0], [-0.2, 2.9, 0.1], [0, 3.4, 0]], 0.2, BARK, 0.12);
    k.beam([-0.15, 2.9, 0.05], [0.4, 3.3, 0.4], 0.1, BARK, 0.06);
    k.ico(0.7, 0, 3.7, 0, CORAL2, 1.2, 0.75, 1.2, 1).ico(0.5, 0.55, 3.4, 0.45, CORAL, 1, 0.8, 1, 1).ico(0.5, -0.5, 3.45, -0.4, '#ffb36b', 1, 0.8, 1, 1);
    k.glow(1.8); for (let i = 0; i < 6; i++) { const a = i * 1.05; k.ball(0.09, Math.cos(a) * 0.85, 3.15 + (i % 2) * 0.2, Math.sin(a) * 0.85, SPORE, 1, 1.3, 1, 0); }
    k.matte().anim('arm', 1.2, 1.1, 0);
    k.beam([1.1, 1.1, 0], [1.8, 1.35, 0], 0.32, '#6f8f78', 0.28, 8);
    k.ball(0.42, 2.0, 1.45, 0, '#7fa088', 1.25, 0.9, 1);
    k.both(s => { k.beam([1.95, 1.75, s * 0.2], [1.7, 2.2, s * 0.4], 0.09, SHELL, 0.01); k.glow(2).ball(0.08, 2.35, 1.55, s * 0.24, SPORE, 1, 1, 1, 0); k.matte(); });
  },
];

// ------------------------------------------------------------------ Stormwake
function sail(k, x, y, z, h, w, col = CANVAS, belly = 0.25) {
  k.sheet(3, 3, (u, v) => [x + Math.sin(u * PI) * Math.sin(v * PI * 0.9 + 0.2) * belly, y + v * h, z + (u - 0.5) * w * (1 - v * 0.25)], col);
}
const stormUnits = [
  k => { // Scrapper on a little skiff
    k.anim('bob', 0, 0.4, 0);
    k.hull([[-0.4, 0.2, 0.3, 0.5], [0.1, 0.28, 0.25, 0.5], [0.5, 0.03, 0.4, 0.55]], WOOD);
    k.box(0.4, 0.06, 0.5, -0.1, 0.5, 0, TEAM);
    k.ball(0.17, 0, 0.72, 0, CANVAS); k.dome(0.19, 0, 0.76, 0, COP, 0.9, 8);
    k.glow(2).box(0.1, 0.08, 0.3, -0.45, 0.36, 0, VOLT);
    k.metal().beam([0.2, 0.5, 0.2], [0.6, 0.3, 0.25], 0.03, IRON);
  },
  k => { // Ironside
    k.matte(); legs(k, 0.5, 0.2, 0.32, 0.13, IRON2, WOOD2);
    k.ball(0.42, 0, 0.85, 0, '#b98a68', 0.9, 1, 1.15);
    k.cyl(0.43, 0.4, 0.4, 0, 0.55, 0, TEAM, 8);
    k.cyl(0.44, 0.44, 0.08, 0, 0.6, 0, WOOD2, 8);
    k.metal().both(s => k.dome(0.24, 0, 1.08, s * 0.42, IRON, 0.9, 8));
    k.cyl(0.2, 0.22, 0.3, 0.08, 1.15, 0, IRON, 8);
    k.glow(2).box(0.05, 0.06, 0.2, 0.29, 1.28, 0, VOLT);
    k.metal().both(s => k.beam([0.05, 1.38, s * 0.15], [0.15, 1.65, s * 0.35], 0.06, CANVAS, 0.01));
    k.anim('arm', 0, 1.05, -0.5);
    k.beam([0, 1.05, -0.5], [0.35, 0.85, -0.55], 0.12, IRON);
    k.at(0.4, 0.85, -0.55, 0, 0.5);
    k.tube(0.05, 1.1, 0.3, 0, 0, WOOD, 'x', 6);
    k.box(0.1, 0.1, 0.5, 0.1, -0.05, 0, IRON);
    k.at(0.85, 0, 0, 0, PI / 2 + PI); k.ring(0.3, 0.07, 0, 0.25, 0, IRON, 'z', 10, PI); k.end();
    k.both(s => k.gem(0.12, 0.62, s * 0.3, 0, COP));
    k.end();
  },
  k => { // Galecutter skiff
    k.anim('bob', 0, 0.5, 0);
    k.hull([[-0.7, 0.18, 0.4, 0.62], [-0.1, 0.3, 0.32, 0.62], [0.5, 0.18, 0.4, 0.64], [0.95, 0.02, 0.58, 0.7]], WOOD);
    k.hull([[-0.72, 0.2, 0.56, 0.64], [-0.1, 0.32, 0.56, 0.64], [0.5, 0.2, 0.58, 0.66], [0.9, 0.03, 0.64, 0.7]], TEAM);
    k.metal().beam([0.8, 0.55, 0], [1.35, 0.6, 0], 0.06, COP, 0.005);
    k.both(s => k.plate([[0.1, 0], [-0.4, s * 0.6], [-0.6, s * 0.6], [-0.4, 0]], 0.04, 0, 0.45, s * 0.2, IRON));
    k.glow(2.2).both(s => k.tube(0.08, 0.2, -0.75, 0.5, s * 0.12, VOLT, 'x', 6));
    k.matte().beam([0, 0.6, 0], [-0.1, 1.7, 0], 0.035, WOOD2);
    k.anim('cloth', 0, 1.6, 0);
    k.sheet(3, 3, (u, v) => [-0.08 - (1 - v) * 0.0 - u * 0.75 * (1 - v * 0.9) + 0.25 * (1 - u) * (1 - v), 0.8 + v * 0.9, Math.sin(u * PI) * 0.15], CANVAS);
    k.sheet(2, 1, (u, v) => [-0.1 - u * 0.4, 1.72 - v * 0.14 * (1 - u), 0], TEAM);
  },
  k => { // Arc caster
    legs(k, 0.55, 0.13, 0.24, 0.09, IRON2, WOOD2);
    k.cyl(0.18, 0.32, 0.75, 0, 0.35, 0, '#3d4a6b', 8);
    k.cyl(0.2, 0.27, 0.3, 0, 0.85, 0, TEAM, 8);
    k.ball(0.16, 0.02, 1.3, 0, '#c99a78');
    k.cyl(0.34, 0.34, 0.04, 0, 1.38, 0, IRON2, 3); k.cone(0.2, 0.25, 0, 1.4, 0, IRON2, 6);
    k.metal().cyl(0.13, 0.13, 0.45, -0.3, 0.75, 0, COP, 8);
    for (let i = 0; i < 3; i++) k.ring(0.15, 0.03, -0.3, 0.85 + i * 0.13, 0, BR, 'y', 8);
    k.glow(2.4).ball(0.1, -0.3, 1.28, 0, VOLT, 1, 1, 1, 0);
    k.anim('arm', 0, 1.05, 0.3).metal();
    k.beam([0, 1.05, 0.25], [0.2, 1.3, 0.35], 0.06, '#3d4a6b');
    k.beam([-0.5, 1.35, 0.35], [0.8, 1.45, 0.35], 0.03, COP);
    k.glow(2.6).gem(0.1, 0.9, 1.46, 0.35, VOLT, 2.2, 0.8, 0.8);
  },
  k => { // Thunder bombard
    k.anim('bob', 0, 0.5, 0);
    k.hull([[-1.0, 0.45, 0.35, 0.85], [-0.4, 0.7, 0.25, 0.8], [0.5, 0.65, 0.28, 0.8], [1.05, 0.3, 0.5, 0.9]], WOOD);
    k.hull([[-1.02, 0.47, 0.7, 0.8], [-0.4, 0.72, 0.66, 0.76], [0.5, 0.67, 0.66, 0.76], [1.07, 0.32, 0.74, 0.86]], TEAM);
    k.box(1.3, 0.05, 0.9, 0, 0.8, 0, '#a07a55');
    k.glow(2).both(s => k.box(0.9, 0.08, 0.1, 0, 0.3, s * 0.5, VOLT));
    k.matte().beam([-0.7, 0.8, 0], [-0.7, 2.3, 0], 0.05, WOOD2);
    k.beam([-0.7, 2.1, -0.6], [-0.7, 2.1, 0.6], 0.035, WOOD2);
    sail(k, -0.68, 1.25, 0, 0.85, 1.2, CANVAS, 0.2);
    k.box(0.04, 0.2, 1.0, -0.47, 1.55, 0, TEAM);
    k.anim('recoil', 0.2, 1.0, 0).metal(0.7);
    k.cyl(0.3, 0.35, 0.2, 0.2, 0.85, 0, IRON2, 8);
    k.at(0.2, 1.1, 0, 0, 0.4);
    k.tube(0.17, 1.5, 0.55, 0, 0, IRON, 'x', 10, 0.13);
    k.tube(0.2, 0.12, 1.25, 0, 0, COP, 'x', 10); k.tube(0.21, 0.12, 0.5, 0, 0, COP, 'x', 10);
    k.end();
  },
  k => { // Tempest galleon
    k.anim('bob', 0, 1.5, 0);
    const Y = 1.0;
    k.hull([[-1.9, 0.6, Y + 0.5, Y + 1.5], [-1.2, 0.95, Y + 0.1, Y + 1.25], [0.4, 1.0, Y, Y + 1.2], [1.4, 0.65, Y + 0.3, Y + 1.3], [2.2, 0.05, Y + 1.0, Y + 1.5]], WOOD);
    k.hull([[-1.93, 0.63, Y + 1.15, Y + 1.35], [-1.2, 0.99, Y + 0.95, Y + 1.15], [0.4, 1.04, Y + 0.9, Y + 1.1], [1.4, 0.69, Y + 1.0, Y + 1.2], [2.22, 0.07, Y + 1.25, Y + 1.42]], TEAM);
    k.box(0.9, 0.5, 1.3, -1.4, Y + 1.3, 0, WOOD2, 0.05); k.box(1.0, 0.1, 1.4, -1.4, Y + 1.8, 0, COP);
    k.glow(1.8); for (let i = 0; i < 4; i++) k.both(s => k.box(0.18, 0.16, 0.05, -0.9 + i * 0.5, Y + 0.6, s * 0.97, '#ffcf70'));
    k.ball(0.35, 0, Y - 0.05, 0, VOLT, 2.5, 0.6, 1);
    k.metal().beam([2.0, Y + 1.3, 0], [3.0, Y + 1.7, 0], 0.08, COP, 0.02);
    k.glow(2.6).ball(0.16, 3.0, Y + 1.7, 0, VOLT);
    k.metal().both(s => { k.plate([[0.6, 0], [-0.6, s * 1.5], [-1.3, s * 1.6], [-0.9, 0]], 0.07, 0, Y + 0.6, s * 0.8, IRON); });
    k.matte().both(s => k.plate([[0.2, s * 0.2], [-0.6, s * 1.3], [-1.0, s * 1.35], [-0.7, s * 0.2]], 0.09, 0, Y + 0.6, s * 0.8, CANVAS));
    for (const [x, h] of [[0.7, 2.3], [-0.4, 2.8]]) {
      k.beam([x, Y + 1.2, 0], [x, Y + 1.2 + h, 0], 0.07, WOOD2);
      k.beam([x, Y + 1.0 + h, -0.9], [x, Y + 1.0 + h, 0.9], 0.04, WOOD2);
      sail(k, x + 0.05, Y + 1.9 + (h - 2.3) * 0.3, 0, h - 1.0 - (h - 2.3) * 0.3 + 0.1, 1.9, CANVAS, 0.35);
      k.sheet(3, 1, (u, v) => [x + 0.08 + Math.sin(u * PI) * 0.36, Y + 2.35 + v * 0.3, (u - 0.5) * 1.75], TEAM);
    }
    k.anim('cloth', -0.4, Y + 4, 0);
    k.sheet(4, 1, (u, v) => [-0.4 - u * 1.0, Y + 4.0 - v * 0.3 * (1 - u * 0.7), 0], TEAM);
  },
];

// ------------------------------------------------------------------ buildings
function sunBase(k, r, h = 0.4) {
  k.matte().cyl(r * 0.95, r, h + 0.6, 0, -0.6, 0, IV2, 8, true);
  k.metal().cyl(r * 0.97, r * 0.97, 0.08, 0, h - 0.04, 0, BR, 8, true); k.matte();
}
const sunB = [
  k => { // citadel
    sunBase(k, 2.9, 0.5); sunBase(k, 2.2, 1.0);
    k.cyl(1.5, 1.8, 1.8, 0, 1.0, 0, IV, 8, true);
    for (let i = 0; i < 4; i++) {
      const a = i * PI / 2 + PI / 4, x = Math.cos(a) * 2.1, z = Math.sin(a) * 2.1;
      k.cyl(0.4, 0.5, 2.6, x, 0.4, z, IV, 6, true); k.cyl(0.46, 0.46, 0.5, x, 1.8, z, TEAM, 6, true);
      k.metal().cone(0.5, 1.0, x, 3.0, z, BR, 6); k.matte();
      k.beam([x * 0.9, 2.4, z * 0.9], [x * 0.5, 3.2, z * 0.5], 0.15, IV2);
    }
    for (let i = 0; i < 4; i++) { k.at(0, 0, 0, i * PI / 2); k.box(0.2, 1.1, 0.8, 1.68, 1.0, 0, SL); k.box(0.12, 1.3, 0.5, 1.62, 1.5, 0.0, TEAM); k.glow(1.5).box(0.1, 0.5, 0.3, 1.75, 1.05, 0, SUN); k.matte(); k.end(); }
    k.metal().dome(1.55, 0, 2.8, 0, BR, 0.8, 12);
    k.cyl(0.5, 0.8, 1.2, 0, 3.8, 0, IV, 8, true);
    for (let i = 0; i < 4; i++) { const a = i * PI / 2; k.limb([[Math.cos(a) * 0.5, 4.8, Math.sin(a) * 0.5], [Math.cos(a) * 1.1, 5.6, Math.sin(a) * 1.1], [Math.cos(a) * 0.7, 6.6, Math.sin(a) * 0.7]], 0.12, BR, 0.04); }
    k.anim('bob', 0, 5.8, 0).glow(3).ball(0.6, 0, 5.8, 0, SUN, 1, 1, 1, 2);
    k.anim('spin', 0, 5.8, 0).metal().at(0, 5.8, 0, 0, 0.5).ring(1.0, 0.06, 0, 0, 0, BR, 'y', 20).end();
  },
  k => { // outpost
    sunBase(k, 1.9, 0.35);
    k.cyl(1.0, 1.3, 1.3, 0, 0.35, 0, IV, 8, true); k.cyl(1.12, 1.18, 0.35, 0, 1.0, 0, TEAM, 8, true);
    k.metal().dome(1.05, 0, 1.65, 0, BR, 0.7, 10); k.cyl(0.12, 0.2, 1.4, 0, 2.2, 0, BR2, 6);
    k.anim('spin', 0, 3.6, 0).at(0, 3.6, 0, 0, 0.9); k.cyl(0.8, 0.2, 0.3, 0, 0, 0, BR, 10); k.glow(2.4).ball(0.22, 0, 0.4, 0, SUN); k.end();
    k.still().matte(); for (let i = 0; i < 3; i++) { const a = i * 2.1; k.box(0.6, 0.5, 0.6, Math.cos(a) * 1.45, 0.35, Math.sin(a) * 1.45, IV2, 0.05, -a); }
  },
  k => { // barracks
    k.box(3.8, 0.9, 3.2, 0, -0.6, 0, IV2, 0.08);
    k.box(3.0, 1.5, 2.3, -0.2, 0.3, 0, IV, 0.08);
    k.slab([[-1.7, 0], [1.7, 0], [1.2, 0.8], [-1.2, 0.8]], 2.6, -0.2, 1.8, 0, TEAM);
    k.metal().box(2.6, 0.15, 0.3, -0.2, 2.6, 0, BR); k.box(3.5, 0.12, 2.7, -0.2, 1.75, 0, BR);
    k.matte().box(0.3, 1.2, 1.1, 1.3, 0.3, 0, SL); k.glow(1.4).box(0.1, 0.9, 0.7, 1.43, 0.3, 0, SUN); k.matte();
    k.both(s => { k.cyl(0.25, 0.3, 2.4, 1.5, 0.3, s * 1.2, IV, 6, true); k.metal().cone(0.32, 0.6, 1.5, 2.7, s * 1.2, BR, 6); k.matte(); for (let i = 0; i < 3; i++) k.box(0.3, 1.5, 0.3, -1.3 + i * 1.0, 0.3, s * 1.2, IV2); });
    banner(k, -1.2, 2.6, 0, 1.5, 0.9);
    k.metal().at(1.25, 2.2, 0, 0, 0); k.tube(0.4, 0.1, 0.25, 0, 0, BR, 'x', 10); k.end();
  },
  k => { // foundry
    sunBase(k, 2.4, 0.4);
    k.cyl(1.7, 1.9, 1.6, 0, 0.4, 0, IV, 10, true);
    k.cyl(1.82, 1.86, 0.4, 0, 1.2, 0, TEAM, 10, true);
    k.metal().cyl(1.2, 1.8, 0.7, 0, 2.0, 0, BR, 10, true);
    k.glow(2).cyl(1.0, 1.0, 0.1, 0, 2.68, 0, SUN, 10);
    k.metal(); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; const x = Math.cos(a) * 1.7, z = Math.sin(a) * 1.7; k.cyl(0.3, 0.4, 3.6, x, 0.4, z, SL, 8); k.cyl(0.38, 0.38, 0.25, x, 3.6, z, BR, 8); k.glow(2).cyl(0.25, 0.25, 0.1, x, 4.0, z, '#ff9a4a', 8); k.metal(); }
    k.anim('spin', 0, 3.4, 0).ring(0.9, 0.1, 0, 3.4, 0, BR, 'z', 16).ring(0.9, 0.1, 0, 3.4, 0, BR, 'x', 16);
    k.glow(2.5).gem(0.4, 0, 3.4, 0, SUN, 1, 1.4, 1);
    k.still().matte().box(1.0, 1.3, 1.4, 1.8, 0.4, 0, IV2, 0.06); k.glow(1.6).box(0.1, 0.9, 0.9, 2.3, 0.4, 0, '#ff9a4a');
  },
  k => { // tower
    sunBase(k, 1.15, 0.4);
    k.cyl(0.45, 0.8, 2.8, 0, 0.4, 0, IV, 6, true); k.cyl(0.62, 0.68, 0.5, 0, 1.4, 0, TEAM, 6, true);
    k.metal().cyl(0.85, 0.45, 0.4, 0, 3.2, 0, BR, 6, true);
    for (let i = 0; i < 3; i++) { const a = i * 2.094; k.beam([Math.cos(a) * 0.7, 3.5, Math.sin(a) * 0.7], [Math.cos(a) * 0.45, 4.5, Math.sin(a) * 0.45], 0.08, BR, 0.03); }
    k.anim('spin', 0, 4.2, 0).glow(2.6).gem(0.38, 0, 4.2, 0, SUN, 1, 1.7, 1);
  },
  k => { // well
    sunBase(k, 1.35, 0.3);
    k.glow(1.5).cyl(0.8, 0.8, 0.08, 0, 0.32, 0, '#6ff0ff', 10);
    k.metal(); for (let i = 0; i < 3; i++) { const a = i * 2.094; k.limb([[Math.cos(a) * 1.1, 0.3, Math.sin(a) * 1.1], [Math.cos(a) * 1.0, 1.6, Math.sin(a) * 1.0], [Math.cos(a) * 0.3, 2.5, Math.sin(a) * 0.3]], 0.1, BR, 0.06); }
    k.matte().cyl(1.0, 1.05, 0.2, 0, 0.3, 0, TEAM, 10);
    k.glow(1.5).cyl(0.8, 0.8, 0.1, 0, 0.45, 0, '#6ff0ff', 10);
    k.anim('bob', 0, 1.4, 0).glow(2.4).gem(0.35, 0, 1.4, 0, '#6ff0ff', 1, 1.5, 1);
  },
];

function roots(k, r, n, h = 0.8) { for (let i = 0; i < n; i++) { const a = i / n * PI * 2 + 0.3; k.limb([[Math.cos(a) * r * 0.4, h, Math.sin(a) * r * 0.4], [Math.cos(a) * r * 0.8, h * 0.5, Math.sin(a) * r * 0.8], [Math.cos(a) * r * 1.1, -0.2, Math.sin(a) * r * 1.1]], r * 0.16, BARK, r * 0.06); } }
function coral(k, x, y, z, s, col, seed = 1) {
  const R = rng(seed);
  for (let i = 0; i < 4; i++) { const a = i * 1.7 + R(), l = s * (0.6 + R() * 0.5); const m = [x + Math.cos(a) * l * 0.3, y + l * 0.5, z + Math.sin(a) * l * 0.3], e = [x + Math.cos(a) * l * 0.55, y + l, z + Math.sin(a) * l * 0.55]; k.limb([[x, y, z], m, e], s * 0.12, col, s * 0.07); k.ball(s * 0.11, ...e, col, 1, 1, 1, 0); }
}
function shroom(k, x, y, z, r, h, col) {
  k.cyl(r * 0.22, r * 0.32, h, x, y, z, SHELL, 7);
  k.lathe([[0, -r * 0.1], [r, 0], [r * 0.8, r * 0.4], [r * 0.4, r * 0.62], [0, r * 0.68]], x, y + h, z, col, 10);
}
const bloomB = [
  k => {
    k.cyl(2.6, 3.0, 1.0, 0, -0.6, 0, '#6d7a55', 10); k.dome(2.6, 0, 0.35, 0, MOSS, 0.25, 10);
    roots(k, 2.8, 7, 1.6);
    k.lathe([[1.7, 0], [1.2, 1.2], [0.95, 2.6], [1.2, 3.6], [0.6, 4.2]], 0, 0.3, 0, BARK, 10);
    for (let i = 0; i < 5; i++) { const a = i * 1.256; k.limb([[Math.cos(a) * 0.7, 3.4, Math.sin(a) * 0.7], [Math.cos(a) * 1.7, 4.3, Math.sin(a) * 1.7], [Math.cos(a) * 2.1, 4.9, Math.sin(a) * 2.1]], 0.35, BARK, 0.15); k.ico(1.25, Math.cos(a) * 2.0, 5.1 + (i % 2) * 0.3, Math.sin(a) * 2.0, [CORAL2, CORAL, '#ffb36b'][i % 3], 1.1, 0.7, 1.1, 1, a); }
    k.ico(1.6, 0, 6.0, 0, CORAL, 1.1, 0.75, 1.1, 1);
    for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.5; frond(k, Math.cos(a) * 1.0, 2.6, Math.sin(a) * 1.0, 1.8, 0.5, a, 0.25, TEAM); }
    k.cyl(1.25, 1.4, 0.4, 0, 1.3, 0, TEAM, 10);
    k.glow(2.2).ball(0.5, 1.15, 2.1, 0, SPORE, 0.6, 1.2, 1);
    for (let i = 0; i < 8; i++) { const a = i * 0.785; k.ball(0.16, Math.cos(a) * 2.6, 4.2 - (i % 3) * 0.3, Math.sin(a) * 2.6, SPORE, 1, 1.4, 1, 0); }
    k.anim('spin', 0, 7.4, 0); for (let i = 0; i < 3; i++) k.ball(0.18, Math.cos(i * 2.1) * 1.2, 7.4, Math.sin(i * 2.1) * 1.2, SPORE, 1, 1, 1, 0);
  },
  k => {
    k.cyl(1.7, 2.0, 0.9, 0, -0.6, 0, '#6d7a55', 9); roots(k, 1.8, 5, 0.8);
    k.ball(1.1, 0, 1.2, 0, '#c98f5a', 1, 1.15, 1);
    for (let i = 0; i < 6; i++) frond(k, 0, 1.6, 0, 1.9, 0.55, i * 1.047, 0.6, i % 2 ? TEAM : LEAF);
    k.anim('bob', 0, 2.9, 0).glow(2.2).ball(0.35, 0, 2.9, 0, SPORE);
  },
  k => {
    k.cyl(2.0, 2.2, 1.0, 0, -0.6, 0, '#8a7a68', 10);
    k.ring(1.75, 0.35, 0, 0.45, 0, SHELL, 'y', 14);
    k.glow(0.9).cyl(1.6, 1.6, 0.1, 0, 0.42, 0, '#3fd6b0', 12); k.matte();
    // a great open clam
    k.ball(1.5, -0.7, 0.55, 0, CORAL, 1, 0.35, 1.15);
    k.at(-1.9, 0.7, 0, 0, 1.0); k.ball(1.5, 1.3, 0, 0, CORAL2, 1, 0.3, 1.15);
    for (let i = -3; i <= 3; i++) k.beam([0.1, 0.3, i * 0.12], [2.6 - Math.abs(i) * 0.22, 0.22, i * 0.5], 0.13, i % 2 ? TEAM : SHELL, 0.1);
    k.end();
    k.glow(1.2).ball(0.4, -0.9, 1.2, 0, '#fff4e0'); k.matte();
    for (let i = 0; i < 4; i++) k.ball(0.3, 0.3 + (i % 2) * 0.6, 0.6, (i - 1.5) * 0.5, i % 2 ? TEAM : '#f4e3c0', 1, 1.2, 1, 0);
    coral(k, 1.2, 0.4, 1.3, 1.3, CORAL2, 3); coral(k, 1.0, 0.4, -1.4, 1.0, '#ffb36b', 5);
  },
  k => {
    k.cyl(2.2, 2.5, 1.0, 0, -0.6, 0, '#6d6a58', 10);
    k.lathe([[2.1, 0], [1.9, 1.2], [1.4, 2.4], [1.5, 3.0], [1.1, 3.0], [0.9, 2.2]], 0, 0.3, 0, BARK, 10, true);
    roots(k, 2.4, 6, 1.2);
    k.glow(1.8).cyl(1.15, 1.15, 0.1, 0, 2.9, 0, SPORE, 10); k.ball(0.7, 1.75, 1.1, 0, '#ffcf70', 0.5, 1.2, 1); k.matte();
    k.ring(1.75, 0.2, 0, 1.9, 0, TEAM, 'y', 12);
    shroom(k, -0.8, 2.8, 0.8, 1.2, 1.4, TEAM); shroom(k, -0.6, 2.8, -1.0, 0.9, 0.9, CORAL2); shroom(k, 0.6, 0.3, 1.9, 0.6, 1.0, CORAL); shroom(k, 0.4, 0.3, -2.0, 0.5, 0.7, TEAM);
    for (let i = 0; i < 4; i++) frond(k, 0.8, 3.1, (i - 1.5) * 0.5, 1.4, 0.4, (i - 1.5) * 0.5, 0.5, LEAF);
  },
  k => {
    roots(k, 1.2, 5, 0.7);
    k.limb([[0, 0, 0], [-0.2, 1.4, 0], [0.1, 2.6, 0], [0, 3.3, 0]], 0.5, '#5d7f45', 0.28);
    for (let i = 0; i < 5; i++) { const a = i * 2.4; k.beam([0, 0.6 + i * 0.5, 0], [Math.cos(a) * 0.8, 1.0 + i * 0.5, Math.sin(a) * 0.8], 0.1, SHELL, 0.01); }
    for (let i = 0; i < 6; i++) frond(k, 0, 3.2, 0, 1.2, 0.4, i * 1.047, 0.7, i % 2 ? TEAM : CORAL2);
    k.anim('bob', 0, 3.7, 0).ball(0.45, 0, 3.7, 0, CORAL); k.glow(2.2).ball(0.25, 0.3, 3.8, 0, SPORE);
  },
  k => {
    k.cyl(1.3, 1.5, 0.8, 0, -0.6, 0, '#6d7a55', 9);
    for (let i = 0; i < 7; i++) frond(k, 0, 0.3, 0, 1.5, 0.45, i * 0.9, 0.9, i % 2 ? TEAM : TEAL);
    k.cyl(0.15, 0.3, 1.0, 0, 0.2, 0, LEAF, 6);
    k.anim('bob', 0, 1.6, 0).glow(2.2).ball(0.45, 0, 1.6, 0, '#6ff0ff', 1, 1.2, 1);
  },
];

function deck(k, r, y) {
  k.matte();
  for (let i = 0; i < 6; i++) { const a = i * 1.047; k.beam([Math.cos(a) * r, -0.6, Math.sin(a) * r], [Math.cos(a) * r * 0.85, y, Math.sin(a) * r * 0.85], 0.14, WOOD2); }
  k.cyl(r, r, 0.25, 0, y, 0, WOOD, 8, true);
  k.cyl(r * 1.02, r * 1.02, 0.1, 0, y + 0.02, 0, IRON2, 8, true);
}
function coil(k, x, y, z, h, r) {
  k.metal(0.7).cyl(r * 0.5, r * 0.7, h, x, y, z, IRON, 8);
  for (let i = 0; i < 4; i++) k.ring(r * (1 - i * 0.12), r * 0.22, x, y + h * (0.3 + i * 0.18), z, COP, 'y', 10);
  k.glow(2.6).ball(r * 0.75, x, y + h + r * 0.4, z, VOLT); k.matte();
}
const stormB = [
  k => {
    deck(k, 2.9, 0.5);
    k.cyl(1.7, 2.1, 2.2, 0, 0.7, 0, '#59607a', 8, true);
    k.cyl(1.95, 2.02, 0.45, 0, 1.6, 0, TEAM, 8, true);
    k.cyl(2.2, 1.8, 0.35, 0, 2.9, 0, WOOD, 8, true);
    k.cyl(1.1, 1.3, 1.6, 0, 3.2, 0, WOOD, 8, true);
    k.glow(1.6); for (let i = 0; i < 8; i++) { const a = i * PI / 4 + PI / 8; k.box(0.3, 0.5, 0.3, Math.cos(a) * 1.14, 3.8, Math.sin(a) * 1.14, '#ffcf70', 0, -a); k.box(0.3, 0.4, 0.3, Math.cos(a) * 1.93, 1.0, Math.sin(a) * 1.93, '#ffcf70', 0, -a); }
    k.matte().cone(1.6, 1.5, 0, 4.8, 0, IRON, 8);
    coil(k, 0, 5.8, 0, 1.4, 0.45);
    for (let i = 0; i < 3; i++) {
      const a = i * 2.094 + 0.4, x = Math.cos(a) * 2.4, z = Math.sin(a) * 2.4;
      k.beam([x, 0.6, z], [x, 5.2, z], 0.1, WOOD2);
      k.at(x, 0, z, -a); k.beam([0, 4.8, -0.9], [0, 4.8, 0.9], 0.05, WOOD2); sail(k, 0.05, 3.0, 0, 1.8, 1.9, i ? CANVAS : TEAM, 0.35); k.end();
      banner(k, x, 5.0, z, 0.8, 0.9, WOOD2);
    }
    k.anim('spin', 0, 7.5, 0).glow(2); for (let i = 0; i < 3; i++) k.gem(0.15, Math.cos(i * 2.1) * 0.9, 7.5, Math.sin(i * 2.1) * 0.9, VOLT);
  },
  k => {
    deck(k, 1.8, 0.4);
    k.box(1.6, 1.1, 1.6, -0.3, 0.65, 0, WOOD, 0.05); k.slab([[-1, 0], [1, 0], [0, 0.8]], 1.9, -0.3, 1.75, 0, TEAM);
    k.beam([0.9, 0.6, 0.6], [0.9, 4.4, 0.6], 0.12, WOOD2, 0.08);
    k.metal().ring(0.4, 0.07, 0.9, 3.6, 0.6, COP); k.matte();
    k.anim('bob', 0.9, 4.6, 0.6).ball(0.6, 0.6, 4.9, 0.6, CANVAS, 1.7, 0.9, 0.9); k.ball(0.62, 0.6, 4.9, 0.6, TEAM, 0.5, 0.93, 0.93);
    k.still(); banner(k, -0.3, 2.4, 0, 1.2, 0.8, WOOD2);
    k.box(0.5, 0.5, 0.5, 1.0, 0.65, -0.8, '#a07a55'); k.cyl(0.25, 0.25, 0.6, 0.4, 0.65, -1.2, COP, 8);
  },
  k => {
    k.box(3.8, 0.9, 3.0, 0, -0.6, 0, WOOD2);
    // upturned hull hall
    k.hull([[-1.8, 0.9, 0.3, 1.3], [-0.8, 1.35, 0.3, 1.9], [0.8, 1.3, 0.3, 1.9], [1.9, 0.5, 0.3, 1.2]], WOOD);
    k.at(0, 3.3, 0, 0, 0, PI); k.hull([[-1.7, 0.9, 0.9, 1.5], [-0.8, 1.4, 0.4, 1.5], [0.8, 1.35, 0.4, 1.5], [1.8, 0.5, 1.0, 1.5]], TEAM); k.end();
    k.box(3.9, 1.0, 1.0, 0, 1.2, 0, WOOD);
    for (let i = -1; i <= 1; i++) k.box(0.15, 1.7, 2.85 - Math.abs(i) * 0.3, i * 1.0, 0.3, 0, IRON);
    k.glow(1.5).box(0.1, 0.9, 0.7, 1.93, 0.3, 0, '#ffcf70'); k.box(0.8, 0.4, 2.75, 0, 1.0, 0, '#ffcf70'); k.matte();
    k.beam([-0.5, 2.6, 0], [-0.5, 4.3, 0], 0.08, WOOD2); k.beam([-0.5, 4.0, -0.9], [-0.5, 4.0, 0.9], 0.05, WOOD2);
    sail(k, -0.45, 3.0, 0, 1.0, 1.8, CANVAS, 0.3);
  },
  k => {
    deck(k, 2.4, 0.4);
    k.both(s => { for (let i = -1; i <= 1; i++) k.beam([i * 1.4, 0.6, s * 1.6], [i * 1.4, 3.6, s * 1.3], 0.13, IRON); k.box(3.4, 0.25, 0.3, 0, 3.5, s * 1.3, COP); k.box(3.0, 1.2, 0.15, 0, 0.65, s * 1.6, TEAM); });
    for (let i = -1; i <= 1; i++) k.box(0.2, 0.2, 2.9, i * 1.4, 3.7, 0, IRON);
    k.anim('bob', 0, 2, 0);
    k.hull([[-1.5, 0.4, 1.6, 2.3], [-0.5, 0.75, 1.3, 2.3], [0.8, 0.65, 1.4, 2.3], [1.7, 0.05, 2.0, 2.4]], WOOD);
    k.box(2.0, 0.1, 1.0, 0, 2.3, 0, CANVAS); k.glow(2).ball(0.3, 0, 1.3, 0, VOLT, 2, 0.6, 1);
    k.still().matte(); coil(k, -1.9, 0.6, 0, 3.6, 0.4);
    banner(k, 1.4, 3.8, 1.3, 1.2, 0.9, WOOD2);
  },
  k => {
    deck(k, 1.15, 0.3);
    for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.78; k.beam([Math.cos(a) * 0.95, 0.5, Math.sin(a) * 0.95], [Math.cos(a) * 0.35, 3.0, Math.sin(a) * 0.35], 0.09, IRON); }
    k.cyl(0.75, 0.6, 0.5, 0, 1.5, 0, TEAM, 8, true); k.cyl(0.7, 0.5, 0.25, 0, 2.9, 0, WOOD, 8, true);
    coil(k, 0, 3.1, 0, 1.1, 0.42);
  },
  k => {
    deck(k, 1.3, 0.3);
    k.metal().cyl(0.6, 0.7, 1.0, 0, 0.55, 0, COP, 10); k.glow(1.8).cyl(0.63, 0.63, 0.4, 0, 0.9, 0, '#6ff0ff', 10);
    k.matte().beam([0, 1.5, 0], [0, 2.8, 0], 0.08, IRON);
    k.anim('spin', 0, 2.8, 0);
    for (let i = 0; i < 4; i++) { k.at(0, 2.8, 0, i * PI / 2); k.beam([0, 0, 0], [1.1, 0, 0], 0.04, WOOD2); k.plate([[0.3, 0], [1.15, 0], [1.15, 0.5]], 0.04, 0, 0, 0, i % 2 ? TEAM : CANVAS); k.end(); }
  },
];

export const UNIT_MODELS = [sunUnits, bloomUnits, stormUnits];
export const BLD_MODELS = [sunB, bloomB, stormB];
// Muzzle heights for effects, per faction and role.
export const MUZZLE = [[0.9, 0.9, 0.9, 1.05, 1.8, 1.9], [0.8, 0.6, 0.6, 1.0, 1.9, 1.5], [0.6, 1.0, 0.6, 1.45, 1.6, 2.7]];
export const BLD_TOP = [[6.4, 4, 3.4, 4.2, 4.6, 2.6], [7, 3.3, 2.6, 4.8, 4.2, 2.2], [7.6, 5.4, 4.2, 4.6, 4.8, 3]];

const built = new Map();
export function model(key, detail = 1) {
  const id = key + detail;
  if (built.has(id)) return built.get(id);
  const k = new Kit(detail);
  const [kind, a, b] = key.split(':');
  if (kind === 'u') { k.ao = 0.5; UNIT_MODELS[a][b](k); }
  else if (kind === 'b') { k.ao = 1.6; BLD_MODELS[a][b](k); }
  else PROPS[kind](k, +a || 0);
  const g = k.build();
  built.set(id, g);
  return g;
}

// ------------------------------------------------------------------ props
const PROPS = {
  lode(k) {
    const R = rng(11);
    k.rock(1.5, 0, 0, 0, '#5b5560', 1.1, 0.5, 1.1, 1);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, d = i ? 0.5 + R() * 0.7 : 0, h = i ? 0.8 + R() * 1.1 : 2.3;
      k.at(Math.cos(a) * d, 0.2, Math.sin(a) * d, -a, i ? -0.35 - R() * 0.3 : 0.05);
      k.glow(0.35 + R() * 0.3); k.surf[1] = 0.6;
      const r = 0.22 + h * 0.1;
      k.cyl(r, r * 0.8, h * 0.7, 0, 0, 0, i % 3 ? '#f0a020' : '#ffc040', 5, true); k.cone(r, h * 0.35, 0, h * 0.7, 0, '#ffd860', 5);
      k.end();
    }
  },
  spire(k) {
    k.ao = 1;
    const ST = '#b9b2a6', ST2 = '#8d877f';
    k.cyl(2.2, 2.5, 1.0, 0, -0.7, 0, ST2, 8, true); k.cyl(1.5, 1.8, 0.4, 0, 0.3, 0, ST, 8, true);
    k.cyl(0.55, 0.95, 4.2, 0, 0.7, 0, ST, 4, true);
    k.cyl(0.75, 0.8, 0.5, 0, 2.2, 0, TEAM, 4, true);
    for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; k.limb([[Math.cos(a) * 1.5, 0.5, Math.sin(a) * 1.5], [Math.cos(a) * 1.5, 2.6, Math.sin(a) * 1.5], [Math.cos(a) * 0.9, 4.0, Math.sin(a) * 0.9]], 0.22, ST2, 0.1); }
    k.cyl(1.0, 0.5, 0.5, 0, 4.9, 0, ST2, 8, true);
    k.anim('spin', 0, 6.4, 0).glow(2.4).gem(0.7, 0, 6.4, 0, TEAM, 1, 1.6, 1);
    k.metal().at(0, 6.4, 0, 0, 0.6).ring(1.25, 0.07, 0, 0, 0, '#d8c08a', 'y', 20).end();
    k.at(0, 6.4, 0, 1.5, -0.6).ring(1.5, 0.05, 0, 0, 0, '#d8c08a', 'y', 20).end();
  },
  cache(k) {
    k.box(1.1, 0.6, 0.75, 0, 0, 0, '#7a4a2a', 0.05); k.tube(0.38, 1.1, 0, 0.6, 0, '#8f5a32', 'x', 8);
    k.metal(); for (const x of [-0.4, 0.4]) { k.box(0.12, 0.64, 0.8, x, 0, 0, BR); k.tube(0.41, 0.12, x, 0.6, 0, BR, 'x', 8); }
    k.glow(1.6).box(0.2, 0.22, 0.1, 0, 0.45, 0.4, '#ffe27a');
    k.anim('spin', 0, 1.9, 0).glow(1.8).gem(0.3, 0, 1.9, 0, '#ffd34d', 1, 1.4, 1);
  },
  salvage(k) {
    k.glow(0.9).gem(0.22, 0, 0.25, 0, '#ffc94d', 1, 1.3, 1).gem(0.15, 0.3, 0.15, 0.1, '#ffb02e', 1, 1.2, 1, 1).gem(0.13, -0.2, 0.13, 0.22, '#ffe27a');
  },
  scaffold(k) {
    for (let i = 0; i < 6; i++) { const a = i * PI / 3, b = a + PI / 3; const p = (t, y) => [Math.cos(t), y, Math.sin(t)]; k.beam(p(a, 0), p(a, 1), 0.025, '#c9a36b', 0.025, 4); k.beam(p(a, 0.5), p(b, 0.5), 0.018, '#c9a36b', 0.018, 4); k.beam(p(a, 1), p(b, 1), 0.018, '#c9a36b', 0.018, 4); k.beam(p(a, 0), p(b, 0.5), 0.014, '#a8834f', 0.014, 4); }
  },
  palm(k, v) {
    const R = rng(v + 3), lean = 0.5 + R() * 0.6, h = 3.2 + R();
    const pts = [0, 1, 2, 3, 4].map(i => [lean * (i / 4) ** 1.6, h * i / 4 - 0.2, 0]);
    k.limb(pts, 0.2, '#8a6a4c', 0.12);
    const [x, y, z] = pts[4];
    k.anim('cloth', x, y, z);
    for (let i = 0; i < 7; i++) frond(k, x, y, z, 1.9 + R() * 0.5, 0.36, i * 0.9 + R(), 0.45, i % 2 ? '#4f9a45' : '#6bb04a');
    k.still().ball(0.16, x + 0.15, y - 0.2, 0.1, '#5a3d22', 1, 1, 1, 0).ball(0.16, x - 0.1, y - 0.22, -0.12, '#5a3d22', 1, 1, 1, 0);
  },
  tree(k, v) {
    const R = rng(v + 20);
    k.beam([0, -0.3, 0], [0.1, 1.8, 0], 0.25, '#6e5040', 0.16);
    const cols = [['#3f8a4a', '#58a352', '#7ab85a'], ['#2f7a5c', '#3f9470', '#62b083'], ['#c9643c', '#e08a3c', '#f0b04a']][v % 3];
    k.ico(1.3, 0, 2.5, 0, cols[0], 1.1, 0.85, 1.1, 1, R() * 3).ico(1.0, 0.8, 2.2, 0.4, cols[1], 1, 0.85, 1, 1, R()).ico(0.95, -0.6, 2.4, -0.5, cols[1], 1, 0.85, 1, 1).ico(0.9, 0.1, 3.3, 0, cols[2], 1, 0.8, 1, 1, R());
  },
  pine(k, v) {
    k.cyl(0.15, 0.22, 1.2, 0, -0.3, 0, '#5a4034', 6);
    for (let i = 0; i < 4; i++) { const r = 1.3 - i * 0.28, y = 0.7 + i * 0.85; k.cone(r, 1.5, 0, y, 0, i % 2 ? '#2f5f5a' : '#2a5450', 7); k.cone(r * 0.72, 0.75, 0, y + 0.72, 0, '#eef5fa', 7); }
  },
  acacia(k, v) {
    const R = rng(v + 40), c = [['#a8742c', '#c48e38', '#d9a94a'], ['#9a4428', '#b85a30', '#cf7a3e'], ['#6f6a34', '#8a8038', '#a89848']][v % 3];
    k.limb([[0, -0.3, 0], [0.2, 1.2, 0], [-0.1, 2.3, 0.1]], 0.22, '#4a3a36', 0.14); k.beam([0.2, 1.3, 0], [1.0, 2.3, 0.3], 0.12, '#4a3a36', 0.07); k.beam([0.1, 1.6, 0], [-0.8, 2.4, -0.4], 0.1, '#4a3a36', 0.06);
    k.rock(1.2, 0, 2.6, 0, c[1], 1.3, 0.5, 1.2, 1).rock(0.9, 1.1, 2.4, 0.3, c[0], 1.2, 0.5, 1.1, 3).rock(0.85, -0.9, 2.5, -0.4, c[0], 1.2, 0.5, 1.1, 1).rock(0.8, 0.1 + R() * 0.2, 3.0, 0.1, c[2], 1.3, 0.45, 1.2, 3);
  },
  bush(k, v) { const c = [['#4d8f48', '#6aa850'], ['#8a6a3a', '#a8843e'], ['#5d7f78', '#dfeaf0']][v % 3]; k.ico(0.6, 0, 0.3, 0, c[0], 1.2, 0.8, 1, 0).ico(0.45, 0.5, 0.25, 0.2, c[1], 1, 0.8, 1, 0, 1); },
  rock(k, v) {
    const c = [['#8d8478', '#756d64'], ['#4a4044', '#5e5254'], ['#7d8794', '#98a3b0']][v % 3];
    k.rock(1.6, 0, 0.6, 0, c[0], 1.15, 1.25, 1, 1).rock(1.0, -0.3, 1.9, 0.1, c[0], 0.9, 1.0, 0.8, 3).rock(1.1, 1.2, 0.2, 0.6, c[1], 1, 1, 1, 2).rock(0.9, -1.0, 0.1, -0.5, c[1], 1, 1.4, 1, 3).rock(0.6, 0.2, 0.1, 1.3, c[0], 1, 0.8, 1, 4);
    if (v % 3 === 1) { k.glow(1.6).gem(0.3, 0.6, 1.5, 0.9, '#ff7a2e', 0.7, 2, 0.7, 0, -0.3).gem(0.22, -0.5, 1.2, 1.0, '#ffb347', 0.7, 2, 0.7); }
    if (v % 3 === 2) { k.rock(0.9, -0.3, 2.5, 0.1, '#f2f7fb', 0.9, 0.6, 0.9, 3); k.glow(0.5).gem(0.35, 1.3, 1.2, -0.6, '#9fe0ff', 0.7, 2.4, 0.7, 0, 0.3); }
    if (v % 3 === 0) k.ico(0.7, 0.9, 0.5, 1.2, '#5d8a40', 1.2, 0.7, 1, 0).ico(0.5, -1.2, 0.4, 0.8, '#6f9a48', 1.2, 0.7, 1, 0);
  },
  stack(k, v) { // sea stacks outside the field
    const c = [['#857c70', '#6f685f', '#4f7f3a'], ['#3e363a', '#544a4c', '#6a4a3a'], ['#6f7a88', '#8792a0', '#f0f6fb']][v % 3];
    const R = rng(v * 13 + 5), n = 3 + (v % 3);
    k.rock(7, 0, -1, 0, c[1], 1.8, 0.6, 1.3, 1);
    for (let i = 0; i < n; i++) {
      const a = i * 2.3 + R(), d = i ? 4 + R() * 5 : 0, r = i ? 2.2 + R() * 2 : 4.5, h = i ? 3 + R() * 6 : 8 + R() * 5;
      const x = Math.cos(a) * d, z = Math.sin(a) * d * 0.7;
      k.rock(r, x, h * 0.35, z, c[i % 2], 1.1, h / r * 0.75, 1, 1 + (i % 2) * 2);
      k.rock(r * 0.8, x + 0.3, h * 0.95, z, c[(i + 1) % 2], 1.05, 0.7, 1, 3);
      k.rock(r * 0.72, x + 0.3, h * 0.95 + r * 0.38, z, c[2], 1.1, 0.32, 1.05, 3);
    }
    for (let i = 0; i < 4; i++) k.rock(1.5 + R(), Math.cos(i * 1.7) * 12, 0, Math.sin(i * 1.7) * 8, c[i % 2], 1.2, 1, 1, i);
  },
  tuft(k, v) { const c = ['#7fae4e', '#b08a48', '#c8d8e0'][v % 3]; for (let i = 0; i < 4; i++) { const a = i * 1.6; k.beam([Math.cos(a) * 0.1, 0, Math.sin(a) * 0.1], [Math.cos(a) * 0.3, 0.5 + (i % 2) * 0.2, Math.sin(a) * 0.3], 0.07, c, 0.005, 3); } },
  crystal(k) { k.anim('bob', 0, 0, 0).glow(1.2).gem(0.16, 0, 0, 0, '#ffd34d', 1, 1.3, 1); },
};
