import * as T from '../vendor/three.module.min.js';
import { Batch, group, paint } from './geometry.js';
import { CHUNK, chunk, clamp, place, track, scatter, random, rise, sector } from './course.js';
import { alpine, SUN } from './light.js';
import { dataMap, field } from './materials.js';

const wool = 0xfff8de, nose = 0x4a3840, eye = 0x171315;
function sheep() {
  const b = new Batch(true), puff = new T.IcosahedronGeometry(1, 1);
  b.part(puff, wool, 0, 0.515, 0, 0.342, 0.334, 0.51);
  for (const d of [-1, 1]) {
    for (const z of [-0.27, 0.27]) {
      b.tube(nose, [d * 0.18, 0, z], [d * 0.18, 0.35, z], 0.041, 0.069, 5);
      b.part(puff, wool, d * 0.149, 0.503, z, 0.2, 0.296, 0.234);
    }
    b.oval(0x9c7662, d * 0.194, 0.73, -0.48, 0.207, 0.091, 0.114, [0, 0, -d * 0.33]);
    b.part(puff, eye, d * 0.118, 0.647, -0.57, 0.033, 0.033, 0.033);
  }
  b.part(puff, 0xc49d75, 0, 0.604, -0.517, 0.151, 0.18, 0.169);
  b.part(puff, nose, 0, 0.53, -0.65, 0.092, 0.075, 0.075);
  b.part(puff, wool, 0, 0.754, -0.486, 0.166, 0.111, 0.163);
  b.part(puff, wool, 0, 0.58, 0.483, 0.108, 0.119, 0.135);
  return b.geometry();
}
export function valley(scene) {
  const plain = alpine(paint(), .18, .26), crowd = [], m = new T.Object3D();
  const herd = new T.InstancedMesh(sheep(), plain, 12), feet = [];
  herd.frustumCulled = false;
  herd.instanceMatrix.setUsage(T.DynamicDrawUsage);
  herd.castShadow = herd.receiveShadow = true;
  scene.add(herd);
  const skin = 0xc47b4b;
  for (const [i, s] of [16, 18.1, 19.8, 21.4].entries()) {
    const person = group(scene), b = new Batch(true), arm = new Batch(true);
    const jersey = [0xe63112, 0x143e72, 0xfffff1, 0xffc200][i];
    person.scale.setScalar(i === 2 ? 0.7 : 1);
    for (const d of [-1, 1]) {
      b.tube(skin, [d * 0.163, 0.07, 0], [d * 0.12, 0.66, 0], 0.064, 0.091);
      b.tube(0x2d3141, [d * 0.13, 0.57, 0], [d * 0.098, 0.97, 0], 0.119, 0.14);
      b.oval(0x1a1d27, d * 0.163, 0.08, 0.037, 0.19, 0.162, 0.294);
    }
    b.tube(jersey, [0, 0.9, 0], [0, 1.43, 0], 0.212, 0.256);
    b.oval(skin, 0, 1.619, 0, 0.317, 0.431, 0.326);
    b.oval(0x32252a, 0, 1.734, -0.025, 0.342, 0.239, 0.344);
    b.oval(jersey, 0, 1.735, 0.114, 0.327, 0.046, 0.352);
    b.box(0x1f2233, 0, 1.623, 0.145, 0.284, 0.064, 0.038);
    b.tube(skin, [-0.194, 1.368, 0], [-0.349, 0.915, 0.13], 0.073, 0.052);
    b.tube(jersey, [-0.17, 1.391, 0], [-0.297, 1.143, 0.08], 0.103);
    b.build(person, plain, true);
    arm.tube(skin, [0, 0, 0], [0.173, 0.673, 0.08], 0.084, 0.043);
    arm.tube(jersey, [0, 0, 0], [0.056, 0.191, 0.026], 0.1);
    arm.oval(skin, 0.176, 0.713, 0.08, 0.128, 0.21, 0.09);
    const hand = arm.build(person, plain, true);
    hand.position.set(0.205, 1.36, 0);
    crowd.push({ person, hand, s });
  }
  return (s, time, base) => {
    feet.length = 0;
    // Spacing exceeds the visible range: one set of animated rigs suffices.
    const overlook = chunk(Math.round(s / (CHUNK * 3)) * 3);
    for (const p of crowd) {
      const at = overlook.start + p.s;
      p.person.visible = !overlook.wall && at > s - 15 && at < s + 118 && (!overlook.wood || at < overlook.bridge - 2);
      if (!p.person.visible) continue;
      const x = -2.58 + Math.sin(p.s) * 0.33;
      feet.push({ s: at, x });
      p.person.position.copy(place(at, x, -0.09, base));
      p.person.rotation.y = 1.05 - track(at).yaw;
      p.hand.rotation.z = Math.sin(time * 6 + p.s) * 0.61;
    }
    const { flock, start } = chunk(4 + 6 * Math.round((s / CHUNK - 4) / 6));
    herd.visible = !!flock.length && s > start - 112 && s < start + 44;
    if (!herd.visible) return feet;
    herd.count = flock.length;
    flock.forEach((a, i) => {
      const d = scatter(a, s);
      feet.push({ s: a.s, x: a.x+d });
      m.scale.setScalar(a.size);
      m.position.copy(place(a.s, a.x + d, -0.046 + Math.abs(d * Math.sin(7 * d)) * 0.26, base));
      m.rotation.y = Math.sign(a.x) * (1.85 - Math.abs(d) * 3.21) - track(a.s).yaw + Math.sin(a.s) * 0.57;
      m.rotation.z = 0.059 * Math.sin(a.s + time * 2.83);
      m.updateMatrix();
      herd.setMatrixAt(i, m.matrix);
    });
    herd.instanceMatrix.needsUpdate = true;
    return feet;
  };
}

// Short-range ambient contact under tyres, rock feet and poles. One draw,
// slope-aligned and fading with wheel height, independent of sun direction.
export function contacts(scene) {
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    vertexShader: `varying vec3 stamp;
      void main() {
        stamp = vec3(uv*2.-1.,instanceColor.r);
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.);
      }`,
    fragmentShader: `varying vec3 stamp;
      void main() {
        gl_FragColor=vec4(.013,.008,.018, stamp.z * (1.-smoothstep(0.,1.,length(stamp.xy))));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const stamps = new T.InstancedMesh(new T.PlaneGeometry(),material,64);
  stamps.frustumCulled = false;
  stamps.instanceMatrix.setUsage(T.DynamicDrawUsage);
  stamps.layers.enable(1);
  scene.add(stamps);
  const matrix = new T.Matrix4(), color = new T.Color();
  return (riders, base, feet) => {
    stamps.count = 0;
    function mark(s,x,w,h,alpha) {
      const p = track(s);
      if (p.gap || alpha <= 0) return;
      const slope = (rise(p,x+.1) - rise(p,x-.1)) * 5;
      const at = place(s,x,.026,base);
      matrix.set(p.rightX*w,p.rightZ*h,0,at.x, slope*w,p.grade*h,1,at.y,
        p.rightZ*w,-p.rightX*h,0,at.z, 0,0,0,1);
      stamps.setMatrixAt(stamps.count,matrix);
      stamps.setColorAt(stamps.count++,color.setScalar(alpha));
    }
    for (const r of riders) {
      const fade = clamp(1-r.air*.77);
      mark(r.s,r.x,1.15,2.5,.38*fade);
      for (const d of [-.61,.61]) mark(r.s+d,r.x,.34,.76,.76*fade);
    }
    for (const p of feet) mark(p.s,p.x,.97,1.15,.59);
    const here = sector(riders[0].s);
    for (let i = here-1; i <= here+1; i++) {
      const c = chunk(i);
      for (const [s,x] of c.rocks) mark(s,x,1.21,1.25,.78);
      for (let j = 8; j < CHUNK; j += 23) {
        const s = c.start+j, p = track(s);
        if (!p.timber && Math.abs(s-riders[0].s) < 46) {
          for (const d of [-1,1]) mark(s,d*(p.width+.41),.45,.43,.61);
        }
      }
    }
    stamps.instanceMatrix.needsUpdate = stamps.instanceColor.needsUpdate = true;
  };
}

// One dynamic buffer for suspended dust and thrown gravel, including drifts.
export function dust(scene) {
  const count = 320, rand = random(62), particles = Array.from({ length: count }, () => ({ life: 0 }));
  let cursor = 0;
  const g = new T.BufferGeometry(), xyz = new Float32Array(count * 3), data = new Float32Array(count * 3);
  g.setAttribute('position', new T.BufferAttribute(xyz, 3).setUsage(T.DynamicDrawUsage));
  g.setAttribute('puff', new T.BufferAttribute(data, 3).setUsage(T.DynamicDrawUsage));
  const grain = field(64, 64, 82), motes = new Uint8Array(grain.length * 4);
  for (let i = 0; i < grain.length; ++i) motes[i*4] = 128 + 126 * grain[i];
  const m = new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { scale: { value: 1 }, sun: { value: SUN }, grit: { value: dataMap(motes, 64, 64) } },
    vertexShader: `attribute vec3 puff; varying vec3 v; uniform float scale;
      varying float scatter; uniform vec3 sun;
      void main(){ v=puff; vec4 p=modelViewMatrix*vec4(position,1.);
        scatter=pow(max(0.,dot(normalize(p.xyz),mat3(viewMatrix)*sun)),3.);
        gl_Position=projectionMatrix*p; gl_PointSize=min(440.,puff.x*scale/max(0.3,-p.z)); }`,
    fragmentShader: `varying vec3 v; varying float scatter; uniform sampler2D grit;
      void main(){ vec2 q=gl_PointCoord*2.-1.; float d=dot(q,q);
        float n=texture2D(grit,gl_PointCoord+v.z).r;
        float a=1.-smoothstep(0.,1.,d); if(v.z<0.) a=1.-smoothstep(.45,.54,d);
        vec3 color=mix(vec3(.52,.26,.08),vec3(.98,.68,.34),max(0.,v.z));
        if(v.z>=0.) {
          color += vec3(2.4,1.27,.46)*scatter*(.6+d);
          a *= .25 + .91*n;
        } else color *= .26;
        gl_FragColor=vec4(color, a*a*v.y);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  g.setDrawRange(0, 0);
  const cloud = new T.Points(g, m);
  cloud.frustumCulled = false;
  cloud.renderOrder = 3;
  scene.add(cloud);
  function spawn(r, stamp, burst) {
    const a = particles[cursor++ % count];
    const age = stamp ? rand() : 0;
    const s = r.s - age * 3.7 + (burst ? 0.76 : -0.74);
    a.p = place(s, r.x + (rand() - 0.5) * (burst ? 1.23 : 0.29), 0.09);
    a.rock = rand() < 0.21;
    a.vx = (rand() - 0.5) * (burst ? 7 : 1.15) - r.lean * (r.drift ? 3.7 : 1.2);
    a.vy = 0.36 + rand() * (a.rock ? 4.4 : burst ? 2.9 : 1.4);
    a.p.x += age * a.vx; a.p.y += age * a.vy;
    a.life = (1 - age) * (0.4 + rand() * 0.49);
    a.size = rand(); a.strength = burst ? 1 : r.dust;
  }
  return function update(riders, dt, scale, title, base) {
    if (title) {
      if (!g.drawRange.count) for (let i = 0; i < 92; ++i) spawn(riders[0], true);
    } else for (const r of riders) {
      if (r.burst) for (let i = 0; i < 28; i++) spawn(r, false, true);
      if (r.dust && !r.air && !r.crash) {
        const rate = dt * (21 + r.dust * 65);
        for (let i = rand(); i < rate; ++i) spawn(r, false);
      }
    }
    let i = 0;
    for (const a of particles) {
      if (a.life <= 0 || (a.life -= dt) <= 0) continue;
      a.p.x += a.vx * dt; a.p.y += a.vy * dt;
      if (a.rock) a.vy -= 9.81 * dt;
      const { p, rock, life, size, strength } = a;
      xyz[3 * i] = p.x; xyz[3 * i + 1] = p.y - base.y; xyz[3 * i + 2] = p.z - base.z;
      data[3 * i] = rock ? 0.066 * size : (1.2 + size - life * 1.21) * (0.35 + strength) * (title ? .7 : 1);
      data[3 * i + 1] = rock ? 0.89 : clamp(life * (title ? .29 : .83)) * (strength * 0.72 + 0.24);
      data[3 * i + 2] = rock ? -0.68 : size;
      i++;
    }
    g.attributes.position.needsUpdate = g.attributes.puff.needsUpdate = true;
    g.setDrawRange(0, i);
    m.uniforms.scale.value = scale;
  };
}
