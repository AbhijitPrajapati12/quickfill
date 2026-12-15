"""Synthesize a calm, royalty-free lo-fi background track for the intro (no samples, no licences).

Writes promo/out/music.wav (44.1 kHz stereo, 16-bit). Length matches the video (49.6 s).
Bars are 2.5 s (96 BPM, 4/4). Bars before DROP are pad + bass only (the "problem" scenes), drums come in
at DROP (logo reveal), and the last bar rings out on the tonic for the outro.
"""
from pathlib import Path
import wave

import numpy as np

SR = 44100
DUR = 49.6
DROP = 5  # bar where drums/arp come in (12.5 s, the logo reveal)
BPM = 96
BEAT = 60 / BPM
BAR = 4 * BEAT
N = int(SR * DUR)
rng = np.random.default_rng(7)

OUT = Path(__file__).resolve().parent / "out"
OUT.mkdir(exist_ok=True)


def hz(midi):
    return 440.0 * 2 ** ((midi - 69) / 12)


def t_arr(n):
    return np.arange(n) / SR


L = np.zeros(N)
R = np.zeros(N)


def add(sig, start, pan=0.0, gain=1.0):
    i = int(start * SR)
    if i >= N:
        return
    sig = sig[: N - i] * gain
    L[i : i + len(sig)] += sig * np.sqrt(0.5 * (1 - pan))
    R[i : i + len(sig)] += sig * np.sqrt(0.5 * (1 + pan))


# Chords (MIDI): Cmaj9, Am9, Fmaj7(#11-ish), G6sus — warm and unresolved until the end.
CHORDS = [
    [48, 55, 59, 62, 64],  # C  G  B  D  E
    [45, 52, 55, 59, 60],  # A  E  G  B  C
    [41, 48, 52, 57, 59],  # F  C  E  A  B
    [43, 50, 55, 57, 62],  # G  D  G  A  D
]
BARS = int(np.ceil(DUR / BAR))


def pad_note(f, length):
    t = t_arr(int(length * SR))
    sig = np.zeros_like(t)
    for det in (-0.12, 0.0, 0.11):  # gentle chorus
        ff = f * 2 ** (det / 12)
        sig += np.sin(2 * np.pi * ff * t) + 0.32 * np.sin(2 * np.pi * 2 * ff * t) + 0.1 * np.sin(2 * np.pi * 3 * ff * t)
    att, rel = 0.9, 1.4
    env = np.minimum(1, t / att) * np.minimum(1, np.maximum(0, (length - t) / rel))
    return sig * env / 3


def pluck(f, length=0.9):
    t = t_arr(int(length * SR))
    sig = np.sin(2 * np.pi * f * t) + 0.45 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t * 9) + 0.2 * np.sin(2 * np.pi * 3 * f * t) * np.exp(-t * 14)
    env = np.exp(-t * 5.5) * np.minimum(1, t / 0.004)
    return sig * env


def bass(f, length):
    t = t_arr(int(length * SR))
    sig = np.sin(2 * np.pi * f * t) + 0.25 * np.sin(2 * np.pi * 2 * f * t)
    env = np.minimum(1, t / 0.01) * np.exp(-t * 1.6)
    return sig * env


def kick():
    t = t_arr(int(0.45 * SR))
    f = 45 + 85 * np.exp(-t * 28)
    ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * np.exp(-t * 7.5)


def hat():
    t = t_arr(int(0.08 * SR))
    n = rng.standard_normal(len(t))
    n = np.diff(n, prepend=0)  # crude high-pass
    return n * np.exp(-t * 60)


def snap():
    t = t_arr(int(0.25 * SR))
    n = rng.standard_normal(len(t))
    body = np.sin(2 * np.pi * 190 * t) * np.exp(-t * 30)
    return (n * 0.6 * np.exp(-t * 22) + body * 0.5)


for b in range(BARS):
    start = b * BAR
    last = b == BARS - 1
    ch = CHORDS[0] if last else CHORDS[b % 4]
    length = (DUR - start + 0.5) if last else BAR + 0.6
    # pad
    for k, m in enumerate(ch[1:]):
        add(pad_note(hz(m), length), start, pan=(-0.4 + 0.2 * k), gain=0.07)
    # bass
    if b >= 1:
        add(bass(hz(ch[0] - 12 if ch[0] > 45 else ch[0]), BEAT * 2), start, gain=0.22)
        if not last:
            add(bass(hz(ch[0] - 12 if ch[0] > 45 else ch[0]), BEAT * 2), start + 2.5 * BEAT, gain=0.16)
    # arp (eighth notes), from bar 2
    if DROP <= b and not last:
        tones = [ch[1] + 12, ch[2] + 12, ch[3] + 12, ch[4] + 12, ch[3] + 12, ch[2] + 12, ch[4] + 12, ch[3] + 24]
        for i, m in enumerate(tones):
            if b < DROP + 2 and i % 2:  # sparser at first
                continue
            add(pluck(hz(m)), start + i * BEAT / 2, pan=0.35 if i % 2 else -0.25, gain=0.085)
    # drums, from bar 2 until the outro bar
    if DROP <= b and not last:
        add(kick(), start, gain=0.5)
        add(kick(), start + 2.5 * BEAT, gain=0.35)
        add(kick(), start + 2 * BEAT, gain=0.42) if b % 2 else None
        if b >= DROP + 1:
            add(snap(), start + BEAT, gain=0.11, pan=0.05)
            add(snap(), start + 3 * BEAT, gain=0.11, pan=0.05)
        for i in range(8):
            add(hat(), start + i * BEAT / 2 + (0.018 if i % 2 else 0), pan=0.3, gain=0.05 if i % 2 else 0.03)
    if last:
        # a soft chime to land the outro
        for k, m in enumerate([72, 76, 79, 83, 86]):
            add(pluck(hz(m), 3.0) * 0.8, start + k * 0.12, pan=-0.3 + 0.15 * k, gain=0.07)


def reverb(x, seconds=2.2, mix=0.22, seed=0):
    r = np.random.default_rng(seed)
    n = int(seconds * SR)
    t = t_arr(n)
    ir = r.standard_normal(n) * np.exp(-t * 3.2)
    # darken the tail with a simple one-pole low-pass
    a = 0.86
    for i in range(1, n):
        ir[i] = a * ir[i - 1] + (1 - a) * ir[i]
    ir /= np.sqrt(np.sum(ir**2))
    size = 1 << int(np.ceil(np.log2(len(x) + n)))
    wet = np.fft.irfft(np.fft.rfft(x, size) * np.fft.rfft(ir, size), size)[: len(x)]
    return (1 - mix) * x + mix * wet * 3


L = reverb(L, seed=1)
R = reverb(R, seed=2)

# gentle tape-ish saturation, fades, normalize to -1 dBFS
mix = np.stack([L, R], axis=1)
mix = np.tanh(mix * 1.6) / 1.6
t = t_arr(N)
fade = np.minimum(1, t / 1.2) * np.minimum(1, np.maximum(0, (DUR - t) / 3.0))
mix *= fade[:, None]
mix *= 10 ** (-1 / 20) / np.max(np.abs(mix))

pcm = (mix * 32767).astype("<i2")
with wave.open(str(OUT / "music.wav"), "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print("wrote", OUT / "music.wav")
