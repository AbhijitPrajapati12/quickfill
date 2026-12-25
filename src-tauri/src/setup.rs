//! App start-up: load the data, register the hotkey and short codes, create
//! the windows and the tray icon.

use std::error::Error;
use std::sync::atomic::AtomicIsize;
use std::sync::Mutex;

use tauri::{App, Manager, WebviewWindowBuilder};
use tauri_plugin_autostart::ManagerExt;

use crate::state::AppState;
use crate::window::show_main;
use crate::{accessibility, expander, hotkey, store, tray};

/// Passed by the autostart entry (the Windows Run key, or the macOS Launch
/// Agent) so we know to start quietly in the tray.
pub const AUTOSTART_FLAG: &str = "--autostart";

pub fn init(app: &mut App) -> Result<(), Box<dyn Error>> {
    // macOS: live in the menu bar only, with no Dock icon (like LSUIElement).
    #[cfg(target_os = "macos")]
    app.set_activation_policy(tauri::ActivationPolicy::Accessory);

    let handle = app.handle().clone();
    let path = app.path().app_data_dir()?.join("data.bin");
    let (mut data, first_run) = store::load(&path);
    // Codes saved before ":" was required get it added (and saved below).
    let migrated = store::migrate_codes(&mut data.items);

    // The Run key (Windows) or Launch Agent (macOS) is the source of truth
    // for start-at-login.
    data.settings.autostart = handle.autolaunch().is_enabled().unwrap_or(false);

    // macOS: pasting and short codes need the Accessibility permission; this
    // shows the system prompt the first time.
    #[cfg(target_os = "macos")]
    crate::paste::accessibility_trusted(true);

    expander::set_codes(&data.items);
    expander::set_enabled(data.settings.codes_enabled);
    let hotkey = data.settings.hotkey.clone();
    let codes_enabled = data.settings.codes_enabled;

    if first_run || migrated {
        let _ = store::save(&path, &data);
    }
    app.manage(AppState {
        data: Mutex::new(data),
        path,
        prev_hwnd: AtomicIsize::new(0),
        hotkey_error: Mutex::new(None),
        pause_item: Mutex::new(None),
    });
    #[cfg(target_os = "macos")]
    crate::accessibility::watch(handle.clone());

    // Windows are created only now (`"create": false` in tauri.conf.json):
    // a window created earlier can call get_data before AppState exists.
    for config in &app.config().app.windows {
        WebviewWindowBuilder::from_config(&handle, config)?.build()?;
    }

    hotkey::register_initial(&handle, &hotkey);
    tray::build(&handle, codes_enabled)?;

    let autostarted = std::env::args().any(|a| a == AUTOSTART_FLAG);
    let hotkey_failed = app
        .state::<AppState>()
        .hotkey_error
        .lock()
        .unwrap()
        .is_some();
    // Also when macOS hasn't allowed us to paste (e.g. after an update), so
    // the user sees the notice instead of short codes that do nothing.
    if !autostarted || first_run || hotkey_failed || accessibility::missing() {
        show_main(&handle);
    }
    Ok(())
}
