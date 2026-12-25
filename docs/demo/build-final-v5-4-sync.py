#!/usr/bin/env python3
"""「뒷면 스티커」 v5.4 시연 영상 최종 합성 — back-label-demo-v5-4-sync.mp4.

- 영상: raw/back-label-demo-v5-3-raw.webm (무자막 VP8 25fps 1280×720) 을 30fps H.264 High 로 변환하며
        captions-v5-4-sync.ass 를 libass 로 번인 (fonts-final/Pretendard-{ExtraBold,Bold}.ttf).
        ※ back-label-demo-v5-3.mp4 · -audio.mp4 · -story.mp4 에는 v5.3 1차 기술 자막(captions-v5-3.ass)이
          이미 구워져 있어 원본(raw webm)에서 다시 뽑는다. back-label-demo-v5-3-final.mp4 와 같은 소스.
- 소리: narration-sync-v5-4/final-audio.wav (실측 전환 시각 재배치 믹스, −15 LUFS) → AAC-LC 48kHz stereo 192k.
- 컨테이너: MP4, H.264 High, yuv420p, 30fps, +faststart.
"""
import json
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "back-label-demo-v5-4-sync.mp4")
VIDEO = os.path.join(HERE, "raw", "back-label-demo-v5-3-raw.webm")
WAV = os.path.join(HERE, "narration-sync-v5-4", "final-audio.wav")
ASS = "captions-v5-4-sync.ass"
FONTS = "fonts-final"
TITLE = "뒷면 스티커 v5.4 시연 영상 — 설명형 내레이션 자막 (정밀 싱크)"


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True, cwd=HERE)
    if r.returncode != 0:
        print(r.stderr[-3000:], file=sys.stderr)
        raise SystemExit("ffmpeg failed rc=%d" % r.returncode)
    return r


def probe(path):
    out = subprocess.check_output(["ffprobe", "-v", "error", "-show_entries",
                                   "format=duration,size,bit_rate:stream=codec_name,profile,width,height,pix_fmt,r_frame_rate,nb_frames,sample_rate,channels,color_space,color_range,bit_rate",
                                   "-of", "json", path])
    return json.loads(out)


def main():
    run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
         "-i", VIDEO, "-i", WAV,
         "-map", "0:v:0", "-map", "1:a:0",
         "-vf", f"fps=30,ass={ASS}:fontsdir={FONTS}",
         "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-profile:v", "high", "-pix_fmt", "yuv420p",
         "-r", "30",
         "-c:a", "aac", "-profile:a", "aac_low", "-b:a", "192k", "-ar", "48000", "-ac", "2",
         "-movflags", "+faststart", "-shortest",
         "-metadata", f"title={TITLE}",
         OUT])
    info = probe(OUT)
    print(json.dumps(info, ensure_ascii=False, indent=1))

    # faststart atom order
    with open(OUT, "rb") as f:
        head = f.read(4096)
    atoms = []
    i = 0
    while i + 8 <= len(head):
        size = int.from_bytes(head[i:i + 4], "big")
        typ = head[i + 4:i + 8].decode("latin1")
        if size < 8:
            break
        atoms.append(typ)
        i += size
        if typ == "mdat":
            break
    print("faststart atoms:", atoms)
    if atoms[:2] != ["ftyp", "moov"]:
        raise SystemExit("moov is not before mdat")

    # loudness of final mp4
    r = subprocess.run(["ffmpeg", "-hide_banner", "-i", OUT, "-vn", "-af", "ebur128=peak=true", "-f", "null", "-"],
                       capture_output=True, text=True)
    I = float(re.findall(r"Integrated loudness:\s*\n\s*I:\s*(-?[\d.]+) LUFS", r.stderr)[-1])
    TP = float(re.findall(r"True peak:\s*\n\s*Peak:\s*(-?[\d.]+) dBFS", r.stderr)[-1])
    print(f"final mp4 loudness: I={I} LUFS, TP={TP} dBFS")


if __name__ == "__main__":
    main()
