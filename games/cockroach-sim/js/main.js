import { createProgress, lifecycle, read, storage } from '../../progress.js';
import { T, F, MOLTS, clamp } from './tuning.js';
import { HABITATS } from './layout.js';
import { Game } from './game.js';
import { Bot } from './bot.js';
import { noInput } from './roach.js';
import { Hud, Hints, fmt, causeText, advice, WORDS } from './hud.js';
import { Input, DEFAULT_KEYS, ACTIONS, keyName } from './input.js';
import { Sound } from './audio.js';
import { Link } from './net.js';
import { records, merge, bits } from './records.js';
import { blueprint, highlight } from './blueprint.js';

const $ = id => document.getElementById(id);
const body = document.body, params = new URLSearchParams(location.search);
const STEP = 1 / T.stepHz;
const ROMAN = ['I', 'II', 'III', 'IV'];
// Scenic spots for the title portrait: x, z, yaw, camera side.
const PORTRAIT = [[6, 40, 2.6, 0.75], [-6, 34, 0.6, -0.75], [8, 62, 0.4, 0.7], [-4, 50, 0.3, -0.7]];

const PREF_KEY = 'cockroach-sim.prefs-v1';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const DEFAULTS = { music: 0.6, sfx: 0.8, muted: false, quality: 'auto', shake: calm ? 0 : 0.8, flash: calm ? 0.3 : 1, dof: true, motion: !calm, follow: true, invertY: false,
  toggleRun: false, hints: true, captions: false, rumble: true, tough: false, speed: 1, keys: DEFAULT_KEYS };
const prefs = { ...DEFAULTS, keys: { ...DEFAULT_KEYS } };
function loadPrefs() {
  const s = read(PREF_KEY); if (!s || typeof s !== 'object') return;
  for (const k in DEFAULTS) {
    if (k === 'keys') { for (const a in DEFAULT_KEYS) if (typeof s.keys?.[a] === 'string' && s.keys[a].length < 24) prefs.keys[a] = s.keys[a]; }
    else if (typeof s[k] === typeof DEFAULTS[k]) prefs[k] = typeof s[k] === 'number' ? clamp(s[k], k === 'speed' ? 0.7 : 0, 1) : s[k];
  }
}
const savePrefs = () => storage.set(PREF_KEY, JSON.stringify(prefs));
const nextFrame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));

async function main() {
  const trailer = params.get('trailer') === '1';
  if (!trailer) loadPrefs();
  let view, actors;
  try {
    if (params.get('q') === 'flat') throw new Error('flat view requested');
    const [{ View }, { Actors }] = await Promise.all([import('./view.js'), import('./actors.js'), import('./habitats.js')]);
    view = new View($('view'), { quality: params.get('q') || (trailer ? 'high' : prefs.quality), preserve: trailer });
    if (trailer) { view.fixedRes = true; body.classList.add('trailer'); }
    view.resize(innerWidth, innerHeight);
    await nextFrame();
    actors = new Actors(view);
    body.dataset.engine = 'webgl';
  } catch (err) {
    if (trailer) throw err;
    console.warn('WebGL unavailable, using the field map.', err);
    const { FlatView } = await import('./flat.js');
    const fresh = $('view').cloneNode(); $('view').replaceWith(fresh);
    view = actors = new FlatView(fresh); view.resize(innerWidth, innerHeight);
    body.dataset.engine = 'flat';
  }
  const hud = new Hud(view);
  if (trailer) { $('loading').hidden = true; (await import('./trailer.js')).boot(view, actors, hud); return; }
  boot(view, actors, hud);
}

function boot(view, actors, hud) {
  // ?quick=1: short autopiloted run for flow tests. ?demo=1: attract autopilot. Neither is recorded.
  const quick = params.get('quick') === '1', demo = params.get('demo') === '1';
  const forcedQ = params.get('q');
  const progress = createProgress('cockroach-sim', records);
  const sound = new Sound(prefs);
  const input = new Input($('game'), { stick: $('stick'), knob: $('knob'), leap: $('t-leap'), dash: $('t-dash'), act: $('t-act') }, prefs);
  const hints = new Hints(hud);
  const pilot = quick || demo ? new Bot(11, { hero: true }) : null;
  let screen = 'loading', game = null, show = null, link = null, run = null, startAt = 0, runs = 0;
  let acc = 0, last = performance.now(), stop = 0, slow = 0, loading = false, overAt = 0, tally = null, endT = 0;
  const setData = (k, v) => { v = String(v); if (body.dataset[k] !== v) body.dataset[k] = v; };

  // ------------------------------------------------------------ settings
  function applyPrefs() {
    Object.assign(view.opts, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion ? 1 : 0, dof: prefs.dof ? 1 : 0, follow: prefs.follow ? 1 : 0 });
    hints.off = !prefs.hints || quick; actors.noTrail = !prefs.hints;
    $('mute').querySelector('use').setAttribute('href', prefs.muted ? '#i-mute' : '#i-sound');
    $('mute').setAttribute('aria-label', prefs.muted ? 'Unmute sound' : 'Mute sound');
    $('mute').setAttribute('aria-pressed', String(prefs.muted));
    sound.apply();
    if (!forcedQ && view.setQuality(prefs.quality)) { actors.clear(); perf.reset(); redraw = true; }
  }
  let redraw = false;
  function syncTouch() {
    const touch = input.mode === 'touch';
    body.classList.toggle('touch', touch); hud.touch = touch;
    $('touch').hidden = !(touch && screen === 'play');
  }
  hud.keyFor = a => input.mode === 'pad' ? ({ leap: 'A', dash: 'B', act: 'X', cam: 'Y' })[a] : keyName(prefs.keys[a]);
  input.onMode = syncTouch;
  input.onCam = () => { view.cam.mode ^= 1; hints.seen.add('cam'); sound.play('click'); };
  input.onZoom = m => { view.cam.mode = m; };
  const resize = () => { view.resize(innerWidth, innerHeight); redraw = true; };
  addEventListener('resize', resize);

  // Dynamic resolution keeps frames steady on unknown hardware.
  const perf = { t: 0, n: 0, bad: 0, good: 0, reset() { this.t = this.n = this.bad = this.good = 0; },
    sample(raw) {
      if (raw > 0.25 || forcedQ) return;
      this.t += raw; this.n++;
      if (this.t < 1.5) return;
      const fps = this.n / this.t; this.t = this.n = 0;
      if (fps < 40) { this.bad++; this.good = 0; } else if (fps > 57) { this.good++; this.bad = 0; } else this.bad = this.good = 0;
      if (this.bad >= 2) {
        this.bad = 0;
        if (view.scale > 0.7) { view.scale = Math.max(0.65, view.scale - 0.15); resize(); }
        else if (prefs.quality === 'auto' && view.qName !== 'low' && view.qName !== 'lite') { view.auto = view.qName === 'high' ? 'medium' : 'low'; view.setQuality('auto'); actors.clear(); }
      } else if (this.good >= 6 && view.scale < 1) { this.good = 0; view.scale = Math.min(1, view.scale + 0.1); resize(); }
    } };

  // ------------------------------------------------------------ screens
  function go(next) {
    screen = next; body.dataset.screen = next;
    for (const id of ['title', 'paused', 'over', 'molt']) $(id).hidden = id !== next;
    $('hud').hidden = !(next === 'play');
    input.enabled = next === 'play'; input.clear(); game?.clearInput();
    syncTouch(); redraw = true;
    const f = { title: 'play', paused: 'resume', over: 'again' }[next];
    if (f && input.mode !== 'touch') $(f).focus({ preventScroll: true });
    else if (next === 'play') document.activeElement?.blur?.();
  }
  async function loadStage(i) {
    if (view.stage === i && view.kit) return;
    loading = true; $('veil').classList.add('on');
    await new Promise(r => setTimeout(r, quick ? 0 : 300)); await nextFrame();
    view.load(i); actors.clear();
    loading = false; last = performance.now(); acc = 0; perf.reset();
    $('veil').classList.remove('on');
  }

  function stagePortrait(i) {
    view.load(i);
    show = new Game({ seed: 5, stage: i, calm: true, bots: 2 });
    const [x, z, yaw] = PORTRAIT[i];
    show.p.reset(x, show.L.base(x, z), z, yaw);
    const side = PORTRAIT[i][3];
    show.bots.forEach((b, k) => { const a = yaw + side + Math.PI + (k ? 0.55 : -0.45), d = k ? 16 : 11; b.r.reset(x + Math.sin(a) * d, show.L.base(x, z), z + Math.cos(a) * d, yaw + (k ? -0.8 : 0.9)); });
    for (const k of show.colony.crumbs) { const s = show.L.spots[k.spot]; if (Math.hypot(s.x - x, s.z - z) < 40) k.wait = 99; }
    show.fx.length = 0; actors.noTrail = true;
    actors.build(show);
    for (let k = 0; k < 20; k++) actors.update(show, 1 / 30);
  }
  function portraitCam(t) {
    const [x, z, yaw, side] = PORTRAIT[show.stage], y = show.p.y;
    const wide = innerWidth > 820 && innerWidth > innerHeight || innerHeight <= 520;
    const a = yaw + side + Math.sin(t * 0.12) * 0.35, d = wide ? 10.5 : 15, h = 2.6 + Math.sin(t * 0.17) * 0.6;
    const cx = x + Math.sin(a) * d, cz = z + Math.cos(a) * d;
    // Shift the subject off-centre, away from the menu.
    const rx = Math.cos(a), rz = -Math.sin(a), off = wide ? -3.6 : 0;
    view.override = { pos: [cx, y + h, cz], look: [x + rx * off, y + (wide ? 1.3 : -3.2), z + rz * off], fov: wide ? 42 : 55, focus: Math.hypot(d, h), dof: 1.3, dofMax: 10 };
  }

  function drawTitle() {
    const d = progress.data;
    if (startAt > d.reached) startAt = 0;
    $('route').replaceChildren(...HABITATS.map((L, i) => {
      const li = document.createElement('li'), b = document.createElement('button'), n = document.createElement('span');
      n.textContent = `0${i + 1}`; b.append(n, L.name.replace(/^The /, ''));
      b.disabled = i > d.reached; b.classList.toggle('egg', !!(d.secrets & (1 << i)));
      b.title = b.disabled ? `Reach ${L.name} to start here` : `Start a solo run in ${L.name}`;
      b.setAttribute('aria-label', b.title); b.setAttribute('aria-pressed', String(i === startAt));
      b.onclick = async () => { if (loading) return; startAt = i; sound.play('click'); drawTitle(); await loadStage(i); if (screen === 'title') stagePortrait(i); };
      li.append(b); return li;
    }));
    $('solo').textContent = startAt ? `Practise from ${HABITATS[startAt].name.replace(/^The /, 'the ')}` : 'Go it alone';
    const r = [];
    if (d.best) r.push(`Best ${fmt(d.best)}`); if (d.colony) r.push(`Colony ${fmt(d.colony)}`);
    if (d.wins) r.push(`${d.wins} migration${d.wins > 1 ? 's' : ''}`); if (d.secrets) r.push(`◆ ${bits(d.secrets)}/4`);
    $('record').textContent = startAt ? 'Practice runs are unranked' : r.join('  ·  ') || 'Four habitats · one migration';
  }
  async function toTitle() {
    link?.leave(); game = null; run = null; progress.menu();
    go('none');
    await loadStage(startAt);
    stagePortrait(startAt); drawTitle(); go('title'); sound.music('title', 0);
  }

  // ------------------------------------------------------------ run
  async function start(live) {
    if (loading) return;
    link?.leave();
    const stage = live ? 0 : startAt, speed = live ? 1 : prefs.speed, tough = !live && prefs.tough;
    go('none'); game = null;
    await loadStage(quick ? 2 : stage);
    game = new Game({ stage: quick ? 2 : stage, tough, god: demo || quick, quick, goalMul: quick ? 0.12 : 1, seed: quick ? 7 : undefined });
    run = { live, stage, speed, ranked: !tough && speed === 1 && !stage && !quick && !demo, done: false, prev: live ? progress.data.colony : progress.data.best, reached: stage, human: 0 };
    progress.start(live ? 'colony-v1' : 'solo-v1');
    show = null; view.override = null; view.cam.mode = 0; view.trauma = 0; view.hurtK = 0;
    actors.noTrail = !prefs.hints; actors.build(game); view.snapCamera(game.p);
    acc = stop = slow = endT = 0; hud.reset(); hints.reset(); pilot?.reset();
    setData('runs', ++runs);
    go('play'); sound.play('start');
    drain(game);
    hud.update(game, 0);
    if (live) { if (link) link.play(game); else mountOnline(); }
    netStatus();
  }
  function pause() {
    if (screen !== 'play' && screen !== 'molt') return;
    if (game.over) return;
    const coop = game.coop; link?.leave();
    $('pause-title').textContent = game.L.name;
    $('pause-note').textContent = coop ? 'You stepped out of the live colony. Resume to rejoin.' : `Larder ${game.colony.stock} of ${game.colony.goal} · ${fmt(game.score)} points`;
    $('owned').replaceChildren(...MOLTS.filter(m => game.p.has(m.id)).map(m => Object.assign(document.createElement('span'), { textContent: m.name, title: m.text })));
    game.fx.length = 0;
    go('paused'); sound.music(null); sound.update(null, 0);
  }
  function resume() {
    if (screen !== 'paused') return;
    go('play'); last = performance.now(); acc = 0;
    if (run.live) link?.play(game);
    netStatus();
  }

  function openMolt() {
    const g = game, offer = g.moltOffer();
    const art = blueprint(); art.classList.add('shut'); $('molt-art').replaceChildren(art);
    requestAnimationFrame(() => requestAnimationFrame(() => art.classList.remove('shut')));
    $('molt-kick').textContent = `Instar ${ROMAN[Math.min(3, g.stage + 1)]} · ${g.colony.success ? 'Larder filled, +1 grit' : 'Driven out early'}`;
    $('molt-sub').textContent = `Next: ${HABITATS[Math.min(3, g.stage + 1)].name}. Choose what grows back.`;
    $('choices').replaceChildren(...offer.map((m, i) => {
      const b = document.createElement('button'); b.style.setProperty('--i', i); b.dataset.molt = m.id;
      b.innerHTML = `<span class="n">0${i + 1}</span><b>${m.name}</b><em>${m.text}</em>`;
      const on = () => { if (!g.chosen) highlight(art, m.part); };
      b.onpointerenter = on; b.onfocus = on;
      b.onclick = () => choose(i);
      return b;
    }));
    if (offer[0]) highlight(art, offer[0].part);
    $('molt-wait').textContent = '';
    go('molt'); sound.play('molt');
    if (input.mode !== 'touch') $('choices').firstChild?.focus({ preventScroll: true });
    // checkpoint progress at each habitat boundary
    if (!quick && !demo) progress.checkpoint(merge(progress.data, { score: 0, ranked: false, reached: Math.min(3, g.stage + 1), secrets: g.secrets }));
    run.reached = Math.max(run.reached, Math.min(3, g.stage + 1));
  }
  function choose(i) {
    if (screen !== 'molt' || !game.choose(i)) return;
    [...$('choices').children].forEach((b, k) => { b.disabled = true; b.classList.toggle('sel', k === i); });
    highlight($('molt-art').firstChild, game.offer[i]?.part);
    $('molt-art').firstChild.classList.add('shut');
    drain(game);
  }

  function finish(quit = false) {
    if (!run || run.done) return;
    run.done = true;
    const g = game, score = g.score, won = g.won && !quit;
    run.reached = Math.max(run.reached, g.stage);
    link?.leave();
    if (quick || demo) progress.finish(null);
    else progress.finish(run.ranked && score > 0 ? score : null, merge(progress.data, { score, live: run.live, ranked: run.ranked, reached: run.reached, won, secrets: g.secrets }));
    progress.menu();
    const best = run.ranked && score > run.prev, s = g.stats;
    $('over-issue').textContent = `No. ${String(Math.max(1, progress.data.wins + runs)).padStart(3, '0')}`;
    $('over-kicker').textContent = won ? `Migration complete · ${s.cleared} of ${4 - run.stage} larders filled` : quit ? `Run ended in ${g.L.name}` : causeText(g.cause);
    $('over-title').textContent = won ? (s.cleared >= 4 - run.stage ? 'The meek inherit the earth' : 'Against all odds, onward') : quit ? 'Gone to ground' : 'A small life, bravely led';
    $('over-best').textContent = !run.ranked ? (run.stage ? 'Practice run' : 'Unranked run') : best ? 'New best' : `Best ${fmt(run.prev)}`;
    $('over-best').classList.toggle('new', best);
    const cells = [['Food banked', s.banked], ['Feasts', s.feasts], ['Close calls', s.dodges], ['Best chain', s.bestCombo], ['Rescues', s.revives], ['Golden eggs', `${s.secrets}/4`]];
    $('stats').replaceChildren(...cells.map(([k, v]) => { const d = document.createElement('div'); d.append(Object.assign(document.createElement('dt'), { textContent: k }), Object.assign(document.createElement('dd'), { textContent: v })); return d; }));
    $('over-note').textContent = won ? 'Long after the giants have gone to bed, something small and shining carries on beneath the floorboards.' : quit ? 'The colony will keep. It always does.' : advice(g.cause);
    $('final').dataset.v = score; setData('score', score); setData('result', won ? 'won' : quit ? 'quit' : 'lost');
    tally = quick ? null : { t: 0, to: score }; $('final').textContent = fmt(quick ? score : 0);
    overAt = performance.now();
    go('over'); sound.music(null); sound.update(null, 0);
  }

  // ------------------------------------------------------------ online
  let mounting = false;
  function mountOnline() {
    if (mounting || demo) return; mounting = true;
    progress.mount({ hosts: [$('host-a'), $('host-b')], boards: { 'solo-v1': 'Solo · best score', 'colony-v1': 'Live colony · best score' }, describe: records.describe,
      apply: () => { if (screen === 'title') drawTitle(); },
      ready(client) { link = new Link(client, netStatus); if ((screen === 'play' || screen === 'molt') && run?.live && !run.done) link.play(game); } });
  }
  function netStatus() {
    if (!run) return;
    let s = 'solo', text = 'Solo colony';
    if (run.live) {
      s = link ? link.status : 'joining'; const n = link?.count || 0;
      if (s === 'live') text = n > 1 ? `Live · ${n} roaches` : 'Live · open to others';
      else if ((s === 'joining' || s === 'idle') && navigator.onLine !== false && (link || performance.now() - bootAt < 8000)) text = 'Connecting…';
      else { s = 'offline'; text = 'Offline · local colony'; }
    }
    $('net').dataset.s = s; $('net-text').textContent = text;
    setData('live', s === 'live'); setData('peers', s === 'live' ? link.count : 1); setData('coop', !!game?.coop);
  }
  const bootAt = performance.now();
  setTimeout(netStatus, 8500);

  // ------------------------------------------------------------ events
  const rumble = ms => { if (prefs.rumble && input.mode === 'touch') try { navigator.vibrate?.(ms); } catch {} };
  const cap = t => { if (prefs.captions) hud.caption(`[${t}]`); };
  const side = e => { const a = Math.atan2(e.x - game.p.x, e.z - game.p.z) - view.cam.yaw, s = Math.sin(a), c = Math.cos(a); return Math.abs(s) > 0.7 ? (s > 0 ? 'left' : 'right') : c > 0 ? 'ahead' : 'behind'; };
  function onEvent(e) {
    const g = game, p = g.p, solo = !g.coop, L = g.L;
    if (e.type === 'stage') {
      setData('stage', g.stage); run.reached = Math.max(run.reached, g.stage); pilot?.reset();
      if (view.stage !== g.stage) { const gg = g; loadStage(g.stage).then(() => { if (game === gg) enterView(); }); return; }
      enterView(); return;
    }
    if (loading) return;
    actors.event(e, g); sound.event(e, g, view.cam.yaw); hints.event(e, g);
    switch (e.type) {
      case 'crumb': hud.pop(e.x, e.y, e.z, `+${T.ptsCrumb * (e.v + e.mul - 1)}`); hud.bump('carry'); break;
      case 'bank': hud.pop(p.x, p.y + 2, p.z, `+${e.v} food`, 'big'); hud.bump('score'); rumble(20); break;
      case 'deliver': hud.banner(e.n > 1 ? `Feast delivered by ${e.n}` : 'Feast delivered', `+${e.v} food`, '', 2, 'small'); rumble([30, 40, 60]); break;
      case 'allyDeliver': hud.pop(L.nest.x, 4, L.nest.z, `${e.name} brought a feast`, 'green'); break;
      case 'hurt': hud.bump('shells', 'hit'); if (solo && F.hitStop) stop = T.hitStopSec; rumble(80); break;
      case 'down': if (solo && F.hitStop) stop = T.downStopSec; rumble(200); cap('You were flipped'); break;
      case 'perfect': hud.pop(p.x, p.y + 1, p.z, 'Perfect dodge', 'big blue'); if (solo && F.slowMo && prefs.motion) slow = T.slowMoSec; rumble(30); break;
      case 'nearmiss': hud.pop(p.x, p.y + 1, p.z, `Close call +${T.ptsNearMiss}`, 'blue'); break;
      case 'sheltered': hud.pop(p.x, p.y + 1, p.z, 'Sheltered', 'green'); break;
      case 'blocked': hud.pop(p.x, p.y + 1, p.z, 'Shielded', 'green'); break;
      case 'drink': hud.pop(e.x, e.y + 1, e.z, L.swim ? 'Fresh air' : 'Refreshed', 'blue'); break;
      case 'revived': hud.pop(p.x, p.y + 1, p.z, `${e.by} saved you`, 'big green'); break;
      case 'rescued': hud.pop(p.x, p.y + 1, p.z, `Rescued ${e.name}`, 'big green'); break;
      case 'secret': hud.banner('Secret found', 'Golden egg', `+${T.ptsSecret} and one more grit`, 2.6, 'small'); rumble([20, 30, 20, 30, 60]); break;
      case 'frenzy': hud.banner('The colony feasts', 'Feeding frenzy', 'Double points, and nothing dares touch you', 2.4, 'small'); cap('Feeding frenzy'); break;
      case 'clear': hud.banner(`Larder filled · +${fmt(e.v)}`, 'Time to move on', 'Follow the blue light to the exit', 3.2, 'good'); rumble([40, 60, 80]); break;
      case 'late': hud.banner('Quiet hours are over', 'The giants stir', 'Fill the larder before you are driven out', 2.8, 'small bad'); cap('Warning: overrun soon'); break;
      case 'overrun': hud.banner('Driven out', 'Flee onward', 'The larder was not full. Reach the exit', 2.8, 'small bad'); break;
      case 'refuse': if (e.v === 'haul') hud.pop(p.x, p.y, p.z, 'Too heavy', 'red'); else if (e.v === 'dash') hud.bump('m-stamina', 'bump'); else if (e.v === 'hiss') hud.bump('hiss'); break;
      case 'starve': hud.pop(p.x, p.y, p.z, 'Starving', 'red'); break;
      case 'slam': if (Math.hypot(e.x - p.x, e.z - p.z) < 40) cap(`Something falling · ${side(e)}`); break;
      case 'notice': if (e.mine) cap(`${WORDS[L.hunter]} spotted you · ${side(e)}`); break;
      case 'wind': if (e.mine) cap(`${WORDS[L.hunter]} about to strike`); break;
      case 'joined': hud.banner('Live colony', L.name, 'Other roaches share this larder', 2.6, 'small good'); netStatus(); view.snapCamera(p); break;
      case 'left': if (screen === 'play') hud.banner('', 'On your own again', 'Your nestmates carry on with you', 2, 'small'); netStatus(); break;
      case 'peerDown': hud.hint(`${e.name} is flipped. Stand beside them to help.`, 3); break;
      case 'won': case 'over': endT = quick ? 0.05 : e.type === 'won' ? 2.2 : 1.6; if (e.type === 'over' && solo && F.slowMo) slow = 1; break;
    }
  }
  function enterView() {
    actors.build(game); view.snapCamera(game.p); view.trauma = 0;
    if (screen === 'molt') go('play');
    hud.banner(`Habitat ${ROMAN[game.stage]} of IV`, game.L.name, game.L.sub, quick ? 1 : 3.4);
    hints.cool = Math.max(hints.cool, 3);
    intro = prefs.motion && !quick ? 1 : 0;
  }
  let intro = 0;
  function drain(g) { if (g.fx.length) for (const e of g.fx.splice(0)) { if (g !== game) return; onEvent(e); } }

  // ------------------------------------------------------------ loop
  function readInput() {
    const i = input.read(view.cam.yaw);
    if (view.q.flat) delete i.cy;
    if (!pilot) return i;
    if (!demo && (i.mx || i.mz || i.leap || i.dash || i.act)) run.human = 1.5;
    if ((run.human -= STEP) > 0) return i;
    return pilot.think(game, game.p, game.self, STEP);
  }
  function frame(now) {
    requestAnimationFrame(frame);
    const raw = Math.max(0, (now - last) / 1000); last = now;
    const dt = Math.min(raw, 0.1), simDt = Math.min(raw, 0.5);
    input.pollPad(onPad);
    if (loading) return;

    if (screen === 'title' && show) {
      // Software renderers: keep the menu responsive.
      if (view.q.lite && (idleT += raw) < 0.25 && !redraw) return;
      const tdt = view.q.lite ? Math.min(idleT, 0.3) : dt; idleT = 0; redraw = false;
      portraitCam(view.time); actors.lookAt = Math.sin(view.time * 0.5) * 0.5;
      actors.update(show, tdt); view.render(tdt); return;
    }
    actors.lookAt = null;
    if (!game) return;
    const g = game;

    if (screen === 'play' || screen === 'molt') {
      if (screen === 'play') perf.sample(raw);
      let sdt = simDt * (g.coop ? 1 : run.speed) * (quick ? 3 : 1);
      if (stop > 0) { stop -= dt; sdt = 0; }
      else if (slow > 0) { slow -= dt; sdt *= T.slowMoScale + (1 - T.slowMoScale) * clamp(1 - slow / 0.25, 0, 1); }
      const [lx, ly] = input.takeLook(dt); if (lx || ly) view.orbit(lx, ly);
      acc += sdt; let n = 0;
      // On slow devices take bigger bites so the game keeps real time.
      const h = raw > 0.05 ? STEP * 2 : STEP, max = Math.max(T.maxCatchUpSteps, Math.ceil(sdt / h) + 1);
      while (acc >= h && n < max && !loading) { g.step(h, screen === 'play' ? readInput() : noInput()); acc -= h; n++; drain(g); if (stop > 0) { acc = 0; break; } }
      if (n >= max) acc = 0;
      if (game !== g || loading) return;
      link?.update(simDt); drain(g);
      if (loading) return;

      if (g.colony.phase === 'molt' && g.stage === g.colony.stage) {
        if (screen === 'play') openMolt();
        if (pilot && !g.chosen && g.colony.phaseT > (quick ? 12 : 2.5)) choose(0);
        if (g.coop) $('molt-wait').textContent = `${g.chosen ? 'Waiting for nestmates · ' : ''}${Math.max(0, Math.ceil(T.moltSec - g.colony.phaseT))}s`;
        sound.update(g, dt);
        if (screen === 'molt') return;
      } else if (screen === 'molt') { go('play'); view.snapCamera(g.p); }

      if (g.over && (endT -= simDt) <= 0) { finish(); return; }
      const alpha = g.over ? 1 : clamp(acc / h, 0, 1), vdt = stop > 0 ? 0 : Math.min(sdt, 0.1);
      actors.guide = prefs.hints && !hints.banked && (g.self?.carry ?? 0) >= 6;
      // Under slow software rendering, draw less often than we simulate so input stays responsive.
      if (drew) { cost += (raw - cost) * 0.3; drew = false; }
      drawT += simDt;
      const gap = !view.q.lite ? 0 : quick ? 0.5 : cost > 0.1 ? Math.min(0.5, cost * 2) : 0;
      if (gap && drawT < gap && actors.world) { hud.update(g, simDt); hints.update(simDt, g); if (hud.touch) syncPad(); sound.update(g, simDt); return; }
      const fdt = gap ? Math.min(drawT, 0.1) : vdt, cdt = gap ? Math.min(drawT, 0.25) : dt; drawT = 0; drew = true;
      actors.update(g, fdt, alpha);
      const a = actors.heroAt;
      camState.x = a.x; camState.y = a.y; camState.z = a.z;
      Object.assign(camState, { yaw: a.yaw, vx: g.p.vx, vz: g.p.vz, speed: g.p.speed, ground: g.p.ground, climb: g.p.climb, down: g.p.down, gliding: g.p.gliding, dashT: g.p.dashT });
      // Opening crane down from above.
      if (intro > 0) { intro = Math.max(0, intro - dt / 2.2); if (g.p.speed > 5) intro = Math.max(0, intro - dt * 1.5); }
      view.intro = intro * intro * (3 - 2 * intro);
      view.updateCamera(cdt, camState);
      view.render(fdt || (stop > 0 ? 0.0001 : 0));
      hud.update(g, dt); hints.update(dt, g);
      if (hud.touch) syncPad();
      sound.update(g, dt);
      return;
    }
    if (screen === 'over') {
      if (tally) { tally.t += dt; const k = Math.min(1, tally.t / 1.1); $('final').textContent = fmt(k < 1 ? tally.to * (1 - (1 - k) ** 3) : tally.to); if (k < 1 && tally.to) sound.play('tick'); else tally = null; }
    }
    if (redraw && actors.world) { redraw = false; view.render(0); }
    else if (redraw) { redraw = false; actors.update(g, 0); view.render(0); }
  }
  const camState = {}; let idleT = 0, drawT = 0, cost = 0, drew = false;
  let padKey = '';
  function syncPad() {
    const k = hud.act + hud.actHot + hud.actCool; if (k === padKey) return; padKey = k;
    const b = $('t-act'); b.lastChild.textContent = hud.act; b.classList.toggle('hot', hud.actHot); b.classList.toggle('cool', hud.actCool);
  }

  // ------------------------------------------------------------ wiring
  const click = (id, fn, s = 'click') => $(id).addEventListener('click', e => { if (s) sound.play(s); fn(e); });
  click('play', () => start(true), null); click('solo', () => start(false), null);
  click('pause', pause); click('resume', resume);
  click('cam', e => { input.onCam(); e.currentTarget.blur(); }, null);
  click('restart', () => { const l = run.live; run.done = true; if (!quick && !demo) progress.finish(null, merge(progress.data, { ranked: false, reached: run.reached, secrets: game.secrets })); start(l); }, null);
  click('quit', () => finish(true), 'back');
  click('again', () => { if (quick || performance.now() - overAt > 600) start(run.live); }, null);
  click('to-title', toTitle, 'back');
  const toggleMute = () => { prefs.muted = !prefs.muted; savePrefs(); applyPrefs(); };
  click('mute', e => { toggleMute(); e.currentTarget.blur(); });

  let binding = null;
  const open = id => { syncSettings(); $(id).showModal(); };
  click('open-settings', () => open('settings')); click('pause-settings', () => open('settings'));
  click('open-help', () => open('help')); click('pause-help', () => open('help'));
  for (const d of document.querySelectorAll('dialog.sheet')) {
    d.querySelector('[data-close]').onclick = () => { sound.play('back'); d.close(); };
    d.addEventListener('click', e => { if (e.target !== d) return; const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); });
    d.addEventListener('close', () => { binding = null; });
  }
  const opts = [...document.querySelectorAll('[id^="o-"]')];
  for (const el of opts) {
    const k = el.id.slice(2);
    el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', () => {
      prefs[k] = el.type === 'checkbox' ? el.checked : el.type === 'range' ? el.value / 100 : typeof DEFAULTS[k] === 'number' ? +el.value : el.value;
      if ((k === 'music' || k === 'sfx') && prefs[k] > 0) prefs.muted = false;
      savePrefs(); applyPrefs();
    });
  }
  function syncSettings() {
    for (const el of opts) { const v = prefs[el.id.slice(2)]; if (el.type === 'checkbox') el.checked = v; else if (el.type === 'range') el.value = Math.round(v * 100); else el.value = String(v); }
    $('binds').replaceChildren(...Object.keys(ACTIONS).map(a => {
      const b = document.createElement('button'); b.className = binding === a ? 'wait' : '';
      b.append(Object.assign(document.createElement('span'), { textContent: ACTIONS[a] }), Object.assign(document.createElement('kbd'), { textContent: binding === a ? 'Press a key' : keyName(prefs.keys[a]) }));
      b.onclick = () => { binding = a; syncSettings(); }; return b;
    }));
  }
  click('reset-keys', () => { prefs.keys = { ...DEFAULT_KEYS }; binding = null; savePrefs(); syncSettings(); });

  addEventListener('keydown', e => {
    if (binding) {
      e.preventDefault(); e.stopPropagation();
      if (e.code !== 'Escape') { const other = Object.keys(prefs.keys).find(a => prefs.keys[a] === e.code); if (other) prefs.keys[other] = prefs.keys[binding]; prefs.keys[binding] = e.code; savePrefs(); }
      binding = null; syncSettings(); return;
    }
    if (document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const bound = Object.values(prefs.keys).includes(e.code);
    if (e.code === 'Escape' || (e.code === 'KeyP' && !bound)) {
      if (screen === 'play' || screen === 'molt') { e.preventDefault(); pause(); } else if (screen === 'paused') { e.preventDefault(); resume(); }
      return;
    }
    if (e.code === 'KeyM' && !bound) toggleMute();
    if (screen === 'molt' && /^Digit[1-3]$/.test(e.code)) choose(+e.code[5] - 1);
    if (screen === 'over' && e.code === 'KeyR' && performance.now() - overAt > 600) start(run.live);
  }, true);

  function onPad(i) {
    const dlg = document.querySelector('dialog[open]'); if (dlg) { if (i === 1) dlg.close(); return; }
    if (screen === 'play') {
      const a = { 0: 'leap', 1: 'dash', 7: 'dash', 5: 'dash', 2: 'act', 6: 'act' }[i];
      if (a) input.pressed.add(a); else if (i === 3) input.onCam(); else if (i === 9) pause();
    } else if (screen === 'molt') {
      const bs = [...$('choices').children], k = bs.indexOf(document.activeElement);
      if (i === 12 || i === 13) bs[(k + (i === 13 ? 1 : bs.length - 1) + bs.length) % bs.length]?.focus(); else if (i === 0) choose(Math.max(0, k)); else if (i === 9) pause();
    } else if (screen === 'title') { if (i === 0 || i === 9) start(true); else if (i === 3) start(false); }
    else if (screen === 'paused') { if (i === 0 || i === 1 || i === 9) resume(); }
    else if (screen === 'over' && performance.now() - overAt > 800) { if (i === 0) start(run.live); else if (i === 1) toTitle(); }
  }

  lifecycle(() => { pause(); input.clear(); }, () => { last = performance.now(); acc = 0; });
  $('view').addEventListener('webglcontextlost', e => { e.preventDefault(); pause(); });

  applyPrefs(); syncTouch();
  stagePortrait(0); drawTitle(); go('title');
  portraitCam(0); view.render(0.016);
  $('loading').hidden = true; setData('ready', 'true');
  requestAnimationFrame(t => { last = t; frame(t); });
  mountOnline();
  if (demo) start(false);
  window.__underfoot = { get game() { return game; }, get link() { return link; }, get screen() { return screen; }, view, actors, input };
}

main().catch(err => { console.error(err); $('loading').hidden = true; $('fatal').hidden = false; });
