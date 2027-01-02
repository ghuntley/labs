#!/usr/bin/env python3
"""Plans recording jobs for kit/studio.py and gathers the chosen takes.

  produce.py plan QUEUE LINES [--only ch,ch] [--round N]   queue every line not yet recorded or queued
  produce.py refresh QUEUE LINES                           rewrite queued jobs nobody has recorded yet
  produce.py review QUEUE LINES [--bad] [--only ch,ch]     list the chosen takes
  produce.py retake QUEUE LINES [--round N] [--feel F] [--most N]   queue again what fell short
  produce.py roars QUEUE LINES                             queue wordless roars in Shrek's voice for the sound effects
  produce.py rebase QUEUE LINES                            store each voice's resting delivery in refs.json

LINES is a folder of <chapter>.json files ({chapter, lines: [{id, who, text, mood, power, dir, ...}]}).
Recordings are keyed by a hash of voice, words and direction, so an edited line re-records only itself.
"""
import argparse, collections, difflib, glob, json, os, pickle, re, sys, unicodedata, zlib
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, 'kit'))
import direction as D, judge, studio
from cast import SPARE, VOICES

ORDER = 'storybook mob bounty tagalong squatters gingerbread duloc tournament onions bridge keep tower escape unmasked stars songbird merrymen arrow courtship supper secret sunrise alone apology objection trueform everafter barks'.split()
PICKS = os.path.join(HERE, 'picks.json')   # by hand, "chapter/id": {"take": "phase:i", "tol": .., "heard": [..], "say": prompt, "again": round}
CACHE = os.environ.get('VOICE_CACHE', '/tmp/w/cache')


def picks(): return json.load(open(PICKS)) if os.path.exists(PICKS) else {}


def chapters(src, only=None):
    fs = {os.path.basename(f)[:-5]: f for f in glob.glob(os.path.join(src, '*.json'))}
    for ch in sorted(fs, key=lambda c: ORDER.index(c) if c in ORDER else 99):
        if only and ch not in only.split(','): continue
        yield ch, json.load(open(fs[ch]))['lines']


def sung(l): return bool(l.get('sung')) or l.get('mood') == 'singing'


def jobs_for(l, ch, refs, rnd=0, P=None):
    out = []
    for i, j in enumerate(D.jobs(l, ch, rnd)):
        if j['voice'] not in refs:
            v = SPARE.get(j['voice'], 'villager')
            if i: continue
            j = D.job(l, ch, v, rnd)
        h = (P or {}).get(j['line'], {}) if i == 0 else {}
        if h.get('heard'): j['want'] = j['want'] + h['heard']
        for k in ('tol', 'lost', 'simmin', 'mosmin', 'rise', 'top', 'noise'):
            if k in h: j[k] = h[k]
        if h.get('say'):
            s = j['takes'][0]['seed'] + 500
            j['takes'] = [{'text': h['say'], 'seed': s + n} for n in range(3)] + [dict(t, **{'if': 'bad'}) for t in j['takes'][:1]]
            j['min'] = 2; j['id'] = D.key_of(l, j['voice'], h['say'])
        out.append(j)
    return out


def vectors(jobs):
    import ears
    os.makedirs(CACHE, exist_ok=True); p = CACHE + '/tv.pkl'
    C = pickle.load(open(p, 'rb')) if os.path.exists(p) else {}
    need = sorted({j['desc'] for j in jobs if j['desc'] not in C})
    if need:
        for d, v in zip(need, ears.describe([d for d in need])): C[d] = judge.pack(v)
        pickle.dump(C, open(p, 'wb'))
    for j in jobs: j['tv'] = C[j.pop('desc')]
    return jobs


def queued(q):
    Q = {}
    for f in sorted(glob.glob(q + '/jobs/*.json')):
        for j in json.load(open(f)): Q.setdefault(j['id'], []).append((os.path.basename(f)[:-5], j))
    return Q


def plan(q, src, only=None, rnd=0):
    refs = json.load(open(q + '/refs/refs.json')); Q = queued(q); P = picks(); os.makedirs(q + '/jobs', exist_ok=True)
    total = 0
    for ch, L in chapters(src, only):
        new = []
        for l in L:
            if sung(l): continue
            for j in jobs_for(l, ch, refs, rnd, P):
                if j['id'] in Q: continue
                Q[j['id']] = 1; j['grp'] = f"{j['voice']}{zlib.crc32(ch.encode()) % 4}"; new.append(j)   # one worker per voice and chapter saves prefill
        if not new: continue
        new.sort(key=lambda j: j['voice'])
        ph = 'b02z-barks' if ch == 'barks' else f"b{ORDER.index(ch) if ch in ORDER else 90:02d}-{ch}"
        n = 0
        while os.path.exists(f'{q}/jobs/{ph}.json'): n += 1; ph = ph.split('__')[0] + f'__{n}'
        studio.put(f'{q}/jobs/{ph}.json', json.dumps(vectors(new)).encode())
        c = sum(studio.cost(j) for j in new); total += c
        print(f'{ph}: {len(new)} jobs, {c / 60:.1f} min')
    print(f'{total / 60:.1f} min queued')


def refresh(q, src):
    refs = json.load(open(q + '/refs/refs.json')); P = picks(); new = {}
    for ch, L in chapters(src):
        for l in L:
            if not sung(l):
                for j in jobs_for(l, ch, refs, 0, P): new.setdefault(j['id'], j)
    for f in sorted(glob.glob(q + '/jobs/b*.json')):
        have = studio.ls(f"{q}/out/{os.path.basename(f)[:-5]}"); J = json.load(open(f))
        J = [j if j['id'] + '.zip' in have or j['id'] not in new else {**{k: v for k, v in new[j['id']].items() if k != 'desc'}, 'tv': j.get('tv'), 'grp': j.get('grp')} for j in J]
        studio.put(f, json.dumps(J).encode())
        print(os.path.basename(f), f"{sum(studio.cost(j) for j in J if j['id'] + '.zip' not in have) / 60:.1f} min left")


def meta(f):
    """Measurements of one recording, cached locally."""
    os.makedirs(CACHE, exist_ok=True)
    st = os.stat(f); c = f"{CACHE}/{zlib.crc32(f.encode()):08x}-{st.st_size}-{int(st.st_mtime)}.pkl"
    if os.path.exists(c): return pickle.load(open(c, 'rb'))
    m, _, e = studio.read(f, audio=False); pickle.dump((m, e), open(c, 'wb')); return m, e


def outputs(q):
    O = collections.defaultdict(list)
    for ph in sorted(studio.ls(q + '/out')):
        for f in studio.ls(f'{q}/out/{ph}'):
            if f.endswith('.zip'): O[f[:-4]].append((ph, f'{q}/out/{ph}/{f}'))
    return O


def gather(q, src, only=None):
    """-> [(chapter, line, [(job, [(phase, index, take, emb)])])], refs"""
    import ears
    refs = json.load(open(q + '/refs/refs.json')); Q = queued(q); O = outputs(q); P = picks()
    tune = dict(json.load(open(q + '/tune.json'))) if os.path.exists(q + '/tune.json') else {}; tune.pop('engine', None)
    G, acc, seen = [], {}, set()
    for ch, L in chapters(src):
        for l in L:
            if sung(l): continue
            parts = []
            for j in jobs_for(l, ch, refs, 0, P):
                if j['id'] in Q: j['tv'] = Q[j['id']][0][1].get('tv')
                parts.append(j)
                if j['id'] in seen: continue
                seen.add(j['id'])
                for ph, f in O.get(j['id'], []):
                    m, e = meta(f)
                    for k, t in enumerate(m['takes']):
                        judge.observe(acc, j, t, e[k])
            G.append((ch, l, parts))
    judge.settle(refs, acc); out = []
    for ch, l, parts in G:
        if only and ch not in only.split(','): continue
        row = []
        for j in parts:
            takes = []
            for ph, f in O.get(j['id'], []):
                m, e = meta(f)
                for k, t in enumerate(m['takes']):
                    t = dict(t)
                    if 'attr' in t: t['cer'], t['lost'] = ears.errors(j['want'], t['heard'])
                    takes.append((ph, k, polish(j, judge.rate(j, t, e[k], refs[j['voice']], tune)), e[k]))
            row.append((j, takes))
        out.append((ch, l, row))
    return out, refs


def _words(t):
    t = unicodedata.normalize('NFKD', t.lower().replace('’', "'")).encode('ascii', 'ignore').decode()
    t = re.sub(r'\d+', ' ', t)
    return [re.sub(r'(.)\1{2,}', r'\1', w.strip("'")) for w in re.findall(r"[a-z']+", t)]


def slips(want, heard):
    """Whole words dropped or added, which a character error rate lets through."""
    import ears
    b = _words(heard); best = None
    for w in want:
        a = _words(re.sub(r'\b(?:[a-z]h?uh|ih), ', '', w.lower())); n = 0
        for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
            if op in ('delete', 'insert'): n += sum(1 for x in a[i1:i2] + b[j1:j2] if ears.plain(x) and x not in ('ay', 'aye', 'oi', 'oy'))
        best = n if best is None else min(best, n)
    return best or 0


def polish(j, r):
    """Adjustments made when choosing, after recording."""
    if 'attr' not in r: return r
    if not j.get('noise') and not re.search(r'\d', r.get('heard', '')):
        r['slips'] = slips(j['want'], r.get('heard', '')); r['score'] -= 3 * r['slips']
    # A hand-directed take turns partway through, which one score over the whole clip undervalues.
    hand = D.HAND.get(j['line'])
    if hand and r['ok'] and r.get('mos', 0) >= 2.5 and r.get('said', '').endswith(hand[-40:]): r['score'] += 1.5
    return r


def choose(j, takes, P=None):
    want = (P or {}).get(j['line'], {}).get('take')
    for t in takes:
        if want == f'{t[0]}:{t[1]}': return t
    return max(takes, key=lambda t: (t[2]['ok'], t[2]['score'])) if takes else None


def show(j, t, n):
    r = t[2]
    return (f"{'  ' if r['ok'] else '!!'} {j['line']:24} {j['voice']:9} {j['mood']}{j['k']} [{t[1]}/{n}] cer{r.get('cer', 1):.2f} sim{r.get('sim', 0):.2f} mos{r.get('mos', 0):.1f} "
            f"feel{r.get('feel', 0):+.2f} A{r.get('A', 0):.2f} {r['dur']:.1f}/{j['exp']:.1f}s st{r.get('dst', 0):+.0f} {r['why']} | {r.get('said', '')}" + (f" => {r.get('heard', '')}" if r.get('cer', 1) > 0.05 else ''))


def review(q, src, bad=False, only=None):
    G, _ = gather(q, src, only); P = picks(); rows = []; missing = 0
    for ch, l, parts in G:
        j, takes = parts[0]; t = choose(j, takes, P)
        if not t: missing += 1; continue
        rows.append((j, t[2], len(takes)))
        if not bad or not t[2]['ok']: print(show(j, t, len(takes)))
    if rows:
        m = lambda k: np.mean([r.get(k, 0) for _, r, _ in rows])
        print(f"{len(rows)} lines, {missing} missing, {sum(not r['ok'] for _, r, _ in rows)} below target, {sum(n for *_, n in rows) / len(rows):.2f} takes each, "
              f"cer {m('cer'):.3f}, mos {m('mos'):.2f}, sim {m('sim'):.2f}, feel {m('feel'):+.2f}, {sum(r['dur'] for _, r, _ in rows) / 60:.1f} min")
    return G


def retake(q, src, rnd=1, feel=-0.3, most=150, only=None):
    G, refs = gather(q, src, only); P = picks(); need = []; seen = {j['id'] for f in glob.glob(f'{q}/jobs/c{rnd}-again*.json') for j in json.load(open(f))}
    for ch, l, parts in G:
        j, takes = parts[0]; t = choose(j, takes, P); h = P.get(j['line'], {})
        if not t or 'take' in h or j['id'] in seen: continue
        seen.add(j['id'])
        if not t[2]['ok'] or t[2].get('slips') or h.get('again') == rnd: need.append((-9, ch, l, j, t))
        elif j['words'] > 2 and not j['whis'] and j['floor'] > -9 and t[2]['feel'] < feel + (0.3 if j.get('key') else 0): need.append((t[2]['feel'], ch, l, j, t))
    need.sort(key=lambda x: x[0]); out = []
    for _, ch, l, j, t in need[:most]:
        n = jobs_for(l, ch, refs, rnd, P)[0]; n['tv'] = j.get('tv'); n.pop('desc', None); r = t[2]
        by = {x.get('if'): x for x in n['takes']}; first = [x for x in n['takes'] if not x.get('if')]
        if r['ok']: pick = [by.get('more'), *first]
        elif judge.overdone(r) or any(w in r['why'] for w in ('voice', 'quality', 'pitch')): pick = [by.get('soft'), by.get('bad'), by.get('last')]
        elif 'length' in r['why'] and r.get('q', 0) > 0: pick = [by.get('brisk'), by.get('bad'), *first]
        else: pick = [by.get('bad'), *first, by.get('last')]
        pick = [{k: v for k, v in x.items() if k != 'if'} for x in pick if x] or first
        n.update(takes=pick[:3], min=min(2, len(pick)), floor=-9, grp=n['voice']); out.append(n)
    ph = f'c{rnd}-again'; n = 0
    while os.path.exists(f'{q}/jobs/{ph}.json'): n += 1; ph = f'c{rnd}-again__{n}'
    if out: studio.put(f'{q}/jobs/{ph}.json', json.dumps(sorted(out, key=lambda j: j['voice'])).encode())
    print(f"{len(out)} of {len(need)} lines, {sum(studio.cost(j) for j in out) / 60:.1f} min queued")


ROARS = {'roar': ['[a huge, deep, ferocious roar] Raaaaaargh!', '[bellowing at the top of your lungs] Grrraaaaaah!', 'Direction: a long, terrifying ogre roar from deep in the chest. Line: Rrraaaaawwwr!',
                  '[roaring furiously] Aaaaaargh!', '[monstrous roar] Rrrraaaaarrr!', 'Direction: roar like a great beast scaring off a mob, long and loud. Line: Raaaaaagh!'],
         'roar_small': ['[a short angry roar] Raargh!', '[barking a fierce growl] Grah!', '[short ferocious roar] Raaah!', '[gruff bellow] Hraagh!'],
         'growl': ['[low rumbling growl] Grrrrrr.', '[menacing growl deep in the throat] Grrrrrrrr.', '[irritated growl] Hrrrrrrm.', '[growling] Grrrr.']}


def roars(q):
    out = []
    for name, takes in ROARS.items():
        j = D.job({'id': name, 'who': 'shrek', 'text': 'Argh!', 'mood': 'furious', 'power': 1, 'dir': 'Roaring.'}, 'sfx'); j.pop('desc')
        j.update(id='sfx-' + name, takes=[{'text': t, 'seed': 900 + i} for i, t in enumerate(takes)], min=len(takes), noise=1, exp=2.0 if name == 'roar' else 1.2, cap=6, floor=-9, grp='shrek')
        out.append(j)
    studio.put(f'{q}/jobs/b02y-roars.json', json.dumps(out).encode())


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('cmd'); ap.add_argument('q'); ap.add_argument('src')
    ap.add_argument('--only'); ap.add_argument('--round', type=int, default=0); ap.add_argument('--bad', action='store_true'); ap.add_argument('--feel', type=float, default=-0.3); ap.add_argument('--most', type=int, default=150)
    a = ap.parse_args()
    if a.cmd == 'plan': plan(a.q, a.src, a.only, a.round)
    elif a.cmd == 'roars': roars(a.q)
    elif a.cmd == 'refresh': refresh(a.q, a.src)
    elif a.cmd == 'review': review(a.q, a.src, a.bad, a.only)
    elif a.cmd == 'retake': retake(a.q, a.src, a.round or 1, a.feel, a.most, a.only)
    elif a.cmd == 'rebase': studio.put(a.q + '/refs/refs.json', json.dumps(gather(a.q, a.src, 'none')[1]).encode())
