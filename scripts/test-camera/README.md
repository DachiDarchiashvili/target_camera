# Test camera

A pretend camera for checking video, detection and reconnecting without the real one.
It plays a 2560×1440 paper target over RTSP and adds bullet holes when told to.

Needs `python3` with numpy, and `ffmpeg` with the `libopenh264` encoder.

```sh
mkdir -p /tmp/clips
python3 scripts/test-camera/make_clips.py /tmp/clips
python3 scripts/test-camera/server.py /tmp/clips      # port 8599
adb reverse tcp:8599 tcp:8599                         # emulator or USB phone
```

In the app choose **Enter camera details** and type `rtsp://localhost:8599/s` (a phone on the same
Wi-Fi can use the computer's address and skip `adb reverse`). Calibrate as a 50 × 50 cm square with
the corners at (680, 120), (1880, 120), (1880, 1320) and (680, 1320) of the 2560×1440 picture.

- `echo 1 > /tmp/clips/holes` shows one hole; up to 8.
- `echo 1 > /tmp/clips/stall` stops the video; `rm /tmp/clips/stall` brings it back.
- In a debug build, read the result with
  `adb shell content query --uri content://com.dachi.targetcamera.state/state`.

The server listens on every network interface and has no login, so run it only on a network you trust.
