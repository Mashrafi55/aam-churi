#!/usr/bin/env python3
"""Original game music (our own compositions), rendered with the free GeneralUser GS soundfont.

    /mnt/Work/Projects/video-tools/venv/bin/python art/make_music.py
writes packages/client/public/audio/{calm,chase}.ogg  (seamless loops)

Each piece is written as text: "C5:.5" = note C5 for half a beat, "r:1" = rest one beat,
"C4+E4+G4:2" = a chord. Instruments are General MIDI program numbers.
"""
import os
import subprocess

import numpy as np
import soundfile as sf

import sf2

HERE = os.path.dirname(os.path.abspath(__file__))
SF2 = "/mnt/Work/Projects/video-tools/soundfonts/GeneralUser-GS.sf2"
OUT = os.path.join(HERE, "..", "packages", "client", "public", "audio")
SR = sf2.SR
NOTE = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}


def midi(n):
    k, i = NOTE[n[0]], 1
    while n[i] in "#b":
        k += 1 if n[i] == "#" else -1
        i += 1
    return k + 12 * (int(n[i:]) + 1)


def seq(s, start=0.0):
    out, b = [], start
    for tok in s.split():
        n, d = tok.split(":")
        d = float(d)
        if n != "r":
            for x in n.split("+"):
                out.append((b, d, midi(x)))
        b += d
    return out


def triad(name, octave=3):
    minor = name.endswith("m")
    root = midi(name.rstrip("m") + str(octave))
    return [root, root + (3 if minor else 4), root + 7]


# ------------------------------------------------------------------ calm: "Dupur Bela" (afternoon)
def calm():
    """D major pentatonic (the five notes D E F# A B, common in Bangla folk tunes), 96 bpm, sleepy and sneaky:
    flute tune, plucked strings like a dotara, soft hand drums, round bass."""
    chords = "D D G A Bm Bm G A D G Bm A D Bm A D".split()
    mel = ("D5:1 F#5:.5 A5:.5 B5:1 A5:1 F#5:.5 E5:.5 D5:1 E5:2 F#5:1 A5:.5 B5:.5 D6:1 B5:1 A5:.5 F#5:.5 E5:1 D5:2 "
           "B4:1 D5:.5 E5:.5 F#5:1 E5:1 D5:.5 B4:.5 A4:1 B4:2 D5:1 E5:.5 F#5:.5 A5:1 F#5:1 E5:.5 D5:.5 E5:1 D5:2 "
           "A5:1 B5:.5 D6:.5 E6:1 D6:1 B5:.5 A5:.5 F#5:1 A5:2 B5:1 A5:.5 F#5:.5 E5:1 F#5:1 A5:.5 B5:.5 A5:1 F#5:2 "
           "D5:1 F#5:.5 A5:.5 B5:1 D6:1 B5:.5 A5:.5 F#5:1 E5:2 F#5:.5 E5:.5 D5:.5 B4:.5 A4:1 B4:1 D5:1 E5:1 D5:2")
    pluck, bass, drums = [], [], []
    for bar, ch in enumerate(chords):
        b0 = bar * 4
        r, t, f = triad(ch, 3)
        for i, k in enumerate((r, f, t + 12, f, r + 12, f, t + 12, f)):  # rolling plucked pattern
            pluck.append((b0 + i * 0.5, 0.4, k))
        bass += [(b0, 1.4, r - 12), (b0 + 2, 0.9, f - 12), (b0 + 3, 0.9, r - 12)]
        drums += [(b0, 0.2, 64), (b0 + 1.5, 0.2, 63), (b0 + 2, 0.2, 64), (b0 + 3, 0.2, 62), (b0 + 3.5, 0.2, 63)]  # congas, like a soft tabla
        drums += [(b0 + i + 0.5, 0.1, 70) for i in range(4)]  # shaker
    return 96, 64, [
        (73, seq(mel), 88, 0.8, -0.05),     # flute
        (105, pluck, 70, 0.5, 0.25),        # banjo = closest to a dotara
        (32, bass, 85, 0.75, 0.0),          # acoustic bass
        (-1, drums, 70, 0.5, 0.0),
    ]


# ------------------------------------------------------------------ chase: "Dadu Uthse!" (dadu is up)
def chase():
    """Same five notes, 168 bpm: fast sitar runs, thumping dhol-style drums, claps, pumping bass."""
    chords = "D D G A Bm Bm G A D D G A Bm G A D".split()
    mel = ("D5:.5 D5:.5 F#5:.5 A5:.5 B5:.5 A5:.5 F#5:.5 A5:.5 D6:1 B5:.5 A5:.5 F#5:1 E5:1 D5:.5 D5:.5 F#5:.5 A5:.5 B5:.5 D6:.5 B5:.5 A5:.5 F#5:1 E5:1 D5:2 "
           "B4:.5 B4:.5 D5:.5 E5:.5 F#5:.5 E5:.5 D5:.5 E5:.5 F#5:1 A5:.5 F#5:.5 E5:1 D5:1 B4:.5 B4:.5 D5:.5 E5:.5 F#5:.5 A5:.5 F#5:.5 E5:.5 D5:1 E5:1 B4:2 "
           "A5:.5 A5:.5 B5:.5 D6:.5 E6:.5 D6:.5 B5:.5 D6:.5 E6:1 D6:.5 B5:.5 A5:1 F#5:1 A5:.5 A5:.5 B5:.5 D6:.5 E6:.5 F#6:.5 E6:.5 D6:.5 B5:1 A5:1 F#5:2 "
           "D6:.5 B5:.5 A5:.5 F#5:.5 E5:.5 F#5:.5 A5:.5 B5:.5 D6:1 D6:1 B5:1 A5:1 F#5:.5 E5:.5 D5:.5 E5:.5 F#5:.5 A5:.5 B5:.5 A5:.5 D6:1 A5:1 D6:1 r:1")
    stabs, bass, drums = [], [], []
    for bar, ch in enumerate(chords):
        b0 = bar * 4
        r, t, f = triad(ch, 4)
        for x in (0.5, 1.5, 2.5, 3.5):
            stabs += [(b0 + x, 0.2, k) for k in (r, t, f)]
        for i in range(8):
            bass.append((b0 + i * 0.5, 0.35, r - 24 if i % 2 == 0 else r - 12))
        drums += [(b0, 0.2, 36), (b0 + 1.5, 0.2, 36), (b0 + 2, 0.2, 36), (b0 + 3.5, 0.2, 36)]  # dhol low side
        drums += [(b0 + x, 0.15, 45) for x in (0.5, 1, 2.5, 3)]                             # dhol high side (tom)
        drums += [(b0 + 1, 0.2, 39), (b0 + 3, 0.2, 39)]                                     # claps
        drums += [(b0 + i * 0.5, 0.1, 54) for i in range(8)]                                # tambourine
        if bar % 4 == 3:
            drums += [(b0 + 3 + i * 0.25, 0.1, 45) for i in range(4)]
    return 168, 64, [
        (104, seq(mel), 95, 0.8, 0.0),      # sitar
        (73, seq(mel), 70, 0.3, 0.15),      # flute doubles it quietly
        (105, stabs, 70, 0.4, -0.25),
        (33, bass, 95, 0.8, 0.0),
        (-1, drums, 92, 0.65, 0.0),
    ]


def render(piece):
    sfont = render.sf = getattr(render, "sf", None) or sf2.SF2(SF2)
    bpm, beats, tracks = piece()
    spb = 60.0 / bpm
    period = int(beats * spb * SR)
    loops = 3  # render 3 times and keep the middle: it already contains the echo tail of the one before
    out = np.zeros((period * loops + 3 * SR, 2), np.float32)
    for prog, notes, vel, gain, pan in tracks:
        bank = 128 if prog == -1 else 0
        for lp in range(loops):
            for b, d, k in notes:
                x = sfont.note(bank, 0 if prog == -1 else prog, k, vel, d * spb * 0.95, gain)
                if pan:
                    x = x * np.array([np.sqrt(1 - pan), np.sqrt(1 + pan)], np.float32)
                i = lp * period + int(b * spb * SR)
                m = min(len(x), len(out) - i)
                out[i:i + m] += x[:m]
    out = reverb(out)
    loop = out[period:2 * period]
    return loop * (0.7 / max(1e-6, np.abs(loop).max()))


def reverb(x, secs=1.4, wet=0.2):
    rng = np.random.default_rng(7)
    m = int(secs * SR)
    t = np.arange(m) / SR
    ir = rng.standard_normal((m, 2)).astype(np.float32) * np.exp(-t * 6.9 / secs)[:, None]
    ir[: int(0.012 * SR)] = 0
    ir /= np.sqrt((ir ** 2).sum(0))
    L = len(x) + m
    nf = 1 << (L - 1).bit_length()
    y = np.fft.irfft(np.fft.rfft(x, nf, axis=0) * np.fft.rfft(ir, nf, axis=0), nf, axis=0)[: len(x)]
    return (x * (1 - wet) + y * wet * 1.4).astype(np.float32)


os.makedirs(OUT, exist_ok=True)
for name, piece in (("calm", calm), ("chase", chase)):
    wav = os.path.join(OUT, f"_{name}.wav")
    sf.write(wav, render(piece), SR)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav, "-c:a", "libvorbis", "-q:a", "4", os.path.join(OUT, f"{name}.ogg")], check=True)
    # iPhones can't play .ogg, so keep an .mp3 copy as a fallback
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav, "-c:a", "libmp3lame", "-q:a", "5", os.path.join(OUT, f"{name}.mp3")], check=True)
    os.remove(wav)
    print(name, "done")
