// Character creator, descent planner, settings and help.
import { $, h, ic, btn, text, mods } from './dom.js';
import { CLASSES } from './classes.js';
import { ATTRS, ATTR_INFO } from './stats.js';
import { ORIGINS, QUIRKS, PETS, NAMES, LOOK, LOOK_KEYS, HEAT, DIFFICULTY } from './content.js';
import { STRATA, FOE, FLOORS, MAX_FLOOR, floorName, floorLevel, isBossFloor, stratumOf } from './bestiary.js';
import * as H from './hero.js';
import { card, lookEditor, skillIcon, epithet } from './sheet.js';
import { ACTIONS, DEFAULT_KEYS, keyName } from './input.js';
import { rng } from './util.js';

const R = () => rng((Math.random() * 2 ** 31) >>> 0);
const STEPS = [['class', 'Calling'], ['past', 'Past'], ['quirks', 'Quirks'], ['look', 'Look'], ['pet', 'Companion']];

export function draft(cls = 0) {
  const r = R();
  return { cls, name: r.int(0, NAMES.length - 1), origin: r.int(0, ORIGINS.length - 1), quirks: [], pet: r.int(0, 4), look: { ...H.randomLook(r, cls), ...CLASSES[cls].look, back: 0 }, diff: 1 };
}

export class Creator {
  constructor(app) {
    this.app = app; this.step = 0;
    $('createNext').onclick = () => { app.sound('click'); this.go(this.step + 1); };
    $('createBack').onclick = () => { app.sound('back'); app.toTitle(); };
    $('createGo').onclick = () => app.create(this.d);
    $('reroll').onclick = () => {
      const r = R(), d = this.d;
      if (STEPS[this.step][0] === 'look') d.look = Object.fromEntries(LOOK_KEYS.map(k => [k, r.int(0, LOOK[k].opts.length - 1)]));
      else { Object.assign(d, draft(r.int(0, CLASSES.length - 1))); d.quirks = r.shuffle(QUIRKS.map((_, i) => i)).slice(0, 2); }
      app.sound('equip'); this.render(); app.cheer();
    };
  }
  open(cls) { this.d = draft(cls ?? Math.floor(Math.random() * CLASSES.length)); this.go(0); }
  get hero() { return this.h; }
  go(i) { this.step = Math.min(STEPS.length - 1, i); this.render(); $('createBody').scrollTop = 0; }
  set(fn, snd = 'click') { fn(this.d); this.app.sound(snd); this.render(); }
  render() {
    const d = this.d, C = CLASSES[d.cls], id = STEPS[this.step][0], body = $('createBody'), keep = body.scrollTop;
    this.h = H.createHero(d); this.app.redraw();
    text('createName', `${NAMES[d.name]} ${epithet(d)}`); text('createRole', C.name);
    $('createTabs').replaceChildren(...STEPS.map(([k, n], i) => btn(n, () => { this.app.sound('click'); this.go(i); }, { c: 'tab' + (i === this.step ? ' on' : ''), pressed: i === this.step, data: { step: k } })));
    $('createNext').hidden = this.step === STEPS.length - 1;
    $('create').dataset.step = id; $('create').dataset.cls = d.cls;
    let out;
    if (id === 'class') out = [
      h('div.classes', CLASSES.map((c, i) => h('button.cls' + (i === d.cls ? '.sel' : ''), { type: 'button', style: `--c:${c.color}`, 'aria-pressed': String(i === d.cls), data: { cls: i }, on: () => { this.set(d => { d.cls = i; d.look = { ...d.look, ...c.look }; }, 'confirm'); this.app.cheer(); } }, ic(c.id), h('b', c.name), h('small', c.role)))),
      h('div.about', { style: `--c:${C.color}` }, h('p.lead', C.blurb), h('p.muted', C.lore), C.perkText ? h('p.power', C.perkText) : null,
        h('div.bars', ATTRS.map(a => h('div', h('span', ATTR_INFO[a].name), h('i', h('i', { style: `width:${C.base[a] / 16 * 100}%` })), h('b', C.base[a])))),
        C.branches.map(b => h('div.branch', h('h4', b.name), b.skills.map(s => h('div.skrow', skillIcon(s), h('span', h('b', s.name), h('small', s.desc)))))))];
    else if (id === 'past') out = [
      h('div.bar', h('h3', 'Name'), h('div.step', btn('', () => this.set(d => (d.name = (d.name + NAMES.length - 1) % NAMES.length)), { i: 'left', c: 'sq', aria: 'Previous name' }), h('output', NAMES[d.name]), btn('', () => this.set(d => (d.name = (d.name + 1) % NAMES.length)), { i: 'right', c: 'sq', aria: 'Next name' }))),
      h('h3', 'Before the economy happened'), h('div.cards', ORIGINS.map((o, i) => card(o.name, o.desc, mods(o.mods), { sel: d.origin === i, on: () => this.set(d => (d.origin = i)) })))];
    else if (id === 'quirks') out = [h('h3', `Quirks · ${d.quirks.length}/2`), h('p.muted', 'Optional. Each one gives with one hand and takes with the other.'),
      h('div.cards', QUIRKS.map((q, i) => { const on = d.quirks.includes(i); return card(q.name, q.desc, mods(q.mods), { sel: on, on: () => this.set(d => { if (on) d.quirks = d.quirks.filter(x => x !== i); else { d.quirks = [...d.quirks, i].slice(-2); } }) }); }))];
    else if (id === 'look') out = [h('p.muted', 'Drag your survivor to turn them around.'), lookEditor(d.look, (k, v) => this.set(d => (d.look = { ...d.look, [k]: v })))];
    else out = [h('h3', 'Who’s coming with you?'), h('div.cards', PETS.map((p, i) => card(p.name, p.desc, mods(p.mods), { sub: p.kind, i: p.id === 'none' ? 'person' : 'paw', color: p.color, sel: d.pet === i, on: () => this.set(d => (d.pet = i)) }))),
      h('h3', 'Difficulty'), h('div.cards', DIFFICULTY.map((x, i) => card(x.name, x.desc, null, { sel: d.diff === i, on: () => this.set(d => (d.diff = i)) }))), h('p.muted', 'You can change difficulty, companion and look later at camp.')];
    body.replaceChildren(...out.flat(9).filter(Boolean)); body.scrollTop = keep;
  }
}

export const maxFloor = hero => Math.min(MAX_FLOOR, hero.cleared + 1);

export function planner(app, state) {
  const hero = app.hero, top = maxFloor(hero), body = $('planBody'), keep = body.scrollTop;
  const again = () => { app.sound('click'); app.changed(); planner(app, state); };
  const floorBtn = f => btn([h('b', `B${f}`), h('span', f > top ? 'Locked' : floorName(f)), isBossFloor(f) ? ic('skull') : f <= hero.cleared ? ic('check') : null], () => { state.floor = f; again(); }, { c: 'floor' + (f <= hero.cleared ? ' done' : ''), off: f > top, pressed: state.floor === f, data: { floor: f } });
  const heat = H.heatLevel(hero.heat), st = stratumOf(state.floor);
  body.replaceChildren(
    h('div.about', { style: `--c:${st.color}` }, h('b', `B${state.floor} · ${floorName(state.floor)}`), h('p', st.desc), h('p.muted', `Recommended level ${floorLevel(state.floor)} · you are level ${hero.lv}${isBossFloor(state.floor) ? ` · Boss: ${FOE[st.boss].name}` : ''}`)),
    ...STRATA.map((s, i) => h('div.stratum', { style: `--c:${s.color}` }, h('h4', s.name), h('div.floors', [1, 2, 3].map(k => floorBtn(i * 3 + k))))),
    ...(top > FLOORS ? [h('div.stratum', h('h4', 'Offshore Depths · endless'), h('div.floors', Array.from({ length: Math.min(6, top - FLOORS) }, (_, i) => floorBtn(top - i))))] : []),
    h('h3', 'Difficulty'), h('div.chips', DIFFICULTY.map((x, i) => btn(x.name, () => { hero.diff = i; again(); }, { c: 'chip', pressed: hero.diff === i }))), h('p.muted', DIFFICULTY[hero.diff].desc),
    h('h3', 'Company'), h('div.chips', [0, 1, 2, 3].map(n => btn(n ? `${n} AI crewmate${n > 1 ? 's' : ''}` : 'Alone', () => { app.prefs.crew = n; app.savePrefs(); again(); }, { c: 'chip', pressed: app.prefs.crew === n }))),
    h('h3', `Risk contracts · heat ${heat}`), h('p.muted', heat ? `+${heat * 10}% experience and scrip, +${heat * 12}% loot quality, +${heat * 15}% score.` : 'Optional handicaps for solo descents. Each point of heat adds 10% experience and scrip and better loot.'),
    h('div.cards', HEAT.map((x, i) => card(x.name, x.desc, null, { sub: `Heat +${x.heat}`, sel: !!(hero.heat & (1 << i)), color: '#ff7a4a', on: () => { hero.heat ^= 1 << i; again(); } }))));
  body.scrollTop = keep;
  text('planGo', `Descend to B${state.floor}`);
}

// ---------- settings ----------
const SETTINGS = [
  ['Graphics', [['quality', 'Quality', [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']]], ['zoom', 'Camera distance', [0.8, 1.25]], ['ui', 'Text size', [0.85, 1.3]]]],
  ['Comfort', [['shake', 'Screen shake', [0, 1]], ['flash', 'Flashes', [0, 1]], ['motion', 'Camera motion', [0, 1]], ['hitStop', 'Hit pause', 'bool'], ['haptics', 'Vibration', 'bool']]],
  ['Sound', [['music', 'Music', [0, 1]], ['sfx', 'Effects', [0, 1]], ['captions', 'Sound captions', 'bool'], ['chatter', 'Enemy chatter', 'bool']]],
  ['Controls', [['attackMode', 'Attack', [['hold', 'Hold to attack'], ['toggle', 'Tap to toggle'], ['auto', 'Automatic when near foes']]], ['dragAim', 'Drag skills to aim (touch)', 'bool'], ['lefty', 'Left-handed touch layout', 'bool'], ['mouseAim', 'Aim skills at the cursor', 'bool'], ['clickMove', 'Click to move', 'bool']]],
  ['Play', [['speed', 'Game speed (solo)', [['1', '100%'], ['0.9', '90%'], ['0.8', '80%'], ['0.7', '70%'], ['0.6', '60%']]], ['salvage', 'Auto-salvage weaker drops', [['-1', 'Off'], ['0', 'Junk'], ['1', 'Junk and Salvaged'], ['2', 'Up to Curated']]], ['numbers', 'Damage numbers', 'bool'], ['guide', 'Objective arrow', 'bool'], ['hints', 'Hints', 'bool']]],
];
export function settings(app) {
  const f = $('setForm'), P = app.prefs;
  const change = (k, v) => { P[k] = v; app.savePrefs(); app.applyPrefs(k); };
  const row = ([k, label, t]) => {
    let inp;
    if (t === 'bool') { inp = h('input', { type: 'checkbox', name: k }); inp.checked = !!P[k]; inp.onchange = () => change(k, inp.checked); }
    else if (typeof t[0] === 'number') { inp = h('input', { type: 'range', name: k, min: t[0], max: t[1], step: 0.05 }); inp.value = P[k]; const o = h('output', Math.round(P[k] * 100) + '%'); inp.oninput = () => { o.textContent = Math.round(inp.value * 100) + '%'; change(k, +inp.value); }; inp.onchange = () => app.sound('click'); return h('label.set', h('span', label), inp, o); }
    else { inp = h('select', { name: k }, t.map(([v, n]) => h('option', { value: v }, n))); inp.value = P[k]; inp.onchange = () => change(k, inp.value); }
    return h('label.set', h('span', label), inp);
  };
  const keys = h('div.keys');
  const drawKeys = () => keys.replaceChildren(...Object.entries(ACTIONS).map(([k, [n]]) => h('div', h('span', n), btn(app.binding === k ? 'Press a key…' : keyName(P.keys[k]), () => { app.binding = k; app.rebound = drawKeys; drawKeys(); }, { aria: `Rebind ${n}` }))),
    btn('Restore default keys', () => { P.keys = { ...DEFAULT_KEYS }; app.binding = null; change('keys', P.keys); drawKeys(); }));
  drawKeys();
  f.onsubmit = e => e.preventDefault();
  f.replaceChildren(...SETTINGS.map(([t, rows]) => h('fieldset', h('legend', t), rows.map(row))), h('fieldset.desk', h('legend', 'Keyboard'), keys),
    ...(!app.inCamp ? [] : [h('fieldset', h('legend', 'Progress'), h('p.muted', 'Your survivor is saved on this device. Use Leaderboard and progress on the title screen to sync or reset.'), btn('Leaderboard & progress', () => { $('dlgSettings').close(); app.ranks(); }))]));
}

export function help(touch) {
  const K = (a, b) => h('div.kv', h('span', a), h('b', b));
  $('helpBody').replaceChildren(
    h('p.lead', 'The founders of Elysium Deep sealed themselves in with four hundred years of luxury. The doors are open now. Take it back, one floor at a time.'),
    h('h3', touch ? 'Touch controls' : 'Controls'),
    touch ? h('div.kvs.one', K('Move', 'Drag anywhere on the left or the floor'), K('Attack', 'Hold the big button'), K('Skills', 'Tap to auto-aim, or drag to aim'), K('Dodge', 'Roll through red danger zones'), K('Interact', 'Tap a chest, or the prompt'))
      : h('div.kvs.one', K('Move', 'WASD, arrows, or click the floor'), K('Attack', 'Left click or J'), K('Skills', '1–4, right click for skill 1'), K('Dodge', 'Space or Shift'), K('Flask · Rampage', 'Q · R'), K('Interact', 'E'), K('Gear · Skills · Stats', 'I · K · C'), K('Map', 'M or Tab'), K('Rally · Signal', 'F · G'), K('Equip upgrade', 'T')),
    h('p.muted', 'Gamepads work too. Every key can be rebound in Settings.'),
    h('h3', 'The descent'),
    h('p', 'Twelve floors run through four strata, each ending in a boss. Clear 60% of a floor, or its warden and most of the rest, to open the lift. After the Chairman falls, the Offshore Depths go on forever.'),
    h('h3', 'Fighting well'),
    h('ul', h('li', 'Red shapes on the floor are incoming attacks. Walk out or dodge. Dodging at the last instant is a perfect dodge and empowers you.'), h('li', 'Basic attacks build Moxie, which pays for skills. Chain different skills quickly for bonus damage.'), h('li', 'Kills fill your Rampage meter and slowly refill your flask.'), h('li', 'Glowing barrels explode. Shielded butlers block from the front, so flank them or crit.'), h('li', 'If you fall, half the scrip from that floor stays where you dropped. Go and fetch it.')),
    h('h3', 'Building a survivor'),
    h('p', 'Each level brings three attribute points and a skill point. Every class has three branches of skills, passives and a keystone, plus the shared Street Smarts tree. At rank 2 a skill unlocks three mutators. Respeccing is always free.'),
    h('p', 'Ten gear slots, six rarities, sets and One-Percent uniques with rule-bending powers. Upgrade, reroll, reforge and socket at the forge. Train a companion, install salvaged implants, brew your own flask and rebuild the camp.'),
    h('h3', 'Live co-op'),
    h('p', 'Drop into a shared descent with up to three others. Foes scale to each player, so any levels can team up. Everyone gets their own loot. Stand near a fallen crewmate to revive them, and Rally to heal and empower everyone nearby. An AI crewmate joins you while you wait.'));
}
