"""The base voice of each character.
  python cast.py QUEUE                 put the chosen references from refs/ into QUEUE
  python cast.py QUEUE --design NAME   design a new voice for NAME from cast.json
cast.json: {name: [m|f, description, sample line, seed]}. Voices are invented from the
description alone by Qwen3-TTS VoiceDesign (Apache-2.0), run through audio.cpp.
"""
import argparse, base64, io, json, os, subprocess, sys, time, urllib.request
import numpy as np, soundfile as sf

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
H = os.environ.get('TTS_HOME', '/tmp/rd'); URL = 'http://127.0.0.1:8098'
MODEL = 'https://huggingface.co/audio-cpp/audio.cpp-gguf/resolve/main/Qwen3-TTS-12Hz-1.7B-VoiceDesign-GGUF/qwen3-tts-12hz-1.7b-voicedesign-q8_0.gguf'
voice = lambda who: who.replace(' ', '_')


def design(names, cast):
    import listen as L
    m = f'{H}/m/qwen.gguf'
    if not os.path.exists(m): subprocess.run(['curl', '-fL', '--retry', '3', '-C', '-', '-o', m + '.part', MODEL], check=True); os.replace(m + '.part', m)
    cfg = f'{H}/design.json'
    json.dump({'host': '127.0.0.1', 'port': 8098, 'backend': 'cpu', 'threads': os.cpu_count(), 'lazy_load': False, 'models': [{'id': 'q', 'family': 'qwen3_tts', 'path': m, 'task': 'tts', 'mode': 'offline'}]}, open(cfg, 'w'))
    srv = subprocess.Popen([f'{H}/acpp/audiocpp_server', '--config', cfg, '--no-ui'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    out = {}
    try:
        for _ in range(300):
            if srv.poll() is not None: sys.exit('server died')
            try: urllib.request.urlopen(URL + '/health', timeout=2); break
            except Exception: time.sleep(1)
        for n in names:
            g, d, text, seed = cast[n]
            req = {'text': text, 'instruct': f"{'Male' if g == 'm' else 'Female'} voice. {d} Natural, expressive, acted delivery. Clean studio recording.", 'options': {'language': 'English', 'seed': seed, 'max_tokens': 260}}
            r = urllib.request.urlopen(urllib.request.Request(URL + '/v1/tasks/run', json.dumps({'model': 'q', 'request': req}).encode(), {'Content-Type': 'application/json'}), timeout=1800)
            a, sr = sf.read(io.BytesIO(base64.b64decode(json.load(r)['audio'])), dtype='float32')
            o = L.listen(L.to16(a, sr), [text])
            a = a[max(0, int((o['t0'] - 0.08) * sr)):int((o['t1'] + 0.2) * sr)]
            a = a * (0.1 / np.sqrt((a ** 2).mean())); a = a / max(1, np.abs(a).max() / 0.95)
            sf.write(f'{HERE}/refs/{voice(n)}.flac', a, sr, subtype='PCM_16')
            # resting level, pulled toward the middle because one clip's content colours it
            out[voice(n)] = dict(text=text, aro=round(0.5 * o['aro'] + 0.25, 3), val=round(0.4 * o['val'] + 0.6 * 0.45, 3), f0=o['f0'])
            print(n, out[voice(n)], f"acc={o['acc']} mos={o['mos']}")
    finally: srv.terminate()
    return out


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('q'); ap.add_argument('--design', default=''); A = ap.parse_args()
    cast, path = json.load(open(f'{HERE}/cast.json')), f'{HERE}/refs/refs.json'
    refs = json.load(open(path)) if os.path.exists(path) else {}
    if A.design:
        os.makedirs(f'{HERE}/refs', exist_ok=True); refs.update(design(A.design.split(','), cast))
        open(path, 'w').write('{\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v, ensure_ascii=False)}' for k, v in refs.items()) + '\n}\n')
    for d in ('refs', 'jobs', 'out', 'status'): os.makedirs(f'{A.q}/{d}', exist_ok=True)
    for v in refs: sf.write(f'{A.q}/refs/{v}.wav', *sf.read(f'{HERE}/refs/{v}.flac'), subtype='PCM_16')
    json.dump(refs, open(f'{A.q}/refs/refs.json', 'w'))
    print(len(refs), 'voices in', A.q)
