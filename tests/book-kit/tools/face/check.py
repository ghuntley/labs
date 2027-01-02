"""Checks alignment quality on a game's own lines, where no reference alignment exists.

  python tools/face/check.py MANIFEST [--config F] [--where EXPR] [--by speaker] [--n 40] [--splice 12] [--agree] [--mix MANIFEST]

Per group it reports median pitch, confidence and three independent measures:
  edge    distance between aligned vowel/sibilant boundaries and the acoustic crossover found from band energies
  splice  how far word starts move when two clips are joined end to end and aligned as one line, against each clip alone
  agree   distance between word starts found by the phoneme and the character aligner (needs both installed)
With --mix, each clip is joined after a clip of the other manifest as two parts of one line, each in its own language.
"""
import os, sys, json, argparse, collections, random
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../py'))
from face import build as B, audio, align as A, perform as P, text as T

ap = argparse.ArgumentParser(); ap.add_argument('manifest'); ap.add_argument('--config'); ap.add_argument('--where', action='append', default=[])
ap.add_argument('--by', default='speaker'); ap.add_argument('--groups'); ap.add_argument('--n', type=int, default=40); ap.add_argument('--splice', type=int, default=12)
ap.add_argument('--agree', action='store_true'); ap.add_argument('--mix'); ap.add_argument('--jobs', type=int); ap.add_argument('--json'); ap.add_argument('--root')
a = ap.parse_args()
m = B.read_manifest(a.manifest); lines = m.pop('lines', []); cfg = dict(m)
if a.config: cfg.update(json.load(open(a.config)))
for c in a.where: lines = [l for l in lines if B.matches(l, c)]
lines = [B.normalise(l) for l in lines]
roots = [r for r in (a.root, cfg.get('root'), os.path.dirname(os.path.abspath(a.manifest)), B.REPO) if r]
b = B.Builder(cfg, 'phoneme', a.jobs, os.path.join(A.HOME, 'cache'))


def load(l): return audio.load(B.resolve(l['file'], roots), l.get('offset'), l.get('duration'), l.get('byteOffset'), l.get('byteLength'))


def edges(segs, F):
    """Signed offsets (s) of aligned boundaries from the point where sibilance overtakes voicing."""
    from scipy.ndimage import uniform_filter1d
    r = uniform_filter1d(F.hi - F.lo, 3); out = []
    for p, q in zip(segs, segs[1:]):
        if abs(p.t1 - q.t0) > 0.005: continue
        up = p.c in P.VOWELS and q.c in ('S', 'SH'); dn = p.c in ('S', 'SH') and q.c in P.VOWELS
        if not (up or dn) or p.t1 - p.t0 < 0.05 or q.t1 - q.t0 < 0.05: continue
        i0, i1, i2 = int(p.t0 * 100), int(round(p.t1 * 100)), min(len(r) - 1, int(q.t1 * 100))
        lo, hi = r[i0:max(i0 + 1, i1)].mean(), r[i1:max(i1 + 1, i2)].mean()
        if abs(hi - lo) < 12 or (hi > lo) != up: continue
        thr = (lo + hi) / 2; s0, s1 = max(i0, i1 - 8), min(i2, i1 + 8)
        w = (r[s0:s1 + 1] > thr) if up else (r[s0:s1 + 1] < thr)
        xs = [s0 + k for k in range(1, len(w)) if w[k] and not w[k - 1]]
        if xs: out.append(p.t1 - min(xs, key=lambda k: abs(k - i1)) / 100)
    return out


def trim(x, l):
    """The clip cut close around its speech, with its word starts."""
    wt = words_at(align(x, B.words_of(l, b.lex, cfg)[0])[0])
    if not wt: return None
    a, z = max(0, min(v[0] for v in wt.values()) - 0.03), min(len(x) / 16000, max(v[1] for v in wt.values()) + 0.03)
    return x[int(a * 16000):int(z * 16000)], {i: v[0] - a for i, v in wt.items()}


def words_at(segs):
    wt = {}
    for s in segs:
        if s.w >= 0: wt.setdefault(s.w, [s.t0, s.t1])[1] = s.t1
    return wt


def align(x, words):
    F = audio.Features(x); post = b.posteriors('phoneme', x); r = A.align_phones(post, words)
    r['toks'] = b.repair(r['toks'], words, A.free_phones(post))
    return P.segment(r['toks'], F, words), F, r['conf']


MIX = []
if a.mix:
    other = [B.normalise(l) for l in B.read_manifest(a.mix)['lines']]; other = [l for l in other if not l.get('parts') and 4 <= len(B.spoken(l).split()) <= 14]
    random.Random(2).shuffle(other); MIX = [(load(l), l) for l in other[:64]]
groups = collections.defaultdict(list)
for l in lines: groups[str(l.get(a.by))].append(l)
want = a.groups.split(',') if a.groups else sorted(groups, key=lambda g: -len(groups[g]))[:8]
res = {}
print(f"{'group':12s} {'n':>4s} {'f0':>5s} {'conf':>5s} {'edge ms':>8s} {'<30ms':>6s} {'splice ms':>10s} {'<50ms':>6s} {'agree ms':>9s}")
for g in want:
    L = [l for l in groups[g] if len(B.spoken(l).split()) >= 4]; random.Random(1).shuffle(L); L = L[:a.n]
    f0, conf, E, S, G, keep = [], [], [], [], [], []
    for l in L:
        x = load(l); w = B.words_of(l, b.lex, cfg)[0]; segs, F, c = align(x, w)
        conf.append(c); E += edges(segs, F)
        v = F.f0[F.voiced]
        if len(v) > 10: f0.append(float(np.median(v)))
        if len(x) < 16000 * (12 if a.mix else 6) and not l.get('parts'): keep.append((x, l))
        if a.agree and len(G) < 400:
            cm = b.model('char'); rc = A.align_chars(b.posteriors('char', x), cm.labels, w)
            p1, p2 = words_at(segs), words_at(P.segment(rc['toks'], F, w, 'char'))
            G += [abs(p1[i][0] - p2[i][0]) for i in p1 if i in p2 and i > 0]
    pairs = [(MIX[(i + len(res) * 7) % len(MIX)], k) for i, k in enumerate(keep)] if a.mix else list(zip(keep[::2], keep[1::2]))
    for (x1, l1), (x2, l2) in pairs[:a.splice]:
        A1, A2 = trim(x1, l1), trim(x2, l2)
        if not A1 or not A2: continue
        (x1, w1), (x2, w2) = A1, A2; cut = len(x1) / 16000
        w = B.words_of({'parts': [{'text': l1['text'], 'lang': l1.get('lang')}, {'text': l2['text'], 'lang': l2.get('lang')}]}, b.lex, cfg)[0]
        n1 = next((i for i, q in enumerate(w) if q.tag == 1), 0)
        if not n1: continue
        w[n1 - 1].brk = 0
        for q in w[n1:]: q.sent = w[n1 - 1].sent
        wt = words_at(align(np.concatenate([x1, x2]), w)[0])
        S += [abs(wt[n1 + i][0] - (t + cut)) for i, t in w2.items() if n1 + i in wt]
        S += [abs(wt[i][0] - t) for i, t in w1.items() if i in wt and i >= n1 - 3]
    E, S, G = np.abs(E) * 1000, np.array(S) * 1000, np.array(G) * 1000
    med = lambda v: float(np.median(v)) if len(v) else float('nan')
    res[g] = dict(n=len(L), f0=med(f0), conf=float(np.mean(conf)) if conf else 0, edge=med(E), edge30=float((E < 30).mean()) if len(E) else 0, edges=len(E), splice=med(S), spliceMean=float(S.mean()) if len(S) else None, splice50=float((S < 50).mean()) if len(S) else 0, agree=med(G))
    r = res[g]; print(f"{g:12s} {r['n']:4d} {r['f0']:5.0f} {r['conf']:5.2f} {r['edge']:8.1f} {100 * r['edge30']:5.0f}% {r['splice']:10.1f} {100 * r['splice50']:5.0f}% {r['agree']:9.1f}", flush=True)
if a.json: json.dump(res, open(a.json, 'w'), indent=1)
