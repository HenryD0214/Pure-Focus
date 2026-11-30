#!/usr/bin/env python3
"""Generate the Pure Focus Frequency Lab audio beds and add them to music.json.

The files are original, deterministic syntheses made locally with Web-Audio-style
DSP: no third-party samples and no download licence to manage.

  python3 scripts/generate_frequency_audio.py

Requirements: numpy and macOS afconvert (part of Xcode command line tools).
"""

from __future__ import annotations

import hashlib
import json
import math
import shutil
import subprocess
import tempfile
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
MUSIC_DIR = ROOT / "assets" / "music"
OUT_DIR = MUSIC_DIR / "Binaural"
CATALOGUE = MUSIC_DIR / "music.json"

SAMPLE_RATE = 48_000
DURATION = 60
CROSSFADE = 2
AAC_BITRATE = 80_000


TRACKS = [
    # Stereo binaural beats: two carriers, a small fixed difference in Hz.
    ("binaural-delta-1", "Delta Drift", "binaural", 180, 1, 1, ["night", "deep"], "Slow two-tone bed for the edge of sleep."),
    ("binaural-delta-2", "Delta Harbor", "binaural", 160, 2, 1, ["night", "deep"], "Low, wide tone with a two-beat difference."),
    ("binaural-theta-3", "Theta Shore", "binaural", 200, 3, 2, ["calm", "deep"], "A soft three-beat stereo pulse."),
    ("binaural-theta-6", "Theta Gate", "binaural", 190, 6, 2, ["calm"], "A steady six-beat rhythm for settling in."),
    ("binaural-alpha-8", "Alpha Window", "binaural", 220, 8, 3, ["bright", "calm"], "Classic eight-beat stereo tone."),
    ("binaural-alpha-10", "Alpha Current", "binaural", 240, 10, 3, ["bright"], "A clear ten-beat difference between ears."),
    ("binaural-alpha-12", "Alpha Sightline", "binaural", 250, 12, 3, ["bright"], "Twelve beats with a light upper carrier."),
    ("binaural-beta-14", "Beta Lift", "binaural", 260, 14, 4, ["uplifting"], "A brighter fourteen-beat focus bed."),
    ("binaural-beta-18", "Beta Line", "binaural", 280, 18, 4, ["uplifting", "night"], "A narrow eighteen-beat stereo pattern."),
    ("binaural-gamma-40", "Gamma Spark", "binaural", 300, 40, 4, ["bright", "uplifting"], "Forty beats for listeners who like detail."),
    # Isochronic tones: one carrier gated on and off at a fixed rate.
    ("isochronic-delta-2", "Slow Pulse", "isochronic", 180, 2, 1, ["night", "deep"], "A two-pulse tone with soft edges."),
    ("isochronic-theta-4", "Pulse Grove", "isochronic", 220, 4, 2, ["calm"], "Four smooth pulses per second."),
    ("isochronic-theta-6", "Rain Gate", "isochronic", 240, 6, 2, ["calm", "night"], "Six pulses over a rounded carrier."),
    ("isochronic-alpha-8", "Alpha Pulse", "isochronic", 256, 8, 3, ["bright"], "Eight even pulses with no sharp clicks."),
    ("isochronic-beta-12", "Steady Signal", "isochronic", 320, 12, 4, ["uplifting"], "Twelve quick pulses for active work."),
    ("isochronic-gamma-40", "Fast Lane", "isochronic", 330, 40, 4, ["bright", "uplifting"], "Forty fast pulses with a gentle envelope."),
    # Auditory color tones: spectral slopes, named by energy per hertz.
    ("color-white-air", "White Air", "color", 0, 0, 2, ["bright"], "Flat spectrum: equal energy in each hertz slice."),
    ("color-pink-rain", "Pink Rain", "color", 0, 0, 2, ["calm", "night"], "1/f slope: equal energy in each octave."),
    ("color-blue-glass", "Blue Glass", "color", 0, 0, 3, ["bright", "uplifting"], "Rising slope with more high-frequency energy."),
    ("color-brown-earth", "Brown Earth", "color", 0, 0, 1, ["deep", "night"], "Steep falling slope: a low, warm bed."),
]

STATION_META = {
    "deep-work": {"icon": "deep", "art": ["#3957a8", "#151f42"], "premium": False},
    "flow": {"icon": "flow", "art": ["#d9744c", "#6339a8"], "premium": False},
    "bright": {"icon": "bright", "art": ["#f0a63c", "#d94f83"], "premium": False},
    "night-owl": {"icon": "night", "art": ["#294b78", "#0b1024"], "premium": False},
    "classical-study": {"icon": "notes", "art": ["#c8a45e", "#6e274e"], "premium": False},
}

NEW_STATIONS = [
    {
        "id": "binaural-focus",
        "title": "Binaural Focus",
        "subtitle": "Stereo beats · headphones recommended",
        "filter": {"genres": ["Binaural"], "moodsAny": ["binaural", "calm", "deep"]},
        "icon": "binaural",
        "art": ["#8b5cf6", "#22d3ee"],
        "premium": True,
    },
    {
        "id": "isochronic-pulse",
        "title": "Isochronic Pulse",
        "subtitle": "Even pulses, no vocals",
        "filter": {"genres": ["Binaural"], "moodsAny": ["bright", "uplifting"]},
        "icon": "pulse",
        "art": ["#f97316", "#7c3aed"],
        "premium": True,
    },
    {
        "id": "color-tones",
        "title": "Color Tones",
        "subtitle": "White, pink, blue and brown beds",
        "filter": {"genres": ["Binaural"], "moodsAny": ["night", "calm", "deep", "bright"]},
        "icon": "prism",
        "art": ["#d946ef", "#0ea5e9"],
        "premium": True,
    },
]


def loop_fade(data: np.ndarray, rate: int, seconds: int = CROSSFADE, keep: int | None = None) -> np.ndarray:
    """Blend tail into head, then taper both edges to zero so the loop has no click."""
    count = min(len(data) - 1, int(rate * seconds))
    if count <= 1:
        return data
    x = np.linspace(1.0, 0.0, count, dtype=np.float64)
    window = 0.5 - 0.5 * np.cos(np.pi * x)  # 1 → 0, Hann-shaped
    data[:count] = data[:count] * (1 - window) + data[len(data) - count:] * window

    # The crossfade alone leaves the first and last samples unrelated (noticeable
    # on low-frequency beds). A 30 ms raised-cosine taper at each edge makes the
    # join silent; it is too short to hear as a dip over a 60-second bed.
    edge = int(rate * 0.03)
    ramp = 0.5 - 0.5 * np.cos(np.pi * np.linspace(0.0, 1.0, edge, dtype=np.float64))
    end = len(data) if keep is None else keep
    data[:edge] *= ramp
    data[end - edge:end] *= ramp[::-1]
    return data


def normalize(data: np.ndarray, peak: float = 0.72) -> np.ndarray:
    top = float(np.max(np.abs(data)))
    if top <= 0:
        return data
    return data * (peak / top)


def render(track: tuple, seed: int) -> np.ndarray:
    track_id, _title, kind, carrier, beat, _energy, _moods, _subtitle = track
    n = SAMPLE_RATE * DURATION
    t = np.arange(n, dtype=np.float64) / SAMPLE_RATE
    rng = np.random.default_rng(seed)

    if kind == "binaural":
        # A 60 s integer-cycle bed: the last sample runs straight into the first.
        drift = 0.9 + 0.1 * np.sin(2 * np.pi * t / DURATION)
        left = np.sin(2 * np.pi * carrier * t)
        right = np.sin(2 * np.pi * (carrier + beat) * t)
        out = np.stack([left * drift, right * drift], axis=1)
        return normalize(out)

    if kind == "isochronic":
        # Raised-cosine gate: 0 → 1 → 0, integer cycles over the whole loop.
        gate = 0.5 - 0.5 * np.cos(2 * np.pi * beat * t)
        carrier_wave = np.sin(2 * np.pi * carrier * t)
        harmonic = 0.18 * np.sin(2 * np.pi * carrier * 2 * t)
        mono = (carrier_wave + harmonic) * gate
        return normalize(np.stack([mono, mono], axis=1))

    if kind == "color":
        extra = SAMPLE_RATE * CROSSFADE
        raw = rng.normal(size=n + extra)
        spectrum = np.fft.rfft(raw)
        freqs = np.maximum(np.fft.rfftfreq(n + extra, 1 / SAMPLE_RATE), 1)
        if "white" in track_id:
            slope = np.ones_like(freqs)
        elif "blue" in track_id:
            slope = np.sqrt(freqs / 1000)
        elif "brown" in track_id:
            slope = 1 / freqs
        else:  # pink / 1/f
            slope = 1 / np.sqrt(freqs)
        spectrum *= slope
        spectrum[0] = 0
        noise = np.fft.irfft(spectrum, n + extra)
        noise = loop_fade(noise, SAMPLE_RATE, keep=n)
        # Gentle one-cycle breath so a 60 s bed does not feel perfectly still.
        breath = 0.88 + 0.12 * np.sin(2 * np.pi * t / DURATION)
        mono = noise[:n] * breath
        return normalize(np.stack([mono, mono], axis=1))

    raise ValueError(f"unknown audio kind: {kind}")


def write_m4a(data: np.ndarray, wav_path: Path, out_path: Path) -> dict:
    pcm = np.clip(data * 32767, -32768, 32767).astype("<i2")
    # interleaved 16-bit stereo WAV header, then afconvert to AAC-LC.
    header = bytearray()
    header += b"RIFF" + (36 + pcm.nbytes).to_bytes(4, "little") + b"WAVE"
    header += b"fmt " + (16).to_bytes(4, "little")
    header += (1).to_bytes(2, "little") + (2).to_bytes(2, "little")
    header += SAMPLE_RATE.to_bytes(4, "little")
    header += (SAMPLE_RATE * 4).to_bytes(4, "little") + (4).to_bytes(2, "little") + (16).to_bytes(2, "little")
    header += b"data" + pcm.nbytes.to_bytes(4, "little")
    wav_path.write_bytes(bytes(header) + pcm.tobytes())

    subprocess.run(
        ["afconvert", "-f", "m4af", "-d", "aac", "-b", str(AAC_BITRATE), "-s", "2", "-q", "127",
         str(wav_path), str(out_path)],
        check=True,
        capture_output=True,
    )
    blob = out_path.read_bytes()
    return {
        "bytes": len(blob),
        "sha256": hashlib.sha256(blob).hexdigest(),
    }


def catalogue_entry(track: tuple, file_info: dict) -> dict:
    track_id, title, kind, carrier, beat, energy, moods, subtitle = track
    label = "Binaural beats" if kind == "binaural" else "Isochronic tone" if kind == "isochronic" else "Auditory color tone"
    return {
        "id": track_id,
        "title": title,
        "artist": "Pure Focus",
        "composer": None,
        "energy": energy,
        "moods": moods + ["binaural"],
        "licence": "CC0 1.0",
        "licenceUrl": "https://creativecommons.org/publicdomain/zero/1.0/",
        "credit": f"Original {label.lower()} generated for Pure Focus Frequency Lab · CC0 1.0",
        "sourceUrl": None,
        "pageUrl": "https://purefocus.me/frequency-lab.html",
        "isrc": None,
        "genre": "Binaural",
        "file": f"Binaural/{track_id}.m4a",
        "format": "m4a",
        "transcode": {
            "from": "generated WAV",
            "cmd": "scripts/generate_frequency_audio.py (numpy synthesis → afconvert AAC-LC 80k stereo)",
        },
        "encoding": "AAC-LC 80k stereo",
        "bytes": file_info["bytes"],
        "lufs": None,
        "lra": None,
        "truePeakDb": None,
        "gainDb": 0,
        "limited": False,
        "inSec": 0,
        "outSec": DURATION,
        "headFadeSec": 0,
        "tailFadeSec": 0,
        "durationSec": DURATION,
        "sampleRate": SAMPLE_RATE,
        "channels": 2,
        "bitrateKbps": AAC_BITRATE // 1000,
        "bpm": beat or None,
        "sha256": file_info["sha256"],
        "subtitle": subtitle,
        "carrierHz": carrier or None,
        "beatHz": beat or None,
        "toneKind": kind,
    }


def main() -> None:
    if not shutil.which("afconvert"):
        raise SystemExit("afconvert is required (install Xcode command line tools)")
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    doc = json.loads(CATALOGUE.read_text(encoding="utf-8"))

    new_entries = []
    with tempfile.TemporaryDirectory(prefix="pf-frequency-") as tmp:
        wav_path = Path(tmp) / "bed.wav"
        for index, track in enumerate(TRACKS):
            out_path = OUT_DIR / f"{track[0]}.m4a"
            data = render(track, seed=1000 + index)
            info = write_m4a(data, wav_path, out_path)
            wav_path.unlink(missing_ok=True)  # keep the temp directory small
            new_entries.append(catalogue_entry(track, info))
            print(f"{track[0]:24s} {info['bytes'] / 1024:7.1f} KB  {out_path.name}")

    # Keep the catalogue deterministic on repeated runs.
    doc["tracks"] = [t for t in doc.get("tracks", []) if t.get("genre") != "Binaural"] + new_entries
    genres = [g for g in doc.get("genres", []) if g.get("id") != "Binaural"]
    genres.append({
        "id": "Binaural",
        "title": "Binaural Focus Lab",
        "crossfadeSec": 6,
        "trimDb": -1.5,
        "art": ["#8b5cf6", "#22d3ee"],
        "symbol": "waveform.path.ecg",
        "icon": "binaural",
        "premium": True,
    })
    doc["genres"] = genres

    stations = doc.get("stations", [])
    for station in stations:
        meta = STATION_META.get(station.get("id"))
        if meta:
            station.update(meta)
    doc["stations"] = [s for s in stations if s.get("id") not in {n["id"] for n in NEW_STATIONS}] + NEW_STATIONS

    doc["version"] = 3
    doc["generated"] = "2026-11-29"
    total = sum(int(t.get("bytes") or 0) for t in doc["tracks"])
    doc.setdefault("budget", {})["maxBytes"] = 280_000_000
    doc["budget"]["estimatedBytes"] = total
    doc["budget"]["actualBytes"] = total
    CATALOGUE.write_text(json.dumps(doc, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"\nUpdated {CATALOGUE.relative_to(ROOT)}: {len(doc['tracks'])} tracks, {total / 1_000_000:.1f} MB total")


if __name__ == "__main__":
    main()
