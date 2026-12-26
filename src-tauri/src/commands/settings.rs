//! Changing settings: hotkey, autostart, short codes, first-run flag.

use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_autostart::ManagerExt;

use crate::state::{AppState, Snapshot};
use crate::store;
use crate::{expander, hotkey};

#[tauri::command]
pub fn set_hotkey(
    app: AppHandle,
    state: State<AppState>,
    accel: String,
) -> Result<Snapshot, String> {
    let old = state.data.lock().unwrap().settings.hotkey.clone();
    hotkey::replace(&app, &old, &accel)?;
    *state.hotkey_error.lock().unwrap() = None;
    update_settings(&state, |s| s.hotkey = accel)?;
    Ok(state.snapshot())
}

#[tauri::command]
pub fn set_autostart(
    app: AppHandle,
    state: State<AppState>,
    enabled: bool,
) -> Result<Snapshot, String> {
    let launcher = app.autolaunch();
    let result = if enabled {
        launcher.enable()
    } else {
        launcher.disable()
    };
    result.map_err(|e| format!("Couldn't change whether QuickFill opens at login: {e}"))?;
    update_settings(&state, |s| s.autostart = enabled)?;
    Ok(state.snapshot())
}

#[tauri::command]
pub fn set_codes_enabled(app: AppHandle, enabled: bool) -> Result<Snapshot, String> {
    apply_codes_enabled(&app, enabled)?;
    Ok(app.state::<AppState>().snapshot())
}

/// Shared by the settings toggle and the tray's "Pause short codes" item.
pub fn apply_codes_enabled(app: &AppHandle, enabled: bool) -> Result<(), String> {
    let state = app.state::<AppState>();
    update_settings(&state, |s| s.codes_enabled = enabled)?;
    expander::set_enabled(enabled);
    if let Some(item) = state.pause_item.lock().unwrap().as_ref() {
        let _ = item.set_checked(!enabled);
    }
    let _ = app.emit_to("main", "data:changed", state.snapshot());
    Ok(())
}

/// Dismisses the first-run welcome screen (the user skipped importing).
#[tauri::command]
pub fn finish_onboarding(state: State<AppState>) -> Result<Snapshot, String> {
    update_settings(&state, |s| s.onboarded = true)?;
    Ok(state.snapshot())
}

/// macOS: opens the system page where the user allows QuickFill to paste.
#[tauri::command]
pub fn open_accessibility_settings() -> Result<(), String> {
    #[cfg(target_os = "macos")]
    crate::accessibility::open_settings()?;
    Ok(())
}

/// macOS: quits and opens QuickFill again, for when it doesn't notice that the
/// permission was allowed.
#[tauri::command]
pub fn reopen_app(app: AppHandle) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    crate::accessibility::reopen(&app)?;
    #[cfg(not(target_os = "macos"))]
    let _ = app;
    Ok(())
}

/// Applies `change` to a copy of the settings and saves it, so a failed write
/// leaves the in-memory settings untouched.
fn update_settings(
    state: &AppState,
    change: impl FnOnce(&mut store::Settings),
) -> Result<(), String> {
    let mut data = state.data.lock().unwrap();
    let mut next = data.clone();
    change(&mut next.settings);
    store::save(&state.path, &next)?;
    *data = next;
    Ok(())
}
