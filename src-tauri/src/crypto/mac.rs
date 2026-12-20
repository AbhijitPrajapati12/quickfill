//! macOS: a random 256-bit key stored in the user's login Keychain encrypts
//! the data with AES-256-GCM. The file is `nonce (12 bytes) || ciphertext`.

use aes_gcm::aead::{Aead, AeadCore, KeyInit, OsRng};
use aes_gcm::{Aes256Gcm, Key, Nonce};
use security_framework::passwords::{get_generic_password, set_generic_password};

const SERVICE: &str = "com.quickfill.app";
const ACCOUNT: &str = "data-key";
/// `errSecItemNotFound`: no key saved yet.
const NOT_FOUND: i32 = -25300;
const NONCE_LEN: usize = 12;

pub fn protect(plain: &[u8]) -> Result<Vec<u8>, String> {
    let cipher = cipher(true)?;
    let nonce = Aes256Gcm::generate_nonce(&mut OsRng);
    let encrypted = cipher
        .encrypt(&nonce, plain)
        .map_err(|_| "Couldn't encrypt data".to_string())?;
    Ok([nonce.as_slice(), &encrypted].concat())
}

pub fn unprotect(encrypted: &[u8]) -> Result<Vec<u8>, String> {
    if encrypted.len() < NONCE_LEN {
        return Err("Couldn't decrypt data: file is too short".into());
    }
    let (nonce, body) = encrypted.split_at(NONCE_LEN);
    cipher(false)?
        .decrypt(Nonce::from_slice(nonce), body)
        .map_err(|_| "Couldn't decrypt data: wrong key or damaged file".to_string())
}

/// Reads the key from the Keychain, creating one if `create` and none exists.
fn cipher(create: bool) -> Result<Aes256Gcm, String> {
    let key = match get_generic_password(SERVICE, ACCOUNT) {
        Ok(key) if key.len() == 32 => key,
        Ok(_) => return Err("The Keychain key for QuickFill is damaged".into()),
        Err(e) if e.code() == NOT_FOUND && create => {
            let key = Aes256Gcm::generate_key(&mut OsRng).to_vec();
            set_generic_password(SERVICE, ACCOUNT, &key)
                .map_err(|e| format!("Couldn't save the key to the Keychain: {e}"))?;
            key
        }
        Err(e) => return Err(format!("Couldn't read the key from the Keychain: {e}")),
    };
    Ok(Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(&key)))
}
