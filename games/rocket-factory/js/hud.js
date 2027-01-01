// DOM for the in-game interface. Reads game state; never mutates the sim directly.
import { ITEMS, I, RECIPES, MACHINES, MI, UPGRADES, PHASES, SPLITTER_PHASE, ORE_PHASE, phaseDef, recipesOf } from './data.js';
import { ST, BELT, BRIDGE, SPLIT, hasOutput } from './sim.js';
import { icon, itemIcon } from './icons.js';
import { choices, craftMult, ratePerMin, recipeRate, production, Counter, fmtTime } from './guide.js';
import { feel as F, rules as T } from './tuning.js';

export const $ = (id) => document.getElementById(id);
export const html = (s) => { const t = document.createElement('template'); t.innerHTML = s.trim(); return t.content.firstElementChild; };
const short = (n) => (n >= 10000 ? Math.floor(n / 1000) + 'k' : n >= 1000 && (innerWidth < 800 || innerHeight <= 520) ? (n / 1000).toFixed(1) + 'k' : String(n));
const setText = (el, s) => { if (el.textContent !== s) el.textContent = s; };
const setHTML = (el, s) => { if (el._h !== s) { el._h = s; el.innerHTML = s; } };
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export const BUILD_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0'];
export const BUILD_ORDER = ['belt', 'drill', 'smelter', 'assembler', 'generator', 'split', 'depot', 'solar', 'refinery', 'fabricator'];
const TOOL_INFO = {
  belt: { name: 'Belt', desc: 'Drag from a machine to another machine or the Launch Hub. Crosses other belts on bridges.', phase: 0 },
  split: { name: 'Splitter', desc: 'Place on a belt to divide its flow. Or just drag a new belt out of an existing one.', phase: SPLITTER_PHASE },
};
export const toolName = (id) => TOOL_INFO[id]?.name || MACHINES[MI[id]].name;
export const toolDesc = (id) => TOOL_INFO[id]?.desc || MACHINES[MI[id]].desc;
export const toolPhase = (id) => TOOL_INFO[id]?.phase ?? MACHINES[MI[id]].phase;

export function costHTML(sim, cost) {
  if (!cost.length) return '<span class="cost"><span>Free</span></span>';
  return `<span class="cost">${cost.map(([i, n]) => `<span class="${sim.stock[i] < n ? 'lack' : ''}" title="${ITEMS[i].name}">${itemIcon(i)}${n}</span>`).join('')}</span>`;
}
const ingr = (list) => `<span class="cost">${list.map(([i, n]) => `<span title="${ITEMS[i].name}">${n > 1 ? n + '×' : ''}${itemIcon(i)}</span>`).join('')}</span>`;
export function recipeHTML(r, mult = 1) {
  const R = RECIPES[r];
  return `<div class="recipe-line">${ingr(R.inp)}<span class="arrow">➜</span>${ingr([[R.out, R.n]])}<span>${ITEMS[R.out].name}</span><span class="per">${Math.round(recipeRate(r) * mult)}/min</span></div>`;
}
const STATUS = { [ST.idle]: ['idle', 'Idle'], [ST.work]: ['work', 'Working'], [ST.starved]: ['starved', 'Waiting for input'], [ST.blocked]: ['blocked', 'Output full'], [ST.nopower]: ['nopower', 'No power'] };

export class Hud {
  constructor(game) {
    this.g = game;
    this.counters = ITEMS.map(() => new Counter());
    this.toolEls = {};
    $('btn-research').innerHTML = icon('flask');
    $('btn-codex').innerHTML = icon('book');
    $('btn-menu').innerHTML = icon('menu');
    $('panel-close').innerHTML = icon('close');
    $('cam-l').innerHTML = icon('camL'); $('cam-r').innerHTML = icon('camR');
    $('zoom-in').innerHTML = icon('plus'); $('zoom-out').innerHTML = icon('minus'); $('cam-home').innerHTML = icon('home');
    $('hint').innerHTML = `${icon('bulb')}Hint`;
    $('launch').innerHTML = `${icon('rocket')}Launch!`;
    $('boost').innerHTML = `<i class="fillbg"></i>${icon('bolt')}<span>Overdrive</span>`;

    const mk = (parent, id, ic, label, key, fn) => {
      const b = html(`<button class="tool" id="tool-${id}" data-tool="${id}" aria-pressed="false" aria-label="${label}">${key ? `<kbd>${key}</kbd>` : ''}${icon(ic)}<span>${label}</span></button>`);
      b.onclick = () => { fn(); b.blur(); };
      b.onpointerenter = (e) => { if (e.pointerType === 'mouse') this.tip(id, b); };
      b.onpointerleave = () => { $('tip').hidden = true; };
      parent.append(b);
      this.toolEls[id] = b;
      return b;
    };
    mk($('tools'), 'select', 'hand', 'Select', '', () => game.setTool('select'));
    mk($('tools'), 'remove', 'trash', 'Remove', 'X', () => game.setTool(game.tool === 'remove' ? 'select' : 'remove'));
    mk($('tools'), 'undo', 'undo', 'Undo', 'Z', () => game.undo()).removeAttribute('aria-pressed');
    mk($('tools'), 'ping', 'ping', 'Ping', 'P', () => game.setTool(game.tool === 'ping' ? 'select' : 'ping'));
    BUILD_ORDER.forEach((id, i) => mk($('buildbar'), id, id, id === 'depot' ? 'Depot' : id === 'solar' ? 'Solar' : toolName(id), (i + 1) % 10 + '', () => game.pickTool(id)));

    const on = (id, fn) => { $(id).onclick = (e) => { game.audio.play('click'); fn(e); if (e.detail) $(id).blur(); }; };
    on('goals-head', () => { const m = $('goals').classList.toggle('min'); $('goals-head').setAttribute('aria-expanded', !m); this.layout(); });
    on('hint', () => game.hint());
    const ask = (e) => {
      const li = e.target.closest('li');
      if (!li || li.classList.contains('done') || (game.lesson && game.lesson.n < 5)) return;
      game.audio.play('click'); game.hint(+li.dataset.item);
    };
    $('goal-list').onclick = ask;
    $('goal-list').onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); ask(e); } };
    on('boost', () => game.order({ t: 'boost' }));
    on('launch', () => game.order({ t: 'launch' }));
    on('power', () => game.openPanel('power'));
    on('flow', () => game.openPanel('power'));
    on('crew', () => game.openPanel('crew'));
    on('btn-research', () => game.openPanel('research'));
    on('btn-codex', () => game.openPanel('codex'));
    on('btn-speed', () => game.cycleSpeed());
    on('btn-menu', () => game.openPanel('menu'));
    on('cam-l', () => game.rotateCam(-1)); on('cam-r', () => game.rotateCam(1));
    on('zoom-in', () => game.zoomBy(1 / 1.3)); on('zoom-out', () => game.zoomBy(1.3));
    on('cam-home', () => game.home());
    this.slow = 0;
    $('buildbar').addEventListener('scroll', () => this.fadeBar(), { passive: true });
  }
  fadeBar() { const b = $('buildbar'); b.classList.toggle('more', b.scrollLeft + b.clientWidth < b.scrollWidth - 8); }

  reset() {
    const sim = this.g.sim;
    this.counters.forEach((c, i) => { c.v = c.target = sim.stock[i]; });
    this.goalKey = ''; this.insKey = ''; this.stockKey = ''; this.guideKey = null; this.recKey = ''; this.confKey = '';
    this.knownPhase = sim.phase;
    for (const b of Object.values(this.toolEls)) b.classList.remove('fresh', 'pulse');
    this.toolEls.undo.hidden = this.g.mode !== 'solo';
    this.toolEls.ping.hidden = this.g.mode !== 'coop';
    $('btn-speed').hidden = this.g.mode !== 'solo';
    $('crew').hidden = this.g.mode !== 'coop';
    $('toasts').replaceChildren();
    $('banner').hidden = true;
    this.slow = 0;
    this.refresh(0);
  }

  layout() {
    const r = $('goals').getBoundingClientRect(), hud = $('hud');
    hud.style.setProperty('--guide-top', `${r.bottom + 10}px`);
    const portrait = innerWidth <= 760 && innerHeight > 520;
    hud.style.setProperty('--hud-top', `${Math.max(r.bottom, portrait ? $('corner').getBoundingClientRect().bottom : 0) + 6}px`);
    hud.style.setProperty('--dock-h', `${$('dock').offsetHeight}px`);
    this.fadeBar();
  }

  // ------------------------------------------------------------ per frame
  refresh(dt) {
    const g = this.g, sim = g.sim;
    if (!sim) return;
    // stock
    const shown = [I.plate, I.gear, I.circuit, I.steel].filter((i) => i === I.plate || sim.stock[i] > 0 || sim.phase >= (i === I.steel ? 2 : 1));
    const key = shown.join();
    if (key !== this.stockKey) {
      this.stockKey = key;
      $('stock').innerHTML = shown.map((i) => `<div class="res" data-item="${ITEMS[i].id}" title="${ITEMS[i].name}">${itemIcon(i)}<span>0</span></div>`).join('');
    }
    shown.forEach((i, k) => setText($('stock').children[k].lastChild, short(this.counters[i].step(sim.stock[i], dt, F.on.countUp ? F.countUpSec : 0))));

    // goals
    const gk = `${sim.phase}:${sim.ready}`;
    if (gk !== this.goalKey) {
      this.goalKey = gk;
      const def = phaseDef(sim.phase);
      setText($('phase-no'), sim.phase < PHASES.length ? `${sim.phase + 1}/${PHASES.length}` : '★');
      setText($('phase-name'), sim.ready ? 'Ready for launch' : def.name);
      setText($('brief'), sim.ready ? 'The rocket is fuelled and the car is polished. Send it.' : def.brief);
      $('phase-track').innerHTML = PHASES.map((_, i) => `<i class="${i < sim.phase || sim.ready ? 'done' : i === sim.phase ? 'now' : ''}"></i>`).join('');
      $('goal-list').innerHTML = sim.goals.map(([i, n]) => `<li data-item="${i}" role="button" tabindex="0" title="Show me how to make ${ITEMS[i].name.toLowerCase()}">${itemIcon(i)}<span>${ITEMS[i].name}<span class="rate"></span></span><span class="num"><b>0</b><small>/${n}</small></span><div class="track"><i></i></div></li>`).join('');
      $('hint').hidden = sim.ready;
      if (sim.phase > this.knownPhase) for (const id of BUILD_ORDER) if (toolPhase(id) === sim.phase) { this.toolEls[id].classList.add('fresh'); this.reveal = id; }
      this.knownPhase = sim.phase;
      this.slow = 0;
      requestAnimationFrame(() => this.layout());
    }
    sim.goals.forEach(([, n], k) => {
      const li = $('goal-list').children[k], v = sim.goal[k];
      if (li._v === v) return;
      const was = li._v; li._v = v;
      li.querySelector('b').textContent = v;
      li.querySelector('.track i').style.width = `${(100 * v) / n}%`;
      li.classList.toggle('done', v >= n);
      if (was !== undefined && v >= n && was < n) g.audio.play('goal');
    });
    $('launch').hidden = !sim.ready || sim.launching();

    // inspector progress every frame
    const m = g.sel?.m;
    if (m && this.progEl) {
      const need = m.type === MI.drill ? (sim.has(1) ? T.turboDrillTicks : T.drillTicks) : RECIPES[m.active]?.ticks;
      this.progEl.style.width = `${need ? Math.min(100, m.prog / need) : 0}%`;
    }

    this.slow -= dt;
    if (this.slow > 0) return;
    this.slow = 0.2;
    this.refreshSlow();
  }

  refreshSlow() {
    const g = this.g, sim = g.sim;
    // power
    const load = sim.supply ? sim.demand / sim.supply : 2;
    const pw = $('power');
    pw.className = `meter${load > 1 ? ' bad' : load > 0.85 ? ' warn' : ''}`;
    setHTML(pw, `${icon('bolt')}<span>${load > 1 ? '⚠ ' : ''}${sim.demand}<small>/${sim.supply} kW</small></span><span class="gauge"><i style="width:${Math.min(100, load * 100)}%"></i></span>`);
    pw.setAttribute('aria-label', `Power ${sim.demand} of ${sim.supply} kilowatts${load > 1 ? ', overloaded' : ''}`);
    setHTML($('flow'), `${icon('flow')}<span>${sim.perMinute()}<small>/min</small></span>`);
    $('flow').setAttribute('aria-label', `${sim.perMinute()} items delivered per minute`);
    if (g.mode === 'coop') {
      const live = g.net.online;
      $('crew').className = `meter${live ? '' : ' off'}`;
      setHTML($('crew'), `${icon('crew')}<span>${live ? `${g.net.peers.size + 1} live` : g.netLabel}</span>`);
    }
    // toolbar
    for (const id of BUILD_ORDER) {
      const b = this.toolEls[id], locked = sim.phase < toolPhase(id);
      b.classList.toggle('locked', locked);
      const def = MACHINES[MI[id]];
      b.classList.toggle('poor', !!def && !sim.affords(def.cost));
      b.classList.toggle('pulse', g.pulse === id && g.tool !== id);
    }
    // On narrow screens bring the suggested or newest tool into view.
    const bar = $('buildbar'), want = g.pulse && this.toolEls[g.pulse] ? g.pulse : this.reveal;
    if (want && want !== this.revealed && bar.scrollWidth > bar.clientWidth) {
      const b = this.toolEls[want], r = b.getBoundingClientRect(), o = bar.getBoundingClientRect();
      if (r.width && (r.left < o.left || r.right > o.right)) bar.scrollTo({ left: bar.scrollLeft + r.left - o.left - o.width / 2 + r.width / 2, behavior: 'smooth' });
    }
    this.revealed = want; this.reveal = '';
    for (const [id, b] of Object.entries(this.toolEls)) if (id !== 'undo') b.setAttribute('aria-pressed', String(g.tool === id));
    this.toolEls.undo.disabled = !g.history.stack.length;
    this.toolEls.undo.style.opacity = g.history.stack.length ? 1 : 0.45;
    // boost
    const bo = $('boost'), active = sim.boosting(), cool = !active && sim.tick < sim.boostReady;
    bo.hidden = sim.machines.length < 2;
    bo.className = `tool boost${active ? ' active' : cool ? ' cool' : ''}`;
    const left = active ? sim.boostUntil - sim.tick : sim.boostReady - sim.tick;
    bo.firstChild.style.height = active ? `${(100 * left) / T.overdriveTicks}%` : cool ? `${100 - (100 * left) / T.overdriveCooldownTicks}%` : '0';
    setText(bo.lastChild, active || cool ? `${Math.ceil(left / 10)}s` : 'Overdrive');
    $('btn-research').classList.toggle('dot', UPGRADES.some((u, k) => !sim.has(k) && sim.phase >= u.phase && sim.affords(u.cost)));
    setText($('speed-label'), `${g.speed}×`);
    $('btn-speed').classList.toggle('on', g.speed > 1);
    // per-goal inflow estimate
    sim.goals.forEach(([i], k) => {
      const r = g.rates[i] || 0;
      setText($('goal-list').children[k].querySelector('.rate'), r >= 1 && sim.goal[k] < sim.goals[k][1] ? `${Math.round(r)}/min` : '');
    });
    this.drawTool();
    this.drawInspector();
    this.layout();
    const d = $('hud').dataset;
    Object.assign(d, { phase: sim.phase, machines: sim.machines.length, belts: sim.tileCount, plates: sim.stock[I.plate], tool: g.tool, mode: g.mode,
      crew: g.mode === 'coop' ? (g.net.online ? g.net.peers.size + 1 : 0) : 0, ready: sim.ready ? 1 : 0, goal: sim.goal.reduce((a, b) => a + b, 0),
      power: sim.power, launches: sim.launches, lesson: g.lesson?.id || '', pending: g.mode === 'coop' ? g.net.pending : 0, sel: g.sel ? 1 : 0, speed: g.speed });
  }
  poke() { this.slow = 0; }

  // ------------------------------------------------------------ tool strip
  drawTool() {
    const g = this.g, sim = g.sim, type = MI[g.tool];
    const opts = type !== undefined ? choices(sim, type) : [];
    const rk = opts.length > 1 ? `${g.tool}:${g.recipe}:${opts}` : '';
    if (rk !== this.recKey) {
      this.recKey = rk;
      const box = $('recipes');
      box.hidden = !rk;
      box.replaceChildren(...(rk ? opts.map((r) => this.chip(r, r === g.recipe, () => g.setRecipe(r))) : []));
    }
    let info = '';
    if (g.tool !== 'select') {
      const touch = g.touch;
      let how = '';
      if (type !== undefined) how = `<b>${toolName(g.tool)}</b> ${costHTML(sim, MACHINES[type].cost)} ${MACHINES[type].kw ? `· ${icon('bolt')}${MACHINES[type].kw} kW` : ''} · ${touch ? (g.ghost ? 'Tap ✓ or the ghost to build' : type === MI.drill ? 'Tap a deposit' : 'Tap the ground to aim') : '<kbd>Click</kbd> build <kbd>R</kbd> rotate <kbd>Right-click</kbd> done'}`;
      else if (g.tool === 'belt') how = g.beltFrom ? `<b>Belt</b> · ${touch ? 'Tap' : 'Click'} where it should end` : `<b>Belt</b> · Drag from a machine to where its goods should go`;
      else if (g.tool === 'split') how = `<b>Splitter</b> · ${touch ? 'Tap' : 'Click'} a belt to split it`;
      else if (g.tool === 'remove') how = `<b>Remove</b> · ${touch ? 'Tap' : 'Click'} or drag over things. Full refund.`;
      else if (g.tool === 'ping') how = `<b>Ping</b> · ${touch ? 'Tap' : 'Click'} a spot to show your crew`;
      if (g.toolError) how = `<span class="err">✕ ${esc(g.toolError)}</span>`;
      info = how;
    }
    $('toolinfo').hidden = !info;
    setHTML($('toolinfo'), info);

    const ck = g.tool === 'select' ? '' : `${g.tool}:${g.touch}:${!!g.ghost}:${g.ghost?.ok}`;
    if (ck !== this.confKey) {
      this.confKey = ck;
      const box = $('confirm');
      box.hidden = !ck || !g.touch;
      if (box.hidden) { box.replaceChildren(); return; }
      const b = (id, cls, inner, label, fn) => { const e = html(`<button class="btn ${cls}" id="${id}" aria-label="${label}">${inner}</button>`); e.onclick = fn; return e; };
      const list = [];
      if (type !== undefined || g.tool === 'split') list.push(b('c-rot', '', icon('rotate'), 'Rotate', () => g.rotate()));
      if (type !== undefined) list.push(b('c-ok', 'primary', `${icon('check')}Build`, 'Build', () => g.confirm()));
      list.push(b('c-cancel', '', `${icon('close')}Done`, 'Done', () => g.setTool('select')));
      if (type !== undefined && !g.ghost?.ok) list[1].setAttribute('aria-disabled', 'true');
      box.replaceChildren(...list);
    }
  }
  chip(r, on, fn) {
    const R = RECIPES[r];
    const c = html(r < 0 ? `<button class="chip" aria-pressed="${on}" data-recipe="auto">${icon('smelter')}Auto</button>`
      : `<button class="chip" aria-pressed="${on}" data-recipe="${R.id}" title="${ITEMS[R.out].name}">${itemIcon(R.out)}${ITEMS[R.out].name}<span class="ins">← ${R.inp.map(([i, n]) => `${n > 1 ? n : ''}${itemIcon(i)}`).join('')}</span></button>`);
    c.onclick = () => { this.g.audio.play('select'); fn(); };
    return c;
  }
  tip(id, el) {
    const sim = this.g.sim, t = $('tip');
    const extra = { select: ['Select', 'Inspect buildings. Drag from a machine to pull out a belt.'], remove: ['Remove', 'Demolish for a full refund.'], undo: ['Undo', 'Take back the last build.'], ping: ['Ping', 'Mark a spot for your crew. Alt-click works too.'] }[id];
    const def = MACHINES[MI[id]];
    t.innerHTML = extra ? `<b>${extra[0]}</b><p>${extra[1]}</p>` : `<b>${toolName(id)}</b><p>${toolDesc(id)}</p>${def ? `${costHTML(sim, def.cost)} <span class="cost"><span>${icon('bolt')}${def.kw ? def.kw + ' kW' : id === 'solar' ? '+' + T.solarKw + ' kW' : id === 'generator' ? '+' + T.generatorKw + ' kW' : ''}</span></span>` : '<b>Free</b>'}`;
    t.hidden = false;
    const r = el.getBoundingClientRect();
    t.style.left = `${Math.max(8, Math.min(innerWidth - t.offsetWidth - 8, r.left + r.width / 2 - t.offsetWidth / 2))}px`;
    t.style.top = `${$('dock').getBoundingClientRect().top - t.offsetHeight - 8}px`;
  }

  // ------------------------------------------------------------ inspector
  drawInspector() {
    const g = this.g, sim = g.sim, box = $('inspect'), s = g.sel;
    document.body.classList.toggle('inspecting', !!s);
    if (!s) { if (!box.hidden) { box.hidden = true; this.insKey = ''; this.progEl = null; } return; }
    let key, dyn = '';
    if (s.m) {
      const m = s.m, def = MACHINES[m.type];
      key = `m${m.c}:${m.type}:${m.recipe}:${m.active}:${sim.phase}`;
      const st = sim.shown(m, F.workingGraceTicks);
      let [cls, label] = STATUS[st] || STATUS[0];
      let note = '';
      if (def.id === 'generator') { if (st === ST.starved) { label = 'Out of fuel'; note = 'Run a belt of coal into any side.'; } }
      else if (def.id === 'depot') { if (st !== ST.work) note = 'Point a belt into any side. Goods fly to the Launch Hub.'; }
      else if (st === ST.starved) {
        if (m.active < 0) note = def.id === 'refinery' ? 'Feed it crude oil from a drill on an oil seep.' : 'Feed it iron, copper' + (sim.phase >= 3 ? ' or quartz' : '') + ' ore. Belts can enter from any side.';
        else note = 'Needs ' + RECIPES[m.active].inp.filter(([, n], k) => m.inv[k] < n).map(([i]) => ITEMS[i].name.toLowerCase()).join(' and ') + '.';
      } else if (st === ST.blocked) {
        if (!m.outs.length) { label = 'Not connected'; note = 'Drag from this machine (or press Connect) to run a belt from the yellow arrow.'; }
        else note = 'Downstream is backed up. That is normal when supply beats demand.';
      }
      if (st === ST.work && sim.power < 100 && def.kw) { cls = 'starved'; label = `Low power · ${sim.power}%`; }
      const jam = sim.jamAt(m);
      if (jam >= 0) { cls = 'nopower'; label = 'Input jammed'; note = `${ITEMS[jam].name} is arriving on a belt, but this machine can't use it. Reroute that belt, then clear it.`; }
      dyn = `<span class="status ${cls}">${label}</span>${note ? `<p>${note}</p>` : ''}`;
      const kv = (a, b) => `<div class="kv"><span>${a}</span><span>${b}</span></div>`;
      if (def.id === 'drill') dyn += kv('Extracting', `${itemIcon(m.outItem)} ${ITEMS[m.outItem].name}`) + kv('Output', `${Math.round(ratePerMin(sim, m))}/min`);
      if (m.active >= 0) dyn += kv('In buffer', RECIPES[m.active].inp.map(([i], k) => `${itemIcon(i)}${m.inv[k]}`).join(' '));
      if (def.id === 'generator') dyn += kv('Fuel', `${itemIcon(m.fuelKind)}${m.fuel}`) + kv('Supplies', `${m.fuelKind === I.fuel ? T.generatorFuelKw : T.generatorKw} kW`);
      if (def.id === 'solar') dyn += kv('Supplies', `${T.solarKw} kW`);
      if (def.kw) dyn += kv('Power use', `${def.kw} kW`);
      if (hasOutput(m.type)) dyn += kv('Produced', m.made);
      if (key !== this.insKey) {
        this.insKey = key;
        const title = def.id === 'drill' && m.outItem === I.crude ? 'Oil pump' : def.name;
        box.innerHTML = `<button class="ibtn x" aria-label="Close">${icon('close')}</button><h3>${icon(def.id)}${title}</h3><div class="dyn"></div>
          ${m.active >= 0 ? recipeHTML(m.active, craftMult(sim, m.active)) : ''}${hasOutput(m.type) ? '<div class="prog"><i></i></div>' : ''}<div class="chips"></div><div class="actions"></div>`;
        const opts = choices(sim, m.type);
        if (opts.length > 1) box.querySelector('.chips').append(...opts.map((r) => this.chip(r, r === m.recipe, () => g.order({ t: 'recipe', c: m.c, r }))));
        else box.querySelector('.chips').remove();
        const acts = [];
        if (hasOutput(m.type)) acts.push(['i-connect', 'belt', 'Connect', () => g.connectFrom(m)], ['i-rot', 'rotate', 'Rotate', () => g.order({ t: 'rot', c: m.c })]);
        acts.push(['i-del', 'trash', 'Remove', () => { g.order({ t: 'del', cells: [m.c] }); }]);
        this.fillActions(box, acts);
      }
    } else if (s.hub) {
      key = 'hub';
      dyn = `<p>Every belt that touches the Launch Hub unloads here. Each delivery counts toward the project. Building materials also go into storage; rocket parts are installed straight away.</p>
        <div class="kv"><span>Base power</span><span>${T.hubPowerKw} kW</span></div><div class="kv"><span>Time on site</span><span>${fmtTime(sim.tick / 10)}</span></div>
        <div class="kv"><span>Launches</span><span>${sim.launches}</span></div><h4>Storage</h4><div class="recipe-line">${ingr(sim.stock.map((n, i) => [i, n]).filter(([, n]) => n > 0)) || 'Empty'}</div>`;
      if (key !== this.insKey) { this.insKey = key; box.innerHTML = `<button class="ibtn x" aria-label="Close">${icon('close')}</button><h3>${icon('rocket')}Launch Hub</h3><div class="dyn"></div><div class="actions"></div>`; this.fillActions(box, [['i-prod', 'flow', 'Production', () => g.openPanel('power')]]); }
    } else if (s.node) {
      const n = s.node, lock = sim.phase < ORE_PHASE[n.ore];
      key = `n${n.x},${n.z}:${lock}`;
      dyn = lock ? `<p>${icon('lock')} Unlocks in phase ${ORE_PHASE[n.ore] + 1}: ${PHASES[ORE_PHASE[n.ore]].name}.</p>` : `<p>An endless deposit. Put a drill here to extract ${600 / T.drillTicks} per minute.</p>`;
      if (key !== this.insKey) { this.insKey = key; box.innerHTML = `<button class="ibtn x" aria-label="Close">${icon('close')}</button><h3>${itemIcon(n.ore)}${ITEMS[n.ore].name}</h3><div class="dyn"></div><div class="actions"></div>`; this.fillActions(box, lock ? [] : [['i-drill', 'drill', 'Build drill', () => g.quickDrill(n)]]); }
    } else {
      const t = sim.tiles[s.c];
      if (!t) { g.select(null); return; }
      key = `t${s.c}:${t.kind}`;
      const items = t.lanes.flatMap((l) => l.items.map((i) => i.id));
      dyn = `<p>${t.kind === SPLIT ? 'Shares incoming items evenly between its exits. Drag out of a side to add an exit.' : t.kind === BRIDGE ? 'Two belts cross here without mixing.' : `Carries up to ${Math.round((sim.beltSpeed() / T.itemSpacingUnits) * 600)} items per minute.`}</p>
        <div class="kv"><span>Carrying</span><span>${items.length ? items.map((i) => itemIcon(i)).join('') : 'Nothing'}</span></div>`;
      if (key !== this.insKey) {
        this.insKey = key;
        box.innerHTML = `<button class="ibtn x" aria-label="Close">${icon('close')}</button><h3>${icon(t.kind === SPLIT ? 'split' : 'belt')}${t.kind === SPLIT ? 'Splitter' : t.kind === BRIDGE ? 'Bridge' : 'Belt'}</h3><div class="dyn"></div><div class="actions"></div>`;
        const acts = [['i-clear', 'undo', 'Clear items', () => { if (!g.order({ t: 'clear', c: s.c })) this.toast('Belt cleared'); }]];
        if (t.kind === BELT && sim.phase >= SPLITTER_PHASE) acts.push(['i-split', 'split', 'Add splitter', () => g.order({ t: 'split', c: s.c, d: t.dir })]);
        acts.push(['i-del', 'trash', 'Remove', () => g.order({ t: 'del', cells: [s.c] })]);
        this.fillActions(box, acts);
      }
    }
    setHTML(box.querySelector('.dyn'), dyn);
    box.hidden = false;
  }
  fillActions(box, acts) {
    this.progEl = box.querySelector('.prog i');
    box.querySelector('.x').onclick = () => this.g.select(null);
    const a = box.querySelector('.actions');
    for (const [id, ic, label, fn] of acts) {
      const b = html(`<button class="btn small" id="${id}">${icon(ic)}${label}</button>`);
      b.onclick = () => { this.g.audio.play('click'); fn(); this.poke(); };
      a.append(b);
    }
    if (!acts.length) a.remove();
  }

  // ------------------------------------------------------------ messages
  guide(key, title, body, actions = []) {
    if (key === this.guideKey) return;
    this.guideKey = key;
    $('guide').hidden = !key;
    if (!key) return;
    setText($('guide-title'), title);
    $('guide-body').innerHTML = body;
    $('guide-actions').replaceChildren(...actions.map(([id, label, fn, cls = '']) => {
      const b = html(`<button class="btn small ${cls}" id="${id}">${label}</button>`);
      b.onclick = () => { this.g.audio.play('click'); fn(); };
      return b;
    }));
    const el = $('guide'); el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  }
  toast(msg, kind = '', ic = '') {
    const box = $('toasts');
    const lastT = box.lastElementChild;
    if (lastT && lastT._m === msg && !lastT.classList.contains('out')) return;
    const t = html(`<div class="toast ${kind}">${ic}<span></span></div>`);
    t.lastChild.textContent = msg; t._m = msg;
    box.append(t);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, F.toastSec * 1000);
  }
  banner(kicker, title, sub) {
    const b = $('banner');
    setText($('banner-kicker'), kicker); setText($('banner-title'), title); setText($('banner-sub'), sub);
    b.hidden = true; void b.offsetWidth; b.style.setProperty('--dur', `${F.bannerSec}s`); b.hidden = false;
    clearTimeout(this.bt);
    this.bt = setTimeout(() => { b.hidden = true; }, F.bannerSec * 1000);
  }
  fly(item, x, y) {
    const li = $('goal-list').querySelector(`li[data-item="${item}"] .ic`);
    if (!li || !li.getClientRects().length) return;
    const r = li.getBoundingClientRect();
    const f = html(`<div class="fly">${itemIcon(item)}</div>`);
    document.body.append(f);
    const tx = r.left, ty = r.top, mx = (x + tx) / 2, my = Math.min(y, ty) - 80;
    const a = f.animate([{ transform: `translate(${x}px,${y}px) scale(.6)`, opacity: 0 }, { transform: `translate(${mx}px,${my}px) scale(1.2)`, opacity: 1, offset: 0.4 }, { transform: `translate(${tx}px,${ty}px) scale(.9)`, opacity: 1 }],
      { duration: F.flyToHudSec * 1000, easing: 'cubic-bezier(.4,0,.6,1)' });
    a.onfinish = () => { f.remove(); li.classList.remove('bump'); void li.getBoundingClientRect(); li.classList.add('bump'); };
  }

  // ------------------------------------------------------------ panels
  researchHTML() {
    const sim = this.g.sim;
    return '<p>Permanent upgrades for this site, paid from storage.</p>' + UPGRADES.map((u, k) => {
      const own = sim.has(k), lock = sim.phase < u.phase;
      return `<div class="up ${lock ? 'off' : ''}"><b>${u.name}</b><p>${u.desc}</p><div>${own ? '' : costHTML(sim, u.cost)}</div>${own ? '<span class="owned">✓ Installed</span>' : lock ? `<span class="owned" style="color:var(--dim)">Phase ${u.phase + 1}</span>` : `<button class="btn primary" data-up="${k}" ${sim.affords(u.cost) ? '' : 'aria-disabled="true"'}>Install</button>`}</div>`;
    }).join('');
  }
  powerHTML() {
    const sim = this.g.sim, load = sim.demand / Math.max(1, sim.supply);
    const rows = production(sim);
    const gens = sim.machines.filter((m) => m.type === MI.generator), dry = gens.filter((m) => m.status !== ST.work).length;
    return `<h3>Power grid</h3><div class="bigbar"><i style="width:${Math.min(100, load * 100)}%;background:${load > 1 ? 'var(--red)' : load > 0.85 ? 'var(--amber)' : 'var(--green)'}"></i></div>
      <p><b>${sim.demand} kW</b> used of <b>${sim.supply} kW</b> supplied. ${load > 1 ? `<span class="err">Overload: machines run at ${sim.power}%. Build more generators.</span>` : `${sim.supply - sim.demand} kW spare.`}</p>
      <p>The hub gives ${T.hubPowerKw} kW. Each fuelled generator adds ${T.generatorKw} kW; one coal drill can feed about ${Math.floor(T.generatorBurnTicks / T.drillTicks)}.${dry ? ` <span class="err">${dry} generator${dry > 1 ? 's are' : ' is'} out of fuel.</span>` : ''}</p>
      <h3>Production per minute</h3>${rows.length ? `<table class="prod"><tr><th>Item</th><th>Made</th><th>Used</th><th>Net</th><th>Stored</th></tr>${rows.map((r) => { const net = Math.round(r.make - r.use); return `<tr><td>${itemIcon(r.item)}${ITEMS[r.item].name}</td><td>${Math.round(r.make)}</td><td>${Math.round(r.use)}</td><td style="color:${net < 0 ? '#ff9d94' : 'var(--green)'}">${net > 0 ? '+' : ''}${net}</td><td>${sim.stock[r.item]}</td></tr>`; }).join('')}</table><p><small>Rated capacity at full power. A belt carries ${Math.round((sim.beltSpeed() / T.itemSpacingUnits) * 600)}/min.</small></p>` : '<p>Nothing built yet.</p>'}`;
  }
  codexHTML() {
    const sim = this.g.sim;
    return `<div class="codex">${MACHINES.filter((m) => recipesOf(m.id).length).map((m) => `<h3>${m.name}</h3>` + recipesOf(m.id).map((r) => recipeHTML(r).replace('class="recipe-line"', `class="recipe-line ${sim && !sim.recipeOpen(r) ? 'off' : ''}"`)).join('')).join('')}</div>`;
  }
}
