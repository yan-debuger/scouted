"""
Narration for the demo video, made with an open-source text-to-speech model that runs on the Mac (mlx-audio).

The whole script is read in one go, then cut into lines. Reading line by line made every line a slightly different
speaker (median pitch moved between 150 and 249 Hz), which is what made the first version sound patched together.

  python tts.py takes lines.json out_dir [seed ...]   full reads → out_dir/takes/<seed>.wav + takes.json
  python tts.py cut   lines.json out_dir <seed>       cuts one read → out_dir/<id>.wav + tts-report.json
  python tts.py       lines.json out_dir              both, with the best-scoring read (or TTS_TAKE=<seed>)

Each read is transcribed back to catch dropped words, and scored on how steady the pitch stays from line to line.
Those numbers only rule reads out. Which of the good ones to use is a listening decision: set TTS_TAKE.
lines.json = [{"id": "n1", "text": "..."}, ...]
Env: TTS_MODEL, TTS_VOICE, TTS_INSTRUCT, TTS_SEEDS, TTS_TAKE, STT_MODEL, ALIGN_MODEL.
"""
import difflib, json, os, re, sys, wave
import numpy as np

TTS_MODEL = os.environ.get('TTS_MODEL', 'mlx-community/Qwen3-TTS-12Hz-1.7B-CustomVoice-bf16')
VOICE = os.environ.get('TTS_VOICE', 'Ryan')
INSTRUCT = os.environ.get('TTS_INSTRUCT', 'A calm, confident documentary narrator, close to the microphone in a treated '
                          'studio. Deep, clear and steady, with real pauses between sentences and clean word endings.')
SEEDS = [int(s) for s in os.environ.get('TTS_SEEDS', '13').split()]
STT_MODEL = os.environ.get('STT_MODEL', 'mlx-community/parakeet-tdt-0.6b-v3')
ALIGN_MODEL = os.environ.get('ALIGN_MODEL', 'mlx-community/Qwen3-ForcedAligner-0.6B-8bit')
NUM = {'one': '1', 'two': '2', 'three': '3', 'sixty': '60', 'fourteen': '14'}


def words(s):
    s = re.sub(r"[^a-z0-9 ]", ' ', s.lower().replace('-', ' ').replace("'", ''))
    return [NUM.get(w, w) for w in s.split()]


def read_wav(path):
    with wave.open(path) as w:
        x = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
        return x.reshape(-1, w.getnchannels()).mean(1), w.getframerate()


def write_wav(path, x, sr):
    with wave.open(path, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype(np.int16).tobytes())


def pitch(x, sr):
    """Median pitch (Hz) of the voiced parts, by autocorrelation."""
    n, out = int(0.04 * sr), []
    for i in range(0, len(x) - n, int(0.02 * sr)):
        f = x[i:i + n] * np.hanning(n)
        if np.sqrt((f ** 2).mean()) < 0.012:
            continue
        a = np.fft.irfft(np.abs(np.fft.rfft(f, 2 * n)) ** 2)[:n]
        lo, hi = int(sr / 350), int(sr / 70)
        k = lo + int(a[lo:hi].argmax())
        if a[k] > 0.45 * a[0]:
            out.append(sr / k)
    return float(np.median(out)) if out else 0.0


def split(x, sr, lines, times):
    """Cuts the read at the quietest point between lines. times = (start, end) for every word of the script."""
    hop = int(0.005 * sr)
    level = np.array([np.sqrt((x[i:i + 2 * hop] ** 2).mean()) for i in range(0, len(x) - 2 * hop, hop)])
    counts = [len(ln['text'].split()) for ln in lines]
    assert sum(counts) == len(times), f'{len(times)} aligned words for {sum(counts)} in the script'
    ends = np.cumsum(counts)
    cuts = [0]
    for e in ends[:-1]:
        # the aligner is good to about 0.08 s, so look a little past both sides of the gap
        a, b = int((times[e - 1][1] - 0.05) * sr / hop), int((times[e][0] + 0.05) * sr / hop)
        b = max(b, a + 4)
        smooth = np.convolve(level[a:b], np.ones(4) / 4, 'same')
        cuts.append((a + int(smooth.argmin())) * hop)
    cuts.append(len(x))
    clips = []
    for a, b in zip(cuts, cuts[1:]):
        loud = np.where(level[a // hop:b // hop] > 10 ** (-46 / 20))[0]
        s = max(a, a + int(loud[0]) * hop - int(0.04 * sr))      # keep the breath of air before the first consonant
        t = min(b, a + int(loud[-1]) * hop + int(0.16 * sr))     # and the whole tail of the last word
        c = x[s:t].copy()
        fi, fo = int(0.008 * sr), int(0.04 * sr)
        c[:fi] *= np.linspace(0, 1, fi); c[-fo:] *= np.linspace(1, 0, fo)
        clips.append(tighten(c, sr))
    return clips


def tighten(c, sr, longest=0.30):
    """Shortens pauses inside a line to `longest` seconds, taking the middle out so both word edges stay whole."""
    hop = int(0.005 * sr)
    quiet = np.array([np.sqrt((c[i:i + 2 * hop] ** 2).mean()) < 10 ** (-42 / 20) for i in range(0, len(c) - 2 * hop, hop)])
    keep, i, fade = [], 0, int(0.01 * sr)
    pos = 0
    while i < len(quiet):
        j = i
        while j < len(quiet) and quiet[j] == quiet[i]:
            j += 1
        if quiet[i] and i > 0 and j < len(quiet) and (j - i) * hop > longest * sr:
            half = int(longest * sr / 2)
            a, b = i * hop + half, j * hop - half
            head = c[pos:a].copy()
            head[-fade:] = head[-fade:] * np.linspace(1, 0, fade) + c[b - fade:b] * np.linspace(0, 1, fade)
            keep.append(head)
            pos = b
        i = j
    keep.append(c[pos:])
    return np.concatenate(keep)


def takes(lines, out, seeds):
    import mlx.core as mx
    from mlx_audio.tts.generate import generate_audio
    from mlx_audio.tts.utils import load_model
    os.makedirs(os.path.join(out, 'takes'), exist_ok=True)
    text, tts = ' '.join(ln['text'] for ln in lines), load_model(TTS_MODEL)
    for seed in seeds:
        mx.random.seed(seed)
        generate_audio(text=text, model=tts, voice=VOICE, instruct=INSTRUCT, temperature=0.7, max_tokens=4096,
                       output_path=os.path.join(out, 'takes'), file_prefix=str(seed), audio_format='wav',
                       join_audio=True, verbose=False)
        mx.clear_cache()
    del tts
    mx.clear_cache()
    return check(lines, out, seeds)


def check(lines, out, seeds):
    """Transcribes, aligns and scores existing reads; writes takes/takes.json, best first."""
    from mlx_audio.stt import load
    from mlx_audio.stt.utils import load_audio
    text = ' '.join(ln['text'] for ln in lines)
    stt, aligner, rep = load(STT_MODEL), load(ALIGN_MODEL), []
    for seed in seeds:
        path = os.path.join(out, 'takes', f'{seed}.wav')
        heard = stt.generate(path).text.strip()
        times = [(w.start_time, w.end_time) for w in aligner.generate(audio=load_audio(path), text=text, language='English')]
        x, sr = read_wav(path)
        clips = split(x, sr, lines, times)
        hz = [pitch(c, sr) for c in clips]
        spread = 12 * np.log2(max(hz) / min(hz)) if min(hz) else 99.0
        rep.append({'take': seed, 'match': round(difflib.SequenceMatcher(None, words(text), words(heard)).ratio(), 3),
                    'spread_semitones': round(float(spread), 1), 'pitch': [round(h) for h in hz],
                    'secs': [round(len(c) / sr, 2) for c in clips], 'heard': heard, 'times': times})
    rep.sort(key=lambda r: (r['match'] < 0.95, r['spread_semitones']))
    json.dump(rep, open(os.path.join(out, 'takes', 'takes.json'), 'w'), indent=1)
    for r in rep:
        print(r['take'], 'match', r['match'], 'spread', r['spread_semitones'], 'st  pitch', r['pitch'], 'secs', r['secs'], file=sys.stderr)
    return rep


def cut(lines, out, seed):
    r = next(t for t in json.load(open(os.path.join(out, 'takes', 'takes.json'))) if str(t['take']) == str(seed))
    x, sr = read_wav(os.path.join(out, 'takes', f'{seed}.wav'))
    for ln, c in zip(lines, split(x, sr, lines, r['times'])):
        write_wav(os.path.join(out, f"{ln['id']}.wav"), c, sr)
    json.dump({k: r[k] for k in ('take', 'match', 'spread_semitones', 'pitch', 'secs', 'heard')},
              open(os.path.join(out, 'tts-report.json'), 'w'), indent=1)


if __name__ == '__main__':
    args = sys.argv[1:]
    cmd = args.pop(0) if args[0] in ('takes', 'check', 'cut') else 'all'
    script, out_dir, rest = json.load(open(args[0])), args[1], args[2:]
    if cmd == 'takes':
        takes(script, out_dir, [int(s) for s in rest] or SEEDS)
    elif cmd == 'check':
        check(script, out_dir, rest)
    elif cmd == 'cut':
        cut(script, out_dir, rest[0])
    else:
        best = takes(script, out_dir, SEEDS)[0]['take']
        cut(script, out_dir, os.environ.get('TTS_TAKE', best))
