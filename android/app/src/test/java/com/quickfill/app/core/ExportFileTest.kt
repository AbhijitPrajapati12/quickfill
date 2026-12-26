package com.quickfill.app.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Test

class ExportFileTest {
    /**
     * A file in the desktop export format (`src-tauri/src/transfer.rs`), made
     * independently with Python's hashlib + cryptography AES-GCM. Uses 1,000
     * iterations instead of 600,000 to keep the test fast; the iteration
     * count is read from the file, as on desktop.
     */
    private val fixture = """
        {
          "app": "quickfill",
          "format": 1,
          "kdf": "pbkdf2-sha256",
          "iterations": 1000,
          "salt": "AAECAwQFBgcICQoLDA0ODw==",
          "nonce": "ZGVmZ2hpamtsbW5v",
          "data": "xHKaRby9WCnrgLeCHGeDnYuPqx2mTTJ644E8R7S/wDupRghMTh0vKM3Ig/oeBd3q37WSnFGSbTjktehna+w3660NfHZM842qty47AIgOQFA8cNFvqTkdcWd9Qlq2VRt5o6P3dGlcQkD9x/LN3pmtWhpT+CVnhJRcLqxNDtQ/4A7GmeJ3WMGIBZ3HlWFEhHe3dSRpxCigRIYgcw6ZErvI7jYBB61ufiSPhT7TmquJHYgK0qaduq1xqlnNRowK6Tp/f1sWB85703vmRnHXXGGkxAezP6Mi/KLAJ8iZLY2IccefX3ONCDolYcBNsD2FYZ+7sOLcVhdTXbe+4C0+IEZnn3pFcf8uAerPzUrbZuIJNxAXb247WztNQ/ANrlQ/GN0lts4LaVF1CIZ47ffiafw4lOA98hFlPB4LZV8R0kc5Jp+vmJ/Dw9g0xLNI+0B/h6TG4dGDGoiYboxXtmjb2PqlaIsYlFpdmLkjTl5coOfpLGfu/YRc0GYixvlHM32fUJWnd4Hnetwm8T8TvW9ThAZGVXy9NMHQgw4n/v8/C/ifG0+nt/187QqklJJcVbY="
        }
    """.trimIndent()

    @Test
    fun decryptsDesktopExport() {
        val items = ExportFile.decrypt(fixture, "correct horse")
        assertEquals(listOf("GitHub", "VPN", "Mail", "Reply"), items.map { it.label })
        assertEquals(Item.Kind.TEXT, items[0].kind)
        assertEquals("https://github.com/me", items[0].value)
        assertEquals(":gh", items[0].code)
        assertEquals(Item.Kind.PASSWORD_TOTP, items[1].kind)
        assertEquals("hunter2", items[1].value)
        assertEquals("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", items[1].secret)
        assertNull(items[1].code)
        assertEquals(Item.Kind.TOTP, items[2].kind)
        assertEquals(Item.Kind.TEMPLATE, items[3].kind)
        assertEquals("Hi,\nThanks!", items[3].value)
        assertEquals("hunter2287082", items[1].output(59_000))
    }

    @Test
    fun rejectsWrongPassphraseAndBadFiles() {
        val wrong = assertThrows(ExportFile.ImportException::class.java) { ExportFile.decrypt(fixture, "wrong passphrase") }
        assertEquals("Wrong passphrase, or the file is damaged.", wrong.message)
        assertThrows(ExportFile.ImportException::class.java) { ExportFile.decrypt("{}", "correct horse") }
        assertThrows(ExportFile.ImportException::class.java) { ExportFile.decrypt("not json", "correct horse") }
        assertThrows(ExportFile.ImportException::class.java) {
            ExportFile.decrypt(fixture.replace("\"format\": 1", "\"format\": 2"), "correct horse")
        }
        assertThrows(ExportFile.ImportException::class.java) {
            ExportFile.decrypt(fixture.replace("\"iterations\": 1000", "\"iterations\": 9000000"), "correct horse")
        }
    }

    @Test
    fun roundTripsAndHidesSecrets() {
        val vpn = Item(id = "vpn", label = "VPN", value = "pw", kind = Item.Kind.PASSWORD_TOTP, secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ")
        val text = ExportFile.export(listOf(vpn, Item(id = "a", label = "a", value = "v")), "correct horse", iterations = 1000)
        assertFalse("secrets must not appear in plain text", text.contains("GEZDGNBV"))
        val back = ExportFile.decrypt(text, "correct horse")
        assertEquals(2, back.size)
        assertEquals("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", back[0].secret)
        assertThrows(ExportFile.ImportException::class.java) { ExportFile.export(emptyList(), "short") }
    }

    @Test
    fun mergeReplacesSameIdAndAddsOthers() {
        val current = listOf(Item(id = "1", label = "old", value = "x"), Item(id = "2", label = "keep", value = "y"))
        val incoming = listOf(Item(id = "1", label = "new", value = "x"), Item(id = "3", label = "added", value = "z"))
        assertEquals(listOf("keep", "new", "added"), ExportFile.merge(current, incoming).map { it.label })
    }
}
