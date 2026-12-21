//! Pasting text into whatever app has focus: swap the clipboard, send the
//! paste shortcut (Ctrl+V on Windows, Cmd+V on macOS), then put the user's
//! original clipboard text back.

use std::thread::sleep;
use std::time::Duration;

use arboard::Clipboard;

#[cfg(target_os = "macos")]
mod mac;
#[cfg(windows)]
mod win;

#[cfg(target_os = "macos")]
use mac as os;
#[cfg(windows)]
use win as os;

#[cfg(target_os = "macos")]
pub use os::{accessibility_trusted, SYNTHETIC_MARK};
/// `foreground()` returns the app to paste back into (a window handle on
/// Windows, a process id on macOS); `focus_window` brings it back to the front.
pub use os::{focus_window, foreground, send_backspaces};

/// How long the target app gets to read the clipboard before we restore it.
const RESTORE_DELAY: Duration = Duration::from_millis(300);

pub fn paste_text(text: &str) -> Result<(), String> {
    let mut clipboard = Clipboard::new().map_err(|e| format!("Clipboard unavailable: {e}"))?;
    // Only text can be restored; images or files on the clipboard are lost.
    let previous = clipboard.get_text().ok();
    os::set_clipboard(&mut clipboard, os::line_endings(text))
        .map_err(|e| format!("Couldn't set clipboard: {e}"))?;

    os::wait_for_modifiers_released();
    os::send_paste();

    sleep(RESTORE_DELAY);
    if let Some(previous) = previous {
        let _ = os::set_clipboard(&mut clipboard, previous);
    }
    Ok(())
}
