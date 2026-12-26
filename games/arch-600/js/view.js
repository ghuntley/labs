import * as T from '../vendor/three.module.min.js';
import { pivot, athlete, hands, fallingHands, lanyard } from './climber.js';
import { gorge, onRiver } from './gorge.js';
import { bridge } from './bridge.js';
import { Batch, V, frame } from './shapes.js';
import { pose, slope, clamp, mix, ease, flightProgress, isRoped, ROPE_DROP } from './race.js';

// A short radial burst of spray over the river, dust over the rock bed.
function burst(batch, at, age) {
  const wet = onRiver(at.x, at.z);
  for (let i = 0; i < 64; i++) {
    const a = i * 2.4, radius = (1.7 + i % 9) * age;
    const y = .37 + age * (1.8 + i % 8 - 10 * age);
    if (y < 0) continue;
    const size = (.12 + (i % 5) * .064) * (1 - age);
    const pos = V(at.x + radius * Math.cos(a), y, at.z + radius * Math.sin(a));
    batch.add('ball', wet ? (i % 2 ? 0xffffff : 0x69e8ff) : (i % 2 ? 0xfad7aa : 0xa38c76),
      pos, size, size * (wet ? 2.5 : 1), size);
  }
}

// A palm-sized spray anchored to the caught rung, using the existing cast batch.
function chalkPop(batch, bar, x, t) {
  const palm = frame(pivot(bar, x), slope(bar));
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4, d = .066 + (.14 + i % 4 * .044) * Math.sqrt(t);
    const pos = V(Math.cos(a) * d, Math.sin(a) * d * .8 - .11 * t * t, .085 + i % 4 * .02 * t);
    const size = (.008 + i % 3 * .002) * (1 - t);
    if (i % 3) batch.add('ball', 0xffffff, pos, size, size, size, null, palm);
    else batch.add('box', 0xffd629, pos, size * 4, size, size, [0, 0, a], palm);
  }
}

export class View {
  constructor(canvas, trailer) {
    // Safari doesn't report deviceMemory. Bound geometry and framebuffer
    // costs on phones from the very first frame (before adaptation kicks in).
    const mobile = !trailer && matchMedia('(pointer: coarse)').matches;
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: trailer || (!mobile && devicePixelRatio < 1.6),
      powerPreference: mobile ? 'default' : 'high-performance', preserveDrawingBuffer: trailer });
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
    this.sky = gorge(scene, compact || mobile);
    this.arch = bridge(scene);
    this.cast = new Batch(scene, 512);
    this.trailer = trailer;
    this.budget = compact ? 610000 : mobile ? 1000000 : 1900000;
    this.scale = 1;
    this.resize();
  }
  resize(w, h) {
    const canvas = this.renderer.domElement;
    // During rotation WebKit can briefly report an empty viewport. Keep
    // the last good buffer until the CSS canvas has its new dimensions.
    w ??= this.trailer ? 1920 : canvas.clientWidth;
    h ??= this.trailer ? 1080 : canvas.clientHeight;
    if (this.w && (!w || !h)) return;
    this.w = Math.max(1, w || innerWidth);
    this.h = Math.max(1, h || innerHeight);
    const ratio = this.trailer ? 1 : this.scale * Math.min(2, devicePixelRatio || 1, Math.sqrt(this.budget / (this.w * this.h)));
    const width = Math.max(1, Math.round(this.w * ratio)), height = Math.max(1, Math.round(this.h * ratio));
    if (width !== canvas.width || height !== canvas.height) this.renderer.setSize(width, height, false);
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
    const roped = isRoped(p.bar), plunge = r.fall && !roped;
    this.sky(t); this.arch(p.p, t);
    cast.reset();
    const root = pivot(p.p, p.sway);
    root.y -= p.drop;
    root.z -= p.drift;
    const tags = [];
    if (!title && !r.fall && !r.finished && mode !== 'wide') {
      const target = r.bar + (r.move?.count ?? 1), side = r.next ? 1 : -1;
      const x = side * (pov && portrait ? .23 : .334);
      cast.link(0xffbe0f, pivot(target, x - .154), pivot(target, x + .154), .038);
      for (const end of [-1, 1]) {
        const edge = x + .13 * end;
        cast.link(0x10283a, pivot(target, edge - .009), pivot(target, edge + .009), .04);
      }
    }
    if (r.fall?.impact) burst(cast, root, r.fall.after);
    else if (!pov) athlete(cast, p, t, title);
    else if (!plunge) hands(cast, p, r, t, portrait, opts.intro || 0);
    for (const peer of peers) {
      const point = athlete(cast, peer, t);
      point.y += .45;
      tags.push({ ...peer, point });
    }
    cam.clearViewOffset();
    cam.rotation.order = 'YXZ';
    const m = r.move, arcPulse = m ? Math.sin(Math.PI * flightProgress(m)) : 0;
    let fov = 55, roll = 0;
    if (title) {
      const motion = Math.sin(.31 * t);
      const at = root.clone().add(V(0, -1.08, 0));
      cam.position.copy(root).add(portrait ? V(-3.58, .04, -1.02) : V(-3.39, .09 + .13 * motion, -.75 + .32 * motion));
      cam.lookAt(at);
      fov = portrait ? 72 : 53;
      roll = portrait ? -.32 : -.235;
      cam.setViewOffset(this.w, this.h, this.w * (portrait ? -.099 : -.202), this.h * (portrait ? -.097 : -.042), this.w, this.h);
    } else if (plunge && mode !== 'wide') {
      const { age, speed, impact, after } = r.fall;
      const dive = ease(age / .78), rush = speed / 65;
      const shake = impact ? .11 * Math.exp(-7 * after) : .011 * rush;
      if (pov) {
        cam.position.copy(root).add(V(0, -.55, .55 * (1 - dive)));
        cam.position.y = Math.max(1.9, cam.position.y);
        const pitch = mix(slope(p.p) + .2, -1.12 - .39 * rush, dive);
        cam.rotation.set(pitch + .16 * Math.sin(age * 5) * dive, .08 + age * .79, 0);
        fov = (portrait ? 107 : 94) + 18 * rush;
      } else {
        cam.position.copy(root).add(V(-4 * Math.cos(age * 2), .1 + 4 * dive, -4 * Math.sin(age * 2)));
        cam.lookAt(root.x, root.y - .95, root.z);
        fov = 62 + 18 * rush;
      }
      roll = .52 * Math.sin(age * 4.6) + shake * Math.cos(t * 59);
      cam.rotation.x += shake * Math.sin(t * 73);
      if (impact) fov -= 26 * Math.exp(-after * 6);
    } else if (pov) {
      const v = mode === 'vertigo' ? 1 : (opts.down || 0), s = slope(p.p);
      const sway = p.sway, bob = Math.sin(t * 2.7) * .012, a = p.a;
      const arc = frame(root, s);
      const flight = m ? .36 * m.count * arcPulse : 0;
      cam.position.copy(V(-.016, -.564 + .062 * a * a + bob - flight * .115, .606 - a * .18 + .066 * v).applyMatrix4(arc));
      const pitch = s + .23 - a * .05 - .13 * r.wind;
      cam.rotation.set(mix(pitch, -1.48, v), .076 + .21 * sway + v * .3, 0);
      roll = -.17 * sway + Math.sin(t * 3.1) * .014 - .26 * v + flight * (m?.hand ? .09 : -.09);
      fov = (portrait ? 111 : 96) + 3 * a + 2 * Math.abs(p.pitch) + 8 * flight;
    } else if (mode === 'wide') {
      cam.position.set(-320, 255, 109); cam.lookAt(0, 191, 0); fov = 46;
    } else {
      const overtake = mode === 'overtake';
      const distance = opts.distance ?? (portrait ? 4.6 : 3.92) - (opts.down || 0) * 1.65;
      const az = opts.azimuth ?? (overtake ? -.98 : .52);
      const lift = opts.lift ?? (overtake ? -.62 : -.3 + 3 * (opts.down || 0));
      // Ease the tracking trolley onto a new grip instead of snapping the
      // camera by a whole rung at contact. The climber stays world locked.
      if (mode === 'drone' && !r.fall && opts.catchAge < .24) {
        const trail = (1 - ease(opts.catchAge / .24)) * .38;
        root.y -= Math.tan(slope(p.p)) * trail;
        root.z += trail;
      }
      cam.position.copy(root).add(V(-Math.cos(az) * distance, lift, Math.sin(az) * distance));
      cam.lookAt(root.clone().add(V(overtake ? .6 : 0, -1.06, -.25)));
      fov = portrait ? 69 : 58;
      // Keep the climber between the safety badge and the meter when the
      // browser bars shrink the playfield, especially in landscape.
      if (mode === 'drone' && !this.trailer) {
        const short = portrait ? clamp((760 - this.h) / 160) : clamp((480 - this.h) / 120);
        if (!portrait) fov += 10 * short;
        if (short) cam.setViewOffset(this.w, this.h, 0, this.h * .06 * short, this.w, this.h);
      }
    }
    if (r.fall?.roped && mode !== 'wide') {
      // Keep the cable in sight instead of pitching into the freefall camera.
      cam.rotation.x += (pov ? .4 : .14) * ease(p.drop / ROPE_DROP);
      if (r.fall.caught && !opts.reduced) {
        const kick = Math.exp(-15 * r.fall.after);
        fov -= 9 * kick;
        cam.rotation.x += .08 * kick;
        roll += .055 * kick * Math.cos(r.fall.after * 58);
      }
    }
    if (!r.fall && !opts.reduced && (mode === 'pov' || mode === 'drone')) {
      if (m) fov += arcPulse * ((pov ? 0 : 1.6 * m.count) + (m.perfect ? 2.5 : 0));
      if (opts.catchAge < .24) {
        const u = opts.catchAge / .24, kick = (1 - u) ** 3, side = r.next ? -1 : 1;
        fov -= kick * (pov ? 2.4 : 1.6);
        cam.rotation.x += kick * .018;
        roll += side * kick * .012;
        chalkPop(cast, r.bar, side * (pov && portrait ? .23 : .33), u);
      }
    }
    if (opts.position) cam.position.fromArray(opts.position);
    if (opts.target) cam.lookAt(...opts.target);
    cam.rotation.y += opts.yaw ?? 0;
    cam.rotation.x += opts.pitch ?? 0;
    cam.rotation.z += roll + (opts.roll ?? 0);
    cam.fov = opts.fov ?? fov;
    cam.updateProjectionMatrix();
    if (pov && roped) {
      cam.updateMatrixWorld();
      const clip = V(-Math.min(.46, cam.aspect * .44), -.76, -.46).applyMatrix4(cam.matrixWorld);
      lanyard(cast, p, clip);
    } else if (pov && plunge && !r.fall.impact) {
      cam.updateMatrixWorld();
      fallingHands(cast, cam.matrixWorld, r, portrait);
    }
    cast.flush();
    this.renderer.render(this.scene, cam);
    for (const { point } of tags) point.project(cam);
    return tags;
  }
}
