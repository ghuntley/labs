"""Spend remaining capacity on extra takes once every line has one, then release the workers.

  python retake.py --lines DIR --queue Q [--rounds 16,8,4] [--per-worker 8] [--dry]

Each round is a budget in minutes of audio. Lines are ranked by how much they matter and how weak their best
take is, and each gets prompts aimed at what went wrong. After the last round is queued, Q/FINAL tells the
workers to write Q/STOP when they finish. Safe to restart.
"""
import argparse, glob, json, os, re, time, zlib
import choose as C, director as D, score as S, text as T

MORE = {'neutral': 'more natural and alive', 'calm': 'calmer and more grounded', 'warm': 'warmer', 'tender': 'softer and more tender', 'amused': 'more amused',
        'joking': 'more playful', 'smug': 'smugger', 'cold': 'colder and flatter', 'menacing': 'lower and more menacing', 'angry': 'angrier', 'furious': 'more furious',
        'afraid': 'more frightened', 'panicked': 'more panicked', 'anxious': 'more anxious', 'sad': 'sadder', 'grieving': 'more heartbroken', 'desperate': 'more desperate',
        'awed': 'more awestruck', 'surprised': 'more surprised', 'confused': 'more confused', 'determined': 'firmer and more determined', 'commanding': 'more commanding',
        'urgent': 'more urgent', 'weary': 'wearier', 'pained': 'more pained', 'disgusted': 'more disgusted', 'sarcastic': 'more sarcastic', 'reverent': 'slower and more reverent',
        'whisper': 'quieter, a true whisper', 'shouting': 'louder', 'triumphant': 'more triumphant', 'pleading': 'more pleading'}
RANK = {c: n for n, cs in enumerate(D.ORDER) for c in cs.split()}


def split(p):
    """'[style] body' -> (style, body)"""
    m = re.match(r'\[([^\]]+)\]\s*(.*)', p, re.S)
    if not m or m.group(2).startswith('['): return '', p
    return m.group(1), m.group(2)


def each(style, body):
    """Repeat the style before every sentence, so a long line holds it to the end."""
    if '[' in body: return f'[{style}] {body}'
    parts = re.split(r'(?<=[.?!])\s+(?=[A-Z<])', body)
    return ' '.join(f'[{style}] {s}' for s in parts)


def weakness(t, job):
    """0 for a solid take, rising as it gets worse."""
    if not t.get('ok'): return 3.0
    raw = job['emo'] in S.RAW or job.get('raw'); short = t['dur'] < 1.5
    w = (0.25 if short else 0.45) * max(0, -t.get('feel', 0) - 0.3)
    w += 0.5 * max(0, (3.0 if raw else 3.7) - (0.6 if short else 0) - t['mos'])
    w += 3.0 * max(0, (0.45 if raw else 0.58) - (0.12 if short else 0) - t.get('cent', t['sim']))
    w += 1.5 * max(0, abs(t.get('q', 0)) - (0.65 if job['nw'] <= 4 else 0.35))
    w += 0.1 * max(0, abs(t.get('st', job['st']) - job['st']) - (8 if raw else 6))
    w += 4 * max(0, t.get('cer', 0) - 0.04)
    return float(w)


def prompts(l, R, rnd):
    """Takes for one more round on line l, given its ranked takes R."""
    p = D.plan(l); P = p['prompts']; emo = p['emo']
    ph, i, t, _, job, _ = R[0]
    tried = [x[4]['takes'][x[2]['i']]['text'] for x in R]
    style, body = split(P[0]); plain = T.spoken(l['text'], alt=True)
    hot = emo in S.HOT or emo in ('afraid', 'surprised', 'pained')
    up = t.get('st', 0) - p['st']
    over = up > (9 if hot else 7.5) or (up > 5 and (t.get('cent', 1) < 0.5 or t.get('mos', 4) < 3.2)) or (hot and t.get('sim', 1) < 0.28)
    flat = t.get('feel', 0) < -0.4
    q = t.get('q', 0)
    hint = f" [audio tokens: {int(p['exp'] * 21.5) + 4}]" if abs(q) > 0.3 and p['nw'] > 5 else ''
    fresh = [v for v in (1, 2, 0, 3) if P[v] not in tried] or [0, 1]
    alt = [(P[v], v, {}) for v in fresh]
    out = []
    if not t.get('ok'):
        why = ' '.join(x[2].get('why') or '' for x in R)
        mild = f'[{D.STYLE[emo][0]}] {plain}'
        out = [(mild + (hint if 'length' in why or 'cutoff' in why else ''), 8, {'temperature': 0.8, 'top_p': 0.8}),
               (f'Direction: {D.STYLE[emo][1]}.\nLine: {plain}', 8, {'temperature': 0.8}),
               (f'[{D.STYLE[emo][0]}, clearly] {plain}', 8, {'temperature': 0.7, 'top_p': 0.8})]
    elif over:
        mild = f'{D.STYLE[emo][0]}, lower and grounded'
        out = [('prev', f'[lower, more controlled versus previous] {plain}'), (f'[{mild}] {plain}', 8, {}), (f'Direction: {mild}.\nLine: {plain}', 8, {'temperature': 0.85})]
    elif flat and style and not p['whis']:
        strong = D.STYLE[emo][1 if hot else min(2, D.level(p['int']) + 1)]
        known = ', '.join(D.STYLE[emo][:3]); own = [b for b in style.split(', ') if b not in known]
        head = max(strong.split(', '), key=len)
        if own and len(own[0]) < 30 and len(own[0].split()) > 1 and emo[:5] not in own[0]: strong = f'{head}, {own[0]}'
        elif own and len(style) < 40 and not any(b in known for b in style.split(', ')): strong = f'{head}, {style}'
        out = [(each(strong, body) + hint, 9, {}), *alt]
        if rnd > 1: out = [*alt[:1], ('prev', f'[{MORE[emo]} versus previous] {plain}'), *alt[1:]]
    else:
        out = [(a + hint, v, o) for a, v, o in alt]
        if style and len(re.findall(r'[.?!]\s', body)) and rnd == 1: out.insert(1, (each(style, body), 9, {}))
    out.append((P[7], 7, {'temperature': 0.8}))
    seed = zlib.crc32(T.key(l).encode()) % 100000 + 7919 * rnd
    takes = []
    for n, o in enumerate(out[:4]):
        if o[0] == 'prev':
            if t['dur'] < 8: takes.append({'text': o[1], 'seed': seed + n * 13, 'v': 10, 'prev': [ph, i]})
            continue
        a, v, opt = o
        takes.append({'text': a, 'seed': seed + n * 13, 'v': v, **({'opt': opt} if opt else {})})
    return takes


def choose(L, takes, refs, rnd, minutes):
    cand = []
    for l in L:
        k = T.key(l)
        if k not in takes: continue
        R = C.rank(takes[k], refs); t, job = R[0][2], R[0][4]
        imp, weak = D.importance(l), weakness(t, job)
        rounds = len({x[0][:2] for x in R if x[0].startswith('c')})
        if rounds >= rnd: continue
        if l['ch'] == 'barks' and t.get('ok'): continue
        if rnd > 1 and not rounds and t.get('ok'): continue          # later rounds go deeper on the same lines
        if rnd > 1 and weak < 0.25 and imp < 1.45: continue
        if rnd == 1 and weak < 0.35 and imp < 1.2: continue
        pri = imp + 1.2 * min(weak, 3) - 0.03 * RANK.get(l['ch'], 12)
        cand.append((pri, k, l, R, weak))
    cand.sort(key=lambda c: -c[0])
    out, left, seen = [], minutes * 60, set()
    for pri, k, l, R, weak in cand:
        if k in seen: continue
        seen.add(k)
        old = R[0][4]
        j = {q: v for q, v in old.items() if q not in ('takes', 'grp', 'min', 'max', 'floor')}
        j['takes'] = prompts(l, R, rnd)
        n = 2 if (pri > 2.0 or not R[0][2].get('ok')) and len(j['takes']) > 2 else 1
        j.update(min=n, max=n, pri=round(pri, 2))
        cost = j['exp'] * n
        if cost > left and R[0][2].get('ok'): continue
        left -= cost; out.append(j)
    return out


def publish(q, phase, jobs):
    D.groups(jobs, 10)
    tmp = f'{q}/jobs/.{phase}.tmp'; json.dump(jobs, open(tmp, 'w'), separators=(',', ':')); os.replace(tmp, f'{q}/jobs/{phase}.json')
    print(time.strftime('%H:%M:%S'), f"{phase}: {len(jobs)} lines, {sum(j['exp'] * j['min'] for j in jobs) / 60:.1f} min", flush=True)


def remaining(q):
    """-> phases, jobs not yet rendered"""
    names, left = [], 0
    for f in sorted(glob.glob(f'{q}/jobs/*.json')):
        ph = os.path.basename(f)[:-5]; names.append(ph)
        have = set(os.listdir(f'{q}/out/{ph}')) if os.path.isdir(f'{q}/out/{ph}') else set()
        left += sum(j['id'] + '.zip' not in have for j in json.load(open(f)))
    return names, left


def live(q):
    n = 0
    for f in glob.glob(f'{q}/status/*.json'):
        try:
            s = json.load(open(f)); n += time.time() - s['t'] < 300 and s.get('phase') not in ('stopped', 'error')
        except (OSError, ValueError, KeyError): pass
    return n


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--lines', required=True); ap.add_argument('--queue', required=True)
    ap.add_argument('--rounds', default='16,8,4'); ap.add_argument('--dry', action='store_true')
    ap.add_argument('--per-worker', type=float, default=0, help='if set, scale all rounds so they total this many minutes per live worker (at most --rounds)')
    ap.add_argument('--ahead', type=int, default=6, help='queue the next round when this few jobs remain')
    a = ap.parse_args(); q = a.queue
    L = T.load_lines(a.lines); budgets = [float(x) for x in a.rounds.split(',') if x]
    if a.dry:
        takes, refs = C.load(q); J = choose(L, takes, refs, 1, budgets[0])
        for j in J[:40]:
            t = C.rank(takes[j['id']], refs)[0][2]
            print(f"{j['pri']:.2f} x{j['min']} {j['line']['ch']}/{j['line']['id']} {j['voice']} feel{t.get('feel', 0):+.1f} mos{t.get('mos', 0):.1f} c{t.get('cent', 0):.2f} st{t.get('st', 0):+.0f} q{t.get('q', 0):+.1f} | " + ' || '.join(x['text'].replace('\n', ' ') for x in j['takes'][:2]))
        print(len(J), 'lines'); return
    stall, last = 0, None
    while not os.path.exists(f'{q}/STOP'):
        try:
            names, left = remaining(q)
        except (OSError, ValueError):
            time.sleep(20); continue
        stall = stall + 1 if left == last else 0; last = left
        rnd = 1 + len({n[:2] for n in names if n.startswith('c')})
        # A handful of stragglers must not hold everyone up; after ten idle minutes move on regardless.
        if rnd <= len(budgets) and (left <= a.ahead or (stall > 30 and left < 30)):
            k = min(1.0, max(0.4, a.per_worker * live(q) / sum(budgets))) if a.per_worker else 1.0
            try: takes, refs = C.load(q); J = choose(L, takes, refs, rnd, budgets[rnd - 1] * k)
            except OSError: time.sleep(20); continue
            J.sort(key=lambda j: -j['pri'])
            parts = max(1, min(4, len(J) // 40))
            for n in range(parts):
                chunk = J[n * len(J) // parts:(n + 1) * len(J) // parts]
                if chunk: publish(q, f'c{rnd}{"abcd"[n]}-retake', chunk)
            if not J: budgets = budgets[:rnd - 1]
            stall = 0; continue
        if rnd > len(budgets):
            if not os.path.exists(f'{q}/FINAL'):
                open(f'{q}/.FINAL', 'w').write(json.dumps(names)); os.replace(f'{q}/.FINAL', f'{q}/FINAL'); print('final round queued', flush=True)
            if not left or stall > 45:
                open(f'{q}/STOP', 'w').write('rendering finished\n'); break
        time.sleep(20)
    print(time.strftime('%H:%M:%S'), 'stopped', flush=True)


if __name__ == '__main__':
    main()
