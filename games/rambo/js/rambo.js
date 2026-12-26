import * as T from '../vendor/three-0.170.0.module.min.js';
import { Kit, group, surface, iron, bright, texture, randomStream } from './kit.js';
import { gun, flash, glow, chainsaw } from './weapons.js';
import { clamp, SAW } from './rules.js';
import { tuning } from './tuning.js';

const skin = surface({ roughness: 0.34, metalness: 0.03 });
// Subtle pores and warm highlights in object space. Darken the belt line
// and underside of the arms; preserve a cool wet edge against the fog.
skin.onBeforeCompile = shader => {
  shader.vertexShader =
    'varying vec3 localPos;\n' +
    shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nlocalPos=position;');
  shader.fragmentShader =
    'varying vec3 localPos;\n' +
    shader.fragmentShader
      .replace(
        '#include <color_fragment>',
        `
    #include <color_fragment>
    float grit=fract(52.982*fract(dot(floor(localPos*520.),vec3(.06711056,.00583715,.03335))));
    diffuseColor.rgb*=(.66+.34*smoothstep(-.48,.04,localPos.y))*(.85+grit*.24);
  `
      )
      .replace(
        '#include <opaque_fragment>',
        `
    float rim=pow(1.-max(dot(normal,normalize(vViewPosition)),0.),3.);
    outgoingLight+=vec3(.106,.09,.08)*rim*(.61+grit*.68);
    #include <opaque_fragment>`
      );
};
const flesh = 0xb96e45,
  hair = 0x201815,
  belt = 0x292620,
  pants = 0x3e4333,
  scarf = 0xd81912;
const PI = Math.PI;
const shade = new T.MeshBasicMaterial({ transparent: true, opacity: 0.73, depthWrite: false });

// Elliptical anatomical sections, with the centre line pulled into the spine.
// The joined surface under the deltoids/lats avoids a stack of separate balls.
function sculpt(rows, spine = false) {
  const positions = [],
    indices = [],
    steps = 28;
  rows.forEach(([y, rx, rz, cx = 0, cz = 0], j) => {
    for (let i = 0; i < steps; i++) {
      const a = (i * PI * 2) / steps;
      const cut = spine ? 0.024 * Math.pow(Math.abs(Math.cos(a)), 30) : 0;
      positions.push(cx + rx * Math.sin(a), y, cz + (rz - cut) * Math.cos(a));
      if (j) {
        const n = j * steps + i,
          m = j * steps + ((i + 1) % steps);
        indices.push(n - steps, m - steps, n, m - steps, m, n);
      }
    }
  });
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
const trunk = sculpt(
  [
    [-0.05, 0.2, 0.136],
    [0.08, 0.208, 0.146],
    [0.16, 0.199, 0.144],
    [0.23, 0.234, 0.158],
    [0.34, 0.284, 0.176],
    [0.45, 0.315, 0.195],
    [0.51, 0.315, 0.186],
    [0.568, 0.279, 0.166],
    [0.61, 0.195, 0.141],
    [0.653, 0.116, 0.12],
    [0.716, 0.094, 0.1],
  ],
  true
);
const skull = sculpt([
  [-0.165, 0.05, 0.068, 0, -0.054],
  [-0.148, 0.089, 0.105, 0, -0.035],
  [-0.085, 0.127, 0.124, 0, -0.023],
  [-0.017, 0.139, 0.148],
  [0.058, 0.137, 0.157],
  [0.127, 0.115, 0.12],
  [0.157, 0.056, 0.062],
  [0.166, 0.002, 0.002],
]);
const hat = new T.CylinderGeometry(0.159, 0.16, 0.058, 24);
const curl = new T.TorusGeometry(0.042, 0.014, 4, 11, 4.55);
const names = new T.PlaneGeometry(1, 1);
function head(root, hero, heavy, rand) {
  const k = new Kit(),
    base = hero ? flesh : 0x996344;
  k.add(skull, base, 0, 0, 0, 1, 1, 1, skin);
  for (const s of [-1, 1]) {
    k.oval(base, s * 0.132, -0.03, 0.008, 0.03, 0.049, 0.024, skin);
    k.oval(0x211a15, s * 0.061, 0.011, -0.131, 0.044, 0.011, 0.014, undefined, [0, 0, s * 0.15]);
    k.oval(0x241c19, s * 0.06, -0.007, -0.133, 0.021, 0.009, 0.01);
  }
  k.oval(base, 0, -0.033, -0.147, 0.027, 0.045, 0.029, skin);
  k.box(0x51251a, 0, -0.089, -0.146, 0.066, 0.008, 0.01);
  if (hero) {
    k.oval(hair, 0, 0.089, 0.019, 0.169, 0.112, 0.185);
    for (let i = 0; i < 68; i++) {
      const a = rand() * PI * 2,
        length = 0.055 + rand() * 0.048;
      const x = Math.sin(a) * 0.135,
        z = Math.cos(a) * 0.153;
      const col = [0x191513, 0x281c16, 0x36271e, 0x201815][i % 4];
      k.oval(col, x, 0.102 + rand() * 0.049, z, 0.032, length * 0.76, 0.041, undefined, [
        rand() - 0.5,
        a,
        rand() - 0.5,
      ]);
      if (z > -0.055) {
        const l = 0.116 + rand() * 0.101;
        k.oval(col, x * 1.04, -0.103, z + 0.038, 0.036, l, 0.052, undefined, [-0.23 - rand() * 0.4, 0, x * 1.1]);
        k.add(curl, col, x * 1.14, -0.154 - rand() * 0.077, z + 0.105, 0.7, 1.57, 1, undefined, [
          -0.34,
          a * 0.35,
          rand(),
        ]);
      }
    }
    for (let i = 0; i < 27; i++) {
      const a = i * 2.4;
      k.add(
        curl,
        i % 2 ? 0x271b14 : hair,
        0.135 * Math.sin(a),
        0.138 + rand() * 0.027,
        0.148 * Math.cos(a),
        1,
        1,
        1,
        undefined,
        [rand() - 0.5, a, rand() * 5]
      );
    }
    k.add(hat, scarf, 0, 0.046, 0.007, 1.19, 1, 1.34, undefined, [-0.096, 0, 0.032]);
    k.add(hat, 0x91170f, 0, 0.032, 0.007, 1.206, 0.13, 1.36, undefined, [-0.087, 0, 0.014]);
    k.add(hat, 0xf1301c, 0, 0.061, 0.007, 1.2, 0.19, 1.35, undefined, [-0.07, 0, 0.036]);
    k.oval(0xac130e, 0.046, 0.037, 0.22, 0.052, 0.044, 0.04);
    k.rod(0xf4e8ca, [0.025, -0.086, -0.135], [0.215, -0.108, -0.297], 0.013);
    k.rod(0xaf7639, [0.03, -0.086, -0.14], [0.084, -0.092, -0.188], 0.014);
  } else {
    k.oval(heavy ? 0x484b37 : 0x282d26, 0, 0.082, 0.018, 0.163, 0.125, 0.18);
    k.box(0x191d18, 0, 0.041, -0.132, 0.256, 0.029, 0.186);
    k.oval(0x2b2f28, 0, -0.096, -0.066, 0.136, 0.097, 0.115);
    k.box(0x201e1a, 0, -0.004, -0.131, 0.24, 0.059, 0.049, iron);
  }
  k.finish(root, false);
}
function body(root, hero, heavy) {
  const k = new Kit();
  if (hero) {
    k.add(trunk, flesh, 0, 0, 0, 1, 1, 1, skin);
    for (const s of [-1, 1]) {
      k.oval(flesh, s * 0.142, 0.466, -0.132, 0.158, 0.109, 0.086, skin, [0, 0, 0.11 * s]);
      k.oval(flesh, s * 0.152, 0.437, 0.083, 0.128, 0.175, 0.103, skin, [0, 0, -s * 0.57]);
      k.oval(flesh, s * 0.128, 0.559, 0.087, 0.147, 0.056, 0.073, skin, [0, 0, -s * 0.42]);
      k.oval(flesh, s * 0.195, 0.33, 0.041, 0.067, 0.156, 0.098, skin, [0, 0, -s * 0.44]);
      for (let j = 0; j < 3; j++) k.oval(flesh, s * 0.065, 0.116 + j * 0.092, -0.138, 0.069, 0.058, 0.029, skin);
      k.rod(0x191311, [s * 0.112, 0.659, -0.05], [0, 0.391, -0.231], 0.008);
    }
    k.oval(0x269971, 0, 0.352, -0.224, 0.028, 0.049, 0.013, iron);
    k.box(belt, -0.021, 0.349, 0.193, 0.087, 0.82, 0.043, undefined, [0, 0, -0.66]);
    k.box(0x777468, 0.085, 0.48, 0.225, 0.112, 0.061, 0.016, iron, [0, 0, -0.66]);
  } else {
    k.add(trunk, heavy ? 0x665039 : 0x5d654a, 0, 0, 0, 1, 1, 1);
    k.box(0x373e31, 0, 0.36, 0, 0.505, 0.427, 0.38);
    for (let i = -1; i <= 1; i++) k.box(0x54563a, i * 0.148, 0.264, -0.202, 0.135, 0.192, 0.088);
    for (const s of [-1, 1]) k.box(0x373c32, s * 0.17, 0.51, 0, 0.09, 0.197, 0.365);
    k.box(heavy ? redStripe : 0x93855d, 0, 0.478, -0.198, 0.26, 0.065, 0.023);
  }
  k.oval(pants, 0, -0.033, 0, 0.247, 0.149, 0.166);
  k.rod(belt, [0, 0.002, 0], [0, 0.103, 0], 0.221);
  k.box(0x827452, 0, 0.058, -0.216, 0.101, 0.066, 0.023, iron);
  for (const s of [-1, 1]) {
    k.box(0x34352a, s * 0.233, 0.023, 0.021, 0.11, 0.166, 0.156);
    k.box(0x514935, s * 0.233, 0.06, 0.021, 0.119, 0.051, 0.167);
  }
  k.finish(root, false);
}
const redStripe = 0xba3421;
function leg(root) {
  const k = new Kit();
  k.oval(pants, 0, -0.207, 0, 0.125, 0.302, 0.149);
  k.box(0x4b4d3e, 0, -0.263, 0.017, 0.243, 0.178, 0.224);
  k.oval(0x30352d, 0, -0.491, 0, 0.111, 0.126, 0.115);
  k.oval(pants, 0, -0.645, 0, 0.106, 0.227, 0.112);
  k.oval(belt, 0, -0.805, 0, 0.109, 0.146, 0.108);
  k.oval(0x24241f, 0, -0.911, -0.061, 0.114, 0.089, 0.189);
  k.box(0x171918, 0, -0.966, -0.054, 0.19, 0.05, 0.302);
  k.finish(root, false);
}
function arm(root, s, hero, heavy) {
  const k = new Kit(),
    tone = hero ? flesh : 0x996344,
    uniform = heavy ? 0x665039 : 0x62694f;
  k.oval(hero ? tone : uniform, 0, -0.05, 0, 0.139, 0.157, 0.152, hero ? skin : dullCloth);
  k.oval(hero ? tone : uniform, s * 0.031, -0.228, -0.014, 0.11, 0.204, 0.112, hero ? skin : dullCloth, [
    -0.18,
    0,
    -s * 0.15,
  ]);
  k.oval(tone, s * 0.032, -0.24, -0.078, 0.097, 0.164, 0.091, skin, [-0.18, 0, s * 0.12]);
  if (!hero) k.rod(redStripe, [0, -0.179, 0], [0, -0.12, 0], 0.137);
  k.oval(tone, 0.048 * s, -0.399, -0.074, 0.084, 0.098, 0.094, skin);
  const start = [s * 0.051, -0.383, -0.069],
    end = s === 1 ? [-0.071, -0.263, -0.368] : [0.398, -0.235, -0.754];
  if (hero) end[0] += 0.115;
  const joint = start.map((v, i) => (v + end[i]) / 2);
  k.rod(tone, start, joint, 0.087, skin);
  k.rod(tone, joint, end, 0.069, skin);
  k.rod(
    belt,
    end.map((v, i) => v * 0.77 + joint[i] * 0.23),
    end,
    0.081
  );
  k.oval(belt, ...end, 0.082, 0.071, 0.083);
  k.finish(root, false);
}
const dullCloth = surface({ roughness: 0.92 });

// Reduced angular ragdoll. The hip pivots down under gravity; each limb
// inherits a separate impulse and rebounds off its hinge limit on impact.
export function topple(a, dt) {
  if (!a.fall) {
    a.joints = Array.from({ length: 4 }, (_, j) => ({ angle: 0, spin: (Math.random() - 0.38) * (j < 2 ? 4 : 10) }));
    a.vy = 1.25;
  }
  a.vy += dt * 5.7;
  a.fall += a.vy * dt;
  const impact = a.fall > 1 ? a.vy : 0;
  if (impact) {
    a.fall = 1;
    a.vy *= -0.26;
  }
  for (const j of a.joints) {
    j.spin += (-j.angle * 27 - j.spin * 4) * dt;
    if (impact > 0.7) j.spin += impact * (Math.random() - 0.5) * 1.36;
    j.angle += dt * j.spin;
    if (Math.abs(j.angle) > 0.71) {
      j.angle = Math.sign(j.angle) * 0.71;
      j.spin *= -0.36;
    }
  }
}

// A thin Fresnel shell keeps the sight line clear from over the shoulder.
function spawnShield(root) {
  const shell = new T.Mesh(new T.SphereGeometry(1, 32, 20), new T.ShaderMaterial({
    transparent: true, blending: T.AdditiveBlending, depthWrite: false,
    uniforms: { left: { value: 0 } },
    vertexShader: `varying vec3 n, eye; varying float h;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.);
        n = normalMatrix * normal; eye = -p.xyz; h = position.y;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `varying vec3 n, eye; varying float h; uniform float left;
      void main() {
        float rim = pow(1. - clamp(dot(normalize(n), normalize(eye)), 0., 1.), 2.);
        float stripe = smoothstep(.93, 1., cos(h * 17. + left * 7.));
        gl_FragColor = vec4(.07, .94, 1.75, (.032 + stripe * .085 + rim * 1.1) * smoothstep(0., .22, left));
      }`,
  }));
  shell.position.y = 1.01;
  shell.scale.set(0.81, 1.16, 0.82);
  root.add(shell);
  return shell;
}

export function soldier(scene, hero = true, heavy = false) {
  const rand = randomStream(128),
    root = group(scene),
    hips = group(root, 0, 1, 0),
    chest = group(hips),
    face = group(chest, 0, 0.806, -0.021);
  shade.map ??= texture(64, 64, c => {
    const g = c.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, '#090807');
    g.addColorStop(1, '#09080700');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
  const shadow = new T.Mesh(names, shade);
  shadow.rotation.x = -PI / 2;
  shadow.scale.set(1.6, 1.08, 1);
  shadow.position.y = 0.017;
  root.add(shadow);
  body(chest, hero, heavy);
  head(face, hero, heavy, rand);
  const legs = [],
    arms = [],
    tails = [];
  for (const s of [-1, 1]) {
    const l = group(hips, 0.126 * s, 0, 0),
      a = group(chest, 0.31 * s, 0.532, 0);
    legs.push(l);
    arms.push(a);
    leg(l);
    arm(a, s, hero, heavy);
    if (hero) {
      const ribbon = group(face, 0.044, 0.036, 0.225),
        k = new Kit();
      for (let j = 0; j < 8; j++) {
        const a = j * 0.76 + s;
        k.box(
          j % 2 ? scarf : 0xc41912,
          0.015 * Math.sin(a),
          -j * 0.048,
          0.023 * Math.sin(a),
          0.06 - j * 0.002,
          0.057,
          0.009,
          undefined,
          [-0.34 * Math.cos(a), 0.12, 0.24 * Math.cos(a)]
        );
      }
      k.finish(ribbon, false);
      tails.push(ribbon);
    }
  }
  const ember = new T.Mesh(new T.SphereGeometry(0.017, 8, 5), new T.MeshBasicMaterial({ color: 0xff6612 }));
  ember.position.set(0.22, -0.108, -0.302);
  if (hero) face.add(ember);
  const emberGlow = hero ? glow(ember, 0xff6012, 0.105) : null;
  const hands = group(chest, hero ? 0.345 : 0.21, 0.288, -0.392),
    weapons = [gun(hands, false), gun(hands, true)];
  const backup = group(chest, -0.125, 0.19, 0.262);
  backup.rotation.set(1.48, 0, 0.27, 'ZXY');
  const back = hero ? [gun(backup, false), gun(backup, true)] : [];
  const saw = hero ? chainsaw(hands) : null;
  const shield = hero ? spawnShield(root) : null;
  const flame = flash(hands);
  const warning = hero ? null : glow(hands, 0xff2e12, 0.67);
  if (warning) warning.position.set(0, 0.08, -1.12);
  let stride = 0;
  function pose(a, dt, time) {
    const speed = a.speed || 0,
      kick = a.kick || 0,
      w = a.w,
      down = a.fall || 0;
    stride += dt * speed * 3;
    const step = Math.sin(stride) * Math.min(speed * 0.3, 1);
    root.position.set(a.x, 0, a.z);
    root.rotation.y = -a.yaw;
    hips.position.y = 1 + 0.026 * Math.abs(step) + (a.crouch || 0) - down * 0.806;
    hips.rotation.x = down * 1.57;
    hips.rotation.z = down * 0.18;
    chest.rotation.set(
      -0.046 + 0.031 * Math.sin(time * 2.5) + kick * 0.13 + (a.stagger || 0),
      step * 0.094,
      -step * 0.047
    );
    face.rotation.y = -0.18 - (a.boost > 4 ? 0.41 : 0);
    face.rotation.x = -0.06 + kick * 0.071;
    legs.forEach((l, i) => {
      const s = i * 2 - 1;
      l.rotation.x = step * 0.56 * s - down * (0.17 + 0.33 * i);
      l.rotation.z = s * (0.095 + down * 0.24);
      arms[i].rotation.x = -kick * 0.155 + down * (i + 1);
      arms[i].rotation.z = s * (0.034 + down * 1.29);
      if (down) {
        l.rotation.z += a.joints[i].angle;
        arms[i].rotation.z += a.joints[i + 2].angle;
        arms[i].rotation.x += a.joints[i + 2].angle * 0.54;
      }
      if (tails[i])
        tails[i].rotation.set(
          -0.56 - 0.19 * Math.sin(time * 6 + i) - speed * 0.065,
          0.08,
          s * 0.285 - 0.27 + Math.sin(time * 5 + i) * 0.18
        );
      weapons[i].root.visible = i === w;
      if (back[i]) back[i].root.visible = i === (w === 0 ? 1 : 0);
    });
    if (hero) {
      shield.visible = a.shield > 0 && a.hp > 0;
      shield.material.uniforms.left.value = a.shield;
      saw.root.visible = w === SAW;
      if (saw.root.visible) saw.animate(dt, time, a.rev > 0);
    }
    if (emberGlow) emberGlow.scale.setScalar(a.boost > 4 ? 0.285 : 0.119 + 0.014 * Math.sin(time * 6));
    if (warning) {
      warning.visible = a.wind > 0 && !down;
      warning.scale.setScalar(0.29 + 0.62 * (1 - a.wind));
    }
    ember.material.color.setRGB(a.boost > 4 ? 9 : 2.4, 0.18 + (a.boost > 4 ? 0.72 : 0), 0.012);
    hands.position.z = -0.392 + kick * 0.079;
    hands.rotation.x = kick * 0.19 + (a.pitch || 0) - 0.48 * (a.reload > 0 ? 1 : 0) + 0.058;
    hands.rotation.y = -down * 1.55;
    hands.rotation.z = a.reload > 0 ? -0.66 : 0;
    weapons[1].pump.position.z = 0.165 * clamp(1 - Math.abs((a.cool || 0) - 0.46) * 6, 0, 1);
    arms[0].position.z = w === 1 ? weapons[1].pump.position.z * 0.68 : 0;
    if (w === SAW) {
      hands.rotation.x = a.rev > 0 ? -0.08 : 0;
      arms[0].rotation.x += 0.22;
      arms[0].rotation.y = a.rev > 0 ? -0.08 : -0.21;
    } else arms[0].rotation.y = 0;
    // Keep the flash timer for spawn risk even when rendering it is disabled.
    flame.visible = !tuning.reducedEffects && w !== SAW && a.flash > 0;
    flame.rotation.z = time * 86;
    flame.scale.setScalar(w ? 1.44 : 1);
  }
  function reset() {
    root.visible = face.visible = arms[0].visible = arms[1].visible = true;
  }
  return { root, face, arms, legs, ember, flame, exhaust: saw?.exhaust, pose, reset };
}

export function nameplate(rig, name) {
  const tex = texture(320, 80, c => {
    c.fillStyle = '#210b0bd9';
    c.fillRect(0, 0, 320, 80);
    c.fillStyle = '#ffce8f';
    c.font = 'bold 60px Barlow,sans-serif';
    c.textAlign = 'center';
    c.fillText(name, 160, 60, 298);
  });
  const label = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
  label.position.y = 2.35;
  label.scale.set(2.26, 0.565, 1);
  rig.root.add(label);
  label.onBeforeRender = (_renderer, _scene, camera) => {
    const width = clamp(camera.position.distanceTo(rig.root.position) * 0.17, 1.56, 5.1);
    label.scale.set(width, width * 0.25, 1);
  };
  return {
    sprite: label,
    dispose() {
      rig.root.remove(label);
      tex.dispose();
      label.material.dispose();
    },
  };
}
