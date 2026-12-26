import * as T from '../../skyspine/vendor/three.module.min.js';
import { mesh } from '../../skyspine/js/geometry.js';
import { rider, cockpit, kits } from './bike.js';
import { height, clamp, mix, smooth, upcoming, random, LIP, REACH } from './course.js';
import { sky, glow } from './paint.js';
import { roads } from './road.js';
import { traffic } from './traffic.js';
import { tuning } from './tuning.js';

// A small, fixed pool of sunlit dust and incandescent fragments. World-space
// motion is reconstructed from the moving origin instead of accumulating Z.
function roost(scene) {
  const rng = random(550), dust = glow(), particles = [];
  const geo = new T.BufferGeometry(), xyz = new Float32Array(180 * 3), rgb = new Float32Array(180 * 3);
  geo.setAttribute('position', new T.BufferAttribute(xyz, 3));
  geo.setAttribute('color', new T.BufferAttribute(rgb, 3));
  const specks = new T.Points(geo, new T.PointsMaterial({ size: 0.052, vertexColors: true, depthWrite: false }));
  specks.frustumCulled = false;
  scene.add(specks);
  for (let i = 0; i < 25; i++) {
    const p = new T.Sprite(new T.SpriteMaterial({ map: dust, color: 0xffdca1, transparent: true, depthWrite: false }));
    scene.add(p); particles.push(p);
  }
  const seeds = Array.from({length: 180}, () => [rng(), rng(), rng(), rng()]);
  return (r, title, time, hitch, fall) => {
    const y = height(r.s);
    particles.forEach((p, i) => {
      const [a, b, c] = seeds[i], f = (time * (title ? 0.24 : 1.43) + b) % 1;
      const car = i % 3 !== 0 && hitch;
      p.position.set((car ? hitch.x - 0.62 : r.x) + (i % 2 ? -1 : 1) * ((car ? 0.96 : 0.17) + a * f),
        y + 0.07 + f * c * (fall ? 3 : 1.08), (car ? hitch.z : 0.54) + f * 3.3);
      const size = (0.36 + f * 1.95) * (fall ? 1.9 : 1);
      p.scale.setScalar(size);
      p.material.opacity = (1 - f) * (title ? 0.54 : fall ? 0.82 : car ? 0.33 : r.dust * 0.63);
    });
    seeds.forEach(([a, b, c, d], i) => {
      const t = fall || (time * (title ? 0.54 : 2.31) + c) % 1;
      xyz[i * 3] = r.x + (a - 0.5) * (fall ? t * 12 : 3.7 * t);
      xyz[i * 3 + 1] = y + b * t * (fall ? 7.3 : 1.08) - (fall ? t * t * 7.3 : 0);
      xyz[i * 3 + 2] = fall ? (d - 0.24) * t * 10 - 0.34 : d * 0.9 + t * 3;
      rgb.set(fall ? [2, 0.15 + b, 0.01] : [0.25 + a, 0.14 + a * 0.58, 0.08 + a * 0.22], i * 3);
    });
    specks.visible = title || !!fall || r.dust > 0.2;
    geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
  };
}
export class View {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: devicePixelRatio < 1.6, powerPreference: 'high-performance' });
    if (!gl) throw Error('WebGL 2 unavailable');
    const renderer = this.renderer = new T.WebGLRenderer({ canvas, context: gl });
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    this.soft = debug && /swiftshader|llvmpipe|software/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL));
    renderer.autoClear = false;
    renderer.shadowMap.enabled = !this.soft;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    this.camera = new T.PerspectiveCamera(55, 1, 0.052, 440);
    this.camera.rotation.order = 'YXZ';
    const scene = this.scene = new T.Scene();
    scene.background = new T.Color(0x1c70ce);
    scene.fog = new T.FogExp2(0xc6e3f1, 0.0078);
    this.sky = sky(scene);
    const sun = this.sun = new T.DirectionalLight(0xfff0ce, 3.45);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(this.soft || matchMedia('(pointer:coarse)').matches ? 1024 : 2048);
    Object.assign(sun.shadow.camera, { left: -21, right: 21, bottom: -20, top: 20, near: 1, far: 115 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = -0.00018; sun.shadow.normalBias = 0.018;
    const fill = new T.HemisphereLight(0xd2e3ff, 0xffdda9, 1.43);
    const rim = new T.DirectionalLight(0xd8f5ff, 0.56); rim.position.set(4, 3, -5);
    scene.add(sun, sun.target, fill, rim);
    this.roads = roads(scene);
    this.traffic = traffic(scene);
    this.roost = roost(scene);
    this.self = rider(scene);
    this.cockpit = cockpit();
    this.rivals = [];
    this.rope = mesh(scene, new T.CylinderGeometry(0.012, 0.012, 1, 8), new T.MeshBasicMaterial({ color: 0xffca0a }));
    this.contact = mesh(scene, new T.PlaneGeometry(1.43, 3.65), new T.MeshBasicMaterial({ map: glow(),
      transparent: true, depthWrite: false, opacity: 0.66, color: 0x090919 }));
    this.contact.rotation.x = -Math.PI / 2;
    this.shadow = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    this.quality = this.soft ? 0.68 : 1;
    this.sampleSec = this.slowSec = 0;
    this.resize();
  }
  resize() {
    this.w = innerWidth; this.h = innerHeight;
    this.aspect = this.camera.aspect = this.w / this.h;
    const budget = this.soft ? 900000 : 1940000;
    const ratio = Math.min(2, devicePixelRatio, Math.sqrt(budget / (this.w * this.h))) * this.quality;
    this.renderer.setSize(Math.round(this.w * ratio), Math.round(this.h * ratio), false);
  }
  adapt(dt) {
    this.sampleSec += dt;
    if (dt > tuning.slowRenderSec) this.slowSec += dt;
    if (this.sampleSec < tuning.qualitySampleSec) return;
    const overBudget = this.slowSec > tuning.slowBudgetRatio * this.sampleSec;
    const change = overBudget ? -tuning.qualityDropRatio : !this.slowSec ? tuning.qualityRiseRatio : 0;
    const quality = clamp(this.quality + change, tuning.minQualityRatio, 1);
    if (quality !== this.quality) { this.quality = quality; this.resize(); }
    this.sampleSec = this.slowSec = 0;
  }
  local(r, visible) {
    const pose = this.self.update(r, 7, r.s, true);
    if (this.visible !== visible) {
      this.visible = visible;
      this.self.root.traverse(m => {
        if (!m.isMesh) return;
        m.userData.paint ??= m.material;
        m.material = visible ? m.userData.paint : this.shadow;
      });
    }
    return pose;
  }
  opponents(r, peers, chase) {
    const placed = [];
    for (const rig of this.rivals) { rig.root.visible = false; rig.tag.hidden = true; }
    peers.forEach((o, i) => {
      if (!this.rivals[i]) {
        const tag = document.createElement('span');
        tag.className = 'marker'; tag.hidden = true;
        document.getElementById('labels').append(tag);
        this.rivals[i] = { ...rider(this.scene), tag };
      }
      const rig = this.rivals[i], gap = o.s - r.s;
      if (gap < -9 || gap > 125) return;
      rig.update(o, o.color, r.s);
      if (Math.abs(gap) < 1.62 && Math.abs(r.x - o.x) < 0.85) rig.root.position.x += (i % 2 ? -1 : 1) * 0.93;
      const p = rig.root.position.clone(); p.y += 2.2; p.project(this.camera);
      if (p.z > 1 || p.z < -1 || Math.abs(p.x) > 1.04 || Math.abs(p.y) > 1 || (!chase && gap < 0.2)) return;
      const x = clamp((0.5 + p.x / 2) * this.w, 59, this.w - 59);
      let y = (0.5 - p.y / 2) * this.h;
      for (const q of placed) if (Math.abs(x - q.x) < 120 && Math.abs(y - q.y) < 27) y = q.y - 27;
      placed.push({ x, y });
      const tag = rig.tag; tag.hidden = false;
      tag.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%)`;
      tag.style.borderColor = '#' + kits[o.color][0].toString(16).padStart(6, '0');
      tag.textContent = `${o.name} · ${Math.abs(Math.round(gap))} m`;
    });
  }
  render(r, clock, title, time, fall = 0) {
    const { camera, renderer, sun } = this;
    this.sky(camera);
    this.roads(r.s);
    const hitch = this.traffic(r, clock, title);
    this.contact.visible = this.visible && !r.flight && r.air < 0.1;
    this.contact.position.set(r.x, height(r.s) + 0.025, 0);
    this.contact.rotation.z = this.self.root.rotation.y;
    this.rope.visible = !!(hitch && r.tow && this.visible);
    if (this.rope.visible) {
      const hand = this.self.handle.localToWorld(new T.Vector3(0, 0, -0.21));
      this.rope.position.lerpVectors(hand, hitch, 0.5);
      this.rope.scale.y = hand.distanceTo(hitch);
      this.rope.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), hand.sub(hitch).normalize());
    }
    this.roost(r, title, time, hitch, this.reduced ? 0 : fall);
    sun.position.set(-34, 39, 7); sun.target.position.set(0, 0, -8);
    renderer.shadowMap.needsUpdate = true;
    renderer.clear(); renderer.render(this.scene, camera);
    return hitch;
  }
  title(time) {
    const { camera, aspect } = this, narrow = smooth(1.47, 0.53, aspect);
    const s = 88 + 4 * narrow;
    const r = { s, x: 0.51 - 0.12 * narrow, gate: upcoming(s), air: 0.054, lean: -0.135, steer: -0.45, pitch: 0.105,
      carX: -2.04 - 0.25 * narrow,
      tow: true, dust: 1, charge: 0, land: 0 };
    this.local(r, true);
    this.self.root.rotation.y = 0.32;
    camera.fov = mix(46, 72, narrow) + 3.1 * smooth(1.73, 1.25, aspect) * (1 - narrow);
    camera.position.set(mix(-1.89, -0.39, narrow) + Math.sin(time * 0.34) * 0.04, 1.49 + narrow * 0.72, 4.07 + 1.03 * narrow);
    camera.rotation.set(0.006 - 0.042 * narrow, -0.163 + narrow * 0.176, -0.024);
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    this.opponents(r, [], true);
    // Frame both approaching cabs just outside the ramp line, even in portrait.
    const approach = mix(13.61, 11.89, narrow);
    this.render(r, r.gate.offset - approach / r.gate.speed, true, time);
  }
  draw(r, peers, clock, chase, fall = 0) {
    const { camera, aspect } = this;
    const narrow = smooth(1.12, 0.43, aspect), surge = smooth(14, 29, r.v);
    const motion = this.reduced ? 0 : 1;
    const shake = this.reduced || r.flight ? 0 : tuning.roadShakeM * Math.sin(r.s * 3.6) + tuning.roadRattleM * Math.cos(r.s * 5.8);
    const dip = smooth(0, 0.59, fall), pose = this.local(r, chase);
    const drop = (r.wreckY || 0) * (1 - dip);
    this.self.root.position.y += drop;
    const y = height(r.s) + r.air + drop, flight = smooth(0, 4, r.air);
    if (chase) {
      camera.fov = 58 + 16 * narrow + motion * surge * 5;
      // Follow the bike through the jambs. The usual airborne side shot
      // puts the chase camera on the wrong side of a solid trailer wall.
      const d = r.s - r.gate.s;
      const tunnel = smooth(-LIP, -REACH, d) * smooth(LIP + 2, REACH + 2, d);
      const orbit = flight * motion;
      camera.position.set(mix(r.x * 0.69 + 2.27 * orbit, r.x, tunnel),
        y + mix(2.45 - orbit * 0.96, 1.68, tunnel), mix(4.2 - orbit * 1.58, 2.3, tunnel));
      camera.lookAt(r.x, y + 1.12, -2.64 + orbit * 2.58);
      camera.rotation.z = -r.lean * 0.11 * motion;
    } else {
      camera.fov = 61 + 27 * narrow + motion * (8 * surge + flight * 6 - 2 * r.land);
      const bob = shake + 0.017 * Math.sin(r.s * 0.77) - r.charge * 0.15 - r.land * 0.12;
      camera.position.set(r.x, y + 1.62 + motion * (bob - dip * 1.26), 0);
      const slope = (height(r.s + 14) - height(r.s)) / 14;
      // Keep the horizon steady without changing the rider's actual pose.
      camera.rotation.set(-0.115 - 0.14 * narrow + slope * 0.76 + motion * (r.pitch * 0.17 - flight * 0.38 + shake * 0.28 + pose.pitch),
        motion * (-r.steer * 0.052 + r.x * 0.039 + pose.yaw), motion * (-r.lean * 0.33 - dip * 1.16 + pose.roll + pose.table * 0.21));
    }
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    this.opponents(r, peers, chase);
    const hitch = this.render(r, clock, false, r.time + fall, fall);
    if (!chase && !fall) this.cockpit(this.renderer, r, aspect, shake, pose, hitch?.project(camera), this.reduced);
  }
}
