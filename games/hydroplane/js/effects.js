import * as T from '../vendor/three.module.min.js';
import { rng, surface } from './mesh.js';
import { deck, ramp, wreckRate } from './physics.js';
import { tuning } from './tuning.js';

const random = rng(460);
const mist = surface(128, 128, c => {
  for (let i = 0; i < 1600; i++) {
    const a = random() * Math.PI * 2, r = random() ** .75 * 60;
    const x = 64 + r * Math.cos(a), y = 64 + r * Math.sin(a), w = random() ** 3 * 13 + 1;
    const grad = c.createRadialGradient(x, y, 0, x, y, w);
    grad.addColorStop(0, `rgba(255,255,255,${(1-r/64) * .61})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = grad;
    c.fillRect(x - w, y - w, w * 2, w * 2);
  }
});
// One points buffer for spindrift, fine droplets, nitrous, the underwater
// bubble rings, smoke and sparks. No scene allocations in the spray loop.
export function effects(scene) {
  const size = 2350, geo = new T.BufferGeometry();
  for (const [key, count] of [['position', 3], ['params', 3], ['tint', 3]]) {
    geo.setAttribute(key, new T.BufferAttribute(new Float32Array(size * count), count).setUsage(T.DynamicDrawUsage));
  }
  const uniforms = { fog: { value: mist }, scale: { value: 480 } };
  const points = new T.Points(geo, new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 params,tint; uniform float scale; varying vec4 ink; varying float kind;
      void main(){ vec4 v=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*v;
        gl_PointSize=clamp(params.x*scale/-v.z,1.,300.); ink=vec4(tint,params.y); kind=params.z; }`,
    fragmentShader: `uniform sampler2D fog; varying vec4 ink; varying float kind;
      void main(){vec2 p=gl_PointCoord-.5; float r=length(p)*2.;
        float a=1.-smoothstep(.45,1.,r);
        if(kind<.5) a=texture2D(fog,gl_PointCoord).a;
        if(kind>1.5) a=(1.15+smoothstep(.69,.94,r)*.85-smoothstep(.02,.12,length(p+vec2(.15,.24))))*step(r,1.);
        if(kind>2.5) a=step(abs(p.x+.22*p.y),.36*(p.y+.46))*step(p.y,.48);
        gl_FragColor=vec4(ink.rgb,a*ink.a);}`,
  }));
  points.frustumCulled = false;
  points.layers.set(1);
  scene.add(points);
  const cloud = Array.from({ length: size }, () => ({ life: 0 }));
  let next = 0, emitted = 0, nitro = 0, smoke = 0;
  function add(x, y, z, vx, vy, vz, life, radius, tint, alpha, gravity = 0, kind = 0) {
    Object.assign(cloud[next], { x, y, z, vx, vy, vz, life, max: life, radius, tint, alpha, gravity, kind });
    next = (next + 1) % size;
  }
  const snow = [1, 1, 1], sea = [.68, .91, 1];
  function spray(x, z, yaw, amount, menu, power, speed) {
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    for (let i = 0; i < amount; i++) {
      const s = random() < .5 ? 1 : -1, misty = random() < .34;
      const back = random() ** .68 * 3.25 - 1.52, side = s * (1 + random() * .23);
      const plume = (back + 2.4) * .28;
      const sideSpeed = s * (1.6 + random() * 4.4), behind = menu ? 7 + random() * 13 : 9 + random() * 10 - speed;
      const vy = (misty ? 1.5 + random() * 3.7 : 1.8 + random() * 8) * plume * power * (menu && s === 1 ? .46 : 1.12);
      add(x + side * cos + back * sin, .09 + random() * .14, z - side * sin + back * cos,
        sideSpeed * cos + behind * sin, vy, behind * cos - sideSpeed * sin,
        .19 + random() * .36, misty ? .21 + random() * (menu ? .47 : .84) : .008 + random() ** 4 * .058,
        random() < .78 ? snow : sea, misty ? .39 : .96, 14, misty ? 0 : 1);
    }
  }
  function burst(s, crash) {
    for (let i = 0; i < (crash ? 140 : 480); i++) {
      const a = random() * 6.28, v = 1 + random() * (crash ? 14 : 7);
      const sparks = i % 3, small = crash || i % 2;
      add(s.x, s.y + .58, -s.d - (crash ? 1.45 : 0), v * Math.sin(a), random() * 11, v * Math.cos(a),
        .35 + random(), small ? random() * .15 + .028 : 1.3, crash ? sparks ? [1, .71, .16] : sea : snow,
        .94, 16, crash && !sparks ? 3 : small ? 1 : 0);
    }
  }
  function advance(dt) {
    let i = 0;
    const { position, params, tint } = geo.attributes;
    for (const p of cloud) {
      if (p.life <= 0) continue;
      p.life -= dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.vy -= p.gravity * dt;
      const f = Math.max(0, p.life / p.max);
      position.setXYZ(i, p.x, p.y, p.z);
      params.setXYZ(i, p.radius * (p.kind ? 1 : 1.63 - .63 * f), p.alpha * Math.min(1, f * 2), p.kind);
      tint.setXYZ(i, ...p.tint);
      i++;
    }
    geo.setDrawRange(0, i);
    position.needsUpdate = params.needsUpdate = tint.needsUpdate = true;
  }
  function clear() {
    for (const p of cloud) p.life = 0;
    emitted = nitro = smoke = 0;
    geo.setDrawRange(0, 0);
  }
  function update(dt, s, car, below, scale) {
    uniforms.scale.value = scale;
    const menu = !s;
    const rate = menu ? 2050 : s.phase === 'skim' ? 3500 : below ? 115 : 0;
    emitted += dt * rate;
    const count = Math.floor(emitted);
    emitted -= count;
    if (below) {
      for (let i = 0; i < count; i++) add(s.x + random() * 3 - 1.5, s.y + .7, -s.d + random() * 3 - 1.5,
        random() - .5, 2 + random() * 2, 0, 1.7, random() ** 2 * .15 + .02, sea, .71, 0, 2);
    } else if (count) spray(car.position.x, car.position.z, car.rotation.y, count, menu,
      menu ? .94 : 1.69 + .98 * Math.exp((s.lastSkip - s.time) * 6), s?.speed);
    if (s?.boosting) {
      nitro += dt * tuning.render.nitroPerSidePerSec;
      const jets = Math.floor(nitro);
      nitro -= jets;
      for (const side of [-1, 1]) for (let i = 0; i < jets; i++) add(s.x + side * .63, s.y + .29, -s.d + 2.24, 0, 0, 8,
        .04 + random() * .03, .32, i < jets / 2 ? [.1, .55, 1] : sea, .87);
    }
    if (s?.phase === 'wreck') {
      smoke += dt * tuning.render.smokePerSec;
      for (; smoke >= 1; smoke--) add(s.x + random() - .5, s.y + .7, -s.d,
        random() - .5, 1.5 + random() * 1.8, random(), 1.35, 1.6, [.27, .32, .4], .16);
    }
    advance(dt * (menu ? .34 : s.phase === 'wreck' ? wreckRate(s.age) : 1));
  }
  return { update, clear, burst };
}

export function release(scene, model, debris, s) {
  while (debris.length < s.parts) {
    const i = debris.length, part = model.parts[i], side = i % 2 ? 1 : -1;
    scene.attach(part);
    debris.push({ part, v: new T.Vector3(side * (3 + random() * 8), 3 + random() * 9, random() * 14 - 4),
      spin: new T.Vector3(random() * 11, 7 * side, random() * 12 - 6) });
  }
}
export function tumble(debris, s, dt) {
  const t = dt * wreckRate(s.age);
  for (const { part, v, spin } of debris) {
    const p = part.position;
    p.addScaledVector(v, t);
    v.y -= 17 * t;
    if (p.y < deck + .27) {
      p.y = deck + .27; v.y = Math.abs(v.y) * .5; spin.multiplyScalar(.77);
    }
    if (Math.abs(p.x) > 7.7) v.x = -Math.sign(p.x) * Math.abs(v.x) * .62;
    if (p.z > -s.gap - ramp) v.z = -Math.abs(v.z) * .5;
    part.rotation.x += spin.x * t; part.rotation.y += spin.y * t; part.rotation.z += spin.z * t;
  }
}
