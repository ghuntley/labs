// On-screen stick and buttons. Every finger is tracked on its own, so
// steering, striking and turning the camera work together.
import { shape } from './input.js';

const BTNS = [['strike', 'Strike'], ['counter', 'Counter'], ['evade', 'Evade'], ['heavy', 'Heavy'], ['ki', 'Ki'], ['special', 'Special'], ['charge', 'Charge'], ['rise', '▲'], ['sink', '▼']];

export class TouchUi {
  constructor(app, root, surface) {
    this.app = app; this.root = root; this.inp = app.input; this.els = {}; this.fingers = new Map();
    root.innerHTML = `<div class="stickzone" id="stickzone"><div class="stick"><div class="knob"></div></div></div><div class="pad">${BTNS.map(([a, n]) => `<div class="tb tb-${a}" data-a="${a}" role="button" aria-label="${a === 'rise' ? 'Fly up' : a === 'sink' ? 'Fly down' : n}"><span>${n}</span></div>`).join('')}</div>`;
    this.zone = root.firstChild; this.base = this.zone.firstChild; this.knob = this.base.firstChild;
    for (const el of root.querySelectorAll('.tb')) {
      this.els[el.dataset.a] = el;
      el.addEventListener('pointerdown', e => { e.preventDefault(); this.grab(el, e); this.fingers.set(e.pointerId, { a: el.dataset.a, el }); el.classList.add('down'); this.inp.set('t' + e.pointerId, el.dataset.a, true); });
      this.release(el);
    }
    this.zone.addEventListener('pointerdown', e => {
      e.preventDefault(); if (this.stickId != null) return;
      this.grab(this.zone, e); this.stickId = e.pointerId;
      const r = this.zone.getBoundingClientRect(); this.o = [e.clientX, e.clientY];
      this.base.style.left = `${e.clientX - r.left}px`; this.base.style.top = `${e.clientY - r.top}px`; this.base.classList.add('on');
    });
    this.zone.addEventListener('pointermove', e => {
      if (e.pointerId !== this.stickId) return;
      let x = (e.clientX - this.o[0]) / 55, y = (e.clientY - this.o[1]) / 55; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
      this.knob.style.transform = `translate(${x * 45}px, ${y * 45}px)`;
      this.inp.stick = shape(x, -y, 0.12, 1.2); this.inp.any = performance.now();
    });
    this.release(this.zone);
    // dragging on the open scene turns the camera
    surface.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'touch') return;
      this.inp.touchAt = performance.now(); this.inp.use('touch');
      if (this.lookId != null || !this.inp.enabled) return;
      this.lookId = e.pointerId; this.lp = [e.clientX, e.clientY]; try { surface.setPointerCapture(e.pointerId); } catch { /* gone */ }
    });
    surface.addEventListener('pointermove', e => {
      if (e.pointerId !== this.lookId) return;
      const k = 0.006 * app.prefs.sens; this.inp.look((e.clientX - this.lp[0]) * k, (e.clientY - this.lp[1]) * k); this.lp = [e.clientX, e.clientY];
    });
    this.release(surface);
    this.inp.onClear = () => this.reset();
  }
  grab(el, e) { this.inp.touchAt = performance.now(); this.inp.use('touch'); try { el.setPointerCapture(e.pointerId); } catch { /* gone */ } }
  release(el) {
    const up = e => {
      const f = this.fingers.get(e.pointerId);
      if (f) { this.fingers.delete(e.pointerId); f.el.classList.remove('down'); this.inp.set('t' + e.pointerId, f.a, false); }
      if (e.pointerId === this.stickId) this.dropStick();
      if (e.pointerId === this.lookId) this.lookId = null;
    };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, up);
  }
  dropStick() { this.stickId = null; this.inp.stick = [0, 0]; this.knob.style.transform = ''; this.base.style.left = this.base.style.top = ''; this.base.classList.remove('on'); }
  reset() { for (const f of this.fingers.values()) f.el.classList.remove('down'); this.fingers.clear(); this.dropStick(); this.lookId = null; }
  state(f, sp, canT, stun) {
    const key = `${f.threat}|${f.finisher_ready}|${canT}|${sp}|${f.flying}|${stun}`; if (key === this.key) return; this.key = key;
    const E = this.els;
    E.heavy.firstChild.textContent = stun ? 'Stun' : 'Heavy';
    E.counter.classList.toggle('hot', f.threat === 1); E.evade.classList.toggle('warn', f.threat === 2);
    E.special.classList.toggle('hot', !!f.finisher_ready || !!canT); E.charge.classList.toggle('hot', !!canT);
    E.special.firstChild.textContent = sp === 'Transform' ? 'Power' : sp === 'Ultimate' ? 'Ultra' : sp === 'Finisher' || sp === 'Takedown' ? 'Finish' : 'Burst';
    E.sink.classList.toggle('off', !f.flying);
  }
}
