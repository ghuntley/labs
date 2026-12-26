import { T, canvas, mesh, orientation, random, TAU, vec } from './geometry.js';
import { AXLE, WHEEL, WATER, SPLASH, clamp, mix, ease, course, turn, waterEntry } from './course.js';
import { venue } from './venue.js';
import { tuning } from './tuning.js';
import { skater, cameraFist } from './skater.js';

// Low-frequency gradients shared by the sky and the two moving water normals.
const noise = `
  float hash(vec2 p) {
    vec3 q=fract(p.xyx*.1031);
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float noise(vec2 p) {
    vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }`;
function outdoors(scene, renderer, compact) {
  const sky = mesh(
    scene,
    new T.SphereGeometry(165, 32, 16),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 v; void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 v; ${noise}
      void main(){
        vec3 d=normalize(v); float a=max(0.,d.y);
        vec2 p=d.xz/(a+.06)*1.7;
        float cloud=noise(p)*.58+noise(p*2.7)*.27+noise(p*7.1)*.15;
        vec3 col=mix(vec3(.98,.92,.83),vec3(.044,.417,1.),smoothstep(.0,.34,a));
        col=mix(col,vec3(1.),smoothstep(.55,.74,cloud)*.92);
        col+=pow(max(0.,dot(d,normalize(vec3(-.69,.37,-.61)))),12.)*vec3(.87,.58,.32);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
    }),
    false,
  );
  const mirror = new T.PerspectiveCamera(),
    target = new T.WebGLRenderTarget(1, 1);
  const uniforms = { lake: { value: target.texture }, t: { value: 0 }, m: { value: new T.Matrix4() } };
  const water = mesh(
    scene,
    new T.PlaneGeometry(17, 55),
    new T.ShaderMaterial({
      uniforms,
      vertexShader: `uniform mat4 m; varying vec3 p; varying vec4 ref;
      void main(){vec4 v=modelMatrix*vec4(position,1.); ref=m*v; p=v.xyz; gl_Position=projectionMatrix*viewMatrix*v;}`,
      fragmentShader: `uniform sampler2D lake; uniform float t; varying vec3 p; varying vec4 ref; ${noise}
      void main(){
        vec2 st=p.xz*vec2(1.28,3.4);
        float a=noise(st+vec2(t*.52,t*.61))-.5;
        float b=noise(st*2.13+vec2(-t*.88,t*.63))-.5;
        float c=noise(st*6.33+vec2(t*.33,-t*2.35))-.5;
        vec2 uv=ref.xy/ref.w*.5+.5+vec2(a+b,b+a+c*.51)*vec2(.009,.028);
        vec3 reflected=texture2D(lake,uv).rgb;
        vec3 eye=normalize(cameraPosition-p);
        float fresnel=pow(1.-abs(eye.y),3.);
        float ripple=a*.78+b*.47+c*.33;
        float sparkle=smoothstep(.47,.76,ripple)*(.078+smoothstep(.3,.85,abs(eye.x))*.96);
        float deep=noise(p.xz*.57)+ripple*.22;
        vec3 col=vec3(.002,.024,.031)+vec3(.004,.038,.032)*deep;
        col+=reflected*vec3(.20,.31,.32)*(.25+.75*fresnel);
        col+=sparkle*vec3(1.,1.,.87)+.011*smoothstep(.13,.48,b+c);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
    }),
    false,
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, WATER, -30);
  const aim = vec(),
    last = vec();
  const intervalSec = compact ? tuning.render.compactReflectionSec : tuning.render.reflectionSec;
  let lastReflectionSec = -Infinity;
  return {
    resize(w, h) {
      const scale = (compact ? 232 : 512) / Math.max(w, h);
      target.setSize(Math.ceil(w * scale), Math.ceil(h * scale));
      lastReflectionSec = -Infinity;
    },
    render(camera, time) {
      sky.position.copy(camera.position);
      uniforms.t.value = time;
      if (time - lastReflectionSec < intervalSec && last.distanceToSquared(camera.position) < 2) return;
      lastReflectionSec = time;
      last.copy(camera.position);
      mirror.position.copy(camera.position);
      mirror.position.y = 2 * WATER - camera.position.y;
      camera.getWorldDirection(aim);
      aim.y *= -1;
      mirror.lookAt(aim.add(mirror.position));
      mirror.updateMatrixWorld();
      mirror.projectionMatrix.copy(camera.projectionMatrix);
      uniforms.m.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse);
      water.visible = false;
      renderer.setRenderTarget(target);
      renderer.render(scene, mirror);
      renderer.setRenderTarget(null);
      water.visible = true;
    },
  };
}
// The water burst is a function of pose age, not an unreliable network event.
function spray(scene) {
  const rand = random(951),
    count = 154;
  const drops = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), new T.MeshBasicMaterial(), count);
  const ring = mesh(
    scene,
    new T.RingGeometry(0.925, 1, 48),
    new T.MeshBasicMaterial({ color: 0xbafaff, transparent: true }),
    false,
  );
  ring.rotation.x = -Math.PI / 2;
  const motion = Array.from({ length: count }, (_, i) => {
    drops.setColorAt(i, new T.Color([0xefffff, 0x91ebfb, 0x45c4df, 0xffffff][i % 4]));
    const a = rand() * TAU,
      d = 0.32 + rand() * 2.46;
    return { x: Math.cos(a) * d, z: Math.sin(a) * d, v: 3 + rand() * 4.28, k: 0.013 + rand() ** 3 * 0.107 };
  });
  drops.frustumCulled = false;
  scene.add(drops);
  const particle = new T.Object3D();
  return r => {
    const t = r?.age - SPLASH;
    drops.visible = ring.visible = r?.state === 'fall' && t >= 0 && t < 1.14;
    if (!drops.visible) return;
    const { x, s } = waterEntry(r),
      z = -s;
    ring.position.set(x, WATER + 0.02, z);
    ring.scale.setScalar(0.18 + t * 2.38);
    ring.material.opacity = 1 - t / 1.14;
    drops.position.set(x, WATER, z);
    motion.forEach(({ x, z, v, k }, i) => {
      const y = v * t - 7.25 * t * t,
        size = k * clamp(1.35 - t * 1.45);
      particle.position.set(x * (t + 0.12), y, z * (t + 0.12));
      particle.scale.set(size, size * (1 + Math.abs(v - 14.5 * t) * 0.32), size);
      particle.rotation.set(z * 0.26, 0, -x * 0.26);
      particle.updateMatrix();
      drops.setMatrixAt(i, particle.matrix);
    });
    drops.instanceMatrix.needsUpdate = true;
  };
}
// One local draw call. Anchor the spray to the landing patch, not the
// moving skater: the next pop can happen before the last spark dies.
function wheelSparks(scene) {
  const rand = random(531), count = 48;
  const shards = new T.InstancedMesh(new T.OctahedronGeometry(), new T.MeshBasicMaterial(), count);
  shards.frustumCulled = false;
  scene.add(shards);
  const particle = new T.Object3D(), tint = new T.Color();
  const paths = Array.from({ length: count }, () => ({
    spread: 0.35 + rand() * 0.88, lift: 0.15 + rand() * 0.54, scatter: rand() - 0.6, size: 0.018 + rand() * 0.021,
  }));
  let last;
  return r => {
    const hit = r?.landing, win = r?.state === 'win';
    const t = hit ? (r.time - hit.time + r.age) / (win ? 0.8 : 0.34) : 1;
    shards.visible = t < 1;
    if (!shards.visible) return;
    if (last !== hit) {
      last = hit;
      const p = course[r.count];
      shards.position.set(hit.x, hit.y + 0.04, -hit.s);
      shards.quaternion.copy(orientation(p));
      shards.rotateY(-turn(p, r));
      shards.count = win ? count : (r.perfect ? 22 : 14) + r.streak;
      const colors = win ? [0xff3386, 0xffffff, 0xd9ff15, 0x45ffff] :
        hit.grade === 'edge' ? [0xff7632, 0xffd146] : [0xffffff, r.perfect ? 0xd9ff15 : 0x6fffff];
      for (let i = 0; i < shards.count; i++) shards.setColorAt(i, tint.set(colors[i % colors.length]));
      shards.instanceColor.needsUpdate = true;
    }
    const power = win ? 2.6 : 0.86 + r.streak * 0.06;
    for (let i = 0; i < shards.count; i++) {
      const { spread, lift, scatter, size } = paths[i];
      const side = i % 2 ? 1 : -1, k = size * (1 - t * t) * (win ? 1.6 : 1);
      particle.position.set(
        side * (WHEEL + spread * t * power),
        4 * lift * t * (1 - t) * power,
        (i % 4 < 2 ? AXLE : -AXLE) + scatter * t * power,
      );
      particle.rotation.set(scatter, 0, -side * (0.5 + t * 1.8));
      particle.scale.set(k, k * 4.4, k);
      particle.updateMatrix();
      shards.setMatrixAt(i, particle.matrix);
    }
    shards.instanceMatrix.needsUpdate = true;
  };
}
const shadeMap = canvas(64, 64, c => {
  const gradient = c.createRadialGradient(32, 32, 1, 32, 32, 32);
  gradient.addColorStop(0, '#151028a0');
  gradient.addColorStop(1, '#15102800');
  c.fillStyle = gradient;
  c.fillRect(0, 0, 64, 64);
});
function player(scene) {
  const burst = spray(scene);
  const shade = mesh(
    scene,
    new T.PlaneGeometry(0.64, 1.43),
    new T.MeshBasicMaterial({ map: shadeMap, transparent: true, depthWrite: false }),
    false,
  );
  const flat = new T.Quaternion().setFromAxisAngle(vec(1, 0, 0), -Math.PI / 2);
  let model;
  return (pose, t, preview, reducedMotion) => {
    if (pose && model?.style !== pose.style) {
      model?.node.removeFromParent();
      model = skater(scene, pose.style);
    }
    if (model) model.node.visible = !!pose;
    if (pose) model.pose(pose, t, preview);
    shade.visible = pose?.state === 'roll' || pose?.state === 'ready';
    if (shade.visible) {
      shade.position.copy(model.node.position);
      shade.position.y += 0.009;
      shade.quaternion.copy(model.node.quaternion).multiply(flat);
    }
    burst(reducedMotion ? null : pose);
  };
}
export class View {
  constructor(canvas, logo) {
    const renderer = (this.renderer = new T.WebGLRenderer({
      canvas,
      alpha: false,
      antialias: devicePixelRatio < 1.6,
      powerPreference: 'high-performance',
    }));
    const gl = renderer.getContext(),
      ext = gl.getExtension('WEBGL_debug_renderer_info');
    const compact = (this.compact =
      ext && /swiftshader|llvmpipe|software/i.test(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)));
    this.scene = new T.Scene();
    this.camera = new T.PerspectiveCamera(60, 1, 0.071, 229);
    const scene = this.scene;
    scene.fog = new T.FogExp2(0xc6e4f7, 0.0107);
    const sun = (this.sun = new T.DirectionalLight(0xffebcb, 2.35));
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(compact ? 768 : 1536);
    Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 68 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias = 0.013;
    sun.shadow.bias = -0.00024;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    const fill = new T.HemisphereLight(0xfff9ff, 0xa4b0ee, 1.72);
    scene.add(sun, sun.target, fill);
    this.inside = outdoors(scene, renderer, compact);
    this.event = venue(scene, logo);
    this.hero = player(scene);
    this.sparks = wheelSparks(scene);
    this.reducedMotion = false;
    this.others = [];
    this.fist = cameraFist(scene);
    this.quality = 1;
    this.sampleSec = this.slowSec = 0;
    this.heading = 0;
    this.at = 0;
    this.resize();
  }
  resize() {
    const w = Math.max(innerWidth, 1),
      h = Math.max(innerHeight, 1);
    const ratio = Math.min(devicePixelRatio, 2, Math.sqrt((this.compact ? 740000 : 1600000) / w / h)) * this.quality;
    this.camera.aspect = w / h;
    this.renderer.setSize(Math.round(w * ratio), Math.round(h * ratio), false);
    this.inside.resize(w, h);
  }
  adapt(dt) {
    const budget = tuning.render;
    this.sampleSec += dt;
    if (dt > budget.slowDrawSec) this.slowSec += dt;
    if (this.sampleSec < budget.qualityWindowSec) return;
    const slowRatio = this.slowSec / this.sampleSec;
    const q = slowRatio > budget.reduceAtRatio
      ? Math.max(budget.minimumRatio, this.quality - budget.downStepRatio)
      : slowRatio < budget.raiseAtRatio ? Math.min(1, this.quality + budget.upStepRatio) : this.quality;
    this.sampleSec = this.slowSec = 0;
    if (this.quality !== q) {
      this.quality = q;
      this.resize();
    }
  }
  frame(me, peers, t, title) {
    const { camera, renderer, scene, sun, fist, reducedMotion } = this;
    const ambientSec = reducedMotion ? 0 : t;
    const portrait = camera.aspect < 0.95,
      win = me.state === 'win',
      fall = me.state === 'fall';
    const r = title ? { ...me, s: 5.25, x: 0.22 } : me;
    const cut = !reducedMotion && win && r.age > 0.92;
    const sway = Math.sin(ambientSec * 0.56);
    fist.visible = cut;
    if (title) {
      camera.fov = portrait ? (innerHeight < 700 ? 68 : 64) : 48;
      this.heading = 0;
      camera.position.set(
        portrait ? -0.82 : -0.74,
        portrait ? 2.06 : 1.47,
        -r.s + (portrait ? 3.24 : 3.54) + sway * 0.058,
      );
      camera.lookAt(
        portrait ? 0.36 : -1.39 + clamp(1.7 - camera.aspect) * 1.23,
        portrait ? 0.82 : 0.56,
        -r.s - (portrait ? 0.64 : 2.1),
      );
    } else if (cut) {
      const bump = ease((r.age - 1.2) * 3.3) * (1 - ease((r.age - 1.75) * 2.4));
      const x = r.x - 0.34,
        z = -r.s - 2.3;
      camera.fov = portrait ? 61 : 46;
      camera.position.set(x + 0.31, 1.39, z - (portrait ? 1.71 : 1.68) - 0.08 * bump);
      camera.lookAt(x, 1.24, z);
      fist.position.set(x + 0.67 - 0.46 * bump, 0.67 + 0.63 * bump, z - 0.96 + 0.14 * bump);
      fist.rotation.set(0.69, 0, 0.64);
    } else {
      // Look into the rider's carve, not toward the next landing.
      const aim = r.vx * 0.16;
      this.heading = reducedMotion ? 0 : mix(this.heading, aim, r.s ? 1 - Math.exp(-8 * (t - this.at)) : 1);
      const to = this.heading;
      const dip = fall && !reducedMotion ? ease(r.age * 1.55) : 0,
        entry = fall ? waterEntry(r) : r;
      const zoom = reducedMotion ? 0 : ease((r.s - 29) / 24);
      const pop = r.state === 'air' ? 1 - ease(r.air * 4) : 0;
      const kick = win ? 4 : r.perfect ? 2.5 : r.streak ? 1.5 : -0.9;
      const rush = clamp((r.speed - 5.35) / 1.75);
      camera.fov = (portrait ? 72 : 61) - zoom * 2;
      if (!fall && !reducedMotion) camera.fov += 1.6 * (pop + rush) + kick * r.impact;
      camera.position.set(
        mix(r.x, entry.x, dip) - (portrait ? 0.32 : 0.89) - to * 0.34,
        3.42 + r.y * 0.53 + dip * 0.38 - (reducedMotion ? 0 : 0.13 * r.impact) - 0.36 * zoom,
        -mix(r.s, entry.s, dip) + (portrait ? 3.55 : 3.83) - dip * 1.51 - 0.32 * zoom,
      );
      const height = portrait ? 0.21 : innerHeight < 520 ? 0.31 : 0.56;
      camera.lookAt(
        mix(r.x + to * 0.83, entry.x, dip),
        height + r.y * 0.18 - dip * 1.15 - 0.32 * zoom,
        -mix(r.s + 2.58, entry.s, dip),
      );
      // Keep the horizon nearly level so the alternating banks read clearly.
      if (!reducedMotion) camera.rotateZ(-0.012 * r.lean + 0.041 * dip * r.lean);
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    sun.position.set(-19, 24, -r.s - 7);
    sun.target.position.set(0, 0, -r.s - 3);
    this.at = t;
    this.event(ambientSec, r.count);
    this.hero(r, ambientSec, title, reducedMotion);
    this.sparks(reducedMotion ? null : r);
    let trailing = 0;
    for (let i = 0; i < Math.max(peers.length, this.others.length); i++) {
      const peer = peers[i],
        o = peer?.pose;
      if (!this.others[i]) this.others.push(player(scene));
      // Do not occlude the player's own board at a shared start or overtake.
      const hide = !o || o.state === 'ready' || (Math.abs(o.s - r.s) < 0.76 && Math.abs(o.x - r.x) < 0.52);
      this.others[i](hide ? null : o, ambientSec, false, reducedMotion);
      if (!peer) continue;
      const pos = vec(o.x, 2.06 + o.y, -o.s).project(camera);
      const tag = peer.tag;
      const pinned =
        hide || pos.z > 1 || pos.z < 0 || Math.abs(pos.x) > 0.78 || Math.abs(pos.y) > 0.72 || o.state === 'win';
      tag.hidden = (title && pinned) || o.state === 'ready';
      if (!tag.hidden) {
        tag.classList.toggle('pinned', pinned);
        tag.style.left = pinned ? 'var(--left)' : (pos.x + 1) * 50 + '%';
        tag.style.top = pinned ? `calc(var(--top) + ${85 + 24 * trailing++}px)` : (1 - pos.y) * 50 + '%';
        tag.textContent = `${peer.name}  ${o.count}/8`;
      }
    }
    this.inside.render(camera, t);
    renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
  }
}
