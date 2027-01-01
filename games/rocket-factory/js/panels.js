// Modal panels: pause menu, settings, help, research, production, crew.
import { $, html, esc } from './hud.js';
import { icon } from './icons.js';
import { fmtTime } from './guide.js';
import { phaseDef } from './data.js';
import { CREW, QUALITY } from './view.js';
import { HALF } from './world.js';

export const DEFAULT_PREFS = { muted: false, sfx: 0.8, music: 0.6, shake: 0.7, flash: 0.8, quality: 'auto', reduced: false, haptics: true, guide: true, assist: true, labels: true, ui: 1 };

const HELP = `
<h3>The goal</h3><p>Deliver what each of the five project phases asks for. Every finished phase adds to the rocket on the pad. Then launch your convertible into space.</p>
<h3>Building</h3>
<p><b>Drills</b> sit on deposits. <b>Machines</b> accept belts on any side and push products out of the <b style="color:#ffd75e">yellow arrow</b>. Place one machine’s arrow against another to skip the belt.</p>
<p><b>Belts</b> are free and route themselves. Drag from a machine to its destination, or tap both ends. Crossing belts become bridges. Dragging out of a busy belt adds a splitter.</p>
<p>Removing anything refunds its full cost. Don’t mix different items on a belt into a machine: wrong items jam it. Select the belt and choose <b>Clear items</b>.</p>
<h3>Power &amp; flow</h3><p>Each machine draws power. If demand beats supply, the whole factory slows down. Feed coal to generators. Check the ${icon('flow')} meter for production per minute. <b>Overdrive</b> doubles speed for a short burst.</p>
<h3>Controls</h3>
<div class="keys"><span><kbd>Click</kbd> / tap</span><span>Build or inspect</span><span><kbd>WASD</kbd> / drag</span><span>Move the camera (right-drag always pans)</span>
<span>Wheel / pinch</span><span>Zoom</span><span><kbd>Q</kbd> <kbd>E</kbd> / twist</span><span>Rotate camera</span><span><kbd>R</kbd></span><span>Rotate building</span>
<span><kbd>1</kbd>–<kbd>0</kbd></span><span>Build tools · <kbd>B</kbd> belt · <kbd>Tab</kbd> next recipe</span><span><kbd>X</kbd></span><span>Remove · <kbd>Z</kbd> undo</span>
<span><kbd>H</kbd></span><span>Hint (or pick a goal) · <kbd>Space</kbd> overdrive · <kbd>F</kbd> speed</span><span><kbd>U</kbd> <kbd>G</kbd></span><span>Upgrades · field guide</span>
<span>Arrows + <kbd>Enter</kbd></span><span>Move and confirm the build cursor</span><span><kbd>P</kbd> / long-press</span><span>Ping in co-op</span><span><kbd>M</kbd> <kbd>Esc</kbd></span><span>Mute · back / menu</span></div>`;

export const panels = {
  applyPrefs() {
    const p = this.prefs;
    this.audio.apply();
    this.view.shake = p.reduced ? 0 : p.shake;
    this.view.flash = p.reduced ? Math.min(p.flash, 0.3) : p.flash;
    document.body.classList.toggle('reduced', !!p.reduced);
    document.documentElement.style.setProperty('--ui', p.ui);
  },
  closePanel() { const d = $('panel'); if (d.open) d.close(); this.panel = null; },
  openPanel(kind) {
    const d = $('panel'), body = $('panel-body');
    this.panel = kind;
    this.input.reset(); this.keys.clear();
    $('tip').hidden = true;
    const btn = (id, label, fn, cls = '') => { const b = html(`<button class="btn ${cls}" id="${id}">${label}</button>`); b.onclick = () => { this.audio.play('click'); fn(); }; return b; };
    const stack = (...kids) => { const s = html('<div class="stack"></div>'); s.append(...kids.filter(Boolean)); return s; };
    let title = '', narrow = false;
    body.replaceChildren(); body.onclick = null;
    const inGame = this.screen === 'play';
    const backBtn = () => (this.fromMenu && inGame ? btn('p-back', 'Back', () => this.openPanel('menu')) : null);

    if (kind === 'menu') {
      narrow = true; this.fromMenu = true;
      title = this.mode === 'coop' ? 'Crew menu' : 'Paused';
      const sim = this.sim;
      body.append(html(`<p>${esc(sim.ready ? 'Ready for launch' : phaseDef(sim.phase).name)} · ${fmtTime(sim.tick / 10)} on site${this.mode === 'coop' ? '<br><small>The shared factory keeps running.</small>' : ''}</p>`),
        stack(btn('resume', 'Resume', () => this.closePanel(), 'primary'),
          btn('m-settings', 'Settings', () => this.openPanel('settings')),
          btn('m-help', 'How to play', () => this.openPanel('help')),
          this.mode === 'solo' ? btn('m-coop', `${icon('crew')}Switch to co-op`, () => { this.toTitle(); this.startCoop(); }) : btn('m-crew', `${icon('crew')}Crew`, () => this.openPanel('crew')),
          btn('m-quit', this.mode === 'coop' ? 'Leave crew' : 'Save &amp; quit to title', () => this.toTitle())));
      this.persist();
    } else if (kind === 'settings') {
      title = 'Settings';
      const p = this.prefs;
      const set = (k, v) => { p[k] = v; this.applyPrefs(); this.savePrefs(); };
      const range = (k, label) => { const r = html(`<label class="set"><span>${label}</span><input type="range" id="s-${k}" min="0" max="1" step="0.05" value="${p[k]}"></label>`); r.lastChild.oninput = (e) => set(k, +e.target.value); r.lastChild.onchange = () => this.audio.play('place'); return r; };
      const sw = (k, label, inv) => { const get = () => (inv ? !p[k] : !!p[k]); const r = html(`<div class="set"><span>${label}</span><button class="switch" id="s-${k}" aria-label="${label}" aria-pressed="${get()}">${get() ? 'On' : 'Off'}</button></div>`); r.lastChild.onclick = (e) => { set(k, !p[k]); e.target.setAttribute('aria-pressed', get()); e.target.textContent = get() ? 'On' : 'Off'; this.audio.play('click'); }; return r; };
      const sel = (k, label, opts, num) => { const r = html(`<label class="set"><span>${label}</span><select id="s-${k}">${opts.map(([v, l]) => `<option value="${v}" ${String(p[k]) === String(v) ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`); r.lastChild.onchange = (e) => { set(k, num ? +e.target.value : e.target.value); if (k === 'quality') note.hidden = false; }; return r; };
      const note = html('<p hidden><button class="btn small" id="s-reload">Reload to apply graphics</button></p>');
      note.firstChild.onclick = () => { this.persist(); setTimeout(() => location.reload(), 150); };
      body.append(html('<h3>Sound</h3>'), sw('muted', 'Sound', true), range('sfx', 'Effects volume'), range('music', 'Music volume'),
        html('<h3>Display &amp; comfort</h3>'), sel('quality', 'Graphics', [['auto', 'Auto'], ...Object.entries(QUALITY).filter(([k]) => k !== 'soft').map(([k, q]) => [k, q.label])]), note,
        sel('ui', 'Interface size', [[0.9, 'Small'], [1, 'Default'], [1.15, 'Large'], [1.3, 'Larger']], true),
        range('shake', 'Screen shake'), range('flash', 'Flashes'), sw('reduced', 'Reduce motion'), sw('haptics', 'Vibration'),
        html('<h3>Assists</h3>'), sw('guide', 'Tutorial and tips'), sw('assist', '“Build for me” in hints'), sw('labels', 'Deposit labels'));
      const b = backBtn(); if (b) body.append(html('<p></p>'), stack(b));
    } else if (kind === 'help') {
      title = 'How to play'; body.innerHTML = HELP;
      const b = backBtn(); if (b) body.append(html('<p></p>'), stack(b));
    } else if (kind === 'codex') {
      title = 'Field guide'; body.innerHTML = this.hud.codexHTML() + HELP;
    } else if (kind === 'research') {
      title = 'Upgrades'; body.innerHTML = this.hud.researchHTML();
      body.onclick = (e) => { const b = e.target.closest('[data-up]'); if (b && !this.order({ t: 'up', u: +b.dataset.up })) body.innerHTML = this.hud.researchHTML(); };
    } else if (kind === 'power') {
      title = 'Factory report'; body.innerHTML = this.hud.powerHTML();
    } else if (kind === 'crew') {
      title = 'Crew'; narrow = true;
      const list = this.net.online ? [{ ...this.net.me, name: `${this.net.me.name} (you)` }, ...this.net.peers.values()] : [];
      body.append(html(`<div><p>${list.length ? 'Everyone here builds the same factory and shares one stockpile. Send a friend this page and have them choose <b>Co-op factory</b>.' : 'Not connected to a crew.'}</p><ul class="crewlist"></ul></div>`));
      for (const c of list) { const li = html(`<li><i style="background:${CREW[c.color]}"></i><span></span><span>${c.built} built</span></li>`); li.children[1].textContent = c.name; body.querySelector('ul').append(li); }
      if (list.length === 1) body.append(html('<p><small>You’re first on site. Others drop in automatically.</small></p>'));
      if (list.length) {
        body.append(html('<h3>Quick chat</h3>'));
        const row = html('<div class="row wrap"></div>');
        ['Look here!', 'Build here', 'Need power', 'Nice one!', '🚀', 'Help!'].forEach((t, k) => row.append(btn(`say-${k}`, t, () => { this.closePanel(); this.ping(this.view.cam.x + HALF, this.view.cam.z + HALF, k); }, 'small')));
        body.append(row);
      }
      body.append(html('<p></p>'), stack(
        list.length && (list.length === 1 || this.sim.launches > 0) ? btn('crew-reset', 'Start a fresh crew site', () => this.confirmBox('Start over?', 'This clears the shared crew factory.', 'Start fresh', () => { this.net.reset(); })) : null,
        btn('crew-leave', 'Leave crew', () => this.toTitle())));
    }
    $('panel-title').textContent = title;
    d.classList.toggle('narrow', narrow);
    d.dataset.kind = kind;
    if (!d.open) { d.showModal(); this.audio.play('open'); }
    body.scrollTop = 0;
  },
  confirmBox(title, text, yes, fn) {
    const d = $('panel'), body = $('panel-body');
    this.panel = 'confirm'; body.onclick = null;
    $('panel-title').textContent = title; d.classList.add('narrow'); d.dataset.kind = 'confirm';
    body.innerHTML = `<p>${text}</p><div class="stack"><button class="btn danger" id="yes">${yes}</button><button class="btn" id="no">Cancel</button></div>`;
    $('yes').onclick = () => { this.closePanel(); fn(); };
    $('no').onclick = () => this.closePanel();
    if (!d.open) d.showModal();
    $('no').focus();
  },
};
