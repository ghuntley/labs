# Auditions for each character in cast.txt. Qwen3-TTS VoiceDesign (Apache 2.0)
# invents several original voices for each; pick.py chooses among them.
#   python design.py <lines.json> <out.json> [first take] [keys...]     jobs for kit/studio.py
#   python design.py --here <model dir> <jobs.json> <out dir>           or record them on this machine, in batches
import os, sys, json, zlib, collections

here = os.path.dirname(os.path.abspath(__file__))
TAIL = ' Clean studio recording, close microphone, natural and expressive like a professional voice actor in a film.'
SCALE = float(os.environ.get('SCALE', 1))


def cast():
    return [[c.strip() for c in l.split('|')] for l in open(os.path.join(here, 'cast.txt')) if l.strip() and l[0] != '#']


def auditions(lines, first=0, only=()):
    words = collections.Counter()
    for segs in lines.values():
        for s in segs: words['jules' if s['who'] == 'zhvaern' else s['who']] += len(s['text'].split())
    jobs = []
    for k, _, d, t in cast():
        if only and k not in only: continue
        alts = [a.strip() for a in d.split('//')]
        n = 16 if k == 'narrator' else 10 if words[k] > 250 else 8 if only else 6 if words[k] > 60 else 4
        for i in range(first, first + max(2, round(n * SCALE))):
            jid = f'{k}.{i}'
            jobs.append((i - first, -words[k], {'id': jid, 'w': jid, 'kind': 'cast', 'text': t, 'design': alts[i % len(alts)] + TAIL, 'seed': zlib.crc32(jid.encode()) % 10 ** 6}))
    return [j for *_, j in sorted(jobs, key=lambda j: j[:2])]


def record(model, jobs, out):
    import torch, soundfile as sf
    from qwen_tts import Qwen3TTSModel
    os.makedirs(out, exist_ok=True)
    jobs = [j for j in jobs if not os.path.exists(f"{out}/{j['id']}.wav")]
    m = Qwen3TTSModel.from_pretrained(model, device_map='cpu', dtype=torch.bfloat16, attn_implementation='sdpa')
    for a in range(0, len(jobs), 16):
        b = jobs[a:a + 16]; torch.manual_seed(b[0]['seed'])
        wavs, sr = m.generate_voice_design(text=[j['text'] for j in b], language=['English'] * len(b), instruct=[j['design'] for j in b], max_new_tokens=260)
        for j, w in zip(b, wavs):
            open(f"{out}/{j['id']}.txt", 'w').write(j['text']); sf.write(f"{out}/{j['id']}.wav", w, sr)
        print(a + len(b), '/', len(jobs), flush=True)


if __name__ == '__main__':
    if sys.argv[1] == '--here': record(sys.argv[2], json.load(open(sys.argv[3])), sys.argv[4])
    else:
        jobs = auditions(json.load(open(sys.argv[1])), int(sys.argv[3]) if len(sys.argv) > 3 else 0, set(sys.argv[4:]))
        json.dump(jobs, open(sys.argv[2], 'w')); print(len(jobs), 'auditions')
