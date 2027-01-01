// Chunky, oversized food and cookware.
import * as THREE from 'three';
import { Kit, MAT, mix, shade } from './kit.js';
import { INGS, PARTS, PART, partsOf } from '../core/menu.js';

const TAU = Math.PI * 2;
const around = (n, r, f, off = 0) => { for (let i = 0; i < n; i++) { const a = off + i / n * TAU; f(Math.cos(a) * r, Math.sin(a) * r, a, i); } };

export const SOUP = { onionSoup: 0xd99a3a, tomatoSoup: 0xe8452c, mushSoup: 0xb08a68, rice: 0xfbf8ef, pasta: 0xf6d56a, patty: 0x7a3f22, sauce: 0xd8382a, fries: 0xff9a2a, nuggets: 0xe0a040 };

// ------------------------------------------------------------ whole
const WHOLE = {
  lettuce(k) {
    k.ball(0.17, 0, 0.15, 0, 0x8fd65a, { sy: 0.9, c2: 0xc4f08a });
    around(6, 0.11, (x, z, a, i) => k.ball(0.13, x, 0.13, z, i % 2 ? 0x4fae3a : 0x62c044, { sx: 0.5, sy: 1.05, sz: 1.1, ry: -a, rz: -0.35 }));
  },
  tomato(k) {
    k.ball(0.17, 0, 0.14, 0, 0xd8281e, { sy: 0.85, c2: 0xff5a40 });
    around(5, 0.06, (x, z, a) => k.ball(0.05, x, 0.285, z, 0x3f9a3a, { sx: 1.3, sy: 0.3, sz: 0.5, ry: -a }));
    k.cyl(0.015, 0.02, 0.06, 0, 0.28, 0, 0x3f8a3a, { seg: 6 });
  },
  cucumber(k) {
    k.push(0, 0.09, 0, 0.5);
    k.ball(0.09, 0, 0, 0, 0x2f7a3a, { sx: 2.6, c2: 0x4fae4a });
    for (let i = -1; i <= 1; i++) k.ball(0.02, i * 0.1, 0.085, 0.02 * i, 0x8fd67a);
    k.pop();
  },
  onion(k) {
    k.lathe([[0, 0], [0.1, 0.02], [0.17, 0.1], [0.16, 0.18], [0.08, 0.26], [0.02, 0.32], [0, 0.36]], 0, 0, 0, 0xc98a3a, { c2: 0xf2c878, seg: 14 });
    k.cone(0.025, 0.08, 0, 0.33, 0, 0x8a6a3a, { seg: 6 });
  },
  mushroom(k) {
    k.cyl(0.06, 0.08, 0.16, 0, 0, 0, 0xf4e8d4, { seg: 10 });
    k.dome(0.18, 0, 0.13, 0, 0xa8704a, { sy: 0.8, c2: 0xd8a878 });
    k.cyl(0.18, 0.16, 0.02, 0, 0.115, 0, 0xe8d4b8);
    around(4, 0.1, (x, z) => k.ball(0.03, x, 0.245, z, 0xf4e0c4, { sy: 0.4 }));
  },
  spud(k) {
    k.push(0, 0.1, 0, 0.6);
    k.ball(0.11, 0, 0, 0, 0x8a2850, { sx: 2.1, c2: 0xc8507a, warp: v => { const f = 1 - Math.abs(v.x) * 0.45; v.y *= f; v.z *= f; v.y += v.x * v.x * 0.3; } });
    k.ball(0.02, 0.05, 0.1, 0.02, 0x6a1a3a); k.ball(0.02, -0.08, 0.09, -0.02, 0x6a1a3a);
    k.pop();
  },
  meat(k) {
    k.ball(0.2, 0, 0.06, 0, 0xf6e6dc, { sx: 1.15, sy: 0.32, sz: 0.85 });
    k.ball(0.18, 0.01, 0.075, 0, 0xc8343e, { sx: 1.15, sy: 0.32, sz: 0.82, c2: 0xe85a60 });
    k.ball(0.04, 0.07, 0.125, 0.02, 0xfff4ea, { sy: 0.3 });
    k.cbox(0.14, 0.01, 0.02, -0.05, 0.132, -0.03, 0xffb0b0, 0.004, { ry: 0.5 });
  },
  bun(k) {
    k.cyl(0.17, 0.16, 0.07, 0, 0, 0, 0xe8b060);
    k.dome(0.18, 0, 0.08, 0, 0xd88a30, { sy: 0.75, c2: 0xf0b050 });
    around(6, 0.09, (x, z, a) => k.ball(0.016, x, 0.2, z, 0xfff4d8, { sx: 1.5, sy: 0.6, ry: a }));
    k.ball(0.016, 0, 0.215, 0, 0xfff4d8, { sx: 1.5, sy: 0.6 });
  },
  cheese(k) {
    k.push(0, 0.09, 0, 0.5);
    k.slab([[-0.18, -0.08], [0.18, -0.08], [0.18, 0.1]], 0.24, 0, 0, 0, 0xffc928, { bev: 0.015 });
    for (const [x, y, r] of [[0.08, -0.02, 0.035], [0.13, 0.04, 0.02], [-0.04, -0.05, 0.02]]) k.ball(r, x, y, 0.135, 0xe0a010, { sz: 0.2 });
    k.pop();
  },
  fish(k) {
    k.push(0, 0.1, 0, 0.4);
    k.ball(0.11, 0.02, 0, 0, 0x5a7a9a, { sx: 2.1, sy: 0.85, sz: 0.75, c2: 0x8aa8c4 });
    k.ball(0.1, 0.03, -0.03, 0, 0xd8e0e8, { sx: 2, sy: 0.6, sz: 0.78 });
    k.slab([[0, 0], [-0.14, 0.1], [-0.11, 0], [-0.14, -0.1]], 0.03, -0.18, 0, 0, 0x4a6a8a, { bev: 0.01 });
    for (const s of [-1, 1]) { k.ball(0.028, 0.16, 0.03, s * 0.055, 0xffffff); k.ball(0.015, 0.165, 0.03, s * 0.078, 0x111111); }
    k.cbox(0.2, 0.015, 0.17, 0, 0.0, 0, 0xff8a6a, 0.005);
    k.pop();
  },
  prawn(k) {
    k.push(0, 0.08, 0, 0.3);
    for (let i = 0; i < 6; i++) { const a = -0.4 + i * 0.62, r = 0.085 - i * 0.009; k.ball(r, Math.cos(a) * 0.13, 0, Math.sin(a) * 0.13, i % 2 ? 0xff8a6a : 0xff6a50, { c2: 0xffa080 }); }
    k.ball(0.06, Math.cos(3.3) * 0.13, 0, Math.sin(3.3) * 0.13, 0xe84a3a, { sx: 1.3, sy: 0.3 });
    k.ball(0.018, 0.16, 0.07, -0.06, 0x111111);
    k.pop();
  },
  rice(k) {
    k.box(0.26, 0.3, 0.18, 0, 0, 0, 0xf4ecd8, 0.05);
    k.box(0.27, 0.1, 0.19, 0, 0.08, 0, 0x3a7ad8, 0.03);
    k.box(0.2, 0.06, 0.12, 0, 0.29, 0, 0xe0d4b8, 0.02);
    k.ball(0.04, 0, 0.13, 0.095, 0xffffff, { sz: 0.3 });
  },
  nori(k) {
    k.cbox(0.34, 0.025, 0.34, 0, 0.02, 0, 0x24402e, 0.01, { ry: 0.3 });
    k.cbox(0.34, 0.025, 0.34, 0.01, 0.045, 0, 0x2f5a3c, 0.01, { ry: 0.1 });
    k.cbox(0.36, 0.07, 0.08, 0, 0.035, 0, 0xf4ecd8, 0.01, { ry: 0.1 });
  },
  pasta(k) {
    k.push(0, 0.08, 0, 0.5);
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; k.rod(0.018, 0.44, 0, Math.cos(a) * 0.05, Math.sin(a) * 0.05, i % 2 ? 0xf2cf6a : 0xe8bc50, { rz: Math.PI / 2, ry: (i % 3 - 1) * 0.08, seg: 5 }); }
    k.rod(0.075, 0.1, 0, 0, 0, 0x3a6ad8, { rz: Math.PI / 2 });
    k.pop();
  },
  chicken(k) {
    k.push(0, 0.1, 0, 0.6);
    k.ball(0.12, -0.05, 0, 0, 0xf0a898, { sx: 1.3, sy: 0.85, c2: 0xffc8b8 });
    k.rod(0.03, 0.16, 0.14, 0, 0, 0xfff4e4, { rz: Math.PI / 2, seg: 6 });
    k.ball(0.04, 0.22, 0, 0.025, 0xfff4e4); k.ball(0.04, 0.22, 0, -0.025, 0xfff4e4);
    k.pop();
  },
};

// ------------------------------------------------------------ chopped
const bits = (k, n, r, f) => { for (let i = 0; i < n; i++) { const a = i * 2.4, d = r * Math.sqrt((i + 0.5) / n); f(Math.cos(a) * d, Math.sin(a) * d, i, a); } };
const CHOP = {
  lettuce(k) { bits(k, 9, 0.17, (x, z, i, a) => k.ball(0.075, x, 0.03 + (i < 3 ? 0.04 : 0), z, [0x6cc04a, 0x8fd65a, 0x4fae3a][i % 3], { sy: 0.35, sx: 1.3, ry: a, rz: 0.3 })); },
  tomato(k) { for (let i = 0; i < 4; i++) { const x = -0.12 + i * 0.08, z = (i % 2) * 0.06 - 0.03; k.rod(0.1, 0.035, x, 0.05 + i * 0.012, z, 0xe8352a, { rz: 0.5, seg: 12 }); k.rod(0.075, 0.04, x, 0.05 + i * 0.012, z, 0xff7a60, { rz: 0.5, seg: 10 }); } },
  cucumber(k) { bits(k, 6, 0.14, (x, z, i) => { k.cyl(0.07, 0.07, 0.035, x, (i % 3) * 0.02, z, 0x2f7a3a, { seg: 10 }); k.cyl(0.058, 0.058, 0.04, x, (i % 3) * 0.02, z, 0xc8eca0, { seg: 10 }); }); },
  onion(k) { bits(k, 5, 0.12, (x, z, i, a) => k.ring(0.07, 0.022, x, 0.03 + i * 0.015, z, i % 2 ? 0xfff4e0 : 0xf0dcc0, { rx: Math.PI / 2 + 0.3, ry: a, ts: 12 })); },
  mushroom(k) { bits(k, 6, 0.14, (x, z, i, a) => { k.push(x, 0.03 + (i % 2) * 0.03, z, a); k.cbox(0.13, 0.04, 0.07, 0, 0, -0.03, 0xb8845a, 0.02); k.cbox(0.05, 0.04, 0.08, 0, 0, 0.03, 0xf4e8d4, 0.015); k.pop(); }); },
  spud(k) { bits(k, 8, 0.13, (x, z, i, a) => k.cbox(0.2, 0.045, 0.045, x, 0.03 + (i % 3) * 0.035, z, i % 3 ? 0xffa040 : 0xff8a30, 0.012, { ry: a * 0.7 })); },
  meat(k) { k.cyl(0.16, 0.16, 0.08, 0, 0, 0, 0xd8505a, { seg: 14 }); bits(k, 7, 0.12, (x, z, i) => k.ball(0.05, x, 0.08, z, i % 2 ? 0xe86a70 : 0xc84050, { sy: 0.5 })); },
  cheese(k) { for (let i = 0; i < 3; i++) k.cbox(0.24, 0.025, 0.24, (i - 1) * 0.03, 0.02 + i * 0.03, 0, i % 2 ? 0xffd84a : 0xffc21a, 0.008, { ry: i * 0.5 }); },
  fish(k) { for (let i = 0; i < 4; i++) { k.push(-0.12 + i * 0.08, 0.04 + i * 0.008, 0, 0.3, 1, 0, 0.35); k.cbox(0.1, 0.05, 0.22, 0, 0, 0, 0xff8a5c, 0.02); k.cbox(0.015, 0.055, 0.2, 0, 0.002, 0, 0xffd0b8, 0.005); k.pop(); } },
  prawn(k) { for (let i = 0; i < 3; i++) { k.push(-0.1 + i * 0.1, 0.05, (i % 2) * 0.05, 1.2); k.ring(0.07, 0.035, 0, 0, 0, 0xffb09a, { arc: 4, ts: 10 }); k.ball(0.035, 0.1, 0, 0, 0xff5a40, { sy: 0.5 }); k.pop(); } },
  chicken(k) { bits(k, 6, 0.13, (x, z, i, a) => k.cbox(0.11, 0.08, 0.1, x, 0.04 + (i < 2 ? 0.05 : 0), z, i % 2 ? 0xf6bcae : 0xffd0c4, 0.03, { ry: a })); },
};

export function ingredient(k, g, chopped) {
  const G = INGS[g];
  (chopped && G.chop ? CHOP[G.key] : WHOLE[G.key])(k);
}

// ------------------------------------------------------------ cookware
function plateBase(k, y = 0, dirty = false) {
  k.lathe([[0, 0.0], [0.18, 0.0], [0.2, 0.02], [0.3, 0.06], [0.31, 0.075], [0.29, 0.08], [0.2, 0.045], [0, 0.045]], 0, y, 0, dirty ? 0xd8d0c0 : 0xf4f7fb, { seg: 20 });
  k.ring(0.285, 0.012, 0, y + 0.078, 0, dirty ? 0x8a9aa8 : 0x5aa8e8, { ts: 20, rs: 4 });
  if (dirty) { k.ball(0.07, 0.05, y + 0.05, 0.03, 0x9a6a3a, { sy: 0.15 }); k.ball(0.04, -0.08, y + 0.05, -0.05, 0x7a8a3a, { sy: 0.15 }); }
}
function bowl(k, soup, key) {
  k.lathe([[0, 0.04], [0.12, 0.04], [0.22, 0.12], [0.26, 0.22], [0.24, 0.225], [0.2, 0.16]], 0, 0, 0, 0xffffff, { seg: 18, c2: 0xffffff });
  k.ring(0.252, 0.015, 0, 0.2, 0, 0xe8604a, { ts: 18, rs: 4 });
  k.cyl(0.235, 0.235, 0.02, 0, 0.185, 0, soup, { seg: 18 });
  garnish(k, key, 0.205, 0.14);
}
function garnish(k, key, y, r) {
  if (key === 'tomatoSoup' || key === 'sauce') { k.ring(r * 0.55, 0.014, 0, y, 0, 0xfff0e0, { arc: 4.5, ts: 12, rs: 4 }); k.ball(0.03, 0.02, y + 0.01, 0, 0x4fae3a, { sy: 0.4, sx: 1.5 }); }
  else if (key === 'onionSoup') { k.cyl(r * 0.6, r * 0.6, 0.03, 0, y - 0.01, 0, 0xc88a40, { seg: 10 }); k.cyl(r * 0.5, r * 0.55, 0.02, 0, y + 0.015, 0, 0xffe08a, { seg: 10 }); }
  else if (key === 'mushSoup') bits(k, 4, r * 0.8, (x, z, i, a) => k.cbox(0.07, 0.02, 0.05, x, y + 0.005, z, 0xf0dcc0, 0.008, { ry: a }));
}
function burger(k, has, x = 0, s = 1) {
  k.push(x, 0.045, 0, 0, s);
  let y = 0;
  if (has('bun')) { k.cyl(0.17, 0.155, 0.06, 0, y, 0, 0xe8b060); y += 0.06; }
  if (has('lettuce')) { around(8, 0.15, (a, b) => k.ball(0.08, a, y + 0.012, b, 0x6cc04a, { sy: 0.3 })); y += 0.03; }
  if (has('patty')) { k.cyl(0.19, 0.19, 0.08, 0, y, 0, 0x6a3420, { c2: 0x8a4a2a }); y += 0.08; }
  if (has('cheese')) { k.cbox(0.32, 0.025, 0.32, 0, y + 0.008, 0, 0xffc928, 0.008, { ry: 0.6 }); y += 0.025; }
  if (has('tomato')) { for (const o of [-0.1, 0.1]) k.cyl(0.12, 0.12, 0.035, o, y, o * 0.6, 0xee4030, { seg: 10 }); y += 0.035; }
  if (has('bun')) {
    k.dome(0.18, 0, y, 0, 0xd88a30, { sy: 0.7, c2: 0xf2b458 });
    around(6, 0.09, (a, b, an) => k.ball(0.015, a, y + 0.112, b, 0xfff4d8, { sx: 1.5, sy: 0.6, ry: an }));
  }
  k.pop();
}
function fries(k, x, z, s = 1) {
  k.push(x, 0.045, z, 0.3, s);
  k.cyl(0.13, 0.09, 0.18, 0, 0, 0, 0xe8352a, { seg: 4, ry: 0.78 });
  k.cyl(0.134, 0.125, 0.03, 0, 0.15, 0, 0xffffff, { seg: 4, ry: 0.78 });
  bits(k, 9, 0.08, (a, b, i, an) => k.cbox(0.035, 0.2, 0.035, a, 0.22 + (i % 3) * 0.02, b, i % 2 ? 0xff9a2a : 0xffb84a, 0.008, { rx: b * 3, rz: -a * 3, ry: an }));
  k.pop();
}
function nuggets(k, x, z, s = 1) {
  k.push(x, 0.045, z, 0, s);
  bits(k, 6, 0.14, (a, b, i, an) => k.ball(0.07, a, 0.04 + (i < 2 ? 0.06 : 0), b, 0xc87a20, { sx: 1.3, sy: 0.75, ry: an, c2: 0xf0b048 }));
  k.pop();
}
function plated(k, mask) {
  plateBase(k);
  if (!mask) return;
  const has = key => !!(mask & (1 << PART[key]));
  const keys = partsOf(mask).map(p => PARTS[p].key);
  const soup = keys.find(q => q.endsWith('Soup'));
  if (soup) return bowl(k, SOUP[soup], soup);
  if (has('pasta') || has('sauce')) {
    if (has('pasta')) {
      k.dome(0.2, 0, 0.045, 0, 0xf2cf6a, { sy: 0.5 });
      for (let i = 0; i < 5; i++) k.ring(0.06 + i * 0.03, 0.018, 0, 0.14 - i * 0.02, 0, i % 2 ? 0xffe08a : 0xe8bc50, { ts: 14, rs: 4, rx: Math.PI / 2 + (i % 2 ? 0.12 : -0.1) });
    }
    const y = has('pasta') ? 0.13 : 0.05;
    if (has('sauce')) { k.dome(0.13, 0, y, 0, 0xd8382a, { sy: 0.4 }); k.ball(0.04, 0.02, y + 0.055, 0, 0x4fae3a, { sy: 0.3, sx: 1.5 }); }
    if (has('patty')) { k.dome(0.13, 0, y, 0, 0x9a3a20, { sy: 0.4 }); around(3, 0.07, (x, z) => k.ball(0.045, x, y + 0.04, z, 0x6a3420)); }
    return;
  }
  if (has('nori') || has('rice')) {
    const fill = has('fish') ? 0xff8a5c : has('cucumber') ? 0x6cc04a : 0xffffff;
    if (has('nori') && has('rice')) {
      for (let i = 0; i < 4; i++) {
        const x = (i % 2 - 0.5) * 0.19, z = (Math.floor(i / 2) - 0.5) * 0.19;
        k.cyl(0.085, 0.085, 0.1, x, 0.045, z, 0x24402e, { seg: 12 });
        k.cyl(0.072, 0.072, 0.105, x, 0.045, z, 0xfbf8ef, { seg: 12 });
        if (fill !== 0xffffff) k.cyl(0.035, 0.035, 0.11, x, 0.045, z, fill, { seg: 8 });
      }
      return;
    }
    if (has('nori')) k.cbox(0.3, 0.015, 0.3, 0, 0.055, 0, 0x24402e, 0.005, { ry: 0.4 });
    if (has('rice')) k.dome(0.17, 0, 0.05, 0, 0xfbf8ef, { sy: 0.6 });
    const top = has('fish') ? 'fish' : has('cucumber') ? 'cucumber' : null;
    if (top) { k.push(0, has('rice') ? 0.12 : 0.06, 0, 0, 0.8); CHOP[top](k); k.pop(); }
    return;
  }
  if (has('bun') || has('patty') || has('cheese')) {
    if (has('fries')) { burger(k, has, -0.1, 0.8); fries(k, 0.16, 0.02, 0.95); } else burger(k, has);
    return;
  }
  if (has('fries') || has('nuggets')) {
    if (has('fries') && has('nuggets')) { fries(k, -0.11, 0, 1); nuggets(k, 0.12, 0.02, 0.85); }
    else if (has('fries')) fries(k, 0, 0, 1.25); else nuggets(k, 0, 0, 1.1);
    return;
  }
  // salads and sashimi
  k.push(0, 0.045, 0);
  if (has('lettuce')) {
    bits(k, 10, 0.17, (x, z, i, a) => k.ball(0.085, x, 0.03 + (1 - Math.hypot(x, z) / 0.2) * 0.06, z, [0x6cc04a, 0x8fd65a, 0x4fae3a][i % 3], { sy: 0.45, sx: 1.2, ry: a, rz: 0.3 }));
    if (has('tomato')) around(4, 0.11, (x, z, a) => k.ball(0.05, x, 0.1, z, 0xee4030, { sy: 0.7, ry: a }), 0.4);
    if (has('cucumber')) around(3, 0.08, (x, z) => { k.cyl(0.05, 0.05, 0.025, x, 0.12, z, 0x2f7a3a, { seg: 10 }); k.cyl(0.04, 0.04, 0.03, x, 0.12, z, 0xc8eca0, { seg: 10 }); }, 1.2);
  } else for (const q of keys) CHOP[q]?.(k);
  k.pop();
}

function ware(k, w, g, n, stage) {
  const part = g >= 0 ? PARTS[INGS[g].cook[w]] : null;
  const key = part?.key;
  const raw = g >= 0 ? new THREE.Color(INGS[g].color).getHex() : 0;
  const done = key ? SOUP[key] : 0;
  const c = stage === 3 ? 0x2a2422 : stage === 0 ? raw : stage === 1 ? mix(raw, done, 0.6) : done;
  if (w === 0) {
    k.lathe([[0, 0], [0.24, 0], [0.27, 0.04], [0.27, 0.3], [0.29, 0.32], [0.25, 0.32], [0.24, 0.06], [0, 0.06]], 0, 0, 0, 0x8a96a8, { seg: 18, c2: 0xc4cedc });
    for (const s of [-1, 1]) k.ring(0.06, 0.02, s * 0.31, 0.25, 0, 0x3a3f4a, { ts: 10, rs: 5 });
    if (!n) return;
    const lvl = 0.1 + 0.16 * (n / part.n);
    if (key === 'rice') { k.cyl(0.245, 0.245, 0.02, 0, 0.2, 0, stage === 3 ? c : stage ? 0xfbf8ef : 0xa8d0e8, { seg: 16 }); if (stage) k.dome(0.23, 0, 0.21, 0, stage === 3 ? c : 0xfbf8ef, { sy: stage === 2 ? 0.45 : 0.25 }); return; }
    if (key === 'pasta') {
      k.cyl(0.245, 0.245, 0.02, 0, 0.22, 0, stage === 3 ? c : 0x9ac8e0, { seg: 16 });
      if (stage === 0) for (let i = 0; i < 8; i++) k.rod(0.015, 0.36, Math.cos(i) * 0.06, 0.32, Math.sin(i) * 0.06, 0xf2cf6a, { rz: Math.cos(i * 2.4) * 0.4, rx: Math.sin(i * 2.4) * 0.4, seg: 4 });
      else for (let i = 0; i < 4; i++) k.ring(0.06 + i * 0.045, 0.02, 0, 0.25, 0, stage === 3 ? 0x3a302a : 0xf6d56a, { ts: 12, rs: 4 });
      return;
    }
    k.cyl(0.245, 0.245, 0.02, 0, lvl, 0, stage === 0 ? mix(raw, 0x9ac8e0, 0.35) : c, { seg: 16 });
    if (stage < 2) bits(k, 3 + n * 2, 0.17, (x, z, i, a) => k.cbox(0.07, 0.05, 0.06, x, lvl + 0.03, z, i % 2 ? raw : shade(raw, 1.2), 0.015, { ry: a }));
    else if (stage === 2) garnish(k, key, lvl + 0.025, 0.16);
    return;
  }
  if (w === 1) {
    k.lathe([[0, 0], [0.22, 0], [0.28, 0.09], [0.26, 0.1], [0.21, 0.03], [0, 0.03]], 0, 0, 0, 0x2e3038, { seg: 18, c2: 0x4a4e5a });
    k.cbox(0.3, 0.04, 0.07, 0.4, 0.09, 0, 0x8a5a3a, 0.015, { rz: 0.12 });
    if (!n) return;
    if (key === 'patty') { k.cyl(0.16, 0.16, 0.08, 0, 0.03, 0, c, { seg: 14, c2: shade(c, 1.15) }); if (stage === 2) for (let i = -1; i <= 1; i++) k.cbox(0.22, 0.01, 0.025, 0, 0.112, i * 0.07, 0x3a1a10, 0.004, { ry: 0.5 }); }
    else { k.cyl(0.23, 0.21, 0.04, 0, 0.03, 0, c, { seg: 16 }); if (stage < 2) bits(k, 6, 0.15, (x, z, i, a) => k.cbox(0.07, 0.05, 0.07, x, 0.08, z, 0xee4030, 0.015, { ry: a })); else if (stage === 2) garnish(k, key, 0.075, 0.15); }
    return;
  }
  // fryer basket
  k.box(0.44, 0.03, 0.4, 0, 0, 0, 0x6a707c, 0.01);
  for (const s of [-1, 1]) { k.box(0.44, 0.16, 0.025, 0, 0, s * 0.2, 0x9aa2b0, 0.01); k.box(0.025, 0.16, 0.4, s * 0.22, 0, 0, 0x9aa2b0, 0.01); k.box(0.47, 0.03, 0.04, 0, 0.15, s * 0.2, 0xc4cad4, 0.01); k.box(0.04, 0.03, 0.43, s * 0.22, 0.15, 0, 0xc4cad4, 0.01); }
  k.cbox(0.05, 0.04, 0.28, 0, 0.2, 0.33, 0x2a2a30, 0.015, { rx: -0.3 });
  if (!n) return;
  if (key === 'fries') bits(k, 12, 0.15, (x, z, i, a) => k.cbox(0.2, 0.045, 0.045, x, 0.1 + (i % 3) * 0.04, z, stage === 3 ? c : stage === 0 ? 0xffb070 : i % 2 ? c : shade(c, 1.15), 0.01, { ry: a, rz: (i % 3 - 1) * 0.3 }));
  else bits(k, 7, 0.14, (x, z, i, a) => k.ball(0.075, x, 0.13 + (i % 2) * 0.04, z, stage === 0 ? 0xf6bcae : c, { sx: 1.25, sy: 0.8, ry: a }));
}

function extinguisher(k) {
  k.cyl(0.11, 0.11, 0.36, 0, 0, 0, 0xd82020, { c2: 0xff4a3a });
  k.dome(0.11, 0, 0.36, 0, 0xff4a3a, { sy: 0.6 });
  k.cyl(0.113, 0.113, 0.1, 0, 0.14, 0, 0xffffff);
  k.cyl(0.04, 0.04, 0.08, 0, 0.41, 0, 0x333338, { seg: 8 });
  k.cbox(0.16, 0.03, 0.05, -0.03, 0.5, 0, 0x333338, 0.01, { rz: 0.2 });
  k.tube([[0.03, 0.46, 0], [0.16, 0.44, 0], [0.18, 0.3, 0.02]], 0.02, 0x222226);
  k.cone(0.05, 0.1, 0.18, 0.32, 0.02, 0x222226, { rx: Math.PI, seg: 8 });
}

const cache = new Map();
export function stageOf(it) { return it.bn ? 3 : it.ck >= 1 ? 2 : it.ck > 0.4 ? 1 : 0; }
export function sig(it) {
  switch (it.k) {
    case 'ing': return `i${it.g}.${it.c}`;
    case 'plate': return `p${it.m}`;
    case 'dirty': return `d${Math.min(it.n, 6)}`;
    case 'ware': return `w${it.w}.${it.g}.${it.n}.${it.n ? stageOf(it) : 0}`;
    default: return 'e';
  }
}
export function itemGeo(it) {
  const key = sig(it);
  let g = cache.get(key);
  if (g) return g;
  const k = new Kit();
  if (it.k === 'ing') ingredient(k, it.g, it.c);
  else if (it.k === 'plate') plated(k, it.m);
  else if (it.k === 'dirty') for (let i = 0; i < Math.min(it.n, 6); i++) { k.push((i % 2) * 0.02, 0, 0, i); plateBase(k, i * 0.06, true); k.pop(); }
  else if (it.k === 'ware') ware(k, it.w, it.g, it.n, stageOf(it));
  else extinguisher(k);
  g = k.geo();
  cache.set(key, g);
  return g;
}
export function stackGeo(n) {
  const key = 's' + n;
  if (!cache.has(key)) { const k = new Kit(); for (let i = 0; i < n; i++) plateBase(k, i * 0.055); cache.set(key, k.geo()); }
  return cache.get(key);
}
export function itemMesh(it) {
  const m = new THREE.Mesh(itemGeo(it), MAT.char);
  m.castShadow = true;
  m.userData.sig = sig(it);
  return m;
}
