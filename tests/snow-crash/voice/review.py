"""Judges every take against the rest of that speaker's lines, picks the best
and asks for retakes where the best falls short.

  python review.py QUEUE [report]
  python review.py QUEUE again
  python review.py QUEUE retake PHASE [ROUND] [LIMIT]
  python review.py QUEUE collect DIR

QUEUE/notes.json, if present, holds hand judgements: {"reject": {"<phase>/<id>_<n>": why}, "prefer": ["<phase>/<id>_<n>"], "accept": [ids]}.
"""
import collections, difflib, glob, json, math, os, re, shutil, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build import script, slug, feel, retake, spread, queue, expected, say, CALM
from moods import FAMILIES, STRONG, HOT, PLAIN

SOFT = {'hush', 'dream', 'awe', 'tender', 'sad', 'weary'}
NOISE = {'and', 'of', 'uh', 'um', 'oh', 'ah', 'ugh', 'heh', 'ha', 'haha', 'huh', 'hmm', 'mm', 'ooh', 'aw', 'whoa', 'wow'}


def tokens(s):
    s = re.sub(r'\[[^\]]*\]|<[^>]*>', ' ', s).lower().replace('’', "'").replace('-', ' ')
    s = re.sub(r"\b(?:[a-z]\.){2,}", lambda m: ' ' + m.group().replace('.', ' ') + ' ', s)
    return re.findall(r"[a-z']+|\d+", s)


def slips(l, heard):
    """Words dropped, added or repeated, which a letter match forgives in a long line."""
    if re.search(r'\d', heard): return 0
    b = tokens(heard); best = 9
    for w in (l['say'], l['text']):
        a = tokens(w); n = 0
        for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
            x, y = a[i1:i2], b[j1:j2]
            if op in ('delete', 'insert'): n += sum(k not in NOISE for k in x + y)
            elif op == 'replace' and len(y) > len(x) and any(p == q for p, q in zip(y, y[1:])): n += 1
            elif op == 'replace' and 'yt' in x and not re.search(r'y.?t', ''.join(y)): n += 1
        best = min(best, n)
    return best


def gather(q):
    S = {l['id']: l for l in script()}
    refs = json.load(open(f'{q}/refs/refs.json'))
    T = collections.defaultdict(list); tried = collections.Counter(); wall = [0, 0.0, 0.0]
    for jf in sorted(glob.glob(f'{q}/jobs/*.json')):
        phase = os.path.basename(jf)[:-5]
        if 'cast' in phase or phase.startswith('_'): continue
        d = f'{q}/out/{phase}'
        have = set(os.listdir(d)) if os.path.isdir(d) else set()
        for j in json.load(open(jf)):
            i = j['id']
            if i not in S or i + '.json' not in have: continue
            if j.get('src') and j['src'] != refs[j['voice']].get('src'): continue  # recast since
            if j.get('want') and S[i]['text'] not in j['want']: continue  # rewritten since
            o = json.load(open(f'{d}/{i}.json')); tried[i] += 1
            for t in o['takes']:
                wall[0] += 1; wall[1] += t.get('wall', 0); wall[2] += t.get('dur', 0)
                if not t.get('kept') or f"{i}_{t['i']}.flac" not in have: continue
                t.update(line=i, phase=phase, path=f"{d}/{i}_{t['i']}.flac", text=t.get('said') or j['takes'][t['i']]['text'], job=j)
                v = np.array(t.get('vp') or [0.0]); t['v'] = v / (np.linalg.norm(v) + 1e-9)
                T[i].append(t)
    return S, refs, T, tried, wall


class Review:
    def __init__(self, q):
        self.q = q
        self.S, self.refs, self.T, self.tried, self.wall = gather(q)
        notes = json.load(open(f'{q}/notes.json')) if os.path.exists(f'{q}/notes.json') else {}
        again = json.load(open(f'{q}/again.json')) if os.path.exists(f'{q}/again.json') else {}
        for i, ts in self.T.items():
            for t in ts:
                h = again.get(f"{t['phase']}/{i}_{t['i']}")
                if h and h[1] >= t['acc'] - 0.01: t.update(heard=h[0], acc=max(t['acc'], h[1]), lost=min(t['lost'], h[2]))
        self.reject, self.accept, self.prefer = notes.get('reject', {}), set(notes.get('accept', [])), set(notes.get('prefer', []))
        by = collections.defaultdict(list)
        for i, ts in self.T.items(): by[self.S[i]['role']] += ts
        self.base = {}
        for r, ts in by.items():
            ref = self.refs[slug(r)]
            good = [t for t in ts if t['speech'] > 2 and t['acc'] > 0.9 and not t.get('capped')] or ts
            calm = [t for t in good if self.S[t['line']]['fam'] not in HOT] or good
            w = min(1, len(calm) / 12)
            # the speaker's resting point, with the intended shifts taken back out
            est = lambda k, n: float(np.median([t[k] - 0.7 * FAMILIES[self.S[t['line']]['fam']][n] for t in calm]))
            c = np.mean([t['v'] for t in calm], 0); c /= np.linalg.norm(c) + 1e-9
            b = dict(ref, aro=w * est('aro', 1) + (1 - w) * ref['aro'], val=w * est('val', 2) + (1 - w) * ref['val'],
                     mos=w * float(np.median([t['mos'] for t in calm])) + (1 - w) * 4.2,
                     pace=w * float(np.median([(t['speech'] - t['idle']) / expected(self.S[t['line']]) for t in calm])) + (1 - w),
                     f0m=float(np.median([t['f0'] for t in calm if t['f0']] or [ref['f0']])))
            for t in ts: t['cen'] = float(w * (t['v'] @ c) + (1 - w) * (t['sim'] + 0.12))
            b['cen'] = w * float(np.median([t['cen'] for t in calm])) + (1 - w) * 0.75
            self.base[r] = b
        for i, ts in self.T.items():
            for t in ts: self.judge(self.S[i], t)
        self.best = {i: max(ts, key=lambda t: t['rate']) for i, ts in self.T.items()}

    def judge(self, l, t):
        b = self.base[l['role']]; fam = l['fam']; _, a, v, emo, avoid, _ = FAMILIES[fam]
        f = feel(l, b); sp = t['speech']; n = len(l['say'].split())
        t['da'], t['dv'] = t['aro'] - b['aro'], t['val'] - b['val']
        wa, wv = f['aro'] - b['aro'], f['val'] - b['val']
        if -0.05 < wa < 0.12 and re.search(r'quiet|\blow\b|\bsoft|subdued|murmur', l['dir']): wa = min(wa, -0.08) if wa < 0.05 else 0

        def off(x, want):
            e = x - want
            if abs(want) < 0.05: return 0.5 * max(0, abs(e) - 0.06)
            return abs(e) * (0.4 if e * want > 0 else 1)
        hit = min(1, sum(t['emo'].get(e, 0) for e in emo.split()))
        bad = min(1, sum(t['emo'].get(e, 0) for e in avoid.split()))
        t['miss'] = (min(1.2, 4 * off(t['da'], wa)) + 0.3 * min(1.0, 3 * off(t['dv'], wv))) * (1 - 0.4 * hit)
        t['short'] = (abs(wa) - t['da'] * math.copysign(1, wa)) if abs(wa) >= 0.08 else 0
        t['ratio'] = (sp - t['idle']) / expected(l) / b['pace']
        hot = fam in HOT
        t['mosf'] = max(2.2, min(3.5, b['mos'] - 0.7 - (0.7 if hot else 0.4 if fam in SOFT or fam in STRONG else 0) - (0.5 if sp < 2.5 else 0)))
        t['cenf'] = min(0.72, b['cen'] - 0.12) - (0.08 if hot else 0.06 if fam in SOFT else 0) - (0.06 if sp < 3 else 0) - (0.1 if sp < 2 else 0)
        need = 0.6 if n <= 2 else 0.75 if n <= 4 else 0.84 if n <= 8 else 0.88
        t['wrong'] = l.get('check') is not False and (t['acc'] < need or t['lost'] > t['job'].get('lost', 14))
        t['slip'] = slips(l, t['heard']) if l.get('check') is not False else 0
        t['note'] = self.reject.get(f"{t['phase']}/{t['line']}_{t['i']}")
        s = -1.3 * t['miss'] + 0.6 * hit - 0.4 * bad - 3 * max(0, t['short'] - 0.04)
        if t['text'] == say(l, plain=True) and t['text'] != say(l): s -= 0.15  # the written direction is the truer one
        if fam not in ('flat', 'deadpan', 'hush'): s += 0.3 * min(t['rng'], 12) / 12
        s += 0.4 * (min(t['mos'], 4.4) - b['mos']) - 1.5 * max(0, t['mosf'] - t['mos'])
        if sp > 1.5: s += 1.5 * min(0, t['cen'] - b['cen'] + 0.05) - 5 * max(0, t['cenf'] - t['cen'])
        s -= max(0, t['aro'] - (0.93 if hot else 0.86)) * 6
        s -= max(0, t['ratio'] - 1.45) * 2 + max(0, 0.72 - t['ratio']) * 4 + max(0, t['gap'] - 1.2) * 0.5
        if t['wrong']: s -= 3 + 8 * max(0, need - t['acc'])
        elif t['acc'] < 0.97: s -= (0.97 - t['acc']) * 4
        if t.get('capped'): s -= 4
        s -= 1.2 * min(2, t['slip']) + (5 if t['note'] else 0)
        if f"{t['phase']}/{t['line']}_{t['i']}" in self.prefer: s += 10
        t['rate'] = s

    def why(self, t):
        l = self.S[t['line']]; fam = l['fam']; sp = t['speech']; n = len(l['say'].split())
        if t['note']: return t['note']
        if l['id'] in self.accept and f"{t['phase']}/{t['line']}_{t['i']}" in self.prefer: return None  # chosen by hand
        if t['wrong'] or t.get('capped'): return 'words'
        if l.get('check') is False or l['id'] in self.accept: return None
        if t['slip']: return 'words'
        if n > 5 and not 0.58 <= t['ratio'] <= 1.9: return 'off'
        if (sp > 1.0 and t['mos'] < (2.7 if fam in HOT else 3.0) or t['mos'] < 2.5) and not l['d']['sound']: return 'hot' if t['da'] > 0.1 and FAMILIES[fam][1] > 0 else 'off'
        if sp > 1.8 and (t['mos'] < t['mosf'] - 0.2 or t['cen'] < t['cenf'] - 0.04):
            return 'hot' if t['da'] > 0.15 and fam in HOT | STRONG else 'off'
        if fam not in HOT and t['aro'] > 0.9: return 'hot'
        if n > 3 and fam not in PLAIN and len(l['d']['parts']) == 1:
            if fam in STRONG and t['short'] > 0.11 and t['miss'] > 0.35 and l['role'] not in CALM: return 'weak'
            if t['short'] > 0.14 and t['miss'] > 0.6 and l['role'] not in CALM: return 'weak'
            if t['rng'] < 4.5 and sp > 2.5 and fam in STRONG | {'annoy', 'worry', 'cocky', 'drama', 'wry'} and l['role'] not in CALM: return 'weak'
        return None

    def report(self):
        B = list(self.best.values()); k, wall, dur = self.wall
        print(f"{len(B)}/{len(self.S)} lines, {k} takes ({k / max(1, len(B)):.2f} a line), rtf {wall / max(1, dur):.1f}, {sum(t['speech'] for t in B) / 60:.1f} min")
        if not B: return
        m = lambda ts, key: np.mean([t[key] for t in ts]) if ts else 0
        print(f"acc {m(B, 'acc'):.3f} mos {m(B, 'mos'):.2f} sim {m(B, 'sim'):.2f} cen {m(B, 'cen'):.2f} miss {m(B, 'miss'):.2f}")
        print('short of the mark:', collections.Counter(self.why(t) for t in B if self.why(t)))
        print('first takes:', collections.Counter(w for t in B for w in t['why'].split(',') if w))
        G = collections.defaultdict(list)
        for t in B: G[self.S[t['line']]['fam']].append(t)
        for f, ts in sorted(G.items(), key=lambda x: -FAMILIES[x[0]][1]):
            _, a, v, emo, _, _ = FAMILIES[f]
            hit = np.mean([min(1, sum(t['emo'].get(e, 0) for e in emo.split())) for t in ts])
            print(f"  {f:9s} {len(ts):4d} A {m(ts, 'da'):+.2f}/{a:+.2f} V {m(ts, 'dv'):+.2f}/{v:+.2f} hit {hit:.2f} miss {m(ts, 'miss'):.2f} mos {m(ts, 'mos'):.2f} pace {m(ts, 'ratio'):.2f}")
        G = collections.defaultdict(list)
        for t in B: G[self.S[t['line']]['role']].append(t)
        for r, ts in sorted(G.items(), key=lambda x: -len(x[1]))[:30]:
            b = self.base[r]
            print(f"  {r:12s} {len(ts):4d} mos {m(ts, 'mos'):.2f} sim {m(ts, 'sim'):.2f} cen {m(ts, 'cen'):.2f} A {b['aro']:.2f} (ref {self.refs[slug(r)]['aro']:.2f}) V {b['val']:.2f} f0 {b['f0m']:.0f}/{b['f0']} pace {b['pace']:.2f} miss {m(ts, 'miss'):.2f}")


def show(R, t):
    l = R.S[t['line']]
    e = ' '.join(f'{k[:4]}{v:.1f}' for k, v in sorted(t['emo'].items(), key=lambda x: -x[1])[:2])
    return (f"{l['id']:8s} {l['role'][:9]:9s} {l['fam']:7s} acc{t['acc']:.2f} mos{t['mos']:.2f} cen{t['cen']:.2f} A{t['da']:+.2f} V{t['dv']:+.2f} x{t['ratio']:.2f} {e:16s} {t['text'][:150]}"
            + (f"\n      heard: {t['heard'][:150]}" if t['acc'] < 0.93 else ''))


if __name__ == '__main__':
    R = Review(sys.argv[1]); cmd = sys.argv[2] if len(sys.argv) > 2 else 'report'
    if cmd == 'report':
        R.report()
        if len(sys.argv) > 3:
            for t in sorted(R.best.values(), key=lambda t: t['rate']):
                if R.why(t) == sys.argv[3]: print(show(R, t))
    elif cmd == 'again':
        # a second hearing of doubtful takes, with their soft onsets and tails left in
        import listen
        p = f'{R.q}/again.json'; again = json.load(open(p)) if os.path.exists(p) else {}
        for i, ts in R.T.items():
            l = R.S[i]
            if l.get('check') is False: continue
            for t in ts:
                k = f"{t['phase']}/{i}_{t['i']}"
                if k in again or (t['acc'] >= 0.995 and not t['slip']): continue
                h = listen.hear(listen.load(t['path'])); acc, lost = listen.match([l['say'], l['text']], h)
                again[k] = [h, round(acc, 3), lost]
        json.dump(again, open(p, 'w')); print(len(again), 'heard again')
    elif cmd == 'retake':
        rnd = int(sys.argv[4]) if len(sys.argv) > 4 else 1; lim = int(sys.argv[5]) if len(sys.argv) > 5 else 400
        todo = [(i, 'words') for i in R.tried if i not in R.best]
        todo += [(t['line'], R.why(t)) for t in sorted(R.best.values(), key=lambda t: (not t['wrong'], t['rate'])) if R.why(t) and R.tried[t['line']] <= rnd]
        jobs = []
        for i, w in todo[:lim]:
            ref = R.refs[slug(R.S[i]['role'])]; b = R.base.get(R.S[i]['role'], ref)
            j = retake(R.S[i], b, w, rnd); j['src'] = ref.get('src'); j['exp'] = round(j['exp'] * b.get('pace', 1), 2); j['min'] = 2; j['keepall'] = 1; jobs.append(j)
        print(collections.Counter(w for _, w in todo[:lim]))
        if jobs: queue(R.q, sys.argv[3], spread(jobs, int(open(f'{R.q}/WORKERS').read())))
    elif cmd == 'collect':
        os.makedirs(sys.argv[3], exist_ok=True)
        for i, t in R.best.items(): shutil.copyfile(t['path'], f'{sys.argv[3]}/{i}.flac')
        print(len(R.best), 'collected; missing', [i for i in R.S if i not in R.best])
