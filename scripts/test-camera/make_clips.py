"""Draws a paper target and encodes one short H.264 clip for each number of bullet holes.

    python3 make_clips.py OUT_DIR

Needs numpy and ffmpeg. The target is 50 x 50 cm: 1200 x 1200 px with its top-left at (680, 120).
"""
import subprocess
import sys

import numpy as np

WIDTH, HEIGHT, FPS, SECONDS = 2560, 1440, 25, 2
HOLE_RADIUS = 8  # 6.7 mm wide at 2.4 px per mm
HOLES = [(1000, 500), (1500, 450), (1100, 1000), (1400, 1100), (1280, 600), (900, 800), (1650, 750), (1300, 1250)]

yy, xx = np.mgrid[0:HEIGHT, 0:WIDTH]


def picture(holes: int) -> np.ndarray:
    a = np.full((HEIGHT, WIDTH), 205, np.uint8)
    a[:, :600] = 110
    a[:, 1960:] = 110
    from_centre = np.hypot(xx - 1280, yy - 720)
    for ring in (250, 380):
        a[(from_centre > ring) & (from_centre < ring + 8)] = 60
    for x, y in HOLES[:holes]:
        a[np.hypot(xx - x, yy - y) <= HOLE_RADIUS] = 25
    return a


def main(out: str) -> None:
    for n in range(len(HOLES) + 1):
        ffmpeg = subprocess.Popen(
            ['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', f'{WIDTH}x{HEIGHT}',
             '-r', str(FPS), '-i', '-', '-vf', 'noise=alls=4:allf=t,format=yuv420p', '-c:v', 'libopenh264',
             '-g', str(FPS), '-b:v', '6M', '-f', 'h264', f'{out}/holes-{n}.h264'],
            stdin=subprocess.PIPE)
        frame = picture(n).tobytes()
        for _ in range(FPS * SECONDS):
            ffmpeg.stdin.write(frame)
        ffmpeg.stdin.close()
        if ffmpeg.wait():
            sys.exit('ffmpeg failed')
        print(f'{n} holes done')


if __name__ == '__main__':
    main(sys.argv[1])
