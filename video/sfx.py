#!/usr/bin/env python3
"""Every effect cue, derived from film/film.json, then one effects track via tools/sfx_synth.py.

    python3 video/sfx.py     # -> audio/sfx_cues.json, audio/sfx_track.wav

Sounds: the synthesised kit (tools/sfx_synth.py kit), two made here (the wooden click of a sort landing, the low
muted thud of the jam, and a rain of small sorts), and one style of the CC0 uisfx interface library ("mechanical")
for the clicks inside the app. One sound per meaningful event, 6-12 dB under the voice.
"""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
AUD = HERE / "audio"
KIT = AUD / "sfx"
PY = sys.executable
SR = 48000
UISFX = Path.home() / "tools/video-stack/craft/video-director/real-sfx/vendor/node_modules/uisfx/sounds/mechanical"
UI = {"ui_click": "press", "ui_send": "send", "ui_blocked": "blocked", "ui_error": "error", "ui_success": "success", "ui_scan": "scanning", "ui_type": "typing"}
rng = np.random.default_rng(15)


def write(path: Path, x: np.ndarray) -> None:
    x = x / (np.abs(x).max() + 1e-9) * 0.9
    st = np.stack([x, x], axis=1)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((st * 32767).astype(np.int16).tobytes())


def own_kit() -> None:
    t = np.arange(int(0.18 * SR)) / SR
    # a sort set into the stick: two damped wood modes and a short noise tick
    wood = (np.sin(2 * np.pi * 820 * t) * np.exp(-t * 60) + 0.6 * np.sin(2 * np.pi * 1730 * t) * np.exp(-t * 90)
            + rng.standard_normal(len(t)) * np.exp(-t * 600) * 0.5)
    write(KIT / "woodclick.wav", wood)
    t = np.arange(int(0.9 * SR)) / SR
    # the jam: a low muted thud with a short metallic buzz from the stick
    thud = np.sin(2 * np.pi * 55 * t * (1 - 0.15 * t)) * np.exp(-t * 7) + 0.25 * np.sin(2 * np.pi * 310 * t) * np.exp(-t * 18) * np.sin(2 * np.pi * 38 * t)
    thud += np.convolve(rng.standard_normal(len(t)), np.ones(40) / 40, mode="same") * np.exp(-t * 25) * 0.8
    write(KIT / "jam.wav", thud)
    # a rain of small sorts falling into the case (1.6 s)
    n = int(1.9 * SR)
    rain = np.zeros(n)
    for k in range(160):
        a = int((rng.uniform(0, 1.5) ** 0.8) * SR)
        f = rng.uniform(1800, 3600)
        tt = np.arange(int(0.03 * SR)) / SR
        g = np.sin(2 * np.pi * f * tt) * np.exp(-tt * 300) * rng.uniform(0.2, 0.6)
        rain[a:a + len(g)] += g[: n - a]
    write(KIT / "sortrain.wav", rain)


def main() -> None:
    film = json.loads((HERE / "film" / "film.json").read_text())
    KIT.mkdir(parents=True, exist_ok=True)
    if not (KIT / "hit.wav").exists():
        subprocess.run([PY, str(HERE / "tools" / "sfx_synth.py"), "kit", str(KIT)], check=True, cwd=AUD)
    own_kit()
    for name, src in UI.items():
        shutil.copy2(UISFX / f"{src}.mp3", KIT / f"{name}.mp3")

    cues: list[dict] = []

    def add(t: float, sfx: str, db: float, align: str = "peak") -> None:
        cues.append({"t": round(t, 3), "sfx": sfx, "db": db, "align": align})

    def inverse(play: list, ft: float):
        for (a, fa), (b, fb) in zip(play, play[1:]):
            if fa <= ft <= fb and fb > fa:
                return a + (ft - fa) / (fb - fa) * (b - a)
        return None

    lift_starts = {round(l["at"] + 0.35, 1) for l in film["lifts"]}
    for l in film["lifts"]:
        add(l["at"] + l["dur"] * 0.45, "whoosh", -16)
        add(l["at"] + l["dur"] * 0.93, "woodclick", -9)

    for i, s in enumerate(film["scenes"]):
        st, dur, c = s["start"], s["duration"], s.get("cue", {})
        ty = s["type"]
        if i > 0 and round(st, 1) not in lift_starts and ty != "screen":
            add(st - 0.1, "whoosh", -19)
        if ty == "case":
            add(st + c["peanuts"] + 0.3, "woodclick", -12)
            for j in range(0, 11, 3):
                add(st + c["eleven"] + j * 0.07 + 0.2, "tick", -20)
            add(st + c["label"] + 0.1, "woodclick", -15)
        elif ty == "line":
            add(st + c["nobody"], "ping", -19)
        elif ty == "study":
            for j in range(3):  # the case fills while the voice counts
                add(st + 0.9 + j * 1.8, "sortrain", -19, "start")
            add(st + c["why"] + 0.1, "tick", -15)
            add(st + c["stated"] + 0.9, "hit", -15)
            add(st + c["covered"] + 0.3, "tick", -14)
        elif ty == "before":
            for k in ("inbox", "recipe", "printer"):
                add(st + c[k] - 0.1, "tick", -17)
            add(st + c["nothing"] + 0.5, "ui_blocked", -17)
        elif ty == "turn":
            add(st + c["jira"], "shimmer", -16)
        elif ty == "tree":
            for k in ("ingredient", "harvest", "honey", "contains"):
                add(st + c[k], "tick", -18)
            for k in ("wheat", "milk", "soy"):
                add(st + c[k] + 0.25, "woodclick", -11)
            add(st + c["peanut"] + 0.02, "jam", -6)
            add(st + c["peanut"] + 0.9, "hit", -14)
        elif ty == "split":
            add(st + c["rules"] - 0.2, "whoosh", -18)
            add(st + c["invented"] + 0.7, "hit", -15)
        elif ty == "proof1":
            add(st + c["found"], "riser", -16, "end")
            add(st + c["found"] + 1.6, "hit", -10)
        elif ty == "proof2":
            for k in ("changed", "swaps", "modelcaught"):
                add(st + c[k] + 0.3, "tick", -16)
            add(st + c["rulescaught"] + 0.9, "hit", -12)
        elif ty == "hood":
            for n in s["nodes"]:
                add(st + n["at"], "tick", -17)
            for l in s["layers"]:
                add(st + l["at"] + 0.4, "woodclick", -17)
            add(st + s["egressAt"], "chime", -15)
        elif ty == "recap":
            add(st, "riser", -15, "end")
            for l in s["lines"]:
                add(st + l["at"] + 0.25, "woodclick", -10)
        elif ty == "close":
            add(st + c["now"] + 0.35, "woodclick", -10)
            add(st + c["endAt"], "chime", -11)
        elif ty in ("screen", "phone"):
            if s["id"] == "S09":
                add(st, "hit", -9)
            for p in s.get("parts", []):
                if p["real"]:
                    continue
                ev = json.loads((HERE / "work" / "harness" / f"{Path(p['src']).stem}.events.json").read_text())["events"]
                for e in ev:
                    if e["type"] != "click":
                        continue
                    at = inverse(p["play"], e["t"])
                    if at is not None and 0 <= at <= p["to"] - p["from"]:
                        add(st + p["from"] + at, "ui_click", -15)
            if "validator" in s:
                add(st + s["validator"]["at"] + 0.1, "ui_blocked", -12)
            if s["id"] == "S10":
                add(st + c.get("refused", 0) if c else st + dur * 0.6, "ui_error", -14)
            if s["id"] == "S11":
                add(st + s["resetAt"] + 0.85, "woodclick", -10)
            if s["id"] == "S13":
                for k, stp in enumerate(s["steps"]):
                    add(st + stp["at"] + 0.1, ["ui_scan", "tick", "ui_error", "tick"][k], -16)
    AUD.mkdir(parents=True, exist_ok=True)
    total = sum(s["duration"] for s in film["scenes"])
    (AUD / "sfx_cues.json").write_text(json.dumps({"duration": round(total + 0.5, 3), "dir": str(KIT), "cues": sorted(cues, key=lambda q: q["t"])}, indent=1))
    subprocess.run([PY, str(HERE / "tools" / "sfx_synth.py"), "track", str(AUD / "sfx_cues.json"), str(AUD / "sfx_track.wav")], check=True, cwd=AUD)
    print(f"{len(cues)} cues -> audio/sfx_track.wav")


if __name__ == "__main__":
    main()
