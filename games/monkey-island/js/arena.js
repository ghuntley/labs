// Presents a refereed cove duel. All outcomes come from the shared world.
import { COVE } from './tuning.js';
import { INSULTS, SORES, FLUBS } from './insults.js';
import { LOOKS, drawPerson, peerLook, coatColor } from './cast.js';
import { W, H, TAU, canvas, lin, rng, dabs } from './paint.js';
import { SCENES } from './scenes.js';
import { lamp, star } from './props.js';
import { approach } from './motion.js';

const EXT = 1400;
const $ = id => document.getElementById(id);
export const pips = (el, n, of) => { el.replaceChildren(...Array.from({ length: of }, (_, i) => { const u = document.createElement('u'); if (i < n) u.className = 'on'; return u; })); el.setAttribute('aria-label', `${n} of ${of}`); };

export class Arena {
  constructor({ stage, audio, onClose }) {
    this.rand = Math.random; this.stage = stage; this.audio = audio; this.onClose = onClose;
    this.cv = $('arena-cv'); this.g = this.cv.getContext('2d');
    $('arena-leave').onclick = () => this.leave();
  }
  get open() { return !!this.d; }
  show(crew, d) {
    this.crew = crew; this.d = d; this.side = d.p.indexOf(crew.me); this.key = ''; this.parts = []; this.t = 0; this.shift = 0; this.tshift = 0; this.sent = false;
    const foe = crew.world.players.find(p => p.id === d.p[1 - this.side]);
    this.foeLook = foe?.look ?? 3; this.names = ['You', crew.name(d.p[1 - this.side])];
    this.f = [{ pose: 'guard', k: 0, x: 0 }, { pose: 'guard', k: 0, x: 0 }];
    $('an-a').textContent = 'You'; $('an-b').textContent = this.names[1];
    $('as-a').textContent = `Sore spot: ${SORES[d.sore[this.side]]}`; $('as-b').textContent = `Sore spot: ${SORES[d.sore[1 - this.side]]}`;
    $('arena').hidden = false; this.audio.music('duel'); this.audio.play('swish');
    this.sync(d);
  }
  close() { if (!this.d) return; this.d = null; $('arena').hidden = true; delete $('arena').dataset.phase; this.onClose(); }
  leave() {
    if (!this.d) return;
    if (this.d.phase === 'done') return this.close();
    const b = $('arena-leave');
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Really yield?'; setTimeout(() => { delete b.dataset.sure; if (this.d && this.d.phase !== 'done') b.textContent = 'Yield'; }, 2500); return; }
    this.crew.send('yield', this.d.id);
  }
  bubble(text, mine, cls = '') {
    const e = document.createElement('div'); e.className = `bubble ${mine ? 'l' : 'r'} ${cls}`; e.textContent = text;
    e.style.setProperty('--c', mine ? '#3ab8d8' : coatColor(this.foeLook)); $('arena-say').append(e);
    this.audio.speak(text, mine ? 210 : 150 + this.foeLook * 22);
  }
  verdict(text, sub) { const e = document.createElement('div'); e.className = 'verdict'; e.textContent = text; if (sub) { const s = document.createElement('small'); s.textContent = sub; e.append(s); } $('arena-verdict').append(e); }
  sync(d) {
    if (!this.d) return;
    if (!d || d.id !== this.d.id) { if (this.d.phase !== 'done') { this.stage.ui.toast('The duel was cut short.', 'news'); this.close(); } return; }
    this.d = d;
    const key = d.turn + d.phase; if (key === this.key) return;
    this.key = key; this.sent = false;
    const me = this.side, op = 1 - me, say = $('arena-say'), list = $('arena-list'), head = $('arena-head'), leave = $('arena-leave');
    pips($('ap-a'), d.s[me], COVE.toWin); pips($('ap-b'), d.s[op], COVE.toWin);
    say.replaceChildren(); list.replaceChildren(); $('arena-verdict').replaceChildren(); $('arena').dataset.phase = d.phase;
    const [A, B] = this.f; for (const f of this.f) { f.pose = 'guard'; f.k = 0; f.talk = 0; f.mood = ''; }
    const iAttack = d.att === me;
    this.span = d.phase === 'attack' ? COVE.attackMs : d.phase === 'answer' ? d.clock : 0;
    const options = (fn, kind) => d.opts.forEach(i => {
      const b = document.createElement('button'); b.className = 'choice'; b.dataset.i = i;
      const s = document.createElement('span'); s.textContent = fn(i); b.append(s);
      if (kind === 'attack' && INSULTS[i].sore === d.sore[op]) { const t = document.createElement('b'); t.className = 'sore'; t.textContent = 'Sore spot!'; b.append(t); b.title = 'Hits their sore spot: less time to answer'; }
      b.onclick = () => { if (this.sent || this.crew.resuming) return; this.sent = true; this.audio.play('click'); this.crew.send('pick', d.id, d.turn, i); list.replaceChildren(); head.textContent = '…'; };
      list.append(b);
    });
    if (d.phase === 'intro') { this.verdict('En garde!', `First to ${COVE.toWin}. Hit a sore spot to rush their answer.`); head.textContent = `You face ${this.names[1]}`; leave.textContent = 'Yield'; delete leave.dataset.sure; this.clash(1); }
    else if (d.phase === 'attack') {
      if (iAttack) { head.textContent = 'Your move. Choose an insult!'; options(i => INSULTS[i].jab, 'attack'); }
      else head.textContent = `${this.names[1]} is sharpening a barb…`;
    } else if (d.phase === 'answer') {
      const att = iAttack ? A : B; att.pose = 'thrust'; att.k = 0.3; att.talk = 1.6; att.mood = 'angry'; this.audio.play('swish');
      this.bubble(INSULTS[d.jab].jab, iAttack, 'solo');
      if (iAttack) head.textContent = `${this.names[1]} is hunting for a comeback…`;
      else { head.textContent = d.clock < COVE.answerMs ? 'Ouch, right in the sore spot! Answer fast!' : 'Fire back with the right comeback!'; options(i => INSULTS[i].back, 'defend'); }
    } else if (d.phase === 'reveal' || d.phase === 'done') {
      const L = d.last;
      if (L && d.why !== 'yield' && d.why !== 'left') {
        const aMine = L.att === me, att = aMine ? A : B, def = aMine ? B : A, won = L.ok !== aMine;
        this.bubble(INSULTS[L.jab].jab, aMine, 'old');
        this.bubble(L.reply >= 0 ? INSULTS[L.reply].back : FLUBS[L.turn % FLUBS.length], !aMine, 'low');
        def.talk = 1.4;
        if (L.ok) { def.pose = 'thrust'; def.k = 1; att.pose = 'recoil'; } else { att.pose = 'thrust'; att.k = 1; def.pose = 'recoil'; }
        this.tshift = Math.max(-60, Math.min(60, this.tshift + (won ? 30 : -30)));
        this.clash(won ? 1.3 : 1);
        if (d.phase === 'reveal') { this.verdict(L.ok ? (L.quick ? 'Lightning riposte!' : 'Riposte!') : won ? 'Struck home!' : 'Ouch!', won ? 'Point to you' : `Point to ${this.names[1]}`); head.textContent = L.ok ? '' : `The comeback was: “${INSULTS[L.jab].back}”`; }
      }
      if (d.phase === 'done') {
        const won = d.win === me; (won ? A : B).pose = 'cheer'; (won ? B : A).pose = 'yield'; (won ? A : B).mood = 'grin';
        this.verdict(won ? 'Victory!' : 'Defeated', d.why === 'left' ? `${this.names[1]} fled the cove` : d.why === 'yield' ? (won ? `${this.names[1]} yields` : 'You yield, gracefully') : `${d.s[me]} – ${d.s[op]}`);
        head.textContent = ''; leave.textContent = 'Back to shore'; delete leave.dataset.sure;
        this.audio.music(null); this.audio.play(won ? 'win' : 'lose');
        if (won) for (let i = 0; i < 60; i++) this.parts.push({ x: 800, y: 400, vx: (this.rand() - 0.5) * 1200, vy: -this.rand() * 700, t: 0, life: 2, c: ['#ffd870', '#ff8a70', '#80e8ff', '#fff'][i % 4] });
        this.result = won;
      }
    }
  }
  clash(p) {
    this.audio.vary('clash', 3); this.flashT = 0.2 * p; this.kick = p;
    for (let i = 0; i < 22 * p; i++) { const a = this.rand() * TAU, v = 200 + this.rand() * 500 * p; this.parts.push({ x: 800 + this.shift, y: 520, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: 0.5, c: '#ffe9a0', spark: 1 }); }
  }
  key1(n) { $('arena-list').children[n]?.click(); }
  frame(dt) {
    if (!this.d) return;
    this.t += dt;
    const d = this.d, left = Math.max(0, d.until - this.crew.now());
    $('arena-clock').firstElementChild.style.transform = `scaleX(${this.span ? Math.min(1, left / this.span) : 0})`;
    $('arena-clock').style.visibility = this.span ? 'visible' : 'hidden';
    const cv = this.cv, dpr = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const g = this.g, tall = h > w;
    // Stand both fighters on the turf, just above the space kept for choices.
    const top = $('arena-top').offsetHeight - (tall ? 20 : 24), floorY = $('arena-bottom').offsetTop - 6;
    const s = Math.min(w / (tall ? 800 : 1100), (floorY - top) / (tall ? 640 : h < 500 ? 470 : 600));
    this.kick = approach(this.kick || 0, 0, 10, dt); this.shift = approach(this.shift, this.tshift, 6, dt); this.flashT = Math.max(0, (this.flashT || 0) - dt);
    const kx = Math.sin(this.t * 70) * 8 * this.kick * this.stage.set.shake;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#1a1430'; g.fillRect(0, 0, w, h);
    const bg = this.backdrop(), bs = Math.max((w + 30) / W, s * 0.95, (floorY + 10) / 790);
    const by = floorY - 800 * bs;
    if (by > 0) { g.fillStyle = '#0c1640'; g.fillRect(0, 0, w, by + 2); }
    g.drawImage(bg, (w - W * bs) / 2 + kx * 0.5, by, W * bs, (H + EXT) * bs);
    g.setTransform(s * dpr, 0, 0, s * dpr, (w / 2 + kx) * dpr - 800 * s * dpr, floorY * dpr - 760 * s * dpr);
    const gap = tall ? 200 : 215;
    this.f.forEach((f, i) => {
      f.talk -= dt;
      const dir = i ? -1 : 1, L = i ? peerLook(this.foeLook) : LOOKS.ned;
      g.save(); g.translate(800 + this.shift - dir * gap, 760); g.scale(1.25 * dir, 1.25);
      drawPerson(g, L, { t: this.t + i, pose: f.pose, k: f.k, talk: f.talk > 0, mood: f.mood, blend: (f.blend ||= {}) }); g.restore();
    });
    if (this.flashT > 0) { g.globalAlpha = Math.min(1, this.flashT * 5) * this.stage.set.flash; star(g, 800 + this.shift, 520, 90, '#fff6d0'); g.globalAlpha = 1; }
    for (const p of this.parts) { p.t += dt; p.vy += 700 * dt; p.x += p.vx * dt; p.y += p.vy * dt; const k = 1 - p.t / p.life; if (p.spark) lamp(g, p.x, p.y, 16 * k + 2, p.c, k); else { g.fillStyle = p.c; g.fillRect(p.x, p.y, 10, 6); } }
    this.parts = this.parts.filter(p => p.t < p.life);
    g.setTransform(1, 0, 0, 1, 0, 0);
    const y0 = floorY * dpr, gr = g.createLinearGradient(0, y0, 0, cv.height); gr.addColorStop(0, 'rgba(18,10,32,0)'); gr.addColorStop(0.5, 'rgba(18,10,32,0.6)'); gr.addColorStop(1, 'rgba(18,10,32,0.9)'); g.fillStyle = gr; g.fillRect(0, y0, cv.width, cv.height - y0);
  }
  backdrop() {
    if (!this.bd) {
      this.bd = canvas(W, H + EXT); const q = this.bd.getContext('2d'), r = rng(12);
      q.fillStyle = lin(q, 0, 800, 0, H + 500, ['#3e4a5c', '#2a2c48', '#1a1430']); q.fillRect(0, 700, W, H + EXT);
      const c = canvas(W, H), p = c.getContext('2d'); SCENES.point.paint(p, null, true);
      p.globalCompositeOperation = 'destination-out'; p.fillStyle = lin(p, 0, 820, 0, 900, ['rgba(0,0,0,0)', 'rgba(0,0,0,1)']); p.fillRect(0, 820, W, 80);
      dabs(q, r, 0, 820, W, 500, '#3a4458', 500, { len: 30, wid: 6, spread: 0.2, amt: 0.2, a: 0.5 });
      q.drawImage(c, 0, 0); q.fillStyle = 'rgba(30,10,50,0.22)'; q.fillRect(0, 0, W, H + EXT);
    }
    return this.bd;
  }
}
