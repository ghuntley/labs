// Handling and body sizes. Index is the wire id; 0 means on foot.
// len/wid/hgt in metres, top in m/s, acc in m/s², grip and turn in 1/s and rad/s.
const V = (id, key, name, o) => ({ id, key, name, seats: 2, hp: 100, brake: 16, turn: 2.3, grip: 9, mass: 1000, cruise: 11, horn: 'car', cam: 6.5, ...o });

export const VEHICLES = [
  null,
  V(1, 'auto', 'Auto-rickshaw', { len: 2.7, wid: 1.4, hgt: 1.8, top: 23, acc: 9.5, turn: 2.9, grip: 8, mass: 450, hp: 90, cruise: 9.5, horn: 'auto', seats: 4, cam: 5.6, small: true, wheels: 3 }),
  V(2, 'scooter', 'Scooter', { len: 1.85, wid: 0.75, hgt: 1.6, top: 25, acc: 11, turn: 3.1, grip: 10, mass: 200, hp: 60, cruise: 11, horn: 'scooter', cam: 5, small: true, bike: true }),
  V(3, 'bike', 'Thumper 350', { len: 2.15, wid: 0.8, hgt: 1.6, top: 33, acc: 14, turn: 2.8, grip: 10, mass: 280, hp: 70, cruise: 12.5, horn: 'bike', cam: 5.2, small: true, bike: true }),
  V(4, 'hatch', 'Chhotu Hatchback', { len: 3.7, wid: 1.65, hgt: 1.55, top: 29, acc: 10.5, turn: 2.5, grip: 9, mass: 850, hp: 110, cruise: 11, seats: 4 }),
  V(5, 'taxi', 'Kaali-Peeli Taxi', { len: 4.0, wid: 1.65, hgt: 1.6, top: 27, acc: 9.5, turn: 2.45, grip: 8.5, mass: 1000, hp: 120, cruise: 10.5, horn: 'taxi', seats: 4 }),
  V(6, 'classic', 'Nawab Classic', { len: 4.4, wid: 1.8, hgt: 1.65, top: 28, acc: 9, turn: 2.3, grip: 7.5, mass: 1250, hp: 150, cruise: 10.5, horn: 'classic', seats: 4, cam: 7 }),
  V(7, 'suv', 'Toofan SUV', { len: 4.6, wid: 1.95, hgt: 1.9, top: 32, acc: 11.5, turn: 2.25, grip: 9, mass: 1900, hp: 180, cruise: 12, horn: 'suv', seats: 4, cam: 7.4 }),
  V(8, 'bus', 'City Bus', { len: 10.5, wid: 2.55, hgt: 3.3, top: 21, acc: 5.5, turn: 1.45, grip: 8, mass: 9000, hp: 320, cruise: 8.5, brake: 11, horn: 'bus', seats: 8, cam: 13, heavy: true }),
  V(9, 'truck', 'Decorated Lorry', { len: 8.6, wid: 2.5, hgt: 3.6, top: 22, acc: 6, turn: 1.55, grip: 8, mass: 8000, hp: 320, cruise: 8.5, brake: 11, horn: 'truck', seats: 4, cam: 12, heavy: true }),
  V(10, 'tempo', 'Jugaad Mini Truck', { len: 3.9, wid: 1.6, hgt: 2.3, top: 22, acc: 8, turn: 2.4, grip: 8.5, mass: 1100, hp: 130, cruise: 9, horn: 'tempo', cam: 7 }),
  V(11, 'jeep', 'Police Jeep', { len: 4.1, wid: 1.8, hgt: 2.0, top: 30, acc: 11.5, turn: 2.45, grip: 9.5, mass: 1600, hp: 170, cruise: 12, horn: 'siren', seats: 4, cam: 7, police: true }),
  V(12, 'copbike', 'Police Interceptor', { len: 2.15, wid: 0.8, hgt: 1.6, top: 33, acc: 14, turn: 2.9, grip: 10.5, mass: 300, hp: 80, cruise: 13, horn: 'siren', cam: 5.2, small: true, bike: true, police: true }),
  V(13, 'sports', 'Bijli GT', { len: 4.4, wid: 2.0, hgt: 1.25, top: 40, acc: 16, turn: 2.6, grip: 11, mass: 1300, hp: 110, cruise: 13, horn: 'suv', cam: 6.6 }),
  V(14, 'tow', 'Bhatia Tow Truck', { len: 6.4, wid: 2.3, hgt: 2.8, top: 25, acc: 8, turn: 1.9, grip: 8.5, mass: 4500, hp: 260, cruise: 10, brake: 13, horn: 'truck', cam: 10, heavy: true }),
  V(15, 'cart', 'Thela Handcart', { len: 2.4, wid: 1.3, hgt: 1.6, top: 6, acc: 4, turn: 2.6, grip: 10, mass: 250, hp: 50, cruise: 2.2, horn: 'bell', seats: 1, cam: 5, small: true, noSteal: true }),
];
export const VID = Object.fromEntries(VEHICLES.filter(Boolean).map((v) => [v.key, v.id]));

// Relative mix of traffic by district.
const BASE = { auto: 26, scooter: 24, bike: 16, hatch: 14, taxi: 7, classic: 3, suv: 5, bus: 4, truck: 2, tempo: 6, cart: 1.5, sports: 0.4 };
export const MIX = {
  bazaar: { ...BASE, auto: 32, scooter: 30, cart: 5, bus: 2, suv: 2, truck: 0.5 },
  station: { ...BASE, taxi: 18, bus: 9, auto: 28 },
  tech: { ...BASE, hatch: 24, suv: 14, auto: 18, sports: 2.5, cart: 0, bus: 5 },
  sea: { ...BASE, taxi: 14, hatch: 18, classic: 6, sports: 2, bus: 6, cart: 0.5 },
  film: { ...BASE, suv: 12, classic: 7, sports: 3 },
  transport: { ...BASE, truck: 22, tempo: 20, auto: 14, scooter: 12, bus: 3 },
  colony: { ...BASE },
  maidan: { ...BASE, bus: 6 },
};

export const PAINT = {
  auto: [0x2f9e44, 0x1d1d1d, 0x2f9e44, 0xf2c200],
  scooter: [0xd94f4f, 0x3d8fd1, 0xf0f0e8, 0x59b7a0, 0xe9a23b, 0x8e6bbf],
  bike: [0x1f1f24, 0xa3201c, 0x2e4d2e, 0x24406e],
  hatch: [0xf4f4f0, 0xc0c4c8, 0xc8302c, 0x2f62b0, 0xf4f4f0, 0xe07b28, 0x7a1f2b],
  taxi: [0x161616],
  classic: [0xf2efe4, 0xf2efe4, 0x9fc7c0, 0x6d1f2a],
  suv: [0xf5f5f5, 0x1c1c20, 0x8a8f96, 0x5a1e1e],
  bus: [0xc8281e, 0x2c7a3f, 0xd9622b, 0x2a5caa],
  truck: [0xe8641b, 0xd42a2a, 0x1f7ac2, 0xe0a800, 0x2c9a55],
  tempo: [0xf0f0ea, 0x3b78c4, 0xe8b923, 0x4c9a52],
  jeep: [0xf2f2ee], copbike: [0xf2f2ee],
  sports: [0xff3b1f, 0xffc400, 0x18b5d8, 0x7bd62a],
  tow: [0x6b2fa0],
  cart: [0x8a5a32],
};
