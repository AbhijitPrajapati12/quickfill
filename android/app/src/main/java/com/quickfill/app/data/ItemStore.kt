package com.quickfill.app.data

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Log
import com.quickfill.app.core.Item
import org.json.JSONObject
import java.io.File
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Saved items, stored as JSON encrypted with an AES-256-GCM key that lives in
 * the Android Keystore (it never leaves secure hardware where available, and
 * the file can't be read on another device or after an uninstall).
 *
 * File layout: 12-byte nonce, then ciphertext + 16-byte tag.
 * Item values and secrets are never logged.
 */
class ItemStore private constructor(private val file: File) {
    private val listeners = mutableSetOf<() -> Unit>()

    @Volatile
    private var cache: List<Item>? = null

    @Synchronized
    fun load(): List<Item> {
        cache?.let { return it }
        val items = if (!file.exists()) {
            emptyList()
        } else {
            try {
                val bytes = file.readBytes()
                val cipher = Cipher.getInstance(TRANSFORMATION)
                cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, bytes, 0, 12))
                val json = String(cipher.doFinal(bytes, 12, bytes.size - 12), Charsets.UTF_8)
                Item.listFromJson(JSONObject(json).getJSONArray("items"))
            } catch (e: Exception) {
                // Keep the unreadable file aside instead of overwriting it. Log the type only.
                Log.w(TAG, "Couldn't read saved items (${e.javaClass.simpleName}); moved aside")
                file.renameTo(File(file.path + ".bad"))
                emptyList()
            }
        }
        cache = items
        return items
    }

    /** Call on the main thread: listeners (the keyboard, the list) update views. */
    @Synchronized
    fun save(items: List<Item>) {
        val json = JSONObject().put("version", 1).put("items", Item.listToJson(items)).toString()
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, key())
        val out = cipher.iv + cipher.doFinal(json.toByteArray(Charsets.UTF_8))
        val tmp = File(file.path + ".tmp")
        tmp.writeBytes(out)
        if (!tmp.renameTo(file)) {
            tmp.delete()
            throw IllegalStateException("Couldn't save items.")
        }
        cache = items
        synchronized(listeners) { listeners.toList() }.forEach { it() }
    }

    fun addListener(l: () -> Unit) {
        synchronized(listeners) { listeners.add(l) }
    }

    fun removeListener(l: () -> Unit) {
        synchronized(listeners) { listeners.remove(l) }
    }

    private fun key(): SecretKey {
        val ks = KeyStore.getInstance(KEYSTORE).apply { load(null) }
        (ks.getEntry(KEY_ALIAS, null) as? KeyStore.SecretKeyEntry)?.let { return it.secretKey }
        val gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE)
        gen.init(
            KeyGenParameterSpec.Builder(KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build(),
        )
        return gen.generateKey()
    }

    companion object {
        private const val TAG = "QuickFill"
        private const val KEYSTORE = "AndroidKeyStore"
        private const val KEY_ALIAS = "quickfill_items_v1"
        private const val TRANSFORMATION = "AES/GCM/NoPadding"

        @Volatile
        private var instance: ItemStore? = null

        /** One store per process, shared by the app screens and the keyboard. */
        fun get(context: Context): ItemStore = instance ?: synchronized(this) {
            instance ?: ItemStore(File(context.applicationContext.filesDir, "items.bin")).also { instance = it }
        }
    }
}
