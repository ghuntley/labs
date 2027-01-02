"""Fetches a few sentences from each speaker of the CSTR VCTK corpus (CC BY 4.0,
University of Edinburgh). They serve only as ingredients for blended timbres and to
check the accent listener. Nothing from the corpus ships.

  python vctk.py OUT
"""
import io, json, os, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf, pyarrow.parquet as pq
from huggingface_hub import HfFileSystem

OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
fs = HfFileSystem()
COLS = ['speaker_id', 'file', 'text', 'text_id', 'age', 'gender', 'accent', 'region']


def shard(path):
    got = {}
    with fs.open(path, 'rb', block_size=8 << 20) as f:
        P = pq.ParquetFile(f)
        meta = P.read(columns=COLS).to_pylist()
        at, want = 0, {}
        for g in range(P.num_row_groups):
            n = P.metadata.row_group(g).num_rows
            for r in meta[at:at + n]:
                if 'mic1' in r['file'] and r['speaker_id'] not in want and len(r['text']) > 40: want[r['speaker_id']] = g
            at += n
        for spk, g in want.items():
            rows = []
            for k in range(g, min(g + 6, P.num_row_groups)):
                rows += [r for r in P.read_row_group(k).to_pylist() if r['speaker_id'] == spk and 'mic1' in r['file'] and len(r['text']) > 45]
                if len(rows) >= 8: break
            if len(rows) < 4: continue
            rows = sorted(rows[:24], key=lambda r: -len(r['text']))[:6]
            clips, texts, sr = [], [], 48000
            for r in rows:
                a, sr = sf.read(io.BytesIO(r['audio']['bytes']), dtype='float32')
                h = sr // 100; e = np.sqrt((a[:len(a) // h * h].reshape(-1, h) ** 2).mean(1)); on = np.where(e > e.max() * 0.04)[0]
                clips += [a[max(0, on[0] - 8) * h:(on[-1] + 15) * h], np.zeros(sr // 4, np.float32)]; texts.append(r['text'].strip())
            sf.write(f'{OUT}/{spk}.flac', np.concatenate(clips), sr)
            r = rows[0]
            got[spk] = dict(age=int(r['age'] or 0), sex=r['gender'], accent=r['accent'], region=r['region'], text=' '.join(texts), n=len(texts))
            print(spk, got[spk]['sex'], got[spk]['accent'], got[spk]['region'], flush=True)
    return got


book = {}
with ThreadPoolExecutor(8) as ex:
    for got in ex.map(shard, sorted(fs.glob('datasets/sanchit-gandhi/vctk/data/*.parquet'))):
        for k, v in got.items(): book.setdefault(k, v)
json.dump(dict(sorted(book.items())), open(f'{OUT}/vctk.json', 'w'), indent=0)
print(len(book), 'speakers')
