#!/usr/bin/env python3
"""Download public YouTube clips and make low-res frame sheets for inspection.

Requires yt-dlp and ffmpeg. The default output directory is outside the repo.
"""
from __future__ import annotations

import argparse
import json
import subprocess
from pathlib import Path

import yt_dlp


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("urls", nargs="+", help="YouTube URLs or video IDs")
    parser.add_argument("--out", type=Path, default=Path("/tmp/youtube-inspection"))
    parser.add_argument("--every", type=float, default=4.0, help="Seconds between sampled frames")
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)

    download_options = {
        "format": "bv*[ext=mp4][height<=720]+ba[ext=m4a]/b[ext=mp4][height<=720]/b",
        "merge_output_format": "mp4",
        "outtmpl": str(args.out / "%(id)s.%(ext)s"),
        "js_runtimes": {"node": {}},
        "quiet": False,
        "noprogress": False,
    }

    with yt_dlp.YoutubeDL(download_options) as ydl:
        for raw_url in args.urls:
            url = raw_url if raw_url.startswith("http") else f"https://www.youtube.com/watch?v={raw_url}"
            info = ydl.extract_info(url, download=True)
            video_id = info["id"]
            video = args.out / f"{video_id}.mp4"
            frames = args.out / f"{video_id}-frames.jpg"
            subprocess.run(
                [
                    "ffmpeg", "-y", "-loglevel", "error", "-i", str(video),
                    "-vf", f"fps=1/{args.every},scale=240:-1,tile=5x5",
                    "-frames:v", "1", str(frames),
                ],
                check=True,
            )
            print(json.dumps({
                "id": video_id,
                "title": info.get("title"),
                "duration": info.get("duration"),
                "video": str(video),
                "frames": str(frames),
            }))


if __name__ == "__main__":
    main()
