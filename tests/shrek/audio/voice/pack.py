#!/usr/bin/env python3
"""Masters the chosen take of every line and writes one pack per chapter.

  pack.py QUEUE LINES [--only ch,ch] [--kbps 32] [--songs DIR]

Writes games/shrek/assets/audio/voice/<chapter>.mp3 and refreshes games/shrek/audio/manifest.js.
Clip entry: [offset, bytes, seconds spoken, start in the stream, envelope, visemes, word onsets (centiseconds apart), flags, text hash, (bpm, first downbeat, downbeat of the next line)]
A line with no recording at hand keeps the clip already in its pack, if its text is unchanged.
flags: 1 sung, 2 a held note that ends with the next big sound. Sung lines come from sing.py as DIR/<key>.wav (mix), <key>.dry.wav and <key>.json.
"""
import argparse, hashlib, json, os, pickle, sys, zlib
from multiprocessing import Pool
import numpy as np, soundfile as sf
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.dirname(HERE))
import produce, studio, master, lips, direction as D
from cast import role
import packfile

COLOR = {'shrek': 'chest', 'thelonius': 'chest', 'wolf': 'chest', 'pinocchio': 'wood'}
CACHE = os.path.join(produce.CACHE, 'clips')


def text_hash(s):
    h = 0x811c9dc5
    for ch in s.lower():
        if 'a' <= ch <= 'z' or '0' <= ch <= '9': h = ((h ^ ord(ch)) * 0x01000193) & 0xffffffff
    return f'{h:08x}'[:6]


def fx_of(l, ch):
    if l.get('fx'): return l['fx']
    if l['who'] == 'knight' and 'helmet' in (l.get('dir') or ''): return 'helmet'
    if role(l['who']).get('group'): return 'crowd'
    return None


def onsets(words):
    out, at = [], 0
    for t, _ in words:
        c = max(at, int(round(t * 100))); out.append(c - at); at = c
    return out


def spoken(task):
    q, ch, l, parts, kbps = task
    R = role(l['who']); fx = fx_of(l, ch)
    key = hashlib.sha1(json.dumps([[p[0]['id'], p[1], p[2], p[0]['db'], p[0]['exp']] for p in parts] + [fx, R.get('shape'), kbps, l['text'], 3]).encode()).hexdigest()[:16]
    c = f'{CACHE}/{key}.pkl'
    if os.path.exists(c): return pickle.load(open(c, 'rb'))
    auds = []
    for j, ph, k, r in parts:
        meta, takes, _ = studio.read(f"{q}/out/{ph}/{j['id']}.zip"); a = takes[k]
        most = 1.3 if j['gap'] > 1.3 else 0.75
        secs = len(master.squeeze(master.trim(a), most)) / master.SR
        hurry = 1.0 if j.get('noise') else master.hurry_for(secs, j['exp'], slow=j['gap'] > 1.3)
        auds.append(master.prepare(a, most, hurry, R.get('shape') if not auds else None))
    j = parts[0][0]
    a = master.layer(auds, seed=zlib.crc32(j['id'].encode())) if len(auds) > 1 else auds[0]
    out, dry = master.finish(a, j['db'] * 0.8, fx, COLOR.get(j['voice']))
    dur = len(a) / master.SR + 0.06
    env, vis, words = lips.track(dry[:int(dur * master.SR)], l['text'])
    res = (packfile.mp3(out, master.SR, kbps), round(dur, 2), env, lips.rle(vis), onsets(words), 0)
    pickle.dump(res, open(c + '.tmp', 'wb')); os.replace(c + '.tmp', c)
    return res


def song(task):
    d, l, kbps = task
    k = D.key_of(l, role(l['who'])['voice'])
    if not os.path.exists(f'{d}/{k}.json'): return None
    m = json.load(open(f'{d}/{k}.json'))
    a, _ = sf.read(f'{d}/{k}.wav', dtype='float32'); dry, _ = sf.read(f'{d}/{k}.dry.wav', dtype='float32')
    env, vis, words = lips.track(master.fit(dry, int(m['dur'] * master.SR)), l['text'], spans=[tuple(s) for s in m['spans']])
    return packfile.mp3(a, master.SR, max(kbps, 40)), round(m['dur'], 2), env, lips.rle(vis), onsets(words), 3 if m.get('held') else 1, *([[m['bpm'], m['beat'], m['next']]] if m.get('bpm') else [])


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('q'); ap.add_argument('src'); ap.add_argument('--only'); ap.add_argument('--kbps', type=int, default=32)
    ap.add_argument('--songs', default='/tmp/w/songs'); ap.add_argument('--jobs', type=int, default=4); ap.add_argument('--out', default=os.path.join(packfile.OUT, 'voice'))
    a = ap.parse_args(); os.makedirs(CACHE, exist_ok=True); lips.fetch()
    G, _ = produce.gather(a.q, a.src, a.only); P = produce.picks()
    chosen = {}
    for ch, l, parts in G:
        got = []
        for i, (j, takes) in enumerate(parts):
            t = produce.choose(j, takes, P if i == 0 else None)
            if t and (i == 0 or t[2].get('cer', 1) < 0.3): got.append((j, t[0], t[1], {k: t[2].get(k) for k in ('ok', 'why', 'cer', 'mos', 'sim', 'feel', 'heard', 'said', 'dur')}))
            elif i == 0: break
        if got: chosen[(ch, l['id'])] = got
    report, total, secs, n, want = {}, 0, 0, 0, 0
    with Pool(a.jobs) as pool:
        for ch, L in produce.chapters(a.src, a.only):
            todo = [l for l in L if not produce.sung(l) and (ch, l['id']) in chosen]
            res = dict(zip([l['id'] for l in todo], pool.map(spoken, [(a.q, ch, l, chosen[(ch, l['id'])], a.kbps) for l in todo], chunksize=2)))
            for l in L:
                if produce.sung(l):
                    r = song((a.songs, l, a.kbps))
                    if r: res[l['id']] = r
            want += len(L); path = f'{a.out}/{ch}.mp3'
            old, blob = packfile.read(path) if os.path.exists(path) else ({'clips': {}}, b'')
            kept = {l['id']: old['clips'][l['id']] for l in L if l['id'] not in res and l['id'] in old['clips'] and old['clips'][l['id']][8] == text_hash(l['text'])}
            if not res: continue
            pk, idx = packfile.Pack(), {}
            for l in L:
                if l['id'] in kept:
                    c = kept[l['id']]; off, size, start = pk.add(blob[c[0]:c[0] + c[1]]); idx[l['id']] = [off, size, c[2], start, *c[4:]]; secs += c[2]; n += 1; continue
                if l['id'] not in res: continue
                data, dur, *rest = res[l['id']]
                off, size, start = pk.add(data)
                idx[l['id']] = [off, size, dur, start, *rest[:4], text_hash(l['text']), *rest[4:]]
                secs += dur; n += 1
                if (ch, l['id']) in chosen: report[f"{ch}/{l['id']}"] = dict(chosen[(ch, l['id'])][0][3], voice=chosen[(ch, l['id'])][0][0]['voice'], len=dur)
                else: report[f"{ch}/{l['id']}"] = {'sung': True, 'len': dur}
            size = pk.write(path, {'ch': ch, 'clips': idx}); total += size
            print(f'{ch}: {len(idx)}/{len(L)} lines, {size / 1e6:.2f} MB', flush=True)
    rp = os.path.join(produce.CACHE, 'report.json'); old = json.load(open(rp)) if os.path.exists(rp) and a.only else {}
    json.dump({**old, **report}, open(rp, 'w'))
    print(f'{n}/{want} lines, {secs / 60:.1f} min, {total / 1e6:.1f} MB')
    if a.out == os.path.join(packfile.OUT, 'voice'):
        import manifest; manifest.write()


if __name__ == '__main__': main()
