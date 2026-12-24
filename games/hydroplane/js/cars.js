import * as T from '../vendor/three.module.min.js';
import { cars } from './garage.js';
import { bake, beam, box, cyl, group, mesh, panel, patch, surface } from './mesh.js';

// length, half beam, belt line, roof, tyre radius, A/B/C pillar stations,
// wing planes, wing span. Stations are fractions of the half length.
const shapes = [
  [4.52, 1.01, .96, 1.39, .38, -.47, .22, .66, 6, 2.86],
  [4.77, 1.09, .89, 1.23, .38, -.63, .14, .62, 1, 2.35],
  [4.65, 1.04, 1.27, 1.88, .54, -.54, .63, .88, 0, 0],
  [5.02, .99, 1.05, 1.54, .38, -.49, .32, .75, 0, 0],
  [4.91, 1.05, 1.16, 1.71, .44, -.57, .44, .88, 1, 1.68],
  [4.72, 1.1, .82, 1.16, .37, -.62, .15, .52, 1, 1.99],
  [4.68, 1.04, 1.01, 1.45, .39, -.5, .28, .72, 1, 2.44],
  [4.98, 1, 1, 1.5, .4, -.62, .21, .85, 0, 0],
  [4.73, 1.08, .86, 1.2, .39, -.67, .08, .58, 2, 2.23],
  [4.51, .98, .98, 1.35, .37, -.43, .24, .78, 1, 1.81],
  [4.18, .97, 1.09, 1.6, .38, -.58, .59, .89, 1, 2.88],
];
const black = 0x0a111e, rubber = 0x10121a, steel = 0x748399, white = 0xe9fbff;
const led = new T.MeshBasicMaterial({ color: 0xff1732, side: T.DoubleSide });
const core = new T.MeshBasicMaterial({ color: 0xffc5aa, side: T.DoubleSide });
const lamp = new T.MeshBasicMaterial({ color: 0xe2fcff, side: T.DoubleSide });
const plate = new T.MeshBasicMaterial({ map: surface(256, 72, (c, w, h) => {
  c.fillStyle = '#071427'; c.fillRect(0, 0, w, h);
  c.lineWidth = 4; c.strokeStyle = '#afc3cb'; c.strokeRect(2, 2, w - 4, h - 4);
  c.font = 'italic 900 58px sans-serif'; c.fillStyle = '#ffffff'; c.textAlign = 'center';
  c.fillText('HYDRO', w / 2, 58);
}) });

// Analytic clear-coat reflection of the bright horizon, sky and dark water.
// No cube render per frame, even for the chrome lips and smoked glazing.
function lacquer(color, glass = false) {
  const mat = new T.MeshPhongMaterial({ color, shininess: 75, specular: 0xbac7d2, side: T.DoubleSide });
  mat.customProgramCacheKey = () => `coat${glass}`;
  mat.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 ray = normalize(-vViewPosition);
      vec3 sky = inverseTransformDirection(reflect(ray, normal),viewMatrix);
      float glancing = pow(1.0-abs(dot(normal,ray)),3.0);
      float h = sky.y + .055*sin(sky.x*21.) + .018*sin(sky.z*49.);
      float line = smoothstep(-.04,.01,h)*(1.-smoothstep(.02,.24,h));
      vec3 env = mix(vec3(.015,.028,.055),vec3(.28,.58,.98),smoothstep(-.08,.25,h));
      env += vec3(.85,.95,1.) * line + .14 * smoothstep(.5,.98,h);
      float shine = pow(max(0.,dot(sky,normalize(vec3(-.7,.42,.6)))),80.);
      outgoingLight = outgoingLight * (0.75 + 0.25*smoothstep(-.5,0.,h))
        + env * (${glass ? '.23' : '.055'} + .45 * glancing) + 1.45 * shine;
      #include <opaque_fragment>`);
  };
  return mat;
}
const glass = lacquer(0x06112a, true), carbon = lacquer(0x101724), metal = lacquer(steel);

// Loft rounded cross-sections. Close the ends with hard normals, not the
// averaged side normals, so the highlights follow the fender creases.
function loft(parent, mat, rings) {
  const m = rings[0].length, faces = [];
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < m; j++) {
    const a = i * m + j, b = i * m + (j + 1) % m;
    faces.push(a, a + m, b, b, a + m, b + m);
  }
  patch(parent, mat, rings.flat(), faces);
  patch(parent, mat, rings[0]);
  patch(parent, mat, [...rings[rings.length - 1]].reverse());
}
function wheels(root, radius, width, axle, mud, accent, spokes) {
  const list = [];
  for (const side of [-1, 1]) for (const z of [-axle, axle]) {
    const g = group(root, side * (width - .103), radius, z), r = radius;
    const rim = r * (mud ? .61 : .79), lip = side * .178;
    cyl(g, rubber, 0, 0, 0, r, .33, 'x', 36);
    cyl(g, black, lip, 0, 0, rim, .016, 'x', 36);
    cyl(g, 0x394354, lip + side * .01, 0, 0, rim * .77, .01, 'x', 32);
    const ring = (x, color, rad, depth) => {
      mesh(g, new T.TorusGeometry(rad, depth, 6, 36), color, x, 0, 0).rotation.y = Math.PI / 2;
    };
    ring(lip, rubber, (r + rim) / 2, (r - rim) * .42);
    ring(lip + side * .02, metal, rim * .97, .012);
    ring(lip + side * .025, black, rim * .84, .019);
    box(g, accent, lip + side * .019, 0, rim * .55, .018, .21, .067);
    for (let i = 0; i < spokes; i++) {
      const t = i * Math.PI * 2 / spokes, y = Math.cos(t) * rim * .5, z1 = Math.sin(t) * rim * .5;
      box(g, black, lip + side * .032, y, z1, .03, rim, .062).rotation.x = t + .15;
      box(g, metal, lip + side * .048, y, z1, .008, rim * .87, .016).rotation.x = t + .18;
    }
    cyl(g, black, lip + side * .045, 0, 0, .074, .03, 'x');
    cyl(g, accent, lip + side * .064, 0, 0, .04, .01, 'x');
    if (mud) for (let j = 0; j < 26; j++) {
      const a = j * Math.PI / 13;
      box(g, rubber, 0, Math.cos(a) * r, Math.sin(a) * r, .43, .078, .091).rotation.x = a;
    }
    list.push(bake(g));
  }
  return list;
}
function spoiler(wing, count, span, id, trim) {
  const tall = id === 10 || id === 6;
  const rise = count === 6 ? .23 : tall ? .61 : id === 4 ? .055 : .29;
  for (const s of [-1, 1]) {
    const x = s * (tall ? .64 : .51);
    beam(wing, carbon, [x, 0, -.15], [x, rise + (count - 1) * .175, (count - 1) * .045], .052, .094);
    beam(wing, metal, [x, 0, .08], [x, rise, 0], .036, .046);
  }
  for (let i = 0; i < count; i++) {
    const w = span - (count - 1 - i) * .143, y = rise + i * .175, z = i * .045;
    const length = tall ? .47 : .275;
    box(wing, carbon, 0, y, z, w, .045, length).rotation.x = -.115;
    box(wing, steel, 0, y + .032, z + length / 2, w, .012, .017);
    for (const s of [-1, 1]) {
      const x = s * w / 2;
      box(wing, black, x, y, z, .041, tall ? .28 : .145, length * 1.26).rotation.x = -.16;
      box(wing, trim, x + s * .022, y, z, .006, .024, length * .91).rotation.x = -.16;
    }
  }
}
function lights(chassis, id, width, h, l, trim, paint) {
  const y = h - .205;
  const rounds = [5, 6, 9].includes(id);
  // Recess the light bar in a surround, and wrap the bumper round the
  // quarter panels. Taller tailgates get a high central stop light instead.
  if (![2, 4, 10].includes(id)) {
    box(chassis, paint, 0, h - .014, l - .06, 1.59 * width, .043, .163);
    box(chassis, id === 1 ? trim : carbon, 0, h - .038, l + .013, 1.53 * width, .014, .024);
  }
  if ([1, 5, 8].includes(id)) {
    box(chassis, carbon, 0, y, l + .004, width * 1.72, .28, .021);
    for (let i = -4; i <= 4; i++) box(chassis, black, i * .088, .27, l + .07, .036, .24, .16);
  }
  box(chassis, black, 0, .26, l - .08, 1.67 * width, .225, .18);
  box(chassis, carbon, 0, .15, l - .02, 1.83 * width, .065, .23);
  for (let j = -3; j <= 3; j++) box(chassis, black, j * .135, .213, l + .039, .027, .165, .135);
  const strip = [1, 3, 4, 7, 8].includes(id);
  if (strip) {
    box(chassis, black, 0, y, l + .007, width * 1.61, .098, .034);
    box(chassis, led, 0, y + .01, l + .028, width * 1.57, .032, .01);
  }
  for (const s of [-1, 1]) {
    const x = s * width;
    if (id === 10 || id === 2) {
      box(chassis, black, x * .686, y, l + .023, .365, .226, .073);
      for (let j = -1; j <= 1; j++) box(chassis, led, x * .686, y + j * .066, l + .064, .322, .042, .012);
    } else if (rounds) {
      for (const j of id === 5 ? [.63] : [.54, .758]) {
        const r = (j < .6 ? .079 : .104) * (id === 5 ? 1.34 : 1);
        cyl(chassis, black, x * j, y, l, r + .018, .054, 'z', 24);
        mesh(chassis, new T.TorusGeometry(r * .76, .021, 6, 24), led, x * j, y, l + .03);
      }
    } else {
      const rear = group(chassis, x * .63, y, l + .017);
      rear.rotation.z = s * (id === 10 ? .015 : .13);
      box(rear, 0x45001c, 0, 0, 0, .465, .147, .052);
      for (const v of [-1, 1]) {
        box(rear, led, 0, v * .033, .03, .443, .039, .02);
        box(rear, core, 0, v * .033 + .004, .042, .38, .012, .008);
      }
      box(rear, led, s * .205, .026, .031, .038, .117, .019);
      box(rear, led, s * .222, .04, -.08, .037, .067, .2);
    }
    if (id === 2) {
      box(chassis, 0x253042, x * .682, .38, l - .076, .391, .22, .238);
      box(chassis, metal, x * .682, .33, l + .05, .324, .068, .044);
    }
    if (![2, 7].includes(id)) for (const dx of [0, .141]) {
      cyl(chassis, metal, s * (.553 + dx), .273, l + .06, .072, .112, 'z', 20);
      cyl(chassis, black, s * (.553 + dx), .273, l + .119, .056, .01, 'z', 20);
    }
    box(chassis, carbon, x * .65, y - .221, l + .003, .32, .092, .027);
    beam(chassis, paint, [x * .36, y - .29, l + .016], [x * .81, y - .29, l + .016], .041, .049);
    beam(chassis, paint, [x * .81, y - .29, l + .016], [x * .931, y - .29, l - .15], .043, .052);
    box(chassis, trim, x * .65, y - .2, l + .019, .29, .014, .012);
    box(chassis, black, x * .6, h * .62, -l, .455, .111, .046).rotation.z = s * .125;
    box(chassis, lamp, x * .6, h * .63, -l - .03, .414, .04, .018).rotation.z = s * .125;
  }
  box(chassis, black, 0, .36, -l, 1.48, .24, .068);
  box(chassis, carbon, 0, .165, -l, 1.88 * width, .052, .24);
  box(chassis, black, 0, y - .16, l + .018, .55, .19, .045);
  panel(chassis, plate, 0, y - .16, l + .042, .485, .136);
  for (const s of [-1, 1]) box(chassis, metal, s * .04, y + .025, l + .041, .085, .029, .018).rotation.z = s * .4;
}

export function makeCar(parent, id) {
  const [length, w, h, roof, radius, a, b, c, count, span] = shapes[id];
  const l = length / 2, axle = l * .618, front = a * l, back = c * l, top = b * l;
  const paint = lacquer(cars[id].color), trim = id === 1 ? 0xffbc52 : id === 6 ? 0x00ffe1 : cars[id].color;
  const root = group(parent), body = group(root), hood = group(root, 0, h, (front - l) / 2);
  const mud = id === 2, hatch = [2, 4, 10].includes(id), exotic = [1, 5, 8].includes(id);
  const sill = mud ? .38 : .19, leading = front + (hatch ? .64 : .86);
  const stations = [-1, -.97, -.88, -.75, -.63, -.48, -.33, -.1, .24, .43, .6, .75, .89, .965, 1];
  loft(body, paint, stations.map(t => {
    const z = t * l, fender = Math.exp(-(((Math.abs(t) - .62) * 6) ** 2));
    const x = w * (1 - .105 * Math.abs(t) ** 10 - (exotic ? .09 : .045) * (1 - fender));
    const y = h * (1 - (t < 0 ? .2 : .024) * t ** 4) + .038 * fender;
    const edge = [[x * .88, sill], [x * .96, sill + .087], [x, y * .62], [x * .997, y - .135],
      [x * .96, y - .055], [x * .88, y - .014], [x * .7, y]];
    return [...edge.map(([u, v]) => [-u, v, z]), ...edge.reverse().map(([u, v]) => [u, v, z])];
  }));
  // The detachable hood sits proud of the sloping nose.
  const hoodLength = l + front - .09;
  box(hood, paint, 0, -.056, 0, w * 1.33, .056, hoodLength).rotation.x = -.225;
  box(hood, black, 0, .022, hoodLength * .36, .9, .046, .091).rotation.x = -.19;
  if (exotic) for (const s of [-1, 1]) {
    beam(body, paint, [s * .57, roof - .07, top], [s * .73, h, l * .86], .17);
    for (let i = 0; i < 6; i++) box(body, black, 0, h + .05, back + i * .11, 1, .047, .064);
  }
  loft(body, glass, [[front, .86, h - .018], [leading, .706, roof - .045],
    [top, .72, roof - .033], [back, .86, h]].map(([z, x, y]) => [
    [-.86 * w, h - .065, z], [-x * w, y - .026, z], [0, y + .01, z],
    [x * w, y - .026, z], [.86 * w, h - .065, z],
  ]));
  // A dark cabin and seats remain exposed once the glass breaks.
  box(body, black, 0, h + .016, (back + front) / 2, 1.56 * w, .044, back - front - .23);
  for (const s of [-1, 1]) {
    box(body, black, s * .39, h + .109, .039, .376, .31, .13);
    box(body, carbon, s * .39, h + .253, .07, .238, .144, .128);
  }
  if (hatch) box(body, led, 0, roof - .055, top + .087, .742, .045, .078);
  const roofMat = [3, 7, 8].includes(id) ? glass : paint;
  box(body, roofMat, 0, roof - .036, (leading + top) / 2, w * 1.405, .062, top - leading + .06);
  const doors = [];
  for (const s of [-1, 1]) {
    const x = s * w;
    beam(body, paint, [x * .858, h - .04, front], [x * .69, roof - .03, leading], .079, .069);
    beam(body, paint, [x * .69, roof - .032, leading], [x * .7, roof - .032, top], .075, .078);
    beam(body, paint, [x * .693, roof - .063, top], [x * .836, h - .02, back], .134, .158);
    beam(body, black, [x * .86, h, front], [x * .86, h, back], .038, .027);
    const four = hatch || id === 3 || id === 7;
    const seam = four ? .16 : top - .04;
    beam(body, black, [x * .86, h, seam], [x * .71, roof - .041, seam - .05], .056, .074);
    const door = group(root, x * .964, (h + sill) / 2, (seam + front + .21) / 2);
    const len = seam - front - .21, dh = h - sill - .182;
    box(body, black, x * .985, (h + sill) / 2 + .016, door.position.z, .008, dh, len);
    box(door, paint, 0, .016, 0, .055, dh, len);
    box(door, black, s * .03, .016, len * .49, .01, dh, .015);
    box(door, carbon, s * .038, dh * .33, len * .32, .014, .037, .17);
    doors.push(bake(door));
    const skirt = (mat, coords, offset) => patch(body, mat, coords.map(([z, y]) => [s * (w + offset), y, z]));
    skirt(carbon, [[-.94, sill + .025], [.91, sill + .019], [.92, h * .65], [.6, h * .49], [-.75, sill + .09]], .004);
    skirt(id === 6 || id === 1 ? trim : 0x303d52, [[-.91, sill + .07], [.78, sill + .27], [.42, sill + .11]], .009);
    if (id === 0) {
      for (let i = 0; i < 3; i++) skirt(black, [[-.76 + i*.09, .42], [-.82 + i*.09, .69], [-.73 + i*.09, .67]], .015);
    }
    if (exotic) skirt(black, [[.35, .28], [.06, .46], [.83, h - .1], [.78, .44]], .018);
    if (id === 1) beam(body, trim, [x * .73, roof - .081, top], [x * .98, .39, back - .42], .055);
    if (id === 10) {
      skirt(white, [[-.77, .38], [-.5, .77], [-.21, .77], [-.48, .38]], .013);
      skirt(black, [[-.37, .38], [-.1, .77], [.14, .77], [-.13, .38]], .013);
    }
    if (id === 6) for (let j = 0; j < 5; j++) {
      const z = -.85 + j * .33;
      skirt(trim, [[z, .56], [z + .4, .89], [z + .19, .67], [z + .42, .72], [z, .34]], .018);
    }
    box(body, carbon, x * .973, sill, 0, .158, .091, l * .943);
    beam(body, black, [x * .84, h, front + .27], [x * 1.09, h + .072, front + .28], .045);
    box(body, carbon, x * 1.085, h + .087, front + .28, .234, .112, .136);
    box(body, metal, x * 1.085, h + .087, front + .351, .185, .066, .01);
    for (const z of [-axle, axle]) {
      cyl(body, black, x * .989, radius, z, radius + .047, .034, 'x', 36);
      const arc = new T.TorusGeometry(radius + .061, mud ? .067 : .027, 6, 30, Math.PI * 1.15);
      const arch = mesh(body, arc, mud ? black : paint, x, radius, z);
      arch.rotation.set(0, Math.PI / 2, -.236);
    }
    if (mud) box(body, black, x * .626, roof + .044, .56, .066, .079, 1.55);
    if (id === 5 || id === 8) box(body, id === 5 ? white : black, s * .137, roof, (leading + top) / 2, .225, .009, top - leading);
  }
  lights(body, id, w, h, l, trim, paint);
  const wing = group(root, 0, hatch && count ? roof - .046 : h, hatch && count ? top : l * .85);
  if (count) spoiler(wing, count, span, id, trim);
  else box(wing, carbon, 0, .023, .24, w * 1.66, .06, .145);
  const wheelsList = wheels(root, radius, w, axle, mud, id === 1 ? trim : 0xff382c, [5, 8, 6, 10, 7, 5, 6, 12, 9, 5, 8][id]);
  bake(hood); bake(wing); bake(body);
  const parts = [hood, doors[1], wheelsList[0], wing, doors[0], wheelsList[3], wheelsList[1], wheelsList[2]];
  return { root, body, parts, wheels: wheelsList, radius, length, paint };
}

// Compress the impact end, push a buckle out along the sill, and fold the
// bonnet line unevenly across the width. The wreck is rebuilt on retry.
export function crumple(model, energy, side) {
  const amount = Math.min(1.45, energy * .014);
  for (const m of model.body.children) {
    if (m.material === glass && energy > 30) m.visible = false;
    const p = m.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const crush = amount * Math.max(0, .23 - z / (model.length * .5)) ** 2 * (.75 + side * x * .2);
      p.setXYZ(i, x * (1 + .17 * crush) + .11 * Math.sin(z * 19) * crush,
        y + (.4 + Math.sin(x * 11 + z * 16) * .21) * crush, z + crush);
    }
    p.needsUpdate = true;
    m.geometry.computeVertexNormals();
  }
}
