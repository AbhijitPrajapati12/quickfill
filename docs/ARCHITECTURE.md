# Architecture

QuickFill is a [Tauri 2](https://v2.tauri.app) app: a Rust backend that does everything
Windows-specific, and a React + TypeScript UI that only edits data and shows it.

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
| `lib/` | Pure helpers with no React: item kinds and search (`items.ts`), formatting, hotkey names, QR decoding. |
| `components/` | Generic UI pieces reused by several features: `Modal`, `PasswordField`, `BusyButton`, icons. |
| `features/manager/` | `ManagerApp`: loads the data and switches between pages. |
| `features/items/` | The items page: list, rows per kind, search and filters, add dialog, template editor. Hooks: `useItemsEditor` (unsaved edits), `useItemFilter`, `useTotpPreviews`. |
| `features/settings/` | Settings page and shortcut recorder. |
| `features/transfer/` | The "⋯" menu in the main header and the export and import dialogs (also used by the welcome screen). |
| `features/welcome/` | First-run screen (import or start fresh). |
| `features/picker/` | The hotkey popup. |
| `styles/` | Plain CSS split by area; `index.css` lists the files in cascade order. |

Rules of thumb:

- A feature folder may import from `api/`, `lib/` and `components/`, and a feature may import another feature only when it embeds it (the welcome screen embeds the import dialog from `features/transfer/`).
- Components never call `invoke` directly; they go through `api/`.
- Anything that can be a pure function goes in `lib/` so it is easy to test.

## Backend (`src-tauri/src/`)

| File | Purpose |
| --- | --- |
| `main.rs` | Wires plugins, window events and commands together. |
| `setup.rs` | Start-up: loads data, registers the hotkey and short codes, creates windows and the tray. |
| `commands/` | `#[tauri::command]` functions, grouped: `data` (items, 2FA preview), `settings`, `paste` (popup), `transfer` (export/import). |
| `store.rs` | Item and settings model, validation, DPAPI-encrypted persistence. |
| `crypto.rs` | Windows DPAPI wrapper. |
| `transfer.rs` | Passphrase-encrypted export format and the merge/replace rules for import. |
| `totp.rs` | RFC 6238 one-time codes. |
| `expander.rs` | Short codes: low-level keyboard hook and expansion worker. |
| `paste.rs` | Clipboard swap, focus restore and `SendInput`. |
| `picker.rs`, `hotkey.rs` | Popup placement and global shortcut registration. |
| `tray.rs`, `window.rs` | Tray menu; show/hide behavior of the windows. |
| `state.rs` | `AppState` and the `Snapshot` sent to the UI. |

### Data flow

1. The UI calls a command (`api.saveItems(items)`).
2. The command validates (`store::validate`), writes the encrypted file (`store::save`), updates the short-code table (`expander::set_codes`) and returns a fresh `Snapshot`.
3. The UI replaces its state with the snapshot. Settings changed from the tray reach the UI through the `data:changed` event.

Writes go to a copy of the data first and replace the in-memory state only after the file was saved, so a failed write never leaves memory and disk out of step.

### Storage and encryption

- `data.bin` in the app data folder is encrypted with Windows DPAPI, so it opens only for the same Windows user on the same PC.
- An export is a JSON envelope encrypted with AES-256-GCM using a key derived from the user's passphrase (PBKDF2-HMAC-SHA256, 600,000 iterations). It carries the items only, not the settings.
- Import either merges (same id: the imported item wins; a short code that clashes is dropped from the imported item) or replaces everything.

## Android app (`android/`)

A separate native Kotlin app (Gradle, no shared code with the Tauri build). Android doesn't let apps add
buttons to other keyboards, so it ships its own input method. See [android/README.md](../android/README.md).

| Path (under `android/app/src/main/java/com/quickfill/app/`) | Purpose |
| --- | --- |
| `core/Totp.kt` | Port of `totp.rs`; the unit tests use the same vectors. Keep the two in step. |
| `core/Item.kt` | Item model with the same JSON shape as `store::Item`, plus `output()` (what gets inserted). |
| `core/ExportFile.kt` | Reads (and writes) the desktop export format from `transfer.rs`; merge follows `transfer::combine` (same id: imported wins). |
| `data/ItemStore.kt` | Items as JSON encrypted with an AES-256-GCM key in the Android Keystore; shared by the app and the keyboard. |
| `ime/QuickFillKeyboardService.kt` | The `InputMethodService`: item chips inserted with `commitText`, live 2FA codes, switch-back, space, delete and enter keys. |
| `ui/` | `MainActivity` (keyboard setup steps, item list, import), `EditItemActivity`, `QrImage` (ZXing QR decode from an image). |

CI: `.github/workflows/android.yml` runs the unit tests and uploads a debug APK.
