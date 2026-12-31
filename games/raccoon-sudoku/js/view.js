import { icon, scenery, logo, scene, avatar } from './art.js';
import { cells, coord, patch, peers } from './sudoku.js';
import { rules, feel } from './tuning.js';

export const $ = id => document.getElementById(id);
const text = (el, value) => { if (el.textContent !== value) el.textContent = value; };
export const pressed = (id, yes) => $(id).setAttribute('aria-pressed', String(yes));
const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const marks = { '?': '', x: '×', '.': '·', o: '○', '!': '!' };
const labels = { '?': 'unknown', x: 'popped', '.': 'clear', o: 'miss', '!': 'found' };
export const rivalName = (i, solo) => solo ? 'Mochi' : ['Momo', 'Yuzu', 'Sora', 'Hana', 'Nori', 'Pocky', 'Kiki', 'Boba'][i];

export function prepare() {
  for (const node of document.querySelectorAll('[data-icon]')) node.outerHTML = icon(node.dataset.icon);
  $('bay').innerHTML = scenery();
  document.querySelector('h1').innerHTML = logo();
  $('scene').innerHTML = scene();
  for (const node of document.querySelectorAll('.portrait')) node.innerHTML = avatar(node.id === 'rival');
  for (const id of ['board', 'radar']) {
    $(id).innerHTML = cells.map(i => `<button data-cell="${i}" tabindex="-1"></button>`).join('');
  }
  $('numbers').insertAdjacentHTML('afterbegin', digits.map(n => `<button data-digit="${n}">${n}</button>`).join(''));
  $('letters').innerHTML = [...'ABCDEFGHI'].map(c => `<span>${c}</span>`).join('');
  $('rows').innerHTML = digits.map(n => `<span>${n}</span>`).join('');
  $('meter').innerHTML = '<i></i>'.repeat(rules.capacity);
  for (const id of ['hearts', 'enemy-hearts']) $(id).innerHTML = icon('heart').repeat(rules.hearts);
}

export function renderGrid(m, ui, now) {
  const value = m.grid[ui.cell], nearby = peers[ui.cell];
  const inked = m.players[m.me].shieldUntil > now;
  for (const i of cells) {
    const button = $('board').children[i], fixed = m.clues[i] !== '0', has = m.grid[i] !== '0';
    const chosen = i === ui.cell, wrong = !has && ui.wrong?.cell === i;
    const pending = ui.pending?.kind === 'place' && ui.pending.cell === i;
    const dirty = inked && m.ink.includes(i);
    const cls = [chosen && 'chosen', nearby.includes(i) && 'peer', has && value === m.grid[i] && 'same',
      fixed ? 'clue' : has && 'placed', wrong && 'wrong', dirty && 'ink', pending && 'pending'].filter(Boolean).join(' ');
    if (button.className !== cls) button.className = cls;
    const digit = has ? m.grid[i] : wrong ? ui.wrong.digit : pending ? ui.pending.digit : '';
    const notes = !digit && ui.notes[i]?.size ? ui.notes[i] : null;
    const label = `${coord(i)}: ${dirty ? 'ink' : digit || (notes ? 'notes ' + [...notes].join(' ') : 'empty')}`;
    if (button.getAttribute('aria-label') !== label || button.dataset.digit !== String(digit)) {
      button.setAttribute('aria-label', label);
      button.dataset.digit = digit;
      if (notes) {
        button.innerHTML = '<span class="jots">' + digits.map(n => `<i>${notes.has(n) ? n : ''}</i>`).join('') + '</span>';
      } else button.textContent = digit;
    }
    if (button.tabIndex !== (chosen ? 0 : -1)) button.tabIndex = chosen ? 0 : -1;
  }
  for (const n of digits) $('numbers').children[n - 1].classList.toggle('done', m.grid.split(n).length === 10);
  pressed('notes', ui.pencil);
}

export function aim(ui) {
  const area = ui.cursor == null ? [] : ui.splash ? patch[ui.cursor] : [ui.cursor];
  for (const i of cells) $('radar').children[i].classList.toggle('aim', area.includes(i));
}

function health(id, hp) {
  const node = $(id);
  node.dataset.hp = hp;
  node.setAttribute('aria-label', `${hp} hearts`);
  Array.from(node.children, (el, i) => el.classList.toggle('lost', i >= hp));
}

export function render(m, ui, now, solo) {
  const them = m.players[ui.target], me = m.players[m.me];
  renderGrid(m, ui, now);
  for (const i of cells) {
    const btn = $('radar').children[i], mark = them.radar[i];
    if (btn.dataset.mark === mark) continue;
    btn.dataset.mark = mark;
    btn.classList.toggle('fog', mark === '?');
    btn.textContent = marks[mark];
    btn.setAttribute('aria-label', `Fire ${coord(i)}: ${labels[mark]}`);
  }
  aim(ui);
  health('hearts', me.hp); health('enemy-hearts', them.hp);
  text($('solved'), `${me.solved} / ${rules.gaps}`);
  text($('enemy-solved'), `${them.solved} / ${rules.gaps}`);
  const name = rivalName(them.index, solo);
  text($('name'), name);
  text($('my-name'), solo ? 'You' : `You · ${rivalName(m.me, false)}`);
  const other = ui.radar ? me : them;
  text($('peek'), `${ui.radar ? 'You' : name} ${other.solved}/${rules.gaps} · ${other.hp} ♥`);
  $('prev').hidden = $('next').hidden = m.players.filter(p => p.hp && p !== me).length < 2;
  text($('energy'), `${m.charge}/${rules.capacity}`);
  text($('bank'), String(m.charge));
  Array.from($('meter').children, (el, i) => el.classList.toggle('on', i < m.charge));
  $('to-radar').classList.toggle('ready', m.charge >= rules.shot);
  pressed('shot', !ui.splash); pressed('splash', ui.splash);
  pressed('to-board', !ui.radar); pressed('to-radar', ui.radar);
  document.body.dataset.side = ui.radar ? 'radar' : 'board';
}

export function status(m, ui, now, elapsedMs, warning, offline) {
  const me = m.players[m.me], enemy = m.players[ui.target];
  const remaining = deadline => Math.ceil((deadline - now) / 1000);
  const guard = p => p.shieldUntil > now ? `Shield ${remaining(p.shieldUntil)}s` : '';
  text($('guard'), guard(enemy) || (warning ? 'Aiming!' : ui.away?.has(enemy.id) ? 'Away' : 'Rival'));
  text($('combo'), guard(me) || (m.comboUntil > now ? `×${m.combo} combo` : ''));
  const sec = Math.max(0, Math.floor(elapsedMs / 1000));
  text(document.querySelector('time'), `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`);
  const cost = ui.splash ? rules.splash : rules.shot;
  let msg = ui.message, tone = ui.tone;
  if (offline) { msg = 'Reconnecting…'; tone = 'bad'; }
  else if (warning) { msg = 'Mochi is lining up a shot!'; tone = 'bad'; }
  else if (now >= ui.messageUntil) {
    tone = '';
    if (ui.radar) {
      if (guard(enemy)) msg = `Wait for their shield · ${remaining(enemy.shieldUntil)}s`;
      else if (m.charge < cost) msg = `Solve for ${cost - m.charge} more charge`;
      else msg = `Tap radar to fire${ui.cursor == null ? '' : ' · ' + coord(ui.cursor)}`;
    } else if (ui.pencil) msg = 'Notes on · Tap a digit to mark or erase';
    else if (m.charge >= rules.shot) { msg = m.charge >= rules.splash ? 'Paw Splash ready! Pick a radar square' : 'Shot ready! Pick a radar square'; tone = 'good'; }
    else msg = me.solved === 0 ? 'Fill two squares to charge your first shot' : 'Keep solving to charge a shot';
  }
  if ($('notice').dataset.tone !== tone) $('notice').dataset.tone = tone;
  text($('notice'), msg);
}

let lastFlash = -Infinity;
export function impact(id, i, positive, prefs) {
  const cell = $(id).children[i];
  if (!cell?.offsetWidth || prefs.reduced) return;
  if (!positive && prefs.shake) {
    const dx = feel.shakePx * prefs.shake / 100;
    $(id).animate([0, 1, -.8, .55, -.25, 0].map(n => ({ transform: `translateX(${n * dx}px)` })), feel.shakeMs);
  }
  if (prefs.flash && performance.now() - lastFlash > feel.flashGapMs) {
    lastFlash = performance.now();
    cell.animate([{ filter: `brightness(${1 + prefs.flash / 100})` }, { filter: 'none' }], feel.flashMs);
  }
  cell.animate([{ transform: 'scale(.87)' }, { transform: 'scale(1.08)' }, { transform: 'none' }], feel.popMs);
  if (positive) burst(cell);
}
export function burst(anchor, confetti = false) {
  const bounds = anchor.getBoundingClientRect();
  const colors = ['#ff82ac', '#ffdb56', '#56cbba', '#fff9df'];
  const origin = confetti ? anchor : document.body;
  for (let i = 0; i < (confetti ? 55 : feel.sparks); i++) {
    const flake = document.createElement('span'), angle = Math.random() * Math.PI * 2;
    flake.className = 'spark';
    Object.assign(flake.style, { background: colors[i % colors.length], width: confetti ? '10px' : '7px', height: '7px',
      left: confetti ? `${Math.random() * 97}%` : `${bounds.x + bounds.width / 2}px`,
      top: confetti ? '0' : `${bounds.y + bounds.height / 2}px` });
    origin.append(flake);
    const offset = confetti ? `${Math.cos(angle) * 95}px, 500px` : `${Math.cos(angle) * 43}px, ${Math.sin(angle) * 40}px`;
    flake.animate([{ opacity: 1 }, { transform: `translate(${offset}) rotate(410deg) scale(.35)`, opacity: 0 }], {
      duration: confetti ? feel.confettiMs * (.5 + Math.random() * .5) : feel.burstMs, easing: confetti ? 'ease-in' : 'ease-out',
    }).onfinish = () => flake.remove();
  }
}
