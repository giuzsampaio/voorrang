#!/usr/bin/env python3
"""Intelligibility check: transcribe built episodes segment by segment with Whisper.

    tools/tts/setup.sh --with-asr
    tools/tts/.venv/bin/python tools/tts/asr_check.py [--root DIR] ID ...
Prints every segment whose transcript differs, for reading by eye.
"""
import argparse
import difflib
import json
import re
import subprocess
from pathlib import Path

import numpy as np
import sherpa_onnx

HERE = Path(__file__).resolve().parent
M = HERE / "models" / "sherpa-onnx-whisper-small.en"


def words(s):
    return re.sub(r"[^a-z0-9' ]", " ", s.lower().replace("-", " ")).split()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", type=Path, default=HERE.parent.parent)
    ap.add_argument("ids", nargs="+")
    a = ap.parse_args()
    rec = sherpa_onnx.OfflineRecognizer.from_whisper(
        encoder=str(M / "small.en-encoder.int8.onnx"), decoder=str(M / "small.en-decoder.int8.onnx"),
        tokens=str(M / "small.en-tokens.txt"), language="en", task="transcribe", num_threads=4)
    index = {e["id"]: e for e in json.loads((a.root / "data" / "audio-index.json").read_text())}
    for eid in a.ids:
        ep = index[eid]
        raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(a.root / ep["file"]),
                              "-ar", "16000", "-f", "f32le", "-"],
                             capture_output=True, check=True).stdout
        x = np.frombuffer(raw, np.float32)
        ends = [c["t"] for c in ep["cues"][1:]] + [ep["seconds"]]
        total = matched = 0
        for cue, end in zip(ep["cues"], ends):
            clip = x[int((cue["t"] - 0.1) * 16000): int(min(end, cue["t"] + 29) * 16000)]
            stream = rec.create_stream()
            stream.accept_waveform(16000, clip)
            rec.decode_stream(stream)
            ref, hyp = words(cue["text"]), words(stream.result.text)
            total += len(ref)
            matched += sum(b.size for b in difflib.SequenceMatcher(None, ref, hyp, False).get_matching_blocks())
            if ref != hyp:
                print(f"{cue['t']:7.2f} {cue['v']} REF {cue['text']}\n          HYP {stream.result.text.strip()}")
        print(f"{eid}: {100 * matched / total:.1f}% of {total} words matched")


if __name__ == "__main__":
    main()
