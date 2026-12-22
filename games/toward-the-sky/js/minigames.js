// Life-sim modals: Chores, Kitchen Cooking, Fuel Lab (Scale + Thrust Curve), Laptop (MyTube & Flight Computer), Shop
import { PARTS, CHORES, MEALS, FUEL_RECIPES, FLIGHT_MODULES, PERKS } from "./data.js";
import { saveState, addKnowledge } from "./state.js";

export function openSimModal(kind, ctx) {
  const { state, audio, onStateChange } = ctx;
  const modal = document.getElementById("sim-modal");
  const titleEl = document.getElementById("sim-title");
  const body = document.getElementById("sim-body");
  modal.hidden = false;

  const refresh = () => {
    saveState(state);
    onStateChange();
  };

  if (kind === "chores") {
    titleEl.textContent = "🌿 NEIGHBORHOOD CHORES";
    renderChoresList();
  } else if (kind === "kitchen") {
    titleEl.textContent = "🍔 HOME KITCHEN";
    renderKitchenList();
  } else if (kind === "fuellab") {
    titleEl.textContent = "⚗️ BASEMENT FUEL LAB";
    renderFuelLab();
  } else if (kind === "laptop") {
    titleEl.textContent = "💻 BASEMENT LAPTOP";
    renderLaptop("mytube");
  } else if (kind === "shop") {
    titleEl.textContent = "🛒 HARDWARE & PARTS SHOP";
    renderShop("nose");
  }

  function renderChoresList() {
    body.innerHTML = `<p style="margin:0;font-size:12px;color:var(--muted)">Help neighbors around the block to earn cash for rocket parts. Energy: <b>${state.energy}/${state.maxEnergy}</b></p>`;
    for (const c of CHORES) {
      const can = state.energy >= c.energy;
      const div = document.createElement("div");
      div.className = "sim-item";
      div.innerHTML = `
        <div>
          <h4>${c.icon} ${c.name}</h4>
          <p>${c.desc} · <b>+$${c.pay}</b> · -${c.energy} Energy</p>
        </div>
        <button class="btn ${can ? "primary" : "ghost"} small" type="button" ${can ? "" : "disabled"}>${can ? "START" : "TIRED"}</button>
      `;
      div.querySelector("button").addEventListener("click", () => {
        audio.sfxClick();
        startChoreGame(c);
      });
      body.appendChild(div);
    }
  }

  function startChoreGame(chore) {
    const count = chore.id === "mow" ? 10 : chore.id === "garage" ? 8 : 6;
    let remaining = count;
    const emoji = chore.id === "mow" ? "🌿" : chore.id === "trash" ? "🗑️" : chore.id === "paper" ? "📬" : "📦";
    const doneEmoji = chore.id === "mow" ? "✓" : "✔";
    body.innerHTML = `
      <p style="margin:0;font-size:13px"><b>${chore.name}</b> — Tap all ${count} spots to finish! (<span id="ch-rem">${remaining}</span> left)</p>
      <div class="lawn-grid" id="ch-grid"></div>
      <button class="btn ghost small" id="ch-back" type="button">← Back to Chores</button>
    `;
    const grid = body.querySelector("#ch-grid");
    body.querySelector("#ch-back").addEventListener("click", renderChoresList);
    for (let i = 0; i < count; i++) {
      const tile = document.createElement("button");
      tile.type = "button";
      tile.className = "lawn-tile";
      tile.textContent = emoji;
      const clearTile = () => {
        if (tile.classList.contains("mowed")) return;
        tile.classList.add("mowed");
        tile.textContent = doneEmoji;
        remaining--;
        audio.sfxSnap();
        const remEl = body.querySelector("#ch-rem");
        if (remEl) remEl.textContent = String(remaining);
        if (remaining <= 0) {
          state.energy = Math.max(0, state.energy - chore.energy);
          state.cash += chore.pay;
          state.choresDone += 1;
          audio.sfxCash();
          refresh();
          body.innerHTML = `
            <div class="sim-item">
              <div>
                <h4>✅ Chore Complete!</h4>
                <p>Neighbor paid you <b>+$${chore.pay}</b>. Great work!</p>
              </div>
              <button class="btn primary small" id="ch-again" type="button">MORE CHORES</button>
            </div>
          `;
          body.querySelector("#ch-again").addEventListener("click", renderChoresList);
        }
      };
      tile.addEventListener("pointerdown", clearTile);
      grid.appendChild(tile);
    }
  }

  function renderKitchenList() {
    body.innerHTML = `<p style="margin:0;font-size:12px;color:var(--muted)">Cook meals to refill Energy &amp; earn Knowledge XP (Level ${state.level}), or sell them to hungry neighbors!</p>`;
    for (const m of MEALS) {
      const can = state.cash >= m.ingCost;
      const div = document.createElement("div");
      div.className = "sim-item";
      div.innerHTML = `
        <div>
          <h4>${m.icon} ${m.name}</h4>
          <p>Ingredients $${m.ingCost} · Eat: +${m.energy} Energy, +${m.knowledge} Know · Sell: $${m.sell}</p>
        </div>
        <button class="btn ${can ? "accent" : "ghost"} small" type="button" ${can ? "" : "disabled"}>COOK</button>
      `;
      div.querySelector("button").addEventListener("click", () => {
        audio.sfxClick();
        startCookGame(m);
      });
      body.appendChild(div);
    }
  }

  function startCookGame(meal) {
    state.cash -= meal.ingCost;
    refresh();
    let idx = 0;
    const colors = ["#e6b873", "#8d4925", "#ffd54f", "#52b788", "#e6b873"];
    body.innerHTML = `
      <p style="margin:0;font-size:13px"><b>Cooking ${meal.icon} ${meal.name}</b> — Tap each ingredient in order to assemble!</p>
      <div class="burger-stack" id="cook-stack"></div>
      <div class="btn-row" id="cook-btns"></div>
    `;
    const stack = body.querySelector("#cook-stack");
    const btns = body.querySelector("#cook-btns");

    const renderStepBtn = () => {
      btns.innerHTML = "";
      if (idx >= meal.steps.length) {
        state.mealsCooked += 1;
        refresh();
        btns.innerHTML = `
          <button class="btn good" id="eat-btn" type="button">😋 EAT (+${meal.energy} Energy, +${meal.knowledge} XP)</button>
          <button class="btn primary" id="sell-btn" type="button">💵 SELL TO NEIGHBOR (+$${meal.sell})</button>
        `;
        btns.querySelector("#eat-btn").addEventListener("click", () => {
          state.energy = Math.min(state.maxEnergy, state.energy + meal.energy);
          const leveled = addKnowledge(state, meal.knowledge);
          audio.sfxCash();
          refresh();
          body.innerHTML = `<div class="sim-item"><div><h4>😋 Delicious!</h4><p>Energy restored to ${state.energy}/${state.maxEnergy}. ${leveled ? "🎉 LEVEL UP! New Knowledge Perk unlocked!" : ""}</p></div><button class="btn primary small" id="k-back" type="button">KITCHEN</button></div>`;
          body.querySelector("#k-back").addEventListener("click", renderKitchenList);
        });
        btns.querySelector("#sell-btn").addEventListener("click", () => {
          state.cash += meal.sell;
          audio.sfxCash();
          refresh();
          body.innerHTML = `<div class="sim-item"><div><h4>💵 Sold to Neighbor!</h4><p>"Wow, it smells amazing!" Earned <b>+$${meal.sell}</b>.</p></div><button class="btn primary small" id="k-back" type="button">KITCHEN</button></div>`;
          body.querySelector("#k-back").addEventListener("click", renderKitchenList);
        });
        return;
      }
      const stepName = meal.steps[idx];
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn primary big";
      b.textContent = `+ ADD ${stepName.toUpperCase()}`;
      b.addEventListener("click", () => {
        audio.sfxSnap();
        const layer = document.createElement("div");
        layer.className = "burger-layer";
        layer.style.background = colors[idx % colors.length];
        layer.style.color = "#111";
        layer.textContent = stepName;
        stack.appendChild(layer);
        idx++;
        renderStepBtn();
      });
      btns.appendChild(b);
    };
    renderStepBtn();
  }

  function renderFuelLab() {
    body.innerHTML = `<p style="margin:0;font-size:12px;color:var(--muted)">Weigh propellant ingredients on the digital scale &amp; static-fire in the vice to boost your motor's thrust quality!</p>`;
    for (const r of FUEL_RECIPES) {
      const qual = Math.round((state.fuelQuality[r.id] || 1.0) * 100);
      const can = state.cash >= r.cost;
      const div = document.createElement("div");
      div.className = "sim-item";
      div.innerHTML = `
        <div>
          <h4>⚗️ ${r.name} <span style="color:var(--cyan)">(${qual}% Qual)</span></h4>
          <p>${r.desc} · Cost: $${r.cost}</p>
        </div>
        <button class="btn ${can ? "primary" : "ghost"} small" type="button" ${can ? "" : "disabled"}>MIX</button>
      `;
      div.querySelector("button").addEventListener("click", () => {
        audio.sfxClick();
        startFuelMix(r);
      });
      body.appendChild(div);
    }
  }

  function startFuelMix(recipe) {
    state.cash -= recipe.cost;
    refresh();
    let stage = 0; // 0 = ingredientA, 1 = ingredientB, 2 = vice test
    let valA = 0;
    let valB = 0;
    let pouring = false;
    let rafId = 0;
    let lastT = performance.now();

    body.innerHTML = `
      <div class="sticky-note">
        <div>- ${recipe.ingredientA}: <b>${recipe.targetA}g</b></div>
        <div>- ${recipe.ingredientB}: <b>${recipe.targetB}g</b></div>
      </div>
      <div class="scale-box">
        <div id="fl-step" style="font-size:13px;font-weight:800">Step 1: Hold to pour ${recipe.ingredientA}</div>
        <div class="scale-lcd" id="fl-lcd">0.0 g</div>
        <div class="btn-row" style="width:100%">
          <button class="btn accent big" id="fl-pour" type="button">⬇ HOLD TO POUR</button>
          <button class="btn good" id="fl-next" type="button">NEXT →</button>
        </div>
      </div>
    `;

    const lcd = body.querySelector("#fl-lcd");
    const stepEl = body.querySelector("#fl-step");
    const pourBtn = body.querySelector("#fl-pour");
    const nextBtn = body.querySelector("#fl-next");

    const tick = (now) => {
      const dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now;
      if (pouring && stage < 2) {
        const rate = stage === 0 ? recipe.targetA * 0.62 : recipe.targetB * 0.62;
        if (stage === 0) {
          valA = Math.min(recipe.targetA * 1.6, valA + rate * dt);
          lcd.textContent = `${valA.toFixed(1)} g`;
        } else {
          valB = Math.min(recipe.targetB * 1.6, valB + rate * dt);
          lcd.textContent = `${valB.toFixed(1)} g`;
        }
        if (Math.random() < 0.35) audio.sfxPour();
      }
      if (!modal.hidden && stage < 2) rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    const stopPour = () => { pouring = false; };
    pourBtn.addEventListener("pointerdown", () => { pouring = true; });
    window.addEventListener("pointerup", stopPour);
    window.addEventListener("pointercancel", stopPour);

    nextBtn.addEventListener("click", () => {
      pouring = false;
      audio.sfxSnap();
      if (stage === 0) {
        stage = 1;
        stepEl.textContent = `Step 2: Hold to pour ${recipe.ingredientB}`;
        lcd.textContent = "0.0 g";
      } else if (stage === 1) {
        stage = 2;
        cancelAnimationFrame(rafId);
        window.removeEventListener("pointerup", stopPour);
        window.removeEventListener("pointercancel", stopPour);
        const errA = Math.abs(valA - recipe.targetA) / recipe.targetA;
        const errB = Math.abs(valB - recipe.targetB) / recipe.targetB;
        const acc = Math.max(0, 1 - (errA + errB) * 0.7);
        const quality = Number((0.92 + acc * 0.43).toFixed(2)); // 0.92x .. 1.35x
        state.fuelQuality[recipe.id] = Math.max(state.fuelQuality[recipe.id] || 1.0, quality);
        state.fuelCrafted += 1;
        addKnowledge(state, 10);
        refresh();
        runViceTest(recipe, quality, acc);
      }
    });
  }

  function runViceTest(recipe, quality, acc) {
    audio.sfxStage();
    body.innerHTML = `
      <div class="scale-box">
        <div style="font-size:13px;font-weight:800">🔥 VICE STATIC-FIRE THRUST CURVE</div>
        <canvas class="thrust-canvas" id="tc-canvas" width="420" height="110"></canvas>
        <p style="margin:0;font-size:13px">Mix Precision: <b>${Math.round(acc * 100)}%</b> · Motor Quality: <b style="color:var(--green)">${Math.round(quality * 100)}%</b></p>
        <button class="btn primary" id="fl-done" type="button">BACK TO FUEL LAB</button>
      </div>
    `;
    body.querySelector("#fl-done").addEventListener("click", renderFuelLab);
    const cv = body.querySelector("#tc-canvas");
    const c = cv.getContext("2d");
    let p = 0;
    const draw = () => {
      p = Math.min(1, p + 0.035);
      c.fillStyle = "#0b111c";
      c.fillRect(0, 0, cv.width, cv.height);
      c.strokeStyle = "rgba(255,255,255,0.12)";
      c.beginPath();
      c.moveTo(0, 90); c.lineTo(420, 90);
      c.stroke();

      c.strokeStyle = "#35c5ff";
      c.lineWidth = 3;
      c.beginPath();
      const maxX = Math.floor(p * 400);
      for (let x = 0; x <= maxX; x += 4) {
        const t = x / 400;
        const thrust = Math.sin(Math.min(1, t * 4) * Math.PI * 0.5) * Math.pow(1 - t, 0.7) * quality;
        const y = 94 - thrust * 62;
        if (x === 0) c.moveTo(10 + x, y);
        else c.lineTo(10 + x, y);
      }
      c.stroke();
      if (p < 1 && !modal.hidden) requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  }

  function renderLaptop(tab) {
    body.innerHTML = `
      <div class="sim-tabs">
        <button class="sim-tab ${tab === "mytube" ? "active" : ""}" id="tab-mt" type="button">▶ MyTube</button>
        <button class="sim-tab ${tab === "fc" ? "active" : ""}" id="tab-fc" type="button">⚙ Flight Computer</button>
      </div>
      <div id="lap-content" style="display:flex;flex-direction:column;gap:8px"></div>
    `;
    body.querySelector("#tab-mt").addEventListener("click", () => renderLaptop("mytube"));
    body.querySelector("#tab-fc").addEventListener("click", () => renderLaptop("fc"));
    const wrap = body.querySelector("#lap-content");

    if (tab === "mytube") {
      const canUpload = state.lastFlight && !state.lastFlight.uploaded;
      const viralMult = (state.perks.includes("viral") ? 1.35 : 1.0) * (state.modules.camera ? 1.3 : 1.0);
      const estPay = canUpload ? Math.max(4, Math.round((4 + Math.sqrt(state.lastFlight.maxAlt) * 1.45 + (state.lastFlight.crashed ? 6 : 3)) * viralMult)) : 0;

      const header = document.createElement("div");
      header.className = "sim-item";
      header.innerHTML = `
        <div>
          <h4>▶ Toward The Sky Channel</h4>
          <p>Subscribers: <b>${state.subscribers}</b> · Total Views: <b>${state.totalViews} 🚀</b></p>
        </div>
        <button class="btn ${canUpload ? "accent" : "ghost"} small" id="mt-up" type="button" ${canUpload ? "" : "disabled"}>${canUpload ? `UPLOAD (+$${estPay})` : "NO NEW FLIGHT"}</button>
      `;
      header.querySelector("#mt-up").addEventListener("click", () => {
        if (!canUpload) return;
        const views = Math.round(60 + state.lastFlight.maxAlt * 1.8 + Math.random() * 90);
        const newSubs = Math.max(3, Math.round(views * 0.045));
        state.lastFlight.uploaded = true;
        state.cash += estPay;
        state.subscribers += newSubs;
        state.totalViews += views;
        state.mytubeUploads += 1;
        state.videos.unshift({
          title: `Flight #${state.flights} (${Math.round(state.lastFlight.maxAlt)}m${state.lastFlight.crashed ? " CRASH!" : ""})`,
          views,
          pay: estPay,
        });
        if (state.videos.length > 6) state.videos.length = 6;
        audio.sfxCash();
        refresh();
        renderLaptop("mytube");
      });
      wrap.appendChild(header);

      if (state.videos.length === 0) {
        const p = document.createElement("p");
        p.style.cssText = "margin:0;font-size:12px;color:var(--muted)";
        p.textContent = "Launch a rocket first, then upload your flight video here to earn subscribers & ad money!";
        wrap.appendChild(p);
      } else {
        for (const v of state.videos) {
          const item = document.createElement("div");
          item.className = "sim-item";
          item.innerHTML = `<div><h4>📺 ${v.title}</h4><p>${v.views} 🚀 views</p></div><b style="color:var(--green)">+$${v.pay}</b>`;
          wrap.appendChild(item);
        }
      }
    } else {
      // Flight Computer Modules & Rules
      for (const m of FLIGHT_MODULES) {
        const owned = !!state.modules[m.id];
        const can = !owned && state.cash >= m.cost;
        const item = document.createElement("div");
        item.className = "sim-item";
        item.innerHTML = `
          <div>
            <h4>${m.icon} ${m.name}</h4>
            <p>${m.desc}</p>
          </div>
          <button class="btn ${owned ? "good" : can ? "primary" : "ghost"} small" type="button" ${owned || !can ? "disabled" : ""}>${owned ? "INSTALLED" : `$${m.cost}`}</button>
        `;
        item.querySelector("button").addEventListener("click", () => {
          if (owned || state.cash < m.cost) return;
          state.cash -= m.cost;
          state.modules[m.id] = true;
          audio.sfxCash();
          refresh();
          renderLaptop("fc");
        });
        wrap.appendChild(item);
      }

      // Scratch-like Flight Logic toggles (matches ss-11.jpg)
      const rules = document.createElement("div");
      rules.className = "sim-item";
      rules.style.flexDirection = "column";
      rules.style.alignItems = "stretch";
      rules.innerHTML = `
        <h4 style="margin-bottom:6px">🧩 Flight Computer Program Blocks</h4>
        <label class="toggle-chip"><input type="checkbox" id="fc-chute" ${state.fcRules.autoChute ? "checked" : ""}> When Apogee Reached → Deploy Parachute (requires Ejection Module)</label>
        <label class="toggle-chip"><input type="checkbox" id="fc-stage" ${state.fcRules.autoStage ? "checked" : ""}> When Stage 1 Burnout → Deploy Decoupler (requires Auto-Stage)</label>
        <label class="toggle-chip"><input type="checkbox" id="fc-stab" ${state.fcRules.activeStab ? "checked" : ""}> Repeat Forever → Active Fin Stabilizer (requires Wing Control)</label>
      `;
      rules.querySelector("#fc-chute").addEventListener("change", (e) => { state.fcRules.autoChute = e.target.checked; refresh(); });
      rules.querySelector("#fc-stage").addEventListener("change", (e) => { state.fcRules.autoStage = e.target.checked; refresh(); });
      rules.querySelector("#fc-stab").addEventListener("change", (e) => { state.fcRules.activeStab = e.target.checked; refresh(); });
      wrap.appendChild(rules);
    }
  }

  function renderShop(cat) {
    const cats = [
      ["nose", "Nose"], ["body", "Body"], ["fins", "Fins"], ["fuel", "Fuel"], ["nozzle", "Nozzle"], ["perks", "Perks"]
    ];
    body.innerHTML = `
      <div class="sim-tabs">${cats.map(([k, lbl]) => `<button class="sim-tab ${cat === k ? "active" : ""}" data-sc="${k}" type="button">${lbl}</button>`).join("")}</div>
      <div id="shop-items" style="display:flex;flex-direction:column;gap:8px"></div>
    `;
    for (const b of body.querySelectorAll("[data-sc]")) {
      b.addEventListener("click", () => renderShop(b.dataset.sc));
    }
    const wrap = body.querySelector("#shop-items");
    if (cat === "perks") {
      for (const pk of PERKS) {
        const unlocked = state.perks.includes(pk.id);
        const div = document.createElement("div");
        div.className = "sim-item";
        div.innerHTML = `<div><h4>🧠 ${pk.name}</h4><p>${pk.desc} (Unlocks at Knowledge Lv ${pk.reqLevel})</p></div><b style="color:${unlocked ? "var(--green)" : "var(--muted)"}">${unlocked ? "ACTIVE" : "LOCKED"}</b>`;
        wrap.appendChild(div);
      }
      return;
    }
    for (const p of PARTS[cat]) {
      const owned = state.ownedParts[cat].includes(p.id);
      const can = !owned && state.cash >= p.cost;
      const div = document.createElement("div");
      div.className = "sim-item";
      div.innerHTML = `
        <div>
          <h4>${p.name}</h4>
          <p>${p.desc} · Mass ${p.mass}kg</p>
        </div>
        <button class="btn ${owned ? "good" : can ? "primary" : "ghost"} small" type="button" ${owned || !can ? "disabled" : ""}>${owned ? "OWNED" : `$${p.cost}`}</button>
      `;
      div.querySelector("button").addEventListener("click", () => {
        if (owned || state.cash < p.cost) return;
        state.cash -= p.cost;
        state.ownedParts[cat].push(p.id);
        state.rocket[cat] = p.id;
        audio.sfxCash();
        refresh();
        renderShop(cat);
      });
      wrap.appendChild(div);
    }
  }
}
