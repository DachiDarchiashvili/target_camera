# "Target Camera Test" on a phone over wireless adb

A second copy of the app that installs next to the real one, with its own name, package
(`com.dachi.targetcamera.test`) and data. It is a release build, so it runs without the development
server. It is signed with the debug key: use it only for testing.

The commands below use the addresses of this setup:

| What | Address |
| --- | --- |
| Phone (Samsung Galaxy S24 Ultra, `SM_S928B`), wireless debugging | `10.0.1.110:45443` |
| Computer | `10.0.1.178` |
| Test camera, running on the computer | `rtsp://10.0.1.178:8599/s` |
| Real camera (Tenda) | `10.0.1.121` |

The router can give out new addresses, and the phone's port changes often. If something does not
connect, check them again: `adb mdns services` for the phone, `ip -4 -br addr` for the computer.

## Pair the phone (once)

The phone and the computer must be on the same Wi-Fi network.

1. On the phone, turn on **Developer options** (tap **Build number** seven times), then
   **Wireless debugging**.
2. Tap **Pair device with pairing code** and run `adb pair` with the address and code it shows. The
   pairing port is not the one in the table, and both it and the code are new each time:

   ```sh
   adb pair 10.0.1.110:<pairing port> <code>
   ```

## Connect

The port changes whenever wireless debugging restarts. Use the address on the **Wireless debugging**
screen, or the one `adb mdns services` lists:

```sh
adb mdns services
adb connect 10.0.1.110:45443
adb devices
```

## Build and install

Run from the repository root. `android/` is generated and not in git; create it first with
`npx expo prebuild -p android` if it is missing. Point the build at the SDK and JDK 21:

```sh
export ANDROID_HOME=$HOME/Android/Sdk
export JAVA_HOME=$HOME/.local/jdks/jdk-21.0.13.1+2
export PATH=$PATH:$ANDROID_HOME/platform-tools
```

Give the build its own package and name. Run all of this in one go, so the two files are put back
even when the build fails:

```sh
cp android/app/build.gradle /tmp/build.gradle.bak
cp android/app/src/main/res/values/strings.xml /tmp/strings.xml.bak
sed -i "s/applicationId 'com.dachi.targetcamera'/applicationId 'com.dachi.targetcamera.test'/" android/app/build.gradle
sed -i 's|>Target Camera</string>|>Target Camera Test</string>|' android/app/src/main/res/values/strings.xml
(cd android && ./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a)
cp /tmp/build.gradle.bak android/app/build.gradle
cp /tmp/strings.xml.bak android/app/src/main/res/values/strings.xml
```

Then push it to the phone. `-r` keeps the test app's data when you install a newer build:

```sh
adb -s 10.0.1.110:45443 install -r android/app/build/outputs/apk/release/app-release.apk
```

Remove it with `adb -s 10.0.1.110:45443 uninstall com.dachi.targetcamera.test`.

## Try it without the real camera

Make the clips once, then start the [test camera](../scripts/test-camera/README.md) and leave it
running:

```sh
mkdir -p /tmp/clips
python3 scripts/test-camera/make_clips.py /tmp/clips
python3 scripts/test-camera/server.py /tmp/clips
```

In the app, choose **Enter camera details** and type `rtsp://10.0.1.178:8599/s`. Calibrate as a
50 × 50 cm square, with the handles on the corners of the paper target.

From a second terminal:

```sh
echo 1 > /tmp/clips/holes     # show one hole, up to 8
echo 1 > /tmp/clips/stall     # stop the video
rm /tmp/clips/stall           # bring it back
```

The computer's firewall must allow TCP port 8599.

For the real camera, type `10.0.1.121` instead and log in when the app asks.

Both copies of the app claim the `targetcamera://` link and both offer the Biallistics provider under
their own package, so Biallistics keeps reading the real app.
