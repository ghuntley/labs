// Front ends for standoffs, flights, the ascent, searches, haggling and the mood organ.
import { $, h, fill, show, mode, leave, money } from './ui.js';
import { Duel, Flight, Climb, Search, Haggle } from '../core/trials.js';
import { T } from '../core/tuning.js';
import { MOODS } from '../core/rpg.js';
import { Sky } from './gfx/sky.js';
import { HAGGLE, plain, direct } from '../core/voice.js';

export class Trials {
  constructor(app) { this.app = app; this.cur = null; this.keys = new Set(); this.ptr = { x: 0, y: 0, on: false }; }

  open(kind, title, skip) {
    show('trial'); mode('trial'); $('trial').dataset.kind = document.body.dataset.trial = kind; fill($('trial-allies'));
    $('trial-title').textContent = title; $('trial-info').textContent = ''; this.bar(0); this.call('');
    fill($('trial-layer')); fill($('touch')); fill($('trial-panel')); show('trial-panel', false); show('touch', false); show('trial-top');
    show('trial-skip', !!skip); $('trial-skip').onclick = () => skip?.();
    this.keys.clear(); this.ptr.on = false; this.timers = [];
    return new Promise(r => { this.resolve = r; });
  }
  end(v) { const r = this.resolve; if (this.cur) this.app.voices.stop(); this.cur?.dispose?.(); this.cur = null; this.resolve = null; show('trial', false); leave('trial'); delete document.body.dataset.trial; fill($('trial-layer')); fill($('touch')); r?.(v); }
  abort() { this.gen = (this.gen || 0) + 1; this.resolve = null; this.end(); }
  bar(f) { $('trial-bar').style.width = `${Math.round(Math.max(0, Math.min(1, f)) * 100)}%`; $('trial-bar').parentElement.hidden = f === null; }
  info(t) { if ($('trial-info').textContent !== t) $('trial-info').textContent = t; }
  call(t, cls = '') { const e = $('trial-call'); e.textContent = t; e.className = cls; void e.offsetWidth; if (t) e.classList.add('pop'); }
  // An inner remark while playing, spoken and subtitled.
  aside(t, sec = 4) { const v = this.app.voices.say(this.app.dir.ch?.who || 'deckard', t, 'think'); this.app.caption(plain(t), v ? Math.max(sec, v.dur + 0.6) : sec, true); return v; }
  get ease() { return this.app.prefs.assist ? 1.5 : 1; }
  pad(label, cls, down, up) {
    const p = h('div', { class: `pad ${cls}`, role: 'button', 'aria-label': label }, label);
    p.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); p.setPointerCapture?.(e.pointerId); p.classList.add('on'); down(); });
    const off = e => { if (!p.classList.contains('on')) return; p.classList.remove('on'); up?.(); };
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) p.addEventListener(ev, off);
    $('touch').append(p); show('touch'); return p;
  }
  surface(handlers) {
    const el = $('touch'); show('touch');
    const c = new AbortController(), on = (t, f) => el.addEventListener(t, e => f(e, el), { signal: c.signal });
    for (const [t, f] of Object.entries(handlers)) on(t, f);
    return () => c.abort();
  }
  update(dt) { if (this.cur) this.cur.update?.(this.app.fast && this.cur.auto ? dt * 4 : dt); }
  key(code, down) {
    if (!this.cur) return false;
    if (down) { if (this.keys.has(code)) return true; this.keys.add(code); } else this.keys.delete(code);
    return this.cur.key?.(code, down) ?? false;
  }
  axis() {
    const k = this.keys; let x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0), y = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    if (this.ptr.on) { x = this.ptr.x; y = this.ptr.y; }
    return [x, y];
  }

  // ---------------------------------------------------------------- standoff
  duel(o) {
    const { stage, sound } = this.app, p = this.open('duel', o.title || 'Standoff', () => this.end({ won: true, perfect: 0, hurt: 1, skipped: true }));
    let d, hurt = 0, wait = 1.2, over = 0;
    const foe = stage.actors.get(o.foe), ret = h('div', { class: 'reticle' }); $('trial-layer').append(ret);
    const reset = () => { d = new Duel({ seed: o.seed || 7, hits: o.hits || 2, hp: this.app.prefs.assist ? 5 : 3, ease: (o.ease || 1) * this.ease, feints: o.feints, windup: o.windup }); wait = 1.4; over = 0; if (foe) { foe.arm = 0; foe.emote('cold'); } this.call('Hold…', 'wait'); };
    stage.frame({ on: o.foe, kind: 'mid', size: 1.5, ay: innerWidth < innerHeight ? 0.2 : 0.3, minW: 0.5 });
    this.app.hint('Wait for the draw. Fire when the ring flares. Firing early, or at a feint, costs you.', 5);
    reset();
    const fire = () => { if (wait > 0 || over) return; d.fire(); handle(); };
    const handle = () => {
      for (const e of d.events.splice(0)) {
        if (e === 'aim') { if (foe) stage.draw(foe, 0.6); sound.play('aim'); this.call('Ready', 'wait'); }
        if (e === 'feint') { if (foe) { stage.draw(foe, 0.4); foe.react('smug'); } sound.play('step'); this.call('…?', 'wait'); }
        if (e === 'draw') { if (foe) { stage.draw(foe); foe.emote('angry'); } sound.play('draw'); this.call('Fire!', 'go'); }
        if (e === 'hit' || e === 'perfect') { sound.play('laser'); stage.shoot(o.foe); if (foe) foe.arm = 0; this.call(e === 'perfect' ? 'Clean hit' : 'Hit', 'good'); }
        if (e === 'graze') { sound.play('zap'); stage.shootAt(o.foe); stage.shake(0.3); if (foe) foe.arm = 0; this.call('Near miss', 'wait'); }
        if (e === 'shot' || e === 'early') { hurt++; sound.play(e === 'early' ? 'laser' : 'zap'); sound.play('hurt'); if (e === 'early') stage.kick(0.1); stage.shootAt(o.foe); stage.impact(1.2); stage.kick(0.3, [1, 0.1, 0.05]); if (foe) foe.arm = 0; this.call(e === 'early' ? 'Too soon' : 'Hit you', 'bad'); }
        if (e === 'recover' || e === 'struck' || e === 'hurt') setTimeout0(this, 0.6, () => { if (!d.done && d.phase === 'wait') this.call('Hold…', 'wait'); });
        if (e === 'won') { over = 0.01; this.call('Down', 'good'); }
        if (e === 'lost') { over = 0.01; this.call('You went down', 'bad'); }
      }
    };
    const off = this.surface({ pointerdown: e => { e.preventDefault(); fire(); } });
    this.cur = { auto: true, dispose: () => { off(); if (foe) foe.arm = 0; this.app.hint(''); },
      key: (c, dn) => { if (dn && (c === 'Space' || c === 'Enter' || c === 'KeyF')) { fire(); return true; } },
      update: dt => {
        tick0(this, dt);
        if (foe) { const s = stage.toScreen(foe.faceWorld()); ret.style.left = `${s.x * 100}%`; ret.style.top = `${s.y * 100 + 12}%`; }
        ret.className = `reticle ${d.phase === 'draw' || d.phase === 'late' ? 'draw' : d.phase === 'aim' || d.phase === 'feint' ? 'aim' : ''}`;
        ret.style.scale = d.phase === 'aim' ? 1.6 - d.progress * 0.6 : d.phase === 'draw' ? 1 - d.progress * 0.4 : 1;
        this.info(`${'●'.repeat(Math.max(0, d.hp))}${'○'.repeat(Math.max(0, d.maxHp - d.hp))}   ·   ${d.hits}/${d.need}`); this.bar(d.hits / d.need);
        if (wait > 0) { wait -= dt; return; }
        if (over) { over += dt; if (over > 1.1) { if (d.phase === 'won' || o.canLose) this.end({ won: d.phase === 'won', perfect: d.perfect, hurt }); else { o.seed = (o.seed || 7) + 1; o.ease = (o.ease || 1) * 1.15; reset(); } } return; }
        d.update(dt); handle();
        if (this.app.auto && d.phase === 'draw' && d.t > 0.15) fire();
      } };
    return p;
  }

  // ---------------------------------------------------------------- flight
  async fly(o) {
    const { stage, sound } = this.app;
    const fl = new Flight({ seed: o.seed || 1, gates: o.gates || 10, ease: (o.ease || 1) * this.ease, traffic: o.time === 'waste' ? 0 : 0.6 });
    const result = () => ({ passed: fl.passed, total: fl.total, bumps: fl.bumps });
    const gen = this.gen;
    await stage.fadeOut(0.3); if (gen !== this.gen) return result();
    const sky = await this.app.loading(Sky.create(stage, fl, o));
    if (gen !== this.gen) { sky.dispose(); return result(); }
    const p = this.open('fly', o.title || 'In flight', () => finish(true));
    stage.fadeIn(0.4); sound.play('engine'); sound.bed('engine');
    let ending = 0, boost = false;
    const finish = async skipped => { if (ending === 2) return; ending = 2; if (!skipped) for (let i = 0; i < 30 && this.app.voices.speaking; i++) await this.app.sleep(0.2); if (gen !== this.gen) return; await stage.fadeOut(0.3); if (gen !== this.gen) return; this.end({ ...result(), skipped: !!skipped }); };
    const stick = h('div', { class: 'stick', hidden: true }, h('i')); $('touch').append(stick);
    let id = null, ox = 0, oy = 0;
    const off = this.surface({
      pointerdown: e => { if (id !== null) return; id = e.pointerId; ox = e.clientX; oy = e.clientY; $('touch').setPointerCapture?.(id); Object.assign(this.ptr, { x: 0, y: 0, on: true }); stick.hidden = false; stick.style.left = ox + 'px'; stick.style.top = oy + 'px'; stick.firstChild.style.transform = ''; },
      pointermove: e => { if (e.pointerId !== id) return; let x = (e.clientX - ox) / 60, y = (e.clientY - oy) / 60; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } this.ptr.x = x; this.ptr.y = -y; stick.firstChild.style.transform = `translate(${x * 40}px,${y * 40}px)`; },
      pointerup: e => { if (e.pointerId === id) { id = null; this.ptr.on = false; stick.hidden = true; } }, pointercancel: () => { id = null; this.ptr.on = false; stick.hidden = true; },
    });
    this.pad('Boost', 'r', () => { boost = true; }, () => { boost = false; });
    this.app.hint(coarse() ? 'Drag anywhere to steer through the beacons.' : 'Steer with WASD or the arrow keys, or drag. Hold Space to boost.', 4);
    const lines = (o.chatter || []).slice(), nl = lines.length; let said = 0;
    this.cur = { auto: true, fl, dispose: () => { off(); sky.dispose(); this.app.hint(''); this.app.caption(''); },
      key: c => ['Space', 'ShiftLeft', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(c),
      update: dt => {
        let [x, y] = this.axis(); if (this.app.auto) [x, y] = fl.auto();
        fl.update(dt, x, y, boost || this.keys.has('Space') || this.keys.has('ShiftLeft'));
        for (const e of fl.events.splice(0)) {
          if (e === 'gate') sound.play('gate', fl.chain - 1);
          if (e === 'miss') sound.play('miss');
          if (e === 'bump') { sound.play('bump'); stage.shake(0.6); stage.kick(0.15, [1, 0.4, 0.2]); }
          if (e === 'done') finish(false);
        }
        if (lines.length && !ending && fl.z / fl.length > (said + 0.1) / (nl + 0.6) && !this.app.voices.speaking) { this.aside(lines.shift()); said++; }
        this.info(`${fl.passed} / ${fl.total} beacons`); this.bar(fl.z / fl.length);
      } };
    return p;
  }

  // ---------------------------------------------------------------- ascent
  climb(o) {
    const { stage, sound } = this.app;
    const c = new Climb({ seed: o.seed || 5, goal: o.goal || 36, ease: (o.ease || 1) * this.ease, stones: o.stones ?? 1, scripted: o.scripted || 0 });
    const res = () => ({ struck: c.struck, dodged: c.dodged });
    const p = this.open('climb', o.title || 'The Ascent', () => this.end({ ...res(), struck: Math.max(c.struck, o.scripted || 0), skipped: true }));
    const gap = innerWidth < innerHeight ? 30 : 25, X = l => 50 + (l - 1) * gap; let land = 74, seenH = 0;
    const lanes = [0, 1, 2].map(l => h('div', { class: 'lane', style: `left:${X(l)}%` })); $('trial-layer').append(...lanes);
    const rocks = new Map(), tags = new Map();
    const step = () => c.step(), mv = d => c.move(d);
    let hold = false, auto = 0, top = 0;
    this.pad('◀', 'l', () => mv(-1)); this.pad('Climb', 'c', () => { hold = true; step(); }, () => { hold = false; }); this.pad('▶', 'r', () => mv(1));
    this.app.hint(coarse() ? 'Hold Climb. Step aside when a shadow gathers in your path.' : 'Hold Climb (W or Space). Step aside with A and D when a shadow gathers in your path.', 5);
    const words = (o.words || []).slice(), nw = words.length; let said = 0;
    stage.frame('wide', { zoom: 0.8, y: -0.3 });
    if (!o.solo) this.app.activity = { a: 2, h: 0, l: 1 };
    this.cur = { auto: true, c, dispose: () => { this.app.activity = null; this.app.hint(''); this.app.caption(''); },
      key: (code, dn) => {
        if (['KeyW', 'ArrowUp', 'Space'].includes(code)) { hold = dn; if (dn) step(); return true; }
        if (dn && ['KeyA', 'ArrowLeft'].includes(code)) { mv(-1); return true; } if (dn && ['KeyD', 'ArrowRight'].includes(code)) { mv(1); return true; }
      },
      update: dt => {
        const allies = o.solo ? [] : this.app.climbers?.() || [];
        c.allies = allies.length + (o.allies || 0);
        if (this.app.auto) { auto -= dt; if (auto <= 0) { c.auto(); auto = 0.25; } } else if (hold) step();
        c.update(dt);
        for (const e of c.events.splice(0)) {
          if (e === 'step') sound.play('step'); if (e === 'warn') sound.play('warn'); if (e === 'thud') sound.play('rock');
          if (e === 'struck') { sound.play('rock'); sound.play('hurt'); stage.impact(1.3); stage.kick(0.25, [0.5, 0.1, 0.05]); this.call('Struck', 'bad'); setTimeout0(this, 0.8, () => this.call('')); }
          if (e === 'done') { sound.play('fusion'); top = 0.01; this.bar(1); }
        }
        tick0(this, dt);
        if (top) { top += dt; if (top > 0.6 && (!this.app.voices.speaking || top > 6)) this.end(res()); return; }
        const f = c.h / c.goal; this.bar(f); this.info(`${Math.floor(c.h)} m${c.allies ? ` · ${c.allies} beside you` : ' · alone'}`);
        if (words.length && f > (said + 0.15) / (nw + 0.3) && !this.app.voices.speaking) { this.aside(words.shift(), 4.5); said++; }
        if (this.app.activity) Object.assign(this.app.activity, { h: Math.round(c.h * 10), l: c.lane });
        const g = stage.rig.goal; g.y = (f - 0.5) * stage.plate.ty * 0.8; g.x = (c.lane - 1) * stage.plate.tx * 0.25; g.s = stage.rig.maxS() * (0.8 - f * 0.2); g.dolly = f * 1.5;
        if (seenH !== innerHeight) { seenH = innerHeight; land = (lanes[0].offsetTop + lanes[0].offsetHeight / 2) / innerHeight * 100; }
        lanes.forEach((l, i) => { l.className = `lane${i === c.lane ? ' me' : ''}${c.rocks.some(r => !r.fell && r.lane === i) ? ' warn' : ''}`; });
        for (const r of c.rocks) {
          let el = rocks.get(r); if (!el) { el = h('div', { class: 'rock' }); rocks.set(r, el); $('trial-layer').append(el); }
          const u = (r.t - T.climbStoneWarnSec) / T.climbStoneFallSec; el.hidden = u < 0;
          const k = Math.min(1, Math.max(0, u)); el.style.left = `${50 + (X(r.lane) - 50) * k}%`; el.style.top = `${20 + (land - 20) * k * k}%`; el.style.scale = 0.3 + k * 1.2; el.style.opacity = r.fell ? 0.3 : 1; el.style.rotate = `${r.t * 400}deg`;
        }
        for (const [r, el] of rocks) if (!c.rocks.includes(r)) { el.remove(); rocks.delete(r); }
        const seen = new Set();
        for (const a of allies) {
          seen.add(a.id); let el = tags.get(a.id);
          if (!el) { el = h('div', { class: 'climber' }); el.row = h('div'); tags.set(a.id, el); $('trial-layer').append(el); $('trial-allies').append(el.row); }
          el.style.left = `${X(a.l) + 6}%`; el.style.top = `${Math.max(25, Math.min(80, 60 - (a.h / 10 - c.h) * 2))}%`;
          const t = `▲ ${a.name} · ${Math.floor(a.h / 10)} m`; if (el.row.textContent !== t) el.row.textContent = t;
        }
        for (const [id, el] of tags) if (!seen.has(id)) { el.remove(); el.row.remove(); tags.delete(id); }
      } };
    return p;
  }

  // ---------------------------------------------------------------- search
  search(o) {
    const { stage, sound } = this.app;
    const world = o.targets.map(t => stage.target(t));
    const aim = () => {
      stage.frame(o.shot || 'wide', { cut: true });
      if (!o.shot && world.length) { // keep what is hidden inside the slice of the set a narrow screen shows
        const us = world.map(w => stage.plate.project(w).u * 2 - 1), g = stage.rig.goal, half = g.s * stage.R.cam.aspect / stage.plate.tx, at = g.x / stage.plate.tx;
        if (us.some(u => Math.abs(u - at) > half * 0.75)) stage.frame('wide', { x: (Math.min(...us) + Math.max(...us)) / 2, cut: true });
      }
      const tall = innerWidth < innerHeight;
      return world.map(w => { const s = stage.toScreen(w); return [Math.min(0.9, Math.max(0.1, s.x)), Math.min(0.85, Math.max(tall ? 0.3 : 0.2, s.y))]; });
    };
    const S = new Search(aim(), { ease: (o.ease || 1) * this.ease * (innerWidth < 700 ? 1.4 : 1) }); let seen = innerWidth * 1e4 + innerHeight;
    const p = this.open('search', o.title || 'Search', () => this.end({ found: true, skipped: true }));
    const pr = h('div', { class: 'probe' }); $('trial-layer').append(pr);
    let ping = 0, done = 0;
    const probe = () => {
      if (done) return; const t = S.probe();
      if (t) { sound.play('found'); $('trial-layer').append(h('div', { class: 'found', style: `left:${t.x * 100}%;top:${t.y * 100}%` })); const i = S.targets.indexOf(t); if (o.found?.[i]) this.aside(o.found[i], 3); if (S.done) done = 0.01; }
      else { sound.play('deny'); }
    };
    const at = e => { S.x = e.clientX / innerWidth; S.y = e.clientY / innerHeight; };
    let moved = 0, sx = 0, sy = 0;
    const off = this.surface({ pointerdown: e => { at(e); moved = 0; sx = e.clientX; sy = e.clientY; $('touch').setPointerCapture?.(e.pointerId); },
      pointermove: e => { if (e.pointerType === 'mouse' || e.buttons || e.pressure || e.pointerType === 'touch') { at(e); moved = Math.max(moved, Math.hypot(e.clientX - sx, e.clientY - sy)); } },
      pointerup: e => { at(e); if (e.pointerType === 'mouse' || moved < 12 || S.signal > 0.75) probe(); } });
    this.app.hint(o.hint || 'Sweep slowly. When the signal peaks, click or tap to look closer.', 5);
    this.cur = { auto: true, dispose: () => { off(); this.app.hint(''); },
      key: (c, dn) => { if (dn && (c === 'Space' || c === 'Enter')) { probe(); return true; } return c.startsWith('Arrow') || /^Key[WASD]$/.test(c); },
      update: dt => {
        if (seen !== innerWidth * 1e4 + innerHeight) { seen = innerWidth * 1e4 + innerHeight; aim().forEach(([x, y], i) => Object.assign(S.targets[i], { x, y })); }
        if (done) { done += dt; if (done > 1.2 && (!this.app.voices.speaking || done > 5)) this.end({ found: true, misses: S.misses }); return; }
        const [x, y] = this.axis(); S.x = Math.min(1, Math.max(0, S.x + x * dt * 0.5)); S.y = Math.min(1, Math.max(0, S.y - y * dt * 0.5));
        if (this.app.auto) { const [t, d] = S.nearest(); if (d < 0.02) probe(); else { S.x += (t.x - S.x) / d * Math.min(d, dt); S.y += (t.y - S.y) / d * Math.min(d, dt); } }
        S.t += dt; const s = S.signal; if (S.t > 25) S.r = Math.max(S.r, 0.12);
        pr.style.left = `${S.x * 100}%`; pr.style.top = `${S.y * 100}%`; pr.style.setProperty('--s', s.toFixed(2)); pr.style.scale = 1.3 - s * 0.6;
        ping -= dt; if (ping <= 0 && s > 0.05) { sound.play('ping', s); ping = 0.7 - s * 0.58; }
        this.bar(s); this.info(o.label ? `${o.label} · ${S.targets.length - S.left.length}/${S.targets.length}` : s > 0.75 ? 'Right here' : s > 0.4 ? 'Warmer' : s > 0.1 ? 'Faint' : 'Nothing');
      } };
    return p;
  }

  // ---------------------------------------------------------------- haggle
  haggle(o) {
    const { sound, stage } = this.app, H = new Haggle(o);
    const p = this.open('haggle', o.title || 'Haggle'); show('trial-top', false); show('trial-panel');
    let offer = Math.min(o.purse, Math.round(o.ask * 0.8 / 50) * 50), line;
    const say = { insulted: o.low || HAGGLE.insulted, counter: o.mid || HAGGLE.counter, poor: HAGGLE.poor, final: o.last || HAGGLE.final };
    const speak = t => { const d = direct(t); line = d.text; const v = this.app.voices.say(o.who, t), a = stage.actors.get(o.who); if (a) { a.say(line, 0, v); if (d.expr) a.emote(d.expr); } };
    speak(o.open || HAGGLE.open);
    const draw = () => {
      const fin = H.done === 'final';
      const act = r => { if (r === 'deal') { sound.play('cash'); return this.end({ deal: true, price: H.price }); } sound.play(r === 'counter' ? 'select' : 'deny'); speak(say[r]); if (o.who) stage.actors.get(o.who)?.react(r === 'counter' ? 'doubt' : 'angry'); draw(); };
      const adj = d => { offer = Math.max(0, Math.min(o.purse, offer + d)); sound.play('tick'); draw(); };
      fill($('trial-panel'), h('div', { class: 'lbl' }, o.title || 'Negotiation'), h('h3', {}, `Asking ${money(H.price)}`), h('p', {}, h('i', {}, `“${line}”`)),
        h('p', { class: 'note' }, `You have ${money(o.purse)}. ${fin ? 'No more offers.' : `${H.rounds - H.round} offers left.`}`),
        fin ? null : [h('div', { class: 'readout' }, money(offer)), h('div', { class: 'row' }, [-250, -50, 50, 250].map(d => h('button', { onclick: () => adj(d) }, (d > 0 ? '+' : '−') + Math.abs(d))))],
        h('div', { class: 'row' }, fin ? null : h('button', { class: 'primary', id: 'offer', onclick: () => act(H.offer(offer)) }, 'Make offer'),
          h('button', { id: 'accept', disabled: H.price > o.purse, onclick: () => act(H.accept()) }, `Pay ${money(H.price)}`),
          o.must && H.price <= o.purse ? null : h('button', { id: 'walkaway', onclick: () => this.end({ deal: false, price: 0 }) }, 'Walk away')));
    };
    draw(); let t = 0;
    if (o.who && stage.actors.has(o.who)) this.app.dir.aside('trial-panel', o.who);
    this.cur = { auto: true, dispose: () => this.app.dir.unshift(), update: dt => { if (this.app.auto && !this.app.voices.speaking && (t += dt) > 0.5) { t = -99; if (H.price <= o.purse) { H.accept(); this.end({ deal: true, price: H.price }); } else this.end({ deal: false, price: 0 }); } } };
    return p;
  }

  // ---------------------------------------------------------------- mood organ
  dial(o) {
    const { sound } = this.app, p = this.open('dial', 'Penfield mood organ'); show('trial-top', false); show('trial-panel');
    const list = (o.codes || MOODS.map(m => m.code)).map(c => MOODS.find(m => m.code === c)).filter(Boolean);
    const out = h('div', { class: 'readout' }, '———'); let busy = false;
    const pick = async m => { if (busy) return; busy = true; out.textContent = String(m.code).padStart(3, '0'); sound.play('dial'); this.app.stage.kick(0.15, [1, 0.85, 0.6]); await this.app.sleep(this.app.fast ? 0.05 : 1.1); if (this.cur) this.end(m.code); };
    fill($('trial-panel'), h('div', { class: 'lbl' }, 'Penfield mood organ'), h('h3', {}, o.title || 'Dial a setting'), out,
      list.map(m => h('button', { class: 'mood', 'data-code': m.code, onclick: () => pick(m) }, h('b', {}, m.code), h('span', {}, m.name, h('small', {}, m.desc)))));
    let t = 0; this.cur = { auto: true, update: dt => { if (this.app.auto && (t += dt) > 0.4) pick(list[0]); } };
    return p;
  }
}
const coarse = () => matchMedia('(pointer: coarse)').matches;
function setTimeout0(tr, t, fn) { (tr.timers ||= []).push({ t, fn }); }
function tick0(tr, dt) { if (!tr.timers?.length) return; for (const x of tr.timers) { x.t -= dt; if (x.t <= 0) x.fn(); } tr.timers = tr.timers.filter(x => x.t > 0); }
