import * as THREE from 'three';
import { T, QUALITY, clamp, dist, ease, wrap } from './tuning.js';
import { bake } from './bake.js';
import { Batches } from './batch.js';
import * as shader from './shaders.js';
import { town, tumble } from './town.js';
import { raccoon, vehicle, walker } from './cast.js';
import { floor, obstruction } from './world.js';

const half = Math.PI / 2,
  mint = 0x26ffce,
  gold = 0xffb51d;
const uniform = (value) => ({ value });
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const col = (a, b, f) => V(...a).lerp(V(...b), f);
function pass(fragmentShader, uniforms, defines = {}, toneMapped = false) {
  return new THREE.ShaderMaterial({
    vertexShader: shader.quadVertex,
    fragmentShader,
    uniforms,
    defines,
    depthWrite: false,
    depthTest: false,
    toneMapped,
  });
}
// Half-float HDR where renderable, with an RGBA8 fallback. The main depth
// texture is shared by obscurance and lens passes. No additional scene draws
// for normals or glow isolation. The small planar mirror skips the road itself.
class Pipeline {
  constructor(canvas, scene, u) {
    const renderer = (this.gl = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
    }));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.16;
    renderer.info.autoReset = false;
    const type = renderer.extensions.has('EXT_color_buffer_float') ? THREE.HalfFloatType : THREE.UnsignedByteType;
    const target = (depthBuffer = false, format = type) => new THREE.WebGLRenderTarget(1, 1, { depthBuffer, type: format });
    this.main = target(true);
    this.main.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
    this.a = target();
    this.b = target();
    this.ao = target(false, THREE.UnsignedByteType);
    this.mirror = target(true);
    this.mirrorCamera = new THREE.PerspectiveCamera();
    this.quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.u = {
      ...u,
      mirror: uniform(this.mirror.texture),
      resolution: uniform(new THREE.Vector2()),
      reflected: uniform(false),
      image: uniform(this.main.texture),
      glow: uniform(this.b.texture),
      ao: uniform(this.ao.texture),
      depthMap: uniform(this.main.depthTexture),
      pixel: uniform(new THREE.Vector2()),
      invProj: uniform(new THREE.Matrix4()),
      direction: uniform(new THREE.Vector2()),
      bright: uniform(true),
      velocity: uniform(new THREE.Vector2()),
      bloom: uniform(0.24),
      focus: uniform(0),
      exhaust: uniform(0),
    };
    this.blur = pass(shader.blurFragment, this.u);
    this.qualityPasses = [false, true].map((mobile) => ({
      occlusion: pass(shader.aoFragment, this.u, { SAMPLES: mobile ? 4 : 9 }),
      final: pass(shader.finalFragment, this.u, mobile ? { MOBILE: 1 } : {}, true),
    }));
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.blur);
    this.quad.frustumCulled = false;
    this.road = new THREE.Mesh(
      new THREE.PlaneGeometry(384, 384),
      new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: shader.streetVertex, fragmentShader: shader.streetFragment })
    );
    this.road.rotation.x = -half;
    scene.add(this.road);
    this.frame = 0;
  }
  size(width, height, quality, scale) {
    const mobile = quality === 'Mobile-60',
      q = QUALITY[quality],
      dpr = Math.min(window.devicePixelRatio || 1, q.dprMax) * scale;
    const x = Math.max(1, Math.floor(width * dpr)),
      y = Math.max(1, Math.floor(height * dpr));
    this.gl.setSize(x, y, false);
    this.main.setSize(x, y);
    for (const [target, divisor] of [
      [this.a, q.bloomDivisor],
      [this.b, q.bloomDivisor],
      [this.mirror, mobile ? 65536 : 3],
      [this.ao, q.aoDivisor],
    ])
      target.setSize(Math.max(1, Math.floor(x / divisor)), Math.max(1, Math.floor(y / divisor)));
    this.u.resolution.value.set(x, y);
    this.u.pixel.value.set(1 / x, 1 / y);
    this.u.farM.value = q.farM;
    this.u.reflected.value = !mobile;
    this.passes = this.qualityPasses[+mobile];
    this.q = q;
    this.frame = 0;
  }
  draw(scene, camera, aim, lens, settings) {
    const { gl, u, q, main, passes } = this;
    gl.info.reset();
    if (q.reflectionFrames && this.frame++ % q.reflectionFrames === 0) {
      const m = this.mirrorCamera;
      m.copy(camera);
      m.position.y *= -1;
      m.lookAt(aim.x, -aim.y, aim.z);
      this.road.visible = false;
      gl.setRenderTarget(this.mirror);
      gl.render(scene, m);
      this.road.visible = true;
    }
    gl.setRenderTarget(main);
    gl.render(scene, camera);
    const blit = (target, material) => {
      gl.setRenderTarget(target);
      this.quad.material = material;
      gl.render(this.quad, this.quadCamera);
    };
    u.invProj.value.copy(camera.projectionMatrixInverse);
    blit(this.ao, passes.occlusion);
    u.image.value = main.texture;
    u.bright.value = true;
    u.direction.value.set(1 / this.a.width, 0);
    blit(this.a, this.blur);
    u.image.value = this.a.texture;
    u.bright.value = false;
    u.direction.value.set(0, 1 / this.b.height);
    blit(this.b, this.blur);
    u.image.value = main.texture;
    u.velocity.value.set(lens.blur, lens.blur);
    u.focus.value = lens.focus;
    u.exhaust.value = lens.exhaust;
    u.bloom.value = settings.glow ? 0.23 : 0;
    blit(null, passes.final);
  }
}

export class View {
  particles = [];
  tumbles = new Map();
  scale = 1;
  sampleSec = 0;
  frames = 0;
  lift = 0;
  entrance = 0;
  constructor(canvas, settings) {
    const scene = (this.scene = new THREE.Scene()),
      b = bake();
    this.settings = settings;
    const u = (this.u = {
      t: uniform(0),
      night: uniform(0),
      sun: uniform(V(0, 1, 0)),
      keyLight: uniform(V(1, 1, 1)),
      haze: uniform(V(1, 1, 1)),
      zenith: uniform(V(0, 0, 1)),
      noiseMap: uniform(b.noise),
      chart: uniform(b.lightmaps),
      atlas: uniform(b.signs),
      farM: uniform(100),
    });
    this.pipe = new Pipeline(canvas, scene, u);
    this.camera = new THREE.PerspectiveCamera(T.fovDeg, 1, 0.056, 265);
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(1, 32, 16),
      new THREE.ShaderMaterial({
        uniforms: u,
        side: THREE.BackSide,
        depthWrite: false,
        vertexShader: shader.skyVertex,
        fragmentShader: shader.skyFragment,
      })
    );
    sky.frustumCulled = false;
    sky.renderOrder = -1;
    scene.add(sky);
    this.batch = new Batches(scene, u);
    this.track = V(0, 0, 0);
    this.lead = V(0, 0, 0);
    this.resize();
  }
  resize() {
    this.w = innerWidth;
    this.h = innerHeight;
    this.camera.aspect = this.w / this.h;
    this.pipe.size(this.w, this.h, this.settings.quality, this.scale);
  }
  adapt(dt) {
    if (dt <= 0 || dt > 1) return;
    this.frames++;
    this.sampleSec += dt;
    if (this.sampleSec < T.adaptWindowSec) return;
    const ms = (this.sampleSec * 1000) / this.frames;
    this.frames = this.sampleSec = 0;
    const next = clamp(
      this.scale + (ms > T.frameTargetMs * 1.26 ? -0.14 : ms < T.frameTargetMs * 1.04 ? 0.07 : 0),
      T.minScaleRatio,
      1
    );
    if (next !== this.scale) {
      this.scale = next;
      this.resize();
    }
  }
  burst(type, o) {
    if (!o) return;
    const food = ['tip', 'scatter', 'passed'].includes(type),
      n = type === 'passed' ? 32 : food ? 12 : type === 'step' ? 1 : 5;
    if (food && o.kind && !['picnic', 'dumpster'].includes(o.kind)) this.tumbles.set(o.id, { o, age: 0 });
    for (let i = 0; i < n; i++) {
      if (this.particles.length >= T.particleCapCount) this.particles.shift();
      const a = i * 2.4 + Math.random(),
        r = 1.5 + Math.random() * 3.5;
      this.particles.push({
        x: o.x,
        y: food ? 0.98 : o.y + 0.06,
        z: o.z,
        dx: Math.sin(a) * r,
        dz: Math.cos(a) * r,
        dy: food ? 3 + Math.random() * 3.7 : 1.42,
        age: 0,
        duration: food ? T.pickupsSec : T.dustSec,
        food,
        colour: food ? [gold, 0xff5437, mint, 0xffdd88][i % 4] : 0xabb4cd,
      });
    }
  }
  effects(dt, p) {
    const g = this.batch.pen;
    for (const [id, m] of this.tumbles) {
      m.age += dt;
      const u = m.age / T.pickupsSec;
      if (u > 1) {
        this.tumbles.delete(id);
        continue;
      }
      const { o } = m;
      tumble(
        g.child(
          o.x + 0.37 * u,
          0.17 + 4 * u * (1 - u) + u * 0.23,
          o.z,
          -o.yaw,
          u * 6.28,
          u * half,
          o.kind === 'bin' ? 1 : 1 - u
        ),
        o
      );
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const v = this.particles[i];
      v.age += dt;
      const f = v.age / v.duration;
      if (f >= 1) {
        this.particles.splice(i, 1);
        continue;
      }
      v.x += v.dx * dt;
      v.z += v.dz * dt;
      v.y += v.dy * dt;
      v.dy -= dt * 13;
      const k = v.food ? Math.pow(f, 3) : 0,
        s = v.food ? 0.155 : 0.09 * (1 - f);
      g.put(
        'leaf',
        v.x + (p.x - v.x) * k,
        v.y + (p.y + 0.7 - v.y) * k,
        v.z + (p.z - v.z) * k,
        s,
        s * 0.77,
        s,
        v.colour,
        0,
        v.food ? 1.59 : 0.3,
        f * 5,
        f * 7
      );
    }
  }
  follow(game, p, t, dt, menu, pitch) {
    const { camera, track, lead, settings } = this,
      a = camera.aspect,
      portrait = a < 0.82;
    const intro = menu ? 1 : settings.motion ? this.entrance / T.entranceSec : 0;
    const target = game.target,
      reveal = settings.motion ? Math.sin((Math.PI * game.reveal) / T.revealSec) : 0;
    const kick = clamp(p.speed / T.lensKickMps, 0, 1);
    const height = p.ride === 4 ? 1.5 : p.ride === 3 ? 0.6 : 0;
    const shake = settings.shake * T.shakeM * game.trauma ** 2;
    if (menu || Math.hypot(track.x - p.x, track.z - p.z) > 8) {
      track.set(p.x, p.y, p.z);
      lead.set(0, 0, 0);
    }
    const smooth = ease(dt, T.cameraFollowLagSec);
    track.x += (p.x - track.x) * smooth;
    track.z += (p.z - track.z) * smooth;
    track.y += (p.y * (p.ground ? 1 : 0.58) - track.y) * ease(dt, T.liftLagSec);
    lead.lerp(V(p.vx * T.leadSec, 0, p.vz * T.leadSec), ease(dt, T.lookAheadSec));
    let yaw = game.orbit;
    if (reveal && target) yaw += wrap(Math.atan2(target.x - p.x, p.z - target.z) - yaw) * reveal * 0.28;
    const range = T.cameraDistanceM + height * 2 + (portrait ? 1.36 : 0) + kick + reveal * 0.68;
    const tilt = clamp(T.cameraPitchRad + pitch, 0.02, 1.05);
    const goal = V(track.x, track.y + 0.98 + height, track.z).add(lead);
    const end = V(track.x - Math.sin(yaw) * range, goal.y + Math.tan(tilt) * range, track.z + Math.cos(yaw) * range);
    const boom = obstruction(p, end, game.stream.walls, 0.19);
    if (boom < 1) {
      end.lerp(V(p.x, p.y + 1, p.z), 1 - Math.max(0.08, boom - 0.04));
      end.y += 1.05 * (1 - boom);
      goal.y -= 0.22;
    }
    end.x += shake * Math.sin(t * 97);
    end.y += shake * Math.sin(t * 78);
    this.titlePose = {
      ...p,
      x: 2.73,
      y: 0,
      z: 24.6,
      yaw: -2.81,
      tail: -2.81,
      speed: 0,
      stride: 0,
      ride: 0,
      ground: true,
      idle: 0,
    };
    if (intro > 0) {
      const shift = portrait ? 0.17 : Math.min(1.36, 1.34 * a * 0.55),
        range = portrait ? 4.12 : 2.96;
      const close = V(2.73 - shift, 0.898 + 0.033 * Math.sin(t * 1.23), 24.6 + range);
      const point = V(2.73 - shift + 0.063, 0.91 + (portrait ? 0.31 : 0), 24.6);
      end.lerp(close, intro);
      goal.lerp(point, intro);
    }
    this.entrance = Math.max(0, this.entrance - dt);
    const fov = T.fovDeg + (settings.motion ? kick * T.speedFovDeg : 0);
    camera.fov = fov + ((portrait ? 54 : 48) - fov) * intro;
    camera.updateProjectionMatrix();
    this.aim = goal;
    this.eye = end;
    const dx = goal.x - end.x,
      dz = end.z - goal.z,
      angle = Math.atan2(dx, dz);
    const ox = game.stream.i * T.blockM,
      oz = game.stream.j * T.blockM;
    this.ox = ox;
    this.oz = oz;
    this.batch.start(ox, oz);
    camera.position.set(end.x - ox, end.y, end.z - oz);
    goal.x -= ox;
    goal.z -= oz;
    camera.lookAt(goal);
    return { ...end, sin: Math.sin(angle), cos: Math.cos(angle), tan: Math.tan((camera.fov * Math.PI) / 360) * a * 1.28 };
  }
  project(o, y) {
    const v = V(o.x - this.ox, y, o.z - this.oz).project(this.camera);
    return { x: (v.x + 1) * 0.5 * this.w, y: (1 - v.y) * 0.5 * this.h, visible: v.z <= 1 && v.z >= -1 };
  }
  draw(game, t, dt, menu, pitch, blend) {
    const { scene, camera, u, pipe, batch, settings } = this,
      g = batch.pen;
    const p = { ...game.p };
    if (T.interpolateOn) for (const k of ['x', 'y', 'z']) p[k] = game.prev[k] + (p[k] - game.prev[k]) * blend;
    const cam = this.follow(game, p, t, dt, menu, pitch);
    const day = menu ? 0 : (game.daySec ?? game.time),
      phase = (day / T.daySec) % 1,
      night = 0.5 - 0.5 * Math.cos(phase * Math.PI * 2);
    u.night.value = night;
    u.t.value = t;
    u.sun.value.set(0.14 + 0.3 * Math.sin(phase * Math.PI * 2), 0.174 + 0.245 * night, -1).normalize();
    u.haze.value = col([1.55, 0.492, 0.23], [0.118, 0.11, 0.28], night);
    u.zenith.value = col([0.114, 0.083, 0.327], [0.008, 0.012, 0.064], night);
    u.keyLight.value = col([1.53, 0.658, 0.361], [0.21, 0.358, 0.69], night);
    const drawPlayer = (body, id, close = false) => {
      const root = g.child(body.x, body.y, body.z, -body.yaw),
        ride = body.ride;
      const crad = ride === 4 ? 3.1 : 1.37;
      g.disc(body.x, floor(body) + 0.043, body.z, crad, crad * (ride ? 1.68 : 0.72), 0x07051c, 0.95);
      g.disc(body.x - 0.33, floor(body) + 0.036, body.z + 1.15, crad, crad * 3, 0x151027, 0.54, -0.21);
      if (ride) {
        const deck = body.flip
          ? root.child(0, 0.09 * Math.sin(Math.PI * body.flip), 0, 0, 0, T.trickSpinRad * body.flip)
          : root;
        vehicle(deck, ride, t, body.stride);
        if (body.burst > 0) root.disc(0, 0.049, 1.12, 1.2, 3.4, mint, 0.61);
        if (body.skid > 0)
          for (const side of [-1, 1])
            root.put('decal', side * 0.62, 0.31, 1.41, 1.48, 1.38, 1, 0x9585ac, 12, body.skid / T.skidSec);
      }
      if (body.shield > 0) root.put('hoop', 0, 0.151, 0, 1.46, 1.46, 1.46, mint, 6, 1.5, half);
      const turn = game.grab ? clamp(wrap(Math.atan2(game.grab.x - p.x, p.z - game.grab.z) - p.yaw), -0.43, 0.43) : 0;
      raccoon(root, body, t, id, game.world.job?.carrier === id, close, turn);
    };
    const hero = menu ? this.titlePose : p;
    drawPlayer(hero, game.seat, menu);
    if (!menu) {
      for (const [id, peer] of game.peers) if (peer.pose && dist(peer.pose, p) < pipe.q.nearM) drawPlayer(peer.pose, id);
      for (const e of game.enemies) {
        if (dist(e, p) > pipe.q.nearM) continue;
        const y = floor(e),
          root = g.child(e.x, y, e.z, -e.yaw);
        root.disc(0, 0.038, 0, 1.85, e.type === 3 ? 4.2 : 1.23);
        if (e.type === 3) vehicle(root, 5, t, e.speed * t, settings.flash);
        else walker(root, t * (e.speed + 3), e.type, e.wind / T.alarmSec);
        if (e.wind > 0) g.put('hoop', e.aim.x, floor(e.aim) + 0.047, e.aim.z, 2.4, 2.4, 2.4, 0xff4523, 6, 2.1, half);
      }
      const marker = (o, colour, ground = false) => {
        if (!o || dist(o, p) > 74) return;
        const y = ground ? 0.19 : floor(o) + 1.74;
        g.put('hoop', o.x, floor(o) + 0.051, o.z, ground ? 6 : 2.9, ground ? 6 : 2.9, 2, colour, 6, 1.87, half);
        g.put('decal', o.x, 3.3, o.z, ground ? 6 : 2.61, 6.36, 1, colour, 13, 0.41, 0, -game.orbit);
        g.put('hoop', o.x, y + 0.49 + 0.137 * Math.sin(t * 3), o.z, 0.745, 0.745, 0.745, colour, 6, 3, 0, -game.orbit);
      };
      marker(game.target, game.world.job?.stage === 3 ? mint : gold, game.world.job?.stage === 3);
      marker(game.world.bag, mint);
      this.effects(dt, p);
    }
    game.tumbles = this.tumbles;
    town(batch, game, cam, pipe.q, menu ? t : day, (a, pose) => {
      if (menu && dist(pose, hero) < 7.5) return;
      const car = a.kind === 'auto';
      if (car && !menu) {
        // Traffic yields instead of disappearing through a stationary rider.
        const axis = a.axis ? 'z' : 'x',
          side = pose[axis] - p[axis];
        const clearance = p.ride === 4 ? 2.65 : 1.68;
        const longitudinal = Math.abs(a.axis ? pose.x - p.x : pose.z - p.z);
        if (Math.abs(side) < clearance && longitudinal < 10) {
          const mix = clamp((10 - longitudinal) / 6, 0, 1);
          pose[axis] += (side < 0 ? -1 : 1) * (clearance - Math.abs(side)) * mix * mix * (3 - 2 * mix);
        }
      }
      const root = g.child(pose.x, floor(pose), pose.z, -pose.yaw);
      root.disc(0, 0.037, 0, car ? 2.91 : 1.61, car ? 5.6 : 1.24);
      if (car) vehicle(root, 6, t, a.speed * t, 0, pose.style);
      else walker(root, t * 5, -1, 0, a.style);
    });
    batch.upload();
    pipe.draw(
      scene,
      camera,
      this.aim,
      {
        exhaust: p.ride >= 3 && settings.motion ? clamp(p.speed / 10, 0, 1) : 0,
        blur: p.ride && settings.motion ? clamp((p.speed - 10) / 16, 0, 1) * 0.082 : 0,
        focus: settings.motion ? Math.sin((Math.PI * game.reveal) / T.revealSec) : 0,
      },
      settings
    );
  }
}
