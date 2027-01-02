# Queues fresh takes for lines whose best take is weak, aimed at what went wrong.
#   python retake.py lines.json QUEUE PHASE [--dry] [--budget seconds] [--ids file] [--again] [--comic]
# --comic instead gives one alternate reading to comic lines that were recorded only once.
#   python retake.py lines.json QUEUE --settle
# --settle rescores every take and marks the one pack.py should use, docking takes for these faults.
import argparse, glob, json, os, re, zlib
from concurrent.futures import ThreadPoolExecutor
import calibrate, direct, judge
from moods import MOODS, RAW, STRONG

# A cooler way to ask for the same feeling.
COOLER = {'angry': 'annoyed but controlled', 'indignant': 'offended and exasperated', 'excited': 'pleased and eager', 'panic': 'worried and alarmed',
          'hysterical': 'flustered and exasperated', 'manic': 'giddy and amused', 'cheery': 'cheerful and friendly', 'joy': 'happy and pleased',
          'urgent': 'pressing and insistent', 'shock': 'taken aback', 'surprise': 'surprised', 'pain': 'strained and weary', 'plead': 'appealing earnestly',
          'epic': 'stately and grand', 'pompous': 'self-important', 'awe': 'quietly impressed', 'bluff': 'improvising with forced confidence'}

COMIC = {'joke', 'wry', 'deadpan', 'sarcastic', 'smug', 'sly', 'scorn', 'baffled', 'bluff', 'flustered'}
# Another way to land the same joke.
OTHER = {'joke': 'dryly amused, enjoying the joke', 'wry': 'wry and knowing, with a twinkle', 'deadpan': 'deadpan, with impeccable timing',
         'sarcastic': 'dryly sarcastic', 'smug': 'smug and amused', 'sly': 'sly and playful'}


def faults(j, o, r, l):
    """-> (weight, kind) of what is wrong with a line's best take, or None."""
    if 'A' not in o or not o['ok']: return 9, 'bad'
    narr = j['voice'] == 'narr'; sp = o['speech']; w = j['words']; raw = j['mood'] in RAW or j.get('loud')
    x = judge.axes(o); base = r.get('base', {})
    cart = x['cart'] - base.get('cart', 0); gen = x['genuine'] - base.get('genuine', 0)
    st, over, mos, sim = o.get('st', 0), o.get('over', 0), o['mos'], o['sim']
    tiny = sp < 1.4 or w <= 1
    F = []
    if o.get('breathy'): F.append((2.5, 'whisper'))
    hot = 25 * over + 0.3 * max(0, st - (8 if narr else 10.5)) + (0.6 * max(0, cart - 2.2) if o['A'] > 0.75 else 0)
    if not tiny and hot > 0.7: F.append((hot + 0.5, 'hot'))
    if o['miss'] > (0.08 if w > 6 else 0.16) and not j.get('tol') or o['lost'] > 7 or (o.get('edge', 0) > 4 and w > 3):
        F.append((1 + 8 * o['miss'], 'words'))
    if not tiny and not o.get('breathy'):
        lim = (2.9 if raw else 3.3) - (0.3 if j['mood'] in ('pain', 'whisper', 'weary') or j.get('event') else 0)
        if mos < lim: F.append((1 + 2.5 * (lim - mos), 'rough'))
        if sp > 2 and sim < (0.4 if raw else 0.48): F.append((1 + 8 * ((0.4 if raw else 0.48) - sim), 'rough'))
        if gen < -2.6 and w > 3 and mos < 4.3: F.append((0.8 + (-2.6 - gen), 'rough'))
        if w > 4 and abs(o['q']) > 0.5: F.append((1 + 3 * (abs(o['q']) - 0.5), 'rough'))
        if not j.get('event') and (o.get('w0', 0) > (2.2 if j.get('airy') else 1.5) or o.get('w1', 0) > 2.4): F.append((1.2, 'rough'))
    if tiny and w >= 3 and not o.get('breathy') and mos < 2.7: F.append((1 + 2 * (2.7 - mos), 'hot' if o['A'] > 0.85 else 'rough'))
    if o.get('held') and min(o['held']) < 0.3: F.append((2.5, 'beat'))
    if not tiny and w > 2 and j['mood'] in STRONG and l['w'] != 'think' and not direct.HUSH.search(l['note']) and o['A'] < 0.78:
        got = judge.landed(o); aim = direct.AIM.get(j['mood'], -0.3) - (0.25 if narr else 0) - (0.2 if l['k'] == 1 else 0) - (0.4 if j['voice'] == 'marvin' else 0)
        gap = aim - got - (0.35 if j['mood'] in STRONG else 0.5) + (0.2 if direct.key_line(l) else 0)
        if gap > 0 and not (j.get('own') and o.get('match', 0) > 1): F.append((0.6 + 1.5 * gap, 'flat'))
    return max(F) if F else None


def build(l, ch, r, kind, old, salt):
    j = direct.job(l, ch, r, salt); j.pop('floor', None)
    v = l['voice']; narr = v == 'narr'; ev = j.get('event')
    s = zlib.crc32(l['v'].encode()) % 100000 + salt * 7919
    d = j['dir']; mix = direct.temper(l, d); was = old.get('mix', 1.0)
    plain = direct.body(l, False, turns=False)
    calm = '[calm, even and conversational] ' + plain.replace('?!', '?').replace('!', '.')

    def take(text, share=1.0, alt=None, dry=True, **opt):
        t = {'text': text, 'seed': s + len(T)}
        if share < 0.93: t.update(mix=round(max(0.35, share), 2), alt=alt or plain)
        if dry and ev: t['dry'] = True
        if opt: t['opt'] = opt
        T.append(t)
    T = []
    tint = direct.ALT.get(l['w']) or direct.TINT.get(v, '')
    mild = direct.direction(l, 1)
    if kind == 'hot':
        cool = COOLER.get(l['m'])
        cool = (f'narrating, {cool}' if narr else direct.join(cool, tint)) if cool else mild
        take(direct.perform(l, mild, False), min(0.6, max(0.45, was * 0.85)), calm)
        take(direct.perform(l, cool, False).replace('!', '.'), 0.75 if was < 0.9 else 1.0, calm)
        take(direct.perform(l, d, False), 0.65 if was < 0.9 else 0.4, calm)
    elif kind == 'whisper':
        take(direct.perform(l, 'low, hushed and secretive', False), 0.6)
        take(direct.perform(l, d, False), 0.5)
    elif kind == 'flat':
        strong = direct.direction(l, 3)
        other = direct.direction(l, 2) if l['note'] else strong
        take(direct.perform(l, d, False), min(1.0, was + 0.25) if was < 0.9 else 1.0)
        take(direct.perform(l, other if other != d else strong, False), min(1.0, mix + 0.2))
        if l['note'] and strong not in (d, other): take(direct.perform(l, strong, False), min(1.0, mix + 0.2))
    elif kind == 'comic':
        other = OTHER.get(l['m'])
        other = (f'narrating, {other}' if narr else direct.join(other, tint)) if other and not l['note'] else d
        take(direct.perform(l, other, False), mix)
    elif kind == 'beat':
        take(direct.perform(l, d, False), mix)
        take(re.sub(r'[.,]? \[pause\]', '... [pause]', direct.perform(l, d, False)), mix)
    else:
        take(direct.perform(l, d, False), mix, temperature=0.9)
        take(direct.perform(l, mild if mild != d else direct.direction(l, 2), False), mix, temperature=0.85, top_p=0.85)
        if kind == 'bad': take(direct.perform(l, mild, False, False), 0.7, temperature=0.8, top_p=0.85)
    j.update(takes=T, min=len(T), max=len(T), fix=kind)
    return j


def worth(j, o, r, l):
    """A take's score, less what is still wrong with it."""
    f = faults(j, o, r, l)
    return round(o['score'] - (0.6 * min(f[0], 4) if f else 0), 3)


def survey(book, q, settle=False, count=None):
    L = {l['v']: (l, int(c)) for c, v in book.items() for l in v}
    refs, data = calibrate.calibrate(q, dry=not settle, only_refs=settle)
    best = {}
    for f, j, m, e in data:
        if j['id'] not in L: continue
        r = refs[j['voice']]
        if count is not None: count[j['id']] = count.get(j['id'], 0) + len(m['takes'])
        for i, o in enumerate(m['takes']):
            if settle and 'tr' in o: judge.rate(j, o, e[i], r)
            o['final'] = worth(j, o, r, L[j['id']][0])
        m['best'] = max(range(len(m['takes'])), key=lambda i: (m['takes'][i]['ok'], m['takes'][i]['final'])) if m['takes'] else None
        if m['best'] is None: continue
        o = m['takes'][m['best']]
        if j['id'] not in best or (o['ok'], o['final']) > (best[j['id']][1]['ok'], best[j['id']][1]['final']): best[j['id']] = (j, o)
    if settle:
        with ThreadPoolExecutor(16) as ex: list(ex.map(lambda d: calibrate.rescore(d[0], d[2]), data))
    return L, refs, best


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('lines'); ap.add_argument('q'); ap.add_argument('phase', nargs='?'); ap.add_argument('--settle', action='store_true'); ap.add_argument('--comic', action='store_true')
    ap.add_argument('--dry', action='store_true'); ap.add_argument('--budget', type=float, default=1500); ap.add_argument('--ids'); ap.add_argument('--again', action='store_true')
    a = ap.parse_args()
    count = {}; L, refs, best = survey(json.load(open(a.lines)), a.q, a.settle, count)
    if a.settle: raise SystemExit(print(f'{len(best)} of {len(L)} lines settled') or 0)
    done = {j['id'] for f in glob.glob(f'{a.q}/jobs/r*.json') for j in json.load(open(f))}
    only = set(open(a.ids).read().split()) if a.ids else None
    salt = 3 + len(glob.glob(f'{a.q}/jobs/r*.json'))
    C = []
    for i, (j, o) in best.items():
        if (i in done and not a.again) or (only is not None and i not in only): continue
        l, ch = L[i]; f = faults(j, o, refs[j['voice']], l) or ((1, 'flat') if only else None)
        if a.comic: f = (direct.AIM.get(j['mood'], 0) - judge.landed(o), 'comic') if count[i] == 1 and j['mood'] in COMIC and j['words'] > 3 and 'A' in o else None
        if f: C.append((f[0], f[1], i))
    C.sort(reverse=True); jobs, spent, need = [], 0, []
    for w, kind, i in C:
        l, ch = L[i]; j, o = best[i]
        k = build(l, ch, refs[j['voice']], kind, o, salt)
        c = sum(k['exp'] * (1.8 if 'mix' in t else 1) for t in k['takes'])
        if spent + c > a.budget: continue
        spent += c; k['g'] = f"{k['voice']}{len(jobs) // 6}"; jobs.append(k)
        if k['dir'] == j.get('dir') and j.get('tv'): k['tv'] = j['tv']
        else: need.append(k)
        print(f"{w:4.1f} {kind:7} {i} {j['voice']:8} {j['mood']:10} A={o.get('A', 0):.2f} st={o.get('st', 0):+.0f} mos={o.get('mos', 0):.1f} sim={o.get('sim', 0):.2f} "
              f"L={judge.landed(o) if 'A' in o else 0:+.1f} | {o['said'][:100]}" + (f" => {o['heard'][:80]}" if kind == 'words' else ''))
    if not a.dry and jobs:
        if need: direct.describe(need)
        direct.write(a.q, a.phase, jobs)
    print(f'{len(jobs)} of {len(C)} weak lines, {spent / 60:.1f} min of work')
