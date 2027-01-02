#!/usr/bin/env python3
"""Masters the chosen take of every line and writes one pack per chapter.

  pack.py QUEUE LINES [--only ch,ch] [--kbps 32] [--songs DIR]

Writes games/shrek/assets/audio/voice/<chapter>.mp3 and refreshes games/shrek/audio/manifest.js.
Clip entry: [offset, bytes, seconds spoken, start in the stream, envelope, phones, pitch, flags, text hash, (bpm, first downbeat, downbeat of the next line, key)]
The envelope, phones and pitch are the speech track measured by track.py.
A line with no recording at hand keeps the clip already in its pack, if its text is unchanged.
flags: 1 sung, 2 a held note that ends with the next big sound. Sung lines come from sing.py as DIR/<key>.wav (mix), <key>.dry.wav and <key>.json.
"""
import argparse, hashlib, json, os, pickle, sys, zlib
from multiprocessing import Pool
import numpy as np, soundfile as sf
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.dirname(HERE))
import produce, studio, master, lips, track, mfa, direction as D
from cast import role, VOICES
import packfile

COLOR = {'shrek': 'chest', 'thelonius': 'chest', 'wolf': 'chest', 'pinocchio': 'wood'}
CACHE = os.path.join(produce.CACHE, 'clips')
DELAY = 1105   # samples an MP3 decoder puts before the sound; tracks and beats are moved to match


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


def cached(key, make):
    c = f'{CACHE}/{hashlib.sha1(json.dumps(key).encode()).hexdigest()[:16]}.pkl'
    if os.path.exists(c): return pickle.load(open(c, 'rb'))
    r = make(); pickle.dump(r, open(c + '.tmp', 'wb')); os.replace(c + '.tmp', c); return r


def spoken(task):
    """-> (mp3, seconds, dry audio)"""
    q, ch, l, parts, kbps = task
    R = role(l['who']); fx = fx_of(l, ch)
    def make():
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
        dry = (auds[0] if len(auds) > 1 else dry)   # one clear voice is easier to follow than a crowd
        if len(auds) > 1: dry = np.concatenate([np.zeros(int(0.02 * master.SR), np.float32), dry])
        dry = master.fit(dry, int(dur * master.SR))
        return packfile.mp3(out, master.SR, kbps), round(dur, 2), (np.clip(dry, -1, 1) * 32767).astype(np.int16)
    return cached([[p[0]['id'], p[1], p[2], p[0]['db'], p[0]['exp']] for p in parts] + [fx, R.get('shape'), kbps, 4], make)


def emphasis(l, ch):
    """The words the writer stressed, as they stand in the prompt the voice was given."""
    r = D.read(l, ch)
    return r['hand'] or D.body(r, stress=True), l.get('stress') or ','.join(D.clean_note(l.get('dir') or '')[2])


def heard(a, raw=None):
    return cached(['E', hashlib.sha1((a if raw is None else raw).tobytes()).hexdigest(), track.MODEL], lambda: track.hear(a).astype(np.float16)).astype(np.float32)


def finer(items):
    """items: [(speaker, audio, words)] -> finer spans for each, or None. One batch, so that the aligner adapts to each speaker."""
    if not mfa.ready(): return [None] * len(items)
    path = lambda w, a, W: f"{CACHE}/m-{hashlib.sha1(a.tobytes() + json.dumps([w, W]).encode()).hexdigest()[:16]}.json"
    keys = [path(*x) for x in items]; todo = {k: x for k, x in zip(keys, items) if x[2] and not os.path.exists(k)}
    if todo:
        got = mfa.align(todo)
        if got:
            for k in todo: json.dump(got.get(k), open(k, 'w'))
    return [json.load(open(k)) if os.path.exists(k) else None for k in keys]


def setting(d, ch, l, after):
    """-> (path, facts, notes, dry voice, singer) of a rendered song, or None."""
    v0 = role(l['who'])['voice']; k = D.key_of(l, v0)
    if not os.path.exists(f'{d}/{k}.json'): return None
    import songs
    m = json.load(open(f'{d}/{k}.json'))
    g = lambda x: VOICES[role(x['who'])['voice']]['g']
    S = songs.compose(f"{ch}/{l['id']}", l, g(l))
    if m.get('next') and after:
        N = songs.compose(f"{ch}/{after['id']}", after, g(after))
        S = songs.compose(f"{ch}/{l['id']}", l, g(l), room=N['lead'] * 60 / N['S']['bpm'] - N['notes'][0][0] + .13)
    o = S['S']; P = o.get('pulse', 1); off = m['spans'][0][0] - S['notes'][0][0]; notes = []
    for (t, n, p, ph, kind, w, wi), (b, *_) in zip(S['notes'], S['grid']):
        on = abs((b - S['lead']) / P - round((b - S['lead']) / P)) < 1e-3
        if kind == 3 and notes: notes[-1][1] += n; notes[-1][4].append((t + off, n, p)); continue
        notes.append([t + off, n, ph, wi, [(t + off, n, p)], on])
    if m.get('held'): notes[-1][1] -= .3
    # A line that runs into the next is over for the game before its last note is; the track keeps the whole note.
    end = max(m['dur'], notes[-1][0] + notes[-1][1])
    dry = master.fit(sf.read(f'{d}/{k}.dry.wav', dtype='float32')[0], int(end * master.SR))
    return f'{d}/{k}', m, notes, dry, None if o.get('notes') else m['parts'][0]['voice']


def song(ch, l, S, kbps, fine=None):
    k, m, notes, dry, who = S; late = DELAY / master.SR
    a, _ = sf.read(f'{k}.wav', dtype='float32')
    T = track.measure(dry, l['text'], emphasis(l, ch), notes=notes, late=late, E=heard(dry) if who else None, fine=fine)
    return packfile.mp3(a, master.SR, max(kbps, 40)), round(m['dur'], 2), T['env'], T['phones'], T['pitch'], 3 if m.get('held') else 1, *([[m['bpm'], round(m['beat'] + late, 3), round(m['next'] + late, 3) if m['next'] else 0, *([m['key']] if 'key' in m else [])]] if m.get('bpm') else [])


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('q'); ap.add_argument('src'); ap.add_argument('--only'); ap.add_argument('--kbps', type=int, default=32)
    ap.add_argument('--songs', default='/tmp/w/songs'); ap.add_argument('--jobs', type=int, default=4); ap.add_argument('--out', default=os.path.join(packfile.OUT, 'voice'))
    a = ap.parse_args(); os.makedirs(CACHE, exist_ok=True); lips.fetch(); track.fetch()
    G, refs = produce.gather(a.q, a.src, a.only); P = produce.picks()
    chosen = {}
    for ch, l, parts in G:
        got = []
        for i, (j, takes) in enumerate(parts):
            t = produce.choose(j, takes, P if i == 0 else None)
            if t and (i == 0 or t[2].get('cer', 1) < 0.3): got.append((j, t[0], t[1], {k: t[2].get(k) for k in ('ok', 'why', 'cer', 'mos', 'sim', 'feel', 'heard', 'said', 'dur')}))
            elif i == 0: break
        if got: chosen[(ch, l['id'])] = got
    report, total, secs, n, want = {}, 0, 0, 0, 0
    C = list(produce.chapters(a.src, a.only)); made, sung = {}, {}
    with Pool(a.jobs) as pool:
        todo = [(ch, l) for ch, L in C for l in L if not produce.sung(l) and (ch, l['id']) in chosen]
        for (ch, l), (data, dur, dry) in zip(todo, pool.map(spoken, [(a.q, ch, l, chosen[(ch, l['id'])], a.kbps) for ch, l in todo], chunksize=2)):
            made[(ch, l['id'])] = (data, dur, dry)
    for ch, L in C:
        for i, l in enumerate(L):
            if produce.sung(l):
                S = setting(a.songs, ch, l, L[i + 1] if i + 1 < len(L) and produce.sung(L[i + 1]) else None)
                if S: sung[(ch, l['id'])] = S
    items = {(ch, l['id']): (l['who'], made[(ch, l['id'])][2].astype(np.float32) / 32767, [P for *_, P in track.spoken(l['text'])]) for ch, l in todo}
    items.update({k: ('sung-' + S[4], S[3], [P for *_, P in track.lyrics(S[2])]) for k, S in sung.items() if S[4]})
    fine = dict(zip(items, finer(list(items.values()))))
    for ch, L in C:
        res, conf = {}, {}
        for l in L:
            k = (ch, l['id'])
            if k in sung: res[l['id']] = song(ch, l, sung[k], a.kbps, fine.get(k))
            if k not in made: continue
            data, dur, dry = made[k]; x = items[k][1]
            shape = role(l['who']).get('shape'); norm = refs[chosen[k][0][0]['voice']]['f0'] * 2 ** ((shape[0] if shape else 0) / 12)
            T = track.measure(x, l['text'], emphasis(l, ch), round(norm, 1), E=heard(x, dry), late=DELAY / master.SR, fine=fine.get(k)); conf[l['id']] = T['conf']
            res[l['id']] = (data, dur, T['env'], T['phones'], T['pitch'], 0)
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
            if (ch, l['id']) in chosen: report[f"{ch}/{l['id']}"] = dict(chosen[(ch, l['id'])][0][3], voice=chosen[(ch, l['id'])][0][0]['voice'], len=dur, conf=conf[l['id']])
            else: report[f"{ch}/{l['id']}"] = {'sung': True, 'len': dur}
        size = pk.write(path, {'ch': ch, 'clips': idx}); total += size
        print(f'{ch}: {len(idx)}/{len(L)} lines, {size / 1e6:.2f} MB', flush=True)
    rp = os.path.join(produce.CACHE, 'report.json'); old = json.load(open(rp)) if os.path.exists(rp) and a.only else {}
    json.dump({**old, **report}, open(rp, 'w'))
    print(f'{n}/{want} lines, {secs / 60:.1f} min, {total / 1e6:.1f} MB')
    if a.out == os.path.join(packfile.OUT, 'voice'):
        import manifest; manifest.write()


if __name__ == '__main__': main()
