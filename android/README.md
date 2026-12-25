# LPU Refill for Android

The Android app uses the same campus map, cooler directory, weather, and walking routes as the website. Android provides the bottom navigation, Back behavior, loading and connection screens, and location permission. The map and public pages run in Android WebView against the same server as the website.

Use the same Student or Caretaker credentials as the website. Sign in and sign out inside the Android app.

- **Guests** can use the 3D map, search and filter the cooler list, and plan a route to the nearest or a selected cooler. The app uses its 2D fallback if the 3D map is unavailable.
- **Students** can sign up, report issues, vote on community reports, confirm cooler locations, submit feedback, and track their own reports from **My Dashboard**.
- **Caretakers** use an assigned ID to sign in and manage inspections and maintenance in **Requests**.

The website handles administrator access.

## Try the local build

Start the Node server from the repository root with `npm start`. With an Android device or emulator connected to Android Debug Bridge, run these commands from the repository root.

```powershell
adb reverse tcp:8000 tcp:8000
adb install -r android/app/build/outputs/apk/debug/LPU-Refill-debug.apk
```

Open **LPU Refill** on the device. Keep the Node server running while testing. The debug app uses the device’s loopback address, which `adb reverse` forwards to the computer. Android asks for location when you choose **Use live GPS**. The cooler list or a mapped landmark is available without GPS.

To review the portrait layout on the computer, open [the companion preview](http://localhost:8000/?app=android#home).

On localhost, choose **Sign In**, then **Caretaker** and expand **Demo caretaker credentials**. Selecting a demo fills in its ID and password.

## Build in Android Studio

Open the `android` folder using JDK 17, Android SDK 35, Build Tools 35.0.0, and Gradle 8.11.1. The app supports Android 8.0 and newer. Android Studio’s debug build generates `app/build/outputs/apk/debug/app-debug.apk`.

For a build intended to connect outside this computer, serve this project’s updated `dist` and APIs on the same HTTPS origin. Pass the origin as `-PrefillUrl=https://your-campus-server.example` to Gradle. For example, use `gradle assembleDebug -PrefillUrl=https://your-campus-server.example` while testing a deployed server. Set up release signing separately for distribution.
