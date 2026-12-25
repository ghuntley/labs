import * as T from '../vendor/three.module.min.js';
import { city } from './city.js';
import { terrain } from './terrain.js';
import { valley, dust } from './valley.js';
import { rider, kits, cockpit } from './bike.js';
import { track, place, clamp, mix, smooth } from './course.js';
export class View {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: devicePixelRatio < 1.7, powerPreference: 'high-performance' });
    if (!gl) throw Error('WebGL 2 unavailable');
    const renderer = this.renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: false });
    renderer.autoClear = false;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = devicePixelRatio > 1.5 ? T.BasicShadowMap : T.PCFShadowMap;
    const scene = this.scene = new T.Scene();
    scene.background = new T.Color(0xb4d6ec);
    scene.fog = new T.FogExp2(0x91c5e4, 0.00208);
    const sun = this.sun = new T.DirectionalLight(0xffedd1, 2.39);
    const fill = new T.HemisphereLight(0xe2f2ff, 0xb3afb0, 1.81);
    scene.add(sun, sun.target, fill);
    fill.layers.enable(1);
    sun.layers.enable(1);
    this.rear = new T.PerspectiveCamera(36, 2.35, 0.14, 95);
    this.rear.layers.set(1);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -16, right: 16, bottom: -16, top: 16, near: 1, far: 94 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias = 0.018;
    sun.shadow.bias = -0.00033;
    this.camera = new T.PerspectiveCamera(68, 1, 0.075, 3000);
    this.sky = city(scene);
    this.trail = terrain(scene);
    this.herd = valley(scene);
    this.cockpit = cockpit();
    this.plume = dust(scene);
    this.self = rider(scene);
    this.shadow = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    this.rivals = [];
    this.quality = 1;
    this.resize();
  }
  resize() {
    this.w = innerWidth; this.h = innerHeight;
    this.aspect = this.w / this.h;
    const ratio = Math.min(devicePixelRatio || 1, 2, Math.sqrt(1420000 / (this.w * this.h)));
    this.renderer.setSize(Math.round(this.w * ratio * this.quality), Math.round(this.h * ratio * this.quality), false);
    this.camera.aspect = this.aspect;
    this.mirrorBox = null;
  }
  start() {
    this.frames = this.slow = 0;
    // A zero-rider step drains the static title roost and any previous run.
    this.plume([], 2, 1, false);
  }
  adapt(dt) {
    if (dt > 0.021) this.slow++;
    if (++this.frames === 30) {
      const q = this.slow >= 10 ? Math.max(0.57, this.quality - 0.15) : this.slow < 2 ? Math.min(1, this.quality + 0.05) : this.quality;
      if (this.quality !== q) { this.quality = q; this.resize(); }
      this.frames = this.slow = 0;
    }
  }
  lighting(s, time, title) {
    this.trail(s);
    this.herd(s, time);
    const p = track(s + (title ? 2 : 8));
    this.sun.target.position.copy(p);
    this.sun.position.set(p.x + 21, p.y + 35, p.z + 19);
    this.sky(this.camera);
  }
  render(riders, dt, title) {
    const { camera, renderer } = this;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    this.plume(riders, dt, renderer.domElement.height * 0.5 * camera.projectionMatrix.elements[5], title);
    renderer.clear();
    renderer.render(this.scene, camera);
  }
  title(t) {
    const { camera, aspect } = this, portrait = aspect < 0.92;
    this.hideTags();
    const r = { s: 2.8, x: 0.24, air: 0.07, pitch: 0.12, lean: -0.36, steer: -0.76, drift: true, dust: 0.84 };
    this.local(r, true, true);
    camera.fov = portrait ? 68 : 52;
    camera.position.copy(place(portrait ? -0.48 : -0.03, portrait ? -1.63 : -1.59, 1.38 + Math.sin(t * 0.46) * 0.025));
    camera.rotation.order = 'YXZ';
    camera.rotation.set(-0.48 + Math.sin(t * 0.28) * 0.006, portrait ? -0.41 : -0.075, -0.051);
    this.lighting(0, t, true);
    this.render([r], 0, true);
  }
  local(r, visible, hero = false) {
    this.self.update(r, hero ? 0 : 1, hero);
    // In first person only the player's shadow should land on the trail.
    this.self.root.traverse(m => {
      if (!m.isMesh) return;
      if (!m.userData.original) m.userData.original = m.material;
      m.material = visible ? m.userData.original : this.shadow;
    });
  }
  hideTags() {
    for (const rig of this.rivals) { rig.root.visible = false; rig.tag.hidden = true; }
  }
  // A small follow camera lets the leader see the closest human too. Only
  // render that rider, the trail and lights; reuse the main pass shadow map.
  rearView(r, riders) {
    const { renderer, rear, scene } = this, panel = document.getElementById('rear');
    let index = -1;
    riders.forEach((o, i) => {
      if (o.live && r.s - o.s > -1.45 && r.s - o.s < 60 && (index < 0 || riders[index].s < o.s)) index = i;
    });
    if (!panel) return;
    if (index < 0) { panel.hidden = true; return; }
    panel.hidden = false;
    const o = riders[index], rig = this.rivals[index];
    const caption = document.getElementById('trailing');
    const label = `${o.name} · ${Math.max(0, Math.round(r.s - o.s))} m`;
    if (caption.textContent !== label) caption.textContent = label;
    const rect = this.mirrorBox ?? (this.mirrorBox = panel.getBoundingClientRect());
    const sx = renderer.domElement.width / this.w, sy = renderer.domElement.height / this.h;
    rear.position.copy(place(o.s + 4.4, o.x * 0.5 + 0.71, 2.64 + o.air));
    const focus = rig.root.position.clone(); focus.y += 0.98;
    rear.lookAt(focus);
    rig.root.traverse(m => m.layers.enable(1));
    renderer.setScissorTest(true);
    renderer.setViewport(rect.left * sx, (this.h - rect.bottom) * sy, rect.width * sx, rect.height * sy);
    renderer.setScissor(renderer.getViewport(new T.Vector4()));
    renderer.clear();
    renderer.shadowMap.autoUpdate = false;
    renderer.render(scene, rear);
    renderer.shadowMap.autoUpdate = true;
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, renderer.domElement.width, renderer.domElement.height);
    rig.root.traverse(m => m.layers.disable(1));
  }
  draw(r, riders, chase, dt) {
    const { camera, renderer, aspect } = this;
    const p = track(r.s), near = track(r.s + 2), far = track(r.s + 15);
    const kick = smooth(17, 29, r.v), shake = r.air ? 0 : 0.009 * Math.sin(r.s * 2.7) + 0.006 * Math.cos(r.s * 5.1);
    const fall = r.crash ? smooth(1.12, 0.45, r.crash) : 0;
    const pitch = Math.atan((far.y - near.y) / 13);
    camera.fov = (aspect < 1 ? 91 : 67) + kick * 9 + r.air * 0.67;
    camera.rotation.order = 'YXZ';
    if (chase) {
      const behind = track(r.s - 4.66);
      camera.position.copy(place(r.s - 4.66, r.x * 0.69, 2.62 + r.air * 0.7));
      camera.lookAt(new T.Vector3().copy(place(r.s + 3.8, r.x * 0.56, 1.37 + r.air * 0.52)));
      camera.rotation.z = -r.lean * 0.11 + behind.bank * 0.03;
    } else {
      camera.position.copy(place(r.s, r.x, 1.61 + r.air + shake - 0.186 * r.land - (r.tuck ? 0.135 : 0) - fall * 0.85));
      camera.rotation.x = pitch * 0.72 - 0.069 + r.pitch * 0.14 - r.air * 0.029 + shake * 0.29 + r.land * 0.043;
      camera.rotation.y = -mix(p.yaw, track(r.s + 7).yaw, 0.72) - r.steer * 0.072 + r.x * 0.06;
      camera.rotation.z = -r.lean * 0.365 - r.steer * 0.032 - fall * 1.07;
    }
    this.local(r, chase);
    this.lighting(r.s, r.time, false);
    this.hideTags();
    const shown = [];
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
      rig.update(o, o.color);
      if (!chase && gap < 1.27 && gap > -1.18 && Math.abs(o.x - r.x) < 0.84) {
        rig.root.position.copy(place(o.s, r.x + (r.x > 0 ? -0.93 : 0.93), o.air + 0.02));
      }
      if (gap > -1.7 && gap < 42) shown.push(o);
    });
    this.render(shown, dt, false);
    if (!chase) this.cockpit(renderer, r, aspect, shake);
    this.rearView(r, riders);
    const placed = [];
    riders.forEach((o, i) => {
      const { root, tag } = this.rivals[i];
      if (!root.visible) return;
      const pos = root.position.clone(); pos.y += o.crash ? 1.2 : 2.18;
      pos.project(camera);
      const gap = o.s - r.s;
      if (gap > 63 || pos.z > 1 || pos.z < -1 || Math.abs(pos.x) > 0.97 || Math.abs(pos.y) > 0.87) return;
      const x = clamp((1 + pos.x) * this.w / 2, 58, this.w - 58);
      let y = (1 - pos.y) * this.h / 2;
      for (const other of placed) if (Math.abs(other.x - x) < 112 && Math.abs(other.y - y) < 30) y = other.y - 30;
      placed.push({ x, y });
      tag.hidden = false;
      const name = `${o.bot ? 'AI · ' : ''}${o.name}  ${Math.abs(Math.round(gap))} m`;
      if (tag.textContent !== name) tag.textContent = name;
      tag.style.setProperty('--kit', `#${kits[o.color][0].toString(16).padStart(6, '0')}`);
      tag.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%)`;
    });
  }
}
