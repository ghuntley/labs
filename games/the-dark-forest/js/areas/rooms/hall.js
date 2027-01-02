// The General Assembly hall, rebuilt around the original marks and seating.
export function hall(L, o, b, base, H) {
  base();
  const fut = H.has(o, 'future');
  L.strip(i => !!i.prim);
  L.extras = L.extras.filter(e => e.k !== 'picture' && e.k !== 'dome' && e.k !== 'shaft');
  L.decals = []; L.lights.length = 0; L.dressed = true; L.contact = false;
  L.put('rooms_hall', 0, 0, { y: 0, solid: false, cast: false, tint: fut ? [0.55, 0.68, 0.95] : undefined });
  L.put(fut ? 'rooms_insignia' : 'rooms_emblem', 0, 0, { y: 0, solid: false, cast: false });
  L.extra('rooms_dome', { x: 0, y: 15.5, z: 1, r: 9.6, fut });
  for (const i of L.items) if (i.m === 'seats') { i.tint = fut ? [0.6, 0.68, 0.85] : [1, 1, 1]; if (i.z > 6) i.m = 'rooms_seats_lo'; }
  const warm = fut ? 0xc8dcff : 0xffdcb0;
  // a key on the rostrum from the front of the dome, softer pools over the delegates
  L.light(3, 11, -4, warm, 260, 34, { at: [0, 1, -11], angle: 0.75 });
  L.light(-6, 10, -6, warm, 120, 26, { at: [-2, 1, -9], angle: 0.8 });
  L.light(0, 12, 4, fut ? 0x90b0ff : 0xffe8c8, 160, 34, { shadow: false });
  for (const s of [-1, 1]) { L.light(s * 11, 6, -12, fut ? 0x80a8ff : 0xffb870, 70, 18, { shadow: false }); L.light(s * 9, 8, 12, warm, 80, 22, { shadow: false }); }
  L.shaft(2, 15, -5, 0, 1, -12.5, 1.6, warm, 0.035);
  L.field = { keyK0: 0.6 };
  L.shots = [{ pos: [9, 6, 12], at: [0, 4, -14], fov: 50 }, { pos: [-5, 1.6, -3], at: [0, 3, -13], fov: 45 }];
}
export const looks = {
  hall: { exp: 1.2, dens: 0.004, fog: 0x1c1610, vol: 0.002, haze: 0.008, con: 1.1, vig: 0.5, glowK: 1.2 },
  'hall.future': { exp: 1.2, dens: 0.004, glowK: 1.2 },
};
