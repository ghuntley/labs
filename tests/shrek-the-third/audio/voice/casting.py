#!/usr/bin/env python3
"""Casts original voices. Nothing is cloned from a real person.

  casting.py jobs QUEUE script.json [--more who=N ...]   queue candidate voices for studio.py to design
  casting.py pick QUEUE script.json [--pick who=id ...]  choose one candidate per character and write QUEUE/refs
  casting.py again QUEUE                                 queue the voices this game was cast with ("cast" in cast.json)
"""
import argparse, collections, glob, json, math, os, sys, zlib
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
CAST = json.load(open(os.path.join(HERE, 'cast.json')))


def instruct(c, k=0):
    sex = {'m': 'Male', 'f': 'Female', 'n': 'Androgynous'}[c['g']]
    if c['age'] < 14: sex = 'Young boy' if c['g'] == 'm' else 'Young girl'
    accent = ' British English accent.' if c.get('gb') and 'British' not in c['desc'] else ''
    # the designer tends to make old voices sound younger than asked, so later candidates ask for more
    age = c['age'] + (8 if c['age'] >= 55 and k % 2 else 0)
    tail = 'Clean close-miked studio recording.' if k % 3 == 2 else 'Speaking in a natural, relaxed, conversational tone. Clean close-miked studio recording.'
    return f"{sex} speaker, about {age} years old. {c['desc']}{accent} {tail}"


def counts(script):
    n = collections.Counter({w: c.get('n', 1) * 10 for w, c in CAST.items()})
    if script and os.path.exists(script): n.update(p['who'] for l in json.load(open(script)) for p in l['parts'])
    return n


def again(q):
    out = [{'id': f'{w}_0', 'kind': 'cast', 'who': w, 'text': c['cast'].get('say', c['say']), 'desc': c['cast']['desc'], 'seed': c['cast']['seed']}
           for w, c in CAST.items() if 'cast' in c]
    os.makedirs(q + '/jobs', exist_ok=True)
    json.dump(out, open(f'{q}/jobs/a0-again.json', 'w'))
    print(len(out), 'voices queued')


def jobs(q, script, more):
    out = []
    for w, c in CAST.items():
        if 'from' in c or (more and w not in more): continue
        k = more.get(w) or c.get('n', 2)
        first = 20 if more else 3
        for i in range(k):
            out.append({'id': f'{w}_{first + i}', 'kind': 'cast', 'who': w, 'text': c['say'], 'desc': instruct(c, i), 'seed': zlib.crc32(f'{w}{first + i}'.encode()) % 100000, 'rank': i})
    out.sort(key=lambda j: (min(j['rank'], 1), -CAST[j['who']].get('n', 2)))   # one of each before the extras
    os.makedirs(q + '/jobs', exist_ok=True)
    name = 'a1-more' if more else 'a0-cast'
    json.dump(out, open(f'{q}/jobs/{name}.json', 'w'))
    print(len(out), 'candidates queued')


# trait -> [(head, sign)]
TRAITS = {'narr': [('v_S_NARR', 1), ('v_S_STRY', 1)], 'full': [('v_FULL', 1), ('v_R_CHST', 1)], 'thin': [('v_FULL', -1)], 'warm': [('v_WARM', 1), ('Warm_vs._Cold', -1)],
          'rough': [('v_ROUG', 1)], 'tired': [('Fatigue_Exhaustion', 1)], 'dom': [('Submissive_vs._Dominant', 1), ('v_STNC', 1)], 'auth': [('v_S_AUTH', 1)],
          'soft': [('Soft_vs._Harsh', -1)], 'harsh': [('Soft_vs._Harsh', 1)], 'low': [('v_REGS', -1), ('High-Pitched_vs._Low-Pitched', 1)],
          'dram': [('v_S_DRAM', 1)], 'expr': [('Monotone_vs._Expressive', 1)], 'flat': [('Monotone_vs._Expressive', -1), ('v_RANG', -1)],
          'hum': [('Serious_vs._Humorous', 1)], 'old': [('v_AGEV', 1), ('Age', 1)], 'young': [('v_AGEV', -1), ('Age', -1)], 'vuln': [('v_VULN', 1)],
          'sad': [('Sadness', 1), ('v_VALN', -1)], 'calm': [('v_AROU', -1), ('v_TENS', -1)], 'fast': [('v_TEMP', 1)], 'nasal': [('v_R_NASL', 1)]}


def load(q):
    import studio
    C = {}
    for f in sorted(glob.glob(q + '/out/a*/*.zip')):
        meta, _, e = studio.read(f, audio=False); r = meta['takes'][0]
        if not r.get('silent') and r['f0']: C[meta['id']] = dict(r, e=e[0], text=meta['job']['text'], who=meta['job']['who'], f=f)
    return C


def together(script):
    """How often two characters speak in the same chapter."""
    by = collections.defaultdict(collections.Counter); w = collections.Counter()
    for i, g in enumerate(['shrek fiona donkey puss artie charming', 'shrek donkey puss artie merlin', 'fiona lillian snow cinderella beauty rapunzel doris',
                           'charming hook evilqueen rumple cyclops mabel stromboli tree tree2 witch', 'gingy pinocchio pig wolf mouse', 'fiona harold lillian shrek',
                           'artie lancelot gwen gary boy girl principal', 'charming rapunzel rumple', 'guard pirate herald man woman']):
        for a in g.split(): by[i][a] = 6
    for l in (json.load(open(script)) if script and os.path.exists(script) else []):
        for p in l['parts']: by[l['ch']][CAST[p['who']].get('from', p['who'])] += 1
    for c in by.values():
        for a in c:
            for b in c:
                if a != b: w[a, b] += min(c[a], c[b])
    return w


def pick(q, script, forced, show=True):
    import ears, studio, soundfile as sf
    from direct import parse
    C = load(q); n = counts(script); meet = together(script)
    whos = [w for w in CAST if 'from' not in CAST[w]]
    T = ears.describe([CAST[w]['desc'] for w in whos]); T -= T.mean(0); T = dict(zip(whos, T))
    grp = lambda w: 'c' if CAST[w]['age'] < 14 else CAST[w]['g']
    C = {i: r for i, r in C.items() if r['who'] in T}
    stats = {}
    for g in 'mfn':
        rs = [r for r in C.values() if grp(r['who']) == g] or list(C.values())
        stats[g] = ({h: (np.mean([r['attr'][h] for r in rs]), np.std([r['attr'][h] for r in rs]) + 0.05) for h in rs[0]['attr']}, np.mean([r['e'][192:] for r in rs], 0))
    stats['c'] = stats['f']
    for r in C.values():
        c = CAST[r['who']]; a = r['attr']; g = grp(r['who']); st, cm = stats[g]
        z = lambda t: np.mean([sg * (a[h] - st[h][0]) / st[h][1] for h, sg in TRAITS[t]])
        fem = (a['Gender'] + 0.8) / 2.2 * 0.5 + (5.2 - a['v_GEND']) / 4.2 * 0.5          # 0 male .. 1 female
        sex = 1 - 2 * abs(fem - 0.5) if g == 'n' or (g == 'c' and c['g'] == 'm') or c.get('odd') and g == 'm' else fem if g in 'fc' else 1 - fem
        off = abs(12 * math.log2(r['f0'] / c['f0']))
        age = z('old') * (c['age'] - 45) / 25 if g in 'mf' else 0
        want = sum(v * max(-2, min(2, z(t))) for t, v in parse(c.get('want', '')).items())
        r['match'] = float((r['e'][192:] - cm) @ T[r['who']]) / 0.05
        odd = bool(c.get('odd'))
        cps = len(r['text']) / max(1, r['dur'])
        r['score'] = (1.0 * min(r['mos'], 4.5) - 3 * max(0, (2.8 if odd else 3.5) - r['mos']) - 15 * max(0, r['cer'] - 0.03) + 2.5 * min(1, sex)
                      - 0.5 * max(0, off - 1.5) + 0.5 * max(-2, min(2, age)) + 0.6 * want + 0.3 * max(-2.5, min(2.5, r['match']))
                      - (0 if odd or g == 'c' else 0.3 * max(0, a['v_S_CART'] - 4.5)) + 0.3 * min(a['genuine'], 2) - (1 if cps < 8 or cps > 22 else 0) - max(0, r['gap'] - 1.5))
    order = sorted(whos, key=lambda w: (w not in forced, -n[w]))
    chosen = {}
    def near(w, r):
        return max([(float(r['e'][:192] @ C[o]['e'][:192]), o) for v, o in chosen.items() if v != w] or [(0, '')])
    def total(w, r):
        # keep voices that share scenes apart; bit parts never outweigh a lead's own fit
        pen = []
        for v, o in chosen.items():
            if v == w: continue
            sim = float(r['e'][:192] @ C[o]['e'][:192]); k = min(1.5, 0.2 + meet[w, v] / 6)
            pen.append(k * 12 * max(0, sim - 0.5))
        return r['score'] - sum(sorted(pen)[-3:])
    opts = {w: [i for i in C if C[i]['who'] == w] for w in whos}
    for _ in range(3):
        for w in order:
            if not opts[w]: continue
            chosen[w] = forced.get(w) or max(opts[w], key=lambda i: total(w, C[i]))
    if show:
        for w in order:
            for i in sorted(opts[w]):
                r = C[i]; a = r['attr']; sim, o = near(w, r)
                print(f"{'*' if chosen[w] == i else ' '} {i:13} {CAST[w]['g']}{CAST[w]['age']:<3} f0 {r['f0']:3.0f}/{CAST[w]['f0']:<3} g{a['v_GEND']:.1f} age{a['v_AGEV']:.1f} rough{a['v_ROUG']:.1f} "
                      f"expr{a['Monotone_vs._Expressive']:.1f} cart{a['v_S_CART']:.1f} mos{r['mos']:.1f} {r['dur']:4.1f}s m{r['match']:+.1f} s{r['score']:.1f}/{total(w, r):.1f} ~{o} {sim:.2f}" + (f" [{r['heard']}]" if r['cer'] > 0.05 else ''))
    return C, chosen


def write(q, C, chosen):
    import ears, studio, soundfile as sf
    os.makedirs(q + '/refs', exist_ok=True); refs = {}
    cm = np.mean([C[i]['e'][192:] for i in chosen.values()], 0)
    for w, i in chosen.items():
        r = C[i]; meta, (x,), _ = studio.read(r['f']); sr = meta['sr']
        a, b, _ = ears.bounds(x, sr); x = x[max(0, a - sr // 20):b + sr // 6]
        x = x / (np.abs(x).max() + 1e-6) * 0.8
        sf.write(f'{q}/refs/{w}.flac', x, sr, subtype='PCM_16')
        refs[w] = dict(id=i, text=r['text'], f0=r['f0'], mos=r['mos'], voiced=r['voiced'], attr=r['attr'], spk=[round(float(v), 4) for v in r['e'][:192]],
                       cmean=[round(float(v), 4) for v in 0.5 * (cm + r['e'][192:])])
    json.dump(refs, open(q + '/refs/refs.json', 'w'))
    print(len(refs), 'voices cast')


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('cmd'); ap.add_argument('q'); ap.add_argument('script', nargs='?'); ap.add_argument('--more', nargs='*', default=[]); ap.add_argument('--pick', nargs='*', default=[])
    ap.add_argument('--dry', action='store_true')
    a = ap.parse_args()
    if a.cmd == 'again': again(a.q)
    elif a.cmd == 'jobs': jobs(a.q, a.script, {k: int(v) for k, v in (m.split('=') for m in a.more)})
    else:
        C, chosen = pick(a.q, a.script, dict(p.split('=') for p in a.pick))
        if not a.dry: write(a.q, C, chosen)
