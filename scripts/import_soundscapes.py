#!/usr/bin/env python3
"""Build every Soundscape from a real field recording and update music.json, CREDITS.txt's sources
and the homepage mixer (mix-demo.js).

  python3 scripts/import_soundscapes.py <folder for the recordings> [id ...]

The recordings are downloaded into the folder when they are not there yet. All are CC0 or
CC BY 4.0, which allow use in a paid app. They are left as natural as possible: one unbroken take,
its end faded into its beginning, a gentle treble cut and peaks turned down. No denoising and no
synthesis (H, 2026-12-31: the earlier ones sounded "computer generated").

Requirements: numpy, scipy and ffmpeg.
"""

from __future__ import annotations

import hashlib
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from scipy.ndimage import maximum_filter1d

from generate_soundscapes import (BITRATE_K, CATALOGUE, F, FREQS, LOOP, MUSIC_DIR, N, PAD, PEAK_DB, RATE, ROOT,
                                  TARGET_LUFS, measure, write_wav)


BY, CC0 = "CC BY 4.0", "CC0 1.0"
FS, BSB = "https://cdn.freesound.org/previews/", "https://bigsoundbank.com/UPLOAD/ogg/"
# name: (download, title, author, licence, page)
SOURCES = {
    "wind": (BSB + "1452.ogg", "Strong wind and trees #3", "Joseph Sardin", CC0, "https://bigsoundbank.com/strong-wind-and-trees-3-s1452.html"),
    "leaves": (FS + "169/169031_7037-hq.mp3", "light forest rain", "tim.kahn", BY, "https://freesound.org/people/tim.kahn/sounds/169031/"),
    "terrace": (BSB + "1019.ogg", "Summer rain on terrace", "Joseph Sardin", CC0, "https://bigsoundbank.com/summer-rain-on-terrace-s1019.html"),
    "lake": (FS + "743/743342_13721094-hq.mp3", "Gentle lapping waves - Sand Point Beach 6-20-24", "Ambient-X", BY, "https://freesound.org/people/Ambient-X/sounds/743342/"),
    "garage": (FS + "121/121148_649468-hq.mp3", "Rain and rolling thunder", "juskiddink", BY, "https://freesound.org/people/juskiddink/sounds/121148/"),
    "fireplace": (FS + "414/414482_1738686-hq.mp3", "Fireplace burning", "giddster", CC0, "https://freesound.org/people/giddster/sounds/414482/"),
    "campfire": (FS + "170/170247_739478-hq.mp3", "campfire_01", "matucha", BY, "https://freesound.org/people/matucha/sounds/170247/"),
    "beach": (BSB + "1446.ogg", "Small waves and beach #1", "Joseph Sardin", CC0, "https://bigsoundbank.com/small-waves-and-beach-1-s1446.html"),
    "stream": (FS + "72/72044_634166-hq.mp3", "Mountain Stream 2", "Benboncan", BY, "https://freesound.org/people/Benboncan/sounds/72044/"),
    "birds": (FS + "33/33827_18799-hq.mp3", "morning_in_the_forest_2007_04_15", "reinsamba", BY, "https://freesound.org/people/reinsamba/sounds/33827/"),
    "cafe": (FS + "233/233280_4056007-hq.mp3", "Ambience Coffee Shop 1", "JarredGibb", CC0, "https://freesound.org/people/JarredGibb/sounds/233280/"),
    "crickets": (FS + "331/331444_989468-hq.mp3", "Gentle rich cricket and insects at night rural-Lebanon", "The_Sound_Side", CC0, "https://freesound.org/people/The_Sound_Side/sounds/331444/"),
}


def load(folder: Path, name: str) -> np.ndarray:
    url = SOURCES[name][0]
    path = folder / (name + url[-4:])
    if not path.exists():
        folder.mkdir(parents=True, exist_ok=True)
        subprocess.run(["curl", "-sfL", "--retry", "3", "-o", str(path) + ".part", url], check=True)
        Path(str(path) + ".part").rename(path)
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ar", str(RATE), "-ac", "2", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype="<f4").reshape(-1, 2).astype(float)


def cut(x: np.ndarray, start: float, fade: float) -> np.ndarray:
    """LOOP seconds from `start`, with the following `fade` seconds blended into the beginning."""
    a, k = int(start * RATE), int(fade * RATE)
    out = x[a:a + N].copy()
    tail = x[a + N:a + N + k]
    if len(out) < N or len(tail) < k:
        raise ValueError("recording too short for this cut")
    t = np.linspace(0, np.pi / 2, k)[:, None]
    out[:k] = out[:k] * np.sin(t) + tail * np.cos(t)
    return out


def eq(x: np.ndarray, low: float, soft: float, *bells: tuple) -> np.ndarray:
    """Circular EQ: roll off rumble below `low` Hz, ease the treble by `soft` dB from about 3 kHz up,
    then (centre Hz, dB, width in octaves) bells."""
    db = -10 * np.log10(1 + (low / F) ** 6) - soft * F ** 2 / (F ** 2 + 3_500.0 ** 2)
    for centre, gain, width in bells:
        db += gain * np.exp(-0.5 * (np.log2(F / centre) / width) ** 2)
    return np.fft.irfft(np.fft.rfft(x, axis=0) * 10 ** (db / 20)[:, None], N, axis=0)


def smooth(curve: np.ndarray, seconds: float) -> np.ndarray:
    """Circular Gaussian blur of a control curve."""
    return np.fft.irfft(np.fft.rfft(curve) * np.exp(-0.5 * (2 * np.pi * FREQS * seconds) ** 2), N)


def level(x: np.ndarray, seconds: float, amount: float) -> np.ndarray:
    """Even out slow loudness changes. amount 0 leaves them, 1 removes them."""
    env = np.sqrt(np.maximum(smooth((x ** 2).mean(axis=1), seconds), 1e-12))
    return x * ((env / np.sqrt(np.mean(env ** 2))) ** -amount)[:, None]


def limit(x: np.ndarray, crest_db: float) -> np.ndarray:
    """Turn sudden peaks down smoothly, so nothing jumps out while you work."""
    top = 10 ** (crest_db / 20) * np.sqrt(np.mean(x ** 2))
    peak = maximum_filter1d(np.abs(x).max(axis=1), int(0.012 * RATE), mode="wrap")
    return x * smooth(np.minimum(1, top / np.maximum(peak, 1e-9)), 0.003)[:, None]


def rms(x: np.ndarray) -> np.ndarray:
    return x / np.sqrt(np.mean(x ** 2))


def wind(src): return limit(level(eq(cut(load(src, "wind"), 0, 5), 60, 6), 3, 0.6), 11)
def leaves(src): return limit(eq(cut(load(src, "leaves"), 189, 5), 60, 6), 12)
def lake(src): return limit(level(eq(cut(load(src, "lake"), 10, 5), 60, 5), 3, 0.3), 12)
def ocean(src): return limit(level(eq(cut(load(src, "beach"), 66, 6), 45, 4), 3, 0.25), 12)
def rain(src): return limit(level(eq(cut(load(src, "terrace"), 91, 5), 60, 5), 3, 0.4), 12)
def stream(src): return limit(eq(cut(load(src, "stream"), 8, 4), 80, 5), 12)
def thunder(src): return limit(level(eq(cut(load(src, "garage"), 183, 4), 35, 3), 3, 0.2), 12)
def crickets(src): return limit(level(eq(cut(load(src, "crickets"), 60, 5), 60, 4), 3, 0.3), 12)


def cabin(src):
    roof = rms(eq(cut(load(src, "garage"), 118, 5), 50, 7))
    return limit(roof + 0.8 * limit(rms(eq(cut(load(src, "fireplace"), 3, 5), 60, 4)), 13), 13)


def campfire(src): return limit(level(eq(cut(load(src, "campfire"), 6, 5), 60, 6, (170, -6, 0.9)), 3, 0.4), 14)


def birds(src):
    song = limit(level(eq(cut(load(src, "birds"), 0, 5), 120, 5), 2, 0.4), 12)
    return limit(rms(song) + 0.35 * rms(eq(cut(load(src, "stream"), 20, 4), 80, 9)), 12)


# id: (scene, recordings used, type, subtitle)
SCENES = {
    "color-white-air": (wind, ["wind"], "Wind in the trees", "A steady breeze moving through tall trees."),
    "color-pink-rain": (leaves, ["leaves"], "Light rain", "Light rain falling on leaves in a quiet forest."),
    "color-blue-glass": (lake, ["lake"], "Lake shore", "Small waves lapping at a lake shore at sunrise."),
    "color-brown-earth": (cabin, ["garage", "fireplace"], "Rain and fireplace", "Rain on a wooden roof with a fire burning inside."),
    "scape-steady-rain": (rain, ["terrace"], "Rain", "Summer rain falling on a terrace, with no thunder."),
    "scape-ocean-tide": (ocean, ["beach"], "Ocean waves", "Small waves rolling in and draining off the sand."),
    "scape-mountain-stream": (stream, ["stream"], "Running water", "Clear running water that covers nearby chatter."),
    "scape-distant-thunder": (thunder, ["garage"], "Rain and thunder", "Rain on a wooden roof with slow, far-off thunder."),
    "scape-forest-morning": (birds, ["birds", "stream"], "Birds and stream", "Morning birdsong in the woods beside a stream."),
    "scape-campfire-glow": (campfire, ["campfire"], "Crackling fire", "A real campfire, recorded up close."),
    "scape-cricket-night": (crickets, ["crickets"], "Night crickets", "Soft crickets on a summer night in the country."),
}


def credit(names: list) -> str:
    def one(n):
        _, title, author, licence, page = SOURCES[n]
        where = f"freesound.org/s/{page.split('/')[-2]}" if "freesound" in page else "bigsoundbank.com"
        return f'"{title}" {author} ({where}, {licence})'
    text = " and ".join(one(n) for n in names) + " · edited into a loop"
    if any(SOURCES[n][3] == BY for n in names):
        text += " · Licensed under Creative Commons: By Attribution 4.0 License · http://creativecommons.org/licenses/by/4.0/"
    return text


# The Ambience choices in Settings and the player (js/store.js) that play one of these files.
AMBIENCE = {"rain": "scape-steady-rain", "ocean": "scape-ocean-tide", "forest": "scape-forest-morning"}


def encode(wav: Path, out: Path) -> tuple:
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(wav), "-c:a", "aac", "-b:a", f"{BITRATE_K}k",
                    "-cutoff", "20000", "-map_metadata", "-1", "-fflags", "+bitexact", "-flags:a", "+bitexact",
                    "-movflags", "+faststart", str(out)], check=True)
    return measure(out), out.read_bytes()


def master(wav: Path, data: np.ndarray) -> None:
    """Set the loudness and write the loop with a little of itself on each side."""
    pad = int(PAD * RATE)
    data = rms(data) * 0.05
    write_wav(wav, data)
    m = measure(wav)
    data *= 10 ** (min(TARGET_LUFS - m["lufs"], PEAK_DB - m["peak"]) / 20)
    write_wav(wav, np.concatenate([data[-pad:], data, data[:pad]]))


def ambience(doc: dict, name: str, file: str, version: str, m: dict) -> None:
    entry = next(a for a in doc["ambience"] if a["id"] == name)
    entry.update({"file": file, "durationSec": LOOP + 2 * PAD, "lufs": m["lufs"], "truePeakDb": m["truePeakDb"],
                  "gainDb": round(-20 - m["lufs"], 1)})
    store = ROOT / "js" / "store.js"
    text = store.read_text(encoding="utf-8")
    text = re.sub(rf"(id: '{name}',.*?file: )'[^']*'", rf"\1'{file}?v={version}'", text)
    store.write_text(text, encoding="utf-8")


def main() -> None:
    src, only = Path(sys.argv[1]), set(sys.argv[2:])
    doc = json.loads(CATALOGUE.read_text(encoding="utf-8"))
    tracks = {t["id"]: t for t in doc["tunes"]}
    with tempfile.TemporaryDirectory(prefix="pf-soundscapes-") as tmp:
        wav = Path(tmp) / "scene.wav"
        for track_id, (make, used, kind, subtitle) in SCENES.items():
            if only and track_id not in only:
                continue
            master(wav, make(src))
            entry = tracks[track_id]
            out = MUSIC_DIR / entry["file"]
            m, blob = encode(wav, out)
            by = any(SOURCES[n][3] == BY for n in used)
            entry.update({
                "type": kind, "subtitle": subtitle, "credit": credit(used), "licence": BY if by else CC0,
                "licenceUrl": f"https://creativecommons.org/{'licenses/by/4.0' if by else 'publicdomain/zero/1.0'}/",
                "pageUrl": SOURCES[used[0]][4], "sourceUrl": SOURCES[used[0]][4],
                "transcode": {"from": "field recording",
                              "cmd": f"scripts/import_soundscapes.py (loop, gentle EQ → ffmpeg AAC-LC {BITRATE_K}k stereo)"},
                "encoding": f"AAC-LC {BITRATE_K}k stereo", "bitrateKbps": BITRATE_K, "sampleRate": RATE,
                "bytes": len(blob), "sha256": hashlib.sha256(blob).hexdigest(),
                "gainDb": round(-16 - m["lufs"], 1), "lufs": m["lufs"], "lra": m["lra"], "truePeakDb": m["peak"],
                "durationSec": LOOP + 2 * PAD, "outSec": LOOP + 2 * PAD,
                "loopStartSec": PAD, "loopSec": LOOP,
            })
            print(track_id, m, f"{len(blob) / 1000:.0f} kB")
        if not only or "cafe" in only:
            out = ROOT / "assets" / "sounds" / "amb_cafe.m4a"
            master(wav, limit(level(eq(cut(load(src, "cafe"), 81, 5), 80, 5), 3, 0.4), 12))
            m, blob = encode(wav, out)
            ambience(doc, "cafe", out.name, hashlib.sha256(blob).hexdigest()[:8], {**m, "truePeakDb": m["peak"]})
    for name, track_id in AMBIENCE.items():
        t = tracks[track_id]
        ambience(doc, name, f"../music/{t['file']}", t["sha256"][:8], t)
    total = sum(int(t.get("bytes") or 0) for t in doc["tracks"] + doc["tunes"])
    doc["budget"]["estimatedBytes"] = doc["budget"]["actualBytes"] = total
    # The homepage mixer plays the same files: keep its loudness and cache version in step.
    demo = ROOT / "mix-demo.js"
    text = demo.read_text(encoding="utf-8")
    for track_id in SCENES:
        t = tracks[track_id]
        text = re.sub(rf"(scape\('{track_id}',.*?), [\d.]+(?:, '\w+')?\)(,?)$", rf"\1, {t['gainDb']}, '{t['sha256'][:8]}')\2", text, flags=re.M)
    demo.write_text(text, encoding="utf-8")
    CATALOGUE.write_text(json.dumps(doc, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
