# Performs queued voice lines with Fish Audio Drama 3 (drama3-small) and designs
# reference voices with Qwen3-TTS VoiceDesign, both through audio.cpp.
#
#   python perform.py QUEUE NAME
#
# QUEUE/ref/<voice>.wav + refs.json   one designed reference per performer
# QUEUE/jobs/<phase>.json             lists of jobs, taken in name order
#   {id, kind: 'cast', text, desc, seed}
#   {id, voice, want: [spellings], exp, words, aim: [dA, dD, dV, dRng], e: [emotions], hot,
#    takes: [{text, seed, opt, only: 'feel'|'fail', note, fix, prev}], min, floor, keep}
# QUEUE/out/<phase>/<id>.flac + .json the best take and every take's measurements
# Any number of workers may share a queue. QUEUE/STOP ends them; editing kit/*.py reloads them.
import os, sys, io, json, time, glob, math, random, shutil, hashlib, subprocess, traceback, zlib
import soundfile as sf, requests
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ears

Q, ME = sys.argv[1], sys.argv[2]
H = os.environ.get('STUDIO', '/tmp/studio'); W = f'{H}/w'; os.makedirs(W + '/ref', exist_ok=True)
T = int(os.environ.get('THREADS', os.cpu_count() or 4)); PORT = 8147; URL = f'http://127.0.0.1:{PORT}'
IDLE = float(os.environ.get('IDLE', 1800))
SESSION = {'moe_cpu_expert_layers': 40, 'moe_cpu_expert_mmap': True, 'fish_drama3.context_length': 1792, 'fish_drama3.codec_window_frames': 32,
           'fish_drama3.reuse_reference_prefill': True, 'fish_drama3.backbone_prefill_cache_mb': 64, 'fish_drama3.tower_prefill_cache_mb': 64}
srv = kind = None

def log(*a): print(time.strftime('%H:%M:%S'), *a, flush=True)
def put(p, b):
    t = f'{p}.{ME}.tmp'
    with open(t, 'wb') as f: f.write(b)
    os.replace(t, p)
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
        if pid > 1 and 'audiocpp_server' in open(f'/proc/{pid}/cmdline').read(): os.kill(pid, 9); time.sleep(3)
    except Exception: pass
    m = {'id': 'm', 'family': 'qwen3_tts', 'path': f'{H}/m/qwen.gguf', 'task': 'vdes', 'mode': 'offline'} if k == 'cast' else \
        {'id': 'm', 'family': 'fish_drama3', 'path': f'{H}/m/drama.gguf', 'task': 'clon', 'mode': 'offline', 'session_options': SESSION}
    json.dump({'host': '127.0.0.1', 'port': PORT, 'backend': 'cpu', 'threads': T, 'lazy_load': False, 'ui': False, 'models': [m]}, open(f'{W}/srv.json', 'w'))
    cmd = [f'{H}/acpp/audiocpp_server', '--config', f'{W}/srv.json', '--no-ui']
    if 'avx512' in open('/proc/cpuinfo').read(): cmd += ['--backend-impl', 'optimized_v1']
    srv = subprocess.Popen(cmd, stdout=open(f'{W}/srv.log', 'a'), stderr=subprocess.STDOUT); open(f'{W}/srv.pid', 'w').write(str(srv.pid))
    for _ in range(400):
        if srv.poll() is not None: raise RuntimeError('server died: ' + open(f'{W}/srv.log').read()[-600:])
        try:
            if requests.get(URL + '/health', timeout=2).ok: kind = k; return
        except requests.RequestException: pass
        time.sleep(1)
    raise RuntimeError('server did not start')

def gen(**b):
    r = requests.post(URL + '/v1/audio/speech', json={'model': 'm', 'response_format': 'wav', **b}, timeout=1200)
    if not r.ok: raise RuntimeError(r.text[:300])
    a, sr = sf.read(io.BytesIO(r.content), dtype='float32')
    return (a.mean(1) if a.ndim > 1 else a), sr

def save(phase, jid, audio, meta):
    d = f'{Q}/out/{phase}'; os.makedirs(d, exist_ok=True)
    if audio is not None:
        b = io.BytesIO(); sf.write(b, audio[0], audio[1], format='FLAC', subtype='PCM_16'); put(f'{d}/{jid}.flac', b.getvalue())
    put(f'{d}/{jid}.json', json.dumps(meta).encode())

REFS = {}
def ref(v):
    if v not in REFS:
        p = f'{W}/ref/{v}.wav'; shutil.copyfile(f'{Q}/ref/{v}.wav', p)
        x = ears.load(p); r = dict(json.load(open(f'{Q}/ref/refs.json'))[v], path=p, emb=ears.speaker(x))
        if 'A' not in r: r['A'], r['D'], r['V'] = ears.affect(x)
        if 'f0' not in r: r['f0'], r['rng'] = ears.pitch(x)
        REFS[v] = r
    return REFS[v]

SEEN = {}
def centre(r):
    """Where this performer's plain reading sits. The reference is only a first guess; takes heard since refine it."""
    a, d = 0.48 + 0.75 * (r['A'] - 0.48), 0.58 + 0.75 * (r['D'] - 0.58)
    seen = SEEN.get(r['path'], [])
    if seen:
        k = len(seen) / (len(seen) + 8)
        a += k * max(-0.15, min(0.15, sorted(x[0] for x in seen)[len(seen) // 2]))
        d += k * max(-0.15, min(0.15, sorted(x[1] for x in seen)[len(seen) // 2]))
    return a, d

def feel(o, j, r, learn=False):
    """How far a take lands from the directed feeling (0 is on target), less credit for the right emotion."""
    ta, td, tv, tr = j.get('aim', (0, 0, 0, 0))
    a0, d0 = centre(r)
    # a performer who is already lively or subdued has less room to move
    room = min(1.0, max(0.5, (0.85 - a0) / 0.4)) if ta > 0 else min(1.0, max(0.5, (a0 - 0.2) / 0.25))
    ta, td = ta * room, td * room
    da, dd, dv = o['A'] - a0, o['D'] - d0, o['V'] - 0.4  # the valence judge ignores whose voice it is
    if learn and o['speech'] > 2.5:
        SEEN.setdefault(r['path'], []).append((o['A'] - ta - (0.48 + 0.75 * (r['A'] - 0.48)), o['D'] - td - (0.58 + 0.75 * (r['D'] - 0.58))))
    def off(got, want):  # falling short costs more than going past
        e = (got - want) * (1 if want >= 0 else -1)
        return abs(e) * (0.5 if e > 0 and abs(want) > 0.05 else 1.4)
    miss = off(da, ta) + abs(dd - td) * 0.2 + off(dv, tv) * 0.4
    if o['speech'] > 1.6 and o['rng'] and r.get('rng'):
        want = min(r['rng'], 11) * 0.85 + tr
        miss += (abs(min(o['rng'], 20) - want) * 0.6 if tr < 0 else max(0, want - o['rng'])) * 0.01
    if o['speech'] < 1.6: miss *= 0.5
    miss -= 0.12 * min(1, sum(o['emo'].get(e, 0) for e in j.get('e', [])))
    o.update(da=round(da, 3), dv=round(dv, 3))
    return round(miss, 3)

def score(o, j, r, learn=False):
    sp, w = o['speech'], j['words']
    if sp < 0.15: o['miss'] = 9; return -99, False, 'silent'
    need = j.get('need', 0.6 if w <= 2 else 0.76 if w <= 4 else 0.87)
    ratio = (sp - o['idle']) / j['exp']
    tiny, hot = sp < 1.6, j.get('hot') or o['A'] > 0.72
    # both judges are harsher on short and on heated takes
    like = j.get('like', 0.0 if tiny else (0.3 if sp < 3 else 0.38 if sp < 4.5 else 0.46) - (0.1 if hot else 0))
    mos = j.get('mos', 0.0 if tiny else (2.4 if sp < 3 else 2.9 if sp < 4.5 else 3.2) - (0.6 if hot else 0))
    st = 12 * math.log2(o['f0'] / r['f0']) if o['f0'] and r.get('f0') else 0.0
    why = [n for n, bad in (('words', o['acc'] < need or o['lost'] > j.get('lost', 12)), ('length', not 0.5 <= ratio <= (3.2 if w <= 3 else 2.1)),
                            ('pause', o['gap'] > 5), ('voice', o['like'] < like or (not tiny and abs(st) > (15 if hot else 11))),
                            ('quality', o['mos'] < mos), ('cutoff', o.get('capped'))) if bad]
    o['miss'] = feel(o, j, r, learn); o['st'] = round(st, 1)
    s = 8 * min(o['acc'], 0.98) + 0.5 * min(o['mos'], 4.4) + (1.5 if tiny else 2.5) * min(o['like'], 0.8) - 5 * o['miss']
    s -= max(0, ratio - 1.5) * 2 + max(0, 0.65 - ratio) * 4 + max(0, o['gap'] - 1.4) * 0.4 + (3 if o.get('capped') else 0)
    s -= max(0, abs(st) - (10 if hot else 7)) * 0.1
    return round(s, 3), not why, ','.join(why)

def cast(phase, j):
    start('cast')
    a, sr = gen(input=j['text'], instruct=j['desc'], language='English', seed=j['seed'], max_tokens=400)
    save(phase, j['id'], (a, sr), ears.listen(ears.to16(a, sr), [j['text']]))

def trim(a, sr, o):
    if o.get('speech', 0) < 0.15: return a
    return a[max(0, int((o['t0'] - 0.1) * sr)):int((o['t1'] + 0.25) * sr)]

def clip(src):
    a, sr = sf.read(f'{Q}/out/{src}.flac', dtype='float32'); sf.write(f'{W}/prev.wav', a, sr, subtype='PCM_16'); return f'{W}/prev.wav'

def line(phase, j):
    start('drama'); r = ref(j['voice'])
    cap = int(min(800, (j['exp'] * 2.5 + 3) * 21.5)); takes, audio, said = [], {}, {}
    least = j.get('min', 1)
    best = lambda: max((x for x in takes if x['i'] in audio), key=lambda x: (x['ok'], x['score']), default=None)
    for i, t in enumerate(j['takes']):
        good = [x for x in takes if x['ok']]
        if good and i >= least and (min(x['miss'] for x in good) <= j.get('floor', 9) or i > least): break
        if t.get('only') == 'feel' and not good: continue
        if t.get('only') == 'fail' and good: continue
        opt = {'max_tokens': cap, 'text_chunk_size': 600, **t.get('opt', {})}; text = t['text']
        prev = None
        if t.get('prev'): prev = (clip(t['prev']['src']), t['prev']['text'])
        elif t.get('note') or t.get('fix'):  # direct a retake against the best one so far
            b = best()
            if b and (b['ok'] and t.get('note') or t.get('fix') and set(b['why'].split(',')) <= {'voice', 'quality'}):
                a, sr = audio[b['i']]; sf.write(f'{W}/prev.wav', a, sr, subtype='PCM_16')
                prev = (f'{W}/prev.wav', said[b['i']]); text = t['note'] if b['ok'] else t['fix']
        if prev: opt['previous_takes'] = json.dumps([{'text': prev[1], 'audio_path': prev[0]}])
        t0 = time.time()
        try: a, sr = gen(input=text, voice_ref=r['path'], reference_text=r['text'], seed=t['seed'], options=opt)
        except Exception as e:
            log('failed', j['id'], e); takes.append({'i': i, 'ok': False, 'score': -100, 'err': str(e)[:200]})
            if srv.poll() is not None: start('drama')
            continue
        o = ears.listen(ears.to16(a, sr), j['want'], r['emb']); o['capped'] = o['dur'] * 21.5 > cap - 4
        o['score'], o['ok'], o['why'] = score(o, j, r, i == 0); o['i'] = i; o['said'] = text; o['wall'] = round(time.time() - t0, 1)
        takes.append(o); audio[i] = (a, sr); said[i] = text
        log(j['id'], i, f"acc={o['acc']} like={o['like']} mos={o['mos']} miss={o['miss']} {o['speech']}/{j['exp']}s {o['why'] or 'ok'} in {o['wall']}s")
    b = best()
    if not b: return save(phase, j['id'], None, {'takes': takes, 'best': None})
    if j.get('keep'):
        for i, (a, sr) in audio.items(): save(phase, f"{j['id']}_t{i}", (trim(a, sr, takes[i]), sr), takes[i])
    a, sr = audio[b['i']]
    save(phase, j['id'], (trim(a, sr, b), sr), {'takes': takes, 'best': b['i'], 'w': ME, **{k: j[k] for k in ('ch', 'key', 'cast', 'who', 'mood', 'voice') if k in j}})

def stamp():
    try: return hashlib.sha1(b''.join(open(f, 'rb').read() for f in sorted(glob.glob(f'{Q}/kit/*.py')))).hexdigest()
    except Exception: return None

def peers():
    out = {}
    for f in glob.glob(f'{Q}/status/*.json'):
        try:
            s = json.load(open(f))
            if time.time() - s['t'] < 1200 and s.get('phase') not in ('setup', 'stopped'): out[os.path.basename(f)[:-5]] = s
        except Exception: pass
    out.setdefault(ME, {})
    return out

def main():
    for d in ('status', 'out', 'jobs'): os.makedirs(f'{Q}/{d}', exist_ok=True)
    st = stamp(); idle = done = 0; failed = set(); status(phase='ready')
    while not os.path.exists(f'{Q}/STOP'):
        did = False; P = peers(); names = sorted(P); me, n = names.index(ME), len(names)
        busy = {(s.get('phase'), s.get('job')) for k, s in P.items() if k != ME}
        for pf in sorted(glob.glob(f'{Q}/jobs/*.json')):
            phase = os.path.basename(pf)[:-5]
            try: jobs = json.load(open(pf))
            except Exception: continue
            d = f'{Q}/out/{phase}'; have = set(os.listdir(d)) if os.path.isdir(d) else set()
            todo = [j for j in jobs if j['id'] + '.json' not in have and (phase, j['id']) not in failed and (phase, j['id']) not in busy]
            if not todo: continue
            g = lambda j: zlib.crc32(str(j.get('g', j['id'])).encode()) % n
            mine = [j for j in todo if g(j) == me]
            for j in (mine or todo[::-1][me % 3:] or todo):
                if os.path.exists(f"{d}/{j['id']}.json"): continue
                if stamp() not in (None, st): halt(); sys.exit(3)
                status(phase=phase, job=j['id'], done=done, left=len(todo))
                if not mine:
                    time.sleep(1 + random.random())
                    if any(k < ME and (s.get('phase'), s.get('job')) == (phase, j['id']) for k, s in peers().items()): continue
                try: (cast if j.get('kind') == 'cast' else line)(phase, j); done += 1
                except Exception:
                    traceback.print_exc(); failed.add((phase, j['id']))
                    if len(failed) > 6: status(err=traceback.format_exc()[-600:]); halt(); sys.exit(4)
                did = True
                break
            if did: break
        if did: idle = 0; continue
        if stamp() not in (None, st): halt(); sys.exit(3)
        status(phase='idle', done=done); idle += 15; time.sleep(15)
        if idle > IDLE: break
    halt(); status(phase='stopped', done=done)

if __name__ == '__main__':
    try: main()
    finally: halt()
