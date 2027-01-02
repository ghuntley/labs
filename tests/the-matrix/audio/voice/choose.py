"""Choose the best take of every line across all rendered phases and master it.

  python choose.py --lines DIR --queue Q [--out DIR] [--only ch,..]
Writes OUT/<key>.flac and <key>.json for pack.py.
"""
import argparse, collections, difflib, glob, json, os, pickle, subprocess, tempfile
import numpy as np, soundfile as sf
import judge as J, score as S, text as T, post as P, worker as W
from cast import CAST

HERE = os.path.dirname(os.path.abspath(__file__))
# Hand overrides after review: 'chapter/id' -> (phase, take index), or 'keep' to hold on to the shipped take
PICKS = json.load(open(os.path.join(HERE, 'picks.json'))) if os.path.exists(os.path.join(HERE, 'picks.json')) else {}
# Takes shipped before a follow-up round (polish.py): 'chapter/id' -> 'phase/index'. A later take must clearly beat it.
HELD_FILE = os.path.join(HERE, 'held.json')
HELD = json.load(open(HELD_FILE)) if os.path.exists(HELD_FILE) else {}
MARGIN = 1.0


def gather(q):
    """-> {key: [(phase, take index, take, emb, job, path)]} with measurements cached locally."""
    cache_f = os.path.join(J.WORK, 'takes-cache.pkl')
    cache = pickle.load(open(cache_f, 'rb')) if os.path.exists(cache_f) else {}
    out = collections.defaultdict(list)
    for jf in sorted(glob.glob(f'{q}/jobs/*.json')):
        ph = os.path.basename(jf)[:-5]
        if 'cast' in ph: continue
        d = f'{q}/out/{ph}'
        have = set(os.listdir(d)) if os.path.isdir(d) else set()
        for job in json.load(open(jf)):
            f = f"{d}/{job['id']}.zip"
            if job['id'] + '.zip' not in have: continue
            if f not in cache:
                m, _, e = W.read(f, audio=False); cache[f] = (m, e)
            m, e = cache[f]
            for i, t in enumerate(m['takes']): out[job['id']].append((ph, i, t, e[i], job, f))
    pickle.dump(cache, open(cache_f + f'.{os.getpid()}', 'wb')); os.replace(cache_f + f'.{os.getpid()}', cache_f)
    return out


def baselines(takes, refs):
    """Each speaker's resting delivery as rendered: the mean over their calmer takes, pulled toward the reference."""
    acc = collections.defaultdict(list)
    for ts in takes.values():
        for _, _, t, _, job, _ in ts:
            if 'attr' in t: acc[job['voice']].append((t['attr'], 1.0 if job['emo'] in ('neutral', 'calm', 'determined', 'warm', 'cold', 'confused') else 0.4))
    for v, r in refs.items():
        L = acc.get(v, [])
        n = sum(w for _, w in L); k = 6.0
        r['base'] = {h: (r['attr'][h] * k + sum(a[h] * w for a, w in L)) / (k + n) for h in r['attr']}
    return refs


PEOPLE = {'neo', 'trinity', 'morpheus', 'tank', 'mouse', 'switch', 'smith', 'anderson', 'zion', 'oracle', 'matrix'}


def flips(want, heard):
    """True when a slip changes the meaning: a lost or added negation, or a wrong name."""
    r, h = T.canon(want), T.canon(heard)
    if r == h or ''.join(r) == ''.join(h): return False
    neg = lambda w: w in ('no', 'not', 'never', 'nothing', 'nobody', 'none', 'cannot') or w.endswith("n't")
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, r, h, autojunk=False).get_opcodes():
        if op == 'equal': continue
        a, b = r[i1:i2], h[j1:j2]
        if ''.join(a) == ''.join(b): continue
        if sum(map(neg, a)) != sum(map(neg, b)): return True
        if any(w in PEOPLE for w in a) and not any(x in ''.join(b) for x in a if x in PEOPLE): return True
        for x in a:
            for y in b:
                for p in ('un', 'in', 'im', 'dis', 'ir', 'non'):
                    if x == p + y or y == p + x: return True
    return False


def audible(t): return 'attr' in t and t['cer'] <= 0.8


def held(ts):
    l = ts[0][4]['line']; src = HELD.get(f"{l['ch']}/{l['id']}")
    return next((x for x in ts if f'{x[0]}/{x[1]}' == src), None) if src else None


def rehear(takes, refs, quick=False):
    """Second opinions on the transcripts of the leading takes of every line and of any take that was misheard.
    `quick` uses only hearings already made."""
    import hear
    rows = []
    for ts in takes.values():
        for _, _, t, e, job, _ in ts: S.rate(job, t, e, refs[job['voice']])
        R = sorted(ts, key=lambda x: -x[2]['score'])
        h = held(ts)
        for n, x in enumerate(R):
            t, job = x[2], x[4]
            if not audible(t): continue
            if quick:
                if hear.known(x): rows.append(x)
            elif h is not None:   # only the shipped take and those that could replace it
                if x is h or hear.known(x) or (x[0] > h[0] and x[0].startswith('d') and t['score'] > h[2]['score'] - 1.5): rows.append(x)
            elif t['cer'] > 0 or n < (3 if job['nw'] <= hear.SHORT else 2) or 'fix' in x[0] or hear.known(x): rows.append(x)
    hear.hear(rows)
    hear.endings([x for ts in takes.values() for x in ts if 'attr' in x[2] and (x[2].get('tail', 1) < 0.05 or 'audio tokens' in x[4]['takes'][x[2]['i']]['text'])])


def strict(job, t, ref):
    """Faults the workers let through but that should still lose to a clean retake."""
    if 'attr' not in t: return
    why = [t['why']] if t['why'] else []
    raw = job['emo'] in S.RAW or job.get('raw')
    # A wrong word in a short line changes its meaning. `doubt` is the share of hearings that disagreed with the script.
    doubt = t.get('doubt', 1.0 if t['cer'] > 0 else 0.0)
    if 'words' not in t['why'] and t['cer'] > 0:
        r, h = T.canon(job['want']), T.canon(t.get('asr', ''))
        clipped = bool(r and h) and r[-1] != h[-1] and r[-1].startswith(h[-1]) and len(h[-1]) < len(r[-1]) - 1
        if clipped or flips(job['want'], t.get('asr', '')) or (job['nw'] <= 6 and doubt > 0.5 and t['cer'] > (0.17 if raw and job['nw'] > 1 else 0.04)) or (doubt == 1 and t['cer'] > 0.025):
            why.append('words'); t['score'] -= 2
    t['score'] -= 2.5 * doubt + (6 * max(0, t['cer'] - 0.03) if job['nw'] <= 6 else 0)
    if t.get('end', -99) > -14 and 'cutoff' not in t['why']: why.append('cutoff'); t['score'] -= 4
    # Shrieks in very short takes.
    st = t.get('st', 0)
    if t['dur'] < 1.2 and t.get('f0') and ref['f0']:
        if t['f0'] > (360 if ref['f0'] < 165 else 520) and st > 9: t['score'] -= 2; why.append('pitch')
        elif st - job['st'] > 10 and job['emo'] not in S.HOT: t['score'] -= 1.5
    if t.get('mos', 4) < (1.8 if t['dur'] < 1.2 else 2.2) and 'quality' not in t['why']: why.append('quality')
    if why: t['ok'] = False; t['why'] = ','.join(why)


def calibrate(takes, refs):
    """Re-rate every take against the whole corpus.

    `feel` blends the attribute fit with VoiceCLAP text match, each as a z-score against other lines' directions,
    then centred per emotion so that feelings the judges read poorly are not all marked weak.
    `cent` is similarity to the speaker's average rendered voice, which is steadier than one reference clip."""
    rows = [x for ts in takes.values() for x in ts]
    for _, _, t, e, job, _ in rows:
        if job.get('whis') and 'mos' in t and 'mos0' not in t:
            # The naturalness judge marks every true whisper down, so a clear whisper is scored as passable.
            t['mos0'] = t['mos']
            if t['voiced'] < 0.45 and t['cer'] < 0.1: t['mos'] = max(t['mos'], 3.0 + 0.3 * t['mos'])
        S.rate(job, t, e, refs[job['voice']]); strict(job, t, refs[job['voice']])
    rows = [x for x in rows if 'attr' in x[2]]
    if len(rows) < 40:
        for _, _, t, _, _, _ in rows: t['feel'] = t['fit']; t['cent'] = t['sim']
        return takes
    by = collections.defaultdict(list)
    for x in rows: by[x[4]['voice']].append(x)
    mu, cen = {}, {}
    gmu = np.mean([x[3][192:] for x in rows], 0)
    for v, xs in by.items():
        k = 8.0
        mu[v] = (np.sum([x[3][192:] for x in xs], 0) + k * gmu) / (len(xs) + k)
        good = [x[3][:192] for x in xs if x[2]['ok'] and x[2]['dur'] > 1.5]
        c = np.asarray(refs[v]['spk'], np.float32) * 3 + (np.sum(good, 0) if good else 0)
        cen[v] = c / (np.linalg.norm(c) + 1e-9)
    rng = np.random.default_rng(0)
    bank = [rows[i][4] for i in rng.choice(len(rows), min(120, len(rows)), replace=False)]
    V = np.array([j['tvec'] for j in bank if 'tvec' in j], np.float32)
    P = [j['prof'] for j in bank if j['prof']]
    for _, _, t, e, job, _ in rows:
        v = job['voice']; t['cent'] = round(float(e[:192] @ cen[v]), 3)
        z = []
        if 'tvec' in job and len(V):
            c = e[192:] - mu[v]; o = V @ c
            t['mz'] = float((c @ np.asarray(job['tvec'], np.float32) - o.mean()) / (o.std() + 1e-6)); z.append(t['mz'])
        if job['prof']:
            o = np.array([S.feeling(p, t['attr'], refs[v]['base']) for p in P[:60]])
            t['fz'] = float((t['fit'] - o.mean()) / (o.std() + 1e-6)); z.append(t['fz'])
        t['z'] = float(np.mean(z)) if z else 0.0
    grp = collections.defaultdict(list)
    for _, _, t, _, job, _ in rows: grp[job['emo']].append(t['z'])
    g = float(np.mean([x[2]['z'] for x in rows])); sd = float(np.std([x[2]['z'] for x in rows])) + 1e-6
    for _, _, t, _, job, _ in rows:
        L = grp[job['emo']]; m = (sum(L) + 10 * g) / (len(L) + 10)
        t['feel'] = round(float(np.clip((t['z'] - 0.7 * m - 0.3 * g) / sd, -3, 3)), 3)
        raw = job['emo'] in S.RAW or job.get('raw')
        s = t['score'] - 1.3 * t['fit'] - (0.25 * float(np.clip(t['match'], -2.5, 2.5)) if 'match' in t else 0)
        s += (0.5 if t['dur'] < 1.2 else 0.8) * t['feel']
        s += (1.5 if raw else 2.5) * (min(t['cent'], 0.85) - 0.6)
        t['score'] = round(s, 3); t['cal'] = True
    return takes


def rank(ts, refs):
    """Best take first."""
    for _, _, t, e, job, _ in ts:
        if not t.get('cal'): S.rate(job, t, e, refs[job['voice']])
    return sorted(ts, key=lambda x: (not x[2]['ok'], -x[2]['score']))


def literal(want, heard):
    """Whether a contraction the comparison forgives was actually heard."""
    return "'ve" not in want.lower() or "'ve" in heard.lower().replace('’', "'")


def gain(new, old, job):
    """How much better `new` is than the shipped take `old`. Below zero when it loses something that matters."""
    if not new.get('ok') or 'attr' not in new: return -1.0
    if not old.get('ok') or 'attr' not in old: return 99.0
    if new['cer'] > 0 or new.get('doubt', 0) > old.get('doubt', 0): return -1.0
    if abs(new.get('q', 0)) > max(0.5, abs(old.get('q', 0)) + 0.1): return -1.0
    feel = new.get('feel', 0) - old.get('feel', 0) if job['prof'] else 0.0
    mos, spk = new['mos'] - old['mos'], new.get('cent', 0) - old.get('cent', 0)
    if mos < -0.5 or spk < -0.1: return -1.0
    # Delivery matters most. A large rise in naturalness counts for more than the score alone gives it.
    g = new['score'] - old['score'] + 0.4 * feel + 0.6 * max(0, min(new['mos'], 4.2) - old['mos'])
    l = job['line']
    if f"{l['ch']}/{l['id']}" == 'red-pill/arrest.5':   # retaken to make the contraction audible
        heard = lambda t: sum(literal(job['want'], h) for h in t.get('heard', [t['asr']])) / len(t.get('heard', [0]))
        return MARGIN + 1 + g + 2 * heard(new) if heard(new) > heard(old) and g > -1.5 else -1.0
    if old['cer'] > 0: return MARGIN + g if g > 0 else -1.0
    if feel < (-0.8 if mos > 0.8 else -0.5) or new.get('fit', 0) < min(old.get('fit', 0), 1.2) - 0.7: return -1.0   # cleaner but flatter
    if new['score'] < old['score'] + MARGIN / 2: return -1.0
    return g if feel > 0.4 or mos > 0.3 or spk > 0.05 else -1.0


def better(new, old, job):
    """True when `new` is a clear improvement on the shipped take `old`."""
    return gain(new, old, job) >= MARGIN


def pick(ts, refs):
    """The take to ship."""
    R = rank(ts, refs); l = ts[0][4]['line']
    h = held(ts); want = PICKS.get(f"{l['ch']}/{l['id']}")
    if want == 'keep' and h is not None: return h
    if h is not None:
        g, x = max(((gain(x[2], h[2], x[4]), x) for x in ts if x[0].startswith('d') and x is not h), key=lambda c: c[0], default=(-1, h))
        return x if g >= MARGIN else h
    if isinstance(want, list): R.sort(key=lambda x: [x[0], x[1]] != list(want))
    return R[0]


def load(q, quick=False):
    import hear
    takes = gather(q)
    refs = baselines(takes, json.load(open(f'{q}/refs/refs.json')))
    rehear(takes, refs, quick)
    calibrate(takes, refs)
    for _ in range(0 if quick else 3):   # calibration may promote a take nobody checked
        late = [x for ts in takes.values() for x in [pick(ts, refs)] if audible(x[2]) and x[4]['nw'] > 0 and 'doubt' not in x[2]]
        if not late: break
        hear.hear(late); calibrate(takes, refs)
    return takes, refs


def gap_for(job, prompt):
    """Longest silence kept inside a line."""
    if '[pause]' in prompt or '[long pause]' in prompt: return 1.5
    if '...' in prompt or job['emo'] in ('grieving', 'pained'): return 1.3
    return 1.0 if job.get('gap', 1.3) > 1.3 else 0.9


def uncut(L, takes, refs, keep, out):
    """Adds to `keep` every line whose replacement would get cut off when its chapter is played."""
    def length(x):
        t, job = x[2], x[4]
        return round(len(P.trim(P.tighten(W.read(x[5])[1][x[1]], gap_for(job, job['takes'][t['i']]['text'])))) / 44100, 3)
    lens, moved = collections.defaultdict(dict), set()
    for l in L:
        k = T.key(l)
        if k not in takes or l['ch'] == 'barks' or held(takes[k]) is None: continue
        h, x = held(takes[k]), pick(takes[k], refs)
        if x is h:
            rec = os.path.join(out, k + '.json'); r = json.load(open(rec)) if os.path.exists(rec) else {}
            lens[l['ch']][l['id']] = [r['len'] if r.get('src') == f'{h[0]}/{h[1]}' else round(h[2]['dur'] + 0.15, 3)] * 2
        else: lens[l['ch']][l['id']] = [length(h), length(x)]; moved.add(l['ch'])
    if not moved: return
    with tempfile.NamedTemporaryFile('w', suffix='.json') as f:
        json.dump({c: lens[c] for c in moved}, f); f.flush()
        undo = json.loads(subprocess.run(['node', os.path.join(HERE, '../fits.mjs'), f.name], capture_output=True, text=True, check=True).stdout.strip().splitlines()[-1])
    for l in L:
        if f"{l['ch']}/{l['id']}" in undo: keep.add(T.key(l))
    if undo: print('kept the earlier take to avoid a cut-off:', ' '.join(undo))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--lines', required=True); ap.add_argument('--queue', required=True)
    ap.add_argument('--out', default=os.path.join(J.WORK, 'takes')); ap.add_argument('--only', default='')
    ap.add_argument('--force', action='store_true')
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    takes, refs = load(a.queue)
    L = T.load_lines(a.lines)
    if a.only: L = [l for l in L if l['ch'] in a.only.split(',')]
    keep = set()
    if HELD: uncut(L, takes, refs, keep, a.out)
    seen = set(); n = 0
    for l in L:
        k = T.key(l)
        if k in seen or k not in takes: continue
        seen.add(k)
        R = takes[k]
        ph, i, t, _, job, f = held(R) if k in keep else pick(R, refs)
        src = f'{ph}/{i}'
        dst = os.path.join(a.out, k)
        rec = {q: t.get(q) for q in ('ok', 'why', 'score', 'cer', 'wer', 'sim', 'mos', 'fit', 'feel', 'cent', 'match', 'st', 'q', 'asr', 'f0', 'f0sd', 'pause', 'i')}
        rec['takes'] = len(R)
        if not a.force and os.path.exists(dst + '.json'):
            old = json.load(open(dst + '.json'))
            if old.get('src') == src and old.get('mv') == P.MASTER: json.dump({**old, **rec}, open(dst + '.json', 'w')); continue
        x = W.read(f)[1][i]
        a0 = max(0, J.speech_bounds(J.resample(x, 44100, 16000), 16000)[0] - 800) / 16000
        z = P.tighten(x, gap_for(job, job['takes'][t['i']]['text']))
        off = a0 - P.start(z) / 44100
        y = P.master(z, job['gain'], l['who'], CAST[l['who']]['g'])
        words = [[w, max(0, s0 + off)] for w, s0 in t.get('words', [])] if len(z) == len(x) else None
        env, vis = P.envelope(y, l['text'], words)
        rec.update(key=k, src=src, mv=P.MASTER, who=l['who'], text=l['text'], emo=l.get('emo'), int=l.get('int'), ch=l['ch'], id=l['id'], len=round(len(y) / 44100, 3),
                   takes=len(R), env=env, vis=vis, lufs=round(P.lufs(y), 1), prompt=job['takes'][t['i']]['text'], genuine=t['attr']['genuine'] if 'attr' in t else 0)
        sf.write(dst + '.flac', y, 44100, subtype='PCM_16'); json.dump(rec, open(dst + '.json', 'w')); n += 1
    print(f'{n} lines mastered, {len(seen)} available')


if __name__ == '__main__':
    main()
