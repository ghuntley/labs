#!/usr/bin/env python3
"""Gathers candidate CC0 recordings from Freesound for every entry in catalog.py.
  fetch.py WORK"""
import html, json, os, re, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from catalog import SFX, BEDS

WORK = sys.argv[1]
os.makedirs(WORK + '/raw', exist_ok=True); os.makedirs(WORK + '/q', exist_ok=True)
BAD = re.compile(r'8.?bit|chiptune|retro|synth|game ?boy|nes\b|laser|sci.?fi|car\b|engine|gun|music|song|loop|beat|techno|glitch|robot|phone|traffic|siren|remix|meme|fart ?reverb|minecraft|mario|zelda|sonic|shrek|star ?wars', re.I)


def get(url, tries=4):
    for i in range(tries):
        try: return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64)'}), timeout=40).read()
        except Exception as e:
            if i == tries - 1: print('failed', url, e, flush=True); return None
            time.sleep(3 * (i + 1))


def search(q, lo, hi, sort):
    f = f'license:"Creative Commons 0" duration:[{lo} TO {hi}]'
    p = {'q': q, 'f': f}
    if sort: p['s'] = sort
    key = f"{WORK}/q/{re.sub(r'[^a-z0-9]+', '_', (q + str(lo) + str(hi) + sort).lower())}.json"
    if os.path.exists(key): return json.load(open(key))
    b = get('https://freesound.org/search/?' + urllib.parse.urlencode(p))
    if b is None: return []
    t = b.decode('utf8', 'replace'); out = []
    for m in re.finditer(r'data-mp3="https://cdn.freesound.org/previews/(\d+)/(\d+)_(\d+)-lq.mp3"(.*?)data-title="(.*?)"\s+data-duration="([\d.]+)".*?data-num-downloads="(\d+)"', t, re.S):
        u = re.search(r'/people/([^/]+)/sounds/' + m.group(2), t)
        out.append(dict(id=m.group(2), src=f'{m.group(1)}/{m.group(2)}_{m.group(3)}', title=html.unescape(m.group(5)), dur=float(m.group(6)), dl=int(m.group(7)), user=urllib.parse.unquote(u.group(1)) if u else ''))
    json.dump(out, open(key, 'w')); return out


def cands(q, lo, hi, n=8):
    seen, out = set(), []
    words = q.split()
    for qq in [q] + ([' '.join(words[:2])] if len(words) > 2 else []) + ([words[0]] if len(words) > 1 else []):
        for sort in ('Downloads (most first)', ''):
            for c in search(qq, lo, hi, sort)[:n]:
                if c['id'] in seen or (BAD.search(c['title']) and not BAD.search(q)): continue
                seen.add(c['id']); out.append(c)
        if len(out) >= 5: break
    return out[:10]


def job(item):
    kind, name = item
    if kind == 'bed': cs = cands(BEDS[name][0], 20, 90, 5)[:7]
    else:
        q, d = SFX[name][:2]
        cs = cands(q[1:], 3, 30, 5)[:8] if q[0] == '~' else cands(q, round(max(.08, d * .3), 2), round(d * 2.2 + .3, 1))
    ok = []
    for c in cs:
        f = f"{WORK}/raw/{c['id']}.mp3"
        if not os.path.exists(f):
            b = get(f"https://cdn.freesound.org/previews/{c['src']}-hq.mp3")
            if not b: continue
            open(f + name, 'wb').write(b); os.replace(f + name, f)
        ok.append(c)
    print(kind, name, len(ok), flush=True)
    return f'{kind}:{name}', ok


if __name__ == '__main__':
    items = [('sfx', k) for k in SFX] + [('bed', k) for k in BEDS]
    with ThreadPoolExecutor(12) as ex: res = dict(ex.map(job, items))
    json.dump(res, open(WORK + '/cands.json', 'w'))
