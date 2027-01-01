// Character sprites. Each figure is assembled from shaded parts on a 56×56
// cell with the feet at (28, 50), then given a selective outline.
import { Pix, ramp, mix, C, ink } from './pix.js';

export const CELL = 56, FOOT_X = 28, FOOT_Y = 50;

const SKIN = '#f0c09a', SKIN2 = '#c98e66', SKIN3 = '#8e5a3e', PALE = '#f6d8c4';

// dir: 0 down, 1 up, 2 left, 3 right
export const LOOKS = {
  lyra: { fem: 1, skin: SKIN, hair: '#e0763a', style: 'flare', top: '#1f8a84', trim: '#f2c14e', legs: '#3a3350', boots: '#7a4030', cape: '#b8324a', scarf: '#f4e6c8', eye: '#1f9a8a', weapon: 'sword', skirt: true },
  tam: { fem: 1, skin: SKIN2, hair: '#4a3a78', style: 'bob', top: '#d8a23a', trim: '#f6e2b0', legs: '#3f5a8a', boots: '#5a3426', eye: '#8a4a20', weapon: 'bow', goggles: '#c88a40', scarf: '#d0403a', pack: '#7a5236' },
  bram: { kind: 'toad', skin: '#5fae5a', belly: '#e6dca0', top: '#8d9bb0', trim: '#e8c050', legs: '#4f8f4c', boots: '#5a3a2a', cape: '#a8323e', eye: '#201810', weapon: 'great', plume: '#e8c050' },
  isolde: { fem: 1, skin: PALE, hair: '#e9e4f2', style: 'tail', top: '#3d3a78', trim: '#d8dde8', legs: '#2a2840', boots: '#e8e4ee', cape: '#7a3fa0', eye: '#6a3a9a', weapon: 'rapier', coat: true, pauldron: '#c9d0e0' },
  hob: { kind: 'bot', metal: '#c8923e', top: '#c8923e', trim: '#7a4a2a', sash: '#c8402e', eye: '#7ff0ff', weapon: 'fist', beads: '#6a3a24' },
  rictus: { skin: '#f4f0f0', hair: '#f0d040', style: 'jester', top: '#b0203c', top2: '#2c8a5a', trim: '#f5d040', legs: '#5a2a80', boots: '#2a1830', cape: '#3a1a50', eye: '#c01030', weapon: 'baton', coat: true, ruff: '#faf4e8', paint: true },
  cael: { skin: PALE, hair: '#5a6aa8', style: 'long', top: '#2c2440', trim: '#b04a6a', legs: '#1e1a2c', boots: '#3a2a40', cape: '#6a1e3a', eye: '#c03050', weapon: 'scythe', coat: true, pauldron: '#5a5478' },
  wick: { skin: SKIN, hair: '#e8e8e8', style: 'bald', beard: '#eeeeee', top: '#6a5a8a', trim: '#d8b060', legs: '#4a4060', boots: '#3a2a20', robe: true, hat: '#4a3c6a', eye: '#302020', weapon: 'staff' },
  queen: { fem: 1, skin: PALE, hair: '#f0c860', style: 'long', top: '#e8e0f4', trim: '#e0b040', robe: true, cape: '#5a8ad0', crown: '#f0c040', eye: '#4060a0', legs: '#888', boots: '#888' },
  emperor: { skin: SKIN, hair: '#b0a8a0', style: 'short', beard: '#c8c0b8', top: '#7a1e28', trim: '#e8c050', robe: true, cape: '#2a2030', crown: '#f0c040', eye: '#201010', legs: '#333', boots: '#333' },
  trooper: { skin: SKIN, hair: '#553322', style: 'helm', helm: '#6e7a6a', top: '#6a5a48', trim: '#b08a50', legs: '#4a4038', boots: '#2e2622', eye: '#201810', weapon: 'spear', pauldron: '#7e8a78' },
  guard: { skin: SKIN, hair: '#553322', style: 'helm', helm: '#a8b0c0', top: '#3a5aa0', trim: '#e8c050', legs: '#707888', boots: '#4a3a30', eye: '#201810', weapon: 'spear' },
  king: { skin: SKIN, hair: '#8a5a30', style: 'short', beard: '#8a5a30', top: '#2e5a9a', trim: '#f0c040', robe: true, cape: '#b03040', crown: '#f0c040', eye: '#201810', legs: '#333', boots: '#333' },
  man: { skin: SKIN, hair: '#6a4028', style: 'short', top: '#5a8a4a', trim: '#d8c8a0', legs: '#5a4a3a', boots: '#3a2a20', eye: '#201810' },
  man2: { skin: SKIN3, hair: '#2a2020', style: 'short', top: '#a04a3a', trim: '#e8d0a0', legs: '#3a3a4a', boots: '#2a2020', eye: '#100808', beard: '#2a2020' },
  woman: { fem: 1, skin: SKIN, hair: '#a8642c', style: 'bun', top: '#b0507a', trim: '#f4e8d8', robe: true, legs: '#555', boots: '#4a3020', eye: '#201810', apron: '#f4ece0' },
  woman2: { fem: 1, skin: SKIN2, hair: '#2e2430', style: 'long', top: '#3e7a8a', trim: '#f0d890', robe: true, legs: '#555', boots: '#4a3020', eye: '#201810' },
  kid: { skin: SKIN, hair: '#d8a040', style: 'short', top: '#d8a030', trim: '#fff0c0', legs: '#4a6a9a', boots: '#5a3a2a', eye: '#201810', small: true },
  kid2: { fem: 1, skin: SKIN3, hair: '#30201a', style: 'tail', top: '#7a5ac0', trim: '#f0e0ff', legs: '#4a3a5a', boots: '#3a2a20', eye: '#100808', small: true, skirt: true },
  elder: { skin: SKIN, hair: '#d0d0d0', style: 'bald', beard: '#d8d8d8', top: '#7a6a50', trim: '#c8b890', legs: '#4a4038', boots: '#3a2a20', eye: '#201810', robe: true },
  merchant: { skin: SKIN2, hair: '#4a3020', style: 'short', top: '#8a3a6a', trim: '#f0c040', legs: '#3a3040', boots: '#2a2020', eye: '#201810', hat2: '#e0a030', pack: '#8a6a40' },
  scholar: { fem: 1, skin: PALE, hair: '#6a8ad0', style: 'bob', top: '#d8dcf0', trim: '#7a6ad0', robe: true, legs: '#555', boots: '#555', eye: '#303060', cape: '#8a7ad8' },
  diva: { fem: 1, skin: SKIN, hair: '#8a2a3a', style: 'bun', top: '#c02a4a', trim: '#f8d870', robe: true, gown: true, legs: '#555', boots: '#555', eye: '#301010' },
  noble: { skin: SKIN, hair: '#4a3a30', style: 'short', top: '#2a2a38', trim: '#f0f0f0', legs: '#2a2a38', boots: '#15151c', eye: '#201810', coat: true, tophat: '#22222e' },
  survivor: { skin: SKIN2, hair: '#5a5048', style: 'short', top: '#6a6458', trim: '#9a8a70', legs: '#4a463e', boots: '#2e2a26', eye: '#201810', scarf: '#8a5a40', hood: '#5e584c' },
  vance: { skin: SKIN2, hair: '#2a1a20', style: 'tail', top: '#8a1e2e', trim: '#f0c040', legs: '#e8e0d0', boots: '#2a1a1a', cape: '#2a2238', eye: '#402010', weapon: 'rapier', coat: true, scarf: '#f4f0e8' },
  tenor: { skin: SKIN, hair: '#6a3a20', style: 'short', top: '#3a6ab0', trim: '#f0f0f0', legs: '#e8e8f0', boots: '#4a3020', cape: '#c0c8e0', eye: '#203060', pauldron: '#d0d8e8' },
  odo: { skin: SKIN2, hair: '#c8c8c8', style: 'bald', beard: '#d0d0d0', top: '#5a6a7a', trim: '#d8b060', legs: '#3a3a40', boots: '#2a2020', eye: '#201810', goggles: '#c0a060' },
};

// Hand-placed heads, 16 wide. Legend: k K h j i = hair deep→shine; d z s l = skin deep→light.
const FACE_F = [
  '................',
  '................',
  '................',
  '....ssssssss....',
  '...ssssssssss...',
  '...zssssssssz...',
  '...ssssssssss...',
  '...ssssssssss...',
  '...ssssssssss...',
  '...ssssssssss...',
  '...zssssssssz...',
  '....zssssssz....',
  '.....zzzzzz.....',
  '................',
];
const FACE_S = [
  '................',
  '................',
  '................',
  '.....ssssss.....',
  '....ssssssss....',
  '....sssssssss...',
  '....sssssssss...',
  '....ssszsssss...',
  '....ssszsssss...',
  '....ssszssssss..',
  '.....zsssssss...',
  '......zsssssz...',
  '.......zzzzz....',
  '................',
];
const HAIR = {
  short: {
    f: ['.....hhhhhh.....', '...hhjjjjhhhh...', '..hjjiijjhhhhh..', '..hjiijhhhhhhH..', '.hhjjhhhhhhhhHH.', '.hhhhHhhhhHhhHH.', '.hhHh.zHh..zHhH.', '.hH..........HH.', '.hH..........HH.', '.H............H.'],
    s: ['.....hhhhhh.....', '...hhjjjjhhhh...', '..hjjiijjhhhhh..', '..hjiijhhhhhhh..', '.hhjhhhhhhhhhhH.', '.hhhhhhhHhhhHhH.', '.hhhhhhH..zH..H.', '.HhhhhH.........', '.HhhhH..........', '..HhHH..........', '...HH...........'],
    b: ['.....hhhhhh.....', '...hhjjjjhhhh...', '..hjjiijjhhhhh..', '..hjiijhhhhhhH..', '.hhjjhhhhhhhhHH.', '.hhhhhhhhhhhhHH.', '.hhhhHhhhhHhhHH.', '.hhhHhhhhHhhhHH.', '.HhhHhhhHhhhHHH.', '..HhHhhhHhhHHH..', '..HHhHHhHHhHH...', '....HH.HH.HH....'],
  },
  long: {
    f: ['.....hhhhhh.....', '...hhjjjjhhhh...', '..hjjiijjhhhhh..', '.hhjiijhhHhhhhH.', '.hhjjhhHHzHhhHH.', '.hjhhHHz..zHhhH.', '.hhHHz......zHH.', '.hhH.........HH.', '.hHh.........HH.', '.hH..........HH.', '.hH..........HH.', '.hH..........HH.', '.hh..........HH.', '.hH..........H..', '..H..........H..'],
    s: ['.....hhhhhh.....', '...hhjjjjhhhh...', '..hjjiijjhhhhh..', '.hhjiijhhhhhhh..', '.hhjhhhhhhhhhhh.', '.hhhhhhhhHhhhhH.', '.hhhhhhHHzzhH.H.', '.hhhhhHh....H...', '.hhhhhHh........', '.HhhhhHh........', '.HhhhHHh........', '.HhhHH.H........', '..HhH..H........', '..HH............'],
  },
  flare: {
    f: ['.......hh.......', '....hhhjjhhh....', '..hhjjiijjhhhh..', '.hhjjiijhhhhhhH.', 'hhhjjhhhhHhhhhHH', '.hhhhhHhhHhHhhH.', 'hhhhHz.zH..zHhHH', '.hhH.........hHH', 'hhHh.........HH.', '.hHh.........hHH', 'hhH..........HH.', '.hH..........H..', 'h.H...........H.'],
    s: ['......hhhh......', '...hhhjjjhhh....', '.hhhjiijjhhhhh..', 'hhhhjiijhhhhhhh.', '.hhjhhhhhhhhhhhH', 'hhhhhhhhhHhhhhhH', '.hhhhhhHHz.zHh.H', 'hhhhhhHh.....H..', '.hhhhhHh........', 'hhHhhhHh........', '.hHhhHHH........', 'hh.HHH.H........', '.h..H...........'],
    b: ['.......hh.......', '....hhhjjhhh....', '..hhjjiijjhhhh..', '.hhjjiijhhhhhhH.', 'hhhjjhhhhhhhhhHH', '.hhhhhhhhhhhhhH.', 'hhhhHhhhhHhhhhHH', '.hhhHhhhhHhhhHH.', 'hhhhHhhhHhhhhHHH', '.hhHhhhhHhhhHHH.', 'hhHhHhhHhhhHhHHH', '.hH.HhHHhHHh.HH.', 'h.H..H..H..H..H.'],
  },
  bob: {
    f: ['.....hhhhhh.....', '...hhjjjjhhhh...', '..hjjiijjhhhhh..', '.hhjiijhhhhhhhH.', '.hjjhhhhhhhhhHH.', 'hhjhhhhHhhhhhhHH', 'hhhhHhh.zHhhHhHH', 'hhhH.........hHH', 'hhH..........hHH', 'hhH..........HHH', 'hhH..........HHH', 'hHH..........HHH', '.HH..........HH.'],
    s: ['.....hhhhhh.....', '...hhjjjjhhhh...', '..hjjiijjhhhhh..', '.hhjiijhhhhhhhh.', '.hhjhhhhhhhhhhh.', 'hhhhhhhhhhhhhhhH', 'hhhhhhhHhhHhhHH.', 'hhhhhhHh........', 'hhhhhhHh........', 'hhhhhhHh........', 'hHhhhhHH........', 'hHHhHHHH........', '.HHHHH..........'],
    b: ['.....hhhhhh.....', '...hhjjjjhhhh...', '..hjjiijjhhhhh..', '.hhjiijhhhhhhhH.', '.hjjhhhhhhhhhHH.', 'hhjhhhhhhhhhhhHH', 'hhhhhhhhhhhhhhHH', 'hhhHhhhHhhhHhhHH', 'hhhHhhhHhhhHhHHH', 'hhHhhhHhhhHhhHHH', 'hhHhhhHhhhHhhHHH', 'hHHhHHhHHhHHhHHH', '.HHHHHHHHHHHHHH.'],
  },
  tail: {
    f: ['.....hhhhhh.....', '...hhjjjjhhhh...', '..hjjiijjhhhhh..', '.hhjiijhhhhhhhH.', '.hjjhhhhhHhhhHH.', '.hjhhhhHHz.zHhH.', '.hhhHHz......HH.', '.hhH..........H.', '.hH...........H.', '.hH...........H.', '.hH.............', '..H.............'],
    s: ['.....hhhhhh.....', '...hhjjjjhhhh...', '..hjjiijjhhhhh..', '.hhjiijhhhhhhh..', '.hhjhhhhhhhhhhh.', '.hhhhhhhhHhhhhH.', '.hhhhhhHHzhHh.H.', '.hhhhhHh....H...', '.hhhhhHh........', '..HhhHHh........', '...HHH.H........', '.......H........'],
  },
  bun: {
    f: ['......hhhh......', '.....hjjhhH.....', '.....hhhhHH.....', '...hhhjjjhhhh...', '..hjiijhhhhhhH..', '.hhjhhhHHhhhhHH.', '.hhhhHz..zHhhHH.', '.hhHz......zHHH.', '.hH..........HH.', '.hH..........HH.', '..H..........H..'],
    s: ['................', '..hhh.hhhhh.....', '.hjjhhjjjhhhh...', '.hjhHjiijhhhhh..', '.hhHhjhhhhhhhhh.', '..HhhhhhhHhhhhH.', '..hhhhhHHzzhHH..', '..hhhhHh........', '..hhhhH.........', '...HhHH.........', '....HH..........'],
    b: ['......hhhh......', '.....hjjhhH.....', '.....hhhhHH.....', '...hhhjjjhhhh...', '..hjiijhhhhhhH..', '.hhjhhhhhhhhhHH.', '.hhhhhhhhhhhhHH.', '.hhhHhhhhHhhhHH.', '.hhhHhhhhHhhHHH.', '..hhHhhhHhhHHH..', '..HHhHHhHHhHH...', '....HHHHHHHH....'],
  },
};
HAIR.long.b = [...HAIR.short.b.slice(0, 9), '.hhhHhhhHhhhHHH.', '.hhhHhhhHhhhHHH.', '.hhHhhhHhhhHHHH.', '.hHHhhHHhhHHHHH.'];
HAIR.tail.b = HAIR.short.b;

function pal(c) { return ramp(c); }
const skinRamp = c => [mix(c, '#5a2030', 0.62), mix(c, '#a04848', 0.36), C(c), mix(c, '#fff4e0', 0.4), mix(c, '#ffffff', 0.6)];


// ---------------------------------------------------------------- humans
function human(L, dir, pose, f) {
  const p = new Pix(CELL, CELL);
  const side = dir >= 2, back = dir === 1;
  const S = skinRamp(L.skin), H = pal(L.hair), T = pal(L.top), T2 = pal(L.top2 ?? L.top), G = pal(L.trim), Lg = pal(L.legs), Bt = pal(L.boots);
  const small = L.small ? 4 : 0;
  const cx = FOOT_X, fy = FOOT_Y;

  // pose offsets
  let bob = 0, lean = 0, stepA = 0, stepB = 0, armA = 0, armB = 0, crouch = 0, headDy = 0;
  const walk = pose === 'walk';
  if (walk) {
    const ph = f % 4;
    stepA = [1, 0, -1, 0][ph]; stepB = -stepA;
    bob = ph % 2 ? -1 : 0;
    armA = -stepA; armB = stepA;
  } else if (pose === 'idle') bob = f % 2;
  else if (pose === 'ready') { bob = f % 2; crouch = 1; }
  else if (pose === 'windup') { lean = -2; crouch = 1; }
  else if (pose === 'strike') { lean = 3; crouch = 1; }
  else if (pose === 'hurt') { lean = -3; headDy = 1; }
  else if (pose === 'cast') { bob = -(f % 2); }
  else if (pose === 'cheer') { bob = f % 2 ? -2 : 0; }
  else if (pose === 'kneel') { crouch = 5; headDy = 1; }
  else if (pose === 'weak') { crouch = 3; headDy = 1; bob = f % 2; lean = 1; }

  const hipY = fy - 8 + small / 2 + crouch + (bob < 0 ? bob : 0) + (walk ? 0 : 0);
  const shY = Math.round(fy - 16 + small + crouch + bob);
  const hip = Math.round(hipY);
  const bx = cx + (side ? lean : 0);
  const hx = bx + (side && pose === 'weak' ? 1 : 0), hy = shY - 7 + headDy; // head centre
  const sway = walk ? [0, 1, 0, -1][f % 4] : pose === 'strike' ? -2 : (f % 2);

  const layer = fn => p.part(fn, null, { lit: 0.5, shade: 0.68 });

  // ---- cape & back hair (behind)
  const drawCape = () => L.cape && layer(q => {
    const K = pal(L.cape);
    const len = fy - 3 - shY - (small ? 1 : 0);
    if (side) {
      const flow = pose === 'strike' ? 7 : walk ? 4 + (f % 2) : 2 + (f % 2) * 0.6;
      q.facet([bx - 2, shY, bx + 2, shY, bx + 1, shY + len, bx - 5 - flow, shY + len - (flow > 3 ? 2 : 0), bx - 5 - flow * 0.6, shY + len * 0.5], K, { gx: -0.5, gy: 0.5 });
      q.line(bx - 2, shY + 3, bx - 3 - flow * 0.6, shY + len - 2, K[1]);
    } else {
      const wdt = back ? 6 : 7;
      q.facet([bx - 5, shY, bx + 5, shY, bx + wdt + 1 + (sway > 0 ? 1 : 0), shY + len, bx, shY + len + 1, bx - wdt - 1, shY + len], K, { gx: 0.6, gy: 0.4 });
      if (back) { q.vl(bx - 2, shY + 4, len - 4, K[1]); q.vl(bx + 2, shY + 5, len - 5, K[1]); q.vl(bx - 3, shY + 4, len - 6, K[3]); q.hl(bx - wdt, shY + len - 1, wdt * 2, G[2]); }
    }
  });
  
  const drawBackHair = () => {
    if (L.hood) return;
    if (L.style === 'flare' && !back) layer(q => {
      const fl = lean > 1 ? 4 : walk ? 1.5 : 0;
      if (side) q.facet([hx - 6, hy - 3, hx - 1, hy - 2, hx - 2, hy + 7, hx - 5 - fl, hy + 12, hx - 6 - fl, hy + 9, hx - 10 - fl, hy + 10, hx - 8, hy + 4], [H[0], H[1], H[1], H[2], H[3]], { mid: 0.6 });
      else q.facet([hx - 7, hy - 2, hx + 7, hy - 2, hx + 9, hy + 9, hx + 5, hy + 8, hx + 4, hy + 11, hx - 4, hy + 11, hx - 5, hy + 8, hx - 9, hy + 9], [H[0], H[0], H[1], H[1], H[2]]);
    });
    if (L.style === 'long' && !back) layer(q => {
      if (side) q.facet([hx - 6, hy - 2, hx - 1, hy - 2, hx - 2, hy + 8, hx - 4 - (walk ? 1 : 0) - (lean > 1 ? 3 : 0), hy + 14, hx - 8 - (lean > 1 ? 3 : 0), hy + 11], H, { mid: 0.45 });
      else q.facet([hx - 7, hy - 2, hx + 7, hy - 2, hx + 7 + sway * 0.5, hy + 12, hx + 3, hy + 14, hx - 3, hy + 14, hx - 7 + sway * 0.5, hy + 12], H, { mid: back ? 0.55 : 0.4 });
      if (back) for (let i = -4; i <= 4; i += 3) q.vl(hx + i, hy + 3, 9, H[1]);
    });
    if (L.style === 'tail') layer(q => {
      if (side) { q.curve([hx - 4, hy - 4, hx - 12, hy - 5, hx - 10 - (lean > 1 ? 4 : 0), hy + 6 + sway, hx - 8 - (lean > 1 ? 5 : 0), hy + 11], 2.6, 1, H); q.rect(hx - 7, hy - 6, 2, 3, G[3]); }
      else if (back) { q.curve([hx, hy - 3, hx + sway, hy + 5, hx + sway * 1.5, hy + 13], 2.8, 1.2, H); q.rect(hx - 2, hy - 4, 4, 2, G[3]); }
      else q.curve([hx + 4, hy - 4, hx + 11, hy - 2, hx + 8, hy + 9], 2.2, 1, H, { bias: -0.15 });
    });
    
  };

  if (!back) { drawCape(); drawBackHair(); }
  if (L.pack && !back && side) layer(q => { q.box(bx - 8, shY + 1, 5, 8, L.pack); q.hl(bx - 8, shY + 3, 5, G[1]); });

  // ---- legs
  const leg = (x, lift, dx, dark) => layer(q => {
    const top = hip - 1, bot = fy - lift;
    const bias = dark ? -1 : 0;
    if (side) {
      q.limb(x + 0.5, top + 1, x + dx + 0.5, bot - 3, 1.9, 1.6, Lg, { bias: dark ? -0.25 : 0 });
      q.box(Math.round(x + dx - 1.5), bot - 3, 4, 4, Bt, { bias });
      q.rect(Math.round(x + dx + 2), bot - 1, 1, 2, Bt[dark ? 0 : 1]);
    } else {
      q.box(x - 2, top, 4, Math.max(1, bot - 3 - top), Lg, { bias });
      q.box(x - 2, bot - 3, 4, 4, Bt, { bias });
      q.hl(x - 2, bot - 3, 4, Bt[3 + bias]);
    }
  });
  if (!L.robe) {
    if (side) {
      let a = stepA * 3, b = stepB * 3, la = walk && f % 4 === 1 ? 1 : 0, lb = walk && f % 4 === 3 ? 1 : 0;
      if (pose === 'ready' || pose === 'windup') { a = 2; b = -2; }
      if (pose === 'strike') { a = 4; b = -4; }
      if (pose === 'kneel') { a = 3; b = -4; }
      if (pose === 'cheer' && f % 2) { la = lb = 2; }
      leg(bx, lb, b, true); leg(bx, la, a, false);
    } else {
      const up = pose === 'cheer' && f % 2 ? 2 : 0;
      leg(bx - 2.5 | 0, (stepA > 0 ? 2 : 0) + up, 0, false);
      leg(bx + 3, (stepB > 0 ? 2 : 0) + up, 0, false);
    }
  }

  // ---- arms helper
  const arm = (sx, sy, ex, ey, dark, sleeve = T) => layer(q => {
    q.limb(sx, sy, ex, ey, 1.8, 1.5, sleeve, { bias: dark ? -0.25 : 0 });
    q.ball(ex, ey + 0.5, 1.7, 1.7, S, { bias: dark ? -0.2 : 0.1 });
  });

  // hand targets for side poses (facing right)
  let hand = [bx + 1 + armA * 3, hip], hand2 = [bx + armB * 3, hip];
  let front = null; // front-view hand targets [lx,ly,rx,ry]
  if (side) {
    if (pose === 'ready') { hand = [bx + 5, shY + 5 + bob]; hand2 = [bx + 3, shY + 6]; }
    if (pose === 'windup') { hand = [bx - 3, shY - 1]; hand2 = [bx + 4, shY + 4]; }
    if (pose === 'strike') { hand = [bx + 9, shY + 3]; hand2 = [bx - 4, shY + 6]; }
    if (pose === 'cast') { hand = [bx + 6, shY - 5 - (f % 2)]; hand2 = [bx + 4, shY - 3]; }
    if (pose === 'hurt') { hand = [bx + 3, shY - 1]; hand2 = [bx - 5, shY + 2]; }
    if (pose === 'cheer') { hand = [bx + 4, shY - 8]; hand2 = [bx - 3, shY + 6]; }
    if (pose === 'weak' || pose === 'kneel') { hand = [bx + 4, fy - 3]; hand2 = [bx + 2, hip]; }
  } else {
    const y0 = hip + 0;
    front = [bx - 7, y0 + (armA > 0 ? -1 : armA < 0 ? 1 : 0) - 0, bx + 7, y0 + (armB > 0 ? -1 : armB < 0 ? 1 : 0)];
    if (pose === 'cheer' || pose === 'cast') front = [bx - 8, shY - 7 - (f % 2), bx + 8, shY - 7 - (f % 2)];
    if (pose === 'ready') front = [bx - 7, shY + 6, bx + 6, shY + 5];
    if (pose === 'strike' || pose === 'windup') front = [bx - 7, shY + 6, bx + 8, shY - 2];
    if (pose === 'hurt') front = [bx - 9, shY + 1, bx + 9, shY + 1];
  }
  if (side) arm(bx, shY + 2, hand2[0], hand2[1], true, T2);

  // ---- torso
  layer(q => {
    const w = side ? 4 : 5;
    const th = hip - shY + 1;
    if (L.robe) {
      const fl = L.gown ? 9 : 7, sw = walk ? sway : 0;
      const bot = fy - (pose === 'cheer' && f % 2 ? 2 : 0);
      if (side) q.facet([bx - 3, shY, bx + 3, shY, bx + 4, hip - 2, bx + 6, bot, bx - 6 - (walk ? 1 : 0), bot, bx - 4, hip - 2], T, { gx: 0.7, gy: 0.3 });
      else q.facet([bx - 5, shY, bx + 5, shY, bx + 4, hip - 2, bx + fl + sw, bot, bx - fl + sw, bot, bx - 4, hip - 2], T, { gx: 0.7, gy: 0.3 });
      q.hl(bx - (side ? 5 : fl - 1) + sw, bot - 2, side ? 11 : fl * 2 - 1, G[2]);
      if (!side && !back) { q.vl(bx, shY + 1, bot - shY - 2, G[2]); q.vl(bx - 3, hip + 1, bot - hip - 3, T[3]); q.vl(bx + 3, hip + 1, bot - hip - 3, T[1]); }
      if (L.gown && !side) for (let i = -6; i <= 6; i += 4) q.px(bx + i, bot - 4, G[4]);
      q.hl(bx - 4, hip - 2, 8, G[1]);
      if (L.apron && !back) q.rect(side ? bx + 2 : bx - 3, hip - 1, side ? 3 : 6, 6, L.apron);
      return;
    }
    if (L.coat) {
      const len = 6;
      if (side) q.facet([bx - 4, hip - 2, bx + 3, hip - 2, bx + 4, hip + len, bx - 6 - (walk || lean > 1 ? 2 : 0), hip + len], T, { mid: 0.45 });
      else { q.facet([bx - 5, hip - 2, bx + 5, hip - 2, bx + 7, hip + len, bx + 1, hip + len - (back ? 0 : 1), bx - 1, hip + len - (back ? 0 : 1), bx - 7, hip + len], T, { mid: 0.48 }); if (!back) q.poly([bx - 1, hip, bx + 1, hip, bx + 2, hip + len + 1, bx - 2, hip + len + 1], Lg[1]); }
      q.hl(bx - 6, hip + len - 1, side ? 10 : 12, G[2]);
    }
    if (L.skirt) {
      if (side) q.facet([bx - 4, hip - 2, bx + 4, hip - 2, bx + 5, hip + 3, bx - 5, hip + 3], T, { mid: 0.45 });
      else q.facet([bx - 5, hip - 2, bx + 5, hip - 2, bx + 7, hip + 3, bx - 7, hip + 3], T, { mid: 0.5 });
      q.hl(bx - (side ? 5 : 6), hip + 2, side ? 10 : 12, G[2]);
    }
    q.box(bx - w, shY, w * 2, th, T);
    if (L.top2) { if (side) q.box(bx - w, shY, 3, th, T2); else { q.box(bx, shY, w, th, T2); for (let j = 0; j < th; j += 3) q.px(bx - 3 + (j % 2), shY + j, G[3]); } }
    if (!back) q.clear(bx - w, shY), !side && q.clear(bx + w - 1, shY);
    // belt
    q.hl(bx - w, hip - 1, w * 2, Bt[1]); q.hl(bx - w, hip - 2, w * 2, mix(Bt[2], T[1], 0.3));
    if (!back) q.rect(side ? bx + 2 : bx - 1, hip - 2, 2, 2, G[3]);
    if (!side && !back) {
      q.poly([bx - 3, shY, bx + 3, shY, bx, shY + 4], G[3]);
      q.px(bx - 1, shY, S[1]); q.px(bx, shY, S[1]);
      if (L.coat) { q.vl(bx - 2, shY + 3, th - 5, G[2]); q.vl(bx + 1, shY + 3, th - 5, G[2]); }
    }
    if (side) q.hl(bx - 1, shY, 4, G[2]);
    if (L.pack && !side && !back) q.line(bx - 4, shY + 1, bx + 4, hip - 2, pal(L.pack)[1]);
  });
  if (L.pack && back) layer(q => { q.box(bx - 5, shY + 1, 10, 8, L.pack); q.hl(bx - 5, shY + 4, 10, pal(L.pack)[0]); q.rect(bx - 1, shY + 3, 2, 2, G[3]); q.box(bx - 5, shY - 1, 10, 2, '#b8a888'); });

  if (back) { drawCape(); }

  // scarf
  const drawScarf = () => L.scarf && layer(q => {
    const K = pal(L.scarf);
    if (side) {
      q.box(bx - 4, shY, 8, 2, K);
      const fl = walk || lean > 1 ? 7 : 3;
      q.limb(bx - 3, shY, bx - 4 - fl, shY + (fl > 3 ? 1 + (f % 2) * 2 : 6), 1.5, 1, K);
    } else {
      q.box(bx - 5, shY, 10, 2, K);
      if (!back) q.box(bx + 1, shY + 1, 3, 5, K);
    }
  });
  const drawRuff = () => L.ruff && layer(q => {
    const w = side ? 5 : 7;
    for (let i = -w; i <= w; i += 2) q.ball(bx + i, shY + 0.5 + (Math.abs(i) % 4 === 1 ? 1 : 0), 1.8, 1.8, L.ruff);
  });

  if (!side) {
    const raised = front[1] < shY;
    if (!raised || true) {
      arm(bx - 5.5, shY + 2, front[0], front[1], false, T);
      arm(bx + 5.5, shY + 2, front[2], front[3], false, L.top2 ? T2 : T);
    }
  }
  if (L.pauldron) layer(q => {
    if (side) q.ball(bx, shY + 1.5, 3.4, 2.6, L.pauldron);
    else { q.ball(bx - 6, shY + 1.5, 3, 2.5, L.pauldron); q.ball(bx + 6, shY + 1.5, 3, 2.5, L.pauldron); }
  });
  drawScarf(); drawRuff();

  // ---- head
  const st = L.style, ox = hx - 8, oy = hy - 7;
  const tpl = HAIR[st];
  const hm = { K: H[0], H: H[1], h: H[2], j: H[3], i: H[4], d: S[0], z: S[1], s: S[2], l: S[3] };
  const view = back ? 'b' : side ? 's' : 'f';
  layer(q => {
    q.stamp(side ? FACE_S : FACE_F, ox, oy, hm);
    if (st === 'bald' || st === 'helm' || st === 'jester' || L.hood) {
      q.ball(hx + (side ? 0.5 : 0), hy - 0.5, side ? 5.5 : 6, 6, [S[1], S[1], S[2], S[2], S[3]], { bias: 0.1 });
      q.stamp(side ? FACE_S : FACE_F, ox, oy, hm);
    } else q.ell(hx, hy - 1, 5.5, 5, H[1]);
    if (back && st !== 'bald') q.ell(hx, hy, 5.5, 5.5, H[1]);
  });
  const eye = C(L.eye), hurt = pose === 'hurt' || pose === 'weak' || pose === 'kneel', joy = pose === 'cheer';
  const blink = pose === 'idle' && f === 3;
  const dark = '#2a1626';
  const drawEye = (x, y, outer) => {
    if (hurt) { p.hl(x, y + 1, 2, dark); p.px(x + outer, y, dark); return; }
    if (blink) { p.hl(x, y + 2, 2, dark); return; }
    if (joy) { p.hl(x, y + 1, 2, dark); p.px(outer ? x + 2 : x - 1, y + 2, dark); return; }
    const ix = x + 1 - outer, wx = x + outer;
    p.px(ix, y, dark); p.px(wx, y, L.fem ? dark : mix(eye, dark, 0.7));
    p.px(ix, y + 1, dark); p.px(wx, y + 1, mix(eye, dark, 0.45));
    p.px(ix, y + 2, mix(eye, dark, 0.25)); p.px(wx, y + 2, mix(eye, '#ffffff', 0.25));
    p.px(x, y + 1, mix(eye, '#ffffff', 0.55));
  };
  const blush = mix(S[2], '#ff6050', 0.3);
  if (!back) {
    if (side) {
      drawEye(ox + 10, oy + 7, 0);
      if (L.paint) { p.hl(ox + 10, oy + 11, 3, '#d01030'); p.px(ox + 9, oy + 10, '#d01030'); p.vl(ox + 11, oy + 10, 1, '#3050d0'); }
      else { p.px(ox + 9, oy + 10, blush); if (joy || pose === 'strike' || pose === 'cast') p.px(ox + 12, oy + 11, '#8a2a30'); }
    } else {
      drawEye(ox + 5, oy + 7, 0); drawEye(ox + 9, oy + 7, 1);
      if (L.paint) { p.hl(ox + 6, oy + 11, 4, '#d01030'); p.px(ox + 5, oy + 10, '#d01030'); p.px(ox + 10, oy + 10, '#d01030'); p.px(ox + 6, oy + 10, '#3050d0'); }
      else {
        p.px(ox + 4, oy + 10, blush); p.px(ox + 11, oy + 10, blush);
        if (joy || pose === 'cast' || pose === 'strike' || pose === 'talk') { p.hl(ox + 7, oy + 11, 2, '#8a2a30'); }
      }
    }
  }
  if (L.beard && !back) layer(q => {
    const Bd = pal(L.beard), len = L.robe ? 5 : 1;
    if (side) q.facet([hx - 1, hy + 1, hx + 2, hy + 3, hx + 6, hy + 3, hx + 5, hy + 6 + len, hx + 1, hy + 6], Bd);
    else { q.facet([hx - 5, hy + 1, hx - 3, hy + 4, hx + 3, hy + 4, hx + 5, hy + 1, hx + 4, hy + 6, hx, hy + 7 + len, hx - 4, hy + 6], Bd); q.hl(hx - 1, hy + 4, 2, Bd[0]); }
  });

  if (L.hood) {
    layer(q => {
      const K = pal(L.hood);
      q.ball(hx, hy - 0.5, 7.5, 7.5, K);
      if (!back) for (let y = -1; y < 8; y++) for (let x = -7; x < 9; x++) {
        if (side ? x > 0 : Math.abs(x + 0.5) < 5) q.clear(hx + x, hy + y);
      }
      if (side) q.rect(hx - 5, hy + 5, 6, 2, K[1]);
    });
  } else if (st === 'helm') {
    layer(q => {
      const K = pal(L.helm);
      q.ball(hx, hy - 1.5, 7, 6.5, K);
      for (let y = 0; y < 8; y++) for (let x = -8; x < 9; x++) if (!back && (side ? x > -2 : (Math.abs(x + 0.5) < 5 || y > 4))) q.clear(hx + x, hy + y);
      q.hl(hx - 7, hy - 1, 14, K[1]); q.hl(hx - 6, hy - 2, 12, K[3]);
      if (side) { q.curve([hx + 1, hy - 8, hx - 4, hy - 12, hx - 9, hy - 5], 1.8, 1, T); }
      else { q.vl(hx - 1, hy - 1, 3, K[2]); q.ball(hx, hy - 9, 2, 2.6, T); }
    });
  } else if (st === 'jester') {
    if (!back) { if (side) { p.rect(hx - 5, hy - 1, 4, 5, H[1]); p.vl(hx - 4, hy, 3, H[2]); } else { p.rect(hx - 6, hy - 1, 2, 5, H[2]); p.rect(hx + 4, hy - 1, 2, 5, H[1]); } }
    else { p.rect(hx - 5, hy - 1, 10, 6, H[1]); for (let i = -4; i < 5; i += 2) p.vl(hx + i, hy, 5, H[2]); }
    layer(q => {
      q.ball(hx, hy - 3.5, 7, 4.5, T);
      for (let x = -8; x < 8; x++) for (let y = -1; y < 3; y++) q.clear(hx + x, hy + y);
      if (side) {
        q.curve([hx, hy - 5, hx - 6, hy - 15, hx - 12, hy - 4], 3.5, 1, T2);
        q.curve([hx + 1, hy - 5, hx + 6, hy - 15, hx + 10, hy - 8], 3, 1, T);
        q.ball(hx - 12, hy - 3, 1.7, 1.7, G); q.ball(hx + 10, hy - 7, 1.7, 1.7, G);
      } else {
        q.curve([hx - 2, hy - 5, hx - 8, hy - 15, hx - 12, hy - 3], 3.6, 1, T);
        q.curve([hx + 2, hy - 5, hx + 8, hy - 15, hx + 12, hy - 3], 3.6, 1, T2);
        q.curve([hx, hy - 6, hx + 1, hy - 12, hx + 3, hy - 14], 2.5, 1, pal(L.cape));
        q.ball(hx - 12, hy - 2, 1.8, 1.8, G); q.ball(hx + 12, hy - 2, 1.8, 1.8, G); q.ball(hx + 3, hy - 14, 1.6, 1.6, G);
      }
      q.hl(hx - 6, hy - 2, 12, G[2]);
      for (let i = -6; i < 6; i += 3) q.px(hx + i, hy - 3, G[4]);
    });
  } else if (st === 'bald') {
    layer(q => {
      if (side) q.ball(hx - 3.5, hy + 1, 2.4, 3.5, H);
      else if (back) q.ball(hx, hy + 2, 6.3, 3.8, H);
      else { q.ball(hx - 6, hy + 1, 1.6, 3, H); q.ball(hx + 6, hy + 1, 1.6, 3, H); }
    });
  } else if (tpl) {
    if (back && L.style === 'long') {
      layer(q => { q.facet([hx - 7, hy + 2, hx + 7, hy + 2, hx + 6 + sway * 0.5, hy + 12, hx + 2, hy + 15, hx - 2, hy + 14, hx - 6 + sway * 0.5, hy + 12], [H[0], H[1], H[1], H[2], H[3]], { mid: 0.62 }); for (let i = -4; i <= 4; i += 3) q.vl(hx + i, hy + 3, 9, H[1]); });
    }
    const q = new Pix(CELL, CELL);
    q.stamp(tpl[view], ox, oy - (st === 'bun' && !side ? 1 : 0), hm);
    const o = q.clone().outline(null, { lit: 0.6, shade: 0.75 });
    // only outline against empty space or below; keep the face clean
    for (let i = 0; i < o.d.length; i++) {
      if (q.d[i]) p.d[i] = q.d[i];
      else if (o.d[i]) { const y = (i / CELL) | 0; if (!p.d[i] || y < oy + 5 || (p.d[i] >>> 24 && y < oy + 12 && Math.abs((i % CELL) - hx) > 6)) p.d[i] = o.d[i]; }
    }
    if (back && L.style === 'tail') drawBackHair();
  }

  // headwear
  if (L.band) { const y = hy - 3; if (side) { p.hl(hx - 6, y, 12, L.band); layer(q => q.limb(hx - 6, y, hx - 11, y + 3 + (f % 2) + (walk ? -2 : 1), 1, 0.8, L.band)); } else { p.hl(hx - 6, y, 12, L.band); if (!back) p.rect(hx - 1, y - 1, 2, 2, '#e03050'); } }
  if (L.goggles) {
    const K = pal(L.goggles), y = hy - 5;
    for (let i = -8; i < 8; i++) if (p.get(hx + i, y + 1) && p.get(hx + i + (i < 0 ? -1 : 1), y + 1)) p.px(hx + i, y + 1, '#4a3026');
    layer(q => {
      const lens = x => { q.rect(x, y - 1, 4, 4, K[2]); q.rect(x + 1, y, 2, 2, '#7ad8f0'); q.px(x + 1, y, '#ffffff'); };
      if (side) lens(hx + 1); else if (!back) { lens(hx - 5); lens(hx + 1); }
    });
  }
  if (L.crown) layer(q => { const K = pal(L.crown); q.rect(hx - 4, hy - 9, 8, 3, K[2]); for (let i = -4; i < 4; i += 3) q.rect(hx + i + (i > 0 ? 1 : 0), hy - 11, 1, 2, K[3]); q.px(hx - 4, hy - 11, K[3]); q.rect(hx - 1, hy - 12, 2, 3, K[3]); q.px(hx, hy - 8, '#e02040'); });
  if (L.hat) layer(q => { const K = pal(L.hat); q.ell(hx, hy - 4, 10, 2.2, K[1]); q.hl(hx - 8, hy - 5, 14, K[2]); q.facet([hx - 6, hy - 5, hx + 6, hy - 5, hx + 2, hy - 12, hx + 5, hy - 15, hx - 2, hy - 12], K); q.hl(hx - 5, hy - 6, 10, G[2]); });
  if (L.hat2) layer(q => { const K = pal(L.hat2); q.ball(hx, hy - 5, 7.5, 4, K); q.hl(hx - 7, hy - 3, 14, T[2]); q.limb(hx + 4, hy - 7, hx + 9, hy - 12, 1, 0.6, '#f0f0f0'); });
  if (L.tophat) layer(q => { const K = pal(L.tophat); q.rect(hx - 7, hy - 6, 14, 2, K[2]); q.box(hx - 4, hy - 13, 8, 8, K); q.hl(hx - 4, hy - 8, 8, '#a02030'); });

  // near arm + weapon
  if (side) {
    const armed = L.weapon && ['ready', 'windup', 'strike', 'weak', 'cheer'].includes(pose) || (L.weapon === 'staff' || L.weapon === 'spear' || L.weapon === 'scythe') && pose !== 'hurt';
    if (armed) weapon(p, L.weapon, hand[0], hand[1], pose, f);
    arm(bx, shY + 2.5, hand[0], hand[1], false, T);
    if (L.pauldron) layer(q => q.ball(bx, shY + 1.5, 3.4, 2.6, L.pauldron));
  } else if (L.weapon && (['staff', 'spear', 'scythe'].includes(L.weapon) || ['ready', 'strike', 'windup', 'cheer'].includes(pose))) {
    weapon(p, L.weapon, front[2], front[3], pose === 'cheer' ? 'cheerF' : 'front', f);
    p.rect(front[2] - 1, front[3], 2, 2, S[2]);
  }
  return p;
}

function weapon(p, kind, x, y, pose, f) {
  // angle in radians, 0 = pointing right (forward), -PI/2 up
  let a = { ready: -1.0, windup: -2.5, strike: -0.05, weak: 0.9, cheer: -1.45, cheerF: -1.57, front: -1.57 }[pose] ?? -1.57;
  if ((kind === 'staff' || kind === 'spear' || kind === 'scythe') && pose !== 'strike') a = pose === 'windup' ? -2.2 : -1.5;
  if (kind === 'bow') a = pose === 'strike' || pose === 'ready' ? 0 : pose === 'windup' ? -0.5 : -1.4;
  const dx = Math.cos(a), dy = Math.sin(a), nx = -dy, ny = dx;
  const steel = ['#4a5470', '#7c88a8', '#b8c4dc', '#e4ecf8', '#ffffff'];
  const gold = ramp('#e0b040'), wood = ramp('#7a4a2a');
  const at = (d, o = 0) => [x + dx * d + nx * o, y + dy * d + ny * o];
  p.part(q => {
    const seg = (d0, d1, c, t = 1, o = 0) => { const [a0, b0] = at(d0, o), [a1, b1] = at(d1, o); q.line(a0, b0, a1, b1, c, t); };
    switch (kind) {
      case 'sword': seg(-2, 1, wood[1]); seg(2, 12, steel[2]); seg(2, 11, steel[4], 1, -0.8); q.line(...at(1.5, -2.5), ...at(1.5, 2.5), gold[2]); break;
      case 'rapier': seg(-2, 1, wood[1]); seg(2, 14, steel[3]); q.ball(...at(1.5), 1.8, 1.8, gold); break;
      case 'great': seg(-3, 1, wood[1], 2); seg(3, 15, steel[2], 3); seg(3, 15, steel[4], 1, -1); seg(4, 13, steel[1], 1, 1); q.line(...at(2, -3.5), ...at(2, 3.5), gold[2], 2); break;
      case 'bow': seg(-3, 6, wood[2], 2); q.line(...at(4, -5), ...at(6, 0), wood[3], 1); q.line(...at(6, 0), ...at(4, 5), wood[3], 1); q.line(...at(4, -5), ...at(4, 5), gold[2]); q.line(...at(4, -5), ...at(1, 0), '#eeeeee'); q.line(...at(4, 5), ...at(1, 0), '#eeeeee'); seg(1, 9, steel[4]); break;
      case 'spear': seg(-8, 12, wood[2]); seg(12, 16, steel[3], 2); seg(16, 17, steel[4]); break;
      case 'staff': seg(-9, 11, wood[2]); q.ball(...at(13), 2.6, 2.6, '#70e0d0'); q.px(...at(13).map(Math.round), '#ffffff'); break;
      case 'scythe': seg(-9, 14, '#3a3048'); for (let i = 0; i < 9; i++) { const [u, v] = at(14 - i * i * 0.06, i); q.rect(u, v, 2, 2, i < 6 ? steel[3] : '#e05070'); } break;
      case 'baton': seg(-1, 10, '#fafafa'); q.ball(...at(11), 1.8, 1.8, gold); break;
    }
  }, null, { lit: 0.75, shade: 0.85 });
}

// ---------------------------------------------------------------- Sir Bram, the toad knight
function toad(L, dir, pose, f) {
  const p = new Pix(CELL, CELL), side = dir >= 2, back = dir === 1;
  const S = skinRamp(L.skin), Bl = pal(L.belly), M = pal(L.top), G = pal(L.trim), K = pal(L.cape), Bt = pal(L.boots);
  const layer = fn => p.part(fn, null, { lit: 0.5, shade: 0.68 });
  const walk = pose === 'walk', ph = f % 4;
  let bob = walk ? [0, -2, 0, -2][ph] : f % 2, lean = 0, crouch = 0;
  const st = walk ? [1, 0, -1, 0][ph] : 0;
  if (pose === 'windup') lean = -2; if (pose === 'strike') { lean = 3; crouch = 1; } if (pose === 'hurt') lean = -3;
  if (pose === 'ready') crouch = 1; if (pose === 'weak' || pose === 'kneel') crouch = 4; if (pose === 'cheer') bob = f % 2 ? -3 : 0;
  const fy = FOOT_Y, bx = FOOT_X + (side ? lean : 0), by = fy - 10 + bob + crouch, hy = by - 8;
  const lift = walk || pose === 'cheer' ? Math.min(0, bob) : 0;
  if (!back) layer(q => {
    if (side) q.facet([bx - 3, by - 4, bx + 2, by - 4, bx, fy - 3, bx - 10 - (walk ? 3 : lean > 0 ? 5 : f % 2), fy - 4 - (lean > 0 ? 3 : 0)], K, { gx: -0.4 });
    else q.facet([bx - 7, by - 4, bx + 7, by - 4, bx + 10, fy - 2 + lift, bx - 10, fy - 2 + lift], K, { mid: 0.4 });
  });
  // legs
  layer(q => {
    if (side) {
      const a = pose === 'strike' ? 4 : st * 3;
      q.limb(bx - 1, by + 4, bx - 1 - a, fy - 2 + lift, 2.6, 2, S, { bias: -0.25 }); q.box(bx - 3 - a, fy - 3 + lift, 6, 3, Bt, { bias: -1 });
      q.limb(bx + 1, by + 4, bx + 1 + a, fy - 2 + lift, 2.8, 2, S); q.box(bx - 1 + a, fy - 3 + lift, 6, 3, Bt);
    } else for (const s of [-1, 1]) {
      const u = (st === s ? 2 : 0) - lift;
      q.ball(bx + s * 5, by + 5, 3.4, 3.4, S); q.box(bx + s * 5 - 3 + (s > 0 ? 0 : -1), fy - 3 - u, 7, 3, Bt);
    }
  });
  let hand = [bx + 3 + st * 2, by + 3];
  if (pose === 'ready') hand = [bx + 7, by + 1]; if (pose === 'windup') hand = [bx - 2, by - 6]; if (pose === 'strike') hand = [bx + 10, by];
  if (pose === 'cast' || pose === 'cheer') hand = [bx + 6, by - 10]; if (pose === 'hurt') hand = [bx + 5, by - 4];
  layer(q => {
    q.ball(bx, by + 1, side ? 6.5 : 7.5, 6.5, M);
    if (!back) { if (side) { q.vl(bx + 3, by - 2, 7, G[2]); } else { q.rect(bx - 2, by - 2, 4, 9, K[2]); q.vl(bx, by - 1, 6, G[3]); q.hl(bx - 1, by + 1, 3, G[3]); } }
    q.hl(bx - 6, by + 4, 12, Bt[1]);
  });
  if (back) layer(q => { q.facet([bx - 7, by - 4, bx + 7, by - 4, bx + 9, fy - 3 + lift, bx - 9, fy - 3 + lift], K); q.vl(bx - 3, by, 8, K[1]); q.vl(bx + 3, by, 8, K[1]); q.hl(bx - 8, fy - 5 + lift, 16, G[2]); });
  if (!side) layer(q => {
    const up = pose === 'cheer' || pose === 'cast';
    for (const s of [-1, 1]) { const ey = up ? by - 10 : by + 4 + (st === s ? -1 : 0); q.limb(bx + s * 7, by - 1, bx + s * 10, ey, 2.2, 2, S); q.ball(bx + s * 7.5, by - 2, 3.2, 2.6, G); }
  });
  // head
  layer(q => {
    const w = side ? 8 : 9.5, ox = side ? 1.5 : 0;
    if (side) { q.ball(bx + 3, hy - 5, 3.4, 3.4, S, { bias: -0.2 }); }
    else { q.ball(bx - 5, hy - 4.5, 3.6, 3.6, S); q.ball(bx + 5, hy - 4.5, 3.6, 3.6, S); }
    q.ball(bx + ox, hy, w, 5.6, S, { bias: 0.08 });
    if (side) q.ball(bx + 1, hy - 5, 3.6, 3.6, S);
    if (!back) for (let y = 2; y < 6; y++) for (let x = -10; x < 12; x++) if (q.get(bx + x, hy + y) && (!side || x > -2)) q.px(bx + x, hy + y, y > 3 ? Bl[1] : Bl[2]);
  });
  const shut = pose === 'hurt' || pose === 'weak' || pose === 'kneel';
  const eyeAt = (x, y) => {
    if (shut) { p.hl(x - 1, y, 3, '#1a2a18'); return; }
    p.rect(x - 1, y - 2, 3, 4, '#fff8d0'); p.rect(x + (side ? 0 : 0), y - 1, side ? 2 : 1, 3, '#1a1410'); if (!side) p.rect(x - (x < bx ? 0 : 1) + 0, y - 1, 1, 3, '#1a1410');
    p.px(x - 1, y - 2, '#ffffff');
  };
  if (!back) {
    if (side) { eyeAt(bx + 2, hy - 5); p.hl(bx - 1, hy + 1, 11, S[0]); p.px(bx - 2, hy, S[0]); p.px(bx + 8, hy - 2, S[0]); }
    else { eyeAt(bx - 5, hy - 4); eyeAt(bx + 5, hy - 4); p.hl(bx - 6, hy + 1, 12, S[0]); p.px(bx - 7, hy, S[0]); p.px(bx + 6, hy, S[0]); p.px(bx - 2, hy - 1, S[1]); p.px(bx + 1, hy - 1, S[1]); }
    if (pose === 'cheer' || pose === 'strike') p.rect(side ? bx + 4 : bx - 2, hy + 2, 4, 1, '#a03040');
  } else { p.px(bx - 3, hy, S[1]); p.px(bx + 2, hy + 2, S[1]); p.px(bx + 4, hy - 1, S[1]); }
  // circlet + plume
  layer(q => {
    if (side) { q.curve([bx - 3, hy - 4, bx - 8, hy - 13, bx - 13, hy - 6 + (f % 2)], 2.2, 1, K); }
    else q.curve([bx, hy - 5, bx + 1, hy - 13, bx + 5, hy - 11 + (f % 2)], 2, 1.2, K);
  });
  if (side) {
    p.hl(bx - 6, hy - 2, 6, G[2]);
    if (['ready', 'windup', 'strike', 'weak', 'cheer'].includes(pose)) weapon(p, 'great', hand[0] - (pose === 'strike' ? 4 : 0), hand[1] + (pose === 'cheer' ? 4 : 0), pose, f);
    layer(q => { q.limb(bx, by - 1, hand[0], hand[1], 2.3, 2, S); q.ball(bx, by - 1.5, 3.6, 3, G); });
  } else {
    p.hl(bx - 2, hy - 5, 4, G[3]); p.px(bx, hy - 6, '#60c0ff');
    if (['ready', 'cheer', 'strike'].includes(pose)) weapon(p, 'great', bx + 10, pose === 'cheer' ? by - 6 : by + 4, 'front', f);
  }
  return p;
}

// ---------------------------------------------------------------- Hob, the automaton monk
function bot(L, dir, pose, f) {
  const p = new Pix(CELL, CELL), side = dir >= 2, back = dir === 1;
  const M = pal(L.metal), D = pal(L.trim), Sx = pal(L.sash), I = pal('#6a6470');
  const layer = fn => p.part(fn, null, { lit: 0.7, shade: 0.85 });
  const walk = pose === 'walk', ph = f % 4, st = walk ? [1, 0, -1, 0][ph] : 0;
  let bob = walk ? ph % 2 : f % 2, lean = 0, crouch = 0;
  if (pose === 'windup') lean = -2; if (pose === 'strike') lean = 3; if (pose === 'hurt') lean = -3;
  if (pose === 'ready') crouch = 1; if (pose === 'weak' || pose === 'kneel') crouch = 4; if (pose === 'cheer') bob = f % 2 ? -2 : 0;
  const fy = FOOT_Y, bx = FOOT_X + (side ? lean : 0), by = fy - 13 + bob + crouch, hy = by - 10;
  const fist = (x, y, dark) => layer(q => { q.ball(x, y, 3.6, 3.4, M, { bias: dark ? -0.25 : 0.05 }); q.hl(Math.round(x) - 2, Math.round(y), 4, D[1]); });
  const fistArm = (sx, sy, x, y, dark) => { layer(q => q.limb(sx, sy, x, y, 1.8, 1.8, I, { bias: dark ? -0.2 : 0 })); fist(x, y, dark); };
  let h1 = [bx + 2 + st * 3, by + 6], h2 = [bx - st * 3, by + 6];
  if (pose === 'ready') { h1 = [bx + 8, by + 1]; h2 = [bx + 6, by - 3]; }
  if (pose === 'windup') { h1 = [bx - 7, by]; h2 = [bx + 8, by - 1]; }
  if (pose === 'strike') { h1 = [bx + 13, by - 2]; h2 = [bx - 3, by + 4]; }
  if (pose === 'cast' || pose === 'cheer') { h1 = [bx + 7, by - 13]; h2 = [bx - 5, by - 12]; }
  if (pose === 'hurt') { h1 = [bx + 6, by - 6]; h2 = [bx - 7, by - 4]; }
  if (side) fistArm(bx, by - 3, h2[0], h2[1], true);
  layer(q => {
    if (side) {
      const a = pose === 'strike' ? 4 : pose === 'ready' ? 3 : st * 3;
      q.limb(bx - 1, by + 6, bx - 1 - a, fy - 3, 2.2, 2, I, { bias: -0.2 }); q.box(bx - 4 - a, fy - 3, 7, 4, D, { bias: -1 });
      q.limb(bx + 1, by + 6, bx + 1 + a, fy - 3, 2.2, 2, I); q.box(bx - 2 + a, fy - 3, 7, 4, M);
    } else for (const s of [-1, 1]) {
      const u = st === s ? 2 : 0;
      q.box(bx + s * 4 - 2, by + 5, 4, fy - by - 7, I); q.box(bx + s * 4 - 3 + (s > 0 ? 1 : -1) , fy - 4 - u, 6, 5, M);
    }
  });
  if (side) layer(q => { q.box(bx - 10, by - 6, 4, 9, I); q.box(bx - 10, by - 11, 2, 6, D); });
  layer(q => {
    q.ball(bx, by, side ? 7.5 : 9, 8, M, { bias: 0.05 });
    for (let x = -9; x <= 9; x++) for (let y = 3; y < 6; y++) q.over(bx + x, by + y, Sx[y === 3 ? 3 : x > 3 ? 1 : 2]);
    if (side) { q.limb(bx - 6, by + 4, bx - 11, by + 8 + (f % 2), 1.5, 1, Sx); for (let i = 0; i < 4; i++) q.over(bx - 3 + i * 2, by - 5 + i * 2, D[0]); q.over(bx + 5, by - 1, L.eye); q.over(bx + 5, by, L.eye); }
    else if (!back) {
      q.ball(bx, by - 1, 3, 3, D); q.ball(bx, by - 1, 1.8, 1.8, ['#1a6a8a', '#30a0c0', L.eye, '#c0ffff', '#ffffff']);
      for (let i = -6; i <= 6; i += 2) { const y = by - 6 + Math.round(4 - Math.abs(i) * 0.6) ; q.rect(bx + i, y - (Math.abs(i) < 3 ? -3 : 0) + 0, 1, 1, D[0]); }
      q.box(bx + 3, by + 5, 2, 5, Sx);
    } else { q.box(bx - 4, by - 5, 8, 7, I); for (let i = 0; i < 3; i++) q.hl(bx - 3, by - 4 + i * 2, 6, I[0]); }
    for (const [x, y] of [[-6, -3], [6, -3], [-5, 1], [5, 1]]) if (!side) q.over(bx + x, by + y, M[4]);
  });
  if (!side && !back) for (let i = -3; i <= 3; i++) { const x = bx + i * 2, y = by - 7 + Math.round(3.2 - i * i * 0.3); p.rect(x - 0, y, 2, 2, i % 2 ? '#8a4a2a' : '#5a2e1c'); }
  // head
  layer(q => {
    q.vl(bx + (side ? -1 : 0), hy - 9, 4, I[3]); q.ball(bx + (side ? -0.5 : 0.5), hy - 9.5, 1.6, 1.6, Sx);
    q.ball(bx, hy, side ? 6 : 6.8, 5.6, M, { bias: 0.1 });
    if (!back) { if (side) q.rect(bx + 1, hy - 1, 5, 3, '#2a2030'); else { q.rect(bx - 5, hy - 1, 10, 4, '#2a2030'); } }
    else q.hl(bx - 5, hy + 1, 10, D[1]);
  });
  if (!back) {
    const e = pose === 'hurt' || pose === 'weak' ? '#ff8060' : L.eye;
    const ey = (x) => { if (pose === 'cheer') { p.hl(x, hy, 2, e); } else if (crouch > 2) p.hl(x, hy + 1, 2, e); else { p.rect(x, hy - (side ? 1 : 0), 2, side ? 2 : 2, e); p.px(x, hy - (side ? 1 : 0), '#ffffff'); } };
    if (side) ey(bx + 3); else { ey(bx - 3); ey(bx + 1); }
  }
  if (side) { fistArm(bx, by - 3, h1[0], h1[1]); layer(q => q.ball(bx, by - 4, 3.6, 3.2, D)); }
  else for (const s of [-1, 1]) {
    const up = pose === 'cheer' || pose === 'cast';
    fistArm(bx + s * 8, by - 3, bx + s * (up ? 11 : 11), up ? by - 13 : by + 5 + (st === s ? -1 : 1) - 1);
    layer(q => q.ball(bx + s * 8.5, by - 4, 3.4, 3, D));
  }
  return p;
}

export function figure(look, dir, pose = 'idle', f = 0) {
  const L = typeof look === 'string' ? LOOKS[look] : look;
  if (pose === 'ko') {
    // Lie the standing figure on its back.
    const src = (L.kind === 'toad' ? toad : L.kind === 'bot' ? bot : human)(L, 2, 'hurt', 0), p = new Pix(CELL, CELL);
    for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) {
      const c = src.get(x, y); if (!c) continue;
      p.px(FOOT_X + 16 - (FOOT_Y - y), FOOT_Y + 1 - Math.round((x - FOOT_X + 9) * 0.8), c);
    }
    return p;
  }
  const d = dir === 3 ? 2 : dir; // built facing right, mirrored for left
  const make = L.kind === 'toad' ? toad : L.kind === 'bot' ? bot : human;
  const p = make(L, d, pose, f);
  return dir === 2 ? p.flip() : p;
}
