# Declare the foreground service in the Play Console

Target Camera keeps looking for bullet holes while it is off the screen, so that
Biallistics always reads current data. Android allows that only through a
**foreground service**, and Google Play wants every foreground service type
declared and reviewed for apps that target Android 14 or newer.

**Do this before releasing the first version that contains the service** (the
first one after 1.0.3). Google's page does not say whether closed testing is
held back without it, so do not count on being let through.

## What the app uses

| | |
| --- | --- |
| Service | `expo.modules.cameranative.WatchService` |
| Type | `connectedDevice` |
| Permissions | `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_CONNECTED_DEVICE`, `POST_NOTIFICATIONS`, `WAKE_LOCK` |
| Starts | When the live view opens, with the app on the screen |
| Ends | **Stop** in the notification, or swiping the app away from the recent apps |

They are declared in
[the module's manifest](../../modules/camera-native/android/src/main/AndroidManifest.xml).

## Fill in the declaration

1. In the Play Console open the app, then **Monitor and improve → App content**.
2. Open the **foreground service** declaration. It may appear only after a build
   with the permission has been uploaded.
3. For the **connected device** type, give these answers:

   - **Use case:** "Continuous Data Transfer to an External Device". (If it is
     not offered, enter the use case by hand.)
   - **What the app does with it:**

     > The user connects the app to their own IP camera, which films a paper
     > shooting target. During a shooting session the app receives the camera's
     > video over the local network and marks each new bullet hole. The session
     > goes on while the user looks at another app or turns the screen off. A
     > permanent notification shows the shot count and has a Stop button.

   - **If the system delays its start:**

     > Shots fired before the service starts are not recorded, so the shot count
     > and group size are wrong.

   - **If the system interrupts it:**

     > The connection to the camera is lost. Holes made meanwhile can not be told
     > apart or put in firing order, and a companion app shows outdated results.

   - **Video link:** see below.
4. Save, then send the change for review from **Publishing overview**.

## The demo video

Google asks for a link to a video that shows the steps that start the service.
For this type it must show the user **connecting to the external device inside
the app**, and then using it, not the system settings. An unlisted YouTube video
will do. Record, in one take:

1. Open the app and connect to the camera (search, or **Enter camera details**).
   Do not show a real password.
2. Choose distance and caliber, calibrate, and reach the live view.
3. Allow notifications if asked. Go to the home screen.
4. Pull down the notifications to show "Watching for holes" and its shot count.
5. Make a new hole and show the count going up. The
   [test camera](../../scripts/test-camera/README.md) can do this without live fire.
6. Press **Stop** in the notification and show that it disappears.

## Keep it true

Update the declaration when the service changes its type or purpose. Check too
that the store listing mentions watching in the background, and that the
**Data safety** form still matches: the video stays on the phone and is not
sent anywhere.

Source: [Understanding foreground service requirements](https://support.google.com/googleplay/android-developer/answer/13392821)
(read 2026-12-23).
