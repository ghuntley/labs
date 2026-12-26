import * as T from '../vendor/three-0.170.0.module.min.js';
import { Kit, texture, vec } from './kit.js';
import { CLEAR_RADIUS, tier, trace } from './rules.js';
import { tuning } from './tuning.js';

const random = (a, b) => a + Math.random() * (b - a);
const blood = 0x930410,
  wet = 0x52030b,
  bone = 0xe0b99a;
const axis = vec(0, 0, 1),
  normal = vec(),
  dummy = new T.Object3D();

function sprite(splat) {
  return texture(128, 128, c => {
    c.fillStyle = '#fff';
    if (splat) {
      for (let i = 0; i < 185; i++) {
        const a = i * 2.4,
          r = random(0, 62),
          size = (1 - r / 65) ** 2 * random(3, 23) + 1;
        c.beginPath();
        c.ellipse(64 + Math.sin(a) * r, 64 + Math.cos(a) * r, size, size * random(0.5, 2), a, 0, 7);
        c.fill();
      }
    } else {
      for (let i = 0; i < 34; i++) {
        const x = random(34, 94),
          y = random(34, 94),
          g = c.createRadialGradient(x, y, 1, x, y, 34);
        g.addColorStop(0, '#ffffff50');
        g.addColorStop(1, '#ffffff00');
        c.fillStyle = g;
        c.fillRect(0, 0, 128, 128);
      }
    }
  });
}

// Circular storage; expiration and replacement are both bounded. Live entries
// compact into the front of each draw's instance buffers without sorting.
class Pool {
  constructor(scene, capacity, geometry, material, fade = false) {
    this.list = Array.from({ length: capacity }, () => ({
      life: 0,
      pos: vec(),
      vel: vec(),
      scale: vec(),
      rot: new T.Quaternion(),
      color: new T.Color(),
    }));
    this.mesh = new T.InstancedMesh(geometry, material, capacity);
    this.mesh.frustumCulled = false;
    this.mesh.count = this.cursor = 0;
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    if (fade) {
      this.alpha = new T.InstancedBufferAttribute(new Float32Array(capacity), 1);
      geometry.setAttribute('fade', this.alpha);
      material.onBeforeCompile = s => {
        s.vertexShader =
          'attribute float fade;varying float opacityScale;\n' +
          s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n opacityScale=fade;');
        s.fragmentShader =
          'varying float opacityScale;\n' +
          s.fragmentShader.replace(
            '#include <opaque_fragment>',
            'diffuseColor.a*=opacityScale;\n#include <opaque_fragment>'
          );
      };
    }
    scene.add(this.mesh);
  }
  add(pos, color, life, size) {
    const p = this.list[this.cursor++ % this.list.length];
    p.life = p.max = life;
    p.pos.copy(pos);
    p.color.set(color);
    p.scale.setScalar(size);
    p.rot.identity();
    p.vel.setScalar(0);
    p.spin = p.bounces = p.drag = p.gravity = p.grow = p.trail = 0;
    return p;
  }
  draw(dt, update) {
    let i = 0;
    for (const p of this.list) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) continue;
      update(p);
      dummy.position.copy(p.pos);
      dummy.quaternion.copy(p.rot);
      dummy.scale.copy(p.scale);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i, dummy.matrix);
      this.mesh.setColorAt(i, p.color);
      if (this.alpha) this.alpha.setX(i, Math.min(1, (p.life / p.max) * 1.45));
      i++;
    }
    this.mesh.count = i;
    if (i) {
      this.mesh.instanceMatrix.needsUpdate = this.mesh.instanceColor.needsUpdate = true;
      if (this.alpha) this.alpha.needsUpdate = true;
    }
  }
}

// Detached parts have an actual face/helmet or glove/boot and a cut end.
// Build in unit radii, so they share the solver with the small fragments.
function fragment(type) {
  const k = new Kit();
  if (type === 'head') {
    k.oval(0xa76446, 0, 0, 0, 0.89, 1.14, 1);
    k.oval(0x323327, 0, 0.59, 0.05, 1.09, 0.83, 1.11);
    k.box(0x211d1b, 0, 0.09, -0.846, 1.52, 0.29, 0.38);
    k.oval(0x8f5437, 0, -0.24, -0.97, 0.17, 0.24, 0.18);
    k.oval(wet, 0, -1, 0, 0.65, 0.34, 0.66);
  } else {
    const leg = type === 'leg';
    k.oval(leg ? 0x373a2a : 0x9f674a, 0, 0.29, 0, 0.91, 2.17, 1);
    k.oval(0x242321, 0, -1.65, 0, 0.87, 0.89, 1);
    if (leg) k.oval(0x1c1c19, 0, -2.1, -0.46, 0.79, 0.62, 1.37);
    else k.oval(0x302f24, 0.63, -1.4, -0.35, 0.37, 0.72, 0.48);
    k.oval(leg ? 0x4b5039 : 0x525a3d, 0, 1.49, 0, 1, 0.73, 1.02);
    k.oval(blood, 0, 2, 0, 0.82, 0.42, 0.81);
    k.rod(bone, [0.15, 2.14, 0], [0.1, 2.89, -0.06], 0.24);
  }
  return k.finish(new T.Group(), false).children[0].geometry;
}

export function effects(scene, walls, audio) {
  const solid = new T.MeshStandardMaterial({ roughness: 0.32 });
  const haze = new Pool(
    scene,
    205,
    new T.PlaneGeometry(),
    new T.MeshBasicMaterial({ map: sprite(false), transparent: true, depthWrite: false }),
    true
  );
  const stains = new Pool(
    scene,
    205,
    new T.PlaneGeometry(),
    new T.MeshBasicMaterial({
      map: sprite(true),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
    true
  );
  stains.mesh.renderOrder = 1;
  haze.mesh.renderOrder = 2;
  const chunks = new Pool(scene, 144, new T.DodecahedronGeometry(1, 0), solid);
  const limbs = new Pool(scene, 56, new T.CapsuleGeometry(1, 1.8, 3, 7), solid);
  const drops = new Pool(scene, 420, new T.IcosahedronGeometry(1), solid);
  const cases = new Pool(
    scene,
    72,
    new T.CylinderGeometry(0.012, 0.012, 0.069, 7),
    new T.MeshStandardMaterial({ roughness: 0.32, metalness: 0.48 })
  );
  const tissue = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 });
  const heads = new Pool(scene, 15, fragment('head'), tissue);
  const arms = new Pool(scene, 24, fragment('arm'), tissue),
    legs = new Pool(scene, 24, fragment('leg'), tissue);
  const dynamic = [cases, drops, chunks, limbs, heads, arms, legs, haze];
  const flare = () => new T.MeshBasicMaterial({ transparent: true, blending: T.AdditiveBlending, depthWrite: false });
  const sparks = new Pool(scene, 128, new T.BoxGeometry(), flare(), true);
  const rings = new Pool(scene, 8, new T.RingGeometry(0.94, 1, 64), flare(), true);
  const pools = [...dynamic, stains, sparks, rings];
  const floor = (pos, size, color = wet) => {
    const p = stains.add(pos, color, 94, size);
    p.pos.y = 0.019 + Math.random() * 0.004;
    p.rot.setFromAxisAngle(vec(1, 0, 0), -Math.PI / 2);
    p.scale.y *= random(0.57, 0.94);
  };
  function decal(hit, size, color) {
    normal.set(hit.nx, hit.ny, hit.nz);
    const p = stains.add(hit, color, 68, size);
    p.pos.addScaledVector(normal, 0.016);
    p.rot.setFromUnitVectors(axis, normal);
    if (hit.obstacle) {
      const b = hit.obstacle;
      p.scale.y = Math.min(size, b.h - b.bottom);
      if (!hit.ny) p.pos.y = Math.min(b.h - p.scale.y * 0.49, Math.max(b.bottom + p.scale.y * 0.49, p.pos.y));
    }
  }
  function smoke(pos, puff = false) {
    const p = haze.add(pos, 0xcad0ca, random(0.6, 1.4), puff ? 0.32 : 0.054);
    p.vel.set(random(-0.11, 0.19), random(0.28, 0.55), random(-0.12, 0.05));
    p.grow = puff ? 0.66 : 0.12;
  }
  function exhaust(pos, yaw, rev) {
    const p = haze.add(pos, 0x8198ad, random(0.28, 0.51), rev ? 0.11 : 0.08);
    p.vel.set(Math.cos(yaw) * 0.74, random(0.14, 0.31), Math.sin(yaw) * 0.74);
    p.grow = rev ? 0.4 : 0.26;
  }
  function wave(a) {
    const ring = rings.add(vec(a.x, 0.05, a.z), 0x49efff, 0.48, 0.1);
    ring.rot.setFromAxisAngle(vec(1, 0, 0), -Math.PI / 2);
  }
  function spark(pos, shield = false) {
    for (let i = 0; i < (shield ? 14 : 7); i++) {
      const p = sparks.add(pos, shield ? 0x53efff : i % 2 ? 0xffba45 : 0xfff5cd, random(0.12, 0.29), 0.022);
      p.vel.set(random(-4, 4), random(-1, 5), random(-4, 4));
      p.scale.z = random(0.08, 0.22);
      p.rot.setFromUnitVectors(axis, normal.copy(p.vel).normalize());
    }
  }
  function grind(pos, dir) {
    audio.grind?.();
    spark(pos);
    // A red fan thrown sideways off the returning chain, with bone chips.
    const side = Math.random() < 0.5 ? -1 : 1;
    for (let i = 0; i < 22; i++) {
      const p = debris(drops, pos, i < 2 ? bone : i % 2 ? 0xe41119 : wet, random(0.015, 0.039), 1.15, dir);
      const speed = side * random(1.7, 4.6);
      p.vel.x += dir.z * speed;
      p.vel.z -= dir.x * speed;
      p.vel.y += random(1.3, 3.6);
      p.scale.y *= 2.9;
    }
    const mist = haze.add(pos, blood, 0.34, 0.55);
    mist.vel.set(dir.z * side, 0.9, -dir.x * side);
    mist.grow = 1.3;
    floor(pos, random(0.8, 1.42));
  }
  function debris(pool, pos, color, size, power, dir) {
    const p = pool.add(pos, color, pool === drops ? 1.4 : 12, size);
    p.vel.set(random(-power, power) + dir.x * power, random(0.5, power * 1.38), random(-power, power) + dir.z * power);
    p.gravity = 13;
    p.spin = random(-14, 14);
    return p;
  }
  function eject(pos, yaw, w) {
    const p = cases.add(pos, w ? 0xa52c13 : 0xe3aa49, 4, w ? 1.46 : 1);
    const speed = random(1.4, 3.2);
    p.vel.set(Math.cos(yaw) * speed, random(1.9, 3.1), Math.sin(yaw) * speed);
    p.gravity = 11;
    p.spin = 25;
  }
  function impact(hit) {
    decal(hit, 0.113, 0x211c1a);
    for (let i = 0; i < 4; i++) debris(drops, hit, i ? 0x978771 : 0xffb441, 0.023, 1.7, { x: hit.nx, z: hit.nz });
  }
  function burst(pos, dir, distance, lethal, { head = false, shotgun = false, hero = false, rig } = {}) {
    const level = tier(distance),
      full = lethal && level === 2,
      count = full ? 35 : level ? 11 : 4;
    for (let i = 0; i < count; i++) {
      const p = haze.add(pos, i % 3 ? blood : 0xc7161e, random(0.36, 0.87) * (full ? 1.58 : 1), random(0.14, 0.58));
      const v = full ? 3.35 : level ? 1.85 : 0.84;
      p.vel.set(random(-v, v) + dir.x, random(-v * 0.65, v), random(-v, v) + dir.z);
      p.drag = 1.91;
      p.grow = v * 1.12;
    }
    for (let i = 0; i < count * 3; i++) {
      const p = debris(drops, pos, i % 2 ? wet : blood, random(0.012, 0.051), random(1.4, 5.1), dir);
      if (level && i % 3 === 0) {
        p.vel.multiplyScalar(0.49);
        p.vel.y += 3;
        p.scale.y *= 3;
      }
    }
    floor(pos, full ? 3.6 : lethal ? 1.62 : 0.58);
    for (let i = 0; i < (full ? 18 : level ? 5 : 1); i++) {
      const ray = vec(dir.x + random(-0.9, 0.9), random(-0.47, 0.24), dir.z + random(-0.9, 0.9)).normalize();
      const wall = trace(walls, pos, ray, level ? 7 : 4);
      if (wall.obstacle || wall.ny) decal(wall, random(0.39, full ? 2.38 : 1.3), i % 2 ? wet : blood);
    }
    const sever = lethal && level === 1 && (head || shotgun);
    if (full || sever) {
      const part = (pool, shade, size, force) => {
        const p = debris(pool, pos, shade, size, force, dir);
        p.trail = 0.73;
        return p;
      };
      if (full || head) {
        const skull = part(heads, hero ? 0xffe0cc : 0xffffff, 0.16, 4.4);
        skull.vel.y = 5.5;
        if (rig) rig.face.visible = false;
      }
      if (full || !head) {
        for (let j = 0; j < (full ? 4 : 1); j++) {
          part(j > 1 ? legs : arms, 0xffffff, j > 1 ? 0.138 : 0.108, 4.3);
        }
        if (rig) rig.arms[0].visible = false;
      }
      for (let j = 0; j < (full ? 22 : 6); j++) {
        const rib = j % 4 === 0;
        const p = part(
          rib ? limbs : chunks,
          rib ? bone : j % 2 ? blood : wet,
          rib ? 0.026 : random(0.053, 0.164),
          random(1.64, 5.23)
        );
        p.scale.y *= rib ? 2.86 : random(0.64, 1.52);
      }
      if (full) {
        const torso = part(chunks, 0x66212a, 0.235, 2.5);
        torso.scale.set(0.27, 0.343, 0.158);
      }
    }
    audio.splat(full, lethal);
  }
  function update(dt, camera) {
    rings.draw(dt, p => p.scale.setScalar(CLEAR_RADIUS * (1 - p.life / p.max)));
    sparks.mesh.visible = !tuning.reducedEffects;
    sparks.draw(dt, p => {
      p.pos.addScaledVector(p.vel, dt);
      p.vel.y -= dt * 11;
    });
    stains.draw(dt, () => {});
    for (const pool of dynamic)
      pool.draw(dt, p => {
        if (pool === haze) {
          p.rot.copy(camera.quaternion);
          p.scale.addScalar(dt * p.grow);
          p.vel.multiplyScalar(1 - dt * p.drag);
        }
        if (p.bounces >= 3) return;
        p.vel.y -= dt * p.gravity;
        if (pool !== cases && pool !== drops && pool !== haze) {
          const len = p.vel.length();
          if (len > 0.01) {
            normal.copy(p.vel).multiplyScalar(1 / len);
            const h = trace(walls, p.pos, normal, len * dt);
            if (h.obstacle) {
              p.vel.reflect(normal.set(h.nx, h.ny, h.nz)).multiplyScalar(0.33);
              decal(h, 0.41, wet);
            }
          }
          if (p.trail > 0) {
            p.trail -= dt;
            if (Math.random() < dt * 22) {
              const trail = drops.add(p.pos, blood, 0.6, 0.033);
              trail.gravity = 11;
            }
          }
        }
        p.pos.addScaledVector(p.vel, dt);
        if (p.spin)
          p.rot.setFromEuler(dummy.rotation.set(p.life * p.spin, p.life * 0.7 * p.spin, p.life * p.spin * 0.5));
        if (pool === haze || p.pos.y > p.scale.x * (pool === cases ? 0.013 : 0.92)) return;
        if (pool === drops) {
          if (Math.random() < 0.2 && p.color.r > p.color.g * 3) floor(p.pos, 0.19);
          p.life = 0;
          return;
        }
        p.pos.y = pool === cases ? 0.015 : p.scale.x;
        if (!p.bounces) {
          if (pool === cases) audio.clink();
          else {
            floor(p.pos, 0.52);
            if (Math.random() < 0.09) audio.splat(false, false);
          }
        }
        p.vel.multiplyScalar(0.56);
        p.vel.y *= -0.51;
        p.bounces++;
        if (p.bounces === 3 && pool !== chunks && pool !== heads)
          p.rot.setFromEuler(dummy.rotation.set(Math.PI / 2, p.spin, 0));
      });
  }
  const clear = () => {
    for (const pool of pools) {
      pool.mesh.count = 0;
      for (const p of pool.list) p.life = 0;
    }
  };
  return { burst, impact, smoke, eject, exhaust, wave, spark, grind, update, clear };
}
