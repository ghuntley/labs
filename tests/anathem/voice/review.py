# Gathers recorded takes, chooses one for every line and lists the lines worth recording again.
#   python review.py pull <queue> <work dir>
#   python review.py choose <work dir> <refs.json> [--manner manner.npz] [--redo FILE] [--show N]
# `choose` links the chosen takes into <work dir>/best for master.py.
import os, re, sys, io, json, glob, difflib, argparse, tarfile, collections, statistics as st

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'kit'))
from judge import judge, drift

# How each mood should move the qualities heard by manner.py, in spreads.
FEEL = {
    'explain': 'Interest:.6 Concentration:.6', 'calm': 'Arousal:-.8 Contentment:.6 Distress:-.6',
    'flat': 'Monotone_vs._Expressive:-1.5 Emotional_Numbness:1 Arousal:-.7', 'warm': 'Valence:1 Affection:.9 Contentment:.6',
    'tender': 'Affection:1 Soft_vs._Harsh:-1 Vulnerable_vs._Emotionally_Detached:-.8 Arousal:-.6', 'hope': 'Hope_Enthusiasm_Optimism:1.3 Valence:.9',
    'joy': 'Elation:1.3 Valence:1.2 Arousal:.8', 'excited': 'Arousal:1.2 Elation:1 Hope_Enthusiasm_Optimism:.9 talking_speed:.6',
    'eager': 'Hope_Enthusiasm_Optimism:1.1 Interest:.8 Arousal:.7 Elation:.6', 'triumph': 'Triumph:1.3 Pride:1 Arousal:1 Elation:.7',
    'proud': 'Pride:1.3 Submissive_vs._Dominant:.6 Valence:.6 Confident_vs._Hesitant:-.6', 'respect': 'Pride:.6 Thankfulness_Gratitude:.8 Affection:.5',
    'jokey': 'Amusement:1.4 Serious_vs._Humorous:1.2 Teasing:.7 Valence:.7', 'wry': 'Amusement:.9 Serious_vs._Humorous:.9 Teasing:.5',
    'dry': 'Monotone_vs._Expressive:-.6 Arousal:-.5', 'smug': 'Pride:.9 Contempt:.8 Teasing:.7 Submissive_vs._Dominant:.6',
    'sly': 'Teasing:.7 Malevolence_Malice:.6 Amusement:.5', 'scorn': 'Contempt:1.4 Disgust:.7 Valence:-.6',
    'angry': 'Anger:1.5 Impatience_and_Irritability:1 Arousal:1.1 Soft_vs._Harsh:.8', 'defiant': 'Anger:1 Submissive_vs._Dominant:.9 Arousal:.8 Confident_vs._Hesitant:-.7',
    'command': 'Submissive_vs._Dominant:1.3 Arousal:1 Confident_vs._Hesitant:-.8 Soft_vs._Harsh:.6', 'stern': 'Submissive_vs._Dominant:1 Serious_vs._Humorous:-.8 Soft_vs._Harsh:.6 Valence:-.5',
    'cold': 'Vulnerable_vs._Emotionally_Detached:.8 Valence:-.7 Contempt:.6 Affection:-.6', 'resolve': 'Confident_vs._Hesitant:-1 Submissive_vs._Dominant:.8 Concentration:.6 Pride:.5',
    'earnest': 'Vulnerable_vs._Emotionally_Detached:-.8 Serious_vs._Humorous:-.8 Hope_Enthusiasm_Optimism:.5', 'curious': 'Interest:1.3 Astonishment_Surprise:.4',
    'think': 'Contemplation:1.2 Concentration:.6 Arousal:-.4', 'intrigue': 'Interest:1 Contemplation:.5', 'mystery': 'Arousal:-.5 Interest:.6 Contemplation:.5',
    'wonder': 'Awe:1.2 Interest:.8 Valence:.7', 'awe': 'Awe:1.4 Interest:.6 Serious_vs._Humorous:-.6', 'surprise': 'Astonishment_Surprise:1.4 Arousal:1',
    'solemn': 'Serious_vs._Humorous:-1 Arousal:-.4 Awe:.5 talking_speed:-.5', 'grave': 'Serious_vs._Humorous:-1 Valence:-.9 Sadness:.5',
    'tense': 'Fear:.8 Distress:.7 Serious_vs._Humorous:-.8 Arousal:.5', 'urgent': 'Arousal:1.2 talking_speed:1 Distress:.6',
    'nervous': 'Confident_vs._Hesitant:1 Fear:.8 Distress:.6 Doubt:.5', 'dread': 'Fear:1 Valence:-.8 Serious_vs._Humorous:-1',
    'fear': 'Fear:1.4 Distress:1.1 Arousal:1 Helplessness:.6', 'whisper': 'Arousal:-1 Soft_vs._Harsh:-1',
    'sad': 'Sadness:1.4 Valence:-1 Arousal:-.7 Disappointment:.6', 'grief': 'Sadness:1.5 Distress:1 Vulnerable_vs._Emotionally_Detached:-1 Valence:-1',
    'weary': 'Fatigue_Exhaustion:1.3 Arousal:-1 Sadness:.5', 'sheepish': 'Embarrassment:1.3 Confident_vs._Hesitant:.8',
}
FEEL = {m: {a: float(w) for a, w in (x.split(':') for x in v.split())} for m, v in FEEL.items()}


def pull(q, work, prefix=''):
    os.makedirs(work, exist_ok=True)
    for f in sorted(os.listdir(f'{q}/done')):
        if not (f.startswith(prefix) and f.endswith('.tar')) or os.path.exists(f'{work}/.{f}'): continue
        name, n, _ = f.split('.')
        with tarfile.open(fileobj=io.BytesIO(open(f'{q}/done/{f}', 'rb').read())) as t:
            for m in t.getmembers():
                if m.name.endswith('/log.jsonl'): m.name = f'{name}/log.{n}.jsonl'
                t.extract(m, work, filter='data')
        if not os.path.exists(f'{work}/{name}.json'): open(f'{work}/{name}.json', 'wb').write(open(f'{q}/batch/{name}.json', 'rb').read())
        open(f'{work}/.{f}', 'w').close()


def gather(work, prefix=''):
    """Every recorded take of every line: {id: [(job, take)]}."""
    out, stats = collections.defaultdict(list), []
    for f in sorted(glob.glob(f'{work}/{prefix}*.json')):
        name = os.path.basename(f)[:-5]; J = {j['id']: j for j in json.load(open(f))['lines']}
        for log in sorted(glob.glob(f'{work}/{name}/log.*.jsonl')):
            rows = [json.loads(x) for x in open(log)]; stats.append(rows[0]['stats'])
            for r in rows[1:]:
                for t in r['takes']:
                    p = f"{work}/{name}/{r['id']}.{t['i']}.flac"
                    out[r['id']].append((J[r['id']], dict(t, f=p if os.path.exists(p) else None)))
    return out, stats


def manner(path, got):
    """Adds `fit`, how well each take carries its mood, measured against the speaker's own average."""
    import numpy as np
    z = np.load(path); col = {n: i for i, n in enumerate(z['names'])}; T = z['traits']; at = {f: i for i, f in enumerate(z['files'])}
    rows = [(j, t) for L in got.values() for j, t in L if t['f'] in at and j.get('mood') in FEEL]
    if not rows: return
    X = T[[at[t['f']] for _, t in rows]]; X = (X - X.mean(0)) / (X.std(0) + 1e-6)
    by = collections.defaultdict(list)
    for i, (j, _) in enumerate(rows): by[j['voice']].append(i)
    for idx in by.values(): X[idx] -= X[idx].mean(0) * len(idx) / (len(idx) + 8)
    for (j, t), x in zip(rows, X):
        P = FEEL[j['mood']]
        t['fit'] = float(sum(abs(w) * max(-2.0, min(1.5, np.sign(w) * x[col[a]])) for a, w in P.items()) / sum(map(abs, P.values())))
        t['real'] = float(max(-2, min(2, (x[col['Genuine']] + x[col['Authenticity']]) / 2)))


def settle(got, refs):
    """Each voice's resting delivery, learned from all of its takes."""
    by = collections.defaultdict(list)
    for L in got.values():
        for j, t in L:
            if t.get('speech', 0) > 1.5 and not j.get('hot') and not j.get('soft'): by[j['voice']].append((j.get('aim') or {}, t))
    out = {v: dict(r) for v, r in refs.items()}
    for v, L in by.items():
        w = len(L) / (len(L) + 6)
        for k in ('aro', 'val'): out[v][k] = (1 - w) * refs[v][k] + w * st.median(t[k] - a.get(k, 0) for a, t in L)
        f = [t['f0'] for _, t in L if t['f0']]
        if f and refs[v].get('f0'): out[v]['f0'] = (1 - w) * refs[v]['f0'] + w * st.median(f)
    return out


NUMBER = re.compile(r'(\d.*|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\w+teen|\w+ty|hundred|thousand|million|billion|and|oh|point|first|second|third|\w+th)$')


def skipped(wants, heard):
    """Letters of whole words left out or swallowed. Spelling differences do not count."""
    words = lambda s: re.findall(r"[a-z0-9']+", s.lower().replace('-', ' '))
    b, least = words(heard), 99
    for w in wants:
        a, n = words(w), 0
        for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
            A, B = ''.join(a[i1:i2]), ''.join(b[j1:j2])
            if op == 'delete' and len(A) >= 3: n += len(A)
            elif op == 'replace' and i2 - i1 > j2 - j1 and len(A) - len(B) >= 3 and not (re.search(r'\d', B) and any(NUMBER.match(x) for x in a[i1:i2])): n += len(A) - len(B)
        least = min(least, n)
    return least


def polish(t, j, r):
    """Adjustments that need the whole recording to judge: keep the narrator in their own
    register, hold back unasked-for laughter and penalise dropped words."""
    s = -min(4.0, 0.6 * skipped(j['want'], t['heard']))
    if j.get('soft'): return s
    up = drift(t, r)
    if j['voice'] == 'narrator':
        s -= 0.6 * max(0, up - 4) + 12 * max(0, t['aro'] - 0.74)
        if not j.get('extra'): s -= 1.2 * max(0, t.get('lead', 0) - 0.5)
    elif not j.get('hot'): s -= 0.25 * max(0, up - 7)
    return s


def choose(got, refs):
    best = {}; refs = settle(got, refs)
    for i, L in got.items():
        for j, t in L:
            if not t['f'] or 'aro' not in t: continue
            s, ok, why = judge(t, j, refs[j['voice']])
            s += polish(t, j, refs[j['voice']])
            if 'fit' in t: s += (0.9 if t['speech'] > 1.6 else 0.5) * t['fit'] + 0.2 * t['real']
            t.update(score=s, ok=ok, why=why)
            if i not in best or (ok, s) > (best[i][1]['ok'], best[i][1]['score']): best[i] = (j, t)
    return best


if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('cmd'); p.add_argument('a'); p.add_argument('b')
    p.add_argument('--prefix', default=''); p.add_argument('--manner'); p.add_argument('--redo'); p.add_argument('--show', type=int, default=40)
    a = p.parse_args()
    if a.cmd == 'pull': pull(a.a, a.b, a.prefix); sys.exit()
    got, stats = gather(a.a, a.prefix); refs = json.load(open(a.b))
    if a.manner: manner(a.manner, got)
    best = choose(got, refs); refs = settle(got, refs)
    if not best: sys.exit()
    B = [t for _, t in best.values()]; wall = sum(s['gen'] + s['dec'] + s['judge'] for s in stats); audio = sum(s['audio'] for s in stats)
    print(f"{len(best)}/{len(got)} lines, {sum(map(len, got.values())) / len(got):.2f} takes each, {sum(t['ok'] for t in B) / len(B):.1%} pass, "
          f"{wall / max(1, audio):.1f}x realtime, {sum(t['speech'] for t in B) / 60:.0f} min")
    print(' '.join(f"{k}={st.mean(t[k] for t in B if k in t):.2f}" for k in ('acc', 'sim', 'mos', 'feel', 'fit', 'rng') if any(k in t for t in B)))
    by = collections.defaultdict(list)
    for j, t in best.values(): by[j['mood']].append((t, refs[j['voice']])); by['@' + j['voice']].append((t, refs[j['voice']]))
    for k, v in sorted(by.items(), key=lambda x: -len(x[1])):
        if len(v) >= 5: print(f"  {k:13s} {len(v):4d} " + ' '.join(f"{m}={st.mean(t.get(m, 0) for t, _ in v):+.2f}" for m in ('sim', 'mos', 'feel', 'fit')) +
                              f" aro={st.mean(t['aro'] - r['aro'] for t, r in v):+.2f} val={st.mean(t['val'] - r['val'] for t, r in v):+.2f}")
    bad = sorted((t['score'], i) for i, (j, t) in best.items() if not t['ok']) + [(-999, i) for i in got if i not in best]
    print(len(bad), 'weak:', dict(collections.Counter(best[i][1]['why'] if i in best else 'none' for _, i in bad)))
    for _, i in bad[:a.show]:
        if i not in best: print('  ', i, 'nothing recorded'); continue
        j, t = best[i]
        print(f"  {i} {j['key']} {j['voice']} {t['why']} acc={t['acc']} sim={t['sim']} mos={t['mos']} aro={t['aro']} {t['speech']}/{j['exp']}\n    {t['text']}\n    {t['heard']}")
    if a.redo: open(a.redo, 'w').write('\n'.join(i for _, i in bad))
    d = f'{a.a}/best'; os.makedirs(d, exist_ok=True)
    for f in glob.glob(f'{d}/*.flac'): os.remove(f)
    for i, (j, t) in best.items(): os.symlink(os.path.abspath(t['f']), f'{d}/{i}.flac')
    json.dump({i: {k: v for k, v in t.items() if k != 'vp'} | {'key': j['key'], 'voice': j['voice'], 'mood': j['mood']} for i, (j, t) in best.items()}, open(f'{a.a}/chosen.out', 'w'))
