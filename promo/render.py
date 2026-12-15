"""Render promo/intro.html to an MP4, frame by frame, and mux in the music.

Usage:
  python promo/render.py                 # full render -> promo/out/quickfill-intro.mp4
  python promo/render.py --stills 3 12   # save PNG stills at those seconds to promo/out/
"""
import argparse
import subprocess
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
OUT = HERE / "out"
FPS = 30


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--stills", nargs="*", type=float)
    ap.add_argument("--fps", type=int, default=FPS)
    args = ap.parse_args()
    OUT.mkdir(exist_ok=True)

    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1920, "height": 1080}, device_scale_factor=1)
        page.goto((HERE / "intro.html").as_uri())
        page.wait_for_function("document.fonts.ready.then(() => true)")
        page.wait_for_timeout(300)

        if args.stills is not None:
            for t in args.stills:
                page.evaluate(f"render({t})")
                page.screenshot(path=str(OUT / f"still_{t:05.2f}.png"))
            browser.close()
            return

        duration = page.evaluate("DURATION")
        frames = int(duration * args.fps)
        silent = OUT / "video_silent.mp4"
        ff = subprocess.Popen(
            ["ffmpeg", "-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", str(args.fps),
             "-c:v", "png", "-i", "-", "-c:v", "libx264", "-preset", "slow", "-crf", "16",
             "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(silent)],
            stdin=subprocess.PIPE,
        )
        for i in range(frames):
            page.evaluate(f"render({i / args.fps})")
            ff.stdin.write(page.screenshot(type="png"))
            if i % 60 == 0:
                print(f"frame {i}/{frames}", flush=True)
        ff.stdin.close()
        ff.wait()
        browser.close()

    music = OUT / "music.wav"
    final = OUT / "quickfill-intro.mp4"
    if music.exists():
        subprocess.run(
            ["ffmpeg", "-y", "-loglevel", "error", "-i", str(silent), "-i", str(music),
             "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", str(final)],
            check=True,
        )
    else:
        print("No music.wav found; run promo/music.py first. Keeping silent video.", file=sys.stderr)
        silent.replace(final)
    print(f"wrote {final}")


if __name__ == "__main__":
    main()
