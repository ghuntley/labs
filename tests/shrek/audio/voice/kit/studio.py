#!/usr/bin/env python3
"""Records queued voice jobs with Fish Audio Drama 3. Any number of machines may share one queue.

  studio.py QUEUE NAME [KIT]        (setup.sh QUEUE NAME installs everything and runs this)

QUEUE/jobs/<phase>.json      a list of jobs; phases run in name order
QUEUE/refs/<voice>.flac      the designed reference of each voice, with refs.json {voice: {text, f0, spk, attr, ...}}
QUEUE/out/<phase>/<id>.zip   meta.json, takes.flac (every take end to end) and emb.npy
QUEUE/tune.json              optional overrides for the judge and, under "engine", for the batch engine
QUEUE/STOP                   ends every worker; QUEUE/STOP.<name> ends one. Editing the scripts in KIT reloads them.

A job is {id, voice, want, exp, cap, words, prof, takes: [{text, seed, opt, if}], min, ...}; see judge.py.
With $HV_HOME/d3srv, a build of audio.cpp that performs many takes side by side on an AMX CPU, takes are
recorded in batches: each round performs, decodes and then judges in a process of its own, so only one stage
holds memory. Without it, stock audio.cpp performs one take at a time.
"""
import glob, hashlib, io, json, os, pickle, signal, subprocess, sys, threading, time, traceback, urllib.error, urllib.request, zipfile, zlib
import numpy as np, soundfile as sf

H = os.environ.get('HV_HOME', '/tmp/hv'); W = H + '/work'; B = H + '/b-shrek'
PORT = int(os.environ.get('HV_PORT', 8141)); URL = f'http://127.0.0.1:{PORT}'
IDLE = float(os.environ.get('HV_IDLE', 3600)); STALE = 300
FPS = 44100 / 2048
KEEP = 24000
GAP = 2400
BATCH = os.path.exists(H + '/d3srv') and os.path.exists(H + '/m/v2.gguf') and not os.environ.get('HV_STOCK')
CFG = {'lanes': 20, 'cap': 1280, 'refill': 4, 'temp': 1.0, 'top_p': 0.9, 'top_k': 4097, 'batch': 420}
SESSION = {'moe_cpu_expert_layers': 40, 'moe_cpu_expert_mmap': True, 'fish_drama3.context_length': 1536, 'fish_drama3.codec_window_frames': 32,
           'fish_drama3.reuse_reference_prefill': True, 'fish_drama3.reuse_prefill': True, 'fish_drama3.reference_cache_slots': 16,
           'fish_drama3.backbone_prefill_cache_mb': 64, 'fish_drama3.tower_prefill_cache_mb': 64, 'fish_drama3.reference_cache_dir': W + '/cache'}


def log(*a): print(time.strftime('%H:%M:%S'), *a, flush=True)


def put(path, data):
    for i in range(8):
        try:
            tmp = f'{path}.{os.getpid()}.tmp'
            with open(tmp, 'wb') as f: f.write(data)
            os.replace(tmp, path); return
        except OSError:
            if i == 7: raise
            time.sleep(3 * (i + 1))


def ls(d):
    try: return set(os.listdir(d))
    except OSError: return set()


# ------------------------------------------------------------------ storage
def save(path, meta, takes=(), embs=(), sr=KEEP):
    b = io.BytesIO()
    with zipfile.ZipFile(b, 'w') as z:
        if len(takes):
            at, parts = 0, []
            for m, x in zip(meta['takes'], takes):
                m['at'], m['n'] = at, len(x); parts += [x, np.zeros(GAP, np.float32)]; at += len(x) + GAP
            f = io.BytesIO(); sf.write(f, np.clip(np.concatenate(parts), -1, 1), sr, format='FLAC', subtype='PCM_16'); z.writestr('takes.flac', f.getvalue())
            f = io.BytesIO(); np.save(f, np.asarray(embs, np.float16)); z.writestr('emb.npy', f.getvalue())
        meta['sr'] = sr
        z.writestr('meta.json', json.dumps(meta, separators=(',', ':')))
    put(path, b.getvalue())


def read(path, audio=True):
    """-> meta, [audio of each take], embeddings"""
    with zipfile.ZipFile(io.BytesIO(open(path, 'rb').read())) as z:
        meta = json.loads(z.read('meta.json')); names = z.namelist(); takes, emb = [], None
        if 'emb.npy' in names: emb = np.load(io.BytesIO(z.read('emb.npy'))).astype(np.float32)
        if audio and 'takes.flac' in names:
            x, _ = sf.read(io.BytesIO(z.read('takes.flac')), dtype='float32')
            takes = [x[m['at']:m['at'] + m['n']] for m in meta['takes']]
    return meta, takes, emb


# ------------------------------------------------------------------ stock model server
_srv = None


def alive():
    try: urllib.request.urlopen(URL + '/health', timeout=3); return True
    except Exception: return False


def running():
    try: return json.load(open(W + '/srv.json'))['models'][0]['family'] if alive() else None
    except Exception: return None


def stop():
    global _srv
    try:
        pid = int(open(W + '/srv.pid').read())
        if pid > 1 and b'audiocpp_server' in open(f'/proc/{pid}/cmdline', 'rb').read():
            os.kill(pid, signal.SIGTERM)
            for _ in range(40):
                if (_srv and _srv.poll() is not None) or not os.path.exists(f'/proc/{pid}'): break
                time.sleep(0.5)
            else: os.kill(pid, signal.SIGKILL); time.sleep(2)
    except (OSError, ValueError): pass
    _srv = None


def start(kind):
    global _srv
    fam = {'drama': 'fish_drama3', 'cast': 'qwen3_tts'}[kind]
    if running() == fam: return
    stop(); os.makedirs(W + '/cache', exist_ok=True)
    m = {'id': 'm', 'family': fam, 'path': f'{H}/m/drama.gguf', 'task': 'clon', 'mode': 'offline', 'session_options': SESSION} if kind == 'drama' else \
        {'id': 'm', 'family': fam, 'path': f'{H}/m/qwen.gguf', 'task': 'vdes', 'mode': 'offline'}
    json.dump({'host': '127.0.0.1', 'port': PORT, 'backend': 'cpu', 'threads': os.cpu_count(), 'lazy_load': False, 'ui': False, 'models': [m]}, open(W + '/srv.json', 'w'))
    cmd = [H + '/acpp/audiocpp_server', '--config', W + '/srv.json', '--no-ui', '--peak-policy', 'lookahead']
    if 'avx512f' in open('/proc/cpuinfo').read(): cmd += ['--backend-impl', 'optimized_v1']
    _srv = subprocess.Popen(cmd, stdout=open(W + '/srv.log', 'a'), stderr=subprocess.STDOUT, start_new_session=True)
    open(W + '/srv.pid', 'w').write(str(_srv.pid))
    for _ in range(600):
        if _srv.poll() is not None: raise RuntimeError('server died: ' + open(W + '/srv.log').read()[-800:])
        if alive(): return
        time.sleep(1)
    raise RuntimeError('server did not start')


def gen(**body):
    r = urllib.request.Request(URL + '/v1/audio/speech', json.dumps({'model': 'm', 'response_format': 'wav', **body}).encode(), {'Content-Type': 'application/json'})
    try: data = urllib.request.urlopen(r, timeout=900).read()
    except urllib.error.HTTPError as e: raise RuntimeError(f'{e.code} {e.read().decode(errors="replace")[:300]}')
    x, sr = sf.read(io.BytesIO(data), dtype='float32')
    return (x.mean(1) if x.ndim > 1 else x), sr


# ------------------------------------------------------------------ batch engine
class Engine:
    def __init__(s):
        s.p = s.mode = None
        for d in ('refs', 'snap', 'takes'): os.makedirs(f'{B}/{d}', exist_ok=True)
        s.stop()

    def stop(s):
        if s.p: s.p.kill(); s.p.wait()
        s.p = s.mode = None
        try:
            pid = int(open(f'{B}/srv.pid').read())
            if pid > 1 and b'd3srv' in open(f'/proc/{pid}/cmdline', 'rb').read(): os.kill(pid, signal.SIGKILL); time.sleep(2)
        except (OSError, ValueError): pass

    def tail(s): return open(f'{B}/srv.log', errors='replace').read()[-700:]

    def start(s, mode):
        if s.mode == mode and s.p and s.p.poll() is None: return
        s.stop()
        S = {'moe_cpu_expert_layers': 40, 'moe_cpu_expert_mmap': True, 'fish_drama3.context_length': 256, 'fish_drama3.codec_window_frames': 32,
             'fish_drama3.backbone_prefill_cache_mb': 0, 'fish_drama3.tower_prefill_cache_mb': 0}
        json.dump({'host': '127.0.0.1', 'port': 8143, 'backend': 'cpu', 'threads': os.cpu_count(), 'lazy_load': False, 'ui': False,
                   'models': [{'id': 'm', 'family': 'fish_drama3', 'path': f'{H}/m/v2.gguf', 'task': 'tts', 'mode': 'offline', 'session_options': S}]}, open(f'{B}/srv.json', 'w'))
        env = dict(os.environ, D3_LANES='1', GGML_AMX_Q8_ROWS='0', AUDIOCPP_AMX_STORES='drama3_backbone.weights,drama3.tower', MALLOC_ARENA_MAX='2')
        env['D3_NOCODEC' if mode == 'gen' else 'D3_DECODE'] = '1'
        s.p = subprocess.Popen([f'{H}/d3srv', '--config', f'{B}/srv.json', '--no-ui', '--backend-impl', 'optimized_v1'], stdout=open(f'{B}/srv.log', 'w'), stderr=subprocess.STDOUT, env=env)
        open(f'{B}/srv.pid', 'w').write(str(s.p.pid))
        for _ in range(400):
            if s.p.poll() is not None: raise RuntimeError('engine died: ' + s.tail())
            try: urllib.request.urlopen('http://127.0.0.1:8143/health', timeout=2); s.mode = mode; return
            except Exception: time.sleep(1)
        raise RuntimeError('engine did not start')

    def call(s, mode, job):
        s.start(mode); json.dump({'log': f'{B}/gen.log', **job}, open(f'{B}/job.json', 'w'))
        r = urllib.request.Request('http://127.0.0.1:8143/v1/audio/speech', json.dumps({'model': 'm', 'response_format': 'wav', 'input': f'LANES {B}/job.json'}).encode(), {'Content-Type': 'application/json'})
        try: urllib.request.urlopen(r, timeout=30000).read()
        except urllib.error.HTTPError as e: raise RuntimeError(e.read().decode(errors='replace')[:500])
        except Exception as e: raise RuntimeError(f'{e}: {s.tail()}')


# ------------------------------------------------------------------ judging
def assess(x, sr, j, ref, i, text, wall, limit, tune):
    """-> (measurements, embedding, trimmed audio at KEEP)"""
    import ears, judge, soxr
    a, b, _ = ears.bounds(x, sr, rel=45, floor=-68)
    cut = bool(limit) and (len(x) - b) / sr < 0.8
    if b > a: x = x[max(0, a - sr // 10):b + sr // 4]
    r, e = ears.measure(x, sr, j['want'], ref.get('f0', 0))
    r.update(i=i, said=text, wall=round(wall, 1), cut=cut)
    judge.rate(j, r, e, ref, tune)
    log(j['id'], j['voice'], i, f"{r['why'] or 'ok'} s{r['score']:.1f} cer{r.get('cer', 1):.2f} sim{r.get('sim', 0):.2f} mos{r.get('mos', 0):.1f} feel{r.get('feel', 0):+.2f} "
        f"A{r.get('A', 0):.2f} st{r.get('dst', 0):+.0f} {r['dur']:.1f}/{j['exp']:.1f}s | {text}" + (f" => {r.get('heard')}" if r.get('cer', 1) > 0.06 else ''))
    return r, e, np.clip(soxr.resample(x, sr, KEEP), -1, 1).astype(np.float32)


def silent(i, text, err=''):
    return {'i': i, 'said': text, 'dur': 0.0, 'silent': True, 'wall': 0.0, 'err': err, 'score': -99.0, 'ok': False, 'why': 'silent', 'fit': -9.0, 'feel': -9.0, 'sim': 0.0}


def hear(path):
    import judge
    R = pickle.load(open(path, 'rb'))
    for e in R['items']:
        p = e['path']
        if os.path.exists(p + '.pkl'): continue
        j = R['jobs'][e['job']]; ref = R['refs'][j['voice']]
        if not os.path.exists(p + '.wav'): o, v = silent(e['i'], e['text'], e.get('err', '')), np.zeros(960, np.float32)
        else:
            x, sr = sf.read(p + '.wav', dtype='float32')
            o, v, y = assess(x.mean(1) if x.ndim > 1 else x, sr, j, ref, e['i'], e['text'], e['wall'], e['limit'], R['tune'])
            sf.write(p + '.flac', y, KEEP, format='FLAC', subtype='PCM_16')
        pickle.dump((o, v), open(p + '.tmp', 'wb')); os.replace(p + '.tmp', p + '.pkl')
    # Judge feeling against how each voice sounds in performance, learned from the takes heard so far.
    sp = os.path.join(os.path.dirname(path), 'seen.pkl')
    seen = pickle.load(open(sp, 'rb')) if os.path.exists(sp) else {}
    got = [(e, *pickle.load(open(e['path'] + '.pkl', 'rb'))) for e in R['items']]
    for e, o, v in got: judge.observe(seen, R['jobs'][e['job']], o, v)
    pickle.dump(seen, open(sp, 'wb'))
    refs = judge.settle(R['refs'], seen)
    for e, o, v in got:
        j = R['jobs'][e['job']]; judge.rate(j, o, v, refs[j['voice']], R['tune'])
        pickle.dump((o, v), open(e['path'] + '.pkl', 'wb'))


# ------------------------------------------------------------------ worker
cost = lambda j: j['exp'] * j.get('min', 1)


class Studio:
    def __init__(s, q, name, kit=None):
        s.q, s.name, s.kit = q, name, kit or os.path.dirname(os.path.abspath(__file__))
        s.done, s.cache, s.cur, s.open = 0, {}, {}, {}
        os.makedirs(W + '/refs', exist_ok=True); os.makedirs(q + '/status', exist_ok=True)
        s.eng = Engine() if BATCH else None
        s.state = f'{B}/state.pkl'; s.temper = {}
        if BATCH and os.path.exists(s.state):
            S = pickle.load(open(s.state, 'rb'))
            if S.get('q') == q: s.open = S['open']; s.temper = S.get('temper', {})

    def keep(s):
        pickle.dump({'q': s.q, 'open': s.open, 'temper': s.temper}, open(s.state + '.tmp', 'wb')); os.replace(s.state + '.tmp', s.state)

    def load(s, f, default=None):
        try:
            m = os.path.getmtime(f)
            if s.cache.get(f, (None,))[0] != m: s.cache[f] = (m, json.load(open(f)))
            return s.cache[f][1]
        except (OSError, ValueError): return default

    def status(s, **k):
        if k: s.cur = k
        try: put(f'{s.q}/status/{s.name}.json', json.dumps({'t': int(time.time()), 'done': s.done, **s.cur}).encode())
        except OSError: pass

    def say(s, step, **k): s.status(phase=next(iter(s.open), ('idle',))[0], step=step, held=[i for _, i in s.open], **k)

    def beat(s):
        while True:
            time.sleep(40)
            if s.cur.get('phase') in (None, 'stopped', 'error'): continue
            try:
                if s.eng and s.eng.mode == 'gen':
                    t = [l for l in s.eng.tail().splitlines() if l.startswith('[lanes]')]
                    if t: s.cur['at'] = t[-1]
            except OSError: pass
            s.status()

    def stamp(s):
        try: return hashlib.sha1(b''.join(open(f, 'rb').read() for f in sorted(glob.glob(s.kit + '/*.py') + glob.glob(s.kit + '/*.json')))).hexdigest()
        except OSError: return None

    def peers(s):
        live = {}
        for f in glob.glob(s.q + '/status/*.json'):
            try:
                st = json.load(open(f))
                if time.time() - st['t'] < STALE and st.get('phase') not in ('stopped', 'error', 'installing', 'failed'): live[os.path.basename(f)[:-5]] = st
            except (OSError, ValueError, KeyError): pass
        live.setdefault(s.name, {})
        return live

    def claim(s, budget, refs):
        live = s.peers(); names = sorted(live); me, n = names.index(s.name), len(names)
        held = {i for k, p in live.items() if k != s.name for i in p.get('held', [])}
        got, spare = [], []
        for f in sorted(glob.glob(s.q + '/jobs/*.json')):
            ph = os.path.basename(f)[:-5]; have = ls(f'{s.q}/out/{ph}')
            todo = [j for j in s.load(f, []) if j['id'] + '.zip' not in have and j['id'] not in held and (ph, j['id']) not in s.open and j['voice'] in refs]
            mine = [j for j in todo if zlib.crc32(str(j.get('grp', j['id'])).encode()) % n == me]
            if not mine and todo and not spare: spare = [(ph, j) for j in todo[::-1]]
            for j in mine:
                if budget <= 0: break
                got.append((ph, j)); budget -= cost(j)
            if budget <= 0: break
        for ph, j in ([] if got else spare):
            if budget <= 0: break
            got.append((ph, j)); budget -= cost(j)
        return got

    def refkey(s, v, r): return f"{v}-{r.get('h', r.get('id', '0'))}"

    def refwav(s, v, r):
        p = f'{W}/refs/shrek-{s.refkey(v, r)}.wav'
        if not os.path.exists(p): sf.write(p, *sf.read(io.BytesIO(open(f'{s.q}/refs/{v}.flac', 'rb').read()), dtype='float32'), subtype='PCM_16')
        return p

    def finish(s, key):
        import judge
        ph, i = key; S = s.open.pop(key); out = f'{s.q}/out/{ph}/{i}.zip'
        T = sorted(S['takes'], key=lambda t: t[0]['i'])
        real = [t for t in T if os.path.exists(t[2] + '.flac')]
        os.makedirs(os.path.dirname(out), exist_ok=True)
        if not os.path.exists(out):
            takes = [dict(t[0]) for t in real]
            save(out, {'id': i, 'w': s.name, 'takes': takes, 'best': judge.best(takes), 'errs': [t[0].get('err', '') for t in T if t not in real]},
                 [sf.read(t[2] + '.flac', dtype='float32')[0] for t in real], [t[1] for t in real])
        for t in T:
            for f in glob.glob(t[2] + '.*'): os.remove(f)
        s.done += 1

    def settle(s, tune):
        import judge
        for key, S in list(s.open.items()):
            if not judge.upcoming(S['job'], [t[0] for t in S['takes']], tune): s.finish(key)
        s.keep()

    def round(s, tune, cfg, refs):
        import judge
        todo, jobs = [], {}
        for key, S in s.open.items():
            j = S['job']; jobs[j['id']] = j
            for i in judge.upcoming(j, [t[0] for t in S['takes']], tune):
                t = j['takes'][i]; o = t.get('opt', {})
                it = {'out': f"{B}/takes/{key[0]}_{j['id']}_{i}", 'text': judge.wording(t, s.temper.get(j['voice'], j.get('temper', 0.0))), 'seed': t.get('seed', i + 1)}
                for a, b in (('temperature', 'temp'), ('top_p', 'top_p'), ('top_k', 'top_k')):
                    if a in o: it[b] = o[a]
                todo.append((key, i, it))
        if not todo: return s.settle(tune)
        use, need = {}, {}
        for v in {j['voice'] for j in jobs.values()}:
            k = s.refkey(v, refs[v]); c = f'{B}/refs/{k}.codes'
            use[k] = [{'text': refs[v]['text'], 'codes': c}]
            if not os.path.exists(c): need[k] = {'text': 'x', 'wav': s.refwav(v, refs[v]), 'codes': c}
        if need: s.say(f'encoding {len(need)}'); s.eng.call('dec', {'refs': need})
        for key, i, it in todo:
            j = jobs[key[1]]; it['ref'] = s.refkey(j['voice'], refs[j['voice']])
            room = cfg['cap'] - 200 - os.path.getsize(use[it['ref']][0]['codes']) / 20
            it['max'] = int(min(room, 800, j['cap'] * FPS))
        todo.sort(key=lambda q: (q[2]['ref'], -jobs[q[0][1]]['exp']))
        items = [it for _, _, it in todo]
        s.say('perform', n=len(items)); t0 = time.time()
        if os.path.exists(f'{B}/gen.log'): os.remove(f'{B}/gen.log')
        if any(not os.path.exists(it['out'] + '.codes') and not os.path.exists(it['out'] + '.pkl') for it in items):
            eng = {k: cfg[k] for k in ('lanes', 'cap', 'refill', 'temp', 'top_p', 'top_k')}
            s.eng.call('gen', {**eng, 'lanes': min(cfg['lanes'], len(items)), 'nowav': True, 'keepcache': True, 'cache': f'{B}/snap', 'refs': use, 'items': items})
            log(s.eng.tail().strip().splitlines()[-1])
        tg = time.time() - t0; G = {}
        if os.path.exists(f'{B}/gen.log'):
            for l in open(f'{B}/gen.log'):
                g = json.loads(l)
                if 'out' in g: G[g['out']] = g
        fr = {it['out']: os.path.getsize(it['out'] + '.codes') / 20 if os.path.exists(it['out'] + '.codes') else 0 for it in items}
        if not any(fr.values()) and not any(os.path.exists(it['out'] + '.pkl') for it in items): raise RuntimeError('no audio: ' + str(list(G.values())[:2]))
        s.say('decode', n=len(items)); t0 = time.time()
        dec = [{'codes': it['out'] + '.codes', 'out': it['out'] + '.wav'} for it in items if fr[it['out']] and not os.path.exists(it['out'] + '.pkl')]
        if dec: s.eng.call('dec', {'decode': dec})
        s.eng.stop(); td = time.time() - t0; total = sum(fr.values()) or 1
        ev = [{'job': key[1], 'i': i, 'path': it['out'], 'text': it['text'], 'wall': (tg + td) * fr[it['out']] / total,
               'limit': G.get(it['out'], {}).get('limit', fr[it['out']] >= it['max'] - 1), 'err': G.get(it['out'], {}).get('err', '')} for key, i, it in todo]
        s.say('judge', n=len(items)); t0 = time.time()
        pickle.dump({'items': ev, 'jobs': jobs, 'refs': {j['voice']: refs[j['voice']] for j in jobs.values()}, 'tune': tune}, open(f'{B}/ev.pkl', 'wb'))
        subprocess.run([sys.executable, '-u', os.path.abspath(__file__), '--hear', f'{B}/ev.pkl'], check=True)
        why, ok = {}, 0
        for key, i, it in todo:
            o, e = pickle.load(open(it['out'] + '.pkl', 'rb')); s.open[key]['takes'].append((o, e, it['out'])); ok += o['ok']
            j = jobs[key[1]]
            s.temper[j['voice']] = judge.learn(s.temper.get(j['voice'], j.get('temper', 0.0)), j['takes'][i], it['text'], o)
            for w in filter(None, o['why'].split(',')): why[w] = why.get(w, 0) + 1
        s.keep()
        for it in items:
            for x in ('.wav', '.codes', '.pkl'):
                if os.path.exists(it['out'] + x): os.remove(it['out'] + x)
        log(f"ROUND {len(items)} takes, {total / FPS:.0f}s of audio: perform {tg:.0f}s, decode {td:.0f}s, judge {time.time() - t0:.0f}s; {ok} ok {why}")
        s.settle(tune)
        for f in sorted(glob.glob(f'{B}/snap/*'), key=os.path.getmtime)[:-80]:
            try: os.remove(f)
            except OSError: pass

    def single(s, ph, j, tune, refs):
        import judge
        start('drama'); ref = refs[j['voice']]; path = s.refwav(j['voice'], ref); T = []
        s.status(phase=ph, step='perform', held=[j['id']])
        while True:
            nxt = judge.upcoming(j, [t[0] for t in T], tune)
            if not nxt: break
            i = nxt[0]; t = j['takes'][i]; t0 = time.time()
            try: x, sr = gen(input=t['text'], voice_ref=path, reference_text=ref['text'], seed=t.get('seed', i + 1), options={'max_tokens': int(j['cap'] * FPS), 'text_chunk_size': 700, **t.get('opt', {})})
            except Exception as e:
                log('failed', j['id'], i, e)
                if not alive(): start('drama')
                T.append((silent(i, t['text'], str(e)[:200]), None, None)); continue
            T.append(assess(x, sr, j, ref, i, t['text'], time.time() - t0, len(x) / sr > j['cap'] - 0.25, tune))
        real = [t for t in T if t[2] is not None]
        if not real: raise RuntimeError(f"{j['id']}: no take recorded")
        os.makedirs(f'{s.q}/out/{ph}', exist_ok=True); takes = [t[0] for t in real]
        save(f"{s.q}/out/{ph}/{j['id']}.zip", {'id': j['id'], 'w': s.name, 'takes': takes, 'best': judge.best(takes)}, [t[2] for t in real], [t[1] for t in real])
        s.done += 1

    def halt(s):
        if s.eng: s.eng.stop()
        else: stop()

    def run(s):
        st, idle, errs = s.stamp(), time.time(), 0
        s.status(phase='starting'); threading.Thread(target=s.beat, daemon=True).start()
        while not os.path.exists(s.q + '/STOP') and not os.path.exists(f'{s.q}/STOP.{s.name}'):
            now = s.stamp()
            if now and st and now != st: log('kit changed'); s.halt(); return 3
            tune = dict(s.load(s.q + '/tune.json', {})); cfg = {**CFG, **tune.pop('engine', {})}; refs = s.load(s.q + '/refs/refs.json', {})
            new = s.claim(cfg['batch'] - sum(S['job']['exp'] for S in s.open.values()) if BATCH else 0.1, refs)
            if not new and not s.open:
                if s.eng: s.eng.stop()
                if s.cur.get('phase') != 'idle': s.status(phase='idle')
                if time.time() - idle > IDLE: break
                time.sleep(10); continue
            try:
                if BATCH:
                    for ph, j in new: s.open[(ph, j['id'])] = {'job': j, 'takes': []}
                    if new and len(s.peers()) > 1:
                        s.say('claimed'); time.sleep(6)
                        taken = {i for k, p in s.peers().items() if k < s.name for i in p.get('held', [])}
                        for ph, j in new:
                            if j['id'] in taken: del s.open[(ph, j['id'])]
                    s.keep()
                    if s.open: s.round(tune, cfg, refs)
                else: s.single(*new[0], tune, refs)
                errs = 0
            except Exception:
                traceback.print_exc(); s.halt(); errs += 1
                if errs > 3: s.status(phase='error', err=traceback.format_exc()[-800:]); return 4
                time.sleep(10)
            idle = time.time()
        s.halt(); s.status(phase='stopped')
        return 0


if __name__ == '__main__':
    if sys.argv[1] == '--hear': hear(sys.argv[2])
    else: sys.exit(Studio(*sys.argv[1:4]).run())
