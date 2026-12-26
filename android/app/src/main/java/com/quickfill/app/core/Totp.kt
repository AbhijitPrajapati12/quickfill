package com.quickfill.app.core

import java.net.URLDecoder
import java.nio.ByteBuffer
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

/**
 * Time-based one-time passwords (RFC 6238), for 2FA items. A port of the
 * desktop app's `src-tauri/src/totp.rs`; keep the two in step.
 *
 * An item's value is either a base32 secret key (what sites show under
 * "can't scan the QR code?") or a full `otpauth://totp/...` link (what the QR
 * code itself contains).
 */
object Totp {
    enum class Algorithm(val macName: String) {
        SHA1("HmacSHA1"),
        SHA256("HmacSHA256"),
        SHA512("HmacSHA512"),
    }

    class Config(
        val secret: ByteArray,
        val digits: Int = 6,
        val period: Long = 30,
        val algorithm: Algorithm = Algorithm.SHA1,
    )

    class TotpException(message: String) : Exception(message)

    /** A code, how many seconds it stays valid, and the code period. */
    data class Code(val code: String, val secondsLeft: Long, val period: Long)

    /** Parses a base32 key or an `otpauth://totp/` link. */
    fun parse(input: String): Config {
        val value = input.trim()
        if (value.isEmpty()) throw TotpException("Enter the secret key.")
        val lower = value.lowercase()
        if (lower.startsWith("otpauth-migration://")) {
            throw TotpException("Google Authenticator export codes aren't supported. Use the site's own 2FA setup QR or key.")
        }
        if (lower.startsWith("otpauth://")) return parseUri(value)
        return Config(secret = decodeBase32(value))
    }

    private fun parseUri(uri: String): Config {
        val rest = uri.substring("otpauth://".length)
        if (!rest.lowercase().startsWith("totp/")) {
            throw TotpException("Only time-based (TOTP) 2FA codes are supported.")
        }
        val query = rest.substringAfter('?', "")
        var secret: ByteArray? = null
        var digits = 6
        var period = 30L
        var algorithm = Algorithm.SHA1
        for (pair in query.split('&')) {
            val key = pair.substringBefore('=')
            val raw = pair.substringAfter('=', "")
            val v = try {
                URLDecoder.decode(raw, "UTF-8")
            } catch (_: IllegalArgumentException) {
                raw
            }
            when (key.lowercase()) {
                "secret" -> secret = decodeBase32(v)
                "digits" -> {
                    digits = v.toIntOrNull() ?: throw TotpException("Invalid digits in 2FA link.")
                    if (digits !in 6..8) throw TotpException("2FA codes must be 6 to 8 digits.")
                }
                "period" -> {
                    period = v.toLongOrNull() ?: throw TotpException("Invalid period in 2FA link.")
                    if (period <= 0) throw TotpException("Invalid period in 2FA link.")
                }
                "algorithm" -> algorithm = when (v.uppercase()) {
                    "SHA1" -> Algorithm.SHA1
                    "SHA256" -> Algorithm.SHA256
                    "SHA512" -> Algorithm.SHA512
                    else -> throw TotpException("Unsupported 2FA algorithm $v.")
                }
            }
        }
        return Config(
            secret = secret ?: throw TotpException("The 2FA link has no secret."),
            digits = digits,
            period = period,
            algorithm = algorithm,
        )
    }

    /** RFC 4648 base32, ignoring case, spaces, dashes and `=` padding. */
    fun decodeBase32(input: String): ByteArray {
        val out = java.io.ByteArrayOutputStream()
        var buffer = 0L
        var bits = 0
        var count = 0
        for (c in input) {
            if (c.isWhitespace() || c == '-' || c == '=') continue
            val v = when (val u = c.uppercaseChar()) {
                in 'A'..'Z' -> u - 'A'
                in '2'..'7' -> u - '2' + 26
                else -> throw TotpException("The secret key can only contain letters A–Z and digits 2–7.")
            }
            buffer = (buffer shl 5) or v.toLong()
            bits += 5
            count++
            if (bits >= 8) {
                bits -= 8
                out.write(((buffer shr bits) and 0xff).toInt())
                buffer = buffer and ((1L shl bits) - 1)
            }
        }
        if (count < 16) throw TotpException("That secret key is too short.")
        return out.toByteArray()
    }

    fun codeAt(cfg: Config, unixSecs: Long): String {
        val counter = unixSecs / cfg.period
        val mac = Mac.getInstance(cfg.algorithm.macName)
        mac.init(SecretKeySpec(cfg.secret, cfg.algorithm.macName))
        val hash = mac.doFinal(ByteBuffer.allocate(8).putLong(counter).array())
        val offset = hash[hash.size - 1].toInt() and 0x0f
        val binary = ((hash[offset].toInt() and 0x7f) shl 24) or
            ((hash[offset + 1].toInt() and 0xff) shl 16) or
            ((hash[offset + 2].toInt() and 0xff) shl 8) or
            (hash[offset + 3].toInt() and 0xff)
        var mod = 1
        repeat(cfg.digits) { mod *= 10 }
        return (binary % mod).toString().padStart(cfg.digits, '0')
    }

    /** The current code for a stored 2FA value. Throws [TotpException] if the value is invalid. */
    fun now(value: String, nowMillis: Long = System.currentTimeMillis()): Code {
        val cfg = parse(value)
        val secs = nowMillis / 1000
        return Code(codeAt(cfg, secs), cfg.period - secs % cfg.period, cfg.period)
    }
}
