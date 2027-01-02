// DolDoc: TempleOS's markup, where every command sits between dollar signs.
import { COLOR_NAMES } from './dc.js';

export const CMDS = 'TX CR SR TB PB CU MK PT CL PL LM RM HD FO ID FG BG FD BD WW HL BK IV UL SX SY CM AN LK BT DA CB LS MA MU HX TR SP IB IS SO HC ER'.split(' ');
const unq = s => s.replace(/\\(.)/g, (m, c) => ({ n: '\n', t: '\t', d: '$' })[c] ?? c);

/** Split source into text and command tokens. */
export function tokens(src) {
  const out = []; let i = 0, buf = '';
  const flush = () => { if (buf) out.push({ t: 'text', s: buf }); buf = ''; };
  while (i < src.length) {
    const c = src[i];
    if (c !== '$') { buf += c; i++; continue; }
    if (src[i + 1] === '$') { buf += '$'; i += 2; continue; }
    let j = i + 1, q = false;
    for (; j < src.length; j++) { const d = src[j]; if (q && d === '\\') { j++; continue; } if (d === '"') q = !q; else if (d === '$' && !q) break; else if (d === '\n' && !q) { j = src.length; break; } }
    if (j >= src.length) { buf += c; i++; continue; }
    const cmd = parseCmd(src.slice(i + 1, j));
    if (!cmd) { buf += src.slice(i, j + 1); i = j + 1; continue; }
    flush(); out.push(cmd); i = j + 1;
  }
  flush(); return out;
}
export function parseCmd(body) {
  const m = /^([A-Z]+)((?:[+-][A-Z]+)*)(?:,([\s\S]*))?$/.exec(body); if (!m) return null;
  let [, c, fl, rest = ''] = m; const cmd = { t: 'cmd', c, flags: {}, args: [], kv: {}, raw: '$' + body + '$' };
  const ci = COLOR_NAMES.indexOf(c);
  if (ci >= 0) { cmd.c = 'FG'; cmd.args = [String(ci)]; return cmd; }
  if (!CMDS.includes(c)) return null;
  for (const f of fl.match(/[+-][A-Z]+/g) || []) cmd.flags[f.slice(1)] = f[0] === '+';
  const re = /\s*(?:([A-Z]+)=)?(?:"((?:\\.|[^"\\])*)"|([^,]*))\s*(?:,|$)/g; let a;
  while (rest && re.lastIndex < rest.length && (a = re.exec(rest))) { const v = a[2] !== undefined ? unq(a[2]) : a[3]; if (a[1]) cmd.kv[a[1]] = v; else cmd.args.push(v); if (!a[0]) break; }
  return cmd;
}
const color = (v, d) => { if (v === undefined || v === '') return d; const i = COLOR_NAMES.indexOf(v); return i >= 0 ? i : (parseInt(v) & 15); };

/** Lay out tokens as a tree of styled runs. Trees ($TR$) nest until their indent closes. */
export function layout(src, { fg = 1, bg = 15 } = {}) {
  const root = { kids: [] }, stack = [{ node: root, ind: 0 }]; let st = { fg, bg, ul: 0, iv: 0, bk: 0 }, ind = 0, dfg = fg, dbg = bg, pending = null;
  const top = () => stack[stack.length - 1].node;
  const add = r => top().kids.push({ ...st, ind, ...r });
  for (const t of tokens(src)) {
    if (t.t === 'text') { add({ k: 'text', s: t.s }); continue; }
    const a = t.args[0], tag = t.kv.T ?? a ?? '';
    switch (t.c) {
      case 'FG': st = { ...st, fg: color(a, dfg) }; break; case 'BG': st = { ...st, bg: color(a, dbg) }; break;
      case 'FD': dfg = color(a, fg); st = { ...st, fg: dfg }; break; case 'BD': dbg = color(a, bg); st = { ...st, bg: dbg }; break;
      case 'UL': st = { ...st, ul: +a || 0 }; break; case 'IV': st = { ...st, iv: +a || 0 }; break; case 'BK': st = { ...st, bk: +a || 0 }; break;
      case 'TX': add({ k: 'text', s: tag, center: !!t.flags.CX, ul: t.flags.UL ? 1 : st.ul }); break;
      case 'LK': add({ k: 'link', s: tag, href: t.kv.A || tag }); break;
      case 'MA': case 'MU': add({ k: 'macro', s: tag || t.kv.LM || '', run: t.kv.LM || t.kv.A || tag }); break;
      case 'BT': add({ k: 'button', s: tag, run: t.kv.LM || t.kv.LE || tag }); break;
      case 'CB': add({ k: 'check', s: tag }); break;
      case 'SO': add({ k: 'song', s: tag || '<Song>', notes: t.kv.A || '' }); break;
      case 'SP': case 'IB': case 'IS': add({ k: 'sprite', s: tag, id: t.kv.BI || tag, run: t.kv.LM }); break;
      case 'AN': add({ k: 'anchor', s: tag }); break;
      case 'TR': pending = { k: 'tree', s: tag, kids: [], open: !!t.flags.C ? false : !!t.flags.O, ...st, ind }; add(pending); break;
      case 'ID': {
        const d = parseInt(a) || 0; ind = Math.max(0, ind + d);
        if (d > 0 && pending) { stack.push({ node: pending, ind }); pending = null; }
        else if (d < 0) while (stack.length > 1 && stack[stack.length - 1].ind > ind) stack.pop();
        break;
      }
      case 'CL': root.kids.length = 0; break;
    }
  }
  return root.kids;
}
/** Plain text of a document. */
export const plain = src => tokens(src).map(t => (t.t === 'text' ? t.s : ['TX', 'LK', 'MA', 'MU', 'BT', 'TR', 'SO', 'CB'].includes(t.c) ? (t.kv.T ?? t.args[0] ?? '') : '')).join('');
export const esc = s => String(s).replace(/\$/g, '$$$$');
