"""Builds the render plan: who says what, and how, in every chapter.
   python plan.py WORKDIR      (reads WORKDIR/script.json, writes WORKDIR/plan.json)"""
import json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import text as P

MODS = set('whisper shout soft loud fast slow thought narr skip young'.split())

def castlist(f): return [dict(zip(['n', 'g', 'a', 'f', 'fx', 'd'], l.rstrip('\n').split('|'))) for l in open(f'{HERE}/{f}', encoding='utf8') if l.strip() and not l.startswith('#')]
MAIN = {c['n']: c for c in castlist('cast.txt')}

NOTES = {}; batch = {}
for r in open(f'{HERE}/direction/cast-notes.txt', encoding='utf8'):
    if r.startswith('== '):
        b, *ids = r[3:].split()
        for c in ids: batch[c] = b
    elif r.strip():
        n, *rest = [x.strip() for x in r.split('|')]; NOTES.setdefault(n, []).append((*rest, b))
P.learn_proper(list(NOTES) + list(MAIN) + ['Tanavast', 'Vyre', 'Roshar', 'Alethkar', 'Kholin', 'Kholinar', 'Urithiru', 'Shadesmar', 'Braize', 'Rayse', 'Mishram', 'Parshendi', 'Alethi', 'Hoid', 'Ishar', 'Jezrien', 'Talenel', 'Shinovar', 'Narak', 'Thaylenah'])


def parse(row):
    """One row of direction: `<index> <emotion><intensity> [modifier ...]`."""
    p = row.split(); d = {'e': p[1][:-1], 'k': int(p[1][-1]), 'm': []}
    for t in p[2:]:
        if t in MODS: d['m'].append(t)
        elif t.startswith('emph='): d['emph'] = t[5:]
        elif t.startswith('as='): d['as'] = t[3:].replace('_', ' ')
        elif ':' in t: k, n = t.split(':'); d[k] = int(n)
        else: d['v'] = t
    return int(p[0]), d

def directions():
    D = {}
    for b in ('wok', 'wor', 'ed', 'ob', 'ds', 'row'):
        for r in open(f'{HERE}/direction/{b}.txt', encoding='utf8'):
            r = r.strip()
            if r.startswith('== '): cur = D.setdefault(r[3:], {})
            elif r: i, d = parse(r); cur[i] = d
    return D

def load(path):
    global CH
    CH = json.load(open(path)); D = directions()
    for cid, ch in CH.items():
        for l in ch['lines']: l['d'] = D[cid][l['i']]
    return CH

ALIAS = {'The Sword': 'Nightblood', 'Black sword': 'Nightblood', 'Gav': 'Gavinor', 'Jezerezeh': 'Jezrien', 'Ahu': 'Jezrien', 'Arshqqam': 'The Stump',
         'Lead vizier': 'Noura', 'Woman with rings': 'Axindweth', 'Oathgate gatekeeper': 'Gatekeepers', 'Kalak': 'Kalak'}
EXTRA = {'Grandfather': ('m', 'old', 'stern old Purelaker grandfather'), 'Altoki': ('m', 'adult', 'mad whispering singer')}
GENERIC = {'Beggar', 'Master-servant', 'Soldier', 'Guard captain', 'Singer guard', 'Messenger', 'Overseer', 'Doorkeeper', 'Guardsman', 'Bridgeman guard', 'Urchin', 'Ton'}
FIXNOTE = {'Melu': ('f', 'adult', 'combative listener soldier')}

def note(n, cid):
    if n in FIXNOTE: g, a, d = FIXNOTE[n]; return (g, a, '-', d)
    if n in EXTRA: g, a, d = EXTRA[n]; return (g, a, '-', d)
    v = NOTES.get(n)
    if not v: return ('m', 'adult', '-', n)
    for x in v:
        if x[4] == batch[cid]: return tuple(x[:4])
    return tuple(v[0][:4])

def who(n, cid):
    """Canonical role for a speaker label in a chapter."""
    n = ALIAS.get(n, n)
    if n in MAIN and not (n == 'Radiant' and cid.startswith('wok')): return n
    g, a, al, d = note(n, cid)
    if al != '-': return ALIAS.get(al, al)
    if n in GENERIC: return f'{n}@{batch[cid]}'
    return n

def young(n, cid, d):
    if n == 'Kaladin' and cid in ('wok-010', 'wok-016', 'wok-020', 'wok-025', 'wok-031', 'wok-037', 'wok-041', 'wok-044', 'ob-091'): return 'YoungKaladin'
    if n == 'Shallan' and cid in ('wor-010', 'wor-019', 'wor-027', 'wor-039', 'wor-045', 'wor-048'): return 'YoungShallan'
    if n == 'Laral' and cid.startswith('wok'): return 'YoungLaral'
    if n == 'Adolin' and cid == 'ob-052': return 'YoungAdolin'
    if n == 'Adolin' and cid in ('ob-066', 'ob-071', 'ob-075', 'ob-076'): return 'TeenAdolin'
    if n == 'Renarin' and cid in ('ob-066', 'ob-071', 'ob-075', 'ob-076'): return 'TeenRenarin'
    return n

FEMALE = {'Shallan', 'Navani', 'Jasnah', 'Venli', 'Eshonai', 'Lift', 'Rysn', 'Syl', 'Veil', 'Radiant', 'Hesina', 'Ash', 'Lyn', 'Leshwi', 'Raboniel'}
def narrator(pov, cid):
    if pov in FEMALE: return 'Narrator2'
    if pov in MAIN: return 'Narrator2' if MAIN[pov]['g'] == 'f' else 'Narrator'
    return 'Narrator2' if note(pov, cid)[0] == 'f' else 'Narrator'

# Hand corrections where a split was marked the wrong way round.
def fix(cid, l):
    d = dict(l['d']); t = l['text']
    if t.startswith('Unite them. Dalinar hesitates'): return [('Honor', 'Unite them.', d), ('', 'Dalinar hesitates and lets his nephew win.', None)]
    if t.startswith('Kalanor falls.'): return [('', 'Kalanor falls. Dalinar feels only emptiness.', None), ('Dalinar', "That's it? Weren't we promised more?", {**d, 'm': ['thought']})]
    if t.startswith('A single shamespren'): return [('', 'A single shamespren drifts down. Dalinar swears to give way for Gavilar in all things.', None), ('Dalinar', 'I must never be king.', {**d, 'm': ['thought']})]
    if t.startswith('Adolin falls silent. Don'): return [('', 'Adolin falls silent.', None), ('Adolin', "Don't think about it.", d)]
    if t.startswith('Grant me the means to save'): return [('Taravangian', 'Grant me the means to save us.', d), ('', 'Preserve whatever he could. Let the rest go.', None)]
    if t.startswith('Unite them. "I'): return [('Honor', 'Unite them.', {'e': 'solemn', 'k': 2, 'm': []}), ('Dalinar', "I'm trying,", d), ('', 'Dalinar whispers.', None)]
    if t.startswith('"The news I bring today'): return [('Informant', 'The news I bring today ought to be useful.', d), ('', 'Shallan replies:', None), ('Shallan', 'You told me the same thing before.', {'e': 'annoy', 'k': 1, 'm': []})]
    return None

def segments(cid, l):
    d = l['d']; t = l['text']; m = d['m']
    if 'skip' in m: return []
    f = fix(cid, l)
    if f: return f
    spk = d.get('as', l['who'])
    if 'narr' in m: return [('', t.strip('()'), d)]
    w = t.split()
    if 'narr' in d:
        a, b = ' '.join(w[:d['narr']]), ' '.join(w[d['narr']:])
        if re.fullmatch(r"([A-Z][\w']*\s?){1,3}:", a) and a[:-1] in (spk, l['who']) or a[:-1] == spk: return [(spk, b, d)]
        return [('', a, None), (spk, b, d)]
    if 'narrend' in d: return [(spk, ' '.join(w[:-d['narrend']]), d), ('', ' '.join(w[-d['narrend']:]), None)]
    if re.fullmatch(r'\(.*\)', t):
        t = t[1:-1]
        if spk == 'Timbre' or 'thought' not in m: return [('', t[0].upper() + t[1:], d)]
    else: t = re.sub(r'\s*\([^)]*\)\s*', ' ', t).strip()
    return [(spk, t, d)]

def build():
    out = {}
    for cid, ch in CH.items():
        lines = ch['lines']
        ch = CH[cid]; rows = []
        for l in lines:
            segs = []
            for spk, t, d in segments(cid, l):
                if spk == 'Chiri-Chiri': continue
                nar = narrator(l['pov'], cid)
                if l['kind'] == 'epi' and not spk: nar = 'Narrator2' if nar == 'Narrator' else 'Narrator'
                if d is None: d = {'e': l['d']['e'] if l['d']['e'] in ('dread', 'tense', 'sad', 'urgent', 'solemn', 'awe', 'warm') else 'think', 'k': 1, 'm': []}
                role = young(who(spk, cid), cid, d) if spk else nar
                m0 = set(d.get('m', []))
                # Oaths are the peaks of the game and must carry; a whisper there becomes a hushed voice.
                if l['kind'] == 'oath': d = {**d, 'k': max(2, d['k']), 'm': ['soft' if m == 'whisper' else m for m in d.get('m', [])]}
                t = P.shape(P.clean(t), d['e'], 2 if m0 & {'whisper', 'soft', 'thought'} else d['k'], m0)
                if not re.search(r'[A-Za-z]', t): continue
                d = {k: v for k, v in d.items() if k in ('e', 'k', 'm', 'v', 'emph')}
                d['m'] = [m for m in d['m'] if m not in ('narr', 'skip', 'young')]
                parts = P.chunks(t, 260)
                parts = [p[:-1] + '.' if p[-1] in ',;:' else p if p[-1] in '.!?' else p + '.' for p in parts]
                segs.append(dict(v=role, d=d, parts=parts))
            if segs: rows.append(dict(i=l['i'], key=l['key'], kind=l['kind'], segs=segs, **({'care': 1} if ch.get('care') else {})))
        out[cid] = rows
    return out

if __name__ == '__main__':
    W = sys.argv[1]; load(f'{W}/script.json'); o = build()
    json.dump(o, open(f'{W}/plan.json', 'w'))
    print(len(o), 'chapters,', sum(map(len, o.values())), 'lines')
