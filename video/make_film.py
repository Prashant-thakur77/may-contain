#!/usr/bin/env python3
"""Writes film/film.json from the voice timeline, the spoken word times, the capture logs and figures.json.

    python3 video/make_film.py --meta   # work/film_meta.json: scene order, holds and minimum lengths, for vo_timeline.py
    python3 video/make_film.py          # film/film.json (needs narration/timeline.json and narration/captions/captions.json)

Jira and phone slots: when the owner's recording exists in video/captures/ (J1_note.mp4 ... P1_phone.mp4), that
file is used, labelled as a real recording; otherwise the app's own React screens captured from the UI harness with
demo data (work/harness/, made by `node tools/capture.mjs shots.json`), labelled "App screens, demo data".
An optional captures/<slot>.json may give {"in": s, "out": s} to trim a recording.
Nothing numeric is typed here: every figure comes from figures.json (scripts/numbers.mjs).
"""

from __future__ import annotations

import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
PUB = HERE / "film" / "public"
MEDIA = PUB / "media"
HARN = HERE / "work" / "harness"
CAPS = HERE / "captures"
FPS = 30

# scene id -> (type, hold after the voice, minimum seconds, lead-in)
SCENES = [
    ("S01", "hook", 0.4, 8.5, 0.4),
    ("S02", "case", 0.8, 0, 0.4),
    ("S03", "line", 1.0, 0, 0.3),
    ("S05", "before", 0.7, 0, 0.3),
    ("S06", "turn", 0.7, 0, 0.3),
    ("S07", "screen", 0.5, 0, 0.3),
    ("S08", "tree", 2.0, 0, 0.3),
    ("S09", "screen", 0.6, 0, 0.3),
    ("S10", "screen", 0.8, 0, 0.3),
    ("S11", "screen", 2.6, 0, 0.3),
    ("S12", "split", 0.9, 0, 0.3),
    ("S13", "phone", 0.9, 0, 0.3),
    ("S14", "screen", 0.8, 0, 0.3),
    ("S04", "study", 1.2, 0, 0.3),
    ("S15", "proof1", 1.4, 0, 0.3),
    ("S16", "proof2", 1.2, 0, 0.3),
    ("S16W", "site", 0.9, 0, 0.3),
    ("S17", "hood", 1.4, 22, 0.3),
    ("S18", "recap", 0.8, 0, 0.3),
    ("S19", "close", 5.2, 0, 0.3),
]

SOURCE_2023 = ("Source: NBC New York, July 2023. The supplier's lawyer says 11 staff at the retailer got the email; "
               "the retailer says its safety chief was never told. Fault is disputed.")


def meta() -> None:
    out = {"scenes": [{"id": i, "type": ty, "hold": hold, "min": mn, "leadIn": li} for i, ty, hold, mn, li in SCENES]}
    (HERE / "work").mkdir(exist_ok=True)
    (HERE / "work" / "film_meta.json").write_text(json.dumps(out, indent=1))
    print("work/film_meta.json:", len(SCENES), "scenes")


def norm(w: str) -> str:
    return re.sub(r"[^a-z0-9]", "", w.lower())


def cue_finder(words: list[dict], start: float, end: float):
    inside = [w for w in words if start - 0.05 <= w["s"] < end]

    def cue(token: str, nth: int = 0, default: float | None = None, last: bool = False) -> float:
        hits = [w for w in inside if norm(w["w"]).startswith(norm(token))]
        if hits and last:
            return round(hits[-1]["s"] - start, 3)
        if len(hits) > nth:
            return round(hits[nth]["s"] - start, 3)
        if default is None:
            raise SystemExit(f"cue '{token}' not spoken between {start:.1f} and {end:.1f}")
        return default
    return cue


def probe(path: Path) -> tuple[int, int, float]:
    out = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:format=duration",
                          "-of", "json", str(path)], capture_output=True, text=True, check=True).stdout
    j = json.loads(out)
    return j["streams"][0]["width"], j["streams"][0]["height"], float(j["format"]["duration"])


def link(src: Path, rel: str) -> str:
    dst = MEDIA / rel
    dst.parent.mkdir(parents=True, exist_ok=True)
    if not dst.exists() or dst.stat().st_mtime < src.stat().st_mtime or dst.stat().st_size != src.stat().st_size:
        shutil.copy2(src, dst)
    return f"media/{rel}"


def events(shot: str) -> list[dict]:
    return json.loads((HARN / f"{shot}.events.json").read_text())["events"]


def plan(ks: list[tuple[float, float, float, float, float]]) -> tuple[list, list]:
    """Keyframes (scene s, footage s, cx, cy, zoom) -> play and cam lists."""
    ks = sorted(ks, key=lambda k: k[0])
    return [[round(a, 3), round(b, 3)] for a, b, *_ in ks], [[round(a, 3), x, y, z] for a, _, x, y, z in ks]


def jump(t: float, f_from: float, f_to: float, cx: float, cy: float, z: float) -> list:
    """A cut inside one take: the footage jumps from f_from to f_to at scene time t."""
    return [(t, f_from, cx, cy, z), (round(t + 0.001, 3), f_to, cx, cy, z)]


def edit_label(play: list, phone: bool) -> str:
    """Says what was done to a real recording: cut where the footage jumps, sped up where it runs faster than real time."""
    segs = list(zip(play, play[1:]))
    cut = any(b[0] - a[0] < 0.01 and abs(b[1] - a[1]) > 0.2 for a, b in segs)
    rates = [(b[1] - a[1]) / (b[0] - a[0]) for a, b in segs if b[0] - a[0] >= 0.01]
    changes = [w for w, c in (("cut", cut), ("sped up", any(r > 1.15 for r in rates)), ("slowed", any(r < 0.85 for r in rates))) if c]
    how = " · " + ", ".join(changes) if changes else " · real time"
    return ("Phone recording, 21 Dec 2026" if phone else "Jira Cloud, recorded 21 Dec 2026") + how


def slot(name: str, harness: str, dur: float, ks: list, rings: list | None = None, phone: bool = False, real_edit: dict | None = None) -> dict:
    """The owner's recording if it exists, else the harness capture with its planned camera.
    real_edit gives the edit of the recording: ks (scene s, footage s, cx, cy, zoom) measured from the take, and rings."""
    real = CAPS / f"{name}.mp4"
    if real.exists() and real_edit is not None:
        w, h, _ = probe(real)
        play, cam = plan(real_edit["ks"])
        return {"src": link(real, f"cap/{name}.mp4"), "css": [w, h], "play": play, "cam": cam, "rings": real_edit.get("rings", []),
                "chip": edit_label(play, phone), "real": True, "slot": name}
    if real.exists():
        w, h, d = probe(real)
        trim = json.loads((CAPS / f"{name}.json").read_text()) if (CAPS / f"{name}.json").exists() else {}
        a, b = float(trim.get("in", 0.0)), float(trim.get("out", d))
        span = b - a
        speed = max(1.0, min(3.0, span / dur))
        play = [[0, a], [dur, a + dur * speed]] if span >= dur else [[0, a], [span, b], [dur, b]]
        cam = trim.get("cam") or [[0, w / 2, h / 2, 1.0], [dur, w / 2, h / 2, 1.12]]
        label = ("Phone recording · printed sample card" if phone else "Jira Cloud dev site") + (f" · sped up {speed:.1f}x" if speed > 1.05 else " · real time")
        return {"src": link(real, f"cap/{name}.mp4"), "css": [w, h], "play": play, "cam": cam, "chip": label, "real": True, "slot": name}
    w, h, _ = probe(HARN / f"{harness}.mp4")
    play, cam = plan(ks)
    return {"src": link(HARN / f"{harness}.mp4", f"h/{harness}.mp4"), "css": [w, h], "play": play, "cam": cam, "rings": rings or [],
            "chip": "App screens, demo data", "real": False, "slot": name}


def footage() -> list[dict]:
    """The three opening clips, normalised once to 1920x1080, 30 fps, BT.709."""
    picks = [("pixabay-66", 4.0), ("pixabay-205890", 1.5), ("pixabay-99936", 6.0)]
    out = []
    for name, start in picks:
        src = HERE / "footage" / "raw" / f"{name}.mp4"
        dst = MEDIA / "footage" / f"{name}.mp4"
        if not dst.exists():
            dst.parent.mkdir(parents=True, exist_ok=True)
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(start), "-i", str(src), "-t", "6",
                            "-vf", "scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p,setparams=colorspace=bt709:color_primaries=bt709:color_trc=bt709",
                            "-an", "-c:v", "libx264", "-crf", "17", "-preset", "veryfast", str(dst)], check=True)
        out.append(f"media/footage/{name}.mp4")
    return out


def centre(b: dict) -> tuple[float, float]:
    return b["x"] + b["w"] / 2, b["y"] + b["h"] / 2


def main() -> None:
    if "--meta" in sys.argv:
        return meta()
    tl = json.loads((HERE / "narration" / "timeline.json").read_text())
    caps = json.loads((HERE / "narration" / "captions" / "captions.json").read_text())
    words = [{"w": c["text"].strip(), "s": round(c["startMs"] / 1000, 3), "e": round(c["endMs"] / 1000, 3)} for c in caps if c["text"].strip()]
    figs = json.loads((HERE / "figures.json").read_text())["values"]
    sc_time = {s["id"]: s for s in tl["scenes"]}
    clips = footage()

    scenes: list[dict] = []
    for sid, ty, _h, _m, _l in SCENES:
        st = sc_time[sid]
        start, dur = st["start"], st["duration"]
        cue = cue_finder(words, start, start + dur)
        s: dict = {"id": sid, "type": ty, "duration": round(dur, 3), "start": round(start, 3)}

        if sid == "S01":
            n = len(clips)
            s["clips"] = [{"src": c, "at": round(i * dur / n, 3), "from": 0} for i, c in enumerate(clips)]
            e = events("H2_hold")
            q = next(x for x in e if x.get("label") == "question")["box"]
            s["glimpse"] = {"src": link(HARN / "H2_hold.mp4", "h/H2_hold.mp4"), "ft": 2.4, "css": [1920, 1080], "box": [q["x"] - 10, q["y"] - 10, q["w"] + 20, 520]}
            s["cue"] = {"mc": cue("may"), "jira": cue("jira"), "glimpse": cue("holds", default=2.5)}
        elif sid == "S02":
            s["cue"] = {"peanuts": cue("peanuts"), "eleven": cue("eleven", default=cue("11", default=4)), "label": cue("label"), "died": cue("died"), "disputed": cue("disputed")}
            s["source"] = SOURCE_2023
        elif sid == "S03":
            s["cue"] = {"nobody": cue("nobody")}
        elif sid == "S04":
            s["cue"] = {"records": cue("6416", default=cue("records", default=1)), "events": cue("2160", default=cue("events", default=3)),
                        "why": cue("133", default=cue("only")), "stated": cue("287"), "covered": cue("281")}
            s["causes"] = [
                {"key": "packaging", "label": "wrong packet", "n": figs["rs_packaging"], "covered": True},
                {"key": "label", "label": "allergen left off the label", "n": figs["rs_label"], "covered": True},
                {"key": "supplier", "label": "supplier change", "n": figs["rs_supplier"], "covered": True},
                {"key": "recipe", "label": "recipe change", "n": figs["rs_recipe"], "covered": True},
                {"key": "cross", "label": "cross-contact", "n": figs["rs_cross"], "covered": False},
            ]
        elif sid == "S05":
            s["cue"] = {"inbox": cue("inbox"), "recipe": cue("recipe"), "printer": cue("printer"), "nothing": cue("nothing"), "monday": cue("monday")}
        elif sid == "S06":
            s["cue"] = {"hartwell": cue("hartwell"), "jira": cue("jira")}
            s["still"] = {"src": link(HARN / "H1_note.mp4", "h/H1_note.mp4"), "ft": 4.4, "css": [1920, 1080]}
        elif sid == "S07":
            req, reads, roasted = cue("request"), cue("reads"), cue("roasted")
            e = events("H1_note")
            res = next(x for x in e if x.get("label") == "result")["box"]
            quote = next(x for x in e if x.get("label") == "quote")["box"]
            send = next(x for x in e if x.get("label") == "send")["box"]
            qx, qy = centre(quote)
            ks = [(0, 3.0, 960, 560, 1.2), (req - 0.2, 6.5, 960, 540, 1.35), (req + 0.9, 7.5, centre(send)[0] + 300, centre(send)[1], 1.6),
                  (reads - 0.35, 9.4, 960, centre(res)[1], 1.6), (reads - 0.3, 10.9, qx, qy, 1.3), (roasted - 0.1, 11.7, qx, qy, 1.9),
                  (min(dur - 1.4, roasted + 3.4), 12.9, qx, qy + 40, 1.9), (dur, 15.6, 760, 600, 1.45)]
            # J1_note.mp4 (1914x936): Send at 4 s, Queued 5-8 s, page scrolls at 8.5 s, Running 9-21 s, HELD at 22 s
            real = {"ks": [(0, 2.0, 900, 470, 1.12), (req - 0.2, 3.3, 620, 560, 1.3), (req + 0.6, 4.4, 560, 600, 1.45), (reads - 0.6, 7.6, 560, 600, 1.45),
                           (reads - 0.1, 9.6, 880, 420, 1.2), (roasted - 0.4, 12.0, 880, 300, 1.6), (roasted + 0.2, 13.0, 880, 290, 1.8),
                           (dur - 1.3, 19.5, 760, 420, 1.35), (dur, 23.2, 620, 540, 1.5)],
                    "rings": [{"at": roasted - 0.1, "dur": 1.6, "box": [708, 271, 342, 28]}]}
            s["parts"] = [{**slot("J1_note", "H1_note", dur, ks, rings=[{"at": roasted - 0.1, "dur": 3.0, "box": [quote["x"], quote["y"], quote["w"], quote["h"]]}], real_edit=real), "from": 0, "to": dur}]
            s["working"] = [{"at": req - 0.2, "until": reads - 0.3, "name": "Jira Service Management", "job": "the request"},
                            {"at": reads, "until": dur, "name": "Forge LLM", "job": "copies quoted fields"}]
        elif sid == "S08":
            s["cue"] = {"ingredient": cue("ingredient"), "harvest": cue("harvest"), "honey": cue("honey"), "contains": cue("contains"),
                        "wheat": cue("wheat"), "milk": cue("milk"), "soy": cue("soy"), "peanut": cue("peanut")}
        elif sid == "S09":
            named = cue("named")
            e = events("H2_hold")
            own = next(x for x in e if x.get("label") == "owner")["box"]
            ox, oy = own["x"] + 462, centre(own)[1]   # the left edge, where the sentence starts
            ks = [(0, 0.7, 960, 540, 1.15), (0.9, 1.3, 960, 540, 1.25), (named - 0.3, 2.9, ox, oy, 1.65), (dur, 5.4, ox, oy + 40, 1.7)]
            # J2_hold.mp4: Labels on hold with both rows from 4 to 8.5 s; the owner line of Harvest Crunch Cookies at y 740-790
            real = {"ks": [(0, 4.2, 960, 560, 1.0), (1.6, 5.4, 950, 620, 1.12), (named - 0.3, 6.8, 640, 765, 1.6), (dur, 8.2, 640, 770, 1.7)],
                    "rings": [{"at": named, "dur": dur - named, "box": [412, 736, 505, 58]}]}
            s["parts"] = [{**slot("J2_hold", "H2_hold", dur, ks, rings=[{"at": named, "dur": dur - named, "box": [own["x"], own["y"], own["w"], own["h"]]}], real_edit=real), "from": 0, "to": dur}]
            s["holdChip"] = {"text": "May Contain holds the job", "at": 0.3}
            s["working"] = [{"at": cue("owner", default=named + 1) - 0.2, "until": dur, "name": "Teamwork Graph", "job": "finds the owner"}]
        elif sid == "S10":
            they, refused = cue("they"), cue("refused")
            e = events("H3_answer")
            ref = next(x for x in e if x.get("label") == "refusal")["box"]
            pal = next(x for x in e if x.get("label") == "pal" or x.get("text") == "MAY CONTAIN PEANUTS.")["box"]
            rx, ry = centre(ref)
            real3 = (CAPS / "J3_blocked_answer.mp4").exists() and (CAPS / "J3b_refused.mp4").exists()
            ks = [(0, 0.8, 960, 420, 1.15), (they - 0.35, 1.2, 960, 420, 1.15), (they - 0.3, 8.9, 960, centre(pal)[1], 1.6),
                  (refused - 0.5, 12.3, 960, centre(pal)[1] + 40, 1.6), (refused + 0.3, 13.4, rx, ry, 1.6), (dur, 16.6, rx, ry, 1.75)]
            s["parts"] = [{**slot("J3_refused", "H3_answer", dur, ks), "from": 0, "to": dur}]
            if real3:
                # J3_blocked_answer.mp4: status menu 2-3 s, Send to print at 4 s, "Transition failed" 5-12 s (bottom left)
                ta = round(they - 0.25, 3)
                blocked = {"ks": [(0, 0.8, 960, 400, 1.05), (1.4, 2.0, 1150, 300, 1.25), (2.2, 3.6, 1100, 320, 1.25), (2.6, 5.3, 520, 650, 1.3), (ta, 7.2, 420, 760, 1.55)],
                           "rings": [{"at": 2.75, "dur": ta - 2.75, "box": [58, 730, 500, 140]}]}
                # J3b_refused.mp4 (LP-10): the Contains line loses Peanut 9-11 s, MAY CONTAIN PEANUTS typed 13-14 s, refused from 15 s
                db = round(dur - ta, 3)
                # the page scrolls up about 150 px at 15.8 s: cut past the scroll and follow the refusal to its new place
                refusal = {"ks": [(0, 9.4, 620, 430, 1.5), (0.9, 11.6, 600, 400, 1.6), (1.9, 14.2, 600, 470, 1.6), (2.4, 14.9, 620, 560, 1.35),
                                  (2.75, 15.4, 620, 660, 1.45), *jump(3.4, 15.65, 16.6, 620, 530, 1.45), (db, 21.6, 620, 530, 1.55)],
                           "rings": [{"at": 2.85, "dur": 0.55, "box": [76, 548, 1096, 262]}, {"at": 3.4, "dur": db - 3.4, "box": [76, 394, 1096, 268]}]}
                s["parts"] = [{**slot("J3_blocked_answer", "H3_answer", ta, ks, real_edit=blocked), "from": 0, "to": ta},
                              {**slot("J3b_refused", "H3_answer", db, ks, real_edit=refusal), "from": ta, "to": dur}]
            if not s["parts"][0]["real"]:
                s["parts"][0]["chip"] = "App screens, demo data · edited for time"
            if not real3:
                s["validator"] = {"at": 0.25, "until": they - 0.25,
                                  "text": "May Contain: 1 open question on Peanut. Ask: Jordan Reyes, in the May Contain panel on LP-1.",
                                  "note": "What the workflow validator returns · src/jira/holds.ts"}
        elif sid == "S11":
            changes, new, lifts, press = cue("changes"), cue("new"), cue("lifts"), cue("print")
            e = events("H3_answer")
            upd = next(x for x in e if x.get("label") == "update")["box"]
            rel = next(x for x in e if x.get("label") == "released")["box"]
            ux, uy = centre(upd)
            gx, gy = centre(rel)
            ks = [(0, 17.0, 960, 600, 1.5), (changes - 1.2, 19.3, 960, 560, 1.7), (changes - 0.1, 21.9, 800, 690, 1.6), (changes + 0.8, 23.0, ux, uy, 1.6),
                  (new + 0.6, 25.4, 900, 680, 1.6), (lifts - 0.3, 26.8, 960, gy + 180, 1.6), (press - 0.2, 28.4, 960, gy + 180, 1.65), (dur, 30.0, 960, gy + 180, 1.65)]
            # J3_blocked_answer.mp4 after the block: panel 12-17 s, Change the label 18-22 s, Label update LP-16 at 26 s,
            # status Ready at 38 s, "No open questions" at 40 s
            real = {"ks": [(0, 11.8, 600, 450, 1.1), (1.6, 13.6, 600, 520, 1.2), (2.4, 16.5, 620, 560, 1.3), (changes - 0.3, 17.6, 600, 620, 1.3),
                           (changes + 0.5, 19.4, 600, 520, 1.3), (new - 0.2, 20.3, 520, 560, 1.65), (new + 1.3, 21.8, 520, 560, 1.7),
                           *jump(new + 1.6, 21.9, 26.2, 430, 450, 1.5), (lifts - 0.3, 27.0, 430, 450, 1.55),
                           *jump(lifts - 0.2, 27.1, 38.3, 760, 360, 1.15), (press - 0.4, 39.6, 760, 360, 1.15), (press - 0.1, 40.1, 720, 380, 1.25),
                           (dur, 40.8, 720, 390, 1.3)],
                    "rings": [{"at": new, "dur": 1.4, "box": [76, 534, 600, 34]}, {"at": lifts - 0.1, "dur": 1.2, "box": [1252, 150, 140, 40]},
                              {"at": press - 0.2, "dur": dur - press + 0.2, "box": [80, 440, 1090, 66]}]}
            s["parts"] = [{**slot("J4_answer", "H3_answer", dur, ks, rings=[{"at": lifts - 0.1, "dur": press - lifts, "box": [rel["x"], rel["y"], rel["w"], rel["h"]]}]), "from": 0, "to": dur}]
            if (CAPS / "J3_blocked_answer.mp4").exists():
                s["parts"] = [{**slot("J3_blocked_answer", "H3_answer", dur, ks, real_edit=real), "from": 0, "to": dur}]
            if not s["parts"][0]["real"]:
                s["parts"][0]["chip"] = "App screens, demo data · edited for time"
            s["resetAt"] = round(press - 0.15, 3)
            s["quick"] = True
        elif sid == "S12":
            s["cue"] = {"copies": cue("copies"), "checked": cue("checked"), "rules": cue("rules"), "across": cue("across"), "invented": cue("invented")}
        elif sid == "S13":
            poor = cue("poor")
            e1, e2 = events("P1_scan"), events("P2_poor")
            t_bar = next(x for x in e1 if x.get("label") == "barcode")["t"]
            t_ver = next(x for x in e1 if x.get("label") == "verdict")["t"]
            t_grey = next(x for x in e2 if x.get("label") == "grey")["t"]
            bar, marks = cue("barcode"), cue("marks")
            p1_to = poor - 0.4
            ks1 = [(0, 2.1, 515, 700, 1.0), (bar - 0.5, t_bar - 0.05, 515, 700, 1.0), (bar + 0.6, t_bar + 0.5, 515, 760, 1.25),
                   (marks - 0.2, t_ver - 0.1, 515, 820, 1.3), (p1_to, t_ver + 3.6, 515, 1000, 1.3)]
            ks2 = [(0, 0.6, 515, 700, 1.0), (1.2, t_grey - 0.2, 515, 900, 1.2), (dur - p1_to, t_grey + 3.0, 515, 1100, 1.25)]
            # P1_phone.mp4 (720x1600). Used only: 45-51 s QR scan, 59-62 s packet check page, 158.6-177 s the second camera
            # attempt ("PEANUT - not declared" at 172 s). Never 0-30 s (account list), 115-125 s or 154-158 s (notifications).
            # The zoom keeps the status bar and the browser bar out of frame.
            Z = 1.15
            real = {"ks": [(0, 45.2, 360, 1600, Z), (1.1, 50.6, 360, 1600, Z), *jump(1.15, 50.7, 59.3, 360, 1600, Z), (2.2, 61.8, 360, 1600, Z),
                           *jump(2.3, 62.0, 158.6, 360, 1600, Z), (3.1, 160.4, 360, 1600, Z), (bar, 163.0, 360, 1600, 1.18),
                           (marks - 0.3, 170.6, 360, 1600, 1.2), (marks + 0.5, 172.2, 360, 1600, 1.22), (marks + 1.3, 173.4, 360, 1600, 1.22),
                           (p1_to, 176.6, 360, 1600, 1.2)]}
            p1 = slot("P1_phone", "P1_scan", p1_to, ks1, phone=True, real_edit=real)
            parts = [{**slot("P1_phone", "P1_scan", dur, ks1, phone=True), "from": 0, "to": dur}]
            if p1["real"]:
                s["cardNote"] = "The Hartwell sample card, shown on a laptop screen"
                parts = [{**p1, "from": 0, "to": p1_to}, {**slot("P2_poor", "P2_poor", dur - p1_to, ks2, phone=True), "from": p1_to, "to": dur}]
                parts[1]["chip"] = "App screens, demo data · a blurred photo"
            else:
                p1["chip"] = "App screens, demo data · camera fed the sample card"
                parts = [{**p1, "from": 0, "to": p1_to}, {**slot("P2_poor", "P2_poor", dur - p1_to, ks2, phone=True), "from": p1_to, "to": dur}]
                parts[1]["chip"] = "App screens, demo data · a blurred photo"
            s["parts"] = parts
            s["steps"] = [
                {"at": bar - 0.1, "text": "Knows the packet: Harvest Crunch Cookies, print job LP-9" if p1["real"] else "Reads the barcode: Harvest Crunch Cookies, label v3"},
                {"at": cue("ingredients") - 0.1, "text": "Reads the printed ingredient panel"},
                {"at": marks - 0.1, "text": "PEANUT: in the new recipe, not on this packet", "tone": "bad"},
                {"at": poor - 0.1, "text": "Photo too poor: no verdict, rather than a wrong one", "tone": "grey"},
            ]
        elif sid == "S14":
            sugar, passes, rec, click = cue("sugar"), cue("passes"), cue("recall"), cue("click")
            e5, e6 = events("H5_harmless"), events("H6_recall")
            ok = next(x for x in e5 if x.get("label") == "passed")["box"]
            match = next(x for x in e6 if x.get("label") == "match")["box"]
            ask = next(x for x in e6 if x.get("label") == "ask")["box"]
            cut = round(rec - 1.6, 3)
            ks5 = [(0, 2.4, 960, 560, 1.3), (sugar - 0.2, 4.9, 960, 540, 1.45), (passes - 0.2, 7.9, ok["x"] + 500, centre(ok)[1], 1.75), (cut, 10.5, ok["x"] + 500, centre(ok)[1], 1.8)]
            d6 = dur - cut
            ks6 = [(0, 5.6, 960, 520, 1.3), (rec - cut - 0.1, 7.8, 960, 520, 1.35), (rec - cut + 0.7, 8.9, *centre(match), 1.6),
                   (click - cut - 0.2, 11.4, centre(ask)[0] - 300, centre(ask)[1], 1.5), (d6, 14.2, centre(ask)[0] - 300, centre(ask)[1], 1.55)]
            # J5_harmless.mp4: Send a harmless change at 5 s, Running 9-17 s, PASSED from 18 s (y 532-568)
            real5 = {"ks": [(0, 4.0, 560, 600, 1.3), (0.9, 5.0, 560, 620, 1.4), (1.3, 6.6, 560, 520, 1.4), (2.0, 10.0, 560, 520, 1.45),
                            (passes - 0.2, 17.6, 560, 545, 1.6), (cut, 21.0, 560, 550, 1.75)],
                     "rings": [{"at": passes, "dur": cut - passes, "box": [280, 524, 540, 50]}]}
            s["parts"] = [{**slot("J5_harmless", "H5_harmless", cut, ks5, real_edit=real5), "from": 0, "to": cut},
                          {**slot("J7_recall", "H6_recall", d6, ks6, rings=[{"at": click - cut, "dur": d6 - (click - cut), "box": [ask["x"], ask["y"], ask["w"], ask["h"]]}]), "from": cut, "to": dur}]
            s["working"] = [{"at": rec - 0.2, "until": dur, "name": "Recall watch", "job": "FDA recalls shipped with the app"}]
        elif sid == "S15":
            s["cue"] = {"why": cue("why"), "tested": cue("tested"), "never": cue("never"), "keyword": cue("keyword", nth=1, default=cue("keyword")), "whey": cue("whey"), "found": cue("176")}
            s["examples"] = ["whey", "tahini", "casein", "semolina", "albumin"]
        elif sid == "S16":
            s["cue"] = {"found": cue("found"), "changed": cue("changed"), "source": cue("source"), "swaps": cue("swaps"),
                        "modelcaught": cue("871", default=cue("caught")), "rulescaught": cue("938", default=cue("rules")), "misses": cue("misses")}
        elif sid == "S17":
            c = {k: cue(k) for k in ("trigger", "llm", "rules", "sql", "assets", "teamwork", "owner", "rovo", "nothing")}
            s["nodes"] = [
                {"id": "jsm", "name": "Jira Service Management", "job": "the supplier's request", "x": 280, "y": 290, "at": 0.4, "ink": "#059df3"},
                {"id": "trigger", "name": "Forge trigger", "job": "catches it, queues it", "x": 680, "y": 290, "at": c["trigger"], "ink": "#059df3"},
                {"id": "llm", "name": "Forge LLM", "job": "copies quoted fields", "x": 1080, "y": 290, "at": c["llm"], "ink": "#af1f66"},
                {"id": "rules", "name": "Rules package", "job": "decides the allergens", "x": 1480, "y": 290, "at": c["rules"], "ink": "#064638"},
                {"id": "sql", "name": "Forge SQL", "job": "recipes and labels", "x": 1480, "y": 520, "at": c["sql"], "ink": "#bf9501"},
                {"id": "assets", "name": "Assets", "job": "suppliers and items", "x": 1080, "y": 520, "at": c["assets"], "ink": "#bf9501"},
                {"id": "graph", "name": "Teamwork Graph", "job": "helps find the owner", "x": 680, "y": 520, "at": c["teamwork"], "ink": "#af1f66"},
                {"id": "hold", "name": "Jira issue hold", "job": "Send to print blocked", "x": 280, "y": 520, "at": c["owner"] + 0.5, "ink": "#b3141b"},
            ]
            # the real statements with line breaks added; the line number is looked up so it stays current
            src = (ROOT / "src" / "pipeline" / "evaluate.ts").read_text().splitlines()
            at_line = next(i for i, l in enumerate(src) if "const afterAll = analyze(recipeAfter" in l) + 1
            s["code"] = {"path": f"src/pipeline/evaluate.ts, line {at_line}", "at": c["rules"] + 0.3, "lines": [
                "const afterAll = analyze(recipeAfter, recipeOpts);",
                "const addedByChange = ingDiff.added",
                "  .map((a) => a.allergen);",
                "const newAllergens = [...addedByChange",
                "  .filter((a) => !declared.includes(a)),",
                "  ...undeclared];",
            ]}
            s["stackAt"] = round(c["rovo"] - 0.3, 3)
            base = c["rovo"] - 0.2
            s["layers"] = [{"name": n, "job": j, "ink": ink, "at": round(base + i * 0.22, 3)} for i, (n, j, ink) in enumerate([
                ("Jira Service Management", "where the supplier's note arrives", "#059df3"),
                ("Forge trigger and queue", "runs the check on every change", "#059df3"),
                ("Forge LLM", "copies fields, each with its quote", "#af1f66"),
                ("Rules package", "decides every allergen", "#064638"),
                ("Forge SQL", "recipes and labels", "#bf9501"),
                ("Assets", "suppliers and their items", "#bf9501"),
                ("Teamwork Graph", "helps find the label owner", "#af1f66"),
                ("Jira hold and validator", "the print job waits", "#b3141b"),
                ("Rovo agent, actions, MCP", "answer “what's on hold?”", "#1d1b16"),
            ])]
            s["egressAt"] = c["nothing"]
        elif sid == "S18":
            s["lines"] = [
                {"text": "It holds the print job, not a report.", "ev": "Jira workflow validator mc-print-gate · manifest.yml", "at": cue("holds")},
                {"text": "One question, for one named owner.", "ev": "the label version's owner, with a backup · src/graph/teamwork.ts", "at": cue("one")},
                {"text": "The model copies. The rules decide.", "ev": f"{figs['e4_halluc']} invented fields in {figs['e4_notes']} test notes · packages/rules", "at": cue("model")},
                {"text": f"{figs['mc_hard_found']} of {figs['hard_declared']} hidden allergens found.", "ev": f"the ones a keyword list misses · {figs['test_labels']} held-out labels · eval/results_test.json", "at": cue(figs["mc_hard_found"]), "accent": True},
            ]
        elif sid == "S16W":
            # the real website, one page per phrase of the line that names it
            s["pages"] = [
                {"src": "site/home_scroll.mp4", "from": 1.2, "at": 0, "name": "Home", "path": ""},
                {"src": "site/try-it.mp4", "from": 0, "at": cue("two", default=2.6) - 0.15, "name": "Try it: the two-minute tour", "path": "try-it"},
                {"src": "site/get-started.mp4", "from": 0, "at": cue("install", default=4) - 0.15, "name": "Get started: the install guide", "path": "get-started"},
                {"src": "site/proof.mp4", "from": 0.6, "at": cue("every", default=5.4) - 0.15, "name": "Proof: every number, with the misses", "path": "proof"},
                {"src": "site/research.mp4", "from": 0.6, "at": cue("recall", default=7.4) - 0.15, "name": "Research: the recall study", "path": "research"},
                {"src": "site/developers.mp4", "from": 0.6, "at": cue("command", default=9) - 0.15, "name": "Developers: command line and MCP server", "path": "developers"},
            ]
            for pg in s["pages"]:
                pg["at"] = round(max(0, pg["at"]), 3)
        elif sid == "S19":
            s["cue"] = {"now": cue("one"), "endAt": round(cue("may", last=True) - 0.35, 3)}
        scenes.append(s)

    # the signature transition at the big section changes: the word in play is lifted off one surface and set on the next
    st = {s["id"]: s["start"] for s in scenes}
    lifts = [
        {"at": st["S07"] - 0.35, "dur": 0.6, "word": "peanuts", "from": [960, 420, 1.0], "to": [1150, 470, 0.8]},
        {"at": st["S12"] - 0.3, "dur": 0.6, "word": "PEANUT", "from": [1480, 470, 1.15], "to": [1420, 300, 0.7]},
        {"at": st["S17"] - 0.3, "dur": 0.6, "word": "peanuts", "from": [960, 520, 1.0], "to": [280, 170, 0.6]},
        {"at": st["S19"] - 0.3, "dur": 0.6, "word": "PEANUT.", "from": [760, 760, 0.9], "to": [1500, 512, 1.25]},
    ]
    film = {"title": "May Contain", "fps": FPS, "width": 1920, "height": 1080, "scenes": scenes, "lifts": lifts, "figs": figs, "words": words}
    (HERE / "film" / "film.json").write_text(json.dumps(film, ensure_ascii=False, indent=1))
    total = sum(s["duration"] for s in scenes)
    # the mix follows the cut: its length is never typed
    mix_path = HERE / "mix.json"
    mix = json.loads(mix_path.read_text())
    mix["duration"] = mix["music"][0]["end"] = round(total, 3)
    mix_path.write_text(json.dumps(mix, indent=1) + "\n")
    print(f"film/film.json: {len(scenes)} scenes, {total:.1f} s; real recordings: {[p['slot'] for s in scenes for p in s.get('parts', []) if p['real']] or 'none'}")


if __name__ == "__main__":
    main()
