"""Designs an original synthetic voice for each character from the text in cast.json. No real person is cloned.

  python casting.py jobs QUEUE [round] [names...]   queue auditions (STUDIO_CAST=1 bash setup.sh QUEUE NAME records them)
  python casting.py cast QUEUE [--dry] [name=id...] choose the best fitting, most distinct audition of each
"""
import collections, glob, json, math, os, re, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
CAST = json.load(open(os.path.join(HERE, 'cast.json')))
TAIL = ' Clean, dry studio recording on a close microphone. Natural, grounded delivery at conversational volume, like a professional actor in a film scene.'

# trait -> [(head, sign)]
TRAITS = {'narr': [('v_S_NARR', 1), ('v_S_STRY', 1)], 'full': [('v_FULL', 1), ('v_R_CHST', 1)], 'thin': [('v_FULL', -1)], 'warm': [('v_WARM', 1), ('Warm_vs._Cold', -1)],
          'rough': [('v_ROUG', 1)], 'tired': [('Fatigue_Exhaustion', 1)], 'dom': [('Submissive_vs._Dominant', 1), ('v_STNC', 1)], 'auth': [('v_S_AUTH', 1)],
          'soft': [('Soft_vs._Harsh', -1)], 'harsh': [('Soft_vs._Harsh', 1)], 'low': [('v_REGS', -1), ('High-Pitched_vs._Low-Pitched', 1)],
          'dram': [('v_S_DRAM', 1)], 'expr': [('Monotone_vs._Expressive', 1)], 'flat': [('Monotone_vs._Expressive', -1), ('v_RANG', -1)],
          'hum': [('Serious_vs._Humorous', 1)], 'old': [('v_AGEV', 1), ('Age', 1)], 'young': [('v_AGEV', -1), ('Age', -1)], 'vuln': [('v_VULN', 1)],
          'calm': [('v_AROU', -1), ('v_TENS', -1)], 'fast': [('v_TEMP', 1)], 'nasal': [('v_R_NASL', 1)]}
WANT = {'dude': 'calm1.2 warm.6 rough.5 fast-.6', 'walter': 'full1.2 dom.8 expr.5 low.5', 'donny': 'soft1 warm.8 vuln.4 young.5', 'stranger': 'narr1.2 low1 rough.8 warm.6 fast-.6',
        'lebowski': 'auth1.2 dom.8 old.6', 'brandt': 'dom-1 thin.5 expr.5', 'maude': 'dom1 low.6 auth.6', 'bunny': 'young1 soft.5', 'uli': 'warm-1 dom.6',
        'kiefer': 'nasal1 thin.6', 'franz': 'low1 fast-1 flat.6', 'treehorn': 'soft.8 calm.8 low.5', 'quintana': 'dram1 dom.6 full.5', 'blond': 'rough.8 dom.6',
        'woo': 'dom.6 young.5', 'smokey': 'soft1 vuln1', 'marty': 'soft1 dom-.8', 'knox': 'hum1 nasal.4', 'dafino': 'nasal1 fast.8', 'chief': 'rough1 low.6 dom.8',
        'tony': 'rough.8 hum.8', 'gary': 'tired.8 rough.6 flat.5', 'waitress': 'tired.5 dom.4', 'cop': 'young.8', 'cop2': 'flat.8 low.5', 'lotcop': 'hum1',
        'pilar': 'warm1', 'neighbor': 'expr.8', 'cabbie': 'low1 rough.6', 'doctor': 'calm1', 'donnelly': 'soft1 calm.6', 'chauffeur': 'rough1',
        'franziska': 'soft.8 calm.6', 'salnicker': 'thin1 nasal.5', 'rolvaag': 'flat1.2', 'tv': 'auth1'}


def jobs(q, rnd='0', names=()):
    import produce
    used = {l['voice'] for l in produce.plan()}
    out = [{'id': f'{n}.{rnd}{i}', 'kind': 'cast', 'who': n, 'text': CAST[n]['ref'], 'desc': CAST[n]['design'] + TAIL, 'seed': 4100 + int(rnd) * 1000 + i * 31 + len(n)}
           for n in (names or [n for n in CAST if n in used]) for i in range(CAST[n]['n'])]
    os.makedirs(f'{q}/jobs', exist_ok=True); json.dump(out, open(f'{q}/jobs/a-cast{rnd}.json', 'w'))
    print(len(out), 'auditions queued')


def sex(n): return 'f' if re.search(r'\bwoman\b', CAST[n]['design']) else 'm'
def age(n): return int(re.search(r'(\d+)-year', CAST[n]['design'])[1])


def cast(q, forced, dry=False):
    import ears, produce, studio, soundfile as sf
    from moods import parse
    C = {}
    for f in sorted(glob.glob(q + '/out/a*/*.zip')):
        meta, _, e = studio.read(f, audio=False); r = meta['takes'][0]
        if not r.get('silent') and r['f0']: C[meta['id']] = dict(r, e=e[0], job=meta['job'], who=meta['job']['who'], f=f)
    by = collections.defaultdict(collections.Counter); meet = collections.Counter(); n = collections.Counter()
    for l in produce.plan(): by[l['ch']][l['voice']] += 1; n[l['voice']] += 1
    for c in by.values():
        for a in c:
            for b in c:
                if a != b: meet[a, b] += min(c[a], c[b])
    whos = sorted({r['who'] for r in C.values()})
    T = ears.describe([CAST[w]['design'] for w in whos]); T -= T.mean(0); T = dict(zip(whos, T))
    stats = {}
    for g in 'mf':
        rs = [r for r in C.values() if sex(r['who']) == g] or list(C.values())
        stats[g] = ({h: (np.mean([r['attr'][h] for r in rs]), np.std([r['attr'][h] for r in rs]) + 0.05) for h in rs[0]['attr']}, np.mean([r['e'][192:] for r in rs], 0))
    for r in C.values():
        w, a = r['who'], r['attr']; g = sex(w); st, cm = stats[g]
        z = lambda t: np.mean([sg * (a[h] - st[h][0]) / st[h][1] for h, sg in TRAITS[t]])
        fem = (a['Gender'] + 0.8) / 2.2 * 0.5 + (5.2 - a['v_GEND']) / 4.2 * 0.5
        lo, hi = CAST[w]['f0']; off = max(0, 12 * math.log2(lo / r['f0']), 12 * math.log2(r['f0'] / hi))
        want = sum(v * max(-2, min(2, z(t))) for t, v in parse(WANT.get(w, '')).items())
        r['match'] = float((r['e'][192:] - cm) @ T[w]) / 0.05; cps = len(r['job']['text']) / max(1, r['dur'])
        r['score'] = (1.0 * min(r['mos'], 4.5) - 3 * max(0, 3.5 - r['mos']) - 15 * max(0, r['cer'] - 0.03) + 4 * min(1, fem if g == 'f' else 1 - fem)
                      - 0.8 * off + 0.5 * max(-2, min(2, z('old') * (age(w) - 45) / 25)) + 0.6 * want + 0.3 * max(-2.5, min(2.5, r['match']))
                      - 0.3 * max(0, a['v_S_CART'] - 3.5) - 1.2 * max(0, a['v_AROU'] - 3.0) + 0.3 * min(a['genuine'], 2) - (1 if cps < 8 or cps > 22 else 0) - max(0, r['gap'] - 1.5))
    chosen = dict(forced)
    def total(w, r):
        # keep voices that share scenes apart; bit parts give way to leads
        pen = [min(1.5, 0.2 + meet[w, v] / 6) * min(1, n[v] / max(1, n[w])) * 12 * max(0, float(r['e'][:192] @ C[o]['e'][:192]) - 0.5) for v, o in chosen.items() if v != w]
        return r['score'] - sum(sorted(pen)[-3:])
    opts = {w: [i for i in C if C[i]['who'] == w] for w in whos}
    order = sorted(whos, key=lambda w: -n[w])
    for _ in range(3):
        for w in order:
            if w not in forced: chosen[w] = max(opts[w], key=lambda i: total(w, C[i]))
    for w in order:
        for i in sorted(opts[w]):
            r = C[i]; a = r['attr']; sim, o = max((float(r['e'][:192] @ C[o]['e'][:192]), o) for v, o in chosen.items() if v != w)
            print(f"{'*' if chosen[w] == i else ' '} {i:13} f0 {r['f0']:3.0f} g{a['v_GEND']:.1f} age{a['v_AGEV']:.1f} rough{a['v_ROUG']:.1f} aro{a['v_AROU']:.1f} "
                  f"expr{a['Monotone_vs._Expressive']:.1f} cart{a['v_S_CART']:.1f} mos{r['mos']:.1f} {r['dur']:4.1f}s m{r['match']:+.1f} s{r['score']:.1f}/{total(w, r):.1f} ~{o} {sim:.2f}")
    if dry: return
    os.makedirs(q + '/refs', exist_ok=True); refs = {}
    cm = np.mean([C[i]['e'][192:] for i in chosen.values()], 0)
    for w, i in chosen.items():
        r = C[i]; meta, (x,), _ = studio.read(r['f']); sr = meta['sr']
        a, b, _ = ears.bounds(x, sr); x = x[max(0, a - sr // 20):b + sr // 6]; x = x / (np.abs(x).max() + 1e-6) * 0.8
        sf.write(f'{q}/refs/{w}.flac', x, sr, subtype='PCM_16')
        refs[w] = dict(id=i, text=r['heard'] if r['cer'] > 0.03 else r['job']['text'], f0=r['f0'], mos=r['mos'], voiced=r['voiced'], attr=r['attr'],
                       spk=[round(float(v), 4) for v in r['e'][:192]], cmean=[round(float(v), 4) for v in 0.5 * (cm + r['e'][192:])])
    json.dump(refs, open(q + '/refs/refs.json', 'w'))
    print(len(refs), 'voices cast')


if __name__ == '__main__':
    cmd, q, *rest = sys.argv[1:]
    if cmd == 'jobs': jobs(q, *rest[:1], names=rest[1:])
    else: cast(q, dict(a.split('=') for a in rest if '=' in a), '--dry' in rest)
