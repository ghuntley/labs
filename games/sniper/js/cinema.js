import * as T from '../vendor/three-0.170.0.module.min.js';
import { clamp, point, random } from './rules.js';
import { batch, cylinder, group, mesh, sphere, v } from './kit.js';
import { soldier } from './actors.js';

const arrival = 2.16,
  fracture = 2.87;
export const duration = 4.65;
function surface(color, shine = 0) {
  return new T.MeshPhongMaterial({
    color,
    shininess: 42,
    specular: 0x68625e,
    emissive: color,
    emissiveIntensity: shine,
  });
}
function round(parent) {
  const root = group(parent),
    spin = group(root);
  const path = [
    [0, 0.23],
    [0.013, 0.218],
    [0.041, 0.158],
    [0.064, 0.083],
    [0.071, 0.03],
    [0.071, -0.126],
    [0.065, -0.146],
    [0.065, -0.16],
    [0.071, -0.168],
    [0.071, -0.186],
    [0, -0.186],
  ];
  const shell = mesh(
    spin,
    new T.LatheGeometry(
      path.reverse().map((p) => new T.Vector2(...p)),
      40
    ),
    surface(0xdb853c, 0.14)
  );
  shell.rotation.x = Math.PI / 2;
  for (const z of [-0.174, -0.129, -0.107, -0.083, 0.04]) {
    const rim = mesh(spin, new T.TorusGeometry(0.0705, 0.0028, 6, 32), surface(z < -0.1 ? 0x7d431c : 0xffc45c, 0.21));
    rim.position.z = z;
  }
  for (let i = 0; i < 7; i++) {
    const a = (Math.PI * 2 * i) / 7,
      x = Math.cos(a) * 0.07,
      y = Math.sin(a) * 0.07;
    const scratch = mesh(spin, cylinder, surface(0x824822), x, y, -0.018, 0.002, 0.175, 0.002);
    scratch.rotation.x = 1.52;
  }
  const vapor = mesh(
    root,
    new T.CylinderGeometry(0.086, 0.31, 2.9, 24, 28, true),
    new T.ShaderMaterial({
      uniforms: { phase: { value: 0 } },
      transparent: true,
      side: T.DoubleSide,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 p;uniform float phase;
      void main(){float spiral=sin(6.283*p.x+p.y*34.-phase);
      float shock=pow(max(0.,cos(p.y*54.-phase)),32.);
      float vapor=.28*pow(max(0.,spiral),8.)+.12*pow(max(0.,-spiral),5.);
      gl_FragColor=vec4(.69,.83,1.,(shock*.48+vapor+.025)*p.y);}`,
    }),
    0,
    0,
    -1.6
  );
  vapor.rotation.x = Math.PI / 2;
  return { root, spin, vapor };
}
function anatomy(scene) {
  const root = group(scene),
    bones = group(root),
    ribs = group(root),
    tissue = group(root);
  const bone = surface(0xe4e4cf, 0.38),
    tooth = surface(0xfff5dc, 0.5),
    cavity = surface(0x271b25),
    blood = surface(0xb00e1f, 0.5);
  const organ = surface(0x8c273a, 0.13);
  const ghost = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `varying vec3 n,view;void main(){n=normalMatrix*normal;
      vec4 p=modelViewMatrix*vec4(position,1.);view=-p.xyz;gl_Position=projectionMatrix*p;}`,
    fragmentShader: `varying vec3 n,view;void main(){float f=pow(1.-abs(dot(normalize(n),normalize(view))),2.2);
      gl_FragColor=vec4(.22+f*.37,.29+f*.53,.34+f*.6,.15+.62*f);}`,
  });
  const ell = (parent, mat, ...args) => mesh(parent, sphere, mat, ...args);
  ell(tissue, ghost, 0, 1.662, 0, 0.162, 0.197, 0.17);
  ell(tissue, ghost, 0, 1.199, 0, 0.289, 0.424, 0.205);
  ell(tissue, ghost, 0, 1.49, 0, 0.11, 0.17, 0.109);
  ell(tissue, ghost, 0, 0.801, 0, 0.251, 0.214, 0.163);
  // Triangular skull plates separate at the point of impact.
  const skull = new T.IcosahedronGeometry(1, 2),
    attr = skull.attributes.position,
    plates = [];
  for (let i = 0; i < attr.count; i += 3) {
    const vertices = [0, 1, 2].map((j) =>
      v()
        .fromBufferAttribute(attr, i + j)
        .multiply(v(0.139, 0.142, 0.141))
        .add(v(0, 1.706, -0.009))
    );
    const center = v()
      .add(vertices[0])
      .add(vertices[1])
      .add(vertices[2])
      .multiplyScalar(1 / 3);
    const geo = new T.BufferGeometry().setFromPoints(vertices.map((a) => a.sub(center)));
    geo.computeVertexNormals();
    const plate = mesh(bones, geo, bone);
    plate.position.copy(center);
    plates.push({ plate, center });
  }
  const jaw = group(bones);
  ell(jaw, bone, 0, 1.61, 0.078, 0.103, 0.064, 0.064);
  ell(jaw, bone, 0, 1.539, 0.074, 0.092, 0.027, 0.075);
  ell(jaw, cavity, 0, 1.622, 0.143, 0.016, 0.026, 0.009);
  for (let i = -5; i <= 5; i++)
    for (const y of [1.559, 1.576]) ell(jaw, tooth, i * 0.012, y, 0.143 - i * i * 0.0008, 0.006, 0.011, 0.009);
  const kit = batch(root, { c: new T.MeshPhongMaterial({ vertexColors: true, shininess: 23, emissive: 0x1f1215 }) });
  for (let i = 0; i < 23; i++) {
    const y = 1.55 - i * 0.033;
    kit.add('c', cylinder, 0xc2c8b7, 0, y, -0.076 + Math.sin(i * 0.39) * 0.021, 0.033, 0.028, 0.029);
    kit.add('c', sphere, 0xf4eee0, 0, y, -0.104, 0.05, 0.012, 0.027);
  }
  const r = random(94),
    cage = [];
  function tube(parent, material, pts, radius) {
    const path = new T.CatmullRomCurve3(pts.map((a) => v(...a)));
    return mesh(parent, new T.TubeGeometry(path, 16, radius, 6, false), material);
  }
  for (const s of [-1, 1]) {
    ell(bones, cavity, s * 0.061, 1.677, 0.115, 0.046, 0.039, 0.026);
    ell(bones, bone, s * 0.082, 1.631, 0.099, 0.041, 0.019, 0.03);
    tube(
      jaw,
      bone,
      [
        [s * 0.063, 1.54, 0.11],
        [s * 0.087, 1.548, 0.04],
        [s * 0.113, 1.622, 0.015],
      ],
      0.013
    );
    const lung = ell(root, organ, s * 0.102, 1.276, 0.012, 0.091, 0.161, 0.095);
    lung.rotation.z = s * 0.21;
    tube(
      root,
      blood,
      [
        [s * 0.05, 1.21, 0.08],
        [s * 0.046, 1.42, 0.067],
        [s * 0.049, 1.56, 0.046],
        [s * 0.123, 1.7, 0.014],
      ],
      0.009
    );
    tube(
      root,
      bone,
      [
        [0, 1.415, 0.093],
        [s * 0.137, 1.446, 0.068],
        [s * 0.257, 1.404, 0.003],
      ],
      0.016
    );
    for (let i = 0; i < 9; i++) {
      const a = i / 9,
        y = 1.416 - i * 0.033,
        x = s * (0.128 + 0.087 * Math.sin(a * 2.29));
      const rib = tube(
        ribs,
        bone,
        [
          [0, y, -0.09],
          [x * 0.75, y - 0.021, -0.106],
          [x, y - 0.055, 0.023],
          [x * 0.7, y - 0.08, 0.136],
          [s * 0.012, y - 0.056 + 0.036 * a, 0.144],
        ],
        0.0089
      );
      cage.push({ rib, y, side: s });
      tube(
        root,
        blood,
        [
          [s * 0.024, 1.302, 0.094],
          [x * 0.44, y - 0.038, 0.116],
          [x * 0.69, y - 0.067, 0.108],
          [x * 0.89, y - 0.015, 0.06],
        ],
        0.002 + r() * 0.003
      );
    }
    for (let i = 0; i < 9; i++) {
      const h = 1.53 + r() * 0.26;
      tube(
        root,
        blood,
        [
          [s * 0.047, 1.47, 0.062],
          [s * 0.12, h, 0.052],
          [s * 0.087, h + 0.039, 0.113],
          [s * 0.074, h + 0.082, 0.105],
        ],
        0.0017 + r() * 0.002
      );
    }
    for (const [x, y, w, h] of [
      [0.288, 1.23, 0.092, 0.251],
      [0.301, 0.86, 0.078, 0.24],
      [0.126, 0.535, 0.113, 0.294],
      [0.126, 0.159, 0.084, 0.241],
    ]) {
      ell(tissue, ghost, x * s, y, 0, w, h, w);
      kit.add('c', cylinder, 0xd5d3bf, x * s, y, 0, w * 0.29, h * 1.72, w * 0.29);
      kit.add('c', sphere, 0xe8e0d3, x * s, y + h * 0.82, 0, w * 0.53, 0.037, w * 0.48);
    }
  }
  kit.finish(false);
  ell(ribs, bone, 0, 1.281, 0.141, 0.019, 0.131, 0.012);
  const heart = ell(root, blood, -0.035, 1.244, 0.132, 0.068, 0.092, 0.052);
  heart.rotation.z = -0.42;
  tube(
    root,
    blood,
    [
      [0, 1.255, 0.146],
      [0.013, 1.356, 0.122],
      [-0.035, 1.372, 0.094],
      [-0.041, 1.11, 0.04],
    ],
    0.014
  );
  return { root, plates, jaw, cage, heart };
}
export function cinema(scene, glint) {
  const actor = soldier(scene, false, glint),
    peer = soldier(scene, true, glint),
    roundCam = round(scene);
  const overlay = new T.Scene(),
    cam = new T.PerspectiveCamera(39, 1, 0.008, 10);
  overlay.add(new T.HemisphereLight(0xe2ffff, 0x364051, 1.63));
  const key = new T.DirectionalLight(0xffedda, 2.1);
  key.position.set(1, 1, 2);
  overlay.add(key);
  const hitLight = new T.PointLight(0xff3017, 1, 0.86);
  overlay.add(hitLight);
  const { root, plates, jaw, cage, heart } = anatomy(overlay);
  const fragmentMat = new T.MeshLambertMaterial({ emissive: 0x160305 });
  const pieces = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), fragmentMat, 224);
  const projectile = roundCam.spin.clone();
  overlay.add(projectile);
  projectile.scale.setScalar(0.255);
  const pulse = mesh(
    overlay,
    new T.TorusGeometry(1, 0.011, 5, 48),
    new T.MeshBasicMaterial({ color: 0xffc9ab, transparent: true, depthWrite: false, blending: T.AdditiveBlending })
  );
  pieces.frustumCulled = false;
  overlay.add(pieces);
  const temp = new T.Object3D(),
    accent = new T.Color();
  const flight = v(),
    side = v(),
    up = v(0, 1, 0),
    local = v(),
    focus = v(),
    pathDir = v();
  let particles = [],
    t = 0,
    shot,
    impactSound,
    cameraCut,
    dummy;
  function clear() {
    actor.root.visible = peer.root.visible = roundCam.root.visible = false;
  }
  clear();
  return {
    clear,
    start(s) {
      clear();
      shot = s;
      t = 0;
      impactSound = false;
      cameraCut = false;
      dummy = s.pvp ? peer : actor;
      dummy.root.visible = true;
      dummy.pose(s.target, s.target.stride || 0, s.poseTime);
      const rng = random(s.seed);
      const at = point(s, s.range),
        rise = s.target.crouch ? 0.52 : 0;
      const h = clamp(at.y - s.target.y + rise, 0.07, 1.79);
      const x = clamp((at.x - s.target.x) * Math.cos(s.yaw) + (at.z - s.target.z) * Math.sin(s.yaw), -0.175, 0.175);
      local.set(x, h, s.zone === 1 ? 0.091 : 0.105);
      // Cutaway is presented face-on before orbiting towards the exit wound.
      focus.set(x * 0.5, h, 0.025);
      root.rotation.y = Math.sin(s.yaw - s.target.yaw) * 0.34;
      local.applyAxisAngle(up, root.rotation.y);
      particles = Array.from({ length: pieces.count }, (_, i) => {
        const fragment = i % 4 === 0;
        pieces.setColorAt(i, accent.set(fragment ? 0xffefd5 : i % 2 ? 0xb9091d : 0x69091b));
        const velocity = v(rng() - 0.54, rng() - 0.35, -0.97 + rng() * 1.32)
          .normalize()
          .multiplyScalar(0.17 + rng() * 0.94);
        return { velocity, size: (fragment ? 0.009 : 0.002) + rng() ** 3 * 0.025, turn: rng() * 15 };
      });
      pieces.instanceColor.needsUpdate = true;
    },
    frame(dt, camera, audio, reducedMotion = false) {
      t += dt;
      const cut = t >= arrival,
        hit = Math.max(0, t - fracture),
        burst = Math.sqrt(hit);
      if (t >= fracture && !impactSound) {
        audio.impact?.();
        impactSound = true;
      }
      if (cut && !cameraCut) {
        audio.crack?.();
        cameraCut = true;
      }
      const f = Math.min(1, t / arrival),
        muzzle = Math.min(1.37, shot.range * 0.24);
      const m = muzzle + (shot.range - muzzle) * (0.5 - 0.5 * Math.cos(Math.PI * f));
      flight.copy(point(shot, m));
      pathDir
        .copy(point(shot, m + 1))
        .sub(flight)
        .normalize();
      side.crossVectors(pathDir, up).normalize();
      roundCam.root.visible = !cut;
      dummy.root.visible = !cut;
      roundCam.root.position.copy(flight);
      roundCam.root.quaternion.setFromUnitVectors(v(0, 0, 1), pathDir);
      roundCam.spin.rotation.z = t * 18;
      roundCam.vapor.material.uniforms.phase.value = t * 23;
      // In portrait, bring the tracking camera closer to the bore axis and
      // widen the vertical field so the round and approaching target both fit.
      const narrow = clamp((0.85 - camera.aspect) / 0.4, 0, 1);
      camera.position
        .copy(flight)
        .addScaledVector(pathDir, -0.56 - 0.42 * f - 0.22 * narrow)
        .addScaledVector(side, (0.58 - 0.33 * f) * (1 - 0.32 * narrow))
        .addScaledVector(up, 0.12 + 0.15 * Math.sin(t * 2));
      camera.lookAt(flight.clone().addScaledVector(pathDir, 0.12 + 0.64 * f * f + 0.18 * narrow));
      camera.fov = 43 + narrow * 20;
      camera.updateProjectionMatrix();
      if (cut) {
        const close = shot.zone === 1 ? 0.65 : shot.zone <= 3 ? 1.16 : 1.34;
        const a = (t - arrival) * 0.54 - 0.12,
          dist = close * (1.18 - 0.19 * Math.sin((t - arrival) * 1.6));
        cam.aspect = camera.aspect;
        cam.updateProjectionMatrix();
        cam.position
          .copy(focus)
          .addScaledVector(v(Math.sin(a), 0.095, Math.cos(a)), dist / Math.min(1, cam.aspect * 1.32));
        cam.lookAt(focus);
        hitLight.visible = pulse.visible = !reducedMotion;
        hitLight.position.copy(local);
        hitLight.position.z += 0.15;
        hitLight.intensity = hit > 0 ? 0.19 * Math.exp(-hit * 4) : 0.006;
        const advance = (t - fracture) * 0.56;
        projectile.position.copy(local).addScaledVector(v(1, 0.028, -0.75), advance);
        projectile.rotation.set(0, 2.21, t * 23, 'YXZ');
        pulse.position.copy(local);
        pulse.scale.setScalar(0.04 + burst * 0.43);
        pulse.material.opacity = hit > 0 ? Math.max(0, 0.76 - hit * 1.3) : 0;
        jaw.position.y = shot.zone === 1 ? -0.1 * burst : 0;
        for (const { rib, y, side } of cage) {
          const shift = Math.max(0, 0.15 - Math.abs(local.y - y + 0.055)) * burst;
          rib.position.set(shift * side, 0, -shift * 1.7);
          rib.rotation.y = shift * 10 * side;
        }
        heart.scale
          .set(0.068, 0.092, 0.052)
          .multiplyScalar(1 + Math.sin(t * 17) * 0.075 + (shot.zone === 2 ? 0.51 * burst : 0));
        for (const { plate, center } of plates) {
          const d = center.distanceTo(local),
            k = Math.max(0, 0.206 - d) * burst;
          plate.position.copy(center).addScaledVector(pathDir.subVectors(center, local), k * 10);
          plate.position.z -= k * 1.42;
          plate.rotation.set(k * 12, k * 7, k * 3);
        }
        pieces.visible = hit > 0;
        for (let i = 0; i < particles.length; i++) {
          const { velocity, size, turn } = particles[i];
          temp.position.copy(local).addScaledVector(velocity, burst * 0.72);
          temp.position.y -= hit * hit * 0.095;
          temp.rotation.set(turn * hit, turn, turn * burst);
          temp.scale.set(size, size * (i % 4 ? 2.6 : 0.76), size * 0.76);
          temp.updateMatrix();
          pieces.setMatrixAt(i, temp.matrix);
        }
        pieces.instanceMatrix.needsUpdate = true;
      }
      return {
        done: t >= duration,
        cut: cut ? 1 : 0,
        banner: hit > 0,
        flash: !reducedMotion && hit > 0 ? Math.max(0, 0.72 - hit * 4) : 0,
      };
    },
    overlay(renderer) {
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(overlay, cam);
      renderer.autoClear = true;
    },
    dispose() {
      overlay.traverse((n) => {
        n.geometry?.dispose();
        n.material?.dispose();
      });
      pieces.dispose();
    },
  };
}
