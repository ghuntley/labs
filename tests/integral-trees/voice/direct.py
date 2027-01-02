"""Turns compiled script lines into recording jobs for studio.py.
  node ../story/compile.mjs lines.json
  python direct.py lines.json QUEUE BATCH [--salt N] [--only ids.txt] [--min N] [--ch list] [--voices list]
"""
import argparse, json, os, re, zlib

HERE = os.path.dirname(os.path.abspath(__file__))
MOODS = json.load(open(os.path.join(HERE, 'moods.json')))
VOICE = {'voice': 'kendy'}  # the CARM speaks with Kendy's voice, as in the book
SOUND = {'laugh': '[laughs]', 'sigh': '[sighs]', 'gasp': '[gasps]', 'sob': '[sobs]', 'sniff': '[sniffs]'}
SAY = [(r'Prikazyvat', 'Pree-kah-zee-vaht'), (r'\bcopsiks\b', 'copsicks'), (r'\bcopsik\b', 'copsick'), (r'\bCARMs?\b', 'carm'),
       (r'\bJiovan\b', 'Jeeovan'), (r'\bDloris\b', 'Deloris'), (r'\bLawri\b', 'Laurie'), (r'\bSharls\b', 'Sharles'), (r'\bT3\b', 'T three')]
ODD = re.compile(r'Prikazyvat|copsik|Jiovan|Dloris|Lawri|Sharls|Klance|Gavving|Minya|Jayan|Mayrin|Smitta|Thanya|Denisse|Karal|Harp|carm|moby|musrum|Voy|Heln|Ilsa|Anthon|Ordon|Patry|triune|Sharman|Levoy|treefodder|Kendy|Alfin|Clave')
SENT = re.compile(r'(?<=[.!?])\s+(?=[A-Z{])')


def spoken(t):
    for a, b in SAY: t = re.sub(a, b, t)
    return t


def sounds(t): return re.sub(r'\{([a-z]+)\}', lambda m: SOUND[m.group(1)], t)


def prompt(l, note):
    t, who = spoken(l['say']), l['w']
    if who == 'voice': note = 'flat, even, emotionless ship computer'
    elif who == 'n' and 'narrat' not in note and 'story' not in note: note += ', narrating'
    a, _, b = note.partition(', then ')
    s = SENT.split(t)
    if b and len(s) > 1:
        k = max(1, len(s) // 2)
        return f"[{a}] {sounds(' '.join(s[:k]))} [{b}] {sounds(' '.join(s[k:]))}"
    return f'[{note}] {sounds(t)}'


def job(l, salt=0, least=None):
    m = MOODS[l['m']]; who = l['w']; v = VOICE.get(who, who)
    plain = re.sub(r'\{[a-z]+\}\s*', '', spoken(l['say'])).strip(); n = len(plain.split())
    ev = '{' in l['say']
    exp = (0.4 + len(plain) / 14.0) * m['pace'] * (1.08 if who in ('n', 'kendy', 'kara') else 1) + (0.9 if ev else 0)
    k = 0.6 if who == 'n' else 1.0
    feel = {'ar': round(m['ar'] * k, 3), 'val': round(m['val'] * k, 3), 'emo': m['emo'], 'avoid': m['avoid'], 'live': m['live']}
    if who == 'voice': feel = {'ar': -0.1, 'val': 0, 'emo': ['neutral'], 'avoid': ['happy', 'angry'], 'live': 0}
    note = l['note'] or m['dir']
    s = zlib.crc32(l['v'].encode()) % 10 ** 7 + salt * 104729
    main = prompt(l, note)
    alt = prompt(l, note + ', with real feeling')
    bare = f"[{m['dir']}] {plain}" if who != 'voice' else f'[flat and even] {plain}'
    takes = [{'text': main, 'seed': s},
             {'text': re.sub(r'^\[[^\]]*\] ', '', main), 'seed': s + 1, 'fix': m['fix'], 'plain': alt},
             {'text': main, 'seed': s + 2, 'opt': {'temperature': 0.85}},
             {'text': bare, 'seed': s + 3, 'opt': {'temperature': 0.75, 'top_p': 0.8}}]
    peak = bool(m['peak']) and n > 2 and who != 'voice'
    j = {'id': l['v'] + (f'_{salt}' if salt else ''), 'key': l['v'], 'ch': l['ch'], 'who': who, 'mood': l['m'], 'voice': v,
         'want': sorted({l['t'], plain}), 'exp': round(exp, 2), 'words': n, 'feel': feel, 'hot': m['hot'], 'takes': takes,
         'min': least or 1}
    if ev: j['event'] = 1
    if peak and who != 'n' and l['ch'] != 'war': j['floor'] = -0.4  # one more try if a big moment lands flat
    if l['m'] in ('urgent', 'sad', 'weary', 'dread'): j['mosmin'] = 2.2; j['simmin'] = 0.25
    if n <= 3: j['mosmin'] = 0.0; j['simmin'] = 0.0
    if ODD.search(l['t']): j['need'] = 0.45 if n <= 2 else 0.68 if n <= 5 else 0.8
    if l['m'] == 'whisper': j['mosmin'] = 1.2; j['simmin'] = 0.1
    return j


def grouped(jobs):
    """Runs of one voice, so its reference stays warm, in story order."""
    by = {}
    for j in jobs: by.setdefault(j['voice'], []).append(j)
    out = []
    for v, js in by.items():
        for i, j in enumerate(js): j['g'] = f'{v}{i // 6}'
        out += js
    return out


if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('lines'); p.add_argument('q'); p.add_argument('batch')
    p.add_argument('--salt', type=int, default=0); p.add_argument('--only'); p.add_argument('--min', type=int); p.add_argument('--ch'); p.add_argument('--voices')
    a = p.parse_args()
    only = set(open(a.only).read().split()) if a.only else None
    chs = set(a.ch.split(',')) if a.ch else None
    voices = set(a.voices.split(',')) if a.voices else None
    seen, jobs = set(), []
    for l in json.load(open(a.lines)):
        if l['v'] in seen or (only and l['v'] not in only) or (chs and l['ch'] not in chs) or (voices and VOICE.get(l['w'], l['w']) not in voices): continue
        seen.add(l['v']); jobs.append(job(l, a.salt, a.min))
    tmp = f'{a.q}/{a.batch}.tmp'; json.dump(grouped(jobs), open(tmp, 'w')); os.replace(tmp, f'{a.q}/jobs/{a.batch}.json')
    print(len(jobs), 'lines,', round(sum(j['exp'] for j in jobs) / 60, 1), 'minutes')
