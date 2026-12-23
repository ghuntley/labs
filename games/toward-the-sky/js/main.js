// Toward the Sky — Main Controller (Workshop, Backyard Launch Pad, Physics Flight, Life-Sim)
import { PARTS, PAINTS, DECALS, QUESTS } from './data.js';
import { createProgress, lifecycle } from '../../progress.js';
import {
  workshopFormat, workshopData, restoreWorkshop, saveLocal, decimetres,
  computeRocketStats,
  getZoneForAlt,
  airDrag,
  gravityAt,
  poweredAcceleration,
} from './state.js';
import { RocketAudio } from './audio.js';
import { RocketScene } from './scene3d.js';
import { openSimModal } from './minigames.js';
import { icon, initIcons, partPreview } from './icons.js';
initIcons();

// Strict mobile zoom & text-selection lock (copied from games/skycat)
(function lockMobileZoomAndSelect() {
  for (const ev of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick']) {
    document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
  }
  document.addEventListener('selectstart', (e) => e.preventDefault());
  document.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches.length > 1) e.preventDefault();
    },
    { passive: false },
  );
  // touch-action: manipulation suppresses double-tap zoom without swallowing
  // quick taps on the pump or disabling native scrolling inside the drawers.
})();

const $ = (id) => document.getElementById(id);

const progress = createProgress('toward-the-sky', workshopFormat);
let state = restoreWorkshop(progress.data);
function saveState(state) {
  saveLocal(state);
  progress.checkpoint(workshopData(state));
}
const undoStack = [];
let activeCat = 'nose';
let screen = 'title'; // title | workshop | pad | flight

const audio = new RocketAudio($('unmute'), $('btn-audio'));
const scene3d = new RocketScene($('scene'), $('pip-cam'));

// Pad & Flight runtime state
let padState = {
  waterPct: 38,
  psi: 0,
  maxPsi: 100,
  wind: 1.2,
};

let flight = null;
const keys = { left: false, right: false };
const replay = document.createElement('canvas');
replay.width = 320;
replay.height = 180;
const replayCtx = replay.getContext('2d');
const modalContext = {
  get state() {
    return state;
  },
  audio,
  onStateChange: syncWorkshop,
  save: () => saveState(state),
  scene: scene3d,
};
function openActivity(name) {
  $('quest-box').hidden = true;
  openSimModal(name, modalContext);
}

function pushUndo() {
  undoStack.push(JSON.stringify(state.rocket));
  if (undoStack.length > 20) undoStack.shift();
}

function fmtAlt(m) {
  if (m >= 10000) return `${(m / 1000).toFixed(1)} km`;
  return `${m.toFixed(1)} m`;
}

function flash(color = 'rgba(255,255,255,0.45)') {
  const el = $('fx-flash');
  el.style.background = color;
  el.style.opacity = '1';
  setTimeout(() => {
    el.style.opacity = '0';
  }, 120);
}

function showFlightToast(msg) {
  const el = $('flight-toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(showFlightToast._t);
  showFlightToast._t = setTimeout(() => {
    el.hidden = true;
  }, 2200);
}

function syncHUD() {
  $('hud-lvl').textContent = String(state.level);
  $('hud-energy-bar').style.width = `${Math.round((state.energy / state.maxEnergy) * 100)}%`;
  $('hud-energy-txt').textContent = `${state.energy}/${state.maxEnergy}`;
  $('hud-cash').textContent = `$${state.cash}`;
  $('hud-best').textContent =
    `BEST ${state.bestAlt >= 1000 ? (state.bestAlt / 1000).toFixed(1) + 'km' : Math.round(state.bestAlt) + 'm'}`;

  // Quests
  const ql = $('quest-list');
  ql.innerHTML = '';
  for (const q of QUESTS) {
    const done = q.check(state);
    const li = document.createElement('li');
    li.className = done ? 'done' : '';
    li.textContent = `${done ? '☑' : '☐'} ${q.label}`;
    ql.appendChild(li);
  }
}

function syncStats() {
  const stats = computeRocketStats(state);
  $('ws-mass-val').textContent = `${stats.wetMass.toFixed(2)} / ${stats.maxCap} kg`;
  $('ws-mass-fill').style.width = `${Math.min(100, (stats.wetMass / stats.maxCap) * 100)}%`;
  $('ws-twr').textContent = stats.twr.toFixed(1);
  const stabEl = $('ws-stab');
  stabEl.textContent = stats.stability;
  stabEl.className = stats.stability === 'STABLE' ? 'good' : stats.stability === 'TWITCHY' ? 'warn' : 'bad';
  $('ws-est').textContent = stats.estAlt >= 1000 ? `~${(stats.estAlt / 1000).toFixed(1)}km` : `~${stats.estAlt}m`;

  return stats;
}

function syncWorkshop() {
  syncStats();
  for (const b of document.querySelectorAll('.sym-btn'))
    b.classList.toggle('active', +b.dataset.sym === state.rocket.finCount);
  $('fin-pos-slider').value = state.rocket.finPos;
  $('btn-ws-undo').disabled = !undoStack.length;
  renderPartDrawer();
  if (scene3d.mode === 'workshop') scene3d.rebuildRocket(state);
  syncHUD();
}

function renderPartDrawer() {
  const list = $('ws-part-list');
  const finCtrl = $('ws-fin-controls');
  const paintCtrl = $('ws-paint-controls');

  $('category-title').textContent = {
    nose: 'Nose cones',
    body: 'Airframes',
    fins: 'Fins',
    fuel: 'Propulsion',
    nozzle: 'Nozzles & recovery',
    paint: 'Paint & decals',
  }[activeCat];
  if (list.dataset.cat !== activeCat) {
    list.scrollLeft = 0;
    list.scrollTop = 0;
    list.dataset.cat = activeCat;
  }
  if (activeCat === 'paint') {
    list.hidden = true;
    finCtrl.hidden = true;
    paintCtrl.hidden = false;
    const sw = $('paint-swatches');
    sw.innerHTML = '';
    for (const p of PAINTS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `swatch ${state.rocket.paint === p.id ? 'active' : ''}`;
      b.style.background = `linear-gradient(135deg, ${p.color} 55%, ${p.accent} 55%)`;
      b.title = p.name;
      b.addEventListener('click', () => {
        pushUndo();
        state.rocket.paint = p.id;
        audio.sfxSnap();
        saveState(state);
        syncWorkshop();
      });
      sw.appendChild(b);
    }
    const dec = $('decal-choices');
    dec.innerHTML = '';
    for (const d of DECALS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `decal-btn ${state.rocket.decal === d ? 'active' : ''}`;
      b.textContent = d;
      b.addEventListener('click', () => {
        pushUndo();
        state.rocket.decal = d;
        audio.sfxSnap();
        saveState(state);
        syncWorkshop();
      });
      dec.appendChild(b);
    }
    return;
  }

  list.hidden = false;
  paintCtrl.hidden = true;
  finCtrl.hidden = activeCat !== 'fins';

  list.innerHTML = '';
  for (const p of PARTS[activeCat]) {
    const owned = state.ownedParts[activeCat].includes(p.id);
    const equipped = state.rocket[activeCat] === p.id;
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `part-card ${equipped ? 'equipped' : ''} ${owned ? '' : 'locked'}`;
    card.title = p.desc;
    let statLine = `${p.mass} kg`;
    if (activeCat === 'nose') statLine += ` · ${p.drag} drag`;
    if (activeCat === 'body') statLine += ` · ${p.hasStage ? '2 stages' : '+' + p.burnBonus + ' s burn'}`;
    if (activeCat === 'fins') statLine += ` · ${p.lift} lift`;
    if (activeCat === 'fuel') statLine += ` · ${p.thrust} N thrust`;
    if (activeCat === 'nozzle') statLine += ` · ${Math.round(p.eff * 100)}%${p.hasChute ? ' · Chute' : ''}`;

    card.innerHTML = `
      <img class="part-preview" src="${partPreview(activeCat, p)}" alt="" draggable="false">
      <span class="p-name">${p.name}</span>
      <span class="p-stat">${statLine}</span>
      <span class="p-tag">${equipped ? icon('check', 13) + ' Equipped' : owned ? 'Attach' : `Buy · $${p.cost}`}</span>
    `;
    card.addEventListener('click', () => {
      if (owned) {
        pushUndo();
        state.rocket[activeCat] = p.id;
        audio.sfxSnap();
        saveState(state);
        syncWorkshop();
      } else if (state.cash >= p.cost) {
        pushUndo();
        state.cash -= p.cost;
        state.ownedParts[activeCat].push(p.id);
        state.rocket[activeCat] = p.id;
        audio.sfxCash();
        saveState(state);
        syncWorkshop();
      } else {
        audio.sfxClick();
        openActivity('chores');
      }
    });
    list.appendChild(card);
  }
}

function setScreen(next) {
  screen = next;
  document.body.dataset.screen = next;
  keys.left = keys.right = false;
  $('title-screen').hidden = next !== 'title';
  $('top-hud').hidden = next === 'title' || next === 'flight';
  $('workshop-ui').hidden = next !== 'workshop';
  $('pad-ui').hidden = next !== 'pad';
  $('flight-ui').hidden = next !== 'flight';
  $('results-modal').hidden = true;
  $('sim-modal').hidden = true;
  $('pip-cam').hidden = !(next === 'flight' && state.modules.camera);
  if (next !== 'workshop') $('quest-box').hidden = true;

  // A minigame, undo history or a pressurised rocket belongs to the current
  // copy. Only the title and a completed flight can accept another workshop.
  if (next === 'workshop' || next === 'pad') progress.hold();
  if (next === 'title') {
    progress.menu();
    updateTitle();
    scene3d.setMode('title');
    scene3d.rebuildRocket(state);
    audio.setMode('pad');
  } else if (next === 'workshop') {
    scene3d.setMode('workshop');
    audio.setMode('workshop');
    syncWorkshop();
  } else if (next === 'pad') {
    scene3d.setMode('pad');
    enterPad();
    scene3d.rebuildRocket(state);
    scene3d.setWater(computeRocketStats(state).mode === 'water' ? padState.waterPct : 0);
    audio.setMode('pad');
  } else if (next === 'flight') {
    scene3d.setMode('flight');
    scene3d.rebuildRocket(state);
    audio.setMode('flight');
    $('btn-cam').querySelector('span').textContent = 'Onboard';
    $('btn-speed').hidden = true;
    $('btn-speed').textContent = '1×';
  }
}

function enterPad() {
  const stats = computeRocketStats(state);
  padState.psi = 0;
  padState.wind = Number(((Math.random() - 0.5) * 3.6).toFixed(1));
  $('pad-wind-val').textContent = `${Math.abs(padState.wind).toFixed(1)} m/s ${padState.wind >= 0 ? '→' : '←'}`;

  const isWater = stats.mode === 'water';
  $('pad-water-panel').hidden = !isWater;
  $('pad-motor-panel').hidden = isWater;
  if (isWater) {
    syncPressure();
  } else {
    $('motor-summary').textContent =
      `${stats.fuel.name} · Thrust ${Math.round(stats.thrust)}N · Burn ${stats.burnTime.toFixed(1)}s · ${stats.stability}`;
  }
}

function syncPressure() {
  const { psi, maxPsi } = padState;
  $('psi-val').textContent = `${psi} / ${maxPsi} PSI`;
  $('psi-fill').style.width = `${Math.min(100, psi)}%`;
  $('btn-launch').disabled = psi < 18;
  const hint = $('psi-advice');
  hint.className = psi >= 90 ? 'risk' : psi >= 72 ? 'ready' : '';
  hint.textContent =
    psi >= 90
      ? 'One more pump will pop the cork!'
      : psi >= 72
        ? 'In the green · Ready to launch'
        : 'Aim for green. The cork pops at 100 PSI.';
}

function pumpAirOnce() {
  if (screen !== 'pad' || $('pad-water-panel').hidden) return;
  padState.psi = Math.min(padState.maxPsi, padState.psi + 11);
  scene3d.pump(padState.psi);
  audio.sfxPump(padState.psi / 100);
  syncPressure();
  // Over-pressurize cork pop!
  if (padState.psi >= padState.maxPsi) {
    flash('rgba(53,197,255,0.45)');
    startFlight(0.95);
    showFlightToast('Cork popped!');
  }
}

function startFlight(waterPowerScale = 1.0) {
  if (screen !== 'pad') return;
  progress.start('altitude-dm-v1');
  const stats = computeRocketStats(state);
  // Water fill efficiency peaks around 38% water
  const waterOpt =
    stats.mode === 'water'
      ? Math.max(0.45, 1.0 - Math.abs(padState.waterPct - 38) / 55) *
        (0.35 + (padState.psi / 100) * 0.85) *
        waterPowerScale
      : 1.0;

  flight = {
    stats,
    x: 0,
    y: 0.36,
    z: 0,
    vx: 0,
    vy: 0,
    tilt: 0,
    angVel: 0,
    alt: 0,
    maxAlt: 0,
    maxSpeed: 0,
    speed: 0,
    fuelLeft: stats.burnTime,
    fuelMax: stats.burnTime,
    powerScale: waterOpt,
    wind: padState.wind,
    staged: false,
    chuteOpen: false,
    apogeeReached: false,
    landed: false,
    crashed: false,
    score: 0,
    time: 0,
    warp: 1,
    frames: [],
    nextCapture: 0,
  };

  setScreen('flight');
  $('btn-retrieve').hidden = true;
  $('btn-steer-l').hidden = !state.modules.wings;
  $('btn-steer-r').hidden = !state.modules.wings;
  $('btn-stage').hidden = !(stats.hasChute || stats.hasStage);
  $('btn-stage').textContent = stats.hasStage ? 'Stage 2' : 'Deploy chute';

  audio.sfxPop();
  audio.startThrust(stats.mode);
  flash('rgba(255,210,120,0.4)');
  showFlightToast('LIFTOFF!');
}

function triggerStageOrChute() {
  if (!flight || flight.landed) return;
  if (flight.stats.hasStage && !flight.staged && !flight.apogeeReached) {
    flight.staged = true;
    flight.fuelLeft = Math.min(flight.fuelMax, flight.fuelLeft + flight.stats.burnTime * 0.72);
    flight.stats.dryMass *= 0.62;
    flight.warp = 1;
    $('btn-speed').textContent = '1×';
    $('btn-speed').hidden = true;
    audio.sfxStage();
    flash('rgba(255,150,50,0.4)');
    showFlightToast('STAGE 2 IGNITION!');
    $('btn-stage').textContent = 'Deploy chute';
    $('btn-stage').hidden = !flight.stats.hasChute;
    return;
  }
  if (flight.stats.hasChute && !flight.chuteOpen) {
    flight.chuteOpen = true;
    flight.fuelLeft = 0;
    $('btn-stage').hidden = true;
    audio.sfxChute();
    showFlightToast('PARACHUTE DEPLOYED!');
  }
}

function stepFlight(dt) {
  if (!flight || flight.landed) return;
  flight.time += dt;
  const st = flight.stats;
  const burning = flight.fuelLeft > 0;
  if (burning) {
    flight.fuelLeft = Math.max(0, flight.fuelLeft - dt);
  } else if (st.hasStage && !flight.staged && state.modules.autostage && state.fcRules.autoStage) {
    triggerStageOrChute();
  }

  // Atmospheric density falls exponentially with altitude
  const atmo = Math.exp(-flight.alt / 16000);
  const fuelFrac = flight.fuelMax > 0 ? flight.fuelLeft / flight.fuelMax : 0;
  const mass = st.dryMass + st.propMass * fuelFrac;

  // Steering & stability physics
  const steerInput = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  if (state.modules.wings && steerInput !== 0) {
    flight.angVel += steerInput * 2.4 * dt;
  }
  // Unstable rockets (CP above CM) wobble & tumble; stable fins self-align
  const stabFactor = st.stability === 'STABLE' ? 4.8 : st.stability === 'TWITCHY' ? 1.2 : -2.6;
  const activeStab = state.modules.wings && state.fcRules.activeStab ? 3.5 : 0;
  const windTorque = flight.wind * 0.06 * atmo * (st.stability === 'UNSTABLE' ? 2.4 : 0.45);
  flight.angVel += (-flight.tilt * (stabFactor + activeStab) + windTorque) * dt;
  flight.angVel *= Math.pow(0.18, dt);
  flight.tilt = Math.max(-1.45, Math.min(1.45, flight.tilt + flight.angVel * dt));

  // Thrust & drag
  const thrustN = burning ? st.thrust * flight.powerScale * (flight.staged ? 1.45 : 1.0) : 0;
  const speed = flight.speed;
  const acceleration = poweredAcceleration(thrustN, mass, speed);
  const axThrust = acceleration * Math.sin(flight.tilt);
  const ayThrust = acceleration * Math.cos(flight.tilt);
  const dragArea = flight.chuteOpen ? 2.6 : st.dragCoeff;
  const dragMag = airDrag(speed, atmo, dragArea, mass, dt);
  const axDrag = speed > 0.01 ? -(flight.vx / speed) * dragMag : 0;
  const ayDrag = speed > 0.01 ? -(flight.vy / speed) * dragMag : 0;

  const gravity = gravityAt(flight.alt);
  flight.vx += (axThrust + axDrag + flight.wind * 0.12 * atmo) * dt;
  flight.vy += (ayThrust + ayDrag - gravity) * dt;

  // Chute terminal descent cap
  if (flight.chuteOpen && flight.vy < -5.5) {
    flight.vy += (-5.5 - flight.vy) * Math.min(1, dt * 6);
  }

  flight.x += flight.vx * dt;
  flight.y += flight.vy * dt;
  flight.alt = Math.max(0, flight.y - 0.36);
  flight.speed = Math.sqrt(flight.vx * flight.vx + flight.vy * flight.vy);
  if (flight.alt > flight.maxAlt) flight.maxAlt = flight.alt;
  if (flight.speed > flight.maxSpeed) flight.maxSpeed = flight.speed;

  // Apogee detection & Auto-Chute
  if (!flight.apogeeReached && !burning && flight.vy < 0 && flight.maxAlt > 3) {
    flight.apogeeReached = true;
    $('btn-stage').hidden = !st.hasChute || flight.chuteOpen;
    $('btn-stage').textContent = 'Deploy chute';
    showFlightToast(`APOGEE ${fmtAlt(flight.maxAlt)}`);
    if (st.hasChute && !flight.chuteOpen && state.modules.ejection && state.fcRules.autoChute) {
      triggerStageOrChute();
    }
    $('btn-retrieve').hidden = false;
  }

  // Space milestone toast & music mode
  if (flight.alt >= 100000 && !flight._spaceToast) {
    flight._spaceToast = true;
    showFlightToast('Outer space · 100 km!');
    $('btn-retrieve').hidden = false;
    flash('rgba(53,197,255,0.45)');
  }

  // Rocket score climbing live
  flight.score = Math.round(flight.maxAlt * 2.6 + flight.maxSpeed * 1.4);

  // Ground touchdown / crash
  if (flight.y <= 0.36 && flight.time > 0.6) {
    flight.y = 0.36;
    flight.landed = true;
    audio.stopThrust();
    $('btn-retrieve').hidden = true;
    const hardHit = Math.abs(flight.vy) > 13 && !flight.chuteOpen;
    flight.crashed = hardHit;
    if (hardHit) {
      audio.sfxCrash();
      flash('rgba(255,80,60,0.55)');
      scene3d.plume.burst(scene3d.rocketGroup.position);
      showFlightToast('Crash landing!');
    } else {
      audio.sfxCash();
      showFlightToast('Safe recovery!');
    }
    const touchdown = flight;
    setTimeout(() => {
      if (flight === touchdown) finishFlight();
    }, 900);
  }
}

function flightHUD() {
  const atmo = Math.exp(-flight.alt / 16000);
  const fuelFrac = flight.fuelLeft / flight.fuelMax;
  if (flight.stats.mode === 'water') scene3d.setWater(padState.waterPct * fuelFrac);
  audio.setMode(flight.alt > 25000 ? 'space' : 'flight');
  audio.updateThrust(flight.alt, flight.fuelLeft > 0);
  if ((flight.fuelLeft <= 0 && flight.alt > 60) || flight.alt > 1000) $('btn-speed').hidden = false;
  const zone = getZoneForAlt(flight.alt);
  $('f-alt').textContent = fmtAlt(flight.alt);
  $('f-max').textContent = fmtAlt(flight.maxAlt);
  $('f-vel').textContent = `${flight.speed.toFixed(1)} m/s`;
  $('f-wind').textContent = `${Math.abs(flight.wind * atmo).toFixed(1)} m/s`;
  $('f-wind-arrow').textContent = flight.wind >= 0 ? '→' : '←';
  $('f-zone').textContent = zone.name;
  $('f-score').textContent = String(flight.score);
  $('f-fuel-fill').style.width = `${Math.round(fuelFrac * 100)}%`;
}

function finishFlight() {
  if (!flight || flight.finished) return;
  flight.finished = true;
  audio.stopThrust();
  flight.landed = true;

  const dm = decimetres(flight.maxAlt);
  const isRecord = dm > decimetres(state.bestAlt);
  if (isRecord) state.bestAlt = dm / 10;
  state.flights += 1;

  // Cash reward: altitude milestone + safe recovery bonus
  const basePay = Math.max(3, Math.round(3 + Math.sqrt(flight.maxAlt) * 1.15));
  const recBonus = flight.crashed ? 0 : Math.max(2, Math.round(basePay * 0.35));
  const totalPay = basePay + recBonus;
  state.cash += totalPay;
  state.lastFlight = {
    maxAlt: flight.maxAlt,
    maxSpeed: flight.maxSpeed,
    score: flight.score,
    crashed: flight.crashed,
    uploaded: false,
    frames: flight.frames,
  };
  saveLocal(state);
  progress.finish(dm, workshopData(state));
  syncHUD();

  const zone = getZoneForAlt(flight.maxAlt);
  $('res-zone').textContent = `${zone.name} · ${isRecord ? 'NEW RECORD!' : 'FLIGHT COMPLETE'}`;
  $('res-title').textContent =
    flight.maxAlt >= 100000 ? 'Outer space reached!' : flight.crashed ? 'Crash landing' : 'Clean recovery!';
  $('res-alt').textContent = fmtAlt(flight.maxAlt);
  $('res-spd').textContent = `${flight.maxSpeed.toFixed(1)} m/s`;
  $('res-score').textContent = flight.score.toLocaleString();
  $('res-cash').textContent = `+$${totalPay}`;
  $('res-note').textContent = flight.crashed
    ? 'Hard landing! Add a Chute-Pack Nozzle or Ejection Module for a safe recovery bonus — or upload this wild crash to MyTube!'
    : 'Smooth landing! Upload this flight video to MyTube on your laptop for extra cash & subscribers.';

  $('flight-ui').hidden = true;
  $('results-modal').hidden = false;
  $('pip-cam').hidden = true;
  progress.menu();
}

// Wire UI events
$('btn-play').addEventListener('click', () => {
  audio.sfxClick();
  setScreen('workshop');
});
$('btn-new-save').addEventListener('click', () => progress.requestReset());
$('btn-audio').addEventListener('click', () => audio.toggleMute());
$('btn-home').onclick = () => setScreen('title');
$('btn-help').onclick = () => {
  $('guide').hidden = false;
};
$('close-guide').onclick = () => {
  $('guide').hidden = true;
};
$('btn-fullscreen').hidden = !document.fullscreenEnabled;
$('btn-fullscreen').onclick = () => {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else document.documentElement.requestFullscreen().catch(() => {});
};
$('btn-quest-toggle').addEventListener('click', () => {
  audio.sfxClick();
  $('quest-box').hidden = !$('quest-box').hidden;
});
$('btn-quest-close').addEventListener('click', () => {
  $('quest-box').hidden = true;
});

$('chk-cm').addEventListener('change', (e) => {
  scene3d.showCM = e.target.checked;
  scene3d.syncMarkers();
});
$('chk-cp').addEventListener('change', (e) => {
  scene3d.showCP = e.target.checked;
  scene3d.syncMarkers();
});
$('btn-ws-undo').addEventListener('click', () => {
  if (!undoStack.length) return;
  state.rocket = JSON.parse(undoStack.pop());
  audio.sfxClick();
  saveState(state);
  syncWorkshop();
});
$('btn-ws-reset').addEventListener('click', () => {
  pushUndo();
  state.rocket = {
    nose: 'cap',
    body: 'soda500',
    fins: 'cardboard',
    finCount: 3,
    finPos: 0.16,
    fuel: 'water',
    nozzle: 'cork',
    paint: 'coke',
    decal: 'SKY',
  };
  audio.sfxClick();
  saveState(state);
  syncWorkshop();
});

for (const tab of document.querySelectorAll('.cat-tab')) {
  tab.addEventListener('click', () => {
    for (const t of document.querySelectorAll('.cat-tab')) t.classList.remove('active');
    tab.classList.add('active');
    activeCat = tab.dataset.cat;
    audio.sfxClick();
    renderPartDrawer();
  });
}

for (const sb of document.querySelectorAll('.sym-btn')) {
  sb.addEventListener('click', () => {
    for (const b of document.querySelectorAll('.sym-btn')) b.classList.remove('active');
    sb.classList.add('active');
    pushUndo();
    state.rocket.finCount = Number(sb.dataset.sym);
    audio.sfxSnap();
    saveState(state);
    syncWorkshop();
  });
}

let sliding = false;
$('fin-pos-slider').addEventListener('input', (e) => {
  if (!sliding) pushUndo();
  sliding = true;
  state.rocket.finPos = Number(e.target.value);
  scene3d.rocket.setFinPosition(state.rocket.finPos);
  scene3d.rocket.stats = syncStats();
  scene3d.syncMarkers();
  $('btn-ws-undo').disabled = false;
});
$('fin-pos-slider').addEventListener('change', () => {
  sliding = false;
  saveState(state);
});

for (const hb of document.querySelectorAll('.hub-btn[data-modal]')) {
  hb.addEventListener('click', () => {
    audio.sfxClick();
    openActivity(hb.dataset.modal);
  });
}
$('btn-sim-close').addEventListener('click', () => {
  audio.sfxClick();
  $('sim-modal').hidden = true;
  if (scene3d.mode === 'lab') scene3d.setMode('workshop');
  syncWorkshop();
});

$('btn-go-pad').addEventListener('click', () => {
  audio.sfxClick();
  setScreen('pad');
});
$('btn-back-ws').addEventListener('click', () => {
  audio.sfxClick();
  setScreen('workshop');
});

$('water-slider').addEventListener('input', (e) => {
  padState.waterPct = Number(e.target.value);
  $('water-pct-val').textContent = `${padState.waterPct}%`;
  scene3d.setWater(padState.waterPct);
});
$('btn-pump').addEventListener('click', pumpAirOnce);
$('btn-launch').addEventListener('click', () => {
  if (padState.psi >= 18) startFlight(1.0);
});
$('btn-ignite').addEventListener('click', () => startFlight(1.0));

$('btn-cam').onclick = $('pip-cam').onclick = () => {
  scene3d.onboard = !scene3d.onboard;
  $('btn-cam').querySelector('span').textContent = scene3d.onboard ? 'Chase' : 'Onboard';
  $('pip-cam').hidden = scene3d.onboard || !state.modules.camera;
};
$('btn-speed').onclick = () => {
  flight.warp = flight.warp === 1 ? 5 : flight.warp === 5 ? 25 : 1;
  $('btn-speed').textContent = `${flight.warp}×`;
};
$('btn-stage').addEventListener('click', triggerStageOrChute);
$('btn-retrieve').addEventListener('click', finishFlight);

// Touch steering buttons
const bindHold = (el, key) => {
  el.addEventListener('pointerdown', e => {
    el.setPointerCapture(e.pointerId);
    keys[key] = true;
  });
  el.addEventListener('pointerup', () => {
    keys[key] = false;
  });
  el.addEventListener('pointercancel', () => {
    keys[key] = false;
  });
  el.addEventListener('lostpointercapture', () => {
    keys[key] = false;
  });
};
bindHold($('btn-steer-l'), 'left');
bindHold($('btn-steer-r'), 'right');

// Results modal actions
$('btn-res-mytube').addEventListener('click', () => {
  setScreen('workshop');
  openActivity('laptop');
});
$('btn-res-pad').addEventListener('click', () => setScreen('pad'));
$('btn-res-ws').addEventListener('click', () => setScreen('workshop'));

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape') {
    if (!$('sim-modal').hidden) $('btn-sim-close').click();
    else if (!$('guide').hidden) $('close-guide').click();
    else if (!$('quest-box').hidden) $('btn-quest-close').click();
    else if (screen === 'pad') setScreen('workshop');
  }
  if (e.code === 'KeyC' && screen === 'flight' && !flight.finished) $('btn-cam').click();
  if (e.code === 'KeyM' && !e.repeat) audio.toggleMute();
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = true;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = true;
  if (e.code === 'Space') {
    if (screen === 'pad' || screen === 'flight') e.preventDefault();
    if (e.repeat) return;
    if (screen === 'pad') {
      const stats = computeRocketStats(state);
      if (stats.mode === 'water') pumpAirOnce();
      else startFlight(1.0);
    } else if (screen === 'flight') {
      triggerStageOrChute();
    }
  }
  if (e.code === 'KeyE' && screen === 'flight' && !$('btn-retrieve').hidden) {
    finishFlight();
  }
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
});

// Title screen stats if returning player
function updateTitle() {
  const fresh = state.flights === 0 && state.cash === 15 && state.choresDone === 0 && state.mealsCooked === 0;
  $('title-stats').hidden = fresh;
  $('btn-new-save').hidden = fresh;
  $('t-best').textContent = fmtAlt(state.bestAlt);
  $('t-cash').textContent = `$${state.cash}`;
  $('t-flights').textContent = String(state.flights);
}
setScreen('title');
syncHUD();

// Main 60fps loop
let lastFrame = performance.now();
function loop(now) {
  const dt = Math.max(0, Math.min(0.125, (now - lastFrame) / 1000));
  lastFrame = now;
  audio.tick();
  if (screen === 'flight' && !flight.finished && !document.hidden) {
    const elapsed = dt * flight.warp;
    const steps = Math.ceil(elapsed * 60);
    for (let i = 0; i < steps && !flight.landed; i++) stepFlight(elapsed / steps);
    flightHUD();
  }
  if (screen !== 'flight' || !flight.finished)
    scene3d.renderFrame(dt, flight, screen === 'flight' && state.modules.camera);
  if (screen === 'flight' && !flight.landed && flight.time >= flight.nextCapture && flight.frames.length < 16) {
    const cv = $('scene');
    replayCtx.fillStyle = '#090f14';
    replayCtx.fillRect(0, 0, 320, 180);
    const scale = Math.min(320 / cv.width, 180 / cv.height);
    const w = cv.width * scale,
      h = cv.height * scale;
    replayCtx.drawImage(cv, (320 - w) / 2, (180 - h) / 2, w, h);
    flight.frames.push(replay.toDataURL('image/jpeg', 0.72));
    flight.nextCapture = flight.time + (flight.frames.length < 6 ? 0.25 : Math.max(0.55, flight.fuelMax / 8));
  }
  requestAnimationFrame(loop);
}
lifecycle(() => { keys.left = keys.right = false; }, () => { lastFrame = performance.now(); });
requestAnimationFrame(loop);
progress.mount({
  hosts: [$('btn-help'), document.querySelector('#results-modal .btn-row')],
  boards: { 'altitude-dm-v1': 'Peak altitude' },
  formatScore: dm => `${(dm / 10).toFixed(1)} m`,
  describe: d => `${(d.bestDm / 10).toFixed(1)} m best · ${d.flights} flights · $${d.cash} · ${d.knowledgeXp} XP`,
  apply(data, reset) {
    state = reset ? restoreWorkshop(data, null) : restoreWorkshop(data);
    if (reset) saveLocal(state);
    undoStack.length = 0;
    syncHUD();
    updateTitle();
    if (screen === 'title') scene3d.rebuildRocket(state);
  },
});

// Expose minimal read-only helper for verification
window.__TTS = {
  getScreen: () => screen,
  getState: () => state,
  getFlight: () => flight,
};
