// A small line-based script for the campaign.
//
//   @set name+flag+flag       change location
//   @cast a b=look c@spot     place the cast
//   @enter id / @exit id
//   @go id spot               move an actor to a named spot
//   @act id gesture           play a gesture once
//   @pose id pose             hold a pose
//   @fx name [arg]            one-off effect or sound
//   @show name / @hide name   persistent props or states of the set
//   @music name / @cam shot / @lore id id / @word id id / @title text / @wait s
//   > Grace's narration
//   id: dialogue
//   id~ chords                untranslated Eridian chords (word ids)
//   ? question                followed by  - answer [flag]  and indented replies
//   !play id                  a playable puzzle
//   =cue id: text             a line spoken during the puzzle above
//   [flag] line / [!flag] line

export const COMMANDS = ['set', 'cast', 'enter', 'exit', 'go', 'act', 'pose', 'fx', 'show', 'hide', 'music', 'cam', 'lore', 'word', 'title', 'wait', 'flag', 'chord'];

export function parse(src) {
  const out = []; let choice = null, opt = null, play = null;
  for (const raw of src.split('\n')) {
    let t = raw.trim();
    if (!t || t.startsWith('//')) continue;
    const indented = /^\s{4,}/.test(raw);
    if (t[0] === '=' && play) {
      const m = t.match(/^=(\w+) (\w+):\s*(.+)$/);
      if (!m) throw new Error(`cannot read cue: ${t}`);
      play.cues[m[1]] = [m[2], m[3]]; continue;
    }
    if (t.startsWith('- ') && choice) {
      let flag = null;
      const text = t.slice(2).replace(/\[([a-z0-9]+)\]/, (_, f) => { flag = f; return ''; }).trim();
      opt = { text, flag, then: [] }; choice.opts.push(opt); continue;
    }
    if (!(indented && opt)) { choice = null; opt = null; }
    const list = opt ? opt.then : out;
    let cond = null; const c = t.match(/^\[(!?)([a-z0-9]+)\]\s*/);
    if (c) { cond = { flag: c[2], not: !!c[1] }; t = t.slice(c[0].length); }
    let b, m;
    if (t[0] === '@') { const [cmd, ...args] = t.slice(1).split(/\s+/); if (!COMMANDS.includes(cmd)) throw new Error(`unknown command @${cmd}`); b = { k: cmd, args, text: t.slice(cmd.length + 1).trim() }; }
    else if (t[0] === '!') { b = play = { k: 'play', id: t.slice(1).trim(), cues: {} }; }
    else if (t[0] === '?') { b = choice = { k: 'choice', text: t.slice(1).trim(), opts: [] }; }
    else if (t[0] === '>') b = { k: 'say', who: 'narr', text: t.slice(1).trim() };
    else if ((m = t.match(/^(\w+)~\s*(.+)$/))) b = { k: 'sing', who: m[1], words: m[2].split(/\s+/) };
    else if ((m = t.match(/^(\w+):\s*(.+)$/))) b = { k: 'say', who: m[1], text: m[2] };
    else throw new Error(`cannot read script line: ${t}`);
    if (cond) b.cond = cond;
    list.push(b);
  }
  return out;
}

export const holds = (b, flags) => !b.cond || (flags.has(b.cond.flag) !== b.cond.not);
export const castOf = args => args.map(a => { const [who, spot] = a.split('@'); const [id, look] = who.split('='); return { id, look: look || id, spot: spot || null }; });

/** Walk every beat, including those inside choices. */
export function* walk(beats) { for (const b of beats) { yield b; if (b.opts) for (const o of b.opts) yield* walk(o.then); } }

/** The scene in force just before beat `i`, for resuming mid-chapter. */
export function sceneAt(beats, i, flags = new Set()) {
  const st = { set: null, cast: [], music: null, poses: {}, shown: [], cam: null };
  for (const b of beats.slice(0, i)) {
    if (!holds(b, flags)) continue;
    if (b.k === 'set') Object.assign(st, { set: b.args[0], cast: [], poses: {}, shown: [], cam: null });
    else if (b.k === 'cast') { st.cast = castOf(b.args); st.poses = {}; }
    else if (b.k === 'enter') st.cast = st.cast.concat(castOf(b.args));
    else if (b.k === 'exit') st.cast = st.cast.filter(c => !b.args.includes(c.id));
    else if (b.k === 'go') { const c = st.cast.find(c => c.id === b.args[0]); if (c) c.spot = b.args[1]; }
    else if (b.k === 'pose') st.poses[b.args[0]] = b.args[1];
    else if (b.k === 'show') st.shown = [...new Set([...st.shown, ...b.args])];
    else if (b.k === 'hide') st.shown = st.shown.filter(s => !b.args.includes(s));
    else if (b.k === 'music') st.music = b.args[0];
    else if (b.k === 'cam') st.cam = b.args.join(' ');
  }
  return st;
}
