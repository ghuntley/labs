// In-fight interface: bars, combo counter, banners, prompts and the
// world-space markers drawn over the scene.
import { ST, STAGE } from '../engine/js/consts.js';
import { FEEL } from '../engine/js/tuning.js';
import { HINTS } from './hints.js';

const $ = id => document.getElementById(id);
const fmt = n => Math.round(n).toLocaleString('en-US');
const TELE = { 1: '#4aa8ff', 2: '#ff3b30', 3: '#ffa21f' };
const REFUSE = { 2: 'Not enough energy', 3: 'No energy attack', 4: 'No target in reach', 5: 'Special recharging' };

class Bar {
  constructor(el) { this.el = el; this.fill = el.querySelector('i'); this.lag = el.querySelector('b'); this.v = -1; this.l = 1; this.wait = 0; }
  set(v, dt) {
    v = Math.max(0, Math.min(1, v || 0));
    if (this.v < 0) { this.v = this.l = v; this.draw(true); return; }
    if (v < this.v - 1e-4) this.wait = FEEL.barLagSec;
    const ch = Math.abs(v - this.v) > 0.001; this.v = v;
    let lc = false;
    if (this.lag) { if (this.l < v) { this.l = v; lc = true; } else if (this.l > v && (this.wait -= dt) <= 0) { this.l = Math.max(v, this.l - FEEL.barDrainPerSec * dt); lc = true; } }
    if (ch || lc) this.draw(lc);
  }
  draw(l) { this.fill.style.transform = `scaleX(${this.v})`; if (l && this.lag) this.lag.style.transform = `scaleX(${this.l})`; }
  reset() { this.v = -1; }
}

export class Hud {
  constructor(app) {
    this.app = app; this.el = $('hud'); this.cv = $('marks'); this.g = this.cv.getContext('2d');
    for (const id of ['h-name', 'h-foe', 'h-foename', 'h-combo', 'h-combon', 'h-combol', 'h-score', 'h-left', 'h-banner', 'h-title', 'h-cap', 'h-call', 'h-prompt', 'h-clash', 'h-clashbar', 'h-net', 'h-feed', 'h-subs', 'h-hurt', 'h-acts', 'h-meterl', 'h-pips', 'h-mypips', 'h-timer', 'h-team', 'h-cine']) this[id.slice(2)] = $(id);
    this.hp = new Bar($('h-hp')); this.ki = new Bar($('h-ki')); this.meter = new Bar($('h-meter')); this.foehp = new Bar($('h-foehp')); this.ctimer = new Bar($('h-ctimer'));
    this.hintBox = $('h-hint'); this.cache = {};
  }
  resize() { const d = Math.min(devicePixelRatio || 1, 2); this.W = innerWidth; this.H = innerHeight; this.cv.width = this.W * d; this.cv.height = this.H * d; this.g.setTransform(d, 0, 0, d, 0, 0); }
  txt(k, v) { if (this.cache[k] !== v) { this.cache[k] = v; this[k].textContent = v; } }
  cls(el, c, on) { if (el.classList.contains(c) !== !!on) el.classList.toggle(c, !!on); }
  keys(s) { return s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])).replace(/\{(\w+)\}/g, (_, a) => `<kbd>${this.app.input.label(a).replace(/[<&]/g, '')}</kbd>`); }

  mount(S, run) {
    this.S = S; this.run = run; this.cache = {}; this.t = 0; this.bannerT = 0; this.callT = 0; this.cur = null; this.hintQ = []; this.done = {}; this.fails = {}; this.hurtK = 0; this.lastCombo = 0; this.shown = 0; this.foeIdx = -1; this.subsT = 0; this.taught = new Set();
    for (const b of [this.hp, this.ki, this.meter, this.foehp, this.ctimer]) b.reset();
    for (const k of ['banner', 'call', 'hintBox', 'prompt', 'clash', 'foe', 'combo']) this[k].classList.remove('on', 'drop', 'ok');
    this.feed.replaceChildren(); this.team.replaceChildren(); this.subs.textContent = ''; this.txt('net', ''); this.txt('timer', ''); this.txt('left', '');
    this.pips.replaceChildren(); this.mypips.replaceChildren();
    for (const k in this.el.dataset) delete this.el.dataset[k];
    this.el.dataset.mode = run.enc?.mode ?? 'crowd';
    this.brawl = ['crowd', 'training', 'coop'].includes(this.el.dataset.mode);
    const kit = S.content.fighters[run.hero ?? run.enc?.player]?.moves ?? {};
    this.canBeat = this.brawl && !!kit.beatdown?.length; this.canStun = this.brawl && !!kit.stun?.length;
    this.teleAt = {};
    this.buildActs(); this.resize();
  }
  unmount() { this.S = null; this.g.clearRect(0, 0, this.W, this.H); }

  buildActs() {
    this.acts.innerHTML = '';
    this.actEls = {};
    for (const [a, n] of [['strike', 'Strike'], ['heavy', this.canStun ? 'Stun' : 'Heavy'], ['counter', 'Counter'], ['evade', 'Evade'], ['ki', 'Energy'], ['special', 'Special'], ['charge', 'Charge'], ['rise', 'Fly']]) {
      const d = document.createElement('div'); d.className = 'act'; d.dataset.a = a;
      d.innerHTML = `<kbd></kbd><span>${n}</span>`; d.firstChild.textContent = this.app.input.label(a).split(' / ')[0];
      this.acts.append(d); this.actEls[a] = d;
    }
    if (this.cur) this.hintBox.innerHTML = this.keys(HINTS[this.cur.id].text);
    this.cache.prompt = null;
  }

  // ---------- messages ----------
  showBanner(title, cap = '', sec = FEEL.bannerSec, kind = '') {
    this.title.textContent = title; this.cap.textContent = cap; this.banner.dataset.kind = kind;
    this.banner.classList.remove('on'); void this.banner.offsetWidth; this.banner.classList.add('on'); this.bannerT = sec;
  }
  shout(text, kind = '') { this.call.textContent = text; this.call.dataset.kind = kind; this.call.classList.remove('on'); void this.call.offsetWidth; this.call.classList.add('on'); this.callT = 1.1; }
  note(text) { const d = document.createElement('div'); d.textContent = text; this.feed.prepend(d); while (this.feed.children.length > 4) this.feed.lastChild.remove(); setTimeout(() => d.remove(), 5000); }
  sub(text) { if (!this.app.prefs.captions || !FEEL.on.captions) return; this.subs.textContent = text; this.subsT = 2.2; }

  teach(id, force = false) {
    const h = HINTS[id]; if (!h || h.urgent || !this.app.prefs.hints) return;
    if (!force && (this.taught.has(id) || (this.app.prefs.seen[id] ?? 0) >= 2)) return;
    if (this.cur?.id === id || this.hintQ.includes(id)) return;
    this.taught.add(id);
    if (this.cur) { if (force) this.showHint(id); else if (this.hintQ.length < 2) this.hintQ.push(id); } else this.showHint(id);
  }
  showHint(id) { this.cur = { id, t: 0, n: 0 }; this.hintBox.innerHTML = this.keys(HINTS[id].text); this.hintBox.classList.remove('ok'); this.hintBox.classList.add('on'); this.hintWait = 0; }
  endHint(ok) { this.cur = null; this.hintBox.classList.toggle('ok', !!ok); this.hintWait = ok ? 0.6 : 0; if (!ok) this.hintBox.classList.remove('on'); this.hintGap = 1.5; }
  did(what) {
    const h = this.cur; if (!h || HINTS[h.id].done !== what) return;
    if (++h.n >= HINTS[h.id].n) { const s = this.app.prefs.seen; s[h.id] = (s[h.id] ?? 0) + 1; this.app.save?.(); this.endHint(true); }
  }
  fail(kind, id) { this.fails[kind] = (this.fails[kind] ?? 0) + 1; if (this.fails[kind] >= FEEL.hintAfterFails) { this.fails[kind] = -6; this.teach(id, true); } }

  // ---------- events ----------
  event(e) {
    const S = this.S; if (!S) return;
    const me = S.me, mine = e.a === me, hurt = e.b === me, C = S.content, mv = C.moveList[e.mv];
    switch (e.type) {
      case 'stage': {
        const m = S.enc.meta[e.v]; if (!m) break;
        const n = S.enc.meta.length;
        if (m.title) this.showBanner(m.title, m.caption || (S.enc.mode === 'crowd' && n > 1 ? `Wave ${e.v + 1} of ${n}` : ''));
        else if (m.caption && !HINTS[m.hint]?.urgent) this.showBanner(m.caption, '', 1.8, 'small');
        if (m.hint) this.teach(m.hint);
        break;
      }
      case 'spawn': { const f = C.fighters[S.core.fighters[e.a]?.def]; if (e.v > 0 && f && S.enc.mode !== 'duel') { this.note(f.title ? `${f.name}: ${f.title}` : `${f.name} joins the fight`); this.sub(`[${f.name} arrives]`); } break; }
      case 'hit':
        if (mine) {
          this.did('hit');
          if (e.w >= 2 && mv && S.content.fighters[S.core.fighters[me].def].moves.smash?.includes(e.mv)) this.did('heavy');
          if (mv?.kind === 'melee' && e.w >= 2 && mv.flags.includes('execute')) this.shout(mv.name ?? 'Knockout', 'crit');
          else if ((e.w | 0) & 1 && mv?.kind === 'melee' && this.t - (this.critT ?? -9) > (this.brawl ? 0.6 : 2.5)) { this.critT = this.t; this.shout(this.brawl ? 'Critical strike' : 'Critical', 'crit'); }
        }
        if (hurt) {
          this.hurtK = Math.min(1, this.hurtK + (e.w >= 2 ? 0.8 : 0.45));
          if (mv) { const k = mv.kind === 'blast' ? 3 : mv.flags.includes('unblockable') || ['beam', 'burst', 'hex', 'rain'].includes(mv.kind) ? 2 : 1; this.run.lastHurt = { k, by: C.fighters[S.core.fighters[e.a]?.def]?.name, move: mv.name }; this.fail('h' + k, S.enc.mode === 'pvp' ? 'parry' : ['', 'counter', 'evade', 'deflect'][k]); }
          this.streak = this.t - (this.hurtT ?? -9) < 1 ? (this.streak ?? 0) + 1 : 1; this.hurtT = this.t; if (this.streak === 3) this.teach('escape');
        }
        break;
      case 'counter': if (mine) { this.shout(e.w ? 'Multi counter' : e.v ? 'Perfect counter' : 'Counter', 'blue'); this.did('counter'); } else if (hurt) this.shout('Parried', 'red'); break;
      case 'perfect': if (mine) this.shout('Perfect evade', 'teal'); break;
      case 'deflect': if (mine) { this.shout('Deflected', 'blue'); this.did('deflect'); } break;
      case 'evade': if (mine) { this.did('evade'); if (e.v === 1) this.did('vault'); } break;
      case 'beatdown': if (mine && !e.w) { this.did('beatdown'); this.shout('Beatdown', 'flow'); } break;
      case 'grab': if (mine && mv?.kind === 'melee' && mv.name) this.shout(mv.name, 'flow'); break;
      case 'escape': if (mine) { this.did('escape'); this.shout('Break free', 'teal'); } break;
      case 'takeoff': if (mine) this.did('takeoff'); break;
      case 'charge': if (mine) this.did('charge'); break;
      case 'armor': if (mine) { this.fail('armor', 'armor'); if (this.t - (this.armT ?? -9) > 3) { this.armT = this.t; this.shout('Armoured', 'dim'); } } break;
      case 'stun':
        if (mine && e.v) this.shout('Guard break', 'crit');
        if (mine && (e.w === 1 || (e.v && this.canBeat))) { this.did('heavy'); if (!e.v) this.shout('Stunned', 'flow'); if (mv?.kind === 'melee' || e.v) this.teach('beatdown', !this.taught.has('beatdown') && (this.app.prefs.seen.beatdown ?? 0) < 2); }
        break;
      case 'block': if (hurt && e.w === 2) this.shout('Braced', 'blue'); else if (mine && this.t - (this.blkT ?? -9) > 2) { this.blkT = this.t; this.shout('Blocked', 'dim'); } break;
      case 'whiff': if (mine) { if (e.v) this.shout('Too early', 'dim'); else this.fail('whiff', 'approach'); } break;
      case 'refuse': if (mine && REFUSE[e.v]) { this.shout(REFUSE[e.v], 'dim'); if (e.v === 2) this.teach('charge'); } break;
      case 'flow': if (mine && this.t - (this.flowT ?? -9) > 8) { this.flowT = this.t; this.shout('Flow', 'flow'); } break;
      case 'ready': if (mine) this.teach('finisher'); break;
      case 'comboBreak': if (mine && e.v >= 5) { this.combo.classList.add('drop'); } break;
      case 'finisher': if (mine) { this.did('finisher'); if (mv?.paired) this.shout(mv.name ?? 'Takedown', 'crit'); else this.showBanner(mv?.name ?? 'Finisher', '', 1.4, 'move'); } break;
      case 'beamFire': if (mine) this.did('beamFire'); break;
      case 'beamCharge': if (mine && mv?.name && S.core.world.stage_kind !== STAGE.finale && !mv.flags.includes('ultimate')) this.shout(mv.name, 'flow'); if (hurt) this.sub(`[${mv?.name ?? 'Beam'} charging]`); break;
      case 'transform': if (mine) { this.did('transform'); const f = C.fighters[S.core.fighters[me].base_def]; this.showBanner(f.transform?.name ?? 'Transform', '', 1.8, 'gold'); } break;
      case 'transformed': if (mine && !e.v) this.shout('Power fades', 'dim'); break;
      case 'clashStart': if (mine || hurt) this.sub('[Beams collide]'); break;
      case 'clashEnd': if (mine) this.shout('Overpowered!', 'crit'); else if (hurt) this.shout('Overwhelmed', 'red'); break;
      case 'telegraph': if (hurt) { if (e.w === 1) this.teach('counter'); else if (e.w === 2) this.teach('evade'); this.sub(e.w === 2 ? '[Danger]' : '[Incoming attack]'); } break;
      case 'ko': if (mine) { const f = C.fighters[S.core.fighters[e.b]?.def]; if (f?.boss && S.enc.mode !== 'duel') this.showBanner(`${f.name} defeated`, '', 1.8, 'small'); } break;
      case 'break': this.sub('[Rock shatters]'); break;
      case 'explode': if (e.v > 4) this.sub('[Explosion]'); break;
    }
  }

  // ---------- per frame ----------
  update(dt) {
    const S = this.S; if (!S) return;
    const core = S.core, w = core.world, F = core.fighters, f = F[S.me], C = S.content, def = C.fighters[f.def], base = C.fighters[f.base_def];
    if (!def) return;
    this.t += dt;
    const run = this.run, ses = run.session;

    this.txt('name', def.name);
    this.hp.set(f.hp / f.max_hp, dt); this.ki.set(f.max_ki ? f.ki / f.max_ki : 0, dt); this.meter.set(f.meter / 100, dt);
    this.cls(this.el, 'low', f.hp < f.max_hp * 0.3 && f.hp > 0);
    const canT = f.flags & 1, ult = f.meter >= 100 && !canT && def.moves.ultimate?.length;
    this.txt('meterl', canT ? `${base.transform?.name ?? 'Transform'} ready` : ult ? `${C.moveList[def.moves.ultimate[0]].name ?? 'Ultimate'} ready` : f.form ? base.transform?.name ?? 'Powered up' : 'Power');
    this.cls(this.meter.el.parentNode, 'full', canT || ult);

    // opponent bar
    let foe = -1;
    if (ses?.kind === 'duel') foe = ses.rival();
    else if (S.enc.mode === 'duel') foe = S.rival;
    else { let best = 1e9; for (const o of F) if (o.active && o.team !== f.team && o.flags & 2 && o.hp > 0) { const d = Math.hypot(o.x - f.x, o.z - f.z) - (o.i === f.target ? 50 : 0); if (d < best) { best = d; foe = o.i; } } }
    const o = foe >= 0 && F[foe]?.active ? F[foe] : null;
    this.cls(this.foe, 'on', o);
    if (o) {
      if (foe !== this.foeIdx || o.uid !== this.foeUid) { this.foeIdx = foe; this.foeUid = o.uid; this.foehp.reset(); }
      const p = ses?.peerAt(foe);
      this.txt('foename', p ? `${this.app.callsign(ses.names.get(p.seat))} · ${C.fighters[o.def].name}` : C.fighters[o.def].name);
      this.foehp.set(o.hp / o.max_hp, dt);
      this.cls(this.foe, 'armored', o.flags & 4);
    }
    if (ses?.kind === 'duel') {
      const W = ses.w, live = W && W.phase !== 'wait';
      const pips = (el, n) => { const k = live ? String(n) : '-'; if (el.dataset.k !== k) { el.dataset.k = k; el.innerHTML = live ? [0, 1].map(i => `<i class="${i < n ? 'won' : ''}"></i>`).join('') : ''; } };
      pips(this.mypips, W?.seats[ses.seat]?.wins ?? 0); pips(this.pips, W?.seats[W.pair.find(s => s !== ses.seat)]?.wins ?? 0);
      this.txt('timer', live && W.phase === 'fight' ? String(Math.ceil(ses.left)) : '');
      this.txt('score', ''); this.txt('left', '');
    } else if (ses) {
      this.txt('score', `Wave ${(ses.w?.wave ?? 0) + 1}`);
      this.txt('left', `${(ses.w?.foes ?? []).filter(v => v > 0).length} foes left`);
      const team = [...ses.peers.values()].map(p => `${this.app.callsign(ses.names.get(p.seat))}|${Math.round((p.s?.hp ?? 1) * 20)}`).join();
      if (team !== this.cache.team) { this.cache.team = team; this.team.replaceChildren(...[...ses.peers.values()].map(p => { const d = document.createElement('div'); d.innerHTML = '<span></span><div class="bar"><i></i></div>'; d.firstChild.textContent = this.app.callsign(ses.names.get(p.seat)); d.querySelector('i').style.transform = `scaleX(${p.s?.hp ?? 1})`; return d; })); }
    } else {
      const target = (f.score + (run.carry ?? 0)) * (run.mult ?? 1);
      this.shown += (target - this.shown) * Math.min(1, dt * 10); if (Math.abs(target - this.shown) < 1) this.shown = target;
      this.txt('score', fmt(this.shown));
      const left = w.alive_enemies + w.remaining;
      this.txt('left', S.enc.mode === 'duel' ? clock(w.time + (run.carryT ?? 0)) : S.enc.mode === 'training' ? 'Training' : `${w.wave_clear ? `Round ${w.wave_clear + 1} · ` : ''}${left} left`);
    }

    // combo
    if (f.combo !== this.lastCombo) {
      if (f.combo >= 2) {
        this.combon.textContent = f.combo; this.cls(this.combo, 'drop', false); this.cls(this.combo, 'on', true);
        this.combon.animate?.([{ transform: 'scale(1.45) skewX(-8deg)' }, { transform: 'scale(1) skewX(-8deg)' }], { duration: 140, easing: 'ease-out' });
        if (f.combo % 25 < this.lastCombo % 25 && f.combo > this.lastCombo) this.app.audio.play('chime', { rate: 1 + Math.min(f.combo, 100) / 100 });
      } else if (this.lastCombo >= 2) { this.combo.classList.remove('on'); }
      this.lastCombo = f.combo;
    }
    if (f.combo >= 2) { this.ctimer.set(f.combo_t, dt); this.txt('combol', f.finisher_ready ? (this.brawl ? 'Takedown ready' : 'Finisher ready') : f.flow ? 'Flow' : 'Hits'); this.cls(this.combo, 'flow', f.flow); this.cls(this.combo, 'ready', f.finisher_ready); }

    // staged prompts
    const kind = w.stage_kind, meta = S.enc.meta[w.stage] ?? {};
    let prompt = '';
    if (f.clash >= 0) prompt = 'clash';
    else if (kind === STAGE.crater && w.beat <= 2) prompt = 'brace';
    else if (kind === STAGE.standoff && w.beat === 1) prompt = 'awaken';
    else if (kind === STAGE.pursuit) prompt = 'boost';
    else if (ses?.kind === 'coop' && f.state === ST.dead && ses.phase === 'fight') prompt = 'down';
    if (prompt !== this.cache.prompt) {
      this.cache.prompt = prompt; this.cls(this.prompt, 'on', prompt);
      this.prompt.innerHTML = !prompt ? '' : prompt === 'down' ? 'Knocked down. Hold on…' : prompt === 'awaken' ? `<small>${esc(meta.caption ?? '')}</small>${this.keys(`{charge} ${base.transform?.name ?? 'Awaken'}`)}` : this.keys(HINTS[prompt].text);
    }
    this.cls(this.clash, 'on', f.clash >= 0);
    if (f.clash >= 0) this.clashbar.style.transform = `scaleX(${Math.max(0, Math.min(1, f.clash))})`;
    if (kind === STAGE.pursuit && f.boost > 0.8) this.did('boost');
    const cine = !!S.ending || (S.cam.cineW > 0.5 && (!!S.cam.shot?.stage));
    this.cls(this.el, 'cine', cine); this.cls(this.el, 'ending', !!S.ending);

    // action strip
    const A = this.actEls, sp = ult ? 'Ultimate' : f.finisher_ready ? (this.brawl ? 'Takedown' : 'Finisher') : canT ? 'Transform' : 'Burst';
    this.cls(A.special, 'hot', f.finisher_ready || canT); this.cls(A.charge, 'hot', canT);
    this.cls(A.counter, 'hot', f.threat === 1); this.cls(A.evade, 'warn', f.threat === 2);
    const beam = C.moveList[def.moves.beam?.[0]]; this.cls(A.ki, 'dim', beam && f.ki < beam.cost);
    if (this.cache.sp !== sp) { this.cache.sp = sp; A.special.lastChild.textContent = sp; }
    this.app.touchUi?.state(f, sp, canT, this.canStun);

    // timers
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) this.banner.classList.remove('on');
    if (this.callT > 0 && (this.callT -= dt) <= 0) this.call.classList.remove('on');
    if (this.subsT > 0 && (this.subsT -= dt) <= 0) this.subs.textContent = '';
    if (this.cur) { this.cur.t += dt; if (this.cur.t > 9 || w.outcome) this.endHint(false); }
    else {
      if (this.hintWait > 0 && (this.hintWait -= dt) <= 0) this.hintBox.classList.remove('on');
      this.hintGap = (this.hintGap ?? 0) - dt;
      if (this.hintGap <= 0 && this.hintQ.length && !cine) this.showHint(this.hintQ.shift());
      if (canT && kind === STAGE.fight) this.teach('transform');
      if (this.canStun && this.t > 14 && kind === STAGE.fight && f.combo > 4) this.teach('stun');
      if (this.brawl && this.t > 35 && kind === STAGE.fight) this.teach('vault');
      if (beam && f.ki >= beam.cost + 20 && this.t > 25 && kind === STAGE.fight) this.teach('beam');
      if ((this.app.input.idle ?? 0) > FEEL.hintIdleSec && kind === STAGE.fight && w.alive_enemies > 0) { this.app.input.idle = 0; this.teach('strike', true); }
    }
    this.hurtK = Math.max(0, this.hurtK - dt * 2.5);
    const hk = (this.hurtK * (0.3 + 0.7 * this.app.prefs.flash)).toFixed(2); if (hk !== this.cache.hk) { this.cache.hk = hk; this.hurt.style.opacity = hk; }
  }

  // ---------- world markers ----------
  draw() {
    const S = this.S, g = this.g, W = this.W, H = this.H; g.clearRect(0, 0, W, H);
    if (!S || S.ending) return;
    const R = S.R, F = S.core.fighters, f = F[S.me], me = S.views[S.me]; if (!me) return;
    const u = Math.max(0.8, Math.min(1.4, H / 800)) * this.app.prefs.ui;
    const cine = S.cam.cineW > 0.5;
    // speed lines
    const sp = Math.hypot(f.vx, f.vy, f.vz);
    this.lines = (this.lines ?? 0) + ((FEEL.on.speedLines && sp > 40 && !cine ? Math.min(1, (sp - 40) / 50) : 0) - (this.lines ?? 0)) * 0.15;
    if (this.lines > 0.03) {
      g.strokeStyle = `rgba(255,255,255,${0.22 * this.lines})`; g.lineWidth = 1.5; g.beginPath();
      const Rr = Math.hypot(W, H) / 2;
      for (let i = 0; i < 36; i++) { const a = i * 2.399 + Math.floor(this.t * 20) * 0.7, r0 = Rr * (0.62 + ((i * 0.37 + this.t * 3) % 0.3)); g.moveTo(W / 2 + Math.cos(a) * r0, H / 2 + Math.sin(a) * r0); g.lineTo(W / 2 + Math.cos(a) * Rr, H / 2 + Math.sin(a) * Rr); }
      g.stroke();
    }
    if (cine) return;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    let nearest = -1, nd = 1e9, anyOn = false;
    for (let i = 0; i < F.length; i++) {
      const o = F[i], v = S.views[i]; if (!o.active || !v || i === S.me || o.state === ST.dead || o.hp <= 0) continue;
      const top = v.info.stats.height * 0.5 + (this.brawl ? 0.2 : 0.45), p = R.project([v.pos[0], v.pos[1] + top, v.pos[2]]);
      const on = p[2] && p[0] > 10 && p[0] < W - 10 && p[1] > 10 && p[1] < H - 10;
      const d = Math.hypot(o.x - f.x, o.y - f.y, o.z - f.z);
      const threat = o.tele_kind && o.target === S.me;
      if (!threat && this.teleAt[i] !== undefined) delete this.teleAt[i];
      if (!v.isFoe) {
        const peer = this.run.session?.peerAt(i);
        if (on && peer) label(g, this.app.callsign(this.run.session.names.get(peer.seat)), p[0], p[1] - 8, '#8dffc0', 13 * u);
        continue;
      }
      if (d < nd) { nd = d; nearest = i; }
      if (on) {
        anyOn = true;
        const k = Math.max(0.6, Math.min(1.1, 14 / Math.max(d, 1))) * u;
        if (!(o.flags & 2) && S.enc.mode !== 'pvp' && (o.hp < o.max_hp || (i === f.target && !this.brawl)) && d < 60 && !(this.brawl && (threat || o.state === ST.stun || o.state === ST.down || o.state === ST.launch || o.state === ST.victim))) {
          const bw = (this.brawl ? 34 : 46) * k, bh = (this.brawl ? 3 : 4) * k; g.globalAlpha = this.brawl ? 0.75 : 1;
          g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(p[0] - bw / 2 - 1, p[1] - 1, bw + 2, bh + 2);
          g.fillStyle = '#ff5a4a'; g.fillRect(p[0] - bw / 2, p[1], bw * o.hp / o.max_hp, bh); g.globalAlpha = 1;
        }
        if (i === S.lockTarget || (S.lockTarget < 0 && i === this.preview && (!this.brawl || d > 12))) {
          const c = R.project(v.pos); if (c[2]) reticle(g, c[0], c[1], Math.max(16, Math.min(60, 500 / Math.max(c[3], 1))) * u, this.t, i === S.lockTarget);
          if (d > 25) label(g, `${Math.round(d)} m`, p[0], p[1] - 10, '#fff', 13 * u);
        }
        if (threat) {
          const seen = this.teleAt[i] ??= this.t, grow = Math.min(1, 0.4 + (this.t - seen) * 2.4);
          if (this.brawl && o.tele_kind === 1) { const h = R.project(v.anim.head()); marker(g, h[2] ? h[0] : p[0], Math.max(40, (h[2] ? h[1] : p[1]) - 26 * u), 1, o.telegraph, 21 * u * grow, this.t, true); }
          else marker(g, p[0], Math.max(40, p[1] - 22 * u), o.tele_kind, o.telegraph, 15 * u, this.t);
        }
      } else if (threat && FEEL.on.offscreen) this.edge(v.pos, o.tele_kind, u, o.telegraph);
    }
    if (!anyOn && nearest >= 0 && FEEL.on.offscreen && S.views[nearest]) this.edge(S.views[nearest].pos, 0, u, 0, `${Math.round(nd)} m`);
  }
  edge(pos, kind, u, t, text) {
    const g = this.g, R = this.S.R, m = R.view;
    const x = m[0] * pos[0] + m[4] * pos[1] + m[8] * pos[2] + m[12], y = m[1] * pos[0] + m[5] * pos[1] + m[9] * pos[2] + m[13];
    const a = Math.atan2(-y, x), cx = this.W / 2, cy = this.H / 2, rx = cx - 50 * u, ry = cy - 70 * u;
    const px = cx + Math.cos(a) * rx, py = cy + Math.sin(a) * ry;
    g.save(); g.translate(px, py); g.rotate(a); g.fillStyle = TELE[kind] ?? 'rgba(255,255,255,.8)'; g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(26 * u, 0); g.lineTo(10 * u, -11 * u); g.lineTo(10 * u, 11 * u); g.closePath(); g.stroke(); g.fill(); g.restore();
    if (kind) marker(g, px - Math.cos(a) * 8, py - Math.sin(a) * 8, kind, t, 13 * u, this.t); else if (text) label(g, text, px - Math.cos(a) * 18, py - Math.sin(a) * 18, '#fff', 13 * u);
  }
}

export const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
function label(g, t, x, y, col, px) { g.font = `800 ${px}px Barlow, system-ui, sans-serif`; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.7)'; g.strokeText(t, x, y); g.fillStyle = col; g.fillText(t, x, y); }
function reticle(g, x, y, r, t, locked) {
  g.save(); g.translate(x, y); g.rotate(locked ? t * 1.5 : Math.PI / 4); g.strokeStyle = locked ? 'rgba(255,220,120,.9)' : 'rgba(255,255,255,.55)'; g.lineWidth = 2;
  for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 2); g.beginPath(); g.arc(0, 0, r, -0.3, 0.3); g.stroke(); }
  g.restore();
}
/** Each warning has its own shape: spikes or chevrons to counter, a spiked badge to evade, a ring for bolts. */
function marker(g, x, y, kind, t, s, time, crown) {
  if (crown) {
    // Three jagged bolts fanning out over the attacker's head.
    g.save(); g.translate(x, y + s * 0.6); g.lineJoin = 'miter';
    const fl = 0.85 + 0.15 * Math.sin(time * 40);
    g.beginPath();
    for (const a of [-0.75, 0, 0.75]) {
      const c = Math.cos(a), n = Math.sin(a), L = s * (a ? 1.25 : 1.6) * fl, P = (u, v) => [n * v * L + c * u * s, -c * v * L + n * u * s];
      const pts = [P(-0.22, 0.28), P(0.3, 0.62), P(0.06, 0.64), P(0.16, 1.08), P(-0.3, 0.56), P(-0.06, 0.55)];
      g.moveTo(...pts[0]); for (const q of pts.slice(1)) g.lineTo(...q); g.closePath();
    }
    g.strokeStyle = 'rgba(0,15,50,.85)'; g.lineWidth = s * 0.3; g.stroke();
    g.shadowColor = TELE[1]; g.shadowBlur = s; g.fillStyle = '#2f8cff'; g.fill(); g.shadowBlur = 0;
    g.strokeStyle = '#d8f0ff'; g.lineWidth = Math.max(1, s * 0.08); g.stroke();
    g.restore(); return;
  }
  const col = TELE[kind] ?? '#fff', k = 1 + Math.max(0, 0.6 - t) * 0.5;
  g.save(); g.translate(x, y); g.scale(k, k); g.lineJoin = 'round'; g.lineCap = 'round';
  const path = () => {
    g.beginPath();
    if (kind === 1) for (const o of [-0.45, 0.35]) { g.moveTo(-s, o * s + s * 0.35); g.lineTo(0, o * s - s * 0.45); g.lineTo(s, o * s + s * 0.35); }
    else if (kind === 2) { for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2 + time * 2, r = i % 2 ? s * 0.6 : s * 1.25; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); }
    else { g.arc(0, 0, s * 0.8, 0, Math.PI * 2); g.moveTo(s * 0.2, 0); g.arc(0, 0, s * 0.2, 0, Math.PI * 2); }
  };
  path(); g.strokeStyle = 'rgba(0,0,0,.65)'; g.lineWidth = s * 0.6; g.stroke();
  if (kind === 2) { g.fillStyle = col; g.fill(); g.fillStyle = '#fff'; g.font = `900 ${s * 1.3}px system-ui`; g.fillText('!', 0, s * 0.05); }
  else { g.strokeStyle = col; g.lineWidth = s * 0.32; g.stroke(); }
  // closing ring shows timing
  g.beginPath(); g.arc(0, 0, s * (1.3 + Math.min(1, t) * 1.6), 0, Math.PI * 2); g.strokeStyle = col; g.globalAlpha = 0.6; g.lineWidth = 2; g.stroke();
  g.restore();
}
