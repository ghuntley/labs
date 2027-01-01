// DOM heads-up display: meters, world markers, prompts and teaching hints.
import { T, clamp, ease } from './tuning.js';
import { COATS } from './coats.js';

const $ = id => document.getElementById(id);
export const fmt = n => Math.round(n).toLocaleString('en-US');
export const WORDS = {
  seeds: 'seeds', fries: 'fries', sugar: 'sugar', flakes: 'flakes',
  fig: 'fig', doughnut: 'doughnut', gummy: 'gummy bear', prawn: 'prawn',
  toad: 'the toad', pigeon: 'the pigeon', centipede: 'the centipede', crab: 'the crab',
  trowel: 'a garden trowel', shoe: 'a passing shoe', arc: 'an electric arc', tentacle: 'a tentacle',
  traffic: 'traffic', surge: 'a power surge', drowning: 'deep water', sprinkler: 'the sprinkler', current: 'the current',
  dew: 'dew', soda: 'spilled soda', coolant: 'coolant', air: 'air bubbles',
};
export const causeText = c => ({ toad: 'Snapped up by a toad', pigeon: 'Pecked by a pigeon', centipede: 'Caught by a centipede', crab: 'Pinched by a crab', trowel: 'Flattened by a trowel',
  shoe: 'Trodden on', arc: 'Zapped by an arc', tentacle: 'Slapped by a tentacle', traffic: 'Clipped by traffic', surge: 'Fried by a surge', drowning: 'Ran out of breath' })[c] || 'Knocked flat';
export const advice = c => ({ toad: 'Toads crouch before they leap. Dash sideways, or hiss.', pigeon: 'Pigeons rear back before pecking. Dash out of the red lane.', centipede: 'Centipedes are quick. Break line of sight under the bus bars.',
  crab: 'A raised claw means a pinch is coming. Two pinches hurt.', trowel: 'Watch for the filling red ring and keep moving.', shoe: 'Pedestrians never look down. Leave the ring early.', arc: 'Arcs strike where the ring glows. Shelter under copper.',
  tentacle: 'When the ring appears, swim clear.', traffic: 'Headlights come first. Wait for the lane to clear.', surge: 'The dark channels carry current. Cross between surges.', drowning: 'Bubble vents and the nest refill your breath.' })[c] || 'Every colony starts with a single crumb.';

const ICON = { home: 'i-home', exit: 'i-exit', feast: 'i-feast' };

export class Hud {
  constructor(view) {
    this.view = view; this.cache = new Map(); this.marks = new Map(); this.pops = []; this.shown = 0; this.pt = {};
    this.el = {}; for (const id of ['stock', 'clock', 'goal-label', 'objective', 'score', 'combo', 'status', 'prompt', 'hint', 'carry', 'carry-n', 'carry-pips', 'hiss', 'shells', 'grit', 'roster', 'downed', 'down-cause', 'down-text', 'down-fill', 'stock-fill', 'stock-lag', 'stock-carry', 'heat-fill', 'm-stamina', 'm-food', 'm-breath', 'caption', 'banner']) this.el[id] = $(id);
    this.keyFor = a => a;
  }
  text(id, v) { if (this.cache.get(id) !== v) { this.cache.set(id, v); this.el[id].textContent = v; } }
  html(id, v) { const k = 'h' + id; if (this.cache.get(k) !== v) { this.cache.set(k, v); this.el[id].innerHTML = v; } }
  val(id, v) { const k = 'v' + id, q = Math.round(clamp(v, 0, 1) * 200) / 200; if (this.cache.get(k) !== q) { this.cache.set(k, q); this.el[id].style.setProperty('--v', q); } }
  cls(id, c, on) { const k = c + id; if (this.cache.get(k) !== !!on) { this.cache.set(k, !!on); this.el[id].classList.toggle(c, !!on); } }
  bump(id, c = 'bump') { const e = this.el[id]; e.classList.remove(c); void e.offsetWidth; e.classList.add(c); }

  reset() {
    this.cache.clear(); this.shown = 0;
    for (const m of this.marks.values()) m.el.remove(); this.marks.clear();
    for (const p of this.pops) p.el.remove(); this.pops = [];
    this.el.banner.className = ''; this.el.caption.textContent = ''; this.el.hint.textContent = ''; this.hintT = 0; this.capT = 0;
  }
  banner(kick, title, sub = '', d = 3, kind = '') {
    $('b-kick').textContent = kick; $('b-title').textContent = title; $('b-sub').textContent = sub;
    const b = this.el.banner; b.className = ''; void b.offsetWidth; b.style.setProperty('--d', d + 's'); b.className = 'on ' + kind;
  }
  hint(t, d = 4.5) { this.el.hint.textContent = t; this.hintT = d; const e = this.el.hint; e.style.animation = 'none'; void e.offsetWidth; e.style.animation = ''; }
  caption(t) { this.el.caption.textContent = t; this.capT = 2.2; }
  pop(x, y, z, text, kind = '') {
    if (this.pops.length > 10) this.pops.shift().el.remove();
    const el = document.createElement('div'), s = document.createElement('span'); el.className = 'pop ' + kind; s.textContent = text; el.append(s); $('pops').append(el);
    this.pops.push({ el, x, y, z, t: 0, life: kind.includes('big') ? 1.5 : 0.9 });
  }

  mark(id, kind, color, x, y, z, label, { edge = true, max = 1e9, min = 0 } = {}) {
    const v = this.view, p = this.g.p, d = Math.hypot(x - p.x, z - p.z);
    if (d > max || d < min) return;
    const s = v.project(x, y, z, this.pt), W = v.w, H = v.h, m = 40, top = H > W ? 190 : Math.min(120, H * 0.25), bot = this.touch && H > W ? (this.hintT > 0 ? 330 : 270) : Math.min(110, H * 0.22);
    let sx = s.x, sy = s.y, off = s.behind || sx < m || sx > W - m || sy < top || sy > H - bot;
    if (off && !edge) return;
    let M = this.marks.get(id);
    if (!M) {
      const el = document.createElement('div'); el.className = 'mark ' + kind; el.style.setProperty('--c', color);
      el.innerHTML = (ICON[kind] ? `<i class="arrow"></i><svg><use href="#${ICON[kind]}"/></svg>` : kind === 'foe' ? '<i class="arrow"></i><b>!</b>' : '<i class="arrow"></i>') + '<small></small>';
      $('marks').append(el); this.marks.set(id, (M = { el, lab: el.querySelector('small'), txt: null }));
    }
    M.live = true;
    if (off) {
      let dx = sx - W / 2, dy = sy - H / 2;
      if (s.behind) { dx = -dx; dy = Math.abs(dy) + H * 0.3; }
      const cy = (top + H - bot) / 2; dy += H / 2 - cy;
      const rx = W / 2 - m, ry = (H - bot - top) / 2, k = Math.min(rx / (Math.abs(dx) || 1e-3), ry / (Math.abs(dy) || 1e-3));
      sx = W / 2 + dx * k; sy = cy + dy * k;
      M.el.style.setProperty('--a', Math.atan2(dy, dx).toFixed(2) + 'rad');
    }
    if (M.off !== off) { M.off = off; M.el.classList.toggle('edge', off); }
    if (M.txt !== label) { M.txt = label; M.lab.textContent = label; }
    M.el.style.transform = `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px) translate(-50%,-50%)`;
  }

  update(g, dt) {
    this.g = g;
    const p = g.p, c = g.colony, me = g.self || { carry: 0, haul: -1 }, L = g.L;
    // vitals
    const sk = p.shell + '/' + p.maxShell;
    if (this.cache.get('sk') !== sk) {
      this.cache.set('sk', sk);
      this.el.shells.innerHTML = Array.from({ length: p.maxShell }, (_, i) => `<svg class="${i < p.shell ? '' : 'lost'}"><use href="#i-shell"/></svg>`).join('');
      this.el.shells.setAttribute('aria-label', `Shell ${p.shell} of ${p.maxShell}`);
      document.body.dataset.shell = p.shell;
    }
    this.cls('shells', 'low', p.shell === 1);
    this.html('grit', `<svg><use href="#i-grit"/></svg>${p.grit}`);
    const hunted = c.hunters.some(h => h.target === g.me && ['notice', 'chase', 'wind', 'lunge'].includes(h.state));
    const status = hunted ? 'Hunted' : p.surface === 'snare' ? 'Stuck' : g.pushed ? 'Swept' : p.surface === 'slick' ? 'Slipping' : p.hidden ? 'Hidden' : g.swarm ? 'Swarm' : '';
    this.text('status', status); this.cls('status', 'warn', ['Hunted', 'Stuck', 'Swept', 'Slipping'].includes(status));
    this.val('m-stamina', p.stamina); this.cls('m-stamina', 'idle', p.stamina > 0.99); this.cls('m-stamina', 'low', p.stamina < 0.2);
    this.val('m-food', p.full); this.cls('m-food', 'low', p.full < 0.25);
    if (this.el['m-breath'].hidden === !!L.swim) this.el['m-breath'].hidden = !L.swim;
    if (L.swim) { this.val('m-breath', p.breath); this.cls('m-breath', 'low', p.breath < 0.3); }

    // larder
    const mig = c.phase === 'migrate', quiet = (c.quick ? 40 : T.quietSec), over = c.quick ? 10 : T.overrunSec;
    const left = Math.max(0, Math.ceil(mig ? (c.quick ? 6 : T.migrateSec) - c.phaseT : c.late ? quiet + over - c.t : quiet - c.t));
    this.text('clock', `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`); this.cls('clock', 'late', c.late && !mig);
    this.text('goal-label', mig ? 'Migrate' : c.frenzy > 0 ? 'Frenzy ×2' : c.late ? 'Overrun' : 'Larder');
    const st = `${Math.min(c.stock, 999)} / ${c.goal}`;
    if (this.cache.get('stock') !== st) { if (this.cache.has('stock')) this.bump('stock'); this.text('stock', st); document.body.dataset.stock = c.stock; }
    this.val('stock-fill', c.stock / c.goal); this.val('stock-lag', c.stock / c.goal); this.val('stock-carry', (c.stock + me.carry) / c.goal);
    this.val('heat-fill', c.frenzy > 0 ? c.frenzy / T.frenzySec : c.heat / T.frenzyGoal);
    const full = me.carry >= p.cap;
    this.text('objective', mig ? (me.exited ? 'Waiting for the colony' : 'Reach the exit') : me.haul >= 0 ? `Haul the ${WORDS[L.feast]} home` : full ? 'Full load. Return to the nest' : c.late && c.phase === 'forage' ? 'The giants are awake. Hurry!' : `Gather ${WORDS[L.crumb]} for the colony`);
    document.body.classList.toggle('frenzy', c.frenzy > 0); document.body.classList.toggle('migrate', mig);
    if (document.body.dataset.phase !== c.phase) document.body.dataset.phase = c.phase;

    // score
    const target = g.score;
    this.shown = target < this.shown || target - this.shown < 2 ? target : this.shown + (target - this.shown) * ease(10, dt);
    this.text('score', fmt(this.shown));
    if (this.cache.get('sc') !== target) { this.cache.set('sc', target); document.body.dataset.score = target; }
    this.text('combo', g.combo >= 3 ? `${g.combo} chain · ×${g.mult}` : '');

    // carry
    const ck = me.carry + '/' + p.cap;
    if (this.cache.get('ck') !== ck) {
      this.cache.set('ck', ck); document.body.dataset.carry = me.carry;
      this.el['carry-pips'].innerHTML = Array.from({ length: p.cap }, (_, i) => `<i class="${i < me.carry ? 'on' : ''}"></i>`).join('');
      this.text('carry-n', String(me.carry)); this.cls('carry', 'full', full);
    }
    const cd = T.hissCooldownSec * (p.has('hiss') ? 0.5 : 1);
    this.val('hiss', 1 - p.hissCd / cd); this.cls('hiss', 'ready', p.hissCd <= 0);

    // prompt
    const k = g.context(), key = `<kbd>${this.keyFor('act')}</kbd>`;
    let pr = '', act = 'Hiss';
    if (k.kind === 'grab') { pr = `${key} Grab the ${WORDS[L.feast]}`; act = 'Grab'; }
    else if (k.kind === 'help') { pr = `${key} Help haul`; act = 'Help'; }
    else if (k.kind === 'drop') { const n = k.f?.haulers.length || 1; pr = `${key} Let go${n > 1 ? ` · ${n} hauling` : ' · heavy alone'}`; act = 'Drop'; }
    else if (k.kind === 'revive') { pr = `Righting ${esc(g.nameOf(k.m.id))}…`; act = 'Help'; }
    else if (k.kind === 'struggle') act = 'Rise';
    else if (k.kind === 'hiss' && hunted && k.ready) pr = `${key} Hiss to scare it off`;
    this.html('prompt', pr); this.act = act; this.actHot = ['grab', 'help', 'struggle'].includes(k.kind); this.actCool = k.kind === 'hiss' && !k.ready;

    // downed
    const dn = (p.down || p.out) && !g.over;
    if (this.el.downed.hidden === dn) this.el.downed.hidden = !dn;
    if (dn) {
      this.text('down-cause', causeText(g.cause));
      const rv = (me.reviveT || 0) / T.reviveSec;
      if (p.out) { this.text('down-text', `Hatching again at the nest in ${Math.ceil(T.rebornSec - p.outT)}…`); this.val('down-fill', p.outT / T.rebornSec); }
      else {
        const hold = this.touch ? 'Hold Rise' : `Hold ${this.keyFor('act')}`;
        this.text('down-text', rv > 0 ? 'A nestmate is helping you up' : p.grit > 0 ? `${hold} to spend 1 grit${g.rescuable ? ', or wait for help' : ''}` : g.rescuable || g.coop ? `No grit left. Hold on for help · ${Math.max(0, Math.ceil(T.downedSec - p.downT))}` : 'No grit left, and no one is coming');
        this.val('down-fill', Math.max(rv, p.struggle));
      }
    }

    // roster
    this.rosT = (this.rosT || 0) - dt;
    if (this.rosT <= 0) {
      this.rosT = 0.4;
      const rows = [...g.others()].map(o => { const m = c.members.get(o.id); return `<li class="${o.down ? 'down' : ''}" style="--c:${COATS[(o.coat ?? 1) % 6].ui}"><span>${esc(o.name)}</span><b>${m?.banked ?? 0}</b></li>`; });
      this.html('roster', rows.join(''));
    }

    // markers
    for (const M of this.marks.values()) M.live = false;
    if (!this.noMarks) {
      const dist = (x, z) => `${Math.round(Math.hypot(x - p.x, z - p.z))} cm`;
      if (mig) { if (!me.exited) this.mark('exit', 'exit', '#8cc8ff', L.exit.x, 8, L.exit.z, dist(L.exit.x, L.exit.z)); }
      else if (c.phase === 'forage') {
        const want = me.carry > 0 || me.haul >= 0;
        this.mark('home', 'home', '#ffc35c', L.nest.x, 7, L.nest.z, dist(L.nest.x, L.nest.z), { edge: want, min: 16 });
        if (me.haul < 0) for (const f of c.feasts) if (f.on) this.mark('f' + f.i, 'feast', '#ffe2a8', f.x, f.y + 11, f.z, f.haulers.length ? 'HELP' : dist(f.x, f.z), { edge: false, min: 14, max: 150 });
        for (const h of c.hunters) if (h.target === g.me && ['notice', 'chase', 'wind'].includes(h.state)) this.mark('h' + h.i, 'foe', '#ff5a3c', h.x, h.y + ({ toad: 11, pigeon: 15, centipede: 9, crab: 12 })[L.hunter], h.z, '');
      }
      for (const o of g.others()) if (!o.out) this.mark('m' + o.id, 'mate', COATS[(o.coat ?? 1) % 6].ui, o.x, o.y + 4, o.z, o.down ? `${o.name} · help!` : o.name, { edge: !!o.down || g.coop, min: 5, max: o.down || g.coop ? 1e9 : 90 });
    }
    for (const [id, M] of this.marks) if (!M.live) { M.el.remove(); this.marks.delete(id); }

    this.pops = this.pops.filter(q => {
      q.t += dt; if (q.t >= q.life) { q.el.remove(); return false; }
      const s = this.view.project(q.x, q.y + 3 + q.t * 3, q.z, this.pt), u = q.t / q.life;
      q.el.style.opacity = s.behind ? 0 : Math.min(1, (1 - u) * 3);
      q.el.style.transform = `translate(${s.x.toFixed(1)}px,${s.y.toFixed(1)}px) scale(${u < 0.12 ? 0.7 + (u / 0.12) * 0.3 : 1})`;
      return true;
    });
    if (this.hintT > 0 && (this.hintT -= dt) <= 0) this.el.hint.textContent = '';
    if (this.capT > 0 && (this.capT -= dt) <= 0) this.el.caption.textContent = '';
  }
}
export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

// One-time contextual teaching.
export class Hints {
  constructor(hud) { this.hud = hud; this.seen = new Set(); this.reset(); }
  reset() { this.t = 0; this.cool = 3.5; this.moved = 0; this.banked = false; }
  once(id, text, force = false) {
    if (this.off || this.seen.has(id) || (this.cool > 0 && !force)) return false;
    this.seen.add(id); this.hud.hint(text); this.cool = 6; return true;
  }
  update(dt, g) {
    if (this.off) return;
    this.t += dt; this.cool -= dt;
    const p = g.p, c = g.colony, me = g.self, L = g.L; if (!me || c.phase !== 'forage' || p.down) return;
    const K = a => this.hud.keyFor(a), touch = this.hud.touch;
    this.moved += p.speed * dt;
    if (L.swim) this.once('swim', touch ? 'You are holding your breath. Find bubble vents, and tap Leap to swim up.' : `Hold your breath down here. Tap ${K('leap')} to swim, and seek out bubble vents.`, true);
    if (L.id === 'avenue') this.once('avenue', 'Headlights mean traffic. Cross the lane between cars.', true);
    if (L.id === 'mainframe') this.once('mainframe', 'Current runs along the dark channels. Time your crossing.', true);
    if (this.moved < 10 && this.once('move', touch ? 'Drag on the left to scuttle toward the glinting food.' : 'Follow the glinting food. WASD to scuttle, drag to look around.')) return;
    if (me.carry >= 6 && !this.banked) this.once('bank', 'Carry your haul back to the nest to feed the colony.');
    if (this.banked && this.t > 25) this.once('leap', touch ? 'Tap Leap to jump. Hold it in mid-air to glide.' : `${K('leap')} leaps. Hold it in mid-air to spread your wings and glide.`);
    if (this.t > 45) this.once('climb', 'Walk straight into walls and pots to climb. The best food sits up high.');
    if (this.t > 70) this.once('cam', touch ? 'Drag on the right to look around.' : `Press ${K('cam')} for a higher view of the ground ahead.`);
    if (me.haul < 0 && c.feasts.some(f => f.on && Math.hypot(f.x - p.x, f.z - p.z) < 22)) this.once('feast', `A whole ${WORDS[L.feast]}, worth ${T.feastValue} food. Grab it and drag it home.`);
    if (p.full < 0.3) this.once('hungry', 'You are getting hungry. Eat something or visit the nest.');
  }
  event(e, g) {
    const K = a => this.hud.keyFor(a), touch = this.hud.touch;
    switch (e.type) {
      case 'bank': this.banked = true; break;
      case 'slam': if (Math.hypot(e.x - g.p.x, e.z - g.p.z) < 30) this.once('slam', touch ? 'Danger overhead! Leave the red ring, or Dash clear.' : `Danger overhead! Leave the red ring. ${K('dash')} dashes clear.`, true); break;
      case 'notice': if (e.mine) this.once('hunted', `${cap(WORDS[g.L.hunter])} has spotted you. ${touch ? 'Tap Hiss' : `Press ${K('act')} to hiss`}, or hide under cover.`, true); break;
      case 'grab': this.once('haul', 'Heavy work. Follow the scent trail home. A nestmate will lend a hand.', true); break;
      case 'full': this.hud.hint('You cannot carry any more. Head home to the nest.', 3); break;
      case 'leap': this.seen.add('leap'); break;
      case 'climb': if (g.p.climb && g.p.climb.s.y1 - g.p.y > 6) this.seen.add('climb'); break;
    }
  }
}
const cap = s => s[0].toUpperCase() + s.slice(1);
