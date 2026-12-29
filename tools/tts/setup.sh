#!/usr/bin/env bash
# Idempotent: venv, dependencies and models for the audio pipeline.
# Usage: tools/tts/setup.sh [--with-asr]   (--with-asr adds Whisper for asr_check.py)
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"

[ -x .venv/bin/python ] && .venv/bin/python -c 'import sys' 2>/dev/null || python3 -m venv .venv
.venv/bin/python -c 'import sherpa_onnx, misaki, num2words, spacy, phonemizer, espeakng_loader, numpy, en_core_web_sm' 2>/dev/null \
  || .venv/bin/pip install -q -r requirements.txt

fetch() { # release-tag model-name marker-file
  [ -f "models/$2/$3" ] && return 0
  mkdir -p models
  local tmp
  tmp=$(mktemp -d)
  curl -fL --retry 3 -o "$tmp/m.tar.bz2" \
    "https://github.com/k2-fsa/sherpa-onnx/releases/download/$1/$2.tar.bz2"
  tar -xjf "$tmp/m.tar.bz2" -C models
  rm -rf "$tmp"
}
fetch tts-models kokoro-multi-lang-v1_0 model.onnx
if [ "${1:-}" = "--with-asr" ]; then
  fetch asr-models sherpa-onnx-whisper-small.en small.en-encoder.int8.onnx
fi
command -v ffmpeg >/dev/null || { echo "ffmpeg is required" >&2; exit 1; }
echo "TTS setup OK"
