#!/usr/bin/env python3
"""Plans recording jobs for studio.py and turns the chosen takes into finished audio.

  record.py plan QUEUE script.json PHASE [--only REGEX] [--round N]   queue lines
  record.py review QUEUE script.json [--bad]                          list the chosen takes
  record.py retake QUEUE script.json PHASE [--round N] [--feel F]     queue again what fell short
  record.py finish QUEUE script.json PARTS_DIR                        write finished audio for pack.py
"""
import argparse, collections, glob, json, os, re, sys
import numpy as np
import direct, judge, studio

HERE = os.path.dirname(os.path.abspath(__file__))
CAST = json.load(open(os.path.join(HERE, 'cast.json')))
PICKS = os.path.join(HERE, 'picks.json')   # by hand: {id: {"take": "phase:i", "tol": 0.3, "heard": [accepted spelling], "again": round, "say": prompt}}


def voice(w): return CAST[w].get('from', w)
def parts(script):
    seen = {}
    for l in json.load(open(script)):
        for i in range(len(l['parts'])): seen.setdefault(f"{l['id']}_{i}", (l, i, f"{l['id']}_{i}"))
    return list(seen.values())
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
    if voice(p['who']) in ('kid1', 'champ'): j.setdefault('mosmin', 2.0); j.setdefault('simmin', 0.25)
    return j


def plan(q, script, phase, only=None, rnd=0):
    queued = {j['id'] for f in glob.glob(q + '/jobs/*.json') for j in json.load(open(f))}
    jobs = [make(l, i, rnd) for l, i, jid in parts(script) if (not only or re.search(only, jid)) and (rnd or jid not in queued)]
    if not jobs: print('nothing new'); return
    # Batches of a few chapters in story order; inside a batch, runs of one voice keep its reference loaded.
    order = list(dict.fromkeys(l['ch'] for l in json.load(open(script))))
    batch = lambda j: order.index(j['id'].split('.')[0]) // 3 if j['id'].split('.')[0] in order else 99
    seen = collections.Counter()
    for j in jobs:
        k = (batch(j), j['voice']); j['grp'] = f"{k[0]:02}.{j['voice']}.{seen[k] // 12}"; seen[k] += 1
    jobs.sort(key=lambda j: (batch(j), int(j['grp'].split('.')[2]), -seen[batch(j), j['voice']], j['grp']))
    os.makedirs(q + '/jobs', exist_ok=True)
    json.dump(vectors(jobs), open(f'{q}/jobs/{phase}.json', 'w'))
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
    for l, i, jid in parts(script):
        j = make(l, i); j['tvec'] = tv.get(jid); loaded[jid] = [studio.read(f, audio=False) for _, f in files[jid]]
        out[jid] = (j, [])
    # each voice's resting delivery is the average of its own takes once there are enough of them
    acc = collections.defaultdict(list)
    for jid, (j, _) in out.items():
        for meta, _, e in loaded[jid]:
            for k, t in enumerate(meta['takes']):
                if not t.get('silent') and t['dur'] > 1.5: acc[j['voice']].append((t['attr'], e[k]))
    for v, xs in acc.items():
        w = min(1, len(xs) / 12); r = refs[v]
        r['base'] = {h: (1 - w) * r['attr'][h] + w * float(np.mean([a[h] for a, _ in xs])) for h in r['attr']}
        r['cmean'] = ((1 - w) * np.array(r['cmean']) + w * np.mean([e[192:] for _, e in xs], 0)).tolist()
        if len(xs) >= 8: own = np.mean([e[:192] for _, e in xs], 0); r['own'] = own / np.linalg.norm(own)
    for jid, (j, takes) in out.items():
        j['first'] = j['takes'][0]['text']
        for (ph, f), (meta, _, e) in zip(files[jid], loaded[jid]):
            for k, t in enumerate(meta['takes']):
                t = dict(t)
                if not t.get('silent'):
                    import ears
                    if j.get('sung') and 'held' not in t: t['held'] = ears.shape(ears.to16(studio.read(f)[1][k]))['held']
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
        if hand.get('again') == rnd and good:   # doubtful in some way: fresh readings of the same direction
            j['takes'] = [dict(j['takes'][0]), dict(j['takes'][1], text=j['takes'][0]['text']), dict(j['takes'][3])]
            j['takes'][1].pop('more', None); good = False
        else: j['takes'] = direct.again(p, j, t and {'src': f'{t[0]}/{jid}', 'i': t[1], 'text': t[2].get('said', ''), 'ok': t[2]['ok'], 'why': t[2]['why']})
        if hand.get('say'): j['takes'] = [{'text': hand['say'], 'seed': j['takes'][0]['seed'] + n} for n in range(3)]
        j.update(min=2 if good or hand.get('again') == rnd else 1, floor=0.4 if good else -9, grp=j['voice']); jobs.append(j)
    jobs.sort(key=lambda j: j['grp'])
    json.dump(jobs, open(f'{q}/jobs/{phase}.json', 'w'))
    print(f"{len(jobs)} of {len(need)} lines, {sum(j['exp'] * j['min'] for j in jobs) / 60:.1f} min of speech queued in {phase}")


def finish(q, script, dst):
    import finish as F, soundfile as sf
    G, _ = gather(q, script); os.makedirs(dst, exist_ok=True); report = []
    for l, i, jid in parts(script):
        j, takes = G[jid]; t = choose(jid, takes)
        if not t: continue
        ph, k, r, _ = t; p = l['parts'][i]
        fx = CAST[p['who']].get('fx'); mark = f'{dst}/{jid}.{ph}.{k}'
        if not os.path.exists(mark):
            for old in glob.glob(f'{dst}/{jid}.*'): os.remove(old)
            x = studio.read(f'{q}/out/{ph}/{jid}.zip')[1][k]
            sf.write(f'{dst}/{jid}.wav', F.finish(x, j['db'], fx, most=j['gap'], song=p.get('song')), F.OUT); open(mark, 'w').close()
        report.append(dict(id=jid, who=p['who'], emo=p['emo'], k=p['k'], takes=len(takes), take=f'{ph}:{k}', **{a: b for a, b in r.items() if a not in ('attr', 'at', 'n')}))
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
