// Heads-up display: DOM readouts plus a canvas for markers in the world.
import { T } from './tuning.js';
import { R, FLAG } from './rules.js';
import { chapterInfo } from './road.js';

const $ = id => document.getElementById(id);
export const fmt = n => Math.round(n).toLocaleString('en-US');
const css = c => `rgb(${c.map(v => Math.round(Math.min(1, v * 0.8 + 0.2) * 255)).join(',')})`;

// kind: [label, weight]
const STYLE = {
  near: ['Near miss', 0], close: ['Close call', 1], phase: ['Phased through', 0], smash: ['Smashed', 0], dodge: ['Dodged', 1],
  takedown: ['Takedown', 2], bait: ['Baited', 2], perfect: ['Perfect vanish', 3], feint: ['Feint', 3], rift: ['The other side', 3],
  thread: ['Threaded', 1], ghosted: ['Ghosted through', 2], broke: ['Breakthrough', 2], dent: ['Armor cracked', 1], lost: ['Lost them', 1],
};
const WHO = { n: 'Narrator', d: 'Dispatch', c: 'Patrol radio' };

export class Hud {
  constructor() {
    const ids = ['hud', 'score', 'mult', 'chain', 'chainbar', 'feed', 'chname', 'clock', 'route', 'routemark', 'boss', 'bosspips', 'warn', 'standings', 'hp', 'hplag', 'hpv', 'sp', 'spv', 'splbl', 'dr', 'drlbl', 'pips', 'charges', 'mph', 'gauge', 'state', 'pop', 'poptitle', 'poppts', 'banner', 'bkick', 'btitle', 'bsub', 'hint', 'caption', 'capwho', 'captext', 'podium', 'ptitle', 'plist', 'pnext', 'tape', 'tapetime', 'tapespeed', 't-surge', 't-vanish', 't-brake', 't-count'];
    this.e = Object.fromEntries(ids.map(i => [i, $(i)]));
    this.e.mhp = document.querySelector('.m-hp'); this.e.msp = document.querySelector('.m-sp'); this.e.mdr = document.querySelector('.m-dr');
    this.cv = $('hudc'); this.cx = this.cv.getContext('2d');
    this.cache = {}; this.captions = true; this.hints = true; this.keyFor = a => a;
    this.reset();
  }
  resize(w, h) { const d = Math.min(devicePixelRatio || 1, 2); this.w = w; this.h = h; this.dpr = d; this.cv.width = Math.round(w * d); this.cv.height = Math.round(h * d); }
  reset() {
    this.t = 0; this.shown = 0; this.lag = 100; this.lagT = 0; this.lastHp = 100;
    this.hintT = 0; this.capT = 0; this.popT = 0; this.popW = -1; this.feeds = []; this.warnKey = ''; this.standT = 0; this.count = 0; this.bossKey = '';
    this.e.feed.replaceChildren(); this.e.standings.replaceChildren();
    for (const k of ['hint', 'caption', 'warn']) this.e[k].classList.remove('on');
    this.e.pop.className = ''; this.e.banner.className = ''; this.e.podium.hidden = true; this.e.boss.hidden = true;
    this.e.hud.classList.remove('intro');
    this.cache = {};
    for (const k of Object.keys(this.e.hud.dataset)) delete this.e.hud.dataset[k];
    this.clearCanvas();
  }
  clearCanvas() { this.cx.setTransform(1, 0, 0, 1, 0, 0); this.cx.clearRect(0, 0, this.cv.width, this.cv.height); }

  text(k, v) { if (this.cache[k] !== v) { this.cache[k] = v; this.e[k].textContent = v; } }
  bar(k, v) { v = Math.round(Math.max(0, Math.min(1, v)) * 400) / 400; if (this.cache[k] !== v) { this.cache[k] = v; this.e[k].style.transform = `scaleX(${v})`; } }
  cls(k, c, on) { const key = k + '.' + c; on = !!on; if (this.cache[key] !== on) { this.cache[key] = on; this.e[k].classList.toggle(c, on); } }
  anim(k, c) { const el = this.e[k]; el.classList.remove(c); void el.offsetWidth; el.classList.add(c); }

  pop(title, pts, w = 1, kind = '') {
    if (this.popT > 0 && w < this.popW) return false;
    this.popW = w; this.popT = w >= 2 ? 0.9 : 0.5;
    this.e.poptitle.textContent = title; this.e.poppts.textContent = pts || '';
    this.e.pop.className = kind || (w >= 3 ? 'big' : w <= 1 ? 'small' : '');
    this.anim('pop', 'go');
    return true;
  }
  banner(kick, title, sub = '', d = 3.2, kind = '') {
    this.e.bkick.textContent = kick; this.e.btitle.textContent = title; this.e.bsub.textContent = sub;
    this.e.banner.className = kind; this.e.banner.style.setProperty('--d', d + 's');
    this.anim('banner', 'go');
  }
  feed(label, pts = '', kind = '') {
    const d = document.createElement('div'); d.className = kind; d.textContent = label;
    if (pts !== '') { const b = document.createElement('b'); b.textContent = typeof pts === 'number' ? '+' + fmt(pts) : pts; d.append(b); }
    this.e.feed.prepend(d); this.feeds.unshift({ d, t: 3 });
    while (this.feeds.length > 5) this.feeds.pop().d.remove();
  }
  hint(html, d = 4) { if (!this.hints) return; this.e.hint.innerHTML = html; this.e.hint.classList.add('on'); this.hintT = d; }
  unhint() { this.hintT = 0; this.e.hint.classList.remove('on'); }
  caption(l) {
    if (!this.captions) return;
    this.e.capwho.textContent = WHO[l.who]; this.e.captext.textContent = l.text;
    this.e.caption.classList.toggle('radio', l.who !== 'n'); this.e.caption.classList.add('on');
    this.capT = l.len + 0.5;
  }
  warn(key, title, sub, kind) {
    if (key === this.warnKey) return;
    this.warnKey = key;
    if (!key) { this.e.warn.classList.remove('on'); return; }
    this.e.warn.className = 'on ' + (kind || '');
    this.e.warn.innerHTML = title + (sub ? `<small>${sub}</small>` : '');
  }
  tape(on, g) {
    this.cls('tape', 'on', on);
    if (!on || !g) return;
    const s = 7 + Math.floor(g.time + (g.chapter % 5) * 600), p2 = n => String(n).padStart(2, '0');
    this.text('tapetime', `OCT 31 1986  02:${p2(13 + Math.floor(s / 60) % 47)}:${p2(s % 60)}`);
    this.text('tapespeed', `TARGET ${g.mph()} MPH`);
  }

  handle(g, events) {
    for (const e of events) switch (e.type) {
      case 'style': {
        const [label, w] = STYLE[e.kind] || [e.kind, 0];
        if (w === 0 || !this.pop(label, '+' + fmt(e.pts), w)) this.feed(label, e.pts);
        break;
      }
      case 'mult': this.anim('mult', 'bump'); break;
      case 'refuse': this.anim(e.what === 'surge' ? 'msp' : 'charges', 'nope'); this.anim(e.what === 'surge' ? 't-surge' : 't-vanish', 'nope'); break;
      case 'chapter': {
        const c = chapterInfo(e.chapter), loop = Math.floor(e.chapter / 5);
        this.banner(`Chapter ${e.chapter % 5 + 1} of 5${loop ? ` · Night ${loop + 1}` : ''}`, c.name, c.sub, 3.4, e.chapter % 5 === 4 ? 'red' : '');
        break;
      }
      case 'clear': this.feed(e.clean ? 'Untouched' : 'Stretch cleared', e.pts, 'gold'); this.feed('Presence restored', `+${T.chapterHeal}`, 'mate'); break;
      case 'heat': this.e.podium.hidden = true; this.count = 0; this.banner('Live pack', chapterInfo(e.chapter).name, 'Outscore every ghost on the road', 2.2); break;
      case 'joined': this.feed('Joined a live pack', '', 'mate'); break;
      case 'go': if (g.mode === 'pack') this.banner('', 'Go', '', 1, 'count'); break;
      case 'possess': this.pop('Possessed', 'Unlimited surge · double score', 4); break;
      case 'possessEnd': this.feed('Possession fades'); break;
      case 'feintReady': this.pop('They’re buying it', 'Let go now!', 3, ''); break;
      case 'riftExit': this.feed('Back from the other side', '', 'mate'); break;
      case 'hurt': if (g.p.alive) this.feed(e.cause, `−${Math.round(e.dmg)}`, 'bad'); break;
      case 'busted':
        this.unhint();
        if (g.mode === 'pack') this.banner('', 'Dispersed', 'Re-forming…', 2.2, 'red');
        else this.banner(e.cause, 'Caught', '', 3, 'red');
        break;
      case 'escape': this.unhint(); this.banner(e.ghosted ? 'The fence is untouched' : 'Through the hard way', 'Escaped', '+' + fmt(e.pts), 4, 'red low'); break;
      case 'relic': if (e.mine) this.pop('Relic', '+' + fmt(R.relicScore), 2); else this.feed(`${g.nameOf(e.who)} took a relic`, '', 'gold'); break;
      case 'enfHit': if (e.mine) this.feed('Enforcer hit', R.enforcerHit); break;
      case 'enfKill':
        if (e.mine) this.pop('Enforcer down', '+' + fmt(R.enforcerKill), 4);
        else if (e.helped) this.pop('Enforcer down', `Assist +${fmt(R.enforcerAssist)}`, 3);
        else this.feed(`${g.nameOf(e.who)} broke the Enforcer`, '', 'gold');
        break;
      case 'cover':
        if (e.mine) this.pop('Covered ' + g.nameOf(e.whom), '+' + fmt(R.coverScore), 2);
        else if (e.saved) this.pop('Covered', `${g.nameOf(e.who)} drew them off`, 2);
        else this.feed(`${g.nameOf(e.who)} covered ${g.nameOf(e.whom)}`, '', 'mate');
        break;
      case 'draft': this.feed('Slipstream', '', 'mate'); break;
      case 'enforcer': this.banner('Shared target', 'The Enforcer', 'Break it together', 2.2, 'red'); break;
      case 'heatEnd': this.showPodium(g); break;
    }
  }

  showPodium(g) {
    const rows = g.standings(), i = rows.findIndex(r => r.me);
    this.e.ptitle.textContent = i === 0 ? 'You won' : `${['', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth'][i] || 'Finished'}${i < 6 ? ' place' : ''}`;
    this.e.plist.replaceChildren(...rows.slice(0, 6).map(r => { const li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('b'); a.textContent = r.name; b.textContent = fmt(r.score); if (r.me) li.className = 'me'; li.append(a, b); return li; }));
    this.e.podium.hidden = false; this.unhint();
  }

  update(g, view, dt) {
    const p = g.p, pack = g.mode === 'pack';
    this.t += dt;
    if (this.hintT > 0 && (this.hintT -= dt) <= 0) this.e.hint.classList.remove('on');
    if (this.capT > 0 && (this.capT -= dt) <= 0) this.e.caption.classList.remove('on');
    this.popT -= dt;
    for (const f of this.feeds) { f.t -= dt; if (f.t < 0.4 && !f.out) { f.out = true; f.d.classList.add('out'); } }
    while (this.feeds.length && this.feeds[this.feeds.length - 1].t <= 0) this.feeds.pop().d.remove();

    const total = g.total;
    this.shown = total < this.shown ? total : this.shown + (total - this.shown) * Math.min(1, dt * 12);
    if (total - this.shown < 2) this.shown = total;
    this.text('score', fmt(this.shown));
    this.text('mult', '×' + g.mult * (g.powered ? T.surgeScoreMult : 1));
    this.cls('mult', 'up', g.mult > 1 || g.powered);
    this.text('chain', g.chain > 1 ? `${g.chain} chain` : '');
    this.bar('chainbar', g.chainT / T.chainSec);

    // route or clock
    let prog;
    if (pack) {
      const left = Math.max(0, Math.ceil((R.heatMs - Math.max(0, g.heatMs)) / 1000));
      this.text('chname', g.info.name); this.text('clock', `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`);
      this.cls('clock', 'low', left <= 10); prog = Math.max(0, g.heatMs / R.heatMs);
      if (g.phase === 'count') { const n = Math.ceil(-g.heatMs / 1000); if (n !== this.count && n <= 2 && n > 0) this.banner('', String(n), '', 0.9, 'count'); this.count = n; }
      if (g.phase === 'podium') { if (this.e.podium.hidden) this.showPodium(g); this.text('pnext', `Next heat in ${Math.max(0, Math.ceil((g.w.next - g.now()) / 1000))}s`); }
    } else {
      prog = g.progress;
      this.text('chname', g.info.name); this.text('clock', `${((1 - prog) * g.info.len / 1609).toFixed(1)} mi`); this.cls('clock', 'low', false);
    }
    this.bar('route', prog);
    const left = (Math.min(1, prog) * 100).toFixed(1) + '%';
    if (this.cache.rm !== left) { this.cache.rm = left; this.e.routemark.style.left = left; }

    // presence with a trailing chunk
    if (p.hp < this.lastHp) this.lagT = 0.45;
    this.lastHp = p.hp;
    if (p.hp >= this.lag) this.lag = p.hp; else if ((this.lagT -= dt) <= 0) this.lag = Math.max(p.hp, this.lag - dt * 80);
    this.bar('hp', p.hp / 100); this.bar('hplag', this.lag / 100); this.text('hpv', String(Math.ceil(p.hp)));
    this.cls('mhp', 'low', p.hp < 30 && p.alive);

    const poss = p.possessT > 0, sp = poss ? 1 : p.spirit / T.spiritMax, ready = poss || p.spirit >= T.surgeMinStart;
    this.bar('sp', sp); this.text('spv', poss ? '∞' : p.surge ? 'ON' : ready ? 'RDY' : '');
    this.cls('msp', 'ready', ready && !p.surge); this.cls('msp', 'on', p.surge); this.cls('msp', 'empty', !ready);
    this.bar('dr', poss ? p.possessT / (pack ? R.possessMs / 1000 : T.possessSec) : g.dread / T.dreadMax);
    this.text('drlbl', poss ? 'Possessed' : pack ? 'Pack dread' : 'Dread'); this.cls('mdr', 'on', poss);

    [...this.e.pips.children].forEach((el, i) => {
      const f = Math.floor(Math.max(0, Math.min(1, p.charges - i)) * 40) / 40;
      if (this.cache['pip' + i] !== f) { this.cache['pip' + i] = f; el.firstChild.style.transform = `scaleY(${f})`; el.classList.toggle('full', f >= 1); }
    });
    this.text('mph', String(g.mph())); this.cls('gauge', 'fast', p.surge || p.burst > 10);
    this.text('state', poss ? 'Possessed' : p.riftT > 0 ? 'Other side' : p.vanishT > 0 ? 'Vanished' : p.surge ? 'Supernatural' : p.feintArmed ? 'Release!' : p.brake ? (p.feintCool > 0 ? 'Braking' : 'Feinting…') : p.draft ? 'Slipstream' : p.drift > 0.6 ? 'Drifting' : '');

    // touch mirrors
    if (this.touch) {
      const f = Math.round(sp * 30) / 30; if (this.cache.tf !== f) { this.cache.tf = f; this.e['t-surge'].style.setProperty('--f', f); }
      this.text('t-count', String(Math.floor(p.charges)));
      this.cls('t-surge', 'ready', ready); this.cls('t-surge', 'off', !ready && !p.surge);
      this.cls('t-vanish', 'ready', p.charges >= 1); this.cls('t-vanish', 'off', p.charges < 1);
      this.cls('t-brake', 'armed', p.feintArmed);
    }

    // enforcer
    const E = g.enforcer, boss = !!E && !E.dead;
    if (this.e.boss.hidden === boss) this.e.boss.hidden = !boss;
    if (boss) { const k = E.hp + '/' + E.max; if (k !== this.bossKey) { this.bossKey = k; this.e.bosspips.replaceChildren(...Array.from({ length: E.max }, (_, i) => { const d = document.createElement('i'); if (i >= E.hp) d.className = 'gone'; return d; })); } }

    if (pack && (this.standT -= dt) <= 0) {
      this.standT = 0.3;
      const rows = g.standings();
      if (g.phase === 'podium' && this.cache.pod !== rows.map(r => r.score).join()) { this.cache.pod = rows.map(r => r.score).join(); this.showPodium(g); }
      this.e.standings.replaceChildren(...rows.slice(0, 6).map((r, i) => {
        const li = document.createElement('li'); if (r.me) li.className = 'me';
        const n = document.createElement('em'), dot = document.createElement('i'), nm = document.createElement('span'), sc = document.createElement('b');
        n.textContent = i + 1; n.style.fontStyle = 'normal'; nm.textContent = r.name; sc.textContent = fmt(r.score);
        const m = g.mates.get(r.id); dot.style.background = r.me ? '#ff4a44' : m?.col ? css(m.col) : '#556';
        li.append(n, dot, nm, sc); return li;
      }));
    }
    this.warnings(g);
    this.draw(g, view);
    const D = this.e.hud.dataset, put = (k, v) => { v = String(v); if (D[k] !== v) D[k] = v; };
    put('phase', g.phase); put('mode', g.mode); put('score', total); put('hp', Math.ceil(p.hp)); put('spirit', Math.floor(p.spirit));
    put('charges', Math.floor(p.charges)); put('chapter', g.chapter); put('x', p.x.toFixed(1)); put('mph', g.mph());
    put('takedowns', g.stats.takedowns); put('surges', g.stats.surges); put('vanishes', g.stats.vanishes);
    put('pack', g.mates.size + 1); put('online', g.net ? 1 : 0); put('seed', g.seed);
  }

  warnings(g) {
    const p = g.p, K = this.keyFor;
    if (!p.alive || g.phase !== 'run') return this.warn('');
    if (g.fence && !g.fence.done && g.fence.s - p.s < 650) {
      const now = (g.fence.s - p.s) / Math.max(20, p.v) < T.fenceReachSec + 0.5;
      return this.warn(now ? 'fence2' : 'fence', now ? 'Vanish now!' : 'The last fence', `${K('vanish')} to pass through`, 'red');
    }
    const m = g.blockMeta?.find(m => !m.done && m.s > p.s && m.s - p.s < T.blockWarnM);
    if (m && p.riftT <= 0) return m.sealed ? this.warn('sealed', '▲ Sealed blockade', `${K('vanish')} to vanish through`, 'red') : this.warn('block', '▲ Roadblock ahead', 'Find the gap, surge or vanish');
    const r = g.rifts.find(r => !r.used && r.s - p.s < 320);
    if (r) return this.warn('rift' + r.id, r.x < 0 ? '◀ Rift on the left' : 'Rift on the right ▶', 'Steer in to lose the police', 'red');
    const att = g.cops.find(c => !c.dead && c.state === 'windup');
    if (att) {
      if (att.move === 'ram') return this.warn('ram', '▼ Ram from behind', 'Change lanes', 'red');
      if (att.move === 'side') return this.warn('side' + att.side, att.side < 0 ? '◀ Incoming ram' : 'Incoming ram ▶', `Dodge, ${K('vanish')} or ${K('surge')}`, 'red');
      if (att.move === 'check') return this.warn('check', '▲ Brake check', 'Change lanes', 'red');
      return this.warn('drop', '▲ Mines incoming', 'Find the gap');
    }
    if (g.snares.some(z => !z.done && z.kind === 'flare')) return this.warn('flare', '◎ Flare locked on', 'Leave the circle');
    if (g.mode === 'pack') {
      const c = p.charges >= 1 && g.coverTarget();
      if (c) return this.warn('cover' + c.id, `${esc(c.name)} is hunted`, `${K('vanish')} to cover them`, 'good');
      const rel = g.relics.find(r => !r.got && r.s > p.s && r.s - p.s < 220);
      if (rel) return this.warn('rel', '◆ Relic ahead', '', 'gold');
    }
    if (g.blocks.some(b => b.kind === 'spikes' && !b.hit && b.s > p.s && b.s - p.s < 200)) return this.warn('spikes', '▲ Spike strip', 'Steer around it');
    this.warn('');
  }

  draw(g, view) {
    const c = this.cx, W = this.w, H = this.h, p = g.p;
    this.clearCanvas();
    if (this.hidden || !view || g.phase === 'intro' || g.phase === 'escape' || g.phase === 'busted') return;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const u = Math.max(0.8, Math.min(1.5, H / 720));
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    const label = (s, x, y, col, size = 15) => { c.font = `italic 800 ${Math.round(size * u)}px "Barlow C", sans-serif`; c.lineWidth = 4; c.strokeStyle = '#000c'; c.strokeText(s, x, y); c.fillStyle = col; c.fillText(s, x, y); };
    const P = {};
    const at = (s, x, y) => { view.project(s, x, y, P); return !P.behind && P.x > -0.1 && P.x < 1.1; };

    // threats behind or beside: chevrons along the lower edge
    const baseY = H * (this.touch ? (W < H ? 0.68 : 0.8) : 0.86);
    for (const k of g.cops) {
      if (k.dead || k.state === 'leave') continue;
      const d = k.s - p.s, hot = k.state === 'windup' || k.state === 'strike';
      if (d < 2 && d > -70) {
        const onScreen = d > -3 && at(k.s, k.x, 1) && P.x > 0.03 && P.x < 0.97;
        if (onScreen && !hot) continue;
        const near = 1 - Math.min(1, -d / 70);
        let x = W / 2 + (k.x - p.x) / 10 * W * 0.32, y = baseY;
        if (onScreen) { x = P.x * W; y = Math.min(H * 0.8, P.y * H - 50 * u); }
        x = Math.max(30, Math.min(W - 30, x));
        const s = (hot ? 16 : 9 + near * 5) * u, blink = (this.t * 6) % 1 < 0.5;
        c.fillStyle = hot ? '#ff3b30' : blink ? '#ff4a5a' : '#5a8cff'; c.strokeStyle = '#000'; c.lineWidth = 3;
        c.globalAlpha = hot ? 1 : 0.45 + near * 0.5;
        c.beginPath(); c.moveTo(x, y - s); c.lineTo(x + s, y + s * 0.6); c.lineTo(x, y + s * 0.1); c.lineTo(x - s, y + s * 0.6); c.closePath(); c.stroke(); c.fill();
        if (hot) label('!', x, y - s - 12 * u, '#ff6a5a', 26);
        c.globalAlpha = 1;
      } else if (hot && at(k.s, k.x, k.kind === 'heavy' ? 4.6 : 3.2)) label('!', P.x * W, P.y * H - 10 * u, '#ff6a5a', 30);
    }
    // distant objectives
    const mark = (s, x, y, txt, col) => {
      const d = s - p.s; if (d < 25 || !at(s, x, y)) return;
      const X = P.x * W, Y = Math.max(P.y * H, H * (W < H ? 0.36 : 0.24)), r = 7 * u;
      c.fillStyle = col; c.strokeStyle = '#000'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(X - r, Y - r); c.lineTo(X + r, Y - r); c.lineTo(X, Y + r * 0.4); c.closePath(); c.stroke(); c.fill();
      label(`${txt} ${Math.round(d)}m`, X, Y - 20 * u, col);
    };
    for (const m of g.blockMeta || []) if (!m.done && m.s - p.s < T.blockWarnM) mark(m.s, m.gapX ?? 0, 5, m.sealed ? 'VANISH' : 'GAP', m.sealed ? '#ff5a50' : '#5fe3c0');
    for (const r of g.rifts) if (!r.used && r.s - p.s < 400) mark(r.s, r.x, 10, 'RIFT', '#ff5a70');
    for (const r of g.relics) if (!r.got && r.s - p.s < 300) mark(r.s, r.x, 4.5, 'RELIC', '#ffc35a');
    if (g.fence && !g.fence.done && g.fence.s - p.s < 650) mark(g.fence.s, 0, 6, 'VANISH', '#ff5a50');
    const E = g.enforcer; if (E && !E.dead) mark(E.s, E.x, 5.5, 'ENFORCER', '#8fb8ff');

    // rivals
    const cover = g.mode === 'pack' ? g.coverTarget() : null;
    const placed = [];
    for (const m of [...g.mates.values()].sort((a, b) => (b === cover) - (a === cover) || a.s - b.s)) {
      if (m.s === undefined || m.f & FLAG.DOWN || m.s < p.s - 2 || !at(m.s, m.x, 2.1)) continue;
      const X = P.x * W; let Y = P.y * H;
      for (const [px, py] of placed) if (Math.abs(px - X) < 80 * u && Math.abs(py - Y) < 16 * u) Y = py - 16 * u;
      placed.push([X, Y]);
      if (m === cover) label('◆ ' + m.name.toUpperCase() + ' · HUNTED', X, Y, '#5fe3c0', 14);
      else label(m.name.toUpperCase(), X, Y, m.col ? css(m.col) : '#fff', 14);
    }

    // feint meter beside the car
    if (p.brake && p.feintCool <= 0 && at(p.s, p.x, 2.2)) {
      const X = P.x * W, Y = P.y * H - 20 * u, f = Math.min(1, p.brakeT / T.feintArmSec);
      if (g.chasers().length) {
        c.lineWidth = 6 * u; c.strokeStyle = '#000a'; c.beginPath(); c.arc(X, Y, 16 * u, 0, 7); c.stroke();
        c.lineWidth = 4 * u; c.strokeStyle = p.feintArmed ? '#ff4a44' : '#fff';
        const left = p.feintArmed ? 1 - (p.brakeT - T.feintArmSec) / (T.feintMaxSec - T.feintArmSec) : f;
        c.beginPath(); c.arc(X, Y, 16 * u, -Math.PI / 2, -Math.PI / 2 + left * Math.PI * 2); c.stroke();
      }
    }
  }
}
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
