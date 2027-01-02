// A small line-based script for the campaign.
//
//   @set name+flag            change location
//   @cast a b=look c          place the cast (id, or id=look)
//   @enter id[=look] / @exit id
//   @act id clip / @mood id mood / @fx name [id] / @music name / @cam wide|id
//   @lore id id               unlock codex pages
//   > narration
//   ~ Gurgeh's thoughts
//   # a line from the narrator
//   id: dialogue              id(mood): dialogue with a mood
//   ? question                followed by  - answer {fx} [flag] => reply lines on following indented lines
//   !kind arg                 a playable beat: !azad id, !game id, !tac id, !prep id
//   [flag] line / [!flag] line   only when a flag is set / unset

export const COMMANDS = ['set', 'cast', 'enter', 'exit', 'act', 'mood', 'fx', 'music', 'cam', 'lore', 'give', 'flag', 'title', 'stage', 'wait', 'hold', 'pose'];
// @act id gesture plays a gesture once; @pose id clip holds one; @pose all kneel2 bows the bystanders.
export const PLAYS = ['azad', 'game', 'tac', 'prep', 'draft'];

export function parseFx(src) {
  const fx = {};
  for (const m of (src || '').matchAll(/([a-z]+)([+-]\d+|=[a-z]+)/g)) fx[m[1]] = m[2][0] === '=' ? m[2].slice(1) : +m[2];
  return fx;
}

export function parse(src) {
  const out = []; let choice = null, opt = null;
  const lines = src.split('\n');
  for (let n = 0; n < lines.length; n++) {
    const raw = lines[n]; let t = raw.trim();
    if (!t || t.startsWith('//')) continue;
    const indented = /^\s{4,}/.test(raw);
    if (t.startsWith('- ') && choice) {
      let body = t.slice(2), fx = {}, flag = null;
      body = body.replace(/\{([^}]*)\}/, (_, f) => { fx = parseFx(f); return ''; }).replace(/\[([a-z0-9]+)\]/, (_, f) => { flag = f; return ''; }).trim();
      opt = { text: body, fx, flag, then: [] }; choice.opts.push(opt); continue;
    }
    if (!(indented && opt)) { choice = null; opt = null; }
    const list = opt ? opt.then : out;
    let cond = null; const c = t.match(/^\[(!?)([a-z0-9]+)\]\s*/);
    if (c) { cond = { flag: c[2], not: !!c[1] }; t = t.slice(c[0].length); }
    let b, m;
    if (t[0] === '@') { const [cmd, ...args] = t.slice(1).split(/\s+/); if (!COMMANDS.includes(cmd)) throw new Error(`unknown command @${cmd}`); b = { k: cmd, args, text: t.slice(cmd.length + 1).trim() }; if (cmd === 'give') b.fx = parseFx(b.text); }
    else if (t[0] === '!') { const [kind, id] = t.slice(1).split(/\s+/); if (!PLAYS.includes(kind)) throw new Error(`unknown beat !${kind}`); b = { k: 'play', kind, id }; }
    else if (t[0] === '?') { b = { k: 'choice', text: t.slice(1).trim(), opts: [] }; choice = b; }
    else if (t[0] === '>') b = { k: 'say', who: '', text: t.slice(1).trim() };
    else if (t[0] === '~') b = { k: 'say', who: 'think', text: t.slice(1).trim() };
    else if (t[0] === '#') b = { k: 'say', who: 'narr', text: t.slice(1).trim() };
    else if ((m = t.match(/^([a-zA-Z0-9]+)(?:\(([a-z]+)\))?:\s*(.+)$/))) b = { k: 'say', who: m[1], mood: m[2] || '', text: m[3] };
    else throw new Error(`cannot read script line: ${t}`);
    if (cond) b.cond = cond;
    list.push(b);
  }
  return out;
}

export const holds = (b, flags) => !b.cond || (flags.has(b.cond.flag) !== b.cond.not);
export const castOf = args => args.map(a => { const [id, look] = a.split('='); return { id, look: look || null }; });

/** Walk every beat, including those inside choices. */
export function* walk(beats) { for (const b of beats) { yield b; if (b.opts) for (const o of b.opts) yield* walk(o.then); } }

/** The scene in force just before beat `i`, for resuming mid-chapter. */
export function sceneAt(beats, i, flags = new Set()) {
  const st = { set: null, cast: [], music: null, stage: null, poses: [], holds: [] };
  for (const b of beats.slice(0, i)) {
    if (!holds(b, flags)) continue;
    if (b.k === 'set') { st.set = b.args[0]; st.cast = []; st.music = null; st.poses = []; st.holds = []; }
    else if (b.k === 'cast') { st.cast = castOf(b.args); st.poses = []; st.holds = []; }
    else if (b.k === 'pose') st.poses.push(b);
    else if (b.k === 'hold') st.holds.push(b);
    else if (b.k === 'enter') st.cast = st.cast.concat(castOf(b.args));
    else if (b.k === 'exit') st.cast = st.cast.filter(c => !b.args.includes(c.id));
    else if (b.k === 'music') st.music = b.args[0];
    else if (b.k === 'stage') st.stage = +b.args[0];
  }
  return st;
}

export const FX_NAMES = { focus: 'focus', standing: 'standing', insight: 'insight', scout: 'scouting', first: 'extra opening order', lead: 'first move', wager: 'side wager', bonus: 'extra piece', morale: 'full morale', glory: 'glory', atk: 'attack', def: 'defence', pact: 'pact' };
export function fxText(fx, perkName = x => x) {
  return Object.entries(fx).map(([k, v]) => k === 'perk' ? `Study: ${perkName(v)}` : ['focus', 'standing', 'insight', 'glory'].includes(k) ? `${v > 0 ? '+' : '−'}${Math.abs(v)} ${FX_NAMES[k]}` : k === 'atk' || k === 'def' ? `${v > 0 ? '+' : '−'}${Math.abs(v)} ${FX_NAMES[k]} next match` : `${FX_NAMES[k] || k} next match`).join(' · ');
}
