import { createProgress, formats, lifecycle } from '../../progress.js';
import { cars, gapFor, tune, owned, buy, price, nextOwned, newCard, record, reward, resultOf, showdownGap } from './garage.js';
import { launch, step, tick, clamp } from './physics.js';
import { controls } from './input.js';
import { audio } from './audio.js';

const $ = id => document.getElementById(id);
const text = (id, value) => { if ($(id).textContent !== String(value)) $(id).textContent = value; };
const pad = i => String(i).padStart(2, '0');
const money = value => '$' + value.toLocaleString('en-US');
const progress = createProgress('hydroplane'), sound = audio();
const input = controls(press, sound.resume);
const fine = matchMedia('(pointer:fine)').matches;
let stage, index = 0, selected = 0, showdown = false, card, nextCard, result;
let screen = 'title', run, view, panel, receipt, noticeTimer, loading;
let clock = performance.now(), debt = 0;
function display(name) {
  screen = document.body.dataset.screen = name;
  for (const id of ['title', 'hud', 'paused', 'result']) $(id).hidden = id !== name;
  input.clear();
  document.activeElement?.blur();
  if (name !== 'hud') sound.stop();
  clock = performance.now();
}
function notice(message) {
  clearTimeout(noticeTimer);
  $('notice').hidden = !message;
  text('notice', message);
  noticeTimer = setTimeout(() => $('notice').hidden = true, 2900);
}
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
  if ($('shop').open) garage();
  if (screen === 'title' && view && id !== index) view.change(id);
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
  progress.menu();
  if (!owned(progress.data, selected)) selected = 0;
  index = showdown ? 0 : selected;
  view?.change(index);
  refresh();
}
function start(id, course) {
  notice('');
  index = id; stage = course;
  result = nextCard = null;
  if (!showdown) {
    selected = id;
    receipt = { score: panel?.begin('score-v1'), distance: panel?.begin('distance-v1') };
  }
  progress.hold();
  run = launch(tune(id, showdown ? {} : progress.data), showdown ? showdownGap : gapFor(course));
  view?.change(index);
  sound.resume();
  display('hud');
  debt = 0;
  text('carName', cars[id].name);
  $('stamp').hidden = false;
  hud();
}
function play() {
  if (!showdown && !owned(progress.data, selected)) {
    garage(); $('shop').showModal(); return;
  }
  if (showdown) {
    card = newCard();
    receipt = { crossings: panel?.begin('crossings-v1') };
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
      progress.checkpoint({ ...save, crossings: Math.max(save.crossings, nextCard.wins) });
      receipt?.crossings?.(nextCard.wins);
      receipt = null;
    }
  } else {
    progress.checkpoint(reward(progress.data, result, stage));
    receipt?.distance?.(metres); receipt?.score?.(score);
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
  if (id === 'home' || id === 'quit') return menu();
  if (screen === 'title') {
    switch (id) {
      case 'career': case 'showdown': showdown = id === 'showdown'; break;
      case 'prev': case 'next': case 'previousCar': case 'nextCar':
        if (showdown) return;
        selected = (selected + (id.startsWith('prev') ? -1 : 1) + cars.length) % cars.length;
        break;
      case 'garage': showdown = false; garage(); $('shop').showModal(); break;
      case 'closeShop': $('shop').close(); break;
      case 'help': $('guide').showModal(); break;
      case 'closeGuide': $('guide').close(); break;
      case 'ranking':
        if ($('labs-open')) $('labs-open').click(); else notice('Offline · local progress only');
        break;
      case 'engine': case 'nitro': case 'aero': case 'buy': {
        progress.checkpoint(buy(progress.data, id === 'buy' ? selected : id));
        if (id === 'buy' && owned(progress.data, selected)) $('shop').close();
        break;
      }
      case 'sound': {
        const on = $('sound').getAttribute('aria-pressed') !== 'true';
        $('sound').setAttribute('aria-pressed', String(on));
        $('sound').querySelector('use').setAttribute('href', on ? '#audio' : '#muted');
        sound.set(on);
        break;
      }
      case 'play': if (!view && !loading) loadView(); return play();
    }
    refresh();
  } else if (id === 'pause') pause();
  else if (id === 'resume') { sound.resume(); display('hud'); }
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
  const prompt = !input.state.gas ? fine ? 'Hold W or ↑ for gas' : 'Hold gas' :
    s.d < -45 ? (showdown ? `Showdown · ${pad(index + 1)} / 11` : `Stage ${pad(stage)}`) : fine ? 'Shift to boost!' : 'Hit nitro!';
  text('hint', s.phase === 'pier' ? prompt : s.phase === 'skim' ?
    (s.pitch < 0 ? 'Nose up!' : s.pitch > 14 ? 'Nose down!' : s.boosting ? 'Nitro!' : `${s.skips} skips`) : 'Brace for impact!');
}
function frame(now) {
  requestAnimationFrame(frame);
  if (!view || document.hidden || (screen !== 'hud' && screen !== 'title')) return;
  if (screen === 'title' && now - clock < 32) return;
  const dt = clamp((now - clock) / 1000, 0, .18);
  clock = now;
  if (screen === 'hud') {
    const hits = run.hits, before = run.phase;
    debt += dt;
    while (debt >= step) { tick(run, input.state); debt -= step; }
    sound.update(run, input.state.gas, hits !== run.hits, before !== 'sink' && run.phase === 'sink');
    hud();
  }
  view.draw(run, dt);
  if (run?.finished) finish();
}
async function loadView() {
  loading = true;
  try {
    const { createView } = await import('./view.js');
    view = createView($('scene'));
    view.change(index);
    $('scene').dataset.engine = 'three';
    clock = performance.now();
  } catch (error) {
    console.warn('Hydroplane renderer unavailable', error);
    menu(); notice('WebGL 2 is required. Tap Play to try again.');
  } finally { loading = false; }
}
refresh();
loadView();
$('game').bind(press);
lifecycle(pause, () => { clock = performance.now(); });
requestAnimationFrame(frame);
progress.mount({
  hosts: [$('host')],
  boards: { 'distance-v1': 'Ferry · Skim distance', 'score-v1': 'Ferry · Run score', 'crossings-v1': 'Showdown · Crossings' },
  describe: formats.hydroplane.describe,
  formatScore: (n, board) => board === 'crossings-v1' ? `${n} / 11` : `${n.toLocaleString()} ${board === 'distance-v1' ? 'm' : 'pts'}`,
  ready(_, drawer) {
    panel = drawer;
    $('ranking').tabIndex = -1;
    $('ranking').setAttribute('aria-hidden', 'true');
    $('labs-open').title = 'Leaderboard and progress';
  },
  apply() {
    if (!owned(progress.data, selected)) selected = 0;
    refresh();
  },
});
