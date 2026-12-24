"""
Makes the computer-voice clips for the spoken lines (the default voices, used where nobody has recorded one).

    node tools/lines.mjs > art/out/spoken.json
    HF_HOME=<cache folder> <python with torch + transformers> art/make_voices.py

The voice is Meta's MMS text-to-speech model for Bangla (facebook/mms-tts-ben). Its licence is CC-BY-NC 4.0:
free to use, but NOT in something that earns money. Recordings made by people (record.html) have no such limit
and always win over these clips. One plain voice is bent into four: dadu (lower, slower, a little shaky), a kid
(higher, quicker; the game then plays each kid a bit higher or lower), dadi and the hawker.
Needs ffmpeg with the rubberband filter.
"""
import json, os, subprocess, sys, tempfile, wave
import numpy as np, torch
from transformers import AutoTokenizer, VitsModel

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "packages", "client", "public", "voice")
SHAPE = {
    "dadu": "rubberband=pitch=0.80:tempo=0.93,tremolo=f=6.5:d=0.2,bass=g=3,loudnorm=I=-15:TP=-1.5",
    "kid": "rubberband=pitch=1.45:tempo=1.1,treble=g=2,loudnorm=I=-16:TP=-1.5",
    "dadi": "rubberband=pitch=1.22:tempo=0.96,tremolo=f=6:d=0.15,loudnorm=I=-15:TP=-1.5",
    "hawker": "rubberband=pitch=1.04:tempo=1.04,treble=g=3,loudnorm=I=-15:TP=-1.5",
}
only = set(sys.argv[1:])  # optional: ids to make again

lines = json.load(open(os.path.join(ROOT, "art", "out", "spoken.json"), encoding="utf-8"))
list_path = os.path.join(OUT, "voice.json")
book = json.load(open(list_path, encoding="utf-8")) if os.path.exists(list_path) else {}
book.setdefault("clips", {})
book.setdefault("lines", {})
model = VitsModel.from_pretrained("facebook/mms-tts-ben")
tok = AutoTokenizer.from_pretrained("facebook/mms-tts-ben")
model.noise_scale = 0.8  # a bit livelier than the default
rate = model.config.sampling_rate
made = 0
with tempfile.TemporaryDirectory() as tmp:
    for n, line in enumerate(lines):
        cid = line["id"]
        if book["clips"].get(cid, {}).get("by") == "me":
            continue  # a person recorded this one: leave it alone
        if only and cid not in only:
            continue
        torch.manual_seed(1000 + n)
        with torch.no_grad():
            wav = model(**tok(line["text"], return_tensors="pt")).waveform[0].numpy()
        raw = os.path.join(tmp, cid + ".wav")
        with wave.open(raw, "wb") as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate)
            w.writeframes((np.clip(wav, -1, 1) * 32767).astype(np.int16).tobytes())
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", raw, "-af", SHAPE[line["who"]], "-ac", "1", "-ar", "44100", "-b:a", "56k", os.path.join(OUT, cid + ".mp3")], check=True)
        book["clips"][cid] = {"f": cid + ".mp3", "by": "pc"}
        made += 1
json.dump(book, open(list_path, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(f"{made} clips made in {OUT}")
