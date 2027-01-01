// Classes, arms, engines of war and the two crowns. Indices are wire IDs:
// append only, or bump the live mode.

export const TEAMS = [
  { id: 'vale', name: 'Valemere', adj: 'Valemere', color: '#3d8bff', dark: '#1f4fa8', light: '#a9ccff', trim: '#f2c14e', rgb: [0.16, 0.42, 0.92], shape: 'round' },
  { id: 'ember', name: 'Emberhold', adj: 'Emberhold', color: '#ff4b3e', dark: '#a3221c', light: '#ffb3a8', trim: '#2b2b30', rgb: [0.88, 0.2, 0.14], shape: 'diamond' },
];

// kind: melee | shot | lob | blast
// dmg: to soldiers. veh: to engines. wall: to structures.
// Melee: windS (player startup), recS (recovery), reachM, arcDeg, cleave.
// Shot: speed m/s, drop (gravity m/s2), mag, reloadS, gapS, reserve.
const W = [];
const def = (id, o) => { const w = { idx: W.length, id, dmg: 0, veh: 0, wall: 0, head: 1.6, knock: 3, ...o }; W.push(w); return w; };

def('sword', { name: 'Longsword', kind: 'melee', dmg: 52, veh: 8, wall: 12, reachM: 3.0, arcDeg: 60, windS: 0.07, recS: 0.38, cleave: 2, guard: 1, knock: 4 });
def('axes', { name: 'Throwing axes', kind: 'shot', proj: 'axe', dmg: 70, veh: 10, wall: 15, speed: 55, drop: 9, mag: 5, reserve: 0, gapS: 0.55, reloadS: 0, windS: 0.08, zoom: 1.15, rangeM: 45, knock: 4 });
def('crossbow', { name: 'Crossbow', kind: 'shot', proj: 'bolt', dmg: 72, veh: 12, wall: 6, speed: 95, drop: 5, mag: 1, reserve: 24, gapS: 0.3, reloadS: 1.25, zoom: 1.5, rangeM: 110, head: 1.8, knock: 4 });
def('mace', { name: 'Flanged mace', kind: 'melee', dmg: 42, veh: 14, wall: 45, reachM: 2.4, arcDeg: 50, windS: 0.07, recS: 0.36, cleave: 1, guard: 0.6, knock: 5 });
def('bombard', { name: 'Hand bombard', kind: 'lob', proj: 'ball', dmg: 90, veh: 260, wall: 320, radiusM: 4, speed: 52, drop: 9, mag: 1, reserve: 6, gapS: 0.4, reloadS: 3, zoom: 1.25, rangeM: 90, knock: 9 });
def('hammer', { name: 'Warhammer', kind: 'melee', dmg: 64, veh: 60, wall: 160, repair: 70, reachM: 2.7, arcDeg: 50, windS: 0.12, recS: 0.55, cleave: 2, guard: 0.6, breaks: true, heavy: true, knock: 8 });
def('repeater', { name: 'Repeating crossbow', kind: 'shot', proj: 'bolt', dmg: 21, veh: 4, wall: 4, speed: 85, drop: 5, mag: 14, reserve: 84, gapS: 0.17, reloadS: 2.1, auto: true, spreadDeg: 1.1, zoom: 1.35, rangeM: 90, knock: 1 });
def('halberd', { name: 'Halberd', kind: 'melee', dmg: 56, veh: 45, wall: 30, reachM: 3.5, arcDeg: 40, windS: 0.1, recS: 0.5, cleave: 3, guard: 0.7, heavy: true, knock: 6 });
def('longbow', { name: 'Longbow', kind: 'shot', proj: 'arrow', dmg: 100, minDmg: 30, veh: 8, wall: 4, speed: 105, drop: 7, mag: 1, reserve: 30, gapS: 0.25, reloadS: 0.45, drawS: 0.75, zoom: 2.6, rangeM: 200, head: 2, knock: 5 });
def('seax', { name: 'Hunting seax', kind: 'melee', dmg: 36, veh: 4, wall: 8, reachM: 2.3, arcDeg: 50, windS: 0.05, recS: 0.26, cleave: 1, guard: 0.5, knock: 2 });
def('firepot', { name: 'Fire pot', kind: 'lob', proj: 'pot', dmg: 70, veh: 70, wall: 120, radiusM: 4.5, speed: 24, drop: 14, fuseS: 0.7, fire: true, knock: 7, thrown: true });
def('smokepot', { name: 'Smoke pot', kind: 'lob', proj: 'smoke', dmg: 0, radiusM: 0, speed: 24, drop: 14, fuseS: 0.3, smoke: true, thrown: true });
def('keg', { name: 'Powder keg', kind: 'blast', dmg: 160, veh: 520, wall: 900, radiusM: 7, knock: 12 });
def('charge', { name: 'Shield charge', kind: 'melee', dmg: 40, veh: 0, wall: 90, reachM: 3, knock: 13, breaks: true, stagger: 1.0 });
def('lance', { name: 'Lance', kind: 'melee', dmg: 110, veh: 30, wall: 20, reachM: 4.5, arcDeg: 35, windS: 0.08, recS: 0.7, cleave: 2, knock: 12, breaks: true, mounted: true });
def('trample', { name: 'Trampled', kind: 'melee', dmg: 70, veh: 0, wall: 60, reachM: 4, knock: 12, breaks: true, mounted: true });
def('ballista', { name: 'Great ballista', kind: 'lob', proj: 'greatbolt', dmg: 130, veh: 300, wall: 520, radiusM: 5, speed: 85, drop: 4, gapS: 2.6, rangeM: 140, knock: 11, mounted: true });
def('boulder', { name: 'Mangonel', kind: 'lob', proj: 'boulder', dmg: 170, veh: 420, wall: 1200, radiusM: 8, speed: 48, drop: 16, gapS: 4.5, rangeM: 190, knock: 14, mounted: true });
def('skybolts', { name: 'Skywing repeater', kind: 'shot', proj: 'bolt', dmg: 30, veh: 26, wall: 10, speed: 100, drop: 3, gapS: 0.14, auto: true, spreadDeg: 1.2, rangeM: 120, knock: 1, mounted: true });
def('skyfire', { name: 'Skywing firebomb', kind: 'lob', proj: 'bomb', dmg: 110, veh: 220, wall: 500, radiusM: 6.5, speed: 0, drop: 14, gapS: 1.8, fire: true, knock: 10, mounted: true });
def('barrage', { name: 'Trebuchet barrage', kind: 'blast', proj: 'meteor', dmg: 120, veh: 260, wall: 800, radiusM: 6.5, knock: 12 });
def('flames', { name: 'Flames', kind: 'blast', dmg: 8, knock: 0 });
def('rubble', { name: 'Falling rubble', kind: 'blast', dmg: 60, knock: 4 });
def('wreck', { name: 'Wreck', kind: 'blast', dmg: 80, veh: 100, wall: 200, radiusM: 5, knock: 10 });

export const WEAPONS = W;
export const WID = Object.fromEntries(W.map(w => [w.id, w.idx]));
export const weapon = id => W[WID[id]];

export const CLASSES = [
  { id: 'knight', name: 'Knight', role: 'Assault', hp: 140, speed: 1.08, plate: 0.75, arms: ['sword', 'axes'], gadget: 'charge', gadgetName: 'Shield charge', gadgetS: 5, gadgetText: 'Rush forward, bowling over foes and breaking guards.', thrown: 'firepot', throws: 2,
    blurb: 'Sword and shield in heavy plate that turns aside arrows. Block just in time to parry. Each kill readies your charge.' },
  { id: 'surgeon', name: 'Surgeon', role: 'Medic', hp: 100, speed: 1.06, arms: ['crossbow', 'mace'], gadget: 'satchel', gadgetName: 'Herb satchel', gadgetS: 14, gadgetText: 'Drop a satchel that heals every ally nearby. Revives three times faster.', thrown: 'smokepot', throws: 2,
    blurb: 'Crossbow and mace. The fastest hands on the field for getting the fallen back up.' },
  { id: 'sapper', name: 'Sapper', role: 'Engineer', hp: 100, speed: 1.0, arms: ['bombard', 'hammer'], gadget: 'keg', gadgetName: 'Powder keg', gadgetS: 16, gadgetText: 'Set a keg with a short fuse. Flattens walls and wrecks engines.', thrown: 'firepot', throws: 1,
    blurb: 'Hand bombard and warhammer. Bring down walls and war engines, or hammer your own back together.' },
  { id: 'warden', name: 'Warden', role: 'Support', hp: 140, speed: 0.92, arms: ['repeater', 'halberd'], gadget: 'supply', gadgetName: 'Supply mantlet', gadgetS: 18, gadgetText: 'Raise a timber mantlet that stops enemy arrows, lets yours through and restocks allies behind it.', thrown: 'firepot', throws: 2,
    blurb: 'Repeating crossbow and halberd. Heavy armour, steady volleys, and cover wherever you plant it.' },
  { id: 'ranger', name: 'Ranger', role: 'Recon', hp: 90, speed: 1.1, arms: ['longbow', 'seax'], gadget: 'mark', gadgetName: "Hunter's horn", gadgetS: 22, gadgetText: 'Sound the horn to reveal every foe within 70 m to your whole side.', thrown: 'firepot', throws: 1,
    blurb: 'Longbow and seax. Hold to draw, aim to steady. A full draw fells most soldiers.' },
];
for (const [i, c] of CLASSES.entries()) { c.idx = i; c.w = c.arms.map(a => WID[a]); c.tw = WID[c.thrown]; c.melee = c.w.find(i => W[i].kind === 'melee'); c.ranged = c.w.find(i => W[i].kind !== 'melee'); }

export const VEHICLES = [
  { id: 'horse', name: 'Warhorse', role: 'Light cavalry', hp: 260, speed: 17, rev: 3, accel: 9, turn: 2.3, radius: 0.9, height: 2.4, armor: 1, arms: ['lance', 'trample'], cam: 6.5, camUp: 3.2, respawnS: 20, exposed: true,
    blurb: 'Gallop down infantry. Trample at speed, thrust with the lance.' },
  { id: 'ram', name: 'Iron ram', role: 'Heavy armour', hp: 1500, speed: 8.5, rev: 4, accel: 4, turn: 1.05, radius: 2.3, height: 3.4, armor: 0.25, arms: ['ballista', 'trample'], cam: 11, camUp: 5.5, respawnS: 40, crush: true, turret: true,
    blurb: 'Armoured siege engine. Smashes through walls; the roof ballista bursts on impact.' },
  { id: 'mangonel', name: 'Mangonel', role: 'Artillery', hp: 650, speed: 6.5, rev: 3, accel: 4, turn: 1.2, radius: 1.9, height: 2.8, armor: 0.6, arms: ['boulder'], cam: 11, camUp: 6, respawnS: 35,
    blurb: 'Lobs boulders over walls. Look higher to throw them further.' },
  { id: 'skywing', name: 'Skywing', role: 'Air support', hp: 480, speed: 24, rev: 0, accel: 10, turn: 1.5, radius: 2.4, height: 2, armor: 0.8, arms: ['skybolts', 'skyfire'], cam: 15, camUp: 4.6, respawnS: 45, air: true, ceiling: 70,
    blurb: 'Flapping war kite. Nose repeater on attack, hurled firebombs on aim.' },
];
for (const [i, v] of VEHICLES.entries()) { v.idx = i; v.w = v.arms.map(a => WID[a]); }
export const VID = Object.fromEntries(VEHICLES.map(v => [v.id, v.idx]));
// What each crown fields.
export const FLEET = ['horse', 'horse', 'horse', 'ram', 'mangonel', 'skywing'].map(k => VID[k]);

export const GADGETS = ['satchel', 'supply', 'keg', 'smoke', 'fire'];

export const SQUADS = ['Alder', 'Briar', 'Cinder', 'Drake', 'Elm', 'Flint', 'Gorse', 'Hart', 'Ivy', 'Juniper', 'Kestrel', 'Larch'];

export const SCORE = {
  kill: 100, head: 25, melee: 20, assist: 50, revive: 100, capture: 250, neutralize: 150, hold: 25, defend: 25,
  heal: 20, supply: 20, repair: 20, wreck: 300, horse: 100, breach: 10, order: 50, spot: 25, parry: 25, longshot: 50, squad: 20,
};
export const SCORE_KEYS = Object.keys(SCORE);
export const SCORE_TEXT = {
  kill: 'Enemy felled', head: 'Headshot', melee: 'Blade work', assist: 'Assist', revive: 'Revived', capture: 'Banner taken', neutralize: 'Banner lowered',
  hold: 'Holding', defend: 'Defender', heal: 'Healed', supply: 'Resupplied', repair: 'Repaired', wreck: 'Engine destroyed', horse: 'Rider unhorsed',
  breach: 'Breach', order: 'Order followed', spot: 'Spotted', parry: 'Parry', longshot: 'Long shot', squad: 'Squad kill',
};

const A = ['Wat', 'Hob', 'Isolde', 'Maud', 'Odo', 'Alys', 'Piers', 'Edda', 'Rolf', 'Joan', 'Bram', 'Nell', 'Cuthbert', 'Wynn', 'Godric', 'Tilda', 'Osric', 'Mabel', 'Hugh', 'Rowan', 'Agnes', 'Fulk', 'Ysolt', 'Col', 'Bess', 'Ansel', 'Gytha', 'Leofric', 'Sabine', 'Tam', 'Elgiva', 'Jory'];
const B = ['Thatcher', 'Cooper', 'Fletcher', 'Marsh', 'Pike', 'Crowe', 'Ashdown', 'Miller', 'Hollow', 'Tanner', 'Reed', 'Blackwood', 'Fenn', 'Garrow', 'Kettle', 'Lark', 'Moss', 'Oakes', 'Quill', 'Rook', 'Stone', 'Thorne', 'Underhill', 'Vane', 'Wainwright', 'Yarrow', 'Birch', 'Dunn'];
export const botName = (i, seed = 0) => `${A[(i * 7 + seed) % A.length]} ${B[(i * 11 + ((i / 32) | 0) * 5 + seed * 3) % B.length]}`;

export const RANKS = ['Levy', 'Footman', 'Man-at-arms', 'Serjeant', 'Squire', 'Knight', 'Banneret', 'Castellan', 'Baron', 'Marshal', 'Warmaster'];
export const rankOf = xp => { let r = 0, need = 1500, at = 0; while (r < RANKS.length - 1 && xp >= at + need) { at += need; need = Math.round(need * 1.35); r++; } return { r, name: RANKS[r], into: xp - at, need: r < RANKS.length - 1 ? need : 0 }; };
