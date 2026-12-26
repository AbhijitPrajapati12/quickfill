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

/// Quits QuickFill and opens it again. A small helper waits for this process to
/// end first, because a second copy would only show this one and close. It uses
/// `open`, like Finder, so macOS applies QuickFill's own permission.
#[cfg(target_os = "macos")]
pub fn reopen(app: &tauri::AppHandle) -> Result<(), String> {
    let exe =
        std::env::current_exe().map_err(|e| format!("Couldn't find the QuickFill app: {e}"))?;
    let bundle = exe
        .ancestors()
        .find(|path| path.extension().is_some_and(|ext| ext == "app"))
        .ok_or("Couldn't reopen QuickFill. Quit it and open it again yourself.")?;
    std::process::Command::new("/bin/sh")
        .arg("-c")
        .arg(r#"while kill -0 "$1" 2>/dev/null; do sleep 0.2; done; exec /usr/bin/open "$2""#)
        .arg("quickfill-reopen")
        .arg(std::process::id().to_string())
        .arg(bundle)
        .spawn()
        .map_err(|e| format!("Couldn't reopen QuickFill: {e}"))?;
    app.exit(0);
    Ok(())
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
