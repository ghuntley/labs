"""A timed follow-up round of retakes that only replaces a shipped take when a new one is clearly better.

  python polish.py hold --takes DIR                          remember the shipped take of every line in held.json
  python polish.py run --lines DIR --queue Q --minutes 90    queue batches until the time is up, then write Q/STOP
  python polish.py show --lines DIR --queue Q [--n 30]       print the next candidates and their prompts

Order: single-take lines with the weakest naturalness, emotion or speaker scores, then the leads' emotionally
important lines, then the lines in FIX, then second attempts and milder cases. Each line gets reworded direction and a fresh seed.
Only the direction changes; the spoken words stay as written. Batches are named d00-polish, d01-polish, ...
"""
import argparse, glob, json, os, re, subprocess, sys, time, zlib
import choose as C, director as D, retake as R, score as S, text as T
from cast import CAST
from again import AGAIN_FOR

HERE = os.path.dirname(os.path.abspath(__file__))

# Other ways to ask for each feeling: (a plain restatement, an acting intention).
AGAIN = {
 'neutral': ('easy and offhand', 'casually, as if thinking about something else'),
 'calm': ('unhurried and at ease', 'slow and settled, as if nothing could rattle you'),
 'warm': ('with genuine warmth and a smile in the voice', 'fondly, as if greeting an old friend'),
 'tender': ('soft, loving and close', 'gently, as if afraid of breaking the moment'),
 'amused': ('smiling, holding back a laugh', 'with a grin in the voice, enjoying this'),
 'joking': ('cheeky and lighthearted', 'teasing, as if sharing a private joke'),
 'smug': ('self-satisfied and condescending', 'savoring it, as if you have already won'),
 'cold': ('flat, distant and emotionless', 'without a trace of warmth, as if this person means nothing'),
 'menacing': ('quiet, dangerous and threatening', 'slowly and softly, as if promising something terrible'),
 'angry': ('sharp and hostile', 'through clenched teeth, barely holding back'),
 'furious': ('exploding with rage', 'with raw fury, losing all restraint'),
 'afraid': ('scared, voice unsteady', 'shaken and fearful, as if danger is right behind you'),
 'panicked': ('frantic and terrified', 'in a rush of terror, words tumbling out'),
 'anxious': ('nervous and worried', 'uneasy and hesitant, as if expecting bad news'),
 'sad': ('with quiet, heavy sadness', 'downcast, as if the weight of it is too much'),
 'grieving': ('heartbroken, close to tears', 'voice catching, struggling to hold back tears'),
 'desperate': ('frantic and pleading', 'as if this is the very last chance'),
 'awed': ('full of wonder, amazed', 'hushed with wonder, as if seeing something impossible'),
 'surprised': ('caught off guard, startled', 'taken aback, as if you never saw this coming'),
 'confused': ('baffled and unsure', 'searching, as if none of this makes sense'),
 'determined': ('firm and resolute', 'with quiet steel, as if your mind is made up'),
 'commanding': ('authoritative and decisive', 'giving an order you expect to be obeyed at once'),
 'urgent': ('fast and pressing', 'quickly and tensely, as if seconds are running out'),
 'weary': ('drained and exhausted', 'heavily, as if you have not slept in days'),
 'pained': ('strained, hurting', 'forcing the words out through pain'),
 'disgusted': ('repulsed, with contempt', 'recoiling, as if the thought makes you sick'),
 'sarcastic': ('mocking and ironic', 'with a sneer, meaning the opposite of what you say'),
 'reverent': ('solemn and heartfelt', 'slowly, with deep belief, as if speaking of something sacred'),
 'whisper': ('in a breathy whisper', 'whispering as if someone might overhear'),
 'shouting': ('yelling loudly', 'projecting hard, as if calling across a wide space'),
 'triumphant': ('jubilant and victorious', 'bursting with joy, as if you finally pulled it off'),
 'pleading': ('imploring, vulnerable', 'begging, as if everything depends on their answer'),
}

# Lines that need particular care. Markup and direction only.
FIX = {
 'red-pill/trace.1': [
  'Direction: Calm, clinical explanation. Articulate clearly and separate "signal" from "so".\nLine: The pill is a beacon. It disturbs your signal [short pause] so we can find where you really are.',
  '[calm, precise explanation] The pill is a beacon. It disturbs your <emphasis>signal</emphasis> [short pause] so we can find where you really are.',
  '[unhurried, clinical, every word distinct] The pill is a beacon. It disturbs your signal [short pause] so we can find where you really are.',
  'Direction: Explain it plainly and without hurry. Land on "signal", then continue.\nLine: The pill is a beacon. It disturbs your signal [pause] so we can find where you really are.'],
 'red-pill/arrest.5': [
  "Direction: A burst of triumphant relief. Make the v in \"I've\" audible.\nLine: Lock! <emphasis>I've</emphasis> found him!",
  "[jubilant, tension breaking into joy] Lock! [short pause] I've found him!",
  "[with bright, relieved triumph] Lock! I've <emphasis>found</emphasis> him!",
  "Direction: Excited and victorious, clearly spoken.\nLine: Lock! I've found him!",
  "[overjoyed, calling out] Lock! I've found him!"],
}

LEADS = 12 * 60   # seconds of audio for the leads' lines before the lines in FIX

EVENTS = r'\[(?:laughs|small laugh|short rueful laugh|shaky laugh|bitter laugh|chuckles|sighs|exhales|long exhale|deep breath|inhales|coughs|groans|gasps|sobs|hesitates|clears throat)\]'


def name(l): return f"{l['ch']}/{l['id']}"


def faults(t, job):
    """How weak a take is in naturalness, emotion and speaker identity. 0 is fine."""
    raw = job['emo'] in S.RAW or job.get('raw')
    short = max(0.0, 1.8 - t['dur'])   # the judges are harsher on very short clips
    mos = 1.6 * max(0, (3.5 if raw else 4.0) - 0.6 * short - t['mos'])
    spk = 8 * max(0, (0.58 if raw else 0.66) - 0.1 * short - t.get('cent', t['sim']))
    if job.get('whis'): spk *= 0.5
    feel = 0.9 * max(0, -t.get('feel', 0)) * (0.6 if t['dur'] < 1.2 else 1) if job['prof'] else 0.0
    return mos, feel, spk


def parts(prompt):
    """-> leading events, style, body of a bracketed prompt."""
    ev, style = [], ''
    while True:
        m = re.match(r'\s*\[([^\]]+)\]\s*', prompt)
        if not m: break
        if re.fullmatch(EVENTS, f'[{m.group(1)}]'): ev.append(f'[{m.group(1)}]')
        elif not style: style = m.group(1)
        else: break
        prompt = prompt[m.end():]
    return ' '.join(ev), style, prompt


def intent(l):
    """The author's own note, cleaned for use inside a prompt."""
    note = D.NOTES.get(name(l), {})
    if isinstance(note, dict) and note.get('dir'): d = note['dir']
    else: d = D.clean(l.get('dir') or '')
    d = re.sub(r'[\[\]()\n]', ' ', d).strip(' .')
    return d


def cap(s): return s[:1].upper() + s[1:]


def prompts(l, cur, ts, attempt, A):
    """Takes for one attempt on line l. `cur` is the take to beat."""
    p = D.plan(l); emo = p['emo']; ph, i, t, _, job, _ = cur
    ev, style, body = parts(p['prompts'][0])
    plain = T.spoken(l['text'])
    if not style: style, body = D.STYLE[emo][D.level(p['int'])], plain
    words = f'{ev} {body}'.strip()
    own = intent(l); a, b = AGAIN['whisper' if p['whis'] else emo]
    if p['int'] < 0.55 and not p['whis']: a = b = f"clearly {D.STYLE[emo][0]}"   # a mild line stays mild
    mos, feel, spk = faults(t, job)
    hot = emo in S.HOT
    tried = {x[4]['takes'][x[2]['i']]['text'] for x in ts}
    can_prev = t['dur'] < 9 and not job['takes'][t['i']].get('lead')
    ctx = [c[1] for c in sorted(A.get((l['who'], R.mood(emo)), []), key=lambda c: -c[0]) if c[1][2] != job['id']]

    note = lambda d, v=20: ('new', f'Direction: {cap(d)}.\nLine: {words}', v)
    tag = lambda d, v=21: ('new', f'{ev} [{d}] {body}'.strip(), v)
    rel = lambda d: ('prev', f'[{d} versus previous] {body}', 22)
    same = ('new', p['prompts'][0], 23)
    short_own = own if len(own) < 60 and '"' not in own else ''
    hand = AGAIN_FOR.get(name(l), [])
    full = lambda h: ('new', h, 24)
    H = [full(h) if h.startswith(('[', 'Direction:')) else tag(h, 24) if n % 2 == 0 else note(h, 24) for n, h in enumerate(hand)]
    fresh = next((h for h in hand[attempt:] + hand if not h.startswith(('[', 'Direction:'))), '')
    push = f'{R.MORE[emo]}, but keep it grounded' if hot else f'{R.MORE[emo]} and more committed'
    flat = feel >= max(mos, spk) or (feel > 0.3 and mos < 0.8)

    if name(l) in FIX: out = [('new', f, 25) for f in FIX[name(l)]]
    elif flat:
        # The direction is not landing: say it another way.
        again = rel(push) if can_prev else tag(b)
        held_on = ('new', f'{ev} {R.each(fresh or a, body)}'.strip(), 21) if re.search(r'[.?!]\s', body) else tag(b)
        # The second try names the feeling outright.
        if len(H) > 1 and not hand[1].startswith(('[', 'Direction:')):
            stems = {w[:5] for w in re.findall(r'[a-z]{4,}', a)}
            if not stems & {w[:5] for w in re.findall(r'[a-z]{4,}', hand[1])}: H = [H[0], note(f'{hand[1]}. {cap(a)}', 24)]
        out = [*H, tag(a), held_on, note(f'{a}. {cap(short_own)}' if short_own else b), again, same]
        if attempt: out = [held_on, tag(b), again, note(f'{fresh or a}. Commit fully to it'), same]
    elif mos >= spk or (mos == 0 and spk == 0):
        if mos == 0:
            # A sound take of an important line: offer another reading.
            out = [*H, note(f'{short_own or style}. {cap(b)}'), tag(a), rel(push) if can_prev else tag(b), same]
        else:
            # Rough or overcooked: keep the feeling, ease the strain.
            over = t.get('st', 0) - p['st'] > 6 or hot
            ease = rel('a little steadier and cleaner, same feeling') if can_prev else tag(style)
            out = [*H[:1], ease, *H[1:], note(f'{short_own or style}. ' + (f'{cap(D.STYLE[emo][0])}, natural and controlled' if over else 'Natural and unforced')),
                   tag(f'{D.STYLE[emo][0 if hot else 1]}, grounded'), same]
            if attempt: out = [tag(f'{fresh or D.STYLE[emo][0]}, grounded'), note(f'{a}, but natural and controlled'), same]
    else:
        # Drifting from the character's voice.
        out = [*(H[:1] if not ctx else [('ctx', f'[{fresh or style}] {words}', 26, ctx[min(attempt, len(ctx) - 1)])]),
               *H[1:], rel('closer to your natural voice, same feeling') if can_prev else tag(style), note(f'{short_own or style}. In your own natural voice'), same]
    if 0 < p['nw'] <= 2 and name(l) not in FIX and not p['whis']:
        lead = R.RUNUP.get(name(l)) or R.LEAD[R.mood(emo)]
        st = fresh or (a if flat else style)
        extra = [('ctx', f'[{st}] {plain}', 26, ctx[min(attempt, len(ctx) - 1)])] if ctx else []
        if not hot or name(l) in R.RUNUP: extra.append(('lead', f'[{st}] {lead} [{"short pause" if lead.endswith("...") else "pause"}] {plain}', 27, lead))
        if attempt: extra.reverse()   # the costly run-up comes second
        out = [*extra[:1], *H[attempt:attempt + 1], *extra[1:], *out]
    seed = zlib.crc32(T.key(l).encode()) % 100000 + 300007 + 7919 * attempt
    takes, seen = [], set()
    for n, o in enumerate(out):
        kind, text, v = o[:3]
        if text in seen or (text in tried and v != 23): continue
        seen.add(text)
        k = {'text': text, 'seed': seed + n * 17, 'v': v}
        if kind == 'prev': k['prev'] = [ph, i]
        elif kind == 'ctx': k['prev'] = o[3]
        elif kind == 'lead': k['lead'] = o[3]
        takes.append(k)
    return takes or [{'text': p['prompts'][0], 'seed': seed, 'v': 23}]


def anchors(takes, refs):
    """The most expressive clean take of each speaker and mood, as context for other lines."""
    out = {}
    for k, ts in takes.items():
        ph, i, t, _, job, _ = C.pick(ts, refs)
        tk = job['takes'][t['i']]
        if t['ok'] and 1.8 < t['dur'] < 4.5 and t.get('cent', 0) > 0.7 and t['mos'] > 3.9 and not tk.get('lead') and not tk.get('prev') and 'audio tokens' not in tk['text']:
            out.setdefault((job['voice'], R.mood(job['emo'])), []).append((t['score'] + t.get('feel', 0), [ph, i, k]))
    return out


def candidates(L, takes, refs, queued):
    """-> [(order, line, current take, all takes, attempt, number of takes)] best first."""
    out, spent = [], 0.0
    for l in L:
        k = T.key(l)
        if k not in takes or l['ch'] == 'barks': continue
        ts = takes[k]; cur = C.pick(ts, refs); t, job = cur[2], cur[4]
        if not job['nw'] or 'attr' not in t: continue
        before = [x for x in ts if not x[0].startswith('d')]
        done = queued.get(k, 0)
        w = sum(faults(t, job)); imp = D.importance(l)
        lead = CAST[l['who']].get('lead')
        won = cur[0].startswith('d')
        if done and lead and imp >= 1.2 and not (len(before) == 1 and sum(faults(before[0][2], job)) >= 0.45):
            spent += sum(x[4]['exp'] for x in ts if x[0].startswith('d'))
        if name(l) in FIX:
            if not done: out.append(((2, 0), l, cur, ts, 0, len(FIX[name(l)])))
        elif not done and len(before) == 1 and w >= 0.45:
            out.append(((0, -(w + 0.35 * imp)), l, cur, ts, 0, 2))
        elif not done and lead and imp >= 1.2 and len(before) <= 4 and w >= 0.15:   # a sound take is rarely beaten
            out.append(((1, -(imp + 0.8 * w - 0.12 * len(before))), l, cur, ts, 0, 2 if w > 0.5 or (imp >= 1.5 and len(before) <= 2) else 1))
        elif done == 1 and not won and w >= 0.6 and len(before) <= 2:
            out.append(((3, -(w + 0.35 * imp - 0.3 * (len(before) - 1))), l, cur, ts, 1, 1))
        elif not done and w >= 0.2 and len(before) <= 2:
            out.append(((3, -(w + 0.5 * imp - 0.3 * (len(before) - 1))), l, cur, ts, 0, 1))
    out.sort(key=lambda c: c[0])
    # Keep the named lines within reach: the tail of the second group waits behind them.
    res = []
    for c in out:
        if c[0][0] == 1:
            spent += c[2][4]['exp'] * c[5]
            if spent > LEADS: c = ((2.5, c[0][1]), *c[1:])
        res.append(c)
    return sorted(res, key=lambda c: c[0])


def cost(job, k): return job['exp'] + (3.5 if k.get('lead') else 1.5 if k.get('prev') else 0.4)


def batch(L, takes, refs, queued, seconds, busy=()):
    A = anchors(takes, refs); out = []
    for _, l, cur, ts, attempt, n in candidates(L, takes, refs, queued):
        if T.key(l) in busy: continue
        old = cur[4]
        j = {q: v for q, v in old.items() if q not in ('takes', 'grp', 'min', 'max', 'floor', 'pri')}
        j['takes'] = prompts(l, cur, ts, attempt, A)[:n]
        j.update(min=len(j['takes']), max=len(j['takes']))
        c = sum(cost(j, k) for k in j['takes'])
        if out and c > seconds: continue
        seconds -= c; out.append(j)
        if seconds < 2: break
    return out


def state(q):
    """-> batch names, attempts per line, seconds left, lines in flight, seconds rendered."""
    names, queued, left, busy, spent = [], {}, 0.0, set(), 0.0
    for f in sorted(glob.glob(f'{q}/jobs/d*-polish.json')):
        ph = os.path.basename(f)[:-5]; names.append(ph)
        have = set(os.listdir(f'{q}/out/{ph}')) if os.path.isdir(f'{q}/out/{ph}') else set()
        for j in json.load(open(f)):
            queued[j['id']] = queued.get(j['id'], 0) + 1
            c = sum(cost(j, k) for k in j['takes'])
            if j['id'] + '.zip' in have: spent += c
            else: left += c; busy.add(j['id'])
    return names, queued, left, busy, spent


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('cmd'); ap.add_argument('--lines'); ap.add_argument('--queue'); ap.add_argument('--takes')
    ap.add_argument('--minutes', type=float, default=90); ap.add_argument('--until', type=float, default=0, help='deadline as a unix time')
    ap.add_argument('--batch', type=float, default=4, help='minutes of audio per batch'); ap.add_argument('--n', type=int, default=30)
    a = ap.parse_args(); q = a.queue
    if a.cmd == 'hold':
        held = {}
        for f in sorted(glob.glob(f'{a.takes}/*.json')):
            r = json.load(open(f)); held[name(r)] = r['src']
        json.dump(dict(sorted(held.items())), open(C.HELD_FILE, 'w'), indent=0, separators=(',', ':'))
        print(len(held), 'takes held'); return
    L = T.load_lines(a.lines)
    if a.cmd == 'show':
        takes, refs = C.load(q, quick=True); _, queued, _, busy, _ = state(q)
        cand = candidates(L, takes, refs, queued); A = anchors(takes, refs)
        tiers = {}
        for c in cand: s = tiers.setdefault(c[0][0], [0, 0]); s[0] += 1; s[1] += c[2][4]['exp'] * c[5] / 60
        print({k: (n, round(m, 1)) for k, (n, m) in tiers.items()})
        for o, l, cur, ts, att, n in cand[:a.n]:
            t = cur[2]
            print(f"{o[0]} {name(l)} {l['who']} {l['emo']} mos{t['mos']:.1f} feel{t['feel']:+.1f} c{t['cent']:.2f} | {cur[4]['takes'][t['i']]['text']!r}")
            for k in prompts(l, cur, ts, att, A)[:n]: print('     ', repr(k['text']))
        return
    if a.cmd == 'next':   # queue one batch in a fresh process
        takes, refs = C.load(q, quick=True); names, queued, _, busy, _ = state(q)
        jobs = batch(L, takes, refs, queued, a.batch * 60, busy)
        if not jobs: return 3
        R.publish(q, f'd{len(names):02d}-polish', jobs); return
    until = a.until or time.time() + a.minutes * 60
    t0 = time.time(); rate = 7.0; dry = False; base = state(q)[4]
    try:
        while time.time() < until and not os.path.exists(f'{q}/STOP'):
            try: names, _, left, busy, spent = state(q)
            except (OSError, ValueError): time.sleep(15); continue
            live = max(1, R.live(q)); el = time.time() - t0; spent -= base
            if el > 600 and spent > 120: rate = min(14, max(4, el * live / spent))
            room = (until - time.time()) * live / rate - left   # seconds of audio that still fit
            if not dry and left < 90 and room > 20:
                code = subprocess.call([sys.executable, '-u', os.path.abspath(__file__), 'next', '--lines', a.lines, '--queue', q, '--batch', str(min(a.batch, room / 60))])
                if code == 3: dry = True
                elif code: time.sleep(30)
                continue
            if (dry or room <= 20) and not busy: break
            time.sleep(15)
    finally:
        open(f'{q}/STOP', 'w').write('rendering finished\n')
        print(time.strftime('%H:%M:%S'), 'stopped', flush=True)


if __name__ == '__main__':
    sys.exit(main())
