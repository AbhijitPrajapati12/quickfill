# Architecture

QuickFill is a [Tauri 2](https://v2.tauri.app) app: a Rust backend that does everything
OS-specific (Windows, and macOS in beta), and a React + TypeScript UI that only edits data and shows it.

```
 ┌──────────────── React UI (src/) ────────────────┐      ┌────────── Rust (src-tauri/src/) ──────────┐
 │  Manager window        Picker window (popup)    │      │  commands/   the only entry points        │
 │  features/manager      features/picker          │ ───▶ │  store       encrypted items + settings   │
 │  features/items        │                        │ invoke│  expander    short codes (keyboard hook)  │
 │  features/settings     api/  typed wrappers     │ ◀─── │  paste       clipboard swap + Ctrl+V      │
 │  features/welcome      │                        │ events│  picker      popup placement              │
 └─────────────────────────────────────────────────┘      │  hotkey, tray, window, setup, state       │
                                                           └───────────────────────────────────────────┘
```

Both windows load the same bundle; `src/main.tsx` picks the UI from the window label
(`main` or `picker`).

## Frontend (`src/`)

| Path | Purpose |
| --- | --- |
| `main.tsx` | Entry point: chooses the manager or the picker UI. |
| `api/` | The only place that talks to Rust: `types.ts` (data shapes), `client.ts` (one function per command), `events.ts` (backend events). |
| `lib/` | Pure helpers with no React: item kinds and search (`items.ts`), formatting, hotkey names, QR decoding, `platform.ts` (macOS detection for labels and the Cmd/Ctrl shortcut key). |
| `components/` | Generic UI pieces reused by several features: `Modal`, `PasswordField`, `BusyButton`, icons. |
| `features/manager/` | `ManagerApp`: loads the data and switches between pages. |
| `features/items/` | The items page: list, rows per kind, search and filters, add dialog, template editor. Hooks: `useItemsEditor` (unsaved edits), `useItemFilter`, `useTotpPreviews`. |
| `features/settings/` | Settings page, shortcut recorder and the macOS permission notice (`AccessibilityNotice`, also shown on the items page). |
| `features/transfer/` | The "⋯" menu in the main header and the export and import dialogs (also used by the welcome screen). |
| `features/welcome/` | First-run screen (import or start fresh). |
| `features/picker/` | The hotkey popup. |
| `styles/` | Plain CSS split by area; `index.css` lists the files in cascade order. |

Rules of thumb:

- A feature folder may import from `api/`, `lib/` and `components/`, and a feature may import another feature only when it embeds it (e.g. the welcome screen embeds the import dialog from `features/transfer/`).
- Components never call `invoke` directly; they go through `api/`.
- Anything that can be a pure function goes in `lib/` so it is easy to test.

## Backend (`src-tauri/src/`)

| File | Purpose |
| --- | --- |
| `main.rs` | Wires plugins, window events and commands together. |
| `setup.rs` | Start-up: loads data, registers the hotkey and short codes, creates windows and the tray. |
| `commands/` | `#[tauri::command]` functions, grouped: `data` (items, 2FA preview), `settings`, `paste` (popup), `transfer` (export/import). |
| `store.rs` | Item and settings model, validation, encrypted persistence. |
| `crypto.rs` | `protect`/`unprotect` for the data file: `crypto/win.rs` (DPAPI) and `crypto/mac.rs` (AES-256-GCM with a key in the Keychain). |
| `transfer.rs` | Passphrase-encrypted export format and the merge/replace rules for import. |
| `totp.rs` | RFC 6238 one-time codes. |
| `expander.rs` | Short codes: typing buffer, code matching and expansion worker. The listener is OS-specific: `expander/win.rs` (low-level keyboard and mouse hooks) and `expander/mac.rs` (Quartz event tap). |
| `paste.rs` | Clipboard swap and paste. Keystrokes and focus are OS-specific: `paste/win.rs` (`SendInput`, `SetForegroundWindow`) and `paste/mac.rs` (`CGEvent` Cmd+V, `NSRunningApplication`, the Accessibility permission check). |
| `accessibility.rs` | The macOS Accessibility permission: is it missing, open its settings page, watch for changes, reopen the app. |
| `picker.rs`, `hotkey.rs` | Popup placement (Win32 monitor APIs on Windows, Tauri's cursor and monitor APIs on macOS) and global shortcut registration. |
| `tray.rs`, `window.rs` | Tray menu; show/hide behavior of the windows. |
| `state.rs` | `AppState` and the `Snapshot` sent to the UI. |

### Data flow

1. The UI calls a command (`api.saveItems(items)`).
2. The command validates (`store::validate`), writes the encrypted file (`store::save`), updates the short-code table (`expander::set_codes`) and returns a fresh `Snapshot`.
3. The UI replaces its state with the snapshot. Settings changed from the tray, and macOS permission changes, reach the UI through the `data:changed` event.

Writes go to a copy of the data first and replace the in-memory state only after the file was saved, so a failed write never leaves memory and disk out of step.

### Storage and encryption

- `data.bin` in the app data folder is encrypted with Windows DPAPI, so it opens only for the same Windows user on the same PC. On macOS it is encrypted with AES-256-GCM (`nonce || ciphertext`), using a random key kept in the user's login Keychain (service `com.quickfill.app`).
- An export is a JSON envelope encrypted with AES-256-GCM using a key derived from the user's passphrase (PBKDF2-HMAC-SHA256, 600,000 iterations). It carries the items only, not the settings.
- Import either merges (same id: the imported item wins; a short code that clashes is dropped from the imported item) or replaces everything.

### Platforms

Windows-only code is behind `#[cfg(windows)]` and macOS code behind `#[cfg(target_os = "macos")]`; the `windows` crate is a Windows-only dependency. Each OS-specific module (`crypto`, `paste`, `expander`) has a `win.rs` and a `mac.rs` with the same functions, and the parent module re-exports the right one, so callers stay the same.

macOS specifics:

- The app runs as a menu-bar app (`ActivationPolicy::Accessory` in `setup.rs`, plus `LSUIElement` in `src-tauri/Info.plist`).
- Cmd+H (or "Hide Others" in another app) hides the whole app, and then no window can be shown until the app is unhidden. `window::unhide_app` does that before the popup or the manager window is shown.
- Sending keystrokes and the short-code event tap need the Accessibility permission. `setup.rs` asks for it on start; without it short codes stay off and the manager shows a notice (`needsAccessibility` in the snapshot). `accessibility::watch` checks every two seconds, starts short codes once it is allowed, and sends `data:changed` so the notice goes away. The running app may not notice the change, so the notice also has a **Reopen QuickFill** button (`accessibility::reopen`). While it is missing, choosing an item in the popup or starting at login opens the manager window so the notice is seen.
- The default hotkey is `Super+Shift+Space` (Cmd+Shift+Space), because Ctrl+Option+Space switches input sources on many Macs.
- Start at login uses `tauri-plugin-autostart`'s Launch Agent, the same plugin that writes the Run key on Windows.
- `src-tauri/tauri.macos.conf.json` overrides the bundle settings (`app` and `dmg` targets, `icon.icns`, ad-hoc signing). The [Release workflow](../.github/workflows/release.yml) builds the unsigned universal `.dmg` for releases; the [macOS build workflow](../.github/workflows/macos.yml) makes a test build on pushes to `macos-support` and on pull requests to `main`.

### Releases

Pushing a `v*.*.*` tag (done by `pnpm release`) starts `.github/workflows/release.yml`:

1. `create-release` checks the tag matches `src-tauri/tauri.conf.json` and creates one **draft** GitHub release.
2. `build` is a matrix (`windows-latest`, and `macos-latest` with `--target universal-apple-darwin`). Each job uploads its files into that draft by release id, so the two jobs never create the release twice. Assets: `QuickFill_<version>_x64-setup.exe` and `QuickFill_<version>_universal.dmg`.
3. `publish` marks the release as published only after both builds succeeded.
