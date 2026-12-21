# Contributing to QuickFill

Thanks for helping. Bug reports, ideas and pull requests are all welcome.

## Set up

Requirements: Windows 10/11 (macOS is also supported; see the README's "Build from source on macOS"), [Node.js](https://nodejs.org) 22+, [pnpm](https://pnpm.io) 12+, [Rust](https://rustup.rs) stable (MSVC toolchain) and Visual Studio Build Tools with **Desktop development with C++**. The README lists them with download links.

```powershell
pnpm install
pnpm app:dev
```

Run the app commands from PowerShell or a Developer prompt so the MSVC linker is found (Git Bash can pick up the wrong `link.exe`).

Read [ARCHITECTURE.md](ARCHITECTURE.md) first: it explains where things live.

## Before you open a pull request

```powershell
pnpm typecheck                       # frontend types
pnpm build                           # frontend bundle
cd src-tauri; cargo fmt; cargo clippy --all-targets; cargo test  # backend
```

CI runs the same checks.

## Guidelines

- **Keep changes focused.** One topic per pull request; unrelated cleanups go in their own.
- **Match the structure.** UI code goes in a `features/<name>/` folder, shared UI in `components/`, pure logic in `lib/`, and every call to Rust through `api/`. On the Rust side, new commands go in `src-tauri/src/commands/` and must be registered in `main.rs`.
- **Keep both sides in sync.** If you change a data shape, update `src/api/types.ts` and the matching Rust struct together. Fields are camelCase on the wire.
- **Test the logic.** Pure Rust logic (`totp`, `store`, `transfer`) has unit tests; add one when you fix a bug there.
- **Be careful with secrets.** Passwords and 2FA secrets must never be logged, searched or put in error messages.
- **Commit messages:** a short imperative subject line (`Add X`, `Fix Y`), with details in the body if needed.

## Reporting a security problem

Please don't open a public issue. See [SECURITY.md](SECURITY.md).

## Releases

Maintainers release with `pnpm release <x.y.z|patch|minor|major>`. The tag starts the Release workflow, which builds the Windows installer and the universal macOS `.dmg` and publishes both in one GitHub release.
