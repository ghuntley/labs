#!/usr/bin/env python3
"""Plans recording jobs for studio.py and turns the chosen takes into finished audio.

  record.py plan QUEUE script.json PHASE [--only REGEX] [--round N]   queue lines
  record.py review QUEUE script.json [--bad]                          list the chosen takes
  record.py retake QUEUE script.json PHASE [--round N] [--feel F]     queue again what fell short
  record.py finish QUEUE script.json PARTS_DIR                        write finished audio for pack.py
"""
import argparse, collections, glob, json, math, os, re, sys, zlib
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import direct, judge, studio

HERE = os.path.dirname(os.path.abspath(__file__))
CAST = json.load(open(os.path.join(HERE, 'cast.json')))
PICKS = os.path.join(HERE, 'picks.json')   # by hand: {id: {"take": "phase:i", "tol": 0.3, "heard": [accepted spelling], "again": round, "say": prompt}}


def voice(w): return CAST[w].get('from', w)
def parts(script): return [(l, i, f"{l['id']}_{i}") for l in json.load(open(script)) for i in range(len(l['parts']))]
_P = json.load(open(PICKS)) if os.path.exists(PICKS) else {}
def picks(): return _P


def vectors(jobs):
    import ears
    T = ears.describe([j['desc'] for j in jobs])
    mean = ears.describe([direct.describe(dict(emo=e, k=k, mods=[], note='')) for e in direct.E for k in (2, 3)]).mean(0)
    for j, t in zip(jobs, T): j['tvec'] = [round(float(v), 3) for v in t - mean]
    return jobs


def make(l, i, rnd=0):
    p = l['parts'][i]; j = direct.job(l, i, voice(p['who']), rnd)
    want = picks().get(j['id'], {}).get('heard')
    if want: j['want'] = j['want'] + want
    for k in ('tol', 'lost', 'simmin', 'mosmin'):
        if k in picks().get(j['id'], {}): j[k] = picks()[j['id']][k]
    if CAST[voice(p['who'])].get('odd'): j.setdefault('mosmin', 2.0); j.setdefault('simmin', 0.25)
    return j


def plan(q, script, phase, only=None, rnd=0):
    have = {j['id'] for f in glob.glob(q + '/jobs/*.json') if not os.path.basename(f).startswith('b0') for j in json.load(open(f))}
    jobs = [make(l, i, rnd) for l, i, jid in parts(script) if (not only or re.search(only, jid)) and jid not in have]
    if not jobs: print('nothing new'); return
    seen = collections.Counter()
    jobs.sort(key=lambda j: zlib.crc32(j['id'].encode()))   # moods of every chapter mixed, so each voice's temper is learned early
    for j in jobs:   # runs of one voice keep its reference loaded, yet spread the big roles
        j['grp'] = f"{j['voice']}-{seen[j['voice']] // 16}"; seen[j['voice']] += 1
    jobs.sort(key=lambda j: (int(j['grp'].split('-')[1]) % 3, -seen[j['voice']], j['grp']))   # leads first
    os.makedirs(q + '/jobs', exist_ok=True)
    studio.put(f'{q}/jobs/{phase}.json', json.dumps(vectors(jobs)).encode())
    print(f"{len(jobs)} lines, {sum(j['exp'] * j['min'] for j in jobs) / 60:.1f} min of speech queued in {phase}")


def gather(q, script):
    """-> {id: (job, [(phase, index, take, emb)])} re-rated with the current judge."""
    refs = json.load(open(q + '/refs/refs.json')); P = picks()
    tv, files = {}, collections.defaultdict(list)
    for f in sorted(glob.glob(q + '/jobs/*.json')):
        ph = os.path.basename(f)[:-5]
        for j in json.load(open(f)):
            if 'tvec' in j: tv[j['id']] = j['tvec']
    for f in sorted(glob.glob(q + '/out/*/*.zip')):
        ph = os.path.basename(os.path.dirname(f))
        if not ph.startswith('a'): files[os.path.basename(f)[:-4]].append((ph, f))
    out, loaded = {}, {}
    P = parts(script); every = [f for *_, jid in P for _, f in files[jid]]
    with ThreadPoolExecutor(12) as ex: got = dict(zip(every, ex.map(lambda f: studio.read(f, audio=False), every)))
    for l, i, jid in P:
        j = make(l, i); j['tvec'] = tv.get(jid); loaded[jid] = [got[f] for _, f in files[jid]]
        out[jid] = (j, [])
    # Each voice's resting delivery is the average of its own takes once there are enough of them.
    # Voices with few takes lean on how performed lines differ from references in general.
    acc = collections.defaultdict(list)
    for jid, (j, _) in out.items():
        if j.get('wild') or j.get('whis'): continue
        for meta, _, e in loaded[jid]:
            for k, t in enumerate(meta['takes']):
                if not t.get('silent') and t['dur'] > 1.5: acc[j['voice']].append((t['attr'], e[k]))
    n = sum(map(len, acc.values()))
    if n:
        heads = list(next(iter(refs.values()))['attr']); mean = {v: {h: float(np.mean([a[h] for a, _ in xs])) for h in heads} for v, xs in acc.items()}
        cm = {v: np.mean([e[192:] for _, e in xs], 0) for v, xs in acc.items()}
        drift = {h: sum(len(xs) * (mean[v][h] - refs[v]['attr'][h]) for v, xs in acc.items()) / (n + 30) for h in heads}
        cdrift = sum(len(xs) * (cm[v] - np.array(refs[v]['cmean'])) for v, xs in acc.items()) / (n + 30)
        for v, r in refs.items():
            xs = acc.get(v, []); w = len(xs) / (len(xs) + 8)
            r['base'] = {h: (1 - w) * (r['attr'][h] + drift[h]) + w * mean.get(v, r['attr'])[h] for h in heads}
            r['cmean'] = ((1 - w) * (np.array(r['cmean']) + cdrift) + w * cm.get(v, 0)).tolist()
            if len(xs) >= 8: own = np.mean([e[:192] for _, e in xs], 0); r['own'] = own / np.linalg.norm(own)
    for jid, (j, takes) in out.items():
        j['first'] = j['takes'][0]['text']
        for (ph, _), (meta, _, e) in zip(files[jid], loaded[jid]):
            for k, t in enumerate(meta['takes']):
                t = dict(t)
                if not t.get('silent'):
                    import ears
                    t['cer'], t['lost'] = ears.errors(j['want'], t['heard'])
                takes.append((ph, k, judge.rate(j, t, e[k], refs[j['voice']]), e[k]))
    return out, refs


def choose(jid, takes):
    want = picks().get(jid, {}).get('take')
    for t in takes:
        if want == f'{t[0]}:{t[1]}': return t
    return max(takes, key=lambda t: (t[2]['ok'], t[2]['score'])) if takes else None


def line(jid, j, t, n):
    r = t[2]
    return (f"{'  ' if r['ok'] else '!!'} {jid:18} {j['who']:9} {j['emo']}{j['k']} [{t[0]}:{t[1]}/{n}] cer{r.get('cer', 1):.2f} sim{r.get('sim', 0):.2f} mos{r.get('mos', 0):.1f} "
            f"feel{r.get('feel', 0):+.2f} {r['dur']:.1f}/{j['exp']:.1f}s st{r.get('dst', 0):+.0f} {r['why']} | {r.get('said', '')}" + (f" => {r.get('heard', '')}" if r.get('cer', 1) > 0.05 else ''))


def review(q, script, bad=False):
    G, _ = gather(q, script); rows = []
    for jid, (j, takes) in G.items():
        t = choose(jid, takes)
        if not t: continue
        rows.append((j, t[2], len(takes)))
        if not bad or not t[2]['ok']: print(line(jid, j, t, len(takes)))
    if rows:
        m = lambda k: np.mean([r.get(k, 0) for _, r, _ in rows])
        print(f"{len(rows)}/{len(G)} lines, {sum(not r['ok'] for _, r, _ in rows)} below target, {sum(n for *_, n in rows) / len(rows):.2f} takes each, "
              f"cer {m('cer'):.3f}, mos {m('mos'):.2f}, sim {m('sim'):.2f}, feel {m('feel'):+.2f}, {sum(r['dur'] for _, r, _ in rows) / 60:.1f} min, "
              f"{sum(r['dur'] for _, r, _ in rows) / max(1, sum(r['wall'] for _, r, _ in rows)):.2f}x realtime")
    return G


def retake(q, script, phase, rnd=1, feel=-0.2, most=120, only=None):
    """Another round for lines with no passing take, and for strong lines whose best take misses its feeling."""
    G, _ = gather(q, script); need = []
    for l, i, jid in parts(script):
        j, takes = G[jid]; t = choose(jid, takes)
        if 'take' in picks().get(jid, {}) or (only and not re.search(only, jid)): continue
        if not t or not t[2]['ok'] or picks().get(jid, {}).get('again') == rnd: need.append((-9, l, i, jid, t))
        elif j['k'] >= 2 and j['words'] > 2 and not j['whis'] and (j['emo'] in direct.CLEAR or j['emo'] in direct.BIG or j['emo'] in direct.ALT) and t[2]['feel'] < feel:
            need.append((t[2]['feel'] - 0.3 * (j['k'] - 2), l, i, jid, t))
    need.sort(key=lambda x: x[0]); jobs = []
    for _, l, i, jid, t in need[:most]:
        j = make(l, i, rnd); j['tvec'] = G[jid][0]['tvec']; p = l['parts'][i]
        good = bool(t and t[2]['ok']); hand = picks().get(jid, {})
        j['takes'] = direct.again(p, j, t and {'src': f'{t[0]}/{jid}', 'i': t[1], 'text': t[2].get('said', ''), 'ok': t[2]['ok'], 'why': t[2]['why']})
        if hand.get('say'): j['takes'] = [{'text': hand['say'], 'seed': j['takes'][0]['seed'] + n} for n in range(3)]
        j.pop('rungs', None); j.update(min=3 if good else 2, floor=-9, grp=j['voice']); jobs.append(j)
    jobs.sort(key=lambda j: j['grp'])
    json.dump(jobs, open(f'{q}/jobs/{phase}.json', 'w'))
    print(f"{len(jobs)} of {len(need)} lines, {sum(j['exp'] * j['min'] for j in jobs) / 60:.1f} min of speech queued in {phase}")


def finish(q, script, dst):
    import finish as F, soundfile as sf
    G, _ = gather(q, script); os.makedirs(dst, exist_ok=True)

    def one(item):
        l, i, jid = item; j, takes = G[jid]; t = choose(jid, takes)
        if not t: print('MISSING', jid); return None
        ph, k, r, _ = t; p = l['parts'][i]
        x = studio.read(f'{q}/out/{ph}/{jid}.zip')[1][k]
        c = CAST[p['who']]; fx = c.get('fx') or CAST[voice(p['who'])].get('fx')
        st = c.get('shift', 0)
        if c.get('top') and r.get('f0'): st = max(st / 2, min(st, 12 * math.log2(c['top'] / r['f0'])))   # keep raised takes from squeaking
        dry = [] if i == 0 and (st or fx or l.get('filter')) else None
        sf.write(f'{dst}/{jid}.wav', F.finish(x, j['db'], fx, most=j['gap'], st=round(st, 1), fx2=l.get('filter') or None, dry=dry), F.OUT)
        if dry: sf.write(f'{dst}/{jid}.dry.wav', dry[0], F.OUT)
        elif os.path.exists(f'{dst}/{jid}.dry.wav'): os.remove(f'{dst}/{jid}.dry.wav')
        return dict(id=jid, who=p['who'], emo=p['emo'], k=p['k'], takes=len(takes), take=f'{ph}:{k}', **{a: b for a, b in r.items() if a not in ('attr', 'at', 'n')})
    with ThreadPoolExecutor(6) as ex: report = [r for r in ex.map(one, parts(script)) if r]
    json.dump(report, open(f'{dst}/report.json', 'w'))
    print(len(report), 'parts finished')


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('cmd'); ap.add_argument('q'); ap.add_argument('script'); ap.add_argument('arg', nargs='?')
    ap.add_argument('--only'); ap.add_argument('--round', type=int, default=0); ap.add_argument('--bad', action='store_true'); ap.add_argument('--feel', type=float, default=-0.2); ap.add_argument('--most', type=int, default=120)
    a = ap.parse_args()
    if a.cmd == 'plan': plan(a.q, a.script, a.arg, a.only, a.round)
    elif a.cmd == 'retake': retake(a.q, a.script, a.arg, a.round or 1, a.feel, a.most, a.only)
    elif a.cmd == 'review': review(a.q, a.script, a.bad)
    elif a.cmd == 'finish': finish(a.q, a.script, a.arg)
