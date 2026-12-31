import { T, clamp } from './tuning.js';
import { trace, cells, slots, along, LANTERN } from './rules.js';
import { paintFrame, pigments, makeOrb, atmosphere, glow, star, oval } from './paint.js';
import { crew, raccoon } from './raccoon.js';

const $ = id => document.getElementById(id);
const ease = u => 1 - (1 - clamp(u, 0, 1)) ** 3;
const print = n => n.toLocaleString('en-US');
const text = (id, value) => {
  if ($(id).textContent !== String(value)) $(id).textContent = value;
};
export const point = (x, y) => {
  const r = $('stage').getBoundingClientRect();
  return { x: ((x - r.left) * T.widthPx) / r.width, y: ((y - r.top) * T.heightPx) / r.height };
};
export function layout(trailer) {
  const root = document.body,
    bounds = getComputedStyle(root);
  const inset = k => parseFloat(bounds.getPropertyValue('--' + k)) || 0;
  const w = root.clientWidth - inset('l') - inset('r'),
    h = root.clientHeight - inset('t') - inset('b');
  const compact = !trailer && (w / h < 1.12 || (w < 700 && h > 500));
  const safeTop = compact ? 61 : 0,
    safeBottom = compact ? 50 : 0;
  const scale = Math.min(w / T.widthPx, (h - safeTop - safeBottom) / T.heightPx);
  root.dataset.compact = compact;
  root.dataset.tight = w / scale < 639;
  const x = inset('l') + (w - scale * T.widthPx) / 2;
  const y = inset('t') + safeTop + (h - safeTop - safeBottom - scale * T.heightPx) * 0.38;
  // The wooden landing starts at 88% of the painting. Keep it under the
  // raccoon's feet on tall screens, including with the co-op ledger visible.
  root.style.setProperty('--river-height', `${Math.min(root.clientHeight, (y + 731 * scale) / 0.88)}px`);
  $('stage').style.transform = `translate(${x}px,${y}px) scale(${scale})`;
  const ratio = clamp(window.devicePixelRatio * scale, 1.5, 3);
  const canvas = $('play');
  canvas.width = Math.round(T.widthPx * ratio);
  canvas.height = Math.round(T.heightPx * ratio);
  canvas.getContext('2d').scale(ratio, ratio);
}

const name = (p, me) => (p.seatId === me ? 'You' : crew[p.coat][0]);
function playerRow(p, me, active, left = false) {
  const row = document.createElement('div'),
    i = document.createElement('i'),
    score = document.createElement('b');
  row.className = 'member' + (active ? ' active' : '');
  row.dataset.seat = p.seatId;
  if (active) row.setAttribute('aria-current', 'true');
  i.style.setProperty('--colour', crew[p.coat][1]);
  score.textContent = print(p.points);
  row.append(i, name(p, me) + (left ? ` · away #${p.seatId}` : ''), score);
  return row;
}
function hud(play) {
  let lastScore = -1,
    lastLives = -1,
    roster = '',
    status = '',
    stamp = '';
  const hearts = Array.from({ length: T.maxLives }, () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.innerHTML = '<use href="#heart"/>';
    $('lives').append(svg);
    return svg;
  });
  return (now, input) => {
    const w = play.world,
      here = play.here,
      coop = here.length > 1,
      active = play.active,
      f = play.flight;
    // The hub may have resolved a long bank before the orb reaches its
    // first wall. Reveal the result and the shooter's points together at
    // contact, without delaying presence, turn changes or input.
    let g = w.game;
    if (f && !f.impact && g.shots === f.g.shots) {
      const i = here.findIndex(p => p.seatId === f.player.seatId);
      if (i >= 0) {
        here[i] = f.player;
        g = f.before;
      }
    }
    const left = [...w.players.filter(p => !p.online), ...w.left].filter(p => p.points);
    const seconds = Math.ceil((w.until - now) / 1000);
    const turn = play.mine ? 'Your turn' : `${name(active, play.me)}’s turn`;
    const warn = w.until && seconds <= T.warningMs / 1000 ? ` · ${Math.max(0, seconds)}s` : '';
    text('scoreTitle', coop || left.length || w.earlier ? 'Team score' : 'Score');
    text('stageNo', g.stage);
    text('turn', coop && !play.over ? turn + warn : '');
    text(
      'hint',
      input.cancel
        ? 'Release to cancel'
        : input.drag
          ? 'Release to shoot  ·  Pull back to cancel'
          : play.over
            ? ''
            : coop && !play.mine
              ? `Watching ${name(active, play.me)} aim`
              : input.touch
                ? 'Drag to aim  ·  Tap raccoon to swap'
                : 'Click to shoot  ·  Space to swap'
    );
    const code = [
      play.over,
      play.ready,
      play.online,
      play.mine,
      g.shots,
      play.angle,
      play.current,
      play.next,
      here.length,
      w.turn,
      play.menu,
    ].join(':');
    if (stamp !== code) {
      stamp = code;
      Object.assign(document.body.dataset, {
        screen: play.over ? 'over' : 'play',
        ready: play.ready,
        live: play.online,
        mine: play.mine,
        players: here.length,
        shots: g.shots,
        current: play.current,
        next: play.next,
        angle: play.angle,
        turn: w.turn,
      });
    }
    if (g.score !== lastScore) {
      text('score', print(g.score));
      $('score').style.fontSize = g.score >= 1e6 ? '23px' : '';
      const { reduced, trailer } = document.body.dataset;
      if (lastScore >= 0 && g.score > lastScore && reduced !== 'true' && trailer !== 'true')
        $('score').animate(
          [{ transform: 'scale(1)' }, { transform: 'scale(1.16)', color: '#ffce6d' }, { transform: 'scale(1)' }],
          { duration: 285 }
        );
      lastScore = g.score;
    }
    if (g.lives !== lastLives) {
      lastLives = g.lives;
      hearts.forEach((h, i) => h.classList.toggle('empty', i >= g.lives));
      $('lives').setAttribute('aria-label', `${g.lives} of ${T.maxLives} lives`);
      $('lives').dataset.count = g.lives;
    }
    const id = JSON.stringify([here, left, w.earlier, w.active, play.me]);
    if (id !== roster) {
      roster = id;
      $('roster').replaceChildren(...(coop ? here.map(p => playerRow(p, play.me, p.seatId === w.active)) : []));
      const ledger = here.map(p => playerRow(p, play.me, p.seatId === w.active));
      for (const p of left) ledger.push(playerRow(p, play.me, false, true));
      if (w.earlier) ledger.push('Earlier guests · ' + print(w.earlier));
      ledger.push('Total · ' + print(g.score));
      $('points').replaceChildren(...ledger);
      $('roster').dataset.away = w.earlier + left.reduce((s, p) => s + p.points, 0);
    }
    const label = coop ? `${here.length} live` : 'Solo';
    if (status !== label + play.online) {
      status = label + play.online;
      text('status', label);
      text(
        'mode',
        coop
          ? 'Live co-op · ' + here.length + ' of 4 players'
          : play.online
            ? 'Playing solo. Other players on this page join automatically.'
            : 'Playing locally. No connection needed.'
      );
    }
    if ($('over').hidden === play.over) $('over').hidden = !play.over;
    if (play.over) {
      text('why', g.board.slice(-T.columns).some(Boolean) ? 'Bubbles reached the pier' : 'Out of hearts');
      text('result', `Stage ${g.stage}  ·  ${print(g.score)} points`);
      text(
        'retry',
        !play.mine ? `${name(active, play.me)} can restart${warn}` : play.pending ? 'Starting…' : 'Play again'
      );
      $('retry').disabled = !play.mine || !!play.pending;
    }
  };
}

export function view(play, prefs, input) {
  const c = $('play').getContext('2d'),
    pose = raccoon($('host')),
    breeze = atmosphere($('breeze')),
    updateHud = hud(play);
  const sprites = pigments.map((p, i) => p && makeOrb(i));
  paintFrame($('frame'));
  document.fonts.ready.then(() => paintFrame($('frame')));
  const { muzzleXpx: mx, muzzleYpx: my, nextXpx: nx, nextYpx: ny } = T;
  const orb = (i, x, y, r = 22, sy = 1) => {
    const w = (r * 24) / 22;
    c.drawImage(sprites[i], x - w, y - w * sy, w * 2, w * 2 * sy);
  };
  function label(msg, x, y, colour, size) {
    c.font = `700 ${size}px Barlow, sans-serif`;
    c.textAlign = 'center';
    c.lineJoin = 'round';
    c.lineWidth = 5;
    c.strokeStyle = '#231431ec';
    c.strokeText(msg, x, y);
    c.fillStyle = colour;
    c.fillText(msg, x, y);
  }
  function trail(ray, t, colour) {
    const light = pigments[colour][0],
      dot = play.mine ? '#fffad8' : '#bcfff4';
    c.save();
    for (let i = 1; i < ray.path.length - 1; i++) {
      const p = ray.path[i];
      glow(c, p.x, p.y, 21, light);
      star(c, p.x, p.y, 11, '#fffdcd');
    }
    c.beginPath();
    for (const p of ray.path) c.lineTo(p.x, p.y);
    c.lineWidth = 2;
    c.strokeStyle = light + '47';
    c.stroke();
    for (let s = T.dotStartPx + ((t * T.dotSpeedPxPerSec) % T.dotGapPx); s < ray.length - 13; s += T.dotGapPx) {
      const p = along(ray, s);
      glow(c, p.x, p.y, 8, light + 'cc');
      oval(c, p.x, p.y, 3.15, 3.15, dot);
    }
    const p = ray.target;
    if (p) {
      c.globalAlpha = 0.47;
      orb(colour, p.x, p.y, 21);
      c.globalAlpha = 1;
      c.setLineDash([5, 4]);
      c.lineDashOffset = -t * 8;
      c.lineWidth = 2.2;
      c.strokeStyle = dot;
      c.beginPath();
      c.arc(p.x, p.y, 20, 0, 2 * Math.PI);
      c.stroke();
    }
    c.restore();
  }
  function particles(f, t, motion) {
    const dt = t - f.hit,
      { target } = f.ray,
      tx = target?.x ?? mx,
      ty = target?.y ?? my - 80;
    // On contact compress only the struck orb. Keep the plume, points and
    // sound running through the brief stop; collision geometry never moves.
    for (const i of f.popped) {
      const k = f.before.board[i] || f.colour,
        p = cells[i],
        lamp = k === LANTERN;
      const delay = T.stopSec + Math.min(5, Math.hypot(p.x - tx, p.y - ty) / T.diameterPx) * T.rippleSec;
      const u = (dt - delay * motion) / T.popSec;
      if (u > 1) continue;
      if (u < 0) {
        const hit = p === target;
        orb(k, p.x, p.y, hit ? 25 : 22, hit ? 0.81 : 1);
        continue;
      }
      const r = 22 * (1 + 0.28 * Math.sin(u * 6)) * (1 - u ** 2);
      orb(k, p.x, p.y, r);
      c.save();
      c.globalAlpha = (((1 - u) * prefs.flash) / 100) * T.flashAlpha * motion;
      oval(c, p.x, p.y, r, r, '#fff9d4');
      c.restore();
      if (!motion) continue;
      for (let j = 0; j < 7; j++) {
        const a = (j * Math.PI * 2) / 7 + i,
          v = (lamp ? 78 : 36) * ease(u);
        star(
          c,
          p.x + Math.cos(a) * v,
          p.y + Math.sin(a) * v + 9 * u * u,
          (1 - u) * 6,
          j % 2 ? '#fff0bb' : pigments[k][0]
        );
      }
    }
    for (const i of f.dropped) {
      const p = cells[i],
        u = Math.max(0, dt - T.dropDelaySec - T.dropStaggerSec * (i % 8));
      c.save();
      c.globalAlpha = 1 - clamp(u / (motion ? T.cascadeSec : 0.16), 0, 1);
      const x = p.x + motion * u * Math.sin(7 * i) * 90,
        y = p.y + motion * u * ((u * T.gravityPxPerSec2) / 2 - 70 - (i % 40));
      orb(f.before.board[i], x, y, 21 * (1 - clamp(u, 0, 1) * 0.44));
      c.restore();
    }
    c.save();
    c.globalAlpha = 1 - clamp((dt - T.floatSec * 0.68) / (0.32 * T.floatSec), 0, 1);
    const x = clamp(tx, 100, 380),
      y = ty + 55 - 42 * ease(dt / T.floatSec) * motion;
    const by = name(f.player, play.me);
    label(
      f.points ? `${by} +${print(f.points)}` : target?.r === T.rows - 1 ? 'At the pier' : '−1 heart',
      x,
      y,
      f.points ? '#fff3bd' : '#ffbcb2',
      26
    );
    if (f.dropped.length || f.bank || f.g.combo > 1)
      label(
        [
          f.bank ? 'BANK' : '',
          f.dropped.length ? `${f.dropped.length} DROPPED` : '',
          f.g.combo > 1 ? `${f.g.combo} IN A ROW` : '',
        ]
          .filter(Boolean)
          .join('  ·  '),
        x,
        y + 20,
        '#ffcb72',
        16
      );
    if (f.cleared) label(`Stage ${f.g.stage}`, 240, 415, '#ffdb78', 38);
    c.restore();
  }
  let prevBoard, prevAngle, ray;
  return (now, alpha = 0) => {
    const time = play.time + alpha,
      still = prefs.reduced,
      motion = still ? 0 : 1,
      t = time * motion;
    const f = play.flight,
      last = play.effects.at(-1),
      since = last ? time - last.hit : Infinity;
    const angle = (f?.angle ?? play.angle) / 1000;
    const released = f && !f.impact;
    const game = f?.g ?? (play.pending?.action === 'shoot' && !play.restoring ? play.prediction : play.game);
    const board = released ? f.before.board : game.board;
    const joy = last?.points && since < T.joySec ? Math.sin((Math.PI * since) / T.joySec) : 0;
    const kick = f ? Math.sin(Math.PI * clamp((time - f.at) / T.loadSec, 0, 1)) : 0;
    const trauma =
      (motion * Math.max(0, 1 - since / T.traumaSec) ** 2 * (last?.points ? 1 : 0.28) * T.shakePx * prefs.shake) /
      100;
    breeze(time, still);
    updateHud(now, input);
    pose(
      (f?.player ?? play.active).coat,
      angle,
      (t + 1.6) % T.blinkIntervalSec < T.blinkSec,
      1.8 * Math.sin((6.28 * t) / T.breathSec),
      Math.sin(t * 2.2),
      joy * motion,
      kick * motion
    );
    c.clearRect(0, 0, T.widthPx, T.heightPx);
    c.save();
    c.translate(trauma * Math.sin(t * 83), trauma * Math.cos(t * 71));
    if (board.slice(-T.columns * 2).some(Boolean)) {
      c.save();
      c.beginPath();
      c.setLineDash([7, 8]);
      c.moveTo(22, 551);
      c.lineTo(458, 551);
      c.lineWidth = 2;
      c.strokeStyle = '#ff956fb3';
      c.stroke();
      c.restore();
    }
    const enter = f?.cleared && f.impact ? ease((time - f.hit - T.stageSec + T.stageInSec) / T.stageInSec) : 1;
    c.save();
    c.globalAlpha = enter;
    for (const p of slots) {
      const k = board[p.i];
      if (!k) continue;
      const y = p.y - (1 - enter) * motion * 62;
      if (k === LANTERN) glow(c, p.x, y, 36 + 3 * Math.sin(t * 3), '#ffbb43');
      const impact = last && !last.points && last.ray.target === p && since < T.squashSec;
      const squash = impact ? motion * Math.sin((since * Math.PI) / T.squashSec) * T.squashRatio : 0;
      orb(k, p.x, y, 22 * (1 + squash), 1 - squash * 1.6);
    }
    c.restore();
    if (!f && play.game.lives && !input.cancel && !play.waiting) {
      if (prevBoard !== board || prevAngle !== play.angle) {
        ray = trace(board, play.angle);
        prevAngle = play.angle;
        prevBoard = board;
      }
      trail(ray, t, play.current);
    }
    for (const e of play.effects) particles(e, time, motion);
    c.restore();
    if (released) {
      for (let i = 5; i >= 0; i--) {
        const dist = (time - f.at - (T.trailSec * i) / 5) * T.shotPxPerSec;
        if (dist < 0) continue;
        const p = along(f.ray, dist);
        if (i) glow(c, p.x, p.y, (6 - i) * 5, pigments[f.colour][1] + '66');
        else orb(f.colour, p.x, p.y, 23 + kick * 5, 1 + kick * 0.12 * motion);
      }
    }
    const load = f ? clamp((time - f.hit - T.stopSec) / T.loadSec, 0, 1) : 1;
    // Keep the promised reserve in its cradle throughout the shot. If its
    // colour disappeared on impact, grow the replacement in the paw instead.
    const reserve = f && (f.colour === f.before.current ? f.before.next : f.before.current);
    if (!load) return orb(reserve, nx, ny, 24);
    const [held, spare] = play.swap ? [game.next, game.current] : [game.current, game.next];
    const rolling = motion && held === reserve;
    const swap = motion && !f ? 1 - ease((time - play.switched) / T.swapSec) : 0;
    const sw = rolling ? 1 - ease(load) : swap;
    const x = mx + (nx - mx) * sw,
      y = my + (ny - my) * sw - Math.sin(Math.PI * sw) * 38;
    glow(c, x, y, 55, pigments[held][1] + '94');
    orb(held, x, y, (29 - 5 * sw) * (rolling ? 1 : ease(load)));
    orb(
      spare,
      nx + (mx - nx) * swap,
      ny + (my - ny) * swap + Math.sin(Math.PI * swap) * 38,
      (24 + 5 * swap) * ease(load)
    );
  };
}
