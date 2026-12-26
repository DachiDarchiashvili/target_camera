# "Target Camera Test" on a phone over wireless adb

A second copy of the app that installs next to the real one, with its own name, package
(`com.dachi.targetcamera.test`) and data. It is a release build, so it runs without the development
server. It is signed with the debug key: use it only for testing.

## Pair the phone (once)

The phone and the computer must be on the same Wi-Fi network.

1. On the phone, turn on **Developer options** (tap **Build number** seven times), then
   **Wireless debugging**.
2. Tap **Pair device with pairing code** and run, with the address and code it shows:

   ```sh
   adb pair 192.168.1.20:37123 123456
   ```

## Connect

The port changes whenever wireless debugging restarts. Use the address on the **Wireless debugging**
screen, or the one `adb mdns services` lists:

```sh
adb mdns services
adb connect 192.168.1.20:45443
adb devices
```

## Build and install

Run from the repository root with `ANDROID_HOME` and `JAVA_HOME` (JDK 21) set. `android/` is generated
and not in git; create it first with `npx expo prebuild -p android` if it is missing.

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
adb -s 192.168.1.20:45443 install -r android/app/build/outputs/apk/release/app-release.apk
```

Remove it with `adb -s 192.168.1.20:45443 uninstall com.dachi.targetcamera.test`.

## Try it without the real camera

Start the [test camera](../scripts/test-camera/README.md) on the computer and, in the app, choose
**Enter camera details** and type `rtsp://<the computer's IP address>:8599/s`. `ip -4 -br addr` shows
the address. If a firewall is on, it must allow TCP port 8599.

Both copies of the app claim the `targetcamera://` link and both offer the Biallistics provider under
their own package, so Biallistics keeps reading the real app.
