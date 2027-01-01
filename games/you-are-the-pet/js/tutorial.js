// The first minute of a first life. The clock waits while each verb is tried
// once, in safety, on the real rules.
import { ICON } from './content.js';

export function makeTutorial(w) {
  const p = w.me, o = w.owner;
  const S = { freeze: true, safe: true, holdPoop: true, onePress: true, noHack: true, i: -1, since: 0, seen: new Set(), x0: p.x, moved: 0 };
  w.hackOn = false; p.zaps = 0; p.tummy = 40; p.fun = 80; p.digest = 0;
  const saw = k => S.seen.has(k);
  const steps = [
    { id: 'move', prompt: (k, touch) => touch ? 'You live in here now. Waddle around with ◀ ▶' : `You live in here now. Waddle with ${k('move')}`,
      enter() { S.standX = w.W * 0.3; S.noBeep = true; }, done: () => S.moved > 160 },
    { id: 'beep', prompt: k => `Hungry? Your human has the food. Press ${k('beep')} to beep at him!`,
      enter() { S.noBeep = false; S.beep = true; S.pick = 'meds'; S.want = 'meal'; o.rest = 0; o.hold = true; }, done: () => o.state === 'choose' },
    { id: 'steer', prompt: k => `A jab?! No. Get under MEAL and hold ${k('jump')} to bonk his cursor over`,
      enter() { S.beep = false; S.allow = b => b.id === 'meal'; S.noConfirm = true; }, done: () => o.cursor === ICON.meal },
    { id: 'confirm', prompt: () => 'Bonk MEAL again to make him press it. Good human!',
      enter() { S.noConfirm = false; S.good = true; o.hold = false; o.fuse = o.fuseMax = 6; }, done: () => saw('press') },
    { id: 'eat', prompt: () => 'Catch the snacks before they land!',
      enter() { S.want = null; S.allow = () => false; S.good = false; S.holdWatch = true; w.props.filter(q => q.kind === 'meal').forEach((q, i) => { q.vx = i ? 260 : 60; }); }, done: () => p.stats.eaten >= 2 || (w.t - S.since > 14) },
    { id: 'poop', prompt: k => `What goes in must come out. Press ${k('poop')} to poop`,
      enter() { p.digest = 1; S.poop = true; S.holdWatch = false; if (o.state !== 'away') w.leave(true); w.props = w.props.filter(q => q.kind !== 'meal'); }, done: () => saw('poop') },
    { id: 'call2', prompt: k => `Gross. Beep (${k('beep')}) for a cleanup`,
      enter() { S.poop = false; S.holdPoop = false; S.pick = 'cake'; S.want = 'flush'; S.beep = true; o.hold = true; S.seen.clear(); }, done: () => o.state === 'choose' },
    { id: 'flush', prompt: () => 'Cake won’t clean that. Bonk FLUSH, then bonk it again',
      enter() { S.beep = false; S.allow = b => b.id === 'flush'; S.good = true; }, done: () => saw('press') },
    { id: 'hop', prompt: k => `Here it comes! Tap ${k('jump')} to hop over the flush`,
      enter() { S.want = null; S.good = false; S.allow = () => false; o.hold = false; for (const h of w.hazards) if (h.kind === 'wave') { h.t -= 0.6; h.warn += 0.6; } }, done: () => !w.hazards.length },
    { id: 'hack', prompt: () => 'Secret: bonk buttons yourself with Zap. Hack the TOY button!',
      enter() { w.hackOn = true; p.zaps = 0; w.gainZap(p, 2); if (o.state !== 'away' && o.state !== 'leave') w.leave(true); o.state = 'away'; o.cursor = -1; o.att = 0; o.rest = 99; S.noHack = false; S.noBeep = true; S.want = 'toy'; S.pick = null; S.allow = b => b.id === 'toy'; p.fun = 50; }, done: () => saw('hack') },
    { id: 'juggle', prompt: k => `Bop the ball! ${k('kick')} kicks things. And pests.`,
      enter() { S.want = null; S.allow = () => false; S.noHack = true; }, done: () => p.stats.juggles >= 3 || w.t - S.since > 8 },
    { id: 'pest', prompt: k => `A germ! ${k('kick')} to kick it, or jump on it`,
      enter() { w.props = w.props.filter(q => q.kind !== 'ball'); S.germ = w.spawnPest('germ', p.x < w.W / 2 ? w.W - 120 : 120); }, done: () => S.germ.dead },
  ];
  const next = () => {
    S.i++; S.since = w.t; S.standX = undefined;
    if (S.i >= steps.length) return S.end();
    const st = steps[S.i]; S.id = st.id; S.prompt = st.prompt; st.enter?.();
    w.emit('lesson', { id: st.id, i: S.i });
  };
  S.end = () => {
    if (w.script !== S) return;
    w.script = null; w.hackOn = true; o.hold = false; o.rest = Math.min(o.rest, 1); o.next = 3;
    if (o.state === 'choose') o.fuse = Math.min(o.fuse, 1.5);
    p.zaps = Math.max(p.zaps, 1); p.tummy = Math.max(p.tummy, 70); p.fun = Math.max(p.fun, 70);
    w.timers.pest = 12;
    w.emit('lessonDone', {});
  };
  let lx = p.x;
  S.step = (w, dt) => {
    S.moved += Math.abs(p.x - lx); lx = p.x;
    for (const e of w.events) S.seen.add(e.type);
    if (S.id === 'beep' || S.id === 'call2') { if (o.state === 'away') o.rest = Math.min(o.rest, 0); }
    if (S.noBeep) o.att = 0;
    if (S.id === 'confirm' || S.id === 'flush') { if (o.state === 'choose' && o.cursor === ICON[S.want] && o.hold) { o.hold = false; o.fuse = o.fuseMax = 5; } }
    if (S.id === 'eat') for (const q of w.props) q.age = Math.min(q.age, 5);
    if (S.id === 'eat' && w.t - S.since > 1.5 && !w.props.some(q => q.kind === 'meal')) return next();
    if (S.germ && !S.germ.dead && w.t - S.since > 12) w.splat(S.germ, p, 'kick');
    if (steps[S.i].done()) next();
  };
  // Reads this step's events, so callers drain world.events after step().
  w.script = S;
  next();
  return S;
}
