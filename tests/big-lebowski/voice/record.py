"""Turns the script into recording jobs for studio.py, and gathers what comes back.

  python record.py setup QUEUE                    reference clips from casting.json and refs/
  python record.py jobs QUEUE PHASE [chapters...]
  python record.py report QUEUE
  python record.py again QUEUE PHASE [ids...]     retakes for lines that failed, rushed or fell flat

QUEUE/picks.json may name the take to use for a line: {id: [phase, take]}.
"""
import glob, json, os, re, subprocess, sys, zlib
from collections import defaultdict
from direct import MOODS, MORE, PERSONA, CAREFUL, CAREFUL_OPT, HERE, notes, split_note, feel, voice_of
from say import parts, seconds


def script():
    N = notes()
    S = json.loads(subprocess.run(['node', os.path.join(HERE, 'lines.mjs')], capture_output=True, check=True, text=True).stdout)
    for c in S:
        for l in c['lines']:
            l['mood'], l['note'] = N.get(l['key'], (l['mood'], MOODS[l['mood']].plain if l['mood'] else ''))
            l['ch'] = c['n']
    return S


def jid(key, i): return f'{key}_{i}'


def prompt(note, text, event='', mood='', role=''):
    if role in PERSONA: note = f'{PERSONA[role]}, {note}'
    if mood == 'whisper':
        note = f'softly, whispering as if someone might overhear; {note}'
        text = f'<whisper>{text}</whisper>'
    return f'[{note}] ' + (f'[{event}] ' if event else '') + text


def revise(mood, text, change=None):
    if mood == 'whisper': text = f'<whisper>{text}</whisper>'
    return f"[{change or MORE[mood]} versus previous] {text}"


def job(l, i, said, shown, salt=0):
    m = MOODS[l['mood']]; event, note = split_note(l['note'])
    if i: event = ''
    k = jid(l['key'], i); seed = zlib.crc32(k.encode()) % 100000 + salt
    words = len(said.split())
    j = dict(id=k, w=0, voice=voice_of(l['role']), role=l['role'], mood=l['mood'], ch=l['ch'], want=list(dict.fromkeys([shown, said])),
             exp=round(seconds(said) + (0.6 if event else 0), 2), words=words, feel=feel(l['role'], l['mood']),
             takes=[dict(text=prompt(note, said, event, l['mood'], l['role']), seed=seed),
                    dict(text=prompt(note, said, '', l['mood'], l['role']), seed=seed + 1, opt={'temperature': 0.85}),
                    dict(text=prompt(m.plain, said, '', l['mood'], l['role']), seed=seed + 2, opt={'temperature': 0.8, 'top_p': 0.85})])
    if event: j['lead'] = 1.0
    if l['role'] in CAREFUL:
        n = CAREFUL[l['role']]
        j['takes'] = [dict(text=prompt(note, said, event if k < 2 else '', l['mood'], l['role']), seed=seed + k, opt=CAREFUL_OPT if k < n - 1 else {'temperature': 0.85, 'top_p': 0.8}) for k in range(n)]
        j.update(min=n, keep=1, simmin=0.0)
        if said != shown: j['need'] = 0.5 if words <= 2 else 0.7 if words <= 4 else 0.82
        return j
    if m.strength >= 2 and l['role'] != 'narr': j['hot'] = 1
    if (m.strength >= 3 and l['role'] != 'narr' and words >= 4) or l['mood'] == 'whisper':
        j['floor'] = 0.5 if l['mood'] == 'whisper' else -0.5
        if l['mood'] == 'whisper': j['takes'][1:1] = [dict(text=f'[softly, whispering as if someone might overhear] <whisper>{said}</whisper>', seed=seed + 4), dict(text=revise('whisper', said), seed=seed + 3, redo=1)]; j['tries'] = 1
        else: j['takes'].insert(1, dict(text=revise(l['mood'], said), seed=seed + 3, redo=1))
    if said != shown: j['need'] = 0.5 if words <= 2 else 0.7 if words <= 4 else 0.82
    return j


def setup(q):
    cast = json.load(open(os.path.join(HERE, 'casting.json'), encoding='utf8')); os.makedirs(f'{q}/refs', exist_ok=True); os.makedirs(f'{q}/jobs', exist_ok=True)
    for v in cast: subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', os.path.join(HERE, 'refs', v + '.mp3'), f'{q}/refs/{v}.wav'], check=True)
    json.dump({v: {k: c[k] for k in ('text', 'aro', 'val', 'f0', 'mos')} for v, c in cast.items()}, open(f'{q}/refs/refs.json', 'w'), indent=0)


def all_jobs(only=()):
    return [job(l, i, a, b) for c in script() if not only or c['n'] in only for l in c['lines'] for i, (a, b) in enumerate(parts(l['text']))]


def arrange(jobs, n=8):
    """Keeps each voice together so its reference stays cached, and shares the load."""
    load = [0.0] * n
    jobs = sorted(jobs, key=lambda j: (j['voice'], j['ch']))
    for i in range(0, len(jobs), 6):
        w = load.index(min(load))
        for j in jobs[i:i + 6]: j['w'] = w; load[w] += j['exp']
    return jobs


def write(q, phase, jobs):
    p = f'{q}/jobs/{phase}.json'; json.dump(arrange(jobs), open(p + '.tmp', 'w')); os.replace(p + '.tmp', p)
    print(phase, len(jobs), 'jobs', round(sum(j['exp'] for j in jobs) / 60, 1), 'min')


def results(q):
    """{id: (take, flac path, phase, job)} choosing the best recording of each part."""
    best, rank = {}, {}
    refs = json.load(open(f'{q}/refs/refs.json'))
    picks = json.load(open(f'{q}/picks.json')) if os.path.exists(f'{q}/picks.json') else {}  # {id: [phase, take]} chosen by hand
    for pf in sorted(glob.glob(f'{q}/jobs/*.json')):
        ph = os.path.basename(pf)[:-5]
        if 'x' in ph.split('-')[0]: continue
        for j in json.load(open(pf)):
            f = f"{q}/out/{ph}/{j['id']}.json"
            if not os.path.exists(f): continue
            r = json.load(open(f))
            if r['best'] is None: continue
            pick = picks.get(j['id'])
            if pick:
                if pick[0] == ph:
                    t = next(t for t in r['takes'] if t['i'] == pick[1])
                    best[j['id']] = (t, f[:-5] + ('' if t['i'] == r['best'] else f".{t['i']}") + '.flac', ph, j)
                continue
            t = next(t for t in r['takes'] if t['i'] == r['best'])
            k = (t['ok'], not shortfall(t, j, refs[j.get('ref', j['voice'])]), t['score'])
            if j['id'] not in rank or k > rank[j['id']]: rank[j['id']] = k; best[j['id']] = (t, f[:-5] + '.flac', ph, j)
    return best


def report(q):
    R = results(q); J = all_jobs()
    bad = [(k, v[0]) for k, v in R.items() if not v[0]['ok']]
    print(len(R), 'of', len(J), 'recorded;', len(bad), 'flagged;', round(sum(v[0]['speech'] for v in R.values()) / 60, 1), 'min')
    by = defaultdict(list)
    for t, _, _, j in R.values(): by[j['mood']].append(t)
    avg = lambda v, k: sum(t[k] for t in v) / len(v)
    for m, v in sorted(by.items(), key=lambda kv: -avg(kv[1], 'aro')):
        print(f"  {m:10s} {len(v):4d} aro={avg(v, 'aro'):.2f} val={avg(v, 'val'):.2f} sim={avg(v, 'sim'):.2f} mos={avg(v, 'mos'):.2f} feel={avg(v, 'feel'):+.2f}")
    for k, t in bad: print(k, t['why'], '|', R[k][3]['takes'][t['i']]['text'], '|', t['heard'])


def shortfall(t, j, r):
    """Why a usable take deserves another try, or ''."""
    m = MOODS[j['mood']]; f = feel(j['role'], j['mood'])
    if not t['ok']: return 'failed'
    if j['mood'] == 'whisper': return 'flat' if t['voiced'] > 0.3 else ''
    pace = len(j['want'][-1]) / max(0.1, t['speech'] - t['idle'])
    if j['words'] >= 5 and m.ar < 0.14 and pace > (19.5 if j['role'] == 'narr' or m.ar <= 0 else 21): return 'rushed'
    if t['speech'] < 2: return 'rough' if t['speech'] > 0.8 and t['mos'] < 2 and m.strength < 3 else ''
    if t['mos'] < min(3.3, r.get('mos', 4.3) - 1.0) and not j.get('hot'): return 'rough'
    if t['sim'] < (0.3 if j.get('hot') else 0.4) and t['speech'] > 3: return 'rough'
    miss = 0
    if 'aro' in f and f['aro'] > 0.08: miss = max(miss, f['aro'] - (t['aro'] - r['aro']))
    if 'val' in f and abs(f['val']) >= 0.1: miss = max(miss, (f['val'] - (t['val'] - r['val'])) * (1 if f['val'] > 0 else -1) - 0.04)
    return 'flat' if m.strength >= 2 and miss > 0.14 else ''


def again(q, phase, ids):
    R = results(q); refs = json.load(open(f'{q}/refs/refs.json')); out = []
    tried = [j['id'] for pf in glob.glob(f'{q}/jobs/*.json') for j in json.load(open(pf)) if 'why' in j]
    salt = 50 + len(tried) % 997
    for c in script():
        for l in c['lines']:
            for i, (said, shown) in enumerate(parts(l['text'])):
                j = job(l, i, said, shown, salt); k = j['id']
                if ids and k not in ids: continue
                if k not in R:
                    if ids: out.append(j)
                    continue
                t, _, ph, old = R[k]
                why = shortfall(t, j, refs[old.get('ref', j['voice'])]) or ('flat' if ids else '')
                if not why: continue
                if not ids and (k in tried or l['role'] in CAREFUL): continue  # one round each; careful voices are chosen by hand
                if l['role'] in CAREFUL:
                    if 'ref' in old: j['ref'] = old['ref']
                    j['why'] = why; out.append(j); continue
                m = MOODS[l['mood']]; note = split_note(l['note'])[1]; s = j['takes'][0]['seed']
                prev = {'src': f'{ph}/{k}', 'text': old['takes'][t['i']]['text']}
                fresh = dict(text=prompt(note, said, '', l['mood'], l['role']), seed=s, opt={'temperature': 0.9})
                plain = dict(text=prompt(m.plain, said, '', l['mood'], l['role']), seed=s + 2)
                if why == 'flat':
                    j['takes'] = [dict(text=revise(l['mood'], said), seed=s + 1, prev=prev), plain]; j['min'] = 2
                    if l['mood'] == 'whisper': j['takes'] = [fresh, plain, dict(text=revise('whisper', said), seed=s + 1, prev=prev)]; j['min'] = 3
                elif why == 'rushed':
                    j['takes'] = [dict(text=revise(l['mood'], said, 'slower and more deliberate'), seed=s + 1, prev=prev),
                                  dict(text=prompt(f'{note}, unhurried', said, '', l['mood'], l['role']), seed=s)]; j['min'] = 2
                elif why == 'rough':
                    j['takes'] = [dict(text=revise(l['mood'], said, 'clearer and more natural, keep the feeling'), seed=s + 1, prev=prev), fresh]; j['min'] = 2
                else:
                    j['takes'] = [fresh, dict(text=f"Direction: {note}.\nLine: {said}", seed=s + 1), dict(plain, opt={'temperature': 0.75, 'top_p': 0.8})]
                if 'ref' in old: j['ref'] = old['ref']
                j['why'] = why; out.append(j)
    write(q, phase, out)


if __name__ == '__main__':
    cmd, q, *a = sys.argv[1:]
    if cmd == 'setup': setup(q)
    elif cmd == 'jobs': write(q, a[0], all_jobs({int(x) for x in a[1:]}))
    elif cmd == 'report': report(q)
    elif cmd == 'again': again(q, a[0], set(a[1:]))
