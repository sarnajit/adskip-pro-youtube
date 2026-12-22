# AdSkip Pro for YouTube (Browser Extension + Android App)By Sarnajit Yurembam

A two-platform YouTube ad-skipper suite featuring:
1. **Browser Extension (Manifest V3)** for Chrome, Edge, Brave, and Opera.
2. **Android App (`AdSkip Pro`)** using Android's `AccessibilityService`.

---

## 1. Browser Extension (`browser-extension/`)

### Features
- **Auto-Click Skip Button**: Automatically detects and clicks visible YouTube Skip buttons as soon as they become active.
- **Mute & Fast-Forward Unskippable Ads**: Mutes audio and accelerates playback (4x / 8x / 16x) during unskippable video ads, then restores your original mute state and playback speed once your video resumes.
- **Dismiss Overlay Banners**: Automatically closes in-player overlay banners and promoted dismiss buttons.
- **Live Controls & Stats**: Master On/Off switch, per-feature toggles, speed selector, action badge counter, and estimated time saved.

### How to Install (Chrome / Edge / Brave)
1. Open `chrome://extensions` (or `edge://extensions` / `brave://extensions`).
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select `/home/antigravity/youtube-ad-skipper/browser-extension` (or extract `dist/adskip-pro-extension.zip` and load the folder).

### Running Extension Tests
```bash
cd browser-extension
node --test tests/content.test.js
```

---

## 2. Android App (`android-app/`)

### Features
- **Auto-Click Skip Button**: Monitors the YouTube app (`com.google.android.youtube`, YouTube Music, YouTube Kids) via `AccessibilityService` and taps **Skip** / **Skip Ad** as soon as the countdown finishes.
- **Auto-Mute Unskippable Ads**: Automatically mutes the `STREAM_MUSIC` audio stream when an active ad is detected on screen and unmutes when regular video playback resumes. *(Note: Android `AccessibilityService` cannot alter internal playback speed inside the official YouTube app without root, so unskippable ads are muted rather than fast-forwarded.)*
- **Dismiss Overlay Banners**: Taps close/dismiss buttons on YouTube banner and promoted card overlays.
- **Dashboard & Stats**: Master toggle, individual feature switches, Accessibility permission status card, and skipped/closed/muted counters.

### How to Install & Enable
1. Install the built debug APK from `dist/adskip-pro-android-debug.apk` (or `android-app/app/build/outputs/apk/debug/app-debug.apk`) onto your Android device (`adb install app-debug.apk`).
2. Open **AdSkip Pro** and tap **Enable Accessibility Service**.
3. Turn on **AdSkip Pro YouTube Ad Helper** in Android Accessibility Settings.

### Building & Testing
```bash
cd android-app
gradle testDebugUnitTest assembleDebug
```
