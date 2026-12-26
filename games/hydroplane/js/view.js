import * as T from '../vendor/three.module.min.js';
import { box, group, panel, surface, rng } from './mesh.js';
import { ferry, harbor, runway, tug } from './harbor.js';
import { ocean } from './ocean.js';
import { makeCar, crumple } from './cars.js';
import { effects, release, tumble } from './effects.js';
import { clamp, deck, pierHeight, rad, ramp } from './physics.js';
import { tuning } from './tuning.js';

export function createView(canvas) {
  // Three r170 needs WebGL 2. Some phones can allocate the default framebuffer
  // but not a multisampled one. Don't probe with a second canvas/context.
  let gl;
  try { gl = canvas.getContext('webgl2', { antialias: true }); } catch { /* retry without MSAA */ }
  if (!gl) gl = canvas.getContext('webgl2', { antialias: false });
  if (!gl || gl.isContextLost()) throw new Error('WebGL 2 unavailable');
  const renderer = new T.WebGLRenderer({ canvas, context: gl });
  // By default Three only logs link failures and keeps drawing a blank scene.
  renderer.debug.onShaderError = (context, program) => {
    throw new Error(context.getProgramInfoLog(program) || 'WebGL shader link failed');
  };
  renderer.setClearColor(0, 0);
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(45, 1, .08, 800);
  camera.layers.enable(1);
  const sun = new T.DirectionalLight(0xfff4da, 2.15);
  sun.position.set(1.5, 9, 10);
  const ambient = new T.HemisphereLight(0xeaf5ff, 0x8293b9, 1.96);
  scene.add(sun, ambient);
  const fog = new T.FogExp2(0xbde2fa, .0045), deep = new T.FogExp2(0x012742, .085);
  const water = ocean(scene, renderer), fx = effects(scene);
  const quay = harbor(scene), pier = runway(scene), boat = ferry(scene), tugboat = tug(scene);
  const shade = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, map: surface(128,128,c => {
    const grad = c.createRadialGradient(64,64,18,64,64,64);
    grad.addColorStop(0,'#050c1cfa'); grad.addColorStop(.56,'#050c1cbd'); grad.addColorStop(1,'#05091b00');
    c.fillStyle = grad; c.fillRect(0,0,128,128);
  }) });
  const shadow = panel(scene, shade, 0, 0, 0, 3.55, 6.65);
  shadow.rotation.x = -Math.PI / 2;
  const seabed = box(scene, 0x286276, 0, -11, 0, 150, 1, 150);
  const gulls = group(scene), rand = rng(19);
  for (let i = 0; i < 13; i++) {
    const bird = group(gulls, rand() * 88 - 44, 8 + rand() * 14, -65 - rand() * 40);
    for (const sign of [-1,1]) {
      box(bird, 0x18334a, .24 * sign, .12, 0, .58, .095, .13).rotation.z = sign * .44;
      box(bird, 0x18334a, .69 * sign, .19, 0, .4, .054, .13).rotation.z = sign * -.22;
    }
  }
  const aim = new T.Vector3(), follow = new T.Vector3(), debris = [];
  let model, carId, wasHit = 0, dunk = false, burst = false, t = 0, lastPhase = '', targetFov, w, h;
  let staticTitle = false;
  function change(i) {
    staticTitle = false;
    if (i !== carId || wasHit) {
      for (const { part } of debris) {
        part.traverse(m => m.geometry?.dispose());
        scene.remove(part);
      }
      debris.length = 0;
      if (model) {
        model.root.traverse(m => m.geometry?.dispose());
        model.paint.dispose();
        scene.remove(model.root);
      }
      model = makeCar(scene, i);
      carId = i;
      wasHit = 0;
    }
    burst = dunk = false;
    lastPhase = '';
    fx.clear();
  }
  // Keep the controls at native resolution. Back off only the 3D buffer if
  // sustained frame times show that a high-DPI device can't keep up.
  const limit = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE);
  let slowSec = 0, budget = 1800000, reduced = false;
  function resize(force) {
    // Layout can be zero for a frame during rotation or BFCache restoration.
    const width = canvas.clientWidth || window.innerWidth || 1;
    const height = canvas.clientHeight || window.innerHeight || 1;
    if (!force && width === w && height === h) return;
    w = width; h = height;
    camera.aspect = w / h;
    const ratio = Math.min(2, window.devicePixelRatio || 1, limit / Math.max(w, h), Math.sqrt(budget / (w * h)));
    renderer.setDrawingBufferSize(w, h, ratio);
    if (!gl.drawingBufferWidth || !gl.drawingBufferHeight) throw new Error('WebGL drawing buffer unavailable');
    staticTitle = false;
  }
  function showcase(car, dt) {
    const a = camera.aspect, portrait = a <= 1.03;
    const focal = portrait ? Math.min(.57, a * 1.025) : Math.min(1.24, .684 * a);
    const horizon = portrait ? .388 : .356;
    targetFov = 2 * Math.atan(.5 / focal) / rad;
    const y = portrait ? 2.28 : 1.89;
    const d = portrait ? 6.18 : 6.85;
    camera.position.set(0, y, d);
    camera.rotation.set(-Math.atan((.5 - horizon) / focal), 0, 0);
    car.position.set(portrait ? .39 : 1.48 + .39 * (a - 1.4), .138 + .018 * Math.sin(t * 2.45), 0);
    car.rotation.set(.044 + .011 * Math.sin(t * 2), -.73 + .024 * Math.sin(t * .46), -.031, 'YXZ');
    const range = portrait ? 92 : 101;
    boat.position.set((portrait ? .15 : .216) * range * a / focal, -.27, -range + d + ramp);
    boat.rotation.y = -.64;
    boat.scale.setScalar(portrait ? 1.14 : 1.01);
    quay.position.set(portrait ? 16 : 5, 0, -112);
    tugboat.position.set(portrait ? -15 : 39, 0, portrait ? -43 : -45);
    tugboat.rotation.y = -1.02;
    gulls.position.set(Math.sin(t * .1) * 10, 0, 0);
    for (const wheel of model.wheels) wheel.rotation.x -= dt * 8;
  }
  function chase(car, s, dt) {
    const portrait = camera.aspect < 1, wreck = s.phase === 'wreck', wet = s.phase === 'sink';
    const x = s.x, z = -s.d, y = s.y;
    boat.position.set(0, 0, -s.gap);
    boat.rotation.y = 0; boat.scale.setScalar(1);
    tugboat.position.set(15, 0, 21); tugboat.rotation.y = -.27;
    quay.position.set(0, 0, -s.gap - 30);
    gulls.position.set(0, 0, z - 40);
    const below = wet && s.age > .25;
    car.position.set(x, y, z);
    car.rotation.set(s.pitch * rad, s.yaw, s.roll, 'YXZ');
    // Keep the model tumbling about its centre rather than its tyres.
    if (wreck || wet) {
      const centre = new T.Vector3(0, .69, 0).applyQuaternion(car.quaternion);
      car.position.sub(centre); car.position.y += .69;
    }
    for (const wheel of model.wheels) if (wheel.parent === car) wheel.rotation.x -= dt * s.speed / model.radius;
    if (wet && !burst) {
      if (!reduced) fx.burst(s, false);
      burst = true;
    }
    if (below !== dunk) { fx.clear(); dunk = below; }
    if (s.hits > wasHit) {
      crumple(model, s.impact / s.hits, Math.sign(x));
      release(scene, model, debris, s);
      if (!reduced) fx.burst(s, true);
      wasHit = s.hits;
    }
    if (wreck) tumble(debris, s, dt);
    const lens = tuning.camera;
    targetFov = portrait ? 72 : 50;
    if (!reduced) targetFov += Math.min(lens.maxSpeedFovDeg, s.speed * lens.speedFovDegPerMps) + (s.boosting ? lens.boostFovDeg : 0);
    const reach = portrait ? Math.max(7.2, 3.18 / camera.aspect) : 7.45;
    if (dunk) {
      if (!reduced) targetFov = portrait ? 74 : 50;
      follow.set(x + reach * .58, Math.min(-.6, y + 3.2), z + reach * .87);
      aim.set(x, y + .73, z);
    } else if (wreck) {
      const shake = reduced ? 0 : Math.sin(t * lens.shakeRadPerSec) * Math.exp(-s.age * lens.shakeDecayPerSec) * lens.shakeM;
      follow.set(clamp(x - Math.sign(x || 1) * (1 + s.age * 1.4), -6, 6),
        clamp(y + 2.5 + shake, deck + 2, deck + 6.9), z + reach * .84);
      aim.set(x, y + .6, z);
    } else {
      const pier = s.phase === 'pier', air = s.phase === 'fly' || s.phase === 'ramp';
      const base = air ? clamp(y, 0, deck + 3.5) : pier ? pierHeight : 0;
      const sway = reduced ? 0 : s.vx;
      follow.set(x - sway * lens.trailSec, base + (portrait ? 3.22 : 3.05) + (air ? .44 : 0), z + reach);
      aim.set(x + sway * lens.leadSec, base + (portrait ? 1.65 : .99), z - 2.95);
    }
    const cut = !lastPhase || (dunk && lastPhase !== 'below');
    const f = cut ? 1 : 1 - Math.exp(-lens.followPerSec * dt);
    camera.position.lerp(follow, f);
    // Follow longitudinal motion without introducing a speed-dependent lag.
    if (!wreck && !wet) camera.position.z = follow.z;
    camera.lookAt(aim);
    lastPhase = dunk ? 'below' : s.phase;
    shadow.position.set(x, (s.d < s.gap ? pierHeight : deck) + .037, z);
    shadow.visible = s.phase === 'pier' || wreck || s.phase === 'fly';
    shade.opacity = clamp(1 - (s.y - shadow.position.y) / 6, .16, .96);
    seabed.position.set(x, -11, z);
  }
  function draw(s, dt, reduceMotion = false) {
    const { slowRunSec, slowTitleSec, reduceBudgetAfterSec } = tuning.render;
    slowSec = dt > (s ? slowRunSec : slowTitleSec) ? slowSec + dt : 0;
    const downscale = slowSec >= reduceBudgetAfterSec && budget > 400000;
    if (downscale) {
      slowSec = 0;
      budget = Math.max(400000, Math.floor(budget * .52));
    }
    resize(downscale);
    const menu = !s, car = model.root;
    if (staticTitle && menu && reduceMotion) return;
    if (reduced !== reduceMotion) fx.clear();
    reduced = reduceMotion;
    staticTitle = reduced && menu;
    if (staticTitle) dt = 0;
    t += dt;
    shadow.visible = false;
    if (menu) showcase(car, dt); else chase(car, s, dt);
    tugboat.position.y += Math.sin(t * 1.5) * .12;
    tugboat.rotation.z = Math.sin(t * 1.21) * .021;
    for (let i = 0; i < gulls.children.length; i++) gulls.children[i].rotation.z = Math.sin(i + t * 1.7) * .3;
    scene.fog = dunk ? deep : fog;
    seabed.visible = dunk;
    pier.visible = !menu && !dunk && s.d < 26;
    boat.visible = quay.visible = tugboat.visible = gulls.visible = !dunk;
    sun.intensity = dunk ? .19 : 2.15;
    ambient.intensity = dunk ? .47 : 1.96;
    camera.fov += (targetFov - camera.fov) * (menu || dunk || reduced ? 1 : 1 - Math.exp(-dt * tuning.camera.followPerSec));
    camera.updateProjectionMatrix();
    if (!reduced) fx.update(dt, s, car, dunk, renderer.domElement.height * camera.projectionMatrix.elements[5] * .5);
    water(camera, t, car, menu || s.phase === 'skim' ? 1 : 0, menu, dunk);
    renderer.render(scene, camera);
  }
  return { draw, change };
}
