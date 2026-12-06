"""
Narration for the demo video with a local open-source TTS model (Qwen3-TTS 1.7B via mlx-audio on Apple Silicon).
Every line is transcribed back with a speech-recognition model (Parakeet) and regenerated if words were dropped or
garbled, since LLM-based TTS can occasionally skip words.
Usage: python tts.py lines.json out_dir      (writes out_dir/<id>.wav and out_dir/tts-report.json)
       lines.json = [{"id": "n1", "text": "..."}, ...]
Env: TTS_MODEL, TTS_VOICE, TTS_INSTRUCT, STT_MODEL.
"""
import difflib, json, os, re, sys, wave
import mlx.core as mx
from mlx_audio.tts.generate import generate_audio
from mlx_audio.tts.utils import load_model as load_tts
from mlx_audio.stt.utils import load_model as load_stt

TTS_MODEL = os.environ.get('TTS_MODEL', 'mlx-community/Qwen3-TTS-12Hz-1.7B-CustomVoice-bf16')
VOICE = os.environ.get('TTS_VOICE', 'Ryan')
INSTRUCT = os.environ.get('TTS_INSTRUCT', 'Confident esports trailer narrator. Clear, energetic, natural pacing.')
STT_MODEL = os.environ.get('STT_MODEL', 'mlx-community/parakeet-tdt-0.6b-v3')
NUM = {'one': '1', 'two': '2', 'three': '3', 'sixty': '60'}

def words(s):
    s = re.sub(r"[^a-z0-9 ]", ' ', s.lower().replace('-', ' ').replace("'", ''))
    return [NUM.get(w, w) for w in s.split()]

def main():
    lines = json.load(open(sys.argv[1]))
    out = sys.argv[2]
    tts, stt = load_tts(TTS_MODEL), load_stt(STT_MODEL)
    report = []
    for ln in lines:
        final = os.path.join(out, f"{ln['id']}.wav")
        stamp = os.path.join(out, f"{ln['id']}.txt")
        if os.path.exists(final) and os.path.exists(stamp):  # cached from an earlier run with the same text and voice
            cached = json.load(open(stamp))
            if cached.get('text') == ln['text'] and cached.get('voice') == [TTS_MODEL, VOICE, INSTRUCT]:
                report.append(cached['report'])
                continue
        best = (0.0, None, '')
        for attempt in range(4):
            prefix = f"{ln['id']}_try{attempt}"
            generate_audio(text=ln['text'], model=tts, voice=VOICE, instruct=INSTRUCT, output_path=out,
                           file_prefix=prefix, audio_format='wav', verbose=False)
            path = os.path.join(out, f'{prefix}.wav')
            if not os.path.exists(path):
                path = os.path.join(out, f'{prefix}_000.wav')
            heard = stt.generate(path).text.strip()
            score = difflib.SequenceMatcher(None, words(ln['text']), words(heard)).ratio()
            with wave.open(path) as wf:
                secs = wf.getnframes() / wf.getframerate()
            if secs / max(1, len(words(ln['text']))) > 0.5:  # long hesitations: a natural read is ~0.35 s/word
                score -= 0.2
            if score > best[0]:
                best = (score, path, heard)
            if score >= 0.95:
                break
            mx.clear_cache()
        os.replace(best[1], final)
        for f in os.listdir(out):
            if f.startswith(f"{ln['id']}_try"):
                os.remove(os.path.join(out, f))
        rep = {'id': ln['id'], 'match': round(best[0], 3), 'heard': best[2], 'file': final}
        json.dump({'text': ln['text'], 'voice': [TTS_MODEL, VOICE, INSTRUCT], 'report': rep}, open(stamp, 'w'))
        report.append(rep)
        print(f"{ln['id']} match={best[0]:.3f} heard: {best[2]}", file=sys.stderr)
    json.dump(report, open(os.path.join(out, 'tts-report.json'), 'w'), indent=1)

if __name__ == '__main__':
    main()
