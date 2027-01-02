"""Turns TempleOS hymns into note-aligned scores for SoulX-Singer.

python3 score.py hymns.json cmudict.dict scores.json
hymns.json comes from hymns.mjs. Each score lists the sung notes of a hymn in
seconds from its first beat: [start, length, midi, phonemes, kind, word, god].
kind 2 begins a word or syllable and kind 3 carries it on to another note.
"""
import json, re, sys

# Words the dictionary lacks, and spellings stretched across notes.
EXTRA = {
    'oohh': 'UW1', 'waaa': 'W AA1', 'umm': 'AH1 M', 'baa': 'B AE1', 'suuure': 'SH UH1 R', 'doooo': 'D UW1',
    'worrious': 'W ER1 IY0 AH0 S', 'whatchu': 'W AH1 CH UW0', 'hia': 'HH AY1 AH0', 'hymn\'s': 'HH IH1 M Z',
    'intercedes': 'IH2 N T ER0 S IY1 D Z', 'defence': 'D IH0 F EH1 N S', 'de': 'D AH0', 'snoozed': 'S N UW1 Z D',
    'morn': 'M AO1 R N', 'bout': 'B AW1 T', 'righty': 'R AY1 T IY0', 'okay': 'OW2 K EY1', 'a': 'AH0', 'the': 'DH AH0',
    'live': 'L IH1 V', 'read': 'R IY1 D', 'thee': 'DH IY1', 'thy': 'DH AY1', 'fellas': 'F EH1 L AH0 Z',
    'precious': 'P R EH1 SH AH0 S', 'hour': 'AW1 ER0', 'wretched': 'R EH1 CH IH0 D', 'kinda': 'K AY1 N D AH0',
    'sirs': 'S ER1 Z', 'mikey': 'M AY1 K IY0', 'every': 'EH1 V R IY0', 'everything': 'EH1 V R IY0 TH IH2 NG',
    'everywhere': 'EH1 V R IY0 W EH2 R', 'definitely': 'D EH1 F N AH0 T L IY0', 'prayer': 'P R EH1 R',
    'our': 'AW1 ER0', 'nappy': 'N AE1 P IY0', 'trials': 'T R AY1 AH0 L Z', 'mired': 'M AY1 ER0 D', 'uninspired': 'AH2 N IH0 N S P AY1 ER0 D',
}
# Pronunciations for words the hymn spreads over more notes than they have syllables.
WIDE = {'precious': 'P R EH1 SH IY0 AH0 S', 'hour': 'AW1 ER0', 'attached': 'AH0 T AE1 CH IH0 D'}
SAID = {'oohh': 'ooh', 'waaa': 'wah', 'suuure': 'sure', 'doooo': 'do', 'whatchu': 'what you', 'hia': 'hiya', 'umm': 'um'}
STRETCHED = {'po-o-or': 'poor', 'go-o': 'go', 'hi-i-gh': 'high', 'be-e-cause': 'because', 'bo-o-ldly': 'boldly', 'kno-ow': 'know'}
JOINED = {'cheer-up', 'hitch-up', 'watch-it', 'strike-up'}


def load_dict(path):
    d = {}
    for line in open(path):
        w, *ph = line.split('#')[0].split()
        d.setdefault(re.sub(r'\(\d+\)$', '', w), []).append(ph)
    for w, ph in EXTRA.items(): d[w] = [ph.split()]
    return d


vowel = lambda p: p[-1].isdigit()
nsyl = lambda ph: sum(map(vowel, ph))


def clean(s):
    return re.sub(r"[^a-z']", '', s.lower()).strip("'")


def pronounce(D, raw, want):
    """Phonemes for a written word, preferring the reading with `want` syllables."""
    low = raw.lower().strip(' .,!?;"()\n')
    if low == 'o.k': low = 'okay'
    if low in JOINED: return D[low.split('-')[0]][0] + D[low.split('-')[1]][0], low.replace('-', ' ')
    w = clean(low)
    if low in STRETCHED: w = STRETCHED[low]
    elif '-' in low and w not in D:
        w2 = re.sub(r'(.)-\1', r'\1', low); w2 = clean(re.sub(r'(.)-\1', r'\1', w2))
        if w2 in D: w = w2
    if w not in D: raise KeyError(raw)
    c = ([WIDE[w].split()] if w in WIDE else []) + D[w]
    ph = min(c, key=lambda p: abs(nsyl(p) - want))
    return ph, SAID.get(w, w)


ONSETS = {'P R', 'B R', 'T R', 'D R', 'K R', 'G R', 'F R', 'TH R', 'P L', 'B L', 'K L', 'G L', 'F L', 'S L', 'S P', 'S T', 'S K', 'S M', 'S N', 'S W', 'T W', 'K W', 'G W', 'P Y', 'B Y', 'F Y', 'M Y', 'K Y', 'HH Y', 'V Y', 'S P R', 'S T R', 'S K R', 'S P L'}


def syllables(ph):
    v = [i for i, p in enumerate(ph) if vowel(p)]
    cuts = [0]
    for a, b in zip(v, v[1:]):
        k = b
        while k - 1 > a and (k == b and ph[k - 1] != 'NG' or ' '.join(ph[k - 1:b]) in ONSETS): k -= 1
        cuts.append(k)
    cuts.append(len(ph))
    return [ph[a:b] for a, b in zip(cuts, cuts[1:])]


def written(frag):
    """Rough count of syllables in a written fragment."""
    f = clean(frag)
    if not f: return 0
    if f in ('up', 'it'): return 1
    n = len(re.findall(r'[aeiouy]+', f))
    return n


def group(notes):
    """Join fragments into words: [{raw, frags:[{s, notes:[i..]}], god, end}]."""
    words, cur = [], None
    for i, n in enumerate(notes):
        w = n['word']
        if not w.strip():
            if cur and '\n' in w: cur = None
            continue
        if w[0].isspace(): cur = None
        if cur is None:
            cur = {'frags': [], 'god': n['god'], 'raw': ''}; words.append(cur)
        cur['frags'].append({'s': w.strip(), 'i': i}); cur['raw'] += w.strip()
        if w[-1].isspace(): cur = None
    return words


def build(h, D, opt=None):
    o = dict(hold=1.25, inner=1.6, short=.17, leap=7, breath=.08, minnote=.16, split=True, fold=True, final=.6)
    o.update(opt or {})
    N = h['notes']; W = group(N)
    out, text = [], []
    for wi, w in enumerate(W):
        fr = w['frags']; nxt = W[wi + 1]['frags'][0]['i'] if wi + 1 < len(W) else len(N)
        last = fr[-1]['i']
        raw = w['raw'].rstrip()
        stop = bool(re.search(r'[.!?…]["\')]?$|\.\.$|--$', raw)) or '\n' in N[last]['word']
        turn = wi + 1 < len(W) and W[wi + 1]['god'] != w['god']
        # notes each fragment owns
        for k, f in enumerate(fr):
            end = fr[k + 1]['i'] if k + 1 < len(fr) else nxt
            f['n'] = [[N[f['i']]['t'], N[f['i']]['d'], N[f['i']]['ona'] + 9]]
            held = N[f['i']]['d']
            for j in range(f['i'] + 1, end):
                n = N[j]; p = n['ona'] + 9
                if k + 1 < len(fr):
                    if n['ona']: f['n'].append([n['t'], n['d'], p])
                    else: f['n'][-1][1] += n['d']
                    continue
                if not n['ona']: break
                limit = o['hold'] if stop or turn else o['inner']
                if held >= limit or (held + n['d'] > limit + .25 and held > .5): break
                if stop and held >= .35 and (n['d'] < .16 or abs(p - f['n'][-1][2]) > o['leap']): break
                if not stop and held >= .6 and abs(p - f['n'][-1][2]) > o['leap'] + 2: break
                f['n'].append([n['t'], n['d'], p]); held += n['d']
            # fold ornaments too quick to sing into their neighbour
            m = [f['n'][0]]
            for q in f['n'][1:]:
                prev = m[-1]
                if q[2] == prev[2]: prev[1] += q[1]; continue
                if o['fold'] and (q[1] < o['short'] or prev[1] < o['short']):
                    jump = abs(q[2] - prev[2])
                    if jump > 4 or q[1] < .12 or prev[1] < .12 or prev[1] < o['short'] and q[1] < o['short']:
                        if q[1] > prev[1] * 1.8 and prev[1] < o['short'] and len(m) > 1: prev[2] = q[2]
                        prev[1] += q[1]; continue
                m.append(q)
            # a clipped note that runs on into a held one takes some of its time
            for a, b in zip(m, m[1:]):
                if a[1] < o['minnote'] and b[1] > .25:
                    t = min(o['minnote'] + .04 - a[1], b[1] - .2); a[1] += t; b[0] += t; b[1] -= t
            if len(m) > 1 and m[-1][1] < .13: m[-2][1] += m.pop()[1]
            f['n'] = m
        # a very short last word borrows a little of what follows
        tail = fr[-1]['n']; t_end = tail[-1][0] + tail[-1][1]; t0 = tail[0][0]
        room = (N[nxt]['t'] if nxt < len(N) else h['len'] + .3) - t_end
        need = (o['final'] if stop else .26) - (t_end - t0)
        if need > 0 and room > .02: tail[-1][1] += min(need, room if not stop else max(0, room - .06))
        # leave a breath between phrases
        t_end = tail[-1][0] + tail[-1][1]
        if (stop or turn) and nxt < len(N) and N[nxt]['t'] - t_end < o['breath'] and t_end - t0 > .3:
            tail[-1][1] -= o['breath']
        want = max(1, sum(1 for f in fr if written(f['s'])))
        ph, said = pronounce(D, raw, want)
        text.append(said)
        sy = syllables(ph)
        # share syllables among the written fragments
        groups = []  # [(phonemes, notes)]
        if len(sy) == 1 or not o['split']:
            groups = [(ph, [q for f in fr for q in f['n']])]
        elif len(fr) == 1:
            groups = spread(sy, fr[0]['n'])
        else:
            cnt = [written(f['s']) for f in fr]
            if sum(cnt) != len(sy) and len(fr) == len(sy) and all(cnt): cnt = [1] * len(fr)
            if sum(cnt) == len(sy) and cnt[0] > 0:
                at = 0
                for f, c in zip(fr, cnt):
                    if c == 0: groups[-1][1].extend(f['n'])
                    else: groups += spread(sy[at:at + c], f['n']); at += c
            else:
                groups = [(ph, [q for f in fr for q in f['n']])]
        for g, (p, ns) in enumerate(groups):
            m = []
            for q in ns:
                if m and m[-1][2] == q[2]: m[-1][1] += q[1]
                else: m.append(list(q))
            for k, q in enumerate(m):
                out.append([q[0], q[1], q[2], 'en_' + '-'.join(p), 2 if k == 0 else 3, said, w['god']])
    for i, q in enumerate(out):
        # a lone red word inside a line is an emphasis, too brief for another singer
        if q[6]:
            j = i
            while j + 1 < len(out) and out[j + 1][6]: j += 1
            if (i == 0 or not out[i - 1][6]) and out[j][0] + out[j][1] - q[0] < .3 and len({r[5] for r in out[i:j + 1]}) == 1:
                for r in out[i:j + 1]: r[6] = False
    # too-brief words lean on their neighbours
    for i, q in enumerate(out):
        if q[4] == 2 and q[1] < o['minnote'] and (i + 1 == len(out) or out[i + 1][4] == 2):
            need = o['minnote'] - q[1]
            gap = (out[i + 1][0] - (q[0] + q[1])) if i + 1 < len(out) else 1
            take = max(0, min(need, gap)); q[1] += take; need -= take
            if need > 0 and i + 1 < len(out) and out[i + 1][1] > o['minnote'] + .04:
                take = min(need, out[i + 1][1] - o['minnote'], .06); q[1] += take; out[i + 1][0] += take; out[i + 1][1] -= take; need -= take
            if need > 0 and i > 0 and abs(out[i - 1][0] + out[i - 1][1] - q[0]) < .01 and out[i - 1][1] > o['minnote'] + .06:
                take = min(need, out[i - 1][1] - o['minnote'], .06); q[0] -= take; q[1] += take; out[i - 1][1] -= take
    return {'name': h['name'], 'len': h['len'], 'text': ' '.join(text), 'notes': [[round(a, 3), round(b, 3), *r] for a, b, *r in out]}


def spread(sy, ns):
    """Lay several syllables over one run of notes."""
    ns = [list(q) for q in ns]
    if len(sy) == 1: return [(sy[0], ns)]
    t0, t1 = ns[0][0], ns[-1][0] + ns[-1][1]
    if (t1 - t0) / len(sy) < .13: return [([p for s in sy for p in s], ns)]
    bounds = [q[0] for q in ns[1:]]
    cuts = []
    for k in range(1, len(sy)):
        ideal = t0 + (t1 - t0) * k / len(sy)
        near = [b for b in bounds if abs(b - ideal) < (t1 - t0) / len(sy) * .4 and (not cuts or b > cuts[-1] + .1)]
        cuts.append(min(near, key=lambda b: abs(b - ideal)) if near else ideal)
    edges = [t0] + cuts + [t1]; res = []
    for s, a, b in zip(sy, edges, edges[1:]):
        part = [[max(a, q[0]), min(b, q[0] + q[1]) - max(a, q[0]), q[2]] for q in ns if min(b, q[0] + q[1]) - max(a, q[0]) > .005]
        res.append((s, part))
    return res


def median(notes):
    ps = sorted(p for q in notes for p in [q[2]] * max(1, round(q[1] * 10)))
    return ps[len(ps) // 2] if ps else 60


def meta(notes, shift=0, pad=.3, t0=None):
    """SoulX-Singer metadata for one run of notes. Returns (segment, offset)."""
    t0 = notes[0][0] - pad if t0 is None else t0
    rows = [['<SP>', '<SP>', 0, 1, pad]]; at = notes[0][0]
    for s, d, p, ph, k, w, *_ in notes:
        if s - at > .03: rows.append(['<SP>', '<SP>', 0, 1, s - at])
        elif s - at > 0: rows[-1][4] += s - at
        rows.append([w.replace(' ', '_'), ph, p + shift, k, d]); at = s + d
    rows.append(['<SP>', '<SP>', 0, 1, pad])
    total = sum(r[4] for r in rows)
    seg = {'index': 'seg', 'language': 'English', 'time': [0, int(total * 1000) + 20],
           'duration': ' '.join(f'{r[4]:.3f}' for r in rows), 'text': ' '.join(r[0] for r in rows),
           'phoneme': ' '.join(r[1] for r in rows), 'note_pitch': ' '.join(str(r[2]) for r in rows),
           'note_type': ' '.join(str(r[3]) for r in rows)}
    return seg, t0


def phrases(notes, most=9.0, gap=1.2):
    """Cut a hymn where the singer changes, rests, or has sung long enough."""
    runs, cur = [], []
    for q in notes:
        if cur:
            rest = q[0] - (cur[-1][0] + cur[-1][1]); span = q[0] + q[1] - cur[0][0]
            if q[6] != cur[-1][6] or rest > gap or (span > most and rest > .05 and q[4] == 2) or (span > most + 4 and q[4] == 2 and q[5] != cur[-1][5]):
                runs.append(cur); cur = []
        cur.append(q)
    if cur: runs.append(cur)
    return runs


def batches(notes, most=11.0, rest=.45, pad=.3):
    """Gather each singer's phrases into a few compact segments.
    Returns [(god, seg_notes, [(src_start, src_end, dst_start)], text)]."""
    out = []
    for god in (False, True):
        mine = [q for q in notes if q[6] == god]
        if not mine: continue
        runs = phrases(mine, most=most, gap=.5)
        cur, mp, at = [], [], 0.
        def flush():
            nonlocal cur, mp, at
            if cur: out.append((god, cur, mp))
            cur, mp, at = [], [], 0.
        for r in runs:
            s, e = r[0][0], r[-1][0] + r[-1][1]
            if cur and at + (e - s) > most: flush()
            mp.append((round(s, 3), round(e, 3), round(at, 3)))
            cur += [[q[0] - s + at, *q[1:]] for q in r]; at += e - s + rest
        flush()
    return out


def text_of(notes):
    ws = []
    for i, q in enumerate(notes):
        p = notes[i - 1] if i else None
        if q[4] == 2 and not (p and p[5] == q[5] and p[3] != q[3] and abs(p[0] + p[1] - q[0]) < .01): ws.append(q[5])
    return ' '.join(ws)


def octave(notes, centre, usual):
    """The singer's usual octave, unless another brings the line well inside the comfortable range."""
    m = median(notes)
    if abs(m + usual - centre) <= 8: return usual
    return min((0, -12, -24, -36), key=lambda k: abs(m + k - centre))


if __name__ == '__main__':
    H = json.load(open(sys.argv[1])); D = load_dict(sys.argv[2]); S = []
    missing = set()
    for h in H:
        for w in group(h['notes']):
            try: pronounce(D, w['raw'], 1)
            except KeyError as e: missing.add(w['raw'])
    if missing: sys.exit('no pronunciation: ' + ' '.join(sorted(missing)))
    S = [build(h, D) for h in H]
    json.dump(S, open(sys.argv[3], 'w'))
    print(len(S), 'hymns', round(sum(q[1] for s in S for q in s['notes']) / 60, 1), 'min sung')
