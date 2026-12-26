import * as T from 'three';
import { makeEnvironment } from './textures.js';
import { group, V } from './geometry.js';
import { backyard } from './yard.js';
import { workshop, labBench } from './workshop.js';
import { buildRocket, markers } from './rocket.js';
import { skyDome } from './sky.js';
import { Plume } from './plume.js';
import { computeRocketStats } from './state.js';
import { RAIL_PITCH } from './flight.js';
import { tuning } from './tuning.js';

const clamp = T.MathUtils.clamp,
  smooth = T.MathUtils.smoothstep;
// In the two fixed-camera outdoor views the expensive foliage, sky and street
// are drawn once, then used as a slightly defocused plate behind the live pad.
function photoPlate(parent) {
  const uniforms = { photo: { value: null }, pixel: { value: new T.Vector2() } };
  const mat = new T.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms,
    vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,1.,1.);}`,
    fragmentShader: `varying vec2 v; uniform sampler2D photo;uniform vec2 pixel;
      void main(){
        vec2 d=pixel*smoothstep(.035,.438,v.y);
        vec3 col=texture2D(photo,v).rgb*4.;
        col+=2.*(texture2D(photo,v+d*vec2(.96,.28)).rgb+texture2D(photo,v-d*vec2(.96,.28)).rgb);
        col+=2.*(texture2D(photo,v+d*vec2(-.28,.96)).rgb+texture2D(photo,v-d*vec2(-.28,.96)).rgb);
        col+=texture2D(photo,v+vec2(1.5,1.5)*d).rgb+texture2D(photo,v-vec2(1.5,1.5)*d).rgb;
        col+=texture2D(photo,v+vec2(-1.5,1.5)*d).rgb+texture2D(photo,v-vec2(-1.5,1.5)*d).rgb;
        gl_FragColor=vec4(col/16.,1.);
      }`,
  });
  const plane = new T.Mesh(new T.PlaneGeometry(2, 2), mat);
  plane.frustumCulled = false;
  plane.renderOrder = -90;
  parent.add(plane);
  plane.visible = false;
  return {
    plane,
    capture(renderer, title) {
      const { width, height } = renderer.domElement;
      uniforms.photo.value?.dispose();
      const t = new T.FramebufferTexture(width, height);
      t.magFilter = t.minFilter = T.LinearFilter;
      renderer.copyFramebufferToTexture(t);
      uniforms.photo.value = t;
      uniforms.pixel.value
        .set(1 / width, 1 / height)
        .multiplyScalar((title ? 1.64 : 1.02) * Math.min(1.7, height / 800));
    },
  };
}
export class RocketScene {
  constructor(canvas, pip) {
    this.canvas = canvas;
    this.pip = pip;
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    const renderer = this.renderer;
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    this.mobile = matchMedia('(pointer:coarse)').matches || Math.min(innerWidth, innerHeight) < 550;
    this.scene = new T.Scene();
    this.scene.environment = makeEnvironment(renderer);
    this.camera = new T.PerspectiveCamera(47, 1, 0.18, 2300);
    this.pipCam = new T.PerspectiveCamera(69, 1, 0.077, 2300);
    this.hemi = new T.HemisphereLight(0xe0efff, 0xe4c989, 1.23);
    this.sun = new T.DirectionalLight(0xfff2d6, 3.38);
    this.sun.position.set(-11, 14, 7);
    this.key = new T.SpotLight(0xffe1b6, 10.6, 5, 0.98, 0.92, 2);
    this.key.position.set(-0.46, 1.87, 0.56);
    this.key.target.position.set(0, 0.51, -0.34);
    this.rim = new T.PointLight(0xc1e1ff, 0.67, 3.26, 2);
    this.rim.position.set(1.1, 1.42, -0.44);
    this.scene.add(this.hemi, this.sun, this.key, this.key.target, this.rim);
    for (const light of [this.sun, this.key]) {
      const n = this.mobile ? 1024 : 2048;
      light.shadow.mapSize.set(n, n);
      light.castShadow = true;
      light.shadow.bias = -0.00023;
      light.shadow.normalBias = light === this.sun ? 0.009 : 0.003;
    }
    Object.assign(this.sun.shadow.camera, { near: 1, far: 54, top: 10, bottom: -10, left: -10, right: 10 });
    this.sun.shadow.camera.updateProjectionMatrix();
    this.key.shadow.camera.near = 0.08;
    this.yardGroup = group(this.scene);
    this.yard = backyard(this.yardGroup, this.mobile);
    this.sky = group(this.scene);
    this.atmosphere = skyDome(this.sky);
    this.shop = group(this.scene);
    this.lab = group(this.scene);
    this.photo = photoPlate(this.scene);
    this.rocketGroup = group(this.scene);
    this.markerGroup = group(this.scene);
    this.placeMarkers = markers(this.markerGroup);
    this.plume = new Plume(this.scene);
    this.showCM = this.showCP = true;
    this.yaw = 0;
    this.pitch = 0.155;
    this.time = 0;
    this.pumpTime = -10;
    this.bindInput();
    this.mode = 'title';
    this.onResize();
    this.setMode('title');
    window.addEventListener('resize', () => this.onResize());
  }
  onResize() {
    this.w = innerWidth;
    this.h = innerHeight;
    this.aspect = this.w / this.h;
    const dpr = Math.min(window.devicePixelRatio || 1, this.mobile ? 1.5 : 2, Math.sqrt(2300000 / (this.w * this.h)));
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(this.w, this.h, false);
    this.layout();
  }
  layout() {
    const { w, h, camera, aspect } = this,
      portrait = aspect < 0.98;
    let cx = 0.5,
      cy = 0.5,
      fov = 46;
    if (this.mode === 'title') {
      cx = portrait ? 0.671 : 0.675;
      cy = portrait ? 0.505 : 0.466;
      fov = portrait ? 52 : 45;
    } else if (this.mode === 'workshop') {
      const drawer = document.getElementById('ws-drawer').getBoundingClientRect();
      const hub = document.getElementById('hub-bar').getBoundingClientRect();
      const side = drawer.width > 0 && drawer.width < w * 0.62;
      const top = document.getElementById('top-hud').getBoundingClientRect().bottom;
      const bottom = side ? hub.top : drawer.top - 39;
      cx = side ? (drawer.left + Math.min(125, w * 0.11)) / (w * 2) : 0.5;
      cy = side ? (bottom + top * 0.65) / (2 * h) : (bottom + top + 55) / (2 * h);
      this.wsDistance = 1.96 / Math.max(0.45, (bottom - top - (side ? 0 : 55)) / h);
      fov = 44;
    } else if (this.mode === 'pad') {
      const card = document.querySelector('.pad-controls').getBoundingClientRect();
      const side = card.left > w * 0.55;
      cx = 0.407;
      cy = 0.437;
      fov = 48;
      this.padDistance = 2.86;
      if (!side) {
        // Frame the entire tilted rail and tripod between the wind readout
        // and the pump/ignition card, accounting for both safe areas.
        const top = document.querySelector('.pad-top-bar').getBoundingClientRect().bottom;
        cy = (card.top + top) / (2 * h);
        const span = Math.max(120, card.top - top) / h;
        this.padDistance = Math.max(3.55, 2.08 / (2 * Math.tan(T.MathUtils.degToRad(fov / 2)) * span));
      }
    } else if (this.mode === 'flight') {
      // Frame the ship between the top instruments and navball, even in
      // landscape with a home indicator or portrait with the PiP enabled.
      const left = document.querySelector('.flight-left').getBoundingClientRect();
      const bottom = document.getElementById('navball').getBoundingClientRect().top;
      const top = portrait || w <= 710 ? Math.max(left.bottom, left.top + 244) : left.top + 40;
      cy = (top + bottom) / (2 * h);
      this.flightFit = h / Math.max(h * 0.28, bottom - top);
    } else if (this.mode === 'lab') {
      cx = portrait ? 0.5 : 0.31;
      cy = portrait ? 0.33 : 0.5;
      fov = portrait ? 58 : 46;
    }
    camera.fov = fov;
    camera.aspect = aspect;
    camera.setViewOffset(w, h, w * (0.5 - cx), h * (0.5 - cy), w, h);
    this.invalidate();
  }
  invalidate() {
    this.dirty = true;
    this.renderer.shadowMap.needsUpdate = true;
  }
  rebuildRocket(state) {
    const key = JSON.stringify([{ ...state.rocket, finPos: 0 }, state.perks, state.fuelQuality]);
    if (key !== this.rocketKey) {
      if (this.rocket) {
        this.rocket.root.traverse((o) => {
          if (o.isMesh) o.geometry.dispose();
        });
        this.rocket.dispose();
        this.rocket.root.removeFromParent();
      }
      this.rocketKey = key;
      this.rocket = buildRocket(state);
      this.rocketGroup.add(this.rocket.root);
    } else {
      this.rocket.setFinPosition(state.rocket.finPos);
      this.rocket.stats = computeRocketStats(state);
    }
    const { lower, chute, root, H, stats } = this.rocket;
    lower.visible = true;
    lower.position.set(0, 0, 0);
    lower.rotation.set(0, 0, 0);
    root.position.y = 0;
    if (chute) chute.visible = false;
    const shop = this.mode === 'workshop',
      title = this.mode === 'title';
    // Fit each build to the fixed title camera while keeping the nozzle on the pad.
    this.scale = shop ? 1.13 / H : title ? 1.35 / H : Math.min(1, 1.54 / H);
    this.rocketGroup.scale.setScalar(this.scale);
    this.markerGroup.scale.setScalar(this.scale);
    this.markerGroup.position.y = 0.148;
    this.rocketGroup.position.set(0, shop ? 0.148 : this.mode === 'flight' ? 0 : 0.36, 0);
    const angle = this.mode === 'pad' || this.mode === 'flight' ? -RAIL_PITCH : 0;
    this.rocketGroup.rotation.set(0, shop ? this.yaw : 0, angle);
    this.yard.rail.rotation.z = angle;
    this.yard.rail.position.x = -1.34 * this.rocket.r * this.scale / Math.cos(angle);
    this.rocket.setLevel(title && stats.mode === 'water' ? 0.38 : 0);
    this.syncMarkers();
    this.layout();
  }
  syncMarkers() {
    this.markerGroup.visible = this.mode === 'workshop';
    this.invalidate();
  }
  setWater(pct) {
    this.water = pct;
    this.rocket.setLevel(pct / 100);
  }
  pump(psi) {
    this.pumpTime = this.time;
    this.yard.needle.rotation.z = 1.89 - psi * 0.038;
  }
  shadowCamera(x, alt, range) {
    // Sun direction stays fixed while the floating origin tracks the vehicle.
    const light = this.sun,
      frustum = light.shadow.camera;
    const scale = Math.max(1, range / 12);
    light.position.set(-13 * scale - x, 11 * scale - alt, 6 * scale);
    light.target.position.set(-x, -alt, 0);
    light.target.updateMatrixWorld();
    Object.assign(frustum, { top: range, right: range, left: -range, bottom: -range, far: 54 * scale });
    frustum.updateProjectionMatrix();
  }
  setMode(mode) {
    this.mode = mode;
    this.drag = null;
    this.onboard = false;
    this.dropTime = null;
    this.crashBurst = false;
    this.plume.reset();
    this.yardGroup.position.set(0, 0, 0);
    const shop = mode === 'workshop',
      lab = mode === 'lab',
      inside = shop || lab;
    if (shop && !this.shop.children.length) workshop(this.shop);
    if (lab && !this.lab.children.length) this.labUpdate = labBench(this.lab);
    this.scene.background = new T.Color(inside ? 0x423224 : 0xbddaf0);
    this.scene.fog = inside ? null : new T.FogExp2(0xd5e5ee, 0.0058);
    this.scene.environmentIntensity = inside ? 0.34 : 0.48;
    this.shadowCamera(0, 0, 10);
    this.shop.visible = shop;
    this.lab.visible = lab;
    this.key.visible = this.rim.visible = inside;
    this.sun.visible = !inside;
    this.sun.castShadow = true;
    this.sky.visible = this.yardGroup.visible = !inside;
    this.yard.backdrop.visible = true;
    this.yard.track(0, 0, false, 0);
    this.rocketGroup.visible = !lab;
    this.markerGroup.visible = shop;
    this.hemi.intensity = inside ? 0.26 : 1.15;
    this.sun.intensity = 3.43;
    this.photo.plane.visible = false;
    this.pumpTime = -10;
    this.yard.needle.rotation.z = 1.89;
    this.renderer.toneMappingExposure = inside ? 1.04 : 1;
    this.layout();
  }
  labStep(test, fill, ingredient = -1, grams = 0) {
    if (this.mode !== 'lab') this.setMode('lab');
    this.labUpdate(test, fill, ingredient, grams);
    this.labFire = test;
    if (test) this.fireTime = this.time;
    else this.plume.reset();
    this.invalidate();
  }
  bindInput() {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => {
      if (this.mode !== 'workshop') return;
      c.setPointerCapture(e.pointerId);
      this.drag = { x: e.clientX, y: e.clientY };
    });
    c.addEventListener('pointermove', (e) => {
      if (!this.drag) return;
      this.yaw += (e.clientX - this.drag.x) * 0.012;
      this.pitch = clamp(this.pitch + (e.clientY - this.drag.y) * 0.005, -0.032, 0.46);
      this.drag = { x: e.clientX, y: e.clientY };
      this.invalidate();
    });
    for (const ev of ['lostpointercapture', 'pointercancel', 'pointerup'])
      c.addEventListener(ev, () => {
        this.drag = null;
      });
  }
  workshopView() {
    const d = this.wsDistance,
      p = this.pitch;
    this.camera.position.set(0, 0.658 + d * Math.sin(p), d * Math.cos(p));
    this.camera.lookAt(0, 0.658, 0);
    this.rocketGroup.rotation.y = this.yaw;
    this.placeMarkers(this.rocket, p, this.showCM, this.showCP);
  }
  yardView() {
    const { camera, renderer, scene, aspect, yard } = this,
      title = this.mode === 'title';
    const d = title ? (aspect < 0.98 ? 3.28 : 2.701) : this.padDistance;
    const target = title ? 1.006 : aspect < 1 ? 0.95 : 1.012;
    camera.position.set(-d * 0.218, title ? 0.724 : 1.154, d * 0.975);
    camera.lookAt(0, target, 0);
    if (this.dirty) {
      // Face the label toward the title camera without tilting the rocket.
      if (title) this.rocketGroup.rotation.y = Math.atan2(camera.position.x, camera.position.z);
      this.sky.visible = yard.backdrop.visible = true;
      this.photo.plane.visible = false;
      this.atmosphere(0, this.time, aspect, 0);
      // Include the foreground casters in the sun map before photographing the background.
      renderer.render(scene, camera);
      this.rocketGroup.visible = yard.moving.visible = false;
      renderer.render(scene, camera);
      this.photo.capture(renderer, title);
      this.rocketGroup.visible = yard.moving.visible = this.photo.plane.visible = true;
      this.sky.visible = yard.backdrop.visible = false;
    }
    if (!this.reducedMotion) yard.sway(this.time);
    const stroke = clamp((this.time - this.pumpTime) / tuning.pump.strokeSec, 0, 1);
    yard.handle.position.y = -0.166 * Math.sin(Math.PI * stroke);
  }
  flightView(f, dt) {
    const { camera, rocket, rocketGroup, scale, yardGroup, aspect, pipCam } = this;
    const { y: alt, pitch, x, speed } = f;
    const split = f.staged ? rocket.split : 0;
    const H = (rocket.H - split) * scale, r = rocket.r * scale;
    const angle = -pitch;
    rocketGroup.rotation.z = angle;
    rocket.root.position.y = -split;
    // Floating origin keeps the nozzle at (0,0) even at 100 km. At touchdown
    // rest the lowest point of the rotated airframe on the lawn, ignoring the
    // canopy and discarded booster. Only measure geometry near the ground.
    let clearance = 0.36;
    if (f.apogeeReached && alt < 5) {
      rocketGroup.updateMatrixWorld(true);
      const bounds = new T.Box3().setFromObject(rocket.upper, true);
      if (!f.staged) bounds.expandByObject(rocket.lower, true);
      clearance = T.MathUtils.lerp(-bounds.min.y, clearance, smooth(alt, 0, 5));
    }
    yardGroup.position.set(-x, -alt - clearance, 0);
    yardGroup.visible = alt < 375;
    if (yardGroup.visible) this.yard.track(x, alt, f.apogeeReached, f.prediction.impactX);
    this.scene.fog.density = 0.0058 - 0.0028 * smooth(alt, 0, 90) + 0.005 * smooth(alt, 140, 355);
    this.atmosphere(alt, this.time, aspect, x);
    this.hemi.intensity = 1.42 - 1.22 * smooth(alt, 1600, 42000);
    this.scene.environmentIntensity = 0.67 - 0.35 * smooth(alt, 11000, 47000);
    this.sun.castShadow = alt < 155;
    if (this.sun.castShadow) {
      this.shadowCamera(0, alt + clearance, 10 + 63 * smooth(alt, 0, 50));
      this.renderer.shadowMap.needsUpdate = true;
    } else this.shadowCamera(0, 0, 10);
    if (f.staged) {
      if (this.dropTime === null) this.dropTime = f.time;
      const t = f.time - this.dropTime;
      rocket.lower.position.set(-t * 1.4, -8 * t * t - 3 * t, 0);
      rocket.lower.rotation.z = t * 1.7;
      rocket.lower.visible = t < 2;
    }
    const deployment = f.chuteOpen ? smooth(f.time - f.chuteTime, 0, 0.5) : 0;
    if (f.chuteOpen && rocket.chute) {
      rocket.chute.visible = true;
      rocket.chute.rotation.z = pitch; // Lines stay above the swinging airframe.
      rocket.chute.scale.setScalar(0.04 + 0.96 * deployment);
    }
    // Track from the side with a level roll. Lead the actual velocity, not
    // the nose: the skyline rises beneath the arc as we turn through Ap.
    const aim = V(Math.sin(pitch) * H * 0.5, Math.cos(pitch) * H * 0.5, 0);
    const loft = smooth(alt, 1, 28), orbit = smooth(alt, 170, 10800);
    const across = f.vx / Math.max(speed, 8), climb = f.vy / Math.max(speed, 10);
    let dist = H * (2.36 + 1.55 * smooth(alt, 0, 70) + Math.min(0.38, speed * 0.0032) - 0.8 * orbit);
    dist = Math.max(dist, H * 1.5 * this.flightFit, H * (1.25 + 0.62 * Math.abs(Math.sin(pitch))) / aspect);
    if (deployment > 0) {
      const open = Math.max((H + r * 14) * 1.5 * this.flightFit, r * 18 / aspect);
      dist = T.MathUtils.lerp(dist, open, deployment);
      aim.y += r * 6.65 * deployment;
    }
    aim.x += across * dist * 0.055 * Math.min(1, aspect);
    aim.y += climb * dist * 0.06 * loft * (1 - deployment) / this.flightFit;
    const crest = (1 - smooth(Math.abs(f.vy), 0, 25)) * (1 - deployment);
    const elevation = 0.09 + loft * (0.21 - 0.29 * crest) * (1 - orbit) - 0.07 * orbit;
    const yaw = -0.217 + loft * (0.22 + 0.12 * climb);
    const fx = tuning.effects;
    const shake = this.reducedMotion ? 0 : (1 - smooth(f.time, 0, fx.launchShakeSec)) * fx.launchShakeM;
    camera.position.set(
      aim.x + Math.sin(yaw) * dist * Math.cos(elevation) + shake * Math.sin(this.time * fx.shakeXRadPerSec),
      aim.y + dist * Math.sin(elevation) + shake * Math.cos(this.time * fx.shakeYRadPerSec),
      Math.cos(yaw) * dist * Math.cos(elevation),
    );
    camera.lookAt(aim);
    pipCam.up.set(Math.sin(pitch), Math.cos(pitch), 0);
    pipCam.position.copy(V(r * 1.47, H * 0.84, r * 1.91).applyAxisAngle(V(0, 0, 1), angle));
    pipCam.lookAt(V(r * 0.95, -H * 0.37, -H * 0.237).applyAxisAngle(V(0, 0, 1), angle));
    this.plume.update(
      dt,
      V(),
      angle,
      f.stats.mode,
      f.fuelLeft > 0 && !f.landed,
      r,
      speed,
      alt,
      this.canvas.height,
      x,
      clearance,
    );
    if (f.crashed && !this.crashBurst) {
      this.crashBurst = true;
      this.plume.burst(V(0, -clearance, 0));
    }
  }
  renderFrame(dt, f, pictureInPicture) {
    this.time += dt;
    const { renderer, camera, scene, mode, pipCam } = this;
    if (mode === 'workshop') {
      if (!this.dirty) return;
      this.workshopView();
    } else if (mode === 'lab') {
      if (this.aspect < 1) camera.position.set(0.28, 2.25, 2.83);
      else camera.position.set(0.24, 1.48, 1.854);
      camera.lookAt(0, 0.42, 0);
      if (this.labFire)
        this.plume.update(
          dt,
          V(0.088, 0.474, 0),
          Math.PI / 2,
          'solid',
          this.time - this.fireTime < 1.17,
          0.049,
          0,
          0.05,
          this.canvas.height,
        );
      else if (!this.dirty) return;
    } else if (mode === 'flight' && f) {
      this.flightView(f, dt);
      if (this.onboard) {
        pipCam.aspect = this.aspect;
        pipCam.updateProjectionMatrix();
      }
    } else this.yardView();
    renderer.render(scene, this.onboard ? pipCam : camera);
    if (mode === 'title' && !this.preview) {
      const c = document.createElement('canvas');
      c.width = 480;
      c.height = 270;
      const h = this.canvas.height,
        w = this.canvas.width,
        s = Math.min(480 / w, 270 / h);
      c.getContext('2d').drawImage(this.canvas, (480 - w * s) / 2, (270 - h * s) / 2, w * s, h * s);
      this.preview = c.toDataURL('image/jpeg', 0.83);
    }
    if (mode === 'flight' && pictureInPicture && !this.onboard) {
      const rect = this.pip.getBoundingClientRect();
      if (rect.width > 0) {
        pipCam.aspect = rect.width / rect.height;
        pipCam.updateProjectionMatrix();
        const region = [rect.left, this.h - rect.bottom, rect.width, rect.height];
        renderer.setViewport(...region);
        renderer.setScissor(...region);
        renderer.setScissorTest(true);
        renderer.render(scene, pipCam);
        renderer.setScissorTest(false);
        renderer.setViewport(0, 0, this.w, this.h);
      }
    }
    this.dirty = false;
  }
}
