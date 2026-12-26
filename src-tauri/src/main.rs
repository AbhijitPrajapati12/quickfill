//! QuickFill: paste saved links, snippets and 2FA codes with a hotkey or a short code.
//!
//! The React UI in `../src` talks to this side only through the commands in
//! [`commands`]. Everything else is OS plumbing (Windows and macOS): the
//! keyboard listener ([`expander`]), clipboard paste ([`paste`]), the popup
//! ([`picker`]) and encrypted storage ([`store`], [`crypto`]).

// Hide the console window in release builds (Windows only; ignored elsewhere).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod accessibility;
mod commands;
mod crypto;
mod expander;
mod hotkey;
mod paste;
mod picker;
mod setup;
mod state;
mod store;
mod totp;
mod transfer;
mod tray;
mod window;

use tauri_plugin_autostart::MacosLauncher;
use tauri_plugin_global_shortcut::ShortcutState;

fn main() {
    tauri::Builder::default()
        // Must be first: a second launch just shows the running instance.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            window::show_main(app);
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec![setup::AUTOSTART_FLAG]),
        ))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        picker::toggle(app);
                    }
                })
                .build(),
        )
        .setup(setup::init)
        .on_window_event(window::on_event)
        .invoke_handler(tauri::generate_handler![
            commands::data::get_data,
            commands::data::save_items,
            commands::data::totp_preview,
            commands::settings::set_hotkey,
            commands::settings::set_autostart,
            commands::settings::set_codes_enabled,
            commands::settings::finish_onboarding,
            commands::settings::open_accessibility_settings,
            commands::settings::reopen_app,
            commands::paste::paste_item,
            commands::paste::hide_picker,
            commands::transfer::export_items,
            commands::transfer::import_items,
        ])
        .run(tauri::generate_context!())
        .expect("error while running QuickFill");
}
