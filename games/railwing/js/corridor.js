// Train coordinates, like the flight model: x right, s forward, h above deck.
// The dispatcher clock (seconds since startsAt), not the pilot's approach age,
// drives every moving part. A leg includes its climb-out, even after banking.
function flock(s, h, rows, phase, clock) {
  const sweep = phase + clock * .83;
  const x = 5.6 * Math.sin(sweep), heading = .56 * Math.cos(sweep);
  const birds = [];
  for (let i = -rows; i <= rows; i++) {
    const rank = Math.abs(i), flap = clock * 9 + phase + i * 1.77;
    birds.push({ x: x + i * 2.65, s: s + rank * 1.56,
      h: h + rank * .52 + .12 * Math.sin(flap) + .09 * Math.cos(sweep + i),
      flap, heading });
  }
  return { s, end: s + rows * 1.56, birds };
}

export function corridor(leg, clock) {
  const side = leg % 2 ? -1 : 1, level = Math.min(leg, 6), t = clock + leg * 3.71;
  const flocks = [flock(-6, leg < 3 ? 8.85 : 8.15, leg ? 5 : 4, leg * 2.4, clock)];
  // Leave headroom for a flare after the first signal bridges.
  if (leg) flocks.push(flock(19, leg < 3 ? 4.8 : 4.15, 3 + Math.floor(level / 3), 3 + leg, clock));
  if (leg >= 3) flocks.push(flock(-15, 10.6, 3, 5 - leg, clock));
  const rings = [
    { s: -19, x: side * (1.2 + level * .38), h: 9.15, radius: 5.1 },
    { s: 66, x: side * (5.4 + level * .36), h: 12.6, radius: 5.3, climb: true },
    { s: 90, x: side * (10.6 - level * .66), h: 21.8, radius: 5.3, climb: true },
  ];
  // The mobile signal bridge rides on outriggers. An entire 12 m car is
  // double-stacked; the final usable car moves aft on harder legs.
  const gantry = leg ? { s: 9, bottom: 6.55 - level * .24, depth: 1.65, span: 9 } : null;
  const cargo = leg ? { s: leg < 3 ? 84 : leg < 5 ? 72 : 60, length: 12, height: 4.4 } : null;
  const columns = leg >= 3 ? [-12, 33, 6] : leg ? [-12, 33] : [];
  const devils = columns.map((s, i) => {
    const a = t * (.83 + i * .11) + i * 3.1;
    // Keep the rollout column beside the strip on the introductory legs.
    const x = i === 1 && leg < 3 ? side * 9 + 3.5 * Math.sin(a) : 13 * Math.sin(a);
    return { s, x, push: (1.2 + level * .27) * Math.cos(a) };
  });
  const breeze = (.23 + level * .11) * (Math.sin(t * 1.74) + .48 * Math.sin(t * 3));
  return { leg, clock, rings, flocks, gantry, cargo, devils, breeze: leg ? breeze : 0 };
}

export function windAt(course, x, s) {
  let wind = course.breeze;
  for (const d of course.devils) {
    const falloff = ((x - d.x) / 8) ** 2 + ((s - d.s) / 10) ** 2;
    wind += d.push * Math.max(0, 1 - falloff);
  }
  return wind;
}

// Only the narrow prop/canopy core can kill the engine outright. Test the
// banked wings separately: a bird passing above a low wing is not a hit.
export function birdContact(f, bird) {
  const dx = bird.x - f.x, ds = bird.s - f.s, dy = bird.h - f.h;
  const nose = Math.abs(dx) < .9 && ds >= -.6 && ds <= 2.7;
  if (nose && Math.abs(dy - 1.48) < 1.21) {
    return Math.abs(dx) < .54 && Math.abs(dy - 1.62) < .93 ? 'core' : 'strike';
  }
  const wing = Math.abs(dy - 1.16 - f.bank * dx);
  if (Math.abs(ds) < .95 && Math.abs(dx) < 4.95 && wing < .56) return 'strike';
  if (Math.abs(ds) < 1 && Math.abs(dx) < 6.3 && (wing < 2.72 || nose && Math.abs(dy - 1.5) < 2.5)) return 'near';
}

const span = 4.72;
export const GANTRY_REACH = 1.55;
export function underBridge(f, gantry, h = f.h) {
  const top = h + Math.max(2.62, 1.16 + span * Math.abs(f.bank));
  return top < gantry.bottom && Math.abs(f.x) + span < gantry.span - .25;
}
// Only the part of the banked wing over the obstacle can hit it. Include
// the mains when either tyre overlaps; don't test an outboard low wingtip.
function lowest(f, halfWidth) {
  const x = Math.abs(f.x);
  if (x >= halfWidth + span) return Infinity;
  const reach = Math.min(span, halfWidth + Math.sign(f.bank) * f.x);
  const wing = 1.16 - Math.abs(f.bank) * reach;
  return f.h + (x < halfWidth + 1 ? Math.min(0, wing) : wing);
}
export function obstruction(f, { gantry, cargo }) {
  if (gantry && Math.abs(f.s - gantry.s) < GANTRY_REACH && !underBridge(f, gantry) &&
      lowest(f, gantry.span + .25) <= gantry.bottom + gantry.depth) return 'Gantry strike';
  if (cargo && f.s > cargo.s - 1.2 && f.s < cargo.s + cargo.length + 1.2 &&
      lowest(f, 1.7) < cargo.height) return 'High car strike';
}
