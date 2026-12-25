# QuickFill for Android

Your saved links, templates and 2FA codes, one tap away in any text field on Android.

Android doesn't let apps add buttons to Gboard, Samsung Keyboard or other keyboards, so QuickFill comes with its **own small keyboard**. Switch to it when you need a saved item, tap the item, and switch back to your usual keyboard with the ⌨ key.

## Install

No Play Store build yet. Get the debug APK from GitHub Actions:

1. Open the [Android workflow](https://github.com/AbhijitPrajapati12/quickfill/actions/workflows/android.yml) runs and pick the latest green run.
2. Download the `quickfill-android-debug-apk` artifact (a zip) and unzip it.
3. Copy `app-debug.apk` to your phone and open it. Allow "Install unknown apps" for your file manager or browser when Android asks.

To update, install a newer APK over the old one: your items stay. Builds made before the shared test key (`app/debug.keystore`) was added have to be uninstalled first, which deletes the items in them. That key is public and only for test builds, so install APKs only from this repository.

## Set up the keyboard

The app walks you through this on its home screen:

1. **Turn it on.** Tap **Open Settings** and switch on **QuickFill keyboard** (Android warns that a keyboard can read what you type: QuickFill has no internet permission and only inserts your saved items).
2. **Select it.** Tap **Choose keyboard** and pick QuickFill.
3. **Use it.** In any app, tap the keyboard icon in the navigation bar (or long-press the space bar / globe key on Gboard) to switch to QuickFill.

## Add items

Tap **+ Add item** and choose a kind:

- **Text or link**: your GitHub, LinkedIn or portfolio URL, an email address, an id.
- **Template**: multi-line text such as an email reply.
- **2FA code**: paste the site's secret key (the "can't scan it?" text), or tap **Import QR image** and pick a screenshot of the QR code. Check that the code shown matches what the site expects.
- **Password + 2FA**: for logins (such as VPNs) that want the password and code in one field. Inserts the password followed by the current code.

Tap a row to edit or delete it; use the arrows to reorder.

### Move items from Windows

On the PC, use **⋯ → Export to file…** in QuickFill and copy the `.quickfill` file to the phone. On the phone, tap **Import from PC**, pick the file and enter the passphrase. Merge keeps the items already on the phone (same item: the imported one wins); Replace deletes them first. Desktop short codes are kept in the data but aren't used on Android.

## The keyboard

- Tap a chip to insert it. 2FA chips show the live code and seconds left and insert the current code.
- ⌨ switches back to your previous keyboard (long-press for the system keyboard picker).
- **QuickFill** opens the app, plus space, ⌫ (hold to repeat) and ⏎ (or the field's action, such as Search or Next).

## Privacy

- Items are stored in the app's private storage as JSON encrypted with AES-256-GCM. The key is created in the Android Keystore and never leaves the device, so the data can't be read elsewhere, and backups are turned off (they couldn't be decrypted anyway).
- The app has no internet permission. Values and secrets are never logged.
- The keyboard hides your items while the phone is locked.
- As on desktop, keeping a 2FA secret on the same phone as your passwords makes it less of a second factor.

## Build from source

Needs JDK 17 and the Android SDK (platform 35). From this folder:

```bash
./gradlew testDebugUnitTest   # TOTP and import tests
./gradlew assembleDebug       # app/build/outputs/apk/debug/app-debug.apk
```

Or open `android/` in Android Studio. Code layout:

| Path | Purpose |
| --- | --- |
| `app/src/main/java/com/quickfill/app/core/` | Pure Kotlin, unit-tested: `Totp` (port of `src-tauri/src/totp.rs`), `Item` (same JSON shape as the desktop store), `ExportFile` (desktop export format). |
| `.../data/ItemStore.kt` | Keystore-encrypted storage shared by the app and the keyboard. |
| `.../ime/QuickFillKeyboardService.kt` | The keyboard (`InputMethodService`). |
| `.../ui/` | `MainActivity` (setup steps, list, import), `EditItemActivity`, `QrImage` (ZXing), view helpers. |
| `app/src/main/res/xml/method.xml` | Input method declaration. |
