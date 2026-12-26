import { T, lens } from './gfx.js';
import { tuning } from './tuning.js';
import { city } from './city.js';
import { ramp } from './ramp.js';
import { Deck } from './deck.js';
import { HEAD } from './pins.js';
import { Skater, colors, shadow } from './rider.js';
import { clamp, mix, smooth, track, courses, DECK, timing } from './physics.js';

const tau = Math.PI * 2;
export class View {
  constructor(canvas, trailer) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: devicePixelRatio < 1.6, powerPreference: 'high-performance', preserveDrawingBuffer: trailer });
    if (!gl) throw Error('WebGL 2 unavailable');
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    this.software = info && /swiftshader|software|llvmpipe/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
    this.budget = trailer ? 4096000 : this.software ? 1450000 : 2080000;
    this.capture = trailer;
    this.quality = 1;
    this.renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: false });
    this.camera = new T.PerspectiveCamera(84, 1, .044, 3000);
    this.lens = { value: .52 };
    const scene = this.scene = new T.Scene();
    scene.background = new T.Color(0x92ceff);
    scene.fog = new T.FogExp2(0xb3dcfa, .00183);
    const light = new T.DirectionalLight(0xfff2df, 2.35);
    light.position.set(8, 11, 4);
    scene.add(light, new T.HemisphereLight(0xe0f2ff, 0xb5c6e6, 1.98));
    this.sky = city(scene);
    this.ramp = ramp(scene);
    this.deck = new Deck(scene);
    this.shadow = shadow(scene);
    this.local = new Skater(scene, colors[0]);
    this.rivals = [];
    this.labels = document.getElementById('labels');
    this.resize();
  }
  resize() {
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
    this.idleFrame = null;
    const ratio = Math.min(2, devicePixelRatio, Math.sqrt(this.budget / (w * h))) * this.quality;
    this.renderer.setSize(Math.round(w * ratio), Math.round(h * ratio), false);
    this.camera.aspect = w / h;
    this.portrait = clamp((1.52 - w / h) / .98);
  }
  reset(r) {
    this.idleFrame = null;
    if (r.tier !== this.tier || r.frame !== this.frame) {
      this.tier = r.tier; this.frame = r.frame;
      this.ramp(r);
      lens(this.scene, this.lens);
    }
    this.deck.dust = null;
  }
  cameraPose(r, mode, t) {
    const c = this.camera, { x, y, d, a, v, s, slam } = r;
    const steady = this.reducedMotion, lean = steady ? 0 : r.lean, m = tuning.motion;
    const p = this.portrait, rolling = r.phase === 'plunge', ready = r.phase === 'lip';
    const air = r.phase === 'air', run = courses[r.tier], fromLip = smooth((s - run.start + .75) / 10);
    const speed = steady ? 0 : clamp(v / 42), bob = steady ? 0 : Math.sin(t * 2.24) * .017;
    const shake = steady ? 0 : (r.scrape || 0) * m.scrapeShakeMPerSec +
      (slam > 0 ? m.impactShakeM * Math.exp(-slam * m.shakeDecayPerSec) : 0);
    const shakeX = Math.sin(t * m.shakeXRadPerSec) * shake, shakeY = Math.sin(t * m.shakeYRadPerSec) * shake;
    this.lens.value = .2;
    c.up.set(0, 1, 0);
    if (mode === 'rack' || mode === 'impact' || r.phase === 'impact' || r.phase === 'result') {
      const overview = mode === 'rack', pull = overview || steady ? 1 : smooth(slam * 1.9);
      this.lens.value = .09;
      c.fov = 56 + p * 23;
      c.position.set((overview ? 0 : -3.8 + pull * 4.9) + shakeX, DECK + (overview ? 14 : 6.7 + 5 * pull) + shakeY,
        -HEAD + 5.6 + pull * 2.8 + p * 4.7);
      c.lookAt(x * .1, DECK + 1.5, -HEAD - 2.3 - pull);
    } else if (mode === 'chase') {
      c.fov = 69 + p * 12;
      const back = track(s - 4.45, r.tier), up = 2.25;
      c.position.set(x * .78 + 1.06, back.y + up * Math.cos(back.a), -back.d + up * Math.sin(back.a));
      if (air || r.phase === 'lane') c.position.set(x + 1.1, y + 2.1, -d + 4.5);
      else c.up.set(0, Math.cos(a), Math.sin(a));
      c.lookAt(x, y + 1.05, -d - .5);
      c.rotateZ(lean * -.06);
    } else if (mode === 'kicker') {
      c.fov = 51;
      c.position.set(10.3, DECK + 1, -55);
      c.lookAt(x * .81, y + .75, -d);
    } else {
      this.lens.value = .44;
      c.fov = 105 + p * 7 + speed * 3.8;
      const onDeck = ready || rolling;
      const pitch = -.751 + .016 * p;
      const h = 1.78 - .45 * r.tuck + bob;
      const leanIn = ready && !steady ? timing(r) * .13 : 0;
      const movement = Math.sin(s * tau / 2.4) * speed * .009;
      const drop = clamp(-a / 1.22);
      if (onDeck) {
        c.position.set(x + shakeX + lean * .32 + bob, y + h * Math.cos(a) + shakeY + movement,
          mix(-run.topD - 4.05, -d + h * Math.sin(a), fromLip) - leanIn);
        const look = mix(pitch, a * (.61 - .07 * drop) - .11, fromLip);
        c.rotation.set(look + bob * .13, -.06 * lean, -lean * .105 + bob * .18 + shakeX * .2, 'YXZ');
      } else {
        if (!steady) c.fov = mix(c.fov, 69 + p * 23, smooth((d - 46) / 29)) + smooth((d - 85) / 8) * 15;
        c.position.set(x + shakeX, y + 1.48 + shakeY, -d + .32);
        const look = Math.atan2(DECK - y + .1, HEAD - d + 3);
        const pitch = mix(.22, look, smooth((d - 46) / 14));
        if (steady) c.rotation.set(pitch, 0, 0, 'YXZ');
        else c.rotation.set(pitch + r.flip * tau, r.spin * tau - r.vx * .016, .19 * Math.sin(r.grab * Math.PI) - lean * .1 + shakeX, 'YXZ');
      }
    }
    c.updateProjectionMatrix();
    if (mode === 'pov' && !slam) c.projectionMatrix.elements[0] *= 1 + (1 - p) * .14;
    c.updateMatrixWorld(); this.sky.position.copy(c.position);
  }
  project(point) {
    const c = this.camera, v = point.applyMatrix4(c.matrixWorldInverse);
    const w = mix(-v.z, v.length(), this.lens.value);
    if (w < .12 || v.z > 0) return null;
    return [50 + 50 * v.x * c.projectionMatrix.elements[0] / w, 50 - 50 * v.y * c.projectionMatrix.elements[5] / w];
  }
  draw(r, mode, now, others) {
    // Don't redraw the whole park for the timing needle or the rider's
    // breathing. Invalidate on lean, camera, tier, resize or any live action.
    const idle = r.phase === 'lip' || r.phase === 'result';
    if (this.software && !this.capture) {
      const quality = idle ? 1 : .69;
      if (quality !== this.quality) { this.quality = quality; this.resize(); }
    }
    const still = !this.capture && idle && Math.abs(r.lean) < .001 && others.every(p => p.phase === 'lip' || p.phase === 'result') &&
      (!this.deck.dust || now - this.deck.dust.clock > 1.9);
    const key = still ? [mode, this.reducedMotion, r.run, r.phase, ...others.map(p => `${p.seat}:${p.run}:${p.phase}`)].join('/') : null;
    if (key && key === this.idleFrame) return;
    this.idleFrame = key;
    this.cameraPose(r, mode, now);
    this.deck.update(r, now, this.reducedMotion);
    this.shadow(r);
    if (mode !== 'pov' || r.phase === 'impact') this.local.pose(r);
    else this.local.root.visible = false;
    for (let i = 0; i < Math.max(others.length, this.rivals.length); i++) {
      const peer = others[i];
      if (!this.rivals[i]) {
        const label = document.createElement('span'); this.labels.append(label);
        this.rivals.push({ rig: new Skater(this.scene), label });
        lens(this.scene, this.lens);
      }
      const { rig, label } = this.rivals[i];
      rig.root.visible = false; label.hidden = true;
      if (!peer) continue;
      rig.color = colors[peer.color];
      // Ease overlapping starts into adjacent lanes; never park another
      // rider's helmet directly inside the local camera.
      const offset = (i % 2 ? -1 : 1) * (1.23 + Math.floor(i / 2) * 1.07) *
        (1 - smooth(Math.abs(peer.d - r.d) / 4)) * (1 - smooth(Math.abs(peer.x - r.x) / 1.35));
      rig.pose(peer, offset);
      if (!rig.root.visible) continue;
      const hit = this.project(rig.root.position.clone().add(new T.Vector3(0, 2.26, 0)));
      if (!hit || hit.some(n => n < 2 || n > 98)) continue;
      label.hidden = false;
      if (label.textContent !== peer.name) label.textContent = peer.name;
      label.style.cssText = `left:${hit[0]}%;top:${hit[1]}%;--accent:#${rig.color.toString(16).padStart(6, '0')}`;
    }
    this.renderer.render(this.scene, this.camera);
  }
}
