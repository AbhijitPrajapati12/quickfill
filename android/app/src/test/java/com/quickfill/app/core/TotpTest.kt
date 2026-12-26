package com.quickfill.app.core

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

/** Same cases as `src-tauri/src/totp.rs`, so both apps agree. */
class TotpTest {
    private fun rfc(algorithm: Totp.Algorithm, secret: String) =
        Totp.Config(secret = secret.toByteArray(), digits = 8, period = 30, algorithm = algorithm)

    @Test
    fun rfc6238Vectors() {
        val sha1 = rfc(Totp.Algorithm.SHA1, "12345678901234567890")
        val sha256 = rfc(Totp.Algorithm.SHA256, "12345678901234567890123456789012")
        val sha512 = rfc(Totp.Algorithm.SHA512, "1234567890123456789012345678901234567890123456789012345678901234")
        val cases = listOf(
            59L to listOf("94287082", "46119246", "90693936"),
            1111111109L to listOf("07081804", "68084774", "25091201"),
            1111111111L to listOf("14050471", "67062674", "99943326"),
            1234567890L to listOf("89005924", "91819424", "93441116"),
            2000000000L to listOf("69279037", "90698825", "38618901"),
            20000000000L to listOf("65353130", "77737706", "47863826"),
        )
        for ((t, expected) in cases) {
            assertEquals(expected[0], Totp.codeAt(sha1, t))
            assertEquals(expected[1], Totp.codeAt(sha256, t))
            assertEquals(expected[2], Totp.codeAt(sha512, t))
        }
    }

    @Test
    fun defaultsAreSixDigitsSha1ThirtySeconds() {
        // RFC secret, last 6 digits of the SHA1 vectors.
        val key = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"
        assertEquals(Totp.Code("287082", 1, 30), Totp.now(key, 59_000))
        assertEquals(Totp.Code("005924", 30, 30), Totp.now(key, 1_234_567_890_000))
    }

    @Test
    fun parsesBase32Key() {
        val cfg = Totp.parse("6GI6 RG3J WY54 ESN2 EL5U 3HAZ WH6T VQBS BLRS 64FZ 7DRK 5Y7V 5HQU 7KYZ")
        assertEquals(35, cfg.secret.size)
        assertEquals(6, cfg.digits)
        assertEquals(6, Totp.codeAt(cfg, 0).length)
        val rfcKey = Totp.parse("gezdgnbvgy3tqojqgezdgnbvgy3tqojq")
        assertArrayEquals("12345678901234567890".toByteArray(), rfcKey.secret)
    }

    @Test
    fun parsesOtpauthLink() {
        val cfg = Totp.parse(
            "otpauth://totp/GitHub:me%40x.com?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=GitHub&digits=8&period=60&algorithm=SHA256",
        )
        assertArrayEquals("12345678901234567890".toByteArray(), cfg.secret)
        assertEquals(8, cfg.digits)
        assertEquals(60L, cfg.period)
        assertEquals(Totp.Algorithm.SHA256, cfg.algorithm)
    }

    @Test
    fun rejectsBadInput() {
        for (bad in listOf(
            "",
            "not-a-key!",
            "ABCD",
            "otpauth://hotp/x?secret=GEZDGNBVGY3TQOJQ",
            "otpauth://totp/x?issuer=a",
            "otpauth-migration://offline?data=abc",
        )) {
            assertThrows(bad, Totp.TotpException::class.java) { Totp.parse(bad) }
        }
    }

    @Test
    fun passwordPlusTotpInsertsPasswordThenCode() {
        val item = Item(label = "VPN", value = "hunter2", kind = Item.Kind.PASSWORD_TOTP, secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ")
        assertEquals("hunter2287082", item.output(59_000))
        assertEquals(null, item.validate())
        assertEquals("287082", Item(label = "x", value = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", kind = Item.Kind.TOTP).output(59_000))
    }
}
