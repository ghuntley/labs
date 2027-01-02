// Parser for the campaign script.
//
//   # 3 | Title | Part name
//   @ set:variant player | Place caption | key=value ...
//   + who@mark:pose other@a:follow      cast (who=look@mark to recast)
//   > 25                                source page for what follows
//   : narration                         who: dialogue
//   go target | objective               walk up and interact (target = actor or mark)
//   reach target | objective
//   task kind [n] [@target] | objective
//   fight guard*2 gunner | objective
//   sneak target | objective | n
//   chase who | objective               follow who along the set's path
//   flee target who | objective         outrun who
//   gather a,b,c | objective            visit several marks in any order
//   run course | objective ... end      lines inside are spoken during the run
//   ? prompt  /  - option {flag}  /  ...  /  .
//   if flag ... else ... fi
//   * mark | Title | text               optional thing to examine
//   ~ Title | text                      archive entry
//   ! cmd args...                       stage direction
export function parse(src) {
  const chapters = []; let ch = null, sc = null, page = 0, stack = [], ln = 0;
  const err = m => { throw new Error(`script line ${ln}: ${m}`); };
  const top = () => stack[stack.length - 1];
  const push = s => { if (!sc) err('step outside a scene'); top().push({ page, ...s }); };
  const bar = s => s.split('|').map(x => x.trim());
  for (const raw of src.split('\n')) {
    ln++; const line = raw.trim(); if (!line || line.startsWith('//')) continue;
    let m;
    if ((m = /^# (\d+) \| (.+?)(?: \| (.+))?$/.exec(line))) { ch = { n: +m[1], title: m[2], part: m[3] || chapters.at(-1)?.part || '', scenes: [] }; chapters.push(ch); sc = null; continue; }
    if ((m = /^> (\d+)$/.exec(line))) { page = +m[1]; continue; }
    if (line.startsWith('@ ')) {
      const [head, caption = '', opts = ''] = bar(line.slice(2)); const [sv, player = 'case', at = 'start'] = head.split(/\s+/); const [set, variant = ''] = sv.split(':');
      sc = { id: `${ch.n}.${ch.scenes.length + 1}`, set, variant, player, at, caption, cast: [], looks: [], steps: [], page, opts: Object.fromEntries(opts.split(/\s+/).filter(Boolean).map(kv => { const [k, v = '1'] = kv.split('='); return [k, v]; })) };
      ch.scenes.push(sc); stack = [sc.steps]; stack.cur = []; if (ch.pre) { sc.steps.push(...ch.pre.map(n => ({ ...n, front: true }))); delete ch.pre; } continue;
    }
    if (line.startsWith('+ ')) { for (const c of line.slice(2).split(/\s+/)) sc.cast.push(castOf(c) || err('bad cast ' + c)); continue; }
    if (line.startsWith('* ')) { const [at, title, text] = bar(line.slice(2)); if (!text) err('bad look'); sc.looks.push({ at, title, text, page }); continue; }
    if (line.startsWith('~ ')) { const [title, text] = bar(line.slice(2)); if (!text) err('bad note'); if (!sc) (ch.pre ||= []).push({ t: 'note', title, text, page }); else push({ t: 'note', title, text }); continue; }
    if (line.startsWith('! ')) { const [cmd, ...args] = line.slice(2).split(/\s+/); push({ t: 'do', cmd, args }); continue; }
    if (line.startsWith(': ')) { push({ t: 'say', who: '', text: line.slice(2) }); continue; }
    if (line.startsWith('?')) { push({ t: 'choose', text: line.slice(1).trim(), opts: [] }); stack.cur.push(top().at(-1)); stack.push(null); continue; }
    if (line.startsWith('- ') && stack.cur?.length) {
      const c = stack.cur.at(-1); if (c.t !== 'choose') err('option outside choice');
      let text = line.slice(2), flag = ''; const f = /\s*\{(\w+)\}$/.exec(text); if (f) { flag = f[1]; text = text.slice(0, f.index); }
      const o = { text, flag, steps: [] }; c.opts.push(o); stack[stack.length - 1] = o.steps; continue;
    }
    if (line === '.') { if (!stack.cur?.length || stack.cur.at(-1).t !== 'choose') err('stray .'); stack.cur.pop(); stack.pop(); continue; }
    if ((m = /^if (!?)(\w+)$/.exec(line))) { push({ t: 'if', flag: m[2], not: !!m[1], yes: [], no: [] }); const s = top().at(-1); stack.cur.push(s); stack.push(s.yes); continue; }
    if (line === 'else') { stack[stack.length - 1] = stack.cur.at(-1).no; continue; }
    if (line === 'fi') { stack.cur.pop(); stack.pop(); continue; }
    if (line === 'end') { if (stack.cur?.at(-1)?.t !== 'run') err('stray end'); stack.cur.pop(); stack.pop(); continue; }
    if ((m = /^([a-z][a-z0-9]*): (.+)$/.exec(line))) { push({ t: 'say', who: m[1], text: m[2] }); continue; }
    if ((m = /^(go|reach|task|fight|sneak|chase|flee|gather|run) (.*)$/.exec(line))) {
      const [head, label = '', extra] = bar(m[2]); const a = head.split(/\s+/);
      switch (m[1]) {
        case 'go': case 'reach': push({ t: m[1], at: a[0], label }); break;
        case 'task': { const at = a.find(x => x[0] === '@')?.slice(1), n = a.find(x => /^[\d.]+$/.test(x)); push({ t: 'task', kind: a[0], n: n ? +n : undefined, at, label }); break; }
        case 'fight': push({ t: 'fight', foes: a.flatMap(x => { const [k, n = 1] = x.split('*'); return Array(+n).fill(k); }), label }); break;
        case 'sneak': push({ t: 'sneak', at: a[0], label, n: +(extra || 2) }); break;
        case 'chase': push({ t: 'chase', who: a[0], label }); break;
        case 'flee': push({ t: 'flee', at: a[0], who: a[1], label }); break;
        case 'gather': push({ t: 'gather', at: a[0].split(','), label }); break;
        case 'run': { push({ t: 'run', course: a[0], label, lines: [] }); const s = top().at(-1); stack.cur.push(s); stack.push(s.lines); break; }
      }
      continue;
    }
    err('cannot parse: ' + line);
  }
  if (stack.cur?.length) err('unclosed block');
  // a line repeated within a chapter is a separate take
  for (const c of chapters) { const seen = new Map(); for (const s of c.scenes) walk(s.steps, st => { if (st.t !== 'say') return; const k = st.who + '|' + st.text, n = seen.get(k) || 0; seen.set(k, n + 1); if (n) st.rep = n; }); }
  return chapters;
}

export function castOf(c) {
  const m = /^(\w+)(?:=(\w+))?@(\w+)(?::(\w+))?$/.exec(c); if (!m) return null;
  return { id: m[1], look: m[2] || m[1], at: m[3], pose: m[4] || '' };
}

// Visit every step, depth first.
export function walk(steps, f) {
  for (const s of steps) {
    f(s);
    if (s.t === 'choose') for (const o of s.opts) walk(o.steps, f);
    if (s.t === 'if') { walk(s.yes, f); walk(s.no, f); }
    if (s.t === 'run') walk(s.lines, f);
  }
}

// Steps spoken over a telephone: from answering or dialling one until it is hung up,
// someone in the room stirs, or the next objective begins.
export function calls(steps) {
  const on = new Set(); let live = false;
  for (const s of steps) {
    if (/^phones?$/.test(s.at || '')) { live = true; continue; }
    if (!live) continue;
    if (s.t === 'say' || s.t === 'note') on.add(s);
    else if (s.t === 'task' && s.kind === 'dial') on.add(s);
    else if (s.t !== 'do' || (s.cmd === 'sfx' ? s.args[0] === 'hangup' : s.cmd !== 'wait')) live = false;
  }
  return on;
}
