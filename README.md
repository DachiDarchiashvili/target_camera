# Target Camera

Target Camera is an Android-only app built with TypeScript,
[Expo SDK 58](https://docs.expo.dev/versions/v58.0.0/), React Native 0.88,
and React 19. It uses Expo Router for file-based navigation.

See [the requirements](docs/requirements.md) for what the app is meant to do.

## What works today

Camera discovery, login, video, calibration, hit detection, groups, sight
correction, saved sessions with image sharing and the Biallistics hand-off are real in the development build.
The first-version features are all built. Most are untested on a real phone and with live shooting.

- **Development build (real camera):** discovery and video need native code,
  which Expo Go does not have. Build once with
  `npx eas-cli build --profile development --platform android`, install the APK,
  then run `npm start` and open the app from it. The build allows plain `http`,
  because ONVIF cameras do not offer `https`.
- **Expo Go:** the whole connection is simulated, so the screens can be tried
  without a camera. Press **Test shot** on the live view to add a simulated hit.
- **Connection:** an ONVIF probe on the Wi-Fi network, a login prompt if the
  camera wants one, then the main stream's address, played over RTSP (TCP).
  A typed IP address (optionally with a port) is looked up through ONVIF; an
  `rtsp://` address is used as it is.
- **Calibration:** position the camera with a live preview, pick a shape
  (square, rectangle, circle, or a person silhouette), drag the handles with a
  magnifier, enter the size in cm, and see the corrected target. The app warns
  when a hole would be under 8 pixels wide.
- **Hit detection:** the live view cuts the target out and straightens it, then
  compares it about ten times a second with a reference picture. It cancels
  small shake and light changes, pauses when something large moves, and numbers
  each new hole. Holes can also be added, moved, deleted, reordered and undone
  by hand.
- **In the background:** once the live view opens, detection goes on while you look
  at another screen or app, or turn the screen off. A notification shows the shot
  count and has a **Stop** button; swiping the app away from the recent apps also
  stops it. Hits are kept either way, and **Resume** on the live view starts again
  with a fresh reference. Some phone makers stop background apps anyway: if that
  happens, set the app's battery use to *Unrestricted* in Android's settings.
- **Groups and sight correction:** groups every N shots with size in mm and MOA;
  an aim point per group, set on **Sight adjustment**; clicks up, down, left or
  right for the scope's click value (mrad or MOA presets).
- **Saved between runs:** the camera (its ONVIF identity, address and login, in
  encrypted storage), the last distance and caliber, the calibration, the group
  size, the scope click value, **Last group only**, **Stream audio** and **Hit
  effects**. On start the app tries
  the saved camera first. If it moved to a new IP it is found again by its
  identity, but the saved login is not sent there: you log in again to confirm
  the new address. The setup popup offers **Use saved calibration** when the camera and
  target have not moved. The shots, aim points and notes of the running session
  are kept too, so a restart or crash loses nothing. Needs a new development
  build, because storage is native code. A saved calibration is offered only for
  the picture size it was made on. If you change the distance or caliber while
  the session has shots, the app asks whether that corrects them or starts a new
  session.
- **Sessions:** the Sessions screen shows the target picture with its numbered
  hits, the groups and the notes. **Share target image** sends it through the
  Android share sheet. **Finish and save session** keeps the picture and the
  shots in a list of saved sessions (each can be shared or deleted) and starts a
  new session with the same setup, calibration and aim. With a real camera the
  picture is the live frame; in Expo Go it is the simulated target.
- **Lost video:** if the stream fails, no picture arrives for 5 seconds, or the
  picture falls more than 5 seconds behind the clock, the
  live view shows "Video lost" and the app starts the same stream again, waiting
  longer after each failure (up to 8 seconds). **Try now** skips the wait. Hits
  are kept, and detection pauses until the picture is steady again, so it does
  not count the gap as a hole. If the camera got a new address while it was
  away, restart the connection from the splash screen.
- **Realignment:** while detection is paused, the app checks whether the picture
  is steady but no longer matches the reference. After 10 seconds of that, the
  live view says the camera or target seems to have moved, and offers
  **Recalibrate** or **Nothing moved, carry on** (learns a new reference and keeps
  the hits). Somebody walking about keeps the picture changing, so it does not
  trigger this. See [the design](docs/superpowers/specs/2026-12-17-realignment-design.md).
- **Live view and menu:** tap the target for **Add hit** and **Undo**; tap a hit
  to move, delete or reorder it. The menu button holds **Clear**, **Sight
  adjustment** and **Options** (group size, last group only, stream audio, hit
  effects, **Language**, **Recalibrate** and **Reset setup**).
- **Zoom:** pinch (1× to 6×), drag or double tap the target on the live view,
  Sight adjustment, Sessions, Position the camera and the size preview. A saved
  session's picture opens full screen. Shared and saved pictures always show the
  whole target.
- **Languages:** English and Georgian, chosen on the first run and changed in
  **Options**. To add another, see [Translating](docs/translating.md).
- **Biallistics:** the app publishes the shooting state through a read-only
  content provider; see [the interface](docs/biallistics-interface.md).

## Run on Android

Install Node.js and npm, then start an Android emulator or connect an Android
device with USB debugging enabled. From the repository root, run

```sh
npm ci
npm run android
```

To start the development server without opening a device, run `npm start`.

To put a second copy, **Target Camera Test**, on a phone over Wi-Fi, see [the test build](docs/test-build.md).

## Run with Expo (quick testing)

1. Install dependencies: `npm install` (or `npm ci` for the exact locked versions).
2. Start the dev server: `npm start` (same as `npx expo start`).
3. Open the app from the terminal output:
   - Press `a` to open it on a connected Android device or running emulator.
   - Or scan the QR code with the [Expo Go](https://expo.dev/go) app on your phone.
     The phone and the computer must be on the same network. If the connection
     fails, run `npx expo start --tunnel`.
4. Edit files under `src/`. The app reloads on save. Press `r` in the terminal to
   reload by hand, or `shift+m` for more tools.

Expo Go only includes the native modules of the Expo SDK version it supports. If
the app fails to start there, or a native feature is missing, build a development
build instead: `npx expo run:android` (needs Android Studio and the Android SDK),
then run `npm start` and open that build.

Useful checks: `npm test` (unit tests), `npm run typecheck`, `npm run lint`,
and `npx expo-doctor` (project health).

## Find your way around

- [Routes and screens](src/app/) — Start with [the root layout](src/app/_layout.tsx) for navigation and [the home screen](src/app/index.tsx) for the main UI.
- [Components](src/components/) — Shared controls and views.
- [Constants](src/constants/) — Theme colors, typography, and other shared values.
- [Store](src/store/) — App state, and [the provider](src/store/WatchProvider.tsx) that keeps detection going on every screen and in the background.
- [Camera](src/camera/) — Finding, playing and reconnecting the camera, and the detection loop.
- [Domain](src/domain/) — Calibration, detection, groups and sight maths, without React.
- [Languages](src/i18n/) — The text of every screen, one file per language. [How to translate](docs/translating.md).
- [Native module](modules/camera-native/) — Video, pictures, the background service and the Biallistics provider.
- [Test camera](scripts/test-camera/) — A pretend camera for trying all of this without the real one.

## Check changes

Run `npx tsc --noEmit` to check TypeScript, then verify affected screens on
an Android device or emulator.

## Release to Google Play

Releases are automated by [the release workflow](.github/workflows/release.yml).
Pushing a version tag builds an Android App Bundle on EAS and submits it to the
Play Store **closed testing (alpha)** track (change `track` in [eas.json](eas.json) to
promote it).

### Make a release

```sh
npm run release -- patch --push     # 1.0.0 -> 1.0.1, commit, tag and push
```

The release script ([scripts/release.js](scripts/release.js)) bumps the version
in `app.json` and `package.json`, commits it as `Release vX.Y.Z` and creates the
matching tag.

| Command | Result |
| --- | --- |
| `npm run release -- patch` | Next patch version (`1.0.0` → `1.0.1`) |
| `npm run release -- minor` | Next minor version (`1.0.0` → `1.1.0`) |
| `npm run release -- major` | Next major version (`1.0.0` → `2.0.0`) |
| `npm run release -- 1.4.0` | An explicit version |
| add `--push` | Also push the commit and tag, which starts the release |
| add `--dry-run` | Print the plan without changing anything |

Without `--push` the script only commits and tags locally and prints the push
command. It refuses to run if the tag already exists, if tracked files have
uncommitted changes, or if you are not on `main`.

The workflow builds the version in `app.json`, which the release script sets to
match the tag. The Android `versionCode` is incremented automatically by EAS.

### One-time setup

Before the first release that watches in the background, declare its foreground
service in the Play Console: [what to enter](docs/release/foreground-service.md).

1. Run the first build from your machine, so EAS can create the Android
   signing key (CI cannot): `npx eas-cli build -p android --profile production`.
   Then upload that bundle to the Play Console by hand. The API only accepts
   later releases for an app that already has one.
2. Create a Google Cloud service account, download its JSON key and invite it in
   the Play Console (Users & permissions) with release permissions for the app.
   Also enable the **Google Play Android Developer API** in that Google Cloud
   project, or submission fails with HTTP 403
   ([details](docs/release/google-play-api.md)).
3. Add these GitHub Actions secrets (Settings → Secrets and variables → Actions):

| Secret | Value |
| --- | --- |
| `EXPO_PAT` | Expo access token (expo.dev → account settings → access tokens) |
| `GCP_SA_KEY` | Full contents of the service account JSON key |

The workflow writes `GCP_SA_KEY` to `google-service-account.json` only for the
duration of the job and deletes it afterwards. The file is git-ignored.

You can also start a release without a tag from the Actions tab (Run workflow).
That build uses the version currently in `app.json`.
