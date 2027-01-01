// Chunky soldiers, their arms, and the engines of war. Models face -z.
import { Mesh } from './mesh.js';

const STEEL = '#b9c0c8', STEEL_D = '#7d8590', IRON = '#4a4e58', LEATHER = '#6b4a30', LEATHER_D = '#47301f', SKIN = '#e8b48c', SKIN_D = '#c98f6a',
  GOLD = '#e8b83a', WOOD = '#8a5a34', WOOD_D = '#5a3a22', WOOD_L = '#b5824e', CLOTH = '#e9e0cc', MAIL = '#8a9099', DARK = '#2a2624';
const B = (fn, cap = 512) => { const m = new Mesh(cap); fn(m); return m.data(); };

// ---- body parts. Torso origin at the hips; head origin at the neck; limbs hang down from origin.
const torso = (cls) => B(m => {
  const wide = cls === 3 ? 1.15 : cls === 0 ? 1.06 : cls === 4 ? 0.94 : 1;
  m.push(0, 0, 0, 0, 0, 0, wide, 1, wide > 1 ? 1.08 : 1);
  // under-tunic
  m.col(cls === 0 || cls === 3 ? MAIL : cls === 4 ? '#5d6b45' : cls === 2 ? LEATHER : CLOTH); m.taper(0, -0.05, 0, 0.46, 0.28, 0.54, 0.32, 0.68);
  // tabard in team colour
  m.tint(1); m.taper(0, -0.02, 0, 0.4, 0.31, 0.44, 0.35, 0.62);
  m.tint(0.85); m.taper(0, -0.36, 0, 0.44, 0.33, 0.4, 0.31, 0.36); // skirt
  m.col(LEATHER_D); m.box(0, 0.06, 0, 0.5, 0.09, 0.35);
  m.col(GOLD); m.box(0, 0.06, -0.18, 0.1, 0.08, 0.03);
  if (cls === 0) { // breastplate over tabard edges, emblem
    m.col(STEEL); m.taper(0, 0.3, 0, 0.5, 0.36, 0.58, 0.38, 0.3); m.tint(1); m.box(0, 0.42, -0.195, 0.2, 0.26, 0.02); m.box(0, 0.42, 0.195, 0.2, 0.26, 0.02);
    m.col(GOLD); m.box(0, 0.45, -0.21, 0.06, 0.16, 0.02); m.box(0, 0.47, -0.21, 0.14, 0.05, 0.02);
    m.col(STEEL_D); m.box(0, 0.63, 0, 0.36, 0.08, 0.3);
  } else if (cls === 1) { // white apron with a green cross, satchel
    m.col('#f4f0e6'); m.box(0, 0.12, -0.175, 0.34, 0.78, 0.03); m.box(0, 0.36, 0.18, 0.3, 0.36, 0.03);
    m.col('#2fa35a', 0, 0.25); for (const z of [-0.195, 0.2]) { m.box(0, 0.38, z, 0.07, 0.22, 0.02); m.box(0, 0.38, z, 0.22, 0.07, 0.02); }
    m.col(LEATHER); m.beam(-0.24, 0.62, -0.17, 0.24, 0.05, -0.19, 0.06, 0.03); m.box(0.3, -0.05, 0, 0.16, 0.24, 0.28); m.col(LEATHER_D); m.box(0.31, 0.05, 0, 0.17, 0.06, 0.3);
  } else if (cls === 2) { // leather apron, bandolier of charges, pack
    m.col(LEATHER); m.box(0, 0.05, -0.18, 0.36, 0.7, 0.04);
    m.col(LEATHER_D); m.beam(0.25, 0.62, -0.2, -0.22, 0.08, -0.21, 0.08, 0.04);
    m.col(IRON); for (let i = 0; i < 3; i++) m.blob(0.14 - i * 0.12, 0.5 - i * 0.14, -0.24, 0.06, 0.06, 0.06, 0);
    m.col(WOOD); m.box(0, 0.36, 0.27, 0.4, 0.42, 0.2);
    m.push(-0.22, 0.68, 0.27, 0, 0, -Math.PI / 2); m.col('#b5452f'); m.cyl(0, 0, 0, 0.11, 0.11, 0.44, 7); m.pop();
  } else if (cls === 3) { // heavy lamellar and a bolt crate on the back
    m.col(STEEL_D); for (let i = 0; i < 3; i++) m.taper(0, 0.16 + i * 0.15, 0, 0.52, 0.37, 0.55, 0.38, 0.12);
    m.tint(1); m.box(0, 0.36, -0.2, 0.16, 0.5, 0.02);
    m.col(WOOD); m.box(0, 0.36, 0.32, 0.46, 0.5, 0.26); m.col(WOOD_D); m.box(0, 0.36, 0.32, 0.48, 0.08, 0.28);
    m.col(CLOTH); for (let i = 0; i < 4; i++) m.box(-0.15 + i * 0.1, 0.68, 0.32, 0.03, 0.16, 0.03);
  } else if (cls === 4) { // jerkin and quiver
    m.col(LEATHER); m.taper(0, 0.1, 0, 0.47, 0.3, 0.5, 0.33, 0.3);
    m.push(0.05, 0.3, 0.26, 0, 0, -0.5); m.col(LEATHER_D); m.cyl(0, -0.3, 0, 0.09, 0.11, 0.6, 6); m.col('#f0f0f0'); for (let i = 0; i < 4; i++) m.box(-0.05 + (i % 2) * 0.1, 0.38, -0.04 + (i >> 1) * 0.08, 0.03, 0.18, 0.06); m.pop();
    m.tint(0.9); m.taper(0, 0.52, 0, 0.62, 0.4, 0.4, 0.32, 0.16); // mantle
  }
  m.pop();
});

const face = (m, beard) => {
  m.col(SKIN); m.box(0, 0.2, 0, 0.36, 0.38, 0.36);
  m.col(DARK); m.box(-0.085, 0.23, -0.182, 0.055, 0.07, 0.01); m.box(0.085, 0.23, -0.182, 0.055, 0.07, 0.01);
  m.col(SKIN_D); m.box(0, 0.17, -0.195, 0.06, 0.08, 0.04);
  if (beard) { m.col(beard); m.box(0, 0.06, -0.03, 0.38, 0.13, 0.34); m.box(0, 0.0, -0.17, 0.2, 0.1, 0.06); }
  else { m.col('#7a3b2e'); m.box(0, 0.09, -0.182, 0.1, 0.025, 0.01); }
};
const head = (cls) => B(m => {
  if (cls === 0) { // great helm with plume
    m.col(STEEL); m.taper(0, -0.02, 0, 0.42, 0.42, 0.42, 0.42, 0.36); m.taper(0, 0.34, 0, 0.42, 0.42, 0.32, 0.32, 0.1);
    m.col(DARK); m.box(0, 0.24, -0.212, 0.32, 0.045, 0.01);
    m.col(GOLD); m.box(0, 0.17, -0.218, 0.05, 0.36, 0.015); m.box(0, 0.29, -0.216, 0.36, 0.035, 0.015);
    m.tint(1.15); m.taper(0, 0.43, 0.02, 0.08, 0.3, 0.06, 0.5, 0.2, 0, 0.08); m.tint(0.9); m.taper(0, 0.3, 0.3, 0.06, 0.12, 0.07, 0.16, 0.25, 0, -0.06);
  } else if (cls === 1) {
    face(m); m.col('#f4f0e6'); m.box(0, 0.36, 0.01, 0.4, 0.14, 0.4); m.box(0, 0.2, 0.17, 0.4, 0.4, 0.08); m.box(-0.195, 0.2, 0.04, 0.04, 0.36, 0.32); m.box(0.195, 0.2, 0.04, 0.04, 0.36, 0.32);
    m.tint(1); m.box(0, 0.32, 0.0, 0.42, 0.06, 0.42); m.col('#2fa35a'); m.box(0, 0.4, -0.2, 0.04, 0.1, 0.02);
  } else if (cls === 2) { // kettle hat and goggles
    face(m, '#6a4026'); m.col(IRON); m.cyl(0, 0.32, 0, 0.36, 0.34, 0.04, 8); m.col(STEEL_D); m.cyl(0, 0.35, 0, 0.24, 0.17, 0.16, 8);
    m.col(LEATHER_D); m.box(0, 0.25, 0, 0.38, 0.05, 0.38); m.col('#e0a040', 0, 0.3); m.box(-0.09, 0.25, -0.2, 0.11, 0.09, 0.04); m.box(0.09, 0.25, -0.2, 0.11, 0.09, 0.04);
    m.tint(1); m.box(0, 0.53, 0, 0.1, 0.06, 0.1);
  } else if (cls === 3) { // bascinet with nasal and aventail
    face(m, '#3a2a20'); m.col(MAIL); m.taper(0, -0.06, 0.02, 0.5, 0.44, 0.4, 0.4, 0.3); m.col(SKIN); m.box(0, 0.2, -0.2, 0.26, 0.16, 0.02);
    m.col(DARK); m.box(-0.07, 0.22, -0.212, 0.05, 0.06, 0.01); m.box(0.07, 0.22, -0.212, 0.05, 0.06, 0.01);
    m.col(STEEL); m.cyl(0, 0.28, 0, 0.27, 0.2, 0.16, 8, true, 0.39); m.cyl(0, 0.44, 0, 0.2, 0, 0.16, 8, false, 0.39); m.box(0, 0.22, -0.225, 0.04, 0.16, 0.03);
    m.tint(1); m.cyl(0, 0.28, 0, 0.28, 0.275, 0.06, 8, false, 0.39);
    m.col(STEEL_D); m.box(-0.3, 0.42, 0, 0.16, 0.06, 0.06); m.box(0.3, 0.42, 0, 0.16, 0.06, 0.06); m.col(CLOTH); m.taper(-0.38, 0.42, 0, 0.07, 0.07, 0.02, 0.02, 0.2); m.taper(0.38, 0.42, 0, 0.07, 0.07, 0.02, 0.02, 0.2);
  } else { // hood
    face(m); m.tint(0.8); m.box(0, 0.4, 0.02, 0.44, 0.1, 0.46); m.box(0, 0.2, 0.19, 0.44, 0.44, 0.1); m.box(-0.21, 0.2, 0.03, 0.06, 0.42, 0.42); m.box(0.21, 0.2, 0.03, 0.06, 0.42, 0.42);
    m.tint(0.7); m.push(0, 0.36, 0.22, 0, 1.9); m.cyl(0, 0, 0, 0.16, 0, 0.4, 4, false, 0.78); m.pop();
    m.col('#4d5a3a'); m.box(0, 0.08, -0.19, 0.38, 0.14, 0.04);
    m.col('#f0e8d0'); m.beam(0.2, 0.42, 0, 0.28, 0.68, 0.2, 0.03, 0.08);
  }
});
const arm = (cls) => B(m => { // unit-less: 0.62 long hanging down
  const sleeve = [MAIL, CLOTH, '#a89878', MAIL, '#5d6b45'][cls];
  m.col(sleeve); m.taper(0, -0.5, 0, 0.15, 0.16, 0.18, 0.19, 0.52);
  if (cls === 0 || cls === 3) { m.col(cls ? STEEL_D : STEEL); const k = cls === 3 ? 1.3 : 1.1; m.taper(0, -0.12, 0, 0.26 * k, 0.28 * k, 0.18 * k, 0.22 * k, 0.2); m.tint(1); m.box(0, -0.13, 0, 0.27 * k, 0.04, 0.29 * k); }
  else { m.tint(1); m.box(0, -0.08, 0, 0.2, 0.14, 0.21); }
  m.col(cls === 0 ? STEEL_D : LEATHER); m.box(0, -0.42, 0, 0.175, 0.16, 0.185);
  m.col(cls === 1 || cls === 4 ? SKIN : LEATHER_D); m.box(0, -0.57, 0, 0.14, 0.14, 0.15);
});
const leg = (cls) => B(m => {
  m.col(['#59606b', '#6a5a48', '#5a4a3c', '#59606b', '#4a4436'][cls]); m.taper(0, -0.6, 0, 0.18, 0.2, 0.22, 0.24, 0.62);
  if (cls === 0 || cls === 3) { m.col(STEEL); m.box(0, -0.42, -0.03, 0.21, 0.16, 0.24); }
  m.col(cls === 0 ? STEEL_D : LEATHER_D); m.box(0, -0.68, 0, 0.21, 0.26, 0.23); m.box(0, -0.76, -0.06, 0.22, 0.12, 0.34);
});
const cape = () => B(m => { m.tint(0.75); m.taper(0, -0.95, 0.04, 0.62, 0.04, 0.46, 0.04, 0.95); m.col(GOLD); m.box(0, -0.93, 0.04, 0.62, 0.05, 0.05); });

// ---- weapons. Grip at origin. Melee blades run along +y; ranged point along -z.
const WEAPON_MODELS = {
  sword: m => { m.col(LEATHER_D); m.box(0, 0, 0, 0.045, 0.22, 0.045); m.col(GOLD); m.box(0, -0.13, 0, 0.07, 0.06, 0.07); m.box(0, 0.12, 0, 0.28, 0.045, 0.07);
    m.col('#dfe5ec'); m.taper(0, 0.14, 0, 0.085, 0.025, 0.065, 0.02, 0.72); m.taper(0, 0.86, 0, 0.065, 0.02, 0.005, 0.005, 0.14); m.col(STEEL_D); m.box(0, 0.45, 0, 0.02, 0.55, 0.03); },
  shield: m => { // faces -z
    const o = [[-0.3, 0.36], [0.3, 0.36], [0.3, 0.0], [0.18, -0.3], [0, -0.5], [-0.18, -0.3], [-0.3, 0.0]];
    m.col(STEEL_D); m.slab(o, 0.05); m.tint(1); m.slab(o.map(([x, y]) => [x * 0.86, y * 0.86]), 0.07);
    m.col(GOLD); m.box(0, 0.0, -0.04, 0.08, 0.62, 0.02); m.box(0, 0.12, -0.04, 0.46, 0.08, 0.02); m.col(WOOD); m.slab(o.map(([x, y]) => [x * 0.8, y * 0.8]), 0.02, 0.04); m.col(LEATHER_D); m.box(0, 0.05, 0.06, 0.3, 0.06, 0.04); },
  shield2: m => { // round shield for the other crown
    m.push(0, 0, 0, 0, Math.PI / 2); m.col(IRON); m.cyl(0, -0.03, 0, 0.4, 0.4, 0.06, 10); m.tint(1); m.cyl(0, -0.04, 0, 0.35, 0.35, 0.08, 10); m.col(STEEL); m.cyl(0, -0.12, 0, 0.02, 0.12, 0.09, 8); m.pop();
    m.col('#e8c070'); for (let i = 0; i < 4; i++) { m.push(0, 0, -0.045, 0, 0, i * Math.PI / 2 + 0.785); m.box(0, 0.22, 0, 0.07, 0.2, 0.015); m.pop(); } },
  axes: m => { m.col(WOOD); m.box(0, 0.12, 0, 0.04, 0.46, 0.04); m.push(0, 0, 0, Math.PI / 2); m.col(STEEL); m.slab([[0, 0.24], [0.16, 0.18], [0.19, 0.3], [0.16, 0.42], [0, 0.34]], 0.03); m.pop(); },
  mace: m => { m.col(WOOD_D); m.box(0, 0.18, 0, 0.045, 0.6, 0.045); m.col(IRON); m.cyl(0, 0.42, 0, 0.06, 0.06, 0.2, 6); m.col(STEEL); for (let i = 0; i < 3; i++) { m.push(0, 0.52, 0, i * 1.047); m.box(0, 0, 0, 0.22, 0.16, 0.025); m.pop(); } m.col(STEEL); m.cyl(0, 0.62, 0, 0.04, 0, 0.08, 4); },
  hammer: m => { m.col(WOOD); m.box(0, 0.35, 0, 0.055, 1.05, 0.055); m.col(LEATHER_D); m.box(0, 0, 0, 0.065, 0.25, 0.065); m.col(IRON); m.box(0, 0.86, -0.02, 0.17, 0.19, 0.34); m.col(STEEL); m.box(0, 0.86, -0.21, 0.21, 0.23, 0.06); m.push(0, 0.86, 0.15, 0, Math.PI / 2); m.cyl(0, 0, 0, 0.07, 0, 0.2, 4, false, 0.78); m.pop(); },
  halberd: m => { m.col(WOOD); m.box(0, 0.5, 0, 0.05, 2.0, 0.05); m.col(STEEL); m.taper(0, 1.5, 0, 0.07, 0.03, 0.005, 0.005, 0.4);
    m.push(0, 0, 0, Math.PI / 2); m.slab([[0, 1.22], [0.26, 1.12], [0.3, 1.32], [0.26, 1.52], [0, 1.42]], 0.03); m.col(STEEL_D); m.slab([[0, 1.28], [-0.18, 1.3], [0, 1.38]], 0.03); m.pop(); m.tint(1); m.box(0, 1.1, 0, 0.07, 0.12, 0.07); },
  seax: m => { m.col(LEATHER); m.box(0, 0, 0, 0.04, 0.16, 0.045); m.col(IRON); m.box(0, 0.09, 0, 0.06, 0.03, 0.14); m.push(0, 0, 0, Math.PI / 2); m.col('#dfe5ec'); m.slab([[-0.03, 0.1], [0.05, 0.1], [0.05, 0.42], [-0.03, 0.56]], 0.02); m.pop(); },
  crossbow: m => {
    m.col(WOOD); m.box(0, 0.02, -0.22, 0.065, 0.075, 0.76); m.col(WOOD_D); m.box(0, 0.06, -0.36, 0.025, 0.008, 0.46);
    m.push(0, -0.02, 0.12, 0, -0.12); m.col(WOOD); m.box(0, -0.02, 0.1, 0.06, 0.12, 0.28); m.col(LEATHER_D); m.box(0, -0.02, 0.245, 0.066, 0.13, 0.02); m.pop();
    m.col(IRON); m.beam(0, -0.02, -0.12, 0, -0.1, 0.08, 0.02); m.box(0, 0.07, -0.18, 0.05, 0.04, 0.06); m.box(0, 0.02, -0.55, 0.08, 0.09, 0.1);
    m.col(GOLD); m.box(0, 0.02, -0.3, 0.072, 0.082, 0.025);
    for (const s of [-1, 1]) {
      m.col(STEEL_D); m.beam(0, 0.04, -0.57, s * 0.2, 0.04, -0.54, 0.035, 0.05); m.beam(s * 0.2, 0.04, -0.54, s * 0.36, 0.04, -0.45, 0.028, 0.04);
      m.col(LEATHER); m.box(s * 0.08, 0.04, -0.56, 0.05, 0.06, 0.05);
      m.col(CLOTH); m.beam(s * 0.36, 0.05, -0.45, 0, 0.075, -0.2, 0.01);
    }
    m.col(IRON); m.beam(-0.06, 0.02, -0.6, -0.07, 0.02, -0.72, 0.02); m.beam(0.06, 0.02, -0.6, 0.07, 0.02, -0.72, 0.02); m.beam(-0.08, 0.02, -0.72, 0.08, 0.02, -0.72, 0.02); },
  repeater: m => {
    m.col(WOOD_D); m.box(0, 0.02, -0.24, 0.08, 0.09, 0.86); m.push(0, -0.02, 0.16, 0, -0.1); m.box(0, -0.02, 0.08, 0.07, 0.13, 0.26); m.pop();
    // open-topped magazine with bolts showing
    m.col('#9a6c40'); for (const s of [-1, 1]) m.box(s * 0.038, 0.125, -0.38, 0.016, 0.12, 0.36); m.box(0, 0.125, -0.555, 0.09, 0.12, 0.016); m.box(0, 0.11, -0.205, 0.09, 0.09, 0.016);
    m.col(WOOD_L); for (let i = 0; i < 3; i++) m.box(-0.018 + i * 0.018, 0.17 - (i % 2) * 0.012, -0.38, 0.014, 0.014, 0.32);
    m.col(IRON); for (const z of [-0.48, -0.28]) m.box(0, 0.125, z, 0.1, 0.125, 0.025);
    for (const s of [-1, 1]) { m.beam(s * 0.055, 0.0, -0.24, s * 0.055, 0.14, -0.04, 0.02); }
    m.col(LEATHER_D); m.box(0, 0.14, -0.04, 0.13, 0.03, 0.03);
    for (const s of [-1, 1]) { m.col(WOOD); m.beam(0, 0.04, -0.63, s * 0.22, 0.04, -0.6, 0.04, 0.055); m.beam(s * 0.22, 0.04, -0.6, s * 0.42, 0.04, -0.5, 0.03, 0.045); m.col(CLOTH); m.beam(s * 0.42, 0.05, -0.5, s * 0.05, 0.07, -0.44, 0.01); }
    m.tint(1); m.box(0, 0.02, 0.06, 0.088, 0.098, 0.06); },
  bombard: m => {
    m.col(WOOD_D); m.box(0, -0.01, -0.08, 0.075, 0.08, 0.74); m.push(0, -0.03, 0.26, 0, 0.2); m.box(0, -0.02, 0.08, 0.07, 0.12, 0.22); m.pop();
    m.push(0, 0.075, -0.02, 0, -Math.PI / 2);
    m.col('#5a5c64'); m.cyl(0, 0, 0, 0.085, 0.072, 0.3, 10); m.cyl(0, 0.3, 0, 0.072, 0.078, 0.36, 10);
    m.col('#a8823e'); m.cyl(0, -0.02, 0, 0.095, 0.095, 0.05, 10); m.cyl(0, 0.28, 0, 0.088, 0.088, 0.04, 10); m.cyl(0, 0.6, 0, 0.085, 0.11, 0.1, 10);
    m.col('#5a5c64'); m.cyl(0, -0.07, 0, 0.04, 0.085, 0.05, 10); m.col('#a8823e'); m.cyl(0, -0.12, 0, 0.03, 0.025, 0.06, 6);
    m.col('#101010'); m.cyl(0, 0.7, 0, 0.075, 0.075, 0.004, 10); m.pop();
    m.col(IRON); m.box(0, 0.0, -0.2, 0.09, 0.1, 0.04); m.box(0, 0.0, -0.4, 0.09, 0.1, 0.04);
    m.col(IRON); m.beam(0.05, 0.0, 0.02, 0.06, 0.17, -0.06, 0.015); m.col('#ff8a30', 0, 1.5); m.box(0.06, 0.18, -0.065, 0.025, 0.025, 0.025); },
  longbow: m => { // vertical, string toward +z
    m.col(LEATHER_D); m.box(0, 0, 0, 0.05, 0.16, 0.06);
    for (const s of [-1, 1]) { let py = s * 0.08, pz = 0; for (let i = 1; i <= 4; i++) { const y = s * (0.08 + i * 0.17), z = 0.012 * i * i + (i === 4 ? -0.03 : 0); m.col(i % 2 ? WOOD : '#7a4c2a'); m.beam(0, py, pz, 0, y, z, 0.045 - i * 0.006); py = y; pz = z; } } },
  lance: m => { m.push(0, 0, 0.8, 0, -Math.PI / 2); for (let i = 0; i < 6; i++) { if (i % 2) m.col(CLOTH); else m.tint(1); m.cyl(0, i * 0.6, 0, 0.07 - i * 0.008, 0.062 - i * 0.008, 0.6, 6, false); } m.col(STEEL); m.cyl(0, 3.6, 0, 0.03, 0, 0.4, 6); m.cyl(0, 1.0, 0, 0.2, 0.07, 0.35, 8); m.pop(); },
  pot: m => { m.col('#a8552e'); m.blob(0, 0, 0, 0.13, 0.13, 0.13, 1); m.col(CLOTH); m.cyl(0, 0.1, 0, 0.05, 0.04, 0.08, 5); m.col('#ffa030', 0, 2); m.blob(0, 0.22, 0, 0.05, 0.07, 0.05, 0); },
};

// ---- projectiles, pointing -z, oversized for readability
const PROJ = {
  arrow: m => { m.col(WOOD_L); m.box(0, 0, 0, 0.03, 0.03, 0.9); m.col(STEEL); m.push(0, 0, -0.45, 0, -Math.PI / 2); m.cyl(0, 0, 0, 0.05, 0, 0.14, 4); m.pop(); m.tint(1.2); m.box(0, 0, 0.38, 0.12, 0.015, 0.18); m.box(0, 0, 0.38, 0.015, 0.12, 0.18); },
  bolt: m => { m.col(WOOD_D); m.box(0, 0, 0, 0.04, 0.04, 0.55); m.col(STEEL); m.box(0, 0, -0.3, 0.07, 0.07, 0.1); m.tint(1.3); m.box(0, 0, 0.22, 0.13, 0.02, 0.12); m.box(0, 0, 0.22, 0.02, 0.13, 0.12); },
  greatbolt: m => { m.col(WOOD); m.box(0, 0, 0, 0.12, 0.12, 2.4); m.col(IRON); m.push(0, 0, -1.2, 0, -Math.PI / 2); m.cyl(0, 0, 0, 0.2, 0, 0.6, 5); m.pop(); m.col('#ff7a20', 0, 1.5); m.blob(0, 0, -0.9, 0.24, 0.24, 0.3, 0); m.tint(1); m.box(0, 0, 1, 0.5, 0.03, 0.4); m.box(0, 0, 1, 0.03, 0.5, 0.4); },
  ball: m => { m.col('#2c2c30'); m.blob(0, 0, 0, 0.16, 0.16, 0.16, 1); m.col('#ff9030', 0, 2); m.blob(0, 0.14, 0, 0.07, 0.07, 0.07, 0); },
  boulder: m => { m.jit = 0.3; m.col('#8a847c'); m.blob(0, 0, 0, 0.9, 0.8, 0.85, 1, 0.3); },
  meteor: m => { m.jit = 0.4; m.col('#ff7a20', 0, 1.6); m.blob(0, 0, 0, 1.1, 1.1, 1.1, 1, 0.35); },
  bomb: m => { m.col('#7a3a22'); m.cyl(0, -0.35, 0, 0.25, 0.32, 0.35, 7); m.cyl(0, 0, 0, 0.32, 0.25, 0.35, 7); m.col(IRON); m.cyl(0, -0.05, 0, 0.34, 0.34, 0.1, 7, false); m.col('#ffa030', 0, 2); m.blob(0, 0.45, 0, 0.12, 0.15, 0.12, 0); },
  smoke: m => { m.col('#8a8f98'); m.blob(0, 0, 0, 0.14, 0.14, 0.14, 1); },
};

// ---- gadgets
const GADS = {
  satchel: m => { m.col(LEATHER); m.box(0, 0.2, 0, 0.6, 0.4, 0.4); m.col('#f4f0e6'); m.box(0, 0.41, 0, 0.5, 0.04, 0.34); m.col('#3fe07a', 0, 1); m.box(0, 0.44, 0, 0.3, 0.03, 0.09); m.box(0, 0.44, 0, 0.09, 0.03, 0.3); m.col('#6fbf5a'); m.blob(0.4, 0.15, 0.1, 0.15, 0.15, 0.15, 0); },
  supply: m => { // spans x, 3.6 wide
    for (let i = 0; i < 9; i++) { const h = 1.3 + (i % 2) * 0.1; m.col(i % 2 ? WOOD : WOOD_L); m.box(-1.6 + i * 0.4, h / 2 - 0.1, 0, 0.38, h, 0.18); }
    m.col(WOOD_D); m.box(0, 0.35, 0, 3.7, 0.14, 0.26); m.box(0, 0.98, 0, 3.7, 0.14, 0.26);
    for (const s of [-1.3, 1.3]) m.beam(s, 0.95, 0, s, 0, 0.8, 0.12);
    m.tint(1); m.box(0, 0.67, -0.15, 1.2, 0.42, 0.04);
    m.col(WOOD_L); m.box(0.6, 0.3, 0.75, 0.8, 0.6, 0.6); m.col(GOLD, 0, 0.4); m.box(0.6, 0.62, 0.75, 0.5, 0.05, 0.12); },
  keg: m => { m.col('#8a3a26'); m.cyl(0, 0, 0, 0.36, 0.44, 0.45, 8); m.cyl(0, 0.45, 0, 0.44, 0.36, 0.45, 8); m.col(IRON); m.cyl(0, 0.2, 0, 0.43, 0.44, 0.08, 8, false); m.cyl(0, 0.65, 0, 0.44, 0.42, 0.08, 8, false); m.col('#f0e0c0'); m.box(0, 0.45, -0.44, 0.25, 0.25, 0.02); },
};

// ---- engines
function horseBody(m) {
  const C = '#7a4a2c', D = '#3a261a';
  m.col(C); m.box(0, 1.35, 0, 0.72, 0.72, 1.9); m.taper(0, 1.0, -0.95, 0.66, 0.3, 0.7, 0.4, 0.7, 0, 0.05);
  m.col(C); m.beam(0, 1.5, -0.75, 0, 2.25, -1.25, 0.42, 0.5); // neck
  m.push(0, 2.25, -1.3, 0, -0.5); m.col(C); m.box(0, 0, -0.25, 0.36, 0.4, 0.8); m.col('#5e3820'); m.box(0, -0.04, -0.68, 0.3, 0.3, 0.2);
  m.col(DARK); m.box(0.185, 0.08, -0.15, 0.02, 0.07, 0.08); m.box(-0.185, 0.08, -0.15, 0.02, 0.07, 0.08);
  m.col(C); m.box(0.11, 0.28, 0.05, 0.08, 0.18, 0.08); m.box(-0.11, 0.28, 0.05, 0.08, 0.18, 0.08);
  m.col(STEEL); m.box(0, 0.21, -0.3, 0.26, 0.05, 0.6); m.pop();
  m.col(D); m.beam(0, 1.75, -0.55, 0, 2.5, -1.1, 0.12, 0.2); m.beam(0, 1.6, 0.95, 0, 0.8, 1.3, 0.16, 0.2);
  // caparison
  m.tint(1); m.taper(0, 0.82, 0, 0.86, 2.2, 0.78, 2.0, 0.95); m.col(GOLD); m.box(0, 0.86, 0, 0.88, 0.08, 2.22);
  m.tint(0.85); m.beam(0, 1.55, -0.85, 0, 2.1, -1.22, 0.48, 0.56);
  m.col(LEATHER_D); m.box(0, 1.82, 0.05, 0.6, 0.14, 0.7); m.box(0, 1.95, 0.4, 0.5, 0.25, 0.1);
}
const horseLeg = m => { m.col('#6a3f25'); m.taper(0, -0.6, 0, 0.18, 0.2, 0.26, 0.3, 0.65); m.taper(0, -1.0, 0, 0.15, 0.16, 0.17, 0.18, 0.42); m.col('#e8e0d0'); m.box(0, -0.92, 0, 0.19, 0.14, 0.2); m.col(DARK); m.box(0, -1.05, 0, 0.22, 0.12, 0.24); };
const wheel = (r, w = 0.25) => m => { m.push(0, 0, 0, 0, 0, Math.PI / 2); m.col(WOOD_D); m.cyl(0, -w / 2, 0, r, r, w, 10); m.col(IRON); m.cyl(0, -w / 2 - 0.01, 0, r * 1.02, r * 1.02, w * 0.4, 10, false); m.col(WOOD_L); m.cyl(0, -w / 2 - 0.02, 0, r * 0.78, r * 0.78, w + 0.04, 10); m.col(WOOD_D); m.box(0, 0, 0, r * 1.6, w + 0.08, 0.14); m.box(0, 0, 0, 0.14, w + 0.08, r * 1.6); m.col(IRON); m.cyl(0, -w / 2 - 0.1, 0, r * 0.22, r * 0.22, w + 0.2, 6); m.pop(); };

function ramBody(m) {
  m.jit = 0.06;
  m.col(WOOD_D); m.box(0, 0.95, 0, 3.2, 0.5, 5.6);
  m.col(WOOD); m.box(0, 1.8, 0, 3.0, 1.3, 5.0);
  // sloped armoured roof
  for (const s of [-1, 1]) {
    m.push(s * 0.95, 2.75, 0, 0, 0, -s * 0.62);
    for (let i = 0; i < 6; i++) { m.col(i % 2 ? IRON : '#5c616c'); m.box(0, 0, -2.5 + i, 2.5, 0.22, 0.96); }
    m.tint(1); m.box(0.1 * s, 0.13, 0, 1.0, 0.06, 5.6); m.col(GOLD); m.box(0.1 * s + 0.55 * s, 0.13, 0, 0.12, 0.07, 5.6);
    m.pop();
    m.col(IRON); for (let i = 0; i < 5; i++) m.box(s * 1.56, 1.75, -2 + i, 0.14, 1.1, 0.8);
    m.col(STEEL_D); for (let i = 0; i < 5; i++) { m.push(s * 1.62, 1.75, -2 + i, 0, 0, -s * Math.PI / 2); m.cyl(0, 0, 0, 0.14, 0, 0.4, 4); m.pop(); }
  }
  m.jit = 0;
  m.col(WOOD_D); m.box(0, 3.4, 0, 1.6, 0.3, 2.4);
  for (const z of [-2.55, 2.55]) { m.push(0, 2.4, z, Math.PI / 2); m.col(WOOD_D); m.gable(-0.1, 0.1, 0, -1.6, 1.6, 1.1); m.pop(); }
  // the ram itself
  m.push(0, 1.5, -1.5, 0, -Math.PI / 2); m.col(WOOD_D); m.cyl(0, 0, 0, 0.38, 0.38, 2.6, 8); m.col(IRON); m.cyl(0, 2.5, 0, 0.55, 0.6, 0.6, 8); m.col(STEEL_D); m.cyl(0, 3.1, 0, 0.6, 0.15, 0.7, 8); m.pop();
  m.col(IRON); m.push(0, 1.2, -2.9, 0, 0.5); m.box(0, 0, 0, 3.4, 1.2, 0.2); m.pop();
  // pennant
  m.col(WOOD_D); m.box(1.2, 3.6, 2.4, 0.1, 3, 0.1); m.tint(1.1); m.box(1.2, 4.7, 3.0, 0.05, 0.7, 1.2);
}
function ballista(m) {
  m.col(WOOD_D); m.cyl(0, 0, 0, 0.7, 0.6, 0.3, 8); m.box(0, 0.5, 0, 0.4, 0.5, 0.4);
  m.col(WOOD); m.box(0, 0.85, -0.4, 0.4, 0.3, 3.2);
  for (const s of [-1, 1]) { m.col(IRON); m.box(s * 0.45, 0.95, -1.5, 0.4, 0.7, 0.4); m.col(WOOD_L); m.beam(s * 0.5, 0.95, -1.5, s * 1.9, 0.95, -0.9, 0.18, 0.22); m.col(CLOTH); m.beam(s * 1.9, 0.95, -0.9, 0, 1.05, 0.3, 0.04); }
  m.col('#ff7a20', 0, 1.2); m.blob(0, 1.12, -2.0, 0.16, 0.16, 0.2, 0); m.col(WOOD_L); m.box(0, 1.08, -0.8, 0.1, 0.1, 2.4);
  m.tint(1); m.box(0, 1.0, -1.75, 1.6, 0.9, 0.08);
}
function mangonelBody(m) {
  m.jit = 0.08; m.col(WOOD_D);
  for (const s of [-1, 1]) { m.box(s * 1.2, 0.9, 0, 0.4, 0.4, 5); m.col(WOOD); m.beam(s * 1.2, 1, -1.6, s * 1.0, 3.4, -0.4, 0.32); m.beam(s * 1.2, 1, 1.0, s * 1.0, 3.4, -0.4, 0.32); m.tint(1); m.box(s * 1.43, 1.5, 0.2, 0.08, 0.9, 3.2); m.col(WOOD_D); }
  for (const z of [-2.2, 0, 2.2]) m.box(0, 0.9, z, 2.8, 0.35, 0.4);
  m.col(WOOD); m.box(0, 3.3, -0.4, 2.6, 0.4, 0.45); m.col(LEATHER); m.box(0, 3.3, -0.15, 0.8, 0.6, 0.3);
  m.col('#c8b48a'); m.push(-1.2, 1.3, 0.4, 0, 0, -Math.PI / 2); m.cyl(0, 0, 0, 0.3, 0.3, 2.4, 7); m.pop();
  m.jit = 0.2; m.col('#8a847c'); m.blob(0.6, 1.4, -1.6, 0.4, 0.4, 0.4, 0); m.blob(-0.5, 1.4, -1.7, 0.4, 0.4, 0.4, 0); m.blob(0, 1.4, -1.2, 0.35, 0.35, 0.35, 0);
}
const mangonelArm = m => { m.col(WOOD_L); m.taper(0, -0.3, 0, 0.34, 0.34, 0.22, 0.22, 4.0); m.col(WOOD_D); m.cyl(0, 3.5, 0, 0.3, 0.65, 0.45, 7); m.col(IRON); m.box(0, 1.2, 0, 0.38, 0.15, 0.38); m.box(0, 2.4, 0, 0.34, 0.15, 0.34); };
function skyBody(m) {
  m.col(WOOD); m.taper(0, -0.3, 0, 0.7, 3.6, 1.0, 4.4, 0.6);
  m.push(0, 0, -2.2, 0, -Math.PI / 2); m.col(WOOD_L); m.cyl(0, 0, 0, 0.5, 0.05, 1.6, 4, true, 0.785); m.pop();
  m.col(WOOD_D); m.beam(0, 0.1, 2, 0, 0.5, 5, 0.2);
  m.tint(1); m.push(0, 0.5, 4.6); m.hexa([[-0.3, 0, -0.6], [0.3, 0, -0.6], [1.8, 0, 1], [-1.8, 0, 1]], [[-0.3, 0.06, -0.6], [0.3, 0.06, -0.6], [1.8, 0.06, 1], [-1.8, 0.06, 1]]); m.box(0, 0.6, 0.4, 0.06, 1.2, 1.0); m.pop();
  m.tint(0.9); m.box(0, 0.0, 0, 1.04, 0.25, 3.0);
  // pilot
  m.tint(1); m.box(0, 0.6, 0.3, 0.5, 0.6, 0.35); m.col(SKIN); m.box(0, 1.1, 0.3, 0.34, 0.34, 0.34); m.col(LEATHER); m.box(0, 1.25, 0.32, 0.38, 0.14, 0.4); m.col(GOLD, 0, 0.3); m.box(0, 1.12, 0.12, 0.3, 0.08, 0.04);
  m.col(IRON); m.box(0, -0.1, -2.6, 0.25, 0.25, 1.4); m.col(WOOD_D); m.box(0, -0.1, -3.0, 1.6, 0.1, 0.15);
  m.col(WOOD_D); m.beam(0, 0.3, -0.6, 0, 1.6, -0.4, 0.12); m.beam(-0.5, -0.3, 0, -0.8, -0.9, 0, 0.08); m.beam(0.5, -0.3, 0, 0.8, -0.9, 0, 0.08); m.box(-0.8, -0.9, 0, 0.1, 0.1, 2.6); m.box(0.8, -0.9, 0, 0.1, 0.1, 2.6);
}
const skyWing = s => m => { // extends along +x*s
  const P = [[0, -1.0], [2.5, -1.5], [5.5, -0.6], [6.2, 0.6], [4.6, 0.7], [4.2, 1.5], [2.8, 1.1], [2.0, 1.8], [0, 1.3]];
  for (let i = 1; i < P.length - 1; i++) {
    if (i % 2) m.tint(1); else m.col('#efe4c8');
    const a = [s * 1.2, 0.1, -0.2], b = [s * P[i][0], 0, P[i][1]], c = [s * P[i + 1][0], -0.05, P[i + 1][1]];
    m.tri(...a, ...b, ...c); m.tri(...a, ...c, ...b);
  }
  m.tint(0.9); const r0 = [0, 0, -1], r1 = [s * 2.5, 0, -1.5], r2 = [s * 1.2, 0.1, -0.2], r3 = [0, 0, 1.3];
  for (const t of [[r0, r1, r2], [r0, r2, r3]]) { m.tri(...t[0], ...t[1], ...t[2]); m.tri(...t[0], ...t[2], ...t[1]); }
  m.col(WOOD_D); m.beam(0, 0.05, -1, s * 2.5, 0.05, -1.5, 0.14); m.beam(s * 2.5, 0.05, -1.5, s * 5.5, 0.05, -0.6, 0.1); m.beam(s * 5.5, 0.05, -0.6, s * 6.2, 0.03, 0.6, 0.07);
  for (const i of [5, 7]) m.beam(s * 1.2, 0.1, -0.2, s * P[i][0], 0, P[i][1], 0.06);
};

export function buildModels() {
  const out = {};
  for (let c = 0; c < 5; c++) { out['torso' + c] = torso(c); out['head' + c] = head(c); out['arm' + c] = arm(c); out['leg' + c] = leg(c); }
  out.cape = cape();
  for (const k in WEAPON_MODELS) out['w_' + k] = B(WEAPON_MODELS[k]);
  for (const k in PROJ) out['p_' + k] = B(PROJ[k]);
  for (const k in GADS) out['g_' + k] = B(GADS[k]);
  out.horse = B(horseBody); out.horseLeg = B(horseLeg);
  out.ram = B(ramBody, 4096); out.ballista = B(ballista); out.wheel = B(wheel(0.8, 0.4)); out.wheel2 = B(wheel(0.75, 0.25));
  out.mangonel = B(mangonelBody); out.marm = B(mangonelArm);
  out.sky = B(skyBody); out.wingR = B(skyWing(1)); out.wingL = B(skyWing(-1));
  // odds and ends
  out.v_arrow = B(m => { m.col('#c8a070'); m.box(0, 0, 0, 0.016, 0.016, 1.0); m.col(STEEL); m.push(0, 0, -0.5, 0, -Math.PI / 2); m.cyl(0, 0, 0, 0.028, 0, 0.1, 4); m.pop(); m.tint(1.1); m.box(0, 0, 0.4, 0.05, 0.006, 0.14); m.box(0, 0, 0.4, 0.006, 0.05, 0.14); });
  out.v_bolt = B(m => { m.col(WOOD_L); m.box(0, 0, 0, 0.022, 0.022, 0.5); m.col(STEEL); m.push(0, 0, -0.25, 0, -Math.PI / 2); m.cyl(0, 0, 0, 0.025, 0, 0.08, 4); m.pop(); m.tint(1.1); m.box(0, 0.01, 0.2, 0.05, 0.008, 0.08); });
  out.cube = B(m => { m.tint(1); m.box(0, 0, 0, 1, 1, 1); });
  out.glowcube = B(m => { m.tint(1, 1.5); m.box(0, 0, 0, 1, 1, 1); });
  out.rock = B(m => { m.jit = 0.3; m.tint(1); m.blob(0, 0, 0, 0.6, 0.5, 0.55, 0, 0.4); });
  out.shard = B(m => { m.tint(1); m.hexa([[-0.5, -0.5, -0.5], [0.5, -0.5, -0.4], [0.4, -0.5, 0.5], [-0.5, -0.5, 0.4]], [[-0.4, 0.4, -0.5], [0.5, 0.5, -0.3], [0.3, 0.3, 0.5], [-0.5, 0.5, 0.3]]); });
  out.flag = B(m => { m.tint(1); m.box(0.5, 0, 0, 1, 1, 0.04); }); // unit cloth hanging from x=0
  out.sails = B(m => { for (let i = 0; i < 4; i++) { m.push(0, 0, 0, 0, 0, i * Math.PI / 2); m.col(WOOD_D); m.box(0, 4.5, 0, 0.3, 9, 0.3); m.col('#f1e8d2'); m.box(1.0, 5.4, 0.05, 1.7, 6.6, 0.06); m.col(WOOD); for (let k = 0; k < 5; k++) m.box(1.0, 2.4 + k * 1.5, 0, 1.9, 0.1, 0.14); m.pop(); } m.col(WOOD_D); m.box(0, 0, 0, 0.8, 0.8, 0.8); });
  return out;
}

// First-person forearms: origin at the hand, arm running back along +z.
export function vmArm(cls, side) {
  return B(m => {
    const sleeve = [MAIL, CLOTH, '#a89878', MAIL, '#5d6b45'][cls];
    m.col(cls === 0 ? STEEL_D : cls === 1 || cls === 4 ? SKIN : LEATHER_D); m.box(0, 0, 0, 0.1, 0.1, 0.12);
    m.col(cls === 0 ? STEEL : SKIN_D); if (cls === 0 || cls === 1 || cls === 4) m.box(-side * 0.055, 0.02, -0.01, 0.03, 0.05, 0.08);
    m.push(0, 0, 0.05, 0, Math.PI / 2);
    m.col(cls === 0 ? STEEL : LEATHER); m.taper(0, 0, 0, 0.11, 0.11, 0.13, 0.13, 0.2);
    if (cls === 0) { m.col(GOLD); m.box(0, 0.2, 0, 0.14, 0.02, 0.14); }
    m.tint(1); m.taper(0, 0.2, 0, 0.135, 0.135, 0.15, 0.15, 0.12);
    m.col(sleeve); m.taper(0, 0.32, 0, 0.14, 0.14, 0.17, 0.17, 1.0);
    m.pop();
  });
}
