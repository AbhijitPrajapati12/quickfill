package com.quickfill.app.ui

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.Editable
import android.text.InputType
import android.text.TextWatcher
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Spinner
import android.widget.TextView
import android.widget.Toast
import com.quickfill.app.R
import com.quickfill.app.core.Item
import com.quickfill.app.core.Totp
import com.quickfill.app.data.ItemStore

/** Adds or edits one item. Opened with [EXTRA_ID] to edit an existing item. */
class EditItemActivity : Activity() {
    private val handler = Handler(Looper.getMainLooper())
    private lateinit var store: ItemStore
    private lateinit var p: Palette
    private var existing: Item? = null
    private var kind = Item.Kind.TEXT

    private lateinit var labelField: EditText
    private lateinit var valueLabel: TextView
    private lateinit var valueField: EditText
    private lateinit var secretLabel: TextView
    private lateinit var secretField: EditText
    private lateinit var qrButton: Button
    private lateinit var preview: TextView

    private val ticker = object : Runnable {
        override fun run() {
            updatePreview()
            handler.postDelayed(this, 1000 - System.currentTimeMillis() % 1000)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        store = ItemStore.get(this)
        p = Palette(this)
        existing = intent.getStringExtra(EXTRA_ID)?.let { id -> store.load().firstOrNull { it.id == id } }
        existing?.let { kind = it.kind }
        savedInstanceState?.getString(STATE_KIND)?.let { kind = Item.Kind.fromJson(it) }
        title = if (existing == null) "Add item" else "Edit item"

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(16), dp(16), dp(32))
        }

        if (existing == null) {
            root.addView(label("Kind"))
            val kinds = Item.Kind.entries
            root.addView(Spinner(this).apply {
                adapter = ArrayAdapter(context, android.R.layout.simple_spinner_dropdown_item, kinds.map { it.title })
                setSelection(kinds.indexOf(kind))
                onItemSelectedListener = object : android.widget.AdapterView.OnItemSelectedListener {
                    override fun onItemSelected(parent: android.widget.AdapterView<*>?, view: View?, pos: Int, id: Long) {
                        kind = kinds[pos]
                        applyKind()
                    }

                    override fun onNothingSelected(parent: android.widget.AdapterView<*>?) {}
                }
            }, MATCH_PARENT, WRAP_CONTENT)
        } else {
            root.addView(label(kind.title))
        }

        root.addView(label("Label"))
        // The fields have ids so Android keeps their text when the screen is rebuilt (e.g. on rotation).
        labelField = EditText(this).apply {
            id = R.id.item_label
            hint = "GitHub"
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
            setText(existing?.label.orEmpty())
        }
        root.addView(labelField, MATCH_PARENT, WRAP_CONTENT)

        valueLabel = label("")
        root.addView(valueLabel)
        valueField = EditText(this).apply {
            id = R.id.item_value
            setText(existing?.value.orEmpty())
        }
        root.addView(valueField, MATCH_PARENT, WRAP_CONTENT)

        secretLabel = label("2FA secret key or otpauth:// link")
        root.addView(secretLabel)
        secretField = EditText(this).apply {
            id = R.id.item_secret
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD or
                InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
            hint = "JBSW Y3DP EHPK 3PXP …"
            setText(existing?.secret.orEmpty())
        }
        root.addView(secretField, MATCH_PARENT, WRAP_CONTENT)

        qrButton = Button(this).apply {
            text = "Import QR image"
            isAllCaps = false
            setOnClickListener { pickQrImage() }
        }
        root.addView(qrButton, WRAP_CONTENT, WRAP_CONTENT)

        preview = TextView(this).apply {
            textSize = 15f
            setTextColor(p.accent)
            setPadding(0, dp(8), 0, dp(8))
        }
        root.addView(preview)

        val watcher = object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {}
            override fun afterTextChanged(s: Editable?) = updatePreview()
        }
        valueField.addTextChangedListener(watcher)
        secretField.addTextChangedListener(watcher)

        val buttons = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.END
            setPadding(0, dp(16), 0, 0)
        }
        if (existing != null) {
            buttons.addView(Button(this).apply {
                text = "Delete"
                isAllCaps = false
                setTextColor(p.danger)
                setOnClickListener { confirmDelete() }
            })
        }
        buttons.addView(Button(this).apply {
            text = "Save"
            isAllCaps = false
            setOnClickListener { save() }
        })
        root.addView(buttons, MATCH_PARENT, WRAP_CONTENT)

        setContentView(ScrollView(this).apply {
            setBackgroundColor(p.background)
            addView(root)
            fitsSystemWindows = true
        })
        applyKind()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        outState.putString(STATE_KIND, kind.json)
    }

    override fun onResume() {
        super.onResume()
        handler.post(ticker)
    }

    override fun onPause() {
        handler.removeCallbacks(ticker)
        super.onPause()
    }

    private fun applyKind() {
        val hidden = InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
        when (kind) {
            Item.Kind.TEXT -> {
                valueLabel.text = "Text or link"
                valueField.inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
                valueField.hint = "https://github.com/you"
                valueField.minLines = 1
            }
            Item.Kind.TEMPLATE -> {
                valueLabel.text = "Template text"
                valueField.inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE or
                    InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
                valueField.hint = "Hi,\n\nThanks for…"
                valueField.minLines = 6
                valueField.gravity = Gravity.TOP or Gravity.START
            }
            Item.Kind.TOTP -> {
                valueLabel.text = "2FA secret key or otpauth:// link"
                valueField.inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD or hidden
                valueField.hint = "JBSW Y3DP EHPK 3PXP …"
                valueField.minLines = 1
            }
            Item.Kind.PASSWORD_TOTP -> {
                valueLabel.text = "Password"
                valueField.inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
                valueField.hint = ""
                valueField.minLines = 1
            }
        }
        val pw = kind == Item.Kind.PASSWORD_TOTP
        secretLabel.visibility = if (pw) View.VISIBLE else View.GONE
        secretField.visibility = if (pw) View.VISIBLE else View.GONE
        qrButton.visibility = if (kind == Item.Kind.TOTP || pw) View.VISIBLE else View.GONE
        updatePreview()
    }

    private fun totpInput(): String? = when (kind) {
        Item.Kind.TOTP -> valueField.text.toString()
        Item.Kind.PASSWORD_TOTP -> secretField.text.toString()
        else -> null
    }

    private fun updatePreview() {
        val input = totpInput()
        if (input == null) {
            preview.visibility = View.GONE
            return
        }
        preview.visibility = View.VISIBLE
        preview.text = if (input.isBlank()) {
            "Check that the code shown here matches what the site expects."
        } else {
            try {
                val c = Totp.now(input)
                "Current code: ${groupCode(c.code)} · ${c.secondsLeft}s left"
            } catch (e: Totp.TotpException) {
                e.message
            }
        }
    }

    private fun build(): Item {
        val base = existing ?: Item(label = "", value = "")
        return base.copy(
            label = labelField.text.toString(),
            value = valueField.text.toString(),
            kind = kind,
            secret = if (kind == Item.Kind.PASSWORD_TOTP) secretField.text.toString() else null,
        ).normalized()
    }

    private fun save() {
        val item = build()
        item.validate()?.let {
            Toast.makeText(this, it, Toast.LENGTH_LONG).show()
            return
        }
        val items = store.load().toMutableList()
        val idx = items.indexOfFirst { it.id == item.id }
        if (idx >= 0) items[idx] = item else items.add(item)
        store.save(items)
        finish()
    }

    private fun confirmDelete() {
        val item = existing ?: return
        AlertDialog.Builder(this)
            .setMessage("Delete “${item.label}”?")
            .setPositiveButton("Delete") { _, _ ->
                store.save(store.load().filter { it.id != item.id })
                finish()
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    // ---- QR import from an image (e.g. a screenshot of the site's 2FA setup page) ----

    private fun pickQrImage() {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "image/*"
        }
        startActivityForResult(intent, REQUEST_QR)
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != REQUEST_QR || resultCode != RESULT_OK) return
        val uri = data?.data ?: return
        Thread {
            val text = QrImage.decode(contentResolver, uri)
            handler.post { onQrText(text) }
        }.start()
    }

    private fun onQrText(text: String?) {
        if (text == null) {
            Toast.makeText(this, "No QR code found in that image.", Toast.LENGTH_LONG).show()
            return
        }
        try {
            Totp.parse(text)
        } catch (e: Totp.TotpException) {
            Toast.makeText(this, e.message, Toast.LENGTH_LONG).show()
            return
        }
        if (kind == Item.Kind.PASSWORD_TOTP) secretField.setText(text) else valueField.setText(text)
        if (labelField.text.isBlank()) issuer(text)?.let { labelField.setText(it) }
    }

    /** The issuer (or account) name from an otpauth link, as a default label. */
    private fun issuer(uri: String): String? {
        if (!uri.lowercase().startsWith("otpauth://")) return null
        val parsed = android.net.Uri.parse(uri)
        return parsed.getQueryParameter("issuer")?.takeIf { it.isNotBlank() }
            ?: parsed.lastPathSegment?.substringBefore(':')?.takeIf { it.isNotBlank() }
    }

    private fun label(s: String) = TextView(this).apply {
        text = s
        textSize = 13f
        setTextColor(p.muted)
        setPadding(0, dp(12), 0, dp(2))
    }

    companion object {
        const val EXTRA_ID = "id"
        private const val REQUEST_QR = 2
        private const val STATE_KIND = "kind"
    }
}
