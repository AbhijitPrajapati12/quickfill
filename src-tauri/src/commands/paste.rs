//! The hotkey popup: pasting the chosen item and closing it.

use std::sync::atomic::Ordering;

use tauri::{AppHandle, Manager};

use crate::state::AppState;
use crate::window::show_main;
use crate::{accessibility, paste, picker, store};

#[tauri::command]
pub async fn paste_item(app: AppHandle, id: String) -> Result<(), String> {
    // macOS drops our Cmd+V without this permission, so instead of doing
    // nothing, show the manager window, which has the notice.
    if accessibility::missing() {
        // Show it before hiding the popup, while we still own the foreground.
        show_main(&app);
        if let Some(picker) = app.get_webview_window("picker") {
            let _ = picker.hide();
        }
        return Err("QuickFill needs the Accessibility permission to paste".into());
    }

    let state = app.state::<AppState>();
    let item = state
        .data
        .lock()
        .unwrap()
        .items
        .iter()
        .find(|i| i.id == id)
        .cloned()
        .ok_or("Item not found")?;
    let prev = state.prev_hwnd.load(Ordering::SeqCst);

    tauri::async_runtime::spawn_blocking(move || {
        // Refocus the original app before hiding, while we still own the foreground.
        paste::focus_window(prev);
        if let Some(picker) = app.get_webview_window("picker") {
            let _ = picker.hide();
        }
        paste::focus_window(prev);
        // Resolved at the last moment so a 2FA code is as fresh as possible.
        paste::paste_text(&store::output(&item)?)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn hide_picker(app: AppHandle) {
    picker::close(&app);
}
