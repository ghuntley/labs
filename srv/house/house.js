import { clamp, floorY, levels, move, places, roomAt, route } from './walk.js';

const $ = selector => document.querySelector(selector);
const body = document.body;
const canvas = $('#view');
const sheet = $('#sheet');
const picker = $('#picker');
const tip = $('#tip');
const stick = $('#stick');
const person = $('#person');
const cards = $('#cards');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const planKey = place => String.fromCharCode(65 + place.id);
const player = { ...places[0], storey: 0 };
const held = new Set();
let scene, panel, current, planLevel, planBox, drag, thumb;
let path = [];
let walking = false, dirty = true, lastTime, movingUntil = 0, zoom = 1, eye = 0;
let stickX = 0, stickY = 0, quality = 1, smoothFrames = 0, frame;

// Keep native clicks and one-finger scrolling inside the panels. Safari can
// otherwise turn a simultaneous stick and look gesture into page zoom.
const capture = { capture: true, passive: false };
const onPath = (event, selector) => event.composedPath().some(n => n.matches?.(selector));
for (const type of ['gesturestart', 'gesturechange', 'gestureend', 'dragstart', 'selectstart', 'contextmenu']) {
  document.addEventListener(type, event => event.preventDefault(), capture);
}
for (const type of ['touchstart', 'touchmove']) {
  document.addEventListener(type, e => {
    if (type === 'touchstart' && onPath(e, 'button')) return;
    if ((e.scale && e.scale !== 1) || (e.touches.length > 1 && !onPath(e, '[data-game-controls]'))) e.preventDefault();
  }, capture);
}
let tapTime = -Infinity;
document.addEventListener('touchend', e => {
  if (e.touches.length || onPath(e, 'button')) return;
  if (e.timeStamp - tapTime < 350) e.preventDefault();
  tapTime = e.timeStamp;
}, capture);
document.addEventListener('dblclick', e => { if (!onPath(e, 'button')) e.preventDefault(); }, capture);

function press(button, state, symbol) {
  button.setAttribute('aria-pressed', state);
  if (symbol) button.querySelector('use').setAttribute('href', `#${symbol}`);
}
function closePanel() {
  for (const button of document.querySelectorAll('[aria-controls]')) {
    button.setAttribute('aria-expanded', 'false');
    $(`#${button.getAttribute('aria-controls')}`).hidden = true;
  }
  panel = null;
  delete body.dataset.panel;
  body.classList.remove('menu', 'map', 'expanded');
  sheet.classList.remove('large');
  press($('#expand'), false, 'widen');
}
function toggle(button) {
  const next = $(`#${button.getAttribute('aria-controls')}`);
  const show = panel !== next;
  closePanel();
  tip.hidden = true;
  if (!show) return;
  stop();
  panel = next;
  button.setAttribute('aria-expanded', 'true');
  panel.hidden = false;
  panel.scrollTop = 0;
  body.dataset.panel = panel.id;
  if (panel === sheet) {
    body.classList.add('map');
    plan(player.storey);
  } else if (panel === picker) {
    body.classList.add('menu');
    gallery(current.level);
  }
}
for (const button of document.querySelectorAll('[aria-controls]')) button.onclick = () => toggle(button);
for (const button of document.querySelectorAll('[data-close]')) button.onclick = closePanel;

function tabs(element, count, fn) {
  const group = element.querySelector('.tabs');
  for (let i = 0; i < count; i++) {
    const tab = document.createElement('button');
    tab.textContent = levels[i];
    tab.onclick = () => fn(i);
    group.append(tab);
  }
}
function selectTab(element, index) {
  element.querySelectorAll('.tabs button').forEach((tab, i) => press(tab, i === index));
}
function placeButton(place, text) {
  const button = document.createElement('button');
  button.setAttribute('aria-label', place.name);
  const index = document.createElement('b');
  index.textContent = planKey(place);
  button.append(index);
  if (text) button.append(place.name);
  button.dataset.place = place.id;
  button.onclick = () => visit(place);
  return button;
}
function highlight() {
  document.querySelectorAll('[data-place]').forEach(button => {
    if (+button.dataset.place === current.id) button.setAttribute('aria-current', 'location');
    else button.removeAttribute('aria-current');
  });
}
function gallery(index) {
  selectTab(picker, index);
  cards.replaceChildren();
  for (const p of places.filter(p => p.level === index)) {
    const button = placeButton(p, true);
    const image = new Image();
    image.alt = '';
    image.src = `views/${p.name.toLowerCase().replaceAll(' ', '-')}.webp`;
    button.prepend(image);
    cards.append(button);
  }
  highlight();
  cards.scrollTo(0, 0);
  cards.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  updateBrowse();
}
tabs(picker, 3, gallery);
const [earlier, later] = document.querySelectorAll('#browse button');
function updateBrowse() {
  earlier.disabled = cards.scrollLeft < 2;
  later.disabled = cards.scrollLeft + cards.clientWidth >= cards.scrollWidth - 2;
}
function scrollCards(dir) {
  cards.scrollBy({ left: dir * cards.clientWidth * .8, behavior: reduced ? 'instant' : 'smooth' });
}
earlier.onclick = () => scrollCards(-1);
later.onclick = () => scrollCards(1);
cards.onscroll = updateBrowse;

// Plan extents correspond to the two SVG viewBoxes, in metres.
function locate(element, x, z) {
  const [left, top, w, h] = planBox;
  element.style.left = `${clamp((x - left) / w, .01, .99) * 100}%`;
  element.style.top = `${clamp((z - top) / h, .04, .96) * 100}%`;
}
function positionDot() {
  person.hidden = player.storey !== planLevel;
  locate(person, player.x, player.z);
  person.style.transform = `rotate(${-player.yaw}rad)`;
}
function centerPlan() {
  const paper = $('#paper');
  const fraction = player.storey === planLevel ? (player.x - planBox[0]) / planBox[2] : .62;
  paper.scrollLeft = paper.scrollWidth * fraction - paper.clientWidth / 2;
}
function plan(index) {
  planLevel = index;
  selectTab(sheet, index);
  planBox = index ? [-14.5, -1.4, 25.8, 8.5] : [-21.3, -7.3, 44.7, 14.6];
  const image = $('#drawing img');
  image.style.aspectRatio = `${planBox[2]}/${planBox[3]}`;
  image.src = index ? 'upper.svg' : 'ground.svg';
  const pins = $('#pins');
  const legend = $('#legend');
  pins.replaceChildren();
  legend.replaceChildren();
  for (const place of places.filter(p => p.level === index)) {
    const pin = placeButton(place, false);
    pin.title = place.name;
    locate(pin, place.pinX, place.pinZ);
    pins.append(pin);
    legend.append(placeButton(place, true));
  }
  positionDot();
  highlight();
  centerPlan();
}
tabs(sheet, 2, plan);
$('#expand').onclick = () => {
  const big = sheet.classList.toggle('large');
  body.classList.toggle('expanded', big);
  press($('#expand'), big, big ? 'narrow' : 'widen');
  centerPlan();
};

function visit(place) {
  closePanel();
  stop();
  tip.hidden = true;
  Object.assign(player, place, { storey: Number(place.level === 1) });
  eye = floorY(player.x, player.z, player.storey);
  zoom = 1;
  if (!reduced) canvas.animate([{ opacity: .38 }, { opacity: 1 }], { duration: 285, easing: 'ease-out' });
  refresh();
}
$('#prev').onclick = () => visit(places[(current.id + places.length - 1) % places.length]);
$('#next').onclick = () => visit(places[(current.id + 1) % places.length]);
$('#home').onclick = () => visit(places[0]);
$('#light').onclick = () => {
  const button = $('#light');
  const dusk = button.getAttribute('aria-pressed') !== 'true';
  press(button, dusk, dusk ? 'moon' : 'sun');
  button.querySelector('span').textContent = dusk ? 'Dusk' : 'Day';
  button.title = dusk ? 'Switch to day' : 'Switch to dusk';
  tip.hidden = true;
  scene.light(dusk);
  refresh();
};
function fullscreen() {
  const active = !!(document.fullscreenElement || document.webkitFullscreenElement || body.classList.contains('focus'));
  press($('#full'), active, active ? 'narrow' : 'widen');
  $('#full').title = active ? 'Exit fullscreen' : 'Fullscreen';
}
$('#full').onclick = async () => {
  closePanel();
  tip.hidden = true;
  const root = document.documentElement;
  const request = root.requestFullscreen || root.webkitRequestFullscreen;
  try {
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    } else if (request && !body.classList.contains('focus')) await request.call(root);
    else body.classList.toggle('focus'); // iPhone without element fullscreen
  } catch { body.classList.toggle('focus'); }
  fullscreen();
};
for (const type of ['fullscreenchange','webkitfullscreenchange']) document.addEventListener(type, fullscreen);

function startMotion() {
  tip.hidden = true;
  if (panel && panel !== sheet) closePanel();
  path.length = 0;
  refresh(true);
}
function releaseStick() {
  thumb = null;
  stickX = stickY = 0;
  stick.firstElementChild.style.transform = '';
}
function stop() {
  held.clear();
  path.length = 0;
  drag = null;
  releaseStick();
}
function steer(e) {
  if (thumb !== e.pointerId) return;
  const r = stick.getBoundingClientRect();
  const x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2;
  const range = r.width * .32, length = Math.hypot(x, y);
  stickX = length > 3 ? x / Math.max(length, range) : 0;
  stickY = length > 3 ? y / Math.max(length, range) : 0;
  stick.firstElementChild.style.transform = `translate(${stickX * range}px,${stickY * range}px)`;
  refresh(true);
}
stick.onpointerdown = e => {
  if (thumb != null) return;
  startMotion();
  thumb = e.pointerId;
  stick.setPointerCapture(thumb);
  steer(e);
};
stick.onpointermove = steer;
stick.onpointerup = stick.onpointercancel = stick.onlostpointercapture = e => {
  if (e.pointerId === thumb) releaseStick();
};
canvas.onpointerdown = e => {
  if (!scene || drag || e.button !== 0) return;
  if (panel === picker) { closePanel(); return; }
  if (panel && panel !== sheet) closePanel();
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw: player.yaw, pitch: player.pitch, moved: false };
  canvas.setPointerCapture(e.pointerId);
};
canvas.onpointermove = e => {
  if (drag?.id !== e.pointerId) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) < 4) return;
  drag.moved = true;
  const scale = Math.min(.0065, 3.64 / Math.max(innerWidth, innerHeight)) / zoom;
  player.yaw = drag.yaw + dx * scale;
  player.pitch = clamp(drag.pitch + dy * scale, -1.39, 1.39);
  startMotion();
};
canvas.onpointerup = e => {
  if (drag?.id !== e.pointerId) return;
  if (!drag.moved && thumb == null) {
    const hit = scene.pick(e.clientX, e.clientY);
    if (hit && Math.abs(hit.x) <= 32 && Math.abs(hit.z) <= 21 &&
        Math.abs(hit.y - floorY(hit.x, hit.z, player.storey)) < .24) {
      startMotion();
      path = route(player, hit);
      const target = $('#target');
      target.hidden = false;
      target.style.left = `${e.clientX}px`;
      target.style.top = `${e.clientY}px`;
      for (const animation of target.getAnimations()) { animation.cancel(); animation.play(); }
    } else if (panel) closePanel();
  }
  drag = null;
};
canvas.onpointercancel = canvas.onlostpointercapture = e => { if (drag?.id === e.pointerId) drag = null; };
window.addEventListener('wheel', e => {
  if (e.ctrlKey) { e.preventDefault(); return; }
  if (e.target !== canvas || !scene) return;
  e.preventDefault();
  startMotion();
  zoom = clamp(zoom * Math.exp(-e.deltaY * (e.deltaMode ? .024 : .00078)), .83, 1.82);
}, { passive: false });
const keys = ['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight','ShiftLeft','ShiftRight'];
window.addEventListener('keydown', e => {
  if (e.code === 'Escape') {
    body.classList.remove('focus');
    fullscreen();
    closePanel();
    stop();
  }
  if (!scene || !keys.includes(e.code) || e.ctrlKey || e.altKey || e.metaKey || sheet.classList.contains('large')) return;
  if (!e.code.startsWith('Shift')) { e.preventDefault(); startMotion(); }
  held.add(e.code);
});
window.addEventListener('keyup', e => held.delete(e.code));
window.addEventListener('blur', stop);
document.addEventListener('visibilitychange', () => { stop(); lastTime = null; refresh(); });
window.addEventListener('resize', () => {
  if (panel === sheet) centerPlan();
  if (panel === picker) updateBrowse();
  refresh();
});

function step(dt) {
  const down = (a,b) => Number(held.has(a) || held.has(b));
  const forward = down('KeyW','ArrowUp') - down('KeyS','ArrowDown') - stickY;
  const right = down('KeyD','ArrowRight') - down('KeyA','ArrowLeft') + stickX;
  const s = Math.sin(player.yaw), c = Math.cos(player.yaw);
  let dx = c * right - s * forward, dz = -s * right - c * forward;
  let stride = (down('ShiftLeft','ShiftRight') ? 3.75 : 1.83) * dt;
  if (path.length) {
    dx = path[0].x - player.x;
    dz = path[0].z - player.z;
    const distance = Math.hypot(dx, dz);
    if (distance < .025) { path.shift(); return path.length > 0; }
    const ease = path.length === 1 ? 1 - Math.exp(-dt * 7) : 1;
    stride = Math.min(stride / distance, ease);
  } else {
    if (dx === 0 && dz === 0) return false;
    stride /= Math.max(1, Math.hypot(dx,dz));
  }
  const { x, z, storey } = player;
  move(player, dx * stride, dz * stride);
  if (path.length && Math.hypot(player.x-x, player.z-z) < .0001) path.length = 0;
  if (panel === sheet && storey !== player.storey) plan(player.storey);
  return true;
}

// Render only on input, then resolve back to native detail after motion.
function refresh(active = false) {
  dirty = true;
  if (active) movingUntil = performance.now() + 175;
  if (scene && !frame) frame = requestAnimationFrame(render);
}
function render(now) {
  frame = null;
  const dt = Math.min(.085, Math.max(.001, (now - (lastTime ?? now - 16)) / 1000));
  lastTime = now;
  const moved = step(dt);
  if (moved) movingUntil = now + 175;
  const moving = now < movingUntil;
  const y = floorY(player.x, player.z, player.storey);
  const settling = Math.abs(eye - y) > .001;
  eye = settling ? eye + (y - eye) * (1 - Math.exp(-dt * 19)) : y;
  if (dirty || moved || settling || moving !== walking) {
    if (moving && walking && dt > .029) {
      quality = Math.max(.55, quality - .15);
      smoothFrames = 0;
    } else if (moving && dt < .019 && ++smoothFrames > 50) {
      quality = Math.min(1, quality + .15);
      smoothFrames = 0;
    }
    const { camera, renderer, compact } = scene;
    const ratio = Math.min(devicePixelRatio, compact ? 2 : 1.6) * (moving ? quality : 1);
    const w = Math.round(innerWidth * ratio), h = Math.round(innerHeight * ratio);
    if (canvas.width !== w || canvas.height !== h) renderer.setSize(w, h, false);
    camera.aspect = innerWidth / innerHeight;
    camera.zoom = zoom;
    camera.fov = clamp(84 - camera.aspect * 12.5, 51, 79);
    camera.position.set(player.x, eye + 1.55, player.z);
    camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
    camera.updateProjectionMatrix();
    renderer.render(scene.scene, camera);
    const place = roomAt(player.x, player.z, player.storey);
    if (current?.name !== place.name || current?.level !== place.level) {
      current = place;
      $('#level').textContent = levels[place.level];
      $('#room').textContent = place.name;
      if (panel) highlight();
    }
    if (panel === sheet) positionDot();
    walking = moving;
    dirty = false;
  }
  if (moving || settling || moved) frame = requestAnimationFrame(render);
  else lastTime = null;
}

async function start() {
  const percent = $('#percent');
  const progress = n => { percent.textContent = `${Math.round(n)}%`; };
  const module = import('./scene.js');
  const source = await (await fetch('ground.svg')).text();
  const svg = new DOMParser().parseFromString(source, 'image/svg+xml').documentElement;
  const paths = svg.querySelectorAll('path');
  paths.forEach((line, i) => {
    line.setAttribute('pathLength', '1');
    line.style.setProperty('--delay', `${i / paths.length * .75}s`);
  });
  $('#sketch').append(svg);
  const drawing = new Promise(resolve => setTimeout(resolve, reduced ? 0 : 1500));
  scene = await (await module).createScene(canvas, progress);
  render(performance.now());
  progress(100);
  await drawing;
  $('#loading').classList.add('done');
  $('#hud').inert = false;
  if (!reduced) tip.hidden = false;
  setTimeout(() => $('#loading').remove(), 650);
}
$('#retry').onclick = () => location.reload();
canvas.addEventListener('webglcontextrestored', () => location.reload());
start().catch(error => {
  console.error(error);
  $('#status').textContent = 'Unable to open House. Check your connection and WebGL support.';
  $('#percent').hidden = true;
  $('#retry').hidden = false;
});
