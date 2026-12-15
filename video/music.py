#!/usr/bin/env python3
"""The film's score, composed and synthesised here in numpy: no samples, nothing licensed.

One theme at 92 bpm for the whole film: a felt piano and plucked strings (Karplus-Strong), the sound of a small
workshop. The plucks are the type being set: a steady ostinato once the product is on screen.
  story    D minor, piano single notes far away, a low pad, a pluck on every other beat (S01-S05)
  turn     downbeat on the turn (S06): F major, plucks in eighths, a soft bass
  jam      one bar of near silence after the PEANUT sort jams (S08), the Jira hold comes in on the next downbeat
  product  steady major (S07-S14)
  proof    lifted: the figure an octave up (S15-S17)
  recap    the figure in double time (S18)
  close    sparse again, then one held F major chord under the end card (S19)
Scene starts and cue times come from film/film.json, so the arc follows the cut.

    python3 video/music.py [--out PATH]
"""

from __future__ import annotations

import json
import sys
import wave
from pathlib import Path

import numpy as np

SR = 48000
HERE = Path(__file__).resolve().parent
OUT = Path(sys.argv[sys.argv.index("--out") + 1]) if "--out" in sys.argv else HERE / "audio" / "music.wav"
BPM = 92
BEAT = 60 / BPM
BAR = 4 * BEAT
rng = np.random.default_rng(1215)

film = json.loads((HERE / "film" / "film.json").read_text())
S = {s["id"]: s for s in film["scenes"]}
START = {s["id"]: s["start"] for s in film["scenes"]}
TOTAL = sum(s["duration"] for s in film["scenes"])
TURN = START["S06"]
JAM = START["S08"] + S["S08"]["cue"]["peanut"] + 0.15
HOLD_IN = START["S09"]
END_AT = START["S19"] + S["S19"]["cue"]["endAt"]
OFFSET = TURN % BAR                      # a downbeat lands exactly on the turn
NBARS = int((TOTAL - OFFSET) / BAR) + 2


def midi(n: float) -> float:
    return 440.0 * 2 ** ((n - 69) / 12)


def env(n: int, a: float, r: float) -> np.ndarray:
    e = np.ones(n)
    na, nr = min(n, int(a * SR)), min(n, int(r * SR))
    if na:
        e[:na] = np.linspace(0, 1, na)
    if nr:
        e[-nr:] *= np.linspace(1, 0, nr)
    return e


def piano(note: int, dur: float, vel: float) -> np.ndarray:
    """Felt piano: inharmonic partials, soft hammer, upper partials dying fast."""
    f, n = midi(note), int(dur * SR)
    t = np.arange(n) / SR
    y = np.zeros(n)
    for h, a in ((1, 1.0), (2, 0.38), (3, 0.15), (4, 0.07), (5, 0.04)):
        fh = f * h * (1 + 0.0004 * h * h)
        y += a * np.sin(2 * np.pi * fh * t) * np.exp(-t * (1.0 + 1.7 * h + f / 800))
    thud = rng.standard_normal(n) * np.exp(-t * 110) * 0.03
    return (y + thud) * vel * env(n, 0.008, 0.15)


def pluck(note: int, dur: float, vel: float, bright: float = 0.5) -> np.ndarray:
    """Karplus-Strong plucked string."""
    f = midi(note)
    n = int(dur * SR)
    p = max(2, int(SR / f))
    buf = rng.uniform(-1, 1, p) * vel
    # soften the excitation for a nylon-ish tone
    buf = np.convolve(buf, np.ones(3) / 3, mode="same")
    damp = 0.994 - (1 - bright) * 0.006
    blocks = []
    for _ in range(n // p + 1):
        blocks.append(buf.copy())
        buf = damp * 0.5 * (buf + np.roll(buf, -1))
    out = np.concatenate(blocks)[:n]
    return out * env(n, 0.002, 0.08)


def bass(note: int, dur: float, vel: float) -> np.ndarray:
    f, n = midi(note), int(dur * SR)
    t = np.arange(n) / SR
    y = np.sin(2 * np.pi * f * t) + 0.18 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t * 3)
    return y * vel * env(n, 0.02, 0.25) * np.exp(-t * 0.6)


def pad(notes: list[int], dur: float, bright: float, vel: float) -> np.ndarray:
    n = int(dur * SR)
    t = np.arange(n) / SR
    y = np.zeros(n)
    for note in notes:
        for det in (-0.07, 0.0, 0.06):
            f = midi(note + det)
            ph = rng.uniform(0, 2 * np.pi)
            for h in range(1, 6):
                y += np.sin(2 * np.pi * f * h * t + ph * h) * (bright ** (h - 1)) / h
    y /= max(1, len(notes) * 3)
    return y * vel * env(n, min(1.4, dur * 0.4), min(1.4, dur * 0.4))


def level(t: float) -> int:
    """0 story, 1 product, 2 proof, 3 recap, -1 the jam's silent bar."""
    if JAM <= t < HOLD_IN + 0.05:
        return -1
    if t < TURN - 0.02 or t >= START["S19"]:
        return 0
    if t >= START["S18"] - 0.02:
        return 3
    if START["S15"] <= t < START["S18"]:
        return 2
    return 1


MINOR = [(38, [62, 65, 69]), (34, [62, 65, 70]), (41, [60, 65, 69]), (36, [60, 64, 67])]   # Dm  Bb  F  C
MAJOR = [(41, [60, 65, 69]), (38, [62, 65, 69]), (34, [62, 65, 70]), (36, [60, 64, 67])]   # F  Dm  Bb  C
FIGURE = [0, 2, 1, 2, 0, 1, 2, 1]

L = np.zeros(int((TOTAL + 4) * SR))
R = np.zeros_like(L)


def put(y: np.ndarray, at: float, gain: float, pan: float = 0.0) -> None:
    a = int(max(0, at) * SR)
    y = y[: max(0, len(L) - a)]
    L[a:a + len(y)] += y * gain * (1 - max(0, pan))
    R[a:a + len(y)] += y * gain * (1 + min(0, pan))


for b in range(-(int(OFFSET / BAR) + 1), NBARS):
    bt = OFFSET + b * BAR
    if bt < -0.01 or bt >= END_AT - 0.05:
        continue
    lv = level(bt + 0.02)
    major = TURN - 0.05 <= bt < START["S19"]
    root, tones = (MAJOR if major else MINOR)[b % 4]
    if lv == -1:
        continue
    bright = {0: 0.3, 1: 0.42, 2: 0.52, 3: 0.58}[lv]
    put(pad(tones if lv else tones[:2], BAR * 1.25, bright, 1.0), bt, 0.07 if lv == 0 else 0.085 if lv == 1 else 0.11)
    # plucks: the type being set
    steps = {0: 4, 1: 8, 2: 8, 3: 16}[lv]
    for j in range(steps):
        if lv == 0 and j % 2:
            continue
        tt = bt + j * BAR / steps
        if level(tt + 0.01) == -1:
            continue
        tone = tones[FIGURE[j % 8] % len(tones)] - 12 + (12 if (lv >= 2 and j % 4 == 3) else 0)
        put(pluck(tone, BEAT * 1.4, 0.9 if j % 4 == 0 else 0.65, 0.45 + 0.1 * lv), tt, 0.16 if lv else 0.12, pan=0.3 if j % 2 else -0.3)
    if lv == 0:
        put(piano(tones[0] + 12, BAR, 0.6), bt + BEAT * (b % 2), 0.15, pan=-0.2)
        continue
    put(bass(root - 12 if root > 40 else root, BEAT * 1.6, 1.0), bt, 0.26)
    put(bass(root - 12 if root > 40 else root, BEAT * 0.9, 0.7), bt + BEAT * 2.5, 0.16)
    # the piano melody on beats 1 and 3, the octave up when lifted
    for k, deg in enumerate((2, 1) if lv < 3 else (2, 1, 0, 1)):
        n = len((2, 1) if lv < 3 else (2, 1, 0, 1))
        tt = bt + k * BAR / n
        if level(tt + 0.01) == -1:
            continue
        put(piano(tones[deg] + 12 + (12 if lv >= 2 else 0), BEAT * 2.2, 0.8), tt, 0.13, pan=0.15)

# the turn: a soft swell into S06
n = int(2.4 * SR)
put(pad([60, 65, 69, 72], 2.4, 0.5, 1.0) * (np.arange(n) / SR / 2.4) ** 2, TURN - 2.4, 0.11)
# the jam: a low muted thud is in the effects track; the music holds one bar of quiet with only a far pad
put(pad([50, 57], HOLD_IN - JAM + 0.3, 0.2, 1.0), JAM, 0.03)
# the end card: one held F major chord, struck, then higher
for j, nn in enumerate([41, 48, 53, 57, 60, 65]):
    put(piano(nn + 12, 6.0, 0.95), END_AT + j * 0.014, 0.2, pan=(j - 2.5) * 0.12)
put(pad([53, 57, 60, 65], max(1.0, TOTAL - END_AT), 0.5, 1.0), END_AT, 0.13)
put(bass(29, 4.5, 1.0), END_AT, 0.3)
if END_AT + 2 * BAR < TOTAL - 0.5:
    for j, nn in enumerate([60, 65, 69, 72]):
        put(pluck(nn, 3.0, 0.8, 0.6), END_AT + 2 * BAR + j * 0.06, 0.13, pan=(j - 1.5) * 0.2)

mix = np.stack([L, R], axis=1)[: int((TOTAL + 0.3) * SR)]
gain = np.ones(len(mix))
r0, c0, e0 = int(START["S18"] * SR), int(START["S19"] * SR), int(END_AT * SR)
gain[r0:c0] = np.linspace(1.0, 1.3, c0 - r0)
gain[e0:] = 1.9
mix *= gain[:, None]
k = np.array([0.25, 0.5, 0.25])
for c in range(2):
    mix[:, c] = np.convolve(mix[:, c], k, mode="same")
fi, fo = int(1.5 * SR), int(1.4 * SR)
mix[:fi] *= np.linspace(0, 1, fi)[:, None]
mix[-fo:] *= np.linspace(1, 0, fo)[:, None] ** 1.5
mix *= 0.5 / max(1e-9, np.abs(mix).max())
OUT.parent.mkdir(parents=True, exist_ok=True)
with wave.open(str(OUT), "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes((np.clip(mix, -1, 1) * 32767).astype(np.int16).tobytes())
print(f"wrote {OUT} ({len(mix) / SR:.2f} s, {BPM} bpm, downbeat on the turn at {TURN:.2f} s, jam bar {JAM:.2f}-{HOLD_IN:.2f} s)")
