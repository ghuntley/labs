// Paperwork: the pause menu, settings, the Company Store, notices and the shift tally.
import { $, el, kbd, kg } from './dom.js';
import { BINDS, keyName, defaultKeys, codeOf } from '../input.js';
import { RANKS, KIT, KIT_IDS, rankOf } from '../career.js';
import { GRADES, FOSSIL_BONUS } from '../coal.js';
import * as P from '../pit.js';
import * as M from '../mine.js';
import { FOOTS } from '../lines.js';

const row = (a, b, c) => el('tr' + (c ? '.' + c : ''), el('td', a), el('td', b));
const table = (...rows) => el('table.lines', el('tbody', rows));
const clock = (s) => `${Math.floor(s / 60)} min ${String(Math.floor(s % 60)).padStart(2, '0')} s`;
const SEAM_OF = ['Top Seam', 'Wet Level', 'Cannel Drift', 'Low Seam', 'Deep Hard', 'Rare, deep down'];

export const QUALITIES = [['auto', 'Automatic'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low'], ['minimal', 'Minimal']];

// [key, label, note, range?]
export const OPTIONS = [
  ['Sound', [['sound', 'Sound'], ['volume', 'Effects volume', '', [0, 1, 0.05]], ['music', 'Music volume', '', [0, 1, 0.05]], ['captions', 'Sound captions', 'Describe what can be heard, and from where.'], ['remarks', 'Remarks', 'Old Stannard has opinions.']]],
  ['Picture', [['quality', 'Graphics quality', 'Changing this reloads the pit.', 'quality'], ['bright', 'Brightness', '', [0.6, 1.8, 0.05]], ['scale', 'Interface size', '', [0.85, 1.3, 0.05]]]],
  ['Comfort', [['shake', 'Screen shake', '', [0, 1, 0.05]], ['flash', 'Flashes and flicker', '', [0, 1, 0.05]], ['bob', 'Camera sway', 'Head bob and lean.', [0, 1, 0.05]], ['haptics', 'Vibration', 'On phones that support it.']]],
  ['Controls', [['sens', 'Look sensitivity', '', [0.3, 2.5, 0.05]], ['invert', 'Invert look'], ['mouseLock', 'Capture the mouse', 'Off: drag to look around.', 'desk'], ['autoCam', 'Camera follows', 'Swings in behind you as you walk.']]],
  ['Assistance', [['hints', 'Guidance', 'Objectives, markers and tips.'], ['autoSwing', 'Steady swing', 'Hold to keep swinging. Each strike lands cleanly.'], ['autoHold', 'Press once for held jobs', 'Heaving, levering and unloading carry on by themselves.'], ['steady', 'Steadier footing', 'Loads tip less and tire you more slowly.']]],
  ['Company', [['crew', 'Join live crews', 'Work the same pit as other players.'], ['mates', 'Fellow colliers', 'Company hands work alongside you when you play alone.']]],
];

export class Menu {
  // h: { settings, changed(k), close(), clockoff(), game(), device(), click(), goal(), netLabel(), quality() }
  constructor(h) {
    this.h = h; this.dlg = $('menu'); this.body = $('menu-body'); this.tab = 'shift';
    $('resume').onclick = () => h.close();
    this.dlg.addEventListener('cancel', (e) => { e.preventDefault(); if (this.binding) this.stopBind(); else h.close(); });
    for (const b of this.dlg.querySelectorAll('[data-tab]')) b.onclick = () => { h.click(); this.select(b.dataset.tab); };
    addEventListener('keydown', (e) => {
      if (!this.binding) return;
      e.preventDefault(); e.stopImmediatePropagation();
      const code = codeOf(e);
      if (code !== 'Escape' && code && !/^(Meta|OS|F\d)/.test(code)) {
        const keys = h.settings.keys, a = this.binding;
        for (const k in keys) if (k !== a && keys[k] === code) { keys[k] = keys[a]; this.swapped = `Swapped with “${BINDS[k][1]}”.`; }
        keys[a] = code; h.changed('keys');
      }
      this.stopBind();
    }, true);
  }
  get open() { return this.dlg.open; }
  openAt(tab) {
    const inGame = !!this.h.game();
    $('menu-h').textContent = inGame ? 'Breather' : 'Hard Graft';
    $('resume').textContent = inGame ? 'Resume' : 'Done';
    $('tab-shift').hidden = !inGame;
    $('tab-keys').hidden = this.h.device() === 'touch';
    if (!this.dlg.open) this.dlg.showModal();
    this.select(tab || (inGame ? 'shift' : 'settings'));
    $('resume').focus({ preventScroll: true });
  }
  close() { this.binding = null; if (this.dlg.open) this.dlg.close(); }
  select(tab) {
    this.tab = tab; this.binding = null;
    for (const b of this.dlg.querySelectorAll('[data-tab]')) b.setAttribute('aria-selected', String(b.dataset.tab === tab));
    this.body.replaceChildren(...[this[tab]()].flat(3).filter(Boolean));
    this.body.scrollTop = 0;
  }
  stopBind() { const a = this.binding, y = this.body.scrollTop; this.binding = null; this.select('keys'); this.body.scrollTop = y; $('key-' + a)?.focus({ preventScroll: true }); }

  shift() {
    const g = this.h.game(), s = g.stats, r = g.rank, N = RANKS[r + 1];
    return [
      el('p', el('b', 'Now: '), this.h.goal() || 'Carry coal.'),
      el('div.stack',
        el('button.btn', { id: 'clockoff', onclick: () => this.h.clockoff() }, 'Clock off'),
      ),
      el('h3', 'This shift'),
      table(row('Time below', clock(g.time)), row('Coal weighed', kg(s.kg)), row('Loads', s.loads), row('Heaviest load', kg(s.best / 10)), row('Scrip earned', s.scrip), row('Swings (clean)', `${s.swings} (${s.clean ? Math.round((s.clean / Math.max(1, s.swings)) * 100) : 0}%)`), row('Falls', s.falls)),
      el('h3', 'Standing'),
      table(row('Grade', RANKS[r].name), row('Career total', `${g.save.kg} kg`), N ? row(`To ${N.name}`, `${N.kg - g.save.kg} kg`) : null, row('Scrip in hand', g.save.scrip), row('Crew', this.h.netLabel())),
      s.best ? el('p', el('small', 'Your heaviest load is entered for the leaderboard when you clock off, if you opted in.')) : null,
      el('p', el('small', 'Progress is kept each time you are paid. Coal still on your back stays below.')),
    ];
  }

  settings() {
    const S = this.h.settings, out = [];
    for (const [head, opts] of OPTIONS) {
      out.push(el('h3', head));
      for (const [k, label, note, kind] of opts) {
        if (kind === 'desk' && this.h.device() === 'touch') continue;
        const id = 'set-' + k;
        let c;
        if (kind === 'quality') {
          c = el('select', { id, onchange: (e) => { S.quality = e.target.value; this.h.changed(k); } }, QUALITIES.map(([v, n]) => el('option', { value: v }, v === 'auto' ? `${n} (${this.h.quality()})` : n)));
          c.value = S.quality;
        } else if (Array.isArray(kind)) {
          c = el('input', { id, type: 'range', min: kind[0], max: kind[1], step: kind[2], value: S[k], oninput: (e) => { S[k] = +e.target.value; this.h.changed(k); } });
        } else {
          c = el('button.btn', { id, 'aria-pressed': String(!!S[k]), onclick: () => { S[k] = !S[k]; c.setAttribute('aria-pressed', String(S[k])); c.textContent = S[k] ? 'On' : 'Off'; this.h.changed(k); this.h.click(); } }, S[k] ? 'On' : 'Off');
        }
        out.push(el('div.opt', el('label', { for: id }, label, note ? el('small', note) : null), c));
      }
    }
    return out;
  }

  keys() {
    const S = this.h.settings, note = this.swapped; this.swapped = '';
    return [
      el('p', note || 'Choose an action, then press a key. Arrow keys also walk and turn; the left mouse button works.'),
      Object.entries(BINDS).map(([a, [, label]]) => el('div.opt', el('span.l', label), el('button.btn', { id: 'key-' + a, onclick: (e) => { this.binding = a; e.currentTarget.textContent = 'Press a key…'; } }, keyName(S.keys[a])))),
      el('div.stack', el('button.btn', { id: 'keys-reset', onclick: () => { S.keys = defaultKeys(); this.h.changed('keys'); this.select('keys'); } }, 'Restore defaults')),
    ];
  }

  help() {
    const dev = this.h.device(), K = (a) => kbd(keyName(this.h.settings.keys[a]));
    const c = (keys, touch, pad) => (dev === 'touch' ? el('b', touch) : dev === 'pad' ? kbd(pad) : keys);
    const dl = (...pairs) => el('dl', pairs.map(([a, b]) => [el('dt', a), el('dd', b)]));
    return el('div.help',
      el('p', 'The Company wants coal at the weighbridge. The coal is at the bottom of the hill. You are the transport.'),
      el('h3', '1 · Hew'),
      dl([c(K('work'), 'Swing', 'A'), 'Square up to a coal face. Hold to raise the pick and let go in the gold band. A strike in the bright centre bites deepest.'],
        [c([K('forward'), K('left'), K('back'), K('right')], 'Tap the face', 'L'), 'Aim for the glinting cleat. It moves as the lump loosens, and pays half again.'],
        [c([K('left'), K('right')], 'Wrench', 'A'), 'If the pick lodges, worry it free.'],
        [c(K('work'), 'Lever', 'A'), 'When the lump hangs loose, hold to lever it out.']),
      el('h3', '2 · Heave and pack'),
      dl([c(K('work'), 'Heave', 'A'), 'Hold to lift a lump off the floor.'],
        [c(K('alt'), 'Split', 'X'), 'Knock shale off a dirty lump, or split a big one in two. Splitting costs a little coal.'],
        [c(K('pack'), 'Frame', 'Y'), 'Fit every lump into your frame. Keep the weight low and near the middle. Each complete row is a course: steadier, and 5% more pay. A full frame pays 15% more again.']),
      el('h3', '3 · Haul'),
      dl([c([K('braceL'), K('braceR')], 'Brace', 'LB RB'), 'Lean against a tipping load. Rubble, sleepers, mud and sharp turns all throw you.'],
        [c(K('steady'), 'Both', 'LB+RB'), 'Grip both straps. Slower and tiring, but hard to topple.'],
        [c(K('frame'), 'Rest', '↓'), 'Set the frame down to get your breath back quickly.'],
        [c(K('tea'), 'Tea', '↑'), 'A brew restores wind. It is refilled whenever you are paid.']),
      el('p', 'If you go over, the top lumps spill and roll downhill. They stay yours for a while. Go and fetch them.'),
      el('h3', '4 · Get paid'),
      el('p', 'Unload at the weighbridge. Kilograms carried earn promotion and open deeper, richer seams. Scrip buys better kit at the Company Store. A dull pick bites less; the grindstone is free.'),
      el('h3', 'Mates'),
      el('p', 'Up to eight colliers share a pit. Cut the same lump together: whoever did most keeps it and the others are paid a share. With empty hands you can lend a loaded mate a shoulder, or help them up, and a lump you give up on the packing board is anyone’s. Everything weighed fills the crew wagon, and each wagon pays for works that make the pit easier.'),
      dl([c(K('signal'), 'Call', '←'), 'Call out to the crew.']),
      el('h3', 'What coal fetches'),
      table(GRADES.map((G, i) => row(`${G.name} · ${SEAM_OF[i]}`, `${G.price} /kg`)), row('Fossil inclusion', '+' + FOSSIL_BONUS)),
    );
  }
}

// ------------------------------------------------------------ in-world paperwork
export class Sheet {
  constructor(h) { this.h = h; this.el = $('sheet'); this.body = $('sheet-body'); this.kind = ''; }
  get open() { return !this.el.hidden; }
  put(kind, kids, narrow) {
    const y = this.kind === kind ? this.body.scrollTop : 0, f = document.activeElement?.id;
    this.kind = kind; this.el.dataset.kind = kind;
    this.body.className = 'paper' + (narrow ? ' narrow' : '');
    this.body.replaceChildren(...kids.flat(3).filter(Boolean));
    this.el.hidden = false; this.body.scrollTop = y;
    const target = (f && this.body.querySelector('#' + f + ':not(:disabled)')) || this.body.querySelector('[data-first]');
    target?.focus({ preventScroll: true });
  }
  close() { this.el.hidden = true; this.kind = ''; delete this.el.dataset.kind; this.body.replaceChildren(); }
  head(co, title, right) { return el('div.sheet-head', el('div', el('div.co', co), el('h2', title)), right); }

  shop(g, note) {
    const wares = KIT_IDS.map((id) => {
      const L = KIT[id], lv = g.save[id], cur = L.levels[lv], next = L.levels[lv + 1];
      return el('div.ware',
        el('small', L.name, el('i.pips', L.levels.slice(1).map((_, i) => (i < lv ? '■' : '□')).join(''))),
        el('b', next ? next.name : cur.name),
        el('span', next ? `${next.text} Now: ${cur.name.toLowerCase()}.` : `${cur.text} Nothing finer in stock.`),
        el('button.btn' + (next && g.save.scrip >= next.cost ? '.primary' : ''), { id: 'buy-' + id, disabled: !next, 'data-short': next && g.save.scrip < next.cost ? 'true' : null, 'aria-label': next ? `Buy ${next.name} for ${next.cost} scrip` : null,
          onclick: () => { const ok = g.purchase(id); this.shop(g, ok ? `One ${next.name.toLowerCase()}. Sign for it.` : `You’re ${next.cost - g.save.scrip} scrip short. The Company does not extend credit.`); } },
          next ? [el('i.coin'), next.cost] : 'Owned'));
    });
    this.put('shop', [
      this.head('Blackhollow Colliery Co.', 'Company Store', el('div.purse', el('i.coin'), el('span', { id: 'purse' }, g.save.scrip))),
      el('div.wares', wares),
      el('div.sheet-foot', el('p', note || '“All goods remain the property of the Company in spirit.”'), el('button.btn.primary', { id: 'sheet-close', 'data-first': true, onclick: () => this.h.close() }, 'Back to work')),
    ]);
  }

  board(g) {
    const r = g.rank, w = g.world, s = g.save;
    this.put('board', [
      this.head('By order of the Manager', 'Notices'),
      el('h3', 'Grades of employment'),
      el('ol.ranks', RANKS.map((R, i) => el('li' + (i < r ? '.done' : i === r ? '.now' : ''), el('span', `${R.kg} kg`), el('b', R.name), el('span', R.note)))),
      el('div.cols',
        el('div', el('h3', 'Prices per kilogram'), table(GRADES.map((G, i) => row(`${G.name} (${SEAM_OF[i]})`, G.price.toFixed(2))), row('Fossils, each', FOSSIL_BONUS), row('Shale left on', '−20%', 'minus'))),
        el('div', el('h3', 'Your record'), table(row('Carried', `${s.kg} kg`), row('Loads', s.loads), row('Lumps', s.lumps), row('Heaviest load', kg(s.best / 10)), row('Swings of the pick', s.swings), row('Falls recorded', s.falls)))),
      el('h3', `Crew works · ${Math.floor(w.kg / 10)} kg this shift`),
      el('ol.ranks', P.WORKS.map((W, i) => el('li' + (w.wagons > i ? '.done' : w.wagons === i ? '.now' : ''), el('span', `${P.wagonGoal(i)} kg`), el('b', W.name), el('span', W.text)))),
      el('div.sheet-foot', el('p', '“Employees are reminded that the hill is not getting steeper.”'), el('button.btn.primary', { id: 'sheet-close', 'data-first': true, onclick: () => this.h.close() }, 'Back to work')),
    ]);
  }

  summary(g, host) {
    const s = g.stats, r = rankOf(g.save.kg), up = r > s.startRank;
    const verdict = !s.loads ? 'Nil return. The Company notes your attendance.' : s.falls > s.loads ? 'Enthusiastic. Frequently horizontal.' : up ? 'Diligent. Do not expect this in writing again.' : s.clean / Math.max(1, s.swings) > 0.7 ? 'A tidy hand with a pick.' : 'Satisfactory, in the loosest sense.';
    const next = M.DISTRICTS.find((d) => d.rank > r);
    this.put('summary', [
      this.head('Blackhollow Colliery Co. · No. 4 Pit', 'Shift tally'),
      el('div.stamp', up ? 'Promoted' : s.loads ? 'Clocked off' : 'Nil'),
      table(row('Time below', clock(g.time)), row('Loads weighed', s.loads), row('Lumps', s.lumps), row('Distance walked', `${Math.round(s.walked)} m`), row('Swings', s.swings), row('Falls', s.falls),
        row('Heaviest load', kg(s.best / 10)), row('Scrip earned', s.scrip, 'plus'), row('Coal carried', kg(s.kg), 'total')),
      el('p', el('b', 'Grade: '), RANKS[r].name, next ? `. ${RANKS[next.rank].kg - g.save.kg} kg more opens the ${next.name}.` : '.'),
      el('p', el('i', `“${verdict}” — E. Stannard, checkweighman`)),
      el('p', el('small', FOOTS[g.save.loads % FOOTS.length])),
      el('div.stack', el('button.btn.primary', { id: 'again', 'data-first': true, onclick: () => this.h.again() }, 'Another shift'), el('button.btn', { id: 'to-title', onclick: () => this.h.title() }, 'Go home'), host),
    ], true);
  }
}
