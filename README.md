<p align="center">
  <img src="app-icon.png" width="96" alt="QuickFill logo" />
</p>

<h1 align="center">QuickFill</h1>

<p align="center">Paste your saved links and snippets into any text field on Windows and macOS (beta): with a hotkey or a short code.</p>

<p align="center">
  <a href="https://github.com/AbhijitPrajapati12/quickfill/releases"><img src="https://img.shields.io/github/downloads/AbhijitPrajapati12/quickfill/total?label=downloads&color=4c1" alt="Downloads" /></a>
  <a href="https://github.com/AbhijitPrajapati12/quickfill/releases/latest"><img src="https://img.shields.io/github/v/release/AbhijitPrajapati12/quickfill?label=release&color=0a7bbb" alt="Latest release" /></a>
  <a href="https://github.com/AbhijitPrajapati12/quickfill/actions/workflows/release.yml"><img src="https://img.shields.io/github/actions/workflow/status/AbhijitPrajapati12/quickfill/release.yml?label=build&logo=github" alt="Release build" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/AbhijitPrajapati12/quickfill?label=license&color=0a7bbb" alt="License: MIT" /></a>
  <a href="https://v2.tauri.app"><img src="https://img.shields.io/badge/Tauri-2-24C8D8?logo=tauri&logoColor=white" alt="Tauri 2" /></a>
  <img src="https://img.shields.io/badge/platform-Windows%2010%20%7C%2011%20%C2%B7%20macOS%20(beta)-0078D6" alt="Windows 10 and 11, macOS (beta)" />
  <a href="https://quickfill-app.vercel.app"><img src="https://img.shields.io/badge/website-quickfill--app.vercel.app-7c3aed" alt="Website" /></a>
</p>

---

## Why

Some text you type again and again: your profile links on job applications, the same email reply, a login that wants a password and a 2FA code. Every time it's the same detour: open another app, find it, copy it, switch back, paste. For a 2FA code you also have to race the 30-second timer.

QuickFill keeps all of it one keystroke away. Press a hotkey or type a short code in any text field, and the right text, template or live code is pasted for you.

## Features

- **Hotkey popup.** Press your shortcut in any app and a small menu opens at the mouse pointer. Pick an item (arrow keys + Enter, type to search, or click) and it's pasted straight into the field you were typing in.
- **Short codes.** Type `:gh`, `:li` or `:x` anywhere and it's replaced with the full value, like a text expander.
- **Templates.** Keep longer text, such as an email or a list of links, and paste it the same way.
- **2FA codes.** Add a site's two-factor secret key (or import its QR code from a screenshot) and QuickFill pastes the current 6-digit code, like an authenticator app.
- **Password + 2FA.** For logins such as VPNs that want your password and code typed together, one shortcut pastes the password followed by the current code (`hunter2` + `481717` → `hunter2481717`).
- **Move to another PC.** Export everything to a passphrase-protected file and import it on the new computer.
- **Clipboard-safe.** Whatever you had copied is restored after each paste.
- **Lives in the tray.** It can start with Windows, and short codes can be paused from the tray menu.
- **Private.** Data stays on your PC, encrypted with Windows DPAPI (tied to your Windows account).
- **Tiny.** About a 2 MB installer, built with Tauri.

## Install

Download `QuickFill_x.y.z_x64-setup.exe` from [Releases](../../releases) and run it.
The installer isn't code-signed yet, so Windows SmartScreen may warn you: click **More info → Run anyway**.

### macOS (beta)

The macOS version is a beta and hasn't been tested much on real Macs yet.

1. Download `QuickFill_x.y.z_universal.dmg` from [Releases](../../releases) (works on Apple Silicon and Intel) and open it.
2. Drag **QuickFill** into Applications.
3. The app isn't signed or notarized, so the first time, right-click it and choose **Open**, then **Open** again. On macOS 15 or later, if there's no Open button, go to **System Settings → Privacy & Security** and click **Open Anyway**. If macOS says the app "is damaged", run `xattr -cr /Applications/QuickFill.app` in Terminal and try again.
4. When asked, allow QuickFill in **System Settings → Privacy & Security → Accessibility**. Pasting and short codes need this permission. After you allow it, turn **Short codes** off and on again in Settings, or quit and reopen QuickFill.

On a Mac, QuickFill lives in the menu bar (no Dock icon), the default popup shortcut is `Cmd+Shift+Space`, and your data is encrypted with a key stored in your login Keychain. macOS may ask once for permission to use that Keychain key; choose **Always Allow**. Each new unsigned build counts as a new app, so you may need to allow Accessibility again after updating.

## Usage

1. Open QuickFill from the tray and click **+ Add**. Choose what to add:
   - **Text or link**: a label (`GitHub`), a value (your URL) and an optional short code (`:gh`).
   - **Template**: multi-line text such as an email, written on its own page.
   - **2FA code**: when a site shows its two-factor QR code, either paste the secret key (the "can't scan it?" text), or snip the QR with `Win+Shift+S` and press `Ctrl+V` in the row (or click **Import QR image** to pick a file). Check that the code shown matches what the site expects.
   - **Password + 2FA**: for a password plus a 2FA code in one field. Fill in the password and the 2FA secret the same way; both are required.
2. Use the search box and the filter chips to find items, and the arrows to reorder them. Click **Save**.
3. In any text field, press the popup shortcut (default `Ctrl+Alt+Space`; change it in Settings), or type a short code.

### Moving to another PC

On the old PC, click the **⋯** button next to the settings icon and choose **Export to file…**: pick a file location and a passphrase. On the new PC, choose **Import from file…** from the same menu (or use the welcome screen shown on first run), pick the file and enter the passphrase. Import can merge with your current items or replace them. The file holds your passwords and 2FA secrets, so keep it and its passphrase private.

Short-code rules: every code starts with `:` (the field adds it for you, so you type just `gh`). After the `:` come 1–15 characters with no spaces. Codes must be unique, and no code may be the start of another (e.g. `:g` and `:gh` can't both exist). The `:` keeps codes from firing inside ordinary words, so `:gh` never expands while you type "high" or "though". Codes saved without a `:` in older versions get one added automatically.

## Android

An Android version lives in [`android/`](android/README.md): its own small keyboard that shows your saved items as tap-to-insert chips (links, templates, live 2FA codes and password + 2FA), and imports the Windows export file. See [android/README.md](android/README.md) to install the APK and set up the keyboard.

## Known limitations

- Pasting and short codes don't work inside apps running as Administrator (Windows blocks simulated input there).
- Only text clipboard contents are restored; an image on the clipboard is lost after a paste.
- Keeping a 2FA secret on the same PC as your passwords makes it less of a *second* factor: anyone who can use your Windows account can get both. Use it for convenience on accounts where that trade-off is acceptable.
- Only time-based (TOTP) codes are supported. Google Authenticator's bulk-export QR codes can't be imported.
- Short codes use a keyboard hook, which some antivirus tools may flag in unsigned apps. Typed characters are kept in memory only (the last 32) and are never logged or saved.

## Build from source

### Prerequisites

Install these first (the versions are what CI and the maintainer use):

| Tool | Version | Get it |
| --- | --- | --- |
| Windows | 10 or 11 (x64) | |
| [Node.js](https://nodejs.org) | 22 or newer | `node -v` to check |
| [pnpm](https://pnpm.io/installation) | 12 or newer | `pnpm -v` to check |
| [Rust](https://rustup.rs) | stable, **MSVC** toolchain | `rustc -V` to check |
| Visual Studio Build Tools | with **Desktop development with C++** | [download](https://visualstudio.microsoft.com/visual-cpp-build-tools/) |
| WebView2 runtime | already included in Windows 10/11 | |

### Run it

```bash
pnpm install
pnpm app:dev       # run in development (same as: pnpm tauri dev)
pnpm app:build     # installer in src-tauri/target/release/bundle/nsis/ (same as: pnpm tauri build)
```

Run these from PowerShell or a Developer prompt, so the MSVC linker can be found.

### Build from source on macOS

Install these first:

| Tool | Version | Get it |
| --- | --- | --- |
| macOS | 10.15 or newer | |
| Xcode Command Line Tools | any recent version | `xcode-select --install` |
| [Node.js](https://nodejs.org) | 22 or newer | `node -v` to check |
| [pnpm](https://pnpm.io/installation) | 12 or newer | `brew install pnpm`, then `pnpm -v` to check |
| [Rust](https://rustup.rs) | stable | `rustc -V` to check; open a new terminal after installing |

Then, from a regular terminal:

```bash
pnpm install
pnpm app:dev       # run in development (same as: pnpm tauri dev)
pnpm app:build     # .app and .dmg in src-tauri/target/release/bundle/ (same as: pnpm tauri build)
```

Notes:

- **Accessibility permission in dev mode.** macOS applies the permission to the program that launched the app. When you run `pnpm app:dev`, allow the app you ran it from (Terminal, iTerm, VS Code, …) in **System Settings → Privacy & Security → Accessibility**, then restart the dev run. If you see "short codes need the Accessibility permission" in the terminal, this is why.
- **Menu-bar app.** QuickFill has no Dock icon on macOS; look for it in the menu bar. The default popup shortcut is `Cmd+Shift+Space`.
- **`.dmg` fails to build.** The DMG tool lays out its window with a Finder script, which needs permission to control Finder. In a non-interactive shell, skip that step with `CI=true pnpm app:build`. The installer then looks plainer, nothing else changes.
- **Architecture.** `pnpm app:build` builds for your own Mac (Apple Silicon or Intel). The universal `.dmg` is built by the [Release workflow](.github/workflows/release.yml); the [macOS build workflow](.github/workflows/macos.yml) makes a test build on pull requests.

## Releasing

```bash
pnpm release 0.2.0            # or: patch | minor | major
```

This bumps the version in `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` and `Cargo.lock`, commits `Release v0.2.0`, tags `v0.2.0` and pushes. The tag starts the [Release workflow](.github/workflows/release.yml), which builds the Windows installer (`_x64-setup.exe`) and the universal macOS `.dmg` on GitHub and publishes both in one release (about 15 minutes). The website's Download button picks up the new version within an hour.

Add `--dry-run` to preview without changing anything, or `--no-push` to commit and tag locally only. The script refuses to run with uncommitted changes or a version that isn't newer than the current one.

## Tech

Tauri v2 (Rust) + React + TypeScript. The Win32 APIs (via the `windows` crate) handle the popup placement, focus restore, `SendInput` paste, the low-level keyboard hook and DPAPI encryption. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the full picture.

## Contributing

Contributions are welcome: see [CONTRIBUTING.md](docs/CONTRIBUTING.md). To report a security problem, see [SECURITY.md](docs/SECURITY.md).

## License

[MIT License](LICENSE).

Release v0.3.0 was published under the Apache License 2.0; all other releases are MIT.
