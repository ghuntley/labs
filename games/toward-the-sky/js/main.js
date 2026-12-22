// Toward the Sky — Main Controller (Workshop, Backyard Launch Pad, Physics Flight, Life-Sim)
import { PARTS, PAINTS, DECALS, QUESTS } from "./data.js";
import { loadState, saveState, resetSave, computeRocketStats, getZoneForAlt } from "./state.js";
import { RocketAudio } from "./audio.js";
import { RocketScene } from "./scene3d.js";
import { openSimModal } from "./minigames.js";

// Strict mobile zoom & text-selection lock (copied from games/skycat)
(function lockMobileZoomAndSelect() {
  for (const ev of ["gesturestart", "gesturechange", "gestureend", "dblclick"]) {
    document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
  }
  document.addEventListener("selectstart", (e) => e.preventDefault());
  document.addEventListener("touchmove", (e) => {
    if (e.touches.length > 1) e.preventDefault();
  }, { passive: false });
  let lastTouchEnd = 0;
  document.addEventListener("touchend", (e) => {
    const now = Date.now();
    if (now - lastTouchEnd <= 300) e.preventDefault();
    lastTouchEnd = now;
  }, { passive: false });
})();

const $ = (id) => document.getElementById(id);

let state = loadState();
const undoStack = [];
let activeCat = "nose";
let screen = "title"; // title | workshop | pad | flight

const audio = new RocketAudio($("unmute"), $("btn-audio"));
const scene3d = new RocketScene($("scene"), $("pip-cam"));

// Pad & Flight runtime state
let padState = {
  waterPct: 38,
  psi: 0,
  maxPsi: 100,
  wind: 1.2,
  pumping: false,
};

let flight = null;
const keys = { left: false, right: false };

function pushUndo() {
  undoStack.push(JSON.stringify(state.rocket));
  if (undoStack.length > 20) undoStack.shift();
}

function fmtAlt(m) {
  if (m >= 10000) return `${(m / 1000).toFixed(1)} km`;
  return `${m.toFixed(1)}M`;
}

function flash(color = "rgba(255,255,255,0.45)") {
  const el = $("fx-flash");
  el.style.background = color;
  el.style.opacity = "1";
  setTimeout(() => { el.style.opacity = "0"; }, 120);
}

function showFlightToast(msg) {
  const el = $("flight-toast");
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(showFlightToast._t);
  showFlightToast._t = setTimeout(() => { el.hidden = true; }, 2200);
}

function syncHUD() {
  $("hud-lvl").textContent = String(state.level);
  $("hud-energy-bar").style.width = `${Math.round((state.energy / state.maxEnergy) * 100)}%`;
  $("hud-energy-txt").textContent = `${state.energy}/${state.maxEnergy}`;
  $("hud-cash").textContent = `$${state.cash}`;
  $("hud-best").textContent = `BEST ${state.bestAlt >= 1000 ? (state.bestAlt / 1000).toFixed(1) + "km" : Math.round(state.bestAlt) + "m"}`;

  // Quests
  const ql = $("quest-list");
  ql.innerHTML = "";
  for (const q of QUESTS) {
    const done = q.check(state);
    const li = document.createElement("li");
    li.className = done ? "done" : "";
    li.textContent = `${done ? "☑" : "☐"} ${q.label}`;
    ql.appendChild(li);
  }
}

function syncWorkshop() {
  const stats = computeRocketStats(state);
  $("ws-mass-val").textContent = `${stats.wetMass.toFixed(2)} / ${stats.maxCap} kg`;
  $("ws-mass-fill").style.width = `${Math.min(100, (stats.wetMass / stats.maxCap) * 100)}%`;
  $("ws-twr").textContent = stats.twr.toFixed(1);
  const stabEl = $("ws-stab");
  stabEl.textContent = stats.stability;
  stabEl.className = stats.stability === "STABLE" ? "good" : stats.stability === "TWITCHY" ? "warn" : "bad";
  $("ws-est").textContent = stats.estAlt >= 1000 ? `~${(stats.estAlt / 1000).toFixed(1)}km` : `~${stats.estAlt}m`;

  renderPartDrawer();
  scene3d.rebuildRocket(state);
  syncHUD();
}

function renderPartDrawer() {
  const list = $("ws-part-list");
  const finCtrl = $("ws-fin-controls");
  const paintCtrl = $("ws-paint-controls");

  if (activeCat === "paint") {
    list.hidden = true;
    finCtrl.hidden = true;
    paintCtrl.hidden = false;
    const sw = $("paint-swatches");
    sw.innerHTML = "";
    for (const p of PAINTS) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `swatch ${state.rocket.paint === p.id ? "active" : ""}`;
      b.style.background = `linear-gradient(135deg, ${p.color} 55%, ${p.accent} 55%)`;
      b.title = p.name;
      b.addEventListener("click", () => {
        pushUndo();
        state.rocket.paint = p.id;
        audio.sfxSnap();
        saveState(state);
        syncWorkshop();
      });
      sw.appendChild(b);
    }
    const dec = $("decal-choices");
    dec.innerHTML = "";
    for (const d of DECALS) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `decal-btn ${state.rocket.decal === d ? "active" : ""}`;
      b.textContent = d;
      b.addEventListener("click", () => {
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
  finCtrl.hidden = activeCat !== "fins";

  list.innerHTML = "";
  for (const p of PARTS[activeCat]) {
    const owned = state.ownedParts[activeCat].includes(p.id);
    const equipped = state.rocket[activeCat] === p.id;
    const card = document.createElement("button");
    card.type = "button";
    card.className = `part-card ${equipped ? "equipped" : ""} ${owned ? "" : "locked"}`;
    let statLine = `Mass: ${p.mass}kg`;
    if (activeCat === "nose") statLine += ` · Drag: ${p.drag}`;
    if (activeCat === "body") statLine += ` · +${p.burnBonus}s Burn`;
    if (activeCat === "fins") statLine += ` · Lift: ${p.lift}`;
    if (activeCat === "fuel") statLine += ` · Thrust: ${p.thrust}N`;
    if (activeCat === "nozzle") statLine += ` · Eff: ${Math.round(p.eff * 100)}%${p.hasChute ? " · 🪂" : ""}`;

    card.innerHTML = `
      <span class="p-name">${p.name}</span>
      <span class="p-stat">${statLine}</span>
      <span class="p-tag">${equipped ? "EQUIPPED" : owned ? "TAP TO ATTACH" : `BUY $${p.cost}`}</span>
    `;
    card.addEventListener("click", () => {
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
        openSimModal("chores", { state, audio, onStateChange: syncWorkshop });
      }
    });
    list.appendChild(card);
  }
}

function setScreen(next) {
  screen = next;
  $("title-screen").hidden = next !== "title";
  $("top-hud").hidden = next === "title" || next === "flight";
  $("workshop-ui").hidden = next !== "workshop";
  $("pad-ui").hidden = next !== "pad";
  $("flight-ui").hidden = next !== "flight";
  $("results-modal").hidden = true;
  $("sim-modal").hidden = true;
  $("pip-cam").hidden = !(next === "flight" && state.modules.camera);
  if (next !== "workshop") $("quest-box").hidden = true;

  if (next === "workshop") {
    scene3d.setMode("workshop");
    audio.setMode("workshop");
    syncWorkshop();
  } else if (next === "pad") {
    scene3d.setMode("pad");
    scene3d.rebuildRocket(state);
    audio.setMode("pad");
    enterPad();
  } else if (next === "flight") {
    scene3d.setMode("flight");
    scene3d.rebuildRocket(state);
    audio.setMode("flight");
  }
}

function enterPad() {
  const stats = computeRocketStats(state);
  padState.psi = 0;
  padState.wind = Number(((Math.random() - 0.5) * 3.6).toFixed(1));
  $("pad-wind-val").textContent = `${Math.abs(padState.wind).toFixed(1)} m/s ${padState.wind >= 0 ? "→" : "←"}`;

  const isWater = stats.mode === "water";
  $("pad-water-panel").hidden = !isWater;
  $("pad-motor-panel").hidden = isWater;
  if (isWater) {
    $("psi-val").textContent = "0 / 100 PSI";
    $("psi-fill").style.width = "0%";
    $("btn-launch").disabled = true;
  } else {
    $("motor-summary").textContent = `${stats.fuel.name} · Thrust ${Math.round(stats.thrust)}N · Burn ${stats.burnTime.toFixed(1)}s · ${stats.stability}`;
  }
}

function pumpAirOnce() {
  if (screen !== "pad") return;
  padState.psi = Math.min(104, padState.psi + 11);
  audio.sfxPump(padState.psi / 100);
  $("psi-val").textContent = `${Math.round(padState.psi)} / 100 PSI`;
  $("psi-fill").style.width = `${Math.min(100, padState.psi)}%`;
  $("btn-launch").disabled = padState.psi < 18;
  // Over-pressurize cork pop!
  if (padState.psi >= 100) {
    audio.sfxPop();
    flash("rgba(53,197,255,0.45)");
    startFlight(0.95);
  }
}

function startFlight(waterPowerScale = 1.0) {
  const stats = computeRocketStats(state);
  // Water fill efficiency peaks around 38% water
  const waterOpt = stats.mode === "water"
    ? Math.max(0.45, 1.0 - Math.abs(padState.waterPct - 38) / 55) * (0.35 + (padState.psi / 100) * 0.85) * waterPowerScale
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
    exhaustAcc: 0,
  };

  setScreen("flight");
  $("btn-retrieve").hidden = true;
  $("btn-steer-l").hidden = !state.modules.wings;
  $("btn-steer-r").hidden = !state.modules.wings;
  $("btn-stage").hidden = !(stats.hasChute || stats.hasStage);
  $("btn-stage").textContent = stats.hasStage ? "⚡ STAGE 2" : "🪂 CHUTE";

  audio.sfxPop();
  audio.startThrust(stats.mode);
  flash("rgba(255,210,120,0.4)");
  showFlightToast("LIFTOFF!");
}

function triggerStageOrChute() {
  if (!flight || flight.landed) return;
  if (flight.stats.hasStage && !flight.staged) {
    flight.staged = true;
    flight.fuelLeft = Math.min(flight.fuelMax, flight.fuelLeft + flight.stats.burnTime * 0.72);
    flight.stats.dryMass *= 0.62;
    if (scene3d.stageBooster) scene3d.stageBooster.visible = false;
    audio.sfxStage();
    flash("rgba(255,150,50,0.4)");
    showFlightToast("STAGE 2 IGNITION!");
    $("btn-stage").textContent = flight.stats.hasChute ? "🪂 CHUTE" : "STAGED";
    return;
  }
  if (flight.stats.hasChute && !flight.chuteOpen) {
    flight.chuteOpen = true;
    if (scene3d.chuteMesh) scene3d.chuteMesh.visible = true;
    audio.sfxChute();
    showFlightToast("PARACHUTE DEPLOYED!");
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
  const stabFactor = st.stability === "STABLE" ? 4.8 : st.stability === "TWITCHY" ? 1.2 : -2.6;
  const activeStab = (state.modules.wings && state.fcRules.activeStab) ? 3.5 : 0;
  const windTorque = flight.wind * 0.06 * atmo * (st.stability === "UNSTABLE" ? 2.4 : 0.45);
  flight.angVel += ((-flight.tilt * (stabFactor + activeStab)) + windTorque) * dt;
  flight.angVel *= Math.pow(0.18, dt);
  flight.tilt = Math.max(-1.45, Math.min(1.45, flight.tilt + flight.angVel * dt));

  // Thrust & drag
  const thrustN = burning ? st.thrust * flight.powerScale * (flight.staged ? 1.45 : 1.0) : 0;
  const axThrust = (thrustN / mass) * Math.sin(flight.tilt);
  const ayThrust = (thrustN / mass) * Math.cos(flight.tilt);

  const vSq = flight.vx * flight.vx + flight.vy * flight.vy;
  const speed = Math.sqrt(vSq);
  const dragArea = flight.chuteOpen ? 2.6 : st.dragCoeff;
  const dragMag = 0.0085 * atmo * dragArea * vSq / Math.max(0.15, mass);
  const axDrag = speed > 0.01 ? -(flight.vx / speed) * dragMag : 0;
  const ayDrag = speed > 0.01 ? -(flight.vy / speed) * dragMag : 0;

  const gravity = 9.81 * (1 / Math.pow(1 + flight.alt / 6371000, 2));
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
    showFlightToast(`APOGEE ${fmtAlt(flight.maxAlt)}`);
    if (st.hasChute && !flight.chuteOpen && state.modules.ejection && state.fcRules.autoChute) {
      triggerStageOrChute();
    }
    $("btn-retrieve").hidden = false;
  }

  // Space milestone toast & music mode
  if (flight.alt > 25000) audio.setMode("space");
  if (flight.alt >= 100000 && !flight._spaceToast) {
    flight._spaceToast = true;
    showFlightToast("🌌 OUTER SPACE REACHED! 100 KM!");
    flash("rgba(53,197,255,0.45)");
  }

  // Rocket score climbing live
  flight.score = Math.round(flight.maxAlt * 2.6 + flight.maxSpeed * 1.4);

  // Sync 3D rocket transform & exhaust
  scene3d.rocketGroup.position.set(flight.x, Math.max(0.36, flight.y), flight.z);
  scene3d.rocketGroup.rotation.set(0, 0, -flight.tilt);
  if (scene3d.flameMesh) {
    scene3d.flameMesh.visible = burning;
    if (burning) {
      const flick = 0.85 + Math.random() * 0.35;
      scene3d.flameMesh.scale.set(1, flick, 1);
    }
  }
  audio.updateThrust(flight.alt, burning);

  if (burning) {
    flight.exhaustAcc += dt;
    if (flight.exhaustAcc > 0.03) {
      flight.exhaustAcc = 0;
      scene3d.spawnExhaust(scene3d.rocketGroup.position, st.mode);
    }
  }

  // Ground touchdown / crash
  if (flight.y <= 0.36 && flight.time > 0.6) {
    flight.y = 0.36;
    flight.landed = true;
    audio.stopThrust();
    if (scene3d.flameMesh) scene3d.flameMesh.visible = false;
    const hardHit = Math.abs(flight.vy) > 13 && !flight.chuteOpen;
    flight.crashed = hardHit;
    if (hardHit) {
      audio.sfxCrash();
      flash("rgba(255,80,60,0.55)");
      scene3d.spawnCrashBurst(scene3d.rocketGroup.position);
      showFlightToast("💥 CRASH LANDING!");
    } else {
      audio.sfxCash();
      showFlightToast("🪂 SAFE RECOVERY!");
    }
    setTimeout(finishFlight, 900);
  }

  // Update Flight HUD
  const zone = getZoneForAlt(flight.alt);
  $("f-alt").textContent = fmtAlt(flight.alt);
  $("f-max").textContent = fmtAlt(flight.maxAlt);
  $("f-vel").textContent = `${flight.speed.toFixed(1)} m/s`;
  $("f-wind").textContent = `${Math.abs(flight.wind * atmo).toFixed(1)} m/s`;
  $("f-wind-arrow").textContent = flight.wind >= 0 ? "→" : "←";
  $("f-zone").textContent = zone.name;
  $("f-score").textContent = String(flight.score);
  $("f-fuel-fill").style.width = `${Math.round(fuelFrac * 100)}%`;
}

function finishFlight() {
  if (!flight) return;
  audio.stopThrust();
  flight.landed = true;

  const isRecord = flight.maxAlt > state.bestAlt;
  if (isRecord) state.bestAlt = Math.round(flight.maxAlt * 10) / 10;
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
  };
  saveState(state);
  syncHUD();

  const zone = getZoneForAlt(flight.maxAlt);
  $("res-zone").textContent = `${zone.name} · ${isRecord ? "NEW RECORD!" : "FLIGHT COMPLETE"}`;
  $("res-title").textContent = flight.maxAlt >= 100000
    ? "🌌 OUTER SPACE REACHED!"
    : flight.crashed ? "💥 SPECTACULAR CRASH!" : "🪂 CLEAN RECOVERY!";
  $("res-alt").textContent = fmtAlt(flight.maxAlt);
  $("res-spd").textContent = `${flight.maxSpeed.toFixed(1)} m/s`;
  $("res-score").textContent = `${flight.score} 🚀`;
  $("res-cash").textContent = `+$${totalPay}`;
  $("res-note").textContent = flight.crashed
    ? "Hard landing! Add a Chute-Pack Nozzle or Ejection Module for a safe recovery bonus — or upload this wild crash to MyTube!"
    : "Smooth landing! Upload this flight video to MyTube on your laptop for extra cash & subscribers.";

  $("results-modal").hidden = false;
}

// Wire UI events
$("btn-play").addEventListener("click", () => {
  audio.sfxClick();
  setScreen("workshop");
});
$("btn-new-save").addEventListener("click", () => {
  state = resetSave();
  audio.sfxClick();
  setScreen("workshop");
});
$("btn-audio").addEventListener("click", () => audio.toggleMute());
$("btn-quest-toggle").addEventListener("click", () => {
  audio.sfxClick();
  $("quest-box").hidden = !$("quest-box").hidden;
});
$("btn-quest-close").addEventListener("click", () => { $("quest-box").hidden = true; });

$("chk-cm").addEventListener("change", (e) => {
  scene3d.showCM = e.target.checked;
  scene3d.syncMarkers();
});
$("chk-cp").addEventListener("change", (e) => {
  scene3d.showCP = e.target.checked;
  scene3d.syncMarkers();
});
$("btn-ws-undo").addEventListener("click", () => {
  if (!undoStack.length) return;
  state.rocket = JSON.parse(undoStack.pop());
  audio.sfxClick();
  saveState(state);
  syncWorkshop();
});
$("btn-ws-reset").addEventListener("click", () => {
  pushUndo();
  state.rocket = { nose: "cap", body: "soda500", fins: "cardboard", finCount: 3, finPos: 0.16, fuel: "water", nozzle: "cork", paint: "coke", decal: "SKY" };
  audio.sfxClick();
  saveState(state);
  syncWorkshop();
});

for (const tab of document.querySelectorAll(".cat-tab")) {
  tab.addEventListener("click", () => {
    for (const t of document.querySelectorAll(".cat-tab")) t.classList.remove("active");
    tab.classList.add("active");
    activeCat = tab.dataset.cat;
    audio.sfxClick();
    renderPartDrawer();
  });
}

for (const sb of document.querySelectorAll(".sym-btn")) {
  sb.addEventListener("click", () => {
    for (const b of document.querySelectorAll(".sym-btn")) b.classList.remove("active");
    sb.classList.add("active");
    pushUndo();
    state.rocket.finCount = Number(sb.dataset.sym);
    audio.sfxSnap();
    saveState(state);
    syncWorkshop();
  });
}

$("fin-pos-slider").addEventListener("input", (e) => {
  state.rocket.finPos = Number(e.target.value);
  saveState(state);
  syncWorkshop();
});

for (const hb of document.querySelectorAll(".hub-btn[data-modal]")) {
  hb.addEventListener("click", () => {
    audio.sfxClick();
    openSimModal(hb.dataset.modal, { state, audio, onStateChange: syncWorkshop });
  });
}
$("btn-sim-close").addEventListener("click", () => {
  audio.sfxClick();
  $("sim-modal").hidden = true;
  syncWorkshop();
});

$("btn-go-pad").addEventListener("click", () => {
  audio.sfxClick();
  setScreen("pad");
});
$("btn-back-ws").addEventListener("click", () => {
  audio.sfxClick();
  setScreen("workshop");
});

$("water-slider").addEventListener("input", (e) => {
  padState.waterPct = Number(e.target.value);
  $("water-pct-val").textContent = `${padState.waterPct}%`;
});
$("btn-pump").addEventListener("pointerdown", () => { pumpAirOnce(); });
$("btn-launch").addEventListener("click", () => {
  if (padState.psi >= 18) startFlight(1.0);
});
$("btn-ignite").addEventListener("click", () => startFlight(1.0));

$("btn-stage").addEventListener("click", triggerStageOrChute);
$("btn-retrieve").addEventListener("click", finishFlight);

// Touch steering buttons
const bindHold = (el, key) => {
  el.addEventListener("pointerdown", () => { keys[key] = true; });
  el.addEventListener("pointerup", () => { keys[key] = false; });
  el.addEventListener("pointercancel", () => { keys[key] = false; });
  el.addEventListener("pointerleave", () => { keys[key] = false; });
};
bindHold($("btn-steer-l"), "left");
bindHold($("btn-steer-r"), "right");

// Results modal actions
$("btn-res-mytube").addEventListener("click", () => {
  setScreen("workshop");
  openSimModal("laptop", { state, audio, onStateChange: syncWorkshop });
});
$("btn-res-pad").addEventListener("click", () => setScreen("pad"));
$("btn-res-ws").addEventListener("click", () => setScreen("workshop"));

// Keyboard shortcuts
window.addEventListener("keydown", (e) => {
  if (e.code === "KeyM") audio.toggleMute();
  if (e.code === "ArrowLeft" || e.code === "KeyA") keys.left = true;
  if (e.code === "ArrowRight" || e.code === "KeyD") keys.right = true;
  if (e.code === "Space") {
    if (screen === "pad") {
      const stats = computeRocketStats(state);
      if (stats.mode === "water") pumpAirOnce();
      else startFlight(1.0);
    } else if (screen === "flight") {
      triggerStageOrChute();
    }
  }
  if (e.code === "KeyE" && screen === "flight" && !$("btn-retrieve").hidden) {
    finishFlight();
  }
});
window.addEventListener("keyup", (e) => {
  if (e.code === "ArrowLeft" || e.code === "KeyA") keys.left = false;
  if (e.code === "ArrowRight" || e.code === "KeyD") keys.right = false;
});

// Title screen stats if returning player
if (state.flights > 0 || state.cash !== 15) {
  $("title-stats").hidden = false;
  $("btn-new-save").hidden = false;
  $("t-best").textContent = fmtAlt(state.bestAlt);
  $("t-cash").textContent = `$${state.cash}`;
  $("t-flights").textContent = String(state.flights);
}
scene3d.rebuildRocket(state);
syncHUD();

// Main 60fps loop
let lastFrame = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  audio.tick();
  if (screen === "flight") stepFlight(dt);
  scene3d.renderFrame(dt, flight, screen === "flight" && state.modules.camera);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// Expose minimal read-only helper for verification
window.__TTS = {
  getScreen: () => screen,
  getState: () => state,
  getFlight: () => flight,
};
