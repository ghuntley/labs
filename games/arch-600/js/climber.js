import { V, frame } from './shapes.js';
import { height, zAt, slope, clamp, ease, isRoped, joints, ROPE_BARS, ROPE_DROP } from './race.js';
import { ropeAnchor } from './bridge.js';

const skin = 0xd98457, ink = 0x141d2d, blue = 0x1455de, seam = 0x33465e, snow = 0xf5f2e9;
const orange = 0xff9411, lime = 0xffcf24, rubber = 0x101522, teal = 0x20d5bd;
const jerseys = [snow, 0xff4a20, 0x168dfa, 0x33d49f, 0xffc61e, 0xb559fb, 0xcdf226, 0xff3864];
export const pivot = (p, x = 0) => V(x, height(p), zAt(p));
const matrixAt = (base, ...args) => base.clone().multiply(frame(...args));

// Same trolley and braided line for the POV chest clip and each athlete's belt.
export function lanyard(batch, p, clip) {
  const bar = Math.min(ROPE_BARS, p.p), top = ropeAnchor(bar, p.x);
  const slack = 1 - ease(p.drop / ROPE_DROP);
  const bend = top.clone().lerp(clip, .48).add(V(-.06 * slack, -.05 * slack, 0));
  batch.add('box', ink, top, .072, .07, .14, [slope(bar), 0, 0]);
  batch.add('box', teal, top, .078, .076, .068, [slope(bar), 0, 0]);
  batch.link(lime, top, bend, .018);
  batch.link(lime, bend, clip, .018);
  batch.add('ball', lime, bend, .019, .019, .019);
  batch.link(ink, top, top.clone().lerp(bend, .18), .026);
  batch.link(teal, bend.clone().lerp(clip, .88), clip, .03);
}

// A small climbing rig in a torso-local frame. Both targets stay in world
// space: arms plant on their own steel rungs even as the hips swing past.
export function athlete(batch, p, t, title = false) {
  const x = p.x || 0, id = p.seatId || 0, shirt = jerseys[id ? (id - 1) % 7 + 1 : 0];
  const suit = id ? 0x212d44 : blue, helmet = id ? shirt : 0xff7715;
  const swing = p.a, rig = joints(p), origin = pivot(p.p, x).add(V(0, -p.drop, -p.drift));
  const arc = frame(origin, slope(p.p));
  const hang = title ? origin.clone().add(V(0, -.766 + .119 * swing * swing + .028 * Math.sin(t * 3.7), -.39 * swing)) :
    V(p.sway, rig.y, -rig.x).applyMatrix4(arc);
  const roped = isRoped(p.bar), spin = Math.sqrt(p.drop) * (roped ? .1 : .72);
  const twist = .17 * (p.armR - p.armL) + .12 * (p.legL - p.legR);
  const base = frame(hang, title ? -.16 + .28 * swing : p.pitch - spin,
    title ? 2.12 : .12 + twist + spin * .42,
    .11 * swing + (title ? -.13 : .45 * p.sway + .14 * (p.right - p.left)) + .48 * Math.sin(spin));
  const ball = (c, pos, a, b, d, rot, world = base) => batch.add('ball', c, pos, a, b, d, rot, world);
  const box = (c, pos, a, b, d, rot, world = base) => batch.add('box', c, pos, a, b, d, rot, world);
  const link = (c, a, b, w, type = 'rod', world = base) => batch.link(c, a, b, w, type, world);
  const torso = matrixAt(base, V(0, -.28, 0));
  torso.scale(V(1.43, 1, .95));
  link(shirt, V(0, .254, 0), V(0, -.27, 0), .171, 'taper', torso);
  ball(shirt, V(0, -.089, 0), .27, .134, .169);
  ball(shirt, V(0, -.45, 0), .197, .144, .133);
  link(skin, V(0, .13, 0), V(0, -.06, 0), .093);
  ball(ink, V(0, .011, 0), .133, .042, .127);
  ball(ink, V(0, -.579, .018), .216, .17, .159);
  if (roped) {
    batch.add('rod', orange, V(0, -.51, .018), .224, .064, .168, null, base);
    const clip = V(-.222, -.51, .018).applyMatrix4(base);
    batch.add('ball', ink, clip, .048, .061, .045);
    lanyard(batch, p, clip);
  }
  for (const side of [-1, 1]) {
    for (let i = -1; i <= 1; i++) {
      box(i ? suit : orange, V(i * .061, -.18, .161 * side), .04, .1, .012, [0, 0, -.31]);
    }
  }
  const head = matrixAt(base, V(0, .174, -.025), title ? .19 : .22 - .34 * p.pitch,
    title ? -.51 : .18 * (p.left - p.right) - .58 * twist, -.06 - .45 * p.sway);
  ball(0x5c3024, V(0, .015, .032), .139, .165, .132, null, head);
  ball(skin, V(0, -.006, -.015), .136, .166, .142, null, head);
  ball(0x9c4e31, V(0, -.075, -.065), .106, .093, .095, null, head);
  ball(skin, V(0, -.069, -.092), .092, .077, .074, null, head);
  ball(skin, V(0, -.032, -.153), .028, .032, .036, null, head);
  box(0x69312b, V(0, -.097, -.162), .054, .01, .012, null, head);
  for (const s of [-1, 1]) {
    ball(skin, V(.134 * s, -.021, .006), .026, .045, .022, null, head);
    link(ink, V(.148 * s, .072, .046), V(.062 * s, -.153, -.093), .011, 'rod', head);
    ball(rubber, V(s * .062, .024, -.132), .085, .061, .046, [0, -.35 * s, 0], head);
    ball(0x17304d, V(s * .061, .024, -.145), .076, .051, .048, [0, -.35 * s, 0], head);
    box(0x54ced7, V(s * .067, .04, -.186), .072, .011, .008, [0, -.35 * s, .07], head);
    link(ink, V(.117 * s, .04, -.105), V(.142 * s, .041, .043), .018, 'rod', head);
  }
  ball(ink, V(0, .094, 0), .168, .097, .179, null, head);
  ball(helmet, V(0, .13, -.004), .177, .132, .19, null, head);
  ball(helmet, V(0, .098, -.118), .175, .032, .112, null, head);
  ball(lime, V(0, .138, -.017), .048, .128, .187, null, head);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    ball(ink, V(.153 * s, .169, (i - 1) * .056), .018, .039, .014, [.31, 0, -.45 * s], head);
  }
  if (!id) {
    box(ink, V(0, .267, -.035), .076, .038, .076, null, head);
    box(rubber, V(0, .302, -.05), .095, .069, .054, null, head);
    ball(0x468aa5, V(.018, .306, -.08), .02, .02, .008, null, head);
  }
  for (const s of [-1, 1]) {
    const direction = title ? -s : s;
    const free = title ? 0 : direction > 0 ? p.right : p.left;
    const wrist = rig.hands[+(direction > 0)], arm = direction > 0 ? p.armR : p.armL;
    const hand = title ? pivot(direction > 0 ? p.r : p.l, x + direction * .393) :
      V(direction * (.334 + .09 * free) + free * p.sway, wrist.y, -wrist.x).applyMatrix4(arc);
    const shoulder = V(.222 * s, -.064, 0).applyMatrix4(base);
    if (p.drop) {
      const loose = V(.68 * s, .42 * Math.cos(arm * 2), -.41 * Math.sin(arm * 2)).applyMatrix4(base);
      hand.lerp(loose, ease(p.drop / .45));
    }
    const elbow = shoulder.clone().lerp(hand, .486);
    const flex = clamp(.88 - shoulder.distanceTo(hand), 0, .44);
    elbow.x += direction * (.045 + flex * .65);
    elbow.z += (title ? -1 : 1) * (.062 + flex * .42);
    elbow.y -= free * .14 * Math.cos(arm);
    const sleeve = s > 0 ? suit : skin;
    const cuff = shoulder.clone().lerp(elbow, .5);
    batch.link(sleeve, shoulder, elbow, .083, 'taper');
    batch.link(shirt, shoulder, cuff, .109, 'taper');
    batch.add('ball', shirt, shoulder, .112, .1, .111);
    batch.add('ball', sleeve, elbow, .065, .067, .064);
    batch.link(sleeve, elbow, hand, .067, 'taper');
    batch.link(ink, elbow.clone().lerp(hand, .72), hand, .061);
    batch.add('ball', ink, hand, .071, .069, .074);
    batch.link(teal, V(hand.x - .048, hand.y + .042, hand.z), V(hand.x + .048, hand.y + .042, hand.z), .027);
    const kick = Math.sin(t * 3.5 + id) * .086 + .22 * swing;
    const hip = V(.123 * s, -.606, 0);
    const hipAngle = (s < 0 ? p.legL : p.legR) + .32;
    const shin = hipAngle - .86 - .54 * Math.sin(hipAngle * 2);
    const knee = title ? V(s * (.188 + (s < 0 ? .08 : 0)), -.99 + s * kick * .41, -.14 - s * kick - (s > 0 ? .16 : 0)) :
      hip.clone().add(V(s * (.072 + .066 * Math.abs(Math.sin(hipAngle))), -.434 * Math.cos(hipAngle), -.434 * Math.sin(hipAngle)));
    const ankle = title ? V(knee.x + .044 * s, knee.y - .29 - s * kick * .4, knee.z + .45 - s * kick) :
      knee.clone().add(V(.047 * s, -.438 * Math.cos(shin), -.438 * Math.sin(shin)));
    if (title && s < 0) { ankle.y -= .17; ankle.z -= .28; }
    link(skin, hip, knee, .106, 'taper');
    link(ink, hip, hip.clone().lerp(knee, .74), .139, 'taper');
    link(suit, hip.clone().lerp(knee, .63), hip.clone().lerp(knee, .7), .12);
    ball(skin, knee, .08, .083, .082);
    link(skin, knee, ankle, .079, 'taper');
    link(snow, knee.clone().lerp(ankle, .6), ankle, .067);
    const shoe = matrixAt(base, ankle, title ? -.53 : .68 * shin, -.17 * s);
    ball(ink, V(0, -.034, -.044), .091, .082, .15, null, shoe);
    ball(snow, V(0, -.092, -.05), .097, .043, .162, null, shoe);
    ball(0x223044, V(0, -.116, -.046), .091, .028, .156, null, shoe);
    box(orange, V(0, .007, -.115), .14, .022, .024, null, shoe);
  }
  return hang;
}

function glove(batch, wrist, side, open, wear) {
  const add = (type, color, pos, x, y, z, rot, base = wrist) => batch.add(type, color, pos, x, y, z, rot, base);
  const leather = 0x19222c, panel = 0x394551;
  add('ball', skin, V(0, -.054, .035), .077, .076, .042);
  add('ball', leather, V(0, -.05, .043), .083, .079, .043);
  add('ball', panel, V(0, -.047, .054), .073, .066, .036);
  add('box', leather, V(0, -.063, .084), .102, .037, .012, [-.12, 0, 0]);
  for (let i = -1; i <= 1; i++) add('box', i === 1 ? teal : snow, V(i * .016, -.064, .091), .01, .018, .005, [-.12, 0, -.4]);
  for (let i = 0; i < 4; i++) {
    const f = (i - 1.5) * .0365 * side, curl = 1 - open, r = .019 - .001 * +(i === 3);
    const knuckle = matrixAt(wrist, V(f, -.005, .049), -.35 * open, 0, -.16 * f * 10 * open);
    const digit = matrixAt(knuckle, V(0, .045 - (i === 3 ? .009 : 0), -.012), -1.43 * curl);
    const tip = matrixAt(digit, V(0, .071, 0), -1.41 * curl);
    add('ball', leather, V(0, .001, 0), .022, .031, .025, null, knuckle);
    add('ball', skin, V(0, .034, -.009), r, .031, r, [.1, 0, 0], knuckle);
    add('ball', skin, V(0, .032, 0), r, .051, r, null, digit);
    add('rod', 0xc37852, V(0, .043, 0), r, .003, r, null, digit);
    add('rod', wear < 24 ? 0x628e88 : teal, V(0, .056, 0), r * 1.07, .026, r * 1.07, null, digit);
    add('ball', teal, V(0, .024, 0), r, .045, r, null, tip);
    add('ball', skin, V(0, .057, 0), r * .88, .02, r * .91, null, tip);
    add('ball', 0xffbf9f, V(0, .058, .013), .012, .013, .004, null, tip);
  }
  const thumb = matrixAt(wrist, V(-side * .071, -.058, .029), -.68 - 1.05 * (1 - open), 0, side * (.16 + open * .49));
  add('ball', skin, V(0, .025, 0), .029, .059, .028, null, thumb);
  add('rod', 0xffd7b4, V(0, .044, 0), .028, .027, .028, null, thumb);
  add('ball', skin, V(0, .081, 0), .023, .04, .023, null, thumb);
}

// Open palms sweep past the eye as the view tips into the dive.
export function fallingHands(batch, eye, r, portrait) {
  const t = r.fall.age, spread = portrait ? .32 : .54;
  for (const s of [-1, 1]) {
    const wrist = matrixAt(eye, V(s * (spread + .05 * Math.sin(9 * t)), -.22 + .12 * Math.sin(t * 8 + s), -.57),
      -.53, s * .3, -s * .45);
    glove(batch, wrist, s, 1, r.tape[+(s > 0)]);
    const hand = V(0, -.11, .05).applyMatrix4(wrist);
    const arm = V(s * (spread + .13), -.75, -.14).applyMatrix4(eye);
    batch.link(s > 0 ? blue : skin, arm, hand, .106, 'taper');
    batch.link(ink, hand, hand.clone().lerp(arm, .2), .083);
  }
}

export function hands(batch, p, r, t, portrait, intro = 0, reduced = false) {
  const offset = V(0, -p.drop, -p.drift);
  const arch = frame(pivot(p.p).add(offset), slope(p.p));
  const centers = [], rig = joints(p);
  for (const s of [-1, 1]) {
    const h = +(s > 0), b = p.p, tip = rig.hands[h];
    const open = Math.max(intro, h ? p.right : p.left), shake = reduced ? 0 : r.chalk ? open : intro;
    // Compress the trailing arm into the helmet camera's near field.
    const hand = matrixAt(arch, V(s * (portrait ? .229 : .325), Math.max(-.64, tip.y), -Math.max(-.07, tip.x)));
    const x = -s * (shake * (portrait ? .085 : .066) + open * .021) + Math.sin(t * 46) * shake * .019;
    const wrist = matrixAt(hand, V(x, -open * .055 - shake * .08, open * .04 + .06 * shake),
      open * .19 + shake * .45, s * (.1 + open * .29 + shake * 2.45), s * (.06 + open * .235 + shake * .19));
    glove(batch, wrist, s, open, r.tape[h]);
    const a = V(0, -.103, .052).applyMatrix4(wrist);
    const elbow = V(s * (portrait ? .328 : .55), -.58 - p.length * .13 + tip.y * .32, .415 - tip.x * .32).applyMatrix4(arch);
    // Continue behind the eye even at the widest lunge.
    const upper = V(s * .44, -.846, 1.06).applyMatrix4(arch);
    const arm = h ? blue : skin;
    batch.link(arm, upper, elbow, .105);
    batch.add('ball', arm, elbow, .105, .105, .105);
    batch.link(arm, elbow, a, .103, 'taper');
    const at = f => a.clone().lerp(elbow, f);
    batch.link(snow, at(.02), at(.23), .083);
    batch.link(ink, at(-.034), at(.176), .086);
    batch.link(seam, at(.139), at(.155), .087);
    if (!h) {
      batch.link(rubber, at(.221), at(.32), .089);
      const watch = matrixAt(frame(at(.274), slope(b)), V(.033, .038, .054), -.59, .38, .13);
      for (const [radius, z, color] of [[.067, 0, 0x121821], [.059, .009, 0x848e93], [.055, .015, 0x0a1524]]) {
        batch.add('disk', color, V(0, 0, z), radius, .018, radius, [1.571, 0, 0], watch);
      }
      for (let i = 0; i < 12; i++) {
        const angle = i * Math.PI / 6;
        batch.add('box', i < 9 ? snow : teal, V(.045 * Math.sin(angle), .045 * Math.cos(angle), .025), .004, .009, .002, [0, 0, -angle], watch);
      }
      for (const a of [t * .5, 1.2]) batch.link(a === 1.2 ? snow : orange, V(0, 0, .028), V(.036 * Math.cos(a), .036 * Math.sin(a), .028), .003, 'rod', watch);
    } else {
      for (const f of [.268, .34]) batch.link(f === .268 ? 0x278cf9 : 0x0933a6, at(f), at(f + .043), .091);
    }
    centers.push(V(0, .035, .076).applyMatrix4(wrist));
  }
  if (r.chalk && !reduced) {
    const u = r.chalk.t, center = centers[r.chalk.hand];
    for (let i = 1; i <= 35; i++) {
      const a = i * 7.13, size = (.003 + (i % 7) * .0016) * Math.sin(Math.PI * u);
      const pos = center.clone().add(V(Math.cos(a) * u * .33, Math.sin(a) * u * .29, (i % 4) * u * .049));
      batch.add('ball', snow, pos, size, size, size);
    }
  }
}
