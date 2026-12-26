import * as T from '../vendor/three.module.min.js';
import { city } from './city.js';
import { terrain } from './terrain.js';
import { valley, dust, contacts } from './valley.js';
import { followSun } from './light.js';
import { bloom } from './bloom.js';
import { tarns } from './water.js';
import { rider, kits, cockpit } from './bike.js';
import { track, place, clamp, mix, smooth, origin, sector } from './course.js';
export class View {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: devicePixelRatio < 1.7, powerPreference: 'high-performance' });
    if (!gl) throw Error('WebGL 2 unavailable');
    const renderer = this.renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: false });
    renderer.autoClear = false;
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = .94;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    const software = debug && /swiftshader|llvmpipe|software/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL));
    const compact = software || (navigator.deviceMemory || 8) <= 2;
    this.pixelBudget = compact ? 560000 : 1220000;
    const scene = this.scene = new T.Scene();
    scene.background = new T.Color(0xb4d6ec);
    const sun = this.sun = new T.DirectionalLight(0xffe2ba, 4.36);
    const fill = new T.HemisphereLight(0xc0e1ff, 0x9c8991, 1.68);
    const rim = new T.DirectionalLight(0xc5ddff, .63);
    rim.position.set(-3, 2, 6);
    scene.add(sun, sun.target, fill, rim);
    this.base = origin(0);
    for (const light of [sun, fill, rim]) {
      light.layers.enable(1);
      light.layers.enable(2);
    }
    this.rear = new T.PerspectiveCamera(44, 2.35, 0.14, 95);
    this.rear.layers.set(1);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(compact ? 512 : 1024);
    Object.assign(sun.shadow.camera, { left: -18, right: 18, bottom: -18, top: 18, near: 1, far: 108 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias = compact ? .033 : .019;
    sun.shadow.bias = -.00026;
    this.camera = new T.PerspectiveCamera(68, 1, 0.075, 3000);
    this.bloom = bloom(renderer, compact);
    this.water = tarns(renderer, scene, compact);
    this.sky = city(scene);
    this.trail = terrain(scene, this.water);
    this.herd = valley(scene);
    this.contact = contacts(scene);
    this.cockpit = cockpit();
    this.plume = dust(scene);
    this.self = rider(scene);
    this.shadow = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    this.rivals = [];
    this.quality = 1;
    this.resize();
  }
  resize() {
    this.w = Math.max(1, innerWidth); this.h = Math.max(1, innerHeight);
    this.aspect = this.w / this.h;
    const ratio = Math.min(devicePixelRatio || 1, 2, Math.sqrt(this.pixelBudget / (this.w * this.h))) * this.quality;
    const w = Math.max(1, Math.round(this.w * ratio)), h = Math.max(1, Math.round(this.h * ratio));
    this.renderer.setSize(w, h, false);
    this.bloom?.resize(w, h);
    this.water.resize(w, h);
    this.camera.aspect = this.aspect;
    this.mirrorBox = this.hintBox = null;
  }
  dispose() {
    this.bloom?.dispose();
    this.water.dispose();
    this.sun.shadow.dispose();
    this.renderer.dispose();
  }
  start() {
    this.frames = this.slow = this.fast = 0;
    // A zero-rider step drains the static title roost and any previous run.
    this.plume([], 2, 1, false, this.base);
    this.pitch = undefined;
    this.self.airborne = false;
    for (const rig of this.rivals) rig.airborne = false;
  }
  adapt(dt) {
    if (dt > 0.021) this.slow++;
    if (++this.frames === 30) {
      // Recover more slowly than we shed pixels; don't repeatedly resize
      // the HDR/depth attachments on borderline devices.
      this.fast = this.slow < 2 ? this.fast + 1 : 0;
      const q = this.slow >= 10 ? Math.max(0.57, this.quality - 0.15) : this.fast >= 3 ? Math.min(1, this.quality + 0.05) : this.quality;
      if (this.fast >= 3) this.fast = 0;
      if (this.quality !== q) { this.quality = q; this.resize(); }
      this.frames = this.slow = 0;
    }
  }
  lighting(s, time, title, rear = false) {
    this.trail(s, this.base, rear);
    this.feet = this.herd(s, time, this.base);
    const p = place(s + (title ? 2 : 8), 0, 0, this.base);
    followSun(this.sun, p, this.base);
    this.time = time;
    this.sky(this.camera, s, time, this.base);
  }
  render(riders, dt, title) {
    const { camera, renderer } = this;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    this.plume(riders, dt, renderer.domElement.height * 0.5 * camera.projectionMatrix.elements[5], title, this.base);
    this.contact(riders, this.base, this.feet);
    this.water.render(camera, riders[0].s, this.time, this.base, this.quality);
    // Only the main view updates the sun. Three leaves offscreen targets
    // linear; composite through ACES once, before the cockpit, mirror & DOM.
    renderer.shadowMap.needsUpdate = true;
    renderer.setRenderTarget(this.bloom?.main ?? null);
    renderer.clear();
    renderer.render(this.scene, camera);
    this.bloom?.finish();
  }
  title(t) {
    if (this.steady) t = 0;
    const { camera, aspect } = this, portrait = aspect < 0.92;
    this.hideTags();
    this.base = origin(0);
    const r = { s: 2.8, x: 0.24, air: 0.07, pitch: 0.12, lean: -0.36, steer: -0.76, dust: 0.84 };
    this.local(r, true, true);
    camera.fov = portrait ? 68 : 52;
    camera.position.copy(place(portrait ? -0.48 : -0.03, portrait ? -1.63 : -1.59, 1.38 + Math.sin(t * 0.46) * 0.025));
    camera.rotation.order = 'YXZ';
    camera.rotation.set(-0.48 + Math.sin(t * 0.28) * 0.006, portrait ? -0.41 : -0.075, -0.051);
    this.lighting(0, t, true);
    this.render([r], 0, true);
  }
  local(r, visible, hero = false) {
    const pose = this.self.update(r, hero ? 0 : 1, this.base, hero);
    // In first person only the player's shadow should land on the trail.
    if (this.self.shown === visible) return pose;
    this.self.shown = visible;
    this.self.root.traverse(m => {
      if (!m.isMesh) return;
      if (!m.userData.original) m.userData.original = m.material;
      m.material = visible ? m.userData.original : this.shadow;
    });
    return pose;
  }
  hideTags() {
    for (const rig of this.rivals) { rig.root.visible = false; rig.tag.hidden = true; }
  }
  // One scissored pass for the entire pursuing pack, not one per rider.
  // Exclude the cockpit, local shadow caster, pacers and distant city.
  rearView(r, riders) {
    const { renderer, rear, scene } = this, panel = document.getElementById('rear');
    const pack = riders.filter(o => o.live && r.s - o.s >= -1.45 && r.s - o.s < 60).sort((a, b) => b.s - a.s);
    if (!pack.length) { panel.hidden = true; return; }
    panel.hidden = false;
    const o = pack[0], rig = this.rivals[riders.indexOf(o)];
    const caption = document.getElementById('trailing');
    const label = `${o.name} · ${Math.max(0, Math.round(r.s - o.s))} m${pack.length > 1 ? ` +${pack.length - 1}` : ''}`;
    if (caption.textContent !== label) caption.textContent = label;
    const rect = this.mirrorBox ?? (this.mirrorBox = panel.getBoundingClientRect());
    const sx = renderer.domElement.width / this.w, sy = renderer.domElement.height / this.h;
    const p = track(o.s), span = pack.length > 1 ? 6.7 : 4.7;
    const focus = rig.root.position.clone(); focus.y += 1.01;
    rear.position.set(focus.x + p.rightZ * span + p.rightX * 1.22, focus.y + 0.7,
      focus.z - p.rightX * span + p.rightZ * 1.22);
    if (pack.length > 1) {
      const far = this.rivals[riders.indexOf(pack[pack.length - 1])].root.position;
      focus.lerp(far, Math.min(0.31, 2.3 / Math.max(1, focus.distanceTo(far))));
    }
    rear.lookAt(focus);
    renderer.setScissorTest(true);
    renderer.setViewport(rect.left * sx, (this.h - rect.bottom) * sy, rect.width * sx, rect.height * sy);
    renderer.setScissor(renderer.getViewport(new T.Vector4()));
    renderer.clear();
    renderer.render(scene, rear);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, renderer.domElement.width, renderer.domElement.height);
  }
  follow(r, pose, chase, dt) {
    const { camera, aspect, base, steady } = this;
    const p = track(r.s), near = track(r.s + 2), far = track(r.s + 15);
    const kick = smooth(16, 25, r.v);
    const shake = steady || r.air ? 0 : 0.009 * Math.sin(r.s * 2.7) + 0.006 * Math.cos(r.s * 5.1);
    const fall = r.crash ? smooth(1.12, 0.45, r.crash) : 0;
    const target = Math.atan((far.y - near.y) / 13);
    this.pitch = mix(this.pitch ?? target, target, 1 - Math.exp(-dt * 9));
    const flight = smooth(0, 8, r.air);
    camera.fov = (aspect < 1 ? 89 : 66) + (steady ? 0 : kick * 12 + flight * 7 - r.land * 3);
    camera.rotation.order = 'YXZ';
    if (chase) {
      const behind = track(r.s - 4.66), orbit = steady ? 0 : smooth(0, 4, r.air);
      // Orbit the pivot in flight, not the spinning bike. Leave room for a
      // whipped rear wheel or extended legs on narrow portrait screens.
      const narrow = smooth(0.76, 0.42, aspect);
      const aim = new T.Vector3().copy(place(r.s + 3.8, r.x * 0.56, 1.37 + r.air, base));
      if (orbit) {
        const pivot = this.self.turn.getWorldPosition(new T.Vector3());
        pivot.y += 0.35;
        aim.lerp(pivot, orbit);
      }
      camera.fov -= orbit * (aspect < 1 ? 7 - 6 * narrow : 14);
      camera.position.copy(place(r.s - 4.66 + orbit * 2.6, r.x * 0.69 + orbit * 2.67, 2.62 + r.air - orbit * 1.42, base));
      camera.position.lerp(aim, -0.34 * narrow * smooth(0, 2.5, r.air));
      camera.lookAt(aim);
      camera.rotation.z = steady ? 0 : -r.lean * 0.11 + behind.bank * 0.03;
    } else {
      const crouch = r.tuck ? 0.11 + 0.1 * r.charge : 0;
      const bob = steady ? 0 : shake - 0.21 * r.land - crouch - fall * 0.85;
      camera.position.copy(place(r.s, r.x, 1.61 + r.air + bob, base));
      // Keep looking down the trail even when the rider is upside down.
      const pitch = mix(this.pitch * 0.74 - 0.08, -0.57, flight);
      const yaw = -mix(p.yaw, track(r.s + 7).yaw, 0.72) + r.x * 0.06;
      camera.rotation.set(pitch, yaw, 0);
      if (!steady) {
        camera.rotation.x += r.pitch * 0.14 - r.air * 0.009 + shake * 0.29 + r.land * 0.043
          + pose.pitch - pose.extend * 0.31 - pose.kick * 0.4;
        camera.rotation.y += pose.yaw - r.steer * 0.072;
        camera.rotation.z = -r.lean * 0.365 - r.steer * 0.032 - fall * 1.07 + pose.roll + pose.table * 0.22;
      }
    }
    return shake;
  }
  draw(r, riders, chase, dt) {
    const { camera, renderer, aspect } = this;
    const base = this.base = origin(sector(r.s));
    const pose = this.local(r, chase);
    const shake = this.follow(r, pose, chase, dt);
    this.lighting(r.s, r.time, false, riders.some(o => o.live && o.s <= r.s + 1.45 && o.s > r.s - 60));
    this.hideTags();
    const shown = [r];
    r.burst = this.self.airborne !== !!r.air;
    this.self.airborne = !!r.air;
    riders.forEach((o, i) => {
      if (!this.rivals[i]) {
        const tag = document.createElement('span');
        tag.className = 'marker'; tag.hidden = true;
        document.getElementById('labels').append(tag);
        this.rivals.push({ ...rider(this.scene), tag });
      }
      const rig = this.rivals[i], gap = o.s - r.s;
      rig.remote = !!o.live;
      if (gap > 125 || gap < -60) return;
      const trailing = o.live && gap <= 1.45;
      if (rig.trailing !== trailing) {
        rig.trailing = trailing;
        rig.root.traverse(m => trailing ? m.layers.enable(1) : m.layers.disable(1));
      }
      rig.update(o, o.color, base);
      // Fan co-located drop-ins out visually, without perturbing wire poses.
      const overlaps = riders.slice(0, i).filter(other => Math.abs(other.s - o.s) < 1.55 && Math.abs(other.x - o.x) < 0.8).length;
      const beside = Math.abs(gap) < 1.27 && Math.abs(o.x - r.x) < 0.84;
      let x = o.x;
      if (overlaps || beside) {
        const n = overlaps + Number(beside);
        x += (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 0.93;
        rig.root.position.copy(place(o.s, x, o.air + 0.02, base));
      }
      o.burst = rig.airborne !== undefined && rig.airborne !== !!o.air;
      rig.airborne = !!o.air;
      if (gap > -1.7 && gap < 42) shown.push(x === o.x ? o : { ...o, x });
    });
    this.render(shown, dt, false);
    if (!chase) this.cockpit(renderer, r, aspect, shake, pose);
    this.rearView(r, riders);
    const placed = [];
    // Keep the jump prompt clear. Measure once per viewport/panel change,
    // not on every frame or every time the air timer changes its text.
    const callout = document.getElementById('callout');
    if (!callout.hidden) {
      const chain = !!(r.combo.length || r.bank);
      if (this.hintMirror !== document.getElementById('rear').hidden || this.hintChain !== chain || !this.hintBox) {
        this.hintMirror = document.getElementById('rear').hidden;
        this.hintChain = chain;
        this.hintBox = callout.getBoundingClientRect();
      }
      placed.push({ x: this.w / 2, y: this.hintBox.bottom, prompt: true });
    }
    riders.forEach((o, i) => {
      const { root, tag } = this.rivals[i];
      if (!root.visible) return;
      const pos = root.position.clone(); pos.y += o.crash ? 1.2 : 2.18;
      pos.project(camera);
      const gap = o.s - r.s;
      if (gap > 63 || pos.z > 1 || pos.z < -1 || Math.abs(pos.x) > 0.97 || Math.abs(pos.y) > 0.87) return;
      const x = clamp((1 + pos.x) * this.w / 2, 58, this.w - 58);
      let y = (1 - pos.y) * this.h / 2;
      for (const other of placed) {
        if (other.prompt) {
          if (Math.abs(other.x - x) < 192 && y > this.hintBox.top && y < other.y + 27) {
            if (o.bot) return;
            y = this.hintBox.top - 8;
          }
        } else if (Math.abs(other.x - x) < 112 && Math.abs(other.y - y) < 30) y = other.y - 30;
      }
      placed.push({ x, y });
      tag.hidden = false;
      const name = `${o.bot ? 'AI · ' : ''}${o.name}  ${Math.abs(Math.round(gap))} m`;
      if (tag.textContent !== name) tag.textContent = name;
      tag.style.setProperty('--kit', `#${kits[o.color][0].toString(16).padStart(6, '0')}`);
      tag.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%)`;
    });
  }
}
