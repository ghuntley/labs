// Life-sim modals: Chores, Kitchen Cooking, Fuel Lab (Scale + Thrust Curve), Laptop (MyTube & Flight Computer), Shop
import { PARTS, CHORES, MEALS, FUEL_RECIPES, FLIGHT_MODULES, PERKS } from './data.js';
import { addKnowledge } from './state.js';
import { icon, partPreview } from './icons.js';

export function openSimModal(kind, ctx) {
  const { state, audio, onStateChange, scene } = ctx;
  const modal = document.getElementById('sim-modal');
  const titleEl = document.getElementById('sim-title');
  const body = document.getElementById('sim-body');
  modal.dataset.kind = kind;
  modal.classList.remove('testing');
  modal.hidden = false;
  body.scrollTop = 0;

  const refresh = () => {
    ctx.save();
    onStateChange();
  };

  if (kind === 'chores') {
    titleEl.textContent = 'Neighborhood chores';
    renderChoresList();
  } else if (kind === 'kitchen') {
    titleEl.textContent = 'Home kitchen';
    renderKitchenList();
  } else if (kind === 'fuellab') {
    titleEl.textContent = 'Fuel Lab';
    renderFuelLab();
  } else if (kind === 'laptop') {
    titleEl.textContent = 'Basement laptop';
    renderLaptop('mytube');
  } else if (kind === 'shop') {
    titleEl.textContent = `Parts shop · $${state.cash}`;
    renderShop('nose');
  }

  function renderChoresList() {
    body.innerHTML = `<p style="margin:0;font-size:12px;color:var(--muted)">Help neighbors around the block to earn cash for rocket parts. Energy: <b>${state.energy}/${state.maxEnergy}</b></p>`;
    for (const c of CHORES) {
      const can = state.energy >= c.energy;
      const div = document.createElement('div');
      div.className = 'sim-item';
      div.innerHTML = `
        <i>${icon(c.id, 26)}</i>
        <div>
          <h4>${c.name}</h4>
          <p>${c.desc} · <b>+$${c.pay}</b> · -${c.energy} Energy</p>
        </div>
        <button class="btn ${can ? 'primary' : 'ghost'} small" type="button" ${can ? '' : 'disabled'}>${can ? 'START' : 'TIRED'}</button>
      `;
      div.querySelector('button').addEventListener('click', () => {
        audio.sfxClick();
        startChoreGame(c);
      });
      body.appendChild(div);
    }
  }

  function startChoreGame(chore) {
    const count = chore.id === 'mow' ? 10 : chore.id === 'garage' ? 8 : 6;
    let remaining = count;
    const symbol = icon(chore.id, 28);
    body.innerHTML = `
      <p style="margin:0;font-size:13px"><b>${chore.name}</b> — Tap or swipe across all ${count} spots. (<span id="ch-rem">${remaining}</span> left)</p>
      <div class="lawn-grid" id="ch-grid" data-game-controls></div>
      <button class="btn ghost small" id="ch-back" type="button">← Back to Chores</button>
    `;
    const grid = body.querySelector('#ch-grid');
    body.querySelector('#ch-back').addEventListener('click', renderChoresList);
    grid.addEventListener('pointermove', (event) => {
      if (!event.buttons) return;
      const tile = document.elementFromPoint(event.clientX, event.clientY)?.closest('.lawn-tile');
      if (tile && grid.contains(tile)) tile.click();
    });
    for (let i = 0; i < count; i++) {
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'lawn-tile';
      tile.innerHTML = symbol;
      tile.setAttribute('aria-label', `${chore.name} ${i + 1}`);
      const clearTile = () => {
        if (tile.classList.contains('mowed')) return;
        tile.classList.add('mowed');
        tile.innerHTML = icon('check');
        remaining--;
        audio.sfxSnap();
        const remEl = body.querySelector('#ch-rem');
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
                <h4>Chore complete!</h4>
                <p>Neighbor paid you <b>+$${chore.pay}</b>. Great work!</p>
              </div>
              <button class="btn primary small" id="ch-again" type="button">MORE CHORES</button>
            </div>
          `;
          body.querySelector('#ch-again').addEventListener('click', renderChoresList);
        }
      };
      tile.addEventListener('pointerdown', clearTile);
      tile.addEventListener('click', clearTile);
      grid.appendChild(tile);
    }
  }

  function renderKitchenList() {
    body.innerHTML = `<p style="margin:0;font-size:12px;color:var(--muted)">Cook meals to refill Energy &amp; earn Knowledge XP (Level ${state.level}), or sell them to hungry neighbors!</p>`;
    for (const m of MEALS) {
      const can = state.cash >= m.ingCost;
      const div = document.createElement('div');
      div.className = 'sim-item';
      div.innerHTML = `
        <div>
          <h4>${m.name}</h4>
          <p>Ingredients $${m.ingCost} · Eat: +${m.energy} Energy, +${m.knowledge} Know · Sell: $${m.sell}</p>
        </div>
        <button class="btn ${can ? 'accent' : 'ghost'} small" type="button" ${can ? '' : 'disabled'}>COOK</button>
      `;
      div.querySelector('button').addEventListener('click', () => {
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
    const colors = ['#e6b873', '#8d4925', '#ffd54f', '#52b788', '#e6b873'];
    body.innerHTML = `
      <p><b>${meal.name}</b> · Add each ingredient in order.</p>
      <div class="burger-stack" id="cook-stack"></div>
      <div class="btn-row" id="cook-btns"></div>
    `;
    const stack = body.querySelector('#cook-stack');
    const btns = body.querySelector('#cook-btns');

    const renderStepBtn = () => {
      btns.innerHTML = '';
      if (idx >= meal.steps.length) {
        state.mealsCooked += 1;
        refresh();
        btns.innerHTML = `
          <button class="btn good" id="eat-btn" type="button">Eat · +${meal.energy} energy, +${meal.knowledge} XP</button>
          <button class="btn primary" id="sell-btn" type="button">Sell to neighbor · +$${meal.sell}</button>
        `;
        btns.querySelector('#eat-btn').addEventListener('click', () => {
          state.energy = Math.min(state.maxEnergy, state.energy + meal.energy);
          const oldLevel = state.level;
          addKnowledge(state, meal.knowledge);
          const perks = PERKS.filter((p) => p.reqLevel > oldLevel && p.reqLevel <= state.level).map((p) => p.name);
          audio.sfxCash();
          refresh();
          body.innerHTML = `<div class="sim-item"><div><h4>${meal.name} finished!</h4><p>Energy: ${state.energy}/${state.maxEnergy} · Level ${state.level}. ${perks.length ? 'Unlocked: ' + perks.join(', ') : ''}</p></div><button class="btn primary small" id="k-back">Kitchen</button></div>`;
          body.querySelector('#k-back').addEventListener('click', renderKitchenList);
        });
        btns.querySelector('#sell-btn').addEventListener('click', () => {
          state.cash += meal.sell;
          audio.sfxCash();
          refresh();
          body.innerHTML = `<div class="sim-item"><div><h4>Sold to neighbor!</h4><p>"Wow, it smells amazing!" Earned <b>+$${meal.sell}</b>.</p></div><button class="btn primary small" id="k-back" type="button">KITCHEN</button></div>`;
          body.querySelector('#k-back').addEventListener('click', renderKitchenList);
        });
        return;
      }
      const stepName = meal.steps[idx];
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn primary big';
      b.textContent = `+ Add ${stepName}  (${idx + 1}/${meal.steps.length})`;
      b.addEventListener('click', () => {
        audio.sfxSnap();
        const layer = document.createElement('div');
        layer.className = 'burger-layer';
        layer.style.background = colors[idx % colors.length];
        layer.style.color = '#111';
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
    modal.classList.remove('testing');
    if (scene.mode === 'lab') {
      scene.setMode('workshop');
      onStateChange();
    }
    body.innerHTML = `<p>Weigh a blend, then test it in the motor vise. Your best result boosts that motor on every flight. Balance: <b>$${state.cash}</b></p>`;
    for (const r of FUEL_RECIPES) {
      const qual = Math.round((state.fuelQuality[r.id] || 1.0) * 100);
      const can = state.cash >= r.cost;
      const div = document.createElement('div');
      div.className = 'sim-item';
      div.innerHTML = `
        <div>
          <h4>${r.name} <span style="color:var(--cyan)"> · ${qual}%</span></h4>
          <p>${r.desc} · Cost: $${r.cost}</p>
        </div>
        <button class="btn ${can ? 'primary' : 'ghost'} small" type="button" ${can ? '' : 'disabled'}>MIX</button>
      `;
      div.querySelector('button').addEventListener('click', () => {
        audio.sfxClick();
        startFuelMix(r);
      });
      body.appendChild(div);
    }
  }

  function startFuelMix(recipe) {
    state.cash -= recipe.cost;
    refresh();
    modal.classList.add('testing');
    scene.labStep(false, 0);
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
          <button class="btn accent big" id="fl-pour" type="button" data-game-controls>Hold to pour</button>
          <button class="btn good" id="fl-next" type="button" disabled>Next →</button>
        </div>
      </div>
    `;

    const lcd = body.querySelector('#fl-lcd');
    const stepEl = body.querySelector('#fl-step');
    const pourBtn = body.querySelector('#fl-pour');
    const nextBtn = body.querySelector('#fl-next');

    const tick = (now) => {
      if (modal.hidden || !lcd.isConnected) return;
      const dt = Math.min(0.12, Math.max(0, (now - lastT) / 1000));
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
        scene.labStep(false, (valA + valB) / (recipe.targetA + recipe.targetB), stage, stage === 0 ? valA : valB);
        nextBtn.disabled = (stage === 0 ? valA : valB) === 0;
        if (Math.random() < 0.35) audio.sfxPour();
      }
      if (!modal.hidden && stage < 2) rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    const stopPour = () => {
      if (pouring && stage < 2 && !modal.hidden)
        scene.labStep(false, (valA + valB) / (recipe.targetA + recipe.targetB), -1, stage === 0 ? valA : valB);
      pouring = false;
    };
    pourBtn.onpointerdown = (e) => {
      pourBtn.setPointerCapture(e.pointerId);
      lastT = performance.now();
      pouring = true;
    };
    pourBtn.onlostpointercapture = stopPour;
    pourBtn.onkeydown = (e) => {
      if (e.code === 'Space' && !e.repeat) {
        lastT = performance.now();
        pouring = true;
      }
    };
    pourBtn.onkeyup = pourBtn.onblur = stopPour;

    nextBtn.addEventListener('click', () => {
      pouring = false;
      audio.sfxSnap();
      if (stage === 0) {
        stage = 1;
        stepEl.textContent = `Step 2: Hold to pour ${recipe.ingredientB}`;
        lcd.textContent = '0.0 g';
        nextBtn.disabled = true;
        nextBtn.textContent = 'Static fire';
        scene.labStep(false, valA / (recipe.targetA + recipe.targetB));
      } else if (stage === 1) {
        stage = 2;
        cancelAnimationFrame(rafId);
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
    scene.labStep(true, 0);
    body.innerHTML = `
      <div class="scale-box">
        <div style="font-size:13px;font-weight:800">Static fire · ${recipe.name}</div>
        <canvas class="thrust-canvas" id="tc-canvas" width="420" height="110"></canvas>
        <p style="margin:0;font-size:13px">Mix Precision: <b>${Math.round(acc * 100)}%</b> · Motor Quality: <b style="color:var(--green)">${Math.round(quality * 100)}%</b></p>
        <button class="btn primary" id="fl-done" type="button">BACK TO FUEL LAB</button>
      </div>
    `;
    body.querySelector('#fl-done').addEventListener('click', renderFuelLab);
    const cv = body.querySelector('#tc-canvas');
    const c = cv.getContext('2d');
    const start = performance.now();
    const draw = (now) => {
      if (!cv.isConnected || modal.hidden) return;
      const p = Math.min(1, (now - start) / 1330);
      c.fillStyle = '#0b111c';
      c.fillRect(0, 0, cv.width, cv.height);
      c.strokeStyle = 'rgba(255,255,255,0.12)';
      c.beginPath();
      c.moveTo(0, 90);
      c.lineTo(420, 90);
      c.stroke();

      c.strokeStyle = '#35c5ff';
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
    titleEl.textContent = `Basement laptop   /   $${state.cash}`;
    body.innerHTML = `
      <div class="sim-tabs">
        <button class="sim-tab ${tab === 'mytube' ? 'active' : ''}" id="tab-mt" type="button">${icon('play', 19)} MyTube</button>
        <button class="sim-tab ${tab === 'fc' ? 'active' : ''}" id="tab-fc" type="button">${icon('chip', 19)} Flight Computer</button>
      </div>
      <div id="lap-content" style="display:flex;flex-direction:column;gap:8px"></div>
    `;
    body.querySelector('#tab-mt').addEventListener('click', () => renderLaptop('mytube'));
    body.querySelector('#tab-fc').addEventListener('click', () => renderLaptop('fc'));
    const wrap = body.querySelector('#lap-content');

    if (tab === 'mytube') {
      const canUpload = state.lastFlight && !state.lastFlight.uploaded && state.mytubeUploads < state.flights;
      const viralMult = (state.perks.includes('viral') ? 1.35 : 1.0) * (state.modules.camera ? 1.3 : 1.0);
      const estPay = canUpload
        ? Math.max(
            4,
            Math.round(
              (4 + Math.sqrt(state.lastFlight.maxAlt) * 1.45 + (state.lastFlight.crashed ? 6 : 3)) * viralMult,
            ),
          )
        : 0;

      const frames = state.lastFlight?.frames || [];
      const player = document.createElement('div');
      player.className = 'player';
      if (frames.length) {
        player.innerHTML = `<img alt="Latest flight"><button>${icon('play', 15)} Replay flight ${state.flights}</button>`;
        const frame = player.querySelector('img'),
          play = player.querySelector('button');
        let idx = 0,
          timer;
        frame.src = frames[0];
        const advance = () => {
          if (modal.hidden || !frame.isConnected) return;
          frame.src = frames[idx++];
          if (idx < frames.length) timer = setTimeout(advance, 245);
          else {
            idx = 0;
            play.innerHTML = `${icon('play', 15)} Replay flight ${state.flights}`;
            timer = null;
          }
        };
        play.onclick = () => {
          if (timer) {
            clearTimeout(timer);
            timer = null;
            play.innerHTML = `${icon('play', 15)} Play`;
          } else {
            play.textContent = 'Ⅱ   Pause';
            advance();
          }
        };
      } else {
        if (scene.preview) player.innerHTML = `<img src="${scene.preview}" alt="Backyard launch pad">`;
        player.innerHTML += `<i>${icon('play', 54)}</i>`;
      }
      wrap.appendChild(player);
      const header = document.createElement('div');
      header.className = 'sim-item';
      header.innerHTML = `
        <div>
          <h4>Toward the Sky</h4>
          <p><b>${state.subscribers}</b> subscribers · <b>${state.totalViews}</b> views</p>
        </div>
        <button class="btn ${canUpload ? 'accent' : 'ghost'} small" id="mt-up" type="button" ${canUpload ? '' : 'disabled'}>${canUpload ? `Upload +$${estPay}` : state.lastFlight ? 'Uploaded' : 'No footage'}</button>
      `;
      header.querySelector('#mt-up').addEventListener('click', () => {
        if (!canUpload) return;
        const views = Math.round(60 + state.lastFlight.maxAlt * 1.8 + Math.random() * 90);
        const newSubs = Math.max(3, Math.round(views * 0.045 * (state.perks.includes('viral') ? 1.35 : 1)));
        state.lastFlight.uploaded = true;
        state.cash += estPay;
        state.subscribers += newSubs;
        state.totalViews += views;
        state.mytubeUploads += 1;
        state.videos.unshift({
          title: `Flight #${state.flights} (${Math.round(state.lastFlight.maxAlt)}m${state.lastFlight.crashed ? ' CRASH!' : ''})`,
          views,
          pay: estPay,
        });
        if (state.videos.length > 6) state.videos.length = 6;
        audio.sfxCash();
        refresh();
        renderLaptop('mytube');
      });
      wrap.appendChild(header);

      if (state.videos.length === 0) {
        const p = document.createElement('p');
        p.style.cssText = 'margin:0;font-size:12px;color:var(--muted)';
        p.textContent = canUpload
          ? `Flight ${state.flights} · ${Math.round(state.lastFlight.maxAlt)} m · Ready to upload`
          : 'Launch a rocket, then upload your flight here to earn subscribers and ad revenue.';
        wrap.appendChild(p);
      } else {
        for (const v of state.videos) {
          const item = document.createElement('div');
          item.className = 'sim-item';
          item.innerHTML = `<i>${icon('play', 18)}</i><div><h4></h4><p>${v.views} views</p></div><b style="color:var(--green)">+$${v.pay}</b>`;
          item.querySelector('h4').textContent = v.title;
          wrap.appendChild(item);
        }
      }
    } else {
      // Flight Computer Modules & Rules
      for (const m of FLIGHT_MODULES) {
        const owned = !!state.modules[m.id];
        const can = !owned && state.cash >= m.cost;
        const item = document.createElement('div');
        item.className = 'sim-item';
        item.innerHTML = `
          <i>${icon({ camera: 'camera', ejection: 'chute', wings: 'fins', autostage: 'chip' }[m.id])}</i>
          <div>
            <h4>${m.name}</h4>
            <p>${m.desc}</p>
          </div>
          <button class="btn ${owned ? 'good' : can ? 'primary' : 'ghost'} small" type="button" ${owned || !can ? 'disabled' : ''}>${owned ? 'INSTALLED' : `$${m.cost}`}</button>
        `;
        item.querySelector('button').addEventListener('click', () => {
          if (owned || state.cash < m.cost) return;
          state.cash -= m.cost;
          state.modules[m.id] = true;
          audio.sfxCash();
          refresh();
          renderLaptop('fc');
        });
        wrap.appendChild(item);
      }

      // Scratch-like Flight Logic toggles (matches ss-11.jpg)
      const rules = document.createElement('div');
      rules.className = 'sim-item';
      rules.style.flexDirection = 'column';
      rules.style.alignItems = 'stretch';
      rules.innerHTML = `
        <h4>Program rules</h4>
        <label class="toggle-chip"><input type="checkbox" id="fc-chute" ${state.fcRules.autoChute ? 'checked' : ''}> When Apogee Reached → Deploy Parachute (requires Ejection Module)</label>
        <label class="toggle-chip"><input type="checkbox" id="fc-stage" ${state.fcRules.autoStage ? 'checked' : ''}> When Stage 1 Burnout → Deploy Decoupler (requires Auto-Stage)</label>
        <label class="toggle-chip"><input type="checkbox" id="fc-stab" ${state.fcRules.activeStab ? 'checked' : ''}> Repeat Forever → Active Fin Stabilizer (requires Wing Control)</label>
      `;
      rules.querySelector('#fc-chute').addEventListener('change', (e) => {
        state.fcRules.autoChute = e.target.checked;
        refresh();
      });
      rules.querySelector('#fc-stage').addEventListener('change', (e) => {
        state.fcRules.autoStage = e.target.checked;
        refresh();
      });
      rules.querySelector('#fc-stab').addEventListener('change', (e) => {
        state.fcRules.activeStab = e.target.checked;
        refresh();
      });
      wrap.appendChild(rules);
    }
  }

  function renderShop(cat) {
    titleEl.textContent = `Parts shop · $${state.cash}`;
    const cats = [
      ['nose', 'Nose'],
      ['body', 'Body'],
      ['fins', 'Fins'],
      ['fuel', 'Fuel'],
      ['nozzle', 'Nozzle'],
      ['perks', 'Perks'],
    ];
    body.innerHTML = `
      <div class="sim-tabs">${cats.map(([k, lbl]) => `<button class="sim-tab ${cat === k ? 'active' : ''}" data-sc="${k}" type="button">${lbl}</button>`).join('')}</div>
      <div id="shop-items" style="display:flex;flex-direction:column;gap:8px"></div>
    `;
    for (const b of body.querySelectorAll('[data-sc]')) {
      b.addEventListener('click', () => renderShop(b.dataset.sc));
    }
    const wrap = body.querySelector('#shop-items');
    if (cat === 'perks') {
      for (const pk of PERKS) {
        const unlocked = state.perks.includes(pk.id);
        const div = document.createElement('div');
        div.className = 'sim-item';
        div.innerHTML = `<div><h4>${pk.name}</h4><p>${pk.desc} (Unlocks at Knowledge Lv ${pk.reqLevel})</p></div><b style="color:${unlocked ? 'var(--green)' : 'var(--muted)'}">${unlocked ? 'ACTIVE' : 'LOCKED'}</b>`;
        wrap.appendChild(div);
      }
      return;
    }
    for (const p of PARTS[cat]) {
      const owned = state.ownedParts[cat].includes(p.id);
      const can = !owned && state.cash >= p.cost;
      const div = document.createElement('div');
      div.className = 'sim-item';
      div.innerHTML = `
        <img class="part-preview" alt="" src="${partPreview(cat, p)}">
        <div>
          <h4>${p.name}</h4>
          <p>${p.desc} · Mass ${p.mass}kg</p>
        </div>
        <button class="btn ${owned ? 'good' : can ? 'primary' : 'ghost'} small" type="button" ${owned || !can ? 'disabled' : ''}>${owned ? 'OWNED' : `$${p.cost}`}</button>
      `;
      div.querySelector('button').addEventListener('click', () => {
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
