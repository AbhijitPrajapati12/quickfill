//! Export and import of saved items as a passphrase-protected file.
//!
//! The data file itself is bound to this Windows account by DPAPI, so it can't
//! be copied to another PC. An export is instead encrypted with a key derived
//! from a passphrase (PBKDF2-HMAC-SHA256 + AES-256-GCM), so it opens anywhere.

use aes_gcm::aead::{Aead, AeadCore, KeyInit, OsRng};
use aes_gcm::{Aes256Gcm, Key, Nonce};
use base64::engine::general_purpose::STANDARD as B64;
use base64::Engine;
use rand_core::RngCore;
use serde::{Deserialize, Serialize};
use sha2::Sha256;

use crate::store::{self, Item};

const APP: &str = "quickfill";
const FORMAT: u32 = 1;
const ITERATIONS: u32 = 600_000;
pub const MIN_PASSPHRASE: usize = 8;

#[derive(Serialize, Deserialize)]
struct Envelope {
    app: String,
    format: u32,
    kdf: String,
    iterations: u32,
    salt: String,
    nonce: String,
    data: String,
}

#[derive(Serialize, Deserialize)]
struct Payload {
    items: Vec<Item>,
}

fn derive_key(passphrase: &str, salt: &[u8], iterations: u32) -> [u8; 32] {
    let mut key = [0u8; 32];
    pbkdf2::pbkdf2_hmac::<Sha256>(passphrase.as_bytes(), salt, iterations, &mut key);
    key
}

/// Encrypts the items into the text of an export file.
pub fn export(items: &[Item], passphrase: &str) -> Result<String, String> {
    if passphrase.chars().count() < MIN_PASSPHRASE {
        return Err(format!(
            "Use a passphrase of at least {MIN_PASSPHRASE} characters."
        ));
    }
    let plain = serde_json::to_vec(&Payload {
        items: items.to_vec(),
    })
    .map_err(|e| e.to_string())?;
    let mut salt = [0u8; 16];
    OsRng.fill_bytes(&mut salt);
    let key = derive_key(passphrase, &salt, ITERATIONS);
    let cipher = Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(&key));
    let nonce = Aes256Gcm::generate_nonce(&mut OsRng);
    let data = cipher
        .encrypt(&nonce, plain.as_ref())
        .map_err(|_| "Couldn't encrypt the export.")?;
    let envelope = Envelope {
        app: APP.into(),
        format: FORMAT,
        kdf: "pbkdf2-sha256".into(),
        iterations: ITERATIONS,
        salt: B64.encode(salt),
        nonce: B64.encode(nonce),
        data: B64.encode(data),
    };
    serde_json::to_string_pretty(&envelope).map_err(|e| e.to_string())
}

/// Decrypts the text of an export file back into items.
pub fn decrypt(text: &str, passphrase: &str) -> Result<Vec<Item>, String> {
    let bad_file = || "This isn't a QuickFill export file.".to_string();
    let envelope: Envelope = serde_json::from_str(text).map_err(|_| bad_file())?;
    if envelope.app != APP {
        return Err(bad_file());
    }
    if envelope.format != FORMAT {
        return Err(
            "This export was made by a newer version of QuickFill. Update the app and try again."
                .into(),
        );
    }
    // Bound the work a crafted file can demand of the key derivation.
    if !(1..=5_000_000).contains(&envelope.iterations) {
        return Err(bad_file());
    }
    let salt = B64.decode(&envelope.salt).map_err(|_| bad_file())?;
    let nonce = B64.decode(&envelope.nonce).map_err(|_| bad_file())?;
    let data = B64.decode(&envelope.data).map_err(|_| bad_file())?;
    if nonce.len() != 12 {
        return Err(bad_file());
    }
    let key = derive_key(passphrase, &salt, envelope.iterations);
    let cipher = Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(&key));
    let plain = cipher
        .decrypt(Nonce::from_slice(&nonce), data.as_ref())
        .map_err(|_| "Wrong passphrase, or the file is damaged.".to_string())?;
    let payload: Payload = serde_json::from_slice(&plain).map_err(|_| bad_file())?;
    Ok(payload.items)
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ImportMode {
    /// Keep current items; add the imported ones (same id = imported wins).
    Merge,
    /// Throw away current items and use only the imported ones.
    Replace,
}

#[derive(Debug, Default, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ImportSummary {
    pub added: usize,
    pub updated: usize,
    /// Imported items whose short code clashed and was removed.
    pub codes_dropped: usize,
}

/// Combines `incoming` with `current` and returns the new list. A short code
/// that would clash with another item is dropped from the imported item rather
/// than failing the whole import.
pub fn combine(
    current: Vec<Item>,
    incoming: Vec<Item>,
    mode: ImportMode,
) -> Result<(Vec<Item>, ImportSummary), String> {
    let incoming = store::normalize(incoming);
    store::validate_fields(&incoming)?;
    let mut summary = ImportSummary::default();
    let mut result = if mode == ImportMode::Replace {
        Vec::new()
    } else {
        current
    };
    for mut item in incoming {
        let existing = result.iter().position(|i| i.id == item.id);
        let previous = existing.map(|idx| result.remove(idx));
        result.push(item.clone());
        if store::validate(&result).is_err() {
            item.code = None;
            *result.last_mut().unwrap() = item;
            summary.codes_dropped += 1;
        }
        if previous.is_some() {
            summary.updated += 1;
        } else {
            summary.added += 1;
        }
    }
    store::validate(&result)?;
    Ok((result, summary))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::ItemKind;

    fn item(id: &str, code: Option<&str>) -> Item {
        Item {
            id: id.into(),
            label: id.into(),
            value: "v".into(),
            code: code.map(Into::into),
            kind: ItemKind::Text,
            secret: None,
        }
    }

    #[test]
    fn round_trips_and_rejects_wrong_passphrase() {
        let mut vpn = item("vpn", Some(":vpn"));
        vpn.kind = ItemKind::PasswordTotp;
        vpn.secret = Some("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ".into());
        let text = export(&[vpn, item("a", None)], "correct horse").unwrap();
        assert!(
            !text.contains("GEZDGNBV"),
            "secrets must not appear in plain text"
        );
        let back = decrypt(&text, "correct horse").unwrap();
        assert_eq!(back.len(), 2);
        assert_eq!(
            back[0].secret.as_deref(),
            Some("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ")
        );
        assert!(decrypt(&text, "wrong passphrase").is_err());
        assert!(decrypt("{}", "correct horse").is_err());
        assert!(export(&[], "short").is_err());
    }

    #[test]
    fn merge_adds_updates_and_drops_clashing_codes() {
        let current = vec![item("1", Some(":gh")), item("2", None)];
        let incoming = vec![
            item("1", Some(":gh")),
            item("3", Some(":gh")),
            item("4", Some(":x")),
        ];
        let (out, summary) = combine(current, incoming, ImportMode::Merge).unwrap();
        assert_eq!(out.len(), 4);
        assert_eq!(
            summary,
            ImportSummary {
                added: 2,
                updated: 1,
                codes_dropped: 1
            }
        );
        assert_eq!(out.iter().find(|i| i.id == "3").unwrap().code, None);
    }

    #[test]
    fn replace_discards_current() {
        let (out, summary) = combine(
            vec![item("1", Some(":gh"))],
            vec![item("9", Some(":gh"))],
            ImportMode::Replace,
        )
        .unwrap();
        assert_eq!(out.len(), 1);
        assert_eq!(out[0].id, "9");
        assert_eq!(summary.codes_dropped, 0);
    }
}
