package com.quickfill.app.ui

import android.app.Activity
import android.app.AlertDialog
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.text.InputType
import android.text.TextUtils
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.inputmethod.InputMethodManager
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import com.quickfill.app.core.ExportFile
import com.quickfill.app.core.Item
import com.quickfill.app.core.Totp
import com.quickfill.app.data.ItemStore

/**
 * The item manager: setup steps for the keyboard, the list of saved items,
 * and import of a desktop export file.
 */
class MainActivity : Activity() {
    private val handler = Handler(Looper.getMainLooper())
    private lateinit var store: ItemStore
    private lateinit var p: Palette
    private lateinit var setupCard: LinearLayout
    private lateinit var list: LinearLayout
    private val totpViews = mutableListOf<Pair<Item, TextView>>()
    private val ticker = object : Runnable {
        override fun run() {
            updateCodes()
            handler.postDelayed(this, 1000 - System.currentTimeMillis() % 1000)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        store = ItemStore.get(this)
        p = Palette(this)
        title = "QuickFill"

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(16), dp(16), dp(32))
        }
        root.addView(text("Your saved links, templates and 2FA codes, one tap away in any text field.", 15f, p.muted))

        setupCard = card()
        root.addView(setupCard, blockParams())

        val actions = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        actions.addView(button("+ Add item") { startActivity(Intent(this, EditItemActivity::class.java)) },
            LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
        actions.addView(button("Import from PC") { pickImportFile() },
            LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { marginStart = dp(8) })
        root.addView(actions, blockParams())

        list = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        root.addView(list, blockParams())

        root.addView(text("Try it here", 13f, p.muted), blockParams())
        root.addView(EditText(this).apply {
            hint = "Tap, then switch to the QuickFill keyboard"
        }, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))

        setContentView(ScrollView(this).apply {
            setBackgroundColor(p.background)
            addView(root)
            fitsSystemWindows = true
        })
    }

    override fun onResume() {
        super.onResume()
        renderSetup()
        renderList()
        handler.post(ticker)
    }

    override fun onPause() {
        handler.removeCallbacks(ticker)
        super.onPause()
    }

    // The input method picker is a dialog, so it doesn't pause the activity.
    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) renderSetup()
    }

    private fun keyboardEnabled(): Boolean {
        val imm = getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager
        return imm.enabledInputMethodList.any { it.packageName == packageName }
    }

    private fun keyboardSelected(): Boolean {
        val current = Settings.Secure.getString(contentResolver, Settings.Secure.DEFAULT_INPUT_METHOD) ?: return false
        return current.startsWith("$packageName/")
    }

    private fun renderSetup() {
        setupCard.removeAllViews()
        val enabled = keyboardEnabled()
        val selected = keyboardSelected()
        setupCard.addView(text("Set up the keyboard", 17f, p.text))
        setupCard.addView(text(
            "Android doesn't let apps add buttons to Gboard or Samsung Keyboard, so QuickFill has its own small " +
                "keyboard. Switch to it when you need a saved item, then switch back with the ⌨ key.",
            14f, p.muted,
        ))
        setupCard.addView(step(
            1, "Turn on the QuickFill keyboard in Settings", enabled,
            "Open Settings",
        ) { startActivity(Intent(Settings.ACTION_INPUT_METHOD_SETTINGS)) })
        setupCard.addView(step(
            2, "Choose QuickFill as the keyboard", selected,
            "Choose keyboard",
        ) {
            (getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager).showInputMethodPicker()
        })
        setupCard.addView(text(
            "3. In any app, tap the keyboard icon in the navigation bar (or long-press the space bar / globe key " +
                "in your keyboard) to switch to QuickFill. Tap an item to insert it.",
            14f, p.text,
        ))
    }

    private fun step(n: Int, label: String, done: Boolean, action: String, onClick: () -> Unit): View {
        val row = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(0, dp(8), 0, dp(4))
        }
        row.addView(text((if (done) "✓ " else "$n. ") + label, 14f, if (done) p.accent else p.text),
            LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
        if (!done) row.addView(button(action, onClick))
        return row
    }

    private fun renderList() {
        list.removeAllViews()
        totpViews.clear()
        val items = store.load()
        if (items.isEmpty()) {
            list.addView(text("No items yet. Add your GitHub or LinkedIn link, an email template or a 2FA key.", 14f, p.muted))
            return
        }
        items.forEachIndexed { index, item ->
            val row = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                background = p.rounded(context, p.surface, 12)
                setPadding(dp(14), dp(10), dp(6), dp(10))
                setOnClickListener {
                    startActivity(Intent(context, EditItemActivity::class.java).putExtra(EditItemActivity.EXTRA_ID, item.id))
                }
            }
            val texts = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
            texts.addView(text(item.label, 16f, p.text).apply { maxLines = 1; ellipsize = TextUtils.TruncateAt.END })
            val detail = text(preview(item), 13f, if (item.isTotp) p.accent else p.muted).apply {
                maxLines = 1
                ellipsize = TextUtils.TruncateAt.END
            }
            texts.addView(detail)
            if (item.isTotp) totpViews.add(item to detail)
            row.addView(texts, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
            row.addView(smallButton("↑", index > 0) { move(index, -1) })
            row.addView(smallButton("↓", index < items.size - 1) { move(index, 1) })
            list.addView(row, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(8) })
        }
        updateCodes()
    }

    private fun preview(item: Item): String = when (item.kind) {
        Item.Kind.TEXT -> item.value
        Item.Kind.TEMPLATE -> "Template · " + item.value.lineSequence().firstOrNull().orEmpty()
        else -> ""
    }

    private fun updateCodes() {
        val now = System.currentTimeMillis()
        for ((item, view) in totpViews) {
            view.text = try {
                val code = Totp.now(item.totpSecret.orEmpty(), now)
                val kind = if (item.kind == Item.Kind.PASSWORD_TOTP) "Password + 2FA" else "2FA"
                "$kind · ${groupCode(code.code)} · ${code.secondsLeft}s"
            } catch (_: Totp.TotpException) {
                "Invalid 2FA key"
            }
        }
    }

    private fun move(index: Int, delta: Int) {
        val items = store.load().toMutableList()
        val target = index + delta
        if (target !in items.indices) return
        items.add(target, items.removeAt(index))
        store.save(items)
        renderList()
    }

    // ---- Import from the desktop app ----

    private fun pickImportFile() {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "*/*"
        }
        startActivityForResult(intent, REQUEST_IMPORT)
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != REQUEST_IMPORT || resultCode != RESULT_OK) return
        val uri = data?.data ?: return
        val textContent = try {
            contentResolver.openInputStream(uri)?.use { it.readBytes() }
                ?.takeIf { it.size < 10_000_000 }
                ?.toString(Charsets.UTF_8)
        } catch (_: Exception) {
            null
        }
        if (textContent == null) {
            toast("Couldn't read that file.")
            return
        }
        askPassphrase(textContent)
    }

    private fun askPassphrase(fileText: String) {
        val field = EditText(this).apply {
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
            hint = "Passphrase"
        }
        val box = LinearLayout(this).apply {
            setPadding(dp(20), dp(8), dp(20), 0)
            addView(field, MATCH_PARENT, WRAP_CONTENT)
        }
        AlertDialog.Builder(this)
            .setTitle("Import from PC")
            .setMessage("Enter the passphrase you chose when exporting from QuickFill on Windows.")
            .setView(box)
            .setPositiveButton("Import") { _, _ -> decrypt(fileText, field.text.toString()) }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun decrypt(fileText: String, passphrase: String) {
        val progress = AlertDialog.Builder(this)
            .setMessage("Decrypting… this takes a few seconds.")
            .setCancelable(false)
            .show()
        Thread {
            val result = runCatching { ExportFile.decrypt(fileText, passphrase) }
            handler.post {
                // The screen may have been rebuilt meanwhile; showing a dialog on the old one would crash.
                if (isDestroyed) {
                    Toast.makeText(applicationContext, "The import was interrupted. Try again.", Toast.LENGTH_LONG).show()
                    return@post
                }
                progress.dismiss()
                result.onSuccess { chooseMode(it) }.onFailure {
                    toast(if (it is ExportFile.ImportException) it.message.orEmpty() else "Couldn't import that file.")
                }
            }
        }.start()
    }

    private fun chooseMode(incoming: List<Item>) {
        val current = store.load()
        if (current.isEmpty()) {
            finishImport(incoming, "Imported ${incoming.size} items.")
            return
        }
        AlertDialog.Builder(this)
            .setTitle("Import ${incoming.size} items")
            .setMessage("Merge keeps your items on this phone and adds the imported ones (an item that exists in both is replaced). Replace deletes the items on this phone first.")
            .setPositiveButton("Merge") { _, _ ->
                finishImport(ExportFile.merge(current, incoming), "Imported ${incoming.size} items.")
            }
            .setNeutralButton("Replace") { _, _ -> finishImport(incoming, "Replaced with ${incoming.size} items.") }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun finishImport(items: List<Item>, message: String) {
        store.save(items)
        renderList()
        toast(message)
    }

    // ---- view helpers ----

    private fun text(s: String, size: Float, color: Int) = TextView(this).apply {
        text = s
        textSize = size
        setTextColor(color)
        setPadding(0, dp(2), 0, dp(2))
    }

    private fun button(label: String, onClick: () -> Unit) = Button(this).apply {
        text = label
        isAllCaps = false
        setOnClickListener { onClick() }
    }

    private fun smallButton(label: String, enabled: Boolean, onClick: () -> Unit) = TextView(this).apply {
        text = label
        textSize = 18f
        gravity = Gravity.CENTER
        setTextColor(if (enabled) p.text else p.muted)
        isEnabled = enabled
        setPadding(dp(12), dp(6), dp(12), dp(6))
        setOnClickListener { onClick() }
    }

    private fun card() = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        background = p.rounded(context, p.surface, 14)
        setPadding(dp(16), dp(14), dp(16), dp(14))
    }

    private fun blockParams() = LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(16) }

    private fun toast(s: String) = Toast.makeText(this, s, Toast.LENGTH_LONG).show()

    companion object {
        private const val REQUEST_IMPORT = 1
    }
}
