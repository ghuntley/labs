// Adjustments to the shared dressing (`env.dress`), which adds decals and clutter on top of what each set
// already carries. These keep it off staged action and leave out things the sets model themselves.

// Nothing with height on the floor here; flat litter may stay.
const clear = (...box) => ({ box, what: 'solid' });
// Nothing at all, decals included.
const bare = (...box) => ({ box, what: 'all' });

// Volume around a `{box: [x, y, z, w, h, d], yaw}` collider, from `lift` above its base to `up` above its top.
function over(c, lift = 0.3, up = 1.5) {
  const [x, y, z, w, h, d] = c.box, s = Math.abs(Math.sin(c.yaw || 0)), k = Math.abs(Math.cos(c.yaw || 0));
  const ex = (k * w + s * d) / 2 + 0.1, ez = (s * w + k * d) / 2 + 0.1, r = v => Math.round(v * 100) / 100;
  return [r(x - ex), r(y - h / 2 + lift), r(z - ez), r(x + ex), r(y + h / 2 + up), r(z + ez)];
}

export const subway = {
  // Bodies are thrown into this wall and run along it, so it carries no cabinets.
  avoid: ['junction_box', 'fuse_board', 'hose_reel', 'sign_exit'],
  layers: { runs: 0.5 },
  keepOut: [
    clear(-7.8, -0.2, -30, 4, 2, 33),      // the duelling ground
    bare(-7.9, 0, -4.6, -6.8, 3.2, -1.4),  // where the crater opens
    bare(-7.9, 0, 13.3, -6.8, 3.4, 16.7),  // and the first crack
    bare(-9.9, -0.2, -19.5, -4.6, 4, -8),  // the sleeper's corner, dressed by hand
    clear(-14, -0.2, -39.4, -7.6, 2, -37.1), // the passage the crew arrive through
    clear(-2.8, 5.8, 46, 0, 8, 51),        // the way out
    clear(4, -1.5, -42, 7.4, 3, 40),       // the train's path
  ],
};

export const street = colliders => ({
  // The avenue has its own hydrants, bins and post box, and the chase runs the length of the kerb.
  avoid: ['hydrant', 'mailbox', 'bollard', 'cart', 'news_box', 'a_board'],
  keepOut: [
    clear(-62, 0, 7, -34, 2.5, 12.2),      // the phone snatch and Neo's run from it
    clear(5, 0, -12.2, 15, 2.5, -7),       // mouth of the passage
    clear(5.6, 0, -58.5, 14.4, 2.5, -51),  // the duel in the market
    clear(15.5, 0, -70, 17.2, 2.5, -25.8), // east row of stalls, which the shared zones leave to the street
    clear(25.8, 0, -91, 32.2, 2.5, -75),   // the dead end
    // cars and stalls: the stalls' goods are culled by distance, so the dressing cannot see them
    ...colliders.filter(c => c.box && c.tag === 'cover').map(c => over(c)),
  ],
});

export const tenement = {
  // Extinguishers, radiators and shoes are modelled in place.
  avoid: ['fire_ext', 'extinguisher', 'radiator', 'shoes', 'junction_box', 'fuse_board', 'broom', 'switch_box', 'laundry_basket', 'wastebasket', 'sign_exit'],
  layers: { runs: 0.5, 'decals.mid': 0.6 },
  keepOut: [
    clear(-2.4, 1.2, -0.7, 2.4, 9, 9.2),   // stair landings
    clear(2, 6.6, 6.3, 26.2, 9, 9.6),      // the hall and the way into the flat
    clear(23.6, 6.6, 10.2, 29.2, 9, 14.9), // the kitchen
    clear(29, 3, 9, 32, 9, 16),            // the fire escape
    clear(30.4, -0.2, 7, 36.5, 2.5, 16),   // the heap Neo lands in and the camera beside it
    clear(30.8, -0.2, -30, 34.8, 2.5, 12), // down the alley
  ],
};

export const hotel = {
  // A gutted building under renovation.
  avoid: ['folding_chair', 'frame_lean', 'alarm_bell', 'switch_box', 'picture', 'alarm_clock'],
  keepOut: [
    clear(-1.5, -0.2, -14, 1.5, 2.5, 11),  // the corridor, fought down from end to end
    clear(-1.2, -0.2, 8, 1.2, 2.5, 14),    // to the lift
  ],
};

export const escape = {
  keepOut: [
    clear(-2, -7.2, -65, 2.2, -4.5, -14),  // up the alley
    clear(-1, -6.5, -17.5, 8.5, 2.5, -14), // and the fire escape
  ],
};
