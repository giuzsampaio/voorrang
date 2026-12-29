# Voorrang audio pipeline

Turns `data/topics/*/audio.json` and `data/extra/audio.json` into
`assets/audio/<id>.mp3` and `data/audio-index.json`.

## Rebuild everything

```sh
tools/tts/setup.sh && tools/tts/build_audio.py
```

Only new or changed episodes are built (hash of the normalised script, voices and
mix settings). `--only ID ...` limits the run, `--force` rebuilds, `--jobs N` sets
the number of parallel processes (default: one per core). A broken episode is
reported, the rest are still built, and the exit code is non-zero. Do not run two
builds at once: both write the same index.

## Speed and size

Measured on 4 cores, no GPU, with other work running on the machine:

- real-time factor (wall / audio) 0.22 with 4 processes x 1 thread (benchmark),
  0.24 for 2 real episodes with 2 processes x 2 threads;
- 19 episodes (about 2.3 h of audio): roughly 30 to 40 minutes;
- MP3 56 kbps CBR mono 24 kHz: about 420 KB per minute, about 60 MB in total.

## Voices

Kokoro multi-lang v1.0 through sherpa-onnx: more natural than Piper and fast
enough for the whole catalogue, so Piper is not used. Phonemes come from misaki (the G2P Kokoro was
trained with), with espeak for words missing from its dictionary.

| Host | Voice | Speed | Why |
|------|-------|-------|-----|
| A, Annie | `bf_emma`, British female | 0.90 | Kokoro's best-rated British voice, lower and calmer than `bf_isabella` |
| B, learner | `am_michael`, American male | 0.95 | Warm, much lower pitch (about 120 Hz against 180 Hz), so easy to tell apart; transcribed without errors, unlike `bm_george` |

To change them edit `VOICES` in `build_audio.py` (that rebuilds everything).

## Pronunciation

`normalise.py` holds the tables (`PRONUNCIATIONS`, `PHRASES`, `SPELL_OUT`,
`SPECIAL`, `UNITS`). Editing one rebuilds only the episodes it affects.
Tests: `tools/tts/.venv/bin/python -B -m unittest discover -s tools/tts`.

Weak spots: Dutch words are approximations in an English voice (`uitgezonderd`,
`bromfiets`, `snorfiets`, `voorrang`, `fietsstraat`, `haaientanden`, `erf`,
`Sjoerd`). The speech recogniser cannot judge them; only listening can.

## Checks

```sh
tools/tts/setup.sh --with-asr
tools/tts/.venv/bin/python -B tools/tts/asr_check.py priority-a01
```

It prints each segment where the transcript differs. Spelling differences
(`km/h`, `3,500`, `meters`) are expected.
