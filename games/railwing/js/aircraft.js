import { T, TAU, group, mesh, bake, cyl, beam, box, oval, surface, grid, enamel, polygon, insignia } from './art.js';

const red = '#ea2330', gold = '#ffbf05', night = '#102343', silver = '#edf6ff';
const teams = [[red, gold], ['#0084b8', '#41ffd1'], ['#8229b0', '#ff649e'], ['#f04c12', '#ffef84']];
const templates = [];
function number(c, x, y, size, value) {
  c.save(); c.translate(x, y); c.transform(.96, 0, -.16, 1, 0, 0);
  c.fillStyle = 'white'; c.strokeStyle = night; c.lineWidth = size * .095;
  c.font = `900 ${size}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.strokeText(value, 0, 0); c.fillText(value, 0, 0); c.restore();
}
function livery(body, accent) {
  return enamel(0xffffff, { map: surface(1024, 256, c => {
    const g = c.createLinearGradient(0, 0, 0, 256);
    for (const [s, color] of [[0,'#b9c9d8'],[.24,'white'],[.44,'#d6e3f0'],[.73,'#9faebe'],[1,'#d8dce2']]) g.addColorStop(s, color);
    c.fillStyle = g; c.fillRect(0, 0, 1024, 256);
    c.fillStyle = night; c.fillRect(0, 0, 950, 37);
    polygon(c, night, 0, 186, 460, 202, 910, 145, 1024, 135, 1024, 256, 0, 256);
    polygon(c, body, 0, 6, 225, 44, 413, 93, 710, 120, 999, 45, 834, 146, 515, 165, 0, 108);
    polygon(c, accent, 0, 58, 403, 143, 627, 147, 434, 156, 0, 85);
    polygon(c, body, 0, 112, 380, 169, 745, 160, 420, 190, 0, 153);
    polygon(c, accent, 0, 0, 295, 0, 134, 51, 109, 180, 152, 256, 0, 256);
    for (const x of [69, 202, 520, 648, 828, 913]) {
      c.fillStyle = '#1c20322b'; c.fillRect(x, 0, 1, 256);
      for (let y = 0; y < 256; y += 7) c.fillRect(x + 2, y, 2, 2);
    }
    for (let i = 0; i < 5; i++) polygon(c, night, 216 + i * 14, 101, 225 + i * 14, 101, 220 + i * 14, 131, 211 + i * 14, 131);
    insignia(c, 590, 119, 42);
    c.fillStyle = night;
    for (let i=0;i<3;i++) c.fillRect(691+i*16, 78, 9, 23);
  }) });
}
function wingPaint(body, accent, num, tail) {
  return enamel(0xffffff, { map: surface(tail ? 512 : 1536, 256, (c, w) => {
    c.translate(w / 2, 0);
    c.fillStyle = silver; c.fillRect(-w / 2, 0, w, 256);
    for (const side of [-1, 1]) {
      c.save(); c.scale(side * w / 1536, 1);
      polygon(c, night, 0, 0, 768, 0, 768, 256, 660, 256, 518, 28, 0, 20);
      polygon(c, body, 0, 256, 488, 0, 738, 0, 618, 256);
      polygon(c, accent, 45, 256, 410, 99, 250, 256);
      polygon(c, '#ffffff', 585, 256, 673, 0, 705, 0, 617, 256);
      polygon(c, accent, 663, 256, 744, 0, 768, 0, 768, 36, 704, 256);
      polygon(c, body, 0, 54, 0, 93, 274, 35);
      c.fillStyle = '#17253f38';
      for (const x of [132, 322, 551, 696]) {
        c.fillRect(x, 0, 1, 256);
        for (let y = 6; y < 256; y += 13) c.fillRect(x - 3, y, 2, 2);
      }
      c.fillRect(0, 199, 768, 3); c.fillRect(0, 15, 768, 2);
      c.restore();
    }
    if (!tail) { number(c, 463, 119, 138, num); insignia(c, -480, 112, 78); }
  }) });
}
// A tapered, cambered wing. The hinged pieces share the same UVs as the
// fixed section, so the stripes and rivets continue across each hinge.
function foil(root, paint, tail, side, hinge) {
  const span = tail ? 1.8 : 4.72, chord = tail ? 1.16 : 1.68;
  const layers = hinge ? [.78,.9,.99,1,.99,.9,.78] : [0,.025,.08,.21,.45,.63,.78,.78,.63,.45,.21,.08,.025,0];
  const geo = grid(14, layers.length - 1, (i, j, u, v) => {
    const a = 1 - (1 - u) ** 1.4, cut = Math.max(0, a - .935) ** 2 * 42;
    const d = layers[j], width = chord * (1 - a * .35 - cut);
    const offset = chord * (.78 * .35 + cut * .55) * a;
    const thickness = .115 * width * Math.sqrt(d) * (1 - d) * (v < .5 ? 1.65 : -.92);
    return [side * a * span, thickness + a * .066, offset + d * width - (hinge ? chord * .78 : 0), .5 + side * .5 * a, 1 - d];
  }, side > 0);
  const part = mesh(root, geo, paint, 0, tail ? 1.33 : 1.12, (tail ? 2.67 : -1.35) + (hinge ? chord * .78 : 0));
  if (hinge) part.name = (tail ? 'elevator' : 'aileron') + side;
}
function fin(root, body, accent, num) {
  for (const side of [-1, 1]) {
    const material = enamel(0xffffff, { map: surface(256, 256, c => {
      if (side > 0) { c.translate(256, 0); c.scale(-1, 1); }
      c.fillStyle = body; c.fillRect(0, 0, 256, 256);
      polygon(c, night, 0, 0, 256, 0, 256, 34, 0, 74);
      polygon(c, accent, 0, 78, 256, 38, 256, 54, 0, 113);
      polygon(c, silver, 0, 215, 256, 189, 256, 256, 0, 256);
      number(c, side > 0 ? 95 : 161, 139, 84, num);
      c.fillStyle = '#15203888'; c.fillRect(side > 0 ? 68 : 187, 0, 2, 256);
    }) });
    const profile = [[2.26, 1.24], [2.71, 1.55], [3.24, 2.53], [3.4, 2.62], [3.83, 2.61], [3.94, 2.49], [3.96, 1.42], [3.85, 1.19]];
    const geo = grid(profile.length - 1, 1, (i, j) => {
      const [z, y] = j ? profile[i] : [3.55, 1.8];
      return [side * (j ? .024 : .078), y, z, (z - 2.26) / 1.7, (y - 1.19) / 1.43];
    }, side > 0);
    mesh(root, geo, material);
  }
  beam(root, body, [0, 1.43, 2.56], [0, 2.54, 3.26], .055, .056);
  box(root, night, 0, 2.6, 3.6, .054, .042, .46);
  box(root, body, 0, 1.96, 3.94, .055, 1.04, .04);
}
function cockpit(root, extras, accent) {
  const ink = 0x101c30;
  oval(extras, ink, 0, 1.81, .21, .46, .13, .95);
  oval(extras, ink, 0, 1.99, .58, .31, .38, .18);
  oval(extras, 0xf5f6f9, 0, 1.96, .24, .32, .36, .22);
  oval(extras, 0xffffff, 0, 2.28, .155, .237, .261, .25, 24);
  oval(extras, ink, 0, 2.298, .06, .246, .129, .204);
  for (const s of [-1, 1]) {
    beam(extras, ink, [.19*s, 2.22, .38], [.157*s, 1.935, -.02], .076);
    cyl(extras, accent, .226*s, 2.28, .18, .085, .034, 'x');
    cyl(extras, ink, .25*s, 2.28, .18, .065, .03, 'x');
    beam(extras, silver, [.27*s, 2.12, .16], [.17*s, 1.9, -.33], .103);
  }
  const points = [[-.77,1.74,.14,.04],[-.64,1.76,.33,.27],[-.42,1.79,.414,.54],[-.13,1.8,.45,.76],[.22,1.8,.46,.84],[.51,1.8,.43,.79],[.81,1.78,.37,.61],[1.14,1.74,.31,.28],[1.34,1.69,.16,.1]];
  const glass = enamel(0x6dcafb, { transparent:true, opacity:.26, depthWrite:false, shininess:18, specular:0xffffff, side:T.FrontSide });
  const arc = (i, a) => {
    const [z, y, w, h] = points[i];
    return [Math.sin(a)*w, y + Math.cos(a)*h, z];
  };
  mesh(root, grid(points.length - 1, 16, (i, j, u, v) => [...arc(i, (v - .5) * Math.PI), u, v]), glass);
  for (let j = 0; j < 16; j++) for (const i of [1, 6]) {
    beam(extras, ink, arc(i, (j-8)*Math.PI/16), arc(i,(j-7)*Math.PI/16), .036);
  }
  for (let i = 1; i < points.length; i++) for (const a of [-1.48, 1.48, -.42]) {
    beam(extras, a === -.42 ? 0xddfaff : ink, arc(i-1,a), arc(i,a), a === -.42 ? .013 : .035);
  }
}
function makePlane(team) {
  const [body, accent] = teams[team], num = ['07','21','38','54'][team];
  const root = new T.Group(), extras = group(root);
  const rings = [[-2.5,1.46,.31,.31],[-2.45,1.45,.5,.44],[-2.3,1.43,.585,.522],[-1.9,1.415,.602,.568],[-1.15,1.405,.582,.612],[-.38,1.382,.55,.6],[.22,1.36,.515,.566],[.92,1.35,.432,.48],[1.52,1.34,.34,.409],[2.82,1.32,.178,.233],[3.58,1.31,.117,.154],[3.94,1.31,.024,.05]];
  mesh(root, grid(rings.length - 1, 40, (i, j, u, v) => {
    const [z, y, w, h] = rings[i];
    return [Math.sin(TAU * v)*w, y + h * Math.cos(TAU * v), z, (z + 2.5)/6.44, Math.abs(2*v - 1)];
  }), livery(body, accent));
  for (const tail of [true, false]) {
    const paint = wingPaint(body, accent, num, tail);
    for (const side of [-1, 1]) for (const hinge of [false, true]) foil(root, paint, tail, side, hinge);
  }
  fin(root, body, accent, num);
  cockpit(root, extras, accent);
  const ink = 0x11192c;
  for (const s of [-1, 1]) {
    oval(extras, ink, .33*s, 1.54, -2.46, .16, .102, .038);
    oval(extras, 0x49586c, .33*s, 1.54, -2.484, .115, .023, .022);
    beam(extras, silver, [.26*s, 1.06, -.57], [.86*s, .26, -.77], .101, .244);
    beam(extras, ink, [.16*s, 1.14, -.23], [.87*s, .28, -.72], .048);
    cyl(extras, 0x202432, .9*s, .248, -.73, .248, .166, 'x', 24);
    cyl(extras, 0x8394ad, .9*s, .248, -.73, .119, .209, 'x');
    oval(extras, night, .898*s, .383, -.682, .165, .188, .42);
    oval(extras, body, .898*s, .406, -.792, .167, .155, .353);
    oval(extras, accent, .898*s, .44, -.935, .14, .114, .255);
    oval(extras, s > 0 ? 0x00ffaa : 0xff2200, 4.69*s, 1.2, -.57, .06, .055, .103);
  }
  beam(extras, ink, [0, 1.21, 3.1], [0,.817,3.62], .063);
  cyl(extras, ink, 0,.816,3.62,.107,.077,'x',16);
  cyl(extras, 0xc4cedf, 0,.816,3.62,.049,.09,'x');
  cyl(extras, ink, 0,1.22,-2.458,.128,.114,'z');
  cyl(extras, night, 0,1.46,-2.54,.274,.12,'z',32);
  oval(root, enamel(accent), 0, 1.46, -2.55, .26, .26, .453, 32);
  const prop = group(root, 0, 1.46, -2.57); prop.name = 'prop';
  const blur = surface(256,256,c => {
    c.translate(128,128);
    c.fillStyle = '#32334110'; c.beginPath(); c.arc(0,0,126,0,TAU); c.fill();
    for (let j = 0; j < 3; j++) {
      c.rotate(TAU/3);
      for (let i = 0; i < 30; i++) {
        c.rotate(.032);
        c.globalAlpha = Math.pow(i/30, 3)*.225;
        c.fillStyle = '#141827'; c.fillRect(-5,12,10,105);
        c.fillStyle = accent; c.fillRect(-5,117,10,8);
      }
    }
  });
  mesh(prop, new T.PlaneGeometry(2.43,2.43), new T.MeshBasicMaterial({ map:blur, transparent:true, side:T.DoubleSide, depthWrite:false }));
  bake(extras);
  return root;
}
export function aircraft(scene, team = 0) {
  const root = (templates[team] ??= makePlane(team)).clone();
  scene.add(root);
  const prop = root.getObjectByName('prop');
  const flaps = [-1,1].map(s => [root.getObjectByName('aileron' + s), root.getObjectByName('elevator' + s), s]);
  return { root, pose(f, time, z = 0) {
    // The mains sit .73 m forward, with tyre edges .983 m either side.
    const lift = .983 * Math.abs(Math.sin(f.bank)) * Math.cos(f.pitch) - .73 * Math.sin(f.pitch);
    root.position.set(f.x, f.h + lift, z);
    const yaw = -.017 * f.vx - .059 * (f.kick || 0) + .038 * (f.wind || 0);
    root.rotation.set(f.pitch, yaw, f.bank, 'YXZ');
    prop.rotation.z = f.phase==='out' ? 1.3 : time * 48 + (f.sputter || 0) * 32;
    for (const [aileron, elevator, side] of flaps) {
      aileron.rotation.x = side * f.bank * .76 + (f.phase === 'roll' ? .11 : 0);
      elevator.rotation.x = -f.pitch * 1.15;
    }
  } };
}
export function quadcopter(scene) {
  const root = group(scene), shell = group(root);
  box(shell, 0x0c1520, 0,0,0,.54,.26,.39);
  box(shell, 0xf76013, 0,.13,0,.5,.08,.38);
  cyl(shell, 0x152531, 0,-.16,.23,.14,.3,'z');
  cyl(shell, 0x5ccbf3, 0,-.16,.4,.083,.038,'z');
  for (const x of [-.5,.5]) for (const z of [-.44,.44]) {
    beam(shell, 0x182535, [0,0,0],[x,.08,z],.075);
    cyl(shell, red, x,.11,z,.081,.17);
    cyl(root, new T.MeshBasicMaterial({transparent:true,opacity:.35,color:0x101728}), x,.23,z,.372,.018);
  }
  bake(shell); return root;
}
