// The live studio audience: shared laughs, ovations, applause calls and fellow viewers on set.
import { Link } from './link.js';
import { NET, ACT, EV, setKey } from '../core/net.js';
import { Actor } from '../core/actor.js';
import { CHAPTERS } from '../core/chapters.js';
import { $ } from './hud.js';

export function createLive({ hud, mix }) {
  const box = $("live"), btn = $("cheer");
  let g = null, view = null, shown = '', t = 0, lastLaugh = -9;
  const ghosts = new Map();
  const name = p => p?.name || 'Someone';
  const say = m => hud.toast(m, 'live');
  const pay = n => { if (g && !g.done) g.award(n, 'live'); };
  const link = new Link({
    join: p => say(`${name(p)} joined the audience`),
    part: p => drop(p.id),
    cheer: p => { say(`${name(p)} applauds you`); mix.sfx('applause', { vol: 0.35 }); pay(100); },
    blooper: p => say(`${name(p)} flubbed a take in ${CHAPTERS[p?.ch]?.title || 'another reel'}`),
    ovation: () => { say('Standing ovation! Double spacebucks!'); mix.sfx('cheer', { vol: 0.6 }); if (g?.player) g.fx('confetti', { at: g.player.head }); },
    call: () => { say('APPLAUSE sign is lit! Cheer now!'); mix.sfx('bell', { vol: 0.6 }); },
    callEnd: (won, mine) => { if (won && mine) { say('The audience roars together!'); mix.sfx('applause', { vol: 0.6 }); pay(1500); } else if (won) say('The audience roared without you.'); },
    event: (k, p) => { const a = ghosts.get(p.id); if (a && g) { a.do(k === EV.perfect ? 'cheerOnce' : 'wave'); if (k === EV.perfect) g.fx('glitter', { at: a.head, scale: 0.5 }); } },
  });
  function drop(id) { const a = ghosts.get(id); if (a) { a.gone = true; ghosts.delete(id); } }
  function clear() { for (const id of [...ghosts.keys()]) drop(id); if (view) view.peers = []; hud.peers = []; }

  function draw() {
    const on = link.live && link.peers.size > 0;
    box.hidden = btn.hidden = !on; document.body.dataset.live = link.live ? String(link.peers.size + 1) : '0';
    if (!on) return;
    const w = link.world, c = w.call, open = c.live && link.n.o !== c.n;
    btn.classList.toggle('hot', open); btn.textContent = open ? '👏 Applaud!' : '👏';
    const key = [link.peers.size, w.laughs, w.until, w.box, c.live, c.by.length, [...link.peers.values()].map(p => p.ch).join()].join();
    if (key === shown) return; shown = key;
    box.textContent = '';
    const add = (tag, text, parent = box) => { const e = document.createElement(tag); e.textContent = text; parent.append(e); return e; };
    add('b', `Audience of ${link.peers.size + 1}`);
    const bar = add('div', ''); bar.className = 'bar'; add('span', w.until ? 'Ovation! 2× pay' : c.live ? `Applause ${c.by.length}/${c.need}` : 'Laugh meter', bar);
    const fill = add('b', '', add('i', '', bar)); fill.style.transform = `scaleX(${w.until ? 1 : w.laughs / NET.goal})`; fill.style.background = '#ffc93c';
    add('div', `House take $${(w.box * 250).toLocaleString('en-US')}`);
    for (const p of [...link.peers.values()].slice(0, 3)) add('div', `${name(p)} · ch. ${p.ch + 1}`);
  }

  return {
    link,
    others: () => [...link.peers.values()].map(p => ({ name: name(p), ch: p.ch })),
    setClient: c => link.setClient(c),
    timeout() { if (!link.client) { link.unavailable = true; if (link.status === 'connecting') link.set('off'); } },
    join(s) { g = s.g; lastLaugh = -9; view = s.V; clear(); link.attach(g, 0); },
    leave() { link.leave(); clear(); g = null; box.hidden = btn.hidden = true; shown = ''; document.body.dataset.live = '0'; },
    cleared() { link.wrapped(); },
    cheer() { const r = link.cheer(); if (r) { mix.sfx('applause', { vol: 0.4 }); say(r === 'answer' ? 'You joined the applause' : 'You cheered the audience'); link.emit(EV.wave); } },
    event(e) {
      if (!link.live) return;
      if (e.type === 'rate' && (e.r === 'perfect' || e.r === 'good')) { if (g?.activity && g.time - lastLaugh < 3) return; lastLaugh = g?.time || 0; link.laugh(e.r === 'perfect' ? 2 : 1); if (e.r === 'perfect') link.emit(EV.perfect); }
      else if (e.type === 'fail') link.blooper();
      else if (e.type === 'merch') link.laugh(3);
    },
    update(dt) {
      if (!g) return;
      link.update(dt); g.bonus = link.live && link.ovation && link.peers.size ? 2 : 1;
      const here = g.cutscene || !g.player ? [] : link.here(setKey(g)).slice(0, 5), seen = new Set();
      for (const p of here) {
        seen.add(p.id); let a = ghosts.get(p.id);
        if (!a || a.g !== g) { a = new Actor(g, 'peer' + p.id, p.id % 2 ? 'extra' : 'extra:b', { solid: false, name: p.name, seed: (p.id % 10) / 10 }); ghosts.set(p.id, a); }
        Object.assign(a, { x: p.x, y: p.y, z: p.z, yaw: p.yaw, speed: p.speed });
        a.loop = p.a === ACT.down ? 'faint' : 'idle';
        if (a.act && (a.act.t += dt) >= a.act.d) a.act = null;
      }
      for (const id of [...ghosts.keys()]) if (!seen.has(id)) drop(id);
      view.peers = hud.peers = [...ghosts.values()];
      if ((t -= dt) <= 0) { t = 0.25; draw(); }
    },
  };
}
