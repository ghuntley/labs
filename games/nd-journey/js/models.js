// The cast and their belongings, built from primitives. Models face +Z.
import { THREE, Kit, G, litMaterial, glowSprite } from './kit.js';

// Every traveller is a grown adult with a past and a bad back.
export const CAST = [
  { name: 'Gaz', age: 46, bio: 'Unemployed cartographer', skin: '#e8a882', robe: '#d8452f', robe2: '#f6b73c', shirt: '#3b6e8f', hair: '#6b4a3a', grey: '#b9b2ad', beard: 'full', top: 'bald', glasses: '#ff9d2e', pants: '#5a6fa8', belly: 1.15 },
  { name: 'Bev', age: 58, bio: 'Retired actuary, current menace', skin: '#f0bfa0', robe: '#7b4bd1', robe2: '#5fe0c0', shirt: '#f4e04d', hair: '#d9d4e0', grey: '#ffffff', beard: '', top: 'bun', glasses: '#c04dff', pants: '#3f8f7a', belly: 1.0 },
  { name: 'Clive', age: 39, bio: 'Sells insurance to lighthouses', skin: '#a86e4c', robe: '#2f9e6e', robe2: '#f2e6c8', shirt: '#f08a3c', hair: '#2a1c18', grey: '#55463f', beard: 'tache', top: 'afro', glasses: '#35d6c4', pants: '#c9a36a', belly: 1.05 },
  { name: 'Rhonda', age: 51, bio: 'Pub trivia captain emeritus', skin: '#f2c2a5', robe: '#2f7fd8', robe2: '#ffd1e8', shirt: '#ff5f8f', hair: '#c4502a', grey: '#e08a5a', beard: '', top: 'bob', glasses: '#ffe14d', pants: '#4a4a6a', belly: 1.1 },
  { name: 'Moose', age: 44, bio: 'Knows a guy in every dimension', skin: '#d99a78', robe: '#e0a020', robe2: '#7a3fb0', shirt: '#4b4b55', hair: '#3a2a20', grey: '#8a7a70', beard: 'long', top: 'beanie', glasses: '#7ee05a', pants: '#6a7a4a', belly: 1.3 },
  { name: 'Dev', age: 35, bio: 'Perpetual postdoc in topology', skin: '#b97e58', robe: '#e0508f', robe2: '#ffe066', shirt: '#f5f0e6', hair: '#1f1a1a', grey: '#4a4040', beard: 'short', top: 'curly', glasses: '#4fb4ff', pants: '#3a5a8a', belly: 0.95 },
  { name: 'Shaz', age: 62, bio: 'Drove the tour bus in ’79', skin: '#eab596', robe: '#18a8b8', robe2: '#ff8a5c', shirt: '#8a5ad1', hair: '#eeeeee', grey: '#cfcfcf', beard: '', top: 'long', glasses: '#ff5f5f', pants: '#d8c8a0', belly: 1.0 },
  { name: 'Kev', age: 48, bio: 'Has opinions about grout', skin: '#8a5a40', robe: '#8aa832', robe2: '#fff0b0', shirt: '#d84a4a', hair: '#222222', grey: '#999999', beard: 'short', top: 'cap', glasses: '#ffb52e', pants: '#55556a', belly: 1.2 },
];

let MAT, GLASS;
export const mat = () => MAT ??= litMaterial();
const glassMat = () => GLASS ??= new THREE.MeshPhongMaterial({ vertexColors: true, transparent: true, opacity: 0.62, shininess: 120, specular: 0xffffff, emissive: 0x113322, depthWrite: false });

const part = (parent, x, y, z, build) => {
  const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g);
  const k = new Kit(); build(k); if (!k.empty) g.add(k.mesh(mat()));
  return g;
};

export function bongKit(k, glass, s = 1, tint = '#7dffcf') {
  // Base chamber, neck, stem and bowl. Origin at the bottom centre.
  const prof = [[0.001, 0], [0.13, 0.01], [0.17, 0.08], [0.16, 0.17], [0.07, 0.27], [0.058, 0.34], [0.058, 0.62], [0.075, 0.66], [0.07, 0.68]];
  glass.add(G.lathe('bong', prof, 16), tint, 0, 0, 0, s, s, s);
  k.add(G.lathe('bongw', [[0.001, 0.015], [0.125, 0.02], [0.155, 0.08], [0.15, 0.14], [0.001, 0.14]], 14), '#3fc7a0', 0, 0, 0, s, s, s);
  k.add(G.torus(0.25, 16), '#ffcf4a', 0, 0.665 * s, 0, 0.068 * s, 0.068 * s, 0.068 * s, Math.PI / 2);
  k.add(G.torus(0.25, 16), '#ff5fa2', 0, 0.45 * s, 0, 0.062 * s, 0.062 * s, 0.062 * s, Math.PI / 2);
  k.limb('#cfeee8', [0.08 * s, 0.14 * s, 0], [0.24 * s, 0.3 * s, 0], 0.022 * s);
  k.cyl('#ffcf4a', 0.25 * s, 0.32 * s, 0, 0.06 * s, 0.03 * s, 0.07 * s, 10);
  k.ball('#7ac943', 0.25 * s, 0.36 * s, 0, 0.045 * s, 0.025 * s, 0.045 * s, 1);
}

const tmpV = new THREE.Vector3();
export function makeCharacter(look = 0) {
  const c = { ...CAST[look % CAST.length] };
  c.mix = '#' + new THREE.Color(c.hair).lerp(new THREE.Color(c.grey), 0.45).getHexString();
  const root = new THREE.Group(), rig = new THREE.Group(); root.add(rig);
  const B = c.belly;
  c.dark = '#' + new THREE.Color(c.robe).multiplyScalar(0.45).getHexString(); c.mid = '#' + new THREE.Color(c.robe).lerp(new THREE.Color(c.robe2), 0.4).getHexString();

  const hips = part(rig, 0, 0.62, 0, k => { k.ball(c.pants, 0, 0, 0, 0.3 * B, 0.2, 0.24 * B); });
  const legs = [-1, 1].map(s => part(rig, s * 0.16, 0.6, 0, k => {
    k.limb(c.pants, [0, 0, 0], [0, -0.42, 0], 0.13, 0.11, 10);
    k.cyl('#f4f1ea', 0, -0.47, 0, 0.085, 0.085, 0.14, 10); // socks
    k.cyl(c.robe2, 0, -0.44, 0, 0.09, 0.09, 0.03, 10);
    k.rbox('#f4f1ea', 0, -0.54, 0.06, 0.17, 0.1, 0.3, 0.05);
    k.rbox('#6b4a32', 0, -0.585, 0.06, 0.2, 0.05, 0.34, 0.02); // sandals, with the socks
    k.box('#8a5f40', 0, -0.5, 0.1, 0.2, 0.04, 0.08);
  }));
  const torso = part(rig, 0, 0.62, 0, k => {
    k.ball(c.shirt, 0, 0.3, 0.05, 0.34 * B, 0.38, 0.3 * B, 3);
    k.add(G.cyl(1, 1, 16), c.robe2, 0, 0.36, 0.05 + 0.295 * B, 0.11, 0.02, 0.11, Math.PI / 2 - 0.15); // band logo
    // open dressing gown, following the belly
    const prof = y => { // radius of the gown at height y
      const t = (y - 0.3) / 0.42, body = 0.36 * B * Math.sqrt(Math.max(0, 1 - t * t)) + 0.035;
      return y < 0.3 ? Math.max(body, 0.36 * B + 0.035 + (0.3 - y) * 0.12) : Math.max(body, 0.2 + (0.72 - y) * 0.3);
    };
    const rows = 9, gap = 0.62, pts = [];
    for (let i = 0; i <= rows; i++) { const y = -0.28 + i / rows; pts.push(new THREE.Vector2(prof(y), y)); }
    const gown = new THREE.LatheGeometry(pts, 20, gap, Math.PI * 2 - gap * 2).toNonIndexed();
    const band = v => (v.y < -0.17 || (v.y > 0.39 && v.y < 0.5) ? c.robe2 : v.y > -0.06 && v.y < 0.05 ? c.mid : c.robe);
    const P = gown.attributes.position, mid = new THREE.Vector3();
    k.add(gown, (v, i) => { const j = i - i % 3; mid.set(0, 0, 0); for (let m = 0; m < 3; m++) mid.add(tmpV.fromBufferAttribute(P, j + m)); return band(mid.multiplyScalar(1 / 3)); }, 0, 0, 0.03, 1, 1, 0.92);
    const lining = new THREE.LatheGeometry(pts.slice().reverse().map(p => new THREE.Vector2(p.x - 0.012, p.y)), 20, gap, Math.PI * 2 - gap * 2).toNonIndexed();
    k.add(lining, c.dark, 0, 0, 0.03, 1, 1, 0.92);
    for (const s of [-1, 1]) for (let i = 0; i < rows; i++) {
      const p0 = pts[i], p1 = pts[i + 1], at = p => [s * Math.sin(gap) * p.x, p.y, Math.cos(gap) * p.x * 0.92 + 0.03];
      k.limb(c.robe2, at(p0), at(p1), 0.04, 0.04, 6);
    }
    k.add(G.hemi(16), c.robe, 0, 0.6, 0.02, 0.37, 0.17, 0.3);
    const belt = [0.1, 0.17].map(y => new THREE.Vector2(prof(y) + 0.015, y));
    k.add(new THREE.LatheGeometry(belt, 20, gap, Math.PI * 2 - gap * 2).toNonIndexed(), c.robe2, 0, 0, 0.03, 1, 1, 0.92);
    const bx = Math.sin(gap) * prof(0.13), bz = Math.cos(gap) * prof(0.13) * 0.92 + 0.05;
    k.ball(c.robe2, bx, 0.13, bz, 0.06, 0.06, 0.06, 1);
    k.limb(c.robe2, [bx, 0.13, bz], [bx + 0.05, -0.12, bz + 0.05], 0.028);
  });
  const head = part(torso, 0, 0.74, 0.02, k => {
    k.cyl(c.skin, 0, 0.02, 0, 0.11, 0.13, 0.16);
    k.ball(c.skin, 0, 0.27, 0, 0.27, 0.3, 0.27, 3);
    k.ball(c.skin, 0, 0.17, 0.06, 0.25, 0.18, 0.23, 2); // jowls
    for (const s of [-1, 1]) k.ball(c.skin, s * 0.27, 0.26, 0, 0.05, 0.08, 0.06, 1);
    k.ball(new THREE.Color(c.skin).lerp(new THREE.Color('#e0605a'), 0.35), 0, 0.24, 0.28, 0.075, 0.07, 0.075, 2); // nose
    const hc = (v) => (v.y < -0.55 || (Math.abs(v.x) > 0.8 && v.y < 0.2) ? c.mix : c.hair);
    if (c.beard === 'full' || c.beard === 'long') {
      k.ball(hc, 0, 0.1, 0.1, 0.275, 0.2, 0.24, 3);
      k.add(G.cone(10), c.hair, 0, c.beard === 'long' ? -0.14 : -0.06, 0.17, 0.19, c.beard === 'long' ? 0.42 : 0.24, 0.14, Math.PI);
      for (const s of [-1, 1]) k.ball(c.hair, s * 0.23, 0.22, 0.04, 0.07, 0.13, 0.13, 1);
    }
    if (c.beard === 'short') k.ball(hc, 0, 0.12, 0.07, 0.262, 0.17, 0.235, 3);
    if (c.beard) for (const s of [-1, 1]) k.add(G.ball(2), c.beard === 'tache' ? c.hair : c.grey === '#b9b2ad' ? '#8d7566' : c.hair, s * 0.085, 0.165, 0.285, 0.11, 0.045, 0.06, 0, 0, s * -0.3);
    // hair
    const cap = (r = 0.29, y = 0.31, sy = 1) => k.add(G.hemi(16), hc, 0, y, -0.02, r, r * sy, r, -0.25);
    switch (c.top) {
      case 'bald':
                for (const s of [-1, 1]) k.ball(c.hair, s * 0.235, 0.31, -0.09, 0.085, 0.11, 0.15, 2);
        k.ball(hc, 0, 0.27, -0.2, 0.24, 0.16, 0.12, 2);
        for (let i = -1; i <= 1; i++) k.limb(c.hair, [i * 0.05 - 0.12, 0.53, 0.02 + i * 0.03], [i * 0.05 + 0.14, 0.545, -0.02], 0.012); // comb-over, three heroic strands
        break;
      case 'bun': cap(); k.ball(hc, 0, 0.62, -0.1, 0.15, 0.14, 0.15); k.ball(hc, 0, 0.28, -0.14, 0.27, 0.22, 0.18); break;
      case 'afro': k.ball(hc, 0, 0.43, -0.07, 0.4, 0.34, 0.37, 3); break;
      case 'bob': cap(0.31, 0.3, 1.05); k.add(G.cyl(0.9, 1, 16), c.hair, 0, 0.2, -0.09, 0.32, 0.3, 0.26); break;
      case 'beanie': k.add(G.hemi(16), '#3f8f5a', 0, 0.36, -0.01, 0.3, 0.36, 0.3); k.add(G.torus(0.22, 18), '#f2c14e', 0, 0.38, -0.01, 0.28, 0.28, 0.3, Math.PI / 2); k.ball('#f2c14e', 0, 0.74, 0, 0.08); k.ball(hc, 0, 0.2, -0.2, 0.25, 0.2, 0.12); break;
      case 'curly': cap(); for (let i = 0; i < 12; i++) { const a = i * 2.4, r = 0.2 * Math.sqrt((i % 6) / 6 + 0.2); k.ball(c.hair, Math.cos(a) * r, 0.52 - r * 0.4, Math.sin(a) * r - 0.05, 0.12, 0.11, 0.12, 1); } break;
      case 'long': cap(0.3); k.add(G.cyl(0.85, 1, 14), hc, 0, 0.05, -0.13, 0.31, 0.62, 0.2); k.add(G.torus(0.1, 18), c.robe2, 0, 0.4, 0, 0.285, 0.285, 0.4, Math.PI / 2 - 0.15); break;
      case 'cap': k.add(G.hemi(16), '#d84a4a', 0, 0.36, 0, 0.295, 0.26, 0.295); k.rbox('#b83a3a', 0, 0.38, -0.33, 0.34, 0.04, 0.26, 0.02); break;
    }
    // round shades
    for (const s of [-1, 1]) {
      k.add(G.torus(0.16, 16), '#f2c14e', s * 0.115, 0.315, 0.262, 0.088, 0.088, 0.088, 0, s * 0.25);
    }
    k.box('#f2c14e', 0, 0.325, 0.285, 0.07, 0.018, 0.018);
    for (const s of [-1, 1]) k.add(G.box(), c.top === 'bald' || c.top === 'bun' || c.top === 'long' ? c.grey : c.hair, s * 0.12, 0.425, 0.235, 0.13, 0.035, 0.05, 0, s * 0.3, s * 0.12);
  });
  // eyes behind the shades: heavy lids
  const eyes = part(head, 0, 0.315, 0.235, k => {
    for (const s of [-1, 1]) { k.ball('#fff3ee', s * 0.112, 0, 0.01, 0.07, 0.06, 0.04, 2); k.ball('#2a1420', s * 0.112, -0.008, 0.045, 0.026, 0.03, 0.015, 1); }
  });
  const lens = new THREE.Mesh((() => { const k = new Kit(); for (const s of [-1, 1]) k.add(G.cyl(1, 1, 16), c.glasses, s * 0.115, 0.315, 0.285, 0.082, 0.01, 0.082, Math.PI / 2, s * 0.25); return k.geometry(); })(),
    new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.5, depthWrite: false }));
  head.add(lens);
  const mouth = part(head, 0, 0.105, c.beard && c.beard !== 'tache' ? 0.325 : 0.275, k => { k.ball('#4a1420', 0, 0, 0, 0.07, 0.035, 0.03, 1); });

  const arms = [-1, 1].map(s => {
    const sh = part(torso, s * 0.36, 0.6, 0, k => { k.ball(c.robe, 0, 0, 0, 0.13); k.limb(c.robe, [0, 0, 0], [s * 0.06, -0.27, 0], 0.125, 0.115, 10); });
    const el = part(sh, s * 0.06, -0.27, 0, k => {
      k.ball(c.robe, 0, 0, 0, 0.115, 0.115, 0.115, 1);
      k.limb(c.robe, [0, 0, 0], [0, -0.2, 0.02], 0.115, 0.12, 10);
      k.limb(c.robe2, [0, -0.19, 0.02], [0, -0.24, 0.02], 0.125, 0.125, 10);
      k.ball(c.skin, 0, -0.31, 0.03, 0.085, 0.095, 0.085, 2);
    });
    return { sh, el };
  });
  // The bong rides in the right hand.
  const bong = new THREE.Group();
  { const k = new Kit(), g = new Kit(); bongKit(k, g, 1.15); bong.add(k.mesh(mat())); const gm = g.mesh(glassMat()); gm.renderOrder = 2; bong.add(gm); }
  const ember = glowSprite('#ff8a2a', 0.5, 0); ember.position.set(0.29, 0.45, 0); bong.add(ember);
  const smokeFill = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.36, 10), new THREE.MeshBasicMaterial({ color: '#f3e9ff', transparent: true, opacity: 0.8, depthWrite: false }));
  smokeFill.position.y = 0.52; smokeFill.visible = false; bong.add(smokeFill);
  rig.add(bong);

  const ch = { root, rig, hips, legs, torso, head, eyes, mouth, arms, bong, ember, smokeFill, c, phase: 0, lift: 0, sq: 0, sqv: 0, t: Math.random() * 10, hold: 0, blow: 0, spin: 0 };
  return ch;
}

const L = (a, b, t) => a + (b - a) * t;
const hand = new THREE.Vector3(), grip = new THREE.Vector3(), lips = new THREE.Vector3();

// s: {speed 0..1, charge 0..1|-1, air, stun, cough, cheer, high, idle}
export function poseCharacter(ch, s, dt) {
  ch.t += dt;
  const t = ch.t, k = 1 - Math.exp(-16 * dt);
  ch.walk = L(ch.walk ?? 0, s.speed, 1 - Math.exp(-12 * dt));
  ch.phase += dt * (4 + s.speed * 9) * (ch.walk > 0.05 ? 1 : 0);
  ch.hold = L(ch.hold, s.charge >= 0 ? 1 : 0, 1 - Math.exp(-(s.charge >= 0 ? 22 : 9) * dt));
  ch.blow = Math.max(0, ch.blow - dt * 1.6);
  ch.air = L(ch.air ?? 0, s.air ? 1 : 0, k);
  ch.cheer = L(ch.cheer ?? 0, s.cheer ? 1 : 0, 1 - Math.exp(-8 * dt));
  ch.daze = L(ch.daze ?? 0, s.stun ? 1 : 0, k);
  // squash spring
  ch.sqv += (-ch.sq * 260 - ch.sqv * 16) * Math.min(dt, 0.033); ch.sq += ch.sqv * Math.min(dt, 0.033);
  const w = ch.walk, ph = ch.phase, sw = Math.sin(ph), h = ch.hold, air = ch.air, cheer = ch.cheer;
  const breathe = Math.sin(t * 2.2) * 0.015;
  const fill = s.charge >= 0 ? Math.min(1.3, s.charge) : 0;
  ch.fill = L(ch.fill ?? 0, fill, 1 - Math.exp(-10 * dt));
  const puff = ch.fill * 0.16 + ch.blow * 0.05;
  const sy = 1 + ch.sq + breathe + air * 0.12, sxz = 1 - ch.sq * 0.6 - air * 0.05;
  ch.rig.scale.set(sxz, sy, sxz);
  const bob = Math.abs(Math.cos(ph)) * 0.07 * w;
  const float = (s.high ? 0.10 + Math.sin(t * 2.4) * 0.05 : 0);
  ch.float = L(ch.float ?? 0, float, 1 - Math.exp(-4 * dt));
  ch.rig.position.y = bob * (1 - ch.float * 5) + ch.float + cheer * Math.abs(Math.sin(t * 7)) * 0.35;
  ch.rig.rotation.x = w * 0.16 - h * 0.1 - ch.blow * 0.12 + (s.cough ? 0.35 + Math.sin(t * 40) * 0.08 : 0);
  ch.rig.rotation.z = Math.sin(ph) * 0.05 * w + (s.high ? Math.sin(t * 1.7) * 0.05 : 0) + ch.daze * Math.sin(t * 20) * 0.15;

  ch.legs.forEach((l, i) => {
    const sg = i ? 1 : -1;
    l.rotation.x = sw * 0.75 * w * sg * (1 - air) + air * (0.5 * sg + 0.2) + ch.float * 2 * Math.sin(t * 3 + i * 2) ;
    l.rotation.z = sg * (0.04 + air * 0.25 + cheer * 0.2);
  });
  ch.torso.scale.set(1 + puff, 1 + puff * 0.3, 1 + puff * 1.2);
  ch.torso.rotation.y = sw * 0.12 * w;
  ch.head.rotation.x = -w * 0.1 + h * 0.12 - ch.blow * 0.35 + (s.cough ? 0.3 : 0) + ch.daze * 0.2;
  ch.head.rotation.y = L(ch.head.rotation.y, (s.look ?? 0) * (1 - h), 1 - Math.exp(-6 * dt));
  ch.head.rotation.z = ch.daze * Math.sin(t * 9) * 0.3 + (s.high ? Math.sin(t * 1.3) * 0.08 : 0);
  const hs = 1 + ch.fill * 0.1; ch.head.scale.set(hs / (1 + puff), 1 / (1 + puff * 0.3), hs / (1 + puff * 1.2));
  ch.eyes.scale.y = s.charge >= 0 ? 1.25 : s.high ? 0.5 : ch.daze > 0.5 ? 0.3 : (t % 3.7 < 0.12 ? 0.1 : 0.9);
  const open = Math.max(ch.blow, h * 0.7, cheer * 0.8, ch.daze, s.cough ? 1 : 0);
  ch.mouth.scale.set(1 - h * 0.4 + cheer * 0.5, 0.6 + open * 1.8, 1);

  // arms: index 0 is screen-left when facing us (−x); index 1 holds the bong
  const [a, b] = ch.arms;
  a.sh.rotation.set(L(-sw * 0.7 * w, -2.7 + Math.sin(t * 12) * 0.2, cheer) - air * 0.6 + (s.cough ? -0.8 : 0), 0, -0.12 - air * 1.1 - cheer * 0.3 - w * 0.08);
  a.el.rotation.set(-0.35 - w * 0.5, 0, 0);
  const restX = -0.25 + sw * 0.25 * w - air * 0.8 - cheer * 2.2;
  // bong: carried at the side, swung up to the lips to inhale
  b.sh.rotation.order = 'YXZ'; a.sh.rotation.order = 'YXZ';
  b.sh.rotation.set(L(restX, -0.35, h), L(0, -0.6, h), L(0.14 + air * 0.9 + cheer * 0.3, 0, h));
  b.el.rotation.set(L(-1.2 + cheer * 0.7, -1.0, h), 0, 0);
  if (h > 0.01) { a.sh.rotation.set(L(a.sh.rotation.x, -0.7, h), 0.45 * h, L(-0.12, 0, h)); a.el.rotation.x = L(-0.35, -0.9, h); }
  ch.rig.updateMatrixWorld(true);
  hand.set(0, -0.31, 0.03); b.el.localToWorld(hand); ch.rig.worldToLocal(hand);
  // grip point on the bong in its own space
  ch.bong.rotation.set(L(0.05, -0.62, h) - cheer * 0.2 + ch.blow * 0.2, L(-0.5, -0.3, h), L(0, 0.0, h), 'XYZ');
  grip.set(0, 0.36, 0).applyEuler(ch.bong.rotation);
  // while inhaling, pin the mouthpiece to the lips
  ch.bong.position.copy(hand).sub(grip);
  if (h > 0.001) {
    lips.set(0, 0.1, 0.36); ch.head.localToWorld(lips); ch.rig.worldToLocal(lips);
    grip.set(0, 0.78, 0).applyEuler(ch.bong.rotation);
    ch.bong.position.lerp(lips.sub(grip), h);
  }
  ch.ember.material.opacity = s.charge >= 0 ? 0.7 + Math.random() * 0.3 : Math.max(0, ch.ember.material.opacity - dt * 3);
  ch.ember.scale.setScalar(0.35 + ch.fill * 0.5);
  ch.smokeFill.visible = ch.fill > 0.05;
  ch.smokeFill.scale.y = Math.max(0.01, Math.min(1, ch.fill)); ch.smokeFill.position.y = 0.36 + 0.18 * ch.smokeFill.scale.y;
}
