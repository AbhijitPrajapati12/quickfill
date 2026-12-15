//! Reading and saving the item list.

use serde::Serialize;
use tauri::State;

use crate::state::{AppState, Snapshot};
use crate::store::{self, Item};
use crate::{expander, totp};

#[tauri::command]
pub fn get_data(state: State<AppState>) -> Snapshot {
    state.snapshot()
}

#[tauri::command]
pub fn save_items(state: State<AppState>, items: Vec<Item>) -> Result<Snapshot, String> {
    let items = store::normalize(items);
    store::validate(&items)?;
    {
        let mut data = state.data.lock().unwrap();
        let mut next = data.clone();
        next.items = items;
        store::save(&state.path, &next)?;
        expander::set_codes(&next.items);
        *data = next;
    }
    Ok(state.snapshot())
}

#[derive(Serialize)]
pub struct TotpPreview {
    code: String,
    remaining: u64,
    period: u64,
}

/// The current code for a secret being typed in the manager, so the user can
/// check it against their authenticator app before saving.
#[tauri::command]
pub fn totp_preview(secret: String) -> Result<TotpPreview, String> {
    let (code, remaining, period) = totp::now(&secret)?;
    Ok(TotpPreview {
        code,
        remaining,
        period,
    })
}
