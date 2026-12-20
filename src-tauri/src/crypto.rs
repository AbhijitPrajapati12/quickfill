//! Encrypts the data file so only the current user on this machine can read it:
//! Windows DPAPI on Windows, an AES-256-GCM key kept in the Keychain on macOS.

#[cfg(target_os = "macos")]
mod mac;
#[cfg(windows)]
mod win;

#[cfg(target_os = "macos")]
pub use mac::{protect, unprotect};
#[cfg(windows)]
pub use win::{protect, unprotect};
