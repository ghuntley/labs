import { cars, gapFor, tune, owned, buy, price, nextOwned, newCard, record, reward, resultOf, showdownGap } from './garage.js';
import { launch, clamp } from './physics.js';
import { tuning } from './tuning.js';
import { controls } from './input.js';

const $ = id => document.getElementById(id);
const text = (id, value) => { if ($(id).textContent !== String(value)) $(id).textContent = value; };
const pad = i => String(i).padStart(2, '0');
const money = value => '$' + value.toLocaleString('en-US');
const fine = window.matchMedia?.('(pointer:fine)').matches;
let input, progress, sound, stopped = false;
import('./audio.js').then(({ audio }) => {
  sound = audio();
  if ($('sound').getAttribute('aria-pressed') === 'false') sound.set(false);
}).catch(() => { $('sound').disabled = true; });
let stage, index = 0, selected = 0, showdown = false, card, nextCard, result;
let screen = 'title', run, view, panel, receipt, noticeTimer;
let clock = performance.now() / 1000, reducedMotion = false, toggleMotion;

// Device preference only; never part of the garage checkpoint or a score.
function motionSettings(store) {
  const key = 'hydroplane:reduce-motion';
  const system = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  let requested = store?.get(key) === '1';
  function sync() {
    reducedMotion = requested || !!system?.matches;
    document.body.dataset.motion = reducedMotion ? 'reduced' : 'full';
    for (const id of ['motion', 'pauseMotion']) {
      $(id).disabled = !!system?.matches;
      $(id).setAttribute('aria-pressed', String(reducedMotion));
      text(id, `Reduce motion: ${system?.matches ? 'On (system)' : requested ? 'On' : 'Off'}`);
    }
  }
  sync();
  if (system?.addEventListener) system.addEventListener('change', sync);
  else system?.addListener?.(sync);
  return () => {
    requested = !requested;
    store?.set(key, requested ? '1' : '0');
    sync();
  };
}
function display(name) {
  screen = document.body.dataset.screen = name;
  for (const id of ['title', 'hud', 'paused', 'result']) $(id).hidden = id !== name;
  input.clear();
  document.activeElement?.blur?.();
  if (name !== 'hud') sound?.stop();
  clock = performance.now() / 1000;
}
function notice(message) {
  clearTimeout(noticeTimer);
  $('notice').hidden = !message;
  text('notice', message);
  noticeTimer = setTimeout(() => $('notice').hidden = true, 2900);
}
function show(dialog) {
  if (dialog.hasAttribute('open')) return;
  try { dialog.showModal(); }
  catch { dialog.setAttribute('open', ''); } // Safari before 15.4
}
function close(dialog) {
  try { dialog.close(); }
  catch { dialog.removeAttribute('open'); }
}
// Publishing (including generating a run ID) and saving are never prerequisites
// for the local start, result or retry. The SDK owns its asynchronous receipts.
function offline(error) { console.warn('Hydroplane progress unavailable', error); }
function optional(action) {
  try {
    const value = action();
    if (value?.catch) value.catch(offline);
    else return value;
  } catch (error) { offline(error); }
}
const begin = board => optional(() => panel?.begin(board));
function refresh() {
  const save = progress.data, id = showdown ? 0 : selected;
  const locked = !showdown && !owned(save, id);
  text('cash', save.cash.toLocaleString('en-US'));
  text('stage', `Stage ${pad(save.stage)} · ${gapFor(save.stage)} m gap`);
  text('vehicle', cars[id].name);
  text('counter', showdown ? 'All 11 cars' : `${pad(id + 1)} / 11`);
  $('locked').toggleAttribute('hidden', !locked);
  $('play').classList.toggle('buying', locked);
  $('play').querySelector('span').textContent = locked ? `Unlock ${money(cars[id].price)}` : 'Play';
  for (const key of ['prev', 'next']) $(key).disabled = showdown;
  $('career').setAttribute('aria-pressed', String(!showdown));
  $('showdown').setAttribute('aria-pressed', String(showdown));
  text('records', `Bests: ${save.distance} m · ${save.score} pts · ${save.crossings}/11 showdown`);
  if ($('shop').hasAttribute('open')) garage();
  if (screen === 'title' && id !== index) view.change(id);
  if (screen === 'title') index = id;
}
function garage() {
  const save = progress.data, car = tune(selected, save);
  text('balance', money(save.cash));
  text('shopCar', car.name);
  text('specs', `${car.motor}  ·  ${Math.round(car.top * 3.6)} km/h  ·  ${car.mass} kg  ·  ${Math.round(car.lift * 100)} lift`);
  const have = owned(save, selected);
  text('buy', have ? 'Select car' : `Unlock ${money(car.price)}`);
  $('buy').disabled = !have && save.cash < car.price;
  for (const [key, label] of Object.entries({ engine: 'Engine', nitro: 'Nitro', aero: 'Hydro-Aero' })) {
    const cost = price(save, key), level = save[key];
    $(key).innerHTML = `<span>${label}</span><i style="--level:${level * 20}%"></i>${level}/5<b>${level === 5 ? 'Max' : money(cost)}</b>`;
    $(key).disabled = save.cash < cost;
  }
}
function menu() {
  run = receipt = result = null;
  display('title');
  optional(() => progress.menu?.());
  if (!owned(progress.data, selected)) selected = 0;
  index = showdown ? 0 : selected;
  view.change(index);
  refresh();
}
function start(id, course) {
  notice('');
  index = id; stage = course;
  result = nextCard = null;
  if (!showdown) {
    selected = id;
    receipt = { score: begin('score-v1'), distance: begin('distance-v1') };
  }
  optional(() => progress.hold?.());
  run = launch(tune(id, showdown ? {} : progress.data), showdown ? showdownGap : gapFor(course));
  view.change(index);
  display('hud');
  sound?.resume();
  text('carName', cars[id].name);
  hud();
  if (document.hidden) pause();
}
function play() {
  if (!showdown && !owned(progress.data, selected)) {
    garage(); show($('shop')); return;
  }
  if (showdown) {
    card = newCard();
    receipt = { crossings: begin('crossings-v1') };
  }
  start(showdown ? 0 : selected, progress.data.stage);
}
function finish() {
  if (result || screen !== 'hud') return;
  result = resultOf(run);
  const { landed, metres, speed, wreck, score, cash, skips, air } = result;
  if (showdown) {
    nextCard = record(card, index, result);
    if (nextCard.complete) {
      const save = progress.data;
      optional(() => progress.checkpoint({ ...save, crossings: Math.max(save.crossings, nextCard.wins) }));
      optional(() => receipt?.crossings?.(nextCard.wins));
      receipt = null;
    }
  } else {
    optional(() => progress.checkpoint(reward(progress.data, result, stage)));
    optional(() => receipt?.distance?.(metres));
    optional(() => receipt?.score?.(score));
    receipt = null;
  }
  const complete = nextCard?.complete;
  display('result');
  text('verdict', landed ? '✓' : '✗');
  $('verdict').classList.toggle('fail', !landed);
  text('headline', complete ? 'Showdown complete' : landed ? 'Ferry landed!' : 'Sunk!');
  text('summary', `${cars[index].name} · ${run.reason} · ${skips} skips · ${air.toFixed(1)} s air`);
  text('metres', `${metres} m`); text('peak', speed); text('wreck', wreck); text('points', score);
  $('card').hidden = !showdown;
  if (showdown) {
    $('card').replaceChildren(...cars.map((car, i) => {
      const mark = document.createElement('i'), win = nextCard.marks[i];
      mark.textContent = win == null ? '·' : win ? '✓' : '✗';
      mark.title = car.name;
      mark.classList.toggle('fail', win === false);
      return mark;
    }));
  }
  text('earnings', showdown ? `${nextCard.wins} / 11 crossings · Longest ${nextCard.longest} m` :
    `+${money(cash)} · Balance ${money(progress.data.cash)}`);
  text('advance', showdown ? complete ? 'New showdown' : `Next car · ${cars[index + 1].name}` :
    landed ? `Next stage · ${gapFor(progress.data.stage)} m` : 'Retry');
  $('retry').hidden = showdown ? complete : !landed;
  $('swap').hidden = showdown;
  $('result').querySelector('.sheet').scrollTop = 0;
}
function next() {
  if (showdown) {
    if (!nextCard) {
      if (index === cars.length - 1) return play();
      nextCard = record(card, index, { landed: false, metres: Math.floor(run.distance) });
    }
    if (nextCard.complete) return play();
    card = nextCard;
    start(index + 1, stage);
  } else start(nextOwned(progress.data, index), progress.data.stage);
}
function pause() { if (screen === 'hud') display('paused'); }
function press(id) {
  // An earlier queued tap may already have opened a modal or disabled a car picker.
  const dialog = document.querySelector('dialog[open]');
  if (dialog && !dialog.contains($(id))) return;
  if (id === 'motion' || id === 'pauseMotion') return toggleMotion();
  if (id === 'home' || id === 'quit') return menu();
  if (screen === 'title') {
    switch (id) {
      case 'career': case 'showdown': showdown = id === 'showdown'; break;
      case 'prev': case 'next': case 'previousCar': case 'nextCar':
        if (showdown) return;
        selected = (selected + (id.startsWith('prev') ? -1 : 1) + cars.length) % cars.length;
        break;
      case 'garage': showdown = false; garage(); show($('shop')); break;
      case 'closeShop': close($('shop')); break;
      case 'help': show($('guide')); break;
      case 'closeGuide': close($('guide')); break;
      case 'ranking':
        if ($('labs-open')) $('labs-open').click(); else notice('Offline · local progress only');
        break;
      case 'engine': case 'nitro': case 'aero': case 'buy': {
        optional(() => progress.checkpoint(buy(progress.data, id === 'buy' ? selected : id)));
        if (id === 'buy' && owned(progress.data, selected)) close($('shop'));
        break;
      }
      case 'sound': {
        const on = $('sound').getAttribute('aria-pressed') !== 'true';
        $('sound').setAttribute('aria-pressed', String(on));
        $('sound').querySelector('use').setAttribute('href', on ? '#audio' : '#muted');
        sound?.set(on);
        break;
      }
      case 'play': return play();
    }
    refresh();
  } else if (id === 'pause') pause();
  else if (id === 'resume') { sound?.resume(); display('hud'); }
  else if (id === 'restart' || id === 'retry') {
    if (nextCard?.complete) play(); else start(index, stage);
  } else if (id === 'swap' || (id === 'advance' && showdown)) next();
  else if (id === 'advance') start(index, result.landed ? progress.data.stage : stage);
}
function hud() {
  const s = run, end = ['sink', 'wreck'].includes(s.phase), success = s.phase === 'wreck';
  text('speed', Math.round(Math.abs(s.speed) * 3.6));
  text('remaining', Math.ceil(s.gap - s.distance));
  text('distance', `${Math.floor(s.distance)} m skimmed`);
  $('route').firstElementChild.style.transform = `scaleX(${s.distance / s.gap})`;
  $('fuel').firstElementChild.style.transform = `scaleX(${s.boost / s.car.boostTime})`;
  $('boost').classList.toggle('empty', !s.boost);
  text('angle', `${Math.round(s.pitch)}°`);
  $('trim').querySelector('i').style.left = `${clamp((s.pitch + 14) * 2.5, 0, 96)}%`;
  $('trim').hidden = end || s.phase === 'pier';
  $('drive').hidden = $('banner').hidden = end;
  $('stamp').hidden = !end;
  $('stamp').classList.toggle('fail', !success);
  if (end) text('stamp', success ? '✓' : '✗');
  let prompt = showdown ? `Showdown · ${pad(index + 1)} / 11` : `Stage ${pad(stage)}`;
  if (!input.state.gas) prompt = fine ? 'Hold W or ↑ for gas' : 'Hold gas';
  else if (s.boosting) prompt = 'Nitro!';
  else if (s.boost && s.d >= -tuning.nitroCueM)
    prompt = fine ? 'Shift to boost!' : tuning.gasSlide.enabled ? 'Slide to Nitro!' : 'Hit Nitro!';
  text('hint', s.phase === 'pier' ? prompt : s.phase === 'skim' ?
    (s.pitch < 0 ? 'Nose up!' : s.pitch > 14 ? 'Nose down!' : s.boosting ? 'Nitro!' : `${s.skips} skips`) : 'Brace for impact!');
}
function frame(now) {
  if (document.hidden || (screen !== 'hud' && screen !== 'title')) return;
  const nowSec = now / 1000;
  if (screen === 'title' && nowSec - clock < tuning.titleIntervalSec) return;
  const dt = clamp(nowSec - clock, 0, tuning.maxCatchUpSec);
  clock = nowSec;
  if (screen === 'hud') {
    const hits = run.hits, before = run.phase;
    input.advance(run, nowSec, dt);
    if (before !== run.phase && (run.phase === 'sink' || run.phase === 'wreck')) input.clear();
    sound?.update(run, input.state.gas, hits !== run.hits, before !== 'sink' && run.phase === 'sink');
    hud();
  }
  view.draw(run, dt, reducedMotion);
  if (run?.finished) finish();
}
function mount(format, fail) {
  return progress.mount({
    hosts: [$('host')],
    boards: { 'distance-v1': 'Ferry · Skim distance', 'score-v1': 'Ferry · Run score', 'crossings-v1': 'Showdown · Crossings' },
    describe: format.describe,
    formatScore: (n, board) => board === 'crossings-v1' ? `${n} / 11` : `${n.toLocaleString()} ${board === 'distance-v1' ? 'm' : 'pts'}`,
    ready(_, drawer) {
      panel = drawer;
      const launcher = $('labs-open'), open = launcher.onclick;
      launcher.title = 'Leaderboard and progress';
      launcher.onclick = () => {
        if (stopped) return;
        try { open(); } catch { notice('Leaderboard unavailable'); }
      };
      $('ranking').tabIndex = -1;
      $('ranking').setAttribute('aria-hidden', 'true');
    },
    apply() {
      if (stopped || screen !== 'title') return;
      if (!owned(progress.data, selected)) selected = 0;
      try { refresh(); } catch (error) { fail(error); }
    },
  });
}

export function init(createView, unavailable, storage) {
  const canvas = $('scene');
  function fail(error) {
    if (stopped) return;
    stopped = true;
    clearTimeout(noticeTimer);
    for (const dialog of document.querySelectorAll('dialog[open]')) close(dialog);
    // Don't call menu(): rebuilding the car may be exactly what failed.
    display('title');
    unavailable(error);
  }
  function dispatch(id) {
    if (stopped) return;
    try { press(id); } catch (error) { fail(error); }
  }
  function animate(now) {
    if (stopped) return;
    try { frame(now); } catch (error) { return fail(error); }
    requestAnimationFrame(animate);
  }
  // Three compiles shaders lazily. Don't release PLAY until a real frame works.
  toggleMotion = motionSettings(storage?.storage);
  view = createView(canvas);
  view.change(index);
  view.draw(null, 0, reducedMotion);
  // Commit to one garage for this visit. A late module must not overwrite play.
  progress = optional(() => storage?.createProgress('hydroplane')) ?? {
    data: { stage: 1, cash: 0, owned: 5, engine: 0, nitro: 0, aero: 0, distance: 0, score: 0, crossings: 0 },
    checkpoint(data) { this.data = data; },
  };
  refresh();
  input = controls(dispatch, () => sound?.resume());
  canvas.addEventListener('webglcontextlost', () => fail(new Error('WebGL context lost')));
  canvas.dataset.engine = 'three';
  const reset = () => { clock = performance.now() / 1000; };
  addEventListener('pagehide', pause);
  addEventListener('pageshow', reset);
  document.addEventListener('visibilitychange', () => document.hidden ? pause() : reset());
  requestAnimationFrame(animate);
  if (progress.mount && $('guide').showModal) optional(() => mount(storage.formats.hydroplane, fail));
  return dispatch;
}
