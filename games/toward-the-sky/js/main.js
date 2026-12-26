// Toward the Sky — Main Controller (Workshop, Backyard Launch Pad, Physics Flight, Life-Sim)
import { PARTS, PAINTS, DECALS, QUESTS } from './data.js';
import { createProgress, lifecycle } from '../../progress.js';
import {
  workshopFormat, workshopData, restoreWorkshop, saveLocal, decimetres,
  computeRocketStats, getZoneForAlt,
} from './state.js';
import { NOMINAL_PSI, createFlight, advancePhysics, nextAction, activate, samplePath, predictTrajectory } from './flight.js';
import { Controls, takeControl } from './controls.js';
import { tuning } from './tuning.js';
import { motionSettings } from './motion.js';
import { drawInstruments, fmtAlt } from './instruments.js';
import { RocketAudio } from './audio.js';
import { RocketScene } from './scene3d.js';
import { openSimModal } from './minigames.js';
import { icon, initIcons, partPreview } from './icons.js';
initIcons();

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
const padState = { waterPct: 38, psi: 0, wind: 0 };
let flight = null;
const controls = new Controls();
const motion = motionSettings(scene3d);
const clockSec = () => performance.now() / 1000;
let lastUpdateSec = clockSec();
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
  const stats = computeRocketStats(state, { waterPct: padState.waterPct, wind: padState.wind });
  $('ws-mass-val').textContent = `${stats.wetMass.toFixed(2)} / ${stats.maxCap} kg`;
  $('ws-mass-fill').style.width = `${Math.min(100, (stats.wetMass / stats.maxCap) * 100)}%`;
  $('ws-twr').textContent = stats.twr.toFixed(1);
  const stabEl = $('ws-stab');
  stabEl.textContent = stats.stability;
  stabEl.className = stats.stability === 'STABLE' ? 'good' : stats.stability === 'TWITCHY' ? 'warn' : 'bad';
  $('ws-est').textContent = `~${fmtAlt(stats.estAlt)}`;
  $('ws-est').title = stats.mode === 'water' ? `${padState.waterPct}% fill · ${NOMINAL_PSI} PSI` : 'Hands-off launch';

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
  clearControls();
  motion.clear();
  lastUpdateSec = clockSec();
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
    // Forecast for the actual weather on the next trip to the pad.
    padState.wind = Number(((Math.random() - 0.5) * 3.6).toFixed(1));
    scene3d.setMode('workshop');
    audio.setMode('workshop');
    syncWorkshop();
  } else if (next === 'pad') {
    scene3d.setMode('pad');
    enterPad();
    scene3d.rebuildRocket(state);
    scene3d.setWater(scene3d.rocket.stats.mode === 'water' ? padState.waterPct : 0);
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
  const stats = computeRocketStats(state, { wind: padState.wind });
  padState.psi = 0;
  $('pad-est').textContent = fmtAlt(stats.estAlt);
  $('pad-wind-val').textContent = `${Math.abs(padState.wind).toFixed(1)} m/s ${padState.wind >= 0 ? '→' : '←'}`;

  const isWater = stats.mode === 'water';
  $('pad-water-panel').hidden = !isWater;
  $('pad-motor-panel').hidden = isWater;
  if (isWater) {
    const { greenPsi, dangerPsi, popPsi } = tuning.pump;
    const gauge = $('pad-water-panel').style;
    gauge.setProperty('--green-start', `${100 * greenPsi / popPsi}%`);
    gauge.setProperty('--danger-start', `${100 * dangerPsi / popPsi}%`);
    syncPressure();
  } else {
    $('motor-summary').textContent =
      `${stats.fuel.name} · Thrust ${Math.round(stats.thrust)}N · Burn ${stats.burnTime.toFixed(1)}s · ${stats.stability}`;
  }
}

function syncPressure() {
  const { psi } = padState;
  const { enabled, popPsi, minLaunchPsi, greenPsi, dangerPsi } = tuning.pump;
  $('psi-val').textContent = `${psi} / ${popPsi} PSI`;
  $('psi-fill').style.width = `${100 * psi / popPsi}%`;
  $('btn-launch').disabled = psi < minLaunchPsi;
  $('pad-est').textContent = psi < minLaunchPsi ? '—' : fmtAlt(computeRocketStats(state, padState).estAlt);
  const hint = $('psi-advice');
  hint.className = psi >= dangerPsi ? 'risk' : psi >= greenPsi ? 'ready' : '';
  hint.textContent = psi >= dangerPsi ? 'One more pump will pop the cork!'
    : psi >= greenPsi ? 'In the green · Ready to launch'
    : enabled ? `Tap or hold Pump to reach ${NOMINAL_PSI} PSI.` : `Aim for green. The cork pops at ${popPsi} PSI.`;
}

function pumpAirOnce() {
  if (screen !== 'pad' || $('pad-water-panel').hidden) return;
  const { popPsi, strokePsi } = tuning.pump;
  padState.psi = Math.min(popPsi, padState.psi + strokePsi);
  scene3d.pump(padState.psi);
  audio.sfxPump(padState.psi / popPsi);
  syncPressure();
  // Over-pressurize cork pop!
  if (padState.psi >= popPsi) {
    startFlight();
    showFlightToast('Cork popped!');
  }
}

function startFlight() {
  if (screen !== 'pad') return;
  progress.start('altitude-dm-v1');
  const stats = computeRocketStats(state, padState);
  flight = {
    ...createFlight(stats, padState),
    get alt() { return this.y; },
    score: 0, frames: [], nextCapture: 0, nextPrediction: 0,
  };
  samplePath(flight.trail, flight);
  setScreen('flight');
  $('btn-retrieve').hidden = true;
  flightHUD();

  audio.sfxPop();
  audio.startThrust(stats.mode);
  motion.flash('#ffd278');
  showFlightToast('LIFTOFF!');
}

function triggerStageOrChute() {
  const action = screen === 'flight' && nextAction(flight);
  if (!action) return;
  updateSimulation();
  // A stage fired automatically during catch-up must not turn this press into a chute.
  if (nextAction(flight) !== action) return;
  takeControl(flight);
  activate(flight);
  onDeployment();
}

function onDeployment() {
  flight.nextPrediction = 0;
  if (flight.chuteOpen) {
    clearControls();
    audio.sfxChute();
    showFlightToast('PARACHUTE DEPLOYED!');
  } else {
    flight.warp = 1;
    $('btn-speed').textContent = '1×';
    $('btn-speed').hidden = true;
    audio.sfxStage();
    motion.flash('#ff9632');
    showFlightToast('STAGE 2 IGNITION!');
  }
}

function advanceFlight(dt) {
  const { staged, chuteOpen, apogeeReached } = flight;
  advancePhysics(flight, controls.steer, dt);
  if (!apogeeReached && flight.apogeeReached) {
    showFlightToast(`APOAPSIS ${fmtAlt(flight.maxAlt)}`);
    $('btn-retrieve').hidden = false;
  }
  if (staged !== flight.staged || chuteOpen !== flight.chuteOpen) onDeployment();

  // Space milestone toast & music mode
  if (flight.alt >= 100000 && !flight._spaceToast) {
    flight._spaceToast = true;
    showFlightToast('Outer space · 100 km!');
    $('btn-retrieve').hidden = false;
    motion.flash('#35c5ff');
  }

  // Rocket score climbing live
  flight.score = Math.round(flight.maxAlt * 2.6 + flight.maxSpeed * 1.4);

  // Ground touchdown / crash
  if (flight.landed) {
    clearControls();
    flightHUD();
    audio.stopThrust();
    $('btn-retrieve').hidden = true;
    if (flight.crashed) {
      audio.sfxCrash();
      motion.flash('#ff503c');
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
  const fuelFrac = flight.fuelLeft / flight.fuelMax;
  const action = nextAction(flight);
  $('btn-stage').hidden = !action;
  $('btn-stage').textContent = action === 'stage' ? 'Stage 2' : 'Deploy chute';
  if (flight.landed || flight.time >= flight.nextPrediction) {
    flight.prediction = predictTrajectory(flight);
    flight.nextPrediction = flight.time + tuning.forecastIntervalSec * flight.warp;
  }
  if (flight.stats.mode === 'water') scene3d.setWater(padState.waterPct * fuelFrac);
  audio.setMode(flight.alt > 25000 ? 'space' : 'flight');
  audio.updateThrust(flight.alt, flight.fuelLeft > 0);
  if ((flight.fuelLeft <= 0 && flight.alt > 60) || flight.alt > 1000) $('btn-speed').hidden = false;
  drawInstruments(flight, getZoneForAlt(flight.alt).name);
}

function finishFlight() {
  if (!flight || flight.finished) return;
  flight.finished = true;
  audio.stopThrust();
  flight.landed = true;
  clearControls();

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
  const recovery = flight.crashed ? 'Fit a chute nozzle and deploy at Ap for a softer landing.'
    : 'Upload the video to MyTube for extra cash and subscribers.';
  $('res-note').textContent = `${fmtAlt(flight.x)} downrange. ${recovery}`;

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
  syncPressure();
});
// Act on contact, including a second thumb. Keyboard/assistive clicks have
// no preceding pointerdown; don't count the synthesized pointer click twice.
function bindControl(id, down, up) {
  const button = $(id);
  button.addEventListener('pointerdown', e => {
    if (e.button !== 0 || button.disabled || document.hidden) return;
    button.setPointerCapture(e.pointerId);
    down(e.pointerId);
  });
  if (up) {
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(event, e => up(e.pointerId, event !== 'pointerup'));
    }
  }
  // Native Enter repeats generate new clicks, even after a stage becomes a chute.
  button.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.repeat) e.preventDefault();
  });
  button.addEventListener('click', e => {
    if (e.detail !== 0 || document.hidden) return;
    down(id);
    up?.(id, false);
  });
}
function pressPump(id) {
  updateSimulation();
  if (controls.pressPump(id)) pumpAirOnce();
}
function releasePump(id, cancelled = false) {
  if (!controls.pumps.has(id)) return;
  if (!cancelled) updateSimulation();
  controls.releasePump(id);
}
bindControl('btn-pump', pressPump, releasePump);
bindControl('btn-launch', () => {
  if (padState.psi >= tuning.pump.minLaunchPsi) startFlight();
});
bindControl('btn-ignite', startFlight);

$('btn-cam').onclick = $('pip-cam').onclick = () => {
  scene3d.onboard = !scene3d.onboard;
  $('btn-cam').querySelector('span').textContent = scene3d.onboard ? 'Chase' : 'Onboard';
  $('pip-cam').hidden = scene3d.onboard || !state.modules.camera;
};
$('btn-speed').onclick = () => {
  updateSimulation();
  if (flight.landed) return;
  flight.warp = flight.warp === 1 ? 5 : flight.warp === 5 ? 25 : 1;
  flight.nextPrediction = 0;
  $('btn-speed').textContent = `${flight.warp}×`;
};
bindControl('btn-stage', triggerStageOrChute);
$('btn-retrieve').addEventListener('click', finishFlight);

function clearControls() {
  controls.reset(flight);
  syncSteering();
}
function setSteering(id, direction, cancelled = false) {
  if (screen !== 'flight' || flight.landed || document.hidden) return;
  if (!direction && !controls.pitches.has(id)) return;
  updateSimulation();
  if (direction) controls.pressPitch(flight, id, direction);
  else controls.releasePitch(flight, id, cancelled);
  syncSteering();
}
function syncSteering() {
  const steer = controls.steer;
  $('btn-steer-l').classList.toggle('held', steer === -1);
  $('btn-steer-r').classList.toggle('held', steer === 1);
  if (!flight) return;
  $('btn-steer-l').disabled = $('btn-steer-r').disabled = flight.chuteOpen || flight.landed;
  $('btn-speed').textContent = `${flight.warp}×`;
  $('btn-speed').disabled = flight.landed || (tuning.manualWarpExit.enabled && steer !== 0);
}
for (const [button, direction] of [['btn-steer-l', -1], ['btn-steer-r', 1]]) {
  bindControl(button, id => setSteering(id, direction), (id, cancelled) => setSteering(id, 0, cancelled));
}
window.addEventListener('blur', clearControls);
const pitchKeys = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };

// Results modal actions
$('btn-res-mytube').addEventListener('click', () => {
  setScreen('workshop');
  openActivity('laptop');
});
$('btn-res-pad').addEventListener('click', () => setScreen('pad'));
$('btn-res-ws').addEventListener('click', () => setScreen('workshop'));

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (document.hidden) return;
  if (e.code === 'Escape') {
    if (!$('sim-modal').hidden) $('btn-sim-close').click();
    else if (!$('guide').hidden) $('close-guide').click();
    else if (!$('quest-box').hidden) $('btn-quest-close').click();
    else if (screen === 'pad') setScreen('workshop');
  }
  if (e.code === 'KeyC' && screen === 'flight' && !flight.finished) $('btn-cam').click();
  if (e.code === 'KeyM' && !e.repeat) audio.toggleMute();
  if (pitchKeys[e.code] && screen === 'flight' && !flight.landed) {
    e.preventDefault();
    if (!e.repeat) setSteering(e.code, pitchKeys[e.code]);
  }
  if (e.code === 'Space' && (screen === 'pad' || (screen === 'flight' && !flight.finished))) {
    e.preventDefault();
    if (e.repeat) return;
    if (screen === 'pad') {
      if (scene3d.rocket.stats.mode === 'water') pressPump(e.code);
      else startFlight();
    } else if (screen === 'flight') {
      triggerStageOrChute();
    }
  }
  if (e.code === 'KeyE' && screen === 'flight' && !$('btn-retrieve').hidden) {
    finishFlight();
  }
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') releasePump(e.code);
  if (pitchKeys[e.code]) setSteering(e.code, 0);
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

// Settle elapsed time with the old input before each edge. A release or
// reversal between renders shouldn't be applied to the entire previous dt.
function updateSimulation(now = clockSec()) {
  const dt = Math.min(tuning.maxDeltaSec, now - lastUpdateSec);
  lastUpdateSec = now;
  if (document.hidden) return;
  if (screen === 'pad' && controls.repeatPump(dt, padState.psi)) pumpAirOnce();
  if (screen === 'flight' && !flight.landed) advanceFlight(dt);
}

let lastFrameSec = clockSec();
function loop() {
  const now = clockSec();
  const dt = Math.min(tuning.maxDeltaSec, now - lastFrameSec);
  lastFrameSec = now;
  audio.tick();
  motion.tick(dt);
  updateSimulation(now);
  if (screen === 'flight' && !flight.landed && !document.hidden) flightHUD();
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
lifecycle(() => {
  clearControls();
  motion.clear();
}, () => { lastFrameSec = lastUpdateSec = clockSec(); });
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
