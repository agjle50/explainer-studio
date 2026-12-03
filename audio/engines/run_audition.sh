#!/usr/bin/env bash
# Audition every installed TTS engine on the same text, then score them against the script (word similarity).
#   bash audio/engines/run_audition.sh <text.txt> <out-dir> [reference.wav]
# Listen to <out-dir>/<engine>.wav yourself: the score only checks the words, not how human it sounds.
set -euo pipefail
E="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$E/../.." && pwd)"
T="${1:?text file}"
O="${2:?output dir}"
REF="${3:-}"
mkdir -p "$O"
PY() { if [ -x "$1/.venv/Scripts/python.exe" ]; then echo "$1/.venv/Scripts/python.exe"; else echo "$1/.venv/bin/python"; fi; }
outs=()
for n in qwen3tts voxcpm chatterbox; do
  [ -d "$E/$n/.venv" ] || { echo "== $n not installed (node tools/setup/setup.mjs --engine $n)"; continue; }
  echo "== $n $(date +%T)"
  "$(PY "$E/$n")" "$E/bench.py" "$n" "$T" "$O/$n.wav" 2>&1 | grep -v -i "warn" | tail -6
  outs+=("$O/$n.wav")
done
"$(PY "$ROOT/audio")" "$E/compare.py" "$T" "${outs[@]}" ${REF:+"$REF"} 2>&1 | grep -E "similarity|rror" || true
echo "all done $(date +%T)"
