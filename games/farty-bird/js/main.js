import { createProgress, lifecycle, read, storage } from '../../progress.js';
import { T, clamp } from './tuning.js';
import { World, makeBird } from './sim.js';
import { Bot } from './bot.js';
import { View } from './view.js';
import { Sound } from './audio.js';
import { Flock, randomSeed } from './live.js';
import { blank, validRecord, bank, describe } from './records.js';
import { BIRDS, HATS, VENUES, EPITAPHS, MEDALS, unlocked, needText, needFrac, nextUnlock, newUnlocks, medalFor, nextMedal, goalsFor } from './content.js';
import { drawBird } from './birdart.js';
import { circle, star, fillStroke, poly, text, rrect } from './paint.js';
import { puffSprite, GAS } from './fx.js';
import { bean } from './props.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const body = document.body;
const view = new View($('view'));

if (params.has('trailer')) {
  body.dataset.screen = 'trailer';
  import('./trailer.js').then(m => m.boot(view));
} else boot();

function boot() {
  // ---------- preferences ----------
  const PREF = 'farty-bird.prefs-v1';
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const prefs = { music: 0.6, sfx: 0.9, shake: calm ? 0 : 0.8, flash: calm ? 0 : 0.7, motion: !calm, buzz: true, hints: true, muted: false, rip: 'hold', speed: 100, key: 'KeyF', skin: 0, hat: 0, seen: 2 };
  const saved = read(PREF);
  if (saved && typeof saved === 'object') for (const k in prefs) if (typeof saved[k] === typeof prefs[k]) prefs[k] = saved[k];
  for (const k of ['music', 'sfx', 'shake', 'flash']) prefs[k] = clamp(+prefs[k] || 0);
  if (![70, 80, 90, 100].includes(prefs.speed)) prefs.speed = 100;
  if (!['hold', 'double', 'key'].includes(prefs.rip)) prefs.rip = 'hold';
  const savePrefs = () => storage.set(PREF, JSON.stringify(prefs));

  const progress = createProgress('farty-bird', { initial: blank(), valid: validRecord, legacy: () => null });
  const rec = () => progress.data;
  const look = () => ({
    skin: BIRDS[prefs.skin] && unlocked(BIRDS[prefs.skin], rec()) ? prefs.skin : 0,
    hat: HATS[prefs.hat] && unlocked(HATS[prefs.hat], rec()) ? prefs.hat : 0,
  });

  const sound = new Sound(prefs);
  const coarse = matchMedia('(pointer: coarse)').matches;
  let screen = 'title', mode = 'attract', world, me, pilot = null;
  let acc = 0, last = performance.now(), freeze = 0, slow = 0, deadFor = 0, overAt = 0, runSeed = 0;
  let taught = {}, resumeHold = false, awayFromFlock = false;
  let goals = [], maxMult = 1, assisted = false, lastCount = -1, banked = false;
  const pointers = new Set(), keys = new Set();

  const flock = new Flock({ look, onHeat: h => enterHeat(h) });

  function applyPrefs() {
    view.prefs.shake = prefs.shake; view.prefs.flash = prefs.flash; view.prefs.motion = prefs.motion ? 1 : 0;
    body.classList.toggle('still', !prefs.motion);
    $('mute').setAttribute('aria-pressed', String(prefs.muted));
    $('mute').setAttribute('aria-label', prefs.muted ? 'Unmute' : 'Mute');
    $('mute').querySelector('use').setAttribute('href', prefs.muted ? '#i-mute' : '#i-sound');
    if (me) me.ripMode = prefs.rip;
    sound.mix();
  }
  const buzz = p => { if (prefs.buzz && coarse && navigator.vibrate) try { navigator.vibrate(p); } catch {} };
  const voice = () => BIRDS[me?.skin ?? 0].voice;

  // ---------- layout ----------
  function layout() {
    view.resize();
    const pad = parseFloat(getComputedStyle($('over')).paddingTop) || 12;
    view.safeTop = Math.max(0, pad - 12) / view.scale;
    view.safeLeft = Math.max(0, (parseFloat(getComputedStyle($('over')).paddingLeft) || 14) - 14) / view.scale;
  }
  addEventListener('resize', layout);
  layout();

  // ---------- screens ----------
  function show(next) {
    screen = next;
    body.dataset.screen = next;
    body.dataset.mode = mode;
    $('title').hidden = next !== 'title';
    $('over').hidden = next !== 'over';
    $('podium').hidden = next !== 'podium';
    const flying = next === 'ready' || next === 'play' || next === 'dead';
    $('pause').hidden = !flying;
    $('settings').hidden = $('help').hidden = flying;
    $('net').hidden = mode !== 'battle';
    if (next !== 'title' && next !== 'over' && next !== 'podium') document.activeElement?.blur?.();
    publish();
  }
  const say = s => { $('announce').textContent = s; };

  function setWorld(w, b) {
    world = w; me = b;
    sound.rip(false);
    view.bind(w, b);
    view.overlay = null; view.cam = null; view.bare = false; view.still = false; view.quiet = false; view.hud = true; view.showRipHint = false;
    acc = freeze = slow = 0;
    clearInput();
  }

  // ---------- attract / title ----------
  function attract() {
    mode = 'attract';
    const w = new World({ seed: randomSeed(), teach: false });
    const b = w.add(makeBird(0, look()));
    setWorld(w, b);
    pilot = new Bot(w, b, { greed: 0.8, seed: 5 });
    b.hidden = true;
    view.hud = false; view.quiet = true; view.bare = true;
    view.overlay = drawHero;
    sound.music(0);
    sound.hush(false);
  }
  const hero = { x: 0, y: 0, s: 3, poke: -9, puffs: [], nextIdle: 4, look: null };

  function toTitle() {
    flock.stop();
    closeAll();
    progress.menu();
    attract();
    show('title');
    refreshTitle();
  }
  function refreshTitle() {
    const r = rec();
    $('titleBest').textContent = r.best ? `Best ${r.best.toLocaleString()}${r.wins ? ` · ${r.wins} flock ${r.wins === 1 ? 'win' : 'wins'}` : ''}` : '';
    $('playSub').textContent = r.runs ? 'Solo flight · one more go' : 'Solo flight';
    const have = [...BIRDS, ...HATS].filter(i => unlocked(i, r)).length;
    $('wardrobeNew').hidden = have <= prefs.seen;
    if (me && mode === 'attract') Object.assign(me, look());
  }

  function drawHero(c) {
    const r = $('perch').getBoundingClientRect();
    if (!r.width) return;
    const k = view.scale, t = view.time;
    hero.x = (r.left + r.width / 2) / k; hero.y = (r.top + r.height / 2) / k; hero.s = (r.width / k) / 105;
    const since = t - hero.poke, s = hero.s;
    const lift = since < 0.8 ? Math.sin((since / 0.8) * Math.PI) * 14 : 0;
    // shadow + puffs in hero space
    c.save(); c.translate(hero.x, hero.y); c.scale(s, s);
    // sunburst and an honour guard of orbiting beans
    const gl = c.createRadialGradient(0, 0, 10, 0, 0, 75); gl.addColorStop(0, 'rgba(255,255,240,0.85)'); gl.addColorStop(1, 'rgba(255,255,240,0)');
    c.fillStyle = gl; c.fillRect(-75, -75, 150, 150);
    c.save(); c.rotate(t * 0.15); c.fillStyle = 'rgba(255,255,255,0.22)';
    for (let i = 0; i < 12; i++) { c.rotate(Math.PI / 6); poly(c, [0, 0, 78, -9, 78, 9]); c.fill(); }
    c.restore();
    for (let i = 0; i < 5; i++) { const a = t * 0.8 + i * 1.2566; if (Math.sin(a) < 0) bean(c, Math.cos(a) * 52, Math.sin(a) * 12 + 6 + Math.sin(t * 2 + i) * 8, 0.5, a); }
    for (const p of hero.puffs) {
      const u = (t - p.t) / p.life; if (u > 1) continue;
      const e = t - p.t, sz = p.size * (1 + u * 1.6);
      c.globalAlpha = 1 - u * u;
      c.drawImage(p.img, p.x + p.vx * e - sz / 2, p.y + p.vy * e - sz / 2, sz, sz);
    }
    c.globalAlpha = 1;
    const bob = Math.sin(t * 3) * 4, sq = Math.exp(-since * 7) * Math.cos(since * 22) * 0.22;
    const L = look();
    c.translate(4, bob - lift + 4);
    const cyc = t % 7;
    const mood = since < 0.25 ? 'squeeze' : since < 1.4 ? 'happy' : cyc > 5.6 && cyc < 6.6 ? 'smug' : 'idle';
    drawBird(c, BIRDS[L.skin], HATS[L.hat].id, {
      t, sx: 1 - sq * 0.6 + Math.sin(t * 3) * 0.015, sy: 1 + sq - Math.sin(t * 3) * 0.015, rot: -0.08 + Math.sin(t * 1.5) * 0.05 - (since < 0.8 ? 0.2 * Math.sin(since / 0.8 * Math.PI) : 0),
      mood, wing: Math.sin(t * (since < 1 ? 40 : 16)) * 0.8, look: hero.look ?? [0.6, Math.sin(t * 0.7) * 0.4], bloat: 0.6,
      jiggle: Math.exp(-since * 5) * Math.sin(since * 40), blink: (t % 3.1) < 0.12 ? 1 : 0, crest: Math.sin(t * 3 + 1) * 0.15, tail: Math.sin(t * 5) * 0.15,
    });
    c.restore();
    c.save(); c.translate(hero.x, hero.y); c.scale(s, s);
    for (let i = 0; i < 5; i++) { const a = t * 0.8 + i * 1.2566; if (Math.sin(a) >= 0) bean(c, Math.cos(a) * 52, Math.sin(a) * 12 + 6 + Math.sin(t * 2 + i) * 8, 0.62, a); }
    c.restore();
  }
  function heroPuff(n = 7, power = 1) {
    hero.poke = view.time;
    hero.puffs = hero.puffs.filter(p => view.time - p.t < p.life);
    for (let i = 0; i < n; i++) {
      const a = 2 + Math.random() * 1.1, sp = (30 + Math.random() * 50) * power;
      hero.puffs.push({ t: view.time + i * 0.015, life: 0.7 + Math.random() * 0.5, x: -26, y: 18, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, size: 16 + Math.random() * 12, img: puffSprite(GAS, i % 4) });
    }
  }
  $('perch').onclick = () => { heroPuff(9, 1.3); sound.play('toots', { vol: 0.7, rate: BIRDS[look().skin].voice, vary: 0.08 }); buzz(15); };

  // ---------- solo ----------
  function startSolo() {
    flock.stop();
    closeAll();
    mode = 'solo';
    pilot = null;
    runSeed = randomSeed();
    const w = new World({ seed: runSeed, teach: rec().runs < 5 || rec().smashed < 3 });
    const b = w.add(makeBird(0, { ...look(), ripMode: prefs.rip }));
    w.frozen = true;
    setWorld(w, b);
    view.still = true;
    assisted = prefs.speed < 100;
    view.best = rec().best;
    goals = goalsFor(rec().runs, rec().best);
    maxMult = 1; deadFor = 0; banked = false;
    taught = {};
    const far = rec().bestGates;
    if (far >= 5 && far < 1500) {
      while (w.course.gates.length < far) w.course.ensure(w.course.gates.at(-1).x);
      const g = w.course.gates[far - 1];
      view.bestFlag = g.x + g.w + 70;
    }
    progress.start('score-v1');
    sound.music(0); sound.ask(4); sound.hush(false);
    show('ready');
    hint(coarse ? 'Tap to toot!' : 'Click or press Space to toot!', false, 1e9);
    publish();
  }
  function launch() {
    world.frozen = false; view.still = false; me.buffer = -1;
    show('play');
    view.hint = null;
    if (rec().runs < 3) view.showBanner(VENUES[0].name, VENUES[0].sub, '#fff', 2.2);
  }

  function hint(textS, hold = false, life = 2.6) {
    if (!prefs.hints && life < 100) return;
    view.hint = { text: textS, hold, age: 0, life };
  }
  const ripVerb = () => prefs.rip === 'double' ? 'Double tap' : prefs.rip === 'key' ? 'Press Shift' : 'HOLD';

  function teach() {
    if (!prefs.hints || mode !== 'solo' || !me.alive) return;
    const g = world.course.gates[me.next];
    const novice = rec().runs < 4 || rec().smashed < 3;
    view.showRipHint = novice && prefs.rip === 'hold';
    if (!g || view.hint) return;
    const d = g.x - me.x;
    if (d > 430 || d < 150 || taught[g.kind + g.i]) return;
    let h = null;
    if (g.kind === 'plug' && novice && me.gas >= T.ripMinGas && me.stats.rips < (rec().runs ? 2 : 3)) h = [`${ripVerb()} to smash through!`, true];
    else if (g.kind === 'fuse' && rec().runs < 3 && !taught.fuse) { h = ['Toot above the candle!', false]; taught.fuse = true; }
    else if (g.kind === 'tunnel' && novice && me.gas >= T.ripMinGas && !taught.tunnel) { h = [`${ripVerb()} to cruise the tunnel`, true]; taught.tunnel = true; }
    else if (g.snob && g.i === 1 && rec().runs < 2) h = ['Toot low to gas the locals', false];
    else if (rec().gates < 150 && !taught.pest && world.pestsNear(me.x + 250).some(p => p.x > me.x + 150)) { h = ['Toot above air fresheners!', false]; taught.pest = true; }
    if (h) { taught[g.kind + g.i] = true; hint(h[0], h[1] && prefs.rip === 'hold', 2.2); }
  }

  // ---------- battle ----------
  function startBattle() {
    closeAll();
    if (mode === 'solo' && !banked && world && !world.frozen) progress.menu();
    mode = 'battle';
    pilot = null;
    sound.ask(4); sound.hush(false);
    flock.start();
  }
  function enterHeat(h) {
    mode = 'battle';
    h.me.ripMode = prefs.rip;
    setWorld(h.world, h.me);
    banked = false; lastCount = -1; maxMult = 1; view.best = 0;
    view.overlay = drawCountdown;
    progress.start('battle-v1');
    sound.music(view.biome);
    closeAll(true);
    show('play');
    if (!h.world.frozen) view.showBanner('Dropping in!', 'The heat is already on', '#fff', 1.8);
    publish();
  }
  function drawCountdown(c, W, H) {
    const h = flock.heat;
    if (!h) return;
    const e = h.elapsed, wide = W > H, s = wide ? 1 : Math.min(1, W / 520);
    c.save(); c.translate(wide ? W * 0.64 : W / 2, wide ? H * 0.52 : T.skyU - this.top - 150); c.scale(s, s);
    if (!wide && (e < 0 || h.holding)) { rrect(c, -250, -160, 500, 300, 40); c.fillStyle = 'rgba(43,26,46,0.6)'; c.fill(); }
    if (h.holding) {
      text(c, 'Next heat soon', 0, -20, 54, '#fff', { shadow: 5 });
      text(c, `Joining ${flock.humans - 1} live ${flock.humans === 2 ? 'bird' : 'birds'} in ${Math.ceil(flock.nextIn)}…`, 0, 36, 26, '#fff6d8');
    } else if (e < 0) {
      const n = Math.ceil(-e), u = n + e;
      text(c, VENUES[view.biome].name, 0, -120, 40, '#fff', { shadow: 4 });
      text(c, `${ripVerb()} near rivals to gas them!`, 0, 112, 27, '#eaffb0');
      const k = 1.6 - 0.6 * Math.min(1, u * 4);
      c.scale(k, k); c.rotate(-0.08);
      text(c, String(Math.min(n, 9)), 0, 0, 150, ['#ff6b4a', '#ffc928', '#b8ec4a'][clamp(n - 1, 0, 2)], { shadow: 9, lw: 22 });
    } else if (e < 0.9 && !h.dropped) {
      const k = 1 + e * 0.6; c.globalAlpha = 1 - e / 0.9; c.scale(k, k); c.rotate(-0.08);
      text(c, 'PARP!', 0, 0, 130, '#b8ec4a', { shadow: 8, lw: 20 });
    } else if (!me.alive && !h.over) {
      text(c, 'Walk it off…', 0, 0, 44, '#fff', { shadow: 4 });
    }
    c.restore();
  }

  // ---------- events ----------
  function drain() {
    const evs = world.events;
    if (!evs.length) return;
    world.events = [];
    for (const e of evs) {
      if (mode === 'attract') continue;
      const mine = e.b === me;
      view.on(e);
      if (mine || view.visible(e.b)) sound.event(e, mine, voice());
      if (mine) react(e);
    }
  }
  function react(e) {
    switch (e.type) {
      case 'toot': buzz(8); break;
      case 'ripStart': buzz([20, 30, 20, 30, 20]); if (view.hint?.hold || view.hint?.text.includes('smash')) view.hint.life = Math.min(view.hint.life, view.hint.age + 0.2); break;
      case 'mult': maxMult = Math.max(maxMult, e.mult); break;
      case 'smash': buzz(40); if (mode === 'solo' && T.on.hitStop) freeze = T.smashFreezeSec; break;
      case 'boom': case 'wreck': buzz(70); if (mode === 'solo' && T.on.hitStop) freeze = T.smashFreezeSec; break;
      case 'gassed': case 'freshened': buzz([30, 40, 30]); break;
      case 'inferno': sound.music(4); buzz(80); break;
      case 'infernoEnd': sound.music(view.biome); break;
      case 'biome':
        if (mode === 'solo') { sound.music(me.inferno > 0 ? 4 : e.biome); sound.ask((e.biome + 1) % 4); say(VENUES[e.biome].name); }
        break;
      case 'gate':
        if (mode === 'solo' && e.g.slot === 6) sound.ask((e.g.biome + 1) % 4);
        if (mode === 'solo' && rec().bestGates >= 5 && me.gates === rec().bestGates + 1) {
          view.fx.confetti(me.x + 60, me.y, 40); view.fx.word(me.x + 80, me.y - 90, 'FURTHEST YET!', { col: '#ffe14d', size: 34, life: 1.4 });
          sound.play('applause', { vol: 0.6 });
        }
        break;
      case 'crash':
        buzz(120);
        if (me.inferno <= 0 && sound.want === 4) sound.music(view.biome);
        if (mode === 'solo') {
          view.hint = null; view.showRipHint = false;
          if (T.on.hitStop) freeze = T.deathFreezeSec;
          if (T.on.slowMo && prefs.motion) slow = T.deathSlowSec;
          deadFor = 0;
          finishSolo();
          show('dead');
        }
        break;
      case 'go': sound.play('go', { vol: 0.6 }); sound.play('ripStart', { vol: 0.5 }); break;
      case 'finish': finishHeat(); break;
    }
  }
  view.onLastToot = () => { if (mode === 'solo') sound.play('lastToot', { vol: 0.5, rate: voice() }); };

  // ---------- results ----------
  let result = null;
  function finishSolo() {
    if (banked) return;
    banked = true;
    const before = { ...rec() }, after = bank(before, me);
    progress.finish(assisted || me.score <= 0 ? null : me.score, after);
    result = { before, after, record: me.score > before.best && me.score > 0 };
  }

  const KICKERS = ['Flight terminated', 'Grounded', 'Well, that happened', 'Aromatherapy over', 'Frequent crier', 'Crash test birdie'];
  function statList(el, items) {
    el.replaceChildren(...items.filter(([, n]) => n > 0).map(([label, n]) => {
      const li = document.createElement('li'), b = document.createElement('b');
      b.textContent = n; li.append(b, n === 1 ? label.replace(/ves$/, 've').replace(/(ch|sh)es$/, '$1').replace(/s$/, '') : label); return li;
    }));
  }
  function showUnlock(el, before, after) {
    const got = newUnlocks(before, after);
    el.hidden = !got.length;
    el.textContent = got.length ? `Unlocked: ${got.map(g => g.name).join(', ')}!` : '';
    return got.length;
  }
  function showOver() {
    const { before, after, record } = result, st = me.stats;
    const lines = EPITAPHS[me.cause] ?? EPITAPHS.bottom;
    $('overKicker').textContent = record && before.best > 0 ? 'New personal best!' : !record && before.best > 0 && me.score > before.best * 0.75 ? `Only ${(before.best - me.score + 1).toLocaleString()} short of a record!` : KICKERS[(Math.random() * KICKERS.length) | 0];
    $('overTitle').textContent = lines[(runSeed + me.gates) % lines.length];
    $('over').firstElementChild.classList.toggle('record', record);
    $('finalBest').textContent = after.best.toLocaleString();
    const medal = medalFor(me.score), nm = nextMedal(me.score);
    drawMedal($('medal').firstElementChild, medal);
    $('medalName').textContent = (medal ? `${medal.name}! ` : '') + (nm ? `${(nm.at - me.score).toLocaleString()} more for ${nm.name}` : 'You are a legend. Seek fresh air.');
    statList($('stats'), [['gates', me.gates], ['beans', st.beans], ['gassed', st.snobs], ['smashed', st.smashes], ['shaves', st.shaves], ['toots', st.toots]]);
    const val = g => g.stat === 'gates' ? me.gates : g.stat === 'mult' ? maxMult : st[g.stat];
    $('goals').replaceChildren(...goals.map(g => {
      const li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('span'), v = Math.min(g.n, val(g));
      a.textContent = g.text; b.textContent = `${v}/${g.n}`; li.append(a, b);
      if (v >= g.n) li.className = 'ok';
      return li;
    }));
    const got = showUnlock($('unlock'), before, after);
    const nx = nextUnlock(after);
    $('nextUp').hidden = !nx;
    if (nx) { $('nextText').textContent = `Next: ${nx.name} · ${needText(nx)}`; $('nextFill').style.width = `${Math.round(needFrac(nx, after) * 100)}%`; }
    countUp($('finalScore'), me.score);
    show('over');
    view.hud = false;
    overAt = performance.now();
    if ((record && before.best > 0) || got) { sound.play('fanfare', { vol: 0.55 }); view.fx.confetti(me.x + 100, 200, 50); }
    else if (me.gates >= 8) sound.play('sad', { vol: 0.3 });
    sound.hush(true);
    say(`Crashed. Score ${me.score}. Best ${after.best}.`);
    if (!coarse) $('again').focus({ preventScroll: true });
    publish();
  }
  let counting = 0;
  function countUp(el, n) {
    const id = ++counting, t0 = performance.now(), dur = prefs.motion ? Math.min(700, 200 + n) : 0;
    el.dataset.v = n;
    const tick = () => {
      if (id !== counting) return;
      const u = dur ? clamp((performance.now() - t0) / dur) : 1;
      el.textContent = Math.round(n * (1 - (1 - u) ** 3)).toLocaleString();
      if (u < 1) requestAnimationFrame(tick);
    };
    tick();
  }
  function drawMedal(cv, m) {
    const c = cv.getContext('2d'); c.clearRect(0, 0, 160, 160);
    if (!m) {
      c.setLineDash([10, 10]); circle(c, 80, 80, 52); c.strokeStyle = '#c9a878'; c.lineWidth = 6; c.stroke(); c.setLineDash([]);
      text(c, '?', 80, 84, 60, '#c9a878', { lw: 0 }); return;
    }
    const tier = MEDALS.indexOf(m);
    poly(c, [50, 90, 30, 156, 58, 142, 74, 158, 84, 100]); fillStroke(c, '#e5173f', 5);
    poly(c, [110, 90, 130, 156, 102, 142, 86, 158, 76, 100]); fillStroke(c, '#3a86ff', 5);
    star(c, 80, 70, 54, 66, 14 + tier * 2); fillStroke(c, m.color, 6);
    circle(c, 80, 70, 42); fillStroke(c, 'rgba(255,255,255,0.35)', 4);
    bean(c, 80, 72, 2.1, -0.4, true, tier >= 4 ? '#ff7ad9' : '#f08a3c');
  }

  function portrait(cv, skin, hat, mood = 'idle', t = 0.4) {
    const c = cv.getContext('2d'), w = cv.width, h = cv.height;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h);
    const s = Math.min(w / 92, h / (hat ? 100 : 84));
    c.translate(w / 2 + 2 * s, h / 2 + (hat ? 12 : 2) * s);
    drawBird(c, BIRDS[skin] ?? BIRDS[0], HATS[hat]?.id, { t, scale: s, mood, wing: 0.2 + Math.sin(t * 14) * 0.3, look: [0.8, 0] });
  }

  let podiumKey = '';
  function finishHeat() {
    const h = flock.heat;
    if (banked || !h) return;
    banked = true;
    sound.rip(false);
    const rows = h.standings(), won = rows[0]?.me && rows.length > 1 && me.score > 0;
    const before = { ...rec() }, after = bank(before, me, { battle: true, won });
    progress.finish(me.score > 0 ? Math.min(200000, me.score) : null, after);
    showUnlock($('unlock2'), before, after);
    const st = me.stats;
    statList($('battleStats'), [['gates', me.gates], ['crop-dusted', st.dusts], ['golden beans', st.golds], ['smashed', st.smashes], ['crashes', st.crashes]]);
    podiumKey = '';
    view.fx.confetti(me.x + 150, me.y - 50, 60);
    sound.play(won ? 'fanfare' : 'go', { vol: 0.6 });
    if (won) sound.play('applause', { vol: 0.6, at: 0.3 });
    setTimeout(() => { if (flock.heat === h && mode === 'battle') { closeAll(true); drawPodium(); show('podium'); view.hud = false; publish(); } }, 900);
  }
  function drawPodium() {
    const h = flock.heat, rows = h.standings();
    const key = rows.map(r => r.id + ':' + r.score).join() + flock.canSkip;
    $('nextHeat').textContent = `Next heat in ${Math.ceil(flock.nextIn)}…`;
    if (key === podiumKey) return;
    podiumKey = key;
    const place = rows.findIndex(r => r.me) + 1;
    $('podiumTitle').textContent = rows.length < 2 ? 'Solo lap complete' : !me.score ? 'Did you forget to toot?' : place === 1 ? 'Top of the flock!' : place === rows.length ? `${ordinal(place)}. Blame the beans.` : `${ordinal(place)} place!`;
    $('skip').hidden = !flock.canSkip;
    $('standings').replaceChildren(...rows.slice(0, 8).map((r, i) => {
      const li = document.createElement('li');
      if (r.me) li.className = 'me';
      li.style.animationDelay = `${i * 60}ms`;
      const rk = document.createElement('span'); rk.className = 'rk'; rk.textContent = i + 1;
      const cv = document.createElement('canvas'); cv.width = cv.height = 88; portrait(cv, r.skin, r.hat, i ? 'idle' : 'happy');
      const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = r.name;
      const crowns = h.crowns?.get(r.id);
      const tag = r.bot ? 'bot' : crowns ? `♛${crowns}` : '';
      if (tag) { const sm = document.createElement('small'); sm.textContent = tag; nm.append(sm); }
      const sc = document.createElement('b'); sc.textContent = r.score.toLocaleString();
      li.append(rk, cv, nm, sc);
      return li;
    }));
  }
  const ordinal = n => n + (['th', 'st', 'nd', 'rd'][n] ?? 'th');

  // ---------- pause & dialogs ----------
  let pausedFrom = null;
  function pause() {
    if (!['ready', 'play'].includes(screen)) return;
    pausedFrom = screen;
    clearInput();
    sound.rip(false);
    show('paused');
    const battle = mode === 'battle';
    $('pauseTitle').textContent = battle ? 'The flock flies on' : 'Holding it in…';
    $('pauseNote').textContent = battle ? 'Live heats can’t be paused. Your bird is falling right now.' : `${me.score.toLocaleString()} points · ${me.gates} gates · ${goals.filter(g => (g.stat === 'gates' ? me.gates : g.stat === 'mult' ? maxMult : me.stats[g.stat]) < g.n).map(g => g.text)[0] ?? 'All goals done!'}`;
    $('restart').hidden = battle;
    $('quit').textContent = battle ? 'Leave flock' : 'Quit';
    open('pauseMenu');
  }
  function resume() {
    if (screen !== 'paused') return;
    $('pauseMenu').close();
    show(pausedFrom);
    last = performance.now();
    if (mode === 'solo' && screen === 'play') { // a beat to get ready again
      world.frozen = true; view.still = true; resumeHold = true;
      view.banner = null; view.fx.words.length = 0;
      hint(coarse ? 'Tap to carry on' : 'Press Space to carry on', false, 1e9);
    }
  }
  function open(id) { const d = $(id); if (!d.open) d.showModal(); }
  function closeAll(keepSettings = false) {
    for (const d of document.querySelectorAll('dialog[open]')) if (!(keepSettings && d.id === 'settingsMenu') && d.id !== 'labs-panel') d.close();
    resumeHold = false;
  }
  const modal = () => !!document.querySelector('dialog[open]');
  for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => { click(); b.closest('dialog').close(); };
  for (const d of document.querySelectorAll('dialog.card')) d.addEventListener('click', e => {
    if (e.target !== d || d.id === 'pauseMenu') return;
    const r = d.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
  });
  $('pauseMenu').addEventListener('cancel', e => { e.preventDefault(); resume(); });
  const click = () => sound.play('click', { vol: 0.5, vary: 0.05 });
  const on = (id, fn) => { $(id).addEventListener('click', e => { click(); fn(e); }); };

  on('play', () => startSolo());
  on('battle', startBattle);
  on('overBattle', startBattle);
  on('again', () => { if (performance.now() - overAt > 250) startSolo(); });
  on('home', toTitle);
  on('leave', toTitle);
  on('skip', () => flock.skip());
  on('pause', pause);
  on('resume', resume);
  on('restart', () => startSolo());
  on('quit', toTitle);
  on('help', () => open('helpMenu'));
  on('mute', toggleMute);
  on('settings', openSettings);
  on('pauseSettings', openSettings);
  on('wardrobe', openWardrobe);
  on('overWardrobe', openWardrobe);
  function toggleMute() { prefs.muted = !prefs.muted; if (prefs.muted) sound.rip(false); savePrefs(); applyPrefs(); }

  // settings
  const ranges = { oMusic: 'music', oSfx: 'sfx', oShake: 'shake', oFlash: 'flash' }, checks = { oMotion: 'motion', oBuzz: 'buzz', oHints: 'hints' };
  const keyName = k => k.replace(/^Key|^Digit/, '');
  function openSettings() {
    for (const id in ranges) $(id).value = Math.round(prefs[ranges[id]] * 100);
    for (const id in checks) $(id).checked = prefs[checks[id]];
    $('oRip').value = prefs.rip; $('oSpeed').value = prefs.speed; $('oKey').textContent = keyName(prefs.key);
    open('settingsMenu');
  }
  for (const id in ranges) $(id).addEventListener('input', e => { prefs[ranges[id]] = e.target.value / 100; applyPrefs(); savePrefs(); });
  $('oSfx').addEventListener('change', () => sound.play('toots', { vol: 0.6 }));
  for (const id in checks) $(id).addEventListener('change', e => { prefs[checks[id]] = e.target.checked; applyPrefs(); savePrefs(); });
  $('oRip').onchange = e => { prefs.rip = e.target.value; clearInput(); applyPrefs(); savePrefs(); };
  $('oSpeed').onchange = e => { prefs.speed = +e.target.value; if (prefs.speed < 100 && mode === 'solo') assisted = true; savePrefs(); };
  let binding = false;
  $('oKey').onclick = () => { binding = true; $('oKey').textContent = 'Press a key'; };
  $('settingsMenu').addEventListener('close', () => { binding = false; });

  // wardrobe
  let fit = null;
  function openWardrobe() {
    fit = look();
    prefs.seen = [...BIRDS, ...HATS].filter(i => unlocked(i, rec())).length; savePrefs();
    buildWardrobe();
    open('wardrobeMenu');
    refreshTitle();
  }
  function buildWardrobe() {
    const L = look();
    const make = (list, el, kind) => el.replaceChildren(...list.map((it, i) => {
      const b = document.createElement('button'), ok = unlocked(it, rec());
      const cv = document.createElement('canvas'); cv.width = 152; cv.height = 140;
      portrait(cv, kind === 'skin' ? i : L.skin, kind === 'hat' ? i : 0);
      b.append(cv, it.name);
      b.setAttribute('aria-pressed', String(L[kind] === i));
      if (!ok) { b.className = 'locked'; b.setAttribute('aria-disabled', 'true'); const s = document.createElement('small'); s.textContent = needText(it); b.append(s); }
      b.onclick = () => {
        fit = { ...look(), [kind]: i, locked: ok ? null : it };
        if (ok) { prefs[kind] = i; savePrefs(); sound.play('toots', { vol: 0.6, rate: BIRDS[look().skin].voice }); buildWardrobe(); $(el.id).children[i]?.focus({ preventScroll: true }); refreshTitle(); }
        else { sound.play('squeak', { vol: 0.4 }); fitText(); }
      };
      return b;
    }));
    make(BIRDS, $('birdList'), 'skin'); make(HATS, $('hatList'), 'hat');
    fitText();
  }
  function fitText() {
    $('fitName').textContent = fit.locked ? fit.locked.name : BIRDS[fit.skin].name;
    $('fitBlurb').textContent = fit.locked ? `Locked · ${needText(fit.locked)}` : BIRDS[fit.skin].blurb;
  }

  // ---------- input ----------
  function down() {
    if (modal()) return;
    if (screen === 'over') { if (performance.now() - overAt > 450) startSolo(); return; }
    if (screen === 'dead') { if (deadFor > T.retryLockSec) startSolo(); return; }
    if (screen === 'ready') launch();
    else if (screen !== 'play') return;
    if (resumeHold) { resumeHold = false; world.frozen = false; view.still = false; view.hint = null; me.buffer = -1; }
    if (mode === 'battle' && (world.frozen || flock.heat?.over)) {
      // Tooting on the start line is encouraged, if pointless.
      if (world.frozen) { view.on({ type: 'toot', b: me, x: me.x, y: me.y, n: 1 }); sound.event({ type: 'toot', b: me }, true, voice()); }
      return;
    }
    world.press(me);
    drain();
    publish();
  }
  function up() {
    if (pointers.size || keys.size) return;
    if (me && world) { world.release(me); drain(); }
  }
  function clearInput() {
    pointers.clear(); keys.clear();
    if (me && world && mode !== 'attract') world.clearInput(me);
    if (world) world.events = world.events.filter(e => e.type !== 'ripEnd');
    sound.rip(false);
  }
  const stage = $('game');
  stage.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) { if (e.button === 2) altRip(); return; }
    e.preventDefault();
    try { stage.setPointerCapture(e.pointerId); } catch {}
    pointers.add(e.pointerId);
    if (pointers.size > 1 && me?.held) { world.release(me); }
    down();
  });
  const lift = e => { if (pointers.delete(e.pointerId)) up(); };
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(t, lift);
  function altRip() {
    if (screen !== 'play' || modal() || world.frozen || flock.heat?.over) return;
    world.burst(me); drain();
  }

  const isToot = code => code === 'Space' || code === 'ArrowUp' || code === 'KeyW' || code === 'Enter' || code === prefs.key;
  // Some virtual keyboards and automation omit `code`.
  const codeOf = e => {
    if (e.code) return e.code;
    const k = e.keyCode || e.which, key = e.key ?? '';
    if (/^[a-z]$/i.test(key)) return 'Key' + key.toUpperCase();
    if (k >= 65 && k <= 90) return 'Key' + String.fromCharCode(k);
    return { 32: 'Space', 13: 'Enter', 27: 'Escape', 16: 'ShiftLeft', 38: 'ArrowUp', 40: 'ArrowDown' }[k] ?? (key === ' ' ? 'Space' : key === 'Shift' ? 'ShiftLeft' : key);
  };
  addEventListener('keydown', e => {
    const code = codeOf(e);
    if (binding) {
      e.preventDefault();
      if (code !== 'Escape' && !['ShiftLeft', 'ShiftRight', 'KeyM', 'KeyP', 'KeyR', 'Tab'].includes(code)) { prefs.key = code; savePrefs(); }
      binding = false; $('oKey').textContent = keyName(prefs.key); return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (modal()) { if ((code === 'KeyP' || code === 'Escape') && $('pauseMenu').open && !$('settingsMenu').open) { e.preventDefault(); if (!e.repeat) resume(); } return; }
    const onButton = e.composedPath().some(n => n.matches?.('button, a, input, select'));
    if (code === 'KeyM' && !e.repeat) return toggleMute();
    if (code === 'Escape' || code === 'KeyP') { e.preventDefault(); if (!e.repeat) { if (screen === 'over') toTitle(); else pause(); } return; }
    if (code === 'KeyR' && mode === 'solo' && !e.repeat && screen !== 'title') { if (screen === 'play') progress.menu(); return startSolo(); }
    if (screen === 'title') {
      if ((code === 'Space' || code === 'Enter') && !onButton && !e.repeat) { e.preventDefault(); startSolo(); }
      return;
    }
    if (screen === 'podium') return;
    if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'ArrowDown' || code === 'KeyS') { e.preventDefault(); if (!e.repeat) altRip(); return; }
    if (!isToot(code)) return;
    if (onButton && screen === 'over' && document.activeElement?.id !== 'again') return;
    e.preventDefault();
    if (e.repeat) return;
    keys.add(code);
    if (me?.held) world.release(me);
    down();
    if (screen === 'play' || screen === 'ready') keys.add(code);
  });
  addEventListener('keyup', e => {
    const code = codeOf(e);
    if (keys.delete(code) || isToot(code)) {
      if (isToot(code) && (screen === 'play' || screen === 'over' || screen === 'dead') && !modal() && (document.activeElement === body || document.activeElement?.id === 'again')) e.preventDefault();
      up();
    }
  });
  addEventListener('pointermove', e => {
    if (screen !== 'title' || e.pointerType !== 'mouse') return;
    const dx = e.clientX / view.scale - hero.x, dy = e.clientY / view.scale - hero.y, d = Math.hypot(dx, dy) || 1;
    hero.look = [dx / d, dy / d];
  });

  function suspend() {
    clearInput();
    if (mode === 'solo') pause();
    else if (mode === 'battle') { flock.drop(); awayFromFlock = true; }
  }
  lifecycle(suspend, () => {
    last = performance.now(); acc = 0;
    if (awayFromFlock && mode === 'battle') { awayFromFlock = false; flock.heat?.clearPeers(); flock.join(); }
  });
  addEventListener('blur', () => { clearInput(); if (mode === 'solo' && screen === 'play') pause(); });

  // ---------- loop ----------
  function stepSolo(dt) {
    if (world.frozen) {
      if (!resumeHold) me.y = me.py = T.startYU + Math.sin(view.time * 4) * 8;
      return 1;
    }
    let sdt = dt * (prefs.speed / 100);
    if (freeze > 0) { freeze -= dt; return 1; }
    if (slow > 0) { slow -= dt; sdt *= T.deathSlowScale; }
    acc += sdt;
    while (acc >= T.stepSec) { world.step(T.stepSec); acc -= T.stepSec; if (world.events.length) { drain(); if (freeze > 0) { acc = 0; break; } } }
    return acc / T.stepSec;
  }

  let pubAt = 0, slowFrames = 0, frames = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = clamp((now - last) / 1000, 0, T.maxFrameSec);
    last = now;
    let alpha = 1;
    // Shed pixels and particles if this device struggles.
    if (++frames > 90 && dt > 0) {
      slowFrames = dt > 0.026 ? slowFrames + 1 : Math.max(0, slowFrames - 0.5);
      if (slowFrames > 90) {
        slowFrames = 0;
        if (view.dprCap > 1 && view.dpr > 1) { view.dprCap = Math.max(1, view.dpr - 0.5); layout(); }
        view.fx.quality = Math.max(0.4, view.fx.quality - 0.3);
      }
    }
    if (mode === 'attract') {
      acc += dt;
      while (acc >= T.stepSec) { pilot.update(); world.step(); acc -= T.stepSec; world.events.length = 0; }
      if (!me.alive || me.gates > 10) { const keep = hero.puffs; attract(); hero.puffs = keep; }
      alpha = acc / T.stepSec;
      view.update(dt);
      if (view.time > hero.nextIdle) { hero.nextIdle = view.time + 6 + Math.random() * 5; if (screen === 'title') heroPuff(4, 0.7); }
    } else if (mode === 'solo') {
      if (screen !== 'paused') {
        alpha = stepSolo(dt);
        if (!world.frozen) teach();
        view.update(freeze > 0 ? 0 : slow > 0 ? dt * T.deathSlowScale : dt, dt);
        if (screen === 'dead') { deadFor += dt; if (deadFor > T.resultsDelaySec + 0.35) showOver(); }
      }
    } else if (mode === 'battle' && flock.heat) {
      flock.update(dt);
      const h = flock.heat;
      if (world.frozen) for (const b of world.birds) if (!b.remote) { b.home ??= b.y; b.y = b.py = b.home + Math.sin(view.time * 4 + b.slot) * 8; }
      drain();
      const e = h.elapsed;
      if (e < 0 && !h.holding) { const n = Math.ceil(-e); if (n !== lastCount) { lastCount = n; if (n <= 3) sound.play('count', { vol: 0.5 }); } }
      if (h.over) for (const b of world.birds) { b.px = b.x; b.py = b.y; }
      view.update(dt);
      const tune = me.inferno > 0 ? 4 : view.biome;
      if (sound.want !== tune) sound.music(tune);
      if (screen === 'podium') drawPodium();
    }
    if (view.hint) {
      const hn = view.hint; hn.age += dt;
      hn.out = (hn.life - hn.age) / 0.25;
      if (hn.age > hn.life) view.hint = null;
    }
    if ($('wardrobeMenu').open && fit) portrait($('preview'), fit.skin, fit.hat, fit.locked ? 'worry' : (view.time % 3 < 1 ? 'happy' : 'idle'), view.time);
    view.draw(alpha);
    if (now - pubAt > 100) { pubAt = now; publish(); }
  }

  function publish() {
    const d = body.dataset;
    d.screen = screen; d.mode = mode;
    if (!me) return;
    const live = mode !== 'attract';
    d.score = live ? me.score : 0;
    d.gates = live ? me.gates : 0;
    d.gas = Math.round(me.gas);
    d.toots = live ? me.toots : 0;
    d.mult = me.mult;
    d.alive = me.alive ? 1 : 0;
    d.rip = me.ripping ? 1 : 0;
    d.y = Math.round(me.y);
    d.best = rec().best;
    d.runs = rec().runs;
    if (mode === 'battle' && flock.heat) {
      const st = flock.status, h = flock.heat;
      d.net = st; d.peers = h.peers.size; d.flock = world.birds.length; d.heat = h.id; d.seed = h.seed;
      d.phase = h.holding ? 'hold' : h.over ? 'over' : world.frozen ? 'count' : 'fly';
      d.dusts = me.stats.dusts; d.dusted = me.dustedN ?? 0;
      const label = st === 'live' ? `LIVE · ${flock.humans} birds` : st === 'open' ? 'Open sky · rivals are bots' : st === 'joining' ? 'Finding a flock…' : 'Offline · bot rivals';
      if ($('netText').textContent !== label) $('netText').textContent = label;
      $('net').dataset.s = st;
    } else for (const k of ['net', 'peers', 'flock', 'heat', 'seed', 'phase', 'dusts', 'dusted']) delete d[k];
  }

  // ---------- online, strictly optional ----------
  progress.mount({
    hosts: [$('boardHost'), $('boardHost2')],
    boards: { 'score-v1': 'Best solo flight', 'battle-v1': 'Best Flock Battle heat' },
    describe,
    apply: () => { refreshTitle(); if ($('wardrobeMenu').open) buildWardrobe(); },
    ready: client => flock.setClient(client),
  });

  applyPrefs();
  attract();
  show('title');
  refreshTitle();
  publish();
  if (params.has('debug')) window.farty = { get world() { return world; }, get me() { return me; }, flock, view, T, Bot };
  requestAnimationFrame(t => { last = t; frame(t); });
}
