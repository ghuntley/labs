import * as T from '../vendor/three.module.min.js';
import { pivot, athlete, hands } from './climber.js';
import { gorge } from './gorge.js';
import { bridge } from './bridge.js';
import { Batch, V, frame } from './shapes.js';
import { pose, slope, clamp, mix } from './race.js';

export class View {
  constructor(canvas, trailer) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: trailer || devicePixelRatio < 1.6,
      powerPreference: 'high-performance', preserveDrawingBuffer: trailer });
    if (!gl) throw Error('WebGL 2 required');
    const gpu = gl.getExtension('WEBGL_debug_renderer_info');
    this.software = gpu && /swiftshader|llvmpipe|software/i.test(gl.getParameter(gpu.UNMASKED_RENDERER_WEBGL));
    const compact = !trailer && (this.software || (navigator.deviceMemory || 8) < 4);
    this.renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: false });
    this.camera = new T.PerspectiveCamera(65, 1, .027, 2700);
    const scene = this.scene = new T.Scene();
    const sun = new T.DirectionalLight(0xffebc3, 2.33); sun.position.set(-8, 7, -5);
    const bounce = new T.DirectionalLight(0xffefe2, .87); bounce.position.set(-3, -1, 5);
    scene.add(sun, bounce, new T.HemisphereLight(0xd0eaff, 0xa1a8aa, 1.68));
    this.sky = gorge(scene, compact);
    this.arch = bridge(scene);
    this.cast = new Batch(scene, 512);
    this.trailer = trailer;
    this.budget = compact ? 610000 : 1900000;
    this.scale = 1;
    this.resize();
  }
  resize(w = this.trailer ? 1920 : innerWidth, h = this.trailer ? 1080 : innerHeight) {
    this.w = Math.max(w, 1); this.h = Math.max(h, 1);
    const ratio = this.trailer ? 1 : this.scale * Math.min(2.25, devicePixelRatio, Math.sqrt(this.budget / (w * h)));
    this.renderer.setSize(Math.round(w * ratio), Math.round(h * ratio), false);
    this.camera.aspect = this.w / this.h;
  }
  adapt(seconds) {
    this.avg = (this.avg || .017) * .94 + .06 * Math.min(seconds, .1);
    this.frames = ((this.frames || 0) + 1) % 36;
    if (this.frames) return;
    const scale = clamp(this.scale + (this.avg > .024 ? -.12 : this.avg < .0175 ? .06 : 0), .64, 1);
    if (Math.abs(this.scale - scale) > .025) { this.scale = scale; this.resize(); }
  }
  render(r, peers, mode, t, opts = {}) {
    const { cast, camera: cam } = this, title = mode === 'title', pov = ['pov', 'vertigo', 'finish'].includes(mode);
    const portrait = cam.aspect < .86, p = pose(r);
    if (title) Object.assign(p, { bar: 312, l: 313, r: 311, p: 312, a: -.43 + .19 * Math.sin(t * 1.92) });
    this.sky(t); this.arch(p.p, t);
    cast.reset();
    const root = pivot(p.p, p.sway);
    root.y -= p.drop;
    const tags = [];
    if (pov) hands(cast, p, r, t, portrait, opts.intro || 0);
    else athlete(cast, p, t, title);
    for (const peer of peers) {
      const point = athlete(cast, peer, t);
      point.y += .45;
      tags.push({ ...peer, point });
    }
    cast.flush();
    cam.clearViewOffset();
    cam.rotation.order = 'YXZ';
    let fov = 55, roll = 0;
    if (title) {
      const motion = Math.sin(.31 * t);
      const at = root.clone().add(V(0, -1.08, 0));
      cam.position.copy(root).add(portrait ? V(-3.58, .04, -1.02) : V(-3.39, .09 + .13 * motion, -.75 + .32 * motion));
      cam.lookAt(at);
      fov = portrait ? 72 : 53;
      roll = portrait ? -.32 : -.235;
      cam.setViewOffset(this.w, this.h, this.w * (portrait ? -.099 : -.202), this.h * (portrait ? -.097 : -.042), this.w, this.h);
    } else if (pov) {
      const v = mode === 'vertigo' ? 1 : (opts.down || 0), s = slope(p.p);
      const sway = p.sway, bob = Math.sin(t * 2.7) * .012, a = p.a;
      const shock = r.fall ? Math.sin((2.35 - r.fall) * 30) * .03 : 0;
      const dropping = clamp(p.drop / 3);
      const arc = frame(root, s);
      const flight = r.move ? .5 * (r.move.count - 1) * Math.sin(r.move.t * Math.PI) : 0;
      cam.position.copy(V(-.016, -.564 + .062 * a * a + bob + shock - flight * .115, .606 - a * .095 + .066 * v).applyMatrix4(arc));
      const pitch = s + .23 - a * .05 - .13 * r.wind - dropping * 1.14;
      cam.rotation.set(mix(pitch, -1.48, v), .076 + .21 * sway + v * .3, 0);
      roll = -.17 * sway + Math.sin(t * 3.1) * .014 + shock * 2 - .26 * v + flight * (r.move?.hand ? .09 : -.09);
      fov = (portrait ? 111 : 96) + 3 * a + (r.pump ? 4 : 0) + 11 * dropping + 8 * flight;
    } else if (mode === 'wide') {
      cam.position.set(-320, 255, 109); cam.lookAt(0, 191, 0); fov = 46;
    } else {
      const overtake = mode === 'overtake';
      const distance = opts.distance ?? (portrait ? 5.6 : 4.25) - (opts.down || 0) * 2;
      const az = opts.azimuth ?? (overtake ? -.98 : -.43);
      const lift = opts.lift ?? (overtake ? -.62 : .15 + 3 * (opts.down || 0));
      cam.position.copy(root).add(V(-Math.cos(az) * distance, lift, Math.sin(az) * distance));
      cam.lookAt(root.clone().add(V(overtake ? .6 : 0, -1.06, -.25)));
      fov = portrait ? 69 : 58;
    }
    if (opts.position) cam.position.fromArray(opts.position);
    if (opts.target) cam.lookAt(...opts.target);
    cam.rotation.y += opts.yaw ?? 0;
    cam.rotation.x += opts.pitch ?? 0;
    cam.rotation.z += roll + (opts.roll ?? 0);
    cam.fov = opts.fov ?? fov;
    cam.updateProjectionMatrix();
    this.renderer.render(this.scene, cam);
    for (const { point } of tags) point.project(cam);
    return tags;
  }
}
