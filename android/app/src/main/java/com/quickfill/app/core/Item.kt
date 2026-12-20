package com.quickfill.app.core

import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

/**
 * One saved item. The JSON shape matches the desktop app's `store::Item`
 * (camelCase fields, `kind` one of text/template/totp/passwordTotp), so
 * desktop exports import unchanged. `code` (desktop short code) isn't used on
 * Android but is kept so it survives a round trip.
 */
data class Item(
    val id: String = UUID.randomUUID().toString(),
    val label: String,
    val value: String,
    val kind: Kind = Kind.TEXT,
    /** The 2FA secret of a [Kind.PASSWORD_TOTP] item (its [value] is the password). */
    val secret: String? = null,
    val code: String? = null,
) {
    enum class Kind(val json: String, val title: String) {
        TEXT("text", "Text or link"),
        TEMPLATE("template", "Template"),
        TOTP("totp", "2FA code"),
        PASSWORD_TOTP("passwordTotp", "Password + 2FA");

        companion object {
            fun fromJson(s: String?): Kind = entries.firstOrNull { it.json == s } ?: TEXT
        }
    }

    val isTotp: Boolean get() = kind == Kind.TOTP || kind == Kind.PASSWORD_TOTP

    /** The 2FA secret for TOTP kinds, or null. */
    val totpSecret: String?
        get() = when (kind) {
            Kind.TOTP -> value
            Kind.PASSWORD_TOTP -> secret.orEmpty()
            else -> null
        }

    /** The text to insert: the value, or for 2FA items the current code (password first for Password + 2FA). */
    fun output(nowMillis: Long = System.currentTimeMillis()): String = when (kind) {
        Kind.TOTP -> Totp.now(value, nowMillis).code
        Kind.PASSWORD_TOTP -> value + Totp.now(secret.orEmpty(), nowMillis).code
        else -> value
    }

    /** Trims fields the same way the desktop `store::normalize` does. */
    fun normalized(): Item = copy(
        label = label.trim(),
        value = when (kind) {
            Kind.TEXT, Kind.PASSWORD_TOTP -> value.replace("\r", "").replace("\n", "")
            Kind.TOTP -> value.trim()
            Kind.TEMPLATE -> value
        },
        secret = if (kind == Kind.PASSWORD_TOTP) secret?.trim() else null,
        id = id.ifEmpty { UUID.randomUUID().toString() },
    )

    /** Returns an error message, or null when the item can be saved. */
    fun validate(): String? {
        if (label.isEmpty()) return "Every item needs a label."
        return try {
            when (kind) {
                Kind.TOTP -> Totp.parse(value)
                Kind.PASSWORD_TOTP -> {
                    if (value.isEmpty()) return "$label: enter the password."
                    Totp.parse(secret.orEmpty())
                }
                else -> if (value.isEmpty()) return "$label: enter a value."
            }
            null
        } catch (e: Totp.TotpException) {
            "$label: ${e.message}"
        }
    }

    fun toJson(): JSONObject = JSONObject().apply {
        put("id", id)
        put("label", label)
        put("value", value)
        put("kind", kind.json)
        if (code != null) put("code", code) else put("code", JSONObject.NULL)
        if (secret != null) put("secret", secret)
    }

    companion object {
        fun fromJson(o: JSONObject): Item = Item(
            id = o.optString("id", ""),
            label = o.optString("label", ""),
            value = o.optString("value", ""),
            kind = Kind.fromJson(if (o.isNull("kind")) null else o.optString("kind")),
            secret = if (o.has("secret") && !o.isNull("secret")) o.getString("secret") else null,
            code = if (o.has("code") && !o.isNull("code")) o.getString("code") else null,
        ).normalized()

        fun listToJson(items: List<Item>): JSONArray = JSONArray().apply { items.forEach { put(it.toJson()) } }

        fun listFromJson(a: JSONArray): List<Item> = (0 until a.length()).map { fromJson(a.getJSONObject(it)) }
    }
}
