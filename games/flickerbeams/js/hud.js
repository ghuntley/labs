// DOM heads-up display. Writes only what changed.
import { T, ENEMIES } from './tuning.js';
import { world, REGIONS, keysIn } from './world.js';
import { HINTS, BOSS_LINES, WHISPERS, OBJECTIVES } from './story.js';
import { LOOKS_P } from './gfx/models.js';

export const $ = id => document.getElementById(id);
const PROMPTS = { npc: 'Listen', forge: 'Tinker', memory: 'Remember', switch: 'Throw switch', pad: 'Waylamp', gate: 'Inspect seal' };
export const fmt = n => Math.round(n).toLocaleString('en-US');

export class Hud {
  constructor(label) {
    this.label = label; // action -> key label
    this.root = $('hud'); this.cache = {}; this.tags = new Map(); this.pops = [];
    this.opts = { hints: true, captions: false };
    this.reset();
  }
  reset() {
    this.cache = {}; this.shown = 0; this.hintT = 0; this.hintQ = []; this.capT = 0; this.lag = 1; this.lagWait = 0; this.goalT = 0; this.bossId = 0; this.timers = [];
    for (const t of this.tags.values()) t.remove(); this.tags.clear();
    for (const p of this.pops) p.el.remove(); this.pops = [];
    for (const id of ['toasts', 'allies', 'hp', 'dash', 'kits', 'ammo']) $(id).replaceChildren();
    for (const id of ['hint', 'prompt', 'caption', 'downed', 'boss']) $(id).hidden = true;
    $('banner').className = ''; $('shout').className = ''; this.root.classList.remove('bossy');
    for (const k of Object.keys(this.root.dataset)) delete this.root.dataset[k];
    this.taught ||= new Set(); this.hintId = null; this.bf = 1;
  }
  set(k, v, fn) { if (this.cache[k] !== v) { const o = this.cache[k]; this.cache[k] = v; fn(v, o); } }
  text(id, v) { this.set('t' + id, v, () => { $(id).textContent = v; }); }
  show(id, v) { this.set('h' + id, !!v, () => { $(id).hidden = !v; }); }
  data(k, v) { this.set('d' + k, String(v), s => { this.root.dataset[k] = s; }); }
  anim(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
  later(s, fn) { this.timers.push({ s, fn }); }
  pips(id, n, max, fn) {
    const el = $(id);
    while (el.children.length < max) el.append(document.createElement('i'));
    while (el.children.length > max) el.lastChild.remove();
    [...el.children].forEach((c, i) => fn(c, i < n, i));
  }

  toast(head, body = '', color) {
    const box = $('toasts'), d = document.createElement('div'); d.className = 'toast';
    if (color) d.style.setProperty('--c', color);
    const b = document.createElement('b'); b.textContent = head; d.append(b);
    if (body) { const s = document.createElement('span'); s.textContent = body; d.append(s); }
    box.append(d); while (box.children.length > 3) box.firstChild.remove();
    this.later(3.4, () => d.remove());
  }
  banner(code, name, sub, boss = false) {
    $('bcode').textContent = code; $('bname').textContent = name; $('bsub').textContent = sub;
    const b = $('banner'); b.className = boss ? 'boss' : ''; this.anim(b, 'on');
    const id = (this.bannerId = (this.bannerId || 0) + 1); this.later(4.3, () => { if (id === this.bannerId) b.className = ''; });
  }
  shout(text, soft = false) {
    const s = $('shout'); s.textContent = text; s.className = soft ? 'soft' : ''; this.anim(s, 'on');
    const id = (this.shoutId = (this.shoutId || 0) + 1); this.later(soft ? 3.7 : 1.6, () => { if (id === this.shoutId) s.className = ''; });
  }
  region(r) { const R = REGIONS[r], w = WHISPERS[r]; this.banner(`${R.code} // ${R.sub}`, R.name, w ? w[1] : 'Somewhere above, a lamp is still lit.'); }
  hint(id, force = false) {
    if (!this.opts.hints || !HINTS[id] || (this.taught.has(id) && !force)) return;
    this.taught.add(id);
    if (this.hintT > 0 && !['move', 'dash', 'slash', 'shoot', 'court'].includes(id)) { if (!this.hintQ.includes(id)) this.hintQ.push(id); return; }
    this.showHint(id);
  }
  showHint(id) {
    const [k, text] = HINTS[id], key = k ? this.label(k.slice(1, -1)) : '';
    $('hintkey').textContent = key; $('hinttext').textContent = text; $('hint').hidden = false; $('hint').dataset.id = id;
    this.anim($('hint'), 'in');
    this.hintT = 3.5 + text.length * 0.05; this.hintId = id;
  }
  done(id) { if (this.hintId === id && this.hintT > 1.2) this.hintT = 1.2; this.taught.add(id); }
  caption(text, pan = 0) {
    if (!this.opts.captions || !text) return;
    $('caption').textContent = pan < -0.25 ? `◂ ${text}` : pan > 0.25 ? `${text} ▸` : text; $('caption').hidden = false; this.capT = 2.2;
  }
  pop(x, y, z, text, big = false) {
    if (this.pops.length > 8) this.pops.shift().el.remove();
    const el = document.createElement('div'); el.className = 'tag pop' + (big ? ' big' : ''); el.textContent = text; $('tags').append(el);
    this.pops.push({ el, x, y, z, t: 0 });
  }

  handle(g, events) {
    for (const e of events) switch (e.type) {
      case 'hint': if (!(e.id !== 'dash2' && e.id !== 'court' && g.save.clr & 1) && !(e.id === 'court' && g.save.bosses)) this.hint(e.id, e.id !== 'dash2'); break;
      case 'region': this.region(e.r); break;
      case 'dash': if (g.p.crossing) this.done('dash'); if (e.chain) this.done('chain'); if (g.stats.dashes === 14) this.hint('chain'); break;
      case 'slash': if (g.stats.slashes > 3) this.done('slash'); break;
      case 'shoot': this.done('shoot'); break;
      case 'refuse': { const id = { dash: 'dash', ammo: 'ammo', nogun: 'gunrow', kits: 'kits', full: 'kits', burst: 'chorus', swap: 'gunrow' }[e.what]; if (id) this.anim($(id), 'nope'); break; }
      case 'empty': this.hint('empty'); break;
      case 'blocked': if (!e.shot) this.hint('shield'); break;
      case 'perfect': this.pop(e.x, 3, e.z, 'PHASED', true); this.hint('perfect'); break;
      case 'hurt': if (g.p.hp <= 2 && g.p.hp > 0 && g.p.kits > 0) this.hint('heal', !this.taught.has('healed')); break;
      case 'heal': this.taught.add('healed'); this.done('heal'); break;
      case 'score': if (e.n >= 100) this.pop(e.x, 2.4, e.z, '+' + e.n); break;
      case 'gun': this.toast('Spark sidearm', 'Light, quick, and hungry. Cut to recharge.', '#ffcf70'); break;
      case 'cache': this.toast(`+${e.n} filament`, 'Spend it with the Tinker at any waylamp.'); if (g.wallet >= 3) this.hint('forge'); break;
      case 'swap': this.anim($('gunrow'), 'bump'); break;
      case 'rest': if (e.healed) this.toast(world.pads[e.id].name, 'Light and cells restored', '#80d8ff'); break;
      case 'r:key': { const k = world.keys[e.id], n = keysIn(g.R.prog.keys, k.reg); this.toast(`Relay sigil ${n}/3`, n === 2 ? 'The warden’s gate is open' : n > 2 ? 'Every sigil on this shore is yours' : 'One more opens the warden’s gate', '#62e6e0'); break; }
      case 'r:switch': this.toast('Bridge raised', '', '#5dffa0'); break;
      case 'r:encStart': {
        const en = world.encs[e.id];
        if (en.boss && (e.mine || g.inEnc(en, -2))) { const d = ENEMIES[en.boss]; this.shout(BOSS_LINES[en.boss].intro); this.later(1.3, () => this.banner('WARNING // CARRIER HOSTILE', d.name, d.title, true)); }
        break;
      }
      case 'r:phase': if (g.boss) this.shout(BOSS_LINES[e.k].phase[e.ph] || ''); break;
      case 'r:stagger': if (e.near) this.pop(e.x, 7, e.z, 'STAGGERED', true); break;
      case 'r:eclipse': this.toast('Eclipse', 'Stand in the light', '#ffcf70'); break;
      case 'r:kill': if (ENEMIES[e.k].boss !== undefined && e.near) { const L = BOSS_LINES[e.k]; this.later(1.2, () => this.shout(L.death, true)); } break;
      case 'r:encClear': if (e.here) {
        const en = world.encs[e.id];
        if (en.boss === 'harbour') this.later(4.5, () => { this.toast('West relay relit', 'Prism sidearm acquired: a wide, close burst', '#ffcf70'); this.hint('swap'); });
        else if (en.boss === 'reel') this.later(4.5, () => { this.toast('East relay relit', 'Lance sidearm acquired: pierces everything in line', '#ffcf70'); this.hint('swap'); });
        else if (!en.boss) this.toast(e.flawless ? 'Untouched' : 'Signal cleared', [e.reward ? `+${e.reward} filament` : '', e.flawless ? 'Flawless bonus' : ''].filter(Boolean).join(' · '));
        if (en.boss && en.boss !== 'queen' && (g.R.prog.bosses & 3) === 3) this.later(7, () => this.toast('The north stair is open', 'Return to the Lantern Court', '#ff3b30'));
      } break;
      case 'r:chorusReady': this.hint('burst'); break;
      case 'r:chorus': if (e.near) this.done('burst'); break;
      case 'revived': this.toast('Relit', `${e.by} brought you back`, '#5dffa0'); break;
      case 'echoUp': this.toast('Sister relit', '+300', '#5dffa0'); break;
      case 'r:revived': if (e.mine) this.toast('Sister relit', '+300', '#5dffa0'); break;
      case 'echoDown': this.hint('revive'); break;
      case 'dead': case 'downed': this.cause = e.by; break;
    }
  }

  update(g, view, dt, net) {
    const p = g.p;
    if (this.timers.length) { for (const t of this.timers) t.s -= dt; const due = this.timers.filter(t => t.s <= 0); if (due.length) { this.timers = this.timers.filter(t => t.s > 0); due.forEach(t => t.fn()); } }

    // vitals
    this.set('look', view.look || 0, l => { $('vitals').style.setProperty('--c', LOOKS_P[l].glowHex); });
    this.set('hp', p.hp * 100 + g.maxHp, (v, o) => {
      const was = o === undefined ? p.hp : Math.floor(o / 100);
      this.pips('hp', p.hp, g.maxHp, (c, on, i) => { c.className = on ? '' : 'off'; if (!on && i < was) this.anim(c, 'lost'); else if (on && i >= was) this.anim(c, 'gain'); });
      $('hp').classList.toggle('low', p.hp === 1);
    });
    this.set('dash', Math.floor(p.dash * 8) + g.maxDash * 100, () => this.pips('dash', 0, g.maxDash, (c, _, i) => {
      const f = Math.max(0, Math.min(1, p.dash - i)); if (!c.firstChild) c.append(document.createElement('b'));
      c.firstChild.style.transform = `scaleX(${f})`; c.className = f < 1 ? 'part' : '';
    }));
    this.set('kits', p.kits * 10 + g.maxKits, () => { this.pips('kits', p.kits, g.maxKits, (c, on) => { c.className = on ? '' : 'off'; }); $('t-kits').textContent = p.kits; $('t-heal').classList.toggle('off', !p.kits); });
    this.show('gunrow', g.hasGun); this.show('t-shoot', g.hasGun); this.show('t-swap', g.hasGun && g.guns.length > 1);
    this.text('gunname', T.guns[p.gun].name);
    this.set('ammo', Math.floor(p.ammo * 2) + g.maxAmmo * 100, () => this.pips('ammo', 0, g.maxAmmo, (c, _, i) => { c.className = p.ammo >= i + 1 ? '' : p.ammo >= i + 0.5 ? 'half' : 'off'; }));
    const party = g.allies.size > 0;
    this.show('chorusrow', party); this.set('party', party, v => document.body.classList.toggle('party', v));
    if (party) {
      const full = g.R.chorus >= T.chorusMax;
      this.set('ch', Math.floor(g.R.chorus / 2), () => { $('chorus').firstChild.style.transform = `scaleX(${g.R.chorus / T.chorusMax})`; });
      this.set('chf', full, f => $('chorusrow').classList.toggle('full', f));
      this.show('t-burst', full);
    } else this.show('t-burst', false);

    // company
    const allies = [...g.allies.values()];
    this.set('al', allies.map(a => `${a.id}:${a.hp}:${a.maxHp}:${a.down ? 1 : 0}`).join(), () => {
      $('allies').replaceChildren(...allies.map(a => {
        const d = document.createElement('div'); d.style.setProperty('--c', LOOKS_P[a.look % 5].glowHex);
        const n = document.createElement('span'); n.textContent = a.name + (a.bot && !a.solid ? ' · echo' : '');
        const s = document.createElement('s'); s.textContent = a.down ? 'DOWN' : '▮'.repeat(Math.max(0, a.hp)) + '▯'.repeat(Math.max(0, a.maxHp - a.hp));
        if (a.down) d.className = 'dn';
        d.append(n, s); return d;
      }));
    });
    if (allies.some(a => a.down && !a.bot)) this.hint('revive');
    const coop = allies.some(a => !a.bot);
    this.show('regroup', coop); this.set('coop', coop, c => this.root.classList.toggle('coop', c));

    // status
    if (this.shown !== g.score) { const d = g.score - this.shown; this.shown = d < 0 ? g.score : Math.min(g.score, this.shown + Math.max(10, Math.ceil(d * Math.min(1, dt * 8) / 10) * 10)); }
    this.text('score', fmt(this.shown));
    this.set('chain', g.chain > 1 ? g.chain : 0, (c, o) => { $('chain').textContent = c ? `×${g.mult}  ·  ${c} chain` : ''; if (c > (o || 0)) this.anim($('chain'), 'bump'); });
    this.set('fil', g.wallet, (v, o) => { $('fil').textContent = v; if (o !== undefined && v > o) this.anim($('fil').parentNode, 'bump'); });
    const inSide = g.region === 2 || g.region === 3;
    this.show('sigilbox', inSide);
    if (inSide) this.text('sigils', `${keysIn(g.R.prog.keys, g.region)}/2`);
    this.set('rel', g.R.prog.bosses, b => [...$('relays').children].forEach((c, i) => c.classList.toggle('on', !!(b & (1 << i)))));
    this.set('net', net, n => { $('net').textContent = n; $('net').classList.toggle('live', n.startsWith('LIVE')); });

    // boss
    const boss = g.boss;
    this.show('boss', !!boss); this.set('bossy', !!boss, b => this.root.classList.toggle('bossy', b));
    if (boss) {
      if (this.bossId !== boss.id) {
        this.bossId = boss.id; this.lag = boss.hp / boss.max; $('bossname').textContent = boss.def.name; $('bosstitle').textContent = boss.def.title;
        $('bossmarks').replaceChildren(...(boss.kind === 'queen' ? [0.33, 0.68] : [0.5]).map(f => { const s = document.createElement('s'); s.style.left = f * 100 + '%'; return s; }));
      }
      const f = Math.max(0, boss.hp / boss.max);
      if (f < (this.bf ?? 1) - 1e-4) this.lagWait = 0.4;
      this.bf = f; this.lagWait -= dt;
      if (this.lag < f) this.lag = f; else if (this.lagWait <= 0) this.lag = Math.max(f, this.lag - dt * 0.25);
      const intro = boss.st === 'spawn' ? Math.min(1, boss.stT / 2.2) : 1;
      $('bossfill').style.transform = `scaleX(${f * intro})`; $('bosslag').style.transform = `scaleX(${this.lag * intro})`;
      this.set('stag', boss.st === 'stagger', s => $('boss').classList.toggle('stag', s));
    }

    // goal
    this.goalT -= dt;
    const enc = g.activeEnc;
    if (this.goalT <= 0) {
      this.goalT = 0.5;
      const goal = g.goal(); let txt = goal ? OBJECTIVES[goal.what] : 'The sea is quiet. Wander as you like';
      if (goal?.what === 'key') txt += ` · ${keysIn(g.R.prog.keys, g.region)}/2`;
      if (goal?.what === 'boss' && (g.R.prog.bosses & 3) === 3) txt = 'Climb the north stair to the Throne';
      this.set('goal', txt, t => { $('goaltext').textContent = t; this.goalShow = 7; });
    }
    this.goalShow = (this.goalShow || 0) - dt;
    this.set('gdim', !!enc || this.goalShow < -20, d => $('goal').classList.toggle('dim', d));
    this.set('gshow', !enc && this.goalShow > 0, d => $('goal').classList.toggle('show', d));

    // hint & caption timers
    if (this.hintT > 0) { if (this.hintId === 'move' && p.moving > 3) this.done('move'); this.hintT -= dt; if (this.hintT <= 0) { $('hint').hidden = true; this.hintId = null; const n = this.hintQ.shift(); if (n) this.showHint(n); } }
    if (this.capT > 0) { this.capT -= dt; if (this.capT <= 0) $('caption').hidden = true; }

    // down / dead
    const out = p.st === 'dead' || p.st === 'down';
    this.show('downed', out);
    if (out) {
      const dn = p.st === 'down';
      this.set('dn', dn, d => $('downed').classList.toggle('dn', d));
      this.text('downhead', dn ? 'FLICKERING' : 'SIGNAL LOST');
      this.text('downtext', dn ? (p.reviveT > 0 ? 'A sister is relighting you' : `Hold on · ${Math.ceil(p.downT)}s${p.stT > 2 ? ` · ${this.label('use')} to fall back` : ''}`) : `Struck down by ${this.cause || p.lastHurtBy || 'the tide'}`);
      $('downfill').style.transform = `scaleX(${dn ? (p.reviveT > 0 ? p.reviveT / T.reviveS : p.downT / T.downedS) : 1 - p.stT / T.respawnS})`;
    }

    // world-anchored tags
    const W = view.cw, H = view.ch, R = view.R, o = [0, 0, 0];
    const n = !out && g.near;
    this.show('prompt', !!n);
    if (n) {
      this.text('prompttext', PROMPTS[n.kind]);
      R.project(n.x, n.kind === 'gate' ? 5.5 : 3.4, n.z, o);
      $('prompt').style.transform = `translate(${Math.round(Math.max(90, Math.min(W - 90, o[0] * W)))}px,${Math.round(Math.max(60, o[1] * H))}px) translate(-50%,-100%)`;
    }
    const live = new Set();
    const tag = (k, cls) => { live.add(k); let t = this.tags.get(k); if (!t) { t = document.createElement('div'); t.className = 'tag ' + cls; if (cls === 'foe') t.append(document.createElement('i')); $('tags').append(t); this.tags.set(k, t); } return t; };
    for (const a of allies) {
      R.project(a.x, 3.3, a.z, o);
      const off = o[0] < 0.02 || o[0] > 0.98 || o[1] < 0.03 || o[1] > 0.97;
      if (off && a.bot) continue;
      const t = tag('a' + a.id, 'ally');
      const label = (a.down ? '✚ ' : '') + a.name + (off ? ` ${Math.round(Math.hypot(a.x - p.x, a.z - p.z))}m` : '');
      if (t.textContent !== label) t.textContent = label;
      t.classList.toggle('edge', off); t.style.color = a.down ? '#ff3b30' : LOOKS_P[a.look % 5].glowHex;
      t.style.transform = `translate(${Math.round(Math.max(50, Math.min(W - 50, o[0] * W)))}px,${Math.round(Math.max(off ? 150 : 20, Math.min(H - 30, o[1] * H)))}px) translate(-50%,-100%)`;
    }
    for (const f of g.R.foes) {
      if (f.def.boss !== undefined || f.hp >= f.max || f.hp <= 0 || f.kind === 'dummy') continue;
      R.project(f.x, f.kind === 'heron' || f.kind === 'eye' ? 3.6 : f.kind === 'mite' ? 1.7 : 3.1, f.z, o);
      if (o[0] < 0 || o[0] > 1 || o[1] < 0 || o[1] > 1) continue;
      const t = tag('f' + f.id, 'foe');
      t.firstChild.style.width = (f.hp / f.max) * 100 + '%';
      t.style.transform = `translate(${Math.round(o[0] * W - 22)}px,${Math.round(o[1] * H)}px)`;
    }
    for (const [k, t] of this.tags) if (!live.has(k)) { t.remove(); this.tags.delete(k); }
    for (const q of this.pops) {
      q.t += dt; R.project(q.x, q.y + q.t * 1.5, q.z, o);
      q.el.style.transform = `translate(${Math.round(o[0] * W)}px,${Math.round(o[1] * H)}px) translate(-50%,-50%) scale(${q.t < 0.1 ? 1.5 - q.t * 5 : 1})`;
      q.el.style.opacity = q.t > 0.7 ? Math.max(0, 1 - (q.t - 0.7) / 0.3) : 1;
      if (q.t > 1) q.el.remove();
    }
    if (this.pops.length) this.pops = this.pops.filter(q => q.t <= 1);

    // machine-readable state
    this.data('hp', p.hp); this.data('maxhp', g.maxHp); this.data('score', g.score); this.data('kits', p.kits); this.data('maxkits', g.maxKits);
    this.data('ammo', Math.floor(p.ammo)); this.data('maxammo', g.maxAmmo); this.data('region', g.region); this.data('state', p.st);
    this.data('x', p.x.toFixed(1)); this.data('z', p.z.toFixed(1)); this.data('kills', g.stats.kills); this.data('dashes', g.stats.dashes); this.data('slashes', g.stats.slashes);
    this.data('fil', g.wallet); this.data('keys', g.R.prog.keys); this.data('bosses', g.R.prog.bosses); this.data('clr', g.R.prog.clr);
    this.data('allies', allies.length); this.data('boss', boss ? boss.kind : ''); this.data('enc', enc ? enc.e.id : -1); this.data('falls', g.stats.falls);
  }
}
