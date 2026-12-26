package com.quickfill.app.core

import org.json.JSONException
import org.json.JSONObject
import java.security.SecureRandom
import java.util.Base64
import javax.crypto.AEADBadTagException
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

/**
 * The desktop app's passphrase-protected export file (`src-tauri/src/transfer.rs`):
 *
 * ```json
 * { "app": "quickfill", "format": 1, "kdf": "pbkdf2-sha256", "iterations": 600000,
 *   "salt": "<b64, 16 bytes>", "nonce": "<b64, 12 bytes>", "data": "<b64 AES-256-GCM ciphertext+tag>" }
 * ```
 *
 * The plaintext is `{"items": [...]}`. The key is PBKDF2-HMAC-SHA256 of the
 * passphrase (UTF-8) and salt. Decrypting takes a few seconds on a phone, so
 * call [decrypt] off the main thread.
 */
object ExportFile {
    private const val APP = "quickfill"
    private const val FORMAT = 1
    const val ITERATIONS = 600_000
    const val MIN_PASSPHRASE = 8

    class ImportException(message: String) : Exception(message)

    private fun deriveKey(passphrase: String, salt: ByteArray, iterations: Int): ByteArray {
        val spec = PBEKeySpec(passphrase.toCharArray(), salt, iterations, 256)
        try {
            return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).encoded
        } finally {
            spec.clearPassword()
        }
    }

    /** Decrypts the text of an export file back into items. */
    fun decrypt(text: String, passphrase: String): List<Item> {
        val badFile = ImportException("This isn't a QuickFill export file.")
        val env = try {
            JSONObject(text)
        } catch (_: JSONException) {
            throw badFile
        }
        if (env.optString("app") != APP) throw badFile
        if (env.optInt("format", -1) != FORMAT) {
            throw ImportException("This export was made by a newer version of QuickFill. Update the app and try again.")
        }
        val iterations = env.optInt("iterations", 0)
        // Bound the work a crafted file can demand of the key derivation.
        if (iterations !in 1..5_000_000) throw badFile
        val b64 = Base64.getDecoder()
        val (salt, nonce, data) = try {
            Triple(b64.decode(env.getString("salt")), b64.decode(env.getString("nonce")), b64.decode(env.getString("data")))
        } catch (_: Exception) {
            throw badFile
        }
        if (nonce.size != 12) throw badFile
        val key = deriveKey(passphrase, salt, iterations)
        val plain = try {
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, SecretKeySpec(key, "AES"), GCMParameterSpec(128, nonce))
            cipher.doFinal(data)
        } catch (_: AEADBadTagException) {
            throw ImportException("Wrong passphrase, or the file is damaged.")
        } catch (_: Exception) {
            throw ImportException("Wrong passphrase, or the file is damaged.")
        } finally {
            key.fill(0)
        }
        return try {
            Item.listFromJson(JSONObject(String(plain, Charsets.UTF_8)).getJSONArray("items"))
        } catch (_: JSONException) {
            throw badFile
        }
    }

    /** Encrypts items into the same format (used by tests; the desktop app can import it). */
    fun export(items: List<Item>, passphrase: String, iterations: Int = ITERATIONS): String {
        if (passphrase.length < MIN_PASSPHRASE) {
            throw ImportException("Use a passphrase of at least $MIN_PASSPHRASE characters.")
        }
        val rng = SecureRandom()
        val salt = ByteArray(16).also(rng::nextBytes)
        val nonce = ByteArray(12).also(rng::nextBytes)
        val key = deriveKey(passphrase, salt, iterations)
        val plain = JSONObject().put("items", Item.listToJson(items)).toString().toByteArray(Charsets.UTF_8)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, SecretKeySpec(key, "AES"), GCMParameterSpec(128, nonce))
        val data = cipher.doFinal(plain)
        key.fill(0)
        val b64 = Base64.getEncoder()
        return JSONObject()
            .put("app", APP)
            .put("format", FORMAT)
            .put("kdf", "pbkdf2-sha256")
            .put("iterations", iterations)
            .put("salt", b64.encodeToString(salt))
            .put("nonce", b64.encodeToString(nonce))
            .put("data", b64.encodeToString(data))
            .toString(2)
    }

    /** Desktop merge rule: same id means the imported item wins; others are added. */
    fun merge(current: List<Item>, incoming: List<Item>): List<Item> {
        val ids = incoming.map { it.id }.toSet()
        return current.filter { it.id !in ids } + incoming
    }
}
