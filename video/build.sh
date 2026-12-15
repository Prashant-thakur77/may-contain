#!/usr/bin/env bash
# Rebuild the film from takes to final.mp4. Run from anywhere; needs the harness captures in work/harness,
# the takes in narration/takes and the footage in footage/raw.
set -euo pipefail
cd "$(dirname "$0")"
export PATH="$HOME/.nvm/versions/node/v24.24.0/bin:$PATH"
PY=~/.venvs/tts/bin/python
# renders write several GB of temporary frames: keep them on disk, not in an in-memory /tmp
export TMPDIR="$PWD/work/tmp"
mkdir -p "$TMPDIR"

node figures.mjs
node check_figures.mjs
$PY tools/vo_timeline.py narration.json narration/takes --film work/film_meta.json --out narration
$PY tools/captions.py narration/vo_full.wav narration/script.txt --out narration/captions
python3 make_film.py
python3 sfx.py
python3 music.py

(cd film && npx tsc --noEmit && npx remotion render src/index.ts Film out/film.mp4 --codec=h264 --crf=16 \
  --pixel-format=yuv420p --color-space=bt709 --concurrency=3 --gl=angle-egl --muted)
(cd audio && python3 ../tools/mix.py ../mix.json --mux ../film/out/film.mp4 ../film/out/film_mixed.mp4)

$PY tools/karaoke_burn.py --film film/out/film_mixed.mp4 --cues narration/captions/film.srt --out final.mp4 \
  --font-file film/public/fonts/archivo-latin-wdth-normal.woff2 --weight 800 --accent E7B416 \
  --asr work/asr_words.json
mv final.ass work/
ffmpeg -y -v error -i final.mp4 -i audio/master.wav -map 0:v -map 1:a -vf scale=1280:720:flags=lanczos -c:v libx264 \
  -preset slow -b:v 650k -maxrate 900k -bufsize 1800k -pix_fmt yuv420p -c:a aac -b:a 128k -af volume=-0.4dB \
  -movflags +faststart final_720p.mp4
(cd film && npx remotion still src/index.ts Thumbnail out/thumbnail.png --gl=angle-egl)
python3 tools/qa_video.py final.mp4 --limit 300 --scenes film/film.json --sheet work/qa --vo narration/vo_full.wav
