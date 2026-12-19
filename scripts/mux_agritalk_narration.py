#!/usr/bin/env python3
"""Mux the generated YarnGPT narration into the AgriTalk motion render."""

from __future__ import annotations

import subprocess
import tempfile
from pathlib import Path

import imageio_ffmpeg


ROOT = Path(__file__).resolve().parents[1]
VIDEO = ROOT / "docs/media/agritalk-demo-motion.mp4"
AUDIO = ROOT / "docs/media/agritalk-motion-narration.mp3"


def main() -> None:
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    with tempfile.NamedTemporaryFile(
        suffix=".mp4", dir=VIDEO.parent, delete=False
    ) as temporary:
        output = Path(temporary.name)

    try:
        subprocess.run(
            [
                ffmpeg,
                "-hide_banner",
                "-loglevel",
                "error",
                "-y",
                "-i",
                str(VIDEO),
                "-i",
                str(AUDIO),
                "-map",
                "0:v:0",
                "-map",
                "1:a:0",
                "-c:v",
                "copy",
                "-c:a",
                "aac",
                "-b:a",
                "128k",
                "-af",
                "apad,atrim=0:62.3,afade=t=out:st=61.3:d=1",
                "-t",
                "62.3",
                "-movflags",
                "+faststart",
                str(output),
            ],
            check=True,
        )
        output.replace(VIDEO)
    finally:
        output.unlink(missing_ok=True)

    print(f"Added narration to {VIDEO.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
