import * as T from 'three';
import { canvas, texture, gradient, softSpot, random } from './textures.js';
import { plane, group, V } from './geometry.js';

function jet(water) {
  const c = canvas(128, 512),
    rng = random(181);
  for (let y = 0; y < 512; y++) {
    const t = y / 512,
      w = water ? 5 + 33 * t : 18 * (1 - t) + 12 * Math.sin(t * Math.PI) + 6;
    const x = 64 + (rng() - 0.5) * 5 * t;
    c.globalAlpha = Math.min(1, (1 - t) * 1.45);
    c.fillStyle = gradient(
      c,
      x - w,
      y,
      x + w,
      y,
      water
        ? [
            [0, '#ddf7ff00'],
            [0.35, '#cdf5ff70'],
            [0.5, '#ffffff'],
            [0.65, '#f2faff8f'],
            [1, '#deeeff00'],
          ]
        : [
            [0, '#ff4d0000'],
            [0.2, '#ff7020bb'],
            [0.32, '#ffc052'],
            [0.46, '#ffffff'],
            [0.54, '#ffffff'],
            [0.68, '#ffeca2'],
            [0.8, '#ff7426ae'],
            [1, '#ff2a0000'],
          ],
    );
    c.fillRect(0, y, 128, 1);
    if (water)
      for (let j = 0; j < 6; j++) {
        c.fillStyle = '#f7fcffba';
        c.fillRect(x + (rng() - 0.5) * w * 2.8, y, 1 + rng() * 2, 2 + rng() * 10);
      }
  }
  const mat = new T.MeshBasicMaterial({
    map: texture(c, true, false),
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    toneMapped: false,
    blending: water ? T.NormalBlending : T.AdditiveBlending,
  });
  const g = new T.Group();
  for (const a of [0, Math.PI / 2]) plane(g, mat, 0, -0.49, 0, 1, 1).rotation.y = a;
  return g;
}
// A continuous nozzle-aligned ribbon spans the distance between samples, even
// when a stage moves hundreds of metres per frame. One point draw adds spray.
export class Plume {
  constructor(parent) {
    this.root = group(parent);
    this.foam = jet(true);
    this.fire = jet(false);
    this.root.add(this.foam, this.fire);
    this.mist = softSpot(128, true);
    const n = (this.count = 270),
      g = new T.BufferGeometry();
    for (const [name, width] of [
      ['position', 3],
      ['life', 1],
      ['diameter', 1],
    ])
      g.setAttribute(name, new T.BufferAttribute(new Float32Array(n * width), width).setUsage(T.DynamicDrawUsage));
    this.cloud = new T.Points(
      g,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { tex: { value: this.mist }, height: { value: 800 }, tint: { value: new T.Color() } },
        vertexShader: `attribute float life,diameter;uniform float height;varying float alpha;
        void main(){vec4 p=modelViewMatrix*vec4(position,1.);alpha=life;
        gl_Position=projectionMatrix*p;gl_PointSize=clamp(height*diameter/(-p.z),1.,height*.54);}`,
        fragmentShader: `uniform vec3 tint; uniform sampler2D tex; varying float alpha;
        void main(){gl_FragColor=vec4(tint,texture2D(tex,gl_PointCoord).a*alpha);}`,
      }),
    );
    this.cloud.frustumCulled = false;
    parent.add(this.cloud);
    const strip = new T.BufferGeometry(),
      p = [],
      uv = [],
      ix = [];
    for (let i = 0; i < 68; i++) {
      p.push(0, 0, 0, 0, 0, 0);
      uv.push(0, i / 67, 1, i / 67);
      const a = i * 2;
      if (i) ix.push(a - 2, a - 1, a, a, a - 1, a + 1);
    }
    strip.setIndex(ix);
    strip.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    strip.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    this.trail = new T.Mesh(
      strip,
      new T.ShaderMaterial({
        transparent: true,
        side: T.DoubleSide,
        depthWrite: false,
        vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `varying vec2 v;void main(){float a=(1.-smoothstep(.06,.5,abs(v.x-.5)))*(1.-v.y);gl_FragColor=vec4(.956,.974,1.,a*.85);}`,
      }),
    );
    parent.add(this.trail);
    this.trail.frustumCulled = false;
    this.reset();
  }
  reset() {
    this.root.visible = this.cloud.visible = this.trail.visible = false;
    this.puffs = [];
    this.samples = [];
    this.lastAltitude = 0;
    this.lastX = 0;
  }
  burst(pos) {
    for (let i = 0; i < 74; i++)
      this.puffs.push({
        p: pos.clone(),
        v: V((Math.random() - 0.5) * 6, Math.random() * 4, (Math.random() - 0.5) * 6),
        life: 1,
        span: 0.76,
        size: 0.37,
      });
  }
  update(dt, origin, angle, mode, burning, r, speed, alt, height, x = 0, clearance = 0.36) {
    const water = mode === 'water',
      width = r * (water ? 0.68 : 1.12),
      speedFade = 1 - T.MathUtils.smoothstep(alt, 17000, 65000);
    this.root.visible = burning;
    this.foam.visible = water;
    this.fire.visible = !water;
    this.root.position.copy(origin);
    this.root.rotation.z = angle;
    const jet = r * (water ? 8 : 12) * (1 + Math.random() * 0.17);
    this.root.scale.set(width * 4, jet, width * 4);
    const shift = V(x - this.lastX, alt - this.lastAltitude, 0);
    this.lastX = x;
    this.lastAltitude = alt;
    for (const particle of this.puffs) particle.p.sub(shift);
    for (const sample of this.samples) sample.sub(shift);
    if (burning && speedFade > 0.01) {
      const direction = V(Math.sin(angle), -Math.cos(angle), 0);
      const start = origin.clone().addScaledVector(direction, jet * (water ? 0.04 : 0.7));
      this.samples.unshift(start);
      if (this.samples.length > 68) this.samples.pop();
      for (let i = 0; i < 7; i++) {
        const dist = Math.min(5, speed * dt) * (i / 7);
        const v = direction.clone().multiplyScalar((water ? 5 : 2) + Math.random() * 3);
        v.add(V(Math.random() - 0.5, water ? 0 : Math.random() * 0.65, Math.random() - 0.5));
        this.puffs.push({
          p: start
            .clone()
            .addScaledVector(direction, dist)
            .add(V((Math.random() - 0.5) * width, 0, r * (Math.random() - 0.5))),
          v,
          life: 1,
          span: (water ? 0.28 : 0.9) + Math.random() * 0.29,
          size: width * (water ? 1.65 : 2.4),
        });
      }
    } else if (speedFade <= 0.01) this.samples.length = 0;
    const n = this.puffs.length - this.count;
    if (n > 0) this.puffs.splice(0, n);
    const g = this.cloud.geometry,
      a = g.attributes,
      uniforms = this.cloud.material.uniforms;
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const s = this.puffs[i];
      s.life -= dt / s.span;
      if (s.life <= 0) {
        this.puffs.splice(i, 1);
        continue;
      }
      s.p.addScaledVector(s.v, dt);
      s.p.y = Math.max(-alt - clearance + 0.04, s.p.y);
      a.position.setXYZ(i, s.p.x, s.p.y, s.p.z);
      a.life.setX(i, s.life * 0.74 * speedFade);
      a.diameter.setX(i, s.size * (1 + (1 - s.life) * 5));
    }
    uniforms.height.value = height;
    uniforms.tint.value.setRGB(water ? 0.91 : 0.85, water ? 0.97 : 0.86, water ? 1 : 0.87);
    this.cloud.visible = !!this.puffs.length;
    g.setDrawRange(0, this.puffs.length);
    for (const attr of Object.values(a)) attr.needsUpdate = true;
    const ribbon = this.trail.geometry,
      vertices = ribbon.attributes.position;
    if (!burning) this.samples.splice(-3);
    this.trail.visible = this.samples.length > 1;
    for (let i = 0; i < this.samples.length; i++) {
      const s = this.samples[i],
        w = (0.67 + Math.random() * 0.23 + i * 0.043) * width * speedFade;
      // Span the trail normal, not world X: a horizontal burn has width too.
      const before = this.samples[i - 1] ?? origin, after = this.samples[i + 1] ?? s;
      const dx = before.x - after.x, dy = before.y - after.y;
      const scale = w / (Math.hypot(dx, dy) || 1);
      vertices.setXYZ(i * 2, s.x - dy * scale, s.y + dx * scale, s.z);
      vertices.setXYZ(i * 2 + 1, s.x + dy * scale, s.y - dx * scale, s.z);
    }
    ribbon.setDrawRange(0, Math.max(0, this.samples.length - 1) * 6);
    vertices.needsUpdate = true;
  }
}
