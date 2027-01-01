// Menus: class picker, settings, manual, deploy list and scoreboard.
import { CLASSES, WEAPONS, VEHICLES, TEAMS, rankOf } from '../core/data.js';
import { POINTS, BASES } from '../core/map.js';
import { AT, ALIVE } from '../core/sim.js';
import { ACTIONS, DEFAULT_KEYS, keyName } from './input.js';
import { icon } from './icons.js';
import { esc, mapXY, US, THEM } from './hud.js';

const $ = id => document.getElementById(id);
const PREFS = 'medieval-battlebit.prefs-v1';

export function loadPrefs() {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, mobile = matchMedia('(pointer: coarse)').matches;
  const d = { cls: 0, side: 0, diff: 1, sens: 1, fov: 78, invert: false, toggleAim: false, toggleSprint: false, assist: true, quality: 'auto', shake: calm ? 0 : 0.8, flash: calm ? 0.3 : 1, motion: calm ? 0 : 1,
    master: 0.8, music: 0.55, sfx: 1, rumble: true, hints: true, captions: false, ui: 1, autoRespawn: false, keys: {}, tough: false };
  try { const s = JSON.parse(localStorage.getItem(PREFS) || '{}'); for (const k in d) if (typeof s[k] === typeof d[k] && s[k] !== null) d[k] = s[k]; } catch { /* defaults */ }
  d.cls = Math.max(0, Math.min(4, d.cls | 0)); d.side = [0, 1, 2, 3].includes(d.side) ? d.side : 0; d.diff = [0, 1, 2].includes(d.diff) ? d.diff : 1;
  d.mobile = mobile;
  return d;
}
export function savePrefs(p) { try { const { mobile, ...rest } = p; localStorage.setItem(PREFS, JSON.stringify(rest)); } catch { /* private mode */ } }

export function classPicker(root, info, get, set) {
  root.innerHTML = CLASSES.map(c => `<button role="radio" data-cls="${c.idx}" id="${root.id}-${c.id}">${icon(c.id)}${c.name}</button>`).join('');
  const paint = () => {
    const c = CLASSES[get()];
    for (const b of root.children) b.setAttribute('aria-checked', String(+b.dataset.cls === c.idx));
    info.innerHTML = `<h3>${c.name}<em>${c.role} · ${c.hp} health</em></h3><p>${c.blurb} ${c.gadgetText}</p><div class="chips"><span>${WEAPONS[c.w[0]].name}</span><span>${WEAPONS[c.w[1]].name}</span><span>${c.gadgetName}</span><span>${c.throws}× ${WEAPONS[c.tw].name}</span></div>`;
  };
  root.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { set(+b.dataset.cls); paint(); } });
  paint(); return paint;
}

export function rankHtml(xp, gained = 0) {
  const r = rankOf(xp), before = rankOf(Math.max(0, xp - gained));
  return `${gained && r.r > before.r ? 'Promoted! ' : ''}<b>${r.name}</b>${r.need ? ` · ${r.into.toLocaleString()} / ${r.need.toLocaleString()} renown` : ''}<div class="xp"><u style="width:${r.need ? (r.into / r.need * 100).toFixed(1) : 100}%"></u></div>`;
}

export function buildSettings(body, prefs, input, changed) {
  const pct = v => Math.round(v * 100) + '%';
  const R = (k, label, min, max, step, fmt = pct, note = '') => `<label class="set"><span>${label}${note ? `<small>${note}</small>` : ''}</span><span style="display:flex;flex:1;justify-content:flex-end;align-items:center;gap:8px"><input type="range" id="o-${k}" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${prefs[k]}" style="width:min(220px,60%)"><output>${fmt(prefs[k])}</output></span></label>`;
  const C = (k, label, note = '') => `<label class="set"><span>${label}${note ? `<small>${note}</small>` : ''}</span><input type="checkbox" id="o-${k}" data-k="${k}" ${prefs[k] ? 'checked' : ''}></label>`;
  const fm = { sens: v => (+v).toFixed(2) + '×', fov: v => v + '°' };
  const render = () => {
    body.innerHTML = `<h3>Controls</h3>${R('sens', 'Look sensitivity', 0.2, 3, 0.05, fm.sens)}${R('fov', 'Field of view', 60, 100, 1, fm.fov)}${C('invert', 'Invert look')}${C('toggleAim', 'Toggle aim and guard', 'Press once instead of holding')}${C('toggleSprint', 'Toggle sprint')}${C('assist', 'Aim assist on touch and gamepad')}${C('autoRespawn', 'Redeploy automatically')}
    <h3>Sound</h3>${R('master', 'Master volume', 0, 1, 0.05)}${R('music', 'Music', 0, 1, 0.05)}${R('sfx', 'Effects', 0, 1, 0.05)}${C('captions', 'Captions for important sounds')}
    <h3>Comfort</h3>${R('shake', 'Screen shake', 0, 1, 0.05)}${R('flash', 'Flashes', 0, 1, 0.05)}${R('motion', 'Head bob and speed effects', 0, 1, 0.05)}${C('rumble', 'Vibration')}${R('ui', 'Interface size', 0.8, 1.5, 0.05)}${C('hints', 'Show hints')}
    ${C('tough', 'Sturdier armour in solo battles', 'Foes deal half damage. Score is not ranked.')}
    <h3>Graphics</h3><label class="set"><span>Quality<small>Applies the next time the game loads</small></span><select id="o-quality" data-k="quality">${['auto', 'low', 'medium', 'high'].map(q => `<option value="${q}" ${prefs.quality === q ? 'selected' : ''}>${q[0].toUpperCase() + q.slice(1)}</option>`).join('')}</select></label>
    <h3>Key bindings</h3><div class="binds">${ACTIONS.map(([a, l]) => `<div class="set"><span>${l}</span><button data-bind="${a}">${keyName(input.keys[a])}</button></div>`).join('')}</div>
    <p id="bindnote" style="color:var(--dim);min-height:1.3em">Arrow keys also look around, J and K attack and guard.</p><button id="rebind-reset">Reset bindings</button>`;
  };
  render();
  body.addEventListener('input', e => {
    const k = e.target.dataset.k; if (!k) return;
    prefs[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.type === 'range' ? +e.target.value : e.target.value;
    if (e.target.type === 'range') e.target.nextElementSibling.textContent = (fm[k] || pct)(prefs[k]);
    changed(k);
  });
  body.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'rebind-reset') { prefs.keys = {}; changed('keys'); render(); return; }
    const a = b.dataset.bind; if (!a) return;
    b.textContent = 'Key or click'; b.classList.add('wait');
    const done = code => {
      input.capture = null; removeEventListener('mousedown', mouse, true);
      let note = '';
      if (code) {
        const other = Object.keys(input.keys).find(o => o !== a && input.keys[o] === code);
        if (other) { prefs.keys = { ...prefs.keys, [other]: input.keys[a] }; note = `Swapped with “${ACTIONS.find(x => x[0] === other)[1]}”.`; }
        prefs.keys = { ...prefs.keys, [a]: code }; changed('keys');
      }
      render(); if (note) $('bindnote').textContent = note;
    };
    const mouse = ev => {
      if (!b.contains(ev.target)) return done(null);
      ev.preventDefault(); ev.stopPropagation();
      const eat = c => { c.stopPropagation(); c.preventDefault(); };
      addEventListener('click', eat, { capture: true, once: true }); setTimeout(() => removeEventListener('click', eat, true), 600);
      done('Mouse' + ev.button);
    };
    input.capture = done; setTimeout(() => { if (input.capture === done) addEventListener('mousedown', mouse, true); }, 0);
  });
}

export function buildHelp(body, keys) {
  const K = a => `<kbd>${keyName(keys[a] || DEFAULT_KEYS[a])}</kbd>`;
  body.innerHTML = `<h3>The battle</h3><p>Two crowns, ${TEAMS[0].name} and ${TEAMS[1].name}, fight over five banners. Stand inside a banner's ring to raise your colours. Each soldier lost costs a ticket, and holding more banners than the enemy drains theirs. Empty the enemy's tickets to win.</p>
  <p>Your side's banners are <b style="color:${US}">● round and blue</b>. The enemy's are <b style="color:${THEM}">◆ red diamonds</b>.</p>
  <h3>Controls</h3><div class="keys"><span>${K('forward')}${K('left')}${K('back')}${K('right')}</span><span>Move</span>${ACTIONS.slice(4).map(([a, l]) => `<span>${K(a)}</span><span>${l}</span>`).join('')}</div>
  <p><b>Touch:</b> left thumb moves (push far to sprint), right thumb looks. Drag while holding attack to track a target. <b>Gamepad:</b> RT attack, LT guard or aim, RB throw, LB gadget, X use or reload, Y swap, A jump, B crouch, D-pad for orders, bandage and barrage.</p>
  <h3>Staying alive</h3><ul><li>Heavy blows cause bleeding. Bandage yourself to stop it and heal. Without bleeding you slowly recover to about half health.</li><li>When felled you go down. Any ally can revive you; Surgeons are three times faster. Hold jump to give up.</li><li>Raise your guard just before a blow lands to parry and stagger the attacker. The third swing in a row hits harder.</li><li>Red rings on the ground mark where boulders and bombs will land.</li></ul>
  <h3>Your squad</h3><ul><li>Look toward a banner and press ${K('order')} to send your squad. Fighting there earns bonus valor. Aim at a foe instead to mark them for everyone.</li><li>${K('follow')} calls the squad to follow you. You can deploy beside a squadmate who is out of combat.</li><li>Kills, captures and revives earn squad renown. At full renown, ${K('barrage')} calls a trebuchet barrage down where you aim.</li></ul>
  <h3>Classes</h3><ul>${CLASSES.map(c => `<li><b>${c.name}</b> (${c.role}): ${WEAPONS[c.w[0]].name} and ${WEAPONS[c.w[1]].name}. ${c.blurb} <b>${c.gadgetName}:</b> ${c.gadgetText}</li>`).join('')}</ul>
  <h3>Engines of war</h3><ul>${VEHICLES.map(v => `<li><b>${v.name}</b> (${v.role}): ${v.blurb}</li>`).join('')}</ul>
  <p>Walk up to one at your camp and press ${K('use')}, or deploy straight into a free one. You may take the reins from a bot. On the Skywing, ${K('jump')} climbs and ${K('crouch')} descends. On horseback, ${K('aim')} spurs a burst of speed. Sappers' hammers repair friendly engines.</p>
  <h3>Destruction</h3><p>Nearly every wall, roof and tower can come down. Bombards, kegs, fire pots, hammers and siege engines all break them. Knock out enough of a building's walls and the rest collapses on whoever is beneath.</p>`;
}

// ---------------------------------------------------------------- deploy
export function spawnOptions(g) {
  const w = g.world, me = g.me, out = [{ at: AT.auto, label: 'Front line' }, { at: AT.base, label: 'Camp', x: BASES[me.team].x, z: BASES[me.team].z }];
  w.points.forEach((p, i) => { if (p.owner === me.team && p.n[1 - me.team] === 0) out.push({ at: AT.point + i, label: `${POINTS[i].id} ${POINTS[i].name}`, x: POINTS[i].x, z: POINTS[i].z }); });
  const mate = g.squad.men.find(s => s !== me && s.st === ALIVE && s.veh < 0);
  if (mate) out.push({ at: AT.squad, label: 'Squad', x: mate.x, z: mate.z });
  const kinds = new Set();
  for (const v of w.vehs) if (v.alive && v.team === me.team && !kinds.has(v.type) && (v.driver < 0 || (!w.men[v.driver].seat && Math.hypot(v.x - BASES[me.team].x, v.z) < 60))) { kinds.add(v.type); out.push({ at: AT.veh + v.i, label: VEHICLES[v.type].name, veh: true }); }
  return out;
}
export function paintSpawns(g, sel, pick) {
  const opts = spawnOptions(g); if (!opts.some(o => o.at === sel)) sel = AT.auto;
  const key = opts.map(o => o.at).join() + '|' + sel, L = $('spawnlist'), M = $('spawns');
  if (L.dataset.key !== key) {
    L.dataset.key = key; L.textContent = ''; M.textContent = '';
    for (const o of opts) {
      const b = document.createElement('button'); b.textContent = (o.veh ? '♞ ' : '') + o.label; b.dataset.at = o.at; b.setAttribute('aria-pressed', String(o.at === sel)); b.onclick = () => pick(o.at); L.append(b);
      if (o.x !== undefined) { const m = document.createElement('button'); m.textContent = o.label; m.setAttribute('aria-label', 'Deploy at ' + o.label); m.dataset.at = o.at; m.className = o.at === sel ? 'sel' : ''; m.tabIndex = -1; m.onclick = () => pick(o.at); M.append(m); }
    }
  }
  for (const m of M.children) { const o = opts.find(o => o.at === +m.dataset.at); if (o) { const [x, y] = mapXY(o.x, o.z); m.style.left = x * 100 + '%'; m.style.top = y * 100 + '%'; } }
  return sel;
}

export function paintBoard(g) {
  const w = g.world, me = g.me;
  $('tables').innerHTML = [me.team, 1 - me.team].map(t => {
    const all = w.men.filter(s => s.team === t).sort((a, b) => b.score - a.score);
    let rows = all.slice(0, 12); for (const s of all.slice(12)) if (s.seat) rows.push(s);
    return `<table><thead><tr><th colspan="4" style="color:${t === me.team ? US : THEM}">${t === me.team ? '●' : '◆'} ${TEAMS[t].name} · ${Math.ceil(w.tickets[t])}</th></tr><tr><td>Soldier</td><td>K</td><td>D</td><td>Valor</td></tr></thead><tbody>${rows.map(s => `<tr class="${s === me ? 'me' : s.seat ? 'h' : ''}"><td>${all.indexOf(s) + 1}. ${esc(s === me ? 'You' : s.name)}</td><td>${s.k}</td><td>${s.d}</td><td>${s.score}</td></tr>`).join('')}</tbody></table>`;
  }).join('');
}
