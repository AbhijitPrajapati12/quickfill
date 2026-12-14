//! Moving data to another PC: encrypted export and import.

use std::fs;

use serde::Serialize;
use tauri::State;

use crate::expander;
use crate::state::{AppState, Snapshot};
use crate::store;
use crate::transfer::{self, ImportMode, ImportSummary};

/// Encrypts all saved items with a passphrase and writes them to `path`, a
/// file the user chose in the save dialog.
///
/// Async so the key derivation doesn't block the UI thread (sync commands run there).
#[tauri::command]
pub async fn export_items(
    state: State<'_, AppState>,
    passphrase: String,
    path: String,
) -> Result<(), String> {
    let items = state.data.lock().unwrap().items.clone();
    let text = transfer::export(&items, &passphrase)?;
    fs::write(&path, text).map_err(|e| format!("Couldn't save the file: {e}"))
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportResult {
    snapshot: Snapshot,
    summary: ImportSummary,
}

/// Decrypts an export file and merges it into (or replaces) the saved items.
#[tauri::command]
pub async fn import_items(
    state: State<'_, AppState>,
    text: String,
    passphrase: String,
    mode: ImportMode,
) -> Result<ImportResult, String> {
    let incoming = transfer::decrypt(&text, &passphrase)?;
    let summary = {
        let mut data = state.data.lock().unwrap();
        let (items, summary) = transfer::combine(data.items.clone(), incoming, mode)?;
        let mut next = data.clone();
        next.items = items;
        // Importing answers the first-run welcome screen too.
        next.settings.onboarded = true;
        store::save(&state.path, &next)?;
        expander::set_codes(&next.items);
        *data = next;
        summary
    };
    Ok(ImportResult {
        snapshot: state.snapshot(),
        summary,
    })
}
