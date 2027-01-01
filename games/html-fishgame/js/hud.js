// Everything drawn over the 3D view while playing.
import { T } from './tuning.js';
import { ZONES, RARITY, STYLES, SPECIES, GUNS, UPGRADES, costOf, CHAMP_NEED, BOSS_NEED } from './content.js';
import { isFoe, MOVES } from './foes.js';
import { TIDE_MAX } from './tide.js';
import { ICON, GUN_ICON, ROD_ICON, fishIcon } from './icons.js';
import { clamp, sat, wrap, fmt, DEG } from './util.js';
import * as I from './island.js';

export const $ = id => document.getElementById(id);
export const kgText = kg => (kg < 10 ? kg.toFixed(1) : fmt(kg)) + ' kg';
const SHIRTS = ['#ff7a45', '#f2c230', '#2fbf9a', '#5a8ae8', '#c85ad8', '#e84a4a', '#48c0e8'];
export const EMOTES = ['Ahoy!', 'Woohoo!', 'Help!', 'Nice one!'];

// The one thing worth doing next.
export function goalFor(g) {
  const s = g.save;
  if (g.taught === 0) return { text: 'Cast into the water and land a fish' };
  if (g.taught === 1) return { text: g.fighting ? 'Knock that fish out!' : 'Cast again. Stay alert…' };
  if (s.o) { const L = g.lureInfo(s.o); return { text: `Cast into ${ZONES[L.zone].name}${L.zone < 4 ? ' or deeper' : ''} to hook ${L.sp.name}` }; }
  if (s.b && g.champs === 5) return { text: 'Legend of the cove. Fill the catch log!' };
  const boss = g.lureInfo(6);
  if (!s.b && g.champs >= BOSS_NEED) {
    if (!boss.lock) return boss.cost <= s.c ? { text: "Buy Ol' Chompers' lure from Salty Mae", shop: true } : { text: `Save ${fmt(boss.cost)} for Ol' Chompers' lure` };
    const id = g.lv('cast') < 4 ? 'cast' : 'pole', c = costOf(id, g.lv(id)), name = UPGRADES[id].tiers[g.lv(id) + 1][0];
    return c <= s.c ? { text: `Buy the ${name} from Salty Mae`, shop: true } : { text: `Save ${fmt(c)} for the ${name}` };
  }
  for (let n = 5; n >= 1; n--) {
    const L = g.lureInfo(n);
    if (!L.lock && !L.beaten) return L.cost <= s.c ? { text: `Buy ${L.sp.name}'s lure from Salty Mae`, shop: true } : { text: `Save ${fmt(L.cost)} for ${L.sp.name}'s lure` };
  }
  const c = costOf('cast', g.lv('cast'));
  if (c !== null && c <= s.c) return { text: `Buy the ${UPGRADES.cast.tiers[g.lv('cast') + 1][0]} from Salty Mae`, shop: true };
  if (g.lv('pole') < g.lv('cast')) { const pc = costOf('pole', g.lv('pole')); if (pc <= s.c) return { text: `Buy the ${UPGRADES.pole.tiers[g.lv('pole') + 1][0]} from Salty Mae`, shop: true }; }
  if (s.t[0] < 6 && !g.stats.bought && s.u.every(v => !v)) return g.affordable() ? { text: 'Visit Salty Mae for upgrades', shop: true } : { text: 'Catch fish to earn coins for upgrades' };
  for (let z = g.tier; z >= 0; z--) if (!((s.k >> z) & 1) && s.z[z] < CHAMP_NEED) return { text: `Catch ${CHAMP_NEED - s.z[z]} more in ${ZONES[z].name} to draw out its champion` };
  if (c !== null) return { text: `Save ${fmt(c)} for a longer throw to ${ZONES[g.lv('cast') + 1].name}` };
  return { text: `Beat ${BOSS_NEED} champions (${g.champs}/${BOSS_NEED})` };
}

class Bar {
  constructor(fill, lag) { this.fill = fill; this.lag = lag; this.v = 1; this.l = 1; this.wait = 0; }
  set(v, dt, snap) {
    v = sat(v);
    if (snap || v >= this.l) { this.l = v; this.wait = 0; }
    else if (v < this.v - 1e-4) this.wait = T.barLagS;
    else if ((this.wait -= dt) <= 0) this.l = Math.max(v, this.l - dt / T.barDrainS * Math.max(0.3, this.l - v + 0.3));
    this.v = v;
    this.fill.style.transform = `scaleX(${v.toFixed(3)})`; this.lag.style.transform = `scaleX(${this.l.toFixed(3)})`;
  }
}

export class Hud {
  constructor(label) {
    this.label = label; this.opts = { hints: true, captions: false, numbers: true, touch: false };
    this.root = $('hud'); this.cache = {};
    for (const el of document.querySelectorAll('[data-i]')) el.innerHTML = ICON[el.dataset.i] || '';
    const ti = { fire: 'tHook', jump: 'tJump', dash: 'tDash', reload: 'tReload', swap: 'tSwap', aim: 'tAim', next: 'tSwap', frenzy: 'frenzy' };
    for (const k in ti) $('t-' + k).querySelector('i').innerHTML = ICON[ti[k]];
    this.hp = new Bar($('hpfill'), $('hplag')); this.boss = new Bar($('bossfill'), $('bosslag'));
    this.pt = {}; this.reset();
  }
  reset() {
    this.cache = {}; this.tags = new Map(); this.nums = []; this.t = 0; this.shown = null; this.popN = 0; this.popT = 0;
    this.bannerT = 0; this.shoutT = 0; this.cardT = 0; this.hitT = 0; this.capT = 0; this.hurtT = 0; this.idleT = 0; this.snaps = 0; this.misses = 0;
    this.taught = new Set(); this.seenStyles = new Set(); this.queue = []; this.goalT = 0; this.pvT = 0; this.pv = null; this.bossId = null; this.marks = new Map(); this.crewKey = '';
    this.acc = new Map(); this.bubbles = new Map();
    for (const id of ['tags', 'threats', 'toasts', 'crew', 'compassmarks', 'slots']) $(id).replaceChildren();
    for (const id of ['banner', 'shout', 'hitmark', 'hurtdir', 'coinpop']) $(id).className = '';
    $('catchcard').hidden = true; $('caption').hidden = true;
    this.hp.set(1, 0, true);
    delete this.root.dataset.coins;
  }
  // cached DOM writes
  text(id, v) { v = String(v); if (this.cache[id] !== v) { this.cache[id] = v; $(id).textContent = v; } }
  html(id, key, make) { if (this.cache['h' + id] !== key) { this.cache['h' + id] = key; $(id).innerHTML = make(); } }
  show(id, on) { on = !!on; if (this.cache['s' + id] !== on) { this.cache['s' + id] = on; $(id).hidden = !on; } }
  cls(id, c) { if (this.cache['c' + id] !== c) { this.cache['c' + id] = c; $(id).className = c; } }
  data(k, v) { v = String(v); if (this.cache['d' + k] !== v) { this.cache['d' + k] = v; this.root.dataset[k] = v; } }
  width(id, v) { const s = sat(v).toFixed(3); if (this.cache['w' + id] !== s) { this.cache['w' + id] = s; $(id).style.transform = `scaleX(${s})`; } }
  anim(id, c) { const el = $(id); el.className = ''; void el.offsetWidth; el.className = c; }

  // ---- messages
  banner(code, name, sub = '', kind = '', dur = 2.6) {
    if (this.bannerT > 0.6 && kind !== 'fight' && kind !== 'big') { if (this.queue.length < 3) this.queue.push([code, name, sub, kind, dur]); return; }
    $('bcode').textContent = code; $('bname').textContent = name; $('bsub').textContent = sub;
    this.bannerT = dur; this.anim('banner', 'on ' + kind);
  }
  shout(text, kind = '') { $('shout').textContent = text; this.shoutT = 1.1; this.anim('shout', 'on ' + kind); }
  toast(title, sub = '', color = '#ffd76a') {
    const box = $('toasts'), el = document.createElement('div'); el.className = 'toast'; el.style.setProperty('--c', color);
    const b = document.createElement('b'); b.textContent = title; el.append(b);
    if (sub) { const s = document.createElement('span'); s.textContent = sub; el.append(s); }
    box.prepend(el); while (box.children.length > 4) box.lastChild.remove();
    el.life = 4.5;
  }
  caption(text, pan = 0) {
    if (!this.opts.captions) return;
    const el = $('caption'); el.textContent = pan < -0.3 ? `◀ ${text}` : pan > 0.3 ? `${text} ▶` : text; el.hidden = false; this.capT = 2.2;
  }
  card(e) {
    const el = $('catchcard'), r = e.odd ? { name: 'Oddity', color: '#e8c890', mark: '?' } : e.golden ? { name: 'Golden!', color: '#ffd700', mark: '✦' } : RARITY[e.sp.rar];
    el.style.setProperty('--c', r.color);
    $('cart').innerHTML = e.odd ? ICON[e.odd.id] : fishIcon(e.sp);
    $('crar').textContent = `${r.mark} ${r.name}${e.killed ? ' · Knocked out' : ''}${e.first ? ' · NEW!' : e.rec ? ' · Record!' : ''}`;
    $('cname').textContent = e.odd ? e.odd.name : e.sp.name;
    $('cmeta').textContent = e.odd ? 'Fished up' : `${kgText(e.kg)} · ${ZONES[e.sp.zone].name}`;
    $('cblurb').textContent = e.odd ? e.odd.blurb : e.first ? e.sp.blurb : '';
    $('cval').textContent = '+' + fmt(e.value);
    el.hidden = false; el.className = ''; void el.offsetWidth; el.className = 'on r' + (e.golden ? 3 : e.sp?.rar || 0);
    this.cardT = e.first || e.golden || (e.sp?.rar || 0) >= 2 ? 3.4 : 2.4;
  }
  number(x, y, z, text, kind) {
    if (!this.opts.numbers) return;
    if (this.nums.length > 14) this.nums.shift().el.remove();
    const el = document.createElement('div'); el.className = 'num ' + kind; el.textContent = text; $('tags').append(el);
    this.nums.push({ el, x: x + (Math.random() - 0.5) * 0.6, y, z, t: 0, dx: (this.nums.length % 2 ? 1 : -1) * (30 + Math.random() * 40) });
  }

  event(e, g) {
    const f = e.f, mine = f && f.owner === g.me;
    switch (e.type) {
      case 'cast': this.taught.add('cast'); this.idleT = 0; if (e.perfect) this.shout('Perfect cast!', 'good'); break;
      case 'plop': if (e.hot) this.shout('Hot spot!', 'gold'); break;
      case 'bite': this.shout('Bite!', 'bite'); break;
      case 'hook':
        if (e.perfect) this.shout('Perfect hook!', 'gold'); else this.shout('Hooked!', 'good');
        if (e.over > 0) this.toast('This one is strong', 'A better pole from Mae would help.', '#ff8a6a');
        else if (e.heavy) this.toast('Something heavy…', '', '#ffb52e');
        break;
      case 'early': this.shout('Too soon!', 'bad'); break;
      case 'missed': this.misses++; this.shout('Missed it', 'bad'); break;
      case 'gotAway': this.shout('It got away', 'bad'); break;
      case 'snap': this.snaps++; this.shout('Line snapped!', 'bad'); if (this.snaps >= 2 && this.opts.hints) this.toast('Ease off', 'Let go when the line bar fills or the fish surges.', '#ff8a6a'); break;
      case 'cut': if (e.lost) this.shout('Line cut', 'bad'); break;
      case 'yank': this.taught.add('reel'); break;
      case 'caught': this.card(e); if (e.golden) this.shout('Golden catch!', 'gold'); break;
      case 'twitch': if (mine && !f.minion) { this.shout('Uh oh…', 'bad'); $('banner').className = ''; this.bannerT = 0; } break;
      case 'rise':
        if (mine && !f.minion) {
          const sp = SPECIES[f.sp], st = STYLES[sp.style];
          if (f.big) this.banner(sp.boss ? 'Legend of the Abyss' : `Champion of ${ZONES[sp.zone].name}`, sp.name, sp.blurb, 'big', 3);
          else { this.banner(f.c.gentle ? "It's standing up?!" : `${st.name}!`, f.c.gentle ? 'Fight!' : sp.name, this.seenStyles.has(sp.style) && !f.c.gentle ? '' : st.tip, 'fight', 2); this.seenStyles.add(sp.style); }
        }
        break;
      case 'hit': {
        this.hitT = 0.14; this.cls('hitmark', 'on' + (e.crit ? ' crit' : e.armor ? ' armor' : ''));
        // fold rapid fire into fewer numbers
        let a = this.acc.get(f.id); if (!a) this.acc.set(f.id, (a = { v: 0, t: 0, crit: false }));
        a.v += e.dmg; a.crit ||= !!e.crit; a.armor = e.armor; a.x = e.x; a.y = e.y; a.z = e.z;
        if (e.armor && !this.taught.has('armor') && this.opts.hints) { this.taught.add('armor'); this.toast('Armoured!', 'Hit it from the side, or right after it attacks.', '#9fd0ff'); }
        break;
      }
      case 'kill': if (e.mine) { this.hitT = 0.3; this.cls('hitmark', 'on kill'); if (!e.big) this.shout(e.crit ? 'Headshot KO!' : ['KO!', 'Filleted!', 'Sleep tight!', 'Battered!'][g.stats.kills % 4], 'ko'); } break;
      case 'champDown': this.banner(`Champion beaten · ${e.n}/5`, e.sp.name, e.n === BOSS_NEED && e.first ? "Ol' Chompers has noticed you…" : e.first ? 'A new trophy hangs in the Hall of Fins.' : 'Beaten again!', 'win', 3.6); break;
      case 'bossDown': this.banner('Legend landed', "Ol' Chompers is beaten!", 'The whole island will hear about this.', 'win', 5); break;
      case 'raidWarn': this.banner('The tide is turning', 'King Krab approaches!', 'Team up on the home beach.', 'big', 3.5); break;
      case 'raidWon': this.banner('Tide boss beaten', 'King Krab toppled!', `+${fmt(e.value)} coins`, 'win', 3.5); break;
      case 'raidEnd': this.toast(e.won ? 'King Krab was beaten' : 'King Krab scuttled home', e.won ? 'Join in next time for a share.' : '', '#ffb52e'); break;
      case 'champReady': this.toast(`${e.sp.name} is stirring`, 'Mae now sells a lure for it.', '#ffb52e'); break;
      case 'quest': this.toast(`Job done! +${fmt(e.q.pay)}`, e.q.text, '#6ee07a'); break;
      case 'assist': this.toast(`Assist +${fmt(e.value)}`, '', '#7ad8ff'); break;
      case 'saved': this.toast(`${e.name} finished it off`, '', '#7ad8ff'); break;
      case 'helpedUp': this.toast(`Helped ${e.a.name} up`, `+${fmt(e.value)} coins`, '#6ee07a'); break;
      case 'allyDown': if (e.a.human || Math.hypot(e.a.x - g.p.x, e.a.z - g.p.z) < 35) this.toast(`${e.a.name} is down!`, 'Stand beside them to help them up.', '#6ee07a'); break;
      case 'revived': this.shout(`${e.by} picked you up!`, 'good'); break;
      case 'respawn': if (e.lost) this.toast(`Dropped ${fmt(e.lost)} coins`, 'Go back and grab your purse.', '#ffd76a'); this.hp.set(1, 0, true); break;
      case 'purse': this.shout(`Purse recovered! +${fmt(e.n)}`, 'gold'); break;
      case 'cache': this.banner('Stash found', e.c.name, `+${fmt(e.c.v)} coins`, 'win', 2.8); break;
      case 'toast': this.toast(e.text, e.sub, '#ffd76a'); break;
      case 'hurt': if (e.dmg > 0 || g.o.god) { this.hurtT = 0.9; this.hurtA = e.ang; } break;
      case 'perfectDodge': this.shout('Perfect dodge!', 'gold'); break;
      case 'hop': this.shout('Nice hop!', 'good'); break;
      case 'dash': this.taught.add('dash'); break;
      case 'frenzyReady': this.toast('Frenzy ready!', `${this.opts.touch ? 'Tap Frenzy' : `Press ${this.label('frenzy')}`} for 10 s of endless ammo.`, '#ffb52e'); break;
      case 'frenzy': this.banner('', 'Feeding frenzy!', 'Endless ammo. Faster, harder shots.', 'frenzy', 1.6); break;
      case 'frenzyWarn': this.shout('Frenzy fading…', ''); break;
      case 'coin': this.popN += e.n; this.popT = 1.2; $('coinpop').textContent = '+' + fmt(this.popN); this.cls('coinpop', 'on'); break;
      case 'refuse':
        if (e.text) { if (e.why === 'land') this.shout(e.text, 'bad'); else this.toast(e.text, '', '#ff8a6a'); }
        else if (e.why === 'frenzy') { this.anim('frenzymeter', 'nope'); this.cache.cfrenzymeter = 'nope'; this.nopeT = 0.4; }
        else if (e.why === 'nogun') this.shout('Buy that gun from Mae', 'bad');
        break;
      case 'emote': this.bubbles.set(e.a.id, { text: EMOTES[e.k] || EMOTES[0], t: 2.5 }); break;
      case 'summon': if (mine) this.shout('Reinforcements!', 'bad'); break;
      case 'bonk': if (mine) this.shout('Bonk! Stunned', 'good'); break;
    }
  }

  // ---- world-anchored tags
  tag(id, make) {
    let t = this.tags.get(id);
    if (!t) { const el = document.createElement('div'); t = { el, ...make(el) }; $('tags').append(el); this.tags.set(id, t); }
    t.seen = true; return t;
  }
  place(t, view, x, y, z, edge = false) {
    const p = view.project(x, y, z, this.pt), W = view.w, H = view.h;
    let px = p.x, py = p.y, on = p.vis && px > -40 && px < W + 40 && py > -40 && py < H + 40;
    if (!on && edge) {
      const c = view.cam.position, d = view.cam.getWorldDirection(this.dir || (this.dir = c.clone()));
      const rel = wrap(Math.atan2(x - c.x, z - c.z) - Math.atan2(d.x, d.z));
      const hw = (t.el.offsetWidth || 80) / 2 + 10; px = rel > 0 ? hw : W - hw; py = H * 0.3; on = true; t.el.classList.add('edge');
    } else t.el.classList.remove('edge');
    t.el.style.display = on ? '' : 'none';
    if (on) t.el.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px) translate(-50%, -100%)`;
    return on;
  }

  hintFor(g) {
    if (!this.opts.hints || g.p.down) return null;
    const L = g.line, p = g.p, fresh = g.taught < 2 || g.save.t[0] < 4, touch = this.opts.touch;
    if (p.held === 'rod') {
      if (L.st === 'idle') {
        if (g.fish.some(f => f.owner === g.me && f.st === 'twitch')) return ['', 'Something is wrong with that fish…'];
        if (g.fish.some(f => f.owner === g.me && (f.st === 'fly' || f.st === 'flop'))) return fresh ? ['', 'Keep an eye on it…'] : null;
        if ((fresh && !this.taught.has('cast')) || this.idleT > 25) return this.pv && !this.pv.ok ? ['look', 'Face the water'] : ['fire', 'Hold to wind up, release to cast'];
        return null;
      }
      if (L.st === 'charge') return fresh ? ['fire', 'Release to throw'] : null;
      if (L.st === 'wait') return fresh ? ['', 'Wait for the splash…'] : null;
      if (L.st === 'bite') return fresh || this.misses > 1 ? ['fire', 'Hook it!'] : null;
      if (L.st === 'reel') {
        if (g.o.assistReel) return null;
        if (L.ten > 0.8) return ['', 'Let go! The line is about to snap'];
        if (L.mode !== 'calm' && (fresh || this.snaps > 0 || g.save.t[0] < 10)) return [L.side > 0 ? 'left' : 'right', L.mode === 'surge' ? 'Lean against the pull, ease off' : 'It is about to pull. Lean away'];
        if (!L.reeling && L.ten < 0.5 && (fresh || L.t > 4)) return ['fire', 'Hold to reel in'];
      }
      return null;
    }
    const foe = g.fish.find(f => isFoe(f) && f.owner === g.me);
    if (foe) {
      if (foe.c.gentle && g.stats.hits < 3) return ['fire', touch ? 'Drag to aim, hold to shoot' : 'Aim and shoot!'];
      if (!this.taught.has('dash') && g.save.t[1] < 6 && foe.st === 'wind') return ['dash', 'Dodge out of the red!'];
      if (foe.move && MOVES[foe.move]?.wave && foe.st === 'wind' && g.save.t[1] < 15) return ['jump', 'Jump over the shockwave'];
    } else if (g.waves.some(w => w.f.owner === g.me) && g.save.t[1] < 15) return ['jump', 'Jump!'];
    if (!g.fighting && !g.autoDrawn && this.idleT > 12 && g.save.t[0] < 10) return ['swap', 'Back to your rod'];
    if (p.frenzy >= T.frenzyMax && p.frenzyT <= 0 && foe && !touch) return ['frenzy', 'Unleash feeding frenzy'];
    return null;
  }

  update(g, view, dt, net) {
    this.t += dt; this.idleT += dt;
    const p = g.p, L = g.line, gun = p.held === 'gun';

    // coins
    const target = g.shownCoins;
    if (this.shown === null || target < this.shown) this.shown = target;
    else if (target > this.shown) this.shown = Math.min(target, this.shown + Math.max(1, Math.ceil((target - this.shown) * Math.min(1, dt * 10))));
    this.text('coins', fmt(this.shown));
    if (this.popT > 0 && (this.popT -= dt) <= 0) { this.popN = 0; this.cls('coinpop', ''); }

    this.goalT -= dt;
    if (this.goalT <= 0) {
      this.goalT = 0.4; this.goal = goalFor(g);
      this.text('goaltext', this.goal.text); this.cls('goal', this.goal.shop ? 'shop' : '');
      this.show('shopready', !this.goal.shop && g.taught >= 2 && g.affordable());
    }
    const q = g.quest; this.text('questtext', `${q.text} (${q.have}/${q.need})`); this.text('questpay', '+' + fmt(q.pay)); this.width('questfill', q.have / q.need);

    // vitals
    const hk = p.hp / g.st.maxHp; this.hp.set(hk, dt); this.text('hptext', Math.ceil(p.hp));
    this.cls('vitals', hk < 0.35 ? 'low' : '');
    this.width('dashfill', 1 - p.dashCd / T.dashCooldownS); this.cls('dashmeter', p.dashCd > 0 ? 'cool' : '');
    const fz = p.frenzyT > 0, ready = p.frenzy >= T.frenzyMax && !fz;
    this.width('frenzyfill', fz ? p.frenzyT / T.frenzyS : p.frenzy / T.frenzyMax);
    this.nopeT = (this.nopeT || 0) - dt;
    if (this.nopeT <= 0) this.cls('frenzymeter', fz ? (p.frenzyT < T.frenzyWarnS ? 'live warn' : 'live') : ready ? 'ready' : '');
    this.text('frenzytext', fz ? 'FRENZY!' : ready ? 'Frenzy ready' : 'Frenzy');

    // weapon
    const G = g.gun, ammo = p.ammo[p.gun];
    this.html('wicon', gun ? 'g' + p.gun : 'rod', () => (gun ? GUN_ICON[p.gun] : ROD_ICON));
    this.text('wname', gun ? G.name : UPGRADES.pole.tiers[g.lv('pole')][0]);
    if (gun) { this.text('ammonow', fz ? '∞' : ammo); this.text('ammomax', p.reloadT > 0 ? 'Reloading' : fz ? '' : '/ ' + G.mag); }
    else { this.text('ammonow', g.st.castM + ' m'); this.text('ammomax', g.save.o ? 'Lure on' : UPGRADES.bait.tiers[g.lv('bait')][0]); }
    this.cls('weapon', gun ? (ammo <= G.mag * 0.25 && !fz ? 'gun low' : 'gun') : 'rod');
    this.html('slots', `${g.save.g}:${p.gun}:${p.held}:${this.opts.touch}`, () => `<span class="${gun ? '' : 'on'}"><kbd>1</kbd>Rod</span>` + GUNS.map((x, i) => (g.owns(i) ? `<span class="${gun && p.gun === i ? 'on' : ''}"><kbd>${i + 2}</kbd>${x.name}</span>` : '')).join(''));

    // crosshair
    this.cls('cross', p.down ? 'off' : gun ? (p.aiming > 0.6 && !G.spinS ? 'gun ads' : 'gun') : L.st === 'idle' ? 'rod' : 'rod dim');
    if (gun) {
      const gap = 5 + ((G.spread + p.bloom) * DEG / (view.cam.fov * DEG)) * view.h;
      $('cross').style.setProperty('--gap', gap.toFixed(1) + 'px');
    }
    const ring = gun ? (p.reloadT > 0 ? 1 - p.reloadT / G.reloadS : G.spinS && p.spin > 0 && p.spin < 1 ? p.spin : 0) : 0;
    const rs = ring ? String(Math.round(100 - ring * 100)) : '';
    if (this.cache.ring !== rs) { this.cache.ring = rs; const r = $('reloadring'); r.style.display = rs ? 'block' : 'none'; r.firstChild.style.strokeDashoffset = rs || 100; }
    if (this.hitT > 0 && (this.hitT -= dt) <= 0) this.cls('hitmark', '');
    if (this.hurtT > 0) { this.hurtT -= dt; const h = $('hurtdir'); h.style.opacity = sat(this.hurtT * 1.5); h.style.transform = `translate(-50%,-50%) rotate(${-wrap(this.hurtA - p.yaw)}rad)`; }
    else if (this.hurtT !== -1) { this.hurtT = -1; $('hurtdir').style.opacity = '0'; }

    // fishing panels
    this.show('castbox', L.st === 'charge' && L.pv);
    if (L.st === 'charge' && L.pv) {
      const pv = L.pv, Z = ZONES[pv.zone];
      this.text('castzone', pv.ok ? (pv.hot ? '★ Hot spot · ' : '') + Z.name : 'No water');
      this.text('castdist', Math.round(pv.dist) + ' m');
      this.width('castfill', L.charge);
      $('castbox').style.setProperty('--c', pv.ok ? (pv.hot ? '#ffd24a' : Z.color) : '#ff5a4a');
      this.cls('castbox', L.charge >= T.castPerfectK ? 'full' : '');
      this.text('castnote', !pv.ok ? 'Turn toward the sea' : pv.capped ? `A better bobber would reach ${ZONES[pv.zone + 1].name}` : pv.zone > g.lv('pole') ? 'Heavy fish for your pole' : L.charge >= T.castPerfectK ? 'Perfect! Release' : '');
    }
    this.pvT -= dt;
    if (this.pvT <= 0 && !gun && L.st === 'idle') { this.pvT = 0.2; this.pv = g.preview(g.st.castM); }
    let zt = '', zc = '';
    if (!gun && !p.down) {
      if (L.st === 'idle' && this.pv?.ok) { zt = ZONES[this.pv.zone].name + (this.pv.hot ? ' ★' : ''); zc = ZONES[this.pv.zone].color; }
      else if (L.st === 'wait' || L.st === 'fly') { zt = (L.hot ? '★ ' : '') + ZONES[L.zone].name + (L.st === 'wait' ? ' · waiting' + '.'.repeat(1 + (Math.floor(this.t * 2) % 3)) : ''); zc = ZONES[L.zone].color; }
    }
    this.text('zonetag', zt); if (zc && this.cache.zc !== zc) { this.cache.zc = zc; $('zonetag').style.setProperty('--c', zc); }

    this.show('reelbox', L.st === 'reel');
    if (L.st === 'reel') {
      this.width('progfill', L.prog); $('progfish').style.left = (sat(L.prog) * 100).toFixed(1) + '%';
      this.width('tenfill', L.ten);
      const danger = L.ten > 0.75;
      this.cls('reelbox', `${L.mode} ${L.side > 0 ? 'right' : 'left'}${danger ? ' danger' : ''}${L.against ? ' good' : ''}`);
      this.text('pulltext', L.ten >= 1 ? 'SNAPPING!' : L.mode === 'warn' ? (L.side > 0 ? 'Pulling right…' : 'Pulling left…') : L.mode === 'surge' ? (L.against ? 'Holding firm!' : danger ? 'Let go!' : 'It surges!') : danger ? 'Ease off!' : L.reeling ? 'Reeling…' : 'Reel!');
    }

    if (this.opts.touch) this.touch(g, ready);
    // prompts
    const n = g.near();
    this.show('prompt', n); if (n) this.text('prompttext', n.kind === 'revive' ? `Stay close to help ${n.a.name} up` : n.text);
    const h = n ? null : this.hintFor(g);
    this.show('hint', h);
    if (h) { this.show('hintkey', h[0]); if (h[0]) this.text('hintkey', this.opts.touch && h[0] === 'fire' ? $('t-fire').querySelector('span').textContent : this.label(h[0])); this.text('hinttext', h[1]); }

    // boss bar
    const B = g.bossFoe;
    this.show('boss', B);
    if (B) {
      const sp = SPECIES[B.sp];
      this.text('bossname', sp.name);
      this.text('bosssub', B.raid ? `${Math.ceil(B.left || 0)} s` : sp.boss ? 'Legend' : B.hp < B.maxHp / 2 ? 'Enraged' : 'Champion');
      this.boss.set(B.hp / B.maxHp, dt, this.bossId !== B.id); this.bossId = B.id;
    }

    // tide and net
    const w = g.tideView;
    this.text('net', net);
    this.text('tidetext', g.raid ? (g.raid.live ? 'King Krab!' : `King Krab in ${Math.ceil(g.raid.eta || 0)}`) : 'Tide');
    this.width('tidefill', g.raid ? 1 : w.tide / TIDE_MAX); this.cls('tide', g.raid ? 'raid' : w.tide > TIDE_MAX * 0.75 ? 'high' : '');

    // downed
    this.show('downed', p.down);
    if (p.down) {
      const coop = [...g.allies.values()].some(a => !a.down && a.revives !== false);
      this.text('downtext', `${p.cause} got the better of you.${coop ? ' A friend can pick you up.' : ''}`);
      this.width('downfill', p.revive > 0 ? p.revive : 1 - p.downT / (coop ? T.downCoopS : T.downS));
      this.cls('downed', p.revive > 0 ? 'help' : '');
    }

    this.crew(g); this.compass(g); this.world(g, view, dt);

    // timers
    if (this.bannerT > 0) { this.bannerT -= dt; if (this.bannerT <= 0) { $('banner').className = ''; const nx = this.queue.shift(); if (nx) this.banner(...nx); } }
    if (this.shoutT > 0 && (this.shoutT -= dt) <= 0) $('shout').className = '';
    if (this.cardT > 0 && (this.cardT -= dt) <= 0) $('catchcard').hidden = true;
    if (this.capT > 0 && (this.capT -= dt) <= 0) $('caption').hidden = true;
    for (const el of [...$('toasts').children]) { el.life -= dt; if (el.life < 0.4) el.classList.add('out'); if (el.life <= 0) el.remove(); }

    // machine-readable mirror
    this.data('coins', g.save.c); this.data('shown', this.shown); this.data('hp', Math.ceil(p.hp)); this.data('maxhp', g.st.maxHp);
    this.data('held', p.held); this.data('gun', p.gun); this.data('ammo', ammo); this.data('mag', G.mag); this.data('line', L.st);
    this.data('x', p.x.toFixed(1)); this.data('z', p.z.toFixed(1)); this.data('catches', g.stats.catches); this.data('kills', g.stats.kills);
    this.data('casts', g.stats.casts); this.data('bought', g.stats.bought); this.data('score', g.stats.score); this.data('foes', g.foes().length);
    this.data('boss', B ? SPECIES[B.sp].id : ''); this.data('down', p.down ? 1 : 0); this.data('allies', g.allies.size); this.data('champs', g.champs);
    this.data('fight', g.fighting ? 1 : 0);
  }

  crew(g) {
    const list = [...g.allies.values()];
    const key = list.map(a => a.id + a.name + (a.look || 0)).join('|');
    if (key !== this.crewKey) {
      this.crewKey = key;
      $('crew').replaceChildren(...list.map(a => { const r = document.createElement('div'), i = document.createElement('i'), s = document.createElement('span'), b = document.createElement('u'); r.className = 'mate'; i.style.background = SHIRTS[(a.look || 0) % 7]; s.textContent = a.name; r.append(i, s, b); return r; }));
    }
    list.forEach((a, i) => { const r = $('crew').children[i]; if (!r) return; const c = 'mate' + (a.down ? ' down' : a.human ? ' human' : ''); if (r.className !== c) r.className = c; r.lastChild.style.setProperty('--k', sat(a.hp / (a.maxHp || 100)).toFixed(2)); });
  }

  compass(g) {
    const p = g.p, want = [];
    want.push(['lh', I.LIGHTHOUSE.x, I.LIGHTHOUSE.z, 'poi', '▲']);
    want.push(['hot', g.hot.x, g.hot.z, 'hot', '★']);
    if (g.raid) want.push(['raid', g.raid.x, g.raid.z, 'raid', '♛']);
    const purse = g.drops.find(d => d.kind === 'purse'); if (purse) want.push(['purse', purse.x, purse.z, 'purse', '$']);
    for (const a of g.allies.values()) want.push([a.id, a.x, a.z, a.down ? 'mate down' : 'mate', a.down ? '+' : '●', SHIRTS[(a.look || 0) % 7]]);
    want.push(['shop', I.SHOP.x, I.SHOP.z, 'shop', this.goal?.shop ? '$ Mae' : 'Mae']);
    const seen = new Set();
    for (const [id, x, z, c, t, col] of want) {
      seen.add(id); let m = this.marks.get(id);
      if (!m) { m = document.createElement('span'); $('compassmarks').append(m); this.marks.set(id, m); }
      if (m.className !== c) m.className = c; if (m.textContent !== t) m.textContent = t; if (col) m.style.color = a2c(c, col);
      const rel = wrap(Math.atan2(x - p.x, z - p.z) - p.yaw), u = clamp(-rel / 1.6, -1, 1);
      m.style.left = (50 + u * 46).toFixed(1) + '%'; m.style.opacity = Math.abs(rel) > 1.6 ? 0.45 : 1;
    }
    for (const [id, m] of this.marks) if (!seen.has(id)) { m.remove(); this.marks.delete(id); }
  }

  world(g, view, dt) {
    const p = g.p, L = g.line;
    for (const t of this.tags.values()) t.seen = false;
    // bite marker
    if (L.st === 'bite') { const t = this.tag('bite', el => { el.className = 'wt bite'; el.textContent = '!'; return {}; }); this.place(t, view, L.x, 1.2 + L.dist * 0.03, L.z, true); }
    for (const f of g.fish) {
      const d = Math.hypot(f.x - p.x, f.z - p.z);
      if (f.owner === g.me && !f.minion && (f.st === 'flop' || f.st === 'twitch') && !f.odd) {
        const t = this.tag('q' + f.id, el => { el.className = 'wt'; return {}; });
        const c = f.st === 'twitch' ? 'wt alarm' : 'wt wonder'; if (t.el.className.replace(' edge', '') !== c) { t.el.className = c; t.el.textContent = f.st === 'twitch' ? '!!' : '?'; }
        this.place(t, view, f.x, f.y + 0.9 + f.h * 0.4, f.z, true);
      } else if (isFoe(f) && !f.big && d < 45 && (f.owner === g.me || f.hp < f.maxHp || d < 20)) {
        const t = this.tag('f' + f.id, el => {
          el.className = 'wt foe' + (f.owner === g.me ? '' : ' other');
          const b = document.createElement('b'); b.textContent = SPECIES[f.sp].name;
          const bar = document.createElement('div'); bar.className = 'bar'; const lag = document.createElement('i'), fill = document.createElement('i'); lag.className = 'lag'; fill.className = 'fill'; bar.append(lag, fill); el.append(b, bar);
          return { bar: new Bar(fill, lag) };
        });
        if (this.place(t, view, f.x, f.y + f.h + 0.35, f.z)) t.bar.set(f.hp / f.maxHp, dt);
      }
    }
    for (const [id, b] of this.bubbles) if ((b.t -= dt) <= 0) this.bubbles.delete(id);
    for (const a of g.allies.values()) {
      const d = Math.hypot(a.x - p.x, a.z - p.z); if (d > (a.human || a.down ? 90 : 28)) continue;
      const t = this.tag('a' + a.id, el => { el.className = 'wt mate'; const e = document.createElement('em'), s = document.createElement('span'); el.append(e, s); return { e, s }; });
      const bub = this.bubbles.get(a.id)?.text || '';
      if (t.e.textContent !== bub) t.e.textContent = bub;
      const txt = a.down ? `+ ${a.name} · ${Math.round(d)} m` : a.name; if (t.s.textContent !== txt) t.s.textContent = txt;
      t.el.classList.toggle('down', !!a.down);
      this.place(t, view, a.x, a.y + (a.down ? 1.2 : 2.25), a.z, a.down);
    }
    const mk = (id, x, y, z, c, txt, edge) => { const t = this.tag(id, el => { el.className = 'wt mark ' + c; return {}; }); if (t.el.textContent !== txt) t.el.textContent = txt; this.place(t, view, x, y, z, edge); };
    const sd = Math.hypot(I.SHOP.x - p.x, I.SHOP.z - p.z);
    if (this.goal?.shop && sd > 7 && !g.fighting) mk('shop', I.SHOP.x, 6.4, I.SHOP.z, 'shop', `$ Salty Mae · ${Math.round(sd)} m`, true);
    const purse = g.drops.find(d => d.kind === 'purse');
    if (purse) mk('purse', purse.x, purse.y + 1.4, purse.z, 'purse', `$ ${fmt(purse.n)} · ${Math.round(Math.hypot(purse.x - p.x, purse.z - p.z))} m`, true);
    if (g.raid) { const d = Math.hypot(g.raid.x - p.x, g.raid.z - p.z); if (d > 25 || !g.raid.live) mk('raid', g.raid.x, g.raid.y + 5, g.raid.z, 'raid', `♛ King Krab · ${Math.round(d)} m`, true); }
    if (this.opts.hints && g.taught >= 2 && !g.fighting && L.st === 'idle' && p.held === 'rod') { const d = Math.hypot(g.hot.x - p.x, g.hot.z - p.z); if (d < g.st.castM + 25) mk('hot', g.hot.x, 2.5, g.hot.z, 'hot', '★ Hot spot', false); }
    for (const [id, t] of this.tags) if (!t.seen) { t.el.remove(); this.tags.delete(id); }

    // damage numbers
    for (const [id, a] of this.acc) {
      a.t -= dt;
      if (a.v > 0 && a.t <= 0) { this.number(a.x, a.y + 0.2, a.z, Math.round(a.v) + (a.crit ? '!' : ''), a.armor ? 'armor' : a.crit ? 'crit' : ''); a.v = 0; a.crit = false; a.t = 0.16; }
      else if (a.t < -1) this.acc.delete(id);
    }
    this.nums = this.nums.filter(n => {
      n.t += dt; if (n.t > 0.75) { n.el.remove(); return false; }
      const q = view.project(n.x, n.y, n.z, this.pt); n.el.style.display = q.vis ? '' : 'none';
      const s = n.t < 0.1 ? 1.5 - n.t * 5 : 1;
      n.el.style.transform = `translate(${(q.x + n.dx * (0.5 + n.t)).toFixed(1)}px, ${(q.y - n.t * 70).toFixed(1)}px) translate(-50%,-50%) scale(${s.toFixed(2)})`;
      n.el.style.opacity = sat((0.75 - n.t) * 4); return true;
    });

    // off-screen threats
    const box = $('threats'); let k = 0;
    for (const f of g.hittable()) {
      if (f.tgt !== g.me && !f.raid && f.owner !== g.me) continue;
      const rel = wrap(Math.atan2(f.x - p.x, f.z - p.z) - p.yaw), d = Math.hypot(f.x - p.x, f.z - p.z);
      if (Math.abs(rel) < 0.75 || d > 40 || k > 5) continue;
      let el = box.children[k]; if (!el) { el = document.createElement('i'); box.append(el); }
      el.style.display = ''; el.style.transform = `rotate(${(-rel).toFixed(3)}rad)`; el.className = f.st === 'wind' ? 'wind' : ''; k++;
    }
    for (; k < box.children.length; k++) box.children[k].style.display = 'none';
  }

  touch(g, ready) {
    const p = g.p, L = g.line, gun = p.held === 'gun', reeling = L.st === 'reel';
    const lab = p.down ? 'Get up' : gun ? 'Fire' : { idle: 'Cast', charge: 'Throw', fly: '…', wait: 'Wait', bite: 'Hook!', reel: 'Reel', yank: '…' }[L.st];
    const key = lab + gun;
    if (this.cache.tlab !== key) { this.cache.tlab = key; const b = $('t-fire'); b.querySelector('span').textContent = lab; b.querySelector('i').innerHTML = gun ? ICON.tFire : ICON.tHook; b.dataset.mode = gun ? 'gun' : L.st; }
    this.show('t-jump', !reeling); this.show('t-dash', !reeling && (gun || L.st === 'idle'));
    this.show('t-reload', gun || (L.st !== 'idle' && L.st !== 'yank'));
    const rl = gun ? 'Reload' : 'Cut'; if (this.cache.rl !== rl) { this.cache.rl = rl; $('t-reload').querySelector('span').textContent = rl; }
    const sw = gun ? 'Rod' : 'Gun'; if (this.cache.sw !== sw) { this.cache.sw = sw; $('t-swap').querySelector('span').textContent = sw; }
    this.show('t-aim', gun); this.show('t-next', gun && (g.save.g & (g.save.g - 1)) !== 0); this.show('t-frenzy', ready);
    this.show('t-swap', !reeling);
    $('t-dash').classList.toggle('cool', p.dashCd > 0);
  }
}
const a2c = (c, col) => (c.includes('down') ? '' : col);
