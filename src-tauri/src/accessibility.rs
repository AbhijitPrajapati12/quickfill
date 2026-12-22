//! The macOS Accessibility permission, which pasting and short codes need.
//! Other systems have no such permission, so there it is never missing.

/// Whether QuickFill still needs the user to allow Accessibility.
#[cfg(target_os = "macos")]
pub fn missing() -> bool {
    !crate::paste::accessibility_trusted(false)
}

#[cfg(not(target_os = "macos"))]
pub fn missing() -> bool {
    false
}

/// Opens System Settings > Privacy & Security > Accessibility.
#[cfg(target_os = "macos")]
pub fn open_settings() -> Result<(), String> {
    let status = std::process::Command::new("/usr/bin/open")
        .arg("x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility")
        .status()
        .map_err(|e| format!("Couldn't open System Settings: {e}"))?;
    if status.success() {
        Ok(())
    } else {
        Err("Couldn't open System Settings".into())
    }
}

/// macOS doesn't tell apps when the permission changes, so check every two
/// seconds: short codes start as soon as it is allowed and stop if it is
/// taken away, and the manager window shows or hides its notice.
#[cfg(target_os = "macos")]
pub fn watch(app: tauri::AppHandle) {
    use std::time::Duration;

    use tauri::{Emitter, Manager};

    use crate::expander;
    use crate::state::AppState;

    std::thread::spawn(move || {
        let state = app.state::<AppState>();
        let mut was_missing = missing();
        loop {
            std::thread::sleep(Duration::from_secs(2));
            let is_missing = missing();
            {
                // Hold the lock so this can't undo a toggle made meanwhile.
                // Does nothing if short codes are already in the right state.
                let data = state.data.lock().unwrap();
                expander::set_enabled(data.settings.codes_enabled && !is_missing);
            }
            if is_missing != was_missing {
                was_missing = is_missing;
                let _ = app.emit_to("main", "data:changed", state.snapshot());
            }
        }
    });
}
