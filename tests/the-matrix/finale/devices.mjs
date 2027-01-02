// Every finale overlay, for checking at phone, tablet and desktop sizes.
// node tests/the-matrix/finale/shots.mjs tests/the-matrix/finale/devices.mjs --devices 1280x720,390x844t,844x390t,820x1180t,1180x820t --q low --dir /tmp/dev
const U = (out, ch, beat, until, after = 0.8, x = {}) => ({ out, ch, beat, until, after, settle: 2, hud: true, ...x });
const K = (out, ch, beat, kind, after = 1, x) => U(out, ch, beat, `g.ui.activity?.kind==='${kind}'`, after, x);
export default [
  K('a1-struggle', 'subway', 6, 'struggle', 0.5), U('a2-ecg-inset', 'subway', 5, 'g.ui.screen', 1), K('a3-parry', 'subway', 7, 'parry', 0.9),
  U('b1-code', 'chase', 0, 'g.ui.screen', 0.4), U('b2-alert', 'chase', 0, "g.ui.screen?.text==='PROXIMITY ALERT'", 0.5), K('b3-scope', 'chase', 1, 'seek', 0.5),
  K('c1-steady', 'fire-escape', 3, 'steady', 1.5), K('c2-trace', 'fire-escape', 3, 'seek', 0.8), K('c3-turret', 'fire-escape', 5, 'turret', 2),
  K('c4-turret-sub', 'fire-escape', 5, 'turret', 2, { eval: "g.say('breach.4',{wait:false});" }),
  U('d1-ecg', 'the-one', 1, 'g.ui.screen', 1), K('d2-hold', 'the-one', 2, 'hold', 0.6), K('d3-heartbeat', 'the-one', 2, 'heartbeat', 2.6),
  K('d4-pluck', 'the-one', 3, 'seek', 0.2), K('d5-parry', 'the-one', 4, 'parry', 1.25),
  K('e1-prompt', 'flight', 0, 'prompt', 0.55), U('e2-trace', 'flight', 0, "g.ui.screen?.phase==='trace'", 3), K('e3-relays', 'flight', 0, 'seek', 1.2),
  U('e4-fail', 'flight', 0, "g.ui.screen?.phase==='fail'", 12), U('e5-choice', 'flight', 0, 'g.ui.choices', 0.05, { setup: 'T.each(g=>{if(g.ui.choices)g.auto=false;});' }),
  K('f1-survey', 'flight', 1, 'survey', 0.4), K('f2-survey-note', 'flight', 1, 'survey', 1.6),
  K('g1-fly', 'flight', 2, 'fly', 2.5), U('g2-fly-clean', 'flight', 2, "g.ui.activity?.kind==='fly'&&g.ui.activity.i>=2", 0.3, { eval: "g.ui.activity.msg='Clean ×2';g.ui.activity.msgT=1.2;" }),
  U('g3-free', 'flight', 2, 'g.ui.choices', 2, { setup: 'T.each(g=>{if(g.ui.choices){g.auto=false;g.input.choice=1;}});' }),
  U('g4-title', 'flight', 2, "g.ui.screen?.text==='THE MATRIX'", 3.5),
];
