"""Records queued lines with Fish Audio Drama 3 and keeps the best take of each.

  python studio.py QUEUE WORKER WORKERS

QUEUE/refs/<voice>.wav with refs.json {voice: {text, aro, val, f0}}.
QUEUE/jobs/<phase>.json lists jobs; phases run in name order.
  casting: {id, w, kind: 'cast', text, design, seed}
  line:    {id, w, voice, want: [spellings], exp, words, feel: {aro, val, emo, avoid, live},
            takes: [{text, seed, opt, hot}], min, miss}
Takes land in QUEUE/out/<phase>/<id>_<n>.flac with their measurements in <id>.json.
Recording stops once `min` takes exist and one is good and misses the feeling by
no more than `miss`.
A STOP file in QUEUE ends every worker; changing a script in QUEUE/kit reloads it.
QUEUE/ROSTER, if present, lists the workers to keep; the others finish their line and leave.
"""
import glob, hashlib, io, json, math, os, shutil, subprocess, sys, time, traceback, urllib.error, urllib.request
import soundfile as sf
import listen as L

Q, ME, N = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
H = os.environ.get('STUDIO', '/tmp/studio'); W = f'{H}/w'; os.makedirs(W + '/refs', exist_ok=True)
URL = 'http://127.0.0.1:8131'
IDLE = float(os.environ.get('STUDIO_IDLE', 1200))
SESSION = {'moe_cpu_expert_layers': 40, 'moe_cpu_expert_mmap': True, 'fish_drama3.context_length': 1536, 'fish_drama3.codec_window_frames': 32,
           'fish_drama3.reuse_reference_prefill': True, 'fish_drama3.reuse_prefill': True,
           'fish_drama3.backbone_prefill_cache_mb': 64, 'fish_drama3.tower_prefill_cache_mb': 64}
srv = kind = None


def log(*a): print(time.strftime('%H:%M:%S'), *a, flush=True)


def put(path, data):
    tmp = f'{path}.{ME}.tmp'
    with open(tmp, 'wb') as f: f.write(data)
    os.replace(tmp, path)


def status(**k):
    try: put(f'{Q}/status/{ME}.json', json.dumps({'t': int(time.time()), **k}).encode())
    except Exception: pass


def halt():
    global srv, kind
    if srv:
        srv.terminate()
        try: srv.wait(20)
        except Exception: srv.kill(); srv.wait()
    srv = kind = None


def start(k):
    global srv, kind
    if kind == k and srv and srv.poll() is None: return
    halt()
    try:
        pid = int(open(f'{W}/srv.pid').read())
        if 'audiocpp_server' in open(f'/proc/{pid}/cmdline').read(): os.kill(pid, 9); time.sleep(3)
    except Exception: pass
    if k == 'cast': m = {'id': 'm', 'family': 'qwen3_tts', 'path': f'{H}/m/qwen.gguf', 'task': 'vdes', 'mode': 'offline'}
    else: m = {'id': 'm', 'family': 'fish_drama3', 'path': f'{H}/m/drama.gguf', 'task': 'clon', 'mode': 'offline', 'session_options': SESSION}
    json.dump({'host': '127.0.0.1', 'port': 8131, 'backend': 'cpu', 'threads': os.cpu_count(), 'lazy_load': False, 'ui': False, 'models': [m]}, open(f'{W}/srv.json', 'w'))
    cmd = [f'{H}/acpp/audiocpp_server', '--config', f'{W}/srv.json', '--no-ui']
    if 'avx512' in open('/proc/cpuinfo').read(): cmd += ['--backend-impl', 'optimized_v1']
    srv = subprocess.Popen(cmd, stdout=open(f'{W}/srv.log', 'a'), stderr=subprocess.STDOUT); open(f'{W}/srv.pid', 'w').write(str(srv.pid))
    for _ in range(400):
        if srv.poll() is not None: raise RuntimeError('server died: ' + open(f'{W}/srv.log').read()[-600:])
        try: urllib.request.urlopen(URL + '/health', timeout=2); kind = k; return
        except Exception: time.sleep(1)
    raise RuntimeError('server did not start')


def gen(body):
    r = urllib.request.Request(URL + '/v1/audio/speech', json.dumps({'model': 'm', 'response_format': 'wav', **body}).encode(), {'Content-Type': 'application/json'})
    try: data = urllib.request.urlopen(r, timeout=900).read()
    except urllib.error.HTTPError as e: raise RuntimeError(e.read().decode()[:300])
    a, sr = sf.read(io.BytesIO(data), dtype='float32')
    return (a.mean(1) if a.ndim > 1 else a), sr


REFS = {}
def ref(v):
    if v not in REFS:
        p = f'{W}/refs/{v}.wav'; shutil.copyfile(f'{Q}/refs/{v}.wav', p)
        REFS[v] = dict(json.load(open(f'{Q}/refs/refs.json'))[v], path=p, vp=L.voiceprint(L.load(p)))
    return REFS[v]


def save(phase, jid, audio, meta):
    d = f'{Q}/out/{phase}'; os.makedirs(d, exist_ok=True)
    if audio is not None:
        b = io.BytesIO(); sf.write(b, audio[0], audio[1], format='FLAC', subtype='PCM_16'); put(f'{d}/{jid}.flac', b.getvalue())
    put(f'{d}/{jid}.json', json.dumps(meta).encode())


def miss(o, f, r):
    """How far a take sits from the intended arousal and valence. Falling
    short costs more than going too far."""
    def off(k, rest):
        e, way = o[k] - f[k], f[k] - rest
        if abs(way) < 0.05: return 0.5 * max(0, abs(e) - 0.06)
        return abs(e) * (0.4 if e * way > 0 else 1.0)
    return min(1.2, off('aro', r.get('aro', 0.5)) * 4) + 0.3 * min(1.0, off('val', r.get('val', 0.45)) * 3)


def feeling(o, f, r):
    """How well a take lands on the intended feeling, about -2..1."""
    if not f: return 0.0
    s = -miss(o, f, r)
    s += 0.6 * min(1, sum(o['emo'].get(e, 0) for e in f.get('emo', [])))
    s -= 0.4 * min(1, sum(o['emo'].get(e, 0) for e in f.get('avoid', [])))
    if f.get('live'): s += 0.3 * min(o['rng'], 12) / 12
    return s


def score(o, j, r):
    sp, w = o['speech'], j['words']
    if sp < 0.15: return -99, False, 'silent'
    need = j.get('need', 0.6 if w <= 2 else 0.75 if w <= 4 else 0.84 if w <= 8 else 0.88)
    ratio = (sp - o['idle']) / j['exp']
    tiny, hot = sp < 1.6, j.get('hot')
    simmin = j.get('simmin', 0.0 if tiny else 0.36 if sp < 3 or hot else 0.45)
    mosmin = j.get('mosmin', 0.0 if tiny else 2.4 if sp < 3 or hot else 3.1)
    if tiny: simmin = mosmin = 0.0
    longest = 3.2 if w <= 3 else 2.3 if w <= 6 else 2.0
    why = [n for n, bad in (('words', o['acc'] < need or o['lost'] > j.get('lost', 14)), ('length', not 0.55 <= ratio <= longest),
                            ('pause', o['gap'] > 3.5), ('voice', o['sim'] < simmin), ('quality', o['mos'] < mosmin), ('cutoff', o.get('capped'))) if bad]
    f = j.get('feel')
    o['feel'] = round(feeling(o, f, r), 3)
    # a clearly recognized emotion excuses some distance
    o['miss'] = round(miss(o, f, r) * (1 - 0.6 * min(1, sum(o['emo'].get(e, 0) for e in f.get('emo', [])))), 3) if f else 0
    s = 6 * o['acc'] + 0.5 * min(o['mos'], 4.4) + 2.5 * min(o['sim'], 0.8) + 1.3 * o['feel']
    s -= max(0, ratio - 1.5) * 2 + max(0, 0.7 - ratio) * 4 + max(0, o['gap'] - 1.2) * 0.5 + (3 if o.get('capped') else 0)
    s -= max(0, o['aro'] - (0.93 if hot else 0.86)) * 6
    if o['f0'] and r.get('f0') and not hot: s -= 0.1 * max(0, abs(12 * math.log2(o['f0'] / r['f0'])) - 7)
    return round(s, 3), not why, ','.join(why)


def cast(phase, j):
    start('cast')
    a, sr = gen({'input': j['text'], 'instruct': j['design'], 'language': 'English', 'seed': j['seed'], 'max_tokens': 400})
    save(phase, j['id'], (a, sr), L.listen(L.to16(a, sr), [j['text']], keep=True))


SEEN = {}


def settle(j):
    """Moves a job's targets from the reference clip's resting point toward
    where this voice has actually been sitting."""
    r = ref(j['voice']); f = j.get('feel'); seen = SEEN.get(j['voice'], [])
    if not f or not seen: return j, r
    w = min(1, len(seen) / 6); b = dict(r); f = dict(f)
    for k, n in (('aro', 0), ('val', 1)):
        d = w * (sorted(s[n] for s in seen)[len(seen) // 2] - r[k]); d = max(-0.2, min(0.2, d))
        b[k] = r[k] + d; f[k] = f[k] + d
    return dict(j, feel=f), b


def line(phase, j):
    start('drama'); j, r = settle(j)
    cap = int(min(800, (j['exp'] * 2.2 + 2.5) * 21.5)); takes, audio = [], {}
    for i, t in enumerate(j['takes']):
        good = [x for x in takes if x['ok']]
        least = j.get('min', 1)
        if good and i >= least and (min(x['miss'] for x in good) <= j.get('miss', 9) or i > least): break
        t0 = time.time(); text = t['text']
        if i and 'aro' in takes[i - 1] and j.get('feel'):  # answer what went wrong with the take before
            prev = takes[i - 1]; over = prev['aro'] - j['feel']['aro']
            way = 1 if j['feel']['aro'] >= r['aro'] else -1
            if 'hot' in t and (over * way > 0.12 or 'quality' in prev['why'] or 'voice' in prev['why']): text = t['hot']
        try: a, sr = gen({'input': text, 'voice_ref': r['path'], 'reference_text': r['text'], 'seed': t['seed'],
                          'options': {'max_tokens': cap, 'text_chunk_size': 900, **t.get('opt', {})}})
        except Exception as e:
            log('failed', j['id'], e); takes.append({'i': i, 'ok': False, 'score': -100, 'err': str(e)[:200]})
            if srv.poll() is not None or 'server_busy' in str(e) or 'timed out' in str(e): halt(); start('drama')
            continue
        o = L.listen(L.to16(a, sr), j['want'], r['vp'], keep=j.get('vp', False))
        o['capped'] = o['dur'] * 21.5 > cap - 4; o.setdefault('feel', -9); o.setdefault('miss', 9)
        o['score'], o['ok'], o['why'] = score(o, j, r); o['i'] = i; o['wall'] = round(time.time() - t0, 1)
        if text != t['text']: o['said'] = text
        takes.append(o); audio[i] = (a, sr)
        if o['ok'] and o['speech'] > 2 and j.get('feel') and not j.get('hot'):
            SEEN.setdefault(j['voice'], []).append((o['aro'] - 0.7 * (j['feel']['aro'] - r['aro']), o['val'] - 0.5 * (j['feel']['val'] - r['val'])))
        log(j['id'], i, f"acc={o['acc']} sim={o['sim']} mos={o['mos']} feel={o['feel']} {o['speech']}/{j['exp']}s {o['why'] or 'ok'} in {o['wall']}s")
    if not audio: raise RuntimeError(f"no take of {j['id']}: {takes[-1].get('err')}")
    b = max((x for x in takes if x['i'] in audio), key=lambda x: (x['ok'], x['score']))
    d = f'{Q}/out/{phase}'; os.makedirs(d, exist_ok=True)
    for i, (a, sr) in audio.items():
        o = takes[i]
        if o['ok'] or i == b['i'] or j.get('keepall'):  # every usable take is kept for a later choice
            a = a[int(max(0, o['t0'] - 0.1) * sr):int((o['t1'] + 0.3) * sr)]
            buf = io.BytesIO(); sf.write(buf, a, sr, format='FLAC', subtype='PCM_16'); put(f"{d}/{j['id']}_{i}.flac", buf.getvalue()); o['kept'] = 1
        else: o.pop('vp', None)
    save(phase, j['id'], None, {'takes': takes, 'best': b['i'], 'w': ME})


def stamp():
    try: return hashlib.sha1(b''.join(open(f, 'rb').read() for f in sorted(glob.glob(f'{Q}/kit/*.py')))).hexdigest()
    except Exception: return None


def main():
    os.makedirs(f'{Q}/status', exist_ok=True)
    st = stamp(); idle = done = 0; failed = set(); seen = set()
    can_cast = os.path.exists(f'{H}/m/qwen.gguf')
    while not os.path.exists(f'{Q}/STOP'):
        did = False
        try: n = int(open(f'{Q}/WORKERS').read())
        except Exception: n = N
        me = ME
        if os.path.exists(f'{Q}/ROSTER'):
            try: keep = [int(x) for x in open(f'{Q}/ROSTER').read().split()]
            except Exception: keep = []
            if keep and ME not in keep: break
            if keep: me, n = keep.index(ME), len(keep)
        for pf in sorted(glob.glob(f'{Q}/jobs/*.json')):
            phase = os.path.basename(pf)[:-5]; seen.add(phase)
            try: jobs = json.load(open(pf))
            except Exception: continue
            d = f'{Q}/out/{phase}'; have = set(os.listdir(d)) if os.path.isdir(d) else set()
            todo = [j for j in jobs if j['id'] + '.json' not in have and (phase, j['id']) not in failed and (can_cast or j.get('kind') != 'cast')]
            mine = [j for j in todo if j['w'] % n == me]; order = mine
            if not mine and todo:  # help the busiest worker from the far end of its share
                load = {}
                for j in todo: load[j['w'] % n] = load.get(j['w'] % n, 0) + 1
                busy = sorted((w for w in load if load[w] > 1), key=lambda w: -load[w])
                if busy: order = [j for j in todo if j['w'] % n == busy[me % min(3, len(busy))]][::-1]
            for j in order:
                if os.path.exists(f"{d}/{j['id']}.json"): continue
                if os.path.exists(f'{Q}/STOP'): break
                if os.path.exists(f'{Q}/ROSTER') and str(ME) not in open(f'{Q}/ROSTER').read().split(): break
                if stamp() not in (None, st): halt(); sys.exit(3)
                status(phase=phase, job=j['id'], done=done, left=len(mine))
                try: (cast if j.get('kind') == 'cast' else line)(phase, j); done += 1
                except Exception:
                    traceback.print_exc(); failed.add((phase, j['id']))
                    if len(failed) > 6: status(err=traceback.format_exc()[-600:]); halt(); sys.exit(4)
                did = True
                if not mine: break
                if any(os.path.basename(f)[:-5] < phase and os.path.basename(f)[:-5] not in seen for f in glob.glob(f'{Q}/jobs/*.json')): break
            if did: break
        if did: idle = 0; continue
        if stamp() not in (None, st): halt(); sys.exit(3)
        status(phase='idle', done=done); idle += 10; time.sleep(10)
        if idle > IDLE: break
    halt(); status(phase='stopped', done=done)


if __name__ == '__main__': main()
