#!/usr/bin/env python3
"""Add the library soundscapes: categories, playlists, new recordings and presets.

  python3 scripts/add_soundscapes.py <folder for the recordings> [id ...]     build recordings
  python3 scripts/add_soundscapes.py --catalogue                              only music.json and CREDITS.txt
  node scripts/level_presets.js                                               then match the presets' loudness

Every recording is from Freesound, CC0 or CC BY, which allow use in a paid app. Each is one unbroken
take, looped, with a gentle treble cut and only its sharpest peaks turned down: no denoising and no
synthesis. It starts from Freesound's Ogg preview (192k), its best file that needs no account.
"""

from __future__ import annotations

import hashlib
import json
import subprocess
import sys
import tempfile
import unicodedata
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

import import_soundscapes as base
from generate_soundscapes import CATALOGUE, LOOP, MUSIC_DIR, PAD, RATE, measure
from soundscape_presets import PRESETS

BITRATE_K = 192
MAX_BYTES = 400_000_000
FREE = {"CC0 1.0": "publicdomain/zero/1.0", "CC BY 4.0": "licenses/by/4.0", "CC BY 3.0": "licenses/by/3.0"}

from soundscape_scenes import CATEGORIES, SCENES


def recording(folder: Path, meta: dict) -> np.ndarray:
    path = folder / f"{meta['sound']}.ogg"
    if not path.exists():
        folder.mkdir(parents=True, exist_ok=True)
        subprocess.run(["curl", "-sfL", "--retry", "3", "-o", str(path) + ".part", meta["url"]], check=True)
        Path(str(path) + ".part").rename(path)
    raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(meta["start"]), "-t", str(LOOP + 6), "-i", str(path),
                          "-f", "f32le", "-ar", str(RATE), "-ac", "2", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype="<f4").reshape(-1, 2).astype(float)


def encode(wav: Path, out: Path) -> tuple:
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(wav), "-c:a", "aac", "-b:a", f"{BITRATE_K}k",
                    "-map_metadata", "-1", "-fflags", "+bitexact", "-flags:a", "+bitexact",
                    "-movflags", "+faststart", str(out)], check=True)
    return measure(out), out.read_bytes()


def build(folder: Path, track_id: str, s: dict) -> dict:
    x = recording(folder, s)
    if s.get("ms"):                        # recorded as middle and side: turn it into left and right
        x = np.stack([x[:, 0] + 0.5 * x[:, 1], x[:, 0] - 0.5 * x[:, 1]], axis=1)
    fade = min(5.0, len(x) / RATE - LOOP - 0.02)
    if fade < 2:
        raise ValueError(f"{track_id}: recording too short")
    y = base.eq(base.cut(x, 0, fade), s.get("low", 60), s.get("soft", 5), *s.get("bells", []))
    y = base.limit(base.level(y, 3, s["even"]), s["crest"])
    if "also" in s:
        z = recording(folder, s["also"])
        y = base.rms(y) + s["also"]["gain"] * base.rms(base.limit(base.eq(base.cut(z, 0, 5), 70, 4, *s.get("bells", [])), s["crest"]))
    with tempfile.TemporaryDirectory(prefix="pf-scape-") as tmp:
        wav = Path(tmp) / "scene.wav"
        base.master(wav, y)
        m, blob = encode(wav, MUSIC_DIR / "Binaural" / f"{track_id}.m4a")
    print(track_id, m, f"{len(blob) / 1000:.0f} kB", flush=True)
    return {"bytes": len(blob), "sha256": hashlib.sha256(blob).hexdigest(), "gainDb": round(-16 - m["lufs"], 1),
            "lufs": m["lufs"], "lra": m["lra"], "truePeakDb": m["peak"]}


def entry(track_id: str, s: dict, sound: dict) -> dict:
    page = lambda r: f"https://freesound.org/people/{r['by']}/sounds/{r['sound']}/".replace(" ", "%20")
    parts = [s] + ([s["also"]] if "also" in s else [])
    credit = " and ".join(f"\"{r['name']}\" {r['by']} (freesound.org/s/{r['sound']}, {r['licence']})" for r in parts) + " · edited into a loop"
    paid = next((r for r in parts if r["licence"] != "CC0 1.0"), None)
    if paid:
        credit += f" · Licensed under Creative Commons: By Attribution {paid['licence'][-3:]} License · http://creativecommons.org/{FREE[paid['licence']]}/"
    licence = (paid or s)["licence"]
    a, b, ink, accent = s["look"]
    return {
        "id": track_id, "title": s["title"], "artist": "Pure Focus", "composer": None, "energy": 2, "moods": ["calm"],
        "licence": licence, "licenceUrl": f"https://creativecommons.org/{FREE[licence]}/", "credit": credit, "sourceUrl": page(s), "pageUrl": page(s), "isrc": None,
        "file": f"Binaural/{track_id}.m4a", "format": "m4a",
        "transcode": {"from": "field recording", "cmd": f"scripts/add_soundscapes.py (loop, gentle EQ → ffmpeg AAC-LC {BITRATE_K}k stereo)"},
        "encoding": f"AAC-LC {BITRATE_K}k stereo", **sound, "limited": False, "inSec": 0, "outSec": LOOP + 2 * PAD, "headFadeSec": 0,
        "tailFadeSec": 0, "durationSec": LOOP + 2 * PAD, "sampleRate": RATE, "channels": 2, "bitrateKbps": BITRATE_K, "bpm": None,
        "subtitle": s["subtitle"], "carrierHz": None, "beatHz": None, "toneKind": "color", "loopStartSec": PAD, "loopSec": LOOP,
        "use": s["use"], "type": s["type"], "icon": s["icon"], "color": accent, "bg": f"linear-gradient(160deg,{a} 0%,{b} 100%)", "fg": ink,
    }


def slug(text: str) -> str:
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return "-".join("".join(c if c.isalnum() else " " for c in text.lower().replace("'", "")).split())


def main() -> None:
    args = sys.argv[1:]
    only = set(args[1:])
    doc = json.loads(CATALOGUE.read_text(encoding="utf-8"))
    tunes = {t["id"]: t for t in doc["tunes"]}
    todo = [i for i in SCENES if args and args[0] != "--catalogue" and (i in only or (not only and i not in tunes))]
    with ThreadPoolExecutor(4) as pool:
        built = dict(zip(todo, pool.map(lambda i: build(Path(args[0]), i, SCENES[i]), todo)))
    for track_id, s in SCENES.items():
        old = tunes.get(track_id)
        if track_id not in built and not old:
            continue
        sound = built.get(track_id) or {k: old[k] for k in ("bytes", "sha256", "gainDb", "lufs", "lra", "truePeakDb")}
        tunes[track_id] = {**entry(track_id, s, sound), **({"presets": old["presets"]} if old and "presets" in old else {})}

    # Presets: keep a measured trim while its recipe and recording are the same.
    for track_id, presets in PRESETS.items():
        t = tunes.get(track_id)
        if not t:
            continue
        before = {p["id"]: p for p in t.get("presets", [])}
        t["presets"] = []
        for title, note, recipe in presets:
            p = {"id": slug(title), "title": title, "note": note, "fx": json.loads(json.dumps(recipe))}
            old = before.get(p["id"])
            if old and {k: v for k, v in old["fx"].items() if k not in ("trim", "amount")} == p["fx"] and "trim" in old["fx"]:
                p["fx"].update({k: old["fx"][k] for k in ("amount", "trim") if k in old["fx"]})
            t["presets"].append(p)

    doc["soundscapes"] = [{"id": slug(title), "title": title, "subtitle": subtitle,
                           "playlists": [{"id": slug(name), "title": name, "tunes": [i for i in ids if i in tunes]} for name, ids in lists]}
                          for title, subtitle, lists in CATEGORIES]
    order = [i for c in doc["soundscapes"] for p in c["playlists"] for i in p["tunes"]]
    assert len(order) == len(set(order))
    assert set(order) == {i for i, t in tunes.items() if t["toneKind"] == "color"}, "every soundscape needs one playlist"
    doc["tunes"] = [t for t in tunes.values() if t["toneKind"] != "color"] + [tunes[i] for i in order]
    for name, track_id in base.AMBIENCE.items():      # Settings › Ambience plays three of them
        t = tunes[track_id]
        base.ambience(doc, name, f"../music/{t['file']}", t["sha256"][:8], t)
    total = sum(int(t.get("bytes") or 0) for t in doc["tracks"] + doc["tunes"])
    doc["budget"].update({"maxBytes": MAX_BYTES, "estimatedBytes": total, "actualBytes": total})
    assert total <= MAX_BYTES, total
    CATALOGUE.write_text(json.dumps(doc, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")

    credits = MUSIC_DIR / "CREDITS.txt"
    mark = "── Soundscapes (field recordings) "
    text = credits.read_text(encoding="utf-8").split(mark)[0].rstrip()
    lines = [f"{tunes[i]['title']}: {tunes[i]['credit']}" for i in SCENES if i in tunes]
    credits.write_text(text + "\n\n" + mark + "─" * 33 + "\nBuilt with scripts/add_soundscapes.py from recordings on freesound.org.\n" + "\n".join(lines) + "\n", encoding="utf-8")
    print(len(order), "soundscapes", f"{total / 1e6:.0f} MB")


if __name__ == "__main__":
    main()
