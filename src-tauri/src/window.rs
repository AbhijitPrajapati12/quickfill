//! Behavior of the two windows: the manager ("main") and the hotkey popup ("picker").

use tauri::{AppHandle, Manager, Window, WindowEvent};

/// Brings the manager window to the front, restoring it if hidden or minimized.
pub fn show_main(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

/// Closing the manager only hides it (the app keeps running in the tray); the
/// popup hides as soon as it loses focus.
pub fn on_event(window: &Window, event: &WindowEvent) {
    match (window.label(), event) {
        ("main", WindowEvent::CloseRequested { api, .. }) => {
            api.prevent_close();
            let _ = window.hide();
        }
        ("picker", WindowEvent::Focused(false)) => {
            let _ = window.hide();
        }
        _ => {}
    }
}
