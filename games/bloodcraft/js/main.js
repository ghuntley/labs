import { CLASSES, QUESTS, RARITY, T } from './tuning.js';
import { applySave, packSave, validSave } from './rules.js';
import { createGame, interact, infuse, inviteGroup, queueAbility, snapshot, step, tabTarget } from './sim.js';
import { createView } from './view.js';
import { createAudio } from './audio.js';
import { liveZone, validSlot } from './live.js';

const $ = id => document.getElementById(id);
const trailer = new URL(location.href).searchParams.get('trailer') === '1';
const storeKey = 'bloodcraft.character-v1';
const prefKey = 'bloodcraft.preferences-v1';
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile = matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 1;

const settings = {
  quality: mobile ? 'low' : 'high',
  sound: true, music: true, shake: reduced ? 0 : 0.7, flash: reduced ? 0 : 0.8, captions: true,
};
try { Object.assign(settings, JSON.parse(localStorage.getItem(prefKey) || '{}')); } catch { /* local only */ }

const audio = createAudio(settings);
const canvas = $('scene');
let view, game, net, client, saves, last = performance.now(), acc = 0, playing = false;
view = createView(canvas, settings);
game = createGame(0);
view.draw(game, 0.016);
let sendAt = 0, eventN = 0, started = 0;
const held = new Set();
const stick = { x: 0, y: 0, id: null };

function persistPrefs() {
  try { localStorage.setItem(prefKey, JSON.stringify(settings)); } catch { /* ignore */ }
}

function loadLocal() {
  try {
    const d = JSON.parse(localStorage.getItem(storeKey) || 'null');
    return validSave(d) ? d : null;
  } catch { return null; }
}
function saveLocal() {
  if (!game) return;
  const data = packSave(game.hero);
  try { localStorage.setItem(storeKey, JSON.stringify(data)); } catch { /* ignore */ }
  if (saves) saves.save('auto', { schemaVersion: 1, data }).catch(() => {});
}

function hud() {
  if (!game) return;
  const s = snapshot(game);
  const h = game.hero;
  document.body.dataset.screen = playing ? s.screen : 'title';
  document.body.dataset.live = String(!!game.live);
  document.body.dataset.hp = String(s.hp);
  document.body.dataset.level = String(s.lv);
  document.body.dataset.quest = String(s.quest);
  document.body.dataset.target = String(s.target);
  document.body.dataset.ready = view ? 'true' : 'false';
  $('hp').style.width = `${(h.hp / h.mhp) * 100}%`;
  $('hpGhost').style.width = `${(h.hp / h.mhp) * 100}%`;
  $('hpText').textContent = `${Math.round(h.hp)} / ${h.mhp}`;
  $('lvl').textContent = `Lv ${h.lv} ${CLASSES[h.cls].name}`;
  $('xp').style.width = `${Math.min(100, (h.xp / (40 + h.lv * 50)) * 100)}%`;
  $('gold').textContent = `${h.gold}g`;
  $('ess').textContent = `${h.essence} essence`;
  $('quest').textContent = game.hint;
  $('toast').textContent = game.toastT > 0 ? game.toast : '';
  $('toast').hidden = !(game.toastT > 0);
  $('live').textContent = game.live ? `${1 + game.peers.size} in zone` : 'Solo · AI adventurers';
  const mob = game.mobs[h.target];
  $('target').hidden = !mob || mob.dead;
  if (mob && !mob.dead) {
    $('tName').textContent = mob.name;
    $('tHp').style.width = `${(mob.hp / mob.max) * 100}%`;
  }
  CLASSES[h.cls].abilities.forEach((ab, i) => {
    const btn = $(`ab${i}`);
    btn.querySelector('b').textContent = ab.name;
    btn.querySelector('i').textContent = h.cds[i] > 0 ? h.cds[i].toFixed(1) : ab.key;
    btn.classList.toggle('cool', h.cds[i] > 0 || h.gcd > 0);
  });
  const gear = h.gear.map(id => id);
  $('gear').textContent = h.infuse ? 'Infused gear' : 'Gear ready to infuse (I)';
  if (settings.captions) $('cap').textContent = game.bossCast ? 'Boss telegraph — leave the ring' : '';
  plates();
  void gear;
}

function plates() {
  const layer = $('plates');
  layer.replaceChildren();
  if (!view || !game) return;
  const add = (x, y, z, text, cls) => {
    const p = view.project(x, y, z);
    if (p.behind) return;
    const el = document.createElement('div');
    el.className = `plate ${cls}`;
    el.textContent = text;
    el.style.left = `${p.x}px`;
    el.style.top = `${p.y}px`;
    layer.append(el);
  };
  for (const n of game.npcs) add(n.x, 2.3, n.z, n.kind === 'quest' && game.hero.quest < QUESTS.length ? `! ${n.name}` : n.name, n.kind === 'quest' ? 'bang' : '');
  for (const m of game.mobs) if (!m.dead) add(m.x, m.kind === 'boss' ? 4.2 : 2.1, m.z, m.name, m.id === game.hero.target ? 'target' : 'mob');
  for (const b of game.bots) if (!b.dead) add(b.x, 2.2, b.z, b.name, 'bot');
  for (const p of game.peers.values()) add(p.x, 2.2, p.z, p.name, 'peer');
  for (const l of game.loot) add(l.x, 1.2, l.z, `${RARITY[l.item.rarity].mark} ${l.item.name}`, 'loot');
  for (const f of game.floats) add(f.x, f.y, f.z, f.text, 'float');
}

function applyMove() {
  let x = 0, z = 0;
  if (held.has('KeyW') || held.has('ArrowUp')) z += 1;
  if (held.has('KeyS') || held.has('ArrowDown')) z -= 1;
  if (held.has('KeyA') || held.has('ArrowLeft')) x -= 1;
  if (held.has('KeyD') || held.has('ArrowRight')) x += 1;
  x += stick.x;
  z += -stick.y;
  game.input.x = x;
  game.input.z = z;
  game.input.sprint = held.has('ShiftLeft') || held.has('ShiftRight');
}

function frame(now) {
  if (!playing || !game) return;
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  applyMove();
  acc += dt;
  let steps = 0;
  while (acc >= T.stepSec && steps < T.maxCatchUpSteps) {
    step(game, T.stepSec, now);
    acc -= T.stepSec;
    steps++;
  }
  view.draw(game, dt);
  hud();
  if (game.live && now - sendAt > 1000 / T.sendHz) {
    sendAt = now;
    net.send(game.hero, game.hit);
  }
  if (now - started > 8000) saveLocal();
  if (!trailer) requestAnimationFrame(frame);
}

function start(cls) {
  playing = true;
  $('title').hidden = true;
  $('hud').hidden = false;
  $('touch').hidden = !mobile || trailer;
  game = createGame(cls);
  const saved = loadLocal();
  if (saved) applySave(game.hero, saved);
  else game.hero.cls = cls;
  view.resize();
  last = performance.now();
  started = last;
  document.body.dataset.screen = 'play';
  net?.play();
  audio.ui();
  if (!trailer) requestAnimationFrame(frame);
}

function look(dx, dy) {
  if (!game) return;
  game.input.lookX += dx * T.mouseSens * 80;
  game.input.lookY += dy * T.mouseSens * 40;
}

addEventListener('keydown', e => {
  if (['Tab', 'Space'].includes(e.code)) e.preventDefault();
  held.add(e.code);
  if (!playing) return;
  if (e.code === 'Tab') tabTarget(game, e.shiftKey ? -1 : 1);
  if (e.code === 'Digit1') queueAbility(game, 0, performance.now());
  if (e.code === 'Digit2') queueAbility(game, 1, performance.now());
  if (e.code === 'Digit3') queueAbility(game, 2, performance.now());
  if (e.code === 'Digit4') queueAbility(game, 3, performance.now());
  if (e.code === 'KeyE') interact(game);
  if (e.code === 'KeyI') infuse(game);
  if (e.code === 'KeyG') inviteGroup(game);
  if (e.code === 'KeyM') { settings.sound = !settings.sound; audio.mute(!settings.sound); persistPrefs(); }
  if (e.code === 'Escape') {
    game.paused = !game.paused;
    if (game.paused) { $('menu').hidden = false; $('menu').showModal(); net?.leave(); }
    else { $('menu').close(); $('menu').hidden = true; net?.play(); }
  }
});
addEventListener('keyup', e => held.delete(e.code));

let dragging = false, lx = 0, ly = 0;
canvas.addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch' && e.clientX < innerWidth * 0.38) return;
  dragging = true;
  lx = e.clientX; ly = e.clientY;
  canvas.setPointerCapture(e.pointerId);
  if (game) {
    const mob = game.mobs.find(m => !m.dead);
    if (mob && e.button === 0 && !mobile) tabTarget(game, 1);
  }
});
canvas.addEventListener('pointermove', e => {
  if (!dragging) return;
  look(e.clientX - lx, e.clientY - ly);
  lx = e.clientX; ly = e.clientY;
});
canvas.addEventListener('pointerup', () => { dragging = false; });

$('play').onclick = () => start(Number($('cls').value) || 0);
$('resume').onclick = () => { game.paused = false; $('menu').close(); $('menu').hidden = true; net?.play(); last = performance.now(); requestAnimationFrame(frame); };
$('mute').onclick = () => { settings.sound = !settings.sound; audio.mute(!settings.sound); persistPrefs(); };
$('shake').oninput = e => { settings.shake = Number(e.target.value) / 100; persistPrefs(); };
$('flash').oninput = e => { settings.flash = Number(e.target.value) / 100; persistPrefs(); };
$('sync').onclick = async () => {
  if (!client) return;
  await client.connect();
  await saves.enableSync();
  $('saveState').textContent = 'Progress sync on';
};
for (let i = 0; i < 4; i++) $(`ab${i}`).onclick = () => playing && queueAbility(game, i, performance.now());
$('tab').onclick = () => playing && tabTarget(game, 1);
$('use').onclick = () => playing && interact(game);
$('infuseBtn').onclick = () => playing && infuse(game);

const pad = $('stick');
pad.addEventListener('pointerdown', e => {
  stick.id = e.pointerId;
  pad.setPointerCapture(e.pointerId);
});
pad.addEventListener('pointermove', e => {
  if (stick.id !== e.pointerId) return;
  const r = pad.getBoundingClientRect();
  stick.x = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (r.width / 2)));
  stick.y = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (r.height / 2)));
});
const clearStick = e => { if (stick.id === e.pointerId) { stick.id = null; stick.x = stick.y = 0; } };
pad.addEventListener('pointerup', clearStick);
pad.addEventListener('pointercancel', clearStick);

document.addEventListener('visibilitychange', () => {
  if (!game) return;
  if (document.hidden) { game.paused = true; net?.leave(); saveLocal(); }
  else if (!$('menu').hidden) { /* stay paused */ }
  else { game.paused = false; last = performance.now(); net?.play(); if (!trailer) requestAnimationFrame(frame); }
});

net = liveZone({
  receive(members, seatId, shared, serverMs) {
    if (!game) return;
    game.live = true;
    game.shared = shared;
    game.peers.clear();
    for (const m of members) {
      if (m.seatId === seatId || !m.state) continue;
      game.peers.set(m.seatId, {
        name: m.name, cls: m.state.cls, hp: m.state.hp,
        x: m.state.x / 100, z: m.state.z / 100, yaw: m.state.yaw / 1000,
      });
    }
    void serverMs;
  },
  event() {},
  clear() {
    if (!game) return;
    game.live = false;
    game.shared = null;
    game.peers.clear();
  },
});

import('/sdk/labs.js').then(async ({ createLabs }) => {
  client = createLabs({
    game: 'bloodcraft',
    slots: { auto: validSlot },
  });
  saves = client.saves;
  net.ready(client);
  try {
    const v = await saves.load('auto');
    if (v.data && validSave(v.data) && !loadLocal()) localStorage.setItem(storeKey, JSON.stringify(v.data));
  } catch { /* solo still works */ }
}).catch(() => {});

if (trailer) {
  document.body.classList.add('trailer');
  start(1);
  window.__BLOODCRAFT__ = {
    step(dt = 1 / 60) {
      if (!game) return;
      game.input.z = 1;
      step(game, dt, performance.now());
      view.draw(game, dt);
      hud();
    },
    act(name) {
      if (name === 'tab') tabTarget(game, 1);
      if (name === '1') queueAbility(game, 0, performance.now());
      if (name === '2') queueAbility(game, 1, performance.now());
      if (name === 'use') interact(game);
    },
    state: () => snapshot(game),
    ready: () => !!view,
  };
}

void eventN;
