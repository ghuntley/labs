// Who moves how. Each entry picks takes from the bank for a character or a kind of body.
//   idle   takes for standing about          keep   share of the keyed stance kept (arms: keepL/keepR)
//   walk, run   gait takes                   style  share of the character's own gait over the neutral one
//   fight  stance takes                      say    preferred conversational takes
//   amp    gesture size                      odd    1 = lean on keyed poses (very unhuman proportions)
//   warcry take for an upright, open-armed `roar`

const KIND = {
  plain: { idle: 'idle0 idle1 idle2 idle3 idle4 idle5 listen0 listen1 listen2 wait0 wait1', keep: 0.15, walk: 'g_walk0 g_walk1 g_walk2 g_brisk', run: 'g_run g_run2', fight: 'fight6 fight10 fight11 fight9' },
  heavy: { idle: 'heavy0 heavy2 wait0', keep: 0.45, walk: 'g_heavy g_strong g_burly', run: 'g_run_heavy', style: 0.8, fight: 'fight4 fight10', brute: 1 },
  brute: { idle: 'heavy0 heavy2 angry0', keep: 0.6, walk: 'g_strong g_burly', run: 'g_run_angry', style: 0.8, fight: 'fight4', brute: 1 },
  swagger: { idle: 'wait0 strut0 listen2', keep: 0.8, walk: 'g_cool0 g_cool1 g_strut', run: 'g_run_proud', style: 0.8, fight: 'sword0' },
  preen: { idle: 'proud0 strut0 wait0', keep: 0.85, walk: 'g_proud g_cool1', run: 'g_run_proud', style: 0.7, fight: 'sword0' },
  slouch: { idle: 'teen0 listen1 idle5', keep: 0.75, walk: 'g_teen g_stroll', run: 'g_run', style: 0.6, fight: 'fight9 fight11' },
  lady: { idle: 'idle0 idle1 idle2 idle3 listen0 listen1 grace0', keep: 0.7, walk: 'g_walk0 g_walk1 g_proud', run: 'g_run', style: 0.5, fight: 'fight6 fight0' },
  prim: { idle: 'idle1 idle2 listen0 proud0', keep: 0.85, walk: 'g_proud g_walk1', run: 'g_run', style: 0.6, fight: 'fight6' },
  old: { idle: 'old1 idle3', keep: 0.5, walk: 'g_slow g_sad', run: 'g_jog', style: 0.6, fight: 'fight4' },
  hips: { idle: 'akimbo wait0', keep: 0.8, walk: 'g_heavy g_brisk', run: 'g_run_heavy', fight: 'fight10' },
  crossed: { idle: 'folded folded2', keep: 0.8, walk: 'g_heavy', run: 'g_run_angry', fight: 'fight10' },
  guard: { idle: 'stiff0 idle0 idle1', keep: 0.8, walk: 'g_formal g_march', run: 'g_run', style: 0.5, fight: 'sword0 shield0' },
  attendant: { idle: 'behind', keep: 0.85, walk: 'g_behind g_formal', run: 'g_run', style: 0.8, fight: 'fight9' },
  sneaky: { idle: 'nervous0 idle4', keep: 0.85, walk: 'g_stealth g_creep', run: 'g_scamper', style: 0.7, fight: 'fight6 fight2' },
  waddle: { idle: 'heavy0 idle2 idle4 idle5 wait0 listen1', keep: 0.3, walk: 'g_heavy g_funny g_child', run: 'g_scamper g_run_heavy', style: 0.7, fight: 'fight9 fight10' },
  bouncy: { idle: 'happy0 idle4 idle5 listen1', keep: 0.3, walk: 'g_child g_jaunty g_elated', run: 'g_run_elated g_scamper', style: 0.7, fight: 'fight9' },
  witch: { idle: 'old1 nervous1', keep: 0.85, walk: 'g_stealth g_sad', run: 'g_run_rushed', style: 0.7, fight: 'magic0' },
  puppet: { idle: 'idle4 listen1', keep: 0.6, walk: 'g_toon g_march', run: 'g_scamper', style: 0.7, fight: 'fight0' },
  cookie: { idle: 'happy0 idle4', keep: 0.9, walk: 'g_child', run: 'g_scamper', style: 0.5, fight: 'fight0', odd: 1 },
  toddler: { idle: 'happy0', keep: 1, walk: 'g_child', run: 'g_scamper', style: 0.5, fight: 'fight9', odd: 1 },
};

const WHO = {
  shrek: { idle: 'heavy0', keep: 0.55, walk: 'g_strong', run: 'g_run_heavy', style: 0.85, fight: 'fight4', say: { neutral: 'say_neutral0 say_neutral2 say_neutral1', angry: 'say_angry0 say_quarrel0 say_angry2', calm: 'say_calm0 say_calm1' }, amp: 1.1, width: 0.06 },
  fiona: { kind: 'lady', idle: 'idle2 idle3 listen1 wait0', keep: 0.25, walk: 'g_brisk g_proud', run: 'g_run', style: 0.5, fight: 'fight0', say: { neutral: 'say_neutral1 say_neutral2 say_chat0F', angry: 'say_angry0 say_angry1' }, amp: 1.05 },
  puss: { idle: 'strut0', keep: 0.85, walk: 'g_strut', run: 'g_run_cat', style: 0.75, say: { neutral: 'say_cool0 say_proud0 say_host0', proud: 'say_proud0 say_host0 say_explain1' }, amp: 1.25 },
  artie: { idle: 'teen0', keep: 0.7, walk: 'g_teen', run: 'g_run2', say: { neutral: 'say_neutral1 say_nervous0 say_neutral3', nervous: 'say_nervous0 say_nervous1' }, amp: 1.15 },
  charming: { idle: 'proud0', keep: 0.9, walk: 'g_proud', say: { neutral: 'say_proud0 say_proud1 say_host0', proud: 'say_host0 say_proud1 say_explain1', angry: 'say_angry1 say_quarrel0' }, amp: 1.3 },
  merlin: { idle: 'idle5 listen2', keep: 0.4, walk: 'g_stroll', say: { neutral: 'say_calm0 say_teach0 say_explain1', proud: 'say_explain1 say_host0' }, amp: 1.25 },
  lillian: { idle: 'idle1', keep: 0.9, walk: 'g_proud', amp: 0.9 },
  hook: { walk: 'g_cool0', say: { neutral: 'say_host1 say_cool0 say_proud1' }, amp: 1.3 },
  wolf: { idle: 'listen2', keep: 0.7, walk: 'g_stroll', amp: 0.8 },
  pig: { idle: 'heavy0 idle4 idle5 listen1 happy0', keep: 0.25, walk: 'g_child g_funny g_heavy', run: 'g_scamper', fight: 'fight6 fight10 fight0', amp: 1.25 },
  dwarf: { idle: 'heavy0 wait0 idle3 idle5 listen0', walk: 'g_heavy g_rushed g_child', run: 'g_run_rushed g_scamper' },
  knight: { idle: 'stiff0 idle0 idle2 behind', keep: 0.6, walk: 'g_formal g_brisk', fight: 'sword0 shield0' },
  pirate: { idle: 'wait0 strut0 heavy2 idle5 listen2', keep: 0.55, walk: 'g_cool0 g_cool1 g_drunk g_strut', run: 'g_run g_run_angry', fight: 'sword0 fight10 fight9' },
  student: { idle: 'idle1 idle3 idle4 idle5 teen0 wait0 wait1 listen0 listen1 listen2', walk: 'g_walk0 g_walk1 g_walk2 g_teen g_cool1', run: 'g_run g_run2 g_run_rushed' },
  gingy: { amp: 1.3 },
  tree: { keep: 0.9, odd: 1 },
  mouse: { odd: 0.7 },
  beauty: { amp: 0.75 },
  snow: { warcry: 'warcry' },
};

export function castFor(fig) {
  const st = fig.rig.style || {}, w = WHO[fig.id] || {};
  const kind = w.kind || (KIND[st.stance] ? st.stance : KIND[st.gait] ? st.gait : 'plain');
  const K = { kind, keep: 0.5, style: 0.6, amp: 1, odd: 0, ...KIND[kind], ...w };
  if (!w.walk && st.gait && KIND[st.gait] && st.gait !== kind) { K.walk = KIND[st.gait].walk; K.run = KIND[st.gait].run; K.style = KIND[st.gait].style ?? K.style; }
  if (!w.fight) {
    if (st.fight === 'kungfu' && kind !== 'waddle') K.fight = 'fight0 fight6';
    else if (st.fight === 'brute') { K.fight = 'fight4 fight10'; K.brute = 1; }
    else if (st.fight === 'magic') K.fight = 'magic0';
    else if (st.fight === 'fence' && !/sword/.test(K.fight)) K.fight = 'sword0';
  }
  if (fig.rig.wide > 0.6) K.brute = 1;
  K.amp *= st.gesture ?? 1;
  return K;
}
