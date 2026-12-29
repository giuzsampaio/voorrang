#!/usr/bin/env python3
"""Build podcast MP3s and data/audio-index.json from the audio scripts.

    tools/tts/build_audio.py [--only ID ...] [--force] [--jobs N]
"""
import argparse
import hashlib
import json
import multiprocessing as mp
import os
import re
import subprocess
import sys
import tempfile
import time
import warnings
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

HERE = Path(__file__).resolve().parent
VENV = HERE / ".venv"
if VENV.exists() and Path(sys.prefix).resolve() != VENV.resolve():
    os.execv(VENV / "bin" / "python", [str(VENV / "bin" / "python"), *sys.argv])

sys.dont_write_bytecode = True
import numpy as np  # noqa: E402

sys.path.insert(0, str(HERE))
from normalise import normalise  # noqa: E402

MODEL = HERE / "models" / "kokoro-multi-lang-v1_0"
TOPICS = ["basics", "priority", "signs", "speed", "parking", "hazards", "vehicle", "law"]
# A = Annie (British female), B = the learner (American male).
VOICES = {
    "A": {"name": "bf_emma", "sid": 21, "speed": 0.90, "british": True},
    "B": {"name": "am_michael", "sid": 16, "speed": 0.95, "british": False},
}
SR = 24000
GAP, GAP_SPEAKER = 0.35, 0.60
LUFS, BITRATE = -16, "56k"
VERSION = 1  # bump when the synthesis or mixing code changes the sound


# ---------- scripts ----------

def load_scripts(root):
    """Return (episodes in final order, list of error strings)."""
    episodes, errors, seen = [], [], set()
    sources = [(t, root / "data" / "topics" / t / "audio.json") for t in TOPICS]
    sources.append(("extra", root / "data" / "extra" / "audio.json"))
    for ti, (topic, path) in enumerate(sources):
        if not path.exists():
            continue
        try:
            items = json.loads(path.read_text(encoding="utf-8"))["episodes"]
            assert isinstance(items, list)
        except Exception as e:
            errors.append(f"{path}: cannot read ({type(e).__name__}: {e})")
            continue
        for n, ep in enumerate(items):
            eid = ep.get("id") if isinstance(ep, dict) else None
            try:
                assert isinstance(eid, str) and re.fullmatch(r"[a-z0-9-]+", eid), "bad id"
                assert eid not in seen, "duplicate id"
                for s in ep["segments"]:
                    if "pause" in s:
                        assert 0 <= float(s["pause"]) <= 30, "bad pause"
                    else:
                        assert s["v"] in VOICES and s["text"].strip(), "bad segment"
                assert any("text" in s for s in ep["segments"]), "no speech"
                seen.add(eid)
                episodes.append({
                    "id": eid, "topic": topic, "kind": ep["kind"], "title": ep["title"],
                    "summary": ep["summary"], "segments": ep["segments"],
                    "track": ti * 2 + n + 1,
                })
            except Exception as e:
                errors.append(f"{path}: episode {eid or n}: {type(e).__name__}: {e}")
    return episodes, errors


def episode_hash(ep):
    spoken = [["pause", float(s["pause"])] if "pause" in s else [s["v"], normalise(s["text"])]
              for s in ep["segments"]]
    key = [VERSION, VOICES, GAP, GAP_SPEAKER, LUFS, BITRATE, ep["title"], spoken]
    return hashlib.sha256(json.dumps(key, sort_keys=True).encode()).hexdigest()[:16]


# ---------- synthesis (runs in worker processes) ----------

class Engine:
    def __init__(self, threads):
        warnings.filterwarnings("ignore")
        import espeakng_loader
        import sherpa_onnx
        from misaki import en, espeak
        from phonemizer.backend.espeak.wrapper import EspeakWrapper

        # espeak (bundled in a wheel) reads words missing from the dictionary.
        EspeakWrapper.set_library(espeakng_loader.get_library_path())
        EspeakWrapper.set_data_path(espeakng_loader.get_data_path())
        self.g2p = {
            v: en.G2P(trf=False, british=c["british"], unk="",
                      fallback=espeak.EspeakFallback(british=c["british"]))
            for v, c in VOICES.items()
        }
        kokoro = sherpa_onnx.OfflineTtsKokoroModelConfig(
            model=str(MODEL / "model.onnx"), voices=str(MODEL / "voices.bin"),
            tokens=str(MODEL / "tokens.txt"), data_dir=str(MODEL / "espeak-ng-data"),
            lexicon=str(MODEL / "lexicon-gb-en.txt"))
        self.tts = sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(
            model=sherpa_onnx.OfflineTtsModelConfig(kokoro=kokoro, num_threads=threads)))
        self.Config = sherpa_onnx.GenerationConfig

    def chunks(self, voice, text, limit=400):
        """Phonemise, keeping each chunk within the model's input limit."""
        whole = self.g2p[voice](text)[0]
        if len(whole) <= limit:
            return [whole]
        out = [""]
        for part in re.split(r"(?<=[.!?;:,])\s+", whole):
            if out[-1] and len(out[-1]) + len(part) >= limit:
                out.append("")
            out[-1] = f"{out[-1]} {part}".strip()
        return out

    def say(self, voice, text):
        cfg = self.Config()
        cfg.sid, cfg.speed = VOICES[voice]["sid"], VOICES[voice]["speed"]
        parts = []
        for ps in self.chunks(voice, normalise(text)):
            cfg.phoneme_codepoints = [[ord(c) for c in ps]]
            audio = self.tts.generate("", cfg)
            assert audio.sample_rate == SR
            parts.append(np.asarray(audio.samples, dtype=np.float32))
        x = np.concatenate(parts)
        loud = np.flatnonzero(np.abs(x) > 0.004)
        assert loud.size, f"silent synthesis for: {text!r}"
        pad = int(0.04 * SR)
        return x[max(0, loud[0] - pad): loud[-1] + pad]


def silence(seconds):
    return np.zeros(int(round(seconds * SR)), dtype=np.float32)


def chime():
    out = []
    for freq, dur in ((659.25, 0.22), (880.0, 0.55)):
        t = np.arange(int(dur * SR)) / SR
        env = np.minimum(1, t / 0.01) * np.exp(-t * 6)
        out.append((0.18 * env * np.sin(2 * np.pi * freq * t)).astype(np.float32))
    return np.concatenate(out + [silence(0.5)])


def mix(engine, segments):
    parts = [chime()]
    length = len(parts[0])
    cues, last_voice, pause = [], None, 0.0

    def add(x):
        nonlocal length
        parts.append(x)
        length += len(x)

    for s in segments:
        if "pause" in s:
            pause += float(s["pause"])
            continue
        x = engine.say(s["v"], s["text"])
        gap = 0.0 if last_voice is None else (GAP if s["v"] == last_voice else GAP_SPEAKER)
        add(silence(max(gap, pause)))
        cues.append({"t": round(length / SR, 2), "v": s["v"], "text": s["text"]})
        add(x)
        last_voice, pause = s["v"], 0.0
    add(silence(pause + 0.6))
    return np.concatenate(parts), cues


def ffmpeg(args, data):
    p = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-y", *args],
                       input=data, capture_output=True)
    if p.returncode:
        raise RuntimeError("ffmpeg: " + p.stderr.decode(errors="replace")[-500:])
    return p.stderr.decode(errors="replace")


def encode(pcm, ep, dest):
    raw = pcm.astype("<f4").tobytes()
    source = ["-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "pipe:0"]
    target = f"loudnorm=I={LUFS}:TP=-2:LRA=11"
    log = ffmpeg([*source, "-af", target + ":print_format=json", "-f", "null", "-"], raw)
    m = json.loads(log[log.rindex("{"): log.rindex("}") + 1])
    second = (f"{target}:linear=true:measured_I={m['input_i']}:measured_TP={m['input_tp']}"
              f":measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}"
              f":offset={m['target_offset']}")
    tmp = dest.with_suffix(".tmp.mp3")
    try:
        ffmpeg([*source, "-af", second, "-ar", str(SR), "-ac", "1", "-c:a", "libmp3lame",
                "-b:a", BITRATE, "-id3v2_version", "3",
                "-metadata", f"title={ep['title']}", "-metadata", "album=Voorrang",
                "-metadata", f"track={ep['track']}", str(tmp)], raw)
        os.replace(tmp, dest)
    finally:
        tmp.unlink(missing_ok=True)


_engine = None


def build_one(ep, dest, threads):
    global _engine
    started = time.time()
    if _engine is None:
        _engine = Engine(threads)
    pcm, cues = mix(_engine, ep["segments"])
    encode(pcm, ep, Path(dest))
    return cues, round(len(pcm) / SR, 2), time.time() - started


# ---------- main ----------

def entry(ep, digest, seconds, size, cues):
    return {"id": ep["id"], "topic": ep["topic"], "kind": ep["kind"], "title": ep["title"],
            "summary": ep["summary"], "file": f"assets/audio/{ep['id']}.mp3",
            "seconds": seconds, "bytes": size, "hash": digest, "cues": cues}


def write_index(path, index, order):
    rank = {eid: i for i, eid in enumerate(order)}
    items = sorted(index.values(), key=lambda e: (rank.get(e["id"], len(rank)), e["id"]))
    with tempfile.NamedTemporaryFile("w", dir=path.parent, delete=False, encoding="utf-8") as f:
        json.dump(items, f, ensure_ascii=False, separators=(",", ":"))
    os.chmod(f.name, 0o644)
    os.replace(f.name, path)


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--only", nargs="+", metavar="ID")
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--jobs", type=int, default=os.cpu_count() or 1)
    ap.add_argument("--root", type=Path, default=HERE.parent.parent,
                    help="folder holding data/ and assets/ (for test builds)")
    args = ap.parse_args()
    if not (MODEL / "model.onnx").exists():
        sys.exit("Model missing: run tools/tts/setup.sh first")

    root = args.root.resolve()
    audio_dir = root / "assets" / "audio"
    audio_dir.mkdir(parents=True, exist_ok=True)
    index_path = root / "data" / "audio-index.json"
    episodes, errors = load_scripts(root)
    for e in errors:
        print("ERROR", e, file=sys.stderr)
    try:
        index = {e["id"]: e for e in json.loads(index_path.read_text(encoding="utf-8"))}
    except (OSError, ValueError, KeyError, TypeError):
        index = {}
    order = [e["id"] for e in episodes]
    for missing in sorted(set(args.only or []) - set(order)):
        errors.append(f"--only {missing}: no such episode")
        print("ERROR", errors[-1], file=sys.stderr)

    # Drop episodes that no longer have a script (only when every script was readable).
    if not args.only and not errors:
        for eid in set(index) - set(order):
            (audio_dir / f"{eid}.mp3").unlink(missing_ok=True)
            del index[eid]

    todo = []
    for ep in episodes:
        if args.only and ep["id"] not in args.only:
            continue
        digest = episode_hash(ep)
        old = index.get(ep["id"])
        mp3 = audio_dir / f"{ep['id']}.mp3"
        if (not args.force and old and old["hash"] == digest and mp3.exists()
                and mp3.stat().st_size == old["bytes"]):
            texts = [s["text"] for s in ep["segments"] if "text" in s]
            cues = [dict(c, text=t) for c, t in zip(old["cues"], texts)]
            index[ep["id"]] = entry(ep, digest, old["seconds"], old["bytes"], cues)
            print(f"skip  {ep['id']} (unchanged)")
        else:
            todo.append((ep, digest, mp3))
    write_index(index_path, index, order)

    started, total = time.time(), 0.0
    if todo:
        jobs = max(1, min(args.jobs, len(todo)))
        threads = max(1, (os.cpu_count() or 1) // jobs)
        print(f"building {len(todo)} episode(s), {jobs} process(es) x {threads} thread(s)")
        todo.sort(key=lambda x: -sum(len(s.get("text", "")) for s in x[0]["segments"]))
        with ProcessPoolExecutor(jobs, mp_context=mp.get_context("spawn")) as pool:
            futures = {pool.submit(build_one, ep, str(mp3), threads): (ep, digest, mp3)
                       for ep, digest, mp3 in todo}
            for f in as_completed(futures):
                ep, digest, mp3 = futures[f]
                try:
                    cues, seconds, took = f.result()
                except Exception as e:
                    errors.append(f"{ep['id']}: {type(e).__name__}: {e}")
                    print("ERROR", errors[-1], file=sys.stderr, flush=True)
                    continue
                total += seconds
                index[ep["id"]] = entry(ep, digest, seconds, mp3.stat().st_size, cues)
                write_index(index_path, index, order)
                print(f"built {ep['id']}: {seconds / 60:.1f} min audio in {took:.0f} s", flush=True)
    wall = time.time() - started
    if total:
        print(f"total {total / 60:.1f} min audio in {wall / 60:.1f} min wall "
              f"(real-time factor {wall / total:.3f})")
    if errors:
        sys.exit(f"{len(errors)} problem(s); see ERROR lines above")


if __name__ == "__main__":
    main()
