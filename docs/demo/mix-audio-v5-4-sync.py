#!/usr/bin/env python3
"""「뒷면 스티커」 v5.4 시연 영상 — 화면 전환 실측 시각 기준 정밀 재싱크 내레이션 + 배경음 덕킹.

- 입력: narration-v5-4-sync.json (실측 전환 시각·배치), narration-story/final/seg_00..06.mp3 (v5.3 그대로),
        narration/bgm.mp3 (재사용), back-label-demo-v5-3.mp4 (무음 원본, 그대로 사용)
- 출력: narration-sync-v5-4/final-audio.wav, narration-sync-v5-4/back-label-demo-v5-4-sync-audio.mp4,
        narration-sync-v5-4/verify.json
- 기존 파일(back-label-demo-v5-3*.mp4, narration-story/*, narration/*)은 건드리지 않는다.
"""
import json
import os
import re
import subprocess
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUTDIR = os.path.join(HERE, "narration-sync-v5-4")
SR = 48000

TARGET_LUFS = -15.0          # 최종 통합 라우드니스 (기준 -16 ~ -14)
TRUE_PEAK_LIMIT_DB = -1.0    # alimiter 한계 (-1 dBFS)
NAR_TARGET_LUFS = -15.0      # 내레이션 스템 기준
MUSIC_REL_DB = -24.0         # 내레이션 대비 배경음 (기준 -24 dB 안팎)
MUSIC_IDLE_REL_DB = -22.0    # 내레이션이 없을 때
MUSIC_SPEECH_REL_DB = -25.5  # 내레이션 구간
FADE_IN_S = 1.0
FADE_OUT_S = 2.0
MIN_GAP = 0.0


def run(cmd, check=True):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if check and r.returncode != 0:
        print(r.stderr[-2000:], file=sys.stderr)
        raise SystemExit(f"command failed: {' '.join(cmd[:6])} ... rc={r.returncode}")
    return r


def probe_dur(path):
    out = subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path]
    )
    return float(out.strip())


def measure_loudness(path, extra_af=None):
    af = "ebur128=peak=true" if not extra_af else extra_af + ",ebur128=peak=true"
    r = subprocess.run(["/usr/bin/env", "ffmpeg", "-hide_banner", "-i", path, "-vn", "-af", af, "-f", "null", "-"],
                       capture_output=True, text=True)
    text = r.stderr
    i_m = re.findall(r"Integrated loudness:\s*\n\s*I:\s*(-?[\d.]+) LUFS", text)
    tp = re.findall(r"True peak:\s*\n\s*Peak:\s*(-?[\d.]+) dBFS", text)
    lra = re.findall(r"Loudness range:\s*\n\s*LRA:\s*([\d.]+) LU", text)
    return {"I": float(i_m[-1]), "TP": float(tp[-1]), "LRA": float(lra[-1])}


def volumedetect(path, extra_af=None):
    af = "volumedetect" if not extra_af else extra_af + ",volumedetect"
    r = subprocess.run(["ffmpeg", "-hide_banner", "-i", path, "-vn", "-af", af, "-f", "null", "-"],
                       capture_output=True, text=True)
    mean = re.search(r"mean_volume:\s*(-?[\d.]+) dB", r.stderr)
    mx = re.search(r"max_volume:\s*(-?[\d.]+) dB", r.stderr)
    hist = re.search(r"histogram_0db:\s*(\d+)", r.stderr)
    return {"mean": float(mean.group(1)), "max": float(mx.group(1)),
            "hist_0db": int(hist.group(1)) if hist else 0}


def load_f32(path):
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-ac", "2", "-ar", str(SR), "-"])
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).astype(np.float32)


def write_wav_f32(path, arr):
    p = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-",
                          "-c:a", "pcm_f32le", path], stdin=subprocess.PIPE)
    p.stdin.write(arr.astype(np.float32).tobytes())
    p.stdin.close()
    if p.wait() != 0:
        raise SystemExit("write wav failed")


def main():
    os.makedirs(OUTDIR, exist_ok=True)
    J = json.load(open(os.path.join(HERE, "narration-v5-4-sync.json"), encoding="utf-8"))
    segs = J["segments"]
    TOT = float(J["duration"])

    # ---------- 1. 배치 검증: 전환보다 앞서지 않음 · 클립 무손상 · 무겹침 ----------
    problems = []
    for s in segs:
        s["file_abs"] = os.path.join(HERE, s["file"])
        s["dur"] = probe_dur(s["file_abs"])
        s["gap_to_end"] = s["end"] - (s["start"] + s["dur"])
        s["lead_vs_transition"] = s["start"] - float(s["transition"])
        if s["lead_vs_transition"] < -1e-6:
            problems.append(f"seg {s['id']} 가 화면 전환({s['transition']})보다 먼저 시작({s['start']})")
        if s["start"] + s["dur"] > s["end"] + 1e-6:
            problems.append(f"seg {s['id']} 가 구간 끝({s['end']})을 넘김: {s['start'] + s['dur']:.3f}")
    for a, b in zip(segs, segs[1:]):
        if a["start"] + a["dur"] > b["start"] - MIN_GAP + 1e-6:
            problems.append(f"seg {a['id']} 끝 {a['start'] + a['dur']:.3f} > seg {b['id']} 시작 {b['start']:.3f}")
    if segs[-1]["start"] + segs[-1]["dur"] > TOT:
        problems.append("마지막 seg 가 영상 길이를 넘김")
    if problems:
        for p in problems:
            print("PROBLEM:", p)
        raise SystemExit(1)

    # ---------- 2. 내레이션 스템 (adelay) ----------
    inputs, parts = [], []
    for i, s in enumerate(segs):
        inputs += ["-i", s["file_abs"]]
        st = int(round(s["start"] * 1000))
        fo = max(0.0, s["dur"] - 0.04)
        parts.append(
            f"[{i}:a]aresample={SR},aformat=sample_fmts=fltp:channel_layouts=stereo,"
            f"afade=t=in:st=0:d=0.012,afade=t=out:st={fo:.3f}:d=0.04,"
            f"adelay={st}|{st}[n{i}]"
        )
    mix = "".join(f"[n{i}]" for i in range(len(segs))) + (
        f"amix=inputs={len(segs)}:normalize=0:dropout_transition=0,"
        f"apad=whole_dur={TOT},atrim=0:{TOT}[out]"
    )
    fg = ";".join(parts) + ";" + mix
    stem_nar = os.path.join(OUTDIR, "stem-narration.wav")
    run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error"] + inputs +
        ["-filter_complex", fg, "-map", "[out]", "-ar", str(SR), "-ac", "2", "-c:a", "pcm_f32le", stem_nar])

    # ---------- 3. 내레이션 라우드니스 정규화 ----------
    m0 = measure_loudness(stem_nar)
    gain = NAR_TARGET_LUFS - m0["I"]
    lim = 10 ** (TRUE_PEAK_LIMIT_DB / 20.0)
    stem_nar_norm = os.path.join(OUTDIR, "stem-narration-norm.wav")
    run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", stem_nar,
         "-af", f"volume={gain:.3f}dB,alimiter=limit={lim:.4f}:attack=5:release=80:level=disabled",
         "-ar", str(SR), "-ac", "2", "-c:a", "pcm_f32le", stem_nar_norm])
    m_nar = measure_loudness(stem_nar_norm)
    d2 = NAR_TARGET_LUFS - m_nar["I"]
    if abs(d2) > 0.05:
        tmp = stem_nar_norm + ".tmp.wav"
        run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", stem_nar_norm,
             "-af", f"volume={d2:.3f}dB,alimiter=limit={lim:.4f}:attack=5:release=80:level=disabled",
             "-ar", str(SR), "-ac", "2", "-c:a", "pcm_f32le", tmp])
        os.replace(tmp, stem_nar_norm)
        m_nar = measure_loudness(stem_nar_norm)
    nar = load_f32(stem_nar_norm)

    # ---------- 4. 배경음: 1초 페이드인 · 2초 페이드아웃 + 내레이션 덕킹 ----------
    bgm_src = os.path.join(HERE, "narration", "bgm.mp3")
    bgm_trim = os.path.join(OUTDIR, "stem-bgm-trim.wav")
    run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", bgm_src,
         "-af", (f"atrim=0:{TOT},asetpts=PTS-STARTPTS,aresample={SR},"
                 f"aformat=sample_fmts=fltp:channel_layouts=stereo,"
                 f"afade=t=in:st=0:d={FADE_IN_S},afade=t=out:st={TOT - FADE_OUT_S:.4f}:d={FADE_OUT_S}"),
         "-ar", str(SR), "-ac", "2", "-c:a", "pcm_f32le", bgm_trim])
    bgm = load_f32(bgm_trim)
    if len(bgm) < len(nar):
        bgm = np.pad(bgm, ((0, len(nar) - len(bgm)), (0, 0)))
    bgm = bgm[: len(nar)]
    m_bgm_trim = measure_loudness(bgm_trim)

    hop = int(SR * 0.010)
    nfr = int(np.ceil(len(nar) / hop))
    mono = nar.mean(axis=1)
    sq = np.zeros(nfr * hop, dtype=np.float64)
    sq[: len(mono)] = mono.astype(np.float64) ** 2
    pad = np.zeros(nfr * hop + 2 * hop)
    pad[: len(sq)] = sq
    cs = np.concatenate([[0], np.cumsum(pad)])
    fr_rms = np.sqrt((cs[2 * hop: 2 * hop + nfr * hop: hop] - cs[0: nfr * hop: hop]) / (2 * hop))
    active = fr_rms > 10 ** (-42.0 / 20.0)

    look = 3
    act = active.copy()
    for k in range(1, look + 1):
        act[:-k] |= active[k:]
    hold = 25
    act2 = act.copy()
    for k in range(1, hold + 1):
        act2[k:] |= act[:-k]

    base_gain = MUSIC_REL_DB - (m_nar["I"] - m_bgm_trim["I"])
    speech_db = base_gain + (MUSIC_SPEECH_REL_DB - MUSIC_REL_DB)
    idle_db = base_gain + (MUSIC_IDLE_REL_DB - MUSIC_REL_DB)
    target = np.where(act2, speech_db, idle_db)

    att = 1 - np.exp(-0.010 / 0.030)
    rel = 1 - np.exp(-0.010 / 0.350)
    g_s = np.empty(nfr)
    cur = idle_db
    for i in range(nfr):
        a = att if target[i] < cur else rel
        cur += a * (target[i] - cur)
        g_s[i] = cur
    g_sample_db = np.interp(np.arange(len(nar)), np.arange(nfr) * hop + hop / 2, g_s)
    g_lin = (10 ** (g_sample_db / 20.0)).astype(np.float32)[:, None]
    music = bgm * g_lin
    stem_music = os.path.join(OUTDIR, "stem-music-ducked.wav")
    write_wav_f32(stem_music, music)
    m_mus = measure_loudness(stem_music)

    rel_db = m_nar["I"] - m_mus["I"]
    adj = rel_db + MUSIC_REL_DB
    if abs(adj) > 0.05:
        run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", stem_music,
             "-af", f"volume={adj:.3f}dB", "-ar", str(SR), "-ac", "2", "-c:a", "pcm_f32le", stem_music + ".tmp.wav"])
        os.replace(stem_music + ".tmp.wav", stem_music)
        m_mus = measure_loudness(stem_music)
        rel_db = m_nar["I"] - m_mus["I"]

    nar_mono = nar.mean(axis=1).astype(np.float64)
    mus_mono = load_f32(stem_music).mean(axis=1).astype(np.float64)
    n = min(len(nar_mono), len(mus_mono))
    fr_mask = np.repeat(active, hop)[:n]
    rms_nar = np.sqrt(np.mean(nar_mono[:n][fr_mask] ** 2))
    rms_mus = np.sqrt(np.mean(mus_mono[:n][fr_mask] ** 2))
    rms_rel = 20 * np.log10(rms_nar / rms_mus)

    # ---------- 5. 최종 믹스 ----------
    mix_raw = os.path.join(OUTDIR, "final-mix-raw.wav")
    run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", stem_nar_norm, "-i", stem_music,
         "-filter_complex", f"[0:a][1:a]amix=inputs=2:normalize=0:duration=longest,atrim=0:{TOT}[out]",
         "-map", "[out]", "-ar", str(SR), "-ac", "2", "-c:a", "pcm_f32le", mix_raw])
    m_raw = measure_loudness(mix_raw)
    gain = TARGET_LUFS - m_raw["I"]
    final_wav = os.path.join(OUTDIR, "final-audio.wav")
    run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", mix_raw,
         "-af", f"volume={gain:.3f}dB,alimiter=limit={lim:.4f}:attack=5:release=80:level=disabled",
         "-ar", str(SR), "-ac", "2", "-c:a", "pcm_f32le", final_wav])
    m_fin = measure_loudness(final_wav)
    if abs(TARGET_LUFS - m_fin["I"]) > 0.1:
        d3 = TARGET_LUFS - m_fin["I"]
        run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", final_wav,
             "-af", f"volume={d3:.3f}dB,alimiter=limit={lim:.4f}:attack=5:release=80:level=disabled",
             "-ar", str(SR), "-ac", "2", "-c:a", "pcm_f32le", final_wav + ".tmp.wav"])
        os.replace(final_wav + ".tmp.wav", final_wav)
        m_fin = measure_loudness(final_wav)
    vd_fin = volumedetect(final_wav)

    # ---------- 6. 중간 MP4 (영상 copy + 새 오디오 AAC) ----------
    src_video = os.path.join(HERE, J["video"])
    tmp_mp4 = os.path.join(OUTDIR, "back-label-demo-v5-4-sync-audio.mp4")
    run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", src_video, "-i", final_wav,
         "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-c:a", "aac", "-profile:a", "aac_low",
         "-b:a", "192k", "-ar", str(SR), "-ac", "2", "-movflags", "+faststart", "-shortest", tmp_mp4])

    # ---------- 7. 결과 기록 ----------
    m_mp4 = measure_loudness(tmp_mp4)
    vd_mp4 = volumedetect(tmp_mp4)
    dec = load_f32(tmp_mp4)
    clip_ge_1 = int(np.sum(np.abs(dec) >= 1.0))
    peak_lin = float(np.max(np.abs(dec)))
    peak_db = 20 * np.log10(peak_lin) if peak_lin > 0 else -999.0
    r_sil = subprocess.run(["ffmpeg", "-hide_banner", "-i", tmp_mp4, "-vn",
                            "-af", "silencedetect=noise=-50dB:d=0.4", "-f", "null", "-"],
                           capture_output=True, text=True)
    sil_count = len(re.findall(r"silence_start", r_sil.stderr))
    res = {
        "output": J["output"],
        "duration": probe_dur(tmp_mp4),
        "narration": {
            "voice": J["voice"],
            "stem_lufs": m_nar["I"], "stem_true_peak": m_nar["TP"],
            "stem_max_volume": volumedetect(stem_nar_norm)["max"],
            "raw_stem_lufs": m0["I"],
        },
        "music": {
            "source": "narration/bgm.mp3",
            "trimmed_lufs": m_bgm_trim["I"],
            "ducked_lufs": m_mus["I"],
            "relative_db": round(rel_db, 2),
            "speech_avg_rms_rel_db": round(rms_rel, 2),
            "fade_in_s": FADE_IN_S, "fade_out_s": FADE_OUT_S,
        },
        "final_wav": {"lufs": m_fin["I"], "true_peak": m_fin["TP"], "max_volume": vd_fin["max"],
                      "mean_volume": vd_fin["mean"], "lra": m_fin["LRA"], "hist_0db": vd_fin["hist_0db"]},
        "mp4": {"lufs": m_mp4["I"], "true_peak": m_mp4["TP"], "max_volume": vd_mp4["max"],
                "mean_volume": vd_mp4["mean"], "lra": m_mp4["LRA"], "hist_0db": vd_mp4["hist_0db"],
                "decoded_peak_dbfs": round(peak_db, 3), "samples_ge_0dbfs": clip_ge_1,
                "silence_events_ge_0.4s": sil_count},
        "segments": [
            {"id": s["id"], "breath": s["breath"], "transition": s["transition"], "start": s["start"],
             "end": s["end"], "dur": round(s["dur"], 3), "end_speech": round(s["start"] + s["dur"], 3),
             "gap_after": round(segs[i + 1]["start"] - (s["start"] + s["dur"]), 3) if i + 1 < len(segs) else round(TOT - (s["start"] + s["dur"]), 3),
             "lead_vs_transition": round(s["lead_vs_transition"], 3),
             "scene": s["scene"], "text": s["text"]}
            for i, s in enumerate(segs)
        ],
    }
    with open(os.path.join(OUTDIR, "verify.json"), "w", encoding="utf-8") as f:
        json.dump(res, f, ensure_ascii=False, indent=2)
    print(json.dumps({k: v for k, v in res.items() if k != "segments"}, ensure_ascii=False, indent=2))
    for s in res["segments"]:
        print(f"{s['id']} transition {s['transition']:6.2f} start {s['start']:6.2f} dur {s['dur']:6.2f} "
              f"end_speech {s['end_speech']:6.2f} gap_after {s['gap_after']:5.2f} lead {s['lead_vs_transition']:+.2f}")
    print("segments:", len(segs), "min gap", round(min(s["gap_after"] for s in res["segments"]), 3))


if __name__ == "__main__":
    main()
